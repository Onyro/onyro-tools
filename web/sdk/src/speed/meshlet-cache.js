// meshlet-cache.js: THE SAVED CLUSTERS. It is done ONCE: in a worker (meshlet-worker.js, the page never waits), and the result is saved as a file next to the scenes, shared by every scene and every carpet that bakes the same tree. The next open fetches the file in the worker, unpacks it there and hands the arrays over without a copy; the page's own work is a few slices of a few milliseconds (copying a geometry to the worker, hydrating the storage nodes, adding the arrays to the pipeline's pool). const svc = createClusterService({ addons }) -> { ok, load(key, fp), build(geometry, { key, fp, save }), save(key, zipped), stats } clusterFingerprint(geometry) -> a short string of the geometry's counts and a sample of its positions (a file whose fingerprint differs from the live geometry is stale and is built again) poolAddSliced(pool, clusters) -> the pipeline's geometry pool add(), in slices (r187's add() is one task of 60 to 150 ms for a 4.6 M triangle tree) KEY: the producer names its geometry in geometry.userData.clusterKey (a string of everything the geometry was made from: the recipe, the knobs with the seed, the part, the bundle's version); the file name is a hash of it, the cluster format and the three.js revision. WHERE: web/build/scenes/.mlc/<hash>.mlc.gz (a dot folder: no scene list shows it; not in any scene; ?mlc=0 turns the cache off (the worker still builds), ?mlc=read never writes. Every miss is a build, never an error. THE FILE IS KEPT IN THE BROWSER, not on the PC. The worker that builds the clusters stores the packed file in this browser's IndexedDB (lens/local-store.js, keyed by the same content key) and the next open on this device takes it from there; an existing file on the PC is still read as a fallback and copied into the browser, but nothing is written to the PC any more unless ?mlc=server (the old behaviour, /mlc/put). A fresh browser builds on the fly in the worker.
import { loadQuiet } from '../lens/settled.js';   /* fix3-integrate: the one load contract (a cap is a failed load, never settled) */
import { loadSched } from './scheduler.js';
import { safeBytes, HEADROOM, capCount, noteCause } from './gpu-bounds.js';
import { CLUSTER_FORMAT } from './meshlet-cluster-core.js';
import { pieceOf, retireLater, turnWork, takeWork } from './gpu-admit.js';
import { packSoon } from './source-pack.js';   /* a released whole set's source geometry is packed (source-pack.js) */
/*
 * POOL MIGRATIONS IN PIECES, THE OLD POOL RETIRED LAST. A growth or a compaction copied the whole used pool in ONE
 * command (a 1.7 GB pool: one copy of seconds on a small card) and disposed the old buffers in the same tick, while a culled object's cached bind group could still name them. Now every card-side move goes
 * in submits of at most one admission piece (gpu-admit.js pieceOf: 50 ms of copy or rebase work on the tier), each declared to the submit batch; the old attribute is retired (gpu-admit.js retireLater:
 * two frames and the queue's work done) only after the new buffers are bound to the pool's nodes. Each slice of a set's upload waits its turn in the per-device byte ledger (turnWork), so two workers and
 * several slices never land in one frame past the streaming budget. window.__poolMigrate { moves, submits, copiedMB, rebaseJobs, retired, aborted }
 */
export const POOL_MIGRATE = (globalThis.__poolMigrate ??= { moves: 0, submits: 0, copiedMB: 0, rebaseJobs: 0, retired: 0, aborted: 0 });
/*
 * A WAIT IS NEVER A TURN HERE EITHER. turnWork no longer forces an expired wait through; each piece asks again after an expiry (while its pool is alive), and only a
 * 'now' uploads or copies: a refusal or a split (a piece over one submit) ends the move (the grow-ahead aborts, the sliced add leaves its range as waste), never a piece sent unadmitted
 */
export async function admitPiece(turn, work, alive = () => true) {
  for (;;) { const v = await turn(work); if (!alive()) return { verdict: 'cancelled' }; if (v?.expired) { POOL_MIGRATE.expiredTurns = (POOL_MIGRATE.expiredTurns ?? 0) + 1; continue; } return v ?? { verdict: 'none' }; }
}
/** copies src -> dst in submits of at most one admission piece of card copy work (a test passes a stand-in device) */
export function copyInPieces(dev, src, srcOff, dst, dstOff, bytes, label = 'meshlet pool move', piece = pieceOf('copyBytes')) {
  if (!(bytes > 0)) return 0; const step = Math.max(4, piece - (piece % 4)); let enc = null, inEnc = 0, subs = 0;
  const send = () => { if (!enc) return; takeWork({ who: label, copyBytes: inEnc, device: dev }); dev.queue.submit([enc.finish()]); subs++; enc = null; inEnc = 0; };
  for (let at = 0; at < bytes; at += step) { const n = Math.min(step, bytes - at); enc ??= dev.createCommandEncoder({ label }); enc.copyBufferToBuffer(src, srcOff + at, dst, dstOff + at, n); inEnc += n; if (inEnc >= step) send(); }
  send(); POOL_MIGRATE.moves++; POOL_MIGRATE.submits += subs; POOL_MIGRATE.copiedMB += bytes / 1048576; return subs;
}
/*
 * A POOL MOVE OVER FRAMES, BEFORE IT IS NEEDED. A growth inside reserve() has to copy the used pool in the same tick (the caller writes into the new buffer at once), so its
 * pieces went out back to back: four 50 ms submits in one frame on a small card. Now a lean pool that passes PREGROW.fill (70 %) of a buffer starts its next growth AHEAD: a bigger buffer is made, the
 * used part is copied one piece a frame (each piece waits its turn in the GPU admission: turnWork, a frame's streaming budget, PREGROW.pieceMs), every set() meanwhile is mirrored into it, and it is bound
 * when the last piece went out. A compaction, a sync growth or a new pool first (the pool's version or array changed) aborts it: the new buffer is retired, nothing is bound. The sync path stays the net.
 * ?poolpregrow=0 off. window.__poolPreGrow { started, done, aborted, pieces }
 */
export const PREGROW = (globalThis.__poolPreGrow ??= { on: !/[?&]poolpregrow=0(&|$)/.test(globalThis.location?.search ?? ''), fill: 0.7, pieceMs: 8, started: 0, done: 0, aborted: 0, pieces: 0 });
/** a buffer asked of the card inside an out-of-memory scope: { buf, no }, no: the scope's answer to wait for (null without scopes) */
function askBuffer(dev, label, size, usage, note) {
  const scoped = typeof dev.pushErrorScope === 'function', t0 = performance.now(); let buf = null, no = null;
  if (scoped) dev.pushErrorScope('out-of-memory'); try { buf = dev.createBuffer({ label, size, usage }); } catch (e) { no = e; } finally { if (scoped) { const s = dev.popErrorScope(); no ??= s; } }
  if (note) note.ms = Math.max(note.ms ?? 0, performance.now() - t0); return { buf, no };
}
/** the scope's answer, named in note.refused and note.oom when it says no */
async function noteNo(p, size, note) { let no; try { no = await p; } catch (e) { no = e; } if (no && note) { note.oom = true; note.refused = 'the card would not make a buffer of ' + Math.round(size / 1048576) + ' MB: ' + String(no?.message ?? no).slice(0, 100); } return no ?? null; }
/** the first buffer of a pool that holds nothing yet (its array is still three's page array): nothing to copy, bound only when the card made it */
async function firstLean(pool, key, { dev, T, n, bind, note = null, wanted = null }) {
  const arr = pool[key + 'Array'], v0 = pool.version, size = Math.ceil((n * T.BYTES_PER_ELEMENT) / 4) * 4, usage = typeof GPUBufferUsage !== 'undefined' ? GPUBufferUsage.STORAGE | GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST : 0;
  const { buf, no: ask } = askBuffer(dev, 'meshlet pool ' + key + ' (first)', size, usage, note), no = ask ? await noteNo(ask, size, note) : null;
  if (no || !buf || pool[key + 'Array'] !== arr || pool.version !== v0 || pool[key + 'End'] > 0 || (wanted && !wanted())) { if (buf) retireLater(() => buf.destroy?.(), { device: dev }); return false; }
  if (bind(buf, size / T.BYTES_PER_ELEMENT) === false) { retireLater(() => buf.destroy?.(), { device: dev }); return false; } return true;   /* false: no renderer to bind it to (a page that is going) */
}
/** grow a lean pool array (pool[key + 'Array'], { lean, buf, length, set }) to n elements over frames; bind(buf) once every piece went out; false when aborted. Pure of three: a test passes a stand-in device */
export async function preGrowLean(pool, key, { dev, T, items, n, bind, wanted = null, onPiece = null, note = null, piece = pieceOf('copyBytes', PREGROW.pieceMs), turn = turnWork, usage = (typeof GPUBufferUsage !== 'undefined' ? GPUBufferUsage.STORAGE | GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST : 0) }) {
  const arr = pool[key + 'Array']; if (!arr?.lean || arr.moving || !dev) return false;
  const B = T.BYTES_PER_ELEMENT, size = Math.ceil((n * B) / 4) * 4; if (size <= arr.length * B) return false;
  const v0 = pool.version, step = Math.max(4, piece - (piece % 4)), set0 = arr.set, M = (arr.moving = { n: size / B, finish: null }); PREGROW.started++;
  /* the card is asked (an out-of-memory scope) before a byte is copied: a buffer it could not make never becomes the pool; note.refused names it */
  let buf = null, no = null; { const r = askBuffer(dev, 'meshlet pool ' + key + ' (grown ahead)', size, usage, note); buf = r.buf; no = r.no ? await noteNo(r.no, size, note) : null; }
  if (no || !buf || pool[key + 'Array'] !== arr || pool.version !== v0) { arr.moving = null; PREGROW.aborted++; if (buf) retireLater(() => buf.destroy?.(), { device: dev }); return false; }
  const used = Math.min(arr.length, pool[key + 'End'] * items) * B, bytes = used - (used % 4); M.buf = buf; M.bytes = bytes; let at = 0, done = false;
  const commit = () => { done = true; arr.set = set0; arr.moving = null; if (bind(buf, size / B) === false) { PREGROW.aborted++; retireLater(() => buf.destroy?.(), { device: dev }); return false; } PREGROW.done++; POOL_MIGRATE.moves++; POOL_MIGRATE.copiedMB += bytes / 1048576; return true; };
  /* an add that cannot wait (r187's own route) and needs more than the pool holds ends the move at once, its rest copied in this tick, instead of a second growth beside it */
  M.finish = () => { if (done) return false; if (at < bytes) copyInPieces(dev, arr.buf, at, buf, at, bytes - at, 'meshlet pool grow (' + key + ', finished)'); if (!commit()) return false; PREGROW.finished = (PREGROW.finished ?? 0) + 1; return true; };
  arr.set = function (src, off = 0) { set0.call(this, src, off); const at = off * B, len = src.length * B; if (len && at + len <= size) dev.queue.writeBuffer(buf, at, src.buffer, src.byteOffset, len); };   /* every new range goes to both */
  const alive = () => pool[key + 'Array'] === arr && pool.version === v0 && (!wanted || wanted());
  let ok = false, refused = false;
  try {
    for (; at < bytes; at += step) { const k = Math.min(step, bytes - at), v = await admitPiece(turn, { who: 'meshlet pool grow ahead (' + key + ')', copyBytes: k }, alive); if (done) return true; if (!alive() || v.verdict !== 'now') { refused = v.verdict !== 'now'; if (note && refused && v.verdict !== 'cancelled') note.refused = 'the admission said ' + v.verdict + (v.why ? ': ' + v.why : ''); break; }
      const enc = dev.createCommandEncoder({ label: 'meshlet pool grow ahead (' + key + ')' }); enc.copyBufferToBuffer(arr.buf, at, buf, at, k); dev.queue.submit([enc.finish()]); PREGROW.pieces++; POOL_MIGRATE.submits++; onPiece?.(); }
    ok = alive() && !refused;
  } finally { if (!done) { arr.set = set0; arr.moving = null; } }
  if (!ok) { PREGROW.aborted++; retireLater(() => buf.destroy?.(), { device: dev }); return false; }
  return commit();
}
/*
 * ONE SHARED GROWTH. poolAddSliced (the worker route:
 * hybrid and feed) no longer grows the pool inside reserve(): a set that does not fit asks for room, everyone who asks while a growth runs waits for that one, and it is sized for all of them plus what the
 * caller still expects (rest: the queue, by the measured size of the sets already made). Vertices, then indices, each by preGrowLean: a piece a frame, writes mirrored, bound at the end, so the sets already in
 * the pool are drawn from the old buffer until the new one is whole. A job that never arrives is only a number in the size, nobody waits for it. When the last asker is gone the growth stops.
 * REFUSED: over the device limit, the card out of memory, or no admitted piece for GROWCFG.stallMs. The old pool stays in use, the cause is named (noteCause), the set gets a PoolRefusal (e.poolRefused:
 * 'limit' for good, 'card' for now) and no growth is tried again on this pool for againMs. ?poolpregrow=0 grows inside reserve() as before. window.__poolGrowOnce { growths, shared, cancelled, changed, refused, why, last }
 */
