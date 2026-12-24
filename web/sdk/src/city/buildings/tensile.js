// tensile.js: structures held by cables and fabric. Membranes are form-found: a grid of nodes whose fixed ones sit on
// mast tops, rings and edge anchors, the free ones relaxed (Gauss-Seidel) to the average of their neighbours, which
// is a discrete minimal surface: saddles between high and low points, cones round the masts. Cables hang as
// parabolas (a deck load) or catenaries (their own weight). Recipes: suspensionbridge (portal towers, main cables,
// hangers, anchorages), cablestayed (one or two pylons, fans of stays), tensileroof (masts, a membrane over a stand),
// bigtop (circus tent: king poles, striped canvas, a skirt), marquee (peaked rectangular tent), yurt (lattice wall,
// felt, a roof crown), powerline (a lattice pylon and the wires sagging to the next one). Methods only.
import { woodPack, W_, M_, G_ } from './building.js';
import { loft, ring, lathe, MK } from './scifi.js';
import { kv, kb } from './recipe-knobs.js';

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp = (a, b, t) => add(a, mul(sub(b, a), t));
const UP = [0, 1, 0];
const uvAuto = (p, n) => Math.abs(n[1]) > 0.7 ? [p[0], p[2] + 4096] : [p[0] * -n[2] + p[2] * n[0], p[1] + 64];
export const TENSILE_RECIPES = ['suspensionbridge', 'cablestayed', 'tensileroof', 'bigtop', 'marquee', 'yurt', 'powerline', 'pylon'];

// relax a grid [i][j] of { p, fixed } in place towards a minimal surface; w pulls along j (warp) vs i (weft)
export function relax(grid, iters = 260, w = 1) {
  const n = grid.length, m = grid[0].length;
  for (let it = 0; it < iters; it++) for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const q = grid[i][j]; if (q.fixed) continue;
    let s = [0, 0, 0], k = 0;
    for (const [di, dj, ww] of [[1, 0, 1], [-1, 0, 1], [0, 1, w], [0, -1, w]]) { const ii = i + di, jj = q.wrap ? (j + dj + m) % m : j + dj; if (ii < 0 || ii >= n || jj < 0 || jj >= m) continue; s = add(s, mul(grid[ii][jj].p, ww)); k += ww; }
    if (k) q.p = mul(s, 1 / k);
  }
  return grid;
}
// a parabola (deck-loaded) between a and b sagging by `sag` at mid-span below the chord; n segments
export const parabola = (a, b, sag, n = 16) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return add(lerp(a, b, t), [0, -4 * sag * t * (1 - t), 0]); });

