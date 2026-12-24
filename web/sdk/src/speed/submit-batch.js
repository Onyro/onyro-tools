// submit-batch.js: every queue.submit made inside a requestAnimationFrame callback is held, and the frame goes to the card in ONE queue.submit when the callback returns. three's WebGPU backend submits once per renderer.render context (shadow maps, the scene, each post pass) and once per renderer.compute call (the mist's solver, every carpet pool's cull): 27 to 64 submits a frame on Beech wood and Sea 1, and the frame is CPU-bound (GPU 2.7 to 3.8 ms). Order is kept exactly. A queue.writeBuffer happens at the moment it is called, so a held command buffer would see a LATER write of the same uniform buffer. Once something is held, each write is therefore staged: its bytes go into a staging buffer at once (a write nothing can see yet) and a copy staging -> target is recorded in the held list, between the command buffers around it. At the end of the callback the held list becomes [copies][command buffer][copies]... in ONE queue.submit. Before anything is held a write goes straight through, so a frame with nothing held costs nothing. Anything that must see finished work flushes first: mapAsync (a readback), onSubmittedWorkDone, buffer/texture destroy, writeTexture / copyExternalImageToTexture, a write over 1 MB. Outside a requestAnimationFrame callback (async continuations, the loads) every call is the plain one. window.__submitBatch.stats: frames, held, flushes, staged, direct. THE BATCH HAS A WORK CAP. Each held command buffer carries an estimate: the work its producer declared through gpu-admit.js (take() -> chargeSubmitWork) plus the learned cost of a command buffer (learn(gpuMs): the stall guard's card-clock time of a frame over the command buffers the frame sent; rises fast, falls slowly). Before a command buffer joins the held list, the held list goes out first when the two together would pass CAP.ms (50 ms, gpu-bounds.js HEADROOM.submitWork) or CAP.maxCbs command buffers: a frame becomes several submits, in the same order, each one that the driver can schedule and the stall guard can time on its own. Order never changes (queue order is submit order, and staged writes stay between the command buffers around them). Dependent passes that must share ONE submit (a pass and the pass that reads its result in the same frame, where a producer wants them together) run inside holdTogether(fn): no cut falls inside it (stats.chainOver counts a chain that passed the cap). This caps what goes out together; it cannot shorten one command buffer: a single piece of work over the cap must be split by its producer (gpu-admit.js ask() says how many parts). ?submitcap=0: one submit as before. stats: splits (cuts made), overCap (one command buffer whose estimate alone passed the cap), chainOver, maxHeldMs; THE ESTIMATE TRAVELS WITH ITS QUEUE AND ITS COMMAND BUFFER. chargeSubmitWork(ms, { device, cb }): a producer that finished its command buffer charges THAT buffer (cb: read when the buffer is submitted, by whichever queue); one that has not encoded yet (a write, a pass three will encode) charges its device's queue, read by the next submit ON THAT QUEUE only. Work with no known device waits for the page batch's own queue (the first batch installed: the page renderer's). A secondary device's submit never takes the page's estimate, and the page never takes a secondary device's. stats.declaredMs, stats.cbDeclared.
import { HEADROOM, noteCause } from './gpu-bounds.js';
import { frameNow } from './drawn-frame.js'; import { billMain } from './frame-bill.js';
// A QUEUE CHARGE LIVES ONE FRAME. A charge on a queue (or with no device) is stamped with the page clock's frame; the next submit on that queue takes it in that frame or the next (an upload runs at the queue's next submit: that is where it lands). A charge older than that is never given to whatever submit comes later: it leaves the estimate, counted (staleDeclared(): ms, n). Every charge carries its producer (who): a command buffer whose estimate alone passes the cap is named (stats.overBy, noteCause once a producer): the submit layer cannot cut one buffer, so the producer that sent it is told.
const CAP_DEFAULT = { ms: HEADROOM.submitWork.ms, maxCbs: HEADROOM.submitWork.maxCbs };

