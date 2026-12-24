// @part job: the frame's triangle line enforced on the meshlet lists and on the plain fallback of meshlet kinds
/*
 * submit-line.js. Pure maths for node plus three small wrappers on r187's pipeline.
 * Before, the line (cull-submit-budget-test.mjs: the 3090 tier 108 M triangles, the rest 37 M) was a test constant: r187 sizes each batch's work queue at max(copies x 4, finest clusters x 64, budget)
 * capture lists were never counted: And a meshlet kind the gate turned away (paced, not built, held, fell back) drew whole x its copies in the
 * main pass, every shadow cascade and the depth pass (about 1.4 billion triangles after a look switch).
 * Now, on one pipeline:
 * 1. THE LIST LINE (lineCulling): every list's culling is made with at most its role's work items (a scene list SHARE.scene of the frame line over 2 phases, a shadow list SHARE.shadow): 2 scene lists
 * (the view and the AO depth) and 4 cascades take 92 % of the line. Each batch's queue is cut, after r187 sizes it, to its share of the list (r187's ask x the list's scale), never past the room
 * left (MeshletCulling.add patched once a class: r187's own check with the cut value; the table row and the batch's maxWorkItems carry it). Tagged and untagged kinds alike (item 3).
 * 2. THE FRAME LEDGER: each list drawn in a frame charges its queue x 64 x phases; a list whose culling exists and would pass the frame line is not drawn that frame (counted by role, never the first
 * two scene lists of a frame by construction); a list made this frame is sized to what is left. An overflow read back at the line rebuilds nothing (held while the pool is the same).
 * 3. THE PLAIN CAP (createPlainCap): a meshlet kind pushed to the plain path in a render list (the gate said no, r187's waiting entries, past maxInstances, the pipeline after a fallback) is counted at
 * its worst (pass-cap.js worstTris: full detail x copies); one over meshCap (2 M) is left out, and the list's plain sum stops at passCap (12 M), per list per frame.
 * frameLine(caps) -> triangles   listLines(caps) -> { scene, shadow } work items   queueOf(objects, maxChunks, budget) r187's getQueueCapacity   cutQueue(qc, scale, room)
 * lineCulling(pipe, { caps, frame }) -> true when wrapped   createPlainCap({ frame, meshCap, passCap }) -> { ok(list, object), st }   popPushed(list, before, object) -> items removed
 * window.__submitLine { line, lines, frames, skipped: { scene, shadow }, cut, held, plainDropped, plainWorst } ; ?submitline=0 r187's own sizing
 */
import { PASS_CAP, worstTris } from './pass-cap.js';
import { DEVICE_TIERS, deviceCaps } from './mb-ledger.js';
export const TRIS = 64, PHASES = 2, CASCADES = 4, MAX_WORK = 1 << 20, PER_OBJECT = 4, MIN_OBJECTS = 64;
export const SHARE = { scene: 0.3, shadow: 0.08 };   /* 2 x 0.3 + 4 x 0.08 = 0.92 of the frame line for a standard frame; the rest for a capture's small list */
export const SL = (globalThis.__submitLine ??= { on: !/[?&]submitline=0(&|$)/.test(globalThis.location?.search ?? ''), line: 0, lines: null, frames: 0, skipped: { scene: 0, shadow: 0 }, cut: 0, cutItems: 0, held: 0, plainDropped: 0, plainWorst: 0, worstFrame: 0, carpetHeld: 0, carpetSkips: 0 });
/*
 * a CARPET LIST is one holding a carpet's kinds (a cells crown tagged userData.cullCap, lod-solid reserve; a coral member host,
 * group 'coral-members'): only their holds and skips lower the carpets' caps (SL.held is the page's: Add items, buildings, shadows). Memoised a record and its entry count
 */
