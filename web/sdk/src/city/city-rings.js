// city-rings.js: THE CITY'S RINGS, ITS SLICE AND ITS CACHE KEY. Pure functions, no three.js, no DOM: What is reused from the carpets: the budget channel carpet-budget.js publishes ONE pressure for the page (globalThis.__carpetBudget.U.ringK, 1 to 0.5 while a frame is over); the city's near and mid edges come in by the same ringK, so a heavy frame thins the carpets and the city together instead of each guessing alone (the carpet meshlets' own ringKNow does the same) the tier table speed/tier-table.js frameM, the one frame budget; the city may spend CITY_STREAM.share of it (Light small, Standard medium, large) the pattern a plan that is a pure function, staged work done in slices of sliceMs a frame (at least one unit), one commit, a re-plan only when the eye moved or something arrived (carpet-meshlets.js step/commit) the key land-cache.js stableHash and canon: a fingerprint of the plan's seed and params, so one block keeps its identity when another changes What is NOT reused, and why: the carpets draw instanced rows (many copies of a few members: indirect draws, GPU culling, the growth field's cells). A building is not a copy: its footprint is its lot, so two buildings of one type differ in vertices; instancing them would draw the type's mean, not the plan's exact placements. The city keeps the plan's exact lots and merges each BLOCK (a street cell) per level and material into one shape (as the street always did), then lets that shape go on meshlets (userData.meshlet, the hybrid's vouch) instead of instancing it.
import { stableHash, canon } from '../recipes/terrain/land-cache.js';
import { TIERS, tierName } from '../speed/tier-table.js';

/** sliceMs: the longest a frame may spend building blocks (at least one unit runs); hyst: the share of an edge that holds a block's ring; nearReach: blocks inside near x this ask for their near level; share: the part of the
 *  frame budget (tier frameM, M triangles) the city may use; minNear and minMid: the floors the rings keep under pressure (never inside these shares); every: ms between two budget fits; version: bump when a block's geometry changes */
export const CITY_STREAM = { sliceMs: 3, hyst: 0.08, nearReach: 1.6, share: 0.35, minNear: 0.5, minMid: 0.6, every: 250, minMove: 3, turn: 12, version: 1 };

/* the page's tier as the user knows it: Light, Standard, High (large) */
export const TIER_WORDS = { small: 'Light', medium: 'Standard', large: 'High' };

/** the most triangles the city may draw in a settled frame: a share of the tier's one frame budget. cityCap('small') = 2.8 M, medium 5.6 M, large 11.2 M */
export function cityCap(tier = 'medium', share = CITY_STREAM.share) { const t = TIERS[tier] ?? TIERS.medium; return Math.round(t.frameM * 1e6 * share); }

/** the ring edges in metres for this frame: lodNear and lodFar as the settlement planned them, the near edge pulled in by the carpet budget's ringK (1 to 0.5), the mid edge by the square root of it (it holds the skyline) */
export function ringEdges({ lodNear, lodFar, ringK = 1 }, C = CITY_STREAM) {
  const k = Math.min(1, Math.max(0, ringK)), near = lodNear * Math.max(C.minNear, k), far = lodFar * Math.max(C.minMid, Math.sqrt(k));
  return { near, far: Math.max(far, near * 1.2) };
}

/** a block's ring at distance d (m): 0 near (each building a full item), 1 mid (the block as one merged shape, on meshlets when they are live), 2 far (the skyline shell). prev is its ring last time: it keeps it while d is
 *  within hyst of the edge, so a block on an edge never pops back and forth */
export function ringOf(d, E, prev = -1, hyst = CITY_STREAM.hyst) {
  let l = d < E.near ? 0 : d < E.far ? 1 : 2;
  if (prev >= 0 && l !== prev) { const edge = Math.max(l, prev) === 1 ? E.near : E.far; if (Math.abs(d - edge) < edge * hyst) l = prev; }
  return l;
}

/** the blocks per ring: { near, mid, far } counts of a list of { ring } */
export function ringCounts(cells) { const c = { near: 0, mid: 0, far: 0 }; for (const k of cells) if (k.ring === 0) c.near++; else if (k.ring === 1) c.mid++; else if (k.ring === 2) c.far++; return c; }

/**
 * THE BUDGET (pure). cells: [{ d, level, tris: [near, mid, far] }] where tris[l] is what the block draws at level l (0 until that level is built, then the level is not drawable and counts 0). Sets each cell's level to what
 * the cap allows: while the drawn total is over cap, the FARTHEST cell that can still step down goes one ring coarser (near to mid, mid to far); the nearest `keep` blocks are never touched. -> { total, over, stepped }.
 * It is called again whenever a block arrives or the pressure moves, so the budget reads what is really there (the carpet budget once read once and never again after a scene filled up).
 */
export function fitBudget(cells, cap, keep = 1) {
  const order = cells.map((c, i) => i).sort((a, b) => cells[b].d - cells[a].d), floor = new Set(cells.map((c, i) => i).sort((a, b) => cells[a].d - cells[b].d).slice(0, keep));
  const drawn = (c) => (c.level >= 0 ? c.tris?.[c.level] ?? 0 : 0);
  let total = 0; for (const c of cells) total += drawn(c);
  let stepped = 0;
  for (let round = 0; round < 2 && total > cap; round++) {
    for (const i of order) {
      if (total <= cap) break; const c = cells[i]; if (floor.has(i) || c.level < 0 || c.level >= 2) continue;
      const before = drawn(c); c.level++; c.stepped = true; total += drawn(c) - before; stepped++;
    }
  }
  return { total, over: total > cap, stepped };
}

