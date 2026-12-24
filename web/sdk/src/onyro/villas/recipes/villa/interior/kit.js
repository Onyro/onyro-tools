// The interior kit. A House collects named parts (one mesh each: kitchen.island.top), movables (doors and drawers with a
// pivot and a travel), named light emitters, placeholders and hero views. A Room gives builders wall frames (u along the
// wall left to right seen from inside, d into the room, y up from the finished floor) and the free spans of each wall.
// Every solid is an sbox: bevelled 1-5 mm with normals blended across the bevel.
import { fam, basinTap, basin, tub, toilet, showerHead, kitchenSink } from './fixtures.js';
import { Buckets } from '../lib/geo.js';
import { toHouse, faceFrame, facePoint } from '../lib/plan.js';
import { CATALOG } from '../../../shaders/materials.js';

export const SLOT_KINDS = ['shop-display', 'counter', 'rack', 'meeting-table', 'screen', 'locker', 'breakout-sofa', 'reception-desk', 'artwork', 'sofa', 'armchair', 'lounge-chair', 'ottoman', 'coffee-table', 'side-table', 'console', 'dining-table', 'dining-chair', 'bar-stool', 'desk', 'office-chair', 'bed', 'bedside', 'dresser', 'rug', 'floor-lamp', 'table-lamp', 'pendant', 'chandelier', 'wall-light', 'wall-art', 'mirror-free', 'sculpture', 'vase', 'bowl', 'books', 'tableware', 'cushion', 'throw', 'bedding', 'towel', 'toiletries', 'plant-floor', 'plant-table', 'plant-hanging', 'flowers', 'candle', 'tray', 'clock', 'tv', 'speaker', 'appliance-free', 'bike', 'fitness', 'pool-lounger', 'vehicle'];

export class House {
  constructor(plan, k, style, R, lampOf) { Object.assign(this, { plan, k, style, R, lampOf }); this.parts = new Map(); this.movables = []; this.lights = []; this.slots = []; this.views = []; this.cells = []; this.n = {}; }
  part(rid, name, mat, v, opt) { opt = opt || {};
    const key = `${rid}.${name}`; let e = this.parts.get(key);
    if (!e) { const B = new Buckets(); B.setVolume(v); e = { B, mat, rid, name: key, fixed: opt.movable ? false : true, emissive: !!opt.emissive, group: opt.group || null }; this.parts.set(key, e); }
    return e.B;
  }
  count(key) { this.n[key] = (this.n[key] || 0) + 1; return this.n[key]; }
}

export class Room {
  constructor(H, room, rid) {
    Object.assign(this, { H, room, rid, k: H.k, S: H.style, R: H.R.named('room' + room.id) });
    { const F = fam(this); if (!H._famSet) { H._famSet = true; H.style.tap = F.finish; H.fixtures = { family: H.fixtureFamily, ...F }; } } // the house's fixture family sets every tap finish
    this.v = H.plan.volumes[room.vol]; this.y = room.y; this.h = room.h; this.L = H.lampOf(H.plan, room);
    const r = room; this.w = r.x1 - r.x0; this.d = r.z1 - r.z0;
    this.F = { back: { o: [r.x0, r.z0], u: [1, 0], n: [0, 1], len: this.w, side: 'back' }, front: { o: [r.x1, r.z1], u: [-1, 0], n: [0, -1], len: this.w, side: 'front' },
      left: { o: [r.x0, r.z1], u: [0, -1], n: [1, 0], len: this.d, side: 'left' }, right: { o: [r.x1, r.z0], u: [0, 1], n: [-1, 0], len: this.d, side: 'right' } };
  }
  at(f, u, d) { return [f.o[0] + f.u[0] * u + f.n[0] * d, f.o[1] + f.u[1] * u + f.n[1] * d]; }
  P(f, u, y, d) { const [x, z] = this.at(f, u, d); return [x, this.y + y, z]; }
  p(name, mat, opt) { return this.H.part(this.rid, name, mat, this.v, opt); }
  // an instanced box in a wall frame (repeated furniture: desks, monitors, lockers):
  ibox(name, mat, f, u0, y0, d0, u1, y1, d1) { const a = this.at(f, u0, d0), b = this.at(f, u1, d1), x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), z0 = Math.min(a[1], b[1]), z1 = Math.max(a[1], b[1]); if (x1 - x0 < 1e-4 || y1 - y0 < 1e-4 || z1 - z0 < 1e-4) return;
    const v = this.v, c = Math.cos(v.rot || 0), sn = Math.sin(v.rot || 0), sx = x1 - x0, sy = y1 - y0, sz = z1 - z0, P = toHouse(v, [(x0 + x1) / 2, this.y + (y0 + y1) / 2, (z0 + z1) / 2]);
    const K = (this.H.kit ??= new Map()); let e = K.get(mat); if (!e) { e = []; K.set(mat, e); } e.push(c * sx, 0, -sn * sx, 0, 0, sy, 0, 0, sn * sz, 0, c * sz, 0, P[0], P[1], P[2], 1);
    const Q = [[x0, z0], [x1, z1]].map(([x, z]) => toHouse(v, [x, this.y, z])); (this.H.kitBoxes ??= []).push({ rid: this.rid, local: name, name: `${this.rid}.${name}`, b: { x0: Math.min(Q[0][0], Q[1][0]), x1: Math.max(Q[0][0], Q[1][0]), y0: P[1] - sy / 2, y1: P[1] + sy / 2, z0: Math.min(Q[0][2], Q[1][2]), z1: Math.max(Q[0][2], Q[1][2]) } }); }
  // a bevelled box in a wall frame
  box(name, mat, f, u0, y0, d0, u1, y1, d1, bv = 0.002, opt) {
    const a = this.at(f, u0, d0), b = this.at(f, u1, d1); if (Math.abs(u1 - u0) < 1e-4 || y1 - y0 < 1e-4 || Math.abs(d1 - d0) < 1e-4) return;
    this.p(name, mat, opt).sbox('p', Math.min(a[0], b[0]), this.y + y0, Math.min(a[1], b[1]), Math.max(a[0], b[0]), this.y + y1, Math.max(a[1], b[1]), bv, this.L);
  }
  // a box in room coordinates (x, z absolute in the volume)
  boxXZ(name, mat, x0, y0, z0, x1, y1, z1, bv = 0.002, opt) { this.p(name, mat, opt).sbox('p', x0, this.y + y0, z0, x1, this.y + y1, z1, bv, this.L); }
  tube(name, mat, f, pts, r, opt) { this.p(name, mat, opt).tube(name, pts.map(([u, y, d]) => this.P(f, u, y, d)), r, 12, this.L); }
  cyl(name, mat, f, u, d, r, y0, y1, opt, n = 18) { const [x, z] = this.at(f, u, d); this.p(name, mat, opt).cyl(name, x, z, r, this.y + y0, this.y + y1, n, this.L); }
  rbox(name, mat, f, u, d, w, dd, r, y0, y1, opt) { const [x, z] = this.at(f, u, d), along = Math.abs(f.u[0]) > 0.5; this.p(name, mat, opt).rbox(name, x, z, along ? w : dd, along ? dd : w, r, this.y + y0, this.y + y1, this.L); }
  bowl(name, mat, f, u, d, w, dd, r, y0, y1, t, depth, opt) { const [x, z] = this.at(f, u, d), along = Math.abs(f.u[0]) > 0.5; this.p(name, mat, opt).bowl(name, x, z, along ? w : dd, along ? dd : w, r, this.y + y0, this.y + y1, t, depth, this.L); }
  // a light: one record for lights.json and the glowing part of its fitting in the room's emissive part for its switch group
  light(o) {
    const id = `${this.rid}.${o.kind.replace(/ /g, '-')}.${this.H.count(this.rid + o.kind)}`, group = o.group || `${this.rid}.ambient`;
    const pos = toHouse(this.v, o.pos), dir = o.dir ? rotDir(this.v, o.dir) : [0, -1, 0];
    const rec = { id, room: this.rid, kind: o.kind, position: pos.map(r3), direction: dir.map(r3), shape: o.shape || { type: 'point' }, kelvin: o.kelvin || this.S.kelvin || 2700, group, part: `${this.rid}.${group.split('.').pop()}.emit` };
    if (o.candela) rec.candela = o.candela; else rec.lumens = o.lumens || 600;
    this.H.lights.push(rec); return this.p(`${group.split('.').pop()}.emit`, 'light', { emissive: true, group });
  }
  // a placeholder for the Library planner
  slot(kind, o) {
    if (!SLOT_KINDS.includes(kind) && !o.dressing) throw new Error('slot kind ' + kind);
    const id = `${this.rid}.${kind}.${this.H.count(this.rid + kind)}`, f = o.f || this.F.back, p = o.xyz ? [...o.xyz] : this.P(f, o.at[0], o.at[1], o.at[2]), drop = o.anchor === 'ceiling' ? +(this.y + this.h - 0.004 - p[1]).toFixed(3) : 0;
    if (o.anchor === 'ceiling') p[1] = this.y + this.h - 0.004;   /* a ceiling fill's TOP is placed on the ceiling's underside (the quad at h - 4 mm), not where its drop would end; `drop` is how far the piece hangs, its size's height */
    const face = o.facing && typeof o.facing === 'string' ? o.facing : o.faceDir ? rotDir(this.v, [o.faceDir[0], 0, o.faceDir[1]]).map(r3) : rotDir(this.v, [f.n[0], 0, f.n[1]]).map(r3);
    const rec = { id, room: this.rid, slot: kind, anchor: o.anchor || 'floor', position: toHouse(this.v, p).map(r3), facing: face, size: o.size, clearance: o.clearance ?? 0.6, words: o.words, group: o.group || null, movable: true };
    if (o.dressing) rec.dressing = o.dressing;
    this.H.slots.push(rec); return id;
  }
  view(name, eye, look, fov = 62, words = '') { this.H.views.push({ id: `${this.rid}.${name}`, room: this.rid, name, position: toHouse(this.v, eye).map(r3), target: toHouse(this.v, look).map(r3), fov, words }); }
  // movable parts: drawers slide along d, doors swing about a vertical hinge; their geometry is built at rest
  movable(kind, name, mat, build, o) { const B = new Buckets(); B.setVolume(this.v); build(B); this.H.movables.push({ id: `${this.rid}.${name}`, room: this.rid, kind, mat, B, pivot: toHouse(this.v, o.pivot).map(r3), axis: o.axis ? rotDir(this.v, o.axis) : [0, 1, 0], dir: o.dir ? rotDir(this.v, o.dir) : null, travel: o.travel }); }
  // free spans of one wall (where joinery can stand): minus doors, minus glazing below `maxSill`; null when the side is open or glazed
  spans(side, maxSill = 1.0) {
    const r = this.room, P = this.H.plan, f = this.F[side], blocked = [];
    const coord = side === 'back' ? r.z0 : side === 'front' ? r.z1 : side === 'left' ? r.x0 : r.x1, along = side === 'back' || side === 'front';
    const toU = (x, z) => along ? (side === 'back' ? x - r.x0 : r.x1 - x) : (side === 'right' ? z - r.z0 : r.z1 - z);
    let hasWall = false;
    for (const w of P.walls.filter(w => w.vol === r.vol && w.st === r.st)) {
      const horiz = Math.abs(w.z1 - w.z0) < 1e-3; if (horiz !== along) continue;
      const c = horiz ? w.z0 : w.x0; if (Math.abs(c - coord) > 0.2) continue;
      const a = horiz ? Math.max(w.x0, r.x0) : Math.max(w.z0, r.z0), b = horiz ? Math.min(w.x1, r.x1) : Math.min(w.z1, r.z1); if (b - a < 0.5) continue;
      hasWall = true; for (const dd of w.doors) { const p0 = (horiz ? w.x0 : w.z0) + dd.at - dd.w / 2 - 0.15, p1 = p0 + dd.w + 0.3; const u0 = toU(horiz ? p0 : coord, horiz ? coord : p0), u1 = toU(horiz ? p1 : coord, horiz ? coord : p1); blocked.push([Math.min(u0, u1), Math.max(u0, u1)]); }
    }
    const v = this.v, face = side; const ext = Math.abs(coord - ({ back: -v.d / 2 + v.t.back, front: v.d / 2 - v.t.front, left: -v.w / 2 + v.t.left, right: v.w / 2 - v.t.right })[side]) < 0.25;
    if (ext) { if (['glass', 'frame', 'open'].includes(v.faces[face])) return null; hasWall = true;
      for (const o of P.openings.filter(o => o.vol === v.id && o.face === face && o.v0 - r.y < maxSill + 0.05 && o.v1 > r.y)) { const F = faceFrame(v, face), a = facePoint(F, o.u0, 0, 0), b = facePoint(F, o.u1, 0, 0), u0 = toU(a[0], a[2]), u1 = toU(b[0], b[2]); blocked.push([Math.min(u0, u1) - 0.05, Math.max(u0, u1) + 0.05]); } }
    if (!hasWall) return null;
    blocked.sort((a, b) => a[0] - b[0]); const free = []; let s = 0.02;
    for (const [a, b] of blocked) { if (a > s + 0.3) free.push([s, Math.min(a, f.len - 0.02)]); s = Math.max(s, b); }
    if (f.len - 0.02 > s + 0.3) free.push([s, f.len - 0.02]);
    return free.filter(([a, b]) => b - a > 0.3);
  }
  longest(side, maxSill) { const sp = this.spans(side, maxSill); if (!sp || !sp.length) return null; return sp.reduce((m, s) => (s[1] - s[0] > m[1] - m[0] ? s : m)); }
}
const r3 = x => +x.toFixed(3);
function rotDir(v, d) { const c = Math.cos(v.rot), s = Math.sin(v.rot); return [c * d[0] + s * d[2], d[1], -s * d[0] + c * d[2]]; }

