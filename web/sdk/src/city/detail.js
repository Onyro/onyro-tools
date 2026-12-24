// the facade's frames, doors, shutters, railings, drainpipes, air-conditioners, awnings and signs are not drawn here. They are the Library's kit parts (sdk/src/recipes/kit/detail.js, called by name: window, door, shutter, railing, drainpipe, acUnit, awning, sign), written into the building's own mesh. Improve a part once and every building and every ship has it. How a call reads: put(d, 'window', { width, height }, edge, c, y, { cols }) builds the part (cached by its name, knobs and level of detail), turns it into the edge's frame (x along the wall, z out) and writes its triangles into the mesh builder with the facade shader's own vertex codes: each ROLE of the part (frame, body, glass, metal, accent, accent2, stain) becomes a flat colour of the wall palette (plain) or an accent colour (awning kind), so the colours stay the style's and the palette's (rule: leave colours alone) and there is no new shader. The second stripe is the awning kind with fuv.x = 1 (the shader's own cream stripe). The attributes it reads, per building (the building recipe's dials, or the style): age, wet, care and damage (-> the kit's knobs of the same names), wealth and climate (-> which parts, and in what style): wealth 0 poor.. 1 rich rich: wrought railings with scrolls and finials, lintels, panelled doors, scalloped awnings, rainwater heads; poor: plain bars, window air-conditioners, plank doors climate hot: air-conditioners and awnings and shutters up, drainpipes down; wet: drainpipes and gutters up, air-conditioners down; cold: few air-conditioners, no awnings, more gutters A style says what its details are in its `detail` object (styles/*.js): { window: {...kit knobs}, door, shutter, sign, ac, awning, railing, drain: chance, frames: 0|1, climate }. Nothing is per scene. Levels (the grammar's `fit`): 0 none (the old flat patches and quads, bit for bit), 1 mid (the kit at its mid level), 2 hero (every hinge and latch). Only the near level of detail (lod 0) draws them; a far chunk drops them. Determinism: the kit uses Math.sin and Math.cos for arcs, so the endless city keeps fit 0 by default (its chunk hashes must match across machines); the building recipe turns it on.
import { buildKitPart } from '../recipes/kit/parts.js';
import { ROLE, attrsOf } from '../recipes/kit/detail.js';
import { r2 } from './rng.js';
import * as G from './parts.js';
const { COL, accent, plain } = G;

const ROLE_OF = Object.fromEntries(Object.entries(ROLE).map(([k, v]) => [v, k]));
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const CACHE = new Map(), CAP = 1500;
/** what the kit wrote since the last reset: { part: { n (parts), tris } }, for the budget (the stills and the lab log read it) */
export const kitStats = {};
const count = (id, tris) => { const q = (kitStats[id] ??= { n: 0, tris: 0 }); q.n++; q.tris += tris; };

/* the grammar's fit level above 0, and the near level of detail only */
export const kitOn = (d) => !!d.at.fit && d.lod < 1;
/** how high the near mesh reaches (m) at fit 1: street level and the floors above it; fit 2 has the whole facade */
export const NEAR = 14;
export const kitAt = (d, y) => kitOn(d) && (d.at.fit >= 2 || y < (d.at.nearH ?? NEAR));
/** the kit's level of detail for the grammar's fit: 1 mid (fit 1), 0 hero (fit 2) */
const kitLod = (d) => (d.at.fit >= 2 ? 0 : 1);
/* a seed bucket 0..7 from the lot and a key: a building's copies of a part come from eight of them, so a street looks varied and the cache hits */
export const seedOf = (d, k, salt = 0x4b) => Math.floor(r2(d.at.lotId, k, salt) * 8);
/** the style's own settings for a part (its `detail` object), {} when it says nothing */
export const detailOf = (d, name) => d.at.detail?.[name] ?? {};

