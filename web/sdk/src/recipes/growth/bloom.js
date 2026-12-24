// Bloom: animated growth around any object. Vines find their way over the surface, then leaves unfurl, buds form and flowers open along them in a wave from the root outward, gathering into bouquets where stems meet. const h = bloomOver(meshes, { mix: 'garden' }, { THREE, TSL, renderer, wind, colliders, camera, tier, seed, starts: [[x, y, z]], items, where }); scene.add(h.group); await h.ready; each frame: wind.tick(dt); h.update(camera, now) (or growOver(meshes, 'bloom', params, opts): the same growth through the growth registry) h.grow(true) starts it, h.seek(seconds) shows any moment, h.regrow({ seed, starts }) grows a new edition How it grows (CPU, once, in slices of a few ms so the page keeps drawing): surface growth/filament-surface.js (the Filament wrap's): every mesh welded into one set of triangles; an assembly of many small parts becomes one smooth shell points an even scatter over the surface (area-weighted, seeded per object, thinned to a minimum spacing), each joined to its neighbours along the surface, never across a thin gap paths shortest-path growth (Houdini's find-shortest-path method): a Dijkstra front from the roots over the point graph. A step costs less along a twining helix round the object, upward, and in creases, plus a slow meander. Many targets traced back to their root share the trunk near it, so the network branches by itself, and a stem's thickness follows the pipe model (its area grows with the targets it feeds) roots opts.starts, else by rule: the foot of each standing assembly, spread round it, and its deepest crease tendrils the Filament surface walker (filament.js makeWalker): at some tips a tendril walks on along the surface with a tightening turn, then lifts off into a corkscrew blooms bouquet clusters where stems meet (focal roses or peonies, fillers, buds, a ruff of leaves, wisteria cascading from the sides), singles and buds along the stems: the botany heads (blooms.js), facing out from the surface. Every site is its own small model, so it rises out of the stem and opens at its own moment How it is drawn: stems are one tube mesh (the growth front runs out along every path, the tip tapers to a point and nods, stems thicken and turn woody as they age); leaves are one instanced mesh (each unrolls and unfolds from a bud, back-lit); flowers use the botany petal shader, one draw per site. Every time is an arrival time computed once: root first, staggered, eased out, nothing pops in. Nothing sways at its base: a flower or a leaf moves only by its distance from the stem it grows on. Every random choice is a hash of the seed and an object id: the same meshes and seed always grow the same bloom (editions).
import { mulberry, hashSeed, clamp } from '../util.js';
import { validateParams } from './kit.js';
import { buildSurface, slicer } from './filament-surface.js';
import { makeWalker, triAdjacency } from './filament.js';
import { createBotany, BLOOMS } from '../botany/index.js';
import { HEADS, KIT } from '../botany/blooms.js';
import { modelBuffers, instancedGeometry, writeInstances } from '../botany/geometry.js';
import { createThreads } from '../botany/threads.js';
import { KIND } from '../botany/petals.js';
import { noise3 as noise3S } from '../../attrs/noise.js';

const TAU = Math.PI * 2, GOLDEN = 2.399963229728653, UP = [0, 1, 0];
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]), nrm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const perp = (u) => nrm(Math.abs(u[1]) < 0.9 ? cross(u, UP) : cross(u, [1, 0, 0]));
const rotAbout = (v, k, a) => { const c = Math.cos(a), s = Math.sin(a), d = dot(k, v) * (1 - c), x = cross(k, v); return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d]; };
const hash3 = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** smooth value noise in 0..1 */
function vnoise(x, y, z) { return noise3S(x, y, z, hash3); }

// ------------------------------------------------------------------------------------------------ flowers, dials, presets, tiers
/** the flowers of a bloom: focal heads (the big ones at the heart of a cluster), fillers round them, singles along the stems, the cascade from the sides. Heads with a stalk of their own
 *  (spikes, bells, umbels) are left out: a bloom's pedicels are short. */
export const BLOOM_MIXES = {
  garden:   { label: 'Garden', focal: { rose: 3, peony: 2, 'rose-blush': 1.2 }, filler: { 'cosmos-blush': 2, daisy: 1.2, cosmos: 1, 'cosmos-white': 0.8 }, single: { clematis: 1, 'cosmos-white': 1, daisy: 0.6 }, cascade: 'wisteria', leaves: { heart: 0.5, broad: 0.5 }, tiny: [['forget-me-not', '#86aef0'], ['daisy-far', '#fbfbf5'], ['cosmos-far', '#f2bfd2']] },
  romantic: { label: 'Romantic', focal: { 'rose-blush': 3, 'peony-blush': 2.2, 'rose-white': 1 }, filler: { 'cosmos-white': 2, 'cosmos-blush': 2, daisy: 0.6 }, single: { 'cosmos-blush': 1, 'rose-white': 0.4 }, cascade: 'wisteria', leaves: { broad: 0.7, heart: 0.3 }, tiny: [['gypsophila', '#f6f4ee'], ['cosmos-far', '#f4c8d8'], ['daisy-far', '#fffaf2']] },
  wild:     { label: 'Wild', focal: { poppy: 2.2, cosmos: 1.2, gerbera: 0.8 }, filler: { daisy: 2, cornflower: 1.8, buttercup: 1.4 }, single: { daisy: 1, cornflower: 1, buttercup: 0.8 }, cascade: null, leaves: { lance: 0.7, strap: 0.3 }, tiny: [['daisy-far', '#fbfbf5'], ['forget-me-not', '#6aa6ec'], ['cornflower-far', '#4a68e8']] },
  spring:   { label: 'Spring', focal: { 'tulip-white': 1.5, tulip: 1, peony: 1 }, filler: { buttercup: 1.4, daisy: 1.2, 'cosmos-white': 1, muscari: 1.4 }, single: { buttercup: 1, clematis: 0.6, muscari: 0.8 }, cascade: 'wisteria', leaves: { strap: 0.6, lance: 0.4 }, tiny: [['forget-me-not', '#6aa6ec'], ['daisy-far', '#fffbe8']] },
  white:    { label: 'White', focal: { 'rose-white': 3, 'peony-blush': 1 }, filler: { 'cosmos-white': 2, daisy: 1.2 }, single: { 'cosmos-white': 1, 'rose-white': 0.3 }, cascade: 'wisteria', leaves: { heart: 0.5, broad: 0.5 }, tiny: [['gypsophila', '#f6f4ee'], ['daisy-far', '#fbfbf5']] },
  violet:   { label: 'Violet', focal: { lily: 2, clematis: 1.5, radiosa: 0.6 }, filler: { cornflower: 1.4, 'cosmos-blush': 0.8, muscari: 1 }, single: { clematis: 1, muscari: 0.6 }, cascade: 'wisteria', leaves: { heart: 0.6, lance: 0.4 }, tiny: [['forget-me-not', '#9a86ec'], ['lavender', '#9a7ad8'], ['cosmos-far', '#d8a8f0']] },
};
export const bloomSchema = {
  mix:        { type: 'string', enum: Object.keys(BLOOM_MIXES), default: 'garden', desc: 'the flowers: focal heads, fillers, singles and the cascade', group: 'flowers' },
  vines:      { type: 'number', default: 1, min: 0.2, max: 3, desc: 'how many vines start (x the rule)', group: 'shape', vary: 0.3 },
  reach:      { type: 'number', default: 1, min: 0.2, max: 2, desc: 'how far the vines travel (x the object\'s size)', group: 'shape', vary: 0.2 },
  density:    { type: 'number', default: 1, min: 0.2, max: 3, desc: 'how many paths: a denser, more branched network', group: 'shape', vary: 0.3 },
  wrap:       { type: 'number', default: 0.8, min: 0, max: 1.5, desc: 'how much the vines twine round the object', group: 'shape', vary: 0.3 },
  climb:      { type: 'number', default: 0.55, min: 0, max: 1, desc: 'how strongly they climb', group: 'shape' },
  crease:     { type: 'number', default: 0.5, min: 0, max: 1, desc: 'how much they follow creases', group: 'shape' },
  wander:     { type: 'number', default: 0.6, min: 0, max: 1.5, desc: 'slow meander', group: 'shape', vary: 0.3 },
  thickness:  { type: 'number', default: 1, min: 0.3, max: 3, desc: 'stem thickness', group: 'shape' },
  lift:       { type: 'number', default: 0.6, min: 0, max: 2, desc: 'how far the stems arch off the surface', group: 'shape' },
  tendrils:   { type: 'number', default: 0.5, min: 0, max: 1, desc: 'share of tips that end in a curling tendril', group: 'shape' },
  leaves:     { type: 'number', default: 1, min: 0, max: 2.5, desc: 'leaves along the stems', group: 'leaves', vary: 0.2 },
  leafSize:   { type: 'number', default: 1, min: 0.4, max: 2.5, desc: 'leaf size', group: 'leaves' },
  flowers:    { type: 'number', default: 1, min: 0, max: 2.5, desc: 'flowers along the stems', group: 'flowers', vary: 0.2 },
  clusters:   { type: 'number', default: 1, min: 0, max: 2.5, desc: 'bouquet clusters where stems meet', group: 'flowers', vary: 0.2 },
  cascade:    { type: 'number', default: 0.5, min: 0, max: 1, desc: 'wisteria cascading from the sides', group: 'flowers' },
  bloomSize:  { type: 'number', default: 1, min: 0.3, max: 3, desc: 'flower size (x real size, scaled to the object)', group: 'flowers' },
  stem:       { type: 'color', default: '#5d7b33', desc: 'young stem', group: 'colour' },
  wood:       { type: 'color', default: '#4d3b29', desc: 'old stem', group: 'colour' },
  leaf:       { type: 'color', default: '#355f25', desc: 'leaf', group: 'colour' },
  leaf2:      { type: 'color', default: '#8db04a', desc: 'young leaf', group: 'colour' },
  tint:       { type: 'color', default: '#ffffff', desc: 'a tint over every petal (with tintAmount)', group: 'colour' },
  tintAmount: { type: 'number', default: 0, min: 0, max: 1, desc: 'how much of the tint', group: 'colour' },
  seconds:    { type: 'number', default: 16, min: 4, max: 60, unit: 's', desc: 'how long the vines take to grow', group: 'motion' },
  openSeconds:{ type: 'number', default: 5, min: 1.5, max: 12, unit: 's', desc: 'how long a flower takes to rise and open', group: 'motion' },
  stagger:    { type: 'number', default: 0.6, min: 0, max: 1, desc: 'how far apart the vines start', group: 'motion' },
  sway:       { type: 'number', default: 1, min: 0, max: 2, desc: 'wind in the leaves and flowers', group: 'motion' },
  clear:      { type: 'array', default: [], desc: 'regions kept clear (a face, a sign): [[x, y, z, radius], ...] in scene units; vines go round them, no flowers in them', group: 'shape' },
  edition:    { type: 'integer', default: 0, min: 0, max: 999999, desc: 'the edition: a seed of its own (0 = the Lens\'s seed); the same edition always grows the same way', group: 'shape' },
  shadows:    { type: 'boolean', default: true, desc: 'stems, leaves and flowers cast shadows (never on the phone tier)', group: 'look' },
};
export const bloomPresets = {
  bloom:    {},
  garden:   {},
  romantic: { mix: 'romantic', leaf: '#3a6230', leaf2: '#9cbb5c', cascade: 0.6 },
  wild:     { mix: 'wild', cascade: 0, wrap: 0.5, tendrils: 0.8, wander: 0.9, leaf2: '#a2b84c' },
  spring:   { mix: 'spring', leaf2: '#a6cc58', stem: '#6c8f38' },
  white:    { mix: 'white', leaf: '#2c5126', leaf2: '#7fa246' },
  violet:   { mix: 'violet', cascade: 0.8 },
  lush:     { density: 1.7, leaves: 1.6, flowers: 1.5, clusters: 1.5 },
  sparse:   { density: 0.6, leaves: 0.7, flowers: 0.6, clusters: 0.7, tendrils: 0.8 },
};
/** budgets per device tier: surface points, path targets, tube sides, resample step (x the point spacing), leaves, flower sites, petal quality */
export const BLOOM_TIERS = {
  phone:   { points: 6000, targets: 110, sides: 4, ds: 1.1, leaves: 900, sites: 10, q: 0.55, tiny: 50 },
  desktop: { points: 20000, targets: 260, sides: 6, ds: 0.75, leaves: 3200, sites: 30, q: 1, tiny: 170 },
  high:    { points: 30000, targets: 380, sides: 7, ds: 0.65, leaves: 5200, sites: 44, q: 1.2, tiny: 260 },
};
/** Bloom's leaf outlines (one shader, chosen per leaf): heart-ovate, lance, strap (parallel veins), broad; and how long each is against the mix's leaf size */
export const LEAF_SHAPES = ['heart', 'lance', 'strap', 'broad'];
const LEAF_LEN = [1, 1.25, 1.7, 0.95];
const pickW = (rng, m) => { const k = Object.keys(m ?? {}).filter((n) => BLOOMS[n]), t = k.reduce((a, n) => a + m[n], 0); if (!k.length) return null; let a = rng() * t; for (const n of k) { a -= m[n]; if (a < 0) return n; } return k[k.length - 1]; };

