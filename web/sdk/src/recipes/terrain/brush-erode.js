// brush-erode.js: THE ERODE BRUSH'S PASS. Pure JS, CPU, deterministic. Works on a height grid under one stroke, weighted by the brush's falloff (W, 0..1 per cell), and keeps the mass (what it takes off the flanks it lays down lower): 1. thermal relax slopes steeper than the talus angle slump down (8 neighbours, a share of the excess each step, until nothing under the brush is steeper than the talus); 2. gullies raindrops (terrain/erosion.js, the droplet model, in its mass-keeping mode) cut gullies down the relaxed flanks and drop their soil where they slow; 3. foothills what came down (the deposit) is spread outward by `spread`, so the base rises and the mountain blends into the plain; 4. relax again a last thermal pass, so the spread and the gullies never leave a face steeper than the talus. The same pass with no gullies and no spread is Raise's max slope (land-brush.js): a raised mountain settles to that angle. erodeGrid(H, nx, nz, cell, W, { talus, gully, spread, seed, quick }) -> { ms, removed, deposited, iters, excess } H (Float32Array, m) is changed in place relaxGrid(H, nx, nz, cell, W, talusDeg, { iters, tol }) -> { iters, excess } ERODE_SCHEMA, ERODE_PRESETS (Soft hills, Alpine, Desert mesa, Volcanic: the same brush, different knobs), erodeKnobs(stroke)
import { erode } from './erosion.js';

export const ERODE_SCHEMA = {
  talus: { type: 'number', default: 38, min: 20, max: 45, unit: 'deg', desc: 'the steepest a slope may stand under the brush; steeper faces slump down to it', words: ['gentler', 'steeper', 'slumped', 'rounded'], tier: 'essential', group: 'erode' },
  gully: { type: 'number', default: 0.5, min: 0, max: 1, desc: 'from smooth flanks to heavily gullied ones (raindrops cutting down the slopes)', words: ['gullied', 'smooth', 'cut by water', 'rills'], tier: 'essential', group: 'erode' },
  spread: { type: 'number', default: 0.4, min: 0, max: 1, desc: 'how far the eroded soil spreads out into foothills round the base', words: ['foothills', 'blended', 'sharp base', 'aprons'], tier: 'more', group: 'erode' },
};
export const ERODE_PRESETS = [
  { id: 'soft-hills', name: 'Soft hills', talus: 22, gully: 0.15, spread: 0.9, desc: 'low, rounded slopes and wide foothills' },
  { id: 'alpine', name: 'Alpine', talus: 40, gully: 0.75, spread: 0.35, desc: 'steep faces cut by gullies, scree fans at the foot' },
  { id: 'desert-mesa', name: 'Desert mesa', talus: 45, gully: 0.35, spread: 0.15, desc: 'steep walls kept, a short talus apron, a few dry washes' },
  { id: 'volcanic', name: 'Volcanic', talus: 33, gully: 0.9, spread: 0.6, desc: 'an even cone, deep radial gullies, ash spread wide' },
];
const clampK = (k, v) => { const d = ERODE_SCHEMA[k]; return Number.isFinite(+v) ? Math.min(d.max, Math.max(d.min, +v)) : d.default; };
/** a stroke's erode knobs: its preset's, then its own (C17: each knob on the stroke) */
export function erodeKnobs(s = {}) { const P = ERODE_PRESETS.find((p) => p.id === s.preset) ?? {}; const o = {}; for (const k of Object.keys(ERODE_SCHEMA)) o[k] = clampK(k, s[k] ?? P[k]); return o; }

const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
/** thermal relax: each cell under the brush sheds half its largest excess over the talus to its lower neighbours (shared by excess); the brush's weight fades the talus to 62 deg at its edge.
 *  The talus is held 5 % under the angle asked, so the true slope between the 8 directions stays within it. */
export function relaxGrid(H, nx, nz, cell, W, talusDeg, { iters = 2000, tol = 0.02 } = {}) {
  const N = nx * nz, D = new Float32Array(N), T = new Float32Array(N), tA = Math.tan(talusDeg * Math.PI / 180) * 0.95, tB = Math.tan(62 * Math.PI / 180), dist = N8.map(([a, b]) => Math.hypot(a, b) * cell);
  const act = []; for (let k = 0; k < N; k++) if (W[k] > 0.01) { const w = Math.min(1, W[k] / 0.8); T[k] = tB + (tA - tB) * w; act.push(k); }
  const ex = new Float32Array(8); let it = 0, worst = 0;
  for (; it < iters; it++) {
    D.fill(0); worst = 0;
    for (const k of act) {
      const i = k % nx, j = (k / nx) | 0, h = H[k]; let sum = 0, mx = 0;
      for (let q = 0; q < 8; q++) { const ii = i + N8[q][0], jj = j + N8[q][1]; ex[q] = 0; if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue; const e = h - H[jj * nx + ii] - T[k] * dist[q]; if (e > 0) { ex[q] = e; sum += e; if (e > mx) mx = e; } }
      if (mx <= 0) continue; if (mx > worst) worst = mx;
      const mv = 0.5 * mx; D[k] -= mv;
      for (let q = 0; q < 8; q++) if (ex[q] > 0) D[(j + N8[q][1]) * nx + i + N8[q][0]] += mv * ex[q] / sum;
    }
    for (let k = 0; k < N; k++) H[k] += D[k];
    if (worst < tol) break;
  }
  return { iters: it, excess: +worst.toFixed(3) };
}