const carpetMemo = new WeakMap();
const carpetObj = (o) => { for (let p = o, d = 0; p && d < 6; p = p.parent, d++) { const u = p.userData; if (+u?.cullCap > 0 || u?.carpetLine === true || p.name === 'coral-members') return true; } return false; };
export function isCarpetList(record) { const E = record?.entries; if (!E?.length) return false; const m = carpetMemo.get(record); if (m && m.n === E.length) return m.v; let v = false; for (const e of E) { for (const o of e?.objects ?? []) if (carpetObj(o)) { v = true; break; } if (v) break; } carpetMemo.set(record, { n: E.length, v }); return v; }
/** the frame's line in triangles, from the device tier's queues (the one the budget test checked): main x 2 phases + 4 cascades */
export const frameLine = (caps) => { const c = caps?.cull ?? caps ?? {}; return ((+c.queue || 0) * PHASES + (+c.queueShadow || 0) * CASCADES) * TRIS; };
export const listLines = (caps) => { const F = frameLine(caps); return { scene: Math.floor((F * SHARE.scene) / (TRIS * PHASES)), shadow: Math.floor((F * SHARE.shadow) / TRIS), frame: F }; };
/* r187's getQueueCapacity */
export const queueOf = (objects, maxChunks, budget = 0) => Math.min(objects * maxChunks, MAX_WORK, Math.max(objects * PER_OBJECT, maxChunks * MIN_OBJECTS, budget || 0));
/** a batch's queue after the cut: its share of the list (scale), never past the room left, never more than r187 asked */
export const cutQueue = (qc, scale, room) => Math.max(0, Math.min(qc, Math.max(Math.min(qc, MIN_OBJECTS), Math.floor(qc * Math.min(1, scale))), Math.max(0, room)));
/** patches one MeshletCulling class: add() gives a batch its cut queue (r187's own room check, made with the cut value) */
export function patchAdd(Culling) {
  const P = Culling?.prototype; if (!P || P.__lineAdd || typeof P.add !== 'function') return false; const orig = P.add; P.__lineAdd = true;
  P.add = function (batch) {
    const cap = this.capacity, line = cap?.__line; if (!(line > 0) || !batch) return orig.call(this, batch);
    const qn = batch.farMaterial !== null ? 2 : 1, qc = queueOf(batch.capacity | 0, batch.maxChunks | 0, batch.queueBudget), scale = cap.queue / Math.max(1, cap.__want || cap.queue);
    const q2 = cutQueue(qc, scale, Math.floor((cap.queue - (this.queueEnd | 0)) / qn)), extra = (qc - q2) * qn; if (!(extra > 0)) return orig.call(this, batch);
    cap.queue += extra; let ok = false; try { ok = orig.call(this, batch); } finally { cap.queue -= extra; }
    if (ok) { this.queueEnd -= extra; batch.queueCapacity = q2; if (this.tableBits) this.tableBits[batch.index * 12 + 3] = q2; SL.cut++; SL.cutItems += extra; }
    return ok;
  };
  return true;
}
/** wraps one pipeline (outermost: after capCulling and plantOverrides): the list line, the frame ledger, the held overflow, the add patch at the first batch */
/*
 * gb-stall-19: THE FRAME LEDGER BY ROLE. One running sum for the whole frame made a scene
 * list's turn depend on which shadow cascades drew before it that frame (cascades update in turn, so the sum before the view's lists changed frame to frame): the same list drawn one frame and
 * skipped the next. Now the scene lists charge their own share of the line (all of it but the cascades' SHARE.shadow x CASCADES) and the shadow lists theirs: a scene list's turn is the same every
 * frame the view is the same. byRole false: the one sum before (the test's before column)
 */
export const roleLines = (L) => { const sh = Math.floor(L.frame * SHARE.shadow * CASCADES); return { scene: L.frame - sh, shadow: sh }; };
/*
 * the shares by role are OFF by default (the app's one running sum, as promoted): by role, a scene list past the scene share was skipped EVERY frame (never drawn), and
 * the line feedback cannot cure a skip (a list's charge is its add-time queue allocation, MeshletCulling.add: lowering the rows never shrinks it). The flicker is the next job, on a harness over three's real MeshletCulling
 */
