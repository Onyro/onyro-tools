// height-store.js: THE HEIGHT STORE. A remembered result, never the source: the land stays procedural (landforms, lakes, falls, rivers, erodes, the shore). What is kept is what terrain.heightAt answered, point by point, as plain attributes (kx, kz: the place; v: the height). Everything on Sea 1 that asked heightAt again on every open (the density field's height grid, the wet mask, the lake and fall ground patches, the carpet land lookup, the ground re-fit, the shore, the sea paint) now asks this store, and a baked open answers every one by lookup. KEYED by the land's fingerprint (scene-fill.js heightKey: the base land, every landform and its bake, the seabed, the shore, the lakes, falls, rivers, whole-land erodes and islands), the store's code (HSTORE_CODE) and the land cache's code. A different land is a different key, so a stroke, a lake node, a sea or shore knob misses and the points are worked out again, then kept under the new key. A miss is never an error. EDITS: each mutator of the land (landBrush update / segment / remove / setEroded, lakes, falls and rivers update / remove / rebase) hands back the box it changed; scene-fill.js reports it here (dirty(box)). the touched area only. A box of null is the whole land. The next flush writes only the points that are valid for the land as it now stands, under the land's key as it now is. SAFETY: a store read from a bake is spot-checked against the land (48 points, 1e-4 m): one wrong point and the whole entry is dropped. Values are Float32 (a height to 4e-6 m at 60 m); a fresh page and a baked page give the very same numbers because the store always answers the rounded value. WHERE: the scene bake (lens/scene-bake.js), kind 'hstore': v<N>/bake/items.bin, one entry per land key. Top-level await: the scene's bake is read before any terrain is made. API HSTORE_CODE, createHeightStore({ fresh, keyOf, label }) -> { get(x, z), dirty(box | null), flush(), key(), stats, on, off }, heightStoreOn(bool) (a switch for checks)
import { sceneBake, bakeKey } from '../../lens/scene-bake.js';
import { LAND_CACHE_CODE } from './land-cache.js';
export const HSTORE_CODE = 'hs1';   /* bump when sea/lake-land.js, river-land.js, fall-land.js, terrain/shore-erode.js, scene-fill.js heightAt0/raw or the land brush change what heightAt returns */

const MAX_ENTRIES = 3_000_000, PUT_QUIET_MS = 9000, PUT_MAX_MS = 40000, MARGIN = 2;
let SWITCH = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('heightstore') === '1' : true;
/* it waits only when the store is on */
if (SWITCH) { try { await sceneBake.ready; } catch (e) { /* no bake: every store starts empty */ } }   /* OFF in a page unless ?heightstore=1; on in node */
/** checks only: false makes every store a pass-through (the land as worked out) */
export const heightStoreOn = (v) => { SWITCH = !!v; };
const F8 = new Float64Array(2), U4 = new Uint32Array(F8.buffer);
const hash2 = (x, z) => { F8[0] = x; F8[1] = z; let h = Math.imul(U4[0] ^ Math.imul(U4[1], 0x9e3779b1), 0x85ebca6b) ^ Math.imul(U4[2] ^ Math.imul(U4[3], 0x7feb352d), 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); return (h ^ (h >>> 12)) >>> 0; };

