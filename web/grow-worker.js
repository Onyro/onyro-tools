// grow-worker.js: grows a piece's shape off the page's thread. postMessage({ id, of, knobs }) -> { id, attrs, index } (arrays moved) or { id, error }
import * as THREE from 'three';
import { elementOf, growShape } from '/pieces.js';
self.onmessage = async ({ data: { id, of, knobs } }) => {
  try {
    const g = await growShape(THREE, await elementOf(of), knobs), attrs = {}, move = new Set();
    for (const [n, a] of Object.entries(g.attributes)) { if (a.isInterleavedBufferAttribute) throw new Error('interleaved ' + n); attrs[n] = { array: a.array, itemSize: a.itemSize, normalized: a.normalized }; move.add(a.array.buffer); }
    if (g.index) move.add(g.index.array.buffer);
    self.postMessage({ id, attrs, index: g.index?.array ?? null }, [...move]);
  } catch (e) { self.postMessage({ id, error: String(e?.message ?? e) }); }
};
self.postMessage({ ready: true });
