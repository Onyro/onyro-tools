// river-land.js: RIVERS AND STREAMS THAT SHAPE THE LAND. One record per river: recipes.landscape.rivers[] = { id, path: [[x, z]...] (nodes, a smooth spline), width, kind: 'stream' | 'river', style, knobs } The land answers (each a knob with a preset by kind): depth the channel's depth in the middle (pools deeper where it flattens, riffles shallower where it steepens: `riffles`) bankHeight a slight berm along both banks, broken meander how much the drawn path wanders between its nodes (0: as drawn) bars gravel bars on the inside of bends, the outside of bends undercut and deeper riffles how strongly the depth follows the slope (riffles and pools) width the water's width (it varies along the river by about a fifth) The level always runs downhill: the water's height along the path is the low ground across it, held from rising downstream, so where the ground rises the channel cuts a small valley. Joins: a river whose end lies in a lake is its inflow (the level meets the lake's, a fan of silt at the mouth, a plume in the lake: lake-draw.js setSource); one whose start lies in a lake leaves by a sill at the lake's level + 3 cm (the lake never drains down it); a fall on the path is a step (the falls are cut first, so the level drops there). API riverSpec({ id, path, kind, width, style, knobs }) moveNode(r, i, [x, z]) / insertNode(r, i, xz?) / removeNode(r, i) (2 nodes at least) -> a new record solveRiver(r, groundAt, { lakes }) -> { id, bed (createRiver's bed: line, length, at, height, params), apply(x, z, h), wetAt, inRiver(x, z, pad), keepOut, outline, box, mouth, source, kind, knobs, ms } riverLand(rivers, baseAt, { lakes }) -> { heightAt, solved, update(r) -> { ms, dirty }, inRiver, keepOut, wetAt } riverLedger(scene, S, ledger), fitRiverLand(ref), RIVER_LAND_SCHEMA, RIVER_KINDS, riverKindFor(words)
import { hashSeed, mulberry } from '../util.js';
import { SHAPE_KNOB, shapeOf, terraformGrid, changeOf } from '../terrain/terraform.js';
import { landCache, stableHash } from '../terrain/land-cache.js';
import { sliceRun } from '../../speed/scheduler.js';

const SOLVED_ASYNC = new Set();   /* the river keys solve() worked out (one too big for the cache is not asked for again: the page solves it itself) */
/** a river solved on the ground before it: the bed, the land's delta on a local grid, the masks (the generator below, run to its end; the numbers are the same however it is sliced) */
export function solveRiver(r, groundAt, o = {}) { const g = solveRiverGen(r, groundAt, o); let s; do { s = g.next(); } while (!s.done); return s.value; }

const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const MEET_M = 40;   /* how far above a join with another river its water may be lowered, m */
const r2 = (v) => Math.round(v * 100) / 100;
const num = (def, min, max, desc, unit, words) => ({ type: 'number', default: def, min, max, desc, ...(unit ? { unit } : {}), words, tier: 'essential', group: 'river-land', rebuilds: 'local' });
export const RIVER_LAND_SCHEMA = {
  width: num(1.6, 0.3, 40, 'the water\'s width (it varies along the river)', 'm', ['wide', 'narrow', 'width']),
  depth: num(0.45, 0.1, 6, 'how deep the channel is in the middle', 'm', ['deep', 'shallow']),
  bankHeight: num(0.3, 0, 2, 'the slight raised bank along both sides', 'm', ['raised banks', 'levee', 'berm']),
  meander: num(0.3, 0, 1, 'how much it wanders between the points drawn', '', ['meandering', 'winding', 'straight']),
  bars: num(0.5, 0, 1, 'gravel bars inside the bends, the outside undercut', '', ['gravel bars', 'shingle', 'pebble banks']),
  riffles: num(0.5, 0, 1, 'riffles where it steepens and pools where it flattens', '', ['riffles', 'pools', 'babbling']),
  shape: { ...SHAPE_KNOB, group: 'river-land' },
  islandDivert: { ...num(0.6, 0.2, 1.5, 'an island wider than this share of the channel turns the river round it as a bend; a smaller one splits it into two arms that meet again downstream', '', ['island', 'divert', 'split', 'arms']), tier: 'more' },
  fall: { ...num(0, 0, 3, 'the least it falls over every 100 m: where the land would leave it standing level, its bed is dug deeper', 'm', ['steady fall', 'downhill', 'dig the river deeper', 'no standing water']), tier: 'more' },   /* 0 keeps every saved river to the bit */
};
export const RIVER_KINDS = {
  stream: { name: 'Stream', words: ['stream', 'brook', 'creek', 'beck', 'burn', 'rill'], knobs: {}, water: 'river-clear-turquoise' },
  river: { name: 'River', words: ['river', 'rivers'], knobs: { width: 8, depth: 1.6, bankHeight: 0.5, meander: 0.35, bars: 0.6, riffles: 0.4 }, water: 'river-clear-turquoise' },
};
/*
 * the size a river DRAWN IN THE BUILDER starts at, written on the new record's knobs (the river card's Width and Depth sliders start here). The schema defaults above stay,
 * so a river saved before keeps the size it had: a 1.6 m stream was one ground cell (2.6 m on Sea 1) and read as a faint crease; 5 m by 1 m carves a bed about 1.2 m below its banks
 */
export const RIVER_NEW = { stream: { width: 5, depth: 1 }, river: { width: 10, depth: 2 } };
export const riverKindFor =(w = '') => (/\brivers?\b/i.test(String(w)) ? 'river' : 'stream');
const knobsOf = (r) => { const K = { ...Object.fromEntries(Object.entries(RIVER_LAND_SCHEMA).map(([k, d]) => [k, d.default])), ...(RIVER_KINDS[r.kind]?.knobs ?? {}) }; if (Number.isFinite(+r.width)) K.width = +r.width; for (const [k, d] of Object.entries(RIVER_LAND_SCHEMA)) if (Number.isFinite(+r.knobs?.[k])) K[k] = Math.min(d.max, Math.max(d.min, +r.knobs[k])); return K; };

