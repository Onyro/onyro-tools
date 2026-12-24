// Differential growth: a deterministic, seeded solver in plain JS. Runs in Node and the browser, no three.js, no GPU. The GPU port plan is in diffgrowth-gpu.md beside this file; the recipes (start shape + growth map + four dials + steps + palette) are data in diffgrowth-forms.js. import { growSurface, growCurve, meshHash } from './diffgrowth.js'; const m = growSurface({ start: { shape: 'sector', angle: 180, rings: 6 }, growth: { map: 'rim', power: 2 }, dials: { grow: 0.6 }, steps: 260, budget: { verts: 6000 }, seed: 3 }); m.positions, m.normals, m.indices, m.growDir (per-vertex unit tangent along the growth, for the shader's fine radial ridges), m.age (1 oldest.. 0 newest), m.coord (start-space u, v), m.stats One step: GROW (each edge's rest length grows by the growth map: start-space u and v, lobes, noise; with growth.margin only near the free rim, which is how fans, lichens and brackets grow, and growth.tangent sets how much the rim grows along itself against across it; a crowded vertex grows less, so pressure never forces a sheet through a fold), SPRING (edges pulled to their rest length, Jacobi averaged), REPEL (a spatial hash; vertices closer than the repel radius push apart, mesh neighbours excluded, so sheets fold instead of crossing), SMOOTH (Laplacian; rim vertices along the rim only), ANCHOR (pinned vertices pulled back to their start place; anchor.hold softly keeps the old middle on its start surface), then SPLIT (an edge past the split length, in rest or in fact, gets a midpoint; both triangles split) and, every few steps, FLIP (an edge flips when it evens the valences). Each move is clamped to a quarter of the repel radius so nothing tunnels through a neighbour. Splits stop at the vertex budget; the solver then settles for a few steps and stops (the step budget is the hard cap). Everything reads a seeded generator and walks arrays in index order, so the same recipe and seed give the same mesh, bit for bit (meshHash).
import { mulberry32Raw } from '../../attrs/noise.js';

export const DG_VERSION = 1;

export function rng(seed) {
  let s = (seed >>> 0) || 1;
  return mulberry32Raw(s);
}
const hash3 = (x, y, z, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177) ^ Math.imul(s, 2246822519); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const fade = (t) => t * t * (3 - 2 * t);
/** seeded value noise in 0..1 */
export function noise3(x, y, z, seed = 0) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = fade(x - ix), fy = fade(y - iy), fz = fade(z - iz);
  const l = (a, b, t) => a + (b - a) * t, h = (i, j, k) => hash3(ix + i, iy + j, iz + k, seed);
  return l(l(l(h(0, 0, 0), h(1, 0, 0), fx), l(h(0, 1, 0), h(1, 1, 0), fx), fy), l(l(h(0, 0, 1), h(1, 0, 1), fx), l(h(0, 1, 1), h(1, 1, 1), fx), fy), fz);
}
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth01 = (a, b, v) => { const t = clamp01((v - a) / (b - a || 1e-9)); return t * t * (3 - 2 * t); };

// ------------------------------------------------------------------------------------------------ the four dials and the growth map (data -> numbers)
export const DIAL_DEFAULTS = { grow: 0.5, repel: 0.5, smooth: 0.4, anchor: 1 };
function dialsOf(d = {}) {
  const D = { ...DIAL_DEFAULTS, ...d };
  return { D, rate: 0.03 * clamp01(D.grow) + 0.002, repelR: 0.75 + 0.6 * clamp01(D.repel), repelK: 0.15 + 0.45 * clamp01(D.repel), smoothK: 0.02 + 0.3 * clamp01(D.smooth), pinK: clamp01(D.anchor) };
}
/** growth rate 0..~2 at start-space coords (u 0 base .. 1 rim, v 0..1 across), from the recipe's growth map: { map: 'rim' | 'uniform', power, min, lobes, lobeAmp, along, noise, noiseScale }
 *  (the solver adds margin (hops from the free rim, an e-folding width), rimFrom (only rim vertices with start u above it count as the margin) and tangent (0..1)) */
export function growthAt(G, u, v, seed) {
  const map = G.map ?? 'rim', pw = G.power ?? 2, min = G.min ?? 0.04;
  let g = map === 'uniform' ? 1 : min + (1 - min) * Math.pow(clamp01(u), pw);
  if (G.along) g *= 1 - G.along + G.along * clamp01(v);
  if (G.lobes) g *= 1 + (G.lobeAmp ?? 0.4) * Math.cos(v * Math.PI * 2 * G.lobes + hash3(7, 1, 3, seed) * 6.2832);
  if (G.noise) { const s = G.noiseScale ?? 3; g *= 1 + G.noise * (2 * (G.polar ? noise3(u * s * Math.cos(v * 6.2832), u * s * Math.sin(v * 6.2832), 0.5, seed) : noise3(u * s, v * s * (G.noiseAspect ?? 2), 0.5, seed)) - 1); }
  return g < 0 ? 0 : g;
}
/** anchor weight 0..1 at start-space coords: { where: 'base' (u below radius) | 'chord' (a half-disc's straight edge: start-space distance u sin(pi v) below radius, for a bracket
 *  on a wall or trunk) | 'frame' (the start boundary) | 'none', radius, soft } */
function pinAt(A, u, v = 0.5) {
  if (!A || A.where === 'none' || A.where === 'frame') return 0;
  const r = A.radius ?? 0.2, s = A.soft ?? 0.5;
  return 1 - smooth01(r * (1 - s), r, A.where === 'chord' ? u * Math.sin(Math.PI * clamp01(v)) : u);
}

// ------------------------------------------------------------------------------------------------ start shapes
// A start shape is { P: [x,y,z...], C: [u,v,...], T: [a,b,c,...] (counter-clockwise seen from +z) }; plane 'xy' (stands up, +y) or 'xz' (lies flat, front face up).
function sector(o) {
  const ang = ((o.angle ?? 180) * Math.PI) / 180, k = o.rings ?? 6, closed = ang >= Math.PI * 2 - 1e-6, a0 = o.start != null ? (o.start * Math.PI) / 180 : (closed ? 0 : Math.PI / 2 - ang / 2);
  const P = [0, 0, 0], C = [0, 0.5], T = [], rings = [[0]];
  for (let j = 1; j <= k; j++) {
    const m = Math.max(closed ? 6 : 2, Math.round(ang * j * (o.density ?? 1))), ring = [], r = j / k;
    for (let i = 0; i < (closed ? m : m + 1); i++) { const t = i / m, th = a0 + t * ang; ring.push(P.length / 3); P.push(r * Math.cos(th), r * Math.sin(th), 0); C.push(r, t); }
    rings.push(ring);
  }
  const at = (ring, i) => ring[closed ? i % ring.length : i];
  for (let j = 1; j <= k; j++) {
    const a = rings[j - 1], b = rings[j], A = closed ? a.length : a.length - 1, B = closed ? b.length : b.length - 1;
    if (j === 1) { for (let i = 0; i < B; i++) T.push(0, at(b, i), at(b, i + 1)); continue; }
    let i = 0, q = 0;
    while (i < A || q < B) {
      if (q < B && (i >= A || (q + 1) / B <= (i + 1) / A)) { T.push(at(a, i), at(b, q), at(b, q + 1)); q++; }
      else { T.push(at(a, i), at(b, q), at(a, i + 1)); i++; }
    }
  }
  return { P, C, T };
}
function strip(o) {
  const nx = o.nx ?? 24, ny = o.ny ?? 4, W = o.width ?? 4, H = o.height ?? 1, tp = o.taper ?? 0, P = [], C = [], T = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const v = i / nx, u = j / ny, h = H * (1 - tp * (2 * v - 1) * (2 * v - 1));
    P.push((v - 0.5) * W, u * h, 0); C.push(u, v);
  }
  const id = (i, j) => j * (nx + 1) + i;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = id(i, j), b = id(i + 1, j), c = id(i + 1, j + 1), d = id(i, j + 1);
    if (j % 2) T.push(a, b, d, b, c, d); else T.push(a, b, c, a, c, d);
  }
  return { P, C, T };
}
const SHAPES = { sector, strip };
function startOf(o, rnd) {
  const S = SHAPES[o.shape ?? 'sector'](o), n = S.P.length / 3, cup = o.cup ?? 0, jit = o.jitter ?? 0.02, e = 1 / Math.max(1, o.rings ?? o.ny ?? 4);
  for (let i = 0; i < n; i++) {
    const x = S.P[i * 3], y = S.P[i * 3 + 1], r2 = x * x + y * y;
    S.P[i * 3 + 2] = -cup * r2 + (rnd() * 2 - 1) * jit * e;
    if (o.plane === 'xz') { const yy = S.P[i * 3 + 1], zz = S.P[i * 3 + 2]; S.P[i * 3 + 1] = zz; S.P[i * 3 + 2] = -yy; }
  }
  return S;
}

