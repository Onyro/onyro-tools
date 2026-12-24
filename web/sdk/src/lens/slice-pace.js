// slice-pace.js. Whatever starts at the page's rest is spread in slices: at most SLICE_MAX objects (so about that many new pipelines) per compile, then the page is given frames until it is calm again. The GPU process compiles each new pipeline once and a submit that meets a burst of them waits (diag-1: one submit blocked 1634 ms with 28 ms of GPU work, after ten lens-night-twin / neon / holo pipelines in two seconds). Pure, no three.js. capBatch(batch, dtMs) -> the next slice size (aims at about 6 ms of work a slice, inside SLICE_MIN.. SLICE_MAX) calm({ raf, now, limit, need, cap }) -> ms waited: resolves after `need` frames in a row within `limit` ms of each other, or after `cap` ms
export const SLICE_MAX = 10, SLICE_MIN = 4, CALM_MS = 60, CALM_NEED = 3, CALM_CAP_MS = 2500;
export const capBatch = (batch, dtMs) => Math.max(SLICE_MIN, Math.min(SLICE_MAX, Math.round(batch * 6 / Math.max(1, dtMs))));
export async function calm({ raf, now = () => performance.now(), limit = CALM_MS, need = CALM_NEED, cap = CALM_CAP_MS } = {}) {
  let last = now(), ok = 0; const t0 = last; while (ok < need && now() - t0 < cap) { await raf(); const t = now(), d = t - last; last = t; ok = d <= limit ? ok + 1 : 0; } return now() - t0;
}
/** the page's own frame wait: a frame, or 50 ms where frames are paused */
export const pageRaf = () => new Promise((r) => { let done = false; const go = () => { if (!done) { done = true; r(); } }; if (typeof requestAnimationFrame === 'function') requestAnimationFrame(go); setTimeout(go, 50); });

/** THE PACED WARM (over.js warm, the non-nostall path): the objects are compiled in slices that hold at most matMax NEW materials (an object whose material an earlier slice already made rides along, so 1000 objects sharing 3 materials are one slice)
 *  (the old 6 ms rule, `batch` objects a slice, applies only while a pick waits). Between slices: one tick, and, only for the background prewarm, calm frames (3 frames in a row). When a pick is waiting (pickWaiting()) the slices are the old
 *  ones and only a tick lies between them, so a pick never waits on the calm: the warm in progress speeds up the moment one asks.
 *  list [objects]; matOf(o) -> the material (identity); compile(slice) async; tick() async; calm() async -> { slices, objects, ticks, calms, maxMats } */
export async function pacedWarm({ list, matOf, compile, tick, calm, pickWaiting = () => false, now = () => performance.now(), matMax = SLICE_MAX, batch0 = 48 }) {
  const seen = new Set(), out = { slices: 0, objects: 0, ticks: 0, calms: 0, maxMats: 0, maxObjects: 0 }; let i = 0, batch = batch0;
  while (i < list.length) {
    const waiting = pickWaiting(); let j = i, fresh = 0; const local = new Set();
    while (j < list.length && !(waiting && j - i >= batch)) { const m = matOf(list[j]); if (!seen.has(m) && !local.has(m)) { if (!waiting && fresh >= matMax) break; local.add(m); fresh++; } j++; }
    if (j === i) { local.add(matOf(list[i])); fresh = 1; j = i + 1; } const part = list.slice(i, j); for (const m of local) seen.add(m); i = j;
    const t0 = now(); await compile(part); const dt = now() - t0; batch = Math.max(8, Math.min(1024, Math.round(batch * 6 / Math.max(1, dt))));
    out.slices++; out.objects += part.length; out.maxMats = Math.max(out.maxMats, fresh); out.maxObjects = Math.max(out.maxObjects, part.length);
    await tick(); out.ticks++; if (i < list.length && !pickWaiting()) { await calm(); out.calms++; }
  }
  return out;
}

