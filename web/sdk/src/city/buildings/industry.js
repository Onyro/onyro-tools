// industry.js: industry, infrastructure and the last few types the grammar could not reach. Grain silos (a row of
// concrete bins, a headhouse, a conveyor gallery), a gasholder (a lattice guide frame round a telescoping drum), a
// sawtooth factory (north-light roofs, brick walls, a chimney), a refinery (columns, spheres, tanks, pipe racks), a
// ship-to-shore port crane, an arch dam (a curved wall whose base follows the valley, a stepped spillway), a
// Mesoamerican stepped pyramid with a temple and roof comb, a Japanese castle keep (a battered stone base, tiers of
// white walls under flared hip roofs and gables, roof fish), and a building site (a concrete frame going up, scaffold,
// netting, a tower crane). Methods only: numbers and hashes.
import { woodPack, W_, M_, G_, glassPack } from './building.js';
import { loft, ring, lathe, MK } from './scifi.js';
import { kv, kb } from './recipe-knobs.js';

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const UP = [0, 1, 0], ST = 13, DS = 12, CON = MK.concrete;
const uvAuto = (p, n) => Math.abs(n[1]) > 0.7 ? [p[0], p[2] + 4096] : [p[0] * -n[2] + p[2] * n[0], p[1] + 64];
export const INDUSTRY_RECIPES = ['silos', 'gasholder', 'sawtooth', 'refinery', 'portcrane', 'dam', 'mesopyramid', 'tenshu', 'construction'];

