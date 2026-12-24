// Room builders: every room of the plan becomes a fitted, lit room with its placeholders and hero views. Everything built-in is modelled; everything movable is a placeholder.
import { Room, washers, baseRun, tallBank, wallUnits, island, extractor, walkInShower, bath, vanity, wc, towelRail, fireplace, mediaWall, panelling, headboard, wardrobe, deskWall, wineWall, ceiling, downlights, stairs, curtains, front, slabsWall, slabsFloor, skirting, floating, niche, bookNiche, skylightWell, curvedCorner, platform } from './kit.js';

const FLOOR = { garage: 'floorKitchen', lobby: 'floorHall', lift: 'floorHall', kitchenette: 'floorKitchen', focus: 'floorLiving', shop: 'floorHall', gallery: 'floorLiving', corridor: 'floorHall', dressing: 'floorBed', plant: 'floorKitchen', store: 'floorHall', kitchen: 'floorKitchen', bath: 'floorBath', wc: 'floorBath', utility: 'floorKitchen', bedroom: 'floorBed', dressing: 'floorBed', study: 'floorLiving', lounge: 'floorLiving', living: 'floorLiving', dining: 'floorLiving', hall: 'floorHall', stair: 'floorHall', landing: 'floorHall', reception: 'floorHall', open: 'floorLiving', meeting: 'floorLiving', core: 'floorHall' };
export function roomId(H, room) { const base = { lounge: H.k.loungeAs !== 'auto' ? H.k.loungeAs : 'lounge', utility: H.k.scullery ? 'scullery' : 'utility' }[room.type] || room.type; const n = H.count('rid:' + base); return n === 1 ? base : `${base}.${n}`; }

// a big room's floor and downlights in strips of about 40 m2, each its own slice (the same parts, keyed by room)
function inStrips(H, room, rid, fn) { const A = (room.x1 - room.x0) * (room.z1 - room.z0); if (A <= 60) return fn(new Room(H, room, rid));
  const n = Math.ceil(A / 40), alongX = room.x1 - room.x0 >= room.z1 - room.z0;
  for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, sub = alongX ? { ...room, x0: room.x0 + (room.x1 - room.x0) * a, x1: room.x0 + (room.x1 - room.x0) * b } : { ...room, z0: room.z0 + (room.z1 - room.z0) * a, z1: room.z0 + (room.z1 - room.z0) * b };
    (H.later ??= []).push(() => fn(new Room(H, sub, rid))); } }
