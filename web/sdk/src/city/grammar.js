// The building grammar: a lot becomes a building by a short table of rules, in the spirit of CGA shape grammars (Mueller et al. 2006) but only as deep as the geometry needs. LEVELS 1-3 (here) lot -> setbacks -> extruded masses (podium, tower, tiers, crown) -> roof (flat, parapet, gable) -> clutter (rooftop units, awnings). Grey driver geometry. LEVELS 4+ (the shader) floors, bays, windows, shopfronts, lit rooms: not meshes. Every wall vertex carries (bays along, floors up) and a few bytes (palette, seed, bay width, floor height); the facade material turns them into windows. So a building costs its mass plus ~40 bytes of numbers. Rules are DATA (this object is JSON-serialisable): Operators: inset{front,side | all} shrink the footprint (front = edges that face a street, side = the others) taper{d} = inset{all:d} extrude{floors | h} a prism from the current top up emit{as} the walls of the last prism roof{type} flat | parapet | gable | none (on the last prism) scatter{kind, per} rooftop units, one per `per` m2 attach{kind, chance} awning over the shop fronts repeat{n, body} run a list n times switch{on, cases} pick a rule by an attribute stop{lod} stop deriving when the level of detail is >= lod set{name, value} assign an attribute Added for styles: inset{front, side, rear} roof{type: hip | mansard | shed | stepped | pyramid, ridge, pitch, overhang, mat} save / restore / soffit (stilts, arcades) balcony bay shutters windows door steps porch awnings cornice band signs acunits stair piers chimney dormers rooftop parapet yard driveway fence trees wires fountain Landmarks: campanile{top, belfry, lights, arches, clock} church{plan, tower, rose, arches} emit{blank: 1} walls of masonry with no openings Classical: temple{columns, order, ruin, steps, pitch} the Greek Doric temple (Paestum, the Hephaisteion) on the kit's column Vernacular: barn{throughs, cart, outshut} farmhouse{attached} machiya{upper, pent, roofKind, lanterns} the Dales field barn and farmhouse, the Edo town house A value is a number, "$attribute", or an expression ["mul", a, b] / ["add", a, b] / ["min", a, b] / ["max", a, b] / ["round", a] / ["rand", lo, hi, salt].
import { r2, hash } from './rng.js';
import { area, centroid, obb, inset, pointIn, bbox, mk, clipHalf } from './geom.js';
import { KIND, bayCode, bayOf, floorCode, floorOf, weatherCode } from './mesh.js';
import { OPS, roofX, EXT_ROOFS } from './ops.js';
import { LANDMARK_OPS } from './landmarks.js';
import { VERNACULAR_OPS } from './vernacular.js';
import { CLASSICAL_OPS } from './classical.js';
import { kitOn, awningFit } from './detail.js';
import { streetTheme, housePick, slotStyle } from '../shading/palette.js';

export const COLOURED = 99;

