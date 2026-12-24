// Petals for close-ups: the geometry (curved, cupped, rolled, ruffled, crinkled sheets on a grid, phyllotaxis discs, floret cards, rods and solids) and the PETAL TABLE the petal shader reads.
// Everything that makes a flower's head lives in ONE mesh drawn by ONE shader (petalmat.js): petals, sepals, discs, florets, stamens, pods, even the stem. A species is rows of this table plus numbers here.
//
// parts (how the shader draws a piece; aUV.z = petal id + 128 * part):
//   0 sheet    a petal, tepal, sepal or bract: an outline cut by an SDF, colour from base to tip, veins, spots, a blotch, a picotee edge, back-lit translucency and sheen (u = x across in petal lengths, v along 0..1)
//   1 disc     the head of a daisy or sunflower: florets on golden-angle rings (u, v = -1..1 over the disc)
//   2 floret   a whole small flower on one card, n petals round an eye (forget-me-not, hydrangea, cow parsley, allium) with the same colour model as a sheet (u, v = -1..1)
//   3 solid    stamens, pods, stigmas, stems, vases: vertex colour, fine stripes, no cut-out
// bloom kinds (how the vertex shader opens a piece; aAxis.w = kind + delay, delay 0..0.99 staggers heads inside one plant):
//   0 petal (rotates open about its base and grows), 1 sepal (rotates, keeps its size), 2 caducous sepal (encloses the bud, falls when the flower opens), 3 centre (grows with the bloom), 4 static
import { MeshBuilder } from './meshbuild.js';
import { TAU, clamp, lerp, norm, cross, add, sub, mul, dot, rot, perp, hex, smooth, mulberry } from './math.js';

export const PART = { sheet: 0, disc: 1, floret: 2, solid: 3 };
export const KIND = { petal: 0, sepal: 1, caducous: 2, centre: 3, static: 4 };
export const PETALS = [];
const byName = new Map();
/** a petal row: outline (w = widest half width / length, peak = where it is widest, b1 / b2 = fullness below / above it), tip (notch, teeth, toothD), colours (tip, throat, blotch, veins, spots, edge, underside),
 *  veinN (veins across), crinkle, rIn (floret: how round, 0.15 star .. 0.8 overlapping), nPet (floret petals), trans (translucency), sheen, rough. Disc rows: tip = open outer florets, throat = the green centre, blotch = the seeds, veinN = rings. */
export function definePetal(name, o) {
  if (byName.has(name)) return byName.get(name);
  const s = { name, w: 0.45, peak: 0.55, b1: 0.6, b2: 0.55, notch: 0, teeth: 0, toothD: 0, spotScale: 1, tip: '#ffffff', tipMix: 0, throat: '#ffffff', throatSize: 0, blotch: '#000000', blotchSize: 0,
    vein: '#000000', veinStr: 0, veinN: 9, crinkle: 0, rIn: 0.7, nPet: 5, spot: '#000000', spotAmt: 0, edge: '#ffffff', edgeW: 0, trans: 0.8, sheen: 0.15, rough: 0.55, under: '#ffffff', underMix: 0, serr: 0, slant: 0, lobes: 0, lobeDepth: 0, ...o };
  s.id = PETALS.length; PETALS.push(s); byName.set(name, s.id); return s.id;
}
export const petalId = (name) => { const id = byName.get(name); if (id === undefined) throw new Error('no petal row ' + name); return id; };
export const hasPetal = (name) => byName.has(name);
export const petalRow = (name) => PETALS[petalId(name)];
export const PT_W = 12, PT_H = 128;
const lin = (c) => c.map((v) => Math.pow(v, 2.2));
export function petalTableData() {
  const a = new Float32Array(PT_W * PT_H * 4);
  for (const s of PETALS) {
    const L = (h) => lin(hex(h));
    a.set([s.w, s.peak, s.b1, s.b2, s.notch, s.teeth, s.toothD, s.spotScale, ...L(s.tip), s.tipMix, ...L(s.throat), s.throatSize, ...L(s.blotch), s.blotchSize, ...L(s.vein), s.veinStr,
      s.veinN, s.crinkle, s.rIn, s.nPet, ...L(s.spot), s.spotAmt, ...L(s.edge), s.edgeW, s.trans, s.sheen, s.rough, s.leaf ?? 0, ...L(s.under), s.underMix, s.serr, s.slant, s.lobes, s.lobeDepth], s.id * PT_W * 4);
  }
  return a;
}
/** the outline the shader cuts (same formula): half width in petal lengths at v */
export function outlineAt(s, v) { const t = clamp(v, 0.0005, 1), a = Math.log(0.5) / Math.log(Math.max(s.peak, 0.05)), sn = Math.sin(Math.pow(t, a) * Math.PI), bb = lerp(s.b1, s.b2, smooth(s.peak - 0.08, s.peak + 0.08, t)); return s.w * Math.pow(Math.max(sn, 0), bb) * (1 + (s.serr ?? 0) * 0.5); }

