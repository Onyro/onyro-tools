// 2D polygon toolkit for the city generator: our own code, no dependencies (no Clipper, no CGAL, nothing GPL/LGPL).
// A polygon is { p: [x0, z0, x1, z1, ...], t: [tag0, tag1, ...] } in the ground plane (x, z). p is counter-clockwise by the shoelace rule (area > 0);
// t[i] tags the edge from vertex i to vertex i+1: 1 = faces a street (frontage), 0 = a cut inside the block (no frontage).
// Everything is a pure function of its inputs (no randomness, no global state), so results are identical wherever and whenever they are computed.

export const EPS = 1e-9;
export const area = (p) => { let a = 0; const n = p.length >> 1; for (let i = 0, j = n - 1; i < n; j = i++) a += p[2 * j] * p[2 * i + 1] - p[2 * i] * p[2 * j + 1]; return a * 0.5; };
export const perimeter = (p) => { let s = 0; const n = p.length >> 1; for (let i = 0, j = n - 1; i < n; j = i++) s += Math.hypot(p[2 * i] - p[2 * j], p[2 * i + 1] - p[2 * j + 1]); return s; };
export function centroid(p) {
  const n = p.length >> 1; let a = 0, cx = 0, cz = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) { const f = p[2 * j] * p[2 * i + 1] - p[2 * i] * p[2 * j + 1]; a += f; cx += (p[2 * j] + p[2 * i]) * f; cz += (p[2 * j + 1] + p[2 * i + 1]) * f; }
  if (Math.abs(a) < EPS) { let sx = 0, sz = 0; for (let i = 0; i < n; i++) { sx += p[2 * i]; sz += p[2 * i + 1]; } return [sx / n, sz / n]; }
  return [cx / (3 * a), cz / (3 * a)];
}
export function bbox(p) { let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (let i = 0; i < p.length; i += 2) { if (p[i] < x0) x0 = p[i]; if (p[i] > x1) x1 = p[i]; if (p[i + 1] < z0) z0 = p[i + 1]; if (p[i + 1] > z1) z1 = p[i + 1]; } return [x0, z0, x1, z1]; }
export function pointIn(p, x, z) { let c = false; const n = p.length >> 1; for (let i = 0, j = n - 1; i < n; j = i++) { const zi = p[2 * i + 1], zj = p[2 * j + 1]; if ((zi > z) !== (zj > z) && x < ((p[2 * j] - p[2 * i]) * (z - zi)) / (zj - zi) + p[2 * i]) c = !c; } return c; }
export const mk = (p, t) => ({ p, t: t ?? new Array(p.length >> 1).fill(1) });
export const copy = (poly) => ({ p: poly.p.slice(), t: poly.t.slice() });
/** Make a polygon counter-clockwise (reverses the vertices and the tags together). */
export function ensureCCW(poly) {
  if (area(poly.p) >= 0) return poly;
  const n = poly.p.length >> 1, p = new Array(n * 2), t = new Array(n);
  for (let i = 0; i < n; i++) { const k = n - 1 - i; p[2 * i] = poly.p[2 * k]; p[2 * i + 1] = poly.p[2 * k + 1]; t[i] = poly.t[(k - 1 + n) % n]; }
  return { p, t };
}
/** Drop vertices closer than `tol` to the previous one, or collinear ones when `collinear`; keeps tags consistent. */
export function tidy(poly, tol = 1e-4, collinear = false) {
  let p = poly.p, t = poly.t, n = p.length >> 1, changed = true;
  while (changed && n > 3) {
    changed = false;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, k = (i + 2) % n, dx = p[2 * j] - p[2 * i], dz = p[2 * j + 1] - p[2 * i + 1];
      let drop = -1;
      if (Math.hypot(dx, dz) < tol) drop = j;
      else if (collinear) { const ex = p[2 * k] - p[2 * j], ez = p[2 * k + 1] - p[2 * j + 1], cr = dx * ez - dz * ex; if (Math.abs(cr) < tol * (Math.hypot(dx, dz) + Math.hypot(ex, ez)) && dx * ex + dz * ez > 0 && t[i] === t[j]) drop = j; }
      if (drop >= 0) {
        // dropping a zero-length edge i->j: the vertex before it now leads along the edge that left j, so it takes j's tag; dropping a collinear vertex keeps the tag (both sides had the same one)
        const np = [], nt = []; for (let q = 0; q < n; q++) if (q !== drop) { np.push(p[2 * q], p[2 * q + 1]); nt.push(q === i && Math.hypot(dx, dz) < tol ? t[j] : t[q]); }
        p = np; t = nt; n--; changed = true; break;
      }
    }
  }
  return { p, t };
}

