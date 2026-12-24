// source-pack.js. A geometry whose clusters were uploaded and released keeps its attributes PACKED: each float component is stored as its constant (no bytes) or as 16 bits over its own range, a Uint32 index whose values fit in 16 bits as a Uint16Array. Reading attribute.array gives the full array back at once (same type, same length, synchronously), so every reader keeps working unchanged: picking (Mesh.raycast), a recolour that writes the attributes, three's normal-path upload after a forget or an evict, a re-cluster. A restored attribute is packed again after REPACK_MS unless it was restored REPACK_MAX times (then it stays whole). The packed bytes sit in attribute.__pk (enumerable, so heap walks count them); the accessor is not enumerable, so a walk never unpacks. ?sourcekeep=1 keeps every source array whole. window.__sourcePack counts packed, packedMB, savedMB, restored, restoredMB, repacked, kept, split and the readers that unpacked by call site. Readers that unpack in three r187: the first upload (WebGPUAttributeUtils.createAttribute), a new pipeline's vertex layout (BYTES_PER_ELEMENT), Info.destroyAttribute on dispose (byteLength), raycast (position, index, normal, uv of the hit). Each gets the real array: never a stub, so nothing on the GPU can be sized from a fake. Error of a restored float: at most range / 131070 a component (a 40 m tree: 0.3 mm; a 0..1 colour: 8e-6); constants, components of whole numbers and indices are exact. A writer must read.array, write and set needsUpdate in one task: an array kept past a repack (PACK.repackMs) is a dropped copy. A reader that only reads uses readArray(a): nothing is unpacked; a restore that was only read is packed again, until PACK.readMax of them within PACK.readWindowMs (then it stays whole, as after PACK.repackMax written ones).

export const SOURCE_PACK = (globalThis.__sourcePack ??= { on: !/[?&]sourcekeep=1(&|$)/.test(globalThis.location?.search ?? ''), packed: 0, packedMB: 0, savedMB: 0, restored: 0, restoredMB: 0, repacked: 0, kept: 0, skipped: {}, readers: [], pumpMs: 0, queue: 0 });
export const PACK = { keepRef: true, stepVerts: 16384, bigVerts: 131072, minCount: 2048, keepRatio: 0.8, repackMs: 20000, repackMax: 3, readMax: 4, readWindowMs: 180000, sliceMs: 4, gapMs: 60 };
const MB = 1048576, IDS = new WeakMap(); let NID = 0; const OWN = new WeakMap();   /* array -> the attribute that packed it: a second attribute over the same array is left whole (packing both would hold the array and two packed copies) */
const skip = (why) => { SOURCE_PACK.skipped[why] = (SOURCE_PACK.skipped[why] ?? 0) + 1; return 0; };

/*
 * -> the packed form of a Float32Array of k components (null when a value is not finite): { t: 'f', k, n, lo, hi, vary, ex, q } (q: Uint16Array of the varying components, interleaved)
 * a component whose every value is a whole number (the bark's girth buv.z, -1 to 23: the
 * noise period round a branch, and step(buv.z, 0) picks twig from wood; sbB.z and sbD.y codes) came back as 2.99998 for 3, 5.5e-5 for 0: a seam round every branch and a twig flag flipped. Such a
 * component (range up to 65535) is stored as whole steps from its lowest value (ex[j] = 1): exact
 */
