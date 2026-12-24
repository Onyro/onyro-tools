// Geometry helpers: merge buckets (one buffer per material per level) with a full attribute set on every vertex:
// position, normal, uvm (uv in metres, face aligned), stain (0..1 below sills), lamp (vec4: lamp position in house space + power),
// color (vec4, far/low only: rgb + glow). Every builder works in volume-local space; setVolume() places it in the house.
let T3 = null; export function setThree(T) { globalThis.__villaTHREE = T; T3 = T; }
const WHITE4 = [1, 1, 1, 0];
export class Buckets {
  constructor() { this.m = new Map(); this.c = 1; this.s = 0; this.t = [0, 0, 0]; this.lamp = [0, 0, 0, 0]; this.col = null; }
  setVolume(v) { this.c = Math.cos(v.rot); this.s = Math.sin(v.rot); this.t = [v.x, v.y, v.z]; return this; }
  setIdentity() { this.c = 1; this.s = 0; this.t = [0, 0, 0]; return this; }
  get(key) { let b = this.m.get(key); if (!b) { b = { p: [], n: [], uv: [], st: [], lp: [], col: [], idx: [], vc: 0 }; this.m.set(key, b); } return b; }
  P(p) { const [x, y, z] = p; return [this.t[0] + this.c * x + this.s * z, this.t[1] + y, this.t[2] - this.s * x + this.c * z]; }
  Nr(n) { return [this.c * n[0] + this.s * n[2], n[1], -this.s * n[0] + this.c * n[2]]; }
  vert(b, p, n, uv, st, lamp) {
    const c = this.c, s = this.s, t = this.t; let x = t[0] + c * p[0] + s * p[2], y = t[1] + p[1], z = t[2] - s * p[0] + c * p[2]; if (!(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z))) { /* the guard where a point first enters: a NaN corner from a bad plan would make a NaN bounding sphere and a draw three cannot cull; it goes to the volume's origin (a degenerate triangle) and is counted */ this.nan = (this.nan || 0) + 1; if (this.nan === 1) console.warn('villa geometry: a vertex position was not finite, set to the volume origin', String(new Error().stack).split(String.fromCharCode(10)).slice(2, 5).join(' | ')); x = t[0]; y = t[1]; z = t[2]; } b.p.push(x, y, z); b.n.push(c * n[0] + s * n[2], n[1], -s * n[0] + c * n[2]); b.uv.push(uv[0], uv[1]); b.st.push(st); /* inline transform: no arrays per vertex */
    const L = lamp || this.lamp; b.lp.push(L[0], L[1], L[2], L[3]);
    const k = this.col || WHITE4; b.col.push(k[0], k[1], k[2], k[3]); return b.vc++;
  }
  // a, b, c, d counter-clockwise seen from the side the face points to
  quad(key, a, b, c, d, uvs, st = null, lamp = null) {
    const B = this.get(key), n = nrm(a, b, c);
    const i = this.vert(B, a, n, uvs[0], st ? st[0] : 0, lamp), j = this.vert(B, b, n, uvs[1], st ? st[1] : 0, lamp), k = this.vert(B, c, n, uvs[2], st ? st[2] : 0, lamp), l = this.vert(B, d, n, uvs[3], st ? st[3] : 0, lamp);
    B.idx.push(i, j, k, i, k, l);
  }
  tri(key, a, b, c, uvs, lamp = null) { const B = this.get(key), n = nrm(a, b, c); const i = this.vert(B, a, n, uvs[0], 0, lamp), j = this.vert(B, b, n, uvs[1], 0, lamp), k = this.vert(B, c, n, uvs[2], 0, lamp); B.idx.push(i, j, k); }
  // axis-aligned box in volume space; skip = set of 'top','bottom','px','nx','pz','nz'
  box(key, x0, y0, z0, x1, y1, z1, skip = null, lamp = null) {
    if (x1 - x0 < 1e-4 || y1 - y0 < 1e-4 || z1 - z0 < 1e-4) return;
    const S = n => !(skip && skip.has(n));
    if (S('pz')) this.quad(key, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], null, lamp);
    if (S('nz')) this.quad(key, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [[-x1, y0], [-x0, y0], [-x0, y1], [-x1, y1]], null, lamp);
    if (S('px')) this.quad(key, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [[-z1, y0], [-z0, y0], [-z0, y1], [-z1, y1]], null, lamp);
    if (S('nx')) this.quad(key, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [[z0, y0], [z1, y0], [z1, y1], [z0, y1]], null, lamp);
    if (S('top')) this.quad(key, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [[x0, -z1], [x1, -z1], [x1, -z0], [x0, -z0]], null, lamp);
    if (S('bottom')) this.quad(key, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], null, lamp);
  }
  // a box with a rectangular hole through it in plan (slab over a stair)
  boxHole(key, x0, y0, z0, x1, y1, z1, h) {
    if (!h) return this.box(key, x0, y0, z0, x1, y1, z1);
    const hx0 = Math.max(x0, h.x0), hx1 = Math.min(x1, h.x1), hz0 = Math.max(z0, h.z0), hz1 = Math.min(z1, h.z1);
    if (hx1 <= hx0 || hz1 <= hz0) return this.box(key, x0, y0, z0, x1, y1, z1);
    this.box(key, x0, y0, z0, hx0, y1, z1); this.box(key, hx1, y0, z0, x1, y1, z1);
    this.box(key, hx0, y0, z0, hx1, y1, hz0); this.box(key, hx0, y0, hz1, hx1, y1, z1);
  }
  // flat polygon (x,z loop, CCW from above) at height y, facing up or down
  poly(key, THREE, pts, y, up = true, holes = []) {
    const tris = THREE.ShapeUtils.triangulateShape(pts.map(p => new THREE.Vector2(p[0], p[1])), holes.map(h => h.map(p => new THREE.Vector2(p[0], p[1]))));
    const all = pts.concat(...holes);
    for (const [a, b, c] of tris) {
      const A = all[a], Bp = all[b], C = all[c], pa = [A[0], y, A[1]], pb = [Bp[0], y, Bp[1]], pc = [C[0], y, C[1]];
      const cr = (pb[0] - pa[0]) * (pc[2] - pa[2]) - (pb[2] - pa[2]) * (pc[0] - pa[0]); // <0 means CCW seen from above in x,z (y up => normal up)
      const face = (cr < 0) === up ? [pa, pb, pc] : [pa, pc, pb];
      this.tri(key, face[0], face[1], face[2], face.map(p => [p[0], -p[2]]));
    }
  }
  // vertical walls around a polygon loop (outward faces for a CCW-from-above loop)
  ring(key, pts, y0, y1, inward = false) {
    let u = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const A = [a[0], y0, a[1]], Bv = [b[0], y0, b[1]], C = [b[0], y1, b[1]], D = [a[0], y1, a[1]];
      if (inward) this.quad(key, Bv, A, D, C, [[u + L, y0], [u, y0], [u, y1], [u + L, y1]]);
      else this.quad(key, A, Bv, C, D, [[u, y0], [u + L, y0], [u + L, y1], [u, y1]]);
      u += L;
    }
  }
  // a frustum-like solid between two loops (edge band + taper): top loop at yt, bottom loop at yb
  loft(key, top, bot, yt, yb) {
    let u = 0;
    for (let i = 0; i < top.length; i++) {
      const j = (i + 1) % top.length, L = Math.hypot(top[j][0] - top[i][0], top[j][1] - top[i][1]);
      this.quad(key, [bot[i][0], yb, bot[i][1]], [bot[j][0], yb, bot[j][1]], [top[j][0], yt, top[j][1]], [top[i][0], yt, top[i][1]], [[u, yb], [u + L, yb], [u + L, yt], [u, yt]]); u += L;
    }
  }
  // a quad or tri whose winding is fixed to face `out`; uv planar by the dominant axis of `out` (metres)
  quadO(key, pts, out, lamp = null) {
    let [a, b, c, d] = pts; const n = nrm(a, b, c); if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) { [a, b, c, d] = [d, c, b, a]; }
    this.quad(key, a, b, c, d, [a, b, c, d].map(p => puv(p, out)), null, lamp);
  }
  triO(key, pts, out, lamp = null) {
    let [a, b, c] = pts; const n = nrm(a, b, c); if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) { [b, c] = [c, b]; }
    this.tri(key, a, b, c, [a, b, c].map(p => puv(p, out)), lamp);
  }
  // box with chamfered edges (catches light like a real arris); skip: Set of 'bottom' / 'top'
  bevelBox(key, x0, y0, z0, x1, y1, z1, bv = 0.01, lamp = null, skip = null) {
    const lo = [x0, y0, z0], hi = [x1, y1, z1];
    const b = Math.min(bv, (x1 - x0) / 2.05, (y1 - y0) / 2.05, (z1 - z0) / 2.05);
    if (b < 0.0015) return this.box(key, x0, y0, z0, x1, y1, z1, skip, lamp);
    const ext = (a, s) => s < 0 ? lo[a] : hi[a], pt = (o) => [o[0], o[1], o[2]];
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
      if (skip && a === 1 && ((s < 0 && skip.has('bottom')) || (s > 0 && skip.has('top')))) continue;
      const u = (a + 1) % 3, v = (a + 2) % 3, q = [];
      for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const o = []; o[a] = ext(a, s); o[u] = ext(u, su) - su * b; o[v] = ext(v, sv) - sv * b; q.push(pt(o)); }
      const out = [0, 0, 0]; out[a] = s; this.quadO(key, q, out, lamp);
    }
    for (let c = 0; c < 3; c++) { const a = (c + 1) % 3, d = (c + 2) % 3;
      for (const sa of [-1, 1]) for (const sd of [-1, 1]) {
        if (skip?.has('bottom') && ((a === 1 && sa < 0) || (d === 1 && sd < 0))) continue;
        const q = [];
        for (const [sc, onA] of [[-1, true], [-1, false], [1, false], [1, true]]) { const o = []; o[c] = ext(c, sc) - sc * b; o[a] = onA ? ext(a, sa) : ext(a, sa) - sa * b; o[d] = onA ? ext(d, sd) - sd * b : ext(d, sd); q.push(pt(o)); }
        const out = [0, 0, 0]; out[a] = sa * 0.7071; out[d] = sd * 0.7071; this.quadO(key, q, out, lamp);
      } }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      if (skip?.has('bottom') && sy < 0) continue;
      const X = ext(0, sx), Y = ext(1, sy), Z = ext(2, sz), Xi = X - sx * b, Yi = Y - sy * b, Zi = Z - sz * b;
      this.triO(key, [[X, Yi, Zi], [Xi, Y, Zi], [Xi, Yi, Z]], [sx, sy, sz], lamp);
    }
  }
  // oriented box: centre c, axis vectors X (length), Y (thickness), Z (depth); uv from absolute projections (continuous patterns)
  obox(key, c, X, Y, Z, lamp = null) {
    const P = (sx, sy, sz) => [c[0] + (X[0] * sx + Y[0] * sy + Z[0] * sz) / 2, c[1] + (X[1] * sx + Y[1] * sy + Z[1] * sz) / 2, c[2] + (X[2] * sx + Y[2] * sy + Z[2] * sz) / 2];
    const L = v => Math.hypot(v[0], v[1], v[2]) || 1, xh = X.map(x => x / L(X)), zh = Z.map(x => x / L(Z)), yh = Y.map(x => x / L(Y));
    const uvOf = (p, ax, bx) => [p[0] * ax[0] + p[1] * ax[1] + p[2] * ax[2], p[0] * bx[0] + p[1] * bx[1] + p[2] * bx[2]];
    const face = (pts, out, ax, bx) => { let q = pts; const n = nrm(q[0], q[1], q[2]); if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) q = [q[3], q[2], q[1], q[0]]; this.quad(key, q[0], q[1], q[2], q[3], q.map(p => uvOf(p, ax, bx)), null, lamp); };
    face([P(-1, 1, -1), P(1, 1, -1), P(1, 1, 1), P(-1, 1, 1)], yh, xh, zh);
    face([P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1)], yh.map(x => -x), xh, zh);
    face([P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)], zh, xh, yh);
    face([P(-1, -1, -1), P(1, -1, -1), P(1, 1, -1), P(-1, 1, -1)], zh.map(x => -x), xh, yh);
    face([P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), P(1, -1, 1)], xh, zh, yh);
    face([P(-1, -1, -1), P(-1, 1, -1), P(-1, 1, 1), P(-1, -1, 1)], xh.map(x => -x), zh, yh);
  }
  // vertical cylinder (n-gon prism) from y0 to y1 at (x, z)
  cyl(key, x, z, r, y0, y1, n = 12, lamp = null, caps = true) {
    const pts = []; for (let i = 0; i < n; i++) { const a = -i / n * Math.PI * 2; pts.push([x + Math.cos(a) * r, z + Math.sin(a) * r]); }
    const old = this.lamp; if (lamp) this.lamp = lamp; this.ring(key, pts, y0, y1);
    if (caps) for (let i = 1; i + 1 < n; i++) { this.triO(key, [[pts[0][0], y1, pts[0][1]], [pts[i][0], y1, pts[i][1]], [pts[i + 1][0], y1, pts[i + 1][1]]], [0, 1, 0], lamp); this.triO(key, [[pts[0][0], y0, pts[0][1]], [pts[i][0], y0, pts[i][1]], [pts[i + 1][0], y0, pts[i + 1][1]]], [0, -1, 0], lamp); }
    this.lamp = old;
  }
  // a pleated curtain stack: zig-zag folds along x from x0 to x1 at depth z (amplitude a, folds n), from y0 to y1, both sides
  pleat(key, x0, x1, z, a, n, y0, y1, lamp = null) {
    const pts = []; for (let i = 0; i <= 2 * n; i++) pts.push([x0 + (x1 - x0) * i / (2 * n), z + (i % 2 ? a : -a) * (0.7 + 0.3 * Math.sin(i * 2.3))]);
    for (let i = 0; i < pts.length - 1; i++) { const p = pts[i], q = pts[i + 1], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const A = [p[0], y0, p[1]], B = [q[0], y0, q[1]], C = [q[0], y1, q[1]], D = [p[0], y1, p[1]];
      this.quad(key, A, B, C, D, [[0, y0], [L, y0], [L, y1], [0, y1]], null, lamp); this.quad(key, B, A, D, C, [[L, y0], [0, y0], [0, y1], [L, y1]], null, lamp); }
  }
  // quad with per-vertex normals (smooth shading across bevels)
  quadN(key, a, b, c, d, uvs, ns, lamp = null) {
    const B = this.get(key); const i = this.vert(B, a, ns[0], uvs[0], 0, lamp), j = this.vert(B, b, ns[1], uvs[1], 0, lamp), k = this.vert(B, c, ns[2], uvs[2], 0, lamp), l = this.vert(B, d, ns[3], uvs[3], 0, lamp);
    B.idx.push(i, j, k, i, k, l);
  }
  // bevelled box whose chamfers blend the two face normals (no razor edges, no faceted highlight); bv 1-5 mm by material
  sbox(key, x0, y0, z0, x1, y1, z1, bv = 0.003, lamp = null, skip = null) {
    const lo = [x0, y0, z0], hi = [x1, y1, z1], b = Math.min(bv, (x1 - x0) / 2.05, (y1 - y0) / 2.05, (z1 - z0) / 2.05);
    if (b < 0.0008) return this.box(key, x0, y0, z0, x1, y1, z1, skip, lamp);
    const ext = (a, s) => s < 0 ? lo[a] : hi[a], ax = (a, s) => { const n = [0, 0, 0]; n[a] = s; return n; };
    const fix = (pts, ns, out) => { const n = nrm(pts[0], pts[1], pts[2]); return n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0 ? [[pts[3], pts[2], pts[1], pts[0]], [ns[3], ns[2], ns[1], ns[0]]] : [pts, ns]; };
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
      if (skip && a === 1 && ((s < 0 && skip.has('bottom')) || (s > 0 && skip.has('top')))) continue;
      const u = (a + 1) % 3, v = (a + 2) % 3, q = [];
      for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const o = []; o[a] = ext(a, s); o[u] = ext(u, su) - su * b; o[v] = ext(v, sv) - sv * b; q.push(o); }
      const n = ax(a, s), [P, Ns] = fix(q, [n, n, n, n], n); this.quadN(key, ...P, P.map(p => puv(p, n)), Ns, lamp);
    }
    for (let c = 0; c < 3; c++) { const a = (c + 1) % 3, d = (c + 2) % 3;
      for (const sa of [-1, 1]) for (const sd of [-1, 1]) {
        if (skip?.has('bottom') && ((a === 1 && sa < 0) || (d === 1 && sd < 0))) continue;
        const q = [], ns = [];
        for (const [sc, onA] of [[-1, true], [-1, false], [1, false], [1, true]]) { const o = []; o[c] = ext(c, sc) - sc * b; o[a] = onA ? ext(a, sa) : ext(a, sa) - sa * b; o[d] = onA ? ext(d, sd) - sd * b : ext(d, sd); q.push(o); ns.push(onA ? ax(a, sa) : ax(d, sd)); }
        const out = [0, 0, 0]; out[a] = sa; out[d] = sd; const [P, Ns] = fix(q, ns, out); this.quadN(key, ...P, P.map(p => puv(p, out)), Ns, lamp);
      } }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      if (skip?.has('bottom') && sy < 0) continue;
      const X = ext(0, sx), Y = ext(1, sy), Z = ext(2, sz), Xi = X - sx * b, Yi = Y - sy * b, Zi = Z - sz * b;
      let p = [[X, Yi, Zi], [Xi, Y, Zi], [Xi, Yi, Z]], ns = [ax(0, sx), ax(1, sy), ax(2, sz)];
      const n = nrm(p[0], p[1], p[2]); if (n[0] * sx + n[1] * sy + n[2] * sz < 0) { p = [p[0], p[2], p[1]]; ns = [ns[0], ns[2], ns[1]]; }
      const Bk = this.get(key), i0 = this.vert(Bk, p[0], ns[0], puv(p[0], [sx, sy, sz]), 0, lamp), i1 = this.vert(Bk, p[1], ns[1], puv(p[1], [sx, sy, sz]), 0, lamp), i2 = this.vert(Bk, p[2], ns[2], puv(p[2], [sx, sy, sz]), 0, lamp); Bk.idx.push(i0, i1, i2);
    }
  }
  // swept tube along a polyline (taps, rails, handles, spouts); smooth normals, round caps optional
  tube(key, pts, r, n = 10, lamp = null, caps = true) {
    const B = this.get(key), rings = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], a = pts[Math.max(0, i - 1)], c = pts[Math.min(pts.length - 1, i + 1)];
      let t = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; const tl = Math.hypot(...t) || 1; t = t.map(x => x / tl);
      const up = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      let u = [t[1] * up[2] - t[2] * up[1], t[2] * up[0] - t[0] * up[2], t[0] * up[1] - t[1] * up[0]]; const ul = Math.hypot(...u) || 1; u = u.map(x => x / ul);
      const w = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]], ring = [];
      for (let j = 0; j < n; j++) { const an = j / n * Math.PI * 2, nn = [u[0] * Math.cos(an) + w[0] * Math.sin(an), u[1] * Math.cos(an) + w[1] * Math.sin(an), u[2] * Math.cos(an) + w[2] * Math.sin(an)];
        ring.push(this.vert(B, [p[0] + nn[0] * r, p[1] + nn[1] * r, p[2] + nn[2] * r], nn, [j / n * 2 * Math.PI * r, i * 0.05], 0, lamp)); }
      rings.push(ring);
    }
    for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < n; j++) { const a = rings[i][j], b = rings[i][(j + 1) % n], c = rings[i + 1][(j + 1) % n], d = rings[i + 1][j]; B.idx.push(a, b, c, a, c, d); }
    if (caps) for (const [ri, pi, s] of [[0, 0, -1], [rings.length - 1, pts.length - 1, 1]]) { const ring = rings[ri], p = pts[pi], q = pts[Math.max(0, Math.min(pts.length - 1, pi - s))];
      let t = [p[0] - q[0], p[1] - q[1], p[2] - q[2]]; const tl = Math.hypot(...t) || 1; t = t.map(x => x / tl); const ci = this.vert(B, p, t, [0, 0], 0, lamp);
      for (let j = 0; j < n; j++) { const a = ring[j], b = ring[(j + 1) % n]; if (s > 0) B.idx.push(a, b, ci); else B.idx.push(b, a, ci); } }
  }
  // rounded solid: a rounded-rectangle prism (w x d, radius r) from y0 to y1, top edge softened by a small round-over
  rbox(key, cx, cz, w, d, r, y0, y1, lamp = null, seg = 6) {
    const loop = roundedRect(w, d, r, seg).map(p => [p[0] + cx, p[1] + cz]), e = Math.min(0.006, (y1 - y0) / 4), inner = loop.map(p => [cx + (p[0] - cx) * (1 - 2 * e / w), cz + (p[1] - cz) * (1 - 2 * e / d)]);
    const old = this.lamp; if (lamp) this.lamp = lamp;
    this.ring(key, loop, y0, y1 - e); this.loft(key, inner, loop, y1, y1 - e);
    this.poly(key, T3, inner, y1, true); this.poly(key, T3, loop, y0, false); this.lamp = old;
  }
  // a bowl or bath: outer rounded wall, rim, inner rounded wall down to a floor (w, d outer; wall thickness t; depth)
  bowl(key, cx, cz, w, d, r, y0, y1, t, depth, lamp = null) {
    const out = roundedRect(w, d, r, 8).map(p => [p[0] + cx, p[1] + cz]), inn = roundedRect(w - 2 * t, d - 2 * t, Math.max(0.01, r - t), 8).map(p => [p[0] + cx, p[1] + cz]), deep = roundedRect(w - 2 * t - 0.06, d - 2 * t - 0.06, Math.max(0.01, r - t - 0.03), 8).map(p => [p[0] + cx, p[1] + cz]);
    const old = this.lamp; if (lamp) this.lamp = lamp;
    this.ring(key, out, y0, y1); this.poly(key, T3, out, y1, true, [inn.slice().reverse()]); this.ring(key, inn, y1 - depth * 0.7, y1, true); this.loft(key, inn, deep, y1 - depth * 0.7, y1 - depth); this.poly(key, T3, deep, y1 - depth, true); this.poly(key, T3, out, y0, false); this.lamp = old;
  }
  // a straight profile sweep: from A to B, the 2D profile [[a, b], ...] placed on axes X (a) and Y (b); normals smoothed along
  // the profile, end caps closed. Skirtings, cornices, architraves, panel mouldings, nosings.
  sweep(key, A, B, X, Y, prof, lamp = null, caps = true) {
    const Bk = this.get(key), n = prof.length, L = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]) || 1;
    const nn = prof.map((p, i) => { const a = prof[Math.max(0, i - 1)], c = prof[Math.min(n - 1, i + 1)], t = [c[0] - a[0], c[1] - a[1]], l = Math.hypot(...t) || 1; return [t[1] / l, -t[0] / l]; });
    const P = (base, p) => [base[0] + X[0] * p[0] + Y[0] * p[1], base[1] + X[1] * p[0] + Y[1] * p[1], base[2] + X[2] * p[0] + Y[2] * p[1]];
    const N = q => { const v = [X[0] * q[0] + Y[0] * q[1], X[1] * q[0] + Y[1] * q[1], X[2] * q[0] + Y[2] * q[1]], l = Math.hypot(...v) || 1; return v.map(x => x / l); };
    const r0 = [], r1 = []; let acc = 0;
    for (let i = 0; i < n; i++) { if (i) acc += Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]); const m = N(nn[i]); r0.push(this.vert(Bk, P(A, prof[i]), m, [0, acc], 0, lamp)); r1.push(this.vert(Bk, P(B, prof[i]), m, [L, acc], 0, lamp)); }
    // orientation: the first quad's geometric normal must agree with the profile normal
    const g = nrm(P(A, prof[0]), P(B, prof[0]), P(B, prof[1])), m0 = N(nn[0]), flip = g[0] * m0[0] + g[1] * m0[1] + g[2] * m0[2] < 0;
    for (let i = 0; i + 1 < n; i++) { if (flip) Bk.idx.push(r0[i], r0[i + 1], r1[i + 1], r0[i], r1[i + 1], r1[i]); else Bk.idx.push(r0[i], r1[i], r1[i + 1], r0[i], r1[i + 1], r0[i + 1]); }
    if (caps && T3) { const tris = T3.ShapeUtils.triangulateShape(prof.map(p => new T3.Vector2(p[0], p[1])), []), d = [(B[0] - A[0]) / L, (B[1] - A[1]) / L, (B[2] - A[2]) / L];
      for (const [base, sgn] of [[A, -1], [B, 1]]) { const ids = prof.map(p => this.vert(Bk, P(base, p), d.map(x => x * sgn), p, 0, lamp));
        for (const [a, b, c] of tris) { const pa = P(base, prof[a]), pb = P(base, prof[b]), pc = P(base, prof[c]), q = nrm(pa, pb, pc); if ((q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) * sgn > 0) Bk.idx.push(ids[a], ids[b], ids[c]); else Bk.idx.push(ids[a], ids[c], ids[b]); } } }
  }
  // a hanging drape: width along U from origin O, height down to y0, folds of wavelength lam and depth amp along N; two-sided, smooth
  drape(key, O, U, N, width, y1, y0, lam, amp, lamp = null, seed = 0) {
    const Bk = this.get(key), cu = Math.max(8, Math.round(width / lam * 14)), cv = 14, grid = [], back = [];
    const z = (s, t) => amp * (Math.sin(2 * Math.PI * s / lam + seed) * (0.85 + 0.15 * Math.sin(s * 7.1 + seed)) + 0.25 * Math.sin(2 * Math.PI * s / (lam * 0.5) + seed * 2)) * (0.75 + 0.25 * t) + 0.012 * Math.sin(t * 5 + s * 3);
    for (let j = 0; j <= cv; j++) { const t = j / cv, y = y1 + (y0 - y1) * t, row = [], brow = [];
      for (let i = 0; i <= cu; i++) { const s = i / cu * width, d = z(s, t), ds = (z(s + 0.002, t) - z(s - 0.002, t)) / 0.004;
        const p = [O[0] + U[0] * s + N[0] * d, y, O[2] + U[2] * s + N[2] * d], nv = [N[0] - U[0] * ds, 0, N[2] - U[2] * ds], l = Math.hypot(...nv) || 1, nf = nv.map(x => x / l);
        row.push(this.vert(Bk, p, nf, [s, y], 0, lamp)); brow.push(this.vert(Bk, [p[0] - N[0] * 0.002, p[1], p[2] - N[2] * 0.002], nf.map(x => -x), [s, y], 0, lamp)); }
      grid.push(row); back.push(brow); }
    const g = nrm([O[0], y1, O[2]], [O[0] + U[0], y1, O[2] + U[2]], [O[0], y0, O[2]]), flip = g[0] * N[0] + g[2] * N[2] < 0;
    for (let j = 0; j < cv; j++) for (let i = 0; i < cu; i++) { const a = grid[j][i], b = grid[j][i + 1], c = grid[j + 1][i + 1], d = grid[j + 1][i], A2 = back[j][i], B2 = back[j][i + 1], C2 = back[j + 1][i + 1], D2 = back[j + 1][i];
      if (flip) { Bk.idx.push(a, c, b, a, d, c, A2, B2, C2, A2, C2, D2); } else { Bk.idx.push(a, b, c, a, c, d, A2, C2, B2, A2, D2, C2); } }
  }
  // a planar parallelogram panel (raked glass balustrades): corners a, b (bottom), c, d (top) and a thickness along n
  panel(key, a, b, c, d, n, t, lamp = null) {
    const o = p => [p[0] + n[0] * t, p[1] + n[1] * t, p[2] + n[2] * t], uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
    this.quadO(key, [a, b, c, d], n.map(x => -x), lamp); this.quadO(key, [o(a), o(b), o(c), o(d)], n, lamp);
    for (const [p, q] of [[a, b], [b, c], [c, d], [d, a]]) { const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], cen = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2]; this.quadO(key, [p, q, o(q), o(p)], [m[0] - cen[0], m[1] - cen[1], m[2] - cen[2]], lamp); }
  }
  geometry(THREE, key) {
    const b = this.m.get(key); if (!b || !b.idx.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
    g.setAttribute('uvm', new THREE.Float32BufferAttribute(b.uv, 2));
    g.setAttribute('stain', new THREE.Float32BufferAttribute(b.st, 1));
    g.setAttribute('lamp', new THREE.Float32BufferAttribute(b.lp, 4));
    g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 4));
    g.setIndex(b.vc > 65535 ? new THREE.Uint32BufferAttribute(b.idx, 1) : new THREE.Uint16BufferAttribute(b.idx, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
  keys() { return [...this.m.keys()]; }
  // the buckets of this set (or one key) as one source of typed arrays, then cut into geometries of at most maxV
  // vertices along whole triangles: big parts build over several frames, each piece a few milliseconds
  source(key = null) { const list = key ? [this.m.get(key)].filter(Boolean) : [...this.m.values()]; let V = 0, I = 0; for (const b of list) { V += b.vc; I += b.idx.length; }
    const o = { p: new Float32Array(V * 3), n: new Float32Array(V * 3), uv: new Float32Array(V * 2), st: new Float32Array(V), lp: new Float32Array(V * 4), col: new Float32Array(V * 4), idx: new Uint32Array(I), vc: V }; let vb = 0, ib = 0;
    for (const b of list) { o.p.set(b.p, vb * 3); o.n.set(b.n, vb * 3); o.uv.set(b.uv, vb * 2); o.st.set(b.st, vb); o.lp.set(b.lp, vb * 4); o.col.set(b.col, vb * 4); for (let i = 0; i < b.idx.length; i++) o.idx[ib + i] = b.idx[i] + vb; vb += b.vc; ib += b.idx.length; }
    return o; }
  static build(THREE, o) { if (!o.idx.length) return null; const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(o.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(o.n, 3)); g.setAttribute('uvm', new THREE.BufferAttribute(o.uv, 2)); g.setAttribute('stain', new THREE.BufferAttribute(o.st, 1)); g.setAttribute('lamp', new THREE.BufferAttribute(o.lp, 4)); g.setAttribute('color', new THREE.BufferAttribute(o.col, 4));
    g.setIndex(new THREE.BufferAttribute(o.vc > 65535 ? o.idx : new Uint16Array(o.idx), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g; }
  static typed(o) { const F = a => a instanceof Float32Array ? a : Float32Array.from(a); return { p: F(o.p), n: F(o.n), uv: F(o.uv), st: F(o.st), lp: F(o.lp), col: F(o.col), idx: o.idx instanceof Uint32Array ? o.idx : Uint32Array.from(o.idx), vc: o.vc }; }
  static *chunks(THREE, o, maxV = 24000) { if (o.vc <= maxV) { yield Buckets.build(THREE, Buckets.typed(o)); return; } // o: a bucket (plain arrays) or a source (typed); read in place, never copied whole
    const S = [['p', 3], ['n', 3], ['uv', 2], ['st', 1], ['lp', 4], ['col', 4]], I = o.idx, T = I.length;
    { // fast path: shapes add their vertices in runs, so a cut between shapes is a contiguous range, copied as slices
      let v0 = 0, hi = -1, t0 = 0, ok = true; const cuts = [];
      for (let t = 0; t < T; t += 3) { const a = I[t], b = I[t + 1], c = I[t + 2], mn = Math.min(a, b, c), mx = Math.max(a, b, c); if (mn < v0) { ok = false; break; }
        if (mn > hi && hi + 1 - v0 >= maxV && t > t0) { cuts.push([v0, hi + 1, t0, t]); v0 = hi + 1; t0 = t; } if (mx > hi) hi = mx; }
      if (ok) { cuts.push([v0, hi + 1, t0, T]);
        for (const [a, b, ta, tb] of cuts) { const c = { vc: b - a, idx: new Uint32Array(tb - ta) }; for (let i = ta; i < tb; i++) c.idx[i - ta] = I[i] - a;
          for (const [f, k] of S) c[f] = Float32Array.from(o[f].slice(a * k, b * k)); yield Buckets.build(THREE, c); }
        return; } }
    const map = new Int32Array(o.vc).fill(-1);
    let cur = null, touched = [], idx = [];
    const start = () => { cur = { p: new Float32Array(maxV * 3), n: new Float32Array(maxV * 3), uv: new Float32Array(maxV * 2), st: new Float32Array(maxV), lp: new Float32Array(maxV * 4), col: new Float32Array(maxV * 4), vc: 0 }; idx = []; touched = []; };
    const flush = () => { const v = cur.vc, c = { vc: v, idx: new Uint32Array(idx) }; for (const [a, k] of S) c[a] = cur[a].slice(0, v * k); for (const t of touched) map[t] = -1; return Buckets.build(THREE, c); };
    start(); for (let t = 0; t < o.idx.length; t += 3) { if (cur.vc > maxV - 3) { yield flush(); start(); }
      for (let q = 0; q < 3; q++) { const v = o.idx[t + q]; let m = map[v]; if (m < 0) { m = map[v] = cur.vc++; touched.push(v); for (const [a, k] of S) for (let j = 0; j < k; j++) cur[a][m * k + j] = o[a][v * k + j]; } idx.push(m); } }
    if (idx.length) yield flush(); }
  // every bucket of this set as one geometry (a named part may mix several primitive kinds)
  mergedGeometry(THREE) { return Buckets.build(THREE, this.source()); }
  mergedGeometryOld(THREE) {
    const all = { p: [], n: [], uv: [], st: [], lp: [], col: [], idx: [] }; let base = 0;
    for (const b of this.m.values()) { if (!b.idx.length) continue; for (const f of ['p', 'n', 'uv', 'st', 'lp', 'col']) for (const x of b[f]) all[f].push(x); for (const i of b.idx) all.idx.push(base + i); base += b.vc; }
    if (!all.idx.length) return null; const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(all.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(all.n, 3)); g.setAttribute('uvm', new THREE.Float32BufferAttribute(all.uv, 2));
    g.setAttribute('stain', new THREE.Float32BufferAttribute(all.st, 1)); g.setAttribute('lamp', new THREE.Float32BufferAttribute(all.lp, 4)); g.setAttribute('color', new THREE.Float32BufferAttribute(all.col, 4));
    g.setIndex(base > 65535 ? new THREE.Uint32BufferAttribute(all.idx, 1) : new THREE.Uint16BufferAttribute(all.idx, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
  tris() { let n = 0; for (const b of this.m.values()) n += b.idx.length / 3; return n; }
}
function puv(p, out) { const ax = Math.abs(out[0]), ay = Math.abs(out[1]), az = Math.abs(out[2]); return ay >= ax && ay >= az ? [p[0], -p[2]] : ax >= az ? [p[2], p[1]] : [p[0], p[1]]; }
function nrm(a, b, c) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l];
}

// A wall on one face of a volume, cut by rectangular holes: outer face, inner face, reveals and end caps. The same hole
// makes the window seen from outside and from inside. F = face frame (O, U, N in volume space).
// o: { ua, ub, v0, v1, t, holes:[{u0,u1,v0,v1,sill}], outer, inner, ubreaks, vbreaks, innerLamp(u,v), capA, capB }
export function wallFace(B, F, o) {
  const P = (u, v, dep) => [F.O[0] + F.U[0] * u - F.N[0] * dep, v, F.O[2] + F.U[2] * u - F.N[2] * dep];
  const xs = new Set([o.ua, o.ub]), ys = new Set([o.v0, o.v1]);
  const holes = o.holes.map(h => ({ ...h, u0: Math.max(o.ua, h.u0), u1: Math.min(o.ub, h.u1), v0: Math.max(o.v0, h.v0), v1: Math.min(o.v1, h.v1) })).filter(h => h.u1 - h.u0 > 0.01 && h.v1 - h.v0 > 0.01);
  for (const h of holes) { xs.add(h.u0); xs.add(h.u1); ys.add(h.v0); ys.add(h.v1); }
  for (const u of o.ubreaks || []) if (u > o.ua + 0.02 && u < o.ub - 0.02) xs.add(u);
  for (const v of o.vbreaks || []) if (v > o.v0 + 0.02 && v < o.v1 - 0.02) ys.add(v);
  const X = [...xs].sort((a, b) => a - b), Y = [...ys].sort((a, b) => a - b), t = o.t;
  const inHole = (u, v) => holes.find(h => u > h.u0 && u < h.u1 && v > h.v0 && v < h.v1);
  const stainAt = (u0, u1, v) => { let s = 0; for (const h of holes) if (h.sill && u0 >= h.u0 - 1e-3 && u1 <= h.u1 + 1e-3 && v <= h.v0 + 1e-3) s = Math.max(s, 1 - (h.v0 - v) / 2.2); return Math.max(0, s); };
  for (let i = 0; i < X.length - 1; i++) for (let j = 0; j < Y.length - 1; j++) {
    const ua = X[i], ub = X[i + 1], va = Y[j], vb = Y[j + 1];
    if (ub - ua < 1e-4 || vb - va < 1e-4 || inHole((ua + ub) / 2, (va + vb) / 2)) continue;
    const sb = stainAt(ua, ub, va), st = stainAt(ua, ub, vb);
    B.quad(o.outer, P(ua, va, 0), P(ub, va, 0), P(ub, vb, 0), P(ua, vb, 0), [[ua, va], [ub, va], [ub, vb], [ua, vb]], [sb, sb, st, st]);
    if (o.inner && t > 0) B.quad(o.inner, P(ub, va, t), P(ua, va, t), P(ua, vb, t), P(ub, vb, t), [[ub, va], [ua, va], [ua, vb], [ub, vb]], null, o.innerLamp ? o.innerLamp((ua + ub) / 2, (va + vb) / 2) : null);
  }
  if (t <= 0) return;
  const rv = o.reveal || o.outer;
  for (const h of holes) { // reveals: the four sides of the hole through the wall (not where the hole meets the wall edge)
    if (h.v0 > o.v0 + 1e-3) B.quad(rv, P(h.u0, h.v0, 0), P(h.u1, h.v0, 0), P(h.u1, h.v0, t), P(h.u0, h.v0, t), [[h.u0, 0], [h.u1, 0], [h.u1, t], [h.u0, t]]);
    if (h.v1 < o.v1 - 1e-3) B.quad(rv, P(h.u1, h.v1, 0), P(h.u0, h.v1, 0), P(h.u0, h.v1, t), P(h.u1, h.v1, t), [[h.u1, 0], [h.u0, 0], [h.u0, t], [h.u1, t]]);
    if (h.u0 > o.ua + 1e-3) B.quad(rv, P(h.u0, h.v1, 0), P(h.u0, h.v0, 0), P(h.u0, h.v0, t), P(h.u0, h.v1, t), [[h.v1, 0], [h.v0, 0], [h.v0, t], [h.v1, t]]);
    if (h.u1 < o.ub - 1e-3) B.quad(rv, P(h.u1, h.v0, 0), P(h.u1, h.v1, 0), P(h.u1, h.v1, t), P(h.u1, h.v0, t), [[h.v0, 0], [h.v1, 0], [h.v1, t], [h.v0, t]]);
  }
  // end caps (the wall's own ends where nothing covers them), split around holes that reach the end
  const cap = (u, sign) => {
    const ys2 = [o.v0]; for (const h of holes) if (Math.abs((sign < 0 ? h.u0 : h.u1) - u) < 1e-3) { ys2.push(h.v0, h.v1); } ys2.push(o.v1);
    for (let i = 0; i + 1 < ys2.length; i += 2) { const a = ys2[i], b = ys2[i + 1]; if (b - a < 1e-3) continue;
      if (sign < 0) B.quad(o.outer, P(u, a, t), P(u, a, 0), P(u, b, 0), P(u, b, t), [[t, a], [0, a], [0, b], [t, b]]);
      else B.quad(o.outer, P(u, a, 0), P(u, a, t), P(u, b, t), P(u, b, 0), [[0, a], [t, a], [t, b], [0, b]]); }
  };
  if (o.capA) cap(o.ua, -1); if (o.capB) cap(o.ub, 1);
}

// plan outlines. Canonical loop order (what ring() needs for outward walls): along the front edge (z = +d/2) toward +x,
// then down the right side toward -z, i.e. front-left -> front-right -> back-right -> back-left.
export function roundedRect(w, d, r, seg = 6, notch = 0, nw = 4, nx = 0) {
  r = Math.max(0, Math.min(r, w / 2 - 0.01, d / 2 - 0.01));
  let loop = [];
  if (r <= 0.02) loop = [[-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]];
  else {
    const corners = [[w / 2 - r, d / 2 - r, Math.PI / 2], [w / 2 - r, -d / 2 + r, 0], [-w / 2 + r, -d / 2 + r, -Math.PI / 2], [-w / 2 + r, d / 2 - r, -Math.PI]];
    for (const [cx, cz, a0] of corners) for (let i = 0; i <= seg; i++) { const a = a0 - (i / seg) * Math.PI / 2; loop.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); }
  }
  if (notch > 0) loop = cutNotch(loop, d, notch, nw, nx);
  return loop;
}
// insert a rounded inward bay of depth `notch` into the straight front edge between x = nx - nw/2 and nx + nw/2
function cutNotch(loop, d, notch, nw, nx) {
  const x0 = nx - nw / 2, x1 = nx + nw / 2, zf = d / 2, bay = [], seg = 10;
  for (let i = 0; i <= seg; i++) { const a = Math.PI * i / seg; bay.push([x0 + nw / 2 - Math.cos(a) * nw / 2, zf - Math.sin(a) * notch]); }
  const out = [];
  for (let i = 0; i < loop.length; i++) {
    const p = loop[i], q = loop[(i + 1) % loop.length]; out.push(p);
    if (Math.abs(p[1] - zf) < 1e-3 && Math.abs(q[1] - zf) < 1e-3 && p[0] <= x0 && q[0] >= x1) out.push(...bay);
  }
  return out;
}
export function inset(loop, d) { // crude offset of a convex-ish loop toward its centroid
  const cx = loop.reduce((s, p) => s + p[0], 0) / loop.length, cz = loop.reduce((s, p) => s + p[1], 0) / loop.length;
  return loop.map(p => { const dx = p[0] - cx, dz = p[1] - cz, l = Math.hypot(dx, dz) || 1; return [p[0] - dx / l * d, p[1] - dz / l * d]; });
}
export function loopArea(loop) { let a = 0; for (let i = 0; i < loop.length; i++) { const p = loop[i], q = loop[(i + 1) % loop.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }
