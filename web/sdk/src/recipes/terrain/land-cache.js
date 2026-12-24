// land-cache.js: THE LAND CACHE. A remembered result, never the source: the land stays procedural (recipes.landscape.landforms, the erode settings, the base land's seed and knobs are the truth). What is saved is the colourless shape data a landform entry (terrain/land-brush.js makeEntry) works out from them: the stroke raster grids (falloff, height, half-width, fine relief, range height), the Erode / max-slope grids, the valley floors and flatten levels. Heights only: no colour, palette or opacity. Float32 and Float64 as they were worked out, so a hit gives bit-identical land. A hit needs the same FINGERPRINT: a stable hash of LAND_CACHE_CODE (the code's version), the base land (baseKey, from scene-fill.js), the landforms before it in the list and this landform's own record (id, style, knobs, strokes). Any change to any of them is a different key, so a stroke, an erode setting, Undo, a version or a base-land knob rebuilds just that entry and writes it again. A missing, corrupt or old file is a miss: the entry is built as before. Never an error. WHERE: next to the scene, build/scenes/<scene>/land-cache/land.bin (gzip of the pack below), written through the scene server's /put (as the brush bakes are), read by a plain fetch before the land is built (this module waits for it at load: top-level await, browser pages with ?scene= only). A derived file: ignored in git. Several entries per file (the last 16, 24 MB at most), so two versions of a scene do not push each other out. Pages with autosave=0 or dry=1 read it and do not write it, unless ?landcache=1; ?landcache=0 turns the cache off both ways. FORMAT: 'LC01' | u32 header length | JSON header (padded with spaces so the data starts on 4 bytes) | data. The header lists entries { key, G, worn: [{ i,...}], floors, levels }; each grid names its byte offset in the data. Packs are read with typed-array views, no copy. A FILE HOLDS WHAT ITS BUILD USED, KEYED BY VERSION. a version's file is a copy of the scene's at the save, so ?v=N reads v<N>/land-cache/land.bin and nothing else (no lookback, no top-up, no second file: one fetch). Files written before this carry no `exact` mark and are read the old way (the scene's file, the version's, a top-up from earlier versions). BOUNDS: a file at most 96 entries and 128 MB; in the page 40 prefix entries (not persisted) and 120 persisted. EVICTION ORDER (landEvictKey): a prefix entry (oldest first), then a persisted entry this page never used (oldest first), then the oldest used one; a file is written rank first (a whole-land erode, then landforms, then shore tiles), the newest first within a rank. ?landkeep=all keeps the old unused entries too. API stableHash(str), canon(value), hashFloats(f32), packLand(entries) -> Uint8Array, unpackLand(bytes) -> Map | null, landCache (the store: get, put, load, flush, stats), LAND_CACHE_CODE, LAND_BOUNDS, landKeepOrder, landEvictKey, landBytes
export const LAND_CACHE_CODE = 'lc1';   /* bump when land-brush.js, brush-erode.js, erosion.js, land-tips.js, landform-knobs.js or obsidian-shape.js change what a landform computes */

/** 53 bits of FNV-1a (two lanes), as base 36: enough for a few thousand keys without a clash */
export function stableHash(str) {
  let a = 0x811c9dc5, b = 0x01000193 ^ 0x9e3779b9;
  for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b ^ c, 0x85ebca6b) ^ (b >>> 15); }
  return ((a >>> 0) + (b >>> 0 & 0x1fffff) * 4294967296).toString(36);
}
/* doubles kept in a Float32 pack: a hi part and the remainder (a + b is the double to about 1e-14 of its size; the pack carries Float32 only). f64Split(d) -> [hi x n, lo x n]; f64Join(f, n, i) */
export const f64Split = (d) => { const n = d.length, o = new Float32Array(2 * n); for (let i = 0; i < n; i++) { const hi = Math.fround(d[i]); o[i] = hi; o[n + i] = Math.fround(d[i] - hi); } return o; };
export const f64Join = (f, n, i) => f[i] + f[n + i];

/** JSON with sorted keys, so the same record in another key order is the same key */
export function canon(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  return '{' + Object.keys(v).sort().filter((k) => v[k] !== undefined && typeof v[k] !== 'function').map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
}
/** the bits of a Float32Array, as a short hash (the photo land's heightfield joins the base land's key) */
export function hashFloats(f) {
  const u = new Uint32Array(f.buffer, f.byteOffset, f.length); let a = 0x811c9dc5, b = 0x2545f491;
  for (let i = 0; i < u.length; i++) { a = Math.imul(a ^ u[i], 16777619); b = Math.imul(b + u[i], 0x85ebca6b) ^ (b >>> 13); }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36) + '.' + u.length;
}

const F32 = (x) => x instanceof Float32Array;
/** entries: Map key -> { G: { x0, z0, c, nx, nz, m, hgt, r, f, hr } | null, worn: [[i, { x0, z0, c, nx, nz, d, W, stats }]], floors: [[i, floor]], levels: [[i, number]] } */
export function packLand(entries, meta = null) {
  const chunks = []; let off = 0; const put = (a) => { if (!F32(a)) throw new Error('not a Float32Array'); const o = off; chunks.push(a); off += a.byteLength; return o; };
  const head = { v: 1, code: LAND_CACHE_CODE, ...(meta?.exact ? { exact: true } : {}), entries: [] };
  for (const [key, p] of entries) {
    const e = { key, G: null, worn: [], floors: p.floors ?? [], levels: p.levels ?? [] };
    if (p.G) { const g = p.G; e.G = { x0: g.x0, z0: g.z0, c: g.c, nx: g.nx, nz: g.nz, off: put(g.m) }; put(g.hgt); put(g.r); put(g.f); put(g.hr); if (F32(g.a)) e.G.a = put(g.a); }   /* the Level brush's multiplier, only when the landform has one */
    if (p.shore) { e.shore = []; for (const [tk, T] of p.shore) e.shore.push(T.none ? [tk, -1, 0] : [tk, put(T.d), T.d.length]); }
    if (p.eall) { const g = p.eall; e.eall = { x0: g.x0, z0: g.z0, c: g.c, nx: g.nx, nz: g.nz, off: put(g.d) }; }
    if (p.hg) { const g = p.hg; e.hg = { x0: g.x0, z0: g.z0, c: g.c, nx: g.nx, nz: g.nz, off: put(g.d) }; }   /* a baked height grid (terrain/follow-ground.js): the land's heights on a lattice, read by lookup instead of heightAt */
    for (const [i, D] of p.worn ?? []) { const w = { i, x0: D.x0, z0: D.z0, c: D.c, nx: D.nx, nz: D.nz, stats: D.stats ?? null, wk: D.wkey ?? null, off: put(D.d) }; put(D.W); e.worn.push(w); }
    head.entries.push(e);
  }
  const hj = new TextEncoder().encode(JSON.stringify(head)), hl = Math.ceil((8 + hj.length) / 4) * 4 - 8, out = new Uint8Array(8 + hl + off);
  out.set([0x4c, 0x43, 0x30, 0x31], 0); new DataView(out.buffer).setUint32(4, hl, true); out.fill(0x20, 8, 8 + hl); out.set(hj, 8);
  let at = 8 + hl; for (const a of chunks) { out.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), at); at += a.byteLength; }
  return out;
}
/** -> Map key -> parts, or null for anything that is not a pack we wrote (old code version, truncated, wrong magic) */
export function unpackLand(bytes) {
  try {
    if (!bytes || bytes.length < 16 || bytes[0] !== 0x4c || bytes[1] !== 0x43 || bytes[2] !== 0x30 || bytes[3] !== 0x31) return null;
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), hl = dv.getUint32(4, true); if (8 + hl > bytes.length) return null;
    const head = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + hl))); if (head.v !== 1 || head.code !== LAND_CACHE_CODE) return null;
    if (bytes.byteOffset % 4) bytes = bytes.slice();
    const base = bytes.byteOffset + 8 + hl, buf = bytes.buffer, end = bytes.byteOffset + bytes.length, view = (o, n) => { const a = base + o; if (o < 0 || a + n * 4 > end) throw new Error('past the end'); return new Float32Array(buf, a, n); };
    const out = new Map();
    for (const e of head.entries) {
      const p = { G: null, worn: [], floors: e.floors, levels: e.levels };
      if (e.G) { const N = e.G.nx * e.G.nz, b = N * 4; p.G = { x0: e.G.x0, z0: e.G.z0, c: e.G.c, nx: e.G.nx, nz: e.G.nz, m: view(e.G.off, N), hgt: view(e.G.off + b, N), r: view(e.G.off + 2 * b, N), f: view(e.G.off + 3 * b, N), hr: view(e.G.off + 4 * b, N) }; if (Number.isFinite(e.G.a)) p.G.a = view(e.G.a, N); }
      for (const w of e.worn) { const N = w.nx * w.nz; p.worn.push([w.i, { x0: w.x0, z0: w.z0, c: w.c, nx: w.nx, nz: w.nz, stats: w.stats, wkey: w.wk, d: view(w.off, N), W: view(w.off + N * 4, N) }]); }
      if (e.hg) p.hg = { x0: e.hg.x0, z0: e.hg.z0, c: e.hg.c, nx: e.hg.nx, nz: e.hg.nz, d: view(e.hg.off, e.hg.nx * e.hg.nz) };
      if (e.eall) p.eall = { x0: e.eall.x0, z0: e.eall.z0, c: e.eall.c, nx: e.eall.nx, nz: e.eall.nz, d: view(e.eall.off, e.eall.nx * e.eall.nz) };
      if (e.shore) { p.shore = new Map(); for (const [tk, o, n] of e.shore) p.shore.set(tk, o < 0 ? { none: true } : { d: view(o, n) }); }
      out.set(e.key, p);
    }
    out.meta = { exact: head.exact === true };
    return out;
  } catch (e) { return null; }
}

