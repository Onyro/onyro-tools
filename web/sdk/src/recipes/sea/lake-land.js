// lake-land.js: THE LAND ANSWERS THE LAKE. One record per lake in the scene: recipes.landscape.lakes[] = { id, outline: [[x, z] x 5], level: 'auto' | metres, seed, preset, knobs: { basinDepth, shelf, berm, humps, erosion, wetMargin, outlet } }. The outline is a smooth closed spline (centripetal Catmull-Rom) through the nodes. The land is solved on a small grid round the lake (cells of 0.4 to 1.5 m) and added to the ground as a delta, so moving a node re-solves only that lake (a few ms on the CPU). What the land does (each a knob, LAKE_LAND_SCHEMA): basin hollowed inside the outline: a shallow shelf by the shore (`shelf` m wide), then down to `basinDepth` m, a gently uneven floor berm a low bank just outside the shore, broken into pieces by noise along the shore (never a ring) humps lakeside mounds scattered in groups round the shore, varied in size and height outlet a low notch at the rim's lowest side, where an outlet would run; it stays above the level erosion wash lines down the banks toward the water, high banks cut back to a slope, the bank band smoothed wetMargin how far above the level the bank stays dark and wet (wetAt; the swash wobbles along the shore) level 'auto': from the ground along the outline (its lower third), then a bank is raised wherever the ground is lower, so the water never leaks; the outlet notch is the lowest point of the rim API lakeSpec({ id, x, z, r, nodes, seed, preset, knobs }) -> a default record (five nodes round (x, z), radius r, jittered) outlineOf(lake, perSeg) -> the closed spline as [[x, z],...] moveNode(lake, i, [x, z]) / insertNode(lake, i) / removeNode(lake, i) -> a new record (never mutates); insertNode puts a node on the spline after node i; a lake keeps at least 3 nodes solveLake(lake, groundAt) -> { id, level, spill, outlet, grid, bounds, seed, area, perimeter, maxDepth, apply(x, z, h), wetAt(x, z), inside(x, z, pad), keepOut, ms } lakeLand(lakes, baseAt) -> { heightAt, solved, update(lake) -> { ms, dirty }, remove(id), keepOut, inLake(x, z, pad), wetAt } lakeLedger(scene, solved, ledger) -> writes land.lake.<id> into the build ledger (from:
import { mulberry, hashSeed } from '../util.js';
import { lakeLifeOf } from './lake-life.js';
import { SHAPE_KNOB, shapeOf, terraformGrid, changeOf } from '../terrain/terraform.js';

const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const r2 = (v) => Math.round(v * 100) / 100;
const num = (def, min, max, desc, unit, words, tier = 'essential') => ({ type: 'number', default: def, min, max, desc, ...(unit ? { unit } : {}), words, tier, group: 'lake-land', rebuilds: 'local' });

/* the knobs (the shared shape, sdk/src/materials/schema.js) and their hand-written words for the planner */
export const LAKE_LAND_SCHEMA = {
  basinDepth: num(2.4, 0.3, 12, 'how deep the middle of the lake is below the water', 'm', ['deep lake', 'shallow lake', 'depth']),
  shelf: num(3, 0.5, 12, 'width of the shallow shelf along the shore before it drops away (reeds grow on it)', 'm', ['shallows', 'shallow edge', 'shelf', 'wading edge']),
  berm: num(0.45, 0, 2, 'height of the low, broken bank just outside the shore', 'm', ['bank', 'berm', 'raised bank', 'lip']),
  humps: num(0.6, 0, 1, 'how many lakeside mounds there are and how tall (0 none)', '', ['humps', 'mounds', 'hummocks', 'lakeside humps', 'bumpy shore']),
  erosion: num(0.5, 0, 1, 'wash lines down the banks and how much the bank is worn soft (0 crisp, 1 worn)', '', ['erosion', 'worn banks', 'washed banks', 'gullies', 'soft banks']),
  wetMargin: num(0.35, 0, 1.5, 'how far above the water the bank stays dark and wet', 'm', ['wet margin', 'wet bank', 'muddy edge', 'damp shore']),
  outlet: num(1, 0, 1, 'a low notch in the rim where an outlet would run (0 none, 1 cut down to the water)', '', ['outlet', 'overflow', 'spillway', 'notch']),
  shape: { ...SHAPE_KNOB, group: 'lake-land' },
};
export const LAKE_LAND_DEFAULTS = Object.fromEntries(Object.entries(LAKE_LAND_SCHEMA).map(([k, d]) => [k, d.default]));
const clampKnobs = (o) => { const out = {}; for (const [k, d] of Object.entries(LAKE_LAND_SCHEMA)) if (o?.[k] != null && Number.isFinite(+o[k])) out[k] = Math.min(d.max, Math.max(d.min, +o[k])); return out; };

/* presets: variations of the one lake land, each with the words that reach it */
export const LAKE_LAND_PRESETS = {
  'lake-meadow': { name: 'Meadow lake', words: ['lake', 'meadow lake', 'calm lake', 'small lake'], knobs: {}, water: { clarity: 1.5, absorb: '#6f8f68', deep: '#0c241d', depthTint: 0.92, turbidity: 0.1, silt: '#5f5a3e', silver: 0.18 } },
  'lake-tarn': { name: 'Mountain tarn', words: ['tarn', 'mountain lake', 'alpine lake', 'corrie lake', 'glacial lake'], knobs: { basinDepth: 6, shelf: 1.2, berm: 0.7, humps: 0.9, erosion: 0.35, wetMargin: 0.2, outlet: 0.9 }, water: 'alpine-lake-still' },
  'lake-mere': { name: 'Reedy mere', words: ['mere', 'marsh lake', 'reedy lake', 'shallow lake', 'fen', 'lagoon'], knobs: { basinDepth: 1.1, shelf: 7, berm: 0.25, humps: 0.4, erosion: 0.7, wetMargin: 0.7, outlet: 0.5 }, water: 'scottish-loch' },
  'lake-hollow': { name: 'Lake in a hollow', words: ['kettle lake', 'hollow lake', 'round lake', 'lake in a hollow'], knobs: { basinDepth: 3.5, shelf: 2, berm: 0.1, humps: 0.25, erosion: 0.8, wetMargin: 0.3, outlet: 0 }, water: { clarity: 2.2, absorb: '#5f9a86', deep: '#0b2c2c', depthTint: 0.9, turbidity: 0.06, silver: 0.2 } },
};
/** the preset whose words fit a phrase best (none: the meadow lake) */
export function lakePresetFor(words = '') {
  const w = String(words).toLowerCase(); let best = 'lake-meadow', score = 0;
  for (const [id, p] of Object.entries(LAKE_LAND_PRESETS)) for (const k of p.words) if (w.includes(k) && k.length > score) { best = id; score = k.length; }
  return best;
}
export const knobsOfLake = (lake) => ({ ...LAKE_LAND_DEFAULTS, ...(LAKE_LAND_PRESETS[lake?.preset]?.knobs ?? {}), ...clampKnobs(lake?.knobs) });
/** the lake's water look by its preset: a preset-water id (string) or knob values; the lake's own style (lakes[].style) wins in lake-draw.js (a meadow lake is dark green-brown, not the default clear turquoise) */
export const lakeWaterOf = (lake) => LAKE_LAND_PRESETS[lake?.preset]?.water ?? LAKE_LAND_PRESETS['lake-meadow'].water;

