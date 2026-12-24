// @part job: the meshlet culling's buffers made once at a fixed size, then reused in place
/*
 * culling-cap.js. three r187's MeshletDrawingPipeline keeps one MeshletCulling per render list (the scene, each shadow map,
 * each look view) and makes ALL its buffers again on every rebuild: a culling grown 1.5x when a batch outgrows it, a geometry pool that changed (every new crown, every compaction), a shrink after the
 * first counter read. Each allocate() is five CPU arrays the page keeps (world matrices with history, bounds, levels, records, the chunk table) plus one shared ArrayBuffer of zeros the size of the
 * largest GPU-only buffer (visibility: copies x finest clusters, 4 B), and three disposes and remakes every GPU buffer. With the tree count swinging as the eye moves, that is garbage of hundreds of
 * MB a swing.
 * Here, on one pipeline (capCulling(pipe)):
 * 1. LEVELS. _getCullingCapacity answers one of three fixed sizes (the near cap / 16, / 4, the cap: NEAR_CAP's trees in NEAR_CAP's variants at their finest clusters, sized by r187's own
 * function with the batch headroom and a queue budget of NEAR_CAP.seen of those clusters, r187's measured budget shape), the smallest that holds what r187 asked; past the cap, the cap
 * a field over it the cap x 1.5^n step above what r187 asked (fixed steps: the next swing fits). Held to 85 % of a storage binding, as cullingNet.
 * 2. IN PLACE. MeshletCulling.resize(capacity) with a capacity its buffers already hold keeps them: the CPU arrays are zeroed and sent whole (what a new culling would upload), the GPU-only
 * buffers stay (each frame writes them before reading; visibility only seeds the occlusion's first phase), only the counters are made new (8 B a batch) so a counter read from before the
 * resize is dropped as r187 drops it (record.culling.countersAttribute changed). So a culling never shrinks, and a swing inside its level allocates nothing.
 * 3. NO BIG UPLOAD (the S13 review of S0, low; GPU-RESETS rule 1): the culling class's allocate() makes its zero views empty on the card (meshlet-cache.js gpuZeroCulling, forced on here):
 * WebGPU zero-fills a new buffer, three finds the buffer and writes nothing. The class is only reachable from its first culling, so until then the pipeline answers r187's own size
 * (the page's first culling uploads what it would today, never a level's 110 to 130 MB).
 * window.__cullCap { on, allocs, inPlace, levels, heldMB(), gpuMB() }; both count as near rows in the page's MB ledger (window.__mbLedger, mb-ledger.js); ?cullcap=0 is r187's own sizing. Pure maths exported for node: levelsOf, levelOf, fits, cullingBytes.
 */
import { gpuZeroCulling, zeroOnCard } from './meshlet-cache.js';
import { PAGE_LEDGER } from './mb-ledger.js';
export const CAP_KEYS = ['batches', 'objects', 'data', 'queue', 'clusters', 'visibility', 'chunks', 'geometries'];
/*
 * a level is chosen on the BYTE keys only; batches, geometries and chunks (a few bytes each) are what the list needs, or the level's when more. Chosen on
 * all eight, a list of 25 small batches (4 to 20 MB by r187's own sizing) took the top level (96 batches) at 264 MB, and each shadow map 134 MB, on every page
 */
export const BYTE_KEYS = ['objects', 'data', 'queue', 'clusters', 'visibility'], COUNT_KEYS = ['batches', 'chunks', 'geometries'];
/* the near band's cap: at most 20 k near trees, the variant library's 48 variants, a crown's finest clusters (64 triangles a cluster) */
export const NEAR_CAP = { trees: 20000, variants: 48, maxChunks: 512, grow: 2, seen: 0.15 };
export const PAST_GROWTH = 1.5;
/** past the cap a field takes the next step of the cap x 1.5^n over it: fixed steps, so a swing inside one step keeps its buffers */
export const stepOver = (v, top) => { if (!(top > 0)) return Math.ceil(v * PAST_GROWTH); let x = top; while (x < v) x = Math.ceil(x * PAST_GROWTH); return x; };
const BYTES = { objects: 16, data: 128, dataShadow: 64, queue: 16, clusters: 4, visibility: 4 };
const CPU_KEYS = [['worldArray', 'worldAttribute'], ['boundsArray', 'boundsAttribute'], ['levelArray', 'levelAttribute'], ['recordArray', 'recordAttribute'], ['chunkArray', 'chunkAttribute']];
const off = () => /[?&]cullcap=0(&|$)/.test(globalThis.location?.search ?? '');
export const CULL_CAP = (globalThis.__cullCap ??= { on: !off(), allocs: 0, inPlace: 0, levelled: 0, past: 0, levels: null, live: new Set(), heldMB: () => 0 });
CULL_CAP.cells ??= false; CULL_CAP.epoch ??= 0; CULL_CAP.lowEpoch ??= 0; CULL_CAP.floored ??= 0; CULL_CAP.reopened ??= 0; CULL_CAP.lowered ??= 0; CULL_CAP.pastBy ??= {};
/** a fits b: every field of a at most b's */
export const fits = (a, b) => !!a && !!b && CAP_KEYS.every((k) => (a[k] ?? 0) <= (b[k] ?? 0));
/** a level holds need's bytes (the level is chosen on these) */
export const fitsBytes = (a, b) => !!a && !!b && BYTE_KEYS.every((k) => (a[k] ?? 0) <= (b[k] ?? 0));
/** the cap levels and resizes in place only while a producer that needs it stands (the carpet cells: cellsCap(true) at their open, false when they go); otherwise every list is r187's own sizing
 *  (the review's HIGH: until a run with cells off matches the old numbers) */
