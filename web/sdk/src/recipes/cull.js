// GPU culling and distance level of detail for the recipe sweeps. Before: every sweep drew one instance per selected strand, always; a strand that the level of detail or the view left out still ran the whole vertex program and was folded into a point (58 % of the countryside's grass and moss instances at its start view, 98 % from above the vale). Now, once a frame and per pool, ONE compute pass decides for every instance of every sweep whether it draws, writes the survivors into a compact list and their number into indirect draw arguments (three r170: IndirectStorageBufferAttribute, geometry.setIndirect), and the sweep is drawn with drawIndexedIndirect: the vertex shader runs only for what is seen. kept when: grown (as before), inside the view (the strand's own bounding sphere from its particles, its width and a guard band against the six frustum planes), and its rank is under its own share f, which falls with the strand's OWN distance (1 inside lod.near, lod.min at lod.far, fading to 0 by 1.3 x lod.far) and never above its proxy's share (the CPU level of detail, which also decides which strands the solver steps). soft hand-over: a strand whose rank is within a band under f narrows to nothing as f falls past it, and the kept ones widen by 1 / sqrt(f) (as the proxy level did), so the coverage holds and nothing pops; the band closes as f reaches 1, so near strands are drawn exactly as before. The solver is unchanged: strands outside the view keep stepping (they come back on screen in their right pose), strands beyond their proxy's share rest as before. Opaque sweeps only: glass blends in instance order and the compaction's order changes from frame to frame. ?cull=0 (or globalThis.RECIPE_CULL = 0 before the pools are made): no culling objects at all, the code path of before. window.__recipeCull.set(false): keep every instance (the same draw path, for A/B on one page);.stats(): what the last passes kept (read back from the GPU).
import { revOf, revNow, isRev } from '../speed/depth-mode.js';
import { passMade, passAsked, whenMade, stopWatch, nameLost, forgetLost, forgetAllLost } from './pass-watch.js';   /* is a pass's pipeline really there; what never comes is named */
const REG = (globalThis[Symbol.for('recipes.cull')] ??= { on: true, culls: new Set() });
/*
 * atomicAdd with its old value stored in `slot`, on either three: r170 takes the variable as a third argument and writes it; later threes (0.185, the dream alley) drop that argument and return the call, so
 * without this every survivor took slot 0 and the draws read the identity list.
 */
const slotAdd = (atomicAdd, ptr, v, slot) => { const nd = atomicAdd(ptr, v, slot); if (nd?.storeNode === undefined) slot.assign(nd); return nd; };
/*
 * Carpets 3.6 B triangles in 75 draws, 0 fps, while "Bringing in elements"; reproduced on the small-card emulation, 2.2 to 3.6 B for
 * 40 s): a sweep's second argument set started at "every instance" (its whole capacity, every row at full detail) and was drawn so until its first cull pass ran, which a carpet still being made
 * does not run for many seconds. Both sets now start at 0: nothing of a sweep is drawn before its first pass has counted what is alive and in view. ?cullstart=all the old start
 */
const START_ALL = () => /[?&]cullstart=all(&|$)/.test(globalThis.location?.search ?? '');
const offAtLoad = () => globalThis.RECIPE_CULL === 0 || /[?&]cull=0(&|$)/.test(globalThis.location?.search ?? '');
/*
 * THE COUNT NEVER PASSES ITS LIST.
 * A set's count is zeroed only by the OTHER parity's pass. The two parities are two compute nodes, so three makes two pipelines, and with nscompute (on) a pass whose pipeline is still compiling or
 * deferred by the frame's budget is skipped (lens/nostall.js): the ready parity then ran every other frame counting into a set nobody zeroed, so its count grew by the survivors each run, far past the
 * list, and the draw asked for millions of instances. Now: the parities are paired (pairCompute:
 * nostall runs one only when both are ready, and never replays one late), and in the pass a survivor whose slot is past the list takes its count back (capSlot), so a count is at most the list.
 */
const capSlot = (TSL, slot, cap, write, undo) => { if (!GPU_SAFE.on) return write(); TSL.If(slot.lessThan(cap), write).Else(undo); };
/* a cull on the shared page list ALWAYS clamps to its range (whatever GPU_SAFE says): past it lies another cull's range */
const capHard = (TSL, slot, cap, write, undo) => { TSL.If(slot.lessThan(cap), write).Else(undo); };
/** the count words (instance count, at + 1) of both argument sets set to 0 on the GPU: three writes just those words (updateRanges) when it next binds or draws the set, before that frame's
 *  submit, so no draw after a range move reads an old count over the new range (the page list, risk 2) */
const zeroCount = (sets, at) => { for (const a of sets) { a.array[at + 1] = 0; if (!a.updateRanges?.some((r) => r.start === at + 1)) a.addUpdateRange?.(at + 1, 1); a.needsUpdate = true; } };
/*
 * every cull's compact list starts as a CPU array of every instance (4 bytes each), only so three can size and fill the GPU buffer; the GPU then owns it and
 * nothing here reads or re-uploads it. 1.4 GB of these lists stood on the page (46 carpet hosts, a list per member and per card rung). Once three has made the buffer, the CPU array is let go. ?culllean=0 keeps them
 */
const LEANQ = new Set(), leanOff = () => /[?&]culllean=0(&|$)/.test(globalThis.location?.search ?? '');
const leanSoon = (renderer, a) => { if (a && renderer?.backend && !leanOff()) LEANQ.add([renderer, a]); };
const leanTick = () => { if (!LEANQ.size) return; for (const e of LEANQ) { const [r, a] = e, be = r.backend; if (!be?.get || !be.device) continue; if (!be.get(a)?.buffer) continue; LEANQ.delete(e); a.array = new a.array.constructor(Math.min(4, a.array.length)); } };
export const cullLeanPending = () => LEANQ.size;
/*
 * an attribute whose CPU array was let go (lean, a 4-number stand-in) would be made on a NEW device from the stand-in (a 16-byte buffer: validation errors in every pass that binds it).
 * It gets a full lazy array again (zeros, made when three first reads it on the new device; the caller writes its content again) and goes lean once more after. A full array is left as it is
 */
export function reviveAttr(renderer, a) { if (!a?.array) return false; const n = (a.count ?? 0) * (a.itemSize ?? 1); if (a.array.length >= n) return false; const C = a.array.constructor; let arr = null;
  Object.defineProperty(a, 'array', { configurable: true, get() { if (!arr) arr = new C(n); return arr; }, set(v) { arr = v; } }); a.lean = false; a.direct = false; a.version = (a.version ?? 0) + 1; leanSoon(renderer, a); REVIVED.n++; return true; }
export const REVIVED = { n: 0 };
/*
 * attribute a made on the device, zeroed by WebGPU, with three's storage usage, before three reads it (three finds the buffer and never uploads the array; carpet.js pageRowsOf's P.direct).
 * Returns false with no device (the caller keeps the old way). keep: the CPU array stays (a surface carpet's rows); else it becomes a 4-number stand-in
 */
export function directAttr(renderer, a, keep = false) { const be = renderer?.backend; if (!a || !be?.device?.createBuffer || !be.get) return false; const d = be.get(a); if (!d) return false; if (!d.buffer) { const n = (a.count ?? 0) * (a.itemSize ?? 1), C = a.array?.constructor ?? Float32Array, bpe = C.BYTES_PER_ELEMENT ?? 4; d.buffer = be.device.createBuffer({ label: 'carpet first use', size: Math.max(16, Math.ceil((n * bpe) / 4) * 4), usage: 0x80 | 0x20 | 0x04 | 0x08 }); DIRECT.n++; DIRECT.bytes += n * bpe; }
  a.direct = true; if (!keep && a.array && a.array.length > 4) { a.array = new a.array.constructor(4); a.lean = true; } return true; }
export const DIRECT = { n: 0, bytes: 0 };
/*
 * A LIST IS MADE WHEN THREE FIRST READS IT:
 * the attribute holds a 4-number stand-in and its full count; its array is filled (fill) on three's first read, when it makes the GPU buffer, and let go by leanTick after. ?culllean=0 makes them at once
 */
/** let a storage attribute go (three frees its GPU buffer on the dispose event); never throws */
/* carpet-members-build-check lost its device at its first retune both times it ran after f62bb5c56, never before. Until the sharers of a storage buffer are counted, a free is a NO-OP: the attribute is let go and its GPU buffer goes with it when nothing refers to it (the browser collects an unreferenced GPUBuffer). Counted in FREES.skipped; ?carpetfree=1 frees as before (for the study only) */
export const FREES = { skipped: 0, freed: 0 };
const freeOn = () => /[?&]carpetfree=1(&|$)/.test(globalThis.location?.search ?? '');
export const freeAttr = (a) => { if (!a) return; if (!freeOn()) { FREES.skipped++; return; } try { a.dispose?.(); FREES.freed++; } catch { /* already gone */ } };
/*
 * STORAGE OWNERS, REUSE AND SAFE FREES.
 * Every carpet row buffer and cull list has HOLDERS. Dispose does not free: retireAttrs(renderer, who, attrs, key)
 * drops `who` and queues the set; it is let go only when (1) nobody holds any of it, (2) two drawn frames have passed and (3) the GPU answered onSubmittedWorkDone (or 3 s with no queue), so no
 * draw or dispatch already submitted can bind it. Then a set with a GPU buffer and a key is PARKED (STORE.perKey a key, STORE.maxMB in all, STORE.ttlMs) and the next carpet or cull of the same
 * shape takes it (takeParked: the same attribute objects, the same GPU buffers, cleared on the GPU first); anything else is freed when ?carpetfree=1. A set someone
 * still holds is kept, never freed (STORE.kept). A retune's new carpet is made while the old one still draws, so a chain of retunes uses two buffer sets in turn: no new storage after the first.
 */
export const STORE = (globalThis[Symbol.for('recipes.store')] ??= { parked: new Map(), parkedBytes: 0, perKey: 1, maxMB: 512, ttlMs: 20000, retiring: [], timer: null, reused: 0, parkedN: 0, freed: 0, kept: 0, expired: 0, cleared: 0, pending: 0, heldFrees: 0 });
/*
 * EVERY RETIREMENT ENDS IN ONE NAMED OUTCOME, THE QUEUE IS BOUNDED AND FAILS CLOSED.
 * A job is let go only after (1) two DRAWN frames (via 'frames'), or, when the page draws no frame at all for STORE.noFrameMs (a hidden tab), the time path (via 'time'), and (2) the fence: the GPU's
 * onSubmittedWorkDone resolved within STORE.fenceMs. Each job ends in exactly one outcome (job.outcome, the STORE.out counts, and the promise retireAttrs returns):
 * parked | freed | skipped (frees off, nobody holds it: let go to the browser's GC as before) | kept (a holder still binds it: never freed) | lost (the device is gone: nothing freed or parked) |
 * fence-failed (the fence rejected on a live device) | fence-timeout (no answer in fenceMs) | time (no drawn frames: fenced, but nothing freed or parked) | overflow (the queue was full)
 * fence-failed, fence-timeout, time and overflow FAIL CLOSED: nothing is disposed or parked; the objects go to the GC (WebGPU keeps a buffer alive while submitted work uses it). At most
 * STORE.maxRetiring jobs wait. Real frees stay OFF for carpet storage (?carpetfree=1, main's call); a caller that owns a plain GPU object it has already detached (a texture, a render target, a
 * compute kernel) asks retireGpu(renderer, who, objs, null, { free: true }): disposed after the frames and the fence even with carpet frees off (post-grade's LUT, the froxel kernels)
 */
/*
 * ABSENT EVIDENCE IS NOT COMPLETION.
 * unfenced  no queue to ask (no device, another backend): the job used to fall through to park or free on the frames alone; now nothing is freed or parked
 * moved     the renderer's device is not the one it held when the job was made (a device replaced under it): its fence would prove nothing about the old device's work, so nothing is freed or parked
 * (when the old device is known lost, the outcome is 'lost', as before)
 * A Node test with its own stand-in queue fences as before. "Two drawn frames" counts the page clock, which steps on animation frames only when nothing draws (drawn-frame.js): no draw can bind
 * the detached storage in such a frame, and the fence after it is the GPU's own answer
 */
STORE.out ??= {}; STORE.maxRetiring ??= 1024; STORE.fenceMs ??= 10000; STORE.noFrameMs ??= 3000;
/*
 * stage 1: the parking above came in after the morning's
 * clean load): THE STORAGE LET GO IS BOUNDED. Parked sets were held up to 512 MB for 20 s, and the sets waiting for their frames and fence were bounded by job count only (1024), so a heavy load's carpet
 * churn kept alive GPU buffers the browser would have collected, outside every room the admission and the memory guard read. Now: parked at most STORE.maxMB (128 MB); parked plus waiting at most
 * STORE.capMB (256 MB): a set that would pass it is never parked (its job ends as one without a key: freed when frees are on, else let go to the GC), counted in STORE.overCap. STORE.retiringBytes
 * and STORE.hwMB say what is held now and the most it held. Never both kept past the cap: the old storage goes and the new carpet makes its own
 */
STORE.maxMB = Math.min(STORE.maxMB ?? 128, 128); STORE.capMB ??= 256; STORE.retiringBytes ??= 0; STORE.overCap ??= 0; STORE.hwMB ??= 0;
const noteHeld = () => { const mb = (STORE.parkedBytes + STORE.retiringBytes) / 2 ** 20; if (mb > STORE.hwMB) STORE.hwMB = Math.round(mb * 10) / 10; };
const LOST = (globalThis[Symbol.for('recipes.store.lost')] ??= new WeakSet()), LOSTW = new WeakSet();
const watchLoss = (dev) => { if (!dev?.lost?.then || LOSTW.has(dev)) return; LOSTW.add(dev); dev.lost.then(() => LOST.add(dev), () => {}); };
const devOf = (renderer) => (renderer ?? globalThis.BUILD?.renderer ?? globalThis.lensHost?.renderer)?.backend?.device ?? null;
const finish = (job, outcome) => { job.outcome = outcome; STORE.out[outcome] = (STORE.out[outcome] ?? 0) + 1; try { job.res?.(outcome); } catch { /* none */ } return outcome; };
/** the retire outcomes so far ({ parked, freed, skipped, kept, lost, 'fence-failed', 'fence-timeout', time, overflow }) and what still waits */
export const retireOutcomes = () => ({ ...STORE.out, waiting: STORE.retiring.length, waitingMB: Math.round(STORE.retiringBytes / 2 ** 20), parkedMB: Math.round(STORE.parkedBytes / 2 ** 20), hwMB: STORE.hwMB, overCap: STORE.overCap });
const READER = { name: 'list reader' }, HOLD = (globalThis[Symbol.for('recipes.store.hold')] ??= new WeakMap()), safeFreeOn = () => freeOn() || globalThis.__carpetFree === 1;   /* real frees stay OFF until a desk run proves them (the first-retune device losses); ?carpetfree=1 turns them on. Reuse and the holders work either way */
/** `who` binds attribute a (a carpet, a cull, a reader of its list); returns a */
export const holdAttr = (a, who) => { if (!a) return a; let s = HOLD.get(a); if (!s) HOLD.set(a, (s = new Set())); s.add(who); return a; };
export const holdersOf = (a) => HOLD.get(a)?.size ?? 0;
const bytesOf = (a) => (a?.count ?? 0) * (a?.itemSize ?? 1) * (a?.bpe ?? 4);
const bufOf = (renderer, a) => { try { return renderer?.backend?.get?.(a)?.buffer ?? null; } catch { return null; } };
/** 'freed', 'held' (never under a holder) or 'skipped' (carpet frees off and not forced) */
const freeNow = (a, force = false) => { if (!a) return 'skipped'; if (holdersOf(a) > 0) { STORE.heldFrees++; return 'held'; } if (!force && !safeFreeOn()) { FREES.skipped++; return 'skipped'; } try { a.dispose?.(); STORE.freed++; FREES.freed++; } catch { /* already gone */ } return 'freed'; };
const unpark = (key, set) => { const L = STORE.parked.get(key); if (!L) return; const i = L.indexOf(set); if (i >= 0) L.splice(i, 1); if (!L.length) STORE.parked.delete(key); STORE.parkedBytes -= set.bytes; };
const park = (key, attrs, renderer) => {
  const bytes = attrs.reduce((t, a) => t + bytesOf(a), 0), L = STORE.parked.get(key) ?? [];
  if (L.length >= STORE.perKey) { const old = L[0]; unpark(key, old); for (const a of old.attrs) freeNow(a); }
  while (STORE.parkedBytes + bytes > STORE.maxMB * 2 ** 20 && STORE.parked.size) { const [k0, L0] = STORE.parked.entries().next().value; const s0 = L0[0]; unpark(k0, s0); for (const a of s0.attrs) freeNow(a); }
  if (bytes > STORE.maxMB * 2 ** 20) { for (const a of attrs) freeNow(a); return false; }
  if (STORE.parkedBytes + STORE.retiringBytes + bytes > STORE.capMB * 2 ** 20) { STORE.overCap++; return false; }   /* fix-devlost: never parked past the cap (the caller frees it or lets it go) */
  const set = { attrs, bytes, at: nowMs(), renderer }; (STORE.parked.get(key) ?? (STORE.parked.set(key, []), STORE.parked.get(key))).push(set); STORE.parkedBytes += bytes; STORE.parkedN++; noteHeld(); return true; };
