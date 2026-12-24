// Small shared helpers of the kit: vectors, the knob builders, the bar / block / turn shapes, paths (polylines, fillets, plates). Split out of parts.js so the detail parts (detail.js) and the deck parts share one copy.
// Pure JavaScript on the hard-surface kit's Part: it runs in a Worker, in Node and in the page.
import { T } from '../hard/kit.js';
import { sampleCurve } from '../curve.js';

export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(a[0], a[1], a[2]), unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const UP = [0, 1, 0], HALF_PI = Math.PI / 2, D2R = Math.PI / 180;
export const num = (d, desc, min, max, unit, extra = {}) => ({ type: 'number', default: d, min, max, desc, ...(unit ? { unit } : {}), ...extra });
export const int = (d, desc, min, max) => ({ type: 'integer', default: d, min, max, desc });

// ------------------------------------------------------------------------------------------------ small builders
/** a straight round bar from a to c, ends closed */
export function bar(b, a, c, r, x, sides = 10) { if (len(sub(c, a)) < 1e-5) return; b.tube({ pts: [a, add(a, mul(sub(c, a), 0.5)), c], r, sides: x.sides(sides), caps: true, part: x.label, crease: 0.5 }); }
/** a profile [[radius, height], ...] turned about Y */
export function turn(b, prof, x, seg = 20) { b.revolve({ prof: prof.map(([r, y]) => [y, Math.max(0, r)]), seg: x.sides(seg), axis: 'y', part: x.label, crease: 0.6 }); }
/** a closed cylinder of radius r from y0 to y1 about Y */
export const drum = (b, r, y0, y1, x, seg = 20) => turn(b, [[0, y0], [r, y0], [r, y1], [0, y1]], x, seg);
export const block = (b, s, c, x, round) => b.box({ s, c, round: round ?? Math.min(s[0], s[1], s[2]) * 0.12, part: x.label });
/** a 3x4 matrix with columns (ax, ay, az) at p */
export const basis = (ax, ay, az, p) => [ax[0], ay[0], az[0], p[0], ax[1], ay[1], az[1], p[1], ax[2], ay[2], az[2], p[2]];
/** the horizontal side of a path at each point: left of travel (cross(up, tangent)) */
export const sidesOf = (pts) => pts.map((p, i) => { const t = sub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]), s = cross(UP, [t[0], 0, t[2]]); return len(s) < 1e-8 ? [0, 0, 1] : unit(s); });
/** points every `step` metres along a polyline (the ends included), each with its tangent */
export function along(pts, step) {
  const acc = [0]; for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + len(sub(pts[i], pts[i - 1])));
  const L = acc[acc.length - 1], n = Math.max(1, Math.round(L / Math.max(step, 1e-3))), out = []; let j = 0;
  for (let k = 0; k <= n; k++) { const d = (L * k) / n; while (j < pts.length - 2 && acc[j + 1] < d) j++; const seg = acc[j + 1] - acc[j] || 1e-9, f = clamp((d - acc[j]) / seg, 0, 1); out.push({ p: add(pts[j], mul(sub(pts[j + 1], pts[j]), f)), t: unit(sub(pts[j + 1], pts[j])), d }); }
  return { pts: out, length: L };
}
/** a thin plate standing on a path (a bulwark, a kick plate): from y0 up by h, thickened by th to the LEFT of travel (cross(up, tangent)); faces outward, top and bottom closed */
export function plate(b, pts, y0, h, th, x) {
  const sd = sidesOf(pts);
  b.grid(pts.length, 4, (i, j) => { const p = pts[i], s = sd[i], o = j >= 2 ? th : 0, y = j === 1 || j === 2 ? y0 + h : y0; return [p[0] + s[0] * o, p[1] + y, p[2] + s[2] * o]; }, { closed: true, part: x.label, crease: 0.5, out: null });
}
/** a polyline with every corner rounded into an arc of radius R (pipe elbows); returns the points and the joints (where each elbow meets a straight) */
export function fillet(pts, R, x) {
  const out = [pts[0]], joints = [{ p: pts[0], t: unit(sub(pts[1], pts[0])) }];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1], c = pts[i], e = pts[i + 1], d0 = unit(sub(c, a)), d1 = unit(sub(e, c)), th = Math.acos(clamp(dot(d0, d1), -1, 1));
    if (th < 0.02) { out.push(c); continue; }
    const t = Math.min(R * Math.tan(th / 2), len(sub(c, a)) * 0.49, len(sub(e, c)) * 0.49), r = t / Math.tan(th / 2), p0 = sub(c, mul(d0, t)), p1 = add(c, mul(d1, t));
    const ctr = add(c, mul(unit(sub(d1, d0)), r / Math.cos(th / 2))), v0 = sub(p0, ctr), v1 = sub(p1, ctr), m = Math.max(2, Math.ceil((th / (Math.PI / 12)) * x.q)), s = Math.sin(th);
    for (let k = 0; k <= m; k++) { const u = k / m, w0 = Math.sin((1 - u) * th) / s, w1 = Math.sin(u * th) / s; out.push(add(ctr, add(mul(v0, w0), mul(v1, w1)))); }
    joints.push({ p: p0, t: d0 }, { p: p1, t: d1 });
  }
  out.push(pts[pts.length - 1]); joints.push({ p: pts[pts.length - 1], t: unit(sub(pts[pts.length - 1], pts[pts.length - 2])) });
  const clean = [out[0]]; for (const p of out.slice(1)) if (len(sub(p, clean[clean.length - 1])) > 1e-4) clean.push(p);
  return { pts: clean, joints };
}
/** a collar (flange, band) of radius r and width w centred at p along t */
export const collar = (b, p, t, r, w, x) => bar(b, sub(p, mul(t, w / 2)), add(p, mul(t, w / 2)), r, x, 14);

/** the polyline a path part follows: `path` (3D points, metres), else the knob `route` (a curve of the curve recipe in plan: [x, z] points, sharp ones make corners) at the knob `elevation` */
export function pathOf(P, path) {
  let pts = Array.isArray(path) && path.length > 1 && Array.isArray(path[0]) ? path.map((p) => [+p[0] || 0, +p[1] || 0, +p[2] || 0]) : null;
  if (!pts) { const c = Array.isArray(P.route) && P.route.length > 1 ? P.route : [[0, 0], [4, 0]]; pts = sampleCurve(c, 10).map(([px, pz]) => [px, P.elevation ?? 0, pz]); }
  const out = [pts[0]]; for (const p of pts.slice(1)) if (len(sub(p, out[out.length - 1])) > 1e-4) out.push(p);
  return out.length > 1 ? out : [pts[0], add(pts[0], [1, 0, 0])];
}
export const route = (def, desc) => ({ type: 'curve', default: def, desc, curve: { kind: 'path', title: 'Route', x: [-30, 30], y: [-30, 30], min: 2, max: 16, axes: ['x (m)', 'z (m)'] } });
