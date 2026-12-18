// Generates the pixel-art pet sprites: 8 animals x 3 growth stages x 4 idle-animation frames
// = 96 PNGs in assets/pets/, plus src/lib/pet-sprites.ts (the list the app loads).
//
// Frames: 0 = rest, 1 = breathe (upper body dips 1 px), 2 = species move (tail swish, ear
// twitch, peck, leg swap, tongue flick, flipper paddle, claw wiggle), 3 = blink.
// Run with:  node scripts/generate-pet-sprites.mjs
//
// Each sprite is drawn on a tiny 32x32 grid (side view, facing right), then gets automatic
// shading (lighter tops, darker bottoms) and a dark outline, and is enlarged 8x with
// nearest-neighbour scaling so every pixel stays crisp. No external images or packages.
//
// Stages: baby = small, round, big head + big eyes; half = medium; adult = full size + details.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const N = 32; // grid size
const UPSCALE = 16; // 32 → 512 px, so phones mostly shrink it (stays crisp) instead of blurring it up
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'assets', 'pets');
const LIST = join(ROOT, 'src', 'lib', 'pet-sprites.ts');
const FRAMES = [{}, { bob: true }, { flick: true }, { blink: true }];

const OUTLINE = '#2A1E16';
const DARK = '#3A2A1E';
const CREAM = '#F4ECDC';

const STAGES = {
  baby: { S: 0.62, head: 1.75, leg: 0.55, neck: 0.45, detail: 0 },
  half: { S: 0.82, head: 1.15, leg: 0.8, neck: 0.75, detail: 1 },
  adult: { S: 1, head: 1, leg: 1, neck: 1, detail: 2 },
};

// Ground-hugging animals are drawn a bit bigger so they fill the frame like the others.
const ZOOM = { dhub_lizard: 1.25, green_sea_turtle: 1.3, ghost_crab: 1.35 };

// ───────────────────────── tiny raster canvas ─────────────────────────
class Sprite {
  constructor(stage, zoom = 1, pose = {}) {
    this.k = { ...STAGES[stage], S: STAGES[stage].S * zoom };
    this.stage = stage;
    this.pose = pose;
    this.waist = 24; // rows above this dip by 1 px in the "breathe" frame
  }
  setWaist(y) {
    this.waist = Math.round(this.Y(y));
    this.px = Array.from({ length: N }, () => Array(N).fill(null));
    this.top = Array.from({ length: N }, () => Array(N).fill(null)); // eyes etc: not shaded
  }
  // Drawing units: a 32x32 adult space with the ground at y = 30; scaled per stage around (16, 30).
  X(x) { return 16 + (x - 16) * this.k.S; }
  Y(y) { return 30 + (y - 30) * this.k.S; }
  put(layer, x, y, c) {
    if (x >= 0 && y >= 0 && x < N && y < N) layer[y][x] = c;
  }
  ellipse(cx, cy, rx, ry, c, layer = this.px) {
    const X = this.X(cx), Y = this.Y(cy);
    const RX = Math.max(rx * this.k.S, 0.6), RY = Math.max(ry * this.k.S, 0.6);
    for (let y = Math.floor(Y - RY - 1); y <= Math.ceil(Y + RY + 1); y++) {
      for (let x = Math.floor(X - RX - 1); x <= Math.ceil(X + RX + 1); x++) {
        const dx = (x + 0.5 - X) / RX, dy = (y + 0.5 - Y) / RY;
        if (dx * dx + dy * dy <= 1) this.put(layer, x, y, c);
      }
    }
  }
  line(x0, y0, x1, y1, c, w = 1, layer = this.px) {
    const ax = this.X(x0), ay = this.Y(y0), bx = this.X(x1), by = this.Y(y1);
    const steps = Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay)) * 2) + 1;
    const W = Math.max(1, Math.round(w * this.k.S));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = Math.floor(ax + (bx - ax) * t), y = Math.floor(ay + (by - ay) * t);
      for (let oy = 0; oy < W; oy++) for (let ox = 0; ox < W; ox++) this.put(layer, x + ox, y + oy, c);
    }
  }
  dot(x, y, c, layer = this.top) {
    this.put(layer, Math.floor(this.X(x)), Math.floor(this.Y(y)), c);
  }
  /** Cartoon eye: babies get a big 2x2 eye with a shine pixel. */
  eye(x, y) {
    const ex = Math.floor(this.X(x)), ey = Math.floor(this.Y(y));
    if (this.pose.blink) {
      // closed eye: a short dark line (babies); adults' 1 px eye just disappears
      if (this.stage === 'baby') for (const ox of [0, 1]) this.put(this.top, ex + ox, ey + 1, '#1A1410');
      return;
    }
    if (this.stage === 'baby') {
      for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) this.put(this.top, ex + ox, ey + oy, '#1A1410');
      this.put(this.top, ex + 1, ey, '#FFFFFF');
    } else {
      this.put(this.top, ex, ey, '#1A1410');
    }
  }
  blush(x, y) {
    if (this.stage === 'baby') this.dot(x, y, '#F2A08C');
  }
}