// ------------------------------------------------------------------------------------------------ the plan (CPU): points, paths, branches, leaves, tendrils, flower sites, arrival times
/**
 * bloomPlan(S, P, tier, seed, o) -> { branches, leaves, sites, roots, h, scale, tEnd, stats }.  S = buildSurface(...); o = { starts, roles (Map item id -> role), where(p, n) -> 0..1, scale (m), slice }
 * Pure JS (no three.js); the same surface, dials and seed always give the same plan.
 */
export async function bloomPlan(S, P, tierName = 'desktop', seed = 1, o = {}) {
  const slice = o.slice ?? slicer(6), T = BLOOM_TIERS[tierName] ?? BLOOM_TIERS.desktop, t0 = now(), objs = S.objects, rng = mulberry(hashSeed('bloom', seed)), stats = {};
  const clr = (Array.isArray(P.clear) ? P.clear : []).filter((c) => Array.isArray(c) && c.length >= 4 && c.every(Number.isFinite) && c[3] > 0);
  const clearW = (p) => { let m = 0; for (const c of clr) { const d = Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]); m = Math.max(m, 1 - ss(c[3] * 0.65, c[3], d)); } return 1 - 0.92 * m; };
  const where = (p, n) => (o.where ? o.where(p, n) : 1) * (clr.length ? clearW(p) : 1);
  // ---- which objects grow: not the ground
  const roleOf = (ob) => (o.roles ? o.roles.get(String(ob.id).replace(/^cluster:/, '').replace(/#\d+$/, '').replace(/@[^@]*$/, '')) ?? null : null);
  let growing = objs.map((ob) => { const r = roleOf(ob); if (r === 'ground' || r === 'sky' || r === 'water') return false; return !ob.ground; });
  if (!growing.some(Boolean)) growing = objs.map(() => true);
  const sizes = objs.filter((_, i) => growing[i]).map((ob) => ob.size).sort((a, b) => a - b), ref = Math.max(1e-3, sizes[sizes.length >> 1] ?? 1);
  // ---- assemblies: growing objects whose boxes touch stand together (a head on its plinth): roots go to the foot of each assembly, the reach is its size
  const gi = objs.map((_, i) => i).filter((i) => growing[i]), par0 = new Map(gi.map((i) => [i, i])), fnd = (i) => { while (par0.get(i) !== i) { par0.set(i, par0.get(par0.get(i))); i = par0.get(i); } return i; }, gap = 0.02 * ref;
  { const order = gi.slice().sort((a, b) => objs[a].min[0] - objs[b].min[0]), active = [];
    for (const i of order) { const A = objs[i]; for (let q = active.length - 1; q >= 0; q--) if (objs[active[q]].max[0] < A.min[0] - gap) active.splice(q, 1);
      for (const j of active) { const B = objs[j]; if (A.min[1] <= B.max[1] + gap && B.min[1] <= A.max[1] + gap && A.min[2] <= B.max[2] + gap && B.min[2] <= A.max[2] + gap) { const ra = fnd(i), rb = fnd(j); if (ra !== rb) par0.set(ra, rb); } }
      active.push(i); } }
  const asmOf = new Map(), asms = []; for (const i of gi) { const r = fnd(i); let A = asmOf.get(r); if (!A) { A = { id: objs[r].id, objs: [], min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }; asmOf.set(r, A); asms.push(A); } A.objs.push(i); for (let k = 0; k < 3; k++) { A.min[k] = Math.min(A.min[k], objs[i].min[k]); A.max[k] = Math.max(A.max[k], objs[i].max[k]); } }
  for (const A of asms) { A.size = Math.max(A.max[0] - A.min[0], A.max[1] - A.min[1], A.max[2] - A.min[2]); A.c = [(A.min[0] + A.max[0]) / 2, (A.min[2] + A.max[2]) / 2]; }
  asms.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)); const asmIdx = new Int32Array(objs.length).fill(-1); asms.forEach((A, k) => { for (const i of A.objs) asmIdx[i] = k; });
  // sizes in metres a bloom is made at: a bust (0.5 m) gets real roses; a house gets a storybook scale (sizes clamped to what still reads)
  const scale = o.scale ?? clamp(asms.reduce((m, A) => Math.max(m, A.size), 0) * 0.7, 0.05, 40), fs = P.bloomSize * clamp(Math.sqrt(scale / 0.55), 0.45, 3);
  const r0 = clamp(0.0085 * scale, 0.0012, 0.05) * P.thickness, rTip = r0 * 0.2, leafLen = clamp(0.085 * scale, 0.012, 0.3) * P.leafSize;
  // ---- points: an even scatter (dart throwing over an area-weighted sample)
  let area = 0; for (let t = 0; t < S.nt; t++) if (growing[S.triObj[t]]) area += S.area[t];
  let h = Math.min(ref / 60, scale / 55); if (area / (h * h) > T.points) h = Math.sqrt(area / T.points);
  // the sampler caps its density by the area of every surface (a big floor too): scale the cap so the growing objects get their share
  let areaAll = 0; for (let t = 0; t < S.nt; t++) areaAll += S.area[t];
  const gset = new Set(objs.filter((_, i) => growing[i])), Sm = S.sample({ density: 2.6 / (h * h), weight: (c, ob) => (gset.has(ob) ? 1 : 0), seed, salt: 401, cap: Math.ceil(T.points * 3 * Math.max(1, areaAll / Math.max(area, 1e-9))) });
  const ord = Array.from({ length: Sm.count }, (_, i) => i).sort((a, b) => Sm.rnd[a] - Sm.rnd[b]), md = 0.8 * h, md2 = md * md, cellKey = (x, y, z, c) => Math.floor(x / c) + ',' + Math.floor(y / c) + ',' + Math.floor(z / c);
  const grid = new Map(), Xa = [], Na = [], Oa = [], Ta = [];
  for (const i of ord) {
    const x = Sm.pos[i * 3], y = Sm.pos[i * 3 + 1], z = Sm.pos[i * 3 + 2], cx = Math.floor(x / md), cy = Math.floor(y / md), cz = Math.floor(z / md); let ok = true;
    for (let a = -1; a <= 1 && ok; a++) for (let b = -1; b <= 1 && ok; b++) for (let c = -1; c <= 1 && ok; c++) { const l = grid.get((cx + a) + ',' + (cy + b) + ',' + (cz + c)); if (l) for (const q of l) { const dx = Xa[q * 3] - x, dy = Xa[q * 3 + 1] - y, dz = Xa[q * 3 + 2] - z; if (dx * dx + dy * dy + dz * dz < md2) { ok = false; break; } } }
    if (!ok) continue; const k = Xa.length / 3, key = cx + ',' + cy + ',' + cz; let l = grid.get(key); if (!l) grid.set(key, (l = [])); l.push(k);
    Xa.push(x, y, z); Na.push(Sm.nrm[i * 3], Sm.nrm[i * 3 + 1], Sm.nrm[i * 3 + 2]); Oa.push(Sm.obj[i]); Ta.push(Sm.tri[i]);
    if (Xa.length / 3 >= T.points) break; if ((k & 1023) === 0) await slice();
  }
  const n = Xa.length / 3, X = new Float32Array(Xa), N = new Float32Array(Na), OB = Int32Array.from(Oa), TR = Int32Array.from(Ta), px = (i) => [X[i * 3], X[i * 3 + 1], X[i * 3 + 2]], pn = (i) => [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]];
  if (n < 8) throw new Error('bloom: the surface is too small to grow on');
  // ---- the graph: neighbours within 2 spacings, along the surface (not across a thin wall, not between two parallel surfaces)
  const R = 2.05 * h, R2 = R * R, g2 = new Map(); for (let i = 0; i < n; i++) { const k = cellKey(X[i * 3], X[i * 3 + 1], X[i * 3 + 2], R); let l = g2.get(k); if (!l) g2.set(k, (l = [])); l.push(i); }
  const nb = Array.from({ length: n }, () => []);
  for (let i = 0; i < n; i++) {
    const x = X[i * 3], y = X[i * 3 + 1], z = X[i * 3 + 2], cx = Math.floor(x / R), cy = Math.floor(y / R), cz = Math.floor(z / R);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) { const l = g2.get((cx + a) + ',' + (cy + b) + ',' + (cz + c)); if (!l) continue;
      for (const j of l) { if (j <= i) continue; const vx = X[j * 3] - x, vy = X[j * 3 + 1] - y, vz = X[j * 3 + 2] - z, d2 = vx * vx + vy * vy + vz * vz; if (d2 > R2 || d2 < 1e-14) continue; const d = Math.sqrt(d2);
        const nd = N[i * 3] * N[j * 3] + N[i * 3 + 1] * N[j * 3 + 1] + N[i * 3 + 2] * N[j * 3 + 2]; if (nd < -0.25) continue;
        const ai = Math.abs(vx * N[i * 3] + vy * N[i * 3 + 1] + vz * N[i * 3 + 2]) / d, aj = Math.abs(vx * N[j * 3] + vy * N[j * 3 + 1] + vz * N[j * 3 + 2]) / d; if (ai > 0.75 && aj > 0.75) continue;
        nb[i].push(j, d); nb[j].push(i, d); } }
    if ((i & 2047) === 0) await slice();
  }
  const off = new Int32Array(n + 1); for (let i = 0; i < n; i++) { const l = nb[i]; if (l.length > 24) { const pr = []; for (let q = 0; q < l.length; q += 2) pr.push([l[q], l[q + 1]]); pr.sort((a, b) => a[1] - b[1] || a[0] - b[0]); nb[i] = pr.slice(0, 12).flat(); } off[i + 1] = off[i] + nb[i].length / 2; }
  const NB = new Int32Array(off[n]), ND = new Float32Array(off[n]); for (let i = 0; i < n; i++) { const l = nb[i]; for (let q = 0; q < l.length; q += 2) { NB[off[i] + q / 2] = l[q]; ND[off[i] + q / 2] = l[q + 1]; } }
  nb.length = 0; stats.points = n; stats.edges = off[n] / 2; stats.h = +h.toPrecision(3); await slice();
  // ---- curvature per point (> 0 convex, < 0 a crease), smoothed once
  const K0 = new Float32Array(n), KV = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; const c = off[i + 1] - off[i]; for (let e = off[i]; e < off[i + 1]; e++) { const j = NB[e], d = ND[e]; s += ((N[j * 3] - N[i * 3]) * (X[j * 3] - X[i * 3]) + (N[j * 3 + 1] - N[i * 3 + 1]) * (X[j * 3 + 1] - X[i * 3 + 1]) + (N[j * 3 + 2] - N[i * 3 + 2]) * (X[j * 3 + 2] - X[i * 3 + 2])) / (d * d); } K0[i] = c ? s / c : 0; }
  for (let i = 0; i < n; i++) { let s = 0; const c = off[i + 1] - off[i]; for (let e = off[i]; e < off[i + 1]; e++) s += K0[NB[e]]; KV[i] = c ? 0.5 * K0[i] + 0.5 * s / c : K0[i]; }
  const Wp = new Float32Array(n); for (let i = 0; i < n; i++) Wp[i] = clamp(where(px(i), pn(i)), 0, 1);
  // ---- per assembly: the twining axis and hand (most climbers twine one way), the pitch
  const AF = asms.map((A) => { const r = mulberry(hashSeed(A.id, seed * 13 + 5)); return { spin: r() < 0.8 ? 1 : -1, pitch: 0.35 + 0.5 * r(), ph: r() * 40 }; });
  const hf = (i) => { const A = asms[asmIdx[OB[i]]]; return A ? clamp((X[i * 3 + 1] - A.min[1]) / Math.max(A.max[1] - A.min[1], 1e-6), 0, 1) : 0.5; };
  // ---- roots
  const roots = [], rootDelay = [], nearest = (q) => { let b = -1, bd = Infinity; for (let i = 0; i < n; i++) { const dx = X[i * 3] - q[0], dy = X[i * 3 + 1] - q[1], dz = X[i * 3 + 2] - q[2], d = dx * dx + dy * dy + dz * dz; if (d < bd) { bd = d; b = i; } } return b; };
  if (o.starts?.length) { for (const q of o.starts) { const i = nearest(q); if (i >= 0 && !roots.includes(i)) roots.push(i); } }
  else {
    const gy = Math.min(...asms.map((A) => A.min[1]));
    for (let ak = 0; ak < asms.length; ak++) {
      const A = asms[ak], H = Math.max(A.max[1] - A.min[1], 1e-6), ar = mulberry(hashSeed(A.id, seed * 7 + 1)), mine = []; for (let i = 0; i < n; i++) if (asmIdx[OB[i]] === ak) mine.push(i);
      if (!mine.length) continue; const standing = A.min[1] < gy + 0.25 * scale || asms.length === 1, k = clamp(Math.round(P.vines * (1.5 + 2 * Math.sqrt(A.size / scale))), 1, 9);
      const base = mine.filter((i) => X[i * 3 + 1] < A.min[1] + (standing ? 0.1 : 0.5) * H && N[i * 3 + 1] > -0.6), a0 = ar() * TAU, got = [];
      for (let r = 0; r < k && base.length; r++) { const a = a0 + r * TAU / k + (ar() - 0.5) * 0.6; let b = -1, bs = Infinity;
        for (const i of base) { const ang = Math.atan2(X[i * 3 + 2] - A.c[1], X[i * 3] - A.c[0]), da = Math.abs(((ang - a + Math.PI * 3) % TAU) - Math.PI), sc = da + 0.6 * (X[i * 3 + 1] - A.min[1]) / H; if (sc < bs) { bs = sc; b = i; } }
        if (b >= 0 && !got.includes(b)) got.push(b); }
      let crease = -1, cs = -0.06; for (const i of mine) { const c = KV[i] * h, f = hf(i); if (f < 0.45 && Wp[i] > 0.9 && c < cs && got.every((g) => len(sub(px(g), px(i))) > 6 * h)) { cs = c; crease = i; } }
      if (crease >= 0) got.push(crease);
      for (const g of got) roots.push(g);
    }
  }
  if (!roots.length) roots.push(0);
  roots.forEach((_, k) => rootDelay.push(k === 0 ? 0 : (k * 0.55 + rng() * 0.5) * P.stagger * P.seconds * 0.07));
  stats.roots = roots.length;
  // ---- shortest paths from every root: the cost of a step is lower along the twining helix, upward, in a crease, and where the slow meander field is low
  const dist = new Float64Array(n).fill(Infinity), par = new Int32Array(n).fill(-1), rootOf = new Int32Array(n).fill(-1);
  const reach = roots.map((ri) => { const A = asms[asmIdx[OB[ri]]]; return (A ? A.size : ref) * 2.2 * P.reach + 6 * h; });
  const wl = 1 / (6 * h), hK = new Float64Array(n * 2 + 16), hV = new Int32Array(n * 2 + 16); let hs = 0;
  const push = (k, v) => { let i = hs++; while (i > 0) { const p = (i - 1) >> 1; if (hK[p] <= k) break; hK[i] = hK[p]; hV[i] = hV[p]; i = p; } hK[i] = k; hV[i] = v; };
  const pop = () => { const v = hV[0], k = hK[--hs], vv = hV[hs]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= hs) break; if (c + 1 < hs && hK[c + 1] < hK[c]) c++; if (hK[c] >= k) break; hK[i] = hK[c]; hV[i] = hV[c]; i = c; } hK[i] = k; hV[i] = vv; return v; };
  function stepCost(i, j, d) {
    const mx = (X[i * 3] + X[j * 3]) / 2, my = (X[i * 3 + 1] + X[j * 3 + 1]) / 2, mz = (X[i * 3 + 2] + X[j * 3 + 2]) / 2, ex = (X[j * 3] - X[i * 3]) / d, ey = (X[j * 3 + 1] - X[i * 3 + 1]) / d, ez = (X[j * 3 + 2] - X[i * 3 + 2]) / d;
    const ak = asmIdx[OB[i]], A = asms[ak] ?? asms[0], F = AF[ak] ?? AF[0], rx = mx - A.c[0], rz = mz - A.c[1], rl = Math.hypot(rx, rz) || 1, pitch = F.pitch * (0.6 + 0.8 * vnoise(mx * wl * 0.5 + F.ph, my * wl * 0.5, mz * wl * 0.5));
    let hx = (-rz / rl) * F.spin, hy = pitch, hz = (rx / rl) * F.spin; const nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2], hn = hx * nx + hy * ny + hz * nz; hx -= nx * hn; hy -= ny * hn; hz -= nz * hn;
    const hl = Math.hypot(hx, hy, hz), align = hl > 1e-3 ? Math.abs(ex * hx + ey * hy + ez * hz) / hl : 1;
    const kWrap = 1 + P.wrap * 1.3 * (1 - align), kClimb = 1 - P.climb * 0.42 * ey, kCrease = Math.exp(P.crease * 0.9 * clamp((KV[i] + KV[j]) * 0.5 * h * 3, -1, 1)), kNoise = 0.55 + P.wander * vnoise(mx * wl + 17.3, my * wl + F.ph, mz * wl - 5.1);
    const kAvoid = 1 + 14 * (1 - (Wp[i] + Wp[j]) * 0.5);
    return d * Math.max(0.15, kWrap * kClimb * kCrease * kNoise) * kAvoid;
  }
  roots.forEach((ri, k) => { dist[ri] = 0; rootOf[ri] = k; push(0, ri); });
  for (let it = 0; hs > 0; it++) {
    const i = pop(), di = dist[i], rk = rootOf[i];
    for (let e = off[i]; e < off[i + 1]; e++) { const j = NB[e], nd = di + stepCost(i, j, ND[e]); if (nd < dist[j] && nd <= reach[rk]) { dist[j] = nd; par[j] = i; rootOf[j] = rk; push(nd, j); } }
    if ((it & 4095) === 0) await slice();
  }
  // ---- targets: where the vines go. Up the object and out to its far parts, convex tops a little more, the host's where(p, n) on top; even spacing
  // a slow drift field per seed makes the cover clump (dense here, open there), so every edition has its own composition
  const cands = []; let reached = 0; const dk = 1 / (0.32 * scale), dOff = (seed % 997) * 1.37;
  for (let i = 0; i < n; i++) { if (!Number.isFinite(dist[i])) continue; reached++; if (dist[i] < 3 * h) continue; const f = hf(i), drift = vnoise(X[i * 3] * dk + dOff, X[i * 3 + 1] * dk, X[i * 3 + 2] * dk - dOff);
    const w = (0.3 + 0.7 * Math.pow(f, 1.2)) * (0.65 + 0.35 * (N[i * 3 + 1] * 0.5 + 0.5)) * (1 + 0.5 * clamp(KV[i] * h * 4, 0, 1)) * (0.45 + 0.55 * dist[i] / reach[rootOf[i]]) * Wp[i] * (0.08 + 1.6 * drift * drift);
    if (w > 1e-4) cands.push([Math.pow(hash3(i, seed, 77), 1 / w), i]); }
  cands.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  const nT = Math.min(Math.round(T.targets * Math.min(1.6, P.density)), Math.round(P.density * reached * 0.012) + 4), tgrid = new Map(), tsp = 3 * h, targets = [];
  for (const [, i] of cands) { if (targets.length >= nT) break; const cx = Math.floor(X[i * 3] / tsp), cy = Math.floor(X[i * 3 + 1] / tsp), cz = Math.floor(X[i * 3 + 2] / tsp); let ok = true;
    for (let a = -1; a <= 1 && ok; a++) for (let b = -1; b <= 1 && ok; b++) for (let c = -1; c <= 1 && ok; c++) { const l = tgrid.get((cx + a) + ',' + (cy + b) + ',' + (cz + c)); if (l) for (const q of l) if (len(sub(px(q), px(i))) < tsp) { ok = false; break; } }
    if (!ok) continue; const key = cx + ',' + cy + ',' + cz; let l = tgrid.get(key); if (!l) tgrid.set(key, (l = [])); l.push(i); targets.push(i); }
  const count = new Int32Array(n); for (const tg of targets) { let j = tg, g = 0; while (j >= 0 && g++ < 100000) { count[j]++; j = par[j]; } }
  stats.targets = targets.length; stats.reached = reached; await slice();
  // ---- branches: from each root the main path follows the child that feeds the most targets; every other child starts a branch one order deeper (a fork shares its node)
  const kids = new Map(); for (let i = 0; i < n; i++) if (count[i] && par[i] >= 0) { const p = par[i]; let l = kids.get(p); if (!l) kids.set(p, (l = [])); l.push(i); }
  for (const l of kids.values()) l.sort((a, b) => count[b] - count[a] || a - b);
  const raw = [], queue = []; roots.forEach((ri, k) => { if (count[ri]) queue.push({ start: ri, depth: 0, parent: -1, at: 0, pre: -1, root: k }); });
  for (let qi = 0; qi < queue.length; qi++) {
    const tk = queue[qi], nodes = tk.pre >= 0 ? [tk.pre] : [], bi = raw.length; let cur = tk.start;
    for (let g = 0; g < n; g++) { nodes.push(cur); const l = kids.get(cur); if (!l || !l.length) break; for (let q = 1; q < l.length; q++) queue.push({ start: l[q], depth: tk.depth + 1, parent: bi, at: nodes.length - 1, pre: cur, root: tk.root }); cur = l[0]; }
    raw.push({ nodes, depth: tk.depth, parent: tk.parent, at: tk.at, root: tk.root, rnd: hash3(nodes[0], nodes[nodes.length - 1], seed) });
  }
  const cMax = Math.max(1, ...roots.map((ri) => count[ri]));
  const radAt = (i) => rTip + (r0 - rTip) * Math.sqrt(count[i] / cMax);
  // arrival in path length first (child branches break bud a little after the parent passes; deeper orders grow a little slower), then mapped to seconds with an ease-out
  for (const b of raw) {
    const pb = b.parent >= 0 ? raw[b.parent] : null, v = (1 - 0.09 * Math.min(b.depth, 5)) * (0.88 + 0.24 * b.rnd); b.s = []; b.tr = [];
    let s = pb ? pb.s[b.at] : 0, t = pb ? pb.tr[b.at] + (0.6 + 1.2 * hash3(b.nodes[1] ?? 0, 3, seed)) * 2.5 * h : 0;
    for (let k = 0; k < b.nodes.length; k++) { if (k > 0) { const sg = len(sub(px(b.nodes[k]), px(b.nodes[k - 1]))); s += sg; t += sg / v; } b.s.push(s); b.tr.push(t); }
  }
  let trMax = 1e-6; for (const b of raw) for (const t of b.tr) trMax = Math.max(trMax, t);
  const toSec = (tr, root) => P.seconds * Math.pow(tr / trMax, 1.22) + rootDelay[root];
  // ---- the stems: smoothed, resampled, lifted off the surface by their radius plus a slow arch, never into a corner
  const ds = T.ds * h, branches = [], allPts = []; let tEnd = 0, metres = 0;
  for (const b of raw) {
    if (b.nodes.length < 3 || (b.depth > 0 && b.s[b.s.length - 1] - b.s[0] < 5 * h)) continue;
    const m = b.nodes.length, P0 = b.nodes.map(px), N0 = b.nodes.map(pn), Q = P0.map((p) => p.slice());
    for (let it = 0; it < 5; it++) { const prev = Q.map((p) => p.slice()); for (let k = 1; k < m - 1; k++) for (let c = 0; c < 3; c++) Q[k][c] = prev[k][c] * 0.5 + (prev[k - 1][c] + prev[k + 1][c]) * 0.25; }
    const pts = [], nr = [], rr = [], tt = [], sl = [], ph = b.rnd * TAU;
    for (let k = 0; k < m - 1; k++) {
      const a = Q[k], c = Q[k + 1], am = Q[Math.max(0, k - 1)], cp = Q[Math.min(m - 1, k + 2)], segL = len(sub(c, a)), steps = Math.max(1, Math.ceil(segL / ds));
      for (let q = 0; q < steps; q++) {
        const f = q / steps, f2 = f * f, f3 = f2 * f, cm = [0, 1, 2].map((x) => 0.5 * (2 * a[x] + (-am[x] + c[x]) * f + (2 * am[x] - 5 * a[x] + 4 * c[x] - cp[x]) * f2 + (-am[x] + 3 * a[x] - 3 * c[x] + cp[x]) * f3));
        const nn = nrm(add(mul(N0[k], 1 - f), mul(N0[k + 1], f))), r = radAt(b.nodes[k]) * (1 - f) + radAt(b.nodes[k + 1]) * f, s = b.s[k] * (1 - f) + b.s[k + 1] * f, tr = b.tr[k] * (1 - f) + b.tr[k + 1] * f;
        const lift = r * (1.06 + P.lift * 1.3 * (0.5 + 0.5 * Math.sin(TAU * s / (14 * r0) + ph))); let p = add(cm, mul(nn, lift));
        for (const [X0, n0] of [[P0[k], N0[k]], [P0[k + 1], N0[k + 1]]]) { const dd = dot(sub(p, X0), n0); if (dd < r * 1.04) p = add(p, mul(nn, (r * 1.04 - dd) / Math.max(dot(nn, n0), 0.35))); }
        pts.push(p); nr.push(nn); rr.push(r); tt.push(toSec(tr, b.root)); sl.push(s);
      }
    }
    { const k = m - 1, nn = N0[k], r = radAt(b.nodes[k]); pts.push(add(Q[k], mul(nn, r * 1.06))); nr.push(nn); rr.push(r); tt.push(toSec(b.tr[k], b.root)); sl.push(b.s[k]); }
    const L = pts.length; if (L < 3) continue;
    rr[L - 1] *= 0.15; rr[L - 2] *= 0.5; if (L > 3) rr[L - 3] *= 0.8;
    for (let k = 1; k < L; k++) metres += len(sub(pts[k], pts[k - 1]));
    const br = { pts, nrm: nr, r: rr, t: tt, s: sl, depth: b.depth, root: b.root, kind: 0, rnd: b.rnd, nodes: b.nodes, raw: b, tip: b.nodes[m - 1] };
    b.out = branches.length; branches.push(br); tEnd = Math.max(tEnd, tt[L - 1]); allPts.push(L);
  }
  stats.branches = branches.length; stats.metres = +metres.toFixed(2); await slice();
  // the resampled index where a raw node sits on its branch (the flower sites and the tendrils start from the stem's own centre line)
  const sampleOfNode = (br, node) => { const k = br.nodes.indexOf(node); if (k < 0) return 0; let best = 0, bd = Infinity; const p = px(node); for (let q = 0; q < br.pts.length; q++) { const d = len(sub(br.pts[q], p)); if (d < bd) { bd = d; best = q; } } return best; };
  // ---- tendrils: the Filament surface walker carries on from some tips along the surface with a tightening turn, then the tendril lifts off into a corkscrew
  if (P.tendrils > 0 && S.idx) {
    const adj = await triAdjacency(S, slice), W = makeWalker(S, adj), tips = branches.filter((b) => b.depth >= 1 && hash3(b.tip, 91, seed) < P.tendrils * 0.55 && Wp[b.tip] > 0.85);
    for (const b of tips.slice(0, 160)) {
      const L0 = b.pts.length, tri = TR[b.tip], n0 = [S.FN[tri * 3], S.FN[tri * 3 + 1], S.FN[tri * 3 + 2]], tg = nrm(sub(b.pts[L0 - 1], b.pts[Math.max(0, L0 - 3)])), dn = dot(tg, n0), d0 = nrm(sub(tg, mul(n0, dn)));
      if (!(len(d0) > 0.5)) continue; const st = { t: tri, p: px(b.tip), d: d0 }, rt = mulberry(hashSeed('tendril', b.tip ^ seed)), sign = rt() < 0.5 ? -1 : 1, rT = Math.max(rTip * 0.55, 0.0006 * scale), Lw = (2.5 + 2 * rt()) * h, stp = ds * 0.7;
      const pts = [b.pts[L0 - 1]], nr = [b.nrm[L0 - 1]], rr = [rT], tt = [b.t[L0 - 1]], sl = [b.s[L0 - 1]], vT = Math.max(1e-4, (b.s[L0 - 1] - b.s[0]) / Math.max(0.3, b.t[L0 - 1] - b.t[0])) * 0.7;
      let walked = 0;
      for (let g = 0; g < 80 && walked < Lw; g++) {
        const fn = W.fn(st.t), u = walked / Lw, turn = sign * (0.1 + 1.6 * u * u) * stp / (1.2 * h); st.d = nrm(rotAbout(st.d, fn, turn)); const ddn = dot(st.d, fn); st.d = nrm(sub(st.d, mul(fn, ddn)));
        const res = W.advance(st, stp); walked += stp; const nn = W.normalAt(st.t, st.p); pts.push(add(st.p, mul(nn, rT * 1.5 + 0.25 * h))); nr.push(nn); rr.push(rT); sl.push(sl[sl.length - 1] + stp); tt.push(tt[tt.length - 1] + stp / vT);
        if (res !== 'ok') break;
      }
      // the corkscrew: round an axis leaning out of the surface, the coil tightening as it goes
      const last = pts[pts.length - 1], nL = nr[nr.length - 1], dL = nrm(sub(last, pts[Math.max(0, pts.length - 3)])), axis = nrm(add(mul(nL, 0.8), mul(dL, 0.6))), e1 = perp(axis), e2 = cross(axis, e1), turns = 2 + rt() * 1.5, Lc = (1.5 + rt()) * h, nc = 26;
      for (let q = 1; q <= nc; q++) { const u = q / nc, a = sign * turns * TAU * u, rad = h * 0.45 * (1 - 0.7 * u), c = add(add(last, mul(axis, Lc * u)), add(mul(e1, (Math.cos(a) - 1) * rad), mul(e2, Math.sin(a) * rad))); pts.push(c); nr.push(axis); rr.push(rT * (1 - 0.6 * u)); sl.push(sl[sl.length - 1] + Lc / nc * 1.6); tt.push(tt[tt.length - 1] + Lc / nc * 1.6 / vT); }
      if (pts.length > 4) { branches.push({ pts, nrm: nr, r: rr, t: tt, s: sl, depth: b.depth + 1, root: b.root, kind: 1, rnd: rt(), nodes: [], tip: -1 }); tEnd = Math.max(tEnd, tt[tt.length - 1]); stats.tendrils = (stats.tendrils ?? 0) + 1; }
    }
    await slice();
  }
  // ---- flower sites: clusters where stems meet (the fork nodes that carry the most), the end of the main vines; then singles and buds along the stems
  const mix = BLOOM_MIXES[P.mix] ?? BLOOM_MIXES.garden, focalSize = (() => { const k = Object.keys(mix.focal).filter((x) => BLOOMS[x]); return k.length ? k.reduce((a, x) => a + BLOOMS[x].head.size, 0) / k.length : 0.1; })() * fs;
  const hubs = [];
  for (const b of raw) { if (b.out == null) continue; const br = branches[b.out];
    if (b.parent >= 0 && raw[b.parent].out != null) { const fork = b.nodes[0], pbr = branches[raw[b.parent].out], k = sampleOfNode(pbr, fork); hubs.push({ br: pbr, k, node: fork, score: Math.sqrt(Math.min(count[b.nodes[1]], 40) + 1) * (0.25 + 1.5 * hf(fork)) * clamp(where(px(fork), pn(fork)), 0, 1) * (0.7 + 0.6 * hash3(fork, 5, seed)) }); }
    if (b.depth === 0) { const k = br.pts.length - 1, tip = b.nodes[b.nodes.length - 1]; hubs.push({ br, k: Math.max(0, k - 2), node: tip, score: 1.4 * (0.5 + hf(tip)) * clamp(where(px(tip), pn(tip)), 0, 1) }); } }
  hubs.sort((a, b) => b.score - a.score || a.node - b.node);
  const nClus = Math.round(T.sites * 0.62 * P.clusters), nSing = Math.round(T.sites * 0.38 * P.flowers), sites = [], gapC = Math.max(9 * h, 1.3 * focalSize), gapS = Math.max(4 * h, 0.9 * focalSize);
  const farFrom = (p, gap2) => sites.every((s) => len(sub(s.p, p)) > (s.kind === 'cluster' ? Math.max(gap2, 1.4 * focalSize) : gap2 * 0.6));
  for (const hb of hubs) { if (sites.filter((s) => s.kind === 'cluster').length >= nClus) break; if (hb.score <= 0.02) continue; const p = hb.br.pts[hb.k]; if (!farFrom(p, gapC)) continue;
    const sd = hashSeed('site', (hb.node * 31 + seed) | 0); sites.push({ kind: 'cluster', p, n: hb.br.nrm[hb.k], tg: nrm(sub(hb.br.pts[Math.min(hb.br.pts.length - 1, hb.k + 1)], hb.br.pts[Math.max(0, hb.k - 1)])), t: hb.br.t[hb.k] + 0.9 + 0.5 * hash3(hb.node, 9, seed), seed: sd, size: clamp(hb.score / (hubs[0].score || 1), 0.2, 1) }); }
  const along = []; for (const br of branches) { if (br.kind !== 0) continue; for (let k = 3; k < br.pts.length - 2; k += 2) along.push({ br, k, key: hash3(br.nodes[0] ?? 0, k, seed + 3) }); }
  along.sort((a, b) => a.key - b.key);
  for (const a of along) { if (sites.length >= nClus + nSing) break; const p = a.br.pts[a.k], n0 = a.br.nrm[a.k]; if (where(p, n0) < 0.35 || !farFrom(p, gapS)) continue;
    sites.push({ kind: a.br.depth >= 2 && hash3(a.k, 3, seed) < 0.35 ? 'bud' : 'single', p, n: n0, tg: nrm(sub(a.br.pts[a.k + 1], a.br.pts[a.k - 1])), t: a.br.t[a.k] + 0.8 + 0.6 * hash3(a.k, 4, seed), seed: hashSeed('single', (a.k * 977 + (a.br.nodes[0] ?? 0) + seed) | 0), size: 0.4 }); }
  stats.sites = sites.length; stats.clusters = sites.filter((s) => s.kind === 'cluster').length;
  // the size ladder along the vines: tiny sprays, buds and leaf pairs
  const tinies = [], nTiny = Math.round((T.tiny ?? 0) * P.flowers), tsp2 = 2.4 * h, cand2 = [];
  for (const br of branches) { if (br.kind !== 0) continue; for (let k = 2; k < br.pts.length - 1; k += 2) cand2.push({ br, k, key: hash3(br.nodes[0] ?? 0, k * 7 + 3, seed + 11) }); }
  cand2.sort((a, b) => a.key - b.key);
  for (const c of cand2) { if (tinies.length >= nTiny) break; const p = c.br.pts[c.k], n0 = c.br.nrm[c.k]; if (where(p, n0) < 0.6) continue;
    if (sites.some((s) => s.kind === 'cluster' && len(sub(s.p, p)) < 0.8 * focalSize) || tinies.some((q) => len(sub(q.p, p)) < tsp2)) continue;
    const r = hash3(c.k, 17, seed + (c.br.nodes[0] ?? 0)); tinies.push({ p, n: n0, tg: nrm(sub(c.br.pts[c.k + 1], c.br.pts[c.k - 1])), t: c.br.t[c.k] + 0.8 + 0.6 * r, seed: hashSeed('tiny', (c.k * 131 + (c.br.nodes[0] ?? 0) + seed) | 0), kind: r < 0.6 ? 'spray' : r < 0.8 ? 'bud' : 'leaf' }); }
  stats.tiny = tinies.length; for (const q of tinies) tEnd = Math.max(tEnd, q.t + 3);
  for (const s of sites) tEnd = Math.max(tEnd, s.t + P.openSeconds);
  // ---- leaves: alternate along every stem, angled off it and lying out from the surface, turned a little toward the light; a ruff under each cluster comes with its model
  let Ltot = 0; for (const br of branches) if (br.kind === 0) Ltot += br.s[br.s.length - 1] - br.s[0];
  const gap0 = Math.max(leafLen * 0.95 / Math.max(P.leaves, 0.05), Ltot / Math.max(1, T.leaves)), leaves = [], lw = Object.entries(mix.leaves ?? { heart: 1 }), lwT = lw.reduce((a, [, w]) => a + w, 0);
  const pickShape = (r) => { let a = r * lwT; for (const [k, w] of lw) { a -= w; if (a < 0) return LEAF_SHAPES.indexOf(k); } return 0; };
  if (P.leaves > 0) for (const br of branches) {
    if (br.kind !== 0) continue; const lr = mulberry(hashSeed('leaves', ((br.nodes[0] ?? 0) * 131 + br.pts.length + seed) | 0)); let next = br.s[0] + gap0 * (0.6 + 0.8 * lr()), side = lr() < 0.5 ? 1 : -1;
    for (let k = 1; k < br.pts.length - 1 && leaves.length < T.leaves; k++) {
      if (br.s[k] < next) continue; next = br.s[k] + gap0 * (0.75 + 0.5 * lr()); if (lr() > 0.2) side = -side;
      const tg = nrm(sub(br.pts[k + 1], br.pts[k - 1])), nn = br.nrm[k], bi = nrm(cross(tg, nn)), th = 0.75 + 0.45 * lr(), sideV = mul(bi, side), up = clamp(1 - Math.abs(nn[1]), 0, 1) * 0.25;
      const dL = nrm(add(add(mul(tg, Math.cos(th)), mul(sideV, Math.sin(th))), add(mul(nn, 0.32), [0, up, 0]))); let nL = nrm(sub(nn, mul(dL, dot(nn, dL)))); nL = nrm(add(nL, [0, 0.3, 0])); nL = nrm(sub(nL, mul(dL, dot(nL, dL))));
      nL = rotAbout(nL, dL, (lr() - 0.5) * 0.7); if (dot(nL, nn) < 0.15) nL = nrm(add(nL, mul(nn, 0.6)));
      const tipFrac = (br.s[k] - br.s[0]) / Math.max(1e-6, br.s[br.s.length - 1] - br.s[0]), size = leafLen * (0.72 + 0.5 * lr()) * (1 - 0.12 * Math.min(br.depth, 3)) * (1 - 0.35 * ss(0.75, 1, tipFrac));
      const lp = add(add(br.pts[k], mul(sideV, br.r[k] * 0.8)), mul(nn, br.r[k] * 0.2)); if (where(add(lp, mul(dL, size)), nL) < 0.5) continue;
      const shp = pickShape(lr());
      leaves.push({ p: lp, d: dL, n: nL, size: size * LEAF_LEN[shp], t: br.t[k] + 0.35 + 0.6 * lr(), seed: lr(), shape: shp });
    }
  }
  for (const l of leaves) tEnd = Math.max(tEnd, l.t + 3);
  stats.leaves = leaves.length; stats.planMs = Math.round(now() - t0);
  const lo = [0, 1, 2].map((k) => Math.min(...asms.map((A) => A.min[k]))), hi = [0, 1, 2].map((k) => Math.max(...asms.map((A) => A.max[k])));
  return { where, branches, leaves, sites, tinies, roots: roots.map(px), centre: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2], h, scale, fs, r0, leafLen, tEnd, mix, stats };
}

