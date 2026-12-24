// living/contract.js: THE LIVING CONTRACT: one vertex layout and one socket grammar that any organism, or any part of one, can carry, so a part made by one recipe stands on a body made by another with no hand-written join. The page that explains it: Pure JS, no three.js, runs in Node and in a worker. A part is build(K, level, seed) -> { bag, sockets, bounds, tris }. THE LAYOUT (LAYOUT below): position, normal, uv, color and the scalars Coral Studio carries (occlusion, curveu, partId, thick, seed, curvature) with one more, flex, packed in two interleaved buffers: six vertex buffers and the instance matrix, one under Coral Studio's. A SOCKET is { role, p, n, t, r, fx, cu }: a place (p), the way out of it (n, unit), a facing across it (t, unit), its radius r (m), the flex and curveu of the body there. Roles: foot, tip, rim, surface, inside. A FRAME (frameOf) turns a socket into where a part stands: its own foot on p, its +y along n, its +z along t. new Bag() the growable mesh every plan writes (v, tri, begin, end); bag.append(other, frame) stands one part on another: flex carries over, so a guest rides its host's sway finishSteps(bag, o) a generator: normals, curvature, occlusion, colour, bounds, typed arrays -> a Mesh { positions, normals, uv, colors, packA, packB, indices, pieces, bounds, tris, size } toGeometry(THREE, mesh) a BufferGeometry with the canonical attribute names; fromArrays({...}) reads any other recipe's arrays into a Bag (adapters.js) checkMesh(mesh) -> [reasons] the contract's own test: every channel present, finite and in range; empty when it holds
import { V } from '../components/tip-heads.js';
import { mulberry32 } from '../../attrs/noise.js';
import { noise3 } from '../growth/diffgrowth.js';

export { V, noise3 };
export const { TAU, cl, sm, norm, cross, dot, sub, add, mul, lerp3, perpTo } = V;
export const lerp = (a, b, t) => a + (b - a) * t;
export const len3 = (a) => Math.hypot(a[0], a[1], a[2]);
export const rotAbout = (v, ax, an) => { const c = Math.cos(an), s = Math.sin(an), k = cross(ax, v), d = dot(ax, v) * (1 - c); return [v[0] * c + k[0] * s + ax[0] * d, v[1] * c + k[1] * s + ax[1] * d, v[2] * c + k[2] * s + ax[2] * d]; };
/** a seeded generator with the few draws growth needs: r() 0..1, r.s() -1..1, r.v(amount) 1 +- amount, r.fork(name) an independent stream (so adding a part never reshuffles the others) */
export function rng(seed) {
  const s0 = (Math.imul((seed | 0) ^ 0x51ed270b, 2654435761) ^ (seed >>> 13)) | 0, g = mulberry32(s0); let drawn = 0; const f = () => { drawn++; return g(); }; for (let i = 0; i < 3; i++) g();
  const r = () => f(); r.seed = s0; r.s = () => f() * 2 - 1; r.v = (a) => 1 + (f() * 2 - 1) * a; r.pick = (a) => a[Math.floor(f() * a.length) % a.length];
  r.fork = (k) => { let h = s0 ^ 0x9e3779b9; for (const c of String(k)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return rng(h); };
  r.count = () => drawn; r.skip = (n) => { for (let i = 0; i < n; i++) f(); };   /* how far it has been read, and reading on (a line kept from an earlier try takes its draws with it) */
  return r;
}

export const ROLES = ['foot', 'tip', 'rim', 'surface', 'inside'];
export const PARTS = ['stem', 'branch', 'blade', 'body', 'lip', 'throat', 'arm', 'pinnule', 'holdfast', 'float', 'polyp', 'tip'];
export const PART = Object.fromEntries(PARTS.map((n, i) => [n, i]));
/** name -> [floats, buffer, unit and meaning]. Two interleaved buffers: packA (occlusion, curveu, partId, thick), packB (seed, curvature, flex) */
export const LAYOUT = {
  position: [3, 'position', 'metres, the foot at the origin, +y up'],
  normal: [3, 'normal', 'unit, outward'],
  uv: [2, 'uv', 'x across the part (0 to 1 and back round a tube, so no seam), y the metres along it'],
  color: [3, 'color', 'linear RGB, light left out'],
  occlusion: [1, 'packA', '1 open to 0 shut in'],
  curveu: [1, 'packA', '0 at the part\'s foot to 1 at its tip'],
  partId: [1, 'packA', 'PARTS index'],
  thick: [1, 'packA', 'metres in the mesh: a tube\'s diameter, a sheet\'s or a wall\'s own thickness, never 0; on the geometry 0 a thin skin .. 1 solid, as the shared skin block reads it'],
  seed: [1, 'packB', '0 to 1, one value a piece (a blade, an arm, a unit of a colony)'],
  curvature: [1, 'packB', '-1 hollow to 1 crest'],
  flex: [1, 'packB', 'share of the organism\'s size this point moves under a full current: 0 at the hold, adds up through every host'],
};

const hexLin = (h) => { const n = parseInt(String(h).slice(1), 16), f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)]; };
const PAINT0 = { base: '#3a2f2a', mid: '#7a6a4a', tip: '#c8b070', crest: null, vary: 0.18, crestK: 0.25 };
/** a paint is colours by role along the part: base (foot), mid, tip, and crest (what its ridges catch) */
export function paintOf(p = {}) { const q = { ...PAINT0, ...p }; return { base: hexLin(q.base), mid: hexLin(q.mid), tip: hexLin(q.tip), crest: q.crest ? hexLin(q.crest) : hexLin(q.tip).map((v) => Math.min(1, v * 1.35 + 0.03)), vary: +q.vary, crestK: +q.crestK }; }