// ---------- joinery ----------
// one run of base units along a wall frame from u0 to u1: plinth (recessed, optional LED), carcass, fronts with 3 mm gaps as
// movables (drawers slide, doors swing), handles by style, worktop with thickness, edge, cut-outs, splashback
export function baseRun(R, f, u0, u1, o = {}) {
  const S = R.S, D = o.depth ?? 0.6, H = 0.9, tk = o.top ?? (S.name === 'minimal' ? 0.02 : 0.03), plinth = 0.1, n = Math.max(1, Math.round((u1 - u0) / (o.module ?? 0.6))), mw = (u1 - u0) / n, jm = o.joinery || S.joinery, gap = 0.0015;
  R.box('run.plinth', 'dark', f, u0, 0, 0.02, u1, plinth, D - 0.07, 0.002);
  if (o.plinthLight ?? true) { R.light({ kind: 'LED in joinery', pos: R.P(f, (u0 + u1) / 2, 0.01, D - 0.065), dir: [0, -1, 0], shape: { type: 'line', length: +(u1 - u0).toFixed(2) }, lumens: Math.round(150 * (u1 - u0)), kelvin: 2700, group: `${R.rid}.accent` });
    R.box('accent.emit', 'light', f, u0 + 0.02, 0.004, D - 0.075, u1 - 0.02, 0.012, D - 0.068, 0.001, { emissive: true, group: `${R.rid}.accent` }); }
  R.box('run.carcass', 'cabinet', f, u0, plinth, 0, u1, H - tk, D - 0.02, 0.002);
  const roles = o.roles || {};
  for (let i = 0; i < n; i++) {
    const a = u0 + i * mw, b = a + mw, role = roles[i] || 'doors', y0 = plinth + gap, y1 = H - tk - (S.handles === 'handleless' ? 0.035 : 0.004);
    if (role === 'dishwasher' || role === 'oven-under') { front(R, f, a, b, y0, y1, D, jm, `run.${role}.${i}`, 'door-down'); continue; }
    if (role === 'drawers' || role === 'hob') { const hs = role === 'hob' ? [0.28, 0.24, 0.24] : [0.2, 0.25, 0.31]; let y = y0; hs.forEach((hh, j) => { const yt = j === hs.length - 1 ? y1 : y + hh - gap; front(R, f, a, b, y, yt, D, jm, `run.drawer.${i}.${j}`, 'drawer'); y = yt + gap * 2; }); continue; }
    if (mw > 0.7) { front(R, f, a, (a + b) / 2, y0, y1, D, jm, `run.door.${i}.l`, 'door-left'); front(R, f, (a + b) / 2, b, y0, y1, D, jm, `run.door.${i}.r`, 'door-right'); }
    else front(R, f, a, b, y0, y1, D, jm, `run.door.${i}`, i % 2 ? 'door-right' : 'door-left');
  }
  if (S.handles === 'handleless') R.box('run.jgroove', 'metalInt', f, u0, H - tk - 0.034, D - 0.035, u1, H - tk - 0.004, D - 0.018, 0.001);
  // worktop: one slab with a sink cut-out and a flush hob
  const top = o.worktop || S.worktop, cut = o.sink != null ? [u0 + o.sink * mw + 0.06, u0 + (o.sink + 1) * mw - 0.06] : null;
  const wt = R.p('run.worktop', top);
  if (cut) { const a = R.at(f, cut[0], 0.1), b = R.at(f, cut[1], 0.5); const ow = R.at(f, u0 - 0.005, 0), ob = R.at(f, u1 + 0.005, D + 0.02);
    const old = wt.lamp; wt.lamp = R.L; wt.boxHole('run.worktop', Math.min(ow[0], ob[0]), R.y + H - tk, Math.min(ow[1], ob[1]), Math.max(ow[0], ob[0]), R.y + H, Math.max(ow[1], ob[1]), { x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), z0: Math.min(a[1], b[1]), z1: Math.max(a[1], b[1]) }); wt.lamp = old;
    kitchenSink(R, f, cut[0], cut[1], H, tk, o.tap ? { ...fam(R), finish: o.tap } : fam(R));
    if (R.k.boilingTap !== false) { const u = cut[1] + 0.06; R.cyl('run.boiling-tap', o.tap || S.tap, f, u, 0.06, 0.018, H, H + 0.25); R.tube('run.boiling-tap', o.tap || S.tap, f, [[u, H + 0.24, 0.06], [u, H + 0.3, 0.1], [u, H + 0.28, 0.2]], 0.01); } }
  else R.box('run.worktop', top, f, u0 - 0.005, H - tk, 0, u1 + 0.005, H, D + 0.02, 0.003);
  const lux = S.name !== 'minimal';
  if (lux) R.box('run.worktop.apron', top, f, u0 - 0.005, H - 0.06, D + 0.002, u1 + 0.005, H - tk + 0.001, D + 0.02, 0.003); // mitred thick edge
  if (cut) for (let i = 0; i < 6; i++) { const g = cut[1] + 0.12 + i * 0.035; if (g > u1 - 0.05) break; R.box('run.worktop.drainer', 'dark', f, g, H + 0.0002, 0.12, g + 0.008, H + 0.0008, 0.48, 0.0002); }
  if (o.splash !== false && lux && (o.splashTop ?? 1.5) > H + 0.4) { R.box('run.ledge', top, f, u0, H + 0.26, 0, u1, H + 0.29, 0.1, 0.002);
    R.box('task.emit', 'light', f, u0 + 0.03, H + 0.255, 0.07, u1 - 0.03, H + 0.26, 0.09, 0.001, { emissive: true, group: `${R.rid}.task` });
    R.light({ kind: 'LED in joinery', pos: R.P(f, (u0 + u1) / 2, H + 0.255, 0.08), dir: [0, -1, 0], shape: { type: 'line', length: +(u1 - u0 - 0.06).toFixed(2) }, lumens: Math.round(250 * (u1 - u0)), kelvin: 3000, group: `${R.rid}.task` }); }
  if (o.hob != null) { const a = u0 + o.hob * mw + 0.04, b = a + Math.min(0.78, mw * (o.hobW ?? 1.3)) - 0.08; R.box('run.hob', 'dark', f, a, H - 0.002, 0.06, b, H + 0.004, 0.58, 0.002);
    for (const [cu, cd] of [[0.25, 0.2], [0.75, 0.2], [0.25, 0.42], [0.75, 0.42]]) R.cyl('run.hob.zones', 'metalInt', f, a + (b - a) * cu, 0.06 + cd, 0.085, H + 0.004, H + 0.0045, null, 28); }
  // splashback between worktop and wall units (or to ceiling): slab, zellige or fluted glass
  if (o.splash !== false) { const s = o.splashKind || S.splash, mat = s === 'zellige' ? 'tile-zellige' : s === 'fluted-glass' ? 'glass-reeded' : top, top2 = o.splashTop ?? 1.5;
    R.box('run.splash', mat, f, u0, H + 0.001, 0, u1, top2, 0.012, 0.0015); }
}
// one front (door or drawer) as a movable with its handle; kind: drawer | door-left | door-right | door-down
export function front(R, f, a, b, y0, y1, D, mat, name, kind) {
  const S = R.S, g = 0.0015, t = 0.019, d0 = D - 0.02, d1 = D - 0.001, hm = S.metal, handle = S.handles;
  const build = B => { const s = (x0, yy0, z0, x1, yy1, z1, bv, m) => { const p = R.at(f, x0, z0), q = R.at(f, x1, z1); B.sbox(m, Math.min(p[0], q[0]), R.y + yy0, Math.min(p[1], q[1]), Math.max(p[0], q[0]), R.y + yy1, Math.max(p[1], q[1]), bv, R.L); };
    s(a + g, y0, d0, b - g, y1, d1, 0.0015, 'front');
    if (kind === 'drawer') { s(a + 0.03, y0 + 0.02, 0.05, a + 0.045, y1 - 0.04, d0, 0.001, 'box'); s(b - 0.045, y0 + 0.02, 0.05, b - 0.03, y1 - 0.04, d0, 0.001, 'box'); s(a + 0.03, y0 + 0.02, 0.05, b - 0.03, y0 + 0.035, d0, 0.001, 'box'); s(a + 0.03, y0 + 0.02, 0.05, b - 0.03, y1 - 0.04, 0.065, 0.001, 'box'); }
    if (handle === 'bar') { const m = (a + b) / 2, hy = kind === 'drawer' ? (y0 + y1) / 2 + (y1 - y0) * 0.25 : kind === 'door-down' ? y1 - 0.05 : y1 - 0.12, hu = kind === 'door-left' ? b - 0.05 : kind === 'door-right' ? a + 0.05 : m;
      if (kind === 'drawer' || kind === 'door-down') { const L = Math.min(0.4, (b - a) * 0.6); B.tube('handle', [R.P(f, m - L / 2, hy, d1), R.P(f, m - L / 2, hy, d1 + 0.03), R.P(f, m + L / 2, hy, d1 + 0.03), R.P(f, m + L / 2, hy, d1)], 0.006, 10, R.L, true); }
      else { const L = 0.32; B.tube('handle', [R.P(f, hu, hy - L / 2, d1), R.P(f, hu, hy - L / 2, d1 + 0.03), R.P(f, hu, hy + L / 2, d1 + 0.03), R.P(f, hu, hy + L / 2, d1)], 0.006, 10, R.L, true); } }
    if (handle === 'knob') { const hu = kind === 'door-left' ? b - 0.05 : kind === 'door-right' ? a + 0.05 : (a + b) / 2, hy = kind === 'drawer' ? (y0 + y1) / 2 : y1 - 0.1, [x, z] = R.at(f, hu, d1); B.tube('handle', [[x, R.y + hy, z], R.P(f, hu, hy, d1 + 0.025), R.P(f, hu, hy, d1 + 0.03)], 0.012, 12, R.L, true); }
  };
  const hingeU = kind === 'door-left' ? a : kind === 'door-right' ? b : null;
  R.movable(kind === 'drawer' ? 'drawer' : 'door', name, { front: mat, box: 'cabinet', handle: hm }, build,
    kind === 'drawer' ? { pivot: R.P(f, (a + b) / 2, (y0 + y1) / 2, d1), dir: [f.n[0], 0, f.n[1]], travel: 0.45 }
    : kind === 'door-down' ? { pivot: R.P(f, (a + b) / 2, y0, d1), axis: [f.u[0], 0, f.u[1]], travel: -Math.PI / 2 }
    : { pivot: R.P(f, hingeU, y0, d1), axis: [0, 1, 0], travel: (kind === 'door-left' ? -1 : 1) * (Math.abs(f.u[0]) > 0.5 ? f.u[0] : f.u[1]) * Math.PI * 0.55 });
}
// tall units: fridge (integrated panel), oven stack, larder
export function tallBank(R, f, u0, u1, o = {}) {
  const S = R.S, D = 0.6, top = Math.min(R.h - 0.02, 2.4), n = Math.max(1, Math.round((u1 - u0) / 0.6)), mw = (u1 - u0) / n, jm = S.joineryTall || S.joinery;
  R.box('tall.carcass', 'cabinet', f, u0, 0, 0, u1, top, D - 0.02, 0.002);
  for (let i = 0; i < n; i++) { const a = u0 + i * mw, b = a + mw, role = (o.roles || ['fridge', 'oven', 'larder'])[i % 3];
    if (role === 'oven') { front(R, f, a, b, 0.12, 0.84, D, jm, `tall.oven.${i}.lower`, 'drawer'); for (const [y0, y1] of [[0.86, 1.46], [1.48, 1.92]]) { R.box('tall.ovens', 'dark', f, a + 0.012, y0, D - 0.02, b - 0.012, y1, D + 0.006, 0.003); R.box('tall.ovens.trim', 'metalInt', f, a + 0.012, y1 - 0.06, D + 0.006, b - 0.012, y1 - 0.004, D + 0.008, 0.001); R.box('task.emit', 'light', f, a + 0.05, y1 - 0.04, D + 0.0081, a + 0.16, y1 - 0.03, D + 0.0085, 0.0003, { emissive: true, group: `${R.rid}.task` }); R.tube('tall.ovens.handle', 'metalInt', f, [[a + 0.08, y1 - 0.09, D + 0.008], [a + 0.08, y1 - 0.09, D + 0.04], [b - 0.08, y1 - 0.09, D + 0.04], [b - 0.08, y1 - 0.09, D + 0.008]], 0.007); }
      front(R, f, a, b, 1.94, top - 0.004, D, jm, `tall.oven.${i}.upper`, 'door-down'); }
    else front(R, f, a, b, 0.12, top - 0.004, D, jm, `tall.${role}.${i}`, i % 2 ? 'door-right' : 'door-left');
  }
  R.box('tall.plinth', 'dark', f, u0, 0, 0.02, u1, 0.115, D - 0.07, 0.002);
  if (R.h - top > 0.08) { R.box('tall.bulkhead', jm, f, u0, top + 0.003, D - 0.04, u1, R.h - 0.004, D - 0.001, 0.0015); R.box('tall.bulkhead.gap', 'dark', f, u0, top, D - 0.06, u1, top + 0.003, D - 0.02, 0.0005); }
}
export function wallUnits(R, f, u0, u1, o = {}) {
  const S = R.S, n = Math.max(1, Math.round((u1 - u0) / 0.6)), mw = (u1 - u0) / n, y0 = 1.5, y1 = Math.min(R.h - 0.05, 2.3), jm = S.joinery;
  if (o.open || R.k.openShelves) { for (const y of [1.55, 1.95]) { R.box('shelf.board', jm === 'lacquer-matte' ? 'oak-white-rift' : jm, f, u0, y, 0, u1, y + 0.04, 0.3, 0.003); R.box('accent.emit', 'light', f, u0 + 0.02, y - 0.002, 0.26, u1 - 0.02, y, 0.275, 0.001, { emissive: true, group: `${R.rid}.accent` }); }
    R.light({ kind: 'LED in joinery', pos: R.P(f, (u0 + u1) / 2, 1.55, 0.26), shape: { type: 'line', length: +(u1 - u0).toFixed(2) }, lumens: Math.round(300 * (u1 - u0)), group: `${R.rid}.accent` });
    for (let i = 0; i < n; i++) R.slot('vase', { dressing: 'shelf.dressing', f, at: [u0 + (i + 0.5) * mw, 1.59, 0.15], anchor: 'shelf', size: [[0.1, mw * 0.8], [0.1, 0.25], [0.1, 0.35]], words: 'ceramic vessels, books, small objects', group: `${R.rid}.shelf.dressing`, clearance: 0 });
    return; }
  R.box('wall.carcass', 'cabinet', f, u0, y0, 0, u1, y1, 0.33, 0.002);
  for (let i = 0; i < n; i++) front(R, f, u0 + i * mw, u0 + (i + 1) * mw, y0 + 0.002, y1 - 0.002, 0.35, jm, `wall.door.${i}`, i % 2 ? 'door-right' : 'door-left');
  R.box('task.emit', 'light', f, u0 + 0.03, y0 - 0.004, 0.24, u1 - 0.03, y0, 0.29, 0.001, { emissive: true, group: `${R.rid}.task` });
  R.light({ kind: 'LED in joinery', pos: R.P(f, (u0 + u1) / 2, y0 - 0.004, 0.27), shape: { type: 'line', length: +(u1 - u0).toFixed(2) }, lumens: Math.round(400 * (u1 - u0)), kelvin: 3000, group: `${R.rid}.task` });
}
// island: carcass with fronts on the working side, seating overhang, waterfall ends or a monolith or a cantilever
export function island(R, cu, cd, L, W, o = {}) {
  const S = R.S, f = R.F.back, H = 0.92, type = o.type || S.islandType, top = S.island, tk = type === 'monolith' ? 0.06 : 0.04, seat = type === 'seating' || type === 'waterfall' || type === 'cantilever' ? 0.32 : 0.05;
  const a = cu - L / 2, b = cu + L / 2, d0 = cd, d1 = cd + W;
  R.box('island.plinth', 'dark', f, a + 0.08, 0, d0 + 0.07, b - 0.08, 0.1, d1 - 0.07, 0.002);
  R.box('island.carcass', 'cabinet', f, a + 0.05, 0.1, d0 + 0.02, b - 0.05, H - tk, d1, 0.002);
  const n = Math.max(2, Math.round((L - 0.1) / 0.6)), mw = (L - 0.1) / n;
  const fb = { o: R.at(f, b - 0.05, d0 + 0.02 + 0.6), u: [-f.u[0], -f.u[1]], n: [-f.n[0], -f.n[1]] }; // facing the run
  for (let i = 0; i < n; i++) { const fa = i * mw, fb2 = fa + mw; let y = 0.1015; for (const [j, hh] of [[0, 0.24], [1, 0.25], [2, 0.29]]) { const yt = j === 2 ? H - tk - 0.035 * (S.handles === 'handleless' ? 1 : 0) - 0.004 : y + hh - 0.003; front(R, fb, fa, fb2, y, yt, 0.6, S.joinery, `island.drawer.${i}.${j}`, 'drawer'); y = yt + 0.003; } }
  const ext = type === 'cantilever' ? 0.6 : 0;
  R.box('island.top', top, f, a - 0.03, H - tk, d0 - 0.02, b + 0.03 + ext, H, d1 + seat, 0.004);
  if (type === 'waterfall' || type === 'monolith') { R.box('island.top', top, f, a - 0.03, 0, d0 - 0.02, a + tk - 0.03, H - tk, d1 + seat, 0.004); R.box('island.top', top, f, b + 0.03 - tk, 0, d0 - 0.02, b + 0.03, H - tk, d1 + seat, 0.004); }
  if (type === 'monolith') R.box('island.top', top, f, a, 0.1, d1 - 0.02, b, H - tk, d1 + seat, 0.003);
  if (o.hob) { R.box('island.hob', 'dark', f, cu - 0.4, H - 0.002, d0 + 0.08, cu + 0.4, H + 0.004, d0 + 0.6, 0.002); for (const [du, dd] of [[-0.2, 0.2], [0.2, 0.2], [-0.2, 0.45], [0.2, 0.45]]) R.cyl('island.hob.zones', 'metalInt', f, cu + du, d0 + 0.08 + dd, 0.085, H + 0.004, H + 0.0045, null, 28); }
  if (o.sink) { const su = o.hob ? Math.max(a + 0.45, cu - L / 2 + 0.55) : cu; R.box('island.sink', 'metalInt', f, su - 0.3, H - 0.18, d0 + 0.12, su + 0.3, H + 0.002, d0 + 0.52, 0.004); R.tube('island.tap', 'metalInt', f, [[su, H, d0 + 0.1], [su, H + 0.3, d0 + 0.1], [su, H + 0.3, d0 + 0.28]], 0.012); } // an island sink (a kitchen with no wall run)
  if (S.extractor === 'downdraft') R.box('island.downdraft', 'dark', f, cu - 0.4, H, d0 + 0.08, cu + 0.4, H + 0.004, d0 + 0.13, 0.001);
  for (let i = 0; i < Math.max(2, Math.floor(L / 0.6)); i++) R.slot('bar-stool', { f, at: [a + 0.3 + i * 0.6, 0, d1 + seat + 0.25], faceDir: [-f.n[0], -f.n[1]], size: [[0.38, 0.48], [0.4, 0.5], [0.65, 0.78]], words: S.name === 'minimal' ? 'slim counter stool, oak and linen' : 'counter stool, leather and brass', group: `${R.rid}.island.seating`, clearance: 0.5 });
  R.slot('bowl', { dressing: 'island.dressing', f, at: [cu, H, (d0 + d1) / 2], anchor: 'worktop', size: [[0.25, 0.45], [0.25, 0.45], [0.08, 0.2]], words: 'fruit bowl, a vase of branches, a tray', group: `${R.rid}.island.dressing`, clearance: 0 });
  for (let i = 0; i < 2; i++) R.slot('pendant', { f, at: [cu + (i - 0.5) * L * 0.45, R.h - 0.9, (d0 + d1) / 2], anchor: 'ceiling', size: [[0.25, 0.6], [0.25, 0.6], [0.3, 0.8]], words: 'pendant over the island, glass or metal', group: `${R.rid}.island.lighting`, clearance: 0 });
}
export function tap(R, f, u, d, y, mat, name) { R.cyl(name, mat, f, u, d, 0.022, y, y + 0.06); R.tube(name, mat, f, [[u, y + 0.04, d], [u, y + 0.3, d], [u, y + 0.38, d + 0.06], [u, y + 0.36, d + 0.2], [u, y + 0.3, d + 0.22]], 0.012); R.tube(name, mat, f, [[u + 0.05, y + 0.08, d], [u + 0.05, y + 0.12, d + 0.05]], 0.008); }
export function extractor(R, f, u, type, mat) {
  if (type === 'hood') { R.box('hood', mat, f, u - 0.45, 1.65, 0, u + 0.45, 1.75, 0.5, 0.004); R.box('hood', mat, f, u - 0.16, 1.75, 0, u + 0.16, R.h - 0.002, 0.32, 0.003); R.box('task.emit', 'light', f, u - 0.35, 1.648, 0.2, u + 0.35, 1.652, 0.3, 0.001, { emissive: true, group: `${R.rid}.task` }); }
  if (type === 'ceiling') { R.box('extractor.ceiling', 'metalInt', f, u - 0.45, R.h - 0.03, 0.05, u + 0.45, R.h - 0.002, 0.6, 0.002); R.box('task.emit', 'light', f, u - 0.42, R.h - 0.032, 0.08, u + 0.42, R.h - 0.029, 0.12, 0.001, { emissive: true, group: `${R.rid}.task` }); }
}

