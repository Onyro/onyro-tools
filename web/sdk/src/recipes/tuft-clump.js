// tuft-clump.js: the pure part of the tuft pool: how tufts are packed. No three.js, no GPU, so the pool, the component builder and the node tools share it. clumpOf({ n, radius, tuftR, seed, heightMix }) n tufts packed into a hummock: scattered, scaled up, then pushed apart until they stop overlapping. Returns rows [x, z, h, w] (h 0..1 of the clump's height, w a width factor), local to the clump centre. cellTufts(o) everything one square cell of ground holds: nine hummocks and the tufts that fill the gaps between them, deterministic from the cell and the seed alone (so a cell recycled from behind the camera to in front comes back identical, and neighbours never disagree). bladePoint(...) one blade of a tuft as a ribbon (the component builder bakes tufts from this; the pool's vertex shader does the same maths).
import { TAU, clamp, smooth } from './util.js';

export const h32 = (a, b, c) => {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
};
/*
 * hw() is h32 written into HV[0] (a typed array), so no hashed number is boxed on its way back from a call;
 * vnw(x, z, seed) is vnoise the same way (HV[1]); the values are h32's and vnoise's to the bit
 */
export const HV = new Float64Array(2);
export function hw(a, b, c) { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; HV[0] = (h >>> 0) / 4294967296; }
const VQ = new Float64Array(2), SITE_POOL = [];
function vnw(seed) { const x = VQ[0], z = VQ[1], i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  hw(i, j, seed); const a = HV[0]; hw(i + 1, j, seed); const b = HV[0]; hw(i, j + 1, seed); const c = HV[0]; hw(i + 1, j + 1, seed); const d = HV[0];
  HV[1] = (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v; }
export const vnoise = (x, z, seed) => {
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  return (h32(i, j, seed) * (1 - u) + h32(i + 1, j, seed) * u) * (1 - v) + (h32(i, j + 1, seed) * (1 - u) + h32(i + 1, j + 1, seed) * u) * v;
};

/** Pack n tufts into a disc: scatter, then grow every footprint from 55 to 100 per cent over a few passes, pushing overlapping pairs apart each pass and pulling all gently to the middle. */
/* one scratch set reused by every clump (no arrays a call), squared distances in the hot loops (no Math.hypot) */
const SCR = { cap: 0, x: null, z: null, rho: null, out: null };
const scratch = (n) => { if (SCR.cap < n) { SCR.cap = Math.max(64, n); SCR.x = new Float32Array(SCR.cap); SCR.z = new Float32Array(SCR.cap); SCR.rho = new Float32Array(SCR.cap); SCR.out = new Float32Array(SCR.cap * 4); } return SCR; };
export function clumpOf(o) {
  const n = Math.max(1, o.n | 0), R = o.radius ?? 0.6, rho0 = o.tuftR ?? 0.12, seed = o.seed | 0, mix = clamp(o.heightMix ?? 0.4, 0, 1), passes = o.passes ?? 6;
  const T = scratch(n), x = T.x, z = T.z, rho = T.rho;   /* o.reuse: the caller reads the rows at once (cellTufts); without it the rows are a fresh array, as before */
  for (let k = 0; k < n; k++) {
    const a = h32(seed, k, 1) * TAU, r = Math.sqrt(h32(seed, k, 2)) * R * 0.92;
    x[k] = Math.cos(a) * r; z[k] = Math.sin(a) * r; rho[k] = rho0 * (0.78 + 0.44 * h32(seed, k, 3));
  }
  for (let it = 0; it < passes; it++) {
    const g = 0.55 + 0.45 * (it + 1) / passes;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const dx = x[j] - x[i], dz = z[j] - z[i], d2 = dx * dx + dz * dz, m = (rho[i] + rho[j]) * g;
        if (d2 >= m * m) continue;
        const d = Math.sqrt(d2) || 1e-4, push = (m - d) * 0.5, ux = d > 1e-4 ? dx / d : 1, uz = d > 1e-4 ? dz / d : 0;
        x[i] -= ux * push; z[i] -= uz * push; x[j] += ux * push; z[j] += uz * push;
      }
    }
    for (let i = 0; i < n; i++) {
      x[i] *= 0.96; z[i] *= 0.96;
      const d = Math.sqrt(x[i] * x[i] + z[i] * z[i]), lim = R - rho[i] * 0.3;
      if (d > lim) { x[i] *= lim / d; z[i] *= lim / d; }
    }
  }
  const out = o.reuse ? T.out : new Float32Array(n * 4);
  for (let k = 0; k < n; k++) {
    const d = Math.min(1, Math.sqrt(x[k] * x[k] + z[k] * z[k]) / R), dome = 1 - d * d, indiv = 0.82 + 0.36 * h32(seed, k, 4);
    out[k * 4] = x[k]; out[k * 4 + 1] = z[k];
    out[k * 4 + 2] = (1 - mix + mix * indiv) * (0.8 + 0.3 * dome);
    out[k * 4 + 3] = 0.86 + 0.28 * h32(seed, k, 5);
  }
  return out;
}