export function cellsCap(on) { const was = CULL_CAP.cells; CULL_CAP.cells = !!on; if (was && !on) { CULL_CAP.epoch++; CULL_CAP.lowEpoch++; } return was !== CULL_CAP.cells; }   /* off: each list made again at r187's own size at its next draw */
const active = () => CULL_CAP.on && CULL_CAP.cells;
/** the three levels for one kind of list (shadow or not, occlusion or not), from r187's own _getCullingCapacity (getCC) on the near cap's entries */
export function levelsOf(getCC, { occlusion = true, shadow = false, cap = NEAR_CAP, cut = true } = {}) {
  return [16, 4, 1].map((div) => {
    const trees = Math.ceil(cap.trees / div), v = Math.max(1, Math.min(cap.variants, Math.ceil(cap.variants / Math.sqrt(div)))), per = Math.ceil(trees / v);
    const entries = Array.from({ length: v }, (_, i) => { const cl = { chunkCount: cap.maxChunks, key: 'near-cap-' + i }; return { count: per, maxChunks: cap.maxChunks, source: null, batch: null, farMaterial: null, queueBudget: Math.ceil(per * cap.grow * cap.maxChunks * cap.seen * 1.5), objectClusters: [cl], clusters: cl }; });
    const caps = entries.map(() => Math.ceil((per * cap.grow) / 64) * 64);
    const c = getCC(entries, caps, occlusion, shadow, 0); return cut ? levelCut(c, shadow) : c;
  });
}
/*
 * gb-stall-18: every level buffer under 64 MB. At the near cap's 22,282 trees in 108 variants the top level's clusters buffer alone was
 * 142 MB; a level now stops each byte key at LEVEL_MAX_BYTES, and a list that needs more takes r187's own need past the top (levelOf), as before (member-cull-test 1)
 */
