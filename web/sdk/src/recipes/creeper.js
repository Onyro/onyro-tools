// creeper.js: the GROUND CREEPER: low connected runners with small leaves, grown as rosettes that overlap into mats. White clover, creeping thyme and ground ivy are three SPECS of one structure, so a variation is a different spec, not another recipe. The structure is adapted from the connected creeper of tideglass-cove (js/plants.js, MIT, Techartist, github.com/iamtechartist/tideglass-cove, reference/oss/tideglass-cove): a rosette of runners from one centre, each runner a stolon with nodes, a petiole and a cupped leaf at every node, leaves turned about 2.4 rad apart, so the plant reads as joined to the ground, not as scattered cards. This file is our own code (WebGPU, one shader for every rosette, colour by palette role); nothing is copied from that repository. One rosette = `runs` runners from the centre; each runner has `nodes` nodes along a wandering heading; each node carries `leaves` leaves on petioles (a leaf is `leaflets` blades: three for clover) and the runner ends in a flower on a stalk (a share of the runners). Everything about a rosette is a function of its seed `sd` (0..1) through hr(), so the same rosette is the same on the GPU and in the Library bake. topology(spec) the vertex grid shared by the carpet member (carpet-members.js creeperMember, which draws it in the vertex shader) and the Library component's bake creeperMesh(spec, rosettes) the same rosettes as a plain coloured mesh (components/index.js op `creeper`); a rosette is { x, z, sd, scale }
import { TAU } from './util.js';

/** The hash of a rosette's seed and three small integers (the same expression runs in the vertex shader). */
export const hr = (sd, a, b, c) => { const t = Math.sin(sd * 91.7 + a * 17.3 + b * 5.93 + c * 2.71 + 1.3) * 43758.5453; return t - Math.floor(t); };

/*
 * The varieties (each a spec; a Library variation names one). Sizes in metres at scale 1.
 * runs, nodes, leaves, leaflets, fan   runners a rosette has, nodes on each, leaves per node (1 or 2), blades per leaf (3 = trefoil) and the angle between them
 * reach  how far a runner reaches   leafLen, lw (half-width / length), shapeK (below 1 broad at the base, above 1 broad at the tip), petiole, rise (how far the petiole lifts the leaf), rib, cup, rows (leaf grid rows)
 * leaf, stem, tone   the species' own leaf and stolon colours, and a multiplier on the palette's leaf colours (thyme greyer, ground ivy darker)
 * flower { pick, color, size, stalk, bloom, own }   the palette's flower set named `pick` (else `color`), the head's radius, its stalk, the share of runners that flower; own: the species keeps its colour (a weed's)
 * turn, turnJ   how far a leaf turns off its runner (default 1.45 rad plus up to 0.9 by the seed; a rosette's leaves point out along their runner: 0 and a little)   lift   how much the blade rises along its length
 * teeth   backward lobes cut into the edge (a dandelion's, 0..1)   veins   parallel ribs drawn darker along the blade (a plantain's)   span, cardH   the mid card's half-width (default reach) and height
 * THE BROAD-LEAVED WEEDS: one node per runner, so every runner is one leaf on a short stalk from the crown and a rosette of them lies
 * on the ground; a flower stalk on a share of the runners (the plantain's brown spike, the dandelion's head, the dock's rusty seed spike). Same structure, so the three share one shader (carpet-creeper.js uniforms).
 */
