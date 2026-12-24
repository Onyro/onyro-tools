// alien-sheets/blocks.js: THE SHARED BLOCKS OF HIS ALIEN DESIGN SHEETS. Six elements are made of the same few organic blocks, built once here: sweep a ribbed tube swept along a curving spine (parallel-transport frames): stalks, columns, offshoots, tendrils, the spire's core; its radius is any profile r(u, theta), so one block flares, swells into a bulb, ribs, scallops and closes at a tip slab a two-sided sheet with a real thickness (top, bottom and the edge strip): petals, lobes, frilled crowns, bowls, ribbons. Opaque and front-sided, so it draws on meshlets (no DoubleSide) beads small spheres on a list of points: rim micro-beads, nodule beds, beaded tendrils mound a lumpy dome on the ground: the porous bases finish curvature MEASURED on the mesh in object space (fields/loom/prepare.js, scaled by each vertex's feature size so a 2 cm tendril and a 6 m bulb read alike), occlusion and colour from the element's own ramp callback, the part triangle counts and the bounds Every vertex carries the shared attributes (sdk/src/attrs/registry.js): Cd (`color`), curvature, occlusion, curveu (0..1 along its part), partId, seed, uv, and `thick` (0..1, the translucent block's thickness: 0 a thin skin the light comes through, 1 a solid body). Pure JS: Node, workers and pages build the same arrays. const B = mesh(); sweep(B, spine, prof, o); slab(B, S, M, surf, o); beads(B, list, o); mound(B, o); return finish(B, colourOf, o) spineBezier(p0, p1, p2, p3, n) spineArc(n, f) noise3(x, y, z) rngOf(seed) catmull(points, t) hex(#rrggbb) -> linear rgb mix3
import { buildSurfaceGraph, vertexCurvature } from '../../fields/loom/prepare.js';
import { mulberry32Raw } from '../../attrs/noise.js';

export const TAU = Math.PI * 2;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a || 1e-9), 0, 1); return t * t * (3 - 2 * t); };
export const rngOf = (s) => { let a = (s >>> 0) || 1; return mulberry32Raw(a); };
export const hex = (h) => { const s = String(h ?? '#888888').replace('#', ''); return [0, 2, 4].map((i) => Math.pow(parseInt(s.slice(i, i + 2), 16) / 255 || 0, 2.2)); };   /* sRGB -> linear: the attribute is drawn as linear colour */
export const smax = (a, b, k) => { const m = Math.max(a, b); return m + k * Math.log(Math.exp((a - m) / k) + Math.exp((b - m) / k)); };   /* a smooth maximum: a soft crease where two shapes meet */
export const mix3 =(a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], scl = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const V = { sub, add, scl, dot, cross, norm };

/** smooth value noise, -1..1 (hash lattice, quintic fade): lumps, wobble and pores that do not repeat */
const hash3 = (x, y, z) => { let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(z | 0, 0x85ebca6b); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15; return (h >>> 0) / 2147483648 - 1; };
export function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi, f = (t) => t * t * t * (t * (t * 6 - 15) + 10), u = f(xf), v = f(yf), w = f(zf);
  const c = (i, j, k) => hash3(xi + i, yi + j, zi + k);
  return lerp(lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v), lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
export const fbm3 = (x, y, z, oct = 3) => { let s = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < oct; i++) { s += a * noise3(x * f, y * f, z * f); n += a; a *= 0.5; f *= 2.03; } return s / n; };

/** a Catmull-Rom value through evenly spaced points (numbers or [x, y] pairs read as (u, value): points sorted by u) */
export function catmull(P, t) {
  if (typeof P[0] === 'number') { const n = P.length - 1, x = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(x)), f = x - i, p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(n, i + 2)];
    return 0.5 * (2 * p1 + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (-p0 + 3 * p1 - 3 * p2 + p3) * f * f * f); }
  let i = 0; while (i < P.length - 2 && P[i + 1][0] < t) i++;
  const a = P[i], b = P[i + 1], f = clamp((t - a[0]) / Math.max(1e-9, b[0] - a[0]), 0, 1), p0 = P[Math.max(0, i - 1)][1], p3 = P[Math.min(P.length - 1, i + 2)][1], p1 = a[1], p2 = b[1];
  return 0.5 * (2 * p1 + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (-p0 + 3 * p1 - 3 * p2 + p3) * f * f * f);
}