/** the cache key of one block's one level: the plan's seed and params (hashed whole: any change is a new key), the block's cell and its lots (their footprints, so a moved lot is a new key), the level, the code's version.
 *  Used as the geometry's userData.clusterKey, so the meshlet cache (speed/meshlet-cache.js) hands back the block's clusters on the next open. */
export function blockKey({ seed = 0, params = null, cell = '', lots = [], level = 1, material = '', version = CITY_STREAM.version } = {}) {
  return `city|v${version}|${stableHash(canon({ seed, params }))}|${cell}|L${level}|${material}|${stableHash(canon(lots))}`;
}

/** the footprint signature of a block's lots, small and stable: rounded to 5 cm, so the same lot is the same key */
export const lotsSig = (list) => list.map((b) => (b.footprint ?? []).map((p) => Math.round(p[0] * 20) + ',' + Math.round(p[1] * 20)).join(';') + '#' + (b.seed ?? '') + (b.type ?? ''));

/** the work order: unit indexes sorted by distance from the eye, nearest first; a block already built is not asked for again */
/*
 * VIEW FIRST. Orders the unbuilt cells by what the camera sees:
 * class 0  inside the view frustum (the cell's sphere against the camera's cone, depth in front), biggest projected size first (radius over distance, squared), so near-and-visible comes first
 * class 1  a margin round the frustum (1.4 x the half angles), nearest first, for turning
 * class 2  everything else in front or beside, nearest first
 * class 3  behind the camera, or underneath it (inside the cell's own radius horizontally and looking down), last
 * view { x, y, z, fx, fy, fz, tanH, tanV }; each cell gets .viewClass for the metrics. -> the indices in build order.
 */
export function viewFirst(cells, view, done = (c) => c.ready) {
  const { x, y, z, fx, fy, fz, tanH, tanV } = view; let rx = fz, rz = -fx, rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;   /* right = forward x up, flattened: no roll */
  const ux = -fy * rx, uy = fx * rx + fz * rz, uz = -fy * rz;   /* up = right x forward */
  const out = [];
  cells.forEach((c, i) => {
    if (done(c)) return; const dx = c.x - x, dy = (c.centre?.y ?? 0) - y, dz = c.z - z, d = Math.hypot(dx, dy, dz) || 1, r = c.r ?? 5, zv = (dx * fx + dy * fy + dz * fz) / d, xv = (dx * rx + dz * rz) / d, yv = (dx * ux + dy * uy + dz * uz) / d;
    const rho = r / d, depth = zv + rho * 0.5, under = Math.hypot(dx, dz) < r * 0.9 + 6 && yv < -0.5;
    let cls; const inH = (m) => Math.abs(xv) - rho <= tanH * m * Math.max(zv, 0.05), inV = (m) => Math.abs(yv) - rho <= tanV * m * Math.max(zv, 0.05);
    if (zv <= 0 || under) cls = 3; else if (depth > 0 && inH(1) && inV(1)) cls = 0; else if (inH(1.4) && inV(1.4)) cls = 1; else cls = 2;
    c.viewClass = cls; out.push({ i, cls, key: cls === 0 ? -(r * r) / (d * d) : d - r });
  });
  return out.sort((a, b) => a.cls - b.cls || a.key - b.key).map((o) => o.i);
}
export function nearFirst(cells, eye, done = (c) => c.ready) {
  return cells.map((c, i) => ({ i, d: Math.hypot(c.x - eye[0], c.z - eye[1]) - (c.r ?? 0) })).filter((o) => !done(cells[o.i])).sort((a, b) => a.d - b.d).map((o) => o.i);
}

/**
 * THE SLICE: runs units (job(i) -> true when that unit is finished, false when it wants more of this frame's time again) in order until sliceMs is spent. At least one unit runs a frame, so the queue always moves, and a unit
 * that is one building at a time (job(i) returns after each) keeps a frame under sliceMs + one building. -> { done, spent, left }
 */
export function runSlice(queue, job, { sliceMs = CITY_STREAM.sliceMs, now = () => performance.now() } = {}) {
  const t0 = now(); let done = 0;
  while (queue.length) {
    if (done > 0 && now() - t0 >= sliceMs) break;
    const fin = job(queue[0]); if (fin) { queue.shift(); done++; } else if (now() - t0 >= sliceMs) { done = Math.max(done, 1); break; }
  }
  return { done, spent: now() - t0, left: queue.length };
}

/** the carpet budget's published ringK (1 when there is none: a page without carpets) */
export function pageRingK(g = globalThis) { const k = g.__carpetBudget?.U?.ringK?.value; return typeof k === 'number' && k > 0 ? Math.min(1, k) : 1; }
/* the page's tier name from the published device budget */
export function pageTier(g = globalThis) { try { return tierName(g.__deviceBudget); } catch { return 'medium'; } }
