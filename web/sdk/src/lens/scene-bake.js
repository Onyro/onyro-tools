// scene-bake.js: THE SCENE BAKE. A remembered result, never the source: the records (adds, strokes, knobs, seeds) stay the truth; what is kept is what the build worked out from them, as plain attributes with our standard names (P, orient, pscale, Cd, variant; positions, normals, uv, index), so an open only places it. The land's own bake is land-cache.js (the same store idea, its own pack). AN ENTRY is any value of plain JSON and typed arrays, under a KEY: bakeKey(kind,...parts), a stable hash of SCENE_BAKE_CODE, the kind and the canonical JSON of everything the result was made from (the item record, the knobs, the land's records). An edit changes only the keys of what it touched: those miss and are built again; everything else hits. A miss is never an error. Producers: 'forest' web/build-add-make.js forestPlan: the planned trees of every forest (on the land's height, after the site and walk rules), the crowns, the layers' numbers (carpet-layers.js bakePlan) 'grove' botany/grove/trees.js: a grown variant's levels (bark, leaves, blades: every attribute and the index) and its density grid, so no growth runs on open 'coral' coral/members.js buildBundle: a bundle's built meshes (the worker's output), so no bundle builds on open WHERE: build/scenes/<scene>/bake/items.bin (gzip of the pack below), written through the scene server's /put after the build settles (debounced), read before anything is built. ?v=N reads that version's first, no ?v= the newest version's, then the scene's own. Pages with autosave=0 or dry=1 read and do not write, unless ?scenebake=1; ?scenebake=0 turns it off both ways. A derived file: ignored in git. HEAVY GEOMETRY IS NEVER IN THE SCENE: a baked result of HEAVY_MIN (1 MB) or more (a baked-crown coral bundle is about 100 MB, a grown variant) is not written to the scene's pack, and nothing heavy is written to the PC. The recipe and its knobs are the truth; the client builds it from them (the bundle worker, the cluster worker) and may keep the result in THIS BROWSER's own storage (lens/local-store.js, IndexedDB, each typed array compressed off the thread), keyed by the same content key, so a reopen on that device takes it from there (getAsync / fetchLocal); a fresh browser builds it on the fly. Small results (plans, placements, land) stay in the pack. A pack written before this, with a heavy entry inline, is read once and rewritten without it on the first quiet flush (migrate; the heavy entry goes to this browser's store). FORMAT: 'SB01' | u32 header length | JSON header (padded with spaces so the data starts on 8 bytes) | data. The header is { v, code, entries: [[key, value]] }, each typed array in a value written as { $t: type, o: byte offset, n: length } (8-byte aligned); read back as views on the one buffer, no copy. API SCENE_BAKE_CODE, bakeKey(kind,...parts), packBake(Map) -> Uint8Array, unpackBake(bytes) -> Map | null, sceneBake (the store: ready, get, put, has, flush, stats)
import { stableHash, canon, fetchBin } from '../recipes/terrain/land-cache.js';
import { localGetRaw, localPutRaw } from './local-store.js';
export const SCENE_BAKE_CODE = 'sb1';   /* bump when a producer changes what it bakes (each producer also keeps its own version in its key) */

export const bakeKey = (kind, ...parts) => kind + ':' + stableHash(SCENE_BAKE_CODE + '|' + kind + '|' + parts.map(canon).join('|'));

const TYPES = { f4: Float32Array, f8: Float64Array, u4: Uint32Array, i4: Int32Array, u2: Uint16Array, i2: Int16Array, u1: Uint8Array, i1: Int8Array, c1: Uint8ClampedArray };
const codeOf = (a) => { for (const [k, T] of Object.entries(TYPES)) if (a instanceof T) return k; return null; };

