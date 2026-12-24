// shore-erode.js: THE COAST AS A SYSTEM. Where any land meets the sea the shore is worked in four steps, all from one shore field (distance to the waterline, slope), pure JS (no three.js), CPU: 1. the SHORE FIELD shoreField(...) a grid over the land: the signed distance to the waterline in metres (+ on land, - in the water; exact Euclidean transform), the slope there, and a verdict: 'sand' on gentle ground, 'rock' where steep (tan 37 deg and over), 'water' below. 2. BEACH EROSION shoreErode(...) lowers and smooths a band round the waterline on the gentle ground: it settles to a beach profile (a gentle slope up from the waterline, a gentler one under the water) with the waves' work kept to the band; steep ground (cliffs) is left as it is, so rock stays rock. The waterline itself never moves (the profile is level at distance 0). 3. SAND beachWeight(heightAboveWater, slope, knobs) the material's rule (terrain/landforms/land-layers.js has the same one in TSL): sand from under the waterline to beachWidth above it, never on steep ground; wetBand: the dark wet sand just above the waterline. 4. FOAM AND WAVES the sea (sea/sea.js) draws the shore waves and foam lines at the waterline; shoreKnobs maps the knobs (foam, waveHeight) onto it. Knobs (SHORE_SCHEMA, tier 'essential' or 'more'): beachWidth (m), beachSlope, sandColour, foam, waveHeight, wetBand (m), erosion (0..1: how much of the band settles); Ultra shore: wavePeriod, breakRatio, surfReach, runUp, foamWidth, foamBreakup, tint, caustics, causticScale. shoreLand(heightAt, { level, box, cell, knobs }) -> { heightAt, field, stats, update(box) }: the land with its beach, a cached grid over the box (the painted land's area) sampled bilinear; outside the box, or where the profile has no say, the raw height. update(box) re-works only that box (a land stroke), well under a second for a 600 m box at 2 m.
import { landCache, stableHash, canon } from './land-cache.js';
export const SHORE_SCHEMA = {
  beachWidth: { type: 'number', default: 8, min: 0, max: 40, step: 0.5, unit: 'm', desc: 'how far up from the waterline the sand beach reaches (metres along the ground)', words: ['wide beach', 'narrow beach', 'sandy shore'], tier: 'essential', group: 'shore' },
  beachSlope: { type: 'number', default: 0.07, min: 0.02, max: 0.25, step: 0.005, desc: 'how steeply the beach rises from the waterline (rise over run; 0.07 is four degrees)', words: ['gentle beach', 'steep beach', 'shelving'], tier: 'more', group: 'shore' },
  erosion: { type: 'number', default: 1, min: 0, max: 1, step: 0.01, desc: 'how much the waves work the shore: 0 leaves the land as it was, 1 settles the band into a beach', words: ['eroded shore', 'untouched shore'], tier: 'essential', group: 'shore' },
  wetBand: { type: 'number', default: 0.6, min: 0, max: 3, step: 0.05, unit: 'm', desc: 'height of the dark wet sand above the waterline, in metres', words: ['wet sand', 'dry beach'], tier: 'more', group: 'shore' },
  sandColour: { type: 'color', default: '#cdb487', desc: 'the sand\'s colour (from the photo when the scene has one)', words: ['pale sand', 'golden sand', 'black sand'], tier: 'essential', group: 'shore' },
  foam: { type: 'number', default: 1, min: 0, max: 2, step: 0.01, desc: 'how much foam lines the waterline', words: ['more foam', 'no surf', 'surf line'], tier: 'essential', group: 'shore' },
  waveHeight: { type: 'number', default: 0.7, min: 0, max: 3, step: 0.01, unit: 'm', desc: 'height of the breakers arriving at the shore, crest to trough (they grow as the water shoals, then break and shrink to the waterline)', words: ['bigger shore waves', 'calm lapping', 'surf', 'breakers'], tier: 'essential', group: 'shore' },
  /* breakers on a travel-time field, the foam line, depth colour, caustics */
  wavePeriod: { type: 'number', default: 6, min: 3, max: 16, step: 0.1, unit: 's', desc: 'seconds between breakers (long periods: slow rollers far apart; short: a quick chop)', words: ['long swell', 'short waves', 'rollers'], tier: 'more', group: 'shore' },
  breakRatio: { type: 'number', default: 0.8, min: 0.3, max: 1.2, step: 0.01, desc: 'how tall a wave can stand over water of a depth before it breaks (height over depth; 0.8 is a beach, lower spills sooner)', words: ['spilling', 'plunging'], tier: 'expert', group: 'shore' },
  surfReach: { type: 'number', default: 120, min: 20, max: 400, step: 1, unit: 'm', desc: 'how far out from the waterline the shore waves start', words: ['wide surf zone', 'narrow surf'], tier: 'more', group: 'shore' },
  runUp: { type: 'number', default: 0.22, min: 0, max: 1.5, step: 0.01, unit: 'm', desc: 'how high each wave washes up the beach before it drains back (metres of height)', words: ['swash', 'washing up', 'still waterline'], tier: 'more', group: 'shore' },
  foamWidth: { type: 'number', default: 1.6, min: 0, max: 8, step: 0.05, unit: 'm', desc: 'width of the white foam line that follows the water\'s edge', words: ['foam line', 'thin foam edge', 'wide foam'], tier: 'essential', group: 'shore' },
  foamBreakup: { type: 'number', default: 0.3, min: 0, max: 1, step: 0.01, desc: 'how broken the foam line is (0: one unbroken line; 1: drifting patches)', words: ['patchy foam', 'unbroken foam'], tier: 'more', group: 'shore' },
  tint: { type: 'color', default: '#70c4f0', desc: 'the colour white sand takes under a metre of clear water (blue: over yellow sand it reads turquoise, darker and bluer with depth; from the photo\'s shallows when it has them)', words: ['turquoise shallows', 'clear water', 'murky water', 'green water'], tier: 'essential', group: 'shore' },
  caustics: { type: 'number', default: 1, min: 0, max: 3, step: 0.01, desc: 'how strongly the sun\'s light nets dance on the shallow seabed', words: ['caustics', 'light on the seabed', 'dappled'], tier: 'essential', group: 'shore' },
  causticScale: { type: 'number', default: 2.4, min: 0.5, max: 8, step: 0.1, unit: 'm', desc: 'size of the caustic net on the seabed', words: ['fine caustics', 'broad caustics'], tier: 'more', group: 'shore' },
  rockSlope: { type: 'number', default: 0.75, min: 0.3, max: 2, step: 0.01, desc: 'rise over run from which ground counts as rock, not sand (0.75 is 37 degrees)', words: ['rockier', 'sandier'], tier: 'expert', group: 'shore' },
};
export const shoreKnobs = (k = {}) => { const o = {}; for (const [n, d] of Object.entries(SHORE_SCHEMA)) { const v = k?.[n]; o[n] = d.type === 'color' ? (typeof v === 'string' ? v : d.default) : Number.isFinite(+v) && v !== null && v !== '' ? Math.min(d.max, Math.max(d.min, +v)) : d.default; } return o; };