export const CREEPERS = {
  clover: { id: 'clover', label: 'White clover', runs: 4, nodes: 3, leaves: 1, leaflets: 3, fan: 0.95, rows: 3, reach: 0.34, leafLen: 0.042, lw: 0.8, shapeK: 1.45, petiole: 0.05, rise: 0.9, rib: 0.2, cup: 0.3, leaf: '#5d9a3a', stem: '#8a7a58', tone: [1, 1.04, 0.94], flower: { pick: 'cream', color: '#f1efe3', size: 0.02, stalk: 0.06, bloom: 0.5 }, spread: 0.17, dmax: 16 },
  thyme: { id: 'thyme', label: 'Creeping thyme', runs: 4, nodes: 3, leaves: 2, leaflets: 1, fan: 0, rows: 3, reach: 0.3, leafLen: 0.022, lw: 0.6, shapeK: 1, petiole: 0.004, rise: 0.25, rib: 0.15, cup: 0.12, leaf: '#6f8a58', stem: '#6d5f4a', tone: [0.9, 0.93, 0.88], flower: { pick: 'campion', color: '#c987a6', size: 0.02, stalk: 0.014, bloom: 0.8 }, spread: 0.19, dmax: 12 },
  plantain: { id: 'plantain', label: 'Greater plantain', runs: 7, nodes: 1, leaves: 1, leaflets: 1, fan: 0, rows: 6, reach: 0.02, leafLen: 0.13, lw: 0.42, shapeK: 0.9, petiole: 0.05, rise: 0.35, rib: 0.12, cup: 0.15, turn: 0, turnJ: 0.35, lift: 0.15, veins: 1, span: 0.2, leaf: '#4d7a30', stem: '#7a8a4a', tone: [0.92, 1, 0.9], flower: { pick: 'plantain', color: '#7d7442', size: 0.012, stalk: 0.22, bloom: 0.4, own: true }, spread: 0.3, dmax: 12 },
  dandelion: { id: 'dandelion', label: 'Dandelion', runs: 9, nodes: 1, leaves: 1, leaflets: 1, fan: 0, rows: 9, reach: 0.015, leafLen: 0.15, lw: 0.24, shapeK: 1.35, petiole: 0.01, rise: 0.15, rib: 0.08, cup: 0.1, turn: 0, turnJ: 0.3, lift: 0.02, teeth: 0.6, span: 0.18, leaf: '#5b8d36', stem: '#9a8a5a', tone: [1, 1.02, 0.92], flower: { pick: 'buttercup', color: '#f4c51c', size: 0.022, stalk: 0.12, bloom: 0.15, own: true }, spread: 0.3, dmax: 12 },
  dock: { id: 'dock', label: 'Broad-leaved dock', runs: 6, nodes: 1, leaves: 1, leaflets: 1, fan: 0, rows: 6, reach: 0.03, leafLen: 0.3, lw: 0.3, shapeK: 0.8, petiole: 0.09, rise: 1.6, rib: 0.18, cup: 0.25, turn: 0, turnJ: 0.4, lift: 0.7, span: 0.36, cardH: 0.25, leaf: '#4a7030', stem: '#8a3e2c', tone: [0.95, 0.98, 0.86], flower: { pick: 'rust', color: '#8a4b2a', size: 0.03, stalk: 0.6, bloom: 0.3, own: true }, spread: 0.45, dmax: 16 },
  /*
 * the FOLIAGE CLUMP, a variation of the dock's rosette: more and broader leaves on long petioles that rise, so a clump is a
 * low mound of overlapping dark leaves (a hosta, cranesbill or phlox before it flowers), no flower stalk. The garden bed's mass (bloom-brush.js GARDEN_BED); any brush can take it
 */
  foliage: { id: 'foliage', label: 'Leafy foliage clump', runs: 10, nodes: 1, leaves: 1, leaflets: 1, fan: 0, rows: 5, reach: 0.03, leafLen: 0.19, lw: 0.62, shapeK: 1.05, petiole: 0.15, rise: 1.45, rib: 0.2, cup: 0.32, turn: 0, turnJ: 0.55, lift: 0.4, span: 0.32, cardH: 0.3, leaf: '#23441d', stem: '#34522a', tone: [0.88, 0.95, 0.84], flower: null, spread: 0.42, dmax: 16 },
  ivy: { id: 'ivy', label: 'Ground ivy', runs: 3, nodes: 3, leaves: 2, leaflets: 1, fan: 0, rows: 4, reach: 0.44, leafLen: 0.05, lw: 0.95, shapeK: 0.72, petiole: 0.035, rise: 0.5, rib: 0.18, cup: 0.35, leaf: '#4c8238', stem: '#7a6a52', tone: [0.82, 0.9, 0.82], flower: { pick: 'cornflower', color: '#7a86d0', size: 0.012, stalk: 0.05, bloom: 0.3 }, spread: 0.24, dmax: 8 },
};
export const creeperSpec = (id = 'clover', over = {}) => ({ ...(CREEPERS[id] ?? CREEPERS.clover), ...over });

