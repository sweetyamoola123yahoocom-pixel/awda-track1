// Personal + Al Dhafra special hotspots for the calling player.
//  - Rotates the Al Dhafra specials every 3 days (same for everyone, in the database).
//  - Keeps exactly 3 personal hotspots: 2–3 km away, in different directions, 250 m radius,
//    each moving after a random 2–3 hours. Never in water (checked against map tiles).
//    A hotspot more than 10 km from the player (they travelled) moves right away.
// Body: { lat, lng, force?: 'personal' | 'special' | 'all' }  (force = test mode only)
// Reply: { now, special_rotates_at, hotspots: Zone[] }
import { admin, distanceMeters, getCaller, json, preflight } from '../_shared/server.ts';
import { isLand } from '../_shared/land.ts';

const PERSONAL_COUNT = 3;
const MIN_M = 2000;
const MAX_M = 3000;
const RADIUS_M = 250; // ~500 m wide
const LIFE_MIN_H = 2;
const LIFE_MAX_H = 3;
const TOO_FAR_M = 10000;

const NAMES: [string, string][] = [
  ['Ghaf', 'الغاف'], ['Sidr', 'السدر'], ['Samr', 'السمر'], ['Falcon', 'الصقر'],
  ['Saluki', 'السلوقي'], ['Dune', 'الكثيب'], ['Palm', 'النخيل'], ['Pearl', 'اللؤلؤ'],
  ['Mangrove', 'القرم'], ['Arfaj', 'العرفج'], ['Oasis', 'الواحة'], ['Sabkha', 'السبخة'],
  ['Oryx', 'المها'], ['Houbara', 'الحبارى'], ['Dhow', 'المحمل'], ['Henna', 'الحناء'],
];

type Row = {
  id: string;
  owner_id: string | null;
  is_special: boolean;
  name_en: string;
  name_ar: string;
  lat: number;
  lng: number;
  radius_m: number;
  expires_at: string | null;
  created_at: string;
};

const COLUMNS = 'id, owner_id, is_special, name_en, name_ar, lat, lng, radius_m, expires_at, created_at';

function move(lat: number, lng: number, meters: number, bearingDeg: number) {
  const b = (bearingDeg * Math.PI) / 180;
  return {
    lat: lat + (meters * Math.cos(b)) / 111_320,
    lng: lng + (meters * Math.sin(b)) / (111_320 * Math.max(Math.cos((lat * Math.PI) / 180), 0.2)),
  };
}

function bearing(fromLat: number, fromLng: number, toLat: number, toLng: number) {
  const dx = (toLng - fromLng) * Math.cos((fromLat * Math.PI) / 180);
  const dy = toLat - fromLat;
  return ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360;
}

const gap = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

/** The direction (degrees) farthest from the directions already taken. */
function freeDirection(taken: number[]): number {
  if (taken.length === 0) return Math.random() * 360;
  const start = Math.random() * 10;
  let best = start, bestGap = -1;
  for (let d = start; d < 360; d += 10) {
    const g = Math.min(...taken.map((t) => gap(d, t)));
    if (g > bestGap) [best, bestGap] = [d, g];
  }
  return (best + (Math.random() - 0.5) * 30 + 360) % 360;
}

/** A land spot 2–3 km away near the wanted direction; slides around (then inwards) if it is water. */
async function landSpot(lat: number, lng: number, dir: number) {
  const dist = MIN_M + Math.random() * (MAX_M - MIN_M);
  const first = move(lat, lng, dist, dir);
  if (await isLand(first.lat, first.lng)) return first;
  for (let k = 1; k <= 9; k++) {
    for (const side of [1, -1]) {
      for (const d of [dist, MIN_M + ((MAX_M - MIN_M) * (k % 3)) / 2]) {
        const p = move(lat, lng, d, dir + side * k * 12);
        if (await isLand(p.lat, p.lng)) return p;
      }
    }
  }
  // Still water all round (e.g. a small island): walk back towards the player, who is on land.
  for (let d = MIN_M - 250; d > 0; d -= 250) {
    const p = move(lat, lng, d, dir);
    if (await isLand(p.lat, p.lng)) return p;
  }
  return { lat, lng };
}