// ---------------------------------------------------------------- the record and its nodes
/** a default lake: `nodes` nodes (5) round (x, z) at radius r (18 m), each pushed in or out a little so it is not a circle */
export function lakeSpec({ id = 'lake-1', x = 0, z = 0, r = 18, nodes = 5, seed = 1, preset = 'lake-meadow', knobs = {}, life = {} } = {}) {
  const rng = mulberry(hashSeed(String(id), seed)), a0 = rng() * Math.PI * 2, n = Math.max(3, Math.min(12, nodes | 0)), outline = [];
  for (let i = 0; i < n; i++) { const a = a0 + (i / n) * Math.PI * 2 + (rng() - 0.5) * 0.5, rr = r * (0.78 + 0.4 * rng()); outline.push([r2(x + Math.cos(a) * rr), r2(z + Math.sin(a) * rr)]); }
  return { id: String(id), outline, level: 'auto', seed: seed >>> 0, preset, knobs: clampKnobs(knobs), life: lakeLifeOf({ life }) };
}
const P = (lake) => lake.outline.map((p) => [+p[0], +p[1]]);
export const moveNode = (lake, i, xz) => { const o = P(lake); o[((i % o.length) + o.length) % o.length] = [r2(+xz[0]), r2(+xz[1])]; return { ...lake, outline: o }; };
export function insertNode(lake, i, xz = null) {
  const o = P(lake), n = o.length, k = ((i % n) + n) % n; let q = xz;
  if (!q) { const s = segPoint(o, k, 0.5); q = s; }
  o.splice(k + 1, 0, [r2(+q[0]), r2(+q[1])]); return { ...lake, outline: o };
}
export const removeNode = (lake, i) => { const o = P(lake); if (o.length <= 3) return { ...lake, outline: o }; o.splice(((i % o.length) + o.length) % o.length, 1); return { ...lake, outline: o }; };

/** a point on the spline between node k and node k+1 (t in 0..1) */
function segPoint(o, k, t) {
  const n = o.length, p0 = o[(k - 1 + n) % n], p1 = o[k], p2 = o[(k + 1) % n], p3 = o[(k + 2) % n];
  return catmull(p0, p1, p2, p3, t);
}
/** centripetal Catmull-Rom (alpha 0.5): no loops or cusps between close nodes */
function catmull(p0, p1, p2, p3, t) {
  const d = (a, b) => Math.max(1e-4, Math.pow(Math.hypot(b[0] - a[0], b[1] - a[1]), 0.5)), t0 = 0, t1 = t0 + d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3), u = t1 + (t2 - t1) * t;
  const L = (a, b, ta, tb) => [((tb - u) * a[0] + (u - ta) * b[0]) / (tb - ta), ((tb - u) * a[1] + (u - ta) * b[1]) / (tb - ta)];
  const A1 = L(p0, p1, t0, t1), A2 = L(p1, p2, t1, t2), A3 = L(p2, p3, t2, t3), B1 = L(A1, A2, t0, t2), B2 = L(A2, A3, t1, t3);
  return L(B1, B2, t1, t2);
}
/** the closed spline through the nodes, perSeg points between each pair */
export function outlineOf(lake, perSeg = 20) {
  const o = P(lake), n = o.length, out = [];
  for (let k = 0; k < n; k++) for (let j = 0; j < perSeg; j++) out.push(segPoint(o, k, j / perSeg));
  return out;
}

// ---------------------------------------------------------------- the solve
function vn1(x, s) { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f), h = (k) => { let v = Math.imul(k + s * 7919, 374761393); v = Math.imul(v ^ (v >>> 13), 1274126177); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; }; return h(i) * (1 - u) + h(i + 1) * u; }
function vn2(x, z, s) {
  const h = (i, j) => { let v = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 144665); v = Math.imul(v ^ (v >>> 13), 1274126177); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; };
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
}

