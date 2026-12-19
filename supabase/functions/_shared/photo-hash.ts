// Perceptual photo fingerprints (pHash + dHash), so a photo that was resized, re-saved, slightly
// cropped or screenshotted still matches the original. Exact copies are caught by the SHA-256 check.
//
// Phone photos are ~12 megapixels and a full JPEG decode takes ~2 s of CPU (too slow for an Edge
// Function), so we read the JPEG's own 1/8-size brightness preview instead: the first ("DC")
// number of every 8×8 block is that block's average brightness. We still walk the compressed data,
// but skip the expensive part (rebuilding pixels). Works with baseline JPEGs (what phone cameras
// save); anything else returns null and only the exact check applies.

type Huff = { fast: Int32Array; maxcode: Int32Array; valptr: Int32Array; mincode: Int32Array; vals: Uint8Array };

function buildHuff(counts: Uint8Array, vals: Uint8Array): Huff {
  const fast = new Int32Array(512);
  const maxcode = new Int32Array(18).fill(-1);
  const valptr = new Int32Array(17);
  const mincode = new Int32Array(17);
  let code = 0, k = 0;
  for (let len = 1; len <= 16; len++) {
    valptr[len] = k;
    mincode[len] = code;
    for (let i = 0; i < counts[len - 1]; i++) {
      if (len <= 9) {
        const shift = 9 - len;
        for (let j = 0; j < 1 << shift; j++) fast[(code << shift) | j] = (len << 8) | vals[k];
      }
      code++;
      k++;
    }
    maxcode[len] = counts[len - 1] ? code - 1 : -1;
    code <<= 1;
  }
  maxcode[17] = 0x7fffffff;
  return { fast, maxcode, valptr, mincode, vals };
}

/** The JPEG's 1/8-size brightness grid (one value per 8×8 block), or null if we can't read it. */
export function jpegLumaGrid(bytes: Uint8Array): { w: number; h: number; g: Float32Array } | null {
  try {
    return readGrid(bytes);
  } catch {
    return null;
  }
}

function readGrid(b: Uint8Array): { w: number; h: number; g: Float32Array } | null {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  const huff: Record<string, Huff> = {};
  let width = 0, height = 0, restart = 0;
  let comps: { id: number; h: number; v: number }[] = [];
  let p = 2;
  while (p < b.length) {
    if (b[p] !== 0xff) {
      p++;
      continue;
    }
    const m = b[p + 1];
    if (m === 0xff) {
      p++;
      continue;
    }
    if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7)) {
      p += 2;
      continue;
    }
    const len = (b[p + 2] << 8) | b[p + 3];
    const seg = p + 4;
    if (m === 0xc0 || m === 0xc1) {
      height = (b[seg + 1] << 8) | b[seg + 2];
      width = (b[seg + 3] << 8) | b[seg + 4];
      const n = b[seg + 5];
      comps = [];
      for (let i = 0; i < n; i++) {
        const q = seg + 6 + i * 3;
        comps.push({ id: b[q], h: b[q + 1] >> 4, v: b[q + 1] & 15 });
      }
    } else if (m === 0xc2 || m === 0xc3 || (m >= 0xc5 && m <= 0xcf && m !== 0xc8 && m !== 0xcc)) {
      return null; // progressive / lossless / arithmetic: not supported
    } else if (m === 0xc4) {
      let q = seg;
      while (q < p + 2 + len) {
        const tc = b[q] >> 4, th = b[q] & 15;
        const counts = b.subarray(q + 1, q + 17);
        let total = 0;
        for (let i = 0; i < 16; i++) total += counts[i];
        huff[`${tc}${th}`] = buildHuff(counts, b.subarray(q + 17, q + 17 + total));
        q += 17 + total;
      }
    } else if (m === 0xdd) {
      restart = (b[seg] << 8) | b[seg + 1];
    } else if (m === 0xda) {
      if (!width || !comps.length) return null;
      const ns = b[seg];
      if (ns !== comps.length) return null; // only fully interleaved scans (or greyscale)
      const tables: { dc: Huff; ac: Huff }[] = [];
      for (let i = 0; i < ns; i++) {
        const id = b[seg + 1 + i * 2], t = b[seg + 2 + i * 2];
        const ci = comps.findIndex((c) => c.id === id);
        if (ci !== i) return null;
        const dc = huff[`0${t >> 4}`], ac = huff[`1${t & 15}`];
        if (!dc || !ac) return null;
        tables.push({ dc, ac });
      }
      return decodeScan(b, seg + 1 + ns * 2 + 3, width, height, comps, tables, restart);
    }
    p += 2 + len;
  }
  return null;
}