/*
 * ONE MATERIAL A CALL, STARTED THROUGH THE ONE PIPELINE BUDGET: the compile of `obj` (one material's stand-ins) is a queued start of nostall's pipeBudget
 * (weight 1, its existing enqueue API), so a warm never starts its compiles outside the budget; the target and MRT are set only around the call and put back at once. Without a budget (node, a page with no nostall) it starts now.
 * opts { target, mrt (undefined: the MRT is left as it is), name, alive() (false: the compile is not started, it rejects 'gone') } -> Promise (the compile)
 * r187's compileAsync AWAITS drawingPipeline.prepareAsync (the meshlet pipeline's is async) BEFORE it reads the target and MRT, so a target set and put back around the
 * call was already gone: every compile here went to the idle target (a different program from the one drawn). Now the pipeline's prepare is awaited FIRST, then the target and MRT are set and compileAsync runs with
 * a prepare that returns nothing, so it reads them synchronously. And the meshlet pipeline is swapped for its plain base for the call: compileAsync projects through renderer.drawingPipeline into the LIVE scene's render
 * list, and the meshlet pipeline's finishRenderList ran _drawBatches on the live record with this compile's target size (updateView could dispose its culling and every batch). A stand-in is never a meshlet object, so
 * its program is the same.
 */
const PLAIN = new WeakMap();
const plainOf = (P) => { if (!P || typeof P.finishRenderList !== 'function') return null; const B = Object.getPrototypeOf(Object.getPrototypeOf(P))?.constructor; if (!B || B === Object || P.constructor === B || typeof B.prototype?.project !== 'function') return null; let p = PLAIN.get(P); if (!p) { try { p = new B(); } catch (e) { return null; } PLAIN.set(P, p); } return p; };
/*
 * - NOTHING LEAKS: r187 queues each object as a work item whose state snapshots the target and MRT at the call (outputRenderTarget, outputMRT) and _finishPreCompile puts THOSE back after every item and
 * before every yield, after this function's synchronous finally: the renderer stayed on the scene pass's target. The items made by this call now carry the page's own target and MRT as their output
 * (one wrap of _createObjectPipeline for the synchronous part of the call), so between items and after the compile the renderer is where the page left it; the item itself still builds for opts.target
 * (r187 begins the first item INSIDE the call: the target is put back here only when no item is open, else by that item's own finish).
 * - ONE COMPILE AT A TIME: r187 keeps ONE _precompilationState;
 * Every call here waits for the previous one to settle (a promise chain), whoever made it.
 */
/* the lock and its busy count live on globalThis, so every copy of this module (sdk/ and web/) shares ONE lock (as trees.js ONE_STATE) */
const CL = (globalThis[Symbol.for('lens.compileLock.state')] ??= { LOCK: Promise.resolve(), BUSY: 0 });
/* the lock has a deadline like every other warm: a holder that has not settled in timeoutMs (30 s) frees it, counted (lockTimeouts) and named (last); its own promise still settles when it does */
export const LOCKSTATS = { timeoutMs: 30000, lockTimeouts: 0, last: null };
try { globalThis.__compileLock = LOCKSTATS; } catch (e) { /* no global */ }
export const compileLock = () => CL.LOCK;
/*
 * r187 keeps ONE _precompilationState, so ANY two overlapping renderer.compileAsync calls break it, not only budgetedCompile users. compile-guard's wrapped
 * compileAsync queues every plain call through this same lock (lockedCompile): one at a time, the same timeoutMs deadline. An idle lock runs the call at once, synchronously (a caller that sets state around the sync call keeps working).
 * RE_ENTER marks the renderer while budgetedCompile (the holder) makes its own call, so the wrapped function does not wait for the lock its caller holds
 */
