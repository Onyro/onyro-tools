// @part job: the page's one reading of how far the card runs behind what the page has sent (submit-to-done, onSubmittedWorkDone), and the one "card is behind" answer every GPU producer asks
/*
 * gpu-backlog.js.
 * WHY. The carpets' backlog brake (carpet.js) timed ONE probe at a time from the first turn of the event loop after it was sent: (1) work submitted while that probe flew was never timed from its
 * own submit (the next probe started at age 0 when the last one came back under the line), and (2) a main thread busy past the send was subtracted as "the page's time" while the card went on
 * draining it. On the test-ct8 cold load it read at most 613 ms while the frame pacer's oldest frame was 1,638 ms behind. And only the cells asked it: the far shell's slot and record writes, the
 * far atlas copies, the drawer's row writes, the sliced bakes and every gpu-admit producer went on sending while the card was behind.
 * THE METER. Every card submit is noted (submit-batch.js noteCard calls sent()); a probe (queue.onSubmittedWorkDone) is sent at most every gapMs, and each probe is stamped with the time of the
 * EARLIEST submit it is the first to cover, so a burst between two probes is timed from its own start. Probes resolve in order; behind() is the age of the oldest unanswered one, read live
 * (never a sticky last value). A reader that finds submits not yet covered sends the probe itself, so a page with no submit hook (?submitbatch=0, a test) still reads the truth on its next read.
 * Probes in flight are capped (cap); a lost or a new device starts clean. a probe past escapeMs is NOT dropped any more: on a card that
 * had stopped it made the meter forget. A new fence is asked every escapeMs instead (st.stuck): fences answer in order, so its answer clears a lost one.
 * THE ANSWER. over() is true while the card is more than BACKLOG.ms behind: gpu-admit.js answers 'wait' (one claim a frame while under hardMs), the cell pump and the carpets' cell making hold
 * (carpet.js backlogBrake), the frame-shared GPU budgets give 0 ms (frame-share.js gpu), the drawer writes no rows (cell-draw.js), the far shell writes no slot and no record and the far atlas copies
 * no tile (far-shell.js, far-points.js). What is drawn never changes: only WHEN the work is sent. ?gpupace=0 turns the answer off (the meter still reads).
 * A page whose frames ALONE keep the card more than 250 ms behind held every producer 97 to 98 % of ticks.
 * Round 3: THE LINES ARE FIXED and capped (line
 * min(ms, lineCapMs 500), hard line min(hardMs, hardCapMs 1000)); what keeps a slow page moving is THE FLOOR: over the line but under the hard line for floorAfterMs without a break (a backlog the
 * producers made drains within it; one that stays is the frames' own), after every floorEvery drawn frames held one drawn frame passes (every producer gets its own small per-frame budget once:
 * the admission's 8 ms and one claim, the cells' budget, the drawer's 2 MB); a page with no drawn-frame clock passes one floorPassMs window every floorMs. floor: false turns it off in both modes.
 * Past the hard line nothing passes (urgent work aside): a page whose frames alone keep the card past it sends no producer work until they catch up (the true stop).
 * A FOREIGN DEVICE on the PAGE's meter (a reader's device that is not its live one) is ignored, never adopted: only the page's submit hook (sent) moves it to a new device; a reader adopts one
 * only when it has none or its device was lost. A meter of one reader (a test's brake, readerAdopts true) follows its reader's device as before.
 * const M = createBacklog({ now })   M.sent(device?)   M.behind(device?, t?) -> ms   M.state(device?, t?) -> { behind, line, hard, over, hardOver, pass }   M.over(device?, t?, ms?) -> bool   M.read() -> stats
 * backlog (the page's, globalThis.__gpuBacklog)   backlogOver(t?)   backlogBehind(t?)
 */
export const BACKLOG = { ms: 250, hardMs: 750, gapMs: 4, cap: 64, escapeMs: 10000, lineCapMs: 500, hardCapMs: 1000, readerAdopts: true, floor: true, floorEvery: 3, floorAfterMs: 1000, floorMs: 250, floorPassMs: 20 };
import { drawnFrame, drawnHooked } from './drawn-frame.js';
const qOff = () => { try { return /[?&]gpupace=0(&|$)/.test(globalThis.location?.search ?? ''); } catch { return false; } };
const pageDevice = () => { const R = globalThis.BUILD?.renderer ?? globalThis.lensHost?.renderer ?? globalThis.__meshletRenderer ?? null; return R?.backend?.device ?? null; };
const frameId = () => { try { return drawnHooked() ? drawnFrame() : null; } catch { return null; } };
const rawDone = (q) => { const o = globalThis.__submitBatchCore?.orig?.done; return typeof o === 'function' ? o.call(q) : q.onSubmittedWorkDone(); };   /* the queue's own fence: a held frame is covered by the next flush's own note */