// ---------------------------------------------------------------- convex hull, oriented bounding box
function hull(pts) {   // pts: flat; returns flat hull, counter-clockwise
  const n = pts.length >> 1, idx = Array.from({ length: n }, (_, i) => i).sort((a, b) => pts[2 * a] - pts[2 * b] || pts[2 * a + 1] - pts[2 * b + 1]);
  const cr = (o, a, b) => (pts[2 * a] - pts[2 * o]) * (pts[2 * b + 1] - pts[2 * o + 1]) - (pts[2 * a + 1] - pts[2 * o + 1]) * (pts[2 * b] - pts[2 * o]);
  const lo = [], up = [];
  for (const i of idx) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], i) <= 0) lo.pop(); lo.push(i); }
  for (let k = idx.length - 1; k >= 0; k--) { const i = idx[k]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], i) <= 0) up.pop(); up.push(i); }
  lo.pop(); up.pop(); const h = lo.concat(up), out = []; for (const i of h) out.push(pts[2 * i], pts[2 * i + 1]); return out;
}
/** Minimum-area oriented rectangle of a polygon: { cx, cz, ux, uz (long axis), vx, vz (short axis), hu, hv (half extents, hu >= hv) }. */
export function obb(p) {
  const h = hull(p), n = h.length >> 1; let best = null;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, dx = h[2 * j] - h[2 * i], dz = h[2 * j + 1] - h[2 * i + 1], L = Math.hypot(dx, dz); if (L < EPS) continue;
    const ux = dx / L, uz = dz / L, vx = -uz, vz = ux; let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (let k = 0; k < n; k++) { const a = h[2 * k] * ux + h[2 * k + 1] * uz, b = h[2 * k] * vx + h[2 * k + 1] * vz; if (a < u0) u0 = a; if (a > u1) u1 = a; if (b < v0) v0 = b; if (b > v1) v1 = b; }
    const A = (u1 - u0) * (v1 - v0); if (!best || A < best.A - 1e-9) best = { A, ux, uz, vx, vz, u0, u1, v0, v1 };
  }
  if (!best) { const [x0, z0, x1, z1] = bbox(p); return { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, ux: 1, uz: 0, vx: 0, vz: 1, hu: (x1 - x0) / 2, hv: (z1 - z0) / 2 }; }
  let { ux, uz, vx, vz, u0, u1, v0, v1 } = best; let hu = (u1 - u0) / 2, hv = (v1 - v0) / 2; const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
  const cx = ux * cu + vx * cv, cz = uz * cu + vz * cv;
  if (hv > hu) { [ux, uz, vx, vz] = [vx, vz, -ux, -uz]; [hu, hv] = [hv, hu]; }
  return { cx, cz, ux, uz, vx, vz, hu, hv };
}

// ---------------------------------------------------------------- clip by a half plane (any simple polygon, concave too: it can return several pieces)
/** Keep the part of a counter-clockwise polygon where nx*x + nz*z <= d. Returns an array of polygons (CCW). New edges along the cut get tag `cutTag`. */
export function clipHalf(poly, nx, nz, d, cutTag = 0) {
  const P = poly.p, T = poly.t, n = P.length >> 1, s = new Float64Array(n); let nin = 0;
  for (let i = 0; i < n; i++) { let v = nx * P[2 * i] + nz * P[2 * i + 1] - d; if (v > -1e-9 && v < 1e-9) v = 1e-9; s[i] = v; if (v < 0) nin++; }
  if (nin === n) return [poly];
  if (nin === 0) return [];
  const nodes = [];   // { x, z, tag (of the edge leaving this node), kind: 0 vertex, 1 entry, 2 exit, q (position along the cut line) }
  const dx = -nz, dz = nx;   // the cut line direction: the kept side is on its left
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = s[i] < 0, b = s[j] < 0;
    if (a) nodes.push({ x: P[2 * i], z: P[2 * i + 1], tag: T[i], kind: 0, q: 0 });
    if (a !== b) {
      const l = s[i] / (s[i] - s[j]), x = P[2 * i] + (P[2 * j] - P[2 * i]) * l, z = P[2 * i + 1] + (P[2 * j + 1] - P[2 * i + 1]) * l, q = x * dx + z * dz;
      nodes.push(a ? { x, z, tag: cutTag, kind: 2, q } : { x, z, tag: T[i], kind: 1, q });
    }
  }
  const cross = nodes.map((nd, k) => ({ nd, k })).filter((c) => c.nd.kind !== 0).sort((u, v) => u.nd.q - v.nd.q);
  // the line is inside the polygon between crossing 2m and 2m+1: the exit at 2m connects to the entry at 2m+1
  const nextEntry = new Map(); for (let m = 0; m + 1 < cross.length; m += 2) { if (cross[m].nd.kind === 2 && cross[m + 1].nd.kind === 1) nextEntry.set(cross[m].k, cross[m + 1].k); }
  const used = new Uint8Array(nodes.length), out = [];
  for (let k0 = 0; k0 < nodes.length; k0++) {
    if (nodes[k0].kind !== 1 || used[k0]) continue;
    const p = [], t = []; let k = k0, guard = 0;
    while (guard++ < nodes.length + 4) {
      const nd = nodes[k]; used[k] = 1; p.push(nd.x, nd.z); t.push(nd.tag);
      if (nd.kind === 2) { const e = nextEntry.get(k); if (e === undefined) break; k = e; if (k === k0) break; continue; }
      k = (k + 1) % nodes.length; if (k === k0) break;
    }
    if (p.length >= 6 && area(p) > 1e-6) out.push(tidy({ p, t }, 1e-7));
  }
  return out;
}
/** Cut a polygon along the line through (px, pz) with direction (dx, dz), removing a strip `gap` wide (the street). Returns the pieces on both sides. */
export function cutStrip(poly, px, pz, dx, dz, gap, stripTag = 1) {
  const L = Math.hypot(dx, dz), nx = -dz / L, nz = dx / L, d = nx * px + nz * pz, h = gap / 2;
  return { left: clipHalf(poly, -nx, -nz, -(d + h), stripTag), right: clipHalf(poly, nx, nz, d - h, stripTag), nx, nz, d };
}

