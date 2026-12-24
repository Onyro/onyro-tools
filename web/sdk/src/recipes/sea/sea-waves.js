// A directional Gerstner set shared by the GPU (vertex displacement, per-pixel normals, the foam field's whitecaps, the spray) and the CPU (heightAt: a boat rides, the pointer lands on the water), so everything rides the water that is drawn. Each wave's phase k(D.origin) - wt + phi is reduced mod 2 pi here in double precision; the shader never sees large times.
import { mulberry32Raw } from '../../attrs/noise.js';

export const G = 9.81;
const TAU = Math.PI * 2;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return mulberry32Raw(a);
}

/* 3 swells (139 to 236 m) from a bearing off the wind, 9 wind waves (74 down to 8.3 m) spread about it, 24 short detail waves for the normals only */
function makeSets() {
  const rnd = mulberry32(1337), geom = [], detail = [], swellRel = 0.65;
  for (const [l, s, d] of [[236, 0.011, 0], [181, 0.012, 0.16], [139, 0.012, -0.13]]) geom.push({ swell: true, rel: swellRel + d, lambda: l, steep: s, chop: 0.35, phase: rnd() * TAU });
  for (let i = 0; i < 9; i++) { const l = 74 * Math.pow(8.3 / 74, i / 8) * (0.93 + rnd() * 0.14); geom.push({ swell: false, rel: (rnd() - 0.5) * 1.0, lambda: l, steep: 0.028 + rnd() * 0.014, chop: 0.85, phase: rnd() * TAU }); }
  for (let i = 0; i < 24; i++) {
    const l = 7.6 * Math.pow(0.34 / 7.6, i / 23) * (0.9 + rnd() * 0.2), rel = (i % 2 ? 1 : -1) * (0.1 + rnd() * 0.75) + (rnd() - 0.5) * 0.25;
    detail.push({ rel, lambda: l, steep: (0.035 + rnd() * 0.025) * (1 - 0.35 * i / 24), chop: 0, phase: rnd() * TAU });
  }
  return { geom, detail };
}

/**
 * The waves: nGeom of the 12 (the swells first, then the longest wind waves) and nDetail of the 24 (spread over the whole range).
 * uniforms gA/gB (geom) and dA/dB (detail): per wave A = (Dx, Dz, k, phase) and B = (amplitude, chop x amplitude, wavelength, omega).
 */
export function createWaves(THREE, TSL, { geom: nGeom = 12, detail: nDetail = 24 } = {}) {
  const sets = makeSets(), geom = sets.geom.slice(0, Math.min(12, nGeom)), detail = [];
  for (let i = 0; i < Math.min(24, nDetail); i++) detail.push(sets.detail[Math.min(23, Math.round((i * 23) / Math.max(1, nDetail - 1)))]);
  const v4 = (n) => Array.from({ length: n }, () => new THREE.Vector4());
  const gA = v4(geom.length), gB = v4(geom.length), dA = v4(detail.length), dB = v4(detail.length);
  const W = { geom, detail, nGeom: geom.length, nDetail: detail.length, gA: TSL.uniformArray(gA, 'vec4'), gB: TSL.uniformArray(gB, 'vec4'), dA: TSL.uniformArray(dA, 'vec4'), dB: TSL.uniformArray(dB, 'vec4'),
    windDir: 0, lenK: 1, windAmp: 1, swellAmp: 1, detailAmp: 1, chopK: 1, steepK: 1, ampTotal: 0 };
  const lam = (w) => (w.swell || w.chop === 0 ? w.lambda : w.lambda * W.lenK);
  const amp = (w) => { const k = TAU / lam(w); return ((w.steep * W.steepK) / k) * (w.chop === 0 ? W.detailAmp : w.swell ? W.swellAmp : W.windAmp); };
  function fill(defs, A, B, time, ox, oz) {
    defs.forEach((w, i) => {
      const ang = W.windDir + w.rel, dx = Math.cos(ang), dz = Math.sin(ang), L = lam(w), k = TAU / L, om = Math.sqrt(G * k), a = amp(w);
      let ph = k * (dx * ox + dz * oz) - om * time + w.phase; ph = ((ph % TAU) + TAU) % TAU;
      A[i].set(dx, dz, k, ph); B[i].set(a, Math.min(1, w.chop * W.chopK) * a, L, om);
    });
  }
  /*
 * the sea state: wind (m/s), windDir (radians, the direction the waves run), height (x), shelter (0..1), swell (x), freeze
 * a developed sea's peak wavelength goes as the wind squared, so the wind waves' lengths scale by (wind / 9.4)^2 (amplitudes follow
 * through the fixed steepness), clamped so a calm keeps short wavelets and a storm stays inside the grid's reach.
 */
  W.configure = ({ wind = 9, windDir = 0, height = 1, shelter = 0, swell = 1, freeze = 0 } = {}) => {
    const still = 1 - 0.95 * freeze, wk = Math.min(1, Math.max(0, (wind - 4) / 14));
    W.windDir = windDir; W.lenK = Math.min(3.2, Math.max(0.08, (wind / 9.4) ** 2)); W.steepK = 0.8 + 0.45 * wk; W.chopK = 0.6 + 0.5 * wk;
    W.windAmp = height * (1 - 0.85 * shelter) * still; W.swellAmp = height * swell * (0.35 + 0.65 * Math.min(1, wind / 12)) * still;
    W.detailAmp = Math.min(1.6, Math.max(0.2, Math.sqrt(wind / 9))) * Math.sqrt(Math.max(height, 0.05)) * (1 - 0.6 * shelter) * still;
    W.ampTotal = geom.reduce((s, w) => s + amp(w), 0);
    W.crowdMax = geom.reduce((s, w) => s + (TAU / lam(w)) * Math.min(1, w.chop * W.chopK) * amp(w), 0);   // the most the waves can crowd (every crest at once): whitecaps are judged against it
  };
  /** each frame: the phases for time t (s) with the world origin at (ox, oz) */
  W.update = (time, ox = 0, oz = 0) => { fill(geom, gA, gB, time, ox, oz); fill(detail, dA, dB, time, ox, oz); };
  /** the CPU twin: the water's height above the sea level at (x, z) and time t (the geometric waves' vertical part, at the rest position) */
  W.heightAt = (x, z, t) => {
    let h = 0;
    for (const w of geom) { const ang = W.windDir + w.rel, L = lam(w), k = TAU / L; h += amp(w) * Math.sin(k * (Math.cos(ang) * x + Math.sin(ang) * z) - Math.sqrt(G * k) * t + w.phase); }
    return h;
  };
  W.configure();
  return W;
}