/** a paint at a place along its part (0 foot .. 1 tip), as finishSteps lays it, its noise left out */
export function paintAt(p, cu) { const t = cl(cu, 0, 1), a = t < 0.5 ? p.base : p.mid, b = t < 0.5 ? p.mid : p.tip, k = sm(t < 0.5 ? t * 2 : t * 2 - 1); return [0, 1, 2].map((c) => lerp(a[c], b[c], k)); }
/** where a part stands: o the foot's place, X Y Z its axes, s its scale, fx0 the host's flex there, cu0 */
export function frameOf(sock, o = {}) {
  const Y = norm(sock.n); let Z = sub(sock.t ?? perpTo(Y), mul(Y, dot(sock.t ?? perpTo(Y), Y))); Z = len3(Z) < 1e-6 ? perpTo(Y) : norm(Z);
  if (o.roll) Z = rotAbout(Z, Y, o.roll);
  return { o: o.sink ? sub(sock.p, mul(Y, o.sink)) : sock.p, X: cross(Y, Z), Y, Z, s: o.scale ?? 1, fx0: sock.fx ?? 0 };
}
export const ptIn = (f, p) => [f.o[0] + f.s * (f.X[0] * p[0] + f.Y[0] * p[1] + f.Z[0] * p[2]), f.o[1] + f.s * (f.X[1] * p[0] + f.Y[1] * p[1] + f.Z[1] * p[2]), f.o[2] + f.s * (f.X[2] * p[0] + f.Y[2] * p[1] + f.Z[2] * p[2])];
export const dirIn = (f, p) => [f.X[0] * p[0] + f.Y[0] * p[1] + f.Z[0] * p[2], f.X[1] * p[0] + f.Y[1] * p[1] + f.Z[1] * p[2], f.X[2] * p[0] + f.Y[2] * p[1] + f.Z[2] * p[2]];
/** a world direction seen from inside a frame (gravity for a part that will hang from a tilted socket) */
export const dirOut = (f, d) => [dot(f.X, d), dot(f.Y, d), dot(f.Z, d)];
export const socketIn = (f, s) => ({ ...s, p: ptIn(f, s.p), n: dirIn(f, s.n), t: dirIn(f, s.t), r: s.r * f.s, fx: f.fx0 + s.fx * f.s, ...(s.mouth ? { mouth: { d: s.mouth.d * f.s, r: s.mouth.r * f.s } } : {}) });