export const riverSpec = ({ id = 'river-1', path = [[0, 0], [20, 0]], kind = 'stream', width = null, style = null, knobs = {} } = {}) => ({ id: String(id), path: path.map((p) => [r2(+p[0]), r2(+p[1])]), kind: RIVER_KINDS[kind] ? kind : 'stream', ...(width ? { width: r2(width) } : {}), ...(style ? { style } : {}), knobs: { ...knobs } });
const P = (r) => r.path.map((p) => [+p[0], +(p.length >= 3 ? p[2] : p[1])]);
export const moveNode = (r, i, xz) => { const o = P(r); o[Math.max(0, Math.min(o.length - 1, i))] = [r2(+xz[0]), r2(+xz[1])]; return { ...r, path: o }; };
export const insertNode = (r, i, xz = null) => { const o = P(r), k = Math.max(0, Math.min(o.length - 2, i)), q = xz ?? [(o[k][0] + o[k + 1][0]) / 2, (o[k][1] + o[k + 1][1]) / 2]; o.splice(k + 1, 0, [r2(+q[0]), r2(+q[1])]); return { ...r, path: o }; };
export const removeNode = (r, i) => { const o = P(r); if (o.length <= 2) return { ...r, path: o }; o.splice(Math.max(0, Math.min(o.length - 1, i)), 1); return { ...r, path: o }; };

function vn1(x, s) { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f), h = (k) => { let v = Math.imul(k + s * 7919, 374761393); v = Math.imul(v ^ (v >>> 13), 1274126177); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; }; return h(i) * (1 - u) + h(i + 1) * u; }
/** the path as an open centripetal Catmull-Rom spline, with the meander's wander added between the nodes (seeded, so the same record draws the same river) */
function centreline(path, K, seed) {
  const n = path.length, at = (i) => path[Math.max(0, Math.min(n - 1, i))], out = [];
  const d = (a, b) => Math.max(1e-4, Math.pow(Math.hypot(b[0] - a[0], b[1] - a[1]), 0.5));
  for (let k = 0; k < n - 1; k++) {
    const p0 = k === 0 ? [2 * at(0)[0] - at(1)[0], 2 * at(0)[1] - at(1)[1]] : at(k - 1), p1 = at(k), p2 = at(k + 1), p3 = k + 2 >= n ? [2 * at(n - 1)[0] - at(n - 2)[0], 2 * at(n - 1)[1] - at(n - 2)[1]] : at(k + 2);
    const segLen = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), steps = Math.max(2, Math.ceil(segLen / 0.8));
    for (let j = 0; j < steps; j++) {
      const t = j / steps, t0 = 0, t1 = t0 + d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3), u = t1 + (t2 - t1) * t;
      const L = (a, b, ta, tb) => [((tb - u) * a[0] + (u - ta) * b[0]) / (tb - ta), ((tb - u) * a[1] + (u - ta) * b[1]) / (tb - ta)];
      const A1 = L(p0, p1, t0, t1), A2 = L(p1, p2, t1, t2), A3 = L(p2, p3, t2, t3), B1 = L(A1, A2, t0, t2), B2 = L(A2, A3, t1, t3);
      out.push(L(B1, B2, t1, t2));
    }
  }
  out.push(at(n - 1));
  if (K.meander > 0) {
    let s = 0; const cum = [0]; for (let i = 1; i < out.length; i++) { s += Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]); cum.push(s); }
    const nodeS = []; { let j = 0; for (const p of path) { let best = 0, bd = Infinity; for (let i = j; i < out.length; i++) { const dd = Math.hypot(out[i][0] - p[0], out[i][1] - p[1]); if (dd < bd) { bd = dd; best = i; } } nodeS.push(cum[best]); j = best; } }
    const amp = K.meander * Math.max(1.5, K.width * 1.2), wl = Math.max(14, K.width * 9);
    for (let i = 1; i < out.length - 1; i++) {
      const a = out[i - 1], b = out[i + 1], tx = b[0] - a[0], tz = b[1] - a[1], tl = Math.hypot(tx, tz) || 1, nx = -tz / tl, nz = tx / tl;
      let near = Infinity; for (const q of nodeS) near = Math.min(near, Math.abs(cum[i] - q));
      const w = sm(0, wl * 0.35, near), o = amp * w * (Math.sin(cum[i] / wl * Math.PI * 2 + seed % 7) * 0.7 + (vn1(cum[i] / (wl * 0.6), seed) - 0.5) * 0.9);
      out[i] = [out[i][0] + nx * o, out[i][1] + nz * o];
    }
  }
  return out;
}

