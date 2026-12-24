// Street trees, parks and lamps for the city, as instances of recipe geometry (WebGPU, three.js TSL). The chunk generator only writes WHERE things stand (inst.trees, inst.lamps, inst.grass in each chunk);
// this module owns WHAT they look like and draws every one of them in a handful of draw calls:
//   trees   an L-system (sdk/src/recipes/lsystem.js: the same branch-graph generator as the tree recipe) per SPECIES (plane tree, olive, cypress; a palm is a bent trunk and a ring of fronds) -> tubes along the
//           branches and puffs of leaves at the tips, 3 variants of each species built at load. Wind bends the crown (more with height, fluttering leaves) in the vertex shader.
//             near  (< `near` m)   the live geometry, instanced, casts its own sun shadow and AO
//             mid   (< `mid` m)    impostor cards: each species is rendered once, at load, from 8 directions into an atlas; a card turns toward the camera and shows the nearest view. A low crown proxy casts the shadow.
//             far                  nothing is drawn beyond the last LOD-0 chunk (the streamer holds no props there)
//   parks   tufts of grass (three crossed blades with wind) on a grid inside the park polygons, near the camera only; hedges are boxes in the chunk mesh (furniture.js)
//   lamps   a pole and a curved arm swept along a polyline, a lamp head; one instanced mesh for the whole city
// Every instance is a pure function of the chunk data, so a seam never moves a tree.
import { generate } from '../recipes/lsystem.js';
import { mulberry } from '../recipes/util.js';
import { LAYER_SHADOW, LAYER_AO } from './layers.js';

// ---------------------------------------------------------------- species
// h: height in metres (variants vary +-15 %), spread: crown width factor, trunk: trunk radius as a share of the height, rules: an L-system (see lsystem.js), puffs: leaf clumps per tip branch, puffR: their radius in metres
export const SPECIES = {
  plane:   { id: 0, weight: 0.5,  h: 13, spread: 1.25, trunk: 0.022, lsys: { axiom: 'T', iterations: 4, angle: 34, roll: 72, decay: 0.7, jitter: 0.28, bend: 0.1, rules: { T: ['FwFwFwFC'], C: ['[&B]/[&B]/[&B]/[&B]/[&B]'], B: ['FwF[^-B][&+B]', 'FwF[&-B][^+B]'] } }, puffs: 11, puffR: 1.15, leaf: [0.03, 0.13, 0.02], leaf2: [0.09, 0.24, 0.03], bark: [0.1, 0.08, 0.06], base: 0.28 },
  olive:   { id: 1, weight: 0.2,  h: 6.5, spread: 1.6, trunk: 0.05, lsys: { axiom: 'T', iterations: 4, angle: 52, roll: 137, decay: 0.72, jitter: 0.42, bend: 0.2, rules: { T: ['FwFC'], C: ['[&B]/[&B]/[&B]/[&B]/[&B]/[&B]'], B: ['FwF[^-B][&+B]', 'FwF[&-B][^+B]'] } }, puffs: 8, puffR: 0.7, leaf: [0.07, 0.13, 0.05], leaf2: [0.15, 0.24, 0.09], bark: [0.1, 0.085, 0.07], base: 0.3 },
  cypress: { id: 2, weight: 0.15, h: 12, spread: 0.5, trunk: 0.02, lsys: { axiom: 'T', iterations: 3, angle: 13, roll: 137, decay: 0.55, jitter: 0.2, bend: 0.03, rules: { T: ['FwF[&B]/FwF[&B]/FwF[&B]/FwF[&B]/FwF[&B]/FwF[&B]/FwF[&B]/FwF'], B: ['FwF[&C]/[&C]', 'FwF'], C: ['FwF'] } }, puffs: 5, puffR: 0.8, leaf: [0.015, 0.06, 0.025], leaf2: [0.04, 0.1, 0.045], bark: [0.1, 0.08, 0.06], base: 0.04, columnar: true },
  palm:    { id: 3, weight: 0.15, h: 9, spread: 1, trunk: 0.02, palm: true, leaf: [0.03, 0.14, 0.025], leaf2: [0.09, 0.26, 0.04], bark: [0.2, 0.15, 0.1], base: 0.1 },
};
const SP_LIST = Object.values(SPECIES), WSUM = SP_LIST.reduce((a, s) => a + s.weight, 0);
/** Species and variant of a tree from the 8-bit seed the generator wrote: [species index, variant 0..2]. A pure function of the seed, so every chunk and every machine agrees. */
export function speciesOf(seed) { let t = ((seed * 0.6180339887) % 1) * WSUM, i = 0; while (i < SP_LIST.length - 1 && t >= SP_LIST[i].weight) { t -= SP_LIST[i].weight; i++; } return [i, (seed >> 3) % 3]; }

// ---------------------------------------------------------------- geometry builders (plain arrays, no three.js)
class G {
  constructor() { this.p = []; this.n = []; this.a = []; this.i = []; this.nv = 0; }
  v(x, y, z, nx, ny, nz, part, hf, lf, rnd) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.a.push(part, hf, lf, rnd); return this.nv++; }
  tri(a, b, c) { this.i.push(a, b, c); }
  get tris() { return this.i.length / 3; }
}
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** A tapering tube along a polyline (parallel-transported frames); radii per point. */
function tube(g, pts, radii, sides, part, H, lf, rnd) {
  let t0 = norm([pts[1][0] - pts[0][0], pts[1][1] - pts[0][1], pts[1][2] - pts[0][2]]), up = Math.abs(t0[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], nA = norm(cross(t0, up)), base = g.nv;
  for (let k = 0; k < pts.length; k++) {
    const a = pts[Math.max(k - 1, 0)], b = pts[Math.min(k + 1, pts.length - 1)], t = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); nA = norm(cross(cross(t, nA), t)); const nB = cross(t, nA);
    for (let s = 0; s <= sides; s++) { const an = (s / sides) * Math.PI * 2, c = Math.cos(an), sn = Math.sin(an), nx = nA[0] * c + nB[0] * sn, ny = nA[1] * c + nB[1] * sn, nz = nA[2] * c + nB[2] * sn; g.v(pts[k][0] + nx * radii[k], pts[k][1] + ny * radii[k], pts[k][2] + nz * radii[k], nx, ny, nz, part, pts[k][1] / H, lf, rnd); }
  }
  for (let k = 0; k < pts.length - 1; k++) for (let s = 0; s < sides; s++) { const a = base + k * (sides + 1) + s, b = a + 1, c = a + sides + 1, d = c + 1; g.tri(a, c, b); g.tri(b, c, d); }
}
const ICO = (() => { const t = (1 + Math.sqrt(5)) / 2, v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(norm);
  return { v, f: [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]] }; })();
