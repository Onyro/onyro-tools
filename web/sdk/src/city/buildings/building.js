// building.js: a split/shape grammar for buildings of any region and era. type + style pack + footprint + seed + knobs → massing → facades → bays → openings and elements → roofs. The grammar never branches on a style's name: styles are data packs (building-styles.js, styles/*.js) and building types are data too (building-types.js). Three LODs come out of one pass: 0 near (real openings, reveals, frames, glass, shutters, trims, verandas, chimneys, gutters...), 1 mid (massing with eaves, openings painted in the shader), 2 far (one shell, one material). createStreet() merges buildings per cell, LOD and material. Methods only: CGA shape grammar and split rules (Müller, Wonka, Haegler, Ulmer, Van Gool 2006); Houdini labs building generator (floors → bays → modules); roof tiers as clipped plane sets.

import { buildingKnobs, packSchema, ENUMS, registerStyle, listStyles, describeStyle, getStyle, resolveKnobs, pickColours, toLinear,
  climateWeights, REC_TEXELS, REC_PER_ROW, TABLE_W } from './building-styles.js';
import { createMaterials } from './building-materials.js';
import { skylineGeometry, lotShell, SKY } from '../city-skyline.js';
import { CITY_STREAM, TIER_WORDS, ringEdges, ringOf, ringCounts, fitBudget, blockKey, lotsSig, nearFirst, viewFirst, runSlice, pageRingK, pageTier, cityCap } from '../city-rings.js';
import { createWear, buildingWearKnobs as wearKnobs } from '../../materials/weathering.js';
import { mulberry } from '../../recipes/util.js';
import { TYPES, getType, listTypes, defaultFootprint } from './building-types.js';
import { scifiFacade, scifiRoof, scifiRecipe, SCIFI_RECIPES, filletPoly, insetPoly } from './scifi.js';
import { towerMassing, towerRecipe } from './towers.js';
import { ancientRecipe, ANCIENT_RECIPES } from './ancient.js';
import { curvedRecipe, CURVED_RECIPES } from './curved.js';
import { recipeKnobTable } from './recipe-knobs.js';
import { sacredRecipe, SACRED_RECIPES } from './sacred.js';
import { fortRecipe, FORT_RECIPES } from './fort.js';
import { tensileRecipe, TENSILE_RECIPES } from './tensile.js';
import { carvedRecipe, CARVED_RECIPES } from './carved.js';
import { waterRecipe, WATER_RECIPES } from './waterside.js';
import { hallRecipe, HALL_RECIPES } from './halls.js';
import { industryRecipe, INDUSTRY_RECIPES } from './industry.js';
import { imperialRecipe, IMPERIAL_RECIPES } from './imperial.js';
import { medievalRecipe, MEDIEVAL_RECIPES } from './medieval.js';
import { spaceRecipe, SPACE_RECIPES } from './space.js';
// recipes whose roofs (domes, cones, earthworks) take the type's or pack's covering instead of the flat-roof one
const KEEP_COVER = new Set([...CURVED_RECIPES, ...SACRED_RECIPES, ...FORT_RECIPES, ...TENSILE_RECIPES, ...CARVED_RECIPES, ...WATER_RECIPES, ...HALL_RECIPES, ...INDUSTRY_RECIPES, ...IMPERIAL_RECIPES, ...MEDIEVAL_RECIPES, ...SPACE_RECIPES, 'domechurch', 'capitol']);
import tuscan from '../styles/packs/tuscan.js';
import english from '../styles/packs/english.js';
import cycladic from '../styles/packs/cycladic.js';
import { noise2l as noise2lS } from '../../attrs/noise.js';

export { buildingKnobs, packSchema, ENUMS, registerStyle, listStyles, describeStyle, wearKnobs, TYPES, listTypes };
for (const p of [tuscan, english, cycladic]) registerStyle(p);
export const LOD = { NEAR: 0, MID: 1, FAR: 2 };
const MATS = ['masonry', 'roof', 'wood', 'glass', 'metal', 'paving'];

// ---- small vector helpers (3D arrays; 2D footprints are [x, z]) -------------------------------------------------
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ihash = (a, b = 0, c = 0) => {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const vnoise2 = (x, y, s) => noise2lS(x, y, ihash, s);
const area2 = p => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const inPoly = (p, x, z) => {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[i], b = p[j];
    if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
};
const rectPoly = (c, ax, aw, a0, a1, w0, w1) => {
  const P = (a, w) => [c[0] + ax[0] * a + aw[0] * w, c[1] + ax[1] * a + aw[1] * w];
  const p = [P(a0, w0), P(a1, w0), P(a1, w1), P(a0, w1)]; if (area2(p) < 0) p.reverse(); return p;
};

// ---- record table: one RGBA32F texture shared by every building and material --------------------------------------
class RecordTable {
  constructor(THREE, TSL, rows = 64) {
    this.THREE = THREE; this.TSL = TSL; this.rows = rows; this.next = 0; this.free = []; this.nodes = []; this.dirty = false;
    this.data = new Float32Array(TABLE_W * rows * 4); this.tex = this.makeTex();
  }
  makeTex() {
    const T = this.THREE, t = new T.DataTexture(this.data, TABLE_W, this.rows, T.RGBAFormat, T.FloatType);
    t.magFilter = t.minFilter = T.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t;
  }
  load(coord) { const n = this.TSL.textureLoad(this.tex, coord); this.nodes.push(n); return n; }
  alloc() { if (this.free.length) return this.free.pop(); if (this.next >= this.rows * REC_PER_ROW) this.grow(); return this.next++; }
  release(ids) { for (const i of ids) this.free.push(i); }
  grow() {
    const rows = this.rows * 2, d = new Float32Array(TABLE_W * rows * 4); d.set(this.data);
    this.data = d; this.rows = rows; const old = this.tex; this.tex = this.makeTex();
    for (const n of this.nodes) n.value = this.tex; old.dispose();
  }
  write(id, texels) {
    let o = (Math.floor(id / REC_PER_ROW) * TABLE_W + (id % REC_PER_ROW) * REC_TEXELS) * 4;
    for (const t of texels) { this.data[o] = t[0]; this.data[o + 1] = t[1]; this.data[o + 2] = t[2]; this.data[o + 3] = t[3]; o += 4; }
    this.dirty = true;
  }
  flush() { if (this.dirty) { this.tex.needsUpdate = true; this.dirty = false; } }
}

const systems = new WeakMap();
export function buildingSystem(THREE, TSL) {
  let s = systems.get(THREE); if (s) return s;
  const { uniform } = TSL;
  const table = new RecordTable(THREE, TSL);
  const wear = createWear({ THREE, TSL });
  const sky = {
    zenith: uniform(new THREE.Color(0.18, 0.36, 0.72)), horizon: uniform(new THREE.Color(0.62, 0.72, 0.82)),
    ground: uniform(new THREE.Color(0.16, 0.14, 0.11)), sunDir: uniform(new THREE.Vector3(0.4, 0.8, 0.3).normalize()),
    sunColor: uniform(new THREE.Color(1, 0.95, 0.86)), exposure: uniform(1),
  };
  const materials = createMaterials({ THREE, TSL, wear, table, sky });
  s = {
    THREE, TSL, table, wear, sky, materials, interior: materials.interior,
    setSky({ zenith, horizon, ground, sunDir, sunColor, exposure } = {}) {
      const c = (u, v) => { if (v) Array.isArray(v) ? u.value.setRGB(...v) : u.value.copy(v); };
      c(sky.zenith, zenith); c(sky.horizon, horizon); c(sky.ground, ground); c(sky.sunColor, sunColor);
      if (sunDir) (Array.isArray(sunDir) ? sky.sunDir.value.set(...sunDir) : sky.sunDir.value.copy(sunDir)).normalize();
      if (exposure != null) sky.exposure.value = exposure;
    },
  };
  systems.set(THREE, s); return s;
}

// ---- geometry builder ---------------------------------------------------------------------------------------------
// One vertex = pos (3) + nrm (3) + a0 (4) floats, in every material's geometry. See ATTRIBUTES.md.
//  pos:  P, m, building or district space; written by every recipe through GB, read by three and all six materials
//  nrm:  N, unit vector, points out (in for concave tiles and walk-in inner faces); read by lighting and bump
//  a0.x: uv.x (u), m along the surface (glass: 0..1 across the pane); written by recipes, read by every pattern
//  a0.y: uv.y (v), m up the surface, kept positive on flat tops (z + 4096); glass: 0..1 up the pane
//  a0.z: record (new), the facade's row in the record table, +0.25 on hero geometry; written as a local facade index and
//        remapped to the table row by createBuilding; read by reader() and heroHide() in building-materials.js
//  a0.w: kind (new), a per-material packed code (see the encoders below and each material's header); read by that material
export class GB {
  constructor(flushAt = 0) { this.pos = []; this.nrm = []; this.a0 = []; this.idx = []; this.flushAt = flushAt; this.base = 0; this.segs = null; }
  /*
 * with flushAt (vertices) the arrays are cut into Float32 and Uint32 segments between primitives (maybeFlush, called by the
 * street's cellOf), vertex numbers stay global (base + this vertex), pack() joins the segments. Building GBs never set it: their code reads gb.pos by index.
 */
  get count() { return this.base + this.pos.length / 3; }
  maybeFlush() { if (this.flushAt && this.pos.length > this.flushAt * 3) this.flush(); }
  flush() { if (!this.pos.length) return; (this.segs ??= []).push({ pos: new Float32Array(this.pos), nrm: new Float32Array(this.nrm), a0: new Float32Array(this.a0), idx: new Uint32Array(this.idx) }); this.base += this.pos.length / 3; this.pos = []; this.nrm = []; this.a0 = []; this.idx = []; }
  vert(p, n, u, v, rec, kind) { this.pos.push(p[0], p[1], p[2]); this.nrm.push(n[0], n[1], n[2]); this.a0.push(u, v, rec, kind); }
  poly(pts, n, uvs, rec, kind) { /* planar polygon, fan from vertex 0; winding faces n */
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]);
    }
    const order = pts.map((_, i) => i); if (nx * n[0] + ny * n[1] + nz * n[2] < 0) order.reverse();
    const base = this.count;
    for (const i of order) this.vert(pts[i], n, uvs[i][0], uvs[i][1], rec, kind);
    for (let i = 1; i < pts.length - 1; i++) this.idx.push(base, base + i, base + i + 1);
  }
  box(c, ex, ey, ez, rec, kind, uvFn, skip) {
    const ax = [ex, ey, ez], names = ['x', 'y', 'z'];
    for (let k = 0; k < 3; k++) for (const s of [1, -1]) {
      if (skip && skip.includes((s > 0 ? '+' : '-') + names[k])) continue;
      const a = ax[k], o1 = ax[(k + 1) % 3], o2 = ax[(k + 2) % 3], f = add(c, mul(a, s));
      const pts = [sub(sub(f, o1), o2), sub(add(f, o1), o2), add(add(f, o1), o2), add(sub(f, o1), o2)];
      const n = norm(mul(a, s));
      this.poly(pts, n, pts.map(p => uvFn(p, n)), rec, kind);
    }
  }
  // box between two points with a square-ish section; up hint picks the section orientation
  beam(p0, p1, hw, hh, rec, kind, uvFn = (p, n) => [p[0] + p[2], p[1]], up = [0, 1, 0]) {
    const d = sub(p1, p0), L = len(d), dn = norm(d);
    let side = cross(dn, up); if (len(side) < 1e-4) side = cross(dn, [1, 0, 0]); side = norm(side);
    const u2 = norm(cross(side, dn));
    this.box(mul(add(p0, p1), 0.5), mul(dn, L / 2), mul(u2, hh), mul(side, hw), rec, kind, uvFn, null);
  }
  // uvST: [s, t0, t1, width] puts roof coordinates on the surface (tiles share the shader's tile grid)
  cyl(p0, p1, r, seg, rec, kind, { a0 = 0, a1 = Math.PI * 2, caps = false, r1 = null, inside = false, uvST = null } = {}) {
    const d = norm(sub(p1, p0)), L = len(sub(p1, p0)), rb = r1 ?? r;
    const ref = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const b1 = norm(cross(d, ref)); let b2 = cross(b1, d); if (b2[1] < -1e-6) b2 = mul(b2, -1);
    const base = this.count, full = Math.abs(a1 - a0 - Math.PI * 2) < 1e-6, n = full ? seg : seg + 1;
    for (let i = 0; i < n; i++) {
      const a = a0 + (a1 - a0) * i / seg, dir = add(mul(b1, Math.cos(a)), mul(b2, Math.sin(a)));
      const nd = inside ? mul(dir, -1) : dir;
      if (uvST) { const uu = uvST[0] + (i / seg - 0.5) * uvST[3]; this.vert(add(p0, mul(dir, r)), nd, uu, uvST[1], rec, kind); this.vert(add(p1, mul(dir, rb)), nd, uu, uvST[2], rec, kind); }
      else { this.vert(add(p0, mul(dir, r)), nd, a * r, 0, rec, kind); this.vert(add(p1, mul(dir, rb)), nd, a * r, L, rec, kind); }
    }
    for (let i = 0; i < seg; i++) {
      const j = full ? (i + 1) % seg : i + 1, a = base + i * 2, b = base + j * 2;
      // counter-clockwise seen from the side the normal points to (outward, or inward for a concave tile)
      if (inside) this.idx.push(a, b, b + 1, a, b + 1, a + 1); else this.idx.push(a, b + 1, b, a, a + 1, b + 1);
    }
    if (caps && full) for (const [p, s, rr] of [[p0, -1, r], [p1, 1, rb]]) {
      if (rr < 1e-4) continue;
      const pts = []; for (let i = 0; i < seg; i++) { const a = Math.PI * 2 * i / seg; pts.push(add(p, mul(add(mul(b1, Math.cos(a)), mul(b2, Math.sin(a))), rr))); }
      this.poly(pts, mul(d, s), pts.map(q => [dot(q, b1), dot(q, b2)]), rec, kind);
    }
  }
  // hemisphere (scaled to height h) with smooth normals; uv = (around in metres, up in metres)
  dome(c, r, h, rec, kind, seg = 12, rings = 5) {
    const base = this.count;
    for (let j = 0; j <= rings; j++) {
      const el = (Math.PI / 2) * j / rings, cr = Math.cos(el) * r, y = Math.sin(el) * h;
      for (let i = 0; i <= seg; i++) {
        const a = Math.PI * 2 * i / seg, n = norm([Math.cos(el) * Math.cos(a) / r, Math.sin(el) / h, Math.cos(el) * Math.sin(a) / r]);
        this.vert([c[0] + Math.cos(a) * cr, c[1] + y, c[2] + Math.sin(a) * cr], n, a * r, y, rec, kind);
      }
    }
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
      const a = base + j * (seg + 1) + i, b = a + seg + 1;
      this.idx.push(a, a + 1, b, a + 1, b + 1, b); /* counter-clockwise seen from outside */
    }
  }
  pack() {
    if (this.segs) { this.flush(); const S = this.segs, cat = (k, T) => { let n = 0; for (const s of S) n += s[k].length; const o = new T(n); let at = 0; for (const s of S) { o.set(s[k], at); at += s[k].length; } return o; };
      const I32 = cat('idx', Uint32Array), I = this.count > 65535 ? I32 : Uint16Array.from(I32); this.segs = null; return { pos: cat('pos', Float32Array), nrm: cat('nrm', Float32Array), a0: cat('a0', Float32Array), idx: I, verts: this.base, tris: I.length / 3 }; }
    const P = new Float32Array(this.pos), N = new Float32Array(this.nrm), A = new Float32Array(this.a0);
    const I = this.count > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx);
    return { pos: P, nrm: N, a0: A, idx: I, verts: this.count, tris: this.idx.length / 3 };
  }
}
export const lodSet = (flushAt = 0) => ({ masonry: new GB(flushAt), roof: new GB(flushAt), wood: new GB(flushAt), glass: new GB(flushAt), metal: new GB(flushAt), paving: new GB(flushAt) });
// a sink for the near level on a first (lite) pass: every write is dropped, but the grammar still runs every rnd() call,
// so the near level built later from the same seed lines up exactly with the mid and far levels already merged
class NullGB extends GB {
  constructor() { super(); this.idx = { push() {}, length: 0 }; }
  vert() {} poly() {} box() {} beam() {} cyl() {} dome() {}
}
const nullSet = () => ({ masonry: new NullGB(), roof: new NullGB(), wood: new NullGB(), glass: new NullGB(), metal: new NullGB(), paving: new NullGB() });
// packed kinds: wood = kind + 16 (w + 64 h) in 5 cm units; glass = seed·7.99 + 8 (w + 64 h + 4096 kind)
//  wood a0.w:  kind (new, W_ 0..11) = mod 16; width (new) = (÷16 mod 64) × 0.05 m, 0..3.15; height (new) = (÷1024 mod 64) × 0.05 m;
//              indoor (new) = +65536 on a walk-in interior surface; written by recipes, read by the wood material
//  glass a0.w: seed (seed, 0..7 → 0..0.875) = mod 8, picks a room and blind per pane; width (new) = (÷8 mod 64) × 0.05 m;
//              height (new) = (÷512 mod 64) × 0.05 m; kind (new, G_ 0..12) = ÷32768; written by recipes, read by the glass material
export const woodPack = (kind, w, h) => kind + 16 * (Math.min(63, Math.round(w / 0.05)) + 64 * Math.min(63, Math.round(h / 0.05)));
export const glassPack = (seed, w, h, kind = 0) => seed * 7.99 + 8 * (Math.min(63, Math.round(w / 0.05)) + 64 * Math.min(63, Math.round(h / 0.05)) + 4096 * kind);
// interior marks: masonry and paving kind + IN_K, wood kind + IN_W light the surface with the interior fill knob
//  masonry a0.w: kind (new, 0..15 integer part: 0 wall, 1 painted wall, 2 trim, 3 soldier brick, 4 chimney, 5 shell roof,
//                6 inner face, 7 plinth, 8..11 machine hull, 12 dressed stone, 13 ashlar, 14 glazed tile, 15 paint);
//                variant (new) = tenth on 14.x and 15.x, 0..4 pattern; scorch (new) = fraction on 8..11, 0..1 engine heat;
//                indoor (new) = +100 on a walk-in interior surface
//  paving a0.w:  kind (new, 0..11: 0 asphalt, 1 setts, 2 flagstones, 3 slabs, 4 kerb, 5 gutter, 6 earth or gravel, 7 terrain,
//                8 Cycladic flags, 9 water, 10 quay stone, 11 landing pad); pad radius (new) = fraction × 100 m on 11; indoor = +100
//  roof a0.w:    kind (new, 0 surface, 1 ridge, 3 edge, 4 chimney pot, 5 oni ridge end, 6 real tile mesh)
//  metal a0.w:   kind (new, M_ 0..8)
export const IN_K = 100, IN_W = 65536;
export const W_ = { louvre: 0, plank: 1, panel: 2, frame: 3, raw: 4, lattice: 5, mash: 6, fabric: 7, flowers: 8, painted: 9, foliage: 10 };
export const G_ = { glass: 0, shoji: 1, lamp: 2, stained: 3, plain: 4, sign: 5, strip: 6, solar: 7, holo: 8, membrane: 9, canopy: 10, curtain: 11, skylight: 12 };
export const M_ = { pipe: 0, rail: 1, ac: 2, chain: 3, wire: 4, bronze: 5, hazard: 6, white: 7, dark: 8 };

