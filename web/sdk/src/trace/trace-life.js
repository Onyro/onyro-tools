// trace-life.js: the traced photo's lifetime. @part job: one mount's timers, frames, listeners and disposers, ended together; the one detachable render hook a renderer keeps for every mount; pure, node-testable Before: each mount wrapped renderer.render again (a wrapper over a wrapper, never taken off, quiet only through a flag), the scene-edit listener stayed until another mount, a 120 ms edit poll and the edit batch's timers ran on, and a rebuild or a pass already awaiting the card or the worker resumed after dispose and allocated again. Now: createLife() -> L one per mount: L.timeout / L.interval / L.frame (cancelled by L.end), L.own(fn) (run by L.end, last first), L.dead, L.gen (a mount number, page-wide), L.stale(g) (true once ended, or once bump() made a newer generation: work awaited across it stops), L.after(promise) (resolves only while alive, else a STALE throw) renderHook(renderer) -> H one wrapper a renderer keeps for its whole life (a Symbol on it); H.add(fn) -> off: a mount subscribes and unsubscribes, never wraps; other hooks over or under it stay retireAfter(fn, { frames, device, frame }) dispose after `frames` frames and the queue's submitted work (the replacement is bound first); gpu-admit.js retire when the page has it
export const STALE = Symbol.for('trace.stale');
let MOUNTS = 0;

export function createLife({ setT = (f, ms) => setTimeout(f, ms), clearT = (t) => clearTimeout(t), setI = (f, ms) => setInterval(f, ms), clearI = (t) => clearInterval(t),
  raf = globalThis.requestAnimationFrame ? (f) => globalThis.requestAnimationFrame(f) : (f) => setTimeout(() => f(Date.now()), 16),
  caf = globalThis.cancelAnimationFrame ? (id) => globalThis.cancelAnimationFrame(id) : (id) => clearTimeout(id) } = {}) {
  const timers = new Set(), intervals = new Set(), frames = new Set(), owned = []; let dead = false, gen = 0; const mount = ++MOUNTS;
  const L = {
    mount,
    get dead() { return dead; },
    get gen() { return gen; },
    /** a newer generation: work awaited from before it is stale (a restart, a new scene) */
    bump() { return ++gen; },
    stale(g = gen) { return dead || g !== gen; },
    timeout(fn, ms = 0) { if (dead) return 0; const t = setT(() => { timers.delete(t); if (!dead) fn(); }, ms); timers.add(t); return t; },
    clearTimeout(t) { if (timers.delete(t)) clearT(t); },
    interval(fn, ms) { if (dead) return 0; const t = setI(() => { if (!dead) fn(); }, ms); intervals.add(t); return t; },
    clearInterval(t) { if (intervals.delete(t)) clearI(t); },
    frame(fn) { if (dead) return 0; const id = raf((ts) => { frames.delete(id); if (!dead) fn(ts); }); frames.add(id); return id; },
    /** the next frame as a promise (rejects with STALE once ended) */
    nextFrame() { return new Promise((ok, no) => { if (dead) { no(STALE); return; } let done = false; const off = L.own(() => { if (!done) { done = true; no(STALE); } });
      let t = 0; const go = () => { if (done) return; done = true; off(); L.clearTimeout(t); if (dead) no(STALE); else ok(); }; L.frame(go); if (!done) t = L.timeout(go, 100); }); },
    own(fn) { if (dead) { try { fn(); } catch { /* already gone */ } return () => {}; } owned.push(fn); return () => { const i = owned.indexOf(fn); if (i >= 0) owned.splice(i, 1); }; },
    /** a promise awaited across this mount: its value only while the mount (and the generation it started in) is alive */
    async after(p, g = gen) { const v = await p; if (dead || g !== gen) throw STALE; return v; },
    end() {
      if (dead) return false; dead = true; gen++;
      for (const t of timers) clearT(t); for (const t of intervals) clearI(t); for (const id of frames) caf(id); timers.clear(); intervals.clear(); frames.clear();
      for (const fn of owned.splice(0).reverse()) { try { fn(); } catch (e) { try { console.warn('[trace life] dispose', e?.message ?? e); } catch { /* no console */ } } }
      return true;
    },
    stats() { return { mount, dead, gen, timers: timers.size, intervals: intervals.size, frames: frames.size, owned: owned.length }; },
  };
  return L;
}
export const isStale = (e) => e === STALE;

const HOOK = Symbol.for('trace.renderHook');
/** the renderer's one hook: render as it was, then each subscriber with (renderer, args); installed once, never taken off, empty when no mount listens */
export function renderHook(renderer) {
  let H = renderer[HOOK];
  if (H) return H;
  const subs = new Set(), render0 = renderer.render;
  const hooked = function (...a) { const r = render0.apply(this, a); if (subs.size) for (const fn of [...subs]) { try { fn(this, a); } catch (e) { try { console.warn('[trace hook]', e?.message ?? e); } catch { /* no console */ } } } return r; };
  renderer.render = hooked;
  H = { add(fn) { subs.add(fn); return () => subs.delete(fn); }, get count() { return subs.size; }, hooked, render0 };
  try { Object.defineProperty(renderer, HOOK, { value: H, configurable: true }); } catch { renderer[HOOK] = H; }
  return H;
}

/** dispose after the replacement is bound: `frames` frames, then the device queue's submitted work done. The page's gpu-admit ledger (audit-speed) does it when present */
export function retireAfter(fn, { frames = 2, device = null, frame = null } = {}) {
  const A = globalThis.__gpuAdmitLedger; if (A?.retire && !frame) { A.retire(fn, { frames, device }); return; }
  let left = Math.max(0, frames | 0), ran = false; const done = () => { if (ran) return; ran = true; try { fn(); } catch { /* already gone */ } };
  const fence = () => { const q = device?.queue; if (q?.onSubmittedWorkDone) q.onSubmittedWorkDone().then(done, done); else done(); };
  const tick = frame ?? ((f) => { let d = false; const go = () => { if (!d) { d = true; f(); } }; if (typeof requestAnimationFrame === 'function') requestAnimationFrame(go); setTimeout(go, 100); });
  const step = () => { if (left-- <= 0) { fence(); return; } tick(step); };
  step();
}
