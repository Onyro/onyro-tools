// upload-pace.js. a texture is allocated on the card EMPTY (three makes the GPU texture but skips its data while source.dataReady is false; WebGPU zero-fills it), and its texels go up only in pieces, through the device's own queue.writeTexture, at most BUDGET bytes a frame (8 MB) across every store. Nothing ever uploads a whole big texture again. lazyTexture(tex) marks a DataTexture / DataArrayTexture / Data3DTexture to allocate without upload (call before its first use) gpuOf(tex) { dev, gt } once the texture lives on the card, else null pace.push(tex, key, bytes, write) queue one piece: the newest write for the same texture and region replaces the queued one pace.state() { queued, frames, bytes, maxFrame, pieces, waits } (also globalThis.__lensUploads)
import { frameOrTimer } from './frame-tap.js';
import { admission } from '../../speed/gpu-admit.js';
import { atRest, REST_MS } from '../../speed/drawn-frame.js';
import { bumpTraceRevision } from '../../trace/trace-revision.js';
/* fix4-paint: a device's loss is CONFIRMED only by its own lost promise (watched once per device); a missing or failed fence is never taken for completion */
const LOST = new WeakSet(), WATCHED = new WeakSet();
export function watchLost(dev) { if (!dev || typeof dev !== 'object' || WATCHED.has(dev)) return; WATCHED.add(dev); try { const p = dev.lost; if (p && typeof p.then === 'function') p.then(() => LOST.add(dev), () => {}); } catch (e) { /* no lost promise: never confirmed */ } }
export const deviceLost = (dev) => { watchLost(dev); return !!dev && LOST.has(dev); };
/* fix4-paint: a promise with an end. -> the promise's own answer, or a rejection (err.code 'deadline') after ms; the late answer is still handled (no unhandled rejection) */
export function within(p, ms, why = 'no answer') { let t = 0; const d = new Promise((_, no) => { t = setTimeout(() => { const e = new Error('deadline: ' + why + ' in ' + Math.round(ms / 100) / 10 + ' s'); e.code = 'deadline'; no(e); }, ms); t?.unref?.(); }); return Promise.race([Promise.resolve(p), d]).finally(() => clearTimeout(t)); }
/** fix4-paint (fresh light-trace-3, paint side): THE PAINT REVISION IS RAISED WHERE A PAINT LAYER'S WRITES WERE ACCEPTED (a land tile's joined receipt, an item region, a volume brick, a kind page, a kind atlas slot,
 *  a fine level), never on drained bytes. -> the revision count. globalThis.__paintRevProducer tells the tracer the producer is live */
export function paintLanded(layer, detail = null) { globalThis.__paintRevProducer = true; try { return bumpTraceRevision('paint', { layer, ...(detail ?? {}) }); } catch (e) { return 0; } }
/*
 * a job may say when its writes were really ISSUED (push(..., issued): issued(true) once every writeTexture of the job went out, including bands that waited at the head;
 * issued(false) when a waiting band was dropped), and pushBands resolves from that, never from the write callback alone (a band the hard limits deferred was published a step early). After a stall the
 * budget comes back GRADUALLY (SLOW_BUDGET, then doubling each step to BUDGET), and a gap over 1 s counts as a stall unless the queue was empty; what a step wrote is reported to the GPU admission.
 */
export const BUDGET = 8 * 1024 * 1024;
/* the budget was bytes only, so 8 MiB of 2 KB volume bricks was up to 4096 writeTexture calls, twice (colour and maps), in one submit; a step now also stops at MAX_PIECES calls */
export const MAX_PIECES = 256;
export const SLOW_BUDGET = 2 * 1024 * 1024, SLOW_GAP_MS = 28;   /* J2: after a frame longer than SLOW_GAP_MS (a page under 36 fps) a step uploads SLOW_BUDGET at most: uploads never stack on a late frame */
/*
 * audit-pipe: the limits were soft: a first piece bigger than the budget went whole (an 8 MB volume slab under the 2 MB slow budget) and MAX_PIECES counted jobs, not writes.
 * Now they are HARD: no writeTexture larger than PIECE_MAX (the slow budget) ever goes out: a bigger one is SPLIT into bands of layers, then rows (offset and origin moved, nothing copied); a step never passes
 * its budget in real bytes (each write measured from its layout, not the declared size) nor MAX_PIECES writeTexture calls; what does not fit waits at the head of the queue for the next step. A band whose
 * texture was re-made or freed meanwhile is dropped (counted). The API is unchanged: pace.push(tex, key, bytes, write, ready).
 */
export const PIECE_MAX = SLOW_BUDGET, JOB_WRITES = 8;
/*
 * THE RATE LANE. A job pushed with
 * { rate: true } (the open's background producers: the carpet cover map, the light probes, the bark sets) is also held to RATE_BYTES_S across every such job, a bucket of RATE_CAP (one piece) refilled
 * with time: any one second carries at most RATE_CAP + RATE_BYTES_S + one piece (16 MB), and a texture on it is written once a step at most. The paint lane keeps the frame budget alone. st.rate { bytes, waits, maxSec }
 */
