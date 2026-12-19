// ⚠️ TEST MODE ONLY — DEMO MODE. Remove before finals together with ALLOW_TEST_MODE.
// Every Demo mode action runs here, on the separate demo_pets table, for the signed-in player only.
// It never touches the real pets, rescued_animals or cleanups tables.
// { action: 'load' }                 → the player's demo pets
// { action: 'equip', species }       → equip a demo pet
// { action: 'unlock_all' }           → all 8 animals at level 1 (Baby)
// { action: 'add_xp' }               → +50 XP for the equipped demo pet
// { action: 'reset' }                → wipe the player's demo collection
// When the ALLOW_TEST_MODE secret is not "true", every call is refused.
import { admin, getCaller, json, preflight } from '../_shared/server.ts';

const DEMO_XP = 50;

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
      .select('species, xp, level, equipped')
      .eq('user_id', user!.id);
    if (error) throw error;
    return data ?? [];
  }

  try {
    switch (action) {
      case 'load':
        return json({ status: 'ok', pets: await pets() });

      case 'equip': {
        if (typeof body.species !== 'string') return json({ error: 'bad_request' }, 400);
        const { error } = await admin.rpc('demo_equip_pet', { p_user: user.id, p_species: body.species });
        if (error) return json({ error: 'pet_not_owned' }, 400);
        return json({ status: 'ok', pets: await pets() });
      }

      case 'unlock_all': {
        const { error } = await admin.rpc('demo_unlock_all', { p_user: user.id });
        if (error) throw error;
        return json({ status: 'ok', pets: await pets() });
      }

      case 'add_xp': {
        const { data: pet, error } = await admin.rpc('demo_award_pet_xp', { p_user: user.id, p_amount: DEMO_XP });
        if (error) throw error;
        if (!pet) return json({ error: 'no_pet' }, 400);
        return json({ status: 'ok', pet: { ...pet, multiplier: 1 }, pets: await pets() });
      }

      case 'reset': {
        const { error } = await admin.rpc('demo_reset', { p_user: user.id });
        if (error) throw error;
        return json({ status: 'ok', pets: [] });
      }

      default:
        return json({ error: 'bad_request' }, 400);
    }
  } catch (e) {
    console.error('demo action failed', action, e);
    return json({ error: 'server_error' }, 500);
  }
});