/** a cubic Bezier spine resampled by arc length into n + 1 points */
export function spineBezier(p0, p1, p2, p3, n) {
  const raw = [], K = Math.max(32, n * 4);
  for (let i = 0; i <= K; i++) { const t = i / K, s = 1 - t; raw.push([0, 1, 2].map((c) => s * s * s * p0[c] + 3 * s * s * t * p1[c] + 3 * s * t * t * p2[c] + t * t * t * p3[c])); }
  return resample(raw, n);
}
/** any spine f(u) -> [x, y, z], resampled by arc length */
export const spineArc = (n, f) => resample(Array.from({ length: Math.max(32, n * 4) + 1 }, (_, i, a) => f(i / (a.length - 1))), n);
export function resample(raw, n) {
  const L = [0]; for (let i = 1; i < raw.length; i++) L.push(L[i - 1] + Math.hypot(...sub(raw[i], raw[i - 1])));
  const tot = L[L.length - 1] || 1e-9, out = []; let j = 0;
  for (let k = 0; k <= n; k++) { const want = (k / n) * tot; while (j < L.length - 2 && L[j + 1] < want) j++; const f = clamp((want - L[j]) / Math.max(1e-12, L[j + 1] - L[j]), 0, 1); out.push(add(raw[j], scl(sub(raw[j + 1], raw[j]), f))); }
  out.length_ = tot; return out;
}
/** parallel-transport frames along a spine: [{ p, T, N, B }] (B = N x T, so a ring cos N + sin B turns the way the revolved grids' winding faces out) */
export function frames(sp, up = [0, 0, 1]) {
  const out = []; let N = null;
  for (let i = 0; i < sp.length; i++) {
    const a = sp[Math.max(0, i - 1)], b = sp[Math.min(sp.length - 1, i + 1)], T = norm(sub(b, a));
    if (!N) { const ref = Math.abs(dot(T, up)) > 0.9 ? [1, 0, 0] : up; N = norm(sub(ref, scl(T, dot(ref, T)))); }
    else N = norm(sub(N, scl(T, dot(N, T))));
    out.push({ p: sp[i], T, N, B: cross(N, T) });
  }
  return out;
}

/** an empty mesh under construction */
export function mesh() { return { pos: [], nrm: [], uv: [], part: [], along: [], seed: [], thick: [], fs: [], idx: [], partTris: {}, chart: [], st: [], charts: 0 }; }
const push = (B, p, n, o) => { B.pos.push(p[0], p[1], p[2]); B.nrm.push(n[0], n[1], n[2]); B.uv.push(o.u ?? 0, o.v ?? 0); B.part.push(o.part ?? 0); B.along.push(o.along ?? 0); B.seed.push(o.seed ?? 0); B.thick.push(o.thick ?? 1); B.fs.push(o.fs ?? 1); B.chart?.push(-1); B.st?.push(0, 0); };
const tri = (B, a, b, c, part) => { B.idx.push(a, b, c); B.partTris[part] = (B.partTris[part] ?? 0) + 1; };

/**
 * A GRID SURFACE: (S + 1) rows along x (M + 1) columns across; at(k, j) -> { p, part, along, thick, fs, seed, u, v }; normals from the grid (central differences, wrapped across when wrap),
 * winding so that (d/dk) x (d/dj) faces out; o.flip turns it over. Returns the first vertex.
 */
export function grid(B, S, M, at, o = {}) {
  const v0 = B.pos.length / 3, W = M + 1, P = [], A = [];
  for (let k = 0; k <= S; k++) for (let j = 0; j <= M; j++) { const r = at(k, j); P.push(r.p); A.push(r); }
  const g = (k, j) => P[k * W + j];
  for (let k = 0; k <= S; k++) for (let j = 0; j <= M; j++) {
    const jm = o.wrap ? (j === 0 ? M - 1 : j - 1) : Math.max(0, j - 1), jp = o.wrap ? (j === M ? 1 : j + 1) : Math.min(M, j + 1), km = Math.max(0, k - 1), kp = Math.min(S, k + 1);
    const t = sub(g(k, jp), g(k, jm)), u = sub(g(kp, j), g(km, j)); let n = cross(u, t); if (Math.hypot(...n) < 1e-14) n = o.pole ?? [0, 1, 0]; n = norm(o.flip ? scl(n, -1) : n);
    const r = A[k * W + j]; push(B, r.p, r.n ?? n, { u: r.u ?? j / M, v: r.v ?? k / S, ...r });
  }
  if (B.chart && B.st) gridChart(B, v0, S, M, P);
  for (let k = 0; k < S; k++) for (let j = 0; j < M; j++) { const a = v0 + k * W + j, b = a + 1, c = a + W, d = c + 1, pt = A[k * W + j].part ?? 0;
    if (o.flip) { tri(B, a, b, c, pt); tri(B, b, d, c, pt); } else { tri(B, a, c, b, pt); tri(B, b, c, d, pt); } }
  return v0;
}

