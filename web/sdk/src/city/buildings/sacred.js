// sacred.js: the great religious buildings that need arches other than round, tracery, onion and bulbous domes and
// self-similar towers. Gothic cathedral (lancets with tracery, rose windows, flying buttresses, spires), Ottoman
// mosque (cascading domes, a ring of windows at the dome's foot, pencil minarets), Persian four-iwan mosque (pishtaq
// portals with pointed recesses, a bulbous tiled dome, lattice screens), Mughal tomb (chamfered block, iwans, an onion
// dome on a drum, chhatris, minarets), Russian church (zakomary, five onion domes, kokoshniki, a tented bell tower),
// Hindu Nagara temple (a curvilinear shikhara of courses with miniature shikharas clustered on it, an amalaka, a pillared
// mandapa under a stepped roof) and a Byzantine domed basilica (shallow dome on forty windows, half-domes, exedrae).
// Openings go through curved.js shellCut, so every one is a real hole with a reveal. Methods only: numbers and hashes.
import { woodPack, W_, M_, G_, glassPack, IN_K, IN_W } from './building.js';
import { loft, ring, lathe } from './scifi.js';
import { shellCut, drumS, revS, domeProfile, domeRibs, onionProfile, archOutline } from './curved.js';
import { kv, kb } from './recipe-knobs.js';

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const UP = [0, 1, 0], DS = 12, ST = 13;
const uvAuto = (p, n) => Math.abs(n[1]) > 0.7 ? [p[0], p[2] + 4096] : [p[0] * -n[2] + p[2] * n[0], p[1]]; /* tops: v kept positive (the masonry shader reads v as height) */
export const SACRED_RECIPES = ['cathedral', 'ottomanmosque', 'iwanmosque', 'mughaltomb', 'onionchurch', 'shikhara', 'byzantine'];