export const LEVEL_MAX_BYTES = 64 * 1048576;
function levelCut(c, shadow) { if (!c) return c; for (const k of BYTE_KEYS) { const b = k === 'data' && shadow ? BYTES.dataShadow : BYTES[k], top = Math.floor(LEVEL_MAX_BYTES / b); if ((c[k] | 0) > top) c[k] = top; } return c; }
/** the capacity to make: the smallest level holding need, else need itself (past the cap); every field held to 85 % of the binding (maxBinding bytes, 0 = no limit) */
export function levelOf(need, levels, { shadow = false, maxBinding = 0 } = {}) {
  /*
 * a SMALL list (r187's own bytes at most the first level's) keeps r187's own size: what it costs today, with cells on or off. A bigger one takes the smallest level
 * holding its BYTE keys (objects, data, queue, clusters, visibility), past the top the top x 1.5^n step a key; the counts (batches, chunks, geometries: a few bytes each) the level's, or the list's
 * when more. Chosen on all eight keys, a list of 25 small batches (4 to 20 MB by r187's sizing) took the top level for its 96 batches: 264 MB, each shadow map 134 MB
 */
  if (!levels.length || listBytes(need, shadow) <= listBytes(levels[0], shadow)) return clampBinding({ ...need }, need, shadow, maxBinding, false);
  let out = null; for (const L of levels) if (fitsBytes(need, L)) { out = { ...L }; break; }
  const past = !out; if (past) { const top = levels[levels.length - 1]; out = { ...need }; for (const k of BYTE_KEYS) out[k] = (need[k] ?? 0) > (top[k] ?? 0) ? stepOver(need[k], top[k]) : Math.max(need[k] ?? 0, top[k] ?? 0); }
  for (const k of COUNT_KEYS) out[k] = Math.max(need[k] ?? 0, out[k] ?? 0);
  return clampBinding(out, need, shadow, maxBinding, past);
}
/** a capacity's buffer bytes on the card (the byte keys) */
export const listBytes = (c, shadow = false) => (c.objects | 0) * BYTES.objects + (c.data | 0) * (shadow ? BYTES.dataShadow : BYTES.data) + (c.queue | 0) * BYTES.queue + (c.clusters | 0) * BYTES.clusters + (c.visibility | 0) * BYTES.visibility;
function clampBinding(out, need, shadow, maxBinding, past) {
  if (maxBinding > 0) { const line = Math.floor(maxBinding * 0.85); for (const [k, b] of [['objects', BYTES.objects], ['data', shadow ? BYTES.dataShadow : BYTES.data], ['queue', BYTES.queue], ['clusters', BYTES.clusters], ['visibility', BYTES.visibility]]) out[k] = Math.max(need[k] ?? 0, Math.min(out[k], Math.floor(line / b))); }
  return { cap: out, past };
}
/** what allocate() makes for a capacity, in bytes: cpu (kept by the page), zeros (one shared buffer, gone once leanCulling swapped its views) (r187 1333-1345) */
export function cullingBytes(cap, { shadow = false, BATCH_STRIDE = 3, GEOMETRY_STRIDE = 8 } = {}) {
  const d = cap.data | 0, hist = shadow ? 1 : 2;
  const cpu = (d * 16 * hist + d * 4 + d * 8 + (cap.objects | 0) * 4 + ((cap.chunks | 0) * 8 + (cap.batches | 0) * BATCH_STRIDE * 4 + (cap.geometries | 0) * GEOMETRY_STRIDE * 4)) * 4;
  const zeros = Math.max(d * 16, (cap.queue | 0) * 4, cap.clusters | 0, cap.visibility | 0, (cap.batches | 0) * 16 + 2) * 4;
  return { cpu, zeros };
}
/* every draw of a culling's batches that points at an old indirect args attribute points at the new one, same offset -> how many moved */
export function repoint(c, old, fresh) { let n = 0; for (const b of c?.batches ?? []) for (const g of b?.indirectGeometries ?? []) { const geo = g?.geometry; if (geo && geo.indirect === old) { geo.setIndirect ? geo.setIndirect(fresh, geo.indirectOffset ?? 0) : (geo.indirect = fresh); n++; } } return n; }
/** resize kept in place: the culling's own buffers, its CPU arrays zeroed and sent whole, new counters; the rest is r187's resize() after allocate() (1397-1409) */
export function resizeInPlace(c) {
  for (const [ak, tk] of CPU_KEYS) { const a = c[ak], t = c[tk]; if (a?.fill) a.fill(0); if (t) { t.clearUpdateRanges?.(); t.needsUpdate = true; } }
  /*
 * the counters and the indirect draw args made new, zeros as r187's allocate() gives them (8 B and 64 B a batch): a batch re-added after the resize points its
 * draws at the new args (r187 relocate: setIndirect(culling.argsAttribute)), so no draw reads a count left from before the resize
 */
  for (const key of ['countersAttribute', 'argsAttribute']) {
    const old = c[key]; if (!old || typeof old.constructor !== 'function' || !(old.count > 0)) continue;   /* its length from count x itemSize: leanCulling answers a 4-element array for a view already on the card */
    const fresh = new old.constructor(new Uint32Array(old.count * (old.itemSize ?? 1)), old.itemSize ?? 1);
    if (c.bufferNodes !== undefined) for (const [node, k] of c.bufferNodes) if (k === key) { node.value = fresh; node.bufferCount = fresh.count; }
    c[key] = fresh; const at = c.attributes?.indexOf?.(old) ?? -1; if (at >= 0) c.attributes[at] = fresh; else c.attributes?.push?.(fresh);
    if (key === 'argsAttribute') CULL_CAP.repointed = (CULL_CAP.repointed ?? 0) + repoint(c, old, fresh);   /* no draw is left on the old args. A batch that is not added again (relocate false) kept them, and three would make them again from an array that is no longer the args; now every geometry of this culling's batches points at the new ones (zeros: no draw until its batch relocates) */
    old.dispose?.();
    if (key === 'countersAttribute' && c.computeReset) c.computeReset.count = fresh.count;
  }
  c.objectEnd = 0; c.dataEnd = 0; c.queueEnd = 0; c.visibilityEnd = 0; c.chunkEnd = 0; c.batchEnd = 0; c.geometryEnd = 0; c.geometryIndices = new WeakMap(); c.batches.length = 0;
  c.updateCounts?.();
}
/** patches one MeshletCulling class: resize keeps the buffers when they hold the capacity asked (once per class) */
export function inPlaceResize(Culling) {
  const P = Culling?.prototype; if (!P || P.__capResize || typeof P.resize !== 'function') return false;
  const orig = P.resize; P.__capResize = true;
  P.resize = function (capacity) {
    const low = (this.__lowEpoch ?? CULL_CAP.lowEpoch) !== CULL_CAP.lowEpoch; this.__lowEpoch = CULL_CAP.lowEpoch;   /* the cap put back down (resetNearCap): one real resize to the smaller level frees the library's buffers */
    if (active() && !low && fits(capacity, this.capacity) && Array.isArray(this.batches) && this.worldArray) { resizeInPlace(this); if (!(this.capacity.__line > 0) && capacity?.__line > 0) { this.capacity.__line = capacity.__line; this.capacity.__want = capacity.__want; } CULL_CAP.inPlace++; return; }   /* review: in place the capacity object stays, so its list line (submit-line.js __line) stays; a culling made before the line takes the new one */
    if (low) CULL_CAP.lowered++; CULL_CAP.allocs++; const r = orig.call(this, capacity); try { CULL_CAP.zeroHook?.(this); } catch { /* its zeros upload as before */ } return r;   /* a real reallocation's zero views emptied on the card at once, before the draw that follows uploads them whole */
  };
  return true;
}
/** the CPU bytes the page holds in every live culling of capped pipelines (a WeakRef a culling, dropped when collected) */
function heldMB() { let b = 0; for (const r of [...CULL_CAP.live]) { const c = r.deref(); if (!c) { CULL_CAP.live.delete(r); continue; } for (const [ak] of CPU_KEYS) b += c[ak]?.byteLength ?? 0; } return +(b / 1048576).toFixed(1); }
/** the GPU bytes of every live culling: the five buffers the CPU fills, and the GPU-only ones (mvp 64 B a copy, the queue 16 B an item, cluster owners and visibility 4 B) */
function gpuMB() { let b = 0; for (const r of [...CULL_CAP.live]) { const c = r.deref(); if (!c?.capacity) continue; const k = c.capacity; for (const [ak] of CPU_KEYS) b += c[ak]?.byteLength ?? 0; b += (k.data | 0) * 64 + (k.queue | 0) * 16 + (k.clusters | 0) * 4 + (c.occlusion ? (k.visibility | 0) * 4 : 0); } return +(b / 1048576).toFixed(1); }
CULL_CAP.heldMB = heldMB; CULL_CAP.gpuMB = gpuMB;
if (!CULL_CAP.ledgered) { CULL_CAP.ledgered = true; PAGE_LEDGER.owner('cull', () => ({ heapMB: heldMB(), gpuMB: gpuMB() })); }   /* its own owner 'cull' (gpu.cull, the device's cull.mb), outside the cells' near budget, so the cells' hold reads only their own owners. Before: S1: the near rows' budget counts the culling arrays (mb-ledger.js) */
/*
 * setNearCap({ trees, variants }) the near cap's batches and trees RAISED to what a producer knows at its open (the carpet cells: every library variant's solid kind, primed); every level is worked
 * out again at the next need. Never lowered by it (the rest of the page's meshlet objects share the cullings); resetNearCap() puts the defaults back when the producer goes.
 * the cullings grew 1,276 -> 1,885 -> 2,185 MB in laps 1 and 2, CULL_CAP past 5 -> 9;
 * the page's wrappers, meshlet-hybrid.js plantOverrides and batchHeadroom): TWO CAUSES, both in flight.
 * (a) every list's FIRST culling is r187's own size (capCulling only levels once its class is patched), so the level was taken at the list's next rebuild, mid-flight: every field (batches 152 -> 216,
 * objects 21,792 -> 62,208, queue, clusters, chunks, geometries) in one allocation a list. Now setNearCap starts a new EPOCH: each capped list rebuilds at its next draw (record.needsResize), at the open.
 * (b) the cells' batches GREW with each variant's peak (lod-solid's high-water id is the mesh's count, never lower; batchHeadroom makes a batch at about 2x it), and a plant batch reserves EVERY
 * cluster (queue and the scene's visibility: capacity x finest clusters; NEAR_CAP's level budgets 15 % of 512): the scene list stepped again on visibility (5.8 M -> 31.9 M). Now a producer that
 * knows a kind's most copies at its open tags its meshes (userData.cullCap: lod-solid reserve()), and a tagged entry's batch is made at that size from the start and sized in the culling with
 * every cluster it could ever queue (queueBudget Infinity for the sizing only): the culling's need is fixed at the open, so no step and no batch made again in flight.
 * capFloorOf(entry, maxInstances) -> the batch size a tagged entry is held at (0: untagged)
 */
