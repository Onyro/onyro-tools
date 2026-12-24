// ARRANGE: where things go, apart from what they are. settle() (settlement.js) is now an arrangement plus a fill: arrange() lays out SLOTS with roles, paths and walls on any terrain and draws nothing; fill() puts a Library item in each role (a house, a bush, a rock, a chapel, a tree); settle() is the Cycladic and Tuscan fills of two of these arrangements. Patterns are data (ARRANGEMENTS): a new pattern is a row, never new code, and structure is kept: rows, rings, runs and clumps, never random scatter. Pure JS, no three.js, no DOM. const A = arrange({ heightfield, region, pattern: 'hilltop-rings', scale: 0.2, seed: 7 }) heightfield: { heightAt(x, z), level } or land-fit's grid { n, size, hf, level }; region: { x, z, r } or { poly }, optional centre: [x, z], line: [[x, z],...] (the along-line pattern) scale: the size of the items against the pattern's own (1 = the village: houses about 6 m; 0.2: bushes about 1.2 m round a tree). Heights scale with it, so slopes keep their meaning. -> { format: 'arrangement/1', pattern, variation, scale, seed, centre, slots, paths, walls, joins, groups, counts } const F = fill(A, { centre: 'botany-tree-olive', ring: [['botany-tree-lentisk', 2], ['botany-tree-hedge', 1]], edge: 'preset-gap-rock-granite-boulder' }, 7) -> { format: 'fill/1', placements: [{ slot, role, item, x, y, z, yaw, s, seed, theme, row }], counts } A slot: { id, role (centre ring row edge path clearing gap landmark garden mass), kind, x, y (the lowest ground under it), z, position, yaw, front, u, v, w, d (metres), footprint ([w, d] in units of scale), corners, rise (ground fall across it), slope, height (the ground at its middle), row (its run or patch: one theme per row), path, back, court, r (clearings), neighbours, touching, group }.
import { clamp, rngFor, hash32 } from './util.js';
import { HASHES, noise1 as noise1D, noise2 as noise2D } from '../attrs/noise.js';
import { gridSampler } from '../recipes/scene-fill.js';   // the land and its near grid, sampled as the scene's terrain samples it

const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
const hashI = HASHES.arrange();   // the shared CPU noise (attrs/noise.js) with this file's own lattice hash: the same numbers as before
export const noise1 = (x, k) => noise1D(x, hashI, k) * 2 - 1;
export const noise2 = (x, z, k) => noise2D(x, z, hashI, k) * 2 - 1;
export const range = (rng, [a, b]) => a + (b - a) * rng();
export const pickW = (rng, list) => { let u = rng() * list.reduce((s, [, w]) => s + w, 0); for (const [v, w] of list) { if ((u -= w) <= 0) return v; } return list[0][0]; };
const merge = (base, over) => { const out = { ...base }; for (const [k, v] of Object.entries(over ?? {})) out[k] = v && typeof v === 'object' && !Array.isArray(v) && base?.[k] && typeof base[k] === 'object' ? merge(base[k], v) : v; return out; };

/** THE STREETS ENGINE's defaults (pattern-space metres, slopes as rise over run, chances 0..1): paths along the contours and down the fall line, plots fronting them in runs, clearings at the junctions */
const STREETS = {
  engine: 'streets', centre: 'harbour', dryMargin: 0.8, rowRole: 'row',
  paths: { from: 'contours', w: [1.8, 2.8], main: 3.2, spacing: 15, cross: 30, meander: 0.5, zig: 0.35, stepAt: 0.1, minDens: 0.12, max: 40, connect: true, trim: true, shoreAt: 1.5 },
  plots: { w: [4.5, 7.5], d: [4.5, 7], run: [3, 7], gap: [2, 6], pitch: 0, setback: [0, 0.4], sides: 'both', court: 0.2, courtAt: 'front', courtD: [3, 4.5], backRow: 0.6, maxSpan: 3.4, touch: 'wall', face: 'path', garden: 1, gardenD: [4, 7], failSkip: 2, failRun: 1 },
  density: { base: 0.95, falloff: 120, slopeHi: 0.6 },
  clearings: { n: [2, 4], r: [4.5, 7], maxSlope: 0.2, minSep: 38, summit: false, landmark: { w: 5, d: 8, p: 0.85 } },
  ridge: null, walls: { court: 1.6, garden: 0.9, terrace: 0 }, edge: { band: 0.1, min: 6 },
};

/* THE PATTERNS. Each is a Library item: an id, a one-line description, its roles, and named variations (data overrides). */
export const ARRANGEMENTS = {
  'contour-rows': merge(STREETS, {
    label: 'Contour rows', line: 'Rows wall to wall along the contours, narrow winding lanes and steps down the fall line, small squares each with a landmark: the Cycladic Chora.',
    roles: ['row', 'path', 'edge', 'clearing', 'landmark', 'garden', 'gap'], defaults: { row: 'preset-building-greek-island-house', path: 'preset-building-greek-island-house', edge: 'preset-building-greek-island-house', landmark: 'preset-component-cycladic-chapel', garden: 'botany-tree-olive', gap: 'botany-tree-oleander' },
    centre: 'harbour',
    paths: { w: [1.5, 2.6], main: 3.0, spacing: 11.5, cross: 26, meander: 0.85, zig: 0.45, minDens: 0.08, max: 70, trim: 'all' },
    plots: { w: [4, 6.8], d: [4.2, 6.5], run: [5, 12], gap: [0.6, 3.6], court: 0.05, courtD: [2.5, 3.5], backRow: 0.95, garden: 0.3, failSkip: 1, failRun: 3, bend: 0.88, overlap: 0.45, joinAngle: 0.94, joinGap: 0.6 },
    density: { base: 1, falloff: 150, plateau: 0.12, slopeHi: 0.7 },
    clearings: { n: [3, 5], r: [3.2, 5], maxSlope: 0.24, minSep: 30, landmark: { w: 5, d: 8, p: 0.9 } },
    ridge: { n: [3, 5], spacing: [15, 22], r: 4 },
    variations: {
      chora: { line: 'The dense island town: houses wall to wall, lanes 1.5 to 3 m, few gardens.' },
      village: { line: 'A looser village: runs of houses with gardens between, lanes further apart.', paths: { w: [1.8, 2.8], main: 3.2, spacing: 15, cross: 30, meander: 0.5, zig: 0.35, max: 40, trim: true }, plots: { w: [4.5, 7.5], d: [4.5, 7], run: [3, 7], gap: [2, 6], court: 0.2, courtD: [3, 4.5], backRow: 0.6, garden: 1, failSkip: 2, failRun: 1, bend: null, overlap: 0.18, joinAngle: 0.985, joinGap: 0.4 }, density: { base: 0.95, falloff: 120, plateau: 0, slopeHi: 0.6 }, clearings: { n: [2, 4], r: [4.5, 7], minSep: 38 } },
      hamlet: { line: 'A few rows round one square.', density: { falloff: 55 }, clearings: { n: [1, 1] }, ridge: null },
    },
  }),
  'hilltop-rings': merge(STREETS, {
    label: 'Hilltop rings', line: 'Rings of rows along the contours round a summit, stepped lanes down the fall line, a centre on the top: the Tuscan hill town, or bushes round a tree on a mound.',
    roles: ['centre', 'ring', 'path', 'edge', 'clearing', 'garden', 'gap'], defaults: { centre: 'botany-tree-olive', ring: 'botany-tree-lentisk', path: 'botany-tree-hedge', edge: 'preset-gap-rock-granite-boulder', garden: 'botany-tree-thyme', gap: 'botany-flower-lavender' },
    centre: 'summit', rowRole: 'ring',
    paths: { w: [2.6, 3.6], main: 4.2, spacing: 21, cross: 42, meander: 0.3, zig: 0.2, stepAt: 0.12, minDens: 0.14, max: 30 },
    plots: { w: [6, 10], d: [7.5, 11], run: [5, 12], gap: [2, 5], setback: [0, 0.2], court: 0.25, courtAt: 'back', courtD: [4, 6], backRow: 0.35, maxSpan: 4.5 },
    density: { base: 0.97, falloff: 105, slopeHi: 0.7 },
    clearings: { n: [1, 2], r: [8, 14], maxSlope: 0.15, minSep: 60, summit: true, landmark: { w: 9, d: 14, p: 1 } },
    variations: {
      town: { line: 'The hill town: terraced rows, courtyards behind, a piazza and a church on the top.' },
      planting: { line: 'Plants, not houses: clumps instead of shared walls, no courtyards, paths that may end.', paths: { connect: false }, plots: { court: 0, touch: 'clump', face: 'free', backRow: 0.5 }, walls: { court: 0, garden: 0 } },
    },
  }),
  /*
 * THE HILL TOWN ON ITS RIDGES: the main streets run along
 * the crests of the ridges (Siena's three meet at the Croce del Travaglio), lanes follow the contours of the flanks, steep lanes and stairs drop between them; every lane is lined on both sides by
 * rows that front it and reach back to meet the rows of the lane behind, so a block fills solid (a courtyard garden where it is deeper, orti where the town thins into its valleys). The civic spaces
 * (o.civic, a whole town; a band a photo measured has none): a fan-shaped piazza at the head of the valley below the junction of the ridges with the town hall and its tower on its low side (Il Campo,
 * the Palazzo Pubblico, the Torre del Mangia), the cathedral on the summit with its square in front (the Duomo), a church at the end of each spur (San Domenico). Metres at scale 1.
 */
  'hill-town': merge(STREETS, {
    label: 'Hill town on its ridges', line: 'Main streets along the ridge crests, lanes along the contours and steep stepped lanes between, rows lining every lane back to back so each block fills solid; a fan-shaped piazza with the town hall below the junction of the ridges, the cathedral on its square at the summit, a church at each spur\'s end: the Tuscan hill town (Siena).',
    roles: ['row', 'path', 'edge', 'clearing', 'landmark', 'garden'], defaults: { row: 'preset-building-siena-row', path: 'preset-building-tuscan-hill-house', edge: 'preset-building-tuscan-hill-house', landmark: 'preset-building-siena-duomo', garden: 'botany-tree-olive' },
    centre: 'summit', rowRole: 'row',
    ridges: { cell: 6, area: 12000, minLen: 80, reach: 35, bridge: 210, dip: 4, merge: 60, smooth: 3, w: [5, 6.5] },   // area: the climbing area (m2) that makes a crest; reach: a crest the town follows tops out at most this far under the summit; bridge: a saddle's reach (crestsOf)
    paths: { from: 'ridges', w: [3, 4.2], main: 5.5, spacing: 42, cross: 110, meander: 0.1, zig: 0.2, stepAt: 0.12, minDens: 0.2, max: 70, connect: true, trim: true, minPts: 25, minLoop: 260, smooth: 6 },   // minPts: a contour lane at least 50 m; minLoop: no ring round a knob shorter than this
    plots: { mode: 'frontage', w: [5, 8.5], d: [9, 19], setback: [0, 0], chord: 1.4, chordMax: 44, solidAt: 0.35, court: 0, backRow: 0, garden: 1, gardenD: [4, 14], orto: true, maxSpan: 7, touch: 'wall', joinAngle: 0.95, joinGap: 1.0 },   // chord: how far a row's front may stand off its curving lane (m); joinAngle, joinGap: two houses either side of a bend still share their wall
    density: { base: 1, falloff: 1e5, slopeHi: 0.9, crest: [14, 28] },   // crest: built solid down to 14 m below the nearest crest, nothing below 28 m (the valleys stay gardens)
    clearings: null,
    piazzas: { fan: { r: [48, 64], spread: 200, margin: [18, 34], fall: 3, maxLevel: 14, crestCost: 4, clear: 10, armClear: 0.35, minArms: 3, minFromTop: 90, hall: { share: 0.62, d: 24 }, tower: { w: 8, d: 8 }, ring: 4 },
      top: { w: 40, d: 76, parvis: [40, 32] }, ends: { w: 24, d: 52, square: [24, 22], slide: 40, max: 3, minLen: 70 } },
    edge: { band: 0.05, min: 6 },
    variations: {
      city: { line: 'The city on its ridges: the fan piazza and its town hall, the cathedral\'s square, a church at each spur\'s end.' },
      town: { line: 'A smaller town: one piazza with its town hall, a church on the summit, lanes closer, no spur churches.', paths: { spacing: 30, cross: 40 }, plots: { d: [8, 13] }, piazzas: { fan: { r: [28, 38], margin: [14, 24], hall: { share: 0.55, d: 16 }, tower: { w: 6, d: 6 } }, top: { w: 18, d: 34, parvis: [24, 20] }, ends: null } },
    },
  }),
  terraces: merge(STREETS, {
    label: 'Terraces', line: 'Level strips along the contours, one row on each, a retaining wall on the downhill edge, steps up the slope: olive and vine terraces.',
    roles: ['row', 'path', 'edge', 'gap'], defaults: { row: 'botany-tree-olive', path: 'botany-tree-cypress', edge: 'botany-tree-olive', gap: 'botany-tree-thyme' },
    centre: 'middle',
    paths: { w: [1.0, 1.4], main: 1.4, spacing: 7, cross: 48, meander: 0.12, zig: 0.12, stepAt: 0.1, minDens: 0.05, max: 60, connect: false },
    plots: { w: [2.4, 3.2], d: [2.4, 3.2], run: [6, 14], gap: [0.5, 2.5], pitch: 2.4, setback: [0.6, 1.0], sides: 'down', court: 0, backRow: 0, garden: 0, touch: 'none', face: 'path', maxSpan: 2.5 },
    density: { base: 1, falloff: 1e5, slopeHi: 1.2 }, clearings: null, walls: { court: 0, garden: 0, terrace: 1.1 }, edge: { band: 0.06, min: 4 },
    variations: { olive: { line: 'Olive terraces, a tree every 5 m.' }, vine: { line: 'Vine rows, close set.', paths: { spacing: 4.5 }, plots: { w: [1.2, 1.5], d: [1.2, 1.5], pitch: 0.4, run: [10, 30], gap: [0.4, 1] } } },
  }),
  'along-line': merge(STREETS, {
    label: 'Along a line', line: 'Runs on both sides of a line (a lane, an avenue, a shore), a second row behind in places: an avenue, a hedgerow, a waterfront.',
    roles: ['row', 'edge', 'gap', 'garden'], defaults: { row: 'botany-tree-cypress', edge: 'botany-tree-hedge', gap: 'botany-flower-lavender', garden: 'botany-tree-lemon' },
    centre: 'middle', paths: { from: 'line', w: [3, 3], main: 4, cross: 0, minDens: 0, max: 1, trim: false },
    plots: { w: [3, 4.5], d: [3, 4.5], run: [3, 8], gap: [1, 4], pitch: 1.2, court: 0, backRow: 0.35, garden: 0.4, touch: 'clump', face: 'path' },
    density: { base: 1, falloff: 1e5, slopeHi: 1 }, clearings: null, walls: { court: 0, garden: 0 },
    variations: { avenue: { line: 'An avenue: one tree each side at a steady step.', plots: { run: [40, 60], gap: [0, 0], backRow: 0, pitch: 4 } }, shore: { line: 'Along the shore: the contour just above the water.', paths: { from: 'shore' } } },
  }),
  /*
 * THE CANAL RING: concentric canals round an old core, a horseshoe open to the water or the eye; a quay with trees on each bank; narrow deep houses fronting
 * the water, back to back across the block with courtyard gardens between; cross streets every block, bridging each canal; a landmark every few blocks. Metres at scale 1.
 */
  'canal-rings': {
    engine: 'canals', label: 'Canal rings', line: 'Concentric canals round an old core, tree-lined quays on both banks, narrow deep houses back to back with courtyard gardens between, cross streets bridging the canals, a landmark every few blocks: the Amsterdam canal ring.',
    roles: ['row', 'garden', 'quay', 'bridge', 'landmark', 'edge'], defaults: { row: 'preset-building-dutch-canal-house', edge: 'preset-building-dutch-canal-house', garden: 'botany-tree-linden', quay: 'botany-tree-linden', bridge: null, landmark: 'preset-building-stacked-church-tower' },
    centre: 'middle', dryMargin: 0.2,
    rings: { n: [3, 4], first: [85, 100], spacing: [118, 138], span: 0.6, sides: 7, open: 'eye' },   // first: the inner canal from the core; spacing: canal to canal; span: the share of a full turn; sides: straight reaches per half turn
    canal: { w: [22, 26] }, quay: { w: [8, 10], every: 9, edge: 1.4 },   // quay: the street on each bank (w), a tree every `every` metres, `edge` metres from the water
    cross: { every: [150, 210], w: [6, 8] },   // the cross streets (along the radius) and their bridges
    plots: { w: [5, 8.5], d: [15, 22], pitch: 0, garden: [6, 30], minRoom: 9 },   // narrow deep lots, walls shared along the quay; the garden runs back to the block's middle (at most garden[1])
    landmark: { every: 5, w: 26, d: 38 },   // a block in `every` keeps a landmark slot in the middle of one of its rows
    density: { base: 1, slopeHi: 0.2 }, edge: { band: 0, min: 0 },
    variations: {
      grachtengordel: { line: 'The 17th-century ring: three or four canals, a horseshoe open to the harbour.' },
      town: { line: 'A canal town: two rings closer in, shorter blocks.', rings: { n: [2, 2], first: [45, 55], spacing: [80, 95] }, cross: { every: [100, 140] }, plots: { d: [12, 17] } },
    },
  },
  cluster: {
    engine: 'cluster', label: 'Cluster round a landmark', line: 'A centre, then rings of runs round it, smaller and sparser outwards: bushes round a tree, rocks round a pond, huts round a well.',
    roles: ['centre', 'ring', 'edge', 'gap', 'clearing'], defaults: { centre: 'botany-tree-oak', ring: 'botany-tree-hedge', edge: 'preset-gap-rock-granite-boulder', gap: 'botany-flower-lavender', clearing: null },
    centre: 'middle', dryMargin: 0.2, core: 0, centreSlot: { w: 8, d: 8 },
    ring: { first: 2, spacing: 5.5, grow: 0.06, n: 5, run: [2, 5], gap: [1, 3.5], wobble: 0.22, shrink: 0.9 },
    plots: { w: [3, 4.5], d: [3, 4.5], maxSpan: 3 }, density: { base: 1, falloff: 38, slopeHi: 1 }, edge: { band: 0.12, min: 3 },
    variations: {
      grove: { line: 'A tree with its understorey in rings.' },
      pond: { line: 'A pond in the middle: stones on its rim in clumps, plants behind.', centre: 'water', core: 'water', centreSlot: null, defaults: { 'ring.ring-1': 'preset-gap-rock-granite-boulder', ring: 'preset-gap-tendrils-reeds', edge: 'botany-tree-hedge', gap: 'preset-gap-fern-maidenhair' }, ring: { first: 0.6, spacing: 3.5, n: 4, run: [3, 7], gap: [0.5, 2.5], shrink: 0.95 }, plots: { w: [1.6, 2.6], d: [1.6, 2.6] }, density: { falloff: 30 } },
    },
  },
  glades: {
    engine: 'glades', label: 'Glades in a mass', line: 'A dense mass on a lattice with clearings carved out, an edge band round each, paths joining them: a forest with glades.',
    roles: ['mass', 'edge', 'clearing', 'path', 'landmark'], defaults: { mass: [['botany-tree-beech', 3], ['botany-tree-oak', 2], ['botany-tree-birch', 1]], edge: 'botany-tree-hawthorn', path: 'botany-tree-hedge', landmark: 'botany-tree-oak', clearing: null },
    centre: 'middle', dryMargin: 0.3, mass: { pitch: 7.5, jitter: 0.16 }, plots: { w: [5, 8] }, patch: 32,
    glades: { n: [3, 5], r: [11, 22], minSep: 20, wobble: 0.28, landmark: true }, paths: { w: 2.4, lined: 4 }, edge: { band: 7, rim: 6 }, density: { base: 1, slopeHi: 1.1 },
    variations: { woodland: { line: 'Mixed woodland with a few glades.' }, clearings: { line: 'More, smaller glades.', glades: { n: [5, 8], r: [7, 13] } } },
  },
};