/** Solve one river on the ground before it: the bed (levels, widths, depths), the land's delta on a local grid, the masks. lakes: the solved lakes (lake-land.js) for the joins. */
function* solveRiverGen(r, groundAt, { lakes = [], islands = [], into = null, from = null, key = null, defer = false, sea = null } = {}) {
  const t0 = (globalThis.performance ?? Date).now(), K = knobsOf(r), seed = hashSeed(String(r.id), 3), rng = mulberry(seed);
  let path = P(r); if (path.length < 2) path = [path[0] ?? [0, 0], [(path[0]?.[0] ?? 0) + 10, path[0]?.[1] ?? 0]];
  /*
 * JOINS TO ANOTHER RIVER. into = the solved river this one runs into (a tributary: its end lies on that channel), from = the one it leaves (a delta arm: its start lies on it).
 * The end on the other channel is the mouth (or the source) whatever the heights say, and the water meets the other river's level there, so the two surfaces join with no step
 */
  const dTo = (S, p) => { const q = S?.at?.(p[0], p[1]); return q ? Math.abs(q.d) / Math.max(0.3, q.hw) : Infinity; };
  if (into || from) { const S = into ?? from, a = dTo(S, path[0]), b = dTo(S, path[path.length - 1]); if (into ? a < b : b < a) path = path.slice().reverse(); }
  /* it flows downhill: the higher end is the source */
  else { const lk = (p) => lakes.find((L) => L.inside(p[0], p[1], -1.5)), e = (p) => lk(p)?.level ?? groundAt(p[0], p[1]); if (e(path[0]) < e(path[path.length - 1])) path = path.slice().reverse(); }   /* a point in a lake stands at the lake's level */
  const C = centreline(path, K, seed), n = C.length, pts = [];
  /*
 * ISLANDS IN THE WATER (recipes.landscape.islands, the space rule's Island). One that reaches the water: wider than islandDivert x the channel, the centre-line bends round it (its
 * footprint plus the water's half width plus a margin, eased in and out along the river); smaller, the channel widens round it into two arms that meet again downstream (below, per cell)
 */
  const ISL = (islands ?? []).map((q) => ({ x: +q.x, z: +q.z, r: +q.r, name: q.name ?? 'island' })).filter((q) => Number.isFinite(q.x) && Number.isFinite(q.z) && q.r > 0), isleOut = { split: [], divert: [] };
  const projC = (q) => { let bi = 0, bd = Infinity; for (let i = 0; i < n; i++) { const dd = (C[i][0] - q.x) ** 2 + (C[i][1] - q.z) ** 2; if (dd < bd) { bd = dd; bi = i; } } const a = C[Math.max(0, bi - 1)], b = C[Math.min(n - 1, bi + 1)], tl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / tl, nz = (b[0] - a[0]) / tl; return { i: bi, d: (q.x - C[bi][0]) * nx + (q.z - C[bi][1]) * nz }; };
  { const hw0 = K.width / 2 * 1.15, cum = [0]; for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(C[i][0] - C[i - 1][0], C[i][1] - C[i - 1][1]));
    const N0 = C.map((_, i) => { const a = C[Math.max(0, i - 1)], b = C[Math.min(n - 1, i + 1)], tl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / tl, (b[0] - a[0]) / tl]; }), off = new Float64Array(n);
    for (const q of ISL) { const { i, d } = projC(q); if (Math.abs(d) > q.r + hw0 * 1.3 + 0.5) continue;
      if (2 * q.r <= K.islandDivert * 2 * hw0) { isleOut.split.push(q); continue; }
      const margin = Math.max(1, hw0 * 0.5), need = q.r + hw0 * 1.25 + margin, o = (d >= 0 ? -1 : 1) * need + d, L0 = q.r + hw0 + margin, L1 = L0 + Math.max(12, (q.r + hw0) * 3);
      for (let k = 0; k < n; k++) { const w = 1 - sm(L0, L1, Math.abs(cum[k] - cum[i])); if (w > 0 && Math.abs(w * o) > Math.abs(off[k])) off[k] = w * o; }
      isleOut.divert.push({ ...q, offset: r2(o), margin: r2(margin) }); }
    for (let k = 1; k < n - 1; k++) if (off[k]) C[k] = [C[k][0] + N0[k][0] * off[k], C[k][1] + N0[k][1] * off[k]]; }
  let s = 0; for (let i = 0; i < n; i++) { if (i) s += Math.hypot(C[i][0] - C[i - 1][0], C[i][1] - C[i - 1][1]); pts.push({ s, x: C[i][0], z: C[i][1] }); }
  const length = s;
  for (let i = 0; i < n; i++) { const a = pts[Math.max(0, i - 2)], b = pts[Math.min(n - 1, i + 2)], tl = Math.hypot(b.x - a.x, b.z - a.z) || 1, q = pts[i]; q.tx = (b.x - a.x) / tl; q.tz = (b.z - a.z) / tl; q.nx = -q.tz; q.nz = q.tx; }
  for (let i = 0; i < n; i++) { const a = pts[Math.max(0, i - 4)], b = pts[Math.min(n - 1, i + 4)]; pts[i].curv = (a.tx * b.tz - a.tz * b.tx) / Math.max(1e-3, b.s - a.s); }
  const ph1 = rng() * 6, ph2 = rng() * 6;
  /* the source: the water starts narrow and widens over its first few metres (no square end) */
  for (const q of pts) q.hw = (from ? 1 : 0.3 + 0.7 * sm(0, Math.max(4, K.width * 3), q.s)) * K.width / 2 * (1 + 0.12 * Math.sin(q.s / (K.width * 4 + 9) + ph1) + 0.08 * Math.sin(q.s / (K.width + 4) + ph2));
  /* the joins: the lakes at either end */
  const lakeAt = (x, z) => lakes.find((L) => L.inside(x, z, -1.5)) ?? null, endLake = lakeAt(pts[n - 1].x, pts[n - 1].z), startLake = lakeAt(pts[0].x, pts[0].z);
  /* the level: the low ground across the water, smoothed, held from rising downstream; a lake at the start holds it at a sill, a lake at the end meets it */
  let lv = pts.map((q) => Math.min(groundAt(q.x, q.z), groundAt(q.x + q.nx * q.hw, q.z + q.nz * q.hw), groundAt(q.x - q.nx * q.hw, q.z - q.nz * q.hw)) - Math.min(0.25, K.depth * 0.4));
  /* out of a lake: the water stands at the lake's level until the sill (3 m past the shore), where the bed is held just above the lake's level, so the lake never drains down the channel */
  let sillEnd = -1;
  if (startLake) { let sIn = 0; for (let i = 0; i < n; i++) if (startLake.inside(pts[i].x, pts[i].z, -1)) sIn = pts[i].s; sillEnd = sIn + 3; for (let i = 0; i < n; i++) if (pts[i].s <= sillEnd) lv[i] = startLake.level + 0.03; }
  const win = 6; lv = lv.map((v, i) => { if (pts[i].s <= sillEnd) return v; let a = 0, m = 0; for (let k = i - win; k <= i + win; k++) { a += lv[Math.min(n - 1, Math.max(0, k))]; m++; } return Math.min(v, a / m); });
  /* a delta arm leaves its river at that river's water level (inside that channel the level is the river's own) */
  const lvOf = (S, q) => { const a = S?.at?.(q.x, q.z); return a && Math.abs(a.d) < a.hw + 0.5 ? a.level : null; };
  if (from) { const L0 = lvOf(from, pts[0]) ?? lv[0]; lv[0] = L0; for (let i = 1; i < n; i++) { const L = lvOf(from, pts[i]); if (L == null) break; lv[i] = L; } }
  for (let i = 1; i < n; i++) lv[i] = Math.min(lv[i], lv[i - 1]);
  /*
 * THE LEAST FALL (knobs.fall, m in every 100 m): a reach the land would leave level is dug so the water keeps falling. Two things hold the digging:
 * a line that climbs back by the same fall from where the water ends (the lake's shore, the river it joins, the sea), and a cap: at most 3 m, or twice its depth, under the water it had, eased in over the last half
 */
  const MT = into && K.fall > 0 ? meetOf(into, pts) : null;
  if (K.fall > 0) { const f = K.fall / 100, lv0 = lv.slice(), cap = Math.max(3, 2 * K.depth), knee = cap / 2, tide = Number.isFinite(sea) && !endLake && !into && lv[n - 1] <= sea + cap, Le = endLake ? endLake.level : into ? lvOf(into, pts[n - 1]) : tide ? sea : null;
    let e = n - 1; if (endLake) while (e > 0 && endLake.inside(pts[e - 1].x, pts[e - 1].z, 0)) e--; if (tide) while (e > 0 && lv0[e - 1] <= sea) e--;
    for (let i = 1; i < n; i++) { if (pts[i].s <= sillEnd || (from && lvOf(from, pts[i]) != null)) continue; const dug = lv[i - 1] - f * (pts[i].s - pts[i - 1].s), least = Le == null ? -Infinity : Math.min(lv0[i], Le + f * Math.max(0, pts[e].s - pts[i].s)); lv[i] = Math.max(Math.min(lv0[i], dug), least); }
    for (let i = 1; i < n; i++) { const d = lv0[i] - lv[i]; if (d > knee) lv[i] = lv0[i] - knee - (cap - knee) * (1 - Math.exp(-(d - knee) / (cap - knee))); } }
  if (endLake) { for (let i = n - 1; i >= 0; i--) { if (lv[i] < endLake.level) lv[i] = endLake.level; else break; } }
  /* a tributary meets its river at that river's level: never below it, held up to it back along the stretch that would lie lower */
  if (into && !MT) { const Le = lvOf(into, pts[n - 1]); if (Le != null) for (let i = n - 1; i >= 0; i--) { if (lv[i] < Le) lv[i] = Le; else break; } }
  /*
 * THE LAST STRETCH INTO ANOTHER RIVER meets that river's water where it reaches it (held to its level at the end alone, it stood off it by up to 0.7 m, a pale step) and runs on at that river's own level inside it.
 * Lowered: only the last MEET_M metres (the first try drew a falling line back from the join to the source and put the whole of an 867 m river up to 11.8 m deeper, a gorge). Lower than the other: its water stands at the other's level back to where it lies
 * as high by itself (stopped sooner it would run uphill), but only when that stays 0.2 m under the lower land beside it all the way (on the other's own bank, 2 cm); if not it keeps its own level and the join shows a step. joinDig, m: the most lowered and raised, the same above
 * those metres, and the step left
 */
  let joinDig = null;
  if (MT) { const was = lv.slice(), E = lv[MT.i] - MT.level; let hold = MT.i;
    const beside = (q) => { let lo = Infinity; for (const e of [-1, 1]) for (const o of [0.5, 2, 4]) { const x = q.x + q.nx * e * (q.hw + o), z = q.z + q.nz * e * (q.hw + o), a = into.at(x, z); const by = a ? Math.abs(a.d) - a.hw : 9; if (by > 1) lo = Math.min(lo, groundAt(x, z) - (by < 8 ? 0.02 : 0.2)); } return lo; };   /* on the other river's own bank that bank stands just over its water: 2 cm is enough there */
    if (E < 0) { while (hold > 0 && lv[hold - 1] < MT.level && beside(pts[hold - 1]) >= MT.level) hold--; if (hold > 0 && lv[hold - 1] < MT.level) hold = MT.i; }
    for (let i = 0; i < n; i++) { if (pts[i].s <= sillEnd || (from && lvOf(from, pts[i]) != null)) continue; const d = MT.s - pts[i].s;
      if (d <= 0) lv[i] = Math.max(MT.end, into.at(pts[i].x, pts[i].z)?.level ?? MT.end); else if (E > 0) lv[i] -= E * (1 - sm(0, MEET_M, d)); else if (i >= hold) lv[i] = Math.max(lv[i], MT.level);
      if (i) lv[i] = Math.min(lv[i], lv[i - 1]); }
    joinDig = { most: 0, above: 0, raised: 0, raisedAbove: 0, step: r2(Math.max(0, MT.level - lv[MT.i])) };
    for (let i = 0; i < MT.i; i++) { const d = was[i] - lv[i], up = MT.s - pts[i].s > MEET_M; joinDig.most = Math.max(joinDig.most, d); joinDig.raised = Math.max(joinDig.raised, -d); if (up) { joinDig.above = Math.max(joinDig.above, d); joinDig.raisedAbove = Math.max(joinDig.raisedAbove, -d); } } }
  pts.forEach((q, i) => { q.level = lv[i]; });
  for (let i = 0; i < n; i++) { const a = pts[Math.max(0, i - 4)], b = pts[Math.min(n - 1, i + 4)]; pts[i].slope = (b.level - a.level) / Math.max(1e-3, b.s - a.s); }
  /* riffles where it steepens, pools where it flattens (by the slope, not a fixed beat) */
  for (const q of pts) { const st = Math.min(1, Math.max(0, -q.slope / 0.04)); q.riffle = st * K.riffles; q.depth = K.depth * (1 - 0.6 * q.riffle) * (1 + 0.5 * K.riffles * (1 - st) * sm(0, 1, 1 - st * 4)); q.hw *= 1 + 0.15 * q.riffle; }
  /* a small island splits the water: where it stands the channel widens so each arm keeps about 0.6 of the channel's width (and its depth), eased in and out along the river */
  const SPL = isleOut.split.map((q) => { let bi = 0, bd = Infinity; for (let i = 0; i < n; i++) { const dd = (pts[i].x - q.x) ** 2 + (pts[i].z - q.z) ** 2; if (dd < bd) { bd = dd; bi = i; } } const p0 = pts[bi]; return { ...q, si: p0.s, di: (q.x - p0.x) * p0.nx + (q.z - p0.z) * p0.nz, arm: Math.max(0.6, 1.2 * p0.hw) }; });
  for (const q of SPL) for (const p0 of pts) { const ds = Math.abs(p0.s - q.si), w = 1 - sm(q.r, q.r + Math.max(6, q.arm * 4), ds); if (w > 0) p0.hw = Math.max(p0.hw, p0.hw + (Math.abs(q.di) + q.r + q.arm - p0.hw) * w); }
  isleOut.split = SPL.map((q) => ({ x: q.x, z: q.z, r: q.r, name: q.name, s: r2(q.si), d: r2(q.di), arm: r2(q.arm) }));
  /* the island's half chord across the river at s (0 past its ends) and the cell's place against it */
  const isleCut = (s, d) => { for (const q of SPL) { const ds = s - q.si; if (Math.abs(ds) >= q.r + 1.5) continue; const ic = Math.sqrt(Math.max(0, q.r * q.r - ds * ds)); return { q, ic, rel: d - q.di }; } return null; };

  /* the local grid: nearest centre-line point for each cell (segments splat into the cells within reach) */
  const maxHw = Math.max(...pts.map((q) => q.hw)), reach = maxHw + Math.max(5, maxHw * 2.5) + 4;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const q of pts) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); }
  x0 -= reach; z0 -= reach; x1 += reach; z1 += reach;
  const c = Math.min(1.2, Math.max(0.35, maxHw / 4)), nx = Math.ceil((x1 - x0) / c) + 1, nz = Math.ceil((z1 - z0) / c) + 1, NC = nx * nz;
  const keepM = new Uint8Array(NC), dist = new Float32Array(NC).fill(reach + 1), side = new Float32Array(NC), seg = new Int32Array(NC).fill(-1), segT = new Float32Array(NC), h = new Float32Array(NC), h0 = new Float32Array(NC);
  /*
 * the ground under every cell of the grid was the solve's cost (heightAt, about 450 k calls a river, 80% of the time). It is only the land's answer, so with a
 * key (riverLand: the land's fingerprint + the rivers up to this one) it is kept in the land cache (entry hg, with the scene) and a later open reads it back (a double to 1e-14, f64Split); no key, or a miss, works it out as before
 */
  const gk = key && landCache.on ? nx + 'x' + nz + '|' + x0 + '|' + z0 + '|' + c : null, dk = gk ? stableHash('rd1|' + key + '|' + gk) : null, dHit = dk ? landCache.get(dk)?.hg : null, dOk = !!dHit && dHit.nx === NC + 8 && dHit.nz === 1;   /* the whole answer (the grid of changes and its numbers) when this exact river on this exact land was solved before */
  const hk = gk && !dOk ? stableHash('rh1|' + key + '|' + gk) : null, hHit = hk ? landCache.get(hk)?.hg : null, hOk = !!hHit && hHit.nx === nx && hHit.nz === 2 * nz, hS = hk && !hOk ? new Float32Array(2 * NC) : null;
  for (let i = 0; i < n - 1; i++) {
    const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1e-9;
    const ia = Math.max(0, Math.floor((Math.min(a.x, b.x) - reach - x0) / c)), ib = Math.min(nx - 1, Math.ceil((Math.max(a.x, b.x) + reach - x0) / c)), ja = Math.max(0, Math.floor((Math.min(a.z, b.z) - reach - z0) / c)), jb = Math.min(nz - 1, Math.ceil((Math.max(a.z, b.z) + reach - z0) / c));
    for (let j = ja; j <= jb; j++) { const z = z0 + j * c; for (let ii = ia; ii <= ib; ii++) { const x = x0 + ii * c, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L2)), px = a.x + dx * t, pz = a.z + dz * t, d = Math.hypot(x - px, z - pz), k = j * nx + ii; if (d < dist[k]) { dist[k] = d; seg[k] = i; segT[k] = t; side[k] = (x - px) * a.nx + (z - pz) * a.nz; } } }
    yield;
  }
  const lerp = (a, b, f) => a + (b - a) * f, joined = into ?? from;
  const valleyW = Math.max(5, maxHw * 2.5), bermAt = 0.6 + maxHw * 0.25, bermW = 0.8 + maxHw * 0.3;
  /*
 * the page's load (LAND_DEFER, land-warm.js buildLandWarm) does not work a missed river out inside the land build: it throws, buildLandWarm runs solve (the very same
 * generator, a slice of a few ms between frames, sliceRun) which keeps the answer in the land cache, and builds again: a hit. The numbers are the generator's own, so a hit and a sliced miss are the same bits
 */
  if (!dOk && dk && defer && globalThis.__riverDefer && !SOLVED_ASYNC.has(dk)) throw Object.assign(new Error('river cache miss: the solve is sliced between frames'), { riverMiss: true, solve: async () => { try { return await sliceRun(solveRiverGen(r, groundAt, { lakes, islands, into, from, key, sea }), { budgetMs: 8 }); } finally { SOLVED_ASYNC.add(dk); } } });
  if (!dOk) for (let j = 0; j < nz; j++) { for (let i = 0; i < nx; i++) {
    const k = j * nx + i, x = x0 + i * c, z = z0 + j * c, g = hOk ? hHit.d[k] + hHit.d[NC + k] : groundAt(x, z); if (hS) { const hi = Math.fround(g); hS[k] = hi; hS[NC + k] = Math.fround(g - hi); } h0[k] = g; h[k] = g; if (seg[k] < 0) continue;
    const a = pts[seg[k]], b = pts[seg[k] + 1], f = segT[k], q = { s: lerp(a.s, b.s, f), level: lerp(a.level, b.level, f), hw: lerp(a.hw, b.hw, f), depth: lerp(a.depth, b.depth, f), curv: lerp(a.curv, b.curv, f) };
    const d = side[k], ad = dist[k], fade = 1 - sm(reach * 0.65, reach, ad);
    /* bends: the deepest line shifts to the outside (undercut), a gravel bar grows on the inside */
    const cut = SPL.length ? isleCut(q.s, d) : null, wB = cut ? sm(0, Math.min(cut.q.r, 1.5), cut.ic) : 0;
    const bend = Math.max(-1, Math.min(1, q.curv * q.hw * 6)) * (1 - wB), outer = -Math.sign(q.curv) * Math.sign(d || 1), shift = bend * 0.45 * K.bars;
    let u = Math.abs(d + Math.sign(q.curv) * shift * q.hw) / q.hw;
    /* on the island the ground stands dry above the water (a low gravel hump); beside it each arm has its own channel profile (deepest in its own middle) */
    if (cut && Math.abs(cut.rel) < cut.ic) { h[k] = q.level + 0.1 + (0.2 + Math.min(0.6, 0.15 * cut.q.r)) * sm(0, Math.min(1.2, cut.ic), cut.ic - Math.abs(cut.rel)); keepM[k] = 1; continue; }
    if (cut && ad < q.hw) { const lo = cut.rel > 0 ? cut.q.di + cut.ic : -q.hw, hi = cut.rel > 0 ? q.hw : cut.q.di - cut.ic, uA = Math.min(1, Math.abs(d - (lo + hi) / 2) / Math.max(0.1, (hi - lo) / 2)); u = u + (uA - u) * wB; }
    let v = g;
    /* past an end that lies in a lake, the lake's own land rules (no bank may dam the mouth or the outlet) */
    if ((endLake && seg[k] === n - 2 && segT[k] > 0.999) || (startLake && seg[k] === 0 && segT[k] < 0.001)) { h[k] = g; continue; }
    /* inside a lake at either end, beside the channel the lake's own land stays (no bank, berm or floor in the lake: they stood up out of it as a slab) */
    if (ad >= q.hw && ((endLake && endLake.inside(x, z, -0.5)) || (startLake && startLake.inside(x, z, -0.5)))) { h[k] = g; continue; }
    /* THE SAME WHERE TWO RIVERS MEET: outside this river's own water, the other river's channel stays as it is dug (this one's bank stood across it as a dam, 1 m over its water in CarpetTestDemo) */
    if (joined && ad >= q.hw && joined.inRiver(x, z, 1.5 * c)) { h[k] = g; continue; }
    if (ad < q.hw) {
      const bed = q.level - q.depth * (1 + 0.35 * K.bars * Math.abs(bend) * (outer > 0 ? 1 : -0.6)) * (1 - Math.pow(Math.min(1, u), 2.2));
      /* the bar: the inside of a bend rises to just above the water over its inner third */
      const bar = outer < 0 ? K.bars * Math.abs(bend) * sm(0.35, 0.95, ad / q.hw) : 0, bedB = bed + (q.level + 0.06 - bed) * bar;
      v = Math.min(g - 0.03, bedB); keepM[k] = 1;
      if (startLake && q.s <= sillEnd && q.s >= sillEnd - 3) v = Math.max(v, startLake.level + 0.02);
    } else {
      /* banks: steeper on the outside of a bend; where the ground stands high the channel cuts a small valley back to it */
      const bankSlope = 0.55 + 0.6 * (outer > 0 ? Math.abs(bend) * K.bars : 0), cap = q.level + 0.05 + (ad - q.hw) * bankSlope + Math.max(0, ad - q.hw - valleyW * 0.3) * 0.25;
      if (v > cap) v += (cap - v) * fade;
      /* where the ground falls below the water beside it, a bank holds the water in */
      const floor = q.level + 0.04 + (ad - q.hw) * 0.05, fw = 1 - sm(q.hw + bermAt + bermW, q.hw + bermAt + bermW + 3, ad); if (v < floor) { v += (floor - v) * fw; if (fw > 0.5) keepM[k] = 1; }
      /* the berm, in pieces */
      const piece = sm(0.3, 0.6, vn1(q.s / 7, seed + 5)), bump = Math.max(0, 1 - Math.pow((ad - q.hw - bermAt) / bermW, 2));
      v += K.bankHeight * piece * bump * bump * (outer > 0 ? 0.6 : 1);
      /* wash lines down the banks */
      const gl = Math.pow(0.5 + 0.5 * Math.sin(q.s / Math.max(2.5, c * 4) * Math.PI * 2 + 3 * vn1(q.s / 9, seed + 7)), 5); v -= 0.25 * gl * (1 - sm(0, bermAt + bermW + 2, ad - q.hw)) * Math.min(1, Math.max(0.2, (g - q.level) / 1.5));
    }
    h[k] = v;
  } yield; }
  if (hS) landCache.put(hk, { G: null, worn: [], floors: [], levels: [], hg: { x0, z0, c, nx, nz: 2 * nz, d: hS } }, true);
  /* the mouth: a fan of silt into the lake at the end (a delta: the bed rises toward the lake's level in a widening fan) */
  let mouth = null;
  if (endLake) { const e = pts[n - 1], R = Math.max(4, maxHw * 4); mouth = { x: r2(e.x), z: r2(e.z), dir: [r2(e.tx), r2(e.tz)], lake: endLake.id, r: r2(R) };
    if (!dOk) for (let j = 0; j < nz; j++) { yield; for (let i = 0; i < nx; i++) { const k = j * nx + i, x = x0 + i * c, z = z0 + j * c, dx = x - e.x, dz = z - e.z, along = dx * e.tx + dz * e.tz, acr = Math.abs(dx * e.nx + dz * e.nz); if (along < -1 || along > R) continue; const w = (1 - sm(R * 0.5, R, along)) * (1 - sm(maxHw + along * 0.6, maxHw + along * 0.6 + 2, acr)); const tgt = endLake.level - 0.15 - along * 0.06; if (h[k] < tgt) h[k] += (tgt - h[k]) * w * 0.8; } } }
  /* SHAPE THE LAND: the channel and the banks that hold the water are kept at any amount; the cut-back valley, the berm and the wash lines follow by `shape`, worn by a local erosion pass */
  const shape = shapeOf(r); let delta, change;
  if (dOk) { const T = dHit.d, r1 = (v) => Math.round(v * 10) / 10; delta = T.slice(0, NC); change = { area: T[NC], cut: r1(T[NC + 1]), fill: r1(T[NC + 2]), volume: T[NC + 3], big: T[NC + 4] === 1 }; }
  else {
    h.set(terraformGrid({ h0, target: h, nx, nz, c, amount: shape, keep: keepM, erosion: 0.4, seed: seed % 99991 + 1 }));
    delta = new Float32Array(NC); for (let k = 0; k < NC; k++) delta[k] = h[k] - h0[k];
    change = changeOf(h0, h, c);
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (i === 0 || j === 0 || i === nx - 1 || j === nz - 1) delta[j * nx + i] = 0;
  if (dk && !dOk && change.area < 16e6 && change.volume < 16e6) { const T = new Float32Array(NC + 8); T.set(delta); T[NC] = change.area; T[NC + 1] = change.cut; T[NC + 2] = change.fill; T[NC + 3] = change.volume; T[NC + 4] = change.big ? 1 : 0; landCache.put(dk, { G: null, worn: [], floors: [], levels: [], hg: { x0, z0, c, nx: NC + 8, nz: 1, d: T } }, true); }   /* kept with the scene, so a later open skips this river's solve */
  const bil = (A, x, z) => { const fx = (x - x0) / c, fz = (z - z0) / c; if (fx < 0 || fz < 0 || fx >= nx - 1 || fz >= nz - 1) return null; const i = fx | 0, j = fz | 0, a = fx - i, b = fz - j, k = j * nx + i; return (A[k] * (1 - a) + A[k + 1] * a) * (1 - b) + (A[k + nx] * (1 - a) + A[k + nx + 1] * a) * b; };
  const apply = (x, z, hh) => { const d = bil(delta, x, z); return d == null ? hh : hh + d; };
  /* createRiver's bed: its own shape (water-river.js riverBed), so the water, the flow bake and the stones read this river */
  const near = (x, z) => { const fx = Math.round((x - x0) / c), fz = Math.round((z - z0) / c); if (fx < 0 || fz < 0 || fx >= nx || fz >= nz) return -1; return fz * nx + fx; };
  function at(x, z) {
    const k = near(x, z); if (k < 0 || seg[k] < 0 || dist[k] > reach) return null; const i = seg[k], a = pts[i], b = pts[i + 1], tx = b.x - a.x, tz = b.z - a.z, L2 = tx * tx + tz * tz || 1e-9, f = Math.max(0, Math.min(1, ((x - a.x) * tx + (z - a.z) * tz) / L2));
    const px = lerp(a.x, b.x, f), pz = lerp(a.z, b.z, f), tl = Math.sqrt(L2), d = (x - px) * (-tz / tl) + (z - pz) * (tx / tl);
    return { d, s: lerp(a.s, b.s, f), level: lerp(a.level, b.level, f), hw: lerp(a.hw, b.hw, f), depth: lerp(a.depth, b.depth, f), tx: tx / tl, tz: tz / tl, curv: lerp(a.curv, b.curv, f), riffle: lerp(a.riffle, b.riffle, f), slope: lerp(a.slope, b.slope, f), px, pz };
  }
  const bed = { key, ...(MT ? { meet: MT.meet(pts) } : null), line: pts, length, params: { width: K.width, depth: K.depth, banks: 2 + K.bankHeight * 3, sink: 0.25, spacing: 0.8, seed }, at, height: (x, z) => apply(x, z, groundAt(x, z)), levelAt: (x, z) => at(x, z)?.level };
  const onIsle = (x, z) => SPL.some((q) => Math.hypot(x - q.x, z - q.z) < q.r);
  const inRiver = (x, z, pad = 0) => { const q = at(x, z); return !!q && Math.abs(q.d) < q.hw + pad && !onIsle(x, z); };
  const wetAt = (x, z) => { const q = at(x, z); if (!q || onIsle(x, z)) return 0; const ad = Math.abs(q.d); if (ad < q.hw) return 1; const hh = apply(x, z, groundAt(x, z)) - q.level, reach2 = 0.3 + 0.2 * vn1(q.s / 4, seed + 9); return 1 - sm(reach2 * 0.4, reach2, hh); };
  /* keep-outs for the carpets and forests: discs along the water, the falloff as a lake's (carpet-layers.js keepOut [{ x, z, r }]); and the two banks as a closed outline */
  const keepOut = []; for (let i = 0; i < n; i += Math.max(1, Math.round(maxHw / 0.8))) keepOut.push({ x: r2(pts[i].x), z: r2(pts[i].z), r: r2(pts[i].hw + 0.6) });
  const outline = [...pts.map((q) => [r2(q.x + q.nx * q.hw), r2(q.z + q.nz * q.hw)]), ...pts.slice().reverse().map((q) => [r2(q.x - q.nx * q.hw), r2(q.z - q.nz * q.hw)])];
  const ms = (globalThis.performance ?? Date).now() - t0;
  return { id: r.id, kind: r.kind, style: r.style ?? null, knobs: K, bed, apply, at, inRiver, wetAt, keepOut, outline, path, box: { x0, z0, x1: x0 + (nx - 1) * c, z1: z0 + (nz - 1) * c }, grid: { x0, z0, c, nx, nz, delta },
    shape, change, islands: isleOut, length: r2(length), drop: r2(pts[0].level - pts[n - 1].level), mouth, source: startLake ? { lake: startLake.id } : null, joinDig, joins: { into: endLake?.id ?? null, from: startLake?.id ?? null }, ms: Math.round(ms * 10) / 10 };
}