export const GRAMMAR = {
  styles: {
    // lotW/lotD: target lot width and depth (m).  mix: building types by weight.  floors/floorH/bayW: ranges.  palette: facade palette ids the shader knows (0 brick, 1 concrete, 2 glass, 3 plaster, 4 pastel, 5 dark brick, 6 sandstone, 7 white)
    core:       { lotW: 34, lotD: 42, mix: { tower: 3, block: 2 }, floors: [14, 34], floorH: [3.6, 4.3], bayW: [3.0, 4.2], palette: [1, 2, 7, 2, 1, 6], podium: [2, 4], setF: [1.0, 2.5], setS: [0.4, 1.2], tier: [3, 6], crown: [0, 3], roof: ['parapet'] },
    mid:        { lotW: 24, lotD: 32, mix: { block: 6, tower: 1 }, floors: [5, 12], floorH: [3.2, 3.8], bayW: [2.8, 3.6], palette: [0, 3, 4, 6, 1, 5, 3], podium: [1, 2], setF: [1.5, 3.5], setS: [0.3, 1.0], tier: [2, 4], crown: [0, 1], roof: ['parapet', 'parapet', 'flat'] },
    low:        { lotW: 15, lotD: 26, mix: { house: 5, block: 1 }, floors: [2, 4], floorH: [3.0, 3.4], bayW: [2.6, 3.4], palette: [0, 3, 4, 6, 0, 3], podium: [1, 1], setF: [4, 7], setS: [1.2, 2.5], tier: [2, 3], crown: [0, 0], roof: ['gable', 'gable', 'parapet'] },
    industrial: { lotW: 46, lotD: 52, mix: { shed: 1 }, floors: [1, 3], floorH: [4.5, 7], bayW: [4.5, 6], palette: [5, 1, 5, 0], podium: [1, 1], setF: [3, 6], setS: [2, 4], tier: [2, 3], crown: [0, 0], roof: ['flat'] },
  },
  rules: {
    Lot:   [{ op: 'inset', front: '$setF', side: '$setS' }, { op: 'switch', on: '$type', cases: { tower: 'Tower', block: 'Block', house: 'House', shed: 'Shed' } }],
    Block: [{ op: 'extrude', floors: '$floors' }, { op: 'emit', as: 'mass' }, { op: 'roof', type: '$roofType' }, { op: 'stop', lod: 1 }, { op: 'scatter', kind: 'hvac', per: 340 }, { op: 'attach', kind: 'awning', chance: 0.4 }],
    Tower: [{ op: 'extrude', floors: '$podiumFloors' }, { op: 'emit', as: 'podium' }, { op: 'attach', kind: 'awning', chance: 0.25 },
            { op: 'inset', all: '$tierInset' }, { op: 'extrude', floors: '$towerFloors' }, { op: 'emit', as: 'mass' },
            { op: 'repeat', n: '$crownTiers', body: [{ op: 'taper', d: 2.4 }, { op: 'extrude', floors: '$crownFloors' }, { op: 'emit', as: 'mass' }] },
            { op: 'roof', type: 'parapet' }, { op: 'stop', lod: 1 }, { op: 'scatter', kind: 'hvac', per: 260 }, { op: 'scatter', kind: 'mast', per: 900 }],
    House: [{ op: 'extrude', floors: '$floors' }, { op: 'emit', as: 'mass' }, { op: 'roof', type: '$roofType' }, { op: 'stop', lod: 1 }, { op: 'attach', kind: 'awning', chance: 0.12 }],
    Shed:  [{ op: 'extrude', floors: '$floors' }, { op: 'emit', as: 'mass' }, { op: 'roof', type: 'flat' }, { op: 'stop', lod: 1 }, { op: 'scatter', kind: 'hvac', per: 160 }],
    plaza: [{ op: 'stop', lod: 1 }, { op: 'fountain' }, { op: 'trees', n: 5, species: ['plane'] }],
  },
};

// ---------------------------------------------------------------- values
function ev(v, at) {
  if (typeof v === 'string') return v[0] === '$' ? at[v.slice(1)] : v;
  if (!Array.isArray(v)) return v;
  const [op, ...a] = v;
  if (op === 'pick') { const list = a.slice(1); return list.length ? ev(list[Math.floor(r2(at.lotId, ev(a[0], at) | 0, 0x72) * list.length)], at) : 0; }    // ["pick", salt, a, b, c]: one of them, by the lot's hash
  if (op === 'if') return ev(a[0], at) > 0 ? ev(a[1], at) : ev(a[2], at);
  const x = a.map((q) => ev(q, at));
  switch (op) { case 'sub': return x[0] - x[1]; case 'div': return x[0] / (x[1] || 1); case 'floor': return Math.floor(x[0]); case 'lt': return x[0] < x[1] ? 1 : 0; case 'gt': return x[0] > x[1] ? 1 : 0; case 'chance': return r2(at.lotId, x[1] | 0, 0x73) < x[0] ? 1 : 0; case 'abs': return Math.abs(x[0]); case 'mul': return x[0] * x[1]; case 'add': return x[0] + x[1]; case 'min': return Math.min(x[0], x[1]); case 'max': return Math.max(x[0], x[1]); case 'round': return Math.round(x[0]);
    case 'rand': return x[0] + (x[1] - x[0]) * r2(at.lotId, x[2] | 0, 0x71); default: return 0; }
}
const lerp = (a, b, t) => a + (b - a) * t;
function pickWeighted(mix, u) { let tot = 0; for (const k in mix) tot += mix[k]; let acc = 0; u *= tot; for (const k in mix) { acc += mix[k]; if (u < acc) return k; } return Object.keys(mix)[0]; }

