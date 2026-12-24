// noise.js: THE ONE CPU NOISE. Seeded value noise in 1, 2 and 3 dimensions plus the fractal sums, pure JS, no THREE, the same numbers on every machine. It replaces the three private copies that grew apart (density.js noise2, lens/arrange.js noise1 and noise2, lens/effectors.js vnoise): each of them keeps its OWN lattice hash through a named flavour, so their output is bit for bit what it was (the saved scenes, the route-check cases and the determinism check do not move). New work uses the flavour 'attr'. noise1(x, hash, k) noise2(x, z, hash, k) noise3(x, y, z, hash, k) 0..1, smooth between lattice points; hash is a lattice function (a, b, c) -> 0..1 from HASHES, k is the extra seed arrange.js passes noiseOf(dim, flavour, seed) (x, y, z) -> 0..1 for dim 1, 2 or 3 (a closure over the flavour's hash for that seed) fractal(fn, dim, x, y, z, o) o = { type: 'fbm' | 'turbulence' | 'ridged' | 'perlin', octaves, lacunarity, gain }: the sum, 0..1 HASHES (each (seed) => (a, b, c) => 0..1): attr the standard: an integer hash of the lattice point and the seed (Math.imul, so exact on every engine) density density.js's hash (two ints and the seed; the third argument is ignored) arrange lens/arrange.js's hash (float multiplies, not imul: kept as it was, the seed is the third argument) sin lens/effectors.js's sine hash (the seed is ignored) pcg PCG3D (Jarzynski and Olano 2020) of the lattice point plus three seed offsets, 24-bit: the gradient family's hash THE GRADIENT FAMILY: seedOffsets(seed) pcg3d(x, y, z) hash01(ix, iy, iz, so) the integer hash, u32 in JS numbers, bit-identical to the WGSL noised(x, y, z, so) gradient noise about -1..1 with analytic derivatives: [value, d/dx, d/dy, d/dz] (Quilez) fbmGrad(x, y, z, o) o = { seed, octaves, lacunarity, gain, kind: 'standard' | 'ridged' | 'billow' }; octave i uses seed + 101 i; about -1..1 voronoi(x, y, z, seed, jitter) [F1, F2, the nearest cell's random 0..1], distances in lattice units curl(x, y, z, seed) divergence-free: grad n1 x grad n2 (no finite differences) The flavours above them are untouched: their output is bit for bit what it was.
const fade = (f) => f * f * (3 - 2 * f);

/*
 * THE ONE SEEDED RANDOM: mulberry32, the generator 70 recipe files each held a private copy of. Same constants, same steps: every replaced copy gives the same draws for the same seed
 * . mulberry32(seed) turns the seed into an int first (the copies that wrote `a |= 0`); mulberry32Raw(a) adds into the seed as it comes
 * (the copies that wrote `a = (a + C) | 0` on the raw value: the two differ only for a negative fraction or a value past 32 bits). Each returns () => 0..1.
 */
export const mulberry32 = (a) => { a |= 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
export const mulberry32Raw = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export const HASHES = {
  attr: (seed = 0) => { const s = Math.imul(seed | 0, 0x9E3779B1); return (a, b = 0, c = 0) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 0x2545F491) + s) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h = Math.imul(h ^ (h >>> 16), 0x85EBCA6B); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; }; },
  density: (seed = 0) => (a, b) => { let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(seed, 144665)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; },
  arrange: () => (a, b = 0, c = 0) => { let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; },
  /* the density hash with the seed as the THIRD argument (land-brush, land-tips, ground-cover kept it per call): noise2(x, z, HASHES.densityK(), seed) */
  densityK: () => (a, b, s) => { let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(s, 144665)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; },
  /** the city hash: the seed as the third argument with the 2147483647 multiplier (city-maker, water-lake) */
  cityK: () => (a, b, s) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(s | 0, 2147483647)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; },
  sin: () => (x, y, z) => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return v - Math.floor(v); },
};

/** 1D: the lattice is (i, k, 0), so arrange.js's hashI(i, k) is called as it always was */
export function noise1(x, h, k = 0) { const i = Math.floor(x), u = fade(x - i); return h(i, k, 0) * (1 - u) + h(i + 1, k, 0) * u; }
/** 2D: the lattice is (i, j, k) */
export function noise2(x, z, h, k = 0) {
  const i = Math.floor(x), j = Math.floor(z), u = fade(x - i), v = fade(z - j), a = h(i, j, k), b = h(i + 1, j, k), c = h(i, j + 1, k), d = h(i + 1, j + 1, k);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}
