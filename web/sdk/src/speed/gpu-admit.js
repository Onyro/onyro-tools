// gpu-admit.js: ONE PRODUCER-SIDE ADMISSION FOR GPU WORK, IN REAL UNITS. @part job: GPU work admission: a producer asks before it encodes (bytes uploaded, bytes copied on the card, pixels x steps, invocations x steps, bytes kept resident); the answer is now, split into n parts, wait a frame, or refuse The guards before this measured a bad submit after it ran (gpu-stall-guard.js) or capped one kind of work for the producers that opted in (meshlet-admit.js: copies x clusters; mem-guard.js: a View layer turned on). Nothing stopped the FIRST bad submit: a carpet retune rewriting 45 MB of rows, a paint migration copying a whole atlas, a froxel volume made at full size. This is the one place a producer asks first. It never encodes, never touches a buffer: it turns the work into card milliseconds by the tier's rates and answers. ask(work) -> { verdict: 'now' | 'split' | 'wait' | 'refuse', ms, parts, partMs, why } work = { who, bytes, copyBytes, pixelSteps, invocations, steps, atomic, urgent, device } now: fits this frame's streaming budget (HEADROOM.submitWork.frameMs, 8 ms) and one submit (50 ms); the first piece of a frame is always 'now' when it fits one submit (no starving) split: over one submit: do it in `parts` pieces of at most partMs, one a submit (a frame apart for uploads); wait: this frame's budget is spent, ask again next frame refuse: an atomic piece over the hard line (500 ms), or a resident reservation past the memory room or one buffer past the device limit take(work) -> charges this frame (and tells submit-batch.js the next command buffer carries that work, so the frame batch is cut before it passes 50 ms) run(work, fn)-> ask; on 'now' take and run fn inside submit-batch holdTogether (its passes stay in one submit, in order); returns the verdict (the caller retries on 'wait', slices on 'split') await turn(work, { force, maxWaitMs }) -> waits frames until the work is 'now' and takes it; the per-device ledger is shared by every worker and slice. past maxWaitMs it returns { verdict: 'wait', expired: true } UNTAKEN (force is false by default: a wait is never a turn; force: true is the old liveness rule, counted in forced); a 'split' is returned UNTAKEN (the producer slices the work and turns each part: a split of one indivisible piece is the producer's refusal, never a part charged and the whole run); a waiter older than claimMs CLAIMS the frame: it is admitted past the 8 ms streaming budget while the frame stays under one submit's line (50 ms), so nothing starves (counted in claimed) await turnUntil(work, { alive, deadlineMs }) -> turn again after each expiry until admitted, refused, split, cancelled (alive() false) or past deadlineMs ({ verdict: 'wait', expired, deadline }) reserve(who, bytes, { device, buffer }) / release(who, bytes) resident bytes per device: one buffer past safeBytes is refused, the total past the room (mem-guard room() when installed, else the tier's memMB x HEADROOM.memory.share) is refused; temporary peaks (old and new pool during a migration) reserve too retire(fn, { frames, device, after }) run a dispose after `frames` FRAMES OF THE PAGE'S CLOCK (drawn frames; never a wall timer) counted from `after` (a promise: the replacement is bound and drawn; default now, for a caller that already detached the old one), then the queue's onSubmittedWorkDone DEVICES: work with a `device` that is not the page renderer's is charged to that device's own ledger (ledgerFor), never to the page frame or its submit batch observe(gpuMs) the stall guard's card-clock time of a frame: kept beside the declared ms of that frame (stats().calib: how far the estimates are off) stats() -> window.__gpuAdmit: rates, per-who asks and verdicts, the frame ledger, resident bytes per device, retiring count, calibration report(lane, {..., telemetry: true }) fix3-budgets: a time that is not queue work (a pipeline's driver compile) is kept in stats().telemetry only, never in the frame, the lanes or the submit batch's estimate RATES are first estimates from the project's own numbers, conservative for each tier; observe() reports how far they are from the card. ?gpuadmit=0 (or ?gpusafe=0): every ask says now, nothing is refused (the old behaviour), the ledger still counts.
import { HEADROOM, GPU_SAFE, safeBytes, noteCause } from './gpu-bounds.js';
import { tierName } from './tier-table.js';
import { chargeSubmitWork, holdTogether } from './submit-batch.js';
import { frameNow, drawnHooked, onDrawn, atRest, REST_MS } from './drawn-frame.js';
import { backlog, BACKLOG } from './gpu-backlog.js';