const PROFILE = (v, k, teeth = 0) => { const lobe = (v * 5 + 0.15) % 1; return Math.pow(Math.sin(Math.PI * Math.min(0.97, Math.max(0.03, Math.pow(v, k)))), 0.7) * (1 - teeth * (1 - lobe) * (1 - lobe)); };
const rowsV = (n) => (n >= 5 ? Array.from({ length: n }, (_, i) => i / (n - 1)) : n >= 4 ? [0, 0.38, 0.72, 1] : [0, 0.5, 1]);

/**
 * The patches of one rosette, in the order the shader and the Library bake share: each { kind, rows } with rows of [u, v, part, run, node, slot * 4 + leaflet] vertices. kind 'strip' has two columns (a ribbon), 'grid' three
 * (a leaf: edge, midrib, edge), 'fan' two rows of seven (a flower head: the middle repeated, then the ring). Parts: 0 stolon, 1 petiole, 2 leaf, 3 flower stalk, 4 flower head (u, v the ring's cos and sin; the middle is 0, 0).
 */
export function patchesOf(spec) {
  const out = [], RV = rowsV(spec.rows), N = spec.nodes;
  for (let r = 0; r < spec.runs; r++) {
    out.push({ kind: 'strip', rows: Array.from({ length: N + 1 }, (_, k) => [[-1, k / N, 0, r, k, 0], [1, k / N, 0, r, k, 0]]) });
    for (let k = 1; k <= N; k++) for (let j = 0; j < spec.leaves; j++) {
      out.push({ kind: 'strip', rows: [0, 1].map((v) => [[-1, v, 1, r, k, j * 4], [1, v, 1, r, k, j * 4]]) });
      for (let m = 0; m < spec.leaflets; m++) out.push({ kind: 'grid', rows: RV.map((v) => [-1, 0, 1].map((u) => [u, v, 2, r, k, j * 4 + m])) });
    }
    if (spec.flower) {
      out.push({ kind: 'strip', rows: [0, 1].map((v) => [[-1, v, 3, r, N, 0], [1, v, 3, r, N, 0]]) });
      out.push({ kind: 'fan', rows: [Array.from({ length: 7 }, () => [0, 0, 4, r, N, 0]), Array.from({ length: 7 }, (_, s) => [Math.cos(s % 6 * TAU / 6), Math.sin(s % 6 * TAU / 6), 4, r, N, 0])] });
    }
  }
  return out;
}

/** The vertex grid the carpet member draws: { pos: [u, v, 0]..., id: [part, run, node, slot * 4 + leaflet]..., index } (patchesOf, welded: a fan has one middle vertex). */
export function topology(spec, patches = patchesOf(spec)) {
  const pos = [], id = [], index = [], V = (q) => { pos.push(q[0], q[1], 0); id.push(q[2], q[3], q[4], q[5]); return id.length / 4 - 1; };
  for (const P of patches) {
    if (P.kind === 'fan') { const c = V(P.rows[0][0]), rim = P.rows[1].slice(0, 6).map(V); for (let s = 0; s < 6; s++) index.push(c, rim[s], rim[(s + 1) % 6]); continue; }
    if (P.kind === 'diamond') { const [b0, l, r, t] = P.verts.map(V); index.push(b0, l, r, r, l, t); continue; }   /* a leaflet's mid level (midPatches), base, its widest pair, tip */
    const rows = P.rows.map((r) => r.map(V));
    for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + 1 < rows[i].length; j++) { const a = rows[i][j], b = rows[i][j + 1], c = rows[i + 1][j], d = rows[i + 1][j + 1]; index.push(a, c, b, b, c, d); }
  }
  return { pos, id, index };
}