/** Solve one lake on the ground `groundAt(x, z)` (the land before this lake). Returns the solved lake: its level, the delta grid it adds to the ground, and its masks. */
export function solveLake(lake, groundAt, { keep = [] } = {}) {
  const t0 = (globalThis.performance ?? Date).now(), K = knobsOfLake(lake), seed = hashSeed(String(lake.id), lake.seed ?? 1);
  const poly = outlineOf(lake, 24), N = poly.length;
  let area = 0, per = 0; const cum = new Float64Array(N + 1);
  for (let i = 0; i < N; i++) { const a = poly[i], b = poly[(i + 1) % N]; area += a[0] * b[1] - b[0] * a[1]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]); cum[i + 1] = cum[i] + l; per += l; }
  const ccw = area > 0; area = Math.abs(area) / 2;
  const Req = Math.sqrt(area / Math.PI);
  /* depth, shelf, grid cell and hump count grow with the radius, so a 1 km2 lake is not a scaled-up puddle (under about 30 m of radius nothing changes) */
  const ks = Math.min(4, Math.max(1, Math.sqrt(Req / 30))), hsc = Math.sqrt(Math.max(1, Req / 18)); K.basinDepth *= ks; K.shelf *= ks;
  const fb = 0.06, bermAt = 0.8 + 0.1 * Req, bermW = 1.8 + 0.07 * Req, bankW = bermAt + bermW, humpReach = bankW + 0.3 * Req + 3, M = Math.max(humpReach + 2, bankW + 6);
  /* outward normal at each outline point */
  const nrm = poly.map((p, i) => { const a = poly[(i - 1 + N) % N], b = poly[(i + 1) % N], tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz) || 1; return ccw ? [tz / l, -tx / l] : [-tz / l, tx / l]; });

  /* the level: the ground along the outline, its lower third (auto), or the record's own */
  const ring = poly.map((p) => groundAt(p[0], p[1])), sorted = [...ring].sort((a, b) => a - b);
  const fixedLevel = Number.isFinite(+lake.level) && lake.level !== null && lake.level !== '' && lake.level !== 'auto', ringLow = sorted[Math.floor(sorted.length * 0.3)] - 0.08;
  let level = fixedLevel ? +lake.level : ringLow;
  /* the spill side: where the ground just outside the bank is lowest (the outlet notch goes there) */
  let ui = 0, lo = Infinity; for (let i = 0; i < N; i++) { const d = bankW + 1, h = groundAt(poly[i][0] + nrm[i][0] * d, poly[i][1] + nrm[i][1] * d); if (h < lo) { lo = h; ui = i; } }
  /* a record may name where its outlet goes (outletAt [x, z]: a fall's pool lets out downstream, never back up the gorge) */
  if (Array.isArray(lake.outletAt)) { let bd = Infinity; for (let i = 0; i < N; i++) { const d = Math.hypot(poly[i][0] - lake.outletAt[0], poly[i][1] - lake.outletAt[1]); if (d < bd) { bd = d; ui = i; } } lo = groundAt(poly[ui][0] + nrm[ui][0] * (bankW + 1), poly[ui][1] + nrm[ui][1] * (bankW + 1)); }
  const u0 = cum[ui], notchW = 2 + 0.08 * Req;

  /* the grid: the outline's box plus the margin */
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const p of poly) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
  x0 -= M; z0 -= M; x1 += M; z1 += M;
  /* the grid is held to about 2.5 million cells, coarser for a very large lake, so a solve never runs away */
  const c = Math.max(Math.min(4, Math.max(0.4, Req / 30)), Math.sqrt(((x1 - x0) * (z1 - z0)) / 2.5e6));
  const nx = Math.ceil((x1 - x0) / c) + 1, nz = Math.ceil((z1 - z0) / c) + 1, NC = nx * nz;
  const sdf = new Float32Array(NC).fill(M + 1), uu = new Float32Array(NC), h0 = new Float32Array(NC), h = new Float32Array(NC);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) h0[j * nx + i] = groundAt(x0 + i * c, z0 + j * c);
  /* distance to the outline: each segment splats into the cells within the cap of it (cells further keep the cap) */
  const CAP = M + 1;
  for (let s = 0; s < N; s++) {
    const a = poly[s], b = poly[(s + 1) % N], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1e-9, len = Math.sqrt(L2);
    const ia = Math.max(0, Math.floor((Math.min(a[0], b[0]) - CAP - x0) / c)), ib = Math.min(nx - 1, Math.ceil((Math.max(a[0], b[0]) + CAP - x0) / c));
    const ja = Math.max(0, Math.floor((Math.min(a[1], b[1]) - CAP - z0) / c)), jb = Math.min(nz - 1, Math.ceil((Math.max(a[1], b[1]) + CAP - z0) / c));
    for (let j = ja; j <= jb; j++) { const z = z0 + j * c; for (let i = ia; i <= ib; i++) { const x = x0 + i * c, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2)), d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t), k = j * nx + i; if (d < sdf[k]) { sdf[k] = d; uu[k] = cum[s] + t * len; } } }
  }
  /* inside: a scanline per row (crossings of the closed outline), the distance made negative */
  for (let j = 0; j < nz; j++) {
    const z = z0 + j * c, xs = [];
    for (let s = 0; s < N; s++) { const a = poly[s], b = poly[(s + 1) % N]; if ((a[1] <= z) !== (b[1] <= z)) xs.push(a[0] + ((z - a[1]) / (b[1] - a[1])) * (b[0] - a[0])); }
    xs.sort((p, q) => p - q);
    for (let q = 0; q + 1 < xs.length; q += 2) { const ia = Math.max(0, Math.ceil((xs[q] - x0) / c)), ib = Math.min(nx - 1, Math.floor((xs[q + 1] - x0) / c)); for (let i = ia; i <= ib; i++) sdf[j * nx + i] = -sdf[j * nx + i]; }
  }
  /*
 * THE WATER FOLLOWS THE VALLEY: the basin may cut `cut` m into the ground (more for a deeper, larger lake); ground inside the outline
 * higher than level + cut stays land (a headland, an island, the ridge between two arms), so an outline over ridges makes a lake in the valleys instead of levelling the mountains.
 * The auto level: the old rule (the lower third of the ground along the outline) when the inside can be cut that far; else from the lowest valley inside (its lower 30 %). The water is the largest
 * connected piece below that (a one-cell neck opened, so the water's own flood finds every cell); the shelf and the drop are measured from the water's real shore, not the outline.
 * SHAPE THE LAND: the lake's `shape` (0 to 1, default 0.75) sets how far it may cut: 0 fits the water to the valley as it is (a shallow trim), 1 makes the
 * whole outline the lake (the land reshaped fully); the banks, berm and humps follow by the same amount, and a local erosion pass wears the cut.
 */
  const shape = lake.keepBanks ? 1 : shapeOf(lake), ins = [];   /* a fall's plunge pool keeps the land the fall made */  for (let k = 0; k < NC; k++) if (sdf[k] < 0) ins.push(h0[k]);
  if (!ins.length) throw new Error('The outline is too small for the ground here');
  ins.sort((a, b) => a - b); const q = (f) => ins[Math.min(ins.length - 1, Math.floor(ins.length * f))];
  /* the cut: a trim at 0, the valley sides cut back by up to about a tenth of the lake's radius at 0.75 (by shape squared), the whole outline at 1 */
  const cutOf = (lv) => { const fit = 0.4 + 0.15 * K.basinDepth, full = Math.max(fit, ins[ins.length - 1] - lv + 1); return shape >= 1 ? full : Math.min(full, Math.max(fit + shape * shape * Math.min(full - fit, 0.12 * Req + 3 + 0.6 * K.basinDepth), shape * (3 + 0.6 * K.basinDepth))); };
  /* the water stands no higher than a low natural dam above where the ground leaves the outline lowest (the valley's exit), taller with the shape amount and the lake's size */
  if (!fixedLevel) level = Math.min(level, sorted[0] + 0.5 + (0.25 + 0.75 * shape) * Math.min(25, 0.025 * Req));
  let cut = cutOf(level), high = 0; for (const v of ins) if (v > level + cut) high++;
  if (!fixedLevel && high > 0.05 * ins.length) { level = Math.max(q(0.02) + 0.4, Math.min(level, q(0.3))); cut = cutOf(level); }
  const A = new Uint8Array(NC); for (let k = 0; k < NC; k++) A[k] = sdf[k] < 0 && h0[k] < level + cut ? 1 : 0;
  let clipped = 0; for (let k = 0; k < NC; k++) if (sdf[k] < 0 && !A[k]) clipped++;
  const Wm = new Uint8Array(NC);
  if (clipped) {
    /* open a one-cell neck (erode, then grow back inside A) */
    const E = new Uint8Array(NC); for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const k = j * nx + i; E[k] = A[k] && A[k - 1] && A[k + 1] && A[k - nx] && A[k + nx] ? 1 : 0; }
    for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const k = j * nx + i; if (A[k] && (E[k] || E[k - 1] || E[k + 1] || E[k - nx] || E[k + nx])) A[k] = 2; }
    for (let k = 0; k < NC; k++) A[k] = A[k] === 2 ? 1 : 0;
    /* the largest connected piece is the lake */
    const lab = new Int32Array(NC), stack = []; let best = 0, bestN = 0, L = 0;
    for (let k0 = 0; k0 < NC; k0++) { if (!A[k0] || lab[k0]) continue; L++; let n = 0; stack.push(k0); lab[k0] = L;
      while (stack.length) { const k = stack.pop(), i = k % nx; n++; for (const kk of [i > 0 ? k - 1 : -1, i < nx - 1 ? k + 1 : -1, k - nx, k + nx]) if (kk >= 0 && kk < NC && A[kk] && !lab[kk]) { lab[kk] = L; stack.push(kk); } }
      if (n > bestN) { bestN = n; best = L; } }
    for (let k = 0; k < NC; k++) Wm[k] = lab[k] === best && best > 0 ? 1 : 0;
    /* the distance to the water's own shore (two-pass chamfer, 1 and the diagonal), inside and out */
    const BIG = 1e9, dIn = new Float32Array(NC), dOut = new Float32Array(NC), dg = c * Math.SQRT2;
    for (let k = 0; k < NC; k++) { dIn[k] = Wm[k] ? BIG : 0; dOut[k] = Wm[k] ? 0 : BIG; }
    for (const D of [dIn, dOut]) {
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; let v = D[k]; if (!v) continue; if (i > 0) v = Math.min(v, D[k - 1] + c); if (j > 0) { v = Math.min(v, D[k - nx] + c); if (i > 0) v = Math.min(v, D[k - nx - 1] + dg); if (i < nx - 1) v = Math.min(v, D[k - nx + 1] + dg); } D[k] = v; }
      for (let j = nz - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) { const k = j * nx + i; let v = D[k]; if (!v) continue; if (i < nx - 1) v = Math.min(v, D[k + 1] + c); if (j < nz - 1) { v = Math.min(v, D[k + nx] + c); if (i < nx - 1) v = Math.min(v, D[k + nx + 1] + dg); if (i > 0) v = Math.min(v, D[k + nx - 1] + dg); } D[k] = v; }
    }
    for (let k = 0; k < NC; k++) sdf[k] = Wm[k] ? -Math.min(-sdf[k], Math.max(0.5 * c, dIn[k] - 0.5 * c)) : sdf[k] < 0 ? Math.min(CAP, Math.max(0.5 * c, dOut[k] - 0.5 * c)) : Math.min(CAP, Math.max(sdf[k], dOut[k] - 1.5 * c));
  } else for (let k = 0; k < NC; k++) Wm[k] = sdf[k] < 0 ? 1 : 0;
  let wetN = 0; for (let k = 0; k < NC; k++) wetN += Wm[k];
  const wetArea = wetN * c * c;
  if (wetArea < Math.max(12, 0.01 * area)) throw new Error(`No valley inside the outline can hold water (${Math.round(wetArea)} m² of ${Math.round(area)} m² below the reachable level); move it over lower ground or make it smaller`);
  let tmax = 0; for (let k = 0; k < NC; k++) if (-sdf[k] > tmax) tmax = -sdf[k];

  /* the humps: mounds in groups round the shore (positions along the outline, out past the berm) */
  const rng = mulberry(seed ^ 0x51ed), humps = [], want = Math.min(400, Math.round(K.humps * per / (5.5 * hsc)));
  for (let t = 0; t < want * 6 && humps.length < want; t++) {
    const u = rng() * per; if (vn1(u / 18, seed + 3) < 0.38) continue;
    let s = 0; while (s < N - 1 && cum[s + 1] < u) s++;
    const off = bermAt + bermW * (0.4 + 0.6 * rng()) + rng() * (0.3 * Req + 2.5), p = poly[s], nn = nrm[s], sc = Math.sqrt(Math.max(0.5, Req / 18));
    const r = (1.6 + 2.6 * Math.pow(rng(), 1.5)) * (0.6 + 0.4 * K.humps) * sc, ht = K.humps * (0.45 + 1.1 * Math.pow(rng(), 1.3)) * (0.7 + 0.3 * sc);   /* humps up to about 1 m, so they read at the shore */
    humps.push({ x: p[0] + nn[0] * off, z: p[1] + nn[1] * off, r, h: ht, tx: -nn[1], tz: nn[0], el: 1 + 0.8 * rng() });
  }

  /* compose the land, cell by cell */
  const shelfD = Math.min(0.5, 0.3 * K.basinDepth), dropW = Math.max(2, (tmax - K.shelf) * 0.7), bankSlope = 0.55 - 0.3 * K.erosion, washL = bankW + 3, sp = Math.max(3.2, c * 5);
  const wrapDu = (u) => { let d = Math.abs(u - u0) % per; return Math.min(d, per - d); };
  const floorOf = (s, u) => { const w = (1 - sm(0.4 * notchW, notchW, wrapDu(u))) * K.outlet, hm = level + fb * sm(0, 0.8, s) + 0.06 * s; return hm + (level + 0.03 - hm) * w; };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, s = sdf[k], u = uu[k], x = x0 + i * c, z = z0 + j * c, g = h0[k];
    let v = g;
    if (s < 0) {
      const t = -s, dsh = shelfD * sm(0, Math.max(0.6, K.shelf * 0.6), t), ddp = K.basinDepth * sm(K.shelf, K.shelf + dropW, t), uneven = (vn2(x / 7, z / 7, seed) - 0.5) * 0.3 * K.basinDepth * sm(K.shelf, K.shelf + dropW, t);
      v = Math.min(g, level - Math.max(dsh, ddp) + uneven);
    } else {
      const fade = 1 - sm(0.55 * M, M, s), hcap = level + s * bankSlope;
      /* high banks cut back to a slope (not under a fall's rock: a pool with keepBanks keeps its walls) */
      if (v > hcap && !lake.keepBanks) v += Math.max(hcap - v, -cut) * fade;
      const fl = floorOf(s, u), fm = 1 - sm(bankW, bankW + 3, s); if (v < fl) v += (fl - v) * fm;
      /* the berm: a low bank in pieces along the shore */
      const piece = sm(0.32, 0.62, vn1(u / 9, seed + 11)) * (0.55 + 0.45 * vn1(u / 3.1, seed + 12)), bump = Math.max(0, 1 - Math.pow((s - bermAt) / bermW, 2));
      v += K.berm * piece * bump * bump;
      /* the outlet: a notch through the rim falling gently away from the water */
      const wn = (1 - sm(0.4 * notchW, notchW, wrapDu(u))) * K.outlet; if (wn > 0) { const tgt = level + 0.03 + Math.max(0, s - bermAt) * 0.035; if (v > tgt) v += (tgt - v) * wn * fade; }
      /* wash lines: shallow gullies down the bank toward the water, deeper where the bank is high */
      if (K.erosion > 0 && s < washL && !lake.keepBanks) { const gl = Math.pow(0.5 + 0.5 * Math.sin((u / sp) * Math.PI * 2 + 4 * vn1(u / 11, seed + 5)), 5), steep = Math.min(1, Math.max(0.3, (g - level) / 2)); v -= K.erosion * 0.65 * gl * (1 - s / washL) * steep; }
    }
    /* the humps (outside the water only) */
    for (const m of humps) { const dx = x - m.x, dz = z - m.z; if (Math.abs(dx) > m.r * m.el + 0.1 && Math.abs(dz) > m.r * m.el + 0.1) continue; const a = (dx * m.tx + dz * m.tz) / m.el, b = dx * m.tz - dz * m.tx, d = Math.hypot(a, b) / m.r; if (d < 1) v += m.h * Math.pow(Math.cos(d * Math.PI / 2), 2) * sm(0, 0.6, s); }
    h[k] = v;
  }
  /* erosion: the bank band worn soft (two box passes, by `erosion`), then the floor and the water kept */
  if (K.erosion > 0) {
    const tmp = new Float32Array(NC), band = bankW + 2;
    for (let pass = 0; pass < 2; pass++) {
      for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const k = j * nx + i; if (Math.abs(sdf[k]) > band || (lake.keepBanks && sdf[k] > 0)) { tmp[k] = h[k]; continue; } let a = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) a += h[k + dj * nx + di]; const w = K.erosion * 0.7 * (1 - sm(band - 2, band, Math.abs(sdf[k]))); tmp[k] = h[k] + (a / 9 - h[k]) * w; }
      for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const k = j * nx + i; h[k] = tmp[k]; }
    }
  }
  /* the shape amount: the water's cells reach their basin at any amount, the rest of the land follows by `shape`, with a local erosion pass over what moved (terraform.js) */
  { const hT = terraformGrid({ h0, target: h, nx, nz, c, amount: shape, keep: Wm, erosion: lake.keepBanks ? 0 : K.erosion, seed: seed % 99991 + 1 }); h.set(hT); }
  let maxDepth = 0, deep = 0;
  for (let k = 0; k < NC; k++) {
    const s = sdf[k];
    if (s > 0 && s <= bankW) { const fl = floorOf(s, uu[k]) + (s > 0.3 ? 0.005 : 0); if (h[k] < fl) h[k] = fl; }
    else if (s < -0.5 && h[k] > level - 0.03) h[k] = level - 0.03;
    const dd = level - h[k]; if (s < 0 && dd > maxDepth) { maxDepth = dd; deep = k; }
  }
  /*
 * THE LAKE AVOIDS WHAT STANDS THERE: the scene's subjects and trees (keep: [{ x, z, r, name }]) inside or near the outline keep their
 * ground dry: a headland or an island round each, level + 0.35 m at the foot, easing back to the basin over 3 m. the ledger names what was kept.
 */
  const kept = [];
  for (const q of keep) {
    const qr = Math.max(1, +q.r || 2), reach = qr + 3; if (q.x < x0 - reach || q.x > x0 + (nx - 1) * c + reach || q.z < z0 - reach || q.z > z0 + (nz - 1) * c + reach) continue;
    const i0 = Math.max(0, Math.floor((q.x - reach - x0) / c)), i1 = Math.min(nx - 1, Math.ceil((q.x + reach - x0) / c)), j0 = Math.max(0, Math.floor((q.z - reach - z0) / c)), j1 = Math.min(nz - 1, Math.ceil((q.z + reach - z0) / c));
    let touched = false;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * nx + i, d = Math.hypot(x0 + i * c - q.x, z0 + j * c - q.z), w = 1 - sm(qr, reach, d), tgt = level + 0.35 + 0.06 * Math.max(0, qr - d); if (w > 0 && h[k] < tgt) { h[k] += (tgt - h[k]) * w; if (sdf[k] < 0.5) touched = true; } }
    if (touched) kept.push(q.name ?? q.id ?? `${r2(q.x)},${r2(q.z)}`);
  }
  if (kept.length) { maxDepth = 0; for (let k = 0; k < NC; k++) { const dd = level - h[k]; if (sdf[k] < 0 && dd > maxDepth) { maxDepth = dd; deep = k; } } }
  /* the grid's own edge adds nothing (the margin fades every change, this pins it) */
  const delta = new Float32Array(NC); for (let k = 0; k < NC; k++) delta[k] = h[k] - h0[k];
  const change = changeOf(h0, h, c);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (i === 0 || j === 0 || i === nx - 1 || j === nz - 1) delta[j * nx + i] = 0;

  const bil = (A, x, z) => { const fx = (x - x0) / c, fz = (z - z0) / c; if (fx < 0 || fz < 0 || fx >= nx - 1 || fz >= nz - 1) return null; const i = fx | 0, j = fz | 0, a = fx - i, b = fz - j, k = j * nx + i; return (A[k] * (1 - a) + A[k + 1] * a) * (1 - b) + (A[k + nx] * (1 - a) + A[k + nx + 1] * a) * b; };
  const apply = (x, z, hh) => { const d = bil(delta, x, z); return d == null ? hh : hh + d; };
  const sdfAt = (x, z) => { const d = bil(sdf, x, z); return d == null ? CAP : d; };
  /* in the water: inside the outline and under the level (an island or a kept headland is not) */
  const inside = (x, z, pad = 0) => sdfAt(x, z) < -pad && (pad < 0 || (bil(h, x, z) ?? level) < level);
  const wetAt = (x, z) => { const s = sdfAt(x, z); if (s > bankW + 2) return 0; const hh = bil(h, x, z) ?? level + 9, uk = bil(uu, x, z) ?? 0, reach = K.wetMargin * (0.65 + 0.7 * vn1(uk / 4, seed + 21)); if (hh <= level) return 1; return reach <= 0 ? 0 : 1 - sm(reach * 0.4, reach, hh - level); };
  /* keep-outs for the carpets and forests (carpet-layers.js keepOut [{ x, z, r }]): discs over the water from a coarse lattice */
  const keepOut = [], D = Math.max(2.5, Req / 4);
  for (let z = z0; z <= z1; z += D) for (let x = x0; x <= x1; x += D) { const s = sdfAt(x, z); if (s < -0.8) keepOut.push({ x: r2(x), z: r2(z), r: r2(-s + 0.3) }); }
  const ms = (globalThis.performance ?? Date).now() - t0;
  return {
    id: lake.id, level: r2(level), knobs: K, area: r2(area), perimeter: r2(per), radius: r2(Req), maxDepth: r2(maxDepth), spill: { x: r2(poly[ui][0]), z: r2(poly[ui][1]), h: r2(lo) }, outlet: K.outlet > 0 ? { x: r2(poly[ui][0] + nrm[ui][0] * bankW), z: r2(poly[ui][1] + nrm[ui][1] * bankW), dir: [r2(nrm[ui][0]), r2(nrm[ui][1])] } : null,
    seed: [r2(x0 + (deep % nx) * c), r2(z0 + Math.floor(deep / nx) * c)], bounds: [r2(x0 + M - bankW), r2(z0 + M - bankW), r2(x1 - x0 - 2 * (M - bankW)), r2(z1 - z0 - 2 * (M - bankW))], box: { x0, z0, x1: x0 + (nx - 1) * c, z1: z0 + (nz - 1) * c },
    grid: { x0, z0, c, nx, nz, delta, sdf }, humps: humps.length, kept, shape, change, water: { area: Math.round(wetArea), share: r2(wetArea / Math.max(1, area)), clipped: clipped > 0, cut: r2(cut) }, outline: poly, apply, sdfAt, inside, wetAt, keepOut, ms: Math.round(ms * 10) / 10,
  };
}

