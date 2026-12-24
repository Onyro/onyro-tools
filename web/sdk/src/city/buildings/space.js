// space.js: stations in orbit and bases on other worlds. Orbital types float at an `altitude` knob above their footprint
// (a host with no ground sets it freely). Recipes: torusstation (a Stanford torus: a ring tube with a glazed inner rim,
// spokes to a hub with a docking port, a tilted mirror ring, solar wings on the hub), oneill (an O'Neill cylinder:
// three land strips and three window strips along it, end caps, three hinged mirrors, a docking spindle; inside, the land
// faces inward with fields and little settlements), modularstation (a truss with pressurised modules clustered at its
// middle, solar array wings, radiators, docking ports, a docked capsule), dockinghub (a sphere with radial arms, ships
// docked at their ends), lunarbase (habitat tubes heaped with regolith, inflatable domes, a landing pad and lander, a
// rover, a solar farm, a mast), marsbase (greenhouse domes, habitat tubes, a landed rocket on its pad, a solar farm).
// Methods only: numbers and hashes.
import { woodPack, W_, M_, G_, glassPack } from './building.js';
import { loft, ring, lathe, geodesic, MK } from './scifi.js';
import { kv, kb } from './recipe-knobs.js';

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const UP = [0, 1, 0], WHITE = MK.composite;
const uvAuto = (p, n) => Math.abs(n[1]) > 0.7 ? [p[0], p[2] + 4096] : [p[0] * -n[2] + p[2] * n[0], p[1] + 64];
export const SPACE_RECIPES = ['torusstation', 'oneill', 'modularstation', 'dockinghub', 'lunarbase', 'marsbase'];

