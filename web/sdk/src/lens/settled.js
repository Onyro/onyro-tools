// settled.js: the one ready signal. window.__settled turns true once everything the version places is placed and drawn: the load hold is live, the recipe fields, the far tiers, the tufts and the trees are grown, every item Add puts in is made and grown (none left behind a time cap), the photo light is fitted, no pipeline is compiling and nothing new was built or shown for QUIET_MS. Pictures, benches and checks wait for it, never for a timer. const st = createSettled(read, { capMs }) read() -> [{ id, ok }] the page's conditions window.__settled: false | true | 'cap' (the cap passed with something still missing: __settledInfo.waiting names it); window.__settledInfo: { ms, waiting, conditions } It is decided once a load: a settled scene stays settled (a later edit or a rebuild is the person's own change, not the load's). ONE MEANING FOR THE CAP. The cap is a FAILED load, never settled and never permission. Every page that reports its load writes, through noteSettle (web/build-loading.js and createSettled below): window.__settled true | false | 'cap' the live bit window.__settledOnce true once the page has settled at least once in this load, LATCHED (a later flip, a cap or a busy thread never clears it; a new load does) window.__loadState 'loading' | 'settled' | 'failed' | 'cancelled' the load's typed state: 'settled' latched, 'failed' the cap with nothing settled, 'cancelled' a load given up (a scene replaced, the page hidden) events 'lens:settled' (only on true), 'lens:loading' (back to false), 'lens:capped' (the cap: EVERY reader in sdk/src and web goes through these. Two kinds of reader: permission: settledOnce() only; a cap, a cancel or no report at all is a no, said with loadWhy() end of wait (the scene's own light, clouds, eye key, lamps, contact AO, the pending-pipeline watchdog, the on-demand frame: work that waits for the load but must not wait for ever): loadQuiet(), nothing is loading NOW (settled now, or failed at its cap: nothing more comes of this load); live like the bit, never "settled" and never permission: a failed load stays 'failed' in loadState() and on the chip. These waits have no timer of their own in place of the cap any more (the cap is their bound). loadingNow() is its opposite lens/load-state.js (fix3-paint-queue's reader over this file) is retired into loadWhy() here: one module for the contract. a third kind of reader, OPTIONAL GPU WORK (a probe rebuild, light kernels, contact AO): loadRested(), a true settle, never a failed load; the few recovery cases a failed load may run are named in RECOVERY with their own limit (recoveryGate); a re-load after a settle is bounded by RELOAD_CAP_MS (loadStalled, 'lens:stalled').
export const QUIET_MS = 1500, SETTLE_CAP_MS = 420000;
export const LOAD_STATES = ['loading', 'settled', 'failed', 'cancelled'];
/** the page settled at least once in this load (latched). A page that only writes __settled (an older page) counts its live true */
export const settledOnce = (W = globalThis) => W?.__settledOnce === true || W?.__settled === true;
/** the page is settled now (the live bit; never the cap) */
export const settledNow = (W = globalThis) => W?.__settled === true;
/** the load's typed state, or null on a page that reports no load at all (no __settled, no __loadState) */
export function loadState(W = globalThis) {
  if (settledOnce(W)) return 'settled';   /* fix3-integrate: the latch first (load-state.js's rule): a page settled once stays settled, whatever the live bit or a stale typed state says */
  const L = W?.__loadState; if (LOAD_STATES.includes(L)) return L;
  const S = W?.__settled; return S === true ? 'settled' : S === 'cap' ? 'failed' : S === false ? 'loading' : null;
}
/* a page that reports its load at all; a page that never says anything is null in loadState */
export const reportsLoad = (W = globalThis) => loadState(W) !== null;
/*
 * A RE-LOAD HAS A BOUND TOO. The settle cap is only for a load that never settled;
 * (a carpet, a new shader), and a re-load that never ended left loadingNow() true for ever (the readers' own 150 to 180 s timers are gone since fix3-integrate). RELOAD_CAP_MS after the flip the
 * page writes window.__loadStalled { since, ms, waiting } (noteStall, 'lens:stalled'); the wait then ends (loadQuiet), the chip says so, and the next true settle or the next flip clears it.
 * Permission is untouched: settledOnce stays the latch, a stall is never a settle
 */