/** the same solve, sliced between frames on the page (no task over a few ms of its own; the erosion pass inside terraformGrid is one call) */
export const solveRiverAsync = (r, groundAt, o = {}, sl = {}) => sliceRun(solveRiverGen(r, groundAt, { ...o, defer: false }), { budgetMs: 8, ...sl });

/*
 * where a river with a steady fall runs into another (into, solved): the row where its water reaches the other's sheet, that river's level there, and meet(pts) -> (x, z, d, s, hw, level) -> { y, a }:
 * the height its own sheet is drawn at (the other river's own surface, 2 cm over it, eased in over 6 m) and how much of it shows (1 upstream, 0 inside the other's water, so no edge of either sheet is seen). null when it never reaches it
 */
function meetOf(into, pts) {
  const n = pts.length, over = Math.max(0.8, (into.bed?.params?.banks ?? 2) * 0.45), A = pts.map((q) => into.at(q.x, q.z)), last = A[n - 1]; if (!last) return null;
  let i = n - 1; while (i > 0 && A[i - 1] && Math.abs(A[i - 1].d) < A[i - 1].hw + over) i--;
  const side = Math.sign(A[i].d) || 1, end = last.level, level = Math.max(end, A[i].level), len = pts[n - 1].s;
  /* a river that stays more than 10 cm lower than the other keeps its own sheet: it passes under the other's (a step), never up to it */
  return { i, s: pts[i].s, level, end, meet: (P) => P[i].level < level - 0.1 ? undefined : (x, z, d, s, hw, own) => {
    if (s < pts[i].s - 40) return { y: own, a: 1 };
    const q = into.at(x, z); if (!q) return { y: own, a: 1 };
    const dn = q.d * side, edge = q.hw + over, w = 1 - sm(edge + 0.5, edge + 6.5, dn), wet = sm(edge, q.hw, dn);
    return { y: own + (q.level + 0.02 - own) * w, a: Math.min(1 - sm(edge - 0.3, edge - 0.3 - Math.min(6, q.hw * 0.8), dn), 1 - wet * sm(hw * 0.6, hw, Math.abs(d)), wet > 0 ? sm(0, 1.5, len - s) : 1) };
  } };
}

