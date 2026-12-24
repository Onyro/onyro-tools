// scene-fill.js: the general "fill the space" rule for a scene made of grey proxies. It adds, around the scene's own objects (the anchors), three layers of proxies and returns them as items for scene-map.js (class -> preset family), and it makes the ground rise toward the back so no horizon is visible from anywhere you can stand. No hand placement: everything reads the anchors, the classes' size ranges (from the scene's manifest) and a density budget. const terrain = rollingTerrain({ seed, amp: 0.6, rise: 30 }); // heightAt(x, z), gradAt(x, z): low rolling mounds, a bowl of hills rising toward the back const { items } = fillScene({ anchors, classes, terrain, camera: { x, z }, seed, q, style }) // items: [{ id, cls, x, z, h, layer }] -> proxyFor(cls, id, x, z, h, terrain.heightAt(x, z)) -> planScene Layers: 'tuck' (tufts, small cones and bulbs tucked against the bases of the big objects, nearest first), 'mid' (clusters of small anemones, heath and moss mounds around and between the anchors: clustered Poisson with children drawn around each parent, more near heroes, a size gradient with distance so far things still fill the view), 'band' (a dense continuous ring of trees and cones on the rising ground, blue-noise spaced so it reads as one forest), 'skirt' (rings of tall grass, tendrils and mounds round every object's base) and 'gap' (tall grass and tendril clumps between everything). Far beyond the band the page draws impostor cards (moor-world.js `backdrop`).
import { mulberry } from './util.js';
import { noiseOf } from '../attrs/noise.js';
import { lakeLand } from './sea/lake-land.js';
import { landBrush, needsBake, brushBakeKey, LAND_DEFER, exactStamp, primeStamp, stampReady } from './terrain/land-brush.js';
import { stampQueue } from './terrain/stamp-async.js';
import { warmInWorker, cloneableArgs, warmExtras } from './terrain/land-warm.js';   /* an update that misses goes to the land worker */
import { landCache } from './terrain/land-cache.js';
import { stableHash, canon, hashFloats } from './terrain/land-cache.js';
import { fallLand } from './sea/fall-land.js';
import { shoreLand } from './terrain/shore-erode.js';
import { joinWord, riverLand } from './sea/river-land.js';
import { createHeightStore, createHeightGrid, heightStoreIsOn } from './terrain/height-store.js';   /* heights kept with the scene */

const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** 2D value noise in 0..1, seeded: noise2(seed)(x, z). */
const noise2 = (seed) => noiseOf(2, 'density', seed);   // the shared CPU noise (attrs/noise.js); this file's hash was the density field's

/*
 * Low rolling ground that rises toward the back: gentle mounds near the start, a ring of hills (with a ragged crest) from r0 to r1, higher still beyond. Pure JS (value-noise fBm), the same on every machine.
 * o.vale = { az, dist, width, depth, far, crest, behind, meander, combes } adds a valley across the view (a landscape you look out over: the countryside's patchwork on the far flank); o.size is the ground mesh's side in metres.
 */