// ---- tileable noise: value-noise lattices with a quintic fade, fBm on [0,1)^2, Worley F1
function tileNoise(period, seed) {
  const rnd = mulberry32(seed), g = new Float32Array(period * period); for (let i = 0; i < g.length; i++) g[i] = rnd();
  const f = (t) => t * t * t * (t * (t * 6 - 15) + 10), l = (a, b, t) => a + (b - a) * t;
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), u = f(x - xi), v = f(y - yi), x0 = ((xi % period) + period) % period, y0 = ((yi % period) + period) % period, x1 = (x0 + 1) % period, y1 = (y0 + 1) % period;
    return l(l(g[y0 * period + x0], g[y0 * period + x1], u), l(g[y1 * period + x0], g[y1 * period + x1], u), v);
  };
}
function tileFbm(cells, oct, seed, gain = 0.5) {
  const layers = Array.from({ length: oct }, (_, i) => tileNoise(cells << i, seed + i * 101)); let norm = 0; for (let i = 0, a = 1; i < oct; i++, a *= gain) norm += a;
  return (u, v) => { let s = 0, a = 1; for (let i = 0; i < oct; i++) { const c = cells << i; s += a * layers[i](u * c, v * c); a *= gain; } return s / norm; };
}
function tileWorley(cells, seed) {
  const rnd = mulberry32(seed), pts = new Float32Array(cells * cells * 2); for (let i = 0; i < pts.length; i++) pts[i] = rnd();
  return (u, v) => {
    const x = u * cells, y = v * cells, xi = Math.floor(x), yi = Math.floor(y); let f1 = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const cx = xi + i, cy = yi + j, wx = ((cx % cells) + cells) % cells, wy = ((cy % cells) + cells) % cells, k = (wy * cells + wx) * 2, dx = cx + pts[k] - x, dy = cy + pts[k + 1] - y; f1 = Math.min(f1, Math.sqrt(dx * dx + dy * dy)); }
    return f1;
  };
}

const CACHE = new Map();
/*
 * The two tileable textures, made once per size and shared by every sea on the page (about 0.1 s at 256, 0.4 s at 512).
 * foam: R fbm (blotches), G ridged filaments (lace), B a second fbm, A fine fbm with Worley cells (bubbles).   ripple: RG the slope of an fbm height (around 0.5), B the height.
 * Every world period they are sampled at divides 2048 m, so a later rebase never shows a seam.
 */
export function seaNoise(THREE, n = 256) {
  const key = THREE.REVISION + ':' + n; if (CACHE.has(key)) return CACHE.get(key);
  const tex = (d) => { const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t; };
  const c01 = (v) => Math.min(1, Math.max(0, v)), oct = n >= 512 ? 0 : -1;
  const f1 = tileFbm(6, 5 + oct, 101, 0.55), f2 = tileFbm(10, 4 + oct, 202, 0.5), r1 = tileFbm(8, 5 + oct, 303, 0.55), r2 = tileFbm(20, 3, 404, 0.5), f3 = tileFbm(32, 3 + oct, 505, 0.6), wy = tileWorley(24, 606);
  const fd = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n, ra = 1 - Math.abs(r1(u, v) * 2 - 1), rb = 1 - Math.abs(r2(u, v) * 2 - 1), lace = Math.pow(ra, 5) * 0.7 + Math.pow(rb, 6) * 0.45, i = (y * n + x) * 4;
    fd[i] = Math.round(c01((f1(u, v) - 0.5) * 1.8 + 0.5) * 255); fd[i + 1] = Math.round(c01(lace) * 255); fd[i + 2] = Math.round(c01((f2(u, v) - 0.5) * 1.8 + 0.5) * 255);
    fd[i + 3] = Math.round(c01((f3(u, v) - 0.5) * 2 + 0.5 - (1 - Math.min(1, wy(u, v) * 1.4)) * 0.25) * 255);
  }
  const fr = tileFbm(8, 5 + oct, 909, 0.52), h = new Float32Array(n * n), rd = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = fr(x / n, y / n);
  const H = (x, y) => h[((y + n) % n) * n + ((x + n) % n)];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const gx = (H(x + 1, y) - H(x - 1, y)) * 0.5 * n / 40, gy = (H(x, y + 1) - H(x, y - 1)) * 0.5 * n / 40, i = (y * n + x) * 4;
    rd[i] = Math.round(c01(gx * 0.5 + 0.5) * 255); rd[i + 1] = Math.round(c01(gy * 0.5 + 0.5) * 255); rd[i + 2] = Math.round(h[y * n + x] * 255); rd[i + 3] = 255;
  }
  const out = { foam: tex(fd), ripple: tex(rd) }; CACHE.set(key, out); return out;
}