// ───────────────────────── colour helpers ─────────────────────────
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (rgb) => '#' + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (h, target, t) => toHex(hex(h).map((v, i) => v + (target[i] - v) * t));
const lighten = (h, t) => mix(h, [255, 248, 230], t);
const darken = (h, t) => mix(h, [42, 30, 22], t);

// ───────────────────────── the 8 animals ─────────────────────────
function quadruped(g, o) {
  const k = g.k;
  if (g.stage === 'baby') o = { ...o, rx: o.rx * 0.82, ry: o.ry * 1.2 }; // rounder babies
  const legLen = o.leg * k.leg;
  const bodyCx = 14, bodyCy = 30 - legLen - o.ry * 0.55;
  const flick = !!g.pose.flick;
  g.setWaist(30 - legLen * 0.55);
  // far legs (darker), body, near legs
  for (const lx of [bodyCx - o.rx * 0.45, bodyCx + o.rx * 0.6]) {
    g.line(lx, bodyCy + 1, lx, 29.5, darken(o.legColor ?? o.body, 0.18), 1.6);
    if (o.sock) g.line(lx, 30 - legLen * 0.35, lx, 29.5, darken(o.sock, 0.1), 1.6);
  }
  if (o.tail) o.tail(bodyCx - o.rx, bodyCy, flick);
  g.ellipse(bodyCx, bodyCy, o.rx, o.ry, o.body);
  if (o.belly) g.ellipse(bodyCx + 0.5, bodyCy + o.ry * 0.45, o.rx * 0.75, o.ry * 0.45, o.belly);
  for (const lx of [bodyCx - o.rx * 0.65, bodyCx + o.rx * 0.4]) {
    g.line(lx, bodyCy + 1, lx, 29.5, o.legColor ?? o.body, 1.6);
    if (o.sock) g.line(lx, 30 - legLen * 0.35, lx, 29.5, o.sock, 1.6);
  }
  // neck + head (head grows relatively bigger for babies)
  const H = k.head;
  const hx = bodyCx + o.rx * 0.95 + 1.2 * H, hy = bodyCy - o.neck * k.neck - 1.2 * H;
  g.line(bodyCx + o.rx * 0.6, bodyCy - 1, hx - 0.5, hy + 0.5, o.body, 2.6 * Math.min(H, 1.2));
  if (o.ears) o.ears(hx, hy, H, flick);
  g.ellipse(hx, hy, 2.8 * H, 2.4 * H, o.head ?? o.body);
  g.ellipse(hx + 2.3 * H, hy + 0.8 * H, 1.8 * H, 1.3 * H, o.snout ?? o.head ?? o.body);
  if (o.face) o.face(hx, hy, H);
  g.dot(hx + 3.8 * H, hy + 0.5 * H, '#1A1410');
  g.eye(hx + 0.6 * H, hy - 0.9 * H);
  g.blush(hx + 0.8 * H, hy + 0.9 * H);
  return { hx, hy, H, bodyCx, bodyCy };
}