const nowMs = () => globalThis.performance?.now?.() ?? Date.now();
/** a job's fence: null (still waiting for drawn frames), 'wait' (the fence is asked), or how it ended: 'ok', 'none' (no queue to ask: a Node test, another backend), 'rejected', 'timeout' */
function fenceOf(job, t) {
  if (job.fenced) return job.fenced;
  if (job.fence === null) {
    const fr = frameNow(job.renderer); if (fr != null && fr !== job.fLast) { job.fLast = fr; job.fAt = t; }
    const via = fr != null && fr - job.f0 >= 2 ? 'frames' : t - job.fAt > STORE.noFrameMs ? 'time' : null; if (!via) return null;
    job.via = via; const dev = devOf(job.renderer), q = dev?.queue; job.dev = job.dev0 ?? dev; watchLoss(dev);
    if (job.dev0 && dev !== job.dev0) { job.fenced = 'moved'; return job.fenced; }   /* fix4-budgets: another device now: its fence says nothing about the old one */
    if (!q?.onSubmittedWorkDone) { job.fenced = 'none'; return job.fenced; }
    job.fenceAt = t; job.fence = q.onSubmittedWorkDone().then(() => { job.fenced ||= 'ok'; }, () => { job.fenced ||= 'rejected'; }); return 'wait';
  }
  if (t - job.fenceAt > STORE.fenceMs) job.fenced ||= 'timeout';
  return job.fenced || 'wait';
}
/** one step of the retirement queue (a 50 ms timer runs it while anything waits; tests call it by hand): frames, the fence, then exactly one outcome; parked sets past ttlMs are freed */
export function retireStep() {
  const t = nowMs();
  for (const job of [...STORE.retiring]) {
    const f = fenceOf(job, t); if (f === null || f === 'wait') continue;
    STORE.retiring.splice(STORE.retiring.indexOf(job), 1); STORE.pending--; STORE.retiringBytes = Math.max(0, STORE.retiringBytes - (job.bytes ?? 0));
    if (job.dev && LOST.has(job.dev)) { finish(job, 'lost'); continue; }
    if (f === 'rejected') { finish(job, 'fence-failed'); continue; }
    if (f === 'timeout') { finish(job, 'fence-timeout'); continue; }
    if (f === 'none') { finish(job, 'unfenced'); continue; }   /* fix4-budgets: no fence asked, nothing proven: fail closed */
    if (f === 'moved') { finish(job, 'moved'); continue; }
    if (job.via === 'time') { finish(job, 'time'); continue; }
    const held = job.attrs.some((a) => holdersOf(a) > 0);
    if (held) { STORE.kept++; for (const a of job.attrs) if (holdersOf(a) === 0) freeNow(a, job.free); finish(job, 'kept'); continue; }
    if (job.key && job.attrs.every((a) => bufOf(job.renderer, a)) && park(job.key, job.attrs, job.renderer)) { finish(job, 'parked'); continue; }
    const r = job.attrs.map((a) => freeNow(a, job.free)); finish(job, r.every((x) => x === 'freed') ? 'freed' : 'skipped');
  }
  for (const [key, L] of [...STORE.parked]) for (const s of [...L]) if (t - s.at > STORE.ttlMs) { unpark(key, s); STORE.expired++; for (const a of s.attrs) freeNow(a); }
  if (!STORE.retiring.length && !STORE.parked.size && STORE.timer) { clearInterval(STORE.timer); STORE.timer = null; }
}
const retirePump = () => { if (!STORE.timer && typeof setInterval === 'function' && !STORE.manual) { STORE.timer = setInterval(retireStep, 50); STORE.timer?.unref?.(); } };
/** `who` lets attrs go; they are parked under key (reuse) or freed once nobody holds them and the GPU is past them (above). Never frees at once. Returns a promise of the job's outcome */
export function retireAttrs(renderer, who, attrs, key = null, opt = {}) {
  const list = attrs.filter(Boolean); if (!list.length) return Promise.resolve('none'); for (const a of list) HOLD.get(a)?.delete(who);
  const t = nowMs(), f = frameNow(renderer), dev0 = devOf(renderer), job = { renderer, attrs: list, key, f0: f ?? 0, fLast: f, fAt: t, t0: t, fence: null, fenced: null, via: null, outcome: null, free: !!opt.free, res: null, dev0 };   /* dev0: the device that held the storage (fix4-budgets) */
  watchLoss(dev0);
  const done = new Promise((r) => { job.res = r; });
  if (STORE.retiring.length >= STORE.maxRetiring) { finish(job, 'overflow'); return done; }   /* fail closed: nothing disposed or parked */
  job.bytes = list.reduce((t, a) => t + bytesOf(a), 0);
  if (job.key && STORE.parkedBytes + STORE.retiringBytes + job.bytes > STORE.capMB * 2 ** 20) { job.key = null; STORE.overCap++; }   /* fix-devlost: past the cap it is not kept for reuse */
  STORE.retiring.push(job); STORE.pending++; STORE.retiringBytes += job.bytes; noteHeld(); retirePump(); return done;
}
/** the same queue for any GPU object with dispose() (a texture, a render target, a material, a compute kernel): retireGpu(renderer | null, owner, [objects], key, { free }). Nothing is parked without a
 *  key. A null renderer fences on the page renderer (BUILD, lensHost). free: true disposes after the frames and the fence even while carpet frees are off (the caller detached the objects first) */
export const retireGpu = (renderer, who, objs, key = null, opt = {}) => retireAttrs(renderer, who, objs, key, opt);
/** a parked set for this key (the same attributes and GPU buffers), cleared on the GPU before anything is written; null when none (make new ones) */
export function takeParked(renderer, key, who) {
  const L = STORE.parked.get(key); if (!L?.length) return null; const i = L.findIndex((s) => s.renderer === renderer && s.attrs.every((a) => bufOf(renderer, a))); if (i < 0) return null;
  const set = L[i]; unpark(key, set); STORE.reused++;
  const dev = renderer?.backend?.device; if (dev?.createCommandEncoder) { try { const enc = dev.createCommandEncoder(); for (const a of set.attrs) enc.clearBuffer(bufOf(renderer, a)); dev.queue.submit([enc.finish()]); STORE.cleared += set.attrs.length; } catch { /* a lost device: nothing to clear */ } }
  for (const a of set.attrs) holdAttr(a, who); return set.attrs;
}
/* the same object (its GPU buffer kept), a new CPU stand-in (three never reads it again: the buffer exists) */
export const adoptLazy = (a, n, Arr, fill) => { let arr = null; Object.defineProperty(a, 'array', { configurable: true, get() { if (!arr) { arr = new Arr(n * a.itemSize); fill?.(arr, false); } return arr; }, set(v) { arr = v; } }); a.made = () => !!arr; a.adopted = true; return a; };
const lazyList = (THREE, n, fill, adopt = null) => {
  if (adopt) return adoptLazy(adopt, n, Uint32Array, fill);   /* a parked list of the same length (STORE) */
  if (leanOff()) { const a0 = new Uint32Array(n); fill(a0); return new THREE.StorageBufferAttribute(a0, 1); }
  const a = new THREE.StorageBufferAttribute(new Uint32Array(4), 1); let arr = null; a.count = n;
  Object.defineProperty(a, 'array', { configurable: true, get() { if (!arr) { arr = new Uint32Array(n); fill(arr); } return arr; }, set(v) { arr = v; } }); return a;
};
if (!globalThis.__recipeCull) globalThis.__recipeCull = {
  set(on) { REG.on = !!on; return REG.on; }, get on() { return REG.on; }, get pools() { return REG.culls.size; },
  /** false: each strand takes its proxy's share only (no per-strand distance band; the frustum test and the compaction stay), for measuring */
  dist(on) { REG.dist = on !== false; return REG.dist; },
  /** the cull pass WGSL (bytes), the main-thread ms of each pool first pass (node build and pipeline creation) and the main-thread ms a frame of every pass since */
  shaders() { const c = [...REG.culls][0], s = c?.sweeps[0]; let pass = null; try { pass = s ? c.renderer._nodes.getForCompute(s.pass[0]).computeShader.length : null; } catch { /* not built */ } return { pass, firstMs: [...REG.culls].map((x) => x.firstMs).filter((x) => x != null), cpuMsPerFrame: +[...REG.culls].reduce((a, x) => a + (x.calls ? x.cpuMs / x.calls : 0), 0).toFixed(3) }; },
  /** { on, drawn, total, drawnVerts, totalVerts, sweeps }: instances and vertex invocations (index count x instances) of the last pass, all pools */
  async stats() {
    const out = { on: REG.on, drawn: 0, total: 0, drawnVerts: 0, totalVerts: 0, sweeps: 0 };
    const drawn = (o) => { for (; o; o = o.parent) { if (!o.visible) return false; if (o.isScene) return true; } return false; };
    for (const c of REG.culls) for (const s of c.sweeps) {
      if (!drawn(s.mesh)) continue;
      let n = s.total; try { n = new Uint32Array(await c.renderer.getArrayBufferAsync(s.geo.indirect))[(s.at ?? 0) + 1]; } catch { /* not on the GPU yet */ }
      out.sweeps++; out.drawn += n; out.total += s.total; out.drawnVerts += n * s.idx; out.totalVerts += s.total * s.idx;
    }
    return out;
  },
};

// ================================================================================================ THE SHARED DEPTH PYRAMID One max-depth pyramid (Hi-Z, 512 x 256, 8 levels) for every cull on the page: the LOD service's instance culler and every point cull (the carpet's tufts, flowers and cards, the sweeps). Whoever has a depth texture builds it (the LOD service: its own small depth pass of the occluders, the ground, before the culls, or the host's scene depth) with the matrices that depth was drawn with; a cull tests a bound sphere against it: hidden when its nearest point is behind the farthest depth of the cells it covers. Off (on = 0) until the first build, so a page without it culls as before.
import { installAttrDedupe } from './attr-dedupe.js';
import { keepsShown, zeroesOnMove } from './carpet-store.js';   /* a move never shows an empty frame */
import { GPU_SAFE, pairCompute, computePartner } from '../speed/gpu-bounds.js';
import { frameNow } from '../speed/drawn-frame.js';
import { reportWork } from '../speed/gpu-admit.js';
import { EASE, BARE } from '../speed/level-budget.js';   /* the near plants' zone, one number for the kernel and its CPU twin */
export function sharedHiz(THREE, TSL, renderer = null) {
  if (REG.hiz) return REG.hiz;
  const { Fn, If, uniform, storage, float, int, uint, vec4, ivec2, max, min, clamp, select, floor, ceil, log2, instanceIndex, textureLoad, Loop } = TSL;
  const W0 = 512, H0 = 256, levels = 8, mipOff = []; let size = 0; for (let l = 0; l < levels; l++) { mipOff.push(size); size += (W0 >> l) * (H0 >> l); }
  const REV = renderer ? isRev(renderer) : revNow(), red = REV ? min : max;   /* reversed depth keeps the MIN of each 2x2 (0 = sky = never occludes); forward keeps the MAX (1 = sky) */
  const pyr = storage(new THREE.StorageBufferAttribute(new Float32Array(size).fill(REV ? 0 : 1), 1), 'float', size).setName('hizPyramidBuf');
  const U = { vp: uniform(new THREE.Matrix4()), p00: uniform(1), p11: uniform(1), pa: uniform(0), pb: uniform(0), on: uniform(0), depthW: uniform(1, 'int'), depthH: uniform(1, 'int') };
  /** 1 when the sphere (world centre c, radius rad) is wholly on screen in the pyramid's view and behind it, else 0 */
  const occluded = (c, rad) => {
    const occ = float(0).toVar();
    If(U.on.greaterThan(0.5), () => {
      const clip = U.vp.mul(vec4(c, 1)).toVar();
      If(clip.w.greaterThan(rad.mul(1.05).add(0.05)), () => {
        const ndc = clip.xy.div(clip.w), rx = rad.mul(U.p00).div(clip.w), ry = rad.mul(U.p11).div(clip.w);
        const x0 = ndc.x.sub(rx).mul(0.5).add(0.5), x1 = ndc.x.add(rx).mul(0.5).add(0.5), y0 = float(0.5).sub(ndc.y.add(ry).mul(0.5)), y1 = float(0.5).sub(ndc.y.sub(ry).mul(0.5));
        If(x0.greaterThan(0).and(y0.greaterThan(0)).and(x1.lessThan(1)).and(y1.lessThan(1)), () => {
          const span = max(x1.sub(x0).mul(W0), y1.sub(y0).mul(H0)), lv = int(clamp(ceil(log2(max(span, float(1)))), 0, levels - 1)).toVar();
          const lw = int(W0).shiftRight(lv).toVar(), lh = int(H0).shiftRight(lv).toVar();
          const ox = int(floor(x0.mul(float(lw)))), oy = int(floor(y0.mul(float(lh)))), ex = min(int(floor(x1.mul(float(lw)))), lw.sub(1)), ey = min(int(floor(y1.mul(float(lh)))), lh.sub(1));
          let off = uint(mipOff[levels - 1]); for (let l = levels - 2; l >= 0; l--) off = select(lv.equal(l), uint(mipOff[l]), off);
          const o = off.toVar();
          const far = red(red(pyr.element(o.add(uint(oy.mul(lw).add(ox)))), pyr.element(o.add(uint(oy.mul(lw).add(ex))))), red(pyr.element(o.add(uint(ey.mul(lw).add(ox)))), pyr.element(o.add(uint(ey.mul(lw).add(ex))))));
          const zn = clip.w.sub(rad), dn = U.pa.mul(zn.negate()).add(U.pb).div(zn);
          occ.assign(select(REV ? dn.lessThan(far) : dn.greaterThan(far), float(1), float(0)));
        });
      });
    });
    return occ;
  };
  const mip0Of = new Map(), mipNodes = [];
  const buildMip0 = (tex) => Fn(() => {
    const id = instanceIndex;
    If(id.lessThan(uint(W0 * H0)), () => {
      const tx = int(id.mod(W0)), ty = int(id.div(W0)), sx = float(U.depthW).div(W0), sy = float(U.depthH).div(H0);
      const xa = int(floor(float(tx).mul(sx))), xb = min(int(ceil(float(tx.add(1)).mul(sx))), U.depthW).toVar(), ya = int(floor(float(ty).mul(sy))), yb = min(int(ceil(float(ty.add(1)).mul(sy))), U.depthH).toVar();
      const m = float(REV ? 1 : 0).toVar();
      Loop({ start: ya, end: yb, type: 'int', name: 'py' }, ({ py }) => { Loop({ start: xa, end: xb, type: 'int', name: 'qx' }, ({ qx }) => { m.assign(red(m, textureLoad(tex, ivec2(qx, py)).x)); }); });
      pyr.element(id).assign(m);
    });
  })().compute(W0 * H0);
  for (let l = 1; l < levels; l++) {
    const w = W0 >> l, h = H0 >> l, pw = W0 >> (l - 1), so = mipOff[l - 1], dO = mipOff[l];
    mipNodes.push(Fn(() => { const id = instanceIndex; If(id.lessThan(uint(w * h)), () => { const x = id.mod(w), y = id.div(w), a = uint(so).add(y.mul(2).mul(pw)).add(x.mul(2)); pyr.element(uint(dO).add(id)).assign(red(red(pyr.element(a), pyr.element(a.add(1))), red(pyr.element(a.add(pw)), pyr.element(a.add(pw + 1))))); }); })().compute(Math.max(64, Math.ceil(w * h / 64) * 64)));
  }
  const H = REG.hiz = {
    W0, H0, levels, mipOff, pyr, U, occluded, builds: 0,
    /** build from a depth texture drawn with view-projection vp and projection matrix proj (THREE.Matrix4) */
    build(renderer, tex, vp, proj) {
      if (!tex?.image) return; let n = mip0Of.get(tex); if (!n) mip0Of.set(tex, (n = buildMip0(TSL.texture(tex))));
      U.depthW.value = tex.image.width | 0; U.depthH.value = tex.image.height | 0; renderer.compute(n); for (const m of mipNodes) renderer.compute(m);
      U.vp.value.copy(vp); const e = proj.elements; U.p00.value = e[0]; U.p11.value = e[5]; U.pa.value = e[10]; U.pb.value = e[14]; U.on.value = 1; H.builds++;
    },
    off() { U.on.value = 0; },
  };
  return H;
}

