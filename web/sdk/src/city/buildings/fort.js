// fort.js: fortifications that follow the land. A wall run samples the ground along its line every two metres and
// either steps its top in level lengths (town and castle walls) or runs it along the slope (the Great Wall); its base
// is buried a metre below the lowest ground under it. Recipes: citywall and greatwall (one stretch between two towers;
// districts chain them with fortLine), walltower (round or square, arrow slits, machicolations, a cone or crenels),
// gatehouse (two drum towers and a vaulted passage with a portcullis), castle (curtain wall with corner towers, a
// gatehouse, a keep with corner turrets, a great hall, a bailey that follows the ground) and starfort (a bastioned
// trace: battered scarp, earth rampart and parapet, ditch, counterscarp, glacis, sentry boxes, a gate and a bridge,
// barracks round a parade). The front edge of each footprint is its outer face. Methods only: numbers and hashes.
import { woodPack, W_, M_, G_ } from './building.js';
import { loft, ring, lathe } from './scifi.js';
import { shellCut, drumS, domeProfile } from './curved.js';
import { kv, kb } from './recipe-knobs.js';

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const UP = [0, 1, 0], ST = 13, DS = 12;
const upN = n => { const m = norm(n); return m[1] < 0 ? mul(m, -1) : m; };
const uvAuto = (p, n) => Math.abs(n[1]) > 0.7 ? [p[0], p[2] + 4096] : [p[0] * -n[2] + p[2] * n[0], p[1] + 64];
export const FORT_RECIPES = ['citywall', 'greatwall', 'walltower', 'watchtower', 'gatehouse', 'castle', 'starfort'];