export const GROWCFG = { aheadMB: 768, spareMB: 128, tightMB: 32, freeMB: 64, stallMs: 15000, againMs: 30000, tries: 8 };
export const GROW = (globalThis.__poolGrowOnce ??= { growths: 0, shared: 0, cancelled: 0, changed: 0, refused: 0, why: null, last: null });
const MOVING = new WeakMap(), REFUSED = new WeakMap(), VB = 16, IB = 4, MB1 = 1048576;
export class PoolRefusal extends Error { constructor(kind, why) { super('meshlet pool: ' + why); this.poolRefused = kind; } }
/** the size a growth makes, in elements of the ends (vec4s, indices): the need, plus the larger of what is still expected (at most aheadMB) and a spare; never past lim a buffer; tight: hardly more than the need */
export function planGrowth({ needV, needI, restV = 0, restI = 0, lim = Infinity, tight = false, least = null }) {
  const C = GROWCFG, rest = restV * VB + restI * IB, k = rest > C.aheadMB * MB1 ? (C.aheadMB * MB1) / rest : 1, cap = (tight ? C.tightMB : Infinity) * MB1;
  const one = (need, more, B) => { const spare = Math.min(need * 0.5, (C.spareMB * MB1) / B), n = Math.ceil(need + Math.min(Math.max(more * k, spare), cap / B)); return Math.max(Math.ceil(need), Math.min(n, Math.floor(lim / B))); };
  const P = { v: one(needV, restV, VB), i: one(needI, restI, IB) }; if (least && !tight) { P.v = Math.max(P.v, Math.min(least.v, Math.floor(lim / VB))); P.i = Math.max(P.i, Math.min(least.i, Math.floor(lim / IB))); } return P;   /* least: what this scene held the last time (pool-hint.js) */
}
const poolDevice = () => globalThis.__meshletRenderer?.backend?.device ?? null;
const poolRefuse = (pool, kind, why) => { GROW.refused++; GROW.why = why; noteCause('meshlet pool', why); if (kind === 'card') REFUSED.set(pool, { until: performance.now() + GROWCFG.againMs, why }); return new PoolRefusal(kind, why); };
/** what the pool may hold at most for a set of v and i to fit under the device limit; null when the set alone is over it */
const freeFor = (lim, v, i) => { const f = { v: Math.floor(lim / VB) - v, i: Math.floor(lim / IB) - i }; return f.v >= 0 && f.i >= 0 ? f : null; };
/** a growth nobody lets a piece through for GROWCFG.stallMs ends (a hidden page does not count) */
const stallWatch = () => { let at = performance.now(), out = false; return { piece: () => { at = performance.now(); }, stalled: () => { if (globalThis.document?.hidden) at = performance.now(); return (out ||= performance.now() - at > GROWCFG.stallMs); } }; };
/** one step towards room for job { v, i, alive, rest }: waits for the growth that runs, or runs one. The caller looks again after it (and takes its range in the same tick it sees it fits). Throws a PoolRefusal */
async function poolRoom(pool, job) {
  const now = () => performance.now(), M0 = MOVING.get(pool); if (M0) { M0.jobs.add(job); GROW.shared++; await M0.done; return; }
  const R = REFUSED.get(pool); if (R && now() < R.until) throw new PoolRefusal('card', R.why + ' (asked again within ' + GROWCFG.againMs / 1000 + ' s)');
  const dev = poolDevice(), lim = poolLimitBytes(dev), over = (v, i) => v * VB > lim || i * IB > lim;
  if (over(pool.vertexEnd + job.v, pool.indexEnd + job.i)) {
    let v = job.v, i = job.i; for (const [c, e] of pool.geometries) { if (e.dead) continue; v += e.v ?? c.vertexArray.length / 4; i += e.i ?? c.indexArray.length; }
    if (over(v + (pool.__inV ?? 0), i + (pool.__inI ?? 0))) throw Object.assign(poolRefuse(pool, 'limit', `a set of ${Math.round((job.v * VB + job.i * IB) / MB1)} MB does not fit beside the ${Math.round((v * VB + i * IB) / MB1) - Math.round((job.v * VB + job.i * IB) / MB1)} MB in use (limit ${Math.round(lim / MB1)} MB a buffer)`), { free: freeFor(lim, job.v, job.i) });
    const later = () => new Promise((r) => setTimeout(r, 100, 'wait')); if (pool.__inV > 0) return later();   /* it fits once the waste goes: the uploads under way end first (a compaction would drop them) */
    const v1 = pool.version; pool.compact(); return pool.version === v1 ? later() : undefined;   /* unmoved: its kernel still compiles */
  }
  const rec = { jobs: new Set([job]), done: null }, W = stallWatch(); MOVING.set(pool, rec);
  const wanted = () => { if (W.stalled()) return false; for (const j of rec.jobs) if (j.alive()) return true; return false; };
  rec.done = (async () => {
    await null;   /* everyone who asks in this tick is in the size */
    const t0 = now(), v0 = pool.version, mb = () => Math.round((pool.vertexArray.byteLength + pool.indexArray.byteLength) / MB1), before = mb(); let nv = 0, ni = 0; for (const j of rec.jobs) { nv += j.v; ni += j.i; }
    const rest = job.rest?.(job.v, job.i) ?? { v: 0, i: 0 }, needV = pool.vertexEnd + job.v, needI = pool.indexEnd + job.i, restV = Math.max(rest.v, nv - job.v), restI = Math.max(rest.i, ni - job.i);
    let P = planGrowth({ needV, needI, restV, restI, lim, least: rest.least }); try { if (globalThis.__memGuard?.room?.((P.v * VB + P.i * IB) / MB1, 'the meshlet pool') === false) P = planGrowth({ needV, needI, restV, restI, lim, tight: true }); } catch { /* the guard's own business */ }
    const note = { ms: 0, refused: null, oom: false }, bind = pool.constructor.prototype.__growBind, small = planGrowth({ needV, needI, lim, tight: true }); let ok = true;
    if ((!pool.vertexArray.lean || !pool.indexArray.lean) && (pool.vertexEnd > 0 || pool.indexEnd > 0)) pool.reserve(pool.vertexEnd, pool.indexEnd);   /* sets still in page arrays: onto the card first, as they are */
    for (const [key, T, items, n, less, need] of [['vertex', Float32Array, 4, P.v * 4, small.v * 4, Math.max(needV + restV, rest.least?.v ?? 0) * 4], ['index', Uint32Array, 1, P.i, small.i, Math.max(needI + restI, rest.least?.i ?? 0)]]) {
      const a = pool[key + 'Array']; if (a.lean && (need <= a.length || n <= a.length)) continue;
      const make = (m) => (a.lean ? preGrowLean : firstLean)(pool, key, { dev, T, items, n: m, bind: (buf, k) => bind(pool, key, T, buf, k), wanted, note, onPiece: W.piece });
      ok = await make(n); if (!ok && note.oom && less < n) { note.refused = null; note.oom = false; ok = await make(less); }   /* the card had no room for what is expected: once more for hardly more than the need */
      if (!ok) break;
    }
    const after = mb(); GROW.last = { at: Math.round(t0), ms: Math.round(now() - t0), jobs: rec.jobs.size, mbBefore: before, mbAfter: after, ok };
    if (after !== before) { GROW.growths++; if (POOL_GROW.length < 60) POOL_GROW.push({ at: Math.round(t0), mbBefore: before, mbAfter: after, ms: Math.round(note.ms), byCopy: 'over frames', tookMs: Math.round(now() - t0), jobs: rec.jobs.size }); }
    if (ok) return; if (pool.version !== v0) { GROW.changed++; return; }
    if (note.refused || W.stalled()) poolRefuse(pool, 'card', note.refused ?? 'no piece of the growth was let through for ' + GROWCFG.stallMs / 1000 + ' s'); else if (!wanted()) GROW.cancelled++; else GROW.changed++;
  })().catch((e) => { poolRefuse(pool, 'card', 'the growth failed: ' + String(e?.message ?? e).slice(0, 100)); }).finally(() => { if (MOVING.get(pool) === rec) MOVING.delete(pool); });
  await rec.done;
}
/** an attribute the pool no longer binds: disposed after the frames that may still hold it */
const retireAttr = (a) => { if (!a) return; retireLater(() => { try { a.dispose(); } finally { POOL_MIGRATE.retired++; } }); };
export const CACHE = { dir: '.mlc', sliceElements: 1 << 21, maxJobs: 2, three: '187' };
const hash = (str) => { let a = 0x811c9dc5, b = 0x01000193 ^ 0x9e3779b9; for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b ^ c, 0x85ebca6b) ^ (b >>> 15); } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
export const fileOf = (key) => `${hash(`mlc${CLUSTER_FORMAT}|r${CACHE.three}|${key}`)}.mlc.gz`;
export function clusterFingerprint(g) {
  const p = g.attributes.position, n = p.count, step = Math.max(1, Math.floor(n / 701)), f = new Float32Array(1), u = new Uint32Array(f.buffer); let h = 2166136261;
  for (let i = 0; i < n; i += step) for (let c = 0; c < 3; c++) { f[0] = c === 0 ? p.getX(i) : c === 1 ? p.getY(i) : p.getZ(i); h = Math.imul(h ^ u[0], 16777619); }
  return `${n}.${g.index ? g.index.count : 0}.${Object.keys(g.attributes).join(',')}.${(h >>> 0).toString(36)}`;
}
/** a plain Float32Array of an attribute (a copy only when the attribute is not one already) */
function floats(a, name) {
  if (a.array instanceof Float32Array && !a.isInterleavedBufferAttribute && !a.normalized) return a.array;
  const out = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) out[i * a.itemSize + c] = a.getComponent(i, c); return out;
}
/*
 * workers > 1 runs several cluster builds at once (each job's begin, parts and build go to one worker, the least busy); with auto, a geometry nobody named (no clusterKey) is still
 * kept in this browser: the worker hashes its arrays once they arrive and looks for 'mlc/auto-<hash>' before building (auto), so a second open of the same forest is a load, not a build. ?mlc=0 off, ?mlc=read never writes.
 */