// ---- roof parts: rectangles that cover the footprint (overlapping at L/T junctions) --------------------------------
function roofParts(poly) {
  const e0 = norm([poly[1][0] - poly[0][0], 0, poly[1][1] - poly[0][1]]), e1 = [-e0[2], 0, e0[0]];
  const rectil = poly.every((p, i) => {
    const q = poly[(i + 1) % poly.length], d = norm([q[0] - p[0], 0, q[1] - p[1]]);
    return Math.abs(dot(d, e0)) > 0.9998 || Math.abs(dot(d, e1)) > 0.9998;
  });
  const toPart = (x0, x1, z0, z1, ea, eb) => {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const c = [ea[0] * cx + eb[0] * cz, ea[2] * cx + eb[2] * cz];
    let ax = [ea[0], ea[2]], aw = [eb[0], eb[2]], hl = (x1 - x0) / 2, hw = (z1 - z0) / 2;
    if (hw > hl) { [ax, aw, hl, hw] = [aw, ax, hw, hl]; }
    return { c, ax, aw, hl, hw };
  };
  if (!rectil || poly.length === 4) {
    let best = null;
    for (let i = 0; i < poly.length; i++) {
      const q = poly[(i + 1) % poly.length], d = norm([q[0] - poly[i][0], 0, q[1] - poly[i][1]]), e = [-d[2], 0, d[0]];
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (const p of poly) { const x = p[0] * d[0] + p[1] * d[2], z = p[0] * e[0] + p[1] * e[2]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      const A = (x1 - x0) * (z1 - z0); if (!best || A < best.A - 1e-6) best = { A, x0, x1, z0, z1, d, e };
    }
    return [toPart(best.x0, best.x1, best.z0, best.z1, best.d, best.e)];
  }
  const loc = poly.map(p => [p[0] * e0[0] + p[1] * e0[2], p[0] * e1[0] + p[1] * e1[2]]);
  const uniq = a => [...new Set(a.map(v => Math.round(v * 1000) / 1000))].sort((a, b) => a - b);
  const xs = uniq(loc.map(p => p[0])), zs = uniq(loc.map(p => p[1]));
  const inside = (i, j) => inPoly(loc, (xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2);
  const rects = [];
  for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) {
    if (!inside(i, j)) continue;
    const r = { i0: i, i1: i + 1, j0: j, j1: j + 1 }; let grew = true;
    const colOk = (i, j0, j1) => { for (let j = j0; j < j1; j++) if (!inside(i, j)) return false; return true; };
    const rowOk = (j, i0, i1) => { for (let i = i0; i < i1; i++) if (!inside(i, j)) return false; return true; };
    while (grew) {
      grew = false;
      if (r.i1 < xs.length - 1 && colOk(r.i1, r.j0, r.j1)) { r.i1++; grew = true; }
      if (r.i0 > 0 && colOk(r.i0 - 1, r.j0, r.j1)) { r.i0--; grew = true; }
      if (r.j1 < zs.length - 1 && rowOk(r.j1, r.i0, r.i1)) { r.j1++; grew = true; }
      if (r.j0 > 0 && rowOk(r.j0 - 1, r.i0, r.i1)) { r.j0--; grew = true; }
    }
    if (!rects.some(q => q.i0 <= r.i0 && q.i1 >= r.i1 && q.j0 <= r.j0 && q.j1 >= r.j1)) rects.push(r);
  }
  const kept = rects.filter(r => !rects.some(q => q !== r && q.i0 <= r.i0 && q.i1 >= r.i1 && q.j0 <= r.j0 && q.j1 >= r.j1));
  return kept.map(r => toPart(xs[r.i0], xs[r.i1], zs[r.j0], zs[r.j1], e0, e1));
}

// ---- roof forms as plane sets. Each plane: origin O on its ridge line, dA along the ridge, dW down the slope,
// Ytop at w = 0, slope t, convex domain poly in (a, w), rakes (gable ends are outer edges), wall = w of the eave wall.
// Two-tier forms clip the lower planes at a height and put a second plane set on the inner rectangle.
function formPlanes(form, P, H, K) {
  const { c, ax, aw, hl, hw } = P;
  const t = Math.tan(K.pitch * Math.PI / 180), t2 = Math.tan(K.upperPitch * Math.PI / 180), ov = K.overhang, rk = K.rake;
  const neg = d => [-d[0], -d[1]], off = (p, s, d) => [p[0] + d[0] * s, p[1] + d[1] * s];
  const planes = [], caps = [], tsuma = [];
  const gable = (c, hl, hw, H, t, ov, rk, cutW = null) => {
    for (const s of [1, -1]) {
      const pl = { O: c, dA: ax, dW: s > 0 ? aw : neg(aw), Ytop: H + t * hw, t, poly: [[-(hl + rk), 0], [hl + rk, 0], [hl + rk, hw + ov], [-(hl + rk), hw + ov]], rakes: true, wall: hw };
      planes.push(pl);
    }
    caps.push({ a: [-(hl + rk), 0], b: [hl + rk, 0], c, H: H + t * hw, ridge: true });
  };
  const hip = (c, hl, hw, H, tS, tE, ov) => {
    const xE = hw * tS / tE, rl = Math.max(0, hl - xE), We = hw + ov, XE = xE + ov * tS / tE, k = tS / tE;
    for (const s of [1, -1]) planes.push({ O: c, dA: ax, dW: s > 0 ? aw : neg(aw), Ytop: H + tS * hw, t: tS,
      poly: rl > 0.01 ? [[-rl, 0], [rl, 0], [rl + We * k, We], [-rl - We * k, We]] : [[0, 0], [We * k, We], [-We * k, We]], rakes: false, wall: hw });
    for (const s of [1, -1]) planes.push({ O: off(c, s * rl, ax), dA: aw, dW: s > 0 ? ax : neg(ax), Ytop: H + tS * hw, t: tE,
      poly: [[0, 0], [XE / k, XE], [-XE / k, XE]], rakes: false, wall: xE });
    if (rl > 0.05) caps.push({ a: [-rl, 0], b: [rl, 0], c, H: H + tS * hw, ridge: true });
    for (const sa of [1, -1]) for (const sw of [1, -1]) caps.push({ hipLine: true, c, from: [sa * rl, 0, H + tS * hw], to: [sa * (rl + We * k), sw * We, H + tS * hw - tS * We] });
  };
  const dropRidges = () => { const keep = caps.filter(c => c.hipLine); caps.length = 0; caps.push(...keep); };
  const clipAt = (list, yCut) => {
    for (const pl of list) { pl.cutW = (pl.Ytop - yCut) / pl.t; pl.poly = clipPoly(pl.poly, 1, pl.cutW, true); }
    return list;
  };
  if (form === 'gable') gable(c, hl, hw, H, t, ov, rk);
  else if (form === 'hip' || form === 'pyramid') hip(c, hl, hw, H, t, t, ov);
  else if (form === 'spire') { const ts = Math.tan(75 * Math.PI / 180); hip(c, hl, hw, H, ts, ts, Math.min(ov, 0.15)); }
  else if (form === 'lean-to') {
    planes.push({ O: off(c, hw, aw), dA: ax, dW: neg(aw), Ytop: H + t * 2 * hw, t, poly: [[-(hl + rk), -0.12], [hl + rk, -0.12], [hl + rk, 2 * hw + ov], [-(hl + rk), 2 * hw + ov]], rakes: true, wall: 2 * hw, lean: true });
  } else {
    const tr = Math.min(K.tierRise, t * hw * 0.85), yCut = H + tr, dC = tr / t;
    if (form === 'half-hip') {
      gable(c, hl, hw, H, t, ov, rk); dropRidges(); clipAt(planes, yCut);
      const n0 = planes.length; hip(c, hl + rk * 0.5, hw - dC, yCut, t, Math.max(t, t2 * 1.6), 0.02); for (let i = n0; i < planes.length; i++) planes[i].upper = true;
    } else if (form === 'mansard') {
      hip(c, hl, hw, H, t, t, ov); dropRidges(); clipAt(planes, yCut);
      const n0 = planes.length; hip(c, hl - dC, hw - dC, yCut, t2, t2, 0.12); for (let i = n0; i < planes.length; i++) planes[i].upper = true;
    } else if (form === 'gambrel') {
      gable(c, hl, hw, H, t, ov, rk); dropRidges(); clipAt(planes, yCut);
      const n0 = planes.length; gable(c, hl, hw - dC, yCut, t2, 0.12, rk); for (let i = n0; i < planes.length; i++) planes[i].upper = true;
    } else { /* irimoya: hip skirt below, a gable roof on top */
      hip(c, hl, hw, H, t, t, ov); dropRidges(); clipAt(planes, yCut);
      const hlU = Math.max(0.5, hl - dC), hwU = Math.max(0.5, hw - dC), n0 = planes.length;
      gable(c, hlU, hwU, yCut, t2, Math.min(0.5, dC * 0.6), Math.min(0.6, dC * 0.5));
      for (let i = n0; i < planes.length; i++) planes[i].upper = true;
      for (const s of [1, -1]) tsuma.push({ c, ax, aw, a: s * hlU, hw: hwU, y0: yCut, y1: yCut + t2 * hwU, s });
    }
  }
  return { planes, caps, tsuma };
}
// keep the side of the line h[0]·a + h[1]·w + h[2] = 0 that is negative (keepNeg) or not
function clipHalf(pts, h, keepNeg) {
  const f = p => h[0] * p[0] + h[1] * p[1] + h[2], res = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length], fp = f(p), fq = f(q);
    const pin = keepNeg ? fp <= 0 : fp >= 0, qin = keepNeg ? fq <= 0 : fq >= 0;
    if (pin) res.push(p);
    if (pin !== qin) { const tt = fp / (fp - fq); res.push([p[0] + (q[0] - p[0]) * tt, p[1] + (q[1] - p[1]) * tt]); }
  }
  return res;
}
const polyArea2 = q => { let s = 0; for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; };
function clipPoly(pts, axis, val, keepGreater) {
  const res = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length], pin = keepGreater ? p[axis] >= val : p[axis] <= val, qin = keepGreater ? q[axis] >= val : q[axis] <= val;
    if (pin) res.push(p);
    if (pin !== qin) { const f = (val - p[axis]) / (q[axis] - p[axis]); res.push([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]); }
  }
  return res;
}
// roof underside height above the eave line at a point, for wall tops (gables, gambrels, half-hips follow the profile)
function formHeight(form, P, K, x, z) {
  const t = Math.tan(K.pitch * Math.PI / 180), t2 = Math.tan(K.upperPitch * Math.PI / 180);
  const dx = x - P.c[0], dz = z - P.c[1], a = Math.abs(dx * P.ax[0] + dz * P.ax[1]), w = dx * P.aw[0] + dz * P.aw[1], aw = Math.abs(w);
  if (a > P.hl + 1e-3 || aw > P.hw + 1e-3) return null;
  const tr = Math.min(K.tierRise, t * P.hw * 0.85), dC = tr / t;
  switch (form) {
    case 'gable': return t * (P.hw - aw);
    case 'hip': case 'pyramid': case 'irimoya': return t * Math.min(P.hw - aw, P.hl - a);
    case 'mansard': { const g = t * Math.min(P.hw - aw, P.hl - a); return g <= tr ? g : tr + t2 * Math.max(0, Math.min(P.hw - dC - aw, P.hl - dC - a)); }
    case 'spire': return Math.tan(75 * Math.PI / 180) * Math.min(P.hw - aw, P.hl - a);
    case 'lean-to': return t * (w + P.hw);
    case 'vault': return P.hw * 0.72 * Math.sqrt(Math.max(0, 1 - (aw / P.hw) ** 2));
    case 'gambrel': { const g = t * (P.hw - aw); return g <= tr ? g : tr + t2 * Math.max(0, P.hw - dC - aw); }
    case 'half-hip': { const g = t * (P.hw - aw); return g <= tr ? g : Math.min(g, tr + Math.max(t, t2 * 1.6) * (P.hl - a)); }
    default: return 0;
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// the grammar
// ---------------------------------------------------------------------------------------------------------------------
function generate(o) {
  const { THREE, pack, type, seed } = o;
  const T = getType(type);
  const rnd = mulberry(seed * 9973 + 17);
  const K = o.K;
  const colours = pickColours(pack, mulberry(seed * 31 + 7), K.paletteSpread);
  if (getType(type).massing === 'windmill') colours.roof = [0.50, 0.41, 0.28]; /* weathered thatch or timber cap, whatever the town's roofs */
  const rendered = mulberry(seed * 53 + 3)() < K.renderChance ? 1 : 0;
  const ruin = K.ruin, ground = o.ground || 0, th = K.wallThickness;
  // hero level: extra geometry only; it uses hashes, never rnd(), so the layout matches the near level exactly
  const hero = !!o.hero, hh = (...k) => ihash(seed * 31 + 7, k[0] | 0, ((k[1] | 0) * 7919) ^ (k[2] | 0));
  const PROF = { /* section profiles (out, up), unit size; packs may override */
    cornice: [[0, 0], [0.12, 0], [0.12, 0.15], [0.25, 0.22], [0.3, 0.32], [0.42, 0.38], [0.42, 0.48], [0.62, 0.55], [0.75, 0.66], [0.95, 0.72], [1, 0.82], [1, 1], [0, 1]],
    stringCourse: [[0, 0], [0.5, 0.05], [0.85, 0.25], [1, 0.5], [0.85, 0.75], [0.5, 0.95], [0, 1]],
    ...(o.pack.profiles || {}),
  };
  const cw = climateWeights(o.climate ?? ENUMS.climate[K.climate] ?? 'temperate');
  const out = [o.lite ? nullSet() : lodSet(), lodSet(), lodSet()];
  const facades = [];
  let massing = T.massing || 'block';
  if (K.organic > 0.5 && ['block', 'open', 'shed', 'platform', 'nave', 'tower'].includes(massing)) massing = 'organic';
  // light-strip hue for the whole building, from the pack's list (indices into the shader's eight hues)
  const hue = (o.pack.lights || [0])[Math.floor(ihash(seed, 5, 5) * (o.pack.lights || [0]).length)];
  const gH0 = K.groundStorey > 0 ? K.groundStorey : K.storeyHeight;

  // footprint → CCW [x,z]; caller's edge indices follow any reversal
  let poly = o.footprint.map(p => [p[0], p[1]]);
  if (poly.length > 3 && Math.hypot(poly[0][0] - poly.at(-1)[0], poly[0][1] - poly.at(-1)[1]) < 1e-6) poly.pop();
  const n0 = poly.length; let mapEdge = i => i;
  if (area2(poly) < 0) { poly.reverse(); mapEdge = i => ((n0 - 2 - i) % n0 + n0) % n0; }
  const edgeOf = (p, i) => { const a = p[i], b = p[(i + 1) % p.length]; return { a, b, L: Math.hypot(b[0] - a[0], b[1] - a[1]) }; };
  const frontIdx = o.front != null ? mapEdge(o.front) : poly.map((_, i) => edgeOf(poly, i).L).reduce((bi, L, i, arr) => L > arr[bi] + 1e-6 ? i : bi, 0);
  const fe = edgeOf(poly, frontIdx), frontN = [(fe.b[1] - fe.a[1]) / fe.L, -(fe.b[0] - fe.a[0]) / fe.L];
  const frontDot = d => d[0] * frontN[0] + d[1] * frontN[1];
  // street facades (a corner building has two, a chamfered corner three) and the edges that get a door
  const edgeN = i => { const e = edgeOf(poly, i); return [(e.b[1] - e.a[1]) / e.L, -(e.b[0] - e.a[0]) / e.L]; };
  const frontsIdx = o.fronts ? o.fronts.map(mapEdge) : [frontIdx], frontNs = frontsIdx.map(edgeN);
  const doorIdx = o.doorEdges ? o.doorEdges.map(mapEdge) : [frontIdx], doorless = o.doorEdges?.length === 0;   /* no door edges at all: the back part of a stepped building has no door */
  const isStreetN = n => frontNs.some(fn => fn[0] * n[0] + fn[1] * n[1] > 0.95);
  let partyIdx = o.party;
  if (partyIdx == null && T.party === 'sides' && n0 === 4) partyIdx = [];
  const partyLines = (partyIdx || []).map(i => edgeOf(poly, mapEdge(i)));
  const onLine = (p, ln) => {
    const dx = ln.b[0] - ln.a[0], dz = ln.b[1] - ln.a[1], L2 = dx * dx + dz * dz;
    const s = ((p[0] - ln.a[0]) * dx + (p[1] - ln.a[1]) * dz) / L2;
    return s > -0.01 && s < 1.01 && Math.abs((p[0] - ln.a[0]) * dz - (p[1] - ln.a[1]) * dx) / Math.sqrt(L2) < 0.02;
  };

  // ---- massing -----------------------------------------------------------------------------------------------------
  const vols = [];
  const mkVol = (p, st, form, extra = {}) => {
    const pl = extra.pl ?? K.plinth, gH = extra.gH ?? gH0, sH = K.storeyHeight;
    return { poly: p, storeys: st, form, y0: extra.y0 ?? ground, pl, gH, sH, H: pl + gH + (st - 1) * sH, ...extra };
  };
  const P0 = roofParts(poly)[0];
  const isRect = poly.length === 4 && roofParts(poly).length === 1;
  const storeys = o.storeys;
  let form0 = o.roof || K.roofForm;
  if (partyLines.length && massing === 'block') {
    K.rake = Math.min(K.rake, 0.03);
    if (['hip', 'half-hip', 'irimoya', 'pyramid'].includes(form0)) form0 = 'gable';
    if (form0 === 'mansard') form0 = 'gambrel';
  }
  if (massing === 'tower' && form0 !== 'flat') form0 = ['slate', 'shingle', 'metal', 'plain-tile'].includes(ENUMS.covering[K.covering]) ? 'spire' : 'pyramid';
  const fsign = Math.sign(frontDot(P0.aw)) || 1;
  if (massing === 'nave' && isRect) {
    // church: the nave runs back from the street, a square tower stands at the street end, spire on top
    const along = Math.abs(frontDot(P0.ax)) > 0.5 ? P0.ax : P0.aw, Lh = Math.abs(frontDot(P0.ax)) > 0.5 ? P0.hl : P0.hw, Wh = Math.abs(frontDot(P0.ax)) > 0.5 ? P0.hw : P0.hl;
    const across = [-along[1], along[0]], fs = Math.sign(frontDot(along)) || 1;
    const side = Math.min(Wh * 1.1, 6.5);
    vols.push(mkVol(rectPoly(P0.c, along, across, -Lh, Lh, -Wh, Wh), 1, form0 === 'flat' ? 'flat' : 'gable', { main: true, nave: true }));
    const tc = [P0.c[0] + along[0] * fs * (Lh - side / 2 + side * 0.35), P0.c[1] + along[1] * fs * (Lh - side / 2 + side * 0.35)];
    const tst = Math.max(3, Math.round((vols[0].H + Math.tan(K.pitch * Math.PI / 180) * Wh) / K.storeyHeight) + 2);
    vols.push(mkVol(rectPoly(tc, along, across, -side / 2, side / 2, -side / 2, side / 2), tst, ['slate', 'shingle', 'metal', 'plain-tile'].includes(ENUMS.covering[K.covering]) ? 'spire' : 'pyramid',
      { tower: true, belfry: true, gH: K.storeyHeight, pl: K.plinth, main: false, doorTower: true }));
  } else if (massing === 'tower' && K.towerForm === 1) {
    // pagoda: square tiers, each smaller, each with its own deep curved roof, a bronze finial (sorin) on top
    const side0 = Math.min(P0.hl, P0.hw) * 2, n = clamp(Math.round(storeys) || 5, 3, 7);
    let y = ground;
    for (let k = 0; k < n; k++) {
      const s = side0 * (1 - 0.085 * k) / 2, h = k === 0 ? 3.3 : 2.5;
      vols.push(mkVol(rectPoly(P0.c, P0.ax, P0.aw, -s, s, -s, s), 1, 'pyramid', { y0: y, pl: k === 0 ? K.plinth : 0, gH: h, tier: k, tiers: n, main: k === 0 }));
      y += (k === 0 ? K.plinth : 0) + h;
    }
  } else if (massing === 'lighthouse' || massing === 'windmill') {
    K.parapet = 0;
    if (massing === 'windmill') K.covering = poly.length >= 12 ? 5 : 4; /* a timber cap on a stone mill, thatch on a smock mill */
    vols.push(mkVol(poly, storeys, 'flat', { main: true, round: true, recipe: massing }));
  } else if (massing === 'watertower') {
    vols.push(mkVol(poly, 1, 'flat', { main: true, customOnly: true, recipe: massing }));
  } else if (massing === 'skyscraper') {
    towerMassing({ T, K, poly, P0, storeys, mkVol, vols, hh, rectPoly });
  } else if (ANCIENT_RECIPES.includes(massing) || CURVED_RECIPES.includes(massing) || SACRED_RECIPES.includes(massing) || FORT_RECIPES.includes(massing) || TENSILE_RECIPES.includes(massing) || CARVED_RECIPES.includes(massing) || WATER_RECIPES.includes(massing) || HALL_RECIPES.includes(massing) || INDUSTRY_RECIPES.includes(massing) || IMPERIAL_RECIPES.includes(massing) || MEDIEVAL_RECIPES.includes(massing) || SPACE_RECIPES.includes(massing)) {
    vols.push(mkVol(poly, storeys, 'flat', { main: true, customOnly: true, recipe: massing }));
  } else if (SCIFI_RECIPES.includes(massing)) {
    vols.push(mkVol(poly, storeys, 'flat', { main: true, customOnly: true, recipe: massing }));
  } else if (massing === 'gate') {
    if (K.gateForm === 2) { K.columns = 1; vols.push(mkVol(poly, 1, form0 === 'flat' ? 'gable' : form0, { main: true, open: true, gateRoofed: true, pl: 0.25 })); }
    else vols.push(mkVol(poly, 1, 'flat', { main: true, gate: true, toriiOnly: K.gateForm === 1 }));
  } else {
    // block-like rules: stepped cubes, courtyard wings, corner towers, a setback top storey, a tower or roof room
    if (K.pilotis > 0.5) K.columns = 3;
    const fp = p => (K.fillet > 0.05 ? filletPoly(p, K.fillet) : p);
    if (K.fillet > 0.05) form0 = 'flat';
    const base = { main: true, open: massing === 'open' || K.pilotis > 0.5, platform: massing === 'platform', y0: massing === 'bridge' || massing === 'stilts' ? ground + K.plinth : ground, pl: massing === 'bridge' || massing === 'stilts' ? 0 : K.plinth };
    if (K.courtyard > 0.5 && isRect && P0.hw > 4) {
      const wd = Math.min(5.5, P0.hw * 0.45), A = P0.hl, B = P0.hw;
      const parts = [[-A, A, -B, -B + wd], [-A, A, B - wd, B], [-A, -A + wd, -B + wd, B - wd], [A - wd, A, -B + wd, B - wd]];
      parts.forEach(([a0, a1, w0, w1], i) => vols.push(mkVol(rectPoly(P0.c, P0.ax, P0.aw, a0, a1, w0 * fsign, w1 * fsign), storeys, form0, { ...base, main: i === 0, wing: true })));
    } else if (K.cubes >= 2 && isRect) {
      const n = Math.round(K.cubes), cuts = [-P0.hl];
      for (let i = 1; i < n; i++) cuts.push(-P0.hl + (2 * P0.hl) * (i / n + (rnd() - 0.5) * 0.25 / n));
      cuts.push(P0.hl);
      for (let i = 0; i < n; i++) {
        const back = i === 0 ? 0 : rnd() * Math.min(1.6, P0.hw * 0.5);
        const st = i === 0 ? storeys : Math.max(1, storeys - (rnd() < 0.6 ? 1 : 0));
        vols.push(mkVol(rectPoly(P0.c, P0.ax, P0.aw, cuts[i], cuts[i + 1], -P0.hw * fsign, (P0.hw - back) * fsign), st, form0, { ...base, main: i === 0 }));
      }
    } else if (K.setback > 0.3 && storeys >= 3 && isRect) {
      vols.push(mkVol(poly, storeys - 1, 'flat', { ...base }));
      const v0 = vols[0], sb = Math.min(K.setback, P0.hw);
      const pw = P0.aw, fw = Math.sign(frontDot(pw)) || 1;
      const p = rectPoly(P0.c, P0.ax, P0.aw, -P0.hl, P0.hl, fw > 0 ? -P0.hw : -P0.hw + sb, fw > 0 ? P0.hw - sb : P0.hw);
      vols.push(mkVol(p, 1, form0, { y0: v0.y0 + v0.H, pl: 0, gH: K.storeyHeight, top: true }));
    } else if (K.terraces >= 1 && storeys >= 3 && area2(poly) > 60) {
      // terraced (ziggurat, arcology): each tier steps in on every side; the step is planted
      const nT = Math.min(Math.round(K.terraces), storeys - 1), per = Math.max(1, Math.floor(storeys / (nT + 1))), d = clamp(Math.min(P0.hw, P0.hl) * 0.2, 2.2, 5);
      let y = base.y0, left = storeys;
      for (let k = 0; k <= nT && left > 0; k++) {
        const st = k === nT ? left : Math.min(per, left - 1), q = k === 0 ? poly : insetPoly(poly, d * k);
        if (area2(q) < 20) break;
        const vk = mkVol(fp(q), st, k === nT ? form0 : 'flat', k === 0 ? { ...base } : { y0: y, pl: 0, gH: K.storeyHeight, top: true });
        vols.push(vk); y = vk.y0 + vk.H; left -= st;
      }
      for (let k = 0; k < vols.length - 1; k++) vols[k].planters = true;
    } else if (K.cantilever > 0.3 && storeys >= 4 && isRect) {
      // a slab whose upper storeys oversail the street front, with a soffit under the overhang
      const s1 = Math.max(1, Math.round(storeys * (0.25 + 0.2 * rnd()))), C = K.cantilever, fw = Math.sign(frontDot(P0.aw)) || 1;
      const v0 = mkVol(fp(poly), s1, 'flat', { ...base }); vols.push(v0);
      const q = rectPoly(P0.c, P0.ax, P0.aw, -P0.hl, P0.hl, fw > 0 ? -P0.hw : -P0.hw - C, fw > 0 ? P0.hw + C : P0.hw);
      const v1 = mkVol(fp(q), storeys - s1, form0, { y0: v0.y0 + v0.H, pl: 0, gH: K.storeyHeight, top: true });
      v1.soffit = rectPoly(P0.c, P0.ax, P0.aw, -P0.hl, P0.hl, fw > 0 ? P0.hw : -P0.hw - C, fw > 0 ? P0.hw + C : -P0.hw);
      vols.push(v1);
    } else vols.push(mkVol(fp(poly), storeys, form0, base));
    if (K.cornerTowers > 0.5 && isRect) {
      const s = Math.min(3.6, P0.hw * 0.7);
      for (const sa of [-1, 1]) for (const sw of [-1, 1])
        vols.push(mkVol(rectPoly([P0.c[0] + P0.ax[0] * sa * (P0.hl - s / 2 + 0.3) + P0.aw[0] * sw * (P0.hw - s / 2 + 0.3), P0.c[1] + P0.ax[1] * sa * (P0.hl - s / 2 + 0.3) + P0.aw[1] * sw * (P0.hw - s / 2 + 0.3)],
          P0.ax, P0.aw, -s / 2, s / 2, -s / 2, s / 2), storeys + 1, 'flat', { tower: true }));
    }
    if (massing === 'tower') vols[0].belfry = true;
    if (rnd() < K.tower && !(K.cornerTowers > 0.5) && massing === 'block') {
      const host = vols.reduce((a, b) => (b.storeys > a.storeys ? b : a), vols[0]);
      const P = roofParts(host.poly)[0], flat = form0 === 'flat', side = Math.min(flat ? 3.4 : 3.2, P.hw * 1.2, P.hl);
      const end = rnd() < 0.5 ? -1 : 1, ac = end * (P.hl - side / 2), wc = flat ? -(P.hw - side / 2) * (Math.sign(frontDot(P.aw)) || 1) : 0;
      const hw = flat ? side / 2 : Math.min(side / 2, P.hw - 0.05);
      vols.push(mkVol(rectPoly(P.c, P.ax, P.aw, ac - side / 2, ac + side / 2, wc - hw, wc + hw), host.storeys + 1, flat ? 'flat' : 'hip', { tower: true, y0: host.y0, pl: host.pl, gH: host.gH }));
    }
  }
  for (const v of vols) {
    v.flat = v.form === 'flat';
    v.parts = v.flat ? [] : roofParts(v.poly).map(P => {
      const along = Math.abs(P.ax[0] * frontN[1] - P.ax[1] * frontN[0]);
      const wantAcross = K.ridgeAcross > 0.5 || v.nave;
      const swap = (v.form === 'lean-to' && along < 0.5) || (!wantAcross && P.hw / P.hl > 0.6 && (v.form === 'gable' || v.form === 'vault') && along < 0.5) || (wantAcross && along > 0.5 && (v.form === 'gable' || v.form === 'gambrel' || v.form === 'half-hip' || v.form === 'vault'));
      return swap ? { ...P, ax: P.aw, aw: P.ax, hl: P.hw, hw: P.hl } : P;
    });
    if (v.form === 'lean-to') for (const P of v.parts) if (frontDot(P.aw) > 0) P.aw = [-P.aw[0], -P.aw[1]];
    v.topAt = (x, z) => {
      if (v.flat) return inPoly(v.poly, x, z) ? v.H + K.parapet : -1e9;
      let best = -1e9;
      for (const P of v.parts) { const h = formHeight(v.form, P, K, x, z); if (h != null) best = Math.max(best, v.H + h); }
      return best;
    };
  }
  const neighbours = o.neighbours || [];
  const hiddenBy = (self, x, y, z) => vols.some(v => v !== self && inPoly(v.poly, x, z) && y < v.y0 + Math.max(v.H, v.topAt(x, z)) + 0.15 && y > v.y0 - (v.top ? -0.02 : 0.5))
    || neighbours.some(nb => y < nb.top + 0.05 && y > nb.base - 1.5 && inPoly(nb.poly, x, z));
  const lean = [(rnd() - 0.5) * 2 * K.lean / 100, (rnd() - 0.5) * 2 * K.lean / 100];

  // ---- records -----------------------------------------------------------------------------------------------------
  const lin = c => toLinear(c);
  const ageMul = K.age >= 0 ? K.age / 0.55 : 1;
  const weathering = K.weathering * ageMul * (1 - 0.85 * K.fresh) * (1 + 0.8 * ruin) * (1.4 - 0.8 * K.care);
  const makeRecord = f => [
    [f.bayW, f.margin, f.nB, f.storeys], [f.sH, K.windowWidth, K.windowHeight, K.sillHeight], [f.doorBay, K.doorWidth, K.doorHeight, f.pl],
    [...lin(f.wall || colours.wall), (seed * 0.618) % 1], [...lin(colours.shutter), K.shutters > 0.05 && K.window <= 1 ? K.windowWidth / 2 : 0],
    [...lin(colours.frame), Math.round(K.glazingCols) * 16 + Math.round(K.glazingRows)], [...lin(colours.roof), f.flat ? 2 : Math.round(K.covering)],
    [...lin(colours.metal), weathering], [...lin(colours.trim), Math.round(K.wall)], [K.renderCover, K.trimCover, f.H, ruin],
    [...lin(colours.masonry), K.lichenAmount], [ground, Math.round(K.metal), rendered, Math.round(K.interior)],
    cw, [f.gH, K.upperWall, f.L, Math.round(K.frame)], [...lin(colours.timber), K.window], [K.care, 0, K.groundWindow, o.occupancy ?? 0.5],
  ];
  facades.makeRecord = makeRecord;
  const R = i => i;

  // ---- facades, openings and their elements --------------------------------------------------------------------------
  for (const vol of vols) {
    vol.recs = []; vol.fac = [];
    if (vol.toriiOnly || vol.customOnly) { vol.recs.push(facades.length); facades.push({ bayW: 2, margin: 1, nB: 0, storeys: 1, doorBay: -1, flat: !KEEP_COVER.has(vol.recipe), H: vol.H, sH: vol.sH, gH: vol.gH, pl: 0, L: 1 }); continue; }
    const n = vol.poly.length;
    const floorAt = k => vol.pl + (k <= 0 ? 0 : vol.gH + (k - 1) * vol.sH);
    const storeyH = k => (k === 0 ? vol.gH : vol.sH);
    for (let ei = 0; ei < n; ei++) {
      const { a: A, b: B, L } = edgeOf(vol.poly, ei);
      if (L < 0.05) continue;
      const U = [(B[0] - A[0]) / L, 0, (B[1] - A[1]) / L], Nn = [U[2], 0, -U[0]], y0 = vol.y0;
      const P = (u, v, d = 0) => [A[0] + U[0] * u - Nn[0] * d, y0 + v, A[1] + U[2] * u - Nn[2] * d];
      const A3 = [A[0], y0, A[1]];
      const fUV = (p, nrm) => { const r = sub(p, A3); if (Math.abs(nrm[1]) > 0.7) return [dot(r, U), -dot(r, Nn)]; if (Math.abs(dot(nrm, U)) > 0.7) return [-dot(r, Nn), r[1]]; return [dot(r, U), r[1]]; };
      const prevC = vol.poly[(ei - 1 + n) % n], nextC = vol.poly[(ei + 2) % n];
      const convex = (p0, p1, p2) => ((p1[0] - p0[0]) * (p2[1] - p1[1]) - (p1[1] - p0[1]) * (p2[0] - p1[0])) > 1e-6;
      const isParty = j => { const ea = vol.poly[j % n], eb = vol.poly[(j + 1) % n]; return partyLines.some(ln => onLine(ea, ln) && onLine(eb, ln)); };
      const party = isParty(ei) || (T.party === 'sides' && o.party == null && vol.main && n === 4 && Math.abs(frontDot([Nn[0], Nn[2]])) < 0.3);
      // corners against a party wall are not corners: no quoins, cornice returns or band ends poking into the neighbour
      const startConvex = convex(prevC, A, B) && !isParty((ei - 1 + n) % n), endConvex = convex(A, B, nextC) && !isParty(ei + 1);
      const frontLike = isStreetN([Nn[0], Nn[2]]), backLike = frontDot([Nn[0], Nn[2]]) < -0.95;
      const isDoorEdge = vol.poly === poly ? doorIdx.includes(ei) : frontDot([Nn[0], Nn[2]]) > 0.95;

      // wall top polyline: roof underside, gables, parapets, stepped and bell gables, crenellations, ruined jags
      const Ts = [], steps = Math.max(2, Math.ceil(L / 0.25));
      let terrMin = 0;
      for (let i = 0; i <= steps; i++) {
        const u = L * i / steps, q = P(u, 0, 0.02); let Tv = vol.topAt(q[0], q[2]); if (Tv < -1e8) Tv = vol.H; Ts.push([u, Tv]);
        if (o.groundAt) { const g = o.groundAt(q[0], q[2]) - y0; if (g < terrMin) terrMin = g; }
      }
      // on a slope the walls reach down to the lowest ground along this side; what shows below the floor is a stone base
      const slopey = terrMin < -0.25;
      const isGableEnd = Ts.some(p => p[1] > vol.H + 0.3);
      if (frontLike && isGableEnd && K.gable > 0 && ruin < 0.3) {
        const top = Math.max(...Ts.map(p => p[1])), Hh = vol.H;
        for (const p of Ts) {
          const x = Math.abs(p[0] - L / 2) / (L / 2);
          if (K.gable === 1) { const nS = Math.max(3, Math.round((top - Hh) / 0.55)); p[1] = Hh + (top - Hh) * Math.ceil((1 - x) * nS - 0.001) / nS + 0.25; }
          else p[1] = x < 0.22 ? top + 0.6 : Hh + (top + 0.6 - Hh) * (0.25 + 0.75 * Math.pow(Math.cos((x - 0.22) / 0.78 * Math.PI / 2), 1.6)) + 0.12 * Math.sin((x - 0.22) * 14) * (1 - x);
        }
        vol.parapetGable = true;
      }
      if (vol.flat && K.crenellation > 0.5) for (const p of Ts) p[1] += (Math.floor(p[0] / 0.55) % 2 === 0) ? 0.5 : 0;
      if (ruin > 0.3) for (let i = 0; i < Ts.length; i++) {
        const [u] = Ts[i], q = P(u, 0, 0.02), amp = smooth(0.3, 1.0, ruin) * Ts[i][1] * 0.62;
        const nz = vnoise2((q[0] + q[2]) * 0.35, 0.5, seed) * 0.7 + vnoise2((q[0] - q[2]) * 1.3, 2.5, seed) * 0.3;
        Ts[i][1] = Math.max(0.7, Ts[i][1] - amp * nz * (smooth(0, 1.5, Math.min(u, L - u)) * 0.7 + 0.3) * 1.5 - (i % 2 ? 0.12 : 0) * ruin);
      }
      const Tp = [Ts[0]];
      for (let i = 1; i < Ts.length - 1; i++) { const a = Tp.at(-1), b = Ts[i], c = Ts[i + 1]; if (Math.abs(a[1] + (c[1] - a[1]) * (b[0] - a[0]) / (c[0] - a[0]) - b[1]) > 0.004 || Math.abs(c[1] - b[1]) > 0.05) Tp.push(b); }
      Tp.push(Ts.at(-1));
      const Tf = u => { for (let i = 0; i < Tp.length - 1; i++) if (u <= Tp[i + 1][0] + 1e-9) { const a = Tp[i], b = Tp[i + 1]; return a[1] + (b[1] - a[1]) * (u - a[0]) / Math.max(1e-9, b[0] - a[0]); } return Tp.at(-1)[1]; };
      const eave = Tp.every(p => Math.abs(p[1] - vol.H) < 0.01) && !vol.flat;

      // bays
      let margin = K.margin, nB = party || vol.gate ? 0 : Math.round((L - 2 * margin) / K.bayWidth);
      if (!party && !vol.gate && nB < 1 && L - 0.7 >= K.windowWidth + 0.1) { nB = 1; margin = Math.min(margin, (L - K.windowWidth) / 2 - 0.2); }
      let bayW = nB > 0 ? (L - 2 * margin) / nB : K.bayWidth;
      while (nB > 1 && bayW < Math.min(K.windowWidth, K.bayWidth * 0.95) + 0.3) { nB--; bayW = (L - 2 * margin) / nB; }
      if (vol.tier != null && vol.tier > 0) nB = 0; /* upper pagoda tiers: plain walls between posts */
      if (vol.round) { const ww = Math.min(K.windowWidth, L - 0.4); nB = ei % 4 === 0 ? 1 : 0; margin = (L - ww) / 2 - 0.05; bayW = L - 2 * margin; }
      const hasDoor = !doorless && ((vol.main && isDoorEdge && nB >= 1 && !party && !vol.open) || (vol.doorTower && frontLike) || (vol.tier === 0 && nB >= 1));
      const doorBay = hasDoor ? (T.symmetric || vol.platform || vol.doorTower || vol.tier === 0 ? Math.floor((nB - 1) / 2 + 0.5) : clamp(Math.floor(nB / 2) - (nB > 2 && rnd() < 0.35 ? 1 : 0), 0, nB - 1)) : -1;
      const rec = facades.length;
      facades.push({ bayW, margin, nB, storeys: vol.storeys, doorBay, flat: vol.flat && !vol.gate && !vol.recipe, H: vol.H, sH: vol.sH, gH: vol.gH, pl: vol.pl, L });
      vol.recs.push(rec);
      const rk = R(rec);

      // openings
      const opens = [];
      const runFloors = K.balconyRun > 0.5 && vol.storeys > 1 ? new Set(vol.storeys >= 5 ? [2, vol.storeys - 1] : Array.from({ length: vol.storeys - 1 }, (_, i) => i + 1)) : null;
      const balconyRow = (vol.main && frontLike && rnd() < K.balconies && nB >= 1) ? 1 + Math.floor(rnd() * Math.max(1, vol.storeys - 1)) : -1;
      const balconyBay = clamp(doorBay >= 0 ? doorBay : Math.floor(nB / 2), 0, Math.max(0, nB - 1));
      for (let s = 0; s < vol.storeys; s++) for (let b = 0; b < nB; b++) {
        if (vol.round && s > 0 && (s + Math.floor(ei / 4)) % 2 === 1) continue; /* round towers: windows staggered up the stair */
        const fl = floorAt(s), sh = storeyH(s), uc = margin + (b + 0.5) * bayW + (T.symmetric ? 0 : (rnd() - 0.5) * 2 * K.jitter);
        const fam = s === 0 && K.groundWindow >= 0 && frontLike ? K.groundWindow : K.window;
        let op;
        if (s === 0 && vol.open && K.columns === 3) continue; /* colonnade: one long opening below */
        if (s === 0 && vol.open) { /* market halls: open bays on arches or posts */
          const w = bayW - (K.columns === 2 ? 0.7 : 0.32);
          op = { type: 'open', fam: -1, u0: uc - w / 2, u1: uc + w / 2, v0: -0.4, v1: fl + sh - 0.45, arch: K.columns === 2 ? 1 : 0 };
        } else if (s === 0 && (b === doorBay || (vol.platform && frontLike))) {
          const dw = vol.platform ? Math.min(bayW - 0.35, 2.4) : K.doorWidth, dh = vol.platform ? sh - 0.55 : K.doorHeight;
          op = { type: 'door', fam: vol.platform ? 2 : K.door, u0: uc - dw / 2, u1: uc + dw / 2, v0: fl, v1: fl + Math.min(dh, sh - 0.25), arch: K.door === 3 ? 1 : 0 };
        } else if (s > 0 && ((s === balconyRow && b === balconyBay) || (runFloors && runFloors.has(s) && frontLike)) && fam <= 1) {
          const w = Math.max(K.windowWidth, 0.85);
          op = { type: 'french', fam, u0: uc - w / 2, u1: uc + w / 2, v0: fl + 0.02, v1: fl + Math.min(K.doorHeight, sh - 0.5), run: !!runFloors };
        } else {
          // a ground floor of a different family (shop glass, koshi lattice) fills its storey
          const full = s === 0 && (K.groundWindow === 3 || K.groundWindow === 6) && K.groundWindow !== K.window;
          const w = full ? Math.min(bayW * 0.82, bayW - 0.25) : K.windowWidth * (1 + (rnd() - 0.5) * 0.06);
          const v0 = full ? fl + 0.4 : fl + Math.min(K.sillHeight, sh - 0.6) + (rnd() - 0.5) * K.jitter;
          const h = full ? sh - 0.9 : Math.min(K.windowHeight * (1 + (rnd() - 0.5) * 0.05), sh - 0.35 - (v0 - fl));
          if (fam === 8) continue; /* ribbon windows: one band per storey, below */
          op = { type: 'window', fam, u0: uc - w / 2, u1: uc + w / 2, v0, v1: v0 + h, arch: fam === 4 ? 1 : fam === 5 ? 2 : 0 };
        }
        if (vol.belfry && s === vol.storeys - 1) { const w = Math.min(bayW - 0.5, 1.4); op = { type: 'open', fam: -1, u0: uc - w / 2, u1: uc + w / 2, v0: fl + 0.9, v1: fl + sh - 0.4, arch: K.window === 5 ? 2 : 1 }; }
        op.storey = s; op.bay = b;
        if (op.u0 < 0.12 || op.u1 > L - 0.12) continue;
        if (op.v1 + 0.22 > Math.min(Tf(op.u0), Tf(op.u1))) continue;
        const q = P((op.u0 + op.u1) / 2, (op.v0 + op.v1) / 2, -0.35);
        if (hiddenBy(vol, q[0], q[1], q[2])) continue;
        op.rnd = rnd(); op.rnd2 = rnd(); op.rnd3 = rnd();
        opens.push(op);
      }
      // ribbon windows: a continuous band per storey from margin to margin, broken only by the door
      for (let s = 0; s < vol.storeys && nB >= 1 && !vol.gate; s++) {
        const fam = s === 0 && K.groundWindow >= 0 && frontLike ? K.groundWindow : K.window;
        if (fam !== 8 || (s === 0 && vol.open)) continue;
        const fl = floorAt(s), sh = storeyH(s), v0 = fl + Math.min(K.sillHeight, sh - 0.6), v1 = v0 + Math.min(K.windowHeight, sh - 0.3 - (v0 - fl));
        const door = opens.find(o => o.storey === s && o.type === 'door');
        const spans = door ? [[margin, door.u0 - 0.3], [door.u1 + 0.3, L - margin]] : [[margin, L - margin]];
        for (const [u0, u1] of spans) {
          if (u1 - u0 < 0.8 || v1 + 0.15 > Math.min(Tf(u0), Tf(u1))) continue;
          const q = P((u0 + u1) / 2, (v0 + v1) / 2, -0.35); if (hiddenBy(vol, q[0], q[1], q[2])) continue;
          opens.push({ type: 'window', fam: 8, u0, u1, v0, v1, arch: 0, storey: s, bay: 0, rnd: rnd(), rnd2: rnd(), rnd3: rnd() });
        }
      }
      if (vol.open && K.columns === 3 && !party) {
        const sh = storeyH(0);
        opens.push({ type: 'open', fam: -1, u0: 0.3, u1: L - 0.3, v0: -0.4, v1: (vol.storeys > 1 ? floorAt(1) : sh) - 0.35, arch: 0, storey: 0, bay: 0, rnd: 0.5, rnd2: 0.5, rnd3: 0.5 });
      }
      // a gateway through a gate wall
      if (vol.gate && frontLike) opens.push({ type: 'open', fam: -1, u0: L / 2 - 1.4, u1: L / 2 + 1.4, v0: -0.4, v1: Math.min(3.4, vol.H - 0.5), arch: 1, storey: 0, bay: 0, rnd: 0.5, rnd2: 0.5, rnd3: 0.5, gateway: true });

      // wall cells: columns at every break, rows at every opening edge, tops clipped to the polyline
      const others = [];
      for (const v of vols) if (v !== vol) for (const u of [0, L / 2, L]) { const q = P(u, 0, -0.05); const tp = v.topAt(q[0], q[2]); others.push(v.y0 + v.H - vol.y0, tp > -1e8 ? v.y0 + tp - vol.y0 : v.y0 + v.H - vol.y0, v.y0 - vol.y0); }
      const cells = (holes, vStart, cull) => {
        const vb = [...new Set([vStart, ...(slopey ? [0] : []), ...holes.flatMap(h => [h.v0, h.v1]), ...(cull ? others : [])].filter(v => v >= vStart))].sort((a, b) => a - b);
        let ub = [0, L, ...Tp.map(p => p[0]), ...holes.flatMap(h => [h.u0, h.u1])];
        for (let i = 0; i < Tp.length - 1; i++) for (const v of vb) { const a = Tp[i], b = Tp[i + 1]; if ((a[1] - v) * (b[1] - v) < 0) ub.push(a[0] + (v - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }
        ub = ub.filter(u => u >= 0 && u <= L).sort((a, b) => a - b).filter((u, i, arr) => i === 0 || u - arr[i - 1] > 1e-4);
        const quads = [];
        for (let i = 0; i < ub.length - 1; i++) {
          const ua = ub[i], ub2 = ub[i + 1], um = (ua + ub2) / 2, Ta = Tf(ua), Tb = Tf(ub2);
          let run = null; const flush = () => { if (run) quads.push(run); run = null; };
          for (let j = 0; j < vb.length; j++) {
            const va = vb[j], vt = j + 1 < vb.length ? vb[j + 1] : Infinity;
            if (slopey && Math.abs(va) < 1e-6) flush();
            if (va >= Math.max(Ta, Tb) - 1e-4) break;
            const vm = (va + Math.min(vt, Math.max(Ta, Tb))) / 2;
            if (holes.some(h => um > h.u0 && um < h.u1 && vm > h.v0 && vm < h.v1)) { flush(); continue; }
            const ya = Math.max(va, Math.min(vt, Ta)), yb = Math.max(va, Math.min(vt, Tb));
            if (cull) { const q = P(um, Math.max(ya, yb) - 0.03, -0.05); if (hiddenBy(vol, q[0], q[1], q[2])) { flush(); continue; } }
            if (run) { run[3] = ya; run[4] = yb; } else run = [ua, ub2, va, ya, yb];
          }
          flush();
        }
        return quads;
      };
      const emitCells = (gb, quads, d, nrm, kind) => { for (const [ua, ub2, va, ya, yb] of quads) gb.poly([P(ua, va, d), P(ub2, va, d), P(ub2, yb, d), P(ua, ya, d)], nrm, [[ua, va], [ub2, va], [ub2, yb], [ua, ya]], rk, slopey && kind <= 1 && ya < 0.01 && yb < 0.01 ? 7 : kind); };
      const vBot = Math.min(vol.y0 > ground + 0.5 ? -0.15 : -0.4, terrMin - 0.3);
      const near = out[0], mid = out[1], far = out[2], Wn = near;
      // tall buildings: real openings only up to 45 m above the ground; above that the near level paints them like mid
      const capV = 45 - (vol.y0 - ground);
      const realHoles = opens.filter(op => op.v0 < capV);
      const nearQ = o.lite ? [] : cells(capV < vol.H ? [...realHoles, { u0: -9, u1: -9, v0: Math.max(vBot, capV), v1: Math.max(vBot, capV) }] : realHoles, vBot, true);
      emitCells(near.masonry, nearQ.filter(q => q[2] < capV - 1e-3), 0, Nn, 0);
      emitCells(near.masonry, nearQ.filter(q => q[2] >= capV - 1e-3), 0, Nn, 1);
      const plainHoles = opens.filter(o => o.type === 'open');
      const plain = cells(plainHoles, vBot, true);
      emitCells(mid.masonry, plain, 0, Nn, 1);
      emitCells(far.masonry, plain, 0, Nn, 1);

      // inner faces: parapets and parapet gables, open halls, gateways, every wall of a ruin; wall-top caps
      const uIn0 = startConvex ? th : -th, uIn1 = endConvex ? L - th : L + th;
      const innerQuads = (holes, vStart) => cells(holes, vStart, false).map(q => [Math.max(q[0], uIn0), Math.min(q[1], uIn1), q[2], q[3], q[4]]).filter(q => q[1] - q[0] > 1e-3);
      const inN = mul(Nn, -1);
      const innerU = u => u <= 1e-6 ? uIn0 : u >= L - 1e-6 ? uIn1 : clamp(u, uIn0, uIn1);
      const caps = (gb, kind) => { for (let i = 0; i < Tp.length - 1; i++) { const a = Tp[i], b = Tp[i + 1]; if (b[0] - a[0] < 1e-5) continue; gb.poly([P(a[0], a[1], 0), P(b[0], b[1], 0), P(innerU(b[0]), b[1], th), P(innerU(a[0]), a[1], th)], [0, 1, 0], [[a[0], 0], [b[0], 0], [innerU(b[0]), th], [innerU(a[0]), th]], rk, kind); } };
      if (ruin > 0.3 || vol.open || vol.gate) {
        for (const [gb, holes] of [[near.masonry, opens], [mid.masonry, plainHoles]]) { emitCells(gb, innerQuads(holes, vBot), th, inN, ruin > 0.3 ? 6 : 0); caps(gb, ruin > 0.3 ? 6 : 2); }
      } else if ((vol.flat && K.parapet > 0.02) || (vol.parapetGable && frontLike)) {
        for (const gb of [near.masonry, mid.masonry]) { emitCells(gb, innerQuads([], vol.H), th, inN, 0); caps(gb, 2); }
      }

      // ---- near-only detail ----------------------------------------------------------------------------------------
      const fbox = (gb, ua, ub2, va, vb2, dIn, dOut, kind, uvMode = 'facade', skip = ['-z']) => {
        const c = P((ua + ub2) / 2, (va + vb2) / 2, (dIn - dOut) / 2), ex = mul(U, (ub2 - ua) / 2), ey = [0, (vb2 - va) / 2, 0], ez = mul(Nn, (dIn + dOut) / 2);
        let uvFn = fUV;
        if (uvMode === 'local') { const o = sub(sub(sub(c, ex), ey), ez); uvFn = p => [dot(sub(p, o), U), p[1] - o[1]]; }
        gb.box(c, ex, ey, ez, rk, kind, uvFn, skip);
      };
      const minT = Math.min(...Tp.map(p => p[1]));
      // extrude a section (out, up) along the facade; mitred at convex corners so returns meet, capped elsewhere
      const extrude = (gb, prof, ua, ub, vBase, sOut, sUp, kind, mitre = [startConvex, endConvex]) => {
        const pts = prof.map(([o2, u2]) => [o2 * sOut, u2 * sUp]);
        const us = o2 => (mitre[0] && ua <= 0.001 ? ua - o2 : ua), ue = o2 => (mitre[1] && ub >= L - 0.001 ? ub + o2 : ub);
        for (let i = 0; i < pts.length - 1; i++) {
          const [o1, u1] = pts[i], [o3, u3] = pts[i + 1], dO = o3 - o1, dU = u3 - u1, l = Math.hypot(dO, dU) || 1;
          const nrm = norm(add(mul(Nn, dU / l), [0, -dO / l, 0]));
          gb.poly([P(us(o1), vBase + u1, -o1), P(ue(o1), vBase + u1, -o1), P(ue(o3), vBase + u3, -o3), P(us(o3), vBase + u3, -o3)], nrm,
            [[us(o1), vBase + u1], [ue(o1), vBase + u1], [ue(o3), vBase + u3], [us(o3), vBase + u3]], rk, kind);
        }
        const tris = THREE.ShapeUtils.triangulateShape(pts.map(p => new THREE.Vector2(p[0], p[1])), []);
        for (const [end, uu] of [[0, ua], [1, ub]]) {
          if (mitre[end] && (end ? ub >= L - 0.001 : ua <= 0.001)) continue;
          for (const t3 of tris) { const q = t3.map(i => pts[i]); gb.poly(q.map(p => P(uu, vBase + p[1], -p[0])), mul(U, end ? 1 : -1), q.map(p => [p[0], vBase + p[1]]), rk, kind); }
        }
      };
      const hidden = (u, v) => { const q = P(u, v, -0.3); return hiddenBy(vol, q[0], q[1], q[2]); };

      if (K.baseCourse > 0.01 && ruin < 0.95 && !vol.open && vol.y0 - ground < 0.5) {
        const doors = opens.filter(o => o.type === 'door' || o.type === 'open').sort((a, b) => a.u0 - b.u0);
        let a = -0.03; const spans = [];
        for (const d of doors) { spans.push([a, d.u0 - 0.02]); a = d.u1 + 0.02; }
        spans.push([a, L + 0.03]);
        for (const [s0, s1] of spans) if (s1 - s0 > 0.05) fbox(Wn.masonry, s0, s1, vBot, Math.min(K.baseCourse, minT), 0.05, 0.03, 7);
      }
      if (K.stringCourse > 0.01) for (let s = 1; s < vol.storeys; s++) {
        const v1 = floorAt(s) - 0.02, v0 = v1 - K.stringCourse;
        if (minT > v1 + 0.05) {
          if (hero) extrude(Wn.masonry, PROF.stringCourse, 0, L, v0, 0.06, K.stringCourse, 2);
          else fbox(Wn.masonry, startConvex ? -0.04 : 0, endConvex ? L + 0.04 : L, v0, v1, 0.05, 0.04, 2);
        }
      }
      if (K.cornice > 0.01 && (eave || vol.flat) && ruin < 0.35) {
        const c = K.cornice, Hc = vol.flat ? vol.H + 0.02 : vol.H;
        const ext = d => [startConvex ? -d : 0, endConvex ? L + d : L];
        if (hero) extrude(Wn.masonry, PROF.cornice, 0, L, Hc - 0.38, c, 0.38, 2);
        else {
          let [a, b] = ext(0.05); fbox(Wn.masonry, a, b, Hc - 0.34, Hc - 0.2, 0.05, 0.05, 2);
          [a, b] = ext(c * 0.55); fbox(Wn.masonry, a, b, Hc - 0.2, Hc - 0.1, 0.05, c * 0.55, 2);
          [a, b] = ext(c); fbox(Wn.masonry, a, b, Hc - 0.1, Hc, 0.05, c, 2);
        }
      }
      if (K.quoins > 0.5) for (const [isEnd, cvx] of [[0, startConvex], [1, endConvex]]) {
        if (!cvx) continue;
        const top = Math.min(isEnd ? Tf(L) : Tf(0), vol.H) - 0.05;
        for (let k = 0, v = Math.max(vBot, K.baseCourse > 0.01 ? K.baseCourse : vBot); v + 0.26 < top; k++, v += 0.3) {
          const long = ((k + isEnd) % 2) === 0, w = (long ? 0.5 : 0.28) + ihash(seed, ei * 31 + k, isEnd) * 0.06;
          if (hidden(isEnd ? L - 0.1 : 0.1, v + 0.15)) continue;
          fbox(Wn.masonry, isEnd ? L - w : -0.025, isEnd ? L + 0.025 : w, v + 0.01, v + 0.29, 0.05, 0.025, 2);
        }
      }
      // buttresses between bays on the long sides (churches, Sahel pilasters)
      if (K.pinnacles > 0.5 && !party && ruin < 0.6) {
        const us = [0.3, L - 0.3]; for (let k = 0; k <= nB; k++) us.push(margin + k * bayW);
        const top = (vol.flat ? vol.H + K.parapet : vol.H) + 0.5;
        for (const u of [...new Set(us.map(x => Math.round(x * 100) / 100))]) {
          if (u < 0.25 || u > L - 0.25 || hidden(u, top - 0.5)) continue;
          fbox(Wn.masonry, u - 0.28, u + 0.28, vBot, top, 0.05, 0.32, 0, 'facade', ['-z']);
          fbox(out[1].masonry, u - 0.28, u + 0.28, vBot, top, 0.05, 0.32, 1, 'facade', ['-z']);
          Wn.masonry.cyl(P(u, top, -0.14), P(u, top + 0.75, -0.14), 0.26, 8, rk, 0, { caps: true, r1: 0.02 });
        }
      }
      if (K.buttresses > 0.5 && !(K.pinnacles > 0.5) && !frontLike && !party && L > 6 && !vol.tower) {
        for (let k = 0; k <= nB; k++) {
          const u = margin + k * bayW; if (u < 0.4 || u > L - 0.4) continue;
          const h = Math.min(vol.H, minT) - 0.3;
          fbox(Wn.masonry, u - 0.32, u + 0.32, vBot, h * 0.55, 0.05, 0.75, 2, 'facade', ['-z']);
          fbox(Wn.masonry, u - 0.26, u + 0.26, h * 0.55, h, 0.05, 0.42, 2, 'facade', ['-z']);
        }
      }
      // projecting beam ends: vigas under the parapet, toron rows on earth walls
      if (K.beamEnds > 0.5 && ruin < 0.6) {
        const rows = vol.flat ? [vol.H - 0.25] : [vol.H - 0.2];
        if (K.wall === 6 && vol.H > 5) rows.push(vol.H * 0.55, vol.H * 0.3);
        for (const vv of rows) for (let u = 0.45; u < L - 0.3; u += 0.75) if (!hidden(u, vv)) Wn.wood.cyl(P(u, vv, 0.1), P(u, vv - 0.04, -0.5 - ihash(seed, Math.round(u * 10), Math.round(vv)) * 0.15), 0.085, 6, rk, woodPack(W_.raw, 0.2, 0.6), { caps: true });
      }
      // projecting vertical signs and a glowing fascia over the shopfront
      if (K.neonSigns > 0 && frontLike && !party && vol.storeys >= 2 && ruin < 0.4 && rnd() < K.neonSigns) {
        const u = rnd() < 0.5 ? 0.45 : L - 0.45, v0s = floorAt(1) + 0.3, v1s = Math.min(minT - 0.4, floorAt(Math.min(vol.storeys, 6)) - 0.2);
        if (v1s - v0s > 1.5) {
          const c = P(u, (v0s + v1s) / 2, -0.42), ex = [Nn[0] * 0.36, 0, Nn[2] * 0.36], ey = [0, (v1s - v0s) / 2, 0], ez = mul(U, 0.09), o2 = sub(sub(c, ex), ey);
          const dn = norm(ex), gk = glassPack(rnd(), 0.72, Math.min(3.15, v1s - v0s), G_.sign);
          for (const gb of [Wn.glass, out[1].glass]) gb.box(c, ex, ey, ez, rk, gk, p => [dot(sub(p, o2), dn) / 0.72, (p[1] - o2[1]) / (v1s - v0s)], null);
          Wn.metal.beam(P(u, v1s + 0.05, 0), P(u, v1s + 0.05, -0.8), 0.03, 0.03, rk, M_.rail); Wn.metal.beam(P(u, v0s - 0.05, 0), P(u, v0s - 0.05, -0.8), 0.03, 0.03, rk, M_.rail);
        }
        const fy = floorAt(1) - 0.75;
        if (fy > 2.2) for (const gb of [Wn.glass, out[1].glass]) gb.poly([P(0.25, fy, -0.12), P(L - 0.25, fy, -0.12), P(L - 0.25, fy + 0.55, -0.12), P(0.25, fy + 0.55, -0.12)], Nn, [[0, 0], [1, 0], [1, 1], [0, 1]], rk, glassPack(rnd(), Math.min(3.15, L - 0.5), 0.55, G_.sign));
      }
      // service wires along the facade with a meter box
      if (K.wires > 0.5 && !party && (frontLike || rnd() < 0.3) && ruin < 0.5) {
        const vw = floorAt(1) + 0.25;
        for (const off of [0, 0.12]) {
          let prev = P(0.05, vw + off, -0.06);
          for (let i = 1; i <= 6; i++) { const u = 0.05 + (L - 0.1) * i / 6, sag = 0.06 * Math.sin(Math.PI * (i % 2 ? 0.5 : 1)); const p = P(u, vw + off - sag, -0.06); Wn.metal.cyl(prev, p, 0.008, 4, rk, M_.wire); prev = p; }
        }
        const mu = L * (0.15 + 0.2 * rnd());
        fbox(Wn.metal, mu - 0.2, mu + 0.2, 1.4, 1.9, 0.0, 0.12, M_.ac, 'facade', ['-z']);
        Wn.metal.cyl(P(mu, 1.9, -0.06), P(mu, vw, -0.06), 0.015, 4, rk, M_.wire);
      }

      scifiFacade({ K, out, P, Nn, L, vol, floorAt, minT, hidden, rk, hh, ei, frontLike, party, opens, margin, bayW, nB, fbox, ruin, hue, vBot, hero });

      // openings: reveals, arches, sills, lintels, frames, glass, screens, shutters, doors, steps, balconies, extras
      // (near only and free of rnd(), so a lite pass skips the whole loop)
      for (const op of o.lite ? [] : opens) {
        if (op.v0 >= capV) continue;
        const { u0, u1, v0, v1 } = op, isDoor = op.type === 'door', isFrench = op.type === 'french', isOpen = op.type === 'open';
        const d = isOpen ? th : K.reveal;
        const lost = ruin > 0.3 && op.rnd < smooth(0.25, 0.8, ruin);
        const dRev = ruin > 0.3 || isOpen ? th : d;
        const w = u1 - u0, uc = (u0 + u1) / 2;
        // arches: the hole is rectangular; spandrels fill the top corners and an arc of reveal faces follows the curve
        let vs = v1, arc = null;
        if (op.arch) {
          const pointed = op.arch === 2, rise = pointed ? w * 0.866 : w / 2;
          vs = v1 - rise; arc = [];
          const nS = 10;
          for (let i = 0; i <= nS; i++) {
            const f = i / nS;
            if (pointed) { const left = f <= 0.5, g = left ? f * 2 : (1 - f) * 2, ang = Math.PI - g * Math.PI / 3; const cx0 = left ? u1 : u0; const pu = cx0 + w * Math.cos(left ? ang : Math.PI - ang) * 1, pv = vs + w * Math.sin(ang); arc.push([left ? u1 + w * Math.cos(ang) : u0 - w * Math.cos(ang), pv]); void pu; }
            else { const ang = Math.PI * (1 - f); arc.push([uc + (w / 2) * Math.cos(ang), vs + (w / 2) * Math.sin(ang)]); }
          }
          const mi = Math.floor(arc.length / 2);
          for (const gb of [Wn.masonry]) {
            gb.poly([P(u0, v1, 0), ...arc.slice(0, mi + 1).map(p => P(p[0], p[1], 0))], Nn, [[u0, v1], ...arc.slice(0, mi + 1)], rk, 0);
            gb.poly([P(u1, v1, 0), ...arc.slice(mi).reverse().map(p => P(p[0], p[1], 0))], Nn, [[u1, v1], ...arc.slice(mi).reverse()], rk, 0);
            for (let i = 0; i < arc.length - 1; i++) {
              const a = arc[i], b = arc[i + 1], mdx = (a[0] + b[0]) / 2 - uc, mdy = (a[1] + b[1]) / 2 - vs;
              const nrm = norm(add(mul(U, -mdx), [0, -Math.max(0.01, mdy), 0]));
              gb.poly([P(a[0], a[1], 0), P(b[0], b[1], 0), P(b[0], b[1], dRev), P(a[0], a[1], dRev)], nrm, [[a[0], 0], [b[0], 0], [b[0], dRev], [a[0], dRev]], rk, 0);
            }
          }
          // voussoirs: a band of dressed stone round the arch where the style has stone lintels
          if (K.lintel === 0 && !isOpen) for (let i = 0; i < arc.length - 1; i++) {
            const a = arc[i], b = arc[i + 1], ca = [(a[0] - uc) * 1.22 + uc, (a[1] - vs) * 1.22 + vs], cb = [(b[0] - uc) * 1.22 + uc, (b[1] - vs) * 1.22 + vs];
            Wn.masonry.poly([P(a[0], a[1], -0.015), P(b[0], b[1], -0.015), P(cb[0], cb[1], -0.015), P(ca[0], ca[1], -0.015)], Nn, [a, b, cb, ca], rk, 2);
          }
        }
        // reveals continue the wall surface into the opening
        const rv = [[[[u0, v0, 0], [u0, vs, 0], [u0, vs, dRev], [u0, v0, dRev]], U], [[[u1, v0, 0], [u1, vs, 0], [u1, vs, dRev], [u1, v0, dRev]], mul(U, -1)],
          [[[u0, v0, 0], [u1, v0, 0], [u1, v0, dRev], [u0, v0, dRev]], [0, 1, 0]]];
        if (!op.arch) rv.push([[[u0, v1, 0], [u1, v1, 0], [u1, v1, dRev], [u0, v1, dRev]], [0, -1, 0]]);
        for (const [q, nrm] of rv) Wn.masonry.poly(q.map(p => P(p[0], p[1], p[2])), nrm, q.map(p => Math.abs(nrm[1]) > 0.5 ? [p[0], p[2]] : [p[2] + u0, p[1]]), rk, 0);
        if (isOpen) {
          if (op.gateway && K.gateForm !== 1) { /* gate leaves, standing open */
            for (const sd of [0, 1]) { const hu = sd ? u1 : u0, dir = sd ? -1 : 1; const c = add(P(hu, (v0 + vs) / 2 + 0.2, th * 0.6), mul(Nn, 0)); const ang = 1.25; const dv = add(mul(U, dir * Math.cos(ang)), mul(Nn, -Math.sin(ang))); Wn.wood.box(add(c, mul(dv, w / 4)), mul(dv, w / 4), [0, (vs - 0.2) / 2, 0], mul(norm(cross(dv, [0, 1, 0])), 0.04), rk, woodPack(W_.plank, w / 2, vs), p => [p[0] + p[2], p[1]], null); }
          }
          continue;
        }
        if (!isDoor && !isFrench) {
          if (hero) extrude(Wn.masonry, [[-d, 0], [0.03, 0], [0.03, 0.012], [0.045, 0.012], [0.045, 0], [0.075, 0], [0.075, 0.04], [0.06, 0.065], [-d, 0.065]], u0 - 0.07, u1 + 0.07, v0 - 0.065, 1, 1, 2, [false, false]);
          else fbox(Wn.masonry, u0 - 0.07, u1 + 0.07, v0 - 0.065, v0, d, 0.06, 2, 'facade', []);
        }
        if (!op.arch) {
          if (K.lintel === 0) fbox(Wn.masonry, u0 - 0.13, u1 + 0.13, v1, v1 + 0.2, 0.05, 0.018, 2);
          else if (K.lintel === 1) fbox(Wn.masonry, u0 - 0.06, u1 + 0.06, v1, v1 + 0.225, 0.05, 0.006, 3);
        }
        if (lost) continue;
        const fwF = 0.065, dz0 = d - 0.04, dz1 = d + 0.04, seed3 = op.rnd3;
        const glassRect = (a0, a1, b0, b1, kind, depth = d) => {
          const gw = a1 - a0, gh = b1 - b0;
          Wn.glass.poly([P(a0, b0, depth), P(a1, b0, depth), P(a1, b1, depth), P(a0, b1, depth)], Nn, [[0, 0], [1, 0], [1, 1], [0, 1]], rk, glassPack(seed3, gw, gh, kind));
          if (hero && kind === G_.glass) {
            const nc = Math.max(1, Math.round(K.glazingCols)), nr = Math.max(1, Math.round(K.glazingRows));
            for (let i = 1; i < nc; i++) { const u = a0 + gw * i / nc; fbox(Wn.wood, u - 0.011, u + 0.011, b0, b1, depth + 0.004, 0.026 - depth, 3, 'local', ['-z']); }
            for (let j = 1; j < nr; j++) { const v = b0 + gh * j / nr; fbox(Wn.wood, a0, a1, v - 0.011, v + 0.011, depth + 0.004, 0.026 - depth, 3, 'local', ['-z']); }
          }
        };
        const frameRect = (a0, a1, b0, b1) => {
          fbox(Wn.wood, a0, a0 + fwF, b0, b1, dz1, -dz0, 3, 'local', []); fbox(Wn.wood, a1 - fwF, a1, b0, b1, dz1, -dz0, 3, 'local', []);
          fbox(Wn.wood, a0 + fwF, a1 - fwF, b0, b0 + fwF, dz1, -dz0, 3, 'local', []); fbox(Wn.wood, a0 + fwF, a1 - fwF, b1 - fwF, b1, dz1, -dz0, 3, 'local', []);
        };
        const archGlass = (kind) => {
          if (!arc) return;
          const pts = arc.map(p => [clamp(p[0], u0 + fwF, u1 - fwF), Math.max(vs, p[1] - fwF)]);
          const gwA = w - 2 * fwF, ghA = v1 - v0 - fwF;
          Wn.glass.poly([P(uc, vs, d), ...pts.map(p => P(p[0], p[1], d))], Nn, [[0.5, (vs - v0) / ghA], ...pts.map(p => [(p[0] - u0 - fwF) / gwA, (p[1] - v0) / ghA])], rk, glassPack(seed3, gwA, ghA, kind));
        };
        if (isDoor) {
          const fam = op.fam;
          const fan = K.fanlight > 0.5 && fam <= 1 ? 0.45 : 0;
          const hL = (vs - v0) - fan;
          fbox(Wn.wood, u0, u0 + 0.06, v0, vs, dz1, -dz0, 3, 'local', []); fbox(Wn.wood, u1 - 0.06, u1, v0, vs, dz1, -dz0, 3, 'local', []);
          if (!op.arch) fbox(Wn.wood, u0 + 0.06, u1 - 0.06, v1 - 0.06, v1, dz1, -dz0, 3, 'local', []);
          const lw = w - 0.12, open = ruin > 0.3 && op.rnd2 < 0.5;
          const leaf = (a0, a1, b0, b1, kind, depth = d + 0.01) => {
            const c = P((a0 + a1) / 2, (b0 + b1) / 2, depth), ex = mul(U, (a1 - a0) / 2), ey = [0, (b1 - b0) / 2, 0], ez = mul(Nn, 0.025), o2 = sub(sub(sub(c, ex), ey), ez);
            Wn.wood.box(c, ex, ey, ez, rk, woodPack(kind, a1 - a0, b1 - b0), p => [dot(sub(p, o2), U), p[1] - o2[1]], ['-z']);
          };
          if (!open) {
            if (fam === 2) { /* sliding: lattice or shoji panels, one slid aside */
              const nP = Math.max(2, Math.round(lw / 0.9)), pw = lw / nP;
              for (let i = 0; i < nP; i++) {
                const a0 = u0 + 0.06 + i * pw, shoji = K.window === 2 || vol.platform;
                if (shoji) { frameRect(a0, a0 + pw, v0, vs); glassRect(a0 + fwF, a0 + pw - fwF, v0 + 0.25, vs - fwF, G_.shoji); fbox(Wn.wood, a0 + fwF, a0 + pw - fwF, v0, v0 + 0.25, d + 0.02, -d, W_.panel, 'local', []); }
                else leaf(a0, a0 + pw, v0, vs, W_.lattice, d + 0.01 + (i % 2) * 0.04);
              }
            } else if (fam === 4) { /* shopfront: glazing over a stall riser, door to one side */
              const dw = 0.95;
              glassRect(u0 + 0.06 + dw, u1 - 0.06, v0 + 0.55, vs - 0.06, G_.plain);
              fbox(Wn.wood, u0 + 0.06 + dw, u1 - 0.06, v0, v0 + 0.55, d + 0.03, -d + 0.03, W_.panel, 'local', []);
              fbox(Wn.wood, u0 + dw, u0 + 0.06 + dw, v0, vs, dz1, -dz0, 3, 'local', []);
              leaf(u0 + 0.06, u0 + dw, v0, vs - 0.5, W_.panel); glassRect(u0 + 0.1, u0 + dw - 0.04, vs - 0.48, vs - 0.06, G_.plain);
            } else if (fam === 7) { /* airlock: hazard frame, a heavy leaf with a port, a lit header */
              for (const [a, b, c0, c1] of [[u0, u0 + 0.14, v0, vs], [u1 - 0.14, u1, v0, vs], [u0, u1, vs - 0.14, vs]]) fbox(Wn.metal, a, b, c0, c1, d + 0.02, 0.06, M_.hazard, 'local', []);
              fbox(Wn.metal, u0 + 0.14, u1 - 0.14, v0, vs - 0.14, d + 0.02, -(d - 0.06), M_.dark, 'local', ['-z']);
              glassRect(uc - 0.17, uc + 0.17, v0 + 1.35, v0 + 1.7, G_.plain, d - 0.07);
              fbox(Wn.glass, u0, u1, vs + 0.05, vs + 0.12, 0, 0.05, glassPack(hue / 8, 1, 0.07, G_.strip), 'local', ['-z']);
            } else if (fam === 8) { /* hangar: sliding ribbed leaves on a top track, hazard kick plates */
              const nLf = Math.max(2, Math.round(lw / 3)), pw = lw / nLf;
              for (let i = 0; i < nLf; i++) { const a = u0 + 0.06 + i * pw; fbox(Wn.masonry, a, a + pw - 0.02, v0, vs - 0.1, d - 0.02 - (i % 2) * 0.12, -(d - 0.12 - (i % 2) * 0.12), 8, 'local', ['-z']); fbox(Wn.metal, a, a + pw - 0.02, v0, v0 + 0.35, d - 0.2 - (i % 2) * 0.12, -(d - 0.25 - (i % 2) * 0.12), M_.hazard, 'local', ['-z']); }
              fbox(Wn.metal, u0 - 1.0, u1 + 1.0, vs, vs + 0.25, 0, 0.3, M_.dark, 'local', ['-z']);
            } else if (fam === 6) { frameRect(u0 + 0.06, u1 - 0.06, v0, vs); glassRect(u0 + 0.12, u1 - 0.12, v0 + 0.06, vs - 0.06, G_.glass); }
            else {
              const kindD = fam === 1 ? W_.panel : W_.plank;
              if (fam === 5 && lw > 1.6) { leaf(u0 + 0.06, uc, v0, v0 + hL, W_.plank); leaf(uc, u1 - 0.06, v0, v0 + hL, W_.plank); }
              else leaf(u0 + 0.06, u1 - 0.06, v0, v0 + hL, kindD);
              if (hero) { /* handle, letterbox and knocker on panels; strap hinges on planks */
                const latch = hh(ei, op.bay, 3) < 0.5 ? u0 + 0.16 : u1 - 0.16, front = d - 0.015;
                Wn.metal.cyl(P(latch, v0 + 1.02, front), P(latch, v0 + 1.02, front - 0.07), 0.026, 8, rk, M_.rail, { caps: true, r1: 0.032 });
                if (kindD === W_.panel) {
                  fbox(Wn.metal, uc - 0.14, uc + 0.14, v0 + 0.86, v0 + 0.92, front + 0.005, -front + 0.012, M_.rail, 'local', ['-z']);
                  if (hL > 2.0) Wn.metal.cyl(P(uc, v0 + 1.5, front - 0.02), P(uc, v0 + 1.5, front - 0.035), 0.06, 12, rk, M_.rail, { caps: true });
                } else for (const vh of [v0 + 0.3, v0 + hL - 0.35]) fbox(Wn.metal, u0 + 0.06, u0 + 0.06 + lw * 0.7, vh - 0.025, vh + 0.025, front + 0.005, -front + 0.008, M_.rail, 'local', ['-z']);
              }
              if (op.arch && arc) { /* arched leaf head: plank fan */
                const pts = arc.map(p => P(clamp(p[0], u0 + 0.06, u1 - 0.06), Math.max(vs, p[1] - 0.06), d + 0.035));
                Wn.wood.poly([P(uc, vs, d + 0.035), ...pts], mul(Nn, 1), [[lw / 2, hL], ...arc.map(p => [p[0] - u0, p[1] - v0])], rk, woodPack(W_.plank, lw, v1 - v0));
              }
            }
          }
          if (fan > 0) { fbox(Wn.wood, u0 + 0.06, u1 - 0.06, v0 + hL - 0.03, v0 + hL + 0.04, dz1, -dz0, 3, 'local', []); glassRect(u0 + 0.06, u1 - 0.06, v0 + hL + 0.04, v1 - 0.06, G_.glass); }
          if (vol.pl > 0.06 && !vol.platform) {
            const nS = Math.max(1, Math.round(vol.pl / 0.17)), hS = vol.pl / nS;
            for (let i = 0; i < nS; i++) fbox(Wn.masonry, u0 - 0.15, u1 + 0.15, i === nS - 1 ? vBot : vol.pl - (i + 1) * hS, vol.pl - i * hS, 0.05, 0.32 * (i + 1), 7, 'facade', ['-z']);
          }
          // things at the door: noren, signboard, lanterns, awning
          if (K.noren > 0.5 && ruin < 0.3) for (let i = 0; i < 3; i++) { const a0 = u0 + 0.06 + i * (lw / 3), a1 = a0 + lw / 3 - 0.02; fbox(Wn.wood, a0, a1, v1 - 0.75, v1 - 0.05, -0.02, 0.05, woodPack(W_.fabric, lw / 3, 0.7), 'local', []); }
          if (K.signboard > 0.5 && ruin < 0.5) fbox(Wn.wood, u0 - 0.25, u1 + 0.25, v1 + 0.28, v1 + 0.78, 0.0, 0.06, woodPack(W_.plank, w + 0.5, 0.5), 'local', ['-z']);
          if (op.rnd2 < K.lanterns && ruin < 0.3) {
            const lp = P(u1 + 0.35, v1 - 0.2, -0.3);
            Wn.glass.cyl([lp[0], lp[1] - 0.25, lp[2]], [lp[0], lp[1] + 0.25, lp[2]], 0.17, 10, rk, glassPack(0.5, 1.07, 0.5, G_.lamp), { caps: true });
            Wn.metal.cyl([lp[0], lp[1] + 0.25, lp[2]], add(P(u1 + 0.35, v1 + 0.15, 0), [0, 0, 0]), 0.012, 4, rk, M_.wire);
          }
          if (op.rnd3 < K.awnings && ruin < 0.4) awning(u0 - 0.15, u1 + 0.15, v1 + 0.15);
          continue;
        }
        // windows: by family
        const fam = op.fam;
        const gw = w - 2 * fwF;
        frameRect(u0, u1, v0, vs);
        if (fam === 3 || fam === 7) { /* koshi lattice (or a mashrabiya front) */
          const c = P(uc, (v0 + vs) / 2, d * 0.5), ex = mul(U, w / 2 - fwF), ey = [0, (vs - v0) / 2 - fwF, 0], ez = mul(Nn, 0.03), o2 = sub(sub(sub(c, ex), ey), ez);
          Wn.wood.box(c, ex, ey, ez, rk, woodPack(fam === 7 ? W_.mash : W_.lattice, w - 2 * fwF, vs - v0 - 2 * fwF), p => [dot(sub(p, o2), U), p[1] - o2[1]], ['-z']);
          if (fam === 7 && op.storey > 0) mashrabiya(u0, u1, v0, v1);
        } else if (!(ruin > 0.15 && op.rnd2 < ruin * 1.2)) {
          if (fam === 8) { const nM = Math.max(1, Math.round(w / 1.5)); for (let i = 1; i < nM; i++) { const um = u0 + w * i / nM; fbox(Wn.wood, um - 0.03, um + 0.03, v0 + fwF, vs - fwF, d, 0.02 - d, 3, 'local', []); } }
          const gk = fam === 2 ? G_.shoji : fam === 6 || fam === 8 ? G_.plain : (vol.nave || (vol.belfry && fam >= 4)) ? G_.stained : G_.glass;
          glassRect(u0 + fwF, u1 - fwF, v0 + fwF, vs - (arc ? 0 : fwF), gk);
          archGlass(gk);
        }
        if (fam === 1 && !isFrench) fbox(Wn.wood, u0 + fwF, u1 - fwF, (v0 + vs) / 2 - 0.03, (v0 + vs) / 2 + 0.03, d, 0.03 - d, 3, 'local', []);
        if ((fam === 0 && K.glazingCols === 2) || isFrench) fbox(Wn.wood, uc - 0.025, uc + 0.025, v0 + fwF, vs - fwF, d, 0.02 - d, 3, 'local', []);
        if (op.storey === 0 && op.rnd2 < K.grille && fam !== 3) for (let i = 1; i < 6; i++) { const u = u0 + w * i / 6; Wn.metal.cyl(P(u, v0 + 0.02, d * 0.3), P(u, vs - 0.02, d * 0.3), 0.012, 4, rk, M_.rail); }
        // shutters: two leaves hinged at the wall face; open ones lie back against the wall, some ajar, some shut
        if (op.rnd < K.shutters && fam <= 1 && !op.arch) {
          const leafW = w / 2, h = vs - v0, sth = 0.035;
          for (const side of [0, 1]) {
            const r = ihash(seed, ei * 977 + op.storey * 31 + op.bay, side + 7);
            if (ruin > 0.3 && r < ruin * 0.7) continue;
            const isOpenL = r < K.shutterOpen + (ruin > 0.3 ? 0.3 : 0);
            let ang = isOpenL ? Math.PI * (0.86 + 0.13 * ihash(seed, op.bay, side * 13 + op.storey)) : (ihash(seed, op.storey, side + 99) < 0.2 ? 0.25 : 0.02);
            if (ruin > 0.3 && r < ruin) ang = Math.PI * (0.45 + 0.3 * r);
            const sgn = side ? -1 : 1, hu = side ? u1 : u0;
            const dir = add(mul(U, sgn * Math.cos(ang)), mul(Nn, Math.sin(ang))), nr = add(mul(Nn, Math.cos(ang)), mul(U, -sgn * Math.sin(ang)));
            const hinge = P(hu, v0 + h / 2, -(sth + 0.008));
            const c = sub(add(hinge, mul(dir, leafW / 2)), mul(nr, sth / 2)), ex = mul(dir, leafW / 2), ey = [0, h / 2 - 0.01, 0], ez = mul(nr, sth / 2);
            const o2 = sub(sub(c, ex), ey), ld = norm(dir);
            const leafUV = p => { const r2 = sub(p, o2); return [dot(r2, ld), r2[1]]; };
            if (hero && Math.round(K.shutterKind) === 0) {
              const nn = norm(nr), at = (x, y) => add(add(o2, mul(ld, x)), [0, y, 0]), pk2 = woodPack(W_.frame, leafW, h);
              const part = (x0, x1, y0, y1) => Wn.wood.box(at((x0 + x1) / 2, (y0 + y1) / 2), mul(ld, (x1 - x0) / 2), [0, (y1 - y0) / 2, 0], mul(nn, sth / 2), rk, woodPack(W_.painted, leafW, h), leafUV, null);
              part(0, 0.06, 0, h); part(leafW - 0.06, leafW, 0, h); part(0.06, leafW - 0.06, 0, 0.08); part(0.06, leafW - 0.06, h - 0.08, h); part(0.06, leafW - 0.06, h / 2 - 0.035, h / 2 + 0.035);
              const tilt = 0.75, sw = (leafW - 0.12) / 2;
              for (let y = 0.11; y < h - 0.1; y += 0.055) {
                if (Math.abs(y - h / 2) < 0.06) continue;
                const cc = at(leafW / 2, y);
                Wn.wood.box(cc, mul(ld, sw), add([0, Math.cos(tilt) * 0.004, 0], mul(nn, Math.sin(tilt) * 0.004)), add(mul(nn, Math.cos(tilt) * 0.022), [0, -Math.sin(tilt) * 0.022, 0]), rk, woodPack(W_.painted, leafW, h), leafUV, null);
              }
              void pk2;
            } else Wn.wood.box(c, ex, ey, ez, rk, woodPack(Math.round(K.shutterKind), leafW, h), leafUV, null);
          }
        }
        if (op.storey > 0 && !isFrench && op.rnd3 < K.flowerBoxes && ruin < 0.3) {
          fbox(Wn.wood, u0 - 0.02, u1 + 0.02, v0 - 0.3, v0 - 0.08, -0.05, 0.28, woodPack(W_.frame, w, 0.22), 'local', ['-z']);
          fbox(Wn.wood, u0, u1, v0 - 0.08, v0 + 0.14, -0.07, 0.3, woodPack(W_.flowers, w, 0.22), 'local', ['-z', '-y']);
        }
        if (op.storey === 0 && op.rnd3 < K.awnings && ruin < 0.4) awning(u0 - 0.1, u1 + 0.1, vs + 0.12);
        if (op.rnd2 < K.ac * 0.35 && ruin < 0.3 && !frontLike) {
          const au = u1 + 0.25 < L - 0.5 ? u1 + 0.25 : u0 - 1.05, av = v0 - 0.2;
          fbox(Wn.metal, au, au + 0.8, av, av + 0.55, 0.0, 0.3, M_.ac, 'facade', ['-z']);
        }
        if (isFrench) balcony(op);
      }
      if (vol.open && K.columns === 3 && !party) {
        const top = (vol.storeys > 1 ? floorAt(1) : storeyH(0)) - 0.35;
        for (let k = 0; k <= Math.max(1, nB); k++) {
          const u = nB >= 1 ? margin + k * bayW : (k ? L - 0.6 : 0.6);
          if (u < 0.45 || u > L - 0.45) continue;
          for (const [gb, seg] of [[Wn.masonry, 10], [out[1].masonry, 6]]) gb.cyl(P(u, vBot, th * 0.5), P(u, top, th * 0.5), 0.17, seg, rk, 2, { caps: false });
        }
      }
      if (runFloors) for (const s of runFloors) runBalcony(s);
      // pent roof (hisashi) along the street front between the ground floor and the floor above
      if (K.pentRoof > 0.05 && frontLike && vol.storeys >= 2 && !party && ruin < 0.6) {
        const D = K.pentRoof, tP = Math.tan(25 * Math.PI / 180), vt = floorAt(1) + 0.3, a = -0.15, b = L + 0.15, tkP = 0.12;
        const top = (u, dd) => P(u, vt - dd * tP + tkP, -dd), bot = (u, dd) => P(u, vt - dd * tP, -dd);
        const nrm = norm(add(mul(Nn, tP), [0, 1, 0]));
        for (const gb of [Wn.roof, out[1].roof]) gb.poly([top(a, 0), top(b, 0), top(b, D), top(a, D)], nrm, [[a, D / Math.cos(0.436)], [b, D / Math.cos(0.436)], [b, 0], [a, 0]], rk, 0);
        Wn.roof.poly([bot(a, D), bot(b, D), top(b, D), top(a, D)], mul(Nn, 1), [[a, 0], [b, 0], [b, tkP], [a, tkP]], rk, 3);
        for (const u of [a, b]) Wn.roof.poly([bot(u, 0), bot(u, D), top(u, D), top(u, 0)], mul(U, u < 0.5 ? -1 : 1), [[0, 0], [D, 0], [D, tkP], [0, tkP]], rk, 3);
        Wn.wood.poly([bot(a, 0), bot(b, 0), bot(b, D), bot(a, D)], norm(add(mul(Nn, -tP), [0, -1, 0])), [[a, 0], [b, 0], [b, D], [a, D]], rk, woodPack(W_.raw, 1, 1));
        for (let u = a + 0.2; u < b; u += 0.45) Wn.wood.beam(add(bot(u, 0.02), [0, -0.05, 0]), add(bot(u, D - 0.05), [0, -0.05, 0]), 0.03, 0.045, rk, woodPack(W_.raw, 0.1, D));
        if (K.ridge === 1) Wn.roof.cyl(top(a, 0.08), top(b, 0.08), 0.09, 5, rk, 1, { a0: 0, a1: Math.PI });
      }
      vol.fac.push({ A, B, L, U, Nn, P, Tp, eave, rec, startConvex, endConvex, party, opens, frontLike, backLike, fbox, nB, margin, bayW });

      function awning(a, b, v) {
        const top = P(a, v + 0.35, 0), dep = 1.0;
        const q = [P(a, v + 0.35, -0.02), P(b, v + 0.35, -0.02), P(b, v - 0.25, -dep), P(a, v - 0.25, -dep)];
        const nrm = norm(add(mul(Nn, 0.6), [0, 1, 0]));
        Wn.wood.poly(q, nrm, [[0, 0], [b - a, 0], [b - a, 1.1], [0, 1.1]], rk, woodPack(W_.fabric, Math.max(1.25, b - a), 1.1));
        Wn.wood.poly([q[3], q[2], P(b, v - 0.5, -dep), P(a, v - 0.5, -dep)], mul(Nn, 1), [[0, 0], [b - a, 0], [b - a, 0.25], [0, 0.25]], rk, woodPack(W_.fabric, Math.max(1.25, b - a), 0.25));
        void top;
      }
      function mashrabiya(a, b, v0b, v1b) {
        const dep = 0.55, a0 = a - 0.15, a1 = b + 0.15;
        fbox(Wn.wood, a0, a1, v0b - 0.2, v0b - 0.05, 0.02, dep, woodPack(W_.frame, a1 - a0, 0.15), 'local', ['-z']);
        fbox(Wn.wood, a0, a1, v1b + 0.05, v1b + 0.2, 0.02, dep, woodPack(W_.frame, a1 - a0, 0.15), 'local', ['-z']);
        const c = P((a0 + a1) / 2, (v0b + v1b) / 2, -dep + 0.02), ex = mul(U, (a1 - a0) / 2), ey = [0, (v1b - v0b) / 2 + 0.05, 0], ez = mul(Nn, 0.02), o2 = sub(sub(sub(c, ex), ey), ez);
        Wn.wood.box(c, ex, ey, ez, rk, woodPack(W_.mash, a1 - a0, v1b - v0b + 0.1), p => [dot(sub(p, o2), U), p[1] - o2[1]], ['-z']);
        for (const s of [a0, a1]) fbox(Wn.wood, s - 0.02, s + 0.02, v0b - 0.05, v1b + 0.05, 0.02, dep, woodPack(W_.mash, dep, v1b - v0b), 'local', []);
      }
      function balcony(op2) {
        if (op2.run) return;
        const fl = floorAt(op2.storey), du = 0.45, depth = 0.8, a = op2.u0 - du, b = op2.u1 + du;
        fbox(Wn.masonry, a, b, fl - 0.14, fl, 0.05, depth, 2, 'facade', ['-z']);
        for (const bu of [a + 0.15, b - 0.15]) fbox(Wn.masonry, bu - 0.08, bu + 0.08, fl - 0.5, fl - 0.14, 0.05, depth * 0.7, 2, 'facade', ['-z']);
        railing(a, b, fl, depth - 0.05, false);
      }
      function runBalcony(s) {
        const fl = floorAt(s), a = 0.3, b = L - 0.3, wooden = K.wall >= 3 && K.wall <= 5 || K.upperWall >= 3 && K.upperWall <= 5, depth = wooden ? 1.1 : 0.65;
        if (hidden(L / 2, fl + 0.5)) return;
        fbox(wooden ? Wn.wood : Wn.masonry, a, b, fl - 0.14, fl, 0.05, depth, wooden ? woodPack(W_.raw, b - a, 0.14) : 2, wooden ? 'local' : 'facade', ['-z']);
        if (K.wall === 7) { /* concrete: a deep slab with a solid parapet */
          fbox(Wn.masonry, a, b, fl - 0.24, fl + 1.0, -(depth - 0.14), depth, 0, 'facade', ['-z']);
          for (const [x0, x1] of [[a, a + 0.14], [b - 0.14, b]]) fbox(Wn.masonry, x0, x1, fl, fl + 1.0, 0.0, depth - 0.14, 0, 'facade', ['-z']);
          return;
        }
        if (wooden) for (let u = a + 0.3; u < b; u += 1.2) Wn.wood.beam(P(u, fl - 0.14, -0.02), P(u, fl - 0.7, 0.0), 0.05, 0.06, rk, woodPack(W_.raw, 0.1, 0.6));
        railing(a, b, fl, depth - 0.05, wooden);
      }
      function railing(a, b, fl, outD, wooden) {
        const rh = 0.95;
        const c0 = P(a + 0.03, fl + rh, -outD), c1 = P(b - 0.03, fl + rh, -outD), w0 = P(a + 0.03, fl + rh, 0), w1 = P(b - 0.03, fl + rh, 0);
        if (wooden) { /* carved board balustrade */
          const bw = (p, q) => { const pq = sub(q, p), L2 = len(pq), dn = norm(pq), side = norm(cross(dn, [0, 1, 0])); Wn.wood.box(add(mul(add(p, q), 0.5), [0, -rh / 2 + 0.05, 0]), mul(dn, L2 / 2), [0, rh / 2 - 0.05, 0], mul(side, 0.02), rk, woodPack(W_.lattice, Math.min(3.15, L2), rh), p2 => [dot(p2, dn), p2[1] - fl], null); };
          bw(c0, c1); bw(w0, c0); bw(w1, c1);
          for (const [p, q] of [[c0, c1], [w0, c0], [w1, c1]]) Wn.wood.beam(p, q, 0.05, 0.035, rk, woodPack(W_.raw, 0.1, 0.1));
          return;
        }
        const rail = (p0, p1, r) => Wn.metal.beam(p0, p1, r, r, rk, M_.rail);
        rail(c0, c1, 0.022); rail(w0, c0, 0.022); rail(w1, c1, 0.022);
        const lo = (p, q) => rail([p[0], fl + 0.08, p[2]], [q[0], fl + 0.08, q[2]], 0.015);
        lo(c0, c1); lo(w0, c0); lo(w1, c1);
        const bars = (p, q) => { const nn = Math.max(2, Math.round(len(sub(q, p)) / 0.12)); for (let i = 0; i <= nn; i++) { const x = add(p, mul(sub(q, p), i / nn)); Wn.metal.box([x[0], fl + rh / 2, x[2]], [0, rh / 2, 0], [0.008, 0, 0], [0, 0, 0.008], rk, M_.rail, pp => [pp[0] + pp[2], pp[1]], ['+y', '-y']); } };
        bars(c0, c1); bars(w0, c0); bars(w1, c1);
      }
    }

    // ---- verandas (porch, engawa, gallery) along the chosen sides, posts carrying the eaves or a porch roof ----------
    if (K.veranda > 0.05 && ruin < 0.6 && !vol.tower && vol.tier == null && !vol.gate && !vol.gateRoofed && vol.y0 - ground < 0.5) {
      const D = K.veranda, rec0 = R(vol.recs[0]);
      const sides = vol.fac.filter(f => !f.party && (K.verandaSides === 2 || f.frontLike || (K.verandaSides === 1 && f.backLike)));
      for (const f of sides) {
        const deckY = vol.pl > 0.05 ? vol.pl : 0.45, ext0 = K.verandaSides === 2 && f.startConvex ? D : 0, ext1 = K.verandaSides === 2 && f.endConvex ? D : 0;
        const a = -ext0, b = f.L + ext1;
        f.fbox(out[0].wood, a, b, deckY - 0.12, deckY, 0.02, D, woodPack(W_.raw, Math.min(3.15, b - a), 0.12), 'local', ['-z']);
        f.fbox(out[1].masonry, a, b, deckY - 0.12, deckY, 0.02, D, 2, 'facade', ['-z']);
        const deep = K.overhang >= D - 0.1 && !vol.flat;
        const postTop = deep ? vol.H - 0.05 : vol.pl + vol.gH - 0.15;
        const step = f.nB > 0 ? f.bayW : 2.4;
        const us = []; for (let u = (f.nB > 0 ? f.margin : 0.15) - (ext0 ? D : 0); u <= f.L + ext1 + 1e-3; u += step) us.push(u);
        if (ext0) us.unshift(-D + 0.1); if (ext1) us.push(f.L + D - 0.1);
        const uniqU = [...new Set(us.map(u => Math.round(u * 100) / 100))].filter(u => u >= a - 0.01 && u <= b + 0.01);
        for (const u of [...uniqU, a + 0.1, b - 0.1]) {
          const base = f.P(clamp(u, a + 0.1, b - 0.1), deckY, -(D - 0.12)), top = [base[0], vol.y0 + postTop, base[2]];
          out[0].wood.beam(base, top, 0.08, 0.08, rec0, woodPack(K.frame === 1 || vol.platform ? W_.painted : W_.raw, 0.16, postTop - deckY));
          out[0].wood.beam([base[0], vol.y0 + 0.02, base[2]], base, 0.06, 0.06, rec0, woodPack(W_.raw, 0.12, deckY));
        }
        // beam along the post heads
        out[0].wood.beam(f.P(a, postTop, -(D - 0.12)), f.P(b, postTop, -(D - 0.12)), 0.08, 0.1, rec0, woodPack(W_.raw, 3, 0.2));
        if (!deep) { /* its own lean-to porch roof */
          const y = postTop + 0.1, tP = Math.tan(18 * Math.PI / 180);
          const q = [f.P(a - 0.15, y + D * tP + 0.1, 0), f.P(b + 0.15, y + D * tP + 0.1, 0), f.P(b + 0.15, y, -(D + 0.25)), f.P(a - 0.15, y, -(D + 0.25))];
          const nrm = norm(add(mul(f.Nn, tP), [0, 1, 0]));
          out[0].roof.poly(q, nrm, [[0, D + 0.25], [b - a, D + 0.25], [b - a, 0], [0, 0]], rec0, 0);
          out[1].roof.poly(q, nrm, [[0, D + 0.25], [b - a, D + 0.25], [b - a, 0], [0, 0]], rec0, 0);
          out[0].wood.poly(q.map(p => add(p, [0, -0.08, 0])).reverse(), mul(nrm, -1), [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, woodPack(W_.raw, 1, 1));
        }
        if (K.verandaRail > 0.5) {
          const rh = 0.75, y = deckY + rh;
          out[0].wood.beam(f.P(a + 0.1, y, -(D - 0.12)), f.P(b - 0.1, y, -(D - 0.12)), 0.04, 0.03, rec0, woodPack(W_.painted, 3, 0.1));
          for (let u = a + 0.3; u < b - 0.2; u += 0.25) out[0].wood.beam(f.P(u, deckY, -(D - 0.12)), f.P(u, y, -(D - 0.12)), 0.018, 0.018, rec0, woodPack(W_.painted, 0.04, rh));
        }
        // steps up to a raised veranda at the door
        const door = f.opens.find(op => op.type === 'door');
        if (door && deckY > 0.3) { const nS = Math.max(2, Math.round(deckY / 0.18)), hS = deckY / nS; for (let i = 0; i < nS; i++) f.fbox(out[0].masonry, door.u0 - 0.3, door.u1 + 0.3, i * hS - (i === 0 ? 0.3 : 0), (i + 1) * hS, -D + 0.01, D + 0.3 * (nS - i), 7, 'facade', ['-z']); }
      }
    }
    // a raised podium for halls: stone base under the hall and its veranda, steps at the front
    if (vol.platform) {
      const P = roofParts(vol.poly)[0], ext = K.veranda + 0.6, rec0 = R(vol.recs[0]);
      const c = [P.c[0], vol.y0 + vol.pl / 2 - 0.2, P.c[1]];
      out[0].masonry.box(c, mul([P.ax[0], 0, P.ax[1]], P.hl + ext), [0, vol.pl / 2 + 0.2, 0], mul([P.aw[0], 0, P.aw[1]], P.hw + ext), rec0, 7, (p, nrm) => [Math.abs(nrm[1]) > 0.7 ? p[0] : p[0] + p[2], Math.abs(nrm[1]) > 0.7 ? p[2] : p[1]], ['-y']);
      out[1].masonry.box(c, mul([P.ax[0], 0, P.ax[1]], P.hl + ext), [0, vol.pl / 2 + 0.2, 0], mul([P.aw[0], 0, P.aw[1]], P.hw + ext), rec0, 7, (p, nrm) => [p[0] + p[2], p[1]], ['-y']);
      const f = vol.fac.find(f => f.frontLike);
      if (f) { const nS = Math.max(3, Math.round(vol.pl / 0.17)), hS = vol.pl / nS; for (let i = 0; i < nS; i++) f.fbox(out[0].masonry, f.L / 2 - 1.6, f.L / 2 + 1.6, i * hS - 0.3, (i + 1) * hS, -ext + 0.02, ext + 0.32 * (nS - i), 7, 'facade', ['-z']); }
    }

    // ---- roofs --------------------------------------------------------------------------------------------------------
    const rec0 = R(vol.recs[0]);
    const Hy = vol.y0 + vol.H;
    if (vol.flat) {
      const pts2 = vol.poly.map(p => new THREE.Vector2(p[0], p[1]));
      const tris = THREE.ShapeUtils.triangulateShape(pts2, []);
      const slabY = Hy + 0.03, capY = Hy + (ruin > 0.3 ? 0 : K.parapet);
      for (const tri of tris) {
        const q = tri.map(i => vol.poly[i]);
        if (ruin < 0.6) for (const gb of [out[0].roof, out[1].roof]) gb.poly(q.map(p => [p[0], slabY, p[1]]), [0, 1, 0], q.map(p => [p[0], p[1]]), rec0, 0);
        out[2].masonry.poly(q.map(p => [p[0], capY, p[1]]), [0, 1, 0], q.map(p => [p[0], p[1]]), rec0, 5);
        if (vol.open) for (const gb of [out[0].wood]) gb.poly(q.map(p => [p[0], Hy - 0.02, p[1]]), [0, -1, 0], q.map(p => [p[0], p[1]]), rec0, woodPack(W_.raw, 1, 1));
      }
      if (ruin < 0.5 && !vol.gate) for (const f of vol.fac) if (f.L > 2.5 && !f.party && !vol.tower) {
        const u = f.L * (0.3 + 0.4 * ihash(seed, f.rec, 5)), y = vol.H + 0.06;
        const p0 = f.P(u, y, 0.1), p1 = f.P(u, y, -0.32);
        out[0].masonry.box(mul(add(p0, p1), 0.5), mul(sub(p1, p0), 0.5), [0, 0.06, 0], mul(f.U, 0.07), rec0, 2, p => [p[0] + p[2], p[1]], null);
      }
      if (vol.gate) gateCoping(vol);
      if (K.chhatris > 0.5 && ruin < 0.5 && !vol.tower && vol.main) {
        const P = roofParts(vol.poly)[0], y = Hy + 0.03, fs = Math.sign(P.aw[0] * frontN[0] + P.aw[1] * frontN[1]) || 1;
        for (const sa of [-1, 1]) {
          const cx = P.c[0] + P.ax[0] * sa * (P.hl - 1.3) + P.aw[0] * fs * (P.hw - 1.3), cz = P.c[1] + P.ax[1] * sa * (P.hl - 1.3) + P.aw[1] * fs * (P.hw - 1.3);
          const A3 = [P.ax[0], 0, P.ax[1]], W3 = [P.aw[0], 0, P.aw[1]], uvS = (p, nrm) => [p[0] + p[2], p[1]];
          out[0].masonry.box([cx, y + 0.08, cz], mul(A3, 0.85), [0, 0.08, 0], mul(W3, 0.85), rec0, 2, uvS, ['-y']);
          for (const a of [-1, 1]) for (const w of [-1, 1]) out[0].masonry.box(add([cx, y + 0.95, cz], add(mul(A3, a * 0.62), mul(W3, w * 0.62))), mul(A3, 0.09), [0, 0.8, 0], mul(W3, 0.09), rec0, 2, uvS, null);
          out[0].masonry.box([cx, y + 1.82, cz], mul(A3, 0.95), [0, 0.07, 0], mul(W3, 0.95), rec0, 2, uvS, null);
          out[0].masonry.dome([cx, y + 1.89, cz], 0.78, 0.72, rec0, 2);
          out[1].masonry.dome([cx, y + 1.89, cz], 0.78, 0.72, rec0, 2, 6, 3);
          out[0].masonry.cyl([cx, y + 2.6, cz], [cx, y + 3.0, cz], 0.06, 6, rec0, 2, { caps: true, r1: 0.01 });
        }
      }
      if (rnd() < K.ladders && ruin < 0.6) {
        const f = vol.fac.find(ff => !ff.party && ff.L > 2.5); 
        if (f) {
          const u = f.L * (0.25 + 0.5 * rnd()), topV = vol.H + K.parapet + 0.9, lean2 = 0.28;
          for (const off of [-0.25, 0.25]) out[0].wood.cyl(f.P(u + off, -0.1, -topV * lean2), f.P(u + off, topV, -0.12), 0.045, 6, rec0, woodPack(W_.raw, 0.1, topV), { caps: true });
          for (let v = 0.3; v < topV - 0.2; v += 0.35) { const dd = -(topV * lean2) * (1 - v / topV) - 0.12 * (v / topV); out[0].wood.cyl(f.P(u - 0.25, v, dd), f.P(u + 0.25, v, dd), 0.025, 5, rec0, woodPack(W_.raw, 0.5, 0.05)); }
        }
      }
    } else vol.parts.forEach((Pt, pi) => roofPart(vol, Pt, pi));
    if (vol.open) {
      const pts2 = vol.poly.map(p => new THREE.Vector2(p[0], p[1]));
      const ceilY = vol.y0 + vol.pl + vol.gH - 0.36;
      for (const tri of THREE.ShapeUtils.triangulateShape(pts2, [])) {
        const q = tri.map(i => vol.poly[i]);
        out[0].masonry.poly(q.map(p => [p[0], vol.y0 + 0.03, p[1]]), [0, 1, 0], q.map(p => [p[0], p[1]]), rec0, 7);
        if (vol.storeys > 1) for (const gb of [out[0].masonry, out[1].masonry]) gb.poly(q.map(p => [p[0], ceilY, p[1]]), [0, -1, 0], q.map(p => [p[0], p[1]]), rec0, 2);
      }
    }
    if (ruin < 0.85 && !vol.tower && vol.tier == null && !vol.gate) chimneys(vol);
    if (ruin < 0.6) scifiRoof({ K, vol, out, rec0, hh, Hy, P0: roofParts(vol.poly)[0], inPoly, hue, hero, THREE });
  }

  // ---- pagoda finial, torii, bridge piers ---------------------------------------------------------------------------
  const top = vols.find(v => v.tier === v.tiers - 1);
  if (top && ruin < 0.6) {
    const P = roofParts(top.poly)[0], apexY = top.y0 + top.H + Math.tan(K.pitch * Math.PI / 180) * P.hw + 0.17, rec0 = R(top.recs[0]);
    const base = [P.c[0], apexY - 0.3, P.c[1]], tipY = apexY + Math.max(4, top.gH * 3.2);
    out[0].metal.cyl(base, [P.c[0], tipY, P.c[1]], 0.1, 8, rec0, M_.bronze, { caps: true });
    out[1].metal.cyl(base, [P.c[0], tipY, P.c[1]], 0.1, 4, rec0, M_.bronze, {});
    out[0].metal.cyl(base, [P.c[0], apexY + 0.5, P.c[1]], 0.5, 8, rec0, M_.bronze, { caps: true, r1: 0.35 });
    for (let i = 0; i < 9; i++) { const y = apexY + 0.8 + i * (tipY - apexY - 1.8) / 9; out[0].metal.cyl([P.c[0], y, P.c[1]], [P.c[0], y + 0.08, P.c[1]], 0.32 - i * 0.012, 10, rec0, M_.bronze, { caps: true }); }
    out[0].metal.cyl([P.c[0], tipY - 0.6, P.c[1]], [P.c[0], tipY, P.c[1]], 0.18, 8, rec0, M_.bronze, { caps: true, r1: 0.02 });
  }
  if (massing === 'gate' && K.gateForm === 1) torii();
  if (massing === 'stilts') {
    // a house on timber stilts (over water or a slope): posts on a grid under the floor driven 2.5 m into the bed,
    // braces, a deck on the front with a railing, a ladder down to the water
    const v = vols[0], P = roofParts(v.poly)[0], rec0 = R(v.recs[0]), yF = v.y0, A = [P.ax[0], 0, P.ax[1]], Wd = [P.aw[0], 0, P.aw[1]];
    const gAt = (x2, z2) => (o.groundAt ? o.groundAt(x2, z2) : ground), fW = [frontN[0], 0, frontN[1]], fa = Math.sign(dot(A, fW)), fw = Math.sign(dot(Wd, fW)), deckD = 2.2;
    const post = (q, gb, r = 0.12) => gb.cyl([q[0], gAt(q[0], q[2]) - 2.5, q[2]], [q[0], yF, q[2]], r, 6, rec0, woodPack(W_.raw, 0.25, 3), { caps: true });
    const na = Math.max(2, Math.round(P.hl * 2 / 2.4)), nw = Math.max(2, Math.round(P.hw * 2 / 2.4));
    for (let i = 0; i <= na; i++) for (let j = 0; j <= nw; j++) { const q = [P.c[0] + P.ax[0] * (-P.hl + 0.2 + i * (2 * P.hl - 0.4) / na) + P.aw[0] * (-P.hw + 0.2 + j * (2 * P.hw - 0.4) / nw), 0, P.c[1] + P.ax[1] * (-P.hl + 0.2 + i * (2 * P.hl - 0.4) / na) + P.aw[1] * (-P.hw + 0.2 + j * (2 * P.hw - 0.4) / nw)]; post(q, out[0].wood); if ((i + j) % 2 === 0) post(q, out[1].wood, 0.16); }
    // the deck: on the front side, its own posts, planks, a railing; a ladder
    if (K.deck == null || K.deck > 0.5) {
    const alongA = Math.abs(fa) > 0.5 && Math.abs(dot(A, fW)) > 0.5, fc = [P.c[0] + fW[0] * ((alongA ? P.hl : P.hw) + deckD / 2), 0, P.c[1] + fW[2] * ((alongA ? P.hl : P.hw) + deckD / 2)], sd = norm(cross([0, 1, 0], fW)), dl = alongA ? P.hw : P.hl;
    for (const gb of [out[0].wood, out[1].wood]) gb.box([fc[0], yF - 0.1, fc[2]], mul(sd, dl), [0, 0.1, 0], mul(fW, deckD / 2), rec0, woodPack(W_.plank, 2 * dl, deckD), (p2, n2) => [p2[0] + p2[2], p2[1]], null);
    for (let k = 0; k <= Math.round(dl); k++) { const q = add(fc, add(mul(sd, -dl + 0.2 + k * (2 * dl - 0.4) / Math.round(dl)), mul(fW, deckD / 2 - 0.15))); post(q, out[0].wood); out[0].wood.cyl([q[0], yF, q[2]], [q[0], yF + 1.0, q[2]], 0.05, 4, rec0, woodPack(W_.raw, 0.1, 1), {}); }
    { const r0 = add(fc, add(mul(sd, -dl + 0.2), mul(fW, deckD / 2 - 0.15))), r1 = add(fc, add(mul(sd, dl - 0.2), mul(fW, deckD / 2 - 0.15))); out[0].wood.beam([r0[0], yF + 1.0, r0[2]], [r1[0], yF + 1.0, r1[2]], 0.05, 0.04, rec0, woodPack(W_.raw, 2 * dl, 0.1)); }
    { const lp = add(fc, add(mul(sd, dl * 0.6), mul(fW, deckD / 2 + 0.3))), gl = gAt(lp[0], lp[2]) - 1.6; for (const s of [-0.3, 0.3]) out[0].wood.beam([lp[0] + sd[0] * s, gl, lp[2] + sd[2] * s], [lp[0] + sd[0] * s - fW[0] * 0.3, yF + 0.9, lp[2] + sd[2] * s - fW[2] * 0.3], 0.04, 0.05, rec0, woodPack(W_.raw, 0.1, 3)); for (let y = gl + 0.4; y < yF; y += 0.32) { const t = (y - gl) / (yF + 0.9 - gl); out[0].wood.beam([lp[0] - sd[0] * 0.3 - fW[0] * 0.3 * t, y, lp[2] - sd[2] * 0.3 - fW[2] * 0.3 * t], [lp[0] + sd[0] * 0.3 - fW[0] * 0.3 * t, y, lp[2] + sd[2] * 0.3 - fW[2] * 0.3 * t], 0.03, 0.03, rec0, woodPack(W_.raw, 0.6, 0.1)); } }
    }
  }
  if (massing === 'bridge') {
    const v = vols[0], P = roofParts(v.poly)[0], rec0 = R(v.recs[0]), hY = v.y0 - ground;
    for (const s of [-1, 1]) {
      const c = [P.c[0] + P.ax[0] * s * (P.hl - 0.6), ground + hY / 2 - 0.2, P.c[1] + P.ax[1] * s * (P.hl - 0.6)];
      for (const gb of [out[0].masonry, out[1].masonry]) gb.box(c, mul([P.ax[0], 0, P.ax[1]], 0.6), [0, hY / 2 + 0.2, 0], mul([P.aw[0], 0, P.aw[1]], P.hw + 0.1), rec0, 7, (p, nrm) => [p[0] + p[2], p[1]], ['-y']);
    }
    const pts = v.poly.map(p => [p[0], v.y0 + 0.01, p[1]]);
    out[0].masonry.poly(pts.slice(0, 4), [0, -1, 0], pts.map(p => [p[0], p[2]]), rec0, 2);
  }

  // ---- roof parts -------------------------------------------------------------------------------------------------
  function roofPart(vol, Pt, pi) {
    if (vol.form === 'vault') return vaultRoof(vol, Pt);
    const glassRoof = Math.round(K.covering) === 9;
    const rec0 = R(vol.recs[0]), H = vol.y0 + vol.H, tk = K.covering === 4 ? 0.45 : glassRoof ? 0.05 : 0.17;
    const { c, ax, aw, hl, hw } = Pt, form = vol.form;
    const tierK = vol.tier != null ? { ...K, overhang: K.overhang * (1 - 0.08 * vol.tier) } : K;
    const { planes, caps, tsuma } = formPlanes(form, Pt, H, tierK);
    // mitring: where wings of one volume meet, each plane keeps only what lies above the other wings' roofs, so an
    // L, T or U plan gets valleys and hips instead of intersecting roofs. Roofs are lower envelopes of planes, so the
    // region to remove from plane i under wing B is convex: B's roof footprint ∩ { P_i < P_j } for every plane j of B.
    const MITRE_FORMS = ['gable', 'hip', 'pyramid', 'lean-to', 'spire'];
    const others = vol.parts.length > 1 && MITRE_FORMS.includes(form) ? vol.parts.map((B, bi) => {
      if (bi === pi) return null;
      const bp = formPlanes(form, B, H, tierK).planes.map(q => ({ g: [q.t * q.dW[0], q.t * q.dW[1]], c: q.Ytop + q.t * (q.dW[0] * q.O[0] + q.dW[1] * q.O[1]) }));
      return { B, bi, bp, A: B.hl + (form === 'gable' || form === 'lean-to' ? tierK.rake : tierK.overhang) + 0.001, Wd: B.hw + tierK.overhang + 0.001 };
    }).filter(Boolean) : [];
    const mitred = others.length > 0;
    const inDom = (o, x, z) => { const dx = x - o.B.c[0], dz = z - o.B.c[1]; return Math.abs(dx * o.B.ax[0] + dz * o.B.ax[1]) < o.A && Math.abs(dx * o.B.aw[0] + dz * o.B.aw[1]) < o.Wd; };
    const roofHidden = (x, z, y) => others.some(o => inDom(o, x, z) && Math.min(...o.bp.map(b => b.c - b.g[0] * x - b.g[1] * z)) + tk > y + 0.02);
    const visibleRuns = (p, q, yOff = 0, n = 32) => {
      if (!mitred) return [[p, q]];
      const runs = []; let start = null, last = null;
      for (let i = 0; i <= n; i++) {
        const x = add(p, mul(sub(q, p), i / n)), vis = !roofHidden(x[0], x[2], x[1] + yOff);
        if (vis && !start) start = x;
        if (!vis && start) { if (last && len(sub(last, start)) > 0.05) runs.push([start, last]); start = null; }
        last = x;
      }
      if (start && len(sub(last, start)) > 0.05) runs.push([start, last]);
      return runs;
    };
    // sag and curved eaves bend each wing differently, so they are off where wings are mitred together
    const ce = mitred ? 0 : K.curvedEaves, ovMax = Math.max(tierK.overhang, K.rake, 0.01);
    const sagAt = (x, z) => {
      const dx = x - c[0], dz = z - c[1], pa = dx * ax[0] + dz * ax[1], pw = dx * aw[0] + dz * aw[1];
      const san = (mitred ? 0 : K.ridgeSag) * Math.max(0, 1 - (pa / (hl + ovMax)) ** 2) * Math.max(0, 1 - Math.abs(pw) / (hw + ovMax));
      if (ce <= 0) return san;
      const an = clamp(Math.abs(pa) / (hl + ovMax), 0, 1), wn = clamp(Math.abs(pw) / (hw + ovMax), 0, 1);
      return san - ce * Math.pow(an * wn, 1.5) * Math.max(an, wn) - ce * 0.25 * Math.pow(wn, 3);
    };
    const ruinDrop = smooth(0.15, 0.85, ruin);
    planes.forEach((pl, k) => {
      const { O, dA, dW, Ytop, poly, rakes, t } = pl;
      if (poly.length < 3) return;
      const Wmax = Math.max(...poly.map(p => p[1])), Wmin = Math.min(...poly.map(p => p[1]));
      const Amax = Math.max(...poly.map(p => Math.abs(p[0])));
      const cosP = 1 / Math.sqrt(1 + t * t);
      const wp = (a, w, lift = 0, sag = true) => { const x = O[0] + dA[0] * a + dW[0] * w, z = O[1] + dA[1] * a + dW[1] * w; return [x, Ytop - t * w + lift - (sag ? sagAt(x, z) : 0), z]; };
      const nTop = norm([dW[0] * t, 1, dW[1] * t]), nBot = mul(nTop, -1);
      const tOf = w => (Wmax - w) / cosP;
      const gi = [t * dW[0], t * dW[1]], ci = Ytop + t * (dW[0] * O[0] + dW[1] * O[1]);
      const toLocal = (nx, nz, kk) => [nx * dA[0] + nz * dA[1], nx * dW[0] + nz * dW[1], nx * O[0] + nz * O[1] + kk];
      const cutters = others.map(o => {
        const hs = [], bc = o.B.c;
        for (const [d, lim] of [[o.B.ax, o.A], [o.B.aw, o.Wd]]) for (const sg of [1, -1]) hs.push(toLocal(sg * d[0], sg * d[1], -sg * (d[0] * bc[0] + d[1] * bc[1]) - lim));
        const tie = pi > o.bi ? -1e-3 : 1e-3; /* the later wing gives way where two planes coincide */
        for (const b of o.bp) hs.push(toLocal(b.g[0] - gi[0], b.g[1] - gi[1], ci - b.c + tie));
        return hs;
      });
      const cut = q => {
        if (!mitred) return [q];
        let pieces = [q];
        for (const hs of cutters) {
          const next = [];
          for (const pc of pieces) {
            let rem = pc;
            for (const h of hs) {
              const outside = clipHalf(rem, h, false); if (outside.length >= 3 && polyArea2(outside) > 1e-4) next.push(outside);
              rem = clipHalf(rem, h, true); if (rem.length < 3 || polyArea2(rem) < 1e-6) break;
            }
          }
          pieces = next;
        }
        return pieces;
      };
      const cellsOf = cs => {
        const A0 = Math.min(...poly.map(p => p[0])), A1 = Math.max(...poly.map(p => p[0]));
        const na = Math.max(1, Math.ceil((A1 - A0) / cs)), nw = Math.max(1, Math.ceil((Wmax - Wmin) / cs)), res = [];
        for (let i = 0; i < na; i++) for (let j = 0; j < nw; j++) {
          const a0 = A0 + (A1 - A0) * i / na, a1 = A0 + (A1 - A0) * (i + 1) / na, w0 = Wmin + (Wmax - Wmin) * j / nw, w1 = Wmin + (Wmax - Wmin) * (j + 1) / nw;
          let q = clipPoly(poly, 0, a0, true); if (q.length < 3) continue; q = clipPoly(q, 0, a1, false); if (q.length < 3) continue;
          q = clipPoly(q, 1, w0, true); if (q.length < 3) continue; q = clipPoly(q, 1, w1, false); if (q.length < 3) continue;
          const wc = wp((a0 + a1) / 2, (w0 + w1) / 2, 0, false);
          const nz = vnoise2(wc[0] * 0.28, wc[2] * 0.28, seed + 3) * 0.75 + ihash(seed, i * 131 + k * 7 + pi * 977, j) * 0.25;
          res.push({ q, dropped: ruin > 0.1 && (ruin > 0.97 || nz < ruinDrop * 1.05 - 0.05), eaveCell: w1 >= pl.wall - 0.01 });
        }
        return res;
      };
      const isOuter = (p, q) => (Math.abs(p[1] - Wmax) < 1e-4 && Math.abs(q[1] - Wmax) < 1e-4) ||
        (rakes && Math.abs(Math.abs(p[0]) - Amax) < 1e-4 && Math.abs(Math.abs(q[0]) - Amax) < 1e-4 && Math.abs(p[0] - q[0]) < 1e-4) ||
        ((pl.lean || pl.cutW != null) && Math.abs(p[1] - Wmin) < 1e-4 && Math.abs(q[1] - Wmin) < 1e-4);
      const edgeNormal = (p, q) => Math.abs(p[1] - Wmax) < 1e-4 && Math.abs(q[1] - Wmax) < 1e-4 ? [dW[0], 0, dW[1]]
        : Math.abs(p[1] - Wmin) < 1e-4 && Math.abs(q[1] - Wmin) < 1e-4 ? norm([-dW[0], 0.6, -dW[1]]) : mul([dA[0], 0, dA[1]], Math.sign(p[0]));
      const emitPlane = (lod, cs, under) => {
        const gb = out[lod].roof, tiles = heroTiles && lod === 0;
        for (const cell of cellsOf(cs)) {
          if (cell.dropped) continue;
          if (glassRoof) {
            for (const q of cut(cell.q)) {
              const qa = q.map(p => p[0]), qw = q.map(p => p[1]), a0 = Math.min(...qa), a1 = Math.max(...qa), w0 = Math.min(...qw), w1 = Math.max(...qw);
              out[lod].glass.poly(q.map(p => wp(p[0], p[1], tk)), nTop, q.map(p => [(p[0] - a0) / Math.max(1e-3, a1 - a0), (w1 - p[1]) / Math.max(1e-3, w1 - w0)]), rec0,
                glassPack(hh(Math.round(a0 * 10), Math.round(w0 * 10), k), a1 - a0, (w1 - w0) / cosP, G_.glass));
            }
            continue;
          }
          for (const q of cut(cell.q)) {
          gb.poly(q.map(p => wp(p[0], p[1], tiles ? tk - 0.075 : tk)), nTop, q.map(p => [p[0], tOf(p[1])]), rec0, tiles ? 3 : 0);
          if (under === 'all' || (under === 'eave' && cell.eaveCell) || ruin > 0.1 || vol.open) {
            if (lod === 0) out[0].wood.poly(q.map(p => wp(p[0], p[1], 0)), nBot, q.map(p => [p[0], p[1]]), rec0, woodPack(W_.raw, 1, 1));
            else gb.poly(q.map(p => wp(p[0], p[1], 0)), nBot, q.map(p => [p[0], p[1]]), rec0, 3);
          }
          for (let i = 0; i < q.length; i++) {
            const p = q[i], r = q[(i + 1) % q.length];
            if (!isOuter(p, r)) continue;
            const along = Math.abs(p[1] - r[1]) < 1e-4 ? [p[0], r[0]] : [p[1], r[1]];
            gb.poly([wp(p[0], p[1], 0), wp(r[0], r[1], 0), wp(r[0], r[1], tk), wp(p[0], p[1], tk)], edgeNormal(p, r), [[along[0], 0], [along[1], 0], [along[1], tk], [along[0], tk]], rec0, 3);
          }
          }
        }
      };
      const fine = ce > 0 ? 0.7 : 1.25;
      const heroTiles = hero && [0, 1, 3, 5, 6].includes(Math.round(K.covering)) && !vol.flat;
      emitPlane(0, fine, 'eave');
      if (heroTiles) layTiles();
      if (glassRoof && ruin < 0.5) { /* painted iron glazing bars down the slope, purlins across */
        const A0 = Math.min(...poly.map(p => p[0])), A1 = Math.max(...poly.map(p => p[0]));
        for (let a = A0; a <= A1 + 1e-3; a += Math.max(0.45, (A1 - A0) / Math.round((A1 - A0) / 0.62))) {
          let wLo = Wmin; while (wLo < Wmax && !inPoly(poly, a, wLo + 0.01)) wLo += 0.05;
          if (Wmax - wLo > 0.2) out[0].wood.beam(wp(a, wLo, tk + 0.02), wp(a, Wmax, tk + 0.02), 0.02, 0.03, rec0, woodPack(W_.frame, 0.05, 2));
        }
        for (let w = Wmin + 0.6; w < Wmax - 0.1; w += 1.25) out[0].wood.beam(wp(A0, w, tk + 0.03), wp(A1, w, tk + 0.03), 0.015, 0.02, rec0, woodPack(W_.frame, 2, 0.05));
      }
      // real tiles on the plane: barrel pairs (coppi, kawara) or overlapping plates (slate, plain tile, shingle),
      // on the shader's own grid so colour, lichen and broken tiles line up; missing and slipped tiles by hash
      function layTiles() {
        const cov = Math.round(K.covering), barrel = cov === 0 || cov === 3, pieces = cut(poly);
        const inside = (a, w) => pieces.some(q => inPoly(q, a, w));
        const A0 = Math.min(...poly.map(p => p[0])), A1 = Math.max(...poly.map(p => p[0])), gb = out[0].roof;
        const O3 = [O[0], 0, O[1]], dA3 = [dA[0], 0, dA[1]], dW3 = [dW[0], 0, dW[1]];
        const stUV = p => { const r2 = sub([p[0], 0, p[2]], O3); return [dot(r2, dA3), tOf(dot(r2, dW3))]; };
        const lostAt = (x, z) => ruin > 0.1 && (ruin > 0.97 || vnoise2(x * 0.28, z * 0.28, seed + 3) * 0.75 + 0.12 < ruinDrop * 1.05 - 0.05);
        const base = tk - 0.075;
        let count = 0;
        if (barrel) {
          const P0 = cov === 3 ? 0.30 : 0.42, Lt = cov === 3 ? 0.30 : 0.40, Lc = Lt + 0.06;
          const rCh = cov === 3 ? 0.16 : 0.11, cut0 = cov === 3 ? 0.55 : 0.0, rim = rCh * (1 - Math.sin(cut0)), rCv = cov === 3 ? 0.07 : 0.125;
          for (let c = 0; c < 400; c++) {
            const wLow = Wmax + 0.03 - c * Lt * cosP, wUp = wLow - Lc * cosP; if (wUp < Wmin) break;
            for (let i = 0; A0 + i * P0 < A1 && count < 60000; i++) for (const cover of [0, 1]) {
              const a = A0 + (i + (cover ? 0.75 : 0.25)) * P0 + (hh(i, c, cover) - 0.5) * 0.02;
              if (!inside(a, Math.min(wLow, Wmax) - 0.02) || !inside(a, wUp + 0.02)) continue;
              const r = hh(c, i, 7 + cover), wc = wp(a, (wLow + wUp) / 2, 0, false);
              if (lostAt(wc[0], wc[2]) || r < 0.004 + 0.03 * ruin) continue;
              const slip = r > 0.992 ? 0.12 : 0;
              const lift = cover ? rim + 0.012 : rCh;
              const lo = wp(a, wLow + slip, base + lift + 0.028), up = wp(a, wUp + slip, base + lift);
              // uv stays inside this tile's own cell of the shader grid, so colour, lichen and wear are the tile's own
              const tm = (tOf(wLow) + tOf(wUp)) / 2, s0 = a, t0 = tm - Lt * 0.38, t1 = tm + Lt * 0.38;
              if (cover) gb.cyl(lo, up, rCv * 1.05, 6, rec0, 6, { a0: 0, a1: Math.PI, r1: rCv * 0.9, uvST: [s0, t0, t1, P0 * 0.26] });
              else gb.cyl(lo, up, rCh * 0.92, 6, rec0, 6, { a0: Math.PI + cut0, a1: 2 * Math.PI - cut0, r1: rCh * 1.04, inside: true, uvST: [s0, t0, t1, P0 * 0.26] });
              count++;
            }
          }
        } else {
          const [sw, ex, ln, thk] = cov === 1 ? [0.30, 0.22, 0.50, 0.012] : cov === 6 ? [0.17, 0.11, 0.27, 0.014] : [0.14, 0.18, 0.40, 0.02];
          for (let c = 0; c < 500; c++) {
            const wLow = Wmax + 0.02 - c * ex * cosP, wUp = wLow - ln * cosP; if (wUp < Wmin) break;
            const off = (c % 2) * sw * 0.5;
            for (let i = -1; A0 + i * sw < A1 && count < 60000; i++) {
              const a = A0 + off + (i + 0.5) * sw;
              if (!inside(a - sw * 0.45, Math.min(wLow, Wmax) - 0.02) || !inside(a + sw * 0.45, Math.min(wLow, Wmax) - 0.02) || !inside(a, wUp + 0.02)) continue;
              const r = hh(c, i, 11), wc = wp(a, (wLow + wUp) / 2, 0, false);
              if (lostAt(wc[0], wc[2]) || r < 0.003 + 0.03 * ruin) continue;
              const tw = (hh(i, c, 12) - 0.5) * 0.006;
              const lo = wp(a, wLow, base + thk * 2.2 + tw), up = wp(a, wUp, base + thk * 0.6);
              gb.beam(lo, up, sw / 2 - 0.004, thk / 2, rec0, 6, stUV, [nTop[0], nTop[1], nTop[2]]);
              count++;
            }
          }
        }
      }
      emitPlane(1, ruin > 0.1 ? 1.25 : ce > 0 ? 1.4 : 3.0, 'eave');
      if (ruin < 0.6) {
        if (ce > 0) for (const cell of cellsOf(2.0)) out[2].masonry.poly(cell.q.map(p => wp(p[0], p[1], tk)), nTop, cell.q.map(p => [p[0], tOf(p[1])]), rec0, 5);
        else for (const q of cut(poly)) out[2].masonry.poly(q.map(p => wp(p[0], p[1], tk, false)), nTop, q.map(p => [p[0], tOf(p[1])]), rec0, 5);
      }
      if (pl.upper) return;
      // rafter ends under deep eaves, carved brackets at the bays, whole rafters where a ruin lost its tiles
      if ((tierK.overhang >= 0.3 || ruin > 0.2)) {
        const step = 0.6, n = Math.floor((2 * Amax - 0.4) / step);
        for (let i = 0; i <= n; i++) {
          const a = -Amax + 0.2 + i * step;
          let wLo = ruin > 0.2 ? Wmin + 0.05 : pl.wall - 0.1;
          while (wLo < Wmax && !inPoly(poly, a, wLo)) wLo += 0.05;
          const wHi = Wmax - 0.04;
          if (wHi - wLo < 0.15) continue;
          if (ruin > 0.2 && ihash(seed, i, k * 13 + pi) < ruin * 0.45) continue;
          const p0 = wp(a, wLo, -0.07), p1 = wp(a, wHi, -0.07), pTop = wp(a, (wLo + wHi) / 2, tk);
          if (mitred && roofHidden(pTop[0], pTop[2], pTop[1])) continue;
          out[0].wood.beam(p0, p1, 0.04, 0.065, rec0, woodPack(W_.raw, 0.1, len(sub(p1, p0))));
          if (K.brackets > 0.5 && i % 3 === 1) for (let j = 0; j < 3; j++) {
            const wj = pl.wall + 0.05 + j * 0.18, pj = wp(a, wj, -0.18 - j * 0.12);
            out[0].wood.box(pj, mul([dW[0], 0, dW[1]], 0.12 + j * 0.06), [0, 0.06, 0], mul([dA[0], 0, dA[1]], 0.1 + j * 0.03), rec0, woodPack(W_.painted, 0.3, 0.12), p => [p[0] + p[2], p[1]], null);
          }
        }
      }
      // gutters with a downpipe (or a rain chain) at one end down an outside wall
      if (K.gutters > 0.5 && ruin < 0.4 && K.covering !== 4) {
        const eavePts = poly.filter(p => Math.abs(p[1] - Wmax) < 1e-4).map(p => Math.abs(p[0]));
        if (!eavePts.length) return;
        const aMaxEave = Math.max(...eavePts);
        const g0 = wp(-aMaxEave, Wmax + 0.07, -0.08), g1 = wp(aMaxEave, Wmax + 0.07, -0.08);
        const eaveTop = wp(0, Wmax, tk)[1] - (g0[1] + g1[1]) / 2;
        if (!(K.rainChains > 0.5)) for (const [ga, gb2] of visibleRuns(g0, g1, eaveTop)) {
          out[0].metal.cyl(ga, gb2, 0.065, hero ? 12 : 8, rec0, M_.pipe, { caps: true });
          if (hero) { const L2 = len(sub(gb2, ga)), dn = norm(sub(gb2, ga)); for (let s = 0.3; s < L2; s += 0.9) { const p = add(ga, mul(dn, s)); out[0].metal.beam(add(p, [0, -0.07, 0]), add(add(p, [0, 0.02, 0]), mul([-dW[0], 0, -dW[1]], 0.14)), 0.012, 0.004, rec0, M_.rail); } }
        }
        const endS = ihash(seed, pi, k) < 0.5 ? -1 : 1, aw0 = endS * (aMaxEave - tierK.overhang - 0.25);
        const wallPt = wp(aw0, pl.wall + 0.11, 0, false), inside = wp(aw0, pl.wall - 0.12, 0, false);
        const outside = vols.every(v => !inPoly(v.poly, wallPt[0], wallPt[2])) && inPoly(vol.poly, inside[0], inside[2]);
        if (K.rainChains > 0.5) {
          const top2 = wp(endS * (aMaxEave - 0.05), Wmax - 0.05, -0.05);
          for (let y = top2[1]; y > vol.y0 + 0.1; y -= 0.16) out[0].metal.cyl([top2[0], y, top2[2]], [top2[0], y - 0.1, top2[2]], 0.04, 6, rec0, M_.chain, { caps: true, r1: 0.02 });
        } else if (outside && Math.abs(aw0) < aMaxEave && !(mitred && roofHidden(wallPt[0], wallPt[2], Ytop - t * Wmax + tk))) {
          const gy = Ytop - t * (Wmax + 0.07) - 0.12, topP = [wallPt[0], gy - 0.35, wallPt[2]], gp = wp(aw0, Wmax + 0.02, -0.14);
          out[0].metal.cyl(gp, topP, 0.045, 6, rec0, M_.pipe);
          if (hero) for (let y = vol.y0 + 0.6; y < gy - 0.5; y += 1.8) out[0].metal.cyl([wallPt[0], y, wallPt[2]], [wallPt[0], y + 0.06, wallPt[2]], 0.058, 8, rec0, M_.pipe, { caps: true });
          out[0].metal.cyl(topP, [wallPt[0], vol.y0 + 0.12, wallPt[2]], 0.045, 6, rec0, M_.pipe);
          out[0].metal.cyl([wallPt[0], vol.y0 + 0.16, wallPt[2]], add([wallPt[0], vol.y0 + 0.02, wallPt[2]], mul([dW[0], 0, dW[1]], 0.16)), 0.045, 6, rec0, M_.pipe);
        }
      }
    });
    // ridge and hip caps; kawara ridges are tall stacks with onigawara at the ends
    if (ruin < 0.5) {
      const P3 = (cc, a, w, y) => [cc[0] + ax[0] * a + aw[0] * w, y, cc[1] + ax[1] * a + aw[1] * w];
      const kaw = K.ridge === 1;
      for (const cp of caps) {
        let p, q;
        if (cp.hipLine) { p = P3(cp.c, cp.from[0], cp.from[1], cp.from[2] + tk - 0.03); q = P3(cp.c, cp.to[0], cp.to[1], cp.to[2] + tk - 0.03); }
        else { p = P3(cp.c, cp.a[0], cp.a[1], cp.H + tk - 0.03); q = P3(cp.c, cp.b[0], cp.b[1], cp.H + tk - 0.03); }
        // clip hip lines of a cut (two-tier) skirt at the cut height
        const yCut = planes.find(pl => pl.cutW != null) ? Math.min(...planes.filter(pl => pl.cutW != null).map(pl => pl.Ytop - pl.t * pl.cutW)) + tk : Infinity;
        if (cp.hipLine && p[1] > yCut) { const f = (p[1] - yCut) / (p[1] - q[1]); if (f >= 1) continue; p = add(p, mul(sub(q, p), f)); }
        if (!cp.hipLine && cp.H + tk > yCut + 0.05 && !planes.some(pl => pl.upper && Math.abs(pl.Ytop - cp.H) < 1e-3)) continue;
        const sg = x => [x[0], x[1] - sagAt(x[0], x[2]), x[2]];
        if (glassRoof) { /* iron cresting along the ridge */
          out[0].metal.cyl(sg(p), sg(q), 0.035, 6, rec0, M_.rail, { caps: true });
          const dq = sub(q, p), Lq = len(dq); for (let s2 = 0.4; s2 < Lq; s2 += 0.6) { const b = add(sg(p), mul(norm(dq), s2)); out[0].metal.cyl(b, add(b, [0, 0.22, 0]), 0.012, 4, rec0, M_.rail); out[0].metal.dome(add(b, [0, 0.22, 0]), 0.035, 0.05, rec0, M_.rail, 6, 2); }
          continue;
        }
        for (const [ps, qs] of visibleRuns(sg(p), sg(q), 0.04)) {
        if (kaw && !cp.hipLine) {
          out[0].roof.beam(add(ps, [0, 0.1, 0]), add(qs, [0, 0.1, 0]), 0.16, 0.2, rec0, 1, (x, nrm) => [dot(x, [ax[0], 0, ax[1]]), x[1]]);
          out[0].roof.cyl(add(ps, [0, 0.3, 0]), add(qs, [0, 0.3, 0]), 0.13, 6, rec0, 1, { a0: 0, a1: Math.PI });
          out[1].roof.beam(add(ps, [0, 0.12, 0]), add(qs, [0, 0.12, 0]), 0.16, 0.25, rec0, 1);
          for (const e of [ps, qs]) {
            const dir = norm(sub(e === ps ? ps : qs, e === ps ? qs : ps));
            out[0].roof.box(add(e, add(mul(dir, 0.15), [0, 0.38, 0])), mul(dir, 0.13), [0, 0.38, 0], mul(norm(cross(dir, [0, 1, 0])), 0.3), rec0, 5, x => [x[0] + x[2], x[1]], null);
          }
        } else {
          out[0].roof.cyl(ps, qs, kaw ? 0.15 : 0.12, 6, rec0, 1, { a0: 0, a1: Math.PI });
          out[1].roof.cyl(ps, qs, 0.12, 3, rec0, 1, { a0: 0, a1: Math.PI });
        }
        }
      }
      // irimoya gable triangles (tsuma): timber and plaster under the upper gable
      for (const ts of tsuma) {
        const P2 = (w, y) => [ts.c[0] + ts.ax[0] * ts.a + ts.aw[0] * w, y, ts.c[1] + ts.ax[1] * ts.a + ts.aw[1] * w];
        const q = [P2(-ts.hw, ts.y0 + tk), P2(ts.hw, ts.y0 + tk), P2(0, ts.y1)];
        const nrm = mul([ts.ax[0], 0, ts.ax[1]], ts.s);
        for (const gb of [out[0].wood, out[1].wood]) gb.poly(q, nrm, q.map(p => [p[0] + p[2], p[1]]), rec0, woodPack(W_.raw, 3, 3));
        out[0].wood.beam(P2(-ts.hw, ts.y0 + tk + 0.4), P2(ts.hw, ts.y0 + tk + 0.4), 0.08, 0.1, rec0, woodPack(W_.painted, 3, 0.2));
      }
    }
  }

  function chimneys(vol) {
    const rec0 = R(vol.recs[0]), n = Math.round(K.chimneys);
    if (!n) return;
    const stacks = [];
    const t = Math.tan(K.pitch * Math.PI / 180);
    if (vol.flat) {
      const P = roofParts(vol.poly)[0], sa = rnd() < 0.5 ? -1 : 1, sw = rnd() < 0.5 ? -1 : 1;
      stacks.push({ x: P.c[0] + P.ax[0] * sa * (P.hl - 0.75) + P.aw[0] * sw * (P.hw - 0.7), z: P.c[1] + P.ax[1] * sa * (P.hl - 0.75) + P.aw[1] * sw * (P.hw - 0.7), ax: P.ax, sx: 0.55, sz: 0.55, y0: vol.y0 + vol.H, y1: vol.y0 + vol.H + K.parapet + 0.9 + rnd() * 0.5, kind: 'cyc' });
    } else {
      const P = vol.parts[0], ridgeY = vol.y0 + Math.max(vol.H, vol.topAt(P.c[0], P.c[1])) + 0.17;
      if (K.chimneyAt === 1 && (vol.form === 'gable' || vol.form === 'gambrel' || vol.form === 'half-hip')) {
        for (let i = 0; i < Math.min(n, 2); i++) { const a = (i === 0 ? 1 : -1) * (P.hl - 0.3); stacks.push({ x: P.c[0] + P.ax[0] * a, z: P.c[1] + P.ax[1] * a, ax: P.ax, sx: 0.55, sz: 1.0, y0: vol.y0 + vol.H - 0.3, y1: ridgeY + 0.85 + rnd() * 0.35, kind: 'pots' }); }
      } else if (K.chimneyAt === 2) {
        stacks.push({ x: P.c[0], z: P.c[1], ax: P.ax, sx: 1.1, sz: 0.9, y0: vol.y0 + vol.H - 0.3, y1: ridgeY + 0.9, kind: 'pots' });
      } else for (let i = 0; i < n; i++) {
        const a = (rnd() - 0.5) * Math.max(0, P.hl - P.hw * (vol.form === 'gable' ? 0 : 1)) * 1.4, w = (rnd() < 0.5 ? -1 : 1) * Math.min(P.hw * 0.45, 1.1);
        stacks.push({ x: P.c[0] + P.ax[0] * a + P.aw[0] * w, z: P.c[1] + P.ax[1] * a + P.aw[1] * w, ax: P.ax, sx: 0.62, sz: 0.62, y0: vol.y0 + vol.H - 0.3, y1: ridgeY + 0.55 + rnd() * 0.3, kind: K.covering === 0 ? 'cap' : 'pots' });
      }
    }
    for (const s of stacks) {
      const A = [s.ax[0], 0, s.ax[1]], Wd = [-s.ax[1], 0, s.ax[0]];
      const c = [s.x, (s.y0 + s.y1) / 2, s.z], ex = mul(A, s.sx / 2), ez = mul(Wd, s.sz / 2), ey = [0, (s.y1 - s.y0) / 2, 0];
      const uvC = (p, nrm) => [Math.abs(nrm[1]) > 0.7 ? p[0] : dot(p, norm(cross([0, 1, 0], nrm))), s.y1 - p[1]];
      out[0].masonry.box(c, ex, ey, ez, rec0, 4, uvC, ['-y']);
      out[1].masonry.box(c, ex, ey, ez, rec0, 4, uvC, ['-y']);
      if (s.kind !== 'cap') out[0].masonry.box([s.x, s.y1 + 0.05, s.z], mul(A, s.sx / 2 + 0.05), [0, 0.05, 0], mul(Wd, s.sz / 2 + 0.05), rec0, 2, uvC, null);
      if (s.kind === 'pots') {
        const np = s.sz > 0.8 ? 2 : 1;
        for (let i = 0; i < np; i++) { const off = np === 1 ? 0 : (i ? 0.22 : -0.22), b = add([s.x, s.y1 + 0.1, s.z], mul(Wd, off)), h = 0.32 + ihash(seed, i, 41) * 0.25; out[0].roof.cyl(b, add(b, [0, h, 0]), 0.1, 8, rec0, 4, {}); }
      }
      if (s.kind === 'cap') {
        for (const sa of [-1, 1]) for (const sw of [-1, 1]) out[0].masonry.box(add(add([s.x, s.y1 + 0.13, s.z], mul(A, sa * (s.sx / 2 - 0.07))), mul(Wd, sw * (s.sz / 2 - 0.07))), mul(A, 0.07), [0, 0.13, 0], mul(Wd, 0.07), rec0, 4, uvC, null);
        const sy = s.y1 + 0.29, sw2 = s.sz / 2 + 0.12, sa2 = s.sx / 2 + 0.12;
        out[0].masonry.box([s.x, sy, s.z], mul(A, sa2), [0, 0.03, 0], mul(Wd, sw2), rec0, 2, uvC, null);
        const ry = sy + 0.03, rh = 0.22;
        for (const sw of [1, -1]) {
          const e0 = add(add([s.x, ry, s.z], mul(A, -sa2)), mul(Wd, sw * sw2)), e1 = add(add([s.x, ry, s.z], mul(A, sa2)), mul(Wd, sw * sw2));
          const r0 = add([s.x, ry + rh, s.z], mul(A, -sa2)), r1 = add([s.x, ry + rh, s.z], mul(A, sa2));
          out[0].roof.poly([e0, e1, r1, r0], norm(add(mul(Wd, sw * rh), [0, sw2, 0])), [[-sa2, 0], [sa2, 0], [sa2, 0.3], [-sa2, 0.3]], rec0, 0);
        }
        for (const sa of [1, -1]) { const q = [add(add([s.x, ry, s.z], mul(A, sa * sa2)), mul(Wd, sw2)), add(add([s.x, ry, s.z], mul(A, sa * sa2)), mul(Wd, -sw2)), add([s.x, ry + rh, s.z], mul(A, sa * sa2))]; out[0].masonry.poly(q, mul(A, sa), q.map(p => [dot(p, Wd), p[1]]), rec0, 4); }
      }
    }
  }

  // a tiled coping along a gate wall
  function gateCoping(vol) {
    const P = roofParts(vol.poly)[0], rec0 = R(vol.recs[0]), y = vol.y0 + vol.H + K.parapet * 0, tP = 0.5;
    for (const s of [1, -1]) {
      const q = [[-P.hl - 0.2, 0], [P.hl + 0.2, 0], [P.hl + 0.2, P.hw + 0.35], [-P.hl - 0.2, P.hw + 0.35]].map(([a, w]) => [P.c[0] + P.ax[0] * a + P.aw[0] * w * s, y + 0.45 - w * tP, P.c[1] + P.ax[1] * a + P.aw[1] * w * s]);
      out[0].roof.poly(q, norm([P.aw[0] * s * tP, 1, P.aw[1] * s * tP]), [[-P.hl, 1], [P.hl, 1], [P.hl, 0], [-P.hl, 0]], rec0, 0);
      out[1].roof.poly(q, norm([P.aw[0] * s * tP, 1, P.aw[1] * s * tP]), [[-P.hl, 1], [P.hl, 1], [P.hl, 0], [-P.hl, 0]], rec0, 0);
    }
  }
  // torii: two pillars leaning slightly in, a tie beam (nuki) through them, a strut (gakuzuka), the upswept top beams
  function torii() {
    const v = vols[0], P = roofParts(v.poly)[0], rec0 = R(v.recs[0]);
    const span = Math.min(P.hl * 2 - 1.2, 6), H = span * 0.95 + 1.2, r = span * 0.055;
    const A = [P.ax[0], 0, P.ax[1]], at = (a, y) => [P.c[0] + P.ax[0] * a, ground + y, P.c[1] + P.ax[1] * a];
    for (const s of [-1, 1]) for (const gb of [out[0].wood, out[1].wood]) gb.cyl(at(s * span / 2, 0), at(s * (span / 2 - 0.12), H - 0.35), r, 12, rec0, woodPack(W_.painted, 0.5, H), { caps: true, r1: r * 0.9 });
    for (const s of [-1, 1]) out[0].wood.cyl(at(s * span / 2, -0.05), at(s * span / 2, 0.45), r * 1.25, 12, rec0, woodPack(W_.raw, 0.5, 0.5), { caps: true });
    const beam = (a0, a1, y0, y1, hh, hw, kind) => { for (const gb of [out[0].wood, out[1].wood]) gb.beam(at(a0, y0), at(a1, y1), hw, hh, rec0, woodPack(kind, 3, hh * 2)); };
    beam(-span / 2 - 0.6, span / 2 + 0.6, H - 1.35, H - 1.35, 0.14, 0.11, W_.painted);
    beam(-0.12, 0.12, H - 1.2, H - 0.45, 0.35, 0.09, W_.painted);
    const ext = span / 2 + 1.1;
    for (const [a0, a1, y0, y1] of [[-ext, -span / 4, H - 0.2 + 0.32, H - 0.2], [-span / 4, span / 4, H - 0.2, H - 0.2], [span / 4, ext, H - 0.2, H - 0.2 + 0.32]]) {
      beam(a0, a1, y0 - 0.18, y1 - 0.18, 0.13, 0.15, W_.painted);
      beam(a0 - (a0 < 0 ? 0.08 : 0), a1 + (a1 > 0 ? 0.08 : 0), y0 + 0.08, y1 + 0.08, 0.13, 0.19, W_.raw);
    }
    void A;
  }

  // a barrel vault (Quonset hut, hangar roof): a half-ellipse shell along the part, ribs, a small lip at each end
  function vaultRoof(vol, Pt) {
    const rec0 = R(vol.recs[0]), H = vol.y0 + vol.H, { c, ax, aw, hl, hw } = Pt, rise = hw * 0.72, ov = 0.15, n = 16;
    const A3 = [ax[0], 0, ax[1]], W3 = [aw[0], 0, aw[1]];
    const pt = (a, th, r = 1) => [c[0] + A3[0] * a + W3[0] * Math.cos(th) * hw * r, H + Math.sin(th) * rise * r, c[1] + A3[2] * a + W3[2] * Math.cos(th) * hw * r];
    for (const [gb, nn] of [[out[0].roof, n], [out[1].roof, 8]]) {
      const base = gb.count;
      for (let i = 0; i <= nn; i++) {
        const th = Math.PI * i / nn, nr = norm([W3[0] * Math.cos(th) / hw, Math.sin(th) / rise, W3[2] * Math.cos(th) / hw]);
        let arc = 0; for (let k = 0; k < i; k++) arc += len(sub(pt(0, Math.PI * (k + 1) / nn, 1.03), pt(0, Math.PI * k / nn, 1.03)));
        for (const a of [-hl - ov, hl + ov]) gb.vert(pt(a, th, 1.03), nr, a, arc, rec0, 0);
      }
      const V = k => [gb.pos[k * 3], gb.pos[k * 3 + 1], gb.pos[k * 3 + 2]], Nk = k => [gb.nrm[k * 3], gb.nrm[k * 3 + 1], gb.nrm[k * 3 + 2]];
      const outward = dot(cross(sub(V(base + 1), V(base)), sub(V(base + 3), V(base))), Nk(base)) > 0;
      for (let i = 0; i < nn; i++) { const p = base + i * 2; if (outward) gb.idx.push(p, p + 1, p + 3, p, p + 3, p + 2); else gb.idx.push(p, p + 3, p + 1, p, p + 2, p + 3); }
    }
    for (const a of [-hl - ov, hl + ov]) for (let i = 0; i < n; i++) out[0].metal.beam(pt(a, Math.PI * i / n, 1.05), pt(a, Math.PI * (i + 1) / n, 1.05), 0.06, 0.05, rec0, M_.rail, undefined, A3);
    for (let i = 0; i < 8; i++) { const t0 = Math.PI * i / 8, t1 = Math.PI * (i + 1) / 8, q = [pt(-hl, t0), pt(hl, t0), pt(hl, t1), pt(-hl, t1)], nr = norm([W3[0] * Math.cos((t0 + t1) / 2) / hw, Math.sin((t0 + t1) / 2) / rise, W3[2] * Math.cos((t0 + t1) / 2) / hw]); out[2].masonry.poly(q, nr, q.map(p => [p[0], p[1]]), rec0, 5); }
  }
  // ---- lean: shear everything a little off true (affine, so pieces stay joined) ----------------------------------------
  for (const set of out) for (const m of MATS) {
    const p = set[m].pos;
    for (let i = 0; i < p.length; i += 3) { const h = p[i + 1] - ground; p[i] += lean[0] * h; p[i + 2] += lean[1] * h; }
  }
  // round towers narrow upwards: scale towards the axis with height (each facet stays planar)
  const rv = vols.find(v => v.round);
  if (rv && K.taper > 0) {
    const c = rv.poly.reduce((s2, p) => [s2[0] + p[0] / rv.poly.length, s2[1] + p[1] / rv.poly.length], [0, 0]);
    for (const set of out) for (const m of MATS) { const p = set[m].pos; for (let i = 0; i < p.length; i += 3) { const f = 1 - K.taper * clamp((p[i + 1] - rv.y0) / rv.H, 0, 1); p[i] = c[0] + (p[i] - c[0]) * f; p[i + 2] = c[1] + (p[i + 2] - c[1]) * f; } }
  }
  for (const v of vols) if (v.recipe) recipe(v);
  function recipe(v) {
    const rec0 = R(v.recs[0]), n = v.poly.length, c = v.poly.reduce((s2, p) => [s2[0] + p[0] / n, s2[1] + p[1] / n], [0, 0]);
    const rB = Math.max(...v.poly.map(p => Math.hypot(p[0] - c[0], p[1] - c[1]))), a0 = Math.atan2(v.poly[0][1] - c[1], v.poly[0][0] - c[0]);
    if (ANCIENT_RECIPES.includes(v.recipe)) return ancientRecipe(v, { out, rec0, hh, K, P0: roofParts(v.poly)[0], THREE, pack: o.pack, frontN });
    if (SACRED_RECIPES.includes(v.recipe)) return sacredRecipe(v, { out, rec0, hh, K, P0: roofParts(v.poly)[0], THREE, pack: o.pack, frontN });
    if (SPACE_RECIPES.includes(v.recipe)) return spaceRecipe(v, { out, rec0, hh, K, P0: roofParts(v.poly)[0], THREE, pack: o.pack, frontN, groundAt: o.groundAt });
    if (MEDIEVAL_RECIPES.includes(v.recipe)) return medievalRecipe(v, { out, rec0, hh, K, P0: roofParts(v.poly)[0], THREE, pack: o.pack, frontN, groundAt: o.groundAt });
    if (IMPERIAL_RECIPES.includes(v.recipe)) return imperialRecipe(v, { out, rec0, hh, K, P0: roofParts(v.poly)[0], THREE, pack: o.pack, frontN, groundAt: o.groundAt });
    if (INDUSTRY_RECIPES.includes(v.recipe)) return industryRecipe(v, { out, rec0, hh, K, P0: roofParts(v.poly)[0], THREE, pack: o.pack, frontN, groundAt: o.groundAt, water: o.water });
    if (HALL_RECIPES.includes(v.recipe)) return hallRecipe(v, { out, rec0, hh, K, P0: roofParts(v.poly)[0], THREE, pack: o.pack, frontN, groundAt: o.groundAt });
    if (WATER_RECIPES.includes(v.recipe)) return waterRecipe(v, { out, rec0, hh, K, P0: roofParts(v.poly)[0], THREE, pack: o.pack, frontN, groundAt: o.groundAt });
    if (CARVED_RECIPES.includes(v.recipe)) return carvedRecipe(v, { out, rec0, hh, K, P0: roofParts(v.poly)[0], THREE, pack: o.pack, frontN, groundAt: o.groundAt });
    if (TENSILE_RECIPES.includes(v.recipe)) return tensileRecipe(v, { out, rec0, hh, K, P0: roofParts(v.poly)[0], THREE, pack: o.pack, frontN, groundAt: o.groundAt });
    if (FORT_RECIPES.includes(v.recipe)) return fortRecipe(v, { out, rec0, hh, K, P0: roofParts(v.poly)[0], THREE, pack: o.pack, frontN, groundAt: o.groundAt, water: o.water });
    if (CURVED_RECIPES.includes(v.recipe)) return curvedRecipe(v, { out, rec0, hh, K, P0: roofParts(v.poly)[0], THREE, pack: o.pack, frontN });
    if (v.recipe === 'tower') return towerRecipe(v, { out, rec0, hh, K, hue, P0: roofParts(v.poly)[0], THREE, pack: o.pack });
    if (SCIFI_RECIPES.includes(v.recipe)) {
      const P0v = roofParts(v.poly)[0];
      return scifiRecipe(v, { out, rec0, hh, K, c: [P0v.c[0], P0v.c[1]], rB, frontN, P0: P0v, hue, hero, facades, colours, R, tp: K.taper });
    }
    const Hy = v.y0 + v.H, tp = K.taper || 0, rT = rB * (1 - tp), up = [0, 1, 0], fD = [frontN[0], 0, frontN[1]];
    const ring = (r, y, nn = n, off = a0) => Array.from({ length: nn }, (_, i) => { const a = off + i * 2 * Math.PI / nn; return [c[0] + Math.cos(a) * r, y, c[1] + Math.sin(a) * r]; });
    const uvXZ = p => [p[0], p[2]];
    const disc = (gb, r, y0, y1, kind, nn = n, off = a0) => {
      const T2 = ring(r, y1, nn, off), B2 = ring(r, y0, nn, off);
      gb.poly(T2, up, T2.map(uvXZ), rec0, kind); gb.poly(B2, [0, -1, 0], B2.map(uvXZ), rec0, kind);
      for (let i = 0; i < nn; i++) { const j = (i + 1) % nn, mdir = norm([(T2[i][0] + T2[j][0]) / 2 - c[0], 0, (T2[i][2] + T2[j][2]) / 2 - c[1]]); gb.poly([B2[i], B2[j], T2[j], T2[i]], mdir, [[i, y0], [i + 1, y0], [i + 1, y1], [i, y1]], rec0, kind); }
    };
    const annulus = (gb, r0, r1, y0, y1, kind, nn = n) => {
      const I0 = ring(r0, y0, nn), I1 = ring(r0, y1, nn), O0 = ring(r1, y0, nn), O1 = ring(r1, y1, nn);
      for (let i = 0; i < nn; i++) {
        const j = (i + 1) % nn, mdir = norm([(O1[i][0] + O1[j][0]) / 2 - c[0], 0, (O1[i][2] + O1[j][2]) / 2 - c[1]]);
        gb.poly([I1[i], I1[j], O1[j], O1[i]], up, [I1[i], I1[j], O1[j], O1[i]].map(uvXZ), rec0, kind);
        gb.poly([I0[i], O0[i], O0[j], I0[j]], [0, -1, 0], [I0[i], O0[i], O0[j], I0[j]].map(uvXZ), rec0, kind);
        gb.poly([O0[i], O0[j], O1[j], O1[i]], mdir, [[i, y0], [i + 1, y0], [i + 1, y1], [i, y1]], rec0, kind);
      }
    };
    const railRing = (r, y0, h, nn = n * 2) => {
      const P2 = ring(r, y0, nn), T2 = ring(r, y0 + h, nn), M2 = ring(r, y0 + h * 0.5, nn);
      for (let i = 0; i < nn; i++) { const j = (i + 1) % nn; out[0].metal.cyl(P2[i], T2[i], 0.02, 4, rec0, M_.rail); out[0].metal.beam(T2[i], T2[j], 0.025, 0.02, rec0, M_.rail); out[0].metal.beam(M2[i], M2[j], 0.012, 0.012, rec0, M_.rail); }
    };
    if (v.recipe === 'lighthouse') {
      // corbels, a stone gallery with an iron railing, a glazed lantern with its lamp, a copper dome and vent
      const rg = rT + 0.85, rl = Math.min(rT * 0.72, 1.7), mid = Math.PI / n;
      for (let i = 0; i < n; i++) { const a = a0 + mid + i * 2 * Math.PI / n, rd = [Math.cos(a), 0, Math.sin(a)], tg = [-Math.sin(a), 0, Math.cos(a)]; out[0].masonry.box([c[0] + rd[0] * (rT + 0.35), Hy - 0.3, c[1] + rd[2] * (rT + 0.35)], mul(rd, 0.42), [0, 0.3, 0], mul(tg, 0.1), rec0, 2, (p, nr) => [p[0] + p[2], p[1]], ['-x']); }
      for (const gb of [out[0].masonry, out[1].masonry]) disc(gb, rg, Hy - 0.02, Hy + 0.2, 2);
      railRing(rg - 0.08, Hy + 0.2, 1.0);
      const yb = Hy + 0.2, yg0 = yb + 0.75, yg1 = yg0 + 1.9, L2 = ring(rl, yb, 16, a0), G0 = ring(rl, yg0, 16, a0), G1 = ring(rl, yg1, 16, a0);
      for (let i = 0; i < 16; i++) {
        const j = (i + 1) % 16, mdir = norm([(G0[i][0] + G0[j][0]) / 2 - c[0], 0, (G0[i][2] + G0[j][2]) / 2 - c[1]]), segW = len(sub(G0[j], G0[i]));
        for (const gb of [out[0].masonry, out[1].masonry]) gb.poly([L2[i], L2[j], G0[j], G0[i]], mdir, [[i * segW, 0], [(i + 1) * segW, 0], [(i + 1) * segW, 0.75], [i * segW, 0.75]], rec0, 4);
        for (const gb of [out[0].glass, out[1].glass]) gb.poly([G0[i], G0[j], G1[j], G1[i]], mdir, [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, glassPack(hh(i, 5, 9), segW, 1.9, G_.glass));
        out[0].metal.beam(G0[i], G1[i], 0.035, 0.035, rec0, M_.rail);
      }
      out[0].glass.cyl([c[0], yg0 + 0.3, c[1]], [c[0], yg0 + 1.3, c[1]], 0.38, 12, rec0, glassPack(0.5, 1.2, 1.0, G_.lamp), { caps: true });
      for (const gb of [out[0].metal, out[1].metal]) { disc(gb, rl + 0.18, yg1, yg1 + 0.1, M_.bronze, 16); gb.dome([c[0], yg1 + 0.1, c[1]], rl + 0.1, 1.1, rec0, M_.bronze, 16, 6); }
      out[0].metal.dome([c[0], yg1 + 1.15, c[1]], 0.28, 0.3, rec0, M_.bronze, 10, 3); out[0].metal.cyl([c[0], yg1 + 1.4, c[1]], [c[0], yg1 + 2.6, c[1]], 0.02, 4, rec0, M_.rail, { r1: 0.005 });
      out[2].masonry.poly(ring(rT, Hy + 0.2, n), up, ring(rT, Hy + 0.2, n).map(uvXZ), rec0, 5);
    } else if (v.recipe === 'windmill') {
      const greek = n >= 12, hubY = Hy + (greek ? 1.1 : 1.4), A = norm(add(mul(fD, Math.cos(0.17)), mul(up, Math.sin(0.17))));
      const u1 = norm(cross(up, A)), u2 = cross(A, u1), hub = add([c[0], 0, c[1]], add(mul(fD, rT + 0.6), [0, hubY, 0]));
      if (!greek) { /* the stage (reefing gallery) round the smock, on posts and braces */
        const ys = v.y0 + v.pl + v.gH, rs = rB * (1 - tp * clamp((ys - v.y0) / v.H, 0, 1));
        annulus(out[0].wood, rs - 0.05, rs + 1.8, ys - 0.12, ys, woodPack(W_.raw, 1, 0.12));
        annulus(out[1].wood, rs - 0.05, rs + 1.8, ys - 0.12, ys, woodPack(W_.raw, 1, 0.12));
        for (const p of ring(rs + 1.7, 0, n)) { out[0].wood.beam([p[0], v.y0 - 0.2, p[2]], [p[0], ys - 0.12, p[2]], 0.07, 0.07, rec0, woodPack(W_.raw, 0.14, ys)); }
        const Ri = ring(rs + 0.1, ys - 1.4, n), Ro = ring(rs + 1.7, ys - 0.13, n); for (let i = 0; i < n; i++) out[0].wood.beam(Ri[i], Ro[i], 0.04, 0.05, rec0, woodPack(W_.raw, 0.1, 2));
        railRing(rs + 1.72, ys, 0.95, n * 3);
        for (const gb of [out[0].roof, out[1].roof]) gb.dome([c[0], Hy - 0.05, c[1]], rT + 0.45, 2.3, rec0, 0, 16, 6);
      } else for (const gb of [out[0].roof, out[1].roof]) gb.cyl([c[0], Hy - 0.05, c[1]], [c[0], Hy + 2.6, c[1]], rT + 0.3, 16, rec0, 0, { r1: 0.06, caps: true });
      out[0].wood.cyl(add(hub, mul(A, -1.6)), add(hub, mul(A, 0.5)), 0.2, 10, rec0, woodPack(W_.raw, 0.4, 2), { caps: true });
      const Ls = Math.min(greek ? 7.2 : 12, hubY - v.y0 - 1.3), th0 = 0.35 + hh(1, 2, 3) * 1.1;
      if (!greek) for (let k = 0; k < 4; k++) { /* four sails: stock, whips and the lattice of bars */
        const th = th0 + k * Math.PI / 2, e = add(mul(u1, Math.cos(th)), mul(u2, Math.sin(th))), f = cross(A, e), P2 = (r, o) => add(add(hub, mul(e, r)), mul(f, o));
        for (const gb of [out[0].wood, out[1].wood]) gb.beam(P2(-0.5, 0), P2(Ls, 0), 0.11, 0.09, rec0, woodPack(W_.raw, 0.2, Ls));
        out[0].wood.beam(P2(2.2, 1.9), P2(Ls, 1.9), 0.035, 0.03, rec0, woodPack(W_.raw, 0.1, Ls));
        out[0].wood.beam(P2(2.2, -0.3), P2(Ls, -0.3), 0.05, 0.02, rec0, woodPack(W_.plank, 0.1, Ls));
        for (let r = 2.2; r <= Ls + 1e-3; r += 0.45) out[0].wood.beam(P2(r, -0.3), P2(r, 1.9), 0.022, 0.022, rec0, woodPack(W_.raw, 2, 0.05));
      } else {
        const tip = add(hub, mul(A, 2.8));
        out[0].wood.cyl(hub, tip, 0.06, 6, rec0, woodPack(W_.raw, 0.12, 2.8));
        for (let k = 0; k < 8; k++) { /* eight spokes, triangular canvas sails, rigging to the bowsprit */
          const th = th0 + k * Math.PI / 4, e = add(mul(u1, Math.cos(th)), mul(u2, Math.sin(th))), f = cross(A, e), P2 = (r, o) => add(add(hub, mul(e, r)), mul(f, o));
          for (const gb of [out[0].wood, out[1].wood]) gb.beam(P2(0, 0), P2(Ls, 0), 0.05, 0.05, rec0, woodPack(W_.raw, 0.1, Ls));
          const tri = [P2(1.1, 0), P2(Ls - 0.2, 0), P2(Ls * 0.55, 1.5)];
          for (const s2 of [1, -1]) out[0].wood.poly(s2 > 0 ? tri : tri.slice().reverse(), mul(A, s2), [[1.1, 0], [Ls, 0], [Ls * 0.55, 1.5]], rec0, woodPack(11, 2, Ls));
          out[0].metal.cyl(P2(Ls, 0), tip, 0.008, 3, rec0, M_.wire);
          const e2 = add(mul(u1, Math.cos(th + Math.PI / 4)), mul(u2, Math.sin(th + Math.PI / 4))); out[0].metal.cyl(P2(Ls, 0), add(hub, mul(e2, Ls)), 0.006, 3, rec0, M_.wire);
        }
      }
      out[2].masonry.poly(ring(rT, Hy, n), up, ring(rT, Hy, n).map(uvXZ), rec0, 5);
    } else if (v.recipe === 'watertower') {
      // braced steel legs, a stave tank with iron hoops, a conical roof, a catwalk and a ladder
      const s2 = Math.min(...v.poly.map(p => Math.hypot(p[0] - c[0], p[1] - c[1]))) * 1.0, Hl = v.y0 + 15 + hh(7, 7, 7) * 4, rt = rB * 0.85;
      const legB = ring(rB - 0.3, v.y0 - 0.3, 4, a0), legT = ring(rB * 0.62, Hl, 4, a0);
      const at = (i, f) => add(legB[i], mul(sub(legT[i], legB[i]), f));
      for (let i = 0; i < 4; i++) for (const gb of [out[0].metal, out[1].metal]) gb.beam(legB[i], legT[i], 0.13, 0.13, rec0, M_.pipe);
      for (let lv = 0; lv < 4; lv++) {
        const f0 = 0.08 + lv * 0.25, f1 = f0 + 0.25;
        for (let i = 0; i < 4; i++) {
          const j = (i + 1) % 4; out[0].metal.beam(at(i, f1), at(j, f1), 0.05, 0.05, rec0, M_.pipe);
          out[0].metal.beam(at(i, f0), at(j, f1), 0.025, 0.025, rec0, M_.rail); out[0].metal.beam(at(j, f0), at(i, f1), 0.025, 0.025, rec0, M_.rail);
        }
      }
      for (const gb of [out[0].wood, out[1].wood]) { disc(gb, rt, Hl - 0.15, Hl, woodPack(W_.raw, 1, 1), 20); gb.cyl([c[0], Hl, c[1]], [c[0], Hl + 6, c[1]], rt, gb === out[0].wood ? 28 : 12, rec0, woodPack(W_.plank, 2, 6)); }
      for (let y = Hl + 0.4; y < Hl + 5.8; y += 0.7) out[0].metal.cyl([c[0], y, c[1]], [c[0], y + 0.05, c[1]], rt + 0.025, 28, rec0, M_.rail);
      for (const gb of [out[0].roof, out[1].roof]) gb.cyl([c[0], Hl + 5.95, c[1]], [c[0], Hl + 8.4, c[1]], rt + 0.35, gb === out[0].roof ? 28 : 12, rec0, 0, { r1: 0.12, caps: true });
      out[0].metal.dome([c[0], Hl + 8.4, c[1]], 0.18, 0.25, rec0, M_.rail, 8, 3);
      annulus(out[0].wood, rt, rt + 1.0, Hl - 0.3, Hl - 0.18, woodPack(W_.raw, 1, 0.12), 20);
      railRing(rt + 0.95, Hl - 0.18, 1.0, 40);
      const lg = legB[0], lt = legT[0], side = norm(cross(norm(sub(lt, lg)), up));
      for (const o of [-0.22, 0.22]) out[0].metal.beam(add(lg, mul(side, o)), add(lt, mul(side, o)), 0.02, 0.02, rec0, M_.rail);
      for (let f = 0.02; f < 1; f += 0.3 / len(sub(lt, lg))) out[0].metal.beam(add(at(0, f), mul(side, -0.22)), add(at(0, f), mul(side, 0.22)), 0.012, 0.012, rec0, M_.rail);
      out[2].masonry.cyl([c[0], Hl, c[1]], [c[0], Hl + 6, c[1]], rt, 8, rec0, 1, {}); out[2].masonry.cyl([c[0], Hl + 6, c[1]], [c[0], Hl + 8.4, c[1]], rt + 0.35, 8, rec0, 5, { r1: 0.1 });
      for (let i = 0; i < 4; i++) out[2].masonry.beam(legB[i], legT[i], 0.13, 0.13, rec0, 1);
      void s2;
    }
  }
  const lods = out.map((s, li) => (li === 0 && o.lite ? null : Object.fromEntries(MATS.map(m => [m, s[m].pack()]))));
  // makeRecord outlives this call and shares its closure context: drop the working arrays so they can be collected
  const nVols = vols.length; out.length = 0; vols.length = 0;
  return { lods, facades, colours, rendered, vols: nVols };
}

// ---- BufferGeometry from packed arrays ------------------------------------------------------------------------------
export function toGeometry(THREE, g) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(g.pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(g.nrm, 3));
  /* the packed a0 (u, v, record, kind) under canonical names: uv, id (the facade's record row) and kind, one interleaved buffer, no copy */
  const ib = new THREE.InterleavedBuffer(g.a0, 4);
  geo.setAttribute('uv', new THREE.InterleavedBufferAttribute(ib, 2, 0)); geo.setAttribute('id', new THREE.InterleavedBufferAttribute(ib, 1, 2)); geo.setAttribute('kind', new THREE.InterleavedBufferAttribute(ib, 1, 3));
  geo.setIndex(new THREE.BufferAttribute(g.idx, 1));
  geo.computeBoundingSphere(); geo.computeBoundingBox();
  return geo;
}

// ---------------------------------------------------------------------------------------------------------------------
// createBuilding({ THREE, TSL, type, style, footprint?, storeys?, roof?, seed, knobs, front?, party?, ground?,
//   position?: {x, z, rot} (used when no footprint is given), climate?, age?, care? })
// ---------------------------------------------------------------------------------------------------------------------
// what createBuilding would resolve for these options (knobs, storeys, eave height), without building anything
export function predictBuilding({ style, type = 'house', seed = 1, knobs = {}, storeys }) {
  const pack = getStyle(style || 'tuscan') || getStyle('tuscan'), T = getType(type), r = mulberry(seed * 7919 + 101);
  const K = resolveKnobs(pack, T, knobs, r), ts = T.storeys, packSays = pack.massing?.storeys != null;
  const st = storeys ?? (Array.isArray(ts) && (ts[0] === ts[1] || !packSays || T.tower) ? Math.round(ts[0] + (ts[1] - ts[0]) * r()) : K.storeys);
  const gH = K.groundStorey > 0 ? K.groundStorey : K.storeyHeight;
  return { K, storeys: Math.max(1, Math.round(st)), H: K.plinth + gH + (Math.max(1, Math.round(st)) - 1) * K.storeyHeight };
}

/*
 * A BUILDING THAT IS MADE WHEN IT IS FIRST NEEDED. createBuilding builds its whole model on creation (measured in node, English high street: 520 of 1050 ms of createDistrict are
 * the 230 createBuilding calls), so a city made all its buildings before the first frame. This returns the same object, with the footprint, type, centre and near-ready state answered from the spec and everything else
 * (geometries, hero, set, instance, stats, dispose) made real on first use: the street's stream builds the nearest blocks first, a few ms a frame, and a building nobody asked for yet costs nothing. The spec is
 * exactly what createBuilding would have got, its random draws already taken by the caller, so a lazy building is the building the eager one would have been. Not for buildings that declare water (a moat, a dam).
 */
export function lazyBuilding(spec) {
  let real = null; const make = () => (real ??= createBuilding(spec)), fp = spec.footprint; let centre = null;
  const own = {
    lazy: true, spec, footprint: fp, type: typeof spec.type === 'string' ? spec.type : 'house', seed: spec.seed,
    get realized() { return !!real; }, get nearReady() { return real ? real.nearReady : false; },
    get centre() { if (real) return real.centre; if (centre) return centre; let x = 0, z = 0; for (const p of fp) { x += p[0]; z += p[1]; } x /= fp.length; z /= fp.length; let r = 0; for (const p of fp) r = Math.max(r, Math.hypot(p[0] - x, p[1] - z)); return (centre = [x, z, r]); },
    geometries(l) { return make().geometries(l); }, heroGeometry() { return make().heroGeometry(); },
    compact(l) { real?.compact?.(l); }, dispose() { real?.dispose(); real = null; },
  };
  return new Proxy(own, { get(t, k) { if (k in t) return Reflect.get(t, k, t); const r = make(), v = r[k]; return typeof v === 'function' ? v.bind(r) : v; }, has(t, k) { return k in t || k in make(); } });
}

export function createBuilding(opts) {
  const { THREE, TSL, seed = 1, front, party, ground = 0 } = opts;
  const sys = buildingSystem(THREE, TSL);
  const pack = getStyle(opts.style || 'tuscan') || getStyle('tuscan');
  const typeId = typeof opts.type === 'string' ? opts.type : 'house', type = getType(opts.type || 'house');
  let user = { ...(opts.knobs || {}) };
  if (opts.age != null) user.age = opts.age;
  if (opts.care != null) user.care = opts.care;
  if (opts.roof) user.roof = opts.roof;
  let K, footprint, storeys, model = null, ids = [], level = 0, meshes = null, stats = {};
  const group = new THREE.Group(); group.name = `building-${pack.id}-${typeId}-${seed}`;
  const lazy = opts.lazy !== false;
  const resolve = () => {
    const r = mulberry(seed * 7919 + 101);
    K = resolveKnobs(pack, type, user, r);
    footprint = opts.footprint || defaultFootprint(type, pack, K, r, opts.position || {});
    const ts = type.storeys, packSays = pack.massing?.storeys != null;
    const st = opts.storeys ?? (Array.isArray(ts) && (ts[0] === ts[1] || !packSays || type.tower) ? Math.round(ts[0] + (ts[1] - ts[0]) * r()) : K.storeys);
    storeys = Math.max(1, Math.round(st));
  };
  let heroGeo = null, heroOn = false, genOpts = null;
  // per-instance slots the host sets and reads (record texels 16, 17 of every facade); the defaults change nothing
  //  tint:       tint, linear rgb multiplier, 0..1 each, default 1 → texel 16.rgb; read by masonry, roof, wood, metal, paving colour
  //  tintAmount: tint amount (new), 0..1, default 0 → 16.w; how far the base colour moves toward tint × colour
  //  wetness:    wetness, 0..1, default 0 → 17.x; the shaders use max(global wet knob, this)
  //  snow:       snow, 0..1, default 0 → 17.y; max(global snow knob, this), still weighted by climate and slope
  //  moss:       moss, 0..1+, default 0 → 17.z; added to the record's lichen amount (10.w) on roofs
  //  attention:  attention, 0..1, default 0 → 17.w; stored for the planner and host, read by no shader
  //  seed, age, lod are read back by instance(): seed is the build seed (its hash is 3.w), age the age knob, lod the shown level
  const inst = { tint: [1, 1, 1], tintAmount: 0, wetness: 0, snow: 0, moss: 0, attention: 0 };
  const writeRecords = () => {
    for (let i = 0; i < model.facades.length; i++) {
      const r = model.facades.makeRecord(model.facades[i]); r[15][1] = heroOn ? 1 : 0;
      r.push([...inst.tint, inst.tintAmount], [inst.wetness, inst.snow, inst.moss, inst.attention]); sys.table.write(ids[i], r);
    }
    sys.table.flush();
  };
  const build = () => {
    const t0 = performance.now();
    if (ids.length) { sys.table.release(ids); ids = []; }
    resolve();
    genOpts = { THREE, pack, type, seed, K, footprint, storeys, roof: null, front, party, ground, climate: opts.climate,
      fronts: opts.fronts, doorEdges: opts.doorEdges, groundAt: opts.groundAt, neighbours: opts.neighbours, occupancy: opts.occupancy, water: opts.water };
    model = generate({ ...genOpts, K: { ...K }, lite: lazy });
    heroGeo = null;
    if (!ids.length) ids = model.facades.map(() => sys.table.alloc());
    for (const lod of model.lods) if (lod) for (const m of MATS) { const a = lod[m].a0; for (let i = 2; i < a.length; i += 4) a[i] = ids[a[i]]; }
    writeRecords();
    stats = { style: pack.id, type: typeId, seed, storeys, roof: K.roofForm, records: ids.length, volumes: model.vols, buildMs: +(performance.now() - t0).toFixed(2) };
    count();
    if (meshes) makeMeshes();
  };
  const count = () => {
    const L = model.lods || [];
    Object.assign(stats, { triangles: [0, 1, 2].map(i => (L[i] ? MATS.reduce((s, m) => s + L[i][m].tris, 0) : 0)), vertices: [0, 1, 2].map(i => (L[i] ? MATS.reduce((s, m) => s + L[i][m].verts, 0) : 0)),
      drawCalls: [0, 1, 2].map(i => (L[i] ? MATS.filter(m => L[i][m].tris > 0).length : 0)) });
  };
  // the near level, built on first need from the same seed and records (the lite pass skipped it)
  const buildNear = () => {
    const t0 = performance.now(), m = generate({ ...genOpts, K: { ...K } }), g = m.lods[0];
    for (const k of MATS) { const a = g[k].a0; for (let i = 2; i < a.length; i += 4) a[i] = ids[a[i]]; }
    model.lods[0] = g; stats.nearMs = +(performance.now() - t0).toFixed(1); count();
  };
  const disposeMeshes = () => { if (!meshes) return; for (const lm of meshes) for (const m of lm) { group.remove(m); m.geometry.dispose(); } meshes = null; };
  const makeMeshes = () => {
    disposeMeshes();
    if (!model.lods) build();
    if (!model.lods[0]) buildNear();
    meshes = model.lods.map((l, li) => MATS.filter(m => l[m].tris > 0).map(m => {
      const mesh = new THREE.Mesh(toGeometry(THREE, l[m]), sys.materials[m]);
      mesh.castShadow = li < 2; mesh.receiveShadow = true; mesh.visible = li === level; mesh.name = `${m}-lod${li}`;
      group.add(mesh); return mesh;
    }));
  };
  build();
  const api = {
    get group() { if (!meshes) makeMeshes(); return group; },
    get stats() { return stats; }, get knobs() { return { ...K }; }, get footprint() { return footprint; }, get storeys() { return storeys; },
    get roof() { return K.roofForm; }, style: pack.id, pack, type: typeId, seed,
    // structural knobs rebuild the geometry; look knobs only rewrite this building's records
    set(k = {}) {
      let rebuild = false; const prev = K;
      for (const [n, v] of Object.entries(k)) {
        if (n === 'roof') { if (v !== K.roofForm) { user.roof = v; rebuild = true; } continue; }
        if (n === 'climate') { opts.climate = v; continue; }
        if (!(n in buildingKnobs) && !(n in recipeKnobTable) || v == null) continue;
        user[n] = v; if (!(n in buildingKnobs) || buildingKnobs[n].rebuild || n === 'paletteSpread') rebuild = true;
      }
      if (rebuild || k.climate != null) build(); else { resolve(); writeRecords(); }
      void prev; return rebuild;
    },
    // instance({ tint: [r,g,b], tintAmount, wetness, snow, moss, attention, age?, lod? }) sets this building's own slots without
    // a rebuild; instance() reads them back with seed, age and lod. See ATTRIBUTES.md.
    instance(v) {
      if (v) {
        for (const k of Object.keys(inst)) if (v[k] != null) inst[k] = k === 'tint' ? [v.tint[0], v.tint[1], v.tint[2]] : +v[k];
        if (v.age != null) api.set({ age: v.age });
        if (v.lod != null) api.lod(v.lod);
        writeRecords();
      }
      return { ...inst, tint: [...inst.tint], seed, age: K.age, lod: level };
    },
    lod(l) { if (l == null) return level; level = l; if (meshes) meshes.forEach((lm, i) => lm.forEach(m => { m.visible = i === level; })); return level; },
    geometries(l) { if (!model.lods || (l > 0 && !model.lods[l])) build(); if (l === 0 && !model.lods[0]) buildNear(); return model.lods[l]; },
    get nearReady() { return !!model.lods?.[0]; },
    // hero level: generated on demand from the same seed and records; vertices carry record + 0.25 so they survive the swap
    heroGeometry() {
      if (!heroGeo) {
        const t0 = performance.now(), m = generate({ ...genOpts, K: { ...K }, hero: true });
        heroGeo = m.lods[0];
        for (const k of MATS) { const a = heroGeo[k].a0; for (let i = 2; i < a.length; i += 4) a[i] = ids[a[i]] + 0.25; }
        stats.heroMs = +(performance.now() - t0).toFixed(1); stats.heroTriangles = MATS.reduce((s, k) => s + heroGeo[k].tris, 0);
      }
      return heroGeo;
    },
    setHero(on) { if (heroOn !== !!on) { heroOn = !!on; writeRecords(); } },
    dropHero() { heroGeo = null; },
    get centre() { if (this._centre) return this._centre; let x = 0, z = 0; for (const p of footprint) { x += p[0]; z += p[1]; } x /= footprint.length; z /= footprint.length; let r = 0; for (const p of footprint) r = Math.max(r, Math.hypot(p[0] - x, p[1] - z)); return (this._centre = [x, z, r]); },
    // drop this building's own arrays once a street has merged them (they are rebuilt on demand)
    compact(level = null) { if (meshes || !model.lods) return; if (level == null) model.lods = null; else model.lods[level] = null; },
    dispose() { disposeMeshes(); sys.table.release(ids); ids = []; },
  };
  return api;
}

// ---------------------------------------------------------------------------------------------------------------------
// createStreet({ buildings, styleMix? }): merge many buildings per cell, per LOD, per material.
// The near level is lazy by default: buildings first generate mid and far only (the near writes go to a null sink, so
// every rnd() call still happens and the near level built later matches exactly); cells within 1.6 × lodNear queue
// their near level, built a few ms per frame (at least one building), and stay at mid until it is ready.
// lazyNear: false builds everything up front (fly-throughs, film renders). flushNear() finishes the queue now.
// styleMix fills in buildings that name no style (and optionally no type): [{ style, type?, weight }] or { style: weight }.
// ---------------------------------------------------------------------------------------------------------------------
export const streetKnobs = {
  lodNear: { type: 'number', default: 60, min: 10, max: 250, step: 1, desc: 'Within this distance (m) buildings show full detail.' },
  lodFar:  { type: 'number', default: 200, min: 40, max: 1200, step: 5, desc: 'Beyond this distance (m) buildings become single shells.' },
  cellSize:{ type: 'number', default: 48, min: 16, max: 200, step: 4, desc: 'Size (m) of the blocks merged into one draw call per material.' },
};
export function createStreet({ THREE, TSL, buildings, styleMix, cellSize = streetKnobs.cellSize.default, lodNear = streetKnobs.lodNear.default, lodFar = streetKnobs.lodFar.default, shadowsFar = false, compact = false, lazyNear = true, stream = null }) {
  const sys = buildingSystem(THREE, TSL);
  const mix = !styleMix ? null : Array.isArray(styleMix) ? styleMix : Object.entries(styleMix).map(([style, weight]) => ({ style, weight }));
  const pickMix = seed => { const r = mulberry(seed * 4481 + 9)(), tot = mix.reduce((s, m) => s + (m.weight ?? 1), 0); let acc = 0; for (const m of mix) { acc += (m.weight ?? 1) / tot; if (r <= acc) return m; } return mix.at(-1); };
  const items = buildings.map((b, i) => {
    if (b && b.geometries) return b;
    const spec = { ...b };
    if (mix && !spec.style) { const m = pickMix(spec.seed ?? i + 1); spec.style = m.style; if (m.type && !spec.type) spec.type = m.type; }
    return createBuilding({ THREE, TSL, ...spec });
  });
  const group = new THREE.Group(); group.name = 'street';
  let cells = [], forced = null, stats = {}, heroable = null, heroBuild = null;
  const dist = { near: lodNear, far: lodFar };
  const merge = parts => {
    let nv = 0, ni = 0; for (const g of parts) { nv += g.verts; ni += g.idx.length; }
    if (!ni) return null;
    const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), a0 = new Float32Array(nv * 4), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let ov = 0, oi = 0;
    for (const g of parts) { pos.set(g.pos, ov * 3); nrm.set(g.nrm, ov * 3); a0.set(g.a0, ov * 4); for (let i = 0; i < g.idx.length; i++) idx[oi + i] = g.idx[i] + ov; ov += g.verts; oi += g.idx.length; }
    return { pos, nrm, a0, idx, verts: nv, tris: ni / 3 };
  };
  const centreOf = b => { let x = 0, z = 0; for (const p of b.footprint) { x += p[0]; z += p[1]; } return [x / b.footprint.length, z / b.footprint.length]; };
  const build = () => {
    const t0 = performance.now();
    for (const c of cells) for (const lm of c.meshes) for (const m of lm) { group.remove(m); m.geometry.dispose(); }
    const map = new Map();
    for (const b of items) { const [x, z] = centreOf(b), key = `${Math.floor(x / cellSize)},${Math.floor(z / cellSize)}`; if (!map.has(key)) map.set(key, []); map.get(key).push(b); }
    cells = []; queue = []; heroable = null; const tris = [0, 0, 0];
    if (ST) { streamCells(map); stats = { buildings: items.length, cells: cells.length, mergeMs: 0, trianglesByLod: [0, 0, 0], streaming: true }; return; }
    for (const list of map.values()) {
      // mid and far now; the near level waits until the camera comes within reach (see update)
      const meshes = [[], ...[1, 2].map(li => mergeLevel(list, li, tris))];
      const bb = new THREE.Box3(); for (const lm of meshes) for (const m of lm) bb.union(m.geometry.boundingBox);
      cells.push({ list, meshes, centre: bb.getCenter(new THREE.Vector3()), radius: bb.getSize(new THREE.Vector3()).length() / 2, level: -1, count: list.length, near: null });
    }
    if (compact) for (const b of items) { b.compact?.(1); b.compact?.(2); }
    stats = { buildings: items.length, cells: cells.length, mergeMs: +(performance.now() - t0).toFixed(1), trianglesByLod: tris };
  };
  const mergeLevel = (list, li, tris, cell = null) => MATS.map(m => {
    const g = merge(list.map(b => b.geometries(li)[m])); if (!g) return null;
    tris[li] += g.tris;
    const mesh = new THREE.Mesh(toGeometry(THREE, g), sys.materials[m]);
    if (ST && cell && li < 2 && m !== 'glass' && m !== 'paving') {   /* the block's merged shape carries the cache key of its plan (the meshlet cache hands back its clusters on the next open); with ?citymeshlets=1 it is vouched for as meshlet geometry (the hybrid's userData.meshlet), else the hybrid's own switch (?meshletsolid=1) decides by name as before */
      mesh.geometry.userData.clusterKey = blockKey({ seed: ST.seed, params: ST.params, cell: cell.key, lots: cell.sig, level: li, material: m }); mesh.userData.cityBlock = cell.key;
      if (ST.meshlets && li === 1) mesh.userData.meshlet = true;
    }
    mesh.castShadow = li < 2 || shadowsFar; mesh.receiveShadow = true; mesh.visible = false; mesh.name = `cell-${m}-lod${li}`; mesh.userData.mat = m;
    group.add(mesh);   /* with tilemid the block's own mid and far meshes stay hidden (never uploaded): they are the data a tile merges into one mesh a material (tileMerge) */
    return mesh;
  }).filter(Boolean);
  /*
 * with stream: { seed, params, tier, cap, meshlets, cfg } the blocks are not merged here.
 * build() only sorts the lots into blocks (street cells: x, z, radius, a key, the lots' signature); each update() builds the NEAREST unbuilt block's buildings a few ms a frame (runSlice: at least one building a frame,
 * never past CITY_STREAM.sliceMs), then merges that block's mid and far shapes and shows it. The rings (near full items, mid one merged shape per block, far the skyline shell) come from city-rings.js ringOf with its
 * hysteresis and the carpet budget's ringK; the budget (fitBudget, the tier's share of the frame) is fitted again whenever a block arrives or the pressure moves. Without stream the street is exactly as before.
 */
  const ST = stream ? { C: { ...CITY_STREAM, ...(stream.cfg ?? {}) }, seed: stream.seed ?? 0, params: stream.params ?? null, tier: stream.tier ?? pageTier(), cap: stream.cap ?? null, meshlets: stream.meshlets ?? /[?&]citymeshlets=1(&|$)/.test(globalThis.location?.search ?? ''),
    t0: performance.now(), firstAt: null, readyAt: null, arrived: 0, worst: 0, slices: 0, work: [], eye: [1e9, 1e9], orderAt: -1e9, fitAt: -1e9, fitSig: '', dirty: true, budget: { cap: 0, total: 0, over: false, stepped: 0 }, rings: { near: 0, mid: 0, far: 0 }, framesOver100: 0, skyline: stream.skyline ?? !/[?&]cityskyline=0(&|$)/.test(globalThis.location?.search ?? ''), tilemid: (stream.tilemid ?? !/[?&]citytilemid=0(&|$)/.test(globalThis.location?.search ?? '')) && !(stream.meshlets ?? /[?&]citymeshlets=1(&|$)/.test(globalThis.location?.search ?? '')), tiles: new Map(), pending: 0, reachN: 0, reachReady: 0, maxBuilt: stream.maxBuilt ?? 160, evicted: 0, view: null, v2In: 0, v2All: 0, viewDoneAt: null, reorders: 0 } : null;
  if (ST) { ST.cap ??= cityCap(ST.tier, ST.C.share); (globalThis.__cityStreams ??= new Set()).add(ST); }
  const cellBox = new THREE.Box3();
  function streamCells(map) {
    ST.ordered = false; ST.skyQ = null; for (const T of ST.tiles.values()) { group.remove(T.mesh); T.mesh.geometry.dispose(); } ST.tiles.clear();
    ST.work = []; ST.eye = [1e9, 1e9]; ST.dirty = true; ST.arrived = 0; ST.firstAt = null; ST.readyAt = null; ST.t0 = performance.now();
    for (const [key, list] of map) {
      let x = 0, z = 0, r = 0; for (const b of list) { const [bx, bz] = centreOf(b); x += bx; z += bz; } x /= list.length; z /= list.length;
      for (const b of list) for (const p of b.footprint) r = Math.max(r, Math.hypot(p[0] - x, p[1] - z));
      const tk = Math.floor(x / SKY.tile) + ',' + Math.floor(z / SKY.tile); cells.push({ tk, key, list, meshes: [[], [], []], centre: new THREE.Vector3(x, 0, z), radius: Math.max(r, 5), level: -1, count: list.length, near: null, x, z, r, ready: false, fill: 0, tris: [0, 0, 0], ring: -1, fit: null, d: 1e9, sig: lotsSig(list) });
    }
  }
  /*
 * THE SKYLINE: every tile of the city (SKY.tile, 480 m) is ONE mesh made from the plan's footprints and storeys (city-skyline.js: no building is made for it,
 * a lot is a flat-shaded prism), drawn from the first frames. A block whose real buildings are built hides its own range of the tile's index buffer, and shows it again when it is let go (eviction). Blocks are only BUILT inside the build reach
 * (about the mid edge, ST.reach), nearest the view first; beyond it the tile's skyline is all there is, so a 10,000 building city makes about a hundred blocks and ~30 tile draws, not 1,100 blocks and 2,600 draws. ?cityskyline=0 is the old build.
 */
  let skyMat = null;
  const skyTile = (tk) => {
    let T = ST.tiles.get(tk); if (T) return T;
    const cs = cells.filter((c) => c.tk === tk), groups = cs.map((c) => c.list.filter((b) => b.spec?.footprint).map((b) => lotShell(b.spec))), G = skylineGeometry(groups);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(G.pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(G.nrm, 3)); geo.setAttribute('color', new THREE.BufferAttribute(G.col, 3));
    const index = new THREE.BufferAttribute(G.idx.slice(), 1); geo.setIndex(index); geo.computeBoundingSphere();
    skyMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
    freeLater(geo, false);
    const mesh = new THREE.Mesh(geo, skyMat); mesh.name = 'skyline ' + tk; mesh.castShadow = false; mesh.receiveShadow = false; mesh.matrixAutoUpdate = false; group.add(mesh);
    T = { tk, cells: cs, ranges: new Map(cs.map((c, i) => [c, G.ranges[i]])), full: G.idx, mesh, index, hidden: new Set(cs.filter((c) => c.ready)), dirty: cs.some((c) => c.ready), tris: G.tris }; ST.tiles.set(tk, T); return T;   /* a block built before its tile's skyline existed hides its range from the start */
  };
  /*
 * THE MID RING PER TILE: every block that shows its mid (level 1) or far (2) shape is merged with its tile's other blocks into ONE mesh a material and level (a tile is 480 m); a block changing ring, arriving
 * or being let go marks its tile, and two tiles a frame are merged again (concatenating typed arrays, not building). The near blocks keep their own meshes. ?citytilemid=0 and the meshlet path (?citymeshlets=1) keep a mesh per block.
 */
  /*
 * THE CPU COPIES: the tile and skyline meshes are drawn from their GPU buffers, so a few frames after they first draw their position, normal, colour and uv arrays (and a tile's index) are let go; the data a re-merge needs is in the
 * blocks' own hidden meshes. three's onUpload hook is not called by the WebGPU backend, hence the frame count. ?citycpufree=0 keeps them.
 */
  const cpuFree = ST && !/[?&]citycpufree=0(&|$)/.test(globalThis.location?.search ?? ''), freeQ = [];
  const freeLater = (geo, idx) => { if (cpuFree) freeQ.push({ geo, idx, f: (ST.frame ?? 0) + 4 }); };
  const freeRun = () => { ST.frame = (ST.frame ?? 0) + 1; while (freeQ.length && freeQ[0].f <= ST.frame) { const { geo, idx } = freeQ.shift(); if (!geo.attributes) continue; for (const a of Object.values(geo.attributes)) { if (a.isInterleavedBufferAttribute) a.data.array = null; else a.array = null; } if (idx && geo.index) geo.index.array = null; ST.freed = (ST.freed ?? 0) + 1; } };
  const tileDirty = (c) => { (ST.tdirty ??= new Set()).add(c.tk); };
  const tileMerge = () => {
    if (!ST.tdirty?.size) return; let n = 0;
    for (const tk of [...ST.tdirty]) {
      if (n++ >= 2) break; ST.tdirty.delete(tk); const M2 = (ST.tmesh ??= new Map()); let T2 = M2.get(tk); if (!T2) M2.set(tk, T2 = new Map());
      for (const old of T2.values()) { group.remove(old); old.geometry.dispose(); } T2.clear();
      const cs = cells.filter((c) => c.tk === tk && c.ready && (c.level === 1 || c.level === 2));
      for (const lvl of [1, 2]) for (const m of MATS) {
        const parts = []; for (const c of cs) if (c.level === lvl) for (const mm of c.meshes[lvl]) if (mm.userData.mat === m) parts.push(mm.geometry); if (!parts.length) continue;
        let nv = 0, ni = 0; for (const g of parts) { nv += g.attributes.position.count; ni += g.index.count; }
        const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), a0 = new Float32Array(nv * 4), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let ov = 0, oi = 0;
        for (const g of parts) { const cnt = g.attributes.position.count, ix = g.index.array; pos.set(g.attributes.position.array, ov * 3); nrm.set(g.attributes.normal.array, ov * 3); a0.set(g.attributes.uv.data.array, ov * 4); for (let i = 0; i < ix.length; i++) idx[oi + i] = ix[i] + ov; ov += cnt; oi += ix.length; }
        const mesh = new THREE.Mesh(toGeometry(THREE, { pos, nrm, a0, idx }), sys.materials[m]); mesh.castShadow = lvl < 2 || shadowsFar; mesh.receiveShadow = true; mesh.name = `tile-${m}-lod${lvl}`; mesh.userData.tile = tk; group.add(mesh); T2.set(lvl + ':' + m, mesh); freeLater(mesh.geometry, true);
      }
    }
  };
  const skyHide = (c, on) => { const T = ST.tiles.get(c.tk); if (!T) return; if (on) T.hidden.add(c); else T.hidden.delete(c); T.dirty = true; };
  const skyFlush = () => { for (const T of ST.tiles.values()) { if (!T.dirty) continue; T.dirty = false; if (!T.hidden.size) { T.index.array = T.full.slice(); } else { const out = new Uint32Array(T.full.length); let n = 0; for (const c of T.cells) { const r = T.ranges.get(c); if (!r || T.hidden.has(c)) continue; out.set(T.full.subarray(r.start, r.start + r.count), n); n += r.count; } T.index.array = out.subarray(0, n); T.index.count = n; }
    T.index.needsUpdate = true; T.mesh.geometry.setDrawRange(0, T.index.array.length); } };
  const skyAll = () => { for (const tk of new Set(cells.map((c) => c.tk))) skyTile(tk); };
  /** let a built block go (its buildings, its merged shapes) so the heap follows the reach, not the whole city; its skyline range shows again */
  const evictCell = (c) => { if (ST.tilemid) { c.level = -1; tileDirty(c); } for (const lm of c.meshes) for (const m of lm) { group.remove(m); m.geometry.dispose(); } c.meshes = [[], [], []]; for (const b of c.list) b.dispose?.(); c.ready = false; c.fill = 0; c.level = -1; c.near = null; c.ring = -1; ST.arrived--; ST.evicted++; queue = queue.filter((q) => q !== c); skyHide(c, false); };
  /** one unit of the block's work: one building built, or (all built) the block merged. true when the block is ready */
  function fillStep(c) {
    if (c.ready) return true;
    if (c.fill < c.list.length) { c.list[c.fill++].geometries(1); if (c.fill < c.list.length) return false; }
    const tris = [0, 0, 0]; c.meshes = [[], ...[1, 2].map(li => mergeLevel(c.list, li, tris, c))];
    cellBox.makeEmpty(); for (const lm of c.meshes) for (const m of lm) if (m.geometry.boundingBox) cellBox.union(m.geometry.boundingBox);
    if (!cellBox.isEmpty()) { cellBox.getCenter(c.centre); c.radius = cellBox.getSize(new THREE.Vector3()).length() / 2; }
    c.tris = [0, tris[1], tris[2]]; stats.trianglesByLod[1] += tris[1]; stats.trianglesByLod[2] += tris[2];
    if (compact) for (const b of c.list) { b.compact?.(1); b.compact?.(2); }
    c.ready = true; ST.arrived++; ST.dirty = true; if (ST.skyline) skyHide(c, true); if (c.inReach) ST.pending = Math.max(0, ST.pending - 1); if (ST.firstAt == null) ST.firstAt = performance.now() - ST.t0; if (ST.pending === 0 && ST.readyAt == null) ST.readyAt = performance.now() - ST.t0;
    return true;
  }
  /* the camera's view for the order: position, forward and the half-angle tangents; a non-perspective camera (a test's point) falls back to nearest-first */
  const viewOf = (camera, cp) => { if (!camera?.getWorldDirection || !(camera.fov > 0)) return null; const f = camera.getWorldDirection(new THREE.Vector3()), tv = Math.tan(camera.fov * Math.PI / 360); return { x: cp.x, y: cp.y, z: cp.z, fx: f.x, fy: f.y, fz: f.z, tanV: tv, tanH: tv * (camera.aspect || 1.6) }; };
  const streamWork = (cp, frameMs, camera) => {
    const now = performance.now(), eye = [cp.x, cp.z], view = viewOf(camera, cp), turned = !!view && !!ST.view && (view.fx * ST.view.fx + view.fy * ST.view.fy + view.fz * ST.view.fz) < Math.cos(ST.C.turn * Math.PI / 180);
    if (ST.skyline) { if (!ST.skyQ) { const ks = [...new Set(cells.map((c) => c.tk))], at = (k) => { const q = cells.filter((c) => c.tk === k); return Math.hypot(q.reduce((a, c) => a + c.x, 0) / q.length - cp.x, q.reduce((a, c) => a + c.z, 0) / q.length - cp.z); }; ST.skyQ = ks.sort((a, b) => at(a) - at(b)); }   /* the tiles' skylines, nearest the eye first, two a frame */
      const t0s = performance.now(); do { if (ST.skyQ.length) skyTile(ST.skyQ.shift()); } while (ST.skyQ.length && performance.now() - t0s < 4); }
    if ((!ST.ordered || ((Math.hypot(eye[0] - ST.eye[0], eye[1] - ST.eye[1]) > ST.C.minMove || turned) && now - ST.orderAt > ST.C.every))) {
      const reach = ST.skyline ? Math.max(dist.far * 1.2, 260) : 1e9; ST.reach = reach; let pend = 0, rn = 0; for (const c of cells) { c.inReach = Math.hypot(c.x - eye[0], c.z - eye[1]) - c.r < reach; if (c.inReach) { rn++; if (!c.ready) pend++; } } ST.pending = pend; ST.reachN = rn;
      ST.work = (view ? viewFirst(cells, view) : nearFirst(cells, eye)).filter((i) => cells[i].inReach); ST.eye = eye; ST.view = view; ST.orderAt = now; ST.ordered = true; ST.reorders = (ST.reorders ?? 0) + 1;
      if (ST.skyline) { let built = ST.arrived; if (built > ST.maxBuilt) { const far = cells.filter((c) => c.ready && !c.inReach).sort((a, b) => Math.hypot(b.x - eye[0], b.z - eye[1]) - Math.hypot(a.x - eye[0], a.z - eye[1])); for (const c of far) { if (built <= ST.maxBuilt) break; evictCell(c); built--; } } }
    }
    if (ST.skyline) skyFlush();
    if (!ST.work.length) return;
    const ms = frameMs > 33 ? ST.C.sliceMs / 2 : ST.C.sliceMs, r = runSlice(ST.work, (i) => { const t = performance.now(), done = fillStep(cells[i]), dt = performance.now() - t; if (t - ST.t0 < 2000) { ST.v2All += dt; if (cells[i].viewClass === 0) ST.v2In += dt; } if (ST.viewDoneAt == null && ST.view && done && cells.some((c) => c.viewClass === 0 && c.inReach) && cells.every((c) => c.viewClass !== 0 || !c.inReach || c.ready)) ST.viewDoneAt = performance.now() - ST.t0; return done; }, { sliceMs: ms });
    ST.slices++; if (r.spent > ST.worst) ST.worst = r.spent; if (r.spent > 100) ST.framesOver100++;
  };
  /** the budget, fitted again when a block arrived, the eye moved, or the pressure moved (never only on the first look) */
  const streamFit = (cp) => {
    const now = performance.now(), k = pageRingK(), sig = k.toFixed(2) + '|' + Math.round(cp.x / ST.C.minMove) + ',' + Math.round(cp.z / ST.C.minMove);
    if (!ST.dirty && sig === ST.fitSig) return; if (now - ST.fitAt < ST.C.every && !ST.dirty) return; ST.fitAt = now; ST.fitSig = sig; ST.dirty = false;
    const E = ringEdges({ lodNear: dist.near, lodFar: dist.far, ringK: k }, ST.C), rd = [];
    for (const c of cells) { if (!c.ready) continue; c.d = Math.max(0, cp.distanceTo(c.centre) - c.radius * 0.6); c.ring = forced ?? ringOf(c.d, E, c.ring, ST.C.hyst); rd.push({ c, d: c.d, level: c.ring, tris: [c.tris[0] || c.tris[1] * 7.5, c.tris[1], c.tris[2]] }); }
    ST.budget = { cap: ST.cap, ...fitBudget(rd, ST.cap, 1) }; for (const o of rd) o.c.fit = o.level;
    ST.rings = ringCounts(cells.filter((c) => c.ready));
  };
  const flushStream = () => { if (!ST) return 0; let n = 0; ST.work = nearFirst(cells, ST.eye[0] > 1e8 ? [0, 0] : ST.eye); while (ST.work.length) { if (fillStep(cells[ST.work[0]])) { ST.work.shift(); n++; } } return n; };
  // near levels: cells within reach queue up; each frame builds buildings for a few ms (at least one), then merges the cell
  let queue = [];
  const nearWork = budgetMs => {
    const t0 = performance.now();
    while (queue.length) {
      const c = queue[0], b = c.list.find(x => x.nearReady === false);
      if (b) { b.geometries(0); if (performance.now() - t0 > budgetMs) return; continue; }
      queue.shift();
      c.meshes[0] = mergeLevel(c.list, 0, stats.trianglesByLod); c.near = 'ready'; c.level = -1;
      if (compact) for (const x of c.list) x.compact?.(0);
      if (performance.now() - t0 > budgetMs) return;
    }
  };
  const want = c => { if (!c.near) { c.near = 'queued'; queue.push(c); } };
  let nearBudget = 4;
  build();
  // lazyNear false: build every near level now (slow to open, but no hitches later: fly-throughs, film renders)
  if (!lazyNear) { flushStream(); for (const c of cells) { c.near = 'queued'; queue.push(c); } nearWork(1e9); }

  // ---- hero manager: promote the nearest buildings to the hero level while the frame stays under budget ------------
  const H = { enabled: true, forced: false, range: 26, max: 8, budgetMs: 14, n: 3, ema: 0, cool: 0, active: new Map(), cache: [] };
  const demote = b => { const ms = H.active.get(b); if (!ms) return; for (const m of ms) { group.remove(m); m.geometry.dispose(); } H.active.delete(b); b.setHero(false); };
  const promote = b => {
    const geo = b.heroGeometry();
    const ms = MATS.filter(m => geo[m].tris > 0).map(m => { const mesh = new THREE.Mesh(toGeometry(THREE, geo[m]), sys.materials[m]); mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = `hero-${m}`; group.add(mesh); return mesh; });
    H.active.set(b, ms); b.setHero(true);
    H.cache = H.cache.filter(x => x !== b); H.cache.push(b); if (H.cache.length > 16) { const old = H.cache.shift(); if (!H.active.has(old)) old.dropHero(); }
  };
  const heroUpdate = (cp, frameMs) => {
    if (ST && (!ST.ordered || ST.pending > 0)) return;   /* a hero building is 80 to 160 ms of one frame (measured in node, Kyoto backstreet): none is made while blocks are still arriving, so the stream never has a frame over 100 ms */
    if (!H.enabled) { for (const b of [...H.active.keys()]) demote(b); return; }
    if (frameMs > 0) {
      H.ema = H.ema ? H.ema * 0.92 + frameMs * 0.08 : frameMs;
      if (--H.cool <= 0) { if (H.ema > H.budgetMs) { H.n = Math.max(0, H.n - 1); H.cool = 40; } else if (H.ema < H.budgetMs * 0.7 && H.n < H.max) { H.n++; H.cool = 40; } }
    }
    /* the buildings that can be heroes and their centres, found once (they were filtered, mapped and their centres summed again for every building every frame) */
    if (!heroable) { const HB = (heroBuild ??= { i: 0, list: [] }), t0h = performance.now(); while (HB.i < items.length && performance.now() - t0h < 3) { const b = items[HB.i++]; if (b.heroGeometry) HB.list.push([b, ...b.centre]); } if (HB.i < items.length) return; heroable = HB.list; }   /* found 3 ms a frame (11,000 lazy buildings took 700 ms in one) */
    const near = []; for (const [b, x, z, r] of heroable) { const d = Math.hypot(cp.x - x, cp.z - z) - r; if (d < H.range) near.push([b, d]); }
    const want = near.sort((a, b) => a[1] - b[1]).slice(0, H.forced ? H.max : H.n).map(([b]) => b);
    for (const b of [...H.active.keys()]) if (!want.includes(b)) demote(b);
    for (const b of want) if (!H.active.has(b)) { promote(b); break; } /* one new hero per frame */
  };

  return {
    group, buildings: items,
    hero(k = {}) { Object.assign(H, k); if (k.n == null && k.max != null) H.n = Math.min(H.n, H.max); return { enabled: H.enabled, forced: H.forced, range: H.range, max: H.max, budgetMs: H.budgetMs, n: H.n, active: H.active.size }; },
    // finish every queued near level now (tests, stills); returns how many cells were waiting
    flushStream, get streaming() { return ST ? { ready: ST.skyline ? cells.filter((c) => c.inReach && c.ready).length : ST.arrived, cells: ST.skyline && ST.ordered ? ST.reachN : cells.length, allBlocks: cells.length, built: ST.arrived, evicted: ST.evicted, skyline: ST.skyline ? { tiles: ST.tiles.size, tris: [...ST.tiles.values()].reduce((a, t) => a + t.tris, 0) } : null, queued: ST.work.length, firstMs: ST.firstAt, readyMs: ST.readyAt, worstSliceMs: +ST.worst.toFixed(1), slicesOver100: ST.framesOver100, tier: TIER_WORDS[ST.tier] ?? ST.tier, rings: { ...ST.rings }, budget: { ...ST.budget }, meshlets: ST.meshlets, viewFirst: { shareFirst2s: ST.v2All > 0 ? +(ST.v2In / ST.v2All).toFixed(3) : null, firstWorkMs: +ST.v2All.toFixed(0), viewReadyMs: ST.viewDoneAt == null ? null : Math.round(ST.viewDoneAt), reorders: ST.reorders } } : null; },
    flushNear() { flushStream(); const n = queue.length; nearWork(1e9); for (const c of cells) c.level = -1; return n; },
    get nearPending() { return queue.length; },
    set nearBudgetMs(v) { nearBudget = v; },
    get stats() {
      const lv = [0, 0, 0]; let dc = 0, tri = 0;
      let mlTri = 0, glassTri = 0; for (const c of cells) if (c.level >= 0) { lv[c.level] += c.count; for (const m of c.meshes[c.level]) { if (!m.visible) continue; dc++; const t = m.geometry.index.count / 3; tri += t; if (m.userData.meshlet) mlTri += t; if (/^cell-glass/.test(m.name)) glassTri += t; } }
      if (ST?.tilemid) for (const T2 of ST.tmesh?.values() ?? []) for (const m of T2.values()) { dc++; const t = m.geometry.index.count / 3; tri += t; if (m.userData.meshlet) mlTri += t; }
      let ht = 0; for (const ms of H.active.values()) for (const m of ms) ht += m.geometry.index.count / 3;
      const skyD = ST?.skyline ? ST.tiles.size : 0, skyT = ST?.skyline ? [...ST.tiles.values()].reduce((a, t) => a + (t.index.array.length / 3), 0) : 0;
      return { ...stats, buildingsByLod: lv, skylineDraws: skyD, skylineTriangles: Math.round(skyT), meshletTriangles: Math.round(mlTri), glassTriangles: Math.round(glassTri), drawCallsSubmitted: dc + skyD + [...H.active.values()].reduce((s, ms) => s + ms.length, 0), trianglesSubmitted: tri + Math.round(skyT) + ht, heroes: H.active.size, heroTriangles: ht, heroBudgetN: H.n };
    },
    update(camera, frameMs = 0) {
      const cp = camera.getWorldPosition ? camera.getWorldPosition(new THREE.Vector3()) : camera;
      heroUpdate(cp, frameMs);
      if (ST) { streamWork(cp, frameMs, camera); streamFit(cp); }
      for (const c of cells) {
        if (ST && !c.ready) continue;
        const d = ST ? c.d : Math.max(0, cp.distanceTo(c.centre) - c.radius * 0.6);
        let l = ST ? Math.max(c.ring, c.fit ?? 0) : forced ?? (d < dist.near ? 0 : d < dist.far ? 1 : 2);
        if (!ST && forced == null && c.level >= 0 && l !== c.level) { const edge = Math.max(l, c.level) === 1 ? dist.near : dist.far; if (Math.abs(d - edge) < edge * 0.08) l = c.level; }
        if (forced === 0 || d < dist.near * 1.6 * (ST ? Math.max(ST.C.minNear, pageRingK()) : 1)) want(c);
        if (l === 0 && c.near !== 'ready') l = 1; /* mid until the near level is built */
        if (l !== c.level) { if (ST?.tilemid) { c.meshes[0].forEach((m) => { m.visible = l === 0; }); c.level = l; tileDirty(c); } else { c.meshes.forEach((lm, i) => lm.forEach(m => { m.visible = i === l; })); c.level = l; } }
      }
      nearWork(nearBudget); if (ST?.tilemid) tileMerge(); if (ST) freeRun();
    },
    lod(l) { forced = l; for (const c of cells) c.level = -1; },
    // only: a building type id, so a type's own knobs reach only buildings of that type
    set(k = {}, only = null) {
      if (k.lodNear != null) dist.near = k.lodNear; if (k.lodFar != null) dist.far = k.lodFar;
      const bk = Object.fromEntries(Object.entries(k).filter(([n]) => n in buildingKnobs || n in recipeKnobTable || n === 'roof' || n === 'climate'));
      if (!Object.keys(bk).length) return;
      let rebuilt = false; for (const b of items) if (!only || b.type === only) rebuilt = b.set(bk) || rebuilt;
      if (rebuilt || bk.climate != null) { build(); for (const c of cells) c.level = -1; }
    },
    rebuild() { build(); for (const c of cells) c.level = -1; },
    dispose() { if (ST) globalThis.__cityStreams?.delete(ST); for (const b of [...H.active.keys()]) demote(b); for (const c of cells) for (const lm of c.meshes) for (const m of lm) { group.remove(m); m.geometry.dispose(); } for (const b of items) b.dispose(); cells = []; },
  };
}
