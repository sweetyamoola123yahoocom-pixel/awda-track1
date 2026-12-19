-- ROLLBACK for migration 20261219160000_pet_quests (pet quest lines).
-- NOT a migration: lives outside supabase/migrations so it is never applied automatically.
-- Run it only to undo the quest database update, AFTER redeploying the old Edge Functions:
--   npx.cmd supabase db query --remote --file supabase/rollback/20261219160000_pet_quests.down.sql --yes
-- The three function bodies below were copied from the LIVE database on 2026-12-19, just before
-- the quest update, so they restore exactly what was running (XP limit 100, demo reset of pets only).
-- Dropping the two tables deletes all quest progress and demo quest progress.

begin;

CREATE OR REPLACE FUNCTION public.award_pet_xp(p_user uuid, p_amount integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.demo_award_pet_xp(p_user uuid, p_amount integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.demo_reset(p_user uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  delete from public.demo_pets where user_id = p_user;
$function$;

drop table if exists public.pet_quests;
drop table if exists public.demo_pet_quests;

-- Let `supabase db push` see the quest migration as not applied again.
delete from supabase_migrations.schema_migrations where version = '20261219160000';

commit;