/*
 * THE CULL'S WORK HAS A CEILING AND ITS PARITY FOLLOWS WHAT RAN.
 * (a) A point cull or a carpet's batch dispatches only its OCCUPIED rows (o.rows(): the carpet's highest laid row; every row past it is zero, so the kept set is the same), never its whole capacity
 * x members. All culls of a page share one budget of row tests (rows x members in the kernel) per DRAWN frame (renderer.info.frame): CULL_WORK.limit (64 M; ?cullwork=<millions>). A cull over
 * the room waits a frame and draws its last list (owed: the next frame keeps room for it first). A count bigger than CULL_WORK.chunk (16 M) is made in chunks over several frames into the set
 * that is NOT drawn (uOff, uHi), the other set is zeroed only by the last chunk (uZero), and the draw switches only then.
 * (b) The parity and the indirect switch are committed only after the dispatch was really encoded: backend.compute is counted per kernel (RAN; a WebGPU pipeline still compiling is not a run),
 * so a pass nostall skipped (compiling, deferred, its pair not ready) leaves the draw on the set it counted last, and the next try counts into the same set again.
 * (c) dispose marks the cull dead first (no dispatch after it, nothing re-made from a lean CPU copy); carpet.js detaches its group before anything is let go.
 * THE TWO SETS HAVE TWO LISTS WHEN A COUNT CAN BE CHUNKED. The sets had separate counters but shared one list, so a count made in chunks over several frames wrote
 * its first ids over the list the drawn set was still reading (tufts twice, tufts missing until the last chunk). A cull whose whole count can pass CULL_WORK.chunk now keeps one list per set in one
 * buffer of twice the length: pass k writes from U.base (k x half), the draw reads from DS (the shown set x half), and both turn only in show(), when the count is complete. A cull that never chunks
 * keeps one list (half 0: the same offsets, nothing more held). The cull's frame is the page's DRAWN frame (speed/drawn-frame.js frameNow), and what it admits is reported to the GPU admission.
 */
/** the fallback draw with no compute (fix 6): at most cap rows a cull, a coarse even spread of them; made and rows: what stands now */
/* fix 1: one sequence for the page fence (carpet-fence.js) and the counts' starts: "after" is exact */
const SEQ = (globalThis[Symbol.for('recipes.cull.seq')] ??= { n: 1 });
export const fenceSeq = () => SEQ.n++;
export const CULL_FALLBACK = (globalThis[Symbol.for('recipes.cull.fallback')] ??= { cap: 262144, made: 0, rows: 0 });
export const CULL_WORK = (REG.work ??= { limit: 64e6, chunk: 16e6, deferred: 0, chunks: 0, ran: 0, notRan: 0, peak: 0, lastFrameWork: 0 });
/*
 * THE APPEND. Rows ADDED where none were (a cell made
 * in an empty slot) are counted on their own into the list the draw shows: one pass over [off, off + rows) of the same kernel, no set zeroed, nothing turned (a chunk of the count that made that list). Only
 * when the view rests and no count is under way or waiting; otherwise the whole count runs (it covers them). One range a cull a frame (a pass's uniforms are one value a frame); a cull holding more
 * than APPEND_MAX ranges, or rows that changed or went, recounts whole as before. CULL_APPEND counts what was appended; ?cullappend=0 turns it off
 */
export const CULL_APPEND = (REG.append ??= { on: !/[?&]cullappend=0(&|$)/.test(globalThis.location?.search ?? ''), max: 64, passes: 0, rows: 0, whole: 0 });
const AP_N = 8;   /* ranges one append pass carries (the kernel maps its thread to a row through them: AP_N selects) */
/** the append's uniforms on a pass's U: ao (each range's first row), ae (the threads before its end), am (1: append, 0: a whole count of [off, hi)) */
const apUniforms = (uniform) => ({ ao: Array.from({ length: AP_N }, () => uniform(0, 'uint')), ae: Array.from({ length: AP_N }, () => uniform(0, 'uint')), am: uniform(0, 'uint') });
/** the row a thread k tests: a whole count's k + off, or (append) the k-th row of the ranges */
const apRow = (TSL, U, k) => { let a = U.ao[0].add(k); for (let j = 1; j < AP_N; j++) a = TSL.select(k.greaterThanEqual(U.ae[j - 1]), U.ao[j].add(k.sub(U.ae[j - 1])), a); return TSL.select(U.am.equal(1), a, k.add(U.off)); };
{ try { const v = +new URLSearchParams(globalThis.location?.search ?? '').get('cullwork'); if (v > 0) { CULL_WORK.limit = v * 1e6; CULL_WORK.chunk = Math.min(CULL_WORK.chunk, CULL_WORK.limit); } } catch { /* no page */ } }
const RAN = (globalThis[Symbol.for('recipes.cull.ran')] ??= new WeakMap());
/** count every kernel the backend really encodes (a WebGPU pipeline still compiling is skipped by lens/nostall.js bigAsync and is not counted, whichever wrapper is outer) */
const markRuns = (renderer) => { const be = renderer?.backend; if (!be || be.__cullRan || typeof be.compute !== 'function') return; const k0 = be.compute; be.__cullRan = true;
  be.compute = function (group, node, bindings, pipeline) { const out = k0.apply(this, arguments); if (node && (!this.isWebGPUBackend || !pipeline || this.get(pipeline)?.pipeline !== undefined)) { RAN.set(node, (RAN.get(node) ?? 0) + 1); const f = ONRUN.get(node); if (f) { ONRUN.delete(node); f(); } } return out; }; };
/*
 * THE DRAW TURNS TO A SET WHEN ITS PASS IS ENCODED, NEVER BEFORE. The last chunk of a count
 * zeroes the set the draw shows and counts the other; the draw used to turn to the new set when the pass was HANDED OUT (issue, when both pipelines looked ready). A hand-out that was then not encoded in
 * that frame (a caller that runs its kernels itself and dropped or deferred it, a compute that threw, a skip the pipeline check could not see) drew the new set unwritten: count 0, the whole carpet
 * gone for the frame. Now the turn rides the dispatch itself: ONRUN (pass -> fn) runs inside backend.compute right after the pass is encoded, so a draw encoded after it reads the complete count, and a
 * draw before it (or in a frame where it never ran) reads the old set, which nothing has zeroed yet
 */
const ONRUN = (globalThis[Symbol.for('recipes.cull.onrun')] ??= new WeakMap());
/** runs of a kernel so far, or null when this renderer cannot tell (then a call counts as a run, as before) */
export const cullRuns = (renderer, node) => (renderer?.backend?.__cullRan ? RAN.get(node) ?? 0 : null);
const workOf = (renderer) => { const w = (renderer.__cullWork ??= { frame: NaN, used: 0, owed: 0, owedPrev: 0, claim: null, nextClaim: null, claimDone: false }), f = frameNow(renderer) ?? 0; if (f !== w.frame) { if (w.frame === w.frame) CULL_WORK.lastFrameWork = w.used; w.frame = f; w.owedPrev = w.owed; w.owed = 0; w.used = 0; w.claim = w.nextClaim ?? null; w.nextClaim = null; w.claimDone = false; } return w; };
/** room for `cost` row tests this drawn frame? a cull that waited last frame (owed) goes first; an owed cull on an empty frame always runs */
const workAdmit = (renderer, cost, owed, who = null) => { const w = workOf(renderer), room = CULL_WORK.limit - w.used - (owed ? 0 : w.owedPrev);
  const held = w.claim && !w.claimDone && w.claim !== who ? Math.min(CULL_WORK.limit, w.claim.cost) : 0;   /* a claimed frame keeps its claimant's room; no other cull is refused for it, grouped or not */
  if (held && who?.runners && cost + held > room) { w.owed += cost; CULL_WORK.deferred++; CULL_WORK.claimHeld = (CULL_WORK.claimHeld ?? 0) + 1; return false; }
  if (cost > room - held && !(owed && w.used === 0)) { w.owed += cost; CULL_WORK.deferred++; return false; } w.used += cost; if (w.used > CULL_WORK.peak) CULL_WORK.peak = w.used; reportWork('cull', { invocations: cost, steady: true }); return true; };   /* the one ledger sees the cull's row tests */
/** THE COUNT RUNNER of one cull (a point cull or a batch): two passes in turn, the uniforms U { off, hi, zero } in both, show(i) draws argument set i. begin(total) starts a count, issue() hands the next
 *  chunk's pass (null: over budget), settle() after the dispatch commits the parity and the draw only when it ran */
function countRunner(renderer, o) {
  /*
 * begun counts the counts started, lastNo is the number of the count the last commit finished, so carpet.ready() can ask for a count
 * STARTED after the ring was filled (not merely "counted once")
 */
  const R = { parity: 0, job: null, owed: false, dead: false, commits: 0, begun: 0, lastNo: 0, U: o.U, group: null, shows: 0,
    /* a new renderer (a card reset): the count under way is dropped (its dispatch was on the old device), runs are counted on the new one */
    rebind(r) { renderer = r; R.job = null; R.owed = false; R.ready = null; R.shownAt = null; markRuns(r); },
    twin: !!o.twin, ready: null, share: 0,
    /** the pass the next hand-out dispatches (a count under way: its own; none: the next count's) */
    nextPass() { return R.job ? R.job.pass : o.pass()[R.parity]; },
    /* a finished count of an ATOMIC group waits (ready) until every runner of the group has finished its own, then all turn at once (group.publish) */
    publish() { if (R.ready == null || R.dead) { R.ready = null; return false; } const k = R.ready; R.ready = null; R.parity = k; R.shows++; R.shownAt = R.readyAt; o.show(k ^ 1); return true; },
    begin(total) { if (R.ready != null) return;   /* a finished count waits for its group's turn: no new one over its hidden half */ const k = R.parity ^ 1; R.begun++; R.job = { k, pass: o.pass()[k ^ 1], other: o.pass()[k], total: Math.max(1, total | 0), off: 0, pend: null, no: R.begun, at: fenceSeq() }; },
    /** fix 1: the start (fenceSeq) of the oldest list this runner shows, holds ready or is counting (Infinity: none) */
    oldestAt() { let a = R.job ? R.job.at : Infinity; if (R.ready != null && R.readyAt < a) a = R.readyAt; if (R.shownAt != null && R.shownAt < a) a = R.shownAt; return a; },
    /** the row tests the next hand-out would dispatch (a count under way: its next chunk; none: a whole count of rows()), for a group's one admission */
    wants(camera) { return !R.dead && R.ready == null && (!!R.job || !(o.resting?.(camera) ?? false)); },
    need() { const mult = Math.max(1, o.mult()), per = R.per(mult), J = R.job, left = J ? J.total - J.off : Math.max(1, (o.rows?.() ?? 1) | 0); return Math.min(left, per) * mult; },
    /*
 * a pass counting the queued ranges q ([off, rows] pairs; up to AP_N of them, taken from its front) into the shown set; 'whole' (it cannot: a count under way or waiting, nothing
 * shown yet, an atomic group, a pass without the append uniforms: recount whole), or null (no room this frame: later)
 */
    appendIssue(q) {
      if (R.dead || R.job || R.ready != null || R.shows < 1 || R.group?.atomic || !o.U.ao) return 'whole';
      const m = Math.min(AP_N, q.length); let t = 0; for (let j = 0; j < m; j++) t += q[j][1]; if (!workAdmit(renderer, t, true)) return null;   /* added ranges are small and go before what waits (owed) */
      const k = R.parity ^ 1, pass = o.pass()[k], U = o.U; let e = 0;
      for (let j = 0; j < AP_N; j++) { if (j < m) { U.ao[j].value = q[j][0]; e += q[j][1]; } U.ae[j].value = j < m ? e : t; }
      U.am.value = 1; U.off.value = 0; U.hi.value = 0xffffffff; U.zero.value = 0xffffffff; pass.count = t; if (U.base) U.base.value = k * (o.half ?? 0); if (o.setOf) o.setOf(k);
      R.apPend = { pass, before: cullRuns(renderer, pass), taken: q.splice(0, m) }; CULL_APPEND.passes++; CULL_APPEND.rows += t; return pass;
    },
    /* the last append hand-out ran? If it was not encoded (a caller that dropped it, a frame that never drew), its ranges go back to the front of the queue q */
    appendSettle(q) { const P = R.apPend; if (!P) return; R.apPend = null; const a = cullRuns(renderer, P.pass); if (a !== null && !(a > P.before) && q && !R.dead) { q.unshift(...P.taken); CULL_APPEND.requeued = (CULL_APPEND.requeued ?? 0) + 1; } },
    issue() {
      const J = R.job; if (!J || R.dead) return null; const mult = Math.max(1, o.mult()), per = R.per(mult), rows = Math.min(J.total - J.off, per);
      const ok = R.group ? R.group.admit() : workAdmit(renderer, rows * mult, R.owed); if (!ok) { R.owed = true; return null; } R.owed = false;
      const last = J.off + rows >= J.total; if (!(last && J.off === 0)) CULL_WORK.chunks++;
      const AT = !!R.group?.atomic && !!o.zeroSet; if (AT && J.off === 0) o.zeroSet(J.k ^ 1);   /* fix 5: an atomic group's runner keeps drawing its shown set until the group turns, so its count is never zeroed by the pass; the set it counts into is zeroed from the CPU before its first chunk (it is hidden then) */
      if (o.U.am) o.U.am.value = 0; o.U.off.value = J.off; o.U.hi.value = J.off + rows; o.U.zero.value = last && !AT ? J.off : 0xffffffff; J.pass.count = rows; if (o.U.base) o.U.base.value = (J.k ^ 1) * (o.half ?? 0);   /* the set this pass counts writes its own half of the list */ if (o.setOf) o.setOf(J.k ^ 1);   /* the page list: the half is the range's own, the set picks it */
      const P = J.pend = { rows, last, before: cullRuns(renderer, J.pass), shown: false };
      /* carpet-blink: the draw turns to the counted set at the dispatch (ONRUN, above), never here; a renderer that cannot tell runs (cullRuns null) turns it in settle, as before */
      if (last && P.before !== null && !R.group?.atomic) ONRUN.set(J.pass, () => { if (R.dead || J.pend !== P) return; P.shown = true; R.shows++; R.shownAt = J.at; o.show(J.k ^ 1); });
      return J.pass;
    },
    /** true when the pending dispatch ran */
    settle() {
      const J = R.job, P = J?.pend; if (!P) return false; J.pend = null; ONRUN.delete(J.pass); const after = cullRuns(renderer, J.pass), ran = after === null || after > P.before;
      if (!ran) { CULL_WORK.notRan++; o.U.zero.value = 0xffffffff; if (J.off === 0) R.job = null; return false; }   /* not encoded: the draw never turned; a stale late dispatch of it zeroes nothing */
      CULL_WORK.ran++; J.off += P.rows; if (P.last) { if (R.group?.atomic) { R.ready = J.k; R.readyAt = J.at; R.job = null; R.commits++; R.lastNo = J.no; R.group.tryPublish(); return true; } R.parity = J.k; if (!P.shown) { R.shows++; R.shownAt = J.at; o.show(J.k ^ 1); } R.job = null; R.commits++; R.lastNo = J.no; } return true;
    },
    halt() { R.dead = true; if (R.job) ONRUN.delete(R.job.pass); R.job = null; R.ready = null; R.group?.tryPublish?.(); },
    /** rows a hand-out: CULL_WORK.chunk, or the runner's share of an atomic group's ceiling (fix 5: the group's chunks together never pass CULL_WORK.limit) */
    per(mult) { const c = R.share > 0 ? Math.min(CULL_WORK.chunk, R.share) : CULL_WORK.chunk; return Math.max(64, Math.floor(c / mult / 64) * 64); },
  };
  return R;
}
/*
 * ONE ADMISSION FOR THE CULLS OF ONE THING. A carpet's member, its lower level (the
 * light rung) and its card each had their own cull, admitted one by one under the page's work ceiling: past the room, one rung counted with this frame's camera while the other drew last frame's, so a
 * row crossing the swap was in neither rung for a frame (or in both). A group is admitted ONCE a drawn frame, before any of its culls runs (group.frame(camera), carpet.js update), for the sum of what
 * the culls that WILL dispatch this frame need (wants(camera): a count under way, or a view that is not resting; an idle cull is not charged): all of them count in this frame or none does (each draws
 * its last complete set). It is never split, and the ceiling is never passed by a force:
 * - a group that fits (cost <= the ceiling) is admitted by the ordinary rule, owed groups first;
 * -
 * - a group owed CULL_GROUP.patience frames in a row, or one bigger than the ceiling, CLAIMS the next drawn frame (one claim a frame, the longest owed group wins it, so starving groups take frames in turn, never in
 * lockstep); in a claimed frame every other cull is refused until the claimant has run, so it runs alone and first: a group that fits is charged inside the ceiling, a bigger one is the only work of
 * that frame (nothing else is admitted after it). A claim lasts one drawn frame (a claimant that does not run frees it).
 * cullGroup(renderer, [cull | batch, ...]) -> group { frame(camera), owedFrames, cost }   (batched members are skipped: their batch is the one runner)
 */