// ------------------------------------------------------------------------------------------------ geometry
/** every stem and tendril as one tube mesh: position = the centre line, aRing = (ring direction, radius), aT = (arrival s, radius / r0, kind, rnd) */
function stemGeometry(THREE, plan, sides) {
  let nv = 0, ni = 0; for (const b of plan.branches) { const s = b.kind === 1 ? Math.max(3, sides - 2) : sides; nv += b.pts.length * s; ni += (b.pts.length - 1) * s * 6; }
  const pos = new Float32Array(nv * 3), ring = new Float32Array(nv * 4), at = new Float32Array(nv * 4), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let v = 0, q = 0;
  for (const b of plan.branches) {
    const s = b.kind === 1 ? Math.max(3, sides - 2) : sides, L = b.pts.length, v0 = v;
    for (let k = 0; k < L; k++) {
      const tg = nrm(sub(b.pts[Math.min(L - 1, k + 1)], b.pts[Math.max(0, k - 1)])); let rf = sub(b.nrm[k], mul(tg, dot(b.nrm[k], tg))); rf = len(rf) > 1e-4 ? nrm(rf) : perp(tg); const bb = cross(tg, rf);
      for (let j = 0; j < s; j++) { const a = j * TAU / s, d = add(mul(rf, Math.cos(a)), mul(bb, Math.sin(a))); pos.set(b.pts[k], v * 3); ring.set([d[0], d[1], d[2], b.r[k]], v * 4); at.set([b.t[k], b.r[k] / plan.r0, b.kind, b.rnd], v * 4); v++; }
    }
    for (let k = 0; k < L - 1; k++) for (let j = 0; j < s; j++) { const a = v0 + k * s + j, b2 = v0 + k * s + (j + 1) % s, c = a + s, d = b2 + s; idx[q++] = a; idx[q++] = c; idx[q++] = b2; idx[q++] = b2; idx[q++] = c; idx[q++] = d; }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aRing', new THREE.BufferAttribute(ring, 4)); g.setAttribute('aT', new THREE.BufferAttribute(at, 4)); { const nn = new Float32Array(nv * 3); for (let i = 0; i < nv; i++) { nn[i * 3] = ring[i * 4]; nn[i * 3 + 1] = ring[i * 4 + 1]; nn[i * 3 + 2] = ring[i * 4 + 2]; } g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); } g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); return { g, verts: nv, tris: ni / 3, bytes: pos.byteLength + ring.byteLength + at.byteLength + idx.byteLength };
}
/** one leaf as a grid (u along the blade 0..1, v across -1..1), instanced: iA = (base, size), iB = (direction, arrival s), iC = (blade normal, seed) */
function leafGeometry(THREE, plan, nu = 8, nvv = 5) {
  const g = new THREE.InstancedBufferGeometry(), P = [], I = [];
  for (let i = 0; i < nu; i++) for (let j = 0; j < nvv; j++) P.push(i / (nu - 1), (j / (nvv - 1)) * 2 - 1, 0);
  for (let i = 0; i < nu - 1; i++) for (let j = 0; j < nvv - 1; j++) { const a = i * nvv + j, b = a + 1, c = a + nvv, d = c + 1; I.push(a, c, b, b, c, d); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3)); g.setIndex(I);
  const L = plan.leaves, A = new Float32Array(L.length * 4), B = new Float32Array(L.length * 4), C = new Float32Array(L.length * 4);
  L.forEach((l, i) => { A.set([l.p[0], l.p[1], l.p[2], l.size], i * 4); B.set([l.d[0], l.d[1], l.d[2], l.t], i * 4); C.set([l.n[0], l.n[1], l.n[2], (l.shape ?? 0) + l.seed * 0.999], i * 4); });
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 4)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(C, 4)); g.instanceCount = L.length;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); return { g, tris: L.length * (nu - 1) * (nvv - 1) * 2 };
}

