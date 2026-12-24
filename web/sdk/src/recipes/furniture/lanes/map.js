// map.js: how the lanes engine lives inside what the street kit already had. No three.js in it. furniture-boundary (boundary.js) keeps its own knobs, so a wall is still height, thickness, batter, stoneSize, coping, through, age, care and colorStone; engine 'lines' reads them (the 15 knobs both sides had: boundaryExtras() lists only what the engine adds) and draws it with the lanes engine. A knob left at -1 comes from age and care. furniture-lane (lane.js) the country lane and track (kind, route, 50 knobs, the verge's 15 under verge*), with walls, hedges or a fence along both sides, gates, a cattle grid, a ford wallKnobsOf, fenceKnobsOf, hedgeKnobsOf, topOf(P) the engine's knob tables from a boundary's params boundaryPreset(styleId) a boundary params object for each of the 24 wall styles, the 5 stone kinds and the fences (the Library's furniture-boundary presets) lanePreset(id) a lane params object for the 7 lane scenes and the 20 paths
import { wallKnobs, wallKindDefaults, fenceKnobs, fenceKindDefaults, laneKnobs, kindDefaults, vergeKnobs, LANE_KINDS, WALL_KINDS, FENCE_KINDS } from './knobs.js';
import { LANES_SCHEMA } from './schema.js';
import { wallPresets } from './wall-presets.js';
import { presets as laneScenes, autoName } from './lane-presets.js';
import { pathPresets } from './path-presets.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const AUTO = -1;
const AUTO_NOTE = ' (-1: from age and care)';

// ---------------------------------------------------------------- what the boundary schema gains wall knobs the boundary already has under its own name: height, baseWidth (thickness), topWidth (batter), coping, through, stone (colorStone), seed, photo, photoMix; fence knobs likewise: height, spacing (postEvery), rails, weather (age), width (thickness), ragged (trim), trees (treeEvery), wood (colorWood), leaf (colorLeaf), stone (colorStone), seed
const WALL_HAD = new Set(['height', 'baseWidth', 'topWidth', 'coping', 'through', 'stone', 'seed', 'photo', 'photoMix']);
const FENCE_HAD = new Set(['height', 'spacing', 'rails', 'weather', 'width', 'ragged', 'trees', 'wood', 'leaf', 'stone', 'seed', 'lean', 'lichen', 'glow', 'glowColour']);
const RENAME = { lod: 'reach' };
const AUTO_WALL = new Set(['lean', 'slumps', 'collapses', 'fallen', 'repairs', 'moss', 'lichen']);
const fix = (k, d, over = {}) => {
  const e = { ...d, ...over };
  if (e.type === 'number' && e.vary === undefined) e.vary = ['seed', 'span', 'herring', 'lace', 'laceFrom', 'bandEvery', 'mortar', 'wash', 'gloss', 'turf', 'snow', 'curve', 'rails', 'tracks'].includes(k) ? 0 : 0.2;
  return e;
};
/** the knobs the engine adds to furniture-boundary: { name: knob } in the shared shape; the wear knobs default to -1 (from age and care) */
export function boundaryExtras() {
  const out = {};
  out.engine = { type: 'string', enum: ['part', 'lines'], default: 'part', group: 'engine', tier: 'more', plain: 'how it is drawn', words: ['country wall styles', 'every stone real up close', 'the lanes engine', 'per-stretch wear'], applies: 'rebuild',
    desc: 'part: the street kit\'s own modelled stones, copes and ferns with their far ribbons; lines: the lanes engine (every stone real near, a painted body far, 24 country wall styles, laid hedges, many fences, wear and damage by the stretch)', vary: 0 };
  out.fenceKind = { type: 'string', enum: ['auto', ...FENCE_KINDS.filter((k) => k !== 'hedge')], default: 'auto', group: 'engine', tier: 'more', plain: 'which fence the lanes engine draws', words: ['picket fence', 'barbed wire', 'wattle hurdle', 'slate slab fence', 'post and rail'], applies: 'rebuild',
    desc: 'fence, with engine lines: auto follows the fence knob (post-and-rail, post-and-wire as barbed wire), or a picket, a wattle hurdle, or upright stone slabs', vary: 0 };
  out.foot = { type: 'number', default: 0.5, min: 0, max: 1, step: 0.01, group: 'engine', tier: 'more', plain: 'tall grass, nettles and cow parsley at the foot', words: ['overgrown at the foot', 'nettles along the wall', 'a clean foot'], applies: 'rebuild', vary: 0.2,
    desc: 'with engine lines: long grass, nettles and cow parsley in clumps along the foot of the wall, hedge or fence (the neglect in care thickens it)' };
  out.top = { type: 'string', enum: ['none', 'hedge', 'postrail', 'barbed', 'wattle'], default: 'none', group: 'engine', tier: 'more', plain: 'a hedge or a fence along the top of the wall', words: ['Cornish hedge', 'hedge on a wall', 'rails on top of the wall'], applies: 'rebuild',
    desc: 'wall, with engine lines: a hedge or a fence standing on the wall (Cornish hedges, Swiss alpine walls)', vary: 0 };
  for (const [k, d] of Object.entries(LANES_SCHEMA.wall)) {
    if (WALL_HAD.has(k)) continue;
    const name = RENAME[k] ?? k;
    out[name] = fix(k, d, AUTO_WALL.has(k) ? { default: AUTO, min: AUTO, vary: 0, desc: d.desc + AUTO_NOTE } : {});
    if (k === 'lod') out[name].desc = 'wall, with engine lines: the distance within which every stone is real geometry (the LOD service\'s quality scales it)';
  }
  for (const [k, d] of Object.entries(LANES_SCHEMA.fence)) {
    if (FENCE_HAD.has(k)) continue;
    out[k] = fix(k, d, k === 'broken' ? { default: AUTO, min: AUTO, vary: 0, desc: d.desc + AUTO_NOTE } : {});
  }
  return out;
}