// ---------- bathroom fixtures ----------
export function walkInShower(R, f, u0, u1, d1) {
  const S = R.S, wet = S.name === 'minimal' || R.k.wetRoom, tile = S.wallBath, nb = 1.02, nt = 1.32, top = R.h - 0.01;
  // the wet wall: a 10 cm built-out wall with a lit niche the full width of the shower, set 8 cm deep
  slabsWall(R, 'shower.wetwall', tile, f, u0, 0, u1, nb, { t: 0.1 }); slabsWall(R, 'shower.wetwall', tile, f, u0, nt, u1, top, { t: 0.1 });
  slabsWall(R, 'shower.niche', tile, f, u0, nb, u1, nt, { t: 0.02 }); R.box('shower.niche', tile, f, u0, nb - 0.004, 0.02, u1, nb, 0.1, 0.001);
  R.box('accent.emit', 'light', f, u0 + 0.04, nt - 0.012, 0.075, u1 - 0.04, nt - 0.004, 0.09, 0.001, { emissive: true, group: `${R.rid}.accent` });
  R.light({ kind: 'LED in joinery', pos: R.P(f, (u0 + u1) / 2, nt - 0.01, 0.08), dir: [0, -1, 0], shape: { type: 'line', length: +(u1 - u0 - 0.08).toFixed(2) }, lumens: Math.round(220 * (u1 - u0)), kelvin: 2700, group: `${R.rid}.accent` });
  R.slot('toiletries', { dressing: 'bath.dressing', f, at: [u0 + (u1 - u0) * 0.3, nb, 0.06], anchor: 'shelf', size: [[0.1, 0.3], [0.06, 0.08], [0.1, 0.25]], words: 'amber bottles, a sponge', group: `${R.rid}.bath.dressing`, clearance: 0 });
  if (!wet) R.box('shower.tray', S.floorBath, f, u0, 0, 0.1, u1, 0.03, d1, 0.003);
  R.box('shower.drain', 'metalInt', f, u0 + 0.1, wet ? 0.013 : 0.031, 0.13, u1 - 0.1, wet ? 0.016 : 0.034, 0.17, 0.001);
  // a single full-height smoked panel, floor to ceiling, in a slim floor channel
  R.box('shower.screen', 'glass-smoked', f, u1 - 0.01, 0.012, 0.1, u1, top, Math.min(d1 + 0.2, 1.4), 0.002); R.box('shower.screen.channel', S.tap, f, u1 - 0.016, 0.004, 0.1, u1 + 0.006, 0.03, Math.min(d1 + 0.2, 1.4), 0.002);
  const nu = (u0 + u1) / 2; showerHead(R, f, nu, fam(R));
  // concealed valve: three round plates with levers, a hand shower on its hose and holder
  const mu = u0 + 0.22;
  [[mu, 1.12], [mu + 0.14, 1.12], [mu + 0.28, 1.12]].forEach(([u, y], i) => { R.tube('shower.mixer', S.tap, f, [[u, y, 0.1], [u, y, 0.108]], 0.034); R.tube('shower.mixer', S.tap, f, [[u, y, 0.108], [u, y, 0.13]], 0.009); if (i < 2) R.tube('shower.mixer', S.tap, f, [[u, y, 0.13], [u, y + 0.05, 0.13]], 0.006); });
  R.tube('shower.hose', 'dark', f, [[mu + 0.28, 1.12, 0.13], [mu + 0.3, 0.86, 0.2], [mu + 0.36, 0.8, 0.18], [mu + 0.4, 0.95, 0.14], [mu + 0.42, 1.3, 0.12]], 0.007);
  R.tube('shower.handset', S.tap, f, [[mu + 0.42, 1.3, 0.12], [mu + 0.42, 1.52, 0.12]], 0.016);
  for (let i = 0; i < 3; i++) { const dd = 0.35 + i * Math.max(0.25, (d1 - 0.3) / 2), [x, z] = R.at(f, nu - 0.35, dd);
    R.p('downlight.trims', 'metalInt').cyl('dl', x, z, 0.03, R.y + R.h - 0.01, R.y + R.h - 0.004, 16, R.L); R.p('ambient.emit', 'light', { emissive: true, group: `${R.rid}.ambient` }).cyl('dl', x, z, 0.02, R.y + R.h - 0.012, R.y + R.h - 0.009, 16, R.L);
    R.light({ kind: 'downlight', pos: [x, R.y + R.h - 0.015, z], dir: [0, -1, 0], shape: { type: 'spot', inner: 15, outer: 36 }, lumens: 350, kelvin: 3000, group: `${R.rid}.ambient` }); }
}
export function bath(R, f, u, d, type) {
  const S = R.S, mat = S.tub;
  if (type === 'freestanding') { tub(R, f, u, d, fam(R), S); if (0) R.bowl('bath.tub', mat, f, u, d, 1.7, 0.8, 0.36, 0, 0.56, 0.035, 0.44); 
    R.slot('towel', { dressing: 'bath.dressing', f, at: [u - 0.6, 0.56, d], anchor: 'pool edge', size: [[0.3, 0.6], [0.2, 0.4], [0.05, 0.2]], words: 'folded towels, a wooden tray', group: `${R.rid}.bath.dressing`, clearance: 0 }); }
  else { R.box('bath.deck', S.vanityTop, f, u - 0.9, 0, 0, u + 0.9, 0.56, 0.8, 0.004); R.bowl('bath.tub', 'solid-surface', f, u, 0.4, 1.6, 0.7, 0.3, 0.12, 0.565, 0.03, 0.4); tap(R, f, u + 0.6, 0.06, 0.56, S.tap, 'bath.tap'); }
}
export function vanity(R, f, u0, u1, type) {
  const S = R.S, D = 0.5, top = S.vanityTop, yb = 0.45, yt = 0.85, dbl = type === 'double' && u1 - u0 > 1.35;
  if (type === 'stone') R.box('vanity.plinth', top, f, u0, 0, 0, u1, yt - 0.04, D - 0.02, 0.003);
  else { R.box('vanity.carcass', 'cabinet', f, u0, yb, 0, u1, yt - 0.04, D - 0.02, 0.002); front(R, f, u0, (u0 + u1) / 2, yb + 0.002, yt - 0.045, D, S.joinery, 'vanity.drawer.l', 'drawer'); front(R, f, (u0 + u1) / 2, u1, yb + 0.002, yt - 0.045, D, S.joinery, 'vanity.drawer.r', 'drawer'); }
  if (type !== 'stone') { R.box('accent.emit', 'light', f, u0 + 0.05, yb - 0.012, D - 0.14, u1 - 0.05, yb - 0.004, D - 0.12, 0.001, { emissive: true, group: `${R.rid}.accent` });
    R.light({ kind: 'LED in joinery', pos: R.P(f, (u0 + u1) / 2, yb - 0.01, D - 0.13), dir: [0, -1, 0], shape: { type: 'line', length: +(u1 - u0 - 0.1).toFixed(2) }, lumens: Math.round(150 * (u1 - u0)), kelvin: 2700, group: `${R.rid}.accent` }); }
  const basins = dbl ? [u0 + (u1 - u0) * 0.27, u0 + (u1 - u0) * 0.73] : [(u0 + u1) / 2];
  const B = R.p('vanity.top', top), a = R.at(f, u0, 0), b = R.at(f, u1, D + 0.01); B.lamp = R.L;
  B.sbox('vanity.top', Math.min(a[0], b[0]), R.y + yt - 0.04, Math.min(a[1], b[1]), Math.max(a[0], b[0]), R.y + yt, Math.max(a[1], b[1]), 0.003, R.L);
  basins.forEach((bu, i) => { const side = basins.length > 1 ? (i ? 'right' : 'left') : 'centre';
    const FF = fam(R); basin(R, f, bu, 0.27, yt, FF, `vanity.basin.${side}`); basinTap(R, f, bu, 0.05, yt, ['stone-bowl', 'block', 'cylinder'].includes(FF.basin) && FF.tap !== 'tall-tube' ? { ...FF, tap: 'wall-spout' } : FF, `vanity.tap.${side}`);
    const mt = R.S.mirror, mw = Math.min(0.75, (u1 - u0) / basins.length - 0.1);
    if (mt === 'cabinet') R.box(`vanity.mirror.${side}`, 'mirror', f, bu - mw / 2, 1.05, 0, bu + mw / 2, 1.85, 0.13, 0.003);
    else { R.box(`vanity.mirror.${side}`, 'mirror', f, bu - mw / 2, 1.05, 0.03, bu + mw / 2, 1.85, 0.036, 0.002);
      if (mt === 'backlit') { R.box('mirror.emit', 'light', f, bu - mw / 2 + 0.02, 1.07, 0.01, bu + mw / 2 - 0.02, 1.83, 0.028, 0.001, { emissive: true, group: `${R.rid}.mirror` });
        R.light({ kind: 'cove or slot strip', pos: R.P(f, bu, 1.45, 0.02), dir: [0, 0, -1], shape: { type: 'area', size: [+mw.toFixed(2), 0.8] }, lumens: 900, kelvin: 3000, group: `${R.rid}.mirror` }); } }
    R.slot('toiletries', { dressing: 'bath.dressing', f, at: [bu + 0.3, yt, 0.12], anchor: 'worktop', size: [[0.1, 0.3], [0.08, 0.15], [0.1, 0.25]], words: 'soap, a carafe, small bottles', group: `${R.rid}.bath.dressing`, clearance: 0 }); });
}
export function wc(R, f, u, bidet = false) {
  const S = R.S; toilet(R, f, u, fam(R), S);
  if (bidet) { R.rbox('wc.bidet', 'white', f, u + 0.7, 0.18 + 0.27, 0.36, 0.54, 0.16, 0.3, 0.4); R.box('wc.box', S.wallBath, f, u + 0.35, 0, 0, u + 1.05, 1.1, 0.18, 0.003); R.tube('wc.bidet.tap', S.tap, f, [[u + 0.7, 0.41, 0.24], [u + 0.7, 0.47, 0.3]], 0.01); }
}
export function towelRail(R, f, u, d) { const S = R.S; for (const du of [0, 0.5]) R.tube('towel-rail', S.tap, f, [[u + du, 0.2, d + 0.06], [u + du, 1.3, d + 0.06]], 0.012); for (let y = 0.3; y < 1.3; y += 0.11) R.tube('towel-rail', S.tap, f, [[u, y, d + 0.06], [u + 0.5, y, d + 0.06]], 0.009);
  R.slot('towel', { dressing: 'bath.dressing', f, at: [u + 0.25, 1.0, d + 0.08], anchor: 'wall', size: [[0.4, 0.5], [0.05, 0.1], [0.3, 0.6]], words: 'folded bath towel, linen', group: `${R.rid}.bath.dressing`, clearance: 0 }); }