export function createBacklog({ now = () => (globalThis.performance?.now?.() ?? Date.now()), cfg = {}, device = null, frame = frameId } = {}) {
  const K = { ...BACKLOG, ...cfg };
  const M = { K, dev: device, lost: false, probes: [], uncovered: null, lastProbeAt: -Infinity, id: 0, on: !qOff(), fl: { seen: null, held: 0, pass: null, passAt: -Infinity, overSince: null },
    st: { sent: 0, probes: 0, answered: 0, lastMs: 0, maxMs: 0, escapes: 0, capped: 0, overReads: 0, reads: 0, maxBehind: 0, floorPasses: 0, hardReads: 0, foreign: 0, stuck: 0 } };
  const devOf = (d) => d ?? M.dev ?? pageDevice();
  function use(d) {
    if (!d || d === M.dev) return; if (M.dev) M.st.escapes++;
    M.dev = d; M.lost = false; M.probes.length = 0; M.uncovered = null; M.lastProbeAt = -Infinity; M.id++; M.doneMark = M.mark?.() ?? null;
    try { d.lost?.then?.(() => { if (M.dev === d) { M.lost = true; M.probes.length = 0; M.uncovered = null; M.id++; } }, () => {}); } catch { /* no lost promise */ }
  }
  function probe(t, force = false) {
    const q = M.dev?.queue; if (typeof q?.onSubmittedWorkDone !== 'function') return;
    if (M.probes.length >= K.cap && !force) { M.st.capped++; return; }   /* the oldest in flight already reads at least as far behind; the uncovered start is kept for the next probe */
    const p = { t0: M.uncovered ?? t, sentAt: t, gen: M.id, mark: M.mark?.() ?? null }; let pr = null; try { pr = rawDone(q); } catch { pr = null; } if (!pr?.then) return;
    M.uncovered = null; M.lastProbeAt = t; M.probes.push(p); M.st.probes++;
    pr.then(() => { if (p.gen !== M.id) return; const i = M.probes.indexOf(p); if (i < 0) return; M.probes.splice(0, i + 1); if (p.mark != null) M.doneMark = p.mark; const ms = now() - p.t0; M.st.answered++; M.st.lastMs = ms; if (ms > M.st.maxMs) M.st.maxMs = ms; }, () => { if (p.gen !== M.id) return; const i = M.probes.indexOf(p); if (i >= 0) M.probes.splice(i, 1); });
  }
  /*
 * M.mark() -> a producer's own count of what it sent (carpet.js: cells made); each probe keeps the count at its send and an answer sets M.doneMark to it, so made minus doneMark is what
 * the card has not confirmed yet, a count the producer can cap before the age line can see anything (carpet.js CELL_FLIGHT)
 */
  M.mark = null; M.doneMark = null;
  /** a card submit just went (submit-batch.js noteCard, on the page's device) */
  M.sent = (d = null, t = now()) => { if (d) use(d); else if (!M.dev) { const pd = pageDevice(); if (pd) use(pd); } if (M.lost) return; M.st.sent++; if (M.uncovered == null) M.uncovered = t; if (t - M.lastProbeAt >= K.gapMs) probe(t); };
  /** how many ms the card is behind the oldest submit not yet known done (0: everything sent is done, or no device) */
  M.behind = (d = null, t = now()) => {
    let dv = devOf(d); if (!dv) return 0; if (dv !== M.dev) { if (M.dev && !M.lost && !K.readerAdopts) { M.st.foreign++; dv = M.dev; } else use(dv); } if (M.lost) return 0; M.st.reads++;   /* a foreign device is ignored, never adopted */
    if (M.probes.length && t - M.probes[0].sentAt > K.escapeMs && t - M.lastProbeAt > K.escapeMs) { M.st.stuck++; probe(t, true); }   /* the oldest unanswered for escapeMs and none asked since: one more fence, past the cap */
    if (!M.probes.length || (M.uncovered != null && t - M.lastProbeAt >= K.gapMs)) probe(t);   /* nothing in flight, or submits not covered yet: this read sends the probe (uncovered ones are newer than the oldest in flight: never an under-read) */
    const b = M.probes.length ? Math.max(0, t - M.probes[0].t0) : 0; if (b > M.st.maxBehind) M.st.maxBehind = b; return b;
  };
  /* the lines */
  M.lines = () => { const hard = Math.min(K.hardMs, K.hardCapMs); return { line: Math.min(K.ms, K.lineCapMs, hard), hard }; };
  /** the whole answer: how far behind, the lines, whether producers hold (over), whether past the hard line, whether this is a floor pass */
  M.state = (d = null, t = now()) => {
    const b = M.behind(d, t), L = M.lines(), F = M.fl, hardOver = b > L.hard; let over = b > L.line, pass = false;
    if (over && !hardOver && K.floor) {
      const f = frame(); if (F.overSince == null) F.overSince = t; const starved = t - F.overSince >= K.floorAfterMs;   /* a backlog the producers made drains within it; one that stays is the frames' own */
      if (f != null) { if (F.pass === f) pass = true; else if (F.seen !== f) { F.seen = f; if (starved && ++F.held > K.floorEvery) { F.held = 0; F.pass = f; pass = true; M.st.floorPasses++; } } }
      else if (starved) { if (t - F.passAt < K.floorPassMs) pass = true; else if (t - F.passAt >= K.floorMs) { F.passAt = t; pass = true; M.st.floorPasses++; } }
    } else if (!over) { F.held = 0; F.overSince = null; }
    if (hardOver) M.st.hardReads++;
    if (pass) over = false;
    return { behind: b, line: L.line, hard: L.hard, over, hardOver, pass };
  };
  /** do producers hold now? (false with ?gpupace=0, a lost device or no device; a floor pass reads false); ms given: a plain line, no floor */
  M.over = (d = null, t = now(), ms = undefined) => { if (!M.on) return false; const o = ms === undefined ? M.state(d, t).over : M.behind(d, t) > ms; if (o) M.st.overReads++; return o; };
  M.read = () => ({ on: M.on, inFlight: M.probes.length, behindMs: M.probes.length ? Math.round(now() - M.probes[0].t0) : 0, lineMs: Math.round(M.lines().line), hardLineMs: Math.round(M.lines().hard), ...Object.fromEntries(Object.entries(M.st).map(([k, v]) => [k, Math.round(v)])), ms: K.ms, hardMs: K.hardMs });
  M.reset = () => { M.dev = null; M.lost = false; M.probes.length = 0; M.uncovered = null; M.lastProbeAt = -Infinity; M.id++; M.fl = { seen: null, held: 0, pass: null, passAt: -Infinity, overSince: null }; for (const k in M.st) M.st[k] = 0; };
  return M;
}
/*
 * a warm's wait for the card (carpet-warm.js, web/build-recipes.js): it raced the fence against 30 s and went on, so a card that had stopped was sent the next step. Now: true once the card answers, false
 * when the device is lost; every `ms` without an answer one new fence is asked (a lost one never holds a well card)
 */
export async function cardAnswered(dev, ms = 30000) {
  const q = dev?.queue; if (typeof q?.onSubmittedWorkDone !== 'function') return true; const lost = Promise.resolve(dev.lost ?? new Promise(() => {})).then(() => false, () => false); let end = null; const any = new Promise((r) => { end = r; });
  for (;;) { try { q.onSubmittedWorkDone().then(() => end(true), () => end(false)); } catch (e) { return false; } let t = null; const r = await Promise.race([any, lost, new Promise((f) => { t = setTimeout(() => f(null), ms); })]); clearTimeout(t); if (r !== null) return r; }
}
/** the page's meter: one per page (every copy of this module, web/ or sdk/, reads the same one) */
export const backlog = (globalThis.__gpuBacklog ??= createBacklog({ cfg: { readerAdopts: false } }));   /* the page's: only its submit hook moves it to a new device */
export const backlogOver = (t) => backlog.over(null, t);
export const backlogBehind = (t) => backlog.behind(null, t);
export const backlogState = (t) => backlog.state(null, t);