const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** the material's rule, in one place (land-layers.js repeats it in TSL): the sand's share at a height above the waterline on ground of a slope (rise over run) */
export function beachWeight(hAbove, slope, k) {
  k = shoreKnobs(k); const steep = sm(k.rockSlope * 0.7, k.rockSlope * 1.3, slope), top = Math.max(0.3, k.beachWidth * k.beachSlope);   /* beachWidth is along the ground: the sand reaches beachWidth x beachSlope up */
  return (1 - sm(top * 0.8, top * 1.2, hAbove)) * sm(-4, -2, hAbove) * (1 - steep);
}
/** the wet sand: 1 just above the waterline, fading to 0 at wetBand m above it */
export const wetWeight = (hAbove, k) => { k = shoreKnobs(k); return k.wetBand <= 0 ? 0 : sm(-0.3, 0.05, hAbove) * (1 - sm(k.wetBand * 0.5, k.wetBand, hAbove)); };

/** exact Euclidean distance transform of a boolean grid (Felzenszwalb & Huttenlocher 2012): for every cell the distance in cells to the nearest cell where mask is true */
function edt(mask, n, m) {
  const INF = 1e20, f = new Float64Array(Math.max(n, m)), d = new Float64Array(Math.max(n, m)), v = new Int32Array(Math.max(n, m)), z = new Float64Array(Math.max(n, m) + 1), out = new Float64Array(n * m);
  for (let k = 0; k < n * m; k++) out[k] = mask[k] ? 0 : INF;
  const pass = (len, get, set) => {
    for (let q = 0; q < len; q++) f[q] = get(q);
    let kk = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < len; q++) { let s; for (;;) { const p = v[kk]; s = ((f[q] + q * q) - (f[p] + p * p)) / (2 * q - 2 * p); if (s <= z[kk] && kk > 0) kk--; else break; } if (s <= z[kk]) { v[kk] = q; z[kk] = -INF; z[kk + 1] = INF; } else { kk++; v[kk] = q; z[kk] = s; z[kk + 1] = INF; } }
    kk = 0; for (let q = 0; q < len; q++) { while (z[kk + 1] < q) kk++; const p = v[kk]; d[q] = (q - p) * (q - p) + f[p]; }
    for (let q = 0; q < len; q++) set(q, d[q]);
  };
  for (let i = 0; i < n; i++) pass(m, (j) => out[j * n + i], (j, x) => { out[j * n + i] = x; });
  for (let j = 0; j < m; j++) pass(n, (i) => out[j * n + i], (i, x) => { out[j * n + i] = x; });
  for (let k = 0; k < n * m; k++) out[k] = Math.sqrt(out[k]);
  return out;
}