/** a lake that could not be solved: no change to the land, no water, the reason in `skipped` (drawLakes says it in a toast) */
function skippedLake(lake, why) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const p of lake?.outline ?? []) { x0 = Math.min(x0, +p[0]); x1 = Math.max(x1, +p[0]); z0 = Math.min(z0, +p[1]); z1 = Math.max(z1, +p[1]); }
  if (!Number.isFinite(x0)) { x0 = z0 = 0; x1 = z1 = 1; }
  return { id: lake?.id, skipped: why, level: null, knobs: knobsOfLake(lake), area: 0, perimeter: 0, radius: 0, maxDepth: 0, spill: null, outlet: null, seed: [x0, z0], bounds: [x0, z0, x1 - x0, z1 - z0], box: { x0, z0, x1, z1 }, grid: null, humps: 0, kept: [], outline: [], apply: (x, z, h) => h, sdfAt: () => 1e9, inside: () => false, wetAt: () => 0, keepOut: [], ms: 0 };
}

/** The land with its lakes: each lake solved on the ground before it (base, then the lakes before it). update(lake) re-solves that lake and any later lake whose box it touches. */
export function lakeLand(lakes, baseAt0, { keep = [] } = {}) {
  const list = (lakes ?? []).filter((l) => l?.outline?.length >= 3), solved = []; let baseAt = baseAt0;
  const upTo = (n) => (x, z) => { let h = baseAt(x, z); for (let i = 0; i < n; i++) h = solved[i].apply(x, z, h); return h; };
  /* a lake whose solve throws is skipped (it leaves the land as it was, holds no water, and says why: S.skipped), so the scene still loads */
  const solveSafe = (lake, at) => { try { return solveLake(lake, at, { keep }); } catch (e) { console.warn('lake skipped', lake?.id, e); return skippedLake(lake, String(e?.message ?? e)); } };
  for (let i = 0; i < list.length; i++) solved.push(solveSafe(list[i], upTo(i)));
  const heightAt = (x, z) => { let h = baseAt(x, z); for (const S of solved) h = S.apply(x, z, h); return h; };
  const touch = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;
  const out = {
    heightAt, solved, lakes: list,
    /** re-solve one lake after an edit (a node moved, added or taken away, a knob): { ms, dirty: the box of ground that changed (old and new), level } */
    update(lake) {
      const t0 = (globalThis.performance ?? Date).now(); let i = list.findIndex((l) => l.id === lake.id);
      if (i < 0) { list.push(lake); i = list.length - 1; solved.push(null); }
      const old = solved[i]?.box ?? null; list[i] = lake; solved[i] = solveSafe(lake, upTo(i)); let dirty = old ? { x0: Math.min(old.x0, solved[i].box.x0), z0: Math.min(old.z0, solved[i].box.z0), x1: Math.max(old.x1, solved[i].box.x1), z1: Math.max(old.z1, solved[i].box.z1) } : { ...solved[i].box };
      for (let k = i + 1; k < list.length; k++) if (touch(solved[k].box, dirty)) { solved[k] = solveSafe(list[k], upTo(k)); const b = solved[k].box; dirty = { x0: Math.min(dirty.x0, b.x0), z0: Math.min(dirty.z0, b.z0), x1: Math.max(dirty.x1, b.x1), z1: Math.max(dirty.z1, b.z1) }; }
      return { ms: Math.round(((globalThis.performance ?? Date).now() - t0) * 10) / 10, dirty, level: solved[i].level, solved: solved[i] };
    },
    remove(id) { const i = list.findIndex((l) => l.id === id); if (i < 0) return null; const box = solved[i].box; list.splice(i, 1); solved.splice(i, 1); for (let k = i; k < list.length; k++) solved[k] = solveSafe(list[k], upTo(k)); return { dirty: box }; },
    get keepOut() { return solved.flatMap((S) => S.keepOut); },
    /* the lakes solved again on another ground; -> { dirty, ms } */
    rebase(fn) {
      const t0 = (globalThis.performance ?? Date).now(); let dirty = null; const grow = (b) => { if (b) dirty = dirty ? { x0: Math.min(dirty.x0, b.x0), z0: Math.min(dirty.z0, b.z0), x1: Math.max(dirty.x1, b.x1), z1: Math.max(dirty.z1, b.z1) } : { ...b }; };
      for (const S of solved) grow(S.box); baseAt = fn; for (let i = 0; i < list.length; i++) { solved[i] = solveSafe(list[i], upTo(i)); grow(solved[i].box); }
      return { dirty, ms: Math.round(((globalThis.performance ?? Date).now() - t0) * 10) / 10 };
    },
    inLake: (x, z, pad = 0) => solved.some((S) => S.inside(x, z, pad)),
    wetAt: (x, z) => { let w = 0; for (const S of solved) w = Math.max(w, S.wetAt(x, z)); return w; },
  };
  return out;
}