// ---------------------------------------------------------------- the boundary's params -> the engine's knobs
const COPING = { 'on-edge': 1, flat: 2, turf: 0, none: 0 };
/** the wall engine's knobs from a boundary's params: its own knobs where it has them, the engine's where it adds them, age and care for what is left at -1 */
export function wallKnobsOf(P) {
  const k = {}, age = P.age ?? 0.55, care = P.care ?? 0.6;
  for (const key of Object.keys(wallKnobs)) { const from = RENAME[key] ?? key; if (!WALL_HAD.has(key) && from in P) k[key] = P[from]; }
  k.height = P.height; k.baseWidth = P.thickness; k.topWidth = Math.max(0.2, P.thickness * (1 - P.batter));
  k.course = (P.course ?? 0.15) * (P.stoneSize ?? 1); k.stoneLen = (P.stoneLen ?? 0.36) * (P.stoneSize ?? 1);
  k.coping = COPING[P.coping] ?? 1; if (P.coping === 'turf') k.turf = Math.max(k.turf ?? 0, 0.85);
  k.through = P.through > 0 ? clamp(k.stoneLen / P.through, 0, 0.5) : 0;
  k.stone = P.colorStone; k.photo = P.photo; k.photoMix = P.photoMix; k.seed = P.seed;
  const auto = (key, v) => { k[key] = P[key] >= 0 ? P[key] : clamp(v, 0, 1); };
  auto('moss', (0.08 + 0.6 * age) * (1 - 0.55 * care)); auto('lichen', 0.12 + 0.7 * age); auto('lean', 0.12 + 0.5 * (1 - care));
  auto('slumps', 0.5 * (1 - care) * (0.3 + age)); auto('collapses', 0.4 * (1 - care) ** 1.5 + 0.25 * (P.gaps ?? 0)); auto('fallen', 0.15 + 0.8 * (1 - care)); auto('repairs', 0.4 * care * age);
  return k;
}
/** the fence engine's knobs (and which kind) from a boundary's params */
export function fenceKnobsOf(P) {
  const age = P.age ?? 0.55, care = P.care ?? 0.6, kind = P.fenceKind && P.fenceKind !== 'auto' ? P.fenceKind : P.fence === 'post-and-wire' ? 'barbed' : 'postrail';
  const k = { height: P.height, spacing: P.postEvery, rails: P.rails, weather: clamp(0.2 + 0.8 * age, 0, 1), wood: P.colorWood, stone: P.colorStone, seed: P.seed, paint: P.paint ?? 0, slabThick: P.slabThick, lichen: P.lichen >= 0 ? P.lichen : clamp(0.1 + 0.6 * age, 0, 1) };
  k.lean = P.lean >= 0 ? P.lean : clamp(0.1 + 0.6 * (1 - care), 0, 1); k.broken = P.broken >= 0 ? P.broken : clamp(0.9 * (1 - care) ** 1.4 + 0.2 * (P.gaps ?? 0) * 0, 0, 1);
  k.glow = P.glow ?? 0; k.glowColour = P.glowColour;
  return { kind, knobs: k };
}
/** the laid hedge's knobs from a boundary's params (the fence engine's hedge kind) */
export function hedgeKnobsOf(P) {
  const age = P.age ?? 0.55, care = P.care ?? 0.6;
  return { kind: 'hedge', knobs: { height: P.height, width: P.thickness, ragged: clamp(1 - 0.85 * P.trim, 0, 1), trees: P.treeEvery > 0 ? clamp(25 / P.treeEvery, 0, 1) : 0, laid: P.laid >= 0 ? P.laid : clamp(0.1 + 0.6 * care, 0, 1), flowers: P.flowers ?? 0.15,
    leaf: P.colorLeaf, leaf2: P.leaf2, flower: P.flower, seed: P.seed, glow: P.glow ?? 0, glowColour: P.glowColour } };
}
/** a hedge or a fence on the top of a wall: { kind, knobs, onTop } or null */
export function topOf(P) {
  if (!P.top || P.top === 'none') return null;
  if (P.top === 'hedge') return { kind: 'hedge', knobs: { height: 0.9, width: Math.max(0.6, P.thickness * 0.6), ragged: 0.8, trees: 0.1, laid: 0, flowers: P.flowers ?? 0.35, leaf: P.colorLeaf, leaf2: P.leaf2, flower: P.flower, seed: P.seed + 70 } };
  return { kind: P.top, knobs: { height: 1.0, spacing: 2.6, rails: 2, wood: P.colorWood, seed: P.seed + 70 } };
}

