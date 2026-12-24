// Streamed field build: strands are built and packed in a pool of Web Workers (typed arrays transferred, not copied), the proxies nearest to the camera first,
// and the picture appears as soon as the first chunk is on the GPU; the rest fills in. Built chunks are cached (memory + IndexedDB, in try/catch) by (recipe, params, seed, tier, proxies).
//
//   createField(env, id, proxies, { stream: true, focus?: [x, y, z] | camera?: THREE.Camera, workers?: n, cache?: false })     returns at once; field.ready (first pool on screen), field.done (everything built), field.progress 0..1
//   createFieldAsync(...)                                                                                                   the same, resolved after the first chunk
//   prewarmBuildWorkers(n)     start the workers early (a page can do it while it loads: a worker takes ~0.1 s to load the recipe modules)
//   clearBuildCache()          drop the memory and IndexedDB caches
//   buildStats()               { workers, jobs, cacheHits, cacheMisses, ... }
//
// The chunk layout is invisible to the field: field.pool is the first (nearest) pool, field.pools lists all of them, field.stats / field.tris / update / step / grow / setOffset / dispose work on all.
// Recipes with extras or a driver (mushroom, swarm, hive, anthozoica, bouquet) are not split (their extras read the whole pool); they build as before.
import { hashSeed } from './util.js';
import { buildChunk, transferList } from './chunk.js';
import { mergePacked } from './pack.js';
import { fitProxy } from './scatter.js';

export const BUILD_VERSION = 'v1.1-1';       // bump when a recipe's build() output changes: it is part of every cache key
const STREAM_MIN = 24000;                     // below this many strands a field is one pool (the TSL work per pool is not free)
const stats = { workers: 0, jobs: 0, cacheHits: 0, cacheMisses: 0, memHits: 0, idbHits: 0, idbPuts: 0, workerErrors: 0 };
export const buildStats = () => ({ ...stats });

// ------------------------------------------------------------------------------------------------ worker pool
let workers = [], queue = [], nextId = 1, workerFail = false;
const pending = new Map();
function spawn() {
  const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }), rec = { w, busy: null, ready: false };
  w.onmessage = (e) => { const m = e.data; if (m.ready) { rec.ready = true; pump(); return; } const p = pending.get(m.id); if (!p) return; pending.delete(m.id); rec.busy = null; if (m.error) { stats.workerErrors++; p.reject(new Error(m.error)); } else p.resolve(m); pump(); };
  w.onerror = (e) => { workerFail = true; for (const [id, p] of pending) { if (p.rec === rec) { pending.delete(id); p.reject(new Error('worker failed: ' + (e.message ?? 'load'))); } } rec.dead = true; pump(); };
  workers.push(rec); stats.workers = workers.length; return rec;
}
export function prewarmBuildWorkers(n = defaultWorkers()) { if (typeof Worker === 'undefined' || workerFail) return 0; while (workers.length < n) spawn(); return workers.length; }
export function defaultWorkers(tierName = 'desktop') { const hw = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 4; return tierName === 'phone' ? Math.min(2, Math.max(1, hw - 2)) : Math.max(1, Math.min(6, hw - 2)); }
function pump() {
  workers = workers.filter((r) => !r.dead);
  for (const rec of workers) { if (!rec.ready || rec.busy || !queue.length) continue; const job = queue.shift(); rec.busy = job.id; pending.get(job.id).rec = rec; rec.w.postMessage({ id: job.id, recipe: job.recipe, job: job.job }); }
}
/** run one chunk job on a worker (or null when workers are not available: the caller builds it on the main thread) */
function runOnWorker(recipeId, job, nWorkers) {
  if (typeof Worker === 'undefined' || workerFail) return null;
  try { prewarmBuildWorkers(nWorkers); } catch { workerFail = true; return null; }
  const id = nextId++; stats.jobs++;
  return new Promise((resolve, reject) => { pending.set(id, { resolve, reject, rec: null }); queue.push({ id, recipe: recipeId, job }); pump(); });
}

