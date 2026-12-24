// No assets: every shape is a signed distance field. createRock({ THREE, TSL, kind, seed, size, knobs, colours, materials }) -> { mesh, set(knobs), stats, dispose() } buildRockLibrary({ kinds, variants, seed, knobs }) -> variants per kind, with nested LODs createRockField({ THREE, materials, library, rows, knobs, heightAt }) -> { group, update(camera), setRows, stats, contacts, dispose } scatterRocks(region, knobs, seed) -> instance rows settleRows(rows, library, heightAt) -> rows sunk into the ground (exact, per shape) How a stone is made (all in unit space, longest semi-axis 0.5, then scaled by `size`): 1. an ellipsoid core (elong, flat), with broad lumps of noise; 2. fracture planes cut it: each plane's offset is the core's support distance minus `cut`, so planes make flat faces and sharp edges; `round` is the erosion radius of a smooth max, from a broken block (0) to a river-polished stone; 3. strata: grooves at layer boundaries along a tilted axis, each layer standing a little proud or recessed; 4. chips: shallow spherical scoops knocked out of the most convex places (the edges), never the flat faces; 5. cracks: thin wavy slots of limited depth; 6. fine grain. The mesh is a nested icosphere whose vertices are pushed out along their direction to the surface (root find on the SDF). Because each subdivision keeps the vertices of the one before, the LODs share one vertex buffer: LOD k is the same surface sampled more coarsely, and every LOD carries the finest normals, so switching LOD barely shows. Per vertex we also store rdata = (cavity from SDF ambient occlusion, edge from the SDF's laplacian, strata coordinate, crack proximity) for the wear layer. Credits: SDF smooth max and ellipsoid bound after Inigo Quilez's articles (method only);

import { revOf } from '../../speed/depth-mode.js';
import { createRockMaterials } from './rock-wear.js';
import { mulberry32Raw } from '../../attrs/noise.js';
import { VIEW_WATER, guardRadius, createTurnRate, createGrave, viewWaterOff } from '../../speed/view-water.js';

// ---------------------------------------------------------------- knobs
export const SHAPE_KNOBS = {
  elong:      { type: 'float', default: 1.3, min: 1, max: 3, step: 0.01, group: 'shape', desc: 'Length against width: 1 is round in plan, 3 is a long stone.' },
  flat:       { type: 'float', default: 0.7, min: 0.15, max: 1.2, step: 0.01, group: 'shape', desc: 'Height against width: low is a slab, 1 is as tall as wide.' },
  facets:     { type: 'int', default: 12, min: 0, max: 28, step: 1, group: 'shape', desc: 'Number of fracture planes that break the stone into faces.' },
  cut:        { type: 'float', default: 0.4, min: 0, max: 0.7, step: 0.01, group: 'shape', desc: 'How deep the fracture planes cut into the stone.' },
  planeBias:  { type: 'float', default: 0, min: 0, max: 1, step: 0.01, group: 'shape', desc: 'Fractures across (0, any direction) or round the sides (1, as in a slab).' },
  round:      { type: 'float', default: 0.02, min: 0, max: 0.5, step: 0.005, group: 'shape', desc: 'Erosion: how rounded the edges are, from freshly broken to river polished.' },
  chips:      { type: 'int', default: 8, min: 0, max: 30, step: 1, group: 'shape', desc: 'Chips knocked out of the edges.' },
  chipSize:   { type: 'float', default: 0.12, min: 0.03, max: 0.3, step: 0.005, group: 'shape', desc: 'Size of those chips, as a share of the stone.' },
  cracks:     { type: 'int', default: 1, min: 0, max: 6, step: 1, group: 'shape', desc: 'Number of thin cracks running across the stone.' },
  crackWidth: { type: 'float', default: 0.006, min: 0.001, max: 0.03, step: 0.001, group: 'shape', desc: 'Width of the cracks, as a share of the stone.' },
  crackDepth: { type: 'float', default: 0.1, min: 0.01, max: 0.3, step: 0.005, group: 'shape', desc: 'How deep the cracks go.' },
  strata:     { type: 'float', default: 0.15, min: 0, max: 1, step: 0.01, group: 'shape', desc: 'Depth of the layering: grooves and ledges between rock layers.' },
  strataFreq: { type: 'float', default: 9, min: 2, max: 30, step: 0.5, group: 'shape', desc: 'Layers across the stone.' },
  strataTilt: { type: 'float', default: 15, min: 0, max: 90, step: 1, group: 'shape', desc: 'Tilt of the layers from horizontal, in degrees.' },
  lumps:      { type: 'float', default: 0.04, min: 0, max: 0.2, step: 0.005, group: 'shape', desc: 'Broad unevenness of the stone.' },
  grain:      { type: 'float', default: 0.002, min: 0, max: 0.012, step: 0.0005, group: 'shape', desc: 'Fine roughness built into the shape itself.' },
  detail:     { type: 'int', default: 6, min: 3, max: 7, step: 1, group: 'shape', desc: 'Mesh detail of a single close-up stone (icosphere level; 6 = 82k triangles).' },
};

// the members of the engine: one system, five kinds of stone. A kind is just a set of shape defaults.
export const ROCK_KINDS = {
  river:   { label: 'river stone', sizeScale: 1, shape: { elong: 1.45, flat: 0.6, facets: 7, cut: 0.3, round: 0.3, chips: 0, cracks: 0, strata: 0.12, strataFreq: 8, lumps: 0.035, grain: 0.0012 } },
  angular: { label: 'broken rock', sizeScale: 1, shape: { elong: 1.3, flat: 0.78, facets: 16, cut: 0.42, round: 0.012, chips: 9, chipSize: 0.12, cracks: 2, crackWidth: 0.006, crackDepth: 0.12, strata: 0.1, lumps: 0.05, grain: 0.003 } },
  slab:    { label: 'flat slab', sizeScale: 1.2, shape: { elong: 1.5, flat: 0.3, facets: 9, planeBias: 0.85, cut: 0.35, round: 0.02, chips: 7, chipSize: 0.1, strata: 0.75, strataFreq: 16, strataTilt: 3, cracks: 1, lumps: 0.025, grain: 0.002 } },
  pebble:  { label: 'pebble', sizeScale: 0.12, shape: { elong: 1.3, flat: 0.55, facets: 5, cut: 0.2, round: 0.4, chips: 0, cracks: 0, strata: 0.05, lumps: 0.03, grain: 0.001 } },
  block:   { label: 'jointed block', sizeScale: 1.4, shape: { elong: 1.2, flat: 0.72, facets: 6, planeBias: -1, cut: 0.16, round: 0.12, chips: 3, chipSize: 0.15, cracks: 1, crackDepth: 0.08, strata: 0.3, strataFreq: 5, strataTilt: 4, lumps: 0.03, grain: 0.0025 } },
};

