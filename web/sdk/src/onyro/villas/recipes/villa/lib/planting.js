// Planting never stands in the house: every tree, palm, hedge, shrub and pot is pushed out of any block that comes down to
// its level (trunks / bodies), and a tree's canopy is kept from burying itself in a wall (it may overhang by 40% of its
// radius). Moves go straight away from the nearest block face; a plant that cannot clear in 6 m is dropped and recorded.
const r2 = x => +x.toFixed(2);
function sdBox(v, x, z) { const c = Math.cos(v.rot || 0), s = Math.sin(v.rot || 0), dx = x - v.x, dz = z - v.z, lx = c * dx - s * dz, lz = s * dx + c * dz;
  const qx = Math.abs(lx) - v.w / 2, qz = Math.abs(lz) - v.d / 2, d = qx > 0 || qz > 0 ? Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) : Math.max(qx, qz);
  let gx, gz; if (qx > 0 || qz > 0) { gx = Math.max(qx, 0) * Math.sign(lx); gz = Math.max(qz, 0) * Math.sign(lz); } else if (qx > qz) { gx = Math.sign(lx) || 1; gz = 0; } else { gx = 0; gz = Math.sign(lz) || 1; }
  const n = Math.hypot(gx, gz) || 1; gx /= n; gz /= n; return { d, n: [c * gx + s * gz, -s * gx + c * gz] }; }
export function clearOf(plan, p, r, h, tree) {
  const vols = plan.volumes.filter(v => v.kind !== 'post' && v.h > 0.3);
  for (let it = 0; it < 12; it++) { let moved = false;
    for (const v of vols) { if (v.y > p[1] + h || v.y + v.h < p[1] + 0.05) continue; const low = v.y < p[1] + 2.2, need = low ? r : tree ? r * 0.6 * 1.0 : 0; if (!need) continue;
      const { d, n } = sdBox(v, p[0], p[2]); if (d < need) { const m = need - d + 0.05; p[0] = r2(p[0] + n[0] * m); p[2] = r2(p[2] + n[1] * m); moved = true; } }
    if (!moved) return true; }
  return false;
}
export function clearPlanting(plan) {
  const log = []; plan.planting = log;
  plan.slots = plan.slots.filter(s => {
    if (s.room !== -1 || !['tree', 'palm', 'hedge', 'shrub', 'bush', 'plant'].includes(s.type)) return true;
    const tree = s.type === 'tree' || s.type === 'palm', hedge = s.type === 'hedge', p = [...s.position], o = [...p];
    const r = hedge ? s.size.d[1] / 2 : tree ? Math.max(0.8, s.size.w[1] * 0.5) : s.size.w[1] / 2; // a tree's canopy radius; trunks clear by 0.8 within it
    const ok = tree ? clearOf(plan, p, 0.8, 2.2, false) && clearOf(plan, p, r, s.size.h[1], true) : clearOf(plan, p, r, s.size.h[1], false);
    const moved = Math.hypot(p[0] - o[0], p[2] - o[2]);
    if (!ok || moved > 6) { log.push({ id: s.id, action: 'dropped', why: 'no clear ground near the house' }); return false; }
    if (moved > 0.01) { s.position = p; log.push({ id: s.id, action: 'moved', by: r2(moved) }); }
    return true; });
}
export function clearPots(plan, list) { // garden placeholders (pots, tree points) after the second garden pass
  for (const ph of list) { if (!/pot-plant|tree-point|feature-tree/.test(ph.slot || '') || !ph.position || ph.anchor === 'planter') continue; /* a tree in its own planter (the entrance court) stays put */ const tree = /tree/.test(ph.slot), p = ph.position, w = ph.size?.w?.[1] || 0.6;
    if (tree) clearOf(plan, p, Math.max(0.8, w * 0.5), ph.size?.h?.[1] || 8, true); else clearOf(plan, p, w / 2, ph.size?.h?.[1] || 1, false); }
}