export class Bag {
  constructor() { this.P = []; this.UV = []; this.CU = []; this.PT = []; this.TH = []; this.SD = []; this.FX = []; this.PC = []; this.TK = []; this.TW = []; this.tints = []; this.C = null; this.I = []; this.pieces = []; this.paints = []; this.cur = null; }
  get count() { return this.CU.length; }
  /** one piece: a closed skin with its own part, seed and paint. kind 'tube' | 'sheet' | 'vase' (the tests read it) */
  begin(part, seed, paint, kind = 'tube') { this.cur = { part, name: PARTS[part], seed, paint: this.paintId(paint), kind, i0: this.I.length, v0: this.count, i1: 0, v1: 0 }; this.pieces.push(this.cur); return this.cur; }
  end() { this.cur.i1 = this.I.length; this.cur.v1 = this.count; this.cur = null; }
  paintId(p) { let i = this.paints.indexOf(p); if (i < 0) i = this.paints.push(p) - 1; return i; }
  v(p, u, vv, cu, th, fx) {
    this.P.push(p[0], p[1], p[2]); this.UV.push(u, vv); this.CU.push(cu); this.PT.push(this.cur.part); this.TH.push(th); this.SD.push(this.cur.seed); this.FX.push(fx); this.PC.push(this.cur.paint); this.TK.push(0); this.TW.push(0);
    return this.CU.length - 1;
  }
  at(i) { return [this.P[i * 3], this.P[i * 3 + 1], this.P[i * 3 + 2]]; }
  tri(a, b, c) { this.I.push(a, b, c); }
  /** takes back everything after a mark (a build that did not come out clean is grown again softer) */
  mark() { return { v: this.count, i: this.I.length, p: this.pieces.length }; }
  rewind(m) { this.P.length = m.v * 3; this.UV.length = m.v * 2; for (const k of ['CU', 'PT', 'TH', 'SD', 'FX', 'PC', 'TK', 'TW']) this[k].length = m.v; this.I.length = m.i; this.pieces.length = m.p; this.cur = null; }
  /** stands another bag on this one: positions through the frame, lengths by its scale, flex added to the host's */
  append(b, f, seedAdd = 0) {
    const v0 = this.count, i0 = this.I.length, n = b.count, s = f.s, map = b.paints.map((p) => this.paintId(p)), t0 = this.tints.length; for (const c of b.tints) this.tints.push(c);
    for (let i = 0; i < n; i++) {
      const x = b.P[i * 3], y = b.P[i * 3 + 1], z = b.P[i * 3 + 2];
      this.P.push(f.o[0] + s * (f.X[0] * x + f.Y[0] * y + f.Z[0] * z), f.o[1] + s * (f.X[1] * x + f.Y[1] * y + f.Z[1] * z), f.o[2] + s * (f.X[2] * x + f.Y[2] * y + f.Z[2] * z));
      this.UV.push(b.UV[i * 2], b.UV[i * 2 + 1] * s); this.CU.push(b.CU[i]); this.PT.push(b.PT[i]); this.TH.push(b.TH[i] * s); this.SD.push((b.SD[i] + seedAdd) % 1); this.FX.push(f.fx0 + b.FX[i] * s); this.PC.push(map[b.PC[i]]); this.TK.push(b.TK[i] + t0); this.TW.push(b.TW[i]);
    }
    for (let i = 0; i < b.I.length; i++) this.I.push(b.I[i] + v0);
    if (b.C) { this.C ??= []; while (this.C.length < v0 * 3) this.C.push(NaN); for (let i = 0; i < b.C.length; i++) this.C.push(b.C[i]); }
    for (const p of b.pieces) this.pieces.push({ ...p, seed: (p.seed + seedAdd) % 1, paint: map[p.paint], i0: p.i0 + i0, i1: p.i1 + i0, v0: p.v0 + v0, v1: p.v1 + v0 });
  }
}