export function industryRecipe(v, x) {
  const { out, rec0, hh, P0, THREE, frontN } = x, K = x.K || {}, near = out[0], mid = out[1], far = out[2], LV = [near, mid, far], y0 = v.y0;
  const G = (px, pz) => (x.groundAt ? x.groundAt(px, pz) : y0);
  const A3 = [P0.ax[0], 0, P0.ax[1]], W3 = [P0.aw[0], 0, P0.aw[1]], C = [P0.c[0], y0, P0.c[1]], hl = P0.hl, hw = P0.hw;
  const fs = Math.sign(P0.aw[0] * frontN[0] + P0.aw[1] * frontN[1]) || 1, Fo = mul(W3, fs);
  const at = (a, w, y = 0) => add(C, add(add(mul(A3, a), mul(W3, w)), [0, y, 0]));
  const box = (gb, c, ex, ey, ez, kind = CON) => gb.box(c, ex, ey, ez, rec0, kind, uvAuto, null);
  const bx = (sets, c, ha, hy, hw2, kind = CON, key = 'masonry') => { for (const gb of sets) box(gb[key], add(c, [0, hy, 0]), mul(A3, ha), [0, hy, 0], mul(W3, hw2), kind); };
  const line = (a, b, r, sets, kind = M_.dark) => { for (const gb of sets) gb.metal.cyl(a, b, r, gb === near ? 6 : 3, rec0, kind, {}); };
  const lath = (sets, key, c, prof, seg, kind = CON, o = {}) => { for (const gb of sets) lathe(gb[key], c, prof, gb === near ? seg : gb === mid ? Math.max(6, seg >> 1) : Math.max(4, seg >> 2), rec0, kind, o); };
  // a lattice mast between two points: four chords and zigzag bracing (cranes, guide frames)
  const lattice = (p0, p1, s, sets, kind = M_.hazard, step = 2.2) => {
    const d = norm(sub(p1, p0)), L = len(sub(p1, p0)), e1 = norm(Math.abs(d[1]) > 0.9 ? crs(d, [1, 0, 0]) : crs(d, UP)), e2 = crs(d, e1), cs = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
    const P = (k, t) => add(add(p0, mul(d, t)), add(mul(e1, cs[k][0] * s / 2), mul(e2, cs[k][1] * s / 2)));
    for (let k = 0; k < 4; k++) line(P(k, 0), P(k, L), s * 0.06 + 0.05, sets, kind);
    if (sets.includes(near)) for (let t = 0; t < L - 0.01; t += step) for (let k = 0; k < 4; k++) { line(P(k, t), P((k + 1) % 4, Math.min(L, t + step)), s * 0.03 + 0.02, [near], kind); line(P(k, t), P((k + 1) % 4, t), s * 0.03 + 0.02, [near], kind); }
  };
  // a hip roof over a rectangle (centre c at eave height), with flared eaves `ov`; rise to a ridge along a
  const hip = (c, ha, hw2, rise, ov, sets = LV, ridgeK = 0.4) => {
    const r0 = add(c, add(mul(A3, -ha * ridgeK), [0, rise, 0])), r1 = add(c, add(mul(A3, ha * ridgeK), [0, rise, 0])), E = (sa, sw) => add(c, add(add(mul(A3, sa * (ha + ov)), mul(W3, sw * (hw2 + ov))), [0, -ov * 0.35, 0]));
    for (const gb of sets) for (const [q, n] of [[[E(-1, -1), E(1, -1), r1, r0], mul(W3, -1)], [[E(1, 1), E(-1, 1), r0, r1], W3], [[E(1, -1), E(1, 1), r1], A3], [[E(-1, 1), E(-1, -1), r0], mul(A3, -1)]]) gb.roof.poly(q, norm(add(n, [0, 1.2, 0])), q.map(p => [dot(p, n[0] ? norm([n[2], 0, -n[0]]) : A3), p[1] - y0]), rec0, 0);
  };

  if (v.recipe === 'silos') {
    // a row (or two) of tall concrete bins, a headhouse tower at one end, a gallery along the tops with a conveyor
    const R = Math.min(hw * 0.48, 5), rows = K.rows != null ? 1 + Math.round(kv(K, 'rows', 0)) : hw > 2.2 * R * 1.05 * 1.5 ? 2 : 1, n = Math.max(3, Math.floor((2 * hl - 14) / (2 * R + 0.3))), H = kv(K, 'binHeight', 28 + hh(1, 1, 1) * 12);
    for (let r = 0; r < rows; r++) for (let k = 0; k < n; k++) { const c = at(-hl + 14 + R + k * (2 * R + 0.3), rows === 2 ? (r ? R + 0.15 : -R - 0.15) : 0); lath(LV, 'masonry', c, [[R, -1], [R, H], [R * 0.6, H + 1.2], [0.05, H + 1.4]], 24); }
    bx(LV, at(-hl + 7, 0), 6.5, (H + 14) / 2, Math.max(R * rows, 5));
    for (let y = 4; y < H + 12; y += 3.4) for (const gb of [near]) for (const s of [-1, 1]) gb.glass.poly([at(-hl + 0.48, s * 2.5 - 0.6, y), at(-hl + 0.48, s * 2.5 + 0.6, y), at(-hl + 0.48, s * 2.5 + 0.6, y + 1.6), at(-hl + 0.48, s * 2.5 - 0.6, y + 1.6)], mul(A3, -1), [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, glassPack(0.3, 1.2, 1.6, G_.plain));
    bx(LV, at(R, 0, H + 1.4), hl - 14, 1.6, 2.2, M_.white, 'metal');
    lath(LV, 'metal', at(-hl + 7, 0, H + 14), [[1.4, 0], [1.4, 4], [0.05, 4.4]], 10, M_.white);
    line(at(hl - 2, 0, H + 3), at(hl + 20, 0, 3), 0.8, LV, M_.white);
    return;
  }
  if (v.recipe === 'gasholder') {
    // a ring of lattice guide columns tied by girders at three levels, the drum rising inside (two lifts)
    const R = Math.min(hl, hw) * 0.92, H = R * 1.25, nC = 16, lift = kv(K, 'lift', 0.35 + hh(2, 1, 1) * 0.55);
    for (let k = 0; k < nC; k++) { const a = k * 2 * Math.PI / nC, p = at(Math.cos(a) * R, Math.sin(a) * R); lattice(p, add(p, [0, H, 0]), 1.1, LV, M_.dark, 2.6); }
    for (const t of [0.34, 0.67, 1]) for (const gb of [near, mid]) { const r2 = Array.from({ length: nC }, (_, k) => { const a = k * 2 * Math.PI / nC; return at(Math.cos(a) * R, Math.sin(a) * R, H * t); }); for (let k = 0; k < nC; k++) gb.metal.beam(r2[k], r2[(k + 1) % nC], 0.25, 0.35, rec0, M_.dark); }
    const hD = H * (0.45 + lift * 0.5);
    lath(LV, 'metal', C, [[R - 1.2, -0.5], [R - 1.2, hD * 0.55], [R - 1.6, hD * 0.55], [R - 1.6, hD], [R * 0.9, hD + R * 0.06], [0.05, hD + R * 0.1]], 48, M_.dark);
    return;
  }
  if (v.recipe === 'sawtooth') {
    // north-light sheds: brick walls, a row of sawtooth roofs (steep glazed face, shallow slated back), a chimney
    const H = 6.5, n = Math.round(kv(K, 'teeth', Math.max(3, Math.round(2 * hw / 9)))), tw = 2 * hw / n, th = 3.4;
    for (const [o2, l2, off] of [[A3, 2 * hw, hl], [mul(A3, -1), 2 * hw, hl], [W3, 2 * hl, hw], [mul(W3, -1), 2 * hl, hw]]) { for (const gb of LV) box(gb.masonry, add(add(C, mul(o2, off - 0.3)), [0, H / 2, 0]), mul(o2, 0.3), [0, H / 2, 0], mul(norm(crs(UP, o2)), l2 / 2), 0);
      const nw = Math.round(l2 / 4.5); for (let k = 0; k < nw; k++) { const U = norm(crs(UP, o2)), q = add(add(C, mul(o2, off + 0.01)), add(mul(U, -l2 / 2 + (k + 0.5) * l2 / nw), [0, 1.2, 0])); for (const gb of [near, mid]) gb.glass.poly([add(q, mul(U, -1)), add(q, mul(U, 1)), add(add(q, mul(U, 1)), [0, 3.8, 0]), add(add(q, mul(U, -1)), [0, 3.8, 0])], o2, [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, glassPack(hh(k, 3, 1), 2, 3.8, G_.plain)); } }
    for (let i = 0; i < n; i++) { const w0 = -hw + i * tw, w1 = w0 + tw;
      for (const gb of LV) { gb.glass.poly([at(-hl, w0, H), at(hl, w0, H), at(hl, w0 + 0.01, H + th), at(-hl, w0 + 0.01, H + th)], mul(W3, -1), [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, glassPack(0.4, 3, 3, G_.skylight)); const q = [at(-hl, w0 + 0.01, H + th), at(hl, w0 + 0.01, H + th), at(hl, w1, H), at(-hl, w1, H)]; gb.roof.poly(q, norm(add(W3, [0, tw / th, 0])), [[0, 0], [2 * hl, 0], [2 * hl, tw], [0, tw]], rec0, 0);
        for (const sa of [-1, 1]) gb.masonry.poly([at(sa * hl, w0, H), at(sa * hl, w1, H), at(sa * hl, w0 + 0.01, H + th)], mul(A3, sa), [[0, 0], [1, 0], [0, 1]], rec0, 0); } }
    const ch = at(hl - 4, hw - 4); if (kb(K, 'chimney', true)) lath(LV, 'masonry', ch, [[2.2, -0.5], [1.6, 32], [1.9, 33], [1.6, 33.6]], 16, 0);
    return;
  }
  if (v.recipe === 'refinery') {
    // distillation columns with platforms, spherical tanks on legs, cylindrical tanks, pipe racks between them, a flare
    const cols = Math.round(kv(K, 'stills', 3 + Math.floor(hh(3, 1, 1) * 3)));
    for (let k = 0; k < cols; k++) { const c = at(-hl * 0.6 + k * 7, -hw * 0.4), H = 24 + hh(k, 3, 2) * 30, r = 1.4 + hh(k, 4, 2) * 1.6; lath(LV, 'metal', c, [[r * 1.4, 0], [r * 1.4, 2], [r, 2.4], [r, H], [r * 0.6, H + r * 0.6], [0.05, H + r * 0.8]], 16, M_.white); for (let y = 6; y < H; y += 6) lath([near], 'metal', add(c, [0, y, 0]), [[r + 1.2, 0], [r + 1.2, 0.15], [r, 0.2]], 16, M_.hazard); }
    for (let k = 0; k < Math.round(kv(K, 'spheres', 3)); k++) { const c = at(hl * 0.15 + k * 14, -hw * 0.45, 7), R = 5.5; for (const gb of LV) { gb.metal.dome(c, R, R, rec0, M_.white, gb === near ? 20 : 10, gb === near ? 8 : 4); gb.metal.dome(c, R, -R, rec0, M_.white, gb === near ? 20 : 10, gb === near ? 8 : 4); } for (let j = 0; j < 6; j++) { const a = j * Math.PI / 3; line(add(c, [Math.cos(a) * R * 0.8, -3, Math.sin(a) * R * 0.8]), [c[0] + Math.cos(a) * R * 0.8, y0, c[2] + Math.sin(a) * R * 0.8], 0.3, [near, mid], M_.white); } }
    for (let k = 0; k < Math.round(kv(K, 'tanks', 4)); k++) { const c = at(-hl * 0.55 + k * 22, hw * 0.45), R = 8 + hh(k, 6, 1) * 4; lath(LV, 'metal', c, [[R, 0], [R, 12], [R * 0.95, 12.6], [0.05, 13.2]], 32, M_.white); }
    for (const w of [-2, 2]) for (let a = -hl * 0.8; a < hl * 0.8; a += 8) { for (const s of [-1, 1]) line(at(a, w + s * 2, 0), at(a, w + s * 2, 7), 0.2, [near, mid]); line(at(a, w - 2, 7), at(a, w + 2, 7), 0.2, [near]); }
    for (let p = 0; p < 6; p++) line(at(-hl * 0.8, -1.5 + p * 0.6, 7.4), at(hl * 0.8, -1.5 + p * 0.6, 7.4), 0.22, [near, mid], p % 2 ? M_.white : M_.pipe);
    const fl = at(hl - 6, hw - 6); line(fl, add(fl, [0, 45, 0]), 0.6, LV, M_.white); for (const gb of [near, mid]) gb.metal.cyl(add(fl, [0, 45, 0]), add(fl, [0, 47, 0]), 0.8, 8, rec0, M_.dark, { caps: true });
    return;
  }
  if (v.recipe === 'portcrane') {
    // a ship-to-shore container crane: an A-frame on four legs over the rails, a boom out over the water, a trolley
    const sp = Math.min(hw * 0.8, 15), lg = Math.min(hl * 0.35, 9), H = kv(K, 'height', 42), OR = kv(K, 'outreach', 55), bo = Fo;
    for (const sa of [-1, 1]) for (const sw of [-1, 1]) lattice(at(sa * lg, sw * sp, 0), at(sa * lg, sw * sp, H), 1.6, LV, M_.hazard, 3);
    for (const sw of [-1, 1]) for (const gb of LV) box(gb.metal, at(0, sw * sp, H + 0.8), mul(A3, lg + 1), [0, 0.8, 0], mul(W3, 1), M_.hazard);
    for (const sa of [-1, 1]) lattice(at(sa * lg, -sp - 30 * fs, H + 2), at(sa * lg, sp + OR * fs, H + 2), 1.4, LV, M_.hazard, 3);
    for (const sa of [-1, 1]) { line(at(sa * lg, 0, H + 22), at(sa * lg, sp + (OR - 5) * fs, H + 2.5), 0.25, LV); line(at(sa * lg, 0, H + 22), at(sa * lg, -sp - 28 * fs, H + 2.5), 0.25, LV); lattice(at(sa * lg, -sp, H), at(sa * lg, 0, H + 22), 1.2, LV, M_.hazard, 3); lattice(at(sa * lg, sp, H), at(sa * lg, 0, H + 22), 1.2, LV, M_.hazard, 3); }
    for (const gb of LV) { box(gb.metal, at(0, sp + OR * 0.36 * fs, H + 0.2), mul(A3, 2.5), [0, 1.5, 0], mul(W3, 2.5), M_.white); box(gb.metal, at(0, -sp - 8 * fs, H + 4), mul(A3, 4), [0, 3, 0], mul(W3, 6), M_.hazard); }
    for (const gb of [near, mid]) box(gb.metal, at(0, sp + OR * 0.36 * fs, H - 14), mul(A3, 6.1), [0, 1.3, 0], mul(W3, 1.25), M_.dark);
    for (const s of [-1, 1]) line(at(s * 2, sp + OR * 0.36 * fs, H), at(s * 2, sp + OR * 0.36 * fs, H - 12.7), 0.05, [near]);
    return;
  }
  if (v.recipe === 'dam') {
    // an arch dam across the valley: a curved wall bowed upstream, its foot following the ground, a crest road with a
    // parapet, a stepped spillway down the middle of the downstream face, a valve house
    const Rp = hl * 1.6, H = kv(K, 'height', 18 + hh(4, 1, 1) * 22), n = 40, T = kv(K, 'thickness', 6), bowC = at(0, -fs * (Rp - hw * 0.6));
    const P = (t, r, y) => { const a = (t - 0.5) * 2 * Math.asin(Math.min(0.99, hl / Rp)), d = add(mul(A3, Math.sin(a)), mul(Fo, Math.cos(a))); return add(bowC, add(mul(d, r), [0, y, 0])); };
    const crest = Math.max(...Array.from({ length: 11 }, (_, i) => G(...[P(i / 10, Rp, 0)[0], P(i / 10, Rp, 0)[2]]))) + 0 + H * 0.15, foot = i => { const p = P(i / n, Rp, 0); return G(p[0], p[2]) - 1.5; };
    const yTop = Math.max(crest, y0 + H) - y0;
    for (const gb of LV) {
      const up = [], dn = [], upT = [], dnT = []; for (let i = 0; i <= n; i++) { const t = i / n, fb = foot(i) - y0, bat = Math.max(0, yTop - fb) * 0.28; up.push(P(t, Rp, fb)); upT.push(P(t, Rp, yTop)); dn.push(P(t, Rp + T + bat, fb)); dnT.push(P(t, Rp + T, yTop)); }
      loft(gb.masonry, [up, upT], rec0, CON, { open: true, orient: () => mul(Fo, -1) }); loft(gb.masonry, [dnT, dn], rec0, CON, { open: true, orient: () => Fo }); loft(gb.paving, [upT, dnT], rec0, 0, { open: true, orient: () => UP });
      for (const [i, s] of [[0, -1], [n, 1]]) gb.masonry.poly([up[i], dn[i], dnT[i], upT[i]], mul(A3, s), [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, CON);
    }
    for (let i = 0; i <= n; i += 2) for (const o of [0, T]) near.masonry.box(add(P(i / n, Rp + o, yTop + 0.6), [0, 0, 0]), mul(A3, 0.25), [0, 0.6, 0], mul(Fo, 0.25), rec0, CON, uvAuto, null);
    if (kb(K, 'spillway', true)) for (let k = 0; k < 10; k++) { const t0 = 0.44, t1 = 0.56, yb = yTop - k * yTop / 10, r = Rp + T + 0.6 + k * 1.6; for (const gb of [near, mid]) { const q = [P(t0, r, yb), P(t1, r, yb), P(t1, r + 1.6, yb), P(t0, r + 1.6, yb)]; gb.paving.poly(q, UP, q.map(p => [p[0], p[2]]), rec0, 9); } }
    const vh = P(0.3, Rp + T + 3, foot(12) - y0 + 1); bx([near, mid], vh, 4, 3, 3, 0);
    // the reservoir: declared as water upstream (the bowed side), held by the dam's footprint raised to the crest
    if (x.water && kb(K, 'reservoir', true)) { const up = add(C, mul(Fo, -(hw + 30))); x.water.push({ id: 'dam' + C.map(q => q.toFixed(1)).join(','), level: y0 + yTop - 4, seed: [up[0], up[2]], bounds: [C[0] - 600, C[2] - 600, 1200, 1200], barrier: [{ poly: v.poly, top: y0 + yTop }] }); }
    return;
  }
  if (v.recipe === 'mesopyramid') {
    // nine stepped terraces with talud-tablero profiles, a broad stair up the front between balustrades, a temple on
    // top with a doorway and a roof comb
    const S = Math.min(hl, hw) * 0.95, nT = Math.round(kv(K, 'pyramidTerraces', 9)), H = S * 0.95, th = H / nT;
    for (let k = 0; k < nT; k++) { const s0 = S * (1 - k * 0.075), s1 = s0 - S * 0.05, y = k * th;
      for (const gb of LV) { const B = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => at(a * s0, b * s0, y)), T2 = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => at(a * s1, b * s1, y + th * 0.62)), T3 = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => at(a * s1, b * s1, y + th));
        for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, mI = mul(add(B[i], B[j]), 0.5), nO = norm([mI[0] - C[0], 0, mI[2] - C[2]]); gb.masonry.poly([B[i], B[j], T2[j], T2[i]], norm(add(nO, [0, 0.3, 0])), [[0, 0], [2 * s0, 0], [2 * s1, th], [0, th]], rec0, ST); gb.masonry.poly([T2[i], T2[j], T3[j], T3[i]], nO, [[0, 0], [2 * s1, 0], [2 * s1, th * 0.4], [0, th * 0.4]], rec0, DS); }
        gb.paving.poly(T3, UP, T3.map(p => [p[0], p[2]]), rec0, 2); } }
    const sw = S * 0.22, f = Fo;
    for (const gb of LV) { const b0 = add(add(C, mul(f, S + 1)), [0, 0, 0]), t0 = add(add(C, mul(f, S * (1 - (nT - 1) * 0.075) - S * 0.05)), [0, H, 0]), U = norm(crs(UP, f)); const q = [add(b0, mul(U, -sw)), add(b0, mul(U, sw)), add(t0, mul(U, sw)), add(t0, mul(U, -sw))]; gb.masonry.poly(q, norm(add(f, [0, 1, 0])), [[0, 0], [2 * sw, 0], [2 * sw, H * 1.4], [0, H * 1.4]], rec0, DS);
      if (gb === near) { const nS = Math.round(H / 0.3); for (let k = 0; k < nS; k++) { const t = k / nS, p = add(b0, mul(sub(t0, b0), t)); box(gb.masonry, add(p, [0, 0.15, 0]), mul(U, sw), [0, 0.15, 0], mul(f, 0.18), DS); } }
      for (const s of [-1, 1]) gb.masonry.beam(add(b0, add(mul(U, s * (sw + 0.6)), [0, 0.6, 0])), add(t0, add(mul(U, s * (sw + 0.6)), [0, 0.6, 0])), 0.6, 0.6, rec0, ST, uvAuto, UP); }
    if (!kb(K, 'temple', true)) return;
    const tc = at(0, 0, H), ts = S * 0.2, U = norm(crs(UP, f));
    bx(LV, tc, ts, ts * 0.45, ts, ST);
    for (const gb of [near, mid]) gb.wood.poly([add(tc, add(add(mul(f, ts + 0.02), mul(U, -ts * 0.25)), [0, 0, 0])), add(tc, add(add(mul(f, ts + 0.02), mul(U, ts * 0.25)), [0, 0, 0])), add(tc, add(add(mul(f, ts + 0.02), mul(U, ts * 0.25)), [0, ts * 0.6, 0])), add(tc, add(add(mul(f, ts + 0.02), mul(U, -ts * 0.25)), [0, ts * 0.6, 0]))], f, [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, woodPack(W_.raw, 1, 1));
    bx(LV, add(tc, [0, ts * 0.9, 0]), ts * 1.05, ts * 0.1, ts * 1.05, DS);
    bx(LV, add(tc, [0, ts * 1.1, 0]), ts * 0.15, ts * 0.45, ts * 0.8, ST);
    return;
  }
  if (v.recipe === 'tenshu') {
    // a battered stone base whose faces curve out at the foot, then tiers of white walls with dark lower boards and
    // windows, each under a flared hip roof; chidori gables on the faces, a roof fish at each end of the top ridge
    const S = Math.min(hl, hw) * 0.92, Hb = S * kv(K, 'base', 0.45), nT = Math.round(kv(K, 'tiers', 4 + Math.floor(hh(5, 1, 1) * 2))), shrink = 0.84, tierH = 4.2;
    for (const gb of LV) { const rings2 = []; for (let i = 0; i <= 6; i++) { const t = i / 6, k = 1 - 0.2 * Math.pow(1 - t, 2) * 0 - 0.16 * (1 - Math.pow(1 - t, 0.5)) ; rings2.push([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => at(a * S * (1.18 - 0.18 * Math.pow(t, 0.6)) * k / k, b * S * (1.18 - 0.18 * Math.pow(t, 0.6)), t * Hb))); } loft(gb.masonry, rings2, rec0, ST); }
    let y = Hb, s = S * 0.96;
    for (let k = 0; k < nT; k++) {
      const sa = s, sw = s * (k === 0 ? 0.92 : 1);
      for (const gb of LV) box(gb.masonry, at(0, 0, y + tierH / 2), mul(A3, sa), [0, tierH / 2, 0], mul(W3, sw), 1);
      for (const gb of [near, mid]) box(gb.wood, at(0, 0, y + 0.9), mul(A3, sa + 0.03), [0, 0.9, 0], mul(W3, sw + 0.03), woodPack(W_.plank, 3, 1.8));
      for (const [o2, l2] of [[A3, sw], [mul(A3, -1), sw], [W3, sa], [mul(W3, -1), sa]]) { const U = norm(crs(UP, o2)), off = Math.abs(dot(o2, A3)) > 0.5 ? sa : sw, nw = Math.max(2, Math.round(l2 / 1.8)); for (let j = 0; j < nw; j++) { const q = add(at(0, 0, y + tierH * 0.55), add(mul(o2, off + 0.04), mul(U, -l2 + (j + 0.5) * 2 * l2 / nw))); for (const gb of [near, mid]) gb.wood.poly([add(q, add(mul(U, -0.4), [0, -0.5, 0])), add(q, add(mul(U, 0.4), [0, -0.5, 0])), add(q, add(mul(U, 0.4), [0, 0.5, 0])), add(q, add(mul(U, -0.4), [0, 0.5, 0]))], o2, [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, woodPack(W_.lattice, 0.8, 1)); } }
      const top = k === nT - 1, ov = 1.6 - k * 0.12;
      hip(at(0, 0, y + tierH), sa, sw, top ? sw * 0.9 : 1.6, ov, LV, top ? 0.45 : 0.98);
      if (!top) for (const o2 of [A3, mul(A3, -1)]) if (hh(k, 7, 1) < 0.6) { const U = norm(crs(UP, o2)), base = add(at(0, 0, y + tierH + 0.2), mul(o2, sa * 0.6)); for (const gb of [near, mid]) { const t3 = [add(base, mul(U, -sw * 0.4)), add(base, mul(U, sw * 0.4)), add(base, [0, sw * 0.42, 0])]; gb.masonry.poly(t3, o2, [[0, 0], [1, 0], [0.5, 1]], rec0, 1); for (const sg of [-1, 1]) gb.roof.poly([add(t3[sg < 0 ? 0 : 1], add(mul(o2, 0.4), [0, -0.1, 0])), add(t3[2], add(mul(o2, 0.4), [0, 0.15, 0])), add(t3[2], add(mul(o2, -sa * 0.5), [0, 0.15, 0])), add(t3[sg < 0 ? 0 : 1], add(mul(o2, -sa * 0.5), [0, -0.1, 0]))], norm(add(mul(U, sg), UP)), [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, 0); } }
      y += tierH + (top ? 0 : 1.2); s *= shrink;
    }
    for (const sg of [-1, 1]) { const q = at(sg * s / shrink * 0.45, 0, y + s / shrink * 0.9 * 0.9); for (const gb of [near, mid]) { gb.metal.cyl(q, add(q, [0, 1.0, 0]), 0.3, 6, rec0, M_.bronze, { caps: true, r1: 0.12 }); gb.metal.beam(add(q, [0, 0.9, 0]), add(q, add(mul(A3, -sg * 0.5), [0, 1.3, 0])), 0.12, 0.25, rec0, M_.bronze); } }
    return;
  }
  if (v.recipe === 'construction') {
    // a concrete frame going up: finished floors at the bottom, bare columns and slabs above, rebar on the top, scaffold
    // and netting on the street face, a tower crane, piles of material, a site hoarding
    const nF = Math.round(kv(K, 'floors', 5 + Math.floor(hh(6, 1, 1) * 6))), fH = 3.3, done = Math.floor(nF * kv(K, 'done', 0.4)), bays = [Math.max(2, Math.round(2 * hl / 6)), Math.max(2, Math.round(2 * hw / 6))];
    for (let f = 0; f <= nF; f++) { const y = f * fH; for (const gb of LV) box(gb.masonry, at(0, 0, y + 0.15), mul(A3, hl), [0, 0.15, 0], mul(W3, hw), CON);
      if (f < nF) for (let i = 0; i <= bays[0]; i++) for (let j = 0; j <= bays[1]; j++) for (const gb of (i % bays[0] === 0 || j % bays[1] === 0) ? [near, mid] : [near]) box(gb.masonry, at(-hl + 0.3 + i * (2 * hl - 0.6) / bays[0], -hw + 0.3 + j * (2 * hw - 0.6) / bays[1], y + fH / 2 + 0.15), mul(A3, 0.25), [0, fH / 2 - 0.15, 0], mul(W3, 0.25), CON);
      if (f < done) for (const [o2, l2, off] of [[A3, hw, hl], [mul(A3, -1), hw, hl], [W3, hl, hw], [mul(W3, -1), hl, hw]]) for (const gb of LV) box(gb.masonry, add(at(0, 0, y + fH / 2 + 0.15), mul(o2, off - 0.15)), mul(o2, 0.15), [0, fH / 2 - 0.15, 0], mul(norm(crs(UP, o2)), l2), 0); }
    for (let i = 0; i <= bays[0]; i++) for (let j = 0; j <= bays[1]; j++) for (let k = 0; k < 4; k++) near.metal.cyl(at(-hl + 0.2 + i * (2 * hl - 0.6) / bays[0] + (k % 2) * 0.2, -hw + 0.2 + j * (2 * hw - 0.6) / bays[1] + (k >> 1) * 0.2, nF * fH + 0.3), at(-hl + 0.2 + i * (2 * hl - 0.6) / bays[0] + (k % 2) * 0.2, -hw + 0.2 + j * (2 * hw - 0.6) / bays[1] + (k >> 1) * 0.2, nF * fH + 1.5), 0.016, 3, rec0, M_.rail, {});
    // scaffold on the front: standards, ledgers, boards; netting over the upper half
    if (kb(K, 'scaffold', true)) {
    const fo = Fo, U = norm(crs(UP, fo)), sf = at(0, 0, 0), L2 = Math.abs(dot(fo, A3)) > 0.5 ? hw : hl, D2 = Math.abs(dot(fo, A3)) > 0.5 ? hl : hw;
    for (let u = -L2; u <= L2 + 0.01; u += 2.5) for (const d of [D2 + 0.4, D2 + 1.5]) line(add(sf, add(add(mul(fo, d), mul(U, u)), [0, 0, 0])), add(sf, add(add(mul(fo, d), mul(U, u)), [0, nF * fH + 1, 0])), 0.024, [near, mid], M_.rail);
    for (let y = 2; y < nF * fH + 1; y += 2) { for (const d of [D2 + 0.4, D2 + 1.5]) line(add(sf, add(add(mul(fo, d), mul(U, -L2)), [0, y, 0])), add(sf, add(add(mul(fo, d), mul(U, L2)), [0, y, 0])), 0.024, [near], M_.rail); for (const gb of [near]) box(gb.wood, add(sf, add(mul(fo, D2 + 0.95), [0, y + 0.03, 0])), mul(U, L2), [0, 0.03, 0], mul(fo, 0.55), woodPack(W_.plank, 3, 1)); }
    for (const gb of [near, mid]) gb.wood.poly([add(sf, add(mul(fo, D2 + 1.55), add(mul(U, -L2), [0, nF * fH * 0.45, 0]))), add(sf, add(mul(fo, D2 + 1.55), add(mul(U, L2), [0, nF * fH * 0.45, 0]))), add(sf, add(mul(fo, D2 + 1.55), add(mul(U, L2), [0, nF * fH + 1, 0]))), add(sf, add(mul(fo, D2 + 1.55), add(mul(U, -L2), [0, nF * fH + 1, 0])))], fo, [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, woodPack(W_.fabric, 1, 1));
    }
    // tower crane: a lattice mast, a slewing unit and cab, a jib with a trolley, a counter-jib with weights
    if (kb(K, 'crane', true)) {
    const cm = at(-hl - 4, -hw * 0.3), cH = nF * fH + 18, jd = norm(add(A3, mul(W3, 0.4)));
    lattice(cm, add(cm, [0, cH, 0]), 1.8, LV, M_.hazard, 1.8);
    for (const gb of LV) box(gb.metal, add(cm, [0, cH + 1.2, 0]), [1.6, 0, 0], [0, 1.2, 0], [0, 0, 1.6], M_.white);
    lattice(add(cm, [0, cH + 2.4, 0]), add(add(cm, mul(jd, 45)), [0, cH + 2.4, 0]), 1.2, LV, M_.hazard, 2);
    lattice(add(cm, [0, cH + 2.4, 0]), add(add(cm, mul(jd, -14)), [0, cH + 2.4, 0]), 1.0, LV, M_.hazard, 2);
    for (const gb of LV) box(gb.metal, add(add(cm, mul(jd, -12)), [0, cH + 1.5, 0]), mul(jd, 1.5), [0, 1.2, 0], mul(norm(crs(UP, jd)), 1.2), CON);
    line(add(cm, [0, cH + 9, 0]), add(add(cm, mul(jd, 30)), [0, cH + 3.2, 0]), 0.05, [near, mid]); line(add(cm, [0, cH + 9, 0]), add(add(cm, mul(jd, -13)), [0, cH + 3, 0]), 0.05, [near, mid]); lattice(add(cm, [0, cH + 2.4, 0]), add(cm, [0, cH + 9, 0]), 0.9, [near, mid], M_.hazard, 1.6);
    const tr = add(add(cm, mul(jd, 26)), [0, cH + 1.6, 0]); line(tr, add(tr, [0, -cH * 0.6, 0]), 0.03, [near]); for (const gb of [near]) box(gb.metal, add(tr, [0, -cH * 0.6 - 0.3, 0]), [0.3, 0, 0], [0, 0.3, 0], [0, 0, 0.3], M_.hazard);
    }
    for (let k = 0; k < 4; k++) { const q = at(hl + 3 + (k % 2) * 3, -hw + 3 + k * 2.5); for (const gb of [near, mid]) box(gb.wood, add(q, [0, 0.4, 0]), [1.2, 0, 0], [0, 0.4, 0], [0, 0, 0.5], woodPack(W_.raw, 2.4, 0.8)); }
    return;
  }
}