export function patternOf(pattern, variation = null) {
  let P;
  if (typeof pattern === 'string') { const [id, vr] = pattern.split(':'); P = ARRANGEMENTS[id]; if (!P) throw new Error('arrange: unknown pattern ' + pattern); P = { id, ...P }; variation ??= vr ?? null; }
  else { const base = ARRANGEMENTS[pattern?.base ?? 'contour-rows']; P = merge({ ...base, id: pattern?.id ?? 'custom' }, { ...pattern, base: undefined }); }
  if (variation && P.variations?.[variation]) P = { ...merge(P, P.variations[variation]), variation };
  return P;
}

/** any terrain as { heightAt, level }: a function terrain passes through; land-fit's grid { n, size, hf } is read bilinear, centred on 0, 0 (sdk/src/lens/land-fit.js gridWorld) */
export function terrainOf(t) {
  if (t && typeof t.heightAt === 'function') return { heightAt: t.heightAt, level: Number.isFinite(t.level) ? t.level : -1e9 };
  if (t && t.hf && t.n) {
    return { heightAt: gridSampler(t), level: Number.isFinite(t.level) ? t.level : 0 };
  }
  throw new Error('arrange: the heightfield needs heightAt(x, z) or { n, size, hf }');
}

export function regionOf(R = {}) {
  if (Array.isArray(R.poly) && R.poly.length >= 3) {
    const P = R.poly, xs = P.map((p) => p[0]), zs = P.map((p) => p[1]), c = [xs.reduce((a, b) => a + b) / P.length, zs.reduce((a, b) => a + b) / P.length];
    const inside = (x, z) => { let o = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) o = !o; } return o; };
    const edge = (x, z) => { let m = 1e9; for (let i = 0, j = P.length - 1; i < P.length; j = i++) m = Math.min(m, segDist(x, z, P[j], P[i])); return m; };
    return { inside, edge, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], c, r: Math.max(...P.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1]))) };
  }
  const x = R.x ?? 0, z = R.z ?? 0, r = R.r ?? 120;
  return { inside: (px, pz) => (px - x) ** 2 + (pz - z) ** 2 <= r * r, edge: (px, pz) => r - Math.hypot(px - x, pz - z), box: [x - r, z - r, x + r, z + r], c: [x, z], r };
}
const scaleRegion = (R = {}, k) => ({ ...R, ...(R.poly ? { poly: R.poly.map(([x, z]) => [x * k, z * k]) } : {}), ...(R.x != null ? { x: R.x * k } : {}), ...(R.z != null ? { z: R.z * k } : {}), ...(R.r != null ? { r: R.r * k } : {}), ...(R.centre ? { centre: [R.centre[0] * k, R.centre[1] * k] } : {}), ...(R.line ? { line: R.line.map(([x, z]) => [x * k, z * k]) } : {}) });

/** a coarse spatial hash for oriented boxes */
export function hashGrid(cell = 12) {
  const m = new Map(), keys = (b) => { const out = []; for (let i = Math.floor(b[0] / cell); i <= Math.floor(b[2] / cell); i++) for (let j = Math.floor(b[1] / cell); j <= Math.floor(b[3] / cell); j++) out.push(i + ',' + j); return out; };
  return { add(o) { for (const k of keys(o.box)) { if (!m.has(k)) m.set(k, []); m.get(k).push(o); } }, near(b) { const s = new Set(); for (const k of keys(b)) for (const o of m.get(k) ?? []) s.add(o); return s; } };
}
/** an oriented box: centre, u (unit, half-length hw), v (unit, half-length hd) */
export const obb = (cx, cz, ux, uz, hw, hd, extra = {}) => { const vx = -uz, vz = ux, R = Math.abs(ux) * hw + Math.abs(vx) * hd, Rz = Math.abs(uz) * hw + Math.abs(vz) * hd; return { cx, cz, ux, uz, vx, vz, hw, hd, box: [cx - R, cz - Rz, cx + R, cz + Rz], ...extra }; };
const frame = (cx, cz, ux, uz, vx, vz, hw, hd) => Object.assign(obb(cx, cz, ux, uz, hw, hd), { vx, vz });
export const corners = (o) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [o.cx + o.ux * o.hw * a + o.vx * o.hd * b, o.cz + o.uz * o.hw * a + o.vz * o.hd * b]);
function obbHit(A, B, shrink = 0) {
  const dx = B.cx - A.cx, dz = B.cz - A.cz, aw = Math.max(0, A.hw - shrink), ad = Math.max(0, A.hd - shrink), bw = Math.max(0, B.hw - shrink), bd = Math.max(0, B.hd - shrink);
  for (const [ax, az] of [[A.ux, A.uz], [A.vx, A.vz], [B.ux, B.uz], [B.vx, B.vz]]) {
    const ra = aw * Math.abs(A.ux * ax + A.uz * az) + ad * Math.abs(A.vx * ax + A.vz * az), rb = bw * Math.abs(B.ux * ax + B.uz * az) + bd * Math.abs(B.vx * ax + B.vz * az);
    if (Math.abs(dx * ax + dz * az) >= ra + rb) return false;
  }
  return true;
}
const obbDist = (o, x, z) => { const px = x - o.cx, pz = z - o.cz, a = Math.max(0, Math.abs(px * o.ux + pz * o.uz) - o.hw), b = Math.max(0, Math.abs(px * o.vx + pz * o.vz) - o.hd); return Math.hypot(a, b); };
/** a polyline [[x, z], ...] walked by arc length */
export function arcOf(pts) {
  const S = [0]; for (let i = 1; i < pts.length; i++) S.push(S[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const at = (s) => { s = clamp(s, 0, S[S.length - 1]); let i = 1; while (i < S.length - 1 && S[i] < s) i++; const a = pts[i - 1], b = pts[i], L = S[i] - S[i - 1] || 1, t = (s - S[i - 1]) / L, tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L; return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, tx, tz }; };
  return { len: S[S.length - 1], at };
}
const segDist = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz || 1e-9, t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / L, 0, 1); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
const lineDist = (x, z, pts) => { let m = 1e9; for (let i = 1; i < pts.length; i++) m = Math.min(m, segDist(x, z, pts[i - 1], pts[i])); return m; };
/** polygons [[x, z], ...]: inside (even-odd), the distance to the edge, near (inside or within m), meet (a vertex of one inside the other, or the centres) */
const inPoly = (x, z, P) => { let o = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) o = !o; } return o; };
const polyEdge = (x, z, P) => { let m = 1e9; for (let i = 0, j = P.length - 1; i < P.length; j = i++) m = Math.min(m, segDist(x, z, P[j], P[i])); return m; };
const nearPoly = (x, z, P, m = 0) => inPoly(x, z, P) || (m > 0 && polyEdge(x, z, P) < m);
const midOf = (P) => [P.reduce((s, p) => s + p[0], 0) / P.length, P.reduce((s, p) => s + p[1], 0) / P.length];
const polysMeet = (A, B) => A.some(([x, z]) => inPoly(x, z, B)) || B.some(([x, z]) => inPoly(x, z, A)) || inPoly(...midOf(A), B) || inPoly(...midOf(B), A);
/** a polyline resampled every `step` metres; and cut into the pieces that stay out of the polygons (at least `min` points each) */
function resample(pts, step = 2) { const A = arcOf(pts), out = []; for (let s = 0; s < A.len; s += step) { const p = A.at(s); out.push([p.x, p.z]); } const e = pts[pts.length - 1]; out.push([e[0], e[1]]); return out; }
function cutBy(pts, polys, min = 4) { const out = []; let cur = []; for (const p of pts) { if (polys.some((P) => inPoly(p[0], p[1], P))) { if (cur.length >= min) out.push(cur); cur = []; } else cur.push(p); } if (cur.length >= min) out.push(cur); return out; }

/*
 * THE CRESTS, read as the rivers of the upside-down ground: on a grid of RG.cell metres each cell climbs to its steepest higher
 * neighbour, and every cell carries the area that climbs through it; where that area reaches RG.area the cell is on a crest (the flanks of a ridge both climb onto it, while a plain slope only
 * passes its own strip along). the climbing flow
 * finds broad crests and shoulders alike. Each crest line runs from its node (a peak, or the line it climbs into) out to its low end: 'spur' where it dies inside the region, 'edge' at the region's
 * edge or the water, 'join' where its low end lies within RG.bridge of another tree's crest (a saddle: Siena's north ridge and the Città ridge meet over the Croce). Lines shorter than RG.minLen are
 * dropped; each is smoothed (RG.smooth cells either side). Nodes: the summit (the highest peak) and every point where lines meet, with the directions of their arms; nodes within RG.merge are one.
 * RG: P.ridges. -> { ridges: [{ id, xz, end, len }], nodes: [{ x, z, arms (radians), top }] }
 */
