// erode-async.js: THE ERODE PASS IN A WORKER, with a count of what is working. erodeInWorker(H, W, nx, nz, cell, o) -> Promise<{ H, stats }> | null (null: no Worker here, the caller works it out as before) erodeBusy -> { n, onChange(fn) } n jobs running; cancel(key) drops a queued job that a newer stroke replaced.
let worker = null, seq = 0; const waiting = new Map(), queue = []; let running = null;
export const erodeBusy = { n: 0, subs: new Set(), onChange(fn) { this.subs.add(fn); return () => this.subs.delete(fn); } };
const bump = (d) => { erodeBusy.n += d; for (const f of erodeBusy.subs) { try { f(erodeBusy.n); } catch (e) { /* a listener failed */ } } };
function pump() {
  if (running || !queue.length) return; running = queue.shift();
  const j = running; worker.postMessage({ id: j.id, H: j.H, W: j.W, nx: j.nx, nz: j.nz, cell: j.cell, o: j.o }, [j.H.buffer, j.W.buffer]);
}
export function erodeInWorker(H, W, nx, nz, cell, o, key = null) {
  if (typeof Worker === 'undefined' || globalThis.__noErodeWorker) return null;
  if (!worker) {
    try { worker = new Worker(new URL('./erode-worker.js', import.meta.url), { type: 'module' }); } catch (e) { worker = null; globalThis.__noErodeWorker = true; return null; }
    worker.onmessage = (e) => { const w = waiting.get(e.data.id); waiting.delete(e.data.id); running = null; if (w) { bump(-1); e.data.error ? w.rej(new Error(e.data.error)) : w.res(e.data); } pump(); };
    worker.onerror = (e) => { running = null; for (const [, w] of waiting) { bump(-1); w.rej(new Error(String(e.message || 'erode worker'))); } waiting.clear(); queue.length = 0; };
  }
  /* a newer job for the same key (the same stroke, moved on) replaces a queued one */
  if (key) for (let i = queue.length - 1; i >= 0; i--) if (queue[i].key === key) { const q = queue.splice(i, 1)[0]; const w = waiting.get(q.id); waiting.delete(q.id); if (w) { bump(-1); w.rej(new Error('replaced')); } }
  const id = ++seq; bump(1);
  return new Promise((res, rej) => { waiting.set(id, { res, rej }); queue.push({ id, key, H, W, nx, nz, cell, o }); pump(); });
}
