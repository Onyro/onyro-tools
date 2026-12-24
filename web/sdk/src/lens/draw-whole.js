// draw-whole.js: ONE CAPTURE, WHOLE. The no-stall layer (nostall.js) builds a cold draw's pipeline in the background and skips the draw meanwhile: the canvas shows it a frame later, but a ONE-SHOT capture would keep the hole. Every one-shot capture draws through drawWhole: it counts the draws the layer left out (stats.deferred, skipped, droppedDraws) in each try and, while any were left out, waits for the pipelines (ns.pending, then a frame) and draws again. It goes on while each try leaves out fewer than the best before (progress), and gives up after NO_PROGRESS tries in a row without it or TOTAL_MS in all: whole false, and the caller must not keep the picture (captureWhole below keeps it only when whole). No import: the layer is found on the renderer (Symbol.for('lens.nostall')); without it one draw, as before. const r = await drawWhole(renderer, () => { renderer.setRenderTarget(rt); renderer.render(scene, camera); renderer.setRenderTarget(keep); }) r: { out, whole, tries, leftOut, ms } const c = await captureWhole(renderer, { set, draw, restore, keep }) set() before each try returns what restore(was) puts back right after it (synchronously, so the page's own frames between tries never see the capture's state); keep(out) runs only for a whole picture; c: { whole, tries, leftOut, ms, kept, value } draw: synchronous (the read-back after), called with the try number
import { afterDrawn } from '../speed/drawn-frame.js';
import { missed, failures } from './picture-rule.js';
const NOSTALL = Symbol.for('lens.nostall');
export const NO_PROGRESS = 3, TOTAL_MS = 30000, MAX_TRIES = 200;
/** the draws the no-stall layer left out so far (a draw skipped while its pipeline compiles, held to a later window, or dropped) */
export const leftOut = (ns) => { const s = ns?.stats; return s ? (s.deferred ?? 0) + (s.skipped ?? 0) + (s.droppedDraws ?? 0) : 0; };
/*
 * a sky table, an environment map or a height map is drawn once and kept, so a draw left out while its shader compiled stayed empty for good.
 * drewWhole(renderer, draw): draws now, synchronously; true when nothing was left out. For an owner that asks again each frame: false = still to do.
 * drewHow(renderer, draw): 'whole', 'left' (ask again) or 'failed' (its shader never comes: keep what there was, do not ask again)
 * untilWhole(renderer, draw, { key, alive, onWhole }): for an owner with no frame of its own: again after each drawn frame until nothing is left out, its shader failed, leftClock's end, or alive() is false; one loop a key, the newest draw. Returns whether the first try was whole
 */
/*
 * NO REDRAW WITHOUT AN END. A shader can stay pending for ever, neither ready nor failed, and its picture was then drawn again for ever. The one rule for everyone who asks again:
 * const L = leftClock('The sky'); a try that left something out: if (L.again(renderer)) ask again, else keep what there is and stop; a whole one: L.clear()
 * The end: STUCK_MS of asking while no shader started or landed, or STUCK_TOTAL_MS in all. A gap between two asks counts as at most a second (a hidden tab, a page at rest). After the end each NEW wish of the owner
 * (the sky changed, a new capture) gets one try and no repeat, until one is whole
 */
export const STUCK_MS = 120000, STUCK_TOTAL_MS = 300000;
const moving = (R) => { const ns = R?.[NOSTALL], B = R?.backend?.[Symbol.for('lens.bigasync')]; return [ns?.stats?.async, ns?.pending, B?.open?.size, B?.made, B?.failed?.length].join('|'); };
export function leftClock(name, { now = () => performance.now() } = {}) {
  let last = -1, still = 0, all = 0, sig = null; const C = { over: false,
    again(renderer = null) { if (C.over) return false; const t = now(), dt = last < 0 ? 0 : Math.min(1000, Math.max(0, t - last)), s = moving(renderer); last = t; all += dt; still = s === sig ? still + dt : 0; sig = s;
      if (still < STUCK_MS && all < STUCK_TOTAL_MS) return true; C.over = true; tellStuck(name, Math.round(all / 1000)); return false; },
    clear() { last = -1; still = all = 0; sig = null; C.over = false; } }; return C; }