/** what the dials say about this building as numbers the ops use: wealth, wet, age, care, damage, and the climate's multipliers on each family of parts */
export function moodOf(d) {
  const at = d.at, wealth = clamp(at.wealth ?? 0.5, 0, 1), climate = at.climate ?? at.detail?.climate ?? 'temperate', C = { hot: { ac: 1.6, awn: 1.3, shut: 1.2, drain: 0.4 }, wet: { ac: 0.6, awn: 0.8, shut: 1, drain: 1.8 }, cold: { ac: 0.3, awn: 0.5, shut: 0.8, drain: 1.4 }, temperate: { ac: 1, awn: 1, shut: 1, drain: 1 } }[climate] ?? { ac: 1, awn: 1, shut: 1, drain: 1 };
  return { wealth, climate, ...C, age: clamp(at.age ?? 0.3, 0, 1), wet: clamp(at.wet ?? 0.25, 0, 1), care: clamp(at.care ?? 0.3, 0, 1), damage: clamp(at.damage ?? 0, 0, 1) };
}
/** the kit's attribute knobs for this building (read through the kit's own attrsOf, so a store reader works the same) */
const attrKnobs = (d) => { const m = moodOf(d); return attrsOf({ age: m.age, wet: m.wet, damage: m.damage, care: m.care }); };

/** one kit part as a finished mesh in the part's own frame (x along the wall, y up, z out), cached by name, knobs and level */
export function kitMesh(id, params, lod) {
  const key = id + '|' + JSON.stringify(params) + '|' + lod; let m = CACHE.get(key);
  if (!m) { if (CACHE.size > CAP) CACHE.clear(); m = buildKitPart(id, params, { lod, labels: ROLE }); CACHE.set(key, m); }
  return m;
}
/** the colours a building gives each role: frame (painted trim), body (the wall's own palette), glass and metal (dark), accent and accent2 (the awning colour and its stripe), stain (rust and damp) */
export function coloursOf(d, o = {}) {
  const at = d.at, sd = at.seed8, col = o.accent ?? o.frame ?? COL.white;
  return { frame: accent(o.frame ?? COL.white, sd), body: o.body ?? plain(o.pal ?? at.palette, sd), glass: accent(COL.dark, sd), metal: o.metal ?? accent(COL.dark, sd), accent: accent(col, sd), accent2: accent(col, sd), stain: plain(5, sd), ...(o.roles ?? {}) };
}
/**
 * Write a kit mesh into the building's mesh builder. o0 = the part's origin in the world (x, y, z), u = the unit direction of its x axis (along the wall), n = the unit direction of its z axis (out of the wall), both in the plan (x, z).
 * cols maps each role to a vertex info ([kind * 32 + style, seed, bay code, floor code]); the role accent2 takes fuv.x = 1 (the shader's second stripe). Returns the number of triangles written.
 */
export function writeKit(mb, mesh, o0, u, n, cols) {
  const base = mb.nv, N = mesh.pos.length / 3, mirror = u[0] * n[1] - n[0] * u[1] < 0, infos = new Map();
  for (let v = 0; v < N; v++) {
    const lx = mesh.pos[3 * v], ly = mesh.pos[3 * v + 1], lz = mesh.pos[3 * v + 2], nx = mesh.nrm[4 * v] / 127, ny = mesh.nrm[4 * v + 1] / 127, nz = mesh.nrm[4 * v + 2] / 127, lab = mesh.info[4 * v];
    let rl = infos.get(lab); if (!rl) { const role = ROLE_OF[lab] ?? 'body', inf = cols[role] ?? cols.body; infos.set(lab, (rl = { inf, fu: role === 'accent2' ? 1 : 0 })); }
    mb.v(o0[0] + u[0] * lx + n[0] * lz, o0[1] + ly, o0[2] + u[1] * lx + n[1] * lz, u[0] * nx + n[0] * nz, ny, u[1] * nx + n[1] * nz, rl.fu, 0, rl.inf[0], rl.inf[1], rl.inf[2], rl.inf[3]);
  }
  const I = mesh.idx; for (let t = 0; t < I.length; t += 3) { if (mirror) mb.tri(base + I[t], base + I[t + 2], base + I[t + 1]); else mb.tri(base + I[t], base + I[t + 1], base + I[t + 2]); }
  return I.length / 3;
}
/**
 * Put a kit part on a wall edge: `e` an edge of edgesOf (its frame), `c` the distance along it from its start (m), `y` the world height of the part's origin, `lift` how far off the wall (m).
 * params are the kit's knobs; the building's attributes and a seed bucket are added. o.cols = coloursOf(...). Returns false when the kit is off.
 */