export const RATE_BYTES_S = 12 * 1024 * 1024, RATE_CAP = PIECE_MAX;
/** the bytes one writeTexture reads: bytesPerRow x rows x layers (the layout's own numbers), else the data's length */
export function writeBytes(data, layout, size) { const z = dimsOf(size), bpr = layout?.bytesPerRow; if (bpr > 0) return bpr * z.h * z.d; const n = data?.byteLength ?? data?.length ?? 0; return Math.max(0, n - (layout?.offset ?? 0)); }
/** one writeTexture cut into bands of at most max bytes: whole layers first, then rows of one layer; [{ dst, data, layout, size, bytes }]. A write without bytesPerRow (one row) cannot be cut and comes back whole */
/* a band of the data: a view of its own bytes when the offset falls on an element (nothing copied), else the same data with the offset moved */
const cut = (data, layout, at, len, rows) => { const B = data?.BYTES_PER_ELEMENT ?? 1; if (ArrayBuffer.isView(data) && at % B === 0) { const a = at / B, e = Math.min(data.length, Math.ceil((at + len) / B)); return { data: data.subarray(a, e), layout: { ...layout, offset: 0, rowsPerImage: rows } }; } return { data, layout: { ...layout, offset: at, rowsPerImage: rows } }; };
export function splitWrite(dst, data, layout, size, max = PIECE_MAX) {
  const z = dimsOf(size), o = orgOf(dst?.origin), bpr = layout?.bytesPerRow, off = layout?.offset ?? 0, all = writeBytes(data, layout, size);
  if (all <= max || !(bpr > 0)) return [{ dst, data, layout, size, bytes: all }];
  const rpi = layout.rowsPerImage ?? z.h, img = bpr * rpi, out = [], sz = (w, h, d) => ({ width: w, height: h, depthOrArrayLayers: d });
  const per = Math.floor(max / (bpr * z.h));
  if (per >= 1) { for (let z0 = 0; z0 < z.d; z0 += per) { const k = Math.min(per, z.d - z0); out.push({ dst: { ...dst, origin: { x: o.x, y: o.y, z: o.z + z0 } }, ...cut(data, layout, off + z0 * img, bpr * rpi * k, rpi), size: sz(z.w, z.h, k), bytes: bpr * z.h * k }); } return out; }
  const rows = Math.max(1, Math.floor(max / bpr));
  for (let zi = 0; zi < z.d; zi++) for (let y0 = 0; y0 < z.h; y0 += rows) { const k = Math.min(rows, z.h - y0); out.push({ dst: { ...dst, origin: { x: o.x, y: o.y + y0, z: o.z + zi } }, ...cut(data, layout, off + zi * img + y0 * bpr, bpr * k, k), size: sz(z.w, k, 1), bytes: bpr * k }); }
  return out;
}
export function lazyTexture(tex) { if (tex?.source) tex.source.dataReady = false; return tex; }
/*
 * review-paint: three r187 keeps, per texture, the bind groups made with it (renderer._textures.get(t).bindGroups) and each binding's current
 * texture (binding.texture, moved to the new one by NodeSampledTexture.update when the node was rebound and the object drew). -> the number of bind groups that still hold tex (0: nothing can submit it, it may be freed),
 * or null when the renderer has no such table (unknown: keep it). Never a frame count: a culled object that has not drawn since still holds the old texture
 */
export function bindGroupsHolding(tex, R = globalThis.BUILD?.renderer ?? globalThis.lensHost?.renderer) { const TX = R?._textures; if (!TX || typeof TX.has !== 'function' || typeof TX.get !== 'function') return null; if (!TX.has(tex)) return 0; const bg = TX.get(tex)?.bindGroups; if (!bg) return 0; let n = 0; for (const g of bg) for (const b of g?.bindings ?? []) if (b?.texture === tex) { n++; break; } return n; }
/*
 * It is freed only once NO bind group holds any of its textures (bindGroupsHolding 0: every object that drew it has drawn the new one, or never will) AND a queue fence after that check passed
 * (onSubmittedWorkDone: every submit that sampled it is done). Never a frame count or a wall timer: the timer only looks again (every `every` ms while something waits). Unknown renderer tables (null): kept and
 * counted (state().unknown); a fence that fails: kept, looked at again. No renderer at all (node): freed at once (nothing is on a card).
 * const RT = createRetirer('projector'); RT.retire(obj); RT.check(); RT.state() -> { retired, freed, kept, unknown, fenceErr }
 */
/*
 * fix4-paint: THE OWNER IS KEPT FROM THE RETIRE. Each entry remembers the renderer (and so the device) that held it when it was retired; a later renderer, or none, never
 * decides for it. Freed only on: no bind group of THAT renderer holds it AND a fence of THAT device's queue resolved after the check; or that device's loss confirmed (its lost promise). A missing fence
 * (no queue, onSubmittedWorkDone absent or throwing), a rejected fence and a fence with no answer in FENCE_MS are QUARANTINE: kept, counted (noFence, fenceErr, fenceLate), looked at again; never freed.
 * Retired with no renderer at all (node, nothing on a card): freed at once, counted (noOwner)
 */
