// @part job: the meshlet pool gives back what has been out of view for a while: a solid kind nobody draws is parked and its clusters leave the pool; the pool is compacted to fit when the page is quiet pool-shrink.js. Two halves, both without thrash: PARK a meshlet kind (lod-solid.js take: a grove species, a recipe member) whose every handle has held no instance for PARK.idleMs (view-woods let its carpets go: out of view) is hidden and its clusters (the pipeline's own, kept: no re-clustering) leave the pool; the first add() shows it again and the pipeline adds them back on its next draw (one upload, never every frame). SHRINK the pool's buffers grow 1.5x and only compact past half wasted (r187); once nothing was added or removed for PARK.quietMs and at least PARK.everyMs since the last compaction, a pool whose capacity exceeds what it holds by PARK.slack and by PARK.minMB is compacted once (to 1.25x what it holds). window.__poolShrink { parked, returned, releasedMB, compacts, savedMB, log }. ?poolshrink=0 turns both off (the pool as before). kindBusy(geometry, handle, busy, meshes, shown) lod-solid.js tells each change of a handle's instance count (busy: count > 0); dispose: busy false, meshes [] poolTick(now) every 2 s from the first kind (an interval of its own)
export const PARK = { idleMs: 12000, quietMs: 8000, everyMs: 30000, minMB: 128, slack: 1.4 };
export const POOL_SHRINK = (globalThis.__poolShrink ??= { on: !/[?&]poolshrink=0(&|$)/.test(globalThis.location?.search ?? ''), parked: 0, returned: 0, releasedMB: 0, compacts: 0, savedMB: 0, log: [] });
const G = new Map();   /* geometry -> { busy: Set(handle), meshes: Map(handle -> { meshes, shown }), idleAt, parked } */
const pipeOf = () => globalThis.__meshletRenderer?.drawingPipeline ?? null;
const poolOf = () => pipeOf()?._geometryPool ?? null;
const say = (s) => { const L = POOL_SHRINK.log; L.push([Math.round(performance.now()), s]); if (L.length > 30) L.shift(); };
const mbOf = (c) => ((c?.vertexArray?.length ?? 0) * 4 + (c?.indexArray?.length ?? 0) * 4) / 1048576;

/** the pool's clusters of a geometry (and its material groups) leave the pool: MB released (0 when it held none) */
export function releaseGeometry(geometry, pipe = pipeOf()) {
  const P = pipe?._geometryPool; if (!P?.geometries) return 0; let mb = 0;
  const one = (c) => { if (c && P.geometries.has(c)) { mb += mbOf(c); P.remove(c); } };
  try { one(pipe._clusters?.get?.(geometry)); const gr = pipe._groupClusters?.get?.(geometry); if (gr) for (const c of gr.values()) one(c); } catch { /* three changed its maps: nothing released */ }
  return mb;
}
let timer = null;
function start() { if (timer || !POOL_SHRINK.on) return; timer = setInterval(() => { try { poolTick(performance.now()); } catch (e) { say('tick ' + String(e?.message ?? e).slice(0, 60)); } }, 2000); }
/** a handle of a meshlet kind changed: busy (it holds instances) or not; meshes: the handle's meshes (its own visible state is `shown`) */
export function kindBusy(geometry, handle, busy, meshes = null, shown = true) {
  if (!POOL_SHRINK.on || !geometry) return; let g = G.get(geometry); if (!g) G.set(geometry, (g = { busy: new Set(), meshes: new Map(), idleAt: performance.now(), parked: false }));
  if (meshes) { if (meshes.length) g.meshes.set(handle, { meshes, shown }); else g.meshes.delete(handle); }
  if (busy) { g.busy.add(handle); if (g.parked) { g.parked = false; POOL_SHRINK.returned++; if (waitFor(geometry, g)) say('back (clusters again) ' + (geometry.name || geometry.uuid?.slice(0, 6))); else { showBack(g); say('back ' + (geometry.name || geometry.uuid?.slice(0, 6))); } } }
  else { g.busy.delete(handle); if (!g.busy.size) g.idleAt = performance.now(); }
  if (!g.busy.size && !g.meshes.size && g.parked) G.delete(geometry);
  start();
}
function showBack(g) { g.waiting = false; for (const r of g.meshes.values()) r.meshes.forEach((m, k) => { m.visible = r.was ? (r.was[k] ?? r.shown) && r.shown : r.shown; }); }
/*
 * a parked kind whose clusters were compacted away while it was out is no longer ready; it stays hidden while the hybrid clusters it again (urgent), and shows
 * on the next tick that finds it ready (or failed: the producer's own way)
 */
function waitFor(geometry, g) { const H = globalThis.__meshlet; if (!H?.ready || H.ready(geometry)) return false; if (H.failed?.(geometry)) return false; g.waiting = true; try { H.prepare?.(geometry, { urgent: true }); } catch { /* the hybrid's own business */ } POOL_SHRINK.waited = (POOL_SHRINK.waited ?? 0) + 1; start(); return true; }
/** the shown state a parked kind's meshes take back */
export function kindShown(geometry, handle, shown) { const r = G.get(geometry)?.meshes.get(handle); if (r) r.shown = shown; return !G.get(geometry)?.parked; }
const Q = { lastChange: 0, sig: '', lastCompact: -1e9 };
export function poolTick(now = performance.now(), force = false) {   /* force (the chip's Ease): park and fit now, no quiet wait */
  if (!POOL_SHRINK.on) return;
  for (const [geo, g] of G) {
    if (g.waiting) { const H = globalThis.__meshlet; if (!H?.ready || H.ready(geo) || H.failed?.(geo)) showBack(g); continue; }
    if (g.busy.size || g.parked || (!force && now - g.idleAt < PARK.idleMs)) continue;
    for (const r of g.meshes.values()) { r.was = r.meshes.map((m) => m.visible); for (const m of r.meshes) m.visible = false; }   /* each mesh's own state comes back (a kind still waiting for its clusters stays hidden) */
    const mb = releaseGeometry(geo); g.parked = true; POOL_SHRINK.parked++; POOL_SHRINK.releasedMB += mb; say('park ' + (geo.name || geo.uuid?.slice(0, 6)) + ' ' + Math.round(mb) + ' MB');
  }
  const P = poolOf(); if (!P?.geometries || typeof P.compact !== 'function') return;
  const sig = P.geometries.size + ':' + P.vertexEnd + ':' + P.indexEnd + ':' + Math.round(P.wasted ?? 0); if (sig !== Q.sig && !force) { Q.sig = sig; Q.lastChange = now; return; }
  if (!force && (now - Q.lastChange < PARK.quietMs || now - Q.lastCompact < PARK.everyMs)) return;
  let v = 0, i = 0; for (const c of P.geometries.keys()) { v += c.vertexArray.length; i += c.indexArray.length; }
  const capMB = ((P.vertexArray?.length ?? 0) * 4 + (P.indexArray?.length ?? 0) * 4) / 1048576, liveMB = (v * 4 + i * 4) / 1048576, after = liveMB * 1.25;
  if (capMB < liveMB * PARK.slack || capMB - after < PARK.minMB) return;
  const t0 = performance.now(); P.compact(); Q.lastCompact = now; Q.sig = '';
  POOL_SHRINK.compacts++; POOL_SHRINK.savedMB += capMB - after; say('compact ' + Math.round(capMB) + ' -> ' + Math.round(after) + ' MB in ' + Math.round(performance.now() - t0) + ' ms');
}
/** for a check: forget every kind (a test page between runs) */
export function poolShrinkReset() { G.clear(); Q.sig = ''; Q.lastCompact = -1e9; }
