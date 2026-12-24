// halls.js: great covered halls you walk into. A train shed: an arched roof of lattice ribs every bay, glazed along its
// crown and solid at the haunches (both faces drawn, so it reads from the platforms), brick side walls with arched
// windows and inner faces, a glazed end screen with mullions, platforms between pairs of tracks (rails on sleepers),
// cast-iron lamp posts. Methods only: numbers and hashes.
import { woodPack, W_, M_, G_, glassPack, IN_K } from './building.js';
import { loft } from './scifi.js';
import { shellCut, archOutline } from './curved.js';
import { kv, kb } from './recipe-knobs.js';

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const UP = [0, 1, 0], ST = 13, DS = 12;
const uvAuto = (p, n) => Math.abs(n[1]) > 0.7 ? [p[0], p[2] + 4096] : [p[0] * -n[2] + p[2] * n[0], p[1] + 64];
export const HALL_RECIPES = ['trainshed'];

export function hallRecipe(v, x) {
  const { out, rec0, hh, P0, THREE, frontN } = x, K = x.K || {}, near = out[0], mid = out[1], far = out[2], LV = [near, mid, far], y0 = v.y0;
  const A3 = [P0.ax[0], 0, P0.ax[1]], W3 = [P0.aw[0], 0, P0.aw[1]], C = [P0.c[0], y0, P0.c[1]], hl = P0.hl, hw = P0.hw;
  const at = (a, w, y = 0) => add(C, add(add(mul(A3, a), mul(W3, w)), [0, y, 0]));
  const box = (gb, c, ex, ey, ez, kind) => gb.box(c, ex, ey, ez, rec0, kind, uvAuto, null);
  const cut = (S, o, sets = LV) => sets.forEach(gb => shellCut(gb, THREE, S, { rec: rec0, lod: LV.indexOf(gb), ...o }));
  if (v.recipe !== 'trainshed') return;
  const Hs = 9, rise = hw * kv(K, 'rise', 0.62), bay = kv(K, 'bay', 9), nb = Math.max(3, Math.round(2 * hl / bay));
  // the arch profile across the span (an ellipse quadrant each side) and its point at w
  const NP = 24, prof = Array.from({ length: NP + 1 }, (_, i) => { const t = Math.PI * i / NP; return [-Math.cos(t) * (hw - 1.4), Hs + Math.sin(t) * rise]; });
  const ring = (a, off = 0) => prof.map(([w, y]) => at(a, w * (1 - off / hw), y + off));
  // roof: solid haunches (roof material), glazed crown; both faces
  const nA = Math.max(2, Math.round(2 * hl / 3)), rings = Array.from({ length: nA + 1 }, (_, i) => ring(-hl + 2 * hl * i / nA));
  const band = (j0, j1) => rings.map(r => r.slice(j0, j1 + 1));
  for (const gb of LV) for (const [j0, j1, glass] of [[0, 6, false], [6, 18, true], [18, NP, false]]) { const rr = band(j0, j1); for (const o of [1, -1]) loft(glass ? gb.glass : o > 0 ? gb.roof : gb.masonry, rr, rec0, glass ? glassPack(0.4, 2.8, 2.8, G_.skylight) : o > 0 ? 0 : IN_K, { open: true, orient: (i, j, p) => mul(sub(p, at(-hl + 2 * hl * i / nA, 0, Hs)), o) }); }
  // lattice ribs every bay: two chords and a zigzag web
  for (let k = 0; k <= nb; k++) { const a = -hl + 2 * hl * k / nb, r0 = ring(a, 0), r1 = ring(a, -0.9);
    for (const gb of [near, mid]) for (let i = 1; i < r0.length; i++) { gb.metal.beam(r0[i - 1], r0[i], 0.12, 0.12, rec0, M_.dark, undefined, A3); gb.metal.beam(r1[i - 1], r1[i], 0.12, 0.12, rec0, M_.dark, undefined, A3); }
    for (let i = 1; i < r0.length; i++) near.metal.beam(i % 2 ? r0[i - 1] : r1[i - 1], i % 2 ? r1[i] : r0[i], 0.05, 0.05, rec0, M_.dark, undefined, A3);
    for (const s of [-1, 1]) for (const gb of [near, mid]) gb.metal.cyl(at(a, s * (hw - 1.4), 0), at(a, s * (hw - 1.4), Hs), 0.35, 10, rec0, M_.dark, { caps: true }); }
  for (const gb of [near, mid]) for (let j = 0; j <= NP; j += 3) gb.metal.beam(ring(-hl, -0.45)[j], ring(hl, -0.45)[j], 0.08, 0.1, rec0, M_.dark, undefined, UP);
  // side walls: brick, arched windows, inner faces; a cornice
  for (const s of [-1, 1]) { const o2 = mul(W3, s), U = norm(crs(UP, o2)), p0 = sub(at(0, s * hw, 0), mul(U, hl));
    cut((u, vv) => add(add(p0, mul(U, u)), [0, vv, 0]), { u0: 0, u1: 2 * hl, v0: 0, v1: Hs + 1, du: 99, dv: 99, kind: 0, ref: () => o2, inner: 1.0, innerKind: 0, holes: Array.from({ length: nb }, (_, k) => ({ u: (k + 0.5) * 2 * hl / nb, v: 2.2, w: 2.6, h: 5.2, shape: 'round', depth: 1.0, glass: G_.glass, innerGlass: G_.plain, frame: 0.3, frameKind: DS, seed: k })) });
    for (const gb of LV) box(gb.masonry, at(0, s * (hw - 0.5), Hs + 1.3), mul(A3, hl + 0.3), [0, 0.3, 0], mul(W3, 0.8), DS); }
  // the end screen: the arch filled with glass on a grid of mullions, an arched entrance below
  const end = fa => { const a = fa * hl, pts = [[-(hw - 1.4), 0], ...prof.map(([w, y]) => [w, y]), [hw - 1.4, 0]];
    for (const gb of LV) for (const o of [1, -1]) { const P3 = pts.map(([w, y]) => at(a, w, y)), tris = THREE.ShapeUtils.triangulateShape(pts.map(([w, y]) => new THREE.Vector2(w, y)), []); for (const t of tris) gb.glass.poly(t.map(i => P3[i]), mul(A3, fa * o), t.map(i => [(pts[i][0] + hw) / (2 * hw), pts[i][1] / (Hs + rise)]), rec0, glassPack(0.3, 3, 3, G_.skylight)); }
    for (let w = -(hw - 1.4); w <= hw - 1.4 + 0.01; w += 2.6) { let top = Hs; for (const [pw, py] of prof) if (Math.abs(pw - w) < 1.3) top = Math.max(top, py); for (const gb of [near, mid]) gb.metal.beam(at(a, w, 0), at(a, w, top), 0.07, 0.07, rec0, M_.dark, undefined, A3); }
    for (let y = 2.6; y < Hs + rise; y += 2.6) { const half = y <= Hs ? hw - 1.4 : (hw - 1.4) * Math.sqrt(Math.max(0, 1 - Math.pow((y - Hs) / rise, 2))); if (half > 0.5) for (const gb of [near, mid]) gb.metal.beam(at(a, -half, y), at(a, half, y), 0.07, 0.07, rec0, M_.dark, undefined, UP); } };
  end(1);
  // platforms and tracks
  const nP = Math.max(1, Math.min(Math.floor((2 * hw - 4) / 8), Math.round(kv(K, 'platforms', Math.max(2, Math.floor((2 * hw - 4) / 13)))))), pw2 = 2 * hw / (nP + 1);
  for (let i = 0; i < nP; i++) { const w = -hw + pw2 * (i + 1); for (const gb of LV) box(gb.paving, at(0, w, 0.5), mul(A3, hl - 2), [0, 0.5, 0], mul(W3, 3.2), 3 + IN_K);
    for (let a = -hl + 6; a < hl - 4; a += 12) { const q = at(a, w, 1.0); near.metal.cyl(q, add(q, [0, 4, 0]), 0.08, 8, rec0, M_.dark, { caps: true }); near.glass.cyl(add(q, [0, 4, 0]), add(q, [0, 4.6, 0]), 0.22, 8, rec0, glassPack(0.5, 0.4, 0.6, G_.lamp), { caps: true }); } }
  for (let i = 0; i <= nP; i++) { const wc = -hw + pw2 * (i + 0.5); for (const s of [-0.72, 0.72]) for (const gb of [near, mid]) gb.metal.beam(at(-hl, wc + s, 0.18), at(hl, wc + s, 0.18), 0.04, 0.08, rec0, M_.rail, undefined, UP);
    for (let a = -hl + 0.4; a < hl; a += 0.7) box(near.wood, at(a, wc, 0.06), mul(A3, 0.13), [0, 0.06, 0], mul(W3, 1.25), woodPack(W_.raw, 0.26, 2.5)); }
  { const fl = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => at(a * hl, b * (hw - 0.9), 0.02)); for (const gb of LV) gb.paving.poly(fl, UP, fl.map(p => [p[0], p[2]]), rec0, 7 + IN_K); }
}