// ---------------------------------------------------------------- self-intersections: cut out the loops an offset can leave behind
function segInter(ax, az, bx, bz, cx, cz, dx, dz) {
  const r1 = bx - ax, r2 = bz - az, s1 = dx - cx, s2 = dz - cz, den = r1 * s2 - r2 * s1; if (Math.abs(den) < 1e-12) return null;
  const t = ((cx - ax) * s2 - (cz - az) * s1) / den, u = ((cx - ax) * r2 - (cz - az) * r1) / den; if (t <= 1e-9 || t >= 1 - 1e-9 || u <= 1e-9 || u >= 1 - 1e-9) return null;
  return [ax + r1 * t, az + r2 * t, t, u];
}
/** Remove the loops of a polygon that crosses itself: the pieces with the right winding survive. Returns an array of simple CCW polygons. */
export function simplify(poly, minArea = 0.05) {
  const work = [poly], out = [];
  for (let it = 0; work.length && it < 200; it++) {
    const cur = work.pop(), P = cur.p, T = cur.t, n = P.length >> 1; let hit = null;
    for (let i = 0; i < n && !hit; i++) {
      const i2 = (i + 1) % n;
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue; const j2 = (j + 1) % n, X = segInter(P[2 * i], P[2 * i + 1], P[2 * i2], P[2 * i2 + 1], P[2 * j], P[2 * j + 1], P[2 * j2], P[2 * j2 + 1]);
        if (X) { hit = { i, j, x: X[0], z: X[1] }; break; }
      }
    }
    if (!hit) { if (area(P) > minArea) out.push(cur); continue; }
    const { i, j, x, z } = hit, pa = [x, z], ta = [T[i]];
    for (let k = i + 1; k <= j; k++) { pa.push(P[2 * k], P[2 * k + 1]); ta.push(k < j ? T[k] : T[j]); }
    const pb = [], tb = [];
    for (let k = 0; k <= i; k++) { pb.push(P[2 * k], P[2 * k + 1]); tb.push(k < i ? T[k] : T[i]); }
    pb.push(x, z); tb.push(T[j]);
    for (let k = j + 1; k < n; k++) { pb.push(P[2 * k], P[2 * k + 1]); tb.push(T[k]); }
    // tags: an edge leaving the crossing point continues the edge it was cut from
    for (const [pp, tt] of [[pa, ta], [pb, tb]]) { if (pp.length >= 6 && area(pp) > minArea) work.push({ p: pp, t: tt }); }
  }
  return out;
}

