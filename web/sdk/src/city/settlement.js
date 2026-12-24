// settlement.js: ONE SETTLEMENT SYSTEM FOR VILLAGES, TOWNS AND CITIES, the same framework as the forests (sdk/src/recipes/carpet-layers.js planLayers, FOREST_PRESETS). A settlement is an AREA (disc, hill, mask, rect, endless) holding LAYERS, each a mix of members with ratios, planned top down: streets the layout: single street, green cluster, hillside terraces (hillside.js), crossroads, grid, organic old town, or a district's own plan (district.js generators) buildings members { style, type, ratio, levels?, growth?: [g0, g1], zone?: 'core' | 'edge', knobs? } of the building engine's style packs and types (the 316 building presets are style x type) hero one landmark on the square or the hilltop: temple, pagoda, shrine, church, campanile, castle, cathedral, mosque, windmill, town hall, skyscraper details members { kind, preset, at: 'street' | 'plot' | 'door' | 'square' | 'ring', every?, ratio?, count? }: walls, fences, hedges, gardens, lamps, lanterns, benches, wells, planters, bollards greenery forest carpet layers (planLayers, a FOREST_PRESETS id or layers) with where: 'around' | 'gardens' | 'everywhere'; buildings and streets clear them (an occupancy mask, as forest clearings do) const plan = await planSettlement({ preset: 'settlement-english-village', area: { kind: 'disc', cx, cz, r }, heightAt, knobs: { growth: 0.2, density: 12 }, seed, scene, tag }) plan.footprints [{ polygon, style, type, levels, use, from, knobs }] plan.streets [{ line, width, kind }] plan.plots [{ id, x, z, w, d, yaw, member, from, hillGrade, hillFacing }] plan.hero { type, style, x, z, yaw, w, d, from } | null plan.details [{ kind, preset, x, y, z, yaw, line?, from }] plan.gardens [polygon] plan.parks [polygon] plan.greenery planLayers' result (trees, layers, groundDensity) over masks that keep out of every footprint, street and the hero's forecourt plan.stats { plots, buildings, hectares, density, levels, byMember, details, trees, estimate: { instances, trianglesNear, trianglesFar, trianglesAtMiddle (a camera in the middle: o.land (dry(x, z) in the plan's frame with dry.water, or { level, margin, maxSlope, wet, fit }; land-dry.js) keeps every building, street, detail and tree off the water and off cliffs and fits a disc to the land that runs from its middle; o.space (footprint specs; settle-room.js turns an earlier settlement's lots and a placed object into them) are made room for by the lots (the relax) and the hero. knob land: 'dry' | 'anywhere'. plan.land { dropped, reach, radius, fitted } and plan.heroSpot.dropped say what the rules did. const S = await createSettlement(env, {...the same, lodNear, lodFar }) draws the buildings and streets through the district engine (building-district.js createTown: merged cells, three levels of detail, far cells as simple massing); S.plan, S.group, S.update(camera, now), S.set(k), S.dispose() KNOBS (SETTLEMENT_SCHEMA): size (the area's radius, m), density (plots per hectare), growth (village -> town -> city: layout, street widths, members and heights together), spread (compact terraces with party walls -> scattered houses with gardens and farm tracks), age and wear (the shared Age and Wear layer: setTownWear and each building's care), hero (auto, none, or which), greenery, details, layout, seed. Every plot and building is recorded in the build ledger (sdk/src/lens/ledger.js) with `from` when o.scene is given. Pure JS: no three.js until createSettlement.
import { areaOf, planLayers, FOREST_PRESETS, mixFromWords } from '../recipes/carpet-layers.js';
import { hillsideLots, hillOfGround } from './hillside.js';
import { roadIndex } from './road-clear.js';
import { mulberry32, noise2e as noise2eS } from '../attrs/noise.js';
import { dryLand, landReach } from './land-dry.js';   /* no building in the water or on a cliff (o.land) */
import { bestSpot, relaxRects, RELAX_KNOBS, footprint as spaceFootprint, WEIGHTS as SPACE_W } from '../recipes/space.js';   /* the hero's spot and plots making room */
import { rngFor } from '../lens/util.js';   /* lens/settlement.js moved in below; the photo route's village generator settle() lives here now */
import { arrange, terrainOf, pickW } from '../lens/arrange.js';
import { HOUSE_FITTINGS } from './styles/house-dials.js';
import { districtOf, applyDistrictSpec, restyleMembers, streetStyleOf } from './district-data.js';   /* a settlement's own choices as data (the District playground) */

const TAU = Math.PI * 2;
function mulberry(a) { return mulberry32(a); }
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hash2 = (x, z, s) => { const h = Math.sin(x * 127.1 + z * 311.7 + s * 74.7) * 43758.5453; return h - Math.floor(h); };
const vnoise = (x, z, sc, s) => noise2eS(x / sc, z / sc, hash2, s);
const area2 = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const r2 = (v) => Math.round(v * 100) / 100;
const range = (rnd, r) => (Array.isArray(r) ? r[0] + (r[1] - r[0]) * rnd() : r);

/** the layouts (auto = the preset's own, moved on by growth) */
export const LAYOUTS = ['auto', 'street', 'cluster', 'terraces', 'crossroads', 'grid', 'organic', 'district'];
/** the heroes: a landmark type of the building engine, its style (null: the settlement's main style when its pack has the type) and a footprint when the type has none */
export const HEROES = {
  temple: { type: 'temple', style: 'temple', w: 18, d: 24, label: 'Temple' }, pagoda: { type: 'tower', style: 'pagoda', w: 10, d: 10, label: 'Pagoda' }, shrine: { type: 'temple', style: 'shrine', w: 12, d: 16, label: 'Shrine' },
  church: { type: 'church', style: null, w: 12, d: 24, label: 'Church' }, campanile: { type: 'tower', style: null, w: 7, d: 7, label: 'Campanile' }, castle: { type: 'castle', style: 'medieval', w: 42, d: 36, label: 'Castle' },
  cathedral: { type: 'cathedral', style: 'gothic', w: 30, d: 62, label: 'Cathedral' }, mosque: { type: 'ottomanmosque', style: 'ottoman', w: 36, d: 36, label: 'Mosque' }, windmill: { type: 'windmill', style: 'dutch', w: 9, d: 9, label: 'Windmill' },
  townhall: { type: 'civic', style: null, w: 22, d: 16, label: 'Town hall' }, skyscraper: { type: 'supertall', style: 'corporate', w: 36, d: 36, label: 'Skyscraper' },
};
const HERO_FALLBACK = { church: 'english', campanile: 'tuscan', townhall: 'georgian' };
/** a footprint's size by type (m), when a member gives none */
const SIZE_BY_TYPE = { house: [[7, 11], [6, 9]], terrace: [[5, 7], [8, 11]], shop: [[6, 9], [9, 13]], apartment: [[16, 26], [12, 16]], barn: [[10, 16], [7, 10]], civic: [[16, 24], [14, 20]],
  warehouse: [[16, 26], [12, 18]], church: [[10, 14], [20, 28]], temple: [[12, 18], [16, 24]], tower: [[6, 8], [6, 8]], hkestate: [[26, 34], [20, 26]], kiosk: [[3, 4], [3, 4]], market: [[14, 20], [10, 14]] };
const TOWER_TYPES = /tower|supertall|spire|megablock|estate/;
const PAVEMENT = { boulevard: 5.5, main: 2.8, high: 3, residential: 1.8 };
const STREET_W = { lane: 4, alley: 3, residential: 6.5, high: 8, main: 10, boulevard: 18, stairs: 2.2 };

/** THE SETTLEMENT KNOBS (the shared knob shape: type, default, min, max, step, unit, desc, group, tier, words; a null default = the preset's own) */
/* speed switches for A/B checks on one page: memoDry memoises the land test the greenery masks read per tuft */
export const SETTLE_FAST = { memoDry: true };
export const SETTLEMENT_SCHEMA = {
  preset: { type: 'string', default: 'settlement-english-village', desc: 'which settlement: a Japanese village, an English village, a Tuscan hill town, a market town, a modern city, or one of the 41 district towns', group: 'Settlement', tier: 'essential', words: ['village', 'town', 'city', 'settlement'] },
  size: { type: 'number', default: null, min: 30, max: 3000, step: 5, unit: 'm', label: 'Size', desc: 'the radius of the ground the settlement covers', plain: 'how much ground it covers', group: 'Settlement', tier: 'essential', words: ['small', 'large', 'sprawling', 'tiny hamlet'] },
  density: { type: 'number', default: null, min: 1, max: 120, step: 1, unit: 'plots/ha', label: 'Density', desc: 'plots per hectare: a hamlet is 3 to 8, a village 8 to 18, a town 20 to 40, a city core 40 and up', plain: 'how closely the houses stand', group: 'Settlement', tier: 'essential', words: ['dense', 'sparse', 'packed', 'few houses'] },
  growth: { type: 'number', default: null, min: 0, max: 1, step: 0.01, label: 'Growth', desc: 'village (0) to town (0.5) to city (1): one slider for the layout, the street widths, the members and the buildings’ height together', plain: 'village, town or city', group: 'Settlement', tier: 'essential', words: ['village', 'town', 'city', 'grown', 'hamlet', 'metropolis'] },
  spread: { type: 'number', default: null, min: 0, max: 1, step: 0.01, label: 'Spread', desc: 'compact (terraces sharing party walls round a tight core) to scattered (detached houses in gardens, farms out on tracks)', plain: 'huddled together or spread out', group: 'Settlement', tier: 'essential', words: ['compact', 'huddled', 'scattered', 'spread out', 'farms'] },
  age: { type: 'number', default: null, min: 0, max: 1, step: 0.01, label: 'Age', desc: 'how old the place is (the shared Age and Wear layer)', plain: 'new or ancient', group: 'Age and wear', tier: 'essential', words: ['old', 'ancient', 'new', 'historic'] },
  wear: { type: 'number', default: null, min: 0, max: 1, step: 0.01, label: 'Wear', desc: 'how little it is cared for: stains, moss, cracks, sag (care = 1 - wear)', plain: 'kept or neglected', group: 'Age and wear', tier: 'essential', words: ['worn', 'neglected', 'tidy', 'well kept', 'ruined'] },
  hero: { type: 'string', default: 'auto', enum: ['auto', 'none', ...Object.keys(HEROES)], label: 'Hero', desc: 'the landmark on the square or the hilltop (auto: the preset’s own)', plain: 'its landmark', group: 'Settlement', tier: 'essential', words: ['church', 'temple', 'pagoda', 'castle', 'cathedral', 'skyscraper', 'landmark'] },
  layout: { type: 'string', default: 'auto', enum: LAYOUTS, label: 'Layout', desc: 'how the streets run: one street, a green with houses round it, terraces on a hillside, a crossroads, a grid, an organic old town, or a district’s own plan', group: 'Settlement', tier: 'more', words: ['street village', 'village green', 'terraces', 'crossroads', 'grid', 'old town'] },
  /* lot sizes, the fall-off from the centre and the gardens */
  lotVary: { type: 'number', default: 0, min: 0, max: 1, step: 0.01, label: 'Lot variety', desc: 'how much the lots differ in size (a seeded spread, drifting from block to block, so no grid regularity)', plain: 'big and small plots mixed', group: 'Settlement', tier: 'more', words: ['varied lots', 'irregular plots', 'mixed plot sizes'] },
  falloff: { type: 'number', default: 0, min: 0, max: 1, step: 0.01, label: 'Fall-off', desc: 'a busy centre thinning to spread-out suburbs: lots grow, gaps open and buildings get lower with the distance from the middle', plain: 'dense centre, loose suburbs', group: 'Settlement', tier: 'more', words: ['suburbs', 'sprawl', 'spreads out', 'thins out', 'busy centre'] },
  gardens: { type: 'number', default: 0, min: 0, max: 1, step: 0.01, label: 'Gardens', desc: 'every lot unbuilt ground becomes a garden: lawn carpet, hedges along the lot edges, a few garden trees and flower beds, in the instanced budget', plain: 'gardens in the gaps', group: 'Layers', tier: 'more', words: ['gardens', 'lawns', 'hedges', 'back gardens', 'green gaps'] },
  openSpace: { type: 'number', default: 0, min: 0, max: 1, step: 0.01, label: 'Open space', desc: 'town squares, parks (paths, lawn, trees, benches, a pond), pocket gardens, roundabouts at the main junctions and shop parades on the centre and high streets, seeded and varied', plain: 'squares, parks and roundabouts', group: 'Layers', tier: 'more', words: ['park', 'square', 'roundabout', 'plaza', 'shop parade', 'pocket garden'] },
  variants: { type: 'integer', default: 1, min: 1, max: 24, step: 1, label: 'Variations', desc: 'how many saved variations of each building recipe the lots draw from (1: the recipe alone); one per lot by the seed, never the same one side by side on a street', plain: 'variations per building', group: 'Settlement', tier: 'more', words: ['variations', 'variety of buildings'] },
  gardenCap: { type: 'integer', default: 30000, min: 0, max: 200000, step: 500, label: 'Garden plants cap', desc: 'most garden trees and hedge plants a plan may place (nearest the middle first)', group: 'Layers', tier: 'expert', words: ['budget'] },
  greenery: { type: 'number', default: 1, min: 0, max: 2, step: 0.05, label: 'Greenery', desc: 'how much of the preset’s trees, gardens and ground cover', group: 'Layers', tier: 'more', words: ['leafy', 'green', 'bare', 'trees'] },
  details: { type: 'number', default: 1, min: 0, max: 2, step: 0.05, label: 'Details', desc: 'how many walls, fences, lamps, benches, wells and planters', group: 'Layers', tier: 'more', words: ['street furniture', 'walls', 'fences', 'lamps', 'benches'] },
  land: { type: 'string', default: 'dry', enum: ['dry', 'anywhere'], label: 'Ground', desc: 'dry: stay on the land, no building in the sea, a lake or a river or on a cliff, and the town fits its island; anywhere: plan over water too', plain: 'stay on dry land', group: 'Settlement', tier: 'more', words: ['on the island', 'on the land', 'over water', 'on stilts'] },
  seed: { type: 'integer', default: 1, min: 1, max: 9999, label: 'Seed', desc: 'another settlement of the same kind', group: 'Settlement', tier: 'essential', words: ['another', 'variation'] },
  lodNear: { type: 'number', default: null, min: 20, max: 250, unit: 'm', desc: 'full detail within this distance (null: by growth)', group: 'Detail', tier: 'expert', words: ['detail distance'] },
  lodFar: { type: 'number', default: null, min: 60, max: 1500, unit: 'm', desc: 'simple massing beyond this distance (null: by growth)', group: 'Detail', tier: 'expert', words: ['far', 'massing'] },
  ...RELAX_KNOBS,   /* the local relax knobs (how far houses move, the tightest gap, turn to fit) for a heavier thing dropped in the town */
};
export const SETTLEMENT_KEYS = Object.keys(SETTLEMENT_SCHEMA);
/** village, town or city by growth (Add's tag) */
export const growthKind = (g) => (g < 0.34 ? 'village' : g < 0.67 ? 'town' : 'city');

// ---------------------------------------------------------------------------------------------------------------------
// PRESETS
// ---------------------------------------------------------------------------------------------------------------------
const FURN = (s) => 'preset-furniture-' + s;
const gr = (forest, where = 'around', density = 1) => ({ forest, where, density });
/** THE SETTLEMENT PRESETS: each a stack of layers (buildings, hero, details, greenery) and its knobs; words are what the planner and Add hear */
export const SETTLEMENT_PRESETS = [
  { id: 'settlement-japanese-village', name: 'Japanese village', kind: 'village', region: 'japan', words: ['japanese village', 'japanese hill village', 'mountain village japan', 'satoyama', 'minka village'],
    layout: 'terraces', size: 120, density: 12, growth: 0.12, spread: 0.45, age: 0.55, wear: 0.35, hero: 'pagoda', climate: 'humid', streetStyle: { surface: { lane: 'flagstones' }, lamps: 'bracket', poles: true },
    swatch: ['#3b3a36', '#6b5a48', '#d9c7b0', '#f2d4dc'], sky: ['#b8cfe0', '#eef2f4'],
    layers: [
      { role: 'buildings', mix: [{ style: 'minka', type: 'house', ratio: 4 }, { style: 'machiya', type: 'house', ratio: 1.5, zone: 'core' }, { style: 'minka', type: 'barn', ratio: 0.8, zone: 'edge' }, { style: 'shrine', type: 'temple', ratio: 0.15, w: [7, 9], d: [9, 12] }] },
      { role: 'details', mix: [{ kind: 'fence', preset: FURN('boundary-fence-wattle-lanes-engine-'), at: 'plot', ratio: 0.35 }, { kind: 'wall', preset: FURN('boundary-wall-japanese-ishigaki-japan-'), at: 'plot', ratio: 0.3 },
        { kind: 'well', preset: FURN('well-a-stone-well-with-a-gable-roof-and-a-winch'), at: 'square', count: 1 }, { kind: 'bench', preset: FURN('seat-old-wooden-bench'), at: 'square', count: 2 },
        { kind: 'lantern', preset: null, need: 'a stone tōrō lantern (street-kit)', at: 'street', every: 26 }] },
      { role: 'greenery', layers: [gr('forest-cherry', 'around', 0.8), { role: 'canopy', mix: 'cherry with some maple', density: 0.35, where: 'gardens' }, gr('forest-pine-spruce', 'around', 0.35)] },
    ] },
  { id: 'settlement-english-village', name: 'English countryside village', kind: 'village', region: 'england', words: ['english village', 'english countryside village', 'cotswold village', 'village green', 'country village'],
    layout: 'cluster', size: 140, density: 9, growth: 0.15, spread: 0.55, age: 0.6, wear: 0.3, hero: 'church', climate: 'humid', streetStyle: { surface: { lane: 'setts', residential: 'asphalt' }, lamps: 'bracket' },
    swatch: ['#4a5a2e', '#8a7a58', '#d8c59a', '#eef0d8'], sky: ['#a9c3dc', '#eef1f4'],
    layers: [
      { role: 'buildings', mix: [{ style: 'english', type: 'house', ratio: 4 }, { style: 'english', type: 'terrace', ratio: 1.5, zone: 'core' }, { style: 'georgian', type: 'terrace', ratio: 0.6, zone: 'core' }, { style: 'english', type: 'shop', ratio: 0.4, zone: 'core' }, { style: 'english', type: 'barn', ratio: 0.7, zone: 'edge' }] },
      { role: 'details', mix: [{ kind: 'wall', preset: FURN('boundary-wall-cotswold-limestone-england-'), at: 'plot', ratio: 0.45 }, { kind: 'fence', preset: FURN('boundary-fence-picket-lanes-engine-'), at: 'plot', ratio: 0.25 },
        { kind: 'hedge', preset: FURN('boundary-hedgerow-hawthorn-with-standards'), at: 'plot', ratio: 0.2 }, { kind: 'bench', preset: FURN('seat-park-bench-cast-iron'), at: 'square', count: 3 },
        { kind: 'well', preset: FURN('well-a-brick-well-with-a-gable-roof'), at: 'square', count: 1 }, { kind: 'lamp', preset: FURN('lamp-street-lamp-swan-neck'), at: 'street', every: 34 }] },
      { role: 'greenery', layers: [gr('forest-oak', 'around', 0.7), { role: 'canopy', mix: 'oak with some ash', density: 0.12, where: 'everywhere' }, { role: 'understorey', mix: 'hawthorn', density: 0.2, where: 'gardens' }, { role: 'ground', mix: 'grass with some daisy', density: 1, where: 'everywhere' }] },
    ] },
  { id: 'settlement-tuscan-hill-town', name: 'Tuscan hill town', kind: 'town', region: 'italy', words: ['tuscan hill town', 'italian hill town', 'hilltop town', 'borgo', 'medieval hill town italy'],
    layout: 'organic', size: 150, density: 26, growth: 0.45, spread: 0.12, age: 0.75, wear: 0.4, hero: 'campanile', climate: 'temperate', streetStyle: { surface: { lane: 'setts' }, lamps: 'bracket' }, area: 'hill',
    swatch: ['#8a6a48', '#c49a6c', '#e6cfa6', '#f4ead6'], sky: ['#9cc0e0', '#f0e8d8'],
    layers: [
      { role: 'buildings', mix: [{ style: 'tuscan', type: 'terrace', ratio: 4 }, { style: 'tuscan', type: 'house', ratio: 2, zone: 'edge' }, { style: 'tuscan', type: 'shop', ratio: 0.8, zone: 'core' }, { style: 'tuscan', type: 'tower', ratio: 0.12, zone: 'core' }, { style: 'tuscan', type: 'church', ratio: 0.08 }] },
      { role: 'details', mix: [{ kind: 'wall', preset: FURN('boundary-wall-muretto-a-secco-italy-'), at: 'plot', ratio: 0.3 }, { kind: 'planter', preset: FURN('planter-terracotta-urn-olive-tree'), at: 'door', ratio: 0.2 },
        { kind: 'well', preset: FURN('well-village-well-old-dry-stone-head-open'), at: 'square', count: 1 }, { kind: 'bench', preset: FURN('seat-old-wooden-bench'), at: 'square', count: 2 }, { kind: 'lamp', preset: FURN('lamp-wall-lantern-black-iron'), at: 'street', every: 22 },
        { kind: 'citywall', at: 'ring', ratio: 0.6 }] },
      { role: 'greenery', layers: [gr('forest-mediterranean', 'around', 0.8), { role: 'canopy', mix: 'cypress with some olive', density: 0.15, where: 'gardens' }] },
    ] },
  { id: 'settlement-cycladic-village', name: 'Cycladic village', kind: 'village', region: 'greece', words: ['cycladic village', 'greek island village', 'santorini village', 'mykonos village', 'whitewashed village'],
    layout: 'organic', size: 110, density: 30, growth: 0.25, spread: 0.08, age: 0.45, wear: 0.25, hero: 'church', climate: 'coastal', streetStyle: { surface: { lane: 'cycladic' }, lamps: 'bracket' },
    swatch: ['#2f6fa8', '#f4f4ef', '#d9d2c4', '#8fb8d8'], sky: ['#7fb2e0', '#e8f2f8'],
    layers: [
      { role: 'buildings', mix: [{ style: 'cycladic', type: 'house', ratio: 5 }, { style: 'cycladic', type: 'shop', ratio: 0.6, zone: 'core' }, { style: 'cycladic', type: 'church', ratio: 0.12, w: [6, 8], d: [9, 12] }, { style: 'cycladic', type: 'windmill', ratio: 0.08, zone: 'edge', w: [8, 9], d: [8, 9] }] },
      { role: 'details', mix: [{ kind: 'wall', preset: FURN('boundary-wall-greek-cycladic-wall-greece-'), at: 'plot', ratio: 0.5 }, { kind: 'planter', preset: FURN('planter-whitewashed-pot-olive-tree'), at: 'door', ratio: 0.3 },
        { kind: 'well', preset: FURN('well-a-whitewashed-well-cycladic-head'), at: 'square', count: 1 }, { kind: 'lamp', preset: FURN('lamp-wall-lantern-cycladic-white'), at: 'street', every: 18 }] },
      { role: 'greenery', layers: [{ role: 'canopy', mix: 'olive', density: 0.12, where: 'around' }, { role: 'understorey', mix: 'lentisk', density: 0.25, where: 'around' }] },
    ] },
  { id: 'settlement-market-town', name: 'Market town', kind: 'town', region: 'europe', words: ['market town', 'old market town', 'country town', 'town with a market square', 'half-timbered town'],
    layout: 'crossroads', size: 220, density: 24, growth: 0.5, spread: 0.2, age: 0.6, wear: 0.3, hero: 'townhall', climate: 'temperate', streetStyle: { surface: { high: 'setts', residential: 'asphalt', lane: 'setts' }, lamps: 'bracket', bollards: true },
    swatch: ['#5a4a3a', '#a07850', '#e0cfa8', '#f2ead8'], sky: ['#a6c2dc', '#eef0f2'],
    layers: [
      { role: 'buildings', mix: [{ style: 'fachwerk', type: 'terrace', ratio: 3, zone: 'core' }, { style: 'fachwerk', type: 'shop', ratio: 1.5, zone: 'core' }, { style: 'english', type: 'house', ratio: 2, zone: 'edge' }, { style: 'georgian', type: 'terrace', ratio: 1 }, { style: 'fachwerk', type: 'barn', ratio: 0.4, zone: 'edge' }, { style: 'medieval', type: 'markethall', ratio: 0.05, zone: 'core', w: [14, 18], d: [9, 12] }] },
      { role: 'hero', church: true },
      { role: 'details', mix: [{ kind: 'bollard', preset: FURN('street-bollard-granite-guard-stone'), at: 'street', every: 16, kinds: ['high'] }, { kind: 'lamp', preset: FURN('lamp-street-lamp-double-lantern'), at: 'street', every: 28 },
        { kind: 'bench', preset: FURN('seat-park-bench-cast-iron'), at: 'square', count: 4 }, { kind: 'well', preset: FURN('well-a-stone-well-with-a-gable-roof-and-a-winch'), at: 'square', count: 1 },
        { kind: 'planter', preset: FURN('planter-terracotta-pot-geraniums'), at: 'door', ratio: 0.15 }, { kind: 'fence', preset: FURN('boundary-fence-picket-lanes-engine-'), at: 'plot', ratio: 0.2 }] },
      { role: 'greenery', layers: [gr('forest-mixed-broadleaf', 'around', 0.6), { role: 'canopy', mix: 'linden with some maple', density: 0.12, where: 'gardens' }, { role: 'ground', mix: 'grass', density: 1, where: 'everywhere' }] },
    ] },
  { id: 'settlement-modern-city', name: 'Modern city', kind: 'city', region: 'global', words: ['modern city', 'city centre', 'downtown', 'skyscrapers', 'business district', 'metropolis'],
    layout: 'grid', size: 420, density: 10, growth: 0.9, spread: 0.15, age: 0.2, wear: 0.2, hero: 'skyscraper', climate: 'temperate', streetStyle: { surface: { boulevard: 'asphalt', main: 'asphalt' } },
    swatch: ['#2c3440', '#6a7a8c', '#b8c4d0', '#e8eef4'], sky: ['#9fbfdc', '#e6eef6'],
    layers: [
      { role: 'buildings', mix: [{ style: 'corporate', type: 'glasstower', ratio: 2, zone: 'core', growth: [0.6, 1] }, { style: 'corporate', type: 'diagridtower', ratio: 0.6, zone: 'core', growth: [0.75, 1] }, { style: 'corporate', type: 'twisttower', ratio: 0.3, zone: 'core', growth: [0.85, 1] },
        { style: 'office', type: 'apartment', ratio: 3 }, { style: 'artdeco', type: 'apartment', ratio: 1.2 }, { style: 'panel', type: 'apartment', ratio: 1, zone: 'edge' }, { style: 'office', type: 'shop', ratio: 0.8 }, { style: 'japan-modern', type: 'house', ratio: 2, zone: 'edge', growth: [0, 0.55] }] },
      { role: 'details', mix: [{ kind: 'lamp', preset: FURN('lamp-street-lamp-globe-on-a-post'), at: 'street', every: 30 }, { kind: 'bollard', preset: FURN('street-bollard-steel-with-bands'), at: 'street', every: 20, kinds: ['main', 'boulevard'] },
        { kind: 'bench', preset: FURN('seat-concrete-bench-timber-seat'), at: 'square', count: 6 }, { kind: 'planter', preset: FURN('planter-concrete-bowl-lavender'), at: 'square', count: 6 }] },
      { role: 'greenery', layers: [{ role: 'canopy', mix: 'plane with some linden', density: 0.1, where: 'everywhere' }, gr('forest-mixed-broadleaf', 'around', 0.35)] },
    ] },
  { id: 'settlement-alpine-village', name: 'Alpine village', kind: 'village', region: 'alps', words: ['alpine village', 'swiss village', 'mountain village', 'tyrol village', 'chalet village'],
    layout: 'street', size: 150, density: 7, growth: 0.12, spread: 0.6, age: 0.5, wear: 0.3, hero: 'church', climate: 'cold', streetStyle: { surface: { residential: 'asphalt', lane: 'earth' }, lamps: 'bracket' },
    swatch: ['#3a4a3a', '#7a5a3a', '#e8e0d0', '#f6f8fa'], sky: ['#9cc4e8', '#f0f4f8'],
    layers: [
      { role: 'buildings', mix: [{ style: 'alpine', type: 'house', ratio: 4 }, { style: 'alpine', type: 'barn', ratio: 1.5, zone: 'edge' }, { style: 'alpine', type: 'shop', ratio: 0.4, zone: 'core' }] },
      { role: 'details', mix: [{ kind: 'fence', preset: FURN('boundary-post-and-rail-fence-split-oak'), at: 'plot', ratio: 0.5 }, { kind: 'wall', preset: FURN('boundary-wall-swiss-alpine-wall-switzerland-'), at: 'plot', ratio: 0.15 },
        { kind: 'well', preset: FURN('well-a-stone-well-with-a-gable-roof-and-a-winch'), at: 'square', count: 1 }, { kind: 'bench', preset: FURN('seat-old-wooden-bench'), at: 'square', count: 2 }] },
      { role: 'greenery', layers: [gr('forest-pine-spruce', 'around', 0.9), { role: 'ground', mix: 'grass with some daisy', density: 1, where: 'everywhere' }] },
    ] },
  { id: 'settlement-castle-town', name: 'Castle town', kind: 'town', region: 'europe', words: ['castle town', 'walled town', 'town under a castle', 'medieval walled town', 'fortified town'],
    layout: 'organic', size: 200, density: 28, growth: 0.4, spread: 0.1, age: 0.85, wear: 0.45, hero: 'castle', climate: 'temperate', streetStyle: { surface: { lane: 'setts' }, lamps: 'bracket' }, area: 'hill',
    swatch: ['#4a4640', '#8a8070', '#cfc4b0', '#eee8dc'], sky: ['#a0b8d0', '#e8ecf0'],
    layers: [
      { role: 'buildings', mix: [{ style: 'medieval', type: 'house', ratio: 4 }, { style: 'fachwerk', type: 'terrace', ratio: 2, zone: 'core' }, { style: 'medieval', type: 'towerhouse', ratio: 0.2, zone: 'core', w: [7, 9], d: [7, 9] }, { style: 'medieval', type: 'romanesque', ratio: 0.05, w: [12, 14], d: [24, 30] }] },
      { role: 'details', mix: [{ kind: 'citywall', at: 'ring', ratio: 1 }, { kind: 'well', preset: FURN('well-a-stone-well-with-a-gable-roof-and-a-winch'), at: 'square', count: 1 }, { kind: 'bench', preset: FURN('seat-old-wooden-bench'), at: 'square', count: 2 }, { kind: 'lamp', preset: FURN('lamp-wall-lantern-black-iron'), at: 'street', every: 24 }] },
      { role: 'greenery', layers: [gr('forest-oak', 'around', 0.6)] },
    ] },
];

