// drawn-frame.js: THE ONE "DRAWN FRAME" COUNTER. @part job: the page's drawn-frame clock: a counter the render loop bumps only on a frame it really draws; and the GPU admission rolled its frame budget on a 16 ms wall clock too, so one long task admitted a new budget every 16 ms. Here the page's loop says when it draws (installSpeed S.frame calls markDrawn() on a frame it will draw), and every clock reads this one counter: drawnFrame() frames the page drew (0 before the first): the raw count, for readouts and tests frameNow(R) THE CLOCK every pacer and ledger reads: it moves once a drawn frame. At an on-demand REST (no draw for REST_MS) it moves once an animation frame instead, so nothing waits on a draw that is not coming (the edit queue ran one job a second at rest on the stale fallback; review finding 8a). Before a page loop owns it (no installSpeed): the renderer's animation frame; with no renderer at all (Node): null, and the caller keeps its own fallback. Monotonic: it never goes back. markDrawn() the page's loop: this frame is drawn (one call a drawn frame) drawnHooked() true once a page loop owns the counter afterDrawn(n, { maxMs, R }) a promise: the clock moved n times after now (true), or maxMs passed first (false) onDrawn(fn) fn() after every drawn frame; returns an unsubscribe sinceDrawn() ms since the page last drew (Infinity before its first draw); atRest(): THE CLOCK MOVES AT MOST ONCE AN ANIMATION FRAME. After a frame longer than REST_MS, a pacer that read frameNow() early in the next animation frame (before the page loop's markDrawn) rest-stepped the clock, and markDrawn stepped it again in the same animation frame: two budgets for one drawn frame, on every frame of a page under 4 fps. Now a rest step remembers its animation frame (restAnim); a markDrawn in that same animation frame counts the draw (n) but does not step the clock again (merged counts it). The state is one object on globalThis, so every copy of this module (a web/ copy, a second import path) reads the same counter. window.__drawnFrame { n, clock, rests, merged }. A REST NEEDS EVIDENCE THAT NOTHING DRAWS. two budgets for one drawn frame. Now the page is at rest when an animation frame STARTED after the last draw and drew nothing (drawnAnim: the renderer's animation frame of the last draw; an on-demand page's loop keeps ticking without drawing), or when nothing was drawn for LONG_REST_MS (a hidden tab, a page with no animation frame counter). A slow page's next animation frame draws, so between its frames it is never at rest.
export const REST_MS = 250, LONG_REST_MS = 1000;
const D = (globalThis.__drawnFrame ??= { n: 0, clock: 0, hooked: false, at: 0, anim: null, restAnim: null, drawnAnim: null, rests: 0, merged: 0, subs: new Set() });
D.restAnim ??= null; D.merged ??= 0; D.drawnAnim ??= null;   /* a state an older copy of this module made */
const now = () => globalThis.performance?.now?.() ?? Date.now();
const rendererOf = (R) => R ?? globalThis.BUILD?.renderer ?? globalThis.lensHost?.renderer ?? globalThis.__meshletRenderer ?? null;
/* while frame-pace.js holds the loop for the card, the page is not resting: no rest steps, atRest false (up to LONG_REST_MS) */
const held = () => { try { return globalThis.__framePaceHold?.() === true; } catch (e) { return false; } };
const animOf = (R) => { const f = rendererOf(R)?.info?.frame; return typeof f === 'number' ? f : null; };
export const drawnFrame = () => D.n;
export const drawnHooked = () => D.hooked;
export function hookDrawn() { D.hooked = true; return D; }
export function markDrawn() {
  const a = animOf(null); D.hooked = true; D.n++;
  if (a != null && a === D.restAnim) { D.merged++; D.rests = Math.max(0, D.rests - 1); } else D.clock++;   /* budgets-2: this animation frame already stepped the clock (a rest step read before the draw): one step, not two */
  D.restAnim = null; D.at = now(); D.anim = a; D.drawnAnim = a;
  for (const f of [...D.subs]) { try { f(D.n); } catch (e) { /* one subscriber never stops the frame */ } } return D.n;
}
export function onDrawn(fn) { D.subs.add(fn); return () => D.subs.delete(fn); }
/** the frame clock: drawn frames when a page loop owns it (animation frames at a rest), else the renderer's animation frame, else null */
export function frameNow(R = null) {
  if (!D.hooked) return animOf(R);
  if (now() - D.at > REST_MS && !held()) { const a = animOf(R); if (a != null && a !== D.anim) { D.anim = a; D.restAnim = a; D.clock++; D.rests++; } }   /* a rest: the clock steps on animation frames (restAnim: a draw later in this animation frame does not step it again) */
  return D.clock;
}
/** ms since the page last drew (Infinity before its first draw, or when no loop owns the clock) */
export const sinceDrawn = () => (D.hooked && D.at > 0 ? now() - D.at : Infinity);
/*
 * the page is at a REST: no loop owns the clock; or nothing drawn for REST_MS AND an animation frame started since the last draw without drawing; or nothing drawn for LONG_REST_MS.
 * A page that draws, however slowly, is not at rest between its frames
 */
export const atRest = () => {
  if (!D.hooked) return true; const since = sinceDrawn(); if (since > LONG_REST_MS) return true; if (!(since > REST_MS) || held()) return false;
  const a = animOf(null); return a != null && D.drawnAnim != null && a !== D.drawnAnim;
};
/** resolve true once the clock moved n times after now, false after maxMs (rAF plus a timer: a covered window has no rAF) */
export function afterDrawn(n = 1, { maxMs = 1000, R = null } = {}) {
  return new Promise((res) => {
    const f0 = frameNow(R), t0 = now(); let done = false, tm = 0;
    const fin = (v) => { if (done) return; done = true; clearTimeout(tm); res(v); };
    if (f0 == null) { tm = setTimeout(() => fin(false), 0); return; }   /* no clock at all (Node, no renderer): the next task, as the callers did before */
    const look = () => { if (done) return; const f = frameNow(R); if (f != null && f - f0 >= n) return fin(true); if (now() - t0 >= maxMs) return fin(false); if (typeof requestAnimationFrame === 'function') requestAnimationFrame(look); else setTimeout(look, 16); };
    look(); tm = setTimeout(() => fin((frameNow(R) ?? f0) - f0 >= n), maxMs);
  });
}
/** a test resets the counter (never a page) */
export function resetDrawn() { D.n = 0; D.clock = 0; D.hooked = false; D.at = 0; D.anim = null; D.restAnim = null; D.drawnAnim = null; D.rests = 0; D.merged = 0; D.subs.clear(); }