const CORE = (globalThis.__submitBatchCore ??= { chain: 0, patched: false, rafWrapped: false, STATE: new WeakMap(), states: new Set(), orig: {} });
const PENDING = (globalThis.__submitPending ??= { byQueue: new WeakMap(), none: 0, byCb: new WeakMap() });
PENDING.whoCb ??= new WeakMap(); PENDING.whoQ ??= new WeakMap(); PENDING.atQ ??= new WeakMap(); PENDING.noneAt ??= null; PENDING.staleMs ??= 0; PENDING.staleN ??= 0;   /* a state an older copy made */
const queueOf = (device) => device?.queue ?? null;
const fkey = () => { try { return frameNow(); } catch { return null; } };
const isStale = (at) => { const f = fkey(); return at != null && f != null && f - at > 1; };
const dropStale = (ms) => { if (ms > 0) { PENDING.staleMs += ms; PENDING.staleN++; } };
/** a producer declares the work it is about to send (ms on the card): on its finished command buffer (cb), else on its device's next submit; gpu-admit.js take() calls it */
export function chargeSubmitWork(ms, { device = null, cb = null, who = null } = {}) {
  if (!(Number.isFinite(ms) && ms > 0)) return;
  if (cb && typeof cb === 'object') { PENDING.byCb.set(cb, (PENDING.byCb.get(cb) ?? 0) + ms); if (who) PENDING.whoCb.set(cb, String(who).slice(0, 60)); return; }
  const q = queueOf(device), f = fkey();
  if (q && typeof q === 'object') {
    if (isStale(PENDING.atQ.get(q))) { dropStale(PENDING.byQueue.get(q) ?? 0); PENDING.byQueue.delete(q); PENDING.atQ.delete(q); }
    if (!PENDING.byQueue.get(q)) PENDING.atQ.set(q, f); PENDING.byQueue.set(q, (PENDING.byQueue.get(q) ?? 0) + ms); if (who) PENDING.whoQ.set(q, String(who).slice(0, 60));
  } else {
    if (isStale(PENDING.noneAt)) { dropStale(PENDING.none); PENDING.none = 0; }
    if (!(PENDING.none > 0)) PENDING.noneAt = f; PENDING.none += ms; if (who) PENDING.whoNone = String(who).slice(0, 60);
  }
}
/** the declared ms a submit of `list` on queue `q` carries (and clears): its buffers' own, its queue's pending (one frame old at most), and (on the page batch's queue only) the work with no device.
 *  out.who: the producer of the largest share (named when the buffer passes the cap) */
export function takeDeclared(q, list, page = false, out = null) {
  let ms = 0, who = null, big = 0; const note = (v, w) => { if (v > big) { big = v; who = w ?? who; } };
  for (const cb of list ?? []) { if (cb && typeof cb === 'object') { const c = PENDING.byCb.get(cb); if (c) { ms += c; note(c, PENDING.whoCb.get(cb)); PENDING.byCb.delete(cb); } } }
  if (q) { const v = PENDING.byQueue.get(q); if (v) { if (isStale(PENDING.atQ.get(q))) dropStale(v); else { ms += v; note(v, PENDING.whoQ.get(q)); } PENDING.byQueue.delete(q); PENDING.atQ.delete(q); } }
  if (page && PENDING.none > 0) { if (isStale(PENDING.noneAt)) dropStale(PENDING.none); else { ms += PENDING.none; note(PENDING.none, PENDING.whoNone); } PENDING.none = 0; PENDING.noneAt = null; }
  if (out) out.who = who; return ms;
}
/** the queue charges dropped as stale: older than one frame of the page clock, never attached to a later unrelated submit */
export const staleDeclared = () => ({ ms: +PENDING.staleMs.toFixed(2), n: PENDING.staleN });
/** what is declared and not yet submitted (a test reads it) */
export const pendingDeclared = (device = null) => (device ? PENDING.byQueue.get(queueOf(device)) ?? 0 : PENDING.none);
/** run fn with every command buffer it submits kept in ONE submit (dependent passes); nests */
export function holdTogether(fn) { CORE.chain++; try { return fn(); } finally { if (--CORE.chain === 0) for (const S of states) S.chainHeld = false; } }
const KEY = Symbol.for('lens.submitBatch');
const STATE = CORE.STATE;
const BIG = 1 << 20, STAGE_BYTES = 16 << 20, ALIGN = 16;
const orig = CORE.orig;
const states = CORE.states;