// ------------------------------------------------------------------------------------------------ the builder: the card layout plus aAxis (bloom axis, kind + delay)
export class PetalBuilder extends MeshBuilder {
  constructor() { super(true); this.ax = []; }
  /** p, n, x, v, code, phase, sway, flutter, ao, theta (the opening angle), hinge, hk, colour, flex, axis, kind + delay */
  pv(p, n, x, v, code, o, ao, theta, axis, col, flex) {
    this.ax.push(axis[0], axis[1], axis[2], o.kind + Math.min(o.delay ?? 0, 0.99));
    return this.v(p[0], p[1], p[2], n[0], n[1], n[2], x, v, code, o.phase ?? 0, o.sway ?? 0, o.flutter ?? 0, ao, theta, o.hinge[0], o.hinge[1], o.hinge[2], o.hk ?? 0.5, col[0], col[1], col[2], flex);
  }
  finish() { const f = super.finish(); f.aAxis = new Float32Array(this.ax); return f; }
}
const code = (pid, part) => pid + 128 * part;
/** the per-piece vertex options (one object per piece, not per vertex) */
const vopts = (o, hinge) => ({ kind: o.kind ?? 0, delay: o.delay ?? 0, phase: o.phase ?? 0, sway: o.sway ?? 0, flutter: o.flutter ?? 0, hk: o.hk ?? 0.5, hinge });
const vnoise = (seed) => { const r = mulberry(seed), g = Array.from({ length: 64 }, () => r() * 2 - 1); const at = (i, j) => g[((i & 7) * 8 + (j & 7)) & 63];
  return (x, y) => { const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy); return lerp(lerp(at(i, j), at(i + 1, j), sx), lerp(at(i, j + 1), at(i + 1, j + 1), sx), sy); }; };
const gridTris = (pb, base, nu, nv) => { for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) { const a = base + j * nu + i, b = a + 1, c = a + nu, d = c + 1; pb.tri(a, c, b); pb.tri(b, c, d); } };
const gridNormals = (P, nu, nv, front) => {
  const N = [];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const du = sub(P[j * nu + Math.min(i + 1, nu - 1)], P[j * nu + Math.max(i - 1, 0)]), dv = sub(P[Math.min(j + 1, nv - 1) * nu + i], P[Math.max(j - 1, 0) * nu + i]);
    let n = cross(dv, du); const l = Math.hypot(n[0], n[1], n[2]); n = l > 1e-12 ? mul(n, 1 / l) : front(j); if (dot(n, front(j)) < -0.2 && l < 1e-9) n = front(j); N.push(n);
  }
  return N;
};

/**
 * One petal (or sepal, bract, tepal) as a curved sheet. o:
 *   C base point, U the flower's axis, R the petal's radial direction (perpendicular to U), L length (m), id (petal row), open (radians from U: 0 closed upright, pi/2 flat, more = reflexed)
 *   curl (radians added along the length; + bends the tip outward / back, - inward), curlP (exponent), cup (0..1 the cross-section's arc), cupTip (cup kept at the tip, 0..1), roll (margins rolled back near the tip, rose)
 *   ruffle (amplitude / L), ruffleN (waves), crinkle (amplitude / L), twist (radians over the length), lift (base offset along U, m), r0 (base offset outward, m), droop (gravity, radians at the tip), wide (geometry width scale)
 *   wrapR (m: the cross-section is an arc of this radius round the flower's axis instead of a cup about the spine; wrapGrow widens it toward the tip)
 *   theta (the angle it opens through, radians; 0 = no opening), kind, delay, col, phase, hk, sway, flutter, ao0, ao1, nu, nv, seed
 */