function crestsOf(G, R, RG, TOP) {
  const { H, dry } = G, c = RG.cell, x0 = R.box[0], z0 = R.box[1], nx = Math.max(2, Math.ceil((R.box[2] - x0) / c) + 1), nz = Math.max(2, Math.ceil((R.box[3] - z0) / c) + 1), n = nx * nz;
  const hs = new Float32Array(n), ins = new Uint8Array(n), up = new Int32Array(n).fill(-1), acc = new Float32Array(n), at = (k) => [x0 + (k % nx) * c, z0 + Math.floor(k / nx) * c];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i, x = x0 + i * c, z = z0 + j * c; if (R.inside(x, z) && dry(x, z)) { ins[k] = 1; hs[k] = H(x, z); } }
  const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]], order = [], rim = new Uint8Array(n);
  for (let k = 0; k < n; k++) {
    if (!ins[k]) continue; order.push(k); const i = k % nx, j = (k - i) / nx; let best = 0;
    for (const [di, dj] of D8) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= nx || b >= nz || !ins[b * nx + a]) { rim[k] = 1; continue; } const s = (hs[b * nx + a] - hs[k]) / (di && dj ? 1.4142 : 1); if (s > best) { best = s; up[k] = b * nx + a; } }
  }
  order.sort((a, b) => hs[a] - hs[b]); for (const k of order) acc[k] += c * c;
  for (const k of order) if (up[k] >= 0) acc[up[k]] += acc[k];
  const ridge = (k) => k >= 0 && ins[k] && acc[k] >= RG.area, feeds = new Uint16Array(n);
  for (const k of order) if (ridge(k) && ridge(up[k])) feeds[up[k]]++;
  const chainLen = (k) => { let m = 0; while (k >= 0 && m < 1e5) { m++; k = up[k]; } return m; };
  const leaves = order.filter((k) => ridge(k) && !feeds[k]).map((k) => ({ k, m: chainLen(k) })).sort((a, b) => b.m - a.m);
  const owner = new Int32Array(n).fill(-1), raw = [];
  for (const { k: leaf } of leaves) {
    const id = raw.length, cells = []; let k = leaf;
    while (k >= 0 && owner[k] < 0) { owner[k] = id; cells.push(k); k = up[k]; }
    raw.push({ id, cells, junction: k >= 0 ? k : null, leaf, rim: !!rim[leaf] });
  }
  const rootOf = (L) => { let q = L, m = 0; while (q.junction != null && m++ < 200) q = raw[owner[q.junction]]; return q.cells[q.cells.length - 1]; };
  const smooth = (P) => P.map((p, i) => { if (i === 0 || i === P.length - 1) return p; let sx = 0, sz = 0, m = 0; for (let k = Math.max(0, i - RG.smooth); k <= Math.min(P.length - 1, i + RG.smooth); k++) { sx += P[k][0]; sz += P[k][1]; m++; } return [sx / m, sz / m]; });
  const ridges = [], nodes = [], keep = new Map(), hTop = H(TOP.x, TOP.z);
  for (const L of raw) {
    const xz = [...(L.junction != null ? [at(L.junction)] : []), ...L.cells.slice().reverse().map(at)], len = arcOf(xz).len; if (len < RG.minLen || (RG.reach && H(...xz[0]) < hTop - RG.reach)) continue;   /* a low spur on a flank is not one of the town's crests */
    let cut = RG.reach ? xz.findIndex(([x, z]) => H(x, z) < hTop - RG.reach * 1.2) : -1; if (cut >= 0 && arcOf(xz.slice(0, cut)).len < RG.minLen) continue;   /* a crest running down into the valley ends where the town's floor is */
    const P = cut >= 0 ? xz.slice(0, cut) : xz, r = { id: ridges.length, xz: smooth(P), end: cut >= 0 ? 'spur' : L.rim ? 'edge' : 'spur', len: arcOf(P).len, root: rootOf(L), from: L.junction, raw: L }; ridges.push(r); keep.set(L.id, r);
  }
  // SADDLES: a crest whose low end lies within RG.bridge of another tree's crest climbs over the saddle into it, when the ground between stays high (never more than RG.dip under the lower
  // end: a saddle, not a valley); one crossing between two trees (Siena: the Città ridge's two knobs, and the summit's shoulder down to the Croce, where the north ridge comes in)
  const ptsOf = (r) => r.xz.map(([x, z]) => ({ x, z, r })), crossed = new Set(), high = (a, b) => { const lo = Math.min(H(...a), H(...b)) - (RG.dip ?? 4); for (let k = 1; k < 12; k++) { const t = k / 12; if (H(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) < lo) return false; } return true; };
  for (const r of [...ridges].sort((a, b) => b.len - a.len)) {
    if (r.end !== 'spur') continue; const e = r.xz[r.xz.length - 1]; let best = null;
    for (const q of ridges) { if (q === r || q.root === r.root || crossed.has([r.root, q.root].sort().join('|'))) continue; for (const p of ptsOf(q)) { const d = Math.hypot(p.x - e[0], p.z - e[1]); if (d < RG.bridge && (!best || d < best.d) && high(e, [p.x, p.z])) best = { d, p }; } }
    if (best) { crossed.add([r.root, best.p.r.root].sort().join('|')); r.xz.push([best.p.x, best.p.z]); r.end = 'join'; r.joins = best.p.r.id; r.len = arcOf(r.xz).len; }
  }
  const dirAt = (P, i, k) => { const a = P[Math.max(0, Math.min(P.length - 1, i))], b = P[Math.max(0, Math.min(P.length - 1, i + k))]; return Math.atan2(b[1] - a[1], b[0] - a[0]); };
  const onLine = (q, x, z) => { let bi = 0, bd = 1e18; q.xz.forEach(([px, pz], i) => { const d = (px - x) ** 2 + (pz - z) ** 2; if (d < bd) { bd = d; bi = i; } }); return bi; };
  const armsOn = (q, i) => { const A = arcOf(q.xz.slice(0, i + 1)).len, B = q.len - A, out = []; if (A > 40) out.push(dirAt(q.xz, i, -4)); if (B > 40) out.push(dirAt(q.xz, i, 4)); return out; };
  // the nodes: the summit, each peak a crest starts from, every point where a crest meets another (its start on its parent, its low end over a saddle)
  const top = { x: TOP.x, z: TOP.z, arms: [], top: true }; nodes.push(top);
  for (const r of ridges) {
    const s = r.xz[0], d0 = dirAt(r.xz, 0, 4);
    if (r.from == null) { if (Math.hypot(s[0] - TOP.x, s[1] - TOP.z) < RG.merge) top.arms.push(d0); else nodes.push({ x: s[0], z: s[1], arms: [d0], top: false }); }
    else { const q = keep.get(owner[r.from]) ?? null; nodes.push({ x: s[0], z: s[1], arms: [d0, ...(q ? armsOn(q, onLine(q, s[0], s[1])) : [])], top: false }); }
    if (r.end === 'join') { const e = r.xz[r.xz.length - 1], q = ridges[r.joins]; nodes.push({ x: e[0], z: e[1], arms: [dirAt(r.xz, r.xz.length - 1, -4), ...armsOn(q, onLine(q, e[0], e[1]))], top: false }); }
  }
  const angD = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))), merged = [];
  for (const nd of nodes) { const m = merged.find((q) => Math.hypot(q.x - nd.x, q.z - nd.z) < RG.merge); if (!m) { merged.push({ ...nd, arms: [...nd.arms] }); continue; } if (nd.top) { m.top = true; m.x = nd.x; m.z = nd.z; } for (const a of nd.arms) if (!m.arms.some((b) => angD(a, b) < 0.5)) m.arms.push(a); }
  for (const r of ridges) { delete r.raw; delete r.root; }
  return { ridges, nodes: merged };
}

/** how far each point lies below its nearest crest point (the summit counts), on a coarse grid read bilinear: a hill town is built down from its crests, its valleys stay gardens */
function dropField(G, R, RD, TOP, cell = 8) {
  const pts = [[TOP.x, TOP.z, G.H(TOP.x, TOP.z)]]; for (const r of RD.ridges) for (let i = 0; i < r.xz.length; i += 2) pts.push([r.xz[i][0], r.xz[i][1], G.H(r.xz[i][0], r.xz[i][1])]);
  const x0 = R.box[0], z0 = R.box[1], nx = Math.ceil((R.box[2] - x0) / cell) + 2, nz = Math.ceil((R.box[3] - z0) / cell) + 2, F = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + i * cell, z = z0 + j * cell; let bd = 1e18, bh = 0; for (const p of pts) { const d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < bd) { bd = d; bh = p[2]; } } F[j * nx + i] = bh - G.H(x, z); }
  return (x, z) => { const u = clamp((x - x0) / cell, 0, nx - 1.001), v = clamp((z - z0) / cell, 0, nz - 1.001), i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j; return (F[j * nx + i] * (1 - fu) + F[j * nx + i + 1] * fu) * (1 - fv) + (F[(j + 1) * nx + i] * (1 - fu) + F[(j + 1) * nx + i + 1] * fu) * fv; };
}

/*
 * THE CIVIC SPACES OF A HILL TOWN. The cathedral on the summit, long along the ridge, its square in front toward the town's junction; the fan-shaped piazza at the head of the
 * valley below the junction of the ridges (the lowest ground between two arms), its curved side uphill ringed by a lane the palaces front, the town hall along its straight low side facing up into
 * it with the tower at its left end; a church at the end of each spur (the highest end first), long along the ridge, its square toward the town. The junction is the node of three arms or more nearest
 * the summit but at least minFromTop from it, else the summit. Every space stays on dry land in the region, off the others, and the fan clear of the crests. PZ: P.piazzas.
 * -> { clearings, marks (landmark slots: kind cathedral, townhall, tower, ridge-end with n), keep: [{ poly, kind, ob? }], rings: [{ xz, w, centre }], info }
 */
function civicOf(G, R, PZ, RD, TOP) {
  const { H, dry } = G, out = { clearings: [], marks: [], keep: [], rings: [], info: {} }, TAU = Math.PI * 2;
  const crest = RD.ridges.flatMap((r) => r.xz), okPoly = (P) => P.every(([x, z]) => R.inside(x, z) && dry(x, z)), free = (P) => !out.keep.some((k) => polysMeet(k.poly, P));
  const rect = (cx, cz, vx, vz, hw, hd) => corners(frame(cx, cz, vz, -vx, vx, vz, hw, hd));   // v: the depth axis, pointing away from the space the building fronts
  const square = (kind, P, x, z) => { const q = { role: 'clearing', kind, x, y: H(x, z), z, r: Math.max(...P.map(([a, b]) => Math.hypot(a - x, b - z))), poly: P, landmark: null }; out.clearings.push(q); out.keep.push({ poly: P, kind }); return q; };
  const building = (kind, cx, cz, vx, vz, hw, hd, sq, extra = {}) => { const ob = frame(cx, cz, vz, -vx, vx, vz, hw, hd), m = slotOf(G, 'landmark', ob, { kind, clearing: sq, row: -1, ...extra }); out.marks.push(m); out.keep.push({ poly: corners(ob), kind, ob, slot: m }); if (sq && !sq.landmark) sq.landmark = m; return m; };
  const topN = RD.nodes.find((n) => n.top) ?? { x: TOP.x, z: TOP.z, arms: [], top: true }, dTop = (n) => Math.hypot(n.x - topN.x, n.z - topN.z);
  const J = (PZ.fan ? RD.nodes.filter((n) => !n.top && n.arms.length >= PZ.fan.minArms && dTop(n) >= PZ.fan.minFromTop).sort((a, b) => dTop(a) - dTop(b))[0] : null) ?? topN;
  if (PZ.top) {   // THE CATHEDRAL AND ITS SQUARE
    const T = PZ.top, dirs = [...(J !== topN ? [Math.atan2(J.z - topN.z, J.x - topN.x)] : []), ...topN.arms, 0, Math.PI / 2, Math.PI, -Math.PI / 2];
    for (const a of dirs) {
      const ex = Math.cos(a), ez = Math.sin(a), [pw, pd] = T.parvis, cat = rect(topN.x, topN.z, -ex, -ez, T.w / 2, T.d / 2), px = topN.x + ex * (T.d / 2 + pd / 2 + 0.5), pz = topN.z + ez * (T.d / 2 + pd / 2 + 0.5), par = rect(px, pz, -ex, -ez, pw / 2, pd / 2);
      if (!okPoly(cat) || !okPoly(par) || !free(cat) || !free(par)) continue;
      const sq = square('parvis', par, px, pz); building('cathedral', topN.x, topN.z, -ex, -ez, T.w / 2, T.d / 2, sq); out.info.top = { x: r2(topN.x), z: r2(topN.z), h: r2(H(topN.x, topN.z)), facing: r3(a) }; break;
    }
  }
  if (PZ.fan) {   // THE FAN-SHAPED PIAZZA, THE TOWN HALL AND ITS TOWER
    const F = PZ.fan, arms = [...J.arms].sort((a, b) => a - b), rho = F.r[1] + F.margin[0], cand = [];
    for (let i = 0; i < Math.max(1, arms.length); i++) {
      const a0 = arms.length ? arms[i] + F.armClear : 0, a1 = arms.length ? arms[(i + 1) % arms.length] + (i + 1 >= arms.length ? TAU : 0) - F.armClear : TAU; let best = null;
      for (let a = a0; a <= a1; a += 0.05) { const x = J.x + Math.cos(a) * rho, z = J.z + Math.sin(a) * rho; if (!R.inside(x, z) || !dry(x, z)) continue; const h = H(x, z); if (!best || h < best.h) best = { a, h }; }
      if (best) cand.push(best);
    }
    /*
 * THE SITE: the most level ground, the straight side, the town hall's, lower than the curved top by
 * F.fall (the Campo falls to its Palazzo), clear of the crests; on a narrow ridge no gap is level, so the arms are sites too (a long-ridge town keeps its piazza on the crest, Montepulciano's),
 * a little worse (F.crestCost m); a smaller fan costs a little (0.1 m a metre of radius). Every site is tried; the best that fits wins.
 */
    const levelAt = (a, r, m) => { const dx = Math.cos(a), dz = Math.sin(a), Ax = J.x + dx * (m + r), Az = J.z + dz * (m + r); let lo = 1e9, hi = -1e9; for (let k = 0; k < 9; k++) for (const f of [0, 0.5, 0.95]) { const t = a + Math.PI - 1.6 + (3.2 * k) / 8, x = Ax + Math.cos(t) * r * f, z = Az + Math.sin(t) * r * f; if (!R.inside(x, z) || !dry(x, z)) return 1e9; const h = H(x, z); lo = Math.min(lo, h); hi = Math.max(hi, h); }
      const fall = H(Ax - dx * r, Az - dz * r) - H(Ax + dx * r * 0.17, Az + dz * r * 0.17); return hi - lo + 3 * Math.max(0, (F.fall ?? 2) - fall); };
    for (const a of J.arms) cand.push({ a, crest: true });
    const rs = [F.r[1], (F.r[0] + F.r[1]) / 2, F.r[0], F.r[0] * 0.75], ms = [F.margin[0], (F.margin[0] + F.margin[1]) / 2, F.margin[1]], half = (F.spread * Math.PI) / 360; let pick = null;
    for (const c of cand) for (const m of (c.crest ? [...ms, F.margin[1] + 30, F.margin[1] + 60] : ms)) for (const r of rs) for (const da of (c.crest ? [0] : [0, 0.09, -0.09, 0.18, -0.18, 0.3, -0.3, 0.42, -0.42])) {
      const a = c.a + da, score = levelAt(a, r, m) + (c.crest ? F.crestCost ?? 4 : 0) + (F.r[1] - r) * 0.1; if (score >= 1e8 || (pick && score >= pick.score)) continue;
      const dx = Math.cos(a), dz = Math.sin(a), Ax = J.x + dx * (m + r), Az = J.z + dz * (m + r), ua = a + Math.PI, fan = [];
      for (let k = 0; k <= 24; k++) { const t = ua - half + (2 * half * k) / 24; fan.push([Ax + Math.cos(t) * r, Az + Math.sin(t) * r]); }
      if (!okPoly(fan) || !free(fan) || (!c.crest && crest.some(([x, z]) => nearPoly(x, z, fan, F.clear)))) continue;
      const cc = -Math.cos(half), Mx = Ax + dx * r * cc, Mz = Az + dz * r * cc, hw = F.hall.share * r * Math.sin(half), hd = F.hall.d / 2, lx = dz, lz = -dx;   // M: the middle of the straight side; l: the left hand looking down the valley
      const hx = Mx + dx * (hd + 0.3), hz = Mz + dz * (hd + 0.3), hall = rect(hx, hz, dx, dz, hw, hd), tw = F.tower.w / 2, td = F.tower.d / 2, tx = Mx + lx * (hw + tw + 0.05) + dx * (td + 0.3), tz = Mz + lz * (hw + tw + 0.05) + dz * (td + 0.3), tower = rect(tx, tz, dx, dz, tw, td);
      if (!okPoly(hall) || !okPoly(tower) || !free(hall) || !free(tower) || polysMeet(hall, fan) || polysMeet(tower, fan)) continue;
      pick = { score, a, r, m, dx, dz, Ax, Az, ua, fan, Mx, Mz, hx, hz, hw, hd, tx, tz, tw, td, crest: !!c.crest };
    }
    if (pick) { const p = pick, sq = square('fan', p.fan, p.Ax, p.Az); building('townhall', p.hx, p.hz, p.dx, p.dz, p.hw, p.hd, sq); building('tower', p.tx, p.tz, p.dx, p.dz, p.tw, p.td, sq);
      const ring = []; for (let k = 0; k <= 30; k++) { const t = p.ua - half + (2 * half * k) / 30; ring.push([p.Ax + Math.cos(t) * (p.r + F.ring / 2), p.Az + Math.sin(t) * (p.r + F.ring / 2)]); }
      out.rings.push({ xz: ring, w: F.ring, centre: [p.Ax, p.Az] });
      out.info.fan = { x: r2(p.Ax), z: r2(p.Az), r: r2(p.r), drop: r2(H(J.x, J.z) - H(p.Mx, p.Mz)), score: r2(p.score), onCrest: p.crest, junction: [r2(J.x), r2(J.z)], arms: J.arms.length, onTop: J === topN }; }
  }
  if (PZ.ends) {   // A CHURCH AT THE END OF EACH SPUR
    /* the boldest promontory first (how far the spur's end stands over the ground round it): San Domenico's site, seen from all over the town */
    const prom = ([x, z]) => { let s = 0; for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; s += H(x + Math.cos(a) * 80, z + Math.sin(a) * 80); } return H(x, z) - s / 12; };
    const E = PZ.ends, ends = RD.ridges.filter((r) => r.end === 'spur' && r.len >= (E.minLen ?? 0)).map((r) => ({ r, h: prom(r.xz[Math.max(0, r.xz.length - 8)]) })).sort((a, b) => b.h - a.h); let n = 0;
    for (const { r } of ends) { if (n >= E.max) break; const A = arcOf(r.xz);
      for (let back = 0; back <= E.slide; back += 5) {
        const s = A.len - back - E.d / 2 - 2; if (s < A.len * 0.3) break;
        const p = A.at(s), [sw, sd] = E.square, ch = rect(p.x, p.z, p.tx, p.tz, E.w / 2, E.d / 2), sx = p.x - p.tx * (E.d / 2 + sd / 2 + 0.5), sz = p.z - p.tz * (E.d / 2 + sd / 2 + 0.5), sqP = rect(sx, sz, p.tx, p.tz, sw / 2, sd / 2);
        if (!okPoly(ch) || !okPoly(sqP) || !free(ch) || !free(sqP)) continue;
        building('ridge-end', p.x, p.z, p.tx, p.tz, E.w / 2, E.d / 2, square('square', sqP, sx, sz), { n: ++n }); break;
      }
    }
    out.info.ends = n;
  }
  return out;
}

