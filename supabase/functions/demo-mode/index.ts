// ⚠️ TEST MODE ONLY — DEMO MODE. Remove before finals together with ALLOW_TEST_MODE.
// Every Demo mode action runs here, on the separate demo_pets table, for the signed-in player only.
// It never touches the real pets, rescued_animals or cleanups tables.
// { action: 'load' }                 → the player's demo pets
// { action: 'equip', species }       → equip a demo pet
// { action: 'unlock_all' }           → all 8 animals at level 1 (Baby)
// { action: 'rescue' }               → rescue a random animal into the demo collection (a duplicate
//                                      completes that animal's next quest step, like a real rescue)
// { action: 'complete_step' }        → complete the next quest step of the equipped demo pet
// { action: 'reset' }                → wipe the player's demo collection and demo quests
// Replies with the demo pets and demo quest progress (never the real ones).
// When the ALLOW_TEST_MODE secret is not "true", every call is refused.
import { rollAnimal, type Habitat } from '../_shared/animals.ts';
import { awardPetXp, DEMO, petStage, progressQuest, rescueDuplicate } from '../_shared/quest-engine.ts';
import { admin, getCaller, json, preflight } from '../_shared/server.ts';

Deno.serve(async (req) => {
  const pf = preflight(req);
  if (pf) return pf;
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const user = await getCaller(req);
  if (!user) return json({ error: 'not_signed_in' }, 401);
  if (Deno.env.get('ALLOW_TEST_MODE') !== 'true') return json({ error: 'test_mode_off' }, 403);

  const body = await req.json().catch(() => ({}));
  const action = body?.action;

  async function pets() {
    const { data, error } = await admin
      .from('demo_pets')
      .select('species, xp, level, equipped, rescued')
      .eq('user_id', user!.id);
    if (error) throw error;
    return data ?? [];
  }

  async function quests() {
    const { data, error } = await admin
      .from('demo_pet_quests')
      .select('species, step, progress, completed_at')
      .eq('user_id', user!.id);
    if (error) throw error;
    return data ?? [];
  }

  try {
    switch (action) {
      case 'load':
        return json({ status: 'ok', pets: await pets(), quests: await quests() });

      case 'equip': {
        if (typeof body.species !== 'string') return json({ error: 'bad_request' }, 400);
        const { error } = await admin.rpc('demo_equip_pet', { p_user: user.id, p_species: body.species });
        if (error) return json({ error: 'pet_not_owned' }, 400);
        return json({ status: 'ok', pets: await pets(), quests: await quests() });
      }

      case 'unlock_all': {
        const { error } = await admin.rpc('demo_unlock_all', { p_user: user.id });
        if (error) throw error;
        return json({ status: 'ok', pets: await pets(), quests: await quests() });
      }

      case 'rescue': {
        // Same as a real rescue, on the demo collection only: a new animal joins at Level 1 (equipped
        // if none is); a duplicate completes that animal's next quest step or counts the rescue.
        const habitat: Habitat = Math.random() < 0.5 ? 'camp' : 'shore';
        const animal = rollAnimal(habitat, 'normal');
        const { data: own } = await admin
          .from('demo_pets')
          .select('rescued')
          .eq('user_id', user.id)
          .eq('species', animal.species)
          .maybeSingle();
        let duplicate = null;
        if (own) {
          const rescued = (own.rescued ?? 1) + 1;
          const { error } = await admin
            .from('demo_pets')
            .update({ rescued, updated_at: new Date().toISOString() })
            .eq('user_id', user.id)
            .eq('species', animal.species);
          if (error) throw error;
          duplicate = await rescueDuplicate(DEMO, user.id, animal.species, rescued);
        } else {
          const { data: equippedOne } = await admin
            .from('demo_pets')
            .select('species')
            .eq('user_id', user.id)
            .eq('equipped', true)
            .maybeSingle();
          const { error } = await admin
            .from('demo_pets')
            .insert({ user_id: user.id, species: animal.species, equipped: !equippedOne });
          if (error) throw error;
        }
        return json({
          status: 'ok',
          animal,
          duplicate,
          animal_stage: await petStage(DEMO, user.id, animal.species),
          pets: await pets(),
          quests: await quests(),
        });
      }

      case 'complete_step': {
        const quest = await progressQuest(DEMO, user.id, 'force');
        if (!quest) return json({ error: 'no_quest_step' }, 400);
        // Grows the demo pet exactly like a real step: step 1 -> Level 4, 2 -> 7, 3 -> 10 (Adult).
        const pet = await awardPetXp(DEMO, user.id, quest.xp);
        return json({
          status: 'ok',
          quest,
          pet: pet ? { ...pet, multiplier: 1 } : null,
          pets: await pets(),
          quests: await quests(),
        });
      }

      case 'reset': {
        const { error } = await admin.rpc('demo_reset', { p_user: user.id });
        if (error) throw error;
        return json({ status: 'ok', pets: [], quests: [] });
      }

      default:
        return json({ error: 'bad_request' }, 400);
    }
  } catch (e) {
    console.error('demo action failed', action, e);
    return json({ error: 'server_error' }, 500);
  }
});