export function addPetal(pb, o) {
  // a strongly cupped petal needs columns, or its arc shows as facets
  const s = PETALS[o.id], nu = o.nuLock ? Math.max(o.nu ?? 5, 2, o.wrapR ? 5 : 0) : Math.max(o.nu ?? 5, Math.round(3 + (o.cup ?? 0) * 4), o.wrapR ? 7 : 0), nv = o.nv ?? 7, L = o.L, U = o.U, R = o.R, T = norm(cross(U, R)), rs = vnoise((o.seed ?? 1) * 7919 + 13), ph = (o.seed ?? 1) * 1.7;
  const cupA = (o.cup ?? 0) * 1.25, curl = o.curl ?? 0, cp = o.curlP ?? 1.6, roll = o.roll ?? 0, ruf = o.ruffle ?? 0, rufN = o.ruffleN ?? 5, crk = o.crinkle ?? 0, tw = o.twist ?? 0, dr = o.droop ?? 0, crease = o.crease ?? 0, tc = o.tipCurl ?? 0;
  // tipCurl bends only the last part of the petal (its tip rolls back); crease folds the two halves up from the midrib (a V down the middle)
  const tipA = (v) => tc * Math.pow(smooth(0.55, 1, v), 2);
  const S0 = add(add(o.C, mul(U, o.lift ?? 0)), mul(R, o.r0 ?? 0)), P = [], X = [], Vv = [], spine = [S0], frames = [];
  // the spine: a curve in the plane of U and R that starts at `open` and bends by `curl` (and gravity)
  const VT = 1.035;   // the grid runs a little past the tip
  for (let j = 0; j < nv; j++) { const v = j / (nv - 1) * VT, phi = (o.open ?? 1) + curl * Math.pow(v, cp) + dr * v * v + tipA(v), t = norm(add(mul(U, Math.cos(phi)), mul(R, Math.sin(phi)))); frames.push(t); if (j > 0) { const vm = (j - 0.5) / (nv - 1) * VT, pm = (o.open ?? 1) + curl * Math.pow(vm, cp) + dr * vm * vm + tipA(vm); spine.push(add(spine[j - 1], mul(norm(add(mul(U, Math.cos(pm)), mul(R, Math.sin(pm)))), L * VT / (nv - 1)))); } }
  const wide = o.wide ?? 1;
  for (let j = 0; j < nv; j++) {
    const v = j / (nv - 1) * VT, t = frames[j], n0 = norm(cross(t, T)), a = tw * v, Tj = add(mul(T, Math.cos(a)), mul(n0, Math.sin(a))), nj = add(mul(n0, Math.cos(a)), mul(T, -Math.sin(a)));
    const dv = VT / (nv - 1); let env = 0; for (let k = -2; k <= 2; k++) env = Math.max(env, outlineAt(s, clamp(v + k * dv * 0.5, 0, 1)));
    const hw = o.thin ? Math.max(env * wide, 0.0006) : Math.max(env * 1.16 * wide + 0.01, 0.02) /* thin: a hair-fine blade keeps its own width; the floor of 2 % of the length drew every thread 17 mm wide */, cA = cupA * lerp(1, o.cupTip ?? 0.7, Math.min(v, 1));
    for (let i = 0; i < nu; i++) {
      const u = -1 + 2 * i / (nu - 1), xw = u * hw * L, au = Math.abs(u);
      let ot = xw, on = 0;
      if (o.wrapR) { const Rc = o.wrapR * (1 + (o.wrapGrow ?? 0) * Math.min(v, 1)), b = xw / Rc; ot = Rc * Math.sin(b); on = Rc * (1 - Math.cos(b)); }   // wrapped round the flower's axis (a rose's heart), not cupped about its own spine
      else if (cA > 1e-3) { const Rc = hw * L / cA, b = u * cA; ot = Rc * Math.sin(b); on = Rc * (1 - Math.cos(b)); }
      on -= roll * L * 0.22 * smooth(0.3, 1, v) * Math.pow(au, 2.2); ot *= 1 - roll * 0.12 * smooth(0.3, 1, v) * au;
      on += crease * hw * L * au * smooth(0.03, 0.28, v) * (1 - 0.6 * smooth(0.75, 1, v));
      on += ruf * L * Math.sin(rufN * Math.PI * (v * 1.3 + au * 0.55) + ph) * Math.pow(au, 1.4) * smooth(0.15, 0.7, v);
      on += crk * L * rs(u * 2.2 + 3.1, v * 4.5 + ph) * (0.35 + 0.65 * v);
      P.push(add(add(spine[j], mul(Tj, ot)), mul(nj, on))); X.push(u * hw); Vv.push(v);
    }
  }
  const N = gridNormals(P, nu, nv, (j) => norm(cross(frames[j], T))), base = pb.nv, cd = code(o.id, PART.sheet), col = o.col, theta = o.theta ?? 0, axis = T, vo = vopts(o, o.C);
  for (let k = 0; k < P.length; k++) { const v = Vv[k], ao = lerp(o.ao0 ?? 0.7, o.ao1 ?? 1, Math.pow(v, 0.7)); pb.pv(P[k], N[k], X[k], v, cd, vo, ao, theta, axis, col, clamp(0.25 + 0.75 * v, 0, 1) * (o.flex ?? 1)); }
  gridTris(pb, base, nu, nv);
  return { tip: spine[nv - 1], T };
}

