// Hero detail (knob heroDetail): what a close camera reads as real. Window joinery (sashes, glazing beads, double-glazing
// spacers, tracks, handles), panelled doors with thresholds, railing channels and posts, profiled sills, bevelled slabs,
// shadow gaps, drip lines, metal copings, pitched roofs laid tile by tile with ridge and hip caps, fascias, gutters and
// downpipes; inside: door leaves and architraves, window boards, curtains, downlight trims, shadow gaps, switches, sockets.
import { facePoint } from './plan.js';
import { roundedRect } from './geo.js';
const hexL = h => { const n = parseInt(String(h).replace('#', ''), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255].map(c => Math.pow(c, 2.2)); };
const SPACER = hexL('#55585b'), RUBBER = hexL('#151515');

// ---------- windows and doors (kit instances) ----------
export function windowDetail(K, B, F, o, k, fc, faceBox) {
  const w = o.u1 - o.u0, h = o.v1 - o.v0, D = o.depth, n = Math.max(1, o.panels), pw = w / n, light = fc.map(c => Math.min(1, c * 1.6 + 0.05));
  const frameless = o.kind === 'frameless' || o.kind === 'curtain', sashKind = ['casement', 'french', 'fixed', 'sash', 'arched', 'porthole'].includes(o.kind);
  const f = frameless ? 0.03 : k.frameW, fd = frameless ? 0.07 : Math.min(0.1, Math.max(0.06, (o.t || 0.2) * 0.3));
  if (o.kind === 'door') {
    const ld = D + 0.02;
    faceBox(K, 'metal', B, F, o.u0, o.u0 + 0.07, o.v0, o.v1, D - 0.04, D + 0.06, fc); faceBox(K, 'metal', B, F, o.u1 - 0.07, o.u1, o.v0, o.v1, D - 0.04, D + 0.06, fc); faceBox(K, 'metal', B, F, o.u0, o.u1, o.v1 - 0.07, o.v1, D - 0.04, D + 0.06, fc);
    const lc = hexL('#2b2724');
    faceBox(K, 'metal', B, F, o.u0 + 0.07, o.u1 - 0.07, o.v0 + 0.01, o.v1 - 0.07, ld - 0.02, ld + 0.02, lc);
    for (const [a, b] of [[0.15, 0.48], [0.55, 0.92]]) faceBox(K, 'metal', B, F, o.u0 + 0.2, o.u1 - 0.2, o.v0 + h * a, o.v0 + h * b, ld - 0.03, ld - 0.02, lc.map(c => c * 1.25));
    faceBox(K, 'metal', B, F, o.u1 - 0.2, o.u1 - 0.18, o.v0 + 1.0, o.v0 + 1.1, ld - 0.06, ld - 0.02, light); faceBox(K, 'metal', B, F, o.u1 - 0.32, o.u1 - 0.18, o.v0 + 1.03, o.v0 + 1.05, ld - 0.07, ld - 0.05, light);
    faceBox(K, 'metal', B, F, o.u0 - 0.02, o.u1 + 0.02, o.v0 - 0.01, o.v0 + 0.025, -0.04, D + 0.06, hexL('#9a968e'));
    return;
  }
  // outer frame or slim channels
  for (const [u0, u1, v0, v1] of [[o.u0, o.u1, o.v0, o.v0 + f], [o.u0, o.u1, o.v1 - f, o.v1], [o.u0, o.u0 + f, o.v0, o.v1], [o.u1 - f, o.u1, o.v0, o.v1]]) faceBox(K, 'metal', B, F, u0, u1, v0, v1, D - fd / 2, D + fd / 2, fc);
  if (frameless) { faceBox(K, 'metal', B, F, o.u0, o.u1, o.v0 - 0.025, o.v0 + 0.012, D - 0.06, D + 0.06, RUBBER); faceBox(K, 'metal', B, F, o.u0, o.u1, o.v1 - 0.012, o.v1 + 0.02, D - 0.06, D + 0.06, RUBBER); }
  if (o.kind === 'sliding') { faceBox(K, 'metal', B, F, o.u0, o.u1, o.v0, o.v0 + 0.045, D - 0.075, D + 0.075, fc); faceBox(K, 'metal', B, F, o.u0, o.u1, o.v1 - 0.06, o.v1, D - 0.075, D + 0.075, fc); }
  for (let i = 0; i < n; i++) {
    const a = o.u0 + i * pw, b = a + pw, off = o.kind === 'sliding' ? (i % 2 ? 0.035 : -0.035) : 0, d = D + off;
    if (i > 0) faceBox(K, 'metal', B, F, a - (frameless ? 0.004 : f * 0.6), a + (frameless ? 0.004 : f * 0.6), o.v0, o.v1, D - fd / 2, D + fd / 2, frameless ? RUBBER : fc);
    let gi = frameless ? 0.006 : f + 0.005;
    if (sashKind || o.kind === 'sliding') { // sash or sliding panel frame, beads inside it
      const s = o.kind === 'sliding' ? 0.05 : 0.055, sd = 0.055, y0 = o.v0 + (o.kind === 'sliding' ? 0.045 : f), y1 = o.v1 - (o.kind === 'sliding' ? 0.06 : f), x0 = a + (i === 0 ? f : 0.004), x1 = b - (i === n - 1 ? f : 0.004);
      for (const [u0, u1, v0, v1] of [[x0, x1, y0, y0 + s], [x0, x1, y1 - s, y1], [x0, x0 + s, y0, y1], [x1 - s, x1, y0, y1]]) faceBox(K, 'metal', B, F, u0, u1, v0, v1, d - sd / 2, d + sd / 2, fc);
      for (const [u0, u1, v0, v1] of [[x0 + s, x1 - s, y0 + s, y0 + s + 0.014], [x0 + s, x1 - s, y1 - s - 0.014, y1 - s], [x0 + s, x0 + s + 0.014, y0 + s, y1 - s], [x1 - s - 0.014, x1 - s, y0 + s, y1 - s]]) faceBox(K, 'metal', B, F, u0, u1, v0, v1, d + 0.012, d + 0.026, fc);
      gi = (x0 - a) + s;
      if (o.kind === 'sliding') faceBox(K, 'metal', B, F, i % 2 ? x0 + 0.01 : x1 - 0.03, i % 2 ? x0 + 0.03 : x1 - 0.01, o.v0 + h * 0.42, o.v0 + h * 0.62, d - sd / 2 - 0.035, d - sd / 2, light);
      if ((o.kind === 'casement' || o.kind === 'french') && n > 0) { const hu = i % 2 ? x0 + 0.03 : x1 - 0.03, hv = o.v0 + Math.min(1.05, h * 0.5);
        faceBox(K, 'metal', B, F, hu - 0.012, hu + 0.012, hv - 0.04, hv + 0.04, d - sd / 2 - 0.012, d - sd / 2, light); faceBox(K, 'metal', B, F, hu - 0.012, hu + 0.012, hv - 0.13, hv, d - sd / 2 - 0.045, d - sd / 2 - 0.03, light); }
    }
    // double glazing: two panes and the spacer bar between them
    const g0 = a + gi, g1 = b - gi, v0 = o.v0 + (sashKind || o.kind === 'sliding' ? gi : 0.006), v1 = o.v1 - (sashKind || o.kind === 'sliding' ? gi : 0.006);
    if (g1 - g0 > 0.05 && v1 - v0 > 0.05) {
      faceBox(K, 'glass', B, F, g0, g1, v0, v1, d - 0.014, d - 0.008, null, o.lit || 0);
      for (const [u0, u1, y0, y1] of [[g0, g1, v0, v0 + 0.01], [g0, g1, v1 - 0.01, v1], [g0, g0 + 0.01, v0, v1], [g1 - 0.01, g1, v0, v1]]) faceBox(K, 'metal', B, F, u0, u1, y0, y1, d - 0.008, d + 0.008, SPACER);
    }
  }
}
export function railDetail(K, B, F, o, fc, faceBox) {
  if (o.rail === 'glass') {
    faceBox(K, 'metal', B, F, o.u0, o.u1, o.v0, o.v0 + 0.12, 0.02, 0.14, fc);
    const n = Math.max(1, Math.round((o.u1 - o.u0) / 1.5)), step = (o.u1 - o.u0) / n;
    for (let i = 0; i < n; i++) faceBox(K, 'glass', B, F, o.u0 + i * step + 0.006, o.u0 + (i + 1) * step - 0.006, o.v0 + 0.08, o.v0 + 1.05, 0.072, 0.088, null, 0);
  } else {
    for (let u = o.u0 + 0.03; u <= o.u1; u += 1.2) faceBox(K, 'metal', B, F, u - 0.02, u + 0.02, o.v0, o.v0 + 1.02, 0.03, 0.07, fc);
    faceBox(K, 'metal', B, F, o.u0, o.u1, o.v0 + 0.98, o.v0 + 1.04, 0.02, 0.08, fc); faceBox(K, 'metal', B, F, o.u0, o.u1, o.v0 + 0.08, o.v0 + 0.11, 0.035, 0.065, fc);
    for (let u = o.u0 + 0.1; u < o.u1 - 0.05; u += 0.11) faceBox(K, 'metal', B, F, u - 0.007, u + 0.007, o.v0 + 0.11, o.v0 + 0.98, 0.043, 0.057, fc);
  }
}
// profiled stone sill: body, nosing step and a drip groove underneath
export function sillDetail(B, F, o) {
  const pt = (u, v, d) => facePoint(F, u, v, d), box = (u0, u1, v0, v1, d0, d1, key = 'trim') => { const a = pt(u0, v0, d0), b = pt(u1, v1, d1); B.bevelBox(key, Math.min(a[0], b[0]), a[1], Math.min(a[2], b[2]), Math.max(a[0], b[0]), b[1], Math.max(a[2], b[2]), 0.006); };
  box(o.u0 - 0.05, o.u1 + 0.05, o.v0 - 0.05, o.v0 - 0.005, -0.05, (o.t || 0.2) * 0.5);
  box(o.u0 - 0.04, o.u1 + 0.04, o.v0 - 0.005, o.v0 + 0.012, -0.03, (o.t || 0.2) * 0.4);
  const a = pt(o.u0 - 0.03, o.v0 - 0.056, -0.035), b = pt(o.u1 + 0.03, o.v0 - 0.049, -0.025); B.box('dark', Math.min(a[0], b[0]), a[1], Math.min(a[2], b[2]), Math.max(a[0], b[0]), b[1], Math.max(a[2], b[2]));
}

