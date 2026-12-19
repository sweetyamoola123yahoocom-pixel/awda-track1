// Pixel-art textures and park sprites for the pixel map, drawn pixel by pixel (no outside images).
// Textures are small repeating tiles; sprites are upright objects (trees, benches...) that the
// map page stands up in parks, facing the camera. One art pixel = one map pixel on screen.
// Palette: sand, warm beige, sunset orange, deep teal, gold.

/** Deterministic random numbers so the art comes out the same every run. */
function rng(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A repeating texture: drawing past an edge continues on the other side (seamless). */
class Tile {
  constructor(w, h, base) {
    this.w = w;
    this.h = h;
    this.g = Array.from({ length: h }, () => Array(w).fill(base));
  }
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

/** An upright sprite on a transparent background (no wrapping), outlined at the end. */
class Sprite extends Tile {
  constructor(w, h) {
    super(w, h, null);
  }
  set(x, y, c) {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.g[y][x] = c;
  }
  /** Dark outline around everything drawn, like the pet sprites. */
  outline(colour = '#2A1E16') {
    const src = this.g.map((r) => r.slice());
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (src[y][x]) continue;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => src[y + dy]?.[x + dx])) this.g[y][x] = colour;
    }
    return this;
  }
}

// ───────────────────────── ground textures ─────────────────────────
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

/** Open desert outside parks: sand with a few small dry shrubs (never green fields). */
function desert() {
  const r = rng(11);
  const t = new Tile(48, 48, '#E4C893');
  t.noise(r, ['#DABD86', '#DABD86', '#EDD6A8'], 0.15);
  for (const [x, y] of [[7, 9], [31, 5], [20, 27], [42, 33], [9, 41]]) {
    t.rect(x - 1, y + 1, 4, 1, '#CDAE78'); // shadow
    t.rect(x, y, 2, 1, '#8E8B4E');
    t.set(x - 1, y - 1, '#A3A05C');
    t.set(x + 2, y - 1, '#A3A05C');
    t.set(x, y - 1, '#7E7B43');
  }
  return t;
}

/** Calm lawn for small parks: two close greens, tiny scattered tufts, no blobs or swirls. */
function grass() {
  const t = new Tile(64, 64, '#8EB25B');
  const r = rng(4);
  for (let i = 0; i < 70; i++) {
    const x = Math.floor(r() * 64), y = Math.floor(r() * 64);
    if (r() < 0.6) {
      t.set(x, y, '#97BA63');
      t.set(x + 1, y, '#97BA63');
    } else {
      t.set(x, y, '#86A954');
      t.set(x, y - 1, '#86A954');
    }
  }
  return t;
}

/** Ground of big parks between the lawns: pale, fine sand (no shrubs). */
function parkSand() {
  const t = new Tile(32, 32, '#EAD4A4');
  t.noise(rng(21), ['#E2CA97', '#F1DEB5'], 0.12);
  return t;
}

/** Farm ground: plain sand with faint irrigation lines; the palm rows stand on it. */
function farmSand() {
  const t = new Tile(32, 32, '#E2C690');
  t.noise(rng(31), ['#D9BC84', '#EBD3A4'], 0.12);
  for (let x = 0; x < 32; x++) if (x % 5 !== 0) t.set(x, 15, '#D3B57C');
  return t;
}

/** Coastal mud and wet sand under the mangroves. */
function mud() {
  const r = rng(41);
  const t = new Tile(32, 32, '#CDB88C');
  t.noise(r, ['#C2AC7F', '#D6C399'], 0.18);
  for (let i = 0; i < 6; i++) {
    const x = Math.floor(r() * 32), y = Math.floor(r() * 32);
    t.rect(x, y, 3, 1, '#A99670'); // wet streak
    if (i % 2 === 0) t.set(x + 1, y, '#8FB7B3'); // glint of water
  }
  return t;
}

// ───────────────────────── road textures ─────────────────────────
// Roads are stacked lines on the map page (edge, curb, surface, lane markings); these are the
// surfaces. Small speckled tiles, so they look like chunky pixel asphalt or packed dirt.