/** The attributes of a lot's building: type, floors, floor and bay sizes (quantised to what the vertex format stores), palette, setbacks. A pure function of the lot id and its zone. */
export function lotAttributes(st, lot) {
  const id = lot.id, z = lot.zone, dn = Math.min(Math.max(z.d, 0), 1.3), R = (s) => r2(id, s, 0x21);
  const type = pickWeighted(st.mix, R(1)), skew = Math.pow(R(2), st.skew ?? (type === 'tower' ? 1.25 : 1.7)), tall = 0.45 + 0.55 * Math.min(dn, 1);
  const floors = Math.max(1, Math.round(lerp(st.floors[0], st.floors[1], skew * tall + (1 - tall) * 0.1)));
  const fh = floorOf(floorCode(lerp(st.floorH[0], st.floorH[1], R(3)))), bw = bayOf(bayCode(lerp(st.bayW[0], st.bayW[1], R(4))));
  const podiumFloors = Math.min(floors - 1, Math.max(1, Math.round(lerp(st.podium[0], st.podium[1], R(5))))), crownTiers = floors >= 22 ? Math.round(lerp(st.crown[0], st.crown[1], R(6))) : 0;
  const base = { lotId: id, type, floors, floorH: fh, bayW: bw, palette: st.palette[Math.floor(R(7) * st.palette.length)], podiumFloors, towerFloors: Math.max(1, floors - podiumFloors), crownTiers, crownFloors: Math.max(1, Math.round(floors * 0.06)),
    tierInset: lerp(st.tier[0], st.tier[1], R(8)), setF: lerp(st.setF[0], st.setF[1], R(9)), setS: lerp(st.setS[0], st.setS[1], R(10)), roofType: st.roof[Math.floor(R(11) * st.roof.length)], seed8: hash(id, 0x5eed) & 255 };
  if (!st.ext) return painted(base, lot);     // the original city: nothing below changes a number above
  // styles: more attributes (all pure functions of the lot id), usable in rules as "$name"
  base.setR = st.setR ? lerp(st.setR[0], st.setR[1], R(12)) : base.setS; base.fOff = st.ground === 'house' ? 1 : +st.ground || 0; base.front = lot.front ?? 0; base.lotArea = lot.area ?? 0;
  if (st.attrs) { let k = 0; for (const key in st.attrs) { const r = st.attrs[key]; base[key] = lerp(r[0], r[1], R(40 + k++)); } }
  if (st.params) for (const k in st.params) base['p_' + k] = st.params[k];
  base.fit = st.fit ?? 0; if (st.detail) base.detail = st.detail; if (st.detail?.old) base.old = true;     // the fit level and the style's own settings for its parts
  if (st.tone?.roof) base.roofTone = st.tone.roof;     // the roof material a rule's mat: 'tile' becomes in this style (terracotta, slate, ...): the shader cannot be asked for a tone, so these are flat colours
  return painted(base, lot);
}
/*
 * Coloured plaster: a class whose palette is COLOURED takes its wall and trim from the page's palette (sdk/src/shading/palette.js) by slot, grouped by street:
 * the lot's theme seed (lot.theme, else its block) picks a small subset of the slots, the lot's own id picks inside it.
 * the palette recolours every building without regenerating one. `$trim` is the trim's style number for doors, shutters and frames (col: '$trim'); structure never varies.
 */
