// Curve parameters (schema type 'curve'): a handful of control points the lab's curve editor edits and a recipe reads. Pure JS, no three.js. The DATA is the parameter (points in a few floats); nothing here touches a shader:
// a recipe samples the curve on the CPU into the rest pose / per-point widths of its strands, which live in storage buffers, so every curve shares the recipe's one pipeline.
//   point = [x, y] or [x, y, 1]  (a third entry of 1 makes the point SHARP: the curve has a corner there; otherwise it is smooth, Catmull-Rom)
//   point = [x, y, sharp, ox, oy, ix, iy]  four more numbers are the point's two tangent HANDLES, as offsets from the point in the curve's own units (out: toward the next point, in: toward the previous one),
//             like the handles of a Bezier anchor in Figma. A point without them keeps the automatic tangent, so every older point list draws exactly the curve it always did.
//   schema:  { type: 'curve', default: [[0,0],[0.5,1],[1,0]], desc, curve: { kind: 'path' | 'ramp', title, x: [0, 1], y: [0, 1.6], min: 3, max: 12, grounded: true, axes: ['along the span', 'height'] } }
//     kind 'path'  a free line in a plane (x and y both free, x need not increase: an overhang is allowed, and the line may fold back over itself); grounded: the first and last point stay at y = 0 (the pins on the ground)
//     closed: true (a path only)  the line runs on from its last point back to its first: a closed outline (a cross-section), its tangents wrapping round; every point may be moved or removed
//     kind 'ramp'  a function of x (x increases along the points, y is the value there): a profile along a length, like a Houdini ramp (its handles are kept pointing along x, so it stays a function)
export const isSharp = (p) => p[2] === 1 || p[2] === true;
/** does this point carry its own tangent handles? */
export const hasHandle = (p) => p.length >= 7 && [3, 4, 5, 6].every((j) => Number.isFinite(+p[j]));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const r4 = (v) => Math.round(+v * 1e4) / 1e4;
/** is this the declared default (so the recipe can keep its analytic shape and nothing changes)? */
export const isDefaultCurve = (pts, def) => !Array.isArray(pts) || same(pts, def);

/** the Hermite slope of point i for the segment leaving it (side > 0) or arriving at it (side < 0): the point's own handle, or the automatic one (Catmull-Rom, one-sided at the ends and at sharp points) */
function slope(pts, P, i, side, closed = false) {
  const N = P.length; if (hasHandle(pts[i])) return side > 0 ? [3 * pts[i][3], 3 * pts[i][4]] : [-3 * pts[i][5], -3 * pts[i][6]];
  if (closed && N > 2) { const a = P[(i - 1 + N) % N], b = P[(i + 1) % N]; if (isSharp(pts[i])) return side < 0 ? [P[i][0] - a[0], P[i][1] - a[1]] : [b[0] - P[i][0], b[1] - P[i][1]]; return [(b[0] - a[0]) / 2, (b[1] - a[1]) / 2]; }
  if (i === 0) return [P[1][0] - P[0][0], P[1][1] - P[0][1]]; if (i === N - 1) return [P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]];
  if (isSharp(pts[i])) return side < 0 ? [P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]] : [P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]]; return [(P[i + 1][0] - P[i - 1][0]) / 2, (P[i + 1][1] - P[i - 1][1]) / 2];
}
/** the two handles of point i as offsets from it ({ o: out, i: in, auto }): its own if it has them, else the automatic ones (a third of the slope); the first point has no in handle, the last no out handle (null) */
export function handlesOf(pts, i, closed = false) {
  const P = pts.map((p) => [+p[0], +p[1]]), N = P.length, so = closed || i < N - 1 ? slope(pts, P, i, 1, closed) : null, si = closed || i > 0 ? slope(pts, P, i, -1, closed) : null;
  return { o: so && [so[0] / 3, so[1] / 3], i: si && [-si[0] / 3, -si[1] / 3], auto: !hasHandle(pts[i]) };
}
/** the point with both handles written (o and i offsets); the sharp flag is kept */
export const withHandles = (p, o, i) => [p[0], p[1], isSharp(p) ? 1 : 0, r4(o[0]), r4(o[1]), r4(i[0]), r4(i[1])];
/** the point without handles (automatic tangents again) */
export const noHandles = (p) => (isSharp(p) ? [p[0], p[1], 1] : [p[0], p[1]]);

/** the curve through the points as a polyline: n samples per segment (cubic Hermite with Catmull-Rom tangents, or the points' own handles; one-sided at the ends, cut at sharp points).
 *  closed: one more segment from the last point back to the first, the tangents wrapping round (the polyline ends where it began) */