/** what the lake did to the land, into the build ledger (sdk/src/lens/ledger.js set): land.lake.<id> = { level, area, depth, spill, outlet, humps, from } */
export function lakeLedger(scene, S, ledger) {
  return ledger.set(scene, `land.lake.${S.id}`, { from: `lake ${S.id}`, level: S.level, area: S.area, maxDepth: S.maxDepth, radius: S.radius, spill: S.spill, outlet: S.outlet, humps: S.humps, kept: S.kept ?? [], box: { x0: r2(S.box.x0), z0: r2(S.box.z0), x1: r2(S.box.x1), z1: r2(S.box.z1) } }, 'land lake-land', `from: lake ${S.id}: the basin hollowed, the bank and berm raised, humps and wash lines round the shore`);
}

/* THE FIT CONTRACT: ref = { words, water: cropStats, bank: cropStats, size_m: { width, depth } } (any may be missing; a missing one keeps the preset). */
export function fitLakeLand(ref = {}) {
  const out = { ...(LAKE_LAND_PRESETS[lakePresetFor(ref.words ?? '')]?.knobs ?? {}) };
  if (ref.size_m?.depth) out.basinDepth = ref.size_m.depth;
  else if (ref.size_m?.width) out.basinDepth = Math.min(8, 0.6 + ref.size_m.width * 0.04);
  if (ref.bank) {
    const cs = [...(ref.bank.colours ?? [])].sort((a, b) => a.luma - b.luma), contrast = ref.bank.contrast ?? 0.05;
    out.erosion = Math.min(1, 0.2 + contrast * 8);
    if (cs.length >= 2) out.wetMargin = Math.min(1.2, 0.15 + Math.max(0, cs[cs.length - 1].luma - cs[0].luma) * 1.2);
  }
  if (ref.water?.share != null) out.shelf = ref.water.share > 0.3 ? 4 : 2.5;
  const w = String(ref.words ?? '').toLowerCase();
  if (/\b(humm?ocks?|mounds?|humps?|bumpy)\b/.test(w)) out.humps = Math.max(out.humps ?? 0, 0.9);
  if (/\b(no outlet|closed|landlocked)\b/.test(w)) out.outlet = 0;
  if (/\b(eroded|worn|gull(y|ies))\b/.test(w)) out.erosion = Math.max(out.erosion ?? 0, 0.85);
  return clampKnobs(out);
}