const DRAW = {
  arabian_oryx(g) {
    const d = g.k.detail;
    const hornLen = [1.2, 4.5, 8][d];
    quadruped(g, {
      body: '#F2ECDD', rx: 8.5, ry: 4.4, leg: 9, neck: 3.5, sock: DARK,
      tail: (x, y, f) => g.line(x + 0.5, y - 1, f ? x - 3 : x - 1.5, f ? y + 1 : y + 3, DARK, 1),
      ears: (hx, hy, H, f) => {
        g.line(hx - 0.5 * H, hy - 1.5 * H, hx - 2.5 * H - hornLen * 0.55, hy - 2 * H - hornLen, DARK, 1);
        g.line(hx + 1.3 * H, hy - 1.6 * H, hx - 0.2 * H - hornLen * 0.5, hy - 2.2 * H - hornLen, darken(DARK, 0.2), 1);
        g.ellipse(hx - 2 * H, hy - (f ? 0.2 : 1) * H, 1 * H, 0.7 * H, '#E6DCC6');
      },
      face: (hx, hy, H) => {
        if (d >= 1) g.line(hx + 0.2 * H, hy - 0.4 * H, hx + 3.2 * H, hy + 0.6 * H, DARK, 1);
        if (d >= 2) g.line(hx - 1.5 * H, hy + 2 * H, hx - 2.5 * H, hy + 4 * H, '#8C7A62', 1);
      },
    });
  },

  sand_gazelle(g) {
    const d = g.k.detail;
    const horn = [0.6, 3, 6][d];
    quadruped(g, {
      body: '#D9A766', belly: CREAM, rx: 7.5, ry: 4, leg: 9.5, neck: 4, legColor: '#C99555',
      tail: (x, y, f) => g.line(x + 0.5, y - 1, f ? x - 1.5 : x - 0.8, f ? y - 3 : y + 2, DARK, 1),
      ears: (hx, hy, H, f) => {
        g.line(hx - 0.4 * H, hy - 1.5 * H, hx - 1 * H, hy - 1.5 * H - horn, DARK, 1);
        if (horn > 2) g.line(hx - 1 * H, hy - 1.5 * H - horn, hx + 0.2, hy - 2 * H - horn, DARK, 1);
        g.ellipse(hx - (f ? 2.3 : 1.8) * H, hy - (f ? 1 : 1.6) * H, 0.8 * H, 1.5 * H, '#C99555');
      },
      face: (hx, hy, H) => {
        if (d >= 1) g.line(hx + 0.2 * H, hy + 0.3 * H, hx + 3.5 * H, hy + 1 * H, '#F4ECDC', 1);
        if (d >= 2) g.line(hx - 4, hy + 6, hx - 14, hy + 6.5, '#8A5A30', 1); // dark side stripe
      },
    });
  },

  arabian_red_fox(g) {
    const d = g.k.detail;
    quadruped(g, {
      body: '#D86A2E', belly: CREAM, rx: 7.5, ry: 3.8, leg: 5.5, neck: 1.5, sock: DARK, head: '#E07A3A', snout: CREAM,
      tail: (x, y, f) => {
        const ty = f ? y - 2 : y + 0.5; // tail swish up
        g.ellipse(x - 2.5, ty, 4.2, 2.4 * (d === 0 ? 1.3 : 1), '#D86A2E');
        g.ellipse(x - 5.6, ty + (f ? -0.5 : 0.5), 1.6, 1.5, CREAM);
      },
      ears: (hx, hy, H, f) => {
        const e = d === 0 ? 1.5 : 1; // babies have huge ears
        g.line(hx - 1.2 * H, hy - 1.2 * H, hx - (f ? 2.8 : 1.8) * H, hy - (f ? 3.4 : 4) * H * e, '#D86A2E', 1.8 * e);
        g.line(hx + 0.6 * H, hy - 1.2 * H, hx + 0.6 * H, hy - 4 * H * e, '#E07A3A', 1.8 * e);
        g.dot(hx + 0.6 * H, hy - 3.8 * H * e, DARK, g.top);
      },
      face: (hx, hy, H) => {
        if (d >= 2) g.line(hx + 1.5, hy + 2.5, hx + 1, hy + 5, CREAM, 1.5);
      },
    });
  },

  houbara_bustard(g) {
    const k = g.k, d = k.detail, H = k.head;
    const legLen = 5 * k.leg;
    const cx = 14, cy = 30 - legLen - 4;
    const peck = g.pose.flick ? 0.9 : 0; // head bobs forward
    g.setWaist(cy + 3);
    g.line(cx - 1, cy + 3, cx - 1.5, 29.5, '#A88550', 1);
    g.line(cx + 1.5, cy + 3, cx + 2, 29.5, '#B8925A', 1);
    g.ellipse(cx - 6, cy + 0.5, 2.5, 1.6, '#B08A55'); // tail
    g.ellipse(cx, cy, 7, 4.8 * (d === 0 ? 1.1 : 1), '#C9A36A');
    g.ellipse(cx + 1, cy + 2, 5, 2.4, '#ECE2CC');
    if (d >= 1) for (const [x, y] of [[-3, -2], [0, -3], [3, -2], [-1, -1], [2, 0], [-4, 0]]) g.dot(cx + x, cy + y, '#8A6A3C');
    const nx = cx + 5, top = cy - 4 - 6 * k.neck;
    g.line(cx + 4, cy - 2, nx + 0.5, top + 1, '#ECE2CC', 2.4);
    if (d >= 1) g.line(cx + 5.6, cy - 2, nx + 1.6, top + 2.5, '#2A2A2A', 1); // black neck ruff
    const hx = nx + 1 + peck, hy = top - 0.5 * H + peck;
    g.ellipse(hx, hy, 2.3 * H, 2 * H, '#E6D9BC');
    g.line(hx + 2 * H, hy + 0.2 * H, hx + 3.4 * H, hy + 0.5 * H, '#5A4A3A', 1);
    if (d >= 2) g.line(hx - 0.5, hy - 2, hx - 1.5, hy - 4.2, '#FFFFFF', 1); // crest
    g.eye(hx + 0.4 * H, hy - 0.6 * H);
    g.blush(hx + 0.6 * H, hy + 0.8 * H);
  },

  greater_flamingo(g) {
    const k = g.k, d = k.detail, H = k.head;
    const col = ['#D3CCC0', '#F3C6C4', '#F08A9E'][d];
    const legCol = ['#9A938A', '#E5A2A8', '#E0707F'][d];
    const legLen = 12 * k.leg;
    const cx = 14, cy = 30 - legLen - 2.5;
    g.setWaist(cy + 2.5);
    // shifts its weight: standing and folded leg swap sides
    const lx = g.pose.flick ? cx - 1 : cx + 0.5, fold = g.pose.flick ? -2 : 2;
    g.line(lx, cy + 2, lx, 29.5, legCol, 1);
    g.line(lx, cy + legLen * 0.45, lx + fold, cy + legLen * 0.6, legCol, 1); // folded leg
    g.ellipse(cx, cy, 6, 3.6 * (d === 0 ? 1.25 : 1), col);
    if (d >= 2) g.ellipse(cx - 2.5, cy - 0.5, 3, 1.5, '#1F1A1A'); // black flight feathers
    g.ellipse(cx - 5.5, cy - 0.5, 1.8, 1.2, col);
    // S-shaped neck
    const n = k.neck;
    const p1 = [cx + 4.5, cy - 1.5], p2 = [cx + 6.5, cy - 6 * n], p3 = [cx + 4, cy - 10 * n], p4 = [cx + 5.5, cy - 13 * n];
    g.line(...p1, ...p2, col, 1.6);
    g.line(...p2, ...p3, col, 1.6);
    g.line(...p3, ...p4, col, 1.6);
    const hx = p4[0] + 0.5, hy = p4[1] - 0.5 * H;
    g.ellipse(hx, hy, 2 * H, 1.7 * H, col);
    g.line(hx + 1.6 * H, hy, hx + 3 * H, hy + 1.2 * H, d === 0 ? '#4A4440' : '#F4ECDC', 1.3);
    g.dot(hx + 3 * H, hy + 1.4 * H, '#1A1410');
    g.eye(hx + 0.2 * H, hy - 0.6 * H);
  },

  dhub_lizard(g) {
    const k = g.k, d = k.detail, H = k.head;
    const col = ['#CDB884', '#BFA86E', '#B39C62'][d];
    const cx = 16, cy = 26.2;
    const f = !!g.pose.flick;
    g.setWaist(cy + 1);
    for (const lx of [cx - 4, cx + 4]) g.line(lx, cy + 1, lx - 1.5, 29.6, darken(col, 0.2), 1.4);
    g.line(cx - 6, cy + 0.3, 6, cy + 2, col, 2.4); // thick tail
    g.line(6, cy + 2, 3.5, f ? cy + 0.6 : cy + 2.6, col, 1.4); // tail tip flicks up
    if (d >= 2) for (let x = 5; x <= 10; x += 1.5) g.dot(x, cy + 0.5 + (10 - x) * 0.12, darken(col, 0.35)); // tail spikes
    g.ellipse(cx, cy, 7, 2.8 * (d === 0 ? 1.25 : 1), col);
    for (const lx of [cx - 5, cx + 3]) g.line(lx, cy + 1.2, lx + 1.6, 29.6, col, 1.6);
    if (d >= 1) for (const [x, y] of [[-4, -1], [-1, -1.5], [2, -1], [-2, 0.5], [1, 0.4]]) g.dot(cx + x, cy + y, darken(col, 0.3));
    const hx = cx + 7.5 + 0.5 * H, hy = cy - 0.6 * H;
    g.ellipse(hx, hy, 3 * H, 2 * H, lighten(col, 0.08));
    if (f) g.dot(hx + 3.4 * H, hy + 0.5 * H, '#D9534F'); // tongue flick
    g.eye(hx + 0.5 * H, hy - 0.8 * H);
    g.blush(hx + 0.8 * H, hy + 0.6 * H);
  },

  green_sea_turtle(g) {
    const k = g.k, d = k.detail, H = k.head;
    const shell = ['#5E9C74', '#4B8A62', '#3F7D58'][d];
    const skin = ['#A9C68F', '#97B880', '#8DB07A'][d];
    const paddle = !!g.pose.flick;
    g.setWaist(28);
    g.ellipse(paddle ? 7.6 : 8, paddle ? 28 : 28.5, 2.3, 1.2, darken(skin, 0.15)); // back flipper
    g.ellipse(15, 28.3, 9, 1.6, '#D9C58E'); // plastron
    g.ellipse(15, 25.5, 9, 4.6 * (d === 0 ? 1.15 : 1), shell);
    if (d >= 1) {
      for (const x of [10, 15, 20]) g.ellipse(x, 24.6, 1.6, 1.2, darken(shell, 0.25));
      if (d >= 2) for (const x of [12.5, 17.5]) g.ellipse(x, 22.8, 1.2, 0.9, darken(shell, 0.2));
    }
    if (paddle) g.ellipse(22.5, 27.4, 3.4, 1.4, skin); // front flipper mid-stroke
    else g.ellipse(21.5, 28.5, 3.8, 1.3, skin); // front flipper
    const hx = 25 + 0.6 * H, hy = 25.6 - 0.4 * H;
    g.line(23, 26.5, hx - 1, hy + 0.5, skin, 2);
    g.ellipse(hx, hy, 2.6 * H, 2 * H, skin);
    g.eye(hx + 0.4 * H, hy - 0.7 * H);
    g.blush(hx + 0.8 * H, hy + 0.6 * H);
  },

  ghost_crab(g) {
    const k = g.k, d = k.detail;
    const col = ['#F2E6C6', '#EBDDB8', '#E5D3A8'][d];
    const cx = 16, cy = 24.5;
    const up = g.pose.flick ? 1.5 : 0; // claws wiggle up
    g.setWaist(cy + 2);
    for (const s of [-1, 1]) {
      for (const [ox, oy] of [[3.5, 3.5], [5, 3], [6.5, 2.2]]) g.line(cx + s * ox, cy + 1, cx + s * (ox + 2), 29.6, darken(col, 0.2), 1);
    }
    g.ellipse(cx, cy, 6.5, 3.6 * (d === 0 ? 1.2 : 1), col);
    if (d >= 1) g.line(cx - 3, cy + 1.2, cx + 3, cy + 1.2, darken(col, 0.15), 1);
    const stalk = [1.5, 3, 4][d];
    for (const s of [-1, 1]) {
      g.line(cx + s * 2, cy - 2.5, cx + s * 2.4, cy - 2.5 - stalk, darken(col, 0.1), 1);
      const ex = Math.floor(g.X(cx + s * 2.4)), ey = Math.floor(g.Y(cy - 3 - stalk));
      for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) g.put(g.top, ex + ox - (s < 0 ? 1 : 0), ey + oy - 1, '#1A1410');
      g.put(g.top, ex + (s < 0 ? 0 : 1), ey - 1, '#FFFFFF');
    }
    // claws (adult: one big claw, like real ghost crabs)
    g.line(cx - 5, cy - 0.5, cx - 7, cy - 2.5 - up, col, 1.4);
    g.line(cx + 5, cy - 0.5, cx + 7, cy - 2.5 - up, col, 1.4);
    g.ellipse(cx - 7.5, cy - 3.5 - up, 2, 1.7, col);
    const big = d === 2 ? 1.35 : 1;
    g.ellipse(cx + 7.8, cy - 3.8 - up, 2 * big, 1.7 * big, col);
    if (d >= 1) {
      g.dot(cx - 8.6, cy - 4.6 - up, '#C98B5A');
      g.dot(cx + 8.6 + big, cy - 4.8 - up, '#C98B5A');
    }
    if (d === 0) g.blush(cx + 2, cy + 0.5);
  },
};