export const SCATTER_KNOBS = {
  count:       { type: 'int', default: 1200, min: 0, max: 6000, step: 10, group: 'scatter', desc: 'How many stones to try to place.' },
  sizeMin:     { type: 'float', default: 0.08, min: 0.02, max: 1, step: 0.01, group: 'scatter', desc: 'Smallest stone, in metres.' },
  sizeMax:     { type: 'float', default: 1.6, min: 0.1, max: 6, step: 0.05, group: 'scatter', desc: 'Largest stone, in metres.' },
  sizeSkew:    { type: 'float', default: 2.2, min: 0.5, max: 5, step: 0.05, group: 'scatter', desc: 'How strongly small stones outnumber big ones.' },
  clusters:    { type: 'float', default: 0.55, min: 0, max: 1, step: 0.01, group: 'scatter', desc: 'Share of stones that gather in clusters rather than spread evenly.' },
  clusterSize: { type: 'float', default: 4, min: 0.5, max: 20, step: 0.1, group: 'scatter', desc: 'Size of a cluster, in metres.' },
  spacing:     { type: 'float', default: 0.9, min: 0, max: 1.5, step: 0.01, group: 'scatter', desc: 'How far apart stones keep (1 = just touching).' },
  bury:        { type: 'float', default: 0.28, min: 0, max: 0.7, step: 0.01, group: 'scatter', desc: 'How deep each stone sits in the ground, as a share of its height.' },
  buryVar:     { type: 'float', default: 0.15, min: 0, max: 0.4, step: 0.01, group: 'scatter', desc: 'How much that depth varies from stone to stone.' },
  tiltToGround:{ type: 'float', default: 0.7, min: 0, max: 1, step: 0.01, group: 'scatter', desc: 'How much stones lie along the slope (1) rather than level (0).' },
  tiltRandom:  { type: 'float', default: 12, min: 0, max: 60, step: 1, group: 'scatter', desc: 'Random tilt of each stone, in degrees.' },
  imbricate:   { type: 'float', default: 0, min: 0, max: 40, step: 1, group: 'scatter', desc: 'River stones lean upstream, shingled like roof tiles, by this many degrees.' },
  tufts:       { type: 'float', default: 0.6, min: 0, max: 1, step: 0.01, group: 'scatter', desc: 'Grass tufts round the bases of larger stones.' },
};

export const FIELD_KNOBS = {
  lodBias: { type: 'float', default: 1, min: 0.25, max: 3, step: 0.05, group: 'field', desc: 'Detail with distance: higher keeps the fine meshes further out.' },
  cullPx:  { type: 'float', default: 1.2, min: 0, max: 4, step: 0.1, group: 'field', desc: 'Stones smaller than this many pixels across are not drawn.' },
};

export const defaultsOf = defs => Object.fromEntries(Object.entries(defs).map(([k, d]) => [k, d.default]));
export const kindShape = (kind, knobs = {}) => ({ ...defaultsOf(SHAPE_KNOBS), ...(ROCK_KINDS[kind]?.shape || {}), ...knobs });

// ---------------------------------------------------------------- randomness and noise (CPU)
export function rng(seed) {
  let a = (seed >>> 0) || 0x9e3779b9;
  return mulberry32Raw(a);
}
function h3(x, y, z, s) {
  let h = Math.imul(x, 0x8da6b343) ^ Math.imul(y, 0xd8163841) ^ Math.imul(z, 0xcb1ab31f) ^ Math.imul(s, 0x9e3779b9);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
// value noise, -1..1, quintic fade
export function noise3(x, y, z, s) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10), uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10), uz = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const a = h3(ix, iy, iz, s), b = h3(ix + 1, iy, iz, s), c = h3(ix, iy + 1, iz, s), d = h3(ix + 1, iy + 1, iz, s);
  const e = h3(ix, iy, iz + 1, s), f = h3(ix + 1, iy, iz + 1, s), g = h3(ix, iy + 1, iz + 1, s), k = h3(ix + 1, iy + 1, iz + 1, s);
  const x1 = a + (b - a) * ux, x2 = c + (d - c) * ux, x3 = e + (f - e) * ux, x4 = g + (k - g) * ux;
  const y1 = x1 + (x2 - x1) * uy, y2 = x3 + (x4 - x3) * uy;
  return (y1 + (y2 - y1) * uz) * 2 - 1;
}
export function noise2(x, z, s) { return noise3(x, 0.5, z, s); }
export function fbm2(x, z, s, oct = 4) {
  let v = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) { v += a * noise3(x, 0.37 * i, z, s + i * 31); n += a; const t = x; x = 1.6 * t + 1.2 * z + 3.1; z = -1.2 * t + 1.6 * z + 1.7; a *= 0.5; }
  return v / n;
}
const smax = (a, b, k) => { if (k <= 0) return a > b ? a : b; const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };
const smoothstep = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- the stone SDF
function randomDir(R) { const z = R() * 2 - 1, a = R() * Math.PI * 2, r = Math.sqrt(1 - z * z); return [r * Math.cos(a), z, r * Math.sin(a)]; }