/*
 * the bounds, stated once. A file holds at most fileEntries entries and fileBytes unpacked (Sea 1 needs about 48 entries and 55 to 62 MB); a page keeps memPrefix entries that are not persisted
 * (the prefix landforms a valley or an erode stroke works from) and memPersisted persisted ones (views into the one buffer read)
 */
export const LAND_BOUNDS = { fileEntries: 96, fileBytes: 128 * 1048576, memPrefix: 40, memPersisted: 120 };
/** the unpacked bytes an entry's grids take in a file (G five grids, hg, eall, worn d and W, shore tiles) */
export const landBytes = (p) => (p.G ? p.G.nx * p.G.nz * 20 : 0) + (p.hg ? p.hg.nx * p.hg.nz * 4 : 0) + (p.eall ? p.eall.nx * p.eall.nz * 4 : 0) + (p.worn ?? []).reduce((a, [, D]) => a + D.nx * D.nz * 8, 0) + (p.shore ? [...p.shore.values()].reduce((a, T) => a + (T.d ? T.d.length * 4 : 4), 0) : 0);
const landRank = (p) => (p?.eall ? 3 : p?.G || p?.worn?.length ? 2 : p?.hg ? 1 : 0);   /* a whole-land erode's grid is the one thing the scene cannot rebuild by itself: kept first, then the landforms, then the shore tiles */
/** pure: the keys a file is written with, in order. entries: Map key -> parts (most recently used last), persist: Set of keys that go to the file, used: Set of keys this page asked for or made.
 *  usedOnly (default): only used keys; otherwise used and unused (the old way). Rank first, newest first within a rank, until fileEntries or fileBytes would be passed. */
