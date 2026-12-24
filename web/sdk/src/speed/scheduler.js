// THE ONE SCHEDULER MODULE: load-sched.js and slice.js's runner are folded in. Three clocks, one file: createScheduler (the per-frame queue, below), createLoadSched / loadSched / calm (the load-time slicer: a long build in ms slices that let the page draw) and sliceRun (a generator stepped for a budget between frames). Each keeps its own behaviour; a fix to how work is sliced lands here. a slice that UPLOADS waits on bytes, not on the clock: loadSched.upload(name, bytes, device) takes its turn in the one per-device ledger (gpu-admit.js turnWork), so every slicer and worker on the page shares one streaming budget a frame (HEADROOM.submitWork.frameMs of upload on the tier). The clock slice (breathe) stays for CPU work.
import { turnUntil } from './gpu-admit.js';
// One frame scheduler: one time-sliced queue with a per-frame ms budget, for the work that used to keep its own round-robin (sway updates, light sets, LOD swaps, carpet re-lays, shadow cascades, pipeline warms). Pure: no DOM, no three, a clock you can fake, so Node tests it. const sch = createScheduler({ budgetMs: 4 }); sch.add('shadows', fn, { every: 1, priority: 2, maxWait: 8 }) fn(ctx) runs once when due; a generator function runs a slice per next() and keeps its place sch.add('warm', function* () { for (const m of list) { compile(m); yield; } }, { repeat: false }) a one-off sliced job: done when the generator ends sch.frame() each frame, before the draw: runs due jobs, highest priority and longest-waiting first, until the budget is spent; returns { usedMs, ran, skipped } sch.budget('carpet-cells', 5) for code that slices itself (carpet.js CELL_CLOCK):.left() ms it may spend this frame,.spend(ms) to report it sch.everyN('velocity-light', 2) for a fixed cadence (velocity.js lightEvery, the clouds' checkerboard):.due() true once every n frames, phases spread across jobs Never starves: a job waiting maxWait frames runs first next frame whatever its priority (counted in stats.forced). Never overruns on a guess: a slice is started only when its measured cost (the larger of its last and its running mean) fits what is left; the first slice of a frame always runs, and a job never measured runs only as a first slice. So a frame stays under budget whenever no single slice is over it.
export function createScheduler({ budgetMs = 4, now = () => performance.now() } = {}) {
  const jobs = new Map(); let frameNo = 0, phase = 0;
  const stats = { frames: 0, usedMs: 0, worstMs: 0, overBudget: 0, forced: 0, ran: 0 };
  const sch = {
    budgetMs, jobs, stats,
    get frameNo() { return frameNo; },
    add(name, fn, { every = 1, priority = 1, maxWait = 30, repeat = true, estMs = 0.5 } = {}) {
      const j = { name, fn, every: Math.max(1, every | 0), priority, maxWait, repeat, est: estMs, last: estMs, mean: estMs, n: 0, it: null, waited: 0, phase: phase++ % Math.max(1, every | 0), lastRun: -1, done: false, runs: 0, ms: 0 };
      jobs.set(name, j); return j;
    },
    remove(name) { return jobs.delete(name); },
    has(name) { return jobs.has(name); },
    /** wake a job now (a change it must answer: a sun move for the shadows) */
    poke(name) { const j = jobs.get(name); if (j) j.poked = true; },
    frame() {
      const t0 = now(), end = t0 + sch.budgetMs; frameNo++; stats.frames++;
      const due = [];
      for (const j of jobs.values()) { if (j.done) continue; if (j.it || j.poked || j.pending || (frameNo + j.phase) % j.every === 0) due.push(j); }
      /* first in the frame: a job that waited maxWait frames (aging), then one never measured (its cost is a guess, so it runs only as the first slice of a frame), then priority */
      due.sort((a, b) => ((b.waited >= b.maxWait) - (a.waited >= a.maxWait)) || ((a.n > 0) - (b.n > 0)) || (b.priority - a.priority) || (b.waited - a.waited));
      let ran = 0, skipped = 0, first = true;
      const fits = (j) => first || (j.n > 0 && Math.max(j.last, j.mean) <= end - now());   /* the first slice of a frame always runs; the rest only when their measured cost fits */
      const slice = (j) => {
        if (first && j.waited >= j.maxWait) stats.forced++;
        const s = now(); let fin = true;
        if (!j.it) { const r = j.fn({ frame: frameNo, left: end - s }); if (r && typeof r.next === 'function') { j.it = r; fin = false; } }
        if (j.it) { const r = j.it.next(); fin = !!r.done; if (fin) j.it = null; }
        const ms = now() - s; j.last = ms; j.mean = j.n ? j.mean * 0.8 + ms * 0.2 : ms; j.n++; j.ms += ms; first = false; j.ranThis = true;
        if (fin) { j.runs++; j.lastRun = frameNo; j.poked = false; if (!j.repeat) { j.done = true; jobs.delete(j.name); } }
      };
      /* pass 1: one slice for each due job in order, so a long sliced job never crowds out the sway; pass 2: what is left goes to the sliced jobs, in the same order */
      for (const j of due) { j.ranThis = false; if (fits(j)) slice(j); }
      for (const j of due) while (j.it && !j.done && fits(j)) slice(j);
      for (const j of due) { if (j.ranThis) { ran++; j.waited = 0; j.pending = false; } else { j.waited++; skipped++; j.pending = true; } }   /* a job skipped on its turn stays due until it runs */
      const dueSet = new Set(due); for (const j of jobs.values()) if (!dueSet.has(j)) j.waited = 0;
      const used = now() - t0; stats.usedMs = used; stats.worstMs = Math.max(stats.worstMs, used); if (used > sch.budgetMs) stats.overBudget++; stats.ran += ran;
      return { usedMs: used, ran, skipped };
    },
    /** for code that slices itself: how many ms it may still spend this frame (shared with the queue's jobs) */
    budget(name, ms = sch.budgetMs) {
      const b = { name, ms, frame: -1, used: 0,
        left() { if (b.frame !== frameNo) { b.frame = frameNo; b.used = 0; } return Math.max(0, b.ms - b.used); },
        spend(t) { b.left(); b.used += t; stats.usedMs += t; } };
      return b;
    },
    /** a fixed cadence: true once every n frames; phases spread so two every-2 users do not land on the same frame */
    everyN(name, n = 2) { const p = phase++ % Math.max(1, n); return { name, n, due: () => (frameNo + p) % n === 0 }; },
    snapshot() { return [...jobs.values()].map((j) => ({ name: j.name, runs: j.runs, waited: j.waited, meanMs: +j.mean.toFixed(3), totalMs: +j.ms.toFixed(2), sliced: !!j.it })); },
  };
  return sch;
}

