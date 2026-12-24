// Filament wrap: curved, branching strands that grow over the surface of ANY scene and draw its forms; lights travel along them and light what is around them. "not wireframes, but curved L-systems that wrapped around the 3D objects of a scene... glowing smooth curved lines with particles running down them". const h = filamentOver(meshes, { color: '#ff2f8e' }, { THREE, TSL, renderer, colliders, tier, groundY }); scene.add(h.group); await h.ready; each frame h.update(camera, now) (or growOver(meshes, 'filament', params, opts): the same growth through the growth registry) How a strand is made (CPU, once, in slices of a few ms so the page keeps drawing): surface growth/filament-surface.js: every mesh welded into one set of triangles; an assembly of many small parts (a model in pieces, a forest) becomes one smooth SHELL around it seeds area-weighted points, seeded per OBJECT; every object gets a tree of its own, except copies of one geometry (a row of lamp posts, a forest), which share one flow and only some of which get a tree of their own; a seed whose cell is already covered waits (even density, whatever the camera) walk a turtle that walks ON the triangles: it crosses an edge by unfolding its heading about the edge, so a strand is smooth on any mesh; its heading follows ONE combed flow per object (coil round it, a pitch that waves with height, risers spiralling up, one slow noise), flat tops swirl, the ground has one slow flow across the scene L-system thick main strands fork at shallow angles into medium strands, then fine hairs that fan out and curl at the ends; arc length is LINEAGE arc length (a child starts at its parent's value at the fork), so the growth and the lights flow from the root of a tree into every branch edges strands peel off sharp edges and curl; thin web threads and thick glass arches join neighbours (never through anything) How it is drawn (GPU): strands ONE shader and one draw for every strand: camera-facing ribbons shaded as glass tubes, at least ~a pixel wide, the fine hairs fading out with distance (detail tiers by distance), trains of lights along the lineage arc, touch springs from the colliders, a staggered eased grow and a ripple hook. 16-bit attributes (32 bytes a vertex). stars ONE shader and one draw: a teal four-pointed star at every fork, growing in with its tree and twinkling light the strands' glow splatted into a small 3D texture once, blurred; the strands light the dark glass around them without a single real light
import { mulberry, hashSeed, clamp } from '../util.js';
import { validateParams } from './kit.js';
import { buildSurface, slicer } from './filament-surface.js';

export const filamentSchema = {
  length:    { type: 'number', default: 12, min: 0.5, max: 30, unit: 'm', desc: 'length of a main strand on a big object (small objects get shorter ones)', group: 'shape', vary: 0.4 },
  density:   { type: 'number', default: 1, min: 0.1, max: 4, desc: 'strands per square metre (the tier budget caps the total)', group: 'shape' },
  branching: { type: 'number', default: 0.45, min: 0, max: 1, desc: 'how often a strand forks', group: 'shape' },
  depth:     { type: 'integer', default: 3, min: 0, max: 4, desc: 'fork levels (L-system depth)', group: 'shape' },
  angle:     { type: 'number', default: 0.32, min: 0.1, max: 1.4, unit: 'rad', desc: 'fork angle', group: 'shape' },
  wrap:      { type: 'number', default: 1, min: 0, max: 1.5, desc: 'how much strands coil around objects', group: 'shape' },
  climb:     { type: 'number', default: 0.7, min: 0, max: 1.5, desc: 'how steeply they climb', group: 'shape' },
  meander:   { type: 'number', default: 0.3, min: 0, max: 1.5, desc: 'curvature wobble and flow noise', group: 'shape' },
  curl:      { type: 'number', default: 0.75, min: 0, max: 1, desc: 'how tightly strand ends curl', group: 'shape' },
  peel:      { type: 'number', default: 0.35, min: 0, max: 1, desc: 'share of strands that peel off into the air at sharp edges', group: 'shape' },
  arches:    { type: 'number', default: 0.04, min: 0, max: 0.3, desc: 'share of trees that throw a thick glass arch to a neighbouring object', group: 'shape' },
  webs:      { type: 'number', default: 0.3, min: 0, max: 1, desc: 'threads spun across gaps', group: 'shape' },
  radius:    { type: 'number', default: 0.024, min: 0.002, max: 0.12, unit: 'm', desc: 'radius of a main strand', group: 'shape' },
  heroes:    { type: 'number', default: 0.12, min: 0, max: 0.5, desc: 'share of thick glass tubes', group: 'shape' },
  lift:      { type: 'number', default: 0.01, min: 0, max: 0.2, unit: 'm', desc: 'gap above the surface', group: 'shape' },
  ground:    { type: 'number', default: 0.3, min: 0, max: 1, desc: 'how much the flat ground is covered', group: 'shape' },
  color:     { type: 'color', default: '#ff2f8e', desc: 'filament colour', group: 'colour' },
  color2:    { type: 'color', default: '#8f4bff', desc: 'second filament colour', group: 'colour' },
  accent:    { type: 'color', default: '#5dffd2', desc: 'the lights, the junction stars, a few threads', group: 'colour' },
  glow:      { type: 'number', default: 1, min: 0, max: 4, desc: 'brightness', group: 'colour' },
  rim:       { type: 'number', default: 1, min: 0, max: 3, desc: 'glass rim', group: 'colour' },
  ink:       { type: 'number', default: 0, min: 0, max: 1, desc: '0 = light on black, 1 = pale glass on white', group: 'colour' },
  stars:     { type: 'number', default: 1, min: 0, max: 3, desc: 'brightness of the junction stars at the forks', group: 'colour' },
  light:     { type: 'number', default: 1, min: 0, max: 3, desc: 'how much the strands light the surfaces around them', group: 'colour' },
  particles: { type: 'number', default: 1, min: 0, max: 3, desc: 'how many lights travel along the strands', group: 'flow' },
  speed:     { type: 'number', default: 0.9, min: 0, max: 8, unit: 'm/s', desc: 'speed of the lights', group: 'flow' },
  trail:     { type: 'number', default: 0.25, min: 0.02, max: 2, unit: 'm', desc: 'length of a light\'s trail', group: 'flow' },
  touch:     { type: 'number', default: 1, min: 0, max: 3, desc: 'how far touch pushes the strands', group: 'touch' },
  budget:    { type: 'number', default: 1, min: 0.1, max: 2, desc: 'x the strand metres of the device tier', group: 'shape' },
  growSpeed: { type: 'number', default: 5, min: 0.5, max: 30, unit: 'm/s', desc: 'how fast a strand grows in', group: 'flow' },
};
export const filamentPresets = {
  filament: {},
  pale:     { color: '#d8cfe6', color2: '#f2e8ef', accent: '#8a7cff', ink: 1, glow: 0.8, rim: 1.2, particles: 0.7, stars: 0.5, light: 0 },
  dense:    { density: 2, branching: 0.75, webs: 0.45, radius: 0.012 },
  sparse:   { density: 0.5, branching: 0.4, length: 8, heroes: 0.2, radius: 0.022 },
  mint:     { color: '#2fffc0', color2: '#3c8cff', accent: '#ff5ab8' },
};
/** strand metres a tier may draw, the ribbon point spacing, the thinnest drawn width, the voxels across a shell */
export const FILAMENT_TIERS = { phone: { metres: 2600, ds: 0.12, minPx: 0.9 }, desktop: { metres: 15000, ds: 0.075, minPx: 0.7 }, high: { metres: 24000, ds: 0.065, minPx: 0.6 } };
const K = 4;

// ------------------------------------------------------------------------------------------------ the surface: triangle adjacency and a walker that crosses edges
export async function triAdjacency(S, slice) {
  const { idx, nt, nv } = S, adj = new Int32Array(nt * 3).fill(-1), map = new Map();
  for (let t = 0; t < nt; t++) {
    for (let k = 0; k < 3; k++) {
      const a = idx[t * 3 + k], b = idx[t * 3 + (k + 1) % 3], key = a < b ? a * nv + b : b * nv + a, e = map.get(key);
      if (e === undefined) map.set(key, t * 3 + k); else if (e >= 0) { adj[t * 3 + k] = (e / 3) | 0; adj[e] = t; map.set(key, -1); }   // a third triangle on one edge stays unlinked (a boundary)
    }
    if ((t & 8191) === 0) await slice();
  }
  return adj;
}
const nrm3 = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; v[0] /= l; v[1] /= l; v[2] /= l; return v; };
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const rotAbout = (v, k, a) => { const c = Math.cos(a), s = Math.sin(a), d = dot3(k, v) * (1 - c), x = cross3(k, v); return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d]; };