// ---------------------------------------------------------------- TWO LAKES OF ONE TYPE JOIN Two lakes of the same type (lakes[].type, else its water style, else its preset) that overlap or touch become one record: the union of the outlines (a gentle fillet where they meet), traced and simplified to a smooth closed spline with a sensible node count, never smaller than the union; one level (the lower of the two, solved again with the shape amount); the larger lake's knobs, life, preset, style and shape. Lakes of different types never join: the one being edited is trimmed back to a narrow strait off the other's shore, so no water stands at two levels on one spot. A fall's plunge pool (keepBanks) never joins. lakeTypeOf(lake, sceneStyle) -> the type key (a lake without its own style takes the scene's lake style) lakesTouch(a, b, gap) -> true when the outlines overlap or come within `gap` m mergeLakes(a, b, { levels }) -> the joined record (levels: { [id]: solved level }) clipLake(a, b, strait) -> a, trimmed to stay `strait` m off b's shore (null when nothing would be left) joinTouching(lakes, id, { levels, sceneStyle }) -> { lakes, id, joined: [{ id, name, with }], trimmed: [{ id, name }] } for the lake just placed or edited
export const lakeTypeOf = (l, sceneStyle = null) => String(l?.type ?? l?.style ?? sceneStyle ?? l?.preset ?? 'lake-meadow').replace(/^preset-water-/, '');
export const lakeNameOf = (l) => l?.name ?? String(l?.id ?? 'lake').replace(/^lake-(\d+)$/, 'Lake $1').replace(/^lake-/, 'Lake ');
const noJoin = (l) => !!(l?.keepBanks || l?.join === false || /^fall-pool/.test(String(l?.id ?? '')));
const shoe = (o) => { let a = 0; for (let i = 0; i < o.length; i++) { const p = o[i], q = o[(i + 1) % o.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
const inPoly = (o, x, z) => { let ins = false; for (let i = 0, j = o.length - 1; i < o.length; j = i++) if ((o[i][1] > z) !== (o[j][1] > z) && x < ((o[j][0] - o[i][0]) * (z - o[i][1])) / (o[j][1] - o[i][1]) + o[i][0]) ins = !ins; return ins; };
const boxOf = (o) => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const p of o) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); } return { x0, x1, z0, z1 }; };
const segD = (p, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2)); return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t); };

/** do two lakes' outlines overlap, or come within `gap` metres of each other? */
export function lakesTouch(a, b, gap = 0.6) {
  const pa = outlineOf(a, 12), pb = outlineOf(b, 12), A = boxOf(pa), B = boxOf(pb);
  if (A.x0 > B.x1 + gap || B.x0 > A.x1 + gap || A.z0 > B.z1 + gap || B.z0 > A.z1 + gap) return false;
  if (pa.some((p) => inPoly(pb, p[0], p[1])) || pb.some((p) => inPoly(pa, p[0], p[1]))) return true;
  for (const p of pa) { if (p[0] < B.x0 - gap || p[0] > B.x1 + gap || p[1] < B.z0 - gap || p[1] > B.z1 + gap) continue; for (let i = 0; i < pb.length; i++) if (segD(p, pb[i], pb[(i + 1) % pb.length]) <= gap) return true; }
  for (const p of pb) { if (p[0] < A.x0 - gap || p[0] > A.x1 + gap || p[1] < A.z0 - gap || p[1] > A.z1 + gap) continue; for (let i = 0; i < pa.length; i++) if (segD(p, pa[i], pa[(i + 1) % pa.length]) <= gap) return true; }
  return false;
}