export function makeRockSDF(knobs, seed) {
  const k = knobs;
  const R = rng(seed * 7919 + 101);
  const ax = 0.5, az = 0.5 / k.elong, ay = az * k.flat;
  const support = (nx, ny, nz) => Math.sqrt((ax * nx) ** 2 + (ay * ny) ** 2 + (az * nz) ** 2);
  const so = [R() * 100, R() * 100, R() * 100];
  const salt = (seed * 131) | 0;

  // fracture planes
  const NP = Math.max(0, k.facets | 0), planes = new Float32Array(NP * 4);
  for (let i = 0; i < NP; i++) {
    let n;
    if (k.planeBias < 0) {   /* jointed block: planes near the three axes, jittered */
      const ax3 = i % 3, s = (i >> 1) % 2 ? 1 : -1, j = 0.18;
      n = [ax3 === 0 ? s : (R() - 0.5) * j, ax3 === 1 ? s : (R() - 0.5) * j, ax3 === 2 ? s : (R() - 0.5) * j];
      if (i >= 6) n = randomDir(R);
    } else {
      n = randomDir(R);
      n[1] *= 1 - k.planeBias * 0.9;
    }
    const l = Math.hypot(n[0], n[1], n[2]); n = n.map(v => v / l);
    const o = support(n[0], n[1], n[2]) * (1 - k.cut * (0.25 + 0.75 * R()));
    planes.set([n[0], n[1], n[2], Math.max(o, 0.3 * support(n[0], n[1], n[2]))], i * 4);
  }
  // strata axis
  const tilt = k.strataTilt * Math.PI / 180, taz = R() * Math.PI * 2;
  const sx = Math.sin(tilt) * Math.cos(taz), sy = Math.cos(tilt), sz = Math.sin(tilt) * Math.sin(taz);
  const sOff = R() * 10;
  // cracks
  const NC = Math.max(0, k.cracks | 0), cracks = new Float32Array(NC * 4);
  for (let i = 0; i < NC; i++) { const n = randomDir(R); cracks.set([n[0], n[1], n[2], (R() - 0.5) * 0.3 * support(n[0], n[1], n[2])], i * 4); }
  let chips = new Float32Array(0);
  const kr = k.round * 0.5;
  const out = { strata: 0, crack: 0 };   /* side outputs of the last full evaluation */

  function core(x, y, z) {
    // ellipsoid bound (k0 (k0-1) / k1)
    const qx = x / ax, qy = y / ay, qz = z / az;
    const k0 = Math.sqrt(qx * qx + qy * qy + qz * qz), k1 = Math.sqrt((qx / ax) ** 2 + (qy / ay) ** 2 + (qz / az) ** 2);
    let d = k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -Math.min(ax, ay, az);
    if (k.lumps > 0) d += k.lumps * (0.65 * noise3(x * 2.3 + so[0], y * 2.3 + so[1], z * 2.3 + so[2], salt) + 0.35 * noise3(x * 5.1 + so[1], y * 5.1 + so[2], z * 5.1 + so[0], salt + 1));
    if (NP) {
      const w = k.grain * 2.5 * noise3(x * 6 + so[2], y * 6, z * 6 + so[1], salt + 2);
      for (let i = 0; i < NP; i++) { const j = i * 4; d = smax(d, x * planes[j] + y * planes[j + 1] + z * planes[j + 2] - planes[j + 3] + w, kr); }
    }
    if (k.strata > 0) {
      const s = (x * sx + y * sy + z * sz) * k.strataFreq + sOff + 0.45 * noise3(x * 1.7 + so[0], y * 1.7, z * 1.7, salt + 3);
      const fl = Math.floor(s), f = s - fl, e = Math.min(f, 1 - f);
      // grooves no narrower than ~0.3 of a layer: finer lines alias into dots at mesh resolution (the shader draws those)
      d += k.strata * (0.011 * (1 - smoothstep(0, 0.3, e)) + 0.007 * (h3(fl, 3, 7, salt) - 0.5));
      out.strata = s;
    } else out.strata = (x * sx + y * sy + z * sz) * k.strataFreq + sOff;
    return d;
  }
  function full(x, y, z) {
    let d = core(x, y, z);
    for (let i = 0; i < chips.length; i += 4) {
      const dx = x - chips[i], dy = y - chips[i + 1], dz = z - chips[i + 2], r = chips[i + 3];
      d = smax(d, r - Math.sqrt(dx * dx + dy * dy + dz * dz), r * 0.2);
    }
    let cm = 1e9;
    if (NC) {
      const d0 = d, wob = 0.025 * noise3(x * 4 + so[1], y * 4 + so[0], z * 4, salt + 4);
      for (let i = 0; i < NC; i++) {
        const j = i * 4, pl = Math.abs(x * cracks[j] + y * cracks[j + 1] + z * cracks[j + 2] - cracks[j + 3] + wob);
        const w = k.crackWidth * (0.4 + 0.6 * smoothstep(-k.crackDepth, 0, d0));
        cm = Math.min(cm, pl / k.crackWidth);
        d = Math.max(d, Math.min(w - pl, d0 + k.crackDepth));
      }
    }
    out.crack = NC ? Math.max(0, 1 - cm / 4) : 0;
    if (k.grain > 0) d += k.grain * noise3(x * 22 + so[0], y * 22 + so[1], z * 22 + so[2], salt + 5);
    return d;
  }
  // radial root of an sdf along unit direction (dx, dy, dz)
  function radial(f, dx, dy, dz) {
    const re = 1 / Math.sqrt((dx / ax) ** 2 + (dy / ay) ** 2 + (dz / az) ** 2);
    let lo = 0, hi = re * 1.25 + k.lumps * 2 + 0.02;
    let fh = f(dx * hi, dy * hi, dz * hi);
    for (let g = 0; g < 6 && fh < 0; g++) { lo = hi; hi *= 1.5; fh = f(dx * hi, dy * hi, dz * hi); }
    let fl = f(dx * lo, dy * lo, dz * lo);
    for (let i = 0; i < 11; i++) {
      const m = (lo + hi) * 0.5, fm = f(dx * m, dy * m, dz * m);
      if (fm < 0) { lo = m; fl = fm; } else { hi = m; fh = fm; }
    }
    for (let i = 0; i < 2; i++) {   /* regula falsi to finish */
      const m = lo - fl * (hi - lo) / (fh - fl), fm = f(dx * m, dy * m, dz * m);
      if (fm < 0) { lo = m; fl = fm; } else { hi = m; fh = fm; }
    }
    return lo - fl * (hi - lo) / (fh - fl);
  }
  // chips: candidates on the surface, keep the most convex (edges), scoop shallow spheres there
  const NCh = Math.max(0, k.chips | 0);
  if (NCh) {
    const cand = [];
    const e = 0.02;
    for (let i = 0; i < NCh * 5; i++) {
      const [dx, dy, dz] = randomDir(R), r = radial(core, dx, dy, dz);
      const x = dx * r, y = dy * r, z = dz * r;
      const lap = core(x + e, y, z) + core(x - e, y, z) + core(x, y + e, z) + core(x, y - e, z) + core(x, y, z + e) + core(x, y, z - e) - 6 * core(x, y, z);
      cand.push([lap, x, y, z]);
    }
    cand.sort((a, b) => b[0] - a[0]);
    chips = new Float32Array(NCh * 4);
    for (let i = 0; i < NCh; i++) {
      const [, x, y, z] = cand[i];
      const l = Math.hypot(x, y, z) || 1, rc = k.chipSize * 0.5 * (0.45 + 0.55 * R());
      chips.set([x + x / l * rc * 0.62, y + y / l * rc * 0.62, z + z / l * rc * 0.62, rc], i * 4);
    }
  }
  return { sdf: full, core, radial: (dx, dy, dz) => radial(full, dx, dy, dz), out, axes: [ax, ay, az] };
}

// ---------------------------------------------------------------- nested icosphere
const ICO = { dirs: null, levels: [] };
function icosphere(L) {
  if (ICO.levels.length > L) return ICO;
  if (!ICO.dirs) {
    const t = (1 + Math.sqrt(5)) / 2;
    const v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
    ICO.list = v.map(p => { const l = Math.hypot(...p); return p.map(c => c / l); });
    ICO.par = v.map(() => [-1, -1, 0]);   /* per vertex: the edge it splits and the level it appears at */
    ICO.levels.push(new Uint32Array([0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8,
      3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1]));
    ICO.dirs = true;
  }
  while (ICO.levels.length <= L) {
    const prev = ICO.levels[ICO.levels.length - 1], next = new Uint32Array(prev.length * 4), mids = new Map(), list = ICO.list;
    const mid = (a, b) => {
      const key = a < b ? a * 1e6 + b : b * 1e6 + a;
      let i = mids.get(key);
      if (i === undefined) { const p = list[a], q = list[b], m = [p[0] + q[0], p[1] + q[1], p[2] + q[2]], l = Math.hypot(...m); i = list.length; list.push(m.map(c => c / l)); ICO.par.push([a, b, ICO.levels.length]); mids.set(key, i); }
      return i;
    };
    for (let f = 0; f < prev.length; f += 3) {
      const a = prev[f], b = prev[f + 1], c = prev[f + 2], ab = mid(a, b), bc = mid(b, c), ca = mid(c, a), o = f * 4;
      next.set([a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca], o);
    }
    ICO.levels.push(next);
  }
  return ICO;
}
const icoVerts = L => 10 * 4 ** L + 2;