export const CULL_GROUP = (REG.group ??= { patience: 4, admitted: 0, deferred: 0, claims: 0, alone: 0, charged: 0 }); Object.assign(CULL_GROUP, { share: 0.5, readyWait: 240, unready: 0, unreadyRan: 0, tooBig: 0, published: 0, ...CULL_GROUP });
const madeNow = (renderer, node) => passMade(renderer, node) === true;   /* a pipeline made for an older version of the node is not made */
/** fix 5: is a compute pass's pipeline made on this renderer (three's _pipelines, the backend's pipeline)? Known and still building: no. A renderer that cannot tell, or a pass never dispatched: yes (as before) */
export function passReady(renderer, node) { const P = renderer?._pipelines; if (!node || !P?.get) return true; const q = computePartner(node); if (q) return madeNow(renderer, node) && madeNow(renderer, q);   /* a PAIRED pass is ready only when it and its partner are made (current version): nostall runs a pass only once its partner has a pipeline, and a pass is only built when dispatched */ if (P.has && !P.has(node)) return true;   /* never dispatched yet: unknown (its first dispatch starts the build) */ return madeNow(renderer, node); }
let WARMFAIL = new WeakMap(); const WARMING = new WeakSet(), WARM_TRIES = 3, WARM_EPOCH = { n: 0 };   /* WARM_EPOCH: bumped by a rebind or device change, which clears every failed count (they compare to it) */   /* a compile that keeps failing is a FAILED pass (passFailed), never retried every frame and never forced past */
export const passFailed = (node) => (WARMFAIL.get(node) ?? 0) >= WARM_TRIES;
export const clearWarmFails = () => { WARM_EPOCH.n++; WARMFAIL = new WeakMap(); forgetAllLost(); };
/*
 * ask for a pass's pipeline and stay until it is known what became of it. A rejected compile counts one try
 * (WARM_TRIES: failed); one that does not answer costs one try, and once failed is asked for again now and then (again: it owes the cover nothing). A failed pass is NAMED; one that comes after all is taken back. A
 * rejection under a lost or replaced device is the device's, not the pass's. An entry three already has is only watched: its pipeline is on its way
 */
const warmPass = (renderer, node, name = 'plants', again = false) => { const owes = again ? null : name;
  if (!node || WARMING.has(node) || (passFailed(node) && !again) || typeof renderer?.compileComputeAsync !== 'function') return; WARMING.add(node); const dev = renderer.backend?.device ?? null, ep = WARM_EPOCH.n; watchLoss(dev);
  const bad = (n) => { if (ep !== WARM_EPOCH.n || (dev && LOST.has(dev)) || (dev && renderer.backend?.device !== dev)) return; WARMFAIL.set(node, (WARMFAIL.get(node) ?? 0) + n); if (passFailed(node)) nameLost(node, renderer, name, () => WARMFAIL.delete(node), () => warmPass(renderer, node, name, true)); };
  let ask; try { ask = Promise.resolve(passAsked(renderer, node) ? null : renderer.compileComputeAsync(node)); } catch { bad(1); WARMING.delete(node); return; }
  let threw = false; const end = ask.catch(() => { threw = true; stopWatch(node, owes); bad(1); WARMING.delete(node); });
  whenMade(renderer, node, { name: owes }).then(async (v) => { if (v === 'unknown') await end; if (threw) return; if (v === 'failed') bad(WARM_TRIES); else if (v === 'silent') bad(1);   /* no answer is not a refusal: it keeps its tries */ WARMING.delete(node); });
};
export function cullGroup(renderer, culls) {
  const runners = [...new Set(culls.map((c) => c?.runner).filter(Boolean))], nameOf = new Map(culls.filter((c) => c?.runner).map((c) => [c.runner, c.name]));
  /*
 * - THE CEILING HOLDS: the old escape (a group bigger than the ceiling ran alone in its claimed frame, past it) is gone. A group of twin runners (each counts into a hidden half) is ATOMIC: its
 * runners share the ceiling (share: rows a hand-out, together within CULL_WORK.limit), count in chunks over frames, and turn together once every one has finished (tryPublish), so no rung draws
 * another epoch than its neighbours. carpet.js makes a carpet's culls twin when their one-dispatch total could pass the ceiling (cullTwinFor), so a group of one-list culls always fits.
 * - ONE EPOCH A FRAME: before any runner of a group dispatches, every live runner's next pass must be ready on the GPU (its pipeline made: a pass nostall would skip). One that is not: none of them
 * runs this frame (each keeps its last complete set), the slow ones are warmed (compileComputeAsync), and after CULL_GROUP.readyWait frames the group runs anyway (counted: unreadyRan)
 */
  const G = { runners, at: NaN, ok: false, owed: false, owedFrames: 0, cost: 0, unready: 0, atomic: runners.length > 1 && runners.every((r) => r.twin),
    tryPublish() { if (!G.atomic) return false; const live = runners.filter((r) => !r.dead); if (live.some((r) => r.job)) return false; let n = 0; for (const r of live) if (r.publish()) n++; if (n) CULL_GROUP.published++; return n > 0; },
    /** the one admission of this drawn frame (a cull run outside carpet.js's frame() admits the group at its first hand-out, every live runner counted) */
    frame(camera = null) {
      const f = frameNow(renderer) ?? 0; if (f === G.at) return G.ok; G.at = f;
      if (G.atomic) { for (const r of runners) if (!r.dead && r.job?.pend) r.settle(); G.tryPublish(); }   /* every runner's last hand-out settled first, so the group turns before any of them begins (one epoch for all) */
      const live = runners.filter((r) => !r.dead && (camera == null || r.wants(camera)));
      if (G.atomic) { const per = Math.max(64, Math.floor((CULL_WORK.limit * CULL_GROUP.share) / Math.max(1, live.length) / 64) * 64);   /* an atomic group takes at most share of a frame's ceiling, so other groups and culls run beside it */ for (const r of runners) r.share = per; }
      const cost = live.reduce((t, r) => t + r.need(), 0); G.cost = cost;
      const w = workOf(renderer), mine = w.claim === G;
      if (!live.length) { G.ok = true; if (mine) w.claimDone = true; return G.ok; }
      if (live.length > 1 || live.some((r) => computePartner(r.nextPass()))) { const slow = live.filter((r) => !passReady(renderer, r.nextPass())); const gone = slow.filter((r) => passFailed(r.nextPass()) || passFailed(computePartner(r.nextPass()))); G.failed = gone.length > 0;   /* explicit failed state: the pair's pipeline will not come (named by warmPass) */ if (gone.length && (G.atomic || gone.length === live.length)) { CULL_GROUP.failed = (CULL_GROUP.failed ?? 0) + 1; G.ok = false; return G.ok; }   /* one rung that cannot be counted leaves the others drawing (its own pass is skipped by nostall); an atomic group turns together or not at all */ if (slow.length > gone.length && G.unready < CULL_GROUP.readyWait) { G.unready++; CULL_GROUP.unready++; for (const r of slow) { const np = r.nextPass(), nm = nameOf.get(r) ?? 'plants'; warmPass(renderer, np, nm); warmPass(renderer, computePartner(np), nm); }   /* the pass and its pair: a pair is only usable together */ G.ok = false; return G.ok; } if (slow.length > gone.length) CULL_GROUP.unreadyRan++; G.unready = 0; }
      let ok;
      if (cost > CULL_WORK.limit) { ok = false; CULL_GROUP.tooBig++; }   /* never past the ceiling (a group of one-list culls this big is made twin: carpet.js cullTwinFor) */
      else ok = workAdmit(renderer, cost, G.owed || mine, G);
      if (mine) w.claimDone = true;
      G.ok = ok; if (ok) { G.owed = false; G.owedFrames = 0; CULL_GROUP.admitted++; CULL_GROUP.charged += cost; }
      else { G.owed = true; G.owedFrames++; CULL_GROUP.deferred++; if (G.owedFrames >= CULL_GROUP.patience && cost <= CULL_WORK.limit && w.claim !== G && (!w.nextClaim || G.owedFrames > w.nextClaim.owedFrames)) { w.nextClaim = G; CULL_GROUP.claims++; }   /* the longest owed takes the next frame */ }
      return G.ok;
    },
    admit() { return G.at === (frameNow(renderer) ?? 0) ? G.ok : G.frame(null); },
    rebind(r) { clearWarmFails(); renderer = r; G.at = NaN; G.ok = false; G.owed = false; G.owedFrames = 0; G.unready = 0; } };
  for (const r of runners) r.group = G;
  return G;
}
/** the pool's culler (createPool calls it before its sweeps are made); null when culling is off at load or the pool cannot have one */
export function createCull(pool) {
  const { THREE, TSL, env } = pool, renderer = env?.renderer;
  if (offAtLoad() || !pool.U || !renderer?.compute || !THREE.IndirectStorageBufferAttribute) return null;
  const { uniform } = TSL, v4 = () => uniform(new THREE.Vector4()), lod = pool.lod;
  const U = { planes: [v4(), v4(), v4(), v4(), v4(), v4()], cam: uniform(new THREE.Vector3()), on: uniform(1), dist: uniform(1), near: uniform(lod.near), far: uniform(lod.far), min: uniform(lod.min), guard: uniform(0.012) };
  const fr = new THREE.Frustum(), m = new THREE.Matrix4(), sweeps = [], RUN = [], BEF = []; markRuns(renderer);
  const c = { U, sweeps, renderer, pool, parity: 0, cpuMs: 0, calls: 0,
    /** f: this strand's share (0..1) from its own distance, never above its proxy's (prY); the same expression in the cull pass and the vertex program */
    share(root, prY) {
      const { float, length, min, clamp, step, mix } = TSL, d = length(TSL.nodeObject(root).sub(U.cam)).toVar('cd'), ss = (a, b, x) => { const t = clamp(x.sub(a).div(TSL.nodeObject(b).sub(a)), 0, 1); return t.mul(t).mul(float(3).sub(t.mul(2))); };
      const inside = float(1).sub(float(1).sub(U.min).mul(ss(U.near, U.far, d))), beyond = U.min.mul(float(1).sub(ss(U.far, U.far.mul(1.3), d)));
      const p = TSL.nodeObject(prY); return mix(p, min(p, mix(inside, beyond, step(U.far, d))), U.dist);
    },
    /** the width factor of a kept strand (it replaces the proxy's 1 / sqrt(share)): its fade inside the hand-over band times the coverage compensation */
    width(root, prY, rank, prZ) {
      const { float, max, min, clamp, sqrt, mix } = TSL, f = c.share(root, prY).toVar('cf'), band = max(f.mul(0.15).mul(min(float(1), float(1).sub(f).mul(6))), 1e-4).toVar('cb');
      const w = clamp(f.sub(rank).div(band), 0, 1).div(sqrt(max(f.sub(band.mul(0.5)), 0.2)));
      return mix(TSL.nodeObject(prZ), w, U.on);
    },
    /** one sweep: its compact list, its indirect arguments and its cull pass; o = { sel, rep, geo, kind, u, st, SEL, tr, mesh: set later } */
    sweep(o) {
      const { sel, rep, geo } = o, total = sel.length * rep, idx = geo.index.count, S1 = pool.S1;
      const fillPk = (pk) => { for (let i = 0; i < total; i++) pk[i] = sel[Math.floor(i / rep)] * rep + (i % rep); };      // packed (strand, copy): the vertex program needs no selection list
      // two sets of draw arguments, used in turn: a frame's pass counts into one and zeroes the other (drawn the frame before), so no reset dispatch is needed;
      // before any pass the sweep draws every instance from the second set (count = all, the list in its packed order)
      const visA = lazyList(THREE, total, fillPk); leanSoon(renderer, visA); const indA = new THREE.IndirectStorageBufferAttribute(new Uint32Array([idx, 0, 0, 0, 0]), 1), indB = new THREE.IndirectStorageBufferAttribute(new Uint32Array([idx, START_ALL() ? total : 0, 0, 0, 0]), 1);
      const { Fn, If, Loop, storage, instanceIndex, float, uint, min, max, length, dot, atomicAdd, atomicStore, step } = TSL;
      // NAMED BUFFERS: three names an unnamed buffer NodeBuffer_<node id>, so two passes that differ only in WHICH buffers they use wrote different WGSL and each paid its own pipeline compile (seconds each on this PC). Named by role, the two parities of a pass (and, in createPointCull, every member's pass in a carpet and across carpets) are one program, compiled once.
      const VISw = storage(visA, 'uint', total).setName('cullListBuf'), VISr = storage(visA, 'uint', total).toReadOnly().setName('cullListReadBuf'), cnt = (a) => storage(a, 'uint', 5).toAtomic().setName('cullCountBuf'), zero = (a) => storage(a, 'uint', 5).toAtomic().setName('cullZeroBuf'), SELr = storage(new THREE.StorageBufferAttribute(Uint32Array.from(sel), 1), 'uint', sel.length).toReadOnly().setName('cullSelBuf');
      const uTot = uniform(total), uRep = uniform(rep), u = o.u, kind = o.kind, st = o.st;
      const passOf = (CNT, ZERO) => Fn(() => {
        const i = instanceIndex.toVar('ci');
        If(i.equal(uint(0)), () => { atomicStore(ZERO.element(1), uint(0)); });
        If(i.lessThan(uTot.toUint()), () => {
          const sid = SELr.element(i.div(uRep.toUint())).toVar('cs'), so = sid.mul(pool.S_SD), A = pool.SD.element(so), B = pool.SD.element(so.add(1)), C = pool.SD.element(so.add(2)), D = pool.SD.element(so.add(3));
          const pr = pool.PRX.element(C.x.toUint().mul(2)).toVar('cp'), base = sid.mul(S1).toVar('cbase'), root = pool.STR.element(base.mul(2)).xyz.toVar('croot');
          const live = float(B.w.lessThan(c.share(root, pr.y))).mul(float(pr.x.greaterThan(0.004))).toVar('clive');
          const lo = root.toVar('clo'), hi = root.toVar('chi'), rw = float(0).toVar('crw');
          Loop(S1, ({ i: k }) => { const q = pool.STR.element(base.add(k.toUint()).mul(2)).xyz; lo.assign(min(lo, q)); hi.assign(max(hi, q)); if (st.widthFromRest) rw.assign(max(rw, pool.RST.element(base.add(k.toUint())).w)); });
          const ctr = lo.add(hi).mul(0.5).toVar('cctr'), comp = float(1 / Math.sqrt(Math.max(0.2, 1e-3)));
          let wpad;                                                                         // the widest the sweep can be around its line (generous: a strand cut at the screen edge would show)
          if (kind === 'pillow') { const rho = length(ctr.xz.sub(D.xy)).add(length(hi.sub(lo)).mul(0.5)); wpad = rho.mul(Math.PI).div(max(C.w, 1)).mul(u.cover).mul(float(1).add(u.depth)); }
          else if (kind === 'card') wpad = u.cardSize.mul(1.3 * 1.6 * 1.25);
          else { const r = st.widthFromRest ? rw.mul(u.cover) : o.tr?.unit ? u.cover.mul(2) : u.r0.mul(float(1).add(u.swell.abs())).add(u.bulb.abs()); wpad = r.mul(A.w.abs()).mul(comp).mul(float(1).add(u.fuseSwell.abs())).mul(float(1).add(u.pulseAmp.abs())).mul(float(1).add(u.ribDepth.abs())).mul(1.5); }
          const rad = length(hi.sub(lo)).mul(0.5).add(wpad).add(0.05).add(length(ctr.sub(U.cam)).mul(U.guard)).toVar('crad');
          let vis = float(1); for (const P of U.planes) vis = vis.mul(step(rad.negate(), dot(P.xyz, ctr).add(P.w)));
          const keep = mix1(live.mul(vis), U.on);
          If(keep.greaterThan(0.5), () => { const slot = uint(0).toVar('cslot'); slotAdd(atomicAdd, CNT.element(1), uint(1), slot); capSlot(TSL, slot, uTot.toUint(), () => { VISw.element(slot).assign(pk0(sid, i, uRep)); }, () => { TSL.atomicSub(CNT.element(1), uint(1)); }); });
        });
      })().compute(total);
      function mix1(x, on) { return x.mul(on).add(float(1).sub(on)); }                    // off: keep every instance (same draw path), on: the test
      function pk0(sid, i, r) { return sid.mul(r.toUint()).add(i.mod(r.toUint())); }
      const s = { total, idx, ind: [indA, indB], visA, geo, mesh: null, pass: [passOf(cnt(indA), zero(indB)), passOf(cnt(indB), zero(indA))] };
      s.parity = 0; sweeps.push(s); pairCompute(s.pass[0], s.pass[1]); geo.setIndirect(indB);
      return { s, iid: () => VISr.element(instanceIndex), width: (sidN, pr, rank) => c.width(pool.STR.element(TSL.nodeObject(sidN).mul(S1).mul(2)).xyz, pr.y, rank, pr.z) };
    },
    /** each frame, after the camera is placed and before the render (pool.update calls it) */
    frame(camera) {
      leanTick(); if (c.dead || !camera || !sweeps.length) return;
      camera.updateMatrixWorld(); m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(m, camera.coordinateSystem ?? THREE.WebGLCoordinateSystem, revOf(camera));
      fr.planes.forEach((p, k) => U.planes[k].value.set(p.normal.x, p.normal.y, p.normal.z, p.constant)); U.cam.value.setFromMatrixPosition(camera.matrixWorld); U.on.value = REG.on ? 1 : 0;
      U.dist.value = REG.dist === false ? 0 : 1;
      /* each sweep runs the pass of its own parity (pass p counts into set p and zeroes the other) and turns its parity and its draw only when that pass really ran */
      const t0 = performance.now(); RUN.length = sweeps.length; BEF.length = sweeps.length; for (let j = 0; j < sweeps.length; j++) { RUN[j] = sweeps[j].pass[sweeps[j].parity]; BEF[j] = cullRuns(renderer, RUN[j]); }
      renderer.compute(RUN); for (let j = 0; j < sweeps.length; j++) { const s = sweeps[j], a = cullRuns(renderer, RUN[j]); if (a === null || a > BEF[j]) { s.parity ^= 1; s.geo.indirect = s.ind[s.parity ^ 1]; } }
      const ms = performance.now() - t0; c.n = (c.n ?? 0) + 1; if (c.n <= 2) c.firstMs = (c.firstMs ?? 0) + Math.round(ms); else { c.cpuMs += ms; c.calls++; }      // the first two build the two passes
    },
    dispose() { c.dead = true; REG.culls.delete(c); },
  };
  REG.culls.add(c);
  return c;
}