/** a small whole flower on one card (part 2): P centre, N facing, A across (perpendicular to N), r radius (m), id; cup bends it into a shallow bowl. */
export function addFloret(pb, o) {
  const n = o.grid ?? 3, N0 = norm(o.N), A = norm(o.A ?? perp(N0)), Bv = norm(cross(N0, A)), base = pb.nv, cd = code(o.id, PART.floret), P = [], NN = [], UV = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = -1 + 2 * i / (n - 1), y = -1 + 2 * j / (n - 1), z = (o.cup ?? 0.25) * (x * x + y * y) * 0.5 * o.r;
    P.push(add(add(add(o.P, mul(A, x * o.r)), mul(Bv, y * o.r)), mul(N0, z))); NN.push(norm(add(N0, add(mul(A, -x * (o.cup ?? 0.25)), mul(Bv, -y * (o.cup ?? 0.25)))))); UV.push([x, y]);
  }
  const vo = vopts(o, o.hinge ?? o.P); for (let k = 0; k < P.length; k++) pb.pv(P[k], NN[k], UV[k][0], UV[k][1], cd, vo, o.ao ?? 1, o.theta ?? 0, o.axis ?? A, o.col, o.flex ?? 0.8);
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = base + j * n + i, b = a + 1, c = a + n, d = c + 1; pb.tri(a, b, c); pb.tri(b, d, c); }
}

/** a phyllotaxis disc (part 1): C centre, U facing, r radius, dome height (m), rings / segments of the mesh */
export function addDisc(pb, o) {
  const U = norm(o.U), A = perp(U), Bv = cross(U, A), nr = o.rings ?? 5, ns = o.segs ?? 14, base = pb.nv, cd = code(o.id, PART.disc), dome = o.dome ?? 0;
  const at = (k, s) => { const rr = k / nr, a = (s / ns) * TAU, h = dome * (1 - rr * rr); return { p: add(add(add(o.C, mul(A, Math.cos(a) * rr * o.r)), mul(Bv, Math.sin(a) * rr * o.r)), mul(U, h)), n: norm(add(mul(U, 1), add(mul(A, Math.cos(a) * rr * 2 * dome / o.r), mul(Bv, Math.sin(a) * rr * 2 * dome / o.r)))), uv: [Math.cos(a) * rr, Math.sin(a) * rr] }; };
  const vo = vopts(o, o.C), c0 = at(0, 0); pb.pv(c0.p, U, 0, 0, cd, vo, o.ao ?? 1, 0, A, o.col, 0.4);
  for (let k = 1; k <= nr; k++) for (let s = 0; s < ns; s++) { const q = at(k, s); pb.pv(q.p, q.n, q.uv[0], q.uv[1], cd, vo, o.ao ?? 1, 0, A, o.col, 0.4); }
  for (let s = 0; s < ns; s++) pb.tri(base, base + 1 + s, base + 1 + (s + 1) % ns);
  for (let k = 1; k < nr; k++) for (let s = 0; s < ns; s++) { const a = base + 1 + (k - 1) * ns + s, b = base + 1 + (k - 1) * ns + (s + 1) % ns, c = a + ns, d = b + ns; pb.tri(a, c, b); pb.tri(b, c, d); }
}

