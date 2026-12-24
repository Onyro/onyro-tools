// water.js: building on and over water. Stilt houses are a massing of the grammar (building.js, 'stilts'); here are the
// pieces that float or stand in the water: a boardwalk on piles, a houseboat (a hull with a cabin), a gondola, a set
// of striped mooring poles, and an offshore oil platform (a lattice jacket, a deck of modules, a derrick, a crane,
// a flare boom, a helideck). Water sits 1.6 m below the street, as the canals draw it. Methods only.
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
const UP = [0, 1, 0], WATER = -1.6;
const uvAuto = (p, n) => Math.abs(n[1]) > 0.7 ? [p[0], p[2] + 4096] : [p[0] * -n[2] + p[2] * n[0], p[1] + 64];
export const WATER_RECIPES = ['boardwalk', 'houseboat', 'gondola', 'mooring', 'oilrig'];

export function waterRecipe(v, x) {
  const { out, rec0, hh, P0, frontN } = x, K = x.K || {}, near = out[0], mid = out[1], far = out[2], LV = [near, mid, far], y0 = v.y0;
  const G = (px, pz) => (x.groundAt ? x.groundAt(px, pz) : y0);
  const A3 = [P0.ax[0], 0, P0.ax[1]], W3 = [P0.aw[0], 0, P0.aw[1]], C = [P0.c[0], y0, P0.c[1]], hl = P0.hl, hw = P0.hw;
  const at = (a, w, y = 0) => add(C, add(add(mul(A3, a), mul(W3, w)), [0, y, 0]));
  const plank = (l, w) => woodPack(W_.plank, Math.min(3.1, l), Math.min(3.1, w));
  const rawW = woodPack(W_.raw, 0.3, 3);
  const box = (gb, c, ex, ey, ez, kind) => gb.box(c, ex, ey, ez, rec0, kind, uvAuto, null);
  const line = (a, b, r, sets, kind = M_.dark) => { for (const gb of sets) gb.metal.cyl(a, b, r, gb === near ? 6 : 3, rec0, kind, {}); };
  const wl = y0 + WATER;

  if (v.recipe === 'boardwalk') {
    // planks on cross-beams on pairs of piles, a handrail on one side
    const yD = y0 + 0.15, n = Math.max(2, Math.round(hl * 2 / 2.5));
    for (const gb of LV) box(gb.wood, at(0, 0, 0.15 - 0.06), mul(A3, hl), [0, 0.06, 0], mul(W3, hw), plank(2 * hl, 2 * hw));
    for (let i = 0; i <= n; i++) { const a = -hl + 0.15 + i * (2 * hl - 0.3) / n; for (const s of [-1, 1]) for (const gb of [near, mid]) gb.wood.cyl(at(a, s * (hw - 0.15), WATER - 2.5), at(a, s * (hw - 0.15), 0.05), 0.12, 6, rec0, rawW, { caps: true }); for (const gb of [near]) box(gb.wood, at(a, 0, -0.05), mul(A3, 0.08), [0, 0.08, 0], mul(W3, hw), rawW); if (i % 2 === 0 && kb(K, 'railing', true)) near.wood.cyl(at(a, hw - 0.15, 0.1), at(a, hw - 0.15, 1.1), 0.05, 4, rec0, rawW, {}); }
    if (kb(K, 'railing', true)) near.wood.beam(at(-hl, hw - 0.15, 1.1), at(hl, hw - 0.15, 1.1), 0.05, 0.04, rec0, rawW);
    void yD;
    return;
  }
  if (v.recipe === 'houseboat' || v.recipe === 'gondola') {
    // a hull lofted from sections (flat bottom, flared sides, raised ends); a cabin with windows and a roof (houseboat);
    // a gondola: long, black, its ends curling up, a ferro at the bow
    const gon = v.recipe === 'gondola', L = hl * 2, B = hw * 2 * (gon ? 0.95 : 0.9), D = gon ? 0.6 : 1.4, n = 14, rings = [];
    for (let i = 0; i <= n; i++) { const t = i / n, a = -hl + t * L, e = Math.abs(t - 0.5) * 2, half = B / 2 * (gon ? Math.pow(1 - e, 0.55) * 0.9 + 0.04 : Math.min(1, (1 - Math.pow(e, 4)) * 1.15)), rise = gon ? Math.pow(e, 3) * 1.2 : Math.pow(e, 6) * 0.4;
      rings.push([at(a, -half, WATER - 0.3 + rise), at(a, -half * 1.05, WATER + D * 0.7 + rise * 1.2), at(a, half * 1.05, WATER + D * 0.7 + rise * 1.2), at(a, half, WATER - 0.3 + rise)]); }
    const sides = [0, 1, 2, 3].map(k => rings.map(r => r[k]));
    for (const gb of LV) { const kind = gon ? M_.dark : M_.white, key = 'metal'; loft(gb[key], [sides[0], sides[1]], rec0, kind, { open: true, swap: true, orient: () => mul(W3, -1) }); loft(gb[key], [sides[3], sides[2]], rec0, kind, { open: true, swap: true, orient: () => W3 }); loft(gb.wood, [sides[1], sides[2]], rec0, plank(L, B), { open: true, swap: true, orient: () => UP }); }
    if (gon) { for (const gb of [near, mid]) { gb.metal.beam(add(rings.at(-1)[1], [0, 0, 0]), add(add(rings.at(-1)[1], mul(A3, 0.4)), [0, 0.7, 0]), 0.04, 0.25, rec0, M_.white, undefined, W3); box(gb.wood, at(-hl * 0.2, 0, WATER + 0.75), mul(A3, 0.5), [0, 0.2, 0], mul(W3, B * 0.3), woodPack(W_.painted, 1, 0.4)); } near.wood.cyl(at(-hl + 0.6, B * 0.25, WATER + 0.7), at(-hl + 1.4, B * 0.25, WATER + 2.6), 0.04, 4, rec0, rawW, {}); return; }
    // the cabin
    const cl = hl * kv(K, 'cabin', 0.7), cw = B / 2 * 0.86, ch = 2.3, cy = WATER + D * 0.7;
    for (const gb of LV) box(gb.wood, at(-hl * 0.1, 0, cy + ch / 2), mul(A3, cl), [0, ch / 2, 0], mul(W3, cw), woodPack(W_.painted, 3, ch));
    for (const s of [-1, 1]) for (let k = 0; k < Math.round(cl / 1.4); k++) { const a = -hl * 0.1 - cl + 0.8 + k * (2 * cl - 1.6) / Math.max(1, Math.round(cl / 1.4) - 1), q = at(a, s * (cw + 0.02), cy + ch * 0.6); for (const gb of [near, mid]) gb.glass.poly([add(q, add(mul(A3, -0.45), [0, -0.4, 0])), add(q, add(mul(A3, 0.45), [0, -0.4, 0])), add(q, add(mul(A3, 0.45), [0, 0.4, 0])), add(q, add(mul(A3, -0.45), [0, 0.4, 0]))], mul(W3, s), [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, glassPack(hh(k, s, 2), 0.9, 0.8, G_.glass)); }
    for (const gb of LV) for (const s of [-1, 1]) gb.roof.poly([at(-hl * 0.1 - cl - 0.3, s * (cw + 0.3), cy + ch), at(-hl * 0.1 + cl + 0.3, s * (cw + 0.3), cy + ch), at(-hl * 0.1 + cl + 0.3, 0, cy + ch + 0.6), at(-hl * 0.1 - cl - 0.3, 0, cy + ch + 0.6)], norm(add(mul(W3, s * 0.6), UP)), [[0, 0], [2 * cl, 0], [2 * cl, cw], [0, cw]], rec0, 0);
    for (const gb of [near, mid]) for (const s of [-1, 1]) { const t = [at(-hl * 0.1 + s * cl, -cw, cy + ch), at(-hl * 0.1 + s * cl, cw, cy + ch), at(-hl * 0.1 + s * cl, 0, cy + ch + 0.6)]; gb.wood.poly(t, mul(A3, s), [[0, 0], [1, 0], [0.5, 1]], rec0, woodPack(W_.painted, 2, 1)); }
    near.metal.cyl(at(hl * 0.55, cw * 0.6, cy + ch), at(hl * 0.55, cw * 0.6, cy + ch + 1.2), 0.08, 6, rec0, M_.dark, { caps: true });
    return;
  }
  if (v.recipe === 'mooring') {
    // a cluster of mooring poles, painted in bands, leaning a little
    const n = Math.round(kv(K, 'poles', 3 + Math.floor(hh(1, 1, 1) * 3)));
    for (let k = 0; k < n; k++) { const b = at((k - (n - 1) / 2) * Math.min(1.4, hl * 2 / n), (hh(k, 2, 1) - 0.5) * hw, WATER - 2), top = add(b, [0.15 * (hh(k, 3, 1) - 0.5), 6.2 + hh(k, 4, 1), 0.15 * (hh(k, 5, 1) - 0.5)]);
      for (const gb of [near, mid, far]) { const bands = gb === near ? 8 : 1; for (let i = 0; i < bands; i++) { const p0 = add(b, mul(sub(top, b), 0.35 + 0.65 * i / bands)), p1 = add(b, mul(sub(top, b), 0.35 + 0.65 * (i + 1) / bands)); gb.wood.cyl(p0, p1, 0.13, 8, rec0, woodPack(i % 2 ? W_.painted : W_.fabric, 1, 1), { caps: i === bands - 1 }); } gb.wood.cyl(b, add(b, mul(sub(top, b), 0.35)), 0.13, 6, rec0, rawW, {}); } }
    return;
  }
  if (v.recipe === 'oilrig') {
    // a four-legged lattice jacket from the sea bed, a two-level deck of modules, a derrick, a pedestal crane, a flare
    // boom with its flame-blackened tip, a helideck on the corner, lifeboats in davits
    const S = Math.min(hl, hw) * 0.55, Hd = kv(K, 'deckHeight', 22), dk = y0 + WATER + Hd, legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const L = (sa, sw, y) => { const k = 1 + (dk - y) / 120; return at(sa * S * k, sw * S * k, y - y0); };
    for (const [sa, sw] of legs) line(L(sa, sw, y0 + WATER - 30), L(sa, sw, dk), 0.9, LV, M_.hazard);
    for (let y = y0 + WATER - 24; y < dk - 3; y += 8) for (let k = 0; k < 4; k++) { const [a1, w1] = legs[k], [a2, w2] = legs[(k + 1) % 4]; line(L(a1, w1, y), L(a2, w2, y + 8), 0.3, [near, mid]); line(L(a2, w2, y), L(a1, w1, y + 8), 0.3, [near]); line(L(a1, w1, y + 8), L(a2, w2, y + 8), 0.3, [near, mid]); }
    for (const gb of LV) box(gb.metal, at(0, 0, Hd + WATER + 0.6), mul(A3, S * 1.25), [0, 0.6, 0], mul(W3, S * 1.25), M_.dark);
    const mods = [[-0.62, -0.55, 16, 7, M_.white, 2], [0.55, -0.6, 14, 6, M_.hazard, 1], [-0.1, 0.62, 18, 7.5, M_.white, 2], [0.62, 0.45, 12, 6, M_.dark, 1], [0.1, -0.05, 10, 5, M_.white, 1]];
    for (const [a, w, sz, h, kd, nl] of mods) for (let lv = 0; lv < nl; lv++) for (const gb of LV) box(gb.metal, at(a * S, w * S, Hd + WATER + 1.2 + lv * h + h / 2), mul(A3, sz / 2 * (1 - lv * 0.15)), [0, h / 2 - 0.15, 0], mul(W3, sz / 2 * 0.8 * (1 - lv * 0.15)), kd);
    // derrick: a tapering lattice tower
    const dc = at(-S * 0.25, S * 0.05, Hd + WATER + 6.2), dH = kv(K, 'derrick', 40), dB = 4.5;
    const Dp = (sa, sw, t) => add(dc, add(add(mul(A3, sa * dB * (1 - 0.75 * t)), mul(W3, sw * dB * (1 - 0.75 * t))), [0, dH * t, 0]));
    for (const [sa, sw] of legs) line(Dp(sa, sw, 0), Dp(sa, sw, 1), 0.25, LV, M_.white);
    for (let t = 0; t < 0.95; t += 0.1) for (let k = 0; k < 4; k++) { const [a1, w1] = legs[k], [a2, w2] = legs[(k + 1) % 4]; line(Dp(a1, w1, t), Dp(a2, w2, t + 0.1), 0.08, [near], M_.white); line(Dp(a1, w1, t), Dp(a2, w2, t), 0.08, [near, mid], M_.white); }
    for (const gb of LV) box(gb.metal, add(dc, [0, dH + 0.8, 0]), mul(A3, dB * 0.35), [0, 0.8, 0], mul(W3, dB * 0.35), M_.white);
    // crane, flare boom, helideck
    const cp = at(S * 1.3, -S * 1.3, Hd + WATER + 8.3); line(cp, add(cp, [0, 6, 0]), 0.9, LV, M_.hazard); line(add(cp, [0, 6, 0]), add(add(cp, mul(norm(add(A3, mul(W3, -0.4))), 30)), [0, 16, 0]), 0.45, LV, M_.hazard);
    const flare = kb(K, 'flare', true), fb = at(-S * 1.5, -S * 1.5, Hd + WATER + 6), ft = add(fb, add(mul(norm(add(mul(A3, -1), mul(W3, -1))), 45), [0, 22, 0]));
    if (flare) line(fb, ft, 0.6, LV, M_.white); if (flare) for (let t = 0.1; t < 1; t += 0.12) line(add(lerp(fb, ft, t), [0, -1, 0]), add(lerp(fb, ft, t + 0.12), [0, 1, 0]), 0.12, [near], M_.white);
    if (flare) for (const gb of [near, mid]) gb.metal.cyl(ft, add(ft, [0, 3, 0]), 0.9, 8, rec0, M_.dark, { caps: true });
    const hc = at(S * 1.2, S * 1.2, Hd + WATER + 16.5);
    for (const gb of LV) { gb.metal.cyl(add(hc, [0, -0.4, 0]), hc, 11, 16, rec0, M_.dark, { caps: true }); }
    for (const gb of [near, mid]) { gb.paving.poly(Array.from({ length: 16 }, (_, k) => add(hc, [Math.cos(-k * Math.PI / 8) * 10.5, 0.02, Math.sin(-k * Math.PI / 8) * 10.5])), UP, Array.from({ length: 16 }, (_, k) => [Math.cos(-k * Math.PI / 8), Math.sin(-k * Math.PI / 8)]), rec0, 11); line(add(hc, [-8, -0.4, -8]), at(S * 1.3, S * 1.3, Hd + WATER + 8.4), 0.4, [near, mid]); line(add(hc, [8, -0.4, 8]), at(S * 0.9, S * 0.9, Hd + WATER + 8.4), 0.4, [near, mid]); }
    for (let k = 0; k < 3; k++) { const q = at(S * 1.62, -S + k * 6, Hd + WATER + 4); for (const gb of [near, mid]) { gb.metal.cyl(add(q, mul(A3, 0)), add(q, mul(W3, 4.5)), 1.1, 10, rec0, M_.hazard, { caps: true }); } }
    return;
  }
}
const lerp = (a, b, t) => add(a, mul(sub(b, a), t));