export function lineCulling(pipe, { caps = null, frame = () => 0, byRole = LINE_FB.byRole } = {}) {
  if (!SL.on || !pipe || pipe.__line || typeof pipe._getCullingCapacity !== 'function' || typeof pipe._drawBatches !== 'function') return false; pipe.__line = true;
  const L = listLines(caps ?? deviceCaps({})), RL = roleLines(L); SL.line = L.frame; SL.lines = L; let f0 = -1, used = 0, scenes = 0; const usedR = { scene: 0, shadow: 0 };
  const role = () => (pipe._shadowPass ? 'shadow' : 'scene'), phases = (r) => (r === 'shadow' ? 1 : PHASES), roomOf = (r) => (byRole ? RL[r] - usedR[r] : L.frame - used);
  const turn = () => { const f = frame(); if (f !== f0) { if (used > SL.worstFrame) SL.worstFrame = used; f0 = f; used = 0; usedR.scene = 0; usedR.shadow = 0; scenes = 0; SL.frames++; } };
  const cc = pipe._getCullingCapacity.bind(pipe);
  pipe._getCullingCapacity = (entries, capacities, occlusion, shadow, clusterBudget = 0) => {
    const cap = cc(entries, capacities, occlusion, shadow, clusterBudget); if (!cap) return cap; turn();
    const r = shadow ? 'shadow' : 'scene', left = Math.floor(Math.max(0, roomOf(r)) / (TRIS * phases(r))), line = Math.max(MIN_OBJECTS, Math.min(L[r], left));
    cap.__want = cap.queue; cap.__line = line; if (cap.queue > line) cap.queue = line; return cap;
  };
  if (typeof pipe.createBatch === 'function') { const cb = pipe.createBatch.bind(pipe); pipe.createBatch = (entry, capacity, view, culling) => { if (culling) patchAdd(culling.constructor); return cb(entry, capacity, view, culling); }; }
  const draw = pipe._drawBatches;
  pipe._drawBatches = function (renderList, record) {
    turn(); const r = role(), c = record?.culling ?? null, ph = phases(r);
    if (c && c.capacity?.__line > 0) {
      const charge = Math.min(c.queueEnd | 0, c.capacity.queue | 0) * TRIS * ph, first = r === 'scene' && scenes < 2;
      if (!first && charge > roomOf(r) && !record.needsResize) { SL.skipped[r]++; if (isCarpetList(record)) SL.carpetSkips = (SL.carpetSkips | 0) + 1; return; }   /* past the frame's line: this list's meshlets wait a frame (never the frame's first two scene lists) */
      /* an overflow read back while the list is at its line: a rebuild gives the same queue; held while the pool and the candidates' slots are the same */
      if (record.needsResize === true && c.capacity.__want > c.capacity.queue && record.poolVersion === this._geometryPool?.version && !((record.clusterBudget | 0) > (c.capacity.clusters | 0)) && (record.entries ?? []).every((e) => e?.batch && e.batch.added !== false && e.batch.culling === c && !(e.count > e.batch.capacity))) { record.needsResize = false; SL.held++; if (isCarpetList(record)) SL.carpetHeld = (SL.carpetHeld | 0) + 1; }
    }
    const out = draw.call(this, renderList, record), c2 = record?.culling ?? null;
    if (r === 'scene') scenes++; if (c2) { const q = Math.min(c2.queueEnd | 0, c2.capacity?.queue | 0) * TRIS * ph; used += q; usedR[r] += q; } return out;
  };
  return true;
}
/*
 * gb-stall-19 (the same video): AN OVERFLOW HELD AT THE LINE DROPS WORK ON THE CARD IN NO FIXED ORDER. A list held at its line (above) draws what its cut queue holds; the visible clusters past it are
 * dropped by the order the GPU's atomics land, a different set each frame: the near members flicker with the camera still. The fix is upstream and on the CPU: each held overflow (SL.held moving)
 * lowers the near caps the ledger plans to (k x the caps, by on-screen size: the smallest go to cards first, with the ledger's dwell), until nothing is held; k comes back up only after quietMs with
 * nothing held, and never past 0.97 of the k that last overflowed until ceilMs later (no climb back into the overflow, no swaps in and out). F.step(now, still) -> k in [floor, 1]
 * fed by the CARPET lists only (isCarpetList), their holds AND their skips (a list skipped past the line drew nothing that frame: the skip was counted
 * as success); while the camera is still k never rises (the level found is held: no re-probe pop 60 to 90 s into a still view), it comes back up only as the view moves
 */