// ------------------------------------------------------------------------------------------------ materials (one for every stem, one for every leaf)
function bloomClock(TSL, U, wind) { return wind.U.time.sub(U.start); }
/** smoothstep defined with the edges in either order (WGSL leaves smoothstep(a, b, x) with a >= b undefined; on D3D it is NaN) */
const safeSmooth = (T) => (e0, e1, x) => { const a = T.float(e0), b = T.float(e1), t = T.clamp(T.float(x).sub(a).div(b.sub(a)), 0, 1); return t.mul(t).mul(T.float(3).sub(t.mul(2))); };
function stemMaterial(env, U) {
  const { THREE, TSL: T, wind } = env, { Fn, attribute, float, vec3, vec4, positionGeometry, positionWorld, cameraPosition, normalize, clamp: cl, mix, pow, sin, cos, dot, step, varyingProperty, transformNormalToView } = T;
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.62, metalness: 0 }), vS = varyingProperty('vec4', 'bmS'), clock = bloomClock(T, U, wind), smoothstep = safeSmooth(T);
  m.positionNode = Fn(() => {
    const R = attribute('aRing', 'vec4'), A = attribute('aT', 'vec4'), age = clock.sub(A.x).toVar('bmAge'), on = step(0, age), k = cl(age.div(U.tipT), 0, 1);
    const grow = pow(k, 0.65).mul(on), thick = mix(float(0.62), float(1), smoothstep(0, U.thickT, age)), young = float(1).sub(smoothstep(0, 1.8, age)).mul(on);
    const tt = wind.U.time, nod = vec3(sin(tt.mul(1.1).add(A.w.mul(20))), cos(tt.mul(0.8).add(A.w.mul(13))).mul(0.5), cos(tt.mul(1.3).add(A.w.mul(7)))).mul(young).mul(R.w).mul(0.9);
    vS.assign(vec4(age, R.w.div(U.r0), A.w, A.z));
    return positionGeometry.add(R.xyz.mul(R.w.mul(grow).mul(thick))).add(nod);
  })();
  m.normalNode = transformNormalToView(normalize(attribute('aRing', 'vec4').xyz));
  const age = vS.x, rr = vS.y, rnd = vS.z, tendril = vS.w, wood = smoothstep(0.32, 0.9, rr).mul(smoothstep(2, 14, age)).mul(float(1).sub(tendril)).toVar('bmWood');
  const base = mix(U.stem, U.wood, wood.mul(0.85)), fresh = float(1).sub(smoothstep(0, 4, age)).mul(0.35), streak = sin(positionWorld.y.mul(260).add(positionWorld.x.mul(180)).add(rnd.mul(40))).mul(0.06).add(1);
  const col = mix(base, U.stem.mul(1.25), fresh).mul(streak).toVar('bmCol');
  m.colorNode = col;
  const V = normalize(positionWorld.sub(cameraPosition)), back = pow(cl(dot(V, U.sun), 0, 1), 4).mul(float(1).sub(wood)).mul(float(1).sub(rr.mul(0.6)));
  m.emissiveNode = col.mul(U.sunCol).mul(back.mul(0.45).add(0.04));
  m.roughnessNode = mix(float(0.48), float(0.78), wood);
  m.name = 'bloom-stems'; return m;
}
function leafMaterial(env, U) {
  const { THREE, TSL: T, wind } = env, { Fn, attribute, float, vec3, vec4, positionGeometry, positionWorld, cameraPosition, normalize, clamp: cl, mix, pow, sin, cos, abs, sign, dot, cross, step, fract, max, varyingProperty, transformNormalToView } = T;
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.64, metalness: 0, side: THREE.DoubleSide }), vL = varyingProperty('vec4', 'blL'), vN = varyingProperty('vec3', 'blN'), clock = bloomClock(T, U, wind), smoothstep = safeSmooth(T);
  m.positionNode = Fn(() => {
    const g = positionGeometry, u = g.x, v = g.y, A = attribute('iA', 'vec4'), B = attribute('iB', 'vec4'), C = attribute('iC', 'vec4'), shp = T.floor(C.w), sd = fract(C.w);
    const is1 = step(0.5, shp).mul(step(shp, 1.5)), is2 = step(1.5, shp).mul(step(shp, 2.5)), is3 = step(2.5, shp), is0 = float(1).sub(is1).sub(is2).sub(is3);
    const age = clock.sub(B.w).toVar('blAge'), on = step(0, age), x = cl(age.div(U.openT.mul(fract(sd.mul(7.1)).mul(0.4).add(0.8))), 0, 1), xo = float(1).sub(x), o = float(1).sub(xo.mul(xo).mul(xo)).toVar('blOpen');
    const Lh = A.w.mul(mix(float(0.02), float(1), o)).mul(on), fold = mix(float(1.3), fract(sd.mul(3.3)).mul(0.14).add(0.16), o), roll = mix(float(2.7), fract(sd.mul(5.7)).mul(0.3).add(0.18).negate(), o);
    const ks = roll.add(step(abs(roll), 0.001).mul(0.002)), a = roll.mul(u), ca = cos(a), sa = sin(a), cx = sa.div(ks).mul(Lh), cz = float(1).sub(ca).div(ks).mul(Lh);
    const uu = cl(u.sub(0.1).div(0.9), 0, 1), stalk = mix(float(0.03), float(1), smoothstep(0.05, 0.16, u));
    const wHeart = stalk.mul(pow(max(sin(pow(uu, 0.72).mul(Math.PI)), 0), 0.85)).mul(0.44), wLance = stalk.mul(pow(max(sin(pow(uu, 0.9).mul(Math.PI)), 0), 1.1)).mul(0.2);
    const wStrap = smoothstep(0, 0.06, u).mul(cl(float(1).sub(u).mul(3.5), 0, 1)).mul(0.085), wBroad = stalk.mul(pow(max(sin(pow(uu, 0.85).mul(Math.PI)), 0), 0.6)).mul(0.55);
    const W = wHeart.mul(is0).add(wLance.mul(is1)).add(wStrap.mul(is2)).add(wBroad.mul(is3)).mul(Lh), w = v.mul(W);
    const flut = sin(wind.U.time.mul(1.4).add(sd.mul(40))).mul(0.05).add(sin(wind.U.time.mul(2.3).add(sd.mul(17))).mul(0.025)).mul(U.sway).mul(u).mul(o);
    const zUp = abs(w).mul(sin(fold)).add(sin(u.mul(17).add(sd.mul(30))).mul(0.035).mul(W).mul(v.mul(v))).add(w.mul(flut)), ySide = w.mul(cos(fold));
    const dir = B.xyz, nn = C.xyz, side = normalize(cross(nn, dir)), lx = cx.sub(sa.mul(zUp)), lz = cz.add(ca.mul(zUp));
    const nArc = dir.mul(sa.negate()).add(nn.mul(ca)), nH = normalize(nArc.mul(cos(fold)).sub(side.mul(sign(v.add(1e-4)).mul(sin(fold)))));
    vL.assign(vec4(u, v, age, C.w)); vN.assign(nH);
    return A.xyz.add(dir.mul(lx)).add(side.mul(ySide)).add(nn.mul(lz));
  })();
  m.normalNode = transformNormalToView(normalize(vN));
  const u = vL.x, v = vL.y, age = vL.z, sd = fract(vL.w), strap = step(1.5, T.floor(vL.w)).mul(step(T.floor(vL.w), 2.5)), av = abs(v), q = fract(u.sub(av.mul(0.5)).mul(6.5)), qp = fract(av.mul(3.5));
  const lat = mix(smoothstep(0.09, 0.0, q.min(float(1).sub(q))).mul(smoothstep(0.95, 0.25, av)).mul(smoothstep(0.12, 0.25, u)), smoothstep(0.12, 0.0, qp.min(float(1).sub(qp))).mul(0.7), strap);
  const mid = smoothstep(0.08, 0.0, av).mul(smoothstep(0.98, 0.6, u)), ripe = smoothstep(0.6, 7, age), tone = fract(sd.mul(13.1)).mul(0.28).add(0.86);
  const col = mix(U.leaf2, U.leaf, ripe).mul(tone).mul(float(1).add(mid.mul(0.3)).add(lat.mul(0.12))).mul(mix(float(1), float(0.82), smoothstep(0.78, 1, av))).toVar('blCol');
  m.colorNode = col;
  const V = normalize(positionWorld.sub(cameraPosition)), tr = pow(cl(dot(V, U.sun), 0, 1), 3).mul(0.85).add(0.07);
  m.emissiveNode = col.mul(U.sunCol).mul(tr).mul(float(1).sub(lat.mul(0.35)).sub(mid.mul(0.25))).mul(0.55);
  m.name = 'bloom-leaves'; return m;
}