/* what a solved river does to the land it is laid on (the number a look at the water alone misses): how deep its water lies under that land, m, and where, and its steepest bank, m a metre. before: the land without it */
export function riverDigging(S, before) {
  let deep = 0, at = 0, bank = 0; const H = (x, z) => S.apply(x, z, before(x, z));
  for (const q of S.bed.line) { const d = before(q.x, q.z) - q.level; if (d > deep) { deep = d; at = q.s; } for (const e of [-1, 1]) for (let k = q.hw; k < q.hw + 14; k++) bank = Math.max(bank, Math.abs(H(q.x + q.nx * e * (k + 1), q.z + q.nz * e * (k + 1)) - H(q.x + q.nx * e * k, q.z + q.nz * e * k))); }
  return { deep: r2(deep), at: Math.round(at), bank: r2(bank) };
}

/* true when a river of the list meets another: the word a kept land's name carries since the join is left open (sea/river-land.js, scene-fill.js) */
export const riversJoin = (l) => (l ?? []).some((r) => r?.grown?.joins || r?.from?.river);
/** the same as the word itself: '' (no river meets another), 'j2|' (they do), 'j4|' (one that does has a steady fall, so its last stretch meets the other's water; j3 was a try that dug the whole river, never read back) */
export const joinWord = (l) => (!riversJoin(l) ? '' : l.some((r) => r?.grown?.joins && r.knobs?.fall > 0) ? 'j4|' : 'j2|');