export function put(d, id, params, e, c, y, o = {}) {
  if (!kitAt(d, y)) return false;
  const P = { seed: seedOf(d, o.k ?? 0, o.salt ?? 0x4b), spread: 0.05, ...attrKnobs(d), ...params }, mesh = kitMesh(id, P, o.lod ?? kitLod(d));
  const lift = o.lift ?? 0, ox = e.ax + e.ux * c + e.nx * lift, oz = e.az + e.uz * c + e.nz * lift;
  count(id, writeKit(d.mb, mesh, [ox, y, oz], [e.ux, e.uz], [e.nx, e.nz], o.cols ?? coloursOf(d, o)));
  return true;
}
/** a railing along the polyline of a balcony in the edge's own frame: from the wall at the start, out, along the front, back to the wall. Called with the slab's depth and the span A -> B (metres). */
export function balconyRail(d, e, a0, a1, y, depth, kind, h, k) {
  if (!kitAt(d, y) || kind === 'solid' || kind === 'none') return false;
  const m = moodOf(d), det = detailOf(d, 'railing'), style = kind === 'glass' ? 'tube' : det.style ?? 'wrought', dd = Math.max(depth - 0.04, 0.05), L = a1 - a0, bars = kind === 'bars';
  const path = depth > 0.3 ? [[0, 0, 0], [0, 0, dd], [L, 0, dd], [L, 0, 0]] : [[0, 0, dd], [L, 0, dd]], rich = m.wealth > 0.55;
  const P = { style, height: h * 0.95, path: undefined, postSpacing: det.postSpacing ?? 1.3, spacing: bars ? 0.07 : det.spacing ?? 0.12, finial: rich && !bars ? 1 : 0, scroll: rich && !bars ? 1 : 0, rails: 3 };
  const mesh = (() => { const kp = { seed: seedOf(d, k, 0x51), spread: 0.04, ...attrKnobs(d), ...P }, key = 'railing|' + JSON.stringify(kp) + '|' + JSON.stringify(path.map((p) => p.map((v) => +v.toFixed(2)))) + '|' + kitLod(d);
    let q = CACHE.get(key); if (!q) { if (CACHE.size > CAP) CACHE.clear(); q = buildKitPart('railing', kp, { lod: kitLod(d), labels: ROLE, path }); CACHE.set(key, q); } return q; })();
  const cols = coloursOf(d, { frame: det.colour ?? COL.dark, metal: bars ? accent(COL.white, d.at.seed8) : accent(det.colour ?? COL.dark, d.at.seed8) });
  count('railing', writeKit(d.mb, mesh, [e.ax + e.ux * a0, y, e.az + e.uz * a0], [e.ux, e.uz], [e.nx, e.nz], cols)); return true;
}

// ------------------------------------------------------------------------------------------------ the ops' fittings: each one is a kit part with the style's settings and the building's mood
const R = (d, k, salt) => r2(d.at.lotId, k, salt);
const colourOf = (v, dflt) => (v === undefined || v === null || (typeof v === 'number' && Number.isNaN(v)) ? dflt : v);