/** the shore field over a height grid hf (n x n, origin x0 z0, spacing cell): sdf (m, + on land), slope (rise over run), kind 0 water, 1 sand, 2 rock (gentle or steep ground right at the waterline) */
export function shoreField(hf, n, x0, z0, cell, level, k) {
  k = shoreKnobs(k); const water = new Uint8Array(n * n), land = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) { if (hf[i] < level) water[i] = 1; else land[i] = 1; }
  const dToWater = edt(water, n, n), dToLand = edt(land, n, n), sdf = new Float32Array(n * n), slope = new Float32Array(n * n), kind = new Uint8Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = j * n + i, im = Math.max(0, i - 1), ip = Math.min(n - 1, i + 1), jm = Math.max(0, j - 1), jp = Math.min(n - 1, j + 1);
    const gx = (hf[j * n + ip] - hf[j * n + im]) / ((ip - im) * cell), gz = (hf[jp * n + i] - hf[jm * n + i]) / ((jp - jm) * cell);
    slope[a] = Math.hypot(gx, gz); sdf[a] = water[a] ? -(dToLand[a] - 0.5) * cell : (dToWater[a] - 0.5) * cell; kind[a] = water[a] ? 0 : slope[a] >= k.rockSlope ? 2 : 1;
  }
  return { n, x0, z0, cell, sdf, slope, kind };
}

/** a box blur of a grid (radius r cells, passes times): slopes and the waterline are read from the land with its centimetre noise taken out */
function blur(src, n, r, passes) {
  const a = Float32Array.from(src), b = new Float32Array(n * n);
  for (let p = 0; p < passes; p++) { for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let q = 0, c = 0; for (let o = -r; o <= r; o++) { const ii = i + o; if (ii < 0 || ii >= n) continue; q += a[j * n + ii]; c++; } b[j * n + i] = q / c; }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let q = 0, c = 0; for (let o = -r; o <= r; o++) { const jj = j + o; if (jj < 0 || jj >= n) continue; q += b[jj * n + i]; c++; } a[j * n + i] = q / c; } }
  return a;
}