export function landKeepOrder(entries, persist, used, { usedOnly = true, bounds = LAND_BOUNDS } = {}) {
  let order = [...entries.keys()].filter((k) => persist.has(k)).reverse(); if (usedOnly) order = order.filter((k) => used.has(k));
  order.sort((a, b) => landRank(entries.get(b)) - landRank(entries.get(a)));   /* Array sort is stable: the newest stay first within a rank */
  const keep = []; let bytes = 0;
  for (const k of order) { const p = entries.get(k); if (!p) continue; const n = landBytes(p); if (keep.length >= bounds.fileEntries || bytes + n > bounds.fileBytes) break; keep.push(k); bytes += n; }
  return keep;
}
/** pure: the key a page drops next when it holds more than memPrefix entries. Prefix (not persisted) entries first, oldest first; with none, only past memPersisted, a persisted entry this page never used, then the oldest. null: nothing to drop */
export function landEvictKey(entries, persist, used, bounds = LAND_BOUNDS) {
  if (entries.size <= bounds.memPrefix) return null;
  for (const q of entries.keys()) if (!persist.has(q)) return q;
  if (entries.size <= bounds.memPersisted) return null;
  for (const q of entries.keys()) if (!used.has(q)) return q;
  return entries.keys().next().value;
}

const gz = async (u8, how) => { const S = how === 'z' ? CompressionStream : DecompressionStream; const s = new Blob([u8]).stream().pipeThrough(new S('gzip')); return new Uint8Array(await new Response(s).arrayBuffer()); };
const MAX_ENTRIES = LAND_BOUNDS.fileEntries, MAX_BYTES = LAND_BOUNDS.fileBytes;   /* Sea 1 needs about 48 entries and 55 to 62 MB, so the scene's file sat at both caps (34 entries, 62 MB today) and dropped entries it needs on every write */
const VERSION_BACK = 6, MAX_OLD_MB = 64, MAX_OLD_N = 48;   /* versions to look back (below); */   /* 16 -> 48; a Sea 1 holds a landform per entry plus a shore tile per entry, and the tiles pushed the landforms out of the file */
const Q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;

function putEntry(key, parts, persist = true) {
  if (!this.on) return; this.entries.delete(key); this.entries.set(key, parts); this.used.add(key);
  /*
 * page-only entry left to drop, the entry just worked out counted as page-only and was dropped at once (the key stayed in persist with nothing behind it): never used again, never written, worked out
 * again at the next open. Any land with 40 entries or more met this (Sea 1 holds about 48).
 */
  if (persist) this.persist.add(key);
  /*
 * the files hold up to 48 + 48 entries (the scene's, then a version's bake) and the oldest were dropped at the first put (cap 40),
 * the entries a baked range lands on later among them; the work was done again and the file lost them. This page's own prefixes (not persisted) go first; a persisted entry only past 120 (views into the one buffer read)
 */
  for (let k = landEvictKey(this.entries, this.persist, this.used); k !== null; k = landEvictKey(this.entries, this.persist, this.used)) { this.entries.delete(k); this.persist.delete(k); }   /* the order is landEvictKey's */
  if (persist) this.schedule();
}