/*
 * NATURAL UVS. Every grid surface (the sweep, the bent lathe, the slab's two faces, the ribbon, the mound) is
 * one chart in its own (k, j) order: s the distance along k down each column, t the distance along j across each row (centred on the row, so a cone or a lathe narrows toward its pole like the surface does),
 * both in metres. A wrapped grid's last column is its own vertex, so the seam is cut where the grid already is. The kind atlas (sdk/src/lens/paint/kind-uv.js unwrap natural) packs these charts as they are,
 * splitting a long tube into pieces; the faces no grid made (poles, slab edges, beads) are unwrapped automatically. CPU arrays only (geometry userData.uvCharts), never a vertex buffer
 */
function gridChart(B, v0, S, M, P) {
  const W = M + 1, c = B.charts++, d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), sc = new Float64Array(W);
  for (let k = 0; k <= S; k++) { let rl = 0; const tt = new Float64Array(W); for (let j = 1; j <= M; j++) { rl += d(P[k * W + j - 1], P[k * W + j]); tt[j] = rl; }
    for (let j = 0; j <= M; j++) { if (k > 0) sc[j] += d(P[(k - 1) * W + j], P[k * W + j]); const v = v0 + k * W + j; B.chart[v] = c; B.st[v * 2] = sc[j]; B.st[v * 2 + 1] = tt[j] - rl / 2; } }
}
/**
 * THE SWEEP: a tube along a spine. prof(u, th, i) -> radius (u 0..1 along the spine, th the angle round it); o: { sides M, part (or partAt(u)), thick(u), fs(u) (feature size for the curvature: the rib width
 * or the tube radius), seed, close (a pole vertex at the end where the radius has closed), start (a pole at the start), twist (radians over the length), along (u -> curveu) }.
 * Returns { v0, frames }.
 */
export function sweep(B, sp, prof, o = {}) {
  const F = frames(sp, o.up), S = sp.length - 1, M = o.sides ?? 12, tw = o.twist ?? 0;
  const at = (k, j) => { const u = k / S, f = F[k], th = (j % M) / M * TAU, ta = th + tw * u, r = Math.max(0, prof(u, th, k)), c = Math.cos(ta), s = Math.sin(ta);
    return { p: add(f.p, add(scl(f.N, c * r), scl(f.B, s * r))), part: o.partAt ? o.partAt(u, th) : o.part ?? 0, along: o.along ? o.along(u) : u, thick: o.thick ? o.thick(u, th) : 1, fs: o.fs ? o.fs(u) : Math.max(0.01, r), seed: o.seed ?? 0, u: j / M, v: u }; };
  const v0 = grid(B, S, M, at, { wrap: true, pole: F[S].T });
  const W = M + 1;
  if (o.close) { const f = F[S], tipR = prof(1, 0, S), tp = add(f.p, scl(f.T, Math.max(0, o.closeOut ?? tipR * 0.6))), pt = o.partAt ? o.partAt(1, 0) : o.part ?? 0, vt = B.pos.length / 3;
    push(B, tp, f.T, { u: 0.5, v: 1, part: pt, along: o.along ? o.along(1) : 1, thick: o.thick ? o.thick(1, 0) : 1, fs: o.fs ? o.fs(1) : 0.05, seed: o.seed ?? 0 });
    for (let j = 0; j < M; j++) tri(B, v0 + S * W + j, vt, v0 + S * W + j + 1, pt); }
  if (o.start) { const f = F[0], tp = add(f.p, scl(f.T, -(o.startOut ?? 0))), pt = o.partAt ? o.partAt(0, 0) : o.part ?? 0, vt = B.pos.length / 3;
    push(B, tp, scl(f.T, -1), { u: 0.5, v: 0, part: pt, along: o.along ? o.along(0) : 0, thick: 1, fs: o.fs ? o.fs(0) : 0.05, seed: o.seed ?? 0 });
    for (let j = 0; j < M; j++) tri(B, v0 + j + 1, vt, v0 + j, pt); }
  return { v0, frames: F };
}