export function packFloats(a, k) { const it = packFloatsSteps(a, k, Infinity); let r = it.next(); while (!r.done) r = it.next(); return r.value; }
/* packFloats in steps of `step` vertices: yields between steps, returns the packed form or null */
export function* packFloatsSteps(a, k, step = PACK.stepVerts) {
  const n = a.length / k; if (!Number.isInteger(n)) return null;
  const lo = new Float64Array(k).fill(Infinity), hi = new Float64Array(k).fill(-Infinity), whole = new Uint8Array(k).fill(1);
  for (let i0 = 0; i0 < n; i0 += step) { const i1 = Math.min(n, i0 + step); for (let i = i0 * k; i < i1 * k; i += k) for (let c = 0; c < k; c++) { const v = a[i + c]; if (!Number.isFinite(v)) return null; if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v; if (whole[c] && !Number.isInteger(v)) whole[c] = 0; } if (i1 < n) yield; }
  const vary = []; for (let c = 0; c < k; c++) if (hi[c] > lo[c]) vary.push(c);
  const m = vary.length, q = new Uint16Array(n * m), ex = new Uint8Array(m), S = new Float64Array(m);
  for (let j = 0; j < m; j++) { const c = vary[j], l = lo[c]; ex[j] = whole[c] && hi[c] - l <= 65535 ? 1 : 0; S[j] = ex[j] ? 1 : 65535 / (hi[c] - l); }
  for (let i0 = 0; i0 < n; i0 += step) { const i1 = Math.min(n, i0 + step); for (let j = 0; j < m; j++) { const c = vary[j], l = lo[c], s = S[j]; for (let i = i0; i < i1; i++) q[i * m + j] = Math.round((a[i * k + c] - l) * s); } if (i1 < n) yield; }
  return { t: 'f', k, n, lo: Float32Array.from(lo), hi: Float32Array.from(hi), vary: Uint8Array.from(vary), ex, q };
}
export function unpackFloats(p) {
  const { k, n, lo, hi, vary, q } = p, out = new Float32Array(n * k), m = vary.length, ex = p.ex;
  for (let c = 0; c < k; c++) if (!(hi[c] > lo[c])) { const v = lo[c]; for (let i = c; i < out.length; i += k) out[i] = v; }
  for (let j = 0; j < m; j++) { const c = vary[j], l = lo[c], s = ex?.[j] ? 1 : (hi[c] - lo[c]) / 65535; for (let i = 0; i < n; i++) out[i * k + c] = l + q[i * m + j] * s; }
  return out;
}
/** a Uint32 index whose largest value fits in 16 bits -> { t: 'i', q: Uint16Array }; one whose steps from value to value all fit in 16 signed bits (a generated mesh's triangles are local) -> { t: 'd', q: Int16Array,
 *  first }; else null. Both exact */
export function packIndex(a) {
  let mx = 0, dOk = a.length > 0; for (let i = 0; i < a.length; i++) { if (a[i] > mx) mx = a[i]; if (dOk && i && (a[i] - a[i - 1] > 32767 || a[i] - a[i - 1] < -32768)) dOk = false; }
  if (mx <= 65535) return { t: 'i', q: Uint16Array.from(a) }; if (!dOk) return null;
  const q = new Int16Array(a.length); for (let i = 1; i < a.length; i++) q[i] = a[i] - a[i - 1]; return { t: 'd', q, first: a[0] };
}
function unpackDeltas(p) { const out = new Uint32Array(p.q.length); let v = p.first; if (out.length) out[0] = v; for (let i = 1; i < out.length; i++) { v += p.q[i]; out[i] = v; } return out; }
const bytesOf = (p) => p.t !== 'f' ? p.q.byteLength : p.q.byteLength + p.lo.byteLength + p.hi.byteLength + p.vary.byteLength + (p.ex?.byteLength ?? 0);
const decode = (p) => (p.t === 'i' ? Uint32Array.from(p.q) : p.t === 'd' ? unpackDeltas(p) : unpackFloats(p));

/*
 * r187's MeshletDrawingPipeline._updateGeometry runs for every meshlet geometry every render (_checkedGeometries is new each begin()), pushes buffer.array into a
 * state and compares it by identity: reading .array unpacked every packed geometry the next frame, the new array read as a change, _disposeGeometry pulled the set from the pool and the next draw clustered
 * it again on the main thread; the state also held the original array (memory up, not down). The pipeline's check now compares an array's ID: a small object per array (IDS, weak), which a pack and an
 * unpack keep (the attribute carries it in __pkId) and only a real new array (attribute.array = x) changes. Packing waits until a pipeline has this check (SOURCE_PACK.checked).
 */