/** entries: Map key -> value (plain JSON and typed arrays) -> the pack */
export function packBake(entries) {
  const chunks = []; let off = 0;
  const enc = (v) => {
    if (ArrayBuffer.isView(v) && !(v instanceof DataView)) { const t = codeOf(v); if (!t) throw new Error('scene bake: a typed array of no known type'); const o = off; chunks.push(v); off += Math.ceil(v.byteLength / 8) * 8; return { $t: t, o, n: v.length }; }
    if (Array.isArray(v)) return v.map(enc);
    if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v)) { const x = v[k]; if (x !== undefined && typeof x !== 'function') o[k] = enc(x); } return o; }
    return typeof v === 'number' && !Number.isFinite(v) ? { $n: String(v) } : v;
  };
  /*
 * PACK v2, each entry's JSON its own run of bytes beside its typed arrays, with its typed-array bytes
 * counted, so a reader parses only the small index and each entry the first time it is asked for (LazyEntry). v1 packs still read (every entry at once, as before); the writer makes v2 only.
 */
  const head = { v: 2, code: SCENE_BAKE_CODE, entries: [] };
  for (const [key, val0] of entries) { const val = val0 instanceof LazyEntry ? val0.value() : val0; head.entries.push([key, enc(TEXT_ENC.encode(JSON.stringify(enc(val)))), bakeBytes(val)]); }
  const hj = new TextEncoder().encode(JSON.stringify(head)), hl = Math.ceil((8 + hj.length) / 8) * 8 - 8, out = new Uint8Array(8 + hl + off);
  out.set([0x53, 0x42, 0x30, 0x31], 0); new DataView(out.buffer).setUint32(4, hl, true); out.fill(0x20, 8, 8 + hl); out.set(hj, 8);
  let at = 8 + hl; for (const a of chunks) { out.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), at); at += Math.ceil(a.byteLength / 8) * 8; }
  return out;
}
/** an entry of a v2 pack not parsed yet: value() parses its JSON and makes its typed arrays (views on the pack's bytes) once */
const TEXT_ENC = new TextEncoder();
export class LazyEntry {
  constructor(json, nb, dec) { this.json = json; this.nb = nb; this.dec = dec; this.v = undefined; }
  value() { if (this.v === undefined && this.dec) { const j = this.json; try { this.v = this.dec(JSON.parse(typeof j === 'string' ? j : new TextDecoder().decode(this.dec(j)))); } catch (e) { this.bad = String(e?.message ?? e); } this.json = null; this.dec = null; } return this.v; }   /* an entry that cannot be read is a miss (its producer builds from the recipe) */
}
/*
 * A HEAVY ENTRY IS HELD ONCE.
 * A heavy entry (never in the scene's pack) lives in this browser's store; once it is stored there (keepLocal done, or read from there) the page keeps it only WEAKLY: each typed array by a WeakRef, the
 * small rest as it is. While the producer's geometry, texture or bundle holds the arrays, a second get returns the same arrays (variants stay shared); once nothing else holds them they go, and the next
 * get is a miss that fetchLocal fills again. ?bakeweak=0 keeps every entry strong (the old way)
 */
const WEAK_ON = !/[?&]bakeweak=0(&|$)/.test(globalThis.location?.search ?? '');
class WeakSlot { constructor(i) { this.i = i; } }
export class WeakEntry {
  constructor(v) { const refs = []; const walk = (x) => { if (ArrayBuffer.isView(x)) { refs.push([new WeakRef(x), x.byteLength]); return new WeakSlot(refs.length - 1); } if (Array.isArray(x)) return x.map(walk); if (x && typeof x === 'object') { const o = {}; for (const k of Object.keys(x)) o[k] = walk(x[k]); return o; } return x; }; this.head = walk(v); this.refs = refs; }
  /** the value again (its arrays the same objects), or undefined once any array is gone (collected or detached) */
  value() { const got = []; for (const [r, n] of this.refs) { const a = r.deref(); if (!a || a.byteLength !== n) return undefined; got.push(a); } const dec = (x) => { if (x instanceof WeakSlot) return got[x.i]; if (Array.isArray(x)) return x.map(dec); if (x && typeof x === 'object') { const o = {}; for (const k of Object.keys(x)) o[k] = dec(x[k]); return o; } return x; }; return dec(this.head); }
}
/* the decoder of one entry's own bytes, made OUT of unpackBake (the S13 review of 63b33fa89, HIGH): a closure made inside unpackBake shares its context, which holds the whole pack, so any unread
 * entry kept the file and every copy (about 2x). This one captures only its entry's bytes and where they began */