export function rollingTerrain(o = {}) {
  const seed = o.seed ?? 1, amp = o.amp ?? 0.6, rise = o.rise ?? 30, r0 = o.r0 ?? 50, r1 = o.r1 ?? 260, cx = o.cx ?? 0, cz = o.cz ?? 0, edge = o.edge ?? null;      // edge: { r, rise } the play area's soft edge (tiers.js): the ground lifts by `rise` m between 0.9 r and 2.4 r
  const vn = noiseOf(2, 'density', seed);
  const fbm = (x, z, oct = 3) => { let a = 0.5, s = 0, f = 1, n = 0; for (let k = 0; k < oct; k++) { s += a * vn(x * f + k * 17.3, z * f - k * 9.1); n += a; a *= 0.5; f *= 2.03; } return s / n; };
  const V = o.vale ? { az: 0, dist: 240, width: 140, depth: 30, far: 600, crest: 60, behind: 0.06, meander: 50, combes: 16, ...o.vale } : null;
  const vale = (x, z) => {   // VALE: a valley lying across the view, the start on its near flank: the ground falls to a floor `dist` m ahead (`depth` m down), the far flank climbs to a crest `far` m away (`crest` m above the start), spurs and combes along it, the ground behind rising gently
    const a = V.az * Math.PI / 180, ux = Math.sin(a), uz = -Math.cos(a), s = (x - cx) * ux + (z - cz) * uz, l = (x - cx) * -uz + (z - cz) * ux, sF = V.dist + V.meander * Math.sin(l / 310 + 1.3) + V.meander * 0.4 * Math.sin(l / 97 + 0.4);
    const crest = V.crest * (0.72 + 0.56 * fbm(l / 260 + 31, 7.7)), down = -V.depth * sstep(-70, sF - V.width * 0.5, s), up = (V.depth + crest) * Math.pow(sstep(sF + V.width * 0.35, V.far, s), 1.15), on = sstep(sF, V.far, s) * (1 - sstep(V.far, V.far * 1.25, s));
    const combe = -V.combes * on * Math.pow(Math.max(0, Math.sin(l / 140 + 2.1 * fbm(l / 400 + 5, s / 400))), 6), spur = V.combes * 0.6 * on * (fbm(x / 110 + 4, z / 110 - 2) - 0.5);
    return down + up + combe + spur + Math.max(0, -s) * V.behind - Math.max(0, s - V.far * 1.03) * 0.45;   // behind the far crest the ground falls away (the edge of the world stays hidden behind it)
  };
  const raw = (x, z) => {
    const r = Math.hypot(x - cx, z - cz), nearAmp = amp * (0.55 + 0.45 * sstep(0, 30, r)), rolling = (fbm(x / 22, z / 22) - 0.5) * 2 * nearAmp + (fbm(x / 7.5, z / 7.5, 2) - 0.5) * 0.35 * amp;
    const crest = 0.65 + 0.7 * fbm(x / 70 + 9, z / 70 - 4), bowl = rise * Math.pow(sstep(r0, r1, r), 1.35) * crest + Math.max(0, r - r1) * 0.12 + 0.9 * sstep(30, r0, r) * (fbm(x / 35 - 3, z / 35 + 7) + 0.2);
    return rolling + bowl + (edge?.rise ? edge.rise * Math.pow(sstep(edge.r * 0.9, edge.r * 2.4, r), 1.5) : 0) + (V ? vale(x, z) + (fbm(x / 160 - 7, z / 160 + 3) - 0.5) * 2 * amp * 4 : 0);
  }, base = raw(cx, cz);
  const basins = o.basins ?? [];      // ponds and hollows cut into the ground: { x, z, r, floor }: a smooth bowl, flat at `floor` (metres, in this terrain's own height) inside 0.72 r, back to the ground at 1.2 r
  const G = o.grid?.hf && o.grid.hf.length === o.grid.n * o.grid.n ? o.grid : null;   /* LAND FROM THE PHOTO (sdk/src/lens/land-fit.js landFor): a heightfield { hf, n, size } centred on the start, metres above the sea; it replaces the rolling ground */
  const gridAt = G ? gridSampler(G) : null;   /* the land and its near detail grid (gridSampler below) */
  const heightAt0 = (x, z) => { let h = G ? gridAt(x, z) : raw(x, z) - base; for (const b of basins) { const th = Math.atan2(z - b.z, x - b.x), wob = b.p == null ? 1 : 1 + 0.16 * Math.sin(3 * th + b.p) + 0.09 * Math.sin(5 * th + 2 * b.p) + 0.05 * Math.sin(9 * th + 3 * b.p), d = Math.hypot(x - b.x, z - b.z) / wob; if (d < b.r * 1.2) h += (Math.min(h, b.floor) - h) * (1 - sstep(b.r * 0.72, b.r * 1.2, d)); } return h; };   // b.p: the phase of the outline's wobble (a pond is not a circle)
  /* LAKES: each lake of o.lakes (recipes.landscape.lakes) shapes the ground round it (the basin, shelf, berm, humps, outlet, wash lines), a local delta per lake */
  /* THE LAND BRUSH: painted styles (recipes.landscape.landforms) blend into the land first; lakes and falls are solved on top of them */
  /* the base land under the brush, as a key: its numbers and the photo land's heightfield. BASE_LAND_CODE: bump when raw, vale or heightAt0 change what they return */
  const BASE_LAND_CODE = 'b1', baseKey = (Array.isArray(o.landforms) && o.landforms.length) || (Array.isArray(o.eroded) && o.eroded.length) || o.shore ? stableHash(BASE_LAND_CODE + canon([seed, amp, rise, r0, r1, cx, cz, edge, V, basins]) + (G ? 'g' + G.n + ':' + G.size + ':' + hashFloats(G.hf) + (G.near?.hf ? 'n' + G.near.n + ':' + G.near.size + ':' + hashFloats(G.near.hf) : '') : '')) : null;
  const BRUSH = (Array.isArray(o.landforms) && o.landforms.length) || (Array.isArray(o.eroded) && o.eroded.length) || globalThis.location?.pathname?.endsWith?.('/build.html') ? (() => { try { return landBrush(o.landforms ?? [], heightAt0, { baseKey, padOwners: o.padOwners, eroded: o.eroded }); } catch (e) { if (e?.landMiss) e.landArgs = o; throw e; } })() : null, heightAt1b = BRUSH ? BRUSH.heightAt : heightAt0;
  /*
 * A LANDFORM UPDATE THAT MISSES THE LAND CACHE
 * NEVER WORKS ON THE PAGE. The update a range bake brings at open (sea/lake-draw.js take) or an Erode result rebuilds one landform; on a cache miss its raster and every Erode stroke's land-before
 * (the strokes before it, built again) ran on the page: Now the update runs
 * with LAND_DEFER on: a miss throws at once, the landform keeps its old shape, the whole land is worked out in the land worker (terrain/land-warm-worker.js, the very same code, with the bakes
 * the records carry), the pack goes into the cache and the landforms are updated again from it (all hits); Updates asked while the worker works
 * wait for it and are taken in its next run. A worker failure or a pack that still misses: the page works it out as before. ?landupdateworker=0 the old way
 */
  if (BRUSH && typeof window !== 'undefined' && typeof Worker !== 'undefined' && !/[?&]landupdateworker=0(&|$)/.test(globalThis.location?.search ?? '')) {
    const up0 = BRUSH.update.bind(BRUSH), waiting = new Map(), uni = (a, b) => (!a ? b : !b ? a : { x0: Math.min(a.x0, b.x0), z0: Math.min(a.z0, b.z0), x1: Math.max(a.x1, b.x1), z1: Math.max(a.z1, b.z1) }); let run = null;
    /* an exact stamp (a district's ground) has a worker of its own (terrain/stamp-async.js): strokes painted meanwhile go their own way; taken out while it waits, it never lands (gone: the same for any landform) */
    const gone = new Set(), stamps = stampQueue(), rm0 = BRUSH.remove.bind(BRUSH); BRUSH.remove = function (id) { gone.add(id); waiting.delete(id); stamps.drop(id); return rm0(id); };
    const W = (globalThis.__landUpdateWorker ??= { deferred: 0, runs: 0, ms: 0, failed: 0, retryMisses: 0 });
    const kick = () => { if (run) return; run = (async () => {
      while (waiting.size) {
        const lfs = [...waiting.values()]; waiting.clear(); W.runs++; const t0 = performance.now();
        const list = BRUSH.listWith ? BRUSH.listWith(lfs) : BRUSH.list.map((l) => l), ex = warmExtras(list);   /* a missed update leaves the brush as it was (land-brush.js update is all or nothing), so the worker gets the list with the waiting records in it */   /* the page's entries go with it, as closeChain sends them */
        let r = null; try { r = await warmInWorker({ ...cloneableArgs(o), landforms: list, ...ex }, { ms: 300000 }); } catch (e) { W.failed++; if (e?.timeout) { BRUSH.onTrouble?.('The land is taking too long', 'Your stroke is kept: save and reopen the scene to see it'); continue; }   /* a worker that hangs is ended and said; the page never works minutes of land out itself */ console.warn('[land update] the page works it out itself:', String(e?.message ?? e).slice(0, 120)); }
        if (r?.bytes) await landCache.load(r.bytes); W.ms += Math.round(performance.now() - t0);
        let dirty = null; const m0 = landCache.stats.misses; for (const lf of lfs) { if (gone.has(lf.id)) continue; const rr = up0(lf); dirty = uni(dirty, rr?.dirty ?? null); } W.retryMisses += landCache.stats.misses - m0;
        GRID_DIRTY(dirty, 'brush.update (worker retry)');   /* the retries above ran the original update, past the wrappers: the land they laid on is new */
        try { BRUSH.onRefine?.({ dirty }); } catch (e) { console.warn('[land update] reground', e); }
      }
      run = null; closeSoon(); })().catch((e) => { run = null; console.warn('[land update]', e); }); };
    /*
 * THE SAVED LAND FILE HOLDS WHAT THE NEXT OPEN ASKS FOR. An entry's key names the
 * landforms before it and their bakes, so an edit (or a bake that lands) changes the key of EVERY landform after it; the page only builds the edited one again, the file kept the old keys of
 * the rest, and the next open missed (island-v2: the 3rd of 14 landforms, on the scene's file and on v10's). A quiet 12 s after the last update, on a page that writes its land file, the land
 * worker builds the land as a fresh open would, from the entries the page holds (so only the missing ones are worked out), and those join the file. ?landclose=1 turns it on
 */
    let closeT = null, closing = false, edits = 0;
    const closeOn = () => landCache.on && landCache.write && /[?&]landclose=1(&|$)/.test(globalThis.location?.search ?? '');
    const closeChain = async (warm = warmInWorker) => {
      if (closing || run) { closeSoon(); return null; }
      if (BRUSH.list.some((l) => needsBake(l) && l.bake?.key !== brushBakeKey(l))) return null;   /* a range's eroded bake is still being made (the GPU, sea/lake-draw.js bakeTick): its arrival is an update, which asks again */
      closing = true; W.closes = (W.closes ?? 0) + 1; const t0 = performance.now(), at = edits;
      try {
        const list = BRUSH.list.map((l) => l), r = await warm({ ...cloneableArgs(o), landforms: list, ...warmExtras(list) });
        if (at !== edits) { closeSoon(); return null; }   /* the land changed while the worker ran: its entries are for a land that no longer stands, the next quiet moment asks again */
        if (r?.bytes && r.n > 0) await landCache.load(r.bytes);
        if (r) { let n = 0; for (const k of r.used ?? r.keys ?? []) if (landCache.entries.has(k) && !landCache.used.has(k)) { landCache.used.add(k); n++; } if (n || r.n > 0) landCache.schedule?.(); }   /* every entry the next open asks for counts as used: the file holds only what a build used */
        W.closed = (W.closed ?? 0) + (r?.n ?? 0); W.closeMs = Math.round(performance.now() - t0); return r ? { n: r.n, ms: r.ms } : null;
      } catch (e) { W.closeFailed = (W.closeFailed ?? 0) + 1; console.warn('[land close]', String(e?.message ?? e).slice(0, 120)); return null; } finally { closing = false; }
    };
    const closeSoon = () => { if (!closeOn() || typeof setTimeout === 'undefined') return; clearTimeout(closeT); closeT = setTimeout(() => { closeChain(); }, 12000); };
    BRUSH.closeChain = closeChain;
    BRUSH.update = function (lf) {
      edits++; closeSoon(); gone.delete(lf.id);
      if (exactStamp(lf)) { if (stampReady(lf)) return up0(lf);   /* its grid is in: laying it is a few ms */
        return { ms: 0, dirty: null, deferred: true, done: stamps.put(lf, (G) => { primeStamp(lf, G); lastSig.delete(lf.id); return BRUSH.update(lf); }) }; }   /* the whole chain again (the coast, the height stores): the land is new only now */
      if (run) { waiting.set(lf.id, lf); W.deferred++; return { ms: 0, dirty: null, deferred: true }; }
      const was = LAND_DEFER.on; LAND_DEFER.on = true;
      try { return up0(lf); } catch (e) { if (!e?.landMiss) throw e; waiting.set(lf.id, lf); W.deferred++; kick(); return { ms: 0, dirty: null, deferred: true }; } finally { LAND_DEFER.on = was; }
    };
  }
  /*
 * THE SEABED: o.seabed = { depth, noise } drops the ground depth m (plus a gentle noise of
 * noise m) everywhere except under painted land, where it shelves up by the brush's own falloff (a slope round each island to its beach)
 */
  const SB = o.seabed && +o.seabed.depth > 0 ? { depth: +o.seabed.depth, noise: +(o.seabed.noise ?? 2) } : null;
  const nearLand = (x, z) => { let m = 0; for (const e of BRUSH?.entries ?? []) { m = Math.max(m, e.sample(x, z).m); if (m >= 1) break; } return m; };
  const heightAt1 = SB ? (x, z) => { const h = heightAt1b(x, z), k = 1 - nearLand(x, z); return k <= 0 ? h : h - k * (SB.depth + SB.noise * (fbm(x / 240 + 5.3, z / 240 - 3.1) - 0.5) * 2); } : heightAt1b;
  /* THE COAST: o.shore = { level, knobs? } works the land where it meets the sea (a beach profile on gentle ground, cliffs left), in tiles made when the ground asks; a land stroke forgets the tiles it can change */
  /* a land with live building pads holds them (terrain/land-brush.js padW, padClamp), so the height store's and the ground lattice's keys name them (made again once in a scene with pads; a land without live pads keeps its keys). The shore tiles keep theirs: made again, island-v2's saved tiles differ from today's coast by up to 4.7 m far from any building, and padClamp holds the pads over them anyway */
  const padK = () => { const ids = (BRUSH?.list ?? []).filter((l) => l.stamp && !l.orphan && !l.top).map((l) => l.id); return ids.length ? '|ph1' + canon(ids) : ''; };
  const landKey = () => (baseKey ? stableHash(baseKey + '|' + canon((BRUSH?.list ?? []).map((l) => [l.id, l.style, l.knobs ?? {}, l.strokes ?? [], l.bake?.key ?? ''])) + canon(SB)) : null);   /* the land under the shore, as a key: the base, every landform (and its bake) and the seabed */
  const SHR = o.shore && Number.isFinite(+o.shore.level) ? shoreLand(heightAt1, { level: +o.shore.level, knobs: o.shore.knobs ?? o.shore, cacheKey: landKey() }) : null, heightAt1s = SHR ? SHR.heightAt : heightAt1;
  if (SHR && BRUSH) for (const fn of ['update', 'segment']) { const f0 = BRUSH[fn]; BRUSH[fn] = function (...a) { const r = f0.apply(this, a); SHR.update(r?.dirty ?? null, fn === 'update' ? landKey() : null); return r; }; }
  /* FALLS: the lip, the cut step and gorge, the run-out; their plunge pools join the lakes */
  const FALLS = Array.isArray(o.falls) && o.falls.length ? fallLand(o.falls, heightAt1s) : null, heightAt2 = FALLS ? FALLS.heightAt : heightAt1s, lakeList = [...(Array.isArray(o.lakes) ? o.lakes : []), ...(FALLS ? FALLS.poolLakes : [])];
  /* the lake field is made on every land, empty when the scene has none (the same heights), so a lake added live (a river's Lake at the end) carves at once and the rivers join it */
  const LAKES = lakeLand(lakeList, heightAt2, { keep: o.keep ?? [] }), heightAt3 = LAKES.heightAt;
  /* RIVERS AND STREAMS: carved after the lakes, so a river knows the lake it runs into or out of */
  /* the space rule's islands (recipes.landscape.islands, keep entries with island true) split a river into two arms or bend it round them */
  /* the river field is made on every land, empty when the scene has none (no solved river: */
  const RIVERS = riverLand(Array.isArray(o.rivers) ? o.rivers : [], heightAt3, { sea: () => (SHR ? +o.shore.level : null), lakes: LAKES?.solved ?? [], islands: (o.keep ?? []).filter((q) => q.island), key: () => (baseKey ? stableHash(landKey() + padK() + canon([o.lakes ?? [], o.falls ?? [], o.eroded ?? [], o.shore ?? null])) : null) }), heightAtR = RIVERS.heightAt;   /* the key of the ground the rivers are solved on (the river cache, sea/river-land.js) */
  /* a building's pad holds its land against the layers after the brush too (the seabed, the coast, the falls, the lakes, the rivers may lower it there, never lift it over the floor; terrain/land-brush.js padClamp) */
  const heightAt = BRUSH?.padClamp ? (x, z) => BRUSH.padClamp(x, z, heightAtR(x, z)) : heightAtR;
  /* where the lakes, falls and rivers changed the land at a scale the 4 m ground lattice cannot carry (banks, berm, humps, the lip): 0 there, 1 elsewhere; the velvet shells read it (carpet.js env.shellKeep) */
  const shellKeep = !(LAKES.lakes.length || RIVERS.list.length) ? null : (x, z) => {
    const boxes = [...(LAKES?.solved ?? []).map((S) => S.box), ...(FALLS ? FALLS.solved.map((F) => F.box) : []), ...(RIVERS?.solved ?? []).map((S) => S.box)]; if (!boxes.some((b) => x > b.x0 - 5 && x < b.x1 + 5 && z > b.z0 - 5 && z < b.z1 + 5)) return 1;
    if (LAKES?.inLake(x, z, -4.5) || RIVERS?.inRiver(x, z, 4.5)) return 0;
    let d = 0; for (const [dx, dz] of [[0, 0], [-2.1, 0], [2.1, 0], [0, -2.1], [0, 2.1], [-4.2, 0], [4.2, 0], [0, -4.2], [0, 4.2], [-3, -3], [3, 3], [-3, 3], [3, -3]]) d = Math.max(d, Math.abs(heightAtR(x + dx, z + dz) - heightAt1(x + dx, z + dz)));
    const t = Math.min(1, Math.max(0, (d - 0.03) / 0.12)); return 1 - t * t * (3 - 2 * t);
  };
  if (LAKES) LAKES.shellKeep = shellKeep;
  /*
 * THE HEIGHT STORE. What heightAt answered is kept with the scene (the scene bake, kind hstore) under the land's fingerprint, so an open of a saved version asks the land nothing it was asked before:
 * the density field's grid, the wet mask, the lake and fall ground patches, the carpet land lookup and the ground re-fit all read heightAt. heightKey() is the fingerprint of the land AS IT NOW IS (the solvers' own lists, so an edit changes it);
 * every mutator of the land reports the box it changed (dirty), the points inside are stale at once and worked out again when asked. heightFresh is the land worked out, for checks.
 */
  let liveEroded = o.eroded ?? [];
  /* a range landform's eroded bake is laid on the land a moment AFTER the terrain is made (sea/lake-draw.js bakeTick -> brush.update), so the land of a saved open is its FINAL land: the key names the bake the record will get (brushBakeKey, a pure function of its strokes) */
  const finalLandKey = () => stableHash(baseKey + '|' + canon((BRUSH?.list ?? []).map((l) => [l.id, l.style, l.knobs ?? {}, l.strokes ?? [], l.bake?.key ?? (needsBake(l) ? brushBakeKey(l) : '')])) + canon(SB) + padK());
  const sigOf = (l) => canon([l.style, l.knobs ?? {}, l.strokes ?? [], l.bake?.key ?? '']), lastSig = new Map((BRUSH?.list ?? []).map((l) => [l.id, sigOf(l)]));   /* a landform put again exactly as it is (a villa's stamp at open) changes nothing */
  const pending = new Map(); for (const l of BRUSH?.list ?? []) if (needsBake(l) && !l.bake?.key) pending.set(l.id, brushBakeKey(l));
  const pendArea = (x, z) => { for (const l of BRUSH?.list ?? []) if (pending.has(l.id)) for (const q of l.strokes ?? []) for (const p of q.pts ?? []) { const L = Math.max(200, 3 * (q.r ?? q.size ?? 60)); if (Math.abs(p[0] - x) < L && Math.abs(p[1] - z) < L) return true; } return false; };
  const heightKey = () => (baseKey ? stableHash(finalLandKey() + '|' + canon([LAKES?.lakes ?? [], FALLS?.list ?? [], RIVERS?.list ?? [], liveEroded, (o.keep ?? []).map((q) => q?.island ?? null), o.shore ?? null, ...(joinWord(RIVERS?.list) ? [joinWord(RIVERS?.list).slice(0, 2)] : [])])) : null);
  const HS = baseKey && o.heightStore !== false ? createHeightStore({ fresh: heightAt, keyOf: heightKey, skipVerify: pending.size ? pendArea : null }) : null;
  /*
 * the store's second reading, for ANY point. A placement (Add, the carpet brush, a layered carpet, 118 creature copies) asks thousands of different points, each one the whole land stack
 * (landforms, seabed, shore, lakes): a 2.5 s freeze. heightAt now reads a proved bilinear grid (within 3 mm, edges exact) while the exact store is off (the page's default); heightFresh stays the land itself. o.heightGrid === false: off
 */
  const GRID = o.heightGrid !== false && !/[?&]heightgrid=0(&|$)/.test(globalThis.location?.search ?? '') && (BRUSH || LAKES || RIVERS || FALLS || SHR) ? createHeightGrid({ fresh: heightAt, budgetMs: typeof requestAnimationFrame === 'function' ? 4 : Infinity, log: /[?&]heightgridlog=1(&|$)/.test(globalThis.location?.search ?? ''), ...(o.heightGridOpts ?? {}) }) : null, gridWorth = () => !!((BRUSH?.entries?.length) || LAKES || RIVERS || FALLS || SHR);
  const GRID_DIRTY = (box, why) => { GRID?.dirty(box ?? null, why); };
  if (GRID || HS) for (const [obj, names] of [[BRUSH, ['update', 'segment', 'remove', 'setEroded']], [LAKES, ['update', 'remove', 'rebase']], [FALLS, ['update', 'remove']], [RIVERS, ['update', 'remove', 'rebase']]]) {
    if (obj) for (const nme of names) { const f0 = obj[nme]; if (typeof f0 !== 'function') continue;
      obj[nme] = function (...a) { const sig0 = nme === 'update' && obj === BRUSH && a[0] ? sigOf(a[0]) : null, same = sig0 !== null && lastSig.get(a[0].id) === sig0; if (nme === 'setEroded') liveEroded = Array.isArray(a[0]) ? a[0] : []; const r = f0.apply(this, a); if (r === null && nme === 'remove') return r;
        if (sig0 !== null) lastSig.set(a[0].id, sig0); else if (nme === 'remove' && obj === BRUSH) lastSig.delete(a[0]);
        if (same) return r;
        if (nme === 'rebase' && !a[0] && r && typeof r === 'object' && r.dirty === null) return r;   /* the lakes moved and there is no river to solve again: nothing else changed */
        let box = nme === 'rebase' && a[0] ? null : r && typeof r === 'object' ? r.dirty ?? null : null; if (box && SHR && obj === BRUSH) box = SHR.span(box);   /* a stroke moves the waterline: the coast tiles it forgets (the box padded by the band, whole tiles) are new land too. A rebase onto another ground (a function) is all of it; one without (the lakes moved) names its box */
        GRID_DIRTY(box, (obj === BRUSH ? 'brush' : obj === LAKES ? 'lakes' : obj === FALLS ? 'falls' : 'rivers') + '.' + nme);   /* a rebase puts the lakes on another ground (a Library landscape): the whole land is new */
        if (!HS) return r;
        if (nme === 'update' && obj === BRUSH && pending.size && a[0] && pending.get(a[0].id) === a[0].bake?.key) { pending.delete(a[0].id); if (HS.stats.fromBake > 0) return r; }   /* the bake the key named, laid on a store read from the version's bake: its heights are already the baked land */
        HS.dirty(box); return r; }; }
  }
  const HAT = (globalThis.__hAt ??= { n: 0 }), heightAtX = HS ? (x, z) => HS.get(x, z) : heightAt, heightAtC = GRID ? (x, z) => { HAT.n++; return !heightStoreIsOn() && gridWorth() ? GRID.get(x, z) : heightAtX(x, z); } : (x, z) => { HAT.n++; return heightAtX(x, z); };
  /* the fingerprint of everything heightAt returns (the base land, the painted landforms, the shore, the seabed, the lakes, falls and rivers): the name of a baked height grid in the land cache; null when the base land has no key (a plain land is worked out once per page) */
  const bakeKey = baseKey ? stableHash(landKey() + padK() + '|' + canon([o.lakes ?? [], o.falls ?? [], o.rivers ?? [], o.eroded ?? [], (o.keep ?? []).map((q) => q?.island ?? null), o.shore ?? null, ...(joinWord(o.rivers) ? [joinWord(o.rivers).slice(0, 2)] : [])])) : null;   /* j2, where rivers meet the join is left open */   /* the shore joins the key (a sea or shore knob changes the beach) */
  /*
 * an item that plans itself again (a district after a reload) reads the land under its OWN stamp: while globalThis.__landMute.id names a landform, heightAt is the land without it
 * (settlement.js sets it for the one read and clears it), worked out fresh and kept in no store
 */
  const MUTE = (globalThis.__landMute ??= { id: null }), heightAtM = BRUSH ? (x, z) => (MUTE.id === null ? heightAtC(x, z) : heightAt(x, z) + BRUSH.without(MUTE.id, x, z)) : heightAtC;
  return { heightAt: heightAtM, heightFresh: heightAt, heightKey, store: HS, bakeKey, shore: SHR, lakes: LAKES, brush: BRUSH, falls: FALLS, rivers: RIVERS, shellKeep, guideSource: () => ({ heightAt, water: (x, z) => LAKES.inLake(x, z, 0) || RIVERS.inRiver(x, z, 0), seaLevel: SHR ? +o.shore.level : null }), gradAt(x, z, e = 0.4) { return [(heightAtC(x + e, z) - heightAtC(x - e, z)) / (2 * e), (heightAtC(x, z + e) - heightAtC(x, z - e)) / (2 * e)]; }, heightGrid: GRID, params: { seed, amp, rise, r0, r1, edge, basins, vale: V, size: o.size ?? null, ...(SB ? { seabed: SB } : {}), ...(G ? { grid: { n: G.n, size: G.size } } : {}) } };
}

