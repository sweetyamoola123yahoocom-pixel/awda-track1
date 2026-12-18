// Pixel-art textures for the pixel map, drawn pixel by pixel (no outside images).
// Each texture is a small tile that repeats. One texture pixel = one map pixel on screen.
// Palette: sand, warm beige, sunset orange, deep teal, gold.

/** Deterministic random numbers so the textures come out the same every run. */
function rng(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Tile {
  constructor(w, h, base) {
    this.w = w;
    this.h = h;
    this.g = Array.from({ length: h }, () => Array(w).fill(base));
  }
  // wraps around, so shapes crossing an edge continue on the other side (seamless tiles)
  set(x, y, c) {
    this.g[((y % this.h) + this.h) % this.h][((x % this.w) + this.w) % this.w] = c;
  }
  rect(x, y, w, h, c) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
  }
  disc(cx, cy, r, c) {
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.6) this.set(cx + x, cy + y, c);
  }
  noise(rand, colours, amount) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (rand() < amount) this.set(x, y, colours[Math.floor(rand() * colours.length)]);
    }
  }
}

function sand() {
  const r = rng(1);
  const t = new Tile(32, 32, '#E6CC98');
  t.noise(r, ['#DCBE86', '#DCBE86', '#EFD9AE'], 0.16);
  for (let i = 0; i < 5; i++) {
    const x = Math.floor(r() * 32), y = Math.floor(r() * 32);
    t.rect(x, y, 2, 1, '#C9A872');
    t.set(x, y - 1, '#F2E0B8');
  }
  return t;
}

function paving() {
  const t = new Tile(16, 16, '#F1E3C4');
  for (let x = 0; x < 16; x++) {
    t.set(x, 0, '#DCC9A2');
    t.set(x, 8, '#DCC9A2');
  }
  for (let y = 1; y < 8; y++) {
    t.set(0, y, '#DCC9A2');
    t.set(8, y + 8, '#DCC9A2');
  }
  t.noise(rng(2), ['#E8D7B4', '#F7ECD3'], 0.1);
  return t;
}

function water() {
  const r = rng(3);
  const t = new Tile(32, 32, '#2F7480');
  t.noise(r, ['#296A75', '#336F7B'], 0.18);
  for (let i = 0; i < 9; i++) {
    const x = Math.floor(r() * 32), y = Math.floor(r() * 32);
    const len = 2 + Math.floor(r() * 3);
    for (let k = 0; k < len; k++) t.set(x + k, y, '#4C97A0');
    if (i % 3 === 0) t.set(x + 1, y - 1, '#8FCFCF');
  }
  return t;
}

// ── park things (seen slightly from above, chunky pixel style) ──
function ghaf(t, x, y) {
  t.disc(x + 1, y + 2, 4, '#7F9550'); // shadow
  t.disc(x, y, 4, '#5E7F3E');
  t.disc(x - 1, y - 1, 2, '#789B4E');
  t.set(x - 2, y - 2, '#93B45F');
  t.rect(x, y + 4, 1, 2, '#6B4A2E');
}
function palm(t, x, y) {
  t.rect(x + 1, y + 6, 3, 1, '#7F9550'); // shadow
  t.rect(x, y, 1, 6, '#8A6338');
  for (const [dx, dy] of [[-1, 0], [-2, 0], [-3, 1], [1, 0], [2, 0], [3, 1], [0, -1], [-1, -2], [1, -2], [-2, -1], [2, -1]]) {
    t.set(x + dx, y + dy, dy < 0 ? '#6E9A45' : '#4F7A3A');
  }
  t.set(x, y, '#E8B931'); // dates
}
function bush(t, x, y) {
  t.disc(x, y, 2, '#6F9148');
  t.set(x - 1, y - 1, '#86A957');
}
function flowerbed(t, x, y) {
  t.rect(x, y, 8, 4, '#8A6A44');
  const flowers = ['#F08A9E', '#FFE49A', '#E9573F', '#FFFFFF', '#F2762E'];
  let i = 0;
  for (let j = 0; j < 4; j += 2) for (let k = 1; k < 8; k += 2) t.set(x + k - (j % 4 ? 1 : 0), y + j + 1, flowers[i++ % flowers.length]);
}

function grass(dense) {
  const r = rng(dense ? 5 : 4);
  const t = new Tile(48, 48, '#A3B86B');
  t.noise(r, ['#94AC5E', '#94AC5E', '#B2C67C'], 0.22);
  if (dense) {
    for (const [x, y] of [[8, 8], [24, 6], [40, 12], [14, 26], [32, 28], [6, 40], [24, 42], [42, 40]]) ghaf(t, x, y);
    palm(t, 34, 18);
  } else {
    ghaf(t, 10, 12);
    ghaf(t, 40, 37);
    palm(t, 33, 8);
    palm(t, 20, 26);
    bush(t, 26, 40);
    bush(t, 44, 22);
    flowerbed(t, 4, 34);
  }
  return t;
}

// ── building walls: a repeating floor with a row of windows ──
function wall({ base, ledge, glass, shine, trim }) {
  const t = new Tile(16, 16, base);
  for (let x = 0; x < 16; x++) {
    t.set(x, 0, ledge);
    t.set(x, 8, ledge);
  }
  for (const y0 of [3, 11]) {
    for (const x0 of [2, 7, 12]) {
      if (trim) t.rect(x0 - 1, y0 - 1, 4, 5, trim);
      t.rect(x0, y0, 2, 3, glass);
      t.set(x0, y0, shine);
    }
  }
  return t;
}

function glassTower() {
  const t = new Tile(16, 16, '#2E7378');
  for (let i = 0; i < 16; i++) {
    t.set(i, 0, '#1F5559');
    t.set(i, 8, '#1F5559');
    t.set(0, i, '#1F5559');
    t.set(4, i, '#1F5559');
    t.set(8, i, '#1F5559');
    t.set(12, i, '#1F5559');
  }
  for (const [x, y] of [[1, 1], [2, 2], [9, 9], [10, 10], [5, 3], [13, 11]]) t.set(x, y, '#7FC4C4');
  return t;
}

/** Wall texture name + matching darker roof colour, per building style. */
export const BUILDING_STYLES = [
  { id: 'wall-sand', roof: '#A8794A' },
  { id: 'wall-beige', roof: '#9C7F5A' },
  { id: 'wall-white', roof: '#A59D8B' },
  { id: 'wall-glass', roof: '#1B4A4E' },
  { id: 'wall-terra', roof: '#8E4A2C' },
];

export function makeTextures() {
  return {
    sand: sand(),
    paving: paving(),
    water: water(),
    grass: grass(false),
    woods: grass(true),
    'wall-sand': wall({ base: '#E2C08A', ledge: '#C9A570', glass: '#2F5F63', shine: '#79B2B0' }),
    'wall-beige': wall({ base: '#EBD8B5', ledge: '#D3BE96', glass: '#3B6A70', shine: '#86BDBA' }),
    'wall-white': wall({ base: '#F3EEE3', ledge: '#D8D1C1', glass: '#4F8597', shine: '#A9D6DD' }),
    'wall-glass': glassTower(),
    'wall-terra': wall({ base: '#D9895A', ledge: '#B8683D', glass: '#2E5E62', shine: '#79B2B0', trim: '#F1DDC0' }),
  };
}