// ---------------------------------------------------------------- the 24 styles, the stone kinds and the fences as boundary params (Library presets, C3: with madeOf)
const INVERSE_TOP = { hedge: 'hedge', postrail: 'postrail', barbed: 'barbed', wattle: 'wattle' };
const hexGap = (h, k) => '#' + [1, 3, 5].map((i) => Math.round(Math.min(255, parseInt(h.slice(i, i + 2), 16) * k)).toString(16).padStart(2, '0')).join('');
/** a boundary params object from a wall.js kind and its knobs (a style of wall-presets.js, or a kind's own defaults) */
function fromWall(kind, knobs, extra = {}) {
  const W = { ...wallKindDefaults[kind], ...knobs }, p = { engine: 'lines', kind: 'wall', ...extra };
  const d = (k) => wallKnobs[k].default, has = (k) => W[k] !== undefined;
  const base = W.baseWidth ?? d('baseWidth'), top = W.topWidth ?? d('topWidth'), len = W.stoneLen ?? d('stoneLen');
  p.height = W.height ?? d('height'); p.thickness = base; p.batter = clamp(1 - top / base, 0, 0.5); p.stoneSize = 1; p.colorStone = W.stone ?? d('stone');
  p.coping = (W.turf ?? 0) > 0.5 && !(W.coping > 0) ? 'turf' : W.coping === 2 ? 'flat' : W.coping === 1 || W.coping === undefined ? 'on-edge' : 'none';
  p.through = (W.through ?? d('through')) > 0 ? +(len / clamp(W.through ?? d('through'), 0.02, 0.5)).toFixed(2) : 0;
  p.reach = W.lod ?? d('lod');
  for (const [k, v] of Object.entries(W)) {
    if (WALL_HAD.has(k) || k === 'lod' || k === 'coping') continue;
    if (v !== undefined && wallKnobs[k] && v !== d(k)) p[k] = v;
  }
  if (!('stone2' in p) && W.stone2 !== undefined) p.stone2 = W.stone2;
  p.age = 0.55; p.care = 0.6;
  // a preset that names its own wear keeps it; the rest come from age and care as every boundary's do
  return p;
}
const FROM_FENCE_KNOB = { spacing: 'postEvery', rails: 'rails', height: 'height', weather: null, wood: 'colorWood', stone: 'colorStone', lean: 'lean', lichen: 'lichen', slabThick: 'slabThick', paint: 'paint' };
function fromFence(kind, knobs, extra = {}) {
  const F = { ...fenceKindDefaults[kind], ...knobs }, p = { engine: 'lines', kind: 'fence', fenceKind: kind, ...extra };
  for (const [k, v] of Object.entries(F)) { const to = FROM_FENCE_KNOB[k]; if (to) p[to] = v; }
  if (F.weather !== undefined) p.age = clamp((F.weather - 0.2) / 0.8, 0, 1); p.care = 0.6; return p;
}
function topFrom(top) {
  if (!top) return {};
  const T = INVERSE_TOP[top.kind === 'hedge' ? 'hedge' : top.kind] ?? 'none', K = top.knobs ?? {}, o = { top: T };
  if (T === 'hedge') { if (K.flower) o.flower = K.flower; if (K.leaf) o.colorLeaf = K.leaf; if (K.leaf2) o.leaf2 = K.leaf2; if (K.flowers !== undefined) o.flowers = K.flowers; }
  else if (K.wood) o.colorWood = K.wood;
  return o;
}
/* every side style a lane can have along it, by id: the 24 wall styles, the 5 stone kinds, the fences and the hedge; { type, kind, knobs, top? */
export const SIDE_STYLES = {};
for (const k of WALL_KINDS) SIDE_STYLES['kind-' + k] = { type: 'wall', kind: k, knobs: {}, name: k[0].toUpperCase() + k.slice(1) + ' stone wall' };
for (const [id, p] of Object.entries(wallPresets)) SIDE_STYLES[id] = { type: p.type, kind: p.kind, knobs: p.knobs ?? {}, top: p.top, name: p.name, country: p.country, desc: p.desc };
for (const k of FENCE_KINDS) SIDE_STYLES['fence-' + k] = k === 'hedge' ? { type: 'hedge', kind: 'hedge', knobs: {}, name: 'Hedge' } : { type: 'fence', kind: k, knobs: {}, name: k[0].toUpperCase() + k.slice(1) + ' fence' };
/** a side that a lane or path preset names (a style id, or { type, kind, knobs } of its own): its id in SIDE_STYLES, adding the preset's own as `<owner>-side` */
function sideId(spec, owner) {
  if (!spec || spec === 'none' || spec.type === 'none') return 'none';
  if (typeof spec === 'string') return SIDE_STYLES[spec] ? spec : 'none';
  const id = owner + '-side'; SIDE_STYLES[id] = { type: spec.type, kind: spec.kind ?? (spec.type === 'hedge' ? 'hedge' : 'drystone'), knobs: spec.knobs ?? {}, top: spec.top, name: owner + ' side' }; return id;
}
/** a boundary params object for a side style id */
export function boundaryPreset(id) {
  const s = SIDE_STYLES[id]; if (!s) throw new Error('no side style ' + id);
  if (s.type === 'wall') return { ...fromWall(s.kind, s.knobs, topFrom(s.top)) };
  if (s.type === 'hedge') { const h = { ...fenceKindDefaults.hedge, ...s.knobs }; return { engine: 'lines', kind: 'hedge', height: h.height, thickness: h.width, trim: clamp((1 - h.ragged) / 0.85, 0, 1), treeEvery: h.trees > 0 ? +(25 / h.trees).toFixed(1) : 0, age: 0.55, care: 0.6 }; }
  return fromFence(s.kind, s.knobs);
}
/* name -> params (the names say the place, as the street kit's do) */
export function boundaryStylePresets() {
  const out = {};
  for (const [id, p] of Object.entries(wallPresets)) { const params = boundaryPreset(id); params.route = [[-5, 0], [5, 0]]; params.seed = 1 + (Object.keys(out).length % 40); out[`${p.type === 'fence' ? 'fence' : 'wall'}, ${p.name} (${p.country})`] = params; }
  for (const [k, n] of [['boulder', 'boulder field wall'], ['rubble', 'rubble wall'], ['pearl', 'pearl wall (Onyro)']]) { const params = boundaryPreset('kind-' + k); params.route = [[-5, 0], [5, 0]]; out['wall, ' + n] = params; }
  for (const k of ['postrail', 'barbed', 'picket', 'wattle']) { const params = boundaryPreset('fence-' + k); params.route = [[-6, 0], [6, 0]]; out['fence, ' + k.replace('postrail', 'post and rail') + ' (lanes engine)'] = params; }
  const hedge = boundaryPreset('fence-hedge'); hedge.route = [[-7, 0], [7, 0]]; out['hedge, laid hedge with trees (lanes engine)'] = hedge;
  return out;
}