// ---------------------------------------------------------------- inset (shrink) by a distance per edge
/** Shrink a CCW polygon: edge i moves inward by dist (a number or an array per edge). Miter joins; a reflex corner that would spike is bevelled. Returns an array of simple polygons (it may split, or vanish). */
export function inset(poly, dist, miterLimit = 3) {
  const P = poly.p, T = poly.t, n = P.length >> 1; if (n < 3) return [];
  const D = typeof dist === 'number' ? new Array(n).fill(dist) : dist;
  const nxs = new Float64Array(n), nzs = new Float64Array(n), exs = new Float64Array(n), ezs = new Float64Array(n);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, dx = P[2 * j] - P[2 * i], dz = P[2 * j + 1] - P[2 * i + 1], L = Math.hypot(dx, dz) || 1; exs[i] = dx / L; ezs[i] = dz / L; nxs[i] = -ezs[i]; nzs[i] = exs[i]; }
  const op = [], ot = [];
  for (let i = 0; i < n; i++) {
    const a = (i - 1 + n) % n, b = i, d0 = D[a], d1 = D[b], vx = P[2 * i], vz = P[2 * i + 1];
    const c0 = nxs[a] * vx + nzs[a] * vz + d0, c1 = nxs[b] * vx + nzs[b] * vz + d1, det = nxs[a] * nzs[b] - nzs[a] * nxs[b];
    // two edges that meet at a vertex: the offset lines cross at the miter point. When that point would be far (a sharp corner, or two nearly collinear edges inset by different distances: the step between a front and a side setback),
    // use the two feet of the perpendicular instead (a bevel / a step); a convex bevel leaves a small crossed loop that simplify() removes.
    const limit = miterLimit * Math.max(d0, d1, 0.01); let mx = 0, mz = 0, far = false;
    if (Math.abs(det) < 1e-7) far = Math.abs(d0 - d1) > 1e-6;
    else { mx = (c0 * nzs[b] - c1 * nzs[a]) / det; mz = (nxs[a] * c1 - nxs[b] * c0) / det; far = Math.hypot(mx - vx, mz - vz) > limit; }
    if (Math.abs(det) < 1e-7 && !far) { op.push(vx + nxs[b] * (d0 + d1) * 0.5, vz + nzs[b] * (d0 + d1) * 0.5); ot.push(T[b]); }
    else if (far) { op.push(vx + nxs[a] * d0, vz + nzs[a] * d0, vx + nxs[b] * d1, vz + nzs[b] * d1); ot.push(0, T[b]); }
    else { op.push(mx, mz); ot.push(T[b]); }
  }
  return simplify({ p: op, t: ot });
}

// ---------------------------------------------------------------- triangulation (ear clipping, concave polygons, O(n^2))
/** Triangles of a CCW polygon as vertex indices (flat, 3 per triangle). */
export function earClip(p) {
  const n = p.length >> 1, idx = Array.from({ length: n }, (_, i) => i), tris = []; let guard = 0;
  const cr = (a, b, c) => (p[2 * b] - p[2 * a]) * (p[2 * c + 1] - p[2 * b + 1]) - (p[2 * b + 1] - p[2 * a + 1]) * (p[2 * c] - p[2 * b]);
  const inTri = (a, b, c, q) => { const d1 = cr(a, b, q), d2 = cr(b, c, q), d3 = cr(c, a, q); return d1 >= -1e-12 && d2 >= -1e-12 && d3 >= -1e-12; };
  while (idx.length > 3 && guard++ < 4 * n + 20) {
    const m = idx.length; let clipped = false;
    for (let k = 0; k < m; k++) {
      const a = idx[(k + m - 1) % m], b = idx[k], c = idx[(k + 1) % m], c0 = cr(a, b, c);
      if (c0 <= 1e-12) { if (Math.abs(c0) <= 1e-12) { idx.splice(k, 1); clipped = true; break; } continue; }
      let ok = true; for (let q = 0; q < m && ok; q++) { const v = idx[q]; if (v === a || v === b || v === c) continue; if (inTri(a, b, c, v)) ok = false; }
      if (ok) { tris.push(a, b, c); idx.splice(k, 1); clipped = true; break; }
    }
    if (!clipped) { idx.splice(0, 1); }   // a degenerate polygon: drop a vertex and carry on
  }
  if (idx.length === 3) tris.push(idx[0], idx[1], idx[2]);
  return tris;
}

// ---------------------------------------------------------------- curves
/** Cubic Bezier point and tangent (x, z). */
export function bez(p0, p1, p2, p3, t) {
  const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  return [a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]];
}
/** Sample a cubic Bezier into n+1 points (flat) with cumulative arc length. */
export function sampleBez(p0, p1, p2, p3, n) {
  const pts = new Float64Array((n + 1) * 2), s = new Float64Array(n + 1);
  for (let i = 0; i <= n; i++) { const q = bez(p0, p1, p2, p3, i / n); pts[2 * i] = q[0]; pts[2 * i + 1] = q[1]; if (i) s[i] = s[i - 1] + Math.hypot(pts[2 * i] - pts[2 * i - 2], pts[2 * i + 1] - pts[2 * i - 1]); }
  return { pts, s, len: s[n] };
}