// ---------- living, bedroom, study ----------
export function fireplace(R, f, u, type) {
  const S = R.S, st = S.fireStone, W = 1.8;
  if (type === 'suspended' || type === 'column') return freeFire(R, f, u, type);
  washers(R, f, u - 1.2, u + 1.2, 3, type === 'linear' || type === 'double' ? 0.42 : 0.35);
  if (type === 'linear' && R.w > 3.6) { R.box('fire.ledge', st, f, u - 2.4, 0, 0, u + 2.4, 0.3, 0.52, 0.004); // a long low bench the breast stands on
    R.box('accent.emit', 'light', f, u - 1.28, R.h - 0.03, 0.43, u + 1.28, R.h - 0.02, 0.45, 0.001, { emissive: true, group: `${R.rid}.accent` });
    /*
 * the slot's optic throws its light onto the breast; as a light it is a strip a quarter metre out, turned
 * about 40 degrees to the breast (straight down from 2 cm off the face it met the breast edge-on and lit only the floor)
 */
    R.light({ kind: 'cove or slot strip', pos: R.P(f, u, R.h - 0.03, 0.69), dir: [-f.n[0] * 0.85, -1, -f.n[1] * 0.85], shape: { type: 'line', length: 2.56 }, lumens: 700, kelvin: 2700, group: `${R.rid}.accent` }); }
  if (type === 'linear' || type === 'double') { R.box('fire.breast', type === 'double' ? st : 'plaster', f, u - 1.3, 0, 0, u + 1.3, R.h - 0.005, 0.42, 0.003);
    R.box('fire.box', 'dark', f, u - 0.75, 0.45, 0.3, u + 0.75, 0.85, 0.425, 0.002);
    /* a stone front round the opening (it was one solid blackened-steel plate over the whole box) and a stone ledge above it; the flame line shows in the opening */
    for (const [u0, y0, u1, y1] of [[u - 0.95, 0.85, u + 0.95, 1.0], [u - 0.95, 0.3, u + 0.95, 0.45], [u - 0.95, 0.45, u - 0.75, 0.85], [u + 0.75, 0.45, u + 0.95, 0.85]]) R.box('fire.surround', st, f, u0, y0, 0.42, u1, y1, 0.455, 0.003);
    R.box('fire.mantel', st, f, u - 1.05, 1.0, 0.42, u + 1.05, 1.045, 0.53, 0.004);
    R.box('fire.emit', 'light', f, u - 0.7, 0.47, 0.426, u + 0.7, 0.52, 0.432, 0.002, { emissive: true, group: `${R.rid}.fire` });
    R.light({ kind: 'candle', pos: R.P(f, u, 0.55, 0.4), shape: { type: 'line', length: 1.4 }, lumens: 1200, kelvin: 1900, group: `${R.rid}.fire` });
    R.box('fire.hearth', st, f, u - 1.3, 0, 0.42, u + 1.3, 0.04, 0.8, 0.004); }
  else { R.box('fire.breast', 'plaster', f, u - 1.1, 0, 0, u + 1.1, R.h - 0.005, 0.35, 0.003);
    for (const [u0, y0, u1, y1] of [[u - W / 2, 0, u - W / 2 + 0.22, 1.2], [u + W / 2 - 0.22, 0, u + W / 2, 1.2], [u - W / 2 - 0.05, 1.1, u + W / 2 + 0.05, 1.24]]) R.box('fire.surround', st, f, u0, y0, 0.35, u1, y1, 0.47, 0.004);
    R.box('fire.box', 'dark', f, u - W / 2 + 0.22, 0.1, 0.1, u + W / 2 - 0.22, 1.1, 0.351, 0.002); R.box('fire.hearth', st, f, u - 1.2, 0, 0.35, u + 1.2, 0.05, 0.85, 0.004);
    R.box('fire.emit', 'light', f, u - 0.4, 0.12, 0.2, u + 0.4, 0.3, 0.25, 0.002, { emissive: true, group: `${R.rid}.fire` });
    R.light({ kind: 'candle', pos: R.P(f, u, 0.25, 0.25), shape: { type: 'point' }, lumens: 900, kelvin: 1900, group: `${R.rid}.fire` });
    R.slot('candle', { dressing: 'shelf.dressing', f, at: [u + 0.5, 1.24, 0.42], anchor: 'shelf', size: [[0.08, 0.3], [0.08, 0.15], [0.1, 0.4]], words: 'candles, a small sculpture', group: `${R.rid}.mantel.dressing`, clearance: 0 }); }
  R.slot('wall-art', { f, at: [u, 1.85, type === 'linear' || type === 'double' ? 0.43 : 0.36], anchor: 'wall', size: [[0.8, 1.6], [0.03, 0.08], [0.6, 1.2]], words: 'large abstract canvas, muted', clearance: 0 });
}
export function mediaWall(R, f, u0, u1) {
  const S = R.S, top = Math.min(R.h - 0.005, 2.6), m = S.panel, n = Math.max(3, Math.round((u1 - u0) / 0.8)), bw = (u1 - u0) / n, tvb = Math.floor(n / 2);
  floating(R, 'media.base', S.joinery, f, u0, u1, 0.24, 0.56, 0, 0.45);
  washers(R, f, u0, u1, 0, 0.35);
  R.box('media.back', m, f, u0, 0.6, 0, u1, top, 0.02, 0.002);
  for (let i = 0; i <= n; i++) R.box('media.frame', m, f, u0 + i * bw - 0.02, 0.6, 0, u0 + i * bw + 0.02, top, 0.35, 0.003);
  for (let i = 0; i < n; i++) { if (i === tvb) continue; for (const y of [1.05, 1.55, 2.05]) if (y < top - 0.2) { R.box('media.shelf', m, f, u0 + i * bw + 0.02, y, 0.02, u0 + (i + 1) * bw - 0.02, y + 0.03, 0.35, 0.002); R.box('accent.emit', 'light', f, u0 + i * bw + 0.04, y - 0.003, 0.3, u0 + (i + 1) * bw - 0.04, y, 0.32, 0.001, { emissive: true, group: `${R.rid}.accent` });
      R.slot('books', { dressing: 'shelf.dressing', f, at: [u0 + (i + 0.5) * bw, y + 0.03, 0.18], anchor: 'shelf', size: [[0.2, bw - 0.1], [0.15, 0.3], [0.15, 0.4]], words: 'art books, ceramic objects', group: `${R.rid}.media.dressing`, clearance: 0 }); } }
  R.light({ kind: 'LED in joinery', pos: R.P(f, (u0 + u1) / 2, 1.05, 0.31), shape: { type: 'line', length: +((u1 - u0) * 0.8).toFixed(2) }, lumens: 600, group: `${R.rid}.accent` });
  R.slot('tv', { f, at: [u0 + (tvb + 0.5) * bw, 1.3, 0.05], anchor: 'wall', size: [[1.2, Math.min(2.0, bw * 1.0)], [0.03, 0.06], [0.7, 1.1]], words: 'large flat screen', clearance: 0 });
}
export function panelling(R, f, u0, u1, type) {
  const S = R.S, m = S.panel, top = R.h - 0.005;
  if (type === 'fluted') { for (let u = u0; u < u1 - 0.03; u += 0.045) R.p('panelling.flutes', m).tube('panelling.flutes', [R.P(f, u + 0.02, 0.1, 0.012), R.P(f, u + 0.02, top, 0.012)], 0.02, 8, R.L, false); R.box('panelling.back', m, f, u0, 0, 0, u1, top, 0.012, 0.001); R.box('panelling.skirt', m, f, u0, 0, 0, u1, 0.1, 0.04, 0.003); }
  else if (type === 'slats') { for (let u = u0; u < u1 - 0.04; u += 0.07) R.box('panelling.slats', m, f, u, 0, 0.012, u + 0.04, top, 0.042, 0.002); R.box('panelling.back', 'dark', f, u0, 0, 0, u1, top, 0.012, 0.001); }
  else if (type === 'shaker' || type === 'boiserie') { const n = Math.max(1, Math.round((u1 - u0) / 0.9)), pw = (u1 - u0) / n, mat = type === 'boiserie' ? 'paint-matte' : m;
    R.box('panelling.back', mat, f, u0, 0, 0, u1, top, 0.012, 0.001);
    for (let i = 0; i < n; i++) { const a = u0 + i * pw + 0.08, b = a + pw - 0.16; for (const [y0, y1] of type === 'boiserie' ? [[0.15, 0.85], [1.0, top - 0.25]] : [[0.12, top - 0.15]]) { for (const [p, q, r, s] of [[a, y0, b, y0 + 0.03], [a, y1 - 0.03, b, y1], [a, y0, a + 0.03, y1], [b - 0.03, y0, b, y1]]) R.box('panelling.mould', mat, f, p, q, 0.012, r, s, 0.03, 0.006); } }
    R.box('panelling.dado', mat, f, u0, 0.9, 0.012, u1, 0.95, 0.035, 0.008); }
}
export function headboard(R, f, u0, u1, type) {
  const S = R.S, top = Math.min(R.h - 0.3, 1.6), fab = S.upholstery;
  if (type === 'slats') { for (let u = u0; u < u1 - 0.035; u += 0.06) R.box('headboard.slats', S.panel, f, u, 0, 0.0, u + 0.035, R.h - 0.005, 0.05, 0.002); R.box('headboard.back', 'dark', f, u0, 0, 0, u1, R.h - 0.005, 0.01, 0.001); }
  else { const n = Math.max(3, Math.round((u1 - u0) / 0.45)), pw = (u1 - u0) / n; for (let i = 0; i < n; i++) for (const [y0, y1] of [[0.45, 1.05], [1.07, top]]) R.rbox('headboard.panels', fab, f, u0 + (i + 0.5) * pw, 0.05, pw - 0.012, 0.09, 0.03, y0, y1); }
  for (const s of [-1, 1]) { const u = (u0 + u1) / 2 + s * (Math.min(1.2, (u1 - u0) / 2 - 0.25)); R.light({ kind: 'wall light', pos: R.P(f, u, 1.25, 0.12), dir: [0, -1, 0], shape: { type: 'spot', inner: 20, outer: 40 }, lumens: 300, group: `${R.rid}.reading` });
    R.cyl('reading.emit', 'light', f, u, 0.12, 0.03, 1.22, 1.24, { emissive: true, group: `${R.rid}.reading` }); R.cyl('reading.fitting', S.metal, f, u, 0.12, 0.035, 1.24, 1.3); R.tube('reading.fitting', S.metal, f, [[u, 1.3, 0.12], [u, 1.3, 0.02]], 0.006); }
}
export function wardrobe(R, f, u0, u1, o = {}) {
  const S = R.S, D = 0.62, top = Math.min(R.h - 0.005, 2.5), n = Math.max(2, Math.round((u1 - u0) / 0.5)), dw = (u1 - u0) / n, glass = o.glass || R.k.glassCases;
  R.box('wardrobe.carcass', 'cabinet', f, u0, 0, 0, u1, top, D - 0.02, 0.002); R.box('wardrobe.inside', 'dark', f, u0 + 0.02, 0.05, 0.02, u1 - 0.02, top - 0.03, 0.03, 0.001);
  R.tube('wardrobe.rail', S.metal, f, [[u0 + 0.05, top - 0.35, 0.3], [u1 - 0.05, top - 0.35, 0.3]], 0.012);
  if (glass) { for (let y = 0.4; y < top - 0.4; y += 0.4) R.box('wardrobe.shelves', S.joinery, f, u0 + 0.02, y, 0.03, u1 - 0.02, y + 0.025, D - 0.05, 0.002); R.box('accent.emit', 'light', f, u0 + 0.03, top - 0.06, 0.05, u1 - 0.03, top - 0.05, D - 0.08, 0.001, { emissive: true, group: `${R.rid}.accent` }); R.light({ kind: 'LED in joinery', pos: R.P(f, (u0 + u1) / 2, top - 0.06, 0.3), shape: { type: 'line', length: +(u1 - u0).toFixed(2) }, lumens: 500, group: `${R.rid}.accent` }); }
  for (let i = 0; i < n; i++) front(R, f, u0 + i * dw, u0 + (i + 1) * dw, 0.01, top - 0.004, D, glass ? 'glass-reeded' : S.joinery, `wardrobe.door.${i}`, i % 2 ? 'door-right' : 'door-left');
}
export function deskWall(R, f, u0, u1, library) {
  const S = R.S, m = S.panel, top = R.h - 0.005, n = Math.max(2, Math.round((u1 - u0) / 0.9)), bw = (u1 - u0) / n;
  R.box('desk.top', m, f, u0, 0.72, 0, Math.min(u1, u0 + 2.2), 0.76, 0.7, 0.003); R.box('desk.leg', m, f, Math.min(u1, u0 + 2.2) - 0.04, 0, 0, Math.min(u1, u0 + 2.2), 0.72, 0.7, 0.002);
  R.box('desk.drawers', 'cabinet', f, u0, 0.1, 0, u0 + 0.5, 0.72, 0.6, 0.002); front(R, f, u0, u0 + 0.5, 0.42, 0.715, 0.6, S.joinery, 'desk.drawer.1', 'drawer'); front(R, f, u0, u0 + 0.5, 0.1, 0.415, 0.6, S.joinery, 'desk.drawer.2', 'drawer');
  for (let i = 0; i <= n; i++) R.box('shelves.frame', m, f, u0 + i * bw - 0.015, library ? 0 : 1.1, 0, u0 + i * bw + 0.015, top, 0.32, 0.002);
  for (let i = 0; i < n; i++) for (let y = library ? 0.3 : 1.4; y < top - 0.2; y += 0.38) { R.box('shelves.board', m, f, u0 + i * bw + 0.015, y, 0, u0 + (i + 1) * bw - 0.015, y + 0.025, 0.32, 0.002);
    R.slot('books', { dressing: 'shelf.dressing', f, at: [u0 + (i + 0.5) * bw, y + 0.025, 0.16], anchor: 'shelf', size: [[0.3, bw - 0.05], [0.18, 0.28], [0.2, 0.33]], words: library ? 'rows of hardback books' : 'books and boxes', group: `${R.rid}.shelf.dressing`, clearance: 0 }); }
  if (library) { R.tube('library.rail', S.metal, f, [[u0, 2.1, 0.4], [u1, 2.1, 0.4]], 0.012); const lu = u0 + bw * 0.8;
    for (const s of [0, 0.42]) R.box('library.ladder', 'walnut', f, lu + s, 0, 0.9, lu + s + 0.035, 2.12, 0.94, 0.003); for (let y = 0.3; y < 2.1; y += 0.3) R.box('library.ladder', 'walnut', f, lu, y, 0.9, lu + 0.455, y + 0.03, 0.94, 0.003); }
  R.slot('office-chair', { f, at: [u0 + 1.1, 0, 1.2], faceDir: [-f.n[0], -f.n[1]], size: [[0.55, 0.7], [0.55, 0.7], [0.85, 1.15]], words: 'desk chair, leather or mesh', clearance: 0.6 });
  R.slot('table-lamp', { f, at: [u0 + 1.8, 0.76, 0.3], anchor: 'table top', size: [[0.15, 0.3], [0.15, 0.3], [0.35, 0.6]], words: 'brass desk lamp', clearance: 0 });
}
export function wineWall(R, f, u0, u1) { const top = Math.min(R.h - 0.005, 2.5); R.box('wine.cabinet', 'steel-blackened', f, u0, 0, 0, u1, top, 0.45, 0.003); R.box('wine.glass', 'glassClear', f, u0 + 0.03, 0.05, 0.44, u1 - 0.03, top - 0.05, 0.452, 0.001);
  for (let y = 0.2; y < top - 0.2; y += 0.12) for (let u = u0 + 0.08; u < u1 - 0.06; u += 0.1) R.tube('wine.pegs', 'steel-stainless-brushed', f, [[u, y, 0.05], [u, y, 0.35]], 0.004);
  R.box('accent.emit', 'light', f, u0 + 0.05, top - 0.07, 0.05, u1 - 0.05, top - 0.06, 0.4, 0.001, { emissive: true, group: `${R.rid}.accent` }); R.light({ kind: 'LED in joinery', pos: R.P(f, (u0 + u1) / 2, top - 0.07, 0.2), shape: { type: 'line', length: +(u1 - u0).toFixed(2) }, lumens: 400, kelvin: 2700, group: `${R.rid}.accent` }); }

