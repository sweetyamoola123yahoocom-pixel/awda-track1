-- DUPLICATE RESCUES. Rescuing an animal you already own completes THAT animal's next quest step
-- (same growth as a normal step), even when it is not the equipped pet. A fully grown animal is
-- just "rescued again" (its rescue counter goes up).
-- Additive only: older app versions keep working.

-- Growth XP for one specific pet of a player (award_pet_xp only gives XP to the equipped pet).
create or replace function public.award_species_xp(p_user uuid, p_species text, p_amount int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  pet public.pets;
  new_xp int;
  new_level int;
begin
  if p_amount is null or p_amount <= 0 or p_amount > 200 then raise exception 'invalid amount'; end if;
  select * into pet from public.pets where user_id = p_user and species = p_species for update;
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
revoke all on function public.award_species_xp(uuid, text, int) from public, anon, authenticated;
grant execute on function public.award_species_xp(uuid, text, int) to service_role;

-- ⚠️ TEST MODE ONLY — Demo mode: how many times each demo animal was rescued, and the same XP helper.
alter table public.demo_pets add column rescued int not null default 1 check (rescued >= 1);

create or replace function public.demo_award_species_xp(p_user uuid, p_species text, p_amount int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  pet public.demo_pets;
  new_xp int;
  new_level int;
begin
  if p_amount is null or p_amount <= 0 or p_amount > 200 then raise exception 'invalid amount'; end if;
  select * into pet from public.demo_pets where user_id = p_user and species = p_species for update;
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
revoke all on function public.demo_award_species_xp(uuid, text, int) from public, anon, authenticated;
grant execute on function public.demo_award_species_xp(uuid, text, int) to service_role;