export const RE_ENTER = Symbol.for('lens.compileLockHeld');
export function lockedCompile(call, name = 'compile') {
  const idle = CL.BUSY === 0; CL.BUSY++; const prev = CL.LOCK; let free; CL.LOCK = new Promise((r) => { free = r; }); let freed = false, tm = 0;
  const done = () => { if (freed) return; freed = true; CL.BUSY--; clearTimeout(tm); free(); };
  const arm = () => { tm = setTimeout(() => { if (freed) return; LOCKSTATS.lockTimeouts++; LOCKSTATS.last = name; console.warn('[compile lock] freed after ' + LOCKSTATS.timeoutMs + ' ms: ' + name); done(); }, LOCKSTATS.timeoutMs); };
  if (idle) { arm(); let q; try { q = call(); } catch (e) { done(); throw e; } return Promise.resolve(q).then((v) => { done(); return v; }, (e) => { done(); throw e; }); }
  return new Promise((res, rej) => { prev.then(() => { arm(); let q; try { q = call(); } catch (e) { done(); rej(e); return; } Promise.resolve(q).then((v) => { done(); res(v); }, (e) => { done(); rej(e); }); }); });
}
/*
 * with the lock held to the compile's END, every holder kept it through its GPU pipeline compile, so the hook's 126 warms, the '-still' prebuilds and the kind stage queued behind
 * each other: r187's _precompilationState is open only while a compile's ITEMS are processed (begun, node-built, their
 * pipelines asked for); after its last item the compile only waits for pipelines. So the lock is FREED when the call's last item has asked for its pipelines (three's Pipelines.getForRender inside that
 * item, wrapped once per renderer), or when the compile settles, or at the deadline, whichever first. LOCKSTATS.early counts the early frees
 */
const ITEM = new WeakMap(), HOOKED = new WeakSet();
function hookPipes(R) { const P = R?._pipelines; if (!P || HOOKED.has(P) || typeof P.getForRender !== 'function') return; HOOKED.add(P); const g = P.getForRender;
  P.getForRender = function (...a) { const r = g.apply(this, a); const it = R._precompilationState?.item, f = it ? ITEM.get(it) : null; if (f) { ITEM.delete(it); try { f(); } catch (e) { /* the lock's own */ } } return r; }; }
