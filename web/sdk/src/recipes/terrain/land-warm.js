// land-warm.js: a land cache MISS no longer runs the Erode passes on the page. const L = await buildLandWarm(() => buildScene(def, tier, o)) builds with LAND_DEFER on: a hit builds at once; a miss throws at the first Erode pass the page would run (land-brush.js), the page keeps drawing and answering while terrain/land-warm-worker.js works the land out (the same code, so the same keys and numbers), the pack goes into the land cache (and is written back with the next save), and the build runs again, every entry a hit Falls back to the old way (the page works it out) without Worker support, on a worker error, or when the worker's pack still misses.
import { landCache, packLand } from './land-cache.js';
import { erodeBusy } from './erode-async.js';
import { localGet, localPut } from '../../lens/local-store.js';
const DEFER = () => (globalThis.__landDefer ??= { on: false });
export const landWarmStats = globalThis.__landWarm ??= { runs: 0, ms: 0, pageMs: 0, bytes: 0, entries: 0, failed: 0 };
const busy = (d) => { erodeBusy.n += d; for (const f of erodeBusy.subs) { try { f(erodeBusy.n); } catch (e) { /* a listener failed */ } } };
/** the options the worker needs: no lakes, falls or rivers (they sit on top of the land and are not part of its cache keys), nothing that cannot be cloned */
export function cloneableArgs(o) {
  const out = {}; for (const [k, v] of Object.entries(o ?? {})) { if (typeof v === 'function' || k === 'lakes' || k === 'falls' || k === 'rivers' || k === 'keep') continue; try { out[k] = structuredClone(v); } catch (e) { /* skipped: not cloneable */ } }
  return out;
}
/*
 * what the worker needs beside the cloned options, so its keys are the page's and it works out only what the page lacks.
 * bakes: the eroded bakes the records carry (a non-enumerable property, so a clone drops it;
 * them: every key after the first baked range differed, its pack never matched, and the page then worked the whole land out itself on its own thread, minutes with nothing drawn).
 * pack: the entries the page holds (land-warm-worker.js reads them first).
 */
export function warmExtras(landforms) {
  const bakes = {}; for (const l of landforms ?? []) if (l?.bake) bakes[l.id] = l.bake;
  const keep = new Map(); for (const k of landCache.persist) { const p = landCache.entries.get(k); if (p) keep.set(k, p); }
  let pack = null; try { if (keep.size) pack = packLand(keep); } catch (e) { pack = null; }
  return { bakes, pack };
}
export function warmInWorker(args, { ms = 0 } = {}) {   /* ms: ended with err.timeout after so long; 0: never */
  return new Promise((res0, rej0) => {
    let w, t = null; const res = (v) => { clearTimeout(t); res0(v); }, rej = (e) => { clearTimeout(t); rej0(e); }; try { w = new Worker(new URL('./land-warm-worker.js', import.meta.url), { type: 'module' }); } catch (e) { rej(e); return; }
    /*
 * A KILLED WORKER ANSWERS TOO (the browser may end one for memory with no error event; the open then waited for ever). It holds a lock named for this run; once it says so the page asks for the same
 * lock, and gets it only when the worker is gone. Where a page has no locks (http over the network) the cover's line and its buttons are what is left
 */
    const life = 'land-worker-' + Math.random().toString(36).slice(2); let over = false; const end = () => { over = true; w.terminate(); };
    w.onmessage = (e) => { if (e.data.alive) { globalThis.navigator?.locks?.request?.(life, () => { if (!over) { end(); rej(new Error('the land worker died')); } })?.catch?.(() => {}); return; } end(); e.data.error ? rej(new Error(e.data.error)) : res(e.data); };
    w.onerror = (e) => { end(); rej(new Error(String(e.message || 'land worker'))); };
    if (ms > 0) t = setTimeout(() => { end(); rej(Object.assign(new Error('the land worker gave no answer in ' + Math.round(ms / 1000) + ' s'), { timeout: true })); }, ms);
    w.postMessage({ id: 1, args, life });
  });
}
/*
 * THIS BROWSER'S OWN COPY of what the land worker made here (lens/local-store.js, by scene). A page that does not write the scene's land file (autosave=0, a device that only
 * looks) used to work the same land out on every open; now the entries the file lacks are kept on the device and read before the worker is asked. Keys are content keys: an old copy is only unused.
 */