// ---------------------------------------------------------------- one stone's geometry data
// returns typed arrays in unit space: pos, nrm, rd (cavity, edge, strata, crack), lod index arrays (finest first)
export function buildRockData(kind, seed, knobs = {}, levels = [5, 4, 3, 2]) {
  const t0 = performance.now();
  const k = kindShape(kind, knobs);
  const S = makeRockSDF(k, seed);
  const L = levels[0], ico = icosphere(L), V = icoVerts(L);
  const pos = new Float32Array(V * 3), nrm = new Float32Array(V * 3), rd = new Float32Array(V * 4);
  const f = S.sdf, e = 0.0025, e2 = 0.018;
  let rMax = 0, minY = 1e9, maxY = -1e9;
  for (let i = 0; i < V; i++) {
    const [dx, dy, dz] = ico.list[i];
    const r = S.radial(dx, dy, dz);
    const x = dx * r, y = dy * r, z = dz * r;
    // tetrahedral gradient
    const a = f(x + e, y - e, z - e), b = f(x - e, y - e, z + e), c = f(x - e, y + e, z - e), d = f(x + e, y + e, z + e);
    let nx = a - b - c + d, ny = -a - b + c + d, nz = -a + b - c + d;
    const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    // broader laplacian for edges
    const f0 = f(x, y, z), strata = S.out.strata, crack = S.out.crack;
    const lap = (f(x + e2, y - e2, z - e2) + f(x - e2, y - e2, z + e2) + f(x - e2, y + e2, z - e2) + f(x + e2, y + e2, z + e2) - 4 * f0) / (2 * e2 * e2 * 3);
    // SDF ambient occlusion along the normal
    let occ = 0;
    for (const [hh, w] of [[0.015, 0.45], [0.04, 0.35], [0.09, 0.2]]) occ += w * Math.max(0, hh - f(x + nx * hh, y + ny * hh, z + nz * hh)) / hh;
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    nrm[i * 3] = nx; nrm[i * 3 + 1] = ny; nrm[i * 3 + 2] = nz;
    // rdata (per vertex, read by rock-wear.js): x occlusion 0..1, y curvature (edge) 0..1, z strata coordinate, w crack 0..1
    rd[i * 4] = Math.min(1, Math.max(0, occ * 1.7 - 0.08));
    rd[i * 4 + 1] = Math.min(1, Math.max(0, (lap - 5) / 22));
    rd[i * 4 + 2] = strata;
    rd[i * 4 + 3] = crack;
    rMax = Math.max(rMax, r); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  const lods = levels.map(l => { const idx = ico.levels[l]; return V > 65535 ? idx.slice() : Uint16Array.from(idx); });
  // geomorph targets: a vertex that appears at level k starts at the midpoint of the edge it splits, which is exactly where
  // it lies on the level k-1 surface; w = that level. A LOD mesh slides its own new vertices between the two.
  const morph = new Float32Array(V * 4);
  for (let i = 0; i < V; i++) {
    const [a, b, lev] = ico.par[i];
    // rmorph (per vertex, read by rock-wear.js): xyz rest position on the coarser LOD (unit space), w lod level it appears at
    if (a < 0) morph.set([pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], 0], i * 4);
    else morph.set([(pos[a * 3] + pos[b * 3]) / 2, (pos[a * 3 + 1] + pos[b * 3 + 1]) / 2, (pos[a * 3 + 2] + pos[b * 3 + 2]) / 2, lev], i * 4);
  }
  // a small hull (level-2 vertices) for settling into the ground
  const HN = icoVerts(2), hull = pos.slice(0, HN * 3);
  // a stone's data: pos (P, unit space), nrm (N), rd (rdata), morph (rmorph), lods (index arrays, finest first), levels (icosphere
  // level of each LOD), radius / minY / maxY (unit-space extents), hull (level-2 vertices for settling), ms (build time), verts
  return { kind, seed, pos, nrm, rd, morph, lods, levels, radius: rMax, minY, maxY, hull, ms: performance.now() - t0, verts: V };
}

// ---------------------------------------------------------------- library: variants per kind, nested LODs
export function buildRockLibrary({ kinds = { river: 1, angular: 1, slab: 1, pebble: 1, block: 1 }, variants = 4, seed = 1, knobs = {}, levels = [5, 4, 3, 2] } = {}) {
  const t0 = performance.now(), lib = { kinds: {}, levels, ms: 0, verts: 0 };
  for (const kind of Object.keys(kinds)) {
    if (!ROCK_KINDS[kind]) continue;
    lib.kinds[kind] = [];
    for (let v = 0; v < variants; v++) {
      const d = buildRockData(kind, seed * 1000 + v * 17 + kind.length * 3, knobs[kind] || knobs.all || {}, levels);
      lib.kinds[kind].push(d); lib.verts += d.verts;
    }
  }
  lib.ms = performance.now() - t0;
  return lib;
}

// the same library built on worker threads (one module worker per core, up to 8); resolves to the same shape of object
let pool = null, chain = Promise.resolve();
/* one build at a time on the shared pool */
export function buildRockLibraryAsync(o = {}) { const p = chain.then(() => buildOnPool(o)); chain = p.catch(() => {}); return p; }
async function buildOnPool({ kinds = { river: 1, angular: 1, slab: 1, pebble: 1, block: 1 }, variants = 4, seed = 1, knobs = {}, levels = [5, 4, 3, 2], workers = 0 } = {}) {
  if (typeof Worker === 'undefined') return buildRockLibrary({ kinds, variants, seed, knobs, levels });
  const t0 = performance.now();
  const n = workers || Math.min(8, Math.max(2, (navigator.hardwareConcurrency || 4) - 2));
  if (!pool || pool.length !== n) { pool?.forEach(w => w.terminate()); pool = Array.from({ length: n }, () => new Worker(new URL('./rock-stones-worker.js', import.meta.url), { type: 'module' })); }
  const jobs = [];
  for (const kind of Object.keys(kinds)) if (ROCK_KINDS[kind]) for (let v = 0; v < variants; v++)
    jobs.push({ id: jobs.length, kind, seed: seed * 1000 + v * 17 + kind.length * 3, knobs: knobs[kind] || knobs.all || {}, levels });
  const out = new Array(jobs.length);
  let next = 0;
  await Promise.all(pool.map(w => new Promise((res, rej) => {
    const go = () => { if (next >= jobs.length) { w.onmessage = null; return res(); } w.postMessage(jobs[next++]); };
    w.onmessage = e => { out[e.data.id] = e.data.d; go(); };
    w.onerror = rej;
    go();
  })));
  const lib = { kinds: {}, levels, ms: 0, verts: 0 };
  jobs.forEach((j, i) => { (lib.kinds[j.kind] ||= []).push(out[i]); lib.verts += out[i].verts; });
  lib.ms = performance.now() - t0;
  return lib;
}

// ---------------------------------------------------------------- three geometry helpers
function sharedAttributes(THREE, d) {
  if (!d._attr) d._attr = {
    position: new THREE.BufferAttribute(d.pos, 3), normal: new THREE.BufferAttribute(d.nrm, 3), occlusion: new THREE.BufferAttribute(d.rd, 4), rest: new THREE.BufferAttribute(d.morph, 4),   /* canonical carriers: occlusion = (occlusion, curvature, strata, crack); rest = (rest xyz, lod) */
  };
  return d._attr;
}
function instancedGeometry(THREE, d, lod, capacity) {
  const g = new THREE.InstancedBufferGeometry(), a = sharedAttributes(THREE, d);
  g.setAttribute('position', a.position); g.setAttribute('normal', a.normal); g.setAttribute('occlusion', a.occlusion); g.setAttribute('rest', a.rest);
  g.setIndex(new THREE.BufferAttribute(d.lods[lod], 1));
  for (const n of ['iPos', 'iRot', 'seed', 'groundY']) {
    const at = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, capacity) * 4), 4);
    at.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, at);
  }
  g.instanceCount = 0;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  return g;
}
export function hashSeed(n) { return h3(n | 0, 17, 29, 3); }

