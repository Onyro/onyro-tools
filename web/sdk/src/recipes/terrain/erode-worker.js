// erode-worker.js: the Erode pass off the main thread. A module worker around brush-erode.js: the very same pass, so the result is bit for bit what the page would have worked out. in { id, H (Float32Array), W (Float32Array), nx, nz, cell, o } out { id, H, stats } (H and W go in and H comes back by transfer)
import { erodeGrid } from './brush-erode.js';

self.onmessage = (e) => {
  const { id, H, W, nx, nz, cell, o } = e.data;
  try { const stats = erodeGrid(H, nx, nz, cell, W, o); self.postMessage({ id, H, stats }, [H.buffer]); }
  catch (err) { self.postMessage({ id, error: String(err && err.message || err) }); }
};
