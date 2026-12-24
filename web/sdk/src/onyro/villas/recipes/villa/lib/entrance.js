// The entrance: one main door that reads as the way in from the street, on every preset. entrance() picks the door the
// planner left on the hall (or a curtain-wall panel in an all-glass house), makes it a tall pivot leaf with a sidelight
// where the wall allows, and gives it a porch: the overhang of a block above or a deep frame face if there is one
// ('covered' / 'frame'), else a cantilevered canopy or a projecting portal surround. A landing, steps to the ground and a
// path to the street or the driveway lead to it, and the entrance light group (wall lights or soffit downlights) marks it at
// night. Pure data here (plan.entrance); buildEntrance() makes the geometry. Door and window counts stay as the photo has them:
// the sidelight is part of the door's own opening.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const r3 = x => +x.toFixed(3);
const MULL = 0.05;

export function entrance(plan, k, { faceFrame, storeyV }) {
  if ((k.entrance || 'auto') === 'none') return;
  const ints = plan.volumes.filter(v => v.int && (v.kind === 'box' || v.kind === 'glass')); if (!ints.length) return;
  const lowY = Math.min(...ints.map(v => v.y)), ground = (x, z) => (k.slope || 0) * -z;
  const W = v => { const c = Math.cos(v.rot || 0), s = Math.sin(v.rot || 0); return { p: (x, z) => [v.x + c * x + s * z, v.z - s * x + c * z], n: (x, z) => [c * x + s * z, -s * x + c * z] }; };
  const pref = { back: 0, left: 1, right: 1, front: 3 };
  // 1. the door: where a floor meets the ground. Candidates are the planner's doors, curtain-wall panels and solid walls a
  // new door can open in (into the hall or other circulation); the score is the climb from the ground plus small costs
  const circ = ['hall', 'corridor', 'landing', 'stair', 'living', 'gallery', 'dining', 'lounge', 'study'], cands = [];
  const riseAt = (v, f, u, v0) => { const F = faceFrame(v, f), T = W(v), lx = F.O[0] + F.U[0] * u + F.N[0] * 1.6, lz = F.O[2] + F.U[2] * u + F.N[2] * 1.6, p = T.p(lx, lz); return v.y + v0 - ground(p[0], p[1]); };
  const touch = (v, f, r) => { const t = v.t[f] || 0; return f === 'back' ? Math.abs(r.z0 - (-v.d / 2 + t)) < 0.35 : f === 'front' ? Math.abs(r.z1 - (v.d / 2 - t)) < 0.35 : f === 'left' ? Math.abs(r.x0 - (-v.w / 2 + t)) < 0.35 : Math.abs(r.x1 - (v.w / 2 - t)) < 0.35; };
  const roomsOn = (v, f) => plan.rooms.filter(r => r.vol === v.id && Math.abs(r.y - v.floorT) < 0.6 && touch(v, f, r) && !r.void);
  for (const q of plan.openings) { if (q.passage || (q.st || 0) !== 0) continue; const v = plan.volumes[q.vol]; if (!v.int) continue;
    if (q.kind === 'door') cands.push({ type: 'door', o: q, v, s: Math.abs(riseAt(v, q.face, (q.u0 + q.u1) / 2, q.v0)) + pref[q.face] * 0.5 - (q.movedToHall ? 1 : 0) });
    else if (q.kind === 'curtain' && q.u1 - q.u0 > 1.4) cands.push({ type: 'curtain', o: q, v, s: Math.abs(riseAt(v, q.face, (q.u0 + q.u1) / 2, q.v0)) + pref[q.face] * 0.5 + 0.6 }); }
  for (const v of ints) if (v.kind === 'box') for (const f of ['back', 'left', 'right', 'front']) { if (!['solid', 'punched'].includes(v.faces[f])) continue;
    const rs = roomsOn(v, f).filter(r => circ.includes(r.type)).sort((a, b) => circ.indexOf(a.type) - circ.indexOf(b.type)); if (!rs.length) continue;
    const F = faceFrame(v, f), r = rs[0], c = [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2], u = (c[0] - F.O[0]) * F.U[0] + (c[1] - F.O[2]) * F.U[2];
    cands.push({ type: 'new', v, f, u, room: r, s: Math.abs(riseAt(v, f, u, v.floorT)) + pref[f] * 0.5 + 1.2 + circ.indexOf(r.type) * 0.2 }); }
  // a house lifted on a base it does not live in (a podium, a carport block): its street door is at the ground, in the base
  for (const v of plan.volumes) if (v.kind === 'box' && !v.int && v.y < plan.base + 0.3 && v.h > 2.4 && ints.some(q => q.y > v.y + 1.6 && Math.abs(q.y - (v.y + v.h)) < 0.6 && Math.abs(q.x - v.x) < (q.w + v.w) / 2 && Math.abs(q.z - v.z) < (q.d + v.d) / 2))
    for (const f of ['back', 'left', 'right']) if (['solid', 'punched', 'frame'].includes(v.faces[f])) { const F = faceFrame(v, f), u = F.len / 2;
      cands.push({ type: 'new', base: true, v, f, u, s: Math.abs(riseAt(v, f, u, v.floorT)) + pref[f] * 0.5 + 1.6 }); }
  // the residents' door is the core lobby's, on the street face (never a flat's own hall); on an all-glass ground storey a curtain panel becomes it, so the shopfront stays whole
  if (k.multiUnit) { const L = plan.rooms.filter(r => r.core && r.type === 'lobby' && r.st === 0 && !plan.volumes[r.vol].rot && plan.volumes[r.vol].y < lowY + 0.6 && touch(plan.volumes[r.vol], 'back', r)).sort((a, b) => { const va = plan.volumes[a.vol], vb = plan.volumes[b.vol]; return (vb.w * vb.d - va.w * va.d) || (b.x1 - b.x0) * (b.z1 - b.z0) - (a.x1 - a.x0) * (a.z1 - a.z0); })[0]; /* the main block's lobby: other ground blocks get their own doors (floors.js) */
    if (L) { const v = plan.volumes[L.vol], F = faceFrame(v, 'back'), u = ((L.x0 + L.x1) / 2 - F.O[0]) * F.U[0], cur = plan.openings.find(q => q.vol === v.id && q.face === 'back' && (q.st || 0) === 0 && q.kind === 'curtain' && !q.transom && q.u0 <= u - 0.7 && q.u1 >= u + 0.7);
      cands.length = 0; cands.push(v.faces.back === 'glass' && cur ? { type: 'curtain', o: cur, v, s: -10, lobby: L } : { type: 'new', v, f: 'back', u, room: L, s: -10, lobby: L }); } }
  for (const c of cands) { const o = c.o, r = o ? riseAt(c.v, o.face, (o.u0 + o.u1) / 2, o.v0) : riseAt(c.v, c.f, c.u, c.v.floorT); if (r < -0.2) c.s += -r * ((k.slope || 0) > 0 && r < -0.5 ? 5 : 2); } // a door below the ground needs a dug court: a last resort
  if (k.entranceFace && k.entranceFace !== 'auto') for (const c of cands) if ((c.o?.face || c.f) !== k.entranceFace) c.s += 100;
  cands.sort((a, b) => a.s - b.s); const pick = cands[0]; if (!pick) return;
  let o = pick.o, glass = false, v = pick.v, F, lo, hi;
  if (pick.type === 'new') { const t = v.t[pick.f]; o = { id: plan.openings.length, vol: v.id, face: pick.f, st: 0, u0: pick.u - 0.5, u1: pick.u + 0.5, v0: v.floorT, v1: v.floorT + 2.3, t, depth: t * 0.5, kind: 'door', panels: 1, sill: false, door: true, added: pick.base ? 'entrance lobby in the base' : 'entrance' };
    // a punched window in the way goes
    plan.openings = plan.openings.filter(q => !(q.vol === v.id && q.face === pick.f && (q.st || 0) === 0 && q.u1 > o.u0 - 0.9 && q.u0 < o.u1 + 0.9 && q.kind !== 'door' && !q.passage && q.kind !== 'passage')); plan.openings.forEach((q, i) => q.id = i); o.id = plan.openings.length; plan.openings.push(o); }
  F = faceFrame(v, o.face);
  if (pick.type === 'curtain') { // all-glass ground storey: one curtain panel becomes the door, a 1.3 m leaf at its mullion
    const c = o; glass = true;
    const n = Math.max(1, c.panels), pw = (c.u1 - c.u0) / n, hall = pick.lobby || plan.rooms.find(r => r.type === 'hall' && r.vol === v.id);
    let i = Math.floor(n / 2); if (hall) { const hc = [(hall.x0 + hall.x1) / 2, (hall.z0 + hall.z1) / 2], hu = (hc[0] - F.O[0]) * F.U[0] + (hc[1] - F.O[2]) * F.U[2]; i = clamp(Math.floor((hu - c.u0) / pw), 0, n - 1); }
    const lw = Math.min(pw, 1.3); o = { vol: v.id, face: c.face, st: 0, u0: c.u0 + i * pw, u1: c.u0 + i * pw + lw, v0: c.v0, v1: Math.min(c.v1, c.v0 + 2.9), depth: c.depth, curtain: c.id, leafW: lw };
  }
  const face = o.face, t = v.t[face] || 0, [sa, sb] = storeyV(v, 0), wall = v.faces[face];
  // 1b. the recessed entry court: where the foyer meets this face and is deep enough, its front metres become an outdoor
  // court cut into the block (the house's own walls are the porch); the door wall stands at the back of it, the foyer behind
  let recess = 0, hallR = null;
  if (!glass && ['solid', 'punched'].includes(wall) && !['monolith', 'plane', 'covered', 'frame', 'canopy', 'portal', 'plain'].includes(k.entrance)) {
    hallR = plan.rooms.find(r => r.type === 'hall' && r.vol === v.id && Math.abs(r.y - v.floorT) < 0.6 && touch(v, face, r));
    if (hallR) { const dep = face === 'back' || face === 'front' ? hallR.z1 - hallR.z0 : hallR.x1 - hallR.x0, wid = face === 'back' || face === 'front' ? hallR.x1 - hallR.x0 : hallR.z1 - hallR.z0;
      if (dep >= 4.2 && wid >= 2.8) recess = clamp(dep - 3.0, 1.4, 2.4); }
  }
  if (recess) { const a = [hallR.x0, hallR.z0], b = [hallR.x1, hallR.z1], ua = (a[0] - F.O[0]) * F.U[0] + (a[1] - F.O[2]) * F.U[2], ub = (b[0] - F.O[0]) * F.U[0] + (b[1] - F.O[2]) * F.U[2];
    o.u0 = r3(Math.min(ua, ub) + 0.06); o.u1 = r3(Math.max(ua, ub) - 0.06); o.v1 = r3(sb - (v.st > 1 ? v.floorT : 0) - 0.02); o.entry = true; o.recess = recess; o.leafW = Math.min(1.4, o.u1 - o.u0 - 0.6);
    // windows of this face inside the court go (the court's back wall is the glazing now); passages stay
    plan.openings = plan.openings.filter(q => q === o || !(q.vol === v.id && q.face === face && (q.st || 0) === 0 && q.u1 > o.u0 - 0.1 && q.u0 < o.u1 + 0.1 && !q.passage && q.kind !== 'passage' && q.kind !== 'door')); plan.openings.forEach((q, i) => q.id = i);
    // the foyer starts behind the court's back wall
    const shift = recess + 0.2 - t; if (face === 'back') hallR.z0 = +(hallR.z0 + shift).toFixed(2); else if (face === 'front') hallR.z1 = +(hallR.z1 - shift).toFixed(2); else if (face === 'left') hallR.x0 = +(hallR.x0 + shift).toFixed(2); else hallR.x1 = +(hallR.x1 - shift).toFixed(2);
    for (const sl of plan.slots.filter(sl => sl.room === hallR.id)) { const p = sl.position; if (face === 'back') p[2] = Math.max(p[2], hallR.z0 + 0.3); else if (face === 'front') p[2] = Math.min(p[2], hallR.z1 - 0.3); else if (face === 'left') p[0] = Math.max(p[0], hallR.x0 + 0.3); else p[0] = Math.min(p[0], hallR.x1 - 0.3); }
    hallR.court = recess;
    if (v.st === 1 && !v.rot) { const sa0 = -recess + 0.05, sa1 = -recess + 0.6, q = (u, d) => { const lx = F.O[0] + F.U[0] * u + F.N[0] * d, lz = F.O[2] + F.U[2] * u + F.N[2] * d; return [v.x + lx, v.z + lz]; }, a = q(o.u0 + 0.15, sa0), b = q(o.u1 - 0.15, sa1);
      plan.holes.push({ vol: v.id, st: 0, y: v.y + v.h - 0.05, house: { x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), z0: Math.min(a[1], b[1]), z1: Math.max(a[1], b[1]) }, sky: true, open: true, why: 'entrance court sky slot' }); o.skySlot = [sa0, sa1]; } }
  // 2. size: floor to ceiling (2.4-3.4), a 1.2-1.3 pivot leaf, and a side panel (glass slot or timber slats) if the wall has room
  const lux = k.interiorStyle !== 'minimal';
  let leafW = o.u1 - o.u0, side = 0, cu = (o.u0 + o.u1) / 2, h = o.v1 - o.v0;
  if (!glass && !recess) {
    const others = plan.openings.filter(q => q !== o && q.vol === v.id && q.face === face && (q.st || 0) === 0 && q.v1 > o.v0 && q.v0 < o.v1 + 0.6);
    lo = 0.35; hi = F.len - 0.35;
    for (const q of others) { if (q.u1 <= cu) lo = Math.max(lo, q.u1 + 0.3); else if (q.u0 >= cu) hi = Math.min(hi, q.u0 - 0.3); }
    for (const w of plan.walls.filter(w => w.vol === v.id && (w.st || 0) === 0)) for (const [x, z] of [[w.x0, w.z0], [w.x1, w.z1]]) { // partitions meeting this wall
      const du = (x - F.O[0]) * F.U[0] + (z - F.O[2]) * F.U[2], dn = (x - F.O[0]) * F.N[0] + (z - F.O[2]) * F.N[2];
      if (dn > -t - 0.35 && dn < 0.05) { if (du <= cu) lo = Math.max(lo, du + (w.t || 0.12) / 2 + 0.08); else hi = Math.min(hi, du - (w.t || 0.12) / 2 - 0.08); } }
    const want = lux ? 1.3 : 1.2, sideW = lux ? 0.7 : 0.45;
    leafW = clamp(Math.min(want, hi - lo), 0.95, want);
    if (hi - lo >= leafW + sideW + MULL) side = sideW;
    const total = leafW + (side ? side + MULL : 0);
    const u0 = clamp(cu - total / 2, lo, Math.max(lo, hi - total));
    h = clamp(sb - sa - (v.st > 1 ? v.floorT : 0) - 0.06, 2.4, 3.4); if (h < o.v1 - o.v0) h = o.v1 - o.v0;
    o.u0 = r3(u0); o.u1 = r3(u0 + total); o.v1 = r3(o.v0 + h); o.entry = true; o.sidelight = side; o.leafW = leafW;
    o.leafAt = (u0 + total / 2) < F.len / 2 ? 'high' : 'low'; // the leaf towards the face's middle, the side panel towards its end
  }
  const total = o.u1 - o.u0;
  // 3. where it is, and what is over it
  const T = W(v), mid = (o.u0 + o.u1) / 2, lp = [F.O[0] + F.U[0] * mid, F.O[2] + F.U[2] * mid], P = T.p(lp[0], lp[1]), N = T.n(F.N[0], F.N[2]);
  const floor = v.y + o.v0, top = v.y + o.v1, wallTop = v.h - v.roofT;
  const over = plan.volumes.filter(q => q !== v && (q.rot || 0) === 0 && q.y > top - 0.3 && q.y < top + 4 && Math.abs(P[0] + N[0] * 1.2 - q.x) < q.w / 2 && Math.abs(P[1] + N[1] * 1.2 - q.z) < q.d / 2).sort((a, b) => a.y - b.y)[0], covered = !!over;
  // 4. the composition (the designer families of the references):
  //  monolith: a deep portal in the house's own material, rising to the parapet on a one-storey block, lit along its head
  //  plane:    a long thin cantilevered plane running past the door, lit along its edge, with a dark blade wall at its far end
  //  covered:  the block above is the porch; a dark blade screen and a lit soffit line mark the door under it
  //  frame:    the deep frame face is the porch
  const alias = { portal: 'monolith', canopy: 'plane' }, ask = alias[k.entrance] || k.entrance;
  const pwG = v.pw || k.panelW || 0, snap = x => pwG >= 0.8 && pwG <= 2.2 ? Math.max(x, Math.round(x / pwG) * pwG) : x; // on the façade's panel grid
  const jamb = 0.6, inner = snap(Math.max(total + 1.2, Math.min(4.6, F.len * 0.2))), upOpen = (a, b) => plan.openings.some(q => q.vol === v.id && q.face === face && (q.st || 0) > 0 && q.u1 > a && q.u0 < b), pu0 = mid - inner / 2 - jamb, pu1 = mid + inner / 2 + jamb;
  const fitsMonolith = !glass && ['solid', 'punched'].includes(wall) && lo !== undefined && pu0 >= lo - 0.3 && pu1 <= hi + 0.3 && pu0 > 0 && pu1 < F.len;
  let treat = recess ? 'recess' : ask && ask !== 'auto' ? ask : wall === 'frame' && t > 0.6 ? 'frame' : covered ? 'covered' : fitsMonolith ? 'monolith' : 'plane';
  if (treat === 'monolith' && !fitsMonolith && !(ask === 'monolith')) treat = 'plane';
  const parapet = v.roof === 'parapet' ? (k.parapetH || 0) : 0, fullTop = v.h + parapet + 0.35; // a portal rises to the roof line (double height) where no upper window is in its way
  const headTop = treat === 'monolith' ? (v.st === 1 || !upOpen(pu0, pu1) ? fullTop : Math.min(wallTop, o.v1 + 1.0)) : 0;
  const frame = treat === 'recess' && o.u0 - 0.55 > 0.2 && o.u1 + 0.55 < F.len - 0.2 ? { u0: r3(o.u0 - 0.55), u1: r3(o.u1 + 0.55), top: r3(v.st === 1 || !upOpen(o.u0 - 0.55, o.u1 + 0.55) ? fullTop : o.v1 + 0.75), dep: 0.7 } : null; // a one-storey portal stands proud of the parapet
  const porchD = treat === 'monolith' ? clamp(1.9 + 0.2 * (headTop - o.v1), 2.2, 2.8) : treat === 'plane' ? 3.2 : 0;
  // 5. landing and steps along the door's normal: a stone plate, then thick floating treads
  // under the cantilever: the landing runs out to the overhang's edge, so you walk under the house to the door
  const overD = over ? (Math.abs(N[1]) > 0.7 ? (over.z + Math.sign(N[1]) * over.d / 2 - P[1]) * N[1] : (over.x + Math.sign(N[0]) * over.w / 2 - P[0]) * N[0]) : 0;
  const landD = treat === 'covered' ? clamp(overD - 0.25, 2.0, 7.0) : treat === 'recess' ? 1.4 : treat === 'frame' ? 0.9 : treat === 'monolith' ? porchD + 0.9 : 2.0, gEnd = ground(P[0] + N[0] * landD, P[1] + N[1] * landD), rise = floor - gEnd;
  const steps = Math.abs(rise) > 0.2 ? Math.ceil(Math.abs(rise) / 0.16) : 0, going = 0.42, end = landD + steps * going;
  if (rise < -0.2) { const c = [P[0] + N[0] * end / 2, P[1] + N[1] * end / 2], across = total + 2.4, x = Math.abs(N[0]) > 0.7; // a sunken entrance: the ground is cut down to the landing
    plan.cuts.push({ shape: 'rect', x: r3(c[0]), z: r3(c[1]), w: r3(x ? end : across), d: r3(x ? across : end), depth: r3(-rise + 0.05), r: 0, why: 'sunken entrance court' }); }
  // the stair is cut into a podium: as wide as the opening it leads to (wide, generous steps), with solid cheeks either side,
  // so no tread end is ever seen; the podium's paving matches the house (continuity of material)
  const stairW = treat === 'recess' ? total : treat === 'monolith' ? inner : total + (lux ? 2.4 : 1.6), cheek = steps >= 5 ? 0.45 : lux ? 1.1 : 0.8;
  const pave = { concrete: 'g:concrete-fair-faced', stone: 'g:stone-travertine', timber: 'g:stone-basalt' }[k.wallMat] || 'g:stone-limestone';
  const landW = treat === 'covered' ? Math.max(stairW + 2 * cheek, total + 4.5) : stairW + 2 * cheek, planeW = total + 5.5, planeOff = (o.leafAt === 'high' ? 1 : -1) * 1.6, planeY = Math.min(Math.max(o.v1 + 0.3, 2.75), wallTop - 0.05);
  // 6. the entrance light group: a soffit line at the porch head, a line under each tread nose, low lights along the walk
  const lights = [], at = (u, y, d) => { const lx = F.O[0] + F.U[0] * u + F.N[0] * d, lz = F.O[2] + F.U[2] * u + F.N[2] * d, p = T.p(lx, lz); return [r3(p[0]), r3(v.y + y), r3(p[1])]; };
  if (treat === 'recess') { lights.push({ kind: 'linear soffit', position: at(mid, o.v1 - 0.01, -0.3), direction: [0, -1, 0], lumens: 900, kelvin: 2700, shape: { type: 'line', length: r3(total - 0.3) }, part: 'entrance.soffit.emit' }); lights.push({ kind: 'wall washer', position: at(mid, o.v1 - 0.01, -recess + 0.15), direction: [0, -1, 0], lumens: 700, kelvin: 2700, shape: { type: 'line', length: r3(total - 0.3) }, part: 'entrance.washer.emit' }); }
  if (treat === 'recess' || treat === 'monolith') for (const s2 of [-1, 1]) { const u = treat === 'recess' ? (s2 < 0 ? o.u0 + 0.06 : o.u1 - 0.06) : mid + s2 * (inner / 2 - 0.07), d = treat === 'recess' ? -recess / 2 : porchD / 2;
    lights.push({ kind: 'linear uplight (grazing)', position: at(u, o.v0 + 0.002, d), direction: [0, 1, 0], lumens: 400, kelvin: 2700, shape: { type: 'line', length: r3(treat === 'recess' ? recess - 0.5 : porchD - 0.3) }, part: 'entrance.grazer.emit' }); }
  if (treat === 'monolith') lights.push({ kind: 'linear soffit', position: at(mid, headTop - o.v1 > 1.6 ? headTop - 0.45 : o.v1 + Math.min(0.9, headTop - o.v1 - 0.3), porchD - 0.3), direction: [0, -1, 0], lumens: 900, kelvin: 2700, shape: { type: 'line', length: r3(inner - 0.2) }, part: 'entrance.soffit.emit' });
  if (treat === 'plane') lights.push({ kind: 'linear soffit', position: at(mid + planeOff, planeY - 0.01, porchD - 0.25), direction: [0, -1, 0], lumens: 1100, kelvin: 2700, shape: { type: 'line', length: r3(planeW - 0.5) }, part: 'entrance.soffit.emit' });
  if (treat === 'covered' || treat === 'frame') { const y = treat === 'covered' ? over.y - v.y - 0.01 : o.v1 + 0.15; lights.push({ kind: 'linear soffit', position: at(mid, y, treat === 'frame' ? -t * 0.4 : 0.9), direction: [0, -1, 0], lumens: 800, kelvin: 2700, shape: { type: 'line', length: r3(total + 1) }, part: 'entrance.soffit.emit' }); }
  for (let i = 0; i < steps; i++) { const y = rise > 0 ? o.v0 - (i + 1) * rise / (steps + 1) - 0.17 : o.v0 + (i + 1) * -rise / (steps + 1) - 0.17;
    lights.push({ kind: 'step light', position: at(mid, y + 0.11, landD + i * going + going - 0.035), direction: [0, -1, 0], lumens: 60, kelvin: 2700, shape: { type: 'line', length: r3(stairW - 0.2) }, part: 'entrance.step.emit' }); }
  // the hero object: one thing per entrance, by family, on the side away from the door leaf
  const hs = o.leafAt === 'high' ? -1 : 1;
  const hero = treat === 'recess' ? (recess >= 1.6 && total >= 3.2 ? { kind: 'tree', u: hs < 0 ? o.u0 + 0.75 : o.u1 - 0.75, d: -recess / 2, w: 1.1 } : null)
    : treat === 'monolith' && !(k.slope > 0) && rise >= 0 ? { kind: 'tree', u: mid + hs * (landW / 2 - 0.75), d: landD - 0.8, w: 1.2 }
    : treat === 'plane' ? { kind: 'bench', u: mid - (o.leafAt === 'high' ? -1 : 1) * 0 + planeOff * 1.2, d: 1.1, w: 2.4 }
    : treat === 'covered' && !(k.slope > 0) ? { kind: 'sculpture', u: mid + hs * Math.min(landW / 2 - 0.7, total / 2 + 1.6), d: Math.min(landD - 0.8, 1.6), w: 0.6 } : null;
  if (hero) { hero.pos = at(hero.u, o.v0, hero.d); hero.u = r3(hero.u); hero.d = r3(hero.d); }
  plan.entrance = { vol: v.id, hero, face, opening: o.id ?? null, curtain: o.curtain ?? null, glass, treatment: treat, u0: r3(o.u0), u1: r3(o.u1), v0: r3(o.v0), v1: r3(o.v1), w: r3(o.leafW || total), h: r3(o.v1 - o.v0),
    sidelight: !!o.sidelight, signature: { recess: 'a slot cut into the block', monolith: 'a portal of the house', plane: 'under a floating plane', covered: 'under the cantilever', frame: 'through the frame' }[treat] || treat, sideW: o.sidelight || 0, stairW: r3(stairW), cheek, pave, leafAt: o.leafAt || 'low', floor: r3(floor), position: [r3(P[0]), r3(floor), r3(P[1])], normal: [r3(N[0]), 0, r3(N[1])], landing: landD, landW: r3(landW), steps, going, rise: r3(rise), end: r3(end),
    hall: (pick.lobby || hallR || plan.rooms.find(r => r.type === 'hall' && r.vol === v.id && Math.abs(r.y - v.floorT) < 0.6 && touch(v, face, r)) || plan.rooms.find(r => r.type === 'hall'))?.id ?? null, recess: r3(recess), skySlot: o.skySlot || null, frame, jamb, inner: r3(inner), headTop: r3(headTop), porchD: r3(porchD), planeW: r3(planeW), planeOff, planeY: r3(planeY), coverY: over ? r3(over.y - v.y) : null, lux, lights,
    leaf: k.wallMat === 'concrete' || k.wallMat === 'stone' || k.wallMat === 'timber' ? 'steel' : lux ? 'oak' : 'flush', panel: lux && k.wallMat !== 'timber' ? 'slats' : 'glass',
    approach: k.entranceWater && !(k.slope > 0) ? 'water' : 'plates',
    words: ['main entrance', { recess: 'recessed entry court cut into the house, glazed door wall', monolith: 'deep monolithic portal', plane: 'cantilevered entrance plane with a blade wall', covered: 'covered entrance under the cantilever', frame: 'deep frame porch' }[treat] || 'front door', 'floor-to-ceiling pivot door', 'floating stone steps', 'step-free threshold', 'intercom and camera', 'concealed linear drain'],
    note: (pick.base ? 'ground lobby in the base block; its stair up is not modelled. ' : '') + (rise > 2.5 ? 'raised: a long external flight' : '') };
  if (pick.base && !glass && o.u0 - 1.75 > 0.3 && o.u1 + 1.75 < F.len - 0.3) { plan.entrance.wing = 1.65; o.u0 = r3(o.u0 - 1.65); o.u1 = r3(o.u1 + 1.65); plan.entrance.words.push('glazed lobby front'); } // a lobby in a base block: full-height glass either side of the door, the lobby lit behind
  if (!glass) o.entryTreat = treat;
}