/** the shared ground work of every engine: the terrain in pattern space, its slope, the dry test, the samples and the centre */
function groundOf(T, R, P, o) {
  const H = T.heightAt, level = T.level, dryM = P.dryMargin ?? 0.8;
  const grad = (x, z) => [(H(x + 0.75, z) - H(x - 0.75, z)) / 1.5, (H(x, z + 0.75) - H(x, z - 0.75)) / 1.5];
  const slopeAt = (x, z) => Math.hypot(...grad(x, z)), dry = (x, z, m = dryM) => H(x, z) > level + m;
  const step = clamp(R.r / 70, 1.5, 4), samples = [];
  for (let z = R.box[1]; z <= R.box[3]; z += step) for (let x = R.box[0]; x <= R.box[2]; x += step) if (R.inside(x, z)) samples.push({ x, z, h: H(x, z), wet: !dry(x, z) });
  const land = samples.filter((p) => !p.wet);
  let C = null;
  if (land.length) {
    if (o.centre) C = { x: o.centre[0], z: o.centre[1], kind: 'given' };
    else if (P.centre === 'summit') { const top = land.reduce((a, b) => (b.h > a.h ? b : a)); C = { x: top.x, z: top.z, kind: 'summit' }; }
    else if (P.centre === 'water' && samples.some((p) => p.wet)) { const wet = samples.filter((p) => p.wet), x = wet.reduce((s, p) => s + p.x, 0) / wet.length, z = wet.reduce((s, p) => s + p.z, 0) / wet.length; C = { x, z, kind: 'water' }; }
    else if (P.centre === 'middle' || P.centre === 'water') { const best = land.reduce((a, b) => (Math.hypot(b.x - R.c[0], b.z - R.c[1]) < Math.hypot(a.x - R.c[0], a.z - R.c[1]) ? b : a)); C = { x: best.x, z: best.z, kind: 'middle' }; }
    else {
      const shore = land.filter((p) => !dry(p.x + step, p.z) || !dry(p.x - step, p.z) || !dry(p.x, p.z + step) || !dry(p.x, p.z - step));
      const pool = shore.length ? shore : land, d = (p) => Math.hypot(p.x - R.c[0], p.z - R.c[1]) + (shore.length ? 0 : p.h * 50), best = pool.reduce((a, b) => (d(b) < d(a) ? b : a));
      C = { x: best.x, z: best.z, kind: shore.length ? 'harbour' : 'lowest' };
    }
    C.y = H(C.x, C.z);
  }
  return { H, level, grad, slopeAt, dry, step, samples, land, C };
}

/** a slot record in pattern space (made world-sized by toWorld) */
function slotOf(G, role, o, extra = {}) {
  const cs = corners(o), ys = cs.map(([x, z]) => G.H(x, z)), lo = Math.min(...ys), hi = Math.max(...ys);
  return { id: null, role, kind: extra.kind ?? null, x: o.cx, y: lo, z: o.cz, yaw: Math.atan2(o.vx, o.vz), front: [-o.vx, -o.vz], u: [o.ux, o.uz], v: [o.vx, o.vz], w: o.hw * 2, d: o.hd * 2, corners: cs, rise: hi - lo, slope: G.slopeAt(o.cx, o.cz), height: G.H(o.cx, o.cz), row: null, path: null, back: false, court: null, neighbours: [], touching: [], group: null, ...extra, _o: o };
}