/**
 * The same culling for particles and small flocks (ambient life, ambient.js): one point per instance instead of a strand. Once a frame one compute pass keeps the instances that are
 * alive (size > 0), inside the view (a sphere of `radius` metres times their size, plus the guard band) and within their distance share (1 inside near, min at far, 0 by 1.3 x far,
 * a hashed rank per instance, so the far ones thin out evenly), writes their ids into a compact list and their number into the indirect draw arguments of `geo`, which is drawn with
 * drawIndexedIndirect. The two argument sets alternate as above (no reset dispatch). Registered with the pools, so window.__recipeCull.set(false) and .stats() cover it too.
 *   const pc = createPointCull(env, { count, pos: (i) => vec3, size: (i) => float, radius, near, far, min, geo, name });   mesh.material.positionNode reads pc.iid() (the instance's id)
 *   each frame: const k = pc.prepare(camera) (the planes, the argument swap; returns the pass), then renderer.compute([...yourKernels, k]) once for everything
 */
export function createPointCull(env, o) {
  installAttrDedupe(env.renderer);   // one upload per dynamic attribute per frame, attr-dedupe.js
  const { THREE, TSL } = env; let renderer = env.renderer; const n = Math.max(1, o.count | 0), geo = o.geo, idx = geo.index.count, HZ = o.occlusion === true || globalThis.__speedFlags?.hiz === true || /[?&]hiz=1(&|$)/.test(globalThis.location?.search ?? '') ? sharedHiz(THREE, TSL) : null;   // OFF by default: ?hiz=1 to test; SPEEDPROFILE: or the scene's speed profile (sdk/src/speed/profile.js, globalThis.__speedFlags.hiz)
  const fillIds = (a) => { for (let i = 0; i < a.length; i++) a[i] = i; return a; };
  const { uniform, Fn, If, storage, instanceIndex, float, uint, length, dot, atomicAdd, atomicStore, step, clamp, mix, hash } = TSL, v4 = () => uniform(new THREE.Vector4());
  /*
 * THE FALLBACK IS CAPPED, COARSE AND OWNED. At most CULL_FALLBACK.cap rows draw, spread
 * evenly over the n (every stride-th row: a coarse field over every cell, not the first cap rows), from a list this cull holds and retires at dispose
 */
  if (offAtLoad() || !renderer?.compute || !THREE.IndirectStorageBufferAttribute) { const m = Math.max(1, Math.min(n, CULL_FALLBACK.cap)), ids = new Uint32Array(m); for (let i = 0; i < m; i++) ids[i] = m === n ? i : Math.floor((i * n) / m);
    const OWNf = { name: (o.name ?? 'points') + ' fallback' }, A = holdAttr(new THREE.StorageBufferAttribute(ids, 1), OWNf), VIS = storage(A, 'uint', m).toReadOnly(); geo.instanceCount = m; CULL_FALLBACK.made++; CULL_FALLBACK.rows += m;
    return { iid: () => VIS.element(instanceIndex), list: VIS, counts: null, n, fallbackRows: m, prepare: () => null, frame() {}, rebind(r) { renderer = r; }, dispose() { CULL_FALLBACK.rows -= m; return retireAttrs(renderer ?? null, OWNf, [A]); }, culled: false, fallback: true }; }
  if (o.batch && !HZ) { const bm = o.batch.take(o); if (bm) return bm; }   // a slot in the carpet's one pass (createCullBatch)
  const U = { planes: [v4(), v4(), v4(), v4(), v4(), v4()], cam: uniform(new THREE.Vector3()), on: uniform(1), near: uniform(o.near ?? 1e5), far: uniform(o.far ?? 2e5), min: uniform(o.min ?? 1), guard: uniform(0.012), radius: uniform(o.radius ?? 0.5) };
  /*
 * o.listCount, the list's own length when fewer can be kept than are swept (a member of a mix gets
 * its share of the rows); the pass still sweeps all n, and a keep past the list is dropped (capSlot), never written past it
 */
  const ln = Math.max(1, Math.min(n, (o.listCount | 0) || n)), twin = n > CULL_WORK.chunk || o.twin === true, half = twin ? ln : 0, LL = ln + half;   /* o.twin (fix 5): a cull of an atomic group (carpet.js cullTwinFor) */   /* audit-review-fix 3: a count that can be chunked has a list per set */
  /*
 * o.listSpace { attr, total, join(meta) }, THE PAGE LIST (carpet.js ?carpetstore=1): no list of its own; the cull writes and the draw reads its range of the one shared list,
 * [base, base + len), placed and re-split by the store (carpet-store.js createListSpace). Its two halves (twin) are floor(len / 2) each; a keep past its cap is dropped (capHard); a range that moves
 * zeroes both count words on the GPU and re-counts (apply). Off (no listSpace): exactly as before
 */
  const SH = o.listSpace ?? null, LR = SH ? { base: uniform(0, 'uint'), cap: uniform(0, 'uint'), half: uniform(0, 'uint'), set: uniform(0, 'uint'), dst: uniform(0, 'uint'), len: 0, shown: 1 } : null;   /* dst: where the SHOWN count's ids start, set with the count (show), so a moved range draws its old ids until its new count shows */
  const OWN = { name: o.name ?? 'points' }, LKEY = 'list|' + LL, got = SH ? null : takeParked(renderer, LKEY, OWN)?.[0] ?? null, visA = SH ? SH.attr : holdAttr(lazyList(THREE, LL, (a) => { for (let i = 0; i < a.length; i++) a[i] = i % ln; return a; }, got), OWN); if (!got && !SH) leanSoon(renderer, visA); const indA = new THREE.IndirectStorageBufferAttribute(new Uint32Array([idx, 0, 0, 0, 0]), 1), indB = new THREE.IndirectStorageBufferAttribute(new Uint32Array([idx, START_ALL() && !SH ? ln : 0, 0, 0, 0]), 1);
  const VL = SH ? SH.total : LL, VISw = storage(visA, 'uint', VL).setName('cullListBuf'), VISr = storage(visA, 'uint', VL).toReadOnly().setName('cullListReadBuf'), uL = uniform(ln), cnt = (a) => storage(a, 'uint', 5).toAtomic().setName('cullCountBuf'), zero = (a) => storage(a, 'uint', 5).toAtomic().setName('cullZeroBuf'), CU = { off: uniform(0, 'uint'), hi: uniform(n, 'uint'), zero: uniform(0, 'uint'), base: uniform(0, 'uint'), ...apUniforms(uniform) }, DS = uniform(SH ? 0 : half, 'uint');   /* DS: where the shown set's list starts (indB, set 1, is shown first) */   // named by role, and the count a uniform: one program for every pass of this shape (above)
  const keepAt = SH ? (slot, i, undo) => capHard(TSL, slot, LR.cap, () => { VISw.element(LR.base.add(LR.set.mul(LR.half)).add(slot)).assign(i); }, undo) : (slot, i, undo) => capSlot(TSL, slot, uL.toUint(), () => { VISw.element(slot.add(CU.base)).assign(i); }, undo);
  const readAt = SH ? (i) => VISr.element(LR.dst.add(i)) : (i) => VISr.element(TSL.nodeObject(i).add(DS));
  const ss = (a, b, x) => { const t = clamp(x.sub(a).div(TSL.nodeObject(b).sub(a)), 0, 1); return t.mul(t).mul(float(3).sub(t.mul(2))); };
  const passOf = (CNT, ZERO) => Fn(() => {
    const i = apRow(TSL, CU, instanceIndex).toVar('pi');   /* the chunk's rows [off, hi); the other set is zeroed by the first row of the last chunk. or the appended ranges' rows (CU.am) */
    If(i.equal(CU.zero), () => { atomicStore(ZERO.element(1), uint(0)); });
    If(i.lessThan(CU.hi), () => {
      const p = TSL.vec3(o.pos(i)).toVar('pp'), s = float(o.size(i)).toVar('ps'), d = length(p.sub(U.cam)).toVar('pd'), rad = U.radius.mul(s).add(d.mul(U.guard)).add(0.02);
      let vis = float(1); for (const P of U.planes) vis = vis.mul(step(rad.negate(), dot(P.xyz, p).add(P.w)));
      const inside = float(1).sub(float(1).sub(U.min).mul(ss(U.near, U.far, d))), beyond = U.min.mul(float(1).sub(ss(U.far, U.far.mul(1.3), d))), share = mix(inside, beyond, step(U.far, d));
      /* o.keep(i, p, d, s) -> 0 or 1 replaces the distance share (a share by the instance's own size on screen, never by distance alone) */
      const live = float(s.greaterThan(1e-4)).mul(o.keep ? float(o.keep(i, p, d, s)) : float(hash(i.add(911)).lessThan(share))), seen = HZ ? vis.mul(float(1).sub(HZ.occluded(p, rad))) : vis, keep = live.mul(seen).mul(U.on).add(float(1).sub(U.on).mul(float(s.greaterThan(1e-4))));   // seen: in the frustum and not behind the shared depth pyramid
      If(keep.greaterThan(0.5), () => { const slot = uint(0).toVar('pslot'); slotAdd(atomicAdd, CNT.element(1), uint(1), slot); keepAt(slot, i, () => { TSL.atomicSub(CNT.element(1), uint(1)); }); });
    });
  })().compute(n);
  /*
 * o.idleRest, the frames a still
 * view rests when its owner touches the cull on every change that moves what it keeps (carpet.js: its uniforms and growth field, checked each frame); then a backstop recount, one cull of the page a
 * frame, so the culls of a page never refresh together. With the depth pyramid on (occlusion moves with the scene) idleSkip stays the rest
 */
  const restN = HZ || !(o.idleRest > 0) ? Math.max(0, o.idleSkip | 0) : o.idleRest | 0,
    idle = Math.max(0, o.idleSkip | 0), last = new Float64Array(32), fr = new THREE.Frustum(), m = new THREE.Matrix4(), sweep = { total: ln, idx, ind: [indA, indB], visA, geo, mesh: o.mesh ?? null, pass: [passOf(cnt(indA), zero(indB)), passOf(cnt(indB), zero(indA))] };
  pairCompute(sweep.pass[0], sweep.pass[1]); geo.setIndirect(indB); geo.instanceCount = ln;
  markRuns(renderer); const rowsOf = () => Math.max(1, Math.min(n, typeof o.rows === 'function' ? Math.ceil(+o.rows() || 0) : n));   /* o.rows: the occupied rows (carpet.js); every row past them is zero */
  /* carpet-blink: the idle test without side effects (prepare and the group's admission ask the same question) */
  const resting = (camera, any = false) => { if (!idle || !camera) return false; const e = camera.matrixWorld.elements, p = camera.projectionMatrix.elements; let same = !c.touched && c.n > 2 && U.on.value === (REG.on ? 1 : 0); for (let k = 0; same && k < 16; k++) if (e[k] !== last[k] || p[k] !== last[16 + k]) same = false;
    if (same && !any && c.skipped >= restN) { if (restN === idle) return false; const f = frameNow(renderer) ?? 0; if (REG.restAt === f && REG.restBy !== c) return true; REG.restAt = f; REG.restBy = c; return false; }   /* the backstop after a long rest: one cull of the page a frame */
    return same; };
  const RN = countRunner(renderer, { twin, zeroSet: (j) => zeroCount([sweep.ind[j]], 0), pass: () => sweep.pass, U: CU, half, mult: () => 1, rows: rowsOf, resting: (cam) => resting(cam), setOf: SH ? (k) => { LR.set.value = k; } : null, show: (j) => { geo.indirect = sweep.ind[j]; if (SH) { LR.shown = j; DS.value = j * LR.half.value; LR.dst.value = LR.base.value + j * LR.half.value; LR.drawn = true; LU?.settle?.(); } else DS.value = j * half; } });
  /*
 * A PAIR IS BUILT TOGETHER. nostall (nscompute, on) runs a paired pass only once its
 * partner's pipeline is ready, and builds only the passes it is asked to run. A cull whose first pass never ran never asks for the second, so neither ever runs (carpets warm both parities in
 * carpet-warm.js; a cull nobody warms, the far points, waited forever). Every pass of the sweep not yet made is warmed here (compileComputeAsync), at most WARM_TRIES hand-outs, never every frame
 */
  /* warmed = made. "three has an entry" counted before, so a pass whose pipeline failed or was still on its way was let go as done; now it stays cold until it is made, or has failed and is named (warmPass) */
  const COLD_TRIES = 6, warmCold = () => { if (passMade(renderer, sweep.pass[0]) === null || c.warmTries >= COLD_TRIES) { c.cold = false; return; } let k = 0; for (const q of sweep.pass) if (!madeNow(renderer, q) && !passFailed(q)) { k++; if (!WARMING.has(q)) { c.warmTries++; c.warms++; warmPass(renderer, q, c.name); } } c.cold = k > 0; };
  const CNTS = [indA, indB];   /* a reader of the list or the counts (tip-lights) holds them: they are never freed under it */
  const readList = twin || SH ? { element: (i) => readAt(i) } : VISr;   /* tip-lights reads list.element(i): the shown set's half */
  /* the page list: this cull's range user; apply moves it (only between counts: canMove), base + len checked by the store */
  /* fix 7: a one-list cull (not twin) keeps drawing its shown count from its old range after a move (keepShown: the list space holds that range until show() settles it); a twin cull zeroes its counts as before */
  const LU = SH ? SH.join({ ...(o.listMeta ?? {}), max: ln, twin, keepShown: () => keepsShown(twin, LR.drawn), unhold: () => { zeroCount([indA, indB], 0); LR.dst.value = LR.base.value + LR.shown * LR.half.value; }, canMove: () => !RN.dead && !RN.job, apply(base, len) { const h = twin ? Math.floor(len / 2) : 0; LR.len = len; LR.base.value = base; LR.half.value = h; LR.cap.value = twin ? h : len; if (zeroesOnMove(twin, !!LU?.hold)) { DS.value = LR.shown * h; LR.dst.value = base + LR.shown * h; zeroCount([indA, indB], 0); } c.touched = true; c.moves = (c.moves ?? 0) + 1; } }) : null;
  const c = { U, sweeps: [sweep], renderer, get parity() { return RN.parity; }, runner: RN, cpuMs: 0, calls: 0, name: o.name ?? 'points', culled: true, touched: true, skipped: 0, skips: 0, cold: true, warmTries: 0, warms: 0, touch() { c.touched = true; },
    /* the count pass's uniforms (cull-append-parity-test reads each dispatch's rows) */
    get countU() { return CU; },
    /* rows [off, off + rows) were added where none were; counted on their own when the view rests, else (or past CULL_APPEND.max ranges, or append off) a whole recount */
    added(off, rows) { if (!(rows > 0)) return; if (!CULL_APPEND.on || c.touched || !idle) { c.touched = true; return; } const q = (c.apq ??= []); if (q.length >= CULL_APPEND.max) { q.length = 0; c.touched = true; CULL_APPEND.whole++; return; } q.push([off | 0, rows | 0]); },
    /** the page list: this cull's range { base, len, half, cap, twin } (null off the page list) */
    get listRange() { return SH ? { base: LR.base.value, len: LR.len, half: LR.half.value, cap: LR.cap.value, dst: LR.dst.value, twin, shown: LR.shown, set: LR.set.value, user: LU } : null; },
    iid: SH ? () => readAt(instanceIndex) : () => VISr.element(instanceIndex.add(DS)), get list() { holdAttr(visA, READER); return readList; }, listBase: DS, twin, get counts() { holdAttr(indA, READER); holdAttr(indB, READER); return CNTS; }, get drawn() { return geo.indirect; },   /* the kept list and its count, for lights riding what is drawn (sdk/src/light/tip-lights.js) */
    set mesh(x) { sweep.mesh = x; },
    /** the planes and the argument swap for this frame; returns the pass to run before the draw (in one renderer.compute with the caller's own kernels) */
    prepare(camera) {
      leanTick(); if (RN.dead || !camera) return null; camera.updateMatrixWorld(); if (c.cold) warmCold();
      if (RN.job?.pend && !RN.settle()) c.touched = true;   /* the last hand-out, run or not (a caller that runs it in its own renderer.compute, ambient.js) */
      RN.appendSettle(c.apq);
      if (c.apq?.length) { if (c.touched || !idle || !resting(camera, true)) c.apq.length = 0; else { const k = RN.appendIssue(c.apq); if (k === 'whole') { c.apq.length = 0; c.touched = true; CULL_APPEND.whole++; } else if (k) { c.appending = true; return k; } else return null; } }   /* an added range, counted on its own while the view rests (a whole count covers it otherwise) */
      if (RN.job) { const k = RN.issue(); if (!k) { c.touched = true; return null; } c.n = (c.n ?? 0) + 1; return k; }   /* a count in chunks, or one that waited for room: on, with the planes it started with */
      /* o.idleSkip = n: a still camera over unchanged instances keeps the last pass's list for up to n frames (touch() says the instances changed). The draw keeps the argument set the last pass counted into. */
      if (idle) { const e = camera.matrixWorld.elements, p = camera.projectionMatrix.elements; if (resting(camera)) { c.skipped++; c.skips++; return null; } for (let k = 0; k < 16; k++) { last[k] = e[k]; last[16 + k] = p[k]; } c.touched = false; c.skipped = 0; }
      m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(m, camera.coordinateSystem ?? THREE.WebGLCoordinateSystem, revOf(camera));
      fr.planes.forEach((p, k) => U.planes[k].value.set(p.normal.x, p.normal.y, p.normal.z, p.constant)); U.cam.value.setFromMatrixPosition(camera.matrixWorld); U.on.value = REG.on ? 1 : 0;
      if (c.apq) c.apq.length = 0;   /* a whole count covers every added range */
      RN.begin(rowsOf()); const k = RN.issue(); if (!k) { c.touched = true; return null; } c.n = (c.n ?? 0) + 1; return k;   /* the parity and the draw turn in settle, once the pass ran */
    },
    frame(camera) { c.appending = false; const k = c.prepare(camera); if (k) { renderer.compute(k); if (c.appending) { c.appending = false; RN.appendSettle(c.apq); return; } if (!RN.settle()) c.touched = true; } },   /* an append has nothing to settle: no set turns */
    /** no dispatch from now on (a carpet leaving the scene, before anything is let go) */
    halt() { RN.halt(); },
    /* its own list made on the device zeroed (a split first use: no full array uploaded); its count is 0 until its first count shows */
    makeDirect() { return SH ? true : directAttr(renderer, visA); },
    /* the same cull on a new renderer; its lists and counts are made again there (zero counts: nothing drawn until its first count shows) */
    rebind(r) { clearWarmFails(); renderer = r; c.renderer = r; c.cold = true; c.warmTries = 0; RN.rebind(r); for (const a of SH ? [indA, indB] : [visA, indA, indB]) reviveAttr(r, a); if (SH) { LR.drawn = false; LR.dst.value = LR.base.value + LR.shown * LR.half.value; } c.touched = true; },
    dispose() { RN.halt(); REG.culls.delete(c); for (const p of sweep.pass) { forgetLost(p); p?.dispose?.(); } if (SH) { LU.leave(); return retireAttrs(renderer, OWN, [indA, indB]); } return Promise.all([retireAttrs(renderer, OWN, [visA], LKEY), retireAttrs(renderer, OWN, [indA, indB])]); },   /* the page list: the range goes back, the shared list stays */   /* the promise of both outcomes (carpet.retired) */   /* let go after the GPU is past them; the list parked for the next cull of its length */   /* the kernels and storage buffers go with the cull */
  };
  /* this cull's shown list holds every row it has been told of (no count under way or waiting, nothing added still to count, not woken): carpet.js ready() reads it */
  RN.idleShown = () => !RN.dead && !RN.job && RN.ready == null && RN.shows > 0 && !c.touched && !(c.apq?.length);
  REG.culls.add(c);
  return c;
}