function ownDec(own, from) {
  const decE = (v) => { if (Array.isArray(v)) return v.map(decE); if (v && typeof v === 'object') { if (v.$t) { const T = TYPES[v.$t], a = v.o - from; if (!T || a < 0 || a + v.n * T.BYTES_PER_ELEMENT > own.length) throw new Error('past the entry'); return new T(own.buffer, a, v.n); } if (v.$n) return Number(v.$n); const o = {}; for (const kk of Object.keys(v)) o[kk] = decE(v[kk]); return o; } return v; };
  return decE;
}
/** -> Map key -> value, or null for anything that is not a pack we wrote (another code version, truncated, wrong magic). lazy: a v2 pack's entries come as LazyEntry */
export function unpackBake(bytes, lazy = false) {
  try {
    if (!bytes || bytes.length < 16 || bytes[0] !== 0x53 || bytes[1] !== 0x42 || bytes[2] !== 0x30 || bytes[3] !== 0x31) return null;
    if (bytes.byteOffset % 8) bytes = bytes.slice();
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), hl = dv.getUint32(4, true); if (8 + hl > bytes.length) return null;
    const head = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + hl))); if ((head.v !== 1 && head.v !== 2) || head.code !== SCENE_BAKE_CODE) return null;
    const base = bytes.byteOffset + 8 + hl, end = bytes.byteOffset + bytes.length;
    const dec = (v) => {
      if (Array.isArray(v)) return v.map(dec);
      if (v && typeof v === 'object') {
        if (v.$t) { const T = TYPES[v.$t], a = base + v.o; if (!T || v.o < 0 || a + v.n * T.BYTES_PER_ELEMENT > end) throw new Error('past the end'); return new T(bytes.buffer, a, v.n); }
        if (v.$n) return Number(v.$n);
        const o = {}; for (const k of Object.keys(v)) o[k] = dec(v[k]); return o;
      }
      return v;
    };
    /*
 * EVERY ARRAY OF A PACK WAS A VIEW ON THE ONE UNPACKED
 * BUFFER, so any one live view (a plan, a density volume a tree still draws from) kept the whole file in the page for good. A lazy read now gives each entry its OWN copy of its bytes (the writer lays
 * an entry's arrays and then its JSON in one run: from the end of the entry before to the end of its JSON), so the file goes once it is read; a pack not laid that way keeps the shared views.
 */
    if (head.v === 2 && lazy) {
      const E = head.entries, data = bytes.length - 8 - hl, al = (n) => Math.ceil(n / 8) * 8; let at = 0, laid = true;
      for (const [, j] of E) { if (!j || typeof j !== 'object' || !(j.o >= at) || !(j.o + j.n <= data)) { laid = false; break; } at = j.o + al(j.n); }
      if (laid && !/[?&]bakeown=0(&|$)/.test(globalThis.location?.search ?? '')) { let s0 = 0; return new Map(E.map(([k, j, nb]) => { const e0 = Math.min(data, j.o + al(j.n)), own = bytes.slice(8 + hl + s0, 8 + hl + e0), from = s0; s0 = e0;
        return [k, new LazyEntry(j, nb, ownDec(own, from))]; })); }
    }
    if (head.v === 2) return new Map(head.entries.map(([k, j, nb]) => { const L = new LazyEntry(j, nb, dec); if (lazy) return [k, L]; const v = L.value(); if (L.bad) throw new Error(L.bad); return [k, v]; }));
    return new Map(head.entries.map(([k, v]) => [k, dec(v)]));
  } catch (e) { return null; }
}
/** a deep copy (typed arrays copied): for a producer whose consumer may change or hand off what it gets */
export function bakeClone(v) { if (ArrayBuffer.isView(v)) return v.slice(); if (Array.isArray(v)) return v.map(bakeClone); if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v)) if (typeof v[k] !== 'function') o[k] = bakeClone(v[k]); return o; } return v; }
/** the bytes a value holds (typed arrays), for the size cap */
export function bakeBytes(v) { if (ArrayBuffer.isView(v)) return v.byteLength; if (Array.isArray(v)) return v.reduce((a, x) => a + bakeBytes(x), 0); if (v && typeof v === 'object') { let n = 0; for (const k in v) n += bakeBytes(v[k]); return n; } return 0; }