// ------------------------------------------------------------------------------------------------ spatial hash (counting sort into a power-of-two table; deterministic order)
function makeGrid(cap) {
  let size = 1; while (size < cap * 2) size <<= 1;
  return { size, mask: size - 1, start: new Int32Array(size + 1), items: new Int32Array(cap), cellOf: new Int32Array(cap), q: new Int32Array(27) };
}
const cellHash = (x, y, z, mask) => ((Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) >>> 0) & mask;
function fillGrid(g, P, n, h) {
  const st = g.start; st.fill(0);
  for (let i = 0; i < n; i++) { const c = cellHash(Math.floor(P[i * 3] / h), Math.floor(P[i * 3 + 1] / h), Math.floor(P[i * 3 + 2] / h), g.mask); g.cellOf[i] = c; st[c + 1]++; }
  for (let c = 0; c < g.size; c++) st[c + 1] += st[c];
  const fill = new Int32Array(g.size); for (let i = 0; i < n; i++) { const c = g.cellOf[i]; g.items[st[c] + fill[c]++] = i; }
}
/** the distinct buckets around a point (hash collisions would otherwise visit a bucket twice) */
function bucketsAround(g, x, y, z, h) {
  const cx = Math.floor(x / h), cy = Math.floor(y / h), cz = Math.floor(z / h), q = g.q; let nq = 0;
  for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const c = cellHash(cx + dx, cy + dy, cz + dz, g.mask); let dup = false; for (let k = 0; k < nq; k++) if (q[k] === c) { dup = true; break; } if (!dup) q[nq++] = c;
  }
  return nq;
}

// ------------------------------------------------------------------------------------------------ surfaces
/**
 * Grow a triangle-mesh sheet. recipe: { start, growth, anchor, dials, steps, budget: { verts }, split (edge length that splits, start-shape units), flipEvery, settle, seed, thicken, size }.
 * Returns a frozen mesh (see freezeSurface). Pure: no globals, no clock in the result (stats.ms is the only wall-clock number and is left out of meshHash).
 */