export function budgetedCompile(R, obj, cam, scene, opts = {}) {
  const NS = R?.[Symbol.for('lens.nostall')] ?? null, PB = NS?.pipeBudget ?? null, setMrt = 'mrt' in opts;
  return new Promise((res, rej) => {
    const run = (release = () => {}) => { if (opts.alive && !opts.alive()) return Promise.reject(new Error('gone before the compile')); hookPipes(R); const mine = []; let left = 0; let pr; const P = R.drawingPipeline ?? null, plain = opts.plain === false ? null : plainOf(P), old = R.getRenderTarget?.() ?? null, m0 = R.getMRT?.() ?? null, ownPrep = !!P && Object.prototype.hasOwnProperty.call(P, 'prepareAsync'), prep = P?.prepareAsync;
      const ownCop = Object.prototype.hasOwnProperty.call(R, '_createObjectPipeline'), cop = R._createObjectPipeline;
      const lg0 = R.lighting, lgSwap = !!opts.lighting && 'lighting' in R;   /* round 12e: r187's compileAsync reads the renderer's Lighting only in its synchronous start (the render list and its lightsNode); the node programs are built later, item by item, with scheduler yields: so the swap lives from here to the end of THIS call, restored before the first await */
      try { if (lgSwap) R.lighting = opts.lighting; R.setRenderTarget?.(opts.target ?? null); if (setMrt) R.setMRT?.(opts.mrt ?? null); if (P && typeof prep === 'function') P.prepareAsync = () => undefined; if (plain) R.drawingPipeline = plain;
        if (typeof cop === 'function') R._createObjectPipeline = function (...a) { const r = cop.apply(this, a), L = this._compilationPromises, it = L?.[L.length - 1], st = it?.precompilationState; if (st) { st.outputRenderTarget = old; st.outputMRT = m0; } if (it) { mine.push(it); left++; ITEM.set(it, () => { if (--left === 0) queueMicrotask(() => { LOCKSTATS.early = (LOCKSTATS.early ?? 0) + 1; release(); }); }); } return r; };
        R[RE_ENTER] = true; try { pr = opts.wrap ? opts.wrap(() => R.compileAsync(obj, cam, scene)) : R.compileAsync(obj, cam, scene); } finally { R[RE_ENTER] = false; } if (!mine.length) queueMicrotask(release); }
      catch (e) { return Promise.reject(e); }
      finally { if (lgSwap) R.lighting = lg0; if (typeof cop === 'function') { if (ownCop) R._createObjectPipeline = cop; else delete R._createObjectPipeline; } if (plain) R.drawingPipeline = P; if (P && typeof prep === 'function') { if (ownPrep) P.prepareAsync = prep; else delete P.prepareAsync; } if (!R._precompilationState) { R.setRenderTarget?.(old); R.setMRT?.(m0); } }   /* an item r187 already began inside the call (its first node build) keeps its target: its own _finishPreCompile puts the page's back (the output patched above) */
      return Promise.resolve(pr); };
    const go = (release) => { const P = R.drawingPipeline ?? null; let pre; try { pre = P?.prepareAsync?.(obj, cam); } catch (e) { return Promise.reject(e); } return pre && typeof pre.then === 'function' ? pre.then(() => run(release)) : run(release); };
    const start = () => { const prev = CL.LOCK, nm = String(opts.name ?? 'paint compile').split(' ')[0] + ' ' + (String(opts.name ?? '').split(' ')[1] ?? ''), tq = performance.now(); let free; CL.LOCK = new Promise((r) => { free = r; }); let freed = false, tm = 0, th = 0; CL.BUSY++; LOCKSTATS.queued = (LOCKSTATS.queued ?? 0) + 1;
      const done = () => { if (freed) return; freed = true; CL.BUSY--; clearTimeout(tm); free(); if (LOCKSTATS.holderAt === th) { LOCKSTATS.holder = null; LOCKSTATS.holderAt = null; } const h = performance.now() - th, B = (LOCKSTATS.by ??= {}), e = (B[nm] ??= { n: 0, holdMs: 0, waitMs: 0, maxHold: 0 }); e.holdMs += h; e.maxHold = Math.max(e.maxHold, Math.round(h)); };   /* paint-install: the lock by caller: count, hold and wait ms, the longest hold */
      prev.then(() => { th = performance.now(); LOCKSTATS.queued = Math.max(0, LOCKSTATS.queued - 1); if (!freed) { LOCKSTATS.holder = nm; LOCKSTATS.holderAt = th; }   /* gb-stall-12: who holds the lock and since when (the rig's stage) */ { const B = (LOCKSTATS.by ??= {}), e = (B[nm] ??= { n: 0, holdMs: 0, waitMs: 0, maxHold: 0 }); e.n++; e.waitMs += th - tq; } tm = setTimeout(() => { if (freed) return; LOCKSTATS.lockTimeouts++; LOCKSTATS.last = String(opts.name ?? 'paint compile'); console.warn('[compile lock] freed after ' + LOCKSTATS.timeoutMs + ' ms: ' + LOCKSTATS.last); done(); }, LOCKSTATS.timeoutMs); LOCKSTATS.active = (LOCKSTATS.active ?? 0) + 1; const tok = {}; (LOCKSTATS.flying ??= new Map()).set(tok, { name: nm, at: th }); const out = () => { LOCKSTATS.flying.delete(tok); LOCKSTATS.active = Math.max(0, LOCKSTATS.active - 1); }; let q; try { q = go(done); } catch (e) { q = Promise.reject(e); } q.then((v) => { done(); out(); res(v); }, (e) => { done(); out(); rej(e); });   /* LOCKSTATS.active: background compiles in flight */ }); };
    let queued = false; try { queued = !!PB?.enqueue?.(start, { weight: 1, name: opts.name ?? 'paint compile' }); } catch (e) { queued = false; }
    if (!queued) start();
  });
}
/** the renderer's render pipelines by cache key (three r187 Pipelines.caches): pipelineKeys(R) before a bake, newPipelines(R, before) after it (the bake's assert: 0) */
export const pipelineKeys = (R) => new Set(R?._pipelines?.caches?.keys?.() ?? []);
export function newPipelines(R, before) { let n = 0; for (const k of R?._pipelines?.caches?.keys?.() ?? []) if (!before.has(k)) n++; return n; }
/** compile a list one item a call with a drawn frame between (audit item 3): compileOne(item) async, drawn() async; returns the number of calls */
export async function compileEach(items, { compileOne, drawn }) { let n = 0; for (const it of items) { if (n) await drawn(); await compileOne(it); n++; } return n; }
