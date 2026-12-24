// walk-canopy.js: WALK UNDER THE CANOPY: in a walkable carpet the first branches start above head height, so Walk mode passes under the crowns. Pure JS (Node, a worker, the page). Applied to a plan's trees when it is laid (carpet-layers.js planLayers and hydratePlan with o.walk) and again when Walk mode turns on (the host re-plans with o.walk). THE NEED need(H) = max(eye + margin, clearTrunk x clamp(sqrt(H / 12), 0.7, 1.4)): the clear trunk height a tree of height H keeps. clearTrunk per member (a mix entry's clearTrunk), per layer (L.clearTrunk) or for the whole walk (o.walk.clearTrunk); never below the walk eye height plus the margin. HOW IT IS MET a botany tree raises its clear trunk (t.trunk, the grove's crownBase share, up to maxShare); a coral bundle's trunk is fixed per kind (coral/clear-shares.js, measured), so it grows a little (t.scale, up to growMax); a member that still cannot reach it becomes a SHRUB (t.shrub: true), kept off the walk paths (pushed aside by the smallest move, dropped when no room). walkUnderCanopy(trees, { sizeOf(id) -> m, layers, walk: { eye, margin, clearTrunk, maxShare, growMax, paths: [{ pts: [[x, z]...], width }] } }) -> stats; trees changed in place (the dropped removed) lowestBranch(t, sizeOf) -> m or null (not a tree: a stone, a placed recipe, the ground layer)
import { SPECIES } from './botany/species.js';
import { CORAL_CLEAR_SHARES } from './coral/clear-shares.js';

export const WALK_KNOBS = {
  clearTrunk: { def: 2.75, min: 1.9, max: 6, step: 0.05, unit: 'm', label: 'Clear trunk height', plain: 'Where the first branches start in a walkable wood (a bigger tree carries them a little higher; never below eye height plus 0.3 m)', words: ['walk under the trees', 'high crowns', 'open understorey'] },
  eye: { def: 1.6, min: 1, max: 2.2, step: 0.05, unit: 'm', label: 'Walk eye height', plain: 'The walker’s eye height' },
  margin: { def: 0.3, min: 0.1, max: 1, step: 0.05, unit: 'm', label: 'Head room', plain: 'Room kept over the eye' },
  maxShare: { def: 0.6, min: 0.3, max: 0.8, step: 0.01, label: 'Highest trunk share', plain: 'How much of a tree may be bare trunk before it becomes a shrub' },
  growMax: { def: 1.25, min: 1, max: 1.6, step: 0.01, label: 'Grow to fit', plain: 'How much a fixed-trunk tree (coral) may grow to clear the head' },
  shrubH: { def: 1.3, min: 0.5, max: 2.5, step: 0.05, unit: 'm', label: 'Shrub height', plain: 'How tall a tree that cannot be cleared to head height is drawn (a shrub below the eye)' },
  pathClear: { def: 0.4, min: 0, max: 3, step: 0.05, unit: 'm', label: 'Path room', plain: 'Room kept between a shrub and a walk path’s edge' },
};
const def = (k, n) => +(k?.[n] ?? WALK_KNOBS[n].def);
const PALMS = 0.75;   /* a palm or a tree fern (no baseSize): the fronds sit at the top */
/** the share of a member's height that is bare trunk, and whether a planned tree can change it (botany) or not (a coral bundle) */
export function trunkOf(id, t) {
  if (CORAL_CLEAR_SHARES[id] != null) return { share: CORAL_CLEAR_SHARES[id], fixed: true };
  const S = SPECIES[id]; if (!S) return null;
  if (S.baseSize == null) return { share: PALMS, fixed: true };
  return { share: t?.trunk ?? S.baseSize, fixed: false };
}
export const needOf = (H, k = {}, clear) => Math.max(def(k, 'eye') + def(k, 'margin'), (clear ?? def(k, 'clearTrunk')) * Math.min(1.4, Math.max(0.7, Math.sqrt(Math.max(0, H) / 12))));
/** a planned tree's lowest branch (m above its foot), or null when it is not a tree */
export function lowestBranch(t, sizeOf) { if (!t || t.layer === 'ground' || t.shrub) return null; const T = trunkOf(t.species, t); if (!T) return null; return T.share * sizeOf(t.species) * (t.scale ?? 1); }