export function growSurface(recipe, opts = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  // a closed start (a full disc: caps, cushions) wraps its v: midpoints across the seam average round the circle and the growth noise is read in the plane, so no seam shows
  const R = recipe, seed = (opts.seed ?? R.seed ?? 1) >>> 0, rnd = rng(seed * 2654435761 + 17), ring = (R.start?.shape ?? 'sector') === 'sector' && (R.start?.angle ?? 180) >= 360, G = ring ? { ...R.growth, polar: true } : (R.growth ?? {}), AN = R.anchor ?? { where: 'base', radius: 0.2 };
  const midV = (a, b) => (ring && Math.abs(a - b) > 0.5 ? ((a + b + 1) / 2) % 1 : (a + b) / 2);
  const K = dialsOf(R.dials), steps = R.steps ?? 200, outVerts = R.budget?.verts ?? 6000, cap = Math.max(16, Math.floor(outVerts / (R.thicken ? 2 : 1)));
  const S = startOf(R.start ?? {}, rnd);
  let split = 1, H = 1, maxMove = 0.25;
  // vertex arrays sized to the budget (no reallocation)
  const P = new Float64Array(cap * 3), A = new Float64Array(cap * 3), Cc = new Float64Array(cap * 2), pin = new Float64Array(cap), gr = new Float64Array(cap), born = new Int32Array(cap), bnd = new Uint8Array(cap);
  const D = new Float64Array(cap * 3), SP = new Float64Array(cap * 3), cnt = new Float64Array(cap), LS = new Float64Array(cap * 3), LC = new Float64Array(cap), nbr = [];
  const ecap = cap * 3 + 16, EA = new Int32Array(ecap), EB = new Int32Array(ecap), ER = new Float64Array(ecap), ET0 = new Int32Array(ecap), ET1 = new Int32Array(ecap), tcap = cap * 2 + 16, T = new Int32Array(tcap * 3);
  const emap = new Map(), key = (a, b) => (a < b ? a * 1048576 + b : b * 1048576 + a);
  let n = 0, ne = 0, nt = 0, splits = 0, flips = 0, stepsRun = 0, budgetAt = -1;
  const addV = (x, y, z, u, v, b) => { const i = n++; P[i * 3] = A[i * 3] = x; P[i * 3 + 1] = A[i * 3 + 1] = y; P[i * 3 + 2] = A[i * 3 + 2] = z; Cc[i * 2] = u; Cc[i * 2 + 1] = v; born[i] = b; gr[i] = growthAt(G, u, v, seed); pin[i] = pinAt(AN, u, v); nbr.push([]); return i; };
  const dist = (a, b) => Math.hypot(P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2]);
  const edgeOf = (a, b) => emap.get(key(a, b)) ?? -1;
  const addE = (a, b, rest) => { const e = ne++; EA[e] = a; EB[e] = b; ER[e] = rest; ET0[e] = -1; ET1[e] = -1; emap.set(key(a, b), e); nbr[a].push(b); nbr[b].push(a); return e; };
  const eAddT = (e, t) => { if (ET0[e] < 0) ET0[e] = t; else ET1[e] = t; };
  const eSwapT = (e, from, to) => { if (ET0[e] === from) ET0[e] = to; else if (ET1[e] === from) ET1[e] = to; };
  const setT = (t, a, b, c) => { T[t * 3] = a; T[t * 3 + 1] = b; T[t * 3 + 2] = c; };
  const swapN = (i, from, to) => { const l = nbr[i], k = l.indexOf(from); if (k >= 0) l[k] = to; };
  const dropN = (i, x) => { const l = nbr[i], k = l.indexOf(x); if (k >= 0) l.splice(k, 1); };

  for (let i = 0; i < S.P.length / 3; i++) addV(S.P[i * 3], S.P[i * 3 + 1], S.P[i * 3 + 2], S.C[i * 2], S.C[i * 2 + 1], 0);
  for (let t = 0; t < S.T.length / 3; t++) {
    const a = S.T[t * 3], b = S.T[t * 3 + 1], c = S.T[t * 3 + 2], ti = nt++; setT(ti, a, b, c);
    for (const [p, q] of [[a, b], [b, c], [c, a]]) { let e = edgeOf(p, q); if (e < 0) e = addE(p, q, dist(p, q)); eAddT(e, ti); }
  }
  for (let e = 0; e < ne; e++) if (ET1[e] < 0) { bnd[EA[e]] = 1; bnd[EB[e]] = 1; }
  if (AN.where === 'frame') for (let i = 0; i < n; i++) if (bnd[i]) pin[i] = 1;
  // the split length from the start mesh's own mean edge; the repel radius and the move clamp follow it
  let e0 = 0; for (let e = 0; e < ne; e++) e0 += ER[e]; e0 /= ne || 1;
  split = (R.split ?? 1.35) * e0; H = split * K.repelR; maxMove = H * 0.25;

  const triNormal = (t, out) => {
    const a = T[t * 3] * 3, b = T[t * 3 + 1] * 3, c = T[t * 3 + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    out[0] = uy * vz - uz * vy; out[1] = uz * vx - ux * vz; out[2] = ux * vy - uy * vx; return out;
  };
  const nrm = [0, 0, 0], nrm2 = [0, 0, 0];

  function splitEdge(e, step) {
    const a = EA[e], b = EB[e], ts = [ET0[e], ET1[e]].filter((t) => t >= 0), rest = ER[e] * 0.5;
    const isB = ts.length === 1;
    // the new vertex: the midpoint, nudged off the sheet a little (so a flat start can buckle out of its plane)
    triNormal(ts[0], nrm); const nl = Math.hypot(nrm[0], nrm[1], nrm[2]) || 1, j = (rnd() * 2 - 1) * (R.start?.jitter ?? 0.02) * rest;
    const m = addV((P[a * 3] + P[b * 3]) / 2 + (nrm[0] / nl) * j, (P[a * 3 + 1] + P[b * 3 + 1]) / 2 + (nrm[1] / nl) * j, (P[a * 3 + 2] + P[b * 3 + 2]) / 2 + (nrm[2] / nl) * j, (Cc[a * 2] + Cc[b * 2]) / 2, midV(Cc[a * 2 + 1], Cc[b * 2 + 1]), step);
    A[m * 3] = (A[a * 3] + A[b * 3]) / 2; A[m * 3 + 1] = (A[a * 3 + 1] + A[b * 3 + 1]) / 2; A[m * 3 + 2] = (A[a * 3 + 2] + A[b * 3 + 2]) / 2;
    if (AN.where === 'frame') pin[m] = isB ? Math.min(pin[a], pin[b]) : 0;
    bnd[m] = isB ? 1 : 0;
    // the edge a-b becomes a-m, a new edge m-b
    emap.delete(key(a, b)); EB[e] = m; ER[e] = rest; ET0[e] = -1; ET1[e] = -1; emap.set(key(a, m), e); swapN(a, b, m); swapN(b, a, m); nbr[m].push(a);
    const e2 = ne++; EA[e2] = m; EB[e2] = b; ER[e2] = rest; ET0[e2] = -1; ET1[e2] = -1; emap.set(key(m, b), e2); nbr[m].push(b);
    for (const t of ts) {
      const x = T[t * 3], y = T[t * 3 + 1], z = T[t * 3 + 2];
      let p, q, r; if ((x === a && y === b) || (x === b && y === a)) { p = x; q = y; r = z; } else if ((y === a && z === b) || (y === b && z === a)) { p = y; q = z; r = x; } else { p = z; q = x; r = y; }
      const t2 = nt++; setT(t, p, m, r); setT(t2, m, q, r);
      const eqr = edgeOf(q, r); eSwapT(eqr, t, t2);
      const emr = addE(m, r, dist(m, r)); eAddT(emr, t); eAddT(emr, t2);
      if (p === a) { eAddT(e, t); eAddT(e2, t2); } else { eAddT(e2, t); eAddT(e, t2); }
    }
    splits++;
  }

  function flipPass() {
    const ta = (i) => (bnd[i] ? 4 : 6);
    for (let e = 0; e < ne; e++) {
      const t1 = ET0[e], t2 = ET1[e]; if (t1 < 0 || t2 < 0) continue;
      const a = EA[e], b = EB[e];
      const third = (t, u, w) => { for (let k = 0; k < 3; k++) { const v = T[t * 3 + k]; if (v !== u && v !== w) return v; } return -1; };
      const c = third(t1, a, b), d = third(t2, a, b); if (c < 0 || d < 0 || c === d || edgeOf(c, d) >= 0) continue;
      const va = nbr[a].length, vb = nbr[b].length, vc = nbr[c].length, vd = nbr[d].length;
      if (va <= 3 || vb <= 3) continue;
      const before = (va - ta(a)) ** 2 + (vb - ta(b)) ** 2 + (vc - ta(c)) ** 2 + (vd - ta(d)) ** 2, after = (va - 1 - ta(a)) ** 2 + (vb - 1 - ta(b)) ** 2 + (vc + 1 - ta(c)) ** 2 + (vd + 1 - ta(d)) ** 2;
      if (after >= before) continue;
      // which way round: t1 holds a->b, so the quad runs a, d, b, c; the new triangles are (a, d, c) and (d, b, c)
      let A0 = a, B0 = b, C0 = c, D0 = d, T1 = t1, T2 = t2;
      const hasDir = (t, u, w) => (T[t * 3] === u && T[t * 3 + 1] === w) || (T[t * 3 + 1] === u && T[t * 3 + 2] === w) || (T[t * 3 + 2] === u && T[t * 3] === w);
      if (!hasDir(t1, a, b)) { A0 = b; B0 = a; }
      triNormal(T1, nrm); triNormal(T2, nrm2); const ox = nrm[0] + nrm2[0], oy = nrm[1] + nrm2[1], oz = nrm[2] + nrm2[2];
      const ax = P[A0 * 3], ay = P[A0 * 3 + 1], az = P[A0 * 3 + 2], bx = P[B0 * 3], by = P[B0 * 3 + 1], bz = P[B0 * 3 + 2], cx = P[C0 * 3], cy = P[C0 * 3 + 1], cz = P[C0 * 3 + 2], dx = P[D0 * 3], dy = P[D0 * 3 + 1], dz = P[D0 * 3 + 2];
      const n1 = [(dy - ay) * (cz - az) - (dz - az) * (cy - ay), (dz - az) * (cx - ax) - (dx - ax) * (cz - az), (dx - ax) * (cy - ay) - (dy - ay) * (cx - ax)];
      const n2 = [(by - dy) * (cz - dz) - (bz - dz) * (cy - dy), (bz - dz) * (cx - dx) - (bx - dx) * (cz - dz), (bx - dx) * (cy - dy) - (by - dy) * (cx - dx)];
      const l1 = Math.hypot(...n1), l2 = Math.hypot(...n2), lo = Math.hypot(ox, oy, oz); if (l1 < 1e-12 || l2 < 1e-12 || lo < 1e-12) continue;
      if ((n1[0] * ox + n1[1] * oy + n1[2] * oz) / (l1 * lo) < 0.5 || (n2[0] * ox + n2[1] * oy + n2[2] * oz) / (l2 * lo) < 0.5 || (n1[0] * n2[0] + n1[1] * n2[1] + n1[2] * n2[2]) / (l1 * l2) < 0.5) continue;
      if (Math.hypot(cx - dx, cy - dy, cz - dz) > split) continue;
      setT(T1, A0, D0, C0); setT(T2, D0, B0, C0);
      eSwapT(edgeOf(A0, D0), T2, T1); eSwapT(edgeOf(B0, C0), T1, T2);
      emap.delete(key(A0, B0)); EA[e] = C0; EB[e] = D0; ER[e] = Math.hypot(cx - dx, cy - dy, cz - dz); ET0[e] = T1; ET1[e] = T2; emap.set(key(C0, D0), e);
      dropN(A0, B0); dropN(B0, A0); nbr[C0].push(D0); nbr[D0].push(C0); flips++;
    }
  }

  const grid = makeGrid(cap), settle = R.settle ?? 24, flipEvery = R.flipEvery ?? 3, stretch = R.stretch ?? 1.3, crowd = R.crowd ?? 1.5, PR = new Float64Array(cap), band = G.margin ?? 0, rimU = G.rimFrom ?? 0, tangent = G.tangent ?? 1, hop = new Int32Array(cap), queue = new Int32Array(cap);
  const holdK = (AN.hold ?? 0) * K.pinK, holdP = AN.holdPower ?? 2, flatXZ = R.start?.plane === 'xz';
  let settleLeft = -1;
  for (let step = 1; step <= steps; step++) {
    stepsRun = step;
    const growing = settleLeft < 0;
    // MARGIN: hops from the free rim (a breadth-first walk from the unpinned boundary); material left behind by the advancing edge stops growing, as fans, lichens and brackets do
    if (growing && band > 0) {
      hop.fill(-1, 0, n); let qh = 0, qt = 0;
      for (let i = 0; i < n; i++) if (bnd[i] && pin[i] < 0.5 && Cc[i * 2] >= rimU) { hop[i] = 0; queue[qt++] = i; }
      while (qh < qt) { const i = queue[qh++], l = nbr[i]; for (let k = 0; k < l.length; k++) { const j = l[k]; if (hop[j] < 0) { hop[j] = hop[i] + 1; queue[qt++] = j; } } }
    }
    // GROW (a crowded vertex grows less: pressure, the overlap of its repel contacts last step, stalls growth, so nothing is forced through a fold)
    if (growing) for (let e = 0; e < ne; e++) {
      const a = EA[e], b = EB[e], s = 1 - (PR[a] + PR[b]) / (2 * crowd); if (s <= 0) continue;
      // an edge along the rim (both ends the same hops from it) grows by the tangent dial, one across the rim fully: below 1 the form spreads more than it frills
      const mg = band > 0 ? Math.exp(-((hop[a] < 0 ? 1e3 : hop[a]) + (hop[b] < 0 ? 1e3 : hop[b])) / (2 * band)) * (hop[a] === hop[b] ? tangent : 1) : 1;
      ER[e] *= 1 + K.rate * 0.5 * (gr[a] + gr[b]) * Math.min(1, s) * mg;
    }
    PR.fill(0, 0, n);
    D.fill(0, 0, n * 3); SP.fill(0, 0, n * 3); cnt.fill(0, 0, n); LS.fill(0, 0, n * 3); LC.fill(0, 0, n);
    // SPRING and the Laplacian sums (rim vertices smooth along the rim only)
    for (let e = 0; e < ne; e++) {
      const a = EA[e], b = EB[e], dx = P[b * 3] - P[a * 3], dy = P[b * 3 + 1] - P[a * 3 + 1], dz = P[b * 3 + 2] - P[a * 3 + 2], L = Math.hypot(dx, dy, dz) || 1e-12, c = ((L - ER[e]) / L) * 0.5;
      SP[a * 3] += c * dx; SP[a * 3 + 1] += c * dy; SP[a * 3 + 2] += c * dz; SP[b * 3] -= c * dx; SP[b * 3 + 1] -= c * dy; SP[b * 3 + 2] -= c * dz; cnt[a]++; cnt[b]++;
      const isB = ET1[e] < 0;
      if (!bnd[a] || isB) { LS[a * 3] += P[b * 3]; LS[a * 3 + 1] += P[b * 3 + 1]; LS[a * 3 + 2] += P[b * 3 + 2]; LC[a]++; }
      if (!bnd[b] || isB) { LS[b * 3] += P[a * 3]; LS[b * 3 + 1] += P[a * 3 + 1]; LS[b * 3 + 2] += P[a * 3 + 2]; LC[b]++; }
    }
    // REPEL (pairs i < j, mesh neighbours left to the springs)
    fillGrid(grid, P, n, H);
    const H2 = H * H;
    for (let i = 0; i < n; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], nq = bucketsAround(grid, x, y, z, H), ni = nbr[i];
      for (let k = 0; k < nq; k++) {
        const c = grid.q[k];
        for (let s = grid.start[c], s1 = grid.start[c + 1]; s < s1; s++) {
          const j = grid.items[s]; if (j <= i) continue;
          const dx = P[j * 3] - x, dy = P[j * 3 + 1] - y, dz = P[j * 3 + 2] - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 >= H2 || d2 < 1e-24) continue;
          if (ni.includes(j)) continue;
          const d = Math.sqrt(d2), f = (K.repelK * (H - d) * 0.5) / d, o = (H - d) / H;
          D[i * 3] -= f * dx; D[i * 3 + 1] -= f * dy; D[i * 3 + 2] -= f * dz; D[j * 3] += f * dx; D[j * 3 + 1] += f * dy; D[j * 3 + 2] += f * dz; PR[i] += o; PR[j] += o;
        }
      }
    }
    // integrate, clamp, ANCHOR
    for (let i = 0; i < n; i++) {
      const c = cnt[i] || 1, lc = LC[i];
      let dx = D[i * 3] + SP[i * 3] / c, dy = D[i * 3 + 1] + SP[i * 3 + 1] / c, dz = D[i * 3 + 2] + SP[i * 3 + 2] / c;
      if (lc) { dx += K.smoothK * (LS[i * 3] / lc - P[i * 3]); dy += K.smoothK * (LS[i * 3 + 1] / lc - P[i * 3 + 1]); dz += K.smoothK * (LS[i * 3 + 2] / lc - P[i * 3 + 2]); }
      const L = Math.hypot(dx, dy, dz); if (L > maxMove) { const s = maxMove / L; dx *= s; dy *= s; dz *= s; }
      let x = P[i * 3] + dx, y = P[i * 3 + 1] + dy, z = P[i * 3 + 2] + dz; const w = pin[i] * K.pinK;
      if (w > 0) { x += (A[i * 3] - x) * w; y += (A[i * 3 + 1] - y) * w; z += (A[i * 3 + 2] - z) * w; }
      // HOLD: a soft pull back onto the start surface (across it only), strongest at the base and gone at the rim, so a fan stays a fan and only its edge frills
      if (holdK > 0) { const hw = holdK * Math.pow(1 - Math.min(1, Cc[i * 2]), holdP); if (flatXZ) y += (A[i * 3 + 1] - y) * hw; else z += (A[i * 3 + 2] - z) * hw; }
      P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z;
    }
    // SPLIT (edges made in this pass wait for the next)
    if (growing) {
      const ne0 = ne;
      for (let e = 0; e < ne0; e++) {
        if (ER[e] <= split && dist(EA[e], EB[e]) <= split * stretch) continue;
        if (n + 1 > cap || nt + 2 > tcap || ne + 3 > ecap) { settleLeft = settle; budgetAt = step; break; }
        splitEdge(e, step);
      }
    } else if (--settleLeft <= 0) break;
    if (flipEvery && step % flipEvery === 0) flipPass();
  }

  const raw = { n, nt, P, T, Cc, born, bnd, stepsRun, steps, splits, flips, budgetAt, split, repelR: H, seed };
  const mesh = freezeSurface(raw, R);
  mesh.stats.ms = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0);
  return Object.freeze(mesh);
}