/**
 * THE BENT LATHE: a revolved profile (points { r, y, part, along, thick, fs } from the foot round to the end: y may fall again, so a rim can roll over into a cap or a bowl) whose axis follows a spine
 * by height (frameAt(y): the spine's frame at that height), so a column can curve and lean while its crown still rolls over. rad(k, th) -> the radius multiplier at profile point k and angle th
 * (ribs, scallops, lobes); o.lift(k, th) -> metres along the axis (a wavy rim). Returns the first vertex.
 */
export function makeFrameAt(sp, up) {
  const F = frames(sp, up), n = F.length - 1, y0 = sp[0][1], y1 = sp[n][1];
  return (y) => { const s = clamp((y - y0) / Math.max(1e-9, y1 - y0), 0, 1) * n, i = Math.min(n - 1, Math.floor(s)), f = s - i, a = F[i], b = F[i + 1];
    return { p: add(a.p, scl(sub(b.p, a.p), f)), T: norm(add(a.T, scl(sub(b.T, a.T), f))), N: norm(add(a.N, scl(sub(b.N, a.N), f))), B: norm(add(a.B, scl(sub(b.B, a.B), f))), dy: y - y1 }; };
}
/** a point of a bent lathe: radius r at angle th, height y (frameAt from makeFrameAt), lifted along the axis */
export const lathePoint = (frameAt, r, th, y, lift = 0) => { const f = frameAt(y), c = Math.cos(th), s = Math.sin(th), L = lift + (f.dy > 0 ? f.dy : 0); return { p: add(add(f.p, scl(f.T, L)), add(scl(f.N, c * r), scl(f.B, s * r))), f }; };
export function latheSpine(B, prof, sp, M, rad, o = {}) {
  const frameAt = makeFrameAt(sp, o.up);
  return grid(B, prof.length - 1, M, (k, j) => {
    const P = prof[k], th = (j % M) / M * TAU, r = P.r * rad(k, th), q = lathePoint(frameAt, r, th, P.y, o.lift ? o.lift(k, th) : 0);
    return { p: q.p, part: P.part ?? 0, along: P.along ?? k / (prof.length - 1), thick: P.thick ?? 1, fs: P.fs ?? Math.max(0.02, r * 0.1), seed: o.seed ?? 0, u: j / M, v: k / (prof.length - 1) };
  }, { wrap: true, pole: [0, 1, 0] });
}
/** a profile through control points [r, y, part] resampled evenly by length into S + 1 points (Catmull-Rom); each knows its part and its share along */
export function profileOf(C, S) {
  const dense = [], n = C.length - 1, PER = 24, cat = (p0, p1, p2, p3, t) => { const t2 = t * t, t3 = t2 * t; return [0, 1].map((i) => 0.5 * (2 * p1[i] + (-p0[i] + p2[i]) * t + (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t2 + (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * t3)); };
  for (let s = 0; s < n; s++) for (let i = 0; i < PER; i++) { const t = i / PER, p = cat(C[Math.max(0, s - 1)], C[s], C[s + 1], C[Math.min(n, s + 2)], t); dense.push([Math.max(0, p[0]), p[1], t < 0.5 ? C[s][2] : C[s + 1][2]]); }
  dense.push([C[n][0], C[n][1], C[n][2]]);
  const L = [0]; for (let i = 1; i < dense.length; i++) L.push(L[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  const tot = L[L.length - 1], out = []; let j = 0;
  for (let k = 0; k <= S; k++) { const want = (k / S) * tot; while (j < L.length - 2 && L[j + 1] < want) j++; const f = clamp((want - L[j]) / Math.max(1e-9, L[j + 1] - L[j]), 0, 1), a = dense[j], b = dense[j + 1];
    out.push({ r: lerp(a[0], b[0], f), y: lerp(a[1], b[1], f), part: f < 0.5 ? a[2] : b[2], u: k / S }); }
  return out;
}

/**
 * THE SLAB: a sheet with a thickness, drawn from both sides and round its edge (opaque, front-sided: meshlet-safe). surf(k, j) -> { p, part, along, thick, seed, u, v, t (the slab's full
 * thickness at that point, m) }; o: { wrap (closed across, as a ring or a bowl), edges: which open borders get a strip ('rows' the k = 0 and k = S rows, 'cols' the j = 0 and j = M columns; default all open) }.
 * The mid-surface normal decides which face is the top. Returns { top, bottom }.
 */
export function slab(B, S, M, surf, o = {}) {
  const W = M + 1, R = [], P = [];
  for (let k = 0; k <= S; k++) for (let j = 0; j <= M; j++) { const r = surf(k, j); R.push(r); P.push(r.p); }
  const g = (k, j) => P[k * W + j], N = [];
  for (let k = 0; k <= S; k++) for (let j = 0; j <= M; j++) {
    const jm = o.wrap ? (j === 0 ? M - 1 : j - 1) : Math.max(0, j - 1), jp = o.wrap ? (j === M ? 1 : j + 1) : Math.min(M, j + 1), km = Math.max(0, k - 1), kp = Math.min(S, k + 1);
    let n = cross(sub(g(kp, j), g(km, j)), sub(g(k, jp), g(k, jm))); n = Math.hypot(...n) < 1e-14 ? (o.pole ?? [0, 1, 0]) : norm(n); N.push(n);
  }
  const off = (k, j, s) => { const i = k * W + j, h = (R[i].t ?? 0.02) * 0.5 * s; return add(P[i], scl(N[i], h)); };
  const top = grid(B, S, M, (k, j) => ({ ...R[k * W + j], p: off(k, j, 1), n: N[k * W + j], fs: R[k * W + j].fs ?? Math.max(0.02, (R[k * W + j].t ?? 0.02) * 4) }), { wrap: o.wrap });
  const bottom = grid(B, S, M, (k, j) => ({ ...R[k * W + j], p: off(k, j, -1), n: scl(N[k * W + j], -1), fs: R[k * W + j].fs ?? Math.max(0.02, (R[k * W + j].t ?? 0.02) * 4) }), { wrap: o.wrap, flip: true });
  /* the edge strips: one quad row joining top and bottom along an open border, normal pointing out of the sheet in its own plane */
  const strip = (cells) => {
    const v0 = B.pos.length / 3;
    for (const [k, j, out] of cells) { const i = k * W + j, r = R[i], n = norm(out); push(B, off(k, j, 1), n, { ...r, fs: Math.max(0.01, (r.t ?? 0.02) * 0.7) }); push(B, off(k, j, -1), n, { ...r, fs: Math.max(0.01, (r.t ?? 0.02) * 0.7) }); }
    for (let c = 0; c < cells.length - 1; c++) { const a = v0 + c * 2, pt = R[cells[c][0] * W + cells[c][1]].part ?? 0; if (cells[c][3]) { tri(B, a, a + 1, a + 2, pt); tri(B, a + 1, a + 3, a + 2, pt); } else { tri(B, a, a + 2, a + 1, pt); tri(B, a + 1, a + 2, a + 3, pt); } }
  };
  const E = o.edges ?? (o.wrap ? ['rows'] : ['rows', 'cols']);
  if (E.includes('rows')) for (const k of [0, S]) { const kk = k === 0 ? 1 : S - 1, cells = []; for (let j = 0; j <= M; j++) cells.push([k, j, sub(g(k, j), g(kk, j)), k === S]); strip(cells); }
  if (E.includes('cols') && !o.wrap) for (const j of [0, M]) { const jj = j === 0 ? 1 : M - 1, cells = []; for (let k = 0; k <= S; k++) cells.push([k, j, sub(g(k, j), g(k, jj)), j === 0]); strip(cells); }
  return { top, bottom };
}

/*
 * THE RIBBON: a petal, lobe, frond or ribbon as a slab along a spine. o: { spine (S + 1 points), side(k) -> the unit across at point k (else the frames' B), width(t) m, M (columns across),
 * cup (0..1, the cross-section's hollow), ribs (grooves along), ribDepth (share of the width), ruffle (edge waves, share of the width), ruffleN, edgeCurl (the edges roll back), endRuffle and
 * endN (waves across the far end: a fan's wavy rim; their height scales with their wavelength, so more waves stay as steep, never folded), endCurl (the far end rolls under), thick(t) m,
 * tOf(k), part(t, x), along(t), thin(t, x) -> the `thick` attribute (0 a skin the light comes through), seed, phase }. t runs 0..1 along, x -1..1 across. Returns slab()'s { top, bottom }.
 */
export function ribbon(B, o) {
  const sp = o.spine, S = sp.length - 1, M = o.M ?? 8, F = frames(sp, o.up), ph = o.phase ?? 0;
  /* the slab never thicker than its tightest bend allows (half the thickness under the fold's radius of curvature, amplitude x wavenumber^2): a thick sheet with fine folds would fold its inner face inside out */
  const tMax = (t, w) => { const kr = 2 * Math.PI * (o.ribs ?? 0) / Math.max(1e-4, w) * (o.ribTrue ? 1 : 0.5) /* ribTrue: the folds' own bend; without it half of it is counted, and a mesh fine enough to follow a tight fold turned a thick sheet inside out there */, ke = (o.endN ?? 5) * Math.PI * 2 / Math.max(1e-4, w), kap = (o.ribDepth ?? 0) * w * 0.5 * kr * kr + (o.endRuffle ?? 0) * w * 1.1 / (o.endN ?? 5) * Math.pow(t, 2.5) * ke * ke + (o.cup ?? 0) * 4 / Math.max(1e-4, w) * 0.5; return kap > 1e-6 ? 1.5 / kap : Infinity; };
  return slab(B, S, M, (k, j) => {
    const t = o.tOf ? o.tOf(k) : k / S, x = (j / M) * 2 - 1, f = F[k], side = o.side ? norm(o.side(k)) : f.B, n = norm(cross(side, f.T)), w = Math.max(1e-4, o.width(t)), ax = Math.abs(x);
    const off = (o.cup ?? 0) * w * 0.5 * x * x + (o.ribDepth ?? 0) * (o.ribEase ? o.ribEase(t) : 1) * w * 0.5 * Math.cos((o.ribs ?? 0) * Math.PI * x) * (1 - ax * ax) + (o.ruffle ?? 0) * w * 0.3 * Math.sin((o.ruffleN ?? 6) * Math.PI * t + ph + x * 2) * Math.pow(ax, 3) + (o.edgeCurl ?? 0) * w * 0.35 * Math.pow(ax, 6) + (o.endRuffle ?? 0) * w * 1.1 / (o.endN ?? 5) * Math.sin((o.endN ?? 5) * Math.PI * x + ph * 1.7) * Math.pow(t, 2.5) + (o.endCurl ?? 0) * w * 0.3 * Math.pow(t, 6);
    return { p: add(add(sp[k], scl(side, x * w * 0.5)), scl(n, off)), part: o.part ? o.part(t, x) : 0, along: o.along ? o.along(t) : t, thick: o.thin ? o.thin(t, x) : 0.3, seed: o.seed ?? 0, t: Math.min(o.thick ? o.thick(t) : w * 0.04, tMax(t, w)) * (o.edgeThin ? 1 - o.edgeThin * Math.pow(Math.max(ax, t), 10) : 1), fs: Math.max(0.01, w / Math.max(2, (o.ribs ?? 2))), u: j / M, v: t };
  }, { edges: ['rows', 'cols'] });
}

/** BEADS: a low sphere on each point; list [{ p, r, part, seed, along, thick, squash }], o.rings / o.segs per level */
/*
 * a bead that says which way it stands (b.n, out of the skin it sits on; b.sink, how deep its foot goes, in radii) is drawn as a DOME: round
 * seen from outside and open where it meets the skin, ten sides, 30 triangles where the five-sided ball took 20. along runs 1 at its top to 0 at its foot (the coat darkens the foot). Without b.n: the whole ball, as before
 */
function beadDome(B, b) {
  const n = norm(b.n), s = norm(Math.abs(n[1]) < 0.9 ? cross([0, 1, 0], n) : cross([1, 0, 0], n)), t = cross(n, s), G = 10, sq = b.squash ?? 1, v0 = B.pos.length / 3, rows = [[0, 1, 1, 1], [0.8, 0.6, 0.6, 0.62], [0.96, -Math.max(0.35, b.sink ?? 0.6), 0.06, 0]];   /* out, up, the normal's share of n, along */
  for (const [r, h, c, al] of rows) for (let j = 0; j <= G; j++) { const th = (j / G) * TAU, d = add(scl(s, Math.cos(th)), scl(t, Math.sin(th))), q = Math.sqrt(Math.max(0, 1 - c * c));
    push(B, add(b.p, add(scl(d, r * b.r), scl(n, h * b.r * (h > 0 ? sq : 1)))), norm(add(scl(d, q), scl(n, c))), { part: b.part ?? 0, seed: b.seed ?? 0, along: al, thick: b.thick ?? 0.6, fs: b.r, u: j / G, v: 1 - al }); }
  for (let k = 0; k < 2; k++) for (let j = 0; j < G; j++) { const a = v0 + k * (G + 1) + j, bb = a + 1, c = a + G + 1, e = c + 1; if (k > 0) tri(B, a, c, bb, b.part ?? 0); tri(B, bb, c, e, b.part ?? 0); }
}
export function beads(B, list, o = {}) {
  const R = Math.max(2, o.rings ?? 4), G = Math.max(3, o.segs ?? 6);
  for (const b of list) {
    if (b.n) { beadDome(B, b); continue; }
    const sq = b.squash ?? 1, v0 = B.pos.length / 3;
    for (let k = 0; k <= R; k++) { const ph = (k / R) * Math.PI, sy = Math.cos(ph), sr = Math.sin(ph);
      for (let j = 0; j <= G; j++) { const th = (j / G) * TAU, n = [sr * Math.cos(th), sy, sr * Math.sin(th)]; push(B, [b.p[0] + n[0] * b.r, b.p[1] + n[1] * b.r * sq, b.p[2] + n[2] * b.r], norm([n[0], n[1] / sq, n[2]]), { part: b.part ?? 0, seed: b.seed ?? 0, along: b.along ?? 1 - k / R, thick: b.thick ?? 0.6, fs: b.r, u: j / G, v: k / R }); } }
    for (let k = 0; k < R; k++) for (let j = 0; j < G; j++) { const a = v0 + k * (G + 1) + j, bb = a + 1, c = a + G + 1, d = c + 1; if (k > 0) tri(B, a, bb, c, b.part ?? 0); if (k < R - 1) tri(B, bb, d, c, b.part ?? 0); }
  }
}

/**
 * THE MOUND: a lumpy dome on the ground at c [x, y, z]; o: { rx, rz, h, lumps (0..1), scale (m, the lump size), rings, segs, part, seed, sink (how far the rim goes under the ground, m), lobes, lobeDepth, round (the dome's fullness), cone (0 a dome .. 1 a cone) }.
 * Its top is lumpy by fbm; its rim is lobed, so a colony's base reads as soft fused masses, not a cap.
 */
export function mound(B, o) {
  const S = o.rings ?? 10, M = o.segs ?? 24, c = o.c ?? [0, 0, 0], ph = (o.seed ?? 1) * 1.37, sc = 1 / Math.max(0.05, o.scale ?? 1), sink = o.sink ?? o.h * 0.15;
  return grid(B, S, M, (k, j) => {
    const u = k / S, th = (j % M) / M * TAU, lob = 1 + (o.lobeDepth ?? 0.2) * Math.sin(th * (o.lobes ?? 3) + ph) + 0.08 * Math.sin(th * 7 + ph * 2);
    const rr = Math.sin(u * Math.PI * 0.5) * lob, x0 = Math.cos(th) * rr * o.rx, z0 = Math.sin(th) * rr * o.rz;
    const dome = Math.cos(u * Math.PI * 0.5), n = fbm3(c[0] + x0 * sc * 0.9 + ph, dome * 1.7, c[2] + z0 * sc * 0.9 - ph, 3), y = o.h * lerp(Math.pow(dome, o.round ?? 0.8), 1 - rr / lob, o.cone ?? 0) * (1 + (o.lumps ?? 0.5) * n * 0.9) - sink * sstep(0.75, 1, u);
    return { p: [c[0] + x0 * (1 + (o.lumps ?? 0.5) * 0.12 * n), c[1] + Math.max(-sink, y), c[2] + z0 * (1 + (o.lumps ?? 0.5) * 0.12 * n)], part: o.part ?? 0, along: 1 - u, thick: o.thick ?? 1, fs: Math.max(0.05, (o.scale ?? 1) * 0.5), seed: o.seed01 ?? 0 };
  }, { wrap: true, flip: true, pole: [0, 1, 0] });
}

/**
 * THE FINISH: curvature (measured, object space, x the feature size, normalised so the 95th percentile bend is 1), occlusion and colour by the element's callback, the bounds and part counts.
 * colourOf(v, ctx) -> { c: [r, g, b] linear, o: occlusion 0..1 } with ctx = { part, along, seed, y, curv, x, z, thick }. parts: the part names by id.
 */
export function finish(B, colourOf, parts) {
  const nv = B.pos.length / 3, P32 = new Float32Array(B.pos), I = nv > 65535 ? new Uint32Array(B.idx) : new Uint16Array(B.idx), curv = new Float32Array(nv);
  { const G0 = buildSurfaceGraph(P32, new Uint32Array(B.idx), 1e-6), cw = vertexCurvature(G0, 1);
    for (let v = 0; v < nv; v++) curv[v] = cw[G0.remap[v]] * B.fs[v];
    /* normalised per part (a fringe of thin tubes must not flatten the body's folds): each part's 95th percentile bend is 1 */
    const byPart = new Map(); for (let v = 0; v < nv; v++) { const p = B.part[v]; if (!byPart.has(p)) byPart.set(p, []); if (Number.isFinite(curv[v])) byPart.get(p).push(Math.abs(curv[v])); }
    const Q = new Map(); for (const [p, a] of byPart) { a.sort((x, y) => x - y); Q.set(p, Math.max(1e-6, a[Math.floor(a.length * 0.95)] ?? 1)); }
    for (let v = 0; v < nv; v++) curv[v] = clamp(Number.isFinite(curv[v]) ? curv[v] / Q.get(B.part[v]) : 0, -1, 1); }
  const col = new Float32Array(nv * 3), occl = new Float32Array(nv);
  for (let v = 0; v < nv; v++) { const r = colourOf(v, { part: B.part[v], along: B.along[v], seed: B.seed[v], x: B.pos[v * 3], y: B.pos[v * 3 + 1], z: B.pos[v * 3 + 2], curv: curv[v], thick: B.thick[v] }); col.set(r.c, v * 3); occl[v] = clamp(r.o ?? 1, 0.05, 1); }
  let x0 = Infinity, x1 = -Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (let v = 0; v < nv; v++) { x0 = Math.min(x0, P32[v * 3]); x1 = Math.max(x1, P32[v * 3]); y1 = Math.max(y1, P32[v * 3 + 1]); z0 = Math.min(z0, P32[v * 3 + 2]); z1 = Math.max(z1, P32[v * 3 + 2]); }
  const pt = {}; for (const [id, n] of Object.entries(B.partTris)) pt[parts[id] ?? 'part ' + id] = (pt[parts[id] ?? 'part ' + id] ?? 0) + n;
  return { pos: P32, nrm: new Float32Array(B.nrm), col, uv: new Float32Array(B.uv), uvCharts: B.chart?.length === nv ? { chart: Int32Array.from(B.chart), st: Float32Array.from(B.st), n: B.charts } : null, curv, occl, along: new Float32Array(B.along), part: new Float32Array(B.part), seed: new Float32Array(B.seed), thick: new Float32Array(B.thick), idx: I,
    tris: B.idx.length / 3, parts: pt, size: [x1 - x0, y1, z1 - z0] };
}

/* the shared curvature shading of a colour: hollows toward the valley colour, ridges a little lighter */
export function curvShade(C, curv, valley, k = 0.7, ridgeK = 0.35) {
  const hol = Math.max(0, -curv), rid = Math.max(0, curv);
  let out = mix3(C, mix3(valley, C, 0.25), k * Math.pow(hol, 0.8) * 0.85);
  out = mix3(out, out.map((x) => Math.min(1, x * 1.35 + 0.01)), k * rid * ridgeK);
  return out;
}

/** knobs clamped to a schema ({ type: number | integer | color, default, min, max }) */
export function knobsOf(schema, k = {}) {
  const out = Object.fromEntries(Object.entries(schema).map(([key, d]) => [key, d.default]));
  for (const [key, d] of Object.entries(schema)) { const v = k[key]; if (v === undefined || v === null) continue; if (d.type === 'color') { if (/^#[0-9a-f]{6}$/i.test(v)) out[key] = v; continue; }
    let x = +v; if (!Number.isFinite(x)) continue; x = clamp(x, d.min, d.max); out[key] = d.type === 'integer' ? Math.round(x) : x; }
  return out;
}
export const num = (def, min, max, desc, plain, x = {}) => ({ type: 'number', default: def, min, max, desc, plain, ...x });
export const int = (def, min, max, desc, plain, x = {}) => ({ type: 'integer', default: def, min, max, desc, plain, ...x });
export const colr = (def, desc, plain) => ({ type: 'color', default: def, desc, plain });
