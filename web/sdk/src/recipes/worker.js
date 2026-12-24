// Build worker: runs recipe.build + packing for a few proxies and posts the typed arrays back (transferred, not copied). One of a small pool (stream.js).
import { RECIPES } from './index.js';
import { buildChunk, transferList } from './chunk.js';
self.onmessage = (e) => {
  const m = e.data;
  try { const out = buildChunk(RECIPES[m.recipe], m.job); self.postMessage({ id: m.id, ...out }, transferList(out.packed)); }
  catch (err) { self.postMessage({ id: m.id, error: String(err?.stack ?? err) }); }
};
self.postMessage({ ready: true });