export const FENCE_MS = 10000;
export function createRetirer(name = 'lens', { renderer = () => globalThis.BUILD?.renderer ?? globalThis.lensHost?.renderer ?? null, every = 500, keep = () => false, fenceMs = FENCE_MS } = {}) {
  const L = [], st = { name, retired: 0, freed: 0, fenceErr: 0, noFence: 0, fenceLate: 0, noOwner: 0, lostFreed: 0 }; let timer = 0;
  const texOf = (o) => (o?.isTexture || !(o?.isRenderTarget || o?.texture) ? [o] : [...new Set([o.texture, ...(o.textures ?? []), o.depthTexture].filter(Boolean))]);   /* a target (or a { texture } holder): its textures; anything else is a texture */
  const holds = (o, R) => { let n = 0; for (const t of texOf(o)) { const h = bindGroupsHolding(t, R); if (h === null) return null; n += h; } return n; };
  const free = (e) => { const i = L.indexOf(e); if (i < 0) return; L.splice(i, 1); clearTimeout(e.ft); try { e.o.dispose?.(); } catch (er) { /* gone */ } st.freed++; };
  const soon = () => { if (!timer && L.length) { timer = setTimeout(check, every); timer?.unref?.(); } };
  function check() { clearTimeout(timer); timer = 0;
    for (const e of [...L]) { if (e.fencing || keep(e.o)) continue; const R = e.R; if (!R) { st.noOwner++; free(e); continue; }
      const dev = R.backend?.device ?? null; if (dev && deviceLost(dev)) { st.lostFreed++; free(e); continue; }   /* the owner's device is lost: nothing of it is in flight */
      const h = holds(e.o, R); e.unknown = h === null; if (h !== 0) continue;
      let p = null; try { p = dev?.queue?.onSubmittedWorkDone?.() ?? null; } catch (er) { p = null; }
      if (!p || typeof p.then !== 'function') { if (!e.noFence) st.noFence++; e.noFence = true; continue; }   /* no evidence the GPU is done: kept (looked at again) */
      e.fencing = true; e.noFence = false; const tok = (e.tok = (e.tok ?? 0) + 1);
      e.ft = setTimeout(() => { if (e.tok !== tok || !e.fencing) return; e.fencing = false; st.fenceLate++; soon(); }, fenceMs); e.ft?.unref?.();   /* a fence with no answer: asked again later, never a free */
      p.then(() => { if (e.tok === tok) free(e); }, () => { if (e.tok !== tok) return; clearTimeout(e.ft); e.fencing = false; st.fenceErr++; if (deviceLost(dev)) { st.lostFreed++; free(e); } else soon(); }); }
    soon(); return L.length; }
  return { retire(o) { if (!o || L.some((e) => e.o === o)) return false; L.push({ o, R: renderer() ?? null, fencing: false, unknown: false }); st.retired++; check(); return true; }, check, holding: (o) => L.some((e) => e.o === o),
    state: () => ({ ...st, kept: L.length, unknown: L.filter((e) => e.unknown).length, quarantined: L.filter((e) => e.noFence).length }), list: () => L.map((e) => e.o) };
}
export const gpuOf = (tex) => { const R = globalThis.BUILD?.renderer ?? globalThis.lensHost?.renderer ?? globalThis.__kindsRenderer, dev = R?.backend?.device, gt = R?.backend?.get?.(tex)?.texture; return dev && gt && tex.version > 0 ? { dev, gt } : null; };
/* every piece is checked against its texture's real size, layer count and mips before writeTexture; a piece out of bounds is dropped and the first 5 are kept in badWrites (texture name, origin, size) */
const dimsOf = (s) => (Array.isArray(s) ? { w: s[0] ?? 1, h: s[1] ?? 1, d: s[2] ?? 1 } : { w: s?.width ?? 1, h: s?.height ?? 1, d: s?.depthOrArrayLayers ?? 1 });
const orgOf = (o) => (Array.isArray(o) ? { x: o[0] ?? 0, y: o[1] ?? 0, z: o[2] ?? 0 } : { x: o?.x ?? 0, y: o?.y ?? 0, z: o?.z ?? 0 });
export function writeInBounds(dst, size) {
  const t = dst?.texture; if (!t) return false; if (typeof t.width !== 'number') return true;   /* a texture of unknown size (a test double) cannot be checked */ const mip = dst.mipLevel ?? 0, o = orgOf(dst.origin), z = dimsOf(size), sh = (v) => Math.max(1, v >> mip);
  if (!(mip >= 0 && mip < (t.mipLevelCount ?? 1))) return false; const W = sh(t.width), H = sh(t.height), D = t.dimension === '3d' ? sh(t.depthOrArrayLayers) : t.depthOrArrayLayers;
  return [o.x, o.y, o.z, z.w, z.h, z.d].every((v) => Number.isInteger(v) && v >= 0) && o.x + z.w <= W && o.y + z.h <= H && o.z + z.d <= D;
}
/*
 * fix3-paint-write: EVERY JOB HAS EXACTLY ONE TERMINAL RESULT. issued(ok, why) is called once per job, on:
 * issue (true: every writeTexture of the job went out, its bands at the head included, and the step's validation scope came back clean), error (false: a write that threw, now or at the head, a band out of
 * bounds, a band over PIECE_MAX that cannot be cut, a WebGPU validation error in a step that carried it), replacement (false: a newer push of the same texture and key), cancellation (false: discard, the
 * texture disposed or re-made), or deadline (false: the target never reached the card or never became ready within TARGET_WAIT_MS of waiting for it; time queued behind other work does not count).
 * A raw job without an owner (no issued) waits for its target up to RAW_WAIT_MS, then ends counted (state().stale). Validation: each step that writes opens ONE error scope a device
 * and pops it at the step's end; an error marks every job the step touched failed (their owners hear false, never true) and is dispatched again as the device's uncapturederror, so the page's health
 * Issue, validation and completion stay distinct: issued(true) never means the GPU finished, only that the writes were accepted
 */
export const TARGET_WAIT_MS = 120000;
/*
 * paint-jobs S12: A PIECE THAT CANNOT ISSUE BACKS OFF, AND NOTHING WAITS FOR EVER. The kind atlas's 13 slot writes waited for a texture no drawn material sampled (it never reached
 * the card): the step looked at all 13 every 500 ms for 120 s, their owner failed, rebuilt and pushed them again, for good (waits rising 26 a second at idle), and each look took the paint turn. Now:
 * a piece whose texture is not on the card or not ready is looked at again after LOOK_MS, doubling to LOOK_MAX_MS (never every frame, never every step); the step takes the paint turn only when a piece
 * can issue; a piece still waiting after STUCK_LOOKS looks is REPORTED (state().stuck: texture, key, why, seconds); an owned piece ends false at its deadline (TARGET_WAIT_MS), and a raw piece (no owner)
 * ends at RAW_WAIT_MS (counted, state().stale): a later write of its region queues it again. What a look costs: gpuOf (a WeakMap read) and its ready(); no writeTexture, no allocation, no submit
 */
export const LOOK_MS = 500, LOOK_MAX_MS = 8000, GRACE_LOOKS = 2, STUCK_LOOKS = 10, RAW_WAIT_MS = 600000;   /* GRACE_LOOKS: the first looks are at the next step (a texture made this frame is on the card the next) */
/*
 * fix3-paint-write x fix3-budgets: EVERY BAND IS ADMITTED BEFORE IT IS WRITTEN. The device's ledger is asked (its bytes, the device);
 * now: taken, then written; wait: the band waits at the head and the step ends (a band waiting ADMIT_CLAIM_MS asks with a claim: admitted while the frame stays under one submit); refuse or split: its owner ends
 * false; a wait past ADMIT_WAIT_MS ends an OWNED job false ('expired', the turn(force: false) rule: a wait is never a turn). A raw job (no owner) keeps waiting. Nothing is reported after the fact
 */
export const ADMIT_WAIT_MS = 4000, ADMIT_CLAIM_MS = 1000, VALIDATE_MS = 10000;
/*
 * fix4-paint: A HIDDEN OR COVERED WINDOW STILL MAKES PROGRESS. The ledger's frame moves only on a drawn frame; a window that draws nothing never rolled it for the pacer (it asks, it never turns),
 * so after one frame's budget every owned band expired. At a REST (drawn-frame atRest: nothing drawn for REST_MS) the pacer rolls a ledger whose frame has not moved for REST_MS itself, once per REST_MS, as
 * turn() does: one frame's budget per rest interval, honest progress, never a burst
 */