/**
 * Work the shore: on gentle ground within the band round the waterline the land settles to a beach profile (above the waterline: level + beachSlope * distance; under it: a shelf at twice that
 * slope), blended by the erosion knob and faded out with distance from the waterline (beyond about 2.2 x beachWidth) and with steepness (cliffs stay). Then two smoothing passes inside the band.
 * Returns a new height array; hf is not changed.
 */
export function shoreErode(hf, n, x0, z0, cell, level, knobs) {
  const k = shoreKnobs(knobs), F = shoreField(blur(hf, n, Math.max(1, Math.round(3 / cell)), 2), n, x0, z0, cell, level, k), out = Float32Array.from(hf), W = Math.max(0.5, k.beachWidth), bandOut = W * 2.2, bandIn = Math.max(6, W * 1.2);
  const wt = new Float32Array(n * n), sd = Float32Array.from(F.sdf), tb = new Float32Array(n * n), rb = Math.max(1, Math.round(1.5 / cell * 2));   /* the waves smooth the waterline's wiggle: the distance field is blurred (box, two passes) before the profile is cut from it */
  for (let pass = 0; pass < 3; pass++) { for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let q = 0, c = 0; for (let o = -rb; o <= rb; o++) { const ii = i + o; if (ii < 0 || ii >= n) continue; q += sd[j * n + ii]; c++; } tb[j * n + i] = q / c; }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let q = 0, c = 0; for (let o = -rb; o <= rb; o++) { const jj = j + o; if (jj < 0 || jj >= n) continue; q += tb[jj * n + i]; c++; } sd[j * n + i] = q / c; } }
  for (let a = 0; a < n * n; a++) {
    const d = sd[a], steep = sm(k.rockSlope * 0.7, k.rockSlope * 1.3, F.slope[a]); if (steep >= 0.999) continue;
    const reach = d >= 0 ? 1 - sm(W * 1.1, bandOut, d) : 1 - sm(bandIn * 0.5, bandIn, -d); if (reach <= 0) continue;
    const target = d >= 0 ? level + k.beachSlope * d : level + 2 * k.beachSlope * d, w = reach * (1 - steep) * k.erosion;
    wt[a] = w; out[a] = hf[a] + (target - hf[a]) * w;
  }
  /* two light smoothing passes inside the band (a 3 x 3 mean weighted by the band weight), so the profile has no cell-scale stair */
  const tmp = new Float32Array(n * n);
  for (let pass = 0; pass < 2; pass++) {
    tmp.set(out);
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const a = j * n + i, w = wt[a] * 0.8; if (w <= 0) continue;
      const m = (tmp[a - 1] + tmp[a + 1] + tmp[a - n] + tmp[a + n] + tmp[a - n - 1] + tmp[a - n + 1] + tmp[a + n - 1] + tmp[a + n + 1] + tmp[a] * 4) / 12; out[a] = tmp[a] + (m - tmp[a]) * w; }
  }
  return out;
}

/** bilinear sample of a grid of side m (row length m) */
const bil = (g, m, fx, fz) => { fx = Math.min(Math.max(fx, 0), m - 1.001); fz = Math.min(Math.max(fz, 0), m - 1.001); const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j; return (g[j * m + i] * (1 - u) + g[j * m + i + 1] * u) * (1 - v) + (g[(j + 1) * m + i] * (1 - u) + g[(j + 1) * m + i + 1] * u) * v; };

/**
 * The land with its shore, in tiles made when first asked (a tile is 64 cells, 128 m at 2 m): heightAt (the land before the shore, m) is sampled over the tile and a margin, the shore worked on that
 * square, and the tile keeps only the change (worked minus raw) at its cells; the point's own raw height plus that change (bilinear) is the answer, so every detail of the land stays. A tile with no
 * waterline in it costs one scan and keeps nothing. update(box) forgets the tiles a land stroke can reach (the box padded by the band); they are made again as the ground asks for them.
 */