/*
 * ONE compute dispatch a frame for ALL the point culls of a carpet (every member's near mesh, its lower level and its card rung),
 * where each used to be its own renderer.compute (a carpet of 8 members, a lower level each and cards: 20 to 30 dispatches, each its own bind group and kernel; Sea - Island has 25 carpets and the forest floors).
 * Members take a slot (take, called by createPointCull with o.batch): the kept lists of all members live in ONE buffer (member m owns [m * count, (m + 1) * count)), the draw arguments in ONE indirect buffer
 * (member m owns the five words at m * 5, drawn with geometry.setIndirect(buffer, m * 20)), two sets used in turn exactly as above. The kernel runs the members' own pos and size expressions one after the other
 * for the same row, so every member keeps what it kept before. Switches row "Carpets cull in one pass" (?cullbatch=1, off until measured on the card).
 * Limits: members must share count; a late or surplus member (and a page with the Hi-Z on) falls back to its own pass. Not exposed on a batched member: list and counts (sdk/src/light/tip-lights.js reads them; Inbox line).
 * const batch = createCullBatch(env, { members, count, idleSkip });  members: createPointCull(env, { ..., batch });  each frame: batch.frame(camera) once (a member's own frame() does nothing)
 */
export const CULL_BATCH_ON = () => /[?&]cullbatch=1(&|$)/.test(globalThis.location?.search ?? '') || globalThis.__cullBatch === 1;
export function createCullBatch(env, o) {
  const { THREE, TSL } = env; let renderer = env.renderer; const M = Math.max(1, o.members | 0), n = Math.max(1, o.count | 0);
  if (offAtLoad() || !CULL_BATCH_ON() || !renderer?.compute || !THREE.IndirectStorageBufferAttribute) return null;
  const { uniform, Fn, If, storage, instanceIndex, float, uint, length, dot, atomicAdd, atomicStore, step, clamp, mix, hash } = TSL, v4 = () => uniform(new THREE.Vector4());
  const twin = M * n > CULL_WORK.chunk, half = twin ? M * n : 0, LL = M * n + half;   /* audit-review-fix 3: a batch whose count can be chunked has a list per set */
  /* o.listSpace, the page list (as createPointCull): each member its own range of the one shared list, its own halves and cap, its counts zeroed when its range moves */
  const SH = o.listSpace ?? null, VL = SH ? SH.total : LL;
  const OWN = { name: o.name ?? 'carpet' }, LKEY = 'list|' + LL, got = SH ? null : takeParked(renderer, LKEY, OWN)?.[0] ?? null, visA = SH ? SH.attr : holdAttr(lazyList(THREE, LL, (ids) => { for (let k = 0; k < LL; k++) ids[k] = k % n; }, got), OWN); if (!got && !SH) leanSoon(renderer, visA); const indA = new THREE.IndirectStorageBufferAttribute(new Uint32Array(M * 5), 1), indB = new THREE.IndirectStorageBufferAttribute(new Uint32Array(M * 5), 1);
  const U = { planes: [v4(), v4(), v4(), v4(), v4(), v4()], cam: uniform(new THREE.Vector3()), on: uniform(1), guard: uniform(0.012) };
  const members = [], idle = Math.max(0, o.idleSkip | 0), last = new Float64Array(32), fr = new THREE.Frustum(), mx = new THREE.Matrix4();
  const b = { U, sweeps: [], renderer, cpuMs: 0, calls: 0, n: 0, name: o.name ?? 'carpet', batch: true, touched: true, skipped: 0, skips: 0, pass: [], built: false, members, count: n, ind: [indA, indB], visA };
  const ss = (a, bb, x) => { const t = clamp(x.sub(a).div(TSL.nodeObject(bb).sub(a)), 0, 1); return t.mul(t).mul(float(3).sub(t.mul(2))); };
  const CU = { off: uniform(0, 'uint'), hi: uniform(n, 'uint'), zero: uniform(0, 'uint'), base: uniform(0, 'uint'), set: uniform(0, 'uint') }, DS = uniform(half, 'uint'); markRuns(renderer); b.twin = twin; b.listBase = DS; let SHOWN = 1;
  const bResting = (camera) => { if (!idle || !camera) return false; const e = camera.matrixWorld.elements, p = camera.projectionMatrix.elements; let same = !b.touched && b.n > 2 && b.skipped < idle && U.on.value === (REG.on ? 1 : 0); for (let k = 0; same && k < 16; k++) if (e[k] !== last[k] || p[k] !== last[16 + k]) same = false; return same; };   /* carpet-blink: as the point cull's */
  const RN = b.runner = countRunner(renderer, { pass: () => b.pass, U: CU, half, mult: () => members.length, rows: () => rowsOf(), resting: (cam) => bResting(cam), setOf: SH ? (k) => { CU.set.value = k; } : null, show: (j) => { for (const s of b.sweeps) s.geo.indirect = s.ind[j]; DS.value = j * half; SHOWN = j; if (SH) for (const mem of members) { mem.DS.value = j * mem.LR.half.value; mem.LR.dst.value = mem.LR.base.value + j * mem.LR.half.value; mem.LR.drawn = true; mem.LU?.settle?.(); } } });
  Object.defineProperty(b, 'parity', { get() { return RN.parity; } });
  const rowsOf = () => Math.max(1, Math.min(n, typeof o.rows === 'function' ? Math.ceil(+o.rows() || 0) : n));
  /** the two passes (parity 0 counts into the first argument set and zeroes the second); built once, when the frame first runs (or kernels() asks), after every member is in */
  b.build = () => {
    if (b.built) return b.pass; b.built = true;
    const VISw = storage(visA, 'uint', VL).setName('cullListBuf'), cnt = (a) => storage(a, 'uint', M * 5).toAtomic().setName('cullCountBuf'), zero = (a) => storage(a, 'uint', M * 5).toAtomic().setName('cullZeroBuf'), uN = uniform(n);
    const passOf = (CNT, ZERO) => Fn(() => {
      const i = instanceIndex.add(CU.off).toVar('bi');   /* the chunk's rows [off, hi), every member; the other set zeroed by the last chunk's first row */
      If(i.equal(CU.zero), () => { members.forEach((mem, m) => { atomicStore(ZERO.element(m * 5 + 1), uint(0)); }); });
      If(i.lessThan(CU.hi), () => {
        const rank = hash(i.add(911)).toVar('brank');
        members.forEach((mem, m) => {
          const s = mem.s, p = TSL.vec3(s.pos(i)).toVar('bp' + m), sz = float(s.size(i)).toVar('bs' + m), d = length(p.sub(U.cam)).toVar('bd' + m), rad = mem.uR.mul(sz).add(d.mul(U.guard)).add(0.02);
          let vis = float(1); for (const P of U.planes) vis = vis.mul(step(rad.negate(), dot(P.xyz, p).add(P.w)));
          const inside = float(1).sub(float(1).sub(mem.uMin).mul(ss(mem.uNear, mem.uFar, d))), beyond = mem.uMin.mul(float(1).sub(ss(mem.uFar, mem.uFar.mul(1.3), d))), share = mix(inside, beyond, step(mem.uFar, d));
          const alive = float(sz.greaterThan(1e-4)), live = alive.mul(float(rank.lessThan(share))), keep = live.mul(vis).mul(U.on).add(float(1).sub(U.on).mul(alive));
          If(keep.greaterThan(0.5), () => { const slot = uint(0).toVar('bl' + m), undo = () => { TSL.atomicSub(CNT.element(m * 5 + 1), uint(1)); }; slotAdd(atomicAdd, CNT.element(m * 5 + 1), uint(1), slot);
            if (SH) capHard(TSL, slot, mem.LR.cap, () => { VISw.element(mem.LR.base.add(CU.set.mul(mem.LR.half)).add(slot)).assign(i); }, undo);
            else capSlot(TSL, slot, uN.toUint(), () => { VISw.element((m ? slot.add(uint(m * n)) : slot).add(CU.base)).assign(i); }, undo); });
        });
      });
    })().compute(n);
    b.pass = [passOf(cnt(indA), zero(indB)), passOf(cnt(indB), zero(indA))]; pairCompute(b.pass[0], b.pass[1]);
    return b.pass;
  };
  /** a member's slot, or null (full, built, other size): createPointCull then makes its own pass */
  b.take = (s) => {
    if (b.built || members.length >= M || (s.count | 0) !== n) return null;
    const m = members.length, geo = s.geo, idx = geo.index.count;
    for (const a of [indA, indB]) a.array[m * 5] = idx;
    indB.array[m * 5 + 1] = START_ALL() ? n : 0;
    const mem = { m, s, uR: uniform(s.radius ?? 0.5), uNear: uniform(s.near ?? 1e5), uFar: uniform(s.far ?? 2e5), uMin: uniform(s.min ?? 1) }; members.push(mem);
    if (SH) { const LR = mem.LR = { base: uniform(0, 'uint'), cap: uniform(0, 'uint'), half: uniform(0, 'uint'), dst: uniform(0, 'uint'), len: 0 }; mem.DS = uniform(0, 'uint');   /* dst: as the point cull's (fix 7) */
      mem.LU = SH.join({ ...(s.listMeta ?? {}), max: Math.max(1, Math.min(n, (s.listCount | 0) || n)), twin, keepShown: () => keepsShown(twin, LR.drawn), unhold: () => { zeroCount([indA, indB], m * 5); LR.dst.value = LR.base.value + SHOWN * LR.half.value; }, canMove: () => !RN.dead && !RN.job, apply(base, len) { const h = twin ? Math.floor(len / 2) : 0; LR.len = len; LR.base.value = base; LR.half.value = h; LR.cap.value = twin ? h : len; if (zeroesOnMove(twin, !!mem.LU?.hold)) { mem.DS.value = SHOWN * h; LR.dst.value = base + SHOWN * h; zeroCount([indA, indB], m * 5); } b.touched = true; b.moves = (b.moves ?? 0) + 1; } }); }
    const sweep = { total: n, idx, at: m * 5, geo, mesh: s.mesh ?? null, get pass() { return b.pass; }, ind: [indA, indB] };
    b.sweeps.push(sweep); geo.setIndirect(indB, m * 20); geo.instanceCount = n;
    const VISr = storage(visA, 'uint', VL).toReadOnly().setName('cullListReadBuf');
    return { U, sweeps: [sweep], renderer, name: s.name ?? 'points', culled: true, batched: true, batch: b, n, get touched() { return b.touched; }, touch() { b.touched = true; },
      get listRange() { return SH ? { base: mem.LR.base.value, len: mem.LR.len, half: mem.LR.half.value, cap: mem.LR.cap.value, dst: mem.LR.dst.value, twin, shown: SHOWN, set: CU.set.value, user: mem.LU } : null; },
      iid: SH ? () => VISr.element(mem.LR.dst.add(instanceIndex)) : () => VISr.element((m ? instanceIndex.add(uint(m * n)) : instanceIndex).add(DS)), set mesh(x) { sweep.mesh = x; }, get drawn() { return geo.indirect; }, prepare: () => null, frame() {}, dispose() {} };
  };
  /** once a frame, after the camera is placed: the planes, the argument swap and the one dispatch */
  b.frame = (camera) => {
    leanTick(); if (RN.dead || !camera || !members.length) return; camera.updateMatrixWorld(); b.build();
    const go = (k) => { if (!k) { b.touched = true; return; } const t0 = performance.now(); renderer.compute(k); if (!RN.settle()) b.touched = true; const ms = performance.now() - t0; b.n++; if (b.n <= 2) b.firstMs = (b.firstMs ?? 0) + Math.round(ms); else { b.cpuMs += ms; b.calls++; } };
    if (RN.job) { go(RN.issue()); return; }   /* a count in chunks, or one that waited for room: on, with the planes it started with */
    if (idle) { const e = camera.matrixWorld.elements, p = camera.projectionMatrix.elements; if (bResting(camera)) { b.skipped++; b.skips++; return; } for (let k = 0; k < 16; k++) { last[k] = e[k]; last[16 + k] = p[k]; } b.touched = false; b.skipped = 0; }
    mx.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(mx, camera.coordinateSystem ?? THREE.WebGLCoordinateSystem, revOf(camera));
    fr.planes.forEach((p, k) => U.planes[k].value.set(p.normal.x, p.normal.y, p.normal.z, p.constant)); U.cam.value.setFromMatrixPosition(camera.matrixWorld); U.on.value = REG.on ? 1 : 0;
    RN.begin(rowsOf()); go(RN.issue());   /* occupied rows x members under the page's budget; the parity and the draws turn only when it ran */
  };
  b.halt = () => RN.halt();
  /** the page list: each member's range { base, len, half, cap, twin, shown, set, user } (none off the page list) */
  b.listRanges = () => (SH ? members.map((mem) => ({ base: mem.LR.base.value, len: mem.LR.len, half: mem.LR.half.value, cap: mem.LR.cap.value, twin, shown: SHOWN, set: CU.set.value, user: mem.LU })) : []);
  b.makeDirect = () => (SH ? true : directAttr(renderer, visA));   /* fix 4: as the point cull's */
  b.rebind = (r) => { clearWarmFails(); renderer = r; b.renderer = r; RN.rebind(r); for (const a of SH ? [indA, indB] : [visA, indA, indB]) reviveAttr(r, a); if (SH) for (const mem of members) mem.LR.drawn = false; b.touched = true; };
  b.dispose = () => { RN.halt(); REG.culls.delete(b); for (const p of b.pass) { forgetLost(p); p?.dispose?.(); } if (SH) { for (const mem of members) mem.LU.leave(); return retireAttrs(renderer, OWN, [indA, indB]); } return Promise.all([retireAttrs(renderer, OWN, [visA], LKEY), retireAttrs(renderer, OWN, [indA, indB])]); };
  REG.culls.add(b);
  return b;
}