// ------------------------------------------------------------------------------------------------ load-time slicer (was load-sched.js) load-sched.js: ONE way to do a long build while the page stays alive. import { loadSched } from '../speed/load-sched.js'; await loadSched.each(items, (it, i) => build(it), { name: 'trees' }) a loop over many items: a slice of about 10 ms of work, then the page breathes (draws, answers a drag), then the next slice await loadSched.run(function* () { for (...) { work(); yield; } }, { name: 'land' }) a generator: resumed for a slice, then the page breathes; yield anywhere the work can stop await loadSched.breathe() for code that loops by itself: yields only when this slice has used its budget (cheap to call in an inner loop) await loadSched.breathe('name', false, 40) the same with a slice of its own (ms): a load step nobody sees yet keeps its tasks short without paying a frame every 10 ms loadSched.stats { name: { slices, worstMs, totalMs, yields } } and.worst: the longest slice anywhere (window.__loadSched) A slice is wall-clock milliseconds, not work: on a slow machine each slice does less and the load takes longer, but the page never waits more than the budget. While the tab is hidden (no frames) a slice still yields through a timer, so a background load goes on. The yield waits for the next frame when the page draws, so the camera and the pointer are answered between slices; `loadSched.urgent` (a drag, a stroke) shortens the budget to 4 ms for the next 400 ms so the work gives way to the hand. Pure apart from the clock and the frame wait: Node steps without waiting (no requestAnimationFrame) and a test passes its own `now`.
export function createLoadSched({ budgetMs = 10, now = () => performance.now(), wait = null } = {}) {
  const stats = {}, S = { budgetMs, stats, worst: 0, worstName: '', yields: 0, urgentUntil: 0, last: now() };
  const frame = wait ?? (() => new Promise((r) => {
    let d = false; const go = () => { if (!d) { d = true; r(); } };
    if (typeof requestAnimationFrame === 'function' && !(typeof document !== 'undefined' && document.hidden)) requestAnimationFrame(go);
    setTimeout(go, typeof requestAnimationFrame === 'function' ? 40 : 0);
  }));
  const budget = () => (now() < S.urgentUntil ? Math.min(4, S.budgetMs) : S.budgetMs);
  const rec = (name, ms) => { const s = (stats[name] ??= { slices: 0, worstMs: 0, totalMs: 0, yields: 0 }); s.slices++; s.totalMs += ms; if (ms > s.worstMs) s.worstMs = ms; if (ms > S.worst) { S.worst = ms; S.worstName = name; } };
  /** the slice that is running ended: record it, wait for the page, start the next */
  /* ms, a slice of its own for a loop that must finish soon (the ground's height grid, 591 k heights: at 10 ms a slice it took 130 frames longer); a hand on the page still shortens it */
  S.breathe = async (name = 'work', force = false, ms = null) => {
    const t = now(), b = ms != null && !(t < S.urgentUntil) ? ms : budget(); if (!force && t - S.last < b) return false;
    rec(name, t - S.last); S.yields++; (stats[name] ??= { slices: 0, worstMs: 0, totalMs: 0, yields: 0 }).yields++; await frame(); S.last = now(); return true;
  };
  S.each = async (items, fn, { name = 'each', every = 1 } = {}) => {
    S.last = now(); let i = 0;
    for (const it of items) { await fn(it, i++); if (i % every === 0) await S.breathe(name); }
    rec(name, now() - S.last); S.last = now();
  };
  S.run = async (gen, { name = 'run' } = {}) => {
    const it = typeof gen === 'function' ? gen() : gen; S.last = now(); let r;
    for (;;) { r = it.next(); if (r.done) break; await S.breathe(name); }
    rec(name, now() - S.last); S.last = now(); return r.value;
  };
  S.urgent = (ms = 400) => { S.urgentUntil = now() + ms; };
  /*
 * an upload slice: waits frames until the device's streaming budget has room for its bytes, then takes it (shared by every worker and slicer). an expired wait is
 * never the slice's turn: it asks again until admitted ('now': upload), or the answer is 'refuse' or 'split' (the slice is over one submit: the caller cuts it smaller), or alive() turns false
 * ('cancelled'). Resolves the verdict; the caller uploads only on 'now'.
 * the wait has an end: past deadlineMs (default 60 s) it resolves { verdict: 'wait', expired, deadline } (counted in the ledger's timedOut):
 * never an upload, and the caller decides (ask again, or give up named)
 */
  S.uploadDeadlineMs = 60000;
  S.upload = (name = 'upload', bytes = 0, device = null, { alive = () => true, deadlineMs = S.uploadDeadlineMs } = {}) => turnUntil({ who: name, bytes, device }, { alive, deadlineMs });
  S.reset = () => { for (const k of Object.keys(stats)) delete stats[k]; S.worst = 0; S.worstName = ''; S.yields = 0; };
  return S;
}
export const loadSched = (globalThis.__loadSched ??= createLoadSched());
/*
 * END THE TASK HERE. An await of a step that did its work synchronously resumes in the same task (a microtask), so a load's steps (fields, tiers, tufts,
 * botany, sea) chained into one main-thread task of 0.5 to 1.6 s; this hands the rest to a new task (scheduler.yield where Chrome has it, else a 0 ms timer), so the page can draw between steps
 */