export const RATES = {
  bytes: { large: 2e6, medium: 1e6, small: 5e5, why: 'CPU to card uploads (writeBuffer, writeTexture, needsUpdate), bytes a ms: 2 GB/s on a 3090 through Chrome\'s ring, half that a step down' },
  copyBytes: { large: 4e7, medium: 1.5e7, small: 6e6, why: 'card to card copies (pool migrations, atlas growth, copyBufferToBuffer), bytes a ms' },
  pixelSteps: { large: 4e6, medium: 1.5e6, small: 5e5, why: 'pixels x steps of a fragment or march pass (a bake view x samples, a froxel march), a ms' },
  invocations: { large: 2e7, medium: 6e6, small: 2e6, why: 'compute threads x their loop steps (a cull, a rebase, a froxel fill), a ms' },
};
export const UNITS = ['bytes', 'copyBytes', 'pixelSteps', 'invocations'];
const qv = (k) => { try { return new URLSearchParams(globalThis.location?.search ?? '').get(k); } catch { return null; } };
export const admissionOn = () => GPU_SAFE.on && qv('gpuadmit') !== '0';

/** card milliseconds of a piece of work on a tier (steps multiplies pixelSteps and invocations when given separately) */
export function workMs(work = {}, tier = 'large') {
  const t = tier in RATES.bytes ? tier : 'large', steps = Math.max(1, work.steps ?? 1); let ms = 0;
  for (const u of UNITS) { const n = +work[u] || 0; if (n <= 0) continue; ms += (u === 'pixelSteps' || u === 'invocations' ? n * steps : n) / RATES[u][t]; }
  if (+work.ms > 0) ms += +work.ms;   /* a ledger that already counts in card ms (light, pipelines) reports them as they are */
  return ms;
}

/** a ledger: one per page (globalThis), a test makes its own with its own clock and tier */
/* the frame key where the page's clock has none (no installSpeed and no renderer: a standalone recipe page, Node): one animation frame (document.timeline), else one task (budgets-6: the ledger
   of such a page never rolled, and an ask-only caller waited for ever) */
let taskTick = 0, taskQueued = false;
const taskKey = () => { if (!taskQueued && typeof setTimeout === 'function') { taskQueued = true; setTimeout(() => { taskQueued = false; taskTick++; }, 0); } return 'k' + taskTick; };
const noClockKey = () => { const t = globalThis.document?.timeline?.currentTime; return Number.isFinite(t) ? 't' + t : taskKey(); };
/*
 * THE FRAME IS A DRAWN FRAME. The ledger rolls only when `clock` moves (the page's drawn-frame counter, drawn-frame.js; a test passes its own); the 16 ms wall-clock
 * roll is gone, so one long synchronous task admits ONE frame's budget, not one every 16 ms. A turn() waits for the next drawn frame (or restMs at an on-demand rest, then rolls itself: a page that
 * draws nothing still lets its producers through, one budget a restMs). The other ledgers (upload pacer, pipe budget, light, edits, cull, carpet rows) report what they took (report()): their own caps
 * stay, and the frame total, the batch's 50 ms cut and window.__gpuAdmit.lanes now see every producer together.
 */