// ---------- slabs, base, copings (shell) ----------
// floor slab with a shadow gap under it, bevelled roof slab, metal coping on flush roofs; returns true when it drew the slabs
export function slabsDetail(B, plan, v, st, k, h0, h1, top) {
  if (h0 || h1) return false;
  const W = v.w / 2, D = v.d / 2, atGround = Math.abs(v.y - (plan.base ?? 0)) < 0.25;
  if (atGround && v.floorT >= 0.12) { B.bevelBox(st, -W, 0.05, -D, W, v.floorT, D, 0.008); B.box('dark', -W + 0.04, 0, -D + 0.04, W - 0.04, 0.05, D - 0.04); }
  else B.bevelBox(st, -W, 0, -D, W, v.floorT, D, 0.01);
  B.bevelBox(st, -W, top, -D, W, v.h, D, 0.012);
  if ((v.roof === 'flat' || v.roof === 'none') && ['render', 'brick', 'stone'].includes(k.wallMat) && B.kit) {
    const c = hexL(k.wallMat === 'brick' ? '#2e2f31' : '#e6e5e1'), y = v.h;
    for (const [cx, cz, sx, sz] of [[0, D - 0.11, 2 * W + 0.05, 0.27], [0, -D + 0.11, 2 * W + 0.05, 0.27], [W - 0.11, 0, 0.27, 2 * D - 0.4], [-W + 0.11, 0, 0.27, 2 * D - 0.4]]) B.kit.add('metal', B, [cx, y + 0.012, cz], [sx, 0.024, sz], c);
    for (const [cx, cz, sx, sz] of [[0, D + 0.017, 2 * W + 0.05, 0.01], [0, -D - 0.017, 2 * W + 0.05, 0.01], [W + 0.017, 0, 0.01, 2 * D + 0.04], [-W - 0.017, 0, 0.01, 2 * D + 0.04]]) B.kit.add('metal', B, [cx, y - 0.02, cz], [sx, 0.065, sz], c);
  }
  if (v.roof === 'parapet' && k.parapetH > 0) { const p = v.h + k.parapetH;
    for (const [x0, z0, x1, z1] of [[-W - 0.03, D - 0.23, W + 0.03, D + 0.03], [-W - 0.03, -D - 0.03, W + 0.03, -D + 0.23], [-W - 0.03, -D + 0.23, -W + 0.23, D - 0.23], [W - 0.23, -D + 0.23, W + 0.03, D - 0.23]]) B.bevelBox('trim', x0, p, z0, x1, p + 0.05, z1, 0.008);
    B.quad('roof', [-W + 0.2, v.h + 0.01, D - 0.2], [W - 0.2, v.h + 0.01, D - 0.2], [W - 0.2, v.h + 0.01, -D + 0.2], [-W + 0.2, v.h + 0.01, -D + 0.2], [[-W, -D], [W, -D], [W, D], [-W, D]]);
    for (const [x, z] of [[W * 0.6, D * 0.5], [-W * 0.6, -D * 0.5]]) B.box('dark', x - 0.08, v.h + 0.01, z - 0.08, x + 0.08, v.h + 0.03, z + 0.08);
  }
  return true;
}
// thin dark drip line under the edge of an overhanging slab
export function dripDetail(B, v) {
  if (v.y < 1 || v.kind !== 'slab' || v.r > 0.02 || v.notch || v.taper) return;
  const W = v.w / 2 - 0.06, D = v.d / 2 - 0.06;
  for (const [x0, z0, x1, z1] of [[-W, D - 0.012, W, D], [-W, -D, W, -D + 0.012], [-W, -D, -W + 0.012, D], [W - 0.012, -D, W, D]]) B.box('dark', x0, -0.004, z0, x1, 0.0005, z1, new Set(['top']));
}

