// reach.js: buildPlan uses it to reject a layout candidate whose rooms the finished plan cannot reach (the planner's own graph and the built geometry can disagree).
import { faceFrame, facePoint, toHouse } from './plan.js';
const PRIVATE = new Set(['bedroom', 'bath', 'wc', 'dressing']);
export function unreachable(plan) {
  const rooms = plan.rooms.filter(r => r.type !== 'void'); if (!rooms.length) return [];
  const QT = v => v.rot && Math.abs(Math.sin(2 * v.rot)) < 1e-3; /* quarter turns (an L's wing); skewed bars keep the axis-box approximation */
  const Hr = r => { const v = plan.volumes[r.vol]; if (QT(v)) { const a = toHouse(v, [r.x0, 0, r.z0]), b = toHouse(v, [r.x1, 0, r.z1]); return { x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), z0: Math.min(a[2], b[2]), z1: Math.max(a[2], b[2]), y0: v.y + r.y, y1: v.y + r.y + r.h }; } return { x0: v.x + r.x0, x1: v.x + r.x1, z0: v.z + r.z0, z1: v.z + r.z1, y0: v.y + r.y, y1: v.y + r.y + r.h }; }; // a turned wing: its rooms into site axes
  const at = (x, y, z) => rooms.find(r => { const h = Hr(r); return x > h.x0 - 0.05 && x < h.x1 + 0.05 && z > h.z0 - 0.05 && z < h.z1 + 0.05 && y > h.y0 - 0.3 && y < h.y1; });
  const E = new Map(rooms.map(r => [r.id, new Set()])), link = (a, b) => { if (a && b && a !== b) { E.get(a.id).add(b.id); E.get(b.id).add(a.id); } };
  for (const w of plan.walls) { const v = plan.volumes[w.vol], alongX = Math.abs(w.x1 - w.x0) > Math.abs(w.z1 - w.z0);
    for (const d of w.doors) { const lx = alongX ? w.x0 + d.at : w.x0, lz = alongX ? w.z0 : w.z0 + d.at, y = v.y + w.y + 1, ox = alongX ? 0 : 0.3, oz = alongX ? 0.3 : 0;
      const V = QT(v) ? v : { ...v, rot: 0 }, p1 = toHouse(V, [lx + ox, 0, lz + oz]), p2 = toHouse(V, [lx - ox, 0, lz - oz]); link(at(p1[0], y, p1[2]), at(p2[0], y, p2[2])); } }
  // passages and exterior doors: a passage joins the rooms on its two sides; an outside door makes its room an entry
  const outsideDoor = new Set();
  for (const o of plan.openings) { if (!(o.passage || o.door || o.kind === 'door')) continue; const v = plan.volumes[o.vol], F = faceFrame(v, o.face), u = (o.u0 + o.u1) / 2, y = o.v0 + 1;
    const pin = toHouse(v, facePoint(F, u, y, (o.t || 0.3) + 0.35)), pout = toHouse(v, facePoint(F, u, y, -0.35)), a = at(...pin); let b = at(...pout); if (!b && o.passage) for (const dd of [-0.6, -0.9]) { b = at(...toHouse(v, facePoint(F, u, y, dd))); if (b) break; } /* a passage reaches through a gap and the next block's wall */
    if (a && b) link(a, b); else if (a) outsideDoor.add(a.id); }
  { const E = plan.entrance; if (E && E.opening == null && E.vol != null) { const v = plan.volumes[E.vol], F = faceFrame(v, E.face), a = at(...toHouse(v, facePoint(F, (E.u0 + E.u1) / 2, (E.v0 || 0) + 1, 0.65))); if (a) outsideDoor.add(a.id); } } // a door panel within a curtain wall (entrance.js) is not an opening record
  // open plan: rooms of one storey touching along an edge with no wall there
  for (const a of rooms) for (const b of rooms) { if (a.id >= b.id || a.vol !== b.vol || a.st !== b.st) continue;
    const sharedX = (Math.abs(a.x1 - b.x0) < 0.02 || Math.abs(b.x1 - a.x0) < 0.02) && Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > 0.8, sharedZ = (Math.abs(a.z1 - b.z0) < 0.02 || Math.abs(b.z1 - a.z0) < 0.02) && Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.8;
    if (!sharedX && !sharedZ) continue; const x = sharedX ? (Math.abs(a.x1 - b.x0) < 0.02 ? a.x1 : a.x0) : null, z = sharedZ ? (Math.abs(a.z1 - b.z0) < 0.02 ? a.z1 : a.z0) : null;
    const lo = x !== null ? Math.max(a.z0, b.z0) : Math.max(a.x0, b.x0), hi = x !== null ? Math.min(a.z1, b.z1) : Math.min(a.x1, b.x1);
    const walled = plan.walls.some(w => w.vol === a.vol && w.st === a.st && (x !== null ? Math.abs(w.x0 - x) < 0.05 && Math.abs(w.x1 - x) < 0.05 && Math.min(hi, Math.max(w.z0, w.z1)) - Math.max(lo, Math.min(w.z0, w.z1)) > 0.3 : Math.abs(w.z0 - z) < 0.05 && Math.abs(w.z1 - z) < 0.05 && Math.min(hi, Math.max(w.x0, w.x1)) - Math.max(lo, Math.min(w.x0, w.x1)) > 0.3));
    if (!walled) link(a, b); }
  // stairs reach the room over their top; voids join living and gallery
  for (const s of rooms.filter(r => r.type === 'stair')) { const h = Hr(s); for (const o of rooms) { const g = Hr(o); if (o !== s && ['landing', 'stair', 'hall', 'corridor', 'gallery', 'lobby'].includes(o.type) && g.y0 > h.y1 - 0.2 && g.y0 < h.y1 + 1.3 && Math.min(g.x1, h.x1) - Math.max(g.x0, h.x0) > 0.2 && Math.min(g.z1, h.z1) - Math.max(g.z0, h.z0) > 0.2) link(s, o); } }
  for (const vd of plan.voids || []) link(plan.rooms[vd.below], plan.rooms[vd.gallery]);
  // the entrance: the ground-level hall or reception, else the largest ground room
  const minY = Math.min(...rooms.map(r => Hr(r).y0)), ground = rooms.filter(r => Hr(r).y0 < minY + 1.2), entry = ground.find(r => outsideDoor.has(r.id) && (r.type === 'hall' || r.type === 'reception' || r.type === 'lobby')) || ground.find(r => r.type === 'lobby' && r.core) || ground.find(r => r.type === 'hall' || r.type === 'reception') || ground.find(r => outsideDoor.has(r.id)) || ground.sort((a, b) => (b.x1 - b.x0) * (b.z1 - b.z0) - (a.x1 - a.x0) * (a.z1 - a.z0))[0];
  const garden = (plan.audit?.notes || []).map(n => /^block (\d+): entered from the garden/.exec(n)).filter(Boolean).map(m => +m[1]);
  const roots = [entry, ...rooms.filter(r => garden.includes(r.vol) && ['corridor', 'hall', 'landing'].includes(r.type)), ...rooms.filter(r => r.shopfront || r.deckEntry || (r.core && r.type === 'lobby' && outsideDoor.has(r.id)))].filter(Boolean); /* deck flats are entered from the access deck, served by the core */ /* shops are entered from the street */
  const bfs = (noPrivate) => { const seen = new Set(roots.map(r => r.id)), q = roots.map(r => r.id); while (q.length) { const c = q.shift(); const cr = plan.rooms[c]; const priv = noPrivate && !roots.some(r => r.id === c) && PRIVATE.has(cr.type); for (const n of E.get(c)) if (!seen.has(n) && (!priv || (cr.suite && plan.rooms[n].suite === cr.suite))) { seen.add(n); q.push(n); } } return seen; };
  return rooms.filter(r => !bfs(false).has(r.id));
}
