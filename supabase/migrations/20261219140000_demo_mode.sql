-- ⚠️ TEST MODE ONLY — DEMO MODE. Remove before finals together with ALLOW_TEST_MODE.
-- A separate sandbox pet collection for testing and presenting. It never touches the real
-- tables (pets, rescued_animals, cleanups) and nothing real reads it, so demo data can never
-- count toward real progress, milestones or stats.
-- Only the demo-mode Edge Function (service role) can read or change it, and that function
-- refuses every call unless the ALLOW_TEST_MODE secret is "true".

create table public.demo_pets (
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
create unique index demo_pets_one_equipped_idx on public.demo_pets (user_id) where equipped;
alter table public.demo_pets enable row level security;
-- No policies at all: players cannot read or write this table directly.
revoke all on table public.demo_pets from public, anon, authenticated;
grant all on table public.demo_pets to service_role;

-- Unlock all 8 animals in the demo collection at level 1 (Baby). Equips one if none is equipped.
create function public.demo_unlock_all(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.demo_pets (user_id, species)
  select p_user, s from unnest(array[
    'arabian_oryx', 'houbara_bustard', 'sand_gazelle', 'arabian_red_fox', 'dhub_lizard',
    'green_sea_turtle', 'greater_flamingo', 'ghost_crab']) as s
  on conflict (user_id, species) do update set xp = 0, level = 1, updated_at = now();
  if not exists (select 1 from public.demo_pets where user_id = p_user and equipped) then
    update public.demo_pets set equipped = true, updated_at = now()
      where user_id = p_user and species = 'arabian_oryx';
  end if;
end;
$$;

-- Equip one of the player's demo pets.
create function public.demo_equip_pet(p_user uuid, p_species text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.demo_pets where user_id = p_user and species = p_species) then
    raise exception 'pet not owned';
  end if;
  update public.demo_pets set equipped = false, updated_at = now()
    where user_id = p_user and equipped and species <> p_species;
  update public.demo_pets set equipped = true, updated_at = now()
    where user_id = p_user and species = p_species and not equipped;
end;
$$;

-- Give the player's equipped DEMO pet some XP. Same reply shape as award_pet_xp.
create function public.demo_award_pet_xp(p_user uuid, p_amount int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  pet public.demo_pets;
  new_xp int;
  new_level int;
begin
  if p_amount is null or p_amount <= 0 or p_amount > 100 then raise exception 'invalid amount'; end if;
  select * into pet from public.demo_pets where user_id = p_user and equipped for update;
  if not found then return null; end if;

  new_xp := pet.xp + p_amount;
  new_level := public.pet_level(new_xp);
  update public.demo_pets set xp = new_xp, level = new_level, updated_at = now()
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

-- Wipe only this player's demo collection.
create function public.demo_reset(p_user uuid)
returns void language sql security definer set search_path = '' as $$
  delete from public.demo_pets where user_id = p_user;
$$;

revoke execute on function public.demo_unlock_all(uuid) from public, anon, authenticated;
revoke execute on function public.demo_equip_pet(uuid, text) from public, anon, authenticated;
revoke execute on function public.demo_award_pet_xp(uuid, int) from public, anon, authenticated;
revoke execute on function public.demo_reset(uuid) from public, anon, authenticated;
grant execute on function public.demo_unlock_all(uuid) to service_role;
grant execute on function public.demo_equip_pet(uuid, text) to service_role;
grant execute on function public.demo_award_pet_xp(uuid, int) to service_role;
grant execute on function public.demo_reset(uuid) to service_role;