export const RELOAD_CAP_MS = 180000;
/** a page that settled once and whose later re-load has passed its bound (and is not settled again) */
export const loadStalled = (W = globalThis) => !settledNow(W) && settledOnce(W) && !!W?.__loadStalled;
/** the re-load passed its bound: writes __loadStalled and returns 'lens:stalled' to dispatch (null when the page is settled now, never settled, or already stalled) */
export function noteStall(W, info = {}) { if (settledNow(W) || !settledOnce(W) || W.__loadStalled) return null; W.__loadStalled = { since: info.since ?? null, ms: info.ms ?? null, waiting: info.waiting ?? [] }; return 'lens:stalled'; }
/* nothing is loading now: settled now, failed at its cap, or a re-load stalled past its bound (nothing more comes of it). Live. For a wait that must end; NEVER permission */
export const loadQuiet = (W = globalThis) => settledNow(W) || loadState(W) === 'failed' || loadStalled(W);
/*
 * "THE LOAD IS OVER" HAS TWO NAMED MEANINGS, so a failed load never starts optional GPU work.
 * loadRested(W)          OPTIONAL GPU work after a load (a probe rebuild, light kernels, contact AO, the still): a TRUE settle now, or a page that settled once whose later re-load stalled past its
 * bound. Never on a failed load (a capped page is still bringing things in: its optional work stays off) and never on a page that says nothing (its reader keeps its own fallback)
 * recoveryGate(kase)     the few RECOVERY cases that may run on a failed load (nothing more comes of it, and the page must not stay broken), each with its own limit, counted as recovery
 * ({ take(), used, limit, refused }); on a rested page the same work is ordinary and not counted
 */
/*
 * BACKGROUND WORK KEEPS A PAGE SETTLED (web/build-loading.js backgroundOnly: after the first settle, the warms' pipelines never re-open the load). Optional GPU work that the old
 * flip-back held off while the late kind-hook install, the meshlet copies or the still prebuilds compiled now asks backgroundBusy itself: budgetedCompile calls in flight (globalThis.__compileLock.active) or a
 * chip that names background work (window.__loadBackground). loadRested is that gate, so its readers (a probe rebuild, light kernels, contact AO, the still) wait as before
 */
export const backgroundBusy = (W = globalThis) => (W?.__compileLock?.active ?? 0) > 0 || !!W?.__loadBackground;
export const loadRested = (W = globalThis) => (settledNow(W) || loadStalled(W)) && !backgroundBusy(W);
export const RECOVERY = Object.freeze({ 'pipeline-restart': Object.freeze({ limit: 24, what: 'a pending pipeline with no start in flight is started again (nostall.js pending watchdog)' }) });
export function recoveryGate(kase, W = null) {
  const R = RECOVERY[kase]; if (!R) throw new Error('settled.js: no recovery case named ' + kase);
  const st = { kase, limit: R.limit, used: 0, refused: 0, what: R.what };
  /** may the work run now? rested: yes (ordinary); failed or stalled-quiet: yes as recovery while under the limit (counted); loading: no */
  st.take = () => { const w = W ?? globalThis; if (loadRested(w)) return true; if (!loadQuiet(w)) return false; if (st.used >= st.limit) { st.refused++; return false; } st.used++; return true; };
  return st;
}
/** the page reports a load and something is loading now (the old __settled === false) */
export const loadingNow = (W = globalThis) => reportsLoad(W) && !loadQuiet(W);
/*
 * fix-devlost-2: A DEADLINE NEVER FIRES A BURST WHILE THE PAGE LOADS. A batched rebuild that waits for a
 * busy condition (the tufts' one refresh waits for the adds) used to go anyway capMs after its first ask, in the middle of a load that had not finished: the whole ring remade at once on top of it.
 * Now: keep waiting while busy and either the cap has not passed or something is still loading (the load's own cap, 'failed', ends that). true = wait
 */