export function fortRecipe(v, x) {
  const { out, rec0, hh, P0, THREE, frontN } = x, K = x.K || {}, RU = K.ruin || 0, near = out[0], mid = out[1], far = out[2], LV = [near, mid, far], y0 = v.y0;
  const G = (px, pz) => (x.groundAt ? x.groundAt(px, pz) : y0);
  const A3 = [P0.ax[0], 0, P0.ax[1]], W3 = [P0.aw[0], 0, P0.aw[1]], C = [P0.c[0], y0, P0.c[1]];
  const fs = Math.sign(P0.aw[0] * frontN[0] + P0.aw[1] * frontN[1]) || 1, fa = Math.sign(P0.ax[0] * frontN[0] + P0.ax[1] * frontN[1]) || 1;
  const box = (gb, c, ex, ey, ez, kind = 0) => gb.box(c, ex, ey, ez, rec0, kind, uvAuto, null);
  const quad = (gb, q, n, uv, kind = 0) => gb.poly(q, n, uv, rec0, kind);
  const cut = (S, o, sets = LV) => sets.forEach(gb => shellCut(gb, THREE, S, { rec: rec0, lod: LV.indexOf(gb), ...o }));

  // ---- a floor that follows the ground over a polygon (courts and parades; the terrain is cut under a footprint) -----
  const floorGrid = (poly, step = 4, lift = 0.05, sets = LV, key = 'paving') => {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of poly) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
    const inside = (px, pz) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > pz) !== (b[1] > pz) && px < (b[0] - a[0]) * (pz - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
    for (const gb of sets) { const st = gb === far ? step * 2 : step; for (let px = x0; px < x1; px += st) for (let pz = z0; pz < z1; pz += st) {
      const q = [[px, pz], [px + st, pz], [px + st, pz + st], [px, pz + st]]; if (!q.some(p => inside(p[0], p[1])) && !inside(px + st / 2, pz + st / 2)) continue;
      const P = q.map(p => [p[0], G(p[0], p[1]) + lift, p[1]]); gb[key].poly(P, upN(crs(sub(P[3], P[0]), sub(P[1], P[0]))), q.map(p => [p[0], p[1]]), rec0, key === 'paving' ? 6 : 0); } }
  };

  // ---- a wall run along a polyline of [x, z]: out = which side is outside (+1 left-hand normal, -1 right) ---------------
  // style 'stepped' (level lengths of `stepL`), 'slope' (the top follows the ground); merlons on the outer parapet
  const runWall = (pts, { H = 9, T = 2.6, out = 1, style = 'stepped', stepL = 9, batter = 0.06, kind = 0, inner = 0.9, merlon = [1.0, 1.0, 0.9], sets = LV } = {}) => {
    const S = []; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 2)); for (let k = 0; k <= n; k++) { if (i > 0 && k === 0) continue; const t = k / n; S.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } }
    const acc = [0]; for (let i = 1; i < S.length; i++) acc.push(acc[i - 1] + Math.hypot(S[i][0] - S[i - 1][0], S[i][1] - S[i - 1][1]));
    const g = S.map(p => G(p[0], p[1]));
    // tops: stepped lengths take their highest ground; slopes follow it; duplicate samples make the risers
    const smp = [];
    if (style === 'stepped') { let s0 = 0; while (s0 < S.length - 1) { let s1 = s0; while (s1 < S.length - 1 && acc[s1 + 1] - acc[s0] <= stepL + 0.01) s1++; if (s1 === s0) s1++; let top = -1e9; for (let i = s0; i <= s1; i++) top = Math.max(top, g[i]); for (let i = s0; i <= s1; i++) smp.push({ i, top: top + H }); s0 = s1; } }
    else for (let i = 0; i < S.length; i++) smp.push({ i, top: g[i] + H });
    const fr = smp.map(({ i, top }) => { const a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, i + 1)], d = norm([b[0] - a[0], 0, b[1] - a[1]]), n = mul([-d[2], 0, d[0]], out); const drop = RU > 0.05 ? H * Math.min(0.85, RU * 0.9) * Math.max(0, 0.35 + 0.65 * Math.sin(acc[i] * 0.21 + 1.7 * Math.sin(acc[i] * 0.067)) * Math.sin(acc[i] * 0.043 + 2)) : 0; /* ruin: jagged, broken tops */
      return { p: [S[i][0], 0, S[i][1]], d, n, top: top - drop, drop, base: g[i] - 1.2, u: acc[i], gi: g[i] }; });
    for (const gb of sets) {
      const lo = gb === far, strip = (A, B, nf, kindS = kind) => { for (let k = 0; k < fr.length - 1; k++) { const a0 = A(fr[k]), a1 = A(fr[k + 1]), b0 = B(fr[k]), b1 = B(fr[k + 1]); if (len(sub(a0, a1)) < 1e-4 && len(sub(b0, b1)) < 1e-4) continue; const fn = nf(fr[k], fr[k + 1]); quad(gb.masonry, [a0, a1, b1, b0], fn, [[fr[k].u, a0[1] - fr[k].gi + 1.2], [fr[k + 1].u, a1[1] - fr[k + 1].gi + 1.2], [fr[k + 1].u, b1[1] - fr[k + 1].gi + 1.2], [fr[k].u, b0[1] - fr[k].gi + 1.2]], kindS); } };
      const Ob = f => add(f.p, add(mul(f.n, T / 2 + batter * (f.top - f.base)), [0, f.base, 0])), Ot = f => add(f.p, add(mul(f.n, T / 2), [0, f.top, 0]));
      const Ib = f => add(f.p, add(mul(f.n, -T / 2), [0, f.base, 0])), It = f => add(f.p, add(mul(f.n, -T / 2), [0, f.top, 0]));
      const side = s => (f0, f1) => mul(norm(add(f0.n, f1.n)), s);
      strip(Ob, Ot, side(1)); strip(It, Ib, side(-1));
      // walk: the top between the parapets (paving), risers at the steps
      for (let k = 0; k < fr.length - 1; k++) { const f0 = fr[k], f1 = fr[k + 1]; if (Math.abs(f0.top - f1.top) > 0.01 && len(sub(f0.p, f1.p)) < 1e-4) { const lo2 = Math.min(f0.top, f1.top), hi = Math.max(f0.top, f1.top), dn = f0.top > f1.top ? f0.d : mul(f0.d, -1), q = [add(f0.p, add(mul(f0.n, T / 2 + 0.6), [0, lo2, 0])), add(f0.p, add(mul(f0.n, -T / 2), [0, lo2, 0])), add(f0.p, add(mul(f0.n, -T / 2), [0, hi + inner, 0])), add(f0.p, add(mul(f0.n, T / 2 + 0.6), [0, hi + 1.4, 0]))]; quad(gb.masonry, q, dn, [[0, 0], [T, 0], [T, hi - lo2], [0, hi - lo2]], kind); continue; }
        const q = [add(f0.p, add(mul(f0.n, -T / 2), [0, f0.top, 0])), add(f1.p, add(mul(f1.n, -T / 2), [0, f1.top, 0])), add(f1.p, add(mul(f1.n, T / 2 - 0.6), [0, f1.top, 0])), add(f0.p, add(mul(f0.n, T / 2 - 0.6), [0, f0.top, 0]))];
        gb.paving.poly(q, upN(crs(sub(q[3], q[0]), sub(q[1], q[0]))), q.map(p => [p[0], p[2]]), rec0, 2); }
      // parapets: outer (with merlons), inner (low, plain)
      const par = (o0, o1, h) => { const A = f => add(f.p, add(mul(f.n, o0), [0, f.top, 0])), B = f => add(f.p, add(mul(f.n, o0), [0, f.top + h, 0])), Cc = f => add(f.p, add(mul(f.n, o1), [0, f.top + h, 0])), D2 = f => add(f.p, add(mul(f.n, o1), [0, f.top, 0])); strip(A, B, side(o0 > o1 ? 1 : -1)); strip(B, Cc, () => UP); strip(Cc, D2, side(o0 > o1 ? -1 : 1)); };
      par(T / 2, T / 2 - 0.6, 1.2);
      if (inner > 0 && !lo) par(-T / 2, -T / 2 + 0.45, inner);
      if (!lo && merlon) { const per = merlon[0] + merlon[2]; for (let u = per / 2; u < acc.at(-1) - merlon[0] / 2; u += per) { let k = 0; while (k < fr.length - 2 && fr[k + 1].u < u) k++; const f = fr[k], f1 = fr[Math.min(k + 1, fr.length - 1)]; if (f.drop > 0.3) continue; const t = f1.u > f.u ? (u - f.u) / (f1.u - f.u) : 0, p = add(f.p, mul(sub(f1.p, f.p), t)), top = f.top + (f1.top - f.top) * (style === 'stepped' ? 0 : t);
        box(gb.masonry, add(p, add(mul(f.n, T / 2 - 0.3), [0, top + 1.2 + merlon[1] / 2, 0])), mul(f.d, merlon[0] / 2), [0, merlon[1] / 2, 0], mul(f.n, 0.3), kind); } }
    }
    return { S, g, fr };
  };

  // ---- towers ---------------------------------------------------------------------------------------------------------
  // round: battered foot, arrow slits, a corbelled parapet (machicolations) and merlons, or a conical slate roof
  const roundTower = (cx, cz, R, H, { cone = true, slits = true, sets = LV, merl = true } = {}) => {
    if (RU > 0.05) { H *= 1 - RU * (0.25 + 0.45 * Math.abs(Math.sin(cx * 0.37 + cz * 0.11))); if (RU > 0.3) { cone = false; merl = false; } }
    let gmin = 1e9, gmax = -1e9; for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6, gg = G(cx + Math.cos(a) * R, cz + Math.sin(a) * R); gmin = Math.min(gmin, gg); gmax = Math.max(gmax, gg); }
    const b = [cx, gmin - 1.2, cz], Ht = gmax - gmin + 1.2 + H, cu = 2 * Math.PI * R, ns = Math.max(4, Math.round(cu / 5));
    const holes = slits ? [0.35, 0.65].flatMap((t, r) => Array.from({ length: ns }, (_, k) => ({ u: (k + 0.5 + r * 0.5) % ns * cu / ns + 0.01, v: Ht * t, w: 0.22, h: 1.6, shape: 'rect', depth: 0.9, pane: false, seed: k }))) : [];
    cut(drumS(b, R, 0), { u0: 0, u1: cu, v0: 0, v1: Ht, du: 1.6, dv: 2.5, holes, kind: 0, ref: p => sub(p, [cx, p[1], cz]) }, sets);
    for (const gb of sets) lathe(gb.masonry, b, [[R + 0.9, 0], [R + 0.9, 0.2], [R, (gmax - gmin) + 2.6]], gb === near ? 32 : 12, rec0, 0);
    const yt = gmin - 1.2 + Ht, cb = [cx, yt, cz];
    for (const gb of sets.filter(g2 => g2 !== far)) lathe(gb.masonry, [cx, 0, cz], [[R - 1.0, gmin - 1], [R - 1.0, yt]], 16, rec0, 0);
    for (const gb of sets) lathe(gb.masonry, cb, [[R, 0], [R + 0.6, 0.4], [R + 0.6, 1.8], [R + 0.05, 1.85], [R + 0.05, 1.9], [R - 0.5, 1.9], [R - 0.5, 0.6], [0.05, 0.6]], gb === near ? 32 : 12, rec0, 0);
    if (sets.includes(near)) for (let k = 0; k < Math.round(cu / 1.1); k++) { const a = k * 2 * Math.PI / Math.round(cu / 1.1), d = [Math.cos(a), 0, Math.sin(a)]; box(near.masonry, add(cb, add(mul(d, R + 0.3), [0, -0.25, 0])), mul(d, 0.3), [0, 0.25, 0], mul([-d[2], 0, d[0]], 0.2), 0); }
    if (RU > 0.3) return yt;
    if (cone) { for (const gb of sets) lathe(gb.roof, add(cb, [0, 1.6, 0]), [[R + 0.9, 0], [0.05, (R + 0.9) * 2.1]], gb === near ? 24 : 10, rec0, 0); return yt + 1.6 + (R + 0.9) * 2.1; }
    if (merl && sets.includes(near)) { const nm = Math.round(2 * Math.PI * (R + 0.4) / 1.9); for (let k = 0; k < nm; k++) { const a = k * 2 * Math.PI / nm, d = [Math.cos(a), 0, Math.sin(a)]; box(near.masonry, add(cb, add(mul(d, R + 0.3), [0, 2.35, 0])), mul(d, 0.28), [0, 0.45, 0], mul([-d[2], 0, d[0]], 0.5), 0); } }
    return yt + 2.8;
  };
  // square: four walls with slits, a corbelled crenellated top, corner bartizans when big
  const squareTower = (c, A, W, hx, hz, H, { turrets = false, windows = false, sets = LV } = {}) => {
    let gmin = 1e9, gmax = -1e9; for (const sa of [-1, 0, 1]) for (const sw of [-1, 0, 1]) { const q = add(c, add(mul(A, sa * hx), mul(W, sw * hz))), gg = G(q[0], q[2]); gmin = Math.min(gmin, gg); gmax = Math.max(gmax, gg); }
    if (RU > 0.05) { H *= 1 - RU * (0.25 + 0.4 * Math.abs(Math.sin(c[0] * 0.29 + c[2] * 0.17))); if (RU > 0.3) turrets = false; }
    const yb = gmin - 1.2, Ht = gmax - gmin + 1.2 + H, b = [c[0], yb, c[2]];
    for (const [o2, l2, off] of [[A, 2 * hz, hx], [mul(A, -1), 2 * hz, hx], [W, 2 * hx, hz], [mul(W, -1), 2 * hx, hz]]) {
      const U = norm(crs(UP, o2)), p0 = sub(add(b, mul(o2, off)), mul(U, l2 / 2)), n = Math.max(1, Math.round(l2 / 4.5)), holes = [];
      for (let k = 0; k < n; k++) for (const t of [0.3, 0.55, 0.8]) { const big = windows && t > 0.5; holes.push({ u: (k + 0.5) * l2 / n, v: (gmax - gmin + 1.2) + H * t, w: big ? 1.1 : 0.22, h: big ? 2.2 : 1.5, shape: big ? 'pointed' : 'rect', depth: 1.0, pane: !big ? false : undefined, glass: G_.plain, frame: big ? 0.15 : 0, frameKind: DS, tracery: big ? 'cross' : undefined, seed: k }); }
      cut((u, vv) => add(add(p0, mul(U, u)), [0, vv, 0]), { u0: 0, u1: l2, v0: 0, v1: Ht, du: 99, dv: 99, holes, kind: 0, ref: () => o2 }, sets);
    }
    for (const gb of sets.filter(g2 => g2 !== far)) box(gb.masonry, add(b, [0, Ht / 2, 0]), mul(A, hx - 1.1), [0, Ht / 2, 0], mul(W, hz - 1.1));
    const yt = yb + Ht, ct = [c[0], yt, c[2]];
    for (const gb of sets) { box(gb.masonry, add(ct, [0, 0.9, 0]), mul(A, hx + 0.55), [0, 0.9, 0], mul(W, hz + 0.55)); box(gb.masonry, add(ct, [0, 1.85, 0]), mul(A, hx - 0.1), [0, 0.05, 0], mul(W, hz - 0.1)); }
    if (sets.includes(near) && RU < 0.3) for (const [o2, l2, off, s2] of [[A, hz, hx, W], [mul(A, -1), hz, hx, W], [W, hx, hz, A], [mul(W, -1), hx, hz, A]]) { const nm = Math.round(2 * l2 / 1.9); for (let k = 0; k < nm; k++) box(near.masonry, add(ct, add(add(mul(o2, off + 0.3), mul(s2, -l2 + (k + 0.5) * 2 * l2 / nm)), [0, 2.25, 0])), mul(o2, 0.25), [0, 0.45, 0], mul(s2, 0.5), 0); }
    if (turrets) for (const sa of [-1, 1]) for (const sw of [-1, 1]) { const q = add(ct, add(mul(A, sa * (hx + 0.2)), mul(W, sw * (hz + 0.2)))); for (const gb of sets) { lathe(gb.masonry, add(q, [0, -3, 0]), [[0.05, 0], [1.3, 2.2], [1.3, 6]], gb === near ? 12 : 6, rec0, 0); lathe(gb.roof, add(q, [0, 3, 0]), [[1.6, 0], [0.04, 4.2]], gb === near ? 12 : 6, rec0, 0); } }
    return yt + 2.7;
  };
  // a gate passage through a block between two drum towers: arch, portcullis, machicolations over it
  const gatehouse = (c, A, Wd, len2, dep, H) => {
    const R = Math.min(dep * 0.5, (len2 - 5.4) / 4), cg = G(c[0], c[2]), yb = cg - 1.2, Hb = H + 1.2;
    for (const s of [-1, 1]) { const q = add(c, add(mul(A, s * (len2 / 2 - R)), mul(Wd, dep / 2 - R * 0.8))); roundTower(q[0], q[2], R, H + 3, { cone: kb(K, 'cones', hh(3, s, 1) < 0.5) }); }
    const bw = len2 - 2 * R + 1.0, aw = Math.min(4.2, bw * 0.55), ah = Math.min(H * 0.55, 6.5), U = A;
    for (const s of [1, -1]) {
      const o2 = mul(Wd, s), p0 = sub(add([c[0], yb, c[2]], mul(o2, dep / 2)), mul(norm(crs(UP, o2)), bw / 2)), Un = norm(crs(UP, o2));
      cut((u, vv) => add(add(p0, mul(Un, u)), [0, vv, 0]), { u0: 0, u1: bw, v0: 0, v1: Hb, du: 99, dv: 99, holes: [{ u: bw / 2, v: 1.2, w: aw, h: ah, shape: s > 0 ? 'pointed' : 'round', depth: s > 0 ? dep : 0.05, pane: false, back: false, frame: s > 0 ? 0.4 : 0, frameKind: DS }], kind: 0, ref: () => o2 });
      void U;
    }
    for (const s of [-1, 1]) for (const gb of LV) box(gb.masonry, add([c[0], yb + Hb / 2, c[2]], mul(A, s * (aw / 2 + (bw / 2 - aw / 2) / 2))), mul(A, (bw / 2 - aw / 2) / 2 - 0.05), [0, Hb / 2 - 0.05, 0], mul(Wd, dep / 2 - 0.1));
    for (const gb of LV) box(gb.masonry, add([c[0], yb + 1.2 + ah + (Hb - 1.2 - ah) / 2 + 0.05, c[2]], [0, 0, 0]), mul(A, aw / 2 + 0.1), [0, (Hb - 1.2 - ah) / 2 - 0.05, 0], mul(Wd, dep / 2 - 0.1));
    const pf = add(add([c[0], cg, c[2]], mul(Wd, dep / 2 - 1.4)), [0, 1.6, 0]); /* portcullis, two-thirds raised */
    for (let k = 0; k <= 7; k++) near.metal.beam(add(pf, mul(A, -aw / 2 + 0.2 + k * (aw - 0.4) / 7)), add(add(pf, mul(A, -aw / 2 + 0.2 + k * (aw - 0.4) / 7)), [0, ah - 1.5, 0]), 0.05, 0.05, rec0, M_.dark);
    for (let k = 0; k <= 5; k++) near.metal.beam(add(add(pf, mul(A, -aw / 2 + 0.2)), [0, k * (ah - 1.5) / 5, 0]), add(add(pf, mul(A, aw / 2 - 0.2)), [0, k * (ah - 1.5) / 5, 0]), 0.05, 0.05, rec0, M_.dark);
    const ct = [c[0], yb + Hb, c[2]];
    for (const gb of LV) box(gb.masonry, add(ct, add(mul(Wd, 0.5), [0, 0.9, 0])), mul(A, bw / 2), [0, 0.9, 0], mul(Wd, dep / 2 + 0.5));
    for (let k = 0; k < Math.round(bw / 1.9); k++) for (const s of [-1, 1]) box(near.masonry, add(ct, add(add(mul(A, -bw / 2 + (k + 0.5) * bw / Math.round(bw / 1.9)), mul(Wd, s * (dep / 2 + 0.7) + 0.5)), [0, 2.25, 0])), mul(A, 0.5), [0, 0.45, 0], mul(Wd, 0.25));
    floorGrid([[c[0] - 1, c[2] - 1], [c[0] + 1, c[2] - 1], [c[0] + 1, c[2] + 1], [c[0] - 1, c[2] + 1]].map((p, i) => { const q = add(c, add(mul(A, (i === 0 || i === 3 ? -1 : 1) * aw / 2), mul(Wd, (i < 2 ? -1 : 1) * (dep / 2 + 0.5)))); return [q[0], q[2]]; }), 1.2, 0.04, [near, mid]);
  };

  const L = P0.hl * 2, W = P0.hw * 2, hw = P0.hw, Fo = mul(W3, fs); /* Fo: outward, across the long axis */
  if (v.recipe === 'citywall' || v.recipe === 'greatwall') {
    const great = v.recipe === 'greatwall', a0 = at2(-P0.hl), a1 = at2(P0.hl), out = Math.sign(dot([-A3[2], 0, A3[0]], Fo)) || 1;
    runWall([a0, a1], great ? { H: kv(K, 'wallHeight', 7.5), T: Math.min(W - 1.2, 5.5), style: 'slope', inner: 1.0, kind: 0, merlon: kb(K, 'merlons', true) ? [1.4, 1.1, 0.7] : null, batter: 0.08, out } : { H: kv(K, 'wallHeight', 9 + hh(1, 1, 1) * 2), T: Math.min(W - 0.4, 2.8), style: 'stepped', stepL: kv(K, 'stepLength', 9), inner: 0.9, merlon: kb(K, 'merlons', true) ? [1.0, 1.0, 0.9] : null, out });
    if (great) for (let s = 6; s < L - 6; s += 14) { const p = add(C, add(mul(A3, -P0.hl + s), mul(Fo, -hw - 0.6))), q = [p[0], G(p[0], p[2]), p[2]]; for (const gb of [near]) box(gb.masonry, add(q, [0, 0.4, 0]), mul(A3, 0.8), [0, 0.6, 0], mul(Fo, 0.4)); }
    floorGrid(v.poly, 2.5, -0.6, [far]);
    return;
    function at2(a) { const p = add(C, mul(A3, a)); return [p[0], p[2]]; }
  }
  // the wall's outer side is the footprint's front: runWall's out flips so that the merlons face it
  void Fo;

  if (v.recipe === 'walltower') {
    const R = Math.min(P0.hl, P0.hw) * 0.98, sq = K.shape != null ? kv(K, 'shape', 0) > 0.5 : hh(2, 1, 1) < 0.3;
    if (sq) squareTower(C, A3, W3, P0.hl * 0.95, P0.hw * 0.95, kv(K, 'towerHeight', 12 + hh(2, 2, 1) * 3), {});
    else roundTower(C[0], C[2], R, kv(K, 'towerHeight', 11 + hh(2, 2, 1) * 4), { cone: kb(K, 'cone', hh(2, 3, 1) < 0.55) });
    return;
  }
  if (v.recipe === 'watchtower') { squareTower(C, A3, W3, P0.hl * 0.95, P0.hw * 0.95, kv(K, 'towerHeight', 9 + hh(2, 2, 1) * 3), { windows: true }); return; }
  if (v.recipe === 'gatehouse') { gatehouse(C, A3, Fo, L, W, kv(K, 'height', 10 + hh(4, 1, 1) * 2)); return; }

  if (v.recipe === 'castle') {
    // a curtain wall round the footprint (inset), round towers at the corners, a gatehouse in the front wall, a square
    // keep with corner turrets at the back, a great hall against one side wall, a bailey floor that follows the ground
    const ins = 4.5, poly = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sa, sw]) => { const p = add(C, add(mul(A3, sa * (P0.hl - ins)), mul(Fo, sw * (hw - ins)))); return [p[0], p[2]]; });
    // poly[0]→poly[1] runs along the front (Fo negative side is inward? front is +Fo: corners with sw = 1 are the front)
    // a moat round the curtain (knob): carved and declared as water; the bailey floor stays inside it; a bridge at the gate
    const moat = kb(K, 'moat', false), ring2 = (d) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sa, sw]) => { const p = add(C, add(mul(A3, sa * (P0.hl - d)), mul(Fo, sw * (hw - d)))); return [p[0], p[2]]; });
    if (moat) { const gm = G(C[0], C[2]); if (x.water) x.water.push({ id: 'moat' + C.map(q => q.toFixed(1)).join(','), level: gm - 0.9, seed: ring2(1.5)[0], bounds: [C[0] - P0.hl - 10, C[2] - hw - 10, 2 * P0.hl + 20, 2 * hw + 20], carve: [{ outer: ring2(0.3), inner: ring2(2.9), floor: gm - 3 }] });
      floorGrid(ring2(2.9), 3, 0.05); const gp = add(C, mul(Fo, hw - 1.6)); for (const gb of [near, mid]) box(gb.wood, [gp[0], G(gp[0], gp[2]) + 0.15, gp[2]], mul(A3, 2.2), [0, 0.12, 0], mul(Fo, 1.9), woodPack(W_.plank, 3, 3)); }
    else floorGrid(v.poly, 3, 0.05);
    const H = kv(K, 'wallHeight', 9 + hh(5, 1, 1) * 2), Rt = 4.2, cw = 2.6;
    const cen = [C[0], C[2]], outSide = (a, b) => { const d = [b[0] - a[0], b[1] - a[1]], n = [-d[1], d[0]], m = [(a[0] + b[0]) / 2 - cen[0], (a[1] + b[1]) / 2 - cen[1]]; return Math.sign(n[0] * m[0] + n[1] * m[1]) || 1; };
    for (let i = 0; i < 4; i++) {
      const a = poly[i], b = poly[(i + 1) % 4], d = [b[0] - a[0], b[1] - a[1]], L2 = Math.hypot(d[0], d[1]), dn = [d[0] / L2, d[1] / L2];
      const front = Math.abs(dot([d[0], 0, d[1]], Fo)) < 0.1 && dot([(a[0] + b[0]) / 2 - cen[0], 0, (a[1] + b[1]) / 2 - cen[1]], Fo) > 0;
      const tr = Rt * 0.8, p0 = [a[0] + dn[0] * tr, a[1] + dn[1] * tr], p1 = [b[0] - dn[0] * tr, b[1] - dn[1] * tr];
      if (front) { const gl = 16, mA = [(a[0] + b[0]) / 2 - dn[0] * gl / 2, (a[1] + b[1]) / 2 - dn[1] * gl / 2], mB = [(a[0] + b[0]) / 2 + dn[0] * gl / 2, (a[1] + b[1]) / 2 + dn[1] * gl / 2]; runWall([p0, mA], { H, T: cw, out: outSide(a, b) }); runWall([mB, p1], { H, T: cw, out: outSide(a, b) }); gatehouse([(a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2], norm([dn[0], 0, dn[1]]), Fo, gl, 9, H + 1); }
      else runWall([p0, p1], { H, T: cw, out: outSide(a, b) });
      roundTower(a[0], a[1], Rt, H + 4, { cone: hh(6, i, 1) < kv(K, 'cones', 0.5) });
    }
    // the keep at the back, the hall along a side
    const kc = add(C, add(mul(A3, (hh(7, 1, 1) < 0.5 ? -1 : 1) * (P0.hl - ins - 11)), mul(Fo, -(hw - ins - 11)))), ks = 7.5;
    squareTower(kc, A3, W3, ks, ks, kv(K, 'keepHeight', 22 + hh(7, 2, 1) * 6), { turrets: true, windows: true });
    const hc = add(C, add(mul(A3, 0), mul(Fo, -(hw - ins - 6.5)))), hl2 = Math.min(14, P0.hl - ins - 22), hy = G(hc[0], hc[2]);
    if (hl2 > 5 && kb(K, 'hall', true) && RU < 0.6) {
      const hb = [hc[0], hy - 0.5, hc[2]], Hh = 8;
      for (const [o2, l2, off] of [[Fo, 2 * hl2, 5], [A3, 10, hl2], [mul(A3, -1), 10, hl2]]) { const U = norm(crs(UP, o2)), p0 = sub(add(hb, mul(o2, off)), mul(U, l2 / 2)), n = Math.max(1, Math.round(l2 / 4.5)); cut((u, vv) => add(add(p0, mul(U, u)), [0, vv, 0]), { u0: 0, u1: l2, v0: 0, v1: Hh, du: 99, dv: 99, holes: Array.from({ length: n }, (_, k) => ({ u: (k + 0.5) * l2 / n, v: 3.2, w: 1.4, h: 3.6, shape: 'pointed', depth: 0.8, glass: G_.plain, frame: 0.18, frameKind: DS, tracery: 'lights2', seed: k })), kind: 0, ref: () => o2 }); }
      for (const gb of [near, mid]) box(gb.masonry, add(hb, [0, Hh / 2, 0]), mul(A3, hl2 - 0.8), [0, Hh / 2, 0], mul(Fo, 4.2));
      const S2 = norm(crs(UP, A3)), rise = 5.5 * 0.9;
      for (const gb of LV) for (const s of [-1, 1]) { const e0 = add(hb, add(add(mul(A3, -hl2 - 0.4), mul(S2, s * 5.6)), [0, Hh, 0])), e1 = add(hb, add(add(mul(A3, hl2 + 0.4), mul(S2, s * 5.6)), [0, Hh, 0])), r1 = add(hb, add(mul(A3, hl2 + 0.4), [0, Hh + rise, 0])), r0 = add(hb, add(mul(A3, -hl2 - 0.4), [0, Hh + rise, 0])); gb.roof.poly([e0, e1, r1, r0], norm(add(mul(S2, s * 0.9), UP)), [[0, 0], [2 * hl2, 0], [2 * hl2, 7], [0, 7]], rec0, 0); }
      for (const gb of LV) for (const s of [-1, 1]) { const t = [add(hb, add(add(mul(A3, s * hl2), mul(S2, -5)), [0, Hh, 0])), add(hb, add(add(mul(A3, s * hl2), mul(S2, 5)), [0, Hh, 0])), add(hb, add(mul(A3, s * hl2), [0, Hh + rise, 0]))]; gb.masonry.poly(t, mul(A3, s), t.map(p => [dot(p, S2), p[1] - y0]), rec0, 0); }
    }
    return;
  }

  if (v.recipe === 'starfort') {
    // a bastioned trace (pentagon or hexagon): each side a curtain between two bastions with flanks and faces meeting
    // at a salient; a battered stone scarp, an earth rampart with its parapet, a ditch, a counterscarp, a glacis
    const nB = Math.round(kv(K, 'bastions', hh(8, 1, 1) < 0.6 ? 5 : 6)), Rv = Math.min(P0.hl, hw) * 0.62, cen = [C[0], C[2]], ph = Math.atan2(Fo[2], Fo[0]);
    const Vt = Array.from({ length: nB }, (_, k) => { const a = ph + (k + 0.5) * 2 * Math.PI / nB; return [cen[0] + Math.cos(a) * Rv, cen[1] + Math.sin(a) * Rv]; });
    const trace = [];
    for (let k = 0; k < nB; k++) {
      const V = Vt[k], V1 = Vt[(k + 1) % nB], e = [V1[0] - V[0], V1[1] - V[1]], el = Math.hypot(...e), en = [e[1] / el, -e[0] / el], m = [(V[0] + V1[0]) / 2 - cen[0], (V[1] + V1[1]) / 2 - cen[1]], so = Math.sign(en[0] * m[0] + en[1] * m[1]) || 1, no = [en[0] * so, en[1] * so];
      const rad = [(V[0] - cen[0]) / Rv, (V[1] - cen[1]) / Rv], S = [V[0] + rad[0] * Rv * 0.16, V[1] + rad[1] * Rv * 0.16];
      const A = [V[0] + e[0] * 0.3, V[1] + e[1] * 0.3], B = [V[0] + e[0] * 0.7, V[1] + e[1] * 0.7], fl = Rv * 0.09;
      trace.push(S, [A[0] + no[0] * fl, A[1] + no[1] * fl], A, B, [B[0] + no[0] * fl, B[1] + no[1] * fl]);
    }
    const nT = trace.length, ccw = trace.reduce((s, p, i) => { const q = trace[(i + 1) % nT]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) > 0;
    const off = (d) => trace.map((p, i) => { const a = trace[(i - 1 + nT) % nT], b = trace[(i + 1) % nT], e0 = norm([p[0] - a[0], 0, p[1] - a[1]]), e1 = norm([b[0] - p[0], 0, b[1] - p[1]]), n0 = ccw ? [e0[2], 0, -e0[0]] : [-e0[2], 0, e0[0]], n1 = ccw ? [e1[2], 0, -e1[0]] : [-e1[2], 0, e1[0]], m = norm(add(n0, n1)), k = Math.min(3, 1 / Math.max(0.3, dot(m, n0))); return [p[0] + m[0] * d * k, p[1] + m[2] * d * k]; });
    const Hs = kv(K, 'rampart', 7.5), DW = kv(K, 'ditch', 16), ring3 = (pts, dy, rel = true) => pts.map(p => [p[0], (rel ? G(p[0], p[1]) : 0) + dy, p[1]]);
    const band = (gbKey, inner, outer, kindB = 0, sets = LV) => { for (const gb of sets) loft(gb[gbKey], [inner, outer], rec0, kindB, { orient: () => UP }); };
    const wallRing = (pts, yb, yt, kindW = 0, sets = LV, inward = false) => { for (const gb of sets) loft(gb.masonry, [pts.map((p, i) => [p[0], yb[i], p[1]]), pts.map((p, i) => [p[0], yt[i], p[1]])], rec0, kindW, { orient: (i, j, p) => { const q = [p[0] - cen[0], 0, p[2] - cen[1]]; return inward ? mul(q, -1) : q; } }); };
    const gT = trace.map(p => G(p[0], p[1])), top = Math.max(...gT) + Hs;
    const scarpTop = trace, scarpFoot = off(Hs * 0.18);
    // a wet ditch: the ditch is carved 3.2 m into the ground and declared as water (the host floods it with the shared water)
    const wetD = kb(K, 'wetDitch', true), gAvg = gT.reduce((q, g) => q + g, 0) / gT.length, dig = wetD ? 3.6 : 1.2;
    wallRing(scarpFoot, scarpFoot.map(p => G(p[0], p[1]) - dig), trace.map(() => top), ST);
    // cordon, earth parapet (sod) with an inner banquette, terreplein, inner slope down to the parade
    const cord = off(0.25); wallRing(cord, cord.map(() => top - 0.4), cord.map(() => top), DS, [near, mid]);
    band('roof', ring3(trace, top, false), ring3(off(0.25), top, false), 0, [near, mid]);
    const p1 = off(-1.0), p2 = off(-5.5), p3 = off(-7.0), t1 = off(-14), t2 = off(-22);
    for (const gb of LV) { loft(gb.roof, [ring3(trace, top, false), ring3(p1, top + 2.2, false), ring3(p2, top + 2.0, false), ring3(p3, top + 1.0, false)], rec0, 0, { orient: () => UP }); loft(gb.paving, [ring3(p3, top + 1.0, false), ring3(t1, top, false)], rec0, 6, { orient: () => UP }); loft(gb.roof, [ring3(t1, top, false), ring3(t2, 0.3)], rec0, 0, { orient: () => UP }); }
    // ditch floor, counterscarp, glacis falling away to the field
    const c1 = off(Hs * 0.18 + DW), c2 = off(Hs * 0.18 + DW + 0.5), g1 = off(Hs * 0.18 + DW + 26);
    if (!wetD) for (const gb of LV) { loft(gb.roof, [ring3(scarpFoot, 0.06), ring3(c1, 0.06)], rec0, 0, { orient: () => UP }); }
    if (wetD && x.water) x.water.push({ id: 'ditch' + C.map(q => q.toFixed(1)).join(','), level: gAvg - 1.1, seed: [(scarpFoot[2][0] + c1[2][0]) / 2, (scarpFoot[2][1] + c1[2][1]) / 2], bounds: [C[0] - P0.hl - 20, C[2] - hw - 20, 2 * P0.hl + 40, 2 * hw + 40], carve: [{ outer: c1, inner: scarpFoot, floor: gAvg - 3.2 }] });
    wallRing(c1, c1.map(p => G(p[0], p[1]) - dig), c1.map(p => G(p[0], p[1]) + 1.6), ST, LV, true);
    for (const gb of LV) loft(gb.roof, [ring3(c1, 1.6), ring3(c2, 1.6), ring3(g1, 0.1)], rec0, 0, { orient: () => UP });
    // sentry boxes on the salients, a gate in the front curtain with a timber bridge over the ditch
    for (let k = 0; k < nB; k++) { const S = trace[k * 5], rad = norm([S[0] - cen[0], 0, S[1] - cen[1]]), q = add([S[0], top + 0.6, S[1]], mul(rad, -0.6)); for (const gb of [near, mid]) { lathe(gb.masonry, add(q, [0, -1.6, 0]), [[0.05, 0], [1.0, 1.4], [1.0, 4.0]], 12, rec0, DS); lathe(gb.roof, add(q, [0, 2.4, 0]), domeProfile(1.15, 1.0, 6), 12, rec0, 0); } }
    let gi = 0, best = -1e9; for (let k = 0; k < nB; k++) { const A = trace[k * 5 + 2], B = trace[k * 5 + 3], m = [(A[0] + B[0]) / 2 - cen[0], 0, (A[1] + B[1]) / 2 - cen[1]]; if (dot(norm(m), Fo) > best) { best = dot(norm(m), Fo); gi = k; } }
    { const A = trace[gi * 5 + 2], B = trace[gi * 5 + 3], m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], o2 = norm([m[0] - cen[0], 0, m[1] - cen[1]]), U = norm(crs(UP, o2)), gw = 4.4, gy = G(m[0], m[1]);
      const p0 = add([m[0], gy - 1.2, m[1]], add(mul(o2, 0.6), mul(U, -5))); cut((u, vv) => add(add(p0, mul(U, u)), [0, vv, 0]), { u0: 0, u1: 10, v0: 0, v1: top - gy + 1.8, du: 99, dv: 99, holes: [{ u: 5, v: 1.2, w: gw, h: 5.2, shape: 'round', depth: 1.2, pane: false, frame: 0.5, frameKind: DS }], kind: DS, ref: () => o2 });
      for (const gb of [near, mid]) { const b0 = add([m[0], gy + 0.3, m[1]], mul(o2, 1.2)); for (const s of [-1, 1]) gb.wood.beam(add(b0, mul(U, s * 2.2)), add(add(b0, mul(o2, 17)), mul(U, s * 2.2)), 0.18, 0.25, rec0, woodPack(W_.raw, 0.4, 17)); for (let t = 0; t < 34; t++) gb.wood.beam(add(add(b0, mul(o2, 0.25 + t * 0.5)), [0, 0.3, 0]), add(add(add(b0, mul(o2, 0.25 + t * 0.5)), mul(U, 0.01)), [0, 0.3, 0]), 2.4, 0.08, rec0, woodPack(W_.plank, 2.4, 0.4), undefined, o2); } }
    // barracks round the parade
    if (!wetD) floorGrid(v.poly, 6, 0.02, LV, 'roof'); floorGrid(t2, 4, 0.08, LV);
    if (kb(K, 'barracks', true)) for (let k = 0; k < nB; k++) { if (k === gi) continue; const A = trace[k * 5 + 2], B = trace[k * 5 + 3], m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], o2 = norm([m[0] - cen[0], 0, m[1] - cen[1]]), q = [m[0] - o2[0] * 34, 0, m[1] - o2[2] * 34], U = norm(crs(UP, o2)), bl = Math.hypot(B[0] - A[0], B[1] - A[1]) * 0.3, gq = G(q[0], q[2]);
      for (const gb of LV) box(gb.masonry, [q[0], gq + 3.2, q[2]], mul(U, bl), [0, 3.6, 0], mul(o2, 5), 0);
      for (const gb of LV) for (const s of [-1, 1]) gb.roof.poly([add([q[0], gq + 6.8, q[2]], add(mul(U, -bl - 0.4), mul(o2, s * 5.5))), add([q[0], gq + 6.8, q[2]], add(mul(U, bl + 0.4), mul(o2, s * 5.5))), add([q[0], gq + 10.3, q[2]], mul(U, bl + 0.4)), add([q[0], gq + 10.3, q[2]], mul(U, -bl - 0.4))], norm(add(mul(o2, s * 0.64), UP)), [[0, 0], [2 * bl, 0], [2 * bl, 6.5], [0, 6.5]], rec0, 0); }
    return;
  }
}