const idOfArray = (v) => { if (!v || typeof v !== 'object') return v; let t = IDS.get(v); if (!t) IDS.set(v, (t = { id: ++NID })); return t; };
/** the identity of an attribute's array, without unpacking it */
export function arrayId(a) { if (a.__pk) return a.__pkId;   /* unpacked, the array itself is mapped to the same ID, and a plain new array (a.array = x) gets its own */
  const d = Object.getOwnPropertyDescriptor(a, 'array'); return idOfArray(d && 'value' in d ? d.value : a.array); }
/** r187's _updateGeometry with the array's ID in place of the array (the same state otherwise; a state the stock check left compares an array by its ID) */
export function installGeometryCheck(pipe) {
  if (!pipe || pipe.__packCheck || typeof pipe._updateGeometry !== 'function' || typeof pipe._disposeGeometry !== 'function' || !pipe._geometryStates) return false;
  pipe.__packCheck = true; SOURCE_PACK.checked = true;
  const same = (p, s) => p === s || (ArrayBuffer.isView(p) && idOfArray(p) === s);
  pipe._updateGeometry = function (geometry) {
    if (this._checkedGeometries.has(geometry)) return; this._checkedGeometries.add(geometry);
    const state = [];
    for (const [name, attribute] of [['index', geometry.index], ...Object.entries(geometry.attributes)]) {
      state.push(name, attribute); if (attribute === null) continue;
      const buffer = attribute.isInterleavedBufferAttribute === true ? attribute.data : attribute, version = attribute.isInstancedBufferAttribute === true ? 0 : buffer.version;
      state.push(buffer, version, arrayId(buffer), attribute.count, attribute.itemSize, attribute.normalized, attribute.offset, buffer.stride);
    }
    const previous = this._geometryStates.get(geometry);
    if (previous !== undefined && (previous.length !== state.length || previous.some((v, i) => !same(v, state[i])))) { this._disposeGeometry(geometry); geometry.computeBoundingSphere(); geometry.computeBoundingBox(); }
    this._geometryStates.set(geometry, state);
  };
  return true;
}
/*
 * three r187 reads only the SHAPE of an array in three places (WebGPUAttributeUtils.getVertexBufferLayout: BYTES_PER_ELEMENT; _getVertexFormat: its constructor;
 * Info._getAttributeMemorySize: byteLength), and each decoded the whole array. installMetaReaders(renderer) wraps those three: inside
 * them a packed attribute's .array answers its shape (the real constructor, length, byteLength, BYTES_PER_ELEMENT) without decoding; everywhere else it is the real array, as before
 */
let META = 0; const SHAPE = new WeakMap();
const shapeOf = (p) => { let s = SHAPE.get(p); if (!s) { const C = p.t === 'f' ? Float32Array : Uint32Array, length = p.t === 'f' ? p.n * p.k : p.q.length; s = { constructor: C, BYTES_PER_ELEMENT: C.BYTES_PER_ELEMENT, length, byteLength: length * C.BYTES_PER_ELEMENT }; SHAPE.set(p, s); } return s; };
const metaOnly = (o, k) => { const f = o?.[k]; if (typeof f !== 'function' || f.__pkMeta) return false; const w = function (...a) { META++; try { return f.apply(this, a); } finally { META--; } }; w.__pkMeta = true; o[k] = w; return true; };
export function installMetaReaders(renderer) {
  const U = renderer?.backend?.attributeUtils, I = renderer?.info; let n = 0;
  if (U) { const P = Object.getPrototypeOf(U); n += metaOnly(P, 'getVertexBufferLayout') + metaOnly(P, '_getVertexFormat'); }
  if (I) n += metaOnly(Object.getPrototypeOf(I), '_getAttributeMemorySize');
  SOURCE_PACK.metaReaders = (SOURCE_PACK.metaReaders ?? 0) + n; return n;
}
/*
 * a writer that kept `const pos = attr.array` writes into the array it holds; a restore decoded a second array and the upload sent the old data. The packed form now remembers its
 * array weakly: held by anyone, it is still alive and IS the restored array (nothing lost, nothing decoded); let go by everyone, it is collected and no one can write to it
 */
