// grow-worker.js: grows a piece's shape off the page's thread. postMessage({ id, of, knobs }) -> { id, attrs, index } (arrays moved) or { id, error }
import * as THREE from 'three';
import { elementOf, growShape } from '/pieces.js';
self.onmessage = async ({ data: { id, of, knobs } }) => {
  try {
    const g = await growShape(THREE, await elementOf(of), knobs), attrs = {}, move = new Set();
    for (const [n, a] of Object.entries(g.attributes)) { const I = a.isInterleavedBufferAttribute, array = I ? a.data.array : a.array; attrs[n] = { array, itemSize: a.itemSize, normalized: a.normalized, ...(I ? { stride: a.data.stride, offset: a.offset } : {}) }; move.add(array.buffer); }   /* several attributes may share one array: it goes once and stays one */
    if (g.index) move.add(g.index.array.buffer);
    self.postMessage({ id, attrs, index: g.index?.array ?? null }, [...move]);
  } catch (e) { self.postMessage({ id, error: String(e?.message ?? e) }); }
};
self.postMessage({ ready: true });