export function makeWalker(S, adj) {
  const { P, idx, FN, N } = S, fn = (t) => [FN[t * 3], FN[t * 3 + 1], FN[t * 3 + 2]], pv = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  /** the smooth (vertex) normal at p inside triangle t */
  function normalAt(t, p) {
    const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2], A = pv(a), v0 = [P[b * 3] - A[0], P[b * 3 + 1] - A[1], P[b * 3 + 2] - A[2]], v1 = [P[c * 3] - A[0], P[c * 3 + 1] - A[1], P[c * 3 + 2] - A[2]], v2 = [p[0] - A[0], p[1] - A[1], p[2] - A[2]];
    const d00 = dot3(v0, v0), d01 = dot3(v0, v1), d11 = dot3(v1, v1), d20 = dot3(v2, v0), d21 = dot3(v2, v1), den = d00 * d11 - d01 * d01 || 1e-12;
    const v = clamp((d11 * d20 - d01 * d21) / den, 0, 1), w = clamp((d00 * d21 - d01 * d20) / den, 0, 1), u = Math.max(0, 1 - v - w), out = [0, 0, 0];
    for (let k = 0; k < 3; k++) out[k] = N[a * 3 + k] * u + N[b * 3 + k] * v + N[c * 3 + k] * w;
    const f = fn(t); if (dot3(out, f) < 0.2) return f; return nrm3(out);
  }
  /** move state s = { t, p, d } by L along the surface. onCross(info) is called at every edge crossed; returning false stops there. Returns 'ok' | 'boundary' | 'stop'. */
  function advance(s, L, onCross) {
    for (let guard = 0; guard < 96 && L > 1e-7; guard++) {
      const t = s.t, n = fn(t); let best = Infinity, bk = -1, bm = null;
      for (let k = 0; k < 3; k++) {
        const a = idx[t * 3 + k], b = idx[t * 3 + (k + 1) % 3], e = [P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2]], m = nrm3(cross3(n, e));
        const h = Math.max(0, (s.p[0] - P[a * 3]) * m[0] + (s.p[1] - P[a * 3 + 1]) * m[1] + (s.p[2] - P[a * 3 + 2]) * m[2]), r = dot3(s.d, m);
        if (r < -1e-9) { const sk = h / -r; if (sk < best) { best = sk; bk = k; bm = m; } }
      }
      if (bk < 0 || !(n[0] || n[1] || n[2])) { s.edgeN = n; s.out = s.d.slice(); return 'boundary'; }     // a degenerate triangle: stop here (walking on would leave the surface in a straight line)
      if (best >= L) { s.p[0] += s.d[0] * L; s.p[1] += s.d[1] * L; s.p[2] += s.d[2] * L; return 'ok'; }
      s.p[0] += s.d[0] * best; s.p[1] += s.d[1] * best; s.p[2] += s.d[2] * best; L -= best;
      const t2 = adj[t * 3 + bk], a = idx[t * 3 + bk], b = idx[t * 3 + (bk + 1) % 3];
      if (t2 < 0) { s.edgeN = n; s.out = s.d.slice(); return 'boundary'; }
      let o2 = idx[t2 * 3]; for (let k = 0; k < 3; k++) { const v = idx[t2 * 3 + k]; if (v !== a && v !== b) { o2 = v; break; } }
      const A = pv(a), e = nrm3([P[b * 3] - A[0], P[b * 3 + 1] - A[1], P[b * 3 + 2] - A[2]]), w = [P[o2 * 3] - A[0], P[o2 * 3 + 1] - A[1], P[o2 * 3 + 2] - A[2]], we = dot3(w, e), m2 = nrm3([w[0] - e[0] * we, w[1] - e[1] * we, w[2] - e[2] * we]);
      const bend = Math.acos(clamp(-dot3(bm, m2), -1, 1)), convex = dot3(m2, n) < 0, dOld = s.d.slice(), de = dot3(s.d, e), dm = Math.abs(dot3(s.d, bm));     // bend: 0 flat, pi/2 a box corner, pi a fold
      s.d = nrm3([e[0] * de + m2[0] * dm, e[1] * de + m2[1] * dm, e[2] * de + m2[2] * dm]); s.t = t2; s.p[0] += s.d[0] * 1e-5; s.p[1] += s.d[1] * 1e-5; s.p[2] += s.d[2] * 1e-5;
      if (onCross && onCross({ bend, convex, n1: n, n2: fn(t2), dOld, p: s.p.slice() }) === false) { s.edgeN = n; s.out = dOld; return 'stop'; }
    }
    return 'ok';
  }
  return { advance, normalAt, fn };
}

// ------------------------------------------------------------------------------------------------ strands
const flowAt = (x, y, z, ph) => nrm3([
  Math.sin(x * 0.9 + Math.sin(y * 0.7 + ph) * 1.3 + ph) + 0.5 * Math.sin(z * 1.7 - x * 0.6 + 2.1 * ph),
  Math.sin(y * 0.8 + Math.sin(z * 0.9 + ph * 1.3) * 1.2 + 1.7) + 0.5 * Math.sin(x * 1.5 + y * 0.5),
  Math.sin(z * 0.85 + Math.sin(x * 0.75 + ph * 0.7) * 1.4 + 3.1) + 0.5 * Math.sin(y * 1.6 - z * 0.4 + ph)]);

/** The scale of a scene in 'town metres': the median size of its objects (flat slabs and anything over half the scene left out) / 2.2 m. About 0.7 for a town of houses, 0.3 for a room, 0.05 for a model on a table. */
export function unitOf(S) {
  if (S.unit) return S.unit;
  const ext = Math.max(S.max[0] - S.min[0], S.max[2] - S.min[2], 1e-3), sizes = [];
  for (const ob of S.objects) { const w = ob.max[0] - ob.min[0], h = ob.max[1] - ob.min[1], d = ob.max[2] - ob.min[2], m = Math.max(w, h, d); if (m > ext * 0.5 || h < 0.15 * Math.max(w, d)) continue; sizes.push(m); }
  if (!sizes.length) return clamp(ext / 60, 0.01, 30); sizes.sort((a, b) => a - b); return clamp(sizes[sizes.length >> 1] / 2.2, 0.01, 30);
}
/** a growth skin (skin.js) as a surface, for growOver callers that pass no meshes */
function surfaceFromSkin(skin) {
  const unit = unitOf(skin), ground = skin.ground ?? skin.min[1];
  const objects = skin.objects.map((ob) => { const w = ob.max[0] - ob.min[0], h = ob.max[1] - ob.min[1], d = ob.max[2] - ob.min[2]; return { ...ob, size: Math.max(w, h, d), ground: h < 0.15 * Math.max(w, d) && ob.min[1] < ground + 0.6 * unit, group: null, copies: 1 }; });
  const blocked = (A, B) => { if (!skin.trace) return false; const L = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]), d = [(B[0] - A[0]) / L, (B[1] - A[1]) / L, (B[2] - A[2]) / L], o0 = skin.cell * 1.8; return skin.trace(A[0] + d[0] * o0, A[1] + d[1] * o0, A[2] + d[2] * o0, d[0], d[1], d[2], Math.max(0, L - o0 * 2)) >= 0; };
  const sample = (o) => skin.sample({ ...o, weight: (c) => o.weight({ ny: c.ny, gh: c.gh, rnd: c.rnd }, null) });
  return { P: skin.P, N: skin.N, idx: skin.idx, FN: skin.FN, nt: skin.nt, nv: skin.nv, triObj: skin.triObj, objects, min: skin.min, max: skin.max, unit, ground, sample, blocked, stats: { fromSkin: true } };
}

/**
 * Every strand of a surface: [{ pts, s (lineage), r, n, kind: 0 surface | 1 air (peel, arch) | 2 web | 3 ground, depth, tree, rnd }], the trees [{ root, rnd }] and the forks (junction stars).
 * Budgeted by tier; even coverage; the same surface and seed always give the same strands (nothing depends on the camera).
 */
