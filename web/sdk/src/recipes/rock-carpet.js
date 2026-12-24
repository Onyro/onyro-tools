// rock-carpet.js: THE ALL ROCKS CARPET. One layered carpet (carpet-layers.js planLayers; no engine change) in four size bands, small ones skirting the big ones: PLACED ROCK_PLACED every rock recipe we have as a recipe member 'r:<catalog id>'. Bands: huge (8 to 14 m), big (2.5 to 6 m), mid (0.5 to 2.5 m), small (0.1 to 0.6 m). GROUND ROCK_ELEMENTS / ROCK_MEMBERS pebbles of 5 to 10 cm, one per rock material (10 photo and Library materials plus cobbles), glass and crystal shards: carpet-engine members (GARDEN_MEMBERS), so they cover the ground between and round every placed rock with no spacing from it. Vertex colours from the material's mean colour; one carpet-engine shader for all of them. rockCarpetLayers(knobs) -> the preset's layers ROCK_CARPET_KNOBS density, size, bigShare ROCK_SKIPPED what was left out and why (the check lists the Library's rock hits against both)
import { icosphere } from './cotton.js';
import { mulberry32Raw } from '../attrs/noise.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const hex = (h) => { const n = parseInt(String(h).slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map((c) => c ** 2.2); };
const mulberry = (a) => mulberry32Raw(a);

/** the 11 rock materials: Library id, what it is, three colours (light, mid, dark; the photo sets' mean colours from ROCK_PHOTOS, the stacks' by eye) for the pebbles */
export const ROCK_MATERIALS = {
  'rock-strata': { line: 'banded sedimentary stone', colours: ['#c9b08c', '#9a7f62', '#5e4c3c'] },
  'rock-granite': { line: 'speckled granite', colours: ['#b9b5ae', '#8a867f', '#55524d'] },
  'rock-limestone': { line: 'pale limestone', colours: ['#e0d8c6', '#bdb49f', '#8c846f'] },
  cobbles: { line: 'rounded cobbles', colours: ['#a9a198', '#7d756b', '#4f4943'] },
  'photo-rock-boulder-dry': { line: 'pale pitted limestone', colours: ['#c9bda8', '#a8987f', '#7a6c58'] },
  'photo-rock-08': { line: 'coarse gritstone', colours: ['#8f6f4f', '#6b4f36', '#3f2f22'] },
  'photo-worn-rock-natural-01': { line: 'worn yellow sandstone', colours: ['#d2a672', '#b08150', '#7a5834'] },
  'photo-dark-rock': { line: 'black fissured basalt', colours: ['#4a443f', '#2b2724', '#14110f'] },
  'photo-tiger-rock': { line: 'speckled rust granite', colours: ['#a8704c', '#7a4a32', '#46281a'] },
  'photo-rock-01': { line: 'smooth river stone', colours: ['#a69a8a', '#7c7165', '#4d443b'] },
  'photo-lichen-rock': { line: 'dark rock with pale lichen', colours: ['#c8c6a8', '#5c5648', '#2e2a22'] },
};
/* glass and crystals, pebbles in the carpet engine */
export const ROCK_GEMS = {
  'glass': { line: 'sea glass stones', colours: ['#bfeee4', '#6fc4b8', '#2f7f7a'], glow: 0.08 },
  'amethyst': { line: 'amethyst shards', colours: ['#d6b6f2', '#9a66cf', '#5a3390'], glow: 0.1, shard: true },
  'ice': { line: 'ice crystal shards', colours: ['#f0fbff', '#a8d8ee', '#5f93b8'], glow: 0.06, shard: true },
};