export function sampleCurve(pts, n = 16, closed = false) {
  const P = pts.map((p) => [+p[0], +p[1]]), N = P.length; if (N < 2) return P.slice(); closed = closed && N > 2;
  const out = [P[0].slice()];
  for (let i = 0; i < (closed ? N : N - 1); i++) { const j = (i + 1) % N, a = P[i], b = P[j], ma = slope(pts, P, i, 1, closed), mb = slope(pts, P, j, -1, closed);
    for (let s = 1; s <= n; s++) { const t = s / n, t2 = t * t, t3 = t2 * t, h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2; out.push([h00 * a[0] + h10 * ma[0] + h01 * b[0] + h11 * mb[0], h00 * a[1] + h10 * ma[1] + h01 * b[1] + h11 * mb[1]]); } }
  return out;
}
/** does the line run back over its own x (a fold, an overhang)? A ramp never does; a path may. */
export function foldsBack(pts) { const poly = sampleCurve(pts, 12); for (let i = 1; i < poly.length; i++) if (poly[i][0] < poly[i - 1][0] - 1e-4) return true; return false; }
/** m + 1 points evenly spaced by arc length along a polyline (plane scaled by sx, sy first, so lengths are in the units the strand lives in); returns { pts, length } */
export function resampleCurve(poly, m, sx = 1, sy = 1) {
  const acc = [0]; for (let i = 1; i < poly.length; i++) acc.push(acc[i - 1] + Math.hypot((poly[i][0] - poly[i - 1][0]) * sx, (poly[i][1] - poly[i - 1][1]) * sy));
  const L = acc[acc.length - 1] || 1e-9, pts = []; let j = 0;
  for (let k = 0; k <= m; k++) { const d = (L * k) / m; while (j < poly.length - 2 && acc[j + 1] < d) j++; const seg = acc[j + 1] - acc[j] || 1e-9, f = Math.min(1, Math.max(0, (d - acc[j]) / seg)); pts.push([poly[j][0] + (poly[j + 1][0] - poly[j][0]) * f, poly[j][1] + (poly[j + 1][1] - poly[j][1]) * f]); }
  return { pts, length: L };
}
/** the value of a ramp at x (the curve through its points, y at that x) */
export function rampAt(pts, x) {
  const poly = sampleCurve(pts, 24); if (x <= poly[0][0]) return poly[0][1]; for (let i = 1; i < poly.length; i++) if (poly[i][0] >= x) { const a = poly[i - 1], b = poly[i], f = (x - a[0]) / ((b[0] - a[0]) || 1e-9); return a[1] + (b[1] - a[1]) * f; } return poly[poly.length - 1][1];
}
/** keep a handle inside what the curve allows: not longer than 1.5 times the field, and on a ramp pointing along x (out forward, in backward) by no more than the gap to the neighbour, so the line stays a function of x. h: [dx, dy]; dir +1 out, -1 in; gap: the x distance to the neighbour (ramps only) */
export function limitHandle(h, dir, spec = {}, gap = 0) {
  const [x0, x1] = spec.x ?? [0, 1], [y0, y1] = spec.y ?? [0, 1]; let [dx, dy] = h;
  if (spec.kind === 'ramp') { dx = dir > 0 ? Math.max(0, dx) : Math.min(0, dx); if (Math.abs(dx) > gap) { const k = gap / Math.abs(dx); dx *= k; dy *= k; } }
  const lx = 1.5 * (x1 - x0), ly = 1.5 * (y1 - y0), k = Math.min(1, lx / (Math.abs(dx) || 1e-9), ly / (Math.abs(dy) || 1e-9)); return [r4(dx * k), r4(dy * k)];
}
/** keep a curve inside its declared limits: points sorted by x for a ramp, y in range, a grounded path's ends at y = 0, the count between min and max, handles kept (and held to the limits above) */
export function clampCurve(pts, spec = {}) {
  const [x0, x1] = spec.x ?? [0, 1], [y0, y1] = spec.y ?? [0, 1], cl = (v, a, b) => Math.max(a, Math.min(b, v)); let out = (Array.isArray(pts) ? pts : []).filter((p) => Array.isArray(p) && Number.isFinite(+p[0]) && Number.isFinite(+p[1])).map((p) => {
    const q = [cl(+p[0], x0, x1), cl(+p[1], y0, y1)], h = hasHandle(p); if (isSharp(p) || h) q.push(isSharp(p) ? 1 : 0); if (h) q.push(+p[3], +p[4], +p[5], +p[6]); return q; });
  if (spec.kind === 'ramp') out.sort((a, b) => a[0] - b[0]); if (spec.max) out = out.slice(0, spec.max); if (spec.grounded && !spec.closed && out.length) { out[0][1] = 0; out[out.length - 1][1] = 0; }
  out.forEach((q, i) => { if (q.length < 7) return; const o = limitHandle([q[3], q[4]], 1, spec, i < out.length - 1 ? out[i + 1][0] - q[0] : 0), n = limitHandle([q[5], q[6]], -1, spec, i > 0 ? q[0] - out[i - 1][0] : 0); q[3] = o[0]; q[4] = o[1]; q[5] = n[0]; q[6] = n[1]; });
  return out;
}
/** the signed area inside a closed polyline (positive: counter-clockwise, x right and y up) */
export function curveArea(poly) { let a = 0; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }
/** how a path turns as it goes (radians, unwrapped, from its first heading) at m + 1 points evenly spaced by arc length; y scaled by sy first, so the turns are the ones the drawing shows.
 *  -> { angle: [..], total, most (the furthest it turns either way) } */
export function curveTurning(pts, m = 64, sy = 1) {
  const R = resampleCurve(sampleCurve(pts, 16), m, 1, sy).pts, hd = (k) => Math.atan2((R[k + 1][1] - R[k][1]) * sy, R[k + 1][0] - R[k][0]), ang = [0]; let prev = hd(0), acc = 0, mx = 0, mn = 0;
  for (let k = 1; k < m; k++) { const h = hd(k); let d = h - prev; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; acc += d; prev = h; ang.push(acc); mx = Math.max(mx, acc); mn = Math.min(mn, acc); }
  ang.push(acc); return { angle: ang, total: acc, most: mx > -mn ? mx : mn };
}