/** The default fill style: the numbers a hand-painted style (the recipe brush) overrides. */
/*
 * A LAND GRID SAMPLED: { n, size, hf } centred on the start (land-fit.js), bilinear, clamped at its edge; grid.near { n, size, hf } is a finer grid over the ground
 * round the start (a terrace's edge and the slope under it need a few metres, the land's own cells can be 18 m), blended back to the land over the outer eighth of its half-size.
 * The one sampler for the scene's terrain (rollingTerrain), the settlement (arrange.js terrainOf) and the land's checks (land-fit.js gridWorld), so a house stands where the ground is drawn.
 */
export function gridSampler(g) {
  const bil = (G) => { const n = G.n, hf = G.hf, gh = G.size / 2, gs = (n - 1) / G.size; return (x, z) => { const fx = Math.min(Math.max((x + gh) * gs, 0), n - 1.001), fz = Math.min(Math.max((z + gh) * gs, 0), n - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * n + i; return (hf[k] * (1 - u) + hf[k + 1] * u) * (1 - v) + (hf[k + n] * (1 - u) + hf[k + n + 1] * u) * v; }; };
  const coarse = bil(g), N = g.near?.hf && g.near.hf.length === g.near.n * g.near.n ? g.near : null; if (!N) return coarse;
  const fine = bil(N), nh = N.size / 2;
  return (x, z) => { const t = Math.max(Math.abs(x), Math.abs(z)) / nh; if (t >= 0.985) return coarse(x, z); const w = 1 - sstep(0.875, 0.985, t); return w >= 1 ? fine(x, z) : fine(x, z) * w + coarse(x, z) * (1 - w); };
}

/*
 * THE SEA'S LEVEL for a version's recipes.sea: the level it carries when the sea stands on the version's own land (a grid: the photo route's land, the sea at 0) or a non-zero one; else the low quarter of
 * the ground round the start (the catalogue's sea on a rolling terrain).
 */
export function seaLevelOf(sea, heightAt, centre = [0, 0]) {
  if (!sea) return null;
  if (Number.isFinite(+sea.level) && sea.level !== null && (+sea.level !== 0 || sea.grid)) return +sea.level;
  const hs = []; for (let j = -12; j <= 12; j++) for (let i = -12; i <= 12; i++) { const h = heightAt(centre[0] + i * 12, centre[1] + j * 12); if (Number.isFinite(h)) hs.push(h); }
  hs.sort((a, b) => a - b); return +(hs[Math.floor(hs.length * 0.25)] ?? 0).toFixed(2);
}
/*
 * NOTHING IN THE SEA: the scatter's mask. recipes: the version's recipes (sea, coast); heightAt: the scene's ground.
 * wet(x, z) is true where the sea covers the ground (at or under the level, plus a margin for the waves' run-up) and along the coast's own line (its quays, beaches and rocks, within o.coast m).
 * -> { level, wet(x, z), coastPts } or null when the version has no sea and no coast. Trees, flora, grass, flowers, families and ground life skip wet points.
 */
export function seaMask(recipes, heightAt, o = {}) {
  const R = recipes ?? {}, sea = R.sea?.on === false ? null : R.sea, rc = R.coast ?? null;
  const level = sea ? seaLevelOf(sea, heightAt, o.centre ?? [0, 0]) : rc ? (Number.isFinite(+rc.level) ? +rc.level : 0) : null; if (level == null) return null;
  const margin = o.margin ?? 0.5, reach = o.coast ?? 3, cell = 8, pts = new Map(), key = (i, j) => i * 73856093 ^ j * 19349663;
  const lines = rc ? (rc.format === 'route-coast/1' ? (rc.parts ?? []).map((p) => p.coastline) : [rc.coastline ?? (rc.line ?? []).map((q) => [q.x, q.z])]) : [];
  let nPts = 0; for (const L of lines) for (let i = 0; i < (L?.length ?? 0); i++) { const a = L[i], b = L[i + 1] ?? a, n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2));
    for (let k = 0; k < n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n, kk = key(Math.floor(x / cell), Math.floor(z / cell)); (pts.get(kk) ?? pts.set(kk, []).get(kk)).push(x, z); nPts++; } }
  const onCoast = (x, z) => { if (!nPts) return false; const ci = Math.floor(x / cell), cj = Math.floor(z / cell); for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) { const P = pts.get(key(i, j)); if (P) for (let k = 0; k < P.length; k += 2) if (Math.hypot(P[k] - x, P[k + 1] - z) < reach) return true; } return false; };
  return { level, margin, coastPts: nPts, wet: (x, z) => heightAt(x, z) <= level + margin || onCoast(x, z) };
}

