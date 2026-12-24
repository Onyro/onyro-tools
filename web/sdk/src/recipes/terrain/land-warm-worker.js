// land-warm-worker.js: works out a scene's land (the painted landforms and their Erode passes) off the page, and sends back the land cache pack. The page asks for it only when the land cache missed (terrain/land-warm.js): the very same rollingTerrain code runs here, so the cache keys and the numbers are the page's own and the page builds the land again from the pack with every entry a hit. A module worker: self.postMessage({ id, args }) -> { id, bytes (a land-cache pack), n, ms } | { id, error }.
import { rollingTerrain } from '../scene-fill.js';
import { landCache, packLand } from './land-cache.js';
/*
 * args.pack: the land cache entries the page already holds (a pack); they are read first, so only the entries
 * the page lacks are worked out here (one small stamp after 80 strokes of sea cliffs is seconds, not the cliffs again), and only those go back (keys names them).
 */
self.onmessage = async (e) => {
  const { id, args, life } = e.data;
  /* this work runs in one piece, so the worker can not answer a ping; it holds a named lock while it lives, and the browser lets it go the moment the worker is gone (land-warm.js) */
  if (life && globalThis.navigator?.locks) { await new Promise((ok) => { navigator.locks.request(life, () => { self.postMessage({ id, alive: true }); ok(); return new Promise(() => {}); }).catch(() => ok()); }); }   /* alive is said only while it holds the lock */
  try {
    const t0 = performance.now(), had = new Set();
    if (args.pack) { try { await landCache.load(args.pack); for (const k of landCache.persist) had.add(k); } catch (err) { /* an unreadable pack: everything is worked out */ } delete args.pack; }
    /* the range bakes the page's records carry (a non-enumerable property, so a structured clone drops it) come as args.bakes and are put back, so the keys are the page's */
    for (const lf of args.landforms ?? []) { const b = args.bakes?.[lf.id]; if (b) Object.defineProperty(lf, 'bake', { value: b, enumerable: false, configurable: true, writable: true }); }
    rollingTerrain(args);
    const keep = new Map(); for (const k of landCache.persist) { if (had.has(k)) continue; const p = landCache.entries.get(k); if (p) keep.set(k, p); }
    const bytes = packLand(keep); self.postMessage({ id, bytes, n: keep.size, keys: [...keep.keys()], used: [...landCache.used], had: had.size, ms: Math.round(performance.now() - t0) }, [bytes.buffer]);   /* used: every entry this land asked for, the page's own among them (the file keeps what a build used) */
  } catch (err) { self.postMessage({ id, error: String(err?.message ?? err) }); }
};