const LEVEL_MAPS = new Set(), NEAR_DEFAULT = { trees: NEAR_CAP.trees, variants: NEAR_CAP.variants };
export function setNearCap({ trees = 0, variants = 0 } = {}) {
  const t = Math.max(NEAR_CAP.trees, +trees || 0), v = Math.max(NEAR_CAP.variants, +variants || 0); CULL_CAP.epoch++;   /* (a) every capped list takes the level at its next draw, raised or not */
  if (t === NEAR_CAP.trees && v === NEAR_CAP.variants) return false;
  NEAR_CAP.trees = t; NEAR_CAP.variants = v; for (const L of LEVEL_MAPS) L.clear(); CULL_CAP.levels = null; CULL_CAP.raised = (CULL_CAP.raised ?? 0) + 1; return true;
}
/** the producer gone (the carpet cells off): the near cap back to its defaults, and each culling made at the raised level resized once, smaller, at its list's next draw */
export function resetNearCap() {
  if (NEAR_CAP.trees === NEAR_DEFAULT.trees && NEAR_CAP.variants === NEAR_DEFAULT.variants) return false;
  NEAR_CAP.trees = NEAR_DEFAULT.trees; NEAR_CAP.variants = NEAR_DEFAULT.variants; for (const L of LEVEL_MAPS) L.clear(); CULL_CAP.levels = null; CULL_CAP.epoch++; CULL_CAP.lowEpoch++; return true;
}
/** a producer's kinds tagged (all its variants reserved and primed): every capped list rebuilds at its next draw, its tagged batches made at their held size (cell-draw-grove.js, once at the open) */
export function reopenCullings() { CULL_CAP.epoch++; return CULL_CAP.epoch; }
export function capFloorOf(entry, maxInstances = Infinity) {
  const O = entry?.objects; if (!O?.length) return 0; let n = 0, tagged = false;
  for (const o of O) { const c = +o?.userData?.cullCap || 0; if (c > 0) { n += c; tagged = true; } else n += o?.isInstancedMesh ? (o.count | 0) : 1; }
  return tagged ? Math.min(Math.max(1, Math.ceil(n)), maxInstances > 0 ? maxInstances : Infinity) : 0;   /* exact (res-3): rounded to 64, a 6-copy kind of 2,375 clusters held 64 x its clusters in every queue */
}
/*
 * THE CULLINGS BY THE DEVICE'S BUDGET, not copies x clusters: setCullBudget(deviceCaps(..).cull) while the cells
 * stand. A list holding a tagged (cells) kind is made once at the budget: its queue (work items, 16 B) and cluster slots (4 B) the device's, the scene's visibility (4 B a copy's finest cluster) the
 * device's, its objects and data the library's copies (setCullLibrary): every buffer under 64 MB, then every rebuild in place. A tagged kind's batch is made at its reserve exactly (no 2x headroom,
 * no 64 rounding), and its queue budget is r187's measured one held to its share of the list's queue (copies x clusters of its reserve over the list's), never 'every cluster' (r187's Infinity
 * until measured, plantOverrides' Infinity for plants): what is past a share is dropped by r187 for that frame and counted (CULL_CAP.queueHeld); the grove backend keeps the reserves under the
 * visibility budget (near rows past a reserve draw as cards). Untagged lists keep r187's own sizing (the review's HIGH).
 */