/** THE 41 DISTRICT TOWNS AS SETTLEMENTS: [name, kind, region, growth, greenery forest (or null), hero for other layouts]; layout 'district' draws the district's own plan (district.js), its members from its style mix */
const DISTRICT_ROWS = [
  ['Tuscan hill town', 'town', 'italy', 0.45, 'forest-mediterranean', 'campanile'], ['English high street', 'town', 'england', 0.5, 'forest-oak', 'church'], ['Kyoto backstreet', 'town', 'japan', 0.5, 'forest-cherry', 'pagoda'],
  ['Paris boulevard', 'city', 'france', 0.8, null, 'cathedral'], ['Dutch canal', 'town', 'netherlands', 0.55, null, 'church'], ['Cycladic village on a slope', 'village', 'greece', 0.25, null, 'church'],
  ['Moroccan medina', 'town', 'morocco', 0.5, null, 'mosque'], ['Amalfi cliff village', 'village', 'italy', 0.3, 'forest-mediterranean', 'church'], ['Jaipur bazaar', 'town', 'india', 0.55, null, 'temple'],
  ['Tokyo backstreet', 'city', 'japan', 0.7, null, 'shrine'], ['New England village green', 'village', 'usa', 0.2, 'forest-mixed-broadleaf', 'church'], ['Soviet microdistrict', 'city', 'russia', 0.8, 'forest-birch', 'none'],
  ['Djenné earthen quarter', 'town', 'west-africa', 0.4, null, 'mosque'], ['Frontier outpost (desert)', 'village', 'sci-fi', 0.2, null, 'none'], ['Cyberpunk street (night, rain)', 'city', 'sci-fi', 0.9, null, 'skyscraper'],
  ['Landing field', 'town', 'sci-fi', 0.5, null, 'none'], ['Arcology terrace garden', 'city', 'sci-fi', 0.9, null, 'none'], ['Dubai downtown (skyline)', 'city', 'gulf', 1, null, 'skyscraper'],
  ['Manhattan midtown', 'city', 'usa', 1, null, 'skyscraper'], ['Shanghai riverfront', 'city', 'china', 1, null, 'skyscraper'], ['Hong Kong harbour', 'city', 'china', 1, null, 'skyscraper'],
  ['Sci-fi megacity (night)', 'city', 'sci-fi', 1, null, 'none'], ['Garden city (utopia)', 'city', 'sci-fi', 0.75, 'forest-mixed-broadleaf', 'none'], ['Roman forum', 'city', 'ancient-rome', 0.7, 'forest-mediterranean', 'temple'],
  ['Greek acropolis and agora', 'town', 'ancient-greece', 0.55, 'forest-mediterranean', 'temple'], ['Egyptian Nile town', 'town', 'ancient-egypt', 0.45, null, 'temple'], ['Walled hill town with a castle', 'town', 'europe', 0.45, 'forest-oak', 'castle'],
  ['Star fort', 'town', 'europe', 0.4, 'forest-mixed-broadleaf', 'none'], ['Great Wall on the ridges', 'village', 'china', 0.1, 'forest-pine-spruce', 'none'], ['Rock-cut valley', 'town', 'jordan', 0.35, null, 'none'],
  ['Venice canals', 'city', 'italy', 0.7, null, 'church'], ['Stilt village on a lagoon', 'village', 'southeast-asia', 0.2, null, 'none'], ['Offshore platform', 'village', 'sea', 0.3, null, 'none'],
  ['Favela hillside', 'city', 'brazil', 0.7, 'forest-mixed-broadleaf', 'church'], ['Walled city (fused tower block)', 'city', 'china', 0.85, null, 'none'], ['Arch dam in a gorge', 'village', 'landmark', 0.2, 'forest-pine-spruce', 'none'],
  ['Imperial palace axis', 'city', 'china', 0.7, null, 'none'], ['Jiangnan water town and tulou valley', 'village', 'china', 0.3, 'forest-cherry', 'pagoda'], ['Medieval market town', 'town', 'europe', 0.5, 'forest-oak', 'church'],
  ['Skyline of 200 towers (performance)', 'city', 'global', 1, null, 'skyscraper'], ['Town of 1,000 (performance)', 'city', 'global', 0.8, null, 'none'],
];
const slug = (name) => String(name).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const DISTRICT_SETTLEMENTS = DISTRICT_ROWS.map(([name, kind, region, growth, forest, hero]) => ({
  id: 'settlement-district-' + slug(name), name, district: name, kind, region, words: [name.toLowerCase().replace(/\s*\(.*\)/, '')], layout: 'district', growth, spread: 0.2, age: 0.5, wear: 0.3, hero: 'auto', heroOther: hero,
  layers: [{ role: 'buildings', mix: 'district' }, ...(forest ? [{ role: 'greenery', layers: [gr(forest, 'around', 0.6)] }] : [])],
}));
export const ALL_SETTLEMENTS = [...SETTLEMENT_PRESETS, ...DISTRICT_SETTLEMENTS];
export const settlementPreset = (id) => (typeof id === 'object' && id ? id : ALL_SETTLEMENTS.find((p) => p.id === id || p.name === id || p.district === id) ?? null);
/** Add's tags for a preset: settlement, its kind (village, town, city), its region, its main styles */
export function settlementTags(P) {
  const styles = [...new Set((P.layers.find((l) => l.role === 'buildings')?.mix ?? []).map?.((m) => m.style) ?? [])];
  return ['settlement', P.kind, P.region, ...styles, ...(P.district ? ['district'] : [])].filter(Boolean);
}

