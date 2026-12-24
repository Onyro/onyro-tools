// medieval.js: the medieval types the grammar and the fort module do not cover. Romanesque church (thick walls, round
// arches, a portal of stepped archivolts, a blind arcade, a crossing tower with a pyramid roof, an apse with a half
// cone), cloister (an arcaded walk round a garth, lean-to roofs, ranges of two storeys round it), motte-and-bailey (an
// earth mound with a palisade and a timber keep, a palisaded bailey with a hall), tower house (a slender stone tower of
// a merchant family, small windows, putlog holes, a crenellated top), watermill (a stone mill with a turning-ready wheel
// on a mill race), house bridge (a stone arched bridge carrying a lane between rows of jettied houses). Market hall and
// tithe barn are grammar types (building-types.js). Methods only: numbers and hashes.
import { woodPack, W_, M_, G_, glassPack } from './building.js';
import { loft, ring, lathe } from './scifi.js';
import { shellCut, drumS } from './curved.js';
import { kv, kb } from './recipe-knobs.js';

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const UP = [0, 1, 0], DS = 12, ST = 13;
const uvAuto = (p, n) => Math.abs(n[1]) > 0.7 ? [p[0], p[2] + 4096] : [p[0] * -n[2] + p[2] * n[0], p[1] + 64];
export const MEDIEVAL_RECIPES = ['romanesque', 'cloister', 'motte', 'towerhouse', 'watermill', 'housebridge'];