const ROLLS = new WeakMap();
function restRoll(L, tn, st) { if (!L || typeof L.nextFrame !== 'function') return; const r = ROLLS.get(L); if (!r || r.no !== L.frameNo) { ROLLS.set(L, { no: L.frameNo, at: tn }); return; } if (atRest() && tn - r.at >= REST_MS) { L.nextFrame(); r.no = L.frameNo; r.at = tn; st.restRolls = (st.restRolls ?? 0) + 1; } }
function createPace() {
  const Q = new Set(), regions = new WeakMap(), head = [];   /* head: bands of a cut write and writes that did not fit, first in the next step: { tex, key, gt, w: { dst, data, layout, size, bytes }, job } */
  const st = { queued: 0, frames: 0, bytes: 0, maxFrame: 0, pieces: 0, waits: 0, last: 0, failed: 0, validation: 0 }, badWrites = [], fails = [];
  let inStep = false; const later = [];
  /*
 * fix4-paint: `failed`, `why` and `fails` count REAL failures only (threw, validation, rejected, out of bounds, expired, deadline); a newer write of the same region (replaced) and a cancel
 * (discard, dispose, a run that ended) are counted apart in `ended`
 */
  const ENDED = /^(replaced|cancelled)\b/;
  const note = (job, why) => { const k = String(why).split(':')[0].slice(0, 40); if (ENDED.test(k)) { (st.ended ??= {})[k] = (st.ended[k] ?? 0) + 1; return; } st.failed++; (st.why ??= {})[k] = (st.why[k] ?? 0) + 1; if (fails.length >= 8) fails.shift(); fails.push({ tex: job.tex?.name || job.tex?.label || '?', key: job.key, why: String(why).slice(0, 160) }); };
  const call = (job) => { try { job.issued?.(job.ok, job.why, { job: job.seq, key: job.key }); } catch (e) { st.cbErr = String(e?.message ?? e).slice(0, 160); } };
  /*
 * fix4-paint: A JOB IN VALIDATION KEEPS ITS OWNER. A job whose writes all went out leaves the queue but stays in `inflight` until its error scopes answer: a discard, a newer write of the same
 * region and the texture's dispose still find it (it hears false), and its scopes have a deadline (VALIDATE_MS: no answer is a failure, never a pass)
 */
  const inflight = new Set(); let seqN = 0;
  /** THE terminal result: once per job; inside a step the owner hears it after the step (never re-entered mid-step) */
  const settle = (job, ok, why = null) => { if (!job || job.settled) return false; job.settled = true; clearTimeout(job.vt); inflight.delete(job); job.ok = !!ok; job.why = ok ? null : String(why ?? job.why ?? 'failed'); if (!ok) note(job, job.why); if (inStep && ok) later.push(job); else call(job); return true; };   /* a failure is heard at once (its run ends and takes its waiting bands out in this very step) */
  /** a job whose writes all went out: true once the error scopes of every step that carried it came back clean (within VALIDATE_MS) */
  const finish = (job) => { if (job.settled) return; if (job.failed) { settle(job, false); return; } const P = job.scopes; if (!P?.size) { settle(job, true); return; }
    inflight.add(job); hookFlight(job.tex); const vms = globalThis.__paceValidateMs ?? VALIDATE_MS; job.vt = setTimeout(() => settle(job, false, 'validation: no answer from the error scope in ' + vms / 1000 + ' s'), vms); job.vt?.unref?.();   /* __paceValidateMs: tests only */
    Promise.all([...P]).then(() => settle(job, !job.failed, job.why), () => settle(job, false, 'validation: the error scope was lost')); };
  /** the in-flight jobs of tex (and key) hear false */
  const endFlight = (fn, why) => { let n = 0; for (const j of [...inflight]) if (fn(j)) { settle(j, false, why); n++; } return n; };
  const guard = (dev, job) => ({ queue: { writeTexture(dst, data, layout, size) { if (writeInBounds(dst, size)) return dev.queue.writeTexture(dst, data, layout, size); st.dropped = (st.dropped ?? 0) + 1; const o = job.job ?? job; o.failed = true; o.why ??= 'out of bounds: the texture is smaller than the write';   /* the owner hears it failed */ if (badWrites.length < 5) { const t = dst?.texture; badWrites.push({ tex: job.tex?.name || t?.label || '?', key: job.key, origin: orgOf(dst?.origin), size: dimsOf(size), mip: dst?.mipLevel ?? 0, texSize: t ? [t.width, t.height, t.depthOrArrayLayers, t.mipLevelCount ?? 1] : null }); } } } });
  let scheduled = null;
  const cancelStep = () => {
    const task = scheduled;
    scheduled = null;
    task?.cancel?.();
  };
  function schedule(delay = 0) {
    if (scheduled) return;
    const task = scheduled = {};
    const run = () => { if (scheduled === task) { scheduled = null; step(); } };
    if (!delay && globalThis.requestAnimationFrame) {
      task.cancel = frameOrTimer(run, 500);
    } else {
      const id = setTimeout(run, delay || 16);
      task.cancel = () => clearTimeout(id);
    }
  }
  function forget(tex, pending) {
    tex.removeEventListener?.('dispose', pending.dispose);
    regions.delete(tex);
  }
  /** a job out of the queue (and its texture's region map), no result given here */
  const unqueue = (job) => { Q.delete(job); const pending = regions.get(job.tex); if (pending && pending.jobs.get(job.key) === job) { pending.jobs.delete(job.key); if (!pending.jobs.size) forget(job.tex, pending); } };
  let lastStepT = 0;
  /* fix4: a texture with jobs in validation ends them at its dispose (its region map, and so its own dispose hook, went when the jobs left the queue) */
  const flightHooked = new WeakSet(), hookFlight = (tex) => { if (flightHooked.has(tex) || typeof tex?.addEventListener !== 'function') return; flightHooked.add(tex); const off = () => { tex.removeEventListener?.('dispose', off); flightHooked.delete(tex); endFlight((j) => j.tex === tex, 'cancelled: the texture was disposed while its writes were validated'); }; tex.addEventListener('dispose', off); };
  const headHooked = new WeakSet(), hookHead = (tex) => { if (headHooked.has(tex) || typeof tex?.addEventListener !== 'function') return; headHooked.add(tex); const off = () => { tex.removeEventListener?.('dispose', off); headHooked.delete(tex); dropHead((h) => h.tex === tex, 'cancelled: the texture was disposed'); }; tex.addEventListener('dispose', off); };   /* a texture freed while its bands wait drops them, and their owners hear false */
  /** bands out of the head; every owner of a dropped band hears false (once) */
  const dropHead = (fn, why) => { const owners = new Set(); for (let i = head.length - 1; i >= 0; i--) if (fn(head[i])) { const [h] = head.splice(i, 1); if (h.job) owners.add(h.job); } for (const j of owners) { j.waitN = 0; settle(j, false, why); } return owners.size; };
  let ramp = BUDGET, hadWork = false, stepNo = 0, rateLeft = RATE_CAP, rateT = 0; st.rate = { bytes: 0, waits: 0 };
  /* paint-job1-queue: an upload step is the PAINT party's frame (paint-turns.js): a drawn frame the late kind-hook install owns carries no upload; the step waits for the next frame */
  /* S12: is any piece able to go now? The head, or a queued piece whose look is due, on the card and ready (one that is not backs off here, so the main loop skips it) */
  const issuable = (tn) => { if (head.length) return true; let miss = null; for (const job of Q) { if (job.look > tn || job.seen === stepNo) continue; if (miss?.has(job.tex)) { notReady(job, tn, 'not on the card'); continue; } if (!gpuOf(job.tex)) { (miss ??= new Set()).add(job.tex); notReady(job, tn, 'not on the card'); continue; } if (job.ready && !job.ready()) { notReady(job, tn, 'not ready'); continue; } return true; } return false; };
  /* the next look due among the queued pieces (ms from now), LOOK_MS..LOOK_MAX_MS */
  const nextLook = (tn) => { let t = Infinity; for (const job of Q) { const l = job.look ?? tn; if (l < t) t = l; if (t <= tn) break; } return Math.max(LOOK_MS, Math.min(LOOK_MAX_MS, Math.ceil(t - tn))); };
  const step = () => { cancelStep(); stepNo++; { const T = globalThis.__paintTurns; if (T && Q.size + head.length > 0) { const t0 = performance.now(); if (!issuable(t0)) { st.idleSteps = (st.idleSteps ?? 0) + 1; st.queued = Q.size; st.head = head.length; if (Q.size) schedule(nextLook(t0)); return; } if (!T.take('paint')) { st.turnWaits = (st.turnWaits ?? 0) + 1; schedule(); return; } } } inStep = true; const done = [], scoped = new Map(); let n = 0;
    try {
    const tn = performance.now(), gap = lastStepT ? tn - lastStepT : 0, stall = gap > SLOW_GAP_MS && (gap < 1000 || hadWork);
    ramp = stall ? SLOW_BUDGET : Math.min(BUDGET, ramp * 2); const budget = ramp; rateLeft = Math.min(RATE_CAP, rateLeft + (rateT ? (tn - rateT) * RATE_BYTES_S / 1000 : RATE_CAP)); rateT = tn; let rateUsed = 0; const rateTex = new Set(), rateHeld = (j) => !!j?.rate && (rateLeft - rateUsed <= 0 || rateTex.has(j.tex));   /* a texture on the rate lane is written once a step at most */ if (stall && gap >= 1000) st.stallSteps = (st.stallSteps ?? 0) + 1; lastStepT = tn; let used = 0, missing, full = false;
    const fits = (b) => n < MAX_PIECES && used + b <= budget;
    /* the admission of one band: { verdict, why }; 'now' is taken (charged to this frame and the next submit of that device) */
    const admit = (dev, owner, bytes) => { const work = { who: 'paint uploads', lane: 'paint uploads', bytes, device: dev ?? null }; let v; try { const L = admission(dev ?? null); restRoll(L, tn, st); v = L.ask(work, { claim: owner.admitT != null && tn - owner.admitT >= ADMIT_CLAIM_MS }); if (v.verdict === 'now') { L.take(work, v.ms); owner.admitT = undefined; st.admitted = (st.admitted ?? 0) + 1; if (v.claimed) st.claimed = (st.claimed ?? 0) + 1; } else if (v.verdict === 'wait') { owner.admitT ??= tn; st.admitWaits = (st.admitWaits ?? 0) + 1; } } catch (e) { v = { verdict: 'refuse', why: 'the admission threw: ' + String(e?.message ?? e).slice(0, 100) }; } return v; };
    const admitEnd = (owner, v) => v.verdict === 'refuse' || v.verdict === 'split' ? 'refused: the GPU admission said ' + v.verdict + (v.why ? ' (' + v.why + ')' : '') : v.verdict === 'wait' && owner.issued && owner.admitT != null && tn - owner.admitT > ADMIT_WAIT_MS ? 'expired: no GPU admission in ' + ADMIT_WAIT_MS / 1000 + ' s (a wait is never a turn)' : null;
    /* one validation scope a device a step (opened at its first write, popped after the loops) */
    const scopeOf = (dev, owner) => { let s = scoped.get(dev); if (!s) { s = { touched: new Set(), on: false }; if (typeof dev?.pushErrorScope === 'function' && typeof dev?.popErrorScope === 'function') { try { dev.pushErrorScope('validation'); s.on = true; } catch (e) { s.on = false; } } scoped.set(dev, s); } s.touched.add(owner); };
    const issue = (dev, job, w) => { scopeOf(dev, job.job ?? job); guard(dev, job).queue.writeTexture(w.dst, w.data, w.layout, w.size); used += w.bytes; n++; };
    const failOwner = (j, why) => { j.failed = true; j.why = why; dropHead((h) => h.job === j, why); j.waitN = 0; settle(j, false, why); };
    /* the head first: bands and deferred writes, in order; a band whose texture was re-made or freed is dropped */
    const headDone = (h) => { const j = h.job; if (!j || j.settled || j.waitN <= 0) return; if (--j.waitN === 0) done.push(j); };
    const heldRate = [];   /* a rate-lane band held this step stands aside (in order) so the paint lane's bands behind it still go; it is back at the front after the loop */
    while (head.length) { const h = head[0], g = gpuOf(h.tex); if (!g || g.gt !== h.gt) { head.shift(); st.bandsDropped = (st.bandsDropped ?? 0) + 1; if (h.job) failOwner(h.job, 'cancelled: the texture was re-made or freed before its band went'); continue; } if (!fits(h.w.bytes) && n === 0 && used === 0) { head.shift(); st.rejected = (st.rejected ?? 0) + 1; if (h.job) failOwner(h.job, 'rejected: a band no step can carry'); continue; }   /* a band no step can ever carry is REJECTED and its owner settled false: the head never sticks */
    if (!fits(h.w.bytes)) { full = true; if (n >= MAX_PIECES) st.capped = (st.capped ?? 0) + 1; break; } if (h.job?.settled) { head.shift(); continue; } if (rateHeld(h.job)) { heldRate.push(head.shift()); st.rate.waits++; continue; }
    { const own = h.job ?? h, v = admit(g.dev, own, h.w.bytes); if (v.verdict !== 'now') { const end = admitEnd(own, v); if (end) { head.shift(); st.admitEnded = (st.admitEnded ?? 0) + 1; failOwner(own, end); continue; } full = true; break; } }   /* admitted before it is written */
    head.shift(); if (h.job?.rate) { rateUsed += h.w.bytes; rateTex.add(h.tex); } try { issue(g.dev, h, h.w); } catch (e) { st.err = String(e?.message ?? e).slice(0, 160); st.threw = (st.threw ?? 0) + 1; if (h.job) failOwner(h.job, 'threw: ' + st.err); continue; } if (h.job?.failed) { failOwner(h.job, h.job.why ?? 'out of bounds'); continue; } headDone(h); }   /* fix3: a deferred band that throws fails its owner */
    if (heldRate.length) head.unshift(...heldRate);   /* spread-ok: the bands held this step, a few */
    if (!full) for (const job of Q) {
    if (job.look > tn || job.seen === stepNo) continue;   /* S12: backing off, or already looked at in this step */
    if (missing?.has(job.tex)) { notReady(job, tn, 'not on the card'); continue; }
    const g = gpuOf(job.tex);
    if (!g) { (missing ??= new Set()).add(job.tex); notReady(job, tn, 'not on the card'); continue; }
    if (job.ready && !job.ready()) { notReady(job, tn, 'not ready'); continue; }
    job.nr = undefined; job.look = undefined; job.looks = 0;
    if (n >= MAX_PIECES - JOB_WRITES) { st.capped = (st.capped ?? 0) + 1; break; }   /* room for a whole job's writes (the land tile writes mask, colour and maps in one step) */
    if (rateHeld(job)) { st.rate.waits++; continue; }
    if (used && used + job.bytes > budget) break;   /* a piece waits for a step with room for it; one bigger than a step starts a fresh step and its bands spread over the next ones */
    unqueue(job);
    /* every write of the job is measured: it goes now if it fits, else it is cut to PIECE_MAX bands that wait at the head (in order: once one waits, the rest of the job waits behind it) */
    const at = head.length; let waiting = false;
    /* fix3: a band over PIECE_MAX that cannot be cut is REJECTED where it is made, whatever the ramp (it was rejected at 2 MiB after a stall and taken at 8 MiB otherwise) */
    const q = { queue: { writeTexture(dst, data, layout, size) { if (job.failed) return; const bands = splitWrite(dst, data, layout, size, PIECE_MAX); if (bands.length > 1) st.split = (st.split ?? 0) + 1; for (const w of bands) { if (w.bytes > PIECE_MAX) { st.unsplit = (st.unsplit ?? 0) + 1; st.rejected = (st.rejected ?? 0) + 1; job.failed = true; job.why = 'rejected: a write of ' + w.bytes + ' bytes that cannot be cut under ' + PIECE_MAX; return; } let go = false; if (!waiting && fits(w.bytes)) { const v = admit(g.dev, job, w.bytes); if (v.verdict === 'now') go = true; else if (v.verdict === 'refuse' || v.verdict === 'split') { job.failed = true; job.why = admitEnd(job, v); return; } } if (go) issue(g.dev, job, w); else { waiting = true; head.push({ tex: job.tex, key: job.key, gt: g.gt, w, job }); hookHead(job.tex); } } } } };
    const u0 = used, n0 = n; let threw = false; try { job.write(q, g.gt); } catch (e) { threw = true; st.err = String(e?.message ?? e).slice(0, 160); st.threw = (st.threw ?? 0) + 1; }
    if (threw || job.failed) { head.splice(at); job.failed = true; job.waitN = 0; settle(job, false, threw ? 'threw: ' + st.err : job.why); }   /* fix3: an immediate throw, a rejected or out-of-bounds write is a FAILURE, never issued(true) */
    else if (head.length > at) job.waitN = head.length - at;
    else if (n === n0 && job.issued) settle(job, false, 'cancelled: the job wrote nothing (zero writes are never an accepted receipt)');   /* fix4: a zero-write owned job ends false, apart from the failures */
    else done.push(job);   /* every write of the job issued now, or when its last waiting band goes */
    if (used - u0 < job.bytes) used = Math.max(used, u0 + Math.min(job.bytes, budget - u0)); if (n === n0) n++; if (job.rate) { rateUsed += used - u0; rateTex.add(job.tex); }   /* floors: a piece costs at least its declared size (up to what the step had left) and one call */
    if (head.length > at) { st.deferred = (st.deferred ?? 0) + (head.length - at); full = true; break; }
  }
    rateLeft -= rateUsed; st.rate.bytes += rateUsed;
    if (used > budget) st.over = (st.over ?? 0) + 1;   /* J5: a step above its budget (only a single piece bigger than the budget can do it); the node test reads 0 */
    if (n) { st.frames++; st.bytes += used; st.budget = budget; st.pieces += n; st.last = used; if (used > st.maxFrame) st.maxFrame = used; try { globalThis.__still?.reset?.(); } catch (e) { /* none */ } }   /* each band was charged when it was admitted, before its write (no report after the fact) */
    } finally {
      /* the step's validation scopes: popped now (the stack stays balanced in this one task); an error fails every job the step touched and is raised again as the device's uncapturederror */
      for (const [dev, s] of scoped) { if (!s.on) continue; let p; try { p = Promise.resolve(dev.popErrorScope()); } catch (e) { st.popThrew = (st.popThrew ?? 0) + 1; p = Promise.reject(e); }   /* fix4-paint: a pop that throws is a FAILURE (it was read as a clean scope) */
        const v = p.then((err) => { if (!err) return; st.validation++; const m = String(err?.message ?? err).slice(0, 200); st.firstValidation ??= m; for (const j of s.touched) { j.failed = true; j.why = 'validation: ' + m; } raise(dev, err, m); }, (e) => { for (const j of s.touched) { j.failed = true; j.why ??= 'validation: the error scope was lost (' + String(e?.message ?? e).slice(0, 80) + ')'; } });
        for (const j of s.touched) (j.scopes ??= new Set()).add(v); }
      inStep = false; for (const j of done) finish(j); const L = later.splice(0); for (const j of L) call(j);
      st.queued = Q.size; st.head = head.length; hadWork = !!(Q.size || head.length);
      if (Q.size || head.length) schedule(n || head.length ? 0 : nextLook(performance.now()));
    }
  };   /* S12: pieces that wait for their texture are looked at again when their own backoff is due (LOOK_MS doubling to LOOK_MAX_MS), never every frame */
  /** a job whose target is not on the card or not ready: its own clock (time queued behind other work never counts); it backs off (LOOK_MS doubling to LOOK_MAX_MS), is reported after STUCK_LOOKS looks,
   *  and ends at its deadline (owned: deadlineMs or TARGET_WAIT_MS, its owner hears false; raw: RAW_WAIT_MS, counted stale) */
  const stuck = new Map();
  function notReady(job, tn, why = 'not on the card') { st.waits++; job.nr ??= tn; job.looks = (job.looks ?? 0) + 1; job.seen = stepNo; job.nrWhy = why; const lim = job.deadlineMs ?? (job.issued ? TARGET_WAIT_MS : RAW_WAIT_MS);
    const back = job.looks <= GRACE_LOOKS ? 0 : Math.min(LOOK_MAX_MS, LOOK_MS * 2 ** Math.min(8, job.looks - GRACE_LOOKS - 1)); job.look = Math.min(tn + back, job.nr + lim + 1);   /* never looked at later than its deadline */
    if (job.looks === STUCK_LOOKS) { st.stuckN = (st.stuckN ?? 0) + 1; if (stuck.size >= 8) stuck.delete(stuck.keys().next().value); stuck.set(job, { tex: job.tex?.name || job.tex?.label || '?', key: String(job.key).slice(0, 40), why, owned: !!job.issued }); }
    if (!(tn - job.nr > lim)) return; unqueue(job); stuck.delete(job); st.expired = (st.expired ?? 0) + 1;
    if (!job.issued) { st.stale = (st.stale ?? 0) + 1; st.staleWhy = (job.tex?.name || '?') + ' ' + String(job.key).slice(0, 40) + ': ' + why + ' for ' + Math.round(lim / 1000) + ' s'; job.settled = true; return; }   /* a raw piece: nobody to tell; a later write of its region queues it again */
    settle(job, false, 'deadline: the texture was ' + why + ' for ' + Math.round(lim / 100) / 10 + ' s'); }
  const stuckNow = () => { const t = performance.now(), out = []; for (const [job, s] of stuck) { if (!Q.has(job)) { stuck.delete(job); continue; } out.push({ ...s, waitedS: Math.round((t - (job.nr ?? t)) / 1000), looks: job.looks }); } return out; };
  /* a validation error the step's scope caught, raised again for the page's listeners */
  function raise(dev, err, m) { try { if (typeof GPUUncapturedErrorEvent === 'function' && typeof dev?.dispatchEvent === 'function') { dev.dispatchEvent(new GPUUncapturedErrorEvent('uncapturederror', { error: err })); return; } } catch (e) { /* no synthetic event */ } try { console.error('[upload-pace] WebGPU validation error in a paint upload: ' + m); } catch (e) { /* no console */ } }
  return {
    issues: true, badWrites, fails,
    /* the queue by texture: { name: { n, bytes, onCard, oldestS } } (pieces that wait for a texture never on the card are named here) */
    queuedBy() { const o = {}, t = performance.now(); for (const job of Q) { const k = job.tex?.name || job.tex?.uuid || '?', e = (o[k] ??= { n: 0, bytes: 0, onCard: !!gpuOf(job.tex), oldestS: 0 }); e.n++; e.bytes += job.bytes; if (job.at) e.oldestS = Math.max(e.oldestS, Math.round((t - job.at) / 1000)); if (job.nrWhy && job.looks) { e.why = job.nrWhy; e.looks = Math.max(e.looks ?? 0, job.looks); e.owned = !!job.issued; } } return o; },
    /** push(tex, key, bytes, write, ready, issued, { deadlineMs }): issued(ok, why) is the job's ONE terminal result (see above) */
    push(tex, key, bytes, write, ready = null, issued = null, { deadlineMs = null, rate = false } = {}) {
      let pending = regions.get(tex);
      if (!pending) {
        pending = { jobs: new Map(), dispose: () => {
          if (regions.get(tex) !== pending) return;
          const gone = [...pending.jobs.values()]; for (const job of gone) Q.delete(job);
          pending.jobs.clear(); dropHead((h) => h.tex === tex, 'cancelled: the texture was disposed'); endFlight((j) => j.tex === tex, 'cancelled: the texture was disposed while its writes were validated');
          forget(tex, pending);
          for (const job of gone) settle(job, false, 'cancelled: the texture was disposed');   /* fix3 (budgets-3): a queued job of a freed texture hears false */
          st.queued = Q.size;
          if (!Q.size && !head.length) cancelStep();
        } };
        regions.set(tex, pending);
        tex.addEventListener?.('dispose', pending.dispose);
      }
      const prev = pending.jobs.get(key); if (prev) { Q.delete(prev); settle(prev, false, 'replaced: a newer write of the same region'); } dropHead((h) => h.tex === tex && h.key === key, 'replaced: a newer write of the same region');   /* a newer write for the region drops the older one; fix3 (cross-6): its owner hears false */
      endFlight((j) => j.tex === tex && j.key === key && j.issued, 'replaced: a newer write of the same region while the older was validated');   /* fix4: an owned older write still in validation is superseded too */
      const job = { tex, key, bytes, write, ready, issued, waitN: 0, at: performance.now(), deadlineMs: deadlineMs ?? null, seq: ++seqN, rate: !!rate };
      pending.jobs.set(key, job);
      Q.add(job);
      st.queued = Q.size;
      schedule();
      return job;
    },
    has(tex, key) { return regions.get(tex)?.jobs.has(key) ?? false; },
    /** S12: the pieces of tex waiting for it are looked at again at the next step (a caller that just put tex on the card, initTexture, says so); -> how many */
    wake(tex) { let n = 0; for (const job of Q) if (job.tex === tex && job.looks) { job.look = undefined; job.looks = Math.min(job.looks, GRACE_LOOKS); n++; } if (n) { cancelStep(); schedule(); } return n; },
    /** drop the queued writes of tex whose key matches; fix3 (budgets-3, cross-6): every dropped job hears false ('cancelled'), so a pushBands run ends at once instead of at the texture's dispose */
    discard(tex, matches, why = 'cancelled: discarded') {
      dropHead((h) => h.tex === tex && matches(h.key), why);
      const pending = regions.get(tex), gone = [];
      if (pending) {
        for (const [key, job] of pending.jobs) {
          if (!matches(key)) continue;
          pending.jobs.delete(key);
          Q.delete(job); gone.push(job);
        }
        if (!pending.jobs.size) forget(tex, pending);
      }
      for (const job of gone) settle(job, false, why);
      const fl = endFlight((j) => j.tex === tex && matches(j.key), why);   /* fix4: a discard still finds the jobs in validation */
      st.queued = Q.size;
      if (!Q.size && !head.length) cancelStep();
      return gone.length + fl;
    },
    step, pending: () => Q.size + head.length, inflight: () => inflight.size, state: () => ({ ...st, why: st.why ? { ...st.why } : undefined, ended: st.ended ? { ...st.ended } : undefined, queued: Q.size, head: head.length, inflight: inflight.size, fails: fails.slice(), stuck: stuckNow(), looking: [...Q].filter((j) => (j.looks ?? 0) > 0).length }),
  };
}
export const pace = globalThis.__lensUploadPace ??= createPace();
globalThis.__uploadPace ??= pace;
globalThis.__lensUploads = pace.state;
/*
 * A WHOLE TEXTURE IN ROW BANDS, through the one pacer.
 * the member paint layers and their mips) is cut into bands of at most BAND_BYTES (1 MB: under SLOW_BUDGET, so no single piece is ever larger than a slow frame's budget) and queued with pace.push.
 * pushBands(tex, prefix, { rows, rowBytes, write(dev, gt, y0, y1), bandBytes }) -> Promise<boolean>: true once every band was written; false when a newer pushBands of the same tex and prefix superseded it
 * or the texture was disposed first (the caller then publishes nothing). The caller publishes (binds the texture, sets a pose, rebinds nodes) only on true: never a half-written texture on screen.
 */