// ------------------------------------------------------------------------------------------------ cache
const mem = new Map(), MEM_MAX = 6; let idbP = null;
function idb() { if (idbP) return idbP; idbP = new Promise((res) => { try { const r = indexedDB.open('recipes-build-cache', 1); r.onupgradeneeded = () => r.result.createObjectStore('chunks'); r.onsuccess = () => res(r.result); r.onerror = () => res(null); r.onblocked = () => res(null); } catch { res(null); } }); return idbP; }
const idbReq = (db, mode, fn) => new Promise((res) => { try { const tx = db.transaction('chunks', mode), st = tx.objectStore('chunks'), r = fn(st); tx.oncomplete = () => res(r?.result ?? true); tx.onerror = tx.onabort = () => res(null); } catch { res(null); } });
const bytesOf = (c) => c.packed.sd.byteLength + c.packed.rest.byteLength + c.packed.state.byteLength;
async function cacheGet(key) {
  const m = mem.get(key); if (m) { mem.delete(key); mem.set(key, m); stats.memHits++; return m; }
  const db = await idb(); if (!db) return null; const v = await idbReq(db, 'readonly', (st) => st.get(key)); if (v?.packed) { stats.idbHits++; remember(key, v); return v; } return null;
}
function remember(key, c) { mem.set(key, c); while (mem.size > MEM_MAX) mem.delete(mem.keys().next().value); }
async function cachePut(key, c) {
  remember(key, c); if (bytesOf(c) > 48 * 2 ** 20) return;                              // a 100 MB moss field is rebuilt (about 2 s in the workers), not stored
  const db = await idb(); if (!db) return; const n = await idbReq(db, 'readonly', (st) => st.count()); if (n > 40) await idbReq(db, 'readwrite', (st) => st.clear());
  if (await idbReq(db, 'readwrite', (st) => st.put({ packed: c.packed, infos: c.infos, at: Date.now() }, key))) stats.idbPuts++;
}
export async function clearBuildCache() { mem.clear(); const db = await idb(); if (db) await idbReq(db, 'readwrite', (st) => st.clear()); }
const hashStr = (s) => { let a = 0x811c9dc5, b = 0x1b873593; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b + c, 0x85ebca6b) ^ (b >>> 13); } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
const keyOf = (recipeId, P, seed, tierName, q, chunkProxies) => hashStr(JSON.stringify([BUILD_VERSION, recipeId, P, seed, tierName, +q.toFixed(4), chunkProxies]));