/** the store: entries (most recently used last), the file it came from and goes back to */
export const landCache = globalThis.__landCache ??= {
  entries: new Map(), persist: new Set(), used: new Set(), bakeV: null, on: true, scene: null, write: false, save: null, corrupt: false, timer: null, held: null, keepAll: false, inFile: new Set(),
  stats: { hits: 0, misses: 0, mem: 0, loadKB: 0, loadMs: 0, savedKB: 0, saved: null, entries: 0, from: 'none' },
  /** parts for a key, or undefined (a use moves it to the end, so the oldest entries go first) */
  get(key) { if (!this.on) return undefined; const p = this.entries.get(key); if (p) { this.entries.delete(key); this.entries.set(key, p); this.used.add(key); this.stats.hits++; if (!this.inFile.has(key) && this.persist.has(key)) this.schedule(); } else this.stats.misses++; return p; },   /* an entry used that the file does not hold (a flush before the page reached it left it out) is written by the next one */
  /** keep parts for a key; persist: false keeps it in this page only (the prefix landforms a valley or an erode stroke works from) */
  put(key, parts, persist = true) { return putEntry.call(this, key, parts, persist); },
  /** read the pack (gzip or plain) and keep its entries; false when there is nothing usable */
  async load(bytes, fromFile = false) {
    const t0 = performance.now(); let u = bytes; if (u && u[0] === 0x1f && u[1] === 0x8b) u = await gz(u, 'u').catch(() => null);
    const m = u ? unpackLand(u) : null; this.stats.loadMs = Math.round(performance.now() - t0); if (!m) { this.corrupt = !!bytes?.length; return false; } if (fromFile) for (const k of m.keys()) this.inFile.add(k);
    for (const [k, p] of m) if (!this.entries.has(k)) { this.entries.set(k, p); this.persist.add(k); }
    this.stats.loadKB = Math.round(bytes.length / 1024); this.stats.entries = m.size; this.stats.from = 'file'; this.stats.lastMB = u.length / 1048576; this.stats.lastN = m.size; this.stats.lastExact = m.meta?.exact === true; return true;
  },
  schedule() { if (!this.write || typeof setTimeout === 'undefined') return; clearTimeout(this.timer); this.timer = setTimeout(() => { this.flush(); }, 3000); },
  /** pack what the scene's lists hold (the newest MAX_ENTRIES entries, MAX_BYTES) and send it to the scene server */
  async flush() {
    if (!this.write || !this.scene || !this.on) return false;
    /* the scene's file too holds only what this page used (Sea 1: 94 entries, 23 MB gz, 33 used); ?landkeep=all the old way */
    const keep = new Map(); for (const k of landKeepOrder(this.entries, this.persist, this.used, { usedOnly: this.keepAll !== true })) keep.set(k, this.entries.get(k));
    if (!keep.size) return false;
    try {
      const z = await gz(packLand(new Map([...keep].reverse()), { exact: this.keepAll !== true }), 'z'), r = await fetch(`${this.save}/put?path=${encodeURIComponent(this.scene + (this.bakeV ? `/v${this.bakeV}` : '') + '/land-cache/land.bin')}`, { method: 'POST', body: z });
      this.stats.savedKB = Math.round(z.length / 1024); this.stats.saved = r.ok; if (r.ok) this.inFile = new Set(keep.keys()); return r.ok;
    } catch (e) { this.stats.saved = false; return false; }
  },
};

landCache.put = function (key, parts, persist = true) { return putEntry.call(this, key, parts, persist); };   /* a page that read an older copy of this module first has the older put: this one always wins */

/*
 * A LAND FILE, REVALIDATED AND COUNTED.
 * cache 'no-cache': the browser keeps the file and asks the server each time (server/cachepolicy.py sends no-cache for land.bin, aiohttp sends its ETag): an unchanged file is a 304 and comes from the cache in a moment.
 * The body is streamed so prog = { got, total, active } says how far it is. Returns Uint8Array | null. fetchFn is for tests.
 * A STALLED FILE ENDS. No byte for stallMs (15 s, the answer's start included) stops the request and it is asked once more; a second
 * stall returns null (a miss: the page works that part out itself) and prog.stalled says so (the chip names it). Bytes still arriving, however slowly, are never cut off.
 */
