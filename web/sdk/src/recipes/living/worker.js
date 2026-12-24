// living/worker.js: grows a living thing off the page's thread. { ticket, genome, level, ao, clock } in; { ticket, mesh } (typed arrays, transferred) or { ticket, error } out; with still: { w, h, yaw } the mesh is a small picture, { rgb, w, h } (still.js, no GPU). A slope's ground cannot cross (it is a function):
// a build on real ground runs on the page in slices (grow.js growAsync), or the copy is laid down in the vertex stage (holds.js gripShift).
import { grow } from './grow.js';
import { registerAdapters } from './adapters.js';
import { still } from './still.js';
registerAdapters();
const KEYS = ['positions', 'normals', 'uv', 'colors', 'packA', 'packB', 'indices'];
self.onmessage = (e) => {
  const { ticket, genome, level, ao, clock } = e.data;
  try {
    if (e.data.still) { const s = still(grow(genome, level ?? 'mid', { ao: 40 }), { ss: 2, ...e.data.still }); self.postMessage({ ticket, mesh: { rgb: s.rgb, w: s.w, h: s.h } }, [s.rgb.buffer]); return; }
    const t0 = performance.now(), m = grow(genome, level, { ao, clock }), o = { pieces: m.pieces, bounds: m.bounds, tris: m.tris, verts: m.verts, size: m.size, flexMax: m.flexMax, hold: m.hold, level: m.level, guard: m.guard, over: m.over, lean: m.lean, cut: m.cut, ms: Math.round(performance.now() - t0) }, tr = []; for (const k of KEYS) { o[k] = m[k]; tr.push(m[k].buffer); }
    self.postMessage({ ticket, mesh: o }, tr);
  } catch (err) { self.postMessage({ ticket, error: String(err?.stack ?? err) }); }
};