Deno.serve(async (req) => {
  const pf = preflight(req);
  if (pf) return pf;
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const user = await getCaller(req);
  if (!user) return json({ error: 'not_signed_in' }, 401);

  const body = await req.json().catch(() => ({}));
  const lat = Number(body?.lat), lng = Number(body?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 85 || Math.abs(lng) > 180) {
    return json({ error: 'invalid_location' }, 400);
  }

  // ⚠️ TEST MODE: move hotspots right now (refused unless the ALLOW_TEST_MODE secret is "true").
  const force = ['personal', 'special', 'all'].includes(body?.force) ? (body.force as string) : null;
  if (force && Deno.env.get('ALLOW_TEST_MODE') !== 'true') return json({ error: 'test_mode_off' }, 403);

  try {
    const { data: rotatesAt, error: rotErr } = await admin.rpc('rotate_special_hotspots', {
      p_force: force === 'special' || force === 'all',
    });
    if (rotErr) throw rotErr;

    const nowIso = new Date().toISOString();
    if (force === 'personal' || force === 'all') {
      await admin.from('zones').update({ expires_at: nowIso }).eq('owner_id', user.id).gt('expires_at', nowIso);
    }

    const { data: mine, error: mineErr } = await admin
      .from('zones')
      .select(COLUMNS)
      .eq('owner_id', user.id)
      .gt('expires_at', nowIso)
      .order('created_at');
    if (mineErr) throw mineErr;

    // Hotspots left far behind (the player travelled) move now, and so do old weekly zones
    // (bigger, and lasting days) from before hotspots existed.
    const latest = Date.now() + (LIFE_MAX_H * 60 + 5) * 60_000;
    const keep = (mine as Row[])
      .filter(
        (z) =>
          distanceMeters(lat, lng, z.lat, z.lng) <= TOO_FAR_M &&
          z.radius_m <= RADIUS_M * 1.5 &&
          Date.parse(z.expires_at ?? '') <= latest,
      )
      .slice(0, PERSONAL_COUNT);
    const drop = (mine as Row[]).filter((z) => !keep.includes(z)).map((z) => z.id);
    if (drop.length) await admin.from('zones').update({ expires_at: nowIso }).in('id', drop);

    const missing = PERSONAL_COUNT - keep.length;
    if (missing > 0) {
      const taken = keep.map((z) => bearing(lat, lng, z.lat, z.lng));
      const usedNames = new Set(keep.map((z) => z.name_en));
      const rows = [];
      for (let i = 0; i < missing; i++) {
        const dir = freeDirection(taken);
        taken.push(dir);
        const spot = await landSpot(lat, lng, dir);
        const free = NAMES.filter(([en]) => !usedNames.has(`${en} Hotspot`));
        const [en, ar] = free[Math.floor(Math.random() * free.length)];
        usedNames.add(`${en} Hotspot`);
        const hours = LIFE_MIN_H + Math.random() * (LIFE_MAX_H - LIFE_MIN_H);
        rows.push({
          owner_id: user.id,
          is_special: false,
          name_en: `${en} Hotspot`,
          name_ar: `بقعة ${ar}`,
          lat: spot.lat,
          lng: spot.lng,
          radius_m: RADIUS_M,
          expires_at: new Date(Date.now() + hours * 3_600_000).toISOString(),
        });
      }
      const { error: insErr } = await admin.from('zones').insert(rows);
      if (insErr) throw insErr;

      // Two calls at the same moment could both add hotspots: keep only the oldest three.
      const { data: again } = await admin
        .from('zones')
        .select('id')
        .eq('owner_id', user.id)
        .gt('expires_at', new Date().toISOString())
        .order('created_at');
      const extra = (again ?? []).slice(PERSONAL_COUNT).map((z) => z.id);
      if (extra.length) await admin.from('zones').update({ expires_at: new Date().toISOString() }).in('id', extra);
    }

    const now = new Date().toISOString();
    const { data: all, error: allErr } = await admin
      .from('zones')
      .select(COLUMNS)
      .gt('expires_at', now)
      .or(`owner_id.eq.${user.id},is_special.eq.true`);
    if (allErr) throw allErr;

    return json({ now, special_rotates_at: rotatesAt, hotspots: all });
  } catch (e) {
    console.error('hotspots failed', e);
    return json({ error: 'server_error' }, 500);
  }
});