// ------------------------------------------------------------------------------------------------ flower sites: one small model each (botany heads in the site's own frame), built at the site
function buildSite(site, P, plan, q, blocked) {
  const { makeCtx, frame, rod, blade, finish, srgb } = KIT, fs = plan.fs, mix = plan.mix, rng = mulberry(site.seed), H = 0.22 * fs;
  const spec = { label: 'bloom-site', height: H, stemR: 0.0022 * fs, sway: 0.5 * P.sway, stem: P.stem, leaves: { color: P.leaf } };
  const ctx = makeCtx(spec, site.seed % 99991, { q, lod: 'full' });
  // sway measured from the stem the site grows on: the base never moves (hard surfaces never sway)
  ctx.sw = (y) => 0.32 * ctx.sway * Math.pow(clamp(Math.abs(y) / H, 0, 1.2), 1.5);
  const n = site.n, under = n[1] < -0.35, face = nrm(add(mul(n, 0.82), [0, under ? 0.06 : 0.42, 0])), tA = perp(face), tB = cross(face, tA), a0 = rng() * TAU, sc = srgb(P.stem);
  const heads = [];
  const head = (name, dir, dist, scale, delay, bud) => {
    const S = BLOOMS[name]; if (!S || !HEADS[S.head.type]) return; let d = dir; const spike = S.head.type === 'bells' || S.head.type === 'spike';
    if (spike) { dist = S.height * 0.5 * fs * (0.85 + 0.3 * rng()); d = nrm(add(d, [0, 0.9, 0])); } else if (S.head.type !== 'raceme') scale *= Math.min(1, 0.12 / Math.max(S.head.size, 1e-3));
    if (blocked && blocked(site.p, add(site.p, mul(d, dist * 1.15)))) d = face;
    if (plan.where && plan.where(add(site.p, mul(d, dist)), d) < 0.5) return;
    const p = mul(d, dist), m1 = add(mul(n, dist * 0.32), mul(d, dist * 0.08)), m2 = sub(p, mul(d, dist * 0.3)), rS = Math.max(0.0011, 0.0016 * fs) * (bud ? 0.8 : 1), pts = [];
    for (let i = 0; i <= 5; i++) { const t = i / 5, c = [0, 1, 2].map((x) => (1 - t) ** 3 * 0 + 3 * (1 - t) ** 2 * t * m1[x] + 3 * (1 - t) * t * t * m2[x] + t ** 3 * p[x]); pts.push([c[0], c[1], c[2], rS * (1 - 0.35 * t)]); }
    rod(ctx, pts, srgb(S.stem ?? P.stem), { sides: 4 });
    HEADS[S.head.type](ctx, frame(p, spike ? UP : d, ctx.sw(p[1])), spike ? { ...S.head, from: 0.35 } : S.head, { scale: scale * fs, bud, delay, stalk: pts }); heads.push(name);
  };
  const ring = (k, spread, j) => { const a = a0 + k * GOLDEN + (rng() - 0.5) * 0.4; return nrm(add(mul(face, Math.cos(spread)), mul(add(mul(tA, Math.cos(a)), mul(tB, Math.sin(a))), Math.sin(spread) * (j ?? 1)))); };
  if (site.kind === 'cluster') {
    const big = site.size > 0.55, nF = big ? 2 : 1, nFill = big ? 5 + Math.floor(rng() * 3) : 3 + Math.floor(rng() * 2), nBud = 1 + Math.floor(rng() * (big ? 3 : 2));
    const fName = pickW(rng, mix.focal), fS = Math.min(BLOOMS[fName]?.head.size ?? 0.1, 0.12) * fs;
    head(fName, nrm(add(face, mul(tA, (rng() - 0.5) * 0.3))), fS * 0.5 + 0.012 * fs, 0.95 + 0.2 * rng(), 0, false);
    if (nF > 1) { const n2 = pickW(rng, mix.focal); head(n2, ring(0, 0.75 + 0.2 * rng()), fS * 0.62 + 0.012 * fs, 0.85 + 0.15 * rng(), 0.12 + 0.1 * rng(), false); }
    for (let k = 0; k < nFill; k++) { const nm = pickW(rng, mix.filler); if (nm) head(nm, ring(k + 1, 0.85 + 0.45 * rng()), fS * (0.55 + 0.35 * rng()) + 0.01 * fs, 0.85 + 0.25 * rng(), 0.18 + 0.55 * rng(), false); }
    for (let k = 0; k < nBud; k++) head(pickW(rng, mix.focal) ?? fName, ring(k + 7, 0.6 + 0.6 * rng()), fS * (0.42 + 0.25 * rng()), 0.75 + 0.2 * rng(), 0, true);
    // the size ladder round the hero: smaller blooms, buds and sprays in a wider ring, arriving after the heroes
    const nSmall = big ? 6 + Math.floor(rng() * 4) : 4 + Math.floor(rng() * 3);
    for (let k = 0; k < nSmall; k++) { const r = rng(), bud = r > 0.78, nm = r < 0.45 ? pickW(rng, mix.filler) : r < 0.78 ? pickW(rng, mix.single) ?? pickW(rng, mix.filler) : pickW(rng, mix.focal);
      head(nm, ring(k + 13, 1.05 + 0.45 * rng()), fS * (0.72 + 0.4 * rng()) + 0.01 * fs, bud ? 0.55 + 0.15 * rng() : 0.48 + 0.2 * rng(), Math.min(0.95, 0.5 + 0.4 * rng()), bud); }
    // a ruff of leaves under the cluster, lying out from the surface
    const nl = 3 + Math.floor(rng() * 3), lL = plan.leafLen * 1.15;
    for (let k = 0; k < nl; k++) { const a = a0 + k * TAU / nl + (rng() - 0.5) * 0.5, d = nrm(add(add(mul(tA, Math.cos(a)), mul(tB, Math.sin(a))), mul(n, 0.25))); blade(ctx, mul(n, 0.004 * fs), d, lL * (0.8 + 0.4 * rng()), lL * 0.3, 'fl-ovate', srgb(P.leaf), { arch: 0.45, fold: 0.2, swayK: 0.4 }); }
    // wisteria cascading from a cluster on a side or an underside
    if (mix.cascade && BLOOMS[mix.cascade] && rng() < P.cascade * (n[1] < 0.4 ? 1 : 0.3)) {
      const nc = 1 + (rng() < 0.45 ? 1 : 0);
      for (let k = 0; k < nc; k++) { const out = nrm(add(mul(n, 1), mul(tA, (rng() - 0.5) * 1.2))), anchor = add(mul(out, 0.035 * fs), [0, 0.01 * fs, 0]); rod(ctx, [[0, 0, 0, 0.0028 * fs], [anchor[0] * 0.5, anchor[1] + 0.008 * fs, anchor[2] * 0.5, 0.0024 * fs], [anchor[0], anchor[1], anchor[2], 0.002 * fs]], srgb(P.wood), { sides: 4 });
        HEADS.raceme(ctx, frame(anchor, [0, -1, 0], ctx.sw(anchor[1])), BLOOMS[mix.cascade].head, { scale: fs * (0.5 + 0.35 * rng()), delay: 0.2 + 0.3 * rng() }); heads.push(mix.cascade); }
    }
  } else if (site.kind === 'single') {
    const nm = pickW(rng, mix.single) ?? pickW(rng, mix.filler), S0 = (BLOOMS[nm]?.head.size ?? 0.05) * fs;
    head(nm, nrm(add(face, mul(site.tg, 0.35 * (rng() - 0.3)))), S0 * 0.55 + 0.01 * fs, 0.85 + 0.25 * rng(), 0, false);
    if (rng() < 0.55) head(nm, ring(3, 0.8), S0 * 0.45, 0.7, 0, true);
    if (rng() < 0.6) blade(ctx, mul(n, 0.003 * fs), nrm(add(mul(site.tg, -0.6), mul(tA, 0.8))), plan.leafLen, plan.leafLen * 0.3, 'fl-ovate', srgb(P.leaf), { arch: 0.4, swayK: 0.4 });
  } else {
    const nm = pickW(rng, mix.focal); head(nm, nrm(add(face, mul(site.tg, 0.5))), (BLOOMS[nm]?.head.size ?? 0.08) * fs * 0.35, 0.75, 0, true);
    void sc;
  }
  const m = finish(ctx); m.heads = heads; return m;
}