function tellStuck(name, s) { console.warn('[draw again] ' + name + ': not whole after ' + s + ' s of asking; what there is stays'); const H = globalThis.__loadHold;
  if (H?.covering) { const l = (H.failed ??= []); if (!l.includes(name)) l.push(name); } else globalThis.__say?.set?.('stuck-' + name, name + ' could not be finished', { err: true, ms: 12000, sub: 'It stays as it is. Reload to try again' }); }
export function drewHow(renderer, draw) { const ns = renderer?.[NOSTALL] ?? null, a = leftOut(ns), m = missed(), f = failures(); draw(); return failures() !== f ? 'failed' : leftOut(ns) === a && missed() === m ? 'whole' : 'left'; }
export const drewWhole = (renderer, draw) => drewHow(renderer, draw) === 'whole';
const LOOPS = new WeakMap();
export function untilWhole(renderer, draw, { key = null, alive = () => true, onWhole = null, name = 'A picture of the scene', clock = leftClock(name), next = (f) => afterDrawn(1, { maxMs: 1000, R: renderer }).then(f, f) } = {}) {
  const L = { draw }; if (key) { const was = LOOPS.get(key); if (was) { was.draw = draw; return false; } }
  { const h = drewHow(renderer, draw); if (h === 'whole') { onWhole?.(); return true; } if (h === 'failed') return false; } if (key) LOOPS.set(key, L); const end = () => { if (key) LOOPS.delete(key); };
  const again = () => { if (!alive()) return end(); globalThis.__speed?.onDemand?.wake?.(600); let h = 'left'; try { h = drewHow(renderer, L.draw); } catch (e) { console.warn('[draw again]', e?.message ?? e); return end(); } if (h === 'left') { if (clock.again(renderer)) return next(again); return end(); } end(); if (h === 'whole') onWhole?.(); };
  next(again); return false; }
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
export async function drawWhole(renderer, draw, { noProgress = NO_PROGRESS, totalMs = TOTAL_MS, waitMs = 1500, frameMs = 20 } = {}) {
  const ns = renderer?.[NOSTALL] ?? null, t0 = performance.now(); let n = 0, out, best = Infinity, still = 0, left = 0;
  for (;;) {
    const a = leftOut(ns); out = draw(n); n++; left = ns ? leftOut(ns) - a : 0;
    if (!ns || left === 0) return { out, whole: true, tries: n, leftOut: 0, ms: Math.round(performance.now() - t0) };
    if (left < best) { best = left; still = 0; } else still++;   /* progress: this try left out fewer than any before */
    if (still >= noProgress || performance.now() - t0 >= totalMs || n >= MAX_TRIES) return { out, whole: false, tries: n, leftOut: left, ms: Math.round(performance.now() - t0) };
    const t1 = performance.now(); await afterDrawn(1, { maxMs: Math.max(frameMs, 250), R: renderer });   /* at most one try a drawn frame, so a capture never doubles a frame's GPU work */
    while (ns.pending > 0 && performance.now() - t1 < waitMs && performance.now() - t0 < totalMs) await nap(frameMs);   /* then the pipelines it waits for (a held draw's window rolls meanwhile) */
  }
}
/** a capture that is kept only when whole: set/restore wrap each try, keep(out) is called only for a whole picture */
export async function captureWhole(renderer, { draw, set = null, restore = null, keep = null, ...o }) {
  const r = await drawWhole(renderer, (n) => { const was = set ? set(n) : undefined; try { return draw(n); } finally { if (restore) restore(was); } }, o);
  if (!r.whole) return { ...r, kept: false, value: null };
  return { ...r, kept: true, value: keep ? await keep(r.out) : r.out };
}