function decodeScan(
  b: Uint8Array,
  start: number,
  width: number,
  height: number,
  comps: { h: number; v: number }[],
  tables: { dc: Huff; ac: Huff }[],
  restart: number,
) {
  const single = comps.length === 1;
  const hmax = single ? 1 : Math.max(...comps.map((c) => c.h));
  const vmax = single ? 1 : Math.max(...comps.map((c) => c.v));
  const yh = single ? 1 : comps[0].h, yv = single ? 1 : comps[0].v;
  const mcuX = Math.ceil(width / (8 * hmax)), mcuY = Math.ceil(height / (8 * vmax));
  const gw = mcuX * yh, gh = mcuY * yv;
  const grid = new Float32Array(gw * gh);
  const pred = new Int32Array(comps.length);

  let pos = start, buf = 0, cnt = 0, marker = false;
  const fill = () => {
    while (cnt <= 24) {
      let byte = 0;
      if (!marker && pos < b.length) {
        byte = b[pos];
        if (byte === 0xff) {
          const nx = b[pos + 1];
          if (nx === 0) pos += 2;
          else {
            marker = true; // a restart (or end) marker: feed zeros until we handle it
            byte = 0;
          }
        } else pos++;
      }
      buf = (buf << 8) | byte;
      cnt += 8;
    }
  };
  const decode = (t: Huff) => {
    if (cnt < 16) fill();
    const look = (buf >>> (cnt - 9)) & 511;
    const e = t.fast[look];
    if (e) {
      cnt -= e >> 8;
      return e & 255;
    }
    let len = 10;
    let code = (buf >>> (cnt - len)) & ((1 << len) - 1);
    while (code > t.maxcode[len]) {
      len++;
      if (len > 16) throw new Error('bad huffman code');
      code = (buf >>> (cnt - len)) & ((1 << len) - 1);
    }
    cnt -= len;
    return t.vals[t.valptr[len] + code - t.mincode[len]];
  };
  const receive = (s: number) => {
    if (cnt < s) fill();
    const v = (buf >>> (cnt - s)) & ((1 << s) - 1);
    cnt -= s;
    return v < 1 << (s - 1) ? v - (1 << s) + 1 : v;
  };
  const skip = (s: number) => {
    if (cnt < s) fill();
    cnt -= s;
  };

  const total = mcuX * mcuY;
  for (let n = 0; n < total; n++) {
    if (restart && n > 0 && n % restart === 0) {
      // Restart marker: drop leftover bits, step over FF Dx, reset the DC predictors.
      buf = 0;
      cnt = 0;
      marker = false;
      while (pos < b.length - 1 && !(b[pos] === 0xff && b[pos + 1] >= 0xd0 && b[pos + 1] <= 0xd7)) pos++;
      pos += 2;
      pred.fill(0);
    }
    const mx = n % mcuX, my = (n / mcuX) | 0;
    for (let c = 0; c < comps.length; c++) {
      const { dc, ac } = tables[c];
      const blocks = single ? 1 : comps[c].h * comps[c].v;
      for (let k = 0; k < blocks; k++) {
        const s = decode(dc);
        pred[c] += s ? receive(s) : 0;
        if (c === 0) {
          const bx = mx * yh + (single ? 0 : k % comps[0].h), by = my * yv + (single ? 0 : (k / comps[0].h) | 0);
          grid[by * gw + bx] = pred[0];
        }
        for (let i = 1; i < 64; ) {
          const rs = decode(ac);
          const r = rs >> 4, sz = rs & 15;
          if (sz === 0) {
            if (r !== 15) break;
            i += 16;
          } else {
            i += r + 1;
            skip(sz);
          }
        }
      }
    }
  }
  // Keep only the real picture (drop the padding blocks at the right and bottom).
  const w = Math.ceil(width / 8), h = Math.ceil(height / 8);
  const g = new Float32Array(w * h);
  for (let y = 0; y < h; y++) g.set(grid.subarray(y * gw, y * gw + w), y * w);
  return { w, h, g };
}

/** Average the grid down to cols × rows cells. */
function shrink(src: Grid, cols: number, rows: number): Float64Array {
  const out = new Float64Array(cols * rows);
  for (let y = 0; y < rows; y++) {
    const y0 = Math.floor((y * src.h) / rows), y1 = Math.max(y0 + 1, Math.floor(((y + 1) * src.h) / rows));
    for (let x = 0; x < cols; x++) {
      const x0 = Math.floor((x * src.w) / cols), x1 = Math.max(x0 + 1, Math.floor(((x + 1) * src.w) / cols));
      let s = 0, n = 0;
      for (let yy = y0; yy < y1 && yy < src.h; yy++) for (let xx = x0; xx < x1 && xx < src.w; xx++) {
        s += src.g[yy * src.w + xx];
        n++;
      }
      out[y * cols + x] = n ? s / n : 0;
    }
  }
  return out;
}

const DCT_N = 32;
const COS = (() => {
  const c = new Float64Array(8 * DCT_N);
  for (let u = 0; u < 8; u++) for (let x = 0; x < DCT_N; x++) c[u * DCT_N + x] = Math.cos(((2 * x + 1) * u * Math.PI) / (2 * DCT_N));
  return c;
})();

type Grid = { w: number; h: number; g: Float32Array };