// ---------- detail pass 4: what the 60 interior references share ----------
// a suspended black flue over a glass firebox and a floating hearth; or a plastered pier from the ceiling with a
// three-sided glass firebox on a plinth. Both stand free of the wall, about a metre into the room.
function freeFire(R, f, u, type) {
  const S = R.S, d = 1.15, grp = `${R.rid}.fire`;
  if (type === 'suspended') {
    R.box('fire.flue', 'steel-blackened', f, u - 0.55, 1.36, d - 0.36, u + 0.55, R.h - 0.004, d + 0.36, 0.004);
    R.box('fire.glass', 'glassClear', f, u - 0.52, 0.63, d - 0.33, u + 0.52, 1.36, d + 0.33, 0.002);
    R.box('fire.hearth', 'steel-blackened', f, u - 0.95, 0.5, d - 0.45, u + 0.95, 0.63, d + 0.45, 0.004); R.box('fire.plinth', 'steel-blackened', f, u - 0.32, 0, d - 0.28, u + 0.32, 0.5, d + 0.28, 0.003);
    for (let i = 0; i < 5; i++) R.cyl('fire.logs', 'oak-smoked', f, u - 0.5 + i * 0.07, d, 0.045, 0.02, 0.48, null, 10); // a log store under the hearth
  } else {
    R.box('fire.pier', 'plaster', f, u - 0.62, 1.08, d - 0.42, u + 0.62, R.h - 0.004, d + 0.42, 0.003);
    R.box('fire.glass', 'glassClear', f, u - 0.6, 0.6, d - 0.4, u + 0.6, 1.08, d + 0.4, 0.002);
    R.box('fire.plinth', 'plaster', f, u - 0.66, 0.2, d - 0.46, u + 0.66, 0.6, d + 0.46, 0.003); R.box('fire.step', 'plaster', f, u - 0.9, 0, d - 0.7, u + 0.9, 0.2, d + 0.7, 0.003);
  }
  const y = type === 'suspended' ? 0.64 : 0.61;
  R.box('fire.bed', 'dark', f, u - 0.42, y, d - 0.22, u + 0.42, y + 0.03, d + 0.22, 0.002);
  for (const [du, dd] of [[-0.2, -0.05], [0.05, 0.06], [0.22, -0.04]]) R.tube('fire.logs', 'oak-smoked', f, [[u + du - 0.16, y + 0.06, d + dd], [u + du + 0.16, y + 0.06, d + dd + 0.04]], 0.04);
  R.box('fire.emit', 'light', f, u - 0.36, y + 0.03, d - 0.08, u + 0.36, y + 0.2, d + 0.08, 0.002, { emissive: true, group: grp });
  R.light({ kind: 'candle', pos: R.P(f, u, y + 0.15, d), shape: { type: 'line', length: 0.72 }, lumens: 1200, kelvin: 1900, group: grp });
}