/** the tiny flowers of one arrival window as one model in world space (the instance holds its scale: seed >= 3.5): floret sprays, buds and leaf pairs on the vines, each arriving at its own delay */
function buildTiny(list, t0, P, plan, q) {
  const { makeCtx, rod, ball, floret, blade, finish, srgb } = KIT, fs = plan.fs, rows = plan.mix.tiny ?? [['forget-me-not', '#86aef0'], ['daisy-far', '#fbfbf5']], sc = srgb(P.stem);
  const ctx = makeCtx({ label: 'bloom-tiny', height: 0.2, stemR: 0.001, sway: 0, stem: P.stem, leaves: { color: P.leaf } }, (Math.round(t0 * 10) + 7) % 99991, { q, lod: 'full' }); ctx.sw = () => 0;
  for (const ty of list) {
    const rng = mulberry(ty.seed), d = clamp((ty.t - t0) / 2.6, 0, 0.95), face = nrm(add(mul(ty.n, 0.8), [0, 0.3, 0])), jitter = () => nrm(add(face, [(rng() - 0.5) * 0.9, (rng() - 0.5) * 0.6, (rng() - 0.5) * 0.9]));
    if (ty.kind === 'spray') { const [row, hx] = rows[Math.floor(rng() * rows.length)], c = srgb(hx), nf = 3 + Math.floor(rng() * 3);
      for (let i = 0; i < nf; i++) { const dir = jitter(), L = (0.007 + 0.01 * rng()) * fs, tip = add(ty.p, mul(dir, L));
        rod(ctx, [[ty.p[0], ty.p[1], ty.p[2], 0.0005 * fs], [tip[0], tip[1], tip[2], 0.00035 * fs]], sc, { sides: 3, cap: false, delay: d, swayAt: () => 0 });
        floret(ctx, tip, dir, (0.0045 + 0.003 * rng()) * fs, row, c, { delay: Math.min(0.97, d + 0.04 * i), cup: 0.3, sway: 0, hinge: tip }); } }
    else if (ty.kind === 'bud') { const c = srgb(rows[0][1]), nb = 2 + (rng() < 0.5 ? 1 : 0);
      for (let i = 0; i < nb; i++) { const dir = jitter(), L = (0.006 + 0.008 * rng()) * fs, tip = add(ty.p, mul(dir, L));
        rod(ctx, [[ty.p[0], ty.p[1], ty.p[2], 0.0005 * fs], [tip[0], tip[1], tip[2], 0.0004 * fs]], sc, { sides: 3, cap: false, delay: d, swayAt: () => 0 });
        ball(ctx, tip, (0.0022 + 0.0015 * rng()) * fs, [c[0] * 0.55 + 0.16, c[1] * 0.55 + 0.24, c[2] * 0.55 + 0.12], { kind: KIND.static, delay: Math.min(0.97, d + 0.05 * i), U: dir, stretch: 1.5, sway: 0, hinge: ty.p }); } }
    else for (let i = 0; i < 2; i++) blade(ctx, ty.p, nrm(add(face, mul(ty.tg, i ? 0.8 : -0.8))), plan.leafLen * (0.45 + 0.2 * rng()), plan.leafLen * 0.16, 'fl-ovate', srgb(P.leaf), { arch: 0.35, delay: Math.min(0.97, d + 0.05 * i), swayK: 0 });
  }
  return finish(ctx);
}