export function tensileRecipe(v, x) {
  const { out, rec0, hh, P0, THREE, frontN } = x, K = x.K || {}, near = out[0], mid = out[1], far = out[2], LV = [near, mid, far], y0 = v.y0;
  const G = (px, pz) => (x.groundAt ? x.groundAt(px, pz) : y0);
  const A3 = [P0.ax[0], 0, P0.ax[1]], W3 = [P0.aw[0], 0, P0.aw[1]], C = [P0.c[0], y0, P0.c[1]], hl = P0.hl, hw = P0.hw;
  const at = (a, w, y = 0) => add(C, add(add(mul(A3, a), mul(W3, w)), [0, y, 0]));
  const box = (gb, c, ex, ey, ez, kind = MK.concrete) => gb.box(c, ex, ey, ez, rec0, kind, uvAuto, null);
  const cable = (pts, r, sets, kind = M_.dark, seg = 6) => { for (const gb of sets) { const step = gb === far ? 4 : gb === mid ? 2 : 1; for (let i = 0; i + step < pts.length + step - 1; i += step) { const a = pts[i], b = pts[Math.min(i + step, pts.length - 1)]; if (a === b) break; gb.metal.cyl(a, b, r, gb === near ? seg : 4, rec0, kind, {}); } } };
  const line = (a, b, r, sets, kind = M_.dark) => { for (const gb of sets) gb.metal.cyl(a, b, r, gb === near ? 5 : 3, rec0, kind, {}); };
  // a membrane surface from a relaxed grid: both faces (seen from above and below), on the given material
  const membrane = (grid, key, kind, sets = LV, both = true, uScale = 1) => {
    for (const gb of sets) { const c0 = gb[key].count; const st = gb === far ? 2 : 1, wr = grid[0][0].wrap, pick = r => r.filter((_, j) => j % st === 0 || (!wr && j === r.length - 1)).map(q => q.p), rows = [];
      for (let i = 0; i < grid.length; i += st) rows.push(pick(grid[i])); if ((grid.length - 1) % st) rows.push(pick(grid.at(-1)));
      const wrap = grid[0][0].wrap, sw = false;
      if (Array.isArray(kind)) { const m = rows[0].length, g = gb === far ? 2 : 4; for (let j = 0, k = 0; j < m; j += g, k++) { const cols = rows.map(r => Array.from({ length: g + 1 }, (_, t) => r[(j + t) % m])); for (const o of both ? [1, -1] : [1]) loft(gb[key], cols, rec0, kind[k % kind.length], { open: true, orient: () => [0, o, 0] }); } continue; }
      loft(gb[key], rows, rec0, kind, { open: !wrap, swap: sw, orient: (i, j, p) => [0, 1, 0] }); if (both) loft(gb[key], rows, rec0, kind, { open: !wrap, swap: sw, orient: () => [0, -1, 0] });
      if (uScale !== 1) for (let k = c0; k < gb[key].count; k++) gb[key].a0[k * 4 + (sw ? 1 : 0)] *= uScale; }
  };

  // ---- bridges ----------------------------------------------------------------------------------------------------
  // the deck: a box girder with a road on top, railings, along A3 from -hl to hl at height Hd; piers at the ends
  const deck = (Hd, dw, kindG = MK.concrete) => {
    for (const gb of LV) { box(gb.masonry, at(0, 0, Hd - 1.4), mul(A3, hl), [0, 1.2, 0], mul(W3, dw / 2), kindG); gb.paving.poly([at(-hl, -dw / 2 + 0.6, Hd - 0.18), at(hl, -dw / 2 + 0.6, Hd - 0.18), at(hl, dw / 2 - 0.6, Hd - 0.18), at(-hl, dw / 2 - 0.6, Hd - 0.18)], UP, [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => [a * 2 * hl, b * dw]), rec0, 0); }
    for (const s of [-1, 1]) { for (const gb of [near, mid]) gb.metal.cyl(at(-hl, s * (dw / 2 - 0.3), Hd + 0.9), at(hl, s * (dw / 2 - 0.3), Hd + 0.9), 0.06, 6, rec0, M_.rail, {}); for (let a = -hl; a <= hl; a += 2.5) line(at(a, s * (dw / 2 - 0.3), Hd - 0.2), at(a, s * (dw / 2 - 0.3), Hd + 0.9), 0.04, [near], M_.rail); }
    for (const s of [-1, 1]) { const p = at(s * (hl - 3), 0, 0), gq = G(p[0], p[2]), yt = y0 + Hd - 2.6; for (const gb of LV) box(gb.masonry, [p[0], (gq - 2 + yt) / 2, p[2]], mul(A3, 3), [0, Math.max(0.5, (yt - gq + 2) / 2), 0], mul(W3, dw / 2 - 0.5)); }
  };
  if (v.recipe === 'suspensionbridge') {
    // two portal towers, two main cables in parabolas between them and down the side spans to anchorages, hangers
    const Hd = kv(K, 'deckHeight', 22 + hh(1, 1, 1) * 8), dw = Math.min(2 * hw - 1, 24), tA = hl * 0.58, Ht = Hd + hl * kv(K, 'towerRise', 0.32), cw = dw / 2 + 0.6;
    deck(Hd, dw);
    for (const s of [-1, 1]) { /* towers: two tapering legs, three cross beams */
      const a = s * tA, gq = G(...[at(a, 0)[0], at(a, 0)[2]]);
      for (const sw of [-1, 1]) for (const gb of LV) { const b0 = at(a, sw * (cw + 1.5), gq - y0 - 2), b1 = at(a, sw * cw, Ht); box(gb.masonry, mul(add(b0, b1), 0.5), mul(A3, 2.2), [0, (b1[1] - b0[1]) / 2, 0], mul(W3, 1.6)); }
      for (const yy of [Hd - 3, (Hd + Ht) / 2, Ht - 2]) for (const gb of LV) box(gb.masonry, at(a, 0, yy), mul(A3, 1.8), [0, 1.4, 0], mul(W3, cw + 0.8));
      for (const gb of LV) box(gb.masonry, at(a, 0, -0.5 + (gq - y0) - 2), mul(A3, 5), [0, 2.5, 0], mul(W3, cw + 4));
    }
    const sagM = (Ht - Hd) * kv(K, 'sag', 0.88), mainS = [], tops = [-1, 1].map(s => s * tA);
    for (const sw of [-1, 1]) {
      const T0 = at(-tA, sw * cw, Ht + 0.4), T1 = at(tA, sw * cw, Ht + 0.4), mainC = parabola(T0, T1, sagM, 40);
      cable(mainC, 0.55, LV); mainS.push(mainC);
      for (const s of [-1, 1]) { const anc = at(s * (hl - 1), sw * cw, Hd * 0.25), tp = s < 0 ? T0 : T1; cable(parabola(tp, anc, (Ht - Hd * 0.25) * 0.08, 14), 0.55, LV); for (const gb of LV) box(gb.masonry, at(s * (hl - 4), sw * cw, Hd * 0.25 - 3), mul(A3, 6), [0, 5, 0], mul(W3, 3)); }
      for (let i = 1; i < mainC.length - 1; i++) { const p = mainC[i], q = [p[0], 0, p[2]], dk = add(q, [0, at(0, 0, Hd)[1] + 0.2, 0]); if (p[1] - dk[1] > 0.5) line(p, dk, 0.06, [near, mid]); }
    }
    void tops; void mainS;
    return;
  }
  if (v.recipe === 'cablestayed') {
    // one pylon (inverted Y) or two (H), fans of stays to both deck edges
    const Hd = kv(K, 'deckHeight', 16 + hh(2, 1, 1) * 8), dw = Math.min(2 * hw - 1, 26), two = K.pylons != null ? kv(K, 'pylons', 0) > 0.5 : hl > 120 && hh(2, 2, 1) < 0.6, pyl = two ? [-hl * 0.42, hl * 0.42] : [0], Hp = Hd + (two ? hl * 0.42 : hl * 0.62) * 0.55;
    deck(Hd, dw, MK.concrete);
    for (const a of pyl) {
      const gq = G(at(a, 0)[0], at(a, 0)[2]), top = at(a, 0, Hp);
      for (const sw of [-1, 1]) for (const gb of LV) { const b0 = at(a, sw * (dw / 2 + 1.5), gq - y0 - 1), b1 = at(a, sw * 0.9, Hd + (Hp - Hd) * 0.42); gb.masonry.beam(b0, b1, 1.3, 1.6, rec0, MK.concrete, uvAuto, A3); }
      for (const gb of LV) box(gb.masonry, at(a, 0, (Hd + (Hp - Hd) * 0.42 + Hp + 4) / 2), mul(A3, 1.6), [0, (Hp + 4 - (Hd + (Hp - Hd) * 0.42)) / 2, 0], mul(W3, 1.4));
      const span = two ? hl * 0.5 : hl * 0.92, nS = Math.round(kv(K, 'stays', 12));
      for (const s of [-1, 1]) for (let k = 0; k < nS; k++) { const ya = Hp - k * (Hp - Hd) * 0.5 / nS, da = s * (span * (k + 1) / nS); for (const sw of [-1, 1]) line(at(a, sw * 0.6, ya), at(a + da, sw * (dw / 2 - 0.8), Hd + 0.4), 0.09, k % 2 === 0 ? LV.slice(0, 2) : [near], M_.white); }
      void top;
    }
    return;
  }

  // ---- membranes --------------------------------------------------------------------------------------------------
  if (v.recipe === 'tensileroof') {
    // a raked stand under a membrane: tilted masts carry high points, the edges run on cables to low anchor posts
    const n = 34, m = 22, hiN = Math.round(kv(K, 'masts', 3 + Math.floor(hh(3, 1, 1) * 2))), Hlow = kv(K, 'low', 6), Hhi = kv(K, 'high', 22 + hh(3, 2, 1) * 6), grid = [];
    for (let i = 0; i <= n; i++) { const row = []; for (let j = 0; j <= m; j++) { const a = -hl + 2 * hl * i / n, w = -hw + 2 * hw * j / m, edge = i === 0 || i === n || j === 0 || j === m; const p = at(a, w * (1 - 0.12 * Math.cos(Math.PI * (a / hl))), edge ? Hlow + 2 * Math.sin(Math.PI * j / m * 3) * (j === 0 || j === m ? 1 : 0) + (j === m ? 4 : 0) : (Hlow + Hhi) / 2); row.push({ p, fixed: edge }); } grid.push(row); }
    const masts = []; for (let k = 0; k < hiN; k++) { const i = Math.round(n * (k + 0.5) / hiN), j = Math.round(m * 0.55); masts.push([i, j]); for (const [di, dj] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const q = grid[i + di - 1][j + dj - 1]; q.p = [q.p[0], y0 + Hhi, q.p[2]]; q.fixed = true; } }
    relax(grid, 320);
    membrane(grid, 'metal', M_.white);
    for (const [i, j] of masts) { const tp = grid[i][j].p, ft = at(dot(sub(tp, C), A3), -hw - 6, G(tp[0], tp[2]) - y0); line(add(ft, [0, -1, 0]), add(tp, [0, 3, 0]), 0.55, LV, M_.white); line(add(tp, [0, 3, 0]), at(dot(sub(tp, C), A3), hw + 4, 0.3), 0.08, [near, mid]); line(add(tp, [0, 3, 0]), tp, 0.05, [near]); }
    for (let i = 0; i <= n; i += 2) for (const j of [0, m]) { const p = grid[i][j].p; line([p[0], G(p[0], p[2]) - 0.5, p[2]], p, 0.18, [near, mid], M_.white); }
    // the stand under it: raked seats rising towards the back edge
    const rows = 22;
    for (let r = 0; r < rows; r++) { const w = -hw * 0.75 + r * (hw * 1.4) / rows, y = 0.6 + r * 0.45; for (const gb of LV) box(gb.masonry, at(0, w, y / 2), mul(A3, hl * 0.86), [0, y / 2, 0], mul(W3, hw * 0.7 / rows), MK.concrete); }
    return;
  }
  if (v.recipe === 'bigtop' || v.recipe === 'marquee') {
    // circus: two king poles, the canvas relaxed from rings at their heads to the quarter-pole eave, a skirt wall;
    // marquee: a row of poles along the ridge, peaked canvas to the side poles
    const big = v.recipe === 'bigtop', He = kv(K, 'eave', big ? 4.2 : 2.6), Hk = big ? Math.min(hl, hw) * kv(K, 'peak', 0.55) + 6 : kv(K, 'peak', Math.min(hw * 0.9, 5)) + He, fab = woodPack(W_.fabric, 3, 3);
    const kings = big ? [-hl * 0.22, hl * 0.22] : ((nk) => Array.from({ length: nk }, (_, k) => -hl * 0.75 + k * (1.5 * hl) / (nk - 1)))(Math.max(2, Math.round(hl / 5)));
    const nA = 64, nR = 18, grid = [];
    for (let i = 0; i <= nR; i++) { const row = []; for (let j = 0; j < nA; j++) { const a = j / nA * Math.PI * 2, t = i / nR, ce = Math.cos(a), se = Math.sin(a), ex = big ? 1 : 2.4;
      const rx = hl * Math.sign(ce) * Math.pow(Math.abs(ce), 2 / ex), rz = hw * Math.sign(se) * Math.pow(Math.abs(se), 2 / ex);
      const edge = i === 0, p = edge ? at(rx, rz, He) : at(rx * (1 - t), rz * (1 - t), He + (Hk - He) * t); row.push({ p, fixed: edge, wrap: true }); } grid.push(row); }
    // fix the canvas to the pole heads: nodes near a king pole axis sit on a ring at its head
    for (let i = 0; i <= nR; i++) for (let j = 0; j < nA; j++) { const q = grid[i][j]; for (const k of kings) { const kc = at(k, 0, 0), d = Math.hypot(q.p[0] - kc[0], q.p[2] - kc[2]); if (i === nR || d < 1.4) { q.fixed = true; q.p = [q.p[0], y0 + Hk, q.p[2]]; } } }
    for (const row of grid) for (const q of row) if (!q.fixed) q.p = [q.p[0], y0 + (He + Hk) / 2, q.p[2]];
    relax(grid, 300);
    membrane(grid, 'wood', big ? (kb(K, 'stripes', true) ? [woodPack(W_.fabric, 1, 1), woodPack(W_.painted, 1, 1)] : woodPack(W_.painted, 1, 1)) : fab, LV, true, big ? 1 : 0.5);
    // skirt wall, poles, guy ropes and pegs, a pennant on each king pole
    const sk = grid[0].map(q => q.p);
    for (const gb of LV) { loft(gb.wood, [sk.map(p => [p[0], y0, p[2]]), sk], rec0, fab, { orient: (i, j, p) => sub(p, [C[0], p[1], C[2]]) }); }
    for (const k of kings) { line(at(k, 0, 0), at(k, 0, Hk + 2.5), 0.22, LV, M_.white); for (const gb of [near, mid]) gb.wood.poly([at(k, 0, Hk + 2.5), at(k, 0, Hk + 1.8), at(k + 2.2, 0, Hk + 2.15)], W3, [[0, 1], [0, 0], [1, 0.5]], rec0, woodPack(W_.fabric, 2, 1)); }
    for (let j = 0; j < nA; j += big ? 2 : 4) { const p = sk[j], o = norm(sub([p[0], 0, p[2]], [C[0], 0, C[2]])), pg = add([p[0], G(p[0], p[2]), p[2]], mul(o, 3.2)); line([p[0], y0, p[2]], p, 0.07, [near, mid], M_.white); line(p, pg, 0.02, [near]); }
    return;
  }
  if (v.recipe === 'yurt') {
    // a lattice wall wrapped in felt, roof poles to a crown ring, a felt cone over them, a painted door
    const R = Math.min(hl, hw) * 0.92, Hw = kv(K, 'wallHeight', 1.7), Hc = R * kv(K, 'roofRise', 0.62) + Hw, fel = woodPack(W_.fabric, 1, 1);
    for (const gb of LV) { lathe(gb.wood, C, [[R, 0], [R, Hw], [R + 0.15, Hw + 0.12]], gb === near ? 40 : 16, rec0, fel); lathe(gb.wood, add(C, [0, Hw + 0.12, 0]), [[R + 0.15, 0], [R * 0.16, Hc - Hw - 0.12]], gb === near ? 40 : 16, rec0, fel); }
    for (const gb of [near, mid]) { lathe(gb.wood, add(C, [0, Hc, 0]), [[R * 0.16, 0], [R * 0.16, 0.25], [R * 0.05, 0.6], [0.02, 0.65]], 16, rec0, woodPack(W_.painted, 1, 1)); }
    for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6, p = add(C, [Math.cos(a) * R * 0.98, Hw + 0.2, Math.sin(a) * R * 0.98]); for (const gb of [near]) gb.wood.cyl(add(C, [Math.cos(a) * (R + 0.18), Hw * 0.55, Math.sin(a) * (R + 0.18)]), add(C, [Math.cos(a) * (R + 0.18), Hw * 0.6, Math.sin(a) * (R + 0.18)]), 0.03, 4, rec0, woodPack(W_.raw, 0.1, 0.1), {}); void p; }
    const fd = mul(norm([frontN[0], 0, frontN[1]]), 1), sd = norm(crs(UP, fd)), dp = add(C, mul(fd, R + 0.06));
    for (const gb of [near, mid]) gb.wood.poly([add(dp, mul(sd, -0.45)), add(dp, mul(sd, 0.45)), add(add(dp, mul(sd, 0.45)), [0, 1.5, 0]), add(add(dp, mul(sd, -0.45)), [0, 1.5, 0])], fd, [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, woodPack(W_.painted, 0.9, 1.5));
    return;
  }
  if (v.recipe === 'powerline' || v.recipe === 'pylon') {
    // a lattice pylon at the span's start; three phases (plus an earth wire) hang to the next pylon at the far end
    const s0 = at(-hl + 3, 0), s1 = at(hl + 3, 0), g0 = G(s0[0], s0[2]), g1 = G(s1[0], s1[2]), Hp = kv(K, 'pylonHeight', 32 + hh(4, 1, 1) * 6), armY = [Hp - 10, Hp - 5], aw = [5.5, 4.2];
    const pylon = (c, g, sets) => {
      const b = 3.6, legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]], P = (sa, sw, y) => { const k = Math.max(0.5, 1 - (y / Hp) * 0.82); return [c[0] + (A3[0] * sa + W3[0] * sw) * b * k, g + y, c[2] + (A3[2] * sa + W3[2] * sw) * b * k]; };
      for (const [sa, sw] of legs) line(P(sa, sw, -0.5), P(sa, sw, Hp), 0.16, sets);
      if (sets.includes(near)) for (let y = 0; y < Hp - 2; y += 3) for (let k = 0; k < 4; k++) { const [a1, w1] = legs[k], [a2, w2] = legs[(k + 1) % 4]; line(P(a1, w1, y), P(a2, w2, y + 3), 0.05, [near]); line(P(a2, w2, y), P(a1, w1, y + 3), 0.05, [near]); line(P(a1, w1, y), P(a2, w2, y), 0.05, [near]); }
      for (const [i, y] of armY.entries()) for (const s of [-1, 1]) { const tip = add(P(0, 0, y), mul(W3, s * aw[i])); line(P(0, s, y), tip, 0.12, sets); line(P(0, s, y + 2), tip, 0.06, [near, mid]); line(tip, add(tip, [0, -2.2, 0]), 0.1, [near, mid], M_.white); }
      line(P(0, 0, Hp), add(P(0, 0, Hp), [0, 2.5, 0]), 0.12, sets);
      return { tips: [...armY.flatMap((y, i) => [-1, 1].map(s => add(add(P(0, 0, y), mul(W3, s * aw[i])), [0, -2.2, 0]))), add(P(0, 0, Hp), [0, 2.5, 0])] };
    };
    if (v.recipe === 'pylon') { pylon(C, G(C[0], C[2]), LV); return; }
    const A = pylon(s0, g0, LV), B = { tips: A.tips.map(p => add(add(p, mul(sub(s1, s0), 1)), [0, g1 - g0, 0])) };
    for (let k = 0; k < A.tips.length; k++) { const a = A.tips[k], b = B.tips[k], span = len(sub(b, a)); cable(parabola(a, b, span * span / (8 * kv(K, 'tension', 900)), 20), k < 4 ? 0.035 : 0.025, LV, M_.dark, 4); }
    return;
  }
}
