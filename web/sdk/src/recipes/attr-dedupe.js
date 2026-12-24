// attr-dedupe.js: a dynamic attribute is uploaded only when it changed. three's Attributes.update re-uploads every DynamicDrawUsage attribute on EVERY call: Bindings calls it once per draw object whose binding group holds a storage buffer (a buffer shared by 13 materials was written 13 times a frame), and every InstancedMesh's instanceMatrix is Dynamic by default, so a tree's or a rock's unchanged matrices went up every frame (Everything moving: 700 queue.writeBuffer calls and 470 KB a frame; the load wrote 1.47 GB). This wraps renderer._attributes.update for dynamic attributes only: 1. the same attribute, same version, same animation frame: not written again; 2. a new frame, version unchanged AND the bytes unchanged (FNV over the array, every word up to 128 KB, a sample of 1 in 16 above): not written. A version bump or any changed byte always uploads, so code that edits an array without needsUpdate (what Dynamic hid) still lands. An attribute with no GPU buffer yet always goes through. Off with ?attrdedupe=0. installAttrDedupe(renderer) (idempotent, waits for renderer.init); window.__attrDedupe = { skipped, unchanged, uploaded, installs }.
const DYNAMIC = 35048, FULL_WORDS = 32768, STILL_N = 8, STILL_EVERY = 8, HASH_BYTES = 4 << 20, hashed = { f: -1, b: 0 }; let PH = 0;   /* THREE.DynamicDrawUsage; 128 KB */
let FRAME = 0, looping = false;
const startFrames = () => { if (looping || typeof requestAnimationFrame !== 'function') return; looping = true; const t = () => { FRAME++; requestAnimationFrame(t); }; requestAnimationFrame(t); };   /* registered first, so it runs first in each frame */
const STATS = (globalThis.__attrDedupe ??= { skipped: 0, unchanged: 0, uploaded: 0, installs: 0 });
function hashOf(arr) {
  if (!arr || !arr.buffer) return 0;
  const words = arr.byteLength >> 2, u = new Uint32Array(arr.buffer, arr.byteOffset, words), step = words <= FULL_WORDS ? 1 : 16; let h = 2166136261 ^ words;
  for (let i = 0; i < words; i += step) h = Math.imul(h ^ u[i], 16777619);
  if (step > 1) { const t = Math.max(0, words - 64); for (let i = t; i < words; i++) h = Math.imul(h ^ u[i], 16777619); }
  return h >>> 0;
}
export function installAttrDedupe(renderer, tries = 0) {
  if (!renderer) return false; const A = renderer._attributes;
  if (!A && tries < 240) { setTimeout(() => installAttrDedupe(renderer, tries + 1), 250); return false; }   /* the renderer is not initialised yet: its attribute table appears with init() */
  if (!A || A.__dedupe || typeof A.update !== 'function') return false;
  try { if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('attrdedupe') === '0') return false; } catch { /* no location */ }
  const update = A.update.bind(A), last = new WeakMap(); startFrames();
  A.update = function (attribute, type) {
    if (attribute.usage === DYNAMIC && (attribute.array?.byteLength & 3) === 0 && A.get(attribute).version !== undefined) {
      const s = last.get(attribute), arr = attribute.array;
      if (s && s.v === attribute.version && s.a === arr) {
        if (s.f === FRAME) { STATS.skipped++; return; }
        /*
 * an attribute whose bytes held still STILL_N frames is hashed only every
 * STILL_EVERY-th frame (staggered by its own phase), and past HASH_BYTES hashed in a frame only an attribute that changed at its last look is hashed (the still ones wait a frame). A version bump always uploads at once; only an edit made without
 * needsUpdate (what Dynamic hid) can land a few frames late
 */
        if (s.def < STILL_EVERY + s.ph && ((s.still >= STILL_N && ((FRAME + s.ph) % STILL_EVERY) !== 0) || (s.still > 0 && hashed.f === FRAME && hashed.b >= HASH_BYTES))) { s.f = FRAME; s.def++; STATS.deferred = (STATS.deferred ?? 0) + 1; return; }   /* s.def (S13 LOW on 640edbea4): never more than STILL_EVERY plus its phase looks in a row unhashed (the phase spreads the forced ones over frames), so the byte cap cannot starve one */
        s.def = 0;
        if (hashed.f !== FRAME) { hashed.f = FRAME; hashed.b = 0; } hashed.b += Math.min(arr.byteLength, FULL_WORDS * 4 + (arr.byteLength >> 4));
        const h = hashOf(arr);
        if (h === s.h) { s.f = FRAME; s.still++; STATS.unchanged++; return; }
        s.h = h; s.f = FRAME; s.still = 0; STATS.uploaded++; return update(attribute, type);
      }
      last.set(attribute, { f: FRAME, v: attribute.version, a: arr, h: hashOf(arr), still: 0, def: 0, ph: (PH = (PH + 1) % STILL_EVERY) }); STATS.uploaded++;
    }
    return update(attribute, type);
  };
  A.__dedupe = true; STATS.installs++; return true;
}
export const attrDedupeStats = () => ({ ...STATS });