/** area-weighted vertex normals */
export function normalsOf(P, I) {
  const N = new Float32Array(P.length);
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const i of [a, b, c]) { N[i] += x; N[i + 1] += y; N[i + 2] += z; }
  }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]); if (l > 1e-20) { N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; } else N[i + 1] = 1; }
  return N;
}
/* nine directions: mostly the open water above, some from the sides, so a crevice, a throat and a holdfast's underside read shut in */
const SKY = [[0, 1, 0.02], [0.75, 0.66, 0], [-0.75, 0.66, 0.1], [0.1, 0.66, 0.75], [0, 0.66, -0.75], [0.7, 0.2, 0.7], [-0.7, 0.2, 0.68], [-0.7, 0.22, -0.7], [0.72, 0.2, -0.68]].map(norm);
/**
 * The finish of every organism: what the plans never have to think about. o: { size, ao (grid side in cells, 0 none), due() -> true when a slice is used up }.
 * Curvature is the bend of the welded surface over a length the eye sees (2 % of the organism), so the same shape reads the same on every level.
 */
export function* finishSteps(bag, o = {}) {
  const n = bag.count, P = Float32Array.from(bag.P), I = Uint32Array.from(bag.I), due = o.due ?? (() => false); yield;
  let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { const v = P[i + k]; if (v < mn[k]) mn[k] = v; if (v > mx[k]) mx[k] = v; }
  const size = o.size ?? Math.max(mx[1] - mn[1], 1e-6), N = normalsOf(P, I); yield;
  const cur = new Float32Array(n), w = new Float32Array(n), ell = size * 0.02;
  for (let t = 0; t < I.length; t += 3) {
    if ((t & 16383) === 0 && due()) yield;
    for (let e = 0; e < 3; e++) { const a = I[t + e], b = I[t + ((e + 1) % 3)], x = P[b * 3] - P[a * 3], y = P[b * 3 + 1] - P[a * 3 + 1], z = P[b * 3 + 2] - P[a * 3 + 2], l2 = x * x + y * y + z * z; if (l2 < 1e-16) continue;
      const k = ((N[b * 3] - N[a * 3]) * x + (N[b * 3 + 1] - N[a * 3 + 1]) * y + (N[b * 3 + 2] - N[a * 3 + 2]) * z) / l2, wl = Math.sqrt(l2); cur[a] += k * wl; cur[b] += k * wl; w[a] += wl; w[b] += wl; }
  }
  for (let i = 0; i < n; i++) { const k = w[i] ? (cur[i] / w[i]) * ell : 0; cur[i] = k / (1 + Math.abs(k)); }
  yield;
  /* occlusion: each direction keeps the nearest depth in a grid filled by sampling the triangles, then every vertex asks what stands between it and that direction */
  const occ = new Float32Array(n).fill(1), dim = o.ao ?? 96;
  if (dim) {
    const c = [0, 1, 2].map((k) => (mn[k] + mx[k]) / 2), rad = Math.hypot(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) / 2 || 1, sc = (dim * 0.48) / rad, cell = 1 / sc, near = Math.max(cell * 1.6, size * 0.006), reach = size * 0.35, G = new Float32Array(dim * dim), S = new Float32Array(n);
    for (const d of SKY) {
      const X = norm(cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), Y = cross(X, d); G.fill(-1e9);
      const put = (x, y, z) => { x -= c[0]; y -= c[1]; z -= c[2]; const u = (dim / 2 + sc * (x * X[0] + y * X[1] + z * X[2])) | 0, v = (dim / 2 + sc * (x * Y[0] + y * Y[1] + z * Y[2])) | 0, h = u + v * dim, q = x * d[0] + y * d[1] + z * d[2]; if (q > G[h]) G[h] = q; };
      for (let t = 0; t < I.length; t += 3) {
        if ((t & 16383) === 0 && due()) yield;
        const a = I[t] * 3, b = I[t + 1] * 3, e = I[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[e] - P[a], vy = P[e + 1] - P[a + 1], vz = P[e + 2] - P[a + 2];
        const m = Math.min(24, Math.ceil(Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(ux - vx, uy - vy, uz - vz)) * sc * 1.2));
        for (let i = 0; i <= m; i++) for (let j = 0; j <= m - i; j++) { const p = i / m, q = j / m; put(P[a] + ux * p + vx * q, P[a + 1] + uy * p + vy * q, P[a + 2] + uz * p + vz * q); }
      }
      for (let i = 0; i < n; i++) {
        const nd = N[i * 3] * d[0] + N[i * 3 + 1] * d[1] + N[i * 3 + 2] * d[2], x = P[i * 3] + N[i * 3] * cell - c[0], y = P[i * 3 + 1] + N[i * 3 + 1] * cell - c[1], z = P[i * 3 + 2] + N[i * 3 + 2] * cell - c[2], u = Math.min(dim - 1, Math.max(0, (dim / 2 + sc * (x * X[0] + y * X[1] + z * X[2])) | 0)), v = Math.min(dim - 1, Math.max(0, (dim / 2 + sc * (x * Y[0] + y * Y[1] + z * Y[2])) | 0));
        const gap = G[u + v * dim] - (x * d[0] + y * d[1] + z * d[2]); if (gap > near && nd > -0.4) S[i] += 1 - 0.65 * Math.min(1, gap / reach);
      }
      yield;
    }
    for (let i = 0; i < n; i++) occ[i] = Math.max(0.08, 1 - 1.15 * S[i] / SKY.length);
  }
  const C = new Float32Array(n * 3), pn = bag.paints.map((p) => (p?.base?.length ? p : paintOf(p))), fq = 9 / size, given = bag.C;
  for (let i = 0; i < n; i++) {
    if ((i & 8191) === 0 && due()) yield;
    if (given && given.length > i * 3 && Number.isFinite(given[i * 3])) { for (let k = 0; k < 3; k++) C[i * 3 + k] = given[i * 3 + k]; continue; }
    const p = pn[bag.PC[i]], t = cl(bag.CU[i] + (noise3(P[i * 3] * fq, P[i * 3 + 1] * fq, P[i * 3 + 2] * fq, 7) - 0.5) * 0.22, 0, 1), a = t < 0.5 ? p.base : p.mid, b = t < 0.5 ? p.mid : p.tip, k = sm(t < 0.5 ? t * 2 : t * 2 - 1);
    const g = 1 + p.vary * ((noise3(P[i * 3] * fq * 3.1, P[i * 3 + 1] * fq * 3.1, P[i * 3 + 2] * fq * 3.1, 11) - 0.5) * 1.4 + (bag.SD[i] - 0.5) * 1.2), up = Math.max(0, cur[i]) * p.crestK, dn = 1 + Math.min(0, cur[i]) * 0.45;
    for (let c = 0; c < 3; c++) { let v = lerp(a[c], b[c], k); if (bag.TW[i] > 0) v = lerp(v, bag.tints[bag.TK[i]][c], bag.TW[i]); C[i * 3 + c] = Math.max(0, v * g * (1 - up) + p.crest[c] * up) * dn; }
  }
  yield;
  const A = new Float32Array(n * 4), B = new Float32Array(n * 3); let fxMax = 0; for (let i = 0; i < n; i++) { A[i * 4] = occ[i]; A[i * 4 + 1] = bag.CU[i]; A[i * 4 + 2] = bag.PT[i]; A[i * 4 + 3] = bag.TH[i]; B[i * 3] = bag.SD[i]; B[i * 3 + 1] = cur[i]; const f = Math.min(1.5, bag.FX[i] / size); B[i * 3 + 2] = f; if (f > fxMax) fxMax = f; }
  return { positions: P, normals: N, uv: Float32Array.from(bag.UV), colors: C, packA: A, packB: B, indices: n < 65536 ? Uint16Array.from(I) : I, pieces: bag.pieces, bounds: { min: mn, max: mx }, tris: I.length / 3, verts: n, size, flexMax: fxMax };
}