/** Pixel asphalt: a grey with a few lighter and darker grains and the odd crack. */
function asphalt({ base, dark, light, seed }) {
  const r = rng(seed);
  const t = new Tile(16, 16, base);
  t.noise(r, [dark, dark, light], 0.14);
  for (let i = 0; i < 2; i++) {
    const x = Math.floor(r() * 16), y = Math.floor(r() * 16);
    t.rect(x, y, 2, 1, dark); // a small crack
  }
  return t;
}

/** Unpaved desert track: sandy-brown dirt with pebbles and tyre ruts. */
function dirt() {
  const r = rng(5);
  const t = new Tile(16, 16, '#C9A26A');
  t.noise(r, ['#B98F58', '#B98F58', '#D6B27C'], 0.18);
  for (let x = 0; x < 16; x++) {
    if (x % 5 !== 2) t.set(x, 5, '#B48A54'); // broken tyre ruts along the track
    if (x % 5 !== 0) t.set(x, 10, '#B48A54');
  }
  for (const [x, y] of [[3, 2], [11, 13], [7, 8]]) t.set(x, y, '#8E6B40'); // pebbles
  return t;
}

/** Light park walkway tiles. */
function walkway() {
  const t = new Tile(8, 8, '#F6EBD4');
  for (let i = 0; i < 8; i++) {
    t.set(i, 0, '#E3D2AE');
    t.set(0, i, '#E3D2AE');
  }
  t.set(3, 4, '#EADBBB');
  t.set(6, 2, '#FFF7E6');
  return t;
}

