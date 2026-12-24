// @part job: the detail of a carpet's near plants held to the tier's triangles by one smooth pull, solved from where the plants stand
/*
 * level-budget.js. Pure, no three.js, no DOM.
 * WHY. With the carpet cells' plants on the LOD service 60,000 fit, and triangles are the next limit:
 * start view alone is about 66 M in the main view at the members' own switch sizes. F1: triangles by screen size, within the budget.
 * THE RULE, per copy, by its size on screen in pixels (px0, the bound's diameter): below a protected zone the size used for the switches is px0 x bias, inside it px0 itself, and the bias eases between the two:
 * w = clamp(max(px0 / fullPx, (1.5 nearM - d) / (0.5 nearM)), 0, 1)      px = px0 (bias + (1 - bias) w)      the card switch: the same with bias raised to at least cardMin (a card is never magnified much)
 * so what is large on screen (fullPx: the height of the picture) or within nearM metres keeps today's level, small and far things step down first, and nothing changes at one distance. ONE number, the pull p in
 * [0, 1], sets all four, along STOPS:
 * the line do they give too: at p = 1 nearly everything is a card, so the line always holds
 * THE PULL IS SOLVED, NOT FED BACK. The copies' places are known on the CPU as the cells hand them over, so the triangles at any p are summed for 16 headings and p is the least that holds the WORST heading: turning
 * round never changes a level, a still view never does (0 changes). Occlusion is not counted, so the answer is on the safe side
 * NO FRAME IS EVER DRAWN OVER THE LINE (the engine review of 50a44088f, H1: rows that came after a solve drew at the old pull for up to 2 s, 336 M triangles at 5x). add() puts every arriving copy into the sums at once
 * and remove() takes it out; frame(), which runs before the cull, raises the pull AT ONCE when the worst heading passes `hold` of the line (the rest is the cross-fades' room; snap: the kernel then changes levels with no cross-fade, which would draw both for a
 * third of a second; a jump and a flight faster than `fast` m/s too), eases it up when the load is between `aim` and `hold`, and down slowly. The solve from a new eye runs in slices beside the sums in use, in one go when the load is over or the eye has jumped
 * const LB = createLevelBudget({ mainTris, lineTris, passes })   mainTris: the main view's triangles; lineTris: the main view and `passes` shadow maps together (submit-line.js frameLine)
 * const tok = LB.add(info, items)   info: { tris: [a level], shadow: [a level's shadow triangles], px: [t1, t2, t3: the size under which level 1, 2, 3 stands], imp: the card's size (0 none; bare: true when it wants one that is not there), R: the bound's radius
 * at scale 1 }   items: [{ x, y?, z, scale }]
 * LB.remove(tok)   LB.frame({ x, y, z }, { pxPerRad, halfFov }, now, dt) -> { p, bias, cardBias, fullPx, nearM, snap } | null (no change)   LB.at(p)   LB.sum(p) -> { main, shadow, load } the worst heading's
 * the triangles x k, at once and with no rebuild LB.read()
 */
export const STOPS = [   /* p, bias, cardBias, fullPx, nearM */
  [0, 1, 1, 1440, 10], [0.4, 0.12, 0.7, 1440, 10], [0.6, 0.03, 0.7, 20000, 10], [0.75, 0.02, 0.6, 20000, 5], [0.87, 0.02, 0.4, 20000, 3], [0.97, 0.02, 0.15, 20000, 0.5], [1, 0.02, 0.02, 20000, 0.3]];