export const STALL_MS = 15000;
export async function fetchBin(u, prog = null, fetchFn = globalThis.fetch, stallMs = STALL_MS) {
  for (let turn = 0; turn < 2; turn++) { const r = await fetchBinOnce(u, prog, fetchFn, stallMs); if (r !== STALLED) return r; console.warn('[stalled] no byte for ' + Math.round(stallMs / 1000) + ' s: ' + String(u).slice(-60) + (turn ? ' (given up)' : ' (asking again)')); }
  if (prog) prog.stalled = (prog.stalled ?? 0) + 1; return null;
}
const STALLED = Symbol('stalled');
async function fetchBinOnce(u, prog, fetchFn, stallMs) {
  const ac = stallMs > 0 && typeof AbortController !== 'undefined' ? new AbortController() : null; let timer = null, stalled = false, mine = 0, tot = 0;
  const arm = () => { if (!ac) return; clearTimeout(timer); timer = setTimeout(() => { stalled = true; try { ac.abort(); } catch (e) { /* gone */ } }, stallMs); };
  try {
    arm(); const r = await fetchFn(u, ac ? { cache: 'no-cache', signal: ac.signal } : { cache: 'no-cache' }); if (!r.ok) return null;
    const total = +r.headers.get('content-length') || 0, rd = r.body?.getReader?.();
    if (!rd) { const b = new Uint8Array(await r.arrayBuffer()); if (prog) { prog.total += b.length; prog.got += b.length; } return b; }
    if (prog) { prog.total += total; tot = total; prog.active++; }
    const chunks = []; let n = 0;
    try { for (;;) { arm(); const { done, value } = await rd.read(); if (done) break; chunks.push(value); n += value.length; mine += value.length; if (prog) { prog.got += value.length; if (prog.got > prog.total) prog.total = prog.got; } } } finally { if (prog) prog.active--; }
    const out = new Uint8Array(n); let at = 0; for (const c of chunks) { out.set(c, at); at += c.length; } return out;
  } catch (e) { if (stalled && prog) { prog.got -= mine; prog.total -= Math.max(tot, mine); } return stalled ? STALLED : null; }   /* a stalled read's bytes leave the count, so the second ask starts from nothing */
  finally { clearTimeout(timer); }
}

/*
 * THE FILES A PAGE READS. C: the store; o: { scene, vq (the ?v= text), bakeV, getBin(url) -> Uint8Array | null, getJson(url), back }.
 * A file with the `exact` mark is the whole answer for its state: one fetch (?v=N reads v<N>'s, the newest the scene's); any other file is a legacy one and is read the old way (look-back, top-up). Returns the urls fetched.
 */
export async function readLandFiles(landCache, { scene, vq, bakeV, getBin: getBin0, getJson, back: back0 }) {
  const fetched = [], memo = new Map(), getBin = async (u) => { if (!memo.has(u)) { fetched.push(u); memo.set(u, await getBin0(u)); } return memo.get(u); };   /* a file is fetched once, a legacy read goes over the same ones again */
  let vs = /^\d+$/.test(vq ?? '') ? +vq : null;
  if (vs === null && !bakeV) { try { const ix = await getJson(`build/scenes/${scene}/index.json`); if (ix?.versions?.length) vs = Math.max(...ix.versions.map((x) => x.v)); } catch (e) { /* no index */ } }
  /*
 * v27's land bake was copied from a scene file written at the old 64 MB cap (33 entries, 63.8 MB; v26: 48 entries,
 * 55 MB), so the entries its range and Erode updates need were not in it and the page worked them out again (Node, this land: alps 1.8 s, atlantic-sea-cliffs 35 s of page work; all hits with v26 read too).
 * Now a version's bake that was written at a cap (near MAX_OLD_MB or MAX_OLD_N) is topped up from the versions before it, nearest first, one version back (the bake before it holds what the cap dropped; a missing bake looks back up to VERSION_BACK);
 * entries already read are never replaced, so an older bake only fills gaps (a key is a fingerprint of the land itself). A missing version bake also falls back to the nearest earlier one. ?landback=0 the old way
 */
  const back = back0 ?? VERSION_BACK, capped = () => !landCache.stats.lastExact && (landCache.stats.lastMB > MAX_OLD_MB * 0.85 || landCache.stats.lastN >= MAX_OLD_N - 2);
  /*
 * KEYED BY VERSION, ONE FILE. A file written since (header `exact`: only what its build used) is the whole answer for its state: ?v=N reads v<N>'s file, an open of the newest the scene's, and
 * nothing else is fetched (was the scene's, the version's and a top-up, about 11 MB each). A file without the mark is a legacy one: read the old way below (its look-back and top-up), so every old save still opens.
 */
  let done = false; const explicitV = /^\d+$/.test(vq ?? '');
  if (explicitV && !bakeV) { const b = await getBin(`build/scenes/${scene}/v${vs}/land-cache/land.bin`); if (b && await landCache.load(b, true) && landCache.stats.lastExact) { landCache.stats.fromVersion = vs; done = true; } }
  else { const b = await getBin(`build/scenes/${scene}/land-cache/land.bin`); if (b && await landCache.load(b, true) && landCache.stats.lastExact) done = true; }
  if (!done && vs !== null && !bakeV) { let first = true;
    for (let v = vs; v >= Math.max(1, vs - back); v--) { const b = await getBin(`build/scenes/${scene}/v${v}/land-cache/land.bin`); if (!b || !(await landCache.load(b, true))) { if (first && back) continue; break; }
      if (first) { landCache.stats.fromVersion = v; first = false; if (!capped()) break; continue; }
      (landCache.stats.toppedUpFrom ??= []).push(v); break; } }   /* one top-up at most: each bake is about 11 MB to download */
  if (!done && explicitV && !bakeV) { const b = await getBin(`build/scenes/${scene}/land-cache/land.bin`); if (b) await landCache.load(b, true); }   /* a legacy ?v=N: the scene's file last, as before */
  return fetched;
}

