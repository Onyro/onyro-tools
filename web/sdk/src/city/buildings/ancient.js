// ancient.js: Greek, Roman and Egyptian monuments. Column orders (Doric, Ionic, Corinthian, Tuscan, papyrus, lotus
// bud) are lathed and lofted shafts with entasis and fluting; entablatures, pediments and tiled roofs are boxes and
// planes; arches are outlines with semicircular cuts, triangulated. Proportions follow Vitruvius loosely (Doric shaft
// ~5.5 diameters, Ionic ~9, Corinthian ~10; temple width sets the intercolumniation). Every recipe has a ruin
// variant through the building's ruin knob: roofs and entablatures go first, columns break or fall, walls drop.
// Methods only; everything is numbers and hashes, no models, no textures.
import { woodPack, W_, M_, G_, glassPack } from './building.js';
import { loft, ring, lathe, MK, M2 } from './scifi.js';
import { shellCut, drumS, revS, domeProfile, domeRibs } from './curved.js';
import { kv, kb } from './recipe-knobs.js';

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp = (a, b, t) => add(a, mul(sub(b, a), t));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const UP = [0, 1, 0], DS = 12, ST = 13; /* DS dressed stone, ST ashlar in the same stone                                            // DS: dressed-stone masonry kind */
const uvAuto = (p, n) => Math.abs(n[1]) > 0.7 ? [p[0], p[2] + 4096] : [p[0] * -n[2] + p[2] * n[0], p[1]]; /* tops: v kept positive (the masonry shader reads v as height) */
export const ANCIENT_RECIPES = ['gktemple', 'rmtemple', 'tholos', 'stoa', 'theatre', 'arch', 'aqueduct', 'amphi', 'rotunda', 'egtemple', 'obelisk', 'pyramid', 'domechurch', 'capitol'];
export const ORDERS = { doric: { d: 0.42, h: 5.6 }, tuscan: { d: 0.36, h: 7 }, ionic: { d: 0.33, h: 9 }, corinthian: { d: 0.31, h: 10 }, papyrus: { d: 0.5, h: 5.2 }, bud: { d: 0.45, h: 5 } };