/*
 * NOTHING GROWS THROUGH A BUILDING: the footprints of a version's built adds (houses, components: x, z, r) as a mask,
 * inside(x, z) true within r + pad of one. -> { n, inside } or null when there are none
 */
export function builtMask(items = [], pad = 0.8) {
  const cell = 12, grid = new Map(), key = (i, j) => i * 73856093 ^ j * 19349663; let n = 0, rMax = 0;
  for (const a of items) { if (!/^(buildings|components)$/.test(a?.family ?? '') || !Number.isFinite(a.x) || !Number.isFinite(a.z)) continue; const r = (Number.isFinite(a.r) ? a.r : 4) + pad; rMax = Math.max(rMax, r); const k = key(Math.floor(a.x / cell), Math.floor(a.z / cell)); (grid.get(k) ?? grid.set(k, []).get(k)).push(a.x, a.z, r); n++; }
  if (!n) return null; const reach = Math.ceil(rMax / cell);
  return { n, inside: (x, z) => { const ci = Math.floor(x / cell), cj = Math.floor(z / cell); for (let i = ci - reach; i <= ci + reach; i++) for (let j = cj - reach; j <= cj + reach; j++) { const P = grid.get(key(i, j)); if (P) for (let k = 0; k < P.length; k += 3) if (Math.hypot(P[k] - x, P[k + 1] - z) < P[k + 2]) return true; } return false; } };
}