export function sacredRecipe(v, x) {
  const { out, rec0, hh, P0, THREE, frontN } = x, K = x.K || {}, near = out[0], mid = out[1], far = out[2], LV = [near, mid, far], y0 = v.y0;
  const A3 = [P0.ax[0], 0, P0.ax[1]], W3 = [P0.aw[0], 0, P0.aw[1]], C = [P0.c[0], y0, P0.c[1]];
  const fa = Math.sign(P0.ax[0] * frontN[0] + P0.ax[1] * frontN[1]) || 1;
  const at = (a, w, y = 0) => add(C, add(add(mul(A3, a), mul(W3, w)), [0, y, 0]));
  // a: metres in from the front along the long axis; w: across; D points inward from the front
  const L = P0.hl * 2, W = P0.hw * 2, hw = P0.hw, D = mul(A3, -fa), Sd = W3, P = (a, w, y = 0) => at(fa * P0.hl - fa * a, w, y);
  const box = (gb, c, ex, ey, ez, kind = ST) => gb.box(c, ex, ey, ez, rec0, kind, uvAuto, null);
  const blk = (sets, c, da, h, dw, kind = ST) => { for (const gb of sets) box(gb.masonry, add(c, [0, h, 0]), mul(D, da), [0, h, 0], mul(Sd, dw), kind); };
  const cut = (S, o, sets = LV) => sets.forEach(gb => shellCut(gb, THREE, S, { rec: rec0, lod: LV.indexOf(gb), ...o }));
  const wallF = (c, outN, l2, H, holes, kind = ST, sets = LV, inner = 0, innerK = ST) => { const U = norm(crs(UP, outN)), p0 = sub(c, mul(U, l2 / 2)); cut((u, vv) => add(add(p0, mul(U, u)), [0, vv, 0]), { u0: 0, u1: l2, v0: 0, v1: H, du: 80, dv: 80, holes, kind, ref: () => outN, inner, innerKind: innerK }, sets); };
  const lath = (sets, key, c, prof, seg, kind = 0, o = {}) => { for (const gb of sets) lathe(gb[key], c, prof, gb === near ? seg : gb === mid ? Math.max(8, seg >> 1) : Math.max(6, seg >> 2), rec0, kind, o); };
  // part of a surface of revolution (half-domes, apses): angles a0..a1 round c
  const partLathe = (sets, key, c, prof, a0, a1, seg, kind = 0, inside = false) => { for (const gb of sets) { const m = gb === near ? seg : Math.max(4, seg >> 1), rings = prof.map(([r, y]) => Array.from({ length: m + 1 }, (_, j) => { const a = a0 + (a1 - a0) * j / m; return add(c, [Math.cos(a) * r, y, Math.sin(a) * r]); })); loft(gb[key], rings, rec0, kind, { open: true, orient: (i, j, p) => { const q = sub(p, add(c, [0, prof[0][1] - 1, 0])); return inside ? mul(q, -1) : q; } }); } };
  const ang = d => Math.atan2(d[2], d[0]);
  const gable = (Pp, Dd, L2, hw2, y, pitch, peds = [true, true], sets = LV, ov = 0.5, pk = ST) => {
    const S2 = norm(crs(UP, Dd)), rise = hw2 * pitch, Q = (a, w, yy) => add(add(add(Pp, mul(Dd, a)), mul(S2, w)), [0, yy - Pp[1], 0]);
    for (const gb of sets) {
      for (const s of [-1, 1]) { const e0 = Q(-ov, s * (hw2 + ov), y - ov * pitch), e1 = Q(L2 + ov, s * (hw2 + ov), y - ov * pitch), r0 = Q(-ov, 0, y + rise), r1 = Q(L2 + ov, 0, y + rise), sl = Math.hypot(hw2 + ov, rise + ov * pitch); gb.roof.poly([e0, e1, r1, r0], norm(add(mul(S2, s * pitch), UP)), [[-ov, 0], [L2 + ov, 0], [L2 + ov, sl], [-ov, sl]], rec0, 0); }
      [0, L2].forEach((a, i) => { if (!peds[i]) return; const tri = [Q(a, -hw2, y), Q(a, hw2, y), Q(a, 0, y + rise)]; gb.masonry.poly(tri, mul(Dd, i ? 1 : -1), tri.map(p => [dot(p, S2), p[1]]), rec0, pk); });
    }
    return y + rise;
  };
  // a lean-to: the eave runs p0-p1 (at y1), the roof rises along dir for w2 metres to y2
  const leanTo = (p0, p1, dir, w2, y1, y2, sets = LV) => { const q = [p0, p1, add(add(p1, mul(dir, w2)), [0, y2 - y1, 0]), add(add(p0, mul(dir, w2)), [0, y2 - y1, 0])], l2 = len(sub(p1, p0)); for (const gb of sets) gb.roof.poly(q, norm(add(mul(dir, -(y2 - y1) / w2), UP)), [[0, 0], [l2, 0], [l2, w2], [0, w2]], rec0, 0); };
  // an extruded flat outline in a vertical plane (flyers, zakomary, kokoshniki): o origin, X along, Y up, t thickness
  const slab2 = (sets, o, X, pts, t, kind = ST) => {
    const Y = UP, Nn = norm(crs(X, Y)), tris = THREE.ShapeUtils.triangulateShape(pts.map(p => new THREE.Vector2(p[0], p[1])), []);
    for (const gb of sets) for (const s of [1, -1]) {
      const Pt = p => add(add(o, add(mul(X, p[0]), mul(Y, p[1]))), mul(Nn, s * t / 2));
      for (const tr of tris) gb.masonry.poly(tr.map(i => Pt(pts[i])), mul(Nn, s), tr.map(i => pts[i]), rec0, kind);
      if (s > 0) for (let i = 0; i < pts.length; i++) { const j = (i + 1) % pts.length, a = Pt(pts[i]), b = Pt(pts[j]), a2 = add(a, mul(Nn, -t)), b2 = add(b, mul(Nn, -t)), e = sub(b, a), en = norm(crs(e, Nn)), m2 = [pts.reduce((q, p) => q + p[0], 0) / pts.length, pts.reduce((q, p) => q + p[1], 0) / pts.length], mo = sub(mul(add(a, b), 0.5), Pt(m2)), on = dot(en, mo) < 0 ? mul(en, -1) : en; if (len(e) > 1e-4) gb.masonry.poly([a, b, b2, a2], on, [[0, 0], [len(e), 0], [len(e), t], [0, t]], rec0, kind); }
    }
  };
  const pinnacle = (p, r, h, sets = [near, mid]) => { for (const gb of sets) { box(gb.masonry, add(p, [0, h * 0.3, 0]), [r, 0, 0], [0, h * 0.3, 0], [0, 0, r], DS); lathe(gb.masonry, add(p, [0, h * 0.6, 0]), [[r * 1.15, 0], [0.03, h * 0.75]], 4, rec0, DS, { ph: Math.PI / 4 }); } };
  const crucifix = (p, s = 1, sets = [near, mid]) => { for (const gb of sets) { gb.metal.cyl(p, add(p, [0, 2.2 * s, 0]), 0.06 * s, 6, rec0, M_.bronze, { caps: true }); gb.metal.beam(add(p, [0, 1.6 * s, 0]), add(add(p, [0, 1.6 * s, 0]), mul(Sd, 0.01)), 0.55 * s, 0.06 * s, rec0, M_.bronze, undefined, D); } };
  const finial = (p, s = 1, sets = [near, mid]) => { for (const gb of sets) { lathe(gb.metal, p, [[0.25 * s, 0], [0.35 * s, 0.35 * s], [0.06 * s, 0.6 * s], [0.22 * s, 0.85 * s], [0.04 * s, 1.15 * s], [0.12 * s, 1.35 * s], [0.02 * s, 2.4 * s]], 10, rec0, M_.bronze); } };
  // a minaret: square or polygonal base, a shaft, balconies on corbels, a cap: 'pencil' (Ottoman lead cone),
  // 'persian' (cylinder, a balcony and a small cap), 'mughal' (tapering, three balconies, a chhatri on top)
  const minaret = (p, r, H, style = 'pencil') => {
    const bH = style === 'pencil' ? Math.min(9, H * 0.12) : 0;
    if (bH) for (const gb of LV) box(gb.masonry, add(p, [0, bH / 2, 0]), [r * 1.25, 0, 0], [0, bH / 2, 0], [0, 0, r * 1.25], ST);
    const top = style === 'pencil' ? H * 0.82 : H * 0.9, taper = style === 'mughal' ? 0.78 : style === 'persian' ? 0.85 : 0.94;
    lath(LV, 'masonry', add(p, [0, bH, 0]), [[r, 0], [r * taper, top - bH]], 16, style === 'persian' ? 0 : ST);
    const balc = style === 'pencil' ? [0.52, 0.68, 0.82] : style === 'mughal' ? [0.35, 0.62, 0.9] : [0.9];
    for (const t of balc) { const y = top * t / (style === 'pencil' ? 0.82 : 0.9) * (style === 'pencil' ? 0.82 : 0.9), rr = r * (1 - (1 - taper) * (y / top));
      lath([near, mid], 'masonry', add(p, [0, y - 1.4, 0]), [[rr, 0], [rr * 1.12, 0.5], [rr * 1.3, 1.0], [rr * 1.45, 1.4], [rr * 1.45, 1.55], [rr, 1.6]], 16, DS);
      for (const gb of [near]) for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, q = add(p, [Math.cos(a) * rr * 1.4, y + 0.15, Math.sin(a) * rr * 1.4]); gb.masonry.cyl(q, add(q, [0, 1.0, 0]), 0.06, 4, rec0, DS, {}); }
      lath([near], 'masonry', add(p, [0, y + 1.15, 0]), [[rr * 1.45, 0], [rr * 1.45, 0.12], [rr * 1.35, 0.14]], 16, DS); }
    const ct = add(p, [0, top, 0]), rt = r * taper;
    if (style === 'pencil') { lath(LV, 'masonry', ct, [[rt * 0.85, 0], [rt * 0.85, 4]], 16, ST); lath(LV, 'roof', add(ct, [0, 4, 0]), [[rt * 1.05, 0], [rt * 0.9, 0.6], [0.05, rt * 5.5]], 16, 0); finial(add(ct, [0, 4 + rt * 5.4, 0]), 0.8); }
    else if (style === 'persian') { lath(LV, 'masonry', ct, [[rt * 1.3, 0], [rt * 1.3, 2.4], [rt * 0.8, 2.6], [rt * 0.8, 4.2]], 16, DS); lath(LV, 'roof', add(ct, [0, 4.2, 0]), domeProfile(rt * 0.9, rt * 1.3, 8), 16, 0); finial(add(ct, [0, 4.2 + rt * 1.3, 0]), 0.5); }
    else chhatri(ct, rt * 1.5, rt * 2.6);
  };
  // a chhatri: columns in a ring, a deep eave, a small dome with a finial
  const chhatri = (p, R, H) => {
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + Math.PI / 8, q = add(p, [Math.cos(a) * R * 0.8, 0, Math.sin(a) * R * 0.8]); for (const gb of [near, mid]) gb.masonry.cyl(q, add(q, [0, H * 0.55, 0]), R * 0.07, 6, rec0, DS, { caps: true }); }
    lath(LV, 'masonry', add(p, [0, H * 0.55, 0]), [[R * 1.15, 0], [R * 1.15, 0.15], [R * 0.85, 0.45], [R * 0.85, H * 0.12]], 16, DS);
    lath(LV, 'masonry', add(p, [0, H * 0.55 + H * 0.12, 0]), onionProfile(R * 0.82, R * 1.4, 1.1, 10), 16, DS);
    finial(add(p, [0, H * 0.67 + R * 1.4, 0]), R * 0.35);
  };
  // a dome with an optional ring of windows at its foot (and buttresses between them), on a drum of height dh
  const ringDome = (c, R, rise, o = {}) => {
    const nW = o.windows || 0, Hs = R * rise, prof = domeProfile(R, Hs, 16), dS = revS(c, prof, o.ph || 0), cu = 2 * Math.PI * R;
    const holes = Array.from({ length: nW }, (_, k) => ({ u: (k + 0.5) * cu / nW, v: o.wv ?? 0.5, w: Math.min(cu / nW * 0.45, 1.3), h: o.wh ?? 1.8, shape: 'round', depth: 0.5, glass: G_.plain, seed: k + 7 }));
    cut(dS, { u0: 0, u1: cu, v0: 0, v1: dS.length_, du: 1.6, dv: 1.6, holes: holes.map(o2 => ({ ...o2, depth: 0.8, innerGlass: G_.stained })), kind: 0, gbKey: 'roof', ref: p => sub(p, add(c, [0, -R * 0.3, 0])), inner: 0.8, innerKind: ST, innerKey: 'masonry' });
    for (const gb of [mid]) lathe(gb.masonry, c, prof.map(([r, y]) => [Math.max(0.05, r - 0.8), y - 0.2]), 16, rec0, ST);
    if (nW && o.buttress !== false) for (let k = 0; k < nW; k++) { const a = (o.ph || 0) + k * 2 * Math.PI / nW, dir = [Math.cos(a), 0, Math.sin(a)]; for (const gb of [near, mid]) box(gb.masonry, add(c, add(mul(dir, R + 0.3), [0, (o.wh ?? 1.8) * 0.6 + 0.3, 0])), mul(dir, 0.45), [0, (o.wh ?? 1.8) * 0.6 + 0.3, 0], mul([-dir[2], 0, dir[0]], 0.35), ST); }
    if (o.ribs) for (const gb of [near, mid]) domeRibs(gb.masonry, dS, R, o.ribs, rec0, DS, { w: 0.4, d: 0.22, steps: gb === near ? 12 : 5 });
    return add(c, [0, Hs, 0]);
  };
  // a half-dome facing dir (springing at c): the cut side closes against the wall it leans on
  const halfDome = (c, r, rise, dir, windows = 0) => {
    const a0 = ang(dir) - Math.PI / 2, prof = domeProfile(r, r * rise, 12), dS = revS(c, prof, a0), cu = Math.PI * r;
    const holes = Array.from({ length: windows }, (_, k) => ({ u: (k + 0.5) * cu / windows, v: 0.4, w: Math.min(cu / windows * 0.45, 1.2), h: 1.6, shape: 'round', depth: 0.4, glass: G_.plain, seed: k + 60 }));
    cut(dS, { u0: 0, u1: cu, v0: 0, v1: dS.length_, du: 1.6, dv: 1.6, holes, kind: 0, gbKey: 'roof', ref: p => sub(p, add(c, [0, -r * 0.3, 0])) });
    partLathe([near, mid], 'masonry', c, prof.map(([rr, y]) => [Math.max(0.05, rr - 0.7), y - 0.2]), a0, a0 + Math.PI, 16, ST);
  };
  // a paved floor over the whole footprint (courts open to the sky have no ground of their own)
  for (const gb of LV) { const fp = v.poly.map(q => [q[0], y0 + 0.04, q[1]]); gb.paving.poly(fp, UP, fp.map(p => [p[0], p[2]]), rec0, 2); }
  // a ribbed pointed vault (seen from below): origin O on the spring line's centre, running along U for len, spanning
  // across V from -hs to hs, rising `rise` above the springing; transverse ribs every bay and diagonal ribs per bay
  const vault = (O, U, len, hs, rise, nb, sets = [near]) => {
    const V = norm(crs(UP, U));
    const prof = archOutline(2 * hs, 2 * hs * 0.866, 'pointed', 10).filter(q => q[1] > 0.005).map(([x2, y2]) => [x2 - hs, y2 * rise / (2 * hs * 0.866)]);
    const pt = (a, w2) => { let y2 = 0; for (let i = 1; i < prof.length; i++) { const p0 = prof[i - 1], p1 = prof[i]; if ((w2 - p0[0]) * (w2 - p1[0]) <= 0) { const t = (w2 - p0[0]) / ((p1[0] - p0[0]) || 1); y2 = p0[1] + (p1[1] - p0[1]) * t; break; } } return add(O, add(add(mul(U, a), mul(V, w2)), [0, y2, 0])); };
    const steps = Math.max(2, Math.round(len / 2)), rings = []; for (let i = 0; i <= steps; i++) rings.push(prof.map(([w2, y2]) => add(O, add(add(mul(U, len * i / steps), mul(V, w2)), [0, y2, 0]))));
    for (const gb of sets) loft(gb.masonry, rings, rec0, ST + IN_K, { open: true, orient: (i, j, p) => sub(add(O, mul(U, len * i / steps)), p) });
    for (const gb of sets) for (let k = 0; k <= nb; k++) { const a = len * k / nb; for (let i = 1; i < prof.length; i++) gb.masonry.beam(add(pt(a, prof[i - 1][0]), [0, -0.2, 0]), add(pt(a, prof[i][0]), [0, -0.2, 0]), 0.22, 0.2, rec0, DS + IN_K, undefined, U);
      if (k < nb) for (const sg of [-1, 1]) { const N2 = 12; for (let i = 0; i < N2; i++) { const t0 = i / N2, t1 = (i + 1) / N2, q0 = pt(a + len / nb * t0, sg * (-hs + 2 * hs * t0) * 0.98), q1 = pt(a + len / nb * t1, sg * (-hs + 2 * hs * t1) * 0.98); gb.masonry.beam(add(q0, [0, -0.18, 0]), add(q1, [0, -0.18, 0]), 0.15, 0.16, rec0, DS + IN_K); } } }
  };
  const floorQ = (a0, a1, w0, w1, sets = [near]) => { for (const gb of sets) gb.paving.poly([P(a0, w0, 0.03), P(a1, w0, 0.03), P(a1, w1, 0.03), P(a0, w1, 0.03)], UP, [P(a0, w0), P(a1, w0), P(a1, w1), P(a0, w1)].map(p => [p[0], p[2]]), rec0, 2 + IN_K); };
  const RU = K.ruin || 0, roofless = RU > 0.3, OPEN = roofless ? { pane: false, back: false, innerGlass: null } : {}; /* ruin: an abbey ruin, roofless with empty tracery */
  const lanc = (n, l2, v0, w0, h0, extra = {}) => Array.from({ length: n }, (_, k) => ({ u: (k + 0.5) * l2 / n, v: v0, w: w0, h: h0, shape: 'pointed', depth: 0.8, glass: G_.plain, frame: 0.18, frameKind: DS, seed: k + 3, ...extra, ...OPEN }));

  if (v.recipe === 'cathedral') {
    // a Gothic cathedral: a west front between two towers (portals, a rose, a gable), a tall nave over aisles, lancets
    // with tracery, flying buttresses with pinnacles, transepts with roses, a choir with a rounded apse, a crossing flèche
    const wn = Math.min(W * 0.34, 15), hwn = wn / 2, Hn = kv(K, 'naveHeight', Math.min(36, wn * 2.4)), Ha = Hn * 0.42, bw = kv(K, 'bay', 7), ts = hw - hwn, aw = hw - 3.4;
    const aT = L * 0.6, t0 = aT - hwn, t1 = aT + hwn, aE = L - aw - 1.5, spires = kb(K, 'spires', hh(7, 1, 1) < 0.6), inside = kb(K, 'walkIn', true) || RU > 0.3, flyers = kb(K, 'flyers', true), IN = inside ? [near] : [], CORE = RU > 0.3 ? [] : inside ? [mid] : [near, mid], VIN = RU < 0.5 ? IN : [];
    const nb = Math.max(3, Math.round((t0 - ts) / bw)), nbC = Math.max(2, Math.round((aE - t1) / bw));
    // west front: portal, rose, gallery, gable
    wallF(P(0, 0), mul(D, -1), wn, Hn, [{ u: wn / 2, v: 0, w: wn * 0.42, h: Ha * 0.95, shape: 'pointed', depth: 2.4, pane: false, back: false, frame: 0.7, frameKind: DS },
      { u: wn / 2, v: Ha + 2.2, w: wn * 0.62, h: wn * 0.62, shape: 'oculus', depth: 2.4, glass: G_.stained, innerGlass: G_.stained, frame: 0.5, frameKind: DS, tracery: 'rose', barW: 0.12, ...OPEN },
      ...Array.from({ length: 6 }, (_, k) => ({ u: (k + 0.5) * wn / 6, v: Ha + 0.2, w: wn / 6 * 0.6, h: 1.8, shape: 'pointed', depth: 0.5, pane: false, seed: 20 + k }))], ST, LV, 2.4);
    for (const gb of [near, mid]) gb.wood.poly([P(2.4, -wn * 0.21), P(2.4, wn * 0.21), P(2.4, wn * 0.21, Ha * 0.62), P(2.4, -wn * 0.21, Ha * 0.62)], mul(D, -1), [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, woodPack(W_.panel, wn * 0.42, Ha * 0.62));
    // towers: a portal stage, a lancet stage, an open belfry with louvres, a parapet of pinnacles, perhaps a spire
    const Ht1 = Hn * 0.95, Ht2 = Hn * 0.45, tcs = [-1, 1].map(s => P(ts / 2, s * (hw - ts / 2)));
    for (const [i, tc] of tcs.entries()) {
      const s = i ? 1 : -1;
      for (const [o2, k] of [[mul(D, -1), 0], [D, 1], [mul(Sd, s), 2], [mul(Sd, -s), 3]]) {
        const front = k === 0, holes = front ? [{ u: ts / 2, v: 0, w: ts * 0.42, h: Ha * 0.75, shape: 'pointed', depth: 1.8, pane: false, frame: 0.5, frameKind: DS }, ...lanc(1, ts, Ha + 2.5, ts * 0.38, Ht1 - Ha - 5, { tracery: 'lights2' })] : k === 3 ? [] : lanc(1, ts, Ha + 2.5, ts * 0.32, Ht1 - Ha - 5, { tracery: 'lights2' });
        wallF(add(tc, mul(o2, ts / 2)), o2, ts, Ht1, holes);
        wallF(add(add(tc, mul(o2, ts / 2 - 0.4)), [0, Ht1, 0]), o2, ts - 0.8, Ht2, lanc(2, ts - 0.8, Ht2 * 0.12, (ts - 0.8) * 0.3, Ht2 * 0.75, { pane: false, screen: W_.louvre, depth: 0.6 }));
      }
      blk([near, mid], tc, ts / 2 - 1.0, Ht1 / 2, ts / 2 - 1.0); blk([near, mid], add(tc, [0, Ht1, 0]), ts / 2 - 1.4, Ht2 / 2, ts / 2 - 1.4);
      blk(LV, add(tc, [0, Ht1 + Ht2, 0]), ts / 2 + 0.2, 0.5, ts / 2 + 0.2, DS);
      for (const sa of [-1, 1]) for (const sw of [-1, 1]) { const q = add(tc, add(mul(D, sa * (ts / 2 - 0.2)), mul(Sd, sw * (ts / 2 - 0.2)))); blk(LV, q, 0.7, (Ht1 + Ht2) / 2, 0.7, ST); pinnacle(add(q, [0, Ht1 + Ht2 + 1, 0]), 0.55, 4.5); }
      if (spires && RU < 0.15) { lath(LV, 'masonry', add(tc, [0, Ht1 + Ht2 + 1, 0]), [[ts * 0.4, 0], [0.05, ts * 2.6]], 8, DS, { ph: Math.PI / 8 }); crucifix(add(tc, [0, Ht1 + Ht2 + 1 + ts * 2.6, 0])); }
    }
    // nave and choir: aisle walls with two-light lancets, clerestory with three-light lancets, flying buttresses
    const naveSeg = (a0, a1, n) => {
      const l2 = a1 - a0;
      for (const s of [-1, 1]) {
        wallF(P((a0 + a1) / 2, s * aw), mul(Sd, s), l2, Ha, lanc(n, l2, Ha * 0.25, Math.min(3.6, l2 / n * 0.55), Ha * 0.62, { tracery: 'lights2', depth: 1.2, innerGlass: G_.stained }), ST, LV, 1.2);
        if (RU < 0.7) wallF(P((a0 + a1) / 2, s * hwn, Ha + 2.6), mul(Sd, s), l2, (Hn - Ha - 2.6) * (1 - Math.max(0, RU - 0.3) * 0.9), lanc(n, l2, 1.0, Math.min(4.4, l2 / n * 0.62), Hn - Ha - 4.6, { tracery: 'lights3', depth: 1.0, innerGlass: G_.stained }), ST, LV, 1.0);
        if (!roofless) leanTo(P(a0, s * aw, Ha), P(a1, s * aw, Ha), mul(Sd, -s), aw - hwn, Ha, Ha + 2.8);
        // the arcade between nave and aisle: pointed arches standing on the floor, piers between them
        wallF(P((a0 + a1) / 2, s * hwn), mul(Sd, s), l2, Ha + 2.6, Array.from({ length: n }, (_, k) => ({ u: (k + 0.5) * l2 / n, v: 0, w: l2 / n * 0.68, h: Ha * 0.9, shape: 'pointed', depth: 1.4, pane: false, back: false, frame: 0.25, frameKind: DS + IN_K })), ST + (inside ? IN_K : 0), LV, 1.4);
        if (inside) for (let k = 0; k <= n; k++) { const q = P(a0 + k * l2 / n, s * (hwn - 1.75)); near.masonry.cyl(q, add(q, [0, Hn - 4.6, 0]), 0.32, 10, rec0, DS + IN_K, { caps: true }); }
        vault(P(a0, s * (hwn + (aw - 1.2 - hwn) / 2), Ha - 3.2), D, l2, (aw - 1.2 - hwn) / 2, 2.4, n, VIN);
        floorQ(a0, a1, s * hwn, s * (aw - 1.2), IN);
        for (let k = 0; k <= n; k++) { /* pier, pinnacle, flyer */
          const a = a0 + k * l2 / n, pw = hw - 0.9, pier = P(a, s * pw);
          for (const gb of LV) box(gb.masonry, add(pier, [0, (Ha + 6) / 2, 0]), mul(D, 0.6), [0, (Ha + 6) / 2, 0], mul(Sd, 0.9));
          pinnacle(add(pier, [0, Ha + 6, 0]), 0.5, 5);
          // the flyer: a straight top from the wall down to the pier, an arched underside (a quarter ellipse)
          const yA = Ha + 5.2, yB = Hn - 4, dx = pw - 0.9 - hwn, o = P(a, s * (hwn + 0.05), 0), X = mul(Sd, s), fly = [[0, yB + 0.5], [0, yB - 1.6]];
          for (let j = 1; j < 10; j++) { const t = j / 10; fly.push([dx * t, yA + (yB - 1.6 - yA) * Math.sqrt(1 - t * t)]); }
          fly.push([dx, yA], [dx, yA + 1.0]);
          if (dx > 1 && flyers) slab2([near, mid], o, X, fly, 0.7, ST);
        }
      }
      for (const gb of CORE) { box(gb.masonry, P((a0 + a1) / 2, 0, Ha / 2), mul(D, l2 / 2 - 0.4), [0, Ha / 2 - 0.05, 0], mul(Sd, aw - 1.0)); box(gb.masonry, P((a0 + a1) / 2, 0, (Ha + Hn) / 2), mul(D, l2 / 2 - 0.4), [0, (Hn - Ha) / 2 - 0.05, 0], mul(Sd, hwn - 1.0)); }
      vault(P(a0, 0, Hn - 4.6), D, l2, hwn - 0.98, Math.min(hwn * 0.95, (hwn + 0.6) * 1.15 - 1.5), n, VIN);
      floorQ(a0, a1, -hwn, hwn, IN);
    };
    naveSeg(ts, t0, nb); naveSeg(t1, aE, nbC);
    // the bay between the towers, the crossing; pews down the nave
    vault(P(0, 0, Hn - 4.6), D, ts, hwn - 0.98, Math.min(hwn * 0.95, (hwn + 0.6) * 1.15 - 1.5), 1, VIN); floorQ(0, ts, -hwn, hwn, IN);
    vault(P(t0, 0, Hn - 4.6), D, wn, hwn - 0.98, Math.min(hwn * 0.95, (hwn + 0.6) * 1.15 - 1.5), 1, VIN); vault(P(aT, -hw + 1.8, Hn - 4.6), Sd, 2 * hw - 3.6, hwn - 0.98, Math.min(hwn * 0.95, (hwn + 0.6) * 1.15 - 1.5), 3, VIN); floorQ(t0, t1, -hw + 1.8, hw - 1.8, IN);
    if (inside) for (let a = ts + 5; a < t0 - 4; a += 1.15) for (const s of [-1, 1]) { const q = P(a, s * hwn * 0.5, 0.45); box(near.wood, q, mul(D, 0.22), [0, 0.45, 0], mul(Sd, hwn * 0.38), woodPack(W_.panel, hwn * 0.76, 0.9) + IN_W); }
    if (!roofless) gable(P(0, 0, Hn), D, aE, hwn + 0.6, Hn, 1.15, [true, false]);
    // transepts: end walls with a portal and a rose, a gable across, a flèche over the crossing
    for (const s of [-1, 1]) {
      wallF(P(aT, s * hw), mul(Sd, s), wn, Hn, [{ u: wn / 2, v: 0, w: wn * 0.36, h: Ha * 0.8, shape: 'pointed', depth: 1.8, pane: false, back: false, frame: 0.6, frameKind: DS }, { u: wn / 2, v: Ha + 1.6, w: wn * 0.6, h: wn * 0.6, shape: 'oculus', depth: 1.8, glass: G_.stained, innerGlass: G_.stained, frame: 0.45, frameKind: DS, tracery: 'rose', barW: 0.11, ...OPEN }], ST, LV, 1.8);
      for (const [a0, o2] of [[t0, -1], [t1, 1]]) wallF(P(a0, s * (hwn + (hw - hwn) / 2)), mul(D, o2), hw - hwn, Hn, lanc(1, hw - hwn, Ha * 0.4, (hw - hwn) * 0.4, Hn * 0.55, { tracery: 'lights2', depth: 1.2, innerGlass: G_.stained }), ST, LV, 1.2);
      for (const sw of [-1, 1]) { const q = P(aT + sw * hwn, s * (hw + 0.3)); blk(LV, q, 0.8, (Hn + 2) / 2, 0.8); pinnacle(add(q, [0, Hn + 2, 0]), 0.6, 6); }
    }
    blk(CORE, P(aT, 0, 0), hwn - 1, Hn / 2 - 0.05, hw - 1);
    if (!roofless) gable(P(aT, -hw, Hn), Sd, W, hwn + 0.6, Hn, 1.15, [true, true]);
    const ridge = Hn + (hwn + 0.6) * 1.15, fc = P(aT, 0, ridge - 0.4);
    if (!roofless) lath(LV, 'masonry', fc, [[1.6, 0], [1.6, 5]], 8, DS, { ph: Math.PI / 8 }); if (!roofless) lath(LV, 'roof', add(fc, [0, 5, 0]), [[1.9, 0], [0.04, Hn * 0.55]], 8, 0, { ph: Math.PI / 8 }); if (!roofless) crucifix(add(fc, [0, 5 + Hn * 0.55, 0]));
    // apse: a half-round wall of tall lancets, an ambulatory below, a half-cone roof, radiating buttresses
    const thD = ang(D), apc = P(aE, 0, 0), a0 = thD - Math.PI / 2;
    cut(drumS(add(apc, [0, Ha + 2.6, 0]), hwn, a0), { u0: 0, u1: Math.PI * hwn, v0: 0, v1: Hn - Ha - 2.6, du: 1.5, dv: 3, holes: lanc(5, Math.PI * hwn, 1.0, Math.PI * hwn / 5 * 0.5, Hn - Ha - 4.6, { tracery: 'lights2', depth: 1.0, innerGlass: G_.stained }), kind: ST, ref: p => sub(p, [apc[0], p[1], apc[2]]), inner: 1.0, innerKind: ST });
    cut(drumS(apc, aw, a0), { u0: 0, u1: Math.PI * aw, v0: 0, v1: Ha, du: 1.5, dv: 3, holes: lanc(7, Math.PI * aw, Ha * 0.25, Math.PI * aw / 7 * 0.45, Ha * 0.6, { tracery: 'lights2', depth: 1.2, innerGlass: G_.stained }), kind: ST, ref: p => sub(p, [apc[0], p[1], apc[2]]), inner: 1.2, innerKind: ST });
    if (inside) for (let k = 0; k <= 6; k++) { const a = a0 + k * Math.PI / 6, q = add(apc, [Math.cos(a) * (hwn - 0.5), 0, Math.sin(a) * (hwn - 0.5)]); near.masonry.cyl(q, add(q, [0, Ha + 2.6, 0]), 0.55, 12, rec0, DS + IN_K, { caps: true }); }
    partLathe(IN, 'masonry', add(apc, [0, Ha + 2.0, 0]), [[hwn + 0.2, 0], [hwn + 0.2, 0.6]], a0, a0 + Math.PI, 16, DS + IN_K);
    partLathe(VIN, 'masonry', add(apc, [0, Hn - 4.6, 0]), domeProfile(hwn - 1.0, Math.min(hwn * 0.95, (hwn + 0.6) * 1.15 - 1.5), 8), a0, a0 + Math.PI, 16, ST + IN_K, true);
    partLathe(VIN, 'masonry', add(apc, [0, Ha - 3.2, 0]), [[aw - 1.2, 0], [(aw - 1.2 + hwn) / 2, 3.4], [hwn - 1.0, 5.8]], a0, a0 + Math.PI, 16, ST + IN_K, true);
    for (const gb of IN) { gb.paving.poly(Array.from({ length: 13 }, (_, k) => { const a = a0 + Math.PI - k * Math.PI / 12; return add(apc, [Math.cos(a) * (aw - 1.2), 0.03, Math.sin(a) * (aw - 1.2)]); }), UP, Array.from({ length: 13 }, (_, k) => [k, 0]), rec0, 2 + IN_K); box(gb.masonry, add(P(aE - 1.5, 0, 0.6), [0, 0, 0]), mul(D, 0.9), [0, 0.6, 0], mul(Sd, 2.2), DS + IN_K); }
    if (!roofless) partLathe(LV, 'roof', add(apc, [0, Ha, 0]), [[aw + 0.4, -0.1], [hwn, 2.8]], a0, a0 + Math.PI, 20);
    if (!roofless) partLathe(LV, 'roof', add(apc, [0, Hn, 0]), [[hwn + 0.6, -0.4], [0.05, (hwn + 0.6) * 1.15]], a0, a0 + Math.PI, 20);
    partLathe(CORE, 'masonry', apc, [[aw - 1, 0], [aw - 1, Ha]], a0, a0 + Math.PI, 12, ST); partLathe(CORE, 'masonry', apc, [[hwn - 1, 0], [hwn - 1, Hn]], a0, a0 + Math.PI, 12, ST);
    for (let k = 1; k < 6; k++) { const a = a0 + k * Math.PI / 6, dir = [Math.cos(a), 0, Math.sin(a)], q = add(apc, mul(dir, aw + 1.2)); for (const gb of LV) box(gb.masonry, add(q, [0, (Ha + 5) / 2, 0]), mul(dir, 1.0), [0, (Ha + 5) / 2, 0], mul([-dir[2], 0, dir[0]], 0.6)); pinnacle(add(q, [0, Ha + 5, 0]), 0.5, 4.5); }
    return;
  }

  if (v.recipe === 'ottomanmosque' || v.recipe === 'byzantine') {
    // Ottoman: a forecourt ringed by a domed arcade, a square prayer hall, a central dome on a ring of windows held by
    // half-domes and corner domes, weight turrets, pencil minarets. Byzantine: a long domed basilica with a shallow
    // dome on forty windows, two great half-domes with exedrae, huge buttresses, a narthex and four minarets
    const byz = v.recipe === 'byzantine', Lc = byz ? L * 0.12 : L * 0.42, S = Math.min(W, L - Lc), hS = S / 2, aH = Lc + hS, Hh = byz ? S * 0.36 : S * 0.32;
    const R = byz ? S * 0.31 : S * 0.27, hall = byz ? { la: (L - Lc) / 2, w: hw } : { la: hS, w: hS };
    // the hall: windowed walls (rect grilles low, pointed in the middle, round lunettes high), a core, cornices
    const winRows = (l2, H, dd = 0.7) => { const n = Math.max(3, Math.round(l2 / 6)), o = []; for (let k = 0; k < n; k++) { const u = (k + 0.5) * l2 / n; o.push({ u, v: 1.2, w: 1.6, h: 2.4, shape: 'rect', depth: dd, glass: G_.plain, innerGlass: G_.plain, frame: 0.2, frameKind: DS, tracery: 'grid', seed: k }); o.push({ u, v: H * 0.42, w: 1.4, h: 3.0, shape: 'pointed', depth: dd, glass: G_.plain, innerGlass: G_.stained, frame: 0.18, frameKind: DS, seed: k + 20 }); if (H > 14) o.push({ u, v: H * 0.72, w: 1.1, h: 1.1, shape: 'oculus', depth: dd, glass: G_.plain, innerGlass: G_.stained, seed: k + 40 }); } return o; };
    const hc = P(Lc + hall.la, 0);
    for (const [o2, l2] of [[mul(D, -1), 2 * hall.w], [D, 2 * hall.w], [Sd, 2 * hall.la], [mul(Sd, -1), 2 * hall.la]]) wallF(add(hc, mul(o2, dot(o2, D) !== 0 && Math.abs(dot(o2, D)) > 0.5 ? hall.la : hall.w)), o2, l2, Hh, winRows(l2, Hh, 1.4), ST, LV, 1.4, kb(K, 'iznik', true) ? 14.3 : ST);
    blk([mid], hc, hall.la - 0.9, Hh / 2 - 0.05, hall.w - 0.9);
    // inside: a carpet, a ceiling over the aisles round the open centre, the dome seen from below, a ring chandelier
    { const rr = R + 1.2, fl = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => add(hc, add(add(mul(D, a * (hall.la - 1.4)), mul(Sd, b * (hall.w - 1.4))), [0, 0.04, 0])));
      near.paving.poly(fl, UP, fl.map(p => [p[0], p[2]]), rec0, 8 + IN_K);
      const ci = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => add(hc, add(add(mul(D, a * rr), mul(Sd, b * rr)), [0, Hh - 0.05, 0]))), co = fl.map(p => [p[0], hc[1] + Hh - 0.05, p[2]]);
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; near.masonry.poly([co[i], co[j], ci[j], ci[i]], [0, -1, 0], [co[i], co[j], ci[j], ci[i]].map(p => [p[0], p[2] + 4096]), rec0, ST + IN_K); }
      for (const o2 of [D, mul(D, -1), Sd, mul(Sd, -1)]) { const U2 = norm(crs(UP, o2)), p0 = add(add(hc, mul(o2, rr)), add(mul(U2, -rr), [0, Hh, 0])); cut((u, vv) => add(add(p0, mul(U2, u)), [0, vv, 0]), { u0: 0, u1: 2 * rr, v0: -0.05, v1: (byz ? 3.5 : 2.5) + 0.05, du: 99, dv: 99, holes: [], kind: ST + IN_K, ref: () => mul(o2, -1) }, [near]); }
      const ch = add(hc, [0, Math.max(4.5, Hh * 0.3), 0]); for (const gb of [near]) { for (const rr2 of [R * 0.55, R * 0.53]) gb.metal.cyl(add(ch, [0, -0.08, 0]), add(ch, [0, 0.08, 0]), rr2, 48, rec0, M_.bronze, { inside: rr2 < R * 0.54 }); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; gb.metal.cyl(add(ch, [Math.cos(a) * R * 0.55, 0, Math.sin(a) * R * 0.55]), add(hc, [Math.cos(a) * R * 0.5, Hh + (byz ? 3.5 : 2.5), Math.sin(a) * R * 0.5]), 0.02, 3, rec0, M_.dark, {}); } for (let k = 0; k < 48; k++) { const a = k * Math.PI / 24; gb.glass.cyl(add(ch, [Math.cos(a) * R * 0.55, -0.35, Math.sin(a) * R * 0.55]), add(ch, [Math.cos(a) * R * 0.55, -0.1, Math.sin(a) * R * 0.55]), 0.09, 6, rec0, glassPack(0.5, 0.2, 0.25, G_.lamp), { caps: true }); } } }
    for (const gb of LV) { box(gb.masonry, add(hc, [0, Hh - 0.3, 0]), mul(D, hall.la + 0.4), [0, 0.3, 0], mul(Sd, hall.w + 0.4), DS); gb.roof.poly([add(hc, add(add(mul(D, -hall.la), mul(Sd, -hall.w)), [0, Hh, 0])), add(hc, add(add(mul(D, hall.la), mul(Sd, -hall.w)), [0, Hh, 0])), add(hc, add(add(mul(D, hall.la), mul(Sd, hall.w)), [0, Hh, 0])), add(hc, add(add(mul(D, -hall.la), mul(Sd, hall.w)), [0, Hh, 0]))], UP, [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, 0); }
    // dome base: a square drum block, the dome on its ring of windows, weight turrets at the corners
    const dc = add(hc, [0, Hh, 0]), yb = byz ? 3.5 : 2.5;
    blk([mid, far], dc, R + 1.2, yb / 2, R + 1.2); for (const o2 of [D, mul(D, -1), Sd, mul(Sd, -1)]) wallF(add(dc, mul(o2, R + 1.2)), o2, 2 * (R + 1.2), yb, [], ST, [near]);
    const top = ringDome(add(dc, [0, yb, 0]), R, kv(K, 'domeRise', byz ? 0.45 : 0.62), { windows: Math.round(kv(K, 'windows', byz ? 40 : 24)), wv: 0.5, wh: byz ? 1.6 : 2.0 });
    finial(top, byz ? 0 : 1.6, byz ? [] : [near, mid]);
    if (!byz) for (const sa of [-1, 1]) for (const sw of [-1, 1]) { const q = add(dc, add(mul(D, sa * (R + 0.9)), mul(Sd, sw * (R + 0.9)))); lath(LV, 'masonry', add(q, [0, yb, 0]), [[1.1, 0], [1.1, R * 0.35]], 8, ST, { ph: Math.PI / 8 }); lath(LV, 'roof', add(q, [0, yb + R * 0.35, 0]), domeProfile(1.25, 1.1, 6), 8, 0); finial(add(q, [0, yb + R * 0.35 + 1.1, 0]), 0.6); }
    // half-domes on the axis (both ways along D; Ottoman also across), then corner domes
    const hds = byz || (K.halfDomes != null && kv(K, 'halfDomes', 1) < 0.5) ? [D, mul(D, -1)] : [D, mul(D, -1), Sd, mul(Sd, -1)];
    for (const d2 of hds) { const c2 = add(dc, add(mul(d2, R * 0.02), [0, yb * 0.2, 0])); halfDome(c2, R * 0.98, byz ? 0.55 : 0.75, d2, byz ? 5 : 7);
      if (byz) for (const sx of [-1, 1]) { const ex = add(add(dc, mul(d2, R * 0.7)), add(mul(norm(crs(UP, d2)), sx * R * 0.62), [0, -R * 0.35, 0])); halfDome(ex, R * 0.4, 0.8, norm(add(d2, mul(norm(crs(UP, d2)), sx))), 3); } }
    if (!byz) for (const sa of [-1, 1]) for (const sw of [-1, 1]) { const q = add(hc, add(mul(D, sa * hS * 0.66), add(mul(Sd, sw * hS * 0.66), [0, Hh, 0]))); lath(LV, 'masonry', q, [[R * 0.42, 0], [R * 0.42, 1.4]], 16, ST); ringDome(add(q, [0, 1.4, 0]), R * 0.42, 0.6, { windows: 8, wh: 1.0, wv: 0.3, buttress: false }); finial(add(q, [0, 1.4 + R * 0.25, 0]), 0.7); }
    // Byzantine buttress towers along the sides; a narthex
    if (byz) { for (const s of [-1, 1]) for (const sa of [-1, 1]) blk(LV, add(hc, add(mul(D, sa * R * 0.7), mul(Sd, s * (hw - 3.5)))), 3.2, (Hh + 6) / 2, 3.5); blk(LV, P(Lc / 2, 0), Lc / 2 - 0.3, Hh * 0.35, hw - 4); leanTo(P(0.3, -(hw - 4), Hh * 0.7), P(0.3, hw - 4, Hh * 0.7), D, Lc - 0.6, Hh * 0.7, Hh * 0.7 + 1.5); }
    // the Ottoman forecourt: outer walls, an arcade of pointed arches on columns, a dome over every bay, a fountain
    if (!byz && kb(K, 'forecourt', true)) {
      const cw = hS, ca = Lc / 2, Hw = Math.min(9, Hh * 0.45), bay = 5.6, inset = 6;
      for (const s of [-1, 1]) wallF(P(ca, s * cw), mul(Sd, s), Lc, Hw, winRows(Lc, Hw).filter(o => o.v < 2));
      wallF(P(0, 0), mul(D, -1), 2 * cw, Hw, [{ u: cw, v: 0, w: 4, h: Hw * 0.75, shape: 'pointed', depth: 1.4, pane: false, frame: 0.4, frameKind: DS }, ...winRows(2 * cw, Hw).filter(o => o.v < 2 && Math.abs(o.u - cw) > 4)]);
      blk(LV, P(0.4, 0, 0), 0.8, (Hw + 3.5) / 2, 4.2, DS);
      for (const s of [-1, 1]) { blk(LV, P(ca, s * cw, Hw - 0.5), Lc / 2 + 0.3, 0.25, 0.45, DS); blk(LV, P(Lc / 2 - s * Lc / 2, 0, Hw - 0.5), 0.45, 0.25, cw + 0.3, DS); }
      const ring2 = []; /* arcade bays round the court (three sides and the hall front) */
      for (const [ax0, ax1, w0, w1] of [[inset, Lc - 0.2, -cw + inset, -cw + inset], [inset, Lc - 0.2, cw - inset, cw - inset], [inset, inset, -cw + inset, cw - inset]]) { const l2 = Math.hypot(ax1 - ax0, w1 - w0), n = Math.max(1, Math.round(l2 / bay)); for (let k = 0; k < n; k++) ring2.push([ax0 + (ax1 - ax0) * (k + 0.5) / n, w0 + (w1 - w0) * (k + 0.5) / n, ax0 === ax1 ? 'f' : (w0 < 0 ? 'l' : 'r')]); }
      for (const [a, w, side] of ring2) {
        const inwardD = side === 'f' ? D : mul(Sd, side === 'l' ? 1 : -1), back = side === 'f' ? mul(D, -1) : mul(Sd, side === 'l' ? -1 : 1), cB = add(P(a, w), mul(back, inset / 2 - 0.3));
        lath(LV, 'roof', add(cB, [0, Hw - 0.1, 0]), domeProfile(bay * 0.42, bay * 0.3, 6), 12, 0);
        for (const gb of [near, mid]) gb.masonry.cyl(add(P(a, w), mul(inwardD, 0.2)), add(add(P(a, w), mul(inwardD, 0.2)), [0, Hw * 0.6, 0]), 0.35, 10, rec0, DS, { caps: true });
      }
      for (const [a0, a1, w0, w1, o2] of [[inset - 0.2, Lc, -cw + inset, -cw + inset, mul(Sd, 1)], [inset - 0.2, Lc, cw - inset, cw - inset, mul(Sd, -1)], [inset, inset, -cw + inset, cw - inset, D]]) {
        const l2 = Math.hypot(a1 - a0, w1 - w0), n = Math.max(1, Math.round(l2 / bay)), mid2 = P((a0 + a1) / 2, (w0 + w1) / 2, Hw * 0.6);
        wallF(mid2, o2, l2, Hw * 0.4, []);
        wallF(P((a0 + a1) / 2, (w0 + w1) / 2), o2, l2, Hw * 0.6, Array.from({ length: n }, (_, k) => ({ u: (k + 0.5) * l2 / n, v: 0, w: bay * 0.72, h: Hw * 0.58, shape: 'pointed', depth: 0.25, pane: false })), DS, [near, mid]);
      }
      const fc = P(Lc / 2 + inset / 2, 0); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, q = add(fc, [Math.cos(a) * 3.2, 0, Math.sin(a) * 3.2]); for (const gb of [near, mid]) gb.masonry.cyl(q, add(q, [0, 3.2, 0]), 0.22, 8, rec0, DS, { caps: true }); }
      lath(LV, 'roof', add(fc, [0, 3.2, 0]), [[4.4, 0], [3.6, 0.6], [2.2, 1.6], [0.2, 2.4]], 16, 0); lath([near, mid], 'masonry', fc, [[2.6, 0], [2.6, 1.0], [2.2, 1.05]], 16, DS);
    }
    // minarets: four at the hall corners (and two more at the forecourt corners for a sultan's mosque)
    const mr = Math.max(1.7, S * 0.035), mH = byz ? S * 1.05 : S * 1.25, mins = [];
    for (const sa of [-1, 1]) for (const sw of [-1, 1]) mins.push(add(hc, add(mul(D, sa * (hall.la - mr * 1.3)), mul(Sd, sw * (hall.w + mr * 1.3 > hw ? hall.w - mr * 1.3 : hall.w + mr * 1.3)))));
    if (!byz && (K.minarets != null ? kv(K, 'minarets', 0) > 0.5 : hh(8, 1, 1) < 0.5)) for (const sw of [-1, 1]) mins.push(P(mr * 1.4, sw * (hS - mr * 1.4)));
    if (!byz || kb(K, 'minarets', true)) for (const q of mins) minaret(q, mr, mH * (mins.length > 4 && dot(sub(q, hc), D) < -hall.la - 3 ? 0.8 : 1), 'pencil');
    return;
  }

  if (v.recipe === 'iwanmosque') {
    // a Persian four-iwan mosque: a brick enclosure, a court ringed by two storeys of pointed niches, four iwans in
    // tall pishtaq frames with deep pointed recesses and stepped muqarnas hoods, a domed sanctuary behind the qibla
    // iwan on a drum of lattice-screened windows, a bulbous tiled dome; minarets on the portals
    const Cs = Math.min(W, L) * kv(K, 'court', 0.6), hc2 = Cs / 2, Hw = 11, Hp = kv(K, 'pishtaq', 24), Wp = Math.min(Cs * 0.42, 22), cc = P(L * 0.5, 0);
    // outer walls
    for (const [o2, l2, off] of [[mul(D, -1), W, L / 2], [D, W, L / 2], [Sd, L, hw], [mul(Sd, -1), L, hw]]) wallF(add(cc, mul(o2, off)), o2, l2, Hw, []);
    for (const s of [-1, 1]) { blk(LV, add(cc, add(mul(Sd, s * hw), [0, Hw - 0.6, 0])), L / 2 + 0.3, 0.3, 0.45, DS); blk(LV, add(cc, add(mul(D, s * L / 2), [0, Hw - 0.6, 0])), 0.45, 0.3, hw + 0.3, DS); }
    // roofs over the ranges round the court (flat), the court floor
    for (const gb of LV) for (const [da, dw, ca, cw2] of [[L / 2, (hw - hc2) / 2, 0, hc2 + (hw - hc2) / 2], [L / 2, (hw - hc2) / 2, 0, -(hc2 + (hw - hc2) / 2)], [(L / 2 - hc2) / 2, hc2, hc2 + (L / 2 - hc2) / 2, 0], [(L / 2 - hc2) / 2, hc2, -(hc2 + (L / 2 - hc2) / 2), 0]]) { const q = add(cc, add(mul(D, ca), mul(Sd, cw2))); gb.paving.poly([add(q, add(add(mul(D, -da), mul(Sd, -dw)), [0, Hw, 0])), add(q, add(add(mul(D, da), mul(Sd, -dw)), [0, Hw, 0])), add(q, add(add(mul(D, da), mul(Sd, dw)), [0, Hw, 0])), add(q, add(add(mul(D, -da), mul(Sd, dw)), [0, Hw, 0]))], UP, [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, 6); }
    for (const s of [-1, 1]) { blk([near, mid], add(cc, mul(Sd, s * (hc2 + (hw - hc2) / 2))), L / 2 - 1, Hw / 2 - 0.05, (hw - hc2) / 2 - 1); blk([near, mid], add(cc, mul(D, s * (hc2 + (L / 2 - hc2) / 2))), (L / 2 - hc2) / 2 - 1, Hw / 2 - 0.05, hc2); }
    // court faces: two storeys of pointed niches, an iwan in the middle of each side
    for (const o2 of [D, mul(D, -1), Sd, mul(Sd, -1)]) {
      const fcn = add(cc, mul(o2, -hc2)), side = norm(crs(UP, o2)), n = Math.max(4, Math.round(Cs / 5.5) | 1), nb = n;
      const niches = []; for (let k = 0; k < nb; k++) { const u = (k + 0.5) * Cs / nb; if (Math.abs(u - Cs / 2) < Wp / 2 + 0.5) continue; for (const vv of [0.4, Hw / 2 + 0.3]) niches.push({ u, v: vv, w: Cs / nb * 0.62, h: Hw / 2 - 1.4, shape: 'pointed', depth: 1.2, pane: false, frame: 0.18, frameKind: DS, seed: k }); }
      wallF(fcn, o2, Cs, Hw, niches);
      // the pishtaq: a tall frame with a deep pointed recess, a stepped hood, a door and windows at the back
      const iw = Wp * 0.62, ih = Hp * 0.78, dep = Math.min(7, Wp * 0.4), pc = add(fcn, mul(o2, 1.6));
      wallF(pc, o2, Wp, Hp, [{ u: Wp / 2, v: 0, w: iw, h: ih, shape: 'pointed', depth: dep, pane: false, frame: 0.6, frameKind: DS }], kb(K, 'tiles', true) ? 14.0 : ST);
      for (const s of [-1, 1]) blk(LV, add(pc, add(mul(side, s * (Wp / 2 - 0.5)), mul(o2, 0.3))), 0.6, Hp / 2, 0.55, DS);
      for (const s of [-1, 1]) blk([near, mid], add(pc, add(mul(side, s * (Wp / 2 - 0.2)), mul(o2, -(dep + 1.6) / 2))), 0.2, Hp / 2, (dep + 1.6) / 2, ST);
      for (let t = 0; t < 4; t++) { const yy = ih * (0.62 + t * 0.07), ww2 = iw * (0.9 - t * 0.18), dd = dep * (0.82 - t * 0.12); for (let k = 0; k < 5 + t; k++) { const u2 = -ww2 / 2 + (k + 0.5) * ww2 / (5 + t); blk([near], add(add(pc, add(mul(side, u2), mul(o2, -dd))), [0, yy, 0]), 0.35, 0.45, ww2 / (5 + t) * 0.42, DS); } }
      wallF(sub(pc, mul(o2, dep)), o2, iw, ih, [{ u: iw / 2, v: 0, w: iw * 0.3, h: ih * 0.32, shape: 'pointed', depth: 0.6, pane: false }, { u: iw / 2, v: ih * 0.42, w: iw * 0.5, h: ih * 0.22, shape: 'pointed', depth: 0.4, screen: W_.lattice }], ST, [near, mid]);
      blk(LV, add(pc, add(mul(o2, -0.5), [0, Hp, 0])), 0.9, 0.4, Wp / 2 + 0.3, DS);
      if (dot(o2, D) < -0.5 || dot(o2, D) > 0.5) for (const s of [-1, 1]) if (dot(o2, D) < -0.5 && kb(K, 'minarets', true)) minaret(add(add(pc, mul(side, s * (Wp / 2 - 1.6))), [0, Hp + 0.4, 0]), 1.5, Hp * 0.95, 'persian');
    }
    // the qibla dome chamber behind the far iwan
    const qc = add(cc, mul(D, hc2 + (L / 2 - hc2) / 2)), Rq = Math.min((L / 2 - hc2) / 2, hw * 0.5) * 0.92;
    blk(LV, qc, Rq + 0.5, (Hw + 4) / 2, Rq + 0.5);
    const dH = Rq * 0.6, dC = add(qc, [0, Hw + 4, 0]), nq = 16, cu = 2 * Math.PI * Rq;
    cut(drumS(dC, Rq, ang(D)), { u0: 0, u1: cu, v0: 0, v1: dH, du: 1.6, dv: 1.6, holes: Array.from({ length: nq }, (_, k) => ({ u: (k + 0.5) * cu / nq, v: dH * 0.2, w: cu / nq * 0.45, h: dH * 0.6, shape: 'pointed', depth: 0.6, screen: W_.lattice, frame: 0.18, frameKind: DS, seed: k })), kind: ST, ref: p => sub(p, [dC[0], p[1], dC[2]]) });
    lath([near, mid], 'masonry', dC, [[Rq - 0.8, 0], [Rq - 0.8, dH]], 24, ST);
    lath(LV, 'masonry', add(dC, [0, dH, 0]), [[Rq + 0.4, 0], [Rq + 0.4, 0.6], [Rq, 0.7]], 32, DS);
    if (kb(K, 'tiles', true)) lath(LV, 'masonry', add(dC, [0, dH + 0.6, 0]), onionProfile(Rq, Rq * 1.45, kv(K, 'bulge', 1.06), 20), 32, 14.0); else lath(LV, 'roof', add(dC, [0, dH + 0.6, 0]), onionProfile(Rq, Rq * 1.45, kv(K, 'bulge', 1.06), 20), 32, 0);
    finial(add(dC, [0, dH + 0.6 + Rq * 1.45, 0]), 1.2);
    return;
  }

  if (v.recipe === 'mughaltomb') {
    // a Mughal tomb on a square plinth: a chamfered block, on each face a pishtaq with a deep pointed iwan between
    // stacked niches, chamfers of niches, an onion dome on a tall drum with a finial, four chhatris, four minarets
    const S = Math.min(L, W) * 0.96, hS = S / 2, Hp = Math.max(5, S * 0.07), c = P(L / 2, 0), T = S * 0.48, hT = T / 2, ch = T * 0.17, Ht = T * 0.82;
    blk(LV, c, hS, Hp / 2, hS, DS);
    for (const [o2] of [[D], [mul(D, -1)], [Sd], [mul(Sd, -1)]]) wallF(add(c, mul(o2, hS + 0.02)), o2, S, Hp - 0.6, Array.from({ length: Math.round(S / 7) }, (_, k) => ({ u: (k + 0.5) * S / Math.round(S / 7), v: 0.5, w: 2.6, h: Hp - 2, shape: 'pointed', depth: 0.6, pane: false, frame: 0.15, frameKind: DS })), DS, [near, mid]);
    const yb = Hp, cb = add(c, [0, yb, 0]);
    // eight faces of the chamfered block (four main faces and four chamfers)
    const faces = [];
    for (let k = 0; k < 4; k++) { const o2 = [D, Sd, mul(D, -1), mul(Sd, -1)][k], sd2 = norm(crs(UP, o2)); faces.push({ o2, c: add(cb, mul(o2, hT)), l2: T - 2 * ch, main: true }); const dg = norm(add(o2, sd2)); faces.push({ o2: dg, c: add(cb, mul(add(o2, sd2), hT - ch / 2)), l2: ch * Math.SQRT2, main: false }); }
    for (const f of faces) {
      if (f.main) {
        const iw = f.l2 * 0.5, ih = Ht * 0.78, hl2 = [{ u: f.l2 / 2, v: 0, w: iw, h: ih, shape: 'pointed', depth: Math.min(6, T * 0.16), pane: false, frame: 0.55, frameKind: DS }];
        for (const s of [-1, 1]) for (const vv of [0.3, Ht * 0.5 + 0.2]) hl2.push({ u: f.l2 / 2 + s * (iw / 2 + (f.l2 / 2 - iw / 2) / 2), v: vv, w: (f.l2 / 2 - iw / 2) * 0.55, h: Ht * 0.5 - 1.8, shape: 'pointed', depth: 1.4, pane: false, frame: 0.18, frameKind: DS });
        wallF(f.c, f.o2, f.l2, Ht + 3, hl2, kb(K, 'inlay', true) ? 15.3 : DS);
        const dep = Math.min(6, T * 0.16); wallF(sub(f.c, mul(f.o2, dep)), f.o2, iw, ih, [{ u: iw / 2, v: 0, w: iw * 0.32, h: ih * 0.38, shape: 'pointed', depth: 0.6, pane: false }, { u: iw / 2, v: ih * 0.45, w: iw * 0.46, h: ih * 0.28, shape: 'pointed', depth: 0.4, screen: W_.lattice }], DS, [near, mid]);
      } else wallF(f.c, f.o2, f.l2, Ht, [0.3, Ht * 0.5 + 0.2].map(vv => ({ u: f.l2 / 2, v: vv, w: f.l2 * 0.55, h: Ht * 0.5 - 1.8, shape: 'pointed', depth: 1.2, pane: false, frame: 0.15, frameKind: DS })), DS);
    }
    const cham = (r, y) => { const o = []; let d2 = D; for (let k = 0; k < 4; k++) { const n2 = norm(crs(UP, d2)); o.push(add(cb, add(add(mul(d2, r), mul(n2, -(r - ch))), [0, y, 0])), add(cb, add(add(mul(d2, r), mul(n2, r - ch)), [0, y, 0]))); d2 = n2; } return o; };
    for (const gb of [near, mid]) loft(gb.masonry, [cham(hT - 0.9, 0), cham(hT - 0.9, Ht)], rec0, DS);
    for (const gb of LV) { const ro = cham(hT, Ht - 0.02); gb.paving.poly(ro, UP, ro.map(p => [p[0], p[2]]), rec0, 8); }
    // drum, onion dome, finial; chhatris on the corners
    const Rd = T * 0.3, dH = Rd * 0.8, dc = add(cb, [0, Ht, 0]);
    lath(LV, 'masonry', dc, [[Rd, 0], [Rd, dH], [Rd + 0.5, dH + 0.2], [Rd + 0.5, dH + 0.6], [Rd, dH + 0.7]], 32, DS);
    lath(LV, 'masonry', add(dc, [0, dH + 0.7, 0]), onionProfile(Rd, Rd * 1.75, kv(K, 'bulge', 1.16), 22), 40, DS);
    finial(add(dc, [0, dH + 0.7 + Rd * 1.75 - 0.2, 0]), 2.2);
    if (kb(K, 'domeKiosks', true)) for (let k = 0; k < 4; k++) { const a = ang(D) + Math.PI / 4 + k * Math.PI / 2, q = add(dc, [Math.cos(a) * hT * 0.66, 0, Math.sin(a) * hT * 0.66]); lath(LV, 'masonry', q, [[Rd * 0.4, 0], [Rd * 0.4, 0.8]], 8, DS, { ph: Math.PI / 8 }); chhatri(add(q, [0, 0.8, 0]), Rd * 0.36, Rd * 0.85); }
    if (kb(K, 'minarets', true)) for (const sa of [-1, 1]) for (const sw of [-1, 1]) minaret(add(c, add(mul(D, sa * (hS - 3.2)), add(mul(Sd, sw * (hS - 3.2)), [0, Hp, 0]))), 2.3, T * 1.05, 'mughal');
    return;
  }

  if (v.recipe === 'onionchurch') {
    // a Russian church: a cubic body whose walls end in zakomary (semicircular gables), five drums with onion domes and
    // crosses, kokoshnik arches round the main drum's foot, a refectory and a tented bell tower at the west end
    const B = Math.min(W * 0.8, L * 0.5), hB = B / 2, Hb = B * 0.72, cc = P(L - hB - 1, 0), nz = 3, bz = B / nz;
    for (const o2 of [D, mul(D, -1), Sd, mul(Sd, -1)]) {
      const side = norm(crs(UP, o2)), holes = [];
      for (let k = 0; k < nz; k++) for (const vv of [Hb * 0.18, Hb * 0.55]) holes.push({ u: (k + 0.5) * bz, v: vv, w: Math.min(1.2, bz * 0.22), h: Hb * 0.22, shape: 'round', depth: 0.8, glass: G_.plain, frame: 0.25, frameKind: DS, seed: k });
      wallF(add(cc, mul(o2, hB)), o2, B, Hb, holes);
      for (let k = 0; k < nz; k++) { const r = bz / 2 - 0.05, pts = [[-r, 0]]; for (let i = 1; i < 12; i++) { const a = Math.PI - i * Math.PI / 12; pts.push([Math.cos(a) * r, Math.sin(a) * r]); } pts.push([r, 0]); slab2(LV, add(add(cc, add(mul(o2, hB - 0.3), mul(side, -hB + (k + 0.5) * bz))), [0, Hb, 0]), side, pts, 0.6, ST); }
      for (let k = 1; k < nz; k++) blk([near, mid], add(cc, add(mul(o2, hB + 0.15), mul(side, -hB + k * bz))), 0.15, Hb / 2, 0.35, DS);
    }
    blk([near, mid], cc, hB - 0.9, Hb / 2 - 0.05, hB - 0.9);
    for (const gb of LV) { const r0 = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => add(cc, add(mul(D, a * hB), add(mul(Sd, b * hB), [0, Hb, 0])))), apx = add(cc, [0, Hb + bz * 0.45, 0]); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, n0 = norm(crs(sub(r0[j], r0[i]), sub(apx, r0[i]))), nn = dot(n0, sub(r0[i], add(cc, [0, Hb, 0]))) > 0 ? n0 : mul(n0, -1); gb.roof.poly([r0[i], r0[j], apx], nn, [[0, 0], [B, 0], [B / 2, hB]], rec0, 0); } }
    // drums: a big central one with kokoshniki, four smaller ones on the diagonals
    const drum = (c, r, h, nw) => { const cu = 2 * Math.PI * r; cut(drumS(c, r, 0), { u0: 0, u1: cu, v0: 0, v1: h, du: 1.2, dv: 1.6, holes: Array.from({ length: nw }, (_, k) => ({ u: (k + 0.5) * cu / nw, v: h * 0.22, w: Math.min(0.9, cu / nw * 0.35), h: h * 0.5, shape: 'round', depth: 0.5, glass: G_.plain, frame: 0.15, frameKind: DS, seed: k })), kind: ST, ref: p => sub(p, [c[0], p[1], c[2]]) });
      lath([near, mid], 'masonry', c, [[r - 0.6, 0], [r - 0.6, h]], 16, ST); lath(LV, 'masonry', add(c, [0, h, 0]), [[r + 0.25, 0], [r + 0.25, 0.4], [r, 0.5]], 24, DS);
      { const pat = kb(K, 'domePaint', true) && r < B * 0.15 ? (hh(Math.round(c[0] * 7), Math.round(c[2] * 7), 3) < 0.5 ? 14.1 : 14.2) : null; if (pat != null) lath(LV, 'masonry', add(c, [0, h + 0.5, 0]), onionProfile(r * 1.02, r * 2.3, kv(K, 'bulge', 1.3), 20), 24, pat); else lath(LV, 'roof', add(c, [0, h + 0.5, 0]), onionProfile(r * 1.02, r * 2.3, kv(K, 'bulge', 1.3), 20), 24, 0); } crucifix(add(c, [0, h + 0.5 + r * 2.3 - 0.1, 0]), Math.max(0.7, r * 0.35)); };
    const yR = Hb + bz * 0.45 - 0.6, rc = B * 0.16;
    blk(LV, add(cc, [0, yR - 1, 0]), rc + 1.2, 1.0, rc + 1.2);
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, dir = [Math.cos(a), 0, Math.sin(a)], sd2 = [-dir[2], 0, dir[0]], ow = rc * 0.7, pts = archOutline(ow, ow * 1.15, 'ogee', 8).map(p => [p[0] - ow / 2, p[1]]); slab2([near, mid], add(add(cc, mul(dir, rc + 0.9)), [0, yR + 0.8, 0]), sd2, pts, 0.4, ST); }
    drum(add(cc, [0, yR + 0.8, 0]), rc, rc * 1.9, 8);
    if (K.domes == null || kv(K, 'domes', 1) > 0.5) for (const sa of [-1, 1]) for (const sw of [-1, 1]) { const q = add(cc, add(mul(D, sa * hB * 0.55), mul(Sd, sw * hB * 0.55))); drum(add(q, [0, yR - 0.4, 0]), rc * 0.58, rc * 1.25, 6); }
    // refectory and tented bell tower at the west end
    if (!kb(K, 'belltower', true)) return;
    const ra = L - B - 1, rl = Math.max(4, ra - B * 0.42), rh = Hb * 0.55, rw = hB * 0.75;
    if (rl > 4) { wallF(P(B * 0.42 + rl / 2, rw), Sd, rl, rh, Array.from({ length: Math.round(rl / 4) }, (_, k) => ({ u: (k + 0.5) * rl / Math.round(rl / 4), v: rh * 0.3, w: 1.0, h: rh * 0.4, shape: 'round', depth: 0.6, glass: G_.plain, frame: 0.2, frameKind: DS }))); wallF(P(B * 0.42 + rl / 2, -rw), mul(Sd, -1), rl, rh, []); blk([near, mid], P(B * 0.42 + rl / 2, 0), rl / 2, rh / 2 - 0.05, rw - 0.8); gable(P(B * 0.42 - 0.3, 0, rh), D, rl + 0.6, rw, rh, 0.5, [false, false]); }
    const tc = P(B * 0.21 + 0.3, 0), tr = B * 0.21, t1 = Hb * 0.8, t2 = tr * 1.6, nt = 8, cu = 2 * Math.PI * tr * 0.78;
    lath(LV, 'masonry', tc, [[tr, 0], [tr, t1]], 8, ST, { ph: Math.PI / 8 });
    cut(drumS(add(tc, [0, t1, 0]), tr * 0.78, Math.PI / 8), { u0: 0, u1: cu, v0: 0, v1: t2, du: 1, dv: 1.6, holes: Array.from({ length: nt }, (_, k) => ({ u: (k + 0.5) * cu / nt, v: 0.4, w: cu / nt * 0.55, h: t2 * 0.68, shape: 'round', depth: 0.5, pane: false, seed: k })), kind: ST, ref: p => sub(p, [tc[0], p[1], tc[2]]) });
    lath([near, mid], 'masonry', add(tc, [0, t1, 0]), [[tr * 0.45, 0], [tr * 0.45, t2]], 8, ST);
    lath(LV, 'masonry', add(tc, [0, t1 + t2, 0]), [[tr * 0.9, 0], [tr * 0.9, 0.6]], 8, DS, { ph: Math.PI / 8 });
    lath(LV, 'roof', add(tc, [0, t1 + t2 + 0.6, 0]), [[tr * 0.85, 0], [tr * 0.12, tr * 3.0]], 8, 0, { ph: Math.PI / 8 });
    lath(LV, 'roof', add(tc, [0, t1 + t2 + 0.6 + tr * 2.95, 0]), onionProfile(tr * 0.2, tr * 0.5, 1.3, 10), 12, 0);
    crucifix(add(tc, [0, t1 + t2 + 0.6 + tr * 3.4, 0]), 0.8);
    return;
  }

  if (v.recipe === 'shikhara') {
    // a Hindu Nagara temple on a high plinth: a porch, a pillared mandapa under a stepped pyramidal roof, a sanctum whose
    // walls step out in projections (rathas), and over it the curvilinear shikhara: courses that draw in as they rise,
    // bands every few courses, miniature shikharas (urushringa) clustered up its faces, an amalaka and a kalasha on top
    const Hj = Math.max(2.4, W * 0.08), Sg = Math.min(W * 0.62, L * 0.36), hg = Sg / 2, cg = P(L - hg - 1.5, 0), Hw = Sg * 0.55;
    blk(LV, P(L / 2, 0), L / 2 - 0.2, Hj / 2, hw - 0.2, ST);
    for (let k = 0; k < 3; k++) blk(LV, P(-0.4 + (2 - k) * 0.6 + 0.0, 0, k * Hj / 3), 0.35, Hj / 6, 2.2, DS);
    // the plan with projections: a square whose sides step out twice (pancha-ratha), scaled by s
    const plan = s => { const h = hg * s, o1 = h * 0.12, o2 = h * 0.06, pts = []; for (let k = 0; k < 4; k++) { const rot = q => { const a = k * Math.PI / 2; return [q[0] * Math.cos(a) - q[1] * Math.sin(a), q[0] * Math.sin(a) + q[1] * Math.cos(a)]; };
      for (const q of [[h, -h], [h, -h * 0.62], [h + o2, -h * 0.62], [h + o2, -h * 0.3], [h + o1 + o2, -h * 0.3], [h + o1 + o2, h * 0.3], [h + o2, h * 0.3], [h + o2, h * 0.62], [h, h * 0.62]]) pts.push(rot(q)); } return pts; };
    const pl = (s, cy, c0 = cg) => plan(s).map(q => add(c0, add(add(mul(D, q[0]), mul(Sd, q[1])), [0, cy, 0])));
    for (const gb of LV) loft(gb.masonry, [pl(1, Hj), pl(1, Hj + Hw)], rec0, ST);
    for (const gb of LV) loft(gb.masonry, [pl(1.06, Hj + Hw), pl(1.06, Hj + Hw + 0.6)], rec0, DS);
    // niches on the central projections
    for (const o2 of [D, Sd, mul(Sd, -1)]) { const q = add(cg, mul(o2, hg * 1.18 + 0.02)); wallF(add(q, [0, Hj + Hw * 0.15, 0]), o2, hg * 0.6, Hw * 0.7, [{ u: hg * 0.3, v: Hw * 0.08, w: hg * 0.3, h: Hw * 0.5, shape: 'rect', depth: 0.6, pane: false, frame: 0.15, frameKind: DS }], ST, [near, mid]); }
    // the shikhara: courses on a curved profile; bands; an amalaka and kalasha; urushringas
    const tower = (c0, s0, H, nC, lvl, sets) => {
      const sc = t => s0 * (1 - 0.62 * Math.pow(t, kv(K, 'curve', 1.45))), hc = H / nC, rings = [];
      for (let k = 0; k <= nC; k++) { const t = k / nC, band = k % 3 === 0 && k > 0 && k < nC; rings.push(pl(sc(t), Hj + Hw + 0.6 + t * H, c0)); if (band && lvl === 0) { rings.push(pl(sc(t) * 1.04, Hj + Hw + 0.6 + t * H + 0.02, c0), pl(sc(t) * 1.04, Hj + Hw + 0.6 + t * H + hc * 0.35, c0), pl(sc(t), Hj + Hw + 0.6 + t * H + hc * 0.37, c0)); } }
      for (const gb of sets) loft(gb.masonry, rings, rec0, ST);
      const top = add(c0, [0, Hj + Hw + 0.6 + H, 0]), rA = hg * sc(1) * 0.95;
      for (const gb of sets) { const ar = []; for (let i = 0; i <= 4; i++) { const t = i / 4, r = rA * (0.55 + 0.45 * Math.sin(t * Math.PI)); ar.push(ring(add(top, [0, 0.2 + t * rA * 0.55, 0]), [1, 0, 0], [0, 0, 1], r, r, gb === near ? 32 : 12, 2, 0, gb === near ? (a => 1 - 0.07 * Math.abs(Math.cos(16 * a))) : null)); } loft(gb.masonry, ar, rec0, DS); }
      if (lvl === 0) for (const gb of sets) { lathe(gb.masonry, add(top, [0, 0.2 + rA * 0.55, 0]), [[rA * 0.5, 0], [rA * 0.6, rA * 0.2], [rA * 0.35, rA * 0.45], [rA * 0.12, rA * 0.55], [rA * 0.25, rA * 0.68], [0.02, rA * 1.1]], gb === near ? 16 : 8, rec0, DS); }
    };
    const Hs = Sg * 1.35;
    tower(cg, 1, Hs, Math.round(kv(K, 'courses', 15)), 0, LV);
    for (const o2 of [D, mul(D, -1), Sd, mul(Sd, -1)]) for (const [f, s, h, dz] of [[0.86, 0.42, 0.55, 0], [0.98, 0.28, 0.32, 0]].slice(0, Math.round(kv(K, 'miniatures', 2)))) { const c2 = add(add(cg, mul(o2, hg * f)), [0, 0, 0]); if (dot(o2, D) < -0.5 && f < 0.9) continue; tower(c2, s, Hs * h, 6, 1, [near, mid]); void dz; }
    // mandapa: pillars in a grid, a stepped pyramidal roof; a porch in front
    const ma = L - Sg - 1.5 - Sg * 0.45, mc = P(ma, 0), ms = Sg * 0.48, Hm = Hw * 0.8, np = 4;
    for (let i = 0; i < np; i++) for (let j = 0; j < np; j++) { if (i > 0 && i < np - 1 && j > 0 && j < np - 1) continue; const q = add(mc, add(add(mul(D, -ms + (i + 0.5) * 2 * ms / np), mul(Sd, -ms + (j + 0.5) * 2 * ms / np)), [0, Hj, 0])); blk([near, mid], q, 0.35, Hm / 2, 0.35, DS); blk(LV, add(q, [0, Hm * 0.85, 0]), 0.5, Hm * 0.075, 0.5, DS); }
    blk(LV, add(mc, [0, Hj, 0]), ms * 0.55, Hm / 2, ms * 0.55, ST);
    for (let k = 0; k < 6; k++) { const s = ms * (1.08 - k * 0.15), y = Hj + Hm + k * 0.95; blk(LV, add(mc, [0, y, 0]), s, 0.32, s, DS); blk(LV, add(mc, [0, y + 0.64, 0]), s * 0.9, 0.16, s * 0.9, ST); }
    const mt = add(mc, [0, Hj + Hm + 6 * 0.95, 0]); for (const gb of LV) { const ar = []; for (let i = 0; i <= 3; i++) { const t = i / 3, r = ms * 0.22 * (0.55 + 0.45 * Math.sin(t * Math.PI)); ar.push(ring(add(mt, [0, t * ms * 0.15, 0]), [1, 0, 0], [0, 0, 1], r, r, 16, 2)); } loft(gb.masonry, ar, rec0, DS); }
    finial(add(mt, [0, ms * 0.15, 0]), 0.8);
    const pc = P(ma - ms - 2.4, 0); for (const sw of [-1, 1]) blk([near, mid], add(pc, add(mul(Sd, sw * 2.0), [0, Hj, 0])), 0.3, Hm * 0.4, 0.3, DS); blk(LV, add(pc, [0, Hj + Hm * 0.8, 0]), 2.6, 0.3, 2.8, DS);
    for (const gb of LV) box(gb.masonry, add(P((ma + ms + L - Sg - 1.5) / 2, 0), [0, Hj + Hw * 0.4, 0]), mul(D, Math.max(0.5, (L - Sg - 1.5 - ma - ms) / 2)), [0, Hw * 0.4, 0], mul(Sd, hg * 0.5), ST);
    return;
  }
}
