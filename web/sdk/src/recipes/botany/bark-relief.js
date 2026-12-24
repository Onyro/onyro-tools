// bark-relief.js: the grove bark shader's big crack layers (grove/trees.js kleinAt: the domain warp, the DEEP networks and the LARGE cracks) in plain JS, bit for bit the MaterialX noise three's TSL compiles (mx_noise_float = 3D Perlin, mx_worley_noise_vec2 = squared F1/F2 of the jittered 3x3x3 cells), so a full-detail trunk can be pushed in at build time exactly where the shader draws the same cracks as a bump. No three.js: usable in Node and a worker.
const U = (x) => x >>> 0, rotl = (x, k) => U((x << k) | (x >>> (32 - k)));
function bjmix(a, b, c) {
  a = U(a - c); a = U(a ^ rotl(c, 4)); c = U(c + b); b = U(b - a); b = U(b ^ rotl(a, 6)); a = U(a + c); c = U(c - b); c = U(c ^ rotl(b, 8)); b = U(b + a);
  a = U(a - c); a = U(a ^ rotl(c, 16)); c = U(c + b); b = U(b - a); b = U(b ^ rotl(a, 19)); a = U(a + c); c = U(c - b); c = U(c ^ rotl(b, 4)); b = U(b + a);
  return [a, b, c];
}
function bjfinal(a, b, c) {
  c = U(c ^ b); c = U(c - rotl(b, 14)); a = U(a ^ c); a = U(a - rotl(c, 11)); b = U(b ^ a); b = U(b - rotl(a, 25)); c = U(c ^ b); c = U(c - rotl(b, 16));
  a = U(a ^ c); a = U(a - rotl(c, 4)); b = U(b ^ a); b = U(b - rotl(a, 14)); c = U(c ^ b); c = U(c - rotl(b, 24)); return c;
}
const SEED3 = U(0xdeadbeef + (3 << 2) + 13), SEED4 = U(0xdeadbeef + (4 << 2) + 13), TO01 = 1 / 0xffffffff;
const hash3 = (x, y, z) => bjfinal(U(SEED3 + U(x)), U(SEED3 + U(y)), U(SEED3 + U(z)));
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const grad = (h, x, y, z) => { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : (h === 12 || h === 14 ? x : z); return ((h & 1) ? -u : u) + ((h & 2) ? -v : v); };
/** three's mx_noise_float on a vec3 (MaterialX Perlin, about -1..1) */
export function mxNoise3(px, py, pz) {
  const X = Math.floor(px), Y = Math.floor(py), Z = Math.floor(pz), fx = px - X, fy = py - Y, fz = pz - Z, u = fade(fx), v = fade(fy), w = fade(fz);
  const g = (i, j, k) => grad(hash3(X + i, Y + j, Z + k), fx - i, fy - j, fz - k);
  const l = (a, b, t) => a * (1 - t) + b * t;
  return 0.982 * l(l(l(g(0, 0, 0), g(1, 0, 0), u), l(g(0, 1, 0), g(1, 1, 0), u), v), l(l(g(0, 0, 1), g(1, 0, 1), u), l(g(0, 1, 1), g(1, 1, 1), u), v), w);
}
function cell3(x, y, z) {
  const [a, b, c] = bjmix(U(SEED4 + U(x)), U(SEED4 + U(y)), U(SEED4 + U(z)));
  return [bjfinal(a, b, c) * TO01, bjfinal(U(a + 1), b, c) * TO01, bjfinal(U(a + 2), b, c) * TO01];
}
/** three's mx_worley_noise_vec2 on a vec3 (jitter 1, metric 1): squared distances to the nearest and second nearest cell points */
export function mxWorley3(px, py, pz) {
  const X = Math.floor(px), Y = Math.floor(py), Z = Math.floor(pz), lx = px - X, ly = py - Y, lz = pz - Z; let d1 = 1e6, d2 = 1e6;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
    const o = cell3(X + i, Y + j, Z + k), dx = i + o[0] - lx, dy = j + o[1] - ly, dz = k + o[2] - lz, d = dx * dx + dy * dy + dz * dz;
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return [d1, d2];
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** the shader's deep + large crack depth at p (tree space, metres), as its height units (0 to about -2.3; the bump reads 2.5 cm a unit). K: { deep, large } as the Env Bark sliders */
export function crackHeight(x, y, z, K = { deep: 0.6, large: 0.6 }) {
  const n = mxNoise3, w1 = [n(x * 5, y * 5, z * 5), n(x * 5 + 5.2, y * 5 + 5.2, z * 5 + 5.2), n(x * 5 + 9.7, y * 5 + 9.7, z * 5 + 9.7)];
  const w2 = [n(x * 18 + 2.1, y * 18 + 2.1, z * 18 + 2.1), n(x * 18 + 6.3, y * 18 + 6.3, z * 18 + 6.3), n(x * 18 + 3.9, y * 18 + 3.9, z * 18 + 3.9)];
  const px = x + w1[0] * 0.06 + w2[0] * 0.02, py = y + w1[1] * 0.06 + w2[1] * 0.02, pz = z + w1[2] * 0.06 + w2[2] * 0.02;
  const a = mxWorley3(px * 4.5 + 1.7, py * 3.5 + 1.7, pz * 4.5 + 1.7), b = mxWorley3(px * 1.7 + 8.1, py * 1.3 + 8.1, pz * 1.7 + 8.1), c = mxWorley3(px * 5.3 + 6.6, py * 4 + 6.6, pz * 5.3 + 6.6);
  const dk = Math.min(1, (1 - smooth(0, 0.1, a[1] - a[0])) * 0.8 + (1 - smooth(0, 0.07, b[1] - b[0]))) * K.deep, lk = (1 - smooth(0, 0.09, c[1] - c[0])) * K.large;
  return -(lk * 0.9 + dk * 1.4);
}