/**
 * Freeze a grown sheet: scale to recipe.size (largest distance from the anchor point, the origin), area-weighted normals, the growth direction (the surface tangent along which the start-space u rises:
 * the lines fine ridges follow), age, start-space coords, then an optional thickness (recipe.thicken: { base, rim } metres) as a back sheet stitched along the open rim.
 */
export function freezeSurface(raw, R = {}) {
  const { n, nt, P, T, Cc, born, stepsRun } = raw;
  let far = 1e-9; for (let i = 0; i < n; i++) far = Math.max(far, Math.hypot(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]));
  const sc = (R.size ?? 1) / far, th = R.thicken, nOut = th ? n * 2 : n;
  const pos = new Float32Array(nOut * 3), nor = new Float32Array(nOut * 3), dir = new Float32Array(nOut * 3), age = new Float32Array(nOut), crd = new Float32Array(nOut * 2);
  const N = new Float64Array(n * 3), Q = new Float64Array(n * 3);
  for (let i = 0; i < n * 3; i++) Q[i] = P[i] * sc;
  for (let t = 0; t < nt; t++) {
    const a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2], ux = Q[b * 3] - Q[a * 3], uy = Q[b * 3 + 1] - Q[a * 3 + 1], uz = Q[b * 3 + 2] - Q[a * 3 + 2], vx = Q[c * 3] - Q[a * 3], vy = Q[c * 3 + 1] - Q[a * 3 + 1], vz = Q[c * 3 + 2] - Q[a * 3 + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const v of [a, b, c]) { N[v * 3] += nx; N[v * 3 + 1] += ny; N[v * 3 + 2] += nz; }
  }
  // growth direction: the way the material grew, from the gradients of its birth step (smoothed) and of its start-space u, each sum over edges of (s_j - s_i)(p_j - p_i), in the tangent plane
  const last = Math.max(1, stepsRun), E = [], seen = new Set();
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) { const a = T[t * 3 + k], b = T[t * 3 + ((k + 1) % 3)], kk = a < b ? a * 1048576 + b : b * 1048576 + a; if (!seen.has(kk)) { seen.add(kk); E.push(a, b); } }
  let S = Float64Array.from({ length: n }, (_, i) => born[i] / last);
  for (let it = 0; it < 6; it++) { const sum = new Float64Array(n), c = new Float64Array(n); for (let k = 0; k < E.length; k += 2) { const a = E[k], b = E[k + 1]; sum[a] += S[b]; sum[b] += S[a]; c[a]++; c[b]++; } S = S.map((s, i) => (c[i] ? 0.5 * s + 0.5 * (sum[i] / c[i]) : s)); }
  const GA = new Float64Array(n * 3), GU = new Float64Array(n * 3);
  for (let k = 0; k < E.length; k += 2) {
    const a = E[k], b = E[k + 1], ds = S[b] - S[a], du = Cc[b * 2] - Cc[a * 2], dx = Q[b * 3] - Q[a * 3], dy = Q[b * 3 + 1] - Q[a * 3 + 1], dz = Q[b * 3 + 2] - Q[a * 3 + 2];
    for (const v of [a, b]) { GA[v * 3] += ds * dx; GA[v * 3 + 1] += ds * dy; GA[v * 3 + 2] += ds * dz; GU[v * 3] += du * dx; GU[v * 3 + 1] += du * dy; GU[v * 3 + 2] += du * dz; }
  }
  const GD = new Float64Array(n * 3);
  for (let i = 0; i < n; i++) { const la = Math.hypot(GA[i * 3], GA[i * 3 + 1], GA[i * 3 + 2]), lu = Math.hypot(GU[i * 3], GU[i * 3 + 1], GU[i * 3 + 2]); for (let k = 0; k < 3; k++) GD[i * 3 + k] = (la > 1e-12 ? GA[i * 3 + k] / la : 0) + (lu > 1e-12 ? GU[i * 3 + k] / lu : 0); }
  for (let i = 0; i < n; i++) {
    let nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2]; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    let gx = GD[i * 3], gy = GD[i * 3 + 1], gz = GD[i * 3 + 2]; const dn = gx * nx + gy * ny + gz * nz; gx -= dn * nx; gy -= dn * ny; gz -= dn * nz;
    let gl = Math.hypot(gx, gy, gz);
    if (gl < 1e-12) { gx = Q[i * 3]; gy = Q[i * 3 + 1]; gz = Q[i * 3 + 2]; const d2 = gx * nx + gy * ny + gz * nz; gx -= d2 * nx; gy -= d2 * ny; gz -= d2 * nz; gl = Math.hypot(gx, gy, gz) || 1; }
    pos.set([Q[i * 3], Q[i * 3 + 1], Q[i * 3 + 2]], i * 3); nor.set([nx, ny, nz], i * 3); dir.set([gx / gl, gy / gl, gz / gl], i * 3);
    age[i] = 1 - born[i] / last; crd[i * 2] = Cc[i * 2]; crd[i * 2 + 1] = Cc[i * 2 + 1];
  }
  let idx;
  if (th) {
    const base = th.base ?? 0.01, rim = th.rim ?? base * 0.2, reach = Math.max(base, rim) * 2.5, g = makeGrid(n);
    fillGrid(g, Q, n, reach);
    for (let i = 0; i < n; i++) {
      // the room behind this vertex: the nearest vertex of another fold inside a 60-degree cone round -normal; the thickness keeps under 45% of it, so folds never pass through
      const u = Cc[i * 2], j = n + i, x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], nx = nor[i * 3], ny = nor[i * 3 + 1], nz = nor[i * 3 + 2], nq = bucketsAround(g, x, y, z, reach);
      let room = Infinity;
      for (let k = 0; k < nq; k++) { const c = g.q[k]; for (let s = g.start[c], s1 = g.start[c + 1]; s < s1; s++) {
        const o = g.items[s]; if (o === i) continue; const vx = Q[o * 3] - x, vy = Q[o * 3 + 1] - y, vz = Q[o * 3 + 2] - z, L = Math.hypot(vx, vy, vz);
        if (L < room && -(vx * nx + vy * ny + vz * nz) > 0.5 * L) room = L;
      } }
      const d = Math.min(base + (rim - base) * Math.pow(clamp01(u), th.power ?? 0.7), 0.45 * room);
      pos.set([pos[i * 3] - nor[i * 3] * d, pos[i * 3 + 1] - nor[i * 3 + 1] * d, pos[i * 3 + 2] - nor[i * 3 + 2] * d], j * 3);
      nor.set([-nor[i * 3], -nor[i * 3 + 1], -nor[i * 3 + 2]], j * 3); dir.set(dir.subarray(i * 3, i * 3 + 3), j * 3); age[j] = age[i]; crd[j * 2] = crd[i * 2]; crd[j * 2 + 1] = crd[i * 2 + 1];
    }
    // open-rim directed edges (p -> q in their one triangle): the wall is (q, p, p') and (q, p', q')
    const dirE = new Map();
    for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) { const a = T[t * 3 + k], b = T[t * 3 + ((k + 1) % 3)], kk = a < b ? a * 1048576 + b : b * 1048576 + a; dirE.set(kk, dirE.has(kk) ? null : [a, b]); }
    const wall = []; for (const v of dirE.values()) if (v) { const [p, q] = v; wall.push(q, p, p + n, q, p + n, q + n); }
    idx = new Uint32Array(nt * 6 + wall.length);
    for (let t = 0; t < nt; t++) { idx[t * 3] = T[t * 3]; idx[t * 3 + 1] = T[t * 3 + 1]; idx[t * 3 + 2] = T[t * 3 + 2]; idx[(nt + t) * 3] = T[t * 3] + n; idx[(nt + t) * 3 + 1] = T[t * 3 + 2] + n; idx[(nt + t) * 3 + 2] = T[t * 3 + 1] + n; }
    idx.set(wall, nt * 6);
  } else idx = Uint32Array.from(T.subarray(0, nt * 3));
  const indices = nOut < 65536 ? Uint16Array.from(idx) : idx;
  const bb = boundsOf(pos);
  return { kind: 'surface', version: DG_VERSION, positions: pos, normals: nor, growDir: dir, age, coord: crd, indices, bounds: bb,
    stats: { verts: nOut, tris: indices.length / 3, sheetVerts: n, steps: stepsRun, stepBudget: raw.steps, budgetAt: raw.budgetAt, splits: raw.splits, flips: raw.flips, scale: sc, seed: raw.seed } };
}