/** a window frame with its sill (and lintel and surround) round an opening w x h whose bottom centre is c along the edge at height y0; glass 1 draws the pane (a shader window needs none) */
export function windowFit(d, e, c, y0, w, h, o = {}) {
  if (!kitOn(d)) return false;
  const m = moodOf(d), W = detailOf(d, 'window'), P = { width: w, height: h, glass: o.glass ?? 0, style: 'casement', surround: o.surround ?? 0.07, sill: 0.11, lintel: m.wealth > 0.6 ? 1 : 0, cols: 2, rows: 2, bars: 0, ...W, ...(o.params ?? {}) };
  if (W.chance !== undefined && R(d, o.k ?? 0, 0x61) > W.chance) return false;
  return put(d, 'window', P, e, c, y0, { k: o.k, salt: 0x62, lift: o.lift, cols: coloursOf(d, { frame: colourOf(o.frame, COL.white), pal: o.pal }) });      // lift: out of the wall (a frame in front of a stone opening's dark panel)
}
/** a pair of shutters (or one) hung either side of a window: centre c, the leaves gap apart (m), height h from y0 */
export function shutterFit(d, e, c, y0, h, gap, leaf, col, o = {}) {
  if (!kitOn(d)) return false;
  const m = moodOf(d), S = detailOf(d, 'shutter'), P = { pair: 2, gap, width: leaf, height: h, style: m.wealth > 0.5 ? 'louvred' : 'plank', open: 0, ...S, ...(o.params ?? {}) };
  if (R(d, o.k ?? 0, 0x63) < (d.at.old ? 0.3 : 0.12) * m.care) P.open = 40 + 60 * R(d, o.k ?? 0, 0x64);                 // a neglected house leaves a pair swung open
  return put(d, 'shutter', P, e, c, y0, { k: o.k, salt: 0x65, cols: coloursOf(d, { frame: colourOf(col, COL.green) }) });
}
/** a door in its case on the bay at c, standing on y0 */
export function doorFit(d, e, c, y0, w, h, col, o = {}) {
  if (!kitOn(d)) return false;
  const m = moodOf(d), D = detailOf(d, 'door'), P = { width: w, height: h, style: m.wealth > 0.55 ? 'panelled' : 'plank', surround: o.surround ? 0.12 : 0.05, step: 0, fanlight: m.wealth > 0.75 && h > 2.2 ? 0.35 : 0, arch: 0, handle: 1, ...D, ...(o.params ?? {}) };
  return put(d, 'door', P, e, c, y0, { k: o.k, salt: 0x66, cols: coloursOf(d, { frame: colourOf(col, COL.dark), accent: colourOf(col, COL.dark), pal: o.pal, roles: o.roles }) });      // o.roles: infos by role (a barn's bare timber)
}
/** an awning over the bay at c, its top edge fixed at height y, width w, reaching out `depth` */
export function awningFit(d, e, c, y, w, depth, col, o = {}) {
  if (!kitOn(d)) return false;
  const m = moodOf(d), A = detailOf(d, 'awning'), rich = m.wealth > 0.5, P = { width: w, projection: depth, drop: 0.55 + 0.2 * R(d, o.k ?? 0, 0x67), valance: 0.2, style: 'sloped', stripes: R(d, o.k ?? 0, 0x68) < 0.5 ? 1 : 0, scallop: rich ? 1 : 0, ribs: clamp(Math.round(w / 0.6), 2, 8), ...A, ...(o.params ?? {}) };
  const roll = R(d, o.k ?? 0, 0x69) < (o.rolled ?? 0); if (roll) P.style = 'rolled';
  return put(d, 'awning', P, e, c, y, { k: o.k, salt: 0x6a, cols: coloursOf(d, { accent: colourOf(col, COL.red), frame: colourOf(col, COL.red) }) });
}
/** an air-conditioner on the wall at c, its bottom on y0 */
export function acFit(d, e, c, y0, o = {}) {
  if (!kitOn(d)) return false;
  const m = moodOf(d), A = detailOf(d, 'ac'), P = { style: m.wealth < 0.3 && R(d, o.k ?? 0, 0x6b) < 0.5 ? 'window' : 'wall', width: 0.7 + 0.25 * R(d, o.k ?? 0, 0x6c), ...A, ...(o.params ?? {}) };
  return put(d, 'acUnit', P, e, c, y0, { k: o.k, salt: 0x6d, cols: coloursOf(d, { body: plain(o.pal ?? 7, d.at.seed8) }) });
}
/** a sign on the wall at c, its mount at y0: a blade sign hung from a bracket, or a plate */
export function signFit(d, e, c, y0, w, h, col, o = {}) {
  if (!kitOn(d)) return false;
  const S = detailOf(d, 'sign'), P = { style: 'blade', width: clamp(w, 0.3, 1.2), height: clamp(h, 0.3, 1.2), bracket: 0.55, hang: 0.1, ...S, ...(o.params ?? {}) };
  return put(d, 'sign', P, e, c, y0, { k: o.k, salt: 0x6e, cols: coloursOf(d, { accent: colourOf(col, COL.red), frame: colourOf(o.frame, COL.dark) }) });
}
/* a wall lamp on its wrought bracket at c, the arm at y; a lantern slot [x, y, z, 3] goes into d.glows so the page lights it at dusk (as the vernacular lanterns) */
export function lampFit(d, e, c, y, o = {}) {
  if (!kitOn(d)) return false;
  const m = moodOf(d), Lp = detailOf(d, 'lamp'), P = { style: m.wealth > 0.7 && R(d, o.k ?? 0, 0x74) < 0.3 ? 'globe' : 'lantern', reach: 0.55 + 0.15 * R(d, o.k ?? 0, 0x75), size: 0.42, drop: 0.08, scroll: m.wealth > 0.25 ? 1 : 0, ...Lp, ...(o.params ?? {}) };
  if (!put(d, 'wallLamp', P, e, c, y, { k: o.k, salt: 0x76, cols: coloursOf(d, { metal: accent(COL.dark, d.at.seed8) }) })) return false;
  const z = P.reach - 0.06, yl = y - P.drop - P.size * 0.5; (d.glows ??= []).push(e.ax + e.ux * c + e.nx * z, yl, e.az + e.uz * c + e.nz * z, 3); return true;
}
/* a flower pot (or a trough) standing on y at c, against the wall: geraniums on a sill, a step or beside a door; body terracotta (the brick palette), leaves green, flowers red */
export function potFit(d, e, c, y, o = {}) {
  if (!kitOn(d)) return false;
  const Pt = detailOf(d, 'pot'), P = { style: 'pot', radius: 0.12 + 0.05 * R(d, o.k ?? 0, 0x77), height: 0.16 + 0.08 * R(d, o.k ?? 0, 0x78), plant: R(d, o.k ?? 0, 0x79) < 0.82 ? 'geranium' : 'herb', bloom: 0.5 + 0.5 * R(d, o.k ?? 0, 0x7a), ...Pt, ...(o.params ?? {}) };
  return put(d, 'pot', P, e, c, y, { k: o.k, salt: 0x7b, lift: o.lift ?? 0, cols: coloursOf(d, { body: plain(0, d.at.seed8), frame: COL.green, accent: colourOf(o.flower, COL.red) }) });
}
/** the rainwater pipe from the eave of the prism at height `top` down to the ground at `y0`, at c along the edge; a pitched roof has an eave and a gutter, a flat one a rainwater head */
export function drainFit(d, e, c, top, y0, o = {}) {
  if (!kitOn(d) || (d.at.fit < 2 && top > (d.at.nearH ?? NEAR) + 2)) return false;
  if ((d.drainN ?? 0) >= 3) return false; d.drainN = (d.drainN ?? 0) + 1;
  const m = moodOf(d), D = detailOf(d, 'drain'), pitched = o.pitched, dir = c > e.L / 2 ? -1 : 1, rich = m.wealth > 0.6;
  const P = { height: Math.max(1.6, top - y0), radius: rich ? 0.05 : 0.04, section: rich ? 'round' : R(d, o.k ?? 0, 0x6f) < 0.3 ? 'square' : 'round', eave: pitched ? o.eave ?? 0.3 : 0, gutter: pitched ? Math.min(e.L - 0.8, 4.5) : 0, gutterSide: dir > 0 ? 'right' : 'left', hopper: !pitched || rich ? 1 : 0, shoe: 1, ...D, ...(o.params ?? {}) };
  return put(d, 'drainpipe', P, e, c, y0, { k: o.k, salt: 0x70, cols: coloursOf(d, { metal: accent(rich ? COL.dark : COL.white, d.at.seed8) }) });
}