// ------------------------------------------------------------------------------------------------ the streamed field
/** deps: { createPool, RECIPES, validate, TIERS }  (passed in by index.js, which owns the registry) */
export function createStreamedField(deps, env, id, proxies, opts, builtin) {
  const { createPool, RECIPES, validate, TIERS } = deps, recipe = RECIPES[id], tierName = opts.tier ?? 'desktop', tier = TIERS[tierName], seed = opts.seed ?? 1;
  const field = { id, recipe, proxies, params: validate(id, opts.params), tier, seed, pools: [], extras: null, group: new env.THREE.Group(), time: 0, streaming: true, glowPoints: [], timing: {}, progress: 0, quality: tier.q };
  field.group.name = 'recipe-field-' + id;
  Object.defineProperty(field, 'pool', { get: () => field.pools[0] ?? null, enumerable: true });
  Object.defineProperty(field, 'stats', { get: () => ({ strands: field.pools.reduce((n, p) => n + p.N, 0), particles: field.pools.reduce((n, p) => n + p.P, 0), activeProxies: field.pools.reduce((n, p) => n + (p.stats.activeProxies ?? 0), 0), pools: field.pools.length }), enumerable: true });
  Object.defineProperty(field, 'tris', { get: () => field.pools.reduce((n, p) => n + p.sweeps.reduce((m, s) => m + (s.tris ?? 0), 0), 0), enumerable: true });
  let token = 0, growState = null, offsets = new Map(), resolveReady, resolveDone;
  const newPromises = () => { field.ready = new Promise((r) => { resolveReady = r; }); field.done = new Promise((r) => { resolveDone = r; }); };
  newPromises();

  function start() {
    const my = ++token, P = field.params, S = recipe.meta.S, n = proxies.length, T0 = performance.now(); let q = tier.q;
    field.timing = { t0: T0, firstChunk: null, firstPool: null, done: null, chunks: [], cacheHits: 0 }; field.progress = 0;
    const pr = proxies.map((p, i) => ({ ...p, id: p.id ?? i })), focus = opts.focus ?? (opts.camera ? [opts.camera.position.x, opts.camera.position.y, opts.camera.position.z] : null) ?? [pr.reduce((s, p) => s + p.pos[0], 0) / n, 0, pr.reduce((s, p) => s + p.pos[2], 0) / n];
    const idx = pr.map((_, i) => i).sort((a, b) => { const da = Math.hypot(pr[a].pos[0] - focus[0], pr[a].pos[1] - focus[1], pr[a].pos[2] - focus[2]) - (fitProxy(pr[a]).R || 0), db = Math.hypot(pr[b].pos[0] - focus[0], pr[b].pos[1] - focus[1], pr[b].pos[2] - focus[2]) - (fitProxy(pr[b]).R || 0); return da - db || a - b; });
    const nW = opts.workers ?? defaultWorkers(tierName), useWorkers = builtin && nW > 0 && opts.workers !== 0;
    const nearN = n <= 4 ? n : Math.min(5, Math.max(2, Math.round(n / 5))), chunks = [idx.slice(0, nearN)];
    const rest = idx.slice(nearN); if (rest.length) { const per = Math.max(3, Math.ceil(rest.length / Math.max(1, Math.min(nW - 1, 5)))); for (let i = 0; i < rest.length; i += per) chunks.push(rest.slice(i, i + per)); }
    const budget = Math.max(1, Math.floor(tier.maxStrands / n)), results = new Array(chunks.length).fill(null), poolsOf = [];
    let created = 0;
    const alive = () => token === my;
    const makePool = (chunkIdxs) => {                                              // chunkIdxs: indices into `chunks`, in order
      const parts = chunkIdxs.map((c) => results[c].packed), infos = chunkIdxs.flatMap((c) => results[c].infos), ids = chunkIdxs.flatMap((c) => chunks[c]);
      const pdefs = ids.map((pi, k) => { const f = fitProxy(pr[pi]); return { id: pr[pi].id, center: f.center, bound: infos[k].bound, delay: 0.5 * (hashSeed(String(pr[pi].id ?? pi), 7) % 1000) / 1000, collide: infos[k].collide }; });
      const pool = createPool(env, { progressive: opts.progressive !== false, S, packed: parts, proxies: pdefs, driver: null, fuse: recipe.fuse?.(P) ?? null, movable: !!(opts.movable || recipe.meta.movable), styles: recipe.styles(P, S), sep: recipe.sep?.(P) ?? null, lod: { ...(opts.lod ?? {}), min: tier.lodMin, far: tier.far }, detail: tier.detail, ...(recipe.poolOpts?.(P) ?? {}) });
      pool.proxyIds = ids; ids.forEach((pi, k) => offsets.set(pi, { pool, k })); field.pools.push(pool); field.group.add(pool.group); for (const inf of infos) if (inf.glowPoints) field.glowPoints.push(...inf.glowPoints);
      if (growState) pool.grow(growState.on ? 1 : 0, growState.dur, growState.now, growState.o);                  // a late pool joins the growth already under way
      pool.update(field._camera ?? null, field.time);
      created += chunkIdxs.length; field.progress = created / chunks.length;
      if (!field.timing.firstPool) { field.timing.firstPool = performance.now() - T0; resolveReady(field); }
      if (created === chunks.length) { field.timing.done = performance.now() - T0; resolveDone(field); }
    };
    const consider = () => {
      if (!alive()) return;
      if (poolsOf.length === 0) {                                                  // nothing on screen yet
        if (!results[0]) return;
        const all = results.every(Boolean), est = results[0].packed.N / Math.max(1, chunks[0].length) * n;
        if (all || est >= STREAM_MIN) { if (all) { poolsOf.push(chunks.map((_, c) => c)); makePool(chunks.map((_, c) => c)); } else { poolsOf.push([0]); makePool([0]); } }
        else return;                                                           // a small field: wait for the others, one pool
      }
      if (poolsOf.length === 1 && poolsOf[0].length === 1 && chunks.length > 1 && results.slice(1).every(Boolean)) { const r = chunks.slice(1).map((_, c) => c + 1); poolsOf.push(r); makePool(r); }
    };
    chunks.forEach((ch, c) => {
      const chunkProxies = ch.map((pi) => pr[pi]), job = { params: P, seed, q, S, proxies: chunkProxies, indices: ch, budget }, key = keyOf(id, P, seed, tierName, q, chunkProxies);
      const done = (res, how) => { if (!alive()) return; results[c] = res; field.timing.chunks.push({ c, how, ms: Math.round(performance.now() - T0), n: res.packed.N }); if (c === 0) field.timing.firstChunk = performance.now() - T0; consider(); };
      const local = () => new Promise((resolve) => setTimeout(() => { try { resolve(buildChunk(recipe, job)); } catch (e) { console.warn('recipes: build failed', e); resolve(null); } }, 0));
      let settled = false; const settle = (res, how) => { if (settled || !res) return; settled = true; done(res, how); };
      if (opts.cache !== false) cacheGet(key).then((hit) => { if (hit) { stats.cacheHits++; field.timing.cacheHits++; settle({ packed: hit.packed, infos: hit.infos }, 'cache'); } else stats.cacheMisses++; });
      const w = useWorkers ? runOnWorker(id, job, nW) : null;
      const finish = (m, how) => { if (settled) return; if (opts.cache !== false) cachePut(key, { packed: m.packed, infos: m.infos }); settle(m, how); };
      if (w) w.then((m) => finish(m, 'worker'), () => local().then((m) => m && finish(m, 'main')));
      else local().then((m) => m && finish(m, 'main'));
    });
  }
  field.setParams = (patch) => { field.params = validate(id, { ...field.params, ...patch }); clear(); newPromises(); start(); };
  function clear() { token++; for (const p of field.pools) { field.group.remove(p.group); p.dispose(); } field.pools = []; field.glowPoints = []; offsets = new Map(); }
  field.setOffset = (i, o) => { const r = offsets.get(i); if (r) r.pool.setOffset(r.k, o); };
  field.update = (camera, now) => { field.time = now; field._camera = camera; for (const p of field.pools) p.update(camera, now); };
  field.step = (dt) => { for (const p of field.pools) p.step(dt); };
  field.grow = (on, dur = 1.8, now = field.time, o) => { field.growing = on ? 1 : 0; growState = { on: !!on, dur, now, o }; for (const p of field.pools) p.grow(on ? 1 : 0, dur, now, o); };
  field.dispose = () => { clear(); resolveDone?.(field); };
  start();
  return field;
}
