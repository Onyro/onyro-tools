// carpet-land-follow.js: GRASS THAT FOLLOWS THE LAND. Pure JS (Node, a worker or the page). values() the live knobs; seed, picked) tone the land ground's palette (userData.tone: dark, mid, light, gain, keep) means { grass, dirt, rock, moss, snow } linear rgb of the picked sets ledgeAt(x, z) 0..1 the relief's ledges (land-relief.js, when it gives one) LF.weights(x, z) { grass, dirt, rock, moss, snow, ny } as the shader's W (they sum to 1) LF.green(x, z) the green share: grass + MOSS_GREEN x moss (and the relief's ledges) LF.density(x, z) the carpet's density there: smooth(GREEN.lo, GREEN.hi, green), 0 under snow and on rock LF.colourAt(x, z, out) the ground's albedo there (linear rgb):
export const MOSS_GREEN = 0.6;
/** the density ramp over the green share: grass thins into rock over the shader's own blend, never a hard line */
export const GREEN = { lo: 0.15, hi: 0.8 };
/** how strongly the blades take the ground's colour (0 their own palette, 1 the ground's), the default */
export const FOLLOW = { amount: 0.85 };

/* ---------- MaterialX Perlin noise (three/src/nodes/materialx/MaterialXNoise.js mx_perlin_noise_float_1), uint maths ---------- */
const rotl = (x, k) => ((x << k) | (x >>> (32 - k))) >>> 0;
function bjfinal(a, b, c) {
  c = (c ^ b) >>> 0; c = (c - rotl(b, 14)) >>> 0; a = (a ^ c) >>> 0; a = (a - rotl(c, 11)) >>> 0; b = (b ^ a) >>> 0; b = (b - rotl(a, 25)) >>> 0; c = (c ^ b) >>> 0; c = (c - rotl(b, 16)) >>> 0;
  a = (a ^ c) >>> 0; a = (a - rotl(c, 4)) >>> 0; b = (b ^ a) >>> 0; b = (b - rotl(a, 14)) >>> 0; c = (c ^ b) >>> 0; c = (c - rotl(b, 24)) >>> 0; return c;
}
const SEED3 = (0xdeadbeef + (3 << 2) + 13) >>> 0;
const hash3 = (x, y, z) => bjfinal((SEED3 + (x >>> 0)) >>> 0, (SEED3 + (y >>> 0)) >>> 0, (SEED3 + (z >>> 0)) >>> 0);
const grad3 = (hash, x, y, z) => { const h = hash & 15, u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z; return (h & 1 ? -u : u) + (h & 2 ? -v : v); };
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
/** three's mx_noise_float(vec3) on the CPU: about -1..1 */
export function mxPerlin3(px, py, pz) {
  const X = Math.floor(px), Y = Math.floor(py), Z = Math.floor(pz), fx = px - X, fy = py - Y, fz = pz - Z, u = fade(fx), v = fade(fy), w = fade(fz);
  const v0 = grad3(hash3(X, Y, Z), fx, fy, fz), v1 = grad3(hash3(X + 1, Y, Z), fx - 1, fy, fz), v2 = grad3(hash3(X, Y + 1, Z), fx, fy - 1, fz), v3 = grad3(hash3(X + 1, Y + 1, Z), fx - 1, fy - 1, fz);
  const v4 = grad3(hash3(X, Y, Z + 1), fx, fy, fz - 1), v5 = grad3(hash3(X + 1, Y, Z + 1), fx - 1, fy, fz - 1), v6 = grad3(hash3(X, Y + 1, Z + 1), fx, fy - 1, fz - 1), v7 = grad3(hash3(X + 1, Y + 1, Z + 1), fx - 1, fy - 1, fz - 1);
  const s1 = 1 - u, t1 = 1 - v, r1 = 1 - w;
  return 0.982 * (r1 * (t1 * (v0 * s1 + v1 * u) + v * (v2 * s1 + v3 * u)) + w * (t1 * (v4 * s1 + v5 * u) + v * (v6 * s1 + v7 * u)));
}

const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const cl = (x, a, b) => (x < a ? a : x > b ? b : x);
const s2l = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
/** '#rrggbb' -> linear [r, g, b] */
export const hexLinear = (h) => { const n = parseInt(String(h).replace('#', ''), 16); return [s2l(((n >> 16) & 255) / 255), s2l(((n >> 8) & 255) / 255), s2l((n & 255) / 255)]; };
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
/* the picked sets' mean colours (linear) from the texture-set index and the ids the land picked (landKlein.picked); a layer with no pick takes its first set's */
export function setMeans(index, picked = {}) {
  const out = {}; for (const m of ['grass', 'dirt', 'rock', 'moss', 'snow']) { const sets = index?.materials?.[m]?.sets ?? []; const s = sets.find((q) => q.id === picked[m]) ?? sets.find((q) => q.status === 'accepted') ?? null; if (s?.mean) out[m] = hexLinear(s.mean); }
  return out;
}
const DEF_MEAN = { grass: [0.09, 0.13, 0.05], dirt: [0.2, 0.14, 0.08], rock: [0.2, 0.2, 0.19], moss: [0.08, 0.12, 0.04], snow: [0.8, 0.82, 0.85] };
const KNOB_DEF = { amount: 1, dirt: 0.5, moss: 0.4, rock: 1, patch: 24, snow: 0.9, snowLine: 99999, snowBand: 30, snowUp: 0.55 };