/** A clump of leaves: an icosahedron with jittered corners (20 flat-ish triangles), its normals tilted toward the outside of the whole crown so the crown reads as one soft volume. */
function puff(g, c, r, crownC, rng, H, lf, rnd, flat = 1) {
  const idx = ICO.v.map((u) => { const j = 0.78 + rng() * 0.44, p = [c[0] + u[0] * r * j, c[1] + u[1] * r * j * flat, c[2] + u[2] * r * j], o = norm([p[0] - crownC[0], p[1] - crownC[1], p[2] - crownC[2]]), n = norm([u[0] * 0.5 + o[0] * 0.9, u[1] * 0.5 + o[1] * 0.9, u[2] * 0.5 + o[2] * 0.9]); return g.v(p[0], p[1], p[2], n[0], n[1], n[2], 1, p[1] / H, lf, rnd); });
  for (const f of ICO.f) g.tri(idx[f[0]], idx[f[1]], idx[f[2]]);
}
function palm(sp, rng, H) {
  const g = new G(), n = 9, lean = (rng() - 0.5) * 0.18, pts = [], rad = []; for (let k = 0; k <= n; k++) { const u = k / n; pts.push([lean * u * u * H * 0.6, u * H, Math.sin(u * 2.4) * 0.07 * H * (rng() - 0.3)]); rad.push(H * sp.trunk * (1.25 - 0.55 * u)); }
  tube(g, pts, rad, 6, 0, H, 0, rng()); const top = pts[n], fr = 12 + Math.floor(rng() * 4);
  for (let f = 0; f < fr; f++) {   // a frond: a curved strip of 7 segments, widest in the middle, drooping with distance
    const a = (f / fr) * Math.PI * 2 + rng() * 0.3, len = H * (0.34 + rng() * 0.1), up = 0.55 - (f % 2) * 0.3, dir = [Math.cos(a), 0, Math.sin(a)], side = [-dir[2], 0, dir[0]], base = g.nv, seg = 7;
    for (let k = 0; k <= seg; k++) { const u = k / seg, w = Math.sin(Math.min(u * 1.15, 1) * Math.PI) * H * 0.045 + 0.02, drop = u * u * len * 0.55, p = [top[0] + dir[0] * len * u, top[1] + up * len * u * (1 - u * 0.6) - drop * 0.25 + 0.2, top[2] + dir[2] * len * u], nn = norm([-0.2 * dir[0], 1, -0.2 * dir[2]]);
      g.v(p[0] + side[0] * w, p[1] - drop * 0.1, p[2] + side[2] * w, nn[0], nn[1], nn[2], 2, p[1] / H, u, rng()); g.v(p[0] - side[0] * w, p[1] - drop * 0.1, p[2] - side[2] * w, nn[0], nn[1], nn[2], 2, p[1] / H, u, rng()); }
    for (let k = 0; k < seg; k++) { const a0 = base + k * 2; g.tri(a0, a0 + 2, a0 + 1); g.tri(a0 + 1, a0 + 2, a0 + 3); } }
  return { g, rad: H * 0.42, H };
}
/** One tree of a species: variant v is a seed. Returns typed arrays and its size. */
export function buildTree(sp, variant, quality = 1) {
  const rng = mulberry(0x7a11 + sp.id * 977 + variant * 131), H = sp.h * (0.88 + rng() * 0.24);
  if (sp.palm) { const { g, rad } = palm(sp, rng, H); return pack(g, H, rad); }
  const br = generate('stringy', { ...sp.lsys, iterations: Math.max(2, sp.lsys.iterations - (quality < 0.6 ? 1 : 0)) }, rng);
  let miny = 1e9, maxy = -1e9, rr = 1e-6; for (const b of br) for (const p of b.pts) { miny = Math.min(miny, p[1]); maxy = Math.max(maxy, p[1]); rr = Math.max(rr, Math.hypot(p[0], p[2])); }
  const sc = H / Math.max(maxy - miny, 1e-6), xz = sc * sp.spread * (sp.columnar ? 1 : Math.min(1, (H * 0.5) / (rr * sc * sp.spread))), maxL = Math.max(...br.map((b) => b.level), 1), g = new G(), P = (p) => [p[0] * xz, (p[1] - miny) * sc, p[2] * xz];
  // crown centre: the mean of the branch tips
  let cx = 0, cy = 0, cz = 0, nt = 0; for (const b of br) if (b.level >= maxL - 1 && b.pts.length > 1) { const q = P(b.pts[b.pts.length - 1]); cx += q[0]; cy += q[1]; cz += q[2]; nt++; } const crownC = [cx / Math.max(nt, 1), cy / Math.max(nt, 1) - H * 0.05, cz / Math.max(nt, 1)];
  const tr = H * sp.trunk;
  for (const b of br) {
    if (b.pts.length < 2) continue; const lf = b.level / maxL, pts = b.pts.map(P);
    if (b.level <= Math.min(2, maxL - 1)) { const r0 = tr * Math.pow(0.58, b.level), radii = pts.map((_, k) => Math.max(0.025, r0 * (1 - 0.72 * k / (pts.length - 1)) * (b.level === 0 ? (1 + 0.5 * (1 - k / (pts.length - 1)) * sp.base * 4) : 1))); tube(g, pts, radii, b.level === 0 ? 7 : 5, 0, H, lf, rng()); }
    if (b.level >= maxL - 1) { const n = sp.puffs; for (let k = 0; k < n; k++) { const u = n === 1 ? 1 : 0.35 + 0.65 * (k / (n - 1)), f = u * (pts.length - 1), i0 = Math.min(Math.floor(f), pts.length - 2), t = f - i0, q = [pts[i0][0] + (pts[i0 + 1][0] - pts[i0][0]) * t, pts[i0][1] + (pts[i0 + 1][1] - pts[i0][1]) * t, pts[i0][2] + (pts[i0 + 1][2] - pts[i0][2]) * t];
      q[0] += (rng() - 0.5) * sp.puffR * 0.5; q[1] += (rng() - 0.5) * sp.puffR * 0.4; q[2] += (rng() - 0.5) * sp.puffR * 0.5; puff(g, q, sp.puffR * (0.7 + rng() * 0.6) * (sp.columnar ? 0.8 : 1), crownC, rng, H, lf, rng(), sp.columnar ? 1.6 : 0.85); } }
  }
  let rad = 0; for (let k = 0; k < g.p.length; k += 3) rad = Math.max(rad, Math.hypot(g.p[k], g.p[k + 2]));
  return pack(g, H, rad);
}
const pack = (g, H, rad) => ({ pos: new Float32Array(g.p), nrm: new Float32Array(g.n), aux: new Float32Array(g.a), idx: g.nv > 65535 ? new Uint32Array(g.i) : new Uint16Array(g.i), nv: g.nv, tris: g.tris, H, rad });
/** A lamp: a tapered pole and an arm that curves over the road (a swept polyline), then the head. Parts: 0 metal, 1 head (emissive at night). Built once; yaw points the arm at the road. */
export function buildLamp() {
  const g = new G(), pole = [[0, 0, 0], [0, 2, 0], [0, 4.5, 0], [0, 6.6, 0], [0.05, 7.0, 0], [0.35, 7.28, 0], [0.9, 7.38, 0], [1.4, 7.34, 0]], rad = [0.11, 0.095, 0.08, 0.065, 0.06, 0.05, 0.045, 0.04];
  tube(g, pole, rad, 8, 0, 8, 0, 0); const hx = [1.15, 1.95], hy = [7.38, 7.2], hz = 0.17; const b = g.nv;   // the head: a flat box under the end of the arm
  const c = [[hx[0], hy[0], -hz], [hx[1], hy[0], -hz], [hx[1], hy[0], hz], [hx[0], hy[0], hz], [hx[0], hy[1], -hz], [hx[1], hy[1], -hz], [hx[1], hy[1], hz], [hx[0], hy[1], hz]];
  const faces = [[0, 1, 2, 3, [0, 1, 0]], [7, 6, 5, 4, [0, -1, 0]], [4, 5, 1, 0, [0, 0, -1]], [5, 6, 2, 1, [1, 0, 0]], [6, 7, 3, 2, [0, 0, 1]], [7, 4, 0, 3, [-1, 0, 0]]];
  for (const [a, bb, cc, d, n] of faces) { const i0 = g.nv; for (const k of [a, bb, cc, d]) g.v(c[k][0], c[k][1], c[k][2], n[0], n[1], n[2], k >= 4 && n[1] < 0 ? 1 : (n[1] < 0 ? 1 : 0.5), 0, 0, 0); g.tri(i0, i0 + 1, i0 + 2); g.tri(i0, i0 + 2, i0 + 3); }
  void b; return pack(g, 8, 2);
}
/** A tuft of grass: three crossed blades, each a tall triangle. */
export function buildTuft() {
  const g = new G(); for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI + 0.3, c = Math.cos(a), s = Math.sin(a), h = 0.38 + (k % 2) * 0.16, w = 0.13, i0 = g.nv, n = norm([-s * 0.4, 0.8, c * 0.4]); g.v(-c * w, 0, -s * w, n[0], n[1], n[2], 3, 0, 0, k / 4); g.v(c * w, 0, s * w, n[0], n[1], n[2], 3, 0, 0, k / 4); g.v(c * 0.02 + s * 0.05, h, s * 0.02 - c * 0.05, n[0], n[1], n[2], 3, 1, 1, k / 4); g.tri(i0, i0 + 1, i0 + 2); }
  return pack(g, 0.45, 0.12);
}