/** the Erode brush on a grid (see the head of the file) */
export function erodeGrid(H, nx, nz, cell, W, o = {}) {
  const t0 = (globalThis.performance ?? Date).now(), K = erodeKnobs(o), N = nx * nz, H0 = Float32Array.from(H);
  const tol = Math.max(0.01, cell * 0.004), cap = o.quick ? 140 : 3000;   /* the quick pass while painting 400 -> 140 sweeps (the full pass on lifting settles the rest, in a worker) */
  /* 1. slump the faces to the talus */
  let r = relaxGrid(H, nx, nz, cell, W, K.talus, { iters: cap, tol });
  /* 2. gullies down the relaxed flanks: raindrops where the brush is, cutting by its weight, every grain kept (laid down where the drop slows, stops or leaves) */
  if (K.gully > 0.01 && !o.quick) {
    let act = 0; for (let k = 0; k < N; k++) act += W[k];
    erode(H, nx, nz, { drops: Math.round(act * 1.6 * K.gully * (o.strength ?? 1)), steps: 60, inertia: 0.3, capacity: 3 + 5 * K.gully, erode: 0.35, deposit: 0.25, radius: 2, seed: o.seed ?? 7, where: (i, j) => W[j * nx + i], conserve: true });
  }
  /* 3. foothills: the deposit (where the land rose) spread outward, a box blur of the rise only, its sum kept */
  const rad = Math.min(60, Math.round(K.spread * 0.4 * (o.r ?? cell * 40) / cell)), up = new Float32Array(N);
  if (rad > 0) {
    for (let k = 0; k < N; k++) up[k] = Math.max(0, H[k] - H0[k]);
    const tmp = new Float32Array(N), out = new Float32Array(N), line = (src, dst, sx, sy, n, m) => { for (let b = 0; b < m; b++) { let acc = 0; const at = (a) => src[b * sy + a * sx]; for (let a = -rad; a <= rad; a++) acc += a >= 0 && a < n ? at(a) : 0; for (let a = 0; a < n; a++) { dst[b * sy + a * sx] = acc / (2 * rad + 1); const ia = a - rad, ib = a + rad + 1; if (ia >= 0) acc -= at(ia); if (ib < n) acc += at(ib); } } };
    line(up, tmp, 1, nx, nx, nz); line(tmp, out, nx, 1, nz, nx);
    let a = 0, b = 0; for (let k = 0; k < N; k++) { a += up[k]; b += out[k]; } const g = b > 0 ? a / b : 1;
    for (let k = 0; k < N; k++) H[k] += out[k] * g - up[k];
  }
  /* 4. relax again: no face left steeper than the talus */
  const r2 = relaxGrid(H, nx, nz, cell, W, K.talus, { iters: cap, tol });
  let removed = 0, deposited = 0; for (let k = 0; k < N; k++) { const d = H[k] - H0[k]; if (d < 0) removed -= d; else deposited += d; }
  const A = cell * cell;
  return { ms: Math.round((globalThis.performance ?? Date).now() - t0), removed: Math.round(removed * A), deposited: Math.round(deposited * A), iters: r.iters + r2.iters, excess: r2.excess, knobs: K };
}

/*
 * the Smooth brush's pass: the land relaxes toward its local average under the brush. Diffusion in flux form: each pair of
 * neighbouring cells swaps a share of their height difference, scaled by the weaker brush weight of the two, so what one gives the other takes (the sum under the brush is kept;
 * only the shape changes) and a cell with no weight never moves. Repeated strokes smooth more; it never levels to one height (that is Flatten). H changes in place.
 * smoothGrid(H, nx, nz, cell, W, { iters }) -> { iters }
 */
export function smoothGrid(H, nx, nz, cell, W, { iters = 40 } = {}) {
  const N = nx * nz, D = new Float32Array(N), K = 0.24;
  for (let it = 0; it < iters; it++) {
    D.fill(0);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, wk = W[k]; if (wk <= 0.001) continue;
      if (i + 1 < nx) { const w = Math.min(wk, W[k + 1]); if (w > 0.001) { const f = K * w * (H[k + 1] - H[k]); D[k] += f; D[k + 1] -= f; } }
      if (j + 1 < nz) { const w = Math.min(wk, W[k + nx]); if (w > 0.001) { const f = K * w * (H[k + nx] - H[k]); D[k] += f; D[k + nx] -= f; } }
    }
    for (let k = 0; k < N; k++) H[k] += D[k];
  }
  return { iters };
}
