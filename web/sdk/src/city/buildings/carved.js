// carved.js: architecture cut into rock. A rock mass is one closed surface: a rounded-rectangle section (superellipse)
// round the footprint, rising to the cliff top and rolling over into a lumpy cap, displaced by layered value noise
// (strata in the walls, softer lumps on top). Because it is one surface S(u, v), shellCut carves into it anywhere:
// recesses with their own carved fronts, alcoves, doors and windows, all with real depth. Recipes: rockfacade (a
// Nabataean temple front in a recess: two orders, a tholos between broken pediments), cliffdwelling (an alcove under
// an overhang with stone houses, T-doors and a round tower), cavehouses (a cliff of doors and windows, whitewashed
// fronts, chimneys on top), fairychimneys (a cluster of tuff cones with dark caps and carved rooms), rockcolossi (four
// seated colossi before a recessed front), rockchurch (a cross-shaped church carved down into a pit). Methods only.
import { woodPack, W_, M_, G_ } from './building.js';
import { loft, ring, lathe } from './scifi.js';
import { shellCut, drumS, revS, domeProfile, archOutline } from './curved.js';
import { kv, kb } from './recipe-knobs.js';
import { HASHES, noise2e as noise2eS } from '../../attrs/noise.js';

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const UP = [0, 1, 0], DS = 12, ST = 13, ROCK = 15.4; /* ROCK: layered rock (strata, varnish streaks) */
const uvAuto = (p, n) => Math.abs(n[1]) > 0.7 ? [p[0], p[2] + 4096] : [p[0] * -n[2] + p[2] * n[0], p[1] + 64];
export const CARVED_RECIPES = ['rockfacade', 'cliffdwelling', 'cavehouses', 'fairychimneys', 'rockcolossi', 'rockchurch'];

// value noise (hash lattice, smoothstep) and a few octaves of it
const SIN = HASHES.sin();
const vnoise = (x, y, s = 0) => noise2eS(x, y, SIN, s);
const fbm = (x, y, s = 0, o = 4) => { let t = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { t += a * (vnoise(x * f, y * f, s + i * 13) * 2 - 1); a *= 0.5; f *= 2.03; } return t; };