/** past nearM the size eases down over this share of it more (10 m whole, eased to 15) */
export const EASE = 0.5;
export const LEVEL_BUDGET = { stops: STOPS, headings: 16, steps: 60, everyMs: 100, sliceMs: 1.5, moveM: 0.5, jumpM: 4, margin: 6, binM: 8, rowsWithin: 48, aim: 0.85, hold: 0.93, fast: 10, leadS: 0.2, up: 1.5, down: 0.08, dead: 0.05, minPx: 1.5 };
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), geo = (a, b, t) => a * Math.pow(b / a, t);
/** the four numbers of a pull p, along the stops */
export function pullOf(p, K = LEVEL_BUDGET) { const T = K.stops; let i = 1; while (i < T.length - 1 && p > T[i][0]) i++; const A = T[i - 1], B = T[i], t = clamp01((p - A[0]) / (B[0] - A[0])), v = (j) => geo(A[j], B[j], t); return { p, bias: v(1), cardBias: Math.max(v(1), v(2)), fullPx: v(3), nearM: v(4), bare: bareOf(p) }; }
/*
 * A KIND WHOSE CARD IS NOT THERE: still to be baked, or refused: info.bare. It has its lightest mesh and nothing under it, so 60,000 far copies of such kinds are 77 M triangles in the main
 * view and 386 M with four shadow maps at the full pull: the line said `over` and let them through. From BARE.from of the pull its copies are thinned evenly, a fifth fewer a step, by their row's own hash, so the ground
 * is thinner and never empty, and the big ones (over BARE.px on screen) stay longest; A kind with its card, or one that never asked for one, does not read it
 * AND WHAT NOTHING HOLDS: when even the last step of the pull is over the line, every line kind is thinned so (L.all, the share that fits, by the same hash): `over` is acted on, never only told
 * bareShare(L, px0, d) -> the share that stands      rowHash(i) -> 0..1, the kernel's own (cull.js)
 */
export const BARE = { from: 0.6, least: 0.002, px: 40, nearM: 3 }; export const bareOf = (p) => (p <= BARE.from ? 1 : geo(1, BARE.least, (p - BARE.from) / (1 - BARE.from)));
export const bareShare = (L, px0, d) => (d <= BARE.nearM ? 1 : Math.min(1, (L.bare ?? 1) * Math.max(1, px0 / BARE.px))), rowHash = (i) => { const v = i * 0.61803398875; return v - Math.floor(v); };
/*
 * a kind whose full model is heavier than HEAVY.tris holds the zone from a larger size on screen (x the square root of how much heavier, at most HEAVY.most): triangles a pixel, not only pixels (one 562,000-triangle
 * Its nearM metres stand, and with no pull nothing changes
 */
export const HEAVY = { tris: 1e5, most: 2.5 }; export const heavyOf = (t) => Math.min(HEAVY.most, Math.max(1, Math.sqrt((+t || 0) / HEAVY.tris)));
/** a copy's size for the switches and for the card (the CPU twin of cull.js createInstanceCuller's line rule) */
export function linePx(px0, nearPx, d, L, heavy = 1) { const w = clamp01(Math.max(px0 / Math.max(nearPx, L.fullPx * heavy, 1e-3), L.nearM > 0 ? ((1 + EASE) * L.nearM - d) / (EASE * L.nearM) : 0)); return [px0 * (L.bias + (1 - L.bias) * w), px0 * (L.cardBias + (1 - L.cardBias) * w)]; }
/** a copy's level: 0 to 3, 4 its card, 5 nothing */
export function levelAt(info, px0, d, L, minPx = LEVEL_BUDGET.minPx, u = 0) {   /* u: the copy's rowHash, for a bare kind */ const near = info.px[0] > 0 ? info.px[0] : info.imp, [px, pc] = linePx(px0, near, d, L, info.heavy ?? heavyOf(info.tris?.[0])); let k = 0; for (let i = 0; i < info.px.length; i++) if (info.px[i] > 0 && px < info.px[i]) k = i + 1; if (info.imp > 0 && pc < info.imp) k = 4; return px0 < minPx || (info.bare && !(info.imp > 0) && u >= bareShare(L, px0, d)) || (L.all < 1 && u >= L.all) ? 5 : k; }
/*
 * the tier's frame in the main view, and over the view and the two shadow maps a frame may redraw (light-admit.js LIGHT_BUDGET.shadow.px: two 2048 maps)
 * `line` of the frame's submit line (submit-line.js frameLine: 109 M and 37 M), the rest left to the grove's crowns, the few Baked trees and the page's other items
 */
