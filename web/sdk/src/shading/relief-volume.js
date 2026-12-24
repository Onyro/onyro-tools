// relief-volume.js: the small baked 3D noise the close detail reads. Four families side by side, each a 32 x 32 x 32 tile that repeats: grain (mineral, plaster, skin), crease (bark, flesh, rock: rounded crests, sharp valleys), pits (stone, coral, rust: a few holes of mixed sizes in a grained face; half the cells have none, or it reads as Swiss cheese) and beads (moss, leather, scales: round lumps, tight joints). One texel holds the height in r (mean 0, about -1 to 1) and its exact slope in g b a (per tile), so ONE fetch gives the relief AND its bump: no second tap and no screen derivative. Half-float RGBA, 1.1 MB, one a page, baked on the CPU in slices between frames (90 steps, about 4 ms each on a busy PC); until the last one lands it is all zero, and zero is no change, so the detail appears by itself and nothing compiles again. The method (a packed volume, one fetch an octave) is Burrow's; the noises, the families and the packing are ours.
import { periodicNoise } from './breakup-volume.js';
/*
 * a fifth tile, not a family of the close detail: CELLS, for plates, flakes and dashes (botany/bark-real.js). Four cells a tile; r = the distance to the nearest border (F2 - F1, in cells), g = the
 * distance to the cell's own point, b and a = two numbers of the cell's own (0 to 1). One read instead of a 27-cell search, and the warp comes from the grain tile beside it: no new texture, no new binding (0.27 MB)
 */