export const LINE_FB = { on: false, byRole: false, down: 0.85, up: 1.04, everyMs: 1000, quietMs: 8000, ceilMs: 60000, floor: 0.2, rowsFloor: 256 };
export function createLineFeedback({ read = () => (SL.carpetHeld | 0) + (SL.carpetSkips | 0), O = LINE_FB } = {}) {
  let last = null, k = 1, quietAt = -Infinity, at = -Infinity, ceil = 1, ceilAt = -Infinity; const st = { downs: 0, ups: 0 };
  return { st, get k() { return k; }, step(now, still = false) { if (!O.on) return 1; if (now - at < O.everyMs) return k; at = now; const h = +read() || 0; if (last == null) { last = h; return k; }
    if (h > last) { ceil = Math.min(ceil, k * 0.97); ceilAt = now; k = Math.max(O.floor, k * O.down); quietAt = now; st.downs++; }
    else if (still) st.stillHolds = (st.stillHolds ?? 0) + 1;
    else if (now - quietAt > O.quietMs) { if (now - ceilAt > O.ceilMs) ceil = 1; const n = Math.min(ceil, 1, k * O.up); if (n > k) { k = n; quietAt = now - O.quietMs + O.everyMs * 4; st.ups++; } }
    last = h; return k; } };
}
/*
 * the caps from the feedback's k. The member rows MEASURED when k first fell (never the cap: a finite cap far over the rows did nothing until k was tiny), none drawn:
 * no member cap from k (was base 1 -> a cap of 0 for 60 s); both floored at LINE_FB.rowsFloor (or what there is), never 0. -> { memBase, memberTrees (Infinity: none from k), nearTrees }
 */
export function lineCapsOf(k, { memBase = null, rows = () => 0, cap = Infinity, NT = Infinity, floor = LINE_FB.rowsFloor } = {}) {
  if (k < 1) { if (memBase == null) { const r = +rows() || 0; memBase = r > 0 ? r : null; } } else memBase = null;
  const memK = memBase != null ? Math.max(Math.min(memBase, floor), Math.floor(memBase * k)) : Infinity;
  return { memBase, memberTrees: Math.min(cap, memK), nearTrees: k < 1 ? Math.max(Math.min(NT, floor), Math.floor(NT * k)) : NT };
}
/** the plain cap: per render list per frame; ok(list, object) false = leave it out of this list this frame */
export function createPlainCap({ frame = () => 0, meshCap = PASS_CAP.meshCap, passCap = PASS_CAP.passCap } = {}) {
  const lists = new WeakMap(), st = { dropped: 0, kept: 0, worstList: 0 };
  return { st, ok(list, o) {
    const f = frame(); let s = lists.get(list); if (!s || s.f !== f) { s = { f, tris: 0 }; lists.set(list, s); }
    const t = worstTris(o); if (t > meshCap || s.tris + t > passCap) { st.dropped++; SL.plainDropped++; return false; }
    s.tris += t; st.kept++; if (s.tris > st.worstList) st.worstList = s.tris; if (s.tris > SL.plainWorst) SL.plainWorst = s.tris; return true; } };
}
const ARRS = ['opaque', 'transparent', 'transparentDoublePass'];
export const listLens = (list) => ARRS.map((k) => list?.[k]?.length ?? 0);
/** the items push() added to a render list since `before` (listLens) for this object, taken out again -> how many */
export function popPushed(list, before, o) {
  let n = 0; ARRS.forEach((k, i) => { const a = list?.[k]; if (!a) return; for (let j = a.length - 1; j >= before[i]; j--) if (a[j]?.object === o) { a.splice(j, 1); n++; } }); return n;
}
/** wraps a plain push (pushRenderItem or r187's _pushCapturedItem): a candidate it pushed is kept only while the cap says yes. cand(o) -> true for a meshlet kind; drop(o) -> true: never plain */
export function capPlainPush(obj, key, cap, { cand = () => true, drop = () => false, listArg = 0, objArg = 1 } = {}) {
  const f = obj?.[key]; if (typeof f !== 'function' || f.__plainCap) return false;
  const w = function (...a) { const list = a[listArg], o = objArg === 'item' ? a[2]?.object : a[objArg]; if (!o || !list) return f.apply(this, a);
    const before = listLens(list), r = f.apply(this, a), grew = listLens(list).some((n, i) => n > before[i]); if (grew && cand(o) && (drop(o) || !cap.ok(list, o))) popPushed(list, before, o); return r; };   /* cand after the push: the gate has classified the object by then */
  w.__plainCap = true; obj[key] = w; return true;
}
/*
 * after the fallback to the plain way every geometry the card never held was asked for in ONE frame, on a card that has just refused something. Now at most PLAIN_PACE.mb of
 * new bytes a frame, the largest on the screen first, and PLAIN_PACE.totalMB held at a time (the clusters are still on the card beside them; a disposed
 * shape gives its bytes back): what is over stays out, is counted (st.out) and looked at again every PLAIN_PACE.againFrames.
 * onCard(attribute) -> already there (costs nothing). begin(camera) once a list; ok(object) -> may be drawn now. The choice for a frame is made from what the frame before asked for: one frame later, but in order of size
 */