/*
 * a turn rolls the ledger ITSELF only at a REST (rest(): no page loop owns the clock, or nothing drawn for REST_MS). Before, a turn that saw no
 * drawn frame within 100 ms rolled it, so a page drawing every 300 ms (a GPU-bound load) gave every waiter a fresh 8 ms each 100 ms, onto a card already behind. A slow page now waits for its next drawn
 * frame (counted in slowTurns); restMs is REST_MS. And a clock that answers null (budgets-6) rolls on noClockKey(): an animation frame, else a task.
 */
/*
 * THE CARD'S BACKLOG. The frame's 8 ms streaming budget is an ESTIMATE of
 * card time; on test-ct8's open the card ran 1.6 s behind while every producer stayed inside its estimates. backlogOf() (the page ledger: gpu-backlog.js, submit-to-done of the page's device) is
 * read before the budget: while the card is more than C.backlogMs behind, ask() answers 'wait' (why: 'the card is N ms behind'), save one claim a frame (a waiter older than claimMs, one piece under
 * one submit's line) while it is under C.backlogHardMs; past that nothing but work.urgent. stats().backlogWaits counts the waits.
 * backlogOf() may answer the meter's whole state ({ behind, line, hard, pass }, gpu-backlog.js state): its lines follow the frames' own card time, and a
 * floor frame (pass) admits as if the card were caught up, so a page whose frames alone run past 250 ms still moves; a number is read against C.backlogMs and C.backlogHardMs as before
 */