export function setCullBudget(b) { CULL_CAP.budget = b && b.queue > 0 ? { vis: +b.vis || 0, queue: +b.queue, queueShadow: +b.queueShadow || +b.queue, clusters: +b.clusters || 0, clustersShadow: +b.clustersShadow || +b.clusters || 0, mb: +b.mb || 0 } : null; CULL_CAP.epoch++; return CULL_CAP.budget; }
export function setCullLibrary(lib) { CULL_CAP.lib = lib ? { copies: Math.max(0, +lib.copies || 0), kinds: Math.max(0, +lib.kinds || 0), chunks: Math.max(0, +lib.chunks || 0) } : null; return CULL_CAP.lib; }
const HIDE = Object.freeze({ hidden: 'culling-cap: not a plant for this sizing' });
/*
 * THE MEMBERS' SHARE OF THE BUDGET, KIND BY KIND.
 * untagged lists (before any copy, 33.6 KB). Those lists held only the first 3 M triangles of each heavy kind; every later copy already drew on the LOD service and cost them nothing. One heavy anemone near the eye
 * Now a kind says what it keeps in the lists when its maker makes it (coral/members.js, noteKindCost: its rows in the LOD
 * table a copy, and the finest clusters of each part on meshlets, none for a kind on the service), and only that is billed:
 * noteKindCost(id, { rows, chunks: [clusters, ...] })   aliasKind(species, id)   kindCost(kind) -> { rows, chunks, known }   (kind: 'tag|species' or a species)
 * rowKB(kind) -> KB a copy costs over the scene list and SHADOW_LISTS shadow lists while r187 has not measured its queue (its worst); 0 for a kind on the service; 0 with known false in kindCost before it is made
 * listMB(kind, copies) -> the MB r187 makes for that many (a batch is made for at least 64 copies and about twice its count)
 * memberRowCap(B, lists) -> { cap: Infinity unless rows outside the lists are the ones counted, listMB, roomMB, over }: rows that cost no list are never held by it; the ledger's own near cap and the LOD table hold them
 */
export const MEMBER_CULL = { shadowLists: 3, keep: 0.9, growth: 1.5, minSlots: 64, headroom: 2 };
const KINDS = (CULL_CAP.kindCost ??= new Map()), ALIAS = (CULL_CAP.kindAlias ??= new Map()), NEAR_ROWS = (CULL_CAP.nearRows ??= new Map());
const spOf = (k) => { const s = String(k), q = s.slice(s.lastIndexOf('|') + 1); return ALIAS.get(q) ?? q; };
export function noteKindCost(id, { rows = 1, chunks = [] } = {}) { KINDS.set(String(id), { rows: Math.max(0, rows | 0), chunks: chunks.map((c) => c | 0).filter((c) => c > 0), known: true }); }
export function aliasKind(species, id) { if (species !== id) ALIAS.set(String(species), String(id)); }
/** noteKindRows(species, rows): the LOD-table rows a copy will take, told before the kind is made (web/build-add-make.js cellMembers: coral/members.js coralRows); memberRowParts(lib) -> the mean rows a near plant of this
 *  library takes (variant-library.js libraryFromLayers: each kind by its share of the mixes): what its maker told, else what was foretold, else 3 (a grove tree, a recipe member nobody measured); 0 with no kinds */
const FORETOLD = (CULL_CAP.kindRows ??= new Map()); export const ROWS_GUESS = 3;
export function noteKindRows(species, rows) { if (rows > 0) FORETOLD.set(String(species), +rows); }
export const kindRows = (kind) => { const c = kindCost(kind), sp = String(kind).slice(String(kind).lastIndexOf('|') + 1); return c.known ? c.rows : FORETOLD.get(sp) ?? FORETOLD.get(spOf(kind)) ?? ROWS_GUESS; };
export function memberRowParts(lib) { let n = 0, r = 0; for (const [sp, K] of Object.entries(lib?.kinds ?? {})) { const w = Math.max(0, +K?.n || 0) || 1; n += w; r += w * (K?.member ? kindRows(sp) : ROWS_GUESS); } return n ? +(r / n).toFixed(3) : 0; }
/*
 * THE CARDS A SCENE WILL NEED: each coral or recipe member of the scene's carpets once, at the
 * table rows a copy of it takes (one card a part), and a few to spare (a recipe member: 2, most have one or two parts big enough for a card). layersOf: the carpets' layer lists; memberOf(species) -> its coral member or null; rowsOf(member) -> its parts; isRecipe(species)
 */
