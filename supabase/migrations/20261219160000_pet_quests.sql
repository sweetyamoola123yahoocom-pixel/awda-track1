-- PET QUEST LINES. Each pet species has a quest line (defined in
-- supabase/functions/_shared/quest-lines.ts). Only the equipped pet's quest moves forward, and only
-- the server (verify-cleanup, verify-report) changes progress.
-- Additive only: older app versions keep working.

-- Real progress: one row per player per species (no row yet = step 1, nothing done).
create table public.pet_quests (
  user_id uuid not null references auth.users (id) on delete cascade,
  species text not null check (species in (
    'arabian_oryx', 'houbara_bustard', 'sand_gazelle', 'arabian_red_fox', 'dhub_lizard',
    'green_sea_turtle', 'greater_flamingo', 'ghost_crab')),
  step int not null default 0 check (step >= 0), -- index of the current step (= number of steps when done)
  progress int not null default 0 check (progress >= 0),
  state jsonb not null default '{}'::jsonb, -- places/hotspots already counted, cleanup times
  completed_at timestamptz, -- line complete = title earned
  updated_at timestamptz not null default now(),
  primary key (user_id, species)
);
alter table public.pet_quests enable row level security;
create policy "Players see their own quests"
  on public.pet_quests for select to authenticated using (user_id = (select auth.uid()));
-- No insert/update/delete policies: only Edge Functions (service role) change progress.

-- ⚠️ TEST MODE ONLY — Demo mode's separate quest progress. Remove before finals.
create table public.demo_pet_quests (
  user_id uuid not null references auth.users (id) on delete cascade,
  species text not null check (species in (
    'arabian_oryx', 'houbara_bustard', 'sand_gazelle', 'arabian_red_fox', 'dhub_lizard',
    'green_sea_turtle', 'greater_flamingo', 'ghost_crab')),
  step int not null default 0 check (step >= 0),
  progress int not null default 0 check (progress >= 0),
  state jsonb not null default '{}'::jsonb,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, species)
);
alter table public.demo_pet_quests enable row level security;
revoke all on table public.demo_pet_quests from public, anon, authenticated;
grant all on table public.demo_pet_quests to service_role;

-- Reset demo now also wipes demo quest progress (still only the demo tables).
create or replace function public.demo_reset(p_user uuid)
returns void language sql security definer set search_path = '' as $$
  delete from public.demo_pet_quests where user_id = p_user;
  delete from public.demo_pets where user_id = p_user;
$$;

-- One action can now give up to 5 (cleanup) + 40 (step, double) + 60 (line) XP, so the per-call
-- limit goes from 100 to 200. Same functions otherwise.
create or replace function public.award_pet_xp(p_user uuid, p_amount int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  pet public.pets;
  new_xp int;
  new_level int;
begin
  if p_amount is null or p_amount <= 0 or p_amount > 200 then raise exception 'invalid amount'; end if;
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

create or replace function public.demo_award_pet_xp(p_user uuid, p_amount int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  pet public.demo_pets;
  new_xp int;
  new_level int;
begin
  if p_amount is null or p_amount <= 0 or p_amount > 200 then raise exception 'invalid amount'; end if;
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