export function carvedRecipe(v, x) {
  const { out, rec0, hh, P0, THREE, frontN } = x, K = x.K || {}, near = out[0], mid = out[1], far = out[2], LV = [near, mid, far], y0 = v.y0;
  const A3 = [P0.ax[0], 0, P0.ax[1]], W3 = [P0.aw[0], 0, P0.aw[1]], C = [P0.c[0], y0, P0.c[1]], hl = P0.hl, hw = P0.hw;
  const fs = Math.sign(P0.aw[0] * frontN[0] + P0.aw[1] * frontN[1]) || 1, Fo = mul(W3, fs); /* Fo: out of the carved face */
  const at = (a, w, y = 0) => add(C, add(add(mul(A3, a), mul(Fo, w)), [0, y, 0]));
  const box = (gb, c, ex, ey, ez, kind = DS) => gb.box(c, ex, ey, ez, rec0, kind, uvAuto, null);
  const cut = (S, o, sets = LV) => sets.forEach(gb => shellCut(gb, THREE, S, { rec: rec0, lod: LV.indexOf(gb), ...o }));
  const seed = hh(1, 1, 1) * 100;

  // ---- the rock mass: S(u, v); u = metres round the section from the middle of the front face, v = metres up the wall
  // and on over the cap. Returns S plus the front's u range and handy numbers.
  const rock = (ra, rw, Hc, { e = 5, cap = 0.5, amp = 2.4, strata = 1.0, c0 = C, faceFlat = null } = {}) => {
    // the section by arc length: a table of the superellipse, so u is metres along the wall (u = 0: middle of the front)
    const raw = t => { const a = t * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a); return [ra * Math.sign(s) * Math.pow(Math.abs(s), 2 / e), rw * Math.sign(c) * Math.pow(Math.abs(c), 2 / e)]; };
    const NT = 1440, tab = [raw(0)], acc = [0]; for (let i = 1; i <= NT; i++) { tab.push(raw(i / NT)); acc.push(acc[i - 1] + Math.hypot(tab[i][0] - tab[i - 1][0], tab[i][1] - tab[i - 1][1])); }
    const per = acc[NT], capL = Math.min(ra, rw) * cap * 1.6, vTop = Hc + capL;
    const sec = u => { u = ((u % per) + per) % per; let lo = 0, hi = NT; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (acc[m] < u) lo = m; else hi = m; } const f = (u - acc[lo]) / ((acc[hi] - acc[lo]) || 1); return [tab[lo][0] + (tab[hi][0] - tab[lo][0]) * f, tab[lo][1] + (tab[hi][1] - tab[lo][1]) * f]; };
    const S = (u, vv) => {
      const [a0, w0] = sec(u), nrm = norm([a0 / (ra * ra), 0, w0 / (rw * rw)]);
      let k = 1, y = vv;
      if (vv > Hc) { const q = clamp((vv - Hc) / capL, 0, 1), th = q * Math.PI / 2; k = Math.cos(th) * 0.92 + 0.08 * (1 - q); y = Hc + Math.sin(th) * Math.min(ra, rw) * cap; }
      const flat = faceFlat ? faceFlat(u, vv) : 0, sv = vv / 2.7 + fbm(u * 0.03, vv * 0.02, seed + 3, 2) * 1.2, ledge = smooth(0.62, 0.95, sv - Math.floor(sv)) * strata * 0.9;
      const gully = Math.pow(Math.abs(fbm(u * 0.11, vv * 0.012, seed + 5, 3)), 0.7) * -1.6 * amp * 0.5;
      const d = (fbm(u * 0.07, vv * 0.05, seed, 4) * amp + ledge + gully + fbm(u * 0.25, vv * 0.25, seed + 11, 2) * 0.35) * (1 - flat) * (vv < 0.5 ? smooth(-1, 0.5, vv) : 1);
      const lump = vv > Hc - 2 ? fbm(u * 0.05 + 7, vv * 0.05, seed + 9, 4) * Math.min(ra, rw) * 0.16 * smooth(Hc - 2, Hc + 2, vv) : 0;
      return add(add(c0, add(mul(A3, a0 * k), mul(Fo, w0 * k))), add(mul(nrm, d), [0, y + lump, 0]));
    };
    S.per = per; S.vTop = vTop; S.Hc = Hc;
    return S;
  };
  const rockCut = (S, holes, opt = {}) => cut(S, { u0: -S.per / 2, u1: S.per / 2, v0: -1.2, v1: S.vTop - 0.05, du: opt.du ?? 2.2, dv: opt.dv ?? 2.2, holes, kind: ROCK, ref: p => sub(p, [C[0], Math.min(p[1], y0 + S.Hc * 0.4), C[2]]), revealKind: ROCK, ...opt });
  // u (round the section) of a point a along the front, for placing holes on the front face

  // ---- a simple classical front for carved façades: columns, entablature, pediment pieces --------------------------
  const col = (p, h, r, sets = [near, mid]) => { for (const gb of sets) { lathe(gb.masonry, p, [[r * 1.35, 0], [r * 1.35, r * 0.6], [r, r * 0.9], [r * 0.88, h - r * 1.2], [r * 1.25, h - r * 0.5], [r * 1.25, h]], gb === near ? 16 : 8, rec0, DS); } };
  const entab = (c, l2, h, d, sets = LV) => { for (const gb of sets) box(gb.masonry, add(c, [0, h / 2, 0]), mul(A3, l2 / 2), [0, h / 2, 0], mul(Fo, d / 2)); };
  const pedi = (c, l2, rise, d, broken = false, sets = [near, mid]) => { for (const gb of sets) for (const s of (broken ? [-1, 1] : [0])) { const x0 = broken ? s * l2 / 2 : -l2 / 2, x1 = broken ? s * l2 * 0.22 : l2 / 2, y1 = broken ? rise * (1 - 0.44) : 0, pts = broken ? [at2(c, x0, 0), at2(c, x1, 0), at2(c, x1, rise * 0.56)] : [at2(c, x0, 0), at2(c, x1, 0), at2(c, 0, rise)]; void y1; gb.masonry.poly(pts, Fo, pts.map(p => [dot(p, A3), p[1] - y0 + 64]), rec0, DS); for (let i = 0; i < 3; i++) { const a = pts[i], b = pts[(i + 1) % 3], a2 = add(a, mul(Fo, -d)), b2 = add(b, mul(Fo, -d)), n2 = norm(crs(sub(b, a), [0, 0, 0].map((_, k) => Fo[k] * -1))); gb.masonry.poly([a, b, b2, a2], dot(n2, sub(mul(add(a, b), 0.5), pts.reduce((q, p) => add(q, mul(p, 1 / 3)), [0, 0, 0]))) > 0 ? n2 : mul(n2, -1), [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, DS); } } };
  function at2(c, dx, dy) { return add(c, add(mul(A3, dx), [0, dy, 0])); }

  if (v.recipe === 'rockfacade') {
    // a recess cut straight into the cliff, and in it the front carved from the living rock: a lower order of six
    // columns with a pediment, an upper order with a tholos between two halves of a broken pediment, an urn on top
    const ra = hl, rw = hw, Hc = kv(K, 'cliffHeight', Math.min(48, hl * 1.4)), fw = Math.min(hl * 1.8, kv(K, 'frontWidth', Math.min(hl * 1.2, 28))), fh = Math.min(Hc * 0.85, fw * 1.55), dep = 6;
    const S = rock(ra, rw, Hc, { amp: kv(K, 'rough', 2.6), faceFlat: (u, vv) => smooth(fw * 0.62, fw * 0.5, Math.abs(u)) * smooth(fh + 6, fh, vv) });
    rockCut(S, [{ u: 0, v: -0.6, w: fw, h: fh, shape: 'rect', depth: dep, pane: false, back: false }]);
    const fc = at(0, rw - dep, 0), lc = add(fc, mul(Fo, 0.02));
    const fr = (u, vv) => add(add(lc, mul(A3, u)), [0, vv, 0]), H1 = fh * 0.42, H2 = fh * 0.4;
    cut(fr, { u0: -fw / 2, u1: fw / 2, v0: -0.6, v1: fh - 0.6, du: 99, dv: 99, kind: DS, ref: () => Fo, holes: [{ u: 0, v: 1.2, w: fw * 0.16, h: H1 * 0.55, shape: 'rect', depth: 3.5, pane: false, frame: 0.35, frameKind: DS }, ...[-1, 1].map(s => ({ u: s * fw * 0.31, v: 1.2, w: fw * 0.08, h: H1 * 0.4, shape: 'rect', depth: 2.5, pane: false, frame: 0.25, frameKind: DS }))] });
    for (let i = 0; i < 6; i++) col(add(fr(-fw * 0.42 + i * fw * 0.84 / 5, 0.6), mul(Fo, 1.6)), H1 - 0.6, fw * 0.028);
    entab(add(fr(0, H1), mul(Fo, 1.4)), fw * 0.92, H1 * 0.12, 3.2);
    pedi(add(fr(0, H1 * 1.12), mul(Fo, 2.6)), fw * 0.45, H1 * 0.22, 1.8);
    for (const s of [-1, 1]) entab(add(fr(s * fw * 0.38, H1 * 1.12), mul(Fo, 1.4)), fw * 0.2, H1 * 0.2, 2.6);
    // upper order: a tholos in the middle, broken pediments either side
    const y2 = H1 * 1.12 + H1 * 0.24, tc = add(fr(0, y2), mul(Fo, 2.2)), tr = fw * 0.12;
    for (let k = 0; k < 6; k++) { const a = Math.PI * (0.05 + k * 0.18), p = add(tc, add(mul(A3, Math.cos(a) * tr), mul(Fo, Math.sin(a) * tr * 0.7))); col(p, H2 * 0.7, fw * 0.022); }
    for (const gb of [near, mid]) { lathe(gb.masonry, tc, [[tr * 0.7, 0], [tr * 0.7, H2 * 0.7]], 16, rec0, DS); lathe(gb.masonry, add(tc, [0, H2 * 0.7, 0]), [[tr * 1.1, 0], [tr * 1.1, H2 * 0.08], [tr * 0.8, H2 * 0.1]], 16, rec0, DS); lathe(gb.masonry, add(tc, [0, H2 * 0.8, 0]), [[tr * 0.85, 0], [tr * 0.6, tr * 0.5], [0.05, tr * 0.6]], 16, rec0, DS); lathe(gb.masonry, add(tc, [0, H2 * 0.8 + tr * 0.6, 0]), [[0.3, 0], [0.9, 0.8], [0.5, 1.6], [0.05, 2.2]], 12, rec0, DS); }
    for (const s of [-1, 1]) { const c2 = add(fr(s * fw * 0.36, y2), mul(Fo, 1.8)); for (let k = 0; k < 2; k++) col(add(c2, mul(A3, (k - 0.5) * fw * 0.12)), H2 * 0.7, fw * 0.022); entab(add(c2, [0, H2 * 0.7, 0]), fw * 0.22, H2 * 0.08, 2.2); pedi(add(c2, [0, H2 * 0.78, 0]), fw * 0.26, H2 * 0.24, 1.6, true); }
    return;
  }

  if (v.recipe === 'rockcolossi') {
    // four seated colossi cut from the cliff before a recessed front with a deep central door; a frieze over them
    const ra = hl, rw = hw, Hc = kv(K, 'cliffHeight', Math.min(36, hl * 0.9)), fw = hl * 1.5, fh = Hc * 0.82, dep = 7;
    const S = rock(ra, rw, Hc, { amp: kv(K, 'rough', 2.2), faceFlat: (u, vv) => smooth(fw * 0.6, fw * 0.5, Math.abs(u)) * smooth(fh + 5, fh, vv) });
    rockCut(S, [{ u: 0, v: -0.6, w: fw, h: fh, shape: 'rect', depth: dep, pane: false, back: false }]);
    const lc = add(at(0, rw - dep, 0), mul(Fo, 0.02)), fr = (u, vv) => add(add(lc, mul(A3, u)), [0, vv, 0]);
    cut(fr, { u0: -fw / 2, u1: fw / 2, v0: -0.6, v1: fh - 0.6, du: 99, dv: 99, kind: DS, ref: () => Fo, holes: [{ u: 0, v: 0.4, w: 3.2, h: 7, shape: 'rect', depth: 9, pane: false, frame: 0.6, frameKind: DS }] });
    const hC = fh * 0.78, wC = fw * 0.2;
    const nCol = Math.round(kv(K, 'colossi', 4) / 2) * 2;
    for (let k = 0; k < nCol; k++) { const cx = (k - (nCol - 1) / 2) * fw * 0.94 / nCol + (k < nCol / 2 ? -0.8 : 0.8), p = add(fr(cx, 0), mul(Fo, 0.5)), f = Fo, sd = A3;
      for (const gb of [near, mid]) {
        box(gb.masonry, add(p, add(mul(f, dep * 0.45), [0, hC * 0.12, 0])), mul(f, dep * 0.45), [0, hC * 0.12, 0], mul(sd, wC * 0.5)); /* throne base */
        box(gb.masonry, add(p, add(mul(f, dep * 0.25), [0, hC * 0.38, 0])), mul(f, dep * 0.25), [0, hC * 0.18, 0], mul(sd, wC * 0.42)); /* body */
        box(gb.masonry, add(p, add(mul(f, dep * 0.62), [0, hC * 0.3, 0])), mul(f, dep * 0.3), [0, hC * 0.06, 0], mul(sd, wC * 0.38)); /* knees */
        for (const s of [-1, 1]) box(gb.masonry, add(p, add(add(mul(f, dep * 0.84), mul(sd, s * wC * 0.18)), [0, hC * 0.14, 0])), mul(f, dep * 0.08), [0, hC * 0.14, 0], mul(sd, wC * 0.12)); /* shins */
        box(gb.masonry, add(p, add(mul(f, dep * 0.18), [0, hC * 0.62, 0])), mul(f, dep * 0.16), [0, hC * 0.07, 0], mul(sd, wC * 0.36)); /* shoulders */
        box(gb.masonry, add(p, add(mul(f, dep * 0.2), [0, hC * 0.78, 0])), mul(f, dep * 0.12), [0, hC * 0.1, 0], mul(sd, wC * 0.13)); /* head */
        lathe(gb.masonry, add(p, add(mul(f, dep * 0.18), [0, hC * 0.86, 0])), [[wC * 0.17, 0], [wC * 0.14, hC * 0.1], [0.05, hC * 0.14]], 8, rec0, DS); /* crown */
      } }
    for (const gb of [near, mid]) box(gb.masonry, add(fr(0, fh * 0.94), mul(Fo, 0.4)), mul(A3, fw * 0.46), [0, fh * 0.03, 0], mul(Fo, 0.4));
    return;
  }

  if (v.recipe === 'cliffdwelling') {
    // a sandstone cliff with a long alcove under an overhang; in it stone houses of two and three storeys with small
    // windows and T-shaped doors, a round tower, beams poking through the walls, ladders
    const ra = hl, rw = hw, Hc = Math.min(40, hl * 1.1), aw = hl * 1.5, ah = Hc * 0.42, av = Hc * 0.22, dep = Math.min(rw * 1.6, kv(K, 'alcoveDepth', Math.min(14, rw * 1.2)));
    const S = rock(ra, rw, Hc, { amp: kv(K, 'rough', 2.6), strata: 1.4 });
    rockCut(S, [{ u: 0, v: av, w: aw, h: ah, shape: 'segmental', depth: 0.6, pane: false, back: false }], { du: 2.5, dv: 2.5 });
    // the alcove: the arch outline drawn in, ring by ring, to the back of a half-ellipsoid hollow; a level floor
    { const ol = archOutline(aw, ah, 'segmental', 18).filter(q => q[1] > 0.01).map(q => [q[0] - aw / 2, q[1]]), o0 = add(at(0, rw - 0.6, 0), [0, av, 0]), rings = [];
      const lip = ol.map(([qx, qy]) => { const f = S(qx, av + qy), nn = norm(sub(f, [C[0], f[1], C[2]])); return add(f, mul(nn, -0.6)); }); /* the hole's edge at the back of its reveal */
      for (let i = 0; i <= 8; i++) { const t = i / 8, k = Math.sqrt(1 - t * t * 0.96), dd = dep * t; rings.push(ol.map(([qx, qy], j) => { const L0 = lip[j], q = add(add(o0, add(mul(A3, qx * k), mul(Fo, -dd))), [0, qy * (0.35 + 0.65 * k) + fbm(qx * 0.2, dd * 0.2, seed + 21, 2) * 0.5 * t, 0]); return i === 0 ? L0 : add(q, mul(sub(L0, add(o0, add(mul(A3, qx), [0, qy, 0]))), 1 - t)); })); }
      for (const gb of LV) loft(gb.masonry, rings, rec0, ROCK, { open: true, orient: (i, j, p) => sub(add(o0, add(mul(Fo, -dep * 0.4), [0, ah * 0.2, 0])), p) });
      const backR = rings.at(-1), bc = backR.reduce((q, p) => add(q, mul(p, 1 / backR.length)), [0, 0, 0]); for (const gb of LV) for (let j = 0; j < backR.length - 1; j++) gb.masonry.poly([backR[j], backR[j + 1], [bc[0], o0[1], bc[2]]], Fo, [[0, 0], [1, 0], [0.5, 1]], rec0, ROCK);
      const fl2 = []; for (let i = 0; i <= 8; i++) { const t = i / 8, k = Math.sqrt(1 - t * t * 0.96); fl2.push([add(o0, add(mul(A3, -aw / 2 * k), mul(Fo, -dep * t))), add(o0, add(mul(A3, aw / 2 * k), mul(Fo, -dep * t)))]); }
      for (const gb of LV) loft(gb.paving, [fl2.map(q => q[0]), fl2.map(q => q[1])], rec0, 6, { open: true, swap: true, orient: () => UP }); }
    const fl = av, base = at(0, rw - 0.6 - dep, fl), houses = Math.max(2, Math.round(kv(K, 'houses', Math.max(4, Math.round(aw / 7)))));
    for (let k = 0; k < houses; k++) {
      const u = -aw * 0.36 + k * aw * 0.72 / (houses - 1), d = dep * (0.35 + 0.35 * hh(k, 3, 1)) * (1 - Math.pow(Math.abs(u) / (aw * 0.5), 2) * 0.6), st = 1 + Math.floor(hh(k, 4, 1) * 3), hH = st * 2.6, w = 3.5 + hh(k, 5, 1) * 2.5, round = hh(k, 6, 1) < 0.18;
      const c = add(base, add(mul(A3, u), mul(Fo, d)));
      if (round) { cut(drumS(c, 2.2, 0), { u0: 0, u1: 2 * Math.PI * 2.2, v0: 0, v1: hH + 1.4, du: 1.2, dv: 1.2, holes: [{ u: 4, v: hH * 0.5, w: 0.4, h: 0.5, shape: 'rect', depth: 0.4, pane: false }], kind: DS, ref: p => sub(p, [c[0], p[1], c[2]]) }, [near, mid]); continue; }
      const p0 = add(c, add(mul(A3, -w / 2), mul(Fo, 1.8)));
      cut((uu, vv) => add(add(p0, mul(A3, uu)), [0, vv, 0]), { u0: 0, u1: w, v0: 0, v1: hH, du: 99, dv: 99, kind: DS, ref: () => Fo, holes: Array.from({ length: st }, (_, s2) => ({ u: w * (0.3 + 0.4 * hh(k, s2, 7)), v: s2 * 2.6 + 0.5, w: s2 === 0 ? 0.9 : 0.45, h: s2 === 0 ? 1.4 : 0.5, shape: s2 === 0 ? 'tdoor' : 'rect', depth: 0.45, pane: false })) }, [near, mid]);
      for (const gb of [near, mid]) { box(gb.masonry, add(c, [0, hH / 2, 0]), mul(A3, w / 2), [0, hH / 2, 0], mul(Fo, 1.75), DS); box(gb.paving, add(c, [0, hH + 0.05, 0]), mul(A3, w / 2), [0, 0.05, 0], mul(Fo, 1.8), 6); }
      for (let b = 0; b < 3; b++) near.wood.cyl(add(p0, add(mul(A3, 0.6 + b * (w - 1.2) / 2), [0, 2.4 * st - 0.2, 0])), add(add(p0, add(mul(A3, 0.6 + b * (w - 1.2) / 2), [0, 2.4 * st - 0.2, 0])), mul(Fo, 0.6)), 0.09, 5, rec0, woodPack(W_.raw, 0.2, 0.6), { caps: true });
    }
    return;
  }

  if (v.recipe === 'cavehouses') {
    // a cliff honeycombed with homes: doors and windows on ledges at several levels, some with whitewashed fronts
    // built out from the rock, white chimneys standing on the top
    const ra = hl, rw = hw, Hc = Math.min(26, hl * 0.6), levels = Math.round(kv(K, 'levels', 3)), holes = [], fronts = [];
    const S = rock(ra, rw, Hc, { amp: kv(K, 'rough', 1.8), strata: 1.0, cap: 0.4 });
    for (let lv = 0; lv < levels; lv++) { const vv = 0.4 + lv * Hc * 0.3, n = Math.round(hl * 1.6 / 8); for (let k = 0; k < n; k++) { if (hh(lv, k, 3) < 0.25) continue; const u = (-0.42 + 0.84 * (k + 0.5) / n) * hl * 2 * 0.95 + (hh(lv, k, 4) - 0.5) * 2;
      holes.push({ u, v: vv, w: 1.3, h: 2.2, shape: 'round', depth: 0.8, pane: false, back: true }); if (hh(lv, k, 5) < 0.7) holes.push({ u: u + 2.2, v: vv + 0.9, w: 0.9, h: 1.0, shape: 'round', depth: 0.6, glass: G_.glass, seed: lv * 9 + k }); if (hh(lv, k, 6) < kv(K, 'fronts', 0.35)) fronts.push([u, vv]); } }
    rockCut(S, holes, { du: 2.0, dv: 2.0 });
    for (const [u, vv] of fronts) { const p = add(S(u, vv), mul(Fo, 0.3)); for (const gb of [near, mid]) { if (vv > 1) box(gb.masonry, add(p, add(mul(Fo, 0.4), [0, -0.35, 0])), mul(A3, 3.4), [0, 0.35, 0], mul(Fo, 2.3), DS); box(gb.masonry, add(p, [0, 1.6, 0]), mul(A3, 2.4), [0, 1.6, 0], mul(Fo, 1.6), 1); box(gb.paving, add(p, [0, 3.25, 0]), mul(A3, 2.5), [0, 0.06, 0], mul(Fo, 1.7), 6); } for (const gb of [near]) gb.wood.poly([add(p, add(mul(A3, -0.5), mul(Fo, 1.62))), add(p, add(mul(A3, 0.5), mul(Fo, 1.62))), add(p, add(mul(A3, 0.5), add(mul(Fo, 1.62), [0, 2.1, 0]))), add(p, add(mul(A3, -0.5), add(mul(Fo, 1.62), [0, 2.1, 0])))], Fo, [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, woodPack(W_.painted, 1, 2.1)); }
    for (let k = 0; k < 9; k++) { const u = (hh(k, 7, 1) - 0.5) * S.per * 0.35, vv = Hc + (S.vTop - Hc) * (0.25 + 0.5 * hh(k, 8, 1)), p = S(u, vv); for (const gb of [near, mid]) { box(gb.masonry, add(p, [0, 1.0, 0]), [0.35, 0, 0], [0, 1.1, 0], [0, 0, 0.35], 1); box(gb.masonry, add(p, [0, 2.25, 0]), [0.5, 0, 0], [0, 0.12, 0], [0, 0, 0.5], 1); } }
    return;
  }

  if (v.recipe === 'fairychimneys') {
    // tuff cones of different heights, each with a dark basalt cap; the big ones hollowed into dwellings and chapels
    const n = Math.round(kv(K, 'cones', 6 + Math.floor(hh(5, 1, 1) * 5))), sp = Math.min(hl, hw);
    for (let k = 0; k < n; k++) {
      const ang = k * 2.4 + hh(k, 1, 2), r = k === 0 ? 0 : sp * (0.35 + 0.45 * hh(k, 2, 2)), c = at(Math.cos(ang) * r * (hl / sp), Math.sin(ang) * r * (hw / sp) * 0.9, -0.6), R = 3.5 + hh(k, 3, 2) * 4.5 * (k === 0 ? 1.3 : 1), H = R * (kv(K, 'height', 3.8) - 0.8 + hh(k, 4, 2) * 1.8);
      const prof = Array.from({ length: 12 }, (_, i) => { const t = i / 11; return [R * (1 - 0.82 * Math.pow(t, 1.3)) * (1 + 0.06 * Math.sin(t * 9 + k)), H * t]; });
      const sd = k * 17 + seed, Sx = revS(c, prof, ang);
      const Sn = (u, vv) => { const p = Sx(u, vv), q = sub(p, [c[0], p[1], c[2]]), d = fbm(u * 0.25, vv * 0.18, sd, 3) * R * 0.08; return add(p, mul(norm(q), d)); };
      const L0 = Sx.length_, cu = 2 * Math.PI * R, holes = R > 4 ? [{ u: cu * 0.02 + 1.5, v: 0.6, w: 1.1, h: 2.0, shape: 'round', depth: 0.8, pane: false }, ...Array.from({ length: 2 + Math.floor(R / 2) }, (_, j) => ({ u: cu * (0.05 + j * 0.13) + 2, v: L0 * (0.18 + 0.15 * (j % 3)), w: 0.8, h: 1.0, shape: j % 2 ? 'rect' : 'round', depth: 0.6, pane: false }))] : [];
      cut(Sn, { u0: 0, u1: cu, v0: 0, v1: L0 * 0.86, du: 1.5, dv: 1.5, holes, kind: ROCK, revealKind: ROCK, ref: p => sub(p, [c[0], p[1], c[2]]) });
      const top = Sn(0, L0 * 0.86), capR = R * 0.3 + 0.8, cc = [c[0], top[1] - 0.3, c[2]];
      for (const gb of LV) { lathe(gb.metal, cc, [[capR * 0.7, 0], [capR * 1.2, 0.6], [capR * 1.1, 1.4], [capR * 0.6, 2.4 + capR * 0.3], [0.05, 2.8 + capR * 0.5]], gb === near ? 14 : 8, rec0, M_.dark); }
    }
    return;
  }

  if (v.recipe === 'rockchurch') {
    // a church carved down into the rock: a square pit, its walls the living rock, and in it the church standing free:
    // a cross plan on a stepped plinth, windows in two rows, a door at the west end, nested crosses on the flat roof
    const S2 = Math.min(hl, hw) * 0.95, D = kv(K, 'pitDepth', Math.min(13, S2 * 0.9)), g = S2 * kv(K, 'size', 0.56), arm = g * 0.36, Hc = D - 0.2, base = -D;
    // ground round the pit (the terrain is cut under the footprint) and the pit walls and floor
    const ring4 = (r, y) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => at(a * r, b * r, y));
    const outer = ring4(Math.max(hl, hw), 0.02), inner = ring4(S2 * 0.8, 0.02);
    for (const gb of LV) { for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; gb.paving.poly([outer[i], outer[j], inner[j], inner[i]], UP, [outer[i], outer[j], inner[j], inner[i]].map(p => [p[0], p[2]]), rec0, 7); }
      const pi = ring4(S2 * 0.8, 0), pb = ring4(S2 * 0.8, base); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, m = mul(add(pi[i], pi[j]), 0.5), nn = norm(sub([C[0], 0, C[2]], [m[0], 0, m[2]])); gb.masonry.poly([pb[i], pb[j], pi[j], pi[i]], nn, [[0, 64], [S2 * 1.7, 64], [S2 * 1.7, 64 + D], [0, 64 + D]], rec0, ROCK); }
      gb.paving.poly(ring4(S2 * 0.8, base + 0.02), UP, ring4(S2 * 0.8, base).map(p => [p[0], p[2]]), rec0, 7); }
    // the church: a stepped plinth, then a Greek-cross block whose roof is level with the ground
    for (let k = 0; k < 3; k++) for (const gb of LV) box(gb.masonry, at(0, 0, base + 0.4 + k * 0.8), mul(A3, g * (1.05 - k * 0.04)), [0, 0.4, 0], mul(Fo, g * (1.05 - k * 0.04)), DS);
    const y1 = base + 2.4, Hb = Hc - 2.4 - 0.2;
    for (const [o2, s2] of [[Fo, A3], [mul(Fo, -1), A3], [A3, Fo], [mul(A3, -1), Fo]]) {
      const c2 = add(at(0, 0, 0), [0, y1 - y0 + y0 - y0, 0]), p0 = add(add(c2, mul(o2, g)), mul(s2, -arm));
      cut((u, vv) => add(add([p0[0], y0 + y1, p0[2]], mul(s2, u)), [0, vv, 0]), { u0: 0, u1: 2 * arm, v0: 0, v1: Hb, du: 99, dv: 99, kind: DS, ref: () => o2, holes: [{ u: arm, v: Hb * 0.12, w: arm * 0.34, h: Hb * 0.22, shape: dot(o2, Fo) > 0.5 ? 'rect' : 'round', depth: 0.7, pane: false, frame: 0.2, frameKind: DS }, { u: arm, v: Hb * 0.55, w: arm * 0.26, h: Hb * 0.24, shape: 'ogee', depth: 0.6, pane: false, frame: 0.2, frameKind: DS }] });
      for (const s of [-1, 1]) { const q0 = add(add([p0[0], y0 + y1, p0[2]], mul(s2, s > 0 ? 2 * arm : 0)), [0, 0, 0]), q1 = add(q0, mul(o2, -(g - arm))), u2 = norm(sub(q1, q0)), ow = norm(crs(UP, u2)), outS = dot(ow, mul(s2, s)) > 0 ? ow : mul(ow, -1);
        cut((u, vv) => add(add(q0, mul(u2, u)), [0, vv, 0]), { u0: 0, u1: g - arm, v0: 0, v1: Hb, du: 99, dv: 99, kind: DS, ref: () => outS, holes: [{ u: (g - arm) / 2, v: Hb * 0.55, w: 0.9, h: 1.6, shape: 'round', depth: 0.5, pane: false }] }); }
    }
    for (const gb of [near, mid]) { box(gb.masonry, at(0, 0, y1 + Hb / 2), mul(A3, g - 0.8), [0, Hb / 2 - 0.05, 0], mul(Fo, arm - 0.8), DS); box(gb.masonry, at(0, 0, y1 + Hb / 2), mul(A3, arm - 0.8), [0, Hb / 2 - 0.05, 0], mul(Fo, g - 0.8), DS); }
    for (const gb of LV) { box(gb.masonry, at(0, 0, y1 + Hb + 0.1), mul(A3, g), [0, 0.1, 0], mul(Fo, arm), DS); box(gb.masonry, at(0, 0, y1 + Hb + 0.1), mul(A3, arm), [0, 0.1, 0], mul(Fo, g), DS); }
    for (const [k, s] of [[0, 0.62], [1, 0.36]]) for (const gb of [near, mid]) { box(gb.masonry, at(0, 0, y1 + Hb + 0.25 + k * 0.15), mul(A3, g * s), [0, 0.08, 0], mul(Fo, arm * s * 0.9), DS); box(gb.masonry, at(0, 0, y1 + Hb + 0.25 + k * 0.15), mul(A3, arm * s * 0.9), [0, 0.08, 0], mul(Fo, g * s), DS); }
    // a trench to the pit, steps down it
    for (let k = 0; k < 10; k++) for (const gb of [near, mid]) box(gb.masonry, at(0, S2 * 0.8 + 1.2 + k * 0.9, base * (1 - k / 10) - 0.2), mul(A3, 1.2), [0, 0.2, 0], mul(Fo, 0.45), DS);
    return;
  }
}