/** the canonical BufferGeometry (three passed in), its bounds the still shape's: every placed copy draws still. The one moving copy, the stage's, is drawn without culling (index.js) */
export function toGeometry(THREE, m, userData = {}) {
  const g = new THREE.BufferGeometry(), at = (a, s) => new THREE.BufferAttribute(a, s);
  g.setAttribute('position', at(m.positions, 3)); g.setAttribute('normal', at(m.normals, 3)); g.setAttribute('uv', at(m.uv, 2)); g.setAttribute('color', at(m.colors, 3));
  /* the shared skin (materials/blocks/skin.js, as alien-sheets/material.js feeds it) reads thick as 0 a thin skin .. 1 solid: a sheet of a hundredth of the size lets most light through, a trunk none */
  /* the seven scalars in ONE vertex buffer: a placed copy adds its matrix and colour, and a draw binds 8 at most; two packs made 8, this makes 7 */
  const nv = m.positions.length / 3, soft = m.size * 0.028, IL = new Float32Array(nv * 7), pa = m.packA, pb = m.packB;
  for (let v = 0; v < nv; v++) { const o = v * 7, a = v * 4, b = v * 3; IL[o] = pa[a]; IL[o + 1] = pa[a + 1]; IL[o + 2] = pa[a + 2]; IL[o + 3] = 1 - Math.exp(-pa[a + 3] / soft); IL[o + 4] = pb[b]; IL[o + 5] = pb[b + 1]; IL[o + 6] = pb[b + 2]; }
  const ib = new THREE.InterleavedBuffer(IL, 7); ['occlusion', 'curveu', 'partId', 'thick', 'seed', 'curvature', 'flex'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(ib, 1, i)));
  g.setIndex(at(m.indices, 1));
  g.computeBoundingBox(); g.computeBoundingSphere();
  g.userData = { tris: m.tris, size: m.size, parts: partCounts(m), ...userData }; return g;
}
export const partCounts = (m) => { const o = {}; for (const p of m.pieces) o[p.name] = (o[p.name] ?? 0) + (p.i1 - p.i0) / 3; return o; };