// ---------------------------------------------------------------------------------------------------------------------
// GEOMETRY
// ---------------------------------------------------------------------------------------------------------------------
function rectPoly(cx, cz, w, d, yaw) {
  const c = Math.cos(yaw), s = Math.sin(yaw), q = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([x, z]) => [r2(cx + x * c - z * s), r2(cz + x * s + z * c)]);
  return area2(q) > 0 ? q : q.reverse();
}
/** two oriented rectangles { x, z, w, d, yaw } overlap (separating axes), shrunk by m */
function rectsOverlap(a, b, m = 0.2) {
  const axes = [a.yaw, a.yaw + Math.PI / 2, b.yaw, b.yaw + Math.PI / 2];
  for (const ang of axes) {
    const ux = Math.cos(ang), uz = Math.sin(ang), proj = (r) => { const c = Math.cos(r.yaw), s = Math.sin(r.yaw), hw = r.w / 2 - m, hd = r.d / 2 - m;
      const ex = Math.abs(hw * (c * ux + s * uz)) + Math.abs(hd * (-s * ux + c * uz)), p = r.x * ux + r.z * uz; return [p - ex, p + ex]; };
    const [a0, a1] = proj(a), [b0, b1] = proj(b); if (a1 < b0 || b1 < a0) return false;
  }
  return true;
}
/** a spatial index of street segments: clear(x, z, margin) is true when the point is outside every street's half width plus margin */
function streetIndex(streets, pav = false) {   /* pav: each street counted with its pavements (the road as drawn), for placing lots: */
  const G = 24, grid = new Map(), key = (i, j) => i * 92821 + j;
  const add = (st) => { for (let i = 0; i < st.line.length - 1; i++) { const a = st.line[i], b = st.line[i + 1], seg = [a[0], a[1], b[0], b[1], st.width / 2 + (pav ? (PAVEMENT[st.kind] ?? 0) : 0)];
    const i0 = Math.floor((Math.min(a[0], b[0]) - 12) / G), i1 = Math.floor((Math.max(a[0], b[0]) + 12) / G), j0 = Math.floor((Math.min(a[1], b[1]) - 12) / G), j1 = Math.floor((Math.max(a[1], b[1]) + 12) / G);
    for (let x = i0; x <= i1; x++) for (let z = j0; z <= j1; z++) (grid.get(key(x, z)) ?? grid.set(key(x, z), []).get(key(x, z))).push(seg); } };
  streets.forEach(add);
  const dist = (x, z) => { let best = 1e9; for (const s of grid.get(key(Math.floor(x / G), Math.floor(z / G))) ?? []) { const dx = s[2] - s[0], dz = s[3] - s[1], L2 = dx * dx + dz * dz || 1, t = clamp(((x - s[0]) * dx + (z - s[1]) * dz) / L2, 0, 1); best = Math.min(best, Math.hypot(x - s[0] - dx * t, z - s[1] - dz * t) - s[4]); } return best; };
  /* clear() stops at the first street inside the margin and compares squared distances (a metropolis asks it tens of millions of times) */
  const clear = (x, z, m = 0.3) => { for (const s of grid.get(key(Math.floor(x / G), Math.floor(z / G))) ?? []) { const dx = s[2] - s[0], dz = s[3] - s[1], L2 = dx * dx + dz * dz || 1; let t = ((x - s[0]) * dx + (z - s[1]) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = x - s[0] - dx * t, ez = z - s[1] - dz * t, r = s[4] + m; if (ex * ex + ez * ez <= r * r) return false; } return true; };
  return { dist, clear, add };   /* add(street): the index grows without a rebuild (the back lanes' rings were quadratic) */
}
/** a rectangle's sample points: centre, corners, edge middles */
/* a footprint's edge samples every <= 2 m and its middle, all clear of the streets (with their pavements) by m: no corner-only test lets a road slip between samples */
const rectClear = (r, SIx, m = 0.2) => { const c = Math.cos(r.yaw), s = Math.sin(r.yaw), nu = Math.max(1, Math.ceil(r.w / 2)), nv = Math.max(1, Math.ceil(r.d / 2)); const at = (u, v) => SIx.clear(r.x + u * c - v * s, r.z + u * s + v * c, m);
  if (!at(0, 0)) return false;
  for (let i = 0; i <= nu; i++) { const u = -r.w / 2 + r.w * i / nu; if (!at(u, -r.d / 2) || !at(u, r.d / 2)) return false; }
  for (let j = 1; j < nv; j++) { const v = -r.d / 2 + r.d * j / nv; if (!at(-r.w / 2, v) || !at(r.w / 2, v)) return false; }
  return true; };
const rectSamples = (r) => { const c = Math.cos(r.yaw), s = Math.sin(r.yaw), out = []; for (const [u, v] of [[0, 0], [-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5], [0, -0.5], [0, 0.5], [-0.5, 0], [0.5, 0]]) out.push([r.x + u * r.w * c - v * r.d * s, r.z + u * r.w * s + v * r.d * c]); return out; };
/** a polyline's point at arc length t: { x, z, tx, tz } */
function polyAt(line, cum, t) {
  let i = 1; while (i < line.length - 1 && cum[i] < t) i++;
  const a = line[i - 1], b = line[i], L = cum[i] - cum[i - 1] || 1, u = clamp((t - cum[i - 1]) / L, 0, 1);
  return { x: a[0] + (b[0] - a[0]) * u, z: a[1] + (b[1] - a[1]) * u, tx: (b[0] - a[0]) / L, tz: (b[1] - a[1]) / L };
}
const cumOf = (line) => { const c = [0]; for (let i = 1; i < line.length; i++) c.push(c[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1])); return c; };
/** a polyline sampled every `step` m from p0 heading `ang`, its heading wandering by noise (wander, radians), kept inside the area; split where it leaves */
function wanderLine(x, z, ang, len, { step = 8, wander = 0.25, seed = 1, inside = () => true } = {}) {
  const out = []; let cur = [];
  for (let t = 0; t <= len; t += step) {
    if (inside(x, z)) cur.push([r2(x), r2(z)]); else if (cur.length) { out.push(cur); cur = []; }
    ang += (vnoise(t, seed * 13.1, 60, seed) - 0.5) * wander; x += Math.cos(ang) * step; z += Math.sin(ang) * step;
  }
  if (cur.length) out.push(cur); return out.filter((l) => l.length >= 2);
}
/** a wobbly ring of radius r round (cx, cz), as one closed polyline (or arcs when gaps > 0) */
function ringLine(cx, cz, r, { seed = 1, wobble = 0.08, gaps = 0, rnd = Math.random, inside = () => true } = {}) {
  const n = Math.max(12, Math.round(TAU * r / 9)), pts = [];
  for (let i = 0; i <= n; i++) { const a = (i / n) * TAU, rr = r * (1 + wobble * (vnoise(Math.cos(a) * 3, Math.sin(a) * 3, 1.3, seed) - 0.5) * 2); pts.push([r2(cx + Math.cos(a) * rr), r2(cz + Math.sin(a) * rr)]); }
  if (!gaps) return [pts.filter((p) => inside(p[0], p[1]))].filter((l) => l.length > 2);
  const out = []; let cur = [];
  for (let i = 0; i < pts.length; i++) { const cut = !inside(pts[i][0], pts[i][1]) || (i % 6 === 0 && rnd() < gaps); if (cut) { if (cur.length > 2) out.push(cur); cur = []; } else cur.push(pts[i]); }
  if (cur.length > 2) out.push(cur); return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// THE PLAN
// ---------------------------------------------------------------------------------------------------------------------
/** the layout moved on by growth: a street village becomes a crossroads town and then a grid; a green cluster grows into an old town */
export function layoutFor(base, growth) {
  if (base === 'street') return growth > 0.7 ? 'grid' : growth > 0.42 ? 'crossroads' : 'street';
  if (base === 'crossroads') return growth > 0.72 ? 'grid' : 'crossroads';
  if (base === 'cluster') return growth > 0.5 ? 'organic' : 'cluster';
  return base;
}
/** the knobs of a plan: the schema's defaults, the preset's, then the caller's */
export function settlementKnobs(P, knobs = {}) {
  const K = {}; for (const k of SETTLEMENT_KEYS) K[k] = SETTLEMENT_SCHEMA[k].default;
  for (const k of ['size', 'density', 'growth', 'spread', 'age', 'wear', 'hero']) if (P?.[k] != null) K[k] = P[k];
  K.size ??= 160; K.density ??= 14; K.growth ??= 0.3; K.spread ??= 0.3; K.age ??= 0.5; K.wear ??= 0.3; K.layout ??= 'auto';
  for (const [k, v] of Object.entries(knobs ?? {})) if (v != null && k in SETTLEMENT_SCHEMA) K[k] = v;
  K.growth = clamp(+K.growth, 0, 1); K.spread = clamp(+K.spread, 0, 1); K.density = clamp(+K.density, 1, 120); K.size = clamp(+K.size, 30, 3000);
  return K;
}

let DIST = null, PACKS = null;
const loadDistrict = () => (DIST ??= import('./buildings/district.js'));
const loadPacks = () => (PACKS ??= Promise.all([import('./buildings/building-styles.js'), import('./buildings/building-types.js'), import('./styles/packs/index.js')]).then(([S, T]) => ({ getStyle: S.getStyle, TYPES: T.TYPES })));

/** plan a settlement (see the header). o: { preset, area, heightAt, knobs, seed, scene, tag, layers (replace the preset's) } */
export async function planSettlement(o = {}) {
  const t0 = (globalThis.performance ?? Date).now();
  /*
 * COOPERATIVE PLANNING: with o.cooperative the plan hands the thread back every o.sliceMs (5 ms, so a step's tail stays under 8) at its
 * loops (each street's lots, each back-lane ring, each section), so a 10,000 building plan is many short tasks, not one of seconds. Off by default: a node plan or a test runs straight through.
 */
  const COOP = o.cooperative === true, SLICE = o.sliceMs ?? 5, nowMs = () => (globalThis.performance ?? Date).now(); let lastY = nowMs(); const ySlices = { n: 0, longest: 0, at: '' };
  const due = () => COOP && nowMs() - lastY > SLICE, yieldNow = async () => { ySlices.n++; await new Promise((r) => (typeof setImmediate === 'function' && typeof document === 'undefined' ? setImmediate(r) : setTimeout(r, 0))); lastY = nowMs(); };
  const slice = async (label = '') => { o.onSlice?.(label); if (COOP) { const g = nowMs() - lastY; if (g > ySlices.longest) { ySlices.longest = g; ySlices.at = label; } } if (due()) await yieldNow(); };
  const P = settlementPreset(o.preset ?? SETTLEMENT_SCHEMA.preset.default); if (!P) throw new Error(`planSettlement: no settlement preset '${o.preset}'`);
  const K = settlementKnobs(P, { ...(o.knobs ?? {}), ...(o.seed != null ? { seed: o.seed } : {}) }), seed = K.seed, rnd = mulberry(seed * 7919 + 13);
  const layersIn = o.layers ?? P.layers, L = (role) => layersIn.filter((l) => l.role === role), DL = districtOf(layersIn), hasDL = layersIn.some((l) => l?.role === 'district');   /* DL: the district layer's choices ({} when none: the plan is as before) */
  const { getStyle, TYPES } = await loadPacks();
  const tag = o.tag ?? P.id, fromOf = (role, key) => `settlement:${P.id}/${role}${key ? '/' + key : ''}`;
  // THE AREA: the caller's (any scene kind), else a disc (or a hill round the highest ground near the middle for hill presets); size sets its radius
  let heightAt = o.heightAt ?? null, spec = null;
  const growth = K.growth, spread = K.spread;
  let layout = K.layout === 'auto' ? layoutFor(P.layout, growth) : K.layout;
  if (layout === 'district' && !P.district) layout = layoutFor('organic', growth);
  if (layout === 'district') { const D = await loadDistrict(); spec = D.districtPresets[P.district]?.(seed); if (!spec) throw new Error(`planSettlement: no district '${P.district}'`); spec = applyDistrictSpec(spec, DL, seed); heightAt ??= spec.heightAt; }
  heightAt ??= () => 0;
  /* planned again on the land it already shaped, a town reads that land without its own stamp (scene-fill.js heightAt, globalThis.__landMute), so it finds the same ground; the dry test too */
  const MUTE = globalThis.__landMute ?? null, stampId = o.tag != null ? 'stamp-ground-' + o.tag : null, muted = (f) => (!MUTE || !stampId || typeof f !== 'function' ? f : (...a) => { const was = MUTE.id; MUTE.id = stampId; try { return f(...a); } finally { MUTE.id = was; } });
  if (DL.ground === 'level' || DL.ground === 'own') { heightAt = muted(heightAt); if (o.land) { const l = o.land, m = muted(typeof l === 'function' ? l : l.dry); o = { ...o, land: typeof l === 'function' ? Object.assign(m, l, { water: muted(l.water) }) : { ...l, ...(l.dry ? { dry: Object.assign(m, l.dry, { water: muted(l.dry.water) }) } : {}) } }; } }
  /* a district's own plan sets its own ground: the disc round its footprints (unless the caller gives an area or a size) */
  if (spec && !o.area && o.knobs?.size == null) { const cs = (spec.footprints ?? []).map((f) => [f.polygon.reduce((a, p) => a + p[0], 0) / f.polygon.length, f.polygon.reduce((a, p) => a + p[1], 0) / f.polygon.length]);
    if (cs.length) { const cx = cs.reduce((a, c) => a + c[0], 0) / cs.length, cz = cs.reduce((a, c) => a + c[1], 0) / cs.length; K.size = clamp(Math.round(Math.max(...cs.map((c) => Math.hypot(c[0] - cx, c[1] - cz))) + 15), 30, 1500); o = { ...o, area: { kind: 'disc', cx: r2(cx), cz: r2(cz), r: K.size } }; } }
  const A0 = o.area ?? { kind: 'disc', cx: 0, cz: 0, r: K.size };
  const AR = { ...A0, ...(A0.kind === 'disc' || A0.kind === 'hill' ? { r: o.knobs?.size != null || !A0.r ? K.size : A0.r } : A0.kind === 'endless' ? { r: K.size } : {}) };
  /*
 * THE LAND RULE. o.land is a test dry(x, z) in the plan's frame, or a spec { level, margin, maxSlope, wet, fit }
 * for land-dry.js dryLand (level: the water's height in the heightAt frame). The area is clipped by it (streets, lots, the hero, the details and the greenery all use A.at, so nothing is planned in the water or
 * on a cliff), and a disc is clamped to the land that runs from its middle (landReach: the median of 32 rays x 1.15) so a town placed on a small island fits it. o.land.fit false keeps the radius.
 */
  let dryIn = !o.land || K.land === 'anywhere' ? null : typeof o.land === 'function' ? o.land : (o.land.dry ?? dryLand({ heightAt, ...o.land })), landFit = o.land?.fit !== false;
  let landReachR = null; if (dryIn && landFit && (AR.kind === 'disc' || AR.kind === 'hill') && (dryIn.water ?? dryIn)(AR.cx ?? 0, AR.cz ?? 0)) { landReachR = landReach(dryIn, AR.cx ?? 0, AR.cz ?? 0, AR.r).r; AR.r = +Math.min(AR.r, landReachR).toFixed(1); }
  const A = areaOf(AR, heightAt), B = A.bounds, R = B.r;
  const atOpen = A.at; if (dryIn) A.at = (x, z) => (dryIn(x, z) ? atOpen(x, z) : 0);
  const dryR = (r) => !dryIn || rectSamples(r).every(([px, pz]) => dryIn(px, pz));
  // the middle: the area's centre, or the highest ground near it (a hill town crowns its hill)
  let C = { x: B.cx, z: B.cz };
  if (P.area === 'hill' || AR.kind === 'hill') { let best = -1e9; for (let i = 0; i < 64; i++) { const a = (i * 2.399), rr = R * 0.45 * Math.sqrt((i + 0.5) / 64), x = B.cx + Math.cos(a) * rr, z = B.cz + Math.sin(a) * rr, h = heightAt(x, z); if (h > best && A.at(x, z) > 0.5) { best = h; C = { x, z }; } } }
  // coverage (the share of the bounds inside the area) and the plots wanted
  let inside = 0; for (let i = 0; i < 24; i++) for (let j = 0; j < 24; j++) { const x = B.cx - R + (i + 0.5) * R / 12, z = B.cz - R + (j + 0.5) * R / 12; if (Math.hypot(x - B.cx, z - B.cz) <= R && A.at(x, z) > 0.5) inside++; }
  const hectares = (Math.PI * R * R * (inside / (24 * 24 * Math.PI / 4))) / 1e4, asked = Math.max(1, Math.round(K.density * hectares));
  let target = asked;
  const inA = (x, z) => A.at(x, z) > 0.25;
  const out = { preset: P.id, name: P.name, kind: growthKind(growth), layout, knobs: K, area: AR, centre: C, heightAt, footprints: [], streets: [], plots: [], hero: null, details: [], gardens: [], parks: [], squares: [], greenery: null };

  // ---- 1. BUILDING MEMBERS (by ratio, inside their growth window, leaning to the core or the edge) ---------------------
  let members = [];
  const bl = L('buildings')[0];
  if (bl?.mix === 'district' || !bl) {
    const mix = spec?.styleMix ?? (P.district ? (await loadDistrict()).districtPresets[P.district]?.(seed)?.styleMix : null) ?? { english: 1 };
    const arr = Array.isArray(mix) ? mix : Object.entries(mix).map(([style, weight]) => ({ style, weight }));
    const DW = ['house', 'terrace', 'apartment', 'shop', 'hkestate', 'stilthouse', 'cavehouses', 'tulou'];
    members = arr.map((m) => { const pk = getStyle(m.style), t = m.type ?? (pk?.types ?? []).find((x) => DW.includes(x)) ?? pk?.types?.[0] ?? 'house'; return { style: m.style, type: t, ratio: m.weight ?? 1 }; });
  } else members = bl.mix.map((m) => ({ ...m }));
  if (layout !== 'district') members = restyleMembers(members, DL, seed, getStyle);   /* the District playground's main and second style (a district's own plan is restyled in applyDistrictSpec) */
  members.forEach((m, i) => { m.key = m.key ?? `${m.style}-${m.type}`; m.i = i; const S = SIZE_BY_TYPE[m.type] ?? (TYPES[m.type]?.width ? [TYPES[m.type].width, TYPES[m.type].depth ?? TYPES[m.type].width] : TOWER_TYPES.test(m.type) ? [[24, 34], [24, 34]] : [[8, 12], [7, 10]]); m.w ??= S[0]; m.d ??= S[1]; if (bl?.colour) m.knobs = { ...(bl.colour ?? {}), ...(m.knobs ?? {}) }; });
  /* what the ground can hold (the members' mean footprint covering at most 40% of the area, streets and yards the rest): towers on a small disc ask more than fits */
  if (members.length) { const mw = members.reduce((a, m) => a + m.ratio * (Array.isArray(m.w) ? (m.w[0] + m.w[1]) / 2 : m.w) * (Array.isArray(m.d) ? (m.d[0] + m.d[1]) / 2 : m.d), 0) / Math.max(1e-6, members.reduce((a, m) => a + m.ratio, 0)); target = Math.max(1, Math.min(asked, Math.round(hectares * 1e4 * 0.4 / Math.max(20, mw)))); }
  const win = (m) => (!m.growth ? 1 : smooth(m.growth[0] - 0.08, m.growth[0] + 0.08, growth) * (1 - smooth(m.growth[1] - 0.08, m.growth[1] + 0.08, growth)));
  /* o.districtAt(x, z) -> a district id; a member with m.district only builds in its district (a district with no member of its own falls back to all members) */
  const dCount = {}, dN = {}, dRatio = {}; for (const m of members) if (m.district) dRatio[m.district] = (dRatio[m.district] ?? 0) + m.ratio;
  const dFix = (m, d) => { const n = dN[d] ?? 0, ex = (m.ratio / (dRatio[d] || 1)) * n, c = dCount[m.district + '|' + m.key] ?? 0; return clamp(1 + 20 * (ex - c) / Math.max(3, n), 0.05, 8); };   /* a district's members are kept to their shares as it fills (a weighted pull toward the member furthest below its share), so a small district still shows its mix */
  const pickMember = (dC, h, px, pz) => {
    const dist = o.districtAt && px != null ? o.districtAt(px, pz) : null, own = dist != null && members.some((m) => m.district === dist);
    let tot = 0; const w = members.map((m) => { if (own && m.district !== dist) return 0; const z = m.zone === 'core' ? lerp(1.4, 0.15, dC) : m.zone === 'edge' ? lerp(0.25, 1.6, dC) : 1, v = m.ratio * win(m) * z * (own ? dFix(m, dist) : 1); tot += v; return v; });
    if (tot <= 0) return members[0]; let r = h * tot; for (let i = 0; i < members.length; i++) { r -= w[i]; if (r <= 0) return members[i]; } return members.at(-1);
  };

  // ---- 2. STREETS (the layout) ----------------------------------------------------------------------------------------
  const mainKind = growth > 0.75 ? 'boulevard' : growth > 0.5 ? 'main' : growth > 0.25 ? 'high' : 'residential', sideKind = growth > 0.6 ? 'residential' : 'lane';
  const W = (k) => STREET_W[k] * (k === 'lane' || k === 'alley' ? 1 : lerp(0.9, 1.15, growth));
  const ang0 = (P.angle ?? rnd() * TAU), streets = out.streets, squares = out.squares;
  const addLines = (lines, kind, extra = {}) => { for (const line of lines) streets.push({ line, width: +W(kind).toFixed(1), kind, ...extra }); };
  let preLots = null;
  if (layout === 'district') {
    for (const s of spec.streets ?? []) streets.push({ ...s }); out.parks.push(...(spec.footprints ?? []).filter((f) => f.use === 'park').map((f) => f.polygon));
  } else if (layout === 'street' || layout === 'crossroads') {
    const arms = layout === 'street' ? [ang0, ang0 + Math.PI] : [ang0, ang0 + Math.PI / 2 + (rnd() - 0.5) * 0.3, ang0 + Math.PI, ang0 + Math.PI * 1.5 + (rnd() - 0.5) * 0.3];
    for (const a of arms) addLines(wanderLine(C.x, C.z, a, R * 1.05, { wander: 0.18 + spread * 0.25, seed: seed + a, inside: inA }), mainKind, { main: true });
    squares.push({ x: C.x, z: C.z, r: layout === 'crossroads' ? 12 + growth * 14 : 8 });
    /* side streets branch off every arm at many distances (about every 130 m), as long as the ground is deep, so the fabric reaches the whole area */
    if (growth > 0.25) { const nb = R > 450 ? clamp(Math.round(R / 130), 2, 18) : 1; for (const a of arms) for (let b = 0; b < nb; b++) { const f = nb === 1 ? 0.45 : 0.14 + 0.8 * (b + 0.35 * rnd()) / nb, p = [C.x + Math.cos(a) * R * f, C.z + Math.sin(a) * R * f], len = nb === 1 ? R * 0.5 : Math.min(R * 0.6, 260 + R * 0.12);
      for (const s of [1, -1]) addLines(wanderLine(p[0], p[1], a + s * Math.PI / 2 + (nb > 1 ? (rnd() - 0.5) * 0.5 : 0), len, { wander: 0.3, seed: seed + a * s + b * 17, inside: inA }), b % 4 === 0 && R > 450 ? 'residential' : sideKind); } }
  } else if (layout === 'cluster') {
    const rg = clamp(R * 0.22, 14, 60); out.parks.push(rectPoly(C.x, C.z, rg * 1.6, rg * 1.6, ang0));
    squares.push({ x: C.x, z: C.z, r: rg, green: true });
    addLines(ringLine(C.x, C.z, rg + 3, { seed, wobble: 0.06, inside: inA }), sideKind === 'lane' ? 'residential' : sideKind, { sides: [1] });
    const n = 3 + Math.round(rnd() * 2 + growth * 3) + (R > 450 ? Math.round(R / 160) : 0);
    for (let k = 0; k < n; k++) { const a = ang0 + (k / n) * TAU + (rnd() - 0.5) * 0.4, s0 = k % 3 === 0 || R <= 450 ? 0 : (k % 3) * R * 0.18; addLines(wanderLine(C.x + Math.cos(a) * (rg + 3 + s0), C.z + Math.sin(a) * (rg + 3 + s0), a, R - s0, { wander: 0.35, seed: seed + k, inside: inA }), k < 2 ? 'residential' : 'lane'); }
    if (R > 450) for (let f = 0.2; f < 0.97; f += 0.9 * 140 / R) addLines(ringLine(C.x, C.z, R * f, { seed: seed + f * 10, wobble: 0.1, gaps: 0.3, rnd, inside: inA }), 'lane');
  } else if (layout === 'grid') {
    const sp = Math.min(lerp(70, 110, growth) * lerp(0.85, 1.3, spread), Math.max(48, R * 0.5)), c = Math.cos(ang0), s = Math.sin(ang0), n = Math.ceil(R / sp);
    /* the grid's lines are not evenly spaced (a seeded jitter, and wider blocks out towards the edge by the fall-off), so no two blocks match */
    const gpos = (dir, i) => { if (i === 0) return 0; let q = 0; for (let k = 1; k <= Math.abs(i); k++) q += sp * (1 + K.lotVary * 0.5 * (hash2(k, dir + 3 * Math.sign(i), seed + 41) - 0.5) * 2) * (1 + K.falloff * 0.7 * k / Math.max(1, n)); return q * Math.sign(i); };
    for (let i = -n; i <= n; i++) for (const dir of [0, 1]) {
      const kind = i === 0 ? mainKind : Math.abs(i) % 3 === 0 && growth > 0.5 ? 'main' : 'residential', pts = [], gp = gpos(dir, i);
      for (let t = -R; t <= R; t += 8) { const u = dir ? gp : t, v = dir ? t : gp; pts.push([C.x + u * c - v * s, C.z + u * s + v * c]); }
      let cur = []; const lines = []; for (const p of pts) { if (inA(p[0], p[1])) cur.push([r2(p[0]), r2(p[1])]); else if (cur.length) { lines.push(cur); cur = []; } } if (cur.length) lines.push(cur);
      addLines(lines.filter((l) => l.length > 2), kind, i === 0 ? { main: true } : {});
    }
    squares.push({ x: C.x + sp * 0.5 * (c - s), z: C.z + sp * 0.5 * (s + c), r: sp * 0.32 });
  } else if (layout === 'organic') {
    const rs = 10 + growth * 10; squares.push({ x: C.x, z: C.z, r: rs });
    const n = 5 + Math.round(growth * 4 + rnd() * 2) + (R > 450 ? Math.round(R / 140) : 0);
    for (let k = 0; k < n; k++) { const a = ang0 + (k / n) * TAU + (rnd() - 0.5) * 0.5, s0 = k < 6 || R <= 450 ? 0 : ((k % 3) + 1) * R * 0.16; addLines(wanderLine(C.x + Math.cos(a) * (rs + s0), C.z + Math.sin(a) * (rs + s0), a, R - s0, { wander: 0.45, seed: seed + k * 3, inside: inA }), k < 2 && growth > 0.4 ? 'high' : k < 6 && R > 450 && growth > 0.4 ? 'residential' : 'lane', k < 2 ? { main: true } : {}); }
    if (R > 450) for (let f = 0.12; f < 0.98; f += 0.9 * 130 / R) addLines(ringLine(C.x, C.z, R * f, { seed: seed + f * 10, wobble: 0.12, gaps: 0.35, rnd, inside: inA }), f > 0.4 && Math.round(f * 100) % 3 === 0 ? 'residential' : 'lane');
    else for (const [f, g] of [[0.38, 0], [0.62, 0.3], [0.86, 0.55]]) if (growth >= g - 0.05 || f < 0.5) addLines(ringLine(C.x, C.z, R * f, { seed: seed + f * 10, wobble: 0.12, gaps: 0.35, rnd, inside: inA }), 'lane');
  } else if (layout === 'terraces') {
    /* terraces want a flank, not a summit: the village moves to the steepest ground near the middle (contours run straight there) */
    let gBest = -1; for (let i = 0; i < 48; i++) { const a = i * 2.399, rr = R * 0.6 * Math.sqrt((i + 0.5) / 48), x = B.cx + Math.cos(a) * rr, z = B.cz + Math.sin(a) * rr, g = Math.hypot(heightAt(x + 2, z) - heightAt(x - 2, z), heightAt(x, z + 2) - heightAt(x, z - 2)) / 4; if (g > gBest && A.at(x, z) > 0.5) { gBest = g; C = { x, z }; } }
    const hx = R * 0.75;
    /* rows and lots tighten and the rows reach the whole area until the lots cover what density asks */
    let sp = lerp(17, 9, clamp(K.density / 30, 0, 1)), rg = lerp(15, 11, clamp(K.density / 30, 0, 1)), ext = hx, V = null;
    for (let k = 0; k < 5; k++) { const W2 = hillsideLots({ x0: C.x - ext, z0: C.z - ext, x1: C.x + ext, z1: C.z + ext, heightAt, spacing: sp, rowGap: rg, seed, density: 1, keep: (x, z) => A.at(x, z) > 0.4 }); if (!V || W2.lots.length > V.lots.length) V = W2; if (V.lots.length >= target * 1.15) break; ext = Math.min(R * 1.05, ext * 1.2); sp = Math.max(8, sp * 0.85); rg = Math.max(10, rg * 0.9); }
    if (V.lots.length < 3) { layout = out.layout = 'organic'; return planSettlement({ ...o, knobs: { ...(o.knobs ?? {}), layout: 'organic' } }); }
    for (const l of V.lanes) streets.push({ line: l.line, width: l.width, kind: l.kind });
    preLots = V.lots.map((l) => ({ x: l.x, z: l.z, w: l.w, d: l.d, yaw: l.yaw, hillGrade: l.hillGrade, hillFacing: l.hillFacing, dC: Math.hypot(l.x - C.x, l.z - C.z) / R }));
    squares.push({ x: C.x, z: C.z, r: 9 });
  }
  let SI = streetIndex(streets, true);

  // ---- 3. THE HERO (the square or the hilltop; its forecourt kept clear) ------------------------------------------------
  const heroId = K.hero === 'auto' ? (P.hero === 'auto' ? null : P.hero) : K.hero === 'none' ? null : K.hero;
  if (heroId && HEROES[heroId]) {
    const H = HEROES[heroId], main = members[0]?.style, style = H.style ?? (getStyle(main)?.types?.includes(H.type) ? main : HERO_FALLBACK[heroId] ?? main);
    const T = TYPES[H.type], w = Array.isArray(T?.width) ? (T.width[0] + T.width[1]) / 2 : H.w, d = Array.isArray(T?.depth) ? (T.depth[0] + T.depth[1]) / 2 : H.d;
    let spot = null;
    /* the hero keeps clear of what stands there already (o.space: an older settlement's lots, a placed object, a shrine), as the lots do; with no clear ground for it the town has no hero (out.heroSpot.dropped) rather than a castle standing on someone's houses */
    const SPH = (o.space ?? []).map((q) => spaceFootprint({ weight: SPACE_W.building, ...q })), heroHit = (r) => SPH.some((h) => { const s = h.spec, rr = { x: r.x, z: r.z, w: r.w + 4, d: r.d + 4, yaw: r.yaw };
      if (s.kind === 'rect') return rectsOverlap(rr, { x: s.x, z: s.z, w: s.w + 2 * h.margin, d: s.d + 2 * h.margin, yaw: s.yaw ?? 0 }, 0);
      const [hx, hz, hr] = h.box, c = Math.cos(rr.yaw), sn = Math.sin(rr.yaw), u = (hx - rr.x) * c + (hz - rr.z) * sn, v = -(hx - rr.x) * sn + (hz - rr.z) * c; return Math.hypot(Math.max(Math.abs(u) - rr.w / 2, 0), Math.max(Math.abs(v) - rr.d / 2, 0)) < hr + h.margin; });
    /*
 * the spiral scales with the area (to 0.6 R); a clear spot nearest the middle wins,
 * else the space engine's least-crowded one (bestSpot: street and square overlap, then distance), so the hero is never dropped; the plots below make room round it
 */
    /* the yaw of the street segment whose middle is nearest, from a 50 m hash of the segments' middles (it was every street point for every spiral candidate: a second of the plan in a metropolis) */
    const NYG = 50, nyg = new Map(), nyk = (i, j) => i * 73856093 ^ j * 19349663; let nyN = 0;
    for (const st of streets) for (let i = 0; i < st.line.length - 1; i++) { const p = st.line[i], q = st.line[i + 1], mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2, k = nyk(Math.floor(mx / NYG), Math.floor(mz / NYG)); (nyg.get(k) ?? nyg.set(k, []).get(k)).push([mx, mz, Math.atan2(q[1] - p[1], q[0] - p[0])]); nyN++; }
    const nearestYaw = (x, z) => { const ci = Math.floor(x / NYG), cj = Math.floor(z / NYG); let bd = 1e9, yaw = ang0; for (let rr = 0; rr < 400; rr++) { for (let i = ci - rr; i <= ci + rr; i++) for (let j = cj - rr; j <= cj + rr; j++) { if (rr && Math.abs(i - ci) !== rr && Math.abs(j - cj) !== rr) continue; for (const s of nyg.get(nyk(i, j)) ?? []) { const dd = Math.hypot(s[0] - x, s[1] - z); if (dd < bd) { bd = dd; yaw = s[2]; } } } if (bd < 1e9 && bd <= rr * NYG) break; } return yaw; };
    const cand = [], NK = 240, reachK = Math.max(80, R * 0.6);
    for (let k = 0; k < NK && !spot; k++) { const a = k * 2.399 + ang0, rr = k === 0 ? 0 : reachK * Math.sqrt(k / NK), x = C.x + Math.cos(a) * rr, z = C.z + Math.sin(a) * rr;
      const near = streets.length ? nearestYaw(x, z) : ang0;
      const r = { x, z, w, d, yaw: near }; if (inA(x, z) && dryR({ ...r, w: w + 4, d: d + 4 }) && !heroHit(r) && squares.every((q) => Math.hypot(x - q.x, z - q.z) > q.r * 0.7 + Math.min(w, d) / 2) && rectClear({ ...r, w: w + 4, d: d + 4 }, SI, 0.5)) spot = r; else if (inA(x, z) && dryR({ ...r, w: w + 4, d: d + 4 }) && !heroHit(r)) cand.push(r); }
    if (!spot && cand.length) { spot = bestSpot(cand, (r) => rectSamples({ ...r, w: r.w + 4, d: r.d + 4 }).filter(([px, pz]) => !SI.clear(px, pz, 0.5)).length * 10 + squares.filter((q) => Math.hypot(r.x - q.x, r.z - q.z) <= q.r * 0.7 + Math.min(r.w, r.d) / 2).length * 5 + Math.hypot(r.x - C.x, r.z - C.z) / R); if (spot) out.heroSpot = { crowded: spot.cost }; }
    if (!spot && SPH.length) out.heroSpot = { dropped: true };
    if (spot) out.hero = { type: H.type, style, x: r2(spot.x), z: r2(spot.z), yaw: +spot.yaw.toFixed(3), w, d, label: H.label, from: fromOf('hero', heroId) };
  }

  /*
 * ---- 3b. OPEN SPACE: town squares, parks, roundabouts at the main junctions, then pocket gardens (the vacant lots, below) and shop parades (alongStreets). Sites are found along the streets from a
 * SEPARATE seeded stream (so the lots and streets above plan as without it), reserved before any lot is placed (rects in 'reserved', discs in 'squares'), and listed in plan.open with their contents: benches and a statue as Library
 * props (prop/old-wooden-bench-c27a22cb, prop/stone-statue-af413d8b), trees, shrubs and hedges as botany species (the same species the forests grow), a pond as a water record for the land kit's water, a lawn as the gardens' lawn carpet.
 */
  const OS = layout === 'district' ? 0 : K.openSpace, open = (out.open = []), reserved = [], junctions = (out.junctions = []);
  const BENCH = 'old-wooden-bench-c27a22cb', STATUE = 'stone-statue-af413d8b';   /* Library prop ids; fit = the longest side in metres the prop is drawn at */
  if (OS > 0) {
    const r3o = mulberry(seed * 1291 + 77), km2 = hectares / 100, clim0 = P.climate ?? spec?.climate ?? 'temperate', dry0 = /med|dry|arid|desert|coastal|tropic/.test(clim0);
    const TREES = dry0 ? ['olive', 'cypress'] : /cold/.test(clim0) ? ['birch', 'spruce'] : ['linden', 'maple', 'birch', 'cherry'], SHRUBS = dry0 ? ['lentisk', 'box'] : ['hawthorn', 'box', 'hedge'];
    const pickOf = (a) => a[Math.floor(r3o() * a.length) % a.length];
    const W = (r, u, v) => { const c = Math.cos(r.yaw), sn = Math.sin(r.yaw); return [r.x + u * c - v * sn, r.z + u * sn + v * c]; };
    const place = (spec2, tries = 60) => {
      const pool = streets.filter((st) => st.kind !== 'stairs' && st.kind !== 'canal' && !st.track && (!spec2.kinds || spec2.kinds.includes(st.kind)));
      for (let k = 0; k < tries && pool.length; k++) {
        const st = pool[Math.floor(r3o() * pool.length)], cum = cumOf(st.line), t = r3o() * cum.at(-1), p = polyAt(st.line, cum, t), dC = Math.hypot(p.x - C.x, p.z - C.z) / R; if (dC < spec2.dC[0] || dC > spec2.dC[1]) continue;
        const side = r3o() < 0.5 ? 1 : -1, w = spec2.w[0] + (spec2.w[1] - spec2.w[0]) * r3o(), d = spec2.d[0] + (spec2.d[1] - spec2.d[0]) * r3o(), off = st.width / 2 + (PAVEMENT[st.kind] ?? 0) + 0.6 + d / 2;
        const r = { x: p.x - p.tz * side * off, z: p.z + p.tx * side * off, w, d, yaw: Math.atan2(p.tz, p.tx) };
        if (!inA(r.x, r.z) || !dryR(r) || !rectClear(r, SI, 0.4) || reserved.some((q) => rectsOverlap(r, q, 6)) || squares.some((q) => Math.hypot(r.x - q.x, r.z - q.z) < q.r + Math.max(w, d) / 2) || (out.hero && rectsOverlap(r, { x: out.hero.x, z: out.hero.z, w: out.hero.w + 10, d: out.hero.d + 10, yaw: out.hero.yaw }, 2))) continue;
        reserved.push(r); r.dC = dC; r.street = st.kind; return r;
      }
      return null;
    };
    const trees = (r, n, pad, sc = [0.7, 1]) => { const L = []; for (let i = 0; i < n; i++) for (let tr = 0; tr < 6; tr++) { const u = (r3o() - 0.5) * (r.w - pad * 2), v = (r3o() - 0.5) * (r.d - pad * 2); if (L.some((q) => Math.hypot(q.u - u, q.v - v) < 5)) continue; const [x, z] = W(r, u, v); L.push({ u, v, species: pickOf(TREES), x: r2(x), z: r2(z), scale: +(sc[0] + (sc[1] - sc[0]) * r3o()).toFixed(2) }); break; } return L; };
    /* a town square: paved, a statue or a fountain in the middle, a bench on each side, a lamp at each corner, a few trees */
    const nSq = Math.max(R > 300 ? 1 : 0, Math.round(km2 * 2.2 * OS));
    for (let i = 0; i < nSq; i++) { const r = place({ w: [22, 40], d: [20, 34], dC: [0, 0.65], kinds: ['boulevard', 'main', 'high', 'residential'] }); if (!r) continue;
      const centre = r3o() < 0.5 ? { kind: 'statue', lib: STATUE, fit: 2.8 } : { kind: 'fountain', water: { x: r2(r.x), z: r2(r.z), r: 2.4 } }, benches = [[0, r.d * 0.32, 0], [0, -r.d * 0.32, Math.PI], [r.w * 0.32, 0, -Math.PI / 2], [-r.w * 0.32, 0, Math.PI / 2]].map(([u, v, a]) => { const [x, z] = W(r, u, v); return { kind: 'bench', lib: BENCH, fit: 1.7, x: r2(x), z: r2(z), yaw: +(r.yaw + a).toFixed(3) }; }),
        lamps = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const [x, z] = W(r, a * (r.w / 2 - 1), b * (r.d / 2 - 1)); return { kind: 'lamp', need: 'lamp', x: r2(x), z: r2(z) }; }), tr = trees(r, 3 + Math.floor(r3o() * 4), 3, [0.7, 0.95]).filter((q) => Math.hypot(q.u, q.v) > 5);
      open.push({ type: 'square', x: r2(r.x), z: r2(r.z), w: r2(r.w), d: r2(r.d), yaw: +r.yaw.toFixed(3), paved: true, centre: { ...centre, ...(centre.lib ? { x: r2(r.x), z: r2(r.z) } : {}) }, items: [...benches, ...lamps], plants: tr.map(({ u, v, ...q }) => ({ ...q, layer: 'canopy' })) }); }
    /* a park: lawn, two crossing paths, benches along them, trees in drifts, shrubs round the edge, a pond (a water record with a stone edge) in most */
    const nPk = Math.max(R > 300 ? 1 : 0, Math.round(km2 * 1.6 * OS));
    for (let i = 0; i < nPk; i++) { const r = place({ w: [46, 110], d: [40, 80], dC: [0.18, 0.97], kinds: ['residential', 'high', 'main', 'lane'] }); if (!r) continue;
      const a = r3o() * 0.6 - 0.3, paths = [[[-r.w / 2, -r.d / 2 * Math.cos(a)], [r.w / 2, r.d / 2 * Math.cos(a)]], [[-r.w / 2 * 0.3, r.d / 2], [r.w / 2 * 0.3, -r.d / 2]]].map((l) => l.map(([u, v]) => W(r, u, v).map(r2))),
        pond = r3o() < 0.65 ? (() => { const pr = 5 + r3o() * 8, [x, z] = W(r, (r3o() - 0.5) * r.w * 0.3, (r3o() - 0.5) * r.d * 0.3); return { x: r2(x), z: r2(z), r: +pr.toFixed(1), edge: pickOf(['stone', 'reeds', 'grass']), water: 'pond' }; })() : null;
      const items = [], n = 3 + Math.floor(r.w * r.d / 1200); for (let k = 0; k < n; k++) { const pth = paths[k % 2], t = 0.2 + 0.6 * r3o(), x = pth[0][0] + (pth[1][0] - pth[0][0]) * t, z = pth[0][1] + (pth[1][1] - pth[0][1]) * t; items.push({ kind: 'bench', lib: BENCH, fit: 1.7, x: r2(x + 1.3), z: r2(z + 1.3), yaw: +(r3o() * 6.28).toFixed(3) }); }
      const tr = trees(r, Math.round(r.w * r.d / 160), 3).filter((q) => !pond || Math.hypot(q.x - pond.x, q.z - pond.z) > pond.r + 3), sh = []; for (let k = 0; k < Math.round((r.w + r.d) / 5); k++) { const e = r3o() * 2 * (r.w + r.d), [u, v] = e < r.w ? [e - r.w / 2, -r.d / 2 + 1.5] : e < r.w + r.d ? [r.w / 2 - 1.5, e - r.w - r.d / 2] : e < 2 * r.w + r.d ? [e - 2 * r.w - r.d + r.w / 2 - r.w, r.d / 2 - 1.5] : [-r.w / 2 + 1.5, e - 2 * r.w - r.d - r.d / 2]; const [x, z] = W(r, u, v); sh.push({ species: pickOf(SHRUBS), x: r2(x), z: r2(z), scale: +(0.5 + 0.4 * r3o()).toFixed(2), layer: 'understorey' }); }
      open.push({ type: 'park', x: r2(r.x), z: r2(r.z), w: r2(r.w), d: r2(r.d), yaw: +r.yaw.toFixed(3), lawn: true, paths, pond, items, plants: [...tr.map(({ u, v, ...q }) => ({ ...q, layer: 'canopy' })), ...sh] }); }
    /* the junctions of the main streets (segment crossings through a hash grid), and a roundabout with a planted centre at the biggest, thinned so two are never within 110 m */
    const MAINK = ['boulevard', 'main', 'high'], segs = [], JG = 40, jgrid = new Map(), jk = (i, j) => i * 73856093 ^ j * 19349663;
    streets.forEach((st, si) => { if (!MAINK.includes(st.kind)) return; for (let i = 0; i < st.line.length - 1; i++) { const a = st.line[i], b = st.line[i + 1], q = { a, b, si, kind: st.kind, w: st.width }; segs.push(q); for (let gi = Math.floor(Math.min(a[0], b[0]) / JG); gi <= Math.floor(Math.max(a[0], b[0]) / JG); gi++) for (let gj = Math.floor(Math.min(a[1], b[1]) / JG); gj <= Math.floor(Math.max(a[1], b[1]) / JG); gj++) { const k = jk(gi, gj); (jgrid.get(k) ?? jgrid.set(k, []).get(k)).push(q); } } });
    const seen = new Set(), found = [];
    for (const list of jgrid.values()) for (const p of list) for (const q of list) { if (p.si >= q.si) continue; const key = p.si + ':' + q.si + ':' + Math.round(p.a[0] / 8) + ':' + Math.round(p.a[1] / 8); const d1 = [p.b[0] - p.a[0], p.b[1] - p.a[1]], d2 = [q.b[0] - q.a[0], q.b[1] - q.a[1]], den = d1[0] * d2[1] - d1[1] * d2[0]; if (Math.abs(den) < 1e-6) continue;
      const tt = ((q.a[0] - p.a[0]) * d2[1] - (q.a[1] - p.a[1]) * d2[0]) / den, uu = ((q.a[0] - p.a[0]) * d1[1] - (q.a[1] - p.a[1]) * d1[0]) / den; if (tt < 0 || tt > 1 || uu < 0 || uu > 1) continue;
      const x = p.a[0] + d1[0] * tt, z = p.a[1] + d1[1] * tt, k2 = Math.round(x / 6) + ':' + Math.round(z / 6); if (seen.has(k2)) continue; seen.add(k2); const cosA = Math.abs(d1[0] * d2[0] + d1[1] * d2[1]) / (Math.hypot(...d1) * Math.hypot(...d2) || 1); found.push({ x: r2(x), z: r2(z), kinds: [p.kind, q.kind], w: Math.max(p.w, q.w), angle: +Math.acos(Math.min(1, cosA)).toFixed(2) }); }
    found.sort((a, b) => b.w - a.w || Math.hypot(a.x - C.x, a.z - C.z) - Math.hypot(b.x - C.x, b.z - C.z)); const RB = [];
    for (const j of found) { const ok = j.angle > 0.7 && inA(j.x, j.z) && dryR({ x: j.x, z: j.z, w: 24, d: 24, yaw: 0 }) && !RB.some((q) => Math.hypot(q.x - j.x, q.z - j.z) < 110) && !squares.some((q) => Math.hypot(q.x - j.x, q.z - j.z) < q.r + 16) && !(out.hero && Math.hypot(out.hero.x - j.x, out.hero.z - j.z) < Math.max(out.hero.w, out.hero.d) / 2 + 18) && r3o() < (0.35 + 0.65 * OS) * (j.w >= 10 ? 1 : 0.5);
      junctions.push({ ...j, roundabout: ok }); if (!ok || RB.length >= Math.max(1, Math.round(km2 * 3 * OS))) { junctions.at(-1).roundabout = false; continue; } RB.push(j);
      const rr = 10 + j.w * 0.5, cr = rr * 0.6, pl = []; for (let k = 0; k < 7; k++) { const a = k / 7 * TAU + r3o(), q = cr * (0.55 + 0.3 * r3o()); pl.push({ species: pickOf(SHRUBS), x: r2(j.x + Math.cos(a) * q), z: r2(j.z + Math.sin(a) * q), scale: +(0.45 + 0.25 * r3o()).toFixed(2), layer: 'understorey' }); }
      pl.push({ species: pickOf(TREES), x: j.x, z: j.z, scale: +(0.55 + 0.2 * r3o()).toFixed(2), layer: 'canopy' }); squares.push({ x: j.x, z: j.z, r: rr + 3, green: true, round: true });
      open.push({ type: 'roundabout', x: j.x, z: j.z, r: +rr.toFixed(1), centreR: +cr.toFixed(1), lawn: true, plants: pl, kinds: j.kinds }); }
    out.junctions = junctions.slice(0, 600);
  }
  // ---- 4. PLOTS (along every street, or the terraces' own; scattered farms by spread; the nearest `target` kept) ---------
  const cands = [], gapOf = (m) => (/barn|temple|church|tower|windmill/.test(m.type) ? 3 + spread * 10 : Math.max(0, spread - 0.15) * 14);
  const heroBox = out.hero ? { x: out.hero.x, z: out.hero.z, w: out.hero.w + 10, d: out.hero.d + 10, yaw: out.hero.yaw } : null;
  const sqHit = (x, z, pad) => squares.some((q) => Math.hypot(x - q.x, z - q.z) < q.r + pad);
  const placed = [], PG = 16, pgrid = new Map(), pk = (i, j) => i * 73856093 ^ j * 19349663;
  const fits = (r) => {
    if (!inA(r.x, r.z) || (A.at(r.x, r.z) < 0.35 + 0.5 * spread * hash2(r.x, r.z, seed)) || !dryR(r)) return false;
    if (!rectClear(r, SI, 0.15)) return false;
    if (sqHit(r.x, r.z, Math.max(r.w, r.d) / 2) || (heroBox && rectsOverlap(r, heroBox, 0)) || (reserved.length && reserved.some((q) => rectsOverlap(r, q, 0)))) return false;
    const i0 = Math.floor((r.x - 30) / PG), i1 = Math.floor((r.x + 30) / PG), j0 = Math.floor((r.z - 30) / PG), j1 = Math.floor((r.z + 30) / PG);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const q of pgrid.get(pk(i, j)) ?? []) if (rectsOverlap(r, q)) return false;
    return true;
  };
  const placedNear = (x, z, pad) => { const i = Math.floor(x / PG), j = Math.floor(z / PG); for (let a = i - 2; a <= i + 2; a++) for (let b = j - 2; b <= j + 2; b++) for (const q of pgrid.get(pk(a, b)) ?? []) { const c = Math.cos(q.yaw), s = Math.sin(q.yaw), u = (x - q.x) * c + (z - q.z) * s, v = -(x - q.x) * s + (z - q.z) * c; if (Math.abs(u) < q.w / 2 + pad && Math.abs(v) < q.d / 2 + pad) return true; } return false; };
  const mCount = {}, mTot = {}, sameGroup = (q, dist) => members.filter((x) => (x.district ?? null) === (q.district ?? null));
  const keep = (r) => { const gk2 = r.member.district ?? '', mk = gk2 + '|' + r.member.key; mCount[mk] = (mCount[mk] ?? 0) + 1; mTot[gk2] = (mTot[gk2] ?? 0) + 1; if (r.member?.district) { dCount[r.member.district + '|' + r.member.key] = (dCount[r.member.district + '|' + r.member.key] ?? 0) + 1; dN[r.member.district] = (dN[r.member.district] ?? 0) + 1; } placed.push(r); const k = pk(Math.floor(r.x / PG), Math.floor(r.z / PG)); (pgrid.get(k) ?? pgrid.set(k, []).get(k)).push(r); cands.push(r); };
  if (layout === 'district') {
    let nd = 0; for (const f of spec.footprints ?? []) { if (dryIn && (++nd & 7) === 0) await slice('dry lots'); if (f.use === 'park' || (dryIn && !f.polygon.every((p) => dryIn(p[0], p[1])))) continue; const xs = f.polygon.map((p) => p[0]), zs = f.polygon.map((p) => p[1]), x = xs.reduce((a, b) => a + b) / xs.length, z = zs.reduce((a, b) => a + b) / zs.length;
      cands.push({ x, z, w: Math.max(...xs) - Math.min(...xs), d: Math.max(...zs) - Math.min(...zs), yaw: 0, polygon: f.polygon, f, dC: Math.hypot(x - C.x, z - C.z) / R, member: members.find((m) => m.style === (f.style ?? m.style)) ?? members[0] }); }
  } else if (preLots) {
    for (const l of preLots) { const m = pickMember(l.dC, hash2(l.x, l.z, seed + 3), l.x, l.z); const r = { ...l, member: m }; if (fits(r)) keep(r); }
  }
  /*
 * THE LOT. Each house stands in a lot wider and deeper than itself by lotK(x, z, dC): the fall-off from the centre (falloff),
 * the district's own lot scale (o.lotAt: small in an old town, large in suburbs and industry) and a seeded spread (lotVary: per lot, plus a slow drift from block to block, so the sizes never line up). The lot's spare ground is the garden;
 * a lot left empty (vacant, more of them out towards the edge) is all garden. A candidate carries lot { w, front, back, n } in its own frame (so the relax's moves take the lot along); plan.lots lists them (the hook for the street kit).
 */
  /* a parade only takes a shop while that member stands at or under its own share, so the city's mix still holds its weights */
  const shopOk = (q, dist) => { if (q.district && q.district !== dist) return false; const g = q.district ?? '', sum = members.filter((x) => (x.district ?? '') === g).reduce((a, x) => a + x.ratio, 0) || 1; return (mCount[g + '|' + q.key] ?? 0) <= (q.ratio / sum) * Math.max(4, mTot[g] ?? 0) * 1.0; };
  const shops = members.filter((q) => q.type === 'shop'), shopPick = (dist, h) => { const L2 = shops.filter((q) => shopOk(q, dist)), tot = L2.reduce((a, q) => a + q.ratio, 0) || 1; let r = h * tot; for (const q of L2) { r -= q.ratio; if (r <= 0) return q; } return L2.at(-1); };
  const lastV = new Map(), LV0 = K.lotVary, FALL = K.falloff, lots = (out.lots = []);
  const lotK = (x, z, dC) => {
    const base = 1 + FALL * 1.5 * smooth(0.22, 1, dC), dk = o.lotAt ? (o.lotAt(x, z) ?? 1) : 1;
    const g = hash2(x, z, seed + 21) + hash2(z, x, seed + 22) - 1, drift = (vnoise(x, z, 140, seed + 23) - 0.5) * 2;
    return clamp(base * dk * Math.exp(LV0 * (0.55 * g + 0.45 * drift)), 0.6, 4.5);
  };
  const alongStreets = async (list) => {
    for (const st of list) {
      await slice('street');
      if (st.kind === 'stairs' || st.kind === 'canal' || st.track) continue; const cum = cumOf(st.line), Ltot = cum.at(-1), off0 = st.width / 2 + (PAVEMENT[st.kind] ?? 0) + 0.3;
      for (const side of st.sides ?? [1, -1]) {
        let t = 2 + rnd() * 4;
        while (t < Ltot - 3) {
          const p0 = polyAt(st.line, cum, t), dC = Math.hypot(p0.x - C.x, p0.z - C.z) / R, dist0 = o.districtAt ? o.districtAt(p0.x, p0.z) : null, para = K.openSpace > 0 && dC < 0.42 && (st.kind === 'high' || st.kind === 'main' || st.kind === 'boulevard') && shops.some((q) => shopOk(q, dist0));
          const m = para ? shopPick(dist0, rnd()) : pickMember(dC, rnd(), p0.x, p0.z), w = range(rnd, m.w), d = range(rnd, m.d);
          const lk = para ? 1 : lotK(p0.x, p0.z, dC), Lw = Math.min(Math.max(w, w * lk), w + 26), back = Math.min(40, Math.max(0, d * (lk - 1) * 0.9)), fr = Math.min(8, (lk - 1) * 3), mid = polyAt(st.line, cum, t + Lw / 2), nx = -mid.tz * side, nz = mid.tx * side;
          const sb = spread * 5 * rnd() + (m.setback ?? 0) + fr, off = off0 + sb + d / 2, yaw = Math.atan2(mid.tz, mid.tx);
          const vk = st.line[0][0] + ':' + st.line[0][1] + ':' + side, NV = K.variants; let vr = NV > 1 ? Math.floor(Math.pow(hash2(p0.x, p0.z, seed + 81), 1.35) * NV) % NV : 0; if (NV > 1 && vr === lastV.get(vk)) vr = (vr + 1 + Math.floor(hash2(p0.z, p0.x, seed + 82) * (NV - 1))) % NV;
          const r = { x: mid.x + nx * off, z: mid.z + nz * off, w, d, yaw, member: m, variant: vr, dC, street: st.kind, lot: { w: Lw, front: sb, back, n: [nx, nz] }, ...(para ? { parade: true } : {}) };
          if (!para && FALL > 0 && hash2(p0.x, p0.z, seed + 31) < FALL * 0.5 * smooth(0.35, 1, dC)) {
            const Ld = sb + d + back, cd = off0 + Ld / 2, L = { x: mid.x + nx * cd, z: mid.z + nz * cd, w: Lw, d: Ld, yaw, street: st.kind, vacant: true, dC, fs: nx * -Math.sin(yaw) + nz * Math.cos(yaw) > 0 ? -1 : 1, b: null };
            if (rectSamples(L).every(([x, z]) => inA(x, z)) && rectClear(L, SI, 0.15) && !rectSamples(L).some(([x, z]) => placedNear(x, z, 1)) && !reserved.some((q) => rectsOverlap(L, q, 0))) lots.push(L);
          } else if (fits(r)) { keep(r); lastV.set(vk, vr); }
          else if (K.openSpace > 0 || K.lotVary > 0) {   /* a member that does not fit tries once smaller (its low end), so a big building keeps its share instead of the small ones taking its place */
            const w2 = Math.min(w, Array.isArray(m.w) ? m.w[0] : w * 0.72), d2 = Math.min(d, Array.isArray(m.d) ? m.d[0] : d * 0.85), r2b = { ...r, w: w2, d: d2, x: mid.x + nx * (off0 + sb + d2 / 2), z: mid.z + nz * (off0 + sb + d2 / 2), lot: { ...r.lot, back: back + (d - d2) } };
            if ((w2 < w || d2 < d) && fits(r2b)) { keep(r2b); lastV.set(vk, vr); }
          }
          t += Lw + (para ? 0.3 : gapOf(m) * (0.5 + rnd()));
        }
      }
    }
  };
  /* terraces short of the density: houses on the lanes' downhill side too (a lane between two rows, as in a real hill village) */
  if (preLots && cands.length < target) await alongStreets(streets);
  if (layout !== 'district' && !preLots) {
    await alongStreets(streets);
    // scattered farms (spread): detached plots out in the area, each on a track to the nearest street
    const nFar = Math.round(target * spread * spread * 0.5);
    for (let k = 0, tries = 0; k < nFar && tries < nFar * 40; tries++) {
      const a = rnd() * TAU, rr = R * Math.sqrt(0.25 + 0.75 * rnd()), x = C.x + Math.cos(a) * rr, z = C.z + Math.sin(a) * rr, dC = rr / R, m = pickMember(Math.max(dC, 0.8), rnd(), x, z);
      const r = { x, z, w: range(rnd, m.w), d: range(rnd, m.d), yaw: rnd() * TAU, member: m, dC: dC + 0.15, farm: true };
      if (placed.some((q) => Math.hypot(q.x - x, q.z - z) < 16 + spread * 22) || !fits(r)) continue; keep(r); k++;
    }
  }
  /*
 * BACK LANES: while the plots fall short of what density asks, a lane runs behind each row (parallel to its street, past the deepest house and a yard),
 * cut where it would cross a house, a street or the area's edge, tied to its street by a short alley at each end, and plots line it like any street; as many rings as the area is deep (four to fourteen)
 */
  if (layout !== 'district') {
    const laneW = STREET_W.lane, dMax = Math.min(36, Math.max(...members.map((m) => (Array.isArray(m.d) ? m.d[1] : m.d) + (m.setback ?? 0))));
    const inPlot = (x, z, pad) => {
      if (heroBox) { const c = Math.cos(heroBox.yaw), s = Math.sin(heroBox.yaw), u = (x - heroBox.x) * c + (z - heroBox.z) * s, v = -(x - heroBox.x) * s + (z - heroBox.z) * c; if (Math.abs(u) < heroBox.w / 2 + pad && Math.abs(v) < heroBox.d / 2 + pad) return true; }   /* no back lane through the hero */ const i0 = Math.floor((x - 30) / PG), i1 = Math.floor((x + 30) / PG), j0 = Math.floor((z - 30) / PG), j1 = Math.floor((z + 30) / PG);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const q of pgrid.get(pk(i, j)) ?? []) { const c = Math.cos(q.yaw), s = Math.sin(q.yaw), u = (x - q.x) * c + (z - q.z) * s, v = -(x - q.x) * s + (z - q.z) * c; if (Math.abs(u) < q.w / 2 + pad && Math.abs(v) < q.d / 2 + pad) return true; } return false; };
    let src = streets.filter((st) => st.kind !== 'stairs' && st.kind !== 'canal' && !st.track);
    for (let ring = 1, rings = clamp(Math.ceil(R / 30), 4, 14 + Math.floor(R / 110)); ring <= rings && cands.length < target * 1.1 && src.length; ring++) {
      const made = []; let MI = streetIndex([]);
      for (const st of src) { await slice('lane'); for (const side of st.sides ?? [1, -1]) {
        const off = st.width / 2 + (PAVEMENT[st.kind] ?? 0) + 0.6 + spread * 5 + dMax + 3 + spread * 6 + laneW / 2, line = st.line, runs = []; let cur = [];
        for (let i = 0; i < line.length; i++) { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L * side, nz = (b[0] - a[0]) / L * side, x = line[i][0] + nx * off, z = line[i][1] + nz * off;
          const ok = inA(x, z) && A.at(x, z) > 0.4 && SI.clear(x, z, laneW / 2 + 1) && MI.clear(x, z, laneW + 6) && !inPlot(x, z, laneW / 2 + 0.5) && !sqHit(x, z, laneW);
          if (ok) cur.push([r2(x), r2(z)]); else { if (cur.length) runs.push(cur); cur = []; } }
        if (cur.length) runs.push(cur);
        { const cut = []; for (const run of runs) { let part = [run[0]]; for (let i = 1; i < run.length; i++) { const a = run[i - 1], b = run[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 2)); let bad = false; for (let k = 1; k < n && !bad; k++) { const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n; bad = inPlot(x, z, laneW / 2 + 0.5) || !SI.clear(x, z, laneW / 2 + 0.3); } if (bad) { if (part.length > 1) cut.push(part); part = [b]; } else part.push(b); } if (part.length > 1) cut.push(part); } runs.length = 0; runs.push(...cut); }
        for (const run of runs) { if (run.length < 3 || cumOf(run).at(-1) < 20) continue; made.push({ line: run, width: laneW, kind: 'lane', back: ring }); MI.add(made.at(-1));
          for (const e of [run[0], run.at(-1)]) { let best = null, bd = 1e9; for (const q of line) { const dd = Math.hypot(q[0] - e[0], q[1] - e[1]); if (dd < bd) { bd = dd; best = q; } } if (best && bd < off * 1.6 && [0.15, 0.3, 0.5, 0.7, 0.85].every((t) => !inPlot(e[0] + (best[0] - e[0]) * t, e[1] + (best[1] - e[1]) * t, STREET_W.alley / 2 + 0.2))) { made.push({ line: [e, [r2(best[0]), r2(best[1])]], width: STREET_W.alley, kind: 'alley', back: ring, link: true }); MI.add(made.at(-1)); } } }
      } }
      if (!made.length) break;
      streets.push(...made); for (const m of made) SI.add(m);   /* the index grows, it is not rebuilt per ring */ src = made.filter((m) => !m.link); await alongStreets(src);
    }
  }
  // the `target` plots nearest the middle (with spread's randomness), then each one's footprint
  const key = (c) => (K.falloff > 0 ? 0.12 : 1 - spread * 0.6) * c.dC + (K.falloff > 0 ? 0.5 : 0.15 + 0.6 * spread) * hash2(c.x, c.z, seed + 9) + (c.farm ? 0.2 : 0);
  await slice('rings');
  const farms = cands.filter((c) => c.farm), kept = cands.length > target && layout !== 'district' ? [...farms.slice(0, Math.floor(target / 3)), ...cands.filter((c) => !c.farm).map((c) => [key(c), c]).sort((a, b) => a[0] - b[0]).slice(0, target - Math.min(farms.length, Math.floor(target / 3))).map((a) => a[1])] : layout === 'district' && o.knobs?.density != null && cands.length > target ? cands.map((c) => [key(c), c]).sort((a, b) => a[0] - b[0]).slice(0, target).map((a) => a[1]) : cands;
  const LV = (m, c) => {
    const fallH = 1 - 0.55 * FALL * smooth(0.2, 1, c.dC);   /* buildings get lower with the distance from the middle */
    if (m.levels) return Math.max(1, Math.round(range(() => clamp((0.5 * growth + 0.4 * (1 - c.dC) * growth + 0.3 * hash2(c.x, c.z, 4)) * fallH, 0, 1), m.levels)));
    if (!['house', 'terrace', 'shop', 'apartment', 'civic', 'warehouse'].includes(m.type)) return undefined;
    const core = 1 - clamp(c.dC, 0, 1), lo = 1 + growth * 2.2 + (m.type === 'apartment' ? 2 : 0), hi = (2 + growth * 6 * (0.4 + 0.6 * core)) * fallH + (m.type === 'apartment' ? 4 : 0);
    return Math.max(1, Math.round(lerp(lo, hi, 0.25 + 0.75 * core * hash2(c.z, c.x, 7))));
  };
  /*
 * heavier things standing in the town (o.space: footprints in the plan's frame, a shrine, a tower, a kept plaza) make room. Each plot is
 * planned at home as before, then relaxed by the smallest move out of every heavier footprint plus its margin, clear of the streets, the squares and the other plots, inside the area; a plot that cannot fit is
 * displaced and counted (out.space), never dropped silently. Taking the heavy thing away plans every plot at home again (refill).
 */
  await slice('trim');
  out.space = null;
  if (o.space?.length && kept.length && layout !== 'district') {
    const H = o.space.map((q) => spaceFootprint({ weight: SPACE_W.building, ...q })), wPlot = SPACE_W.settlement, half = (c) => Math.hypot(c.w, c.d) / 2;
    /*
 * the LOCAL relax (space.js relaxRects): a house moves and turns a little within relaxReach x the heavy thing's radius, its
 * neighbours shift to open room and the gap tightens to relaxGap; then it shrinks to its style's low end; a house that still cannot fit is displaced to the nearest clear spot inside the village (or held),
 * counted in out.space.displaced, never moved out of the area, never dropped silently
 */
    const lo = (v) => (Array.isArray(v) ? v[0] : v), RK = o.knobs ?? {};
    const okAt = (i, r) => rectSamples(r).every(([px, pz]) => inA(px, pz)) && rectClear(r, SI, 0.15) && !sqHit(r.x, r.z, Math.max(r.w, r.d) / 2) && !(heroBox && rectsOverlap(r, heroBox, 0));
    const before = kept.map((c) => [c.x, c.z]), sol = relaxRects(kept.map((c) => ({ x: c.x, z: c.z, w: c.w, d: c.d, yaw: c.yaw, wMin: lo(c.member?.w), dMin: lo(c.member?.d) })), H, { weight: wPlot, ok: okAt, within: inA, extent: R * 2, reach: RK.relaxReach, gap: RK.relaxGap, turn: RK.relaxTurn });
    const gone = new Set(sol.held); kept.forEach((c, i) => { const q = sol.rects[i]; if (q) Object.assign(c, { x: q.x, z: q.z, w: q.w, d: q.d, yaw: q.yaw }); });
    let inside = 0; for (const [i, c] of kept.entries()) if (!gone.has(i) && H.some((h) => h.weight > wPlot && rectSamples(c).some(([px, pz]) => h.sd(px, pz) < h.margin - 1e-3))) inside++;
    out.space = { heavies: H.length, moved: sol.moved, meanMove: sol.meanMove, maxMove: sol.maxMove, shifted: sol.shifted, turned: sol.turned, shrunk: sol.shrunk, displaced: sol.displaced.length, held: gone.size, dispMove: sol.dispMove, inside, overlaps: sol.overlaps, ms: sol.ms, displacedAt: sol.displaced.map((i) => before[i].map(r2)) };
    for (let i = kept.length - 1; i >= 0; i--) if (gone.has(i)) kept.splice(i, 1);
    out.spaceRects = H;
  }
  /* the land rule's last word, so nothing is planned wet whatever moved it (the relax, the hillside, a district's own plan) */
  /*
 * THE LAST WORD ON THE ROADS: every lot against every street as drawn (carriageway and pavements; road-clear.js), the streets all final. A lot that still
 * reaches into one is dropped and counted (out.roadDrop); the hero is slid clear along the street it stands on instead of dropped.
 */
  out.roadDrop = 0;
  if (layout !== 'district') { let RX = roadIndex(streets); const onRoad = (r) => { const c = Math.cos(r.yaw), s = Math.sin(r.yaw), nu = Math.max(1, Math.ceil(r.w)), nv = Math.max(1, Math.ceil(r.d)), at = (u, v) => RX.into(r.x + u * c - v * s, r.z + u * s + v * c).over > 0.04;
      if (at(0, 0)) return true; for (let i = 0; i <= nu; i++) { const u = -r.w / 2 + r.w * i / nu; if (at(u, -r.d / 2) || at(u, r.d / 2)) return true; } for (let j = 1; j < nv; j++) { const v = -r.d / 2 + r.d * j / nv; if (at(-r.w / 2, v) || at(r.w / 2, v)) return true; } return false; };
    for (let i = kept.length - 1; i >= 0; i--) if (onRoad(kept[i])) { kept.splice(i, 1); out.roadDrop++; }
    if (out.hero && onRoad(out.hero)) { const h = out.hero; let done = false, best = null; for (let rr = 4; rr <= 160 && !done; rr += 4) for (let k = 0; k < 24 && !done; k++) { const a = k / 24 * TAU, q = { ...h, x: h.x + Math.cos(a) * rr, z: h.z + Math.sin(a) * rr }; if (inA(q.x, q.z) && dryR(q) && !onRoad(q)) { const hit = kept.filter((p) => rectsOverlap(q, p, 1)); if (!best || hit.length < best.hit.length) best = { q, hit }; if (!hit.length) done = true; } } if (best) { for (const p of best.hit) kept.splice(kept.indexOf(p), 1); out.roadDrop += best.hit.length; out.hero = { ...h, x: r2(best.q.x), z: r2(best.q.z) }; out.heroSlid = true; } else {   /* no clear spot at all (a landmark wider than the gap between two lanes): the streets under it end at it, as streets do at a cathedral */
      const c = Math.cos(h.yaw), s = Math.sin(h.yaw), inRect = (x, z, pad) => { const u = (x - h.x) * c + (z - h.z) * s, v = -(x - h.x) * s + (z - h.z) * c; return Math.abs(u) < h.w / 2 + pad && Math.abs(v) < h.d / 2 + pad; };
      const cutAt = (st) => { const pad = st.width / 2 + (PAVEMENT[st.kind] ?? 0) + 0.3, runs = []; let cur = [st.line[0]]; const dead = (p) => inRect(p[0], p[1], pad);
        for (let i = 1; i < st.line.length; i++) { const a = st.line[i - 1], b = st.line[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2)); let bad = dead(a) || dead(b); for (let k = 1; k < n && !bad; k++) bad = dead([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
          if (bad) { if (cur.length > 1 && !dead(cur.at(-1))) runs.push(cur); cur = [b]; } else cur.push(b); } if (cur.length > 1) runs.push(cur); return runs.filter((r) => r.length > 1 && !r.some(dead)); };
      const next = []; let cut = 0; for (const st of streets) { if (st.kind === 'stairs' || st.track) { next.push(st); continue; } const runs = cutAt(st); if (runs.length === 1 && runs[0].length === st.line.length) { next.push(st); continue; } cut++; for (const line of runs) next.push({ ...st, line }); }
      streets.length = 0; streets.push(...next); out.heroCut = cut; RX = roadIndex(streets); if (onRoad(h)) { out.hero = null; out.heroSpot = { dropped: true, onRoad: true }; } } } }
  out.land = null; if (dryIn) { let dropped = 0; for (let i = kept.length - 1; i >= 0; i--) { if ((i & 7) === 7) await slice('dry plots'); if (!dryR(kept[i])) { kept.splice(i, 1); dropped++; } } out.land = { dropped, reach: landReachR, radius: R, fitted: landReachR != null && landReachR < (A0.r ?? K.size) }; }
  const lotRect = (c) => { const L = c.lot, d = c.d + L.front + L.back, k = (L.back - L.front) / 2; return { x: c.x + L.n[0] * k, z: c.z + L.n[1] * k, w: L.w, d, yaw: c.yaw, street: c.street, dC: c.dC, fs: L.n[0] * -Math.sin(c.yaw) + L.n[1] * Math.cos(c.yaw) > 0 ? -1 : 1, b: [r2(c.x), r2(c.z), r2(c.w), r2(c.d)] }; };
  await slice('space');
  /*
 * a district footprint with no style of its own takes one from the district's mix here (seeded), so the drawing's mix holds it: before, the mix was counted from the styled footprints only and
 * Kyoto's machiya were all drawn as its temple
 */
  const specMix = layout === 'district' && spec?.styleMix ? (Array.isArray(spec.styleMix) ? spec.styleMix : Object.entries(spec.styleMix).map(([style, weight]) => ({ style, weight }))).filter((m) => m.style) : null;
  /*
 * saved scenes keep the houses they had: a district with no choices of its own (no district layer) takes this only where the old rule was broken, its styled buildings (Kyoto's temple) leaving out
 * the mix's main style, so every house was drawn as a landmark
 */
  const styledIn = new Set((spec?.footprints ?? []).map((f) => f.style).filter(Boolean)), mainOf = specMix?.length ? specMix.reduce((a, b) => ((b.weight ?? 1) > (a.weight ?? 1) ? b : a)).style : null, broken = styledIn.size > 0 && mainOf && !styledIn.has(mainOf);
  const specPick = specMix?.length && (hasDL || broken) /* the layer being there, not its values: 'follow' is every value at its default, and its houses changed style */ ? (i) => { const tot = specMix.reduce((a, m) => a + (m.weight ?? 1), 0) || 1; let r = hash2(i * 1.37, i * 0.71 + 3, seed + 19) * tot; for (const m of specMix) { r -= m.weight ?? 1; if (r <= 0) return m.style; } return specMix.at(-1).style; } : null;
  for (let i = 0; i < kept.length; i++) { const c = kept[i]; if ((i & 15) === 15) await slice('footprints');   /* 1,797 plots read the ground in one 64 ms task */
    const m = c.member, id = `${tag}-plot-${i}`, from = fromOf('buildings', m.key), y = heightAt(c.x, c.z);
    const hill = c.hillGrade != null ? { hillGrade: c.hillGrade, hillFacing: c.hillFacing } : hillOfGround(heightAt, c.x, c.z, c.yaw);
    const lotR = c.lot ? lotRect(c) : null;
    if (lotR) { lotR.plot = id; out.lots.push(lotR); }
    out.plots.push({ id, x: r2(c.x), y: r2(y), z: r2(c.z), w: r2(c.w), d: r2(c.d), yaw: +c.yaw.toFixed(3), member: m.key, from, ...hill, ...(c.farm ? { farm: true } : {}), ...(lotR ? { lot: [r2(lotR.x), r2(lotR.z), r2(lotR.w), r2(lotR.d)] } : {}) });
    if (c.f) out.footprints.push({ ...c.f, ...(c.f.style || !specPick ? {} : { style: specPick(i) }), from, plot: id });
    else { const lv = LV(m, c); out.footprints.push({ polygon: rectPoly(c.x, c.z, c.w, c.d, c.yaw), style: m.style, type: m.type, ...(m.district ? { district: m.district } : {}), ...(lv != null ? { levels: lv } : {}), ...(m.use ? { use: m.use } : {}), ...(c.parade || (K.openSpace > 0 && c.dC < 0.42 && (c.street === 'high' || c.street === 'main' || c.street === 'boulevard') && ['apartment', 'terrace', 'shop', 'house'].includes(m.type)) ? { groundFloor: 'shop' } : {}), ...(K.variants > 1 ? { variant: c.variant ?? 0 } : {}), ...(m.knobs ? { knobs: m.knobs } : {}), from, plot: id }); }
  }
  if (out.hero) out.footprints.push({ polygon: rectPoly(out.hero.x, out.hero.z, out.hero.w, out.hero.d, out.hero.yaw), style: out.hero.style, type: out.hero.type, from: out.hero.from, hero: true });
  await slice('footprints');
  // streets with no plot along them shrink to the plots they serve (a thin village keeps its own length of road)
  if (layout !== 'district' && out.plots.length) {
    const NG = 40, ng = new Map(), nk = (i, j) => i * 73856093 ^ j * 19349663; for (const p of out.plots) { const k = nk(Math.floor(p.x / NG), Math.floor(p.z / NG)); (ng.get(k) ?? ng.set(k, []).get(k)).push(p); }   /* a hash grid (the street trim was every street point x every plot) */
    const nearPlot = (x, z) => { const i = Math.floor(x / NG), j = Math.floor(z / NG); for (let a2 = i - 1; a2 <= i + 1; a2++) for (let b2 = j - 1; b2 <= j + 1; b2++) for (const p of ng.get(nk(a2, b2)) ?? []) if (Math.hypot(p.x - x, p.z - z) < 34) return true; return false; };
    const near = (x, z) => nearPlot(x, z) || squares.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + 20) || (out.hero && Math.hypot(out.hero.x - x, out.hero.z - z) < 40);
    out.streets = streets.map((st) => { const ok = st.line.map((p) => near(p[0], p[1])); const a = ok.indexOf(true), b = ok.lastIndexOf(true); return a < 0 ? null : { ...st, line: st.line.slice(Math.max(0, a - 1), Math.min(st.line.length, b + 2)) }; }).filter((s) => s && s.line.length >= 2);
    // the farms' tracks
    const farmsL = out.plots.filter((p) => p.farm), SG = 45, sg = new Map(), sgk = (i, j) => i * 73856093 ^ j * 19349663;   /* a hash of the street points (every farm looked at every street point) */
    if (farmsL.length) for (const st of out.streets) for (const q of st.line) { const k = sgk(Math.floor(q[0] / SG), Math.floor(q[1] / SG)); (sg.get(k) ?? sg.set(k, []).get(k)).push(q); }
    for (const p of farmsL) { let best = null, bd = 90; const ci = Math.floor(p.x / SG), cj = Math.floor(p.z / SG); for (let i = ci - 2; i <= ci + 2; i++) for (let j = cj - 2; j <= cj + 2; j++) for (const q of sg.get(sgk(i, j)) ?? []) { const dd = Math.hypot(q[0] - p.x, q[1] - p.z); if (dd < bd) { bd = dd; best = q; } } if (best && bd > 8) out.streets.push({ line: [[r2(p.x), r2(p.z)], best], width: 3, kind: 'alley', track: true }); }
  }

  await slice('plots');
  /*
 * THE GROUND, under the town as it was just planned
 * (settle-ground.js groundOf: one ground round its footprints, or a floor per building). The plots, details and greenery after this stand on it; its strokes (out.ground) go on the scene's land (web/build-settle-ground.js)
 */
  let ground = null; if (DL.ground === 'level' || DL.ground === 'own') { const SG = await import('./settle-ground.js'), wetLand = o.land ? dryIn?.water ?? null : null;
    ground = await SG.groundOf(DL, { footprints: out.footprints, streets: out.streets, baseAt: heightAt, ownAt: spec?.heightAt ?? null, dry: wetLand, slice });
    if (ground?.footprints) { out.footprints = ground.footprints; delete ground.footprints; }   /* on a hill its large plain buildings step down it (stepFootprints) */
    if (ground) { heightAt = ground.heightAt; out.heightAt = heightAt; let n = 0; for (const p of out.plots) { p.y = r2(heightAt(p.x, p.z)); if (p.hillGrade != null || p.hillFacing != null) { delete p.hillGrade; delete p.hillFacing; Object.assign(p, hillOfGround(heightAt, p.x, p.z, p.yaw)); } if ((++n & 15) === 0) await slice('ground plots'); }
      if (dryIn) { const w0 = dryIn.water ?? dryIn, d0 = dryIn, [gx, gz] = ground.centre; dryIn = Object.assign((x, z) => (Math.hypot(x - gx, z - gz) <= ground.r ? w0(x, z) : d0(x, z)), { water: w0 }); } } await slice('ground'); }
  // ---- 5. DETAILS (walls, fences, hedges, gardens round plots; lamps along streets; benches and wells on squares; a town wall) ----
  const dk = K.details, dl = L('details')[0]?.mix ?? [];
  const SI2 = streetIndex(out.streets), fpRects = out.plots.map((p) => ({ x: p.x, z: p.z, w: p.w, d: p.d, yaw: p.yaw }));
  /* a 24 m hash grid (the plan's plots are in the thousands in a big city: the loop over every plot per lamp and garden was the plan's second cost) */
  const IG = 24, igrid = new Map(), ik = (i, j) => i * 73856093 ^ j * 19349663;
  for (const r of fpRects) { const e = Math.hypot(r.w, r.d) / 2 + 0.4; for (let i = Math.floor((r.x - e) / IG); i <= Math.floor((r.x + e) / IG); i++) for (let j = Math.floor((r.z - e) / IG); j <= Math.floor((r.z + e) / IG); j++) { const k = ik(i, j); (igrid.get(k) ?? igrid.set(k, []).get(k)).push(r); } }
  const inLot = (x, z) => { for (const r of igrid.get(ik(Math.floor(x / IG), Math.floor(z / IG))) ?? []) { const c = Math.cos(r.yaw), s = Math.sin(r.yaw), u = (x - r.x) * c + (z - r.z) * s, v = -(x - r.x) * s + (z - r.z) * c; if (Math.abs(u) < r.w / 2 + 0.3 && Math.abs(v) < r.d / 2 + 0.3) return true; } return false; };
  const spaceHit = (x, z) => (out.spaceRects ?? []).some((h) => h.sd(x, z) < h.margin * 0.5);   /* no lamp or bench inside a heavier thing standing in the town */
  const det = (m, x, z, yaw, extra = {}) => spaceHit(x, z) || (dryIn && !dryIn(x, z)) ? null : out.details.push({ kind: m.kind, preset: m.preset ?? null, ...(m.need ? { need: m.need } : {}), x: r2(x), y: r2(heightAt(x, z)), z: r2(z), yaw: +yaw.toFixed(3), from: fromOf('details', m.kind), ...extra });
  for (const m of dl) {
    if (m.at === 'street') {
      const every = (m.every ?? 25) / Math.max(0.05, dk);
      for (const st of out.streets) { if (st.track || (m.kinds && !m.kinds.includes(st.kind))) continue; const cum = cumOf(st.line); let side = 1;
        for (let t = every * 0.5; t < cum.at(-1); t += every) { const p = polyAt(st.line, cum, t), off = st.width / 2 + Math.max(0.6, (PAVEMENT[st.kind] ?? 0) * 0.7), x = p.x - p.tz * off * side, z = p.z + p.tx * off * side; if (!inLot(x, z)) det(m, x, z, Math.atan2(p.tz, p.tx) + (side > 0 ? Math.PI / 2 : -Math.PI / 2)); side = -side; } }
    } else if (m.at === 'plot' || m.at === 'door') {
      out.plots.forEach((p) => { if (hash2(p.x, p.z, m.kind.length * 7 + 1) > (m.ratio ?? 0.3) * dk) return;
        const c = Math.cos(p.yaw), s = Math.sin(p.yaw), toStreet = SI2.dist(p.x - s * (p.d / 2 + 2), p.z + c * (p.d / 2 + 2)) < SI2.dist(p.x + s * (p.d / 2 + 2), p.z - c * (p.d / 2 + 2)) ? -1 : 1;
        if (m.at === 'door') { const x = p.x + (-s) * (p.d / 2 + 0.7) * -toStreet + c * p.w * 0.3, z = p.z + c * (p.d / 2 + 0.7) * -toStreet + s * p.w * 0.3; if (SI2.clear(x, z, 0.2)) det(m, x, z, p.yaw); return; }
        // a garden behind the house (away from its street), walled or fenced on three sides when it stays clear of streets and other plots
        const gd = 4 + spread * 10 + hash2(p.z, p.x, 3) * 4, back = toStreet, go = p.d / 2 + 0.6 + gd / 2, gx = p.x + (-s) * go * back, gz = p.z + c * go * back;
        const g = { x: gx, z: gz, w: p.w, d: gd, yaw: p.yaw }; if (!rectSamples(g).every(([x, z]) => SI2.clear(x, z, 0.3) && inA(x, z) && !inLot(x, z) && !spaceHit(x, z))) return;
        const poly = rectPoly(gx, gz, p.w, gd, p.yaw); out.gardens.push(poly);
        const far = rectSamples(g).slice(1, 5); det(m, gx, gz, p.yaw, { line: far.map(([x, z]) => [r2(x), r2(z)]), garden: out.gardens.length - 1 }); });
    } else if (m.at === 'square') {
      for (const q of squares) { if (q.round || q.open) continue; const n = Math.max(0, Math.round((m.count ?? 1) * dk)); for (let k = 0; k < n; k++) { const a = ang0 + (k / Math.max(1, n)) * TAU + (m.kind === 'well' ? 0 : 0.4), rr = m.kind === 'well' && !q.green ? Math.min(3, q.r * 0.2) : q.r * 0.8, x = q.x + Math.cos(a) * rr, z = q.z + Math.sin(a) * rr; if (!inLot(x, z) && SI2.clear(x, z, 0.8) && (!out.hero || Math.hypot(x - out.hero.x, z - out.hero.z) > Math.max(out.hero.w, out.hero.d) / 2 + 2)) det(m, x, z, a + Math.PI); } }
    } else if (m.at === 'ring' && m.kind === 'citywall' && dk > 0 && layout !== 'district' && hash2(seed, 1, 5) < (m.ratio ?? 1)) {
      // a town wall round the plots: towers and wall stretches (the building engine's citywall, walltower and gatehouse types), gates where the main streets leave
      /* on a land-clipped site (o.land) the wall rings the lots that stand (their middle, not the plan's), and a stretch that would stand in the water or the sea's edge is left out */
      const WC = dryIn && out.plots.length ? { x: out.plots.reduce((a, p) => a + p.x, 0) / out.plots.length, z: out.plots.reduce((a, p) => a + p.z, 0) / out.plots.length } : C, wetAt = dryIn ? (dryIn.water ?? dryIn) : null;
      let rw = 0; for (const p of out.plots) if (!p.farm) rw = Math.max(rw, Math.hypot(p.x - WC.x, p.z - WC.z) + Math.max(p.w, p.d) / 2 + 6);
      const D = await loadDistrict(), n = Math.max(8, Math.round(TAU * rw / 40)), path = []; for (let k = 0; k < n; k++) { const a = (k / n) * TAU, rr = rw * (1 + 0.08 * (vnoise(Math.cos(a) * 2, Math.sin(a) * 2, 1, seed) - 0.5)); path.push([r2(WC.x + Math.cos(a) * rr), r2(WC.z + Math.sin(a) * rr)]); }
      const gates = []; for (const st of out.streets.filter((s) => s.main)) { const e = st.line.at(-1), a = (Math.atan2(e[1] - WC.z, e[0] - WC.x) + TAU) % TAU; gates.push(Math.floor(a / TAU * n) % n); }
      const wallStyle = getStyle(members[0]?.style)?.types?.includes('citywall') ? members[0].style : 'medieval';
      let wallCut = 0; for (const f of D.fortLine(path, { closed: true, every: 40, style: wallStyle, gates, centre: [WC.x, WC.z] })) { if (wetAt && !f.polygon.every((p) => wetAt(p[0], p[1]))) { wallCut++; continue; } out.footprints.push({ ...f, from: fromOf('details', 'citywall') }); }
      out.wall = { r: r2(rw), gates: gates.length, ...(wallCut ? { cut: wallCut } : {}) };
    }
  }

  await slice('details');
  // ---- 6. GREENERY (forest carpet layers over masks that keep out of buildings, streets and squares) ---------------------
  const gk = K.greenery, gl = L('greenery')[0]?.layers ?? [];
  const GK = K.gardens;
  if ((gk > 0 && gl.length) || GK > 0 || open.length) {
    const RR = R * 1.5, cs = Math.max(GK > 0 ? 1.5 : 2, RR * 2 / (GK > 0 ? 1400 : 700)), N = Math.ceil(RR * 2 / cs), occ = new Uint8Array(N * N), gar = new Uint8Array(N * N), ox = B.cx - RR, oz = B.cz - RR;
    const mark = (G, r, pad) => { const ext = Math.hypot(r.w, r.d) / 2 + pad, c = Math.cos(r.yaw), s = Math.sin(r.yaw); for (let i = Math.max(0, Math.floor((r.x - ext - ox) / cs)); i <= Math.min(N - 1, Math.floor((r.x + ext - ox) / cs)); i++) for (let j = Math.max(0, Math.floor((r.z - ext - oz) / cs)); j <= Math.min(N - 1, Math.floor((r.z + ext - oz) / cs)); j++) { const x = ox + (i + 0.5) * cs - r.x, z = oz + (j + 0.5) * cs - r.z, u = x * c + z * s, v = -x * s + z * c; if (Math.abs(u) < r.w / 2 + pad && Math.abs(v) < r.d / 2 + pad) G[j * N + i] = 1; } };
    { let n = 0; for (const p of out.plots) { mark(occ, p, 2); if ((++n & 31) === 0) await slice('mark plots'); } } if (out.hero) mark(occ, { ...out.hero, w: out.hero.w + 8, d: out.hero.d + 8 }, 2);
    for (const h of out.spaceRects ?? []) { const [hx, hz, hr] = h.box; mark(occ, { x: hx, z: hz, w: hr * 2, d: hr * 2, yaw: 0 }, h.margin); }   /* the town's trees keep out of a heavier thing standing in it */
    for (const f of out.footprints.filter((f) => !f.plot && !f.hero)) { const xs = f.polygon.map((p) => p[0]), zs = f.polygon.map((p) => p[1]); mark(occ, { x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...zs) + Math.max(...zs)) / 2, w: Math.max(...xs) - Math.min(...xs), d: Math.max(...zs) - Math.min(...zs), yaw: 0 }, 2); }
    await slice('mark plots');
    for (const st of out.streets) for (let i = 0; i < st.line.length - 1; i++) { const a = st.line[i], b = st.line[i + 1], L2 = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L2 > 0) mark(occ, { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, w: L2, d: st.width + 2 * ((PAVEMENT[st.kind] ?? 0) + 1), yaw: Math.atan2(b[1] - a[1], b[0] - a[0]) }, 0); await slice('mark streets'); }
    for (const q of squares) if (!q.green) mark(occ, { x: q.x, z: q.z, w: q.r * 2, d: q.r * 2, yaw: 0 }, 0);
    await slice('mark streets');
    for (const g of out.gardens) { const xs = g.map((p) => p[0]), zs = g.map((p) => p[1]), c = [(xs[0] + xs[2]) / 2, (zs[0] + zs[2]) / 2], w = Math.hypot(g[1][0] - g[0][0], g[1][1] - g[0][1]), d = Math.hypot(g[3][0] - g[0][0], g[3][1] - g[0][1]); mark(gar, { x: c[0], z: c[1], w: Math.max(0.5, w - 1.5), d: Math.max(0.5, d - 1.5), yaw: Math.atan2(g[1][1] - g[0][1], g[1][0] - g[0][0]) }, 0); }
    await slice('mark gardens');
    if (GK > 0) { let n = 0; for (const Lt of out.lots) { mark(gar, Lt, 0); if ((++n & 31) === 0) await slice('mark gardens'); } }
    for (const sp of open) if (sp.lawn) { if (sp.type === 'roundabout') mark(gar, { x: sp.x, z: sp.z, w: sp.centreR * 1.5, d: sp.centreR * 1.5, yaw: 0 }, 0); else mark(gar, sp, 0); }
    for (const sp of open) if (sp.paved || sp.type === 'park') mark(occ, sp.paved ? sp : { x: sp.x, z: sp.z, w: 0.1, d: 0.1, yaw: 0 }, 0);   /* every lot's ground is garden (the buildings and streets are in occ, which wins) */
    const cell = (G, x, z) => { const i = Math.floor((x - ox) / cs), j = Math.floor((z - oz) / cs); return i < 0 || j < 0 || i >= N || j >= N ? 0 : G[j * N + i]; };
    let rTown = 0; for (const p of out.plots) if (!p.farm) rTown = Math.max(rTown, Math.hypot(p.x - C.x, p.z - C.z)); rTown = Math.max(rTown, R * 0.4);
    /*
 * the masks are read per tuft every frame the carpets make cells, and dryIn costs five heightAt reads and the rivers'
 * test (the Japanese village: 11 % of a 130 ms frame in dry, 7.5 % in river.js). The dry test is now memoised on the occupancy grid (cs, 2 m or more), each cell asked once; outside it, asked as before.
 */
    const dryM = dryIn ? new Uint8Array(N * N) : null, dryC = !dryIn ? null : !SETTLE_FAST.memoDry ? dryIn : (x, z) => { const i = Math.floor((x - ox) / cs), j = Math.floor((z - oz) / cs); if (i < 0 || j < 0 || i >= N || j >= N) return dryIn(x, z); const k = j * N + i; let v = dryM[k]; if (!v) v = dryM[k] = dryIn(ox + (i + 0.5) * cs, oz + (j + 0.5) * cs) ? 1 : 2; return v === 1; };
    const atC = dryC ? ((at1) => (x, z) => (dryC(x, z) ? at1(x, z) : 0))(atOpen) : A.at;
    const where = {
      around: (x, z) => { const d = Math.hypot(x - C.x, z - C.z); return cell(occ, x, z) || cell(gar, x, z) || (dryC && !dryC(x, z)) ? 0 : smooth(rTown * 0.9, rTown * 1.15 + 10, d) * (1 - smooth(RR * 0.85, RR, d)); },
      everywhere: (x, z) => (cell(occ, x, z) || Math.hypot(x - B.cx, z - B.cz) > RR ? 0 : Math.max(atC(x, z), 0.001)),
      gardens: (x, z) => (cell(gar, x, z) && !cell(occ, x, z) && (!dryC || dryC(x, z)) ? 1 : 0),
      beds: (x, z) => (cell(gar, x, z) && !cell(occ, x, z) && (!dryC || dryC(x, z)) ? smooth(0.6, 0.74, vnoise(x, z, 7, seed + 61)) : 0),   /* flower beds: patches inside the lawns */
    };
    const layers = [];
    /* with the gardens knob the lots' own garden replaces a preset's garden trees (their species still choose ours) */
    const gardenMix = GK > 0 ? gl.find((g) => g.where === 'gardens' && (g.role === 'canopy' || g.role === 'understorey') && typeof g.mix === 'string') : null;
    gl.forEach((g, k) => {
      if (GK > 0 && g.where === 'gardens' && (g.role === 'canopy' || g.role === 'understorey')) return;
      const at = where[g.where ?? 'around'] ?? where.around, bounds = { cx: B.cx, cz: B.cz, r: RR }, dens = (g.density ?? 1) * gk;
      if (g.forest) { const F = FOREST_PRESETS.find((p) => p.id === g.forest); for (const fl of F?.layers ?? []) layers.push({ ...fl, density: (fl.density ?? 1) * dens, area: { kind: 'mask', at, bounds }, tag: `${tag}-green-${k}`, seed: seed * 31 + k * 7 + layers.length }); }
      else layers.push({ ...g, density: dens, area: { kind: 'mask', at, bounds }, tag: `${tag}-green-${k}`, seed: seed * 31 + k * 7 + layers.length });
    });
    const clim = P.climate ?? spec?.climate ?? 'temperate', dryClim = /med|dry|arid|desert|coastal|tropic/.test(clim);
    if (GK > 0 || open.length) {
      const bounds = { cx: B.cx, cz: B.cz, r: RR }, GKK = GK > 0 ? GK : 0.8;
      layers.push({ role: 'ground', mix: dryClim ? 'grass' : 'grass with some daisy', density: GKK, area: { kind: 'mask', at: where.gardens, bounds }, tag: tag + '-garden-lawn', seed: seed * 31 + 901 });
      layers.push({ role: 'ground', mix: 'poppy with some daisy', density: 0.55 * GKK, area: { kind: 'mask', at: where.beds, bounds }, tag: tag + '-garden-beds', seed: seed * 31 + 902 });
    }
    await slice('greenery masks');
    out.greenery = planLayers({ seed, heightAt, layers, canopyKey: o.canopyKey ?? false });
    out.greenery.masks = where;
    if (GK > 0) {
      /*
 * GARDEN PLANTS: instanced, never per-object meshes, nearest the middle first inside gardenCap. A tree or two by the lot's spare ground (more out in the suburbs), a hedge along the street side and one side
 * of some lots (more out in the suburbs, with a gap for the gate). Species: the preset's own garden canopy when it has one, else the climate's. They keep out of every cell the buildings and streets mark.
 */
      const CLIM = { cold: 'birch with some spruce and rowan', temperate: 'birch with some cherry and maple and linden', humid: 'cherry with some maple and birch', dry: 'olive with some cypress and lentisk' }, words = typeof gardenMix?.mix === 'string' ? gardenMix.mix : CLIM[dryClim ? 'dry' : /cold/.test(clim) ? 'cold' : /humid/.test(clim) ? 'humid' : 'temperate'];
      const mixT = mixFromWords(words).filter((m) => m.id !== 'hawthorn' || true), tot = mixT.reduce((a, m) => a + m.ratio, 0) || 1;
      const pickSp = (h) => { let r = h * tot; for (const m of mixT) { r -= m.ratio; if (r <= 0) return m.id; } return mixT.at(-1)?.id ?? 'birch'; };
      let budget = K.gardenCap, nT = 0, nH = 0, free = 0, lotA = 0, gLots = 0, gVac = 0; const list = [], order = out.lots.slice().sort((a, b) => a.dC - b.dC), tag2 = tag + '-garden';
      for (const Lt of order) {
        if ((gLots & 63) === 0) await slice('garden plants');
        const c = Math.cos(Lt.yaw), sn = Math.sin(Lt.yaw), W = (u, v) => [Lt.x + u * c - v * sn, Lt.z + u * sn + v * c], bA = Lt.b ? Lt.b[2] * Lt.b[3] : 0, fr = Math.max(0, Lt.w * Lt.d - bA);
        free += fr; lotA += Lt.w * Lt.d; gLots++; if (!Lt.b) gVac++;
        if (budget <= 0) continue;
        const sub = smooth(0.2, 1, Lt.dC), perTree = lerp(230, 95, sub), want = fr / perTree * GK, nt = Math.floor(want) + (hash2(Lt.x, Lt.z, seed + 51) < want - Math.floor(want) ? 1 : 0);
        const bu = Lt.b ? (Lt.b[0] - Lt.x) * c + (Lt.b[1] - Lt.z) * sn : 0, bv = Lt.b ? -(Lt.b[0] - Lt.x) * sn + (Lt.b[1] - Lt.z) * c : 0;
        const inB = (u, v, pad) => Lt.b && Math.abs(u - bu) < Lt.b[2] / 2 + pad && Math.abs(v - bv) < Lt.b[3] / 2 + pad;
        const mine = [];
        for (let k = 0; k < nt && budget > 0; k++) for (let tr = 0; tr < 5; tr++) {
          const u = (hash2(Lt.x + k, Lt.z, seed + 52 + tr) - 0.5) * (Lt.w - 3), v = (hash2(Lt.z, Lt.x + k, seed + 53 + tr) - 0.5) * (Lt.d - 3), sc = 0.55 + 0.4 * hash2(Lt.x, Lt.z + k, seed + 54), [x, z] = W(u, v);
          if (inB(u, v, 2.5 + 2 * sc) || cell(occ, x, z) || (dryC && !dryC(x, z)) || mine.some((q) => Math.hypot(q[0] - u, q[1] - v) < 4.5 * sc + 1.5)) continue;
          mine.push([u, v]); list.push({ species: pickSp(hash2(x, z, seed + 55)), x: r2(x), y: r2(heightAt(x, z)), z: r2(z), scale: +sc.toFixed(2), yaw: +(hash2(z, x, 7) * 6.283).toFixed(3), seed: 1 + Math.floor(hash2(x, z, 9) * 1e6), layer: 'canopy', tag: tag2 }); budget--; nT++; break;
        }
        if (hash2(Lt.z, Lt.x, seed + 56) < GK * (0.3 + 0.45 * sub)) {
          const hs = 2.4, side = hash2(Lt.x, Lt.z, seed + 57) < 0.5 ? 1 : -1, gate = hash2(Lt.z, Lt.x, seed + 58) * Lt.w, fv = Lt.fs * (Lt.d / 2 - 0.7), edges = [];
          if (hash2(Lt.x, Lt.z, seed + 59) < 0.6) for (let u = -Lt.w / 2 + 1; u <= Lt.w / 2 - 1; u += hs) if (Math.abs(u + Lt.w / 2 - gate) > 1.6) edges.push([u, fv]);
          for (let v = -Lt.d / 2 + 1; v <= Lt.d / 2 - 1; v += hs) edges.push([side * (Lt.w / 2 - 0.7), v]);
          for (const [u, v] of edges) { const [x, z] = W(u, v); if (budget <= 0) break; if (inB(u, v, 1) || !cell(gar, x, z) || (dryC && !dryC(x, z))) continue;
            list.push({ species: 'hedge', x: r2(x), y: r2(heightAt(x, z)), z: r2(z), scale: +(0.5 + 0.18 * hash2(x, z, seed + 60)).toFixed(2), yaw: +(hash2(z, x, 8) * 6.283).toFixed(3), seed: 1 + Math.floor(hash2(x, z, 10) * 1e6), layer: 'understorey', tag: tag2 }); budget--; nH++; }
        }
      }
      for (const t of list) out.greenery.trees.push(t);
      for (const sp of open) for (const q of sp.plants ?? []) out.greenery.trees.push({ species: q.species, x: q.x, y: r2(heightAt(q.x, q.z)), z: q.z, scale: q.scale, yaw: +(hash2(q.z, q.x, 12) * 6.283).toFixed(3), seed: 1 + Math.floor(hash2(q.x, q.z, 13) * 1e6), layer: q.layer ?? 'canopy', tag: tag + '-open' });
      /* garden coverage: the spare ground of the lots as a share of the plan's ground (and of the lots), and the same read off the mask grid */
      let gc = 0, ac = 0; for (let q = 0; q < N * N; q++) { if (gar[q] && !occ[q]) gc++; if (gar[q] || occ[q]) ac++; }
      out.gardenStats = { lots: gLots, vacant: gVac, spareM2: Math.round(free), lotM2: Math.round(lotA), coveragePct: +(100 * free / Math.max(1, hectares * 1e4)).toFixed(1), shareOfLotsPct: +(100 * free / Math.max(1, lotA)).toFixed(1), gridGardenPct: +(100 * gc * cs * cs / Math.max(1, hectares * 1e4)).toFixed(1), trees: nT, hedges: nH, capped: budget <= 0, cap: K.gardenCap, cell: +cs.toFixed(2) };
    }
  }

  /*
 * THE HOOK FOR THE STREET KIT: plan.kerbs = [{ street (index into plan.streets), kind, side: 1 | -1, line }] the two kerb edges of every street (the road's own width, in the plan's metres);
 * plan.lots = [{ x, z, w, d, yaw, plot?, street, vacant?, front: [[x, z], [x, z]] }] every lot with its frontage on the pavement side (a vacant lot is a gap between houses). Props go along these, never from here.
 */
  out.kerbs = []; out.streets.forEach((st, si) => { if (st.kind === 'stairs' || st.track) return; for (const sd of [1, -1]) { const line = st.line.map((p, i) => { const a = st.line[Math.max(0, i - 1)], b = st.line[Math.min(st.line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [r2(p[0] - (b[1] - a[1]) / l * st.width / 2 * sd), r2(p[1] + (b[0] - a[0]) / l * st.width / 2 * sd)]; }); out.kerbs.push({ street: si, kind: st.kind, side: sd, line }); } });
  if (OS > 0) for (const Lt of out.lots) if (Lt.vacant && Lt.w >= 7 && Lt.d >= 8 && hash2(Lt.x, Lt.z, seed + 71) < 0.45 * OS + 0.2) { const c = Math.cos(Lt.yaw), sn = Math.sin(Lt.yaw), W2 = (u, v) => [Lt.x + u * c - v * sn, Lt.z + u * sn + v * c], [bx, bz] = W2(0, -Lt.fs * Lt.d * 0.12), [tx, tz] = W2(Lt.w * 0.18, Lt.fs * Lt.d * 0.1); Lt.pocket = true;
    open.push({ type: 'pocket', x: r2(Lt.x), z: r2(Lt.z), w: r2(Lt.w), d: r2(Lt.d), yaw: +Lt.yaw.toFixed(3), lawn: true, items: [{ kind: 'bench', lib: BENCH, fit: 1.7, x: r2(bx), z: r2(bz), yaw: +(Lt.yaw + (Lt.fs > 0 ? 0 : Math.PI)).toFixed(3) }], plants: [{ species: hash2(tx, tz, seed + 72) < 0.5 ? 'cherry' : 'linden', x: r2(tx), z: r2(tz), scale: 0.6, layer: 'canopy' }] }); }
  for (const Lt of out.lots) { const c = Math.cos(Lt.yaw), sn = Math.sin(Lt.yaw), v = Lt.fs * Lt.d / 2; Lt.front = [-Lt.w / 2, Lt.w / 2].map((u) => [r2(Lt.x + u * c - v * sn), r2(Lt.z + u * sn + v * c)]); Lt.x = r2(Lt.x); Lt.z = r2(Lt.z); Lt.w = r2(Lt.w); Lt.d = r2(Lt.d); delete Lt.dC; }
  const variantStats = () => { const n = {}; let tot = 0; for (const q of out.footprints) { if (q.hero || q.variant == null) continue; const k = q.style + '/' + q.type + '#' + q.variant; n[k] = (n[k] ?? 0) + 1; tot++; } const ks = Object.keys(n); return { used: ks.length, largestShare: tot ? +(Math.max(...Object.values(n)) / tot).toFixed(4) : 0, of: tot }; };
  const openStats = () => { const by = { square: 0, park: 0, pocket: 0, roundabout: 0, parade: out.footprints.filter((q) => q.groundFloor === 'shop').length }, sp = {}; let pl = 0; for (const q of open) { by[q.type]++; for (const p of q.plants ?? []) { pl++; sp[p.species] = (sp[p.species] ?? 0) + 1; } } for (const t of out.greenery?.trees ?? []) if (t.tag?.endsWith('-garden')) sp[t.species] = (sp[t.species] ?? 0) + 1; return { ...by, junctions: out.junctions.length, plants: pl, species: sp }; };
  // ---- 7. STYLE MIX, WEAR, LEVEL OF DETAIL, STATS, LEDGER ----------------------------------------------------------------
  const sm = new Map(); for (const f of out.footprints) if (f.style) sm.set(f.style, (sm.get(f.style) ?? 0) + 1);
  out.styleMix = [...sm].map(([style, weight]) => ({ style, weight }));
  /* 13 districts threw "reading 'style'" when drawn): a district whose footprints name no style (Tuscan, Paris, the medina...) keeps the district's own mix */
  if (!out.styleMix.length && spec?.styleMix) out.styleMix = Array.isArray(spec.styleMix) ? spec.styleMix : Object.entries(spec.styleMix).map(([style, weight]) => ({ style, weight }));
  out.streetStyle = streetStyleOf({ ...(spec?.streetStyle ?? {}), ...(P.streetStyle ?? {}) }, DL);
  /* the District playground's Height on a settlement's own lots (a district's own plan took it in applyDistrictSpec); its choices and ground ride on the plan */
  { const k = Number.isFinite(+DL.storeys) ? +DL.storeys : 1; if (k !== 1 && layout !== 'district') for (const f of out.footprints) { if (f.hero || /wall|gate|tower$/.test(f.type ?? '')) continue; if (f.levels != null) f.levels = Math.max(1, Math.round(f.levels * k)); else f.levelsScale = k; } }
  out.district = Object.keys(DL).length ? { ...DL } : null;
  out.ground = ground ? (({ heightAt: _h, ...g }) => g)(ground) : null; out.climate = P.climate ?? spec?.climate ?? 'temperate';
  out.age = K.age; out.care = +(1 - K.wear).toFixed(2);
  out.lod = { lodNear: K.lodNear ?? Math.round(lerp(75, 55, growth)), lodFar: K.lodFar ?? Math.round(lerp(240, 200, growth) + R * 0.15), cellSize: Math.round(lerp(40, 96, growth)) };
  const byMember = {}; for (const p of out.plots) byMember[p.member] = (byMember[p.member] ?? 0) + 1;
  const lvls = out.footprints.map((f) => f.levels).filter((v) => v != null), nB = out.footprints.length, trees = out.greenery?.trees?.length ?? 0;
  /* the CPU estimate; the drawing's own d.stats replaces it */
  const tw = out.footprints.filter((f) => TOWER_TYPES.test(f.type ?? '')).length, bEq = nB + tw * 3;
  /* what a camera standing in the middle draws (the drawing's three levels of detail: near inside lodNear, mid inside lodFar, far massing beyond), the number that matters for speed; the three totals above assume every building near */
  let triMid = 0; for (const f of out.footprints) { const n = f.polygon.length, fx = f.polygon.reduce((a, p) => a + p[0], 0) / n, fz = f.polygon.reduce((a, p) => a + p[1], 0) / n, dd = Math.hypot(fx - C.x, fz - C.z); triMid += (TOWER_TYPES.test(f.type ?? '') ? 4 : 1) * (dd < out.lod.lodNear ? 2490 : dd < out.lod.lodFar ? 330 : 250); }
  out.stats = { plots: out.plots.length, wanted: layout === 'district' && o.knobs?.density == null ? cands.length : target, asked: layout === 'district' && o.knobs?.density == null ? cands.length : asked, candidates: cands.length, buildings: nB, hectares: +hectares.toFixed(2), density: +(out.plots.length / Math.max(0.01, hectares)).toFixed(1),
    open: openStats(), variants: variantStats(), lots: out.lots.length, vacantLots: out.lots.filter((l) => l.vacant).length, garden: out.gardenStats ?? null, levels: lvls.length ? { mean: +(lvls.reduce((a, b) => a + b, 0) / lvls.length).toFixed(1), max: Math.max(...lvls) } : null, byMember, streets: out.streets.length, details: out.details.length, gardens: out.gardens.length, trees,
    estimate: { instances: nB + out.details.length + trees, trianglesNear: Math.round(bEq * 2490), trianglesMid: Math.round(bEq * 330), trianglesFar: Math.round(bEq * 250), trianglesAtMiddle: Math.round(triMid), drawCells: Math.ceil((Math.PI * R * R) / out.lod.cellSize ** 2) }, planMs: +(((globalThis.performance ?? Date).now() - t0)).toFixed(0), ...(COOP ? { yields: ySlices.n, longestSliceMs: +ySlices.longest.toFixed(0), longestAt: ySlices.at } : {}) };
  if (o.scene) {
    const LG = await import('../lens/ledger.js');
    LG.set(o.scene, `settlement.${tag}.plan`, { preset: P.id, layout, knobs: K, area: AR, centre: { x: r2(C.x), z: r2(C.z) } }, 'settlement', 'planned');
    LG.set(o.scene, `settlement.${tag}.plots`, { count: out.plots.length, hectares: out.stats.hectares, density: out.stats.density, from: fromOf('plots'), plots: out.plots.map((p) => [p.x, p.z, p.w, p.d, p.yaw, p.member]) }, 'settlement', 'planned');
    LG.set(o.scene, `settlement.${tag}.buildings`, { count: nB, byMember, from: fromOf('buildings') }, 'settlement', 'planned');
    if (out.hero) LG.set(o.scene, `settlement.${tag}.hero`, out.hero, 'settlement', 'planned');
  }
  return out;
}

/** draw a settlement: the plan's buildings and streets through the district engine (createTown: merged cells, near / mid / far levels, the far as simple massing), its wear on the shared Age and Wear
 *  layer; trees, ground cover and details stay plans for the host's forest stack and Add (o.placeDetail(item) and o.placeTrees(greenery) draw them when given). env: { THREE, TSL, renderer } */
export async function createSettlement(env, o = {}) {
  const plan = o.plan ?? await planSettlement(o), T = await import('../recipes/building-district.js'), PK = await import('../recipes/building-packs.js');
  PK.setTownWear({ age: plan.age, care: plan.care });
  const parks = plan.parks.map((polygon) => ({ polygon, use: 'park' }));
  const town = await T.createTown(env, { footprints: [...plan.footprints, ...parks], streets: plan.streets, heightAt: plan.heightAt, styleMix: plan.styleMix, streetStyle: plan.streetStyle, climate: plan.climate, care: plan.care,
    seed: plan.knobs.seed, ...plan.lod, terrain: o.terrain ?? false, cooperative: o.cooperative === true, stream: o.stream ? { seed: plan.knobs.seed, params: { preset: plan.preset, knobs: plan.knobs, layout: plan.layout, n: plan.footprints.length }, ...(o.stream === true ? {} : o.stream) } : null /* the city streams near-first (city-rings.js); params is the cache key's plan */, terrain: o.terrain ?? false /* no square slab under a settlement; the host's land is the ground, buildings stand on their own stepped bases */, water: o.water, people: o.people, peopleKnobs: o.peopleKnobs, weather: o.weather, shadowLight: o.shadowLight, sun: o.sun /* the host's sun, read only (one light) */ });
  town.group.name = 'settlement: ' + plan.name;
  if (plan.district && (+plan.district.night > 0 || +plan.district.wet > 0)) town.set({ night: +plan.district.night || 0, wet: +plan.district.wet || 0 });   /* the District playground's evening and wet streets */
  if (o.placeDetail) for (const d of plan.details) o.placeDetail(d);
  if (o.placeTrees && plan.greenery) o.placeTrees(plan.greenery);
  return { id: 'settlement', plan, town, group: town.group, get stats() { return { ...plan.stats, drawn: town.stats }; }, get streaming() { return town.streaming; }, flushStream: () => town.flushStream(), update: (camera, now, frameMs) => town.update(camera, now, frameMs), set: (k) => town.set(k), setTime: (n) => town.setTime(n), dispose: () => town.dispose() };
}

// ===== THE VILLAGE GENERATOR (photo route): Same code, same results. ===== THE SETTLEMENT GENERATOR. Since the arrangement split, settle() is two steps: arrange.js lays the village out as slots with roles (rows of plots along the lanes, squares with their landmark, the windmill ridge, gardens, gaps), and the style's FILL here turns each slot into what this style builds there: a house, a chapel or church, a windmill, garden trees, climbers on the walls. Cycladic fills the 'contour-rows' arrangement (the Chora: wall to wall along narrow winding lanes), Tuscan fills 'hilltop-rings'. Styles are data (SETTLEMENT_STYLES): a new style is a row, never new code. It places, it draws nothing: the route turns the placements into recipes (building, gap-lane, the kept components, botany climbers). Pure JS, no three.js. const v = settle({ heightfield, region, style: 'cycladic', seed: 7 }) heightfield: { heightAt(x, z), level } or land-fit's grid { n, size, hf, level } (centred on 0, 0); region: { x, z, r } or { poly: [[x, z],...] }, optional centre: [x, z] a polygon region (a band the photo measured) is filled from its near edge to its far one, not round its centre; eye: [x, z] (the camera) makes far towns lighter: past 300 m the plots and lanes grow with the distance (fewer, larger merged blocks: twice the size at 470 m, four times at 750 m, six at 1 km) -> { format: a Tuscan run of houses sharing walls is one row (house.row: { n, members, slope }, typology 'row'); landmarks may name a building preset (preset, knobs) placed like a component; the Tuscan town is arrange.js 'hill-town' (main streets on the ridge crests, rows lining every lane back to back, the fan piazza with the town hall and its tower,

export { terrainOf };

/** Styles are data: the arrangement (a pattern of arrange.js and overrides of its layout) and the fill (what stands in each role). A style object may name a `base` and override any group. */
export const SETTLEMENT_STYLES = {
  cycladic: {
    label: 'Cycladic village', arrangement: 'contour-rows', layout: {},
    lanes: { preset: 'preset-gap-lane-cycladic-lane', stepped: 'preset-gap-lane-cycladic-steps', front: 'preset-gap-lane-harbour-walk' },
    house: { storey: 3.0, parapet: 0.5, two: 0.4, three: 0, terrace: 0.85, chapelEvery: 38 },
    building: { recipe: 'building', preset: 'preset-building-greek-island-house', style: 'greek-island', roof: 'terrace', flat: 'flat', massing2: 'topStep', palettes: [['white', 1]], accents: [['blue', 0.72], ['green', 0.18], ['red', 0.1]], tone: [0.88, 0.97], wear: [0.08, 0.32] },
    landmarks: { clearing: { kind: 'chapel', component: 'component-cycladic-chapel' }, ridge: { kind: 'windmill', component: 'component-mykonos-windmill' } },
    greenery: { climber: 'bougainvillea', p: 0.16, trees: [['olive', 0.5], ['fig', 0.3], ['tamarisk', 0.2]] },
  },
  tuscan: {
    label: 'Tuscan hill town', arrangement: 'hill-town', layout: {},
    /*
 * a band a photo measured (a polygon region) is a piece of a town, not a whole one, and its own ridges are rarely in it: the hill
 * route-check's floor is 328;
 */
    band: { arrangement: 'hilltop-rings' },
    lanes: { preset: 'preset-gap-lane-old-lane', stepped: 'preset-gap-lane-old-lane', front: 'preset-gap-lane-old-lane' },
    house: { storey: 3.2, parapet: 0.3, two: 0.5, three: 0.3, terrace: 0.08 },
    /* brick half the rows; ROWS: rowsOf below) */
    building: { recipe: 'building', preset: 'preset-building-tuscan-hill-house', fittings: HOUSE_FITTINGS['tuscan-hill-house'], style: 'italian-town', roof: 'tiled', flat: 'tiled', roofMaterial: 'terracotta', massing2: null, palettes: [['brick', 0.5], ['sandstone', 0.2], ['plaster', 0.2], ['pastel', 0.1]], accents: [['green', 0.5], ['dark', 0.3], ['red', 0.2]], tone: [0.45, 0.8], wear: [0.3, 0.65] },
    rows: { preset: 'preset-building-siena-row', min: 3, max: 8, maxLen: 44, turn: 0.14, level: 0.04, floors: [2, 5] },
    /* the preset by id, knobs over its own dials; a small church on a square slot */
    /*
 * the hill town's civic buildings by slot kind: the Duomo on the summit; the town hall and its tower on the fan's low side (the siena palazzo and the Servi campanile in
 * then only these two ids change); a church at each spur's end, the highest first (San Domenico)
 */
    landmarks: { cathedral: { kind: 'cathedral', recipe: 'building', preset: 'preset-building-siena-duomo' },
      townhall: { kind: 'townhall', recipe: 'building', preset: 'preset-building-siena-palazzo', knobs: { floors: 4 } },
      tower: { kind: 'campanile', recipe: 'building', preset: 'preset-building-siena-servi-campanile', knobs: { top: 'crenels', belfry: 1, lights: 1 } },
      /* Siena's spur ends each carry a friars' church of San Domenico's kind (San Domenico, San Francesco, the Servi, Sant'Agostino): the boldest promontory the full one, the others its variations */
      'ridge-end': [{ kind: 'church', recipe: 'building', preset: 'preset-building-siena-san-domenico' }, { kind: 'church', recipe: 'building', preset: 'preset-building-siena-san-domenico', knobs: { plan: 'aisled', tower: 'side', top: 'spire', belfry: 3, lights: 2 } }, { kind: 'church', recipe: 'building', preset: 'preset-building-siena-san-domenico', knobs: { plan: 'hall', tower: 'side', floors: 3 } }],
      centre: { kind: 'church', recipe: 'building', preset: 'preset-building-siena-san-domenico', knobs: { plan: 'hall', tower: 'side', floors: 3 }, beside: { kind: 'campanile', preset: 'preset-building-siena-servi-campanile', w: 6, d: 6, h: 40 } },
      clearing: { kind: 'church', recipe: 'building', preset: 'preset-building-wayside-chapel', knobs: { palette: 'brick', tone: 0.9, wear: 0.5 } } },
    greenery: { climber: 'vine', p: 0.05, trees: [['cypress', 0.5], ['olive', 0.5]] },
  },
};
SETTLEMENT_STYLES['tuscan-hill-town'] = SETTLEMENT_STYLES.tuscan;
/* A TUSCAN VILLAGE: no cathedral, no town hall, no blocks: the hilltop rings round a small brick church on the summit square, its rows fronting the lanes (plots.mode 'frontage') */
SETTLEMENT_STYLES['tuscan-village'] = { ...SETTLEMENT_STYLES.tuscan, label: 'Tuscan village', arrangement: 'hilltop-rings',
  layout: { plots: { mode: 'frontage', w: [5, 8], d: [7, 11], chord: 0.6, chordMax: 30, solidAt: 0.3, garden: 1, gardenD: [3, 9], orto: true, maxSpan: 5 } },
  landmarks: { centre: { kind: 'church', recipe: 'building', preset: 'preset-building-wayside-chapel', knobs: { palette: 'brick', tone: 0.9, wear: 0.5 } }, clearing: { kind: 'church', recipe: 'building', preset: 'preset-building-wayside-chapel', knobs: { palette: 'sandstone', tone: 0.4, wear: 0.5 } } } };
/*
 * church every few blocks, lindens along the quays (elms when botany has them) and in the courtyard gardens. The canals are water paths (settle's `canals`), the quays and cross streets lanes
 * .
 */
SETTLEMENT_STYLES['dutch-canal'] = {
  label: 'Dutch canal ring', arrangement: 'canal-rings', layout: {},
  lanes: { preset: 'preset-gap-lane-old-lane', stepped: 'preset-gap-lane-old-lane', front: 'preset-gap-lane-old-lane', quay: 'preset-gap-lane-old-lane', street: 'preset-gap-lane-old-lane' },
  house: { storey: 3.1, parapet: 1.8, two: 0, three: 0, terrace: 0, floors: [3, 5] },
  building: { recipe: 'building', preset: 'preset-building-dutch-canal-house', style: 'dutch-canal', roof: 'style', flat: 'style', massing2: null, palettes: [['brick', 0.6], ['darkBrick', 0.25], ['plaster', 0.15]], accents: [['dark', 0.5], ['green', 0.3], ['red', 0.2]], tone: [0.2, 0.6], wear: [0.2, 0.45] },
  landmarks: { block: { kind: 'church', recipe: 'building', pick: [['preset-building-stacked-church-tower', 0.6], ['preset-building-amsterdam-koepelkerk', 0.4]] } },
  greenery: { climber: 'vine', p: 0.02, trees: [['linden', 0.7], ['birch', 0.3]], quay: 'linden', perTree: 80 },   // a tree or two in each long courtyard garden
};

/*
 * WHICH VILLAGE A READING BUILDS: the style words pick the settlement style; the words' material (place.js wallsOf: "a stone village", "brick houses") replaces the style's own mix of
 * wall palettes, so a stone hill town is the Tuscan arrangement in stone. null: no settlement style (the route keeps townInRegion)
 */
export const SETTLE_STYLE_WORDS = [[/greek|cycladic/i, 'cycladic'], [/tusc|italian/i, 'tuscan']];
export const WALL_MIX = { stone: [['sandstone', 0.75], ['plaster', 0.15], ['brick', 0.1]], brick: [['brick', 0.7], ['darkBrick', 0.1], ['plaster', 0.2]], whitewash: [['white', 1]] };
export function settleStyleFor(reading = {}) {
  const t = String(reading.style ?? '') + ' ' + String(reading.styleLabel ?? ''), id0 = SETTLE_STYLE_WORDS.find(([re]) => re.test(t))?.[1] ?? null; if (!id0) return null;
  const id = reading.scale === 'village' && SETTLEMENT_STYLES[id0 + '-village'] ? id0 + '-village' : id0;   /* a village of this style where it has one */
  const mix = WALL_MIX[reading.walls?.id] ?? null;
  return mix && JSON.stringify(mix) !== JSON.stringify(SETTLEMENT_STYLES[id].building.palettes) ? { base: id, id: id + '-' + reading.walls.id, building: { palettes: mix } } : id;
}

export function styleOf(style) {
  if (typeof style === 'string') { const s = SETTLEMENT_STYLES[style]; if (!s) throw new Error('settle: unknown style ' + style); return { id: style, ...s }; }
  const base = SETTLEMENT_STYLES[style?.base]; if (!base) throw new Error('settle: a custom style names its base (no Cycladic default)'); const out = { id: style?.id ?? 'custom', ...base };
  for (const [k, v] of Object.entries(style ?? {})) out[k] = v && typeof v === 'object' && !Array.isArray(v) && base[k] ? { ...base[k], ...v } : v;
  return out;
}

/** Lay a village out: the style's arrangement, then its fill. Deterministic: the same terrain, region, style and seed give the same village. */
export function settle({ heightfield, region, style = null, seed = 1, max = null, eye = null, far = null, civic = null } = {}) {
  /*
 * DISTANCE-BASED DENSITY: a region filled from the eye gets 2400 slots and its plots
 * merge from 160 m (twice the size at 255 m, four times at 400 m, six from 530 m): near dense, far merged, the whole slope to the shore built. Without the eye: 900, merging from 300 m, as before.
 */
  max ??= eye ? 2400 : 900; far ??= eye ? 160 : null;
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const S = styleOf(style), HS = S.house, B = S.building, T = terrainOf(heightfield), H = T.heightAt;
  const BD = Array.isArray(region?.poly) && S.band ? S.band : null, arrId = BD?.arrangement ?? S.arrangement, lay = BD ? BD.layout ?? {} : S.layout ?? {};   /* a photo's band: the style's band arrangement */
  const pattern = Object.keys(lay).length ? { base: arrId, id: arrId, ...lay } : arrId;
  const A = arrange({ heightfield, region, pattern, variation: S.variation ?? null, scale: 1, seed, max, eye, far, civic });
  if (!A.centre) return empty(S, seed, A);
  const rng = rngFor('settle', S.id, seed), byId = new Map(A.slots.map((s) => [s.id, s]));
  const houses = [], squares = [], landmarks = [], gardens = [], walls = [], climbers = [], bridges = [], quayTrees = [], houseOf = new Map();
  const themes = new Map(), themeOf = (row) => { if (!themes.has(row)) { const r = rngFor('run', S.id, seed, row); themes.set(row, { id: row, tone: range(r, B.tone), wear: range(r, B.wear), accent: pickW(r, B.accents), palette: pickW(r, B.palettes), r }); } return themes.get(row); };
  const lmOf = (sl, L, extra = {}) => ({ id: L.kind + '-' + (landmarks.length + 1), kind: L.kind, x: sl.x, y: sl.y, z: sl.z, yaw: sl.yaw, front: sl.front, w: sl.w, d: sl.d, seed: 1 + Math.floor(rng() * 99990), vary: 0.04, ...(L.component ? { component: L.component } : L.preset ? { preset: L.preset, recipe: L.recipe ?? 'building', knobs: { ...(L.knobs ?? {}) } } : { recipe: L.recipe, params: { ...L.params }, hook: L.hook }), footprint: sl.corners, ...extra });
  // THE FILL. Houses in the row, ring, path and edge slots (the back rows too); every chapelEvery-th run end becomes a chapel tucked into the row (Cycladic); a square's landmark a chapel or church; the ridge's mills
  const runEnds = new Set(); { const last = new Map(); for (const sl of A.slots) if (sl.row != null && !sl.back && ['row', 'ring', 'path', 'edge'].includes(sl.role)) last.set(sl.row, sl.id); for (const id of last.values()) runEnds.add(id); }
  let sinceChapel = 0;
  for (const sl of A.slots) if (sl.role === 'clearing') squares.push({ id: 'square-' + (squares.length + 1), kind: sl.kind ?? 'square', x: sl.x, y: sl.y, z: sl.z, r: sl.r, poly: sl.poly, landmark: null, slot: sl.id });   /* first: the landmark slots come before their squares */
  for (const sl of A.slots) {
    if (sl.role === 'clearing') continue;
    if (sl.role === 'centre' || (sl.role === 'landmark' && sl.kind === 'clearing')) {
      const L = sl.role === 'centre' ? S.landmarks.centre ?? S.landmarks.clearing : S.landmarks.clearing; if (!L) continue;
      const sq = squares.find((q) => q.slot === sl.clearing), lm = lmOf(sl, L, { square: sq?.id ?? null, ...(L.beside ? { besideOf: L.beside } : {}) }); landmarks.push(lm); if (sq) sq.landmark = lm.id; continue;
    }
    if (sl.role === 'landmark' && sl.kind === 'block') { const L = S.landmarks.block; if (!L) continue; const preset = L.pick ? pickW(rng, L.pick) : L.preset; landmarks.push(lmOf(sl, { ...L, preset }, { block: sl.block ?? null })); continue; }   // a church tower or a dome among the canal rows
    if (sl.role === 'bridge') { bridges.push({ id: 'bridge-' + (bridges.length + 1), x: sl.x, y: sl.y, z: sl.z, yaw: sl.yaw, span: sl.w, w: sl.d, ring: sl.ring ?? null }); continue; }
    if (sl.role === 'quay') { if (S.greenery.quay) quayTrees.push({ species: S.greenery.quay, x: sl.x, y: r2(H(sl.x, sl.z)), z: sl.z, seed: 1 + Math.floor(rng() * 99990), ring: sl.ring ?? null }); continue; }
    if (sl.role === 'landmark' && sl.kind === 'ridge') { const L = S.landmarks.ridge; if (!L) continue; landmarks.push({ id: L.kind + '-' + (sl.n ?? landmarks.length + 1), kind: L.kind, component: L.component, x: sl.x, y: r2(H(sl.x, sl.z)), z: sl.z, yaw: sl.yaw, seed: (sl.theme ?? 1) + (sl.n ?? 1) * 7, theme: sl.theme, vary: 0.04, r: sl.r }); continue; }
    if (sl.role === 'landmark') { const E = S.landmarks?.[sl.kind], L = Array.isArray(E) ? E[Math.min(E.length - 1, Math.max(0, (sl.n ?? 1) - 1))] : E; if (!L) continue;   /* by slot kind: cathedral, townhall, tower, ridge-end (the n-th spur's church) */
      const sq = squares.find((q) => q.slot === sl.clearing), lm = lmOf(sl, L, { square: sq?.id ?? null, slotKind: sl.kind, ...(L.beside ? { besideOf: L.beside } : {}) }); landmarks.push(lm); if (sq && !sq.landmark) sq.landmark = lm.id; continue; }
    if (sl.role === 'garden') { const trees = [], n = Math.max(1, Math.round((sl.w * sl.d) / (S.greenery.perTree ?? 22))); for (let i = 0; i < n; i++) { const u = (rng() - 0.5) * (sl.w - 2), v = (rng() - 0.5) * (sl.d - 2), x = sl.x + sl.u[0] * u + sl.v[0] * v, z = sl.z + sl.u[1] * u + sl.v[1] * v; trees.push({ species: pickW(rng, S.greenery.trees), x: r2(x), y: r2(H(x, z)), z: r2(z), seed: 1 + Math.floor(rng() * 99990) }); }
      const g = { id: 'garden-' + (gardens.length + 1), footprint: sl.corners, trees, slot: sl.id }; gardens.push(g); houseOf.set(sl.id, g.id);
      if (rng() < S.greenery.p * 1.5) { const c0 = sl.corners[0]; climbers.push({ id: 'climber-' + (climbers.length + 1), kind: S.greenery.climber, host: g.id, seed: 1 + Math.floor(rng() * 99990), frame: { origin: [c0[0], r2(H(...c0)), c0[1]], right: [r2(sl.u[0]), 0, r2(sl.u[1])], up: [0, 1, 0], normal: [r2(sl.front[0]), 0, r2(sl.front[1])], w: r2(Math.min(sl.w - 0.5, 3)), h: 0.9 } }); }
      continue; }
    if (!['row', 'ring', 'path', 'edge'].includes(sl.role)) continue;
    if (HS.chapelEvery && S.landmarks.clearing && runEnds.has(sl.id) && ++sinceChapel >= HS.chapelEvery && sl.w >= 4 && sl.d >= 4) { sinceChapel = 0; landmarks.push(lmOf(sl, S.landmarks.clearing, { tucked: true, row: sl.row })); houseOf.set(sl.id, landmarks[landmarks.length - 1].id); continue; }
    const th = themeOf(sl.row), r = th.r, densRel = clamp(1 - Math.hypot(sl.x - A.centre.x, sl.z - A.centre.z) / 260, 0, 1), n3 = r() < HS.three * densRel, storeys = HS.floors ? HS.floors[0] + Math.floor(r() * (HS.floors[1] - HS.floors[0] + 1)) : n3 ? 3 : r() < HS.two * (0.5 + densRel) ? 2 : 1;
    const terrace = storeys > 1 ? !!B.massing2 || r() < HS.terrace : r() < HS.terrace, roof = terrace ? (B.roof === 'tiled' ? 'terrace' : B.roof) : B.flat, h = r2(sl.rise + storeys * HS.storey + HS.parapet);
    const params = { ...(B.fittings ?? {}), style: B.style, floors: storeys, fitHeight: 'floors', roof, palette: th.palette, tone: r2(clamp(th.tone + (r() - 0.5) * 0.04, 0, 1)), wear: r2(clamp(th.wear + (r() - 0.5) * 0.08, 0, 1)), accent: r() < 0.85 ? th.accent : pickW(r, B.accents), ...(B.roofMaterial ? { roofMaterial: B.roofMaterial } : {}) };
    const id = 'house-' + (houses.length + 1);
    const q = { id, x: sl.x, y: sl.y, z: sl.z, yaw: sl.yaw, front: sl.front, w: sl.w, d: sl.d, h, storeys, plinth: sl.rise, roof, terrace, massing: storeys > 1 && B.massing2 ? B.massing2 : null,
      footprint: sl.corners, run: sl.row, lane: sl.path, back: sl.back, court: sl.court ? { footprint: sl.court.corners, at: sl.court.at, wallH: 1.6 } : null, recipe: B.recipe, preset: B.preset, params, seed: 1 + Math.floor(r() * 99990), slot: sl.id, role: sl.role };
    houses.push(q); houseOf.set(sl.id, id);
    if (rng() < S.greenery.p * (0.5 + densRel)) { const cw = Math.min(sl.w - 0.6, 2 + rng() * 2), t = (rng() - 0.5) * (sl.w - cw), ox = sl.x - sl.v[0] * sl.d / 2 + sl.u[0] * t - sl.u[0] * cw / 2, oz = sl.z - sl.v[1] * sl.d / 2 + sl.u[1] * t - sl.u[1] * cw / 2;
      climbers.push({ id: 'climber-' + (climbers.length + 1), kind: S.greenery.climber, host: id, seed: 1 + Math.floor(rng() * 99990), frame: { origin: [r2(ox), r2(H(ox, oz)), r2(oz)], right: [r2(sl.u[0]), 0, r2(sl.u[1])], up: [0, 1, 0], normal: [r2(sl.front[0]), 0, r2(sl.front[1])], w: r2(cw), h: r2(Math.min(h - sl.rise, storeys * HS.storey) * 0.9) } }); }
  }
  for (const W of A.walls) walls.push({ id: W.id, kind: W.kind, host: houseOf.get(W.host) ?? W.host, pts: W.pts, h: W.h });
  let sharedWalls = A.joins.map((j) => ({ a: houseOf.get(j.a) ?? j.a, b: houseOf.get(j.b) ?? j.b, len: j.len, p: j.p, q: j.q })).filter((w) => /^house-/.test(w.a) && /^house-/.test(w.b));
  // THE ROWS: runs of houses that share walls become one row each (rowsOf); their walls, climbers and shared walls follow the row
  let rowStats = null;
  if (S.rows) { const R = rowsOf(houses, sharedWalls, H, S.rows, HS); rowStats = R.stats; const to = (id) => R.into.get(id) ?? id;
    houses.splice(0, houses.length, ...R.houses); for (const W of walls) W.host = to(W.host); for (const c of climbers) c.host = to(c.host);
    const seen = new Set(); sharedWalls = sharedWalls.map((w) => ({ ...w, a: to(w.a), b: to(w.b) })).filter((w) => { const k = [w.a, w.b].sort().join('|'); if (w.a === w.b || seen.has(k)) return false; seen.add(k); return true; }); }
  // A CAMPANILE BESIDE THE CHURCH: the first side of the church that is clear of houses and lanes, else none
  for (const lm of [...landmarks]) { const Bs = lm.besideOf; if (!Bs) continue; delete lm.besideOf;
    const vx = Math.sin(lm.yaw ?? 0), vz = Math.cos(lm.yaw ?? 0), ux = vz, uz = -vx, rr = Math.hypot(Bs.w, Bs.d) / 2 + 0.6, sides = [[ux, uz, lm.w], [-ux, -uz, lm.w], [-vx, -vz, lm.d]];
    for (const [dx, dz, ext] of sides) { const off = ext / 2 + Math.max(Bs.w, Bs.d) / 2 + 1.2, x = lm.x + dx * off, z = lm.z + dz * off;
      if (!(H(x, z) > T.level + 0.8) || houses.some((q) => footDist(x, z, q.footprint) < rr) || A.paths.some((L) => lineDist2(x, z, L.pts) < L.w / 2 + rr)) continue;
      landmarks.push({ id: Bs.kind + '-' + (landmarks.length + 1), kind: Bs.kind, x: r2(x), y: r2(H(x, z)), z: r2(z), yaw: lm.yaw, w: Bs.w, d: Bs.d, h: Bs.h, seed: lm.seed + 17, vary: 0.04, preset: Bs.preset, recipe: 'building', knobs: { ...(Bs.knobs ?? {}) }, square: lm.square, beside: lm.id }); break; } }
  const lanes = A.paths.filter((L) => L.kind !== 'canal').map((L) => ({ id: L.id.replace('path-', 'lane-'), kind: L.kind, pts: L.pts, w: L.w, length: L.length, stepped: L.stepped, from: L.from ? L.from.replace('path-', 'lane-') : undefined, end: L.end ?? undefined, closed: L.closed, preset: L.kind === 'stepped' ? S.lanes.stepped : L.harbour ? S.lanes.front : S.lanes[L.kind] ?? S.lanes.preset }));
  const canals = A.paths.filter((L) => L.kind === 'canal').map((L) => ({ id: L.id.replace('path-', 'canal-'), pts: L.pts, w: L.w, length: L.length }));   /* the water of a canal ring: drawn when the scene has canal water */
  for (const q of houses) q.lane = q.lane ? q.lane.replace('path-', 'lane-') : q.lane;
  const sharing = new Set(sharedWalls.flatMap((w) => [w.a, w.b]));
  const counts = { houses: houses.length, oneStorey: houses.filter((q) => q.storeys === 1).length, twoStorey: houses.filter((q) => q.storeys === 2).length, threeStorey: houses.filter((q) => q.storeys === 3).length, roofTerraces: houses.filter((q) => q.terrace).length, courtyards: houses.filter((q) => q.court).length,
    backRow: houses.filter((q) => q.back).length, runs: new Set(houses.map((q) => q.run)).size, lanes: lanes.length, contourLanes: lanes.filter((L) => !L.from).length, steppedLanes: lanes.filter((L) => L.kind === 'stepped').length, laneMetres: Math.round(lanes.reduce((s, L) => s + L.length, 0)), stepMetres: Math.round(lanes.reduce((s, L) => s + L.stepped, 0)),
    squares: squares.length, chapels: landmarks.filter((q) => q.kind === 'chapel' || q.kind === 'church').length, tucked: landmarks.filter((q) => q.tucked).length, windmills: landmarks.filter((q) => q.kind === 'windmill').length, sharedWalls: sharedWalls.length, housesSharing: sharing.size, gardens: gardens.length, climbers: climbers.length,
    ...(rowStats ? { rows: rowStats.rows, housesInRows: rowStats.housesInRows, rowsFalling: rowStats.falling, rowSlopeMean: rowStats.slopeMean, rowSlopeMax: rowStats.slopeMax } : {}), campaniles: landmarks.filter((q) => q.kind === 'campanile').length, cathedrals: landmarks.filter((q) => q.kind === 'cathedral').length, townHalls: landmarks.filter((q) => q.kind === 'townhall').length, piazzas: squares.filter((q) => q.kind === 'fan').length,
    ...(canals.length ? { canals: canals.length, canalMetres: Math.round(canals.reduce((s, L) => s + L.length, 0)), bridges: bridges.length, quayTrees: quayTrees.length } : {}),
    ms: Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0) };
  return { format: 'settlement/1', style: S.id, label: S.label, seed, centre: A.centre, lanes, houses, squares, landmarks, gardens, walls, climbers, sharedWalls, ...(canals.length ? { canals, bridges, quayTrees } : {}), counts, arrangement: { pattern: A.pattern, variation: A.variation, counts: A.counts, ...(A.streets ? { ridges: A.streets } : {}) } };
}