// The sweep culls above keep each pool's own buffers; this one holds EVERY registered kind's instances in one set of GPU buffers, so one pass a frame culls them all: 1. the frustum: the bound sphere against six planes, widened by shadowMargin; 2. the screen size px = 2r projScale / d x quality x budget bias: this ONE number drives every level for every kind; 3. occlusion: the sphere in LAST frame's view against a max-depth pyramid (a 512 x 256 Hi-Z of last frame's depth); anything not wholly on screen last frame is kept; 4. the level, with hysteresis (kept while inside the +-hyst band); 5. the fade state steps, the instance is appended to its (kind, level) list (and, while fading, to its previous level's); a full tier demotes it once to the next coarser level; 6. a tiny pass turns the counters into drawIndexedIndirect arguments and clears them. 7. the standard attributes per instance into `seen`: attention (how much the eye is on it: near and centred 1, behind or far 0), inView, the screen size and the lod code, read by any system on the GPU (lod.nodes.attention, lod.buffers.seen) or on the CPU (lod.readAttributes): Buffers are named by role. pos = P.xyz + pscale, quat = orient.xyz + kind in.w (-1 free), state = lod (bits 0-2) | lodPrev (3-5) | lodFade (8-15), visible = id (0-23) | fade (24-30) | outgoing (31), seen = attention, inView, screen size px, lod.
/* an indirect args array's index-count writer */
export const setArgsOf = (arr, attr) => (slot, indexCount) => { const at = slot * 5; if (arr[at] === indexCount && attr.version > 0) return; arr[at] = indexCount; attr.addUpdateRange(at, 1); attr.needsUpdate = true; };
export const KIND_ROWS = 8, LEVELS_MAX = 4, CODE_IMPOSTOR = 4, CODE_NONE = 5, CODE_UNSET = 7;
/* ?biasstep=1 keeps the budget bias as a step at the near switch (the old rule); by default it eases in (cullNode, and grove/trees.js gateRun) */
export const BIAS_STEP = (() => { try { return new URLSearchParams(globalThis.location?.search ?? '').get('biasstep') === '1'; } catch { return false; } })();
export const biasedPx = (px0, nearPx, bias) => BIAS_STEP ? (px0 >= nearPx && nearPx > 0 ? px0 : px0 * bias) : px0 * (bias + (1 - bias) * (nearPx > 0 ? Math.min(1, Math.max(0, px0 / nearPx)) : 0));
/** q.xyz stored, w rebuilt as +sqrt(1 - |xyz|^2) (q and -q are one rotation); the kind index lives in the freed .w */
export const quatOf = (TSL, qk) => TSL.vec4(qk.xyz, TSL.sqrt(TSL.max(TSL.float(0), TSL.float(1).sub(TSL.dot(qk.xyz, qk.xyz)))));
export const qrot = (TSL, q, v) => v.add(TSL.cross(q.xyz, TSL.cross(q.xyz, v).add(v.mul(q.w))).mul(2));
export const qrotInv = (TSL, q, v) => qrot(TSL, TSL.vec4(q.xyz.negate(), q.w), v);