export const BAND_BYTES = 1024 * 1024;
const RUNS = new WeakMap();
export function bandRows(rows, rowBytes, bandBytes = BAND_BYTES) { const per = Math.max(1, Math.floor(bandBytes / Math.max(1, rowBytes))), out = []; for (let y = 0; y < rows; y += per) out.push([y, Math.min(rows, y + per)]); return out; }
/*
 * fix3-paint-write: a run ENDS ONCE: true when every band was issued and validated; false on the first band that failed (its why to onFail), a newer run of the same tex and prefix, the texture's dispose,
 * or a band's deadline (deadlineMs: waiting for a target that never reaches the card or never becomes ready). An ended run takes its waiting bands out of the pacer at once (they hear false), so nothing it
 * queued is written after its owner was told false. A test double without issued() acknowledges a band by its write: a write that throws is false (it was true in a finally)
 */
export function pushBands(tex, prefix, { rows, rowBytes, write, bandBytes = BAND_BYTES, ready = null, P = pace, deadlineMs = null, onFail = null, rate = false } = {}) {
  let runs = RUNS.get(tex); if (!runs) { runs = new Map(); RUNS.set(tex, runs); }
  runs.get(prefix)?.end(false, 'replaced: a newer upload of the same region');
  return new Promise((res) => {
    const bands = bandRows(rows, rowBytes, bandBytes); let left = bands.length, live = true;
    const end = (ok, why = null) => { if (!live) return; live = false; if (runs.get(prefix) === run) runs.delete(prefix); tex.removeEventListener?.('dispose', gone);
      if (!ok) { run.why = why ?? 'failed'; try { P.discard?.(tex, (k) => typeof k === 'string' && k.startsWith(prefix + ':'), 'cancelled: the run ended (' + String(run.why).slice(0, 80) + ')'); } catch (e) { /* none queued */ } try { onFail?.(run.why); } catch (e) { /* the owner's note */ } }
      res(ok); };
    const gone = () => end(false, 'cancelled: the texture was disposed'), run = { end, why: null }; runs.set(prefix, run); tex.addEventListener?.('dispose', gone);
    if (!left) { end(true); return; }
    const counted = !!P.issues, done = (ok, why) => { if (!live) return; if (!ok) { end(false, why); return; } if (--left === 0) end(true); };   /* audit-review-fix 9b: counted from the ISSUE of the last band's writes */
    for (const [y0, y1] of bands) { if (!live) break; P.push(tex, prefix + ':' + y0, (y1 - y0) * rowBytes, (dev, gt) => { if (!live) return; if (counted) { write(dev, gt, y0, y1); return; } try { write(dev, gt, y0, y1); } catch (e) { done(false, 'threw: ' + String(e?.message ?? e).slice(0, 120)); return; } done(true); }, ready, counted ? done : null, { deadlineMs, rate }); }
  });
}
/*
 * MIPS MADE ON THE CPU, PACED: a texture that needs mips gets mipmapsAutoUpdate = false (three never runs its GPU mip passes, which re-render every layer of an array) and its chain is made here,
 * one 2 x 2 box a level (the colour averaged in linear light when srgb), each level pushed in bands, the main thread given a turn between levels.
 * pushMips(tex, prefix, src, n, { layer, srgb }) -> Promise<boolean> (every band of every level written)
 */