/** the measures of how tight a village is (the Chora test): houses per hectare of the built area, houses sharing a wall, gardens per 100 houses, lanes' mean width and the mean gap from a house to the next lane */
export function tightness(v, cell = 10) {
  const cells = new Set(); let foot = 0;
  for (const q of v.houses) { foot += q.w * q.d; cells.add(Math.floor(q.x / cell) + ',' + Math.floor(q.z / cell)); }
  const ha = (cells.size * cell * cell) / 1e4, lw = v.lanes.length ? v.lanes.reduce((s, L) => s + L.w * L.length, 0) / Math.max(1, v.lanes.reduce((s, L) => s + L.length, 0)) : 0;
  const single = v.houses.filter((q) => !v.sharedWalls.some((w) => w.a === q.id || w.b === q.id)).length;
  return { housesPerHa: r2(v.houses.length / (ha || 1)), coverage: r2(foot / ((cells.size * cell * cell) || 1)), sharing: r2(v.counts.housesSharing / (v.houses.length || 1)), single: r2(single / (v.houses.length || 1)), gardensPer100: r2((v.gardens.length * 100) / (v.houses.length || 1)), laneWidth: r2(lw) };
}

/*
 * THE MEASURED GROUND: a photo's town region (layout.js regionOf) is solved on a flat ground `drop` below the eye, while the land fitted from the same photo may stand higher under it
 * (Mykonos photo 2: 17 m at the band's near edge, against the sea level the region measured), so a town on the land sits higher in the frame than the photo has it. This lays the land under the region
 * onto the measured ground: inside the polygon the height becomes y + (h - lowest) * relief (the fall kept, flattened, so the lanes still follow contours), blended back to the land over `blend` metres; never lower than 1.5 m over the water, where lanes may run.
 * -> a heightfield ({ heightAt, level }) for settle() or arrange().
 */