export const DEFAULT_FILL_STYLE = { skirts: { minH: 0.9, hMin: 0.15, hMax: 0.35, perMetre: 1.9, face: 0.6, maxPer: 16 }, gaps: { reach: [5, 235] } };

/** Footprint radius used to keep things apart (a clump's `h` is its radius). */
const GAPR = { 'giant-tower': 0.11, 'tower-wave': 0.16, 'tower-fan': 0.14, 'tower-ghost': 0.11, 'tower-stub': 0.26, 'tree-on-top': 0.11, 'rock-outcrop': 0.75, cliff: 0.9, fern: 0.55, 'fern-tree': 0.4, 'moss-bubble': 1 };   // the gap classes' footprints (scene-map.js GAP_CLASSES)
const radiusOf = (cls, h) => (GAPR[cls] != null ? GAPR[cls] * h : cls === 'clump' ? h : cls === 'tree' || cls === 'tree-far' ? 0.12 * h : cls === 'bulb' ? 0.4 * h : cls === 'mound' ? h : 0.3 * h);

/*
 * o: { anchors: [{ id, cls, x, z, h }], classes: { small: { size: [a, b] }, tree: { size }, clump: { size }, bulb?: { size } }, terrain, camera: { x, z }, seed, q (density, 1 = desktop, 0.25 = phone),
 * counts?: { tuck, mid, band } (overrides), reach?: { mid: 75, band: [75, 240] }, style?: { skirts, gaps, cap } }
 * style.cap { h, angle }: no grown member (clump, small, tuft, tendril, mound) stands taller than h metres, nor, far off, taller than
 * the angle (degrees) it spans from the camera; a tall tendril under the cap is a tendril. Without a cap nothing changes (the same random draws).
 * Returns { items: [{ id, cls, x, z, h, layer }], stats }.
 */