export function shoreLand(heightAt, o = {}) {
  const level = Number.isFinite(+o.level) ? +o.level : 0, k = shoreKnobs(o.knobs), cell = o.cell ?? 2, TN = 64, TS = TN * cell, W = Math.max(0.5, k.beachWidth), reach = W * 2.2 + 3 * 2 * 1.5 + 8, pc = Math.ceil(reach / cell) + 4;
  const now = () => (globalThis.performance ?? Date).now(), S = { made: 0, empty: 0, ms: 0 };
  /* THE LAND CACHE: o.cacheKey names the land under the shore (scene-fill.js: the base land, the landforms, the seabed); its tiles are remembered by that key with the shore's own numbers (colours left out), so an open does not scan the whole coast again. update(box, key) follows a land stroke: the tiles it can reach are forgotten and the rest are kept under the new key; key null: not kept (a stroke still being painted) */
  const shoreSig = () => canon([level, Object.fromEntries(Object.entries(k).filter(([n]) => SHORE_SCHEMA[n]?.type !== 'color')), cell]);
  let ck = o.cacheKey ? stableHash(o.cacheKey + '|' + shoreSig()) : null, hit = ck ? landCache.get(ck) : null, rec = ck ? (hit?.shore ? hit : { shore: new Map() }) : null, tiles = rec ? rec.shore : new Map();
  const off = k.erosion <= 0 || k.beachWidth <= 0;
  /*
 * a tile is made in two parts, sampled over its square (m x m heights, the cost) and worked (shoreErode). tileOf does both at once (a caller that needs the answer now);
 * warm(x, z, deadline) samples cell by cell and stops at the deadline, keeping its place in pend, so a caller with a time budget (follow-ground) can build a tile over several frames and ask heightAt only once it is ready
 */
  const pend = new Map();
  function finishTile(key, raw, lo, hi, m, x0, z0, t0) {
    let T; if (!(lo < level && hi >= level)) T = { none: true };
    else { const hf = shoreErode(raw, m, x0, z0, cell, level, k), d = new Float32Array((TN + 1) * (TN + 1)); let any = false;
      for (let j = 0; j <= TN; j++) for (let i = 0; i <= TN; i++) { const v = hf[(j + pc) * m + i + pc] - raw[(j + pc) * m + i + pc]; d[j * (TN + 1) + i] = v; if (Math.abs(v) > 1e-4) any = true; }
      T = any ? { d } : { none: true }; }
    if (T.none) S.empty++; S.made++; S.ms += now() - t0; tiles.set(key, T); pend.delete(key); if (ck) landCache.put(ck, rec); return T;
  }
  function tileOf(ti, tj) {
    const key = ti + ',' + tj; let T = tiles.get(key); if (T) return T;
    const t0 = now(), m = TN + 1 + 2 * pc, x0 = ti * TS - pc * cell, z0 = tj * TS - pc * cell, raw = new Float32Array(m * m); let lo = Infinity, hi = -Infinity;
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const h = heightAt(x0 + i * cell, z0 + j * cell); raw[j * m + i] = h; if (h < lo) lo = h; if (h > hi) hi = h; }
    return finishTile(key, raw, lo, hi, m, x0, z0, t0);
  }
  /** true when the tile under (x, z) is made (or the shore is off); false after sampling as much as the deadline (a performance.now() time) allowed: ask again next frame */
  function warm(x, z, deadline) {
    if (off) return true; if (E.coarse != null && Math.abs(heightAt(x, z) - level) > E.coarse) return true;   /* the ground rings (follow-ground.js) keep the shore only where the land is within E.coarse metres of the waterline */
    const ti = Math.floor(x / TS), tj = Math.floor(z / TS), key = ti + ',' + tj; if (tiles.has(key)) return true;
    let P = pend.get(key); const m = TN + 1 + 2 * pc;
    if (!P) pend.set(key, P = { raw: new Float32Array(m * m), c: 0, lo: Infinity, hi: -Infinity, x0: ti * TS - pc * cell, z0: tj * TS - pc * cell, t0: now() });
    const raw = P.raw, tot = m * m; while (P.c < tot) { const j = (P.c / m) | 0, i = P.c - j * m, h = heightAt(P.x0 + i * cell, P.z0 + j * cell); raw[P.c++] = h; if (h < P.lo) P.lo = h; if (h > P.hi) P.hi = h; if (now() > deadline) break; }
    if (P.c < tot) return false; finishTile(key, raw, P.lo, P.hi, m, P.x0, P.z0, P.t0); return true;
  }
  const E = {
    level, knobs: k, cell, stats0: S, warm, coarse: null,
    /*hs-skip*/ get reach() { return reach; },
    /*hs-skip*/ /** what a land stroke can change in the coast: its box padded by the band (reach + 4). The coast tiles update(box) forgets are whole tiles, but the ones beyond this pad are made again to the same numbers. The caches of this land's heights (the height grid, the height store) forget this much */
    /*hs-skip*/ span(box) { if (!box) return null; const p = reach + 4; return { x0: box.x0 - p, z0: box.z0 - p, x1: box.x1 + p, z1: box.z1 + p }; },
    heightAt(x, z) {
      const h = heightAt(x, z); if (off) return h; if (E.coarse != null && Math.abs(h - level) > E.coarse) return h;
      const ti = Math.floor(x / TS), tj = Math.floor(z / TS), T = tileOf(ti, tj); if (T.none) return h;
      return h + bil(T.d, TN + 1, (x - ti * TS) / cell, (z - tj * TS) / cell);
    },
    /** forget the tiles a land stroke's box can change (padded by the band); they are made again when the ground next asks. Returns the number forgotten. */
    update(box, key) {
      pend.clear();
      if (key !== undefined) { tiles = new Map(tiles); ck = key ? stableHash(key + '|' + shoreSig()) : null; rec = ck ? { shore: tiles } : null; if (ck) landCache.put(ck, rec, false); }
      if (!box) { const n = tiles.size; tiles.clear(); return n; }
      const p = reach + 4, a = Math.floor((box.x0 - p) / TS), b = Math.floor((box.x1 + p) / TS), c = Math.floor((box.z0 - p) / TS), d = Math.floor((box.z1 + p) / TS); let n = 0;
      for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) if (tiles.delete(i + ',' + j)) n++; return n;
    },
    /** make every tile under a box now (the ground would on its first draw); returns ms */
    prepare(box) { const t0 = now(), a = Math.floor(box.x0 / TS), b = Math.floor(box.x1 / TS), c = Math.floor(box.z0 / TS), d = Math.floor(box.z1 / TS); for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) tileOf(i, j); return Math.round((now() - t0) * 10) / 10; },
    /** the shore in numbers over a box: shoreline samples (cells just above the waterline, from the land before the shore) with the slope there, the sand's share on the gentle ones (the worked land's material), the rock's on the steep ones */
    stats(box) {
      const n = Math.ceil(Math.max(box.x1 - box.x0, box.z1 - box.z0) / cell) + 1, raw = new Float32Array(n * n), hf = new Float32Array(n * n);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = box.x0 + i * cell, z = box.z0 + j * cell; raw[j * n + i] = heightAt(x, z); hf[j * n + i] = E.heightAt(x, z); }
      const Fr = shoreField(raw, n, box.x0, box.z0, cell, level, k), Fw = shoreField(hf, n, box.x0, box.z0, cell, level, k); let gentle = 0, sand = 0, steep = 0, rock = 0, total = 0;
      for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const a = j * n + i, d = Fr.sdf[a]; if (d < 0 || d > cell * 1.2) continue; total++;
        const w = beachWeight(hf[a] - level, Fw.slope[a], k); if (Fr.slope[a] < k.rockSlope * 0.7) { gentle++; if (w >= 0.5) sand++; } else if (Fr.slope[a] >= k.rockSlope * 1.3) { steep++; if (w < 0.5) rock++; } }
      return { shoreline: total, gentle, sandShare: gentle ? sand / gentle : null, steep, rockShare: steep ? rock / steep : null };
    },
  };
  return E;
}