function bytesOf(data, dataOffset, size) {
  if (ArrayBuffer.isView(data)) { const el = data.BYTES_PER_ELEMENT || 1, o = (dataOffset ?? 0) * el; const n = size === undefined ? data.byteLength - o : size * el; return { buf: data.buffer, off: data.byteOffset + o, n }; }
  const o = dataOffset ?? 0; return { buf: data, off: o, n: size === undefined ? data.byteLength - o : size };
}

/*
 * EVERY CARD SUBMIT IS COUNTED WITH ITS CAUSE. stats.card (queue.submit calls that reach the card: this batch's flushes and the plain ones), stats.cause { last, canvas, late, split, bigWrite, stageFull,
 * writeTexture, copyExt, done, map, destroy, canvasRead, configure, world, loose (a submit outside a frame: async work) }, S.frameCard (card submits in the frame now), stats.frameCardMax and
 * stats.perFrame (how many drawn frames sent 0, 1, 2, 3, 4+ card submits), S.line (a second each: t, card, frames, causes; 600 kept). And three of the mid-frame cuts are gone: an onSubmittedWorkDone
 * asked while work is held answers after the next flush (its promise still covers the held work), a buffer or texture destroyed while work is held goes after the next flush (a held command buffer may
 * use it), and a writeTexture while work is held is staged like a writeBuffer (its rows into the staging buffer at a 256-byte stride, a copyBufferToTexture recorded in order), save depth, stencil and
 * compressed formats or a write with no bytesPerRow, which still flush (cause writeTexture). mapAsync still flushes (cause map): a map is asked of the buffer's state now.
 */
