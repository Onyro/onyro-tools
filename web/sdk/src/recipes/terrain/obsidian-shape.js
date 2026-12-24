// obsidian-shape.js: HIS OBSIDIAN HILLS AS A SHAPE MEMBER OF OUR LAND. A CPU twin, line for line, of the one height function in sdk/src/onyro-obsidian/obsidian/obsidian-terrain.js (ground(xz, spacing)) on the noise of sdk/src/onyro-obsidian/core/noise.js (three r186's MaterialX Perlin: the Jenkins lookup3 hash, the 12 gradients, quintic fade, x 0.982; its Worley in the ground plane). Origin at 0 (the noise space's cell and frac are 0), geological time t. Doubles here, f32 on the GPU: the difference is below a millimetre at the start point and grows with distance only in the last bits. S.ground(x, z, spacing, t) -> [height, rock 0..1, range mask 0..1] No three.js: Node and the page both use it (one-land.js reads it as the land's base).

export const OBSIDIAN_DEFAULTS = {
  seed: 1, swellHeight: 115, swellScale: 900, hillHeight: 40, hillScale: 260, bump: 5, bumpScale: 70, flatLevel: 12, flatSoftness: 20,
  living: 10, livingScale: 600, livingRate: 0.02, rockLevel: 1.5, rockBlend: 4, rockPatches: 0.7, rockPatchScale: 140, rubbleHeight: 2.2,
  mountains: 1300, peakScale: 2400, rangeScale: 16000, rangeCover: 0.3, rangeOffset: 0, rockSteep: 0.3, rubbleScale: 7,
};

/* C18: ground() -> [height, rock, mask] */
export const OBSIDIAN_ATTRS = { height: 'height', elevation: 'height', rock: 'rock', rubble: 'rock', mask: 'range', rangeMask: 'range', curvature: 'curvature', slope: 'slope', normal: 'N' };
/* the planner says 'rockier', 'taller ranges') */
export const OBSIDIAN_KNOB_ATTRS = { rockLevel: 'rock', rockBlend: 'rock', rockPatches: 'rock', rockPatchScale: 'rock', rockSteep: 'rock', rubbleHeight: 'rock', rubbleScale: 'rock', mountains: 'height', swellHeight: 'height', hillHeight: 'height', bump: 'height', flatLevel: 'height', rangeCover: 'range', rangeScale: 'range', rangeOffset: 'range', peakScale: 'range' };