export const LINE_TIERS = { desktop: { mainTris: 32e6, line: 0.72 }, rest: { mainTris: 8e6, line: 0.6 }, views: 2, passes: 1 };
/** WHAT ONE WHOLE-SCENE DRAW OF THE NEAR PLANTS COSTS THIS FRAME, for whoever is about to make one (the one object a page, written by lod-service.js lineStep once a frame): { main, shadow: triangles a view, a map; line: the frame's; most: the most one
 *  submit may hold; extra: whole views past the pre-pass and the main one drawn in the last second (near-frame.js counts them: glass, a mirror, a paint pass); oneMap: frames left after a jump in which one shadow map a frame is drawn; maps: drawn so far this frame } */
export const nearBill = () => (globalThis.__nearBill ??= { main: 0, shadow: 0, line: Infinity, most: 32e6, oneMap: 0, maps: 0, extra: 0 });
/** a frame's near triangles with n shadow maps */
export const frameTris = (B, n = LINE_TIERS.passes) => (LINE_TIERS.views + (B.extra ?? 0)) * B.main + n * B.shadow;
/** a pass that may wait a frame for its near plants (a water mirror) asks before it draws: true when the line already bills one more whole view; the first time false (leave them out once), billed from the next frame and for a second after the last ask */
export const nearExtra = () => { const B = nearBill(); if (B.line === Infinity) return true; B.asked = 1; return (B.extra ?? 0) > 0; };
/*
 * THE PULL AND HIS FRAME TIME: finer only while the card's time a frame is under `stop` of the aim; over `hot` of it for hotS the pull is raised
 * slowly, down to `least` of the line and no further (then the time goes elsewhere). aimMs: 60 a second; fastMs on a screen that runs over 95
 */
export const PACE = { aimMs: 16, fastMs: 11, stop: 0.85, hot: 1, hotS: 0.4, up: 0.12, least: 0.25 };
/*
 * HIS WAY BACK AND HIS SAY: Near plants, New or Before (?nearplants=before, a switch: the plants on the meshlet lists again, their recipes' own levels, on
 * the next open), and Near detail (kept for this computer, at once: the near plants' triangles x 0.5 to 2; the frame's submit line stays where it is)
 */
export const nearRoute = () => { try { return new URLSearchParams(globalThis.location?.search ?? '').get('nearplants') === 'before' ? undefined : 'service'; } catch (e) { return 'service'; } };
const DKEY = 'gl.nearDetail'; export const NEAR_DETAIL = { min: 0.5, max: 2, step: 0.05 };
export const nearDetail = () => { try { const v = +globalThis.localStorage?.getItem(DKEY); return v > 0 ? Math.min(NEAR_DETAIL.max, Math.max(NEAR_DETAIL.min, v)) : 1; } catch (e) { return 1; } };
export function setNearDetail(v) { v = Math.min(NEAR_DETAIL.max, Math.max(NEAR_DETAIL.min, +v || 1)); try { if (Math.abs(v - 1) < 1e-3) globalThis.localStorage?.removeItem(DKEY); else globalThis.localStorage?.setItem(DKEY, String(v)); } catch (e) { /* storage off */ } for (const S of globalThis.__lodServices ?? []) S.lineBudget?.detail(v); return v; }
/* which card is wanted first (lod-service.js askCard): */
export function cardRank(items, cam) { const e = cam?.matrixWorld?.elements; if (!e) return 1e6; const fx = -e[8], fz = -e[10], l = Math.hypot(fx, fz) || 1; let b = 1e6; for (const t of items) { const x = t.x - e[12], z = t.z - e[14], d = Math.hypot(x, z), v = d < 4 || (x * fx + z * fz) / l > d * 0.55 ? d : d + 1e4; if (v < b) b = v; } return b; }
/*
 * the copies wait for their kinds' cards, however long that is: askCard answers when the card is whole, when it is given up or refused (the kind then draws its meshes, billed so
 * and thinned to the line) or when the kind goes. A page that draws no frame bakes nothing and shows nothing: they come with its first frames. -> how many cards were waited for
 */