export function createClusterService({ addons = 'three/addons/', query = typeof location !== 'undefined' ? location.search : '', workers = 1, auto: autoKeep = false } = {}) {
  const Q = new URLSearchParams(query), mode = Q.get('mlc'), SV = { ok: false, reason: '', jobs: 0, workers: 0, fetches: 0, hits: 0, misses: 0, builds: 0, saved: 0, saveFails: 0, bytesSaved: 0, lastBuild: null, lastLoad: null, copyMsMax: 0, hydrateMsMax: 0, log: [] };
  let ids = 0, urls = null; const pending = new Map(), W = [];
  try {
    if (typeof Worker === 'undefined') throw new Error('no workers');
    urls = { clusterizer: import.meta.resolve(addons + 'libs/meshopt_clusterizer.module.js'), simplifier: import.meta.resolve(addons + 'libs/meshopt_simplifier.module.js') };
    const n = Math.max(1, Math.min(4, Math.round(+(Q.get('mlworkers') ?? workers)) || 1));
    for (let i = 0; i < n; i++) {
      const w = new Worker(new URL('./meshlet-worker.js', import.meta.url), { type: 'module', name: 'meshlet-clusters' + (i ? '-' + i : '') }), wk = { w, busy: 0 }; W.push(wk);
      w.onmessage = (e) => { const p = pending.get(e.data.id); if (p) { pending.delete(e.data.id); e.data.error ? p.rej(new Error(e.data.error)) : p.res(e.data); } };
      w.onerror = (e) => { SV.ok = false; SV.reason = 'worker: ' + String(e.message ?? 'error').slice(0, 100); for (const p of pending.values()) p.rej(new Error(SV.reason)); pending.clear(); };
    }
    SV.workers = W.length;
    SV.ok = true;
  } catch (e) { SV.reason = String(e?.message ?? e).slice(0, 100); }
  const pick = () => W.reduce((a, b) => (b.busy < a.busy ? b : a), W[0]);
  const ask = async (msg, transfer = []) => { const wk = pick(); wk.busy++; try { return await new Promise((res, rej) => { const id = ++ids; pending.set(id, { res, rej }); wk.w.postMessage({ ...msg, id }, transfer); }); } finally { wk.busy--; } };
  const note = (s) => { SV.log.push(s); if (SV.log.length > 12) SV.log.shift(); };
  const saveBase = () => (Q.get('save') || '/_saves').replace(/\/$/, '');
  const base = typeof location !== 'undefined' ? location.href : 'http://localhost/', localOf = (key) => 'mlc/' + fileOf(key), urlOf = (key) => new URL('/library/meshlet-cache/' + fileOf(key), base).href, legacyOf = (key) => new URL('build/scenes/' + CACHE.dir + '/' + fileOf(key), base).href;
  SV.fileOf = fileOf;
  /** a saved file for the key: { raw, ms, bytes } or null (absent, stale, unreadable, cache off) */
  SV.load = async (key, fp) => {
    if (!SV.ok || !key || mode === '0') return null; SV.fetches++;
    try { const r = await ask({ op: 'load', url: urlOf(key), legacy: legacyOf(key), local: localOf(key), fp }); if (r.miss) { SV.misses++; SV.lastLoad = { miss: r.miss, key: fileOf(key) }; return null; } SV.hits++; if (r.local) SV.localHits = (SV.localHits ?? 0) + 1; SV.lastLoad = { ...r.ms, bytes: r.bytes, key: fileOf(key), local: !!r.local }; return r; }
    catch (e) { SV.misses++; note('load: ' + e.message); return null; }
  };
  /** the geometry's attributes copied to the worker a slice at a task (never more than sliceElements numbers, about 8 MB, in one go), then built there: { raw, zipped, ms } */
  SV.build = async (g, { key = null, fp = '', foliage = null, levelsFrom = 0 } = {}) => {
    if (!SV.ok) throw new Error('no cluster worker: ' + SV.reason);
    const pos = g.attributes.position, names = Object.keys(g.attributes).filter((n) => n !== 'position' && n !== 'normal' && n !== 'uv' && g.attributes[n].isInstancedBufferAttribute !== true && g.attributes[n].itemSize <= 4);
    const parts = [['position', floats(pos)], ['normal', floats(g.attributes.normal)]]; if (g.attributes.uv) parts.push(['uv', floats(g.attributes.uv)]); for (const n of names) parts.push(['x:' + n, floats(g.attributes[n])]);
    let idx = null; if (g.index) { idx = g.index.array instanceof Uint32Array ? g.index.array : null; }
    const save = !!key && mode !== '0' && mode !== 'read', auto = autoKeep && !key && mode !== '0', id = ++ids, t0 = performance.now(), wk = pick(), post = (msg, transfer = []) => wk.w.postMessage(msg, transfer); wk.busy++;
    const plan = { count: pos.count, key: key ?? '', fp, foliage, levelsFrom, save, auto, autoSave: auto && mode !== 'read', extras: names.map((n) => ({ name: n, itemSize: g.attributes[n].itemSize })), arrays: [...parts.map(([n, a]) => ({ name: n, type: 'f4', length: a.length })), ...(g.index ? [{ name: 'index', type: 'u4', length: g.index.count }] : [])] };
    post({ op: 'begin', id, plan }); let copyMax = 0; const S = CACHE.sliceElements;
    /* a 16-bit index is a BufferAttribute (converted), which has count, not length: the loop never ran, the worker built from an all-zero index and never finished (the grove's 60 k triangle barks, 51 k vertices) */
    const send = async (name, src, converted) => { const total = converted ? src.count : src.length; for (let at = 0; at < total; at += S) { const a = performance.now(); const len = Math.min(S, total - at); let data; if (converted) { data = new Uint32Array(len); for (let i = 0; i < len; i++) data[i] = src.getX(at + i); } else data = src.slice(at, at + len); post({ op: 'part', id, name, at, data }, [data.buffer]); copyMax = Math.max(copyMax, performance.now() - a); await loadSched.breathe('clusters', false); } };
    try {
      for (const [name, arr] of parts) await send(name, arr, false);
      if (g.index) await send('index', idx ?? g.index, !idx);
    } catch (e) { post({ op: 'cancel', id }); wk.busy--; throw e; }
    SV.copyMsMax = Math.max(SV.copyMsMax, copyMax);
    SV.jobs++; try { const r = await new Promise((res, rej) => { pending.set(id, { res, rej }); post({ op: 'build', id, urls, local: save ? localOf(key) : null, toServer: mode === 'server' }); }); if (r.cached) SV.autoHits = (SV.autoHits ?? 0) + 1; else SV.builds++; SV.lastBuild = { ...r.ms, wallMs: Math.round(performance.now() - t0), copyMsMax: Math.round(copyMax), bytes: r.bytes, tris: Math.round((idx ? idx.length : g.index?.count ?? pos.count) / 3), cached: !!r.cached }; return r; } finally { SV.jobs--; wk.busy--; }
  };
  SV.save = async (key, zipped) => {
    if (!zipped || !key || mode !== 'server') return false;   /* the worker kept the file in this browser; the PC gets one only for ?mlc=server */
    try { const r = await fetch(`${saveBase()}/mlc/put?name=${fileOf(key)}`, { method: 'POST', body: zipped }); if (r.ok) { SV.saved++; SV.bytesSaved += zipped.length; return true; } SV.saveFails++; note('save: ' + r.status); return false; }
    catch (e) { SV.saveFails++; note('save: ' + String(e.message).slice(0, 60)); return false; }
  };
  return SV;
}