/*
 * the creeper's MID level, the same patches made lighter: a runner one quad root to tip, a leaflet a diamond of two triangles (base, its widest row, tip: its outline is in the vertex shader), the petiole
 * and the flower as they are. Same attributes, so the same material draws it
 */
export function midPatches(spec) {
  return patchesOf(spec).map((P) => {
    if (P.kind === 'strip' && P.rows.length > 2 && P.rows[0][0][2] === 0) return { kind: 'strip', rows: [P.rows[0], P.rows[P.rows.length - 1]] };
    if (P.kind !== 'grid') return P;
    const R = P.rows, mid = R[Math.round((R.length - 1) / 2)], at = (row, u) => row.reduce((a, q) => (Math.abs(q[0] - u) < Math.abs(a[0] - u) ? q : a), row[0]);
    return { kind: 'diamond', verts: [at(R[0], 0), mid[0], mid[mid.length - 1], at(R[R.length - 1], 0)] };
  });
}

/** Where one vertex goes, in metres from the rosette's centre (y from the ground): the JS twin of the vertex shader in carpet-members.js (the Library bake uses it; the carpet draws the same on the GPU). */
export function creeperVertex(spec, sd, u, v, part, r, k, sl, scale = 1, zl = 1, bloom = 1) {
  const yaw = (() => { const t = sd * 53.17 + 0.37; return (t - Math.floor(t)) * TAU; })(), R = spec.runs, N = spec.nodes, Y0 = 0.008 * zl;
  const th = yaw + r * TAU / R + (hr(sd, r, 0, 0) - 0.5) * 0.7, P = [[0, 0]], PH = [th];
  for (let i = 1; i <= N; i++) { const ph = th + (hr(sd, r, i, 1) - 0.5) * 0.9, st = spec.reach * scale / N * (0.8 + 0.4 * hr(sd, r, i, 2)); PH.push(ph); P.push([P[i - 1][0] + Math.cos(ph) * st, P[i - 1][1] + Math.sin(ph) * st]); }
  const kk = Math.max(0, Math.min(N, k)), p = P[kk], ph = PH[Math.max(1, kk)] ?? th;
  if (part === 0) { const w = 0.0028 * zl; return [p[0] - Math.sin(ph) * u * w, Y0, p[1] + Math.cos(ph) * u * w]; }
  if (part === 3 || part === 4) {
    const on = hr(sd, r, 0, 10) < spec.flower.bloom * bloom ? 1 : 0, sh = spec.flower.stalk * zl * (0.8 + 0.4 * hr(sd, r, 0, 9)) * on, tx = p[0] + Math.cos(ph) * sh * 0.15, tz = p[1] + Math.sin(ph) * sh * 0.15, ty = Y0 + sh;
    if (part === 3) return [p[0] + (tx - p[0]) * v - Math.sin(ph) * u * 0.0012 * zl, Y0 + (ty - Y0) * v, p[1] + (tz - p[1]) * v + Math.cos(ph) * u * 0.0012 * zl];
    const q = spec.flower.size * zl * on, centre = u === 0 && v === 0;
    return [tx + (centre ? 0 : u * q), ty + (centre ? q * 0.65 : q * 0.15), tz + (centre ? 0 : v * q)];
  }
  const j = sl >> 2, m = sl & 3, sgn = spec.leaves === 1 ? ((r + k) % 2 === 0 ? 1 : -1) : (j % 2 === 0 ? 1 : -1);
  const psi = ph + sgn * ((spec.turn ?? 1.45) + (spec.turnJ ?? 0.9) * hr(sd, r, k, 3 + j)), pl = spec.petiole * zl * (0.8 + 0.4 * hr(sd, r, k, 5)), tipX = p[0] + Math.cos(psi) * pl * 0.7, tipZ = p[1] + Math.sin(psi) * pl * 0.7, tipY = Y0 + pl * spec.rise;
  if (part === 1) { const w = 0.0016 * zl * (1 - 0.4 * v); return [p[0] + (tipX - p[0]) * v - Math.sin(psi) * u * w, Y0 + (tipY - Y0) * v, p[1] + (tipZ - p[1]) * v + Math.cos(psi) * u * w]; }
  const PSI = psi + (m - (spec.leaflets - 1) / 2) * spec.fan, ll = spec.leafLen * zl * (0.85 + 0.3 * hr(sd, r, k, 6 + j * 3 + m)), wd = u * PROFILE(v, spec.shapeK, spec.teeth ?? 0) * ll * spec.lw, s = Math.sin(Math.PI * v);
  return [tipX + Math.cos(PSI) * v * ll - Math.sin(PSI) * wd, tipY + ll * s * (spec.rib * (1 - u * u) - spec.cup * u * u) - ll * 0.28 * v * v + ll * (0.12 + (spec.lift ?? 0)) * v, tipZ + Math.sin(PSI) * v * ll + Math.cos(PSI) * wd];
}