// ---------------------------------------------------------------- street furniture builders (parts: 10 dark metal, 11 white-grey body, 12 bin body, 13 bin lid, 14 signal head, 15 red 16 amber 17 green lamp, 18 blue sign, 19 band, 20 grille, 21 wire)
function bx(g, a, b, part, rnd = 0) {
  const [x0, y0, z0] = a, [x1, y1, z1] = b, F = [[[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]], [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]],
    [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]]], uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
  for (const f of F) { const i0 = g.nv; for (let k = 0; k < 4; k++) g.v(f[k][0], f[k][1], f[k][2], f[4][0], f[4][1], f[4][2], part, uv[k][0], uv[k][1], rnd); g.tri(i0, i0 + 1, i0 + 2); g.tri(i0, i0 + 2, i0 + 3); }
}
export function buildSignal() { const g = new G(); tube(g, [[0, 0, 0], [0, 1.6, 0], [0, 3.4, 0]], [0.08, 0.07, 0.065], 6, 10, 4, 0, 0); bx(g, [0, 2.55, -0.17], [0.3, 3.55, 0.17], 14);
  for (const [y, p] of [[3.3, 15], [3.03, 16], [2.76, 17]]) bx(g, [0.3, y - 0.11, -0.11], [0.34, y + 0.11, 0.11], p); bx(g, [0.28, 3.55, -0.2], [0.42, 3.58, 0.2], 14); return pack(g, 4, 0.5); }
export function buildBollard() { const g = new G(); tube(g, [[0, 0, 0], [0, 0.88, 0], [0, 0.93, 0]], [0.1, 0.1, 0.085], 8, 10, 1, 0, 0); tube(g, [[0, 0.7, 0], [0, 0.8, 0]], [0.104, 0.104], 8, 19, 1, 0, 0); return pack(g, 1, 0.1); }
export function buildBin() { const g = new G(); bx(g, [-0.28, 0.0, -0.31], [0.28, 0.95, 0.31], 12); bx(g, [-0.31, 0.95, -0.34], [0.31, 1.03, 0.34], 13); return pack(g, 1.1, 0.4); }
export function buildPole() { const g = new G(); tube(g, [[0, 0, 0], [0, 3, 0], [0, 6.2, 0], [0, 7.2, 0]], [0.13, 0.11, 0.09, 0.08], 8, 10, 8, 0, 0); tube(g, [[0, 6.35, 0], [1.4, 6.55, 0], [2.9, 6.78, 0], [4.4, 6.9, 0]], [0.045, 0.04, 0.035, 0.03], 5, 10, 8, 0, 0); return pack(g, 8, 4.4); }
export function buildWire() { const g = new G(), pts = [], rad = []; for (let k = 0; k <= 8; k++) { const u = k / 8; pts.push([u, -0.32 * 4 * u * (1 - u), 0]); rad.push(0.014); } tube(g, pts, rad, 3, 21, 1, 0, 0); return pack(g, 1, 1); }
export function buildGantryPost() { const g = new G(); tube(g, [[0, 0, 0], [0, 3.2, 0], [0, 6.6, 0]], [0.2, 0.17, 0.15], 6, 10, 7, 0, 0); return pack(g, 7, 0.3); }
export function buildGantryBeam() { const g = new G(); bx(g, [-0.18, 6.0, -0.5], [0.18, 6.6, 0.5], 10); return pack(g, 7, 1); }
export function buildGantryPanel() { const g = new G(); bx(g, [-0.05, 3.9, -1.5], [0.05, 5.8, 1.5], 18); return pack(g, 6, 3); }
export function buildBag() { const g = new G(), rng = mulberry(77); puff(g, [0, 0.2, 0], 0.26, [0, 0.1, 0], rng, 1, 0, 0.5, 0.8); return pack(g, 0.5, 0.3); }
export function buildPendant() { const g = new G(); tube(g, [[0, 0, 0], [0, -0.5, 0], [0, -0.95, 0]], [0.012, 0.012, 0.012], 4, 10, 1, 0, 0); tube(g, [[0, -0.95, 0], [0, -1.1, 0], [0, -1.28, 0]], [0.05, 0.16, 0.24], 8, 14, 1, 0, 0); tube(g, [[0, -1.3, 0], [0, -1.36, 0]], [0.17, 0.0], 8, 23, 1, 0, 0); return pack(g, 1.4, 0.3); }
export function buildAC() { const g = new G(); bx(g, [-0.17, -0.28, -0.43], [0.17, 0.28, 0.43], 11); bx(g, [0.17, -0.22, -0.34], [0.185, 0.22, 0.34], 20); return pack(g, 1, 0.5); }