// ------------------------------------------------------------------------------------------------ the growth
async function prewarm(renderer, camera, objs) {
  if (!renderer?.compileAsync || !camera) return;
  for (const m of objs) { const was = m.material.transparent; m.material.transparent = false; try { await renderer.compileAsync(m, camera); } catch (e) { void e; } m.material.transparent = was; }
}
const surfaces = new WeakMap();
function surfaceOf(THREE, target, o) {
  const list = Array.isArray(target) ? target : (() => { const l = []; target.traverse?.((m) => { if (m.isMesh && !m.isInstancedMesh && !m.isSkinnedMesh && !m.userData?.growth) l.push(m); }); return l; })(), key = list[0];
  let e = surfaces.get(key); if (!e || e.n !== list.length || e.tier !== o.tier) { e = { n: list.length, tier: o.tier, p: buildSurface(THREE, list, o) }; surfaces.set(key, e); } return e.p;
}
/*
 * createBloom(env, params, o): the growth. env = { THREE, TSL, renderer, wind, colliders }; o = { target: meshes, surface, tier, seed, starts, items, where(p, n), scale, camera, grown, botany, shadows, sun: { dir, color } }.
 * Returns at once; api.ready resolves when it is drawn. o.grown === false keeps it hidden until grow(true); otherwise it starts growing as soon as it is built.
 */