// ------------------------------------------------------------------------------------------------ curves (2D or 3D polylines)
/**
 * Grow a polyline. recipe: { start: { shape: 'circle' | 'line', radius, count, from, to }, growth (u = position along 0..1 for a line; noise over the start place for a circle), dials, steps,
 * budget: { verts }, planar (keep z at 0), anchor: { where: 'ends' | 'none' }, split, seed, size }. Returns { kind: 'curve', closed, positions, growDir (tangent), age, coord, stats }.
 */
export function growCurve(recipe, opts = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const R = recipe, seed = (opts.seed ?? R.seed ?? 1) >>> 0, rnd = rng(seed * 2654435761 + 29), G = R.growth ?? { map: 'uniform' }, K = dialsOf(R.dials), st = R.start ?? {}, cap = R.budget?.verts ?? 2000, steps = R.steps ?? 300;
  const closed = (st.shape ?? 'circle') === 'circle', cnt0 = st.count ?? 24, planar = R.planar !== false;
  let P = [], C = [], born = [];
  for (let i = 0; i < cnt0; i++) {
    if (closed) { const th = (i / cnt0) * Math.PI * 2, r = st.radius ?? 1; P.push(r * Math.cos(th) + (rnd() - 0.5) * 0.02 * r, r * Math.sin(th) + (rnd() - 0.5) * 0.02 * r, planar ? 0 : (rnd() - 0.5) * 0.02 * r); C.push(i / cnt0); }
    else { const f = st.from ?? [-1, 0, 0], to = st.to ?? [1, 0, 0], t = i / (cnt0 - 1); P.push(f[0] + (to[0] - f[0]) * t + (rnd() - 0.5) * 0.01, f[1] + (to[1] - f[1]) * t + (rnd() - 0.5) * 0.01, planar ? 0 : f[2] + (to[2] - f[2]) * t + (rnd() - 0.5) * 0.01); C.push(t); }
    born.push(0);
  }
  const len0 = closed ? 2 * Math.PI * (st.radius ?? 1) / cnt0 : Math.hypot(...[0, 1, 2].map((k) => (st.to ?? [1, 0, 0])[k] - (st.from ?? [-1, 0, 0])[k])) / (cnt0 - 1);
  const split = (R.split ?? 1.4) * len0, H = split * K.repelR, maxMove = H * 0.25, stretch = R.stretch ?? 1.3, crowd = R.crowd ?? 1.5, pinned = (i, n) => (!closed && (R.anchor?.where ?? 'ends') === 'ends' && (i === 0 || i === n - 1));
  let rest = []; const segs = (n) => (closed ? n : n - 1);
  for (let i = 0; i < segs(cnt0); i++) { const j = (i + 1) % cnt0; rest.push(Math.hypot(P[j * 3] - P[i * 3], P[j * 3 + 1] - P[i * 3 + 1], P[j * 3 + 2] - P[i * 3 + 2])); }
  const gAt = (i) => (closed ? growthAt({ ...G, map: G.map === 'uniform' ? 'uniform' : 'rim' }, 1, C[i], seed) : growthAt(G, G.map === 'ends' ? Math.abs(2 * C[i] - 1) : 1 - Math.abs(2 * C[i] - 1), C[i], seed));
  let gr = born.map((_, i) => gAt(i)), pr = born.map(() => 0), grid = makeGrid(cap + 4), stepsRun = 0, splits = 0, settleLeft = -1, budgetAt = -1;
  for (let step = 1; step <= steps; step++) {
    stepsRun = step; const n = P.length / 3, growing = settleLeft < 0, D = new Float64Array(n * 3), SP = new Float64Array(n * 3), c = new Float64Array(n);
    if (growing) for (let s = 0; s < rest.length; s++) { const b = (s + 1) % n, q = 1 - (pr[s] + pr[b]) / (2 * crowd); if (q > 0) rest[s] *= 1 + K.rate * 0.5 * (gr[s] + gr[b]) * Math.min(1, q); }
    pr = new Array(n).fill(0);
    for (let s = 0; s < rest.length; s++) {
      const a = s, b = (s + 1) % n, dx = P[b * 3] - P[a * 3], dy = P[b * 3 + 1] - P[a * 3 + 1], dz = P[b * 3 + 2] - P[a * 3 + 2], L = Math.hypot(dx, dy, dz) || 1e-12, k = ((L - rest[s]) / L) * 0.5;
      SP[a * 3] += k * dx; SP[a * 3 + 1] += k * dy; SP[a * 3 + 2] += k * dz; SP[b * 3] -= k * dx; SP[b * 3 + 1] -= k * dy; SP[b * 3 + 2] -= k * dz; c[a]++; c[b]++;
    }
    const Pf = Float64Array.from(P); fillGrid(grid, Pf, n, H); const H2 = H * H, near = (i, j) => { const d = Math.abs(i - j); return d <= 2 || (closed && n - d <= 2); };
    for (let i = 0; i < n; i++) {
      const x = Pf[i * 3], y = Pf[i * 3 + 1], z = Pf[i * 3 + 2], nq = bucketsAround(grid, x, y, z, H);
      for (let k = 0; k < nq; k++) { const cc = grid.q[k]; for (let s = grid.start[cc], s1 = grid.start[cc + 1]; s < s1; s++) {
        const j = grid.items[s]; if (j <= i || near(i, j)) continue;
        const dx = Pf[j * 3] - x, dy = Pf[j * 3 + 1] - y, dz = Pf[j * 3 + 2] - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 >= H2 || d2 < 1e-24) continue;
        const d = Math.sqrt(d2), f = (K.repelK * (H - d) * 0.5) / d; D[i * 3] -= f * dx; D[i * 3 + 1] -= f * dy; D[i * 3 + 2] -= f * dz; D[j * 3] += f * dx; D[j * 3 + 1] += f * dy; D[j * 3 + 2] += f * dz; pr[i] += (H - d) / H; pr[j] += (H - d) / H;
      } }
    }
    for (let i = 0; i < n; i++) {
      if (pinned(i, n)) continue;
      const hasL = closed || (i > 0 && i < n - 1), pa = (i - 1 + n) % n, pb = (i + 1) % n;
      let dx = D[i * 3] + SP[i * 3] / (c[i] || 1), dy = D[i * 3 + 1] + SP[i * 3 + 1] / (c[i] || 1), dz = D[i * 3 + 2] + SP[i * 3 + 2] / (c[i] || 1);
      if (hasL) { dx += K.smoothK * ((P[pa * 3] + P[pb * 3]) / 2 - P[i * 3]); dy += K.smoothK * ((P[pa * 3 + 1] + P[pb * 3 + 1]) / 2 - P[i * 3 + 1]); dz += K.smoothK * ((P[pa * 3 + 2] + P[pb * 3 + 2]) / 2 - P[i * 3 + 2]); }
      const L = Math.hypot(dx, dy, dz); if (L > maxMove) { const s = maxMove / L; dx *= s; dy *= s; dz *= s; }
      P[i * 3] += dx; P[i * 3 + 1] += dy; P[i * 3 + 2] = planar ? 0 : P[i * 3 + 2] + dz;
    }
    if (growing) {
      const NP = [], NC = [], NB = [], NR = [], NG = [], NQ = []; let full = false;
      for (let i = 0; i < n; i++) {
        NP.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); NC.push(C[i]); NB.push(born[i]); NG.push(gr[i]); NQ.push(pr[i]);
        if (i >= rest.length) continue;
        const j = (i + 1) % n, long = rest[i] > split || Math.hypot(P[j * 3] - P[i * 3], P[j * 3 + 1] - P[i * 3 + 1], P[j * 3 + 2] - P[i * 3 + 2]) > split * stretch;
        if (long && !full && NP.length / 3 + (n - i) < cap) {
          const cj = closed && j === 0 ? C[i] + (1 - C[i]) / 2 : (C[i] + C[j]) / 2, jt = (rnd() * 2 - 1) * 0.01 * rest[i];
          NR.push(rest[i] / 2, rest[i] / 2);
          NP.push((P[i * 3] + P[j * 3]) / 2 + jt, (P[i * 3 + 1] + P[j * 3 + 1]) / 2 - jt, planar ? 0 : (P[i * 3 + 2] + P[j * 3 + 2]) / 2 + jt); NC.push(cj); NB.push(step); NG.push(0); NQ.push((pr[i] + pr[j]) / 2); splits++;
        } else { if (long && !full) { full = true; settleLeft = R.settle ?? 24; budgetAt = step; } NR.push(rest[i]); }
      }
      P = NP; C = NC; born = NB; rest = NR; pr = NQ; gr = NG.map((g, i) => (g || gAt(i)));
    } else if (--settleLeft <= 0) break;
  }
  const n = P.length / 3; let far = 1e-9; for (let i = 0; i < n; i++) far = Math.max(far, Math.hypot(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]));
  const sc = (R.size ?? 1) / far, pos = new Float32Array(n * 3), dir = new Float32Array(n * 3), age = new Float32Array(n), crd = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = P[i * 3] * sc; pos[i * 3 + 1] = P[i * 3 + 1] * sc; pos[i * 3 + 2] = P[i * 3 + 2] * sc;
    const a = closed ? (i - 1 + n) % n : Math.max(0, i - 1), b = closed ? (i + 1) % n : Math.min(n - 1, i + 1), dx = P[b * 3] - P[a * 3], dy = P[b * 3 + 1] - P[a * 3 + 1], dz = P[b * 3 + 2] - P[a * 3 + 2], l = Math.hypot(dx, dy, dz) || 1;
    dir[i * 3] = dx / l; dir[i * 3 + 1] = dy / l; dir[i * 3 + 2] = dz / l; age[i] = 1 - born[i] / Math.max(1, stepsRun); crd[i] = C[i];
  }
  return Object.freeze({ kind: 'curve', version: DG_VERSION, closed, positions: pos, growDir: dir, age, coord: crd, bounds: boundsOf(pos),
    stats: { verts: n, segments: closed ? n : n - 1, steps: stepsRun, stepBudget: steps, budgetAt, splits, scale: sc, seed, ms: Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0) } });
}

