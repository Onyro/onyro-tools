// city-ground.js: where a placed city keeps the ground bare. const G = cityGroundMask(plan, { margin }) G.inside(x, z) true on a carriageway, a pavement or kerb, under a building, on a paved square or a roundabout's road ring (the plan's own frame, metres) G.box { x0, x1, z0, z1 } the plan's bounds G.stats { roads, footprints, squares } Gardens, parks, verges, pocket gardens and the lots' spare ground are NOT inside: their lawn is the garden carpet the plan itself plans. every row of the scene's ground carpets and of painted carpets inside it is out, a stroke painted after the city stays), and takes it away when the city is removed. It is a pure function of the plan, so the scene saves only the city's seed and params: nothing is baked.
import { roadIndex } from './road-clear.js';
const G = 24, key = (i, j) => i * 73856093 ^ j * 19349663;
export function cityGroundMask(plan, { margin = 0.35, lot = 0.3 } = {}) {
  const R = roadIndex(plan.streets ?? []), grid = new Map(), shapes = []; let nf = 0;
  const addShape = (s, ex) => { shapes.push(s); for (let i = Math.floor((s.cx - ex) / G); i <= Math.floor((s.cx + ex) / G); i++) for (let j = Math.floor((s.cz - ex) / G); j <= Math.floor((s.cz + ex) / G); j++) { const k = key(i, j); (grid.get(k) ?? grid.set(k, []).get(k)).push(s); } };
  for (const f of plan.footprints ?? []) { if (!f.polygon || f.polygon.length < 3 || f.use === 'park') continue; let cx = 0, cz = 0, r = 0; for (const p of f.polygon) { cx += p[0]; cz += p[1]; } cx /= f.polygon.length; cz /= f.polygon.length; for (const p of f.polygon) r = Math.max(r, Math.hypot(p[0] - cx, p[1] - cz));
    addShape({ kind: 'poly', P: f.polygon, cx, cz }, r + lot); nf++; }
  let ns = 0;
  for (const q of plan.squares ?? []) if (!q.green && !q.round) { addShape({ kind: 'disc', cx: q.x, cz: q.z, r: q.r }, q.r); ns++; }
  for (const o of plan.open ?? []) { if (o.type === 'square' && o.paved) { addShape({ kind: 'rect', cx: o.x, cz: o.z, w: o.w, d: o.d, c: Math.cos(o.yaw), s: Math.sin(o.yaw) }, Math.hypot(o.w, o.d) / 2); ns++; } else if (o.type === 'roundabout') { addShape({ kind: 'ring', cx: o.x, cz: o.z, r: o.r + 2, r0: o.centreR }, o.r + 2); ns++; } }
  const pip = (P, x, z, e) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } if (c) return true;
    if (!e) return false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2)); if (Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < e) return true; } return false; };
  const inside = (x, z) => {
    if (R.into(x, z).over > -margin) return true;
    for (const s of grid.get(key(Math.floor(x / G), Math.floor(z / G))) ?? []) {
      if (s.kind === 'poly') { if (pip(s.P, x, z, lot)) return true; }
      else if (s.kind === 'disc') { if (Math.hypot(x - s.cx, z - s.cz) < s.r) return true; }
      else if (s.kind === 'ring') { const d = Math.hypot(x - s.cx, z - s.cz); if (d < s.r && d > s.r0) return true; }
      else { const u = (x - s.cx) * s.c + (z - s.cz) * s.s, v = -(x - s.cx) * s.s + (z - s.cz) * s.c; if (Math.abs(u) < s.w / 2 && Math.abs(v) < s.d / 2) return true; }
    }
    return false;
  };
  const a = plan.area ?? {}, cx = a.cx ?? a.bounds?.cx ?? 0, cz = a.cz ?? a.bounds?.cz ?? 0, r = (a.r ?? a.bounds?.r ?? plan.knobs?.size ?? 100) * 1.08;
  return { inside, box: { x0: cx - r, x1: cx + r, z0: cz - r, z1: cz + r }, stats: { roads: R.segs.length, footprints: nf, squares: ns } };
}
