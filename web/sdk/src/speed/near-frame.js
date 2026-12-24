// @part job: one frame of the near plants for the page: what each whole-scene draw of them costs, their submits, the card's own time, and the worst frame kept across a lost device
/*
 * near-frame.js. The near plants stand in ONE set of lists, written once a frame for the main view, and every whole-scene draw of
 * that frame draws them again: the depth pre-pass, the main view, each shadow map, a top-down pass. Each counted objects (a level of 60,000 copies is one) or nothing. Here, once a frame, after level-budget.js solved the pull:
 * the bill      globalThis.__nearBill (level-budget.js nearBill) says what a view and a map cost; light-admit.js shadow asks it (after a jump: one map a frame, for JUMP frames), sky-occlusion.js leaves the near plants out
 * the submits   a pass that drew them declares its share of the 50 ms cap (submit-batch.js): `most` triangles are one whole submit, so two such passes never go out together
 * the extra every pass that really drew them is counted: whole views past the two in the line are billed for the next second (extra), the most of any frame in it
 * submit to done, the least of the last 8 frames, so a busy page thread does not count) for level-budget.js PACE
 * the record    globalThis.__nearWorst (__cells.read().worst): the last frame, the worst, the ten after the last jump, and what stood when the device was lost
 * const F = createNearFrame({ renderer, line, most })   F.card(now) -> { ms, aim } | { stale } | null   F.views(lineB) before the pull is solved   F.step(lineB, { eye, owed, baking })   F.touch() from a near mesh's onBeforeRender   F.dispose()
 */
import { nearBill, PACE, LINE_TIERS } from './level-budget.js';
import { chargeSubmitWork } from './submit-batch.js';
export const NEAR_FRAME = { jump: 8, window: 8, staleMs: 600, submitMs: 50, fastDt: 10.5, fastKeepMs: 30000, extraMs: 1000 };
const M1 = (v) => +(v / 1e6).toFixed(2);
export function createNearFrame({ renderer = null, line = Infinity, most = 32e6, meter = () => globalThis.__gpuBacklog, clock = () => globalThis.performance?.now?.() ?? Date.now(), charge = chargeSubmitWork } = {}) {
  const B = nearBill(), W = (globalThis.__nearWorst ??= { frames: 0, last: null, worst: null, jump: [], lost: null }), drew = new Set(), ms = [];
  B.line = line; B.most = most; let answered = -1, known = false, seenAt = -Infinity, dtE = 0, at = 0, fastAt = -Infinity, passMax = 0, passes = 0, extraAt = -Infinity, dev = null, off = false;
  /** a mesh of the near plants is drawn in the pass that is open now */
  const touch = () => { const c = renderer?._currentRenderContext; if (c) drew.add(c); };
  const be = renderer?.backend, fin = typeof be?.finishRender === 'function' ? be.finishRender : null, mine = fin && function (ctx) { if (drew.delete(ctx) && !off) { const t = Math.max(B.main, B.shadow); passes++; if (t > passMax) passMax = t; if (t > 0) charge((NEAR_FRAME.submitMs * t) / B.most, { device: be.device ?? null, who: 'near plants' }); } return fin.apply(this, arguments); };
  if (mine) be.finishRender = mine;
  const F = {
    touch,
    /* { stale } when it answered before and now does not (a frame held or a card far behind: the slowest moment); null while it never answered */
    card(now = clock()) {
      const dt = at ? now - at : 0; at = now; if (dt > 0 && dt < 250) dtE = dtE ? dtE + (dt - dtE) * 0.1 : dt; if (dtE > 0 && dtE < NEAR_FRAME.fastDt) fastAt = now;
      const st = meter()?.st; if (!st) return null; if (st.answered !== answered) { answered = st.answered; seenAt = now; ms.push(st.lastMs); if (ms.length > NEAR_FRAME.window) ms.shift(); }
      if (now - seenAt > NEAR_FRAME.staleMs) ms.length = 0; if (ms.length < NEAR_FRAME.window) return known ? { stale: true } : null; known = true; let v = Infinity; for (const x of ms) if (x < v) v = x;
      return { ms: v, aim: now - fastAt < NEAR_FRAME.fastKeepMs ? PACE.fastMs : PACE.aimMs };
    },
    /** the whole views this frame is billed for, before the pull is solved: what the last second's frames really drew */
    views(lineB, now = clock()) { const n = Math.max(0, passes - B.maps - LINE_TIERS.views, B.asked ?? 0); B.asked = 0; if (n >= B.extra) { B.extra = n; if (n) extraAt = now; } else if (now - extraAt > NEAR_FRAME.extraMs) { B.extra = n; extraAt = now; } return lineB.views(LINE_TIERS.views + B.extra); },
    step(lineB, { eye = null, owed = 0, baking = null, time = null } = {}) {
      /* the frame that just ended: its maps and passes are known now */
      if (W.last && !W.last.done) { const R = W.last; R.done = true; R.maps = B.maps; R.passes = passes; R.passM = M1(passMax); R.totalM = M1(Math.max(0, passes - B.maps) * R.raw.main + Math.min(passes, B.maps) * R.raw.shadow); delete R.raw; if (!W.worst || R.totalM > W.worst.totalM) W.worst = { ...R }; if (W.jump.length && !W.jump.at(-1).done) W.jump[W.jump.length - 1] = { ...R }; }
      const b = lineB.bill(), q = lineB.read(), J = lineB.jumped; B.main = b.main; B.shadow = b.shadow; B.maps = 0; passes = 0; passMax = 0; drew.clear(); W.frames++;
      if (J) { B.oneMap = NEAR_FRAME.jump; W.jump = []; } else if (B.oneMap > 0) B.oneMap--;
      const R = { t: +(clock() / 1000).toFixed(2), mainM: M1(b.main), shadowM: M1(b.shadow), pull: q.p, over: q.over, all: q.all, copies: q.copies, owed, baking, cardMs: time?.ms > 0 ? +time.ms.toFixed(1) : null, eye: eye ? [eye.x, eye.y, eye.z].map((v) => Math.round(v)) : null, raw: { main: b.main, shadow: b.shadow }, done: false };
      W.last = R; if (J || (W.jump.length && W.jump.length < 10)) W.jump.push(R);
      const d = be?.device; if (d && d !== dev) { dev = d; try { d.lost?.then?.((i) => { if (W.lost?.device === d) return; W.lost = { t: +(clock() / 1000).toFixed(2), why: String(i?.reason ?? ''), last: { ...W.last, raw: undefined }, worst: W.worst, jump: W.jump.map((x) => ({ ...x, raw: undefined })) }; }, () => {}); } catch (e) { /* no lost promise */ } }
      return B;
    },
    read: () => ({ frames: W.frames, last: W.last, worst: W.worst, jump: W.jump, lost: W.lost }),
    dispose() { off = true; if (mine && be.finishRender === mine) be.finishRender = fin; Object.assign(B, { main: 0, shadow: 0, oneMap: 0, extra: 0 }); },
  };
  return F;
}
