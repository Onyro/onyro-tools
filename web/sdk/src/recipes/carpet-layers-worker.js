// carpet-layers-worker.js: planLayers off the main thread. Plain data in, plain data out; the main thread makes the functions back (hydratePlan). with o.cols the trees and crowns come back as columns (bake-cols.js rowsToCols, Float64: the very numbers), their typed arrays moved, not copied; the page makes the rows again in slices (colsToRowsAsync)
import { planLayers } from './carpet-layers.js';
import { rowsToCols, colsBuffers } from '../lens/bake-cols.js';
self.onmessage = (e) => { const { id, o } = e.data; try { const raw = planLayers({ ...o, raw: true, canopyKey: false });
  if (o.cols && Array.isArray(raw.trees) && Array.isArray(raw.crowns)) { raw.trees = rowsToCols(raw.trees); raw.crowns = rowsToCols(raw.crowns); raw.$cols = true; self.postMessage({ id, raw }, [...colsBuffers(raw.trees), ...colsBuffers(raw.crowns)]); }
  else self.postMessage({ id, raw }); } catch (err) { self.postMessage({ id, error: String(err?.message ?? err) }); } };