/* the raster: a grid over the outlines' box, a scanline fill per outline, a chamfer distance, the largest piece with its holes filled, and the outer boundary traced and smoothed */
function rasterOf(polys, pad) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const o of polys) { const b = boxOf(o); x0 = Math.min(x0, b.x0); x1 = Math.max(x1, b.x1); z0 = Math.min(z0, b.z0); z1 = Math.max(z1, b.z1); }
  const c = Math.max(0.15, Math.sqrt(((x1 - x0 + 2 * pad) * (z1 - z0 + 2 * pad)) / 120000)), m = pad + 3 * c; x0 -= m; z0 -= m; x1 += m; z1 += m;
  return { x0, z0, c, nx: Math.ceil((x1 - x0) / c) + 1, nz: Math.ceil((z1 - z0) / c) + 1 };
}
function fillPoly(G, o) {
  const { x0, z0, c, nx, nz } = G, M = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) { const z = z0 + j * c, xs = []; for (let s = 0; s < o.length; s++) { const a = o[s], b = o[(s + 1) % o.length]; if ((a[1] <= z) !== (b[1] <= z)) xs.push(a[0] + ((z - a[1]) / (b[1] - a[1])) * (b[0] - a[0])); }
    xs.sort((p, q) => p - q); for (let q = 0; q + 1 < xs.length; q += 2) { const ia = Math.max(0, Math.ceil((xs[q] - x0) / c)), ib = Math.min(nx - 1, Math.floor((xs[q + 1] - x0) / c)); for (let i = ia; i <= ib; i++) M[j * nx + i] = 1; } }
  return M;
}
/** the distance from each cell to the nearest set cell (two-pass chamfer) */
function distTo(G, M) {
  const { c, nx, nz } = G, D = new Float32Array(nx * nz), dg = c * Math.SQRT2; for (let k = 0; k < D.length; k++) D[k] = M[k] ? 0 : 1e9;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; let v = D[k]; if (!v) continue; if (i > 0) v = Math.min(v, D[k - 1] + c); if (j > 0) { v = Math.min(v, D[k - nx] + c); if (i > 0) v = Math.min(v, D[k - nx - 1] + dg); if (i < nx - 1) v = Math.min(v, D[k - nx + 1] + dg); } D[k] = v; }
  for (let j = nz - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) { const k = j * nx + i; let v = D[k]; if (!v) continue; if (i < nx - 1) v = Math.min(v, D[k + 1] + c); if (j < nz - 1) { v = Math.min(v, D[k + nx] + c); if (i < nx - 1) v = Math.min(v, D[k + nx + 1] + dg); if (i > 0) v = Math.min(v, D[k + nx - 1] + dg); } D[k] = v; }
  return D;
}
/** the largest 4-connected piece, its holes filled */
function mainPiece(G, M) {
  const { nx, nz } = G, N = nx * nz, lab = new Int32Array(N), st = []; let best = 0, bestN = 0, L = 0;
  for (let k0 = 0; k0 < N; k0++) { if (!M[k0] || lab[k0]) continue; L++; let n = 0; st.push(k0); lab[k0] = L; while (st.length) { const k = st.pop(), i = k % nx; n++; for (const kk of [i > 0 ? k - 1 : -1, i < nx - 1 ? k + 1 : -1, k - nx, k + nx]) if (kk >= 0 && kk < N && M[kk] && !lab[kk]) { lab[kk] = L; st.push(kk); } } if (n > bestN) { bestN = n; best = L; } }
  const out = new Uint8Array(N); for (let k = 0; k < N; k++) out[k] = lab[k] === best && best ? 1 : 0;
  const sea = new Uint8Array(N); for (let i = 0; i < nx; i++) for (const j of [0, nz - 1]) if (!out[j * nx + i] && !sea[j * nx + i]) { sea[j * nx + i] = 1; st.push(j * nx + i); } for (let j = 0; j < nz; j++) for (const i of [0, nx - 1]) if (!out[j * nx + i] && !sea[j * nx + i]) { sea[j * nx + i] = 1; st.push(j * nx + i); }
  while (st.length) { const k = st.pop(), i = k % nx; for (const kk of [i > 0 ? k - 1 : -1, i < nx - 1 ? k + 1 : -1, k - nx, k + nx]) if (kk >= 0 && kk < N && !out[kk] && !sea[kk]) { sea[kk] = 1; st.push(kk); } }
  let n = 0; for (let k = 0; k < N; k++) { if (!sea[k]) out[k] = 1; n += out[k]; } return { M: out, n };
}
/** the outer boundary of a mask: the cell edges between in and out linked into loops (in on the left), the longest kept, smoothed (Chaikin) */
function traceOf(G, M) {
  const { x0, z0, c, nx, nz } = G, W = nx + 1, nxt = new Map(), add = (a, b) => { (nxt.get(a) ?? nxt.set(a, []).get(a)).push(b); };
  const at = (i, j) => (i >= 0 && j >= 0 && i < nx && j < nz ? M[j * nx + i] : 0), V = (i, j) => j * W + i;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { if (!M[j * nx + i]) continue; if (!at(i, j - 1)) add(V(i, j), V(i + 1, j)); if (!at(i + 1, j)) add(V(i + 1, j), V(i + 1, j + 1)); if (!at(i, j + 1)) add(V(i + 1, j + 1), V(i, j + 1)); if (!at(i - 1, j)) add(V(i, j + 1), V(i, j)); }
  let best = []; const pt = (v) => [x0 + ((v % W) - 0.5) * c, z0 + (Math.floor(v / W) - 0.5) * c];
  for (const [s0, outs] of nxt) while (outs.length) {
    const loop = [s0]; let prev = s0, cur = outs.pop();
    for (let g = 0; g < 4 * nx * nz && cur !== s0; g++) { loop.push(cur); const o = nxt.get(cur); if (!o?.length) break; let pick = 0;
      if (o.length > 1) { const p = pt(prev), q = pt(cur); let bt = Infinity; o.forEach((v, k) => { const r = pt(v), turn = Math.atan2((q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]), (q[0] - p[0]) * (r[0] - q[0]) + (q[1] - p[1]) * (r[1] - q[1])); if (turn < bt) { bt = turn; pick = k; } }); }
      prev = cur; cur = o.splice(pick, 1)[0]; }
    if (loop.length > best.length) best = loop;
  }
  let P = best.map(pt).map((p, i, a) => { const q = a[(i + 1) % a.length]; return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; });
  for (let it = 0; it < 3; it++) { const Q = []; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; Q.push([0.75 * p[0] + 0.25 * q[0], 0.75 * p[1] + 0.25 * q[1]], [0.25 * p[0] + 0.75 * q[0], 0.25 * p[1] + 0.75 * q[1]]); } P = Q; }
  return P;
}
/** `n` spline nodes on a traced loop: spaced by arc length weighted by turning (more where the shore bends, as at the neck), then pushed out until the spline covers the mask (never smaller) */
function nodesOn(G, M, cnt, loop, n, { cover = true } = {}) {
  const L = loop.length, cum = new Float64Array(L + 1), turn = (i) => { const a = loop[(i - 3 + L) % L], b = loop[i], d = loop[(i + 3) % L], t1 = Math.atan2(b[1] - a[1], b[0] - a[0]), t2 = Math.atan2(d[1] - b[1], d[0] - b[0]); let t = Math.abs(t2 - t1); if (t > Math.PI) t = 2 * Math.PI - t; return t; };
  for (let i = 0; i < L; i++) { const p = loop[i], q = loop[(i + 1) % L]; cum[i + 1] = cum[i] + Math.hypot(q[0] - p[0], q[1] - p[1]) * (1 + 6 * turn(i)); }
  let k0 = 0, bt = -1; for (let i = 0; i < L; i++) { const t = turn(i); if (t > bt) { bt = t; k0 = i; } }
  const nodes = []; let s = 0; for (let k = 0; k < n; k++) { const tgt = ((cum[k0] + (k / n) * cum[L]) % cum[L]); while (s < L - 1 && cum[s + 1] < tgt) s++; if (cum[s] > tgt) s = 0; while (s < L - 1 && cum[s + 1] < tgt) s++; nodes.push([r2(loop[s][0]), r2(loop[s][1])]); }
  if (shoe(nodes) < 0) nodes.reverse();
  if (!cover) return nodes;
  const ccw = shoe(nodes) > 0, need = cnt * G.c * G.c;
  /* each pass: the mask cells the spline misses push their two nearest nodes out (a little), until it covers the mask and its area is at least the mask's */
  for (let it = 0; it < 40; it++) {
    const sp = outlineOf({ outline: nodes }, 12), S = fillPoly(G, sp), nn = nodes.length, push = new Uint8Array(nn); let miss = 0;
    for (let k = 0; k < S.length; k++) { if (!M[k] || S[k]) continue; miss++; const x = G.x0 + (k % G.nx) * G.c, z = G.z0 + Math.floor(k / G.nx) * G.c; let b1 = -1, b2 = -1, d1 = Infinity, d2 = Infinity; nodes.forEach((p, i) => { const d = Math.hypot(p[0] - x, p[1] - z); if (d < d1) { d2 = d1; b2 = b1; d1 = d; b1 = i; } else if (d < d2) { d2 = d; b2 = i; } }); push[b1] = 1; if (b2 >= 0) push[b2] = 1; }
    const small = Math.abs(shoe(sp)) < need; if (miss <= 0.001 * cnt && !small) break;
    const step = Math.max(0.6 * G.c, 0.004 * Math.sqrt(need)); const nw = nodes.map((p, i) => { if (!push[i] && !small) return p; const a = nodes[(i - 1 + nn) % nn], b = nodes[(i + 1) % nn], tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz) || 1; return ccw ? [r2(p[0] + (tz / l) * step), r2(p[1] - (tx / l) * step)] : [r2(p[0] - (tz / l) * step), r2(p[1] + (tx / l) * step)]; });
    nodes.splice(0, nn, ...nw);
  }
  return nodes;
}

