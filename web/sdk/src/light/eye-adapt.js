// eye-adapt.js: THE EYE ADAPTS. Walking off a sunny beach into a villa room the picture slowly brightens like a real camera's auto exposure, and dims fast stepping out. The fitted exposure stay the base it adapts around. const eye = createEyeAdapt({ THREE, TSL, renderer }) eye.setSource(texture): the frame's own colour (the scene pass's output texture), read, never drawn again eye.factor a node: 2^(the adapted stops); exactly 1 while adapt is 0 (the picture identical to today) eye.set(adapt) 0..1 (0 = off: no pass runs); eye.after(): once a frame after the picture is drawn; eye.hold(on): held eye.state the async mirror every 8 frames: { ev (applied stops), target, avg, key } (for checks and the JS grade) How: one compute over a 128 x 72 grid of the frame (bilinear taps of the colour already drawn), 64 log2 bins from -10 to +6 EV (four copies against atomic contention); a second, single-thread compute takes the mean of the 50 to 95 % band, and eases the stops toward adapt x (key - mean), held to evMin..evMax so night and caves stay dark. The key is the mean the first settled frame after the switch went on (the start view, which the photo fit made right): on the beach the picture is today's. Brightening tau 0.6 s (90 % in 1.4 s), darkening tau 0.22 s (90 % in 0.5 s), as an eye opens slowly and closes fast. Reduced motion: no slow fade, the stops jump. a floor joins the relative key: a frame metered darker than floorEV (-4.2 EV) opens up to evMaxNight (+6) stops toward it, so dusk and night brighten like an eye's even when the start view was itself at night; nothing lifts a pitch-black frame (floorDark -12). Dark adapt stays the slow one (tauUp 0.4 s against tauDown 0.22 s). The camera card's Adapt slider scales both. Nothing is read back in the loop; the factor stays on the GPU (a storage buffer the finishing shader reads).

import { settleReady } from '../lens/settle-turns.js'; /* settle-stagger: one post-settle start a drawn frame (settle-turns.js) */
import { loadQuiet, reportsLoad } from '../lens/settled.js';   /* fix3-integrate: the one load contract (a cap is a failed load, never settled) */
const GW = 128, GH = 72, BINS = 64, COPIES = 4, EV0 = -10, EVR = 16;

/*
 * the camera-rest bookkeeping as a pure step. still = seconds the camera has rested, run = seconds the eye has kept moving at rest;
 * settling = the eye freezes under a formed still: only when the still is not live and the eye is not moving, or it has had runMax seconds at rest to land. The still waits for the eye (eye.after resets it while it moves)
 */
export function eyeRestStep({ still, run, moved, dt, moving, runMax = 5, stillLive = false }) {
  still = moved ? 0 : still + dt; if (still < 0.5) run = 0; else if (moving) run += dt;
  return { still, run, rest: still > 0.5, settling: !stillLive && (!moving || run >= runMax) };
}

/*
 * THE KEY, TAKEN ONLY ON A SETTLED FRAME AT REST. One step per meter reading that came back:
 * settled = the page reads settled, restMs = how long the camera has stood where it stands, sameRest = the reading was metered in this same rest (no move since it was asked), valid = the
 * meter saw pixels; a reading is a candidate only then, and the key is taken when two candidates in a row agree within tol EV (the frame has stopped changing): their mean. Anything else
 * drops the candidate, so a frame of a flight, of the load or of an empty readback never keys
 */
export function eyeKeyStep({ settled, restMs, sameRest, valid, avg, prev = null, restMin = 1000, tol = 0.05 }) {
  if (!settled || !(restMs >= restMin) || !sameRest || !valid || !Number.isFinite(avg)) return { key: null, prev: null };
  if (prev != null && Math.abs(avg - prev) <= tol) return { key: (avg + prev) / 2, prev: null };
  return { key: null, prev: avg };
}

