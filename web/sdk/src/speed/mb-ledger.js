// @part job: one MB ledger for carpet memory: every owner's heap and GPU bytes against its budget, and which cells stay resident in which band as the eye moves
/*
 * mb-ledger.js. Pure, no three.js, no DOM. Wraps residency.js.
 * BUDGETS (MB): heap library 192, near rows 128 (the culling arrays made once at the cap, culling-cap.js, plus the near trees' instance rows), card rows 48, plans and tiles 112, far shell 64
 * (carpets about 550 MB; the page at most 1.5 GB after a collection); GPU: the fixed cluster pool 512, the card atlas 64, the 427 store 160. The heap-share guard is retired on the cells path.
 * CELLS: one carpet x one 64 m tile. BANDS by distance in every direction (turning never refetches): near to 150 m, mid to 600 m, far to 3 km. A cell enters a nearer band at that band's radius
 * at once; it leaves only after it has been past 1.25 x the radius for 10 s. A cell that left a band less than 10 s ago is not let back into it (no evict-then-admit flip).
 * COUNTS: at most 20 k near trees and 150 k card rows (S4's bands). An admission over a count takes the place of the resident cells of that band that will be farthest in 3 s (eye.vx, eye.vz),
 * only those farther than itself; they move one band out.
 * OVER A BUDGET (near rows, card rows, plans): residency.js's rule on that band's cells (over 88 % evict down to 80 %; cells within the band's radius count as visible and stay; the rest go
 * smallest on screen first) moves cells one band out; an admission that does not fit waits in the band it is in.
 * const L = createLedger({ budgets, bands, leave, holdMs, bytesOf })   bytesOf(cell, band) -> { near, cards, plans } bytes the cell holds in that band (bytesOfCell by default)
 * L.owner(name, report) -> remove()   report() -> { heapMB, gpuMB }: an owner outside the cells (culling arrays as 'near', the variant library as 'library', pools as 'pool', 'atlas', 'store')
 * L.plan(cells, eye, now) -> { admit: [[id, band]], drop: [[id, from, to, why]], held }   cells: [{ id, x, z, half?, rows, trees, tile256? }]; the caller makes and frees, this keeps the bands
 * L.read() -> { churnMBs (MB admitted a second), maxAdmitsPerCellBand, worstDeficitS (the longest a cell stayed inside a band's radius outside that band), coveredNearM (the radius every cell was near in, its worst tick), heap: { name: { usedMB, budgetMB, over } }, gpu: {...}, cells: { near, mid, far }, farTiles, flips, held, returns, admits, drops, overTicks }   L.bandOf(id)
 * L.over(now) -> { over, why, reasons, renderer, pageHeap, share, lowMB, lineMB }: a heap budget passed, or the page's lowest heap over 5 s past the backstop line;
 * carpet-mem-budget.js holds on it on the cells path
 * The page's ledger: window.__mbLedger (PAGE_LEDGER); owners register as they are made.
 */
import { createResidency } from './residency.js';
import { classOf } from './device-tier.js';
export const BUDGETS = { heap: { library: 192, near: 128, cards: 48, plans: 112, far: 64, table: 24 }, gpu: { pool: 512, atlas: 64, store: 160, table: 28 }, count: { nearTrees: 20000, cardRows: 150000 }, pageHeapMB: 1500, backstopShare: 0.85, hardShare: 0.90, releaseShare: 0.9 };   /* pageHeapMB: the page's target after a collection (a card round's line, never a hold); backstopShare: the backstop's line, a share of the page heap limit */
export const AHEAD_M = 60, AHEAD_S = 3;   /* cells are ranked by their distance where the eye will be in 3 s: what is behind goes first, what is coming is let in first */
/*
 * memory 'stream what's in view first': budgets rank by size on screen, never distance). A CELL'S RANK is its distance x RANK_H / its near rows' root-mean-square height (cell-feed.js nearH), clamped
 * to [1 / RANK_K, RANK_K]: a cell of 16 m trees at 120 m ranks with one of 4 m plants at 30 m and before one of 0.5 m cups at 20 m, so the big plants in view take the near rows first. A cell with no
 * size (another feed, a kind with none) ranks by its distance, as before
 */
/*
 * "definitely cut whatever isn't within the frame of the camera, in the view, in other words. And if that doesn't help, then we have to cut whatever's furthest away from
 * the camera"; While the renderer is over its line, once a second, ONE step of the first that can act:
 * 1 OFF VIEW: a near cell outside the camera's frame (its bearing past the view's half-angle + VIEW.outDeg; back within + VIEW.inDeg) goes to its cards, the furthest and smallest on screen first,
 * at most VIEW.perShed a second; while over, an off-view cell is never let back to near (its cards hold its ground; turning, it shows cards at once and its plants after)
 * 1b THE FAR BAND: the far reach shrinks FAR_KEEP.step a second down to FAR_KEEP.min of bands.far: the far cells past it let go of
 * their skins and the far shell (far-shell.js, ledger.farReach()) drops its tiles past it; the land stays
 * 2 CARDS, furthest first: the card rows' cap shrinks (the count pass lets go of off-view card cells first, then the smallest on screen); cells inside the near radius are never shed for it
 * 3 THE NEAR RING, evenly: once the card rows are at their floor (or hold nothing more to give), every near cell keeps NEAR_KEEP.step less of its rows (a stable even share of each, never a
 * whole cell; never under NEAR_KEEP.min): fewer plants, the same cover. The way back is the other order: near first, then the cards, then the far reach
 * Above all, the device's counts (C.nearTrees near rows, C.cardRows card rows) are never passed (mb-ledger-test 13).
 */
export const VIEW = { inDeg: 10, outDeg: 20, perShed: 64 }, NEAR_KEEP = { step: 0.9, min: 0.35, back: 0.1 }, FAR_KEEP = { step: 0.85, min: 0.5, back: 0.1 };
/*
 * NEAR HIM: a cell this close to the eye (distTo, to the cell's square) and in the frame keeps every near row at
 * every shed step; only the device's own count is above it. The feed asks for the cells this close at any heap level (cell-feed.js)
 */
export const NEAR_HIM_M = 60;
/*
 * BESIDE HIM, by the one rank: 16 m trees at 70 m are beside
 * The ledger, the feed (which only offers) and carpet.js (NEAR_HIM_M, its grass has no other size) read this one
 */
export const besideHim = (c, d, slack = 1) => d <= NEAR_HIM_M * slack || d * rankK(c) <= NEAR_HIM_M * slack;
/*
 * CLOSE TO CHROME'S LIMIT: past the page heap's hard line (hardShare) until it is back under the backstop's: what stands stays, no cell steps up to near, and new ground inside the near radius comes
 * as cards at LEAN of its rows (never bare); filled again leanBack cells a tick once there is room
 */
export const LEAN = 0.5, LEAN_BACK = 1, LEAN_NEAR = 5000;
/*
 * SMALL STEPS, NO LOOP: a card shed lets go of cardStep of the rows a second, the smallest on screen first, down to cardFloor of the device's rows, and past that only when what is left to give would bring the
 * heap under its line. A shed within againMs of a return makes the next return wait
 * waitMs longer, twice that the next time, up to waitMost
 */
export const SHED = { cardStep: 0.93, cardFloor: 0.5, dropStep: 0.95, againMs: 120000, waitMs: 30000, waitMost: 240000, nearMs: 30000 };
/*
 * THE THIN RING: while the renderer is over, a cell off view inside the near radius keeps the cheapest cards it can, a
 * share of its rows PACKED and booked (carpet-cells.js setShare: the rest of its plan is let go): near of them within ringM (what a turn brings in first and largest), far of them past it. Room comes from the
 * furthest cards past the near radius, then from off-view cells past ringM, never from the ring. Back in the frame it is shown as it is and its whole plan is asked for
 */
export const THIN = { ringM: 60, near: 1 / 3, far: 1 / 8, least: 1 / 32 };   /* least: where even that has no room, so no cell inside the near radius is ever empty */
/*
 * the horizontal half-angle and a flat direction judged 10 to 33 % of the near ground IN the frame off view, looking down from 100 m;
 * isn't within the frame of the camera"): the view's four side planes through the eye, opened by VIEW.outDeg (to leave) and VIEW.inDeg (to come back). f, r, u: the camera's forward, right and up (unit
 * vectors); hf, vf: its half-angles (radians). -> { x, y, z, out, in } for eye.view; out and in: 4 inward normals each, 12 numbers
 */
export function viewFrame(p, f, r, u, hf, vf) {
  const at = (deg) => { const N = []; for (const [s, h] of [[r, hf], [u, vf]]) { const a = Math.min(Math.PI * 0.98, h + (deg * Math.PI) / 180), S = Math.sin(a), C = Math.cos(a); for (const g of [-1, 1]) N.push(f.x * S + g * s.x * C, f.y * S + g * s.y * C, f.z * S + g * s.z * C); } return N; };
  return { x: p.x, y: p.y, z: p.z, out: at(VIEW.outDeg), in: at(VIEW.inDeg), zero: at(0) }; }
/** is the box (centre x, z, half its side, from y0 to y1) wholly outside one of the planes? */
export function outOfFrame(V, N, x, z, half, y0, y1) {
  const cy = (y0 + y1) / 2 - V.y, hy = (y1 - y0) / 2, cx = x - V.x, cz = z - V.z;
  for (let i = 0; i < 12; i += 3) { const a = N[i], b = N[i + 1], c = N[i + 2]; if (a * cx + b * cy + c * cz + (Math.abs(a) + Math.abs(c)) * half + Math.abs(b) * hy < 0) return true; } return false; }
export const WAIT_N = 48, WAIT_ROLL = 16, WAIT_TURNS = 16;   /* Q3: waiting cells asked a tick (plan) */
export const RANK_H = 4, RANK_K = 4, FLOOR_SHARE = 2;   /* gb-cull-563: a cell inside the near radius takes its cards up to 2 x the plans and cards shares (cardsFor's floor) */
export const rankK = (c) => { const h = c?.nearH; return h > 0 ? Math.min(RANK_K, Math.max(1 / RANK_K, RANK_H / h)) : 1; };
export const BANDS = { near: 150, mid: 600, far: 3000 }, LEAVE = 1.25, HOLD_MS = 10000, DWELL_MS = 2000, EVICT = { high: 1.0, low: 0.95 };   /*
 * LEAVE is the two thresholds at every edge (in at R, out past R x 1.25: screen size x 0.8), DWELL_MS the least a cell keeps a band before anything pushes it out (memory's hard caps excepted). EVICT: the budget eviction's lines, ABOVE the admission line
 * (fits admits to 1.0 of a budget): it was residency.js's 0.88 -> 0.80 under an admission to 1.0, so every tick the cells past the mid radius were let go to 0.80 and others let in to 1.0 (the rehearsal: 'mid budget' a
 * Now only a share past its budget (a cell grown, the store's tiles landed) is let go, to 0.95
 */
/*
 * CARD CELLS KEEP A SHARE OF THEIR ROWS BY DISTANCE. test-carpettest holds 1.1 M rows between 182 and 568 m and 100 to 230 k inside 118 m;
 * the card pool holds 120 k on the 3090: every card row went to the cells round the eye, the band out to 600 m drew 0.1 %. A cell in cards now keeps 1 / 2^level of its rows,
 * level = 2 log2(d / r0) (its screen area: a quarter the rows at twice the distance), with a hysteresis; r0 shrinks while the card rows are full or a cell waits for them, and grows back while
 * they are roomy, so the band costs what the pool holds, whatever the scene's density (F1: by screen size)
 */
export const CARD_KEEP = { r0: 150, minR0: 12, maxR0: 2400, maxLevel: 8, everyMs: 500, full: 0.95, roomy: 0.7, shrink: 0.85, grow: 1.06, calmMs: 3000, perTick: 64, rowsPerTick: 16000, lag: 0.35, backIn: -0.25, backOut: -0.05, backLevels: 2 };   /* back: a cell behind the eye (its centre's bearing past about 105 degrees from the view, back in view under 93: hysteresis) ranks after every cell in view and keeps backLevels fewer levels of rows */   /* perTick: cells drawn again at a new share a tick (each a drop and a put) */
/** bytes a row: a plan row (a tile's columns in carpet-tiles.js, 13 columns of 52 B, and its share of the tables), a card row (32 B, the 413 field's), a near tree (its instance rows in the
 *  meshlet batches: world and previous matrices, bounds, level, record: 320 B); a far skin a 256 m world tile */
export const ROW_BYTES = { plan: 64, card: 32, near: 320 }, SKIN_BYTES = 131072, SKIN_TILE = 256;
/*
 * THE DEVICE'S NEAR BUDGET: the near-tree cap and the near band's far edge follow the device;
 * and 150 m; a desktop card (the 3090; device-tier.js classOf) takes 60 k and 200 m (near rows 60 k x 320 B = 18 MB heap; the culling arrays scale with it on the card).
 * deviceCaps(deviceNow(renderer)); NEAR_KNOBS for the carpet settings behind (i); L.setCaps({ nearTrees, near })
 */
