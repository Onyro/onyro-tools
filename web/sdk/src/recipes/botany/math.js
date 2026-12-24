// Small shared helpers for the botany recipes (pure JS, no three.js, so node tools and workers can use them).
import { mulberry32Raw } from '../../attrs/noise.js';
export const TAU = Math.PI * 2, RAD = Math.PI / 180, GOLDEN = 137.50776405 * RAD;
export const mulberry = (s) => mulberry32Raw(s);
export const hashSeed = (str, i = 0) => { let h = 0x9E3779B9 ^ i; str = String(str); for (let k = 0; k < str.length; k++) h = Math.imul(h ^ str.charCodeAt(k), 0x85EBCA6B); h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); h ^= h >>> 12; return h >>> 0; };
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a || 1e-9), 0, 1); return t * t * (3 - 2 * t); };
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** rotate v about unit axis k by angle a (Rodrigues) */
export const rot = (v, k, a) => { const c = Math.cos(a), s = Math.sin(a), d = dot(k, v) * (1 - c), x = cross(k, v); return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d]; };
/** any unit vector perpendicular to d */
export const perp = (d) => norm(cross(d, Math.abs(d[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0]));
export const gauss = (rng) => Math.sqrt(-2 * Math.log(Math.max(rng(), 1e-9))) * Math.cos(TAU * rng());
/** '#rrggbb' -> [r, g, b] 0..1 (sRGB values, not linearised) */
export const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
export const toHex = (c) => '#' + c.map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join('');
export const mixHex = (a, b, t) => toHex(mix3(hex(a), hex(b), t));
/** Catmull-Rom through points (arrays of any length), t in [0, 1] over the whole polyline */
export function catmull(P, t) {
  const n = P.length - 1, s = clamp(t, 0, 1) * n, i = Math.min(Math.floor(s), n - 1), f = s - i, p0 = P[Math.max(i - 1, 0)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(i + 2, n)];
  return p1.map((_, k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * f + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * f * f + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * f * f * f));
}