/** the land with its rivers (each on the ground before it, after the lakes so the joins know them) */
export function riverLand(rivers, baseAt0, { lakes = [], islands = [], key = null, sea = null } = {}) {   /* islands, the same list the lakes keep dry */
  let baseAt = baseAt0;
  const list = (rivers ?? []).filter((r) => r?.path?.length >= 2), solved = [];
  const upTo = (m) => (x, z) => { let hh = baseAt(x, z); for (let i = 0; i < m; i++) hh = solved[i].apply(x, z, hh); return hh; };
  /* a river that joins another (a tributary: grown.joins; a delta arm: from.river) is solved after it, on its carved land, and meets its level */
  const joinOf = (m, id) => { if (!id) return null; for (let k = 0; k < m; k++) if (list[k].id === id) return solved[k] ?? null; return null; };
  const keyOf = (m) => { const kb = typeof key === 'function' ? key() : key; return kb ? stableHash('rl1|' + joinWord(list.slice(0, m + 1)) + kb + '|' + JSON.stringify(list.slice(0, m + 1)) + '|' + JSON.stringify(islands)) : null; };   /* the ground cache's key (the land under the rivers before this one, and this chain) */
  const opts = (m) => { const r = list[m]; return { lakes, islands, into: joinOf(m, r.grown?.joins), from: joinOf(m, r.from?.river), key: keyOf(m), sea: typeof sea === 'function' ? sea() : sea }; };
  const ov = (a, b) => a && b && a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1, un = (a, b) => (!a ? b : !b ? a : { x0: Math.min(a.x0, b.x0), z0: Math.min(a.z0, b.z0), x1: Math.max(a.x1, b.x1), z1: Math.max(a.z1, b.z1) });
  for (let i = 0; i < list.length; i++) solved.push(solveRiver(list[i], upTo(i), { ...opts(i), defer: true }));
  const now = () => (globalThis.performance ?? Date).now();
  return {
    heightAt: (x, z) => { let hh = baseAt(x, z); for (const S of solved) hh = S.apply(x, z, hh); return hh; }, solved, list,
    update(r) { const t0 = now(); let i = list.findIndex((q) => q.id === r.id); if (i < 0) { list.push(r); i = list.length - 1; solved.push(null); } const old = solved[i]?.box; list[i] = r; solved[i] = solveRiver(r, upTo(i), opts(i)); let dirty = un(old, solved[i].box); const moved = new Set([r.id]);
      /* a later river is solved again only when the land under it changed (its box meets the dirty box) or the river it joins was solved again; the rest stand as they were */
      for (let k = i + 1; k < list.length; k++) { const ob = solved[k]?.box, q = list[k]; if (solved[k] && !ov(ob, dirty) && !moved.has(q.grown?.joins) && !moved.has(q.from?.river)) continue; solved[k] = solveRiver(q, upTo(k), opts(k)); moved.add(q.id); dirty = un(dirty, un(ob, solved[k].box)); } return { ms: Math.round((now() - t0) * 10) / 10, dirty, solved: solved[i] }; },
    /* solved again on another ground (fn) or on the same one after the lakes under it moved (no fn); the lakes' new solves for the joins -> { dirty } */
    rebase(fn = null, newLakes = null) {
      if (fn) baseAt = fn; if (newLakes) lakes = newLakes; let dirty = null; const grow = (b) => { if (b) dirty = dirty ? { x0: Math.min(dirty.x0, b.x0), z0: Math.min(dirty.z0, b.z0), x1: Math.max(dirty.x1, b.x1), z1: Math.max(dirty.z1, b.z1) } : { ...b }; };
      for (const S of solved) grow(S.box); for (let i = 0; i < list.length; i++) { solved[i] = solveRiver(list[i], upTo(i), opts(i)); grow(solved[i].box); } return { dirty };
    },
    inRiver: (x, z, pad = 0) => solved.some((S) => S.inRiver(x, z, pad)),
    wetAt: (x, z) => { let w = 0; for (const S of solved) w = Math.max(w, S.wetAt(x, z)); return w; },
    get keepOut() { return solved.flatMap((S) => S.keepOut); },
  };
}