const KEPT = new WeakMap();
function plain(a, v) { Object.defineProperty(a, 'array', { value: v, writable: true, configurable: true, enumerable: true }); }
function restore(a) {
  const p = a.__pk; if (!p) return undefined; const kept = KEPT.get(p)?.deref?.(), v = kept ?? decode(p); if (kept) SOURCE_PACK.keptBack = (SOURCE_PACK.keptBack ?? 0) + 1; if (a.__pkId) IDS.set(v, a.__pkId); plain(a, v); a.__pk = null;   /* the same ID: the pipeline's check sees no change */
  SOURCE_PACK.restored++; SOURCE_PACK.restoredMB += v.byteLength / MB; a.__restores = (a.__restores ?? 0) + 1; a.__restoredAt = a.version;
  /* the first 8 readers were all one rig read): every reader by its call site, counted (at most 12 sites) */
  { const st = String(new Error().stack ?? '').split('\n').slice(3, 5).map((l) => l.trim().replace(/^at /, '').replace(/\(.*\//, '(').replace(/:\d+\)?$/, '')).join(' < ').slice(0, 140), R = SOURCE_PACK.readers, r = R.find((x) => x[0] === st); if (r) r[1]++; else if (R.length < 12) R.push([st, 1]); }
  const g = a.__pkGeo?.deref?.(), whole = (a.__writes ?? 0) >= PACK.repackMax || a.__readOften; if (g && !whole) packSoon(g, PACK.repackMs); else if (whole) SOURCE_PACK.kept++;
  return v;
}
/** packs one attribute in place; -> bytes saved (0 when it was left whole) */
export function packAttribute(a, g = null) {
  if (!a || a.__pk || a.isInterleavedBufferAttribute || a.isInstancedBufferAttribute || a.isGLBufferAttribute) return 0;
  if (a.isStorageBufferAttribute || a.isStorageInstancedBufferAttribute) return skip('storage');   /* a compute kernel's buffer: three pads and reassigns its array */
  /*
 * the path tracer's planScene and the sky's topStandIn re-read the same crowns, 340 and 497 restores): only a restore that was WRITTEN (its version moved before the repack) counts
 * toward keeping the array whole; a reader that only read costs a decode and a repack, never the memory
 */
  /* S13 review of 0027e7e67 (MEDIUM): with no cap a reader that re-reads (the path tracer re-plans) decoded and repacked every cycle: PACK.readMax read-only restores within PACK.readWindowMs keep it whole too */
  if (a.__restoredAt !== undefined) {
    const t = globalThis.performance?.now?.() ?? Date.now();
    if (a.version !== a.__restoredAt) a.__writes = (a.__writes ?? 0) + 1; else { const R = (a.__reads ??= []); R.push(t); if (R.length > PACK.readMax) R.shift(); if (R.length >= PACK.readMax && t - R[0] < PACK.readWindowMs) a.__readOften = true; }
    a.__restoredAt = undefined;
  }
  if ((a.__writes ?? 0) >= PACK.repackMax) return skip('written often');
  if (a.__readOften) return skip('read often');
  const d = Object.getOwnPropertyDescriptor(a, 'array'); if (!d || !('value' in d)) return skip('accessor');   /* a lean or lazy array (cull.js, carpet.js) is someone else's */
  const v = d.value; if (!v || v.length < PACK.minCount * (a.itemSize || 1)) return skip('small');
  if (a.usage === 35048 || a.updateRanges?.length) return skip('dynamic');   /* DynamicDrawUsage, or a partial upload waiting */
  if (v instanceof Float32Array && !a.normalized && v.length / (a.itemSize || 1) > PACK.bigVerts) { if (!JOBS.has(a)) { JOBS.set(a, { it: packFloatsSteps(v, a.itemSize), v, ver: a.version, g }); SOURCE_PACK.split = (SOURCE_PACK.split ?? 0) + 1; arm(0); } return 0; }   /* a big one in steps across the pump's turns (runJobs) */
  let p = null; if (v instanceof Float32Array && !a.normalized) p = packFloats(v, a.itemSize); else if (v instanceof Uint32Array && a.itemSize === 1) p = packIndex(v); else return skip('type');
  return install(a, g, v, p);
}
const JOBS = new Map();
/** the big attributes' steps inside the turn's budget; a job whose attribute was written or replaced meanwhile is dropped (packed again when idle) */
function runJobs(until) {
  const now = () => globalThis.performance?.now?.() ?? Date.now();
  for (const [a, J] of JOBS) { if (now() > until) return false; const d = Object.getOwnPropertyDescriptor(a, 'array');
    if (a.__pk || J.g?.__disposedPack || a.version !== J.ver || !d || d.value !== J.v) { JOBS.delete(a); continue; }
    let r = J.it.next(); while (!r.done && now() <= until) r = J.it.next(); if (!r.done) return false; JOBS.delete(a); install(a, J.g, J.v, r.value); }
  return true;
}
function install(a, g, v, p) {
  if (!p) return skip(v instanceof Uint32Array ? 'wide index' : 'not finite');
  const b = bytesOf(p); if (b > v.byteLength * PACK.keepRatio) return skip('no gain');
  const first = OWN.get(v)?.deref?.(); if (first && first !== a) return skip('shared array'); OWN.set(v, new WeakRef(a));
  a.__pkId = idOfArray(v); a.__pk = p; if (PACK.keepRef) KEPT.set(p, new WeakRef(v));   /* keepRef false: the tests' way to read the decoded form while they hold the original */ if (g) a.__pkGeo = new WeakRef(g);
  Object.defineProperty(a, 'array', { configurable: true, enumerable: false, get() { return META > 0 && a.__pk ? shapeOf(a.__pk) : restore(a); }, set(x) { a.__pk = null; a.__pkId = null; plain(a, x); } });   /* a real new array: a new ID (the pipeline clusters it again, as r187 would) */
  SOURCE_PACK.packed++; if (a.__restores) SOURCE_PACK.repacked++; SOURCE_PACK.packedMB += v.byteLength / MB; SOURCE_PACK.savedMB += (v.byteLength - b) / MB;
  return v.byteLength - b;
}
/** packs every attribute and the index of a geometry the GPU draws from its clusters; -> bytes saved */
export function packGeometry(g, until = Infinity) {
  if (!SOURCE_PACK.on || !g?.attributes || g.userData?.keepSource || g.__disposedPack) return 0;
  if (!SOURCE_PACK.checked) return skip('no pipeline check');   /* a pipeline still on r187's own check would read every packed array the next frame */
  if (Object.keys(g.morphAttributes ?? {}).length) return skip('morph');
  if ((g.groups?.length ?? 0) > 1) return skip('groups');   /* each material group is clustered on its own draw: a later one would unpack the whole geometry */
  let s = 0; const now = () => globalThis.performance?.now?.() ?? Date.now();
  for (const a of [...Object.values(g.attributes), g.index]) { if (!a) continue; if (now() > until) { SOURCE_PACK.split = (SOURCE_PACK.split ?? 0) + 1; packSoon(g); break; } s += packAttribute(a, g); }   /* one crown took 82 ms): past the turn's end the rest waits for the next turn */
  if (!g.__pkHooked && typeof g.addEventListener === 'function') { g.__pkHooked = true; g.addEventListener('dispose', () => { g.__disposedPack = true; QUEUE.delete(g); }); }
  return s;
}
/** an attribute's array for a reader that only READS it (never writes into it, never keeps it): a packed attribute is decoded for this reader alone and stays packed (no restore, no repack);
 *  the decode is shared while it lives (a WeakRef per packed form). -> null for an interleaved attribute (read it with getX). The path tracer's planScene and meshlet-top's topStandIn are its readers */
export function readArray(a) {
  if (!a || a.isInterleavedBufferAttribute) return null; const p = a.__pk; if (!p) return a.array;
  let v = PEEK.get(p)?.deref?.(); if (!v) v = KEPT.get(p)?.deref?.(); if (!v) { v = decode(p); PEEK.set(p, new WeakRef(v)); SOURCE_PACK.peeks = (SOURCE_PACK.peeks ?? 0) + 1; SOURCE_PACK.peekMB = (SOURCE_PACK.peekMB ?? 0) + v.byteLength / MB; }
  return v;
}
const PEEK = new WeakMap();
/** true when an attribute's array is packed now */
export const isPacked = (a) => !!a?.__pk;
/** the bytes an attribute holds now without unpacking it (heap walks, evals) */
export const heldBytes = (a) => (a?.__pk ? bytesOf(a.__pk) : (Object.getOwnPropertyDescriptor(a ?? {}, 'array')?.value?.byteLength ?? 0));

const QUEUE = new Map(); let pumpT = null, pumpAt = Infinity;   /* the pump's next turn: a sooner pack moves it earlier (a repack 20 s away never holds back a fresh release) */
/** packs a geometry a little later, a few at a time (never more than PACK.sliceMs a turn) */
export function packSoon(g, ms = 0) {
  if (!SOURCE_PACK.on || !g || g.__disposedPack) return; const at = (globalThis.performance?.now?.() ?? Date.now()) + ms;
  QUEUE.set(g, Math.max(QUEUE.get(g) ?? 0, at)); SOURCE_PACK.queue = QUEUE.size; arm(QUEUE.get(g));
}
function arm(at) {
  const now = globalThis.performance?.now?.() ?? Date.now(), due = Math.max(at, now + PACK.gapMs); if (pumpT && pumpAt <= due) return;
  if (pumpT) clearTimeout(pumpT); pumpAt = due; pumpT = setTimeout(pump, due - now); pumpT?.unref?.();   /* node: a waiting repack never holds a test open */
}
function pump() {
  pumpT = null; pumpAt = Infinity; const now = () => globalThis.performance?.now?.() ?? Date.now(), t0 = now(); let next = Infinity;
  if (!runJobs(t0 + PACK.sliceMs)) next = t0;   /* the big attributes' steps first, inside the same turn */
  for (const [g, at] of QUEUE) { if (at > t0) { next = Math.min(next, at); continue; } if (now() - t0 > PACK.sliceMs) { next = t0; break; } QUEUE.delete(g); try { packGeometry(g, t0 + PACK.sliceMs); } catch (e) { skip('threw'); } }
  SOURCE_PACK.pumpMs = Math.max(SOURCE_PACK.pumpMs, Math.round(now() - t0)); SOURCE_PACK.queue = QUEUE.size;
  SOURCE_PACK.sliceMsMax = Math.max(SOURCE_PACK.sliceMsMax ?? 0, +(now() - t0).toFixed(2)); if ((QUEUE.size || JOBS.size) && next < Infinity) arm(next); else if (JOBS.size) arm(0);
}

/*
 * released meshlet set's geometry was packed (releaseClusters). EVERY MESH'S GEOMETRY that has stood in the scene IDLE_MS is now packed too (the plain path, the member hosts, the grove's crowns on a
 * pool that is not lean): three r187 reads a plain mesh's arrays only at its first upload, a new pipeline's vertex layout, a wireframe and a dispose (renderers/common Geometries.js, Info.js,
 * WebGPUAttributeUtils.js), each of which unpacks it at once (and it packs again after PACK.repackMs). Storage, instanced, interleaved, dynamic, morph and grouped attributes stay whole (packAttribute).
 * Under a pipeline still on r187's own geometry check nothing is packed (packGeometry's SOURCE_PACK.checked).
 * geoBill(root): what every geometry holds NOW, by mesh name, WITHOUT unpacking (heldBytes): a heap walk that reads attribute.array unpacks every packed array (and four such walks in 3 min keep
 * them whole for good: PACK.readMax), so read this, never .array
 */
/*
 * A packed float comes back within range / 131070: only an object-sized geometry is packed (its box at most IDLE.maxSpanM across: 120 m -> 0.9 mm), never the land or a sea, whose whole array a brush
 * stroke uploads again (6.4 km -> 5 cm: a seam).
 */
export const IDLE = { ms: 10000, everyMs: 5000, maxSpanM: 120 };
const SEEN = new WeakMap(), verOf = (g) => { let v = g.index?.version ?? 0; for (const k in g.attributes) v += g.attributes[k]?.version ?? 0; return v; };
/* the land's own meshes (land-surface.js land-one-tile, follow-ground.js, the far land), whose writers keep their arrays: by their marks, whatever their size */
const LAND_NAME = /^(?:far-)?land(?:-|$)|^follow-ground/, isLand = (o, g) => !!(o.userData?.landTile || o.userData?.landOne || g.userData?.landTile) || LAND_NAME.test(o.name || '');
/* the widest side of a geometry's box, read without giving the geometry a boundingBox it did not have (three keeps one up to date only for whoever made it) */
function spanOf(g) { const b = g.boundingBox; if (b) return Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z); const p = g.attributes.position, A = p.isInterleavedBufferAttribute ? null : p.array; if (!A || p.itemSize < 3) return Infinity; let s = 0;
  for (let c = 0; c < 3; c++) { let lo = Infinity, hi = -Infinity; for (let i = c; i < A.length; i += p.itemSize) { const v = A[i]; if (v < lo) lo = v; if (v > hi) hi = v; } if (!(hi - lo <= s)) s = hi - lo; } return s; }
/** packs (soon) every idle mesh geometry under root; -> how many were queued this call */
export function packIdle(root, now = globalThis.performance?.now?.() ?? Date.now()) {
  if (!SOURCE_PACK.on || !SOURCE_PACK.checked || !root?.traverse) return 0; let n = 0;
  root.traverse((o) => { const g = o.geometry; if (!o.isMesh || o.isBatchedMesh || o.isSkinnedMesh || !g?.attributes || g.__pkIdle || g.__disposedPack || g.userData?.keepSource || o.userData?.keepSource) return; if (isLand(o, g)) { g.__pkIdle = true; skip('land'); return; } const v = verOf(g), s = SEEN.get(g); if (s == null || s.v !== v) { SEEN.set(g, { t: now, v }); return; } const t = s.t;   /* idle = no attribute written for IDLE.ms (a geometry an animation writes every frame, which may keep its array, is never packed) */
    if (now - t < IDLE.ms) return; g.__pkIdle = true; if (!g.attributes.position || g.attributes.position.__pk) return; if (!(spanOf(g) <= IDLE.maxSpanM)) { skip('large'); return; } packSoon(g); n++; });
  SOURCE_PACK.idleQueued = (SOURCE_PACK.idleQueued ?? 0) + n; return n;
}
/** -> { MB (held now), wholeMB (as if every packed array were whole), packedMB (whole MB of the packed ones), geometries, top: [[name, MB held, whole MB]] } without unpacking anything */
export function geoBill(root, top = 12) {
  const seen = new Set(), by = new Map(); let held = 0, whole = 0, packed = 0;
  root?.traverse?.((o) => { const g = o.geometry; if (!g?.attributes || seen.has(g)) return; seen.add(g); let h = 0, w = 0;
    for (const a of [...Object.values(g.attributes), g.index]) { if (!a || a.isInterleavedBufferAttribute) continue; const b = heldBytes(a); h += b; if (a.__pk) { const W = a.__pk.n != null && a.__pk.k != null ? a.__pk.n * a.__pk.k * 4 : (a.count || 0) * (a.itemSize || 1) * 4; w += W; packed += W; } else w += b; }
    held += h; whole += w; const k = String(o.name || g.name || o.type).replace(/\|\d+\|[\d.]+\|/, '|*|').slice(0, 60), e = by.get(k) ?? [0, 0, 0]; e[0] += h; e[1] += w; e[2]++; by.set(k, e); });
  return { MB: +(held / MB).toFixed(1), wholeMB: +(whole / MB).toFixed(1), packedMB: +(packed / MB).toFixed(1), geometries: seen.size, top: [...by].sort((a, b) => b[1][0] - a[1][0]).slice(0, top).map(([k, e]) => [k, +(e[0] / MB).toFixed(1), +(e[1] / MB).toFixed(1), e[2]]) };
}
