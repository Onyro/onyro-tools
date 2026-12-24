// Small shared helpers for the recipes: a seeded generator and a few vector bits. Pure JS, no three.js, so the planner / node tools can use them too.
import { mulberry32Raw } from '../attrs/noise.js';
export const TAU = Math.PI * 2;
/** mulberry32: a seeded generator, rng() in [0, 1). The same seed gives the same field on every machine. */
export const mulberry = (s) => mulberry32Raw(s);
/** A stable seed from a string and an index (the proxy id, so a proxy always grows the same way). */
export const hashSeed = (str, i = 0) => { let h = 0x9E3779B9 ^ i; for (let k = 0; k < str.length; k++) h = Math.imul(h ^ str.charCodeAt(k), 0x85EBCA6B); h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); h ^= h >>> 12; return h >>> 0; };
/** blend two '#rrggbb' colours (sRGB) */
export const mixHex = (a, b, t) => { const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), x = p(a), y = p(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const rangeOf = (rng, a, b) => a + (b - a) * rng();
export const v3 = { add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len: (a) => Math.hypot(a[0], a[1], a[2]),
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  /** rotate v about unit axis k by angle a (Rodrigues) */
  rot: (v, k, a) => { const c = Math.cos(a), s = Math.sin(a), d = (k[0] * v[0] + k[1] * v[1] + k[2] * v[2]) * (1 - c), x = [k[1] * v[2] - k[2] * v[1], k[2] * v[0] - k[0] * v[2], k[0] * v[1] - k[1] * v[0]];
    return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d]; } };
/** Resample a polyline (array of [x,y,z]) to n+1 points evenly spaced by arc length; returns { pts, length }. */
export function resample(poly, n) {
  const acc = [0]; for (let i = 1; i < poly.length; i++) acc.push(acc[i - 1] + v3.len(v3.sub(poly[i], poly[i - 1])));
  const L = acc[acc.length - 1] || 1e-6, out = []; let j = 0;
  for (let i = 0; i <= n; i++) { const d = L * i / n; while (j < poly.length - 2 && acc[j + 1] < d) j++; const seg = acc[j + 1] - acc[j] || 1e-6, f = clamp((d - acc[j]) / seg, 0, 1); out.push(v3.add(poly[j], v3.mul(v3.sub(poly[j + 1], poly[j]), f))); }
  return { pts: out, length: L };
}
/** Catmull-Rom point on a polyline of control points, t in [0, 1] (used to shape rest curves from a few control points). */
export function catmull(P, t) {
  const n = P.length - 1, s = clamp(t, 0, 1) * n, i = Math.min(Math.floor(s), n - 1), f = s - i, p0 = P[Math.max(i - 1, 0)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(i + 2, n)];
  return p1.map((_, k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * f + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * f * f + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * f * f * f));
}
