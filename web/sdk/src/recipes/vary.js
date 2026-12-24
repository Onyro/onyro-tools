// @part job: the Vary brush: painted over laid carpets it changes how many plants stand and how big they are, evenly or by a noise pattern
/*
 * vary.js.
 * A carpet keeps the strokes painted over it as records in params.vary, in its own frame (moving the carpet moves them); the page puts them on the carpet's area as plain data (area.vary, or area.data.vary of
 * a painted mask), so every reader of the area hears them the way it hears natural-edge.js: the tile workers, the far maps and their keys, the live grass, the land's cover, a change taken in place.
 * { pts: [[x, z]...], r (m), soft 0..1, what: 'density' | 'size', amt -1..1, pattern, scale (m), seed, erase }
 * density  below 0 fewer (at -1 none), above 0 more: the plants stand closer, up to twice as many; a full carpet of the smallest plants cannot take more
 * size     from half (-1) to 1.6 times (+1); the spacing follows, so bigger plants stand wider apart
 * erase    takes back what was painted before it, there
 * Strokes apply in order. No strokes: the area as it was, to the byte. Pure and deterministic
 */
import { noise2e } from '../attrs/noise.js';

export const VARY = { size: [0.5, 1.6], more: 2, scale: { def: 20, min: 3, max: 120 }, thin: 3.4 };
export const VARY_PATTERNS = [['even', 'Even', 'The same everywhere under the brush'], ['patches', 'Patches', 'Round patches with soft edges'], ['drifts', 'Drifts', 'Long wandering drifts'], ['streaks', 'Streaks', 'Narrow streaks in one direction'], ['spots', 'Spots', 'Small round spots, the rest left as it is']];

const lh = (i, j, k) => { let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1274126177)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const vn = (x, z, m, k) => noise2e(x / m, z / m, lh, k), sm = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, cl = (v, a, b) => Math.max(a, Math.min(b, v));

/** a pattern's share 0..1 at a place; m: its size (m), k: its seed */
export function patternAt(p, x, z, m, k) {
  if (p === 'patches') { const wx = (vn(x, z, m * 0.5, k + 5) - 0.5) * m * 0.7; z += (vn(x, z, m * 0.5, k + 6) - 0.5) * m * 0.7; x += wx; return sm(0.42, 0.6, vn(x, z, m * 0.6, k) * 0.75 + vn(x, z, m * 0.22, k + 1) * 0.25); }
  if (p === 'drifts' || p === 'streaks') { const a = lh(k, 7, 3) * Math.PI, c = Math.cos(a), s = Math.sin(a), st = p === 'streaks', w = st ? 0.25 : 1.1, bx = (vn(x, z, m, k + 2) - 0.5) * m * w, u = (x * c + z * s) / (st ? 9 : 3.2), v = -x * s + z * c + bx; return sm(0.44, st ? 0.56 : 0.6, vn(u, v, m * (st ? 0.2 : 0.42), k)); }
  if (p === 'spots') { const i = Math.floor(x / m), j = Math.floor(z / m); let q = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { if (lh(i + a, j + b, k) > 0.7) continue; const cx = (i + a + 0.2 + 0.6 * lh(i + a, j + b, k + 1)) * m, cz = (j + b + 0.2 + 0.6 * lh(i + a, j + b, k + 2)) * m, r = m * (0.18 + 0.22 * lh(i + a, j + b, k + 3)), d = Math.hypot(x - cx, z - cz) + (vn(x, z, m * 0.25, k + 4) - 0.5) * r * 0.6; q = Math.max(q, 1 - sm(r * 0.7, r * 1.15, d)); } return q; }
  return 1;
}
/** strokes as saved -> those that can act, else null */
const live = (list) => { const l = (list ?? []).filter((s) => s?.pts?.length && s.r > 0 && (s.erase || +s.amt)); return l.length ? l : null; };
/** the strokes of an area (null: none) */
export const varyOf = (A) => live(A?.vary ?? A?.data?.vary);
/** a carpet's saved strokes in world metres (x, z: where the carpet stands), for its area; undefined when there are none */
export const worldVary = (list, x = 0, z = 0) => { const l = live(list); return l ? l.map((s) => ({ ...s, pts: s.pts.map((p) => [+(p[0] + x).toFixed(2), +(p[1] + z).toFixed(2)]) })) : undefined; };
/** a painted path -> the record's points: one every fifth of the radius, tenths of a metre */
export function varyPath(pts, r, x = 0, z = 0) { const out = [], step = Math.max(0.5, r / 5); pts.forEach((p, i) => { const l = out[out.length - 1]; if (!l || i === pts.length - 1 || Math.hypot(p[0] - x - l[0], p[1] - z - l[1]) >= step) out.push([+(p[0] - x).toFixed(1), +(p[1] - z).toFixed(1)]); }); return out; }