// ---------------------------------------------------------------- the lane family
export const vergeName = (k) => (k.startsWith('verge') ? k : 'verge' + k[0].toUpperCase() + k.slice(1));
export const LANE_SIDES = () => ['none', ...Object.keys(SIDE_STYLES)];
/** the knobs of furniture-lane: the engine's 50 lane knobs, the 15 verge knobs under verge*, and what the item adds (the route, the kind of surface, what lines it, gates, a grid, a ford, laid on the ground) */
export function laneExtras(num, int, en) {
  const out = {
    kind: { type: 'string', enum: [...LANE_KINDS], default: 'tarmac', group: 'surface', tier: 'essential', plain: 'what the road is made of', words: ['tarmac lane', 'gravel road', 'dirt track', 'cobbled street', 'grass field track', 'pearl path'], applies: 'rebuild', desc: 'the surface: tarmac, gravel, dirt, cobbles, a grass field track, or the Onyro pearl path', vary: 0 },
    sides: { type: 'string', enum: LANE_SIDES(), default: 'none', group: 'sides', tier: 'essential', plain: 'what lines both sides of the lane', words: ['dry stone walls either side', 'a hedged lane', 'a fenced lane', 'walls along the lane', 'open lane'], applies: 'rebuild', desc: 'what stands along both sides: a wall style (24 countries and 5 stone kinds), a hedge, a fence or nothing', vary: 0 },
    gates: int(0, 0, 3, 'gates in the side walls along the lane (a field gate and the track beyond are drawn by a field system, not here)', { vary: 0, tier: 'more', plain: 'field gates along the lane', words: ['a field gate', 'gateways in the walls'], applies: 'rebuild', group: 'sides' }),
    stiles: int(0, 0, 3, 'step stiles over the side walls', { vary: 0, tier: 'more', plain: 'step stiles over the wall', words: ['a stile', 'a footpath crossing'], applies: 'rebuild', group: 'sides' }),
    grid: int(0, 0, 2, 'cattle grids across the lane', { vary: 0, tier: 'more', plain: 'cattle grids', words: ['a cattle grid', 'a grid where the moor begins'], applies: 'rebuild', group: 'features' }),
    ford: int(0, 0, 2, 'fords where a stream crosses the lane', { vary: 0, tier: 'more', plain: 'a ford across the lane', words: ['a ford', 'a stream across the road'], applies: 'rebuild', group: 'features' }),
    laid: int(1, 0, 1, '1: laid on the land as it is (no cut and no banks, for the Builder\'s ground); 0: the lane cuts its own banks into the land (a host that sinks its terrain under it)', { vary: 0, tier: 'expert', plain: 'laid on the ground or cut into it', words: ['sunk into the land', 'cut banks'], applies: 'rebuild', group: 'engine' }),
    verges: int(1, 0, 1, 'long grass, nettles and cow parsley along both edges and the foot of the walls', { vary: 0, tier: 'essential', plain: 'grass and nettles along the edges', words: ['overgrown verges', 'a clean edge', 'grass beside the road'], applies: 'rebuild', group: 'verge' }),
  };
  for (const [k, d] of Object.entries(LANES_SCHEMA.lane)) {
    if (k === 'verge') { out.verge = fix(k, d); continue; }
    out[k] = fix(k, d, k === 'seed' || k === 'tracks' ? { vary: 0 } : {});
  }
  for (const [k, d] of Object.entries(LANES_SCHEMA.verge)) out[vergeName(k)] = fix(k, d, { group: 'verge' });
  return out;
}
export function laneKnobsOf(P) { const k = {}; for (const key of Object.keys(laneKnobs)) if (key in P) k[key] = P[key]; return k; }
export function vergeKnobsOf(P) { const k = {}; for (const key of Object.keys(vergeKnobs)) if (vergeName(key) in P) k[key] = P[vergeName(key)]; return k; }