/** Clipped dark-green hedge for park edges. */
function hedge() {
  const t = new Tile(8, 8, '#3F6B33');
  for (const [x, y] of [[1, 1], [4, 2], [6, 5], [2, 6]]) t.set(x, y, '#55853F');
  for (const [x, y] of [[3, 4], [7, 0], [0, 4]]) t.set(x, y, '#2F5427');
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

// ───────────────────────── building walls ─────────────────────────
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

/** Teal glass tower: lighter mullion lines and reflections so it never reads as a solid block. */
function glassTower() {
  const t = new Tile(16, 16, '#3E8A8F');
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if ((x >> 2) % 2 === (y >> 3) % 2) t.set(x, y, '#46969A');
  for (let i = 0; i < 16; i++) {
    t.set(i, 0, '#A8DCDA'); // floor lines
    t.set(i, 8, '#A8DCDA');
    t.set(0, i, '#8FCBCA'); // mullions
    t.set(4, i, '#8FCBCA');
    t.set(8, i, '#8FCBCA');
    t.set(12, i, '#8FCBCA');
  }
  for (const [x, y] of [[1, 1], [2, 2], [3, 3], [9, 9], [10, 10], [5, 2], [13, 11]]) t.set(x, y, '#D8F1EE');
  return t;
}

/**
 * Building styles in order. The first four are used for most buildings; the last (glass) only
 * for a small share of the tallest towers. Each has a matching darker roof colour.
 */
export const BUILDING_STYLES = [
  { id: 'wall-sand', roof: '#A8794A' },
  { id: 'wall-beige', roof: '#9C7F5A' },
  { id: 'wall-white', roof: '#A59D8B' },
  { id: 'wall-terra', roof: '#8E4A2C' },
  { id: 'wall-glass', roof: '#24585C' },
];

// ───────────────────────── park sprites (upright, facing the camera) ─────────────────────────
function tree() {
  const s = new Sprite(12, 16);
  s.rect(5, 10, 2, 6, '#7A5332');
  s.set(5, 10, '#5E3F25');
  s.disc(6, 6, 5, '#4E7F37');
  s.disc(5, 5, 3, '#64993F');
  s.disc(4, 3, 1, '#7DB250');
  return s.outline();
}

function datePalm() {
  const s = new Sprite(15, 20);
  for (let y = 7; y < 20; y++) s.rect(7, y, 2, 1, y % 3 === 0 ? '#6E4C2D' : '#8A6338'); // ringed trunk
  const frond = '#4F7A3A', light = '#6E9A45';
  for (let i = 0; i < 6; i++) {
    s.set(7 - i, 5 + Math.floor(i * i * 0.22), frond);
    s.set(8 + i, 5 + Math.floor(i * i * 0.22), frond);
    s.set(7 - i, 4 + Math.floor(i * i * 0.22), light);
    s.set(8 + i, 4 + Math.floor(i * i * 0.22), light);
  }
  s.rect(6, 2, 4, 3, light);
  s.set(7, 1, frond);
  s.set(8, 1, frond);
  s.rect(6, 6, 4, 2, '#E8B931'); // dates
  s.set(7, 7, '#C98B1B');
  return s.outline();
}

function ghafTree() {
  const s = new Sprite(18, 14);
  s.rect(8, 8, 2, 6, '#7A5332');
  s.set(7, 9, '#7A5332');
  s.set(10, 9, '#7A5332');
  for (let x = 1; x < 17; x++) {
    const top = 2 + Math.round(Math.abs(x - 9) * 0.35);
    for (let y = top; y < 8; y++) s.set(x, y, y < top + 2 ? '#7E9C52' : '#5E7F3E');
  }
  s.rect(4, 3, 3, 1, '#93B45F');
  s.rect(11, 3, 3, 1, '#93B45F');
  return s.outline();
}

function bush() {
  const s = new Sprite(10, 7);
  s.disc(3, 4, 2, '#5C8A3E');
  s.disc(6, 3, 3, '#6F9B47');
  s.set(5, 1, '#8DB35B');
  s.set(2, 3, '#7AA64C');
  return s.outline();
}

function bench() {
  const s = new Sprite(12, 7);
  s.rect(1, 0, 10, 1, '#9A6A3E'); // backrest
  s.rect(1, 2, 10, 1, '#B07B49'); // seat
  s.rect(1, 3, 10, 1, '#7E5530');
  s.rect(2, 4, 1, 3, '#4A4A48'); // legs
  s.rect(9, 4, 1, 3, '#4A4A48');
  return s.outline();
}

function lampPost() {
  const s = new Sprite(6, 16);
  s.rect(2, 3, 2, 13, '#1F5559');
  s.rect(1, 15, 4, 1, '#163F42');
  s.rect(1, 0, 4, 3, '#FFE49A'); // glowing lamp
  s.set(2, 1, '#FFFFFF');
  return s.outline();
}

function flowerbed() {
  const s = new Sprite(12, 6);
  s.rect(0, 3, 12, 3, '#8A6A44');
  s.rect(0, 2, 12, 1, '#6F9B47');
  const flowers = ['#F08A9E', '#FFE49A', '#E9573F', '#FFFFFF', '#F2762E'];
  for (let x = 1; x < 12; x += 2) {
    s.set(x, 1, flowers[x % flowers.length]);
    s.set(x, 2, '#4F7A3A');
  }
  return s.outline();
}

function fountain() {
  const s = new Sprite(20, 16);
  s.rect(1, 11, 18, 4, '#D9C59A'); // stone basin
  s.rect(1, 11, 18, 1, '#EBDDBB');
  s.rect(3, 12, 14, 2, '#3F8C99'); // water
  s.rect(4, 12, 3, 1, '#8FD0D6');
  s.rect(8, 7, 4, 5, '#D9C59A'); // column
  s.rect(9, 2, 2, 5, '#8FD0D6'); // jet
  s.set(9, 1, '#FFFFFF');
  s.set(10, 1, '#FFFFFF');
  for (const [x, y] of [[7, 3], [12, 3], [6, 5], [13, 5], [5, 8], [14, 8]]) s.set(x, y, '#BEE8EA'); // spray
  return s.outline();
}

function mangrove() {
  const s = new Sprite(14, 10);
  for (const x of [3, 6, 8, 11]) { s.set(x, 9, '#5A4630'); s.set(x, 8, '#6B5236'); } // prop roots
  s.disc(4, 4, 3, '#2F5A2C');
  s.disc(9, 4, 3, '#2F5A2C');
  s.disc(7, 3, 3, '#3B6B34');
  s.set(6, 1, '#4E8442');
  s.set(9, 2, '#4E8442');
  return s.outline();
}

function shrub() {
  const s = new Sprite(9, 5);
  s.rect(2, 2, 5, 2, '#8E8B4E');
  s.set(1, 3, '#7E7B43');
  s.set(7, 3, '#7E7B43');
  s.set(3, 1, '#A3A05C');
  s.set(5, 1, '#A3A05C');
  s.set(4, 0, '#B0AD68');
  s.rect(3, 4, 3, 1, '#6E5A3C');
  return s.outline('#5C4A33');
}

/** Hotspot totem: a glowing stone base, a pole and a waving banner with a star (teal or gold). */
function totem({ cloth, clothDark, glow, gem }) {
  const s = new Sprite(18, 30);
  // glow on the ground
  s.rect(2, 27, 14, 2, glow);
  s.rect(4, 26, 10, 1, glow);
  // stone base
  s.rect(5, 23, 8, 4, '#D9C59A');
  s.rect(5, 23, 8, 1, '#EBDDBB');
  s.rect(6, 24, 6, 1, gem);
  // pole
  s.rect(8, 3, 2, 20, '#6E4C2D');
  s.set(8, 3, '#8A6338');
  s.rect(7, 1, 4, 2, '#E8B931'); // gold knob
  // banner (slight wave)
  for (let x = 10; x < 17; x++) {
    const dip = x === 13 || x === 14 ? 1 : 0;
    s.rect(x, 4 + dip, 1, 8, cloth);
    s.set(x, 11 + dip, clothDark);
  }
  s.set(12, 7, '#FFF9EC'); // star
  s.set(13, 6, '#FFF9EC');
  s.set(13, 8, '#FFF9EC');
  s.set(14, 7, '#FFF9EC');
  s.set(13, 7, '#FFF9EC');
  return s.outline();
}

/** Upright park decorations, with how often each one is picked when scattering. */
export const PARK_SPRITES = [
  { id: 'sp-tree', weight: 24 },
  { id: 'sp-palm', weight: 24 },
  { id: 'sp-ghaf', weight: 14 },
  { id: 'sp-bush', weight: 20 },
  { id: 'sp-bench', weight: 6 },
  { id: 'sp-lamp', weight: 6 },
  { id: 'sp-flowers', weight: 6 },
];

// ───────────────────────── 3D guardian (one 64×64 texture sheet) ─────────────────────────
/** Where each part sits on the guardian's texture sheet: [x, y, w, h] in sheet pixels. */
export const AVATAR_UV = {
  kandoora: [0, 0, 16, 16],
  ghutra: [16, 0, 16, 16],
  agal: [32, 0, 8, 8],
  skin: [40, 0, 8, 8],
  sandal: [48, 0, 8, 8],
  hair: [56, 0, 8, 8],
  face: [0, 16, 16, 16],
  sleeve: [16, 16, 8, 16],
};

/** The guardian's pixel texture sheet: white kandoora, white ghutra, black agal, friendly face. */
export function avatarAtlas() {
  const r = rng(21);
  const t = new Tile(64, 64, '#000000');
  const U = AVATAR_UV;
  // Kandoora: soft white cotton with a few pixel folds.
  t.rect(...U.kandoora, '#F2F0EA');
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (r() < 0.1) t.set(x, y, '#E2DED5');
  for (const x of [3, 8, 12]) for (let y = 2; y < 16; y++) if (y % 5 !== 0) t.set(x, y, '#DAD5CA');
  // Ghutra: bright white with a faint woven dot pattern.
  t.rect(...U.ghutra, '#FBFAF6');
  for (let y = 0; y < 16; y += 3) for (let x = (y / 3) % 2; x < 16; x += 4) t.set(16 + x, y, '#E6E2D8');
  // Agal: black cord with one highlight row.
  t.rect(...U.agal, '#1F1F24');
  t.rect(32, 2, 8, 1, '#3D3D45');
  // Skin and sandals.
  t.rect(...U.skin, '#C68A5E');
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (r() < 0.12) t.set(40 + x, y, '#B97D53');
  t.rect(...U.sandal, '#7A4A26');
  t.rect(48, 2, 8, 2, '#5A3416');
  t.rect(...U.hair, '#2E2018');
  // Face (front of the head): eyebrows, eyes with a shine, nose, smile and a short beard.
  const [fx, fy] = U.face;
  t.rect(fx, fy, 16, 16, '#C68A5E');
  t.rect(fx + 3, fy + 4, 3, 1, '#3A271C');
  t.rect(fx + 10, fy + 4, 3, 1, '#3A271C');
  t.rect(fx + 4, fy + 6, 2, 3, '#24170F');
  t.rect(fx + 10, fy + 6, 2, 3, '#24170F');
  t.set(fx + 4, fy + 6, '#FFFFFF');
  t.set(fx + 10, fy + 6, '#FFFFFF');
  t.rect(fx + 2, fy + 9, 2, 1, '#D99A86'); // cheeks
  t.rect(fx + 12, fy + 9, 2, 1, '#D99A86');
  t.rect(fx + 7, fy + 8, 2, 1, '#B07448'); // nose
  // Short neat beard along the jaw and chin, thin moustache, small smile.
  t.rect(fx + 1, fy + 9, 1, 5, '#3A2A20');
  t.rect(fx + 14, fy + 9, 1, 5, '#3A2A20');
  t.rect(fx + 2, fy + 13, 12, 1, '#3A2A20');
  t.rect(fx + 4, fy + 14, 8, 2, '#3A2A20');
  t.rect(fx + 6, fy + 10, 4, 1, '#3A2A20');
  t.rect(fx + 6, fy + 12, 4, 1, '#8E3B2E');
  t.set(fx + 5, fy + 11, '#8E3B2E');
  t.set(fx + 10, fy + 11, '#8E3B2E');
  // Sleeve: white cuff over a skin hand at the bottom.
  const [sx, sy] = U.sleeve;
  t.rect(sx, sy, 8, 16, '#EFEDE6');
  t.rect(sx, sy + 10, 8, 1, '#D8D3C8');
  t.rect(sx, sy + 11, 8, 5, '#C68A5E');
  return t;
}

export function makeTextures() {
  return {
    sand: sand(),
    'park-sand': parkSand(),
    'farm-sand': farmSand(),
    mud: mud(),
    desert: desert(),
    grass: grass(),
    asphalt: asphalt({ base: '#7A7B7F', dark: '#6A6B6F', light: '#8A8B8F', seed: 2 }),
    'asphalt-dark': asphalt({ base: '#4D4E54', dark: '#414247', light: '#5C5D63', seed: 3 }),
    dirt: dirt(),
    walkway: walkway(),
    hedge: hedge(),
    water: water(),
    'wall-sand': wall({ base: '#E2C08A', ledge: '#C9A570', glass: '#2F5F63', shine: '#79B2B0' }),
    'wall-beige': wall({ base: '#EBD8B5', ledge: '#D3BE96', glass: '#3B6A70', shine: '#86BDBA' }),
    'wall-white': wall({ base: '#F3EEE3', ledge: '#D8D1C1', glass: '#4F8597', shine: '#A9D6DD' }),
    'wall-terra': wall({ base: '#D9895A', ledge: '#B8683D', glass: '#2E5E62', shine: '#79B2B0', trim: '#F1DDC0' }),
    'wall-glass': glassTower(),
    'sp-tree': tree(),
    'sp-palm': datePalm(),
    'sp-ghaf': ghafTree(),
    'sp-bush': bush(),
    'sp-bench': bench(),
    'sp-lamp': lampPost(),
    'sp-flowers': flowerbed(),
    'sp-fountain': fountain(),
    'sp-mangrove': mangrove(),
    'sp-shrub': shrub(),
    'sp-totem-teal': totem({ cloth: '#2BA3A0', clothDark: '#0F5257', glow: '#8FD8D3', gem: '#2BA3A0' }),
    'sp-totem-gold': totem({ cloth: '#E8B931', clothDark: '#A97D0C', glow: '#FFE49A', gem: '#E9573F' }),
  };
}