/* the page's scene, its cache file read before anything builds the land (a page without ?scene= has no file: entries stay in memory only) */
if (Q && !landCache.init) {
  landCache.init = true;
  const scene = Q.get('scene'), lc = Q.get('landcache'); landCache.on = lc !== '0';
  if (scene && /^[\w.-]+$/.test(scene) && landCache.on) {
    landCache.scene = scene; landCache.save = (Q.get('save') || '/_saves').replace(/\/$/, '');
    landCache.write = lc === '1' || !(Q.get('autosave') === '0' || Q.get('dry') === '1');
    /*
 * THE LAND BAKE OF A VERSION. build/scenes/<scene>/v<N>/land-cache/land.bin is copied from the scene's file when the version is saved
 * , so a version opens on any device with its land worked out, whatever the autosave's file holds by then. ?v=N reads that version's bake first, no ?v= (or latest) the newest
 * version's, then the scene's own file; entries already read are never replaced. ?landbake=N writes what this build used into v<N>'s file instead of the scene's.
 */
    const vq = Q.get('v'), bk = Q.get('landbake'); if (bk && /^\d+$/.test(bk)) { landCache.bakeV = +bk; landCache.write = true; }
    landCache.keepAll = Q.get('landkeep') === 'all';
    /*
 * a file holds only what its page used, so a page opened on an older version (?v=N) writes nothing to the scene's live file until the page saves the scene itself
 * : a quiet look at v12 no longer replaces the newest state's entries with v12's
 */
    if (landCache.write && lc !== '1' && !landCache.bakeV && /^\d+$/.test(vq ?? '')) { landCache.write = false; landCache.held = 'version ' + vq; }
    landCache.armWrite = () => { if (landCache.held) { landCache.held = null; landCache.write = true; landCache.schedule(); } };
    const back = Q.get('landback') === '0' ? 0 : VERSION_BACK;
    landCache.progress = { got: 0, total: 0, active: 0, done: false };   /* the chip reads this (web/build-loading.js) */
    const getBin = (u) => fetchBin(u, landCache.progress);
    const getJson = async (u) => { try { const r = await fetch(u, { cache: 'no-store' }); return r.ok ? await r.json() : null; } catch (e) { return null; } };
    /*
 * starting: the scene file, the library, the shader work all waited behind them). The read starts now, in the background, landCache.ready is its promise, and web/build.js waits on it only where the land is
 * first built. Any other page keeps the old wait (it builds a land as soon as its modules load). ?landasync=0 the old way
 */
    const job = readLandFiles(landCache, { scene, vq, bakeV: landCache.bakeV, getBin, getJson, back }).catch((e) => { console.warn('[land-cache] read', e?.message ?? e); return []; });
    landCache.ready = job; job.finally(() => { landCache.progress.done = true; });
    if (!(Q.get('landasync') !== '0' && /\/build\.html$/.test(globalThis.location?.pathname ?? ''))) await job;
  }
}