export function fillScene(o) {
  const rng = mulberry((o.seed ?? 1) * 7919 + 3), q = o.q ?? 1, cam = o.camera ?? { x: 0, z: 0 }, T = o.terrain, S = o.classes ?? {}, size = (c, k = 0.5) => { const [a, b] = S[c]?.size ?? [1, 2]; return a + (b - a) * k; };
  const anchors = (o.anchors ?? []).map((a) => ({ ...a, r: radiusOf(a.cls, a.h) })), items = [], cell = 6, grid = new Map(), key = (i, j) => i * 73856093 ^ j * 19349663;
  const reg = (x, z, r) => { const k = key(Math.floor(x / cell), Math.floor(z / cell)); (grid.get(k) ?? grid.set(k, []).get(k)).push({ x, z, r }); };
  for (const a of anchors) reg(a.x, a.z, a.r);
  const free = (x, z, r) => { for (let i = Math.floor((x - r - 4) / cell); i <= Math.floor((x + r + 4) / cell); i++) for (let j = Math.floor((z - r - 4) / cell); j <= Math.floor((z + r + 4) / cell); j++) for (const a of grid.get(key(i, j)) ?? []) if (Math.hypot(a.x - x, a.z - z) < (a.r + r) * 0.85) return false; return true; };
  const CAP = o.style?.cap ?? null, GROWN = /^(clump|small|tuft|tendril|mound)/, capAt = CAP ? (x, z) => Math.max(CAP.h ?? 0.3, Math.hypot(x - cam.x, z - cam.z) * Math.tan(((CAP.angle ?? 0.25) * Math.PI) / 180)) : null;
  const put = (cls, x, z, h0, layer) => { const h = capAt && GROWN.test(cls) ? Math.min(h0, capAt(x, z)) : h0, r = radiusOf(cls, h); if (!free(x, z, r)) return false; reg(x, z, r); items.push({ id: `fill-${layer}-${items.length}`, cls, x, z, h, layer }); return true; };
  const dist = (x, z) => Math.hypot(x - cam.x, z - cam.z), stat = { tuck: 0, mid: 0, band: 0 };
  const pickCls = (w) => { let t = rng() * Object.values(w).reduce((s, v) => s + v, 0); for (const [c, v] of Object.entries(w)) { t -= v; if (t <= 0) return c; } return Object.keys(w)[0]; };
  // the size of a class member: its manifest range, a gradient with distance (far things are bigger so they still fill the view), most of them smallish
  const sizeFor = (cls, d, k = rng() * rng()) => { const g = 1 + 1.1 * sstep(40, 210, d); return (cls === 'clump' ? size('clump', 0.3 + 0.7 * k) : size(cls, k * 0.8 + 0.1)) * (cls === 'clump' ? 1 : g); };

  // ---- tuck: tufts, small cones and bulbs at the base of every big object near the camera
  for (const a of anchors) { if (a.h < 1.2 || dist(a.x, a.z) > 24) continue; const n = Math.round((4 + 4 * rng()) * Math.min(1, q + 0.3));
    for (let k = 0; k < n; k++) { const ang = rng() * Math.PI * 2, rr = a.r * (1.1 + 1.4 * rng()) + 0.2, cls = pickCls({ clump: 0.55, small: 0.3, bulb: 0.15 }), h = cls === 'clump' ? size('clump', 0.25 + 0.6 * rng()) : size(cls, 0.0) * (0.35 + 0.45 * rng());
      if (put(cls, a.x + Math.cos(ang) * rr, a.z + Math.sin(ang) * rr, h, 'tuck')) stat.tuck++; } }

  // ---- mid: clusters round the anchors (more near heroes and big things) and round a few free seeds, children Gaussian about their parent
  { const reach = o.reach?.mid ?? 75, parents = anchors.filter((a) => dist(a.x, a.z) < reach).map((a) => ({ x: a.x, z: a.z, w: a.cls === 'hero' || a.cls === 'hero-lying' ? 3.2 : a.cls === 'tree' ? 1.2 : 1.6, s: 1.5 + 2.4 * a.r }));
    const seeds = Math.round((o.counts?.seeds ?? 60) * q); for (let i = 0; i < seeds; i++) { const a = rng() < 0.4 ? -Math.PI / 2 + (rng() - 0.5) * 2.6 : rng() * Math.PI * 2, r = 6 + (reach - 6) * (rng() < 0.4 ? Math.pow(rng(), 0.8) : Math.sqrt(rng())); parents.push({ x: cam.x + Math.cos(a) * r, z: cam.z + Math.sin(a) * r, w: 1, s: 3 + 3 * rng() }); }
    const lam = (o.counts?.lambda ?? 5) * q + 0.6; for (const p of parents) { const n = Math.max(0, Math.round(lam * p.w * (0.5 + rng()))); const gauss = () => (rng() + rng() + rng() - 1.5) * 1.6;
      for (let k = 0; k < n; k++) { const x = p.x + gauss() * p.s, z = p.z + gauss() * p.s, d = dist(x, z); if (d > reach) continue; const cls = pickCls({ small: 0.34, clump: 0.58, bulb: 0.08 }); if (put(cls, x, z, sizeFor(cls, d), 'mid')) stat.mid++; } } }

  // ---- band: clusters, not rows. A thin-and-thick density field (low-frequency noise) decides where groves stand; each grove has a theme (mostly cones, mostly trees, mixed with mounds and bulbs), its own size factor and
  // spread, its members are log-normally sized (so scale varies a lot) and dart-thrown against everything already placed; a thin uniform scatter keeps the gaps from being empty.
  { const [b0, b1] = o.reach?.band ?? [70, 240], want = Math.round((o.counts?.band ?? 520) * q), nz = noise2((o.seed ?? 1) * 31 + 5), dens = (x, z) => Math.min(1, Math.max(0.05, 0.1 + 1.25 * (nz(x / 46, z / 46) * 0.7 + nz(x / 17 + 9, z / 17) * 0.3 - 0.3)));
    const THEMES = [{ small: 0.72, 'tree-far': 0.1, clump: 0.12, bulb: 0.06 }, { 'tree-far': 0.62, small: 0.3, clump: 0.08 }, { small: 0.45, 'tree-far': 0.3, clump: 0.2, bulb: 0.05 }, { small: 0.9, bulb: 0.1 }], gauss = () => (rng() + rng() + rng() - 1.5) * 1.6, logn = (s) => Math.exp(gauss() * s);
    let n = 0; const sizeOf = (cls, r, sc) => { const g = (1.4 + 2 * sstep(70, 240, r)) * sc;
      if (cls === 'tree-far') return Math.min(26, size('tree', 0.1 + 0.8 * rng()) * (0.7 + 0.5 * sstep(70, 240, r)) * sc * logn(0.22)); if (cls === 'clump') return Math.min(1.5, size('clump', 0.5 + 0.5 * rng()) * 2.4 * sc * logn(0.3));
      if (cls === 'bulb') return size('bulb', rng()) * g * 0.8; return Math.min(9, Math.max(0.6, size('small', 0.25 + 0.7 * rng()) * g * logn(0.38))); };
    const place = (x, z, cls, sc) => { const r = Math.hypot(x - cam.x, z - cam.z); if (r < b0 || r > b1 || rng() > dens(x, z) + 0.12) return false; if (cls === 'clump' && r > 125) cls = 'small'; return put(cls === 'bulb' && r > 150 ? 'small' : cls, x, z, sizeOf(cls, r, sc), 'band'); };
    for (let guard = 0; n < want * 0.86 && guard < want * 6; guard++) {                                            // groves
      const a = rng() < 0.42 ? -Math.PI / 2 + (rng() - 0.5) * 2.9 : rng() * Math.PI * 2, r = b0 + (b1 - b0) * Math.pow(rng(), 0.85), cx = cam.x + Math.cos(a) * r, cz = cam.z + Math.sin(a) * r; if (rng() > dens(cx, cz)) continue;
      const theme = THEMES[Math.floor(rng() * THEMES.length)], sc = logn(0.32), spread = 5 + 14 * rng(), k = Math.round((4 + 12 * rng()) * dens(cx, cz) + 1);
      for (let i = 0; i < k && n < want; i++) if (place(cx + gauss() * spread, cz + gauss() * spread, pickCls(theme), sc)) n++; }
    for (let t = 0; t < want * 3 && n < want; t++) { const a = rng() * Math.PI * 2, r = b0 + (b1 - b0) * Math.sqrt(rng()); if (place(cam.x + Math.cos(a) * r, cam.z + Math.sin(a) * r, pickCls({ small: 0.6, 'tree-far': 0.4 }), logn(0.3))) n++; }
    stat.band = n; }
  // ---- skirts: every object above a size gets a ring of tall grass, tendrils and moss mounds round its base, 15 to 35 % of its height, denser on the side that faces the camera, so no ground-contact line shows
  const SK = { minH: 0.9, hMin: 0.2, hMax: 0.45, perMetre: 3.0, face: 0.5, maxPer: 22, budget: Math.round((o.counts?.skirts ?? 2600) * q), mix: { tendril: 0.38, 'tendril-tall': 0.08, tuft: 0.4, clump: 0.14 }, ...(o.style?.skirts ?? {}) };
  const tuftCls = (h) => 'tuft-' + (h < 0.7 ? 0 : h < 1.25 ? 1 : h < 2.2 ? 2 : 3), baseR = (a) => (GAPR[a.cls] != null ? GAPR[a.cls] * a.h + 0.8 : a.cls === 'hero-lying' ? 0.5 * a.h : a.cls === 'hero' ? 0.27 * a.h : a.cls === 'bulb' ? 0.4 * a.h : a.cls === 'tree' || a.cls === 'tree-far' ? 0.05 * a.h + 0.35 : 0.3 * a.h);
  const objects = anchors.map((a) => ({ x: a.x, z: a.z, h: a.h, cls: a.cls })).concat(items.filter((i) => i.cls !== 'clump' && i.cls !== 'tendril' && !i.cls.startsWith('tuft')).map((i) => ({ x: i.x, z: i.z, h: i.h, cls: i.cls })));
  objects.sort((p, r) => dist(p.x, p.z) - dist(r.x, r.z)); stat.skirts = 0; stat.gaps = 0;
  const growth = (cls, ht, x, z, layer) => { let h = cls === 'clump' ? ht * 0.7 : cls === 'tendril-tall' ? Math.min(4.6, Math.max(2, ht * (1.5 + 1.2 * rng()))) : ht; if (capAt) { const m = capAt(x, z); if (h > m) { h = m; if (cls === 'tendril-tall') cls = 'tendril'; } } const c = cls === 'tuft' ? tuftCls(h) : cls; items.push({ id: 'fill-' + layer + '-' + items.length, cls: c, x, z, h, layer }); };
  for (const ob of objects) { if (ob.h < SK.minH || stat.skirts >= SK.budget) continue; const d = dist(ob.x, ob.z), far = d < 50 ? 1 : d < 130 ? 0.6 : 0.38, R = baseR(ob), n = Math.min(SK.maxPer, Math.max(3, Math.round(2 * Math.PI * R * SK.perMetre * far * Math.min(1, q + 0.25))));
    const toCam = Math.atan2(cam.z - ob.z, cam.x - ob.x), off = rng() * Math.PI * 2;
    for (let k = 0; k < n; k++) { const ang = off + (k / n) * Math.PI * 2 + (rng() - 0.5) * 0.5, facing = 0.5 + 0.5 * Math.cos(ang - toCam); if (rng() > 1 - SK.face + SK.face * facing + 0.15) continue;
      const rr = R * (0.95 + 0.7 * rng()), ht = Math.min(3.4, Math.max(0.28, ob.h * (SK.hMin + (SK.hMax - SK.hMin) * rng()) * (0.75 + 0.5 * rng()))), cls = pickCls(SK.mix);
      growth(cls, ht, ob.x + Math.cos(ang) * rr, ob.z + Math.sin(ang) * rr, 'skirt'); stat.skirts++; } }
  // ---- gaps: tall grass and tendril clumps between the objects at every range (the height ladder: moss, mounds, then these at waist to shoulder, then the anemones and trees), larger with distance so the far field is one dense mass
  { const GP = { count: Math.round((o.counts?.gaps ?? 1500) * q), reach: [5, 235], ...(o.style?.gaps ?? {}) }, nz = noise2((o.seed ?? 1) * 17 + 3); let n = 0;
    for (let t = 0; t < GP.count * 5 && n < GP.count; t++) { const a = rng() < 0.45 ? -Math.PI / 2 + (rng() - 0.5) * 2.9 : rng() * Math.PI * 2, r = GP.reach[0] + (GP.reach[1] - GP.reach[0]) * Math.pow(rng(), 1.1), x = cam.x + Math.cos(a) * r, z = cam.z + Math.sin(a) * r; if (rng() > 0.25 + 0.75 * nz(x / 30, z / 30)) continue;
      const base = r < 25 ? 0.5 + 0.9 * rng() : r < 80 ? 0.8 + 1.4 * rng() : 1.3 + 2.1 * rng(); growth(pickCls({ tendril: 0.4, 'tendril-tall': 0.12, tuft: 0.48 }), base * (0.8 + 0.4 * rng()), x, z, 'gap'); n++; } stat.gaps = n; }
  void T;
  return { items, stats: stat };
}