function fromLane(id, pr, owner) {
  const lane = pr.lane ?? {}, kind = lane.kind ?? 'tarmac', p = { kind, route: [[-10, 0], [10, 0]], sides: sideId(pr.laneSides ?? pr.sides, owner), grid: pr.grid ? 1 : 0, ford: pr.ford ? 1 : 0 };
  for (const [k, v] of Object.entries(lane.knobs ?? {})) if (k in laneKnobs) p[k] = v;
  for (const [k, v] of Object.entries(kindDefaults[kind] ?? {})) if (!(k in p) && v !== laneKnobs[k]?.default) p[k] = v;
  for (const [k, v] of Object.entries(pr.verge ?? {})) if (k in vergeKnobs) p[vergeName(k)] = v;
  return p;
}
/* the 7 scenes (a place) and the 20 paths; the name says the place or the way */
export function lanePresets() {
  const out = {};
  for (const [id, pr] of Object.entries(laneScenes)) out[`lane, ${pr.name}`] = { ...fromLane(id, pr, 'lane-' + id), seed: 1 };
  for (const [id, pr] of Object.entries(pathPresets)) out[`path, ${pr.name}`] = { ...fromLane(id, pr, 'path-' + id), seed: 1 };
  // three the planner asks for by name: a cattle grid, a cobbled street, a track with puddles in the ruts
  out['lane, cattle grid where the moor begins (Dales lane)'] = { ...out['lane, Yorkshire Dales walls'], grid: 1, gates: 1, seed: 2 };
  out['lane, cobbled street'] = { ...out['lane, Cotswold lane'], kind: 'cobble', width: 3.6, sides: 'none', grain: 0.5, crownGrass: 0.1, potholes: 0, seed: 3 };
  out['path, muddy track with puddles in the ruts'] = { ...out['path, Rutted mud track'], puddles: 0.95, wetness: 0.45, rutDepth: 0.12, seed: 4 };
  return out;
}
/** the lane scenes' own words: what lines the fields, the ground and the sky of each (a field system draws them: fieldLines.js) */
export const LANE_SCENES = laneScenes;
// made once at load, so every side id a preset names is in the sides list of the lane family before its schema is built
export const LANE_PRESETS = lanePresets();
export { autoName, wallPresets, pathPresets, laneScenes };