export async function filamentStrands(S, P, tierName = 'desktop', seed = 1, o = {}) {
  const slice = o.slice ?? slicer(6), objs = S.objects, unit = o.unit ?? unitOf(S), tier = FILAMENT_TIERS[tierName] ?? FILAMENT_TIERS.desktop, adj = await triAdjacency(S, slice), W = makeWalker(S, adj), ds = tier.ds * 1.4 * unit;
  const span = Math.max(unit, Math.hypot(S.max[0] - S.min[0], S.max[2] - S.min[2]) / 80), budget = (o.metres ?? tier.metres) * span * (o.budgetScale ?? 1);   // span: the scale of the drawn points (a wide scene of small things is drawn coarser, for more metres per vertex)
  P = { ...P, length: P.length * unit, radius: P.radius * unit, lift: P.lift * unit };     // every size of the schema is for a scene whose objects are about 2 m (a town); a room or a model on a table scales down
  const ground = S.ground ?? S.min[1], info = objs.map((ob) => ({ c: [(ob.min[0] + ob.max[0]) / 2, (ob.min[1] + ob.max[1]) / 2, (ob.min[2] + ob.max[2]) / 2], size: ob.size ?? Math.max(ob.max[0] - ob.min[0], ob.max[1] - ob.min[1], ob.max[2] - ob.min[2]), base: ob.min[1] }));
  const weight = (c) => (c.ny < -0.45 ? 0 : c.ny > 0.9 && c.gh < 0.25 * unit ? P.ground : 1);
  const Sm = S.sample({ density: 0.6 * P.density / (unit * unit), weight, seed, salt: 31, cap: 40000 });
  const per = objs.map(() => []); for (let i = 0; i < Sm.count; i++) per[Sm.obj[i]].push(i); for (const l of per) l.sort((a, b) => Sm.rnd[a] - Sm.rnd[b]);
  // the first pass: one tree per object, except copies of one geometry (a forest, a row of posts), of which one in sqrt(copies) gets its own (the rest share their flow and the global pass)
  const firsts = [], rest = [];
  for (let oi = 0; oi < per.length; oi++) { const l = per[oi]; if (!l.length) continue; const ob = objs[oi], every = ob.copies >= 12 ? Math.ceil(Math.sqrt(ob.copies)) : 1; if ((ob.seed % every) === 0) firsts.push(l[0]); else rest.push(l[0]); for (let j = 1; j < l.length; j++) rest.push(l[j]); }
  rest.sort((a, b) => Sm.rnd[a] - Sm.rnd[b]);
  const seeds = [...firsts, ...rest, ...rest];   // the second copy of the rest: seeds skipped as crowded on the first pass get their turn when the budget allows
  const GS = 1.5 * unit, grid = new Map(), gkey = (x, y, z) => `${Math.floor(x / GS)},${Math.floor(y / GS)},${Math.floor(z / GS)}`;
  const cover = new Map(), COVER_MAX = 16;
  const addGrid = (p, si) => { const k = gkey(p[0], p[1], p[2]); cover.set(k, (cover.get(k) ?? 0) + 1); let e = grid.get(k); if (!e) grid.set(k, (e = [])); if (e.length < 24) e.push([p[0], p[1], p[2], si]); };
  const strands = [], trees = []; let metres = 0;
  const off = (r) => r * 1.15 + P.lift;

  // The flow every strand of one object follows (copies of one geometry share it), so neighbours run parallel and sweep together like combed hair.
  const fields = new Map(), gph = (seed % 97) * 0.37;
  const fieldOf = (oi) => { const key = objs[oi].group ?? oi; let f = fields.get(key); if (!f) { const r = mulberry(hashSeed(String(objs[oi].group ?? objs[oi].id), seed * 31 + 7)); f = { spin: r() < 0.5 ? -1 : 1, pitch: (r() * 2 - 0.9) * 0.8, ph: r() * 40, wave: 0.4 + r() * 0.8, wl: (0.35 + r() * 0.5) / unit }; fields.set(key, f); } return f; };
  function desired(p, n, oi, onGround, jit = 0) {
    if (onGround) { const fl = flowAt(p[0] * 0.11 / unit, gph, p[2] * 0.11 / unit, gph); return [fl[0], 0, fl[2]]; }
    const F = fieldOf(oi), ob = info[oi];
    if (Math.abs(n[1]) > 0.9) { const rx = p[0] - ob.c[0], rz = p[2] - ob.c[2], rl = Math.hypot(rx, rz) || 1, fl = flowAt(p[0] * 0.2 / unit, F.ph, p[2] * 0.2 / unit, F.ph); return [(-rz / rl) * F.spin + fl[0] * 0.3, 0, (rx / rl) * F.spin + fl[2] * 0.3]; }
    const wr = nrm3(cross3(n, [0, 1, 0])), up = nrm3([-n[0] * n[1], 1 - n[1] * n[1], -n[2] * n[1]]), pitch = F.pitch + jit + F.wave * Math.sin(p[1] * F.wl + F.ph) * 0.9, fl = flowAt(p[0] * 0.16 / unit, p[1] * 0.16 / unit, p[2] * 0.16 / unit, F.ph);
    return [0, 1, 2].map((k) => wr[k] * F.spin * P.wrap + up[k] * pitch * P.climb + fl[k] * P.meander * 0.5);
  }
  // the ground as one surface even where it is many tiles: upward triangles of flat objects in a grid, so a strand that reaches a tile's edge (or the foot of a wall) carries on next door
  const GG = 1.2 * unit, gIndex = new Map();
  for (let t = 0; t < S.nt; t++) {
    if (!objs[S.triObj[t]].ground || S.FN[t * 3 + 1] < 0.9) continue; let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (let k = 0; k < 3; k++) { const v = S.idx[t * 3 + k]; x0 = Math.min(x0, S.P[v * 3]); x1 = Math.max(x1, S.P[v * 3]); z0 = Math.min(z0, S.P[v * 3 + 2]); z1 = Math.max(z1, S.P[v * 3 + 2]); }
    if ((Math.floor(x1 / GG) - Math.floor(x0 / GG) + 1) * (Math.floor(z1 / GG) - Math.floor(z0 / GG) + 1) > 40000) continue;
    for (let i = Math.floor(x0 / GG); i <= Math.floor(x1 / GG); i++) for (let j = Math.floor(z0 / GG); j <= Math.floor(z1 / GG); j++) { const k = i + ',' + j; let e = gIndex.get(k); if (!e) gIndex.set(k, (e = [])); e.push(t); }
    if ((t & 4095) === 0) await slice();
  }
  function groundAt(x, z, yRef) {
    const e = gIndex.get(Math.floor(x / GG) + ',' + Math.floor(z / GG)); if (!e) return null; let best = null, bd = 0.35 * unit; const Q = S.P;
    for (const t of e) { const a = S.idx[t * 3], b = S.idx[t * 3 + 1], c = S.idx[t * 3 + 2], ax = Q[a * 3], az = Q[a * 3 + 2], bx = Q[b * 3], bz = Q[b * 3 + 2], cx = Q[c * 3], cz = Q[c * 3 + 2];
      const den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(den) < 1e-12) continue; const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / den, l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / den, l3 = 1 - l1 - l2;
      if (l1 < -1e-4 || l2 < -1e-4 || l3 < -1e-4) continue; const y = Q[a * 3 + 1] * l1 + Q[b * 3 + 1] * l2 + Q[c * 3 + 1] * l3, dy = Math.abs(y - yRef); if (dy < bd) { bd = dy; best = { t, p: [x, y, z] }; } }
    return best;
  }

  // one strand: walk from state, push children onto the queue. Returns the strand or null.
  const FORK_GAP = [1.3, 0.65, 0.35, 0.3, 0.3], STEER = 2.4, MAXTURN = 0.13;
  function walk(task, queue) {
    const { tree, depth, rng } = task, s = { t: task.t, p: task.p.slice(), d: task.d.slice() }, pts = [], sl = [], rad = [], nr = []; let oi = S.triObj[task.t], onGround = !!task.ground;
    let dist = 0, nextFork = (0.6 + 0.8 * rng()) * FORK_GAP[depth] * unit / (0.4 + P.branching), stop = null;
    const rAt = (u) => task.r * (1 - 0.8 * Math.pow(u, 1.8));
    const record = (p, t, u) => { const n = W.normalAt(t, p), r = rAt(u), q = [p[0] + n[0] * off(r), p[1] + n[1] * off(r), p[2] + n[2] * off(r)]; pts.push(q); nr.push(n); sl.push(task.s0 + dist); rad.push(r); };
    record(s.p, s.t, 0);
    const onCross = (c) => {
      if (c.bend < 0.2 || onGround) return true;
      if (c.convex && c.bend > 0.75 && rng() < P.peel * (depth ? 0.5 : 0.25) * 0.5 && dist > 0.4 * unit) { stop = 'peel'; return false; }
      if (!c.convex && c.bend > 2.4) { stop = 'end'; return false; }           // folded back on itself (a thin sheet): end
      return true;
    };
    const toGround = (dir) => {   // off the edge of a ground tile, or down the foot of a wall: carry on over the ground next door
      if (depth > 1 || (!onGround && rng() > 0.6)) return false; const h = nrm3([dir[0], 0, dir[2]]), q = [s.p[0] + h[0] * 0.06 * unit, s.p[1], s.p[2] + h[2] * 0.06 * unit], g = groundAt(q[0], q[2], onGround ? s.p[1] : info[oi].base);
      if (!g || g.t === s.t) return false; s.t = g.t; s.p = g.p; s.d = h; onGround = true; oi = S.triObj[g.t]; return true;
    };
    while (dist < task.len && !stop) {
      const n = W.fn(s.t), u = dist / task.len;
      let des = desired(s.p, n, oi, onGround, task.jit ?? 0); const dn = dot3(des, n); des = [des[0] - n[0] * dn, des[1] - n[1] * dn, des[2] - n[2] * dn];
      const ang = Math.hypot(des[0], des[1], des[2]) > 1e-4 ? Math.atan2(dot3(n, cross3(s.d, des)), dot3(s.d, des)) : 0, tip = depth > 0 && u > 0.85 ? P.curl * 9 * ((u - 0.85) / 0.15) ** 2 * tree.curlSign / unit * ds : 0;
      const turn = clamp(ang * STEER * ds / unit, -MAXTURN, MAXTURN) * (depth ? 0.8 : 1) + clamp(tip, -0.45, 0.45);
      s.d = nrm3(rotAbout(s.d, n, turn)); const dn2 = dot3(s.d, n); s.d = nrm3([s.d[0] - n[0] * dn2, s.d[1] - n[1] * dn2, s.d[2] - n[2] * dn2]);
      const res = W.advance(s, ds, onCross); dist += ds;
      if (res === 'boundary') { if (toGround(s.out ?? s.d)) { record(s.p, s.t, Math.min(1, dist / task.len)); continue; } stop = 'edge'; record(s.p, s.t, Math.min(1, dist / task.len)); break; }
      if (res === 'stop') { record(s.p, s.t, Math.min(1, dist / task.len)); break; }
      if (!onGround && s.p[1] < info[oi].base + 0.04 * unit && s.d[1] < -0.2) { const wn = W.fn(s.t); if (toGround([wn[0] + s.d[0] * 0.3, 0, wn[2] + s.d[2] * 0.3])) { record(s.p, s.t, Math.min(1, dist / task.len)); continue; } stop = 'end'; break; }   // the foot of a wall: a root onto the ground
      if (n[1] < -0.5 && s.p[1] < info[oi].base + 0.3 * unit) { stop = 'end'; break; }                                                           // under the object: stop
      record(s.p, s.t, Math.min(1, dist / task.len));
      if (depth < P.depth && dist >= nextFork && task.len - dist > 0.3 * unit && rng() < (0.3 + 0.6 * P.branching) * (depth ? 0.5 + u : 1)) {          // the L-system fork: shallow, thinner, shorter; the fine hairs gather near the ends
        const side = rng() < 0.5 ? -1 : 1, a = P.angle * (0.6 + 0.6 * rng()) * side, cd = nrm3(rotAbout(s.d, W.fn(s.t), a)), rem = task.len - dist;
        const len = depth === 0 ? rem * (0.45 + 0.3 * rng()) : depth === 1 ? Math.min(rem * 0.6, 1.6 * unit) * (0.6 + 0.4 * rng()) : Math.min(rem * 0.5, 0.7 * unit) * (0.5 + 0.5 * rng());
        queue.push({ t: s.t, p: s.p.slice(), d: cd, depth: depth + 1, jit: (task.jit ?? 0) + (rng() - 0.5) * 0.3, s0: task.s0 + dist, len: len + 0.2 * unit, r: rAt(u) * 0.52, tree, ground: onGround, rng: mulberry(hashSeed('fork', (tree.seed + strands.length * 977 + queue.length * 131) >>> 0)) });
        nextFork = dist + (0.6 + 0.8 * rng()) * FORK_GAP[depth] * unit / (0.4 + P.branching) * (depth ? 1.4 - u : 1);
      }
    }
    if (pts.length < 3) return null;
    return { pts, s: sl, r: rad, n: nr, kind: onGround || task.ground ? 3 : 0, depth, tree: tree.i, rnd: tree.rnd, end: stop, out: s.out ?? s.d.slice(), edgeN: s.edgeN ?? W.fn(s.t) };
  }
  // a strand peeling off into the air at an edge: it carries on past the edge and curls outward into a tightening spiral
  function peelTail(st, rng) {
    const last = st.pts.at(-1), n0 = st.edgeN, h0 = nrm3(st.out.slice()), L = (0.25 + rng() * 0.7 * (st.depth ? 0.7 : 1)) * unit, r0 = st.r.at(-1) * 1.05, ax0 = nrm3(cross3(h0, n0)), pts = [last.slice()], s = [st.s.at(-1)], r = [r0];
    let h = h0, p = last.slice(), d = 0, ax = ax0; const twist = (rng() - 0.5) * 3, k1 = 3 + rng() * 6;
    while (d < L) { const u = d / L, k = (1.2 + k1 * u * u) * (0.6 + 0.4 * P.curl) / unit; h = nrm3(rotAbout(h, ax, k * ds * 0.8)); ax = nrm3(rotAbout(ax, h, twist * ds / unit)); p = [p[0] + h[0] * ds * 0.8, p[1] + h[1] * ds * 0.8, p[2] + h[2] * ds * 0.8]; d += ds * 0.8; pts.push(p); s.push(st.s.at(-1) + d); r.push(r0 * (1 - 0.85 * u)); }
    return { pts, s, r, kind: 1, depth: st.depth + 1, tree: st.tree, rnd: st.rnd };
  }
  // a web thread from the end of a strand to a point of another strand, sagging a little, never through anything
  function web(st, rng) {
    const A = st.pts.at(-1), out = st.out, cands = [], R = 3.2;
    for (let i = -3; i <= 3; i++) for (let j = -2; j <= 2; j++) for (let k = -3; k <= 3; k++) { const e = grid.get(`${Math.floor(A[0] / GS) + i},${Math.floor(A[1] / GS) + j},${Math.floor(A[2] / GS) + k}`); if (e) for (const q of e) cands.push(q); }
    let best = null, bs = -1e9;
    for (const q of cands) { if (q[3] === st.self) continue; const dx = q[0] - A[0], dy = q[1] - A[1], dz = q[2] - A[2], L = Math.hypot(dx, dy, dz); if (L < 0.7 * unit || L > R * unit) continue; const fw = (dx * out[0] + dy * out[1] + dz * out[2]) / L, sc = fw * 1.2 + rng() * 0.8 - Math.abs(L / unit - 2) * 0.15; if (sc > bs) { bs = sc; best = q; } }
    if (!best || bs < -0.2) return null;
    const B = [best[0], best[1], best[2]], L = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]); if (S.blocked(A, B, 0.12)) return null;
    const n = Math.max(6, Math.ceil(L / (ds * 1.2))), sag = (0.04 + 0.08 * rng()) * L, pts = [], s = [], r = [], rr = Math.max(0.0025 * unit, st.r.at(-1) * 0.4);
    for (let i = 0; i <= n; i++) { const u = i / n, y = -sag * 4 * u * (1 - u); pts.push([A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u + y, A[2] + (B[2] - A[2]) * u]); s.push(st.s.at(-1) + u * L); r.push(rr * (1 - 0.3 * Math.sin(Math.PI * u))); }
    return { pts, s, r, kind: 2, depth: st.depth + 1, tree: st.tree, rnd: st.rnd };
  }

  const t0 = performance.now(); let groundMetres = 0;
  const used = new Uint8Array(Sm.count), second = firsts.length + rest.length;
  for (let k = 0; k < seeds.length && metres < budget; k++) {
    const i = seeds[k], oi = Sm.obj[i], ob = objs[oi], oinf = info[oi], gnd = ob.ground && Sm.nrm[i * 3 + 1] > 0.9; if (used[i] || (gnd && groundMetres > budget * 0.16)) continue;   // the ground: a sparse, slow flow (at most a sixth of the strands)
    if (k >= firsts.length && k < second && (cover.get(gkey(Sm.pos[i * 3], Sm.pos[i * 3 + 1], Sm.pos[i * 3 + 2])) ?? 0) > COVER_MAX) continue; used[i] = 1;
    const rng = mulberry(hashSeed(ob.id, (seed * 7919 + k * 31337) | 0)), rnd = rng();
    const tree = { i: trees.length, obj: oi, rnd, seed: (ob.seed ^ (k * 2654435761)) >>> 0, curlSign: rng() < 0.5 ? -1 : 1, root: [Sm.pos[i * 3], Sm.pos[i * 3 + 1], Sm.pos[i * 3 + 2]] };
    const n = [Sm.nrm[i * 3], Sm.nrm[i * 3 + 1], Sm.nrm[i * 3 + 2]], des = desired(tree.root, n, oi, gnd), dn = dot3(des, n), d0 = nrm3([des[0] - n[0] * dn + (rng() - 0.5) * 0.3, des[1] - n[1] * dn + (rng() - 0.5) * 0.3, des[2] - n[2] * dn + (rng() - 0.5) * 0.3]);
    const dn0 = dot3(d0, n); for (let q = 0; q < 3; q++) d0[q] -= n[q] * dn0; nrm3(d0);
    const big = ob.shell ? clamp(oinf.size / (6 * unit), 1, 4) : 1;   // a shell around an assembly: longer and a little thicker strands, so they draw the whole form
    const sizeK = gnd ? 1.3 : clamp(oinf.size / (6 * unit), 0.25, ob.shell ? 2.5 : 1.5), hero = !gnd && rng() < P.heroes, r0 = P.radius * (gnd ? 0.8 : 1.8) * (0.8 + 0.4 * rng()) * (hero ? 1.8 + rng() * 1.2 : 1) * Math.sqrt(big);
    const hf = (Sm.pos[i * 3 + 1] - ob.min[1]) / Math.max(1e-3, ob.max[1] - ob.min[1]), riser = !gnd && hf < 0.35 && rng() < 0.38, jit = riser ? (1 + rng() * 0.9) * (rng() < 0.85 ? 1 : -1) : (rng() - 0.5) * 0.9;
    const queue = [{ t: Sm.tri[i], p: tree.root.slice(), d: d0, depth: 0, jit, s0: 0, len: P.length * (0.7 + 0.6 * rng()) * sizeK * (riser ? 1.3 : 1), r: r0, tree, rng, ground: gnd }];
    trees.push(tree); let made = 0;
    while (queue.length && made < 60) {
      const task = queue.shift(), st = walk(task, queue); if (!st) continue; made++;
      st.self = strands.length; strands.push(st); for (let j = 0; j < st.pts.length; j += 4) addGrid(st.pts[j], st.self); const m = st.s.at(-1) - st.s[0]; metres += m; if (st.kind === 3) groundMetres += m;
      if (st.kind === 3) continue;
      if (st.end === 'peel' || st.end === 'edge') { if (rng() < 0.6) { const pt = peelTail(st, task.rng); strands.push(pt); metres += pt.s.at(-1) - pt.s[0]; } }
      else if (st.depth >= 2 && rng() < 0.12 * P.curl) { const pt = peelTail(st, task.rng); strands.push(pt); metres += pt.s.at(-1) - pt.s[0]; }
      if (st.depth >= 1 && rng() < P.webs * 0.25) { const w = web(st, task.rng); if (w) { strands.push(w); metres += w.s.at(-1) - w.s[0]; } }
    }
    await slice();
  }
  // arches: a few thick glass tubes leave one object and land on a neighbour, arching through the air; never through anything
  const ar = mulberry(hashSeed('arches', seed)), nArch = Math.round(trees.length * P.arches); let arches = 0;
  for (let tries = 0; arches < nArch && tries < nArch * 10 && strands.length; tries++) {
    const st = strands[Math.floor(ar() * strands.length)]; if (st.kind !== 0 || st.depth > 1 || !st.n) continue;
    const j = Math.floor(ar() * st.pts.length), A = st.pts[j], nA = st.n[j]; if (nA[1] < -0.3) continue;
    const oa = trees[st.tree].obj, cands = []; for (let i = -4; i <= 4; i++) for (let jj = -2; jj <= 3; jj++) for (let k = -4; k <= 4; k++) { const e = grid.get(`${Math.floor(A[0] / GS) + i},${Math.floor(A[1] / GS) + jj},${Math.floor(A[2] / GS) + k}`); if (e) for (const q of e) cands.push(q); }
    let B = null, nB = null, bs = -1e9;
    for (const q of cands) { const sq = strands[q[3]]; if (!sq || sq.kind !== 0 || trees[sq.tree].obj === oa) continue; const L = Math.hypot(q[0] - A[0], q[1] - A[1], q[2] - A[2]); if (L < 1.5 * unit || L > 6 * unit) continue; const sc = ar() - Math.abs(L / unit - 3.5) * 0.15; if (sc > bs) { bs = sc; B = q; nB = sq.n?.[Math.min(sq.n.length - 1, Math.round(sq.pts.length * ar()))] ?? [0, 1, 0]; } }
    if (!B) continue;
    const L = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]), h = L * (0.3 + 0.3 * ar()), c1 = [A[0] + nA[0] * h * 0.7, A[1] + nA[1] * h * 0.7 + h * 0.6, A[2] + nA[2] * h * 0.7], c2 = [B[0] + nB[0] * h * 0.7, B[1] + nB[1] * h * 0.7 + h * 0.6, B[2] + nB[2] * h * 0.7];
    const n = Math.max(8, Math.ceil(L * 1.6 / ds)), pts = [], sl = [], rad = [], r0 = P.radius * (1.6 + 1.6 * ar()); let acc = 0;
    for (let i = 0; i <= n; i++) { const u = i / n, a = (1 - u) ** 3, b = 3 * (1 - u) ** 2 * u, c = 3 * (1 - u) * u * u, d = u ** 3, q = [0, 1, 2].map((kk) => A[kk] * a + c1[kk] * b + c2[kk] * c + B[kk] * d); if (pts.length) acc += Math.hypot(q[0] - pts.at(-1)[0], q[1] - pts.at(-1)[1], q[2] - pts.at(-1)[2]); pts.push(q); sl.push(st.s[j] + acc); rad.push(r0 * (0.55 + 0.45 * Math.sin(Math.PI * u) ** 0.5)); }
    let ok = true; for (let i = 0; i < n && ok; i += 2) if (S.blocked(pts[i], pts[Math.min(n, i + 2)], i < n * 0.12 || i > n * 0.86 ? 0.45 : 0)) ok = false;
    if (!ok) continue; strands.push({ pts, s: sl, r: rad, kind: 1, depth: st.depth + 1, tree: st.tree, rnd: st.rnd }); metres += acc; arches++;
  }
  return { strands, trees, unit, span, arches, groundObjects: objs.filter((ob) => ob.ground).length, metres: Math.round(metres), ms: Math.round(performance.now() - t0), seeds: seeds.length };
}