/** a rod along points [x, y, z, r] (part 3): stems, filaments, pedicels, rachis. o.sway(y) gives the sway weight per point; o.flexAt(t) the flexibility. */
export function addRod(pb, pts, o) {
  const n = pts.length; if (n < 2) return; const sides = o.sides ?? 4, base = pb.nv, cd = code(o.id, PART.solid), vo = vopts(o, o.hinge ?? pts[0]);
  let N = perp(norm(sub(pts[1], pts[0])));
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(i - 1, 0)], b = pts[Math.min(i + 1, n - 1)], t = norm(sub(b, a)); N = norm(sub(N, mul(t, dot(N, t)))); const B = cross(t, N), z = i / (n - 1), col = o.colAt ? o.colAt(z) : o.col;
    vo.sway = o.swayAt ? o.swayAt(pts[i][1], z) : o.sway ?? 0;
    for (let s = 0; s < sides; s++) { const ang = (s / sides) * TAU, d = add(mul(N, Math.cos(ang)), mul(B, Math.sin(ang))), p = add(pts[i], mul(d, pts[i][3]));
      pb.pv(p, d, -1 + 2 * s / sides, z, cd, vo, o.ao ?? 1, o.theta ?? 0, o.axis ?? [0, 1, 0], col, o.flexAt ? o.flexAt(z) : o.flex ?? 0.5); }
  }
  for (let i = 0; i < n - 1; i++) for (let s = 0; s < sides; s++) { const a = base + i * sides + s, b = base + i * sides + (s + 1) % sides, c = a + sides, d = b + sides; pb.tri(a, b, c); pb.tri(b, d, c); }
  if (o.cap !== false) { const last = pts[n - 1], t = norm(sub(last, pts[n - 2])), ap = add(last, mul(t, last[3] * 1.2)), col = o.colAt ? o.colAt(1) : o.col, k = (vo.sway = o.swayAt ? o.swayAt(ap[1], 1) : o.sway ?? 0, pb.pv(ap, t, 0, 1, cd, vo, o.ao ?? 1, o.theta ?? 0, o.axis ?? [0, 1, 0], col, o.flexAt ? o.flexAt(1) : o.flex ?? 0.5));
    const rb = base + (n - 1) * sides; for (let s = 0; s < sides; s++) pb.tri(rb + s, rb + (s + 1) % sides, k); }
}
/** a small ball (anthers, buds, berries, the boss of a buttercup): part 3; stretch elongates it along U */
export function addBall(pb, P, r, o) {
  const base = pb.nv, cd = code(o.id, PART.solid), sides = o.sides ?? 5, rings = o.rings ?? 3, sy = o.stretch ?? 1, U = norm(o.U ?? [0, 1, 0]), A = perp(U), Bv = cross(U, A), vo = vopts(o, o.hinge ?? P), ax = o.axis ?? A, fl = o.flex ?? 0.6;
  pb.pv(add(P, mul(U, -r * sy)), mul(U, -1), 0, 0, cd, vo, o.ao ?? 1, o.theta ?? 0, ax, o.col, fl);
  for (let k = 1; k < rings; k++) { const th = Math.PI * k / rings, cy = -Math.cos(th), sr = Math.sin(th);
    for (let s = 0; s < sides; s++) { const a = (s / sides) * TAU, rad = add(mul(A, Math.cos(a) * sr), mul(Bv, Math.sin(a) * sr)); pb.pv(add(add(P, mul(rad, r)), mul(U, cy * r * sy)), norm(add(rad, mul(U, cy))), -1 + 2 * s / sides, k / rings, cd, vo, o.ao ?? 1, o.theta ?? 0, ax, o.col, fl); } }
  pb.pv(add(P, mul(U, r * sy)), U, 0, 1, cd, vo, o.ao ?? 1, o.theta ?? 0, ax, o.col, fl);
  const top = pb.nv - 1;
  for (let s = 0; s < sides; s++) pb.tri(base, base + 1 + s, base + 1 + (s + 1) % sides);
  for (let k = 1; k < rings - 1; k++) for (let s = 0; s < sides; s++) { const a = base + 1 + (k - 1) * sides + s, b = base + 1 + (k - 1) * sides + (s + 1) % sides, c = a + sides, d = b + sides; pb.tri(a, c, b); pb.tri(b, c, d); }
  for (let s = 0; s < sides; s++) pb.tri(top, base + 1 + (rings - 2) * sides + (s + 1) % sides, base + 1 + (rings - 2) * sides + s);
}
/** a lathe (pods, receptacles, vases): profile [[r, h]] around U from C (part 3) */
export function addLathe(pb, profile, o) {
  const U = norm(o.U ?? [0, 1, 0]), A = perp(U), Bv = cross(U, A), segs = o.segs ?? 10, base = pb.nv, cd = code(o.id, PART.solid), vo = vopts(o, o.hinge ?? o.C);
  for (let i = 0; i < profile.length; i++) {
    const [r, h] = profile[i], nx = profile[Math.min(i + 1, profile.length - 1)], pv = profile[Math.max(i - 1, 0)], dr = nx[0] - pv[0], dh = nx[1] - pv[1], ln = Math.hypot(dr, dh) || 1, nr = dh / ln, nh = -dr / ln, col = o.colAt ? o.colAt(i / (profile.length - 1)) : o.col;
    vo.sway = o.swayAt ? o.swayAt(o.C[1] + h * U[1]) : o.sway ?? 0;
    for (let s = 0; s < segs; s++) { const a = (s / segs) * TAU, d = add(mul(A, Math.cos(a)), mul(Bv, Math.sin(a))); pb.pv(add(add(o.C, mul(d, r)), mul(U, h)), norm(add(mul(d, nr), mul(U, nh))), -1 + 2 * s / segs, i / (profile.length - 1), cd, vo, o.ao ?? 1, 0, A, col, o.flex ?? 0.3); }
  }
  for (let i = 0; i < profile.length - 1; i++) for (let s = 0; s < segs; s++) { const a = base + i * segs + s, b = base + i * segs + (s + 1) % segs, c = a + segs, d = b + segs; pb.tri(a, b, c); pb.tri(b, d, c); }
}