// ---------------------------------------------------------------- the module the page uses
export class CityFoliage {
  /** kit: the helpers of createCityMaterials (mats.kit): { U, vis, aoAt, litS, fog, lamps, sstep, h12, vn2 }; tier: 'phone' | 'desktop' | 'high' */
  constructor({ THREE, TSL, renderer, scene, streamer, look, kit, tier = 'desktop', config = {} }) {
    Object.assign(this, { THREE, TSL, renderer, scene, streamer, look, kit, tierName: tier });
    const T = { phone: { near: 30, nearMax: 28, mid: 150, midMax: 900, grass: 26, grassMax: 1200, quality: 0.5 }, desktop: { near: 62, nearMax: 120, mid: 330, midMax: 3200, grass: 55, grassMax: 3200, quality: 1 }, high: { near: 80, nearMax: 180, mid: 420, midMax: 4800, grass: 70, grassMax: 4800, quality: 1 } };
    this.cfg = { ...(T[tier] ?? T.desktop), ...config }; this.pools = []; this.frames = 0; this.group = new THREE.Group(); this.group.name = 'city-foliage'; scene.add(this.group); this.stats = { near: 0, mid: 0, tufts: 0, lamps: 0, ms: 0, tris: 0, buildMs: 0 };
    const t0 = performance.now(); this.#build(); this.stats.buildMs = performance.now() - t0; this.key = ''; this.last = { x: 1e9, z: 1e9, changed: -1, t: 0 };
  }
  #geo(m) { const { THREE } = this, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.nrm, 3)); g.setAttribute('aux', new THREE.BufferAttribute(m.aux, 4)); g.setIndex(new THREE.BufferAttribute(m.idx, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, m.H / 2, 0), Math.hypot(m.H, m.rad)); return g; }
  // an instanced pool: one InstancedMesh per 1000 instances. three keeps up to 1000 matrices in a uniform buffer whose declared length is the count at the time the shader is built, so every shard is built with its full
  // count (the matrices are zero: nothing is drawn) during the first frames, and only then does the count follow the instances in use; shards without instances are hidden.
  #pool(geo, mat, cap, name, layers) {
    const { THREE } = this, S = 1000, shards = []; this.pools.push(shards);
    for (let s = 0; s * S < cap; s++) { const n = Math.min(S, cap - s * S), g = s === 0 ? geo : geo.clone(), im = new THREE.InstancedMesh(g, mat, n); im.frustumCulled = false; im.name = name + s; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); const ip = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); ip.setUsage(THREE.DynamicDrawUsage); g.setAttribute('ipar', ip); im.userData.ipar = ip; im.userData.cap = n;
      if (layers) { im.layers.set(layers[0]); for (const l of layers.slice(1)) im.layers.enable(l); } this.group.add(im); shards.push(im); }
    return { shards, cap, set(i, m, a = 0, b = 0, c = 0, d = 0) { const im = shards[(i / S) | 0], k = i % S; im.setMatrixAt(k, m); const p = im.userData.ipar.array; p[k * 4] = a; p[k * 4 + 1] = b; p[k * 4 + 2] = c; p[k * 4 + 3] = d; },
      flush: (n, warm) => { shards.forEach((im, s) => { const c = Math.max(0, Math.min(S, n - s * S)); im.count = warm ? im.userData.cap : Math.max(c, 1); im.visible = warm || c > 0; if (c) { im.instanceMatrix.needsUpdate = true; im.userData.ipar.needsUpdate = true; } }); } };
  }
  #build() {
    const { THREE, TSL, kit } = this, { float, vec2, vec3, vec4, attribute, positionLocal, positionWorld, cameraPosition, normalize, mix, sin, cos, dot, abs, max, min, clamp, select, step, fract, floor, pow, time, Fn, mat3, length, cross } = TSL, Q = this.cfg.quality, sstep = kit.sstep, U = kit.U;
    // ---- the shared look of every plant: bark, leaves, fronds, grass blades; wind in the vertex shader
    const wind = (aux, ipar, amp, phaseK) => { const hf = aux.y, ph = ipar.x.mul(6.283), t = time, gust = sin(t.mul(0.9).add(ph)).mul(0.6).add(sin(t.mul(0.37).add(ph.mul(0.7))).mul(0.4)), k = hf.mul(hf).mul(amp).mul(ipar.y), flutter = sin(t.mul(5.1).add(aux.w.mul(31)).add(ph)).mul(aux.x.equal(1).select(float(0.05), float(0.0))).mul(hf);
      return vec3(gust.mul(k).add(flutter), flutter.mul(0.5), gust.mul(k).mul(0.45).add(flutter)); };
    const mk = (amp, extra = {}) => { const m = new THREE.MeshBasicNodeMaterial({ fog: false, toneMapped: false, side: THREE.DoubleSide, ...extra }); m.positionNode = Fn(() => { const aux = attribute('aux', 'vec4'), ip = attribute('ipar', 'vec4'); return positionLocal.add(wind(aux, ip, amp)); })(); return m; };
    const shade = (isGrass) => Fn(() => {
      const aux = attribute('aux', 'vec4'), ip = attribute('ipar', 'vec4'), P = positionWorld, N0 = normalize(attribute('normal', 'vec3')), N = normalize(N0.add(vec3(0, 0.12, 0))), part = aux.x, hf = aux.y, V = normalize(P.sub(cameraPosition)), px = TSL.max(length(TSL.dFdx(P)), length(TSL.dFdy(P)));
      const sh = kit.vis(P, N), ao = kit.aoAt(P), tint = ip.z, rnd = aux.w;
      const leafA = vec3(attribute('lA', 'vec3')), leafB = vec3(attribute('lB', 'vec3')), barkC = vec3(attribute('bk', 'vec3'));
      const leafCol = mix(leafA, leafB, clamp(tint.mul(0.6).add(rnd.mul(0.4)).add(hf.mul(0.15)), 0, 1)).mul(float(0.82).add(rnd.mul(0.36))), bark = barkC.mul(float(0.8).add(rnd.mul(0.4)));
      const frond = mix(leafA, leafB, aux.z.mul(0.6)).mul(float(0.9).add(rnd.mul(0.2))), grass = mix(vec3(0.02, 0.07, 0.015), vec3(0.1, 0.22, 0.04), aux.y.mul(0.8).add(rnd.mul(0.2)));
      const alb = select(part.lessThan(0.5), bark, select(part.lessThan(1.5), leafCol, select(part.lessThan(2.5), frond, grass)));
      // light: the same sky + sun + shadow + AO the buildings get; leaves are thin, so some sun comes through (a warm glow on the side away from it)
      const lit = kit.litS(N, alb, sh, ao), back = alb.mul(vec3(U.sunCol)).mul(max(dot(N.negate(), U.sunDir), 0).mul(0.22)).mul(sh).mul(part.greaterThan(0.5).select(float(1), float(0)));
      const crownAO = mix(float(0.55), float(1.0), sstep(0.05, 0.85, N0.y.mul(0.5).add(0.5)));
      const shadeCol = lit.mul(isGrass ? float(1) : crownAO).add(back);
      return vec4(kit.fog(shadeCol.add(alb.mul(kit.lampLight(P))), P), 1); void px; void V; void tint; })();
    this.tuftMat = mk(0.12); this.tuftMat.colorNode = shade(true);
    // ---- species meshes (3 variants each) and their near instance pools
    this.sp = SP_LIST.map((sp) => ({ sp, variants: [0, 1, 2].map((v) => { const m = buildTree(sp, v, Q), geo = this.#geo(m); return { m, geo }; }) }));
    this.treeMat = mk(0.5); this.treeMat.colorNode = shade(false);
    const att = (geo, sp) => { const n = geo.getAttribute('position').count; for (const [k, c] of [['lA', sp.leaf], ['lB', sp.leaf2], ['bk', sp.bark]]) geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => c[i % 3]), 3)); };
    for (const e of this.sp) for (const v of e.variants) { att(v.geo, e.sp); v.pool = this.#pool(v.geo, this.treeMat, this.cfg.nearMax, 'tree' + e.sp.id, [0, LAYER_SHADOW, LAYER_AO]); this.stats.tris += v.m.tris; }
    // ---- crown proxies (shadow only) for the mid trees: a flattened icosahedron per tree, plus nothing else
    const proxyG = new G(); puff(proxyG, [0, 0.62, 0], 0.5, [0, 0.5, 0], mulberry(5), 1, 0, 0, 1); const pm = pack(proxyG, 1, 0.5), pgeo = this.#geo(pm); pgeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);
    const prm = new THREE.MeshBasicNodeMaterial({ colorWrite: false }); this.proxy = this.#pool(pgeo, prm, this.cfg.midMax, 'proxy', [LAYER_SHADOW]);   // seen by the shadow cameras only
    // ---- impostors: each species baked from 8 directions into an atlas (one render per species, 8 copies side by side under an orthographic camera)
    this.atlas = this.#bakeImpostors();
    // ---- lamps and grass
    const lm = buildLamp(), lgeo = this.#geo(lm); this.lampMat = new THREE.MeshBasicNodeMaterial({ fog: false, toneMapped: false }); this.lampMat.colorNode = Fn(() => {
      const aux = attribute('aux', 'vec4'), N = normalize(attribute('normal', 'vec3')), P = positionWorld, sh = kit.vis(P, N), ao = kit.aoAt(P), pole = kit.litS(N, vec3(0.07, 0.075, 0.08), sh, ao), on = kit.sstep(0.12, 0.65, U.night), head = mix(kit.litS(N, vec3(0.5, 0.5, 0.5), sh, ao), vec3(1.0, 0.78, 0.5).mul(7.5), on.mul(aux.x.greaterThan(0.7).select(float(1), float(0))));
      return vec4(kit.fog(aux.x.greaterThan(0.7).select(head, pole), P), 1); })();
    this.lampPool = this.#pool(lgeo, this.lampMat, 3000, 'lamps', [0, LAYER_SHADOW, LAYER_AO]); this.stats.tris += lm.tris;
    // ---- street furniture: signals, bollards, bins, trolley poles and wires, gantries, air conditioners: one shared look, instanced
    this.furnMat = new THREE.MeshBasicNodeMaterial({ fog: false, toneMapped: false, side: THREE.DoubleSide });
    this.furnMat.colorNode = Fn(() => {
      const aux = attribute('aux', 'vec4'), ip = attribute('ipar', 'vec4'), N = normalize(attribute('normal', 'vec3')), P = positionWorld, part = aux.x, sh = kit.vis(P, N), ao = kit.aoAt(P), night = kit.sstep(0.12, 0.65, U.night);
      const is = (k) => TSL.abs(part.sub(k)).lessThan(0.5), sd = ip.x, bin = mix(mix(vec3(0.05, 0.25, 0.1), vec3(0.25, 0.26, 0.27), step(0.25, sd)), mix(vec3(0.06, 0.14, 0.45), vec3(0.3, 0.2, 0.1), step(0.75, sd)), step(0.5, sd));
      const uvE = TSL.min(TSL.min(aux.y, float(1).sub(aux.y)), TSL.min(aux.z, float(1).sub(aux.z))), sign = mix(vec3(0.85), vec3(0.01, 0.1, 0.42), step(0.07, uvE));
      const cyc = fract(time.mul(0.045).add(sd.mul(7))), gOn = step(cyc, 0.45), aOn = step(0.45, cyc).mul(step(cyc, 0.5)), rOn = step(0.5, cyc), glow = (c, on, k) => c.mul(on.mul(k).mul(night.mul(5).add(1.4)).add(0.02));
      let alb = vec3(0.07, 0.075, 0.08);
      const bag = mix(mix(vec3(0.02, 0.02, 0.022), vec3(0.55, 0.56, 0.58), step(0.4, sd)), vec3(0.03, 0.08, 0.2), step(0.8, sd)); alb = select(is(22), bag, alb); alb = select(is(11), vec3(0.62, 0.63, 0.62), alb); alb = select(is(12), bin, alb); alb = select(is(13), bin.mul(0.55), alb); alb = select(is(14), vec3(0.04, 0.042, 0.045), alb); alb = select(is(18), sign, alb); alb = select(is(19), vec3(0.5), alb); alb = select(is(20), vec3(0.03), alb); alb = select(is(21), vec3(0.02), alb);
      const em = glow(vec3(1.0, 0.06, 0.03), rOn, 1.0).mul(is(15).select(float(1), float(0))).add(glow(vec3(1.0, 0.55, 0.05), aOn, 1.0).mul(is(16).select(float(1), float(0)))).add(glow(vec3(0.1, 1.0, 0.3), gOn, 1.0).mul(is(17).select(float(1), float(0))));
      const lit = kit.litS(N, alb, sh, ao).add(alb.mul(kit.lampLight(P)));
      const bulb = vec3(1.0, 0.78, 0.5).mul(night.mul(7).add(0.35)), isBulb = is(23);
      return vec4(kit.fog(select(isBulb, bulb, select(part.greaterThan(14.5).and(part.lessThan(17.5)), em, lit)), P), 1); })();
    const furn = (geo) => this.#geo(geo);
    this.fpools = { signals: this.#pool(furn(buildSignal()), this.furnMat, 600, 'signal'), bollards: this.#pool(furn(buildBollard()), this.furnMat, 1500, 'bollard'), bins: this.#pool(furn(buildBin()), this.furnMat, 1000, 'bin'), poles: this.#pool(furn(buildPole()), this.furnMat, 1000, 'pole'),
      wires: this.#pool(furn(buildWire()), this.furnMat, 3000, 'wire'), gpost: this.#pool(furn(buildGantryPost()), this.furnMat, 200, 'gpost'), gbeam: this.#pool(furn(buildGantryBeam()), this.furnMat, 100, 'gbeam'), gpanel: this.#pool(furn(buildGantryPanel()), this.furnMat, 200, 'gpanel'), acs: this.#pool(furn(buildAC()), this.furnMat, 2000, 'ac'), bags: this.#pool(furn(buildBag()), this.furnMat, 1000, 'bag'), cables: this.#pool(furn(buildWire()), this.furnMat, 2000, 'cable'), pendants: this.#pool(furn(buildPendant()), this.furnMat, 600, 'pendant'), pcables: this.#pool(furn(buildWire()), this.furnMat, 600, 'pcable') };
    const tm = buildTuft(), tgeo = this.#geo(tm); tgeo.setAttribute('lA', new THREE.BufferAttribute(new Float32Array(tm.nv * 3), 3)); tgeo.setAttribute('lB', new THREE.BufferAttribute(new Float32Array(tm.nv * 3), 3)); tgeo.setAttribute('bk', new THREE.BufferAttribute(new Float32Array(tm.nv * 3), 3));
    this.tufts = this.#pool(tgeo, this.tuftMat, this.cfg.grassMax, 'tufts');
    void cos; void abs; void min; void step; void pow; void floor; void fract; void mat3; void cross; void vec2;
  }
  #bakeImpostors() {
    const { THREE, TSL, renderer, kit } = this, { float, vec2, vec3, vec4, attribute, normalize, mix, clamp, positionLocal, cameraPosition, positionWorld, positionGeometry, Fn, floor, fract, atan: atan2, select, max, abs, sin, cos, step, texture, uv } = TSL, U = kit.U;
    const FR = 8, TS = 192, out = [], bakeScene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200); cam.coordinateSystem = THREE.WebGPUCoordinateSystem;
    const bakeMat = new THREE.MeshBasicNodeMaterial({ fog: false, toneMapped: false, side: THREE.DoubleSide });
    bakeMat.colorNode = Fn(() => { const aux = attribute('aux', 'vec4'), N = normalize(attribute('normal', 'vec3')), part = aux.x, hf = aux.y, rnd = aux.w, lA = attribute('lA', 'vec3'), lB = attribute('lB', 'vec3'), bk = attribute('bk', 'vec3');
      const leaf = mix(lA, lB, clamp(rnd.mul(0.6).add(hf.mul(0.2)), 0, 1)).mul(float(0.82).add(rnd.mul(0.36))), alb = select(part.lessThan(0.5), bk, select(part.lessThan(2.5), leaf, vec3(0.2)));
      const g = float(0.5).add(N.y.mul(0.28)).add(hf.mul(0.18)); return vec4(alb.mul(g), 1); })();
    // the bake scene needs the lA / lB / bk attributes, which the near geometry has; variant 0 of each species is the model
    for (const e of this.sp) {
      const v = e.variants[0], m = v.m, W = Math.max(m.rad * 2.05, 1), Hh = m.H * 1.05, rt = new THREE.RenderTarget(FR * TS, TS, { depthBuffer: true, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter });
      const grp = new THREE.Group(); for (let k = 0; k < FR; k++) { const me = new THREE.Mesh(v.geo, bakeMat); me.rotation.y = (k / FR) * Math.PI * 2; me.position.set((k + 0.5) * W - (FR * W) / 2, 0, 0); me.frustumCulled = false; grp.add(me); }
      bakeScene.add(grp); cam.left = -(FR * W) / 2; cam.right = (FR * W) / 2; cam.top = Hh; cam.bottom = 0; cam.position.set(0, 0, 50); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
      const prevT = renderer.getRenderTarget(), prevC = renderer.getClearColor(new THREE.Color()).getHex(), prevA = renderer.getClearAlpha(); renderer.setClearColor(0x000000, 0); renderer.setRenderTarget(rt); renderer.render(bakeScene, cam); renderer.setRenderTarget(prevT); renderer.setClearColor(prevC, prevA); bakeScene.remove(grp);
      // the card for this species
      const pl = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), card = new THREE.InstancedBufferGeometry(); card.index = pl.index; for (const k of ['position', 'uv', 'normal']) card.setAttribute(k, pl.getAttribute(k)); card.instanceCount = 0; const mat = new THREE.MeshBasicNodeMaterial({ fog: false, toneMapped: false, side: THREE.DoubleSide, alphaTest: 0.45 }), tex = texture(rt.texture);
      const ipar = attribute('ipar', 'vec4'), ipos = attribute('ipos', 'vec4');
      mat.positionNode = Fn(() => { const c = vec3(ipos.x, ipos.y, ipos.z), toC = normalize(vec3(cameraPosition.x.sub(c.x), 0, cameraPosition.z.sub(c.z))), right = vec3(toC.z, 0, toC.x.negate()), s = ipos.w, g = positionGeometry; return c.add(right.mul(g.x.mul(W).mul(s))).add(vec3(0, g.y.mul(Hh).mul(s), 0)); })();
      mat.colorNode = Fn(() => { const c = vec3(ipos.x, ipos.y, ipos.z), toCam = normalize(vec3(cameraPosition.x.sub(c.x), 0, cameraPosition.z.sub(c.z))), ang = ipar.y.sub(atan2(toCam.x, toCam.z)).div(6.2831853), frame = floor(fract(ang).mul(FR).add(0.5)).mod(FR), q = uv(), s = tex.sample(vec2(frame.add(q.x).div(FR), float(1).sub(q.y)));
        const P = positionWorld, Nu = normalize(vec3(0, 1, 0).add(toCam.mul(0.35))), sh = kit.vis(P, Nu), ao = kit.aoAt(P), col = kit.litS(Nu, s.rgb.mul(1.6), sh, ao).add(s.rgb.mul(kit.lampLight(P)));
        return vec4(kit.fog(col, P), 1); })();
      mat.opacityNode = Fn(() => { const c = vec3(ipos.x, ipos.y, ipos.z), toCam = normalize(vec3(cameraPosition.x.sub(c.x), 0, cameraPosition.z.sub(c.z))), frame = floor(fract(ipar.y.sub(atan2(toCam.x, toCam.z)).div(6.2831853)).mul(FR).add(0.5)).mod(FR); return tex.sample(vec2(frame.add(uv().x).div(FR), float(1).sub(uv().y))).a; })();
      const im = new THREE.Mesh(card, mat); im.frustumCulled = false; im.name = 'imp' + e.sp.id; const ia = new THREE.InstancedBufferAttribute(new Float32Array(this.cfg.midMax * 4), 4), ib = new THREE.InstancedBufferAttribute(new Float32Array(this.cfg.midMax * 4), 4); ia.setUsage(THREE.DynamicDrawUsage); ib.setUsage(THREE.DynamicDrawUsage); card.setAttribute('ipos', ia); card.setAttribute('ipar', ib); im.userData = { ipos: ia, ipar: ib, card }; this.group.add(im);
      out.push({ rt, mesh: im, W, H: Hh });
    }
    void float; void vec4; void max; void abs; void sin; void cos; void step; void mix; void select; void positionLocal;
    return out;
  }
  /** Per frame: refresh the instance lists when the camera has moved a few metres, or chunks came and went. */
  update(camera, now = performance.now()) {
    const L = this.last, p = camera.position, ch = this.streamer.changed; if (Math.hypot(p.x - L.x, p.z - L.z) < 2.5 && ch === L.changed && now - L.t < 700) return; L.x = p.x; L.z = p.z; L.changed = ch; L.t = now; const t0 = performance.now();
    const C = this.cfg, near2 = C.near * C.near, mid2 = C.mid * C.mid, grass2 = C.grass * C.grass, fwd = camera.getWorldDirection(this.#fw ??= new this.THREE.Vector3()), fx = fwd.x, fz = fwd.z, near = [], mid = [], tuftL = [], lampL = [];
    for (const c of this.streamer.chunks.values()) { const I = c.inst; if (!I) continue;
      const cdx = (c.cx + 0.5) * 128 - p.x, cdz = (c.cz + 0.5) * 128 - p.z, cd = Math.hypot(cdx, cdz); if (cd > C.mid + 120) continue;
      const T = I.trees; for (let i = 0; i < T.length; i += 4) { const dx = T[i] - p.x, dz = T[i + 1] - p.z, d2 = dx * dx + dz * dz; if (d2 > mid2) continue; if (d2 > 36 && dx * fx + dz * fz < -0.4 * Math.sqrt(d2)) continue; (d2 < near2 ? near : mid).push(d2, T[i], T[i + 1], T[i + 2], T[i + 3]); }
      const Ls = I.lamps; for (let i = 0; i < Ls.length; i += 4) { const dx = Ls[i] - p.x, dz = Ls[i + 1] - p.z; if (dx * dx + dz * dz < mid2 * 1.4) lampL.push(Ls[i], Ls[i + 1], Ls[i + 2]); }
      const Gs = I.grass; if (Gs) for (let i = 0; i < Gs.length; i += 3) { const dx = Gs[i] - p.x, dz = Gs[i + 1] - p.z, d2 = dx * dx + dz * dz; if (d2 < grass2) tuftL.push(Gs[i], Gs[i + 1], Gs[i + 2]); } }
    // near: nearest first, capped; what does not fit joins the impostors
    const sortBy = (a) => { const n = a.length / 5, ix = Array.from({ length: n }, (_, i) => i).sort((x, y) => a[x * 5] - a[y * 5]); return ix; };
    const ni = sortBy(near), counts = new Map(), THREE = this.THREE, m4 = this.#m4 ??= new THREE.Matrix4(), q = this.#q ??= new THREE.Quaternion(), s3 = this.#s3 ??= new THREE.Vector3(), t3 = this.#t3 ??= new THREE.Vector3(), up = this.#up ??= new THREE.Vector3(0, 1, 0), sizeOf = (sd) => 0.85 + ((sd * 7) % 11) / 11 * 0.5;
    for (const e of this.sp) for (const v of e.variants) v.n = 0; let nearN = 0; const warm = this.frames++ < 4; const overflow = [];
    for (const k of ni) { const o = k * 5, x = near[o + 1], z = near[o + 2], size = near[o + 3], seed = near[o + 4], [si, vi] = speciesOf(seed), v = this.sp[si].variants[vi]; if (v.n >= this.cfg.nearMax || nearN >= this.cfg.nearMax * 2) { overflow.push(near[o], x, z, size, seed); continue; }
      q.setFromAxisAngle(up, (seed * 2.399) % 6.283); const sc = size * sizeOf(seed); s3.set(sc, sc, sc); t3.set(x, 0, z); m4.compose(t3, q, s3); v.pool.set(v.n, m4, (seed * 0.137) % 1, 0.7 + ((seed * 0.311) % 1) * 0.6, (seed * 0.071) % 1, 0); v.n++; nearN++; }
    for (const e of this.sp) for (const v of e.variants) v.pool.flush(v.n, warm);
    // mid: impostor cards + the crown proxies that cast their shadows
    const pools = this.atlas.map(() => 0), mp = this.proxy; let pn = 0; const allMid = mid.concat(overflow);
    for (let o = 0; o < allMid.length; o += 5) { const x = allMid[o + 1], z = allMid[o + 2], size = allMid[o + 3], seed = allMid[o + 4], [si] = speciesOf(seed), A = this.atlas[si], n = pools[si]; if (n >= this.cfg.midMax) continue; const sc = size * sizeOf(seed), ud = A.mesh.userData;
      ud.ipos.array[n * 4] = x; ud.ipos.array[n * 4 + 1] = 0; ud.ipos.array[n * 4 + 2] = z; ud.ipos.array[n * 4 + 3] = sc; ud.ipar.array[n * 4] = 0; ud.ipar.array[n * 4 + 1] = (seed * 2.399) % 6.283; pools[si]++;
      if (pn < this.cfg.midMax) { const sp = SP_LIST[si], r = sp.spread * 0.5 * sp.h * 0.5 * sc * (sp.palm ? 0.5 : 1) * 2, hh = sp.h * sc; q.identity(); s3.set(Math.max(r, 0.6), hh * 0.7, Math.max(r, 0.6)); t3.set(x, hh * 0.1, z); m4.compose(t3, q, s3); mp.set(pn++, m4); } }
    this.atlas.forEach((A, i) => { A.mesh.userData.card.instanceCount = pools[i]; A.mesh.visible = pools[i] > 0; A.mesh.userData.ipos.needsUpdate = true; A.mesh.userData.ipar.needsUpdate = true; }); mp.flush(pn, warm);
    // lamps and tufts
    this.#street(p, q, s3, t3, m4, up, warm);
    const lm = this.lampPool, nl = Math.min(lampL.length / 3, 3000); for (let i = 0; i < nl; i++) { q.setFromAxisAngle(up, -lampL[i * 3 + 2]); s3.set(1, 1, 1); t3.set(lampL[i * 3] - Math.cos(lampL[i * 3 + 2]) * 1.55, 0, lampL[i * 3 + 1] - Math.sin(lampL[i * 3 + 2]) * 1.55); m4.compose(t3, q, s3); lm.set(i, m4); } lm.flush(nl, warm);
    const tf = this.tufts, nt = Math.min(tuftL.length / 3, this.cfg.grassMax); for (let i = 0; i < nt; i++) { const sd = tuftL[i * 3 + 2]; q.setFromAxisAngle(up, sd * 2.1); const sc = 0.8 + ((sd * 13) % 7) / 7 * 0.7; s3.set(sc, sc, sc); t3.set(tuftL[i * 3], 0.02, tuftL[i * 3 + 1]); m4.compose(t3, q, s3); tf.set(i, m4, (sd * 0.17) % 1, 0.6, (sd * 0.31) % 1, 0); }
    tf.flush(nt, warm);
    this.stats.near = nearN; this.stats.mid = pn; this.stats.tufts = nt; this.stats.lamps = nl; this.stats.ms = performance.now() - t0;
  }
  // the street furniture of every chunk near the camera, into its pools (signals, bollards, bins near; poles, wires further; gantries far; air conditioners near)
  #street(p, q, s3, t3, m4, up, warm) {
    const R = { signals: 160, bollards: 90, bins: 90, poles: 220, wires: 240, gantries: 420, acs: 70, bags: 70, cables: 130, pendants: 130 }, out = {}, f = this.fpools, chunks = this.streamer.chunks; for (const k in R) out[k] = [];
    for (const c of chunks.values()) { const I = c.inst; if (!I) continue; for (const k in R) { const a = I[k]; if (!a || !a.length) continue; const r2 = R[k] * R[k]; for (let i = 0; i < a.length; i += 4) { const x = a[i], z = k === 'acs' ? a[i + 2] : a[i + 1], dx = x - p.x, dz = z - p.z; if (dx * dx + dz * dz < r2) out[k].push(a[i], a[i + 1], a[i + 2], a[i + 3]); } } }
    const put = (pool, n, i, x, y, z, yaw, sx, sy, sz, a = 0, b = 0, c = 0, d = 0) => { q.setFromAxisAngle(up, -yaw); s3.set(sx, sy, sz); t3.set(x, y, z); m4.compose(t3, q, s3); pool.set(i, m4, a, b, c, d); };
    const cap = (pool, n) => Math.min(n, pool.cap);
    { const A = out.signals, n = cap(f.signals, A.length / 4); for (let i = 0; i < n; i++) put(f.signals, n, i, A[i * 4], 0, A[i * 4 + 1], A[i * 4 + 2], 1, 1, 1, ((A[i * 4 + 3] * 0.137) % 1)); f.signals.flush(n, warm); }
    { const A = out.bollards, n = cap(f.bollards, A.length / 4); for (let i = 0; i < n; i++) put(f.bollards, n, i, A[i * 4], 0, A[i * 4 + 1], 0, 1, 1, 1); f.bollards.flush(n, warm); }
    { const A = out.bins, n = cap(f.bins, A.length / 4); for (let i = 0; i < n; i++) put(f.bins, n, i, A[i * 4], 0, A[i * 4 + 1], A[i * 4 + 2], 1, 1, 1, ((A[i * 4 + 3] * 0.0039) % 1)); f.bins.flush(n, warm); }
    { const A = out.poles, n = cap(f.poles, A.length / 4); for (let i = 0; i < n; i++) put(f.poles, n, i, A[i * 4], 0, A[i * 4 + 1], A[i * 4 + 2], 1, 1, 1); f.poles.flush(n, warm); }
    { const A = out.wires, n = cap(f.wires, A.length / 4); for (let i = 0; i < n; i++) { const x0 = A[i * 4], z0 = A[i * 4 + 1], x1 = A[i * 4 + 2], z1 = A[i * 4 + 3], L = Math.hypot(x1 - x0, z1 - z0); put(f.wires, n, i, x0, 6.5, z0, Math.atan2(z1 - z0, x1 - x0), L, 1, 1); } f.wires.flush(n, warm); }
    { const A = out.gantries, n = cap(f.gbeam, A.length / 4); let np = 0; for (let i = 0; i < n; i++) { const x = A[i * 4], z = A[i * 4 + 1], yaw = A[i * 4 + 2], hw = A[i * 4 + 3], c = Math.cos(yaw), s = Math.sin(yaw), at = (lat) => [x - s * lat, z + c * lat];
        put(f.gbeam, n, i, x, 0, z, yaw, 1, 1, hw * 2); for (const sd of [-1, 1]) { const [px, pz] = at(hw * sd); put(f.gpost, n, i * 2 + (sd > 0 ? 1 : 0), px, 0, pz, yaw, 1, 1, 1); }
        for (const sd of [-0.5, 0.5]) { const [px, pz] = at(hw * sd); put(f.gpanel, n, np++, px, 0, pz, yaw, 1, 1, Math.min(1, hw / 6)); } }
      f.gbeam.flush(n, warm); f.gpost.flush(n * 2, warm); f.gpanel.flush(np, warm); }
    { const A = out.bags, n = cap(f.bags, A.length / 4); for (let i = 0; i < n; i++) put(f.bags, n, i, A[i * 4], 0, A[i * 4 + 1], A[i * 4 + 2], 1, 0.8 + (A[i * 4 + 3] % 5) * 0.08, 1, ((A[i * 4 + 3] * 0.0039) % 1)); f.bags.flush(n, warm); }
    const hOf = (h) => 6.4 + 3.0 * h;       // the height of a cable across a street, from a hash in 0..1
    { const A = out.cables, n = cap(f.cables, A.length / 4); for (let i = 0; i < n; i++) { const x0 = A[i * 4], z0 = A[i * 4 + 1], x1 = A[i * 4 + 2], z1 = A[i * 4 + 3], L = Math.hypot(x1 - x0, z1 - z0), h = Math.abs(Math.sin(x0 * 12.9898 + z0 * 78.233) * 43758.5453) % 1; put(f.cables, n, i, x0, hOf(h), z0, Math.atan2(z1 - z0, x1 - x0), L, 1.4 + h * 2.2, 1); } f.cables.flush(n, warm); }
    { const A = out.pendants, n = cap(f.pendants, A.length / 4), np = Math.min(n, f.pcables.cap); for (let i = 0; i < n; i++) { const x = A[i * 4], z = A[i * 4 + 1], yaw = A[i * 4 + 2], sd = A[i * 4 + 3], h = hOf(sd / 255), c = Math.cos(yaw), s = Math.sin(yaw), half = 11;
        put(f.pendants, n, i, x, h - 0.1, z, 0, 1, 1, 1); if (i < np) put(f.pcables, np, i, x + s * half, h, z - c * half, Math.atan2(2 * c * half, -2 * s * half), 2 * half, 1.1, 1); } f.pendants.flush(n, warm); f.pcables.flush(np, warm); }
    { const A = out.acs, n = cap(f.acs, A.length / 4); for (let i = 0; i < n; i++) put(f.acs, n, i, A[i * 4], A[i * 4 + 1], A[i * 4 + 2], A[i * 4 + 3], 1, 1, 1); f.acs.flush(n, warm); }
  }
  #fw = null; #m4 = null; #q = null; #s3 = null; #t3 = null; #up = null;
  dispose() { this.group.parent?.remove(this.group); }
}