/** reads another recipe's arrays into a Bag. a: { positions, indices, colors?, uv?, curveu?, thick?, seed?, flex? (metres), part: number or array } */
export function fromArrays(a, paint = {}) {
  const b = new Bag(), n = a.positions.length / 3, part = (i) => (typeof a.part === 'number' ? a.part : a.part?.[i] ?? PART.body); b.begin(part(0), 0, paint, 'borrowed');
  for (let i = 0; i < n; i++) { b.cur.part = part(i); b.v([a.positions[i * 3], a.positions[i * 3 + 1], a.positions[i * 3 + 2]], a.uv?.[i * 2] ?? 0, a.uv?.[i * 2 + 1] ?? 0, cl(a.curveu?.[i] ?? 0, 0, 1), Math.max(1e-5, a.thick?.[i] ?? 0.01), a.flex?.[i] ?? 0); if (a.seed) b.SD[i] = ((a.seed[i] % 1) + 1) % 1; }
  for (let i = 0; i < a.indices.length; i++) b.I.push(a.indices[i]);
  if (a.colors) b.C = Array.from(a.colors);
  b.cur.part = part(0); b.end(); return b;
}

export function checkMesh(m) {
  const bad = [], n = m.positions.length / 3, need = { positions: 3, normals: 3, uv: 2, colors: 3, packA: 4, packB: 3 };
  for (const [k, w] of Object.entries(need)) { if (m[k]?.length !== n * w) { bad.push(k + ' is not ' + w + ' a vertex'); continue; } for (let i = 0; i < m[k].length; i++) if (!Number.isFinite(m[k][i])) { bad.push(k + ' not finite at ' + i); break; } }
  for (let i = 0; i < m.indices.length; i++) if (m.indices[i] >= n) { bad.push('an index past the vertices'); break; }
  const rng = (name, arr, w, o, lo, hi) => { for (let i = 0; i < n; i++) { const v = arr[i * w + o]; if (v < lo - 1e-6 || v > hi + 1e-6) { bad.push(name + ' ' + v + ' outside ' + lo + '..' + hi); return; } } };
  if (!bad.length) { rng('occlusion', m.packA, 4, 0, 0, 1); rng('curveu', m.packA, 4, 1, 0, 1); rng('partId', m.packA, 4, 2, 0, PARTS.length - 1); rng('thick', m.packA, 4, 3, 1e-6, 1e3); rng('seed', m.packB, 3, 0, 0, 1); rng('curvature', m.packB, 3, 1, -1, 1); rng('flex', m.packB, 3, 2, 0, 1.5);
    for (let i = 0; i < n; i++) { const l = Math.hypot(m.normals[i * 3], m.normals[i * 3 + 1], m.normals[i * 3 + 2]); if (Math.abs(l - 1) > 1e-3) { bad.push('a normal of length ' + l); break; } } }
  return bad;
}