// ---------------------------------------------------------------- one close-up stone
export function createRock({ THREE, TSL, kind = 'angular', seed = 1, size = 1, knobs = {}, colours, materials = null, glass = false, ground = null }) {
  const mats = materials || createRockMaterials({ THREE, TSL, colours, knobs });
  const own = !materials;
  let shape = kindShape(kind, knobs), data = null, geo = null;
  const mesh = new THREE.Mesh(undefined, glass ? mats.glass : mats.rock);
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
  const stats = { kind, seed, size, verts: 0, tris: 0, buildMs: 0 };
  // the seed carrier for the one instance: seed, wetness, tint, wear (0.5 the preset's; see rock-wear.js); gr = ground height, slope x, slope z
  let info = [hashSeed(seed), 0.5, hashSeed(seed + 7), 0.5], gr = ground ?? [-1e4, 0, 0];
  function build() {
    const L = Math.min(7, Math.max(3, shape.detail | 0));
    data = buildRockData(kind, seed, shape, [L]);
    geo?.dispose();
    geo = instancedGeometry(THREE, data, 0, 1);
    geo.attributes.iPos.array.set([0, 0, 0, size]); geo.attributes.iRot.array.set([0, 0, 0, 1]);
    geo.attributes.seed.array.set(info); geo.attributes.groundY.array.set([gr[0], gr[1], gr[2], -10]);   /* w < 0: no geomorph */
    geo.instanceCount = 1;
    mesh.geometry = geo;
    Object.assign(stats, { verts: data.verts, tris: data.lods[0].length / 3, buildMs: Math.round(data.ms), radius: data.radius * size, minY: data.minY * size, maxY: data.maxY * size });
  }
  build();
  return {
    mesh, stats, materials: mats, get data() { return data; },
    set(k = {}) {
      let rebuild = false;
      if (k.kind && k.kind !== kind) { kind = k.kind; stats.kind = kind; shape = kindShape(kind, {}); rebuild = true; }
      if (k.seed != null && k.seed !== seed) { seed = k.seed; stats.seed = seed; info[0] = hashSeed(seed); rebuild = true; }
      if (k.size != null && k.size !== size) { size = k.size; stats.size = size; rebuild = true; }
      for (const key of Object.keys(SHAPE_KNOBS)) if (k[key] != null && k[key] !== shape[key]) { shape[key] = k[key]; rebuild = true; }
      if (k.moisture != null) info[1] = k.moisture;
      if (k.wetness != null) info[1] = k.wetness;
      if (k.tint != null) info[2] = k.tint;
      if (k.stoneWear != null) info[3] = k.stoneWear;   /* this stone's own wear (ATTRS wear, 0.5 the preset's); k.wear is the master knob */
      if (k.ground) gr = k.ground;
      if (rebuild) build();
      else { geo.attributes.seed.array.set(info); geo.attributes.seed.needsUpdate = true; geo.attributes.groundY.array.set([gr[0], gr[1], gr[2], -10]); geo.attributes.groundY.needsUpdate = true; }
      if (own) mats.set(k);
    },
    dispose() { geo?.dispose(); if (own) mats.dispose(); },
  };
}

// ---------------------------------------------------------------- quaternion helpers (plain arrays)
export const qMul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const qAxis = (x, y, z, ang) => { const s = Math.sin(ang / 2); return [x * s, y * s, z * s, Math.cos(ang / 2)]; };
function qFromTo(u, v) {   /* unit vectors */
  const d = u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  if (d > 0.99999) return [0, 0, 0, 1];
  const c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], w = 1 + d, l = Math.hypot(c[0], c[1], c[2], w);
  return [c[0] / l, c[1] / l, c[2] / l, w / l];
}
export function qRotate(q, x, y, z) {
  const tx = 2 * (q[1] * z - q[2] * y), ty = 2 * (q[2] * x - q[0] * z), tz = 2 * (q[0] * y - q[1] * x);
  return [x + q[3] * tx + q[1] * tz - q[2] * ty, y + q[3] * ty + q[2] * tx - q[0] * tz, z + q[3] * tz + q[0] * ty - q[1] * tx];
}
export function groundNormal(heightAt, x, z, e = 0.5) {
  const dx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e), dz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
  const l = Math.hypot(dx, 1, dz);
  return { n: [-dx / l, 1 / l, -dz / l], sx: dx, sz: dz };
}

// a row: one placed stone. Orientation = yaw, then tilt toward the ground normal, random tilt and imbrication.
export function makeRow({ kind, variant = 0, x, z, scale, heightAt, R, knobs, flow = null, moisture = 0.5, yaw = null }) {
  const g = groundNormal(heightAt, x, z, Math.max(0.15, scale * 0.4));
  let q = qAxis(0, 1, 0, yaw ?? R() * Math.PI * 2);
  if (flow && knobs.imbricate > 0) {
    // long axis across the flow, leaning upstream (the upstream edge low, the downstream edge raised)
    const fa = Math.atan2(flow[0], flow[1]);
    q = qAxis(0, 1, 0, fa + Math.PI / 2 + (R() - 0.5) * 0.6);
    const ax = [Math.cos(fa), 0, -Math.sin(fa)];
    q = qMul(qAxis(ax[0], 0, ax[2], -knobs.imbricate * Math.PI / 180 * (0.6 + 0.4 * R())), q);
  }
  const rt = knobs.tiltRandom * Math.PI / 180 * R(), ra = R() * Math.PI * 2;
  q = qMul(qAxis(Math.cos(ra), 0, Math.sin(ra), rt), q);
  const up = [0, 1, 0], t = knobs.tiltToGround;
  const tn = [g.n[0] * t, 1 - t + g.n[1] * t, g.n[2] * t], tl = Math.hypot(...tn);
  q = qMul(qFromTo(up, tn.map(v => v / tl)), q);
  const bury = Math.max(0, knobs.bury + (R() - 0.5) * 2 * knobs.buryVar);
  const gy = heightAt(x, z);
  // a row (one placed stone), plain data the host may store, filter or set: kind: name of the stone kind; variant: which shape of that kind (any integer, taken modulo the variants built) x, y, z: P, world m (y is replaced by settleRows); q: orient, quaternion [x, y, z, w]; scale: pscale, m (longest length) bury: share of the stone's height below ground, 0..0.7; wetness 0..1; seed 0..1; tint 0..1 wear: this stone's weathering 0..1 (0.5 = the preset's; the shader doubles it); groundY: height of the ground at the centre, m; sx, sz: ground slope later fields: height, foot (settleRows: m), lod (createRockField.update: LOD drawn, -1 = culled), gravel, fixed (see ATTRIBUTES.md)
  return { kind, variant, x, y: gy, z, q, scale, bury, wetness: moisture, seed: R(), tint: R(), wear: 0.5, groundY: gy, sx: g.sx, sz: g.sz };
}