/** the larger by outline area */
const areaOfLake = (l) => Math.abs(shoe(outlineOf(l, 12)));
/** Two lakes of one type made one: the union of the outlines, one level (the lower solved level of the two; 'auto' when neither is known), the larger lake's settings. */
export function mergeLakes(a, b, { levels = {} } = {}) {
  const pa = outlineOf(a, 16), pb = outlineOf(b, 16), Ra = Math.sqrt(areaOfLake(a) / Math.PI), Rb = Math.sqrt(areaOfLake(b) / Math.PI);
  const fillet = Math.max(0.8, 0.12 * Math.min(Ra, Rb)), G = rasterOf([pa, pb], fillet + 2);
  const A = fillPoly(G, pa), B = fillPoly(G, pb), U = new Uint8Array(A.length); for (let k = 0; k < U.length; k++) U[k] = A[k] | B[k];
  /* a closing by `fillet` m: the two shores meet in a soft neck, a gap of up to the closing joins */
  const Dout = distTo(G, U), Dl = new Uint8Array(U.length); for (let k = 0; k < U.length; k++) Dl[k] = Dout[k] <= fillet ? 0 : 1;
  const Din = distTo(G, Dl), Cl = new Uint8Array(U.length); for (let k = 0; k < U.length; k++) Cl[k] = U[k] || Din[k] > fillet ? 1 : 0;
  const { M, n: cnt } = mainPiece(G, Cl), loop = traceOf(G, M);
  const na = a.outline.length, nb = b.outline.length, nn = Math.max(6, Math.min(na + nb - 2, Math.max(na, nb, 14)));
  const big = areaOfLake(a) >= areaOfLake(b) ? a : b, small = big === a ? b : a;
  const la = Number.isFinite(+levels[a.id]) ? +levels[a.id] : Number.isFinite(+a.level) && a.level !== 'auto' && a.level !== null && a.level !== '' ? +a.level : null;
  const lb = Number.isFinite(+levels[b.id]) ? +levels[b.id] : Number.isFinite(+b.level) && b.level !== 'auto' && b.level !== null && b.level !== '' ? +b.level : null;
  const level = la == null && lb == null ? 'auto' : r2(Math.min(la ?? Infinity, lb ?? Infinity));
  const out = { ...big, outline: nodesOn(G, M, cnt, loop, nn), level, joined: [...(big.joined ?? []), small.id, ...(small.joined ?? [])] };
  delete out.outletAt; return out;
}

/** a lake trimmed back off another's shore by a narrow strait (different types never share water); null when nothing would be left of it */
export function clipLake(a, b, strait = 3) {
  const pa = outlineOf(a, 16), pb = outlineOf(b, 16), G = rasterOf([pa, pb], strait + 2), A = fillPoly(G, pa), D = distTo(G, fillPoly(G, pb)), K = new Uint8Array(A.length);
  let n0 = 0; for (let k = 0; k < A.length; k++) { n0 += A[k]; K[k] = A[k] && D[k] > strait * 1.25 + G.c ? 1 : 0; }
  const { M, n } = mainPiece(G, K); if (n < Math.max(20, 0.15 * n0)) return null;
  const nodes = nodesOn(G, M, n, traceOf(G, M), Math.max(5, a.outline.length), { cover: false }), ccw = shoe(nodes) > 0, dAt = (x, z) => { const i = Math.round((x - G.x0) / G.c), j = Math.round((z - G.z0) / G.c); return i < 0 || j < 0 || i >= G.nx || j >= G.nz ? 1e9 : D[j * G.nx + i]; };
  /* the spline may bulge past its nodes: the nodes nearest any point closer than the strait are pulled in until the strait holds */
  for (let it = 0; it < 40; it++) {
    const sp = outlineOf({ outline: nodes }, 12), nn = nodes.length, pull = new Uint8Array(nn); let near = 0;
    sp.forEach((p, k) => { if (dAt(p[0], p[1]) >= strait * 0.9) return; near++; const s = Math.floor(k / 12); pull[s] = 1; pull[(s + 1) % nn] = 1; });
    if (!near) break; const step = 0.6 * G.c;
    nodes.splice(0, nn, ...nodes.map((p, i) => { if (!pull[i]) return p; const a0 = nodes[(i - 1 + nn) % nn], b0 = nodes[(i + 1) % nn], tx = b0[0] - a0[0], tz = b0[1] - a0[1], l = Math.hypot(tx, tz) || 1; return ccw ? [r2(p[0] - (tz / l) * step), r2(p[1] + (tx / l) * step)] : [r2(p[0] + (tz / l) * step), r2(p[1] - (tx / l) * step)]; }));
  }
  return { ...a, outline: nodes };
}

/** The lake `id` was just placed or edited: join it with every lake of its type it overlaps or touches (chains too), and trim it off any lake of another type. */
export function joinTouching(lakes, id, { levels = {}, gap = 0.6, strait = 3, sceneStyle = null } = {}) {
  const typ = (l) => lakeTypeOf(l, sceneStyle);
  let list = [...(lakes ?? [])], cur = list.find((l) => l.id === id); const joined = [], trimmed = [], lv = { ...levels };
  if (!cur || noJoin(cur)) return { lakes: list, id, joined, trimmed };
  for (let guard = 0; guard < 16; guard++) {
    const other = list.find((l) => l.id !== cur.id && !noJoin(l) && typ(l) === typ(cur) && lakesTouch(cur, l, gap)); if (!other) break;
    const m = mergeLakes(cur, other, { levels: lv }), ia = list.indexOf(cur), ib = list.indexOf(other), at = Math.min(ia, ib);
    joined.push({ with: lakeNameOf(other), id: m.id === cur.id ? other.id : cur.id, name: lakeNameOf(m.id === cur.id ? other : cur), into: m.id, intoName: lakeNameOf(m) });
    if (Number.isFinite(+m.level)) lv[m.id] = +m.level;
    list = list.filter((l) => l !== cur && l !== other); list.splice(at, 0, m); cur = m;
  }
  for (const other of list) {
    if (other.id === cur.id || typ(other) === typ(cur) || !lakesTouch(cur, other, Math.max(0.2, strait * 0.5))) continue;
    const t = clipLake(cur, other, strait); if (!t) continue; const i = list.indexOf(cur); list[i] = t; cur = t; trimmed.push({ id: other.id, name: lakeNameOf(other) });
  }
  return { lakes: list, id: cur.id, joined, trimmed };
}