export function ancientRecipe(v, x) {
  const { out, rec0, hh, K, P0, THREE, pack, frontN } = x, near = out[0], mid = out[1], far = out[2];
  const ruin = K.ruin || 0, y0 = v.y0;
  const fs = Math.sign(P0.aw[0] * frontN[0] + P0.aw[1] * frontN[1]) || 1, fa = Math.sign(P0.ax[0] * frontN[0] + P0.ax[1] * frontN[1]) || 1;
  // local frame: L along the long axis, W across; F = the axis the temple fronts along (the street side)
  const A3 = [P0.ax[0], 0, P0.ax[1]], W3 = [P0.aw[0], 0, P0.aw[1]], C = [P0.c[0], y0, P0.c[1]];
  const at = (a, w, y = 0) => add(C, add(add(mul(A3, a), mul(W3, w)), [0, y, 0]));
  const order0 = pack.ancient?.order || 'doric', ordK = K.order != null ? ['doric', 'ionic', 'corinthian', 'tuscan'][Math.round(kv(K, 'order', 0))] : null;
  const box = (gb, c, ex, ey, ez, kind = DS) => gb.box(c, ex, ey, ez, rec0, kind, uvAuto, null);
  const hbox = (gb, c, sa, sy, sw, kind = DS) => box(gb, c, mul(A3, sa), [0, sy, 0], mul(W3, sw), kind);
  const broken = k => ruin > 0.3 && hh(k, 91, 3) < (ruin - 0.3) * 1.4;
  const fallen = k => ruin > 0.3 && hh(k, 92, 5) < (ruin - 0.3) * 0.9;

  // ---- a column: base, shaft (entasis, fluting), capital by order. p = foot centre; face = the way it looks -----------
  const column = (p, h, r, order, face = W3, sets = [near, mid], k = 0, simple = false) => {
    if (fallen(k)) { /* a fallen column: drums on the ground */
      const dir = norm([Math.cos(hh(k, 93, 1) * 6.28), 0, Math.sin(hh(k, 93, 1) * 6.28)]);
      for (let i = 0; i < 3; i++) { const q = add(p, add(mul(dir, r * 2.2 + i * h * 0.24), [0, r, 0])); near.masonry.cyl(add(q, mul(dir, -h * 0.11)), add(q, mul(dir, h * 0.11)), r, 12, rec0, DS, { caps: true }); }
      return;
    }
    const brk = broken(k) ? 0.25 + hh(k, 94, 2) * 0.55 : 1, egypt = order === 'papyrus' || order === 'bud';
    const capH = order === 'doric' || order === 'tuscan' ? r * 0.65 : order === 'ionic' ? r * 0.7 : order === 'corinthian' ? r * 1.35 : r * 1.6;
    const baseH = order === 'doric' ? 0 : egypt ? r * 0.25 : r * 0.55, sh = (h - capH - baseH) * brk;
    const X = norm(face), Y = norm(cross(UP, X));
    for (const gb of sets) {
      if (gb === far) { if (brk === 1) box(gb.masonry, add(p, [0, h / 2, 0]), mul(X, r * 0.92), [0, h / 2, 0], mul(Y, r * 0.92)); continue; } /* far: a square prism keeps the colonnade's rhythm */
      const hi = gb === near && !simple, m = hi ? (egypt ? 48 : order === 'tuscan' ? 20 : 64) : gb === near ? 12 : 10, sb = add(p, [0, baseH, 0]);
      if (baseH > 0) {
        if (egypt) lathe(gb.masonry, p, [[r * 1.45, 0], [r * 1.45, baseH * 0.8], [r * 1.2, baseH]], hi ? 24 : 8, rec0, DS);
        else { lathe(gb.masonry, p, [[r * 1.42, 0], [r * 1.42, baseH * 0.25], [r * 1.3, baseH * 0.4], [r * 1.12, baseH * 0.55], [r * 1.25, baseH * 0.75], [r * 1.02, baseH]], hi ? 24 : 8, rec0, DS); if (order !== 'ionic') box(gb.masonry, add(p, [0, -0.05, 0]), mul(X, r * 1.45), [0, 0.06, 0], mul(Y, r * 1.45)); }
      }
      // shaft: entasis (a slight swell, narrowing to ~0.8 r at the top); flutes or papyrus lobes
      const nfl = order === 'doric' ? 20 : 24, fl = !hi || order === 'tuscan' ? null : egypt ? (a => 1 + 0.07 * Math.abs(Math.sin(4 * a))) : (a => 1 - 0.035 * (0.5 + 0.5 * Math.cos(nfl * a)));
      const rr = t => r * (egypt ? (t < 0.12 ? 0.82 + 1.5 * t : 1 - 0.12 * t) : 1 - 0.18 * t + 0.05 * Math.sin(Math.PI * t));
      const n = hi ? 7 : 2, rings = [];
      for (let i = 0; i <= n; i++) { const t = i / n * brk; rings.push(ring(add(sb, [0, sh * i / n, 0]), X, Y, rr(t), rr(t), m, 2, 0, fl)); }
      loft(gb.masonry, rings, rec0, DS);
      const tp = add(sb, [0, sh, 0]), rt = rr(brk);
      if (brk < 1) { if (hi) gb.masonry.poly(rings.at(-1), UP, rings.at(-1).map(q => [q[0], q[2]]), rec0, DS); continue; }
      if (order === 'doric' || order === 'tuscan') {
        lathe(gb.masonry, tp, [[rt * 1.0, 0], [rt * 1.12, capH * 0.2], [rt * 1.32, capH * 0.55]], hi ? 24 : 8, rec0, DS);
        box(gb.masonry, add(tp, [0, capH * 0.78, 0]), mul(X, rt * 1.38), [0, capH * 0.22, 0], mul(Y, rt * 1.38));
      } else if (order === 'ionic') {
        lathe(gb.masonry, tp, [[rt, 0], [rt * 1.12, capH * 0.35]], hi ? 24 : 8, rec0, DS);
        box(gb.masonry, add(tp, [0, capH * 0.55, 0]), mul(X, rt * 1.05), [0, capH * 0.2, 0], mul(Y, rt * 1.5));
        for (const s of [-1, 1]) gb.masonry.cyl(add(add(tp, mul(Y, s * rt * 1.25)), add(mul(X, -rt * 0.75), [0, capH * 0.42, 0])), add(add(tp, mul(Y, s * rt * 1.25)), add(mul(X, rt * 0.75), [0, capH * 0.42, 0])), rt * 0.32, hi ? 14 : 6, rec0, DS, { caps: true });
        box(gb.masonry, add(tp, [0, capH * 0.88, 0]), mul(X, rt * 1.2), [0, capH * 0.12, 0], mul(Y, rt * 1.6));
      } else if (order === 'corinthian') {
        lathe(gb.masonry, tp, [[rt, 0], [rt * 1.02, capH * 0.45], [rt * 1.22, capH * 0.82], [rt * 1.32, capH * 0.88]], hi ? 24 : 8, rec0, DS);
        if (hi) for (const [yy, rr2, off] of [[0.22, 0.3, 0], [0.5, 0.26, 0.39], [0.72, 0.22, 0]]) for (let j = 0; j < 8; j++) { const a = j * Math.PI / 4 + off, q = add(tp, [Math.cos(a) * rt * (1.0 + yy * 0.25), capH * yy, Math.sin(a) * rt * (1.0 + yy * 0.25)]); gb.masonry.dome(q, rt * rr2, rt * rr2 * 1.5, rec0, DS, 6, 2); }
        box(gb.masonry, add(tp, [0, capH * 0.94, 0]), mul(X, rt * 1.45), [0, capH * 0.06, 0], mul(Y, rt * 1.45));
      } else if (order === 'papyrus') {
        lathe(gb.masonry, tp, [[rt, 0], [rt * 1.05, capH * 0.15], [rt * 1.55, capH * 0.6], [rt * 1.85, capH * 0.85], [rt * 1.8, capH * 0.9], [0.01, capH * 0.92]], hi ? 32 : 10, rec0, DS);
        box(gb.masonry, add(tp, [0, capH * 0.96, 0]), mul(X, rt * 0.95), [0, capH * 0.06, 0], mul(Y, rt * 0.95));
        if (hi) for (let j = 0; j < 4; j++) gb.masonry.cyl(add(tp, [0, -0.3 - j * 0.22, 0]), add(tp, [0, -0.2 - j * 0.22, 0]), rt * 1.03, 24, rec0, 2, {});
      } else { /* closed lotus or papyrus bud */
        lathe(gb.masonry, tp, [[rt, 0], [rt * 1.22, capH * 0.35], [rt * 1.12, capH * 0.65], [rt * 0.7, capH * 0.86], [0.01, capH * 0.9]], hi ? 24 : 8, rec0, DS);
        box(gb.masonry, add(tp, [0, capH * 0.95, 0]), mul(X, rt * 0.8), [0, capH * 0.07, 0], mul(Y, rt * 0.8));
      }
    }
  };
  // ---- an entablature round a rectangle (local a0..a1 × w0..w1) at height y; triglyphs for Doric ----------------------
  const entablature = (a0, a1, w0, w1, y, h, order, sets = [near, mid], skip = () => false) => {
    const ac = (a0 + a1) / 2, wc = (w0 + w1) / 2, ha = (a1 - a0) / 2, hw = (w1 - w0) / 2, arch = h * 0.42, fr = h * 0.33, co = h - arch - fr;
    for (const gb of sets) {
      if (skip(0)) continue;
      hbox(gb.masonry, at(ac, wc, y + arch / 2), ha, arch / 2, hw, PNT ?? DS);
      hbox(gb.masonry, at(ac, wc, y + arch + fr / 2), ha - 0.02, fr / 2, hw - 0.02, PNT ?? DS);
      hbox(gb.masonry, at(ac, wc, y + arch + fr + co / 2), ha + co * 0.9, co / 2, hw + co * 0.9);
    }
    if (order === 'doric' && !skip(0)) { /* triglyphs: grooved blocks, two per bay */
      const st = arch * 1.05;
      for (const [wl, sgn] of [[w0, -1], [w1, 1]]) for (let a = a0 + st * 0.35; a < a1 - st * 0.2; a += st) hbox(near.masonry, at(a, wl + sgn * 0.04, y + arch + fr / 2), st * 0.22, fr / 2, 0.06, 2);
      for (const [al, sgn] of [[a0, -1], [a1, 1]]) for (let w = w0 + st * 0.35; w < w1 - st * 0.2; w += st) hbox(near.masonry, at(al + sgn * 0.04, w, y + arch + fr / 2), 0.06, fr / 2, st * 0.22, 2);
    }
    return y + h;
  };
  // ---- a gable roof with pediments at both short ends (ridge along local a), tiles from the roof material --------------
  const gableRoof = (a0, a1, w0, w1, y, pitch = 0.24, ov = 0.4, sets = [near, mid, far], ped = true) => {
    const wc = (w0 + w1) / 2, hw = (w1 - w0) / 2, rise = hw * pitch;
    for (const gb of sets) {
      for (const s of [-1, 1]) {
        const e0 = at(a0 - ov, wc + s * (hw + ov), y - ov * pitch), e1 = at(a1 + ov, wc + s * (hw + ov), y - ov * pitch), r0 = at(a0 - ov, wc, y + rise), r1 = at(a1 + ov, wc, y + rise);
        const nn = norm(add(mul(W3, s * pitch), [0, 1, 0])), slope = Math.hypot(hw + ov, rise + ov * pitch);
        gb.roof.poly([e0, e1, r1, r0], nn, [[a0 - ov, 0], [a1 + ov, 0], [a1 + ov, slope], [a0 - ov, slope]], rec0, 0);
      }
      if (!ped) continue;
      for (const [al, sgn] of [[a0, -1], [a1, 1]]) {
        const tri = [at(al + sgn * 0.02, w0, y), at(al + sgn * 0.02, w1, y), at(al + sgn * 0.02, wc, y + rise)];
        gb.masonry.poly(tri, mul(A3, sgn), tri.map(p => [dot(p, W3), p[1]]), rec0, PNT ?? DS);
        if (gb !== far) for (const s of [-1, 1]) gb.masonry.beam(at(al + sgn * 0.15, wc + s * (hw + 0.3), y - 0.05), at(al + sgn * 0.15, wc, y + rise + 0.25), 0.3, 0.22, rec0, DS, undefined, A3);
      }
    }
    for (const [al] of [[a0], [a1]]) { hbox(near.masonry, at(al, wc, y + rise + 0.6), 0.3, 0.55, 0.45); for (const s of [-1, 1]) hbox(near.masonry, at(al, wc + s * hw, y + 0.4), 0.3, 0.4, 0.35); }
    // ceiling under the roof
    for (const gb of [near, mid]) gb.masonry.poly([at(a0, w0, y - 0.02), at(a1, w0, y - 0.02), at(a1, w1, y - 0.02), at(a0, w1, y - 0.02)], [0, -1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, DS);
  };
  const steps = (a0, a1, w0, w1, n, rise, tread, sets = [near, mid, far]) => {
    for (let k = 0; k < n; k++) { const e = (n - 1 - k) * tread; for (const gb of sets) hbox(gb.masonry, at((a0 + a1) / 2, (w0 + w1) / 2, k * rise + rise / 2), (a1 - a0) / 2 + e, rise / 2, (w1 - w0) / 2 + e); }
    return n * rise;
  };
  const cellaWalls = (a0, a1, w0, w1, yb, h, doorAt, sets = [near, mid, far]) => {
    const hRuin = ruin > 0.3 ? h * (0.15 + 0.6 * (1 - ruin) * hh(1, 95, 1)) : h, th = 0.7;
    for (const gb of sets) for (const [p, q, s] of [[[a0, w0], [a1, w0], -1], [[a1, w1], [a0, w1], 1]]) hbox(gb.masonry, at((p[0] + q[0]) / 2, p[1] - s * th / 2, yb + hRuin / 2), Math.abs(q[0] - p[0]) / 2, hRuin / 2, th / 2, ST);
    for (const gb of sets) for (const [al, s] of [[a0, -1], [a1, 1]]) {
      const isDoor = (s > 0) === (doorAt > 0), dw = (w1 - w0) * 0.18;
      if (!isDoor) { hbox(gb.masonry, at(al - s * th / 2, (w0 + w1) / 2, yb + hRuin / 2), th / 2, hRuin / 2, (w1 - w0) / 2, ST); continue; }
      const dh = Math.min(hRuin, h * 0.62), wc = (w0 + w1) / 2;
      for (const sg of [-1, 1]) hbox(gb.masonry, at(al - s * th / 2, wc + sg * ((w1 - w0) / 2 + dw) / 2, yb + hRuin / 2), th / 2, hRuin / 2, ((w1 - w0) / 2 - dw) / 2, ST);
      if (hRuin > dh) hbox(gb.masonry, at(al - s * th / 2, wc, yb + dh + (hRuin - dh) / 2), th / 2, (hRuin - dh) / 2, dw, ST);
      gb.masonry.poly([at(al - s * (th + 0.02), wc - dw, yb), at(al - s * (th + 0.02), wc + dw, yb), at(al - s * (th + 0.02), wc + dw, yb + dh), at(al - s * (th + 0.02), wc - dw, yb + dh)], mul(A3, s), [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, 6);
    }
  };
  const roofed = ruin < 0.3;
  // polychromy: entablatures and pediments painted (Greek meander bands), Egyptian walls in painted registers
  const PNT = kb(K, 'painted', v.recipe === 'egtemple') ? (v.recipe === 'egtemple' ? 15.1 : 15.0) : null;
  // ---- shared by the domed buildings: a flat wall with real openings, a gable along any axis, a dome on a drum ---------
  const LV = [near, mid, far];
  const wallCut = (p0, U, len2, H, holes, kind = ST, sets = LV) => {
    const Un = norm(U), outN = norm(cross(Un, UP)), S = (u, vv) => add(add(p0, mul(Un, u)), [0, vv, 0]);
    sets.forEach(gb => shellCut(gb, THREE, S, { u0: 0, u1: len2, v0: 0, v1: H, du: 60, dv: 60, holes, rec: rec0, kind, ref: () => outN, lod: LV.indexOf(gb) }));
    return outN;
  };
  // a gable roof whose ridge runs along D from P (the eave-line centre at height y) for L2 metres; half-width hw2
  const gableAny = (P, D, L2, hw2, y, pitch, peds = [true, true], sets = LV, ov = 0.5) => {
    const Sd = norm(cross(UP, D)), rise = hw2 * pitch, Q = (a, w, yy) => add(add(add(P, mul(D, a)), mul(Sd, w)), [0, yy - P[1], 0]);
    for (const gb of sets) {
      for (const s of [-1, 1]) {
        const e0 = Q(-ov, s * (hw2 + ov), y - ov * pitch), e1 = Q(L2 + ov, s * (hw2 + ov), y - ov * pitch), r0 = Q(-ov, 0, y + rise), r1 = Q(L2 + ov, 0, y + rise), sl = Math.hypot(hw2 + ov, rise + ov * pitch);
        gb.roof.poly([e0, e1, r1, r0], norm(add(mul(Sd, s * pitch), UP)), [[-ov, 0], [L2 + ov, 0], [L2 + ov, sl], [-ov, sl]], rec0, 0);
      }
      [0, L2].forEach((a, i) => { if (!peds[i]) return; const tri = [Q(a, -hw2, y), Q(a, hw2, y), Q(a, 0, y + rise)], nn = mul(D, i ? 1 : -1); gb.masonry.poly(tri, nn, tri.map(p => [dot(p, Sd), p[1]]), rec0, DS);
        if (gb !== far) for (const s of [-1, 1]) gb.masonry.beam(add(Q(a, s * (hw2 + 0.3), y - 0.05), mul(nn, 0.15)), add(Q(a, 0, y + rise + 0.25), mul(nn, 0.15)), 0.3, 0.22, rec0, DS, undefined, D); });
    }
    return y + rise;
  };
  const cornice = (p0, p1, y, d = 0.5, h = 0.6, sets = [near, mid, far]) => { const m = mul(add(p0, p1), 0.5), U2 = mul(sub(p1, p0), 0.5), Nn = norm(cross(norm(U2), UP)); for (const gb of sets) box(gb.masonry, add([m[0], y + h / 2, m[2]], [0, 0, 0]), add(U2, mul(norm(U2), d)), [0, h / 2, 0], mul(Nn, d), DS); };
  // a drum with arched windows and paired pilasters, a ribbed dome with lucarnes, a lantern, a ball and cross
  const domeOnDrum = (c, Rd, opt = {}) => {
    const nW = opt.windows ?? Math.max(8, Math.round(Rd * 1.6 / 2) * 2), Dh = opt.drumH ?? Rd * 0.8, cu = 2 * Math.PI * Rd, bay = cu / nW, ph0 = opt.ph ?? 0;
    const drum = drumS(c, Rd, ph0), wh = Dh * 0.55, ww = Math.min(bay * 0.42, wh * 0.45);
    const dh = Array.from({ length: nW }, (_, k) => ({ u: (k + 0.5) * bay, v: Dh * 0.22, w: ww, h: wh, shape: opt.arch || 'round', depth: 0.9, glass: G_.plain, frame: 0.28, frameKind: DS, seed: k + 1 }));
    LV.forEach((gb, l) => shellCut(gb, THREE, drum, { u0: 0, u1: cu, v0: 0, v1: Dh, du: 1.6, dv: 1.6, holes: dh, rec: rec0, kind: ST, ref: p => sub(p, [c[0], p[1], c[2]]), lod: l }));
    for (const gb of [near, mid]) lathe(gb.masonry, c, [[Rd - 1.1, 0], [Rd - 1.1, Dh]], gb === near ? 48 : 20, rec0, ST);
    // paired pilasters (or columns standing free on buttresses) between the windows; base and entablature rings
    for (let k = 0; k < nW; k++) for (const s of [-1, 1]) {
      const a = ph0 + (k * bay + s * bay * 0.12) / Rd, dir = [Math.cos(a), 0, Math.sin(a)], tg = [-Math.sin(a), 0, Math.cos(a)], p = add(c, mul(dir, Rd + 0.35));
      if (opt.columns) { if (s > 0) { const ac = ph0 + k * bay / Rd, dc2 = [Math.cos(ac), 0, Math.sin(ac)]; column(add(c, mul(dc2, Rd + 1.2)), Dh * 0.86, 0.38, 'corinthian', dc2, [near, mid], 300 + k, true); } }
      else for (const gb of [near, mid]) box(gb.masonry, add(p, [0, Dh * 0.43, 0]), mul(dir, 0.35), [0, Dh * 0.43, 0], mul(tg, 0.32), DS);
    }
    for (const gb of LV) {
      lathe(gb.masonry, c, [[Rd + 0.6, -0.4], [Rd + 0.6, 0.5], [Rd, 0.55]], gb === near ? 64 : 24, rec0, DS);
      lathe(gb.masonry, add(c, [0, Dh * 0.86, 0]), [[Rd, 0], [Rd + (opt.columns ? 1.9 : 0.75), 0.05], [Rd + (opt.columns ? 1.9 : 0.75), Dh * 0.14 + 0.3], [Rd + (opt.columns ? 1.9 : 0.75) + 0.35, Dh * 0.14 + 0.45], [Rd + (opt.columns ? 1.9 : 0.75) + 0.35, Dh * 0.14 + 0.75], [Rd - 0.2, Dh * 0.14 + 0.8]], gb === near ? 64 : 24, rec0, DS);
    }
    // an attic ring (capitol) between the drum and the dome
    let y = Dh + 0.8;
    if (opt.attic) { const ah = opt.attic, at2 = drumS(add(c, [0, y, 0]), Rd - 0.4, ph0 + Math.PI / nW), nA = nW, ab = 2 * Math.PI * (Rd - 0.4) / nA; const ahs = Array.from({ length: nA }, (_, k) => ({ u: (k + 0.5) * ab, v: ah * 0.25, w: ab * 0.32, h: ah * 0.45, shape: 'rect', depth: 0.5, glass: G_.plain, frame: 0.18, frameKind: DS, seed: k + 50 }));
      LV.forEach((gb, l) => shellCut(gb, THREE, at2, { u0: 0, u1: 2 * Math.PI * (Rd - 0.4), v0: 0, v1: ah, du: 1.8, dv: 1.8, holes: ahs, rec: rec0, kind: ST, ref: p => sub(p, [c[0], p[1], c[2]]), lod: l }));
      for (const gb of LV) lathe(gb.masonry, add(c, [0, y + ah, 0]), [[Rd - 0.4, 0], [Rd + 0.1, 0.2], [Rd + 0.1, 0.6], [Rd - 0.6, 0.65]], gb === near ? 64 : 24, rec0, DS);
      y += ah + 0.65; }
    // the dome shell: hemisphere or a raised (pointed-leaning) profile; ribs; lucarnes; lead or copper over it
    const Rs = opt.columns ? Rd - 0.6 : Rd, Hs = Rs * (opt.rise ?? 1.0), rl = Rs * 0.2, prof = [];
    for (let i = 0; i <= 18; i++) { const t = i / 18, th = t * Math.PI / 2; prof.push([Math.max(rl, Rs * Math.cos(th)), Hs * Math.pow(Math.sin(th), opt.rise > 1.1 ? 0.85 : 1)]); }
    const dS = revS(add(c, [0, y, 0]), prof, ph0), Ld = dS.length_, nR = opt.ribs ?? 16;
    const lucs = (opt.lucarnes ?? true) ? Array.from({ length: nR }, (_, k) => ({ u: (k + 0.5) / nR * 2 * Math.PI * Rs, v: Ld * 0.16, w: 1.1, h: 1.3, shape: 'oculus', depth: 0.35, glass: G_.plain, frame: 0.22, frameKind: DS, seed: k + 80 })) : [];
    LV.forEach((gb, l) => shellCut(gb, THREE, dS, { u0: 0, u1: 2 * Math.PI * Rs, v0: 0, v1: Ld, du: 1.4, dv: 1.4, holes: lucs, rec: rec0, kind: 0, gbKey: 'roof', ref: p => sub(p, add(c, [0, y - Rs * 0.3, 0])), lod: l, revealKind: 0 }));
    for (const gb of [near, mid]) lathe(gb.masonry, add(c, [0, y, 0]), prof.map(([r, yy]) => [Math.max(0.05, r - 0.9), yy - 0.3]), gb === near ? 48 : 20, rec0, ST);
    for (const gb of [near, mid]) domeRibs(gb.masonry, dS, Rs, nR, rec0, DS, { w: 0.55, d: 0.32, steps: gb === near ? 14 : 6, ph: 0 });
    // the lantern: a little drum of arches, its own small dome, a ball and a cross
    const yl = y + Hs, lh = rl * 2.2, lc = add(c, [0, yl, 0]), ld = drumS(lc, rl, ph0), nl = 8, lb = 2 * Math.PI * rl / nl;
    const lhs = Array.from({ length: nl }, (_, k) => ({ u: (k + 0.5) * lb, v: lh * 0.15, w: lb * 0.48, h: lh * 0.62, shape: 'round', depth: 0.3, glass: G_.plain, seed: k + 90 }));
    LV.forEach((gb, l) => shellCut(gb, THREE, ld, { u0: 0, u1: 2 * Math.PI * rl, v0: 0, v1: lh, du: 1, dv: 1, holes: lhs, rec: rec0, kind: DS, ref: p => sub(p, [lc[0], p[1], lc[2]]), lod: l }));
    for (const gb of [near, mid]) lathe(gb.masonry, lc, [[rl - 0.4, 0], [rl - 0.4, lh]], 16, rec0, DS);
    for (let k = 0; k < nl; k++) { const a = ph0 + k * lb / rl, dir = [Math.cos(a), 0, Math.sin(a)]; for (const gb of [near, mid]) box(gb.masonry, add(lc, add(mul(dir, rl + 0.15), [0, lh / 2, 0])), mul(dir, 0.2), [0, lh / 2, 0], mul([-dir[2], 0, dir[0]], 0.18), DS); }
    for (const gb of LV) { lathe(gb.masonry, add(lc, [0, lh, 0]), [[rl + 0.3, 0], [rl + 0.3, 0.35], [rl, 0.4]], 16, rec0, DS); lathe(gb.roof, add(lc, [0, lh + 0.4, 0]), domeProfile(rl, rl * 0.9, 8), 16, rec0, 0); }
    const tip = add(lc, [0, lh + 0.4 + rl * 0.9, 0]);
    for (const gb of [near, mid]) { gb.metal.dome(add(tip, [0, 0.1, 0]), 0.45, 0.45, rec0, M_.bronze, 10, 4); gb.metal.dome(add(tip, [0, 0.1, 0]), 0.45, -0.45, rec0, M_.bronze, 10, 4); gb.metal.cyl(add(tip, [0, 0.5, 0]), add(tip, [0, 2.4, 0]), 0.07, 6, rec0, M_.bronze, { caps: true }); gb.metal.beam(add(tip, [-0.6, 1.8, 0]), add(tip, [0.6, 1.8, 0]), 0.07, 0.07, rec0, M_.bronze); }
    return yl + lh + rl;
  };

  if (v.recipe === 'gktemple' || v.recipe === 'rmtemple') {
    const roman = v.recipe === 'rmtemple', order = ordK || (roman ? (order0 === 'doric' ? 'corinthian' : order0) : (hh(1, 2, 3) < 0.7 ? 'doric' : 'ionic'));
    const O = ORDERS[order], hl = P0.hl, hw = P0.hw, front = fa; /* the temple fronts along its long axis */
    let yb = 0, a0 = -hl, a1 = hl, w0 = -hw, w1 = hw;
    if (!roman) { const nS = Math.round(kv(K, 'steps', 3)), st = nS * 0.45; yb = steps(a0, a1, w0, w1, nS, 0.42, 0.45); a0 += st; a1 -= st; w0 += st; w1 -= st; }
    else {
      const Hp = kv(K, 'podium', 3 + hh(2, 2, 2) * 1.6), sd = Math.min(hl * 0.42, Hp / 0.17 * 0.3);
      const pa0 = front > 0 ? a0 : a0 + sd, pa1 = front > 0 ? a1 - sd : a1;
      for (const gb of [near, mid, far]) hbox(gb.masonry, at((pa0 + pa1) / 2, 0, Hp / 2), (pa1 - pa0) / 2, Hp / 2, hw, ST);
      for (const [yy, hy] of [[0.3, 0.3], [Hp - 0.25, 0.25]]) for (const gb of [near, mid]) hbox(gb.masonry, at((pa0 + pa1) / 2, 0, yy), (pa1 - pa0) / 2 + 0.2, hy, hw + 0.2);
      const n = Math.round(Hp / 0.18), sw = hw * 0.78; /* front stairs between cheek walls */
      for (let k = 0; k < n; k++) { const ak = front > 0 ? a1 - sd + (k + 0.5) * sd / n : a0 + sd - (k + 0.5) * sd / n; for (const gb of [near, mid]) hbox(gb.masonry, at(ak, 0, (n - k) * Hp / n / 2), sd / n / 2 + 0.01, (n - k) * Hp / n / 2, sw); }
      for (const s of [-1, 1]) for (const gb of [near, mid]) hbox(gb.masonry, at(front > 0 ? a1 - sd / 2 : a0 + sd / 2, s * (sw + (hw - sw) / 2), Hp / 2), sd / 2, Hp / 2, (hw - sw) / 2, ST);
      yb = Hp; a0 = pa0 + 0.4; a1 = pa1 - 0.4; w0 = -hw + 0.4; w1 = hw - 0.4;
    }
    const nW = (w1 - w0) > 24 ? 8 : 6, sp = (w1 - w0) / (nW - 1 + 0.6), r = sp * O.d / 2, Hc = Math.min(2 * r * O.h, 22), e = sp * 0.3;
    const nL = Math.max(3, Math.round((a1 - a0 - 2 * e) / sp) + 1), spL = (a1 - a0 - 2 * e) / (nL - 1);
    const colAt = (i, j) => at(a0 + e + i * spL, w0 + e + j * sp, yb);
    let k = 0;
    if (!roman) {
      for (let i = 0; i < nL; i++) for (const j of [0, nW - 1]) column(colAt(i, j), Hc, r, order, A3, [near, mid, far], k++);
      for (let j = 1; j < nW - 1; j++) for (const i of [0, nL - 1]) column(colAt(i, j), Hc, r, order, W3, [near, mid, far], k++);
      cellaWalls(a0 + e + spL * 1.6, a1 - e - spL * 1.6, w0 + e + sp * 0.9, w1 - e - sp * 0.9, yb, Hc, front);
      for (const s of [-1, 1]) for (const j of [1.6, nW - 2.6]) column(at(s * front > 0 ? a1 - e - spL * 1.15 : a0 + e + spL * 1.15, w0 + e + j * sp, yb), Hc, r * 0.92, order, W3, [near], k++);
    } else {
      const depth = Math.min(3, nL - 1), port = front > 0 ? i => nL - 1 - i : i => i;
      for (let d = 0; d < depth; d++) for (let j = 0; j < nW; j++) if (d === 0 || j === 0 || j === nW - 1) column(colAt(port(d), j), Hc, r, order, W3, [near, mid, far], k++);
      const ca0 = front > 0 ? a0 : a0 + e + spL * (depth - 0.5), ca1 = front > 0 ? a1 - e - spL * (depth - 0.5) : a1;
      cellaWalls(ca0, ca1, w0 + 0.2, w1 - 0.2, yb, Hc, front);
      for (let i = 0; i < nL - depth; i++) for (const j of [0, nW - 1]) column(colAt(front > 0 ? i : nL - 1 - i, j).map((q, c2) => (c2 === 1 ? q : q)), Hc, r * 0.95, order, A3, [near], k++);
    }
    const eh = Hc * (order === 'doric' ? 0.26 : 0.21), ey = yb + Hc;
    if (ruin < 0.55) entablature(a0, a1, w0, w1, ey, eh, order, [near, mid], () => ruin > 0.3 && hh(3, 3, 3) < ruin);
    if (roofed) gableRoof(a0, a1, w0, w1, ey + eh, kv(K, 'roofPitch', roman ? 0.3 : 0.24));
    if (ruin < 0.55) hbox(far.masonry, at((a0 + a1) / 2, 0, ey + eh / 2), (a1 - a0) / 2, eh / 2, (w1 - w0) / 2, DS);
  } else if (v.recipe === 'tholos') {
    // round temple: stepped circular base, a ring of columns, a drum cella, a conical tiled roof and finial
    const R = Math.min(P0.hl, P0.hw) * 0.95, order = ordK || (order0 === 'papyrus' ? 'corinthian' : order0 === 'doric' ? 'doric' : 'corinthian'), O = ORDERS[order], n = Math.round(kv(K, 'colonnade', 18));
    for (let s = 0; s < 3; s++) for (const gb of [near, mid, far]) lathe(gb.masonry, add(C, [0, s * 0.4, 0]), [[R - s * 0.45, 0], [R - s * 0.45, 0.4], [0.01, 0.4]], gb === near ? 48 : 16, rec0, DS);
    const yb = 1.2, Rc = R - 1.6, sp = 2 * Math.PI * Rc / n, r = sp * O.d / 2 * 0.95, Hc = Math.min(2 * r * O.h, 12);
    for (let i = 0; i < n; i++) { const a = i * 2 * Math.PI / n; column([C[0] + Math.cos(a) * Rc, y0 + yb, C[2] + Math.sin(a) * Rc], Hc, r, order, [Math.cos(a), 0, Math.sin(a)], [near, mid, far], i); }
    const Rw = Rc - sp * 0.9, hR = ruin > 0.3 ? Hc * 0.4 : Hc;
    for (const gb of [near, mid, far]) lathe(gb.masonry, add(C, [0, yb, 0]), [[Rw, 0], [Rw, hR]], gb === near ? 48 : 16, rec0, ST);
    if (ruin < 0.5) for (const gb of [near, mid]) lathe(gb.masonry, add(C, [0, yb + Hc, 0]), [[Rc - r * 1.4, -0.02], [Rc + r * 1.5, 0], [Rc + r * 1.5, Hc * 0.18], [Rc + r * 1.9, Hc * 0.2], [Rc + r * 1.9, Hc * 0.24], [Rc - r * 1.4, Hc * 0.25]], gb === near ? 48 : 16, rec0, DS);
    if (roofed) { for (const gb of [near, mid, far]) lathe(gb.roof, add(C, [0, yb + Hc * 1.24, 0]), [[Rc + r * 2.1, 0], [0.3, Rc * 0.42]], gb === near ? 48 : 16, rec0, 0); lathe(near.masonry, add(C, [0, yb + Hc * 1.24 + Rc * 0.42, 0]), [[0.5, 0], [0.7, 0.5], [0.2, 1.4], [0.01, 1.6]], 12, rec0, DS); }
  } else if (v.recipe === 'stoa') {
    // a long colonnade: a back wall, Doric columns on the street side, a lean-to tiled roof; sometimes two storeys
    const hl = P0.hl, hw = P0.hw, s = fs, O = ORDERS.doric, yb = steps(-hl, hl, -hw, hw, 2, 0.35, 0.4, [near, mid, far]);
    const sp = kv(K, 'bay', 3.6), n = Math.max(3, Math.round((2 * hl - 2) / sp) + 1), spA = (2 * hl - 2) / (n - 1), r = sp * O.d / 2, Hc = 2 * r * O.h, wf = s * (hw - 0.8 - 0.8);
    for (let i = 0; i < n; i++) column(at(-hl + 1 + i * spA, wf, yb), Hc, r, 'doric', W3, [near, mid, far], i);
    const wb = -s * (hw - 0.8 - 0.35);
    for (const gb of [near, mid, far]) { hbox(gb.masonry, at(0, wb, yb + Hc / 2), hl - 0.8, Hc / 2 + 0.6, 0.35, ST); for (const sg of [-1, 1]) hbox(gb.masonry, at(sg * (hl - 1.15), (wf + wb) / 2, yb + Hc / 2), 0.35, Hc / 2 + 0.6, Math.abs(wf - wb) / 2, ST); }
    const eh = Hc * 0.24;
    if (ruin < 0.55) entablature(-hl + 0.4, hl - 0.4, Math.min(wf, wb) - 0.4, Math.max(wf, wb) + 0.4, yb + Hc, eh, 'doric', [near, mid], () => false);
    if (roofed) {
      const yt = yb + Hc + eh, wa = wf + s * 0.9, wbk = wb - s * 0.4, rise = Math.abs(wa - wbk) * 0.28;
      for (const gb of [near, mid, far]) { const q = [at(-hl - 0.2, wa, yt), at(hl + 0.2, wa, yt), at(hl + 0.2, wbk, yt + rise), at(-hl - 0.2, wbk, yt + rise)]; gb.roof.poly(q, norm(add(mul(W3, s * 0.27), UP)), [[-hl, 0], [hl, 0], [hl, Math.abs(wa - wbk)], [-hl, Math.abs(wa - wbk)]], rec0, 0); }
      for (const gb of [near, mid]) hbox(gb.masonry, at(0, wbk + s * 0.1, yt + rise / 2), hl, rise / 2 + 0.2, 0.4, ST);
    }
  } else if (v.recipe === 'theatre') {
    // a Greek theatre: rows of stone seats round more than half a circle, rising up the slope; an orchestra; a stage building
    const R = Math.min(P0.hl, P0.hw * 1.6) * 0.95, r0 = R * 0.22, s = fs, oc = at(0, s * (P0.hw - R * 0.2), 0), dir = mul(W3, -s), side = A3;
    const ang = Math.atan2(dir[2], dir[0]), span = kv(K, 'span', 207) * Math.PI / 180, aA = ang - span / 2;
    const arcRing = (rad, y, m) => Array.from({ length: m + 1 }, (_, i) => { const a = aA + span * i / m; return [oc[0] + Math.cos(a) * rad, y, oc[2] + Math.sin(a) * rad]; });
    const rows = Math.max(8, Math.round((R - r0) / 0.8)), rowH = 0.42;
    for (const [gb, every, m] of [[near, 1, 64], [mid, 3, 24], [far, 6, 12]]) {
      for (let k = 0; k < rows; k += every) {
        const ra = r0 + k * 0.8, rb = r0 + Math.min(rows, k + every) * 0.8, y = (k + every) * rowH;
        const A = arcRing(ra, y0 + k * rowH, m), B = arcRing(ra, y0 + y, m), Cc = arcRing(rb, y0 + y, m);
        for (let i = 0; i < m; i++) {
          gb.masonry.poly([A[i], A[i + 1], B[i + 1], B[i]], norm(sub([oc[0], A[i][1], oc[2]], A[i])), [[i * 0.8, 0], [(i + 1) * 0.8, 0], [(i + 1) * 0.8, rowH], [i * 0.8, rowH]], rec0, k % 15 === 14 ? 2 : DS);
          gb.masonry.poly([B[i], B[i + 1], Cc[i + 1], Cc[i]], UP, [B[i], B[i + 1], Cc[i + 1], Cc[i]].map(p => [p[0], p[2] + 4096]), rec0, DS);
        }
      }
      // back wall and the two side walls (analemmata) down to the ground
      const top = y0 + rows * rowH, O2 = arcRing(r0 + rows * 0.8, top, m);
      for (let i = 0; i < m; i++) gb.masonry.poly([[O2[i][0], y0, O2[i][2]], [O2[i + 1][0], y0, O2[i + 1][2]], O2[i + 1], O2[i]], norm(sub(O2[i], [oc[0], top, oc[2]])), [[i, 0], [i + 1, 0], [i + 1, rows * rowH], [i, rows * rowH]], rec0, ST);
      for (const end of [0, m]) { const a = aA + span * end / m, dd = [Math.cos(a), 0, Math.sin(a)], pts = []; for (let k = 0; k <= rows; k += every) pts.push(add([oc[0], y0, oc[2]], add(mul(dd, r0 + k * 0.8), [0, k * rowH, 0]))); pts.push(add([oc[0], y0, oc[2]], mul(dd, r0 + rows * 0.8))); const nn = norm(cross(dd, UP)); gb.masonry.poly(pts, end ? mul(nn, -1) : nn, pts.map(p => [dot(p, dd), p[1]]), rec0, ST); }
    }
    const orch = Array.from({ length: 32 }, (_, i) => { const a = -i * 2 * Math.PI / 32; return [oc[0] + Math.cos(a) * r0, y0 + 0.05, oc[2] + Math.sin(a) * r0]; });
    for (const gb of [near, mid, far]) gb.paving.poly(orch, UP, orch.map(p => [p[0], p[2]]), rec0, 2);
    const sk = add(oc, mul(dir, -(r0 + 6))), skL = r0 * 1.8;
    for (const gb of [near, mid, far]) box(gb.masonry, add(sk, [0, 3.5, 0]), mul(side, skL), [0, 3.5, 0], mul(dir, 2.5), 0);
    for (let i = 0; i < 10; i++) column(add(add(sk, mul(dir, 3.3)), mul(side, -skL + 0.6 + i * (2 * skL - 1.2) / 9)), 3.4, 0.22, 'doric', dir, [near], i);
    for (const gb of [near, mid]) box(gb.masonry, add(add(sk, mul(dir, 3.3)), [0, 3.6, 0]), mul(side, skL), [0, 0.2, 0], mul(dir, 0.9));
  } else if (v.recipe === 'arch' || v.recipe === 'aqueduct') {
    // arched walls: an outline with semicircular cuts, triangulated, both faces; intrados as half-cylinders; jambs
    const arcadeFace = (gbs, o, U, Nn, spans, H, th, kind = ST) => {
      // spans: [[u0, u1, springY]] openings from the ground; o = left-bottom corner of the outer face
      const L = spans.length ? Math.max(spans.at(-1)[1] + 0.01, spans.Ltot || 0) : 0, pts = [[0, 0]];
      for (const [u0, u1, ys] of spans) { const rr = (u1 - u0) / 2; pts.push([u0, 0], [u0, ys]); for (let i = 1; i < 12; i++) { const a = Math.PI - i * Math.PI / 12; pts.push([u0 + rr + Math.cos(a) * rr, ys + Math.sin(a) * rr]); } pts.push([u1, ys], [u1, 0]); }
      pts.push([spans.Ltot, 0], [spans.Ltot, H], [0, H]);
      const tris = THREE.ShapeUtils.triangulateShape(pts.map(p => new THREE.Vector2(p[0], p[1])), []);
      for (const sgn of [0, 1]) {
        const off = mul(Nn, sgn ? -th : 0), nn = sgn ? mul(Nn, -1) : Nn, P = p => add(add(o, off), add(mul(U, p[0]), [0, p[1], 0]));
        for (const gb of gbs) for (const t of tris) gb.masonry.poly(t.map(i => P(pts[i])), nn, t.map(i => pts[i]), rec0, kind);
      }
      for (const [u0, u1, ys] of spans) {
        const rr = (u1 - u0) / 2, mc = add(add(o, mul(U, u0 + rr)), [0, ys, 0]);
        for (const gb of gbs) {
          gb.masonry.cyl(mc, add(mc, mul(Nn, -th)), rr, gb === near ? 14 : 6, rec0, kind, { a0: 0, a1: Math.PI, inside: true });
          for (const [u, sg] of [[u0, 1], [u1, -1]]) gb.masonry.poly([add(o, mul(U, u)), add(add(o, mul(U, u)), mul(Nn, -th)), add(add(add(o, mul(U, u)), mul(Nn, -th)), [0, ys, 0]), add(add(o, mul(U, u)), [0, ys, 0])], mul(U, sg), [[0, 0], [th, 0], [th, ys], [0, ys]], rec0, kind);
        }
      }
    };
    if (v.recipe === 'arch') {
      const W = P0.hl * 2, D = P0.hw * 2, Hb = Math.min(W * 0.7, 16), triple = (K.openings != null ? kv(K, 'openings', 1) > 2 : hh(1, 3, 5) < 0.55) && W > 18, U = A3, Nn = mul(W3, fs);
      const o = at(-P0.hl, fs * P0.hw, 0), w0 = W * (triple ? 0.3 : 0.4), ws = W * 0.13, ysC = Hb * 0.72 - w0 / 2, ysS = Hb * 0.42 - ws / 2;
      const spans = triple ? [[W * 0.08, W * 0.08 + ws, ysS], [W / 2 - w0 / 2, W / 2 + w0 / 2, ysC], [W * 0.92 - ws, W * 0.92, ysS]] : [[W / 2 - w0 / 2, W / 2 + w0 / 2, ysC]];
      spans.Ltot = W;
      arcadeFace([near, mid, far], o, U, Nn, spans, Hb, D, ST);
      for (const sg of [-1, 1]) for (const gb of [near, mid, far]) gb.masonry.poly([at(sg * P0.hl, -P0.hw, 0), at(sg * P0.hl, P0.hw, 0), at(sg * P0.hl, P0.hw, Hb), at(sg * P0.hl, -P0.hw, Hb)], mul(A3, sg), [[0, 0], [D, 0], [D, Hb], [0, Hb]], rec0, ST);
      for (const gb of [near, mid, far]) hbox(gb.masonry, at(0, 0, Hb + 0.4), P0.hl + 0.25, 0.4, P0.hw + 0.25, DS);
      const Ha = Hb * 0.36; for (const gb of [near, mid, far]) hbox(gb.masonry, at(0, 0, Hb + 0.8 + Ha / 2), P0.hl - 0.3, Ha / 2, P0.hw - 0.3, ST);
      for (const sg of [-1, 1]) hbox(near.masonry, at(0, sg * (P0.hw - 0.25), Hb + 0.8 + Ha / 2), W * 0.22, Ha * 0.32, 0.06, 2);
      const cu = triple ? [W * 0.08 + ws + 0.8, W / 2 - w0 / 2 - 0.8, W / 2 + w0 / 2 + 0.8, W * 0.92 - ws - 0.8] : [W / 2 - w0 / 2 - 1.2, W / 2 + w0 / 2 + 1.2, 0.9, W - 0.9];
      for (const sg of [-1, 1]) for (const [k, u] of cu.entries()) { const p = add(at(-P0.hl + u, sg * (P0.hw + 0.55), 0), [0, 0, 0]); hbox(near.masonry, add(p, [0, 1.2, 0]), 0.75, 1.2, 0.75); column(add(p, [0, 2.4, 0]), Hb - 2.4, 0.5, 'corinthian', mul(W3, sg), [near, mid], k + (sg > 0 ? 10 : 0)); }
      if (ruin < 0.3) { const q = at(0, 0, Hb + 0.8 + Ha); for (let i = 0; i < 4; i++) near.metal.box(add(q, [(i - 1.5) * 1.1 * A3[0], 1.1, (i - 1.5) * 1.1 * A3[2]]), mul(A3, 0.3), [0, 1.1, 0], mul(W3, 1.1), rec0, M_.bronze, uvAuto, null); near.metal.box(add(q, [0, 2.9, 0]), mul(A3, 1.6), [0, 0.6, 0], mul(W3, 1.6), rec0, M_.bronze, uvAuto, null); }
    } else {
      // aqueduct: one to three tiers of arches, the channel on top
      const Lt = P0.hl * 2, tiers = Math.round(kv(K, 'tiers', 1 + Math.floor(hh(4, 4, 4) * 2.99))), sp = 7 + hh(5, 5, 5) * 2, nb = Math.max(2, Math.floor(Lt / sp)), bw = Lt / nb, th = Math.min(P0.hw * 2, 3.2);
      let y = 0;
      for (let t = 0; t < tiers; t++) {
        const H = (t === 0 ? 14 : 9) * (0.8 + hh(t, 6, 6) * 0.4), pier = t === 0 ? 2.2 : 1.5, open = bw - pier, spans = [];
        for (let i = 0; i < nb; i++) spans.push([i * bw + pier / 2, i * bw + pier / 2 + open, H - open / 2 - 1.2]);
        spans.Ltot = Lt;
        const o = add(at(-P0.hl, th / 2, 0), [0, y, 0]);
        if (!(ruin > 0.3 && t === tiers - 1 && hh(t, 7, 7) < ruin)) arcadeFace([near, mid, far], o, A3, W3, spans, H, th, ST);
        for (const gb of [near, mid]) hbox(gb.masonry, at(0, 0, y + H + 0.2), P0.hl, 0.2, th / 2 + 0.25, DS);
        y += H + 0.4;
      }
      for (const gb of [near, mid, far]) { hbox(gb.masonry, at(0, 0, y + 0.9), P0.hl, 0.9, th / 2, ST); }
      for (const gb of [near, mid]) hbox(gb.masonry, at(0, 0, y + 1.9), P0.hl, 0.12, th / 2 + 0.15, DS);
    }
  } else if (v.recipe === 'amphi') {
    // an amphitheatre: an elliptical outer wall of three arcaded tiers and an attic, engaged half-columns of three orders,
    // a cavea of seats falling to the arena, a sand floor; the ruin loses part of the outer ring
    const A = P0.hl * 0.98, B = P0.hw * 0.98, tierH = [0, 1, 1].map(d => kv(K, 'tierHeight', 10.5) + d), attic = kb(K, 'attic', true) ? 9 : 0.4, Htot = tierH.reduce((s2, h) => s2 + h, 0) + attic, N = 64, ord = ['tuscan', 'ionic', 'corinthian'];
    const E = (a, sx = 1, y = 0) => at(Math.cos(a) * A * sx, Math.sin(a) * B * sx, y);
    const keep = a => !(ruin > 0.3 && Math.sin(a + hh(1, 1, 1) * 6) > 1 - ruin * 1.4);
    let y = 0;
    for (let t = 0; t < 3; t++) {
      const H = tierH[t];
      for (let i = 0; i < N; i++) {
        const a = i * 2 * Math.PI / N, b = (i + 1) * 2 * Math.PI / N; if (!keep((a + b) / 2) && t > 0) continue;
        const p0 = E(a, 1, y), p1 = E(b, 1, y), U = norm(sub(p1, p0)), w = len(sub(p1, p0)), Nn = norm([U[2], 0, -U[0]]), ow = w * 0.58, ys = H * 0.72 - ow / 2;
        const out2 = dot(Nn, sub(p0, C)) > 0 ? Nn : mul(Nn, -1);
        const pts = [[0, 0], [(w - ow) / 2, 0], [(w - ow) / 2, ys]];
        for (let k = 1; k < 10; k++) { const an = Math.PI - k * Math.PI / 10; pts.push([w / 2 + Math.cos(an) * ow / 2, ys + Math.sin(an) * ow / 2]); }
        pts.push([(w + ow) / 2, ys], [(w + ow) / 2, 0], [w, 0], [w, H], [0, H]);
        const tris = THREE.ShapeUtils.triangulateShape(pts.map(p => new THREE.Vector2(p[0], p[1])), []), P = q => add(p0, add(mul(U, q[0]), [0, q[1], 0]));
        for (const gb of [near, mid]) for (const tr of tris) gb.masonry.poly(tr.map(k2 => P(pts[k2])), out2, tr.map(k2 => [i * w + pts[k2][0], y + pts[k2][1]]), rec0, ST);
        far.masonry.poly([p0, p1, add(p1, [0, H, 0]), add(p0, [0, H, 0])], out2, [[0, 0], [w, 0], [w, H], [0, H]], rec0, ST);
        const mc = add(P([w / 2, ys]), [0, 0, 0]);
        near.masonry.cyl(mc, add(mc, mul(out2, -2.4)), ow / 2, 8, rec0, ST, { a0: 0, a1: Math.PI, inside: true });
        near.masonry.poly([P([(w - ow) / 2, 0]), P([(w + ow) / 2, 0]), add(P([(w + ow) / 2, 0]), mul(out2, -2.4)), add(P([(w - ow) / 2, 0]), mul(out2, -2.4))], UP, [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, 6);
        column(add(p0, mul(out2, 0.35)), H - 1.1, 0.45, ord[t], out2, [near], t * N + i, true);
      }
      for (const gb of [near, mid]) { const R1 = [], R2 = []; for (let i = 0; i < N; i++) { const a = -i * 2 * Math.PI / N; R1.push(add(E(a, 1.012, y + H - 1.1), [0, 0, 0])); R2.push(add(E(a, 1.012, y + H), [0, 0, 0])); } loft(gb.masonry, [R1, R2], rec0, DS, { orient: (ii, j, p) => sub(p, add(C, [0, p[1] - y0, 0])) }); }
      y += H;
    }
    {
      const R1 = [], R2 = []; for (let i = 0; i < N; i++) { const a = -i * 2 * Math.PI / N; R1.push(E(a, 1, y)); R2.push(E(a, 1, y + attic)); }
      for (const gb of [near, mid, far]) loft(gb.masonry, [R1, R2], rec0, ST, { orient: (ii, j, p) => sub(p, add(C, [0, p[1] - y0, 0])) });
    }
    // the inner face of the outer wall (dark) and the cavea
    const Ri = [], Ri2 = []; for (let i = 0; i < N; i++) { const a = i * 2 * Math.PI / N; Ri.push(E(a, 0.9, 0)); Ri2.push(E(a, 0.9, Htot * 0.9)); }
    for (const gb of [near, mid]) loft(gb.masonry, [Ri, Ri2], rec0, 6, { orient: (ii, j, p) => sub(p, add(C, [0, p[1] - y0, 0])) });
    const rows = 36, ar0 = 0.42, ar1 = 0.88, yA = 4.5, yT = Htot * 0.86;
    for (const [gb, every, m] of [[near, 1, 64], [mid, 4, 32], [far, 12, 16]]) {
      for (let k = 0; k < rows; k += every) {
        const s0 = ar0 + (ar1 - ar0) * k / rows, s1 = ar0 + (ar1 - ar0) * Math.min(rows, k + every) / rows, ya = yA + (yT - yA) * k / rows, yb2 = yA + (yT - yA) * Math.min(rows, k + every) / rows;
        const ra = [], rb = [], rc = []; for (let i = 0; i < m; i++) { const a = -i * 2 * Math.PI / m; ra.push(E(a, s0, ya)); rb.push(E(a, s0, yb2)); rc.push(E(a, s1, yb2)); }
        loft(gb.masonry, [ra, rb], rec0, DS, { orient: (ii, j, p) => sub(add(C, [0, p[1] - y0, 0]), p) });
        loft(gb.masonry, [rb, rc], rec0, DS, { orient: () => UP });
      }
      const pw = []; for (let i = 0; i < m; i++) { const a = -i * 2 * Math.PI / m; pw.push(E(a, ar0, 0)); }
      loft(gb.masonry, [pw, pw.map(p => add(p, [0, yA, 0]))], rec0, ST, { orient: (ii, j, p) => sub(add(C, [0, p[1] - y0, 0]), p) });
      const fl = pw.map(p => add(p, [0, 0.05, 0])).reverse(); gb.paving.poly(fl, UP, fl.map(p => [p[0], p[2]]), rec0, 6);
    }
  } else if (v.recipe === 'rotunda') {
    // a rotunda: a brick drum, a stepped dome with an oculus, an intermediate block and a columned portico
    const R = Math.min(P0.hl * 0.55, P0.hw * 0.95), cr = at(-fa * (P0.hl - R), 0, 0), Hd = R * 0.95;
    for (const gb of [near, mid, far]) lathe(gb.masonry, cr, [[R, 0], [R, Hd]], gb === near ? 64 : 24, rec0, 0);
    for (const [yy, hy] of [[Hd * 0.35, 0.5], [Hd * 0.7, 0.5], [Hd - 0.6, 0.6]]) for (const gb of [near, mid]) lathe(gb.masonry, add(cr, [0, yy, 0]), [[R + 0.2, 0], [R + 0.2, hy], [R, hy + 0.05]], gb === near ? 64 : 24, rec0, DS);
    const dome = [[R + 0.1, Hd]]; for (let k = 1; k <= 3; k++) dome.push([R - k * 0.6, Hd + k * 0.8], [R - k * 0.6 - 0.6, Hd + k * 0.8]);
    for (let k = 1; k <= 8; k++) { const a = k / 8 * Math.PI / 2 * 0.9; dome.push([(R - 2.4) * Math.cos(a) + 0.2 * R * (1 - Math.cos(a)) * 0 + (R * 0.18) * Math.sin(a) * 0, Hd + 2.4 + (R - 2.4) * 0.62 * Math.sin(a)]); }
    const ocR = R * kv(K, 'oculus', 0.14); dome.push([ocR, dome.at(-1)[1] + 0.2]);
    for (const gb of [near, mid, far]) lathe(gb.masonry, cr, dome, gb === near ? 64 : 24, rec0, DS);
    // portico with an intermediate block
    const pw = Math.min(P0.hw * 0.95, R * 0.95), pd = P0.hl * 2 - 2 * R + R * 0.3, pa0 = fa > 0 ? P0.hl - pd : -P0.hl, pa1 = fa > 0 ? P0.hl : -P0.hl + pd;
    const yb = steps(pa0, pa1, -pw, pw, 3, 0.35, 0.5, [near, mid, far]), O = ORDERS.corinthian, sp = (2 * pw - 1.6) / 7.6, r = sp * O.d / 2, Hc = Math.min(2 * r * O.h, Hd * 0.8);
    const ai = i => (fa > 0 ? pa1 - 1.2 - i * sp * 1.2 : pa0 + 1.2 + i * sp * 1.2);
    for (let j = 0; j < 8; j++) column(at(ai(0), -pw + 1.2 + j * sp, yb), Hc, r, 'corinthian', A3, [near, mid, far], j);
    for (let i = 1; i < 3; i++) for (const j of [2, 5]) column(at(ai(i), -pw + 1.2 + j * sp, yb), Hc, r, 'corinthian', A3, [near], 10 + i * 8 + j);
    const ea0 = Math.min(pa0, pa1) + 0.6, ea1 = Math.max(pa0, pa1) - 0.6, eh = Hc * 0.21;
    entablature(ea0, ea1, -pw + 0.6, pw - 0.6, yb + Hc, eh, 'corinthian');
    gableRoof(ea0, ea1, -pw + 0.6, pw - 0.6, yb + Hc + eh, 0.3, 0.3, [near, mid, far]);
  } else if (v.recipe === 'egtemple') {
    // an Egyptian temple on its axis: an avenue of sphinxes, obelisks and seated colossi, a pylon of two battered towers
    // with cavetto cornices and flagstaffs, a colonnaded court, a hypostyle hall with a raised central nave, a sanctuary
    const L = P0.hl * 2, W = P0.hw * 2, f = fa, ax = a => -f * (P0.hl) + f * a; /* a measured from the front */
    const PH = kv(K, 'pylon', Math.min(W * 0.42, 24 + hh(1, 1, 1) * 8)), pd = PH * 0.3, tw = W * 0.4, batter = 0.1;
    const pylonTower = (wc, gb) => {
      const a0 = ax(L * 0.12), a1 = a0 + f * pd, bot = [[a0, wc - tw / 2], [a1, wc - tw / 2], [a1, wc + tw / 2], [a0, wc + tw / 2]];
      const ins = (p, y) => { const k = batter * y; const ca = (a0 + a1) / 2; return at(p[0] + (p[0] < ca ? k : -k) * (f > 0 ? 1 : 1) * Math.sign(1), p[1] + (p[1] < wc ? k : -k), y); };
      const B = bot.map(p => at(p[0], p[1], 0)), T = bot.map(p => ins(p, PH));
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, n0 = norm(cross(sub(B[j], B[i]), sub(T[i], B[i]))), cc = at((a0 + a1) / 2, wc, PH / 2), nn = dot(n0, sub(B[i], cc)) > 0 ? n0 : mul(n0, -1); gb.masonry.poly([B[i], B[j], T[j], T[i]], nn, [[i * 30, 0], [i * 30 + len(sub(B[j], B[i])), 0], [i * 30 + len(sub(B[j], B[i])), PH], [i * 30, PH]], rec0, PNT ?? ST); }
      const Tc = T.map(p => add(p, [0, 0.01, 0])), cc = at((a0 + a1) / 2, wc, PH);
      const lip = Tc.map(p => add(add(p, mul(norm(sub([p[0], 0, p[2]], [cc[0], 0, cc[2]])), 1.0)), [0, 1.6, 0]));
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, n0 = norm(cross(sub(Tc[j], Tc[i]), sub(lip[i], Tc[i]))), nn = dot(n0, sub(Tc[i], cc)) > 0 ? n0 : mul(n0, -1); gb.masonry.poly([Tc[i], Tc[j], lip[j], lip[i]], nn, [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, DS); }
      gb.masonry.poly(lip, UP, lip.map(p => [p[0], p[2] + 4096]), rec0, DS);
      if (gb === near) for (let i = 0; i < 4; i++) { gb.masonry.cyl(B[i], T[i], 0.35, 8, rec0, DS, {}); gb.masonry.cyl(T[i], T[(i + 1) % 4], 0.3, 8, rec0, DS, {}); }
      if (gb === near) for (const s of [-0.22, 0.22]) { const p = at(a0 - f * 0.6, wc + s * tw, 0); gb.wood.cyl(p, add(p, [0, PH * 1.35, 0]), 0.22, 6, rec0, woodPack(W_.raw, 0.4, PH)); gb.wood.poly([add(p, [0, PH * 1.3, 0]), add(p, [0, PH * 1.1, 0]), add(add(p, mul(W3, s > 0 ? 4 : -4)), [0, PH * 1.22, 0])], mul(A3, -f), [[0, 1], [0, 0], [1, 0.5]], rec0, woodPack(W_.fabric, 4, 1)); }
    };
    for (const gb of [near, mid, far]) for (const s of [-1, 1]) pylonTower(s * (tw / 2 + W * 0.07), gb);
    // gateway between the towers
    const g0 = ax(L * 0.12) - f * 0.5, g1 = g0 + f * (pd + 1), gh = PH * 0.62;
    for (const gb of [near, mid, far]) for (const s of [-1, 1]) hbox(gb.masonry, at((g0 + g1) / 2, s * W * 0.055, gh / 2), Math.abs(g1 - g0) / 2, gh / 2, W * 0.03, ST);
    for (const gb of [near, mid, far]) hbox(gb.masonry, at((g0 + g1) / 2, 0, gh * 0.85), Math.abs(g1 - g0) / 2, gh * 0.15, W * 0.085, ST);
    hbox(near.masonry, at((g0 + g1) / 2, 0, gh + 0.5), Math.abs(g1 - g0) / 2 + 0.6, 0.5, W * 0.1, DS);
    // obelisks and colossi before the pylon, sphinxes along the avenue
    const front = ax(L * 0.12) - f * 6;
    for (const s of [-1, 1]) { obelisk(at(front, s * W * 0.2, 0), PH * 0.9, 1.2); colossus(at(front + f * 2.5, s * W * 0.1, 0), PH * 0.42); }
    if (kb(K, 'avenue', true)) for (let a = 2; a < L * 0.12 - 8; a += 5) for (const s of [-1, 1]) sphinx(at(ax(a), s * W * 0.16, 0), -s);
    // the court: colonnades of closed-bud columns down both sides, an enclosure wall
    const c0 = ax(L * 0.12 + pd), c1 = ax(L * 0.45), wallH = PH * 0.45;
    for (const gb of [near, mid, far]) for (const s of [-1, 1]) hbox(gb.masonry, at((c0 + c1) / 2, s * (W / 2 - 0.6), wallH / 2), Math.abs(c1 - c0) / 2, wallH / 2, 0.6, ST);
    const nc = Math.max(3, Math.round(Math.abs(c1 - c0) / 5));
    for (let i = 0; i < nc; i++) for (const s of [-1, 1]) column(at(c0 + (c1 - c0) * (i + 0.5) / nc, s * (W / 2 - 4), 0), wallH * 0.95, 0.9, 'bud', W3, [near, mid], i * 2 + (s > 0 ? 1 : 0));
    for (const gb of [near, mid]) for (const s of [-1, 1]) hbox(gb.masonry, at((c0 + c1) / 2, s * (W / 2 - 2.6), wallH + 0.4), Math.abs(c1 - c0) / 2, 0.4, 2.4, DS);
    // the hypostyle hall: a grid of columns, the central two rows taller with open papyrus capitals, a roof of slabs
    const h0 = c1, h1 = ax(L * 0.78), Hn = PH * 0.62, Hs = PH * 0.42, cols = 6, rows2 = Math.max(4, Math.round(Math.abs(h1 - h0) / 5));
    for (let i = 0; i < rows2; i++) for (let j = 0; j < cols; j++) {
      const w = -W / 2 + 3 + j * (W - 6) / (cols - 1), nave = j === 2 || j === 3, a = h0 + (h1 - h0) * (i + 0.5) / rows2;
      column(at(a, nave ? (j === 2 ? -1 : 1) * 3.2 : w, 0), nave ? Hn : Hs, nave ? 1.2 : 0.95, nave ? 'papyrus' : 'bud', W3, i % 2 === 0 ? [near, mid] : [near], 200 + i * cols + j);
    }
    for (const gb of [near, mid, far]) {
      for (const s of [-1, 1]) hbox(gb.masonry, at((h0 + h1) / 2, s * (W / 2 - 0.7), Hs / 2 + 0.6), Math.abs(h1 - h0) / 2, Hs / 2 + 0.6, 0.7, ST);
      hbox(gb.masonry, at(h1 - f * 0.4, 0, Hs / 2 + 0.6), 0.4, Hs / 2 + 0.6, W / 2, ST);
      if (roofed) { for (const s of [-1, 1]) hbox(gb.masonry, at((h0 + h1) / 2, s * (W / 4 + 2), Hs + 1.4), Math.abs(h1 - h0) / 2, 0.5, W / 4 - 1.4, DS); hbox(gb.masonry, at((h0 + h1) / 2, 0, Hn + 1.2), Math.abs(h1 - h0) / 2, 0.5, 5, DS); }
    }
    if (roofed) for (const s of [-1, 1]) for (let i = 0; i < rows2; i++) hbox(near.masonry, at(h0 + (h1 - h0) * (i + 0.5) / rows2, s * 4.6, (Hs + Hn) / 2 + 1.2), 1.0, (Hn - Hs) / 2 - 0.3, 0.12, 2);
    // the sanctuary
    const s0 = h1, s1 = ax(L * 0.98);
    for (const gb of [near, mid, far]) hbox(gb.masonry, at((s0 + s1) / 2, 0, Hs * 0.45), Math.abs(s1 - s0) / 2, Hs * 0.45, W * 0.32, ST);
    for (const gb of [near, mid]) hbox(gb.masonry, at((s0 + s1) / 2, 0, Hs * 0.9 + 0.4), Math.abs(s1 - s0) / 2 + 0.5, 0.4, W * 0.32 + 0.5, DS);
  } else if (v.recipe === 'domechurch') {
    // a domed church on a Latin cross: nave and aisles with arched windows, transepts, a choir and an apse; a two-storey
    // front with columns, volutes and a pediment, sometimes two bell towers on the aisle corners; over the crossing a
    // drum of arched windows between paired pilasters, a ribbed lead dome with lucarnes, a lantern, a ball and a cross
    const f = fa, L = P0.hl * 2, W = P0.hw * 2, hw = P0.hw, D = mul(A3, -f), Sd = W3, P = (a, w, y = 0) => at(f * P0.hl - f * a, w, y);
    const wn = W * 0.42, hwn = wn / 2, Hn = Math.min(wn * 1.3, 24), Ha = Hn * 0.55, towers = kb(K, 'towers', hh(4, 1, 1) < 0.5);
    const aC = L * 0.58, a1 = aC - hwn, a2 = aC + hwn, aE = L - hwn * 1.05;
    const wallF = (c, out, len2, H, holes, kind = ST) => { const U = norm(cross(UP, out)); return wallCut(sub(c, mul(U, len2 / 2)), U, len2, H, holes, kind); };
    const bays = (len2, b, v0, w0, h0, shape = 'round', extra = {}) => { const n = Math.max(1, Math.floor(len2 / b)); return Array.from({ length: n }, (_, k) => ({ u: (k + 0.5) * len2 / n, v: v0, w: w0, h: h0, shape, depth: 0.7, glass: G_.plain, frame: 0.22, frameKind: DS, seed: k + 1, ...extra })); };
    // nave and aisles
    for (const s of [-1, 1]) {
      wallF(P(a1 / 2, s * hw), mul(Sd, s), a1, Ha, bays(a1, 5.5, Ha * 0.28, 1.6, Ha * 0.48));
      wallF(P(a1 / 2, s * hwn, Ha), mul(Sd, s), a1, Hn - Ha, bays(a1, 5.5, (Hn - Ha) * 0.22, 1.4, (Hn - Ha) * 0.55));
      cornice(P(0, s * hw), P(a1, s * hw), Ha - 0.6, 0.45, 0.6);
      cornice(P(0, s * hwn), P(a1, s * hwn), Hn - 0.6, 0.45, 0.6);
      const r0 = Ha, r1 = Ha + (hw - hwn) * 0.3, q = [P(0, s * (hw + 0.4), r0 - 0.1), P(a1, s * (hw + 0.4), r0 - 0.1), P(a1, s * hwn, r1), P(0, s * hwn, r1)];
      for (const gb of LV) gb.roof.poly(q, norm(add(mul(Sd, s * 0.3), UP)), [[0, 0], [a1, 0], [a1, hw - hwn], [0, hw - hwn]], rec0, 0);
    }
    // the front: a lower storey the full width with a central door and two side doors, an order of columns and an
    // entablature; an upper storey the width of the nave with an oculus, volutes either side, the nave's pediment
    const Hl = Ha + 1.2, dw = Math.min(4.2, wn * 0.32);
    wallF(P(0, 0), mul(D, -1), W, Hl, [{ u: W / 2, v: 0, w: dw, h: Ha * 0.66, shape: 'round', depth: 1.4, pane: false, frame: 0.35, frameKind: DS }, ...[-1, 1].map(s => ({ u: W / 2 + s * (hwn + (hw - hwn) / 2), v: 0, w: 2.2, h: Ha * 0.48, shape: 'round', depth: 1.0, pane: false, frame: 0.25, frameKind: DS }))]);
    wallF(P(0, 0, Hl), mul(D, -1), wn + 1.2, Hn - Hl, [{ u: (wn + 1.2) / 2, v: (Hn - Hl) * 0.2, w: wn * 0.28, h: wn * 0.28, shape: 'oculus', depth: 0.6, glass: G_.stained, frame: 0.4, frameKind: DS }]);
    for (const s of [-1, 1]) for (const gb of [near, mid]) { /* doors: dark leaves at the back of the reveals */
      for (const [w0, ww2, hh2, dd] of [[0, dw, Ha * 0.66, 1.4], [s * (hwn + (hw - hwn) / 2), 2.2, Ha * 0.48, 1.0]]) { if (w0 === 0 && s > 0) continue; const pts = [P(dd, w0 - ww2 / 2, 0), P(dd, w0 + ww2 / 2, 0), P(dd, w0 + ww2 / 2, hh2), P(dd, w0 - ww2 / 2, hh2)]; gb.wood.poly(pts, mul(D, -1), [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, woodPack(W_.panel, ww2, hh2)); }
    }
    const fc = [-1, 1].flatMap(s => [s * (dw / 2 + 1.0), s * (hwn + 0.2), s * (hw - 1.2)]);
    for (const [i, w] of fc.entries()) column(P(-0.55, w), Hl - 0.9, 0.42, 'corinthian', mul(D, -1), [near, mid], 200 + i, false);
    for (const [i, w] of [-1, 1].flatMap(s => [s * (dw / 2 + 0.6), s * (hwn + 0.2)]).entries()) column(P(-0.45, w, Hl), Hn - Hl - 0.7, 0.34, 'corinthian', mul(D, -1), [near, mid], 220 + i, false);
    for (const gb of LV) { box(gb.masonry, P(-0.6, 0, Hl - 0.5), mul(D, 0.75), [0, 0.5, 0], mul(Sd, hw + 0.3)); box(gb.masonry, P(-0.5, 0, Hn - 0.35), mul(D, 0.65), [0, 0.35, 0], mul(Sd, hwn + 0.9)); }
    for (const s of [-1, 1]) for (const gb of [near, mid]) { /* volutes: quarter drums from the upper storey down to the aisle tops */
      const R2 = Math.min(hw - hwn - 0.9, Hn - Hl - 0.6), cV = P(-0.3, s * (hwn + 0.6), Hl);
      gb.masonry.cyl(add(cV, mul(D, -0.3)), add(cV, mul(D, 0.9)), R2, 10, rec0, DS, { a0: s > 0 ? 0 : Math.PI / 2, a1: s > 0 ? Math.PI / 2 : Math.PI, caps: false });
      gb.masonry.cyl(add(add(cV, mul(Sd, s * R2)), [0, 0.6, 0]), add(add(add(cV, mul(Sd, s * R2)), [0, 0.6, 0]), mul(D, 0.3)), 0.6, 10, rec0, DS, { caps: true });
    }
    for (const gb of LV) box(gb.masonry, P(-2.2, 0, 0.3), mul(D, 1.8), [0, 0.3, 0], mul(Sd, dw * 0.9));
    gableAny(P(0, 0, Hn), D, a1, hwn + 0.6, Hn, 0.34, [true, false]);
    // transepts, the choir and the apse
    for (const s of [-1, 1]) {
      wallF(P(aC, s * hw), mul(Sd, s), wn, Hn, [{ u: wn / 2, v: Hn * 0.32, w: wn * 0.36, h: Hn * 0.48, shape: 'round', depth: 0.8, glass: G_.plain, frame: 0.35, frameKind: DS }]);
      for (const [a0, out] of [[a1, -1], [a2, 1]]) wallF(P(a0, s * (hwn + (hw - hwn) / 2)), mul(D, out), hw - hwn, Hn, out < 0 ? [] : [{ u: (hw - hwn) / 2, v: Hn * 0.4, w: 1.6, h: Hn * 0.3, shape: 'round', depth: 0.7, glass: G_.plain, frame: 0.22, frameKind: DS }]);
      cornice(P(a1, s * hw), P(a2, s * hw), Hn - 0.6);
      wallF(P((a2 + aE) / 2, s * hwn), mul(Sd, s), aE - a2, Hn, bays(aE - a2, 5.5, Hn * 0.3, 1.8, Hn * 0.45));
      cornice(P(a2, s * hwn), P(aE, s * hwn), Hn - 0.6);
    }
    gableAny(P(aC, -hw, Hn), Sd, W, hwn + 0.6, Hn, 0.34, [true, true]);
    gableAny(P(a2, 0, Hn), D, aE - a2, hwn + 0.6, Hn, 0.34, [false, true]);
    const thD = Math.atan2(D[2], D[0]), apc = P(aE, 0, 0), apS = drumS(apc, hwn, thD - Math.PI / 2), apL = Math.PI * hwn;
    LV.forEach((gb, l) => shellCut(gb, THREE, apS, { u0: 0, u1: apL, v0: 0, v1: Hn * 0.82, du: 1.5, dv: 2, holes: [0.25, 0.5, 0.75].map((t, k) => ({ u: apL * t, v: Hn * 0.3, w: 1.6, h: Hn * 0.38, shape: 'round', depth: 0.7, glass: G_.plain, frame: 0.22, frameKind: DS, seed: 40 + k })), rec: rec0, kind: ST, ref: p => sub(p, [apc[0], p[1], apc[2]]), lod: l }));
    const apD = revS(add(apc, [0, Hn * 0.82, 0]), domeProfile(hwn + 0.3, hwn * 0.85, 10), thD - Math.PI / 2);
    LV.forEach((gb, l) => shellCut(gb, THREE, apD, { u0: 0, u1: Math.PI * (hwn + 0.3), v0: 0, v1: apD.length_, du: 1.5, dv: 1.5, rec: rec0, kind: 0, gbKey: 'roof', ref: p => sub(p, add(apc, [0, Hn * 0.6, 0])), lod: l }));
    // cores (block the view and the light through the openings)
    for (const gb of [near, mid]) {
      box(gb.masonry, P(a1 / 2 + 0.4, 0, Ha / 2), mul(D, a1 / 2 - 0.9), [0, Ha / 2 - 0.05, 0], mul(Sd, hw - 1.0), ST);
      box(gb.masonry, P(a1 / 2 + 0.4, 0, (Ha + Hn) / 2), mul(D, a1 / 2 - 0.9), [0, (Hn - Ha) / 2 - 0.05, 0], mul(Sd, hwn - 1.0), ST);
      box(gb.masonry, P(aC, 0, Hn / 2), mul(D, hwn - 1.0), [0, Hn / 2 - 0.05, 0], mul(Sd, hw - 1.0), ST);
      box(gb.masonry, P((a2 + aE) / 2, 0, Hn / 2), mul(D, (aE - a2) / 2 + 0.2), [0, Hn / 2 - 0.05, 0], mul(Sd, hwn - 1.0), ST);
      lathe(gb.masonry, apc, [[hwn - 1.0, 0], [hwn - 1.0, Hn * 0.8]], 16, rec0, ST);
    }
    // the crossing: a square base, then the drum and dome
    const Hb = Hn + (hwn + 0.6) * 0.34 + 1.5, Rd = hwn + 0.4;
    for (const gb of LV) box(gb.masonry, P(aC, 0, (Hn + Hb) / 2), mul(D, Rd + 0.8), [0, (Hb - Hn) / 2, 0], mul(Sd, Rd + 0.8), ST);
    cornice(P(aC - Rd - 0.8, 0), P(aC + Rd + 0.8, 0), Hb - 0.5, Rd + 1.3, 0.5, [near, mid]);
    domeOnDrum(P(aC, 0, Hb), Rd, { rise: kv(K, 'domeRise', 1.12 + hh(5, 1, 1) * 0.2), ribs: Math.round(kv(K, 'ribs', 16)), windows: K.drumWindows != null ? Math.round(kv(K, 'drumWindows', 12) / 2) * 2 : undefined, ph: thD });
    // two bell towers on the aisle corners: a solid stage, an open belfry, a cupola
    if (towers) for (const s of [-1, 1]) {
      const tw = Math.min(6.5, hw - hwn - 0.6), tc = P(tw / 2 + 0.2, s * (hw - tw / 2), Hl), T1 = Hn - Hl + 2, T2 = tw * 1.1;
      for (const gb of LV) box(gb.masonry, add(tc, [0, T1 / 2, 0]), mul(D, tw / 2), [0, T1 / 2, 0], mul(Sd, tw / 2), ST);
      cornice(add(tc, mul(Sd, -tw / 2)), add(tc, mul(Sd, tw / 2)), Hl + T1 - 0.4, tw / 2 + 0.3, 0.5);
      for (const [o2, ln] of [[mul(D, -1), tw], [D, tw], [Sd, tw], [mul(Sd, -1), tw]]) wallF(add(add(tc, mul(o2, tw / 2 - 0.3)), [0, T1, 0]), o2, ln - 0.6, T2, [{ u: (ln - 0.6) / 2, v: T2 * 0.12, w: tw * 0.42, h: T2 * 0.66, shape: 'round', depth: 0.5, pane: false, frame: 0.2, frameKind: DS }], ST);
      for (const gb of [near, mid]) box(gb.masonry, add(tc, [0, T1 + T2 / 2, 0]), mul(D, tw / 2 - 1.1), [0, T2 / 2, 0], mul(Sd, tw / 2 - 1.1), ST);
      for (const gb of LV) { box(gb.masonry, add(tc, [0, T1 + T2 + 0.3, 0]), mul(D, tw / 2 + 0.2), [0, 0.3, 0], mul(Sd, tw / 2 + 0.2), DS); lathe(gb.roof, add(tc, [0, T1 + T2 + 0.6, 0]), [[tw * 0.45, 0], [tw * 0.42, tw * 0.25], [tw * 0.25, tw * 0.55], [0.3, tw * 0.75], [0.05, tw * 0.8]], gb === near ? 16 : 8, rec0, 0); }
      for (const gb of [near, mid]) gb.metal.cyl(add(tc, [0, T1 + T2 + 0.6 + tw * 0.8, 0]), add(tc, [0, T1 + T2 + 2.6 + tw * 0.8, 0]), 0.08, 6, rec0, M_.bronze, { caps: true });
    }
  } else if (v.recipe === 'capitol') {
    // a domed capitol: a central block on a rusticated basement with a pedimented portico and steps, two long wings
    // with porticos of their own, two storeys of windows with architraves; over the centre a drum ringed by free columns,
    // an attic of windows, a tall ribbed dome with lucarnes, a lantern ringed with colonnettes
    const Fr = mul(W3, fs || 1), Al = A3, hl = P0.hl, hw = P0.hw, P = (a, w, y = 0) => at(a, (fs || 1) * w, y);
    const lc = Math.min(hl * 0.62, 48), dc = hw * 0.8, dWg = hw * 0.62, Hb = 3.6, Hs = 6.2, Hw = Hb + 2 * Hs + 1.2;
    const wallF = (c, out, len2, H, holes, kind = ST) => { const U = norm(cross(UP, out)); return wallCut(sub(c, mul(U, len2 / 2)), U, len2, H, holes, kind); };
    const rows = (len2, b) => { const n = Math.max(1, Math.floor(len2 / b)), o = []; for (let k = 0; k < n; k++) for (const [vv, hh2] of [[Hb + 1.0, 3.3], [Hb + Hs + 1.0, 3.0]]) o.push({ u: (k + 0.5) * len2 / n, v: vv, w: 1.5, h: hh2, shape: vv > Hb + 2 ? 'rect' : 'segmental', depth: 0.45, glass: G_.glass, frame: 0.22, frameKind: DS, seed: k * 3 + vv | 0 }); return o; };
    // central block and wings: windowed walls, cornices, balustrades, flat roofs
    const blocks = [{ a: 0, la: lc, d: dc, H: Hw + 1.5 }, ...[-1, 1].map(s => ({ a: s * (lc / 2 + (hl - lc / 2) / 2), la: hl - lc / 2, d: dWg, H: Hw }))];
    for (const B of blocks) {
      for (const s of [-1, 1]) wallF(P(B.a, s * B.d), mul(Fr, s), B.la, B.H, rows(B.la, 4.6));
      for (const s of [-1, 1]) wallF(P(B.a + s * B.la / 2, 0), mul(Al, s), 2 * B.d, B.H, rows(2 * B.d, 4.6));
      for (const gb of LV) { box(gb.masonry, P(B.a, 0, Hb / 2), mul(Al, B.la / 2 + 0.25), [0, Hb / 2, 0], mul(Fr, B.d + 0.25), ST); gb.roof.poly([P(B.a - B.la / 2, -B.d, B.H), P(B.a + B.la / 2, -B.d, B.H), P(B.a + B.la / 2, B.d, B.H), P(B.a - B.la / 2, B.d, B.H)], UP, [[0, 0], [B.la, 0], [B.la, 2 * B.d], [0, 2 * B.d]], rec0, 0); }
      for (const gb of [near, mid]) box(gb.masonry, P(B.a, 0, B.H / 2), mul(Al, B.la / 2 - 0.9), [0, B.H / 2 - 0.05, 0], mul(Fr, B.d - 0.9), ST);
      for (const gb of LV) box(gb.masonry, P(B.a, 0, B.H - 0.45), mul(Al, B.la / 2 + 0.5), [0, 0.45, 0], mul(Fr, B.d + 0.5), DS);
      for (const gb of [near]) for (const s of [-1, 1]) for (let x = -B.la / 2 + 0.6; x <= B.la / 2 - 0.6; x += 0.7) gb.masonry.cyl(P(B.a + x, s * (B.d + 0.2), B.H), P(B.a + x, s * (B.d + 0.2), B.H + 0.9), 0.14, 6, rec0, DS, {});
      for (const gb of [near, mid]) for (const s of [-1, 1]) box(gb.masonry, P(B.a, s * (B.d + 0.2), B.H + 1.0), mul(Al, B.la / 2 + 0.2), [0, 0.12, 0], mul(Fr, 0.25), DS);
    }
    // porticos: the central one pedimented on a podium with steps; the wings' flat with an entablature
    const portico = (a, la, n, ped) => {
      const w0 = blocks[a === 0 ? 0 : 1].d, depth2 = a === 0 ? hw - w0 - 0.2 : Math.min(4.5, hw - dWg - 0.4), Hc = (a === 0 ? Hw + 1.5 : Hw) - Hb - 1.6;
      const st = a === 0 ? 2.6 : 0, pd = depth2 - st;
      for (const gb of LV) box(gb.masonry, P(a, w0 + pd / 2, Hb / 2), mul(Al, la / 2), [0, Hb / 2, 0], mul(Fr, pd / 2), ST);
      for (let i = 0; i < n; i++) column(P(a - la / 2 + 1.0 + i * (la - 2.0) / (n - 1), w0 + pd - 1.0, Hb), Hc, Math.min(0.75, (la - 2) / (n - 1) * 0.16), 'corinthian', Fr, [near, mid, far], 400 + i + a | 0, false);
      for (const gb of LV) box(gb.masonry, P(a, w0 + depth2 / 2, Hb + Hc + 0.8), mul(Al, la / 2), [0, 0.8, 0], mul(Fr, depth2 / 2 + 0.2), DS);
      if (ped) gableAny(P(a, w0 - 0.5, Hb + Hc + 1.6), Fr, depth2 + 0.6, la / 2, Hb + Hc + 1.6, 0.28, [false, true]);
      if (st) for (let k = 0; k < 10; k++) { const y1 = Hb * (10 - k) / 10, wq = w0 + pd + (k + 1) * st / 10; for (const gb of LV) box(gb.masonry, P(a, (w0 + pd + wq) / 2, y1 / 2), mul(Al, la * 0.4), [0, y1 / 2, 0], mul(Fr, (wq - w0 - pd) / 2), DS); }
    };
    portico(0, lc * 0.72, 8, true);
    for (const s of [-1, 1]) portico(s * (lc / 2 + (hl - lc / 2) / 2), Math.min(26, (hl - lc / 2) * 0.4), 6, kb(K, 'wingPediments', hh(6, s, 1) < 0.6));
    // the dome over the central block: a stepped square base, a peristyle drum, an attic, a tall ribbed dome
    const yB = Hw + 1.5, Rd = Math.min(lc, 2 * dc) * 0.34;
    for (const gb of LV) { box(gb.masonry, P(0, 0, yB + 1.2), mul(Al, Rd + 3.5), [0, 1.2, 0], mul(Fr, Rd + 3.5), ST); lathe(gb.masonry, P(0, 0, yB + 2.4), [[Rd + 2.6, 0], [Rd + 2.6, 1.0], [Rd + 2.2, 1.05]], gb === near ? 64 : 24, rec0, DS); }
    domeOnDrum(P(0, 0, yB + 3.4), Rd, { columns: true, windows: Math.round(kv(K, 'drumColumns', Math.max(16, Math.round(Rd * 1.2 / 2) * 2)) / 2) * 2, drumH: Rd * 0.75, attic: Rd * 0.22, rise: kv(K, 'domeRise', 1.3), ribs: 24 });
  } else if (v.recipe === 'obelisk') {
    obelisk(at(0, 0, 0), Math.min(P0.hl, P0.hw) * kv(K, 'height', 9), Math.min(P0.hl, P0.hw) * 0.75);
  } else if (v.recipe === 'pyramid') {
    // a pyramid: a smooth limestone casing with the courses showing where it has been stripped, or a stepped pyramid
    const S = Math.min(P0.hl, P0.hw) * 0.98, stepped = kb(K, 'stepped', hh(1, 1, 7) < 0.3), H = stepped ? S * 1.15 : S * 1.27;
    if (stepped) {
      const n = 6;
      for (let k = 0; k < n; k++) { const s0 = S * (1 - k * 0.14), s1 = s0 - S * 0.04, y = k * H / n, h = H / n; for (const gb of [near, mid, far]) { const B = [at(-s0, -s0, y), at(s0, -s0, y), at(s0, s0, y), at(-s0, s0, y)], T = [at(-s1, -s1, y + h), at(s1, -s1, y + h), at(s1, s1, y + h), at(-s1, s1, y + h)]; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, n0 = norm(cross(sub(B[j], B[i]), sub(T[i], B[i]))), nn = dot(n0, sub(B[i], add(C, [0, y, 0]))) > 0 ? n0 : mul(n0, -1); gb.masonry.poly([B[i], B[j], T[j], T[i]], nn, [[i * 300, y], [i * 300 + 2 * s0, y], [i * 300 + 2 * s0, y + h], [i * 300, y + h]], rec0, ST); } gb.masonry.poly(T, UP, T.map(p => [p[0], p[2] + 4096]), rec0, ST); } }
    } else {
      const apex = at(0, 0, H), B = [at(-S, -S, 0), at(S, -S, 0), at(S, S, 0), at(-S, S, 0)], casing = kv(K, 'casing', 0.2 + hh(2, 2, 2) * 0.15);
      for (const gb of [far, mid]) for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, n0 = norm(cross(sub(B[j], B[i]), sub(apex, B[i]))), nn = dot(n0, sub(B[i], C)) > 0 ? n0 : mul(n0, -1); gb.masonry.poly([B[i], B[j], apex], nn, [[0, 0], [2 * S, 0], [S, Math.hypot(S, H)]], rec0, ST); }
      // near: stepped courses below the casing line, smooth casing above
      const nC = Math.round(H * (1 - casing) / 1.1), yc = H * (1 - casing);
      for (let k = 0; k < nC; k++) {
        const y = k * yc / nC, h = yc / nC, s0 = S * (1 - y / H), s1 = S * (1 - (y + h) / H);
        const pts = (s, yy) => [at(-s, -s, yy), at(s, -s, yy), at(s, s, yy), at(-s, s, yy)], P1 = pts(s0, y + h), P2 = pts(s1, y + h), Pb = pts(s0, y);
        for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, mid3 = mul(add(Pb[i], Pb[j]), 0.5), nn = norm([mid3[0] - C[0], 0, mid3[2] - C[2]]); near.masonry.poly([Pb[i], Pb[j], P1[j], P1[i]], nn, [[i * 300, y], [i * 300 + 2 * s0, y], [i * 300 + 2 * s0, y + h], [i * 300, y + h]], rec0, ST); near.masonry.poly([P1[i], P1[j], P2[j], P2[i]], UP, [P1[i], P1[j], P2[j], P2[i]].map(p => [p[0], p[2] + 4096]), rec0, ST); }
      }
      const sc = S * (1 - yc / H), Bc = [at(-sc, -sc, yc), at(sc, -sc, yc), at(sc, sc, yc), at(-sc, sc, yc)];
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, n0 = norm(cross(sub(Bc[j], Bc[i]), sub(apex, Bc[i]))), nn = dot(n0, sub(Bc[i], C)) > 0 ? n0 : mul(n0, -1); near.masonry.poly([Bc[i], Bc[j], apex], nn, [[0, 0], [2 * sc, 0], [sc, Math.hypot(sc, H - yc)]], rec0, DS); }
    }
  }

  // ---- small monuments shared by recipes -------------------------------------------------------------------------------
  function obelisk(p, h, s) {
    for (const gb of [near, mid, far]) {
      box(gb.masonry, add(p, [0, s * 0.6, 0]), [s * 1.5, 0, 0], [0, s * 0.6, 0], [0, 0, s * 1.5], DS);
      lathe(gb.masonry, add(p, [0, s * 1.2, 0]), [[s * Math.SQRT2, 0], [s * Math.SQRT2 * 0.62, h]], 4, rec0, DS, { ph: Math.PI / 4 });
      lathe(gb.metal, add(p, [0, s * 1.2 + h, 0]), [[s * Math.SQRT2 * 0.62, 0], [0.01, s * 0.9]], 4, rec0, M_.bronze, { ph: Math.PI / 4 });
    }
  }
  function colossus(p, h) { /* a seated king: throne, body, knees, head and headdress */
    const f = mul(A3, -fa), sd = W3, w = h * 0.36;
    for (const gb of [near, mid]) {
      box(gb.masonry, add(p, [0, h * 0.1, 0]), mul(f, w * 1.1), [0, h * 0.1, 0], mul(sd, w * 0.6));
      box(gb.masonry, add(add(p, mul(f, -w * 0.35)), [0, h * 0.42, 0]), mul(f, w * 0.7), [0, h * 0.22, 0], mul(sd, w * 0.55));
      box(gb.masonry, add(add(p, mul(f, w * 0.25)), [0, h * 0.62, 0]), mul(f, w * 0.38), [0, h * 0.1, 0], mul(sd, w * 0.5));
      box(gb.masonry, add(add(p, mul(f, -w * 0.25)), [0, h * 0.72, 0]), mul(f, w * 0.3), [0, h * 0.14, 0], mul(sd, w * 0.4));
      box(gb.masonry, add(add(p, mul(f, -w * 0.25)), [0, h * 0.92, 0]), mul(f, w * 0.22), [0, h * 0.08, 0], mul(sd, w * 0.16));
      lathe(gb.masonry, add(add(p, mul(f, -w * 0.3)), [0, h * 0.86, 0]), [[w * 0.32, 0], [w * 0.28, h * 0.12], [0.01, h * 0.14]], 4, rec0, 2, { ph: Math.PI / 4 });
    }
  }
  function sphinx(p, sd) { /* a ram-headed sphinx on its plinth, facing the avenue */
    const f = mul(W3, sd), s = A3;
    box(near.masonry, add(p, [0, 0.5, 0]), mul(f, 1.0), [0, 0.5, 0], mul(s, 2.0));
    box(near.masonry, add(p, [0, 1.45, 0]), mul(f, 0.6), [0, 0.45, 0], mul(s, 1.5));
    box(near.masonry, add(add(p, mul(s, -1.35)), [0, 2.1, 0]), mul(f, 0.4), [0, 0.45, 0], mul(s, 0.35));
    for (const sg of [-1, 1]) box(near.masonry, add(add(p, add(mul(s, -1.75), mul(f, sg * 0.3))), [0, 1.1, 0]), mul(f, 0.15), [0, 0.12, 0], mul(s, 0.3));
    box(mid.masonry, add(p, [0, 1, 0]), mul(f, 1.0), [0, 1, 0], mul(s, 2.0));
  }
}