// ---------------------------------------------------------------------------------------------------- THE STREETS ENGINE
function streets(T, R, P, rng, o) {
  const G = groundOf(T, R, P, o), { H, grad, slopeAt, dry, C } = G, LS = P.paths, PL = P.plots, D = P.density, CL = P.clearings;
  if (!C) return null;
  let crestDrop = null;   /* a hill town (paths from 'ridges'): built down from its crests (dropField) */
  const densAt = (x, z) => { if (!R.inside(x, z) || !dry(x, z)) return 0; if (crestDrop) { const k = clamp((crestDrop(x, z) - D.crest[0]) / (D.crest[1] - D.crest[0]), 0, 1); if (k >= 1) return 0; return densCore(x, z) * (1 - k * k * (3 - 2 * k)); } return densCore(x, z); };
  const densCore = (x, z) => { const d = Math.hypot(x - C.x, z - C.z), fd = o.fill ? 0.35 + 0.65 * clamp(R.edge(x, z) / 8, 0, 1) : D.plateau ? 1 / (1 + Math.exp((d - D.falloff) / (D.falloff * D.plateau))) : Math.exp(-((d / D.falloff) ** 1.7)), sl = slopeAt(x, z), sf = 1 - clamp((sl - D.slopeHi * 0.55) / (D.slopeHi * 0.45), 0, 1); return clamp(D.base * fd * sf * (0.85 + 0.3 * noise2(x / 45 + ph, z / 45, 3)), 0, 1); };
  const ph = rng() * 100;
  // FAR AWAY (the caller passes the eye): past P.far the plots and the lane spacing grow with the distance, so a town across a bay is fewer, larger merged blocks, not hundreds of houses no one sees
  const kAt = (x, z) => (o.eye ? clamp((Math.hypot(x - o.eye[0], z - o.eye[1]) / (o.far ?? P.far ?? 300)) ** 1.5, 1, P.farMax ?? 6) : 1);   /* o.far: the caller's distance where merging starts (settle: 160 m for a town seen from above) */
  // THE RIDGES (paths from 'ridges', the hill town): the crests from the summit, then the civic spaces (o.civic: a whole town), which the lanes and plots keep out of
  const TOP = LS.from === 'ridges' && G.land.length ? G.land.reduce((a, b) => (b.h > a.h ? b : a)) : C, RD = LS.from === 'ridges' ? crestsOf(G, R, P.ridges, TOP) : null;
  const civ = RD && o.civic && P.piazzas ? civicOf(G, R, P.piazzas, RD, TOP) : { clearings: [], marks: [], keep: [], rings: [], info: {} }, keepPolys = civ.keep.map((k) => k.poly), inKeep = (x, z, m = 0) => keepPolys.some((Q) => nearPoly(x, z, Q, m));
  if (RD && D.crest && !o.fill) crestDrop = dropField(G, R, RD, TOP);

  // PATHS 1: along the contours (or the given line, or the shore). Seeds from the centre outwards; each traced both ways at its own height, wandering a little above and below it so the path winds,
  // until it leaves the region, meets the water or comes near another path.
  const paths = [], segs = hashGrid(12), plaza = CL?.summit ? { x: C.x, z: C.z, r: CL.r[1] * 1.3 + 1 } : null;
  const pathDist = (x, z, skip = null) => { let m = 1e9; for (const g of segs.near([x - 14, z - 14, x + 14, z + 14])) { if (g.lane === skip) continue; const d = obbDist(g, x, z); if (d < m) m = d; } return m; };
  const addPath = (L) => { if (LS.smooth && L.xz.length > 4) for (let p = 0; p < LS.smooth; p++) L.xz = L.xz.map((q, i, Q) => (i === 0 || i === Q.length - 1 ? q : [(Q[i - 1][0] + 2 * q[0] + Q[i + 1][0]) / 4, (Q[i - 1][1] + 2 * q[1] + Q[i + 1][1]) / 4]));   /* LS.smooth: passes of a [1 2 1] smoothing (a lane traced on a real DEM wanders with its bumps) */
    L.id = 'path-' + (paths.length + 1); paths.push(L); const Q = L.xz; for (let i = 1; i < Q.length; i++) { const [ax, az] = Q[i - 1], [bx, bz] = Q[i], len = Math.hypot(bx - ax, bz - az) || 1e-3; segs.add(obb((ax + bx) / 2, (az + bz) / 2, (bx - ax) / len, (bz - az) / len, len / 2, L.w / 2, { lane: L.id })); } };
  const traceContour = (x0, z0, dir, h0, k0, gapOk = true) => {
    const pts = []; let x = x0, z = z0, tx = 0, tz = 0, s = 0, closed = false;
    for (let k = 0; k < 220; k++) {
      const g = grad(x, z), gl = Math.hypot(g[0], g[1]);
      let nx = gl > 1e-3 ? -g[1] / gl : (tx || 1), nz = gl > 1e-3 ? g[0] / gl : tz;
      if (k === 0) { nx *= dir; nz *= dir; } else if (nx * tx + nz * tz < 0) { nx = -nx; nz = -nz; }
      if (k > 0) { nx = tx * 0.5 + nx * 0.5; nz = tz * 0.5 + nz * 0.5; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; }
      let px = x + nx * 2, pz = z + nz * 2; s += 2;
      const target = h0 + LS.meander * 3.5 * Math.max(gl, 0.02) * noise1(s / 22, k0);
      for (let it = 0; it < 2; it++) { const g2 = grad(px, pz), q = g2[0] ** 2 + g2[1] ** 2; if (q < 1e-5) break; const e = H(px, pz) - target, m = clamp(e / q, -1.2 / Math.sqrt(q), 1.2 / Math.sqrt(q)); px -= g2[0] * m; pz -= g2[1] * m; }
      if (!R.inside(px, pz) || !dry(px, pz, P.dryMargin + 0.4) || (gapOk && pathDist(px, pz) < LS.spacing * 0.55 * kAt(px, pz)) || (plaza && Math.hypot(px - plaza.x, pz - plaza.z) < plaza.r) || (keepPolys.length && inKeep(px, pz, 1.5))) break;
      tx = px - x; tz = pz - z; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; x = px; z = pz; pts.push([x, z]);
      if (k > 12 && Math.hypot(x - x0, z - z0) < 3) { closed = true; break; }
    }
    return { pts, closed };
  };
  const both = (x, z, h0) => { const k0 = Math.floor(rng() * 1e6), a = traceContour(x, z, 1, h0, k0), b = a.closed ? { pts: [] } : traceContour(x, z, -1, h0, k0); return { xz: [...b.pts.reverse(), [x, z], ...a.pts], closed: a.closed }; };
  if (LS.from === 'line' && Array.isArray(o.line) && o.line.length >= 2) {
    const L = o.line, xz = []; for (let i = 1; i < L.length; i++) { const n = Math.max(1, Math.ceil(Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]) / 2)); for (let k = i === 1 ? 0 : 1; k <= n; k++) xz.push([L[i - 1][0] + (L[i][0] - L[i - 1][0]) * k / n, L[i - 1][1] + (L[i][1] - L[i - 1][1]) * k / n]); }
    addPath({ kind: 'main', xz, w: LS.main, closed: false });
  } else if (LS.from === 'line' || LS.from === 'shore') {
    let x = C.x, z = C.z; const want = G.level > -1e8 ? G.level + (LS.shoreAt ?? 1.5) : H(C.x, C.z);
    if (G.level > -1e8) for (let i = 0; i < 40; i++) { const g = grad(x, z), gl = Math.hypot(...g) || 1, e = H(x, z) - want; if (Math.abs(e) < 0.1) break; x -= (g[0] / gl) * clamp(e / gl, -3, 3); z -= (g[1] / gl) * clamp(e / gl, -3, 3); }
    const t = both(x, z, H(x, z)); if (t.xz.length >= 5) addPath({ kind: 'main', xz: t.xz, w: LS.main, closed: t.closed });
  } else {
    if (RD) { for (const rd of RD.ridges) for (const piece of cutBy(resample(rd.xz, 2), keepPolys)) addPath({ kind: 'main', xz: piece, w: range(rng, P.ridges.w), closed: false, ridge: rd.id + 1 });   /* the main streets on the crests, cut where a civic space stands */
      for (const g of civ.rings) addPath({ kind: 'piazza', xz: g.xz, w: g.w, closed: false, piazza: g.centre }); }   /* the lane round the fan's curved side (the Campo's ring) */
    const seeds = plaza || RD ? [] : [{ x: C.x, z: C.z }], sg = LS.spacing * 0.8;
    for (let z = R.box[1]; z <= R.box[3]; z += sg) for (let x = R.box[0]; x <= R.box[2]; x += sg) { const jx = x + (rng() - 0.5) * sg * 0.6, jz = z + (rng() - 0.5) * sg * 0.6; if (densAt(jx, jz) >= LS.minDens) seeds.push({ x: jx, z: jz }); }
    const from = o.eye && o.fill ? { x: o.eye[0], z: o.eye[1] } : C; seeds.sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z));   /* a measured region fills from its near edge */
    for (const sd of seeds) {
      if (paths.length >= LS.max * Math.max(1, (o.max ?? 900) / 900)) break;   /* a bigger slot budget (a town to the shore) gets its lanes too */
      let { x, z } = sd;
      if (sd === seeds[0] && C.kind === 'harbour') { const g = grad(x, z), gl = Math.hypot(...g) || 1; for (let i = 0; i < 12 && !dry(x, z, P.dryMargin + 1); i++) { x += (g[0] / gl) * 1.5; z += (g[1] / gl) * 1.5; } }
      if (!dry(x, z, P.dryMargin + 0.4) || pathDist(x, z) < LS.spacing * 0.75 * kAt(x, z) || (plaza && Math.hypot(x - plaza.x, z - plaza.z) < plaza.r + LS.spacing * 0.5) || (keepPolys.length && inKeep(x, z, LS.spacing * 0.3))) continue;
      const t = both(x, z, H(x, z)); if (t.xz.length < (LS.minPts ?? 9) || (t.closed && LS.minLoop && arcOf(t.xz).len < LS.minLoop)) continue;
      addPath({ kind: paths.length === 0 ? 'main' : 'contour', xz: t.xz, w: paths.length === 0 ? LS.main : range(rng, LS.w), closed: t.closed, harbour: paths.length === 0 && C.kind === 'harbour' });
    }
  }
  const rowPaths = paths.slice();

  // PATHS 2: down the fall line, from each contour path to the one below (or to the water), zigzagging a little; steep ones become steps. connect: only those that reach somewhere are kept.
  const starts = [];
  if (LS.cross > 0) for (const L of rowPaths) {
    if (L.kind === 'piazza') continue;
    const A = arcOf(L.xz);
    for (let s = rng() * LS.cross * 0.6; s < A.len; s += LS.cross * (0.7 + rng() * 0.6) * kAt(A.at(s).x, A.at(s).z)) {
      const q = A.at(s);
      if (densAt(q.x, q.z) < 0.2 || starts.some((p) => Math.hypot(p[0] - q.x, p[1] - q.z) < LS.cross * 0.55)) continue;
      let x = q.x, z = q.z, end = null; const pts = [[x, z]], phase = rng() * 6.28;
      for (let k = 0, d = 0; k < 120; k++) {
        const g = grad(x, z), gl = Math.hypot(g[0], g[1]); if (gl < 0.012) break;
        let dx = -g[0] / gl, dz = -g[1] / gl; const zig = LS.zig * Math.sin(d / 7 + phase); dx += -dz * zig; dz += dx * zig; const l = Math.hypot(dx, dz); dx /= l; dz /= l;
        x += dx * 1.5; z += dz * 1.5; d += 1.5;
        if (!R.inside(x, z)) { if (!LS.connect) end = 'edge'; break; }
        if (keepPolys.length && inKeep(x, z, 0.5)) { if (d > 4) { end = 'square'; pts.push([x, z]); } break; }
        if (!dry(x, z, P.dryMargin + 0.2)) { if (C.kind === 'harbour' || !LS.connect) end = 'quay'; break; }
        if (d > 4 && pathDist(x, z, L.id) < 0.4) { end = 'lane'; pts.push([x, z]); break; }
        pts.push([x, z]); if (d > LS.spacing * 3) { if (!LS.connect) end = 'open'; break; }
      }
      if (!end || pts.length < 4) continue;
      starts.push([q.x, q.z]);
      const w = range(rng, LS.w) * 0.85;
      let stepped = 0; for (let i = 1; i < pts.length; i++) { const ds = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]), dh = Math.abs(H(...pts[i]) - H(...pts[i - 1])); if (dh / (ds || 1) > LS.stepAt) stepped += ds; }
      addPath({ kind: stepped > 2 ? 'stepped' : 'cross', xz: pts, w, from: L.id, end, stepped });
    }
  }
  for (const L of paths) if (L.stepped == null) L.stepped = 0;

  // OPEN SPACES: clearings at the junctions (flat, dense, apart), each with its landmark on the uphill side facing in; the summit's clearing first where the pattern has one (its landmark is the centre)
  const clearings = [...civ.clearings], marks = [...civ.marks], keep = [], solids = hashGrid(12), slots = [];
  for (const k of civ.keep) if (k.ob) solids.add({ ...k.ob, slot: k.slot });
  if (CL) {
    const cands = [];
    if (CL.summit) cands.push({ x: C.x, z: C.z, score: 99 });
    for (const L of paths) if (L.from) for (const p of [L.xz[0], L.xz[L.xz.length - 1]]) cands.push({ x: p[0], z: p[1], score: densAt(p[0], p[1]) - slopeAt(p[0], p[1]) * 2 + rng() * 0.25 });
    cands.sort((a, b) => b.score - a.score);
    const nSq = Math.round(range(rng, CL.n));
    for (const c of cands) {
      if (clearings.length >= nSq) break;
      if (slopeAt(c.x, c.z) > CL.maxSlope && c.score < 99) continue;
      if (clearings.some((q) => Math.hypot(q.x - c.x, q.z - c.z) < CL.minSep)) continue;
      const r = range(rng, CL.r) * (c.score >= 99 ? 1.3 : 1), k = Math.floor(rng() * 1e6), poly = [];
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, rr = r * (0.82 + 0.3 * (noise1(i * 0.7, k) * 0.5 + 0.5)); poly.push([c.x + Math.cos(a) * rr, c.z + Math.sin(a) * rr]); }
      const sq = { role: 'clearing', kind: c.score >= 99 ? 'summit' : 'square', x: c.x, y: H(c.x, c.z), z: c.z, r, poly, landmark: null };
      clearings.push(sq); keep.push({ x: c.x, z: c.z, r: r * 0.95 });
      const LM = CL.landmark;
      if (LM && rng() < LM.p) {
        const g = grad(c.x, c.z), gl = Math.hypot(...g), a0 = gl > 0.01 ? Math.atan2(g[1], g[0]) : rng() * 6.28;
        for (let t = 0; t < 10; t++) {
          const a = a0 + (t % 2 ? 1 : -1) * Math.ceil(t / 2) * 0.55, dist = c.score >= 99 ? Math.max(0, r - LM.d / 2 - 1.5) * (t < 8 ? 1 : 0) : r + LM.d / 2 + 0.6, x = c.x + Math.cos(a) * dist, z = c.z + Math.sin(a) * dist;
          const vx = dist > 1e-6 ? (c.x - x) / dist : 0, vz = dist > 1e-6 ? (c.z - z) / dist : 1, ob = obb(x, z, vz, -vx, LM.w / 2, LM.d / 2);
          if (!corners(ob).every(([px, pz]) => R.inside(px, pz) && dry(px, pz))) continue;
          if ([...segs.near(ob.box)].some((g2) => obbHit(ob, { ...g2, hd: g2.hd - 0.15 }))) continue;
          ob.vx = -vx; ob.vz = -vz; ob.ux = -ob.vz; ob.uz = ob.vx;
          const m = slotOf(G, c.score >= 99 ? 'centre' : 'landmark', ob, { kind: 'clearing', clearing: sq, front: [vx, vz] });
          marks.push(m); sq.landmark = m; solids.add({ ...ob, slot: m }); keep.push({ x, z, r: 1 });
          break;
        }
      }
    }
  }

  // THE RIDGE (where the pattern has one): the crest of the highest ground near the region, a row of landmarks along it, one theme for the row
  if (P.ridge) {
    const RW = o.poly ? R : regionOf({ x: R.c[0], z: R.c[1], r: R.r * 1.3 }), wide = [];
    for (let z = RW.box[1]; z <= RW.box[3]; z += G.step * 1.5) for (let x = RW.box[0]; x <= RW.box[2]; x += G.step * 1.5) if (RW.inside(x, z) && dry(x, z)) wide.push({ x, z, h: H(x, z) });
    const RG = P.ridge, hs = wide.map((p) => p.h).sort((a, b) => a - b), lo = hs[0], hi = hs[hs.length - 1], med = hs[hs.length >> 1];
    if (wide.length && hi - med > Math.max(2, 0.3 * (hi - lo))) {
      const top = wide.filter((p) => p.h > hi - 0.08 * (hi - lo)), mx = top.reduce((s, p) => s + p.x, 0) / top.length, mz = top.reduce((s, p) => s + p.z, 0) / top.length;
      let sxx = 0, szz = 0, sxz = 0; for (const p of top) { sxx += (p.x - mx) ** 2; szz += (p.z - mz) ** 2; sxz += (p.x - mx) * (p.z - mz); }
      const ang = 0.5 * Math.atan2(2 * sxz, sxx - szz), ax = Math.cos(ang), az = Math.sin(ang), peak = top.reduce((a, b) => (b.h > a.h ? b : a)), n = Math.round(range(rng, RG.n)), theme = Math.floor(rng() * 99990);
      let placed = 0;
      for (let i = 0; i < n * 3 && placed < n; i++) {
        const k = (i % 2 ? 1 : -1) * Math.ceil(i / 2), t = k * range(rng, RG.spacing); let bx = peak.x + ax * t, bz = peak.z + az * t, bh = -1e9;
        for (let u = -12; u <= 12; u += 2) { const x = bx - az * u, z = bz + ax * u, h = H(x, z); if (h > bh) { bh = h; bx = x; bz = z; } }
        if (!RW.inside(bx, bz) || !dry(bx, bz) || bh < hi - 0.4 * (hi - lo) || pathDist(bx, bz) < RG.r + 1 || keep.some((q) => Math.hypot(q.x - bx, q.z - bz) < q.r + RG.r + 2)) continue;
        if (marks.some((q) => q.kind === 'ridge' && Math.hypot(q.x - bx, q.z - bz) < RG.spacing[0] * 0.8)) continue;
        const yaw = Math.atan2(ax, az) + (rng() - 0.5) * 0.3, ob = obb(bx, bz, Math.cos(yaw), -Math.sin(yaw), RG.r, RG.r);
        marks.push(slotOf(G, 'landmark', ob, { kind: 'ridge', yaw, theme, n: ++placed, r: RG.r })); keep.push({ x: bx, z: bz, r: RG.r + 1.5 });
      }
    }
  }

  // PLOTS: walk both sides of every path (the contour paths first, nearest the centre first), in runs sharing their side walls (pitch 0) or set apart (pitch); gaps between runs become gardens or small gaps; dense places add a second plot behind the first; a fit that fails shrinks, then skips a little and keeps the run going (the Chora fills its blocks)
  const walls = [];
  const fits = (ob, prev = null) => {
    const cs = corners(ob);
    if (!cs.every(([x, z]) => R.inside(x, z) && dry(x, z))) return false;
    if (keep.some((q) => obbDist(ob, q.x, q.z) < q.r)) return false;
    if (keepPolys.length && ([...cs, [ob.cx, ob.cz]].some(([x, z]) => inKeep(x, z)) || keepPolys.some((Q) => Q.some(([x, z]) => obbDist(ob, x, z) < 1e-6)))) return false;
    for (const g of segs.near(ob.box)) if (obbHit(ob, { ...g, hd: Math.max(0.1, g.hd - 0.3) })) return false;
    for (const s of solids.near(ob.box)) if (obbHit(ob, s, s.ob === prev ? PL.overlap ?? 0.18 : 0.18)) return false;
    return true;
  };
  const spanOf = (ob) => { const ys = corners(ob).map(([x, z]) => H(x, z)); return Math.max(...ys) - Math.min(...ys); };
  let runN = 0;
  const backRoom = (x, z, nx, nz, skip) => { for (let t = 0.5; t <= 2 * PL.d[1] + 3; t += 0.5) if (pathDist(x + nx * t, z + nz * t, skip) < 0.15) return t; return Infinity; };
  const place = (ob, role, run, L, back, extra = {}) => { if (spanOf(ob) > PL.maxSpan * kAt(ob.cx, ob.cz)) return null; const sl = slotOf(G, role, ob, { row: run, path: L.id, back, ...extra }); slots.push(sl); solids.add({ ...ob, ob, slot: sl }); return sl; };
  const O = o.eye && o.fill ? { x: o.eye[0], z: o.eye[1] } : C;   /* a region filled from the eye gets its plots nearest the eye first */
  const order = [...rowPaths.sort((a, b) => Math.min(...a.xz.map((p) => Math.hypot(p[0] - O.x, p[1] - O.z))) - Math.min(...b.xz.map((p) => Math.hypot(p[0] - O.x, p[1] - O.z)))), ...paths.filter((L) => L.from)];
  const sidesOf = (L, A) => { if (PL.sides === 'both') return [1, -1]; const m = A.at(A.len / 2), g = grad(m.x, m.z), dn = g[0] * -m.tz + g[1] * m.tx < 0 ? 1 : -1; return [PL.sides === 'down' ? dn : -dn]; };
  // FRONTAGE: each side of a lane is cut into straight chords that follow its curve (no point of the front line more than plots.chord metres off its chord); along a chord the plots stand wall to wall, square to it, fronts on the lane, each reaching back to the middle of the block (half the way to the lane behind, at most plots.d), so the rows of two lanes meet back to back; a deeper block keeps a courtyard garden at its heart, and where the town thins (density under plots.solidAt) the lane is lined by orti. One run per unbroken chord: settle() makes it a row.
   const roomBehind = (x, z, nx, nz, skip, cap) => { for (let t = 1; t <= cap; t += 1) { const px = x + nx * t, pz = z + nz * t; if (!R.inside(px, pz) || !dry(px, pz)) return { t, edge: true }; if (pathDist(px, pz, skip) < 0.2 || (keepPolys.length && inKeep(px, pz))) return { t, edge: false }; } return { t: Infinity, edge: false }; };
   const chord = (P0, P1, L, side, role) => {
     const len = Math.hypot(P1[0] - P0[0], P1[1] - P0[1]); if (len < PL.w[0] * 0.6) return;
     const tx = (P1[0] - P0[0]) / len, tz = (P1[1] - P0[1]) / len, nx = -tz * side, nz = tx * side, cap = 2 * (PL.d[1] + PL.gardenD[1]) + 4; let a = 0, run = null, prev = null;
     while (a < len - PL.w[0] * 0.6 && slots.length < o.max) {
       const kf = kAt(P0[0] + tx * a, P0[1] + tz * a); let w = range(rng, PL.w) * kf; if (len - a - w < PL.w[0] * 0.6 * kf) w = len - a; if (w > PL.w[1] * 1.4 * kf) w = (len - a) / 2;
       const mx = P0[0] + tx * (a + w / 2), mz = P0[1] + tz * (a + w / 2), dn = densAt(mx, mz);
       if (dn < PL.solidAt) { if (PL.orto && dn > (PL.ortoAt ?? 0.15)) { const gd = range(rng, PL.gardenD), ob = frame(mx + nx * gd / 2, mz + nz * gd / 2, nz, -nx, nx, nz, w / 2 - 0.1, gd / 2); if (fits(ob)) { const gs = slotOf(G, 'garden', ob, { kind: 'orto', path: L.id }); slots.push(gs); solids.add({ ...ob, slot: gs }); } } run = null; prev = null; a += w; continue; }
       const R0 = roomBehind(mx, mz, nx, nz, L.id, cap), room = R0.t, dmax = PL.d[1] * kf * clamp(1.15 - slopeAt(mx, mz) * 0.9, 0.6, 1);
       let d = room < 2 * dmax + 1 ? clamp(room / 2 - 0.1, PL.d[0] * 0.5 * kf, dmax) : dmax * (0.85 + rng() * 0.15), q = null, ob = null;
       for (let t = 0; t < 3 && !q; t++, d *= 0.75) { ob = frame(mx + nx * d / 2, mz + nz * d / 2, nz, -nx, nx, nz, w / 2, d / 2); if (fits(ob, prev)) { const id = run ?? ++runN; q = place(ob, role, id, L, false); if (q) run = id; } }
       if (!q) { run = null; prev = null; a += Math.min(w, 2); continue; }
       prev = ob;
       let g = (room === Infinity ? (R0.edge ? 0 : range(rng, PL.gardenD)) : room / 2 - d) - 0.2;
       if (PL.backRow > 0 && g >= PL.d[0] * 0.8 && rng() < PL.backRow * dn) {   /* a house behind, in the block's heart (plots.backRow: a band of a photo keeps the old engine's density) */
         const d2 = Math.min(g - 0.3, range(rng, PL.d)), b = frame(mx + nx * (d + 0.05 + d2 / 2), mz + nz * (d + 0.05 + d2 / 2), nz, -nx, nx, nz, w / 2 * (0.75 + rng() * 0.25), d2 / 2);
         if (d2 >= PL.d[0] * 0.6 && fits(b) && place(b, role, q.row, L, true)) g -= d2 + 0.05; }
       if (PL.garden && g >= PL.gardenD[0]) { const gd = Math.min(g, PL.gardenD[1]), go = frame(mx + nx * (d + gd / 2 + 0.1), mz + nz * (d + gd / 2 + 0.1), nz, -nx, nx, nz, w / 2 - 0.05, gd / 2); if (fits(go)) { const gs = slotOf(G, 'garden', go, { kind: 'court', path: L.id, row: q.row }); slots.push(gs); solids.add({ ...go, slot: gs }); } }
       a += w;
     }
   };
   const frontage = (L, side, role) => {
     const A = arcOf(L.xz), off = L.w / 2 + (PL.setback?.[0] ?? 0) + 0.05, Fr = [];
     for (let s = 0; s <= A.len; s += 1) { const f = A.at(s); Fr.push([f.x - f.tz * side * off, f.z + f.tx * side * off]); }
     for (let pass = 0; pass < 2; pass++) for (let i = 1; i < Fr.length - 1; i++) Fr[i] = [(Fr[i - 1][0] + 2 * Fr[i][0] + Fr[i + 1][0]) / 4, (Fr[i - 1][1] + 2 * Fr[i][1] + Fr[i + 1][1]) / 4];   /* a lane traced on a real DEM jitters: the front follows its smooth line */
     let i0 = 0;
     while (i0 < Fr.length - 2 && slots.length < o.max) {
       let i1 = i0 + 2;
       for (let k = i0 + 2; k < Fr.length; k++) { const [ax, az] = Fr[i0], [bx, bz] = Fr[k], len = Math.hypot(bx - ax, bz - az); if (len > PL.chordMax || len < (k - i0) * 0.7) break; let dev = 0; for (let m = i0 + 1; m < k; m++) dev = Math.max(dev, Math.abs((Fr[m][0] - ax) * (bz - az) - (Fr[m][1] - az) * (bx - ax)) / (len || 1)); if (dev > PL.chord) break; i1 = k; }
       chord(Fr[i0], Fr[i1], L, side, role); i0 = i1;
     }
   };
   const outSide = (L) => { const A = arcOf(L.xz), m = A.at(A.len / 2); return (-m.tz * (m.x - L.piazza[0]) + m.tx * (m.z - L.piazza[1])) > 0 ? 1 : -1; };
   if (PL.mode === 'frontage') for (const L of order) { const roleHere = L.from ? 'path' : P.rowRole; for (const side of L.piazza ? [outSide(L)] : [1, -1]) frontage(L, side, roleHere); }
   else for (const L of order) {
    const A = arcOf(L.xz), roleHere = L.from ? 'path' : P.rowRole;
    for (const side of sidesOf(L, A)) {
      let s = rng() * 2, run = null, left = 0, prev = null, fails = 0;
      while (s < A.len - 2 && slots.length < o.max) {
        const f0 = A.at(s), dn = densAt(f0.x, f0.z), kf = kAt(f0.x, f0.z);
        if (!run) {
          prev = null;
          if (rng() < dn / Math.sqrt(kf)) { run = ++runN; left = Math.max(1, Math.round(range(rng, PL.run) * (0.5 + dn * 0.6))); }
          else { const g = range(rng, PL.gap) * kf; if (dn > 0.25) gapOrGarden(L, A, side, s, g, dn); s += g; continue; }
        }
        const sl = slopeAt(f0.x, f0.z), court = PL.court > 0 && rng() < PL.court * (1 - dn * 0.4) && !L.from, cd = court ? range(rng, PL.courtD) : 0, frontC = PL.courtAt === 'front' ? cd : 0;
        let w = range(rng, PL.w) * kf, dw = range(rng, PL.d) * kf * clamp(1.15 - sl * 1.1, 0.65, 1.1), set = range(rng, PL.setback), q = null, ob = null, co = null, d0 = 0, nudge = 0;
        for (let k = 0; k < 3 && !q; k++, w *= 0.8, dw *= 0.85, set += 0.35) {
          const f = A.at(s + w / 2), nx = -f.tz * side, nz = f.tx * side, e0 = L.w / 2 + set + frontC, ex = f.x + nx * e0, ez = f.z + nz * e0, room = PL.backRow > 0 || PL.sides === 'both' ? backRoom(ex, ez, nx, nz, L.id) : Infinity;
          d0 = room < 2 * PL.d[1] * kf + 1.5 ? clamp(room / 2 - (PL.courtAt === 'back' ? cd : 0) - 0.05, PL.d[0] * 0.6 * kf, PL.d[1] * 1.25 * kf) : dw;
          if (prev && prev.vx * nx + prev.vz * nz > (PL.bend ?? 0.97)) {
            const dir = Math.sign(prev.ux * f.tx + prev.uz * f.tz) || 1, bx = prev.cx + prev.ux * dir * (prev.hw + PL.pitch + w / 2), bz = prev.cz + prev.uz * dir * (prev.hw + PL.pitch + w / 2), t = (ex - bx) * prev.vx + (ez - bz) * prev.vz + d0 / 2;
            ob = frame(bx + prev.vx * t, bz + prev.vz * t, prev.ux, prev.uz, prev.vx, prev.vz, w / 2, d0 / 2);
          } else { ob = frame(ex + nx * d0 / 2, ez + nz * d0 / 2, nz, -nx, nx, nz, w / 2, d0 / 2); nudge = 0;
            if (prev && PL.bend != null) { const dir = Math.sign(ob.ux * f.tx + ob.uz * f.tz) || 1; for (let m = 0; m < 6 && obbHit(ob, prev, PL.overlap ?? 0.18); m++) { nudge += 0.35; ob = frame(ob.cx + ob.ux * dir * 0.35, ob.cz + ob.uz * dir * 0.35, ob.ux, ob.uz, ob.vx, ob.vz, ob.hw, ob.hd); } } }
          co = null;
          if (court) { const k2 = PL.courtAt === 'front' ? -(d0 / 2 + cd / 2) : d0 / 2 + cd / 2; co = frame(ob.cx + ob.vx * k2, ob.cz + ob.vz * k2, ob.ux, ob.uz, ob.vx, ob.vz, w / 2 - 0.05, cd / 2 - 0.05); }
          if (fits(ob, prev) && (!co || fits(co, prev))) q = place(ob, roleHere, run, L, false);
        }
        if (!q) { prev = null; s += PL.failSkip; if (++fails >= PL.failRun) { run = null; fails = 0; } continue; }
        fails = 0; prev = ob;
        if (co) { solids.add({ ...co, slot: q }); const cc = corners(co); q.court = { corners: cc, at: PL.courtAt }; if (P.walls?.court) walls.push({ kind: 'court', host: q, pts: PL.courtAt === 'front' ? [cc[3], cc[0], cc[1], cc[2]] : [cc[0], cc[3], cc[2], cc[1]], h: P.walls.court }); }
        if (!L.from && PL.backRow > 0 && rng() < PL.backRow * dn) { const d2 = range(rng, PL.d) * clamp(1.15 - sl * 1.1, 0.65, 1.1), w2 = w * (0.7 + rng() * 0.4), b = d0 / 2 + (co && PL.courtAt === 'back' ? cd : 0) + d2 / 2 + 0.02, ob2 = frame(ob.cx + ob.vx * b, ob.cz + ob.vz * b, ob.ux, ob.uz, ob.vx, ob.vz, w2 / 2, d2 / 2); if (fits(ob2)) place(ob2, roleHere, run, L, true); }
        s += w + PL.pitch + nudge; if (--left <= 0) { run = null; const g = range(rng, PL.gap) * kf; gapOrGarden(L, A, side, s, g, dn); s += g; }
      }
    }
  }
  function gapOrGarden(L, A, side, s, g, dn) {
    if (s + g > A.len) return;
    const f = A.at(s + g / 2), nx = -f.tz * side, nz = f.tx * side;
    if (g >= 3 && PL.garden > 0 && rng() < PL.garden && !(densAt(f.x, f.z) > 0.75 && rng() > 0.35)) {
      const d = range(rng, PL.gardenD), off = L.w / 2 + 0.3 + d / 2, ob = obb(f.x + nx * off, f.z + nz * off, -nz, nx, g / 2 - 0.2, d / 2); ob.vx = nx; ob.vz = nz;
      if (fits(ob)) { const gs = slotOf(G, 'garden', ob, { path: L.id }); slots.push(gs); solids.add({ ...ob, slot: gs }); if (P.walls?.garden) { const cs = corners(ob); walls.push({ kind: 'garden', host: gs, pts: [cs[0], cs[1]], h: P.walls.garden }); } return; }
    }
    if (g < 0.5 || dn < 0.15) return;
    const d = PL.d[0] * 0.8, off = L.w / 2 + 0.2 + d / 2, ob = obb(f.x + nx * off, f.z + nz * off, -nz, nx, g / 2, d / 2); ob.vx = nx; ob.vz = nz;
    if (corners(ob).every(([x, z]) => R.inside(x, z) && dry(x, z)) && ![...solids.near(ob.box)].some((so) => obbHit(ob, so, 0.25))) slots.push(slotOf(G, 'gap', ob, { path: L.id }));
  }

  // TERRACE WALLS: a retaining wall along the downhill side of each contour path, beyond its row
  if (P.walls?.terrace) for (const L of rowPaths) { const pts = []; for (const [x, z] of L.xz) { const g = grad(x, z), gl = Math.hypot(...g) || 1, off = L.w / 2 + PL.setback[1] + PL.d[1] + 0.3, px = x - (g[0] / gl) * off, pz = z - (g[1] / gl) * off; if (R.inside(px, pz) && dry(px, pz)) pts.push([px, pz]); else if (pts.length > 1) { walls.push({ kind: 'terrace', pts: pts.splice(0), h: P.walls.terrace }); } else pts.length = 0; } if (pts.length > 1) walls.push({ kind: 'terrace', pts, h: P.walls.terrace }); }

  // TRIM: a contour path ends a few metres past its last neighbour; a cross path with nobody on it goes
  if (LS.trim !== false) {
    const used = (x, z, L) => [...solids.near([x - 12, z - 12, x + 12, z + 12])].some((so) => obbDist(so, x, z) < L.w / 2 + 8) || clearings.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + 4) || (keepPolys.length && inKeep(x, z, L.w / 2 + 8));
    for (let k = paths.length - 1; k >= 0; k--) {
      const L = paths[k], u = L.xz.map(([x, z]) => used(x, z, L)), a = u.indexOf(true), b = u.lastIndexOf(true);
      if (a < 0) { paths.splice(k, 1); continue; }
      if (L.from) { if (LS.trim === 'all') L.xz = L.xz.slice(0, Math.min(L.xz.length, b + 3)); continue; }
      L.xz = L.xz.slice(Math.max(0, a - 2), Math.min(L.xz.length, b + 3));
    }
  }
  for (const L of paths) L.pts = L.xz.map(([x, z]) => [x, H(x, z), z]);
  return { G, C, slots: [...marks, ...slots], clearings, paths, walls, touchBy: PL.touch === 'none' ? null : 'edge', edgeRoles: [P.rowRole, 'path'], ...(RD ? { extra: { top: { x: r2(TOP.x), z: r2(TOP.z) }, ridges: RD.ridges.map((r) => ({ len: Math.round(r.len), end: r.end, pts: r.xz.filter((_, i) => i % 3 === 0 || i === r.xz.length - 1).map(([x, z]) => [r2(x), r2(z)]) })), nodes: RD.nodes.map((n) => ({ x: r2(n.x), z: r2(n.z), arms: n.arms.length, dirs: n.arms.map(r3), top: !!n.top })), civic: civ.info } } : {}) };
}