/** a point on blade b of n of a tuft, as a ribbon: t 0..1 up the blade, side -1..1 across it; spread S and height H in metres; the same maths the pool's vertex shader runs */
export function bladePoint(b, n, t, side, S, H, yaw, seed = 1, width = 0.03) {
  const th = yaw + (b + 0.6 * h32(seed, b, 9)) * TAU / n, dx = Math.cos(th), dz = Math.sin(th), hw = Math.max(0.04, Math.pow(1 - t, 0.58) * (0.38 + Math.sin((1 - t) * Math.PI * 0.5) * 0.62)) * width * side;
  const out = S * (0.18 + 0.82 * Math.pow(t, 1.3)), len = H * (0.78 + 0.44 * h32(seed, b, 8));
  return [dx * out - dz * hw, len * t * (1 - 0.12 * t * t), dz * out + dx * hw];
}

/** the tuft footprint's radius in metres (for coverage counts): its spread plus half a blade */
export const footprintOf = (spread, w, h, H0) => spread * w * (0.6 + 0.4 * h / H0) + 0.02;

/**
 * One cell of ground (C metres square at cell (ci, cj)) filled with tufts. Nine hummock sites a cell on a jittered 3 by 3 grid; each is a packed clump (clumpOf), taller in the middle
 * and a little taller or shorter than its neighbours; between them a fine jittered grid of lower tufts fills every gap the hummocks leave. Rows go out through put(x, z, h, w, seed, rank).
 *   o.density    the densest the cell may be, tufts per m2 (the clumps' tuft count follows it)
 *   o.spread     the average tuft footprint radius (m), o.height the average height (m)
 * Returns how many rows were put. Everything is a function of (ci, cj, seed): the same cell gives the same tufts wherever and whenever it is made.
 */