export function createEyeAdapt({ THREE, TSL, renderer, camera = null, evMin = -2, evMax = 2.5, tauUp = 0.4, tauDown = 0.22, darkEV = -9, band = 0.25, restSlow = 4, runMax = 5, floorEV = -4.2, evMaxNight = 6, floorDark = -12 }) {
  const { Fn, If, Loop, uniform, storage, instancedArray, instanceIndex, texture, float, uint, vec2, luminance, log2, exp, exp2, floor, clamp, max, min, select, atomicAdd, atomicLoad, atomicStore } = TSL;
  const U = { on: uniform(0), adapt: uniform(0), dt: uniform(0), anchor: uniform(1), evMin: uniform(evMin), evMax: uniform(evMax), tauUp: uniform(tauUp), tauDown: uniform(tauDown), darkEV: uniform(darkEV), band: uniform(band), rest: uniform(0), restSlow: uniform(restSlow), noLatch: uniform(0), floorEV: uniform(floorEV), evMaxNight: uniform(evMaxNight), floorDark: uniform(floorDark), ext: uniform(0), key: uniform(0), keyed: uniform(0), seq: uniform(0) };   /* ext 1 = the key is the page's (eyeKeyStep below), never taken on the GPU */
  const hist = instancedArray(BINS * COPIES, 'uint').toAtomic(), cnt = instancedArray(BINS, 'float'), st = instancedArray(8, 'float');   /* st: 0 applied stops, 1 mean EV, 2 key EV, 3 anchored, 4 target, 5 moving (the dead band's latch), 6 the reading's number (U.seq), 7 the pixels it weighed */
  const stR = storage(st.value, 'float', 8).toReadOnly();
  const factor = select(U.on.greaterThan(0.5).and(U.anchor.lessThan(0.5)), exp2(stR.element(0)), float(1));   /* 1 until the key is taken: a stale stop count never flashes when it turns on */
  const dummy = new THREE.DataTexture(new Uint8Array(4), 1, 1); dummy.needsUpdate = true;
  const src = texture(dummy);
  let kHist = null, kResolve = null, last = 0, frame = 0, held = false, busy = false, failed = false, moving = false, still = 0, run = 0; const camPrev = new Float32Array(16);
  const RM = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const state = { ev: 0, target: 0, avg: null, key: null, anchored: false, ms: null };
  const KEYED = typeof location === 'undefined' || !/[?&]eyekey=0(&|$)/.test(location.search ?? '');   /* ON by default (?eyekey=0: the old key, the first lit frame after the switch). d4 had it off: the one read at the settle missed on 2 of 4 loads and a frame of the flight keyed instead; now the key is read again until it lands (eyeKeyStep) and never while the camera moves */
  U.ext.value = KEYED ? 1 : 0; if (KEYED) U.anchor.value = 0; let restAt = 0, restNo = 0, pageFrames = 0, jump = 0, keySeq = 0, keyPrev = null, keyPrevAt = 0, keyBusy = false, keyTimer = null, settledOnce = false; const camSig = new Float64Array(7); state.keyLog = [];

  function build() {
    kHist = Fn(() => {
      const id = instanceIndex, x = id.mod(GW), y = id.div(GW);
      const p = vec2(float(x).add(0.5).div(GW), float(y).add(0.5).div(GH));
      const L = luminance(src.sample(p).level(0).rgb.max(0));
      const b = clamp(floor(log2(L.max(1e-6)).sub(EV0).mul(BINS / EVR)), 0, BINS - 1);
      atomicAdd(hist.element(uint(b).add(id.mod(COPIES).mul(BINS))), uint(1));
    })().compute(GW * GH);
    kResolve = Fn(() => {
      const tot = float(0).toVar();
      Loop(BINS, ({ i }) => {
        const n = uint(0).toVar();
        for (let c = 0; c < COPIES; c++) { n.addAssign(atomicLoad(hist.element(uint(i).add(c * BINS)))); atomicStore(hist.element(uint(i).add(c * BINS)), uint(0)); }
        cnt.element(i).assign(float(n)); tot.addAssign(float(n));
      });
      const lo = tot.mul(0.5), hi = tot.mul(0.95), cum = float(0).toVar(), s = float(0).toVar(), w = float(0).toVar();
      Loop(BINS, ({ i }) => {
        const n = cnt.element(i), ww = max(min(cum.add(n), hi).sub(max(cum, lo)), 0);
        s.addAssign(ww.mul(float(i).add(0.5).mul(EVR / BINS).add(EV0))); w.addAssign(ww); cum.addAssign(n);
      });
      If(w.greaterThan(0.5), () => {
        const avg = s.div(w).toVar(); st.element(6).assign(U.seq); st.element(7).assign(w);
        If(U.ext.greaterThan(0.5), () => { st.element(2).assign(U.key); st.element(3).assign(U.keyed); });   /* the page's key (and whether there is one yet) */
        If(U.ext.lessThan(0.5).and(U.anchor.greaterThan(0.5)).and(avg.greaterThan(EV0 + 1)), () => { st.element(2).assign(avg); st.element(3).assign(1); st.element(0).assign(0); st.element(5).assign(0); });
        If(st.element(3).greaterThan(0.5), () => {
          /* the dark guard: below darkEV (a cave, the night) the lift fades out over 3 stops, so darkness stays dark */
          const lift = U.evMax.mul(TSL.smoothstep(U.darkEV, U.darkEV.add(3), avg));
          /*
 * a floor on the metered mean. Where the picture sits darker than floorEV (dusk, night, a shuttered room) the eye opens up to
 * evMaxNight stops toward it, whatever the key was (the start view may itself be at night); the lift fades out over 3 stops above floorDark so a pitch-black frame stays black. The meter reads
 * the scene pass before the factor, so the loop is open (no feedback, no flicker). The relative part (a beach into a room) is unchanged
 */
          const fl = clamp(U.floorEV.sub(avg), 0, U.evMaxNight).mul(TSL.smoothstep(U.floorDark, U.floorDark.add(3), avg));
          const cur = st.element(0).toVar(), target = clamp(max(st.element(2).sub(avg).min(lift), fl).mul(U.adapt), U.evMin, U.evMaxNight).toVar();
          /*
 * a dead band with a latch. The eye starts moving only when the target is more than band
 * stops away and stops within 0.03; while the camera rests it moves restSlow times slower, so a picture that breathes a little never pumps
 */
          const err = target.sub(cur);
          /* a start when the target leaves the band, or while the camera moves and it is over 0.03 away; once inside 0.03 it holds until one of those */
          If(err.abs().greaterThan(U.band).or(U.rest.lessThan(0.5).and(err.abs().greaterThan(0.03))).and(U.noLatch.lessThan(0.5)), () => { st.element(5).assign(1); });
          If(err.abs().lessThan(0.03), () => { st.element(5).assign(0); });
          const tau = select(target.greaterThan(cur), U.tauUp, U.tauDown).mul(select(U.rest.greaterThan(0.5).and(err.abs().lessThan(U.band)), U.restSlow, float(1)));   /* no slowdown while it is still over the band away: it lands in about 1.5 s */
          const k = float(1).sub(exp(U.dt.negate().div(tau))).mul(st.element(5));
          st.element(0).assign(cur.add(err.mul(k))); st.element(4).assign(target);
        });
        st.element(1).assign(avg);
      });
    })().compute(1);
  }

  async function mirror() {
    if (busy) return; busy = true;
    try { const a = new Float32Array(await renderer.getArrayBufferAsync(st.value));
      Object.assign(state, { ev: a[0], avg: a[1], key: a[3] > 0.5 ? a[2] : null, anchored: a[3] > 0.5, target: a[4], latched: a[5] > 0.5 });
      if (state.anchored && U.anchor.value > 0.5) U.anchor.value = 0;
      moving = U.on.value > 0.5 && state.latched;
      if (moving) { globalThis.__speed?.onDemand?.wake?.(400); const S = globalThis.__still; if (S && S.state !== 'live' && run < runMax) S.reset?.(); }   /* keep frames coming while the eye moves (F2: none once it settles), and the still photo waits for the settled exposure: it averaged a picture still brightening and held it */
    } catch (e) { /* the mirror is for checks only */ } finally { busy = false; }
  }

  const eye = {
    /* how far by day and how fast; the night floor (evMaxNight) is its own */
    range(r = {}) { for (const k of ['evMin', 'evMax', 'tauUp', 'tauDown']) if (Number.isFinite(r[k])) U[k].value = r[k]; return eye; },
    U, factor, state, get on() { return U.on.value > 0.5; }, get adapt() { return U.adapt.value; },
    setSource(tex) { if (tex) src.value = tex; return eye; },
    /** adapt 0..1; 0 turns it off (exactly today's picture, no pass); turning it on anchors the key on the next settled frame */
    set(a) { a = Math.max(0, Math.min(1, +a || 0)); const was = U.on.value > 0.5, a0 = U.adapt.value; U.adapt.value = a; U.on.value = a > 0 ? 1 : 0; if (a > 0 && !was) { if (!KEYED) U.anchor.value = 1; else if (U.keyed.value > 0.5) jump = 3; last = 0; } if (a !== a0) run = 0;
      if (a !== a0) { globalThis.__still?.reset?.(); globalThis.__speed?.onDemand?.wake?.(400); } return eye; },   /* a change shows at once, never under an old still */
    /** a new key from the frame now (the start view changed, a new light) */
    reanchor() { if (KEYED) { U.keyed.value = 0; keyPrev = null; state.key = null; state.anchored = false; startKeyPoll(); } else U.anchor.value = 1; run = 0; return eye; },
    hold(on) { held = !!on; return eye; },
    after() {
      if (failed || src.value === dummy) return; const on = U.on.value > 0.5; if (KEYED && U.keyed.value < 0.5) { pageFrames++; tryKey(); } if (!on) return;
      const now = performance.now();
      let moved = false; if (camera) { const e = camera.matrixWorld.elements; let d = 0; for (let i = 0; i < 16; i++) { d += Math.abs(e[i] - camPrev[i]); camPrev[i] = e[i]; } moved = d >= 1e-4; }
      /*
 * THE KEY IS THE SETTLED START VIEW'S. It was the first lit frame after the switch went on: a frame of the load (the room before its walls stood) or of a camera
 * flight, so two loads of one view keyed apart and the room came out up to 1.8x brighter or darker. Now the key waits for the page to have settled with the camera at rest for a
 * second, and is read even while the eye is off (one meter pass on a few frames, once a page): the start view's own picture, as the photo fit made it. Turning the eye on later
 * starts from that key with the stops set at once to where they belong (jump), not eased in from nothing. Round 2: tryKey() below, every frame and on a timer while no key landed
 */
      if (!kHist) build();
      const dt = last ? Math.min(0.25, (now - last) / 1000) : 0; last = now;
      const S = globalThis.__still, rs = eyeRestStep({ still, run, moved, dt, moving, runMax, stillLive: !S || S.state === 'live' }); if (camera) { still = rs.still; run = rs.run; U.rest.value = rs.rest ? 1 : 0; }   /* resting = the camera unmoved for half a second */
      const settling = rs.settling;   /* the eye keeps moving up to runMax 5 s at rest while the still waits for it, then it freezes; the still never restarts for it */
      U.noLatch.value = settling && !jump ? 1 : 0; U.dt.value = !on ? 0 : jump ? (jump--, 1000) : held || settling ? 0 : RM ? 1000 : dt;
      /* held while a still photo rests on a settled exposure, and no new start under it: the still's own traced light darkens the shade the meter reads, the eye lifted, the still restarted, round and round */
      try { const t0 = (frame & 63) === 0 ? performance.now() : 0; renderer.compute([kHist, kResolve]); if (t0) state.ms = +(performance.now() - t0).toFixed(3); }
      catch (e) { console.warn('[eye-adapt] off:', e?.message ?? e); failed = true; U.on.value = 0; return; }
      if ((++frame & 7) === 0) mirror();
    },
    /** GPU time of the two passes alone, ms: one submission of 1 pair against one of 41, fastest of n each, the difference over 40 (the page's own frames and the queue's wait cancel out) */
    async measure(n = 5) { const dev = renderer.backend?.device; if (!dev || !kHist) return null; const dt0 = U.dt.value; U.dt.value = 0;
      const run = async (k) => { let best = Infinity; const list = []; for (let i = 0; i < k; i++) list.push(kHist, kResolve);
        for (let i = 0; i < n; i++) { await dev.queue.onSubmittedWorkDone(); const t0 = performance.now(); renderer.compute(list); await dev.queue.onSubmittedWorkDone(); best = Math.min(best, performance.now() - t0); } return best; };
      const one = await run(1), many = await run(41); U.dt.value = dt0; return { perFrame: +Math.max(0, (many - one) / 40).toFixed(4), one: +one.toFixed(3), many: +many.toFixed(3) }; },
    dispose() { kHist?.dispose?.(); kResolve?.dispose?.(); dummy.dispose(); },
  };
  /*
 * THE KEY, READ AGAIN UNTIL IT LANDS. d4:
 * racing), the anchor stayed armed and a frame of the flight into the room keyed instead (keys -2.48, -0.37, -1.12, -0.39 EV, View 9 2.0 x). Now the page keys the eye itself
 * (U.ext: the GPU never anchors): once the page has settled, with the camera standing still for a second, a meter pass reads the scene pass's colour as last drawn (no new frame
 * needed: a held still or an on-demand page that draws nothing gives it too), and the key is taken when two readings in a row, at least 400 ms apart and in the same rest, agree within
 * 0.05 EV (eyeKeyStep). It is tried every frame and every 250 ms (the timer covers a page that draws nothing) until it lands; a camera move drops a pending reading, so no frame of a
 * move ever keys. If the camera moves before the start view gave a key, the first rest after it keys (in the new place: the stops are 0 there, so nothing jumps). Cost: one 128 x 72
 * meter pass and an 8-float readback a few times a page, nothing once keyed
 */
  function restCheck(now) {
    if (!camera) { if (!restAt) restAt = now; return; } const p = camera.position, q = camera.quaternion, v = [p.x, p.y, p.z, q.x, q.y, q.z, q.w]; let d = 0;
    for (let i = 0; i < 7; i++) { d += Math.abs(v[i] - camSig[i]); camSig[i] = v[i]; } if (d >= 1e-5 || !restAt) { restAt = now; restNo++; keyPrev = null; }
  }
  const settledNow = () => { if (settleReady('eye-key', () => loadQuiet())) settledOnce = true; return settledOnce || (!reportsLoad() && pageFrames > 240); };   /* fix3-integrate: the load is quiet (settled, or failed at its cap): the key is read either way */
  function tryKey() {
    if (!KEYED || failed || src.value === dummy || U.keyed.value > 0.5) return; const now = performance.now(); restCheck(now);
    if (keyBusy || busy || !settledNow() || now - restAt < 1000 || (keyPrev != null && now - keyPrevAt < 400)) return;
    try { if (!kHist) build(); const seq = ++keySeq, rest = restNo, d0 = U.dt.value; U.seq.value = seq; U.dt.value = 0; renderer.compute([kHist, kResolve]); U.dt.value = d0; keyBusy = true;
      renderer.getArrayBufferAsync(st.value).then((buf) => { const a = new Float32Array(buf), t = performance.now(); restCheck(t);
        const r = eyeKeyStep({ settled: settledNow(), restMs: t - restAt, sameRest: rest === restNo, valid: a[6] === seq && a[7] > 0.5, avg: a[1], prev: keyPrev });
        state.keyLog.push([Math.round(t), +a[1].toFixed(3), a[6] === seq ? 1 : 0, rest === restNo ? 1 : 0]); if (state.keyLog.length > 40) state.keyLog.shift();
        if (r.key != null && U.keyed.value < 0.5) { U.key.value = r.key; U.keyed.value = 1; Object.assign(state, { key: r.key, anchored: true, keyedAt: Math.round(t), keyTries: seq }); stopKeyPoll(); if (U.on.value > 0.5) globalThis.__speed?.onDemand?.wake?.(400); }
        else { keyPrev = r.prev; keyPrevAt = t; } })
        .catch(() => { /* the next try reads again */ }).finally(() => { keyBusy = false; }); }
    catch (e) { console.warn('[eye-adapt] key:', e?.message ?? e); failed = true; U.on.value = 0; }
  }
  function startKeyPoll() { if (KEYED && !keyTimer && typeof setInterval === 'function') keyTimer = setInterval(tryKey, 250); }
  function stopKeyPoll() { if (keyTimer) { clearInterval(keyTimer); keyTimer = null; } }
  startKeyPoll(); const dispose0 = eye.dispose; eye.dispose = () => { stopKeyPoll(); dispose0(); };
  return eye;
}