// ---------- pitched roofs, tile by tile ----------
// plane quad a,b (eave), c,d (top) in volume space; kind 1 clay, 2 slate, 3 metal; rnd: seeded stream
export function tilePlane(B, A, Bp, C, D, kind, rnd) {
  const sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]], add = (p, q) => [p[0] + q[0], p[1] + q[1], p[2] + q[2]], mul = (p, s) => [p[0] * s, p[1] * s, p[2] * s], lerp = (p, q, t) => add(p, mul(sub(q, p), t));
  const cr = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], len = v => Math.hypot(...v);
  let nrm = cr(sub(Bp, A), sub(D, A)); if (nrm[1] < 0) nrm = mul(nrm, -1); nrm = mul(nrm, 1 / (len(nrm) || 1));
  const slope = len(sub(lerp(D, C, 0.5), lerp(A, Bp, 0.5))); if (slope < 0.2) return 0;
  let count = 0;
  if (kind === 3) { // standing seams running up the slope
    const eave = len(sub(Bp, A)), n = Math.max(1, Math.round(eave / 0.5));
    for (let j = 1; j < n; j++) { const s = j / n, p0 = lerp(A, Bp, s), p1 = lerp(D, C, s), up = sub(p1, p0);
      B.obox('roof', add(lerp(p0, p1, 0.5), mul(nrm, 0.02)), mul(nrm, 0.04), cr(up, nrm).map(x => x / (len(cr(up, nrm)) || 1) * 0.025), up); count++; }
    return count;
  }
  const cs = kind === 2 ? 0.25 : 0.32, tw = kind === 2 ? 0.3 : 0.22, th = kind === 2 ? 0.012 : 0.024, courses = Math.max(1, Math.floor(slope / cs));
  for (let i = 0; i < courses; i++) {
    const t0 = i / courses, t1 = (i + 1) / courses, L0 = lerp(A, D, t0), R0 = lerp(Bp, C, t0), L1 = lerp(A, D, t1), R1 = lerp(Bp, C, t1), w0 = len(sub(R0, L0));
    const m = Math.max(1, Math.round(w0 / tw)), shift = kind === 2 && i % 2 ? 0.5 : 0;
    for (let j = -1; j < m; j++) {
      const s0 = Math.max(0, (j + shift) / m), s1 = Math.min(1, (j + 1 + shift) / m); if (s1 - s0 < 0.2 / m) continue;
      const a0 = lerp(L0, R0, s0), a1 = lerp(L0, R0, s1), b0 = lerp(L1, R1, s0), b1 = lerp(L1, R1, s1);
      const X = mul(sub(a1, a0), 0.96), up = sub(lerp(b0, b1, 0.5), lerp(a0, a1, 0.5)), lift = 0.005 + rnd() * 0.006;
      const Z = sub(mul(up, 1.28), mul(nrm, 0.022 + rnd() * 0.01)), c = add(add(lerp(lerp(a0, a1, 0.5), lerp(b0, b1, 0.5), 0.62), mul(nrm, th / 2 + lift)), mul(X, (rnd() - 0.5) * 0.03));
      B.obox('roof', c, X, mul(nrm, th), Z); count++;
    }
  }
  return count;
}
// half-round caps along a ridge or hip line (p -> q), on the roof's up side
export function capLine(B, p, q, kind) {
  const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], L = Math.hypot(...d); if (L < 0.2) return;
  const n = Math.max(1, Math.round(L / 0.42)), dh = d.map(x => x / L), side = Math.abs(dh[1]) > 0.9 ? [1, 0, 0] : [-dh[2], 0, dh[0]], sl = Math.hypot(...side), s = side.map(x => x / sl);
  const up = [dh[1] * s[2] - dh[2] * s[1], dh[2] * s[0] - dh[0] * s[2], dh[0] * s[1] - dh[1] * s[0]], u = up[1] < 0 ? up.map(x => -x) : up;
  const r = kind === 2 ? 0.12 : 0.15;
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, c = [p[0] + d[0] * t + u[0] * 0.05, p[1] + d[1] * t + u[1] * 0.05, p[2] + d[2] * t + u[2] * 0.05];
    const X = d.map(x => x / n * 1.04), a = Math.SQRT1_2 * r;
    B.obox('roof', c, X, [(u[0] + s[0]) * a, (u[1] + s[1]) * a, (u[2] + s[2]) * a], [(s[0] - u[0]) * a, (s[1] - u[1]) * a, (s[2] - u[2]) * a]); }
}
// eave: fascia board, gutter and the downpipes at its ends
export function eaveLine(B, p, q, groundY, fasciaKey) {
  const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], L = Math.hypot(...d); if (L < 0.5) return;
  const side = [-d[2] / L, 0, d[0] / L], c = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
  B.obox(fasciaKey, [c[0], c[1] - 0.09, c[2]], d, [0, 0.18, 0], side.map(x => x * 0.025));
  if (!B.kit) return;
  const gc = hexL('#4c5054'), out = [c[0] + side[0] * 0.09, c[1] - 0.06, c[2] + side[2] * 0.09];
  // gutter along the eave (kit metal, oriented with the volume transform already applied by B)
  B.kit.addM('metal', B, out, d, [0, 0.11, 0], side.map(x => x * 0.13), gc);
  for (const e of [p, q]) { const x = e[0] + side[0] * 0.09 + (e === p ? 1 : -1) * d[0] / L * 0.25, z = e[2] + side[2] * 0.09 + (e === p ? 1 : -1) * d[2] / L * 0.25, h = e[1] - 0.06 - groundY;
    if (h > 0.5) B.kit.addM('metal', B, [x, groundY + h / 2, z], [0.08, 0, 0], [0, h, 0], [0, 0, 0.08], gc); }
}

