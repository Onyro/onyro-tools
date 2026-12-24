// ground-boxes.js: the boxes a shared ground carpet refreshes in one frame (web/build-add-make.js groundRefresh). A frame's joins refresh their own boxes: overlapping boxes are merged, and past `max` boxes the cheapest pairs (least added area) merged until max are left. One box round two carpets 1 km apart emptied every near cell of the shared ground each frame while the far carpets joined (res-12). refreshBoxes(list, max = REFRESH_BOXES) -> [{ x0, z0, x1, z1 }]
export const REFRESH_BOXES = 16;
const meets = (a, b) => a.x0 <= b.x1 && b.x0 <= a.x1 && a.z0 <= b.z1 && b.z0 <= a.z1;
const join = (a, b) => ({ x0: Math.min(a.x0, b.x0), z0: Math.min(a.z0, b.z0), x1: Math.max(a.x1, b.x1), z1: Math.max(a.z1, b.z1) });
export function refreshBoxes(list, max = REFRESH_BOXES) {
  const out = [];
  for (const b of list ?? []) {
    let m = { x0: b.x0, z0: b.z0, x1: b.x1, z1: b.z1 }, hit = true;
    while (hit) { hit = false; for (let i = out.length - 1; i >= 0; i--) if (meets(out[i], m)) { m = join(out[i], m); out.splice(i, 1); hit = true; } }
    out.push(m);
  }
  /*
 * PAST max, THE CHEAPEST MERGES. Was one box round them all (a frame of joins at both ends of the land emptied every cell between). Now the pair whose joined box adds the
 * least area is merged, again until max are left, each merge taking in any box it now meets; near joins merge with near ones, a far one stays its own box
 */
  const area = (q) => (q.x1 - q.x0) * (q.z1 - q.z0);
  while (out.length > max) { let bi = 0, bj = 1, best = Infinity;
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) { const u = join(out[i], out[j]), c = area(u) - area(out[i]) - area(out[j]); if (c < best) { best = c; bi = i; bj = j; } }
    let m = join(out[bi], out[bj]); out.splice(bj, 1); out.splice(bi, 1); let hit = true;
    while (hit) { hit = false; for (let i = out.length - 1; i >= 0; i--) if (meets(out[i], m)) { m = join(out[i], m); out.splice(i, 1); hit = true; } }
    out.push(m); }
  return out;
}