// ------------------------------------------------------------------------------------------------ the ground pebbles (carpet-engine members)
/** one pebble or shard: a lumpy flattened icosphere (a 20 or 80 face stone), vertex colours light on top and dark below with a seeded mottle; stands on y = 0; width = el.size metres */
export function pebbleData(el) {
  const R = mulberry(el.seed * 7919 + 13), n = el.detail ?? 1, { v, f } = icosphere(n), [A, B, C] = el.colours.map(hex), sd = R() * 10, shard = !!el.shard;
  const pos = [], nrm = [], col = [], idx = [], P = v.map((q) => {
    const d = 1 + (el.lump ?? 0.2) * (Math.sin(q[0] * 5 + sd) * Math.cos(q[2] * 4 + sd * 2) + 0.6 * Math.sin(q[1] * 6 + sd));
    return shard ? [q[0] * 0.5 * d * (1 - 0.7 * Math.max(0, q[1])), q[1] * (q[1] > 0 ? 1.4 : 0.35) * d, q[2] * 0.5 * d * (1 - 0.7 * Math.max(0, q[1]))] : [q[0] * 0.5 * d, Math.max(q[1], -0.2) * 0.5 * (el.flat ?? 0.6) * d, q[2] * 0.5 * d];
  });
  const N = P.map(() => [0, 0, 0]);
  for (const [a, b, c] of f) { const X = P[a], Y = P[b], Z = P[c], u = [Y[0] - X[0], Y[1] - X[1], Y[2] - X[2]], w = [Z[0] - X[0], Z[1] - X[1], Z[2] - X[2]], x = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; for (const i of [a, b, c]) { N[i][0] += x[0]; N[i][1] += x[1]; N[i][2] += x[2]; } }
  let y0 = Infinity, y1 = -Infinity, x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const p of P) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); }
  const k = el.size / Math.max(x1 - x0, z1 - z0, 1e-6), mot = (i) => 0.5 + 0.5 * Math.sin(P[i][0] * 17 + sd * 3) * Math.cos(P[i][2] * 13 + sd);
  P.forEach((p, i) => {
    const l = Math.hypot(...N[i]) || 1; pos.push((p[0] - (x0 + x1) / 2) * k, (p[1] - y0) * k, (p[2] - (z0 + z1) / 2) * k); nrm.push(N[i][0] / l, N[i][1] / l, N[i][2] / l);
    const top = clamp(0.5 + 0.5 * N[i][1] / l, 0, 1), t = top * 0.7 + mot(i) * 0.3, c = t < 0.5 ? C.map((x, j) => x + (B[j] - x) * t * 2) : B.map((x, j) => x + (A[j] - x) * (t - 0.5) * 2); col.push(...c);
  });
  for (const t of f) idx.push(t[0], t[1], t[2]);
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), col: new Float32Array(col), idx: new Uint32Array(idx), tris: idx.length / 3, width: Math.max(x1 - x0, z1 - z0) * k, height: (y1 - y0) * k };
}
const E = (id, mat, src, size, o = {}) => ({ id, material: mat, colours: src.colours, size, seed: 3 + id.length * 5, ...o });
/* the ground elements: three shapes a material, sizes 3 to 14 cm, plus glass and the shards */
export const ROCK_ELEMENTS = Object.fromEntries([
  ...Object.entries(ROCK_MATERIALS).flatMap(([m, src]) => { const s = 'rock-pebble-' + m.replace(/^photo-/, '').replace(/^rock-(?=\w)/, ''); return [
    E(s, m, src, 0.07, { detail: 1, flat: 0.62, lump: 0.16 }), E(s + '-slate', m, src, 0.1, { detail: 1, flat: 0.3, lump: 0.22 }), E(s + '-chip', m, src, 0.05, { detail: 0, flat: 0.7, lump: 0.35 })]; }),
  ...Object.entries(ROCK_GEMS).map(([m, src]) => E('rock-gem-' + m, m, src, m === 'glass' ? 0.08 : 0.06, { detail: 1, flat: 0.7, lump: 0.14, shard: src.shard, glow: src.glow })),
].map((e) => [e.id, e]));
const DATA = {};
export const rockData = (id) => (DATA[id] ??= pebbleData(ROCK_ELEMENTS[id]));
/** the crown radius (m) of a ground pebble on a row of `size` metres (as cottonFootprint) */
export const rockFootprint = (id) => 0.5 * rockData(id).width;
export function rockMember(CM, el) {
  const g = rockData(el.id), lum = (() => { let s = 0; for (let i = 0; i < g.col.length; i += 3) s += 0.2126 * g.col[i] + 0.7152 * g.col[i + 1] + 0.0722 * g.col[i + 2]; return s / (g.col.length / 3); })();
  const m = CM.meshMember((THREE) => { const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(g.pos, 3)); G.setAttribute('normal', new THREE.BufferAttribute(g.nrm, 3)); G.setAttribute('color', new THREE.BufferAttribute(g.col, 3));
    G.setAttribute('aFlex', new THREE.BufferAttribute(new Float32Array(g.pos.length / 3 * 2), 2)); G.setIndex(new THREE.BufferAttribute(g.idx, 1)); G.userData.avgLum = lum; return G; },
  { id: el.id, role: 'grass', size: g.height, fit: g.height, spread: 0.5 * g.width, height: g.height, sway: 0, flutter: 0, breathe: 0, glow: el.glow ?? 0, roughness: el.glow ? 0.25 : 0.85, contrast: 0.4, translucent: el.glow ? 0.3 : 0, avgLum: lum });
  m.tris = g.tris; return m;
}
export const ROCK_MEMBERS = Object.fromEntries(Object.values(ROCK_ELEMENTS).map((el) => [el.id, (CM) => rockMember(CM, el)]));