const secOf = (S) => { const t = Math.floor((typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000); let e = S.line.at(-1); if (!e || e.t !== t) { e = { t, card: 0, frames: 0 }; S.line.push(e); if (S.line.length > 600) S.line.shift(); } return e; };
export function noteCard(S, cause, n = 1) { if (!S) return; S.stats.card += n; S.stats.cause[cause] = (S.stats.cause[cause] ?? 0) + n; if (S.inFrame > 0 || S.frameOpen) S.frameCard += n; const e = secOf(S); e.card += n; e[cause] = (e[cause] ?? 0) + n; if (S.page) { try { globalThis.__gpuBacklog?.sent?.(S.device || null); } catch (er) { /* the meter is optional */ } } }
/* every card submit of the page's device is told to the page's backlog meter (gpu-backlog.js), so the card's lag is timed from each submit, in a frame or loose */
function flush(S, cause = 'last') {
  if (!S.held.length) return;
  const held = S.held; S.held = []; S.stageAt = 0; S.stats.flushes++; S.frameCbs += S.heldCbs; S.heldMs = 0; S.heldCbs = 0;
  const device = S.device, out = []; let enc = null;
  const closeEnc = () => { if (enc) { out.push(enc.finish()); enc = null; } };
  for (const op of held) {
    if (op.cb) { closeEnc(); out.push(op.cb); }
    else if (op.tex) { enc ??= device.createCommandEncoder({ label: 'submit-batch copies' }); enc.copyBufferToTexture({ buffer: S.stage, offset: op.at, bytesPerRow: op.bpr, rowsPerImage: op.rows }, op.tex, op.size); }
    else { enc ??= device.createCommandEncoder({ label: 'submit-batch copies' }); enc.copyBufferToBuffer(S.stage, op.at, op.dst, op.dstOff, op.n); }
  }
  closeEnc(); S.stats.submitted += out.length;
  S.open = false; try { orig.submit.call(S.queue, out); noteCard(S, cause); } finally { S.open = S.inFrame > 0; drainAfter(S); }   /* the review LOW: a submit that throws still answers the dones and makes the destroys */
}
function drainAfter(S) {
  const ws = S.doneWait; if (ws.length) { S.doneWait = []; for (const w of ws) { try { Promise.resolve(orig.done.call(S.queue)).then(w.res, w.rej); } catch (e) { w.rej(e); } } }
  const ds = S.toDestroy; if (ds.length) { S.toDestroy = []; for (const d of ds) { try { d.fn.call(d.o); } catch (e) { /* destroying twice is harmless */ } } }
}

/*
 * THE LOOSE SUBMITS BY CALLER. test-ct8's open sent bursts of 128 to 2,178 loose submits a second (outside any frame, no draw and no
 * dispatch: copies, clears, mip passes, readbacks) with 20 to 130 MB of new buffers, and the rig could not say whose. One in 8 loose submits is traced (file:line of its first callers past this file),
 * stats.looseSites { site: submits } (40 sites kept), read by the stall guard's dump with the rest of stats
 */
const SITE_RE = /([\w.-]+\.m?js):(\d+):\d+/;
function looseSite(S) {
  S.looseN = (S.looseN ?? 0) + 1; if (S.looseN % 8 !== 1) return;
  try { const lines = String(new Error().stack ?? '').split('\n').slice(1), out = []; for (const l of lines) { const m = SITE_RE.exec(l); if (!m || m[1] === 'submit-batch.js') continue; out.push(m[1] + ':' + m[2]); if (out.length >= 4) break; }
    const k = out.join(' < ') || '?', M = (S.stats.looseSites ??= {}); if (M[k] != null || Object.keys(M).length < 40) M[k] = (M[k] ?? 0) + 8; } catch (e) { /* no stack */ }
}
/* the card submits of the frame that just ended go into the per-frame tally (a frame that sent nothing counts only when it held something: a frame the pacer held sends none and is no frame) */
function frameDone(S) { const n = S.frameCard; S.frameCard = 0; if (!S.frameSeen) { S.frameSeen = true; return; } if (n > 0) { S.stats.perFrame[Math.min(4, n)]++; if (n > S.stats.frameCardMax) S.stats.frameCardMax = n; secOf(S).frames++; } }
/*
 * THE SLICE IS COPIED AT THE CALL. three writes a 3D or array texture slice by slice through ONE reused origin object and sets it back to 0 after
 * each write; kept by reference, every slice staged in a frame went to slice 0 and the rest of the texture stayed empty.
 */
const at3 = (o) => (o == null ? { x: 0, y: 0, z: 0 } : { x: o.x ?? o[0] ?? 0, y: o.y ?? o[1] ?? 0, z: o.z ?? o[2] ?? 0 });
/* a staged write outside its texture is a validation error in the batch's one encoder and refuses the WHOLE frame's submit; it goes the plain way instead, where only that write is refused */
const inside = (tex, mip, o, w, h, d) => { if (!(tex.width > 0)) return true; const m = (v) => Math.max(1, v >> mip), deep = tex.depthOrArrayLayers ?? 1; return mip < (tex.mipLevelCount ?? 1) && o.x + w <= m(tex.width) && o.y + h <= m(tex.height ?? 1) && o.z + d <= (tex.dimension === '3d' ? m(deep) : deep); };
/* which layered textures were staged in a frame (stats.texLayers, 40 kept): */
const noteLayers = (S, tex, z, d) => { if (z + d < 2) return; const k = `${tex.label || 'no name'} ${tex.width}x${tex.height}x${tex.depthOrArrayLayers} ${tex.format}`, M = (S.stats.texLayers ??= {}); if (M[k] != null || Object.keys(M).length < 40) M[k] = (M[k] ?? 0) + d; };
const NOSTAGE = /depth|stencil|^bc|^etc|^eac|^astc/;
/** a writeTexture while work is held, staged in order: -> true when staged, false when the caller must flush (a format or layout the copy cannot take, or no room) */
function stageTexture(S, dst, data, layout, size) {
  try {
    const tex = dst?.texture, fmt = String(tex?.format ?? ''), bpr = layout?.bytesPerRow; if (!tex || NOSTAGE.test(fmt) || !(bpr > 0)) return false;
    const w = size.width ?? size[0], h = size.height ?? size[1] ?? 1, d = size.depthOrArrayLayers ?? size[2] ?? 1, rpi = layout.rowsPerImage ?? h; if (!(w > 0 && h > 0 && d > 0)) return true;
    const origin = at3(dst.origin); if (!inside(tex, dst.mipLevel ?? 0, origin, w, h, d)) return false;
    const stride = (bpr + 255) & ~255, bytes = stride * h * d, at = (S.stageAt + 255) & ~255; if (at + bytes > STAGE_BYTES || bytes > BIG) return false;
    const src = ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : new Uint8Array(data), off = layout.offset ?? 0;
    if (off + ((d - 1) * rpi + h - 1) * bpr + Math.min(bpr, w * 16) > src.byteLength) return false;   /* the review LOW: data short of the layout is not staged (the plain call validates it) */
    if (!S.scratch || S.scratch.byteLength < bytes) S.scratch = new Uint8Array(Math.max(bytes, 64 << 10)); const tmp = S.scratch;   /* the review LOW: one scratch, reused */
    for (let z = 0; z < d; z++) for (let y = 0; y < h; y++) { const s0 = off + (z * rpi + y) * bpr; tmp.set(src.subarray(s0, s0 + Math.min(bpr, src.byteLength - s0)), (z * h + y) * stride); }
    orig.writeBuffer.call(S.queue, S.stage, at, tmp.buffer, tmp.byteOffset, bytes); S.stageAt = at + bytes;
    S.held.push({ tex: { texture: tex, mipLevel: dst.mipLevel ?? 0, origin, aspect: dst.aspect ?? 'all' }, at, bpr: stride, rows: h, size: { width: w, height: h, depthOrArrayLayers: d } });
    S.stats.texStaged++; noteLayers(S, tex, origin.z, d); S.stats.texStagedMB = Math.round((S.stats.texStagedMB + bytes / 1048576) * 100) / 100; return true;
  } catch (e) { return false; }
}
function patch() {
  if (CORE.patched || typeof GPUQueue === 'undefined') return false; CORE.patched = true;
  const Q = GPUQueue.prototype, B = GPUBuffer.prototype, T = GPUTexture.prototype;
  orig.submit = Q.submit; orig.writeBuffer = Q.writeBuffer; orig.writeTexture = Q.writeTexture; orig.copyExt = Q.copyExternalImageToTexture; orig.done = Q.onSubmittedWorkDone; orig.mapAsync = B.mapAsync; orig.bufDestroy = B.destroy; orig.texDestroy = T.destroy;
  const live = (q) => { const S = STATE.get(q); return S && (S.open || S.held.length) ? S : null; };
  Q.submit = function (list) {
    const S0 = STATE.get(this), S = live(this), W = {}, declared = takeDeclared(this, list, !!S0?.page, W); if (!S) { const r = orig.submit.call(this, list); if (S0) { noteCard(S0, S0.inFrame > 0 ? (S0.on ? 'world' : 'off') : 'loose'); if (!(S0.inFrame > 0)) looseSite(S0); } return r; }   /* fix3-budgets: only this queue's estimate and these buffers' own */
    const n = list?.length ?? 0, est = n * S.perCbMs + declared, cap = S.cap;
    const inChain = CORE.chain > 0 && S.chainHeld;
    if (S.heldCbs > 0 && (S.heldMs + est > cap.ms || S.heldCbs + n > cap.maxCbs)) { if (inChain) S.stats.chainOver++; else { S.stats.splits++; flush(S, 'split'); } }
    if (est > cap.ms) { S.stats.overCap++; const w = W.who ?? 'undeclared (the learned cost a buffer)', ob = (S.stats.overBy ??= {}); if (!ob[w]) noteCause('submit ' + w, 'one submit estimated at ' + Math.round(est) + ' ms, over the ' + cap.ms + ' ms cap: it goes out on its own; the submit layer cannot cut a command buffer, its producer must slice the work'); ob[w] = (ob[w] ?? 0) + 1; }   /* fix4-budgets: named at its source */
    if (CORE.chain > 0) S.chainHeld = true;
    for (const cb of list) S.held.push({ cb }); S.heldCbs += n; S.heldMs += est; if (S.heldMs > S.stats.maxHeldMs) S.stats.maxHeldMs = Math.round(S.heldMs * 10) / 10; S.stats.held += n; return undefined;
  };
  Q.writeBuffer = function (dst, dstOff, data, dataOffset, size) {
    const S = live(this); if (!S || !S.held.length) { if (S) S.stats.direct++; return orig.writeBuffer.apply(this, arguments); }
    const { buf, off, n } = bytesOf(data, dataOffset, size);
    if (n <= 0) return undefined;
    if (n > BIG) { flush(S, 'bigWrite'); S.stats.direct++; return orig.writeBuffer.apply(this, arguments); }
    const at = S.stageAt; if (at + n > STAGE_BYTES) { flush(S, 'stageFull'); S.stats.direct++; return orig.writeBuffer.apply(this, arguments); }
    orig.writeBuffer.call(this, S.stage, at, buf, off, n); S.stageAt = at + ((n + ALIGN - 1) & ~(ALIGN - 1));
    S.held.push({ dst, dstOff, at, n }); S.stats.staged++; return undefined;
  };
  const flushFirst = (name, o) => function () { const S = STATE.get(this); if (S && S.held.length) flush(S, name); return o.apply(this, arguments); };
  Q.copyExternalImageToTexture = flushFirst('copyExt', orig.copyExt);
  Q.onSubmittedWorkDone = function () { const S = STATE.get(this); if (!S || !S.held.length || !S.open) { if (S && S.held.length) flush(S, 'done'); return orig.done.apply(this, arguments); } S.stats.doneDeferred++; return new Promise((res, rej) => S.doneWait.push({ res, rej })); };
  Q.writeTexture = function (dst, data, layout, size) { const S = STATE.get(this); if (!S || !S.held.length) return orig.writeTexture.apply(this, arguments); const st = S.open ? stageTexture(S, dst, data, layout, size) : false; if (st) return undefined; flush(S, 'writeTexture'); return orig.writeTexture.apply(this, arguments); };
  const allFlush = (name, o) => function () { for (const S of states) if (S.held.length) flush(S, name); return o.apply(this, arguments); };
  const later = (o) => function () { for (const S of states) if (S.held.length && S.open) { S.toDestroy.push({ o: this, fn: o }); S.stats.destroyDeferred++; return undefined; } for (const S of states) if (S.held.length) flush(S, 'destroy'); return o.apply(this, arguments); };
  B.mapAsync = allFlush('map', orig.mapAsync); B.destroy = later(orig.bufDestroy); T.destroy = later(orig.texDestroy);
  // reading the canvas (drawImage, toBlob, toDataURL, createImageBitmap) presents it and expires the texture the held commands draw into: flush first
  const flushAll = (why = 'canvasRead') => { for (const S of states) if (S.held.length) flush(S, why); };
  const isCanvas = (x) => (typeof HTMLCanvasElement !== 'undefined' && x instanceof HTMLCanvasElement) || (typeof OffscreenCanvas !== 'undefined' && x instanceof OffscreenCanvas);
  for (const [P, names] of [[typeof CanvasRenderingContext2D !== 'undefined' && CanvasRenderingContext2D.prototype, ['drawImage']], [typeof HTMLCanvasElement !== 'undefined' && HTMLCanvasElement.prototype, ['toBlob', 'toDataURL']], [typeof OffscreenCanvas !== 'undefined' && OffscreenCanvas.prototype, ['convertToBlob', 'transferToImageBitmap']]]) {
    if (!P) continue;
    for (const n of names) { const o = P[n]; if (typeof o !== 'function') continue; P[n] = n === 'drawImage' ? function (src) { if (isCanvas(src)) flushAll(); return o.apply(this, arguments); } : function () { flushAll(); return o.apply(this, arguments); }; }
  }
  /*
 * THE CANVAS TEXTURE IS ONLY VALID IN THIS FRAME. Held work was flushed after the frame's LAST tracked rAF callback; when a callback id was never run or was cancelled out of sight
 * (an id left in the frame's set), the held work, which draws into the canvas texture, went out at the NEXT frame's first callback, after the browser presented and destroyed that texture:
 * 'Destroyed texture [... WebGPUSwapBufferProvider] used in a submit', the whole submit refused, a black canvas (3 of 10 Beech wood loads, 2 of 5 coral loads). Now a callback that takes the
 * canvas texture (getCurrentTexture) flushes at its own end: the frame's canvas work is always submitted inside the frame; other callbacks still batch.
 */
  if (typeof GPUCanvasContext !== 'undefined' && typeof GPUCanvasContext.prototype.getCurrentTexture === 'function') { const o = GPUCanvasContext.prototype.getCurrentTexture; GPUCanvasContext.prototype.getCurrentTexture = function () { for (const S of states) if (S.open) S.canvasUsed = true; return o.apply(this, arguments); }; }
  // a resize or a reconfigure expires it the same way. the last 24 are kept, with the canvas and its size (stats.configured)
  const noteCfg = (c, n, v) => { const e = { t: Math.round(performance.now()), n, id: c?.id || (c?.isConnected ? 'on the page' : 'off the page'), w: c?.width, h: c?.height, to: v }; for (const S of states) { const L = (S.stats.configured ??= []); L.push(e); if (L.length > 24) L.shift(); } };
  if (typeof GPUCanvasContext !== 'undefined') for (const n of ['configure', 'unconfigure']) { const o = GPUCanvasContext.prototype[n]; if (typeof o === 'function') GPUCanvasContext.prototype[n] = function () { noteCfg(this.canvas, n); flushAll('configure'); return o.apply(this, arguments); }; }
  if (typeof HTMLCanvasElement !== 'undefined') for (const n of ['width', 'height']) { const d = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, n); if (d?.set) Object.defineProperty(HTMLCanvasElement.prototype, n, { ...d, set(v) { noteCfg(this, n, v); flushAll('configure'); d.set.call(this, v); } }); }
  if (typeof createImageBitmap === 'function') { const o = createImageBitmap; globalThis.createImageBitmap = function (src) { if (isCanvas(src)) flushAll(); return o.apply(this, arguments); }; }
  return true;
}