const segDist = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1e-9, u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2)), px = a[0] + dx * u, pz = a[1] + dz * u; return { d: Math.hypot(x - px, z - pz), px, pz }; };
/** the nearest path point to (x, z) and how far inside its kept band a disc of radius r stands (> 0: inside) */
function pathHit(paths, x, z, r, room) { let worst = 0, at = null; for (const P of paths ?? []) { const half = (P.width ?? 1.5) / 2 + room + r; for (let i = 0; i + 1 < P.pts.length; i++) { const q = segDist(x, z, P.pts[i], P.pts[i + 1]), d = half - q.d; if (d > worst) { worst = d; at = q; } } } return { depth: worst, at }; }

export function walkUnderCanopy(trees, o = {}) {
  const k = o.walk ?? {}, sizeOf = o.sizeOf ?? (() => 1), maxShare = def(k, 'maxShare'), growMax = def(k, 'growMax'), room = def(k, 'pathClear'), floor = def(k, 'eye') + def(k, 'margin');
  const clearOf = new Map(); for (const L of o.layers ?? []) for (const m of Array.isArray(L.mix) ? L.mix : L.members ?? []) { const id = m.id ?? m.species, v = m.clearTrunk ?? L.clearTrunk; if (id != null && v != null) clearOf.set(id, Math.max(floor, +v)); }
  if (k.perMember) for (const [id, v] of Object.entries(k.perMember)) clearOf.set(id, Math.max(floor, +v));
  const st = { trees: 0, ok: 0, raised: 0, grown: 0, shrubs: 0, shrubsMoved: 0, shrubsDropped: 0, lowest: Infinity, below: 0, need: { min: Infinity, max: 0 } }, drop = new Set();
  for (let i = 0; i < trees.length; i++) {
    const t = trees[i]; if (t.layer === 'ground' || t.gone) continue; const T = trunkOf(t.species, t); if (!T) continue; st.trees++;
    const size = sizeOf(t.species), H = size * (t.scale ?? 1), need = needOf(H, k, clearOf.get(t.species)); st.need.min = Math.min(st.need.min, need); st.need.max = Math.max(st.need.max, need);
    if (T.share * H >= need) { st.ok++; }
    else if (!T.fixed && need / H <= maxShare) { t.trunk = Math.ceil((need / H) * 1000) / 1000; st.raised++; }
    else if (T.fixed && T.share > 0 && need / (T.share * size) <= (t.scale ?? 1) * growMax) { t.scale = Math.ceil((need / (T.share * size)) * 1000) / 1000; st.grown++; }
    else {
      t.shrub = true; st.shrubs++;
      /* the drawers read t.scale, not t.shrub, so a shrub was drawn as the full tree; it is now drawn at shrubH (t.scale0 keeps the planned scale) */
      t.scale0 = t.scale ?? 1; t.scale = +Math.max(0.05, Math.min(t.scale0, def(k, 'shrubH') / Math.max(0.1, size))).toFixed(3);
      const r = 0.35 * size * t.scale; let { depth, at } = pathHit(k.paths, t.x, t.z, r, room), moved = false;
      for (let it = 0; it < 4 && depth > 0; it++) { const dx = t.x - at.px, dz = t.z - at.pz, l = Math.hypot(dx, dz); const ux = l > 1e-6 ? dx / l : Math.cos(t.seed ?? i), uz = l > 1e-6 ? dz / l : Math.sin(t.seed ?? i); t.x = +(t.x + ux * (depth + 0.01)).toFixed(3); t.z = +(t.z + uz * (depth + 0.01)).toFixed(3); moved = true; ({ depth, at } = pathHit(k.paths, t.x, t.z, r, room)); }
      if (depth > 0) { drop.add(i); st.shrubsDropped++; continue; } if (moved) { t.movedOffPath = true; if (o.heightAt) t.y = +o.heightAt(t.x, t.z).toFixed(2); st.shrubsMoved++; }
      continue;
    }
    const low = lowestBranch(t, sizeOf); st.lowest = Math.min(st.lowest, low); if (low < floor - 1e-9) st.below++;
  }
  if (drop.size) { let w = 0; for (let i = 0; i < trees.length; i++) if (!drop.has(i)) trees[w++] = trees[i]; trees.length = w; }
  st.lowest = st.lowest === Infinity ? null : +st.lowest.toFixed(3); st.floor = floor; st.need = { min: +st.need.min.toFixed(2), max: +st.need.max.toFixed(2) };
  return st;
}