/* 2D, the other two blends the recipes kept: noise2l = (a + (b - a) u)(1 - v) + (c + (d - c) u) v; noise2e = a + (b - a) u + (c - a) v + (a - b - c + d) u v. Same lattice (i, j, k) as noise2 */
export function noise2l(x, z, h, k = 0) {
  const i = Math.floor(x), j = Math.floor(z), u = fade(x - i), v = fade(z - j), a = h(i, j, k), b = h(i + 1, j, k), c = h(i, j + 1, k), d = h(i + 1, j + 1, k);
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}
export function noise2e(x, z, h, k = 0) {
  const i = Math.floor(x), j = Math.floor(z), u = fade(x - i), v = fade(z - j), a = h(i, j, k), b = h(i + 1, j, k), c = h(i, j + 1, k), d = h(i + 1, j + 1, k);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** 3D: the corners are blended as a + (b - a) * t (effectors.js's own form); the lattice is (x, y, z) and k is the hash's 4th argument (the flavours above ignore it; the recipes' own seeded hashes use it) */
export function noise3(x, y, z, h, k = 0) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), ux = fade(x - ix), uy = fade(y - iy), uz = fade(z - iz), l = (a, b, t) => a + (b - a) * t, c = (dx, dy, dz) => h(ix + dx, iy + dy, iz + dz, k);
  return l(l(l(c(0, 0, 0), c(1, 0, 0), ux), l(c(0, 1, 0), c(1, 1, 0), ux), uy), l(l(c(0, 0, 1), c(1, 0, 1), ux), l(c(0, 1, 1), c(1, 1, 1), ux), uy), uz);
}

/** a noise closure over one flavour and seed: (x, y, z) -> 0..1, using only the first dim coordinates */
export function noiseOf(dim = 2, flavour = 'attr', seed = 0) {
  const make = HASHES[flavour]; if (!make) throw new Error('noise: no flavour ' + flavour + ' (' + Object.keys(HASHES).join(', ') + ')');
  const h = make(seed);
  return dim === 1 ? (x) => noise1(x, h, 0) : dim === 3 ? (x, y, z) => noise3(x, y, z, h) : (x, y, z) => noise2(x, z === undefined ? y : z, h, 0);
}

/** octaves of a noise closure: fbm (the plain sum), turbulence (the folded sum, billows), ridged (ridges), perlin (one octave); the result stays in 0..1 */
export function fractal(fn, x, y, z, o = {}) {
  const type = o.type ?? 'fbm', oct = type === 'perlin' || type === 'value' ? 1 : Math.max(1, Math.min(8, o.octaves ?? 4)), lac = o.lacunarity ?? 2, gain = o.gain ?? 0.5;
  let sum = 0, amp = 1, norm = 0, f = 1;
  for (let k = 0; k < oct; k++) {
    let n = fn(x * f + k * 17.31, y * f + k * 5.17, z * f + k * 9.73);
    if (type === 'turbulence') n = Math.abs(n * 2 - 1); else if (type === 'ridged') { n = 1 - Math.abs(n * 2 - 1); n *= n; }
    sum += n * amp; norm += amp; amp *= gain; f *= lac;
  }
  return sum / norm;
}

// ------------------------------------------------------------------------------------------------ the gradient family (PCG3D)
/** seed -> three u32 lattice offsets (live on the GPU too: noise-pcg-tsl.js computes the same from a uniform seed) */
export function seedOffsets(seed) {
  const s = seed >>> 0;
  return [Math.imul(s, 0x9e3779b1) >>> 0, Math.imul(s ^ 0x5bd1e995, 0x85ebca6b) >>> 0, Math.imul(s + 0x27d4eb2f, 0xc2b2ae35) >>> 0];
}
/** PCG3D on three u32 held in JS numbers */
export function pcg3d(x, y, z) {
  let a = (Math.imul(x, 1664525) + 1013904223) >>> 0, b = (Math.imul(y, 1664525) + 1013904223) >>> 0, c = (Math.imul(z, 1664525) + 1013904223) >>> 0;
  a = (a + Math.imul(b, c)) >>> 0; b = (b + Math.imul(c, a)) >>> 0; c = (c + Math.imul(a, b)) >>> 0;
  a = (a ^ (a >>> 16)) >>> 0; b = (b ^ (b >>> 16)) >>> 0; c = (c ^ (c >>> 16)) >>> 0;
  a = (a + Math.imul(b, c)) >>> 0; b = (b + Math.imul(c, a)) >>> 0; c = (c + Math.imul(a, b)) >>> 0;
  return [a, b, c];
}
const INV24 = 1 / 16777215;
/** an integer lattice cell -> three values 0..1 (24-bit, exact in f32) */
export function hash01(ix, iy, iz, so) {
  const h = pcg3d((ix + so[0]) >>> 0, (iy + so[1]) >>> 0, (iz + so[2]) >>> 0);
  return [(h[0] >>> 8) * INV24, (h[1] >>> 8) * INV24, (h[2] >>> 8) * INV24];
}
HASHES.pcg = (seed = 0) => { const so = seedOffsets(seed); return (a, b = 0, c = 0) => hash01(a | 0, b | 0, c | 0, so)[0]; };

/** gradient noise with analytic derivatives: [value, d/dx, d/dy, d/dz] */
export function noised(px, py, pz, so) {
  const ix = Math.floor(px), iy = Math.floor(py), iz = Math.floor(pz), fx = px - ix, fy = py - iy, fz = pz - iz;
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10), uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10), uz = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const dux = 30 * fx * fx * (fx * (fx - 2) + 1), duy = 30 * fy * fy * (fy * (fy - 2) + 1), duz = 30 * fz * fz * (fz * (fz - 2) + 1);
  const g = (ox, oy, oz) => { const h = hash01(ix + ox, iy + oy, iz + oz, so); return [h[0] * 2 - 1, h[1] * 2 - 1, h[2] * 2 - 1]; };
  const ga = g(0, 0, 0), gb = g(1, 0, 0), gc = g(0, 1, 0), gd = g(1, 1, 0), ge = g(0, 0, 1), gf = g(1, 0, 1), gg = g(0, 1, 1), gh = g(1, 1, 1);
  const dot = (q, x, y, z) => q[0] * x + q[1] * y + q[2] * z;
  const va = dot(ga, fx, fy, fz), vb = dot(gb, fx - 1, fy, fz), vc = dot(gc, fx, fy - 1, fz), vd = dot(gd, fx - 1, fy - 1, fz);
  const ve = dot(ge, fx, fy, fz - 1), vf = dot(gf, fx - 1, fy, fz - 1), vg = dot(gg, fx, fy - 1, fz - 1), vh = dot(gh, fx - 1, fy - 1, fz - 1);
  const k0 = va, k1 = vb - va, k2 = vc - va, k3 = ve - va, k4 = va - vb - vc + vd, k5 = va - vc - ve + vg, k6 = va - vb - ve + vf, k7 = -va + vb + vc - vd + ve - vf - vg + vh;
  const value = k0 + ux * k1 + uy * k2 + uz * k3 + ux * uy * k4 + uy * uz * k5 + uz * ux * k6 + ux * uy * uz * k7;
  const d = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    const g0 = ga[c], g1 = gb[c] - ga[c], g2 = gc[c] - ga[c], g3 = ge[c] - ga[c], g4 = ga[c] - gb[c] - gc[c] + gd[c];
    const g5 = ga[c] - gc[c] - ge[c] + gg[c], g6 = ga[c] - gb[c] - ge[c] + gf[c], g7 = -ga[c] + gb[c] + gc[c] - gd[c] + ge[c] - gf[c] - gg[c] + gh[c];
    d[c] = g0 + ux * g1 + uy * g2 + uz * g3 + ux * uy * g4 + uy * uz * g5 + uz * ux * g6 + ux * uy * uz * g7;
  }
  d[0] += dux * (k1 + uy * k4 + uz * k6 + k7 * uy * uz);
  d[1] += duy * (k2 + uz * k5 + ux * k4 + k7 * uz * ux);
  d[2] += duz * (k3 + ux * k6 + uy * k5 + k7 * ux * uy);
  return [value, d[0], d[1], d[2]];
}
export const noiseGrad3 = (x, y, z, so) => noised(x, y, z, so)[0];