// Stone and ceramic as real slabs and tiles. The pieces sit on the material's own shader grid (same unit, same row
// offset, same origin in volume metres), so every geometric joint lands on the shader's joint: bevelled 1-3 mm,
// 1.2-2 mm apart, each a fraction of a millimetre proud or shy of its neighbours (lippage), on a grout bed.
const UNIT = new Map();
const h2 = (i, j) => { const x = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return x - Math.floor(x); };
export function unitOf(id) {
  if (UNIT.has(id)) return UNIT.get(id);
  const s = CATALOG[id]; let u = null;
  if (s && ['stone', 'ceramic'].includes(s.cat)) { const src = s.build.toString(), m = src.match(/(slabStone|masonry)\(K, P, \{ w: ([\w.]+), h: ([\w.]+)/);
    if (m && !/jitter: [1-9.]/.test(src)) { const val = t => t.startsWith('P.') ? s.knobs?.[t.slice(2)]?.default : parseFloat(t), w = val(m[2]), h = val(m[3]), b = src.match(/bond: ([\d.]+)/);
      if (w > 0.04 && h > 0.04) u = { w, h, bond: b ? parseFloat(b[1]) : m[1] === 'masonry' ? 0.5 : 0 }; } }
  UNIT.set(id, u); return u;
}
function cells2(cA, cB, vA, vB, U, cb) {
  let n = 0;
  for (let row = Math.floor(vA / U.h); row * U.h < vB - 1e-6; row++) {
    const off = (((row * U.bond) % 1) + 1) % 1 * U.w, va = Math.max(vA, row * U.h), vb = Math.min(vB, (row + 1) * U.h); if (vb - va < 0.004) continue;
    for (let col = Math.floor((cA + off) / U.w); col * U.w - off < cB - 1e-6; col++) { const xa = Math.max(cA, col * U.w - off), xb = Math.min(cB, (col + 1) * U.w - off); if (xb - xa < 0.004) continue; cb(xa, xb, va, vb, col, row); n++; } }
  return n;
}
// a small tile as a chamfered cap: its face and four 45-degree arrises down to the bed (10 triangles, not an sbox's 44)
function cap(B, P, xa, xb, ya, yb, dB, dF, bv, L, n) {
  const F = [P(xa + bv, ya + bv, dF), P(xb - bv, ya + bv, dF), P(xb - bv, yb - bv, dF), P(xa + bv, yb - bv, dF)], K = [P(xa, ya, dB), P(xb, ya, dB), P(xb, yb, dB), P(xa, yb, dB)];
  const C = [0, 1, 2].map(i => (F[0][i] + F[2][i]) / 2); B.quadO('p', F, n, L);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, out = [0, 1, 2].map(q => (F[i][q] + F[j][q]) / 2 - C[q] + n[q] * 0.001); B.quadO('p', [K[i], K[j], F[j], F[i]], out, L); }
}
export function slabsWall(R, name, mat, f, u0, y0, u1, y1, o = {}) {
  const U = unitOf(mat), t = o.t ?? 0.012, est = U ? (Math.abs(u1 - u0) / U.w + 2) * ((y1 - y0) / U.h + 2) : 0;
  if (!U || est > (o.max ?? 4000)) { R.box(name, mat, f, u0, y0, 0, u1, y1, t, 0.001); return 0; }
  const ax = Math.abs(f.u[0]) > 0.5 ? 0 : 1, dx = 1 - ax, c = u => f.o[ax] + f.u[ax] * u, small = U.w < 0.3, gap = small ? 0.002 : 0.0012, bv = small ? 0.0015 : 0.0025;
  R.box(`${name}.bed`, small ? 'microcement' : 'dark', f, u0, y0, 0, u1, y1, t * 0.5, 0.0005);
  const B = R.p(name, mat), d0 = f.o[dx] + f.n[dx] * t * 0.4;
  return cells2(Math.min(c(u0), c(u1)), Math.max(c(u0), c(u1)), R.y + y0, R.y + y1, U, (xa, xb, va, vb, col, row) => {
    const lip = (h2(col, row) - 0.5) * (small ? 0.0014 : 0.0005), d1 = f.o[dx] + f.n[dx] * (t + lip), g = gap / 2, lo = [], hi = [];
    if (small) { const P3 = (cc, y, d) => ax === 0 ? [cc, y, d] : [d, y, cc]; cap(B, P3, xa + g, xb - g, va + g, vb - g, d0, d1, bv, R.L, [f.n[0], 0, f.n[1]]); return; }
    lo[ax] = xa + g; hi[ax] = xb - g; lo[dx] = Math.min(d0, d1); hi[dx] = Math.max(d0, d1);
    B.sbox('p', lo[0], va + g, lo[1], hi[0], vb - g, hi[1], bv, R.L); });
}
export function slabsFloor(R, mat, o = {}) {
  const r = R.room, U = unitOf(mat), t = o.t ?? 0.01, y = R.y + 0.002, est = U ? (R.w / U.w + 2) * (R.d / U.h + 2) : 0;
  if (!U || est > (o.max ?? 4000)) return false;
  const small = U.w < 0.3;
  R.p('floor.bed', small ? 'microcement' : 'dark').quad('floor', [r.x0, y, r.z1], [r.x1, y, r.z1], [r.x1, y, r.z0], [r.x0, y, r.z0], [[r.x0, -r.z1], [r.x1, -r.z1], [r.x1, -r.z0], [r.x0, -r.z0]], null, R.L);
  const B = R.p('floor', mat), g = (small ? 0.002 : 0.0015) / 2, bv = small ? 0.0015 : 0.0025;
  cells2(r.x0, r.x1, -r.z1, -r.z0, U, (xa, xb, va, vb, col, row) => { const lip = (h2(col, row) - 0.5) * 0.0006; if (small) return cap(B, (cc, v, hh) => [cc, hh, -v], xa + g, xb - g, va + g, vb - g, y, y + t + lip, bv, R.L, [0, 1, 0]); B.sbox('p', xa + g, y, -vb + g, xb - g, y + t + lip, -va - g, bv, R.L, new Set(['bottom'])); });
  return true;
}
// skirting: a recessed shadow gap in the calm language, a slim painted profile in the luxury one; and the ceiling's
// shadow gap where wall meets ceiling (minimal, where no cove runs)
const PROF_SKIRT = [[0, 0], [0.016, 0], [0.016, 0.082], [0.014, 0.09], [0.014, 0.098], [0.01, 0.106], [0.005, 0.113], [0, 0.116]];
export function skirting(R, cove) {
  const lux = R.S.name !== 'minimal';
  for (const s of ['back', 'left', 'right', 'front']) { const sp = R.spans(s, 0.05), f = R.F[s]; if (!sp) continue;
    for (let [a, b] of sp) { if (a < 0.03) a = 0; if (b > f.len - 0.03) b = f.len;
      if (lux) R.p('skirting', 'paint-matte').sweep('p', R.P(f, a, 0.008, 0), R.P(f, b, 0.008, 0), [f.n[0], 0, f.n[1]], [0, 1, 0], PROF_SKIRT, R.L);
      else R.box('skirting.gap', 'dark', f, a, 0.012, -0.001, b, 0.026, 0.0015, 0.0003); }
    if (!lux && !cove) for (const [a, b] of R.spans(s, -1) || []) R.box('ceiling.gap', 'dark', f, a, R.h - 0.018, -0.001, b, R.h - 0.004, 0.0015, 0.0003);
  }
}
// a floating plinth: a slab held off the floor with an LED strip in the shadow under it (consoles, benches, bed bases)
export function floating(R, name, mat, f, u0, u1, y0, y1, d0, d1) {
  R.box(name, mat, f, u0, y0, d0, u1, y1, d1, 0.003);
  R.box(`${name}.under`, 'dark', f, u0 + 0.05, 0, d0 + 0.04, u1 - 0.05, y0, d1 - 0.12, 0.002);
  R.box('accent.emit', 'light', f, u0 + 0.06, y0 - 0.012, d1 - 0.12, u1 - 0.06, y0 - 0.004, d1 - 0.1, 0.001, { emissive: true, group: `${R.rid}.accent` });
  R.light({ kind: 'LED in joinery', pos: R.P(f, (u0 + u1) / 2, y0 - 0.01, d1 - 0.11), dir: [0, -1, 0], shape: { type: 'line', length: +(u1 - u0 - 0.12).toFixed(2) }, lumens: Math.round(120 * (u1 - u0)), kelvin: 2700, group: `${R.rid}.accent` });
}
// a lit niche across a wall: the wall thickened below and above, the gap lit along its top (showers, living walls)
export function niche(R, name, mat, f, u0, u1, yb, yt, D, o = {}) {
  R.box(`${name}.low`, mat, f, u0, 0, 0, u1, yb, D, 0.003); R.box(`${name}.high`, mat, f, u0, yt, 0, u1, o.top ?? R.h - 0.004, D, 0.003);
  if (o.ends !== false) for (const [a, b] of [[u0, u0 + 0.06], [u1 - 0.06, u1]]) R.box(`${name}.end`, mat, f, a, yb, 0, b, yt, D, 0.002);
  R.box('accent.emit', 'light', f, u0 + 0.06, yt - 0.012, 0.03, u1 - 0.06, yt - 0.002, 0.05, 0.001, { emissive: true, group: `${R.rid}.accent` });
  R.light({ kind: 'LED in joinery', pos: R.P(f, (u0 + u1) / 2, yt - 0.01, 0.04), dir: [0, -1, 0], shape: { type: 'line', length: +(u1 - u0 - 0.12).toFixed(2) }, lumens: Math.round(200 * (u1 - u0)), kelvin: 2700, group: `${R.rid}.accent` });
}

// wall washers: a row of recessed spots 0.35 m off a feature wall, so their beams scallop down it
/*
 * 0.35 m off the FACE they wash (face: how far the breast or the media frame stands out of the
 * wall). Measured from the wall, the fireplace's washers sat inside its 0.42 m chimney breast: the tracer's light never left the breast and the live view lit the hearth through it
 */
export function washers(R, f, u0, u1, n, face = 0) {
  n = n || Math.max(2, Math.round((u1 - u0) / 1.1));
  for (let i = 0; i < n; i++) { const u = u0 + (i + 0.5) * (u1 - u0) / n, [x, z] = R.at(f, u, face + 0.35), y = R.h - 0.004;
    R.p('downlight.trims', 'metalInt').cyl('dl', x, z, 0.04, R.y + y - 0.006, R.y + y, 18, R.L); R.p('ambient.emit', 'light', { emissive: true, group: `${R.rid}.accent` }).cyl('dl', x, z, 0.028, R.y + y - 0.008, R.y + y - 0.005, 18, R.L);
    R.light({ kind: 'downlight', pos: [x, R.y + y - 0.01, z], dir: [-f.n[0] * 0.18, -1, -f.n[1] * 0.18], shape: { type: 'spot', inner: 18, outer: 50 }, lumens: 450, kelvin: 2700, group: `${R.rid}.accent` }); }
}

// a lit low niche along a wall: a built-out wall with a bench below and an opening at sitting height for books
export function bookNiche(R, f, u0, u1) {
  if (u1 - u0 < 1.0) return; const mat = R.S.name === 'minimal' ? 'plaster' : R.S.panel;
  niche(R, 'living.niche', 'plaster', f, u0, u1, 0.36, 0.78, 0.38);
  R.box('living.niche.lining', mat, f, u0 + 0.06, 0.36, 0, u1 - 0.06, 0.78, 0.012, 0.001); R.box('living.niche.shelf', mat, f, u0 + 0.06, 0.345, 0.012, u1 - 0.06, 0.36, 0.38, 0.002);
  R.slot('books', { dressing: 'shelf.dressing', f, at: [(u0 + u1) / 2, 0.36, 0.18], anchor: 'shelf', size: [[0.4, u1 - u0 - 0.2], [0.18, 0.3], [0.2, 0.35]], words: 'stacked art books, a ceramic vessel', group: `${R.rid}.niche.dressing`, clearance: 0 });
}

// a skylight well: lined in plaster from the ceiling up through the roof and its upstand, glazed at the top; daylight
// comes down it (a daylight portal in lights.json, a cool spot in the preview pool, bright by day only)
export function skylightWell(R) {
  const sk = R.room.sky; if (!sk) return; const v = R.v, top = v.h + 0.25 - R.y, y0 = R.h - 0.004, t = 0.02;
  for (const [x0, z0, x1, z1] of [[sk.x0 - t, sk.z0 - t, sk.x1 + t, sk.z0], [sk.x0 - t, sk.z1, sk.x1 + t, sk.z1 + t], [sk.x0 - t, sk.z0, sk.x0, sk.z1], [sk.x1, sk.z0, sk.x1 + t, sk.z1]]) R.boxXZ('skylight.well', 'plaster', x0, y0, z0, x1, top, z1, 0.002);
  R.boxXZ('skylight.glass', 'glassClear', sk.x0, top - 0.02, sk.z0, sk.x1, top, sk.z1, 0.001);
  R.light({ kind: 'daylight', pos: [(sk.x0 + sk.x1) / 2, R.y + R.h - 0.05, (sk.z0 + sk.z1) / 2], dir: [0, -1, 0], shape: { type: 'spot', inner: 50, outer: 110 }, lumens: Math.round(9000 * (sk.x1 - sk.x0) * (sk.z1 - sk.z0)), kelvin: 5600, group: `${R.rid}.daylight` });
}
// a curved corner: the two walls of a corner replaced by a quarter cylinder (floor to ceiling, in the wall finish)
export function curvedCorner(R, corner, rr) {
  const r = R.room, cx = corner[0] ? r.x1 - rr : r.x0 + rr, cz = corner[1] ? r.z1 - rr : r.z0 + rr, a0 = corner[0] ? (corner[1] ? 0 : -Math.PI / 2) : (corner[1] ? Math.PI / 2 : Math.PI), n = 16, B = R.p('walls.curve', 'plaster');
  for (let i = 0; i < n; i++) { const p = a0 + i / n * Math.PI / 2, q = a0 + (i + 1) / n * Math.PI / 2, P = (a, y) => [cx + Math.cos(a) * rr, R.y + y, cz + Math.sin(a) * rr], m = (p + q) / 2;
    B.quadN('p', P(p, 0.004), P(q, 0.004), P(q, R.h - 0.004), P(p, R.h - 0.004), [[p * rr, 0], [q * rr, 0], [q * rr, R.h], [p * rr, R.h]], [p, q, q, p].map(a => [-Math.cos(a), 0, -Math.sin(a)]), R.L); }
}
// a sculpted curved stair: solid wedge treads stacked on a turn through the room, a solid plaster ribbon on the outside
export function curvedStair(R, steps, tread) {
  const r = R.room, n = steps.length, rise = steps[n - 1][4] / n, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, ro = Math.min(R.w, R.d) / 2 - 0.12, ri = Math.max(0.25, ro - 1.05), sweep = Math.PI * 1.25, a0 = -Math.PI / 2;
  const B = R.p('stair.mass', 'plaster'), T = R.p('stair.treads', tread), rib = R.p('stair.ribbon', 'plaster'), seg = 3;
  for (let i = 0; i < n; i++) { const p0 = a0 + i / n * sweep, p1 = a0 + (i + 1) / n * sweep, top = (i + 1) * rise, ring = [];
    for (let j = 0; j <= seg; j++) { const a = p0 + (p1 - p0) * j / seg; ring.push([cx + Math.cos(a) * ro, cz + Math.sin(a) * ro]); }
    for (let j = seg; j >= 0; j--) { const a = p0 + (p1 - p0) * j / seg; ring.push([cx + Math.cos(a) * ri, cz + Math.sin(a) * ri]); }
    const loop = ring.slice().reverse(); // clockwise -> counter for poly/ring orientation
    B.ring('p', loop, R.y, R.y + top - 0.04); T.poly('p', T3(), loop, R.y + top, true); T.ring('p', loop, R.y + top - 0.04, R.y + top); }
  // the ribbon: a 6 cm solid balustrade on the outer edge, rising with the treads, 0.95 above them
  const m = n * 4, P = (k, y) => { const a = a0 + k / m * sweep; return [cx + Math.cos(a) * (ro + 0.03), y, cz + Math.sin(a) * (ro + 0.03)]; }, Q = (k, y) => { const a = a0 + k / m * sweep; return [cx + Math.cos(a) * (ro + 0.09), y, cz + Math.sin(a) * (ro + 0.09)]; };
  for (let k = 0; k < m; k++) { const ya = R.y + Math.max(0, k / m * n * rise), yb = R.y + Math.max(0, (k + 1) / m * n * rise), a = a0 + (k + 0.5) / m * sweep, out = [Math.cos(a), 0, Math.sin(a)];
    rib.quadO('p', [P(k, ya - 0.3 < R.y ? R.y : ya - 0.3), P(k + 1, yb - 0.3 < R.y ? R.y : yb - 0.3), P(k + 1, yb + 0.95), P(k, ya + 0.95)], out.map(x => -x));
    rib.quadO('p', [Q(k, R.y), Q(k + 1, R.y), Q(k + 1, yb + 0.95), Q(k, ya + 0.95)], out);
    rib.quadO('p', [P(k, ya + 0.95), P(k + 1, yb + 0.95), Q(k + 1, yb + 0.95), Q(k, ya + 0.95)], [0, 1, 0]); }
}
const T3 = () => globalThis.__villaTHREE;
// a raised platform along the glazing: a step up with an LED strip in the shadow of its nosing
export function platform(R, f, depth, hgt, mat) {
  R.box('platform', mat, f, 0, 0, 0, f.len, hgt, depth, 0.003);
  R.box('platform.kick', 'dark', f, 0, 0, depth - 0.0, f.len, hgt - 0.035, depth + 0.0, 0.0005);
  R.box('accent.emit', 'light', f, 0.05, 0.006, depth - 0.03, f.len - 0.05, 0.014, depth - 0.015, 0.0005, { emissive: true, group: `${R.rid}.accent` });
  R.light({ kind: 'LED in joinery', pos: R.P(f, f.len / 2, 0.01, depth + 0.02), dir: [0, -1, 0], shape: { type: 'line', length: +(f.len - 0.1).toFixed(2) }, lumens: Math.round(150 * f.len), kelvin: 2700, group: `${R.rid}.accent` });
}

// ---------- ceilings and lighting plans ----------
export function ceiling(R, type) {
  const r = R.room, H = R.h, mat = R.S.ceiling, grp = `${R.rid}.ambient`;
  const flat0 = (x0, z0, x1, z1, y) => { if (x1 - x0 < 0.01 || z1 - z0 < 0.01 || !Number.isFinite(y + x0 + z0 + x1 + z1)) return;   /* the landing room had no height: its ceiling quad was NaN */ R.p('ceiling', mat).quad('ceiling', [x0, R.y + y, z0], [x1, R.y + y, z0], [x1, R.y + y, z1], [x0, R.y + y, z1], [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], null, R.L); };
  const sk = r.sky, flat = (x0, z0, x1, z1, y) => { if (!sk || sk.x0 >= x1 || sk.x1 <= x0 || sk.z0 >= z1 || sk.z1 <= z0) return flat0(x0, z0, x1, z1, y);
    flat0(x0, z0, x1, sk.z0, y); flat0(x0, sk.z1, x1, z1, y); flat0(x0, sk.z0, sk.x0, sk.z1, y); flat0(sk.x1, sk.z0, x1, sk.z1, y); };
  if (type === 'cove' && R.w > 3 && R.d > 3) { const m = 0.35, drop = 0.18; flat(r.x0 + m, r.z0 + m, r.x1 - m, r.z1 - m, H - 0.004);
    for (const [x0, z0, x1, z1] of [[r.x0, r.z0, r.x1, r.z0 + m], [r.x0, r.z1 - m, r.x1, r.z1], [r.x0, r.z0 + m, r.x0 + m, r.z1 - m], [r.x1 - m, r.z0 + m, r.x1, r.z1 - m]]) R.boxXZ('ceiling.raft', mat, x0, H - drop, z0, x1, H - 0.004, z1, 0.004);
    for (const [x0, z0, x1, z1] of [[r.x0 + m - 0.06, r.z0 + m - 0.06, r.x1 - m + 0.06, r.z0 + m - 0.04], [r.x0 + m - 0.06, r.z1 - m + 0.04, r.x1 - m + 0.06, r.z1 - m + 0.06], [r.x0 + m - 0.06, r.z0 + m, r.x0 + m - 0.04, r.z1 - m], [r.x1 - m + 0.04, r.z0 + m, r.x1 - m + 0.06, r.z1 - m]]) R.boxXZ('cove.emit', 'light', x0, H - drop + 0.002, z0, x1, H - drop + 0.012, z1, 0.001, { emissive: true, group: `${R.rid}.cove` });
    R.light({ kind: 'cove or slot strip', pos: [(r.x0 + r.x1) / 2, R.y + H - drop + 0.01, (r.z0 + r.z1) / 2], dir: [0, 1, 0], shape: { type: 'line', length: +(2 * (R.w + R.d - 4 * m)).toFixed(2), loop: true }, lumens: Math.round(500 * 2 * (R.w + R.d)), group: `${R.rid}.cove` });
    return drop; }
  flat(r.x0, r.z0, r.x1, r.z1, H - 0.004);
  if (type === 'coffers' && R.w > 3.5 && R.d > 3.5) { const nx = Math.max(2, Math.round(R.w / 1.4)), nz = Math.max(2, Math.round(R.d / 1.4));
    for (let i = 0; i <= nx; i++) { const x = r.x0 + i * R.w / nx; R.boxXZ('ceiling.coffers', mat, x - 0.07, H - 0.2, r.z0, x + 0.07, H - 0.004, r.z1, 0.005); }
    for (let j = 0; j <= nz; j++) { const z = r.z0 + j * R.d / nz; R.boxXZ('ceiling.coffers', mat, r.x0, H - 0.2, z - 0.07, r.x1, H - 0.004, z + 0.07, 0.005); } }
  if (type === 'timber') { for (let x = r.x0 + 0.004; x < r.x1 - 0.05; x += 0.135) R.boxXZ('ceiling.boards', 'oak-smoked', x, H - 0.024, r.z0, Math.min(r.x1, x + 0.127), H - 0.006, r.z1, 0.002); R.boxXZ('ceiling.boards.gap', 'dark', r.x0, H - 0.006, r.z0, r.x1, H - 0.004, r.z1, 0.0005); }
  if (type === 'beams' && R.w > 3) { for (let x = r.x0 + 0.9; x < r.x1 - 0.4; x += 1.2) R.boxXZ('ceiling.beams', 'oak-smoked', x - 0.09, H - 0.24, r.z0, x + 0.09, H - 0.004, r.z1, 0.006); }
  if (type === 'slot') { const z = r.z0 + R.d * 0.5; R.boxXZ('ceiling.slot', 'dark', r.x0 + 0.5, H - 0.006, z - 0.03, r.x1 - 0.5, H - 0.003, z + 0.03, 0.001); R.boxXZ('ambient.emit', 'light', r.x0 + 0.52, H - 0.012, z - 0.012, r.x1 - 0.52, H - 0.006, z + 0.012, 0.001, { emissive: true, group: grp });
    R.light({ kind: 'cove or slot strip', pos: [(r.x0 + r.x1) / 2, R.y + H - 0.01, z], shape: { type: 'line', length: +(R.w - 1).toFixed(2) }, lumens: Math.round(700 * (R.w - 1)), group: grp }); return 0; }
  return 0;
}
// downlights in a ceiling plan: a grid that keeps 0.6 m off walls and avoids `avoid` rectangles (x0,z0,x1,z1)
export function downlights(R, drop = 0, avoid = [], spacing = 1.4) {
  const r = R.room, H = R.h - Math.max(0, drop) - 0.004, nx = Math.max(1, Math.round((R.w - 1.2) / spacing)), nz = Math.max(1, Math.round((R.d - 1.2) / spacing)), mx = drop > 0 ? 0.6 : 0.6;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x = r.x0 + mx + (i + 0.5) * (R.w - 2 * mx) / nx, z = r.z0 + mx + (j + 0.5) * (R.d - 2 * mx) / nz; if (avoid.some(a => x > a[0] && x < a[2] && z > a[1] && z < a[3])) continue;
    const yy = drop > 0 && (x < r.x0 + 0.35 || x > r.x1 - 0.35 || z < r.z0 + 0.35 || z > r.z1 - 0.35) ? R.h - drop : R.h - 0.004;
    R.p('downlight.trims', 'metalInt').cyl('dl', x, z, 0.045, R.y + yy - 0.006, R.y + yy, 18, R.L); R.p('ambient.emit', 'light', { emissive: true, group: `${R.rid}.ambient` }).cyl('dl', x, z, 0.032, R.y + yy - 0.008, R.y + yy - 0.005, 18, R.L);
    R.light({ kind: 'downlight', pos: [x, R.y + yy - 0.01, z], dir: [0, -1, 0], shape: { type: 'spot', inner: 20, outer: 40 }, lumens: 650, group: `${R.rid}.ambient` });
  }
}
// stairs: floating treads cantilevered from the wall, a sculptural spiral, or a solid stepped mass; glass or metal balustrade
export function stairs(R, steps, type, tread, bal) {
  const S = R.S;
  if (type === 'curved') return curvedStair(R, steps, tread);
  if (type === 'spiral') { const r = R.room, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, rad = Math.min(1.1, Math.min(R.w, R.d) / 2 - 0.1), n = steps.length;
    R.p('stair.column', S.metal).cyl('col', cx, cz, 0.09, R.y, R.y + R.h + 0.3, 24, R.L);
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 1.75, top = steps[i][4], ca = Math.cos(a), sa = Math.sin(a), c = [cx + ca * rad * 0.55, R.y + top - 0.025, cz + sa * rad * 0.55];
      R.p('stair.treads', tread).obox('t', c, [ca * rad * 0.95, 0, sa * rad * 0.95], [0, 0.05, 0], [-sa * 0.32, 0, ca * 0.32], R.L);
      if (bal !== 'solid') R.p('stair.balusters', S.metal).tube('b', [[cx + ca * rad, R.y + top, cz + sa * rad], [cx + ca * rad, R.y + top + 0.95, cz + sa * rad]], 0.008, 8, R.L, false); }
    const rail = []; for (let i = 0; i <= 40; i++) { const t = i / 40, a = t * Math.PI * 1.75; rail.push([cx + Math.cos(a) * rad, R.y + steps[Math.min(n - 1, Math.floor(t * n))][4] + 0.95, cz + Math.sin(a) * rad]); }
    R.p('stair.handrail', S.metal).tube('r', rail, 0.02, 10, R.L); return; }
  for (const [x0, z0, x1, z1, top, dir] of steps) {
    if (type === 'floating') R.boxXZ('stair.treads', tread, x0 - (dir > 0 ? 0.02 : 0), top - 0.07, z0, x1 + (dir < 0 ? 0.02 : 0), top, z1, 0.004);
    else { R.boxXZ('stair.mass', 'plaster', x0, Math.max(0, top - 0.55), z0, x1, top - 0.04, z1, 0.002); R.boxXZ('stair.treads', tread, x0 - (dir > 0 ? 0.025 : 0), top - 0.04, z0, x1 + (dir < 0 ? 0.025 : 0), top, z1, 0.004); }
  }
  for (let i = 0; i < steps.length; i += 3) { const g = steps.slice(i, i + 3); if (!g.length || g[0][5] === 0) continue; const zf = g[0][3] + 0.015, xa = Math.min(...g.map(s => s[0])), xb = Math.max(...g.map(s => s[2])), t0 = Math.min(...g.map(s => s[4])), t1 = Math.max(...g.map(s => s[4]));
    if (bal === 'glass') { const sa = g.find(q => Math.abs(q[0] - xa) < 1e-4) || g[0], sb = g.find(q => Math.abs(q[2] - xb) < 1e-4) || g[g.length - 1], ya = R.y + sa[4], yb = R.y + sb[4];
      R.p('stair.balustrade', 'glassClear').panel('p', [xa, ya - 0.05, zf], [xb, yb - 0.05, zf], [xb, yb + 0.92, zf], [xa, ya + 0.92, zf], [0, 0, 1], 0.012, R.L); }
    else if (bal === 'metal') for (let x = xa + 0.05; x < xb; x += 0.12) R.p('stair.balusters', S.metal).tube('b', [[x, R.y + t0, zf + 0.006], [x, R.y + t1 + 0.9, zf + 0.006]], 0.007, 8, R.L, false); }
  const s0 = steps[0], sN = steps[steps.length - 1]; if (bal !== 'solid') R.p('stair.handrail', S.metal).tube('r', [[s0[0], R.y + s0[4] + 0.95, s0[3] + 0.02], [sN[2], R.y + sN[4] + 0.95, sN[3] + 0.02]], 0.022, 12, R.L);
}
export function curtains(R, f, u0, u1) { const S = R.S, top = R.h - 0.02, z = 0.14, sw = Math.min(1.1, (u1 - u0) * 0.16), U = [f.u[0], 0, f.u[1]], N = [f.n[0], 0, f.n[1]];
  [[u0 + 0.04, sw], [u1 - 0.04 - sw, sw]].forEach(([a, w], i) => R.p('curtains', S.curtain, { movable: false }).drape('c', R.P(f, a, top - 0.04, z), U, N, w, R.y + top - 0.04, R.y + 0.008, 0.11, 0.032, R.L, i * 1.7 + R.room.id));
  R.box('curtains.track', S.metal, f, u0, top - 0.04, z - 0.02, u1, top, z + 0.02, 0.002); }