export async function cardsFirst(handles, items, cam) { const r = cardRank(items, cam), P = handles.map((h) => h?.askCard?.(r)).filter(Boolean); await Promise.all(P); return P.length; }
export function createLevelBudget({ mainTris = LINE_TIERS.rest.mainTris, lineTris = Infinity, passes = LINE_TIERS.passes, views: V0 = LINE_TIERS.views, K: K0 = null, clock = () => globalThis.performance?.now?.() ?? Date.now() } = {}) {
  const K = { ...LEVEL_BUDGET, ...(K0 ?? {}) }, toks = new Set(), H = K.headings, NP = K.steps + 1, LAD = Array.from({ length: NP }, (_, i) => pullOf(i / K.steps, K)), CU = new Float64Array(NP), EE = 1 + EASE, NM2 = EE * LAD[0].nearM;
  /* two sets of sums, each from its own eye: Whole triangles in doubles: what is taken out leaves nothing behind */
  const bufOf = () => ({ M: new Float64Array((H + 1) * NP), S: new Float64Array((H + 1) * NP), ex: NaN, ey: 0, ez: NaN, pxPerRad: 1000, halfFov: 0.7, id: 0 }); let U = bufOf(), N = bufOf(), gen = 0, k = 1;
  const st = { snapped: false, solves: 0, whole: 0, ms: 0, msMax: 0, addMs: 0, changes: 0, snaps: 0, over: false, copies: 0, main: 0, shadow: 0, load: 0 };
  let views = V0, dirty = false, cur = 0, want = 0, at = -Infinity, job = null;
  function add(info, items) {
    const n = items.length, by = new Map(), R = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const t = items[i], x = t.x, y = t.y ?? 0, z = t.z, s = t.scale ?? 1; R[i * 4] = x; R[i * 4 + 1] = y; R[i * 4 + 2] = z; R[i * 4 + 3] = s; const q = (Math.floor(x / K.binM) + 65536) * 131072 + Math.floor(z / K.binM) + 65536; let b = by.get(q); if (!b) by.set(q, (b = [0, 0, 0, 0, 0])); b[0] += x; b[1] += y; b[2] += z; b[3] += s; b[4]++; }
    const bins = new Float32Array(by.size * 5); let j = 0, cx = 0, cz = 0; for (const b of by.values()) { bins.set([b[0] / b[4], b[1] / b[4], b[2] / b[4], b[3] / b[4], b[4]], 5 * j++); cx += b[0]; cz += b[2]; }
    cx /= Math.max(1, n); cz /= Math.max(1, n); let r = 0; for (let i = 0; i < n; i++) r = Math.max(r, Math.hypot(R[i * 4] - cx, R[i * 4 + 2] - cz));
    const tok = { info, R, bins, n, cx, cz, r, inU: 0, inN: 0 }; toks.add(tok); st.copies += n; const t0 = clock();
    if (U.ex === U.ex) { one(tok, U, 1); tok.inU = U.id; } if (job) { one(tok, N, 1); tok.inN = N.id; } st.addMs += clock() - t0; dirty = true; return tok;
  }
  /** a kind's own numbers changed (its card landed, or is gone): every copy of it billed anew, in this frame. info: the very object its copies were added with */
  function rebill(info, now) { let same = true; for (const k in now) if (info[k] !== now[k]) same = false; if (same) return 0; const T = [...toks].filter((t) => t.info === info); for (const t of T) { if (t.inU && t.inU === U.id) one(t, U, -1); if (job && t.inN && t.inN === N.id) one(t, N, -1); } Object.assign(info, now); for (const t of T) { if (t.inU && t.inU === U.id) one(t, U, 1); if (job && t.inN && t.inN === N.id) one(t, N, 1); } if (T.length) { dirty = true; st.rebilled = (st.rebilled ?? 0) + T.length; } return T.length; }
  function remove(tok) { if (!toks.delete(tok)) return; st.copies -= tok.n; const t0 = clock(); if (tok.inU && tok.inU === U.id) one(tok, U, -1); if (job && tok.inN && tok.inN === N.id) one(tok, N, -1); st.addMs += clock() - t0; dirty = true; }
  /* one token into the sums B, or out of them: a copy near the eye by itself, past rowsWithin by its 8 m bin; its triangles at every step of the pull added over the arc of headings that sees it (its first and last
   * heading only: the sums run round the ring at the end). A copy that is a card at no pull is one at every pull: one look */
  function one(T, B, sign) {
    const M = B.M, S = B.S, ex = B.ex, ey = B.ey, ez = B.ez, near = Math.hypot(T.cx - ex, T.cz - ez) - T.r < K.rowsWithin, A = near ? T.R : T.bins, w = near ? 4 : 5, I = T.info, hv = I.heavy ?? heavyOf(I.tris[0]), px = I.px, nl = px.length, n0 = px[0] > 0 ? px[0] : I.imp, W = (2 * Math.PI) / H;
    for (let i = 0; i < A.length; i += w) { const dx = A[i] - ex, dy = A[i + 1] - ey, dz = A[i + 2] - ez, d = Math.max(0.3, Math.sqrt(dx * dx + dy * dy + dz * dz)), rad = I.R * A[i + 3]; if (!(rad > 0)) continue; const q0 = (rad * 2 * B.pxPerRad) / d; if (q0 < K.minPx) continue;
      const c = sign * (near ? 1 : A[i + 4]), dh = Math.sqrt(dx * dx + dz * dz), half = B.halfFov + W / 2 + Math.asin(Math.min(1, (rad + K.margin) / Math.max(0.3, dh))), th = Math.atan2(dz, dx), all = dh <= rad + K.margin || half >= Math.PI,
        a = all ? 0 : Math.ceil((th - half) / W), b = all ? H : Math.floor((th + half) / W) + 1; if (b <= a) continue;
      const lo = ((a % H) + H) % H, hi = lo + Math.min(H, b - a), card = I.imp > 0 && q0 < I.imp && !(NM2 > d);
      /* along the pull the level only falls, so only its changes are written (the sums run along the pull too) and a card is the end of it */
      let t0 = 0, s0 = 0; for (let p = 0; p < NP; p++) { let t = 2, s = 2; if (!card) { const L = LAD[p]; const fp = L.fullPx * hv; let v = q0 / (n0 > fp ? n0 : fp); { const u = (EE * L.nearM - d) / (EASE * L.nearM); if (u > v) v = u; } if (v > 1) v = 1; else if (v < 0) v = 0; if (!(I.imp > 0 && q0 * (L.cardBias + (1 - L.cardBias) * v) < I.imp)) { const q = q0 * (L.bias + (1 - L.bias) * v); let l = 0; for (let e = 0; e < nl; e++) if (px[e] > 0 && q < px[e]) l = e + 1; t = I.tris[l]; s = I.shadow[l] ?? 0; if (I.bare && !(I.imp > 0)) { const f = bareShare(L, q0, d); t *= f; s *= f; } } }
        if (t !== t0 || s !== s0) { const x = (t - t0) * c, y = (s - s0) * c; t0 = t; s0 = s; M[lo * NP + p] += x; S[lo * NP + p] += y; if (hi <= H) { M[hi * NP + p] -= x; S[hi * NP + p] -= y; } else { M[p] += x; S[p] += y; M[(hi - H) * NP + p] -= x; S[(hi - H) * NP + p] -= y; } } if (t === 2 && I.imp > 0) break; } }
  }
  /** every step's worst heading, once a change: the solve is a look along them */
  const MA = new Float64Array(NP), SA = new Float64Array(NP), WM = new Float64Array(NP), WS = new Float64Array(NP);
  function ladder() { const M = U.M, S = U.S; MA.fill(0); SA.fill(0); CU.fill(0); WM.fill(0); WS.fill(0); for (let h = 0; h < H; h++) { let m = 0, s = 0; for (let p = 0; p < NP; p++) { MA[p] += M[h * NP + p]; SA[p] += S[h * NP + p]; m += MA[p]; s += SA[p]; const v = Math.max(m / (mainTris * k), (views * m + passes * s) / (lineTris * Math.min(1, k))); if (v > CU[p]) { CU[p] = v; WM[p] = m; WS[p] = s; } } } dirty = false; }
  /** 1, or at the end of the pull the share of all copies that fits when even that is over */
  const allOf = () => { const v = CU[NP - 1]; return cur > (NP - 1.5) / K.steps && v > K.hold ? Math.max(0.01, K.hold / v) : 1; };
  const worst = (p) => ({ main: WM[p], shadow: WS[p], load: CU[p] });
  const least = (most) => { let p = 0; while (p < NP - 1 && CU[p] > most) p++; return p; }, loadAt = (p) => CU[Math.min(NP - 1, Math.max(0, Math.floor(p * K.steps + 1e-6)))];   /* between two steps: the finer one's load, never less than what is drawn */
  function begin(eye, v) { N.M.fill(0); N.S.fill(0); N.ex = eye.x; N.ey = eye.y ?? 0; N.ez = eye.z; N.pxPerRad = v?.pxPerRad ?? U.pxPerRad; N.halfFov = v?.halfFov ?? U.halfFov; N.id = ++gen; job = { list: [...toks], i: 0, ms: 0 }; }
  /** the sums from the new eye, `ms` a call: true when they are the ones in use */
  function step(ms = Infinity) { const t0 = clock(); let n = 0; while (job.i < job.list.length) { const T = job.list[job.i++]; if (toks.has(T) && T.inN !== N.id) { one(T, N, 1); T.inN = N.id; } if ((++n & 3) === 0 && clock() - t0 > ms) break; }
    const part = clock() - t0; job.ms += part; if (part > st.msMax) st.msMax = part; if (job.i < job.list.length) return false;
    st.ms = job.ms; st.solves++; job = null; const O = U; U = N; N = O; for (const T of toks) T.inU = U.id; dirty = true; return true; }
  let leap = false, all0 = 1, floor = 0, hotFor = 0, jumped = false; const last = [0, 0, 0];
  const api = { add, remove, rebill, at: (p) => pullOf(p, K), get p() { return cur; }, get k() { return k; }, /** the detail still on its way: a solve running or owed, the pull easing (a photo of the still view waits for it) */ get settling() { return toks.size > 0 && (dirty || !!job || cur !== Math.max(want, floor)); },
 get jumped() { const j = jumped; jumped = false; return j; },
    /** the near plants' triangles as they are drawn now, the worst heading: { main, shadow } */ bill() { const w = worst(Math.min(NP - 1, Math.max(0, Math.floor(cur * K.steps + 1e-6)))), f = allOf(); return { main: w.main * f, shadow: w.shadow * f }; },
    /** how many whole views of the scene a frame draws */ views(n) { if (n !== views) { views = n; dirty = true; } return views; },
    setEye(eye, v) { begin(eye, v); step(); ladder(); dirty = true; },
    /* the triangles x v (0.25 to 2): the submit line itself never grows */
    detail(v) { v = Math.min(2, Math.max(0.25, +v || 1)); if (v !== k) { k = v; dirty = true; } return k; },
    /** the worst heading's triangles at a pull (tests, reports): { main, shadow, load } */
    sum(p) { if (dirty) { ladder(); dirty = true; } return worst(Math.round(p * K.steps)); },
    /** once a frame, before the cull. Raised at once when the load passes `hold`; from `aim` to there eased; finer slowly and past a dead band. A still view with nothing arriving costs nothing */
    frame(eye, v, now, dt = 1 / 60, card = null) {   /* card: { ms: true } once it answered and then went quiet (the pull holds: no finer while the card may be at its slowest), null when it never answered */
      const ey = eye.y ?? 0, away = (B) => Math.hypot(eye.x - B.ex, ey - B.ey, eye.z - B.ez), first = !(U.ex === U.ex); if (first && !toks.size) return null; const lx = eye.x - last[0], lz = eye.z - last[2], far0 = Math.hypot(lx, ey - last[1], lz), quick = far0 > K.fast * dt, reach = Math.max(K.jumpM, far0 > K.jumpM ? 0 : (far0 / Math.max(dt, 1e-3)) * 0.25), lead = first || far0 > K.jumpM ? 0 : K.leadS / Math.max(dt, 1e-3), ahead = { x: eye.x + lx * lead, y: ey, z: eye.z + lz * lead }; last[0] = eye.x; last[1] = ey; last[2] = eye.z;
      if (!job) { const z = v ? Math.max(Math.abs(v.pxPerRad / U.pxPerRad - 1), Math.abs(v.halfFov - U.halfFov)) : 0, m = away(U), far = first || z > 0.1 || !(m < reach); if (far || ((m >= K.moveM || z > 0.02) && (quick || now - at >= K.everyMs))) { at = now; begin(ahead, v); if (far) { step(); st.whole++; leap = true; } } }
      else if (!(away(U) < reach)) { if (!(away(N) < reach)) begin(ahead, v); step(); st.whole++; leap = true; }
      else step(quick ? Math.max(K.sliceMs * 2.5, st.ms / 3) : K.sliceMs);   /* in a flight the next solve starts as the last ends and takes three frames at most, so the sums never fall a quarter of a second behind */
      if (dirty) { ladder(); const w = least(K.aim) / K.steps; want = w > cur || w < cur - K.dead || w === 0 ? w : cur; const a = worst(Math.round(want * K.steps)); st.main = a.main; st.shadow = a.shadow; st.over = CU[NP - 1] > 1; }
      if (far0 > K.jumpM && !first) jumped = true;
      { const ms = card?.ms, aim = card?.aim ?? PACE.aimMs; if (card?.stale) { floor = cur; hotFor = 0; } else if (!(ms > 0)) { floor = 0; hotFor = 0; } else { hotFor = ms > aim * PACE.hot ? hotFor + dt : 0; if (hotFor > PACE.hotS && loadAt(cur) > PACE.least && cur < 1) floor = Math.min(1, Math.max(floor, cur) + PACE.up * dt); else if (ms > aim * PACE.stop) floor = cur; else floor = Math.max(0, Math.min(floor, cur) - K.down * dt); } }
      const goal = Math.max(want, floor);
      let snap = first || leap || quick; leap = false; if (first) cur = want; else if (loadAt(cur) > K.hold && cur < 1) { cur = Math.max(cur, least(K.hold) / K.steps); snap = true; } else if (cur !== goal) { const d = goal > cur ? K.up * dt : -K.down * dt; cur = Math.abs(goal - cur) <= Math.abs(d) ? goal : cur + d; } else if (snap !== st.snapped) { st.snapped = snap; return { ...pullOf(cur, K), all: (all0 = allOf()), snap }; } else if (Math.abs(allOf() - all0) > 1e-3) snap = true; else return null;
      st.load = loadAt(cur); if (snap) st.snaps++; st.snapped = snap; st.changes++; return { ...pullOf(cur, K), all: (all0 = allOf()), snap }; },
    read: () => ({ p: +cur.toFixed(3), all: +all0.toFixed(3), want: +want.toFixed(3), floor: +floor.toFixed(3), ...pullOf(cur, K), copies: st.copies, mainM: +(st.main / 1e6).toFixed(1), shadowM: +(st.shadow / 1e6).toFixed(1), targetM: (mainTris * k) / 1e6, load: +st.load.toFixed(2), over: st.over, solves: st.solves, whole: st.whole, snaps: st.snaps, ms: +st.ms.toFixed(2), sliceMsMax: +st.msMax.toFixed(2), addMs: +st.addMs.toFixed(1), changes: st.changes }),
  };
  return api;
}