/** octaves of the gradient noise; octave i uses seed + 101 i so octaves decorrelate */
export function fbmGrad(x, y, z, o) {
  let sum = 0, amp = 1, norm = 0, f = 1;
  for (let i = 0; i < o.octaves; i++) {
    const n = noised(x * f, y * f, z * f, seedOffsets(o.seed + i * 101))[0];
    const v = o.kind === 'ridged' ? (1 - Math.abs(n)) ** 2 * 2 - 1 : o.kind === 'billow' ? Math.abs(n) * 2 - 1 : n;
    sum += v * amp; norm += amp; amp *= o.gain; f *= o.lacunarity;
  }
  return sum / norm;
}

/** cellular noise: [F1, F2, the nearest cell's random 0..1]; jitter 0 is a regular grid, 1 full */
export function voronoi(x, y, z, seed, jitter) {
  const so = seedOffsets(seed), ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  let f1 = 1e9, f2 = 1e9, id = 0;
  for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const h = hash01(ix + i, iy + j, iz + k, so);
    const dx = ix + i + 0.5 + (h[0] - 0.5) * jitter - x, dy = iy + j + 0.5 + (h[1] - 0.5) * jitter - y, dz = iz + k + 0.5 + (h[2] - 0.5) * jitter - z;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d < f1) { f2 = f1; f1 = d; id = h[0] * 0.5 + h[1] * 0.25 + h[2] * 0.25; } else if (d < f2) f2 = d;
  }
  return [f1, f2, id];
}

/** divergence-free noise: grad n1 x grad n2 */
export function curl(x, y, z, seed) {
  const a = noised(x, y, z, seedOffsets(seed)), b = noised(x + 31.416, y - 47.853, z + 12.793, seedOffsets(seed + 1));
  return [a[2] * b[3] - a[3] * b[2], a[3] * b[1] - a[1] * b[3], a[1] * b[2] - a[2] * b[1]];
}