// the path from the entrance to the street edge of the plot (or to the driveway): axis-aligned paving rects, 1.3 wide
export function entrancePath(plan, k, P, drive) {
  const E = plan.entrance; if (!E) return null;
  const B = plan.bounds, w = E.stairW && E.treatment !== 'covered' ? Math.min(3.2, Math.max(1.9, E.stairW * 0.7)) : 1.9, h = w / 2, n = E.normal, S = [E.position[0] + n[0] * E.end, E.position[2] + n[2] * E.end], rects = [];
  const seg = (a, b) => { const x0 = Math.min(a[0], b[0]) - h, x1 = Math.max(a[0], b[0]) + h, z0 = Math.min(a[1], b[1]) - h, z1 = Math.max(a[1], b[1]) + h; if (x1 - x0 > 0.05 && z1 - z0 > 0.05) rects.push({ x0: r3(x0), x1: r3(x1), z0: r3(z0), z1: r3(z1) }); };
  let p = S;
  if (n[2] > 0.7) { // a garden-side door: round the nearer end of the house
    const sx = S[0] < (B.x0 + B.x1) / 2 ? B.x0 - 1.4 : B.x1 + 1.4; seg(p, [sx, p[1]]); p = [sx, p[1]]; }
  else if (Math.abs(n[0]) > 0.7) { const sx = n[0] < 0 ? Math.min(S[0], B.x0 - 1.4) : Math.max(S[0], B.x1 + 1.4); seg(p, [sx, p[1]]); p = [sx, p[1]]; }
  // the approach, by family and the room in front: a front wall that hides the door (the walk turns round its end), a
  // walled gallery that draws you in, or open. T is across the door's axis.
  const T = [-n[2], n[0]], along = (q) => (q[0] - S[0]) * n[0] + (q[1] - S[1]) * n[2];
  const room = n[2] < -0.7 ? S[1] - P.z0 : n[2] > 0.7 ? 1e9 : n[0] < 0 ? S[0] - P.x0 : P.x1 - S[0], PW = (E.stairW || 2) + 2 * (E.cheek || 0.8), wallH = 2.2;
  let style = k.entranceApproach && k.entranceApproach !== 'auto' ? k.entranceApproach : room < 7 || Math.abs(n[0]) > 0.7 && !(n[2] < -0.7) ? 'open' : E.treatment === 'recess' ? 'screen' : room >= 12 && E.treatment === 'monolith' && !(k.slope > 0) ? 'gallery' : 'open'; // restraint: one gesture per entrance (a plane already has its blade; loose walls in a lawn read as clutter)
  const curved = plan.volumes.some(q => (q.r || 0) > 0.5);
  if (curved && room >= 6 && (k.entranceApproach || 'auto') === 'auto' && style !== 'gallery') style = 'wrap'; // a curved house: a curved wall wraps the approach
  E.approachKind = style;
  if (style === 'wrap') { const side = E.leafAt === "high" ? 1 : -1, R = Math.max(3.6, PW / 2 + 1.8), C = [S[0] + n[0] * (R * 0.9 + 1.0), S[1] + n[2] * (R * 0.9 + 1.0)]; // the arc starts past the podium
    E.arc = { c: [r3(C[0]), r3(C[1])], r: r3(R), side, n: [n[0], n[2]], t: [T[0], T[1]], h: r3(wallH), a0: -1.05, a1: 1.05 }; E.signature += ', wrapped by a curved wall'; }
  if (style === 'screen') { const dW = 2.6, L = Math.max(3.2, PW * 0.75), side = E.leafAt === 'high' ? -1 : 1, sh = -side * (L * 0.45 + 0.4), c = [S[0] + n[0] * dW + T[0] * sh, S[1] + n[2] * dW + T[1] * sh]; // the wall sits off-axis: from the walk the door is half revealed
    E.screen = { a: [r3(c[0] - T[0] * L / 2), r3(c[1] - T[1] * L / 2)], b: [r3(c[0] + T[0] * L / 2), r3(c[1] + T[1] * L / 2)], h: r3(wallH), t: 0.3, slats: E.treatment === 'plane' || k.wallMat === 'timber' };
    const m1 = [S[0] + n[0] * (dW - 1.5), S[1] + n[2] * (dW - 1.5)], m2 = [m1[0] + T[0] * (side * (L / 2 + 1.1) + sh), m1[1] + T[1] * (side * (L / 2 + 1.1) + sh)], m3 = [m2[0] + n[0] * 3.2, m2[1] + n[2] * 3.2];
    seg(p, m1); seg(m1, m2); seg(m2, m3); p = m3; }
  else if (style === 'gallery') { const L = Math.min(9, room - 3), hw = PW / 2 + 0.2;
    E.gallery = { walls: [-1, 1].map(s2 => ({ a: [r3(S[0] + T[0] * s2 * hw), r3(S[1] + T[1] * s2 * hw)], b: [r3(S[0] + T[0] * s2 * hw + n[0] * L), r3(S[1] + T[1] * s2 * hw + n[2] * L)] })), h: r3(Math.min(2.6, wallH)), t: 0.3, w: r3(PW) };
    const m = [S[0] + n[0] * L, S[1] + n[2] * L]; seg(p, m); p = m; }
  // reflecting pools either side of the podium on open, level luxury approaches: the walk bridges the water; the ground
  // is cut for them (land.cuts) so the water sits below the lawn
  if (style === 'open' && E.lux && !(k.slope > 0) && room >= 6 && k.entrancePools !== false) {
    E.pools = []; for (const s2 of [-1, 1]) { const a0 = 0.3, a1 = Math.min(room - 1.5, 5.5), c0 = PW / 2 - 0.1, c1 = PW / 2 + 2.2, pts = [[a0, c0], [a1, c1]].map(([al, cr]) => [S[0] + n[0] * al + T[0] * s2 * cr, S[1] + n[2] * al + T[1] * s2 * cr]);
      const r = { x0: r3(Math.min(pts[0][0], pts[1][0])), x1: r3(Math.max(pts[0][0], pts[1][0])), z0: r3(Math.min(pts[0][1], pts[1][1])), z1: r3(Math.max(pts[0][1], pts[1][1])) }; E.pools.push(r);
      plan.cuts.push({ shape: 'rect', x: r3((r.x0 + r.x1) / 2), z: r3((r.z0 + r.z1) / 2), w: r3(r.x1 - r.x0 + 0.3), d: r3(r.z1 - r.z0 + 0.3), depth: 0.45, r: 0, why: 'entrance reflecting pool' }); } }
  const zEnd = P.z0;
  if (drive) { // to the driveway's edge if it is not already beside us
    const dx = drive.x, edge = p[0] < dx ? dx - drive.w / 2 : dx + drive.w / 2;
    if (Math.abs(p[0] - dx) <= drive.w / 2 + h) { seg(p, [p[0], zEnd]); }
    else { const zc = Math.max(zEnd + 1, Math.min(p[1], B.z0 - 1.6)); seg(p, [p[0], zc]); seg([p[0], zc], [edge, zc]); }
  } else seg(p, [p[0], zEnd]);
  // low planter walls either side of the walk's start (house end), unless it crosses water
  const r0 = rects[0]; if (r0 && E.approach !== 'water') { const alongZ = r0.z1 - r0.z0 > r0.x1 - r0.x0, L = Math.min(3.2, alongZ ? r0.z1 - r0.z0 : r0.x1 - r0.x0);
    if (L > 1.6) { const pl = []; for (const s of [-1, 1]) { if (alongZ) { const x = s < 0 ? r0.x0 - 1.1 : r0.x1 + 0.75, z0 = n[2] < 0 ? r0.z1 - L - h - 0.3 : r0.z0 + h + 0.3; pl.push({ x0: r3(x), x1: r3(x + 0.35), z0: r3(z0), z1: r3(z0 + L), h: 0.5 }); }
      else { const z = s < 0 ? r0.z0 - 1.1 : r0.z1 + 0.75, x0 = n[0] < 0 ? r0.x1 - L - h - 0.3 : r0.x0 + h + 0.3; pl.push({ x0: r3(x0), x1: r3(x0 + L), z0: r3(z), z1: r3(z + 0.35), h: 0.5 }); } }
      if (false && !plan.volumes.some(v => pl.some(q => Math.abs((q.x0 + q.x1) / 2 - v.x) < v.w / 2 + 0.4 && Math.abs((q.z0 + q.z1) / 2 - v.z) < v.d / 2 + 0.4))) E.planters = pl; } }
  // the car court: where a driveway reaches the house, it ends in a paved motor court with a carport plane on a wall
  if (drive) { const cz1 = B.z0 - 0.8, cz0 = cz1 - 6.5, cx0 = drive.x - 3.6, cx1 = drive.x + 3.6, ct = { x0: cx0, x1: cx1, z0: cz0, z1: cz1 };
    const clash = plan.volumes.some(q => cx0 < q.x + q.w / 2 && cx1 > q.x - q.w / 2 && cz0 < q.z + q.d / 2 && cz1 > q.z - q.d / 2) || cz0 < P.z0 + 2;
    if (!clash) { const away = rects.length && (rects[0].x0 + rects[0].x1) / 2 > drive.x ? -1 : 1, pa = away < 0 ? cx0 : cx1 - 3.4;
      E.motor = { court: ct, port: { x0: r3(pa), x1: r3(pa + 3.4), z0: r3(cz0 + 0.3), z1: r3(cz1 - 0.3), y: 2.7 }, wallX: r3(away < 0 ? cx0 : cx1), car: [r3(pa + 1.7), r3((cz0 + cz1) / 2)] }; } }
  // pools give way to the walk and to the house
  if (E.pools) { const hit = (a, b, m) => a.x0 < b.x1 + m && a.x1 > b.x0 - m && a.z0 < b.z1 + m && a.z1 > b.z0 - m;
    const dr = drive ? { x0: drive.x - drive.w / 2, x1: drive.x + drive.w / 2, z0: P.z0, z1: B.z1 } : null;
    const keep = E.pools.filter(q => !rects.some((r, i) => i > 0 && hit(q, r, 0.3)) && !(dr && hit(q, dr, 0.4)) && !plan.volumes.some(v => hit(q, { x0: v.x - v.w / 2, x1: v.x + v.w / 2, z0: v.z - v.d / 2, z1: v.z + v.d / 2 }, 0.2)));
    plan.cuts = plan.cuts.filter(c => c.why !== 'entrance reflecting pool' || keep.some(q => Math.abs((q.x0 + q.x1) / 2 - c.x) < 1e-3 && Math.abs((q.z0 + q.z1) / 2 - c.z) < 1e-3));
    E.pools = keep.length === 2 ? keep : null; if (!E.pools) plan.cuts = plan.cuts.filter(c => c.why !== 'entrance reflecting pool'); } // a pair, or none
  return { rects, gateX: r3(p[0]) };
}