export function holdWhileLoading({ busy = false, since = 0, now = 0, capMs = 120000, W = globalThis, loading = () => loadingNow(W) } = {}) { return !!busy && (now - since < capMs || !!loading()); }
const LOAD_WHY = { loading: 'the scene is still loading', failed: 'the scene did not finish loading', cancelled: 'the scene load was cancelled' };
/** one short sentence for a held start (a chip, a deferral), or null once settled. A page that has said nothing yet is still loading (never a yes) */
export const loadWhy = (W = globalThis) => (settledOnce(W) ? null : LOAD_WHY[loadState(W) ?? 'loading'] ?? LOAD_WHY.loading);
/** a page's settle changed to v (true | false | 'cap'): writes the three globals and returns the event to dispatch (null when nothing is said). A cap after a settle is not a failed load (the load had settled) */
export function noteSettle(W, v) {
  W.__settled = v; if (v === true) W.__settledOnce = true; else W.__settledOnce = W.__settledOnce === true; W.__loadStalled = null;   /* fix4-desk: a settle or a new flip ends a stall */
  if (W.__loadState !== 'cancelled' || W.__settledOnce) W.__loadState = W.__settledOnce ? 'settled' : v === 'cap' ? 'failed' : 'loading';
  return v === true ? 'lens:settled' : v === 'cap' ? 'lens:capped' : 'lens:loading';
}
/** a load starts (a page's first load, or a scene replaced in place): everything back to loading, the latch cleared */
export function beginLoad(W = globalThis) { W.__settled = false; W.__settledOnce = false; W.__loadState = 'loading'; W.__loadCancelled = null; W.__loadStalled = null; }
/** a load given up before it settled (the page hides, a scene is replaced in place): 'cancelled', and 'lens:loadcancelled'; a settled load is not cancelled. -> true when it was */
export function cancelLoad(W = globalThis, why = 'cancelled') {
  if (settledOnce(W) || W.__loadState === 'cancelled') return false; W.__loadState = 'cancelled'; W.__loadCancelled = { why, at: Math.round(globalThis.performance?.now?.() ?? 0) };
  try { W.dispatchEvent?.(new CustomEvent('lens:loadcancelled', { detail: W.__loadCancelled })); } catch (e) { /* no events here */ } return true;
}
/*
 * every part the version places is placed, whatever still compiles (read from window.__settledInfo, which createSettled and the
 * a probe of the ground (carpet-far.js) compiles its one final ground then. Set on import.
 */
const COMPILE_IDS = ['compiling', 'compiles', 'shaders', 'pipelines'];
/* partsPlaced is not a settle and gives no permission: at the cap it answers that every part that will be placed has had its chance (the far probe compiles its one ground then) */
/*
 * gb-stall-12/13: THE LIFT-KEYED CONDITIONS, met only after the cover lifts:
 * while the cover's last stage runs (load-hold.js H.finishing) they are not waited for, or a reader of partsPlaced (the ground probe) waits for the lift that waits for it. A new condition that
 * waits for 'live' or !covering goes in this list
 */
export const LIFT_KEYED = ['hold', 'light'];
export function partsPlaced(W = globalThis) { const S = W.__settled; if (S === true || S === 'cap') return true; const c = W.__settledInfo?.conditions ?? [], fin = !!W.__loadHold?.finishing; return c.length > 0 && c.every((x) => x.ok || COMPILE_IDS.includes(x.id) || (fin && LIFT_KEYED.includes(x.id))); }
if (typeof globalThis !== 'undefined') globalThis.__lensPartsPlaced ??= () => partsPlaced(globalThis);

/*
 * what has to have arrived before the start view is the version's own picture. expect: what the version has, known from its scene.json before
 * the parts load ({ recipes, adds, light }): a part that is expected but not there yet is waited for (BUILD.add and BUILD.photoLight arrive after their modules load)
 */
