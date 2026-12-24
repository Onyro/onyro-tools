// Hydraulic erosion of a heightfield. Pure JS, no three.js: raindrops run downhill over the field, pick up soil where they speed up and drop it where they slow, so the slopes break into gullies between spurs and the valleys silt into flat floors. Seeded and deterministic (the same field on every machine); run once when a recipe builds its land, and the result is kept ("frozen"): nothing moves at runtime. Any recipe with a heightfield can call it (a far mountain, a canyon's rim, a cliff's top, dunes with low rain). const { flow } = erode(hf, nx, nz, { drops: 60000, seed: 7 }) hf: Float32Array (nx * nz, row-major, x fastest), heights in any unit; changed in place { where: (i, j) -> 0..1, conserve: true }: drops start by the mask; with conserve they wear by its weight and lay what they carry where they stop (the mass is kept; the Erode brush) flow: Float32Array, 0..1 per cell: where the water ran (the gullies and the valley floors), for a shader's wet, dark and green The droplet model is the well-known one (Hans Theobald Beyer 2015, as Sebastian Lague's 2019 port): inertia, capacity from slope x speed x water, erosion over a small brush, evaporation. Heights are worked as a share of the field's own relief, so the knobs mean the same on a 100 m hill and a 2 km mountain.
import { mulberry } from '../util.js';

export const EROSION_SCHEMA = {
  drops: { type: 'integer', default: 60000, min: 0, max: 600000, desc: 'raindrops (more: deeper gullies; about one per cell is a mature slope)' },
  steps: { type: 'integer', default: 40, min: 4, max: 120, desc: 'how far each drop runs (cells)' },
  inertia: { type: 'number', default: 0.06, min: 0, max: 0.95, desc: 'how much a drop keeps its direction (high: long straight gullies)' },
  capacity: { type: 'number', default: 4, min: 0.5, max: 16, desc: 'how much soil a fast drop carries' },
  erode: { type: 'number', default: 0.3, min: 0, max: 1, desc: 'how fast the ground wears' },
  deposit: { type: 'number', default: 0.3, min: 0, max: 1, desc: 'how fast soil settles where a drop slows' },
  evaporate: { type: 'number', default: 0.02, min: 0, max: 0.2, desc: 'water lost each step' },
  radius: { type: 'integer', default: 2, min: 1, max: 5, desc: 'the brush a drop wears with (cells)' },
  seed: { type: 'integer', default: 7, min: 1, max: 99999, desc: 'seed' },
};

export function erode(hf, nx, nz, o = {}) {
  const P = Object.fromEntries(Object.entries(EROSION_SCHEMA).map(([k, d]) => [k, Math.min(d.max, Math.max(d.min, +(o[k] ?? d.default)))]));
  let lo = Infinity, hi = -Infinity; for (let i = 0; i < hf.length; i++) { const v = hf[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
  const span = Math.max(1e-6, hi - lo), N = nx * nz, h = new Float32Array(N), flow = new Float32Array(N);
  /* worked as a share of the relief times the field's size in cells (the slopes a drop feels are those of the model this was tuned on: a 0..1 map about 256 cells across) */
  const k = (Math.max(nx, nz) / 256) / span; for (let i = 0; i < N; i++) h[i] = (hf[i] - lo) * k;
  const mask = o.where ? new Float32Array(N) : null; if (mask) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) mask[j * nx + i] = Math.max(0, Math.min(1, o.where(i, j)));
  /* the brush: cells within the radius, weights falling to the edge */
  const R = P.radius | 0, BI = [], BW = []; { let s = 0; for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) { const d = Math.hypot(di, dj); if (d <= R) { BI.push([di, dj]); BW.push(R - d + 1e-3); s += R - d + 1e-3; } } for (let q = 0; q < BW.length; q++) BW[q] /= s; }
  const rnd = mulberry(P.seed * 7919 + 13), G = 4, minCap = 0.01, cons = !!o.conserve;   /* conserve: wear by the mask's weight, keep every grain */
  const hAt = (x, z) => { const i = x | 0, j = z | 0, u = x - i, v = z - j, a = j * nx + i; return { h: h[a] * (1 - u) * (1 - v) + h[a + 1] * u * (1 - v) + h[a + nx] * (1 - u) * v + h[a + nx + 1] * u * v, gx: (h[a + 1] - h[a]) * (1 - v) + (h[a + nx + 1] - h[a + nx]) * v, gz: (h[a + nx] - h[a]) * (1 - u) + (h[a + nx + 1] - h[a + 1]) * u }; };
  let spawned = 0;
  for (let d = 0; d < P.drops; d++) {
    let x = 1 + rnd() * (nx - 3), z = 1 + rnd() * (nz - 3);
    if (mask && rnd() > mask[(z | 0) * nx + (x | 0)]) continue; spawned++;
    let dx = 0, dz = 0, speed = 1, water = 1, sed = 0, last = -1;
    for (let s = 0; s < P.steps; s++) {
      const i = x | 0, j = z | 0, u = x - i, v = z - j, a = j * nx + i, g = hAt(x, z);
      dx = dx * P.inertia - g.gx * (1 - P.inertia); dz = dz * P.inertia - g.gz * (1 - P.inertia); const l = Math.hypot(dx, dz); if (l < 1e-9) break; dx /= l; dz /= l;
      last = a; x += dx; z += dz; if (x < 1 || z < 1 || x >= nx - 2 || z >= nz - 2) break;
      flow[a] += water * speed;
      const dh = hAt(x, z).h - g.h, cap = Math.max(-dh * speed * water * P.capacity, minCap);
      if (sed > cap || dh > 0) {   /* uphill or overloaded: drop soil (fill the pit when uphill) at the four corners */
        const put = dh > 0 ? Math.min(dh, sed) : (sed - cap) * P.deposit; sed -= put;
        h[a] += put * (1 - u) * (1 - v); h[a + 1] += put * u * (1 - v); h[a + nx] += put * (1 - u) * v; h[a + nx + 1] += put * u * v;
      } else {   /* wear the ground over the brush, never deeper than the drop fell */
        const take = Math.min((cap - sed) * P.erode, -dh) * (cons && mask ? mask[a] : 1);
        for (let q = 0; q < BI.length; q++) { const ii = i + BI[q][0], jj = j + BI[q][1]; if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue; const c = jj * nx + ii, w = take * BW[q], t = Math.min(h[c], w); h[c] -= t; sed += t; }
      }
      speed = Math.min(8, Math.sqrt(Math.max(0, speed * speed - dh * G))); water *= 1 - P.evaporate;   /* downhill speeds a drop up (the port's own sign slowed it) */
    }
    if (cons && sed > 0 && last >= 0) h[last] += sed;   /* what a drop still carries is laid where it stopped, so the mass is kept */
  }
  for (let i = 0; i < N; i++) hf[i] = h[i] / k + lo;
  /* the flow as a share: a log of how much water passed, the busiest gullies at 1 */
  let fm = 0; for (let i = 0; i < N; i++) { flow[i] = Math.log(1 + flow[i]); if (flow[i] > fm) fm = flow[i]; } if (fm > 0) for (let i = 0; i < N; i++) flow[i] /= fm;
  return { hf, flow, stats: { drops: spawned, relief: +span.toFixed(2) } };
}