export function spaceRecipe(v, x) {
  const { out, rec0, hh, P0, THREE, frontN } = x, K = x.K || {}, near = out[0], mid = out[1], far = out[2], LV = [near, mid, far], y0 = v.y0;
  const A3 = [P0.ax[0], 0, P0.ax[1]], W3 = [P0.aw[0], 0, P0.aw[1]], hl = P0.hl, hw = P0.hw;
  const orbital = ['torusstation', 'oneill', 'modularstation', 'dockinghub'].includes(v.recipe), alt = orbital ? kv(K, 'altitude', 60) : 0;
  const C = [P0.c[0], y0 + alt, P0.c[1]];
  const at = (a, w, y = 0) => add(C, add(add(mul(A3, a), mul(W3, w)), [0, y, 0]));
  const box = (gb, c, ex, ey, ez, kind = WHITE, key = 'masonry') => gb[key].box(c, ex, ey, ez, rec0, kind, uvAuto, null);
  const tube = (p0, p1, r, sets = LV, kind = WHITE, caps = true) => { for (const gb of sets) (kind === WHITE ? gb.metal : gb.masonry).cyl(p0, p1, r, gb === near ? 24 : gb === mid ? 12 : 8, rec0, kind === WHITE ? M_.white : kind, { caps }); }; /* hulls: white painted metal */
  const line = (a, b, r, sets, kind = M_.white) => { for (const gb of sets) gb.metal.cyl(a, b, r, gb === near ? 6 : 3, rec0, kind, {}); };
  // a solar wing: a flat panel of cells on a mast between p0 and p1, width w (normal n)
  const wing = (p0, p1, w, n, sets = LV) => { const d = norm(sub(p1, p0)), s = norm(crs(d, n)), q = [add(p0, mul(s, -w / 2)), add(p1, mul(s, -w / 2)), add(p1, mul(s, w / 2)), add(p0, mul(s, w / 2))], L = len(sub(p1, p0));
    for (const gb of sets) for (const o of [1, -1]) gb.glass.poly(q.map(p => add(p, mul(n, o * 0.03))), mul(n, o), [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, glassPack(0.4, Math.min(3.1, w), Math.min(3.1, L), G_.solar)); line(p0, p1, 0.12, [near, mid]); };
  // a torus round axis ax (unit) at c: ring radius R, tube radius r; glazed band on the inner side when glazed
  const torus = (c, ax, R, r, glazed = true) => {
    const e1 = norm(Math.abs(ax[1]) > 0.9 ? crs(ax, [1, 0, 0]) : crs(ax, UP)), e2 = crs(ax, e1);
    for (const gb of LV) { const m = gb === near ? 96 : gb === mid ? 48 : 24, k = gb === near ? 20 : 10, rings = [];
      for (let i = 0; i <= m; i++) { const a = i * 2 * Math.PI / m, rd = add(mul(e1, Math.cos(a)), mul(e2, Math.sin(a))), cc = add(c, mul(rd, R)); rings.push(Array.from({ length: k }, (_, j) => { const b = j * 2 * Math.PI / k; return add(cc, add(mul(rd, Math.cos(b) * r), mul(ax, Math.sin(b) * r))); })); }
      loft(gb.masonry, rings, rec0, WHITE, { orient: (i, j, p) => sub(p, add(c, mul(add(mul(e1, Math.cos(i * 2 * Math.PI / m)), mul(e2, Math.sin(i * 2 * Math.PI / m))), R))) });
      if (glazed) { const g1 = [], g2 = []; for (let i = 0; i <= m; i++) { const a = i * 2 * Math.PI / m, rd = add(mul(e1, Math.cos(a)), mul(e2, Math.sin(a))), cc = add(c, mul(rd, R - r * 1.003)); g1.push(add(cc, mul(ax, -r * 0.45))); g2.push(add(cc, mul(ax, r * 0.45))); } loft(gb.glass, [g1, g2], rec0, glassPack(0.5, 3, 3, G_.glass), { open: true, swap: true, orient: (i, j, p) => sub(c, p) }); } }
    return { e1, e2 };
  };

  if (v.recipe === 'torusstation') {
    // a Stanford torus tilted a little: the ring, six spokes, the hub with a docking port, a mirror ring above it
    const R = Math.min(hl, hw) * 0.92, r = R * kv(K, 'tube', 0.12), tilt = kv(K, 'tilt', 15) * Math.PI / 180, ax = norm([Math.sin(tilt), Math.cos(tilt), 0]), nS = Math.round(kv(K, 'spokes', 6));
    const { e1, e2 } = torus(C, ax, R, r);
    for (let k = 0; k < nS; k++) { const a = k * 2 * Math.PI / nS, rd = add(mul(e1, Math.cos(a)), mul(e2, Math.sin(a))); tube(add(C, mul(rd, R * 0.14)), add(C, mul(rd, R - r * 0.9)), r * 0.22, LV, WHITE, false); }
    tube(add(C, mul(ax, -R * 0.14)), add(C, mul(ax, R * 0.14)), R * 0.14, LV); tube(add(C, mul(ax, R * 0.14)), add(C, mul(ax, R * 0.3)), R * 0.05, LV, M_.dark);
    for (const gb of [near, mid]) { const mc = add(C, mul(ax, R * 0.55)), rings = [0, 1].map(t => Array.from({ length: 49 }, (_, i) => { const a = i * 2 * Math.PI / 48, rd = add(mul(e1, Math.cos(a)), mul(e2, Math.sin(a))); return add(mc, add(mul(rd, R * (0.85 + t * 0.25)), mul(ax, t * R * 0.08))); })); loft(gb.metal, rings, rec0, M_.white, { open: true, orient: () => mul(ax, -1) }); }
    for (const s of [-1, 1]) wing(add(C, mul(e1, s * R * 0.15)), add(C, mul(e1, s * R * 0.75)), R * 0.12, ax, [near, mid]);
    return;
  }
  if (v.recipe === 'oneill') {
    // an O'Neill cylinder lying along A: alternating land and window strips, end caps, three mirrors hinged at one end
    // opening out, a docking spindle; inside, the land strips face inward (fields, roads) with little settlements
    const L = 2 * hl, R = kv(K, 'radius', Math.min(hw * 0.7, L * 0.22)), ax = A3, e1 = W3, e2 = UP, c0 = add(C, mul(ax, -hl)), m = 6, n = 30, open = kv(K, 'mirrorOpen', 30) * Math.PI / 180;
    for (const gb of LV) for (let s = 0; s < m; s++) { const land = s % 2 === 0, a0 = s * 2 * Math.PI / m, a1 = (s + 1) * 2 * Math.PI / m, k = gb === near ? 10 : 4, rings = [];
      for (let i = 0; i <= n; i += gb === far ? 3 : 1) { const t = i / n; rings.push(Array.from({ length: k + 1 }, (_, j) => { const a = a0 + (a1 - a0) * j / k; return add(add(c0, mul(ax, L * t)), add(mul(e1, Math.cos(a) * R), mul(e2, Math.sin(a) * R))); })); }
      const o = (i, j, p) => { const q = sub(p, add(c0, mul(ax, dot(sub(p, c0), ax)))); return q; };
      loft(land ? gb.masonry : gb.glass, rings, rec0, land ? WHITE : glassPack(0.4, 3, 3, G_.skylight), { open: true, orient: o });
      if (land && gb !== far) loft(gb.paving, rings.map(r2 => r2.map(p => sub(p, mul(norm(o(0, 0, p)), 0.5)))), rec0, 7, { open: true, orient: (i, j, p) => mul(o(i, j, p), -1) });
      if (!land && gb !== far) { const hinge = add(add(c0, mul(ax, L)), add(mul(e1, Math.cos((a0 + a1) / 2) * R), mul(e2, Math.sin((a0 + a1) / 2) * R))), rd = norm(sub(hinge, add(c0, mul(ax, L)))), dirM = norm(add(mul(ax, -Math.cos(open)), mul(rd, Math.sin(open)))), side = norm(crs(dirM, rd)), w2 = R * 0.95;
        const q = [add(hinge, mul(side, -w2)), add(hinge, mul(side, w2)), add(add(hinge, mul(side, w2)), mul(dirM, L * 0.95)), add(add(hinge, mul(side, -w2)), mul(dirM, L * 0.95))], nn = norm(crs(side, dirM));
        for (const o2 of [1, -1]) gb.metal.poly(q, mul(nn, o2), [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, M_.white); }
    }
    for (const s of [0, 1]) for (const gb of LV) lathe(gb.masonry, add(c0, mul(ax, s * L)), [[R, 0], [R * 0.6, (s ? 1 : -1) * R * 0.15], [R * 0.12, (s ? 1 : -1) * R * 0.22], [0.05, (s ? 1 : -1) * R * 0.22]], gb === near ? 48 : 16, rec0, WHITE, { axis: ax });
    tube(add(c0, mul(ax, -R * 0.22)), add(c0, mul(ax, -R * 0.22 - R * 0.6)), R * 0.06, LV, M_.dark);
    // settlements on the inner land strips: clusters of small white blocks
    if (near) for (let s = 0; s < m; s += 2) for (let k = 0; k < 12; k++) { const t = 0.08 + 0.84 * hh(s, k, 1), a = (s + 0.2 + 0.6 * hh(s, k, 2)) * 2 * Math.PI / m, rd = add(mul(e1, Math.cos(a)), mul(e2, Math.sin(a))), p = add(add(c0, mul(ax, L * t)), mul(rd, R - 0.5)), up2 = mul(rd, -1), side = norm(crs(up2, ax)); for (let b = 0; b < 4; b++) { const q = add(add(p, mul(ax, (b - 1.5) * 9)), mul(side, (hh(s, k, b + 5) - 0.5) * 12)); box(near, add(q, mul(up2, 2.5)), mul(ax, 3), mul(up2, 2.5), mul(side, 3)); } }
    return;
  }
  if (v.recipe === 'modularstation') {
    // a long truss, a cluster of pressurised modules across its middle, solar wings in pairs at the truss ends, radiators,
    // a docked capsule at the forward port
    const L = 2 * hl, nW = Math.round(kv(K, 'wings', 4)), tw = 3;
    for (const s of [-1, 1]) { const p0 = at(s * 4, 0), p1 = at(s * hl, 0), d = norm(sub(p1, p0)), e = W3, Lt = len(sub(p1, p0)); for (let k = 0; k < 4; k++) { const o = add(mul(e, (k % 2 ? 1 : -1) * tw / 2), [0, (k < 2 ? 1 : -1) * tw / 2, 0]); line(add(p0, o), add(p1, o), 0.12, LV); } for (let t = 0; t < Lt; t += 3) for (const [o0, o1] of [[[-1, 1], [1, -1]], [[1, 1], [-1, -1]]]) line(add(add(p0, mul(d, t)), add(mul(e, o0[0] * tw / 2), [0, o0[1] * tw / 2, 0])), add(add(p0, mul(d, t + 3)), add(mul(e, o1[0] * tw / 2), [0, o1[1] * tw / 2, 0])), 0.05, [near]); }
    const mods = [[0, 0, 0, W3, 9], [0, 0, 0, mul(W3, -1), 9], [0, 0, 6, W3, 6], [0, 0, -6, W3, 6], [0, 0, 0, UP, 5], [0, 0, 0, [0, -1, 0], 5]];
    for (const [a, w, y, dir, l2] of mods) { const p0 = at(a, w, y), p1 = add(p0, mul(dir, l2)); tube(p0, p1, 2.1); for (const gb of [near]) for (let t = 1; t < l2; t += 2.2) gb.masonry.cyl(add(p0, mul(dir, t)), add(p0, mul(dir, t + 0.15)), 2.18, 24, rec0, WHITE, {}); }
    tube(at(0, 18, 0), at(0, 22, 0), 1.6, LV, M_.dark); for (const gb of LV) { lathe(gb.metal, at(0, 22, 0), [[1.9, 0], [1.9, 1.4], [0.6, 3.4], [0.05, 3.6]], 16, rec0, M_.white, { axis: W3 }); }
    for (let k = 0; k < nW; k++) { const s = k % 2 ? 1 : -1, a = s * (hl - 2 - Math.floor(k / 2) * 9), base = at(a, 0); for (const sd of [-1, 1]) wing(add(base, [0, sd * 2.5, 0]), add(base, [0, sd * 2.5 + sd * 34, 0]), 11, W3, LV); }
    for (const s of [-1, 1]) { const rb = at(s * hl * 0.45, 0, -2), q = [add(rb, mul(W3, 0)), add(rb, mul(W3, 13)), add(add(rb, mul(W3, 13)), mul(A3, 6)), add(rb, mul(A3, 6))]; for (const gb of [near, mid]) for (const o of [1, -1]) gb.masonry.poly(q, [0, o, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, WHITE); }
    return;
  }
  if (v.recipe === 'dockinghub') {
    // a sphere with radial arms ending in docking rings, ships docked at some of them
    const R = Math.min(hl, hw) * 0.18, nA = Math.round(kv(K, 'arms', 6)), Lr = Math.min(hl, hw) * 0.8;
    for (const gb of LV) { gb.masonry.dome(C, R, R, rec0, WHITE, gb === near ? 32 : 12, gb === near ? 12 : 5); gb.masonry.dome(C, R, -R, rec0, WHITE, gb === near ? 32 : 12, gb === near ? 12 : 5); }
    for (let k = 0; k < nA; k++) { const a = k * 2 * Math.PI / nA, d = norm(add(mul(A3, Math.cos(a)), mul(W3, Math.sin(a)))), e = add(C, mul(d, Lr)); tube(add(C, mul(d, R * 0.9)), e, R * 0.16, LV, WHITE, false); tube(e, add(e, mul(d, 2)), R * 0.3, LV, M_.dark);
      if (hh(k, 1, 1) < kv(K, 'docked', 0.6)) { const s0 = add(e, mul(d, 2)), sL = Lr * 0.45; tube(s0, add(s0, mul(d, sL)), R * 0.32, LV, M_.white); for (const gb of LV) lathe(gb.metal, add(s0, mul(d, sL)), [[R * 0.32, 0], [0.05, R * 0.9]], 16, rec0, M_.white, { axis: d }); for (const sd of [-1, 1]) { const sdv = norm(crs(d, UP)); for (const gb of [near, mid]) gb.metal.poly([add(s0, mul(d, sL * 0.2)), add(s0, mul(d, sL * 0.6)), add(add(s0, mul(d, sL * 0.3)), mul(sdv, sd * R * 1.2))], UP, [[0, 0], [1, 0], [0.5, 1]], rec0, M_.dark); } } }
    return;
  }
  // ---- surface bases --------------------------------------------------------------------------------------------------
  const habitat = (c, dir, L2, r, buried) => { const p0 = sub(c, mul(dir, L2 / 2)), p1 = add(c, mul(dir, L2 / 2)); tube(add(p0, [0, r * 0.7, 0]), add(p1, [0, r * 0.7, 0]), r, LV, WHITE);
    if (buried) for (const gb of LV) { const sd = norm(crs(UP, dir)), rings = [-1.25, -0.9, -0.5, 0, 0.5, 0.9, 1.25].map(t => [-0.55, -0.3, 0, 0.3, 0.55].map(u => add(add(add(c, mul(dir, u * L2 * 1.1)), mul(sd, t * r * 1.3)), [0, Math.max(0, (1.35 - Math.abs(t)) * r * 1.3 * (1 - Math.pow(Math.abs(u) / 0.6, 4))) + 0.05, 0]))); loft(gb.masonry, rings, rec0, 0, { open: true, orient: () => UP }); } };
  const pad = (c, R2) => { for (const gb of LV) gb.paving.poly(Array.from({ length: 24 }, (_, k) => add(c, [Math.cos(-k * Math.PI / 12) * R2, 0.05, Math.sin(-k * Math.PI / 12) * R2])), UP, Array.from({ length: 24 }, (_, k) => [Math.cos(-k * Math.PI / 12), Math.sin(-k * Math.PI / 12)]), rec0, 11 + R2 / 100); };
  const solarFarm = (c, n) => { for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const q = add(c, add(mul(A3, (i - n / 2) * 4.5), mul(W3, j * 5))); line(q, add(q, [0, 1.4, 0]), 0.08, [near, mid]); const n2 = norm([0, 1, 0.6]); wing(add(q, add(mul(A3, -2), [0, 1.5, 0])), add(q, add(mul(A3, 2), [0, 1.5, 0])), 3.4, n2, LV); } };
  if (v.recipe === 'lunarbase') {
    // tubes heaped with regolith against radiation, inflatable domes, a pad with a lander, a rover, solar, a mast
    const n = Math.round(kv(K, 'habitats', 4)), buried = kb(K, 'regolith', true);
    for (let k = 0; k < n; k++) habitat(at(-hl * 0.5 + k * 13, -hw * 0.3), A3, 12, 2.4, buried);
    for (let k = 0; k < 2; k++) { const c = at(-hl * 0.3 + k * 22, hw * 0.25); for (const gb of LV) lathe(gb.metal, c, [[7, 0], [6.6, 2.5], [4.6, 5.6], [0.05, 6.8]], gb === near ? 32 : 12, rec0, M_.white); }
    const pc = at(hl * 0.6, hw * 0.1); pad(pc, 14);
    const lb = add(pc, [0, 3, 0]); for (const gb of LV) { gb.metal.cyl(lb, add(lb, [0, 3.5, 0]), 2.2, 8, rec0, M_.bronze, { caps: true }); lathe(gb.metal, add(lb, [0, 3.5, 0]), [[2.0, 0], [1.6, 2.2], [0.05, 2.6]], 12, rec0, M_.white); }
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4, f = add(pc, [Math.cos(a) * 3.6, 0.2, Math.sin(a) * 3.6]); line(f, add(lb, [Math.cos(a) * 1.8, 0.5, Math.sin(a) * 1.8]), 0.1, LV, M_.white); }
    const rv = at(hl * 0.2, -hw * 0.75, 1.0); for (const gb of [near, mid]) { box(gb, rv, mul(A3, 2.2), [0, 0.4, 0], mul(W3, 1.2), M_.white, 'metal'); for (const sa of [-1, 1]) for (const sw of [-1, 1]) gb.metal.cyl(add(rv, add(mul(A3, sa * 1.6), add(mul(W3, sw * 1.3), [0, -0.5, 0]))), add(rv, add(mul(A3, sa * 1.6), add(mul(W3, sw * 1.6), [0, -0.5, 0]))), 0.5, 10, rec0, M_.dark, { caps: true }); }
    solarFarm(at(-hl * 0.6, hw * 0.6), 6);
    line(at(-hl * 0.85, -hw * 0.8), at(-hl * 0.85, -hw * 0.8, 14), 0.2, LV); for (const gb of [near, mid]) { const dc = at(-hl * 0.85, -hw * 0.8, 14); gb.metal.dome(dc, 2.2, -1.0, rec0, M_.white, 16, 4); }
    return;
  }
  if (v.recipe === 'marsbase') {
    // glass greenhouse domes over green beds, habitat tubes, a tall rocket on its pad, a solar farm
    const n = Math.round(kv(K, 'domes', 3)), Hr = kv(K, 'rocketHeight', 50);
    for (let k = 0; k < n; k++) { const c = at(-hl * 0.55 + k * 20, hw * 0.25), Rd = 8; for (const gb of LV) { const tris = geodesic(c, Rd, gb === near ? 3 : 2); for (const t of tris) { const nn = norm(sub(mul(add(add(t[0], t[1]), t[2]), 1 / 3), c)); gb.glass.poly(t, nn, [[0, 0], [1, 0], [0.5, 1]], rec0, glassPack(0.3, 2, 2, G_.canopy)); } gb.paving.poly(Array.from({ length: 20 }, (_, j) => add(c, [Math.cos(-j * Math.PI / 10) * (Rd - 0.4), 0.06, Math.sin(-j * Math.PI / 10) * (Rd - 0.4)])), UP, Array.from({ length: 20 }, (_, j) => [j, 0]), rec0, 7); } }
    for (let k = 0; k < 3; k++) habitat(at(-hl * 0.5 + k * 16, -hw * 0.3), A3, 14, 2.6, false);
    const pc = at(hl * 0.6, 0); pad(pc, 18);
    const rb = add(pc, [0, 0.2, 0]), rr = 4.5; for (const gb of LV) { gb.metal.cyl(rb, add(rb, [0, Hr * 0.8, 0]), rr, gb === near ? 32 : 12, rec0, M_.white, {}); lathe(gb.metal, add(rb, [0, Hr * 0.8, 0]), [[rr, 0], [rr * 0.9, Hr * 0.08], [rr * 0.55, Hr * 0.16], [0.05, Hr * 0.2]], gb === near ? 32 : 12, rec0, M_.white); }
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, d = [Math.cos(a), 0, Math.sin(a)]; for (const gb of [near, mid]) gb.metal.poly([add(rb, add(mul(d, rr), [0, 1, 0])), add(rb, add(mul(d, rr), [0, 9, 0])), add(rb, add(mul(d, rr + 3.5), [0, 1, 0]))], [-d[2], 0, d[0]], [[0, 0], [0, 1], [1, 0]], rec0, M_.dark); }
    solarFarm(at(-hl * 0.6, -hw * 0.7), 7);
    return;
  }
}