export function createBloom(env, params = {}, o = {}) {
  const { THREE, TSL } = env, { uniform } = TSL, tierName = BLOOM_TIERS[o.tier] ? o.tier : 'desktop', T = BLOOM_TIERS[tierName];
  const P0 = validateParams(bloomSchema, { ...(bloomPresets[o.preset] ?? {}), ...params }), c3 = (h) => new THREE.Color(h);
  const U = { start: uniform(1e6), tipT: uniform(0.9), thickT: uniform(7), r0: uniform(0.004), openT: uniform(2.8), sway: uniform(P0.sway), sun: uniform(new THREE.Vector3(-0.35, 0.55, -0.75).normalize()), sunCol: uniform(new THREE.Color(1, 0.94, 0.84)),
    stem: uniform(c3(P0.stem)), wood: uniform(c3(P0.wood)), leaf: uniform(c3(P0.leaf)), leaf2: uniform(c3(P0.leaf2)) };
  if (o.sun?.dir) U.sun.value.set(...o.sun.dir).normalize(); if (o.sun?.color) U.sunCol.value.set(o.sun.color);
  const group = new THREE.Group(); group.name = 'growth'; group.userData.growth = true;
  const state = { P: P0, seed: P0.edition || (o.seed ?? 1), starts: o.starts ?? null, parts: null, token: 0, on: o.grown !== false, start: null, lastWind: 0 };
  const api = { id: 'bloom', group, U, stats: {}, tris: 0, phase: 'surface' };
  const roles = o.items ? new Map(o.items.map((it) => [String(it.id), it.role])) : null;
  let botany = o.botany ?? null; const ownBotany = !o.botany;
  async function build() {
    const token = ++state.token, slice = slicer(o.sliceMs ?? 6), t0 = now(); api.phase = 'surface';
    const S = o.surface ?? await surfaceOf(THREE, o.target, { tier: tierName, groundY: o.groundY }), t1 = now(); if (token !== state.token) return;
    api.phase = 'paths'; const plan = await bloomPlan(S, state.P, tierName, state.seed, { starts: state.starts, roles, where: o.where, scale: o.scale, slice }), t2 = now(); if (token !== state.token) return;
    api.phase = 'geometry'; U.r0.value = plan.r0;
    const SG = stemGeometry(THREE, plan, T.sides), LG = leafGeometry(THREE, plan), smat = stemMaterial(env, U), lmat = leafMaterial(env, U);
    const stems = new THREE.Mesh(SG.g, smat), leaves = new THREE.Mesh(LG.g, lmat); stems.frustumCulled = false; leaves.frustumCulled = false; stems.name = 'bloom-stems'; leaves.name = 'bloom-leaves';
    await slice(); const t3 = now();
    api.phase = 'flowers'; botany ??= createBotany(env, { tier: tierName }); botany.set({ growSeconds: state.P.openSeconds });
    if (state.P.tintAmount > 0) botany.flowers.setTint(state.P.tint, state.P.tintAmount); botany.setSun(U.sun.value, U.sunCol.value);
    const blocked = S.blocked ? (a, b) => S.blocked(a, b, 0.05) : null, sites = [], petals = botany.materials.petal, cards = botany.materials.card; let heads = 0, siteTris = 0, siteVerts = 0;
    for (const site of plan.sites) {
      if (token !== state.token) return; const m = buildSite(site, state.P, plan, T.q, blocked), meshes = [];
      if (m.petal?.count) { const g = instancedGeometry(THREE, modelBuffers(THREE, m.petal), 1), mesh = new THREE.Mesh(g, petals); mesh.frustumCulled = false; mesh.name = 'bloom-site'; meshes.push(mesh); siteVerts += m.petal.count; siteTris += m.petal.tris ?? 0; }
      if (m.leaf?.count) { const g = instancedGeometry(THREE, modelBuffers(THREE, m.leaf), 1), mesh = new THREE.Mesh(g, cards); mesh.frustumCulled = false; mesh.name = 'bloom-site-leaves'; meshes.push(mesh); }
      let threads = null; if (m.threads?.length && tierName !== 'phone') { threads = createThreads(env, m.threads, { growDur: botany.materials.U.growDur }); threads.mesh.position.set(...site.p); threads.mesh.userData.growth = true; }
      heads += m.heads.length; sites.push({ site, meshes, threads, item: { x: site.p[0], y: site.p[1], z: site.p[2], scale: 1, yaw: 0, g: 0, fade: 1, seed: (site.seed % 1000) / 1000 } });
      await slice();
    }
    // tiny flowers along the vines, grouped by arrival into windows of 2.6 s (one draw each); each piece arrives at its own moment inside its window
    const chunks = new Map(); for (const ty of plan.tinies ?? []) { const k = Math.floor(ty.t / 2.6); if (!chunks.has(k)) chunks.set(k, []); chunks.get(k).push(ty); }
    let tinyTris = 0; for (const [k, list] of chunks) { if (token !== state.token) return; const m = buildTiny(list, k * 2.6, state.P, plan, T.q);
      if (m.petal?.count) { const g = instancedGeometry(THREE, modelBuffers(THREE, m.petal), 1), mesh = new THREE.Mesh(g, petals); mesh.frustumCulled = false; mesh.name = 'bloom-tiny'; tinyTris += m.petal.tris ?? 0; sites.push({ site: { t: k * 2.6, p: [0, 0, 0] }, meshes: [mesh], threads: null, item: { x: 0, y: 0, z: 0, scale: 1, yaw: 0, g: 0, fade: 1, seed: 4 + (k % 97) / 1000 } }); } }
    siteTris += tinyTris;
    botany.materials.refreshTables(); botany.materials.refreshPetals(); const t4 = now();
    const shadows = (o.shadows ?? state.P.shadows) && tierName !== 'phone';
    for (const m of [stems, leaves, ...sites.flatMap((s) => s.meshes)]) { m.castShadow = !!shadows; m.receiveShadow = false; m.userData.growth = true; }
    api.phase = 'prewarm'; const tw = now(); await prewarm(env.renderer, o.camera, [stems, leaves, ...(sites[0]?.meshes ?? [])]); const prewarmMs = Math.round(now() - tw); if (token !== state.token) return;
    disposeParts(); group.add(stems, leaves); for (const s of sites) { group.add(...s.meshes); if (s.threads) group.add(s.threads.mesh); }
    state.parts = { stems, leaves, SG, LG, smat, lmat, sites, plan };
    api.tris = SG.tris + LG.tris + siteTris; api.plan = plan;
    api.stats = { ...plan.stats, heads, sites: sites.length, drawCalls: 2 + sites.reduce((a, s) => a + s.meshes.length, 0), stemVerts: SG.verts, stemTris: SG.tris, leafTris: LG.tris, siteVerts, siteTris, bytes: SG.bytes,
      surfaceMs: Math.round(t1 - t0), planMs: Math.round(t2 - t1), geoMs: Math.round(t3 - t2), flowerMs: Math.round(t4 - t3), prewarmMs, totalMs: Math.round(now() - t0), tEnd: +plan.tEnd.toFixed(1), surface: S.stats, seed: state.seed };
    api.phase = 'drawn';
    if (state.on && !state.pend) setStart(env.wind.U.time.value - (o.instant ? 1e4 : 0)); else hideAll();
  }
  function writeSites() { const p = state.parts; if (!p) return; for (const s of p.sites) { const gv = state.start + 1 + s.site.t; s.item.g = gv > 1e-3 ? gv : -1; s.item.fade = 1; for (const m of s.meshes) { writeInstances(m.geometry, [s.item]); m.visible = true; } s.threads?.setStart(s.item.g); } }
  function setStart(t) { state.start = t; U.start.value = t; if (state.parts) { state.parts.stems.visible = true; state.parts.leaves.visible = true; } writeSites(); }
  function hideAll() { U.start.value = 1e6; const p = state.parts; if (!p) return; for (const s of p.sites) { for (const m of s.meshes) m.visible = false; s.threads?.setStart(-1); } }
  function disposeParts() { const p = state.parts; if (!p) return; group.remove(p.stems, p.leaves); p.SG.g.dispose(); p.LG.g.dispose(); p.smat.dispose(); p.lmat.dispose(); for (const s of p.sites) { for (const m of s.meshes) { group.remove(m); m.geometry.dispose(); } s.threads?.dispose(); } state.parts = null; }
  api.ready = build().then(() => api);
  Object.assign(api, {
    /** on: start growing now (if it is not already growing); off: hide it until the next grow */
    grow(on = true) { state.on = on; if (!state.parts) return api; if (on) { if (state.start == null || U.start.value > 1e5) setStart(env.wind.U.time.value); } else { state.start = null; hideAll(); } return api; },
    /** show the bloom as it is `seconds` after it started (stills, scrubbing) */
    seek(seconds) { state.on = true; setStart(env.wind.U.time.value - seconds); return api; },
    /** grow a new edition: { seed, starts } (starts = [[x, y, z]] points of the surface, e.g. a click); rebuilds, then grows from the start */
    regrow(r = {}) { if (r.seed != null) state.seed = r.seed; if (r.starts !== undefined) state.starts = r.starts; state.on = true; state.start = null; api.ready = build().then(() => api); return api.ready; },
    setParams(patch) {
      const Pn = validateParams(bloomSchema, { ...state.P, ...patch }), structural = Object.keys(bloomSchema).some((k) => !['stem', 'wood', 'leaf', 'leaf2', 'sway', 'tint', 'tintAmount'].includes(k) && Pn[k] !== state.P[k]); state.P = Pn;
      U.stem.value.set(Pn.stem); U.wood.value.set(Pn.wood); U.leaf.value.set(Pn.leaf); U.leaf2.value.set(Pn.leaf2); U.sway.value = Pn.sway; if (botany) botany.flowers.setTint(Pn.tintAmount > 0 ? Pn.tint : null, Pn.tintAmount);
      if (structural) { state.start = null; api.ready = build().then(() => api); }
      return api;
    },
    setSun(dir, color) { if (dir) U.sun.value.set(dir.x ?? dir[0], dir.y ?? dir[1], dir.z ?? dir[2]).normalize(); if (color) U.sunCol.value.set(color); botany?.setSun(U.sun.value, U.sunCol.value); },
    /** wither back: the growth runs backwards (flowers close and sink, leaves roll up, the stems draw back into the root) over `dur` seconds, then it is hidden. Resolves when done. */
    rewind(dur = 2.4) {
      return new Promise((res) => { const a = api.age; if (!state.parts || a == null || a <= 0 || dur <= 0.01) { state.start = null; state.rew = null; hideAll(); res(); return; }
        state.rew?.res(); state.rew = { from: Math.min(a, state.parts.plan.tEnd), w0: env.wind.U.time.value, dur, res }; });
    },
    update(camera, nowT) {
      void camera; void nowT; const w = env.wind.U.time.value;
      // the wind clock wraps every two hours: keep the growth where it was
      if (state.start != null && w < state.lastWind - 100) { if (state.rew) state.rew.w0 -= 7200; setStart(state.start - 7200); }
      state.lastWind = w;
      const r = state.rew; if (r) { const x = clamp((w - r.w0) / r.dur, 0, 1), e = x * x * (3 - 2 * x); setStart(w - r.from * (1 - e)); if (x >= 1) { state.rew = null; state.start = null; hideAll(); r.res(); } }
      // the vines start when the front reaches their roots; leaving, the bloom withers back when the front reaches it
      const pd = state.pend; if (pd && state.parts) {
        if (pd.at == null) { const pl = state.parts.plan; pd.at = pd.mode === 'in' ? Math.min(...pl.roots.map((q) => pd.arrival(q[0], q[2]))) : pd.arrival(pl.centre[0], pl.centre[2]); }
        if (pd.clock() >= pd.at) { state.pend = null; if (pd.mode === 'in') setStart(w); else api.rewind(1.8); }
      }
    },
    /* arrival(x, z) -> seconds of the front, clock() -> seconds since the switch began */
    ripple: {
      start(arrival, mode, clock) { state.pend = { arrival, mode, clock, at: null }; if (mode === 'in') { state.on = true; state.start = null; hideAll(); } },
      end(mode) { state.pend = null; if (mode === 'in') { state.on = true; if (state.parts && (state.start == null || U.start.value > 1e5)) setStart(env.wind.U.time.value); } else if (!state.rew) { state.start = null; hideAll(); } },
    },
    step() {},
    dispose() { state.token++; disposeParts(); if (ownBotany) botany?.dispose?.(); group.removeFromParent(); },
  });
  Object.defineProperties(api, { params: { get: () => state.P }, seed: { get: () => state.seed }, botany: { get: () => botany }, tier: { get: () => tierName },
    age: { get: () => (state.start == null ? null : env.wind.U.time.value - state.start) }, duration: { get: () => state.parts?.plan.tEnd ?? null } });
  return api;
}

/**
 * bloomOver(meshes, params, opts) -> a handle with growOver's shape ({ id, group, ready, impl, stats, params, setParams, grow, update, step, dispose, tris }) plus seek / regrow.
 * opts = { THREE, TSL, renderer, wind, colliders, camera, tier, seed, preset, starts, items, where, scale, grown, shadows, sun }. No growth skin is built (the Filament surface is lighter).
 */
export function bloomOver(meshes, params = {}, opts = {}) {
  const env = { THREE: opts.THREE, TSL: opts.TSL, renderer: opts.renderer, colliders: opts.colliders, wind: opts.wind };
  if (!env.wind) throw new Error('bloomOver needs opts.wind (createWind from the recipes core): flowers and leaves keep time by it');
  const impl = createBloom(env, params, { ...opts, target: meshes });
  const h = { id: 'bloom', label: 'Bloom', group: impl.group, impl, time: 0, ready: null, get params() { return impl.params; }, get stats() { return impl.stats; }, get tris() { return impl.tris; } };
  h.ready = impl.ready.then(() => h);
  h.setParams = (patch) => { impl.setParams(patch); return h; }; h.grow = (on = true) => { impl.grow(on); return h; };
  h.seek = (s) => { impl.seek(s); return h; }; h.regrow = (r) => impl.regrow(r).then(() => h);
  h.update = (camera, nowT) => { h.time = nowT; impl.update(camera, nowT); }; h.step = () => {}; h.dispose = () => impl.dispose();
  return h;
}