export function onMeasuredGround(heightfield, { poly, y = 1.2, relief = 0.1, blend = 20 } = {}) {
  const T = terrainOf(heightfield); if (!Array.isArray(poly) || poly.length < 3) return T;
  const inside = (x, z) => { let o = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) o = !o; } return o; };
  const edge = (x, z) => { let m = 1e9; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[j], b = poly[i], dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz || 1e-9, t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / L, 0, 1); m = Math.min(m, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t)); } return m; };
  const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]); let lo = 1e9;
  for (let i = 0; i <= 24; i++) for (let j = 0; j <= 24; j++) { const x = Math.min(...xs) + (Math.max(...xs) - Math.min(...xs)) * i / 24, z = Math.min(...zs) + (Math.max(...zs) - Math.min(...zs)) * j / 24; if (inside(x, z)) lo = Math.min(lo, T.heightAt(x, z)); }
  if (lo > 1e8) return T;
  const y0 = Math.max(y, (T.level > -1e8 ? T.level : -1e9) + 1.5), heightAt = (x, z) => { const h = T.heightAt(x, z), g = y0 + (h - lo) * relief; if (inside(x, z)) return g; const d = edge(x, z); if (d >= blend) return h; const k = d / blend, s = k * k * (3 - 2 * k); return g * (1 - s) + h * s; };
  return { heightAt, level: T.level };
}

