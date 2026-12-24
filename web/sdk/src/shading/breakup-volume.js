// breakup-volume.js: the small baked, tileable 3D noise the colour breakup reads (breakup.js). 32 x 32 x 32 texels, half-float RGBA: FOUR independent noises, one per channel, each two octaves of periodic gradient noise (4 and 8 cells to the tile) normalised to -1..1, so one fetch in the shader is four decorrelated values. Baked once per page on the CPU, SLICED: about 65 ms of work in all (measured in node), done 2 layers of the volume at a time between frames (about 4 ms a slice), never one long task, never in a worker, nothing per frame. Until it is done the volume is all zero, and zero is no change: a first frame draws the plain colour, the breakup fades in when the last slice lands (tex.userData.ready resolves). The method of one packed volume, one fetch an octave, is Burrow's; the lattice and the packing are ours.
export const VOLUME = { size: 32, cells: [4, 8], seed: 1301 };
const cache = new WeakMap();

/** an integer hash of a lattice point and a channel -> 0..1 (a 32-bit mix; no sin, the same on every machine) */
function h01(x, y, z, c, seed) {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(z | 0, 0x9e3779b1) ^ Math.imul((c + 1) * 7919 + seed, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
/** periodic gradient noise: p in lattice units, per the period (whole cells); gradients are hashed unit-ish vectors; about -0.7..0.7 */
export function periodicNoise(x, y, z, per, c, seed) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), fx = x - X, fy = y - Y, fz = z - Z, u = fade(fx), v = fade(fy), w = fade(fz), wrap = (i) => ((i % per) + per) % per;
  const g = (ix, iy, iz, dx, dy, dz) => {
    const a = wrap(ix), b = wrap(iy), d = wrap(iz);
    return (h01(a, b, d, c * 3, seed) * 2 - 1) * dx + (h01(a, b, d, c * 3 + 1, seed) * 2 - 1) * dy + (h01(a, b, d, c * 3 + 2, seed) * 2 - 1) * dz;
  };
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(g(X, Y, Z, fx, fy, fz), g(X + 1, Y, Z, fx - 1, fy, fz), u), l(g(X, Y + 1, Z, fx, fy - 1, fz), g(X + 1, Y + 1, Z, fx - 1, fy - 1, fz), u), v),
    l(l(g(X, Y, Z + 1, fx, fy, fz - 1), g(X + 1, Y, Z + 1, fx - 1, fy, fz - 1), u), l(g(X, Y + 1, Z + 1, fx, fy - 1, fz - 1), g(X + 1, Y + 1, Z + 1, fx - 1, fy - 1, fz - 1), u), v), w);
}
/** one z layer of the four channels (Float32, size^2 x 4) before normalising; mx collects each channel's largest magnitude */
function bakeLayer(z, n, seed, out, mx) {
  const a = VOLUME.cells[0], b = VOLUME.cells[1], t = z / n;
  for (let y = 0, i = z * n * n * 4; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < 4; c++, i++) {
    const u = x / n, v = y / n, val = periodicNoise(u * a, v * a, t * a, a, c, seed) + 0.5 * periodicNoise(u * b, v * b, t * b, b, c, seed + 17);
    out[i] = val; if (Math.abs(val) > mx[c]) mx[c] = Math.abs(val);
  }
}
/** the four channels as Float32 (size^3 x 4), each scaled so its largest magnitude is 1 (all at once: the node test and a worker) */
export function bakeBreakupData(size = VOLUME.size, seed = VOLUME.seed) {
  const n = size, out = new Float32Array(n * n * n * 4), mx = [1e-9, 1e-9, 1e-9, 1e-9];
  for (let z = 0; z < n; z++) bakeLayer(z, n, seed, out, mx);
  for (let i = 0; i < out.length; i++) out[i] /= mx[i & 3];
  return out;
}
const later = (fn) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => fn()) : setTimeout(fn, 0));
/** the volume as a three.js Data3DTexture, once per THREE (half-float, linear, repeating): returned at once and all zero (no change), filled 2 layers a frame; tex.userData.ready is a promise of the last slice */
export function breakupVolume(THREE) {
  let t = cache.get(THREE); if (t) return t;
  const n = VOLUME.size, f = new Float32Array(n * n * n * 4), data = new Uint16Array(f.length), to = THREE.DataUtils.toHalfFloat, mx = [1e-9, 1e-9, 1e-9, 1e-9];
  t = new THREE.Data3DTexture(data, n, n, n);
  t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.name = 'breakup-volume'; t.needsUpdate = true;
  let z = 0, done; t.userData.ready = new Promise((r) => { done = r; });
  const step = () => {
    for (let k = 0; k < 2 && z < n; k++, z++) bakeLayer(z, n, VOLUME.seed, f, mx);
    if (z < n) { later(step); return; }
    for (let i = 0; i < f.length; i++) data[i] = to(f[i] / mx[i & 3]);
    t.needsUpdate = true; t.userData.baked = true; done(t);
  };
  cache.set(THREE, t); later(step); return t;
}
