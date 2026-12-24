// compile-retry.js: A FAILING compileAsync IS NEVER RETRIED EVERY FRAME (CLAUDE.md trap; a throwing compileAsync leaves three's state raised). One gate a caller asks before it compiles: never while its own compile is in flight, after a failure not before backoffMs have passed, at most `retries` retries, then it stops for good (the caller draws as before). const G = createRetryGate({ retries: 1, backoffMs: 4000 }); if (G.canStart(now)) { G.start(); run().then(() => G.done(true, now), () => G.done(false, performance.now())); } G.stopped (gave up), G.fails, G.inFlight
export function createRetryGate({ retries = 1, backoffMs = 4000 } = {}) {
  const S = { inFlight: false, fails: 0, stopped: false, failAt: -Infinity };
  return {
    canStart(now) { return !S.inFlight && !S.stopped && now - S.failAt >= (S.fails ? backoffMs : 0); },
    start() { S.inFlight = true; },
    done(ok, now) { S.inFlight = false; if (ok) S.fails = 0; else { S.fails++; S.failAt = now; if (S.fails > retries) S.stopped = true; } },
    get inFlight() { return S.inFlight; }, get fails() { return S.fails; }, get stopped() { return S.stopped; },
  };
}