/** the distance from a point to a footprint ([[x, z] x4]); negative inside */
function footDist(x, z, poly = []) {
  let m = 1e9, o = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) o = !o; m = Math.min(m, segD(x, z, xj, zj, xi, zi)); }
  return o ? -m : m;
}
const segD = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1e-9, t = clamp(((x - ax) * dx + (z - az) * dz) / L, 0, 1); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
/** the distance from a point to a lane's points ([x, y, z] or [x, z]) */
function lineDist2(x, z, pts = []) { let m = 1e9; const zi = (p) => p[p.length - 1]; for (let i = 1; i < pts.length; i++) m = Math.min(m, segD(x, z, pts[i - 1][0], zi(pts[i - 1]), pts[i][0], zi(pts[i]))); return m; }

/*
 * THE ROWS: the houses of one run that share walls along a nearly straight stretch become one
 * row box, which the building recipe cuts into narrow houses of its own (each its own width, a storey more or less, a setback, a hip or a gable, brick or render), stepping up a sloping street on stone
 * plinths. A row faces its lane: the building's street side is its +z, so its yaw is the slot's turned half round (a slot's +z looks away from its lane). The recipe's slope rises toward the box's +x
 * only, so a stretch whose ground falls that way by more than RW.level per metre stays single houses. The row stands on the ground at its low end (dy).
 * RW: { preset, min, max, maxLen, turn (radians), level, floors: [lo, hi] }. -> { houses (rows and the singles left, in order), into (house id -> row id), stats }
 */