// ------------------------------------------------------------------------------------------------ geometry: ribbons in half floats, the junction stars, the light grid
// 16-bit normalized attributes (three r170's float16 vertex attributes draw nothing on WebGPU; snorm16 / unorm16 do): the tangent and side in [-1, 1], the rest scaled into [0, 1]
const S16 = (x) => Math.max(-32767, Math.min(32767, Math.round(x * 32767))), U16 = (x) => Math.max(0, Math.min(65535, Math.round(x * 65535))), KD = 32, ARR = 40;
/** the strands resampled at even spacing and smoothed (kept off the surface), into ribbon geometry (2 vertices per point); position float32, the rest 16-bit (32 bytes a vertex) */
async function ribbonGeometry(THREE, res, ds, slice) {
  const { strands, trees } = res, polys = [], unit = res.unit ?? 1; ds *= res.span ?? unit;
  let nPts = 0, sTop = 1e-3, rTop = 1e-6;
  for (const st of strands) {
    const src = st.pts, cum = [0]; for (let i = 1; i < src.length; i++) cum.push(cum[i - 1] + Math.hypot(src[i][0] - src[i - 1][0], src[i][1] - src[i - 1][1], src[i][2] - src[i - 1][2]));
    const L = cum.at(-1); if (L < ds * 1.5) continue; const n = Math.max(3, Math.round(L / ds) + 1), out = [], sOut = [], rOut = []; let j = 0;
    for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * L; while (j < src.length - 2 && cum[j + 1] < x) j++; const u = clamp((x - cum[j]) / Math.max(cum[j + 1] - cum[j], 1e-9), 0, 1); out.push([0, 1, 2].map((k) => src[j][k] + (src[j + 1][k] - src[j][k]) * u)); sOut.push(st.s[j] + (st.s[j + 1] - st.s[j]) * u); rOut.push(st.r[j] + (st.r[j + 1] - st.r[j]) * u); }
    // smooth (the corners of folds become round), then push each point back off the surface along the original normal where it sank
    const nrmAt = st.n ? (i) => { const x = (i / (n - 1)) * (st.n.length - 1), a = Math.floor(x); return st.n[Math.min(a, st.n.length - 1)]; } : null;
    for (let it = 0; it < 3; it++) { const prev = out.map((p) => p.slice()); for (let i = 1; i < n - 1; i++) for (let k = 0; k < 3; k++) out[i][k] = prev[i][k] * 0.5 + (prev[i - 1][k] + prev[i + 1][k]) * 0.25;
      if (nrmAt) for (let i = 1; i < n - 1; i++) { const nn = nrmAt(i), d = (out[i][0] - prev[i][0]) * nn[0] + (out[i][1] - prev[i][1]) * nn[1] + (out[i][2] - prev[i][2]) * nn[2]; if (d < 0) for (let k = 0; k < 3; k++) out[i][k] -= nn[k] * d; } }
    polys.push({ st, pts: out, s: sOut, r: rOut }); nPts += n; for (let i = 0; i < n; i++) { sTop = Math.max(sTop, sOut[i] / unit); rTop = Math.max(rTop, rOut[i]); } await slice();
  }
  const sScale = sTop * 1.001, rScale = rTop * 1.001, NV = nPts * 2, pos = new Float32Array(NV * 3), T4 = new Int16Array(NV * 4), A4 = new Uint16Array(NV * 4), B2 = new Uint16Array(NV * 2), treeOf = new Uint32Array(NV), index = new Uint32Array((nPts - polys.length) * 6);
  const forks = [];   // junction stars: [x, y, z, lineage s, rnd, size, tree, depth]
  let v = 0, ii = 0, sMax = 0, pc = 0;
  for (const pl of polys) {
    const { st, pts, s, r } = pl, n = pts.length, v0 = v, kd = U16((st.kind + 4 * st.depth) / KD), rh = U16(st.rnd);
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], t = nrm3([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), along = U16(i / (n - 1)), sh = U16(s[i] / unit / sScale), rr = U16(r[i] / rScale), tx = S16(t[0]), ty = S16(t[1]), tz = S16(t[2]);
      for (const side of [-1, 1]) { pos[v * 3] = pts[i][0]; pos[v * 3 + 1] = pts[i][1]; pos[v * 3 + 2] = pts[i][2]; T4[v * 4] = tx; T4[v * 4 + 1] = ty; T4[v * 4 + 2] = tz; T4[v * 4 + 3] = S16(side); A4[v * 4] = sh; A4[v * 4 + 1] = rr; A4[v * 4 + 2] = rh; A4[v * 4 + 3] = along; B2[v * 2] = kd; B2[v * 2 + 1] = 0; treeOf[v] = st.tree; v++; }
      sMax = Math.max(sMax, s[i] / unit);
    }
    for (let i = 0; i < n - 1; i++) { const a = v0 + i * 2; index[ii++] = a; index[ii++] = a + 2; index[ii++] = a + 1; index[ii++] = a + 1; index[ii++] = a + 2; index[ii++] = a + 3; }
    if (st.kind === 0 && (st.depth === 1 || (st.depth === 2 && st.rnd * 7.3 % 1 < 0.25))) forks.push([pts[0][0], pts[0][1], pts[0][2], s[0] / unit, st.rnd, r[0] / 0.52, st.tree, st.depth]);
    if ((++pc & 127) === 0) await slice();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aT', new THREE.BufferAttribute(T4, 4, true)); g.setAttribute('aA', new THREE.BufferAttribute(A4, 4, true));
  const aB = new THREE.BufferAttribute(B2, 2, true); aB.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aB', aB); g.setIndex(new THREE.BufferAttribute(index.subarray(0, ii), 1)); g.computeBoundingSphere(); g.boundingSphere.radius += 1;
  return { g, treeOf, sMax, sScale, rScale, verts: v, tris: ii / 3, forks, roots: trees.map((t) => t.root), polys, bytes: pos.byteLength + T4.byteLength + A4.byteLength + B2.byteLength + ii * 4 };
}