/** One 64-bit pHash + dHash pair, as signed 64-bit integers in text (ready for a Postgres bigint). */
export type Hashes = { phash: string; dhash: string };
/** A photo's fingerprints: of the whole picture, and of its centre 90% (catches cropped copies). */
export type PhotoPrint = { full: Hashes; center: Hashes };

export function photoPrint(bytes: Uint8Array): PhotoPrint | null {
  const grid = jpegLumaGrid(bytes);
  if (!grid) return null;
  const pic = trimBars(grid);
  if (pic.w < 12 || pic.h < 10) return null;
  return { full: hashGrid(pic), center: hashGrid(crop(pic, 0.05)) };
}

function crop(g: Grid, f: number): Grid {
  const x0 = Math.round(g.w * f), y0 = Math.round(g.h * f), w = g.w - 2 * x0, h = g.h - 2 * y0;
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) out.set(g.g.subarray((y + y0) * g.w + x0, (y + y0) * g.w + x0 + w), y * w);
  return { w, h, g: out };
}

/** Cut off flat black/white bars at the edges (a screenshot of the photo in a gallery or chat). */
function trimBars(g: Grid): Grid {
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < g.g.length; i++) {
    if (g.g[i] < lo) lo = g.g[i];
    if (g.g[i] > hi) hi = g.g[i];
  }
  const range = hi - lo || 1;
  const flat = (vals: number[]) => {
    let s = 0, s2 = 0;
    for (const v of vals) {
      s += v;
      s2 += v * v;
    }
    const m = s / vals.length, sd = Math.sqrt(Math.max(0, s2 / vals.length - m * m));
    return sd < range * 0.01 && (m < lo + range * 0.06 || m > hi - range * 0.06);
  };
  const row = (y: number, x0: number, x1: number) => Array.from(g.g.subarray(y * g.w + x0, y * g.w + x1));
  const col = (x: number, y0: number, y1: number) => {
    const out: number[] = [];
    for (let y = y0; y < y1; y++) out.push(g.g[y * g.w + x]);
    return out;
  };
  let top = 0, bottom = g.h, left = 0, right = g.w;
  while (bottom - top > 10 && flat(row(top, left, right))) top++;
  while (bottom - top > 10 && flat(row(bottom - 1, left, right))) bottom--;
  while (right - left > 12 && flat(col(left, top, bottom))) left++;
  while (right - left > 12 && flat(col(right - 1, top, bottom))) right--;
  if (top === 0 && left === 0 && bottom === g.h && right === g.w) return g;
  const w = right - left, h = bottom - top, out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) out.set(g.g.subarray((y + top) * g.w + left, (y + top) * g.w + right), y * w);
  return { w, h, g: out };
}

function hashGrid(grid: Grid): Hashes {
  // pHash: the lowest 8×8 frequencies of a 32×32 shrink; each bit = above the median or not.
  const s = shrink(grid, DCT_N, DCT_N);
  const coef: number[] = [];
  for (let u = 0; u < 8; u++) {
    for (let v = 0; v < 8; v++) {
      let sum = 0;
      for (let y = 0; y < DCT_N; y++) {
        const cy = COS[u * DCT_N + y];
        for (let x = 0; x < DCT_N; x++) sum += s[y * DCT_N + x] * cy * COS[v * DCT_N + x];
      }
      coef.push(sum);
    }
  }
  const sorted = coef.slice(1).sort((a, b) => a - b);
  const median = (sorted[31] + sorted[32]) / 2;
  let ph = 0n;
  for (let i = 0; i < 64; i++) ph = (ph << 1n) | (coef[i] > median ? 1n : 0n);
  // dHash: 9×8 shrink; each bit = brighter than its right-hand neighbour or not.
  const d = shrink(grid, 9, 8);
  let dh = 0n;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) dh = (dh << 1n) | (d[y * 9 + x] > d[y * 9 + x + 1] ? 1n : 0n);
  return { phash: BigInt.asIntN(64, ph).toString(), dhash: BigInt.asIntN(64, dh).toString() };
}

/** How many of the 64 bits differ. */
export function bitDistance(a: string, b: string): number {
  let x = BigInt.asUintN(64, BigInt(a) ^ BigInt(b));
  let n = 0;
  while (x) {
    n += Number(x & 1n);
    x >>= 1n;
  }
  return n;
}

function close(a: Hashes, b: Hashes, maxBits: number) {
  return bitDistance(a.phash, b.phash) <= maxBits && bitDistance(a.dhash, b.dhash) <= maxBits;
}

/**
 * Near-identical: BOTH hashes differ in at most `maxBits` of 64 bits, comparing whole pictures and
 * whole-vs-centre (so a slightly cropped copy still matches). The database does the same comparison.
 */
export function samePhoto(a: PhotoPrint, b: PhotoPrint, maxBits: number): boolean {
  return close(a.full, b.full, maxBits) || close(a.full, b.center, maxBits) || close(a.center, b.full, maxBits);
}
