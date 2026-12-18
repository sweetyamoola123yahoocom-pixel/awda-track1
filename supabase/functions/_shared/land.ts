// Is a point on land? Looks at the free OpenFreeMap vector tiles (OpenStreetMap water areas).
// Used so hotspots never spawn in the sea. If the tiles can't be reached, points count as land
// (better a hotspot near the shore than no hotspot at all).
import { VectorTile } from 'npm:@mapbox/vector-tile@2';
import Pbf from 'npm:pbf@4';

const ZOOM = 13; // ~4 km tiles: detailed coastlines, few downloads
const tiles = new Map<string, Promise<VectorTile | null>>(); // kept while the function stays warm
let template: Promise<string | null> | null = null;

function tileTemplate(): Promise<string | null> {
  template ??= fetch('https://tiles.openfreemap.org/planet')
    .then((r) => r.json())
    .then((j) => (Array.isArray(j?.tiles) ? (j.tiles[0] as string) : null))
    .catch(() => null);
  return template;
}

function loadTile(x: number, y: number): Promise<VectorTile | null> {
  const key = `${x}/${y}`;
  let t = tiles.get(key);
  if (!t) {
    t = tileTemplate().then(async (tpl) => {
      if (!tpl) return null;
      try {
        const r = await fetch(tpl.replace('{z}', String(ZOOM)).replace('{x}', String(x)).replace('{y}', String(y)));
        if (!r.ok) return null;
        return new VectorTile(new Pbf(new Uint8Array(await r.arrayBuffer())));
      } catch {
        return null;
      }
    });
    if (tiles.size > 300) tiles.clear();
    tiles.set(key, t);
  }
  return t;
}

/** True when the point is not inside any water area (sea, lagoon, lake, river). */
export async function isLand(lat: number, lng: number): Promise<boolean> {
  const n = 2 ** ZOOM;
  const fx = ((lng + 180) / 360) * n;
  const r = (lat * Math.PI) / 180;
  const fy = ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n;
  const x = Math.floor(fx), y = Math.floor(fy);
  const tile = await loadTile(x, y);
  const water = tile?.layers.water;
  if (!water) return true;
  const px = (fx - x) * water.extent, py = (fy - y) * water.extent;
  for (let i = 0; i < water.length; i++) {
    const f = water.feature(i);
    if (f.type !== 3) continue;
    let inside = false; // even-odd over all rings handles holes and multi-polygons
    for (const ring of f.loadGeometry()) {
      for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) {
        const p = ring[a], q = ring[b];
        if (p.y > py !== q.y > py && px < ((q.x - p.x) * (py - p.y)) / (q.y - p.y) + p.x) inside = !inside;
      }
    }
    if (inside) return false;
  }
  return true;
}