// the light the strands throw on what is around them: one small 3D texture per page, shared by every 'void' surface (lens/materials.js), filled by the Filament wrap that is on
const LIGHT = { tex: null, U: null, owner: null }, LG = [64, 32, 64];
/** TSL: the strands' light at a world position (vec3), for a surface material; zero until a Filament wrap has filled it */
export function filamentLight(THREE, TSL, p) {
  if (!LIGHT.tex) { const t = new THREE.Data3DTexture(new Uint8Array(LG[0] * LG[1] * LG[2] * 4), LG[0], LG[1], LG[2]); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.unpackAlignment = 1; t.needsUpdate = true; LIGHT.tex = t;
    LIGHT.U = { lo: TSL.uniform(new THREE.Vector3(0, -1e4, 0)), size: TSL.uniform(new THREE.Vector3(1, 1, 1)), k: TSL.uniform(0) }; }
  const uvw = TSL.nodeObject(p).sub(LIGHT.U.lo).div(LIGHT.U.size), inBox = TSL.step(0, uvw.x).mul(TSL.step(uvw.x, 1)).mul(TSL.step(0, uvw.y)).mul(TSL.step(uvw.y, 1)).mul(TSL.step(0, uvw.z)).mul(TSL.step(uvw.z, 1));
  return TSL.texture3D(LIGHT.tex, uvw).rgb.mul(LIGHT.U.k).mul(inBox);
}
async function lightGrid(res, R, P, slice) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const pl of R.polys) for (let i = 0; i < pl.pts.length; i += 4) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pl.pts[i][k]); hi[k] = Math.max(hi[k], pl.pts[i][k]); }
  const pad = 2 * res.unit; for (let k = 0; k < 3; k++) { lo[k] -= pad; hi[k] += pad; }
  const [nx, ny, nz] = LG, f = new Float32Array(nx * ny * nz * 3), c1 = hexRgb(P.color), c2 = hexRgb(P.color2), sz = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
  for (const pl of R.polys) {
    const st = pl.st, w = Math.min(3, (st.depth <= 1 ? 1 : 0.35) * (pl.r[0] / Math.max(1e-6, P.radius * res.unit))) * (st.kind === 3 ? 0.5 : 1), mx = clamp((((st.rnd * 3.7) % 1) - 0.25) / 0.5, 0, 1), col = [0, 1, 2].map((k) => c1[k] + (c2[k] - c1[k]) * mx);
    for (let i = 0; i < pl.pts.length; i += 3) { const p = pl.pts[i], x = (p[0] - lo[0]) / sz[0] * nx - 0.5, y = (p[1] - lo[1]) / sz[1] * ny - 0.5, z = (p[2] - lo[2]) / sz[2] * nz - 0.5, i0 = Math.floor(x), j0 = Math.floor(y), k0 = Math.floor(z), fx = x - i0, fy = y - j0, fz = z - k0;
      for (let c = 0; c < 8; c++) { const ii = i0 + (c & 1), jj = j0 + ((c >> 1) & 1), kk = k0 + ((c >> 2) & 1); if (ii < 0 || jj < 0 || kk < 0 || ii >= nx || jj >= ny || kk >= nz) continue; const ww = w * ((c & 1) ? fx : 1 - fx) * (((c >> 1) & 1) ? fy : 1 - fy) * (((c >> 2) & 1) ? fz : 1 - fz), o = ((kk * ny + jj) * nx + ii) * 3; f[o] += col[0] * ww; f[o + 1] += col[1] * ww; f[o + 2] += col[2] * ww; } }
    await slice();
  }
  // three box blurs, one axis each (the light spreads a few cells), then a soft curve into bytes
  const tmp = new Float32Array(f.length), blur = (axis, rad) => { const st = axis === 0 ? 1 : axis === 1 ? nx : nx * ny, n = LG[axis]; tmp.set(f);
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = [i, j, k][axis], base = (k * ny + j) * nx + i; for (let c = 0; c < 3; c++) { let s = 0, m = 0; for (let d = -rad; d <= rad; d++) { const qq = q + d; if (qq < 0 || qq >= n) continue; s += tmp[(base + d * st) * 3 + c]; m++; } f[base * 3 + c] = s / m; } } };
  for (const ax of [0, 1, 2]) { blur(ax, 1); await slice(); }
  let mxv = 0; for (let i = 0; i < f.length; i++) mxv = Math.max(mxv, f[i]); const sc = mxv > 0 ? 1 / mxv : 0, bytes = new Uint8Array(nx * ny * nz * 4);
  for (let q = 0; q < nx * ny * nz; q++) for (let c = 0; c < 3; c++) { const x = f[q * 3 + c] * sc; bytes[q * 4 + c] = Math.round(255 * Math.min(1, Math.pow(x, 0.8))); }
  return { bytes, lo, size: sz };
}
const hexRgb = (h) => { const n = parseInt(h.slice(1), 16), s = (x) => { x /= 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return [s((n >> 16) & 255), s((n >> 8) & 255), s(n & 255)]; };

// ------------------------------------------------------------------------------------------------ the shaders
/** how far (lineage units) a tree has grown, shared by the strands and the stars. mode 0: the field's own grow (staggered); 1: the ripple grows each tree from its arrival; 2: the ripple unravels it, tips first */
function growthOf(T, U, sLin, rnd, arr) {
  const { float, step, fract, exp, smoothstep, mix, clamp: cl } = T, isIn = step(0.5, U.mode).mul(step(U.mode, 1.5)), isOut = step(1.5, U.mode);
  const delay = fract(rnd.mul(31.7)).mul(U.spread), xIn = U.rt.sub(arr).sub(delay).max(0), easeIn = xIn.sub(exp(xIn.div(-0.45)).oneMinus().mul(0.45));   // nothing appears at once: a delay per tree, an eased start, a swell from a hairline
  const pS = cl(U.grow.mul(U.spread.mul(0.6).add(1)).sub(delay.mul(0.6)), 0, 1), xS = smoothstep(0, 1, pS);
  const G = xS.mul(U.sMax.add(0.5)).mul(float(1).sub(isIn).sub(isOut)).add(easeIn.mul(U.growSpeed).mul(isIn)).add(arr.add(0.6).sub(U.rt).mul(U.growSpeed).mul(1.6).mul(isOut)).toVar();
  const swell = mix(mix(float(1), smoothstep(0, 0.35, pS), float(1).sub(isIn).sub(isOut)), smoothstep(0, 0.9, xIn), isIn).add(isOut).min(1);
  const grown = cl(G.sub(sLin).div(0.06), 0, 1).mul(swell), tipGlow = exp(G.sub(sLin).max(0).mul(-7)).mul(grown).mul(float(1).sub(isOut)).mul(step(G, U.sMax.add(0.3)));
  return { G, grown, tipGlow };
}
export function filamentMaterial(env, P, U) {
  const { THREE, TSL: T } = env, { Fn, Loop, float, vec3, vec4, attribute, positionLocal, cameraPosition, cross, length, max, abs, smoothstep, exp, fract, mix, step, sqrt, pow, varyingProperty } = T;
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
  const vA = varyingProperty('vec4', 'flmA'), vB = varyingProperty('vec4', 'flmB');
  // the travelling lights: a bead with a short trail, two trains per tree (a fast sparse one and a slow dense one); x = lineage units
  const train = (x, rnd, k, sp0, v0, vk = float(1)) => {
    const sp = mix(float(sp0 * 0.6), float(sp0 * 1.6), fract(rnd.mul(5.3 + k))), dir = step(0.28, fract(rnd.mul(13.7 + k))).mul(2).sub(1), v = U.speed.mul(v0).mul(vk).mul(mix(0.6, 1.5, fract(rnd.mul(9.1 + k)))).mul(dir);
    const ph = fract(x.sub(U.flowT.mul(v)).div(sp).add(rnd.mul(11.0 + k * 3))).toVar(), ahead = ph.mul(sp), behind = float(1).sub(ph).mul(sp), lead = dir.greaterThan(0);
    const a = mix(behind, ahead, float(lead)), b = mix(ahead, behind, float(lead));   // a: distance in front of the head (in the direction of travel), b: behind it
    return exp(a.mul(-40)).add(exp(b.div(U.trail).negate()).mul(0.55));
  };
  m.positionNode = Fn(() => {
    const c = positionLocal.toVar(), T4 = attribute('aT', 'vec4'), A = attribute('aA', 'vec4'), B = attribute('aB', 'vec2'), tng = T4.xyz, side = T4.w, sLin = A.x.mul(U.sScale), r0 = A.y.mul(U.rScale), rnd = A.z, along = A.w, kd = B.x.mul(KD).add(0.5).floor(), arr = B.y.mul(ARR);
    const depth = kd.div(4).floor(), kind = kd.sub(depth.mul(4)), { grown, tipGlow } = growthOf(T, U, sLin, rnd, arr);
    // touch: spring slots push the strand away from each collider
    const disp = vec3(0).toVar(), push = float(0).toVar();
    Loop(K, ({ i }) => {
      const sl = U.slots.element(i), amp = U.amps.element(i).x, d = c.sub(sl.xyz), l = length(d).max(1e-4), reach = sl.w.mul(2.4), f = amp.mul(sl.w).mul(smoothstep(reach, sl.w.mul(0.3), l));
      disp.addAssign(d.div(l).mul(f)); push.addAssign(abs(f).div(sl.w.max(0.05)));
    });
    c.addAssign(disp.mul(U.touch));
    const toCam = cameraPosition.sub(c), dist = length(toCam).max(1e-3), vd = toCam.div(dist), sv = cross(tng, vd), svl = length(sv).max(1e-4), sideV = sv.div(svl);
    // detail tiers by distance: fine hairs only near, medium strands to twice that, main strands everywhere
    const tier = mix(float(1), float(1).sub(smoothstep(U.tierNear, U.tierNear.mul(2), dist)), step(1.5, depth)).mul(mix(float(1), float(1).sub(smoothstep(U.tierNear.mul(2), U.tierNear.mul(4), dist)), step(0.5, depth).mul(step(depth, 1.5))));
    const ground = step(2.5, kind), main = step(depth, 1.5), bead = train(sLin, rnd, 0, 7, 1, mix(float(1), float(0.35), ground)).mul(U.particles).mul(main).min(1.4), r = r0.mul(grown).mul(tier).mul(float(1).add(bead.mul(1.6)).add(tipGlow.mul(0.7))).mul(float(1).add(push.min(1).mul(0.5)));
    const rMin = U.pxK.mul(dist).mul(U.minPx).mul(U.ink.mul(0.9).add(1)), rr = max(r, rMin.mul(step(1e-6, r))), aK = r.div(rr.max(1e-6)).min(1);
    const fade = exp(dist.mul(U.fadeK).negate()).mul(smoothstep(U.near.mul(0.3), U.near, dist)).mul(smoothstep(0.06, 0.3, svl));   // fades: far, too near the eye, and where the strand points at the eye (a ribbon has no width to show there)
    vA.assign(vec4(side, aK.mul(fade), push.min(1.5), sLin)); vB.assign(vec4(rnd, along, kd, tipGlow));
    return c.add(sideV.mul(rr.mul(side)));
  })();
  m.colorNode = Fn(() => {
    const fA = varyingProperty('vec4', 'flmA'), fB = varyingProperty('vec4', 'flmB'), u = abs(fA.x).min(1), aK = fA.y, push = fA.z, sLin = fA.w, rnd = fB.x, along = fB.y, kd = fB.z.add(0.01), depth = kd.div(4).floor(), kind = kd.sub(depth.mul(4)), tip = fB.w;
    const z = sqrt(float(1).sub(u.mul(u)).max(0)), rim = pow(u, 3).mul(U.rim), core = exp(u.mul(u).mul(-22)), web = step(1.5, kind).mul(step(kind, 2.5)), ground = step(2.5, kind), main = step(depth, 1.5);
    const base = mix(U.c1, U.c2, smoothstep(0.25, 0.75, fract(rnd.mul(3.7)))).toVar(), irid = mix(U.c1, U.accent, smoothstep(0.55, 1, u).mul(0.35).mul(step(0.6, fract(rnd.mul(17.3)))));
    // the lights run in streams along the main strands (a sparse bright train and a dense dim one), hardly at all on the fine hairs, slowly over the ground
    const vk = mix(float(1), float(0.35), ground), lights = train(sLin, rnd, 0, 7, 1, vk).add(train(sLin, rnd, 1, 1.6, 0.6, vk).mul(0.45)).mul(mix(float(0.12), float(1), main)).mul(mix(float(1), float(0.55), ground)).mul(U.particles).toVar();
    const hot = mix(vec3(1, 0.92, 0.97), U.accent, step(0.7, fract(rnd.mul(7.9))).mul(0.8));
    const body = base.mul(z.mul(0.12).add(0.2).add(rim.mul(1.1))).add(irid.mul(rim).mul(0.7)).add(mix(base, vec3(1), 0.2).mul(core).mul(0.4)).mul(mix(float(1), float(0.6), web)).mul(mix(float(1), float(0.65), ground));
    const glowC = body.add(hot.mul(lights.mul(core.mul(0.8).add(0.4))).mul(2.4)).add(hot.mul(tip).mul(1.6)).add(U.accent.mul(push.min(1)).mul(0.3).mul(z)).mul(U.glow).mul(1.3).mul(float(1).sub(along.mul(0.3)));
    // the pale variant: ordinary glass on white, darker at the rim (premultiplied "over")
    const inkC = mix(base.mul(0.32), vec3(0.9), z.mul(0.35)).sub(vec3(0.15).mul(rim)).add(U.accent.mul(lights).mul(0.6)).max(0), inkA = rim.mul(0.35).add(0.6).add(lights.mul(0.3)).min(1);
    const edge = smoothstep(1, 0.82, u), a = aK.mul(edge);
    const col = mix(glowC, inkC.mul(inkA), U.ink).mul(a), alpha = mix(rim.mul(0.12).add(0.04).mul(float(1).sub(web)), inkA, U.ink).mul(a);
    return vec4(col, alpha);
  })();
  m.name = 'filament-wrap';
  return m;
}
/** the junction stars: a four-pointed teal star at every fork, growing in with its tree, twinkling slowly; one instanced quad each */
export function starMaterial(env, U) {
  const { THREE, TSL: T } = env, { Fn, float, vec2, vec4, attribute, positionGeometry, cameraPosition, normalize, cross, length, max, exp, abs, sin, step, varyingProperty, vec3 } = T;
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.AdditiveBlending });
  const vS = varyingProperty('vec4', 'flsS');
  m.positionNode = Fn(() => {
    const iP = attribute('iP', 'vec3'), iD = attribute('iD', 'vec4'), iR = attribute('iR', 'float'), sLin = iD.x, rnd = iD.y, size = iD.z, { grown } = growthOf(T, U, sLin, rnd, iR);
    const toCam = cameraPosition.sub(iP), dist = length(toCam).max(1e-3), f = toCam.div(dist), right = normalize(cross(vec3(0, 1, 0), f).add(vec3(1e-4, 0, 0))), up = cross(f, right);
    const tw = sin(U.flowT.mul(0.9).add(rnd.mul(40))).mul(0.25).add(0.85), near = float(1).sub(T.smoothstep(U.tierNear.mul(2), U.tierNear.mul(4), dist)), s = max(size.mul(U.starScale), U.pxK.mul(dist).mul(2.5)).mul(grown).mul(near).mul(tw);
    vS.assign(vec4(positionGeometry.xy, grown.mul(near), rnd));
    return iP.add(right.mul(positionGeometry.x.mul(s))).add(up.mul(positionGeometry.y.mul(s)));
  })();
  m.colorNode = Fn(() => {
    const S = varyingProperty('vec4', 'flsS'), p = S.xy, x = abs(p.x), y = abs(p.y), r2 = T.dot(p, p);
    const streak = exp(y.mul(-28)).mul(float(1).sub(x).max(0).pow(2)).add(exp(x.mul(-28)).mul(float(1).sub(y).max(0).pow(2))), core = exp(r2.mul(-14)), k = streak.mul(0.8).add(core.mul(1.6)).mul(S.z).mul(U.stars).mul(U.glow);
    return vec4(T.mix(U.accent, vec3(1), core.mul(0.6)).mul(k), 1);   // additive blending weighs by alpha: 1 = add the colour as it is
  })();
  m.name = 'filament-stars'; void vec2; void step; void normalize;
  return m;
}