// geometry: door, side panel, porch, landing, floating treads, light fittings (the walk is buildEntranceWalk)
export function buildEntrance(B, plan, hero) {
  const E = plan.entrance; if (!E) return;
  const k = plan.k, v = plan.volumes[E.vol]; B.setVolume(v);
  const F = faceFrameLocal(v, E.face), t = v.t[E.face] || 0, ground = (x, z) => (k.slope || 0) * -z;
  // a box in the face frame: u along the face, y up from the block's base, d outward from the outer face (negative = into the wall)
  const fb = (key, u0, u1, y0, y1, d0, d1, bev) => { const a = [F.O[0] + F.U[0] * u0 + F.N[0] * d0, F.O[2] + F.U[2] * u0 + F.N[2] * d0], b = [F.O[0] + F.U[0] * u1 + F.N[0] * d1, F.O[2] + F.U[2] * u1 + F.N[2] * d1];
    const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), z0 = Math.min(a[1], b[1]), z1 = Math.max(a[1], b[1]); if (x1 - x0 < 1e-4 || z1 - z0 < 1e-4 || y1 - y0 < 1e-4) return; if (bev && hero) B.sbox(key, x0, y0, z0, x1, y1, z1, bev); else B.box(key, x0, y0, z0, x1, y1, z1); };
  const wallKey = k.wallMat, slabKey = k.slabMaterial && k.slabMaterial !== 'auto' ? '_slab' : k.slabMat === 'wall' ? k.wallMat : (k.slabMat || 'slab');
  const STONE = 'g:stone-limestone', DARK = 'g:steel-blackened', OAK = 'g:oak-smoked';
  const leafKey = E.leaf === 'steel' ? DARK : E.leaf === 'oak' ? OAK : wallKey, pull = E.lux ? 'g:bronze-patinated' : 'g:steel-stainless-brushed';
  const D = -(t * 0.5), y0 = E.v0, y1 = E.v1, mid = (E.u0 + E.u1) / 2;
  let lu0 = E.u0, lu1 = E.u1, su0 = 0, su1 = 0; const side = E.sideW;
  if (side) { if (E.leafAt === 'high') { su0 = E.u0; su1 = E.u0 + side; lu0 = su1 + MULL; } else { lu1 = E.u1 - side - MULL; su0 = lu1 + MULL; su1 = E.u1; } }
  if (E.treatment === 'recess' && E.frame) { const Fr = E.frame, dep = Fr.dep; // a deep frame of the house's own material round the court's mouth, rising to the roof line where it can
    for (const [a, b] of [[Fr.u0, E.u0], [E.u1, Fr.u1]]) fb(wallKey, a, b, y0 - 0.02, Fr.top, 0.04, dep, 0.008); fb(wallKey, E.u0 - 0.001, E.u1 + 0.001, y1, Fr.top, 0.04, dep, 0.008);
    for (const [a, b] of [[Fr.u0 + 0.02, E.u0], [E.u1, Fr.u1 - 0.02]]) fb(DARK, a, b, y0 - 0.02, Fr.top - 0.02, -0.01, 0.042); fb(DARK, E.u0, E.u1, y1, Fr.top - 0.02, -0.01, 0.042);
    if (hero) fb('g:light', E.u0 + 0.1, E.u1 - 0.1, y1 - 0.012, y1, dep - 0.3, dep - 0.27); }
  if (E.treatment === 'recess') { // the court: lined cheeks and soffit, a stone floor, the glazed door wall at its back
    const R = E.recess, lining = E.lux ? OAK : wallKey, back = -R, pw = Math.min(1.4, E.w), lc = mid + (E.leafAt === 'high' ? 1 : -1) * Math.max(0, (E.u1 - E.u0) / 2 - pw / 2 - 0.9);
    fb(STONE, E.u0, E.u1, y0 - 0.2, y0 - 0.004, back, 0.0, 0.004);
    fb(lining, E.u0, E.u1, y1 - Math.min(0.6, (y1 - y0) - 2.4), y1, -0.9, -0.001, 0.003); // compression: a lowered soffit at the court's mouth, then the court and the foyer open up
    for (const [a, b] of [[E.u0, E.u0 + 0.05], [E.u1 - 0.05, E.u1]]) fb(lining, a, b, y0, y1, back, -0.001, 0.003);
    if (E.skySlot) { fb(lining, E.u0, E.u1, y1 - 0.05, y1, E.skySlot[1], -0.001, 0.003); for (const [a, b] of [[E.u0, E.u0 + 0.05], [E.u1 - 0.05, E.u1]]) fb(lining, a, b, y1, v.h - v.roofT + 0.02, E.skySlot[0] - 0.05, E.skySlot[1]); } // the slot: sky light falls down the door wall
    else fb(lining, E.u0, E.u1, y1 - 0.05, y1, back, -0.001, 0.003);
    if (hero) for (const s2 of [-1, 1]) { const u = s2 < 0 ? E.u0 + 0.06 : E.u1 - 0.06; fb('g:light', u - 0.012, u + 0.012, y0 - 0.004, y0 + 0.004, back + 0.2, -0.3); } // grazing uplight lines at the cheeks' feet
    if (hero && E.lux) for (let u = E.u0 + 0.12; u < E.u1 - 0.08; u += 0.12) fb(DARK, u, u + 0.006, y1 - 0.053, y1 - 0.05, back + 0.02, -0.02);
    if (hero) { fb('g:light', E.u0 + 0.15, E.u1 - 0.15, y1 - 0.062, y1 - 0.05, -0.33, -0.3); fb('g:light', E.u0 + 0.15, E.u1 - 0.15, y1 - 0.062, y1 - 0.05, back + 0.12, back + 0.15); }
    // door wall: frames, a pivot leaf and full-height glass filling the rest (the glimpse into the foyer)
    const d0 = back - 0.2, d1 = back; fb(DARK, E.u0 + 0.05, E.u1 - 0.05, y1 - 0.09, y1 - 0.05, d0, d1);
    for (const u of [E.u0 + 0.05, lc - pw / 2 - 0.04, lc + pw / 2, E.u1 - 0.09]) fb(DARK, u, u + 0.04, y0, y1 - 0.05, d0 + 0.06, d1);
    fb('glass', E.u0 + 0.09, lc - pw / 2 - 0.04, y0 + 0.01, y1 - 0.09, d0 + 0.1, d0 + 0.11); fb('glass', lc + pw / 2 + 0.04, E.u1 - 0.09, y0 + 0.01, y1 - 0.09, d0 + 0.1, d0 + 0.11);
    fb(leafKey === wallKey ? OAK : leafKey, lc - pw / 2 + 0.004, lc + pw / 2 - 0.004, y0 + 0.01, y1 - 0.095, d0 + 0.08, d1 - 0.02, 0.002);
    if (hero && (leafKey === OAK || E.leaf !== 'steel')) for (let u = lc - pw / 2 + 0.09; u < lc + pw / 2 - 0.05; u += 0.09) fb(OAK, u - 0.006, u + 0.006, y0 + 0.03, y1 - 0.12, d1 - 0.02, d1 - 0.016);
    if (hero) { const pu = lc + (E.leafAt === 'high' ? 1 : -1) * (pw / 2 - 0.13); fb(pull, pu - 0.012, pu + 0.012, y0 + 0.35, Math.min(y1 - 0.4, y0 + 2.2), d1 + 0.04, d1 + 0.064, 0.003);
      const iu = E.u0 - 0.35; if (iu > 0.2) fb(DARK, iu - 0.06, iu + 0.06, y0 + 1.3, y0 + 1.55, 0, 0.012, 0.002); // intercom and camera beside the court
      fb(DARK, E.u0 + 0.1, E.u1 - 0.1, y0 - 0.012, y0 - 0.002, -0.25, -0.21); } // linear drain at the court's mouth
  }
  if (E.wing) { const W2 = E.wing; for (const [a, b] of [[E.u0 - W2, E.u0], [E.u1, E.u1 + W2]]) { fb('glass', a + 0.03, b - 0.03, y0 + 0.01, y1 - 0.04, D - 0.006, D + 0.006); for (const u of [a, b - 0.035]) fb(DARK, u, u + 0.035, y0, y1, D - 0.05, D + 0.04); fb(DARK, a, b, y1 - 0.035, y1, D - 0.05, D + 0.04); } }
  // the door: a shadow-gap frame, a floor-to-ceiling pivot leaf, a slim full-height pull
  if (!E.glass && E.treatment !== 'recess') {
    for (const [a, b] of [[E.u0, E.u0 + 0.035], [E.u1 - 0.035, E.u1]]) fb(DARK, a, b, y0, y1, D - 0.05, D + 0.04);
    fb(DARK, E.u0, E.u1, y1 - 0.035, y1, D - 0.05, D + 0.04);
    if (side) fb(DARK, E.leafAt === 'high' ? su1 : lu1, E.leafAt === 'high' ? su1 + MULL : lu1 + MULL, y0, y1, D - 0.05, D + 0.04);
    const a = lu0 + (E.leafAt === 'high' && side ? 0.004 : 0.035 + 0.004), b = lu1 - (E.leafAt !== 'high' && side ? 0.004 : 0.035 + 0.004);
    fb(leafKey, a, b, y0 + 0.008, y1 - 0.04, D - 0.03, D + 0.03, 0.002);
    if (hero && E.leaf === 'oak') for (let u = a + 0.09; u < b - 0.05; u += 0.09) fb(OAK, u - 0.006, u + 0.006, y0 + 0.02, y1 - 0.06, D + 0.03, D + 0.034); // vertical grooves read as boards
    if (hero) { const pu = E.leafAt === 'high' ? b - 0.13 : a + 0.13, ya = y0 + 0.35, yb = Math.min(y1 - 0.35, y0 + 2.2);
      fb(pull, pu - 0.012, pu + 0.012, ya, yb, D + 0.075, D + 0.099, 0.003); for (const yy of [ya + 0.06, yb - 0.06]) fb(pull, pu - 0.008, pu + 0.008, yy - 0.012, yy + 0.012, D + 0.03, D + 0.075); }
    if (side) { if (E.panel === 'slats') { for (let u = su0 + 0.02; u < su1 - 0.03; u += 0.075) fb(OAK, u, u + 0.045, y0, y1 - 0.035, D - 0.02, D + 0.04); fb('glass', su0, su1, y0, y1 - 0.035, D - 0.045, D - 0.035); }
      else fb('glass', su0 + 0.01, su1 - 0.01, y0 + 0.01, y1 - 0.04, D - 0.006, D + 0.006); }
    fb(STONE, E.u0 - 0.02, E.u1 + 0.02, y0 - 0.03, y0 + 0.004, D - 0.05, 0.02, 0.003); // threshold flush with the landing: step-free
    if (hero) { const iu = E.leafAt === 'high' ? E.u0 - 0.28 : E.u1 + 0.28; fb(DARK, iu - 0.06, iu + 0.06, y0 + 1.3, y0 + 1.55, 0, 0.012, 0.002); fb('g:light', iu - 0.025, iu + 0.025, y0 + 1.47, y0 + 1.5, 0.012, 0.014); // intercom and camera
      fb(DARK, E.u0 - 0.3, E.u1 + 0.3, y0 - 0.012, y0 - 0.004, 0.25, 0.29); } // concealed linear drain across the landing
  } else { // the glass panel that opens: a deeper frame and a long pull
    const D2 = 0.06; for (const [a, b] of [[E.u0, E.u0 + 0.06], [E.u1 - 0.06, E.u1]]) fb(DARK, a, b, y0, y1, D2 - 0.06, D2 + 0.06); fb(DARK, E.u0, E.u1, y1 - 0.06, y1, D2 - 0.06, D2 + 0.06);
    if (hero) { const pu = E.u1 - 0.2; fb(pull, pu - 0.012, pu + 0.012, y0 + 0.35, y0 + 2.2, D2 + 0.08, D2 + 0.105, 0.003); }
  }
  // the porch
  if (E.treatment === 'monolith') { const j = E.jamb, i0 = mid - E.inner / 2, i1 = mid + E.inner / 2, dep = E.porchD, H = E.headTop, sy = H - y1 > 1.6 ? H - 0.45 : y1 + Math.min(0.9, H - y1 - 0.3); // sy: the soffit (near the top of a double-height portal)
    const lining = E.lux ? OAK : 'g:stone-travertine';
    fb(wallKey, i0 - j, i0, y0 - 0.02, H, 0.04, dep, 0.008); fb(wallKey, i1, i1 + j, y0 - 0.02, H, 0.04, dep, 0.008); fb(wallKey, i0 - 0.001, i1 + 0.001, sy, H, 0.04, dep, 0.008);
    for (const [a, b] of [[i0 - j + 0.02, i0], [i1, i1 + j - 0.02]]) fb(DARK, a, b, y0 - 0.02, H - 0.02, -0.01, 0.042); fb(DARK, i0, i1, sy, H - 0.02, -0.01, 0.042); // the shadow gap behind the portal, parting it from the wall
    fb(H - y1 > 1.6 ? lining : wallKey, i0, i1, y1, sy, -0.01, 0.045); // the face between the door head and the soffit: lined when the portal is tall
    fb(lining, i0 + 0.001, i1 - 0.001, sy - 0.03, sy, 0.045, dep - 0.02, 0.003); // soffit and cheeks lined
    for (const [a, b] of [[i0, i0 + 0.03], [i1 - 0.03, i1]]) fb(lining, a, b, y0, sy - 0.03, 0.045, dep - 0.02);
    if (hero) { for (let u = i0 + 0.06; u < i1 - 0.06 && E.lux; u += 0.12) fb(DARK, u, u + 0.006, sy - 0.033, sy - 0.03, 0.05, dep - 0.04); // board joints
      fb('g:light', i0 + 0.12, i1 - 0.12, sy - 0.042, sy - 0.03, dep - 0.33, dep - 0.3); fb('g:light', i0 + 0.12, i1 - 0.12, sy - 0.042, sy - 0.03, 0.1, 0.13); } // soffit lines: front edge and a washer at the door
    fb(STONE, i0, i1, y0 - 0.2, y0 - 0.005, 0, dep, 0.004);
    if (hero) for (const u of [i0 + 0.07, i1 - 0.07]) fb('g:light', u - 0.012, u + 0.012, y0 - 0.006, y0 + 0.002, 0.15, dep - 0.15); // grazing uplights along the lined cheeks
  } else if (E.treatment === 'plane') { const w = E.planeW, c = mid + E.planeOff, a = c - w / 2, b = c + w / 2, Y = E.planeY, dep = E.porchD;
    fb(slabKey, a, b, Y, Y + 0.18, 0, dep, 0.004); fb(DARK, a + 0.02, b - 0.02, Y + 0.02, Y + 0.16, -0.03, 0.001); // a dark reveal where it meets the wall
    if (hero) fb('g:light', a + 0.25, b - 0.25, Y - 0.012, Y, dep - 0.27, dep - 0.24);
    const bu = E.planeOff > 0 ? b - 0.06 : a + 0.06, g0 = ground(...lp(F, v, bu, dep)) - v.y; // the blade wall at the far end
    fb(DARK, bu - 0.05, bu + 0.05, Math.min(g0, y0) - 0.1, Y, 0.35, dep - 0.15, 0.003);
  } else if (E.treatment === 'covered') { const blade = mid + (E.leafAt === 'high' ? -1 : 1) * ((E.u1 - E.u0) / 2 + 1.5), Y = (E.coverY ?? y1 + 0.5);
    if (blade > 0.3 && blade < F.len - 0.3) fb(DARK, blade - 0.05, blade + 0.05, y0 - 0.2, Y - 0.002, 0.3, 2.4, 0.003);
    if (hero) fb('g:light', E.u0 - 0.3, E.u1 + 0.3, Y - 0.012, Y - 0.001, 0.88, 0.91); }
  else if (E.treatment === 'frame' && hero) fb('g:light', E.u0 - 0.2, E.u1 + 0.2, y1 + 0.14, y1 + 0.152, -t * 0.4 - 0.015, -t * 0.4 + 0.015);
  if (E.hero) { const Hh = E.hero, u = Hh.u, d = Hh.d, pave = E.pave;
    if (Hh.kind === 'tree') { const w = Hh.w / 2; fb(pave, u - w, u + w, y0 - 0.2, y0 + 0.55, d - w, d + w, 0.006); if (hero) fb('g:gravel-pea', u - w + 0.08, u + w - 0.08, y0 + 0.5, y0 + 0.552, d - w + 0.08, d + w - 0.08); if (hero) fb('g:light', u - 0.02, u + 0.02, y0 + 0.552, y0 + 0.556, d - w + 0.12, d - w + 0.2); }
    else if (Hh.kind === 'bench') fb(pave, u - Hh.w / 2, u + Hh.w / 2, y0 - 0.05, y0 + 0.45, d - 0.25, d + 0.25, 0.006);
    else if (Hh.kind === 'sculpture') fb(pave, u - 0.3, u + 0.3, y0 - 0.05, y0 + 0.6, d - 0.3, d + 0.3, 0.004); }
  // the podium: landing and stair as one solid mass; treads span wall to wall between solid cheeks (no tread end shows),
  // each with a 4 cm nose over a recessed riser and an LED line in the shadow under it
  const SW = E.stairW, ch = E.cheek, PW = SW + 2 * ch, lu = mid, pave = E.pave, n = E.steps, r = E.rise / (n + 1), up = E.rise < 0;
  const L0 = E.treatment === 'monolith' ? E.porchD : E.treatment === 'recess' ? 0 : 0, L1 = E.landing + n * E.going, gl = Math.min(ground(...lp(F, v, lu, L1)) - v.y, ground(...lp(F, v, lu, E.landing)) - v.y);
  fb(pave, lu - PW / 2, lu + PW / 2, Math.min(gl, y0) - 0.3, y0 - 0.005, L0, E.landing, 0.004);
  if (n) { const walled = n >= 5 && !up, ckTop = up ? Math.max(gl, y0) + 0.05 : walled ? y0 + 0.9 : y0 - 0.005, ckKey = walled ? wallKey : pave;
    for (const s of [-1, 1]) { const a = lu + s * SW / 2, b = lu + s * PW / 2; fb(ckKey, Math.min(a, b), Math.max(a, b), Math.min(gl, y0) - 0.3, ckTop, E.landing - (walled ? 0.4 : 0), L1, 0.006);
      if (!walled && !up && ch >= 1.0 && hero) fb('g:stone-basalt', Math.min(a, b) + 0.12, Math.max(a, b) - 0.12, ckTop - 0.06, ckTop + 0.001, E.landing + 0.12, L1 - 0.12); } // the cheek is a planter
    for (let i = 0; i < n; i++) { const top = y0 - 0.005 - (i + 1) * r, d0 = E.landing + i * E.going, d1 = d0 + E.going, lo = Math.min(gl, top) - 0.3;
      fb(pave, lu - SW / 2, lu + SW / 2, top - 0.05, top, d0 - 0.01, d1, 0.003); fb(pave, lu - SW / 2, lu + SW / 2, lo, top - 0.05, d0, d1 - 0.04);
      if (hero) fb('g:light', lu - SW / 2 + 0.1, lu + SW / 2 - 0.1, top - 0.062, top - 0.05, d1 - 0.045, d1 - 0.035); } }
  B.setIdentity();
}
// the walk: stepping plates with grass joints, or a stone causeway across reflecting water, low planter walls at its start
export function buildEntranceWalk(B, plan, hero) {
  const E = plan.entrance; if (!E || !E.path) return; B.setIdentity();
  const k = plan.k, wallKey = k.wallMat, gr = (x, z) => (k.slope || 0) * -z, pave = E.pave || 'g:stone-limestone';
  const wallBox = (key, a, b, t, y0, y1, bev) => { const x0 = Math.min(a[0], b[0]) - (Math.abs(a[0] - b[0]) < 1e-3 ? t / 2 : 0), x1 = Math.max(a[0], b[0]) + (Math.abs(a[0] - b[0]) < 1e-3 ? t / 2 : 0), z0 = Math.min(a[1], b[1]) - (Math.abs(a[1] - b[1]) < 1e-3 ? t / 2 : 0), z1 = Math.max(a[1], b[1]) + (Math.abs(a[1] - b[1]) < 1e-3 ? t / 2 : 0); B.sbox(key, x0, y0, z0, x1, y1, z1, hero ? bev : 0); };
  // the walk: wide plates on the ground, 6 cm joints (gravel or grass), each plate following the slope
  E.path.forEach((r) => { const alongZ = r.z1 - r.z0 > r.x1 - r.x0, L = alongZ ? r.z1 - r.z0 : r.x1 - r.x0, n = Math.max(1, Math.round(L / 1.0)), s = L / n;
    for (let j = 0; j < n; j++) { const a = j * s + 0.03, b = (j + 1) * s - 0.03, cx = alongZ ? (r.x0 + r.x1) / 2 : r.x0 + (a + b) / 2, cz = alongZ ? r.z0 + (a + b) / 2 : (r.z0 + r.z1) / 2, g = gr(cx, cz);
      if (k.slope > 0) { const [x0, z0, x1, z1] = alongZ ? [r.x0, r.z0 + a, r.x1, r.z0 + b] : [r.x0 + a, r.z0, r.x0 + b, r.z1], y = (x, z) => gr(x, z) + 0.02; // on a slope the plate tilts with the ground and is set into it: no exposed edges
        B.quad(pave, [x0, y(x0, z1), z1], [x1, y(x1, z1), z1], [x1, y(x1, z0), z0], [x0, y(x0, z0), z0], [[x0, -z1], [x1, -z1], [x1, -z0], [x0, -z0]]); }
      else if (alongZ) B.sbox(pave, r.x0, g - 0.12, r.z0 + a, r.x1, g + 0.035, r.z0 + b, hero ? 0.004 : 0); else B.sbox(pave, r.x0 + a, g - 0.12, r.z0, r.x0 + b, g + 0.035, r.z1, hero ? 0.004 : 0); } });
  // a front wall that hides the door: the house's material, or vertical slats on a dark frame
  if (E.screen) { const Sc = E.screen, g = Math.min(gr(...Sc.a), gr(...Sc.b));
    if (Sc.slats) { const dx = Sc.b[0] - Sc.a[0], dz = Sc.b[1] - Sc.a[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, n = Math.floor(L / 0.075);
      for (let i = 0; i <= n; i++) { const p = [Sc.a[0] + ux * i * 0.075, Sc.a[1] + uz * i * 0.075]; wallBox('g:oak-smoked', [p[0] - ux * 0.018, p[1] - uz * 0.018], [p[0] + ux * 0.018, p[1] + uz * 0.018], 0.07, g - 0.2, g + Sc.h, 0.002); }
      wallBox('g:steel-blackened', Sc.a, Sc.b, 0.1, g + Sc.h, g + Sc.h + 0.06, 0.002); }
    else { wallBox(wallKey, Sc.a, Sc.b, Sc.t, g - 0.3, g + Sc.h, 0.008); if (hero) { const m = [(Sc.a[0] + Sc.b[0]) / 2, (Sc.a[1] + Sc.b[1]) / 2], o = E.normal; wallBox('g:steel-stainless-brushed', [m[0] - 0.2 * Math.abs(o[2]) + o[0] * 0.155, m[1] - 0.2 * Math.abs(o[0]) + o[2] * 0.155], [m[0] + 0.2 * Math.abs(o[2]) + o[0] * 0.16, m[1] + 0.2 * Math.abs(o[0]) + o[2] * 0.16], 0.005, g + 1.45, g + 1.55, 0); } } // the house number plate
    if (hero) { const m = [(Sc.a[0] + Sc.b[0]) / 2, (Sc.a[1] + Sc.b[1]) / 2], o = E.normal; for (const t of [-0.35, 0.35]) { const q = [m[0] + (Sc.b[0] - Sc.a[0]) * t - o[0] * 0.35, m[1] + (Sc.b[1] - Sc.a[1]) * t - o[2] * 0.35]; B.cyl('g:light', q[0], q[1], 0.035, gr(...q) + 0.0, gr(...q) + 0.04, 12); } } } // grazing uplights on its inner face
  // a walled gallery: two high walls either side of the walk, lit along their feet
  if (E.gallery) for (const w of E.gallery.walls) { const g = Math.min(gr(...w.a), gr(...w.b)); wallBox(wallKey, w.a, w.b, E.gallery.t, g - 0.3, g + E.gallery.h, 0.008);
    if (hero) { const o = E.normal, s2 = Math.sign((w.a[0] - E.position[0]) * -o[2] + (w.a[1] - E.position[2]) * o[0]) || 1, T = [-o[2] * s2, o[0] * s2], off = E.gallery.t / 2 + 0.01; wallBox('g:light', [w.a[0] - T[0] * off, w.a[1] - T[1] * off], [w.b[0] - T[0] * off, w.b[1] - T[1] * off], 0.012, g + 0.04, g + 0.06, 0); } }
  if (E.motor) { const M = E.motor, c = M.court, p = M.port; for (let x = c.x0; x < c.x1 - 0.05; x += 1.2) for (let z = c.z0; z < c.z1 - 0.05; z += 0.6) B.sbox(pave, x + 0.004, -0.1, z + 0.004, Math.min(c.x1, x + 1.2) - 0.004, 0.03, Math.min(c.z1, z + 0.6) - 0.004, hero ? 0.002 : 0); // large-format court paving
    B.sbox(k.slabMat === 'wall' ? wallKey : 'slab', p.x0, p.y, p.z0, p.x1, p.y + 0.2, p.z1, hero ? 0.004 : 0); B.sbox(wallKey, M.wallX - 0.15, -0.3, p.z0, M.wallX + 0.15, p.y, p.z1, hero ? 0.006 : 0);
    if (hero) B.box('g:light', p.x0 + 0.2, p.y - 0.012, (p.z0 + p.z1) / 2 - 0.01, p.x1 - 0.2, p.y, (p.z0 + p.z1) / 2 + 0.01); }
  for (const r of E.pools || []) { const k0 = 0.15; B.box('g:stone-basalt', r.x0, -0.45, r.z0, r.x1, -0.3, r.z1); // a dark basin, a basalt coping flush with the lawn, water 6 cm below it
    for (const [x0, z0, x1, z1] of [[r.x0 - k0, r.z0 - k0, r.x1 + k0, r.z0], [r.x0 - k0, r.z1, r.x1 + k0, r.z1 + k0], [r.x0 - k0, r.z0, r.x0, r.z1], [r.x1, r.z0, r.x1 + k0, r.z1]]) B.sbox('g:stone-basalt', x0, -0.45, z0, x1, 0.03, z1, hero ? 0.003 : 0);
    B.quad('water', [r.x0, -0.06, r.z1], [r.x1, -0.06, r.z1], [r.x1, -0.06, r.z0], [r.x0, -0.06, r.z0], [[0, 0], [1, 0], [1, 1], [0, 1]]); }
  if (E.arc) { const A = E.arc, nseg = 28; for (let i = 0; i < nseg; i++) { const a = A.a0 + (A.a1 - A.a0) * (i + 0.5) / nseg, da = (A.a1 - A.a0) / nseg;
      const dir = [A.t[0] * A.side * Math.cos(a) + A.n[0] * Math.sin(a), A.t[1] * A.side * Math.cos(a) + A.n[1] * Math.sin(a)], p = [A.c[0] + dir[0] * A.r, A.c[1] + dir[1] * A.r], tg = [-dir[1], dir[0]], g = gr(...p);
      B.setVolume({ x: p[0], y: g, z: p[1], rot: Math.atan2(-tg[1], tg[0]) }); B.box(wallKey, -A.r * da / 2 - 0.01, -0.3, -0.15, A.r * da / 2 + 0.01, A.h, 0.15); }
    B.setIdentity(); }
  if (E.approach === 'water') { const r = E.path[0], alongZ = r.z1 - r.z0 > r.x1 - r.x0, len = Math.min(alongZ ? r.z1 - r.z0 : r.x1 - r.x0, 12), W = 1.8;
    for (const s2 of [-1, 1]) { let x0, x1, z0, z1; if (alongZ) { x0 = s2 < 0 ? r.x0 - W : r.x1; x1 = x0 + W; z0 = E.normal[2] < 0 ? r.z1 - len : r.z0; z1 = z0 + len; } else { z0 = s2 < 0 ? r.z0 - W : r.z1; z1 = z0 + W; x0 = E.normal[0] < 0 ? r.x1 - len : r.x0; x1 = x0 + len; }
      B.box('g:stone-basalt', x0, -0.3, z0, x1, -0.05, z1); B.quad('water', [x0, -0.02, z1], [x1, -0.02, z1], [x1, -0.02, z0], [x0, -0.02, z0], [[0, 0], [1, 0], [1, 1], [0, 1]]); } }
}
function faceFrameLocal(v, f) { const w = v.w, d = v.d;
  if (f === 'front') return { O: [-w / 2, 0, d / 2], U: [1, 0, 0], N: [0, 0, 1], len: w };
  if (f === 'back') return { O: [w / 2, 0, -d / 2], U: [-1, 0, 0], N: [0, 0, -1], len: w };
  if (f === 'right') return { O: [w / 2, 0, d / 2], U: [0, 0, -1], N: [1, 0, 0], len: d };
  return { O: [-w / 2, 0, -d / 2], U: [0, 0, 1], N: [-1, 0, 0], len: d }; }
function lp(F, v, u, d) { const x = F.O[0] + F.U[0] * u + F.N[0] * d, z = F.O[2] + F.U[2] * u + F.N[2] * d, c = Math.cos(v.rot || 0), s = Math.sin(v.rot || 0); return [v.x + c * x + s * z, v.z - s * x + c * z]; }