// ---------------------------------------------------------------------------------------------------- THE CLUSTER ENGINE: a centre, rings of runs round it
function cluster(T, R, P, rng, o) {
  const G = groundOf(T, R, P, o), { H, slopeAt, dry, C } = G, RG = P.ring, D = P.density;
  if (!C) return null;
  const slots = [], solids = hashGrid(8), clearings = [];
  const fits = (ob) => corners(ob).every(([x, z]) => R.inside(x, z) && dry(x, z)) && slopeAt(ob.cx, ob.cz) < D.slopeHi && ![...solids.near(ob.box)].some((so) => obbHit(ob, so, 0.05));
  let core = P.core === 'water' ? (() => { const sh = G.land.filter((p) => !dry(p.x + G.step, p.z) || !dry(p.x - G.step, p.z) || !dry(p.x, p.z + G.step) || !dry(p.x, p.z - G.step)); return sh.length ? sh.reduce((s, p) => s + Math.hypot(p.x - C.x, p.z - C.z), 0) / sh.length : 0; })() : P.core || 0;
  if (core > 0) { const poly = []; const k = Math.floor(rng() * 1e6); for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2, rr = core * (0.9 + 0.2 * (noise1(i * 0.7, k) * 0.5 + 0.5)); poly.push([C.x + Math.cos(a) * rr, C.z + Math.sin(a) * rr]); } clearings.push({ role: 'clearing', kind: 'core', x: C.x, y: H(C.x, C.z), z: C.z, r: core, poly }); }
  if (P.centreSlot) { const ob = obb(C.x, C.z, 1, 0, P.centreSlot.w / 2, P.centreSlot.d / 2); const sl = slotOf(G, 'centre', ob, { kind: 'centre', row: 0 }); slots.push(sl); solids.add({ ...ob, slot: sl }); core = Math.max(core, Math.max(P.centreSlot.w, P.centreSlot.d) / 2); }
  let run = 0;
  for (let k = 0; k < RG.n; k++) {
    const shrink = RG.shrink ** k, wv = P.plots.w.map((x) => x * shrink), dv = P.plots.d.map((x) => x * shrink), r0 = core + RG.first + k * RG.spacing * (1 + k * RG.grow) + dv[1] / 2;
    if (r0 - dv[1] > R.r) break;
    const kk = Math.floor(rng() * 1e6), L = 2 * Math.PI * r0, dn0 = D.base * Math.exp(-((r0 / D.falloff) ** 1.7));
    let s = rng() * (wv[1] + RG.gap[1]), inRun = 0, prev = null, startS = s;
    while (s < startS + L - wv[0]) {
      const a = s / r0, rr = r0 + RG.wobble * RG.spacing * noise1(a * 2.2, kk), x = C.x + Math.cos(a) * rr, z = C.z + Math.sin(a) * rr;
      if (!inRun) { if (rng() < dn0 * (0.85 + 0.3 * noise2(x / 20, z / 20, 5))) { inRun = Math.max(1, Math.round(range(rng, RG.run))); run++; prev = null; } else { const g = range(rng, RG.gap); gap(x, z, a, g, rr, dv); s += g; continue; } }
      const w = range(rng, wv), d = range(rng, dv), vx = (C.x - x) / (rr || 1), vz = (C.z - z) / (rr || 1);
      const ob = obb(x, z, -vz, vx, w / 2, d / 2); ob.vx = -vx; ob.vz = -vz;
      if (fits(ob)) { const sl = slotOf(G, 'ring', ob, { kind: 'ring-' + (k + 1), row: run, ring: k + 1, front: [vx, vz] }); slots.push(sl); solids.add({ ...ob, slot: sl }); if (prev) { sl.neighbours.push(prev); prev.neighbours.push(sl); sl.touching.push(prev); prev.touching.push(sl); } prev = sl; }
      else prev = null;
      s += w; if (--inRun <= 0) { inRun = 0; const g = range(rng, RG.gap); gap(x, z, a, g, rr, dv); s += g; }
    }
  }
  function gap(x, z, a, g, rr, dv) { if (g < 0.6) return; const am = a + g / 2 / (rr || 1), gx = C.x + Math.cos(am) * rr, gz = C.z + Math.sin(am) * rr, vx = Math.cos(am), vz = Math.sin(am), ob = obb(gx, gz, -vz, vx, g / 2, dv[0] / 2); ob.vx = vx; ob.vz = vz; if (corners(ob).every(([px, pz]) => R.inside(px, pz) && dry(px, pz)) && ![...solids.near(ob.box)].some((so) => obbHit(ob, so, 0.1))) slots.push(slotOf(G, 'gap', ob, { kind: 'gap' })); }
  const last = Math.max(0, ...slots.filter((s) => s.role === 'ring').map((s) => s.ring)); if (last > 1) for (const s of slots) if (s.role === 'ring' && s.ring === last) { s.was = 'ring'; s.role = 'edge'; }
  return { G, C, slots, clearings, paths: [], walls: [], touchBy: null, edgeRoles: [] };
}