export const yieldTask = () => (typeof globalThis.scheduler?.yield === 'function' ? globalThis.scheduler.yield() : new Promise((r) => setTimeout(r, 0)));

/*
 * is the page calm enough to start background work nobody is waiting for (cluster builds, bakes, warm-ups)? True when the scene's load hold is live (not covering,
 * building or revealing) and the last 0.6 s had no frame gap over maxGap ms and no main-thread task over 80 ms. It watches frames and long tasks itself, started on the first call.
 */
const CALM = { started: false, lastFrame: 0, lastBad: 0, maxGap: 80 };
function calmStart() {
  if (CALM.started || typeof requestAnimationFrame !== 'function') return; CALM.started = true; CALM.lastFrame = performance.now();
  const tick = (t) => { if (t - CALM.lastFrame > CALM.maxGap) CALM.lastBad = t; CALM.lastFrame = t; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.duration > 80) CALM.lastBad = e.startTime + e.duration; }).observe({ type: 'longtask' }); } catch { /* no long task entries */ }
}
export function calm({ maxGap = 80, quietMs = 600 } = {}) {
  if (typeof requestAnimationFrame !== 'function') return true; calmStart(); CALM.maxGap = maxGap;
  const H = globalThis.__loadHold; if (H && H.state && H.state !== 'live' && !H.finishing) return false;   /* gb-stall-12: the cover's last stage runs the work that waited for calm, under the cover */
  if (typeof document !== 'undefined' && document.hidden) return true;
  const t = performance.now(); return t - CALM.lastBad > quietMs && t - CALM.lastFrame < 250;
}

// ------------------------------------------------------------------------------------------------ generator runner (was slice.js sliceRun)
// await sliceRun(generator, { budgetMs: 6 }): steps a generator for budgetMs, then waits for the next frame; resolves with its return value.
const sliceFrame = () => new Promise((r) => { let d = false; const go = () => { if (!d) { d = true; r(); } }; if (typeof requestAnimationFrame === 'function') requestAnimationFrame(go); setTimeout(go, 50); });
export const sliceStats = { slices: 0, runs: 0, worstSliceMs: 0, hits: 0 };

export async function sliceRun(gen, { budgetMs = 6, wait = sliceFrame, now = () => performance.now() } = {}) {
  sliceStats.runs++;
  for (;;) {
    const t0 = now(); let r;
    do { r = gen.next(); } while (!r.done && now() - t0 < budgetMs);
    const dt = now() - t0; sliceStats.slices++; if (dt > sliceStats.worstSliceMs) sliceStats.worstSliceMs = dt;
    if (r.done) return r.value;
    await wait();
  }
}