function painted(base, lot) {
  if (base.palette !== COLOURED) return base;
  if (base.p_coloured === 0) { base.palette = 7; return base; }
  const th = streetTheme(lot.theme ?? hash(lot.blockId ?? 0, 0x7e3)), pick = housePick(th, lot.paint > 0 ? hash(lot.id, lot.paint) : lot.id);   // lot.paint: another pick inside the theme
  if (lot.wallSlot >= 0) pick.wall = lot.wallSlot;   // a wall slot chosen by hand
  base.palette = slotStyle(pick.wall); base.trim = slotStyle(pick.trim); return base;
}
// ---------------------------------------------------------------- the interpreter
export class Deriver {
  constructor(mb, rules, lot, at, lod, inst = null) { this.inst = inst; this.mb = mb; this.rules = rules; this.lot = lot; this.at = at; this.lod = lod; this.poly = lot.poly; this.y = 0; this.prism = null; this.pending = null; this.top = null; this.first = null; this.halt = false; this.fail = false; this.height = 0; this.bc = bayCode(at.bayW); this.fc = floorCode(at.floorH); this.saved = {}; this.rf = null; this.lastPal = at.palette; }
  val(v) { return ev(v, this.at); }
  info(kind, style) { return [kind * 32 + style, this.at.seed8, this.bc, this.fc]; }
  run(name) { const steps = this.rules[name]; if (!steps) return; for (const s of steps) { if (this.halt || this.fail) return; if (typeof s === 'string') this.run(s); else this.op(s); } }
  op(s) {
    const at = this.at, mb = this.mb;
    switch (s.op) {
      case 'set': at[s.name] = ev(s.value, at); break;
      case 'switch': { const r = s.cases[ev(s.on, at)] ?? s.else; if (r) { if (Array.isArray(r)) { for (const q of r) { if (this.halt || this.fail) return; typeof q === 'string' ? this.run(q) : this.op(q); } } else this.run(r); } break; }
      case 'repeat': { const n = Math.max(0, Math.floor(ev(s.n, at))); for (let i = 0; i < n && !this.halt && !this.fail; i++) { at._i = i; for (const q of s.body) { if (this.halt || this.fail) break; typeof q === 'string' ? this.run(q) : this.op(q); } } break; }
      case 'stop': if (this.lod >= (s.lod ?? 1)) this.halt = true; break;
      case 'taper': this.shrink(null, null, ev(s.d, at)); break;
      case 'inset': this.shrink(s.front !== undefined ? ev(s.front, at) : null, s.side !== undefined ? ev(s.side, at) : null, s.all !== undefined ? ev(s.all, at) : null, s.rear !== undefined ? ev(s.rear, at) : null); break;
      case 'extrude': {
        if (this.pending) this.ledge();
        const h = s.floors !== undefined ? Math.max(1, Math.round(ev(s.floors, at))) * at.floorH : ev(s.h, at), y0 = this.y, y1 = y0 + h;
        this.prism = { poly: this.poly, y0, y1 }; this.pending = { poly: this.poly, y: y1 }; this.y = y1; this.height = y1; if (!this.first) this.first = this.poly; if (!this.maxFoot || area(this.poly.p) > area(this.maxFoot.p)) this.maxFoot = this.poly; break; }
      case 'emit': if (this.prism) this.walls(this.prism, s.palette !== undefined ? ev(s.palette, at) : s.as === 'podium' ? at.podiumPalette ?? at.palette : at.palette, s); break;
      case 'roof': this.roof(ev(s.type, at), s); break;
      case 'scatter': this.scatter(s); break;
      case 'attach': this.attach(s); break;
      case 'depth': this.limitDepth(ev(s.max, at)); break;
      case 'save': this.saved[s.name ?? 'a'] = this.poly; break;
      case 'restore': if (this.saved[s.name ?? 'a']) this.poly = this.saved[s.name ?? 'a']; break;
      default: { const f = OPS[s.op] ?? LANDMARK_OPS[s.op] ?? VERNACULAR_OPS[s.op] ?? CLASSICAL_OPS[s.op]; if (f) f(this, s); }
    }
  }
  /** Keep only the part of the footprint within `max` metres of the main street edge (a house is not as deep as its plot). */
  limitDepth(max) {
    const p = this.poly, n = p.t.length; let fl = 0, ax = 0, az = 0, nx = 0, nz = 0;
    for (let i = 0; i < n; i++) if (p.t[i] === 1) { const j = (i + 1) % n, ex = p.p[2 * j] - p.p[2 * i], ez = p.p[2 * j + 1] - p.p[2 * i + 1], L = Math.hypot(ex, ez); if (L > fl) { fl = L; ax = p.p[2 * i]; az = p.p[2 * i + 1]; nx = ez / L; nz = -ex / L; } }
    if (!fl) return; const out = clipHalf(p, -nx, -nz, -(nx * ax + nz * az) + max, 0); let best = null, ba = 0; for (const q of out) { const a = area(q.p); if (a > ba) { ba = a; best = q; } }
    if (best && ba >= 12) this.poly = best;
  }
  shrink(front, side, all, rear = null) {
    const p = this.poly, n = p.t.length, d = all !== null ? all : new Array(n);
    if (all === null && rear !== null && rear !== side) {     // the edges that run parallel to the street frontage but are not on the street are the rear
      let fx = 0, fz = 0, fl = 0; for (let i = 0; i < n; i++) if (p.t[i] === 1) { const j = (i + 1) % n, ex = p.p[2 * j] - p.p[2 * i], ez = p.p[2 * j + 1] - p.p[2 * i + 1], L = Math.hypot(ex, ez); if (L > fl) { fl = L; fx = ex / L; fz = ez / L; } }
      for (let i = 0; i < n; i++) { if (p.t[i] === 1) { d[i] = front; continue; } const j = (i + 1) % n, ex = p.p[2 * j] - p.p[2 * i], ez = p.p[2 * j + 1] - p.p[2 * i + 1], L = Math.hypot(ex, ez) || 1; d[i] = fl > 0 && Math.abs((ex * fx + ez * fz) / L) > 0.75 ? rear : side; }
    } else if (all === null) for (let i = 0; i < n; i++) d[i] = p.t[i] === 1 ? front : side;
    const out = inset(p, d); let best = null, ba = 0; for (const q of out) { const a = area(q.p); if (a > ba) { ba = a; best = q; } }
    if (!best || ba < 12) { this.fail = true; return; } this.poly = best;
  }
  walls(pr, palette, s) {
    const { mb, at } = this, p = pr.poly.p, n = p.length >> 1, plainWalls = !!(s && s.plain !== undefined && ev(s.plain, at)), blankWalls = !!(s && s.blank !== undefined && ev(s.blank, at)), fOff = s && s.fOff !== undefined ? ev(s.fOff, at) : at.fOff || 0, info = this.info(plainWalls ? KIND.plain : blankWalls ? KIND.blank : at.old ? KIND.old : KIND.wall, palette); this.lastPal = palette;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, ax = p[2 * i], az = p[2 * i + 1], bx = p[2 * j], bz = p[2 * j + 1], L = Math.hypot(bx - ax, bz - az); if (L < 0.4) continue;
      mb.wall(ax, az, bx, bz, pr.y0, pr.y1, Math.max(1, Math.round(L / at.bayW)), Math.floor(r2(at.lotId, i, Math.round(pr.y0 * 4), 0x44) * 64), at.floorH, info);
      if (fOff) for (let k = mb.nv - 4; k < mb.nv; k++) mb.fuv[k * 2 + 1] += fOff; }
  }
  ledge() { const pc = this.pending; this.mb.cap(pc.poly.p, pc.y, this.info(KIND.roof, 0)); this.pending = null; }
  roof(type, s = {}) {
    this.roofKind = type; this.roofOver = s.overhang !== undefined ? this.val(s.overhang) : EXT_ROOFS.has(type) ? 0.3 : 0;
    if (this.pending && (EXT_ROOFS.has(type) || ((type === 'gable' || type === 'flat') && (s.ridge || s.pitch !== undefined || s.overhang !== undefined || s.mat !== undefined)))) { roofX(this, s, type); return; }
    const pc = this.pending; if (!pc) return; const { mb, at } = this, p = pc.poly.p, n = p.length >> 1, y = pc.y; this.pending = null; this.top = { poly: pc.poly, y };
    if (type === 'none') return;
    if (type === 'gable' && n === 4 && this.lod < 2) {
      const P = [[p[0], p[1]], [p[2], p[3]], [p[4], p[5]], [p[6], p[7]]], e0 = Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]), e1 = Math.hypot(P[2][0] - P[1][0], P[2][1] - P[1][1]);
      const [A, B, C, D] = e0 >= e1 ? P : [P[1], P[2], P[3], P[0]], sh = Math.min(e0, e1), h = Math.min(sh * 0.36, 4.5), R1 = [(B[0] + C[0]) / 2, y + h, (B[1] + C[1]) / 2], R2 = [(D[0] + A[0]) / 2, y + h, (D[1] + A[1]) / 2], ri = this.info(KIND.roof, 1);
      mb.flatQuad([A[0], y, A[1]], [B[0], y, B[1]], R1, R2, ri); mb.flatQuad([C[0], y, C[1]], [D[0], y, D[1]], R2, R1, ri);
      mb.flatTri([B[0], y, B[1]], [C[0], y, C[1]], R1, this.info(KIND.plain, at.palette)); mb.flatTri([D[0], y, D[1]], [A[0], y, A[1]], R2, this.info(KIND.plain, at.palette)); this.top.y = y + h; this.height = y + h; return;
    }
    mb.cap(p, y, this.info(KIND.roof, 0));
    if ((type === 'parapet' || type === 'gable') && this.lod < 1) {
      const hp = 0.9, th = 0.35, ring = inset(pc.poly, th), pi = this.info(KIND.plain, at.palette);
      for (let i = 0; i < n; i++) { const j = (i + 1) % n, ax = p[2 * i], az = p[2 * i + 1], bx = p[2 * j], bz = p[2 * j + 1]; if (Math.hypot(bx - ax, bz - az) < 0.4) continue; mb.wall(ax, az, bx, bz, y, y + hp, 1, 0, hp, pi); }
      if (ring.length === 1 && ring[0].p.length === p.length) {   // the inner face and the rim, only when the inset kept the same vertices
        const q = ring[0].p;
        for (let i = 0; i < n; i++) { const j = (i + 1) % n, ax = q[2 * i], az = q[2 * i + 1], bx = q[2 * j], bz = q[2 * j + 1]; if (Math.hypot(bx - ax, bz - az) < 0.4) continue;
          mb.wall(bx, bz, ax, az, y, y + hp, 1, 0, hp, this.info(KIND.roof, 0));
          mb.flatQuad([p[2 * i], y + hp, p[2 * i + 1]], [q[2 * i], y + hp, q[2 * i + 1]], [q[2 * j], y + hp, q[2 * j + 1]], [p[2 * j], y + hp, p[2 * j + 1]], pi); }
      }
    }
  }
  scatter(s) {
    if (!this.top || this.lod >= 1) return; const { mb, at } = this, poly = this.top.poly, A = area(poly.p), count = Math.min(14, Math.floor(A / ev(s.per, at)) + (s.kind === 'mast' && A > 150 ? 0 : 0)); if (count <= 0) return;
    const ob = obb(poly.p), y = this.top.y + (this.top.y > this.prism.y1 ? 0 : 0), pi = this.info(KIND.plain, 7);
    for (let k = 0; k < count; k++) {
      const u = (r2(at.lotId, k, 0x61, s.kind === 'mast' ? 1 : 0) * 2 - 1) * (ob.hu - 2), v = (r2(at.lotId, k, 0x62, s.kind === 'mast' ? 1 : 0) * 2 - 1) * (ob.hv - 2), x = ob.cx + ob.ux * u + ob.vx * v, z = ob.cz + ob.uz * u + ob.vz * v;
      const sx = s.kind === 'mast' ? 0.5 : 1.2 + r2(at.lotId, k, 0x63) * 2.2, sz = s.kind === 'mast' ? 0.5 : 1.0 + r2(at.lotId, k, 0x64) * 1.6, hgt = s.kind === 'mast' ? 5 + r2(at.lotId, k, 0x65) * 9 : 0.9 + r2(at.lotId, k, 0x65) * 1.4, yaw = Math.atan2(ob.uz, ob.ux);
      const c = Math.cos(yaw), sn = Math.sin(yaw), hx = sx / 2 + 0.6, hz = sz / 2 + 0.6; let ok = true;
      for (const [qx, qz] of [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]]) if (!pointIn(poly.p, x + qx * c - qz * sn, z + qx * sn + qz * c)) { ok = false; break; }
      if (ok) mb.box(x, z, sx, sz, yaw, y, y + hgt, pi);
    }
  }
  attach(s) {
    if (this.lod >= 1 || s.kind !== 'awning' || !this.first || r2(this.at.lotId, 0x77, 0x13) > ev(s.chance, this.at)) return;
    const p = this.first.p, t = this.first.t, n = t.length, { mb, at } = this, yb = Math.min(3.1, at.floorH * 0.85), info = this.info(KIND.awning, at.seed8 & 7);
    for (let i = 0; i < n; i++) {
      if (t[i] !== 1) continue; const j = (i + 1) % n, ax = p[2 * i], az = p[2 * i + 1], bx = p[2 * j], bz = p[2 * j + 1], L = Math.hypot(bx - ax, bz - az); if (L < 6) continue;
      if (kitOn(this)) { const ed = { ax, az, bx, bz, L, ux: (bx - ax) / L, uz: (bz - az) / L, nx: (bz - az) / L, nz: -(bx - ax) / L, i }, nA = Math.max(1, Math.round((L * 0.72) / 3)), wA = (L * 0.72) / nA; for (let q = 0; q < nA; q++) awningFit(this, ed, L * 0.14 + wA * (q + 0.5), yb, wA - 0.06, 1.5, at.seed8 & 7, { k: i * 16 + q }); continue; }
      const nx = (bz - az) / L, nz = -(bx - ax) / L, m = L * 0.14, x0 = ax + (bx - ax) * 0.14, z0 = az + (bz - az) * 0.14, x1 = bx - (bx - ax) * 0.14, z1 = bz - (bz - az) * 0.14, dp = 1.5;
      mb.flatQuad([x0, yb, z0], [x1, yb, z1], [x1 + nx * dp, yb - 0.55, z1 + nz * dp], [x0 + nx * dp, yb - 0.55, z0 + nz * dp], info, L - 2 * m, 0);
    }
  }
}

