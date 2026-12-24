// settle-turns.js: ONE POST-SETTLE START A DRAWN FRAME. The SimpleLand batch checks stopped on one long frame right after the settle. Since fix3-integrate moved the light readers' own 150 s and 180 s timers onto the one settle contract, and fix-still-view made the starts that waited for a 20 fps rest wait for the camera alone, every reader that waited for the settle saw it in the SAME frame (the light cache, the probe field, the sky occlusion, the eye key, the cloud drift, the sky warm, the still copies, the look-change retry and gate, the warm list) and started its work together. Now each asks for a TURN; A turn is latched for the load (a later flip of the live bit keeps it; a new load clears them all). With no clock at all (Node, no renderer) one per IDLE_MS. A hidden page's clock stands still: The turn gates only the START; its compiles still go through nostall's pipe budget. turn(id) -> true once this id has its turn (asks for one when it has not) ready(id, cond) -> cond() && turn(id): a polling reader's whole gate (it asks only while cond holds) whenTurn(id, { cond, pollMs, capMs }) -> Promise<boolean>: true at the turn, false when capMs passed first state() -> { gen, granted: [{ id, frame, at, nextMs }], waiting: [ids] } window.__settleTurns
import { frameNow, onDrawn } from '../speed/drawn-frame.js';
import { settledOnce } from './settled.js';
/** the order: what is seen first (the sky and the light), then the shade, then the extras nobody sees at once */
export const TURN_ORDER = Object.freeze({ 'sky-warm': 10, 'light-cache': 20, 'sky-occlusion': 30, 'eye-key': 40, 'probe-field': 50, 'clouds-drift': 60, 'post-retry': 70, 'post-gate': 75, 'still-prebuild': 80, 'warm-note': 90 });
export const IDLE_MS = 1000;
export function createSettleTurns({ frame = () => frameNow(), now = () => (globalThis.performance?.now?.() ?? Date.now()), W = globalThis, subscribe = onDrawn, idleMs = IDLE_MS, order = TURN_ORDER } = {}) {
  const S = { gen: 0, granted: new Map(), asks: new Map(), lastFrame: null, lastAt: -Infinity, seen: false, subbed: false, log: [] };
  /* a new load (the latch went from settled back to not settled: beginLoad) clears every turn */
  const genCheck = () => { const s = settledOnce(W); if (s) S.seen = true; else if (S.seen) { S.seen = false; S.gen++; S.granted.clear(); S.asks.clear(); S.lastFrame = null; } };
  const note = (f, t) => { const L = S.log; const last = L[L.length - 1]; if (last && last.nextMs == null && (f == null || f !== last.frame)) last.nextMs = Math.round(t - last.at); };
  function pump() {
    genCheck(); const f = frame(), t = now(); note(f, t); if (!S.asks.size) return null;
    if (f != null ? f === S.lastFrame : t - S.lastAt < idleMs) return null;   /* one a drawn frame (or one per idleMs with no clock) */
    let best = null;
    for (const [id, a] of S.asks) { if (f != null && a.frame === f) continue; if (!best || a.order < best.order || (a.order === best.order && a.seq < best.seq)) best = { id, ...a }; }   /* only an ask from an earlier frame: everyone who asks in the settle's frame is ranked together */
    if (!best) return null;
    S.asks.delete(best.id); S.granted.set(best.id, { frame: f, at: t }); S.lastFrame = f; S.lastAt = t;
    S.log.push({ id: best.id, frame: f, at: Math.round(t), waitedFrames: f != null && best.frame != null ? f - best.frame : null, nextMs: null }); if (S.log.length > 40) S.log.shift();
    return best.id;
  }
  let seq = 0;
  const sub = () => { if (S.subbed || typeof subscribe !== 'function') return; S.subbed = true; try { subscribe(() => { pump(); }); } catch (e) { /* no clock to follow */ } };
  /** true once id has its turn; otherwise asks (an ask is kept until it is granted) */
  function turn(id) {
    genCheck(); if (S.granted.has(id)) return true; sub();
    if (!S.asks.has(id)) S.asks.set(id, { order: order[id] ?? 100, frame: frame(), at: now(), seq: seq++ });
    pump(); return S.granted.has(id);
  }
  const ready = (id, cond = () => true) => { let c = false; try { c = !!cond(); } catch (e) { c = false; } return c && turn(id); };
  function whenTurn(id, { cond = () => true, pollMs = 50, capMs = Infinity, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
    const t0 = now();
    return (async () => { for (;;) { if (ready(id, cond)) return true; if (now() - t0 >= capMs) return false; await sleep(pollMs); } })();
  }
  const state = () => ({ gen: S.gen, granted: S.log.slice(), waiting: [...S.asks.keys()] });
  return { turn, ready, whenTurn, pump, state, S };
}
/** the page's one scheduler (one object on globalThis, so a second copy of this module shares it) */
export const settleTurns = () => (globalThis.__settleTurnsApi ??= (() => { const T = createSettleTurns(); globalThis.__settleTurns = T; return T; })());
/** shorthands for the readers */
export const settleReady = (id, cond) => settleTurns().ready(id, cond);
export const whenSettleTurn = (id, o) => settleTurns().whenTurn(id, o);
