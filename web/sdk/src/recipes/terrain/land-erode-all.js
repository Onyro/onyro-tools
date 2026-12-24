// land-erode-all.js: ERODE THE WHOLE LAND, the layer and the run. A record on the land stack, recipes.landscape.eroded[] (saved in the scene, like the strokes): { id, name, preset?, talus, gully, spread, strength 0..1, on, box: { x0, z0, c, nx, nz }, digest, key, ms } the numbers are the truth; the grid they gave (the height difference, metres, at strength 1) is remembered in the land cache (terrain/land-cache.js, entry.eall) under `key`, so opening the scene later costs a lookup. A cache without the grid shows the land as it was and the record says so (lost: true); Run again makes it in seconds. strength and on are not part of the key: the slider and the switch never run anything. landLayer(getList) -> { at(x, z) -> metres to add, box, lost(rec) } the layer landBrush adds on top of everything painted erodeWholeLand(env, heightAt, opts) -> { rec, ms,... } | { cancelled: true }
import { createLandErode } from './land-erode-gpu.js';
import { landCache, stableHash, canon, hashFloats } from './land-cache.js';
import { landTouch } from './land-touch.js';

export const eallKey = (r) => stableHash('eall|' + canon([r.talus, r.gully, r.spread, r.iterations ?? 0, r.digest, r.box]));
const FADE = 6;
const gridOf = (rec) => { const p = landCache.get(rec.key); return p?.eall ?? null; };

/** the layer: the grid of every record that is on, added after all the painted land */
export function landLayer(getList) {
  const memo = new WeakMap();
  const grid = (rec) => { let g = memo.get(rec); if (g === undefined || (g === null && landCache.entries.has(rec.key))) { g = gridOf(rec); memo.set(rec, g); } return g; };
  return {
    at(x, z) {
      let t = 0;
      for (const rec of getList()) {
        if (!rec || rec.on === false) continue; const g = grid(rec); if (!g) continue;
        const fx = (x - g.x0) / g.c, fz = (z - g.z0) / g.c; if (fx < 0 || fz < 0 || fx >= g.nx - 1 || fz >= g.nz - 1) continue;
        const i = fx | 0, j = fz | 0, a = fx - i, b = fz - j, k = j * g.nx + i, d = g.d, v = (d[k] * (1 - a) + d[k + 1] * a) * (1 - b) + (d[k + g.nx] * (1 - a) + d[k + g.nx + 1] * a) * b;
        const e = Math.min(1, Math.min(fx, fz, g.nx - 1 - fx, g.nz - 1 - fz) / FADE); t += v * (rec.strength ?? 1) * e * e * (3 - 2 * e);
      }
      return t;
    },
    lost: (rec) => !gridOf(rec),
    box: () => { let b = null; for (const r of getList()) if (r?.box) { const q = { x0: r.box.x0, z0: r.box.z0, x1: r.box.x0 + r.box.c * r.box.nx, z1: r.box.z0 + r.box.c * r.box.nz }; b = !b ? q : { x0: Math.min(b.x0, q.x0), z0: Math.min(b.z0, q.z0), x1: Math.max(b.x1, q.x1), z1: Math.max(b.z1, q.z1) }; } return b; },
  };
}

const tick = () => new Promise((r) => setTimeout(r, 0));
/**
 * erode the land as it stands (heightAt: everything painted included) in a square over `area` {x0, z0, x1, z1}, up to maxCells cells
 * opts: { talus, gully, spread, iterations, maxCells (1e6), cell?, onProgress(0..1, stage), cancel(): bool, name, preset }
 * the page stays usable: the sampling is in slices of about 20 ms, the kernel in batches, each followed by a yield
 */
export async function erodeWholeLand({ THREE, TSL, renderer }, heightAt, area, o = {}) {
  const t0 = performance.now(), maxCells = o.maxCells ?? 1000000, w = area.x1 - area.x0, h = area.z1 - area.z0;
  const c = Math.max(o.cell ?? 0, Math.sqrt(w * h / maxCells), 0.5), nx = Math.ceil(w / c) + 1, nz = Math.ceil(h / c) + 1, N = nx * nz, H = new Float32Array(N);
  const prog = (f, s) => { try { o.onProgress?.(f, s); } catch (e) { console.warn('erode: progress', e?.message ?? e); } };   /* fix3-load-land: a UI callback that throws never ends the run half way, with its buffers held */
  /* sampled in slices */
  let k = 0, last = performance.now();
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) H[k++] = heightAt(area.x0 + i * c, area.z0 + j * c);
    if (performance.now() - last > 20) { prog(0.35 * k / N, 'reading the land'); await tick(); last = performance.now(); if (o.cancel?.()) return { cancelled: true }; }
  }
  const tSample = performance.now() - t0, digest = hashFloats(H);
  const key = { talus: o.talus ?? 38, gully: o.gully ?? 0.5, spread: o.spread ?? 0.4, iterations: o.iterations ?? 120, digest, box: { x0: area.x0, z0: area.z0, c, nx, nz } };
  const K = createLandErode({ THREE, TSL, renderer, H, nx, nz, cell: c });
  let r; try { r = await K.run({ ...key, batch: 6, onProgress: (f) => prog(0.35 + 0.55 * f, 'eroding'), cancel: o.cancel, between: tick }); } catch (e) { K.dispose(); throw e; }
  if (r.cancelled) { K.dispose(); return { cancelled: true }; }
  prog(0.92, 'keeping the result'); let E; try { E = await K.read(); } finally { K.dispose(); }   /* land-2: a read back that fails or passes its deadline frees the buffers too (it threw past the dispose) */
  const d = new Float32Array(N); let bad = 0, mx = 0, removed = 0, laid = 0;
  for (let q = 0; q < N; q++) { let v = E[q] - H[q]; if (!Number.isFinite(v)) { v = 0; bad++; } d[q] = v; if (v < 0) removed -= v; else laid += v; if (Math.abs(v) > mx) mx = Math.abs(v); }
  const rec = { id: o.id ?? 'ea-' + Date.now().toString(36), name: o.name ?? 'Erode the whole land', ...(o.preset ? { preset: o.preset } : {}), talus: key.talus, gully: key.gully, spread: key.spread, iterations: key.iterations, strength: o.strength ?? 1, on: true, box: key.box, digest, ms: Math.round(performance.now() - t0) };
  rec.key = eallKey(rec); landCache.put(rec.key, { G: null, worn: [], floors: [], levels: [], eall: { x0: area.x0, z0: area.z0, c, nx, nz, d } }, true);
  prog(1, 'done'); landTouch();   /* the erode layer is in the cache: the land's heights changed (the LOD occluder pass wakes) */
  return { rec, ms: rec.ms, sampleMs: Math.round(tSample), gpuMs: r.ms, cells: N, cell: c, maxChange: +mx.toFixed(2), removed: Math.round(removed * c * c), laid: Math.round(laid * c * c), nonFinite: bad };
}