const gz = async (u8, how) => { const S = how === 'z' ? CompressionStream : DecompressionStream; const s = new Blob([u8]).stream().pipeThrough(new S('gzip')); return new Uint8Array(await new Response(s).arrayBuffer()); };
const MAX_BYTES = 360 * 1048576, QUIET_MS = 15000;
/*
 * them from before the woods were planned once): THE FLUSH KEPT EVERY KEY EVER PUT, newest first up to 360 MB. A kind whose value stands for the scene's current state (one forest plan a
 * build, the clearings relaxed on it) is REPLACED: once this page used or made an entry of that kind, the other entries of that kind are not written again. A kind this page never touched
 * keeps its entries (a reload of the same state still finds them). Kinds with many live entries (coral bundles, one a kind) keep every entry as before. ?bakeprune=0 the old way
 */
export const BAKE_REPLACE = new Set(['forest', 'relax']);
/* pure: the keys a flush writes, in order (used first, then the rest newest first), the replaced kinds' stale entries left out */
export function bakeKeepOrder(keys, used, replace = BAKE_REPLACE) {
  const touched = new Set([...used].map((k) => k.split(':')[0])), out = [], seen = new Set();
  for (const k of used) if (keys.includes(k) && !seen.has(k)) { seen.add(k); out.push(k); }
  for (let i = keys.length - 1; i >= 0; i--) { const k = keys[i]; if (seen.has(k)) continue; const kind = k.split(':')[0]; if (replace.has(kind) && touched.has(kind)) continue; seen.add(k); out.push(k); }
  return out;
}
export { rowsToCols, colsToRows } from './bake-cols.js';   /* the plans' columns (also read in the carpet-layers worker, so a module of its own) */
/** pure: what a pack holds, per kind: { kind: [entries, MB] } (the save guard's line) */
export function bakeKinds(m) { const o = {}; for (const [k, v] of m) { const kind = k.split(':')[0], r = (o[kind] ??= [0, 0]); r[0]++; r[1] += (v instanceof LazyEntry ? v.nb : bakeBytes(v)) / 1048576; } for (const r of Object.values(o)) r[1] = +r[1].toFixed(2); return o; }
const PRUNE = !/[?&]bakeprune=0(&|$)/.test(globalThis.location?.search ?? '');
export const HEAVY_MIN = 1048576, LOCAL_PREFIX = 'sb/';
/*
 * A KIND THAT IS ALWAYS HEAVY. A coral bundle's meshes are the bundle worker's
 * output from its knobs, so they are never written to a scene's pack at any size (the 1 MB cap passed the many just under it); the browser's own store keeps them (keepLocal), a fresh device builds them from the recipe.
 * A pack with coral inline is read once and rewritten without it (the migrate path). ?bakecoral=1 keeps them in the pack as before
 */
export const BAKE_LOCAL_KINDS = new Set(/[?&]bakecoral=1(&|$)/.test(globalThis.location?.search ?? '') ? [] : ['coral']);
/** pure: whether an entry of this key and size is kept out of the scene's pack (HEAVY_MIN or more, or a kind that is always local), never a replaced kind (plans in columns stay in the file) */
export const isHeavyKey = (key, bytes) => { const kind = key.split(':')[0]; return !BAKE_REPLACE.has(kind) && (bytes >= HEAVY_MIN || BAKE_LOCAL_KINDS.has(kind)); };
const tick = () => new Promise((r) => setTimeout(r, 0)), RELEASE_MS = 30000;
const gzBlob = async (blob, how) => new Response(blob.stream().pipeThrough(how === 'z' ? new CompressionStream('gzip') : new DecompressionStream('gzip'))).blob();
const Q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;