export function createLandFollow(o = {}) {
  const H = o.heightAt, e = o.e ?? 1, K = { ...KNOB_DEF, ...(o.klein?.values?.() ?? o.knobs ?? {}) }, seed = +(o.klein?.seed ?? o.seed ?? 0) || 0, sd = (seed * 17.31) % 97;
  const r2 = o.round ? o.round >= 2 : (o.klein?.values?.() ?? o.knobs ?? {}).own != null, haveS = o.haveSnow ?? 1;
  const means = { ...DEF_MEAN, ...(o.means ?? {}) }, M = ['grass', 'dirt', 'rock', 'moss', 'snow'].map((m) => means[m]);
  const tone = o.tone ?? null, col3 = (c, d) => (c ? (Array.isArray(c) ? c : [c.r, c.g, c.b]) : d), tv = (k, d) => { const u = tone?.[k]; return u == null ? d : u.value ?? u; };
  const base = (() => { const mid = col3(tv('mid', null), [0.078, 0.195, 0.027]), g = +tv('gain', 2.2); return [mid[0] * g, mid[1] * g, mid[2] * g]; })();
  const W = { grass: 0, dirt: 0, rock: 0, moss: 0, snow: 0, ny: 1 };
  /** the shader's layer weights at (x, z): the ground's geometric normal from the heights at +-e (the mesh's own normal, its grid), the noise at the land's seed */
  let lx = NaN, lz = NaN;
  function weights(x, z, out = W) {
    if (out === W && x === lx && z === lz) return W;   /* the density and the colour of one point read the land once */
    if (out === W) { lx = x; lz = z; }
    const y = H(x, z), dx = (H(x + e, z) - H(x - e, z)) / (2 * e), dz = (H(x, z + e) - H(x, z - e)) / (2 * e), ny = 1 / Math.sqrt(1 + dx * dx + dz * dz);
    const px = x + sd, pz = z + sd * 1.7, P = K.patch, nz = (a, b, c) => mxPerlin3(a, b, c);
    const wRock0 = ss(0.12, 0.36, 1 - ny) * K.rock;
    const nD = (nz(px / P, 0, pz / P) * 0.5 + 0.5) * 0.75 + (nz(px / (P * 0.31), 0, pz / (P * 0.31)) * 0.5 + 0.5) * 0.25, nM = nz(px / (P * 0.45) + 31, 0, pz / (P * 0.45) + 7) * 0.5 + 0.5;
    let wSnow = 0, thin = 1, wRock = wRock0;
    if (r2) {
      const wob = nz(px / 37, 0, pz / 37) * K.snowBand * 0.45 + nz(px / 9, 0, pz / 9) * K.snowBand * 0.12, hS = ss(K.snowLine, K.snowLine + K.snowBand, y + wob);
      const up = ss(K.snowUp - 0.12, K.snowUp + 0.14, ny); thin = ss(0.05, 0.4, ny - K.snowUp); wSnow = hS * up * K.snow * haveS * (0.55 + 0.45 * thin); wRock = wRock0 * (1 - wSnow);
    }
    const th = 1 - K.dirt * 0.5, wDirt = ss(th - 0.12, th + 0.06, nD) * (1 - wRock0), wMoss = ss(0.55, 0.78, nM) * K.moss * (1 - wRock0) * (1 - wDirt) * Math.max(ny, 0);
    const wGrass = cl(1 - wRock - wDirt - wMoss, 0, 1), ws = Math.max(wGrass + wDirt + wRock + wMoss, 1e-4), rest = 1 - wSnow, thru = r2 ? wRock0 * wSnow * (1 - thin) * 0.5 : 0;
    out.grass = (wGrass / ws) * rest; out.dirt = (wDirt / ws) * rest; out.rock = (wRock / ws) * rest + thru; out.moss = (wMoss / ws) * rest; out.snow = wSnow - thru; out.ny = ny; out.y = y;
    return out;
  }
  const green = (x, z) => { const w = weights(x, z); let g = w.grass + MOSS_GREEN * w.moss; if (o.ledgeAt) g = Math.max(g, o.ledgeAt(x, z) * (1 - w.snow)); return g; };
  const density = (x, z) => ss(GREEN.lo, GREEN.hi, green(x, z));
  const api = {
    K, seed, r2, means, base, gain: [1, 1, 1],
    key: JSON.stringify([K, seed, r2, o.klein?.picked ?? null]),
    weights: (x, z) => ({ ...weights(x, z, {}) }), green, density,
    /* the ground's albedo at (x, z), linear: */
    colourAt(x, z, out = [0, 0, 0]) {
      const w = weights(x, z), Ws = [w.grass, w.dirt, w.rock, w.moss, w.snow], colK = [0, 0, 0];
      for (let i = 0; i < 5; i++) for (let q = 0; q < 3; q++) colK[q] += Ws[i] * M[i][q];
      const am = K.amount ?? 1; let c;
      if (!r2) { const ref = M[0]; c = [0, 1, 2].map((q) => base[q] * (1 + (cl(colK[q] / Math.max(ref[q], 0.02), 0.2, 3.5) - 1) * am)); }
      else { const lc = Math.max(lum(colK), 0.02), lb = lum(base), ownW = (K.own ?? 0.85) * (w.rock + w.snow + 0.3 * (w.grass + w.dirt + w.moss)); c = [0, 1, 2].map((q) => base[q] + (cl(colK[q] / lc, 0.2, 3) * lb - base[q]) * ownW); }
      for (let q = 0; q < 3; q++) out[q] = c[q] * api.gain[q]; return out;
    },
  };
  return api;
}