export function createInstanceCuller({ THREE, TSL, renderer, capacity, maxKinds = 32, visibleCapacity, hiz = {} }) {
  installAttrDedupe(renderer);
  const { Fn, If, uniform, uniformArray, storage, float, int, uint, vec4, ivec2, max, min, clamp, select, length, smoothstep,
    dot, floor, ceil, log2, atomicAdd, atomicLoad, atomicStore, instanceIndex, textureLoad, Loop } = TSL;
  const cap = Math.ceil(capacity / 64) * 64, slotCount = maxKinds * LEVELS_MAX + 1, IMP = maxKinds * LEVELS_MAX, visCap = Math.ceil((visibleCapacity || cap * 3) / 64) * 64;
  const posArr = new Float32Array(cap * 4), quatArr = new Float32Array(cap * 4).fill(-1), kindArr = new Float32Array(maxKinds * KIND_ROWS * 4), argsArr = new Uint32Array(slotCount * 2 * 5);   /* a second set of draws, the same instances with another index count: a level's shadow drawn with the next level's triangles (lod-service.js shadowStep) */
  const posAttr = new THREE.StorageBufferAttribute(posArr, 4), quatAttr = new THREE.StorageBufferAttribute(quatArr, 4), kindAttr = new THREE.StorageBufferAttribute(kindArr, 4);
  const stateAttr = new THREE.StorageBufferAttribute(new Uint32Array(cap).fill(CODE_UNSET | (CODE_UNSET << 3) | (255 << 8)), 1);
  const visAttr = new THREE.StorageBufferAttribute(new Uint32Array(visCap), 1), counterAttr = new THREE.StorageBufferAttribute(new Uint32Array(Math.ceil(slotCount / 64) * 64), 1);
  const argsAttr = new THREE.IndirectStorageBufferAttribute(argsArr, 5), seenAttr = new THREE.StorageBufferAttribute(new Float32Array(cap * 4), 4);
  const pos = storage(posAttr, 'vec4', cap).setName('lodPosBuf'), quat = storage(quatAttr, 'vec4', cap).setName('lodOrientBuf'), kinds = storage(kindAttr, 'vec4', maxKinds * KIND_ROWS).setName('lodKindBuf');
  const state = storage(stateAttr, 'uint', cap).setName('lodStateBuf'), visible = storage(visAttr, 'uint', visCap).setName('lodVisibleBuf'), seen = storage(seenAttr, 'vec4', cap).setName('lodSeenBuf');
  const counters = storage(counterAttr, 'uint', counterAttr.count).toAtomic().setName('lodCountBuf'), args = storage(argsAttr, 'uint', slotCount * 2 * 5).setName('lodArgsBuf');
  const HZ = sharedHiz(THREE, TSL, renderer);   // the depth pyramid, shared with every point cull
  const U = {
    count: uniform(0, 'uint'), cam: uniform(new THREE.Vector3()), fwd: uniform(new THREE.Vector3(0, 0, -1)), projScale: uniform(1), quality: uniform(1), bias: uniform(1),
    hyst: uniform(0.12), fadeStep: uniform(16, 'uint'), margin: uniform(0), attnPx: uniform(240), cosEdge: uniform(0.6),
    planes: uniformArray([0, 1, 2, 3, 4, 5].map(() => new THREE.Vector4()), 'vec4'),
    lineSnap: uniform(0),   /* 1 for the frame the pull is raised at once: a line kind's copies change level with no cross-fade (both levels for a third of a second would pass the line again) */
    line: uniform(new THREE.Vector4(1, 0, 0, 1)),   /* the near plants' pull on line kinds: bias, fullPx, nearM, the card's bias */
    lineAll: uniform(1), lineBare: uniform(1),   /* a line kind whose card is not there (t.w -2: still to be baked, or refused; -1 never had one) keeps this share of its copies: 1 but high on the pull (level-budget.js bareShare) */
    force: uniform(-1, 'int'), solo: uniform(-1, 'int'), impBase: uniform(0, 'uint'), impCap: uniform(0, 'uint'), occlusion: uniform(1), frustum: uniform(1),
  };
  const codeAt = (px, t1, far, s, pc = px, pf = px) => {   /* pc: the size the card switch reads, pf: the size the far cut reads (a line kind's own, below) */
    let c = uint(0);
    c = select(px.lessThan(t1.x.mul(s)), uint(1), c); c = select(px.lessThan(t1.y.mul(s)), uint(2), c); c = select(px.lessThan(t1.z.mul(s)), uint(3), c);
    c = select(pc.lessThan(t1.w.mul(s)), uint(CODE_IMPOSTOR), c);
    return select(pf.lessThan(far.mul(s)), uint(CODE_NONE), c);
  };
  const cullNode = Fn(() => {
    const i = instanceIndex;
    If(i.lessThan(U.count), () => {
      const qk = quat.element(i).toVar();
      If(qk.w.greaterThanEqual(0), () => {
        const k = min(int(qk.w), int(maxKinds - 1)).toVar(), row = k.mul(KIND_ROWS).toVar(), ps = pos.element(i).toVar();   /* gb-stall-7: the kind row and the count slot never past the table */
        const b = kinds.element(row).toVar(), t = kinds.element(row.add(1)).toVar(), r2 = kinds.element(row.add(2)).toVar();
        const c = ps.xyz.add(qrot(TSL, quatOf(TSL, qk), b.xyz.mul(ps.w))).toVar(), rad = b.w.mul(ps.w).toVar();
        const toC = c.sub(U.cam).toVar(), dist = max(length(toC), float(0.001)).toVar();
        /* the budget's bias thins the mid and far tiers only, never the near band (a kind's first switch, or its impostor size when it has one level) */
        const px0 = rad.mul(2).mul(U.projScale).div(dist).mul(U.quality).toVar(), nearPx = select(t.x.greaterThan(0), t.x, t.w);
        /*
 * the step at the near switch (px0 -> px0 x bias) shrank a tree 3.3x at bias 0.3 (the forest
 * budget at 10 fps), past a forest's whole mid band (3x wide): near -> far card at once. The bias now eases in below the near switch (x mix(bias, 1, px0 / nearPx)), so the mid level is used.
 * ?biasstep=1 the old step (grove/trees.js gateRun copies the rule)
 */
        /*
 * A LINE KIND (the carpet cells' near plants) takes the pull solved on the CPU from where its copies stand (speed/level-budget.js linePx, the twin of these lines) in
 * place of the budget's bias: whole within nearM metres or at fullPx on screen, eased between, the card switch pulled less. Every other kind reads exactly what it read
 */
        const onLine = kinds.element(row.add(4)).z.greaterThan(0.5), LB = U.line, bsK = select(onLine, LB.x, U.bias).toVar(), cbK = select(onLine, LB.w, U.bias).toVar();
        const fullK = select(onLine, max(nearPx, LB.y.mul(max(kinds.element(row.add(5)).z, float(1)))), nearPx), wK = clamp(max(select(fullK.greaterThan(0), px0.div(max(fullK, float(0.001))), float(0)), select(onLine, LB.z.mul(1 + EASE).sub(dist).div(max(LB.z.mul(EASE), float(0.001))), float(0))), 0, 1).toVar();
        const px = (BIAS_STEP ? select(px0.greaterThanEqual(nearPx).and(nearPx.greaterThan(0)), px0, px0.mul(U.bias))
          : px0.mul(bsK.add(float(1).sub(bsK).mul(wK)))).toVar(), pc = (BIAS_STEP ? px : px0.mul(cbK.add(float(1).sub(cbK).mul(wK)))).toVar(), pf = select(onLine, px0.mul(U.bias), px).toVar();
        const inside = float(1).toVar();
        for (let p = 0; p < 6; p++) { const pl = U.planes.element(p); inside.mulAssign(select(dot(pl.xyz, c).add(pl.w).greaterThan(rad.add(U.margin).negate()), float(1), float(0))); }
        inside.assign(max(inside, float(1).sub(U.frustum)));
        inside.mulAssign(select(U.solo.lessThan(0).or(int(i).equal(U.solo)), float(1), float(0)));
        const occluded = select(inside.greaterThan(0.5).and(U.occlusion.greaterThan(0.5)), HZ.occluded(c, rad), float(0)).toVar();   // the shared depth pyramid (sharedHiz)
        const st = state.element(i).toVar(), cur = st.bitAnd(7).toVar(), prev = st.shiftRight(3).bitAnd(7).toVar(), prog = st.shiftRight(8).bitAnd(255).toVar();
        const cFine = codeAt(px, t, r2.x, select(onLine, float(1), float(1).sub(U.hyst)), pc, pf).toVar()   /* a line kind's copy steps down at its size and up 12 % past it: the band is on the light side, so what is drawn is never more than what was solved */, cCoarse = codeAt(px, t, r2.x, float(1).add(U.hyst), pc, pf).toVar(), cMid = codeAt(px, t, r2.x, float(1), pc, pf);
        const whole = onLine.and(kinds.element(row.add(5)).z.greaterThan(1.0001)), snapK = onLine.and(U.lineSnap.greaterThan(0.5)), target = select(cur.equal(CODE_UNSET).or(snapK), cMid, clamp(cur, cFine, cCoarse)).toVar();
        target.assign(select(onLine.and(t.w.lessThan(-1.5)).and(dist.greaterThan(BARE.nearM)).and(TSL.fract(float(i).mul(0.61803398875)).greaterThanEqual(U.lineBare.mul(max(px0.div(BARE.px), float(1))))), uint(CODE_NONE), target));   /* no card and no room on the line: thinned evenly (level-budget.js levelAt, rowHash) */
        target.assign(select(onLine.and(U.lineAll.lessThan(1)).and(TSL.fract(float(i).mul(0.61803398875)).greaterThanEqual(U.lineAll)), uint(CODE_NONE), target));   /* the last step of the pull is still over the line: every kind thinned to what fits */
        const levelCount = uint(r2.y), hasImp = r2.z.greaterThan(0.5);
        const forced = select(U.force.equal(CODE_IMPOSTOR), select(hasImp, uint(CODE_IMPOSTOR), levelCount.sub(1)), min(uint(max(U.force, int(0))), levelCount.sub(1)));
        target.assign(select(U.force.greaterThanEqual(0), forced, target));
        const shown = inside.mul(float(1).sub(occluded)).toVar();
        // attention (ATTRS): shown x how big on screen (px / attnPx, up to 1) x how centred (0.3 at the frame's corner, 1 dead ahead)
        const centred = smoothstep(U.cosEdge, float(1), dot(toC.div(dist), U.fwd));
        seen.element(i).assign(vec4(shown.mul(min(px.div(U.attnPx), float(1))).mul(centred.mul(0.7).add(0.3)), shown, px, float(target)));
        If(shown.lessThan(0.5), () => {
          state.element(i).assign(target.bitOr(target.shiftLeft(3)).bitOr(uint(255 << 8)));   // hidden: snap, so nothing fades in from a level chosen long ago
        }).Else(() => {
          If(cur.equal(CODE_UNSET).or(snapK), () => { cur.assign(target); prev.assign(target); prog.assign(255); })
            .ElseIf(target.notEqual(cur), () => {
              If(whole.and(min(cur, target).equal(uint(0))), () => { cur.assign(target); prev.assign(target); prog.assign(255); })   /* a line kind over 100,000 triangles takes and leaves its full mesh at once: for a third of a second both would be drawn */
                .ElseIf(target.equal(prev).and(prog.lessThan(255)), () => { prev.assign(cur); cur.assign(target); prog.assign(uint(255).sub(prog)); })   // back to the level fading out: reverse the fade
                .Else(() => { prev.assign(cur); cur.assign(target); prog.assign(0); });
            });
          prog.assign(min(prog.add(U.fadeStep), uint(255)));
          state.element(i).assign(cur.bitOr(prev.shiftLeft(3)).bitOr(prog.shiftLeft(8)));
          const emit = (code, fadeByte) => {
            const tryAppend = (cd, stored) => {
              const isImp = cd.equal(CODE_IMPOSTOR), lvRow = kinds.element(row.add(3).add(int(min(cd, uint(3)))));
              const slot = select(isImp, uint(IMP), uint(k).mul(LEVELS_MAX).add(cd)), base = select(isImp, U.impBase, uint(lvRow.x)), capS = select(isImp, U.impCap, uint(lvRow.y));
              const n = uint(0).toVar(); slotAdd(atomicAdd, counters.element(slot), uint(1), n);
              If(n.lessThan(capS).and(base.add(n).lessThan(uint(visCap))), () => { visible.element(base.add(n)).assign(i.bitOr(fadeByte.shiftLeft(24))); stored.assign(1); });   /* never a write past the list, whatever the layout says */
            };
            const stored = uint(0).toVar(); tryAppend(code, stored);
            If(stored.equal(0), () => {
              const next = select(code.add(1).lessThan(levelCount), code.add(1), select(hasImp, uint(CODE_IMPOSTOR), uint(CODE_NONE))).toVar();
              If(code.lessThan(CODE_IMPOSTOR).and(next.lessThan(CODE_NONE)), () => tryAppend(next, stored));
            });
          };
          If(cur.lessThan(CODE_NONE), () => emit(cur, prog.shiftRight(1)));
          If(prog.lessThan(255).and(prev.lessThan(CODE_NONE)).and(prev.notEqual(cur)), () => emit(prev, prog.shiftRight(1).bitOr(128)));
        });
      });
    });
  })().computeKernel([64]);
  const finalizeNode = Fn(() => {
    const s = instanceIndex;
    If(s.lessThan(uint(slotCount)), () => {
      const n = atomicLoad(counters.element(s)).toVar(), k = s.div(LEVELS_MAX), lv = s.mod(LEVELS_MAX);
      const capS = select(s.equal(uint(IMP)), U.impCap, uint(kinds.element(int(k.mul(KIND_ROWS).add(3).add(lv))).y));
      const nd = min(n, capS).toVar(); args.element(s.mul(5).add(1)).assign(nd); args.element(s.add(uint(slotCount)).mul(5).add(1)).assign(nd); atomicStore(counters.element(s), uint(0));
    });
  })().compute(Math.ceil(slotCount / 64) * 64);
  let depthTex = null, depthVP = null;
  let highWater = 0, hasPrev = false;
  const _m = new THREE.Matrix4(), _f = new THREE.Frustum(), prevVP = new THREE.Matrix4(), prevP = new THREE.Matrix4();
  // kind table rows k x KIND_ROWS + r: r0 bound centre + radius; r1 switch sizes T1 T2 T3 (px, -1 none) + impostor size; r2 far size px, level count, has impostor, impostor roughness;
  // r3..r6 per level: visible-list base, tier capacity, (r3.z) impostor atlas cell, (r4.z) 1 a line kind (the near plants' pull), (r5.z) its zone's factor (level-budget.js heavyOf); r7 the far colour (linear) + cover
  function writeKind(k, rows) { rows.forEach((r, j) => r && kindArr.set(r, (k * KIND_ROWS + j) * 4)); kindAttr.addUpdateRange(k * KIND_ROWS * 4, KIND_ROWS * 4); kindAttr.needsUpdate = true; }
  function writeInstances(start, n) { posAttr.addUpdateRange(start * 4, n * 4); posAttr.needsUpdate = true; quatAttr.addUpdateRange(start * 4, n * 4); quatAttr.needsUpdate = true; }   /* the high water is the allocator's alone (lod-service createRowRanges); a write after a remove raised it again and lost those rows */
  /*
 * one slot's index count is one word: written only when it changes, as a range of that word (the whole args array went up on every registration,
 * over the instance counts the cull pass writes on the GPU)
 */
  const setArgs = setArgsOf(argsArr, argsAttr);
  function setCamera(camera, { width, height, cullCamera = camera } = {}) {
    const cc = cullCamera; cc.updateMatrixWorld(); cc.matrixWorldInverse.copy(cc.matrixWorld).invert();
    _m.multiplyMatrices(cc.projectionMatrix, cc.matrixWorldInverse); _f.setFromProjectionMatrix(_m, THREE.WebGPUCoordinateSystem, revOf(cc));
    _f.planes.forEach((p, j) => U.planes.array[j].set(p.normal.x, p.normal.y, p.normal.z, p.constant));
    U.cam.value.setFromMatrixPosition(cc.matrixWorld); cc.getWorldDirection(U.fwd.value);
    const half = THREE.MathUtils.degToRad(cc.fov ?? 50) / 2; U.projScale.value = height / (2 * Math.tan(half));
    U.cosEdge.value = Math.cos(Math.atan(Math.tan(half) * Math.hypot(1, cc.aspect ?? width / Math.max(1, height))));   // the frame's corner, as the cosine off the view axis
    if (depthVP === 'prev') depthVP = hasPrev ? { vp: prevVP.clone(), p: prevP.clone() } : null;   // the host's scene depth is last frame's: test with last frame's matrices
    prevVP.copy(_m); prevP.copy(cc.projectionMatrix); hasPrev = true;
  }
  function buildPyramid() { if (depthTex && depthVP?.vp) HZ.build(renderer, depthTex, depthVP.vp, depthVP.p); depthTex = null; }
  const dispatch = () => Math.max(64, Math.ceil(highWater / 64) * 64);
  return {
    cap, maxKinds, slotCount, IMP, visCap, U, KIND_ROWS,
    buffers: { pos, quat, kinds, state, visible, args, pyr: HZ.pyr, seen, posAttr, quatAttr, kindAttr, stateAttr, visAttr, argsAttr, counterAttr, seenAttr },
    posArr, quatArr, kindArr, argsArr, writeKind, writeInstances, setArgs, setCamera, buildPyramid,
    run() { buildPyramid(); renderer.compute(cullNode, dispatch()); renderer.compute(finalizeNode); },
    cullOnly() { renderer.compute(cullNode, dispatch()); renderer.compute(finalizeNode); },
    /** a depth texture for this frame's pyramid: when = 'prev' (the host scene depth, last frame) or { vp, p } (the matrices it was drawn with) */
    setDepth(tex, when = 'prev') { if (tex) { depthTex = tex; depthVP = when; } },
    cut() { hasPrev = false; },
    get highWater() { return highWater; }, set highWater(v) { highWater = v; },
    hiz: HZ, nodes: { cullNode, finalizeNode },
  };
}
/*
 * SCREEN-SPACE ERROR on the GPU: a level's geometric error errM (metres) at view distance
 * dist, in pixels; pxPerRad = viewport height / (2 tan(fov / 2)). For a cull or LOD kernel that switches on error beside size: keep the level while sseNode(...) <= tolerance.
 */
export const sseNode = (TSL, errM, dist, pxPerRad) => TSL.float(errM).mul(pxPerRad).div(TSL.max(TSL.float(dist), TSL.float(1e-4)));