export function createHeightStore(o = {}) {
  const fresh = o.fresh, keyOf = o.keyOf;
  let cap = 1 << 16, mask = cap - 1, kx = new Float64Array(cap).fill(NaN), kz = new Float64Array(cap), v = new Float32Array(cap), n = 0;
  const S = { hits: 0, misses: 0, stale: 0, dirtied: 0, marks: 0, fromBake: 0, put: 0, putEntries: 0, dropped: 0, loadMs: 0, verified: 0, size: 0, full: false, log: [], freshMs: 0, slow: [] };
  const NOW = () => (globalThis.performance ?? Date).now(), work = (x, z) => { const t = NOW(), h = fresh(x, z), d = NOW() - t; S.freshMs += d; if (d > 20 && S.slow.length < 6) S.slow.push([Math.round(x), Math.round(z), Math.round(d)]); return h; };   /* the time the land itself took inside misses */
  let sinceMiss = 0, timer = 0, sincePut = 0, putAt = 0, on = true, edited = false;
  const slot = (x, z) => { let i = hash2(x, z) & mask; for (;;) { const a = kx[i]; if (a !== a) return i; if (a === x && kz[i] === z) return i; i = (i + 1) & mask; } };
  const grow = () => {
    const ox = kx, oz = kz, ov = v, ocap = cap; cap *= 2; mask = cap - 1; kx = new Float64Array(cap).fill(NaN); kz = new Float64Array(cap); v = new Float32Array(cap);
    for (let i = 0; i < ocap; i++) { const a = ox[i]; if (a === a) { const j = slot(a, oz[i]); kx[j] = a; kz[j] = oz[i]; v[j] = ov[i]; } }
  };
  const insert = (x, z, h) => { if (n * 2 >= cap) grow(); const i = slot(x, z); if (kx[i] !== kx[i]) { kx[i] = x; kz[i] = z; n++; } v[i] = h; return i; };
  let lastTouch = 0, firstTouch = 0;   /* a page that keeps asking new points (Sea 1's carpets, 80 a second) is never quiet: kept after PUT_MAX_MS anyway */
  /* kept once the land has been quiet for PUT_QUIET_MS (a cold open of Sea 1 works out 1.5 M points over minutes: copying them every few seconds was 58 copies) */
  const schedule = () => { lastTouch = (globalThis.performance ?? Date).now(); if (!firstTouch) firstTouch = lastTouch; if (timer || typeof setTimeout === 'undefined' || o.persist === false) return; const arm = (ms) => { timer = setTimeout(() => { timer = 0; const idle = (globalThis.performance ?? Date).now() - lastTouch; const waited = (globalThis.performance ?? Date).now() - firstTouch; if (idle < PUT_QUIET_MS && waited < PUT_MAX_MS) arm(Math.min(PUT_QUIET_MS - idle, PUT_MAX_MS - waited) + 50); else api.flush(); }, ms); timer?.unref?.(); }; arm(PUT_QUIET_MS); };
  const keyNow = () => (keyOf ? bakeKey('hstore', HSTORE_CODE, LAND_CACHE_CODE, keyOf()) : null);

  /* the entry for the land as it is: read once, spot-checked against the land */
  const key0 = keyNow();
  if (key0 && SWITCH) {
    const t0 = (globalThis.performance ?? Date).now(), E = sceneBake.get(key0);
    if (E?.kx && E.kx.length === E.kz.length && E.kx.length === E.v.length && E.kx.length > 0) {
      while ((E.kx.length + n) * 2 >= cap) grow();
      for (let i = 0; i < E.kx.length; i++) insert(E.kx[i], E.kz[i], E.v[i]);
      let bad = 0; const m = E.kx.length, step = Math.max(1, Math.floor(m / 400)); for (let i = 0; i < m && S.verified < 48; i += step) { if (o.skipVerify?.(E.kx[i], E.kz[i])) continue; S.verified++; if (!(Math.abs(fresh(E.kx[i], E.kz[i]) - E.v[i]) < 1e-4)) bad++; }
      if (bad) { kx.fill(NaN); n = 0; S.dropped = m; if (typeof console !== 'undefined') console.warn('height store: a baked entry does not match the land (' + bad + ' of ' + S.verified + ' points), dropped'); }
      else S.fromBake = n;
    }
    S.loadMs = Math.round((globalThis.performance ?? Date).now() - t0);
  }

  const api = {
    /** the land's height at (x, z): by lookup when kept, else worked out and kept */
    get(x, z) {
      if (!on || !SWITCH) return fresh(x, z);
      if (x !== x || z !== z) return fresh(x, z);
      let i = hash2(x, z) & mask;
      for (;;) {
        const a = kx[i];
        if (a !== a) break;
        if (a === x && kz[i] === z) { const h = v[i]; if (h === h) { S.hits++; return h; } S.stale++; v[i] = Math.fround(work(x, z)); S.misses++; sinceMiss++; sincePut++; schedule(); return v[i]; }
        i = (i + 1) & mask;
      }
      const h = Math.fround(work(x, z)); S.misses++; sinceMiss++; sincePut++;
      if (n < MAX_ENTRIES) { insert(x, z, h); schedule(); } else S.full = true;
      return h;
    },
    /** an edit changed the land inside box { x0, z0, x1, z1 } (null: all of it): every kept point there is stale at once and worked out again when asked */
    dirty(box) {
      S.marks++; edited = true; sincePut++;
      if (S.log.length < 8) S.log.push({ box: box ? [box.x0, box.z0, box.x1, box.z1].map(Math.round) : null, atMs: Math.round(globalThis.performance?.now?.() ?? 0), kept: n, from: String(new Error().stack).split('\n').slice(2, 7).map((l) => l.trim().replace(/^at /, '').replace(/https?:\/\/[^/]*\//, '')).join(' < ') });
      if (!box || !(box.x0 <= box.x1) || !(box.z0 <= box.z1)) { v.fill(NaN); S.dirtied += n; schedule(); return n; }
      const x0 = box.x0 - MARGIN, x1 = box.x1 + MARGIN, z0 = box.z0 - MARGIN, z1 = box.z1 + MARGIN; let c = 0;
      for (let i = 0; i < cap; i++) { const a = kx[i]; if (a >= x0 && a <= x1 && kz[i] >= z0 && kz[i] <= z1 && v[i] === v[i]) { v[i] = NaN; c++; } }
      S.dirtied += c; schedule(); return c;
    },
    /** the valid points as the three attributes, under the land's key as it now is; sceneBake.put keeps them (the scene bake writes the file when its page is quiet) */
    flush() {
      if (!on || !SWITCH || o.persist === false || !keyOf || (!sincePut && !edited)) return false;
      let m = 0; for (let i = 0; i < cap; i++) if (kx[i] === kx[i] && v[i] === v[i]) m++;
      if (!m) return false;
      const ax = new Float64Array(m), az = new Float64Array(m), av = new Float32Array(m); let j = 0;
      for (let i = 0; i < cap; i++) if (kx[i] === kx[i] && v[i] === v[i]) { ax[j] = kx[i]; az[j] = kz[i]; av[j] = v[i]; j++; }
      sceneBake.put(keyNow(), { kx: ax, kz: az, v: av }); S.put++; S.putEntries = m; sincePut = 0; firstTouch = 0; edited = false; sinceMiss = 0; putAt = (globalThis.performance ?? Date).now(); return true;
    },
    key: keyNow,
    off() { on = false; }, enable() { on = true; },
    /** how many points are kept, and how many of them are valid */
    get size() { let m = 0; for (let i = 0; i < cap; i++) if (kx[i] === kx[i] && v[i] === v[i]) m++; return m; },
    get stats() { return { ...S, kept: n, cap, key: keyNow() }; },
  };
  return api;
}

/*
 * THE HEIGHT GRID. The exact store above keeps a height only
 * for the very same (x, z); a placement asks thousands of different points a few centimetres apart (the spot, the site gradient, the tilt normal, the carpet cell lattice), so each one walked the whole land stack. This is the SAME store's
 * second reading, for any point: the land worked out once on a quadtree of bilinear cells per 8 m tile, then read by lookup.
 * ACCURACY (a cell is trusted only when the land proves it): a cell of 2 m or smaller is tested at its centre and its four edge midpoints against the bilinear value; one more than GRID_TOL (3 mm) off splits it in four (the five points
 * it worked out are the children's corners, no waste), down to 0.5 m; Bigger cells (8, 4 m) always split.
 * The land is within about 4 mm of the live one, checked to 1 cm round landform and lake edges. At most GRID_BYTES (32 MB) of tiles are kept, the oldest first.
 * EDITS: dirty(box) forgets every tile the box touches (null: all); the next ask works that tile out again. A tile is a function of the land and its own place only, so the grid never depends on the order of the asks.
 * OFF while the exact store is on (a baked open, ?heightstore=1, node checks of the store): scene-fill.js reads the store then, as before. A land that is cheap (no landform, lake, fall, river or shore) is read direct.
 */
export const GRID_TOL = 0.0012, GRID_TILE = 8, GRID_FORCE = 1, GRID_MIN = 0.25, GRID_HOT = 600, GRID_BYTES = 32 * 1048576, GRID_HEAT = 100000;
export const heightStoreIsOn = () => SWITCH;
export function createHeightGrid(o = {}) {
  const fresh = o.fresh, tol = o.tol ?? GRID_TOL, TILE = o.tile ?? GRID_TILE, FORCE = o.force ?? GRID_FORCE, MIN = o.min ?? GRID_MIN, MAX_TILES = o.maxTiles ?? 8000, MAX_BYTES = o.maxBytes ?? GRID_BYTES;
  const tiles = new Map(), heat = new Map(), HOT = o.hot ?? GRID_HOT, HEAT_MAX = o.heatMax ?? GRID_HEAT, LOG = !!o.log, BUDGET = o.budgetMs ?? Infinity, S = { deferred: 0, dirtyAll: 0, dirtyLog: [], callers: {}, seen: 0, bytes: 0, maxBuildMs: 0, tiles: 0, cold: 0, built: 0, evals: 0, leaves: 0, exact: 0, exactAsks: 0, hits: 0, evicted: 0, dirtied: 0, buildMs: 0 };
  const NOW = () => (globalThis.performance ?? Date).now(), EXACT = -2, LEAF = -1;
  let kid = null, cv = null, nn = 0;   /* the tile being built: kid[n] = LEAF, EXACT or the block of four child indices; cv[4n..4n+3] the corner values (x0z0, x1z0, x0z1, x1z1) */
  const grow = () => { const k2 = new Int32Array(kid.length * 2).fill(LEAF), v2 = new Float32Array(cv.length * 2); k2.set(kid); v2.set(cv); kid = k2; cv = v2; };
  const F = (x, z) => { S.evals++; return Math.fround(fresh(x, z)); };
  /* one cell with its corner values known; returns its node index */
  const cell = (x0, z0, s, a, b, c, d) => {
    const n = nn++; while (nn * 4 + 16 > cv.length) grow(); cv[n * 4] = a; cv[n * 4 + 1] = b; cv[n * 4 + 2] = c; cv[n * 4 + 3] = d;
    const h = s / 2, xm = x0 + h, zm = z0 + h, x1 = x0 + s, z1 = z0 + s;
    const em = F(xm, z0), en = F(xm, z1), ew = F(x0, zm), ee = F(x1, zm), cc = F(xm, zm);   /* the four edge midpoints and the centre: the test, and the children's corners */
    if (s <= FORCE) {
      const err = Math.max(Math.abs(em - (a + b) / 2), Math.abs(en - (c + d) / 2), Math.abs(ew - (a + c) / 2), Math.abs(ee - (b + d) / 2), Math.abs(cc - (a + b + c + d) / 4));
      if (err <= tol) { kid[n] = LEAF; S.leaves++; return n; }
      if (s <= MIN * 1.0001) { kid[n] = EXACT; S.exact++; return n; }
    }
    const base = nn; nn += 4; while (nn * 4 + 16 > cv.length) grow();
    const k0 = cell(x0, z0, h, a, em, ew, cc), k1 = cell(xm, z0, h, em, b, cc, ee), k2 = cell(x0, zm, h, ew, cc, c, en), k3 = cell(xm, zm, h, cc, ee, en, d);
    kid[n] = base; kid[base] = k0; kid[base + 1] = k1; kid[base + 2] = k2; kid[base + 3] = k3; return n;   /* the four slots after the node hold its children's indices (q = ix + 2 iz) */
  };
  const build = (tx, tz) => {
    const t0 = NOW(); kid = new Int32Array(256).fill(LEAF); cv = new Float32Array(1024); nn = 0; const x0 = tx * TILE, z0 = tz * TILE;
    cell(x0, z0, TILE, F(x0, z0), F(x0 + TILE, z0), F(x0, z0 + TILE), F(x0 + TILE, z0 + TILE));
    const t = { kid: kid.slice(0, nn), cv: cv.slice(0, nn * 4), x0, z0 }; kid = cv = null; const ms = NOW() - t0; S.built++; S.buildMs += ms; if (ms > S.maxBuildMs) S.maxBuildMs = ms; return t;   /* maxBuildMs: the largest single tile, the longest the main thread waits */
  };
  const drop = (k) => { const t = tiles.get(k); if (t) { S.bytes -= t.kid.byteLength + t.cv.byteLength; tiles.delete(k); } };
  /* the log (o.log, ?heightgridlog=1 in a page): one ask in 1024 of the cold and exact kind names its caller (the first frames outside the land and the grid), for the page check */
  const who = (kind) => { const e = Error.stackTraceLimit; Error.stackTraceLimit = 14; const st = String(new Error().stack).split('\n').slice(2); Error.stackTraceLimit = e; const fr = st.map((l) => l.trim().replace(/^at /, '').replace(/https?:\/\/[^/]*\//, '').replace(/\(.*\/(sdk|web)\//, '($1/')).filter((l) => !/height-store|scene-fill\.js|land-brush|lake-land|river-land|fall-land|shore-erode|attrs\/noise/.test(l)); const k = kind + ' ' + fr.slice(0, 3).join(' < '); S.callers[k] = (S.callers[k] ?? 0) + 1; if (Object.keys(S.callers).length > 400) S.callers = {}; };
  const key = (tx, tz) => (tx + 16384) * 32768 + (tz + 16384);
  /* THE TASK BUDGET: a stroke over a carpet forgets many hot tiles at once and the next asks would rebuild them all in one task (about 11 ms a tile). One build per task at least, then only while the task's builds plus one more fit budgetMs (about 4 ms in a page); the rest answer from the live land until the microtask that ends the task (the next task builds more) */
  let spent = 0, armed = false; const rearm = () => { spent = 0; armed = false; };
  let lastK = NaN, lastT = null;
  const api = {
    /** the land's height at (x, z): a bilinear read of a cell the land has proved (within GRID_TOL), else the land itself */
    get(x, z) {
      if (!(x - x === 0) || !(z - z === 0)) return fresh(x, z);
      const tx = Math.floor(x / TILE), tz = Math.floor(z / TILE); if (tx < -16000 || tx > 16000 || tz < -16000 || tz > 16000) return fresh(x, z);
      const k = key(tx, tz); let t;
      if (k === lastK && lastT) t = lastT; else {
        t = tiles.get(k);
        if (!t) {
          const c = (heat.get(k) ?? 0) + 1;   /* a tile costs about a thousand land asks to make: a place asked a few times (a click, a lattice 18 m apart) is answered by the land itself and never built; the HOT-th ask builds it */
          if (c < HOT) { if (c === 1) { if (heat.size >= HEAT_MAX) heat.delete(heat.keys().next().value); if (LOG) S.seen++; } heat.set(k, c); if (LOG && (++S.cold & 1023) === 0) who('cold'); else if (!LOG) S.cold++; return fresh(x, z); }   /* the table is bounded, the oldest tile forgotten first; an edit forgets only the tiles it touches */
          if (BUDGET < Infinity) { if (spent > 0 && spent + (S.buildMs / Math.max(1, S.built)) > BUDGET) { S.deferred++; return fresh(x, z); } if (!armed) { armed = true; queueMicrotask(rearm); } }
          heat.delete(k); const tB = NOW(); t = build(tx, tz); spent += NOW() - tB; if (heat.size >= HEAT_MAX) heat.delete(heat.keys().next().value); const tb = t.kid.byteLength + t.cv.byteLength; if (tiles.size >= MAX_TILES || S.bytes + tb > MAX_BYTES) { let i = 0; for (const kk of tiles.keys()) { drop(kk); S.evicted++; if (++i >= (tiles.size >> 2) + 1 && S.bytes + tb <= MAX_BYTES) break; } } tiles.set(k, t); S.bytes += tb;
        }
        lastK = k; lastT = t;
      }
      const kd = t.kid, v = t.cv; let n = 0, cx = t.x0, cz = t.z0, s = TILE;
      for (;;) {
        const b = kd[n];
        if (b === LEAF) { const u = (x - cx) / s, w = (z - cz) / s, i = n * 4; S.hits++; return v[i] * (1 - u) * (1 - w) + v[i + 1] * u * (1 - w) + v[i + 2] * (1 - u) * w + v[i + 3] * u * w; }
        if (b === EXACT) { if (LOG && (++S.exactAsks & 1023) === 0) who('exact'); else if (!LOG) S.exactAsks++; return fresh(x, z); }
        s *= 0.5; const ix = x >= cx + s ? 1 : 0, iz = z >= cz + s ? 1 : 0; if (ix) cx += s; if (iz) cz += s; n = kd[b + ix + 2 * iz];
      }
    },
    /** an edit changed the land inside box { x0, z0, x1, z1 } (null: all of it): the tiles it touches are forgotten, worked out again when asked */
    dirty(box, why) {
      lastK = NaN; lastT = null; if (S.dirtyLog.length < 24) S.dirtyLog.push({ why: why ?? null, box: box ? [box.x0, box.z0, box.x1, box.z1].map(Math.round) : null, at: Math.round(NOW()) });
      if (!box || !(box.x0 <= box.x1) || !(box.z0 <= box.z1)) { S.dirtied += tiles.size; S.dirtyAll++; for (const k of tiles.keys()) heat.set(k, HOT - 1); tiles.clear(); S.bytes = 0; return true; }   /* the land is new, so every built tile goes; the asks already counted stay (a load that lays its landforms in two or three whole updates must not start the heat over), and the tiles that were hot rebuild at their next ask, a task budget apart */
      const m = 2, ax = Math.floor((box.x0 - m) / TILE), bx = Math.floor((box.x1 + m) / TILE), az = Math.floor((box.z0 - m) / TILE), bz = Math.floor((box.z1 + m) / TILE);
      if ((bx - ax + 1) * (bz - az + 1) > tiles.size) { for (const [k, t] of tiles) if (t.x0 + TILE >= box.x0 - m && t.x0 <= box.x1 + m && t.z0 + TILE >= box.z0 - m && t.z0 <= box.z1 + m) { drop(k); heat.set(k, HOT - 1); S.dirtied++; } }
      else for (let i = ax; i <= bx; i++) for (let j = az; j <= bz; j++) { const kk = key(i, j); if (tiles.has(kk)) { drop(kk); heat.set(kk, HOT - 1); S.dirtied++; } }
      return true;
    },
    get stats() { return { ...S, tiles: tiles.size }; },
  };
  return api;
}
