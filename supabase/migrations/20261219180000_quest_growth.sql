-- PETS GROW ONLY THROUGH THEIR QUEST LINE (see supabase/functions/_shared/quest-lines.ts).
-- One-time fix for existing data: an Adult pet (Level 10) is fully grown, so its quest line counts
-- as complete and its title is earned. Real pets and Demo mode pets alike.
-- Data only: no tables or functions change, so older app versions keep working.
-- Every quest line has 3 steps, so "complete" = step 3 with a completion time.

insert into public.pet_quests (user_id, species, step, progress, state, completed_at, updated_at)
select p.user_id, p.species, 3, 0, '{}'::jsonb, now(), now()
from public.pets p
where p.level >= 10
on conflict (user_id, species) do update
  set step = 3,
      progress = 0,
      state = '{}'::jsonb,
      completed_at = coalesce(public.pet_quests.completed_at, now()),
      updated_at = now()
  where public.pet_quests.step < 3 or public.pet_quests.completed_at is null;

-- ⚠️ TEST MODE ONLY — Demo mode's separate collection.
insert into public.demo_pet_quests (user_id, species, step, progress, state, completed_at, updated_at)
select p.user_id, p.species, 3, 0, '{}'::jsonb, now(), now()
from public.demo_pets p
where p.level >= 10
on conflict (user_id, species) do update
  set step = 3,
      progress = 0,
      state = '{}'::jsonb,
      completed_at = coalesce(public.demo_pet_quests.completed_at, now()),
      updated_at = now()
  where public.demo_pet_quests.step < 3 or public.demo_pet_quests.completed_at is null;