// ------------------------------------------------------------------------------------------------ helpers: bounds, hash, copies, checks, .obj
export function boundsOf(pos) {
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { const v = pos[i + k]; if (v < mn[k]) mn[k] = v; if (v > mx[k]) mx[k] = v; }
  return { min: mn, max: mx };
}
/** FNV-1a over positions (quantised to 1e-5), indices and the attribute arrays: the same recipe and seed must give the same hash */
export function meshHash(m) {
  let h = 0x811c9dc5;
  const mix = (v) => { h ^= v & 0xff; h = Math.imul(h, 0x01000193); h ^= (v >>> 8) & 0xff; h = Math.imul(h, 0x01000193); h ^= (v >>> 16) & 0xff; h = Math.imul(h, 0x01000193); h ^= (v >>> 24) & 0xff; h = Math.imul(h, 0x01000193); };
  for (const arr of [m.positions, m.normals, m.growDir, m.age, m.coord]) if (arr) for (let i = 0; i < arr.length; i++) mix(Math.round(arr[i] * 1e5) | 0);
  if (m.indices) for (let i = 0; i < m.indices.length; i++) mix(m.indices[i]);
  return (h >>> 0).toString(16).padStart(8, '0');
}
/**
 * Copies of one frozen sheet as one mesh (a radial array: gills under a cap, a ring of petals). layout: { count, radius, lengths: [1, 0.6, ...] (scale per slot, cycled), hang (turn the sheet to hang down),
 * jitter (radians), seed }. The sheet's +x runs out from the centre.
 */