export const PLAIN_PACE = { mb: 8, totalMB: 512, againFrames: 120 };
export function createPlainPace({ onCard = () => false, frame = () => 0, wake = () => {}, left = () => {}, cfg = PLAIN_PACE } = {}) {
  const inn = new WeakSet(), seen = new WeakSet(), OUT = new Set(), again = cfg.againFrames ?? 120; let outAt = 0, retry = false; const st = { frames: 0, let: 0, mb: 0, worstMB: 0, waiting: 0, out: 0 }; let want = new Map(), at = null, cam = null;
  const attrs = (o) => { const g = o.geometry, L = [g.index, ...Object.values(g.attributes ?? {}), o.instanceMatrix, o.instanceColor]; return [...new Set(L.filter(Boolean).map((a) => (a.isInterleavedBufferAttribute ? a.data : a)))]; };
  const bytes = (o) => attrs(o).reduce((n, a) => n + (onCard(a) || a.isInterleavedBuffer && Object.values(o.geometry.attributes).some((x) => x.data === a && onCard(x)) ? 0 : a.array?.byteLength ?? 0), 0);
  const size = (o) => { if (!cam?.isPerspectiveCamera) return 0; const s = o.boundingSphere ?? o.geometry.boundingSphere, m = o.matrixWorld?.elements, c = cam.matrixWorld.elements; if (!s || !m) return 0; const e = (x, y, z, i) => m[i] * x + m[i + 4] * y + m[i + 8] * z + m[i + 12], { x, y, z } = s.center;
    const r = s.radius * Math.hypot(m[0], m[1], m[2]), d = Math.hypot(e(x, y, z, 0) - c[12], e(x, y, z, 1) - c[13], e(x, y, z, 2) - c[14]); return r / Math.max(d, r, 1e-3) + (d < r ? r / 1e6 : 0); };
  const bill = (o, b) => { inn.add(o); if (!b) return; const back = () => { o.geometry.removeEventListener?.('dispose', back); o.removeEventListener?.('dispose', back); if (inn.delete(o)) st.mb = Math.max(0, st.mb - b / 2 ** 20); }; o.geometry.addEventListener?.('dispose', back); o.addEventListener?.('dispose', back); };
  const turn = () => { const f = frame(); if (f === at) return; at = f; if (retry) { OUT.clear(); outAt = f; } retry = !retry && OUT.size > 0 && f - outAt >= again; if (!want.size) { st.waiting = 0; if (st.out !== OUT.size) left(st.out = OUT.size); return; } st.frames++; const L = [...want.values()].sort((a, b) => b.size - a.size), per = cfg.mb * 2 ** 20, all = cfg.totalMB * 2 ** 20; let n = 0, k = 0, total = st.mb * 2 ** 20; st.waiting = 0;
    for (const w of L) { const b = bytes(w.o); if (total + b > all) { if (!OUT.size) outAt = f; OUT.add(w.o); continue; } if (k && n + b > per) { st.waiting++; continue; } bill(w.o, b); k++; n += b; total += b; st.let++; } st.mb = total / 2 ** 20; st.worstMB = Math.max(st.worstMB, n / 2 ** 20); want = new Map(); left(st.out = OUT.size); if (st.waiting) wake(); };
  return { st, begin(camera) { cam = camera; turn(); }, ok(o) { if (inn.has(o)) return true; if (OUT.has(o) && !retry) return false; const s = size(o), w = want.get(o); if (!w) { want.set(o, { o, size: s }); if (!seen.has(o)) { seen.add(o); wake(); } } else if (s > w.size) w.size = s; return false; } };
}
export { DEVICE_TIERS };