// ------------------------------------------------------------------------------------------------ the growth
/** compile the shaders before they are drawn (as opaque: three r170 compileAsync throws on transparent objects; the WGSL is the same, so the drawn pipeline finds them compiled) */
async function prewarm(renderer, camera, objs) {
  if (!renderer?.compileAsync || !camera) return;
  for (const m of objs) { const was = m.material.transparent; m.material.transparent = false; try { await renderer.compileAsync(m, camera); } catch (e) { /* drawn cold instead */ } m.material.transparent = was; m.material.needsUpdate = true; }
}
/**
 * createFilament(env, skin | null, params, o): the growth. o = { target: meshes (preferred: the surface with clusters and shells), surface, tier, seed, grown, camera, groundY, unit, budgetScale }.
 * Returns at once; api.ready resolves when the strands are drawn (built in slices: the page never freezes).
 */
export function createFilament(env, skin, params, o = {}) {
  const { THREE, TSL } = env, P0 = validateParams(filamentSchema, params), tierName = o.tier ?? 'desktop', tier = FILAMENT_TIERS[tierName] ?? FILAMENT_TIERS.desktop, seed = o.seed ?? 1, { uniform, uniformArray } = TSL;
  const c3 = (h) => new THREE.Color(h);
  const U = { grow: uniform(o.grown === false ? 0 : 1), sMax: uniform(1), mode: uniform(0), rt: uniform(0), growSpeed: uniform(P0.growSpeed), flowT: uniform(0), speed: uniform(P0.speed), trail: uniform(P0.trail), particles: uniform(P0.particles),
    pxK: uniform(0.001), near: uniform(0.5), sScale: uniform(1), rScale: uniform(1), tierNear: uniform(30), spread: uniform(o.spread ?? 0.9), minPx: uniform(tier.minPx), fadeK: uniform(o.fadeK ?? 0.006), glow: uniform(P0.glow), rim: uniform(P0.rim), ink: uniform(P0.ink), touch: uniform(P0.touch), stars: uniform(P0.stars), starScale: uniform(4),
    c1: uniform(c3(P0.color)), c2: uniform(c3(P0.color2)), accent: uniform(c3(P0.accent)),
    slots: uniformArray(Array.from({ length: K }, () => new THREE.Vector4(0, -1e4, 0, 0.3)), 'vec4'), amps: uniformArray(Array.from({ length: K }, () => new THREE.Vector4(0, 0, 0, 0)), 'vec4') };
  const group = new THREE.Group(); group.name = 'growth-filament'; group.userData.growth = true;
  const state = { P: P0, parts: null, gAnim: null, last: null, springs: Array.from({ length: K }, () => ({ p: [0, -1e4, 0], r: 0.3, a: 0, v: 0, on: false })), touchAct: 0, token: 0 };
  const api = { id: 'filament', group, tris: 0, stats: {}, U };
  async function build() {
    const token = ++state.token, slice = slicer(o.sliceMs ?? 6), t0 = performance.now(); api.phase = 'surface';
    const S = o.surface ?? (o.target ? await surfaceOf(THREE, o.target, { tier: tierName, groundY: o.groundY, unit: o.unit }) : surfaceFromSkin(skin)), t1 = performance.now();
    api.phase = 'strands'; const res = await filamentStrands(S, state.P, tierName, seed, { budgetScale: (o.budgetScale ?? 1) * state.P.budget, unit: o.unit, slice }), t2 = performance.now();
    api.phase = 'geometry'; const R = await ribbonGeometry(THREE, res, tier.ds, slice), t3 = performance.now(); if (token !== state.token) { R.g.dispose(); return; }
    api.phase = 'light'; const L = state.P.light > 0 && state.P.ink < 0.5 ? await lightGrid(res, R, state.P, slice) : null, t4 = performance.now();
    const mat = filamentMaterial(env, state.P, U), mesh = new THREE.Mesh(R.g, mat); mesh.frustumCulled = false; mesh.renderOrder = 18; mesh.name = 'filament-wrap'; mesh.userData.growth = true;
    // the stars: an instanced quad per fork
    const F = R.forks, sg = new THREE.InstancedBufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3)); sg.setIndex([0, 1, 2, 2, 1, 3]);
    const iP = new Float32Array(F.length * 3), iD = new Float32Array(F.length * 4), iR = new Float32Array(F.length); F.forEach((f, i) => { iP.set(f.slice(0, 3), i * 3); iD.set([f[3], f[4], f[5] * (f[7] === 1 ? 1 : 0.6), f[7]], i * 4); });
    sg.setAttribute('iP', new THREE.InstancedBufferAttribute(iP, 3)); sg.setAttribute('iD', new THREE.InstancedBufferAttribute(iD, 4)); const iRa = new THREE.InstancedBufferAttribute(iR, 1); iRa.setUsage(THREE.DynamicDrawUsage); sg.setAttribute('iR', iRa); sg.instanceCount = F.length;
    const smat = starMaterial(env, U), stars = new THREE.Mesh(sg, smat); stars.frustumCulled = false; stars.renderOrder = 19; stars.name = 'filament-stars'; stars.visible = F.length > 0 && state.P.stars > 0;
    api.phase = 'prewarm'; await prewarm(env.renderer, o.camera, [mesh, stars]); api.phase = 'drawn'; if (token !== state.token) { R.g.dispose(); return; }
    disposeParts(); U.sMax.value = R.sMax; U.sScale.value = R.sScale; U.rScale.value = R.rScale; U.fadeK.value = (o.fadeK ?? 0.006) / res.unit; U.near.value = 0.9 * res.unit; U.tierNear.value = 36 * res.unit; api.unit = res.unit; group.add(mesh, stars);
    state.parts = { mesh, mat, R, res, stars, smat, sg, light: L, forkTree: F.map((f) => f[6]) }; if (L) state.lightPending = true;
    api.tris = R.tris; api.stats = { unit: +res.unit.toFixed(3), strands: res.strands.length, arches: res.arches, trees: res.trees.length, stars: F.length, metres: res.metres, verts: R.verts, tris: R.tris, seeds: res.seeds, bytes: R.bytes,
      surfaceMs: Math.round(t1 - t0), walkMs: Math.round(t2 - t1), geoMs: Math.round(t3 - t2), lightMs: Math.round(t4 - t3), totalMs: Math.round(t4 - t0), sMax: +R.sMax.toFixed(1), surface: S.stats,
      kinds: res.strands.reduce((a, s) => { a[s.kind]++; return a; }, [0, 0, 0, 0]), groundObjects: res.groundObjects };
  }
  function disposeParts() { const p = state.parts; if (!p) return; group.remove(p.mesh, p.stars); p.R.g.dispose(); p.mat.dispose(); p.sg.dispose(); p.smat.dispose(); if (LIGHT.owner === api) { LIGHT.owner = null; if (LIGHT.U) LIGHT.U.k.value = 0; } state.parts = null; }
  api.ready = build().then(() => api);
  const v2 = new THREE.Vector2();
  Object.assign(api, {
    setParams(patch) {
      const Pn = validateParams(filamentSchema, { ...state.P, ...patch }), structural = ['arches', 'budget', 'length', 'density', 'branching', 'depth', 'angle', 'wrap', 'climb', 'meander', 'curl', 'peel', 'webs', 'radius', 'heroes', 'lift', 'ground'].some((k) => Pn[k] !== state.P[k]); state.P = Pn;
      U.speed.value = Pn.speed; U.trail.value = Pn.trail; U.particles.value = Pn.particles; U.glow.value = Pn.glow; U.rim.value = Pn.rim; U.ink.value = Pn.ink; U.touch.value = Pn.touch; U.growSpeed.value = Pn.growSpeed; U.stars.value = Pn.stars;
      U.c1.value.set(Pn.color); U.c2.value.set(Pn.color2); U.accent.value.set(Pn.accent); if (state.parts) state.parts.stars.visible = Pn.stars > 0; if (LIGHT.owner === api) LIGHT.U.k.value = Pn.ink < 0.5 ? 0.1 * Pn.light * Pn.glow : 0;
      if (structural) api.ready = build().then(() => api);
    },
    grow(on = true, dur = 2.5, t = state.last ?? 0) { if (state.tail != null) { state.tail = null; U.mode.value = 0; } state.gAnim = { from: U.grow.value, to: on ? 1 : 0, t0: t, dur: Math.max(0.01, dur) }; if (dur <= 0.02) U.grow.value = on ? 1 : 0; },
    update(camera, now) {
      const dt = state.last == null ? 1 / 60 : clamp(now - state.last, 0, 0.1); state.last = now;
      if (state.gAnim) { const g = state.gAnim, x = clamp((now - g.t0) / g.dur, 0, 1); U.grow.value = g.from + (g.to - g.from) * (1 - (1 - x) ** 2); if (x >= 1) state.gAnim = null; }
      if (camera?.isPerspectiveCamera && env.renderer) { env.renderer.getDrawingBufferSize?.(v2); const H = v2.y || 1080; U.pxK.value = 2 * Math.tan((camera.fov * Math.PI) / 360) / H / (camera.zoom || 1); }
      // the light on the surfaces: this wrap's grid goes into the shared texture when it is the one being drawn; it fades with the field's growth
      const p = state.parts; if (p?.light && LIGHT.tex && (LIGHT.owner !== api || state.lightPending)) { LIGHT.tex.image.data.set(p.light.bytes); LIGHT.tex.needsUpdate = true; LIGHT.U.lo.value.set(...p.light.lo); LIGHT.U.size.value.set(...p.light.size); LIGHT.owner = api; state.lightPending = false; }
      if (LIGHT.owner === api && LIGHT.U) LIGHT.U.k.value = (state.P.ink < 0.5 ? 0.1 * state.P.light * state.P.glow : 0) * (U.mode.value === 0 ? U.grow.value : U.mode.value === 1 ? clamp(U.rt.value / 3, 0, 1) : clamp(1 - U.rt.value / 1.5, 0, 1));
      // touch springs: each slot follows its collider while it is there; when it goes, the strands settle back (nearly critically damped)
      const list = env.colliders?.last ?? []; let act = 0;
      for (let j = 0; j < K; j++) {
        const s = state.springs[j], c = list[j], on = !!(c && c.r > 0 && c.p && c.p[1] > -1e3);
        if (on) { const q = c.q ?? c.p; s.p = [(c.p[0] + q[0]) / 2, (c.p[1] + q[1]) / 2, (c.p[2] + q[2]) / 2]; s.r = c.r + Math.hypot(q[0] - c.p[0], q[1] - c.p[1], q[2] - c.p[2]) / 2; }
        const target = on ? 1 : 0, kS = 36, dS = 10.5; s.v += (kS * (target - s.a) - dS * s.v) * dt; s.a += s.v * dt; if (!on && Math.abs(s.a) < 1e-3 && Math.abs(s.v) < 1e-3) { s.a = 0; s.v = 0; }
        U.slots.array[j].set(s.p[0], s.p[1], s.p[2], Math.max(0.05, s.r)); U.amps.array[j].set(s.a, 0, 0, 0); act = Math.max(act, Math.abs(s.a));
      }
      state.touchAct += (act - state.touchAct) * Math.min(1, dt * 4); U.flowT.value += dt * (1 + 2.2 * state.touchAct);
      if (state.ripple) U.rt.value = state.ripple.t();
      else if (state.tail != null) { U.rt.value += dt; if (U.rt.value >= state.tail) { state.tail = null; U.mode.value = 0; U.grow.value = 1; } }   // the ripple is over but late trees are still growing: let them finish, then hand over to the field's own grow
    },
    step() {},
    dispose() { state.token++; disposeParts(); group.removeFromParent(); },
    /* every tree starts growing when the front reaches its root (mode 'in'), or unravels tips first after it ('out'). arrival(x, z) -> seconds; clock() -> seconds since the start */
    ripple: {
      start(arrival, mode = 'in', clock) {
        const p = state.parts; if (!p) return; state.tail = null; const { R } = p, at = R.roots.map((r) => arrival(r[0], r[2])), a = R.g.attributes.aB, arr = a.array;
        for (let v = 0; v < R.verts; v++) arr[v * 2 + 1] = U16(at[R.treeOf[v]] / ARR); a.needsUpdate = true;
        const sr = p.sg.attributes.iR; for (let i = 0; i < p.forkTree.length; i++) sr.array[i] = at[p.forkTree[i]]; sr.needsUpdate = true;
        state.lastArrival = at.reduce((m, x) => Math.max(m, x), 0); U.mode.value = mode === 'out' ? 2 : 1; state.ripple = { t: clock }; U.rt.value = clock();
      },
      end(mode) { state.ripple = null; if (mode === 'in') { const last = state.lastArrival ?? 0; state.tail = Math.max(U.rt.value, last + U.spread.value + (U.sMax.value + 0.5) / Math.max(0.1, U.growSpeed.value) + 0.6); if (U.rt.value >= state.tail) { state.tail = null; U.mode.value = 0; U.grow.value = 1; } } else { state.tail = null; U.mode.value = 0; } },
    },
  });
  // getters defined here: Object.assign above would copy a getter's value once, not the getter
  Object.defineProperties(api, { params: { get: () => state.P }, tier: { get: () => tierName } });
  return api;
}

