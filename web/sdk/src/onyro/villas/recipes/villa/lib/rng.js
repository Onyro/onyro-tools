import { mulberry32 as _mulberry32 } from '../../../../../attrs/noise.js';
// Seeded randomness. Pure JS, safe in a Worker.
export function mulberry32(a) {
  return _mulberry32(a);
}
export function hash(...xs) {
  let h = 2166136261 >>> 0;
  for (const x of xs) {
    const s = String(x);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    h ^= 0x9e3779b9; h = Math.imul(h ^ (h >>> 13), 0x85ebca6b) >>> 0;
  }
  return h >>> 0;
}
// a stream with helpers; `named(key)` gives an independent stream so adding a knob never shifts others
export function stream(seed) {
  const r = mulberry32(seed);
  const s = {
    f: r,
    range: (a, b) => a + (b - a) * r(),
    int: (a, b) => Math.floor(a + (b - a + 1) * r()),
    pick: arr => arr[Math.floor(r() * arr.length) % arr.length],
    chance: p => r() < p,
    jitter: (v, amt) => v * (1 + (r() * 2 - 1) * amt),
    named: key => stream(hash(seed, key)),
  };
  return s;
}
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const snap = (v, step) => step ? Math.round(v / step) * step : v;