export function createAdmission({ tier = () => tierName(globalThis.__deviceBudget), now = () => (globalThis.performance?.now?.() ?? Date.now()), frame = null, clock = null, cfg = {}, on = admissionOn, room = null, submit = chargeSubmitWork, name = 'page', rest = atRest, backlogOf = null } = {}) {
  const C = { ...HEADROOM.submitWork, maxWaitMs: 4000, restMs: REST_MS, claimMs: 1000, backlogMs: BACKLOG.ms, backlogHardMs: BACKLOG.hardMs, ...cfg };
  const A = { C, name, frameNo: 0, frameAt: now(), seen: undefined, used: 0, declared: 0, lastDeclared: 0, by: {}, lanes: {}, lastLanes: {}, resident: new Map(), retiring: 0, retired: 0, calib: { n: 0, declaredMs: 0, gpuMs: 0, ratio: null }, waits: 0, backlogWaits: 0, forced: 0, restTurns: 0, slowTurns: 0, expired: 0, claimed: 0, cancelled: 0, timedOut: 0, telemetry: {} };
  const row = (who) => (A.by[who] ??= { asked: 0, now: 0, split: 0, wait: 0, refuse: 0, ms: 0, bytes: 0, maxMs: 0 });
  /** a new frame: the page's frame hook calls it (installSpeed S.frame); without one, a turn ends after turnMs */
  A.nextFrame = () => { A.frameNo++; A.frameAt = now(); A.lastDeclared = A.declared; A.used = 0; A.declared = 0; A.lastLanes = A.lanes; A.lanes = {}; A.claimsFrame = 0; };
  A.claimsFrame = 0;
  const roll = () => { if (!clock) return; let f = clock(); if (f == null) f = noClockKey(); if (f !== A.seen) { const first = A.seen === undefined; A.seen = f; if (!first) A.nextFrame(); } };
  A.ask = (work = {}, { claim = false } = {}) => {
    roll(); const who = String(work.who ?? '?').slice(0, 60), R = row(who), ms = workMs(work, tier()); R.asked++; R.maxMs = Math.max(R.maxMs, ms);
    const res = (verdict, extra = {}) => { R[verdict]++; return { verdict, ms, parts: 1, partMs: ms, why: '', ...extra }; };
    if (!on()) return res('now', { why: 'admission off' });
    if (ms > C.hardMs && work.atomic) { noteCause('admit ' + who, `one atomic piece of ${Math.round(ms)} ms on the card (line ${C.hardMs} ms): refused, the producer must slice it`); return res('refuse', { why: 'atomic over ' + C.hardMs + ' ms' }); }
    if (ms > C.ms) { const parts = Math.ceil(ms / C.ms); return res('split', { parts, partMs: ms / parts, why: 'over ' + C.ms + ' ms a submit' }); }
    const BS = backlogOf && !work.urgent ? backlogOf() : 0, bs = BS && typeof BS === 'object', bk = bs ? +BS.behind || 0 : +BS || 0, bLine = bs ? BS.line ?? C.backlogMs : C.backlogMs, bHard = bs ? BS.hard ?? C.backlogHardMs : C.backlogHardMs;   /* the card's real lag first (see createAdmission) */
    if (bk > bLine && !(bs && BS.pass)) { A.backlogWaits++; if (claim && bk <= bHard && A.used + ms <= C.ms && A.claimsFrame < (C.claimsPerFrame ?? 1)) { A.claimsFrame++; return res('now', { claimed: true, behind: bk, why: 'a claim while the card is ' + Math.round(bk) + ' ms behind' }); } return res('wait', { behind: bk, why: 'the card is ' + Math.round(bk) + ' ms behind (line ' + Math.round(bLine) + ' ms)' }); }
    /*
 * ONE CLAIM A FRAME. Under steady pressure every waiter is older than claimMs, and each one claimed up to the 50 ms line, so the 8 ms streaming budget became
 * 50 ms. Now the first claim of a frame is admitted (still under one submit's line); the next waits for the next frame (claimsDenied). A frame carries at most its budget plus one claimed piece
 */
    if (A.used > 0 && A.used + ms > C.frameMs && !work.urgent) { if (claim && A.used + ms <= C.ms) { if (A.claimsFrame < (C.claimsPerFrame ?? 1)) { A.claimsFrame++; return res('now', { claimed: true, why: 'a claim: waited ' + C.claimMs + ' ms, the frame stays under ' + C.ms + ' ms' }); } A.claimsDenied = (A.claimsDenied ?? 0) + 1; } return res('wait', { why: 'this frame has ' + A.used.toFixed(1) + ' of ' + C.frameMs + ' ms' }); }
    return res('now');
  };
  A.take = (work = {}, ms = workMs(work, tier())) => { roll(); const R = row(String(work.who ?? '?').slice(0, 60)); A.used += ms; A.declared += ms; R.ms += ms; R.bytes += (+work.bytes || 0) + (+work.copyBytes || 0); if (work.lane) A.lanes[work.lane] = (A.lanes[work.lane] ?? 0) + ms; submit?.(ms, { device: work.device ?? null, cb: work.cb ?? null, who: work.who ?? null }); return ms; };   /* the estimate goes with its device's queue, or with the command buffer it names (work.cb) */
  /** another ledger's producer took this work under its own cap (upload pacer, pipe budget, light, edits, cull, carpet rows): counted into this frame and the next submit, never refused */
  /* steady: work a frame carries every frame (the light's passes, the cull): in the frame total, the lanes and the batch's cut, NOT in the streaming budget (else the mist alone would hold every upload) */
  A.report = (lane, work = {}) => { const w = typeof work === 'number' ? { ms: work } : work, ms = workMs(w, tier()); if (!(ms > 0)) return 0;
    if (w.telemetry) { A.telemetry[lane] = +((A.telemetry[lane] ?? 0) + ms).toFixed(3); return 0; }   /* not queue work: kept apart */
    if (!w.steady) return A.take({ ...w, who: w.who ?? lane, lane }, ms);
    roll(); const R = row(String(w.who ?? lane).slice(0, 60)); A.declared += ms; A.steady = (A.steady ?? 0) + ms; R.ms += ms; A.lanes[lane] = (A.lanes[lane] ?? 0) + ms; submit?.(ms, { device: w.device ?? null, cb: w.cb ?? null, who: w.who ?? lane }); return ms; };
  /** the ms this frame still has for the streaming producers (frameMs minus what every lane took) */
  A.roomMs = () => { roll(); return Math.max(0, C.frameMs - A.used); };
  A.run = (work, fn) => { const v = A.ask(work); if (v.verdict === 'now') { A.take(work, v.ms); holdTogether(fn); } return v; };
  /* the wait for the next frame: the next DRAWN frame when a page loop owns the counter (restMs at most), else an animation frame (50 ms timer), else the next task (Node) */
  const tick = frame ?? (() => new Promise((r) => { let d = false, off = null; const go = () => { if (!d) { d = true; off?.(); r(); } }; if (clock && drawnHooked()) { off = onDrawn(go); setTimeout(go, C.restMs); return; } if (typeof requestAnimationFrame === 'function') requestAnimationFrame(go); setTimeout(go, typeof requestAnimationFrame === 'function' ? 50 : 0); }));
  /** wait frames until the work fits this frame, then take it: every worker and slice of a device shares one ledger */
  /*
 * A WAIT IS NEVER A TURN. force is false by default: past maxWaitMs the answer is { verdict: 'wait',
 * expired: true }, untaken (the producer keeps its old state and asks again: turnUntil). A refusal and a split come back untaken (a split's parts are the producer's to slice and turn, one by one).
 * A waiter older than claimMs asks with a claim (admitted while the frame stays under one submit's line). force: true is the old liveness rule, kept for a caller that names it (counted in forced)
 */
  A.turn = async (work = {}, { force = false, maxWaitMs = C.maxWaitMs } = {}) => {
    const t0 = now(); let v = A.ask(work);
    while (v.verdict === 'wait' && now() - t0 < maxWaitMs) {
      A.waits++; const f0 = A.frameNo; await tick(); roll();
      if (A.frameNo === f0) { if (rest()) { A.restTurns++; A.nextFrame(); } else A.slowTurns++; }   /* no drawn frame came: the turn rolls itself only at a rest (Node, a hidden or on-demand page); a slow page waits for its frame */
      v = A.ask(work, { claim: now() - t0 >= C.claimMs });
    }
    if (v.verdict === 'refuse' || v.verdict === 'split') return v;
    if (v.verdict === 'wait') { if (!force) { A.expired++; return { ...v, expired: true }; } A.forced++; }
    if (v.claimed) A.claimed++;
    A.take(work, v.ms); return v;
  };
  /** turn until the answer is not an expiry: admitted (taken), refused, split (untaken), cancelled (alive() false: { verdict: 'cancelled' }) or past deadlineMs ({ verdict: 'wait', expired, deadline }) */
  A.turnUntil = async (work = {}, { alive = () => true, deadlineMs = Infinity } = {}) => {
    const t0 = now();
    for (;;) {
      if (!alive()) { A.cancelled++; return { verdict: 'cancelled', ms: workMs(work, tier()), parts: 1, partMs: 0, why: 'the producer is gone' }; }
      const left = deadlineMs - (now() - t0); if (!(left > 0)) { A.timedOut++; return { verdict: 'wait', expired: true, deadline: true, ms: workMs(work, tier()), parts: 1, partMs: 0, why: 'no admitted turn in ' + deadlineMs + ' ms' }; }
      const v = await A.turn(work, { maxWaitMs: Math.min(C.maxWaitMs, left) }); if (!v.expired) return v;
    }
  };
  const devKey = (d) => d ?? 'page';
  const resOf = (d) => { const k = devKey(d); let r = A.resident.get(k); if (!r) A.resident.set(k, (r = { bytes: 0, peak: 0, by: {}, refused: 0 })); return r; };
  const roomMB = () => { const B = globalThis.__deviceBudget; return (B?.memMB ?? Infinity) * HEADROOM.memory.share; };
  /** resident bytes on a device: refused past one buffer's line or the memory room; true when reserved */
  A.reserve = (who, bytes, { device = null, buffer = 0 } = {}) => {
    const r = resOf(device), n = Math.max(0, +bytes || 0); if (!on()) { r.bytes += n; r.by[who] = (r.by[who] ?? 0) + n; r.peak = Math.max(r.peak, r.bytes); return true; }
    if (buffer > 0 && buffer > safeBytes(device)) { r.refused++; noteCause('admit buffer ' + who, `one buffer of ${Math.round(buffer / 1048576)} MB past the device line (${Math.round(safeBytes(device) / 1048576)} MB): refused`); return false; }
    const mg = room ?? globalThis.__memGuard?.room; let fits;
    if (typeof mg === 'function') fits = mg(n / 1048576, who) !== false && (r.bytes + n) / 1048576 <= roomMB();
    else fits = (r.bytes + n) / 1048576 <= roomMB();
    if (!fits) { r.refused++; noteCause('admit memory ' + who, `${Math.round(n / 1048576)} MB more past the room (${Math.round(r.bytes / 1048576)} MB held by admitted producers): refused`); return false; }
    r.bytes += n; r.by[who] = (r.by[who] ?? 0) + n; r.peak = Math.max(r.peak, r.bytes); return true;
  };
  A.release = (who, bytes, { device = null } = {}) => { const r = resOf(device), n = Math.max(0, +bytes || 0); r.bytes = Math.max(0, r.bytes - n); if (r.by[who] != null) { r.by[who] = Math.max(0, r.by[who] - n); if (!r.by[who]) delete r.by[who]; } };
  /** the largest piece (in the unit given) one submit may carry on this tier: a producer slices by it */
  A.pieceOf = (unit, ms = C.ms) => Math.max(1, Math.floor(ms * (RATES[unit]?.[tier() in RATES.bytes ? tier() : 'large'] ?? 1)));
  /*
 * dispose after the replacement is bound and has drawn: `after` (a promise, default now), then `frames` frames of the page's clock, then the queue's work done.
 * the frames are the CLOCK's (drawn frames; animation frames only at a rest, when nothing draws), waited on animation frames: a wall timer
 * (the old 100 ms fallback) no longer counts as a frame, so retirement never runs ahead of the draw that invalidates the old bindings. A hidden tab holds its retirees until it draws again.
 * Node (no animation frame): the next task, or the test's frame.
 */
  const frameWait = () => (frame ? frame() : typeof requestAnimationFrame === 'function' ? new Promise((r) => requestAnimationFrame(() => r())) : new Promise((r) => setTimeout(r, 0)));
  A.retire = (fn, { frames = 2, device = null, after = null } = {}) => {
    A.retiring++; let left = Math.max(1, frames | 0); const done = () => { A.retiring--; A.retired++; try { fn(); } catch (e) { /* already gone */ } };
    const fence = () => { const q = (device ?? globalThis.__meshletRenderer?.backend?.device)?.queue; if (q?.onSubmittedWorkDone) q.onSubmittedWorkDone().then(done, done); else done(); };
    const arm = async () => { let f0 = clock ? clock() : null; while (left > 0) { await frameWait(); const f = clock ? clock() : null; if (f == null || f !== f0) { left--; f0 = f; } } fence(); };
    if (after && typeof after.then === 'function') { A.retireWaiting = (A.retireWaiting ?? 0) + 1; after.then(() => { A.retireWaiting--; arm(); }, () => { A.retireWaiting--; arm(); }); } else arm();
  };
  A.observe = (gpuMs) => { if (!(gpuMs >= 0) || !(A.lastDeclared > 0)) return; const c = A.calib; c.n++; c.declaredMs += A.lastDeclared; c.gpuMs += gpuMs; c.ratio = +(c.gpuMs / Math.max(1e-6, c.declaredMs)).toFixed(2); };
  A.stats = () => ({ on: on(), tier: tier(), caps: { submitMs: C.ms, hardMs: C.hardMs, frameMs: C.frameMs, backlogMs: C.backlogMs, backlogHardMs: C.backlogHardMs }, backlogWaits: A.backlogWaits, backlog: backlogOf ? (() => { const v = backlogOf(); return Math.round(+(v && typeof v === 'object' ? v.behind : v) || 0); })() : null, frame: { no: A.frameNo, usedMs: +A.used.toFixed(2) }, by: JSON.parse(JSON.stringify(A.by)),
    resident: Object.fromEntries([...A.resident].map(([k, r], i) => [typeof k === 'string' ? k : 'device' + i, { mb: Math.round(r.bytes / 1048576), peakMB: Math.round(r.peak / 1048576), refused: r.refused, by: Object.fromEntries(Object.entries(r.by).map(([w, b]) => [w, Math.round(b / 1048576)])) }])),
    retiring: A.retiring, retired: A.retired, retireWaiting: A.retireWaiting ?? 0, waits: A.waits, forced: A.forced, restTurns: A.restTurns, slowTurns: A.slowTurns, expired: A.expired, claimed: A.claimed, claimsDenied: A.claimsDenied ?? 0, cancelled: A.cancelled, timedOut: A.timedOut, telemetry: { ...A.telemetry }, clock: clock ? (drawnHooked() ? 'drawn' : 'animation') : 'none', lanes: { ...A.lastLanes }, calib: { ...A.calib } });
  return A;
}