// The frame is flushed after the LAST rAF callback of the frame (several pages register more than one): ids registered while a frame runs belong to the next one; a cancelled id leaves the set.
// Held work is never left behind: anything still held when the next frame's first callback starts is flushed there.
/*
 * a hosted world (build-world.js: the world draws the whole frame through RECAPI.draw, BUILD.rec.world) flashed with the
 * frame batched; the cause inside the batch is not found yet (no card run was allowed), so a hosted world submits the plain way until it is. ?submitbatch=1 forces the batch on a world, to measure.
 */
const hostedWorld = (g) => { try { return !!g.BUILD?.rec?.world; } catch (e) { return false; } };
function wrapRaf(g) {
  if (CORE.rafWrapped || !g.requestAnimationFrame) return; CORE.rafWrapped = true;
  const raf0 = g.requestAnimationFrame, cancel0 = g.cancelAnimationFrame; let nextIds = new Set(), curIds = new Set(), lastT = -1;
  const begin = () => { for (const S of states) { S.inFrame++; if (S.device === undefined) { const d = S.get(); if (d) { S.device = d; S.queue = d.queue; S.stage = d.createBuffer({ label: 'submit-batch staging', size: STAGE_BYTES, usage: GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST }); STATE.set(S.queue, S); } } const host = hostedWorld(g); if (host && S.held.length) flush(S, 'world'); S.open = !!S.queue && S.on && !host; } };
  const end = (last) => { for (const S of states) { const canvas = S.canvasUsed === true; S.canvasUsed = false; if ((last || canvas) && S.queue && S.held.length) { if (!last) S.stats.canvasFlushes++; }
      if ((last || canvas) && S.queue && S.held.length) { S.stats.frames++; flush(S, last ? 'last' : 'canvas'); } S.inFrame--; S.open = S.inFrame > 0 && S.on && !!S.queue; } };
  g.requestAnimationFrame = function (cb) {
    let id = 0;
    id = raf0.call(this, function (t) {
      if (t !== lastT) { lastT = t; for (const S of states) { if (S.held.length) { S.stats.late++; S.frameOpen = true; flush(S, 'late'); S.frameOpen = false; } S.lastFrameCbs = S.frameCbs; S.frameCbs = 0; frameDone(S); } curIds = nextIds; nextIds = new Set(); curIds.add(id); }
      curIds.delete(id); begin();
      const t0 = performance.now(); try { return cb(t); } finally { end(curIds.size === 0); billMain(performance.now() - t0); }   /* frame-bill.js, the submit with it */
    });
    nextIds.add(id); return id;
  };
  if (cancel0) g.cancelAnimationFrame = function (id) { nextIds.delete(id); curIds.delete(id); return cancel0.call(this, id); };
}