function rowsOf(houses, shared, H, RW, HS) {
  const nb = new Map(), link = (a, b) => { if (!nb.has(a)) nb.set(a, new Set()); nb.get(a).add(b); };
  for (const w of shared) { link(w.a, w.b); link(w.b, w.a); }
  const ang = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))), into = new Map(), rowOf = new Map(), stats = { rows: 0, housesInRows: 0, falling: 0, short: 0, slopes: [] };
  for (let i = 0; i < houses.length; i++) {
    const q0 = houses[i]; if (into.has(q0.id) || q0.run == null) continue;
    const seg = [q0];
    for (let j = i + 1; j < houses.length && seg.length < RW.max; j++) {
      const q = houses[j]; if (q.run !== q0.run) break; if (q.back !== q0.back || into.has(q.id)) continue;
      if (!nb.get(seg[seg.length - 1].id)?.has(q.id) || ang(q.yaw, q0.yaw) > RW.turn) break;
      seg.push(q);
    }
    if (seg.length < RW.min) { if (seg.length > 1) stats.short++; continue; }
    const yaw = q0.yaw + Math.PI, X = [Math.cos(yaw), -Math.sin(yaw)], Z = [Math.sin(yaw), Math.cos(yaw)], ox = q0.x, oz = q0.z, pr = (p, A) => (p[0] - ox) * A[0] + (p[1] - oz) * A[1];
    const cs = seg.flatMap((q) => q.footprint ?? []), xs = cs.map((p) => pr(p, X)), zs = cs.map((p) => pr(p, Z)), x0 = Math.min(...xs), x1 = Math.max(...xs), W = x1 - x0;
    if (W > RW.maxLen) { stats.short++; continue; }
    const ds = seg.map((q) => q.d).sort((a, b) => a - b), D = ds[ds.length >> 1], zf = Math.max(...zs), zc = zf - D / 2, at = (x, z) => [ox + X[0] * x + Z[0] * z, oz + X[1] * x + Z[1] * z];
    const lo = (x) => Math.min(H(...at(x, zf)), H(...at(x, zf - D))), hL = lo(x0), hR = lo(x1), rise = hR - hL;
    if (rise < -RW.level * W) { stats.falling++; continue; }
    const [cx, cz] = at((x0 + x1) / 2, zc), slope = clamp(rise / W, 0, 0.35), base = Math.min(hL, hR), storeys = seg.reduce((s, q) => s + q.storeys, 0) / seg.length, floors = clamp(Math.round(storeys) + 1, RW.floors[0], RW.floors[1]);
    const id = q0.id, corners = [[x0, zf - D], [x1, zf - D], [x1, zf], [x0, zf]].map(([x, z]) => at(x, z).map(r2));
    const row = { ...q0, id, x: r2(cx), y: r2(base), z: r2(cz), yaw: r2(yaw), w: r2(W), d: r2(D), h: r2(rise + floors * HS.storey + HS.parapet), storeys: floors, plinth: r2(rise), terrace: false, massing: null, footprint: corners, court: null,
      preset: RW.preset, params: { ...q0.params, typology: 'row', slope: r2(slope), floors, fitHeight: 'floors', roof: 'hip' }, dy: r2(base - H(cx, cz) - 0.2), row: { n: seg.length, members: seg.map((q) => q.id), rise: r2(rise), slope: r2(slope) } };
    for (const q of seg) into.set(q.id, id); rowOf.set(id, row); stats.rows++; stats.housesInRows += seg.length; stats.slopes.push(r2(slope));
  }
  const out = []; for (const q of houses) { const id = into.get(q.id); if (!id) out.push(q); else if (id === q.id) out.push(rowOf.get(id)); }
  stats.slopeMax = stats.slopes.length ? Math.max(...stats.slopes) : 0; stats.slopeMean = stats.slopes.length ? r2(stats.slopes.reduce((a, b) => a + b, 0) / stats.slopes.length) : 0; delete stats.slopes;
  return { houses: out, into, stats };
}

function empty(S, seed, A) { return { format: 'settlement/1', style: S.id, label: S.label, seed, centre: null, lanes: [], houses: [], squares: [], landmarks: [], gardens: [], walls: [], climbers: [], sharedWalls: [], counts: { houses: 0 }, arrangement: { pattern: A?.pattern ?? null } }; }