// ---------------------------------------------------------------------------------------------------- THE GLADES ENGINE: a mass on a lattice, glades carved out, an edge band, paths between
function glades(T, R, P, rng, o) {
  const G = groundOf(T, R, P, o), { H, slopeAt, dry, C } = G, GL = P.glades, M = P.mass;
  if (!C) return null;
  const clearings = [], paths = [], slots = [];
  const n = Math.round(range(rng, GL.n));
  for (let i = 0; i < n; i++) {
    let best = null;
    for (let t = 0; t < 16; t++) {
      const a = rng() * 6.283, d = Math.sqrt(rng()) * R.r * 0.8, x = R.c[0] + Math.cos(a) * d, z = R.c[1] + Math.sin(a) * d, r = range(rng, GL.r);
      if (!R.inside(x, z) || !dry(x, z)) continue;
      const sep = Math.min(...clearings.map((q) => Math.hypot(q.x - x, q.z - z) - q.r - r), 1e9), score = sep - slopeAt(x, z) * 40;
      if (sep < GL.minSep * 0.5) continue; if (!best || score > best.score) best = { x, z, r, score };
    }
    if (!best) continue;
    const k = Math.floor(rng() * 1e6), poly = [];
    for (let j = 0; j < 16; j++) { const a = (j / 16) * Math.PI * 2; poly.push([best.x + Math.cos(a) * best.r * (1 + GL.wobble * noise1(j * 0.6, k)), best.z + Math.sin(a) * best.r * (1 + GL.wobble * noise1(j * 0.6, k))]); }
    clearings.push({ role: 'clearing', kind: 'glade', x: best.x, y: H(best.x, best.z), z: best.z, r: best.r, poly, k });
  }
  const rAt = (q, x, z) => { const a = Math.atan2(z - q.z, x - q.x), j = ((a / (Math.PI * 2)) * 16 + 16) % 16; return q.r * (1 + GL.wobble * noise1(j * 0.6, q.k)); };
  // paths: a tree joining the glades (each to its nearest already joined), and the first glade to the region's edge nearest the centre
  if (clearings.length) {
    const joined = [clearings[0]];
    for (const q of clearings.slice(1)) { const p = joined.reduce((a, b) => (Math.hypot(b.x - q.x, b.z - q.z) < Math.hypot(a.x - q.x, a.z - q.z) ? b : a)); joined.push(q); paths.push(wander([p.x, p.z], [q.x, q.z], paths.length)); }
    const q0 = clearings[0], a = Math.atan2(q0.z - R.c[1], q0.x - R.c[0]) || 0, out = [q0.x + Math.cos(a) * R.r * 2, q0.z + Math.sin(a) * R.r * 2]; let e = [q0.x, q0.z];
    for (let t = 0; t < 200 && R.inside(e[0], e[1]); t++) e = [e[0] + Math.cos(a) * 2, e[1] + Math.sin(a) * 2];
    paths.push(wander([q0.x, q0.z], e, paths.length));
  }
  function wander(a, b, k) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n2 = Math.max(2, Math.ceil(L / 3)), nx = -(b[1] - a[1]) / (L || 1), nz = (b[0] - a[0]) / (L || 1), xz = []; for (let i = 0; i <= n2; i++) { const t = i / n2, w = Math.sin(t * Math.PI) * L * 0.08 * noise1(t * 3, 77 + k); xz.push([a[0] + (b[0] - a[0]) * t + nx * w, a[1] + (b[1] - a[1]) * t + nz * w]); } return { id: 'path-' + (k + 1), kind: 'track', xz, w: P.paths.w, stepped: 0 }; }
  // the lattice: rows offset by half (hexagonal), a small jitter (structure kept), patches for themes
  const pitch = M.pitch, rowH = pitch * 0.866, patchOf = (x, z) => { const i = Math.floor(x / P.patch), j = Math.floor(z / P.patch); let best = null, bd = 1e9; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const px = (i + a + hashI(i + a, j + b, 11)) * P.patch, pz = (j + b + hashI(i + a, j + b, 12)) * P.patch, d = Math.hypot(px - x, pz - z); if (d < bd) { bd = d; best = (i + a) * 7919 + (j + b); } } return best; };
  const grid = new Map(), key = (i, j) => i + ',' + j;
  for (let j = Math.floor(R.box[1] / rowH) - 1, jn = Math.ceil(R.box[3] / rowH) + 1; j <= jn; j++) for (let i = Math.floor(R.box[0] / pitch) - 1, inn = Math.ceil(R.box[2] / pitch) + 1; i <= inn; i++) {
    const x = (i + (j & 1 ? 0.5 : 0) + (hashI(i, j, 21) - 0.5) * 2 * M.jitter) * pitch, z = (j + (hashI(i, j, 22) - 0.5) * 2 * M.jitter) * rowH;
    if (!R.inside(x, z) || !dry(x, z) || slopeAt(x, z) > P.density.slopeHi) continue;
    let dg = 1e9, host = null; for (const q of clearings) { const d = Math.hypot(x - q.x, z - q.z) - rAt(q, x, z); if (d < dg) { dg = d; host = q; } }
    if (dg < 0) continue;
    const dp = Math.min(1e9, ...paths.map((L) => lineDist(x, z, L.xz)));
    if (dp < P.paths.w / 2 + pitch * 0.3) continue;
    const rim = P.edge.rim && [0, 1, 2, 3, 4, 5, 6, 7].some((a) => !R.inside(x + Math.cos(a * 0.785) * P.edge.rim, z + Math.sin(a * 0.785) * P.edge.rim));
    const role = dg < P.edge.band || rim ? 'edge' : dp < P.paths.w / 2 + P.paths.lined ? 'path' : 'mass', w = range(rng, P.plots.w) * (role === 'edge' ? 0.7 : 1), yaw = hashI(i, j, 23) * Math.PI * 2;
    const ob = obb(x, z, Math.cos(yaw), -Math.sin(yaw), w / 2, w / 2), sl = slotOf(G, role, ob, { kind: role === 'edge' ? 'glade-edge' : role, row: patchOf(x, z), cell: [i, j], glade: role === 'edge' ? clearings.indexOf(host) + 1 : null });
    slots.push(sl); grid.set(key(i, j), sl);
  }
  for (const sl of slots) { const [i, j] = sl.cell, nb = j & 1 ? [[1, 0], [-1, 0], [0, -1], [1, -1], [0, 1], [1, 1]] : [[1, 0], [-1, 0], [-1, -1], [0, -1], [-1, 1], [0, 1]]; for (const [a, b] of nb) { const t = grid.get(key(i + a, j + b)); if (!t) continue; sl.neighbours.push(t); if (t.row === sl.row && t.role === sl.role) sl.touching.push(t); } delete sl.cell; }
  if (GL.landmark && clearings.length) { const q = clearings.reduce((a, b) => (b.r > a.r ? b : a)), ob = obb(q.x + q.r * 0.25, q.z, 1, 0, 3, 3); slots.push(slotOf(G, 'landmark', ob, { kind: 'veteran', row: -1 })); }
  for (const L of paths) L.pts = L.xz.map(([x, z]) => [x, H(x, z), z]);
  return { G, C, slots, clearings, paths, walls: [], touchBy: null, edgeRoles: [] };
}

// ---------------------------------------------------------------------------------------------------- THE CANALS ENGINE: concentric canals, quays, cross streets and bridges, rows back to back
/* A ring is a polygon of straight reaches round the core (Amsterdam's canals bend at the cross streets, they do not curve), cut to the region and to dry land. Each canal has a quay on each bank;
 * each bank's row fronts its quay (the house's front toward the water: v points away from it, as every row slot), its plots touching wall to wall from one cross street to the next; behind each
 * house its garden runs back toward the block's middle. A bridge slot where each cross street meets each canal. Paths: kind 'canal' (the water, w its width), 'quay' and 'street'. */
function canals(T, R, P, rng, o) {
  const G = groundOf(T, R, P, o), { H, slopeAt, dry, C } = G, RG = P.rings, CW = P.canal, Q = P.quay, X = P.cross, PL = P.plots, LM = P.landmark;
  if (!C) return null;
  const kAt = (x, z) => (o.eye ? clamp((Math.hypot(x - o.eye[0], z - o.eye[1]) / (o.far ?? P.far ?? 300)) ** 1.5, 1, P.farMax ?? 4) : 1);
  // the horseshoe opens toward the eye (the view looks into it), else toward the water, else +z
  const wet = G.samples.filter((p) => p.wet), openA = o.eye ? Math.atan2(o.eye[1] - C.z, o.eye[0] - C.x) : wet.length ? Math.atan2(wet.reduce((s, p) => s + p.z, 0) / wet.length - C.z, wet.reduce((s, p) => s + p.x, 0) / wet.length - C.x) : Math.PI / 2;
  const half = clamp(RG.span, 0.1, 1) * Math.PI, a0 = openA + Math.PI - half, a1 = openA + Math.PI + half, nRing = Math.round(range(rng, RG.n)), sides = Math.max(3, Math.round((RG.sides ?? 7) * RG.span * 2));
  const cw = range(rng, CW.w), qw = range(rng, Q.w), xw = range(rng, X.w), spacing = range(rng, RG.spacing), radii = []; let r = range(rng, RG.first);
  for (let k = 0; k < nRing; k++) { radii.push(r); r += spacing * (0.94 + rng() * 0.12); }
  // a ring at radius rr, offset d along its normal: a polygon with `sides` straight reaches between a0 and a1, sampled every 2.5 m; the vertex angles are shared by every ring (the cross streets meet them)
  const vAng = Array.from({ length: sides + 1 }, (_, i) => a0 + ((a1 - a0) * i) / sides), vtx = (rr, i) => [C.x + Math.cos(vAng[i]) * rr / Math.cos(Math.PI * (a1 - a0) / (2 * Math.PI * sides)), C.z + Math.sin(vAng[i]) * rr / Math.cos(Math.PI * (a1 - a0) / (2 * Math.PI * sides))];
  const polyAt = (rr) => { const out = []; for (let i = 0; i < sides; i++) { const [ax, az] = vtx(rr, i), [bx, bz] = vtx(rr, i + 1), n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 2.5)); for (let k = i ? 1 : 0; k <= n; k++) out.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]); } return out; };
  const pieces = (pts) => { const out = []; let cur = []; for (const p of pts) { if (R.inside(p[0], p[1]) && dry(p[0], p[1], -0.5)) cur.push(p); else { if (cur.length > 3) out.push(cur); cur = []; } } if (cur.length > 3) out.push(cur); return out; };
  const paths = [], slots = [], solids = hashGrid(10), walls = [];
  const addPath = (kind, xz, w, extra = {}) => { const L = { id: 'path-' + (paths.length + 1), kind, xz, w, stepped: 0, ...extra }; paths.push(L); return L; };
  const fits = (ob) => corners(ob).every(([x, z]) => R.inside(x, z) && dry(x, z)) && slopeAt(ob.cx, ob.cz) < P.density.slopeHi && ![...solids.near(ob.box)].some((so) => obbHit(ob, so, 0.05));
  // CANALS AND QUAYS
  for (const [k, rr] of radii.entries()) {
    for (const xz of pieces(polyAt(rr))) addPath('canal', xz, cw, { ring: k + 1 });
    for (const s of [-1, 1]) for (const xz of pieces(polyAt(rr + s * (cw / 2 + qw / 2)))) addPath('quay', xz, qw, { ring: k + 1, bank: s });
  }
  // CROSS STREETS (along the radius, from inside the first ring to outside the last) and the BRIDGES where they cross each canal
  const rIn = Math.max(4, radii[0] - cw / 2 - qw - PL.d[1] - PL.garden[0]), rOut = radii[radii.length - 1] + cw / 2 + qw + PL.d[1] + PL.garden[0], arcMid = (a1 - a0) * radii[Math.floor(radii.length / 2)];
  const nX = Math.max(1, Math.round(arcMid / range(rng, X.every))), xAng = Array.from({ length: nX - 1 }, (_, j) => a0 + ((a1 - a0) * (j + 1)) / nX + (rng() - 0.5) * 0.15 * (a1 - a0) / nX);
  const bridges = [];
  for (const a of xAng) { const ca = Math.cos(a), sa = Math.sin(a), xz = []; for (let rr = rIn; rr <= rOut; rr += 2.5) xz.push([C.x + ca * rr, C.z + sa * rr]);
    for (const piece of pieces(xz)) addPath('street', piece, xw, { radial: true });
    for (const rr of radii) { const bx = C.x + ca * rr, bz = C.z + sa * rr; if (!R.inside(bx, bz)) continue; const ob = obb(bx, bz, ca, sa, cw / 2 + 2.2, xw / 2); const sl = slotOf(G, 'bridge', ob, { kind: 'bridge', row: -2, span: r2(cw + 4.4) }); slots.push(sl); bridges.push(sl); } }
  const nearCross = (x, z, pad) => xAng.some((a) => { const dx = x - C.x, dz = z - C.z; return Math.abs(-Math.sin(a) * dx + Math.cos(a) * dz) < xw / 2 + pad && dx * Math.cos(a) + dz * Math.sin(a) > 0; });
  // the solids so far: the water and the streets (no house stands in a canal or a street)
  for (const L of paths) for (let i = 1; i < L.xz.length; i++) { const [ax, az] = L.xz[i - 1], [bx, bz] = L.xz[i], len = Math.hypot(bx - ax, bz - az) || 1e-3; solids.add(obb((ax + bx) / 2, (az + bz) / 2, (bx - ax) / len, (bz - az) / len, len / 2 + 0.2, L.w / 2 - 0.1, { lane: L.id })); }
  // THE ROWS: each canal's two banks; the front line is the quay's far edge; plots touch wall to wall along it and stop at each cross street; behind each house its garden
  let runN = 0, blockN = 0;
  const bank = (k, s) => {   // s -1: the inner bank (houses face out, toward the canal), +1: the outer bank (houses face in)
    const rr = radii[k], rf = rr + s * (cw / 2 + qw + 0.3), next = s > 0 ? (radii[k + 1] ?? null) : (radii[k - 1] ?? null), room = next != null ? (Math.abs(next - rr) - cw - 2 * qw) / 2 : PL.d[1] + PL.garden[1], role = (s > 0 && k === radii.length - 1) ? 'edge' : 'row';
    if (room < PL.minRoom) return;
    const line = polyAt(rf), A = arcOf(line); let s0 = 0, prev = null, run = null;
    while (s0 < A.len - PL.w[0] && slots.length < o.max) {
      const f0 = A.at(s0), kf = kAt(f0.x, f0.z);
      if (nearCross(f0.x, f0.z, 0.5)) { prev = null; run = null; s0 += 1.5; continue; }   // the cross street: the run ends, the next block begins
      if (!run) { blockN++; run = { id: ++runN, n: 0, lmAt: LM && blockN % LM.every === 0 ? 2 + Math.floor(rng() * 3) : -1 }; }
      const w = range(rng, PL.w) * kf, f = A.at(s0 + w / 2), nx = -f.tz, nz = f.tx, out = ((f.x + nx - C.x) ** 2 + (f.z + nz - C.z) ** 2 > (f.x - C.x) ** 2 + (f.z - C.z) ** 2) ? 1 : -1;
      const ax = s < 0 ? -nx * out : nx * out, az = s < 0 ? -nz * out : nz * out;   // v: away from the canal (the inner bank's houses back toward the core, the outer bank's away from it)
      if (run.n === run.lmAt && LM) {   // the landmark: a slot the width of a few houses, deeper, then the run goes on
        const lw = LM.w, ld = Math.min(LM.d, room - 1), fm = A.at(s0 + lw / 2), ob = frame(fm.x + ax * ld / 2, fm.z + az * ld / 2, -az, ax, ax, az, lw / 2, ld / 2);
        if (fits(ob)) { const sl = slotOf(G, 'landmark', ob, { kind: 'block', row: -1, block: blockN }); slots.push(sl); solids.add({ ...ob, slot: sl }); s0 += lw + 1; run.n++; prev = null; continue; }
      }
      const d = Math.min(range(rng, PL.d) * Math.sqrt(kf), room - PL.garden[0]), ob = frame(f.x + ax * d / 2, f.z + az * d / 2, -az, ax, ax, az, w / 2, d / 2);
      if (d >= PL.d[0] * 0.6 && fits(ob)) {
        const sl = slotOf(G, role, ob, { kind: s < 0 ? 'inner-bank' : 'outer-bank', row: run.id, ring: k + 1 }); slots.push(sl); solids.add({ ...ob, slot: sl }); run.n++;
        if (prev) { sl.neighbours.push(prev); prev.neighbours.push(sl); } prev = sl;
        const gd = Math.min(PL.garden[1], room - d - 0.4); if (gd >= PL.garden[0]) { const g = frame(f.x + ax * (d + gd / 2 + 0.2), f.z + az * (d + gd / 2 + 0.2), -az, ax, ax, az, w / 2 - 0.1, gd / 2); if (corners(g).every(([x, z]) => R.inside(x, z) && dry(x, z)) && ![...solids.near(g.box)].some((so) => obbHit(g, so, 0.05))) { const gs = slotOf(G, 'garden', g, { kind: 'courtyard', row: run.id, host: sl }); slots.push(gs); solids.add({ ...g, slot: gs }); walls.push({ kind: 'garden', host: sl, pts: [corners(g)[2], corners(g)[3]], h: 1.8 }); } }   /* the garden's back wall */
      } else prev = null;
      s0 += w + (PL.pitch ?? 0);
    }
  };
  for (let k = 0; k < radii.length; k++) for (const s of [-1, 1]) bank(k, s);
  // THE QUAY TREES: a row along each canal's banks at the water's edge, never on a bridge
  for (const [k, rr] of radii.entries()) for (const s of [-1, 1]) { const line = polyAt(rr + s * (cw / 2 + Q.edge)), A = arcOf(line);
    for (let t = rng() * Q.every; t < A.len && slots.length < o.max; t += Q.every * (0.9 + rng() * 0.2)) { const f = A.at(t); if (!R.inside(f.x, f.z) || !dry(f.x, f.z) || nearCross(f.x, f.z, 2.5)) continue;
      const ob = obb(f.x, f.z, f.tx, f.tz, 1, 1); slots.push(slotOf(G, 'quay', ob, { kind: 'quay-tree', row: 1000 + (k + 1) * 2 + (s > 0 ? 1 : 0), ring: k + 1 })); } }
  for (const L of paths) L.pts = L.xz.map(([x, z]) => [x, H(x, z), z]);
  return { G, C, slots, clearings: [], paths, walls, touchBy: 'edge', edgeRoles: [], extra: { rings: radii.map(r2), canalW: r2(cw), quayW: r2(qw), crossStreets: xAng.length, bridges: bridges.length, open: r3(openA) } };
}