/** the store: what the file held and what this build made (used: the keys this page asked for or made) */
const NEW_STORE = {
  entries: new Map(), used: new Set(), fresh: new Set(), on: true, scene: null, write: false, save: null, timer: null, ready: Promise.resolve(false),
  stats: { heavyKept: 0, heavyDropped: 0, localHits: 0, localMisses: 0, localKB: 0, localMs: 0, hits: 0, misses: 0, puts: 0, loadKB: 0, loadMs: 0, savedKB: 0, saved: null, entries: 0, from: 'none', byKind: {} },
  /** the value for a key, or undefined */
  /** the stored value, a lazy entry parsed on first use */
  val(key) { this.touch(); let v = this.entries.get(key); if (v instanceof LazyEntry) { v = v.value(); this.entries.set(key, v); } if (v instanceof WeakEntry) { v = v.value(); if (v === undefined) { this.entries.delete(key); this.stats.weakGone = (this.stats.weakGone ?? 0) + 1; } } return v; },
  /* a heavy entry this browser has stored is held weakly from now on (WeakEntry) */
  weaken(key, v) { if (!WEAK_ON || v === undefined || !this.heavy.has(key) || !this.stored?.has(key)) return; const e = this.entries.get(key); if (e === undefined || e instanceof WeakEntry || e instanceof LazyEntry) return; this.entries.set(key, new WeakEntry(v)); this.stats.weakened = (this.stats.weakened ?? 0) + 1; },
  /** whether the key holds a usable value (a weak entry whose arrays are gone does not) */
  live(key) { const e = this.entries.get(key); if (e === undefined) return false; if (e instanceof WeakEntry && e.value() === undefined) { this.entries.delete(key); this.stats.weakGone = (this.stats.weakGone ?? 0) + 1; return false; } return true; },
  get(key) { if (!this.on) return undefined; const v = this.val(key), k = key.split(':')[0], b = (this.stats.byKind[k] ??= { hits: 0, misses: 0, puts: 0 }); if (v !== undefined) { this.used.add(key); this.stats.hits++; b.hits++; this.weaken(key, v); } else { this.stats.misses++; b.misses++; } return v; },
  has(key) { return this.on && this.live(key); },
  heavy: new Set(), kept: new Set(), stored: new Set(),
  /** this browser's own copy of a heavy entry, if it has one: true when the entry is now in memory. A miss or an unreadable record is false (the producer builds from the recipe) */
  async fetchLocal(key) {
    if (this.released) await this.reload(); this.touch();
    if (!this.on) return false; if (this.live(key)) return true; this.lp ??= new Map();
    if (!this.lp.has(key)) this.lp.set(key, (async () => {
      const t0 = performance.now(); let ok = false;
      try {
        const R = await localGetRaw(LOCAL_PREFIX + key);
        if (R && R.code === SCENE_BAKE_CODE && Array.isArray(R.blobs)) {
          const arrays = []; for (const b of R.blobs) { const u = new Uint8Array(await (await gzBlob(b.blob, 'u')).arrayBuffer()), T = TYPES[b.t]; arrays.push(new T(u.buffer, 0, u.length / T.BYTES_PER_ELEMENT)); }
          const dec = (v) => { if (Array.isArray(v)) return v.map(dec); if (v && typeof v === 'object') { if (typeof v.$a === 'number') return arrays[v.$a]; const o = {}; for (const k of Object.keys(v)) o[k] = dec(v[k]); return o; } return v; };
          this.entries.set(key, dec(R.head)); this.kept.add(key); this.stored.add(key); this.heavy.add(key); this.stats.localHits++; this.stats.localKB += Math.round(R.bytes / 1024); ok = true;
        }
      } catch (e) { /* a miss */ }
      if (!ok) this.stats.localMisses++; this.stats.localMs += Math.round(performance.now() - t0); this.lp.delete(key); return ok;
    })());
    return this.lp.get(key);
  },
  /** get, asking this browser's store first when the entry is not in memory */
  async getAsync(key) { if (this.released) await this.reload(); if (this.on && !this.live(key)) await this.fetchLocal(key); return this.get(key); },   /* a weak entry whose arrays went is fetched again, never a miss */
  /** keep a heavy entry in this browser (each typed array compressed off the thread, the page copies one array at a time between tasks); never throws */
  async keepLocal(key, value) {
    if (this.kept.has(key) || !this.on) return false; this.kept.add(key);
    try {
      const arrays = [], seen = new Map(), walk = (x) => { if (ArrayBuffer.isView(x) && !(x instanceof DataView)) { const t = codeOf(x); if (!t) throw new Error('type'); if (!seen.has(x)) { seen.set(x, arrays.length); arrays.push({ t, a: x }); } return { $a: seen.get(x) }; } if (Array.isArray(x)) return x.map(walk); if (x && typeof x === 'object') { const o = {}; for (const k of Object.keys(x)) if (x[k] !== undefined && typeof x[k] !== 'function') o[k] = walk(x[k]); return o; } return x; };
      const head = walk(value), blobs = []; let bytes = 0;
      for (const { t, a } of arrays) { await tick(); const blob = await gzBlob(new Blob([a]), 'z'); bytes += blob.size; blobs.push({ t, blob }); }
      const ok = await localPutRaw(LOCAL_PREFIX + key, { code: SCENE_BAKE_CODE, head, blobs, bytes });
      if (ok) { this.stats.heavyKept++; this.stored.add(key); if (this.entries.get(key) === value) this.weaken(key, value); } else this.kept.delete(key); return ok;
    } catch (e) { this.kept.delete(key); return false; }
  },
  /** keep a value for a key (its typed arrays are kept as they are: never change them after) */
  put(key, value) { if (!this.on) return; if (this.released) { this.reload(); } this.touch(); this.entries.set(key, value); if (isHeavyKey(key, bakeBytes(value))) {   /* a plan in columns stays in the scene's file at any size (every device reads it), never browser-only */ this.heavy.add(key); this.keepLocal(key, value); } this.used.add(key); this.fresh.add(key); this.stats.puts++; const k = key.split(':')[0]; (this.stats.byKind[k] ??= { hits: 0, misses: 0, puts: 0 }).puts++; this.schedule(); },
  /** read a pack (gzip or plain); false when there is nothing usable */
  async load(bytes) {
    const t0 = performance.now(); let u = bytes; if (u && u[0] === 0x1f && u[1] === 0x8b) u = await gz(u, 'u').catch(() => null);
    const m = u ? unpackBake(u, true) : null; this.stats.loadMs += Math.round(performance.now() - t0); if (!m) return false;
    for (const [k, v0] of m) { if (this.entries.has(k)) continue; this.entries.set(k, v0); if (isHeavyKey(k, v0 instanceof LazyEntry ? v0.nb : bakeBytes(v0))) { const v = v0 instanceof LazyEntry ? this.val(k) : v0; this.heavy.add(k); this.fresh.add(k); this.stats.migrate = (this.stats.migrate ?? 0) + 1; this.keepLocal(k, v); } }
    if (this.stats.migrate) this.schedule();
    this.stats.loadKB += Math.round(bytes.length / 1024); this.stats.entries = this.entries.size; this.stats.from = this.stats.from === 'none' ? 'file' : this.stats.from + '+file'; return true;
  },
  /*
 * THE BAKE LETS GO WHEN THE BUILD IS QUIET: once the file is read and
 * nothing has asked or put for RELEASE_MS (no local read in flight, nothing waiting to be saved), every entry goes; the next ask (getAsync, fetchLocal, awaiting ready, a save) reads items.bin again (a 304
 * through the browser's cache, land-cache.js fetchBin) and the browser's own store as before. A plain get() in that moment is a miss (the producer builds from its recipe). ?bakerelease=0 keeps them
 */
  touch() { this.lastUse = performance.now(); if (this.released || this.relT || !this.readFiles || /[?&]bakerelease=0(&|$)/.test(globalThis.location?.search ?? '')) return; this.relT = setInterval(() => this.maybeRelease(), 5000); },
  maybeRelease() {
    if (this.released || !this.loaded || this.flushing || this.fresh.size || this.lp?.size || this.reloading || performance.now() - (this.lastUse ?? 0) < RELEASE_MS) return;
    clearInterval(this.relT); this.relT = null; let mb = 0; for (const v of this.entries.values()) mb += (v instanceof LazyEntry ? v.nb : bakeBytes(v)) / 1048576;
    this.entries.clear(); this.released = true; const st = this; this.ready = { then(a, b) { return st.reload().then(a, b); }, catch(b) { return st.reload().catch(b); }, finally(c) { return st.reload().finally(c); } };
    this.stats.released = (this.stats.released ?? 0) + 1; this.stats.releasedMB = Math.round(mb);
  },
  /** read the scene's bake again after a release; -> true when entries came back */
  reload() {
    if (!this.released) return Promise.resolve(this.entries.size > 0); if (this.reloading) return this.reloading;
    this.reloading = (async () => { let ok = false; try { ok = await this.readFiles(); } catch (e) { ok = false; } this.released = false; this.reloading = null; this.ready = Promise.resolve(ok); this.stats.reloads = (this.stats.reloads ?? 0) + 1; this.touch(); return ok; })();
    return this.reloading;
  },
  schedule() { if (!this.write || typeof setTimeout === 'undefined') return; clearTimeout(this.timer); this.timer = setTimeout(() => { this.flush(); }, QUIET_MS); },
  /** pack what this build used (then what the file held, newest first, to the cap) and send it to the scene server; only when something new was made */
  async flush(force = false) {
    if (!this.write || !this.scene || !this.on || (!this.fresh.size && !force)) return false;
    if (this.released) await this.reload();   /* the pack is made from everything the file held: read it again first */
    this.flushing = true; try { return await this.flushNow(); } finally { this.flushing = false; this.touch(); }
  },
  async flushNow() {
    const keep = new Map(), dropped = new Set(); let bytes = 0; this.fresh.clear();
    const order = PRUNE ? bakeKeepOrder([...this.entries.keys()], this.used) : [...this.used, ...[...this.entries.keys()].reverse()];
    for (const k of order) { if (keep.has(k)) continue; let v = this.entries.get(k); if (v === undefined) continue; if (v instanceof LazyEntry) { await tick(); v = this.val(k); } if (this.heavy.has(k)) { if (!dropped.has(k)) { dropped.add(k); this.stats.heavyDropped++; } continue; } const n = bakeBytes(v); if (bytes + n > MAX_BYTES) continue; keep.set(k, v); bytes += n; }
    try {
      const z = await gz(packBake(keep), 'z'), r = await fetch(`${this.save}/put?path=${encodeURIComponent(this.scene + '/bake/items.bin')}`, { method: 'POST', body: z });
      this.stats.savedKB = Math.round(z.length / 1024); this.stats.saved = r.ok; this.stats.savedEntries = keep.size;
      /*
 * the save guard: every save says what it wrote per kind, and warns when a replaced kind still holds more than a few
 * entries or the file grew past twice what this page read
 */
      const kinds = bakeKinds(keep), grew = this.stats.loadKB > 0 && this.stats.savedKB > this.stats.loadKB * 2, many = Object.entries(kinds).filter(([k, r]) => BAKE_REPLACE.has(k) && r[0] > 3).map(([k]) => k);
      this.stats.lastSave = { kb: this.stats.savedKB, entries: keep.size, kinds, grew, many };
      (grew || many.length ? console.warn : console.info)('[scene bake] saved ' + this.stats.savedKB + ' KB, ' + keep.size + ' entries ' + JSON.stringify(kinds) + (grew ? ' (grew past twice the file read: ' + this.stats.loadKB + ' KB)' : '') + (many.length ? ' (repeats in ' + many.join(', ') + ')' : ''));
      return r.ok;
    } catch (e) { this.stats.saved = false; return false; }
  },
};
/* an older module instance (a ?v= still cached) made the global store: it takes the methods and counters of this one */
export const sceneBake = globalThis.__sceneBake ??= NEW_STORE;
if (sceneBake !== NEW_STORE && !sceneBake.getAsync) { for (const k of ['val', 'get', 'put', 'has', 'fetchLocal', 'getAsync', 'keepLocal', 'load', 'flush', 'flushNow', 'touch', 'maybeRelease', 'reload', 'weaken', 'live']) sceneBake[k] = NEW_STORE[k]; sceneBake.heavy = NEW_STORE.heavy; sceneBake.kept = NEW_STORE.kept; sceneBake.stored = NEW_STORE.stored; sceneBake.stats = { ...NEW_STORE.stats, ...sceneBake.stats }; }