export function buildRoom(H, room) {
  const rid = roomId(H, room), R = new Room(H, room, rid), S = H.style, type = rid.split('.')[0];
  room.rid = rid;
  // floor, ceiling, lighting plan
  const EN = H.plan.entrance, foyer = EN && EN.hall === room.id, fmat = foyer ? EN.pave.replace(/^g:/, '') : S[FLOOR[room.type] || 'floorLiving'] || 'oak-white-rift'; // the foyer floor is the entrance stone: one surface from the path to the hall
  if (type === 'landing') landingFloor(R, fmat);
  else inStrips(H, room, rid, Rs => { if (!slabsFloor(Rs, fmat)) Rs.p('floor', fmat).quad('floor', [Rs.room.x0, Rs.room.y + 0.004, Rs.room.z1], [Rs.room.x1, Rs.room.y + 0.004, Rs.room.z1], [Rs.room.x1, Rs.room.y + 0.004, Rs.room.z0], [Rs.room.x0, Rs.room.y + 0.004, Rs.room.z0], [[Rs.room.x0, -Rs.room.z1], [Rs.room.x1, -Rs.room.z1], [Rs.room.x1, -Rs.room.z0], [Rs.room.x0, -Rs.room.z0]], null, R.L); }); // a big room's floor in strips, one per slice
  const detail = ['living', 'dining', 'lounge', 'library', 'cinema', 'bedroom'].includes(type) ? S.ceilingDetail : type === 'kitchen' ? (S.ceilingDetail === 'coffers' ? 'cove' : S.ceilingDetail) : 'flat';
  const dh = room.void && typeof room.void === 'object' && Number.isFinite(room.lowH) ? room.void : null; /* a landing's void is the flag true (no lamp), not the double height's box: only the box has a lower ceiling */
  const drop = type === 'stair' && !room.sky || room.void && !dh ? 0 : dh ? voidCeiling(R) : ceiling(R, room.sky && ['coffers', 'beams', 'timber'].includes(detail) ? 'flat' : detail);
  skylightWell(R);
  const avoid = [];
  const B = BUILD[type] || BUILD.generic; B(R, avoid);
  // curved corners: halls, landings, galleries and receptions in the calm language, where both walls of a corner are free
  const curved = R.k.curvedWalls === 'on' || (R.k.curvedWalls !== 'off' && S.name === 'minimal');
  if (curved && ['hall', 'landing', 'gallery', 'reception'].includes(type) && R.w > 2.4 && R.d > 2.4) { const rr = Math.min(1.4, Math.min(R.w, R.d) * 0.32);
    const free = (s, a, b) => (R.spans(s, 3) || []).some(([u0, u1]) => u0 <= a + 0.03 && u1 >= b - 0.03);
    for (const [cx, cz, s1, s2, u1, u2] of [[0, 0, 'back', 'left', [0, rr], [R.d - rr, R.d]], [1, 0, 'back', 'right', [R.w - rr, R.w], [0, rr]]]) if (free(s1, ...u1) && free(s2, ...u2)) { curvedCorner(R, [cx, cz], rr); break; } }
  // a raised platform along the glazing of deep living rooms
  const plat = R.k.platforms === 'on' || (R.k.platforms !== 'off' && S.name === 'minimal');
  if (plat && type === 'living' && typeof room.void !== 'object' && R.d >= 6 && (R.spans('front') === null || glazedFront(R)) && !['suspended', 'column'].includes(S.fire)) platform(R, R.F.front, 1.6, 0.17, fmat); // along the glazed front, never under a free-standing fire
  if (!['bath', 'wc', 'stair', 'landing', 'spa'].includes(type)) skirting(R, detail === 'cove' && R.w > 3 && R.d > 3);
  if (['hall', 'reception', 'landing'].includes(type) && S.name !== 'minimal') { const sp = R.longest('back', 0.05) || R.longest('left', 0.05); if (sp && sp[1] - sp[0] > 1.5) slabsWall(R, 'walls.stone', S.fireStone === 'marble-nero' ? 'stone-travertine' : S.fireStone, R.longest('back', 0.05) ? R.F.back : R.F.left, sp[0], 0, sp[1], R.h - 0.004, { t: 0.02 }); }
  if (dh) { const vd = dh; for (const a of [[room.x0, room.z0, room.x1, vd.z0 + 0.3], [room.x0, vd.z1 - 0.3, room.x1, room.z1], [room.x0, room.z0, vd.x0 + 0.3, room.z1], [vd.x1 - 0.3, room.z0, room.x1, room.z1]]) avoid.push(a); }
  if (!['stair', 'landing', 'cinema'].includes(type)) inStrips(H, room, rid, Rs => downlights(Rs, drop, avoid, type === 'bath' || type === 'wc' ? 1.1 : 1.5)); // a big room's downlights in strips
  if (['living', 'bedroom', 'lounge', 'dining', 'library', 'study'].includes(type) && R.k.curtains && glazedFront(R)) curtains(R, R.F.front, 0, R.w);
  views(R, type);
  return R;
}
// the double-height living room's ceiling: high over the void, low around it, a fascia on every edge of the hole that is
// the slab edge above (lit under the gallery side); downlights in the low parts at the low ceiling
function voidCeiling(R) {
  const r = R.room, lo = r.lowH, vd = r.void, mat = R.S.ceiling, up = r.h - lo; // up: the void's extra height
  const q = (x0, z0, x1, z1, y) => { if (x1 - x0 < 0.02 || z1 - z0 < 0.02) return; R.p('ceiling', mat).quad('ceiling', [x0, R.y + y, z0], [x1, R.y + y, z0], [x1, R.y + y, z1], [x0, R.y + y, z1], [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], null, R.L); };
  const lows = [[r.x0, r.z0, r.x1, vd.z0], [r.x0, vd.z1, r.x1, r.z1], [r.x0, vd.z0, vd.x0, vd.z1], [vd.x1, vd.z0, r.x1, vd.z1]];
  for (const [x0, z0, x1, z1] of lows) { q(x0, z0, x1, z1, lo - 0.004);
    if ((x1 - x0) * (z1 - z0) > 1.2 && Math.min(x1 - x0, z1 - z0) > 0.7) for (let x = x0 + Math.min(0.9, (x1 - x0) / 2); x < x1 - 0.3; x += 1.5) for (let z = z0 + Math.min(0.9, (z1 - z0) / 2); z < z1 - 0.3; z += 1.5) {
      R.p('downlight.trims', 'metalInt').cyl('dl', x, z, 0.045, R.y + lo - 0.01, R.y + lo - 0.004, 18, R.L); R.p('ambient.emit', 'light', { emissive: true, group: `${R.rid}.ambient` }).cyl('dl', x, z, 0.032, R.y + lo - 0.012, R.y + lo - 0.009, 18, R.L);
      R.light({ kind: 'downlight', pos: [x, R.y + lo - 0.015, z], dir: [0, -1, 0], shape: { type: 'spot', inner: 20, outer: 40 }, lumens: 600, group: `${R.rid}.ambient` }); } }
  q(vd.x0, vd.z0, vd.x1, vd.z1, r.h - 0.004);
  // the hole's edges: a plaster fascia from the low ceiling up to the floor above, wherever the edge is inside the room
  const fy0 = lo - 0.02, fy1 = lo + 0.262;
  if (vd.z0 > r.z0 + 0.05) { R.boxXZ('void.fascia', 'plaster', vd.x0, fy0, vd.z0 - 0.02, vd.x1, fy1, vd.z0 + 0.002, 0.003);
    if (vd.gallery) { R.boxXZ('accent.emit', 'light', vd.x0 + 0.05, lo - 0.03, vd.z0 - 0.07, vd.x1 - 0.05, lo - 0.02, vd.z0 - 0.04, 0.001, { emissive: true, group: `${R.rid}.cove` });
      R.light({ kind: 'cove or slot strip', pos: [(vd.x0 + vd.x1) / 2, R.y + lo - 0.03, vd.z0 - 0.05], dir: [0, -1, 0], shape: { type: 'line', length: +(vd.x1 - vd.x0 - 0.1).toFixed(2) }, lumens: Math.round(300 * (vd.x1 - vd.x0)), group: `${R.rid}.cove` }); } }
  if (vd.z1 < r.z1 - 0.05) R.boxXZ('void.fascia', 'plaster', vd.x0, fy0, vd.z1 - 0.002, vd.x1, fy1, vd.z1 + 0.02, 0.003);
  if (vd.x0 > r.x0 + 0.05) R.boxXZ('void.fascia', 'plaster', vd.x0 - 0.02, fy0, vd.z0, vd.x0 + 0.002, fy1, vd.z1, 0.003);
  if (vd.x1 < r.x1 - 0.05) R.boxXZ('void.fascia', 'plaster', vd.x1 - 0.002, fy0, vd.z0, vd.x1 + 0.02, fy1, vd.z1, 0.003);
  for (let i = 0; i < 3; i++) R.slot('pendant', { xyz: [vd.x0 + (vd.x1 - vd.x0) * (0.3 + i * 0.2), R.y + lo + up * 0.25, (vd.z0 + vd.z1) / 2], anchor: 'ceiling', size: [[0.2, 0.5], [0.2, 0.5], [0.3, 0.8]], words: 'long-drop pendant on a fine cable', group: `${R.rid}.void.lighting`, clearance: 0 });
  return 0;
}
// a landing has a floor everywhere except over the stair coming up through it, and a glass guard on the open edges
function landingFloor(R, mat) {
  const r = R.room, v = R.v, y = R.y + 0.004, P = R.H.plan;
  const holes = P.holes.filter(h => !h.sky && !h.void && Math.abs(h.y - (v.y + r.y)) < 0.6).map(h => ({ x0: Math.max(r.x0, h.house.x0 - v.x), x1: Math.min(r.x1, h.house.x1 - v.x), z0: Math.max(r.z0, h.house.z0 - v.z), z1: Math.min(r.z1, h.house.z1 - v.z) })).filter(h => h.x1 - h.x0 > 0.2 && h.z1 - h.z0 > 0.2);
  const q = (x0, z0, x1, z1) => { if (x1 - x0 < 0.02 || z1 - z0 < 0.02) return; R.p('floor', mat).quad('floor', [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [[x0, -z1], [x1, -z1], [x1, -z0], [x0, -z0]], null, R.L); };
  const hh = holes[0];
  if (!hh) return q(r.x0, r.z0, r.x1, r.z1);
  q(r.x0, r.z0, r.x1, hh.z0); q(r.x0, hh.z1, r.x1, r.z1); q(r.x0, hh.z0, hh.x0, hh.z1); q(hh.x1, hh.z0, r.x1, hh.z1);
  // guards on the long open edges of the well (the stair arrives at a short end)
  const longX = hh.x1 - hh.x0 >= hh.z1 - hh.z0, g = R.p('landing.guard', 'glassClear');
  const edges = longX ? [[[hh.x0, hh.z0], [hh.x1, hh.z0], [0, 0, -1]], [[hh.x0, hh.z1], [hh.x1, hh.z1], [0, 0, 1]]] : [[[hh.x0, hh.z0], [hh.x0, hh.z1], [-1, 0, 0]], [[hh.x1, hh.z0], [hh.x1, hh.z1], [1, 0, 0]]];
  for (const [a, b, n] of edges) { const inside = (n[2] && ((n[2] < 0 && a[1] > r.z0 + 0.05) || (n[2] > 0 && a[1] < r.z1 - 0.05))) || (n[0] && ((n[0] < 0 && a[0] > r.x0 + 0.05) || (n[0] > 0 && a[0] < r.x1 - 0.05))); if (!inside) continue;
    g.panel('p', [a[0], y, a[1]], [b[0], y, b[1]], [b[0], y + 1.0, b[1]], [a[0], y + 1.0, a[1]], n.map(x => -x), 0.012, R.L); }
}
function glazedFront(R) { return R.H.plan.openings.some(o => o.room === R.room.id && o.face === 'front' && o.v1 - o.v0 > 1.8); }
const S_metal = R => R.S.metal || 'steel-blackened';
// a locker bank sized from the headcount, glazed phone booths (one per 15 people), a print point, and a breakout lounge at the end. Returns the strip taken.
function fitOut(R) { const none = { s: null, d: 0 }; if (R.w < 8 || R.d < 8) return none;
  const v = R.v, r = R.room, t = 0.6, edge = { back: r.z0 > -v.d / 2 + t, front: r.z1 < v.d / 2 - t, left: r.x0 > -v.w / 2 + t, right: r.x1 < v.w / 2 - t }; // inner edges: away from the facade
  const s0 = ['back', 'front', 'left', 'right'].filter(x => edge[x]).sort((p, q) => R.F[q].len - R.F[p].len)[0]; if (!s0 || R.F[s0].len < 8) return none;
  const f = R.F[s0], OFF = 1.2, a = 0.6, end = f.len - 0.6, U = (R.H?.plan?.units || []).find(u => u.id === r.unit), heads = U?.headcount || Math.round(R.w * R.d / 11), M = S_metal(R), cols = r.columns || [];
  const clear = (u, w, d0, d1) => { for (let k = 0; k < 20; k++) { const hit = cols.find(([x, z]) => { const p0 = R.at(f, u, d0), p1 = R.at(f, u + w, d1); return x > Math.min(p0[0], p1[0]) - 0.45 && x < Math.max(p0[0], p1[0]) + 0.45 && z > Math.min(p0[1], p1[1]) - 0.45 && z < Math.max(p0[1], p1[1]) + 0.45; }); if (!hit) return u; const q = (hit[0] - f.o[0]) * f.u[0] + (hit[1] - f.o[1]) * f.u[1]; u = q + 0.5; } return u; }; // step past the structural columns
  let u = clear(a, 1.2, OFF, OFF + 1.0);
  const LL = Math.min(7.2, Math.max(1.2, Math.ceil(heads / 6) * 0.4), (end - u) * 0.3); u = clear(u, LL, OFF, OFF + 1.0); // lockers: back to back, three high, 0.4 m wide, one a person
  for (const [d0, d1, j] of [[OFF, OFF + 0.5, OFF], [OFF + 0.5, OFF + 1.0, OFF + 1.0]]) { R.ibox('fitout.lockers', 'oak-white-rift', f, u, 0, d0, u + LL, 1.6, d1); for (let x = u + 0.4; x < u + LL - 0.05; x += 0.4) R.ibox('fitout.lockers.joints', 'dark', f, x - 0.004, 0.02, j - 0.002, x + 0.004, 1.58, j + 0.002); for (const y of [0.53, 1.06]) R.ibox('fitout.lockers.joints', 'dark', f, u, y - 0.004, j - 0.002, u + LL, y + 0.004, j + 0.002); }
  R.ibox('fitout.lockers.top', 'plaster', f, u - 0.02, 1.6, OFF - 0.02, u + LL + 0.02, 1.63, OFF + 1.02); R.slot('plant-table', { f, at: [u + LL / 2, 1.63, OFF + 0.5], anchor: 'worktop', size: [[0.3, 0.6], [0.3, 0.5], [0.3, 0.6]], words: 'trailing plants on the lockers', clearance: 0 }); u += LL + 0.5;
  const nb = Math.max(1, Math.min(4, Math.ceil(heads / 15))); for (let i = 0; i < nb; i++) { u = clear(u, 1.2, OFF, OFF + 1.2); if (u + 1.2 > end - 4) break; // a booth: felt shell, a smoked-glass front, a shelf desk and a stool
    for (const [u0, u1, d0, d1] of [[u, u + 0.06, OFF, OFF + 1.2], [u + 1.14, u + 1.2, OFF, OFF + 1.2], [u, u + 1.2, OFF, OFF + 0.06]]) R.box('fitout.booth', 'fabric-linen', f, u0, 0, d0, u1, 2.3, d1, 0.003);
    R.box('fitout.booth', 'fabric-linen', f, u, 2.24, OFF, u + 1.2, 2.3, OFF + 1.2, 0.003); R.box('fitout.booth.glass', 'glass-smoked', f, u + 0.06, 0.02, OFF + 1.17, u + 1.14, 2.22, OFF + 1.2, 0.001); R.box('fitout.booth.frame', M, f, u + 0.06, 0, OFF + 1.15, u + 1.14, 0.04, OFF + 1.2, 0.001);
    R.box('fitout.booth.shelf', 'oak-white-rift', f, u + 0.1, 0.98, OFF + 0.06, u + 1.1, 1.02, OFF + 0.45, 0.002); R.slot('bar-stool', { f, at: [u + 0.6, 0, OFF + 0.75], size: [[0.38, 0.45], [0.38, 0.45], [0.62, 0.7]], words: 'booth stool', group: `${R.rid}.booth.${i}`, clearance: 0 }); u += 1.4; }
  u = clear(u, 1.2, OFF, OFF + 0.6); if (u + 1.4 < end - 4) { R.box('fitout.print', 'cabinet', f, u, 0, OFF, u + 1.2, 0.75, OFF + 0.6, 0.003); R.box('fitout.print.unit', 'plaster', f, u + 0.15, 0.75, OFF + 0.05, u + 1.05, 1.15, OFF + 0.55, 0.004); R.box('fitout.print.unit', 'dark', f, u + 0.2, 1.15, OFF + 0.1, u + 1.0, 1.18, OFF + 0.5, 0.002); u += 1.6; } // a print point
  if (end - u >= 4) { const cu = (u + end) / 2, g = `${R.rid}.breakout`; // the breakout lounge: a sofa, two chairs, a low table, a rug
    R.slot('breakout-sofa', { f, at: [cu, 0, OFF + 0.5], size: [[2.0, 2.6], [0.85, 1.0], [0.7, 0.85]], words: 'breakout sofa', group: g, clearance: 0.5 });
    for (const s of [-1, 1]) R.slot('lounge-chair', { f, at: [cu + s * 1.1, 0, OFF + 2.2], faceDir: [0, -1], size: [[0.7, 0.85], [0.7, 0.85], [0.7, 0.8]], words: 'breakout lounge chair', group: g, clearance: 0.4 });
    R.slot('coffee-table', { f, at: [cu, 0, OFF + 1.4], size: [[0.9, 1.2], [0.6, 0.8], [0.35, 0.45]], words: 'low table', group: g, clearance: 0.3 }); R.slot('rug', { f, at: [cu, 0, OFF + 1.4], size: [[2.4, 3.0], [2.0, 2.6], [0.01, 0.02]], words: 'wool rug', group: g, clearance: 0 }); }
  return { s: s0, d: OFF + 2.9 }; }
// a town hall: rows of stacking chairs facing a screen wall, a low stage under it
function townHall(R) { const f = R.F.back, sc = R.longest('front', 1.0) ? 'front' : 'back', F = R.F[sc], g = `${R.rid}.townhall`, W = F.len, D = sc === 'front' || sc === 'back' ? R.d : R.w;
  R.box('townhall.stage', 'oak-white-rift', F, 0.4, 0, 0, W - 0.4, 0.3, 2.0, 0.004); R.slot('tv', { f: F, at: [W / 2, 1.4, 0.05], anchor: 'wall', size: [[2.4, 3.6], [0.05, 0.1], [1.4, 2.0]], words: 'large presentation screen', group: g, clearance: 0 });
  const per = Math.max(2, Math.floor((W - 2.2) / 0.55)), rows = Math.max(1, Math.floor((D - 3.6) / 0.95)); for (let r = 0; r < rows; r++) for (let i = 0; i < per; i++) { const uu = 0.5 + i * 0.55 + (i >= per / 2 ? 1.2 : 0); if (uu > W - 0.4) continue; R.slot('dining-chair', { f: F, at: [uu, 0, 3.2 + r * 0.95], faceDir: [0, -1], size: [[0.45, 0.5], [0.5, 0.55], [0.8, 0.85]], words: 'stacking chair', group: g, clearance: 0.3 }); } }
const side = (R, prefer = ['back', 'left', 'right'], min = 1.2, maxSill = 1.0) => { let best = null; for (const s of prefer) { const sp = R.longest(s, maxSill); if (sp && sp[1] - sp[0] >= min && (!best || sp[1] - sp[0] > best.sp[1] - best.sp[0] + 0.3)) best = { s, sp, f: R.F[s] }; } return best; };
const W = (R, minimal, lux) => R.S.name === 'minimal' ? minimal : lux;

const BUILD = {
  kitchen(R, avoid) {
    const S = R.S, main = side(R, ['back', 'left', 'right'], 2.0) || side(R, ['back', 'left', 'right'], 1.0) || side(R, ['front', 'back', 'left', 'right'], 1.2, 0.85), islandHob = !main || main.sp[1] - main.sp[0] < 2.0; // last resort: a run under a window sill
    if (!main) { const L = Math.min(3.2, Math.max(1.4, R.w - 1.6)); island(R, R.w / 2, Math.min(1.2, Math.max(0.6, (R.d - 0.95) / 2)), L, 0.95, { hob: true, sink: true }); return; } // no free wall: an island with both
    let [u0, u1] = main.sp; const f = main.f;
    if (u1 - u0 >= 4.2 && R.h >= 2.6) { tallBank(R, f, u0, u0 + 1.2, { roles: ['fridge', 'oven'] }); u0 += 1.2; }
    const n = Math.max(2, Math.round((u1 - u0) / 0.6)), sink = Math.max(0, Math.floor(n * 0.3)), hob = Math.min(n - 1, Math.floor(n * 0.72));
    const roles = {}; if (!islandHob) roles[hob] = 'hob'; roles[Math.min(n - 1, sink + 1)] = 'dishwasher'; if (hob - 1 > sink + 1) roles[hob - 1] = 'drawers';
    baseRun(R, f, u0, u1, { roles, sink, hob: islandHob ? null : hob, splashTop: S.extractor === 'hood' || R.h < 2.6 ? 1.5 : 1.5 });
    const mw = (u1 - u0) / n, hu = u0 + (hob + 0.5) * mw;
    if (S.extractor === 'hood' || S.extractor === 'ceiling') extractor(R, f, hu, S.extractor, S.extractor === 'hood' && S.name !== 'minimal' ? S.metal : 'metalInt');
    if (R.h >= 2.6) { const gapA = hu - 0.5, gapB = hu + 0.5; if (S.extractor === 'hood') { if (gapA - u0 > 0.5) wallUnits(R, f, u0, gapA); if (u1 - gapB > 0.5) wallUnits(R, f, gapB, u1); } else if (S.name === 'minimal' || R.k.openShelves) wallUnits(R, f, u0 + 0.3, u1 - 0.3, { open: true }); else wallUnits(R, f, u0, u1); }
    // L: a second run on an adjacent wall
    if ((R.k.kitchenLayout === 'L' || R.k.kitchenLayout === 'U' || (R.k.kitchenLayout === 'auto' && main.s === 'back')) ) for (const s2 of (R.k.kitchenLayout === 'U' ? ['left', 'right'] : ['right', 'left'])) { const sp = R.longest(s2); if (!sp) continue; const a = Math.max(sp[0], s2 === 'left' ? 0 : 0.62), b = Math.min(sp[1], R.F[s2].len - (s2 === 'right' ? 0 : 0.62)); if (b - a >= 1.2) { baseRun(R, R.F[s2], s2 === 'right' ? Math.max(a, 0.62) : a, s2 === 'left' ? Math.min(b, R.F[s2].len - 0.62) : b, { plinthLight: true }); if (R.k.kitchenLayout !== 'U') break; } }
    // island
    const fb = R.F.back, cd = (main.s === 'back' ? 0.62 : 0) + 1.1, L = Math.min(3.2, R.w - 3.4), Wd = 0.95; /* 1.05 m aisles to the side runs too */
    if (R.k.kitchenIsland !== false && S.islandType !== 'none' && R.d >= cd + Wd + 1.4 && L >= 1.6) { island(R, R.w / 2, cd, L, Wd, { hob: islandHob }); avoid.push([R.room.x0 + R.w / 2 - L / 2, R.room.z0 + cd, R.room.x0 + R.w / 2 + L / 2, R.room.z0 + cd + Wd + 0.3]);
      if (S.extractor === 'downdraft') R.light({ kind: 'downlight', pos: R.P(fb, R.w / 2, R.h - 0.01, cd + 0.4), shape: { type: 'spot', inner: 15, outer: 30 }, lumens: 700, group: `${R.rid}.task` }); }
    else if (R.d > 0.62 + 1.2 + 0.95 + 0.9 && R.w - 2.6 >= 1.2) R.slot('dining-table', { f: fb, at: [R.w / 2, 0, Math.max(R.d * 0.65, 0.62 + 1.2 + 0.48)], size: [[1.2, Math.min(2.2, R.w - 2.6)], [0.85, 1.0], [0.72, 0.76]], words: W(R, 'oak dining table, plain', 'stone-top dining table'), group: `${R.rid}.dining`, clearance: 0.9 });
    R.slot('appliance-free', { f, at: [u0 + 0.5, 0.9, 0.3], anchor: 'worktop', size: [[0.25, 0.45], [0.25, 0.4], [0.3, 0.45]], words: 'espresso machine, brushed steel', clearance: 0 });
    R.slot('plant-table', { f, at: [u1 - 0.3, 0.9, 0.3], anchor: 'worktop', size: [[0.15, 0.3], [0.15, 0.3], [0.2, 0.5]], words: 'herbs in a terracotta pot', clearance: 0 });
  },
  scullery(R, avoid) { const m = side(R, ['back', 'left', 'right'], 1.6); if (!m) return; const [a, b] = m.sp; if (b - a > 2.6) { tallBank(R, m.f, a, a + 0.6, { roles: ['larder'] }); baseRun(R, m.f, a + 0.6, b, { sink: 1, plinthLight: false }); } else baseRun(R, m.f, a, b, { sink: 0, plinthLight: false }); if (R.h > 2.6) wallUnits(R, m.f, a, b, { open: true }); },
  utility(R, avoid) { BUILD.scullery(R, avoid); },
  bath(R, avoid) {
    const S = R.S, r = R.room, big = R.w >= 2.6 && R.d >= 2.4, sideS = R.longest('left') ? 'left' : R.longest('right') ? 'right' : null;
    // wall finish: stone or microcement on every free span, full height
    for (const s of ['back', 'left', 'right', 'front']) for (const [a, b] of R.spans(s, 2.0) || []) slabsWall(R, 'walls.finish', S.wallBath, R.F[s], a, 0, b, R.h - 0.004);
    if (sideS) { const f = R.F[sideS], len = f.len, sh = Math.min(1.3, len * 0.45); walkInShower(R, f, sideS === 'left' ? len - sh : 0, sideS === 'left' ? len : sh, 1.0); towelRail(R, f, sideS === 'left' ? len - sh - 0.65 : sh + 0.1, 0); }
    if (big && S.bath !== 'none') { const fb = R.F.back; bath(R, fb, R.w * (sideS === 'right' ? 0.38 : 0.62), 0.75, S.bath); avoid.push([r.x0 + R.w * 0.62 - 0.9, r.z0, r.x0 + R.w * 0.62 + 0.9, r.z0 + 1.2]); }
    const ff = R.F.front, half = R.w / 2;
    const front0 = big && S.bath !== 'none' ? 1.5 : 0, wcOk = R.d - front0 - 0.72 >= 0.6, ws = sideS === 'left' ? 'right' : 'left';
    if (half - 0.5 >= 0.55 && wcOk) wc(R, ff, (half - 0.5) / 2 + 0.03 + 0.0, R.H.k.bidet && half - 0.5 > 1.3);
    else if (R.w - 0.72 >= 0.6 + (sideS ? 0 : 0) && R.F[ws].len >= 1.4) wc(R, R.F[ws], R.F[ws].len - 0.5); /* the WC turns to the side wall so 0.6 m stays clear in front */
    if (half - 0.5 >= 0.55) vanity(R, ff, half + 0.5, R.w - 0.03, S.vanity);
    R.light({ kind: 'downlight', pos: [r.x0 + R.w / 2, R.y + R.h - 0.01, r.z0 + 0.6], shape: { type: 'spot', inner: 15, outer: 35 }, lumens: 500, group: `${R.rid}.ambient` });
  },
  wc(R, avoid) { const S = R.S, f = R.F.back; for (const [a, b] of R.spans('back', 2) || []) slabsWall(R, 'walls.finish', S.wallBath, f, a, 0, b, 1.2); if (R.d < 1.35 && R.w >= 1.6) { wc(R, R.F.left, R.d / 2); if (R.w > 2.4) vanity(R, R.F.right, 0.1, R.d - 0.1, 'stone'); return; } /* a shallow WC: the pan on the end wall, facing down the room */ wc(R, f, Math.min(0.5, R.w / 2)); if (R.w > 1.5) { if (R.d >= 1.95) vanity(R, R.F.right, R.d - 0.75, R.d - 0.1, 'floating'); else vanity(R, R.F.right, Math.max(0.1, R.d - 0.7), R.d - 0.1, 'stone'); } }, // the basin away from the WC, so its drawers open clear (no drawers when the room is short)
  living(R, avoid) {
    const S = R.S, fire = S.fire !== 'none' && (R.k.fireplace !== false), fs = side(R, ['left', 'right', 'back'], 2.6);
    let tvSide = null;
    if (fire && fs) { const u = (fs.sp[0] + fs.sp[1]) / 2; fireplace(R, fs.f, u, S.fire); if (!['suspended', 'column'].includes(S.fire)) { const half = S.fire === 'linear' && R.w > 3.6 ? 2.45 : 1.35; if (u + half + 1.2 < fs.sp[1]) bookNiche(R, fs.f, u + half + 0.05, Math.min(fs.sp[1], u + half + 2.6)); } }
    const other = fs ? ({ left: 'right', right: 'left', back: 'left' })[fs.s] : 'back', os = R.longest(other);
    if ((R.k.mediaWall || S.name !== 'minimal') && os && os[1] - os[0] >= 2.4) { mediaWall(R, R.F[other], os[0] + 0.1, os[1] - 0.1); tvSide = other; }
    else if (S.panelling !== 'none') { const bs = R.longest('back'); if (bs && bs[1] - bs[0] > 2) panelling(R, R.F.back, bs[0], bs[1], S.panelling); }
    // the conversation group faces the fire (or the media wall)
    const fx = fs ? fs.f : R.F.back, cu = fs ? (fs.sp[0] + fs.sp[1]) / 2 : R.w / 2, dd = Math.min(3.4, (fs ? (fs.s === 'back' ? R.d : R.w) : R.d) - 1.0), gid = `${R.rid}.conversation`;
    const sofa = R.slot('sofa', { f: fx, at: [cu, 0, dd], faceDir: [-fx.n[0], -fx.n[1]], size: [[2.2, 3.2], [0.9, 1.1], [0.65, 0.85]], words: W(R, 'low linen sofa, oatmeal', 'deep curved boucle sofa, cream'), group: gid, clearance: 0.8 });
    R.slot('coffee-table', { f: fx, at: [cu, 0, dd - 1.1], size: [[1.0, 1.6], [0.6, 1.0], [0.3, 0.42]], words: W(R, 'low oak coffee table', 'travertine block coffee table'), group: gid, clearance: 0.45 });
    R.slot('rug', { f: fx, at: [cu, 0, dd - 0.9], anchor: 'floor', size: [[2.4, 3.4], [1.8, 2.6], [0.01, 0.02]], words: W(R, 'flatweave wool rug, undyed', 'hand-knotted silk wool rug, muted'), group: gid, clearance: 0 });
    for (const s of [-1, 1]) R.slot('armchair', { f: fx, at: [cu + s * 1.5, 0, dd - 1.1], faceDir: [-s * fx.u[0], -s * fx.u[1]], size: [[0.7, 0.9], [0.7, 0.9], [0.65, 0.85]], words: W(R, 'oak frame lounge chair', 'sculptural lounge chair, velvet'), group: gid, clearance: 0.5 });
    R.slot('side-table', { f: fx, at: [cu + 1.8, 0, dd], size: [[0.4, 0.55], [0.4, 0.55], [0.45, 0.6]], words: 'small side table', group: gid, clearance: 0.2 });
    R.slot('floor-lamp', { f: fx, at: [cu - 1.9, 0, dd], size: [[0.3, 0.5], [0.3, 0.5], [1.4, 1.8]], words: W(R, 'paper floor lamp', 'brass arc floor lamp'), group: gid, clearance: 0.2 });
    R.light({ kind: 'floor uplight', pos: R.P(fx, cu - 1.9, 1.5, dd), shape: { type: 'point' }, lumens: 800, kelvin: 2700, group: `${R.rid}.lamps` });
    R.slot('coffee-table', { dressing: 'coffee-table.dressing', f: fx, at: [cu, 0.4, dd - 1.1], anchor: 'table top', size: [[0.3, 0.6], [0.2, 0.4], [0.05, 0.3]], words: 'art books, a bowl, a small vase', group: `${R.rid}.coffee-table.dressing`, clearance: 0 });
    R.slot('plant-floor', { f: R.F.front, at: [0.6, 0, 0.6], size: [[0.6, 1.0], [0.6, 1.0], [1.2, 2.2]], words: 'olive tree in a stone planter', clearance: 0.3 });
    if (fs) { const u = (fs.sp[0] + fs.sp[1]) / 2; R.view('fireplace', R.P(fs.f, u - 0.6, 1.2, Math.min(4, (fs.s === 'back' ? R.d : R.w) - 0.4)), R.P(fs.f, u, 0.9, 0.3), 48, 'the fireplace wall, 35 mm'); }
  },
  dining(R, avoid) {
    const S = R.S, f = R.F.back, L = Math.min(3.0, R.w - 1.8), gid = `${R.rid}.dining`;
    R.slot('dining-table', { f, at: [R.w / 2, 0, R.d / 2], size: [[L - 0.4, L], [0.95, 1.1], [0.72, 0.76]], words: W(R, 'solid oak dining table', 'book-matched marble dining table on a sculpted base'), group: gid, clearance: 0.95 });
    const n = Math.max(2, Math.floor(L / 0.65)); for (let i = 0; i < n; i++) for (const s of [-1, 1]) R.slot('dining-chair', { f, at: [R.w / 2 - L / 2 + (i + 0.5) * L / n, 0, R.d / 2 + s * 0.78], faceDir: [0, -s], size: [[0.45, 0.55], [0.5, 0.58], [0.75, 0.85]], words: W(R, 'oak dining chair, paper cord', 'upholstered dining chair, leather'), group: gid, clearance: 0.5 });
    R.slot('chandelier', { f, at: [R.w / 2, R.h - 0.9, R.d / 2], anchor: 'ceiling', size: [[0.6, 1.6], [0.4, 0.8], [0.3, 0.9]], words: W(R, 'linear paper pendant', 'sculptural glass chandelier'), group: gid, clearance: 0 });
    R.slot('tableware', { dressing: 'table.setting', f, at: [R.w / 2, 0.75, R.d / 2], anchor: 'table top', size: [[L * 0.8, L * 0.9], [0.7, 0.9], [0.02, 0.3]], words: 'a place setting per chair: plate, glass, cutlery', group: `${R.rid}.table.setting`, clearance: 0 });
    const s = R.longest('back'); if (s && s[1] - s[0] > 2 && R.d / 2 - 0.78 - 0.3 >= 0.48 + 0.5) { const a = s[0] + (s[1] - s[0]) / 2 - 1.1, b = a + 2.2; if (R.k.wineWall) wineWall(R, f, a, b); else { R.box('sideboard.carcass', 'cabinet', f, a, 0.15, 0, b, 0.8, 0.48, 0.002); for (let i = 0; i < 4; i++) front(R, f, a + i * 0.55, a + (i + 1) * 0.55, 0.152, 0.798, 0.5, S.joinery, `sideboard.door.${i}`, i % 2 ? 'door-right' : 'door-left'); R.box('sideboard.top', S.worktop, f, a - 0.01, 0.8, 0, b + 0.01, 0.83, 0.5, 0.003); R.slot('wall-art', { f, at: [(a + b) / 2, 1.6, 0.02], anchor: 'wall', size: [[1.0, 1.8], [0.03, 0.06], [0.7, 1.1]], words: 'large framed print', clearance: 0 }); } }
  },
  bedroom(R, avoid) {
    const S = R.S, deep = x => (x === 'back' || x === 'front' ? R.d : R.w) >= 2.9, pref = ['back', 'left', 'right'].filter(deep), hb = side(R, pref.length ? pref : ['back', 'left', 'right'], 2.4) || side(R, ['back', 'left', 'right', 'front'].filter(deep), 1.6); const f = hb ? hb.f : (R.d >= R.w ? R.F.back : R.F.left), sp = hb ? hb.sp : [0, f.len], gid = `${R.rid}.bed`; // the headboard on a wall with room for the bed and a walk round its foot
    const bw = Math.max(0.9, Math.min(2.0, f.len - 0.75)); let cu = (sp[0] + sp[1]) / 2; if (cu - bw / 2 < 0.62 && f.len - (cu + bw / 2) < 0.62) cu = Math.max(bw / 2 + 0.05, Math.min(f.len - bw / 2 - 0.05, f.len - bw / 2 - 0.68)); // a bed sized to the room (down to a single in a narrow one) with at least one side clear to get in
    headboard(R, f, Math.max(sp[0], cu - 1.6), Math.min(sp[1], cu + 1.6), S.headboard);
    R.slot('bed', { f, at: [cu, 0, 1.15], faceDir: [f.n[0], f.n[1]], size: [[Math.min(1.6, bw), bw], [2.0, 2.2], [0.4, 0.6]], words: W(R, 'low oak platform bed', 'upholstered bed, deep mattress'), group: gid, clearance: 0.7 });
    R.slot('bedding', { dressing: 'bed.dressing', f, at: [cu, 0.55, 1.15], anchor: 'bed', size: [[1.6, 2.0], [2.0, 2.2], [0.1, 0.4]], words: W(R, 'linen duvet, two pillows', 'layered silk and linen, cushions, a throw'), group: `${R.rid}.bed.dressing`, clearance: 0 });
    for (const s of [-1, 1]) { R.slot('bedside', { f, at: [cu + s * 1.25, 0, 0.3], size: [[0.4, 0.6], [0.35, 0.45], [0.4, 0.6]], words: W(R, 'oak bedside', 'stone-top bedside'), group: gid, clearance: 0.2 }); R.slot('table-lamp', { f, at: [cu + s * 1.25, 0.55, 0.3], anchor: 'table top', size: [[0.2, 0.35], [0.2, 0.35], [0.35, 0.55]], words: 'small bedside lamp', group: gid, clearance: 0 }); }
    R.slot('rug', { f, at: [cu, 0, 1.6], size: [[2.0, 3.0], [1.6, 2.4], [0.01, 0.02]], words: 'wool rug under the bed', group: gid, clearance: 0 });
    // wardrobes or a dressing area on another wall
    const wsd = side(R, ['left', 'right', 'back'].filter(s => s !== (hb && hb.s)), 1.6);
    if (wsd) { const big = R.w * R.d > 22 && (wsd.sp[1] - wsd.sp[0]) > 3; wardrobe(R, wsd.f, wsd.sp[0], Math.min(wsd.sp[1], wsd.sp[0] + (big ? 3.6 : 2.4)), { glass: big && R.k.glassCases });
      if (big || R.k.dressingRoom) { const cu2 = wsd.sp[0] + 1.6; R.box('dressing.island', S.joinery, wsd.f, cu2 - 0.6, 0.1, 1.5, cu2 + 0.6, 0.88, 2.1, 0.003); R.box('dressing.island.top', 'glassClear', wsd.f, cu2 - 0.62, 0.88, 1.48, cu2 + 0.62, 0.9, 2.12, 0.002); R.box('dressing.island.plinth', 'dark', wsd.f, cu2 - 0.55, 0, 1.55, cu2 + 0.55, 0.1, 2.05, 0.002); } }
    R.slot('lounge-chair', { f: R.F.front, at: [0.7, 0, 0.9], faceDir: [0.7, -0.7], size: [[0.7, 0.85], [0.7, 0.85], [0.75, 0.95]], words: 'reading chair by the window', clearance: 0.4 });
  },
  study(R, avoid) { const s = side(R, ['back', 'left', 'right'], 1.8); if (s) deskWall(R, s.f, s.sp[0], s.sp[1], false); else BUILD.generic(R, avoid); },
  library(R, avoid) { for (const sd of ['back', 'left', 'right']) { const sp = R.longest(sd, 2.2); if (sp && sp[1] - sp[0] > 1.8) deskWall(R, R.F[sd], sp[0], sp[1], true); }
    R.slot('lounge-chair', { f: R.F.front, at: [R.w / 2, 0, 1.0], faceDir: [0, 1], size: [[0.75, 0.9], [0.8, 0.95], [0.8, 1.0]], words: 'leather reading chair and ottoman', group: `${R.rid}.reading`, clearance: 0.6 }); R.slot('floor-lamp', { f: R.F.front, at: [R.w / 2 + 0.7, 0, 1.0], size: [[0.3, 0.5], [0.3, 0.5], [1.3, 1.7]], words: 'reading floor lamp', group: `${R.rid}.reading`, clearance: 0.1 }); },
  cinema(R, avoid) { const r = R.room, f = R.F.back;
    R.box('cinema.tier', 'fabric-velvet', f, 0, 0, R.d * 0.55, R.w, 0.25, R.d, 0.01); R.box('cinema.tier.nose', 'brass-aged', f, 0, 0.23, R.d * 0.55 - 0.01, R.w, 0.25, R.d * 0.55 + 0.01, 0.002);
    for (const sd of ['left', 'right']) for (let u = 0.2; u < R.F[sd].len - 0.4; u += 0.62) R.rbox('cinema.panels', 'fabric-velvet', R.F[sd], u + 0.3, 0.04, 0.6, 0.06, 0.02, 0.5, R.h - 0.4);
    for (let i = 0; i < 60; i++) { const x = r.x0 + R.R.f() * R.w, z = r.z0 + R.R.f() * R.d; R.p('stars.emit', 'light', { emissive: true, group: `${R.rid}.stars` }).cyl('s', x, z, 0.004, R.y + R.h - 0.006, R.y + R.h - 0.002, 6, R.L); }
    R.light({ kind: 'LED in joinery', pos: [(r.x0 + r.x1) / 2, R.y + R.h - 0.01, (r.z0 + r.z1) / 2], shape: { type: 'area', size: [+R.w.toFixed(2), +R.d.toFixed(2)] }, lumens: 150, kelvin: 4000, group: `${R.rid}.stars` });
    R.slot('tv', { f, at: [R.w / 2, 1.3, 0.05], anchor: 'wall', size: [[2.4, Math.min(4, R.w - 0.6)], [0.03, 0.1], [1.4, 2.2]], words: 'projection screen', clearance: 0 });
    for (let i = 0; i < 3; i++) R.slot('sofa', { f, at: [R.w * (i + 1) / 4, i === 1 ? 0 : 0, R.d * 0.45], faceDir: [0, -1], size: [[1.8, 2.4], [0.9, 1.1], [0.7, 0.9]], words: 'deep velvet media sofa', group: `${R.rid}.seating`, clearance: 0.5 }); },
  gym(R, avoid) { const f = R.F.back; for (const [a, b] of R.spans('back', 2) || []) R.box('gym.mirror', 'mirror', f, a, 0.1, 0, b, 2.3, 0.008, 0.002); R.p('floor.rubber', 'stone-basalt').quad('r', [R.room.x0, R.y + 0.008, R.room.z1], [R.room.x1, R.y + 0.008, R.room.z1], [R.room.x1, R.y + 0.008, R.room.z0], [R.room.x0, R.y + 0.008, R.room.z0], [[0, 0], [1, 0], [1, 1], [0, 1]], null, R.L);
    for (let i = 0; i < 3; i++) R.slot('fitness', { f, at: [0.9 + i * 1.6, 0, 1.6], size: [[0.8, 2.0], [0.6, 2.0], [0.5, 1.6]], words: ['treadmill', 'rowing machine', 'weights rack'][i], clearance: 0.8 }); R.slot('bike', { f, at: [R.w - 1, 0, 2.6], size: [[0.5, 0.6], [1.1, 1.4], [1.0, 1.3]], words: 'indoor bike', clearance: 0.6 }); },
  spa(R, avoid) { const f = R.F.back, S = R.S, w = Math.min(2.2, R.w / 2 - 0.2);
    // sauna: a timber cabin with benches, a stove and a glass door; steam room: a mosaic box with a bench
    R.box('sauna.walls', 'oak-white-rift', f, 0.05, 0, 0, w, 2.2, 0.06, 0.002); R.box('sauna.walls', 'oak-white-rift', f, 0.05, 0, 0.06, 0.11, 2.2, 1.8, 0.002); R.box('sauna.roof', 'oak-white-rift', f, 0.05, 2.2, 0, w, 2.26, 1.8, 0.002); R.box('sauna.glass', 'glassClear', f, 0.11, 0, 1.79, w, 2.2, 1.8, 0.001);
    for (const [y, dd] of [[0.45, 0.6], [0.9, 0.5]]) for (let u = 0.15; u < w - 0.05; u += 0.09) R.box('sauna.benches', 'oak-white-rift', f, u, y, 0.06, u + 0.075, y + 0.035, 0.06 + dd, 0.003);
    R.box('sauna.stove', 'steel-blackened', f, w - 0.55, 0, 0.9, w - 0.1, 0.75, 1.35, 0.004); R.box('sauna.emit', 'light', f, 0.15, 2.1, 0.08, w - 0.05, 2.12, 0.12, 0.001, { emissive: true, group: `${R.rid}.accent` });
    R.light({ kind: 'cove or slot strip', pos: R.P(f, w / 2, 2.1, 0.1), shape: { type: 'line', length: +(w - 0.2).toFixed(2) }, lumens: 300, kelvin: 2200, group: `${R.rid}.accent` });
    const s0 = w + 0.3, s1 = Math.min(R.w - 0.05, s0 + 2); if (s1 - s0 > 1.2) { R.box('steam.walls', 'mosaic-glass', f, s0, 0, 0, s1, 2.3, 0.05, 0.001); R.box('steam.bench', 'mosaic-glass', f, s0 + 0.05, 0, 0.05, s1 - 0.05, 0.45, 0.5, 0.01); R.box('steam.glass', 'glassClear', f, s0, 0, 1.6, s1, 2.3, 1.61, 0.001); }
    R.slot('pool-lounger', { f: R.F.front, at: [R.w / 2, 0, 1.0], faceDir: [0, 1], size: [[0.7, 0.8], [1.9, 2.1], [0.3, 0.45]], words: 'spa lounger', clearance: 0.4 }); },
  office(R, avoid) { BUILD.study(R, avoid); },
  gallery(R, avoid) { const r = R.room, y = R.y, e = r.edge || 'front';
    // the balustrade stands on the edge that faces the void: front (z1), left (x0) or right (x1)
    const [p0, p1, n] = e === 'front' ? [[r.x0, r.z1 - 0.03], [r.x1, r.z1 - 0.03], [0, 0, 1]] : e === 'right' ? [[r.x1 - 0.03, r.z0], [r.x1 - 0.03, r.z1], [1, 0, 0]] : [[r.x0 + 0.03, r.z0], [r.x0 + 0.03, r.z1], [-1, 0, 0]];
    R.p('gallery.balustrade', 'glassClear').panel('p', [p0[0], y + 0.01, p0[1]], [p1[0], y + 0.01, p1[1]], [p1[0], y + 1.05, p1[1]], [p0[0], y + 1.05, p0[1]], n, 0.015, R.L);
    const bx = (a, b) => { const x0 = Math.min(p0[0], p1[0]) + a[0], x1 = Math.max(p0[0], p1[0]) + a[1], z0 = Math.min(p0[1], p1[1]) + b[0], z1 = Math.max(p0[1], p1[1]) + b[1]; return [x0, z0, x1, z1]; };
    const sh = e === 'front' ? bx([0, 0], [-0.02, 0.03]) : bx([-0.02, 0.02], [0, 0]); R.boxXZ('gallery.shoe', R.S.metal, sh[0], y - 0.02, sh[1], sh[2], y + 0.05, sh[3], 0.002);
    const ed = e === 'front' ? [r.x0, r.z1 - 0.002, r.x1, r.z1 + 0.002] : e === 'right' ? [r.x1 - 0.002, r.z0, r.x1 + 0.002, r.z1] : [r.x0 - 0.002, r.z0, r.x0 + 0.002, r.z1];
    R.boxXZ('gallery.edge', 'plaster', ed[0], y - 0.25, ed[1], ed[2], y + 0.012, ed[3], 0.002);
    R.slot('bench', { dressing: 'gallery.dressing', f: R.F.back, at: [R.w / 2, 0, 0.3], size: [[1.2, 1.8], [0.35, 0.45], [0.4, 0.46]], words: 'a long low bench, oak', group: `${R.rid}.gallery`, clearance: 0.3 }); },
    hall(R, avoid) { const S = R.S, lux = R.k.interiorStyle !== 'minimal', E = R.H.plan.entrance, opp = { back: 'front', front: 'back', left: 'right', right: 'left' };
    // the foyer: the wall facing the door is a lit feature wall (stone or clay plaster, washed from the ceiling, art or a
    // sculpture on a plinth); one side wall is flush full-height storage; the other a floating bench under a mirror
    const df = E && E.vol === R.room.vol ? E.face : 'back', ff = opp[df], sides = df === 'back' || df === 'front' ? ['left', 'right'] : ['back', 'front'];
    const fw = R.longest(ff, 0.2), wall = side(R, [ff], 1.6, 0.2);
    if (wall) { const [u0, u1] = wall.sp; slabsWall(R, 'hall.feature', E && E.hall === R.room.id ? E.pave.replace(/^g:/, '') : lux ? 'stone-travertine' : 'plaster-clay', wall.f, u0, 0, u1, R.h - 0.004, { t: 0.02 }); washers(R, wall.f, u0 + 0.3, u1 - 0.3);
      if (u1 - u0 > 2.4) R.slot('artwork', { f: wall.f, at: [(u0 + u1) / 2, 1.55, 0.03], anchor: 'wall', size: [[1.4, 2.2], [0.04, 0.08], [1.0, 1.6]], words: W(R, 'large abstract canvas, earth tones', 'large abstract canvas, warm neutrals'), clearance: 0 });
      else R.slot('sculpture', { f: wall.f, at: [(u0 + u1) / 2, 0, 0.45], size: [[0.4, 0.6], [0.4, 0.6], [1.0, 1.6]], words: 'stone sculpture on a plinth', clearance: 0.4 }); }
    const s1 = side(R, [sides[0]], 1.2), s2 = side(R, [sides[1]], 1.2), [store, sit] = (s1?.sp[1] - s1?.sp[0] || 0) >= (s2?.sp[1] - s2?.sp[0] || 0) ? [s1, s2] : [s2, s1];
    if (store) { const L = Math.min(3.6, store.sp[1] - store.sp[0] - 0.2), a = store.sp[0] + 0.1, f = store.f, D = 0.6, top = R.h - 0.004, n = Math.max(2, Math.round(L / 0.6)), dw = L / n, fm = lux ? 'oak-white-rift' : 'paint-matte';
      // concealed storage: floor-to-ceiling flush doors, 3 mm shadow gaps, push latches, a recessed dark plinth
      R.box('hall.store.carcass', 'cabinet', f, a, 0, 0, a + L, top, D - 0.02, 0.002); R.box('hall.store.plinth', 'dark', f, a, 0, D - 0.06, a + L, 0.08, D - 0.02, 0.001);
      for (let i = 0; i < n; i++) R.box('hall.store.front', fm, f, a + i * dw + 0.0015, 0.08, D - 0.02, a + (i + 1) * dw - 0.0015, top - 0.003, D, 0.001); }
    if (sit) { const L = Math.min(1.8, sit.sp[1] - sit.sp[0] - 0.4), a = (sit.sp[0] + sit.sp[1]) / 2 - L / 2; floating(R, 'hall.bench', lux ? 'oak-smoked' : 'oak-white-rift', sit.f, a, a + L, 0.36, 0.45, 0, 0.42);
      R.slot('mirror-free', { f: sit.f, at: [(sit.sp[0] + sit.sp[1]) / 2, 1.55, 0.02], anchor: 'wall', size: [[0.7, 1.1], [0.02, 0.05], [0.9, 1.3]], words: W(R, 'tall arched mirror', 'round bronze-framed mirror'), clearance: 0 });
      R.slot('vase', { dressing: 'shelf.dressing', f: sit.f, at: [a + L - 0.2, 0.45, 0.22], anchor: 'bench top', size: [[0.15, 0.3], [0.15, 0.3], [0.3, 0.7]], words: 'tall vase with branches', clearance: 0 }); }
    else { const s = side(R, ['back', 'left', 'right'], 1.2); if (s) R.slot('console', { f: s.f, at: [(s.sp[0] + s.sp[1]) / 2, 0, 0.22], size: [[1.0, 1.6], [0.3, 0.45], [0.75, 0.85]], words: W(R, 'slim oak console', 'stone console on a bronze base'), clearance: 0.6 }); }
    if (R.w > 2.6 && R.d > 2.6) R.slot('rug', { f: R.F.back, at: [R.w / 2, 0, R.d / 2], anchor: 'floor', size: [[Math.min(2.4, R.w - 1.2), Math.min(3, R.w - 0.8)], [Math.min(1.6, R.d - 1.2), Math.min(2.2, R.d - 0.8)], [0.01, 0.02]], words: 'flat-weave wool rug, natural', clearance: 0 });
    R.slot('chandelier', { f: R.F.back, at: [R.w / 2, R.h - (R.h > 4 ? 1.6 : 0.8), R.d / 2], anchor: 'ceiling', size: [[0.5, 1.2], [0.5, 1.2], [0.4, R.h > 4 ? 1.6 : 0.8]], words: W(R, 'paper lantern cluster', 'sculptural glass pendant'), clearance: 0 }); },
  stair(R, avoid) { const S = R.S; if (R.room.steps?.length) stairs(R, R.room.steps, S.stair, S.stairTread, S.balustrade); },
  landing(R, avoid) {},
  reception(R, avoid) { const f = R.F.back; R.box('reception.desk', 'marble-nero', f, R.w / 2 - 1.4, 0, 1.2, R.w / 2 + 1.4, 1.05, 1.9, 0.004); R.slot('sofa', { f, at: [R.w / 2, 0, R.d - 1.4], faceDir: [0, -1], size: [[2.0, 2.6], [0.8, 1.0], [0.7, 0.85]], words: 'lobby sofa', clearance: 0.6 }); R.slot('plant-floor', { f, at: [0.6, 0, R.d - 0.6], size: [[0.6, 1.0], [0.6, 1.0], [1.4, 2.4]], words: 'large plant in a planter', clearance: 0.3 });
    if (R.w > 4.4 && R.d > 4.2) { for (const s of [-1, 1]) R.slot('lounge-chair', { f, at: [R.w / 2 + s * 1.9, 0, R.d - 1.5], faceDir: [-s, 0], size: [[0.7, 0.85], [0.7, 0.85], [0.7, 0.8]], words: 'waiting chair', group: `${R.rid}.waiting`, clearance: 0.5 }); R.slot('coffee-table', { f, at: [R.w / 2, 0, R.d - 2.4], size: [[0.8, 1.1], [0.5, 0.7], [0.35, 0.45]], words: 'low table with magazines', group: `${R.rid}.waiting`, clearance: 0.4 }); } },
  open(R, avoid) { const f = R.F.back, cols = R.room.columns || [], SD = fitOut(R); // the inner strip (lockers, booths, print, breakout) first; desks fill the rest
    const g0 = { u0: SD.s === 'left' ? SD.d : 0, u1: R.w - (SD.s === 'right' ? SD.d : 0), d0: SD.s === 'back' ? SD.d : 0, d1: R.d - (SD.s === 'front' ? SD.d : 0) }, GW = g0.u1 - g0.u0, GD = g0.d1 - g0.d0;
    const nx = Math.max(1, Math.floor((GW - 1.2) / 3.4)), nz = Math.max(1, Math.floor((GD - 1.6) / 3.4));
    for (const [x, z] of cols) R.boxXZ('column', 'plaster', x - 0.3, 0, z - 0.3, x + 0.3, R.h, z + 0.3, 0.004); /* the structural grid, 600 mm columns */
    for (let i = 0; i < nx; i++) (R.H.later ??= []).push(() => { for (let j = 0; j < nz; j++) { const u = g0.u0 + 1.0 + (i + 0.5) * (GW - 2) / nx, d = g0.d0 + 1.0 + (j + 0.5) * (GD - 2) / nz, g = `${R.rid}.desks.${i}.${j}`;
      { const P = R.P(f, u, 0, d); if (cols.some(([x, z]) => Math.abs(x - P[0]) < 2.0 && Math.abs(z - P[2]) < 1.5)) continue; } /* no bench cluster on a column */
      { const M = S_metal(R); R.ibox('desks.top', 'oak-white-rift', f, u - 1.5, 0.71, d - 0.78, u + 1.5, 0.745, d + 0.78); /* a built bench for four: oak top, steel trestles, a cable tray */
        for (const e of [-1.42, 1.42]) { R.ibox('desks.leg', M, f, u + e - 0.03, 0, d - 0.7, u + e + 0.03, 0.71, d - 0.64); R.ibox('desks.leg', M, f, u + e - 0.03, 0, d + 0.64, u + e + 0.03, 0.71, d + 0.7); R.ibox('desks.leg', M, f, u + e - 0.03, 0.66, d - 0.7, u + e + 0.03, 0.7, d + 0.7); R.ibox('desks.leg', M, f, u + e - 0.03, 0, d - 0.7, u + e + 0.03, 0.04, d + 0.7); }
        R.ibox('desks.tray', 'dark', f, u - 1.3, 0.56, d - 0.12, u + 1.3, 0.64, d + 0.12); } for (const s of [-1, 1]) for (const t of [-0.7, 0.7]) R.slot('office-chair', { f, at: [u + t, 0, d + s * 1.05], faceDir: [0, -s], size: [[0.6, 0.7], [0.6, 0.7], [0.95, 1.15]], words: 'task chair', group: g, clearance: 0.5 });
      R.ibox('desks.screen', 'fabric-linen', f, u - 1.4, 0.745, d - 0.025, u + 1.4, 1.15, d + 0.025); for (const t of [-0.7, 0.7]) { for (const s of [-1, 1]) R.ibox('desks.monitor', 'steel-blackened', f, u + t - 0.28, 0.9, d + s * 0.28, u + t + 0.28, 1.22, d + s * 0.3); } } /* felt screen down the bench, a monitor at every seat */ }); // one column of desk clusters per slice: buildInteriorSteps runs these after the room
    for (let z = R.room.z0 + 1.2; z < R.room.z1 - 0.6; z += 2.4) { R.boxXZ('ceiling.lines', 'dark', R.room.x0 + 0.6, R.h - 0.008, z - 0.03, R.room.x1 - 0.6, R.h - 0.003, z + 0.03, 0.001); R.boxXZ('ambient.emit', 'light', R.room.x0 + 0.62, R.h - 0.014, z - 0.015, R.room.x1 - 0.62, R.h - 0.008, z + 0.015, 0.001, { emissive: true, group: `${R.rid}.ambient` }); R.light({ kind: 'cove or slot strip', pos: [(R.room.x0 + R.room.x1) / 2, R.y + R.h - 0.012, z], shape: { type: 'line', length: +(R.w - 1.2).toFixed(2) }, lumens: Math.round(900 * (R.w - 1.2)), kelvin: 4000, group: `${R.rid}.ambient` }); } },
  meeting(R, avoid) { if (R.room.role === 'townhall') return townHall(R); const f = R.F.back, L = Math.min(3.6, R.w - 1.4);
    { const wb = R.longest('right', 1.0); if (wb && wb[1] - wb[0] > 1.6) { const c = (wb[0] + wb[1]) / 2, ww = Math.min(2.4, wb[1] - wb[0] - 0.4); R.box('meeting.board', 'plaster', R.F.right, c - ww / 2, 0.9, 0, c + ww / 2, 2.1, 0.02, 0.002); R.box('meeting.board.rail', S_metal(R), R.F.right, c - ww / 2, 0.86, 0, c + ww / 2, 0.9, 0.06, 0.001); } } /* a whiteboard wall */
    if (R.d > 3.2) R.slot('console', { f: R.F.left, at: [R.d / 2, 0, 0.25], size: [[1.4, 2.0], [0.4, 0.5], [0.7, 0.8]], words: 'low sideboard under the screen', clearance: 0.6 }); R.slot('dining-table', { f, at: [R.w / 2, 0, R.d / 2], size: [[L - 0.4, L], [1.1, 1.3], [0.72, 0.76]], words: 'meeting table', group: `${R.rid}.meeting`, clearance: 0.9 }); const n = Math.max(2, Math.floor(L / 0.75)); for (let i = 0; i < n; i++) for (const s of [-1, 1]) R.slot('office-chair', { f, at: [R.w / 2 - L / 2 + (i + 0.5) * L / n, 0, R.d / 2 + s * 0.9], faceDir: [0, -s], size: [[0.55, 0.65], [0.55, 0.65], [0.85, 1.0]], words: 'meeting chair', group: `${R.rid}.meeting`, clearance: 0.5 }); R.slot('tv', { f: R.F.left, at: [R.d / 2, 1.2, 0.05], anchor: 'wall', size: [[1.4, 2.0], [0.05, 0.1], [0.8, 1.2]], words: 'meeting screen', clearance: 0 }); },
  core(R, avoid) {},
  corridor(R, avoid) {},
  dressing(R, avoid) { const s1 = side(R, ['left', 'right', 'back'], 1.0); if (s1) wardrobe(R, s1.f, s1.sp[0], s1.sp[1], { glass: true }); const s2 = side(R, ['right', 'left'].filter(x => x !== s1?.s), 1.0); if (s2) wardrobe(R, s2.f, s2.sp[0], s2.sp[1]); },
  store(R, avoid) { const s1 = side(R, ['back', 'left', 'right'], 0.8); if (s1) wardrobe(R, s1.f, s1.sp[0], s1.sp[1]); },
  plant(R, avoid) { const f = R.F.back; R.box('plant.unit', 'steel-stainless-brushed', f, 0.2, 0, 0, Math.min(R.w - 0.2, 1.0), 1.8, 0.6, 0.004); R.box('plant.unit', 'dark', f, Math.min(R.w - 0.2, 1.0) + 0.1, 0.6, 0, Math.min(R.w - 0.1, 1.7), 1.4, 0.35, 0.003); },
  // ---- phase 2: the common parts and the work and shop rooms of blocks, offices and mixed use ----
  lobby(R, avoid) { const S = R.S, sd = side(R, ['left', 'right', 'back'], 1.6);
    if (sd && R.room.st === 0) { const [a] = sd.sp, w = Math.min(1.8, sd.sp[1] - sd.sp[0] - 0.2), f = sd.f; R.box('lobby.postboxes', S.metal, f, a + 0.1, 0.9, 0, a + 0.1 + w, 1.75, 0.3, 0.002); // the post boxes: a steel bank of small flush doors
      const homes = (R.H?.plan?.units || []).filter(u => u.kind === 'flat').length || 18, cols = Math.max(3, Math.min(12, Math.ceil(homes / 3))), rows = Math.max(1, Math.min(3, Math.ceil(homes / cols))); /* one post box a home */ for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) R.box('lobby.postboxes.doors', 'dark', f, a + 0.14 + i * (w - 0.08) / cols, 0.95 + j * 0.27, 0.3, a + 0.1 + (i + 1) * (w - 0.08) / cols - 0.01, 0.95 + (j + 1) * 0.27 - 0.03, 0.305, 0.001); }
    if (R.w > 3 && R.d > 3) { R.slot('console', { f: R.F.back, at: [R.w / 2, 0, 0.25], size: [[1.2, 1.8], [0.35, 0.45], [0.75, 0.85]], words: 'lobby console, stone top', clearance: 0.9 }); R.slot('plant-floor', { f: R.F.back, at: [0.5, 0, 0.5], size: [[0.6, 1], [0.6, 1], [1.4, 2.2]], words: 'tall plant in a planter', clearance: 0.3 }); }
    R.slot('pendant', { f: R.F.back, at: [R.w / 2, R.h - 0.6, R.d / 2], anchor: 'ceiling', size: [[0.4, 0.9], [0.4, 0.9], [0.3, 0.6]], words: 'lobby pendant', clearance: 0 }); },
  lift(R, avoid) { const S = R.S, f = R.F.back, c = R.w / 2; // the car: brushed panels, a handrail, a mirror; the landing doors on the lobby side
    R.box('lift.walls', 'steel-stainless-brushed', R.F.front, 0.05, 0, 0, R.w - 0.05, 2.4, 0.02, 0.001); R.box('lift.mirror', 'mirror', R.F.front, R.w * 0.2, 0.9, 0.02, R.w * 0.8, 2.1, 0.025, 0.001);
    R.tube('lift.rail', S.metal, R.F.front, [[0.3, 0.9, 0.06], [R.w - 0.3, 0.9, 0.06]], 0.02);
    for (const s of [-1, 1]) R.box('lift.doors', 'steel-stainless-brushed', f, c + (s < 0 ? -0.55 : 0.003), 0, 0.02, c + (s < 0 ? -0.003 : 0.55), 2.15, 0.05, 0.001);
    R.box('lift.frame', S.metal, f, c - 0.65, 2.15, 0.0, c + 0.65, 2.25, 0.06, 0.001); },
  kitchenette(R, avoid) { const s = side(R, ['back', 'left', 'right'], 1.8); if (!s) return; const [a, b] = s.sp, L = Math.min(b - a - 0.1, 3.6); baseRun(R, s.f, a + 0.05, a + 0.05 + L, { sink: 1, roles: { 2: 'dishwasher' } });
    R.slot('appliance-free', { f: s.f, at: [a + L - 0.4, 0.9, 0.3], anchor: 'worktop', size: [[0.3, 0.45], [0.3, 0.4], [0.35, 0.45]], words: 'office coffee machine', clearance: 0 });
    if (R.d > 2.8) R.slot('dining-table', { f: R.F.front, at: [R.w / 2, 0, 0.9], size: [[1.2, 1.8], [0.7, 0.9], [0.72, 0.76]], words: 'high table with stools', clearance: 0.8 }); },
  focus(R, avoid) { R.slot('desk', { f: R.F.back, at: [R.w / 2, 0, 0.4], size: [[1.2, 1.6], [0.6, 0.8], [0.72, 0.76]], words: 'focus desk', clearance: 0.8 }); R.slot('office-chair', { f: R.F.back, at: [R.w / 2, 0, 1.0], size: [[0.6, 0.7], [0.6, 0.7], [0.95, 1.15]], words: 'task chair', clearance: 0.5 });
    R.slot('screen', { f: R.F.left, at: [R.d / 2, 0, 0.05], size: [[1.0, 1.6], [0.05, 0.1], [1.2, 1.6]], words: 'acoustic felt panel on the wall', anchor: 'wall', clearance: 0 }); },
  shop(R, avoid) { const nx = Math.max(1, Math.floor((R.w - 1.6) / 2.4)), nz = Math.max(1, Math.floor((R.d - 2.6) / 2.6)); // display tables on a grid, a counter at the back, racks on the side walls
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) R.slot('shop-display', { f: R.F.back, at: [0.8 + (i + 0.5) * (R.w - 1.6) / nx, 0, 1.6 + (j + 0.5) * (R.d - 3.2) / nz], size: [[1.0, 1.6], [0.6, 1.0], [0.7, 0.95]], words: 'display table', group: `${R.rid}.display`, clearance: 0.9 });
    R.slot('counter', { f: R.F.front, at: [R.w * 0.7, 0, 0.6], size: [[1.6, 2.4], [0.6, 0.8], [0.95, 1.05]], words: 'shop counter, stone top', clearance: 1.0 });
    for (const sd of ['left', 'right']) { const sp = R.longest(sd); if (sp && sp[1] - sp[0] > 2) R.slot('rack', { f: R.F[sd], at: [(sp[0] + sp[1]) / 2, 0, 0.3], size: [[1.6, sp[1] - sp[0] - 0.4], [0.4, 0.6], [1.6, 2.2]], words: 'wall racking', anchor: 'wall', clearance: 0.9 }); } },
  garage(R, avoid) { const f = R.F.back, nb = Math.max(1, Math.floor(R.w / 4.5)), bw = R.w / nb, M = S_metal(R); // a vehicle hall: painted bay lines, a vehicle per bay, kit racks along the back
    for (let i = 1; i < nb; i++) R.box('garage.lines', 'plaster', f, i * bw - 0.06, 0.002, 0.6, i * bw + 0.06, 0.006, R.d - 0.6, 0.0005);
    for (let i = 0; i < nb; i++) R.slot('vehicle', { f, at: [(i + 0.5) * bw, 0, R.d * 0.45], faceDir: [0, -1], size: [[2.4, 2.55], [7.5, 9.0], [2.9, 3.3]], words: 'fire and rescue vehicle', group: `${R.rid}.bay.${i}`, clearance: 0.8 });
    const L = Math.min(R.w - 1, 12); R.box('garage.racks', M, R.F.front, 0.5, 0, 0, 0.5 + L, 2.0, 0.45, 0.003); for (let x = 1.1; x < L; x += 0.6) R.box('garage.racks.hooks', 'dark', R.F.front, x, 1.4, 0.45, x + 0.05, 1.45, 0.55, 0.001);
    R.box('garage.drain', 'dark', f, 0.6, 0.002, R.d * 0.85, R.w - 0.6, 0.008, R.d * 0.85 + 0.25, 0.0005); },
  generic(R, avoid) { R.slot('plant-floor', { f: R.F.back, at: [0.5, 0, 0.5], size: [[0.4, 0.8], [0.4, 0.8], [0.8, 1.8]], words: 'plant in a pot', clearance: 0.2 }); },
};
BUILD.lounge = BUILD.living;

// hero views an interior photographer would take: wide from the door corner, the main elevation, a detail
function views(R, type) {
  const f = R.F.front, h = 1.25, r = R.room;
  R.view('wide', R.P(f, 0.35, h, 0.35), R.P(R.F.back, R.w * 0.45, 1.1, R.d * 0.35), 68, 'wide from the corner, two-point perspective, 16-20 mm');
  R.view('elevation', R.P(f, R.w / 2, 1.2, 0.5), R.P(R.F.back, R.w / 2, 1.15, 0), 54, 'straight-on elevation of the main wall, 24 mm');
  const det = { kitchen: [R.w / 2, 0.95, 1.9], bath: [R.w * 0.6, 0.9, 0.6], bedroom: [R.w / 2, 0.7, 0.9], living: [R.w / 2, 0.6, R.d / 2] }[type];
  if (det) R.view('detail', R.P(R.F.back, det[0] - 0.8, det[1] + 0.5, det[2] + 1.4), R.P(R.F.back, det[0], det[1], det[2]), 34, 'detail at 50 mm: joinery edge, tap, stone');
}