/** r187's MeshletGeometryPool.add() in slices: the space is taken at once (so a later add() cannot overlap it), the vertices are copied and the indices rebased a slice at a time, the entry is registered
 *  last (add() then finds it and returns its base). Resolves to the triangle base, or -1 when the pool was replaced meanwhile (the pipeline adds it itself then). */
export const poolStats = { adds: 0, reserveMs: 0, sliceMsMax: 0, slices: 0 };
/*
 * r187's MeshletGeometryPool.reserve() grows its arrays 1.5x and makes NEW storage
 * attributes, which three uploads whole on their next use (createBuffer mapped at creation: every cluster so far, hundreds of MB, in one go). THE POOL GROWS ON THE CARD: the same new arrays and
 * attributes, but each new GPU buffer is made empty and the old buffer's bytes are copied into it on the GPU (copyBufferToBuffer, before the old one is destroyed), so nothing crosses from the page.
 * gpuPoolGrowth(pool, renderer) puts it on one pool (idempotent); window.__poolGrow lists each growth (MB before and after, ms, by copy or upload). ?poolcopy=1 turns it on. no gain in stalls, overview GPU +0.8 ms, ground -0.6 ms: OFF by default
 */
export const POOL_GROW = (globalThis.__poolGrow ??= []);
/*
 * THE POOL NEVER GROWS PAST THE DEVICE.
 * poolLimitBytes() is 85 % of min(maxBufferSize, maxStorageBufferBindingSize) of the card the page really has (a margin for the culling's own buffers); planEviction() says which geometries (the oldest added first) must leave the pool
 * for a new one to fit under it, or null when that geometry alone cannot; pool.add() makes the room (evicts, then compacts) before it reserves, and the lean growth is clamped to the limit. An evicted geometry is told to the page
 * (globalThis.__poolEvict: functions of the clusters; the hybrid marks the geometry normal-path for good). window.__poolLimit counts limitMB, evicted, evictedMB, refused, clamped. ?poollimit=0 gives the old unlimited pool.
 */
export const POOL_LIMIT = (globalThis.__poolLimit ??= { limitMB: 0, evicted: 0, evictedMB: 0, refused: 0, clamped: 0 });
export const poolLimitBytes = (device = globalThis.__meshletRenderer?.backend?.device) => { if (/[?&]poollimit=0(&|$)/.test(globalThis.location?.search ?? '')) return Infinity; return safeBytes(device, HEADROOM.buffer.share, true); };   /* the headroom is the safety net's one number (gpu-bounds.js HEADROOM.buffer, 0.85, kept with ?gpusafe=0 too: the pool clamp came first) */
const vOf = (c) => c.vertexArray.length / 4, iOf = (c) => c.indexArray.length;
/** which geometries (a Map of clusters -> { size }, oldest first) must go so that the live vertices (16 bytes each) and indices (4 bytes) plus the new geometry's fit under limit bytes a buffer: [] when it fits, null when the new one alone does not */
export function planEviction(geometries, vNew, iNew, limit) {
  if (!Number.isFinite(limit)) return []; if (vNew * 16 > limit || iNew * 4 > limit) return null;
  let v = vNew, i = iNew; const live = [...geometries.keys()]; for (const c of live) { v += vOf(c); i += iOf(c); }
  const out = []; for (const c of live) { if (v * 16 <= limit && i * 4 <= limit) break; out.push(c); v -= vOf(c); i -= iOf(c); }
  return out;
}
export const EVICT_CALLBACKS = (globalThis.__poolEvict ??= []);
/*
 * THE CLUSTERS LIVE ON THE CARD ONLY. The lean pool writes each set straight to its GPU buffers (queue.writeBuffer copies at the call), so a set's own arrays were kept for three reasons only:
 * 1. compact() re-added every set from its arrays: it now moves the live ranges on the card (copyBufferToBuffer for the vertices, a small rebase kernel for the indices, which hold absolute vertex addresses);
 * 2. a set removed (parked by pool-shrink, evicted for room) and drawn again was added again from its arrays: its range stays in the buffers as waste until the next compaction (a ghost), and an add in
 * that time takes the range back with no upload; after a compaction the set is forgotten: the pipeline drops it (_clusters), the producer is told (FORGET_CALLBACKS) and the geometry is clustered
 * again from its source on its next draw (the browser's saved file when it has a key, else the worker), as a new set;
 * 3. a stale set that still reaches add() in the same frame gets a zeroed range (degenerate triangles, nothing drawn) that the next compaction reclaims.
 * Only sets whose owner is known are released (noteClusters: the hybrid's pipeline sets pipe.__releaseClusters; a page with its own pipeline keeps the old behaviour). The arrays become stubs that keep
 * their lengths (every size count in the pool, pool-shrink and planEviction reads length only). window.__poolRelease { released, releasedMB, resurrected, forgotten, dead, gpuCompacts, compactMs }.
 * ?poolkeep=1 keeps every set's arrays (the old way, with the old compaction).
 */
export const POOL_RELEASE = (globalThis.__poolRelease ??= { on: !/[?&]poolkeep=1(&|$)/.test(globalThis.location?.search ?? ''), released: 0, releasedMB: 0, resurrected: 0, forgotten: 0, dead: 0, gpuCompacts: 0, compactMs: 0, cpuReadds: 0 });
export const FORGET_CALLBACKS = (globalThis.__poolForget ??= []);
const OWNERS = new WeakMap();
/** the pipeline and geometry a cluster set belongs to (group: the material group's key, or null): only a set noted here may give up its arrays */
export function noteClusters(clusters, geometry, pipe, group = null) { if (clusters && geometry && pipe?.__releaseClusters === true && !OWNERS.has(clusters)) OWNERS.set(clusters, { geo: new WeakRef(geometry), pipe: new WeakRef(pipe), group }); }
/*
 * ONLY THE HYBRID'S OWN SETS WERE NOTED. A set r187 makes itself (its draw path's _getClusters for a geometry
 * nobody prepared, and every material group's set: the hybrid prepares group null only) never reached noteClusters, so its arrays stayed in the page after the upload. The pipeline's own _getClusters now
 * notes every set it returns (group sets under three's own map key, start:count), so the pool releases them all the same way. ?poolkeep=1 still keeps every set
 */
export function noteEveryCluster(pipe) {
  if (!pipe || pipe.__noteEvery || typeof pipe._getClusters !== 'function') return false;
  const get0 = pipe._getClusters; pipe.__noteEvery = true;
  pipe._getClusters = function (geometry, group = null, prepare = false) {
    const c = get0.call(this, geometry, group, prepare);
    if (c && !OWNERS.has(c)) { noteClusters(c, geometry, this, group == null ? null : `${group.start}:${group.count}`); if (group != null || !prepare) POOL_RELEASE.notedLate = (POOL_RELEASE.notedLate ?? 0) + 1; }   /* notedLate: the sets only this wrapper saw (a group's, or the draw path's), not the hybrid's own prepared ones */
    return c;
  };
  return true;
}
const gone = () => { throw new Error('meshlet clusters: the arrays were released after the upload (the pool draws from its own buffers)'); };
const stub = (a) => ({ length: a.length, byteLength: 0, BYTES_PER_ELEMENT: a.BYTES_PER_ELEMENT, released: true });
/** a set the lean pool holds gives its page arrays back (and the per-set storage nodes that kept them: r187 draws every set from the pool's own nodes) */
export function releaseClusters(pool, clusters) {
  if (!POOL_RELEASE.on || !clusters || clusters.__released || !OWNERS.has(clusters) || !pool?.vertexArray?.lean || !pool?.indexArray?.lean) return false;
  const v = clusters.vertexArray, i = clusters.indexArray; if (!v || !i || v.released) return false;
  POOL_RELEASE.releasedMB += (v.byteLength + i.byteLength) / 1048576; POOL_RELEASE.released++;
  clusters.vertexArray = stub(v); clusters.indexArray = stub(i); clusters.indexBuffer = null; clusters.position = clusters.normal = clusters.uv = clusters.attribute = gone; clusters.__released = true;
  /*
 * every closure hydrateClusters made shares ONE V8 context, and its element() reaches the
 * vertex storage attribute, so hasAttribute, chunkBounds and chunkCone (left in place) kept every released vertex array alive (the index array, in no closure, went). They are swapped too: hasAttribute
 * reads the layout map, the chunk nodes are the pool's own (r187 culls from its chunk pool).
 */
  const lay = clusters.attributeLayout; clusters.hasAttribute = (n) => !!lay?.has?.(n); clusters.chunkBounds = clusters.chunkCone = gone;
  /*
 * the GPU draws this geometry from the pool now, so its source arrays are packed a little
 * later (16 bits a varying component, constants and 16-bit indices exact); reading attribute.array unpacks it at once for any reader (picking, a recolour, a forget's normal path, a re-cluster)
 */
  { const o = OWNERS.get(clusters), g = o?.geo?.deref?.(); if (g && o.pipe?.deref?.()?.__packCheck === true && (o.group == null || (g.groups?.length ?? 0) <= 1)) packSoon(g); }   /* only under a pipeline whose geometry check reads array IDs (source-pack.js installGeometryCheck) */   /* one material group: its set is the whole geometry too */
  return true;
}
/** a released set the pool no longer holds: the pipeline forgets it, the producer hears (the geometry is clustered again on its next draw) */
function forgetClusters(clusters) {
  const o = OWNERS.get(clusters); if (!o) return; OWNERS.delete(clusters);
  const g = o.geo.deref(), p = o.pipe.deref(); if (!g || !p) return;
  try { if (o.group == null) { if (p._clusters?.get?.(g) === clusters) p._clusters.delete(g); } else { const m = p._groupClusters?.get?.(g); if (m?.get?.(o.group) === clusters) m.delete(o.group); } } catch { /* three changed its maps */ }
  POOL_RELEASE.forgotten++; for (const cb of FORGET_CALLBACKS) { try { cb(clusters, g); } catch { /* the page's own business */ } }
}
const REBASE_WGSL = `struct Job { src: u32, dst: u32, count: u32, delta: u32 }
@group(0) @binding(0) var<storage, read> srcI: array<u32>;
@group(0) @binding(1) var<storage, read_write> dstI: array<u32>;
@group(0) @binding(2) var<uniform> job: Job;
@compute @workgroup_size(256)
fn main(@builtin(global_invocation_id) id: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
  let ns = arrayLength(&srcI); let nd = arrayLength(&dstI);
  let n = min(job.count, min(ns - min(job.src, ns), nd - min(job.dst, nd)));
  let step = nw.x * 256u;
  for (var i = id.x; i < n; i = i + step) { dstI[job.dst + i] = srcI[job.src + i] + job.delta; }
}`;
/*
 * the rebase kernel is made with createComputePipelineAsync, started when the pool growth is
 * installed (gpuPoolGrowth) or at the first compaction; a compaction that finds it not ready yet is DEFERRED (nothing moved, POOL_RELEASE.compactDeferred), never made in the frame
 */