export function cellTufts(o) {
  const { ci, cj, C, seed, put, density: D = 40, spread: SP = 0.15, height: H0 = 0.3 } = o, G = C / 3, x0 = ci * C, z0 = cj * C, RW = o.row ?? null;   /* o.row + o.putRow(): a row through a scratch array, not six numbers in a call (each one boxed) */
  /*
 * o.even (0 as before.. 1) is a continuous sward: the hummocks jittered across their whole
 * site, of more varied size, no taller and no denser than the ground between them
 */
  const E = clamp(o.even ?? 0, 0, 1);
  /* the 25 sites a cell are pooled objects (SITE_POOL), filled in place; the same numbers as before */
  let ns = 0;
  for (let b = cj * 3 - 1; b <= cj * 3 + 3; b++) for (let a = ci * 3 - 1; a <= ci * 3 + 3; a++) {
    if (E) { hw(a, b, seed + 38); if (!(HV[0] >= 0.6 * E)) continue; }
    const s = SITE_POOL[ns] ?? (SITE_POOL[ns] = { x: 0, z: 0, R: 0, hs: 0, col: 0, key: 0, a: 0, b: 0, own: false, iR2: 0 }); ns++;
    hw(a, b, seed + 31); s.x = (a + 0.5 + (HV[0] - 0.5) * (0.7 + 0.3 * E)) * G; hw(a, b, seed + 32); s.z = (b + 0.5 + (HV[0] - 0.5) * (0.7 + 0.3 * E)) * G;
    hw(a, b, seed + 33); s.R = G * (0.4 - 0.12 * E + (0.2 + 0.3 * E) * HV[0]); hw(a, b, seed + 34); s.hs = 0.8 + 0.45 * HV[0] * (1 - 0.7 * E) + 0.12 * E; hw(a, b, seed + 35); s.col = HV[0]; s.key = (a * 73856093) ^ (b * 19349663);
    s.a = a; s.b = b; s.own = a >= ci * 3 && a < ci * 3 + 3 && b >= cj * 3 && b < cj * 3 + 3; s.iR2 = 1 / (s.R * s.R);
  }
  let n = 0;
  for (let si = 0; si < ns; si++) { const s = SITE_POOL[si];
    if (!s.own) continue;
    const m = clamp(Math.round(D * Math.PI * s.R * s.R * (0.8 - 0.18 * E)), 6, 64), rows = clumpOf({ n: m, radius: s.R, tuftR: SP * 0.8, seed: s.key + seed, heightMix: 0.45, reuse: true });
    for (let k = 0; k < m; k++) {
      const x = s.x + rows[k * 4], z = s.z + rows[k * 4 + 1]; VQ[0] = x / 3; VQ[1] = z / 3; vnw(seed + 40); const hh = H0 * s.hs * rows[k * 4 + 2] * (0.8 + 0.4 * HV[1]);
      hw(s.a * 131 + k, s.b, seed + 36); const sd = 0.62 * s.col + 0.38 * HV[0]; hw(s.a * 131 + k, s.b, seed + 37); const rank = HV[0] * 0.94;
      if (RW) { RW[0] = x; RW[1] = z; RW[2] = hh; RW[3] = rows[k * 4 + 3]; RW[4] = sd; RW[5] = rank; if (o.putRow()) n++; } else if (put(x, z, hh, rows[k * 4 + 3], sd, rank)) n++;
    }
  }
  /*
 * the gap fillers' lattice is global (gi = floor(x / f)). It was ci * nf + i, so a cell's fillers sat at ci * nf * f (4.18 m a cell for 4 m cells) and fell out of
 * their own cell a little more every cell from the origin: stripes of bare ground between the hummocks grew with distance, and past about 20 cells (80 m) no filler stood at all
 */
  const f = 1 / Math.sqrt(D * (0.62 + 0.2 * E)), gi0 = Math.floor(x0 / f), gj0 = Math.floor(z0 / f), nf = Math.ceil(C / f) + 1;
  for (let j = 0; j < nf; j++) {
    for (let i = 0; i < nf; i++) {
      const gi = gi0 + i, gj = gj0 + j; hw(gi, gj, seed + 50); const x = (gi + HV[0]) * f; hw(gi, gj, seed + 51); const z = (gj + HV[0]) * f;
      if (x < x0 || x >= x0 + C || z < z0 || z >= z0 + C) continue;
      let dm2 = 81, near = null;
      for (let q = 0; q < ns; q++) { const s = SITE_POOL[q], ex = x - s.x, ez = z - s.z, d2 = (ex * ex + ez * ez) * s.iR2; if (d2 < dm2) { dm2 = d2; near = s; } }
      if (dm2 < 0.81) continue; const dm = Math.sqrt(dm2);
      const gap = smooth(0.9, 1.15, dm); hw(gi, gj, seed + 52); const h52 = HV[0]; VQ[0] = x / 3; VQ[1] = z / 3; vnw(seed + 40); const hh = H0 * (0.55 + 0.3 * E + 0.35 * h52) * (0.85 + 0.3 * HV[1]);
      hw(gi, gj, seed + 53); const w2 = 0.9 + 0.26 * HV[0]; let c56 = 0; if (!near) { hw(gi, gj, seed + 56); c56 = HV[0]; } hw(gi, gj, seed + 54); const sd2 = 0.62 * (near ? near.col : c56) + 0.38 * HV[0]; hw(gi, gj, seed + 55); const rk2 = HV[0] * 0.94;
      if (RW) { RW[0] = x; RW[1] = z; RW[2] = hh; RW[3] = w2; RW[4] = sd2; RW[5] = rk2; RW[6] = gap; if (o.putRow()) n++; } else if (put(x, z, hh, w2, sd2, rk2, gap)) n++;
    }
  }
  return n;
}
