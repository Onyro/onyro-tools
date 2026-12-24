// stamp-worker.js: the raster of ONE exact stamp (land-brush.js exactStamp: its grid says nothing of the land under it) off the page. A module worker, one job, then it ends. in { lf } out { G } (land-brush's own grid, its arrays transferred) | { error }
import { landBrush } from './land-brush.js';
self.onmessage = (e) => {
  try { const G = landBrush([e.data.lf], () => 0).entries[0].G; self.postMessage({ G }, Object.values(G).filter((a) => a?.buffer).map((a) => a.buffer)); }
  catch (err) { self.postMessage({ error: String(err?.message ?? err) }); }
};