// ---------------------------------------------------------------- scatter
// region: { x0, z0, x1, z1 } or { cx, cz, radius }, plus heightAt(x, z), and optional
//   density(x, z) -> 0..1, flow(x, z) -> [dx, dz] (river direction), moisture(x, z) -> 0..1, sizeAt(x, z) -> size multiplier,
//   kinds { river: w, angular: w, ... } (weights), avoid [{ x, z, r }]
export function scatterRows(region, knobs = {}, seed = 1) {
  const K = { ...defaultsOf(SCATTER_KNOBS), ...knobs };
  const R = rng(seed * 4099 + 7);
  const kinds = Object.entries(region.kinds || { angular: 1 }).filter(([k, w]) => w > 0 && ROCK_KINDS[k]);
  const wSum = kinds.reduce((s, [, w]) => s + w, 0);
  const pickKind = () => { let r = R() * wSum; for (const [k, w] of kinds) { if ((r -= w) <= 0) return k; } return kinds[kinds.length - 1][0]; };
  const rect = region.radius == null;
  const sample = () => rect ? [region.x0 + R() * (region.x1 - region.x0), region.z0 + R() * (region.z1 - region.z0)]
    : (() => { const a = R() * Math.PI * 2, r = Math.sqrt(R()) * region.radius; return [region.cx + Math.cos(a) * r, region.cz + Math.sin(a) * r]; })();
  const inside = (x, z) => rect ? x >= region.x0 && x <= region.x1 && z >= region.z0 && z <= region.z1 : Math.hypot(x - region.cx, z - region.cz) <= region.radius;
  const centres = [];
  const nC = Math.max(1, Math.round(K.count * K.clusters / 10));
  for (let i = 0; i < nC * 4 && centres.length < nC; i++) { const [x, z] = sample(); if (!region.density || R() < region.density(x, z)) centres.push([x, z]); }
  const cell = 0.5, grid = new Map(), rows = [];
  const key = (i, j) => i * 73856093 ^ j * 19349663;
  const fits = (x, z, r) => {
    if (K.spacing <= 0) return true;
    const ci = Math.floor(x / cell), cj = Math.floor(z / cell), reach = Math.ceil((r * 2 + 3) / cell);
    for (let i = ci - reach; i <= ci + reach; i++) for (let j = cj - reach; j <= cj + reach; j++) {
      const b = grid.get(key(i, j)); if (!b) continue;
      for (const o of b) { const dd = Math.hypot(o[0] - x, o[1] - z); if (dd < (o[2] + r) * K.spacing) return false; }
    }
    return true;
  };
  const add = (x, z, r) => { const k2 = key(Math.floor(x / cell), Math.floor(z / cell)); (grid.get(k2) || grid.set(k2, []).get(k2)).push([x, z, r]); };
  for (const a of region.avoid || []) add(a.x, a.z, a.r);
  const tries = K.count * 3;
  for (let t = 0; t < tries && rows.length < K.count; t++) {
    let x, z;
    if (centres.length && R() < K.clusters) {
      const c = centres[(R() * centres.length) | 0], a = R() * Math.PI * 2, r = K.clusterSize * Math.sqrt(-2 * Math.log(Math.max(1e-6, R()))) * 0.5;
      x = c[0] + Math.cos(a) * r; z = c[1] + Math.sin(a) * r;
      if (!inside(x, z)) continue;
    } else [x, z] = sample();
    const dens = region.density ? region.density(x, z) : 1;
    if (R() > dens) continue;
    const kind = pickKind();
    const u = Math.pow(R(), K.sizeSkew);
    let size = K.sizeMin * Math.pow(K.sizeMax / K.sizeMin, u) * ROCK_KINDS[kind].sizeScale * (region.sizeAt ? region.sizeAt(x, z) : 1);
    size = Math.max(0.015, size);
    const fr = size * 0.5 * 0.85;
    if (!fits(x, z, fr)) continue;
    add(x, z, fr);
    rows.push(makeRow({ kind, variant: (R() * 1e6) | 0, x, z, scale: size, heightAt: region.heightAt, R, knobs: K,
      flow: region.flow ? region.flow(x, z) : null, moisture: region.moisture ? region.moisture(x, z) : 0.5 }));
  }
  return rows;
}
export const scatterRocks = scatterRows;

// sink every row into the ground using its own shape: the lowest point of the rotated hull goes `bury` x height below the
// lowest ground under its footprint, so no edge floats on a slope. Also records the footprint radius for the skirt.
export function settleRows(rows, library, heightAt) {
  for (const r of rows) {
    if (r.fixed) continue;
    const vs = library.kinds[r.kind]; if (!vs) continue;
    const d = vs[r.variant % vs.length];
    const H = d.hull, s = r.scale;
    let minY = 1e9, maxY = -1e9, foot = 0;
    for (let i = 0; i < H.length; i += 3) {
      const p = qRotate(r.q, H[i] * s, H[i + 1] * s, H[i + 2] * s);
      if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1];
    }
    const h = maxY - minY, cut = minY + h * Math.max(r.bury, 0.08);
    let gMin = heightAt(r.x, r.z);
    for (let i = 0; i < H.length; i += 3) {
      const p = qRotate(r.q, H[i] * s, H[i + 1] * s, H[i + 2] * s);
      if (p[1] <= cut + h * 0.12) { foot = Math.max(foot, Math.hypot(p[0], p[2])); gMin = Math.min(gMin, heightAt(r.x + p[0] * 0.8, r.z + p[2] * 0.8)); }
    }
    r.y = gMin - minY - h * r.bury;
    r.height = h; r.foot = Math.max(foot, s * 0.2);   /* height: m, the stone's vertical extent as placed; foot: m, footprint radius at the ground */
  }
  return rows;
}