export const RELIEF_VOLUME = { size: 32, seed: 733, families: ['grain', 'crease', 'pits', 'beads'], cells: 4 };
/** the depth of the texture: each family's tile with one guard slice either side, so the filter never reads the next family */
export const RELIEF_DEPTH = (RELIEF_VOLUME.size + 2) * (RELIEF_VOLUME.families.length + 1);
const h01 = (x, y, z, c, s) => { let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(z | 0, 0x9e3779b1) ^ Math.imul((c + 1) * 7919 + s, 0x85ebca6b); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); h ^= h >>> 15; return (h >>> 0) / 4294967296; };
/** the deepest hole over a point: each cell's point has a hole of its own radius, half of them none, with a rim that is round at the lip and level at the floor */
function holeAt(x, y, z, per, seed) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), m = (i) => ((i % per) + per) % per; let a = 0;
  for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const p = m(X + i), q = m(Y + j), r = m(Z + k), R = Math.max(0, h01(p, q, r, 5, seed) - 0.45) * 0.75; if (R < 0.04) continue; const d = Math.hypot(X + i + 0.15 + 0.7 * h01(p, q, r, 2, seed) - x, Y + j + 0.15 + 0.7 * h01(p, q, r, 3, seed) - y, Z + k + 0.15 + 0.7 * h01(p, q, r, 4, seed) - z) / R; if (d < 1) { const t = 1 - d, s = t * t * (3 - 2 * t); a = Math.max(a, s * Math.min(1, 0.45 + R * 1.6)); } }
  return a;
}
/** the distance to the nearest of a jittered lattice's points (one a cell, per cells a tile), in cells */
function cellDist(x, y, z, per, seed) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), m = (i) => ((i % per) + per) % per; let a = 9;
  for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const p = m(X + i), q = m(Y + j), r = m(Z + k), d = Math.hypot(X + i + 0.15 + 0.7 * h01(p, q, r, 2, seed) - x, Y + j + 0.15 + 0.7 * h01(p, q, r, 3, seed) - y, Z + k + 0.15 + 0.7 * h01(p, q, r, 4, seed) - z); if (d < a) a = d; }
  return a;
}
/** the cell under a point (a jittered lattice of per cells a tile): [F2 - F1, F1, its first number, its second] */
export function cellAt(x, y, z, per, seed) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), m = (i) => ((i % per) + per) % per; let a = 9, b = 9, id = [0, 0];
  for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const p = m(X + i), q = m(Y + j), r = m(Z + k), d = Math.hypot(X + i + 0.08 + 0.84 * h01(p, q, r, 2, seed) - x, Y + j + 0.08 + 0.84 * h01(p, q, r, 3, seed) - y, Z + k + 0.08 + 0.84 * h01(p, q, r, 4, seed) - z); if (d < a) { b = a; a = d; id = [h01(p, q, r, 6, seed), h01(p, q, r, 7, seed)]; } else if (d < b) b = d; }
  return [b - a, a, id[0], id[1]];
}
/** one family's height at a point of its tile (0..1 each way), before it is levelled: 4 cells a tile, a softer 8 on top */
export function familyHeight(k, u, v, w, seed) {
  const a = periodicNoise(u * 4, v * 4, w * 4, 4, 0, seed), b = periodicNoise(u * 8, v * 8, w * 8, 8, 1, seed); if (k === 0) return 0.7 * a + 0.8 * b; if (k === 1) return Math.sqrt(a * a + 0.004) * 2.2 + 0.45 * b;
  if (k === 2) return 0.45 * a + 0.6 * b - 1.1 * holeAt(u * 4, v * 4, w * 4, 4, seed);
  const d = cellDist(u * 4, v * 4, w * 4, 4, seed); return Math.max(0, 1 - (d / 0.62) ** 2) + 0.2 * b;
}
/** a slice of a family's heights */
const slice = (k, z, n, seed, H) => { for (let y = 0, i = z * n * n; y < n; y++) for (let x = 0; x < n; x++, i++) H[i] = familyHeight(k, x / n, y / n, z / n, seed); };
/** heights levelled (mean 0, two standard deviations at about 0.9) and their slopes, packed as the texture holds them */
function pack(H, n, k, put, z0 = -1, z1 = n) {
  let s = 0, q = 0; for (const h of H) s += h; s /= H.length; for (const h of H) q += (h - s) ** 2; const g = 1 / (2.2 * Math.sqrt(q / H.length)), w = (i) => ((i % n) + n) % n, at = (x, y, z) => (H[(w(z) * n + w(y)) * n + w(x)] - s) * g;
  for (let z = z0; z <= z1; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = (((k * (n + 2) + z + 1) * n + y) * n + x) * 4; put(o, at(x, y, z), (at(x + 1, y, z) - at(x - 1, y, z)) * n / 2, (at(x, y + 1, z) - at(x, y - 1, z)) * n / 2, (at(x, y, z + 1) - at(x, y, z - 1)) * n / 2); }
}
const cache = new WeakMap(), later = (f) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => f()) : setTimeout(f, 0));
/** the volume as a three.js Data3DTexture, once per THREE: returned at once and all zero, filled between frames; tex.userData.ready resolves when the last family lands */
export function reliefVolume(THREE) {
  let t = cache.get(THREE); if (t) return t; const { size: n, families: F, seed } = RELIEF_VOLUME, d = new Uint16Array(n * n * RELIEF_DEPTH * 4), to = THREE.DataUtils.toHalfFloat;
  t = new THREE.Data3DTexture(d, n, n, RELIEF_DEPTH); t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.generateMipmaps = false; t.name = 'relief-volume'; t.needsUpdate = true;
  let done, cz = 0, k = 0, z = 0, H = new Float32Array(n * n * n); t.userData.ready = new Promise((r) => { done = r; });
  const put = (o, h, x, y, w) => { d[o] = to(h); d[o + 1] = to(x); d[o + 2] = to(y); d[o + 3] = to(w); }; let pz = -1;
  const cells = () => { for (let i = 0; i < 2 && cz < n + 2; i++, cz++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) put((((F.length * (n + 2) + cz) * n + y) * n + x) * 4, ...cellAt(x / n * 4, y / n * 4, ((cz - 1 + n) % n) / n * 4, 4, seed + 977)); };
  const step = () => {
    if (k < F.length) { if (z < n) { for (let i = 0; i < 2 && z < n; i++, z++) slice(k, z, n, seed + k * 91, H); return later(step); } pack(H, n, k, put, pz, Math.min(n, pz + 5)); pz += 6; if (pz <= n) return later(step); k++; z = 0; pz = -1; return later(step); }
    if (cz < n + 2) { cells(); return later(step); } t.needsUpdate = true; t.userData.baked = true; done(t); };
  cache.set(THREE, t); later(step); return t;
}