export const DEVICE_TIERS = [{ name: 'desktop card (3090)', when: (d) => (d.cls ?? classOf(d).cls) === 'desktop', nearTrees: 60000, sinkNear: true, near: 200, screenPx: 8.4e6, atlasRes: 1024, atlasMB: 400, plansMB: 112, rendererMB: 3000, rendererHoldMB: 2600, rendererHardMB: 2850, workers: { worldMB: 12, memoCells: 120000 }, lodRows: 262144, cull: { mb: 600, vis: 6e6, queue: 0.5e6, queueShadow: 0.17e6, qMax: 4e6, clusters: 2e6, clustersShadow: 0.8e6 } }, { name: 'M1, laptops and the rest', when: () => true, nearTrees: 20000, near: 150, screenPx: 3.7e6, atlasRes: 512, atlasMB: 100, plansMB: 112, rendererMB: 3000, rendererHoldMB: 2600, rendererHardMB: 2850, workers: { worldMB: 12, memoCells: 120000 }, lodRows: 131072, cull: { mb: 300, vis: 3e6, queue: 0.18e6, queueShadow: 0.055e6, qMax: 4e6, clusters: 0.8e6, clustersShadow: 0.3e6 } }];   /* atlas: the carpet cells' card atlases, one a library variant (48 x 2 textures x res^2 x 4 B: 384 / 96 MB), booked as the ledger's gpu.atlas */
/* screenPx: the drawing buffer's pixels at most (screen-cap.js): 4K (8.3 M) and a 5120 x 1440 ultrawide on the 3090 tier, 2560 x 1440 on the rest */
/*
 * the S13 audit's leading suspect, not proven): clusters / clustersShadow, a list's visible cluster slots, are also the
 * most one submit can draw (64 triangles a slot; r187 draws min(counter, slots)): 4 M + 4 x 2 M slots was up to 0.5 to 0.8 billion pulled, wind-bent triangles in one submit, far past rule 1 (about 50 ms).
 * The S13 review (a1bef84096c00daa3): the slots hold CANDIDATE clusters before cluster culling (r187 :1050), so they stay wide (3090 2 M / 0.8 M, the rest 0.8 M / 0.3 M; past them whole objects drop);
 * what one submit DRAWS is bounded by the queues (draw args min(counter, queue); Reset always runs with Cull since nostall's setRunsWhole). Now a submit's worst is main x 2 phases + 4 shadow cascades of queues: 3090 0.5 M + 0.17 M (108 M triangles), the rest 0.18 M + 0.055 M (37 M), and a one-off pass 12 M more (pass-cap.js); the tier's frame budget
 * (speed/frame-budget.js, 8 to 32 M) steers the LOD under it, these slots are the hard backstop. queue / queueShadow the same: r187's draw args are min(counter, a batch's queue), so a counter
 * left uncleared (a Reset that did not run) draws every batch's whole queue; the queues together never pass the slots (past them r187 drops that frame's rest, counted in CULL_CAP.pastBy.clusters)
 */
/*
 * cull, the meshlet cullings' budget by device (culling-cap.js setCullBudget): mb, their GPU MB over every list (the ledger's gpu.cull
 * budget: over() reports it as cullOver and holds nothing on it); vis, the near crowns' copies x finest clusters (the scene's visibility; the grove backend's reserves are fitted under it); queue / queueShadow, the work items shared out
 * over a list's kinds (the scene's the larger); qMax, a list's work items at most; clusters, the visible clusters' slots
 */
export const deviceCaps = (d = {}) => { const T = DEVICE_TIERS.find((t) => t.when(d)), C = d.cls ? { cls: d.cls, why: d.why } : classOf(d); return { cls: C.cls, why: C.why, tier: T.name, rendererMB: T.rendererMB ?? 0, rendererHoldMB: T.rendererHoldMB ?? 0, rendererHardMB: T.rendererHardMB ?? 0, workers: T.workers ? { ...T.workers } : null, nearTrees: T.nearTrees, sinkNear: !!T.sinkNear, near: T.near, screenPx: T.screenPx, atlasRes: T.atlasRes, atlasMB: T.atlasMB, plansMB: T.plansMB, lodRows: T.lodRows, cull: { ...T.cull } }; };
/*
 * THE RENDERER'S TOTAL. Chrome kills the renderer
 * on what its whole process holds: the page's heap AND every tile worker's (each its own heap, in the same process; the ledger reported them apart and nothing held on them: res-15 read 3,376 MB
 * in the workers beside the page). rendererBill(caps, scene) is what a tier lets the carpets hold there, by share: the page before the carpets (RENDERER.baseMB, res-15's 896 MB at the cells' start),
 * each heap budget, the store and pool, and the workers (each WORKER_BASE_MB plus WORKER_OWN_K x its masks, world and kept tiles: carpet-residency.js's fit of the res-15 workers). The scene's
 * masks are its own (2 km2 CarpetTest's). A tier with rendererMB sheds card rows over it (createLedger over(): 'renderer', plan: cardCap; never the near band, never the ground). Desktop's 4,096 MB
 * : 3,072 sat under the page's own steady 3,401 and held near at 0; GPU-only shares (the card atlases,
 * the cullings, the near trees' instances on the card) are not the renderer's and are listed apart (gpuMB)
 */
/*
 * V8's pointer compression cage is SHARED by every isolate in a renderer process (V8 9.2 release notes: all isolates in a process
 * share one 4 GB cage, the total V8 heap across all threads capped at 4 GB), so the page's heap and every tile worker's heap together must stay under 4 GB;
 * THE CEILING on every tier: page plus workers 3,000 MB; past holdMB (2,600) mid and far shed and the workers' caches trim; past hardMB (2,850) the ground waits, near never. Four tile workers at most
 * (carpet-tiles.js TILE_WORKERS), each capped (worldMB, memoCells, the kept answers 32 MB)
 */
export const RENDERER = { baseMB: 900, storeMB: 64, cullHeldMB: 64, workerBaseMB: 100, workerOwnK: 1.25, keepMB: 32, worldMB: 128, workers: 4, ceilingMB: 3000, holdMB: 2600, hardMB: 2850, uaEveryMs: 20000, uaFreshMs: 60000, returnGapMB: 400, returnMs: 10000, lowMs: 60000, hardMs: 5000, worldPeakMB: 240, holdFlights: 2 };
/*
 * worldPeakMB: the world a worker holds WHILE it plans one dense tile; the caps trim it only after the tile.
 * So the bill is the steady total (worlds trimmed); its peak adds one world a busy worker: every worker busy, or holdFlights of them under the hold (cell-feed.js FEED.holdFlights)
 */
export function rendererBill(caps = {}, { workers = RENDERER.workers, masksMB = 0, budgets = BUDGETS } = {}) {
  const H = budgets.heap, w = caps.workers ?? {}, near = Math.max(H.near, ((caps.nearTrees ?? 0) * ROW_BYTES.near) / MB), plans = caps.plansMB ?? H.plans;
  const pool = (((caps.nearTrees ?? 0) + (budgets.count?.cardRows ?? 0)) * 12 + 8 * 1024 * 28) / MB, table = Math.max(H.table, ((caps.lodRows ?? 0) * 80) / MB);
  const perWorker = RENDERER.workerBaseMB + RENDERER.workerOwnK * (masksMB + (w.worldMB ?? RENDERER.worldMB) + RENDERER.keepMB);
  const parts = { base: RENDERER.baseMB, library: H.library, near, cards: H.cards, plans, far: H.far, table, store: RENDERER.storeMB, cull: RENDERER.cullHeldMB, pool, workers: perWorker * workers };
  let totalMB = 0; for (const v of Object.values(parts)) totalMB += v;
  const extra = Math.max(0, RENDERER.worldPeakMB - (w.worldMB ?? RENDERER.worldMB));
  return { parts: Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, Math.round(v)])), perWorkerMB: Math.round(perWorker), totalMB: Math.round(totalMB), peakMB: Math.round(totalMB + extra * workers), heldPeakMB: Math.round(totalMB + extra * Math.min(workers, RENDERER.holdFlights)), budgetMB: caps.rendererMB ?? 0, holdMB: caps.rendererHoldMB ?? 0, gpuMB: Math.round((caps.atlasMB ?? 0) + (caps.cull?.mb ?? 0)) };
}
/*
 * THE LOD SERVICE'S TABLE WITH CELLS ON: its instances by the device,
 * every per-instance buffer kept under 85 % of the device's storage binding limit, booked in the ledger as gpu.table (the GPU buffers) and heap.table (three keeps every uploaded array on the heap).
 * LOD_TABLE: the bytes an instance holds in each buffer (cull.js createInstanceCuller and lod-service.js: position, orientation, seen, the two attribute rows at 16 B, state 4 B, the visible lists 3 x 4 B)
 * lodTable({ vendor, maxBufferMB, maxBindingMB }) -> { rows, gpuMB, heapMB, biggestMB, limitMB, cut }
 */