const LIN = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
const ENC = Uint8Array.from({ length: 4096 }, (_, i) => { const x = i / 4095; return Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055)); });
export function mipDown(src, n, srgb) { const h = Math.max(1, n >> 1), out = new Uint8Array(h * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) { const i0 = (2 * y * n + 2 * x) * 4, i1 = i0 + 4, i2 = i0 + n * 4, i3 = i2 + 4, o = (y * h + x) * 4;
    for (let c = 0; c < 4; c++) out[o + c] = srgb && c < 3 ? ENC[Math.min(4095, Math.round((LIN[src[i0 + c]] + LIN[src[i1 + c]] + LIN[src[i2 + c]] + LIN[src[i3 + c]]) * 1023.75))] : (src[i0 + c] + src[i1 + c] + src[i2 + c] + src[i3 + c] + 2) >> 2; } return out; }
export const mipCount = (n) => Math.floor(Math.log2(Math.max(1, n))) + 1;
export async function pushMips(tex, prefix, src, n, { layer = 0, srgb = false, levels = mipCount(n), P = pace, rate = false } = {}) { const jobs = []; let a = src, sz = n;
  for (let m = 0; m < levels && sz >= 1; m++) { const arr = a, s = sz, rb = s * 4, lv = m; jobs.push(pushBands(tex, prefix + 'm' + lv, { P, rate, rows: s, rowBytes: rb, write: (dev, gt, y0, y1) => dev.queue.writeTexture({ texture: gt, mipLevel: lv, origin: { x: 0, y: y0, z: layer } }, arr.subarray(y0 * rb, y1 * rb), { bytesPerRow: rb, rowsPerImage: y1 - y0 }, { width: s, height: y1 - y0, depthOrArrayLayers: 1 }) }));
    if (s > 1 && m + 1 < levels) { await new Promise((r) => setTimeout(r, 0)); a = mipDown(a, s, srgb); } sz = s >> 1; }
  return (await Promise.all(jobs)).every(Boolean); }
