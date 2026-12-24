// imperial.js: Chinese monumental and garden buildings. One roof engine carries them all: a height field over the
// plan whose height grows with the distance in from the eave (a hip or a cone), concave so the slope sweeps up at the
// eaves, with the corners lifted (the upturned eave), an optional clamp that turns it into the lower skirt of a double
// eave; tiles from the roof material, a painted soffit under it, a ridge with end ornaments. Recipes: palacehall
// (marble terraces with balustrades and a stair, a red colonnade, lattice doors, painted bracket sets, single or double
// eaves), templeofheaven (round, three tiers of conical roofs, a gilt finial), citygate (a brick wall block with an
// arched tunnel and a gate tower on top), tulou (a round rammed-earth ring with galleries round a court and a hall in
// it), pavilion (four, six or eight sides, a tented roof), archbridge (stone arches with a humped deck and balustrades),
// paifang (posts, painted beams, little tiled roofs), moongate (a garden wall with a round gateway). Methods only.
import { woodPack, W_, M_, G_ } from './building.js';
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
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const UP = [0, 1, 0], DS = 12, ST = 13, CAIHUA = 15.2;
const uvAuto = (p, n) => Math.abs(n[1]) > 0.7 ? [p[0], p[2] + 4096] : [p[0] * -n[2] + p[2] * n[0], p[1] + 64];
export const IMPERIAL_RECIPES = ['palacehall', 'templeofheaven', 'citygate', 'tulou', 'pavilion', 'archbridge', 'paifang', 'moongate'];