export const LOD_TABLE = { buffers: { pos: 16, quat: 16, seen: 16, attrA: 16, attrB: 16, state: 4, visible: 12 }, share: 0.85 };
export function lodTable(d = {}) {
  const want = deviceCaps(d).lodRows, limitMB = d.maxBindingMB > 0 ? +d.maxBindingMB : 128, B = LOD_TABLE.buffers, big = Object.values(B).reduce((a, b) => (b > a ? b : a), 0), per = Object.values(B).reduce((a, b) => a + b, 0);
  const most = Math.floor((limitMB * LOD_TABLE.share * MB) / big / 64) * 64, rows = Math.max(64, Math.min(want, most)), mb = (b) => +((rows * b) / MB).toFixed(2);
  return { rows, gpuMB: mb(per), heapMB: mb(per - B.visible), biggestMB: mb(big), limitMB, cut: rows < want };
}
export const NEAR_KNOBS = { nearTrees: { min: 5000, max: 120000, step: 5000, label: 'Near trees', plain: 'How many trees draw in full detail around you; fewer is faster, the rest show as cards' }, near: { min: 60, max: 300, step: 10, label: 'Full detail to', plain: 'How far from you trees draw in full detail, in metres; nearer is faster' } };
const ORDER = ['near', 'mid', 'far'], RANK = { near: 0, mid: 1, far: 2 }, MB = 1048576, OWNED = { near: 'near', mid: 'cards' };
/** a cell's bytes in a band: near holds its trees' near rows and its plan, mid its card rows and its plan, far only its share of a skin (counted per 256 m tile) */
export function bytesOfCell(c, band) {
  if (band === 'near') return { near: (c.trees ?? 0) * ROW_BYTES.near, cards: 0, plans: (c.rows ?? 0) * ROW_BYTES.plan };
  if (band === 'mid') return { near: 0, cards: (c.ours ?? c.rows ?? 0) * ROW_BYTES.card, plans: (c.rows ?? 0) * ROW_BYTES.plan };
  return { near: 0, cards: 0, plans: 0 };
}
/** the distance from the eye to a cell's square (0 inside it) */
export const distTo = (c, eye) => { const h = c.half ?? 32, ax = Math.abs(eye.x - c.x) - h, az = Math.abs(eye.z - c.z) - h, dx = ax > 0 ? ax : 0, dz = az > 0 ? az : 0; return Math.sqrt(dx * dx + dz * dz); };   /* no Math.hypot or Math.max: the probe saw them box numbers on every cell a tick */
export function createLedger({ budgets: budgets0 = BUDGETS, bands: bands0 = BANDS, leave = LEAVE, holdMs = HOLD_MS, dwellMs = DWELL_MS, bytesOf = bytesOfCell, caps = null, pageHeapMB = defaultPageHeap, pageLimitMB = defaultPageLimit, uaMemory = defaultUA, clock = () => (globalThis.performance?.now?.() ?? Date.now()) } = {}) {
  const budgets = { ...budgets0, heap: { ...budgets0.heap }, gpu: { ...budgets0.gpu }, count: { ...budgets0.count } };   /* each ledger its own copy: the page sets gpu.atlas by device and must not change BUDGETS */
  const bands = { ...bands0, ...(caps?.near ? { near: +caps.near } : {}) };
  const state = new Map(), inBand = { near: new Set(), mid: new Set(), far: new Set() }, owners = [], S = { flips: 0, held: 0, returns: 0, admits: 0, drops: 0, overTicks: 0, seq: 0, tick: 0, churnBytes: 0, firstAt: null, lastAt: null, maxAdmits: 0, worstDeficitMs: 0, coveredNear: Infinity, blank: 0 }, used = { near: 0, cards: 0, plans: 0, nearTrees: 0, cardRows: 0, memberTrees: 0 }, farTiles = new Map(), C = { ...BUDGETS.count, ...(budgets.count ?? {}), ...(caps?.nearTrees ? { nearTrees: +caps.nearTrees } : {}) };
  const EV = { ...EVICT, ...(budgets.evict ?? {}) }, resid = { near: createResidency({ limitMB: budgets.heap.near, holdMs, high: EV.high, low: EV.low }), mid: createResidency({ limitMB: budgets.heap.cards, holdMs, high: EV.high, low: EV.low }) };
  const CAND = [], AHEAD = { x: 0, z: 0 }, CK = { ...CARD_KEEP, r0: Math.min(CARD_KEEP.r0, bands.near) }; let r0 = CK.r0, r0At = -Infinity, short = 0, rekeeps = 0;
  /* a card cell's level, its rows kept 1 / 2^level: from its distance, held while within lag of its band (no flicker at a border) */
  const levelOf = (st) => { const x = Math.max(0, 2 * Math.log2(Math.max(1, st.d) / r0) + (st.back ? CK.backLevels : 0)); let L = st.lvl ?? Math.floor(x); if (x < L - CK.lag || x >= L + 1 + CK.lag) L = Math.floor(x); return Math.min(CK.maxLevel, Math.max(0, L)); };
  const keepRows = (c, L) => { const n = c.ours ?? c.rows ?? 0; return L ? Math.ceil(n / 2 ** L) : n; };
  const wantOf = (d) => (d < bands.near ? 'near' : d < bands.mid ? 'mid' : d < bands.far * (S.farK ?? 1) ? 'far' : null);   /* S.farK: the shed order's step 1b */
  const ext = (name, key) => { let mb = 0; for (const o of owners) if (o.name === name) { try { mb += +(o.report()?.[key] ?? 0) || 0; } catch { /* an owner that cannot answer counts 0 */ } } return mb; };
  let EXT = null;   /* the owners' own numbers, read once a tick */
  const extOf = () => EXT ?? { library: ext('library', 'heapMB'), near: ext('near', 'heapMB'), cards: ext('cards', 'heapMB'), plans: ext('plans', 'heapMB'), far: ext('far', 'heapMB'), table: ext('table', 'heapMB') };
  /*
 * the cells held 106-109 MB of the 112 MB plans share, the tile store 3-6 MB; each tile that landed tipped the share over and NEAR FIRST pushed some 20 shown cells
 * out to pay for it, 'mid budget' the same). The store is billed apart (rendererBill's store, RENDERER.storeMB, the feed's storeMaxMB): a 'plans' owner counts against the cells' plans share only
 * past that allowance (budgets.storeAllowMB)
 */
  const storeAllow = () => (budgets.storeAllowMB ?? RENDERER.storeMB);
  const heapOf = () => { const E = extOf(), sp = E.plans - storeAllow(); return { library: E.library, near: used.near / MB + E.near, cards: used.cards / MB + E.cards, plans: used.plans / MB + (sp > 0 ? sp : 0), far: (farTiles.size * SKIN_BYTES) / MB + E.far, table: E.table }; };
  const nearCap = () => { const fr = S.frameRows ?? 0, dc = S.dropCap != null && S.dropCap < fr ? fr : S.dropCap, c = dc != null && dc < C.nearTrees ? dc : C.nearTrees, h = Math.min(S.hisRows ?? 0, C.nearTrees), m = c > h ? c : h; return Math.floor(h + (m - h) * (S.nearKeep ?? 1)); };   /* thinned (the shed order's step 3), the cap goes down with it: the rows let go are not filled again by the next cells */
  /*
 * NEAR FIRST. Over the renderer's line the card rows shed (cardCap: 15 %
 * a second, never under a quarter, back 10 % a second under releaseShare of the line), the farthest and smallest on screen first; the near band never sheds for it
 */
  const cardCap = () => (S.cardCap != null ? Math.min(C.cardRows, S.cardCap) : C.cardRows);
  /*
 * the renderer's shed binds the card cells PAST
 * the near radius; a cell inside it answers only to the device's count (C.cardRows), as the near band never sheds for the renderer either. The farthest and smallest go first, to the floor
 */
  const cardsInside = () => { let n = 0; for (const o of inBand.mid) if (o.d < bands.near) n += o.snap?.rows ?? 0; return n; };
  const capFor = (st) => (st && st.d < bands.near ? C.cardRows : cardCap());
  /*
 * gb-stall-18: the near MEMBER rows (coral kinds: their solid copies are the cullings' untagged entries) held to what the device's cull budget leaves them (culling-cap.js
 * memberRowCap, set by the page: setCaps({ memberTrees })); past it a cell with members stays cards, the smallest on screen first (rk)
 */
  const memberCap = () => (C.memberTrees != null ? C.memberTrees : Infinity);   /* gb-stall-19: 0 is a real cap (the cull budget full: no near member rows); null only for none */
  const countFits = (c, band) => { if (band === 'near') return used.nearTrees + (c.trees ?? 0) <= nearCap() && (!(c.memberTrees > 0) || used.memberTrees + c.memberTrees <= memberCap()); if (band !== 'mid') return true; const st = state.get(c.id), ok = used.cardRows + keepRows(c, st ? levelOf(st) : 0) <= capFor(st); if (!ok) short++; return ok; };
  /*
 * 'near first' every time a card cell stepped up to near): what a move ADDS, its bytes in the band less what it books where it is now. A cell's plans are the same
 * near or in cards, so a card cell going near adds no plans; fits and roomNear counted them twice and pushed card cells out for plans no one needed
 */
  const addOf = (c, band) => { const b = bytesOf(c, band), st = state.get(c.id), o = st?.band && st.band !== band && st.band !== 'far' ? st.snap?.b : null; return o ? { near: b.near - o.near, cards: b.cards - o.cards, plans: b.plans - o.plans } : b; };
  /*
 * a step is judged by what it ADDS to
 * each share; one that adds nothing to a share (card -> near adds no plans and frees cards) never fails on it (the floor's room stays the floor's: cardsFor)
 */
  const shareOK = (h, d, lim) => d <= 0 || h + d <= lim, limOfShare = (k) => budgets.heap[k];
  const fits = (c, band) => { if (band === 'far') return true; const b = addOf(c, band), h = heapOf(); return countFits(c, band) && shareOK(h.near, b.near / MB, limOfShare('near')) && shareOK(h.cards, b.cards / MB, limOfShare('cards')) && shareOK(h.plans, b.plans / MB, limOfShare('plans')); };
  const tileOf = (c) => c.tile256 ?? `${Math.floor(c.x / SKIN_TILE)},${Math.floor(c.z / SKIN_TILE)}`;
  /* what a cell holds is SNAPSHOT when it enters a band and that snapshot is what leaves (S13 review of 68c1433a3, medium: a cell's rows re-counted while resident, after an edit, made the counts drift for good) */
  const nearShare = (st) => (st.him ? 1 : S.nearKeep ?? 1);
  const snapOf = (st, band) => { const c = st.c, L = band === 'mid' ? (st.lvl ?? 0) : 0, th = band === 'mid' ? st.th ?? 1 : 1, b0 = bytesOf(c, band), b = th < 1 ? { ...b0, plans: b0.plans * th, cards: b0.cards * Math.min(1, th * 2 ** L) } : b0, nk = band === 'near' ? nearShare(st) : 1; return { nk, b: L ? { ...b, cards: b.cards / 2 ** L } : nk < 1 ? { ...b, near: b.near * nk } : b, trees: nk < 1 ? Math.ceil((c.trees ?? 0) * nk) : c.trees ?? 0, mt: nk < 1 ? Math.ceil((c.memberTrees ?? 0) * nk) : c.memberTrees ?? 0, rows: band === 'mid' ? Math.min(keepRows(c, L), th < 1 ? Math.ceil((c.ours ?? c.rows ?? 0) * th) : Infinity) : c.ours ?? c.rows ?? 0, tile: tileOf(c), lvl: L }; };   /* a card cell books its share (CARD_KEEP) */
  const add = (st, band, sign) => { if (!band) return; const s = sign > 0 ? (st.snap = snapOf(st, band)) : (st.snap ?? snapOf(st, band)); if (sign < 0) st.snap = null;
    used.near += sign * s.b.near; used.cards += sign * s.b.cards; used.plans += sign * s.b.plans; if (band === 'near') { used.nearTrees += sign * s.trees; used.memberTrees += sign * (s.mt ?? 0); } if (band === 'mid') used.cardRows += sign * s.rows;
    if (band !== 'far') return; const t = s.tile, n = (farTiles.get(t) ?? 0) + sign; if (n > 0) farTiles.set(t, n); else farTiles.delete(t); };   /* a 256 m skin is held while any far cell lies in it */
  /* a resident a count may push one band out: one already past its band's leave radius, or one receding (farther in 3 s than now) and clearly farther than the cell that wants in;
   * never one the eye is still coming towards, so on a straight flight a cell pushed out never comes back */
  const gone = (o) => o.d > bands[o.band] * leave, receding = (o) => o.f > o.d + 1, young = (o, now) => now - (o.inAt ?? -Infinity) < dwellMs;   /* young: in its band under dwellMs: never pushed out for room */
  /*
 * the rank is the cell's screen area in the view, so the nearer of now and 3 s ahead (r) for a cell in view, and after every cell in
 * view for one behind the eye (backIn/backOut hysteresis; the cell the eye stands on is never behind)
 */
  const backOf = (st, eye) => { if (eye.view) { const c = st.c, g = eye.boundsOf ? eye.boundsOf(c) : null; return outOfFrame(eye.view, st.back ? eye.view.in : eye.view.out, c.x, c.z, c.half ?? 32, g ? g[0] : 0, g ? g[1] : c.topH ?? 12); }   /* the real frame where the page gives it (eye.view: viewFrame; eye.boundsOf(c) -> [lowest ground, highest crown]) */
    if (eye.fx == null) return false; const dx = st.c.x - eye.x, dz = st.c.z - eye.z, l = Math.sqrt(dx * dx + dz * dz); if (l < (st.c.half ?? 32) * 1.5) return false; const cs = (dx * eye.fx + dz * eye.fz) / l; if (eye.hf > 0) { const a = Math.min(Math.PI, eye.hf + (st.back ? VIEW.inDeg : VIEW.outDeg) * Math.PI / 180); return cs < Math.cos(a); } return st.back ? cs < CK.backOut : cs < CK.backIn; };   /* eye.hf: the camera's horizontal half-angle (the residency's): off the frame, with a margin a slow turn does not cross; without it, behind (105 degrees) as before */
  /* a near cell in the margin round the frame (not in it): after every one in it, before those off view */
  const marginal = (c, eye) => { if (!eye.view?.zero) return false; const g = eye.boundsOf ? eye.boundsOf(c) : null; return outOfFrame(eye.view, eye.view.zero, c.x, c.z, c.half ?? 32, g ? g[0] : 0, g ? g[1] : c.topH ?? 12); };
  const rk = (o) => o.k;   /* r x rankK, after every cell in view for one off it: worked out once a tick in plan() */   /* gb-stall-17: the distance scaled by the cell's plants' size (rankK): its order is its size on screen */
  /*
 * the rehearsal's per-cell trace: a cell inside the near radius, receding a metre, was pushed out by the end-of-tick count rule and taken back
 * by noBlank in the same tick, pushing farther cells out ('cards') that came back the next: every tick, about 30 a cell a minute). Over the card rows, the cards smallest on screen (behind first, then
 * farthest) step one level thinner first (still shown); a thinned cell is not thickened again for calmMs
 */
  let floorN = 0;   /* gb-cull-563: card cells inside the near radius held past the shares (cardsFor's floor) */
  const TL = [];
  function thinFor(need, now, out, not = null, inner = false) { if (!(need > 0)) return 0; const list = TL; list.length = 0; for (const o of inBand.mid) if (o !== not && (inner || o.d >= bands.near) && (o.lvl ?? 0) < CK.maxLevel) list.push(o);   /* inner: at the device's count the cells inside the near radius thin too, before any goes blank */ list.sort((a, b) => rk(b) - rk(a) || a.seq - b.seq);
    let got = 0, n = 0; for (const o of list) { if (got >= need || n >= CK.perTick) break; const r0w = o.snap?.rows ?? 0; add(o, 'mid', -1); o.lvl = (o.lvl ?? 0) + 1; o.thinAt = now; add(o, 'mid', 1); got += r0w - o.snap.rows; out.rekeep.push([o.c.id, 2 ** -o.lvl]); n++; }
    S.thins = (S.thins ?? 0) + n; list.length = 0; return got; }
  const outRank = (o) => (gone(o) ? 2 : receding(o) ? 1 : 0), bySeq = (a, b) => a.seq - b.seq;   /* ties in the order the cells were first met, as when every search walked the whole map */
  /* NEVER BLANK: a cell inside the near radius that waits for near shows its cards: it has first claim on card rows, the card cells farthest out (gone or going first) step out to their far skins */
  /*
 * Q3: who may give its cards, sorted ONCE a tick (a cell that comes into cards meanwhile is young: never a
 * donor; one that left is skipped by its band)
 */
  const CP = []; let DN = null, DNt = -1; const donors = (now) => { if (DNt !== S.tick || !DN) { DNt = S.tick; DN = []; for (const o of inBand.mid) if (o.d >= bands.near && !young(o, now)) DN.push(o); DN.sort((a, b) => outRank(b) - outRank(a) || rk(b) - rk(a) || a.seq - b.seq); } return DN; };
  /*
 * THE FLOOR IS FOR WHAT HE SEES: while the
 * renderer is over, an off-view cell holds cards only inside the shares, and comes back to them only with a tenth of each to spare (else it would swap with the next)
 */
  const thOf = (o) => (o.d < THIN.ringM ? THIN.near : THIN.far);
  function setThin(o, s, out, down = false) { if ((o.th ?? 1) === s || (down && (o.th ?? 1) < s)) return; if (o.band === 'mid') add(o, 'mid', -1); o.th = s; if (o.band === 'mid') add(o, 'mid', 1); out.thin.push([o.c.id, s]); }
  /* cards for an off-view cell inside the near radius, thin, inside the shares: room from the cards past the near radius (furthest and smallest first), then from thin cells past the ring; -> done */
  function thinCards(o, now, out) {
    let s = thOf(o); const b = bytesOf(o.c, 'mid'), rows = () => Math.ceil((o.c.ours ?? o.c.rows ?? 0) * s), B = budgets.heap, sn = o.band === 'near' ? o.snap?.b.plans ?? 0 : 0;
    const room = () => { const h = heapOf(); return used.cardRows + rows() <= C.cardRows && h.plans + (b.plans * s - sn) / MB <= B.plans && h.cards + (b.cards * s) / MB <= B.cards; };
    if (!room()) for (const q of donors(now)) { if (q.band !== 'mid') continue; move(q, 'far', now, out, 'offview'); if (room()) break; }
    if (!room() && o.d < THIN.ringM) { const L = []; for (const q of inBand.mid) if (q.back && q.d >= THIN.ringM && q.d < bands.near) L.push(q); L.sort((x, y) => rk(y) - rk(x) || x.seq - y.seq); for (const q of L) { setThin(q, THIN.least, out, true); if (room()) break; } }
    if (!room() && !(o.d < THIN.ringM)) s = THIN.least; if (used.cardRows + rows() > C.cardRows) return false;   /* the device's rows bind above all */ o.th = s; move(o, 'mid', now, out, 'thin'); out.thin.push([o.c.id, s]); S.thinned = (S.thinned ?? 0) + 1; return true; }
  const offRoom = (o) => { const h = heapOf(), b = addOf(o.c, 'mid'), B = budgets.heap; return countFits(o.c, 'mid') && h.plans + b.plans / MB <= B.plans * 0.9 && h.cards + b.cards / MB <= B.cards * 0.9; };
  function offFloor(now, out) { const h0 = heapOf(), B = budgets.heap; if (h0.plans <= B.plans && h0.cards <= B.cards) return; const L = []; for (const o of inBand.mid) if (o.back) L.push(o); L.sort((a, b) => rk(b) - rk(a) || a.seq - b.seq); const over1 = () => { const h = heapOf(); return h.plans > B.plans || h.cards > B.cards; };
    for (const o of L) if (o.d < bands.near) { if (!over1()) return; setThin(o, thOf(o), out, true); }   /* thinner first */
    if (over1()) for (const o of donors(now)) { if (!over1()) return; if (o.band === 'mid') move(o, 'far', now, out, 'offview'); }
    for (const o of L) { if (!over1()) return; if (o.band !== 'mid') continue; if (o.d >= bands.near) { move(o, 'far', now, out, 'offview'); S.offFloor = (S.offFloor ?? 0) + 1; } else if (o.d >= THIN.ringM) setThin(o, THIN.least, out, true); } }
  /* a thin cell back in the frame (or the renderer back under): its whole plan again, the largest on screen first; */
  function fillThin(RO, now, out) { if (S.lean) return; let leans = 0; const L = []; for (const o of inBand.mid) if ((o.th ?? 1) < 1 && !(RO && o.back)) L.push(o); if (!L.length) return; L.sort((a, b) => rk(a) - rk(b) || a.seq - b.seq); const B = budgets.heap, F = budgets.floorShare ?? FLOOR_SHARE;
    for (const o of L) { const h = heapOf(), d = (bytesOf(o.c, 'mid').plans - (o.snap?.b.plans ?? 0)) / MB; if (h.plans + d > B.plans * (o.d < bands.near ? F : 1)) break; if (o.lean) { if (leans++ >= LEAN_BACK) continue; o.lean = false; S.leanN--; } setThin(o, 1, out); } }
  function cardsFor(st, now, out, onlyBack = false) {
    if (st.d >= bands.near && st.leftAt.mid != null && now - st.leftAt.mid < holdMs) return false; if (now < (st.noCards ?? 0)) return false; if (fits(st.c, 'mid')) return true; if (st.d >= bands.near) return false;
    if (keepRows(st.c, levelOf(st)) > capFor(st)) { short++; return false; } thinFor(used.cardRows + keepRows(st.c, levelOf(st)) - capFor(st), now, out, st); if (fits(st.c, 'mid')) return true;
    const pool = CP; pool.length = 0; for (const o of donors(now)) if (o.band === 'mid' && o.r > st.r * leave + 8 && (!onlyBack || o.back)) pool.push(o);
    /*
 * the pool was pushed out and
 * then the near cell still did not fit (its rows past what the pool frees, or its bytes past the cards or plans budget), so the pushed cells (inside half the mid band: no hold) came straight back.
 * Now a dry run first: nothing is pushed out unless the cell then fits
 */
    /*
 * the dry run freed only CARD ROWS, so a cell inside the
 * near radius refused for the PLANS share (or the cards share) never pushed a card cell out, and stood blank while 162 card cells past the near radius held 43 MB of plans (node: _blank-sim).
 * It now frees whatever the cell is short of: rows, plans and card bytes, the smallest on screen first
 */
    const L = levelOf(st), need = used.cardRows + keepRows(st.c, L) - capFor(st), b = addOf(st.c, 'mid'), h = heapOf(), B = budgets.heap, needP = (h.plans - B.plans) * MB + b.plans, needC = (h.cards - B.cards) * MB + b.cards; let fr = 0, fc = 0, fp = 0, k = 0;
    for (; k < pool.length && (fr < need || fp < needP || fc < needC); k++) { const s = pool[k].snap; fr += s?.rows ?? 0; fc += s?.b.cards ?? 0; fp += s?.b.plans ?? 0; }
    if (fr < need || h.near + b.near / MB > B.near || h.cards + (b.cards - fc) / MB > B.cards || h.plans + (b.plans - fp) / MB > B.plans) {
      /*
 * THE FLOOR (same day): the cells inside the near radius alone can need more plans than the share. One that nothing farther can make room for
 * takes its cards past the share, up to floorShare of it, nearest first (noBlank's order): Counts (card rows) still bind
 */
      /* the device's card rows short even with every farther cell gone: the cards inside the near radius thin evenly for it, only when that makes the room */
      if (fr < need && st.d < bands.near) { let can = 0; for (const o of inBand.mid) if (o !== st) can += (o.snap?.rows ?? 0) * (1 - 2 ** ((o.lvl ?? 0) - CK.maxLevel)); if (fr + can >= need + 64) { thinFor(need - fr, now, out, st, true); if (fits(st.c, 'mid')) return true; } }
      const F = budgets.floorShare ?? FLOOR_SHARE; if (fr >= need && st.d < bands.near && !(S.ro && st.back) && h.cards + (b.cards - fc) / MB <= B.cards * F && h.plans + (b.plans - fp) / MB <= B.plans * F) { for (let i = 0; i < k; i++) move(pool[i], 'far', now, out, 'cards'); S.floorAdmits = (S.floorAdmits ?? 0) + 1; st.floor = true; floorN++; return true; }
      short++; return false; }
    for (let i = 0; i < k; i++) move(pool[i], 'far', now, out, 'cards'); return fits(st.c, 'mid');
  }
  /* a near cell pushed out by a count: to its cards (inside the near radius it claims room, never blank), else to far */
  const outOfNear = (o, now, out, why) => { if (S.dropCap != null) o.nearTill = now + SHED.nearMs; const k = o.d < bands.near ? cardsFor(o, now, out) : countFits(o.c, 'mid'); move(o, k ? 'mid' : 'far', now, out, why); };
  /*
 * NEAR FIRST: a near cell that fits the near count but not the heap budgets takes the
 * plans of card cells outside the near radius, behind and farthest first; a dry run first (nothing moves unless the near cell then fits)
 */
  const RN = [];
  function roomNear(st, now, out) { const b = addOf(st.c, 'near'), h = heapOf(), B = budgets.heap, needP = b.plans > 0 ? h.plans + b.plans / MB - B.plans : 0, needN = h.near + b.near / MB - B.near; if (needN > 0 || !(needP > 0)) return false;   /* H1: by its delta */
    const pool = RN; pool.length = 0; for (const o of inBand.mid) if (o.d >= bands.near && !young(o, now) && rk(o) > rk(st) * leave + 8) pool.push(o);   /* only a card cell clearly smaller on screen (its rank past the near cell's x 1.25: screen size x 0.8) and in its band 2 s or more */ pool.sort((a, c) => rk(c) - rk(a) || a.seq - c.seq);
    let fp = 0, k = 0; for (; k < pool.length && fp < needP; k++) fp += (pool[k].snap?.b.plans ?? 0) / MB; if (fp < needP) { pool.length = 0; return false; }
    for (let i = 0; i < k; i++) move(pool[i], 'far', now, out, 'near first'); S.nearFirst = (S.nearFirst ?? 0) + k; S.nfFrom ??= {}; S.nfFrom[st.band ?? 'none'] = (S.nfFrom[st.band ?? 'none'] ?? 0) + 1; pool.length = 0; return true; }
  const INNER = [];   /* Q3: this tick's cells inside the near radius (three scans of every cell a tick were a third of plan() at rest) */
  const BL = [];   /* Map iterators were 20 MB in 600 m): the state walked by forEach, lists kept */
  function noBlank(now, out) { const list = BL; list.length = 0; for (const o of INNER) if (o.band !== 'near' && o.band !== 'mid' && !o.hid ) list.push(o); if (!list.length) return; list.sort((a, b) => a.r - b.r); for (let i = 0; i < list.length; i++) { const o = list[i]; if (S.ro && o.back) { if (offRoom(o)) move(o, 'mid', now, out, 'cards'); else thinCards(o, now, out); } else if (cardsFor(o, now, out)) move(o, 'mid', now, out, 'cards'); } list.length = 0; }
  /* BESIDE HIM FIRST: a cell within */
  const HP = [];
  function roomBeside(st, now, out) { const pool = HP; pool.length = 0; for (const o of inBand.near) if ((!o.him || o.d > NEAR_HIM_M || rankK(o.c) > 1 || (o.k >= 5e4 && st.k < 5e4)) && rk(o) > rk(st) * leave + 8) pool.push(o);   /* and of those only kept by the margins: past 60 m on the way out, or beside the frame, not in it */ pool.sort((a, b) => outRank(b) - outRank(a) || rk(b) - rk(a) || a.seq - b.seq);
    const b = addOf(st.c, 'near'), h = heapOf(), T = st.c.trees ?? 0, mt = st.c.memberTrees ?? 0; let n = used.nearTrees + T - nearCap(), mb = h.near + b.near / MB - budgets.heap.near, m = mt > 0 ? used.memberTrees + mt - memberCap() : 0, k = 0;
    for (; k < pool.length && (n > 0 || mb > 0 || m > 0); k++) { const s = pool[k].snap; n -= s?.trees ?? 0; mb -= (s?.b.near ?? 0) / MB; m -= s?.mt ?? 0; } if (n > 0 || mb > 0 || m > 0) { pool.length = 0; return false; }
    for (let i = 0; i < k; i++) { outOfNear(pool[i], now, out, 'beside'); pool[i].gave = true; } pool.length = 0; S.beside = (S.beside ?? 0) + k; if (!fits(st.c, 'near') && countFits(st.c, 'near')) roomNear(st, now, out); return fits(st.c, 'near'); }
  const PUSHED = new Set(['cards', 'count', 'near first', 'budget']);
  /*
 * enter at S, leave at S x 0.8): a card cell pushed out for room comes back only when its screen size has grown by the margin (its rank under the one it had x 0.8), or when it fits
 * with room to spare (reserveShare of the plans and card rows left after it): no cell taken back to be pushed by the next near cell
 */
  const backOK = (st) => { if (st.pushR == null || budgets.pushBack === false) return true; if (rk(st) * leave <= st.pushR) { S.backRank = (S.backRank ?? 0) + 1; return true; } if (roomy(st.c)) { S.backRoom = (S.backRoom ?? 0) + 1; return true; } return false; };
  const roomy = (c) => { const R = budgets.reserveShare ?? 0.1, b = bytesOf(c, 'mid'), h = heapOf(), B = budgets.heap; return used.cardRows + keepRows(c, 0) <= cardCap() * (1 - R) && h.plans + b.plans / MB <= B.plans * (1 - R) && h.cards + b.cards / MB <= B.cards * (1 - R); };
  function move(st, to, now, out, why) {
    const c = st.c, from = st.band; if (from === to) return; add(st, from, -1); if (st.floor && to !== 'mid') { st.floor = false; floorN--; }   /* a floor cell that leaves its cards is an ordinary cell again */
    if (from === 'mid' && to === 'far' && (why === 'cards' || why === 'count' || (why === 'near first' && budgets.nearFirstWait !== false))) {   /* a card cell that gave its plans to a near cell waited for nothing and came straight back, to give them again */
     st.pushes = (st.pushes ?? 0) + 1; st.pushedTill = now + holdMs * 2 ** Math.min(3, st.pushes - 1); } else if (why === 'left' || why === 'gone') { st.pushes = 0; st.pushR = null; }
    if (from && from !== 'far' && to === 'far' && PUSHED.has(why)) st.pushR = rk(st); else if (to === 'mid' || to === 'near') st.pushR = null;   /* the rank it had when pushed out for room: its band's edge for it until its screen size grows past it by the margin */   /* pushed out for room, it waits (10, 20, 40, 80 s), never back the same tick */
    if (from && (!to || RANK[to] > RANK[from])) { for (const b of ['near', 'mid', 'far']) if (RANK[b] >= RANK[from] && (!to || RANK[b] < RANK[to])) st.leftAt[b] = now;   /* every band it passes out of */ out.drop.push([c.id, from, to, why]); S.drops++; }
    if (to && (!from || RANK[to] < RANK[from])) { const t = st.leftAt[to], gave = to === 'near' && st.gave === true; if (gave) { st.gave = false; S.gaveBack = (S.gaveBack ?? 0) + 1; }   /* counted apart (near-floor-test, mb-ledger-test 2) */ else if (t != null) { if (now - t < holdMs) S.flips++; else S.returns++; } out.admit.push([c.id, to]); S.admits++;
      if (!gave) st.adm[to] = (st.adm[to] ?? 0) + 1; S.maxAdmits = Math.max(S.maxAdmits, st.adm[to] ?? 0); const b = bytesOf(c, to); S.churnBytes += b.near + b.cards + b.plans; }
    if (st.lean && to !== 'mid') { st.lean = false; S.leanN--; } if (to === 'mid' && S.lean && (!from || from === 'far') && st.d < bands.near && (st.th ?? 1) === 1) { st.th = LEAN; st.lean = true; S.leanN = (S.leanN ?? 0) + 1; out.thin.push([st.c.id, LEAN]); }   /* M3 */
    if (to !== 'mid' && st.th < 1) { st.th = 1; out.thin.push([st.c.id, 1]); } if (from) inBand[from].delete(st); if (to) inBand[to].add(st); st.band = to; st.outSince = null; if (to) st.inAt = now; if (to === 'mid') { st.lvl = levelOf(st); out.keep.set(st.c.id, 2 ** -st.lvl); } else if (to === 'near') { if (nearShare(st) < 1) out.keep.set(st.c.id, nearShare(st)); else out.keep.delete(st.c.id); } add(st, to, 1);   /* a near cell while the ring is thinned: drawn at its share (the shed order's step 3) */   /* the band sets: every per-candidate search walks one band, never every cell (5 x: 10 ms a tick was O(candidates x cells)) */
  }
  /*
 * the renderer's reading is the lowest of a WHOLE MINUTE, so a step a second ran every step to its floor before the first one could show. What is expected is that
 * low, moved by what the cells have let go of (or taken) since it was read; steps 1b, 2 and 3 stop once that is under the line, and go on only when the reading itself says it was not enough
 */
  const expectedMB = (o) => (o.rendererLowMB == null ? null : o.rendererLowMB + bookedMB() - (o.rendererBookedMB ?? 0)), mustShed = (o) => { const e = expectedMB(o); return e == null || e > (o.rendererLineMB ?? 0); };
  /* step 3 only where it pays: past the renderer's whole BUDGET (rendererMB, the last line before the 4 GB cage; past the hard line cells are held already), and only if the near rows it can let go of would bring it under (the near rows are 320 B each: the whole ring at NEAR_KEEP.min frees 12 MB on the */
  const nearPays = (o) => { const k = S.nearKeep ?? 1, can = ((used.nearTrees * ROW_BYTES.near) / MB) * (1 - NEAR_KEEP.min / k), past = (o.rendererHardLowMB ?? 0) - (+budgets.rendererMB || Infinity); return past > 0 && past <= can; };
  /* the way back waits (SHED): a shed soon after a return says the room did not last */
  const shedNow = (now) => { if (now - (S.backAt ?? -Infinity) < SHED.againMs) { S.loops = (S.loops ?? 0) + 1; S.backWait = Math.min(SHED.waitMost, S.backWait ? S.backWait * 2 : SHED.waitMs); S.backAt = null; } S.lastShed = now; };
  const mayReturn = (now) => { if (now - (S.lastShed ?? -Infinity) < (S.backWait ?? 0)) return false; if (S.backWait && now - S.lastShed > SHED.waitMost * 2) S.backWait = 0; return true; };
  /* THE SHED ORDER (VIEW, NEAR_KEEP above): one step a second while the renderer is over; the way back near first. Step 2 is the card cap's (S.cardCap, below): it acts when steps 1 has nothing */
  function shedOrder(RO, now, out) {
    S.offView = 0; for (const o of inBand.near) if (o.back) S.offView++;
    if (RO && now - (S.orderAt ?? -Infinity) >= 1000) {
      if (S.offView > 0) { S.orderAt = now; S.shedStep = 1; const L = [...inBand.near].filter((o) => o.back && !young(o, now)).sort((a, b) => rk(b) - rk(a) || a.seq - b.seq);
        let n = 0; for (const o of L) { if (n >= VIEW.perShed) break; if (o.d < bands.near ? !(cardsFor(o, now, out, true) ? (move(o, 'mid', now, out, 'offview'), true) : thinCards(o, now, out)) : true) move(o, o.d >= bands.near && countFits(o.c, 'mid') && fits(o.c, 'mid') ? 'mid' : 'far', now, out, 'offview'); o.leftAt.near = null;   /* let go for the view, not for distance: seen again it comes back at once (a 3 s glance left plants missing up to 10 s) */ n++; }   /* its cards only from room or other off-view cells: never from a cell in view */ S.offShed = (S.offShed ?? 0) + n; S.cardsWait = now; return; }
      const ov = over(); if (!mustShed(ov)) { S.shedStep = 0; return; }
      if ((S.farK ?? 1) > FAR_KEEP.min) { S.orderAt = now; S.shedStep = 1.5; shedNow(now); S.farK = Math.max(FAR_KEEP.min, (S.farK ?? 1) * FAR_KEEP.step); S.farThins = (S.farThins ?? 0) + 1; return; }   /* 1b: the far band before any card */
      let past = 0; for (const o of inBand.mid) if (o.d >= bands.near) past++; const cardsDry = past === 0;   /* step 3 only when no card cell past the near radius is left to give way */
      if (cardsDry && nearPays(ov) && now - (S.shedAt ?? -Infinity) >= 1000 && (S.nearKeep ?? 1) > NEAR_KEEP.min) { S.orderAt = now; S.shedStep = 3; shedNow(now); setNearKeep(Math.max(NEAR_KEEP.min, (S.nearKeep ?? 1) * NEAR_KEEP.step), out); S.nearThins = (S.nearThins ?? 0) + 1; return; }
      S.shedStep = 2; return; }
    if (!RO && (S.nearKeep ?? 1) < 1 && now - (S.orderAt ?? -Infinity) >= 1000 && mayReturn(now)) { const o = over(), stepMB = ((used.nearTrees || 0) * NEAR_KEEP.back * ROW_BYTES.near) / MB;
      if (o.rendererLowMB == null || o.rendererLineMB == null || expectedMB(o) + stepMB < (o.rendererBackMB ?? o.rendererLineMB)) { S.orderAt = S.backAt = now; setNearKeep(Math.min(1, (S.nearKeep ?? 1) + NEAR_KEEP.back), out); S.nearBacks = (S.nearBacks ?? 0) + 1; } }
    else if (!RO && (S.nearKeep ?? 1) >= 1 && S.cardCap == null && (S.farK ?? 1) < 1 && now - (S.orderAt ?? -Infinity) >= 1000 && mayReturn(now)) { const o = over();   /* the far reach last of all, once the near ring and the cards are whole */
      if (o.rendererLowMB == null || o.rendererBackMB == null || expectedMB(o) < o.rendererBackMB) { S.orderAt = S.backAt = now; S.farK = Math.min(1, (S.farK ?? 1) + FAR_KEEP.back); if (S.farK > 0.999) S.farK = 1; S.farBacks = (S.farBacks ?? 0) + 1; } } }
  /* every near cell re-booked and drawn again at the ring's share (rows kept by a stable even share of each cell: cell-draw.js groupRows) */
  function setNearKeep(k, out) { if (k > 0.999) k = 1; if (k === (S.nearKeep ?? 1)) return; S.nearKeep = k; nearShares(out); }
  /* a near cell whose share is no longer the one it is drawn at: booked and drawn again */
  function nearShares(out) { S.mixed = false; for (const o of inBand.near) { const k = nearShare(o); if (k < 1) S.mixed = true; if ((o.snap?.nk ?? 1) === k) continue; add(o, 'near', -1); add(o, 'near', 1); if (!out.keep.has(o.c.id)) out.rekeep.push([o.c.id, k, 'near']); else out.keep.set(o.c.id, k); } }
  /* Q3: the waiting cells by rank, sorted as plain numbers (the rank to 1/64 m, then the order offered): a tenth of a comparison sort's time over 2,300 cells */
  let SK = new Float64Array(1024); const SC = [];
  function sortCand(A) { const n = A.length; if (n < 2) return; if (SK.length < n) SK = new Float64Array(n * 2); const K = SK.subarray(0, n); for (let i = 0; i < n; i++) { SC[i] = A[i]; K[i] = Math.round(A[i].k * 64) * 1048576 + i; } K.sort(); for (let i = 0; i < n; i++) A[i] = SC[K[i] % 1048576]; SC.length = 0; }
  function plan(cells, eye, now) {
    const sp = Math.hypot(eye.vx ?? 0, eye.vz ?? 0), k = sp ? Math.min(sp * AHEAD_S, AHEAD_M) / sp : 0, lead = { x: (eye.vx ?? 0) * k, z: (eye.vz ?? 0) * k };   /* where the eye is in 3 s, at most 60 m on */
    { const BS = over().pageHeap === true; if (BS && now - (S.dropAt ?? -Infinity) >= 1000) { S.dropAt = now; S.dropBase ??= used.nearTrees; shedNow(now); S.dropCap = Math.max(Math.floor(S.dropBase * 0.25), Math.min(S.frameRows ?? 0, C.nearTrees), Math.floor(Math.min(used.nearTrees, nearCap()) * SHED.dropStep)); S.backstopDrops = (S.backstopDrops ?? 0) + 1; } else if (!BS && S.dropCap != null && now - (S.dropAt ?? -Infinity) >= 1000 && mayReturn(now)) { const o = over(); if (o.lowMB != null && o.lineMB != null && o.lowMB < o.lineMB * (budgets.releaseShare ?? 0.9)) { S.dropAt = S.backAt = now; S.dropCap = Math.ceil(S.dropCap * 1.1); if (S.dropCap >= C.nearTrees || S.dropCap >= (S.dropBase ?? 0) * 1.5) { S.dropCap = null; S.dropBase = null; } } } }   /* the way back: the cap steps up 10 % a second, only while the heap after collection is under releaseShare of the line, never all at once */   /* THE BACKSTOP DROPS TREES FIRST: while the page heap stands past its line the near trees step down 10 % a second (the farthest to cards, never under a quarter of what stood near when it began); ground carpets are held only past the hard line (carpet-mem-budget.js) */
    { const o = over(); if (o.hard && o.hardBy === 'page heap') { if (!S.lean) S.leans = (S.leans ?? 0) + 1; S.lean = true; } else if (S.lean && !o.pageHeap) S.lean = false; }
    const out = { admit: [], drop: [], held: 0, keep: new Map(), rekeep: [], thin: [] }, tick = ++S.tick, cand = CAND, dt = S.lastAt == null ? 0 : now - S.lastAt; S.firstAt ??= now; S.lastAt = now; cand.length = 0; INNER.length = 0; EXT = null; EXT = extOf();
    AHEAD.x = eye.x + lead.x; AHEAD.z = eye.z + lead.z;   /* a tick stamp, not a Set of every id; one point ahead, not one a cell; the candidates' array kept */
    let his = 0, fr = 0; for (const c of cells) { let st = state.get(c.id); if (!st) state.set(c.id, (st = { seq: S.seq++, band: null, outSince: null, leftAt: {}, adm: {}, def: 0, c, seen: 0 })); st.c = c; st.seen = tick;
      const d = distTo(c, eye), hid = c.hidden === true, w0 = wantOf(d), want = hid && w0 && w0 !== 'far' ? 'far' : w0; st.d = d; st.hid = hid;   /* a cell the land hides wants no nearer than far (its near, member and card rows let go) */
      if (hid && st.band && st.band !== 'far') { move(st, 'far', now, out, 'hidden'); st.leftAt.near = st.leftAt.mid = null; S.hiddenDrops = (S.hiddenDrops ?? 0) + 1; }   /* no leave hold: seen again, it comes back at once (its rows were let go for the land, not for distance) */   /* at once: the hysteresis is the horizon's (angle and time) */ st.f = distTo(c, AHEAD); st.r = d < st.f ? d : st.f; st.back = backOf(st, eye); st.him = !hid && !st.back && d < bands.near && besideHim(c, d, st.him ? leave : 1); if (st.him) his += c.trees ?? 0; if (!hid && !st.back && (d < bands.near || st.band === 'near')) fr += c.trees ?? 0; st.k = st.r * rankK(c) + (st.back ? 1e5 : d < bands.near && marginal(c, eye) ? 5e4 : 0); if (d < bands.near) INNER.push(st); if (st.floor && d >= bands.near) { st.floor = false; floorN--; }   /* the floor lets go when its cell leaves the near radius (the shares are whole again once none is left) */   /* rank: the nearer of now and 3 s ahead (the cell the eye stands on never ranks behind one it is flying to) */
      if (st.band && (!want || RANK[want] > RANK[st.band])) {   /* leaving: only past 1.25 R, and only after holdMs there */
        if (d > bands[st.band] * (st.band === 'far' ? S.farK ?? 1 : 1) * leave) {   /* the far band's reach as the shed order has it (a far cell past the shrunk reach never left) */ st.outSince ??= now; if (now - st.outSince >= holdMs) { const to = wantOf(d / leave); move(st, to === 'mid' && !countFits(c, 'mid') ? 'far' : to, now, out, 'left'); }   /* leaving into a full band: one further (it is going anyway; a full band pushes out nothing the eye is coming to) */ } else st.outSince = null;
      } else st.outSince = null;
      if (want && (!st.band || RANK[want] < RANK[st.band])) { cand.push(st); st.def += dt; if (st.def > S.worstDeficitMs) S.worstDeficitMs = st.def; } else st.def = 0; }   /* deficit: time inside a band's radius without being in that band (one stretch) */
    if (state.size !== cells.length) state.forEach((st, id) => { if (st.seen !== tick) { if (st.band) move(st, null, now, out, 'gone'); state.delete(id); } });
    S.hisRows = his; S.frameRows = fr;   /* the page heap's backstop never takes near rows in the frame: 320 B each, all 60,000 of them 18 MB of a limit of 4,096 */ if ((S.nearKeep ?? 1) < 1 || S.mixed) nearShares(out);
    const RO = over().renderer === true; S.ro = RO; shedOrder(RO, now, out); if (RO) offFloor(now, out); fillThin(RO, now, out);   /* THE SHED ORDER: off view, then the cards furthest first, then the near ring evenly */
    /* step 2, after this tick's bearings are known (read a tick late, 119 cells in view went while cells off view still held near rows: shed-table, stuck 1 x) */
    { const o = over(), RO = o.renderer === true; if (RO && now - (S.shedAt ?? -Infinity) >= 1000 && !(S.offView > 0) && (S.farK ?? 1) <= FAR_KEEP.min && mustShed(o) && now - (S.orderAt ?? -Infinity) >= 1000) {   /* shed step 2 only when step 1 (off view) has nothing, never in the same second */ const have = Math.min(used.cardRows, cardCap()), inside = cardsInside(), past = (o.rendererHardLowMB ?? Infinity) - (o.rendererLineMB ?? 0), can = (have * (ROW_BYTES.card + ROW_BYTES.plan)) / MB, over3 = (o.rendererHardLowMB ?? Infinity) - (+budgets.rendererMB || Infinity), pays = past <= can || (over3 > 0 && over3 <= can),   /* under the line, or under the whole budget, before any near row thins (step 3) */ cap = Math.max(inside, Math.floor(have * SHED.cardStep), pays ? 0 : Math.floor(C.cardRows * SHED.cardFloor)); if (cap < cardCap()) { shedNow(now);   /* no floor past the near radius: the far ring gives way whole (its far skin stays) before the near ring thins; the rows inside it (capFor) are the floor */ S.shedAt = now; S.cardCap = cap; S.sheds = (S.sheds ?? 0) + 1; } }   /* a shed that frees nothing (the cap at its floor) is no shed: the order's step 3 may act */   /* the floor a quarter of the card rows the page planned (C.cardRows), not of what was held at the first shed */
      else if (!RO && S.cardCap != null && (S.nearKeep ?? 1) >= 1 && now - (S.shedAt ?? -Infinity) >= 1000 && mayReturn(now)) {   /* back in the other order: the near ring whole first */ const step = Math.max(1, Math.ceil(S.cardCap * 0.1), Math.ceil(C.cardRows * 0.025)),   /* at least 2.5 % of the device's rows a step: from no floor, 10 % of almost nothing never came back */ stepMB = (step * (ROW_BYTES.card + ROW_BYTES.plan)) / MB;   /* back a step while the renderer's steady low plus what that step costs (the bill's bytes a card row) stays under its line: no fixed share */
        if (o.rendererLowMB == null || o.rendererLineMB == null || expectedMB(o) + stepMB < (o.rendererBackMB ?? o.rendererLineMB)) { S.shedAt = S.backAt = now; S.cardCap += step; S.returns2 = (S.returns2 ?? 0) + 1; if (S.cardCap >= C.cardRows) S.cardCap = null; } } }
    short = 0; noBlank(now, out); sortCand(cand);
    const tickCovered = () => { let m = bands.near, b = 0, bo = 0; for (const st of INNER) if (st.band === 'near' || st.hid) continue; else { if (S.ro && st.back) { if (st.band !== 'mid') bo++; continue; } if (st.d < m) m = st.d; if (st.band !== 'mid') b++; } S.blankOff = bo; if (b > S.blank) S.blank = b; S.blankNow = b; S.coveredNow = m; return m; };   /* blank: a cell inside the near radius neither near nor in cards (it must show its cards while it waits) */
    /*
 * who could give way at all (not young, gone or
 * receding) is asked once a tick a band; a cell that enters the band meanwhile is young, one that left is skipped
 */
    /* turned: the view swung more than 15 degrees in the last 3 s (walking straight on, a cell behind gives way as it recedes, as before: letting every one behind go at once put one cell in and out twice a
     * minute, mb-ledger-test 10) */
    if (eye.fx != null) { const A = S.aim ??= { fx: eye.fx, fz: eye.fz, at: now, till: -Infinity }; if (A.fx * eye.fx + A.fz * eye.fz < 0.966) { A.fx = eye.fx; A.fz = eye.fz; A.at = now; A.till = now + 3000; } else if (now - A.at > 3000) { A.fx = eye.fx; A.fz = eye.fz; A.at = now; } } const turned = now < (S.aim?.till ?? -Infinity);
    const give = { near: null, mid: null }, giving = (b) => (give[b] ??= [...inBand[b]].filter((o) => (b === 'near' && o.back && turned) || (!young(o, now) && (gone(o) || receding(o))))   /* a near cell off view gives way at once, however new: */.sort((a, b) => (gone(b) ? 1 : 0) - (gone(a) ? 1 : 0) || rk(b) - rk(a) || a.seq - b.seq)),
      someGives = (b, st) => { const line = rk(st) * leave + 8; for (const o of giving(b)) { if (!gone(o) && !(rk(o) > line)) return false; if (o.band === b) return true; } return false; };
    /* a dry run */
    const nearGives = (st, line) => { let n = used.nearTrees + (st.c.trees ?? 0) - nearCap(), m = used.memberTrees + (st.c.memberTrees ?? 0) - memberCap(); if (!(st.c.memberTrees > 0)) m = 0; if (n <= 0 && m <= 0) return true;
      for (const o of giving('near')) { if (!gone(o) && !(rk(o) > line)) break; if (o.band !== 'near' || (o.him && !st.him)) continue; n -= o.snap?.trees ?? 0; m -= o.snap?.mt ?? 0; if (n <= 0 && m <= 0) return true; } return false; };
    /* Q3: at most WAIT_N cells a band that found no room are asked in full a tick, the best ranked first, then WAIT_ROLL more, further down each tick (so a small cell low in the list still has its turn);
     * the rest wait unasked. A cell that finds room is never counted */
    const miss = { near: 0, mid: 0, far: 0 }, ci = { near: 0, mid: 0, far: 0 }, asked = (w) => { const i = ci[w]++; return miss[w] < WAIT_N || (miss[w] < WAIT_N + WAIT_ROLL && Math.floor(i / WAIT_ROLL) % WAIT_TURNS === tick % WAIT_TURNS); };
    for (const st of cand) { let want = st.hid ? 'far' : wantOf(st.d); if (want === 'near' && S.lean && !(st.him && used.nearTrees < LEAN_NEAR)) { if (st.band === 'mid') continue; want = 'mid'; } let t = st.leftAt[want]; if (want === 'near' && RO && st.back) { if (st.band === 'mid') { out.held++; S.held++; S.offHeld = (S.offHeld ?? 0) + 1; continue; } want = 'mid'; t = st.leftAt.mid; }   /* shed step 1: off view while over, its cards (never near) */ if (want === 'mid' && (now < (st.pushedTill ?? 0) || !backOK(st))) { out.held++; S.held++; continue; }
      if (want === 'near' && S.lean && st.lean) { st.lean = false; S.leanN--; setThin(st, 1, out); if (st.c.packShare < 1) continue; }   /* one of the few let near at the limit: its whole plan first */
      if (want === 'near' && st.him && !((st.th ?? 1) < 1) && !(st.c.packShare < 1) && (fits(st.c, 'near') || roomBeside(st, now, out))) { move(st, 'near', now, out, 'in'); continue; }
      if (want === 'near' && S.dropCap != null && !st.him && st.back && (now < (st.nearTill ?? 0) || used.nearTrees + (st.c.trees ?? 0) > nearCap() * 0.9)) { out.held++; S.held++; continue; }   /* the backstop stands: what it let go stays in cards SHED.nearMs, and the rows it freed are not filled at once by the next cell */
      if (t != null && (receding(st) || (now - t < holdMs && !(st.d < bands[want] * 0.5)))) { out.held++; S.held++; continue; }   /* it left this band and the eye still moves away, or it left a moment ago: it waits (unless the eye came back well inside: a counted flip) */
      if (want === 'near' && st.band === 'mid' && ((st.th ?? 1) < 1 || st.c.packShare < 1)) { out.held++; S.held++; continue; }   /* drawn thin until its whole plan is packed again */
      if (!asked(want)) { out.held++; S.held++; continue; }
      if (want === 'near' && !fits(st.c, 'near') && countFits(st.c, 'near') === false && !someGives('near', st)) {   /* no room near and nothing farther to give it: the next band out, if that is nearer than where it is */
        miss.near++; if (st.band === 'mid' || st.band === 'near') { out.held++; S.held++; continue; } want = 'mid'; t = st.leftAt.mid; if (t != null && now - t < holdMs) { out.held++; S.held++; continue; } }
      if (!fits(st.c, want) && !countFits(st.c, want)) { const line = rk(st) * leave + 8;   /* over a count: those gone or going make room, the farthest in 3 s first; the list is in that order (giving), so the search ends at the first one too near */
        for (const o of want === 'far' || (want === 'near' && !nearGives(st, line)) ? [] : giving(want)) { if (o.him && want === 'near' && !st.him) continue; if (!gone(o) && !(rk(o) > line)) break; if (o.band !== want || (want === 'mid' && o.d < bands.near)) continue;   /* gb-cull-563 (node test 12: 242 card cells inside the near radius pushed out for a farther one and taken straight back by noBlank in the same tick, a re-upload each) */ if (countFits(st.c, want)) break; if (want === 'near' && used.nearTrees + (st.c.trees ?? 0) <= nearCap() && !(o.snap?.mt > 0)) continue;   /* only the member rows short: a cell with none frees nothing */ if (want === 'near') outOfNear(o, now, out, 'count'); else move(o, 'far', now, out, 'count'); } }
      if (want === 'near' && !fits(st.c, 'near') && countFits(st.c, 'near')) roomNear(st, now, out);   /* near first: the plans a near cell books come out of the farthest card cells */
      if (fits(st.c, want)) move(st, want, now, out, 'in');
      else { miss[want]++; out.held++; S.held++; } }
    for (const [band, key, cap, to] of [['near', 'nearTrees', nearCap(), 'mid'], ['near', 'memberTrees', memberCap(), 'mid'], ['mid', 'cardRows', RO && S.offView > 0 ? C.cardRows : cardCap(), 'far']]) {   /* while near cells off view still have rows to give, the renderer's card cap waits (after a turn, 119 cells in view went for the cards of the cells just turned away from); the device's rows always bind */   /* counts held at the end of every tick: whatever a move out let past, the farthest in 3 s go one band out */
      if (used[key] <= cap) continue; if (band === 'mid') { thinFor(used.cardRows - cap, now, out); if (used[key] <= cap) continue; }
      const list = [...inBand[band]].sort((a, b) => (band === 'mid' ? (a.d < bands.near) - (b.d < bands.near) || (b.back ? 1 : 0) - (a.back ? 1 : 0) : 0) || young(a, now) - young(b, now) || outRank(b) - outRank(a) || rk(b) - rk(a) || a.seq - b.seq);   /* a card cell inside the near radius last (noBlank would take it straight back) */
      for (const o of list) { if (used[key] <= cap) break; if (key === 'memberTrees' && !(o.snap?.mt > 0)) continue; if (key === 'nearTrees' && o.him && used.nearTrees <= C.nearTrees) continue; if (key === 'cardRows' && o.d < bands.near) { if (used.cardRows <= C.cardRows) continue; thinFor(used.cardRows - C.cardRows, now, out, null, true); if (used.cardRows <= C.cardRows) continue; }   /* capFor: the cells inside the near radius are last in the list and answer only to the device's count */ if (young(o, now)) S.dwellBreaks = (S.dwellBreaks ?? 0) + 1; if (band === 'near') outOfNear(o, now, out, 'count'); else { if (o.d < bands.near) o.noCards = now + holdMs; move(o, 'far', now, out, 'count'); } } }
    noBlank(now, out);
    for (const band of ['near', 'mid']) {   /* over a budget: residency.js's rule on the band's own cells, at EVICT's lines */
      const own = OWNED[band], h = heapOf(), FL = floorN > 0 ? budgets.floorShare ?? FLOOR_SHARE : 1, limOf = (k) => budgets.heap[k] * (k === 'plans' || k === 'cards' ? FL : 1);   /* gb-cull-563: the floor's room is not over */
      if (h[own] <= limOf(own) * EV.high && h.plans <= limOf('plans') * EV.high) continue;
      const share = h.plans > limOf('plans') * EV.high ? 'plans' : own, items = []; if (band === 'near' && share === 'plans') continue;   /* a near cell let go to its cards keeps its plan: it frees no plans */
      for (const st of [...inBand[band]].sort(bySeq)) { const b = bytesOf(st.c, band); items.push({ id: st.c.id, mb: (b[share] ?? 0) / MB, visible: st.d <= bands[band], area: 1 / (1 + st.d * st.d), resident: true, lastUse: now, st }); }
      const R2 = share === own ? resid[band] : createResidency({ limitMB: limOf('plans'), holdMs, high: EV.high, low: EV.low }), r = R2.plan(items, h[share], now), byId = new Map(items.map((x) => [x.id, x.st]));
      const hardOver = h[share] > budgets.heap[share]; for (const id of r.evict) { const o = byId.get(id); if (o.floor && o.d < bands.near) continue; if (!hardOver && young(o, now)) continue;   /* a floor cell is never let go for its share (noBlank would take it straight back) */ move(o, band === 'near' ? 'mid' : 'far', now, out, 'budget'); } }   /* a cell in its band under dwellMs stays unless the share is past its budget (always true now, EV.high 1.0; kept for a lower line) */
    rekeep(now, out);
    S.coveredNear = Math.min(S.coveredNear, tickCovered());   /* the near radius every near-wanting cell was in, its worst tick */
    const h = heapOf(); if (Object.entries(budgets.heap).some(([k, b]) => h[k] > b) || used.nearTrees > C.nearTrees || used.cardRows > C.cardRows) S.overTicks++;
    EXT = null; return out;
  }
  /* CARD_KEEP: every card cell at its level (fewer rows at once; more only while they fit), at most perTick a tick, thinning first; r0 from the pool's fill */
  const RK = [];
  function rekeep(now, out) {
    const fill = used.cardRows / cardCap(); if (now - r0At >= CK.everyMs) { r0At = now; if (fill > CK.full || short > 0) S.shortAt = now; const r1 = fill > CK.full || short > 0 ? Math.max(CK.minR0, r0 * CK.shrink) : fill < CK.roomy && now - (S.shortAt ?? -Infinity) >= CK.calmMs ? Math.min(CK.maxR0, bands.mid * 4, r0 * CK.grow) : r0;   /* grows only calmMs after the last shortage (no see-saw) */ if (r1 !== r0) { r0 = r1; S.r0Moves = (S.r0Moves ?? 0) + 1; } }
    RK.length = 0; for (const st of inBand.mid) { const L = levelOf(st); if (L !== st.lvl) RK.push(st); } if (!RK.length) return; RK.sort((a, b) => (levelOf(b) > b.lvl) - (levelOf(a) > a.lvl) || a.d - b.d);   /* thinning first (it frees rows), then the nearest */
    let n = 0, rows = 0; for (const st of RK) { if (n >= CK.perTick || rows >= CK.rowsPerTick) break; const L = levelOf(st); if (L < st.lvl && (now - (st.thinAt ?? -Infinity) < CK.calmMs || used.cardRows - (st.snap?.rows ?? keepRows(st.c, st.lvl)) + keepRows(st.c, L) > cardCap())) continue;   /* room against the rows it BOOKED (its cell's rows grow as tiles convert; re-booked at the grown count, the pool ran over its cap and the count rule pushed cells out each tick) */ rows += keepRows(st.c, L);   /* rowsPerTick: the rows drawn again a tick, whatever the cells' sizes */
      if (L > st.lvl && used.cardRows - (st.snap?.rows ?? 0) + keepRows(st.c, L) > cardCap()) continue; add(st, 'mid', -1); st.lvl = L; add(st, 'mid', 1); out.rekeep.push([st.c.id, 2 ** -L]); n++; rekeeps++; }   /* a thinning that grew rows past the cap (its cell grew more than the level halves) waits */
    RK.length = 0;
  }
  function read() {
    const h = heapOf(), heap = {}, gpu = {}; for (const [k, b] of Object.entries(budgets.heap)) heap[k] = { usedMB: +h[k].toFixed(2), budgetMB: b, over: h[k] > b };
    for (const [k, b] of Object.entries(budgets.gpu)) { const mb = ext(k, 'gpuMB'); gpu[k] = { usedMB: +mb.toFixed(2), budgetMB: b, over: mb > b }; }
    if (!(budgets.gpu.far > 0)) { const fa = ext('far', 'gpuMB'); if (fa) gpu.far = { usedMB: +fa.toFixed(2), budgetMB: null, over: false }; }   /* the far atlases, listed (a texture, not the page's heap) */
    { const ca = ext('cardatlas', 'gpuMB'); if (ca) gpu.cardatlas = { usedMB: +ca.toFixed(2), budgetMB: null, over: false }; }   /* the plants' far cards (impostors.js), listed */
    if (!(budgets.gpu.cull > 0)) { const cu = ext('cull', 'gpuMB'); if (cu) gpu.cull = { usedMB: +cu.toFixed(2), budgetMB: null, over: false }; }   /* the meshlet cullings (culling-cap.js, owner 'cull'); with a budget (setCaps cullMB) read with the rest */
    const cells = { near: 0, mid: 0, far: 0, hidden: 0 }; for (const st of state.values()) { if (st.band) cells[st.band]++; if (st.hid) cells.hidden++; }   /* hidden: cells the land hides, held far */
    const secs = S.firstAt != null && S.lastAt > S.firstAt ? (S.lastAt - S.firstAt) / 1000 : 0;
    return { churnMBs: secs ? +((S.churnBytes / MB) / secs).toFixed(3) : 0, maxAdmitsPerCellBand: S.maxAdmits, worstDeficitS: +(S.worstDeficitMs / 1000).toFixed(2), backstop: { drops: S.backstopDrops ?? 0, nearCap: nearCap() }, him: { withinM: NEAR_HIM_M, rows: S.hisRows ?? 0, gaveWay: S.beside ?? 0, gaveBack: S.gaveBack ?? 0 }, backWaitS: (S.backWait ?? 0) / 1000, shedLoops: S.loops ?? 0, nearKeep: S.nearKeep ?? 1, farReach: S.farK ?? 1, farThins: S.farThins ?? 0, farBacks: S.farBacks ?? 0, renderer: { step: S.shedStep ?? 0, offView: S.offView ?? 0, offShed: S.offShed ?? 0, offHeld: S.offHeld ?? 0, nearThins: S.nearThins ?? 0, nearBacks: S.nearBacks ?? 0, sheds: S.sheds ?? 0, returns: S.returns2 ?? 0, cardCap: cardCap(), nearFirst: S.nearFirst ?? 0, nearFirstFrom: S.nfFrom ?? {}, backRank: S.backRank ?? 0, backRoom: S.backRoom ?? 0, plansCellsMB: +(used.plans / MB).toFixed(1), plansOwnersMB: +ext('plans', 'heapMB').toFixed(1) }, coveredNearM: S.coveredNear === Infinity ? null : +S.coveredNear.toFixed(1), cardKeep: { r0: +r0.toFixed(1), rekeeps, r0Moves: S.r0Moves ?? 0, fill: +(used.cardRows / C.cardRows).toFixed(3) }, blankNear: S.blank, blankNow: S.blankNow ?? 0, blankOffView: S.blankOff ?? 0, thin: (() => { let n = 0; for (const o of inBand.mid) if ((o.th ?? 1) < 1) n++; return n; })(), coveredNowM: S.coveredNow == null ? null : +S.coveredNow.toFixed(1), floor: { cells: floorN, admits: S.floorAdmits ?? 0 }, heap, gpu, count: { nearTrees: used.nearTrees, cardRows: used.cardRows, caps: C }, cells, hiddenDrops: S.hiddenDrops ?? 0, farTiles: farTiles.size, flips: S.flips, dwellBreaks: S.dwellBreaks ?? 0, held: S.held, returns: S.returns, admits: S.admits, drops: S.drops, overTicks: S.overTicks };
  }
  /*
 * a resident cell an edit changed (its rows grown or shrunk, packed again): what it holds counted again now (its snapshot let go, a new one taken); a count it now
 * passes is moved out at the next plan(), as any
 */
  /*
 * OVER BUDGET, the one memory question the carpets ask (carpet-mem-budget.js holds on it while a residency stands, never on Chrome's pre-collection heap share): any heap
 * budget passed by what the cells and owners hold, or the page's heap as a BACKSTOP, its lowest reading in the last backstopMs (a collection always comes within it) over the backstop line.
 * THE BACKSTOP IS A SAFETY NET, NOT A TARGET. res-2 held 608 ground carpet cells (the floor bare) on a 2,394 MB low while every owner was under
 * its budget: the line was pageHeapMB (1,500, the page's target). It is now backstopShare (0.85) of the page heap limit (Chrome's jsHeapSizeLimit: about 3.56 GB on a 4.19 GB limit); the owners'
 * budgets bound the carpets. No limit known (a browser that does not say): no backstop.
 * Read at most every overMs (an answer kept, the owners' reports are not free). -> { over, why, lowMB, lineMB }
 */
  /*
 * OUR OWN BYTES. Chrome's usedJSHeapSize may be bucketed and seldom updated on a page that is not cross-origin isolated, so the backstop and heap-admit read the larger
 * of it and what we book: the page's heap before our first booking (its reading then, less what was booked) plus every owner's heapMB and the cells' bands now (store, pool, members, library,
 * plans; the workers' own heaps are reported apart, never added: they are not the page's). heapTrace(): how often Chrome's number moved, for the run's one read
 */
  const SIDE = ['store', 'pool', 'members'],   /* not 'geometry': the scene's geometry arrays are inside Chrome's own heap number already; booked too, they were counted twice until performance.memory moved (66 false sheds in 75 s): read() reports them (residency read().geo) */ HT = { reads: 0, changes: 0, last: null, firstMB: null, baseMB: null };
  const bookedMB = () => { const h = heapOf(); let mb = 0; for (const v of Object.values(h)) mb += +v || 0; for (const k of SIDE) mb += ext(k, 'heapMB'); return mb; };
  function effHeapMB() { const p = +pageHeapMB() || 0, b = bookedMB(); HT.reads++; if (p > 0) { const fresh = HT.last === null || Math.abs(p - HT.last) > 0.01; if (fresh && HT.last !== null) HT.changes++; HT.last = p; HT.firstMB ??= p; if (fresh) HT.baseMB = Math.min(HT.baseMB ?? Infinity, Math.max(0, p - b)); }   /* review P1: lowered only on a read where Chrome's number changed (a stale number under a rising booking read as a page of 0 MB: stale 1,500, booked 2,500, real 4,000 read 2,500) */   /* the page's own heap at its lowest seen (the first read alone, taken in a spike, kept the backstop past its line for good: mem-guard-swap-test 4) */
    return Math.max(p, (HT.baseMB ?? 0) + b); }
  const heapTrace = () => ({ reads: HT.reads, changes: HT.changes, chromeMB: HT.last == null ? null : Math.round(HT.last), firstMB: HT.firstMB == null ? null : Math.round(HT.firstMB), baseMB: HT.baseMB == null ? null : Math.round(HT.baseMB), bookedMB: Math.round(bookedMB()), workersMB: Math.round(ext('workers', 'heapMB')), rendererMB: Math.round(rendererMB()), rendererBudgetMB: +budgets.rendererMB || 0, uaMB: UA.mb == null ? null : Math.round(UA.mb) });
  /*
 * THE RENDERER'S TOTAL, what Chrome kills the tab on: the page's heap (effHeapMB, typed arrays included) plus the tile workers' own
 * heaps (same process, reported by the 'workers' owner), or Chrome's own measure of the whole (performance.measureUserAgentSpecificMemory, only on a cross-origin isolated page, every 20 s) when larger
 */
  const UA = { mb: null, at: -Infinity, asked: -Infinity, busy: false };
  function sampleUA(now) { if (UA.busy || now - UA.asked < RENDERER.uaEveryMs) return; UA.asked = now; const p = uaMemory(); if (!p) return; UA.busy = true; p.then((mb) => { if (mb > 0) { UA.mb = mb; UA.at = clock(); } }, () => {}).finally(() => { UA.busy = false; }); }
  function rendererMB(now = clock()) { sampleUA(now); const est = effHeapMB() + ext('workers', 'heapMB'), ua = UA.mb != null && now - UA.at < RENDERER.uaFreshMs ? UA.mb : 0; return ua > est ? ua : est; }
  /*
 * lowMs: the renderer's total read as its LOWEST over a minute, not 5 s: 2,442 -> 2,089 MB in 9 s,
 * a climb of 840 MB in 100 s before it), so a 5 s low rose and fell with the garbage and the hold flipped with it
 */
  const RS = [], RH = { on: false, below: null, flips: 0 };   /* RH: the renderer's hold with hysteresis: on past the hold line, off only after its low stays under the return line (rendererReturnMB, default the hold less RENDERER.returnGapMB) for RENDERER.returnMs */
  const OV = { at: -Infinity, v: null, samples: [] }, overMs = 100, backstopMs = 5000;
  function over(now = clock()) {
    if (now - OV.at < overMs && OV.v) return OV.v; OV.at = now; EXT = null; const h = heapOf(); let why = null; const shares = [];
    for (const [k, b] of Object.entries(budgets.heap)) if (h[k] > (floorN > 0 && (k === 'plans' || k === 'cards') ? b * (budgets.floorShare ?? FLOOR_SHARE) : b)) shares.push('heap ' + k);   /* gb-cull-563: the floor's cells are not a reason to hold others (up to floorShare) */ const shareWhy = shares[0] ?? null, cellShares = shares.filter((s) => s !== 'heap far');   /* a share past its budget is the LAST reason, after the renderer, the page heap and the hard line (below): with cells on, the far share read 290 MB of 64 (its atlas booked as heap) and 'heap far' hid the renderer's hold, so nothing shed */
    const cullMB = budgets.gpu.cull > 0 ? ext('cull', 'gpuMB') : 0, cullOver = budgets.gpu.cull > 0 && cullMB > budgets.gpu.cull;   /* the cullings past the device budget are REPORTED, never a hold: they are booked once at the budget, so holding cells would never shrink them and the ground would stay bare */
    const mb = effHeapMB(); if (mb > 0 && (+pageLimitMB() || 0) > 0) { const A = OV.samples; A.push([now, mb]); while (A.length && now - A[0][0] > backstopMs) A.shift(); }
    let low = Infinity; for (const [t, v] of OV.samples) if (v < low) low = v; const full = OV.samples.length && now - OV.samples[0][0] >= backstopMs * 0.8;   /* the window must be (nearly) whole: a page just opened has had no collection to read */
    const lim = +pageLimitMB() || 0, line = lim > 0 ? lim * (budgets.backstopShare ?? 0.85) : Infinity;
    const pageOver = !!(full && low > line); let hard = full && lim > 0 && low > lim * (budgets.hardShare ?? 0.90);
    const RB = +budgets.rendererMB || 0; let rLow = null, rHardLow = null, rLine = null, rBk = null, rBooked = 0, hardBy = hard ? 'page heap' : null;   /* the renderer's budget: its lowest over 5 s past backstopShare holds new cells, past hardShare the ground too */
    if (RB > 0) { const lowMs = budgets.rendererLowMs ?? RENDERER.lowMs, hardMs = budgets.rendererHardMs ?? RENDERER.hardMs, keepMs = lowMs > hardMs ? lowMs : hardMs;
      RS.push([now, rendererMB(now), bookedMB()]); while (RS.length && now - RS[0][0] > keepMs) RS.shift(); let lo = Infinity, hLo = Infinity; for (const [t, v, b] of RS) { if (now - t <= lowMs && v < lo) { lo = v; rBooked = b; } if (now - t <= hardMs && v < hLo) hLo = v; }
      rLow = lo; rHardLow = hLo; rLine = +budgets.rendererHoldMB > 0 ? +budgets.rendererHoldMB : RB * (budgets.backstopShare ?? 0.85); const age = now - RS[0][0], rFull = age >= lowMs * 0.8, hFull = age >= hardMs * 0.8;
      const rBack = +budgets.rendererReturnMB > 0 ? +budgets.rendererReturnMB : rLine - RENDERER.returnGapMB, rMs = budgets.rendererReturnMs ?? RENDERER.returnMs; rBk = rBack;
      if (rFull && lo > rLine) { if (!RH.on) RH.flips++; RH.on = true; RH.below = null; } else if (RH.on) { if (lo < rBack) { RH.below ??= now; if (now - RH.below >= rMs) { RH.on = false; RH.below = null; RH.flips++; } } else RH.below = null; }
      /*
 * the hard line read the hold's minute low, so it acted a minute late and was blind for the first 48 s;
 * crash): THE HARD LINE READS ITS OWN 5 s LOW (hardMs) and forces the hold on. The minute's low stays the hold's alone (the anti-flicker); garbage over the hard line is held against: it fills the cage until collected
 */
      if (hFull && hLo > (+budgets.rendererHardMB > 0 ? +budgets.rendererHardMB : RB * (budgets.hardShare ?? 0.90))) { if (!hard) { hard = true; hardBy = 'renderer'; } if (!RH.on) { RH.flips++; RH.on = true; } RH.below = null; }
      }   /* past the hard share the ground stops too, except near (carpet-mem-budget.js: hardBy 'renderer' lets near ground through) */ else { RS.length = 0; RH.on = false; RH.below = null; }   /* S13 MEDIUM: 0.90, not 0.95 (long collections then a tab crash past 0.95) */   /* the hard line, the only one that holds ground cover (carpet-mem-budget.js) */
    const renderer = RB > 0 && RH.on === true; why = renderer ? 'renderer' : pageOver ? 'page heap' : hard ? 'hard ' + hardBy : shareWhy;
    const reasons = [renderer && 'renderer', pageOver && 'page heap', hard && 'hard ' + hardBy, ...shares].filter(Boolean), cells = renderer || pageOver || hard || cellShares.length > 0;   /* cells: a reason holding new cells can relieve (the far share is the far tiles' and the shell's: a held cell never shrinks it, so it holds none) */   /* every reason at once: the renderer's hold (heap-admit renderHold, the card-row shed) and the page heap's step-down read their own flags, never the first reason */
    return (OV.v = { over: !!why, why, reasons, cells, renderer, pageHeap: pageOver, share: shareWhy, cellShare: cellShares[0] ?? null, hard, lowMB: low === Infinity ? null : Math.round(low), lineMB: line === Infinity ? null : Math.round(line), cullOver, cullMB: cullMB ? Math.round(cullMB) : null, hardBy, rendererLowMB: rLow == null ? null : Math.round(rLow), rendererLineMB: rLine == null ? null : Math.round(rLine), rendererBackMB: rBk == null ? null : Math.round(rBk), rendererBookedMB: rBooked, rendererHardLowMB: rHardLow == null ? null : Math.round(rHardLow), rendererFlips: RH.flips });
  }
  function recount(c) { const st = state.get(c.id); if (!st?.band) return false; st.c = c; const band = st.band; add(st, band, -1); add(st, band, 1); return true; }
  /*
 * plans 315 MB of 112 standing still): a share's room left under its budget (MB, negative when over), the owners' bytes included; 'cardRows' and 'nearTrees' the counts' room (rows).
 * The cell feed asks no mid tile while the plans share or the card rows have none: a mid plan the ledger cannot let in only waits in the store
 */
  const roomMB = (share) => (share === 'cardRows' ? cardCap() - used.cardRows : share === 'nearTrees' ? nearCap() - used.nearTrees : (budgets.heap[share] ?? Infinity) - (heapOf()[share] ?? 0));
  /* each cell in a band, what it books there: its distance, level and rows (the card rows at its level), its carpet and its near-kind rows by kind */
  const bandCells = (band) => [...(inBand[band] ?? [])].map((st) => ({ id: st.c.id, tag: st.c.tag, d: st.d, lvl: st.lvl ?? 0, rows: band === 'mid' ? keepRows(st.c, st.lvl ?? 0) : (st.c.trees ?? 0), share: band === 'mid' ? 2 ** -(st.lvl ?? 0) : 1, kinds: st.c.treeKinds ?? null }));
  const stateOf = (id) => { const s = state.get(id); return s ? { d: s.d, f: s.f, r: s.r, band: s.band, lvl: s.lvl ?? 0, th: s.th ?? 1 } : null; };   /* read only (the rehearsal's per-cell trace) */
  return { plan, read, recount, over, farReach: () => S.farK ?? 1, lean: () => S.lean === true, leanCells: () => S.leanN ?? 0, rendererMB, roomMB, bandCells, stateOf, effHeapMB, bookedMB, heapTrace, bandOf: (id) => state.get(id)?.band ?? null, budgets, bands, caps: () => ({ nearTrees: C.nearTrees, cardRows: C.cardRows, near: bands.near, memberTrees: C.memberTrees ?? null }), memberRows: () => used.memberTrees,
    setCaps(o = {}) { if (o.nearTrees) C.nearTrees = Math.max(1, +o.nearTrees); if (o.memberTrees !== undefined) C.memberTrees = o.memberTrees != null && Number.isFinite(+o.memberTrees) ? Math.max(0, Math.floor(+o.memberTrees)) : null; if (o.cardRows) C.cardRows = Math.max(1, +o.cardRows); if (o.near) bands.near = Math.max(10, +o.near); if (o.cullMB !== undefined) { if (o.cullMB > 0) budgets.gpu.cull = +o.cullMB; else delete budgets.gpu.cull; } },   /* cardRows: the page's drawer sizes it to the LOD service's free instances */   /* the next plan() moves what no longer fits */
    owner(name, report) { const o = { name, report }; owners.push(o); return () => { const i = owners.indexOf(o); if (i >= 0) owners.splice(i, 1); }; } };
}
export const PAGE_LEDGER = (globalThis.__mbLedger ??= createLedger());
/** the page's heap now in MB (0 where the browser does not say): the ledger's backstop reads its lowest over 5 s */
function defaultPageHeap() { try { const c = globalThis.__cdpHeap; if (c?.mb > 0) return c.mb; const m = globalThis.performance?.memory; return m?.usedJSHeapSize > 0 ? m.usedJSHeapSize / 1048576 : 0; } catch { return 0; } }   /* review P1: a heap read over DevTools (the rig's Runtime.getHeapUsage, globalThis.__cdpHeap); Chrome's own number is quantised and stale without --enable-precise-memory-info. once a DevTools read is seen the last one is held (the fallback between two reads changed the number and lowered the base) */
/** Chrome's measure of the whole renderer in MB (a promise), or null where it cannot (a page that is not cross-origin isolated, or not Chrome) */
function defaultUA() { try { const g = globalThis; if (!g.crossOriginIsolated || typeof g.performance?.measureUserAgentSpecificMemory !== 'function') return null; return g.performance.measureUserAgentSpecificMemory().then((r) => (r?.bytes ?? 0) / 1048576); } catch { return null; } }
/** the page heap limit in MB (Chrome's jsHeapSizeLimit; 0 where the browser does not say): the backstop's line is backstopShare of it */
function defaultPageLimit() { try { const m = globalThis.performance?.memory; return m?.jsHeapSizeLimit > 0 ? m.jsHeapSizeLimit / 1048576 : 0; } catch { return 0; } }