export function radialCopies(m, L = {}) {
  const N = L.count ?? 24, lens = L.lengths ?? [1], r0 = L.radius ?? 0, x0 = m.bounds.min[0], rnd = rng((L.seed ?? 1) * 7919 + 3), nv = m.positions.length / 3, ni = m.indices.length, total = nv * N;
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), dir = new Float32Array(total * 3), age = new Float32Array(total), crd = new Float32Array(total * 2), idx = new Uint32Array(ni * N);
  const xf = (x, y, z, s, c, sn, k, out, o, isDir) => {
    if (L.hang) { y = -y; z = -z; }
    if (!isDir) { x = (x - x0) * k + r0; y *= k; z *= k; }
    out[o] = x * c + z * sn; out[o + 1] = y; out[o + 2] = -x * sn + z * c;
  };
  for (let q = 0; q < N; q++) {
    const th = (q / N) * Math.PI * 2 + (rnd() * 2 - 1) * (L.jitter ?? 0), c = Math.cos(th), sn = Math.sin(th), k = lens[q % lens.length] * (1 + (rnd() * 2 - 1) * (L.vary ?? 0)), b = q * nv;
    for (let i = 0; i < nv; i++) {
      xf(m.positions[i * 3], m.positions[i * 3 + 1], m.positions[i * 3 + 2], 0, c, sn, k, pos, (b + i) * 3, false);
      xf(m.normals[i * 3], m.normals[i * 3 + 1], m.normals[i * 3 + 2], 0, c, sn, 1, nor, (b + i) * 3, true);
      xf(m.growDir[i * 3], m.growDir[i * 3 + 1], m.growDir[i * 3 + 2], 0, c, sn, 1, dir, (b + i) * 3, true);
      age[b + i] = m.age[i]; crd[(b + i) * 2] = m.coord[i * 2]; crd[(b + i) * 2 + 1] = m.coord[i * 2 + 1];
    }
    for (let i = 0; i < ni; i++) idx[q * ni + i] = m.indices[i] + b;
  }
  return { kind: 'surface', version: m.version, positions: pos, normals: nor, growDir: dir, age, coord: crd, indices: total < 65536 ? Uint16Array.from(idx) : idx, bounds: boundsOf(pos),
    stats: { ...m.stats, verts: total, tris: idx.length / 3, copies: N } };
}

