-- PET LEVELS. Every species a player has rescued becomes a pet with XP and a level (1–10).
-- Stages: Baby (1–4), Half-grown (5–9), Adult (10). 10 XP per level.
-- One pet can be equipped; verified cleanups give the equipped pet XP (awarded by the
-- verify-cleanup Edge Function, never by the app).

create table public.pets (
  user_id uuid not null references auth.users (id) on delete cascade,
  species text not null check (species in (
    'arabian_oryx', 'houbara_bustard', 'sand_gazelle', 'arabian_red_fox', 'dhub_lizard',
    'green_sea_turtle', 'greater_flamingo', 'ghost_crab')),
  xp int not null default 0 check (xp >= 0),
  level int not null default 1 check (level between 1 and 10),
  equipped boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, species)
);
-- At most one equipped pet per player.
create unique index pets_one_equipped_idx on public.pets (user_id) where equipped;
alter table public.pets enable row level security;

create policy "Players see their own pets"
  on public.pets for select to authenticated using (user_id = (select auth.uid()));
-- No insert/update/delete policies: pets change only through the functions below.

create function public.pet_level(p_xp int)
returns int language sql immutable set search_path = '' as $$
  select least(10, 1 + greatest(p_xp, 0) / 10);
$$;

create function public.pet_stage(p_level int)
returns text language sql immutable set search_path = '' as $$
  select case when p_level >= 10 then 'adult' when p_level >= 5 then 'half' else 'baby' end;
$$;

-- A rescued animal makes (or keeps) a pet. The very first pet is equipped automatically.
create function public.handle_rescued_animal()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.pets (user_id, species) values (new.user_id, new.species)
  on conflict (user_id, species) do nothing;
  if not exists (select 1 from public.pets where user_id = new.user_id and equipped) then
    update public.pets set equipped = true, updated_at = now()
    where user_id = new.user_id and species = new.species;
  end if;
  return new;
end;
$$;
create trigger on_rescued_animal
  after insert on public.rescued_animals for each row execute function public.handle_rescued_animal();

-- Existing players: create pets for animals already rescued, and equip their first one.
insert into public.pets (user_id, species)
select distinct user_id, species from public.rescued_animals
on conflict do nothing;
update public.pets p set equipped = true
from (
  select distinct on (user_id) user_id, species
  from public.rescued_animals order by user_id, created_at
) first
where p.user_id = first.user_id and p.species = first.species
  and not exists (select 1 from public.pets e where e.user_id = p.user_id and e.equipped);

-- Called by the app: equip one of your own pets.
create function public.equip_pet(p_species text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in'; end if;
  if not exists (select 1 from public.pets where user_id = uid and species = p_species) then
    raise exception 'pet not owned';
  end if;
  update public.pets set equipped = false, updated_at = now()
    where user_id = uid and equipped and species <> p_species;
  update public.pets set equipped = true, updated_at = now()
    where user_id = uid and species = p_species and not equipped;
end;
$$;
revoke execute on function public.equip_pet(text) from public, anon;
grant execute on function public.equip_pet(text) to authenticated;

-- Server only (Edge Functions): give the player's equipped pet some XP.
-- Returns what changed, or null when the player has no equipped pet.
create function public.award_pet_xp(p_user uuid, p_amount int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  pet public.pets;
  new_xp int;
  new_level int;
begin
  if p_amount is null or p_amount <= 0 or p_amount > 100 then raise exception 'invalid amount'; end if;
  select * into pet from public.pets where user_id = p_user and equipped for update;
  if not found then return null; end if;

  new_xp := pet.xp + p_amount;
  new_level := public.pet_level(new_xp);
  update public.pets set xp = new_xp, level = new_level, updated_at = now()
    where user_id = p_user and species = pet.species;

  return jsonb_build_object(
    'species', pet.species,
    'xp_gained', p_amount,
    'xp', new_xp,
    'level', new_level,
    'level_before', pet.level,
    'stage', public.pet_stage(new_level),
    'stage_before', public.pet_stage(pet.level),
    'grew', public.pet_stage(new_level) <> public.pet_stage(pet.level)
  );
end;
$$;
revoke execute on function public.award_pet_xp(uuid, int) from public, anon, authenticated;
grant execute on function public.award_pet_xp(uuid, int) to service_role;