const segD2 = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1e-9, t = cl(((x - a[0]) * dx + (z - a[1]) * dz) / l2, 0, 1), ex = x - a[0] - dx * t, ez = z - a[1] - dz * t; return ex * ex + ez * ez; };
const FIELDS = new WeakMap(), BN = 32, NONE = { keep: 1, more: 1, size: 1 };
/** the strokes as one field: { at(x, z) -> { keep, more, size } (one object, read it at once), sizeMax }. Worked out once a metre and kept by the list, which a carpet's layers share */
export function varyField(list) {
  let F = FIELDS.get(list); if (F) return F;
  const S = list.map((s) => { const P = s.pts; let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (const [x, z] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } const r = +s.r; return { s, P, r, in2: r * (1 - cl(+(s.soft ?? 0.5), 0, 1)), amt: cl(+s.amt || 0, -1, 1), m: cl(+(s.scale ?? VARY.scale.def), 1, 400), k: (s.seed ?? 1) | 0, x0: x0 - r, z0: z0 - r, x1: x1 + r, z1: z1 + r }; });
  const sizeMax = S.reduce((a, q) => (q.s.what === 'size' && q.amt > 0 && !q.s.erase ? Math.fround(VARY.size[1]) : a), 1), O = { keep: 1, more: 1, size: 1 };
  const X0 = S.reduce((m, q) => Math.min(m, q.x0), Infinity), Z0 = S.reduce((m, q) => Math.min(m, q.z0), Infinity), X1 = S.reduce((m, q) => Math.max(m, q.x1), -Infinity), Z1 = S.reduce((m, q) => Math.max(m, q.z1), -Infinity);
  const calc = (x, z, L) => { let keep = 1, more = 1, size = 1;
    for (const q of L) { if (x < q.x0 || x > q.x1 || z < q.z0 || z > q.z1) continue; const P = q.P; let d2 = P.length === 1 ? (x - P[0][0]) ** 2 + (z - P[0][1]) ** 2 : Infinity; for (let i = 1; i < P.length; i++) d2 = Math.min(d2, segD2(x, z, P[i - 1], P[i])); const d = Math.sqrt(d2); if (d >= q.r) continue;
      let w = q.in2 >= q.r ? 1 : 1 - sm(q.in2, q.r, d); if (q.s.erase) { keep += (1 - keep) * w; more += (1 - more) * w; size += (1 - size) * w; continue; }
      if (q.s.pattern && q.s.pattern !== 'even') w *= patternAt(q.s.pattern, x, z, q.m, q.k); if (!(w > 0)) continue; const a = w * q.amt;
      if (q.s.what === 'size') size *= a < 0 ? 1 + a * (1 - VARY.size[0]) : 1 + a * (VARY.size[1] - 1); else if (a < 0) keep *= 1 + a; else more *= 1 + a * (VARY.more - 1); }
    O.keep = cl(keep, 0, 1); O.more = cl(more, 1, VARY.more); O.size = cl(size, VARY.size[0], VARY.size[1]); };
  const blocks = new Map(); let lk = NaN, lb = null;
  const at = (x, z) => { if (x < X0 || x > X1 || z < Z0 || z > Z1) return NONE; const i = Math.floor(x), j = Math.floor(z), a = Math.floor(i / BN), b = Math.floor(j / BN), k = (a + 1048576) * 2097152 + b + 1048576;
    if (k !== lk) { lb = blocks.get(k); if (lb === undefined) { const bx = a * BN, bz = b * BN, L = S.filter((q) => q.x0 <= bx + BN && q.x1 >= bx && q.z0 <= bz + BN && q.z1 >= bz); lb = L.length ? { L, v: new Float32Array(BN * BN * 3).fill(-1) } : null; blocks.set(k, lb); } lk = k; }
    if (!lb) return NONE; const v = lb.v, p = ((i - a * BN) * BN + j - b * BN) * 3; if (v[p] < 0) { calc(i + 0.5, j + 0.5, lb.L); v[p] = O.keep; v[p + 1] = O.more; v[p + 2] = O.size; } O.keep = v[p]; O.more = v[p + 1]; O.size = v[p + 2]; return O; };
  F = { at, sizeMax }; FIELDS.set(list, F); return F;
}
/** an area (as areaOf made it) with its strokes: at falls with fewer plants; vary is the field the planner asks */
export function variedArea(A, list) { const F = varyField(list), at0 = A.at; return { ...A, vary: F, at: (x, z) => { const v = at0(x, z); return v > 0 ? v * F.at(x, z).keep : v; } }; }
/** the darts a planner lets through where keep of the plants should stand: a full layer throws many darts a place, so the share falls faster than the plants do. at() already took keep once, this is the rest */
export const dartKeep = (keep) => (keep >= 1 ? 1 : keep <= 0 ? 0 : Math.pow(keep, VARY.thin - 1));
/** more plants, or smaller ones, also fill the gaps the clumping leaves (an open wood throws few darts and its clump test refused the extra ones): the factor on that test, 1 or more */
export const clumpRoom = (V) => Math.max(1, V.more / (V.size * V.size));