export function builderSettled(getB, expect = {}) {
  let addP = null, addR = null, coatP = null, coatDone = false, nsKey = '', nsAt = performance.now(), lcSince = 0;
  return () => {
    const B = typeof getB === 'function' ? getB() : getB, out = []; if (!B?.camera) return [{ id: 'open', ok: false }];
    const H = globalThis.__loadHold; out.push({ id: 'hold', ok: !H || H.state === 'live' || H.state === 'measure' });
    const R = B.rec; if (R || expect.recipes) { const M = R?.marks ?? {}, grown = !!R && R.progress?.done === true && M.ready != null; out.push({ id: 'recipes', ok: grown }); out.push({ id: 'compiling', ok: !!R && (R.compiling ?? 0) === 0 });
      /* the photo's coat on the land (sdk/src/attrs/photo-coat.js) is laid after the recipes are ready, on its own: waited for too */
      if (grown && !coatP && R.photoCoatReady) coatP = Promise.resolve(R.photoCoatReady()).then(() => { coatDone = true; }, () => { coatDone = true; }); out.push({ id: 'coat', ok: !R?.photoCoatReady || coatDone }); }
    if (R?.groundDone) out.push({ id: 'ground', ok: !!R.groundDone() });   /* the ground that follows the eye (terrain/follow-ground.js) is finished: every speed probe waits on this too */
    if (B.add?.settled && !addP) addP = B.add.settled(SETTLE_CAP_MS).then((r) => { addR = r ?? { grown: true }; }, () => { addR = { grown: false }; });
    if (B.add || expect.adds) out.push({ id: 'adds', ok: !!addR?.grown });
    /*
 * an item that builds in parts where the camera is (a villa's rooms and furniture, villas.js loading()) is waited for too: the settle, and so the still, the
 * shadow maps it holds and Lamp shadows, come only once it stands. A move that starts a new part sets the page back to loading (web/build-loading.js)
 */
    if (addR && LIGHT_SETTLE && B.add?.items?.values) { let what = null; for (const it of B.add.items.values()) { let w = null; try { w = it?.h?.loading?.() ?? null; } catch { w = null; } if (w) { what = w; break; } } out.push({ id: 'building', ok: !what, what }); }
    const PL = B.photoLight; if (PL || expect.light) out.push({ id: 'light', ok: !!PL && (!!PL.settled || !!H?.lightFitted || (!!PL.why && !PL.on)) });
    const ns = B.progressive?.ns, now = performance.now();
    if (ns) { const k = ns.pending + ':' + ns.stats.built + ':' + (ns.stats.revealed ?? 0) + ':' + ns.stats.deferred; if (k !== nsKey) { nsKey = k; nsAt = now; } out.push({ id: 'compiles', ok: ns.pending === 0 && now - nsAt > QUIET_MS }); }
    const T = R?.tufts?.stats?.(); if (T && !T.surface) out.push({ id: 'tufts', ok: (T.queued ?? 0) === 0 });
    /*
 * THE LIGHT CACHE HAS LEARNED THE VIEW (light-cache.js learning()): the page read as settled while the cache still traced, so a picture taken then (and the still
 * the page held) caught the light part way: View 1's frame fell 14 % in the 30 s after the settle, the trunk 12 %. Asked only while the page is not settled (a settled page is never
 * set back to loading by the light alone: a walk would flash the chip), and waited for at most LC_WAIT_MS once everything else is ready. OFF by default (?lcsettle=1 on):
 */
    const LC = globalThis.__lightCache; if (LC?.learning && LC_SETTLE) { const W = globalThis, rest = out.every((c) => c.ok), why = W.__settled === true ? null : LC.learning();
      if (!why || !rest) lcSince = 0; else lcSince ||= now; out.push({ id: 'lightcache', ok: !why || (lcSince > 0 && now - lcSince > LC_WAIT_MS), what: why }); }
    return out;
  };
}
export const LC_WAIT_MS = 30000;
const LIGHT_SETTLE = typeof location === 'undefined' || !/[?&]lightsettle=0(&|$)/.test(location.search ?? ''), LC_SETTLE = typeof location !== 'undefined' && /[?&]lcsettle=1(&|$)/.test(location.search ?? '');

/** o.onSettled(info) on a true settle only; o.onCapped(info) at the cap (a failed load: never treated as settled) */
export function createSettled(read, o = {}) {
  const capMs = o.capMs ?? SETTLE_CAP_MS, t0 = performance.now(), W = o.window ?? globalThis;
  beginLoad(W); W.__settledInfo = { ms: null, waiting: ['open'], conditions: [] };
  let okSince = null, stopped = false;
  const tick = () => {
    if (stopped) return; const now = performance.now(); let c = []; try { c = read() ?? []; } catch (e) { c = [{ id: 'read', ok: false, error: String(e?.message ?? e) }]; }
    const waiting = c.filter((x) => !x.ok).map((x) => x.id); W.__settledInfo = { ms: null, waiting, conditions: c };
    if (!waiting.length && c.length) { okSince ??= now; if (now - okSince >= QUIET_MS) { noteSettle(W, true); W.__settledInfo.ms = Math.round(now - t0); stopped = true; o.onSettled?.(W.__settledInfo); return; } }
    else okSince = null;
    if (now - t0 > capMs) { noteSettle(W, 'cap'); W.__settledInfo.ms = Math.round(now - t0); W.__settledInfo.capped = true; stopped = true; console.warn('[settled] the cap passed, still waiting for: ' + waiting.join(', ')); o.onCapped?.(W.__settledInfo); return; }
    setTimeout(tick, 250);   /* a timer, not a frame: a hidden pane draws no frames and must still say what it waits for */
  };
  tick();
  return { get settled() { return W.__settled; }, get info() { return W.__settledInfo; }, stop() { stopped = true; } };
}
