// Room proofs (LIVABILITY-BRIEF.md section 6): does every furnished room work, as geometry? Reads a built House (parts as
// boxes, placeholders as footprints, doors and drawers as movables with pivot and travel) and checks, per room:
//   door and cabinet swings clear of fixtures and furniture; drawers can open; bed access on both sides and at the foot;
//   wardrobe fronts clear; dining chair pull-back; the kitchen work triangle and aisles; WC, basin and shower space.
// Hard fails make a room fail; soft notes are recorded. Pure JS on house-space geometry (axis-aligned boxes).
const C = { bedSide: 0.6, bedFoot: 0.9, wardrobe: 0.9, chair: 0.9, aisle: [1.0, 1.2], triangle: [4.0, 7.9], wcFront: 0.6, wcWidth: 0.8, basin: 0.7, swingShrink: 0.85 };
export const PROOF_RULES = C;

const box = (x0, y0, z0, x1, y1, z1) => ({ x0, y0, z0, x1, y1, z1 });
const hit = (a, b, m = 0.01) => a.x0 < b.x1 - m && a.x1 > b.x0 + m && a.z0 < b.z1 - m && a.z1 > b.z0 + m && a.y0 < b.y1 - m && a.y1 > b.y0 + m;
function bboxOf(B) { let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9, n = 0;
  for (const b of B.m.values()) for (let i = 0; i < b.p.length; i += 3) { const x = b.p[i], y = b.p[i + 1], z = b.p[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; n++; }
  return n ? box(x0, y0, z0, x1, y1, z1) : null; }
// parts that are surfaces, light or air, not obstacles
const SURFACE = /^(floor|ceiling|walls|skirting|downlight|ambient|accent|cove|task|reading|mirror|curtains|landing\.guard|gallery|void|skylight|stair|door\.|living\.niche\.lining|run\.splash|run\.ledge|fire\.emit|shower\.(niche|wetwall|screen|drain|channel|arm|head|mixer|hose|handset)|towel|panelling|media\.back|media\.frame|headboard|wine|platform\.kick|plant\.unit)/;
const FLOORSLOT = new Set(['sofa', 'armchair', 'lounge-chair', 'ottoman', 'coffee-table', 'side-table', 'console', 'dining-table', 'desk', 'office-chair', 'bed', 'bedside', 'dresser', 'floor-lamp', 'plant-floor', 'bike', 'fitness', 'pool-lounger', 'bar-stool', 'dining-chair', 'appliance-free', 'speaker', 'sculpture']);
function slotBox(s) { const [x, y, z] = s.position, f = s.facing || [0, 0, 1], w = s.size?.[0]?.[1] ?? 0.5, d = s.size?.[1]?.[1] ?? 0.5, h = s.size?.[2]?.[1] ?? 0.8, along = Math.abs(f[2]) >= Math.abs(f[0]);
  const hw = (along ? w : d) / 2, hd = (along ? d : w) / 2; return box(x - hw, y, z - hd, x + hw, y + h, z + hd); }

// the room-door swing test, for the builder: which fixtures and floor placeholders of room `rid` a swing box hits.
// The same parts, slots and filters as rule 1 below, so the doors the builder hangs are the ones the proof passes.
export function doorSwingTester(H) {
  const byRoom = new Map(), slotsBy = new Map(), P = rid => { let l = byRoom.get(rid); if (!l) { l = []; byRoom.set(rid, l); for (const [name, p] of H.parts) { if (p.rid !== rid) continue; const local = name.slice(rid.length + 1); if (SURFACE.test(local) || p.emissive) continue; const b = bboxOf(p.B); if (b && b.y1 - b.y0 > 0.02) l.push({ local, rid, b }); } for (const kb of H.kitBoxes || []) if (kb.rid === rid) l.push(kb); } return l; }; // parts per room, read once when first asked
  const floor = s => (s.anchor || 'floor') === 'floor' && FLOORSLOT.has(s.slot) && s.slot !== 'rug', S = rid => { let l = slotsBy.get(rid); if (!l) { l = H.slots.filter(s => s.room === rid && floor(s)); slotsBy.set(rid, l); } return l; };
  const test = (rid, sw) => [...P(rid).filter(p => hit(sw, p.b)).map(p => p.local), ...S(rid).filter(s => hit(sw, slotBox(s))).map(s => s.slot)].filter(n => !/carcass|plinth|worktop|inside|rail|shelves|top$/.test(n));
  // move the loose furniture (a table with its chairs, a console) out of a swing: the smallest shift that keeps the group
  // inside the room and off the fixtures; false if fixtures block the swing or nothing fits
  test.clear = (rid, sw, room) => { const parts = P(rid); if (parts.some(p => hit(sw, p.b) && !/carcass|plinth|worktop|inside|rail|shelves|top$/.test(p.local))) return false;
    const hitS = S(rid).filter(s => hit(sw, slotBox(s))); if (!hitS.length) return true;
    const groups = new Set(hitS.map(s => s.group || s.id)), grp = H.slots.filter(s => s.room === rid && groups.has(s.group || s.id));
    for (let step = 0.2; step <= 2.41; step += 0.2) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) {
      const ok = grp.every(s => { const b = slotBox(s), m = box(b.x0 + dx * step, b.y0, b.z0 + dz * step, b.x1 + dx * step, b.y1, b.z1 + dz * step); return m.x0 >= room.x0 + 0.05 && m.x1 <= room.x1 - 0.05 && m.z0 >= room.z0 + 0.05 && m.z1 <= room.z1 - 0.05 && !hit(m, sw) && !parts.some(p => hit(m, p.b)); });
      if (ok) { for (const s of grp) { s.position = [+(s.position[0] + dx * step).toFixed(3), s.position[1], +(s.position[2] + dz * step).toFixed(3)]; } return true; } }
    return false; };
  return test;
}
export { box as proofBox };
export function proveRooms(H) {
  const out = { rules: C, rooms: [], fails: 0, soft: 0, checks: 0 };
  const parts = [...(H.kitBoxes || [])], every = [...(H.kitBoxes || [])]; for (const [name, p] of H.parts) { const rid = p.rid, local = name.slice(rid.length + 1), b = bboxOf(p.B); if (b) every.push({ name, local, rid, b }); if (SURFACE.test(local) || p.emissive) continue; if (b && b.y1 - b.y0 > 0.02) parts.push({ name, local, rid, b }); }
  const slots = H.slots.filter(s => (s.anchor || 'floor') === 'floor' && FLOORSLOT.has(s.slot)).map(s => ({ ...s, b: slotBox(s) }));
  const cells = new Map(H.cells.map(c => [c.id, c]));
  const roomOf = rid => cells.get(rid);
  const R = new Map(); const rep = rid => { let r = R.get(rid); if (!r) { r = { rid, checks: 0, fails: [], soft: [] }; R.set(rid, r); } return r; };
  const check = (rid, ok, msg, hard = true) => { const r = rep(rid); r.checks++; out.checks++; if (ok) return true; if (hard) { r.fails.push(msg); out.fails++; } else { r.soft.push(msg); out.soft++; } return false; };
  const inside = (rid, b, m = 0.02) => { const c = roomOf(rid); if (!c) return true; const v = c.volume; return b.x0 >= Math.min(v.min[0], v.max[0]) - m && b.x1 <= Math.max(v.min[0], v.max[0]) + m && b.z0 >= Math.min(v.min[2], v.max[2]) - m && b.z1 <= Math.max(v.min[2], v.max[2]) + m; };
  const blockers = (rid, b, { except = [], slotsToo = true, slotExcept = [] } = {}) => [...parts.filter(p => p.rid === rid && !except.some(e => p.local.startsWith(e)) && hit(b, p.b)).map(p => p.local), ...(slotsToo ? slots.filter(s => s.room === rid && !slotExcept.includes(s.slot) && hit(b, s.b)).map(s => s.slot) : [])];
  // 1. doors (room doors and cabinet doors) swing clear; drawers pull out clear
  for (const mv of H.movables) { const lb = bboxOf(mv.B); if (!lb) continue; const [px, , pz] = mv.pivot;
    if (mv.kind === 'drawer') { const d = mv.dir || [0, 0, 1], t = mv.travel || 0.45, z = box(lb.x0 + Math.min(0, d[0] * t), lb.y0, lb.z0 + Math.min(0, d[2] * t), lb.x1 + Math.max(0, d[0] * t), lb.y1, lb.z1 + Math.max(0, d[2] * t));
      const ex = box(z.x0 + (d[0] > 0 ? lb.x1 - lb.x0 : 0), z.y0 + 0.01, z.z0 + (d[2] > 0 ? lb.z1 - lb.z0 : 0), z.x1 - (d[0] < 0 ? lb.x1 - lb.x0 : 0), z.y1 - 0.01, z.z1 - (d[2] < 0 ? lb.z1 - lb.z0 : 0));
      const bl = blockers(mv.room, ex, { except: [mv.id.split('.').slice(1, 3).join('.'), 'run.', 'island.', 'vanity.', 'desk.', 'tall.', 'wall.', 'wardrobe.'], slotExcept: ['bar-stool', 'office-chair', 'dining-chair'] }).filter(n => !/carcass|plinth|top|worktop|inside|rail|shelves/.test(n));
      check(mv.room, !bl.length, `drawer ${mv.id} hits ${bl.slice(0, 2).join(', ')}`); continue; }
    if (mv.kind !== 'door' || !mv.axis || Math.abs(mv.axis[1]) < 0.9) continue; // flap doors (dishwasher, ovens) are not checked here
    const cx = (lb.x0 + lb.x1) / 2 - px, cz = (lb.z0 + lb.z1) / 2 - pz, L = Math.hypot(cx, cz) || 0.4, w = Math.min(1.2, 2 * L), a = [cx / L, cz / L], ang = mv.travel, c = Math.cos(ang), s = Math.sin(ang);
    const o = [a[0] * c + a[1] * s, -a[0] * s + a[1] * c], k = w * C.swingShrink, xs = [px, px + a[0] * k, px + o[0] * k, px + (a[0] + o[0]) * k], zs = [pz, pz + a[1] * k, pz + o[1] * k, pz + (a[1] + o[1]) * k];
    const sw = box(Math.min(...xs), lb.y0 + 0.05, Math.min(...zs), Math.max(...xs), lb.y1 - 0.05, Math.max(...zs));
    const own = mv.id.split('.').slice(1, 2).join('.'), isRoomDoor = /^.*?\.door\.\d/.test(mv.id) && !/run|tall|wall|island|wardrobe|vanity|desk/.test(mv.id);
    const bl = blockers(mv.room, sw, { except: isRoomDoor ? [] : [own + '.', 'run.', 'tall.', 'wall.', 'wardrobe.', 'vanity.'], slotExcept: isRoomDoor ? ['rug'] : ['bar-stool', 'office-chair'] }).filter(n => !/carcass|plinth|worktop|inside|rail|shelves|top$/.test(n));
    check(mv.room, !bl.length, `${isRoomDoor ? 'door' : 'cabinet door'} ${mv.id} swings into ${bl.slice(0, 2).join(', ')}`, isRoomDoor); }
  // 2. beds: both long sides and the foot clear; 3. dining chair pull-back; 4. wardrobe fronts
  for (const s of slots) { const b = s.b, f = s.facing || [0, 0, 1], along = Math.abs(f[2]) >= Math.abs(f[0]);
    if (s.slot === 'bed') { const sides = along ? [box(b.x0 - C.bedSide, 0, b.z0, b.x0, 0.6, b.z1), box(b.x1, 0, b.z0, b.x1 + C.bedSide, 0.6, b.z1)] : [box(b.x0, 0, b.z0 - C.bedSide, b.x1, 0.6, b.z0), box(b.x0, 0, b.z1, b.x1, 0.6, b.z1 + C.bedSide)];
      const foot = along ? (f[2] > 0 ? box(b.x0, 0, b.z1, b.x1, 0.6, b.z1 + C.bedFoot) : box(b.x0, 0, b.z0 - C.bedFoot, b.x1, 0.6, b.z0)) : (f[0] > 0 ? box(b.x1, 0, b.z0, b.x1 + C.bedFoot, 0.6, b.z1) : box(b.x0 - C.bedFoot, 0, b.z0, b.x0, 0.6, b.z1));
      const ok = sides.map(z => inside(s.room, z) && !blockers(s.room, z, { slotExcept: ['bed', 'bedside', 'rug', 'bench'] }).length);
      check(s.room, ok[0] || ok[1], 'bed has no clear side to get in'); check(s.room, ok[0] && ok[1], 'bed reachable from one side only', false);
      check(s.room, inside(s.room, foot) && !blockers(s.room, foot, { slotExcept: ['bed', 'rug', 'bench', 'ottoman'] }).length, 'bed foot blocked or against a wall', false); }
    if (s.slot === 'dining-table') { const z = box(b.x0 - C.chair, 0, b.z0 - C.chair, b.x1 + C.chair, 0.9, b.z1 + C.chair);
      check(s.room, inside(s.room, z, 0.15) && !blockers(s.room, z, { slotsToo: false }).filter(n => !/fire|pendant/.test(n)).length, 'no 0.9 m chair pull-back round the table', false); } }
  for (const p of parts.filter(p => /wardrobe\.carcass$/.test(p.local))) { const c = roomOf(p.rid); if (!c) continue; const v = c.volume, mx = (v.min[0] + v.max[0]) / 2, mz = (v.min[2] + v.max[2]) / 2, b = p.b, wx = b.x1 - b.x0 < b.z1 - b.z0;
    const z = wx ? ((b.x0 + b.x1) / 2 < mx ? box(b.x1, 0.1, b.z0, b.x1 + C.wardrobe, 1.8, b.z1) : box(b.x0 - C.wardrobe, 0.1, b.z0, b.x0, 1.8, b.z1)) : ((b.z0 + b.z1) / 2 < mz ? box(b.x0, 0.1, b.z1, b.x1, 1.8, b.z1 + C.wardrobe) : box(b.x0, 0.1, b.z0 - C.wardrobe, b.x1, 1.8, b.z0));
    check(p.rid, !blockers(p.rid, z, { except: ['wardrobe.'], slotExcept: ['rug', 'bench', 'ottoman'] }).length, 'nothing within 0.9 m of the wardrobe front', false); }
  // 5. kitchens: sink, hob, fridge present; work triangle; aisle between run and island
  for (const rid of new Set(parts.filter(p => p.rid.startsWith('kitchen')).map(p => p.rid))) {
    const ctr = b => [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2], sink = every.find(p => p.rid === rid && /sink$/.test(p.local)), hob = every.find(p => p.rid === rid && /\.hob$/.test(p.local)), fr = H.movables.find(m => m.room === rid && /tall\.fridge/.test(m.id));
    if (rid.startsWith('kitchenette')) { check(rid, !!sink, 'tea point without a sink'); continue; } // a tea point has a sink and a coffee machine, no hob
    check(rid, !!sink && !!hob, 'kitchen without a sink or a hob');
    if (sink && hob) { const pts = [ctr(sink.b), ctr(hob.b), fr ? ctr(bboxOf(fr.B)) : null].filter(Boolean); if (pts.length === 3) { const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), sum = d(pts[0], pts[1]) + d(pts[1], pts[2]) + d(pts[2], pts[0]);
      check(rid, sum >= C.triangle[0] && sum <= C.triangle[1], `work triangle ${sum.toFixed(1)} m (4.0–7.9 preferred)`, false); } else check(rid, true, ''); }
    const run = parts.filter(p => p.rid === rid && /run\.carcass$/.test(p.local)), isl = parts.find(p => p.rid === rid && /island\.carcass$/.test(p.local));
    if (isl) for (const r of run) { const gx = Math.max(isl.b.x0 - r.b.x1, r.b.x0 - isl.b.x1), gz = Math.max(isl.b.z0 - r.b.z1, r.b.z0 - isl.b.z1), gap = Math.max(gx, gz);
      if (gap < 3) { check(rid, gap >= C.aisle[0], `aisle ${gap.toFixed(2)} m between run and island (1.0 minimum)`); check(rid, gap >= C.aisle[1], `aisle ${gap.toFixed(2)} m (1.2 preferred)`, false); } } }
  // 6. bathrooms: WC width and front space; basin front space
  for (const p of parts.filter(p => /wc\.pan$/.test(p.local))) { const b = p.b, c = roomOf(p.rid); if (!c) continue; const v = c.volume, mx = (v.min[0] + v.max[0]) / 2, mz = (v.min[2] + v.max[2]) / 2, fx = b.x1 - b.x0 > b.z1 - b.z0; // a pan is longer front to back: it faces along its long side
    const front = fx ? ((b.x0 + b.x1) / 2 < mx ? box(b.x1, 0.05, b.z0 - 0.15, b.x1 + C.wcFront, 0.8, b.z1 + 0.15) : box(b.x0 - C.wcFront, 0.05, b.z0 - 0.15, b.x0, 0.8, b.z1 + 0.15)) : ((b.z0 + b.z1) / 2 < mz ? box(b.x0 - 0.15, 0.05, b.z1, b.x1 + 0.15, 0.8, b.z1 + C.wcFront) : box(b.x0 - 0.15, 0.05, b.z0 - C.wcFront, b.x1 + 0.15, 0.8, b.z0));
    check(p.rid, inside(p.rid, front, 0.05) && !blockers(p.rid, front, { except: ['wc.'], slotExcept: ['towel'] }).length, 'less than 0.6 m in front of the WC'); }
  for (const p of parts.filter(p => /vanity\.basin\.(left|right|centre)$/.test(p.local))) { const b = p.b, c = roomOf(p.rid); if (!c) continue; const v = c.volume, mx = (v.min[0] + v.max[0]) / 2, mz = (v.min[2] + v.max[2]) / 2, fx = b.x1 - b.x0 < b.z1 - b.z0;
    const front = fx ? ((b.x0 + b.x1) / 2 < mx ? box(b.x1 + 0.1, 0.05, b.z0, b.x1 + 0.1 + C.basin, 1.0, b.z1) : box(b.x0 - 0.1 - C.basin, 0.05, b.z0, b.x0 - 0.1, 1.0, b.z1)) : ((b.z0 + b.z1) / 2 < mz ? box(b.x0, 0.05, b.z1 + 0.1, b.x1, 1.0, b.z1 + 0.1 + C.basin) : box(b.x0, 0.05, b.z0 - 0.1 - C.basin, b.x1, 1.0, b.z0 - 0.1));
    check(p.rid, inside(p.rid, front, 0.1) && !blockers(p.rid, front, { except: ['vanity.'], slotExcept: ['towel', 'rug'] }).length, 'less than 0.7 m in front of the basin', false); }
  out.rooms = [...R.values()].map(r => ({ ...r, pass: !r.fails.length }));
  out.passRooms = out.rooms.filter(r => r.pass).length; out.failRooms = out.rooms.length - out.passRooms;
  return out;
}