/** THE CALIBRATION (the page, once per land key): the ground probe (carpet-far.js createGroundProbe: the ground's own colour node drawn top-down round the eye) read once in its middle; over the annulus
 *  rMin..rMax m round its centre (a set of points the same under any flip of the read's rows, so the read's orientation does not matter) the probe's mean albedo, the darkening under the blades divided back
 *  out, over the twin's mean there gives the twin's gain per channel (clamped 0.25..4). -> { gain, n, probe, twin, dE } */
export async function probeGain({ THREE, renderer, probe, twin, under = 0, underTo = 100, rMin = 4, rMax = 28, block = 192 }) {
  const rt = probe.rtA, res = rt.width, size = probe.U.size.value, cx = probe.U.centre.value.x, cz = probe.U.centre.value.y, b = Math.min(res, block), o0 = (res - b) >> 1;
  const buf = await renderer.readRenderTargetPixelsAsync(rt, o0, o0, b, b), half = buf instanceof Uint16Array, rd = (i) => (half ? THREE.DataUtils.fromHalfFloat(buf[i]) : buf[i]);
  const P = [0, 0, 0], T = [0, 0, 0], c = [0, 0, 0]; let n = 0;
  for (let j = 0; j < b; j += 2) for (let i = 0; i < b; i += 2) {
    const px = cx + ((o0 + i + 0.5) / res - 0.5) * size, pz = cz + ((o0 + j + 0.5) / res - 0.5) * size, d = Math.hypot(px - cx, pz - cz); if (d < rMin || d > rMax) continue;
    const q = (j * b + i) * 4; if (rd(q + 3) < 0.5) continue;
    const dark = under * (1 - ss(3, underTo, d)), un = 1 / Math.max(0.2, 1 - dark); twin.colourAt(px, pz, c);
    for (let k = 0; k < 3; k++) { P[k] += rd(q + k) * un; T[k] += c[k] / (twin.gain[k] || 1); } n++;
  }
  if (n < 50) return null;
  const pm = P.map((v) => v / n), tm = T.map((v) => v / n), gain = pm.map((v, k) => cl(v / Math.max(tm[k], 1e-4), 0.25, 4));
  return { gain, n, probe: pm.map((v) => +v.toFixed(4)), twin: tm.map((v) => +v.toFixed(4)), dE: +deltaE(pm, tm).toFixed(2) };
}

/* ---------- colour distance (CIE76 on Lab from linear sRGB) for the checks ---------- */
const fL = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
export function labOf(c) {
  const X = (0.4124 * c[0] + 0.3576 * c[1] + 0.1805 * c[2]) / 0.95047, Y = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], Z = (0.0193 * c[0] + 0.1192 * c[1] + 0.9505 * c[2]) / 1.08883;
  const fx = fL(X), fy = fL(Y), fz = fL(Z); return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
export const deltaE = (a, b) => { const A = labOf(a), B = labOf(b); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };
/** Pearson correlation of two equal-length arrays */
export function correlation(a, b) { const n = a.length; let ma = 0, mb = 0; for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; } ma /= n; mb /= n; let sab = 0, sa = 0, sb = 0; for (let i = 0; i < n; i++) { const da = a[i] - ma, db = b[i] - mb; sab += da * db; sa += da * da; sb += db * db; } return sab / Math.sqrt(sa * sb || 1); }