export function cardCells(layerLists, { memberOf = () => null, rowsOf = () => 1, isRecipe = (s) => s.startsWith('r:') } = {}, spare = 6) { const seen = new Set(); let n = 0; for (const LL of layerLists) for (const L of LL ?? []) for (const m of L?.members ?? (Array.isArray(L?.mix) ? L.mix : [])) { const sp = m?.id ?? m?.species; if (typeof sp !== 'string') continue; const c = memberOf(sp), k = c ?? sp; if (seen.has(k)) continue; if (c) n += Math.max(1, rowsOf(c)); else if (isRecipe(sp)) n += 2; else continue; seen.add(k); } return n ? n + spare : 0; }
const UNKNOWN = Object.freeze({ rows: 0, chunks: Object.freeze([]), known: false });
export const kindCost = (kind) => KINDS.get(spOf(kind)) ?? UNKNOWN;
/** one copy's KB in one list, r187's own sizing before a queue is measured: its record and data, a queue item, a cluster slot and (the scene's) a visibility slot a finest cluster, x its growth */
export const copyKB = (chunks, shadow = false, K = MEMBER_CULL) => (K.growth * (BYTES.objects + (shadow ? BYTES.dataShadow : BYTES.data) + chunks * (BYTES.queue + BYTES.clusters + (shadow ? 0 : BYTES.visibility)))) / 1024;
export const rowKB = (kind, K = MEMBER_CULL) => kindCost(kind).chunks.reduce((a, c) => a + copyKB(c, false, K) + K.shadowLists * copyKB(c, true, K), 0);
export const listMB = (kind, copies, K = MEMBER_CULL) => (copies > 0 ? (rowKB(kind, K) * Math.max(K.minSlots, Math.ceil((copies * K.headroom) / 64) * 64)) / 1024 : 0);
/** a kind's near copies on the card now (cell-draw-members.js: + as a batch goes live, - as it goes) */
export function noteNearRows(kind, d) { const s = spOf(kind), n = (NEAR_ROWS.get(s) ?? 0) + d; if (n > 0) NEAR_ROWS.set(s, n); else NEAR_ROWS.delete(s); }
/** the MB the members' near copies hold in the lists, with more[kind] copies added */
export function memberListMB(kind = null, more = 0) { let mb = 0, met = false; const sp = kind != null ? spOf(kind) : null; for (const [k, n] of NEAR_ROWS) { const m = k === sp ? n + more : n; if (k === sp) met = true; mb += listMB(k, m); } if (sp && !met) mb += listMB(sp, more); return mb; }
/** the MB the device's cull budget leaves the members (B: setCullBudget's; the tagged lists' MB from CULL_CAP.lists) */
export function memberRoomMB(B = CULL_CAP.budget, lists = CULL_CAP.lists, K = MEMBER_CULL) { if (!(B?.mb > 0)) return Infinity; let tag = 0; for (const o of Object.values(lists ?? {})) tag += (o.tagMB || 0) * (o.shadow ? K.shadowLists : 1); return Math.max(0, B.mb * K.keep - tag); }
/** kind fits: may `copies` more of it stand near within the room? a kind on the service always may */
export const listFits = (kind, copies) => !(rowKB(kind) > 0) || memberListMB(kind, copies) <= memberRoomMB();
const k0 = (occlusion, shadow) => (occlusion ? 'o' : '-') + (shadow ? 's' : '-');
function noteList(k, tagBytes, untagBytes, copies, shadow) { const L = (CULL_CAP.lists ??= {}), o = (L[k] ??= { tagMB: 0, untagMB: 0, copies: 0, perCopyKB: 0, shadow }); o.tagMB = Math.max(o.tagMB, tagBytes / 1048576); o.untagMB = untagBytes / 1048576; o.copies = copies; o.perCopyKB = copies > 0 ? untagBytes / copies / 1024 : 0; }   /* a reading, now's: no price is taken from it */
/** the near member rows the cull budget holds: no count (Infinity), the kinds that cost it are held one by one (listFits, cell-draw-members.js) -> { cap, rowKB (the mean of the copies now near), roomMB, tagMB, listMB, over } */
export function memberRowCap(B = CULL_CAP.budget, lists = CULL_CAP.lists, K = MEMBER_CULL) {
  const room = memberRoomMB(B, lists, K); let n = 0, kb = 0; for (const [k, c] of NEAR_ROWS) { n += c; kb += c * rowKB(k, K); } const mb = memberListMB();
  return { cap: Infinity, rowKB: n ? +(kb / n).toFixed(2) : 0, roomMB: Number.isFinite(room) ? +room.toFixed(1) : Infinity, tagMB: Number.isFinite(room) ? +(B.mb * K.keep - room).toFixed(1) : 0, listMB: +mb.toFixed(1), over: mb > room, measured: n > 0 };
}
/** the budget sizing of one list (pure: node tests): need r187's (grown 1.5x), the device budget B, the library lib -> the capacity to make */
export function budgetLevel(need, B, { occlusion = true, shadow = false, clusterBudget = 0, lib = null } = {}) {
  const exact = (v, min) => Math.max(min, Math.ceil((v | 0) / 1.5));   /* r187's own sum before its 1.5x growth */
  const out = { ...need };
  const CB = (shadow ? B.clustersShadow : B.clusters) | 0, want = Math.ceil((clusterBudget | 0) * 1.5);
  out.queue = exact(need.queue, 1024);   /* sized with every tagged kind at its whole share: what r187 measures later stays inside, so a list is made once */
  out.clusters = Math.max(CB > 0 ? Math.min(want, CB) : want, Math.min(CB, exact(need.clusters, 1024)), 1024);   /* the visible clusters' slots: the device's, never grown past it (r187 culls the rest that frame; CULL_CAP.pastBy.clusters counts it) */
  out.visibility = occlusion ? Math.ceil(exact(need.visibility, 0) * 1.05) + 8192 : 0;   /* a small headroom (S13 LOW): a few copies past a kind's tag (lod-solid's steps of 8) stay inside */
  const copies = lib?.copies | 0; out.objects = Math.max(exact(need.objects, 1024), copies + 1024); out.data = Math.max(exact(need.data, 1024), copies + 1024);
  out.batches = Math.max(need.batches | 0, ((lib?.kinds | 0) + 32) * 2); out.chunks = Math.max(need.chunks | 0, lib?.chunks | 0); out.geometries = Math.max(need.geometries | 0, 64);
  const over = []; if (out.queue > (B.queue | 0) + (B.vis | 0)) over.push('queue'); if (want > CB) over.push('clusters'); if (occlusion && out.visibility > (B.vis | 0)) over.push('visibility');
  return { cap: out, over };
}
/** wraps one pipeline: levelled capacities, and the culling class patched for in-place resizes at its first culling. cap overrides NEAR_CAP */
export function capCulling(pipe, { cap = NEAR_CAP } = {}) {
  if (!pipe || pipe.__cullCap || !CULL_CAP.on || typeof pipe._getCullingCapacity !== 'function' || typeof pipe._drawBatches !== 'function') return false;
  pipe.__cullCap = true; const cc = pipe._getCullingCapacity.bind(pipe), levels = new Map(), seen = new WeakSet(); let patched = false; LEVEL_MAPS.add(levels);
  const maxI = () => { try { return pipe.maxInstances ?? Infinity; } catch { return Infinity; } };
  pipe._getCullingCapacity = (entries, capacities, occlusion, shadow, clusterBudget = 0) => {
    /* (b) a tagged entry at its reserve; the copies are for this sizing only: count 0 (batchHeadroom adds no 2x), clusters hidden (plantOverrides gives no Infinity budget) */
    let E = entries, C = capacities; const mi = maxI(), B = CULL_CAP.budget;
    if (!active()) return cc(entries, capacities, occlusion, shadow, clusterBudget);   /* cells off: r187's own size */
    let tagged = 0, W = 0; const fl = new Array(entries.length).fill(0);
    for (let i = 0; i < entries.length; i++) { const f = capFloorOf(entries[i], mi); if (f > 0) { fl[i] = f; tagged++; W += f * Math.max(1, entries[i].maxChunks | 0); } }
    for (let i = 0; i < entries.length; i++) { const f = fl[i]; if (!(f > 0)) continue; if (E === entries) { E = entries.slice(); C = capacities.slice(); } const e = entries[i];
      if (B) { const share = Math.floor(((shadow ? B.queueShadow : B.queue) * f * Math.max(1, e.maxChunks | 0)) / Math.max(1, W)), m = e.queueMeasured && Number.isFinite(e.queueBudget) ? e.queueBudget : share;   /* a kind not yet measured takes its share, not 0 (a queue of 0 drew nothing, then overflowed and rebuilt the list at its first measure) */ if (m > share) CULL_CAP.queueHeld = (CULL_CAP.queueHeld ?? 0) + 1; e.queueBudget = Math.min(m, share); e.__capShare = share; if (e.batch) e.batch.queueBudget = e.queueBudget; }
      if (B) { E[i] = { ...e, count: 0, clusters: HIDE, queueBudget: Math.floor(((shadow ? B.queueShadow : B.queue) * f * Math.max(1, e.maxChunks | 0)) / Math.max(1, W)), queueMeasured: true }; C[i] = Math.max(f, e.count | 0); } else { E[i] = { ...e, queueBudget: Infinity }; if (f > C[i]) C[i] = f; } }   /* no budget: the cap's levels, as before */
    if (B && tagged) { let mb = 0; try { mb = pipe._getMaxBindingSize?.() ?? 0; } catch { mb = 0; } const T = [], U = []; for (let i = 0; i < E.length; i++) (fl[i] > 0 ? T : U).push(i);   /* the tagged kinds at the budget, exactly; the page's other meshlet objects in the list as r187 sizes them (its 1.5x headroom kept) */
      const need = cc(T.map((i) => E[i]), T.map((i) => C[i]), occlusion, shadow, clusterBudget), r = budgetLevel(need, B, { occlusion, shadow, clusterBudget, lib: CULL_CAP.lib });
      const u = U.length ? cc(U.map((i) => E[i]), U.map((i) => C[i]), occlusion, shadow, 0) : null; if (u) CULL_CAP.mixed = (CULL_CAP.mixed ?? 0) + 1;
      if (r.over.length) { CULL_CAP.past++; for (const f of r.over) CULL_CAP.pastBy[f] = (CULL_CAP.pastBy[f] ?? 0) + 1; } else CULL_CAP.levelled++; CULL_CAP.budgeted = (CULL_CAP.budgeted ?? 0) + 1; const cap = clampBinding(r.cap, {}, shadow, mb, !!r.over.length).cap; noteList(k0(occlusion, shadow), listBytes(cap, shadow), u ? listBytes(u, shadow) : 0, U.reduce((a, i) => a + (C[i] | 0), 0), shadow); if (u) { for (const k of CAP_KEYS) cap[k] = (cap[k] ?? 0) + (u[k] ?? 0); if (mb > 0) for (const [k, b] of [['objects', BYTES.objects], ['data', shadow ? BYTES.dataShadow : BYTES.data], ['queue', BYTES.queue], ['clusters', BYTES.clusters], ['visibility', BYTES.visibility]]) if (cap[k] * b > Math.floor(mb * 0.85)) { cap[k] = Math.floor(Math.floor(mb * 0.85) / b); CULL_CAP.bindingCut = (CULL_CAP.bindingCut ?? 0) + 1; } } return cap; }   /* S13 LOW: the others added after the clamp never pass the device's binding (counted as bindingCut) */   /* the others added after the clamp, at r187's own need (S13 LOW: never clamped below it) */   /* not raised to r187's grown need (that is 1.5x every key) */
    const need = cc(E, C, occlusion, shadow, clusterBudget); if (!patched) { CULL_CAP.unpatched = (CULL_CAP.unpatched ?? 0) + 1; return need; }
    const k = (occlusion ? 'o' : '-') + (shadow ? 's' : '-');
    let L = levels.get(k); if (!L) { try { L = levelsOf(cc, { occlusion, shadow, cap }); } catch (e) { L = []; } levels.set(k, L); CULL_CAP.levels = Object.fromEntries(levels); }
    let mb = 0; try { mb = pipe._getMaxBindingSize?.() ?? 0; } catch { mb = 0; }
    const r = levelOf(need, L, { shadow, maxBinding: mb }); if (r.past) { CULL_CAP.past++; const top = L[L.length - 1]; if (top) for (const f of CAP_KEYS) if ((need[f] ?? 0) > (top[f] ?? 0)) CULL_CAP.pastBy[f] = (CULL_CAP.pastBy[f] ?? 0) + 1; } else CULL_CAP.levelled++;   /* pastBy: the fields over the top level, named (res-3) */
    return r.cap;
  };
  /* (b) a tagged entry's batch made at its held size; a batch sharing its source's objects at its source batch's size (r187's own rule; its rebuild path hands a sharer the source's unraised value) */
  if (typeof pipe.createBatch === 'function') { const cb = pipe.createBatch.bind(pipe);
    pipe.createBatch = (entry, capacity, view, culling) => {
      let c = capacity; if (!active()) return cb(entry, c, view, culling); let e2 = entry; try { if (entry?.source != null) { const sb = entry.source.batch; if (sb && sb.capacity > 0 && sb.culling === culling && capFloorOf(entry.source, maxI()) > 0) c = sb.capacity; } else { const f = capFloorOf(entry, maxI()); if (f > 0) { c = Math.max(f, entry.count | 0); CULL_CAP.floored++; if (CULL_CAP.budget) e2 = { ...entry, count: 0 }; } } } catch { c = capacity; e2 = entry; }   /* with a budget: exactly the reserve (count 0: batchHeadroom adds nothing) */
      return cb(e2, c, view, culling); }; }
  const draw = pipe._drawBatches, zeroed = new WeakMap();   /* culling -> the capacity it was zeroed at: a real reallocation (r187 allocate: a new capacity) is zeroed on the card again */
  const zeroOnce = (c) => { if (!c || !active() || zeroed.get(c) === c.capacity) return; zeroed.set(c, c.capacity); CULL_CAP.zeroes = (CULL_CAP.zeroes ?? 0) + 1; try { gpuZeroCulling(c, { force: true }); CULL_CAP.zeroMB = +((CULL_CAP.zeroMB ?? 0) + zeroOnCard(c)).toFixed(1); } catch (e) { /* its zeros upload as today */ } };   /* its zero views empty on the card (meshlet-cache.js), while the cap is active */
  CULL_CAP.zeroHook = zeroOnce;
  pipe._drawBatches = function (renderList, record) {
    let fr = NaN; try { fr = +(this.renderer?.info?.render?.frame ?? this.renderer?.info?.frame); } catch { fr = NaN; } if (!Number.isFinite(fr)) fr = Math.floor((globalThis.performance?.now?.() ?? Date.now()) / 12);
    const turn = !(active() && CULL_CAP.budget) || CULL_CAP.reopenFrame !== fr;   /* one list a frame, behind the loading cover too (S13 LOW on f82529164: main's one 64 MB buffer made a frame) */   /* with a budget, one list reopened a frame (the lift made five at once: 4.4 GB in 2.9 s); the rest wait a frame */
    if (record && record.__capEpoch !== CULL_CAP.epoch && (record.__capEpoch === undefined || !record.culling || turn)) {   /* (a) a new epoch: this list takes the level now, and a tagged batch made before its tag (smaller than its held size) is made again now, not in flight */
      if (record.culling && record.__capEpoch !== undefined) { CULL_CAP.reopenFrame = fr; record.needsResize = true; record.__capOwn = true; CULL_CAP.reopened++;
        if (active()) for (const e of record.entries ?? []) { const b = e?.batch; if (b && e.source == null && capFloorOf(e, maxI()) > b.capacity) { try { b.dispose(); } catch { /* gone */ } e.batch = null; CULL_CAP.refloored = (CULL_CAP.refloored ?? 0) + 1; } } }
      record.__capEpoch = CULL_CAP.epoch; }
    /*
 * AN OVERFLOW AT THE CLAMP IS NOT A RESIZE. r187's readback asks for a resize when the candidate clusters or a batch's
 * visible work pass the list's capacity; under the device's budget this wrapper answers the same capacity, so the list was rebuilt every few frames (arrays re-sent, new counters, every batch
 * relocated) with a static camera. Now an overflow-driven resize is honoured once per geometry-pool version; a repeat with every entry batched is held (CULL_CAP.overflowHeld: r187 culls the rest
 * that frame); our own epoch reopens, new entries (no batch yet) and a new pool version always go through
 */
    if (record?.needsResize === true && record.culling && !record.__capOwn && active() && CULL_CAP.budget) {
      const pv = this._geometryPool?.version, batched = (record.entries ?? []).every((e) => !!e?.batch && e.batch.added !== false);   /* a batch that did not fit (relocate false: added false) still needs its resize */
      /* the S13 re-review's MEDIUM: held only when the resize would change nothing: every queue already at what it may grow to (its measured need, at most its share) and the clusters at the
       * device's slots or at the measured need; a queue still under its share after a turn of the camera grows again (no holes on an orbit) */
      const B = CULL_CAP.budget, cap = record.culling.capacity ?? {}, CB = (record.culling.shadow ? B.clustersShadow : B.clusters) | 0, want = (e) => (e.__capShare != null ? Math.min(e.queueBudget, e.__capShare) : e.queueBudget);
      const still = batched && (record.entries ?? []).every((e) => (e.batch.queueBudget ?? 0) >= want(e)) && (!(CB > 0) || (cap.clusters ?? 0) >= CB || Math.ceil((record.clusterBudget | 0) * 1.5) <= (cap.clusters ?? 0));
      if (still && record.__overflowPool === pv) { record.needsResize = false; CULL_CAP.overflowHeld = (CULL_CAP.overflowHeld ?? 0) + 1; } else record.__overflowPool = pv; }
    if (record) record.__capOwn = false;
    zeroOnce(record?.culling);   /* before the draw: a list made while the cells were off takes its level (the reopen above) with no zeros sent */
    const r = draw.call(this, renderList, record), c = record?.culling;
    if (c && !seen.has(c)) { seen.add(c); c.__lowEpoch = CULL_CAP.lowEpoch; CULL_CAP.allocs++; CULL_CAP.live.add(new WeakRef(c)); inPlaceResize(c.constructor); zeroOnce(c); patched = true; }
    return r;
  };
  return true;
}