export function medievalRecipe(v, x) {
  const { out, rec0, hh, P0, THREE, frontN } = x, K = x.K || {}, RU = K.ruin || 0, near = out[0], mid = out[1], far = out[2], LV = [near, mid, far], y0 = v.y0;
  const G = (px, pz) => (x.groundAt ? x.groundAt(px, pz) : y0);
  const A3 = [P0.ax[0], 0, P0.ax[1]], W3 = [P0.aw[0], 0, P0.aw[1]], C = [P0.c[0], y0, P0.c[1]], hl = P0.hl, hw = P0.hw;
  const fa = Math.sign(P0.ax[0] * frontN[0] + P0.ax[1] * frontN[1]) || 1, fs = Math.sign(P0.aw[0] * frontN[0] + P0.aw[1] * frontN[1]) || 1;
  const D = mul(A3, -fa), Sd = W3, P = (a, w, y = 0) => add(C, add(add(mul(A3, fa * hl - fa * a), mul(W3, w)), [0, y, 0])), L = 2 * hl, W = 2 * hw;
  const box = (gb, c, ex, ey, ez, kind = 0) => gb.box(c, ex, ey, ez, rec0, kind, uvAuto, null);
  const cut = (S, o, sets = LV) => sets.forEach(gb => shellCut(gb, THREE, S, { rec: rec0, lod: LV.indexOf(gb), ...o }));
  const wallF = (c, outN, l2, H, holes, kind = 0, sets = LV) => { const U = norm(crs(UP, outN)), p0 = sub(c, mul(U, l2 / 2)); cut((u, vv) => add(add(p0, mul(U, u)), [0, vv, 0]), { u0: 0, u1: l2, v0: 0, v1: H, du: 99, dv: 99, holes, kind, ref: () => outN }, sets); };
  const blk = (sets, c, da, h, dw, kind = 0) => { for (const gb of sets) box(gb.masonry, add(c, [0, h, 0]), mul(D, da), [0, h, 0], mul(Sd, dw), kind); };
  // a gable roof along Dd from Pp (eave-line centre), with gable walls at the ends
  const gable = (Pp, Dd, L2, hw2, y, pitch, ends = [true, true], sets = LV, ov = 0.5) => {
    const S2 = norm(crs(UP, Dd)), rise = hw2 * pitch, Q = (a, w, yy) => add(add(add(Pp, mul(Dd, a)), mul(S2, w)), [0, yy - Pp[1], 0]);
    for (const gb of sets) { for (const s of [-1, 1]) { const e0 = Q(-ov, s * (hw2 + ov), y - ov * pitch), e1 = Q(L2 + ov, s * (hw2 + ov), y - ov * pitch), r0 = Q(-ov, 0, y + rise), r1 = Q(L2 + ov, 0, y + rise), sl = Math.hypot(hw2 + ov, rise + ov * pitch); gb.roof.poly([e0, e1, r1, r0], norm(add(mul(S2, s * pitch), UP)), [[-ov, 0], [L2 + ov, 0], [L2 + ov, sl], [-ov, sl]], rec0, 0); }
      [0, L2].forEach((a, i) => { if (!ends[i]) return; const tri = [Q(a, -hw2, y), Q(a, hw2, y), Q(a, 0, y + rise)]; gb.masonry.poly(tri, mul(Dd, i ? 1 : -1), tri.map(p => [dot(p, S2), p[1] - y0 + 64]), rec0, 0); }); }
    return y + rise;
  };
  const pyramid = (c, s, h, sets = LV) => { for (const gb of sets) lathe(gb.roof, c, [[s * Math.SQRT2, 0], [0.05, h]], 4, rec0, 0, { ph: Math.atan2(A3[2], A3[0]) + Math.PI / 4 }); };
  const RA = (n, l2, v0, w0, h0, extra = {}) => Array.from({ length: n }, (_, k) => ({ u: (k + 0.5) * l2 / n, v: v0, w: w0, h: h0, shape: 'round', depth: 1.1, glass: G_.plain, frame: 0.15, frameKind: DS, seed: k + 1, ...extra }));

  if (v.recipe === 'romanesque') {
    // nave and aisles, a west front with a portal of stepped archivolts and a blind arcade, a crossing tower, an apse
    const wn = W * 0.42, hwn = wn / 2, Hn = kv(K, 'naveHeight', Math.min(18, wn * 1.5)), Ha = Hn * 0.55, bay = 5.5, aC = L * 0.62, a1 = aC - hwn, aE = L - hwn - 0.5;
    const nb = Math.max(2, Math.round(a1 / bay)), twin = kb(K, 'westTowers', hh(1, 1, 1) < 0.4);
    for (const s of [-1, 1]) {
      wallF(P(a1 / 2, s * hw), mul(Sd, s), a1, Ha, RA(nb, a1, Ha * 0.4, 1.0, Ha * 0.38));
      wallF(P(a1 / 2, s * hwn, Ha), mul(Sd, s), a1, Hn - Ha, RA(nb, a1, (Hn - Ha) * 0.3, 0.9, (Hn - Ha) * 0.45));
      for (const gb of LV) gb.roof.poly([P(0, s * (hw + 0.4), Ha), P(a1, s * (hw + 0.4), Ha), P(a1, s * hwn, Ha + (hw - hwn) * 0.45), P(0, s * hwn, Ha + (hw - hwn) * 0.45)], norm(add(mul(Sd, s * 0.45), UP)), [[0, 0], [a1, 0], [a1, hw - hwn], [0, hw - hwn]], rec0, 0);
      for (let k = 0; k <= nb; k++) blk(LV, P(k * a1 / nb, s * (hw + 0.3)), 0.5, Ha / 2 - 0.3, 0.35, ST);
      wallF(P(aC, s * hw), mul(Sd, s), wn, Hn, RA(1, wn, Hn * 0.45, 1.4, Hn * 0.3));
      wallF(P((aC + hwn + aE) / 2, s * hwn), mul(Sd, s), aE - aC - hwn, Hn, RA(2, aE - aC - hwn, Hn * 0.4, 1.0, Hn * 0.35));
    }
    blk([near, mid], P(a1 / 2, 0), a1 / 2 - 0.8, Ha / 2, hw - 0.8); blk([near, mid], P(a1 / 2, 0, Ha), a1 / 2 - 0.8, (Hn - Ha) / 2, hwn - 0.8);
    blk([near, mid], P(aC, 0), hwn - 0.8, Hn / 2, hw - 0.8); blk([near, mid], P((aC + aE) / 2, 0), (aE - aC) / 2, Hn / 2, hwn - 0.8);
    // the west front: a deep portal (archivolts as stacked frames), a blind arcade, a round window, the gable
    wallF(P(0, 0), mul(D, -1), W, Ha + 1.4, [{ u: hw, v: 0, w: Math.min(3.6, wn * 0.36), h: Ha * 0.62, shape: 'round', depth: 1.6, pane: false, back: false, frame: 0.9, frameKind: DS }, ...Array.from({ length: 6 }, (_, k) => ({ u: (k < 3 ? (k + 0.5) : (k + 3.5)) * W / 10, v: Ha * 0.45, w: W / 10 * 0.6, h: Ha * 0.45, shape: 'round', depth: 0.35, pane: false, frame: 0.12, frameKind: DS, seed: 40 + k }))], ST);
    for (const gb of [near, mid]) gb.wood.poly([P(1.6, -Math.min(1.8, wn * 0.18)), P(1.6, Math.min(1.8, wn * 0.18)), P(1.6, Math.min(1.8, wn * 0.18), Ha * 0.42), P(1.6, -Math.min(1.8, wn * 0.18), Ha * 0.42)], mul(D, -1), [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, woodPack(W_.panel, 3.6, Ha * 0.42));
    wallF(P(0, 0, Ha + 1.4), mul(D, -1), wn, Hn - Ha - 1.4, [{ u: hwn, v: (Hn - Ha - 1.4) * 0.25, w: wn * 0.3, h: wn * 0.3, shape: 'oculus', depth: 1.0, glass: G_.stained, frame: 0.3, frameKind: DS }], ST);
    if (RU < 0.3) { gable(P(0, 0, Hn), D, aE, hwn + 0.4, Hn, 0.6, [true, false]); gable(P(aC, -hw, Hn), Sd, W, hwn + 0.4, Hn, 0.6, [true, true]); }
    // apse and crossing tower
    const thD = Math.atan2(D[2], D[0]), apc = P(aE, 0);
    cut(drumS(apc, hwn, thD - Math.PI / 2), { u0: 0, u1: Math.PI * hwn, v0: 0, v1: Hn * 0.8, du: 1.5, dv: 2, holes: RA(3, Math.PI * hwn, Hn * 0.35, 1.0, Hn * 0.3), kind: 0, ref: p => sub(p, [apc[0], p[1], apc[2]]) });
    for (const gb of LV) { const m = gb === near ? 16 : 8, rings = [[hwn + 0.4, Hn * 0.8 - 0.2], [0.05, Hn * 0.8 + hwn * 0.7]].map(([r, y]) => Array.from({ length: m + 1 }, (_, j) => { const a = thD - Math.PI / 2 + Math.PI * j / m; return add(apc, [Math.cos(a) * r, y, Math.sin(a) * r]); })); if (RU < 0.3) loft(gb.roof, rings, rec0, 0, { open: true, orient: (i, j, p) => sub(p, add(apc, [0, Hn * 0.5, 0])) }); }
    const ts = hwn + 0.6, tH = kv(K, 'towerHeight', Hn * 0.75), tb = Hn + (hwn + 0.4) * 0.6 - 1;
    for (const o2 of [D, mul(D, -1), Sd, mul(Sd, -1)]) wallF(add(P(aC, 0, tb), mul(o2, ts)), o2, 2 * ts, tH, RA(2, 2 * ts, tH * 0.45, 0.9, tH * 0.32, { pane: false, screen: W_.louvre }), 0);
    blk([near, mid], P(aC, 0, tb), ts - 0.8, tH / 2, ts - 0.8);
    if (RU < 0.3) pyramid(P(aC, 0, tb + tH), ts + 0.4, ts * 1.6);
    if (twin) for (const s of [-1, 1]) { const tc = P(hw - hwn, s * (hw - (hw - hwn) / 2)), th = Hn * 1.35, tw = (hw - hwn) / 2; for (const o2 of [D, mul(D, -1), Sd, mul(Sd, -1)]) wallF(add(add(tc, [0, Ha + 1.4, 0]), mul(o2, tw)), o2, 2 * tw, th - Ha - 1.4, RA(1, 2 * tw, (th - Ha) * 0.6, 0.8, (th - Ha) * 0.25, { pane: false, screen: W_.louvre }), 0); blk(LV, tc, tw - 0.05, (Ha + 1.4) / 2, tw - 0.05, 0); if (RU < 0.3) pyramid(add(tc, [0, th, 0]), tw + 0.3, tw * 3.2); }
    return;
  }
  if (v.recipe === 'cloister') {
    // a square garth, an arcaded walk on paired columns all round, lean-to roofs, two-storey ranges outside the walk
    const g = Math.min(hl, hw) * kv(K, 'garth', 0.5), wk = 3.6, Hw = 4.2, Hr = kv(K, 'rangeHeight', 9);
    for (const gb of LV) gb.paving.poly([P(hl - g, -g), P(hl + g, -g), P(hl + g, g), P(hl - g, g)].map(p => add(p, [0, 0.02, 0])), UP, [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, 6);
    const c = P(hl, 0);
    for (const [o2, s2] of [[D, Sd], [mul(D, -1), Sd], [Sd, D], [mul(Sd, -1), D]]) {
      const n = Math.max(3, Math.round(2 * g / 2.2)), fc = add(c, mul(o2, -g));
      wallF(fc, mul(o2, 1), 2 * g, Hw, Array.from({ length: n }, (_, k) => ({ u: (k + 0.5) * 2 * g / n, v: 0.6, w: 2 * g / n * 0.7, h: Hw - 1.4, shape: 'round', depth: 0.6, pane: false, back: false, frame: 0.1, frameKind: DS })), ST);
      const lo = add(fc, [0, Hw, 0]); for (const gb of LV) gb.roof.poly([add(lo, mul(s2, -g - wk)), add(lo, mul(s2, g + wk)), add(add(lo, mul(s2, g + wk)), add(mul(o2, -wk), [0, 1.6, 0])), add(add(lo, mul(s2, -g - wk)), add(mul(o2, -wk), [0, 1.6, 0]))], norm(add(o2, [0, 2.2, 0])), [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, 0);
      const rc = add(c, mul(o2, -(g + wk + 4))), rl = g + wk + 8.5;
      for (const gb of LV) box(gb.masonry, add(rc, [0, Hr / 2, 0]), mul(s2, rl), [0, Hr / 2, 0], mul(o2, 4), 0);
      for (const sd of [-1, 1]) { const ww = add(rc, mul(o2, sd * 4.01)), nw = Math.round(2 * rl / 3.2); for (let k = 0; k < nw; k++) for (const yy of [2.2, Hr * 0.62]) { const q = add(add(ww, mul(s2, -rl + (k + 0.5) * 2 * rl / nw)), [0, yy, 0]); for (const gb of [near, mid]) gb.glass.poly([add(q, mul(s2, -0.4)), add(q, mul(s2, 0.4)), add(add(q, mul(s2, 0.4)), [0, 1.3, 0]), add(add(q, mul(s2, -0.4)), [0, 1.3, 0])], mul(o2, sd), [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, glassPack(hh(k, 7, 1), 0.8, 1.3, G_.plain)); } }
      gable(add(rc, add(mul(s2, -rl), [0, Hr, 0])), s2, 2 * rl, 4.2, Hr, 0.8, [false, false]);
    }
    for (const gb of [near, mid]) { const fq = add(c, [0, 0, 0]); lathe(gb.masonry, fq, [[1.2, 0], [1.2, 0.8], [0.2, 0.9], [0.3, 1.6], [0.9, 1.7], [0.05, 1.8]], 12, rec0, DS); }
    return;
  }
  if (v.recipe === 'motte') {
    // a conical earth mound with a ditch round it, a palisade and a timber keep on top; a bailey palisade with a hall
    const R = Math.min(hl, hw) * 0.42, Hm = kv(K, 'moundHeight', R * 0.55), mc = P(hl * 0.55, 0), raw = woodPack(W_.raw, 0.4, 4);
    for (const gb of LV) lathe(gb.paving, mc, [[R + 3, -0.4], [R, 0.3], [R * 0.32, Hm], [0.05, Hm + 0.05]], gb === near ? 40 : 16, rec0, 7);
    const pal = (c, r, h, y, gate = null) => { const n = Math.round(2 * Math.PI * r / 0.32); for (let k = 0; k < n; k++) { const a = k * 2 * Math.PI / n; if (gate != null && Math.abs(((a - gate + Math.PI * 3) % (2 * Math.PI)) - Math.PI) < 1.6 / r) continue; const q = add(c, [Math.cos(a) * r, y, Math.sin(a) * r]); near.wood.cyl(add(q, [0, -0.4, 0]), add(q, [0, h, 0]), 0.15, 5, rec0, raw, { caps: true }); }
      for (const gb of [mid, far]) lathe(gb.wood, add(c, [0, y - 0.4, 0]), [[r, 0], [r, h + 0.4]], 24, rec0, raw); };
    pal(mc, R * 0.32, 2.6, Hm);
    const kc = add(mc, [0, Hm, 0]), ks = R * 0.16, kH = kv(K, 'keepHeight', 9);
    for (const gb of LV) box(gb.wood, add(kc, [0, kH / 2, 0]), mul(A3, ks), [0, kH / 2, 0], mul(W3, ks), woodPack(W_.plank, ks * 2, kH));
    for (const gb of LV) box(gb.wood, add(kc, [0, kH + 0.6, 0]), mul(A3, ks + 0.6), [0, 0.6, 0], mul(W3, ks + 0.6), woodPack(W_.plank, ks * 2, 1.2));
    pyramid(add(kc, [0, kH + 1.2, 0]), ks + 0.8, ks * 1.4);
    // the bailey: a palisade round the rest of the footprint, a timber hall and a gate
    const bc = P(hl * 1.35, 0), br = Math.min(hl * 0.62, hw * 0.92); pal(bc, br, 3, 0, Math.atan2(-D[2], -D[0]));
    for (const gb of LV) box(gb.wood, add(bc, [0, 2.2, 0]), mul(D, 6), [0, 2.2, 0], mul(Sd, 3.5), woodPack(W_.plank, 12, 4.4));
    gable(add(add(bc, mul(D, -6)), [0, 4.4, 0]), D, 12, 3.5, 4.4, 1.1);
    for (const gb of [near, mid]) { const b0 = add(mc, add(mul(D, R * 0.9), [0, 0.3, 0])), b1 = add(mc, add(mul(D, R * 0.25), [0, Hm, 0])); for (const s of [-1, 1]) gb.wood.beam(add(b0, mul(Sd, s * 0.8)), add(b1, mul(Sd, s * 0.8)), 0.15, 0.2, rec0, raw); for (let t = 0; t <= 20; t++) { const p = add(b0, mul(sub(b1, b0), t / 20)); gb.wood.beam(add(p, mul(Sd, -0.9)), add(p, mul(Sd, 0.9)), 0.12, 0.06, rec0, woodPack(W_.plank, 1.8, 0.3), uvAuto, UP); } }
    return;
  }
  if (v.recipe === 'towerhouse') {
    // a slender stone tower: a door well above the ground, small windows, rows of putlog holes, a crenellated top
    const s = Math.min(hl, hw) * 0.95, H = kv(K, 'towerHeight', 30 + hh(2, 1, 1) * 25), nF = Math.round(H / 4.5);
    for (const [o2, k] of [[D, 0], [mul(D, -1), 1], [Sd, 2], [mul(Sd, -1), 3]]) {
      const holes = []; for (let f = 1; f < nF; f++) { if (hh(f, k, 3) < 0.45) continue; holes.push({ u: s * (0.6 + 0.8 * hh(f, k, 4)), v: f * 4.5 + 1.2, w: 0.6, h: 1.1, shape: f % 3 ? 'rect' : 'round', depth: 0.8, glass: G_.plain, frame: 0.1, frameKind: DS, seed: f * 7 + k }); }
      for (let f = 1; f < nF; f += 2) for (const t of [0.25, 0.75]) holes.push({ u: 2 * s * t, v: f * 4.5 + 3.3, w: 0.2, h: 0.2, shape: 'rect', depth: 0.3, pane: false, seed: 90 + f });
      if (k === 1) holes.push({ u: s, v: 4.0, w: 1.0, h: 2.0, shape: 'round', depth: 0.8, pane: false, frame: 0.15, frameKind: DS });
      wallF(add(C, mul(o2, s)), o2, 2 * s, H, holes, 0);
    }
    blk([near, mid], C, s - 0.8, H / 2, s - 0.8);
    for (const gb of LV) box(gb.masonry, add(C, [0, H + 0.15, 0]), mul(A3, s + 0.2), [0, 0.15, 0], mul(W3, s + 0.2), 0);
    if (near && kb(K, 'crenels', true)) for (const [o2, s2] of [[D, Sd], [mul(D, -1), Sd], [Sd, D], [mul(Sd, -1), D]]) { const n = Math.round(2 * s / 1.6); for (let k = 0; k < n; k++) box(near.masonry, add(C, add(add(mul(o2, s - 0.2), mul(s2, -s + (k + 0.5) * 2 * s / n)), [0, H + 0.8, 0])), mul(o2, 0.25), [0, 0.5, 0], mul(s2, 0.42)); }
    return;
  }
  if (v.recipe === 'watermill') {
    // a stone mill house with a slate roof beside a stone-lined race, the wheel on its axle hung over the water
    const Hm = kv(K, 'millHeight', 7.5), mw = hw * 0.62, side = mul(Sd, fs), raceW = Math.max(2.4, hw * 0.55);
    const mc = add(C, mul(side, -(hw - mw))), Rw = kv(K, 'wheel', 3.2);
    for (const [o2, l2, off] of [[D, 2 * mw, hl], [mul(D, -1), 2 * mw, hl], [side, 2 * hl, mw], [mul(side, -1), 2 * hl, mw]]) wallF(add(mc, mul(o2, off)), o2, l2, Hm, RA(Math.max(1, Math.round(l2 / 4)), l2, Hm * 0.5, 0.9, 1.2, { shape: 'rect', depth: 0.6 }), 0);
    blk([near, mid], mc, hl - 0.7, Hm / 2, mw - 0.7);
    gable(add(add(mc, mul(D, -hl)), [0, Hm, 0]), D, 2 * hl, mw, Hm, 0.75);
    // the race: two stone walls and water between them
    const rc = add(C, mul(side, hw - raceW / 2));
    for (const s of [-1, 1]) for (const gb of LV) box(gb.masonry, add(rc, add(mul(side, s * raceW / 2), [0, -0.6, 0])), mul(D, hl + 2), [0, 1.2, 0], mul(side, 0.3), ST);
    for (const gb of LV) gb.paving.poly([add(rc, add(mul(D, -hl - 2), mul(side, -raceW / 2 + 0.3))), add(rc, add(mul(D, hl + 2), mul(side, -raceW / 2 + 0.3))), add(rc, add(mul(D, hl + 2), mul(side, raceW / 2 - 0.3))), add(rc, add(mul(D, -hl - 2), mul(side, raceW / 2 - 0.3)))].map(p => add(p, [0, -1.2, 0])), UP, [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, 9);
    // the wheel: two rims, spokes, paddles between the rims, the axle into the wall
    const wc = add(add(mc, mul(side, mw + raceW / 2)), [0, Rw - 1.6, 0]), ax = side, wd = Math.min(raceW - 0.8, 1.6), raw = woodPack(W_.raw, 0.3, 2);
    for (const gb of [near, mid]) { const m = gb === near ? 24 : 12; for (const s of [-1, 1]) { const rimC = add(wc, mul(ax, s * wd / 2)); for (let k = 0; k < m; k++) { const a0 = k * 2 * Math.PI / m, a1 = (k + 1) * 2 * Math.PI / m, P2 = a => add(rimC, add(mul(D, Math.cos(a) * Rw), [0, Math.sin(a) * Rw, 0])); gb.wood.beam(P2(a0), P2(a1), 0.1, 0.18, rec0, raw, uvAuto, ax); if (k % 3 === 0) gb.wood.beam(rimC, P2(a0), 0.07, 0.07, rec0, raw, uvAuto, ax); }
        }
        for (let k = 0; k < m; k++) { const a = k * 2 * Math.PI / m, p = add(wc, add(mul(D, Math.cos(a) * Rw), [0, Math.sin(a) * Rw, 0])), r = norm(sub(p, wc)); gb.wood.beam(add(p, mul(ax, -wd / 2)), add(p, mul(ax, wd / 2)), 0.04, 0.35, rec0, woodPack(W_.plank, wd, 0.7), uvAuto, r); }
        gb.wood.cyl(add(wc, mul(ax, -wd / 2 - raceW / 2 - 0.4)), add(wc, mul(ax, wd / 2 + 0.2)), 0.2, 8, rec0, raw, { caps: true }); }
    return;
  }
  if (v.recipe === 'housebridge') {
    // a stone bridge of round arches carrying a lane, rows of narrow jettied houses along both edges
    const n = Math.round(kv(K, 'arches', 3)), Hd = kv(K, 'deckHeight', 6), span = L / n, lane = 3.2, hw2 = Math.min(hw, 9);
    for (const s of [-1, 1]) { const holes = Array.from({ length: n }, (_, k) => ({ u: (k + 0.5) * span, v: 0, w: span * 0.7, h: Math.min(Hd - 0.8, span * 0.35 + 1.5), shape: 'round', depth: 2 * hw2, pane: false, back: false, frame: 0.3, frameKind: DS })); wallF(add(add(C, mul(Sd, s * hw2)), [0, -2, 0]), mul(Sd, s), L, Hd + 2, s > 0 ? holes : holes.map(o => ({ ...o, depth: 0.02 })), ST); }
    for (let k = 0; k <= n; k++) { const a = -hl + k * span; for (const gb of LV) box(gb.masonry, add(C, add(mul(A3, a), [0, (Hd - 2) / 2 - 1, 0])), mul(A3, span * 0.15), [0, (Hd - 2) / 2 + 1, 0], mul(W3, hw2 - 0.05), ST); }
    for (const gb of LV) gb.paving.poly([add(C, add(mul(A3, -hl), mul(Sd, -lane))), add(C, add(mul(A3, hl), mul(Sd, -lane))), add(C, add(mul(A3, hl), mul(Sd, lane))), add(C, add(mul(A3, -hl), mul(Sd, lane)))].map(p => add(p, [0, Hd, 0])), UP, [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, 1);
    // houses: narrow plots along each edge, two storeys, the upper one jettied out over the river
    for (const s of [-1, 1]) { let a = -hl + 0.2; while (a < hl - 3) { const w = 4 + hh(Math.round(a * 3), s, 5) * 2.5, d = hw2 - lane, c = add(C, add(mul(A3, a + w / 2), mul(Sd, s * (lane + d / 2)))), H1 = 3.2, H2 = 3.0, jt = 0.6, o2 = mul(Sd, s);
        for (const gb of LV) { box(gb.masonry, add(c, [0, Hd + H1 / 2, 0]), mul(A3, w / 2 - 0.05), [0, H1 / 2, 0], mul(Sd, d / 2), 0); box(gb.wood, add(add(c, mul(o2, jt / 2)), [0, Hd + H1 + H2 / 2, 0]), mul(A3, w / 2 - 0.05), [0, H2 / 2, 0], mul(Sd, d / 2 + jt / 2), woodPack(W_.panel, w, H2)); }
        for (const gb of [near, mid]) { const q = add(add(c, mul(o2, -d / 2 - 0.02)), [0, Hd, 0]); gb.wood.poly([add(q, mul(A3, -0.5)), add(q, mul(A3, 0.5)), add(add(q, mul(A3, 0.5)), [0, 2.2, 0]), add(add(q, mul(A3, -0.5)), [0, 2.2, 0])], mul(o2, -1), [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, woodPack(W_.panel, 1, 2.2)); for (const sd of [-1, 1]) { const g2 = add(add(c, mul(o2, sd * (d / 2 + (sd > 0 ? jt : 0) + 0.02))), [0, Hd + H1 + 0.9, 0]); gb.glass.poly([add(g2, mul(A3, -0.6)), add(g2, mul(A3, 0.6)), add(add(g2, mul(A3, 0.6)), [0, 1.1, 0]), add(add(g2, mul(A3, -0.6)), [0, 1.1, 0])], mul(o2, sd), [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, glassPack(hh(Math.round(a * 3), sd, 2), 1.2, 1.1, G_.glass)); } }
        gable(add(add(c, mul(A3, -w / 2)), add(mul(o2, jt / 2), [0, Hd + H1 + H2, 0])), A3, w, d / 2 + jt / 2 + 0.2, Hd + H1 + H2, 0.9, [true, true], LV, 0.3);
        a += w + 0.05; } }
    return;
  }
}
