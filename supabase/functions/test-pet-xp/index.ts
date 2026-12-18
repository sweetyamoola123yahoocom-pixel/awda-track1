// ⚠️ TEST MODE ONLY — remove before finals together with ALLOW_TEST_MODE.
// { check: true } → tells the app whether test tools may be shown.
// {}              → gives the caller's equipped pet +50 XP (for demo videos).
// When the ALLOW_TEST_MODE secret is not "true", every call is refused.
import { admin, getCaller, json, preflight } from '../_shared/server.ts';

const TEST_XP = 50;

Deno.serve(async (req) => {
  const pf = preflight(req);
  if (pf) return pf;
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const allowed = Deno.env.get('ALLOW_TEST_MODE') === 'true';

  const user = await getCaller(req);
  if (!user) return json({ error: 'not_signed_in' }, 401);

  const body = await req.json().catch(() => ({}));
  if (body?.check === true) return json({ allowed });
  if (!allowed) return json({ error: 'test_mode_off' }, 403);

  const { data: pet, error } = await admin.rpc('award_pet_xp', { p_user: user.id, p_amount: TEST_XP });
  if (error) {
    console.error('test XP failed', error);
    return json({ error: 'server_error' }, 500);
  }
  if (!pet) return json({ error: 'no_pet' }, 400);
  return json({ status: 'ok', pet: { ...pet, multiplier: 1 } });
});