// ------------------------------------------------------------------------------------------------ the placed rocks
/** [catalog id, band, natural height m (the catalogue's h: the plan's size), size range (x the natural height), weight, kind, materials (Library ids; a gap rock's are derived from its stone and photo, the check compares)] */
const GAP = (n, band, h, range, w, kind, mats) => ({ id: 'preset-gap-rock-' + n, family: 'gaps', band, h, range, w, kind, mats });
const GRO = (n, band, range, w, kind, mats = ['grotto-shader-rock-skin']) => ({ id: n, family: 'grotto', band, h: 1, range, w, kind, mats });
const BLO = (n, band, range, w, kind, mats = ['blossom-stone-fur']) => ({ id: n, family: 'blossom', band, h: 1, range, w, kind, mats });
export const ROCK_PLACED = [
  /* huge: 8 to 14 m */
  GAP('limestone-scar', 'huge', 10, [0.9, 1.4], 3, 'cliff-bed', ['rock-strata', 'photo-rock-boulder-dry']), GAP('crete-badlands', 'huge', 14, [0.7, 1.0], 1.5, 'badland', ['photo-dry-ground-01']),
  GAP('pillar', 'huge', 11, [0.9, 1.3], 2, 'pillar', ['rock-strata', 'photo-worn-rock-natural-01']), GAP('basalt-columns', 'huge', 7, [1.2, 1.8], 1, 'columns', ['photo-dark-rock']),
  GAP('gritstone-tor', 'huge', 5.5, [1.5, 2.1], 3, 'tor', ['rock-strata', 'photo-rock-08']), GAP('granite-tor', 'huge', 4, [2, 2.6], 3, 'tor', ['rock-granite', 'photo-tiger-rock']),
  GAP('outcrop', 'huge', 5, [1.7, 2.4], 2.5, 'outcrop', ['rock-strata', 'photo-worn-rock-natural-01']), GAP('teal-strata', 'huge', 5, [1.6, 2.2], 1.5, 'outcrop', ['rock-strata', 'photo-worn-rock-natural-01']),
  /* big: 2.5 to 6 m */
  GAP('granite-tor', 'big', 4, [0.65, 1.2], 3, 'tor', ['rock-granite', 'photo-tiger-rock']), GAP('gritstone-tor', 'big', 5.5, [0.5, 0.9], 2, 'tor', ['rock-strata', 'photo-rock-08']),
  GAP('outcrop', 'big', 5, [0.5, 0.9], 2, 'outcrop', ['rock-strata', 'photo-worn-rock-natural-01']), GAP('aegean-granite', 'big', 2.4, [1.2, 2], 2.5, 'boulders', ['rock-granite', 'photo-tiger-rock']),
  GAP('terraces', 'big', 2.2, [1.3, 2.2], 1.5, 'terraces', ['rock-strata', 'photo-worn-rock-natural-01']), GAP('basalt-causeway', 'big', 4.2, [0.65, 1.0], 0.6, 'columns', ['photo-dark-rock']),
  /* mid: 0.5 to 2.5 m */
  GAP('granite-boulder', 'mid', 1.5, [0.6, 1.3], 4, 'boulder', ['rock-granite', 'photo-tiger-rock']), GAP('limestone-boulder', 'mid', 1.3, [0.5, 1.4], 4, 'boulder', ['rock-limestone', 'photo-rock-boulder-dry']),
  GAP('gritstone-boulder', 'mid', 1.4, [0.5, 1.4], 3, 'boulder', ['photo-lichen-rock']), GAP('lava-boulders', 'mid', 1.3, [0.5, 1.4], 2, 'boulder', ['photo-dark-rock']),
  GAP('river-boulders', 'mid', 1.4, [0.4, 0.9], 0.8, 'boulder-heap', ['rock-granite', 'photo-rock-01']),
  GRO('grotto-boulders', 'mid', [0.8, 1.4], 2), GRO('grotto-boulders-v1', 'mid', [0.7, 1.3], 2), GRO('grotto-boulders-v2', 'mid', [0.7, 1.3], 2),
  BLO('blossom-outcrops', 'mid', [1.0, 1.6], 1.5), BLO('blossom-outcrops-v1', 'mid', [1.0, 1.6], 1), BLO('blossom-outcrops-v2', 'mid', [1.0, 1.6], 1), BLO('blossom-standing-stone', 'mid', [1.0, 1.7], 1.2), BLO('blossom-standing-stone-v1', 'mid', [1.0, 1.7], 0.8), BLO('blossom-standing-stone-v2', 'mid', [1.0, 1.7], 0.8), GRO('grotto-boulder-vines', 'mid', [0.6, 1.4], 1), GRO('grotto-boulder-vines-v1', 'mid', [0.6, 1.4], 0.8), GRO('grotto-boulder-vines-v2', 'mid', [0.6, 1.4], 0.8), BLO('blossom-boulders-component', 'mid', [0.6, 1.3], 2.5),
  BLO('blossom-stone-cluster', 'mid', [0.5, 1.2], 2), BLO('blossom-stone-cluster-v1', 'mid', [0.5, 1.2], 1.5), BLO('blossom-stone-cluster-v2', 'mid', [0.5, 1.2], 1.5),
  BLO('blossom-bank-stones', 'mid', [0.5, 1.2], 2), BLO('blossom-bank-stones-v1', 'mid', [0.5, 1.2], 1.5), BLO('blossom-bank-stones-v2', 'mid', [0.5, 1.2], 1.5),
  GRO('grotto-glass-stones', 'mid', [0.5, 1.1], 1.5, 'glass'), GRO('grotto-glass-stones-v1', 'mid', [0.5, 1.1], 1, 'glass'), GRO('grotto-glass-stones-v2', 'mid', [0.5, 1.1], 1, 'glass'),
  GRO('grotto-amethyst', 'mid', [0.5, 1.1], 1.5, 'crystal'), GRO('grotto-amethyst-v1', 'mid', [0.5, 1.1], 1, 'crystal'), GRO('grotto-amethyst-v2', 'mid', [0.5, 1.1], 1, 'crystal'),
  GRO('grotto-ice-crystals', 'mid', [0.5, 1.1], 1.2, 'crystal'), GRO('grotto-ice-crystals-v1', 'mid', [0.5, 1.1], 0.8, 'crystal'), GRO('grotto-ice-crystals-v2', 'mid', [0.5, 1.1], 0.8, 'crystal'),
  GRO('grotto-rock-crystals', 'mid', [0.5, 1.2], 1.5, 'crystal'), GRO('grotto-rock-crystals-v1', 'mid', [0.5, 1.2], 1, 'crystal'), GRO('grotto-rock-crystals-v2', 'mid', [0.5, 1.2], 1, 'crystal'),
  GRO('grotto-violet-rosettes', 'mid', [0.5, 1.0], 1, 'crystal'),
  /* small: 0.1 to 0.6 m (clusters of pebbles, scaled down) */
  { id: 'preset-component-kit-stones', family: 'components', band: 'small', h: 0.16, range: [0.8, 1.6], w: 4, kind: 'pebbles', mats: ['cobbles'] },
  GRO('grotto-pebbles', 'small', [0.15, 0.4], 2.5, 'pebbles'), GRO('grotto-pebbles-v1', 'small', [0.15, 0.4], 2, 'pebbles'), GRO('grotto-pebbles-v2', 'small', [0.15, 0.4], 2, 'pebbles'),
  GRO('grotto-gravel', 'small', [0.12, 0.3], 2, 'pebbles'), GRO('grotto-gravel-v1', 'small', [0.12, 0.3], 1.5, 'pebbles'), GRO('grotto-gravel-v2', 'small', [0.12, 0.3], 1.5, 'pebbles'),
  BLO('blossom-pebbles', 'small', [0.15, 0.4], 2.5, 'pebbles'), BLO('blossom-pebbles-v1', 'small', [0.15, 0.4], 2, 'pebbles'), BLO('blossom-pebbles-v2', 'small', [0.15, 0.4], 2, 'pebbles'),
  BLO('blossom-gravel', 'small', [0.12, 0.3], 2, 'pebbles'), BLO('blossom-gravel-v1', 'small', [0.12, 0.3], 1.5, 'pebbles'), BLO('blossom-gravel-v2', 'small', [0.12, 0.3], 1.5, 'pebbles'),
];
/** rock hits left out, with the reason (the check compares this and ROCK_PLACED with the Library's rock hits: nothing silently missing) */
export const ROCK_SKIPPED = {
  'crystalline-crystalline-8100add5': 'a Library mesh, not a recipe: a layer builds recipes (r:); meshes join through the brush path (kind mesh), next', 'crystalline-ice-column-cluster-871ac31d': 'a Library mesh (see crystalline-crystalline)', 'crystalline-rose-diamond-shard-89d9079b': 'a Library mesh (see crystalline-crystalline)',
  'component-kit-stones': 'is the member preset-component-kit-stones (the Library id of the same item)', 'component-coral-pillar': 'a coral, not a rock', 'people-cafe-terrace': 'a cafe', 'carpet-ivy-and-moss-on-stone': 'a carpet of ivy and moss, not rocks',
  'preset-gap-rock-limestone-pavement': 'a flat pavement surface of 29k faces and 7 m wide, a ground, not a rock; it would overlap itself',
  'preset-gap-rock-riverbed': 'a field of 2,200 stones over 10 m: placed one by one the fields would overlap; its stones are the ground pebbles',
  'preset-gap-rock-alpine-scree': 'a stone field (see riverbed); scree is the ground pebbles and chips', 'preset-gap-rock-tuscan-stones': 'a stone field (see riverbed)', 'preset-gap-rock-shore-stones': 'a stone field (see riverbed)',
  'preset-gap-rock-desert-stones': 'a stone field (see riverbed)', 'preset-gap-rock-glass-stones': 'a stone field (see riverbed); glass is the glass pebbles and the Grotto glass stones',
  'preset-gap-rock-cliff': 'a cliff face is a wall (the landform kit), not a rock to scatter', 'preset-gap-rock-granite-cliff': 'a cliff face', 'preset-gap-rock-limestone-cliff': 'a cliff face', 'preset-gap-rock-sea-cliff': 'a cliff face',
  'preset-gap-rock-sandstone-cliff': 'a cliff face', 'preset-gap-rock-pastel-cliff': 'a cliff face', 'preset-gap-compose-pavement-ferns': 'a composed stack with ferns, not a rock',
  'grotto-rock-mushrooms': 'a fungus', 'blossom-pin-heads': 'pins on stones: a plant', 'grotto-gen-crystals': 'a generator, not an element', 'grotto-gen-glass-rock': 'a generator, not an element',
  'component-glass-stone': 'the glass stone is the ground glass pebble', 'preset-water-rock-cascade': 'water', 'solver-rockfall': 'a simulation', 'sim-gravel-pile': 'a simulation',
};
/** the layers' bands: role ground throughout (the carpet- Library id), each layer one size band; density is what the knobs move */
export const BANDS = { huge: { density: 0.5, max: 400 }, big: { density: 0.1, max: 800 }, mid: { density: 0.15, max: 3000 }, small: { density: 0.02, max: 3000 } };   /* density: tuned so a 20 m tile holds about 2 huge, 10 big, 40 mid, 45 small clusters; max: a layer's plan cap, above what density 2 plans on a 96 m tile so the knob is never pinned */
export const ROCK_CARPET_KNOBS = {
  density: { def: 1, min: 0.2, max: 2, step: 0.05, label: 'Density', plain: 'How many rocks in all: every band thickens together', words: ['dense rocks', 'sparse rocks', 'rock field', 'scattered stones'] },
  size: { def: 1, min: 0.5, max: 1.5, step: 0.05, label: 'Size', plain: 'How big the rocks grow: 1 is the sizes named in the Library, every band scales together', words: ['big rocks', 'small rocks', 'huge boulders', 'pebbles'] },
  bigShare: { def: 1, min: 0, max: 2, step: 0.05, label: 'Big rocks', plain: 'How many of the huge and big rocks: 0 leaves only the mid rocks, small stones and pebbles', words: ['more boulders', 'no boulders', 'giant rocks', 'few big rocks'] },
};
const r3 = (v) => +v.toFixed(3);
/** the preset's layers from the knobs: ratios from the weights, size ranges x size, each band's density x density (x bigShare for huge and big), the ground pebbles as the last layer */
export function rockCarpetLayers(k = {}) {
  const K = { density: k.density ?? 1, size: k.size ?? 1, bigShare: k.bigShare ?? 1 };
  const layers = [];
  for (const band of ['huge', 'big', 'mid', 'small']) {
    const rows = ROCK_PLACED.filter((p) => p.band === band), tot = rows.reduce((a, p) => a + p.w, 0), B = BANDS[band], share = band === 'huge' || band === 'big' ? K.bigShare : 1;
    layers.push({ role: 'ground', band, density: r3(B.density * K.density * share), max: B.max, clumping: band === 'small' ? 0.6 : band === 'mid' ? 0.45 : 0.2,
      members: rows.map((p) => ({ id: 'r:' + p.id, name: p.id.replace(/^preset-(gap-rock|component)-/, '').replace(/-/g, ' '), ratio: r3(p.w / tot), sizeRange: [r3(p.range[0] * K.size), r3(p.range[1] * K.size)] })) });
  }
  const els = Object.values(ROCK_ELEMENTS), wt = (e) => (e.id.endsWith('-chip') ? 0.8 : e.id.endsWith('-slate') ? 0.9 : e.id.startsWith('rock-gem') ? 0.35 : 1), tot = els.reduce((a, e) => a + wt(e), 0);
  layers.push({ role: 'ground', band: 'pebbles', density: r3(K.density), members: els.map((e) => ({ id: e.id, name: e.id.replace(/^rock-/, '').replace(/-/g, ' '), ratio: r3(wt(e) / tot), sizeRange: [r3(0.8 * K.size), r3(1.25 * K.size)] })) });
  return layers;
}
export const ROCK_CARPET = { name: 'All rocks carpet', words: ['all rocks', 'rock carpet', 'rocks and pebbles', 'boulder field', 'stones and boulders', 'scree and boulders', 'rocky ground', 'huge boulders'],
  about: 'Every rock we have in one carpet: pebbles and chips of ten rock materials, glass and crystal shards, boulders, tors and outcrops, and huge rocks of 8 to 14 m standing in it, the small stones skirting the big.' };
