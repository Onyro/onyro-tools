// rock-worker.js — builds stone meshes off the main thread (module worker); used by buildRockLibraryAsync in rocks.js
import { buildRockData } from './rock-stones.js';
self.onmessage = e => {
  const { id, kind, seed, knobs, levels } = e.data;
  const d = buildRockData(kind, seed, knobs, levels);
  self.postMessage({ id, d }, [d.pos.buffer, d.nrm.buffer, d.rd.buffer, d.morph.buffer, d.hull.buffer, ...d.lods.map(l => l.buffer)]);
};