/* THE FIT CONTRACT: ref = { words, beach: cropStats (the sand or shingle crop: colours [{ hex | rgb, luma, share }]), water: cropStats (the shallows: their tint), size_m: { width } } (any may be missing; a missing one keeps the default). */
export function fitShore(ref = {}) {
  const out = {}, w = String(ref.words ?? '').toLowerCase();
  const cs = [...(ref.beach?.colours ?? [])].filter((c) => c.hex || c.rgb), hexOf = (c) => c.hex ?? '#' + c.rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
  if (cs.length) { const lit = cs.sort((a, b) => (b.share ?? 0) - (a.share ?? 0))[0]; out.sandColour = hexOf(lit); }
  if (ref.size_m?.width) out.beachWidth = Math.min(40, Math.max(2, ref.size_m.width));
  if (/\b(wide|broad|long)\b[^.]*\b(beach|sands?|shore)\b/.test(w)) out.beachWidth = Math.max(out.beachWidth ?? 0, 20);
  if (/\b(narrow|thin|small)\b[^.]*\b(beach|sands?|shore)\b|\bpocket beach\b/.test(w)) out.beachWidth = Math.min(out.beachWidth ?? 99, 4);
  if (/\b(steep|shingle|pebble)\b[^.]*\b(beach|shore)\b/.test(w)) out.beachSlope = 0.14;
  if (/\b(black sand|volcanic)\b/.test(w)) out.sandColour = '#2c2a28';
  if (/\b(surf|breakers?|big waves?|rollers?)\b/.test(w)) { out.waveHeight = 1.4; out.foam = 1.5; out.surfReach = 180; }
  if (/\b(calm|lapping|still|gentle)\b/.test(w)) { out.waveHeight = 0.25; out.foam = 0.7; out.runUp = 0.1; }
  /* Ultra shore: the shallows' tint from the photo's water crop (its most cyan, lightest colour: the shallows over sand), else the words */
  const ws = [...(ref.water?.colours ?? [])].filter((c) => c.hex || c.rgb), rgbOf = (c) => c.rgb ?? [1, 3, 5].map((i) => parseInt(c.hex.slice(i, i + 2), 16));
  if (ws.length) { const best = ws.map((c) => { const [r, g, b] = rgbOf(c); return { c, k: (g + b) / 2 - r + (r + g + b) / 6 }; }).sort((x, y) => y.k - x.k)[0].c, sh = rgbOf(best), sand = rgbOf({ hex: out.sandColour ?? SHORE_SCHEMA.sandColour.default });
    const q = sh.map((v, i) => v / Math.max(sand[i], 20)), m = Math.max(...q, 1e-3);   /* the shallows are the sand seen through the water: the tint is their ratio */
    out.tint = '#' + q.map((v) => Math.round(Math.min(255, (v / m) * 240)).toString(16).padStart(2, '0')).join(''); }
  else if (/\b(murky|muddy|green water|estuary)\b/.test(w)) out.tint = '#9cc79a'; else if (/\b(turquoise|tropical|caribbean|lagoon|crystal)\b/.test(w)) out.tint = '#5cc8f6';
  if (/\b(murky|muddy|no caustics)\b/.test(w)) out.caustics = 0.2; else if (/\b(caustics|crystal|clear water)\b/.test(w)) out.caustics = 1.6;
  if (/\b(no surf|glassy)\b/.test(w)) { out.waveHeight = 0.05; out.runUp = 0.04; }
  if (/\b(no foam|glassy)\b/.test(w)) out.foam = 0;
  if (/\b(dry|bone dry)\b/.test(w)) out.wetBand = 0.1; else if (/\b(wet sand|damp)\b/.test(w)) out.wetBand = 1.5;
  return shoreKnobs(out);
}
export const fit = fitShore;