/* the page's scene: its bake read before anything builds (a page without ?scene= keeps entries in memory only); consumers wait for sceneBake.ready */
if (Q && !sceneBake.init) {
  sceneBake.init = true;
  const scene = Q.get('scene'), sb = Q.get('scenebake'); sceneBake.on = sb !== '0';
  if (scene && /^[\w.-]+$/.test(scene) && sceneBake.on) {
    sceneBake.scene = scene; sceneBake.save = (Q.get('save') || '/_saves').replace(/\/$/, '');
    sceneBake.write = sb === '1' || !(Q.get('autosave') === '0' || Q.get('dry') === '1');
    /*
 * THE BAKE'S VERSION GUARD. A page opened on an older version (?v=N) writes nothing to the scene's live bake until the page saves the scene itself
 * : a quiet look at v12 no longer puts v12's forest plan over the live scene's bake/items.bin
 */
    if (sceneBake.write && sb !== '1' && /^\d+$/.test(Q.get('v') ?? '')) { sceneBake.write = false; sceneBake.held = 'version ' + Q.get('v'); }
    sceneBake.armWrite = () => { try { globalThis.__landCache?.armWrite?.(); } catch (e) { /* no land cache */ } if (sceneBake.held) { sceneBake.held = null; sceneBake.write = true; sceneBake.schedule(); } };   /* the land cache's file is held the same way (land-cache.js) */
    /*
 * (1) cache 'no-cache' through the land file's reader (land-cache.js fetchBin): the browser keeps the file and asks again, an unchanged one is a 304 (the gateway sends it no-cache; the app on the PC still
 * sends no-store, so nothing changes there); its bytes are counted in sceneBake.progress, and a read with no byte for 15 s ends (asked once more, then a miss).
 * the land is what the first frame needs, the items come after it.
 */
    sceneBake.progress = { got: 0, total: 0, active: 0, done: false };
    const getBin = (u) => fetchBin(u, sceneBake.progress);
    let first = true; sceneBake.readFiles = async () => {
      if (first && /\/build\.html$/.test(globalThis.location?.pathname ?? '')) { try { await globalThis.__landCache?.ready; } catch (e) { /* no land file */ } } first = false;
      const t0 = performance.now(), vq = Q.get('v'); let vs = /^\d+$/.test(vq ?? '') ? +vq : null;
      if (vs === null) { try { const r = await fetch(`build/scenes/${scene}/index.json`, { cache: 'no-store', signal: AbortSignal.timeout(15000) }); const ix = r.ok ? await r.json() : null; if (ix?.versions?.length) vs = Math.max(...ix.versions.map((x) => x.v)); } catch (e) { /* no index */ } }
      /*
 * ONE BAKE A LOAD. The newest open
 * (no ?v=) reads the scene's file, the newest state; an open of an older version (?v=N) reads that version's. The other only when the first is missing or unreadable. ?bakeboth=1 the old way
 */
      const vFile = vs !== null ? `build/scenes/${scene}/v${vs}/bake/items.bin` : null, sFile = `build/scenes/${scene}/bake/items.bin`, both = Q.get('bakeboth') === '1';
      const order = /^\d+$/.test(vq ?? '') ? [vFile, sFile] : [sFile, vFile];   /* the backslash was lost (a d+ pattern), so a ?v=N open never read its version's bake */
      if (both) { const [bv, bs] = await Promise.all([vFile ? getBin(vFile) : null, getBin(sFile)]); if (bv && await sceneBake.load(bv)) sceneBake.stats.fromVersion = vs; if (bs) await sceneBake.load(bs); }
      else for (const f of order) { if (!f) continue; const b = await getBin(f); if (b && await sceneBake.load(b)) { if (f === vFile) sceneBake.stats.fromVersion = vs; sceneBake.stats.files = 1; break; } }
      sceneBake.stats.readyMs = Math.round(performance.now() - t0); sceneBake.loaded = true; return sceneBake.entries.size > 0;
    };
    sceneBake.ready = sceneBake.readFiles().catch(() => false); sceneBake.ready.then(() => sceneBake.touch());
    sceneBake.ready.finally(() => { sceneBake.progress.done = true; });
  }
}