// one surface per set of meshes
const surfaces = new WeakMap();
function surfaceOf(THREE, target, o) {
  const list = Array.isArray(target) ? target : (() => { const l = []; target.traverse?.((m) => { if (m.isMesh && !m.isInstancedMesh && !m.isSkinnedMesh && !m.userData?.growth) l.push(m); }); return l; })(), key = list[0];
  let e = surfaces.get(key); if (!e || e.n !== list.length || e.tier !== o.tier) { e = { n: list.length, tier: o.tier, p: buildSurface(THREE, list, o) }; surfaces.set(key, e); } return e.p;
}

/**
 * filamentOver(meshes, params, opts) -> a handle with growOver's shape ({ id, group, ready, impl, stats, setParams, grow, update, step, dispose, tris }) that never builds a growth skin:
 * the surface (with shells around assemblies of small parts) and the strands are made in slices. opts = { THREE, TSL, renderer, colliders, wind, tier, seed, groundY, unit, grown }.
 */
export function filamentOver(meshes, params = {}, opts = {}) {
  const env = { THREE: opts.THREE, TSL: opts.TSL, renderer: opts.renderer, colliders: opts.colliders, wind: opts.wind }, impl = createFilament(env, null, { ...filamentPresets[opts.preset] ?? {}, ...params }, { ...opts, target: meshes });
  const h = { id: 'filament', label: 'Filament wrap', group: impl.group, impl, params: impl.params, time: 0, ready: null, get stats() { return impl.stats; }, get tris() { return impl.tris; } };
  h.ready = impl.ready.then(() => h);
  h.setParams = (patch) => { impl.setParams(patch); return h; }; h.grow = (on = true, dur = 2.2) => { impl.grow(on, dur, h.time); return h; };
  h.update = (camera, now) => { h.time = now; impl.update(camera, now); }; h.step = () => {}; h.dispose = () => impl.dispose();
  return h;
}
