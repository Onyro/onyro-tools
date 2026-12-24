// Grey stand-ins for furnishing and planting slots (knob slotProxies). The planner fills slots with Library models;
// these only show where and how big. One merged mesh, one draw.
import { Buckets } from './geo.js';
export function buildProxies(THREE, plan) {
  const B = new Buckets();
  for (const s of plan.slots) {
    if (['lawn', 'rug', 'pendant', 'screen'].includes(s.type)) continue;
    const [x, y, z] = s.position, W = s.size.w[1], D = s.size.d[1], H = s.size.h[1];
    B.setVolume({ x, y, z, rot: s.yaw || 0 });
    if (s.type === 'tree') { B.box('clay', -0.15, 0, -0.15, 0.15, H * 0.45, 0.15); B.box('clay', -W / 2, H * 0.4, -D / 2, W / 2, H, D / 2); }
    else B.box('clay', -W / 2, 0, -D / 2, W / 2, H, D / 2);
  }
  B.setIdentity(); return B;
}