const PAGE = (globalThis.__gpuAdmitLedger ??= createAdmission({ backlogOf: () => (backlog.on ? backlog.state() : 0), clock: () => frameNow(), submit: (ms, o) => chargeSubmitWork(ms, { device: o?.device ?? pageDevice(), cb: o?.cb ?? null, who: o?.who ?? null }) }));   /* the page device's queue (or the command buffer named) */
/*
 * one ledger per device. The page ledger is the page renderer's device (and work with no device);
 * any other device (a worker renderer, a second canvas) gets its own frame budget and never charges the page's submit batch, which only cuts the page device's command buffers
 */
const DEVS = (globalThis.__gpuAdmitDevices ??= new Map());
const pageDevice = () => { const R = globalThis.BUILD?.renderer ?? globalThis.lensHost?.renderer ?? globalThis.__meshletRenderer ?? null; return R?.backend?.device ?? null; };
export function ledgerFor(device = null) {
  if (!device) return PAGE; const pd = pageDevice(); if (!pd || device === pd) return PAGE;
  let L = DEVS.get(device); if (!L) { if (DEVS.size >= 8) DEVS.delete(DEVS.keys().next().value); DEVS.set(device, (L = createAdmission({ clock: () => frameNow(), submit: (ms, o) => chargeSubmitWork(ms, { device, cb: o?.cb ?? null, who: o?.who ?? null }), name: 'device' + (DEVS.size + 1) }))); }   /* its estimate goes to its own queue only */
  return L;
}
const L_ = (w) => ledgerFor(w?.device ?? null);
try { Object.defineProperty(globalThis, '__gpuAdmit', { get: () => ({ ...PAGE.stats(), devices: [...DEVS.values()].map((L) => ({ name: L.name, frame: L.stats().frame, by: L.stats().by })) }), configurable: true }); } catch { /* read only */ }
export const admission = (device = null) => ledgerFor(device);
export const askWork = (w, o) => L_(w).ask(w, o);   /* fix4-budgets: o.claim (a waiter that held its turn long enough) passes through */
export const takeWork = (w) => L_(w).take(w);
export const reportWork = (lane, w) => L_(w).report(lane, w);
export const roomMs = (device = null) => ledgerFor(device).roomMs();
export const runWork = (w, fn) => L_(w).run(w, fn);
export const turnWork = (w, o) => L_(w).turn(w, o);
export const turnUntil = (w, o) => L_(w).turnUntil(w, o);
export const reserveBytes = (who, bytes, o) => PAGE.reserve(who, bytes, o);
export const releaseBytes = (who, bytes, o) => PAGE.release(who, bytes, o);
export const retireLater = (fn, o) => PAGE.retire(fn, o);
export const pieceOf = (unit, ms) => PAGE.pieceOf(unit, ms);