const ENGINES = { streets, cluster, glades, canals };

/** the outermost slots of each sector round the centre become the edge (their own role kept in `was`) */
function markEdges(slots, C, roles, E) {
  if (!roles.length || !C) return;
  const N = 24, pool = slots.filter((s) => roles.includes(s.role) && !s.back), maxD = new Array(N).fill(0), sec = (s) => Math.floor(((Math.atan2(s.z - C.z, s.x - C.x) / (Math.PI * 2)) * N + N) % N);
  for (const s of pool) { const k = sec(s), d = Math.hypot(s.x - C.x, s.z - C.z); if (d > maxD[k]) maxD[k] = d; }
  for (const s of pool) { const k = sec(s), d = Math.hypot(s.x - C.x, s.z - C.z), band = Math.max(E.band * maxD[k], E.min ?? 0); if (d >= maxD[k] - band) { s.was = s.role; s.role = 'edge'; } }
}

/** touching by shared edges (two slots whose sides lie on one line within 0.4 units along more than a unit); joins carry the shared stretch */
function touchByEdges(slots, joins, ang = 0.985, gap = 0.4) {
  const hx = hashGrid(14), list = slots.filter((s) => !['clearing', 'gap', 'garden'].includes(s.role) && s.corners);
  list.forEach((s, i) => hx.add({ i, box: [Math.min(...s.corners.map((p) => p[0])), Math.min(...s.corners.map((p) => p[1])), Math.max(...s.corners.map((p) => p[0])), Math.max(...s.corners.map((p) => p[1]))] }));
  const edges = (q) => q.corners.map((p, k) => [p, q.corners[(k + 1) % 4]]);
  list.forEach((A, i) => {
    for (const { i: j } of hx.near([A.x - 12, A.z - 12, A.x + 12, A.z + 12])) {
      if (j <= i) continue; const B = list[j]; let best = null;
      for (const [a, b] of edges(A)) for (const [c, d] of edges(B)) {
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, l2 = Math.hypot(d[0] - c[0], d[1] - c[1]);
        if (Math.abs(((d[0] - c[0]) * ux + (d[1] - c[1]) * uz) / l2) < ang) continue;
        const mx = (c[0] + d[0]) / 2 - a[0], mz = (c[1] + d[1]) / 2 - a[1]; if (Math.abs(mx * -uz + mz * ux) > gap) continue;
        const t1 = (c[0] - a[0]) * ux + (c[1] - a[1]) * uz, t2 = (d[0] - a[0]) * ux + (d[1] - a[1]) * uz, s0 = Math.max(0, Math.min(t1, t2)), s1 = Math.min(L, Math.max(t1, t2));
        if (s1 - s0 > 1 && (!best || s1 - s0 > best.len)) best = { a: A, b: B, len: s1 - s0, p: [a[0] + ux * s0, a[1] + uz * s0], q: [a[0] + ux * s1, a[1] + uz * s1] };
      }
      if (best) { joins.push(best); A.touching.push(B); B.touching.push(A); }
    }
  });
}

/** Lay an arrangement out. Deterministic: the same terrain, region, pattern, scale and seed give the same slots. */
export function arrange({ heightfield, region = {}, pattern = 'contour-rows', variation = null, scale = 1, seed = 1, max = 900, eye = null, far = null, civic = null } = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const P = patternOf(pattern, variation), s = scale > 0 ? scale : 1, T0 = terrainOf(heightfield);
  const T = s === 1 ? T0 : { heightAt: (x, z) => T0.heightAt(x * s, z * s) / s, level: T0.level > -1e8 ? T0.level / s : T0.level };
  const Rp = scaleRegion(region, 1 / s), R = regionOf(Rp), rng = rngFor('arrange', P.id, seed);
  const out = ENGINES[P.engine](T, R, P, rng, { centre: Rp.centre ?? null, line: Rp.line ?? null, poly: !!Rp.poly, fill: !!Rp.poly && region.fill !== false, eye: Array.isArray(eye) ? [eye[0] / s, eye[1] / s] : null, max, far: far > 0 ? far / s : null, civic: civic ?? !Rp.poly });   /* civic spaces (a hill town's piazza, cathedral, spur churches): a whole town, not a band a photo measured */
  if (!out) return { format: 'arrangement/1', pattern: P.id, variation: P.variation ?? null, label: P.label, scale: s, seed, centre: null, slots: [], paths: [], walls: [], joins: [], groups: [], counts: { slots: 0, ms: 0 } };
  const { C, slots, clearings, paths, walls } = out;
  markEdges(slots, C, out.edgeRoles ?? [], P.edge ?? { band: 0.1 });
  const joins = []; if (out.touchBy === 'edge') touchByEdges(slots, joins, P.plots?.joinAngle ?? 0.985, P.plots?.joinGap ?? 0.4);
  for (const q of clearings) { q.landmark = q.landmark ?? null; slots.push(q); }
  // GROUPS: the slots that touch, joined (a terrace of houses, a hedge-like clump of bushes)
  let gn = 0; const seen = new Set();
  for (const s0 of slots) { if (seen.has(s0) || !s0.touching?.length) continue; const id = ++gn, st = [s0]; seen.add(s0); while (st.length) { const a = st.pop(); a.group = id; for (const b of a.touching) if (!seen.has(b)) { seen.add(b); st.push(b); } } }
  slots.forEach((sl, i) => { sl.id = 'slot-' + (i + 1); });
  // TO THE WORLD: pattern units times the scale; footprints stay in units of the scale
  const k = s, P2 = (p) => [r2(p[0] * k), r2(p[1] * k)], W = (sl) => {
    const o2 = { id: sl.id, role: sl.role, kind: sl.kind, x: r2(sl.x * k), y: r2(sl.y * k), z: r2(sl.z * k), position: [r2(sl.x * k), r2(sl.y * k), r2(sl.z * k)] };
    if (sl.role === 'clearing') return { ...o2, r: r2(sl.r * k), footprint: [r2(sl.r * 2), r2(sl.r * 2)], poly: sl.poly.map(P2), height: r2(sl.y * k), landmark: sl.landmark?.id ?? null };
    return { ...o2, yaw: r3(sl.yaw), front: sl.front.map(r3), u: sl.u.map(r3), v: sl.v.map(r3), w: r2(sl.w * k), d: r2(sl.d * k), footprint: [r2(sl.w), r2(sl.d)], corners: sl.corners.map(P2), rise: r2(sl.rise * k), slope: r3(sl.slope), height: r2(sl.height * k),
      row: sl.row, path: sl.path, back: !!sl.back, court: sl.court ? { corners: sl.court.corners.map(P2), at: sl.court.at } : null, neighbours: sl.neighbours.map((n) => n.id), touching: [...new Set(sl.touching.map((n) => n.id))], group: sl.group,
      ...(sl.was ? { was: sl.was } : {}), ...(sl.ring ? { ring: sl.ring } : {}), ...(sl.glade ? { glade: sl.glade } : {}), ...(sl.theme != null ? { theme: sl.theme } : {}), ...(sl.n ? { n: sl.n } : {}), ...(sl.r ? { r: r2(sl.r * k) } : {}), ...(sl.clearing ? { clearing: sl.clearing.id } : {}) };
  };
  const wslots = slots.map(W), byId = new Map(slots.map((sl, i) => [sl, wslots[i]]));
  const wpaths = paths.map((L) => ({ id: L.id, kind: L.kind, pts: L.pts.map(([x, y, z]) => [r2(x * k), r2(y * k), r2(z * k)]), w: r2(L.w * k), stepped: r2((L.stepped ?? 0) * k), from: L.from ?? null, end: L.end ?? null, closed: !!L.closed, harbour: !!L.harbour, length: r2(arcOf(L.xz).len * k) }));
  const wwalls = walls.map((w, i) => ({ id: 'wall-' + (i + 1), kind: w.kind, host: w.host ? byId.get(w.host)?.id ?? null : null, pts: w.pts.map(([x, z]) => [r2(x * k), r2(T0.heightAt(x * k, z * k)), r2(z * k)]), h: r2(w.h * k) }));
  const wjoins = joins.map((j) => ({ a: byId.get(j.a).id, b: byId.get(j.b).id, len: r2(j.len * k), p: P2(j.p), q: P2(j.q) }));
  const groups = []; for (const sl of wslots) if (sl.group) (groups[sl.group - 1] ??= { id: sl.group, slots: [] }).slots.push(sl.id);
  const roles = {}; for (const sl of wslots) roles[sl.role] = (roles[sl.role] ?? 0) + 1;
  const counts = { slots: wslots.length, roles, paths: wpaths.length, walls: wwalls.length, joins: wjoins.length, groups: groups.length, ms: Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0) };
  return { format: 'arrangement/1', pattern: P.id, variation: P.variation ?? null, label: P.label, scale: s, seed, centre: { x: r2(C.x * k), y: r2(C.y * k), z: r2(C.z * k), kind: C.kind }, slots: wslots, paths: wpaths, walls: wwalls, joins: wjoins, groups: groups.filter(Boolean), counts, ...(out.extra ? { [P.engine]: out.extra } : {}) };
}

/** the item for a slot: role.kind first (landmark.ridge), then the role, then (for an edge) the role it was */
const itemFor = (items, sl) => (sl.kind && items[sl.role + '.' + sl.kind] !== undefined ? items[sl.role + '.' + sl.kind] : items[sl.role] !== undefined ? items[sl.role] : sl.was ? items[sl.was] : undefined);
/*
 * Fill an arrangement: a Library item (or a weighted list, or a function) per role. A row (a run, a ring's run, a patch) shares one theme seed: a weighted list picks one entry per row, so a run of
 * bushes is one species; each member then varies gently round the theme. An item { id, size: [w, d] | r, fit: 'footprint' | 'keep', vary, yaw: 'face' | 'free' }
 * is scaled to the slot's footprint (fit) or kept at its own size; a function (slot, ctx) returns a placement or null. -> { format: 'fill/1', placements, counts }
 */
export function fill(A, items = {}, seed = 1, o = {}) {
  const placements = [], skipped = {}, themes = new Map(), vary = o.vary ?? 0.04;
  const themeOf = (sl) => { const k = sl.row ?? sl.group ?? sl.id; if (!themes.has(k)) themes.set(k, { seed: hash32('fill', seed, A.pattern, k) % 99991, rng: rngFor('fill-theme', seed, k), pick: new Map() }); return themes.get(k); };
  for (const sl of A.slots) {
    let it = itemFor(items, sl); if (it == null || it === false) { skipped[sl.role] = (skipped[sl.role] ?? 0) + 1; continue; }
    const th = themeOf(sl), r = rngFor('fill', seed, sl.id);
    if (Array.isArray(it)) { const key = JSON.stringify(it); if (!th.pick.has(key)) th.pick.set(key, pickW(th.rng, it.map((e) => (Array.isArray(e) ? e : [e, 1])))); it = th.pick.get(key); }
    if (typeof it === 'function') { const p = it(sl, { rng: r, theme: th.seed, A, seed }); if (p) placements.push({ slot: sl.id, role: sl.role, row: sl.row ?? null, theme: th.seed, ...p }); continue; }
    const I = typeof it === 'string' ? { id: it } : it, fp = sl.role === 'clearing' ? [sl.r * 2, sl.r * 2] : [sl.w, sl.d];
    const size = Array.isArray(I.size) ? I.size : I.r ? [I.r * 2, I.r * 2] : null, fit = I.fit ?? (size ? 'footprint' : 'keep');
    const k = fit === 'footprint' && size ? clamp(Math.min(fp[0] / size[0], fp[1] / size[1]), I.minS ?? 0.35, I.maxS ?? 3) : 1, v = I.vary ?? vary;
    const yaw = I.yaw === 'free' ? r() * Math.PI * 2 : (sl.yaw ?? 0) + (r() - 0.5) * 2 * v * Math.PI * 0.25;
    placements.push({ slot: sl.id, role: sl.role, item: I.id ?? I.library ?? I.recipe ?? I.preset ?? null, x: sl.x, y: sl.y, z: sl.z, yaw: r3(yaw), s: r3(k * (1 + (r() - 0.5) * 2 * v)), seed: (th.seed * 31 + Math.floor(r() * 9973)) % 999983 + 1, theme: th.seed, row: sl.row ?? null, ...(I.params ? { params: I.params } : {}) });
  }
  const byItem = {}; for (const p of placements) byItem[p.item ?? 'custom'] = (byItem[p.item ?? 'custom'] ?? 0) + 1;
  return { format: 'fill/1', pattern: A.pattern, seed, placements, counts: { placed: placements.length, themes: themes.size, byItem, skipped } };
}
