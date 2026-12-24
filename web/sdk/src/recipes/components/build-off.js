// build-off.js. A PLACED COMPONENT IS NEVER BUILT IN ONE MAIN-THREAD TASK. each kind's first build ran on the page's thread, one of them 1,641 ms in one task (makeComponent > createComponent > buildComponent > fieldMesh 1,394 ms, simplifyMesh 629 ms); in node the seven take 218 to 1,843 ms each. The pure-JS builder already runs in a Worker for the coral playground (coral/component-worker.js, which also keeps what it made in this browser's IndexedDB): this is that worker for every placed component. const B = await buildOff(graph, params, { lod, res, refs }) -> buildComponent's result (createComponent(env, graph, params, {...o, built: B }) then skips the build) The same build: the worker runs the same buildComponent on the same graph, knobs and refs (the test compares vertex counts and a position hash). One answer a key (the graph, the knobs, the refs, lod, res): a second ask while the first is out or after it came back is the same promise (stats.hits), and a new page asks the worker's cache first (stats.idbHits). A page with no Worker (node), or a worker that fails, builds on the page as before, counted (stats.page): the only path that is still one task, named. window.__compBuild: { asks, worker, hits, idbHits, page, fails, msMax }
import { buildComponent } from './index.js';

export const COMP_BUILD = (globalThis.__compBuild ??= { asks: 0, worker: 0, hits: 0, idbHits: 0, page: 0, fails: 0, timeouts: 0, msMax: 0, workerMsMax: 0 });
const MEM = new Map(), MEM_MAX = 32;
const fnv = (s, h = 2166136261) => { for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
/** the cache key of a build: everything it is made from (the version prefix changes when the builder's output does) */
export function buildKey(graph, params = {}, o = {}) { const s = JSON.stringify([graph, params, o.lod ?? 0, o.res ?? null, o.refs ?? null]); return 'comp1:' + (graph?.id ?? 'x') + ':' + fnv(s) + fnv(s, 5381) + ':' + s.length; }
let W = null, wid = 0, broken = false; const pend = new Map();
/*
 * a worker that dies without an error event (out of memory) or a cache that never answers would leave a component unplaced for good: past WAIT_MS the ask falls back to
 * the page's build, ONCE (a warning; stats.timeouts), and the worker is retired so later asks build on the page at once rather than wait again
 */
export const WAIT_MS = 60000;
const workerUrl = () => new URL('../coral/component-worker.js', import.meta.url);
function worker() {
  if (broken || typeof Worker !== 'function') return null;
  if (W) return W;
  try { W = new Worker(workerUrl(), { type: 'module', name: 'component-build' }); } catch (e) { broken = true; return null; }
  W.onmessage = (e) => { const p = pend.get(e.data?.id); if (!p) return; pend.delete(e.data.id); if (e.data.error) p.rej(new Error(e.data.error)); else p.res(e.data); };
  W.onerror = (e) => { const err = new Error('component worker: ' + (e?.message ?? e)); for (const p of pend.values()) p.rej(err); pend.clear(); try { W.terminate(); } catch { /* gone */ } W = null; broken = true; };
  return W;
}
const viaWorker = (msg, waitMs = WAIT_MS) => new Promise((res, rej) => { const w = worker(); if (!w) { rej(new Error('no worker')); return; } const id = ++wid;
  const tm = setTimeout(() => { if (!pend.has(id)) return; pend.delete(id); COMP_BUILD.timeouts = (COMP_BUILD.timeouts ?? 0) + 1; console.warn('[build-off] the component worker gave no answer in ' + waitMs + ' ms: this build falls back to the page, and so will the next'); broken = true; try { W?.terminate(); } catch { /* gone */ } W = null; for (const p of pend.values()) p.rej(new Error('component worker retired')); pend.clear(); rej(new Error('timeout')); }, waitMs);
  pend.set(id, { res: (v) => { clearTimeout(tm); res(v); }, rej: (e) => { clearTimeout(tm); rej(e); } }); try { w.postMessage({ id, ...msg }); } catch (e) { clearTimeout(tm); pend.delete(id); rej(e); } });
const onPage = (graph, params, o) => { const t0 = performance.now(), B = buildComponent(graph, params, o), ms = performance.now() - t0; COMP_BUILD.page++; if (ms > COMP_BUILD.msMax) COMP_BUILD.msMax = Math.round(ms); return B; };
/** buildComponent's result for (graph, params, o), built in the worker (or taken from its cache); the page's own build only where no worker runs */
export function buildOff(graph, params = {}, o = {}) {
  COMP_BUILD.asks++; const lod = o.lod ?? 0, res = o.res ?? null, refs = o.refs ?? null, key = buildKey(graph, params, { lod, res, refs });
  const had = MEM.get(key); if (had) { COMP_BUILD.hits++; MEM.delete(key); MEM.set(key, had); return had; }
  const p = viaWorker({ graph, params, lod, res, refs, key, read: true }, o.waitMs ?? WAIT_MS).then((r) => { COMP_BUILD.worker++; if (r.cached === 'hit') COMP_BUILD.idbHits++; if (r.ms > COMP_BUILD.workerMsMax) COMP_BUILD.workerMsMax = r.ms; return r.B; },
    () => { if (typeof Worker === 'function') COMP_BUILD.fails++; return onPage(graph, params, { lod, res, ...(refs ? { refs } : {}) }); });
  MEM.set(key, p); if (MEM.size > MEM_MAX) MEM.delete(MEM.keys().next().value); p.catch(() => MEM.delete(key));
  return p;
}
/** a test's reset: forget the answers and the worker */
export function resetBuildOff() { MEM.clear(); pend.clear(); try { W?.terminate(); } catch { /* gone */ } W = null; broken = false; for (const k of Object.keys(COMP_BUILD)) COMP_BUILD[k] = 0; }
