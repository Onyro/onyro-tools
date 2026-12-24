// @part job: A timer can expire a tap, never supply a frame.
export function tapFrame(read = () => undefined, maxMs = 3000) {
  return new Promise((resolve, reject) => {
    const taps = (globalThis.__frameTaps ??= []);
    let active = true;
    const finish = () => {
      if (!active) return false;
      active = false;
      clearTimeout(timeout);
      const index = taps.indexOf(tap);
      if (index >= 0) taps.splice(index, 1);
      return true;
    };
    const tap = (canvas) => {
      if (!finish()) return;
      try { resolve(read(canvas)); } catch (err) { reject(err); }
    };
    const timeout = setTimeout(() => {
      if (finish()) reject(new Error('No Builder frame was drawn in time'));
    }, maxMs);
    taps.push(tap);
    try { globalThis.__speed?.onDemand?.wake?.(400); } catch (err) { /* no speed layer */ }
  });
}

/** Run `fn` on the next animation frame OR after `ms`, whichever comes first (a covered or hidden window has no rAF: never arm with rAF alone). Returns a cancel function. */
export function frameOrTimer(fn, ms = 500) {
  let done = false, id = 0, timer = 0;
  const stop = () => { done = true; clearTimeout(timer); if (id) globalThis.cancelAnimationFrame?.(id); };
  const fire = () => { if (done) return; stop(); fn(); };
  if (globalThis.requestAnimationFrame) id = globalThis.requestAnimationFrame(fire);
  timer = setTimeout(fire, ms);
  return () => { if (!done) stop(); };
}
export async function waitDrawnFrames(count, maxMs = 3000) {
  const deadline = performance.now() + maxMs;
  for (let i = 0; i < count; i++) {
    const remaining = deadline - performance.now();
    if (remaining <= 0) throw new Error('Builder frames did not settle in time');
    await tapFrame(undefined, remaining);
  }
}