/* OWNER: one staging buffer of STAGE_BYTES a device (S.stage, made at the first frame), reused every frame; it goes with the device (device-budget.js retires it at pagehide) */
/** installSubmitBatch(() => renderer.backend?.device, { query }): the frame goes to the card in one submit. Returns the state (stats, on) or null where WebGPU or the switch is off. */
export function installSubmitBatch(getDevice, { query = typeof location !== 'undefined' ? location.search : '', g = typeof window !== 'undefined' ? window : null } = {}) {
  if (!g || !patch()) return null;
  const capOff = new URLSearchParams(query).get('submitcap') === '0';
  const S = { get: getDevice, device: undefined, queue: null, stage: null, held: [], stageAt: 0, open: false, inFrame: 0, on: true, canvasUsed: false, heldMs: 0, heldCbs: 0, frameCbs: 0, lastFrameCbs: 0, perCbMs: 0, chainHeld: false, doneWait: [], toDestroy: [], frameCard: 0, frameOpen: false, line: [],
    cap: capOff ? { ms: Infinity, maxCbs: Infinity, off: true } : { ...CAP_DEFAULT }, stats: { canvasFlushes: 0, late: 0, frames: 0, held: 0, flushes: 0, submitted: 0, staged: 0, direct: 0, splits: 0, overCap: 0, chainOver: 0, maxHeldMs: 0, learned: 0, card: 0, cause: {}, frameCardMax: 0, perFrame: [0, 0, 0, 0, 0], doneDeferred: 0, destroyDeferred: 0, texStaged: 0, texStagedMB: 0 } };
  /** the stall guard's card-clock time of the last frame: the cost of one command buffer is learned from it (up fast, down slowly; never above the cap) */
  S.learn = (gpuMs, cbs = S.lastFrameCbs || S.frameCbs) => { if (!(gpuMs >= 0) || !(cbs > 0)) return S.perCbMs; const per = Math.min(gpuMs / cbs, S.cap.ms === Infinity ? CAP_DEFAULT.ms : S.cap.ms), a = per > S.perCbMs ? 0.5 : 0.1; S.perCbMs = S.perCbMs + (per - S.perCbMs) * a; S.stats.learned++; return S.perCbMs; };
  S.page = ![...states].some((x) => x.page); states.add(S); wrapRaf(g); if (!g.__submitBatch) g.__submitBatch = S; (g.__submitBatches ??= []).push(S); S[KEY] = true; return S;   /* window.__submitBatch is the FIRST batch installed on the page (A18 read 0 frames, 0 card submits all run: this file reached again by another URL (web/speed, web/sdk copies) is a second module with its own patched latch, which installed later and took the name with a batch that never held a frame); every batch is in __submitBatches, and the rig reads the one with the most frames */   /* the first batch installed is the page renderer's: work with no device goes there */
}