export function imperialRecipe(v, x) {
  const { out, rec0, hh, P0, THREE, frontN } = x, K = x.K || {}, near = out[0], mid = out[1], far = out[2], LV = [near, mid, far], y0 = v.y0;
  const A3 = [P0.ax[0], 0, P0.ax[1]], W3 = [P0.aw[0], 0, P0.aw[1]], C = [P0.c[0], y0, P0.c[1]], hl = P0.hl, hw = P0.hw;
  const fs = Math.sign(P0.aw[0] * frontN[0] + P0.aw[1] * frontN[1]) || 1, Fo = mul(W3, fs);
  const at = (a, w, y = 0) => add(C, add(add(mul(A3, a), mul(W3, w)), [0, y, 0]));
  const box = (gb, c, ex, ey, ez, kind = DS) => gb.box(c, ex, ey, ez, rec0, kind, uvAuto, null);
  const bx = (sets, c, ha, hy, hw2, kind = DS, key = 'masonry') => { for (const gb of sets) box(gb[key], add(c, [0, hy, 0]), mul(A3, ha), [0, hy, 0], mul(W3, hw2), kind); };
  const RED = woodPack(W_.painted, 0.6, 3), LAT = woodPack(W_.lattice, 1.2, 2.4);
  const cut = (S, o, sets = LV) => sets.forEach(gb => shellCut(gb, THREE, S, { rec: rec0, lod: LV.indexOf(gb), ...o }));

  // ---- the roof: a height field over a rectangle (ha × hw2 half sizes, overhang included) or a circle (round: true) ---
  // rise at the ridge, profile exponent (concave), corner upturn, clamp: the band width that is kept (a skirt roof)
  const roof = (c, ha, hw2, rise, { up = 0.8, pow = 1.7, band = Infinity, round = false, sides = 0, soffit = true, sets = LV } = {}) => {
    const reach = round ? ha : hw2, nA = round ? 48 : 26, nB = round ? 14 : 18;
    const H = (dn, cornerK) => { const t = clamp(Math.min(dn, band) / reach, 0, 1); return rise * Math.pow(t, pow) * (band < Infinity ? 1 : 1) + up * cornerK; };
    for (const gb of sets) {
      const step = gb === far ? 2 : 1, rows = [], under = [];
      if (round) {
        const tMax = band < Infinity ? Math.min(1, band / ha) : 1; /* a skirt or ring roof stops at its band */
        for (let i = 0; i <= nB; i += step) { const t = i / nB * tMax, rr = ha * (1 - t), r1 = [], r2 = [];
          for (let j = 0; j < nA; j += step) { const a = j * 2 * Math.PI / nA, poly = sides ? Math.cos(Math.PI / sides) / Math.cos(((a % (2 * Math.PI / sides)) + 2 * Math.PI / sides) % (2 * Math.PI / sides) - Math.PI / sides) : 1, cornerK = sides ? Math.pow(Math.max(0, poly - Math.cos(Math.PI / sides)) / (1 - Math.cos(Math.PI / sides) + 1e-6), 3) * (1 - t) : 0;
            const p = add(c, [Math.cos(a) * rr * poly, H(ha - rr, cornerK), Math.sin(a) * rr * poly]); r1.push(p); r2.push(add(p, [0, -0.22, 0])); }
          rows.push(r1); under.push(r2); }
        loft(gb.roof, rows, rec0, 0, { orient: () => UP }); if (soffit && gb !== far) loft(gb.wood, under, rec0, RED, { orient: () => [0, -1, 0] });
      } else {
        for (let i = 0; i <= nB; i += step) { const r1 = [], r2 = [];
          for (let j = 0; j <= nA; j += step) { const sa = -1 + 2 * j / nA, sw = -1 + 2 * i / nB, p0 = add(c, add(mul(A3, sa * ha), mul(W3, sw * hw2)));
            const dn = Math.min(ha * (1 - Math.abs(sa)), hw2 * (1 - Math.abs(sw))), cornerK = Math.pow(Math.abs(sa), 6) * Math.pow(Math.abs(sw), 6);
            const p = add(p0, [0, H(dn, cornerK), 0]); r1.push(p); r2.push(add(p, [0, -0.22, 0])); }
          rows.push(r1); under.push(r2); }
        loft(gb.roof, rows, rec0, 0, { open: true, orient: () => UP }); if (soffit && gb !== far) loft(gb.wood, under, rec0, RED, { open: true, orient: () => [0, -1, 0] });
      }
    }
    // ridge and end ornaments (rectangle only, full roofs only)
    if (!round && band === Infinity) { const rl = Math.max(0.5, ha - hw2), r0 = add(c, add(mul(A3, -rl), [0, rise + 0.2, 0])), r1 = add(c, add(mul(A3, rl), [0, rise + 0.2, 0]));
      for (const gb of [near, mid]) { gb.roof.beam(r0, r1, 0.3, 0.35, rec0, 0, uvAuto, UP); for (const e of [r0, r1]) box(gb.roof, add(e, [0, 0.6, 0]), mul(A3, 0.35), [0, 0.6, 0], mul(W3, 0.3), 0); } }
    return rise;
  };
  // a ring of painted bracket sets (dougong) under an eave: stacked blocks stepping outward
  const brackets = (c, ha, hw2, y, step = 1.4) => {
    for (const [o2, l2, off, s2] of [[W3, ha, hw2, A3], [mul(W3, -1), ha, hw2, A3], [A3, hw2, ha, W3], [mul(A3, -1), hw2, ha, W3]]) {
      const n = Math.max(2, Math.round(2 * l2 / step));
      for (let k = 0; k <= n; k++) { const q = add(c, add(add(mul(o2, off), mul(s2, -l2 + k * 2 * l2 / n)), [0, y, 0]));
        for (let t = 0; t < 3; t++) box(near.masonry, add(q, add(mul(o2, 0.15 + t * 0.22), [0, 0.12 + t * 0.24, 0])), mul(o2, 0.2 + t * 0.12), [0, 0.12, 0], mul(s2, 0.22 + t * 0.06), CAIHUA); }
      box(mid.masonry, add(c, add(mul(o2, off + 0.4), [0, y + 0.4, 0])), mul(o2, 0.45), [0, 0.4, 0], mul(s2, l2), CAIHUA);
    }
  };
  // a stepped marble terrace with balustrades; a stair (and the carved ramp) up the front
  const terrace = (c, ha, hw2, n, h) => {
    let y = 0;
    for (let k = 0; k < n; k++) { const a2 = ha - k * 1.8, w2 = hw2 - k * 1.8; bx(LV, add(c, [0, y, 0]), a2, h / 2, w2, DS); y += h;
      if (near) for (const [o2, l2, off, s2] of [[W3, a2, w2, A3], [mul(W3, -1), a2, w2, A3], [A3, w2, a2, W3], [mul(A3, -1), w2, a2, W3]]) { const nP = Math.round(2 * l2 / 1.6); for (let i = 0; i <= nP; i++) { const q = add(c, add(add(mul(o2, off - 0.25), mul(s2, -l2 + i * 2 * l2 / nP)), [0, y, 0])); box(near.masonry, add(q, [0, 0.55, 0]), mul(o2, 0.13), [0, 0.55, 0], mul(s2, 0.13), DS); box(near.masonry, add(q, [0, 1.25, 0]), mul(o2, 0.16), [0, 0.15, 0], mul(s2, 0.16), DS); } box(near.masonry, add(c, add(mul(o2, off - 0.25), [0, y + 0.85, 0])), mul(o2, 0.07), [0, 0.06, 0], mul(s2, l2), DS); } }
    // the stair up the front (with a carved ramp in the middle)
    const sw = Math.min(ha * 0.25, 6), run = y * 1.8, nS = Math.round(y / 0.18);
    for (let i = 0; i < nS; i++) { const t = i / nS; for (const gb of [near, mid]) box(gb.masonry, add(c, add(mul(Fo, hw2 + run * (1 - t) - run / nS / 2), [0, t * y + y / nS / 2, 0])), mul(A3, sw), [0, y / nS / 2 + t * y / 2 * 0, 0], mul(Fo, run / nS / 2 + 0.01), DS); }
    for (const gb of LV) { const b0 = add(c, add(mul(Fo, hw2 + run), [0, 0.2, 0])), t0 = add(c, add(mul(Fo, hw2), [0, y + 0.1, 0])); gb.masonry.beam(b0, t0, sw * 0.35, 0.25, rec0, CAIHUA, uvAuto, UP); }
    return y;
  };
  // a hall body: red columns round the front, red walls, lattice doors on the front; returns the eave height
  const hallBody = (c, ha, hw2, H, colStep = 3.2) => {
    bx(LV, c, ha - 1.2, H / 2, hw2 - 1.2, 1);
    for (const gb of [near, mid]) { const nb = Math.max(2, Math.round(2 * (ha - 1.2) / colStep)); for (let k = 0; k < nb; k++) { const a = -(ha - 1.2) + (k + 0.5) * 2 * (ha - 1.2) / nb, q = add(c, add(add(mul(A3, a), mul(Fo, hw2 - 1.2 + 0.02)), [0, 0.05, 0])); gb.wood.poly([add(q, mul(A3, -colStep * 0.38)), add(q, mul(A3, colStep * 0.38)), add(add(q, mul(A3, colStep * 0.38)), [0, H * 0.82, 0]), add(add(q, mul(A3, -colStep * 0.38)), [0, H * 0.82, 0])], Fo, [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, LAT); } }
    for (const [o2, l2, off, s2] of [[W3, ha, hw2, A3], [mul(W3, -1), ha, hw2, A3], [A3, hw2, ha, W3], [mul(A3, -1), hw2, ha, W3]]) { const n = Math.max(2, Math.round(2 * l2 / colStep)); for (let k = 0; k <= n; k++) { const q = add(c, add(mul(o2, off - 0.4), mul(s2, -l2 + 0.4 + k * (2 * l2 - 0.8) / n))); for (const gb of [near, mid]) gb.wood.cyl(q, add(q, [0, H, 0]), 0.32, gb === near ? 12 : 6, rec0, RED, { caps: true }); } }
    for (const gb of LV) box(gb.wood, add(c, [0, H + 0.35, 0]), mul(A3, ha), [0, 0.35, 0], mul(W3, hw2), woodPack(W_.painted, 3, 0.7));
    bx([near, mid], add(c, [0, H + 0.7, 0]), ha - 0.3, 0.3, hw2 - 0.3, CAIHUA);
    return H + 1.3;
  };

  if (v.recipe === 'palacehall') {
    // a hall of state: one to three marble terraces, a colonnaded hall, brackets, single or double hip roofs (yellow)
    const nT = Math.round(kv(K, 'hallTerraces', 2 + Math.floor(hh(1, 1, 1) * 1.99))), dbl = kb(K, 'doubleEave', hh(1, 2, 1) < 0.65);
    const yT = terrace(C, hl * 0.98, hw * 0.98 - 4, nT, 1.6);
    const ha = hl * 0.98 - nT * 1.8 - 1.5, hw2 = hw * 0.98 - 4 - nT * 1.8 - 1.5, H = kv(K, 'hallHeight', Math.min(10, hw2 * 0.7)), c = add(C, [0, yT, 0]);
    const ye = hallBody(c, ha, hw2, H);
    if (near) brackets(c, ha, hw2, ye - 0.6);
    const ov = 2.6, rise = (hw2 + ov) * kv(K, 'roofSweep', 0.55);
    if (dbl) { roof(add(c, [0, ye, 0]), ha + ov, hw2 + ov, rise * 0.55, { band: 3.5, up: 0.7 }); bx(LV, add(c, [0, ye + rise * 0.3, 0]), ha - 2.2, 1.6, hw2 - 2.2, 1); brackets(c, ha - 2.4, hw2 - 2.4, ye + rise * 0.3 + 2.2); roof(add(c, [0, ye + rise * 0.3 + 3.4, 0]), ha - 2.2 + ov, hw2 - 2.2 + ov, (hw2 - 2.2 + ov) * kv(K, 'roofSweep', 0.55), { up: 0.8 }); }
    else roof(add(c, [0, ye, 0]), ha + ov, hw2 + ov, rise, { up: 0.9 });
    return;
  }
  if (v.recipe === 'templeofheaven') {
    // a round hall on three round marble terraces, three conical tiers of blue tiles, a gilded finial
    const R = Math.min(hl, hw) * 0.95, nT = Math.round(kv(K, 'tiers', 3));
    let y = 0;
    for (let k = 0; k < 3; k++) { const r = R * (1 - k * 0.12); for (const gb of LV) lathe(gb.masonry, add(C, [0, y, 0]), [[r, 0], [r, 1.7], [0.05, 1.7]], gb === near ? 48 : 20, rec0, DS); if (near) { const n = Math.round(2 * Math.PI * r / 1.6); for (let i = 0; i < n; i++) { const a = i * 2 * Math.PI / n, q = add(C, [Math.cos(a) * (r - 0.3), y + 1.7, Math.sin(a) * (r - 0.3)]); box(near.masonry, add(q, [0, 0.55, 0]), [0.13, 0, 0], [0, 0.55, 0], [0, 0, 0.13], DS); } } y += 1.7; }
    const rH = R * 0.42, c = add(C, [0, y, 0]);
    for (const gb of LV) lathe(gb.masonry, c, [[rH, 0], [rH, 5.5]], gb === near ? 40 : 16, rec0, 1);
    for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12, q = add(c, [Math.cos(a) * (rH + 0.3), 0, Math.sin(a) * (rH + 0.3)]); for (const gb of [near, mid]) gb.wood.cyl(q, add(q, [0, 5.5, 0]), 0.3, 8, rec0, RED, { caps: true }); }
    let yy = 5.5, r = rH + 2.8;
    for (let k = 0; k < nT; k++) { const last = k === nT - 1, rise = last ? r * 0.7 : r * 0.32; roof(add(c, [0, yy, 0]), r, r, rise, { round: true, up: 0, pow: 1.5, band: last ? Infinity : r * 0.6 });
      if (!last) { const r2 = r * 0.72; for (const gb of LV) lathe(gb.wood, add(c, [0, yy + rise * 0.8, 0]), [[r2 - 1.2, 0], [r2 - 1.2, 3.2]], gb === near ? 40 : 16, rec0, RED); yy += rise * 0.8 + 3.2; r = r2 + 1.4; }
      else { yy += rise; } }
    for (const gb of [near, mid]) { lathe(gb.metal, add(c, [0, yy - 0.3, 0]), [[0.6, 0], [0.9, 0.6], [0.3, 1.4], [0.6, 2.0], [0.05, 3.2]], 12, rec0, M_.bronze); }
    return;
  }
  if (v.recipe === 'citygate') {
    // a battered brick wall block pierced by an arched tunnel, crenels along its top, a two-eave gate tower on it
    const H = kv(K, 'wallHeight', 12), dep = hw * 2, U = A3, o2 = Fo;
    for (const s of [1, -1]) { const oo = mul(o2, s), p0 = sub(add(C, mul(oo, hw)), mul(norm(crs(UP, oo)), hl)); cut((u, vv) => add(add(p0, mul(norm(crs(UP, oo)), u)), [0, vv, 0]), { u0: 0, u1: 2 * hl, v0: 0, v1: H, du: 99, dv: 99, kind: 0, ref: () => oo, holes: [{ u: hl, v: 0, w: Math.min(7, hl * 0.3), h: Math.min(9, H * 0.7), shape: 'round', depth: s > 0 ? dep : 0.05, pane: false, back: false, frame: 0.4, frameKind: DS }] }); }
    for (const s of [-1, 1]) bx(LV, add(C, mul(A3, s * (Math.min(7, hl * 0.3) / 2 + (hl - Math.min(7, hl * 0.3) / 2) / 2))), (hl - Math.min(7, hl * 0.3) / 2) / 2 - 0.1, H / 2 - 0.05, hw - 0.1, 0);
    bx(LV, add(C, [0, Math.min(9, H * 0.7), 0]), Math.min(7, hl * 0.3) / 2 + 0.1, (H - Math.min(9, H * 0.7)) / 2, hw - 0.1, 0);
    for (const gb of LV) box(gb.masonry, add(C, [0, H + 0.1, 0]), mul(A3, hl), [0, 0.1, 0], mul(W3, hw), 0);
    if (near) for (const s of [-1, 1]) { const n = Math.round(2 * hl / 1.8); for (let i = 0; i < n; i++) box(near.masonry, add(C, add(add(mul(A3, -hl + (i + 0.5) * 2 * hl / n), mul(W3, s * (hw - 0.3))), [0, H + 0.8, 0])), mul(A3, 0.55), [0, 0.6, 0], mul(W3, 0.3), 0); }
    const tc = add(C, [0, H + 0.2, 0]), ta = hl * 0.62, tw = hw * 0.62, ye = hallBody(tc, ta, tw, kv(K, 'towerHeight', 7));
    roof(add(tc, [0, ye, 0]), ta + 2, tw + 2, (tw + 2) * 0.32, { band: 3, up: 0.6 }); bx(LV, add(tc, [0, ye + 1.4, 0]), ta - 2, 1.8, tw - 2, 1);
    roof(add(tc, [0, ye + 4.6, 0]), ta, tw, tw * 0.55, { up: 0.8 });
    return;
  }
  if (v.recipe === 'tulou') {
    // a Hakka round house: a rammed-earth ring wall with small high windows, inside it three or four floors of timber
    // galleries round a court, a ring roof of grey tiles, an ancestral hall in the middle, one gateway
    const R = Math.min(hl, hw) * 0.96, nF = Math.round(kv(K, 'floors', 4)), fH = 2.9, Hw = nF * fH, rIn = R * kv(K, 'court', 0.55), cu = 2 * Math.PI * R;
    const holes = [{ u: cu * 0.25, v: 0, w: 2.4, h: 3.2, shape: 'rect', depth: 1.6, pane: false, back: false, frame: 0.3, frameKind: DS }];
    for (let f = 2; f < nF; f++) for (let k = 0; k < Math.round(cu / 5); k++) holes.push({ u: (k + 0.5) * cu / Math.round(cu / 5), v: f * fH + 1.0, w: 0.6, h: 0.8, shape: 'rect', depth: 1.6, glass: G_.plain, seed: f * 31 + k });
    cut(drumS(C, R, Math.atan2(Fo[2], Fo[0]) - cu * 0.25 / R), { u0: 0, u1: cu, v0: 0, v1: Hw, du: 1.6, dv: 2.2, holes, kind: 0, ref: p => sub(p, [C[0], p[1], C[2]]) });
    for (const gb of LV) lathe(gb.masonry, C, [[R - 1.6, Hw], [R - 1.6, 0]], gb === near ? 64 : 24, rec0, 0, { inside: true });
    // galleries: floors, posts and rails facing the court, room fronts of boards and lattice
    for (let f = 0; f < nF; f++) { const y = f * fH;
      for (const gb of LV) lathe(gb.wood, C, [[R - 1.6, y + fH - 0.15], [rIn, y + fH - 0.15]], gb === near ? 64 : 24, rec0, woodPack(W_.plank, 3, 1));
      for (const gb of [near, mid]) lathe(gb.wood, C, [[rIn + 1.6, y + fH - 0.15], [rIn + 1.6, y]], gb === near ? 64 : 24, rec0, woodPack(W_.lattice, 2, fH), { inside: true });
      if (near && f > 0) { const n = Math.round(2 * Math.PI * rIn / 2.2); for (let i = 0; i < n; i++) { const a = i * 2 * Math.PI / n, q = add(C, [Math.cos(a) * rIn, y, Math.sin(a) * rIn]); near.wood.cyl(q, add(q, [0, fH, 0]), 0.1, 6, rec0, woodPack(W_.raw, 0.2, 3), {}); } lathe(near.wood, add(C, [0, y + 1.0, 0]), [[rIn, 0], [rIn, 0.08]], 64, rec0, woodPack(W_.raw, 0.2, 0.1), { inside: true }); } }
    roof(add(C, [0, Hw, 0]), R + 1.2, R + 1.2, (R - rIn) * 0.42, { round: true, band: R - rIn + 2.2, up: 0, pow: 1.1 });
    for (const gb of LV) gb.paving.poly(Array.from({ length: 32 }, (_, k) => add(C, [Math.cos(-k * Math.PI / 16) * rIn, 0.05, Math.sin(-k * Math.PI / 16) * rIn])), UP, Array.from({ length: 32 }, (_, k) => [k, 0]), rec0, 2);
    const hc = C; bx(LV, hc, rIn * 0.35, 2.4, rIn * 0.25, 1); roof(add(hc, [0, 4.8, 0]), rIn * 0.35 + 1.2, rIn * 0.25 + 1.2, (rIn * 0.25 + 1.2) * 0.5, { up: 0.4 });
    return;
  }
  if (v.recipe === 'pavilion') {
    // a garden pavilion on a low plinth: posts on a polygon, benches between them, a tented roof with lifted corners
    const sides = [4, 6, 8][Math.round(kv(K, 'sides', 1))] || 6, R = Math.min(hl, hw) * 0.85, Hp = 3.4, dbl = kb(K, 'doubleEave', false);
    for (const gb of LV) lathe(gb.masonry, C, [[R + 0.8, 0], [R + 0.8, 0.6], [0.05, 0.6]], sides, rec0, DS, { ph: Math.PI / sides });
    for (let k = 0; k < sides; k++) { const a = (k + 0.5) * 2 * Math.PI / sides, q = add(C, [Math.cos(a) * R, 0.6, Math.sin(a) * R]); for (const gb of [near, mid]) gb.wood.cyl(q, add(q, [0, Hp, 0]), 0.16, 10, rec0, RED, { caps: true });
      const a2 = (k + 1.5) * 2 * Math.PI / sides, q2 = add(C, [Math.cos(a2) * R, 0.6, Math.sin(a2) * R]); if (k % sides !== 0) for (const gb of [near]) gb.wood.beam(add(q, [0, 0.5, 0]), add(q2, [0, 0.5, 0]), 0.22, 0.05, rec0, RED, uvAuto, UP); for (const gb of [near, mid]) gb.wood.beam(add(q, [0, Hp - 0.3, 0]), add(q2, [0, Hp - 0.3, 0]), 0.12, 0.3, rec0, woodPack(W_.painted, 2, 0.6), uvAuto, UP); }
    const y = 0.6 + Hp;
    if (dbl) { roof(add(C, [0, y, 0]), R + 1.6, R + 1.6, R * 0.35, { round: true, sides, up: 0.7, band: R * 0.6 }); for (const gb of LV) lathe(gb.wood, add(C, [0, y + R * 0.3, 0]), [[R * 0.6, 0], [R * 0.6, 1.2]], sides, rec0, RED, { ph: Math.PI / sides }); roof(add(C, [0, y + R * 0.3 + 1.2, 0]), R * 0.6 + 1.2, R * 0.6 + 1.2, R * 0.9, { round: true, sides, up: 0.6 }); }
    else roof(add(C, [0, y, 0]), R + 1.6, R + 1.6, R * 1.1, { round: true, sides, up: 0.8 });
    for (const gb of [near, mid]) lathe(gb.metal, add(C, [0, y + (dbl ? R * 0.3 + 1.2 + R * 0.9 : R * 1.1), 0]), [[0.35, 0], [0.45, 0.3], [0.05, 1.1]], 10, rec0, M_.bronze);
    return;
  }
  if (v.recipe === 'archbridge') {
    // stone arches carrying a humped deck, balustrades of posts and panels, steps at the ends
    const n = [1, 3, 5][Math.round(kv(K, 'arches', 0))] || 1, L = 2 * hl, rise = kv(K, 'rise', 0.22) * L, w2 = Math.min(hw, 3.5), span = L * (n === 1 ? 0.62 : 0.8) / n;
    const deckY = a => rise * Math.cos(Math.PI * clamp(a / hl, -1, 1) / 2) ** 1.4 + 0.6;
    const prof = []; for (let i = 0; i <= 40; i++) { const a = -hl + 2 * hl * i / 40; prof.push([a, deckY(a)]); }
    const spans = []; for (let k = 0; k < n; k++) { const c0 = -L * (n === 1 ? 0.31 : 0.4) + (k + 0.5) * span; spans.push([c0 - span * 0.42, c0 + span * 0.42]); }
    for (const s of [-1, 1]) {
      // the spandrel walls: outline of the deck above, the arches cut out (as strips between arches, triangulated)
      const outline = [[-hl, -0.6]]; for (const [a0, a1] of spans) { outline.push([a0, -0.6]); for (let i = 0; i <= 16; i++) { const t = Math.PI - Math.PI * i / 16, r = (a1 - a0) / 2; outline.push([(a0 + a1) / 2 + Math.cos(t) * r, Math.sin(t) * r * Math.min(1, (deckY((a0 + a1) / 2) - 0.8) / r)]); } outline.push([a1, -0.6]); }
      outline.push([hl, -0.6]); for (let i = 40; i >= 0; i--) outline.push(prof[i]);
      const tr = THREE.ShapeUtils.triangulateShape(outline.map(p => new THREE.Vector2(p[0], p[1])), []), P = p => at(p[0], s * w2, p[1]);
      for (const gb of LV) for (const t of tr) gb.masonry.poly(t.map(i => P(outline[i])), mul(W3, s), t.map(i => [outline[i][0], outline[i][1] + 64]), rec0, DS); }
    for (const [a0, a1] of spans) { const r = (a1 - a0) / 2, cy = Math.min(1, (deckY((a0 + a1) / 2) - 0.8) / r); for (const gb of [near, mid]) { const rings = []; for (const s of [-1, 1]) rings.push(Array.from({ length: 17 }, (_, i) => { const t = Math.PI * i / 16; return at((a0 + a1) / 2 + Math.cos(t) * r, s * w2, Math.sin(t) * r * cy); })); loft(gb.masonry, rings, rec0, DS, { open: true, orient: (i, j, p) => sub(at((a0 + a1) / 2, 0, -1), p) }); } }
    for (const gb of LV) { const top = prof.map(([a, y]) => at(a, -w2, y)), top2 = prof.map(([a, y]) => at(a, w2, y)); loft(gb.paving, [top, top2], rec0, 2, { open: true, orient: () => UP }); }
    if (near) for (const s of [-1, 1]) { for (let i = 0; i < prof.length; i += 2) { const [a, y] = prof[i]; box(near.masonry, at(a, s * (w2 - 0.15), y + 0.55), mul(A3, 0.12), [0, 0.55, 0], mul(W3, 0.12), DS); } for (let i = 1; i < prof.length; i++) near.masonry.beam(at(prof[i - 1][0], s * (w2 - 0.15), prof[i - 1][1] + 0.85), at(prof[i][0], s * (w2 - 0.15), prof[i][1] + 0.85), 0.05, 0.2, rec0, DS, uvAuto, W3); }
    return;
  }
  if (v.recipe === 'paifang') {
    // a memorial archway: posts on plinths, painted beams, a little tiled roof over every bay (the middle one higher)
    const n = [3, 5][Math.round(kv(K, 'bays', 0))] || 3, Wd = 2 * hl, H = kv(K, 'height', 7), bw2 = Wd / n;
    for (let k = 0; k <= n; k++) { const a = -hl + k * bw2, q = at(a, 0); for (const gb of LV) box(gb.masonry, add(q, [0, 0.6, 0]), mul(A3, 0.55), [0, 0.6, 0], mul(W3, 0.7), DS); for (const gb of [near, mid]) gb.wood.cyl(add(q, [0, 1.2, 0]), add(q, [0, H, 0]), 0.3, 10, rec0, RED, { caps: true }); }
    for (let k = 0; k < n; k++) { const ac = -hl + (k + 0.5) * bw2, mid2 = k === (n - 1) / 2, yb = mid2 ? H + 0.4 : H - 0.6;
      for (const gb of LV) box(gb.masonry, at(ac, 0, yb - 0.9), mul(A3, bw2 / 2), [0, 0.5, 0], mul(W3, 0.25), CAIHUA);
      roof(at(ac, 0, yb), bw2 / 2 + 0.5, 0.9, 0.9, { up: 0.35, pow: 1.4 }); }
    return;
  }
  if (v.recipe === 'moongate') {
    // a whitewashed garden wall with a round gateway, a tiled coping, a leak window or two
    const H = kv(K, 'wallHeight', 3.2), D2 = Math.min(3.0, H * 0.85), L = 2 * hl, U = A3, p0 = sub(C, mul(U, hl)), o2 = Fo;
    for (const s of [1, -1]) { const oo = mul(o2, s), Un = mul(U, s), q0 = s > 0 ? add(p0, mul(o2, 0.25)) : add(add(p0, mul(U, L)), mul(o2, -0.25));
      cut((u, vv) => add(add(q0, mul(Un, u)), [0, vv, 0]), { u0: 0, u1: L, v0: 0, v1: H, du: 99, dv: 99, kind: 1, ref: () => oo, holes: [{ u: L / 2, v: 0.25, w: D2, h: D2, shape: 'oculus', depth: s > 0 ? 0.5 : 0.01, pane: false, back: false, frame: 0.12, frameKind: DS }, ...[0.18, 0.82].map(t => ({ u: L * t, v: H * 0.45, w: 0.9, h: 0.9, shape: 'oculus', depth: s > 0 ? 0.5 : 0.01, screen: W_.lattice }))] }); }
    roof(at(0, 0, H), hl + 0.3, 0.6, 0.35, { up: 0.15, pow: 1.2 });
    return;
  }
}