/** a curved leaf blade in the CARD material (MeshBuilder with hinge): B base, d direction, L length, hw half width (m), arch (radians the blade bends down along its length), fold (V fold along the midrib), twist; code (card code), col */
export function addBlade(mb, o) {
  const nu = o.nu ?? 3, nv = o.nv ?? 5, d0 = norm(o.d), side = norm(o.side ?? cross(d0, [0, 1, 0]).map((v) => v + 1e-6)), up0 = norm(cross(side, d0)), base = mb.nv, P = [], fr = [], arch = o.arch ?? 0.5, fold = o.fold ?? 0.25, tw = o.twist ?? 0, off = o.v0 ?? 0;
  let p = add(o.B, mul(d0, -off * o.L)), dir = d0;
  const spine = [p];
  for (let j = 1; j < nv; j++) { const v = (j - 0.5) / (nv - 1); dir = norm(rot(d0, side, -arch * Math.pow(v, 1.3))); p = add(p, mul(dir, o.L / (nv - 1))); spine.push(p); }
  for (let j = 0; j < nv; j++) { const v = j / (nv - 1), t = norm(rot(d0, side, -arch * Math.pow(Math.max(v, 0.01), 1.3))), n0 = norm(cross(side, t)), a = tw * v, s2 = add(mul(side, Math.cos(a)), mul(n0, Math.sin(a))), n2 = add(mul(n0, Math.cos(a)), mul(side, -Math.sin(a))); fr.push(n2);
    for (let i = 0; i < nu; i++) { const u = -1 + 2 * i / (nu - 1), w = o.hw * (o.taper ? lerp(1, o.taper, v) : 1); P.push(add(add(spine[j], mul(s2, u * w * Math.cos(fold))), mul(n2, Math.abs(u) * w * Math.sin(fold)))); } }
  const N = gridNormals(P, nu, nv, (j) => fr[j]);
  for (let k = 0; k < P.length; k++) { const j = Math.floor(k / nu), i = k % nu, v = j / (nv - 1), u = -1 + 2 * i / (nu - 1), n = norm(add(N[k], mul(fr[j], o.soft ?? 0.35)));
    mb.v(P[k][0], P[k][1], P[k][2], n[0], n[1], n[2], u, v, o.code, o.phase ?? 0, o.swayAt ? o.swayAt(P[k][1]) : o.sway ?? 0, (o.flutter ?? 0.004) * v, o.ao ?? 1, -1, o.B[0], o.B[1], o.B[2], o.hk ?? 0.5, o.col[0], o.col[1], o.col[2], (o.flex ?? 1) * clamp(0.3 + 0.7 * v, 0, 1)); }
  for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) { const a = base + j * nu + i, b = a + 1, c = a + nu, d = c + 1; mb.tri(a, c, b); mb.tri(b, c, d); }
}
export { code as petalCode };