const localKey = () => (landCache.scene && typeof indexedDB !== 'undefined' && !globalThis.__noLandLocal ? 'landwarm:' + landCache.scene : null);
async function keepLocal() {
  const lk = localKey(); if (!lk) return false;
  try { const keep = new Map(); for (const k of landCache.persist) { if (landCache.inFile.has(k) || !landCache.used.has(k)) continue; const p = landCache.entries.get(k); if (p) keep.set(k, p); }
    if (!keep.size) return false; const ok = await localPut(lk, packLand(keep)); landWarmStats.localKept = ok ? keep.size : 0; return ok; } catch (e) { return false; }
}
/** a build that sets a missed river aside: its solve runs in slices between frames (sea/river-land.js riverMiss), then the build goes again (the river is a cache hit now) */
async function buildR(build) { for (let n = 0; n < 24; n++) { try { return build(); } catch (x) { if (!x?.riverMiss) throw x; try { await x.solve(); } catch (err) { console.warn('[land warm] a river solve failed, the page works it out itself:', String(err?.message ?? err).slice(0, 120)); } } } return build(); }
export async function buildLandWarm(build, { warm = warmInWorker, onWait = null } = {}) {
  const D = DEFER(), t0 = performance.now(); D.on = !!(landCache.on && typeof Worker !== 'undefined' && !globalThis.__noLandWarm); globalThis.__riverDefer = D.on;   /* rivers are sliced in every build of this load, also the one after the land worker (it is not given the rivers) */
  try { return build(); }
  catch (e00) {
    /* a river the cache lacks is solved here in slices between frames (sea/river-land.js: one 2080 ms task on the valley's first open), then the land is built again (a hit); one pass a river, a landform's miss goes on below */
    let e0 = e00; for (let n = 0; e0?.riverMiss && n < 24; n++) { landWarmStats.riverSolves = (landWarmStats.riverSolves ?? 0) + 1; try { await e0.solve(); } catch (err) { console.warn('[land warm] a river solve failed, the page works it out itself:', String(err?.message ?? err).slice(0, 120)); } try { return build(); } catch (x) { e0 = x; } }
    if (!e0?.landMiss) throw e0; let e = e0;
    { const lk = localKey(), b = lk ? await localGet(lk).catch(() => null) : null;
      if (b && await landCache.load(b)) { landWarmStats.localKB = Math.round(b.length / 1024); try { const out = await buildR(build); landWarmStats.local = true; return out; } catch (e1) { if (!e1?.landMiss) throw e1; e = e1; landWarmStats.local = false; } } }
    D.on = false; landWarmStats.runs++;
    let r = null; landWarmStats.args = globalThis.__landWarmKeepArgs ? cloneableArgs(e.landArgs) : null; busy(1); onWait?.(true);
    landWarmStats.waiting = true;
    try { r = await warm({ ...cloneableArgs(e.landArgs), ...warmExtras(e.landArgs?.landforms) }); } catch (err) { landWarmStats.failed++; console.warn('[land warm] the page works the land out itself:', String(err?.message ?? err).slice(0, 120)); } finally { landWarmStats.waiting = false; busy(-1); onWait?.(false); }
    if (r?.bytes) { const ok = await landCache.load(r.bytes); landWarmStats.ms += r.ms; landWarmStats.bytes += r.bytes.length; landWarmStats.entries += r.n; if (ok) landCache.schedule?.(); }
    const tr = performance.now(), hits0 = landCache.stats.hits, miss0 = landCache.stats.misses; const out = await buildR(build); landWarmStats.retryMs = Math.round(performance.now() - tr); landWarmStats.retryHits = landCache.stats.hits - hits0; landWarmStats.retryMisses = landCache.stats.misses - miss0; keepLocal(); return out;
  } finally { D.on = false; globalThis.__riverDefer = false; landWarmStats.pageMs += performance.now() - t0; }
}