// ---------- interior finishing ----------
export function interiorDetail(B, K, plan, v, rooms, lampOf, k, fcLight, v2 = false, wallsOnly = null) {
  const walls = wallsOnly || (rooms.length ? plan.walls.filter(w => w.vol === v.id) : []); // rooms and walls can be passed in separate chunks
  for (const r of rooms) {
    if (r.type === 'landing') continue;
    const L = lampOf(plan, r), y = r.y, ch = y + r.h - 0.004;
    // shadow gap where walls meet the ceiling
    if (r.ceiling !== 'grid' && r.type !== 'stair') for (const [x0, z0, x1, z1] of [[r.x0, r.z0, r.x1, r.z0 + 0.006], [r.x0, r.z1 - 0.006, r.x1, r.z1], [r.x0, r.z0, r.x0 + 0.006, r.z1], [r.x1 - 0.006, r.z0, r.x1, r.z1]]) B.box('dark', x0, ch - 0.016, z0, x1, ch, z1, null, L);
    // downlights: trim ring + lens
    if (!v2 && r.ceiling !== 'grid' && r.type !== 'stair') for (let x = r.x0 + 1.0; x < r.x1 - 0.5; x += 1.8) for (let z = r.z0 + 1.0; z < r.z1 - 0.5; z += 1.8) { B.cyl('metalInt', x, z, 0.055, ch - 0.008, ch, 14, L); B.cyl('light', x, z, 0.038, ch - 0.011, ch - 0.007, 14, L); }
    // switch by the room's first door side, sockets along the back wall
    B.box('white', r.x0 + 0.18, y + 1.05, r.z0 + 0.012, r.x0 + 0.27, y + 1.14, r.z0 + 0.02, null, L);
    for (let x = r.x0 + 0.8; x < r.x1 - 0.4; x += 2.6) { B.box('white', x - 0.04, y + 0.28, r.z0 + 0.012, x + 0.04, y + 0.36, r.z0 + 0.02, null, L); B.box('dark', x - 0.015, y + 0.31, r.z0 + 0.0195, x + 0.015, y + 0.33, r.z0 + 0.021, null, L); }
    // skirting on the two other sides (the first two are drawn by the base build)
    for (const [x0, z0, x1, z1] of [[r.x0, r.z1 - 0.012, r.x1, r.z1], [r.x1 - 0.012, r.z0, r.x1, r.z1]]) if (!frontGlazed(plan, v, r, z1 === r.z1 && x0 === r.x0)) B.box('trimInt', x0, y, z0, x1, y + 0.08, z1, new Set(['bottom']), L);
    // curtains on tall glazing of living rooms and bedrooms (front face)
    if (!v2 && k.curtains && ['living', 'bedroom', 'lounge'].includes(r.type) && r.row === 'front' && frontGlazed(plan, v, r, true)) {
      const z = r.z1 - 0.16, h0 = y + 0.02, h1 = ch - 0.05, sw = Math.min(0.55, (r.x1 - r.x0) * 0.12);
      B.pleat('fabric', r.x0 + 0.05, r.x0 + 0.05 + sw, z, 0.045, 7, h0, h1, L); B.pleat('fabric', r.x1 - 0.05 - sw, r.x1 - 0.05, z, 0.045, 7, h0, h1, L);
      B.box('metalInt', r.x0 + 0.02, h1, z - 0.02, r.x1 - 0.02, h1 + 0.03, z + 0.02, null, L);
    }
  }
  // door leaves, frames and architraves in every partition doorway
  for (const w of walls) {
    if (w.glass) continue;
    const alongX = Math.abs(w.x1 - w.x0) > Math.abs(w.z1 - w.z0), ra = plan.rooms[w.ra], La = lampOf(plan, ra);
    for (const d of w.doors) {
      if ((k.arches === 'on' || (k.arches !== 'off' && k.interiorStyle === 'minimal')) && d.w > 1.05 && w.h - 0.16 - d.w / 2 >= 1.7) continue; // an arch has no square frame
      const c0 = (alongX ? w.x0 : w.z0) + d.at - d.w / 2, c1 = c0 + d.w, fixed = alongX ? w.z0 : w.x0, t = w.t / 2 + 0.012, y = w.y, top = y + 2.15;
      const bx = (a0, a1, y0, y1, b0, b1, key) => alongX ? B.box(key, a0, y0, b0, a1, y1, b1, null, La) : B.box(key, b0, y0, a0, b1, y1, a1, null, La);
      for (const s of [-1, 1]) { // architrave both faces: two jambs and a head
        const b0 = s < 0 ? fixed - t - 0.012 : fixed + t, b1 = b0 + 0.012;
        bx(c0 - 0.07, c0, y, top + 0.07, b0, b1, 'trimInt'); bx(c1, c1 + 0.07, y, top + 0.07, b0, b1, 'trimInt'); bx(c0 - 0.07, c1 + 0.07, top, top + 0.07, b0, b1, 'trimInt');
      }
      bx(c0, c0 + 0.015, y, top, fixed - t, fixed + t, 'trimInt'); bx(c1 - 0.015, c1, y, top, fixed - t, fixed + t, 'trimInt'); bx(c0, c1, top - 0.015, top, fixed - t, fixed + t, 'trimInt');
      if (!v2 && d.w <= 1.0) { // a leaf standing open at 90 degrees into room A, hinged at c0, with a lever handle
        const sgn = ra && ((alongX ? (ra.z0 + ra.z1) / 2 : (ra.x0 + ra.x1) / 2) > fixed) ? 1 : -1, l0 = fixed + sgn * t, l1 = l0 + sgn * (d.w - 0.03);
        bx(c0 + 0.015, c0 + 0.055, y + 0.01, top - 0.01, Math.min(l0, l1), Math.max(l0, l1), 'cabinet');
        const hz = l0 + sgn * (d.w - 0.1); bx(c0 + 0.055, c0 + 0.075, y + 1.0, y + 1.03, hz - 0.06, hz + 0.06, 'metalInt'); bx(c0 - 0.005, c0 + 0.015, y + 1.0, y + 1.03, hz - 0.06, hz + 0.06, 'metalInt');
      }
    }
  }
  // window boards under every sill on the inside
  for (const o of plan.openings) {
    if (o.vol !== v.id || !o.sill || o.door) continue;
    const F = faceFrameOf(v, o.face), a = facePoint(F, o.u0 - 0.04, o.v0 - 0.025, o.t - 0.02), b = facePoint(F, o.u1 + 0.04, o.v0, o.t + 0.045);
    B.box('trimInt', Math.min(a[0], b[0]), a[1], Math.min(a[2], b[2]), Math.max(a[0], b[0]), b[1], Math.max(a[2], b[2]));
  }
}
import { faceFrame as faceFrameOf } from './plan.js';
function frontGlazed(plan, v, r, front) { return front && plan.openings.some(o => o.vol === v.id && o.room === r.id && o.face === 'front' && o.v1 - o.v0 > 1.8); }
export { roundedRect };