const hex = (h) => { const n = parseInt(String(h).replace('#', ''), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
/**
 * The rosettes as one coloured mesh (the Library component's bake). rosettes: [{ x, z, sd, scale }]; o: { leaf (hex, the species' own by default), young (hex, the leaf's lighter tone), flower (hex), bloom (0..1) }.
 * Returns { positions, colors, normals, index, tris }.
 */
export function creeperMesh(spec, rosettes, o = {}) {
  const T = topology(spec), n = T.id.length / 4, leaf = hex(o.leaf ?? spec.leaf), young = hex(o.young ?? '#a9cf6a'), stem = hex(o.stem ?? spec.stem), fl = hex(o.flower ?? spec.flower?.color ?? '#f1efe3');
  const positions = new Float32Array(rosettes.length * n * 3), colors = new Float32Array(rosettes.length * n * 3), normals = new Float32Array(rosettes.length * n * 3), index = new Uint32Array(rosettes.length * T.index.length);
  rosettes.forEach((q, ri) => {
    const zl = 0.85 + 0.3 * hr(q.sd, 1, 1, 1), tone = 0.86 + 0.28 * hr(q.sd, 2, 2, 2);
    for (let i = 0; i < n; i++) {
      const u = T.pos[i * 3], v = T.pos[i * 3 + 1], part = T.id[i * 4], r = T.id[i * 4 + 1], k = T.id[i * 4 + 2], sl = T.id[i * 4 + 3], c = creeperVertex(spec, q.sd, u, v, part, r, k, sl, q.scale ?? 1, zl, o.bloom ?? 1), b = (ri * n + i) * 3;
      positions[b] = q.x + c[0]; positions[b + 1] = c[1]; positions[b + 2] = q.z + c[2];
      const base = part === 2 ? leaf.map((a, ch) => a + (young[ch] - a) * (0.2 + 0.5 * v) * (0.7 + 0.5 * hr(q.sd, r, k, 20 + sl))) : part === 4 ? fl : stem;
      const f = part === 2 ? tone * (0.78 + 0.22 * v) : 1;
      colors[b] = base[0] * f; colors[b + 1] = base[1] * f; colors[b + 2] = base[2] * f;
      normals[b] = part === 2 ? u * 0.3 : 0; normals[b + 1] = 1; normals[b + 2] = 0;
    }
    for (let i = 0; i < T.index.length; i++) index[ri * T.index.length + i] = ri * n + T.index[i];
  });
  return { positions, colors, normals, index, tris: index.length / 3 };
}