// triangle-triangle crossing: an edge of one passing through the other (Moller-Trumbore), both ways
function segTri(p, q, a, b, c, eps) {
  const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const hx = dy * e2[2] - dz * e2[1], hy = dz * e2[0] - dx * e2[2], hz = dx * e2[1] - dy * e2[0], det = e1[0] * hx + e1[1] * hy + e1[2] * hz; if (Math.abs(det) < 1e-18) return false;
  const f = 1 / det, sx = p[0] - a[0], sy = p[1] - a[1], sz = p[2] - a[2], u = f * (sx * hx + sy * hy + sz * hz); if (u < eps || u > 1 - eps) return false;
  const qx = sy * e1[2] - sz * e1[1], qy = sz * e1[0] - sx * e1[2], qz = sx * e1[1] - sy * e1[0], v = f * (dx * qx + dy * qy + dz * qz); if (v < eps || u + v > 1 - eps) return false;
  const t = f * (e2[0] * qx + e2[1] * qy + e2[2] * qz); return t > eps && t < 1 - eps;
}
// triangles into every cell of a grid their boxes touch (cell about one and a half triangles wide), counting-sorted by cell, so a long stem triangle and a fine gill triangle both find their neighbours without the grid coarsening to the largest triangle
function triBoxes(P, I) {
  const nt = I.length / 3, box = new Float64Array(nt * 6); let ext = 0;
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3, o = t * 6;
    for (let k = 0; k < 3; k++) { box[o + k] = Math.min(P[a + k], P[b + k], P[c + k]); box[o + 3 + k] = Math.max(P[a + k], P[b + k], P[c + k]); }
    ext += Math.max(box[o + 3] - box[o], box[o + 4] - box[o + 1], box[o + 5] - box[o + 2]);
  }
  return { nt, box, ext: ext / (nt || 1) };
}
function boxGrid(B, h) {
  const { nt, box } = B, span = (t, k) => [Math.floor(box[t * 6 + k] / h), Math.floor(box[t * 6 + 3 + k] / h)];
  let total = 0; for (let t = 0; t < nt; t++) { const [x0, x1] = span(t, 0), [y0, y1] = span(t, 1), [z0, z1] = span(t, 2); total += (x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1); }
  let size = 1; while (size < total * 2) size <<= 1;
  const mask = size - 1, start = new Int32Array(size + 1), cellOf = new Int32Array(total), triOf = new Int32Array(total), items = new Int32Array(total); let e = 0;
  for (let t = 0; t < nt; t++) { const [x0, x1] = span(t, 0), [y0, y1] = span(t, 1), [z0, z1] = span(t, 2);
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const c = cellHash(x, y, z, mask); cellOf[e] = c; triOf[e++] = t; start[c + 1]++; } }
  for (let c = 0; c < size; c++) start[c + 1] += start[c];
  const fill = new Int32Array(size); for (let i = 0; i < total; i++) { const c = cellOf[i]; items[start[c] + fill[c]++] = triOf[i]; }
  return { h, mask, start, items, span };
}
/** crossings of B's triangles through A's (or of one mesh with itself when B is A: pairs that share no vertex): an edge of one passing through the other, both ways */
function crossPairs(PA, IA, PB, IB, eps) {
  const same = PA === PB && IA === IB, A = triBoxes(PA, IA), Bx = same ? A : triBoxes(PB, IB), h = Math.max(1e-9, 1.5 * Math.max(A.ext, Bx.ext)), g = boxGrid(A, h), stamp = new Int32Array(A.nt);
  const va = (i) => [PA[i * 3], PA[i * 3 + 1], PA[i * 3 + 2]], vb = (i) => [PB[i * 3], PB[i * 3 + 1], PB[i * 3 + 2]], ba = A.box, bb = Bx.box; let hits = 0;
  for (let t = 0; t < Bx.nt; t++) {
    const T3 = [IB[t * 3], IB[t * 3 + 1], IB[t * 3 + 2]]; let tb = null;
    const x0 = Math.floor(bb[t * 6] / h), x1 = Math.floor(bb[t * 6 + 3] / h), y0 = Math.floor(bb[t * 6 + 1] / h), y1 = Math.floor(bb[t * 6 + 4] / h), z0 = Math.floor(bb[t * 6 + 2] / h), z1 = Math.floor(bb[t * 6 + 5] / h);
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const c = cellHash(x, y, z, g.mask);
      for (let s = g.start[c], s1 = g.start[c + 1]; s < s1; s++) {
        const u = g.items[s]; if (same && u <= t) continue; if (stamp[u] === t + 1) continue; stamp[u] = t + 1;
        if (ba[u * 6] > bb[t * 6 + 3] || ba[u * 6 + 3] < bb[t * 6] || ba[u * 6 + 1] > bb[t * 6 + 4] || ba[u * 6 + 4] < bb[t * 6 + 1] || ba[u * 6 + 2] > bb[t * 6 + 5] || ba[u * 6 + 5] < bb[t * 6 + 2]) continue;
        const U3 = [IA[u * 3], IA[u * 3 + 1], IA[u * 3 + 2]]; if (same && U3.some((q) => T3.includes(q))) continue;
        tb ??= T3.map(vb); const ta = U3.map(va);
        if (segTri(tb[0], tb[1], ...ta, eps) || segTri(tb[1], tb[2], ...ta, eps) || segTri(tb[2], tb[0], ...ta, eps) || segTri(ta[0], ta[1], ...tb, eps) || segTri(ta[1], ta[2], ...tb, eps) || segTri(ta[2], ta[0], ...tb, eps)) hits++;
      }
    }
  }
  return hits;
}
/** pairs of triangles that share no vertex and cross each other. eps trims the tests inward (a fraction of each triangle), the tolerance for touching. */
export function selfIntersections(m, eps = 1e-4) { return crossPairs(m.positions, m.indices, m.positions, m.indices, eps); }
/** triangles of mesh b that cross triangles of mesh a (two separate meshes in one space: a part placed beside the parts already placed) */
export function crossingsBetween(a, b, eps = 1e-4) { return crossPairs(a.positions, a.indices, b.positions, b.indices, eps); }
/** segments of a polyline that cross (2D when planar, else closer than eps x the mean segment) */
export function curveCrossings(c, eps = 0.05) {
  const P = c.positions, n = P.length / 3, S = c.closed ? n : n - 1, planar = c.bounds.max[2] - c.bounds.min[2] < 1e-9;
  let mean = 0; for (let i = 0; i < S; i++) { const j = (i + 1) % n; mean += Math.hypot(P[j * 3] - P[i * 3], P[j * 3 + 1] - P[i * 3 + 1], P[j * 3 + 2] - P[i * 3 + 2]); } mean /= S || 1;
  const cen = new Float64Array(S * 3); for (let i = 0; i < S; i++) { const j = (i + 1) % n; for (let k = 0; k < 3; k++) cen[i * 3 + k] = (P[i * 3 + k] + P[j * 3 + k]) / 2; }
  let ext = 0; for (let i = 0; i < S; i++) { const j = (i + 1) % n; ext = Math.max(ext, Math.hypot(P[j * 3] - P[i * 3], P[j * 3 + 1] - P[i * 3 + 1], P[j * 3 + 2] - P[i * 3 + 2])); }
  const g = makeGrid(S), h = ext + 1e-9; fillGrid(g, cen, S, h); let hits = 0;
  const cross2 = (ax, ay, bx, by, cx, cy, dx, dy) => { const d = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx); if (Math.abs(d) < 1e-18) return false; const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / d, u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / d; return t > 1e-6 && t < 1 - 1e-6 && u > 1e-6 && u < 1 - 1e-6; };
  for (let i = 0; i < S; i++) {
    const nq = bucketsAround(g, cen[i * 3], cen[i * 3 + 1], cen[i * 3 + 2], h), i1 = (i + 1) % n;
    for (let k = 0; k < nq; k++) { const cc = g.q[k]; for (let s = g.start[cc], s1 = g.start[cc + 1]; s < s1; s++) {
      const j = g.items[s]; if (j <= i) continue; const j1 = (j + 1) % n; if (j === i1 || j1 === i || j1 === i1) continue;
      if (planar) { if (cross2(P[i * 3], P[i * 3 + 1], P[i1 * 3], P[i1 * 3 + 1], P[j * 3], P[j * 3 + 1], P[j1 * 3], P[j1 * 3 + 1])) hits++; }
      else if (Math.hypot(cen[i * 3] - cen[j * 3], cen[i * 3 + 1] - cen[j * 3 + 1], cen[i * 3 + 2] - cen[j * 3 + 2]) < eps * mean) hits++;
    } }
  }
  return hits;
}
/** Wavefront .obj text (positions, normals, faces; a curve as one line element); growDir and age ride along as comments-free vertex colours are not standard, so they stay out */
export function toOBJ(m, name = 'growth') {
  const P = m.positions, out = [`# Generative Lens differential growth v${m.version}`, `o ${name}`];
  for (let i = 0; i < P.length; i += 3) out.push(`v ${P[i].toFixed(5)} ${P[i + 1].toFixed(5)} ${P[i + 2].toFixed(5)}`);
  if (m.kind === 'curve') { const n = P.length / 3, ids = Array.from({ length: n }, (_, i) => i + 1); if (m.closed) ids.push(1); out.push('l ' + ids.join(' ')); return out.join('\n') + '\n'; }
  for (let i = 0; i < m.normals.length; i += 3) out.push(`vn ${m.normals[i].toFixed(4)} ${m.normals[i + 1].toFixed(4)} ${m.normals[i + 2].toFixed(4)}`);
  for (let i = 0; i < m.coord.length; i += 2) out.push(`vt ${m.coord[i].toFixed(5)} ${m.coord[i + 1].toFixed(5)}`);
  const I = m.indices; for (let t = 0; t < I.length; t += 3) { const a = I[t] + 1, b = I[t + 1] + 1, c = I[t + 2] + 1; out.push(`f ${a}/${a}/${a} ${b}/${b}/${b} ${c}/${c}/${c}`); }
  return out.join('\n') + '\n';
}