export function riverLedger(scene, S, ledger) {
  return ledger.set(scene, `land.river.${S.id}`, { from: `river ${S.id}`, kind: S.kind, length: S.length, drop: S.drop, into: S.joins.into, from_lake: S.joins.from, box: { x0: r2(S.box.x0), z0: r2(S.box.z0), x1: r2(S.box.x1), z1: r2(S.box.z1) } }, 'land river-land', `from: river ${S.id}: a channel carved downhill, banks and bars, riffles and pools${S.joins.into ? ', a delta into ' + S.joins.into : ''}`);
}
/* THE FIT CONTRACT: ref = { words, water: cropStats, size_m: { width } } */
export function fitRiverLand(ref = {}) {
  const w = String(ref.words ?? '').toLowerCase(), kind = riverKindFor(w), out = { ...(RIVER_KINDS[kind].knobs) };
  if (ref.size_m?.width) out.width = ref.size_m.width;
  if (/\b(winding|meander(ing|s)?)\b/.test(w)) out.meander = 0.8; if (/\bstraight\b/.test(w)) out.meander = 0;
  if (/\b(babbling|rocky|riffles?)\b/.test(w)) out.riffles = 0.85; if (/\b(gravel|shingle|pebbl)/.test(w)) out.bars = 0.85;
  return out;
}