// ───────────────────────── shading, outline, PNG ─────────────────────────
function finish(g) {
  const src = g.px;
  const out = Array.from({ length: N }, () => Array(N).fill(null));
  const filled = (x, y) => x >= 0 && y >= 0 && x < N && y < N && (src[y][x] || g.top[y][x]);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const c = src[y][x];
      if (!c) continue;
      let v = c;
      if (!filled(x, y - 1)) v = lighten(c, 0.28);
      else if (!filled(x, y + 1)) v = darken(c, 0.22);
      else if (!filled(x - 1, y) || !filled(x + 1, y)) v = darken(c, 0.06);
      out[y][x] = v;
    }
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (g.top[y][x]) out[y][x] = g.top[y][x];
  // outline around everything
  const withLine = out.map((r) => r.slice());
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (out[y][x]) continue;
      const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => out[y + dy]?.[x + dx]);
      if (n) withLine[y][x] = OUTLINE;
    }
  }
  // soft ground shadow under the feet
  const half = Math.round(9 * g.k.S);
  for (let x = 16 - half; x <= 16 + half; x++) {
    if (!withLine[31][x]) withLine[31][x] = 'shadow';
  }
  return withLine;
}

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(grid) {
  const size = N * UPSCALE;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    const row = y * (size * 4 + 1);
    raw[row] = 0; // no filter
    for (let x = 0; x < size; x++) {
      const c = grid[Math.floor(y / UPSCALE)][Math.floor(x / UPSCALE)];
      const o = row + 1 + x * 4;
      if (!c) continue;
      const [r, gg, b] = c === 'shadow' ? [0, 0, 0] : hex(c);
      raw[o] = r;
      raw[o + 1] = gg;
      raw[o + 2] = b;
      raw[o + 3] = c === 'shadow' ? 46 : 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** "Breathe" frame: everything above the waist moves down 1 px; legs/feet stay planted. */
function breathe(grid, waist) {
  const out = grid.map((r) => r.slice());
  for (let y = waist; y >= 1; y--) out[y] = grid[y - 1].slice();
  out[0] = Array(N).fill(null);
  return out;
}

mkdirSync(OUT, { recursive: true });
for (const f of readdirSync(OUT)) if (f.endsWith('.png')) rmSync(join(OUT, f)); // drop old files
const lines = [];
for (const species of Object.keys(DRAW)) {
  lines.push(`  ${species}: {`);
  for (const stage of Object.keys(STAGES)) {
    const req = [];
    FRAMES.forEach((pose, i) => {
      const g = new Sprite(stage, ZOOM[species], pose);
      DRAW[species](g);
      let grid = finish(g);
      if (pose.bob) grid = breathe(grid, g.waist);
      const name = `${species}-${stage}-${i}.png`;
      writeFileSync(join(OUT, name), png(grid));
      req.push(`require('@/assets/pets/${name}')`);
    });
    lines.push(`    ${stage}: [${req.join(', ')}],`);
  }
  lines.push('  },');
}
writeFileSync(
  LIST,
  `// GENERATED by scripts/generate-pet-sprites.mjs — do not edit by hand; re-run the script.
// Every pet: 3 growth stages x 4 idle frames (rest, breathe, move, blink).
import type { SpeciesId } from './animals';

export type PetStage = 'baby' | 'half' | 'adult';

export const PET_FRAMES: Record<SpeciesId, Record<PetStage, number[]>> = {
${lines.join('\n')}
};
`,
);
console.log(`Wrote ${Object.keys(DRAW).length * 3 * FRAMES.length} frames to ${OUT} and ${LIST}`);