const u32 = (x) => x >>> 0, rotl = (x, k) => u32((x << k) | (x >>> (32 - k)));
export function hash3(X, Y, Z) {
  const s = u32(0xdeadbeef + (3 << 2) + 13);
  let a = u32(s + u32(X | 0)), b = u32(s + u32(Y | 0)), c = u32(s + u32(Z | 0));
  c = u32(c ^ b); c = u32(c - rotl(b, 14)); a = u32(a ^ c); a = u32(a - rotl(c, 11)); b = u32(b ^ a); b = u32(b - rotl(a, 25));
  c = u32(c ^ b); c = u32(c - rotl(b, 16)); a = u32(a ^ c); a = u32(a - rotl(c, 4)); b = u32(b ^ a); b = u32(b - rotl(a, 14));
  c = u32(c ^ b); c = u32(c - rotl(b, 24));
  return c;
}
const grad = (hsh, x, y, z) => { const h = hsh & 15, u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z; return ((h & 1) ? -u : u) + ((h & 2) ? -v : v); };
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a, b, t) => a * (1 - t) + b * t;
export function perlin(px, py, pz) {
  const fx0 = Math.floor(px), fy0 = Math.floor(py), fz0 = Math.floor(pz), X = fx0 | 0, Y = fy0 | 0, Z = fz0 | 0, fx = px - fx0, fy = py - fy0, fz = pz - fz0;
  const g = (dx, dy, dz) => grad(hash3(X + dx, Y + dy, Z + dz), fx - dx, fy - dy, fz - dz), u = fade(fx), v = fade(fy), w = fade(fz);
  const x00 = lerp(g(0, 0, 0), g(1, 0, 0), u), x10 = lerp(g(0, 1, 0), g(1, 1, 0), u), x01 = lerp(g(0, 0, 1), g(1, 0, 1), u), x11 = lerp(g(0, 1, 1), g(1, 1, 1), u);
  return lerp(lerp(x00, x10, v), lerp(x01, x11, v), w) * 0.982;
}
const lat = (x, z, s, o) => [x / s + o[0], o[1], z / s + o[2]];   /* p = vec3(x, 0, z) / scale + offset */
const oct = (p, k) => { const m = 2 ** k; return perlin(p[0] * m, p[1] * m, p[2] * m); };
function fbm(x, z, s, o, octaves, gain = 0.5) { const p = lat(x, z, s, o); let sum = 0, a = 1; for (let k = 0; k < octaves; k++) { sum += oct(p, k) * a; a *= gain; } return sum; }
function ridged(x, z, s, o, octaves, fadeFn) {
  const p = lat(x, z, s, o); let sum = 0, w = 1, a = 1, norm = 0;
  for (let k = 0; k < octaves; k++) { let sig = 1 - Math.abs(oct(p, k)); sig = sig * sig * w; w = Math.min(1, Math.max(0, sig * 2)); sum += sig * a * fadeFn(k); norm += a; a *= 0.5; }
  return sum / (norm * 0.6);
}
function worley2(x, z, s, o) {
  const p = lat(x, z, s, o), flx = Math.floor(p[0]), flz = Math.floor(p[2]), fx = p[0] - flx, fz = p[2] - flz, X = flx | 0, Z = flz | 0; let F1 = 8, F2 = 8;
  for (let y = -1; y <= 1; y++) for (let xx = -1; xx <= 1; xx++) {
    const h = hash3(X + xx, Z + y, 7), jx = (h & 0xffff) / 65535, jz = (h >>> 16) / 65535, d = Math.hypot(xx + jx * 0.84 + 0.08 - fx, y + jz * 0.84 + 0.08 - fz);
    F2 = Math.min(Math.max(F1, d), F2); F1 = Math.min(F1, d);
  }
  return [F1, F2];
}
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** the GPU height probe on the CPU (ObsidianTerrain.heightsAlong): 64 heights, 48 along the heading (linear for step > 0, quadratic over |step| metres for step < 0) and 16 on a circle of `ring` metres;
 *  masks = the range mask of each. (x, z) are WORLD metres (origin.toWorld of the probe's local), t the geological time (clock.times.geo). Returns { h, masks }, a few ms for 64 points. */
export function heightsAlongCpu(shape, x, z, dx, dz, step = 4, ring = 0, t = 0) {
  const L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, h = new Float32Array(64), masks = new Float32Array(64);
  for (let i = 0; i < 64; i++) {
    let qx, qz;
    if (i < 48) { const a = step < 0 ? (i / 47) ** 2 * -step : i * step; qx = x + ux * a; qz = z + uz * a; } else { const a = (i - 48) * Math.PI * 2 / 16; qx = x + Math.cos(a) * ring; qz = z + Math.sin(a) * ring; }
    const g = shape.ground(qx, qz, 0, t); h[i] = g[0]; masks[i] = g[2];
  }
  return { h, masks };
}

export function obsidianShape(knobs = {}) {
  const u = { ...OBSIDIAN_DEFAULTS, ...knobs }, s = u.seed, offs = [(s * 127.1) % 911, (s * 311.7) % 677, (s * 74.7) % 853], shift = [u.rangeOffset * 3.7, 0, u.rangeOffset * 1.3];
  function ground(x, z, spacing = 0.5, t = 0) {
    const swell = fbm(x, z, u.swellScale, add(offs, [11.3, 0.5, 4.7]), 4, 0.45) * u.swellHeight, hill = fbm(x, z, u.hillScale, add(offs, [3.1, 9.0, 1.7]), 3, 0.5) * u.hillHeight;
    const live = fbm(x, z, u.livingScale, [0, t * u.livingRate + offs[1], 0], 2, 0.5) * u.living, raw = swell + hill + live - u.flatLevel;
    const base = (raw + Math.sqrt(raw * raw + u.flatSoftness * u.flatSoftness)) * 0.5, bumpFade = 1 - ss(u.bumpScale * 0.15, u.bumpScale * 0.35, spacing);
    const bumpy = base + fbm(x, z, u.bumpScale, add(offs, [7.7, 2.2, 5.5]), 2, 0.5) * u.bump * ss(0, 6, base) * bumpFade;
    const patches = fbm(x, z, u.rockPatchScale, add(offs, [1.9, 4.4, 8.1]), 2, 0.5) * u.rockPatches;
    const rock = ss(0, 1, (u.rockLevel - base) / u.rockBlend + patches + 0.5), rubbleFade = 1 - ss(u.rubbleScale * 0.2, u.rubbleScale * 0.45, spacing);
    const c = 0.35 - u.rangeCover * 0.7, mask = ss(c, c + 0.22, fbm(x, z, u.rangeScale, add(add(offs, [5.3, 1.1, 2.9]), shift), 3, 0.5));
    let h = bumpy;
    if (mask > 0) h += ridged(x, z, u.peakScale, add(offs, [9.1, 3.3, 6.6]), 6, (k) => 1 - ss(0.25, 0.6, spacing / (u.peakScale / 2 ** k))) * (mask * mask * (3 - 2 * mask)) * u.mountains;
    if (rock * rubbleFade > 0) {
      const [F1, F2] = worley2(x, z, u.rubbleScale, offs), o1 = 1 - Math.abs(oct(lat(x, z, u.rubbleScale, add(offs, [5.1, 5.1, 5.1])), 1));
      h += ((1 - F1) * ss(0, 0.3, F2 - F1) + o1 * o1 * 0.25) * u.rubbleHeight * rock * rubbleFade;
    }
    return [h, rock, mask];
  }
  return { knobs: u, ground, heightAt: (x, z, o = {}) => ground(x, z, o.spacing ?? 0.5, o.t ?? 0)[0], rockAt: (x, z, o = {}) => ground(x, z, o.spacing ?? 0.5, o.t ?? 0)[1] };
}