// ---------------------------------------------------------------- the instanced field
export function createRockField({ THREE, TSL = null, materials, library, rows = [], knobs = {}, heightAt = null, glass = false }) {
  const K = { ...defaultsOf(FIELD_KNOBS), ...defaultsOf(SCATTER_KNOBS), ...knobs };
  const group = new THREE.Group(); group.name = 'rock-field';
  const LODS = library.levels.length;
  let buckets = [], tuftMesh = null;
  const st = { rows: 0, drawn: 0, tris: 0, perLod: new Array(LODS).fill(0), draws: 0, skirts: 0, tufts: 0, updateMs: 0, skirtDrawn: 0, skirtTris: 0, skirtCap: 0, skirtLv: [0, 0, 0] };
  let lastKey = '';
  /* the skirts by the view: rows on the CPU, three rings, one mesh each; capacity follows the count */
  const RING = [[28, 5], [14, 3], [8, 2]], skirtL = [], turnRate = createTurnRate(), grave = createGrave(), skirtCap = (n) => Math.max(32, Math.ceil(n * 1.3 / 32) * 32);
  let skRows = null;
  function skirtMake(e, cap) {
    if (e.m) { const old = e.m; group.remove(old); grave.bury(() => old.geometry.dispose()); }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(e.pos, 3)); g.setIndex(e.idx);
    g.setAttribute('iPos', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4)); g.setAttribute('slope', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
    g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const m = new THREE.Mesh(g, materials.skirt); m.frustumCulled = false; m.receiveShadow = true; m.name = 'rock-skirts'; m.visible = false;
    e.m = m; e.cap = cap; e.low = 0; group.add(m);
  }
  const sSph = new THREE.Sphere();
  function updateSkirts(camera, frustum, cp, pxScale, now) {
    grave.sweep(now); const R = skRows; if (!R || !skirtL.length) return;
    const VW = VIEW_WATER, off = viewWaterOff(), omega = turnRate.update(camera.matrixWorld.elements, now), n = R.n, A = R.A, B = R.B, lv = R.lv, cnt = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      if (off) { lv[i] = 0; cnt[0]++; continue; }
      const x = A[i * 4], y = A[i * 4 + 1], z = A[i * 4 + 2], f = A[i * 4 + 3], d = Math.hypot(x - cp.x, y - cp.y, z - cp.z), rad = f * 2.4 + 1;
      sSph.center.set(x, y, z); sSph.radius = rad + guardRadius(d, omega, VW);
      if (!frustum.intersectsSphere(sSph)) { lv[i] = 255; continue; }
      const px = f * 1.4 / Math.max(0.01, d - rad) * pxScale;
      if (px < 0.5) { lv[i] = 255; continue; }
      const l = px > 22 ? 0 : px > 7 ? 1 : 2; lv[i] = l; cnt[l]++;
    }
    skirtL.forEach((e, l) => {
      if (cnt[l] > e.cap) skirtMake(e, skirtCap(cnt[l]));
      else if (cnt[l] * 4 < e.cap && e.cap > 32) { e.low ||= now; if (now - e.low >= VW.parkMs) skirtMake(e, skirtCap(cnt[l])); } else e.low = 0;
    });
    const at = [0, 0, 0], arr = skirtL.map((e) => [e.m.geometry.attributes.iPos.array, e.m.geometry.attributes.slope.array]);
    for (let i = 0; i < n; i++) { const l = lv[i]; if (l > 2) continue; const k = at[l]++ * 4, a = arr[l]; a[0].set(A.subarray(i * 4, i * 4 + 4), k); a[1].set(B.subarray(i * 4, i * 4 + 4), k); }
    let tris = 0;
    skirtL.forEach((e, l) => {
      const g = e.m.geometry; g.instanceCount = at[l]; e.m.visible = at[l] > 0;
      if (at[l]) { for (const k of ['iPos', 'slope']) { const a = g.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, at[l] * 4); a.needsUpdate = true; } st.draws++; }
      tris += at[l] * e.tris; st.skirtLv[l] = at[l];
    });
    st.skirtDrawn = at[0] + at[1] + at[2]; st.skirtTris = tris; st.skirtCap = skirtL.reduce((s, e) => s + e.cap, 0);
  }

  function build(rs) {
    for (const b of buckets) for (const m of b.meshes) { group.remove(m); m.geometry.dispose(); }
    buckets = [];
    const by = new Map();
    for (const r of (K.skirtsOnly ? [] : rs)) {
      const vs = library.kinds[r.kind]; if (!vs) continue;
      const v = r.variant % vs.length, id = r.kind + ':' + v;
      if (!by.has(id)) by.set(id, { data: vs[v], rows: [] });
      by.get(id).rows.push(r);
    }
    for (const [id, b] of by) {
      b.meshes = [];
      for (let l = 0; l < LODS; l++) {
        const m = new THREE.Mesh(instancedGeometry(THREE, b.data, l, b.rows.length), glass ? materials.glass : materials.rock);
        m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; m.name = id + ':lod' + l; m.visible = false;
        group.add(m); b.meshes.push(m);
      }
      b.tris = b.data.lods.map(ix => ix.length / 3);
      buckets.push(b);
    }
    st.rows = rs.length;
    buildContacts(rs);
    buildCover(rs);
    lastKey = '';
  }

  // soil skirts and tufts: static, one instanced draw each
  function buildContacts(rs) {
    for (const e of skirtL) if (e.m) { group.remove(e.m); e.m.geometry.dispose(); e.m = null; }
    skirtL.length = 0; skRows = null;
    if (tuftMesh) { group.remove(tuftMesh); tuftMesh.geometry.dispose(); }
    tuftMesh = null;
    const sk = rs.filter(r => r.scale >= 0.12 && r.foot && r.groundY > (K.waterLevel ?? -1e9) + 0.05);
    contacts.length = 0;
    for (const r of sk) contacts.push({ x: r.x, z: r.z, r: r.foot * 1.3 });
    if (!sk.length || glass) { st.skirts = st.tufts = 0; return; }
    // the skirts are no longer one whole instanced mesh at ring 28 x 5 whatever the view (Rainforest valley: three skirt meshes, 2.57 M triangles, classed as water). Their rows stay on the CPU (skRows); updateSkirts(camera) writes only the rows inside the widened frustum, each at the ring its screen size asks for (28 x 5, 14 x 3, 8 x 2 = 16 triangles: sdk/src/speed/view-water.js), and the GPU buffers follow the count (grown at once, shrunk after 6 s). ?viewwater=0 = every row at ring 0, as before.
    const sA = new Float32Array(sk.length * 4), sB = new Float32Array(sk.length * 4);
    // slope.w packs wetness (0..1) plus 2 for stones on bare gravel or talus, whose skirt is grit rather than soil and grass
    // sA = (x, ground height, z, footprint radius), sB = (slope x, slope z, seed, wetness + 2 x gravel); see rock-wear.js skirt
    sk.forEach((r, i) => { sA.set([r.x, r.groundY, r.z, r.foot], i * 4); sB.set([r.sx, r.sz, r.seed, Math.min(0.99, r.wetness) + (r.gravel ? 2 : 0)], i * 4); });
    skRows = { n: sk.length, A: sA, B: sB, lv: new Uint8Array(sk.length) };
    RING.forEach(([A, T], l) => {
      const pos = [], idx = [];
      for (let j = 0; j < T; j++) for (let i = 0; i <= A; i++) { const a = i / A * Math.PI * 2; pos.push(Math.cos(a), j / (T - 1), Math.sin(a)); }
      for (let j = 0; j < T - 1; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + 1, c = a + A + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
      const e = { pos, idx, tris: idx.length / 3, cap: 0, low: 0, m: null }; skirtL.push(e); skirtMake(e, 32);
    });
    st.skirts = sk.length; lastKey = '';
    // tufts
    const tA = [], tB = [], R = rng(911);
    if (K.tufts > 0 && heightAt) for (const r of sk) {
      if (r.scale < 0.25 || r.gravel) continue;
      const n = Math.round((3 + R() * 7) * K.tufts);
      for (let i = 0; i < n; i++) {
        const a = R() * Math.PI * 2, d = r.foot * (0.95 + R() * 0.45), x = r.x + Math.cos(a) * d, z = r.z + Math.sin(a) * d;
        const h = Math.min(0.45, Math.max(0.12, r.foot * 0.45)) * (0.6 + R() * 0.8);
        tA.push(x, heightAt(x, z), z, h); tB.push(R() * Math.PI, R(), 0, 0);   /* tA = (P, height), tB = (yaw, seed, -, -) */
      }
    }
    if (tA.length) {
      const q = new THREE.InstancedBufferGeometry();
      q.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0, 0, 0, -0.5, 0, 0, 0.5, 0, 1, -0.5, 0, 1, 0.5], 3));
      q.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0, 0, 1, 1, 1], 2));
      q.setIndex([0, 1, 2, 2, 1, 3, 4, 5, 6, 6, 5, 7]);
      q.setAttribute('iPos', new THREE.InstancedBufferAttribute(new Float32Array(tA), 4)); q.setAttribute('angle', new THREE.InstancedBufferAttribute(new Float32Array(tB), 4));
      q.instanceCount = tA.length / 4; q.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
      tuftMesh = new THREE.Mesh(q, materials.tuft); tuftMesh.frustumCulled = false; tuftMesh.receiveShadow = true; tuftMesh.name = 'rock-tufts';
      group.add(tuftMesh);
    }
    st.tufts = tA.length / 4;
  }

  const frustum = new THREE.Frustum(), m4 = new THREE.Matrix4(), sph = new THREE.Sphere();
  function update(camera, force = false) {
    const key = camera.matrixWorld.elements.join() + camera.projectionMatrix.elements[0] + K.lodBias + K.cullPx + group.visible;
    if (!force && key === lastKey && !skirtL.some((e) => e.low && performance.now() - e.low >= VIEW_WATER.parkMs)) return false;
    lastKey = key;
    const t0 = performance.now();
    m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(m4, THREE.WebGPUCoordinateSystem, revOf(camera));
    const pxScale = (camera.view?.fullHeight || innerHeight) / (2 * Math.tan(camera.fov * Math.PI / 360)) * K.lodBias;
    if (cover) cover.pxScale.value = pxScale;
    const cp = camera.position, th = [110, 34, 10];
    st.drawn = 0; st.tris = 0; st.perLod.fill(0); st.draws = 0;
    for (const b of buckets) {
      const counts = new Array(LODS).fill(0), arrs = b.meshes.map(m => [m.geometry.attributes.iPos.array, m.geometry.attributes.iRot.array, m.geometry.attributes.seed.array, m.geometry.attributes.groundY.array]);
      for (const r of b.rows) {
        const rad = r.scale * b.data.radius;
        sph.center.set(r.x, r.y, r.z); sph.radius = rad + 2;   /* margin: stones just outside still cast shadows in */
        r.lod = -1;   /* row.lod: LOD drawn this frame (0 = finest), -1 = culled */
        if (!frustum.intersectsSphere(sph)) continue;
        const dist = Math.max(0.01, Math.hypot(r.x - cp.x, r.y - cp.y, r.z - cp.z) - rad);
        const px = rad / dist * pxScale;
        if (px < K.cullPx) continue;
        const l = Math.min(LODS - 1, px > th[0] ? 0 : px > th[1] ? 1 : px > th[2] ? 2 : 3);
        // geomorph: 0 at this LOD's coarse end (identical to the next LOD), 1 once 60 % past it; no pop at either switch
        const mo = l < LODS - 1 ? Math.min(1, Math.max(0, (px - th[l]) / (th[l] * 0.6))) : 1;
        const i = counts[l]++, a = arrs[l]; r.lod = l;
        a[0].set([r.x, r.y, r.z, r.scale], i * 4); a[1].set(r.q, i * 4);
        // iPos = (P, pscale), iRot = orient, seed = (seed, wetness, tint, wear), groundY = (ground height, slope x, slope z, lod + morph)
        a[2].set([r.seed, r.wetness, r.tint, (r.wear ?? 0.5) * 2], i * 4); a[3].set([r.groundY, r.sx, r.sz, library.levels[l] + 0.001 + mo * 0.99], i * 4);
      }
      b.meshes.forEach((m, l) => {
        const g = m.geometry, n = counts[l];
        g.instanceCount = n; m.visible = n > 0;
        if (n) { for (const at of ['iPos', 'iRot', 'seed', 'groundY']) { const A = g.attributes[at]; A.clearUpdateRanges(); A.addUpdateRange(0, n * 4); A.needsUpdate = true; } st.draws++; }
        st.drawn += n; st.perLod[l] += n; st.tris += n * b.tris[l];
      });
    }
    updateSkirts(camera, frustum, cp, pxScale, t0);
    st.updateMs = performance.now() - t0;
    return true;
  }

  // ---- far stones become ground colour: a coverage map of the field (stone area, mean radius, mean tint per texel).
  // groundNode(colour) blends the host terrain toward the stones' tone exactly as they shrink below a few pixels.
  let cover = null;
  function buildCover(rs) {
    if (!TSL || !rs.length || K.skirtsOnly) return;
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (const r of rs) { x0 = Math.min(x0, r.x); z0 = Math.min(z0, r.z); x1 = Math.max(x1, r.x); z1 = Math.max(z1, r.z); }
    x0 -= 4; z0 -= 4; x1 += 4; z1 += 4;
    const cell = Math.max(0.5, Math.max(x1 - x0, z1 - z0) / 1024), W = Math.ceil((x1 - x0) / cell), H = Math.ceil((z1 - z0) / cell);
    const acc = new Float32Array(W * H * 4);
    for (const r of rs) {
      const rr = Math.max(r.foot || r.scale * 0.4, 0.02), area = Math.PI * rr * rr * 0.85;
      const reach = Math.ceil(rr / cell), ci = Math.floor((r.x - x0) / cell), cj = Math.floor((r.z - z0) / cell);
      let wsum = 0; const ws = [];
      for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) { const w = Math.max(0, 1 - Math.hypot(i, j) * cell / (rr + cell)); if (w > 0) { ws.push([i, j, w]); wsum += w; } }
      for (const [i, j, w] of ws) {
        const ii = ci + i, jj = cj + j; if (ii < 0 || jj < 0 || ii >= W || jj >= H) continue;
        const a = area * w / wsum / (cell * cell), k = (jj * W + ii) * 4;
        // coverage texel: r = stone area fraction 0..1, g = mean stone radius m, b = mean seed 0..1, a = gravel share 0..1
        acc[k] += a; acc[k + 1] += a * r.scale * 0.5; acc[k + 2] += a * r.seed; acc[k + 3] += a * (r.gravel ? 1 : 0);
      }
    }
    for (let k = 0; k < W * H * 4; k += 4) { const a = acc[k]; if (a > 0) { acc[k + 1] /= a; acc[k + 2] /= a; acc[k + 3] /= a; acc[k] = Math.min(1, a); } }
    // half floats: 32-bit float textures are not filterable on every WebGPU device
    const half = new Uint16Array(acc.length); for (let k = 0; k < acc.length; k++) half[k] = THREE.DataUtils.toHalfFloat(acc[k]);
    const tex = new THREE.DataTexture(half, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
    tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
    if (cover) { cover.tex.dispose(); cover.texNode.value = tex; cover.tex = tex; cover.box.value.set(x0, z0, x1 - x0, z1 - z0); return; }
    const { texture, uniform, vec2, vec3, positionWorld, cameraPosition, length, mix, smoothstep, saturate, float } = TSL;
    const box = uniform(new THREE.Vector4(x0, z0, x1 - x0, z1 - z0));
    cover = { tex, box, pxScale: uniform(1000), texNode: null };
    cover.sample = () => {
      const uv = positionWorld.xz.sub(box.xy).div(box.zw);
      const t = texture(tex, uv); cover.texNode = t;
      const inside = uv.x.greaterThan(0).and(uv.x.lessThan(1)).and(uv.y.greaterThan(0)).and(uv.y.lessThan(1));
      return { t, inside };
    };
  }
  function groundNode(base) {
    if (!cover) return base;
    const { mix, smoothstep, saturate, length, cameraPosition, positionWorld, select, float } = TSL;
    const C = materials.colours, U = materials.uniforms;
    const { t, inside } = cover.sample();
    const px = t.y.div(length(cameraPosition.sub(positionWorld)).max(0.1)).mul(cover.pxScale);
    const fade = smoothstep(1.0, 5.0, px).oneMinus();   /* stones under ~5 px radius hand over to colour */
    const tone = mix(C.mid, C.accent, U.accentShare).mul(t.z.sub(0.5).mul(U.tintVar).add(0.82));
    const stone = mix(tone, mix(C.dust, C.mid, 0.5).mul(0.85), t.w.mul(0.5));
    return mix(base, stone, select(inside, saturate(t.x).mul(fade).mul(0.9), float(0)));
  }

  const contacts = [];
  build(rows);
  return {
    group, update, contacts, knobs: K, groundNode,
    setRows(rs) { build(rs); },
    set(k = {}) { Object.assign(K, k); lastKey = ''; },
    get stats() { return { ...st, perLod: [...st.perLod], buckets: buckets.length, tufts: st.tufts }; },
    dispose() { build([]); tuftMesh?.geometry.dispose(); },
  };
}