let REBASE = null;
/*
 * A FAILED REBASE KERNEL IS NAMED AND TRIED AGAIN. R.failed was kept for good and every later compaction deferred in silence. Now a failure is named once
 * (noteCause, POOL_RELEASE.rebaseWhy) and the build is started again REBASE_RETRY.ms later, up to REBASE_RETRY.tries builds; after the last the compactions stay deferred (nothing moved, never a
 * synchronous pipeline) and POOL_RELEASE.rebaseGaveUp says so
 */
export const REBASE_RETRY = { ms: 30000, tries: 3 };
function rebaserStart(dev) {
  if (REBASE?.dev === dev && REBASE.failed) { const now = globalThis.performance?.now?.() ?? Date.now(); if (REBASE.tries < REBASE_RETRY.tries && now - REBASE.failedAt >= REBASE_RETRY.ms) { const tries = REBASE.tries; REBASE = null; const R2 = rebaserStart(dev); if (R2) R2.tries = tries + 1; return R2; } if (REBASE.tries >= REBASE_RETRY.tries) POOL_RELEASE.rebaseGaveUp = true; return REBASE; }
  if (REBASE?.dev === dev) return REBASE; if (typeof dev?.createComputePipelineAsync !== 'function') return null;
  const C = globalThis.GPUShaderStage?.COMPUTE ?? 4, layout = dev.createBindGroupLayout({ label: 'meshlet pool rebase', entries: [{ binding: 0, visibility: C, buffer: { type: 'read-only-storage' } }, { binding: 1, visibility: C, buffer: { type: 'storage' } }, { binding: 2, visibility: C, buffer: { type: 'uniform', hasDynamicOffset: true } }] });
  const R = (REBASE = { dev, layout, pipeline: null, failed: null, failedAt: 0, tries: 1 });
  dev.createComputePipelineAsync({ label: 'meshlet pool rebase', layout: dev.createPipelineLayout({ bindGroupLayouts: [layout] }), compute: { module: dev.createShaderModule({ label: 'meshlet pool rebase', code: REBASE_WGSL }), entryPoint: 'main' } }).then((p) => { R.pipeline = p; POOL_RELEASE.rebaseWhy = null; }, (e) => { R.failed = String(e?.message ?? e).slice(0, 120); R.failedAt = globalThis.performance?.now?.() ?? Date.now(); POOL_RELEASE.rebaseWhy = R.failed; noteCause('meshlet pool rebase', 'the rebase kernel failed to build (try ' + R.tries + ' of ' + REBASE_RETRY.tries + '): ' + R.failed + '; compactions wait, nothing is moved'); });
  return R;
}
/** fix4-budgets: the rebase build as it stands (a test starts it on a stand-in device) */
export const startRebase = (dev) => rebaserStart(dev);
/** the rebase kernel when it is ready, else null (its async build started) */
function rebaser(dev) { const R = rebaserStart(dev); return R?.pipeline ? R : null;
}
/** runs of ranges that stay together (old start + length = next old start, same move): one copy or one dispatch each */
function runsOf(moves) {
  const out = []; for (const m of moves) { const r = out[out.length - 1]; if (r && r.src + r.n === m.src && r.dst + r.n === m.dst && r.delta === m.delta) r.n += m.n; else out.push({ ...m }); }
  return out;
}
/** a run longer than one piece becomes several jobs (same move), so no dispatch or copy carries more than one piece */
export function splitRuns(runs, piece) { const out = []; for (const r of runs) { for (let at = 0; at < r.n; at += piece) out.push({ src: r.src + at, dst: r.dst + at, n: Math.min(piece, r.n - at), delta: r.delta }); } return out; }
/* the index ranges copied on the card into a new buffer, each with its vertex move added (u32 wraps: a move down is a negative delta); in submits of at most one admission piece each */
function rebaseOnCard(dev, src, dst, moves) {
  const runs = runsOf(moves).filter((r) => r.n > 0); if (!runs.length) return 0;
  for (const r of runs.filter((x) => x.delta === 0)) copyInPieces(dev, src, r.src * 4, dst, r.dst * 4, r.n * 4, 'meshlet pool compact (indices)');
  const moved = splitRuns(runs.filter((r) => r.delta !== 0), Math.max(256, pieceOf('invocations')));
  if (moved.length) {
    const RB = rebaser(dev); if (!RB) throw new Error('meshlet pool rebase kernel not ready');   /* compact() checks first; never reached */
    const U = new Uint32Array(moved.length * 64); moved.forEach((r, k) => { U[k * 64] = r.src; U[k * 64 + 1] = r.dst; U[k * 64 + 2] = r.n; U[k * 64 + 3] = r.delta >>> 0; });
    const ub = dev.createBuffer({ label: 'meshlet pool rebase jobs', size: U.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }); dev.queue.writeBuffer(ub, 0, U.buffer, 0, U.byteLength);
    const bg = dev.createBindGroup({ layout: RB.layout, entries: [{ binding: 0, resource: { buffer: src } }, { binding: 1, resource: { buffer: dst } }, { binding: 2, resource: { buffer: ub, size: 16 } }] });
    moved.forEach((r, k) => { const enc = dev.createCommandEncoder({ label: 'meshlet pool compact (indices)' }), pass = enc.beginComputePass({ label: 'meshlet pool rebase' }); pass.setPipeline(RB.pipeline);
      pass.setBindGroup(0, bg, [k * 256]); pass.dispatchWorkgroups(capCount(Math.ceil(r.n / 256), HEADROOM.workgroups.max, 'meshlet pool rebase')); pass.end(); takeWork({ who: 'meshlet pool rebase', invocations: r.n, device: dev });   /* charged to the device that runs it (gpu-admit.js ledgerFor) */ dev.queue.submit([enc.finish()]); POOL_MIGRATE.submits++; POOL_MIGRATE.rebaseJobs++; });
    retireLater(() => ub.destroy?.(), { device: dev });
  }
  return runs.length;
}
export function gpuPoolGrowth(pool, renderer) {
  /* every pool of the class at once (a page may hold several pipelines, and a pipeline makes a new pool when it is reset): the class's own reserve is replaced once; the renderer is the page's */
  const P = pool?.constructor?.prototype; if (!P || P.__gpuGrow || typeof P.reserve !== 'function') return false;
  if (renderer) globalThis.__meshletRenderer = renderer;
  if (renderer?.backend?.device) rebaserStart(renderer.backend.device);   /* fix3-budgets: the rebase kernel compiles off the frame, before the first compaction needs it */
  const own = /[?&]poolcopy=1(&|$)/.test(globalThis.location?.search ?? ''), orig = P.reserve; P.__gpuGrow = true;
  /*
 * THE POOL LIVES ON THE CARD ONLY:
 * every cluster set keeps its own arrays (clusters.vertexArray, indexArray: what compact() re-adds from), so the pool's CPU copy is only three's upload source. With ?poollean=1 the pool's arrays become
 * a stand-in that writes each set() straight to its GPU buffer (queue.writeBuffer); a growth makes the bigger buffer and copies the used part on the card; the attributes never upload from the page.
 */
  const LEANP = !/[?&]poollean=0(&|$)/.test(globalThis.location?.search ?? '');   /* on by default; ?poollean=0 the way back */
  const leanArr = (pool, key, T, n, keep, fill = null) => {
    const R = globalThis.__meshletRenderer, be = R?.backend, dev = be?.device; if (!dev || !be.get || typeof GPUBufferUsage === 'undefined') return false;
    const old = pool[key + 'Attribute'], oldArr = pool[key + 'Array'], items = key === 'vertex' ? 4 : 1, B = T.BYTES_PER_ELEMENT, lim = poolLimitBytes(dev);
    if (Number.isFinite(lim) && n * B > lim) { n = Math.floor(lim / B); n -= n % 4; POOL_LIMIT.clamped++; }   /* never a buffer past the device limit (a growth by half is cut to it) */
    const size = Math.ceil((n * B) / 4) * 4;
    const buf = dev.createBuffer({ label: 'meshlet pool ' + key + ' (lean)', size, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST });
    const used = keep ? Math.min(n, pool[key + 'End'] * items) : 0;
    if (fill && oldArr?.lean) fill(dev, oldArr.buf, buf);   /* the compaction's moves, on the card, before the old buffer goes */
    else if (used > 0) { if (oldArr?.lean) copyInPieces(dev, oldArr.buf, 0, buf, 0, used * B, 'meshlet pool grow (' + key + ')'); else dev.queue.writeBuffer(buf, 0, oldArr.buffer, oldArr.byteOffset, used * B); }   /* a page array is the newest (ranges it set may not be uploaded yet); the copy in pieces */
    return bindLean(pool, key, T, buf, n);
  };
  /* the pool's attribute and array now on buf (n elements): the new one bound first, the old retired after its frames; shared by a growth, a compaction and a growth made ahead */
  const bindLean = (pool, key, T, buf, n) => {
    const R = globalThis.__meshletRenderer, be = R?.backend, dev = be?.device; if (!dev || !be.get) return false;
    const old = pool[key + 'Attribute'], items = key === 'vertex' ? 4 : 1, B = T.BYTES_PER_ELEMENT;
    const attr = new old.constructor(new T(items), items); attr.name = old.name; attr.count = n / items; attr.addUpdateRange = () => {}; Object.defineProperty(attr, 'needsUpdate', { set() {}, get() { return false; } });
    be.get(attr).buffer = buf;
    const arr = { lean: true, buf, length: n, byteLength: n * B, BYTES_PER_ELEMENT: B, set(src, off = 0) { if (src.length) dev.queue.writeBuffer(buf, off * B, src.buffer, src.byteOffset, src.length * B); }, subarray() { throw new Error('the lean meshlet pool keeps no page copy'); } };
    pool[key + 'Array'] = arr; pool[key + 'Attribute'] = attr; pool[key + 'Node'].value = attr; pool[key + 'Node'].bufferCount = attr.count; retireAttr(old); return true;
  };
  /** audit-review-fix 10: past PREGROW.fill of a lean buffer, its next growth starts ahead, one piece a frame (preGrowLean) */
  const growAhead = (pool) => {
    if (!PREGROW.on || MOVING.has(pool) || performance.now() < (REFUSED.get(pool)?.until ?? 0)) return; const dev = globalThis.__meshletRenderer?.backend?.device, lim = poolLimitBytes(dev), run = [], W = stallWatch();
    for (const [key, T, items] of [['vertex', Float32Array, 4], ['index', Uint32Array, 1]]) {
      const a = pool[key + 'Array']; if (!a?.lean || a.moving || a.length - pool[key + 'End'] * items > Math.min((1 - PREGROW.fill) * a.length, (GROWCFG.freeMB * MB1) / 4)) continue;   /* a big pool sized for its sets is meant to be full: ahead only when less than freeMB is left */
      let n = Math.ceil((a.length + Math.min(a.length * 0.5, (GROWCFG.spareMB * MB1) / 4)) / items) * items; if (Number.isFinite(lim) && n * T.BYTES_PER_ELEMENT > lim) { n = Math.floor(lim / T.BYTES_PER_ELEMENT); n -= n % 4; } if (n <= a.length) continue;
      run.push(preGrowLean(pool, key, { dev, T, items, n, bind: (buf, m) => bindLean(pool, key, T, buf, m), wanted: () => !W.stalled(), onPiece: W.piece }).catch(() => { PREGROW.aborted++; }));
    }
    if (run.length) { const rec = { jobs: new Set(), done: Promise.all(run).then(() => { if (MOVING.get(pool) === rec) MOVING.delete(pool); }) }; MOVING.set(pool, rec); }   /* a set that needs room meanwhile waits for this one, never a second beside it */
  };
  if (LEANP) {
    P.__growBind = bindLean; const dp0 = P.dispose; if (typeof dp0 === 'function') P.dispose = function () { this.__gone = true; this.version++; return dp0.call(this); };   /* a pool that goes (another scene, the pipeline made again) ends its growth and its uploads: nothing is copied from a destroyed buffer */
    const add0 = P.add, rm0 = P.remove;
    const ghostsOf = (pool) => (pool.__ghosts ??= new Map());
    P.add = function (clusters) {
      const g = this.geometries.get(clusters); if (g !== undefined) return g.triangleBase;
      if (clusters.__released) {
        /* a released set back before the next compaction takes its old range back (no upload) */
        const gh = ghostsOf(this).get(clusters); if (gh) { ghostsOf(this).delete(clusters); this.geometries.set(clusters, gh); this.wasted = Math.max(0, this.wasted - gh.size); POOL_RELEASE.resurrected++; return gh.triangleBase; }
        /* a stale set (forgotten by the pipeline, still in this frame's list): a zeroed range, degenerate triangles, reclaimed by the next compaction */
        const n = clusters.indexArray.length, ib = this.indexEnd; this.reserve(this.vertexEnd, ib + n);
        if (this.indexArray.lean && n > 0) { const dev = globalThis.__meshletRenderer?.backend?.device, enc = dev?.createCommandEncoder?.(); if (enc) { enc.clearBuffer(this.indexArray.buf, ib * 4, n * 4); dev.queue.submit([enc.finish()]); } }
        this.indexEnd += n; this.geometries.set(clusters, { triangleBase: ib / 3, size: n, vb: 0, ib, v: 0, i: n, dead: true }); this.wasted += n; POOL_RELEASE.dead++; forgetClusters(clusters); return ib / 3;
      }
      const { vertexArray, indexArray, stride } = clusters, vb = this.vertexEnd, ib = this.indexEnd; this.reserve(vb + vertexArray.length / 4, ib + indexArray.length);
      if (!this.vertexArray.lean || !this.indexArray.lean) return add0.call(this, clusters);
      this.vertexArray.set(vertexArray, vb * 4); const t = new Uint32Array(indexArray.length); for (let i = 0; i < t.length; i++) t[i] = vb + indexArray[i] * stride; this.indexArray.set(t, ib);
      const v = vertexArray.length / 4, i = indexArray.length; this.vertexEnd += v; this.indexEnd += i; this.geometries.set(clusters, { triangleBase: ib / 3, size: vertexArray.length + indexArray.length, vb, ib, v, i });
      releaseClusters(this, clusters); growAhead(this); return ib / 3;
    };
    /* a removed released set keeps its range as a ghost until the next compaction */
    P.remove = function (clusters) { const e = this.geometries.get(clusters); const r = rm0.call(this, clusters); if (e && clusters?.__released && !e.dead && !this.geometries.has(clusters)) ghostsOf(this).set(clusters, e); return r; };
    const cp0 = P.compact;
    P.compact = function () {
      if (!this.vertexArray.lean) return cp0.call(this);
      /*
 * THE COMPACTION MOVES ON THE CARD. The live ranges are copied into the new buffers in the pool's own order (vertices by copyBufferToBuffer, indices by the rebase kernel with each
 * set's vertex move); a set the pool knows no range of and still holds its arrays is added again from them (r187's way); every ghost and dead range is reclaimed and its set forgotten
 */
      const t0 = performance.now(), live = [], readd = [], drop = [];
      for (const [c, e] of this.geometries) { if (e.dead) continue; if (Number.isFinite(e.vb) && Number.isFinite(e.ib)) live.push([c, e]); else if (!c.__released && !c.vertexArray?.released) readd.push(c); else drop.push(c); }
      let vb = 0, ib = 0; const vm = [], im = [], next = [];
      for (const [c, e] of live) { const v = e.v ?? c.vertexArray.length / 4, i = e.i ?? c.indexArray.length; vm.push({ src: e.vb * 4, dst: vb * 4, n: v * 4, delta: 0 }); im.push({ src: e.ib, dst: ib, n: i, delta: vb - e.vb }); next.push([c, { triangleBase: ib / 3, size: e.size, vb, ib, v, i }]); vb += v; ib += i; }
      if (im.some((m) => m.delta !== 0 && m.n > 0) && !rebaser(globalThis.__meshletRenderer?.backend?.device)) { POOL_RELEASE.compactDeferred = (POOL_RELEASE.compactDeferred ?? 0) + 1; return; }   /* fix3-budgets: the kernel is still compiling: nothing moved, the next compaction tries again */
      const rv = readd.reduce((a, c) => a + c.vertexArray.length / 4, 0), ri = readd.reduce((a, c) => a + c.indexArray.length, 0);
      const okV = leanArr(this, 'vertex', Float32Array, Math.max(Math.ceil((vb + rv) * 1.25), 1024) * 4, false, (dev, src, dst) => { for (const r of runsOf(vm).filter((x) => x.n > 0)) copyInPieces(dev, src, r.src * 4, dst, r.dst * 4, r.n * 4, 'meshlet pool compact (vertices)'); });
      const okI = okV && leanArr(this, 'index', Uint32Array, Math.max(Math.ceil((ib + ri) * 1.25), 3072), false, (dev, src, dst) => rebaseOnCard(dev, src, dst, im));
      if (!okV || !okI) { POOL_RELEASE.compactFail = (POOL_RELEASE.compactFail ?? 0) + 1; return; }   /* no device: the pool stays as it is (nothing moved) */
      const ghosts = [...ghostsOf(this).keys()], dead = [...this.geometries].filter(([, e]) => e.dead).map(([c]) => c); ghostsOf(this).clear();
      this.geometries.clear(); for (const [c, e] of next) this.geometries.set(c, e); this.vertexEnd = vb; this.indexEnd = ib; this.wasted = 0;
      for (const c of readd) { this.add(c); POOL_RELEASE.cpuReadds++; }
      this.version++; POOL_RELEASE.gpuCompacts++; POOL_RELEASE.compactMs = Math.round(performance.now() - t0);
      for (const c of [...ghosts, ...dead, ...drop]) forgetClusters(c);
    };
  }
  /* the room is made before add() reserves (see POOL_LIMIT): evict the oldest, compact, then the ordinary add */
  const addL = P.add;
  P.add = function (clusters) {
    if (this.geometries.get(clusters) !== undefined || this.__ghosts?.has(clusters)) return addL.call(this, clusters);   /* a ghost comes back in its own range (no room needed) */
    const lim = poolLimitBytes(); if (Number.isFinite(lim)) {
      POOL_LIMIT.limitMB = Math.round(lim / 1048576); const v = vOf(clusters), i = iOf(clusters), plan = planEviction(this.geometries, v, i, lim);
      if (plan === null) { POOL_LIMIT.refused++; throw new Error('meshlet pool: a geometry of ' + Math.round((v * 16 + i * 4) / 1048576) + ' MB does not fit the device limit of ' + POOL_LIMIT.limitMB + ' MB'); }
      for (const c of plan) { this.remove(c); POOL_LIMIT.evicted++; POOL_LIMIT.evictedMB += (vOf(c) * 16 + iOf(c) * 4) / 1048576; for (const cb of EVICT_CALLBACKS) { try { cb(c); } catch (e) { /* the page's own business */ } } }
      if (plan.length || (this.vertexEnd + v) * 16 > lim || (this.indexEnd + i) * 4 > lim) this.compact();   /* waste reclaimed, the survivors moved once (the cullings' tables are built again: version) */
    }
    return addL.call(this, clusters);
  };
  const grow = (pool, key, endKey, items, mk) => {
    const R = globalThis.__meshletRenderer, oldAttr = pool[key + 'Attribute'], backend = R?.backend, device = backend?.device, oldBuf = own && backend?.get ? backend.get(oldAttr)?.buffer : null;
    const array = mk(), attr = new oldAttr.constructor(array, oldAttr.itemSize); attr.name = oldAttr.name;
    if (oldBuf && device) {
      const size = array.byteLength + ((4 - (array.byteLength % 4)) % 4), used = Math.min(oldBuf.size, pool[endKey] * items * array.BYTES_PER_ELEMENT);
      const buf = device.createBuffer({ label: oldBuf.label || oldAttr.name || 'meshlet pool', size, usage: oldBuf.usage });
      if (used > 0) copyInPieces(device, oldBuf, 0, buf, 0, used - (used % 4), 'meshlet pool grow (' + key + ')');
      backend.get(attr).buffer = buf;
    }
    pool[key + 'Array'] = array; pool[key + 'Attribute'] = attr; pool[key + 'Node'].value = attr; pool[key + 'Node'].bufferCount = attr.count; retireAttr(oldAttr); return !!(oldBuf && device);
  };
  /* what empties the pool (a removed geometry leaves its range as waste; past half the pool r187 compacts it, a whole new upload): window.__poolChurn lists removes and compactions */
  const CH = (globalThis.__poolChurn ??= { removes: 0, removedMB: 0, compacts: [], who: new Map() });
  if (typeof P.remove === 'function') { const rm = P.remove; P.remove = function (clusters) { const e = this.geometries?.get?.(clusters); if (e) { CH.removes++; CH.removedMB += (e.size * 4) / 1048576; const k = String(new Error().stack).split(String.fromCharCode(10)).slice(2, 9).map((l) => l.trim().replace(/https?:\/\/[^/]+\//, '').replace(/\?v=\d+/, '')).filter((l) => !/three\.(webgpu|core)/.test(l)).slice(0, 4).join(' < '); CH.who.set(k, (CH.who.get(k) ?? 0) + 1); } return rm.call(this, clusters); }; }
  if (typeof P.compact === 'function') { const cp = P.compact; P.compact = function () { const t = performance.now(), w = this.wasted; const r = cp.call(this); if (CH.compacts.length < 40) CH.compacts.push({ at: Math.round(t), wastedMB: Math.round((w * 4) / 1048576), mb: Math.round((this.vertexArray.byteLength + this.indexArray.byteLength) / 1048576), ms: Math.round(performance.now() - t) }); return r; }; }
  P.reserve = function (vertices, indices) {
    const t0 = performance.now(), v0 = this.vertexArray.byteLength, i0 = this.indexArray.byteLength; let byCopy = null;
    for (const [a, need] of [[this.vertexArray, vertices * 4], [this.indexArray, indices]]) if (a.lean && need > a.length && a.moving?.finish && need <= a.moving.n) a.moving.finish();   /* the growth under way is finished now, not doubled */
    const lv = LEANP && (vertices * 4 > this.vertexArray.length || !this.vertexArray.lean) ? leanArr(this, 'vertex', Float32Array, vertices * 4 > this.vertexArray.length ? Math.max(vertices * 4, Math.ceil((this.vertexArray.length * 1.5) / 4) * 4) : this.vertexArray.length, true) : false;
    const li = LEANP && (indices > this.indexArray.length || !this.indexArray.lean) ? leanArr(this, 'index', Uint32Array, indices > this.indexArray.length ? Math.max(indices, Math.ceil(this.indexArray.length * 1.5)) : this.indexArray.length, true) : false;
    if (lv || li) byCopy = 'lean';
    if (LEANP && this.vertexArray.lean && this.indexArray.lean) { /* both on the card */ }
    else if (!own) orig.call(this, vertices, indices);
    else {
      if (vertices * 4 > this.vertexArray.length) byCopy = grow(this, 'vertex', 'vertexEnd', 4, () => { const a = new Float32Array(Math.max(vertices * 4, Math.ceil(this.vertexArray.length * 1.5 / 4) * 4)); a.set(this.vertexArray.subarray(0, this.vertexEnd * 4)); return a; });
      if (indices > this.indexArray.length) byCopy = grow(this, 'index', 'indexEnd', 1, () => { const a = new Uint32Array(Math.max(indices, Math.ceil(this.indexArray.length * 1.5))); a.set(this.indexArray.subarray(0, this.indexEnd)); return a; }) || byCopy;
    }
    if (this.vertexArray.byteLength !== v0 || this.indexArray.byteLength !== i0) { if (POOL_GROW.length < 60) POOL_GROW.push({ at: Math.round(t0), mbBefore: Math.round((v0 + i0) / 1048576), mbAfter: Math.round((this.vertexArray.byteLength + this.indexArray.byteLength) / 1048576), ms: Math.round(performance.now() - t0), byCopy }); }
  };
  return true;
}
/*
 * r187's MeshletCulling.allocate() (on every grow, every shrink, every new culling) makes its GPU-only buffers
 * (the work queue, cluster owners, visibility, the per-object matrices) as views of ONE array of zeros, and three uploads each view whole as its initial data (createBuffer mapped at creation): 100 to 310 MB
 * of zeros at a time, so the next small writes wait. A new WebGPU buffer is zero already: those views get an empty GPU buffer of their own instead (the same size and usage three would give it), and three
 * skips its upload because the buffer exists. Data the CPU fills (world, bounds, levels, records, chunks) is untouched. gpuZeroCulling(culling) patches the class once; ?cullzero=1 turns it on
 */
export const CULL_ZERO = (globalThis.__cullZero ??= { allocs: 0, skippedMB: 0 });
const ZERO_KEYS = ['mvpAttribute', 'countersAttribute', 'queueAttribute', 'clusterOwnerAttribute', 'visibilityAttribute'];
/** the zero views of one culling made empty on the card (WebGPU zero-fills a new buffer): three finds the buffer and uploads nothing; returns the MB skipped */
export function zeroOnCard(culling) {
  const R = globalThis.__meshletRenderer, backend = R?.backend, device = backend?.device; if (!device || !backend.get || !culling) return 0; let mb = 0;
  for (const key of ZERO_KEYS) { const a = culling[key];   /* the views into the shared zeros (r187 allocate: mvp, counters, queue, cluster owners, visibility) */
    if (!a || a.isIndirectStorageBufferAttribute || !a.isStorageBufferAttribute) continue; const d = backend.get(a); if (d.buffer) continue;
    const n = (a.count ?? 0) * (a.itemSize ?? 1) * (a.array?.BYTES_PER_ELEMENT ?? 4), size = n + ((4 - (n % 4)) % 4); if (size <= 0) continue;   /* its size from count x itemSize: leanCulling may already answer a 4-element array */
    d.buffer = device.createBuffer({ label: 'meshlet culling (zero)', size, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST });
    mb += size / 1048576; }
  CULL_ZERO.skippedMB += mb; return mb;
}
/* patches the culling's class once: every allocate() makes its zero views empty on the card. force: on without ?cullzero=1 */
export function gpuZeroCulling(culling, { force = false } = {}) {
  const P = culling?.constructor?.prototype; if (!P || P.__zeroGpu || typeof P.allocate !== 'function' || !(force || /[?&]cullzero=1(&|$)/.test(globalThis.location?.search ?? ''))) return false;
  const orig = P.allocate; P.__zeroGpu = true;
  P.allocate = function (capacity) { const r = orig.call(this, capacity); CULL_ZERO.allocs++; zeroOnCard(this); return r; };
  return true;
}
/*
 * THE CULLING'S ZEROS STAYED ON THE PAGE. r187's MeshletCulling.allocate makes the GPU-only buffers (mvp, counters, work queue,
 * cluster owners, indirect args, visibility) as views of ONE ArrayBuffer of zeros, sized by the largest (the cluster owners: objects x 8 x 1.5 x 4 B, at least 25 MB), one per culling, one culling per
 * render list (the scene pass, each shadow map, each look view at its own size). three keeps every attribute's array after the upload (pitfall p-5), so that buffer lived as long as its culling: 7 cullings
 * 451 MB at open, 9 640 MB at place, 11 1,042 MB at scale (the tracker counted it once per view, six times over). Nothing reads or writes those views on the CPU (r187:
 * the counter readback reads the card). leanCulling(pipe, renderer) wraps pipe._drawBatches: after each, a view whose GPU buffer exists has its array swapped for an accessor that answers a 4-element
 * array (at most 4 elements) while the buffer is on the card, and a fresh array of zeros of the old length when it is not (three makes a disposed-while-in-use buffer again from the array: same size as before, never a
 * smaller binding), dropped again once that buffer exists. Once every view of a culling is swapped its zeros go. window.__cullLean { on, leaned, leanedMB, waiting, remade }; ?cullkeep=1 the old behaviour
 */
export const CULL_LEAN = (globalThis.__cullLean ??= { on: !/[?&]cullkeep=1(&|$)/.test(globalThis.location?.search ?? ''), leaned: 0, leanedMB: 0, waiting: 0, remade: 0 });
/* the rebind bumps the epoch */
CULL_LEAN.epoch ??= 0; if (!CULL_LEAN.rebind) { CULL_LEAN.rebind = () => { CULL_LEAN.epoch = (CULL_LEAN.epoch | 0) + 1; }; CULL_LEAN.rebind.label = 'cull-lean'; (globalThis.__rendererRebind ??= new Set()).add(CULL_LEAN.rebind); }
const LEAN_KEYS = ['mvpAttribute', 'countersAttribute', 'queueAttribute', 'clusterOwnerAttribute', 'argsAttribute', 'visibilityAttribute'], LEANED = new WeakSet(), FREED = new WeakSet();
const onCard = (backend, a) => { const d = backend?.get?.(a); return !!(d && (d.buffer || d.bufferGPU)); };
/** swaps one uploaded zero view's array for the accessor above; returns the bytes of its backing buffer the first time that buffer is seen (0 after) */
export function leanZeroView(backend, a) {
  if (!a || LEANED.has(a)) return 0; const arr = a.array; if (!arr || !ArrayBuffer.isView(arr)) return 0;   /* a view of 1 element (visibility without occlusion) is swapped too: any view left keeps the whole buffer */
  const C = arr.constructor, len = arr.length, tiny = new C(Math.min(len, 4)), buf = arr.buffer, ep = CULL_LEAN.epoch | 0; let full = null;
  Object.defineProperty(a, 'array', { configurable: true, enumerable: true,
    get() { if ((CULL_LEAN.epoch | 0) !== ep) { if (!full) { full = new C(len); CULL_LEAN.remade++; } return full; }   /* after a new renderer this view is never short (the old backend's buffer is not the new one's): its whole length, for good */
      if (onCard(backend, a)) { full = null; return tiny; } if (!full) { full = new C(len); CULL_LEAN.remade++; queueMicrotask(() => { if (onCard(backend, a)) full = null; }); } return full; },
    set(v) { if (v === full || v === tiny) return; Object.defineProperty(a, 'array', { value: v, writable: true, configurable: true, enumerable: true }); } });   /* its own array written back (a re-make) keeps the accessor */
  LEANED.add(a); CULL_LEAN.leaned++; if (FREED.has(buf)) return 0; FREED.add(buf); CULL_LEAN.leanedMB = +(CULL_LEAN.leanedMB + buf.byteLength / 1048576).toFixed(1); return buf.byteLength;
}
/** every uploaded zero view of one culling; the views not on the card yet wait for a later call */
export function leanCullingZeros(culling, backend) {
  let bytes = 0, waiting = 0; for (const k of LEAN_KEYS) { const a = culling?.[k]; if (!a || LEANED.has(a)) continue; if (!onCard(backend, a)) { waiting++; continue; } bytes += leanZeroView(backend, a); }
  CULL_LEAN.waiting = waiting; return bytes;
}
export function leanCulling(pipe, renderer) {
  if (!pipe || pipe.__cullLean || !CULL_LEAN.on || typeof pipe._drawBatches !== 'function') return false;
  const draw = pipe._drawBatches; pipe.__cullLean = true;
  pipe._drawBatches = function (renderList, record) {
    const r = draw.call(this, renderList, record);
    try { const c = record?.culling, backend = (renderer ?? this.renderer)?.backend; if (c && backend) leanCullingZeros(c, backend); } catch (e) { /* never in the draw's way */ }
    return r;
  };
  return true;
}
/*
 * r187 shrinks a culling right after its first counter read when its queue is over 4x the measured need
 * (_shrinkCulling: every buffer made again), and the next wider view regrows it (every buffer made again, 100 to 310 MB of zeros each time). steadyCulling(pipe) lets each render list shrink once,
 * while the scene is still loading; after that, and always once window.__settled, the buffers it has are kept (the budgets still follow the counters; a culling that runs out still grows).
 * window.__cullSteady { shrinks, kept }. ?cullsteady=0 the class's own behaviour
 */
export const CULL_STEADY = (globalThis.__cullSteady ??= { on: false, shrinks: 0, kept: 0 });
export function steadyCulling(pipe) {
  if (!pipe || pipe.__steady || typeof pipe._shrinkCulling !== 'function' || /[?&]cullsteady=0(&|$)/.test(globalThis.location?.search ?? '')) return false;
  const shrink = pipe._shrinkCulling.bind(pipe); pipe.__steady = true; CULL_STEADY.on = true;
  pipe._shrinkCulling = function (record, entries) {
    if (loadQuiet() || record.__steadyShrunk) { CULL_STEADY.kept++; return; }
    record.__steadyShrunk = true; CULL_STEADY.shrinks++; return shrink(record, entries);
  };
  return true;
}
/*
 * alive() is asked after every slice (the geometry disposed, superseded or the pipeline gone): the upload stops, its reserved range becomes waste for the next compaction, and -1 says
 * nothing was committed; each slice first waits its turn in the per-device byte ledger (gpu-admit.js turnWork, shared by every worker), then uploads
 */
/** room for v and i in the pool, over frames and shared (poolRoom): true the moment it fits (the caller takes its range in that same tick), false when the caller or the pool went. Throws a PoolRefusal that names what was wanted (e.want) */
export async function poolFit(pool, v, i, { alive = () => true, rest = null } = {}) {
  let tries = 0, held = null;
  try {
    while (!pool.vertexArray.lean || !pool.indexArray.lean || (pool.vertexEnd + v) * 4 > pool.vertexArray.length || pool.indexEnd + i > pool.indexArray.length) {
      if (++tries > GROWCFG.tries) throw poolRefuse(pool, 'card', 'no room after ' + GROWCFG.tries + ' tries (the pool kept changing)');
      /* a wait for the uploads under way or for the rebase kernel is not a try: it has a clock of its own */
      if ((await poolRoom(pool, { v, i, alive, rest })) === 'wait') { tries--; held ??= performance.now(); if (performance.now() - held > GROWCFG.stallMs) throw poolRefuse(pool, 'card', 'the waste was not reclaimed within ' + GROWCFG.stallMs / 1000 + ' s'); } else held = null;
      if (!alive() || pool.__gone) return false;
    }
  } catch (e) { if (e?.poolRefused) e.want = { v, i }; throw e; }
  return true;
}
/** the same before a set is made again (a refused one that asks once more): refused here, no worker job is spent on it */
export async function poolAsk(pool, want, o = {}) { return PREGROW.on && pool?.constructor?.prototype?.__growBind && poolDevice() ? poolFit(pool, want.v, want.i, o) : true; }
export async function poolAddSliced(pool, clusters, { slice = 1 << 20, headroom = 1, everyFrame = false, alive = () => true, rest = null, onRoom = null } = {}) {
  if (!pool || pool.geometries.has(clusters)) return pool?.geometries.get(clusters)?.triangleBase ?? -1;
  if (globalThis.__meshletRenderer) gpuPoolGrowth(pool, globalThis.__meshletRenderer);
  const { vertexArray, indexArray, stride } = clusters, wantV = vertexArray.length / 4 * headroom, wantI = indexArray.length * headroom;
  /* room first, over frames and shared (poolRoom); the range is taken in the same tick it is seen to fit, so two jobs that wake together never take it twice */
  if (PREGROW.on && pool.constructor?.prototype?.__growBind && poolDevice()) {
    if (!(await poolFit(pool, wantV, wantI, { alive, rest }))) return -1; if (pool.geometries.has(clusters)) return pool.geometries.get(clusters).triangleBase;
  }
  const vertexBase = pool.vertexEnd, indexBase = pool.indexEnd, version = pool.version, vN = vertexArray.length / 4, iN = indexArray.length;
  let tl = performance.now(); pool.reserve(vertexBase + wantV, indexBase + wantI);
  /* ?poolpregrow=0 (reserve() cuts a growth to the device limit): a set past the end is refused before it takes a range */
  if ((vertexBase + vN) * 4 > pool.vertexArray.length || indexBase + iN > pool.indexArray.length) throw Object.assign(poolRefuse(pool, 'limit', 'the pool stops at the device limit: no room for a set of ' + Math.round((vN * VB + iN * IB) / MB1) + ' MB'), { want: { v: wantV, i: wantI }, free: freeFor(poolLimitBytes(poolDevice()), wantV, wantI) });
  onRoom?.(); pool.__inV = (pool.__inV ?? 0) + vN; pool.__inI = (pool.__inI ?? 0) + iN; pool.vertexEnd += vertexArray.length / 4; pool.indexEnd += indexArray.length; poolStats.adds++; poolStats.reserveMs = Math.max(poolStats.reserveMs, performance.now() - tl);
  const abort = () => { POOL_MIGRATE.aborted++; pool.wasted = (pool.wasted ?? 0) + vertexArray.length + indexArray.length; return -1; };
  const live = () => pool.version === version && alive();
  const turn = async (bytes) => (await admitPiece(turnWork, { who: 'meshlet clusters', bytes, device: globalThis.__meshletRenderer?.backend?.device ?? null }, live)).verdict === 'now';   /* fix3-budgets: admitted, or the slice does not go */
  const pv = Math.max(4, Math.floor(pieceOf('bytes') / 16) * 4), pi = Math.max(3, Math.floor(pieceOf('bytes') / 4));   /* a slice never prices over one submit (a split would be a piece sent whole) */
  const lap = async () => { const d = performance.now() - tl; poolStats.slices++; if (d > poolStats.sliceMsMax) poolStats.sliceMsMax = d; await loadSched.breathe('clusters', everyFrame); tl = performance.now(); };   /* everyFrame: a frame after every slice, so one frame never carries more than one slice's upload */
  /* each slice is uploaded with its own range (the next frame writes it), not the whole geometry in one writeBuffer at the end (a 930 k triangle tree: one write of about 100 MB in a frame) */
  const sv = Math.min(slice * 4, pv), si = Math.min(slice * 2, pi);
  try {
  for (let at = 0; at < vertexArray.length; at += sv) { const n = Math.min(sv, vertexArray.length - at), go = await turn(n * 4); if (pool.version !== version) return -1; if (!alive() || !go) return abort(); pool.vertexArray.set(vertexArray.subarray(at, at + n), vertexBase * 4 + at); pool.vertexAttribute.addUpdateRange(vertexBase * 4 + at, n); pool.vertexAttribute.needsUpdate = true; await lap(); if (pool.version !== version) return -1; if (!alive()) return abort(); }
  for (let at = 0; at < indexArray.length; at += si) {
    const n = Math.min(si, indexArray.length - at), go = await turn(n * 4); if (pool.version !== version) return -1; if (!alive() || !go) return abort(); const out = pool.indexArray, o = indexBase + at;
    if (out.lean) { const t = new Uint32Array(n); for (let i = 0; i < n; i++) t[i] = vertexBase + indexArray[at + i] * stride; out.set(t, o); } else for (let i = 0; i < n; i++) out[o + i] = vertexBase + indexArray[at + i] * stride;
    pool.indexAttribute.addUpdateRange(o, n); pool.indexAttribute.needsUpdate = true; await lap(); if (pool.version !== version) return -1; if (!alive()) return abort();
  }
  const triangleBase = indexBase / 3; pool.geometries.set(clusters, { triangleBase, size: vertexArray.length + indexArray.length, vb: vertexBase, ib: indexBase, v: vertexArray.length / 4, i: indexArray.length });
  releaseClusters(pool, clusters); return triangleBase;   /* uploaded, the page copy goes (POOL_RELEASE) */
  } finally { pool.__inV -= vN; pool.__inI -= iN; }
}
