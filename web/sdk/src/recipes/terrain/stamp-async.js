// stamp-async.js: A BIG STAMP NEVER HOLDS THE PAGE OR THE LAND BRUSH. A district's ground is 0.5 to 10 s of raster; it is worked out in a worker of its own, one per stamp, so strokes painted meanwhile go their own way, taking the stamp out ends its worker (a cancelled stamp never lands), and a worker that fails or hangs ends in `ms` with an error the caller shows. const S = stampQueue({ make, ms }); S.put(lf, land) -> Promise<{...land's } | { cancelled } | { error }> (land(G): lays it, on the page) S.drop(id) S.has(id)
export function stampInWorker(lf, { ms = 60000 } = {}) {
  let w = null, t = null, stop = () => {};
  const done = new Promise((res, rej) => {
    const end = (f, v) => { clearTimeout(t); try { w?.terminate(); } catch (e) { /* gone already */ } f(v); }; stop = () => end(res, null);
    try { w = new Worker(new URL('./stamp-worker.js', import.meta.url), { type: 'module' }); } catch (e) { rej(e); return; }
    t = setTimeout(() => end(rej, new Error('no answer in ' + Math.round(ms / 1000) + ' s')), ms);
    w.onmessage = (e) => (e.data.error ? end(rej, new Error(e.data.error)) : end(res, e.data.G)); w.onerror = (e) => end(rej, new Error(String(e.message || 'the stamp worker stopped')));
    w.postMessage({ lf: { id: lf.id, style: lf.style, knobs: lf.knobs ?? {}, strokes: lf.strokes, stamp: true } });
  });
  return { done, stop };
}
/** how long a stamp may take: the largest town's 2,000 and more strokes took 42 s on a busy PC, so a minute and 0.1 s a stroke, five minutes at most */
export const stampLimit = (lf) => Math.min(300000, 60000 + 100 * (lf?.strokes?.length ?? 0));
export function stampQueue({ make = stampInWorker, ms = null } = {}) {
  const jobs = new Map(), drop = (id) => { const j = jobs.get(id); if (!j) return false; jobs.delete(id); j.stop(); return true; };
  const put = (lf, land) => { drop(lf.id); const j = make(lf, { ms: ms ?? stampLimit(lf) }); jobs.set(lf.id, j);
    return j.done.then((G) => { if (jobs.get(lf.id) !== j || !G) return { cancelled: true }; jobs.delete(lf.id); return land(G); }, (e) => { if (jobs.get(lf.id) !== j) return { cancelled: true }; jobs.delete(lf.id); return { error: String(e?.message ?? e) }; }); };
  return { put, drop, has: (id) => jobs.has(id), get size() { return jobs.size; } };
}