/** Derive one building into the mesh builder. Returns { height, floors } or null when the lot gave nothing. lod 2 is a single box. */
/** The building class of a zone: the style's class for its density kind ('london-terrace/mid'), or the plain kind table of the original city. */
export const classOf = (G, zone) => G.styles[zone.style ? zone.style + '/' + zone.kind : zone.kind] ?? G.styles[zone.kind] ?? G.styles.mid;
export function deriveBuilding(P, lot, lod, mb, inst = null) {
  const G = P.grammar, st = classOf(G, lot.zone), at = lotAttributes(st, lot);
  if (lod >= 2) {
    if (lot.plaza) return null;
    const small = inset(lot.poly, at.setS * 0.6 + 0.5); if (!small.length) return null; let best = small[0]; for (const q of small) if (area(q.p) > area(best.p)) best = q;
    const ob = obb(best.p), q = [], c = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (const [a, b] of c) q.push(ob.cx + ob.ux * a * ob.hu + ob.vx * b * ob.hv, ob.cz + ob.uz * a * ob.hu + ob.vz * b * ob.hv);
    const h = at.floors * at.floorH, poly = mk(q), d = new Deriver(mb, G.rules, lot, at, 2); d.prism = { poly, y0: 0, y1: h }; d.walls(d.prism, at.palette); mb.cap(q, h, d.info(KIND.roof, 0)); return { height: h, floors: at.floors };
  }
  const d = new Deriver(mb, G.rules, lot, at, lod, inst); mb.wk = weatherCode(at); d.run(lot.plaza ? (st.plaza ?? 'plaza') : G.rules[at.type] ? at.type : 'Lot');
  if (d.pending) mb.cap(d.pending.poly.p, d.pending.y, d.info(KIND.roof, 0));
  mb.wk = 0; if (inst?.glows && d.glows?.length) inst.glows.push(...d.glows);      // lantern slots (vernacular.js): [x, y, z, kind] records the page lights
  if (d.fail && !d.prism) return null;
  return { height: d.height, floors: at.floors };
}
void bbox; void centroid;
