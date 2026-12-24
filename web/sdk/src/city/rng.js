// Deterministic hashing for the endless city: every number the generator uses is a pure function of (seed, integer coordinates, a salt), never of the order chunks are built in.
// Integer arithmetic only (Math.imul, shifts): the same bits in a Worker, on the main thread, in Node and on another machine. No Math.sin/cos in anything that must match across machines.
import { mulberry32Raw } from '../attrs/noise.js';

const fmix = (h) => { h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return h >>> 0; };
/** Hash any number of integers to an unsigned 32-bit integer. */
export function hash(...v) {
  let h = 0x9e3779b9;
  for (let i = 0; i < v.length; i++) { h = Math.imul(h ^ (v[i] | 0), 0xcc9e2d51); h = (h << 15) | (h >>> 17); h = Math.imul(h, 0x1b873593); h = fmix(h + i); }
  return h >>> 0;
}
/** Hash to a float in [0, 1). */
export const hash01 = (...v) => hash(...v) / 4294967296;
export const h2 = (a, b, c = 0, d = 0) => { let h = Math.imul((a | 0) ^ 0x68e31da4, 0xcc9e2d51); h = fmix(h ^ Math.imul((b | 0) + 0x1b56c4e9, 0x1b873593)); h = fmix(h ^ Math.imul((c | 0) + 0x7f4a7c15, 0x85ebca6b)); return fmix(h ^ Math.imul((d | 0) + 0x2545f491, 0xc2b2ae35)); };
export const r2 = (a, b, c = 0, d = 0) => h2(a, b, c, d) / 4294967296;
/** mulberry32 stream from a 32-bit seed. */
export function stream(seed) { let a = seed >>> 0; return mulberry32Raw(a); }
export const mix32 = fmix;

/** Smooth value noise in 2D, 0..1, pure function of (seed, x, z). Lattice hashes + quintic blend; uses only +,-,*,floor so it is bit-identical everywhere. */
export function vnoise(seed, x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi, u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const a = r2(seed, xi, zi), b = r2(seed, xi + 1, zi), c = r2(seed, xi, zi + 1), d = r2(seed, xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(seed, x, z, oct = 3) { let s = 0, a = 0.5, t = 0, f = 1; for (let i = 0; i < oct; i++) { s += vnoise(seed + i * 101, x * f, z * f) * a; t += a; a *= 0.5; f *= 2.03; } return s / t; }

/** FNV-1a over a typed array's bytes, folded into a running 32-bit value (for geometry hashes). */
export function hashBytes(arr, h = 0x811c9dc5) {
  const u8 = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
  for (let i = 0; i < u8.length; i++) h = Math.imul(h ^ u8[i], 0x01000193);
  return h >>> 0;
}
/** Fold a float list into a hash after quantising to 1 mm, so rounding noise below a millimetre never changes an id. */
export function hashFloats(list, h = 0x811c9dc5) { for (let i = 0; i < list.length; i++) h = Math.imul(h ^ (Math.round(list[i] * 1000) | 0), 0x01000193); return h >>> 0; }
