// The building recipe: ONE building, in any of the city's styles, fitted to ANY grey box (or footprint polygon, or cylinder), with dials, a massing profile curve, presets and variations. It is the city's grammar (sdk/src/city/grammar.js + styles/) run on a footprint you give it instead of a lot the road net cut, and the city's shared facade material (windows, rooms, shopfronts, lit at night): nothing here is a new shader. const field = createBuildings(env, proxies, { params: PRESETS['paris-haussmann'], seed: 3, tier: 'desktop' }) proxies: [{ id, shape: 'box', pos: [x, y, z] (centre), w, d, h, yaw? } | { shape: 'cylinder', pos, radius, height } | { shape: 'footprint', poly: [[x, z],...], height, base? }] scene.add(field.group); each frame: field.update(camera, now) field.setParams({ style: 'tokyo-pencil' }) rebuilds in a few ms field.grow(true) the buildings rise out of the ground env = { THREE, TSL, renderer, city?: a preset per proxy by its size, a field to create generate(proxy, params, { seed }) pure JS, no three.js: the mesh slice of one building (a Worker, Node and the page build identical bits) Every dial is absolute; 'style' / 0 means "as the style designs it". Variation per building comes from vertex attributes (palette, seed, bay width, floor height), never from a new material: one pipeline.
import { registerRecipe } from './index.js';
import { STYLES, resolveStyle } from '../city/styles/index.js';
import { GRAMMAR, Deriver, lotAttributes } from '../city/grammar.js';
import { LANDMARK_RULES } from '../city/landmarks.js';
import { VERNACULAR_RULES, RUBBLE } from '../city/vernacular.js';
import { CLASSICAL_RULES } from '../city/classical.js';
import { MeshBuilder, KIND, bayCode, floorCode, bayOf, floorOf, weatherCode } from '../city/mesh.js';
import { mk, area as polyArea, ensureCCW, inset } from '../city/geom.js';
import { sampleCurve as curvePoly, clampCurve } from './curve.js';
import { hash, stream } from '../city/rng.js';
import { LAYER_SHADOW, LAYER_AO } from '../city/layers.js';
import { CityLook, createCityMaterials } from '../city/materials.js';
import { registerHeat, unregisterHeat, tickHeat, snowDial, snowOfWords, snowNow } from '../city/snow.js';
export { setSnow, followWeather, snowForSeason, snowOfWords, snowNow } from '../city/snow.js';      // the page's snow, for a host that has the building module in hand
import { COLOURED } from '../shading/palette.js';
import { HOUSE_FITTINGS } from '../city/styles/house-dials.js';
import { obox, plain as plainInfo } from '../city/parts.js';
import { toAlbedo, lumaOf, satOf, hueOf, mixHex, clampKnobs } from './fit-stats.js';
import { flagNoRandom } from './norandom.js';
import { PACK_IDS, PACK_SCHEMA, validatePack, TYPE_IDS, createPackBuildings, packPresets, packStyleInfo, applyPage, pageKnobsOf, packEngine, loadPackEngine, typePresets, styleForType, TYPE_ALIASES } from './building-packs.js';
export { PACK_IDS, PACK_SCHEMA, packPresets, createPackBuildings, setTownWear, loadPackEngine } from './building-packs.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t;
const hstr = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); return h >>> 0; };
export const STYLE_IDS = Object.keys(STYLES);
/* the style packs of the building engine that the recipe draws through it; */
export const PACK_STYLES = PACK_IDS.filter((id) => !STYLES[id]);
export const isPackStyle = (id) => PACK_STYLES.includes(id);
export const PALETTES = ['brick', 'concrete', 'glass', 'plaster', 'pastel', 'darkBrick', 'sandstone', 'white', 'coloured'];     // the facade shader's palette ids 0..7; 'coloured' is the page's palette by street (plaster:coloured, sdk/src/shading/palette.js)
export const ACCENTS = ['red', 'blue', 'green', 'yellow', 'purple', 'white', 'orange', 'dark'];                   // parts.js COL ids 0..7: awnings, shutters, doors
export const ROOF_TYPES = ['style', 'flat', 'terrace', 'gable', 'hip', 'mansard', 'tiled'];
export const ROOF_MATS = ['style', 'gravel', 'tile', 'slate', 'terracotta', 'timber', 'zinc', 'straw', 'green', 'kawara', 'stone-slate', 'coppi'];   // the facade shader's roof styles: 0 gravel, 1 tile, 2 slate, 3 terracotta, 4 timber, 5 zinc, 6 straw, 7 green roof
const ROOF_STYLE = { gravel: 0, tile: 1, slate: 2, terracotta: 3, timber: 4, zinc: 5, straw: 6, green: 7, kawara: 14, 'stone-slate': 15, coppi: 16 };      // 16 Tuscan coppi; 14 grey kawara, 15 Pennine stone slates

/** Massing profile curves, [height 0..1, setback]: the setback is a share of the footprint's shorter side taken off every side at that height (0 = the full box). Pick one in the dial or draw your own. */
export const CURVES = {
  flat: [[0, 0], [1, 0]],
  topStep: [[0, 0, 1], [0.8, 0, 1], [0.82, 0.1, 1], [1, 0.1, 1]],
  wedding: [[0, 0, 1], [0.38, 0, 1], [0.4, 0.07, 1], [0.68, 0.07, 1], [0.7, 0.14, 1], [1, 0.14, 1]],
  podium: [[0, 0, 1], [0.14, 0, 1], [0.16, 0.14, 1], [1, 0.14, 1]],
  taper: [[0, 0], [1, 0.2]],
  terraces: [[0, 0, 1], [0.2, 0, 1], [0.22, 0.05, 1], [0.4, 0.05, 1], [0.42, 0.1, 1], [0.6, 0.1, 1], [0.62, 0.15, 1], [0.8, 0.15, 1], [0.82, 0.2, 1], [1, 0.2, 1]],
  stepped: [[0, 0, 1], [0.5, 0, 1], [0.52, 0.08, 1], [0.76, 0.08, 1], [0.78, 0.16, 1], [1, 0.16, 1]],
  belly: [[0, 0.1], [0.45, 0], [1, 0.1]],
};

// ---------------------------------------------------------------- the schema
const G_ = (g, vary) => ({ group: g, ...(vary !== undefined ? { vary } : {}) });
export const meta = { id: 'building', label: 'Building', kind: 'mesh', S: 0, tags: ['building', 'house', 'tower', 'apartment', 'block', 'city', 'architecture', 'facade', 'balcony', 'roof', 'windows', 'skyscraper', 'office', 'terrace', 'urban', 'town', 'street', 'box'],
  fits: ['box', 'cylinder', 'footprint'], note: 'A building in any of the city styles, fitted to a grey box: floors and floor height from the box height, the footprint from its plan.' };
const BASE_SCHEMA = {
  style:        { type: 'string', default: 'athens-polykatoikia', enum: [...STYLE_IDS, ...PACK_STYLES], desc: 'the style the building is drawn in: a city style, or a style pack of the building engine (Tuscan farmhouse, Kyoto machiya, Gothic church, Haussmann block, Roman temple ...)', ...G_('Style', 0) },
  type:         { type: 'string', default: 'auto', enum: ['auto', ...TYPE_IDS], desc: 'what a style pack\'s building is for: house, terrace, apartment, shop, barn, church, tower, castle, mosque, lighthouse, windmill ... (auto: by the box and the pack; the landmark and vernacular dials pick one too)', ...G_('Style', 0) },
  district:     { type: 'string', default: 'auto', enum: ['auto', 'core', 'mid', 'low'], desc: 'which kind of building of the style: auto picks by the box height', ...G_('Style', 0) },
  archetype:    { type: 'integer', default: 0, min: 0, max: 4, desc: 'which type of the style (0 = by chance of the box id, 1.. = the style\'s types in order)', ...G_('Style', 0) },
  fitHeight:    { type: 'string', default: 'box', enum: ['box', 'floors'], desc: 'box: floors x floor height fit the box height; floors: the building is as tall as floors x floor height says', ...G_('Shape', 0) },
  floors:       { type: 'integer', default: 0, min: 0, max: 200, desc: 'storeys (0 = from the box height and the floor height)', ...G_('Shape', 0.1) },
  floorHeight:  { type: 'number', default: 0, min: 0, max: 5, unit: 'm', desc: 'floor to floor (0 = the style\'s)', ...G_('Shape', 0.2) },
  windowSpacing: { type: 'number', default: 0, min: 0, max: 6, unit: 'm', desc: 'width of a window bay: smaller = more windows (0 = the style\'s)', ...G_('Shape', 0.35) },
  massing:      { type: 'curve', default: CURVES.flat, desc: 'massing profile: how far every side steps back as the building rises (a share of the shorter side); a sharp point makes a step', curve: { kind: 'ramp', title: 'Massing', x: [0, 1], y: [0, 0.4], min: 2, max: 14, axes: ['height', 'setback'] }, ...G_('Shape', 0.5) },
  typology:     { type: 'string', default: 'auto', enum: ['auto', 'single', 'row'], desc: 'auto: a box outside what the style builds gets the right kind of building, or a stack of two (a Haussmann podium under a glass tower); single: one building, stretched to the box; row: a row of narrow houses sharing their walls along the box\'s long side, each its own height, depth and roof', ...G_('Style', 0) },
  slope:        { type: 'number', default: 0, min: 0, max: 0.35, desc: 'a row on a sloping street: how far the ground rises per metre along the row (each house steps up on a stone plinth)', ...G_('Shape', 0.3) },
  /*
 * a house on a hillside: the ground under the box falls hillGrade metres per metre toward hillFacing; the house stands level at its uphill corner on a stone base that
 * meets the ground on the downhill side, with a terrace in front held by a retaining wall, so a village climbs the hill in steps (generate: hillside)
 */
  hillGrade:    { type: 'number', default: 0, min: 0, max: 0.8, desc: 'how steep the ground under the house is, rise per metre (0 flat ground; the route passes its lot\'s slope)', words: ['on a slope', 'hillside', 'steep hill', 'hill town'], ...G_('Shape', 0) },
  hillFacing:   { type: 'number', default: 0, min: 0, max: 360, unit: 'deg', desc: 'which way the ground falls under the house, in the box\'s own frame (0 toward +x, 90 toward +z)', words: ['downhill side', 'facing down the hill'], ...G_('Shape', 0) },
  terrace:      { type: 'number', default: 0.7, min: 0, max: 1, desc: 'on a slope: how much of a stone terrace the house stands on (0 a plinth under the house only, 1 a wide terrace in front held by a retaining wall)', words: ['terraced', 'hillside town', 'stepped', 'stone terraces'], ...G_('Shape', 0.3) },
  terraceApron: { type: 'number', default: 2.4, min: 0, max: 6, unit: 'm', desc: 'how far the terrace reaches out on the downhill side at full terrace', words: ['terrace width', 'yard in front'], ...G_('Shape', 0.3) },
  frontage:     { type: 'string', default: 'all', enum: ['all', 'front', 'corner'], desc: 'which sides are street sides and get balconies, awnings and shop fronts', ...G_('Shape', 0) },
  facade:       { type: 'string', default: 'style', enum: ['style', 'modern', 'old'], desc: 'old: the old town\'s facade (arched openings with brick voussoirs, an uneven window rhythm, a ground floor of a door, a shop arch and small barred windows, render worn to the brick, deep eaves on rafters); modern: the regular grid; style: as the style has it', ...G_('Facade', 0) },
  groundFloor:  { type: 'string', default: 'style', enum: ['style', 'shops', 'arcade', 'lobby', 'garage'], desc: 'the ground floor: arcade (a stoa of columns), shops with awnings, a glass lobby, a garage', ...G_('Facade', 0) },
  balconies:    { type: 'string', default: 'style', enum: ['style', 'none', 'continuous', 'individual', 'juliet'], desc: 'balconies: a continuous run, one per bay, or Juliet rails', ...G_('Facade', 0.3) },
  balconyDepth: { type: 'number', default: 0, min: 0, max: 2.4, unit: 'm', desc: 'how far a balcony reaches out (0 = the style\'s)', ...G_('Facade', 0.5) },
  balconyEvery: { type: 'integer', default: 1, min: 1, max: 4, desc: 'a balcony every n-th floor', ...G_('Facade', 0.2) },
  railing:      { type: 'string', default: 'style', enum: ['style', 'bars', 'iron', 'solid', 'glass', 'none'], desc: 'balcony railing', ...G_('Facade', 0.3) },
  awnings:      { type: 'number', default: 0.55, min: 0, max: 1, desc: 'share of window bays with an awning', ...G_('Facade', 0.5) },
  shutters:     { type: 'number', default: 0, min: 0, max: 1, desc: 'share of windows with shutters', ...G_('Facade', 0.5) },
  acUnits:      { type: 'number', default: 0.3, min: 0, max: 1, desc: 'air-conditioner boxes on the facade', ...G_('Facade', 0.5) },
  accent:       { type: 'string', default: 'style', enum: ['style', ...ACCENTS], desc: 'colour of the awnings, shutters and doors', ...G_('Facade', 0.4) },
  roof:         { type: 'string', default: 'style', enum: ROOF_TYPES, desc: 'roof: flat, a terrace with a parapet, gable, hip, mansard or tiled', ...G_('Roof', 0.3) },
  roofMaterial: { type: 'string', default: 'style', enum: ROOF_MATS, desc: 'roof surface (the shader\'s roof styles: slate, terracotta, timber, zinc, straw, green, grey kawara, stone slates, coppi)', ...G_('Roof', 0.3) },
  roofPitch:    { type: 'number', default: 0, min: 0, max: 1.8, desc: 'steepness of a pitched roof, rise over run (0 = the style\'s)', ...G_('Roof', 0.4) },
  rooftop:      { type: 'number', default: 1, min: 0, max: 2, desc: 'rooftop clutter (solar heaters, tanks, aerials, units), relative', ...G_('Roof', 0.3) },
  palette:      { type: 'string', default: 'style', enum: ['style', ...PALETTES], desc: 'wall material of the facade shader', ...G_('Colour', 0.3) },
  theme:        { type: 'integer', default: 0, min: 0, max: 9999, desc: 'the street\'s colour theme for a coloured palette: which few colours of the page\'s palette the buildings of one field use (0: from the field\'s seed; houses of one theme share a few colours)', ...G_('Colour', 0.6) },
  paint:        { type: 'integer', default: 0, min: 0, max: 9999, desc: 'the house\'s own pick inside its street\'s theme (0: from the house itself; another number picks another of the theme\'s colours: the Builder\'s Another colour)', ...G_('Colour', 0) },
  wallColour:   { type: 'integer', default: -1, min: -1, max: 15, desc: 'a wall slot of the page\'s palette chosen by hand (-1: the street\'s pick; the Builder\'s swatch row)', ...G_('Colour', 0) },
  tone:         { type: 'number', default: 0.5, min: 0, max: 1, desc: 'shade within the palette (off-white to grey concrete, the hue of plaster)', ...G_('Colour', 0.6) },
  wear:         { type: 'number', default: 0.4, min: 0, max: 1, desc: 'grime: rain streaks under sills and slabs, stains', ...G_('Colour', 0.6) },
  lit:          { type: 'number', default: 0.55, min: 0, max: 1, desc: 'share of windows lit at night (the page\'s light, one value for the whole field)', ...G_('Light', 0.5) },
  fittings:     { type: 'integer', default: 1, min: 0, max: 2, desc: 'real fittings from the Library kit (balcony railings, window frames and sills, doors, shutters, drainpipes and gutters, air-conditioners, awnings, signs): 0 flat as before, 1 mid detail, 2 full detail', ...G_('Detail', 0) },
  age:          { type: 'number', default: 0.3, min: 0, max: 1, desc: 'how old the fittings are: faded paint, rust, run-off streaks, then things hanging askew or gone', ...G_('Detail', 0.5) },
  wealth:       { type: 'number', default: 0.5, min: 0, max: 1, desc: 'how well off the owners are: wrought railings with scrolls, lintels and panelled doors, or plain bars, plank doors and window units', ...G_('Detail', 0.5) },
  wet:          { type: 'number', default: 0.25, min: 0, max: 1, desc: 'rain and damp: run-off streaks under sills, gutters and pipes, more drainpipes', ...G_('Detail', 0.5) },
  climate:      { type: 'string', default: 'style', enum: ['style', 'temperate', 'hot', 'wet', 'cold'], desc: 'the climate the fittings follow: hot has air-conditioners, awnings and shutters, wet has gutters and drainpipes, cold has few of either (style: as the style has it)', ...G_('Detail', 0) },
  snow:         { type: 'number', default: 0, min: 0, max: 1, desc: 'snow lying on the roofs (thick on shallow pitches, sliding off steep ones, melted round the chimneys), sills, ledges and copes; it is the page\'s snow (sdk/src/city/snow.js), so the highest dial, the scene\'s season or the weather wins', ...G_('Detail', 0) },
  // landmarks: a church or a campanile in any style, from masonry, the arch, the roofs and the grammar; 'style' / -1 leave the landmark's own
  landmark:     { type: 'string', default: 'none', enum: ['none', 'church', 'campanile', 'cathedral', 'dome', 'temple'], desc: 'build a landmark instead of a house: a classical temple (steps, a peristyle of columns, a cella, an entablature, pediments: Paestum, the Hephaisteion), a church (nave, chancel, lancets, a rose window, a tower), a campanile (a shaft, tiers of arched openings, a top), a cathedral (a cross plan, a dome on the crossing, a rich front, banded marble, a striped campanile: Siena) or a domed building (a round or octagonal body, a drum, a dome, a lantern: the Koepelkerk; a Cycladic chapel)', ...G_('Landmark', 0) },
  plan:         { type: 'string', default: 'style', enum: ['style', 'hall', 'aisled', 'cross', 'round', 'octagon', 'square'], desc: 'a church\'s plan: hall (a nave and a narrower chancel), aisled (lean-to aisles and a clerestory), cross (a transept, a chancel flanked by chapels: San Domenico); a domed building\'s body: round, octagon (a baptistery), square (a Cycladic chapel)', ...G_('Landmark', 0) },
  tower:        { type: 'string', default: 'style', enum: ['style', 'none', 'front', 'side', 'end', 'cross'], desc: 'a church\'s tower: none (a bell gable on the front), at the front (its door the portal), beside the front, at the chancel end, or in the corner of the nave and the transept (Siena\'s Duomo)', ...G_('Landmark', 0) },
  top:          { type: 'string', default: 'style', enum: ['style', 'spire', 'crenels', 'low', 'stacked', 'vela'], desc:'a tower\'s top: a brick spire with pinnacles (Servi), crenellations on corbels (San Domenico), a low tiled pyramid, stacked stages with a needle (Westerkerk), vela: a bell gable (a wall of arches and their bells under a tiled gable, no shaft)', ...G_('Landmark', 0) },
  belfry:       { type: 'integer', default: -1, min: -1, max: 8, desc: 'tiers of arched openings at the top of a tower (-1: the landmark\'s own)', ...G_('Landmark', 0) },
  lights:       { type: 'integer', default: -1, min: -1, max: 6, desc: 'lights in the top tier under one arch (a bifora is 2); lower tiers have fewer (-1: the landmark\'s own)', ...G_('Landmark', 0) },
  arches:       { type: 'string', default: 'style', enum: ['style', 'round', 'pointed'], desc: 'round (Romanesque) or pointed (Gothic) arches over the openings', ...G_('Landmark', 0) },
  rose:         { type: 'integer', default: -1, min: -1, max: 1, desc: 'a rose window on the front and over the chancel\'s lancets (-1: the landmark\'s own)', ...G_('Landmark', 0) },
  clock:        { type: 'integer', default: -1, min: -1, max: 1, desc: 'clock faces on the tower (-1: the landmark\'s own)', ...G_('Landmark', 0) },
  louvres:      { type: 'integer', default: -1, min: -1, max: 1, desc: 'timber louvre boards across a tower\'s belfry openings, as on every English church tower (-1: the landmark\'s own)', ...G_('Landmark', 0) },
  pinnacles:    { type: 'integer', default: -1, min: -1, max: 1, desc: 'a small pinnacle on each corner of a tower\'s battlements and a weathervane on one (-1: the landmark\'s own)', ...G_('Landmark', 0) },
  // the dome family and the cathedral
  dome:         { type: 'string', default: 'style', enum: ['style', 'none', 'half', 'raised', 'saucer', 'pointed'], desc: 'a dome\'s shape: a half sphere, raised (taller: the Koepelkerk), a saucer (a Cycladic chapel), pointed (Florence); none leaves a cathedral\'s crossing without one', ...G_('Landmark', 0) },
  domeMat:      { type: 'string', default: 'style', enum: ['style', 'copper', 'verdigris', 'lead', 'tile', 'red', 'blue', 'white'], desc: 'a dome\'s covering: copper (aged brown), verdigris, lead, terracotta tiles, or painted red, blue or white', ...G_('Landmark', 0) },
  ribs:         { type: 'integer', default: -1, min: -1, max: 16, desc: 'ribs standing out of a dome (-1: the landmark\'s own)', ...G_('Landmark', 0) },
  lantern:      { type: 'integer', default: -1, min: -1, max: 1, desc: 'a lantern with its own cupola on the dome, else a cross (-1: the landmark\'s own)', ...G_('Landmark', 0) },
  banded:       { type: 'integer', default: -1, min: -1, max: 1, desc: 'walls in bands of two colours: dark and white marble on a light wall (Siena), stone bands on brick (-1: the landmark\'s own)', ...G_('Landmark', 0) },
  rubble:       { type: 'integer', default: -1, min: -1, max: 1, desc: 'walls of coursed rubble instead of dressed blocks: a landmark (a Dales or a country church of grey sandstone) or a house of the sandstone palette (Dales cottages); -1: the landmark\'s own', ...G_('Landmark', 0) },
  front:        { type: 'string', default: 'style', enum: ['style', 'plain', 'rich'], desc: 'a church\'s front: plain (a portal and a rose) or rich (a screen with three portals under gables, turrets, a gallery, a great rose: a cathedral)', ...G_('Landmark', 0) },
  // the classical temple: the kit's column all round, the order a knob, a ruin a knob
  columns:      { type: 'integer', default: -1, min: -1, max: 10, desc: 'a temple\'s columns across the front: 4, 6 (the Hephaisteion, Paestum) or 8 (the Parthenon); the sides take the footprint\'s length at the same spacing (-1: the landmark\'s own)', ...G_('Landmark', 0) },
  order:        { type: 'string', default: 'style', enum: ['style', 'doric', 'tuscan', 'ionic', 'corinthian', 'papyrus', 'bud'], desc: 'a temple\'s order: Doric (fluted, no base, triglyphs in the frieze), Tuscan, Ionic (volutes) or Corinthian (acanthus); Egyptian papyrus (open capitals) or bud (closed lotus) on the engine\'s temples (our own classical temple draws Doric for those)', ...G_('Landmark', 0) },
  ruin:         { type: 'number', default: -1, min: -1, max: 1, desc: 'how far a temple has fallen: 0 whole; past a quarter the roof is gone (Paestum), then columns break off and the entablature falls with them, blocks lie round its foot (-1: the landmark\'s own)', ...G_('Landmark', 0) },
  // vernacular types: the Dales field barn and farmhouse, the Edo machiya, in any style; 'style' / -1 leave the type's own
  vernacular:   { type: 'string', default: 'style', enum: ['style', 'barn', 'farmhouse', 'farmstead', 'cottages', 'machiya'], desc: 'build a vernacular type instead of the style\'s house: a row of stone cottages (a terrace along a lane, each its own width, height, door and windows, stacks on the party walls, front gardens behind low walls: the Dales), a farmstead (a farmhouse, a barn and a shippon round a fold yard walled in dry stone with a field gate: the Dales), a field barn (rubble walls, through-stones, a stone-slate roof: the Yorkshire Dales), a stone farmhouse (mullioned windows, chimneys on the gables, a barn under the same roof), a machiya (an Edo timber town house: lattice front, an upper storey over the street, deep eaves, a tiled roof)', ...G_('Vernacular', 0) },
  throughStones: { type: 'integer', default: -1, min: -1, max: 3, desc: 'rows of through-stones standing out of a barn\'s walls (-1: the type\'s own)', ...G_('Vernacular', 0) },
  cartDoor:     { type: 'integer', default: -1, min: -1, max: 1, desc: 'a barn\'s arched cart door with voussoirs (-1: the type\'s own)', ...G_('Vernacular', 0) },
  outshut:      { type: 'integer', default: -1, min: -1, max: 1, desc: 'a lean-to along the back of a barn under its own lower roof (-1: the type\'s own)', ...G_('Vernacular', 0) },
  attached:     { type: 'integer', default: -1, min: -1, max: 1, desc: 'a farmhouse with its barn under the same roof at one end (a laithe house) (-1: the type\'s own)', ...G_('Vernacular', 0) },
  shippon:      { type: 'integer', default: -1, min: -1, max: 1, desc: 'a farmstead\'s shippon: a low cow house down one side of the yard, a row of byre doors with a pitching hole over each (-1: the type\'s own)', ...G_('Vernacular', 0) },
  foldYard:     { type: 'integer', default: -1, min: -1, max: 1, desc: 'a farmstead\'s fold yard closed by dry-stone walls with a field gate between stone posts (-1: the type\'s own)', ...G_('Vernacular', 0) },
  cottages:     { type: 'integer', default: -1, min: -1, max: 12, desc: 'how many cottages a row of them holds (-1: one to about every 6 m of the lot)', ...G_('Vernacular', 0) },
  porch:        { type: 'number', default: -1, min: -1, max: 1, desc: 'the share of a cottage row\'s houses with a stone porch over the door (-1: the type\'s own)', ...G_('Vernacular', 0) },
  garden:       { type: 'integer', default: -1, min: -1, max: 1, desc: 'front gardens behind low stone walls with a gate and a flagged path, when the lot is deep enough (-1: the type\'s own)', ...G_('Vernacular', 0) },
  farmLayout:   { type: 'string', default: 'style', enum: ['style', 'U', 'L', 'line'], desc: 'how a farmstead stands round its yard: U (the house across the back, a barn and a shippon down the sides), L (the house and a barn), line (house and barn in one row, the yard walled in front); style: one by the lot', ...G_('Vernacular', 0) },
  upperFront:   { type: 'string', default: 'style', enum: ['style', 'lattice', 'plaster', 'balcony'], desc: 'a machiya\'s upper storey toward the street: a lattice band, white plaster in a timber frame, or a balcony with sliding doors', ...G_('Vernacular', 0) },
  roofKind:     { type: 'string', default: 'style', enum: ['style', 'kawara', 'shingle'], desc: 'a machiya\'s roof: kawara (rows of round grey tiles, a heavy ridge) or boards held down by battens and stones', ...G_('Vernacular', 0) },
  lanterns:     { type: 'integer', default: -1, min: -1, max: 3, desc: 'paper lanterns on a machiya: a chochin at the door, a box lantern on a bracket, a second chochin (-1: the type\'s own)', ...G_('Vernacular', 0) },
  eaves:        { type: 'number', default: 0, min: 0, max: 2, unit: 'm', desc: 'how deep a machiya\'s eaves reach out (0: the type\'s own)', ...G_('Vernacular', 0.3) },
};
/* knob tiers: essential = what the planner sets from a photo or words, expert = structure and the landmark and vernacular details, more = the rest */
const ESSENTIAL = new Set(['style', 'type', 'floors', 'palette', 'roof', 'roofMaterial', 'age', 'wear', 'landmark', 'vernacular']);
const EXPERT = new Set(['district', 'archetype', 'fitHeight', 'typology', 'frontage', 'theme', 'paint', 'wallColour', 'fittings', 'slope', 'balconyEvery', 'hillFacing', 'terraceApron']);
for (const [k, d] of Object.entries(BASE_SCHEMA)) d.tier = ESSENTIAL.has(k) ? 'essential' : EXPERT.has(k) || ((d.group === 'Landmark' || d.group === 'Vernacular') && k !== 'landmark' && k !== 'vernacular') ? 'expert' : 'more';
/** every knob of the recipe: ours, then the style packs' and the types' (building-packs.js PACK_SCHEMA, unset = the pack's own) */
export const schema = flagNoRandom({ ...BASE_SCHEMA, ...PACK_SCHEMA }, 'building');   /* storeys, bays, fittings and tier counts are left alone by Randomize (norandom.js) */
const SCHEMA_KEYS = Object.keys(BASE_SCHEMA);
export const defaults = () => Object.fromEntries(SCHEMA_KEYS.map((k) => [k, schema[k].default]));

// ---------------------------------------------------------------- what each style does by itself (scanned from its rules, so it follows the styles as they change) and what a variation may change
const scanCache = new Map();
/** The share dials a style sets itself: { awnings, shutters, acUnits }, scanned from its rule table, plus its types per class. */
export function scanStyle(id) {
  if (scanCache.has(id)) return scanCache.get(id);
  const S = STYLES[id], ops = [], walk = (l) => { for (const s of l ?? []) { if (typeof s === 'string') continue; ops.push(s); if (s.cases) for (const c of Object.values(s.cases)) if (Array.isArray(c)) walk(c); if (s.body) walk(s.body); } };
  for (const r of Object.values(S?.rules ?? {})) walk(r);
  const has = (o) => ops.some((s) => s.op === o), out = { awnings: has('awnings') || ops.some((s) => s.op === 'attach' && s.kind === 'awning') ? 0.55 : 0, shutters: has('shutters') ? 0.6 : 0, acUnits: has('acunits') ? 0.3 : 0, balcony: has('balcony') };
  scanCache.set(id, out); return out;
}
const KIT_DEF = { rails: ['bars', 'iron', 'solid', 'glass'], accents: ACCENTS, tone: [0.05, 0.95], wear: [0.1, 0.85], awnings: [0, 0.9], shutters: [0, 0.9], acUnits: [0, 0.7], balconyDepth: [0.9, 1.7], roofMats: [], massings: [], balconies: [] };
const KIT = {
  'athens-polykatoikia': { accents: ['white', 'green', 'orange', 'dark'], rails: ['bars', 'iron'], balconyDepth: [1.1, 1.8], wear: [0.25, 0.85], massings: ['topStep', 'stepped'], balconies: ['continuous', 'individual'] },
  'paris-haussmann': { accents: ['dark', 'green', 'red'], rails: ['iron'], balconyDepth: [0.7, 1.0], tone: [0.3, 0.7], wear: [0.1, 0.5], roofMats: ['slate', 'zinc'], balconies: ['continuous', 'juliet'] },
  'london-terrace': { accents: ['dark', 'green', 'red', 'blue'], rails: ['iron'], roofMats: ['slate', 'tile'], massings: [], balconies: ['juliet', 'individual'] },
  'new-york': { accents: ['dark', 'red'], rails: ['iron'], wear: [0.2, 0.9], massings: ['wedding', 'stepped', 'podium'], balconies: ['juliet', 'individual'] },
  'tokyo-pencil': { accents: ['white', 'dark', 'blue'], rails: ['iron', 'bars', 'solid'], massings: ['topStep'], balconies: ['individual', 'continuous'], wear: [0.2, 0.8] },
  'greek-island': { accents: ['blue', 'green'], rails: ['iron', 'solid'], tone: [0.75, 1], wear: [0.05, 0.4], roofMats: ['terracotta'], massings: ['topStep'], balconies: ['individual', 'juliet'] },
  'italian-town': { accents: ['green', 'dark', 'red', 'yellow'], rails: ['iron', 'solid'], roofMats: ['terracotta', 'tile'], balconies: ['juliet', 'individual'], tone: [0.2, 0.9] },
  'dutch-canal': { accents: ['dark', 'green', 'red'], rails: ['iron'], roofMats: ['slate', 'tile'], balconies: ['juliet'] },
  'nordic-wood': { accents: ['white', 'red', 'blue'], rails: ['solid', 'iron'], roofMats: ['timber', 'slate', 'zinc'], balconies: ['individual'] },
  'us-suburb': { accents: ['white', 'blue', 'dark', 'green'], rails: ['iron', 'solid'], roofMats: ['slate', 'timber', 'tile'], balconies: ['individual'] },
  'modern-glass': { accents: ['dark', 'white'], rails: ['glass'], massings: ['podium', 'taper', 'wedding', 'stepped'], balconies: ['continuous'], tone: [0.3, 0.9], wear: [0.05, 0.35] },
  favela: { accents: ['blue', 'orange', 'yellow', 'green', 'red'], rails: ['iron', 'solid', 'none'], wear: [0.4, 1], roofMats: ['zinc', 'gravel'], massings: ['stepped'], balconies: ['individual', 'none'] },
};
export const kitOf = (id) => ({ ...KIT_DEF, ...(KIT[id] ?? {}) });
/** The style-dependent dials at the values the style itself uses (what to reset them to when the style changes). */
export const styleDials = (id) => { const s = scanStyle(id), dt = STYLES[id]?.detail ?? {}; return { wealth: dt.wealth ?? 0.5, age: dt.age ?? 0.3, wet: dt.wet ?? 0.25, awnings: s.awnings, shutters: s.shutters, acUnits: s.acUnits, balconies: 'style', balconyDepth: 0, railing: 'style', accent: 'style', roof: 'style', roofMaterial: 'style', roofPitch: 0, groundFloor: 'style', facade: 'style', palette: 'style', massing: CURVES.flat, archetype: 0, district: 'auto' }; };

export function validate(p = {}) {
  const base = p.style && STYLES[p.style] ? styleDials(p.style) : {}, out = {};
  for (const k of SCHEMA_KEYS) {
    const d = schema[k]; let v = p[k] ?? base[k] ?? d.default;
    if (d.type === 'number' || d.type === 'integer') { v = +v; if (!Number.isFinite(v)) v = base[k] ?? d.default; v = clamp(v, d.min ?? -Infinity, d.max ?? Infinity); if (d.type === 'integer') v = Math.round(v); }
    else if (d.type === 'curve') v = cleanCurve(v, d);
    else if (d.enum && !d.enum.includes(v)) v = base[k] ?? d.default;
    out[k] = v;
  }
  return Object.assign(out, validatePack(p));
}
function cleanCurve(v, d) { const pts = clampCurve(v, d.curve); return pts.length >= 2 ? pts : CURVES.flat.map((q) => q.slice()); }
/** the setback at height t (0..1): the curve through its points (Catmull-Rom, a sharp point is a corner), never below 0 */
const sampleCurve = (c, t) => { const poly = curvePoly(c, 12); if (t <= poly[0][0]) return Math.max(0, poly[0][1]); for (let i = 1; i < poly.length; i++) if (poly[i][0] >= t) { const a = poly[i - 1], b = poly[i], f = (t - a[0]) / ((b[0] - a[0]) || 1e-9); return Math.max(0, a[1] + (b[1] - a[1]) * f); } return Math.max(0, poly[poly.length - 1][1]); };
const isFlat = (c) => c.every((q) => q[1] < 1e-4);

/** A seeded variation of a parameter set, inside what the style's own buildings do (the Recipe lab's "make 12 variations"): colour, wear, balcony depth, awnings, window spacing, roof surface, accent, now and then a different railing or massing. Same params + seed + amount = same result. */
export function variant(params, seed = 1, amount = 0.35) {
  const P = validate(params), kit = kitOf(P.style), sty = scanStyle(P.style), rng = stream(hash(hstr(P.style), seed | 0, 0xb17d)), out = { ...P };
  const jit = (v, lo, hi) => clamp(v + (rng() * 2 - 1) * amount * (hi - lo), lo, hi), pick = (list, p) => (list.length && rng() < p ? list[Math.floor(rng() * list.length)] : null);
  out.tone = jit(P.tone, ...kit.tone); out.wear = jit(P.wear, ...kit.wear);
  if (sty.awnings || P.awnings > 0) out.awnings = jit(P.awnings, ...kit.awnings);
  if (sty.shutters || P.shutters > 0) out.shutters = jit(P.shutters, ...kit.shutters);
  if (sty.acUnits || P.acUnits > 0) out.acUnits = jit(P.acUnits, ...kit.acUnits);
  if (P.windowSpacing > 0) out.windowSpacing = jit(P.windowSpacing, 2.2, 5);
  if (P.floorHeight > 0) out.floorHeight = jit(P.floorHeight, 2.6, 4.6);
  if (P.balconyDepth > 0) out.balconyDepth = jit(P.balconyDepth, ...kit.balconyDepth);
  out.lit = jit(P.lit, 0.25, 0.85);
  const acc = pick(kit.accents, amount * 1.6); if (acc) out.accent = acc;
  const rm = pick(kit.roofMats, amount * 1.4); if (rm) out.roofMaterial = rm;
  const rl = pick(kit.rails, amount * 0.9); if (rl && (P.railing !== 'style' || sty.balcony)) out.railing = rl;
  const bl = pick(kit.balconies, amount * 0.8); if (bl && sty.balcony !== undefined) out.balconies = bl;
  const ms = pick(kit.massings, amount * 0.9); if (ms) out.massing = CURVES[ms].map((q) => q.slice());
  else if (!isFlat(P.massing)) out.massing = P.massing.map((q) => [q[0], clamp(q[1] + (rng() * 2 - 1) * amount * 0.06, 0, 0.4), ...q.slice(2)]);
  if (rng() < amount * 0.5 && P.roofPitch > 0) out.roofPitch = jit(P.roofPitch, 0.3, 1.1);
  out.age = jit(P.age, 0, 0.85); out.wealth = jit(P.wealth, 0.1, 0.95); out.wet = jit(P.wet, 0, 0.75);
  return validate(out);
}

// ---------------------------------------------------------------- fitting: a proxy becomes a footprint
/** The footprint of a proxy as a counter-clockwise ring of [x, z] about its own centre, plus height, ground level and where to put the mesh. */
export function footprintOf(proxy) {
  let ring, h, base, cx, cz;
  const pos = proxy.pos ?? [0, 0, 0];
  if (proxy.shape === 'footprint' || proxy.poly) {
    const q = Array.isArray(proxy.poly[0]) ? proxy.poly : proxy.poly.reduce((a, v, i) => (i % 2 ? (a[a.length - 1].push(v), a) : (a.push([v]), a)), []);
    cx = q.reduce((s, p) => s + p[0], 0) / q.length; cz = q.reduce((s, p) => s + p[1], 0) / q.length; ring = q.map((p) => [p[0] - cx, p[1] - cz]); h = proxy.height ?? proxy.h ?? 10; base = proxy.base ?? pos[1] ?? 0;
  } else {
    h = proxy.height ?? proxy.h ?? (proxy.radius ? proxy.radius * 2 : 9); cx = pos[0]; cz = pos[2]; base = pos[1] - h / 2; if (proxy.base !== undefined) base = proxy.base;
    if (proxy.shape === 'cylinder' || proxy.shape === 'sphere' || (proxy.radius && !proxy.w)) {
      const r = proxy.radius ?? 3, n = r > 6 ? 16 : 12, rr = proxy.shape === 'sphere' ? r * 0.8 : r; ring = Array.from({ length: n }, (_, i) => [Math.cos((i / n) * Math.PI * 2) * rr, Math.sin((i / n) * Math.PI * 2) * rr]);
      if (proxy.shape === 'sphere') { h = r * 2; base = pos[1] - r; }
    } else {
      const w = (proxy.w ?? 8) / 2, d = (proxy.d ?? 8) / 2, c = Math.cos(proxy.yaw ?? 0), s = Math.sin(proxy.yaw ?? 0);
      ring = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([x, z]) => [x * c - z * s, x * s + z * c]);
    }
  }
  const flat = ring.flatMap((p) => p), P = ensureCCW(mk(flat));
  return { ring: P.p, h: Math.max(h, 0.5), base, cx, cz, area: polyArea(P.p) };
}
/** Tag the edges that are street sides (tag 1): all of them, the one that faces `front` (radians, 0 = +z), or that one and its right neighbour (a corner). */
function tagEdges(p, mode, front = 0) {
  const n = p.length >> 1, t = new Array(n).fill(mode === 'all' ? 1 : 0); if (mode === 'all') return t;
  const fx = Math.sin(front), fz = Math.cos(front); let best = 0, bs = -2; const sc = [];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, dx = p[2 * j] - p[2 * i], dz = p[2 * j + 1] - p[2 * i + 1], L = Math.hypot(dx, dz) || 1, s = (dz / L) * fx + (-dx / L) * fz + Math.min(L, 40) * 1e-4; sc.push(s); if (s > bs) { bs = s; best = i; } }
  t[best] = 1; if (mode === 'corner') { let b2 = -1, s2 = -2; for (let i = 0; i < n; i++) if (i !== best && sc[i] > s2 && (i === (best + 1) % n || i === (best + n - 1) % n)) { s2 = sc[i]; b2 = i; } if (b2 >= 0) t[b2] = 1; }
  return t;
}

// ---------------------------------------------------------------- the facade shader's per-building hash, mirrored (Hoskins h12, facade.js): pick a seed byte whose tint and grime are the ones asked for
const fract = (x) => x - Math.floor(x);
function h12(x, y) {
  const q = [fract(x / 1024) * 1024, fract(y / 1024) * 1024], p = [fract(q[0] * 0.1031), fract(q[1] * 0.1031), fract(q[0] * 0.1031)], d = p[0] * (p[1] + 33.33) + p[1] * (p[2] + 33.33) + p[2] * (p[0] + 33.33);
  const r = [p[0] + d, p[1] + d, p[2] + d]; return fract((r[0] + r[1]) * r[2]);
}
let SEEDTAB = null;
const seedTable = () => (SEEDTAB ??= Array.from({ length: 256 }, (_, s) => [h12(s, 3.7), h12(s, 9.1)]));    // [tint hash, grime hash] of every building seed byte
function pickSeed(tone, wear, rng) {
  const T = seedTable(), tt = clamp(tone + (rng() - 0.5) * 0.22, 0, 1), ww = clamp(wear + (rng() - 0.5) * 0.22, 0, 1); let best = 0, bd = 9;
  for (let s = 0; s < 256; s++) { const d = (T[s][0] - tt) ** 2 + (T[s][1] - ww) ** 2 + rng() * 0.002; if (d < bd) { bd = d; best = s; } }
  return best;
}

// ---------------------------------------------------------------- the rule patcher: the style's own rules, flattened and bent by the dials
const PRISM_OPS = new Set(['balcony', 'awnings', 'acunits', 'bay', 'shutters', 'windows', 'signs', 'cornice', 'band', 'glassBands', 'door', 'steps', 'porch', 'piers', 'stair']);
const FROM_DEF = { balcony: [1, -1], awnings: [1, -1], acunits: [1, -1], signs: [1, -1], shutters: [0, -1], windows: [0, -1], bay: [0, 1] };
const LOT_OPS = new Set(['wires', 'driveway']);                                  // the street's, not the building's: a standalone box has neither
function flatten(rules, list, val, out) {
  for (const s of list ?? []) {
    if (typeof s === 'string') flatten(rules, rules[s], val, out);
    else if (s.op === 'switch') { const r = s.cases[val(s.on)] ?? s.else; if (r) flatten(rules, Array.isArray(r) ? r : [r], val, out); }
    else out.push(s);
  }
  return out;
}
const idxOf = (ops, pred, from = 0) => { for (let i = from; i < ops.length; i++) if (pred(ops[i])) return i; return -1; };
const lastIdx = (ops, pred) => { for (let i = ops.length - 1; i >= 0; i--) if (pred(ops[i])) return i; return -1; };
const afterStop = (ops, i) => { const s = idxOf(ops, (o) => o.op === 'stop', i); return s >= 0 ? s + 1 : i + 1; };

function groundProgram(kind, accent) {
  const col = accent ?? 5;
  switch (kind) {
    case 'arcade': return [{ op: 'save', name: 'fit0' }, { op: 'inset', all: 2.6 }, { op: 'extrude', floors: 1 }, { op: 'emit', as: 'mass' }, { op: 'piers', w: 0.6, spacing: 4.6, round: 0, edges: 'all', off: 0, beam: true, pal: 7 }, { op: 'restore', name: 'fit0' }, { op: 'soffit', pal: 7 }];
    case 'shops': return [{ op: 'extrude', floors: 1 }, { op: 'emit', as: 'mass' }, { op: 'awnings', from: 0, to: 0, depth: 1.3, fill: 0.8, col, chance: 0.9 }, { op: 'signs', from: 0, to: 0, chance: 0.35, mode: 'blade' }];
    case 'lobby': return [{ op: 'extrude', floors: 1 }, { op: 'emit', as: 'mass', palette: 2 }, { op: 'door', bay: 'mid', w: 2.4, h: 2.7, col: 7 }, { op: 'steps', n: 2, rise: 0.3, run: 0.8, w: 2.6, pal: 7 }];
    case 'garage': return [{ op: 'extrude', floors: 1 }, { op: 'emit', as: 'mass', plain: 1 }, { op: 'windows', from: 0, to: 0, w: 2.7, h: 2.3, sill: 0.05, chance: 0.7, col: 7 }];
    default: return null;
  }
}

/** The patched op list of one building. `ctx = { val, at, P, kit, lod, hMain }`. Returns { ops, notes }. */
function patchOps(ops, P, ctx) {
  const { val, at } = ctx, notes = []; ops = ops.filter((o) => !LOT_OPS.has(o.op));
  const accentIdx = P.accent === 'style' ? undefined : ACCENTS.indexOf(P.accent);
  const mainIdx = () => { let best = -1, bf = -1; ops.forEach((o, i) => { if (o.op === 'extrude') { const f = o.floors !== undefined ? val(o.floors) : (val(o.h) ?? 0) / at.floorH; if (f > bf) { bf = f; best = i; } } }); return best; };

  // ---- storeys: the main mass takes whatever the total asks for after the style's own ground and top floors (a rule that ignores $floors cannot be fitted otherwise)
  if (ctx.N) {
    const m0 = mainIdx();
    if (m0 >= 0) {
      let others = 0; ops.forEach((o, i) => { if (o.op === 'extrude' && i !== m0) others += o.floors !== undefined ? Math.round(val(o.floors)) : Math.round(val(o.h) / at.floorH); });
      ops[m0] = { ...ops[m0], floors: Math.max(1, ctx.N - others) }; delete ops[m0].h;
    }
  }

  // ---- ground floor
  if (P.groundFloor !== 'style') {
    const g = groundProgram(P.groundFloor, accentIdx), m = mainIdx();
    if (g && m >= 0) {
      const first = idxOf(ops, (o) => o.op === 'extrude');
      if (first === m) {                                                          // the ground floor is part of the main mass: peel one floor off it and put ours underneath
        const f = ops[m].floors !== undefined ? Math.round(val(ops[m].floors)) : Math.round(val(ops[m].h) / at.floorH);
        if (f >= 2) {
          ops[m] = { ...ops[m], floors: f - 1 }; delete ops[m].h;
          for (let i = m + 1; i < ops.length; i++) { const o = ops[i]; if (PRISM_OPS.has(o.op) && typeof o.from === 'number' && o.from >= 1) ops[i] = { ...o, from: o.from - 1, ...(typeof o.to === 'number' && o.to >= 1 ? { to: o.to - 1 } : {}) }; if (o.op === 'extrude') break; }
          ops.splice(m, 0, ...g.map((o) => ({ ...o }))); ctx.groundSplit = true;
        }
      } else if (first >= 0) {                                                    // a separate ground block (Athens' stoa, shops): replace it
        const e = idxOf(ops, (o) => o.op === 'extrude', first + 1); let cut = first; while (cut < e && (ops[cut].op === 'extrude' || ops[cut].op === 'emit' || ops[cut].op === 'piers' || PRISM_OPS.has(ops[cut].op) || ops[cut].op === 'restore' || ops[cut].op === 'soffit' || ops[cut].op === 'inset' || ops[cut].op === 'save')) cut++;
        ops.splice(first, Math.max(cut, first + 1) - first, ...g.map((o) => ({ ...o })));
      }
    }
  }

  // ---- massing profile: the main mass is cut into bands, each set back by the curve; its decorations are repeated on every band
  if (!isFlat(P.massing)) {
    try {
      const m = mainIdx(), e = m >= 0 ? idxOf(ops, (o) => o.op === 'emit', m) : -1;
      if (m >= 0 && e >= 0) {
        const N = Math.max(1, Math.round(ops[m].floors !== undefined ? val(ops[m].floors) : val(ops[m].h) / at.floorH)), side = ctx.minSide, insets = [];
        for (let f = 0; f < N; f++) insets.push(Math.round(Math.min(sampleCurve(P.massing, (f + 0.5) / N) * side, side * 0.42) / 0.15) * 0.15);
        for (let f = 1; f < N; f++) insets[f] = Math.max(insets[f], insets[f - 1] * 0 + 0);        // (kept as drawn; a band that comes out wider than the one below simply overhangs it)
        const bands = []; let f0 = 0;
        for (let f = 1; f <= N; f++) if (f === N || Math.abs(insets[f] - insets[f0]) > 1e-6) { bands.push({ f0, f1: f - 1, ins: insets[f0] }); f0 = f; }
        const decor = [], keep = [];
        ops.forEach((o, i) => { if (i > e && PRISM_OPS.has(o.op) && idxOf(ops.slice(e + 1, i), (q) => q.op === 'extrude') < 0) decor.push(o); else if (i !== m && i !== e) keep.push([i, o]); });
        const first = Math.min(...[m, e]), out = []; let prev = 0;
        const rel = (o, b) => { if (!FROM_DEF[o.op]) return b.f0 === 0 || ['cornice', 'glassBands'].includes(o.op) ? [o] : []; const d = FROM_DEF[o.op]; let a = o.from !== undefined ? val(o.from) : d[0], z = o.to !== undefined ? val(o.to) : d[1]; if (a < 0) a += N; if (z < 0) z += N; a = Math.max(a, b.f0); z = Math.min(z, b.f1); if (a > z) return []; return [{ ...o, from: a - b.f0, to: z - b.f0 }]; };
        const emitOp = ops[e];
        for (const b of bands) { const nb = b.f1 - b.f0 + 1, step = b.ins - prev; if (step > 0.05) out.push({ op: 'inset', all: step }); prev = Math.max(prev, b.ins); out.push({ op: 'extrude', floors: nb }, { ...emitOp }); for (const o of decor) out.push(...rel(o, b)); }
        const outOps = []; let placed = false;
        ops.forEach((o, i) => { if (i === m) { outOps.push(...out); placed = true; return; } if (i === e) return; if (i > e && decor.includes(o)) return; outOps.push(o); });
        void first; void keep; if (placed) ops = outOps;
      }
    } catch (err) { notes.push('massing: ' + err.message); }
  }

  // ---- balconies
  const balc = () => ops.map((o, i) => (o.op === 'balcony' ? i : -1)).filter((i) => i >= 0);
  if (P.balconies === 'none') ops = ops.filter((o) => o.op !== 'balcony');
  else if (P.balconies !== 'style' || P.railing !== 'style' || P.balconyDepth > 0 || P.balconyEvery > 1) {
    let idx = balc();
    if (!idx.length && P.balconies !== 'style') {
      const m = mainIdx(), e = m >= 0 ? idxOf(ops, (o) => o.op === 'emit', m) : -1;
      if (e >= 0) { const at0 = afterStop(ops, e); ops.splice(at0, 0, { op: 'balcony', from: ctx.groundSplit ? 0 : 1, to: -1, mode: 'run', span: 0.98, depth: 1.2, rail: 'iron', h: 1.0, railc: 7, slab: '$palette' }); idx = balc(); }
    }
    for (const i of idx) {
      const o = { ...ops[i] };
      if (P.balconies === 'continuous') { o.mode = 'run'; o.span = 0.98; delete o.everyBay; delete o.fill; }
      else if (P.balconies === 'individual') { o.mode = 'bay'; o.fill = 0.55; o.everyBay = 1; }
      else if (P.balconies === 'juliet') { o.mode = 'juliet'; o.fill = 0.5; o.everyBay = 1; }
      if (P.balconies !== 'style') delete o.chance;
      if (P.balconyDepth > 0 && o.mode !== 'juliet') o.depth = P.balconyDepth;
      if (P.railing !== 'style') o.rail = P.railing;
      if (P.balconyEvery > 1) o.every = P.balconyEvery;
      if (accentIdx !== undefined && P.railing === 'solid') o.railc = accentIdx;
      ops[i] = o;
    }
  }

  // ---- awnings, shutters, air-conditioners: the style's share, or ours
  const sty = scanStyle(P.style), share = (key, opName, isAttach) => {
    const want = P[key], has = ops.some((o) => o.op === opName || (isAttach && o.op === 'attach' && o.kind === 'awning'));
    if (Math.abs(want - sty[key]) < 1e-3 && !(accentIdx !== undefined && (key === 'awnings' || key === 'shutters'))) return;
    ops = ops.filter((o) => !((o.op === opName || (isAttach && o.op === 'attach' && o.kind === 'awning')) && want <= 0.001));
    if (want <= 0.001) return;
    ops = ops.map((o) => (o.op === opName ? { ...o, chance: want, ...(accentIdx !== undefined && opName !== 'acunits' ? { col: accentIdx, cols: undefined } : {}) } : (isAttach && o.op === 'attach' && o.kind === 'awning' ? { ...o, chance: want } : o)));
    if (!has) {
      const m = mainIdx(), e = m >= 0 ? idxOf(ops, (o) => o.op === 'emit', m) : -1; if (e < 0) return; const at0 = afterStop(ops, e), g = ctx.groundSplit ? 0 : 0;
      const add = opName === 'awnings' ? { op: 'awnings', from: g, to: g, depth: 1.25, fill: 0.78, chance: want, ...(accentIdx !== undefined ? { col: accentIdx } : { cols: [5, 5, 2, 6, 0] }) }
        : opName === 'shutters' ? { op: 'shutters', from: 0, to: -1, col: accentIdx ?? 2, chance: want, skipGround: true }
          : { op: 'acunits', from: 1, to: -1, chance: want, pal: 7, out: 0.85, y: 0.05 };
      ops.splice(at0, 0, add);
    }
  };
  share('awnings', 'awnings', true); share('shutters', 'shutters', false); share('acUnits', 'acunits', false);
  // a window frame, sill and lintel in front of the facade shader's windows after every mass that has them, rainwater pipes after the main roof
  if (P.fittings > 0) {
    if (!ops.some((o) => o.op === 'windows')) ops = ops.flatMap((o) => (o.op === 'emit' && !o.plain && o.as !== 'podium' ? [o, { op: 'frames', from: 0, to: -1, edges: 'front' }] : [o]));
    const m = mainIdx(), e = m >= 0 ? idxOf(ops, (o) => o.op === 'emit', m) : -1; if (e >= 0 && !ops.some((o) => o.op === 'drains')) ops.splice(afterStop(ops, e), 0, { op: 'drains' });
  }

  // ---- roof
  const roofI = lastIdx(ops, (o) => o.op === 'roof');
  const wantType = P.roof, matStyle = P.roofMaterial !== 'style';
  if (wantType !== 'style' || matStyle || P.roofPitch > 0) {
    const cur = roofI >= 0 ? ops[roofI] : null, curType = cur ? String(val(cur.type)) : 'flat', pitched = (t) => ['gable', 'hip', 'mansard', 'stepped', 'pyramid', 'shed'].includes(t);
    let type = curType, o = cur ? { ...cur } : { op: 'roof' };
    const mat = matStyle ? (['gravel', 'green'].includes(P.roofMaterial) ? P.roofMaterial : 'tile') : undefined;
    if (wantType === 'flat') { type = 'slab'; o = { op: 'roof', type: 'slab', mat: P.roofMaterial === 'green' ? 'green' : 'gravel' }; }
    else if (wantType === 'terrace') { type = 'slab'; o = { op: 'roof', type: 'slab', mat: P.roofMaterial === 'green' ? 'green' : 'gravel' }; }
    else if (wantType === 'gable') { type = 'gable'; o = { op: 'roof', type: 'gable', ridge: 'long', pitch: 0.55, overhang: 0.4, maxRise: 6, mat: 'tile' }; }
    else if (wantType === 'hip') { type = 'hip'; o = { op: 'roof', type: 'hip', pitch: 0.5, overhang: 0.5, maxRise: 5, mat: 'tile' }; }
    else if (wantType === 'tiled') { type = 'hip'; o = { op: 'roof', type: 'hip', pitch: 0.55, overhang: 0.55, maxRise: 5, mat: 'tile' }; }
    else if (wantType === 'mansard') { type = 'mansard'; o = { op: 'roof', type: 'mansard', h1: 2.8, run: 1.5, top: 0.9, overhang: 0.15, mat: 'tile', topMat: 'tile' }; }
    if (pitched(type)) { if (mat) { o.mat = 'tile'; if (o.topMat !== undefined) o.topMat = 'tile'; } if (P.roofPitch > 0 && type !== 'mansard') o.pitch = P.roofPitch; }
    else if (mat && (type === 'slab' || type === 'flat' || type === 'parapet')) o.mat = mat === 'green' ? 'green' : 'gravel';
    if (ctx.ridge && pitched(type)) o.ridge = ctx.ridge;                          // a row house: the ridge along the street (eaves to the street, gables on the party walls) or across it
    if (roofI >= 0) ops[roofI] = o; else ops.push(o);
    const ri = roofI >= 0 ? roofI : ops.length - 1;
    if (wantType !== 'style') {                                                    // what stood on the old roof must suit the new one
      const rest = ops.slice(ri + 1).filter((q) => !(pitched(type) ? ['parapet', 'rooftop', 'scatter'].includes(q.op) : ['chimney', 'dormers'].includes(q.op)));
      if (!pitched(type)) { const at0 = rest.findIndex((q) => q.op === 'stop'); const add = [{ op: 'parapet', h: wantType === 'terrace' ? 1.05 : 0.6, t: 0.22 }]; if (!rest.some((q) => q.op === 'stop')) add.push({ op: 'stop', lod: 1 }); if (!rest.some((q) => q.op === 'rooftop')) add.push({ op: 'rooftop', kind: 'hvac', per: 120, max: 3, margin: 1.2 }, ...(wantType === 'terrace' ? [{ op: 'rooftop', kind: 'tank', tank: 'poly', per: 200, max: 2, margin: 1 }, { op: 'rooftop', kind: 'antenna', n: 1, margin: 1 }] : [])); if (!rest.some((q) => q.op === 'parapet')) rest.splice(Math.max(at0, 0) >= 0 && at0 >= 0 ? at0 : 0, 0, add[0]); rest.push(...add.slice(1)); }
      ops = [...ops.slice(0, ri + 1), ...rest];
    }
  }
  // ---- the old town (at.old): deep eaves on rafter ends and a low pitch, a cornice under them, a stone string course over the ground floor of a well-off house (read from Siena and the hill towns)
  if (at.old) {
    ops = ops.map((o) => (o.op === 'roof' && ['gable', 'hip'].includes(String(val(o.type))) ? { ...o, overhang: Math.max(val(o.overhang ?? 0.3), 0.85), rafters: 1, pitch: Math.min(val(o.pitch ?? 0.5), 0.45) } : o.op === 'cornice' ? { ...o, dy: Math.min(val(o.dy ?? 0), -0.22) } : o));     // a cornice sits under the deep eave, not through the low roof
    const m = mainIdx(), e = m >= 0 ? idxOf(ops, (o) => o.op === 'emit', m) : -1;
    if (e >= 0) { const add = []; if (!ops.some((o) => o.op === 'cornice')) add.push({ op: 'cornice', h: 0.3, out: 0.12, dy: -0.22 }); if ((at.wealth ?? 0.5) > 0.6) add.push({ op: 'band', at: 1, h: 0.18, out: 0.07, pal: 6 }); ops.splice(e + 1, 0, ...add); }
  }
  // rooftop clutter, relative
  if (Math.abs(P.rooftop - 1) > 1e-3) ops = ops.flatMap((o) => { if (o.op === 'rooftop') { const mx = Math.round((o.max ?? 8) * P.rooftop); return mx > 0 ? [{ ...o, max: mx }] : []; } if (o.op === 'scatter') return P.rooftop < 0.2 ? [] : [o]; return [o]; });
  void notes; return ops;
}

// ---------------------------------------------------------------- the typology ladder: what a box this tall and this wide is, in each style (a 54 m Haussmann block does not exist)
const sizeOf = (ring) => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < ring.length; i += 2) { x0 = Math.min(x0, ring[i]); x1 = Math.max(x1, ring[i]); z0 = Math.min(z0, ring[i + 1]); z1 = Math.max(z1, ring[i + 1]); } return { w: x1 - x0, d: z1 - z0, minSide: Math.min(x1 - x0, z1 - z0) }; };
const insetRing = (ring, d) => { const out = inset(mk(ring.slice()), d); let best = null, ba = 0; for (const q of out) { const a = polyArea(q.p); if (a > ba) { ba = a; best = q; } } return best && ba > 12 ? best.p : null; };
const boxRing = (w, d, yaw, ox = 0, oz = 0) => { const c = Math.cos(yaw), s = Math.sin(yaw); return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].flatMap(([x, z]) => [(x + ox) * c - (z + oz) * s, (x + ox) * s + (z + oz) * c]); };
const kindFor = (H, hi, lo) => (H > hi ? 'core' : H > lo ? 'mid' : 'low');
const one = (type, kind, patch) => ({ pick: { type, kind }, patch });
/** Podium + tower: the style's own building for the first storeys over the whole footprint, a glass tower set back on top of it (same bounds as the box). */
const podiumTower = (c, podiumH, towerStyle = 'modern-glass', podium = {}) => {
  const ring = insetRing(c.ring, Math.min(c.minSide * 0.17, 6)); if (!ring || c.H - podiumH < 9) return null;
  return { parts: [{ style: c.style, ring: c.ring, h: podiumH, params: { roof: 'terrace', ...podium } }, { style: towerStyle, ring, h: c.H - podiumH, pick: { type: 'tower', kind: 'core' }, params: { groundFloor: 'style', palette: 'glass' } }] };
};
const LADDER = {
  'athens-polykatoikia': (c) => (c.H < 9 ? one('ath.house', 'low') : c.H > 27 && c.minSide >= 11 ? one('ath.tower', 'core') : one('ath.poly', kindFor(c.H, 16, 0))),
  'paris-haussmann': (c) => (c.H <= 29 ? one('paris.block', kindFor(c.H, 22, 14)) : podiumTower(c, clamp(c.H * 0.5, 14, 22), 'modern-glass', { groundFloor: 'shops' }) ?? one('paris.block', 'core')),
  'london-terrace': (c) => (c.H <= 17 ? one('london.terrace', c.H > 13 ? 'core' : 'mid') : c.H <= 36 ? one('london.mansion', 'core') : { parts: [{ style: 'modern-glass', ring: c.ring, h: c.H, pick: { type: 'tower', kind: 'core' }, params: { groundFloor: 'shops' } }] }),
  'tokyo-pencil': (c) => {
    if (c.H < 12) return one('tk.house', 'low'); if (c.H <= 42) return one('tk.pencil', c.H > 24 ? 'core' : 'mid');
    const ring = insetRing(c.ring, Math.min(c.minSide * 0.14, 3)); if (!ring) return one('tk.pencil', 'core');
    return { parts: [{ style: c.style, ring: c.ring, h: c.H * 0.58, pick: { type: 'tk.pencil', kind: 'core' }, params: { roof: 'terrace' } }, { style: c.style, ring, h: c.H * 0.42, pick: { type: 'tk.pencil', kind: 'core' } }] };
  },
  'new-york': (c) => (c.H < 14 ? one('ny.brownstone', 'mid') : c.H < 30 ? one('ny.midrise', 'mid') : one('tower', 'core', { massing: CURVES.wedding })),
  'greek-island': (c) => {                                                         // tall boxes become a stacked hillside of cubes with terraces, tallest at the back
    if (c.H <= 8 || !c.isBox) return null; const n = clamp(Math.round(c.H / 3.4), 2, Math.min(5, Math.floor(c.D / 3.6))); if (n < 2) return null; const parts = [], dep = c.D / n;
    for (let i = 0; i < n; i++) {
      const h = i === 0 ? c.H : Math.max(3.1, c.H * (1 - 0.8 * i / (n - 1))), wf = 1 - 0.12 * (i % 2) - 0.05 * i, ox = (i % 2 ? 1 : -1) * c.W * (1 - wf) / 2, oz = -c.D / 2 + dep * (i + 0.5);
      parts.push({ style: c.style, ring: boxRing(c.W * wf, dep, c.yaw, ox, oz), h, pick: { type: i % 2 ? 'gi.stack' : 'gi.cube', kind: 'mid' }, params: { roof: 'terrace' }, stackOnGround: true });
    }
    return { parts };
  },
};
/*
 * typology 'row': the box's long side cut into narrow houses sharing their walls, each its own width (the style's lot width, 55 to 95 %), a storey more or less than
 * the row asks, its front set back a little or not, its rear deeper or shallower, a hip or a gable (ridge along the street; the dial roof 'gable': every house gabled, as in a Dales or Cotswold row) of its own pitch, its own seed (colour, rhythm); in an old town one house in three
 * swaps render for bare brick or back. On a slope (dial slope, rise per metre along the row toward +x of the box) each house steps up and stands on a stone plinth down to the ground at its low side.
 * The street side is the box's +z side before its yaw. A pure function of the box id and the seed.
 */
function rowPlan(P, fp, proxy, seed) {
  if (!(proxy.shape === 'box' || (proxy.w && !proxy.poly && !proxy.radius))) return null;
  let W = proxy.w ?? 8, D = proxy.d ?? 8, yaw = proxy.yaw ?? 0; if (D > W * 1.15) { [W, D] = [D, W]; yaw += Math.PI / 2; }
  const R0 = resolveStyle(P.style), cl = R0.classes.mid ?? R0.classes.core ?? R0.classes.low, lotW = cl?.lotW ?? 8, fhMid = cl ? (cl.floorH[0] + cl.floorH[1]) / 2 : 3.2, rs = stream(hash(hstr(String(proxy.id ?? 'row')), seed | 0, 0x70a));
  const n = clamp(Math.round(W / (lotW * 0.68)), 1, 24), ws = Array.from({ length: n }, () => 0.7 + rs() * 0.6), sum = ws.reduce((a, b) => a + b, 0), c = Math.cos(yaw), s = Math.sin(yaw);
  const N0 = P.floors > 0 ? P.floors : clamp(Math.round(fp.h / fhMid), 2, 8), old = P.facade === 'old' || (P.facade === 'style' && !!STYLES[P.style]?.detail?.old), parts = [], plinths = [];
  let x0 = -W / 2;
  for (let k = 0; k < n; k++) {
    const w = (ws[k] / sum) * W, xc = x0 + w / 2, r = stream(hash(hstr(String(proxy.id ?? 'row')), seed | 0, 0x70b + k)); x0 += w;
    const nf = clamp(N0 + [-1, 0, 0, 1, 1][Math.floor(r() * 5)], Math.min(2, N0), P.fitHeight === 'floors' && P.floors > 0 ? N0 : N0 + 1), sb = [0, 0, 0, 0.35, 0.7][Math.floor(r() * 5)], dk = Math.max(4, D - sb - r() * 1.6), zc = D / 2 - sb - dk / 2;     // fitHeight 'floors': no house above the storeys asked (a row of two-storey cottages)
    const gableR = r() < 0.45 || P.roof === 'gable', pitch = 0.28 + r() * 0.17, dy = P.slope * (xc + W / 2), params = { floors: nf, fitHeight: 'floors', roof: gableR ? 'gable' : P.roof === 'style' ? 'hip' : P.roof === 'gable' ? 'hip' : P.roof, roofPitch: pitch, frontage: 'front', archetype: P.archetype, district: P.district, tone: clamp(P.tone + (r() - 0.5) * 0.3, 0, 1) };
    if (old && r() < 0.34) Object.assign(params, P.palette === 'brick' ? { palette: 'plaster', tone: 0.45 + r() * 0.35 } : { palette: 'brick', tone: 0.75 + r() * 0.2 });
    parts.push({ ring: boxRing(w, dk, yaw, xc, zc), h: nf * fhMid, params, ridge: gableR ? 'front' : 'long', stackOnGround: true, dy, front: proxy.front ?? -yaw, seed8: pickSeed(params.tone, P.wear, r) });
    if (P.slope > 0) plinths.push({ x: xc * c - zc * s, z: xc * s + zc * c, ux: c, uz: s, hu: w / 2, hv: dk / 2, y0: dy - P.slope * w / 2 - 0.15, y1: dy + 0.01, pal: 6 });
  }
  return { parts, plinths };
}
/** Plan for a box: null = the plain auto class; { pick, patch } = a specific type of the style; { parts } = a stack of buildings inside the box. */
function planFor(P, fp, proxy) {
  const sz = sizeOf(fp.ring), isBox = proxy.shape === 'box' || (!!proxy.w && !proxy.poly && !proxy.radius), c = { style: P.style, H: fp.h, ring: fp.ring, minSide: sz.minSide, W: sz.w, D: sz.d, isBox, yaw: proxy.yaw ?? 0 };
  const lad = LADDER[P.style]?.(c); if (lad) return lad;
  const R = resolveStyle(P.style); let hmax = 0; for (const k of ['core', 'mid', 'low']) { const q = R.classes[k]; if (q) hmax = Math.max(hmax, q.floors[1] * q.floorH[1]); }
  return fp.h > hmax * 1.75 + 6 ? podiumTower(c, clamp(hmax * 0.8, 6, fp.h * 0.55)) : null;
}
const scaleInsets = (ops, k) => ops.map((o) => { if (o.op !== 'inset' && o.op !== 'taper') return o; const q = { ...o }; for (const key of ['front', 'side', 'rear', 'all', 'd']) if (q[key] !== undefined) q[key] = typeof q[key] === 'number' ? q[key] * k : ['mul', q[key], k]; return q; });

// ---------------------------------------------------------------- generate: one building, pure JS
const scratch = new MeshBuilder(16384);
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
/** The mesh of one building (the city's vertex format: position, normal, fuv, info; local coordinates about the footprint centre, y = 0 at the ground).
 *  proxy: see footprintOf.  opts: { seed = 1, lod = 0 (1 drops balconies and clutter) }  Returns { slice, height, floors, stats, parts? }
 *  A box outside what its style builds (a 54 m Haussmann block) is not stretched: the typology ladder picks the right kind of building, or stacks two or more inside the same bounds (dial typology: 'single' turns that off). */
function generateFlat(proxy, params, opts = {}) {
  const P = validate(params), t0 = now(), fp = footprintOf(proxy);
  if (isPackStyle(P.style)) throw new Error(`building: '${P.style}' is a style pack, built by createBuildings (the building engine needs THREE)`);
  const plan = opts.noLadder || P.landmark !== 'none' ? null : P.typology === 'row' ? rowPlan(P, fp, proxy, opts.seed ?? 1) : P.typology === 'auto' && P.vernacular === 'style' && P.archetype === 0 && P.district === 'auto' && P.floors === 0 ? planFor(P, fp, proxy) : null;
  if (plan?.parts) {
    const seed8 = opts.seed8 ?? pickSeed(P.tone, P.wear, stream(hash(hstr(String(proxy.id ?? 'b')), (opts.seed ?? 1) | 0, 0x5d)));
    let y0 = 0; const gens = plan.parts.map((pt, k) => {
      const sub = { id: String(proxy.id ?? 'b') + ':' + k, shape: 'footprint', poly: pt.ring, height: pt.h, base: 0, front: pt.front ?? proxy.front }, style = pt.style ?? P.style, stacked = !pt.stackOnGround;
      const Pk = validate({ ...(style === P.style ? P : { ...styleDials(style), tone: P.tone, wear: P.wear, lit: P.lit, frontage: P.frontage }), ...(k > 0 && stacked ? { groundFloor: 'style' } : {}), typology: 'single', archetype: 0, district: 'auto', floors: 0, ...(pt.params ?? {}), style });
      const g = genOne(sub, Pk, { ...opts, pick: pt.pick, seed8: pt.seed8 ?? seed8, ridge: pt.ridge }), r = { g, dx: g.center[0], dy: stacked ? y0 : pt.dy ?? 0, dz: g.center[1], fOff: k > 0 && stacked ? 1 : 0 }; if (stacked) y0 += pt.h; return r;
    });
    if (plan.plinths?.length) {                                                       // a row on a slope: a stone plinth under each house down to the ground at its low side
      const mb = new MeshBuilder(256); mb.wk = gens[0]?.g.slice.cn[3] ?? 0; for (const q of plan.plinths) obox(mb, q.x, q.z, q.ux, q.uz, q.hu, q.hv, q.y0, q.y1, plainInfo(q.pal, seed8));
      const sl = mb.slice(true); gens.push({ g: { slice: sl, height: 0, floors: 0, stats: { passes: 0, failed: false } }, dx: 0, dy: 0, dz: 0, fOff: 0 });
    }
    const slice = mergeSlices(gens), ms = now() - t0, height = gens.reduce((m, q) => Math.max(m, q.dy + q.g.height), 0);
    const glows = gens.flatMap((q) => (q.g.glows ?? []).map((v, i) => v + (i % 4 === 0 ? q.dx : i % 4 === 1 ? q.dy : i % 4 === 2 ? q.dz : 0)));      // lantern slots, in the merged frame
    const heat = gens.flatMap((q) => (q.g.heat ?? []).map((v, i) => v + (i % 4 === 0 ? q.dx : i % 4 === 1 ? q.dy : i % 4 === 2 ? q.dz : 0)));      // chimney tops (the snow melts round them), the same frame
    return { slice, glows, heat, height, wall: height, floors: gens.reduce((s, q) => s + q.g.floors, 0), floorH: gens[0].g.floorH, kind: 'stack', type: gens.map((q) => q.g.type).join('+'), seed8, base: fp.base, center: [fp.cx, fp.cz], size: [fp.w ?? 0, fp.d ?? 0], minSide: sizeOf(fp.ring).minSide, parts: gens.length,
      stats: { ms, passes: gens.reduce((s, q) => s + q.g.stats.passes, 0), failed: gens.some((q) => q.g.stats.failed), massing: 1, verts: slice.nv, tris: slice.ni / 3, bytes: slice.pos.byteLength + slice.cn.byteLength + slice.fuv.byteLength + slice.info.byteLength + slice.idx.byteLength, fit: fp.h > 0 ? height / fp.h : 1 } };
  }
  const Q = plan?.patch ? { ...P, ...Object.fromEntries(Object.entries(plan.patch).filter(([k]) => (k === 'massing' ? isFlat(P.massing) : P[k] === schema[k].default))) } : P;
  return genOne(proxy, validate(Q), { ...opts, pick: plan?.pick, t0 });
}
/** The mesh of one building (see generateFlat), and on a hillside (dials hillGrade and hillFacing) the house lifted level to its uphill corner on a stone base that meets the ground on the downhill
 *  side, with a terrace (dial terrace, terraceApron) on the downhill side one step lower: the base and the terrace's retaining wall are one stone block each, in the box's own frame. */
export function generate(proxy, params, opts = {}) {
  const r = generateFlat(proxy, params, opts), P = validate(params), H = hillOf(P, proxy);
  if (!H) return r;
  const f = H.f, lift = (q) => (q ?? []).map((v, i) => (i % 4 === 1 ? v + f : v)), m = { g: r, dx: 0, dy: f, dz: 0, fOff: 0 }, slice = mergeSlices([m]);
  /* the stone: the base under the house and the terrace in front are blocks of the masonry kit's dry stone (kit/masonry.js), drawn by createBuildings as one mesh a field */
  return { ...r, slice, glows: lift(r.glows), heat: lift(r.heat), height: r.height + f, stone: hillBlocks(H, true), stoneLook: stoneLookOf(P.style),
    hill: { floor: +f.toFixed(2), apron: +H.apron.toFixed(2), grade: H.grade }, stats: { ...r.stats, verts: slice.nv, tris: slice.ni / 3 } };
}
/** grey granite for the Japanese, alpine and northern styles, warm sandstone elsewhere (the masonry kit's rubble, its hue and tone) */
export const stoneLookOf = (style) => (/japan|machiya|minka|post-town|shiro|hanok|nordic|alpine|english|dales|medieval|chinese/.test(String(style)) ? 'granite' : 'sandstone');
/** the stone blocks of a house on a hillside, in the box's frame about its centre (cx, cz, hu, hv along the box's axes c, s; y0..y1 above its base): the base under the house (withBase) and the terrace */
export function hillBlocks(H, withBase = true) {
  const { c, s, W, D, f, gAt, du, dv, apron } = H, at = (u, v) => [u * c - v * s, u * s + v * c], out = [];
  const lowOf = (uc, vc, hu, hv) => Math.min(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => gAt(uc + p * hu, vc + q * hv))) - 0.4;
  if (withBase) { const [x, z] = at(0, 0); out.push({ x, z, c, s, hu: W / 2 + 0.12, hv: D / 2 + 0.12, y0: lowOf(0, 0, W / 2, D / 2), y1: f + 0.02 }); }
  /* the terrace on the downhill side (along the box axis the ground falls most toward), a step below the floor, its outer face the retaining wall */
  if (apron > 0.3) {
    const alongU = Math.abs(du) >= Math.abs(dv), sg = alongU ? Math.sign(du) : Math.sign(dv), uc = alongU ? sg * (W / 2 + apron / 2) : 0, vc = alongU ? 0 : sg * (D / 2 + apron / 2);
    const hu = alongU ? apron / 2 + 0.12 : W / 2 + 0.12, hv = alongU ? D / 2 + 0.12 : apron / 2 + 0.12, [x, z] = at(uc, vc);
    out.push({ x, z, c, s, hu, hv, y0: lowOf(uc, vc, alongU ? apron / 2 : W / 2, alongU ? D / 2 : apron / 2), y1: f - 0.18 });
  }
  return out;
}
/** the ground plane under a box on a hillside, in the box's frame (null on flat ground or for a row, which steps its own houses): gAt(u, v) the ground relative to the box's base at its centre,
 *  f the floor (the uphill corner and a hand's height), du, dv the downhill direction, apron the terrace's reach */
export function hillOf(P, proxy) {
  /* a single house given the row's slope: its front edge (0, the box's -z side) is the downhill side */
  if (!(P.hillGrade > 0.005) && P.slope > 0.005 && P.typology !== 'row' && P.vernacular !== 'cottages') P = { ...P, hillGrade: P.slope, hillFacing: 270 };
  if (!(P.hillGrade > 0.005) || P.typology === 'row' || !(proxy.shape === 'box' || (proxy.w && !proxy.poly && !proxy.radius))) return null;
  const a = (P.hillFacing * Math.PI) / 180, du = Math.cos(a), dv = Math.sin(a), gAt = (u, v) => -P.hillGrade * (u * du + v * dv), W = proxy.w ?? 8, D = proxy.d ?? 8, yaw = proxy.yaw ?? 0;
  const hi = Math.max(gAt(-W / 2, -D / 2), gAt(W / 2, -D / 2), gAt(W / 2, D / 2), gAt(-W / 2, D / 2));
  return { c: Math.cos(yaw), s: Math.sin(yaw), W, D, f: hi + 0.15, gAt, du, dv, grade: P.hillGrade, apron: P.terrace * P.terraceApron * Math.min(1, P.hillGrade / 0.08) };
}
/** the stone blocks as one mesh: each block's four sides and its top, the masonry kit's rubble (kit/masonry.js), grey granite or warm sandstone (one material per look) */
const STONE_LOOKS = { granite: { kind: 'rubble', hue: -0.7, tone: 0.32 }, sandstone: { kind: 'rubble', hue: 0.35, tone: 0.62 } };
async function stoneMesh(env, blocks) {
  const { THREE } = env, M = await import('./kit/masonry.js'), group = new THREE.Group(); group.name = 'building-stone';
  const byLook = new Map(); for (const b of blocks) { const k = STONE_LOOKS[b.look] ? b.look : 'sandstone'; if (!byLook.has(k)) byLook.set(k, []); byLook.get(k).push(b); }
  for (const [look, list] of byLook) {
    const pos = [], nrm = [], idx = [];
    const quad = (P, n) => { const v0 = pos.length / 3; for (const p of P) { pos.push(...p); nrm.push(...n); } idx.push(v0, v0 + 1, v0 + 2, v0, v0 + 2, v0 + 3); };
    for (const b of list) {
      const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => [b.x + b.c * p * b.hu - b.s * q * b.hv, b.z + b.s * p * b.hu + b.c * q * b.hv]);
      for (let i = 0; i < 4; i++) { const A = C[i], B2 = C[(i + 1) % 4], dx = B2[0] - A[0], dz = B2[1] - A[1], L = Math.hypot(dx, dz) || 1; quad([[A[0], b.y0, A[1]], [A[0], b.y1, A[1]], [B2[0], b.y1, B2[1]], [B2[0], b.y0, B2[1]]], [dz / L, 0, -dx / L]); }
      quad(C.map((p) => [p[0], b.y1, p[1]]).reverse(), [0, 1, 0]);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setIndex(idx); g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, M.masonryMaterial(env, STONE_LOOKS[look], 'body')); mesh.castShadow = true; mesh.receiveShadow = true; mesh.layers.enable(LAYER_SHADOW); mesh.layers.enable(LAYER_AO); mesh.name = 'stone-' + look; group.add(mesh);
  }
  group.geometry = { dispose: () => group.children.forEach((m) => m.geometry.dispose()) };
  return group;
}
function mergeSlices(list) {
  let nv = 0, ni = 0; for (const q of list) { nv += q.g.slice.nv; ni += q.g.slice.ni; }
  const pos = new Float32Array(nv * 3), cn = new Int8Array(nv * 4), fuv = new Float32Array(nv * 2), info = new Uint8Array(nv * 4), idx = new Uint32Array(ni), b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; let v0 = 0, i0 = 0;
  for (const { g, dx, dy, dz, fOff } of list) {
    const s = g.slice, off = [dx, dy, dz];
    for (let v = 0; v < s.nv; v++) { pos[(v0 + v) * 3] = s.pos[v * 3] + dx; pos[(v0 + v) * 3 + 1] = s.pos[v * 3 + 1] + dy; pos[(v0 + v) * 3 + 2] = s.pos[v * 3 + 2] + dz; fuv[(v0 + v) * 2] = s.fuv[v * 2]; fuv[(v0 + v) * 2 + 1] = s.fuv[v * 2 + 1] + (fOff && (s.info[v * 4] < 32 || s.info[v * 4] >> 5 === KIND.old) ? fOff : 0); }
    cn.set(s.cn, v0 * 4); info.set(s.info, v0 * 4); for (let k = 0; k < s.ni; k++) idx[i0 + k] = s.idx[k] + v0;
    for (let q = 0; q < 3; q++) { b[q] = Math.min(b[q], s.bounds[q] + off[q]); b[q + 3] = Math.max(b[q + 3], s.bounds[q + 3] + off[q]); } v0 += s.nv; i0 += s.ni;
  }
  return { nv, ni, pos, cn, fuv, info, idx, bounds: b };
}
function genOne(proxy, P, opts = {}) {
  const t0 = opts.t0 ?? now(), fp = footprintOf(proxy), seed = opts.seed ?? 1, lod = opts.lod ?? 0;
  const R = resolveStyle(P.style), rules = { ...GRAMMAR.rules, ...LANDMARK_RULES, ...CLASSICAL_RULES, ...VERNACULAR_RULES, ...R.rules }, id = hash(hstr(String(proxy.id ?? 'b')), seed | 0, 0x6b1d), rng = stream(id ^ 0x5eed);
  const ring = fp.ring, n = ring.length >> 1, front = proxy.front ?? 0, tags = tagEdges(ring, P.frontage, front), minSide = sizeOf(ring).minSide;
  const frontLen = tags.reduce((s, t, i) => { if (!t) return s; const j = (i + 1) % n; return Math.max(s, Math.hypot(ring[2 * j] - ring[2 * i], ring[2 * j + 1] - ring[2 * i + 1])); }, 0);
  // the class: the style's building class for the district, bent to this box
  const kinds = ['core', 'mid', 'low', 'rural'].filter((k) => R.classes[k]), H = fp.h, mid = (c) => (c.floors[0] + c.floors[1]) / 2 * (c.floorH[0] + c.floorH[1]) / 2, pk = opts.pick;
  const kind = pk?.kind && R.classes[pk.kind] ? pk.kind : P.district !== 'auto' && R.classes[P.district] ? P.district : kinds.reduce((b, k) => (Math.abs(mid(R.classes[k]) - H) < Math.abs(mid(R.classes[b]) - H) ? k : b), kinds[0]);
  const cls = JSON.parse(JSON.stringify(R.classes[kind])); cls.params = R.params;
  const types = Object.entries(cls.mix).filter(([, w]) => w > 0).sort((a, b) => b[1] - a[1]).map(([k]) => k), pickT = () => { const tot = types.reduce((s, k) => s + cls.mix[k], 0); let u = rng() * tot; for (const k of types) { u -= cls.mix[k]; if (u < 0) return k; } return types[0]; };
  const type = P.landmark !== 'none' ? 'lm.' + P.landmark : P.vernacular !== 'style' ? 'vn.' + P.vernacular : pk?.type ?? (types.length ? (P.archetype > 0 ? types[Math.min(P.archetype, types.length) - 1] : pickT()) : 'block');
  cls.mix = { [type]: 1 }; cls.setF = cls.setS = [0, 0]; cls.setR = [0, 0];
  cls.tier = (cls.tier ?? [2, 3]).map((v) => Math.min(v, minSide * 0.1)); cls.crown = (cls.crown ?? [0, 0]).map((c) => Math.min(c, Math.max(0, Math.floor((minSide * 0.5 - 2 - cls.tier[1]) / 2.4))));      // a podium's setback and a crown's tiers are for a big lot: shrink them to this box
  if (cls.attrs?.depth) cls.attrs.depth = [400, 400];
  if (P.palette !== 'style') cls.palette = [P.palette === 'coloured' ? COLOURED : PALETTES.indexOf(P.palette)];
  if (P.windowSpacing >= 2) cls.bayW = [P.windowSpacing, P.windowSpacing];
  const fh0 = P.floorHeight >= 2.5 ? P.floorHeight : lerp(cls.floorH[0], cls.floorH[1], rng()), freeH = P.fitHeight === 'floors' && P.floors > 0;
  const lot = { id, zone: { style: 'fit', kind, d: 0.5 }, poly: mk(ring.slice(), tags), front: frontLen, area: fp.area, cx: 0, cz: 0, ox: fp.cx ?? 0, oz: fp.cz ?? 0, plaza: false, theme: P.theme > 0 ? P.theme : (opts.seed ?? 1) | 0, paint: P.paint, wallSlot: P.wallColour };
  const mb = scratch, nSeed = opts.seed8 ?? pickSeed(P.tone, P.wear, rng);
  let mScale = 1, kin = 1, plain = false;
  const build = (N, fh) => {
    cls.floors = [N, N]; cls.floorH = [fh, fh]; cls.params = 'storeys' in R.params ? { ...R.params, storeys: N } : R.params; mb.reset();
    const at = lotAttributes(cls, lot); at.seed8 = nSeed; at.floorH = floorOf(floorCode(fh)); if (P.roofMaterial !== 'style') at.roofTone = P.roofMaterial === 'coppi' ? 'coppi' : undefined;      // coppi is built as style 16 from the start, so its hips get their caps (the post-pass below only recolours the plain tiles)
    at.fit = P.fittings; at.age = P.age; at.wealth = P.wealth; at.wet = P.wet; at.care = P.wear; if (P.climate !== 'style') at.climate = P.climate; if (P.facade !== 'style') at.old = P.facade === 'old';
    at.lm = { plan: P.plan, tower: P.tower, top: P.top, belfry: P.belfry, lights: P.lights, arches: P.arches, rose: P.rose, clock: P.clock, louvres: P.louvres, pinnacles: P.pinnacles, dome: P.dome, domeMat: P.domeMat, ribs: P.ribs, lantern: P.lantern, banded: P.banded, front: P.front, rubble: P.rubble, columns: P.columns, order: P.order, ruin: P.ruin };       // the landmark dials (city/landmarks.js): 'style' and -1 leave the rule's own
    at.vn = { throughs: P.throughStones, cart: P.cartDoor, outshut: P.outshut, attached: P.attached, shippon: P.shippon, fold: P.foldYard, layout: P.farmLayout === 'style' ? -1 : ['U', 'L', 'line'].indexOf(P.farmLayout), upper: P.upperFront, roofKind: P.roofKind, lanterns: P.lanterns, eave: P.eaves > 0 ? P.eaves : -1, pitch: P.roofPitch > 0 ? P.roofPitch : -1, mat: P.roofMaterial, cottages: P.cottages, porch: P.porch, garden: P.garden, slope: P.slope };      // the vernacular dials (city/vernacular.js), the same way
    mb.wk = weatherCode(at);      // the building's weathering on every vertex (lichen, soot, moss and charred timber in the facade shader: mesh.js weatherCode)
    const d0 = new Deriver(mb, rules, lot, at, lod), val = (v) => d0.val(v); let ops;
    if (plain) ops = [{ op: 'extrude', floors: N }, { op: 'emit', as: 'mass' }, { op: 'cornice', h: 0.3, out: 0.2 }, { op: 'roof', type: 'parapet' }];
    else {
      const key = rules[type] ? type : 'Lot', flat = flatten(rules, rules[key], val, []), PP = mScale === 1 ? P : { ...P, massing: P.massing.map((q) => [q[0], q[1] * mScale, ...q.slice(2)]) };
      ops = patchOps(flat, PP, { val, at, P: PP, lod, minSide, N, ridge: opts.ridge }); if (kin !== 1) ops = scaleInsets(ops, kin);
    }
    const d = new Deriver(mb, { ...rules, __fit: ops }, lot, at, lod, null); d.run('__fit'); if (d.pending) mb.cap(d.pending.poly.p, d.pending.y, d.info(KIND.roof, 0));
    return { d, at };
  };
  let N = P.floors > 0 ? P.floors : clamp(Math.round(H / fh0), 1, 70), fh = clamp(fh0, 2.5, 5), r, passes = 0;
  const fit = () => {                                                                // a first guess from the box height, then up to two corrections from what the walls and the roof really came to
    r = build(N, fh); passes++;
    if (!freeH) for (let it = 0; it < 2 && r.d.y > 0 && !r.d.fail; it++) {
      const rise = Math.max(0, r.d.height - r.d.y), want = H - rise, c = r.d.y / (N * fh); if (want < 2.5 || Math.abs(want / r.d.y - 1) < 0.012) break;
      const N2 = P.floors > 0 ? N : clamp(Math.round(want / (c * fh0)), 1, 70), fh2 = clamp(want / (c * N2), 2.5, 5); N = N2; fh = fh2; r = build(N, fh); passes++;
    }
  };
  for (const [ki, ms] of [[1, 1], [1, 0.5], [0.5, 0.5], [0.25, 0.25], [0, 0]]) { kin = ki; mScale = ms; fit(); if (!r.d.fail && r.d.y > 0 && mb.nv) break; }     // the setbacks plus the style's own insets ate the footprint: ease them off, step by step
  if (r.d.fail || !mb.nv) { plain = true; kin = 1; mScale = 1; fit(); }
  const floors = N, slice = mb.slice(true), info = slice.info, glows = r.d.glows ?? []; mb.wk = 0;
  if (P.roofMaterial !== 'style') {                                                // roof surfaces: the shader's roof styles 2..7 on the pitched faces, green on the flat ones
    const rs = ROOF_STYLE[P.roofMaterial] ?? 1;
    for (let v = 0; v < slice.nv; v++) { const k = Math.floor(info[v * 4] / 32), st = info[v * 4] % 32; if (k === KIND.roof && st <= 1) { if (st === 1) info[v * 4] = k * 32 + rs; else if (P.roofMaterial === 'green') info[v * 4] = k * 32 + 7; } }
  }
  // a house of rubble: `rubble` 1 moves the windowed walls of the sandstone palette past RUBBLE bays, so the facade shader lays its coursed-rubble stone between the windows as on the barns (the windows keep their fractional bay; landmarks and vernacular types flag their own walls)
  if (P.rubble === 1 && (P.landmark ?? 'none') === 'none') for (let v = 0; v < slice.nv; v++) { const k = Math.floor(info[v * 4] / 32), st = info[v * 4] % 32; if (k === KIND.wall && st === 6 && slice.fuv[v * 2] < RUBBLE) slice.fuv[v * 2] += RUBBLE; }
  const ms = now() - t0;
  return { slice, glows, heat: mb.heat ? mb.heat.slice() : [], height: r.d.height, wall: r.d.y, floors, floorH: fh, kind, type, seed8: nSeed, base: fp.base, center: [fp.cx, fp.cz], size: [fp.w ?? 0, fp.d ?? 0], minSide,
    stats: { ms, passes, failed: !!r.d.fail || plain, massing: mScale, insets: kin, verts: slice.nv, tris: slice.ni / 3, bytes: slice.pos.byteLength + slice.cn.byteLength + slice.fuv.byteLength + slice.info.byteLength + slice.idx.byteLength, fit: H > 0 ? r.d.height / H : 1 } };
}

// ---------------------------------------------------------------- the page side: meshes, the shared materials, growth
const cityCache = new WeakMap();
/** The city light stack of a page: pass env.city = { look, mats, shadows } (what createCityMaterials made), or this makes a plain one (a CityLook and the shared materials, no shadows, no AO). */
export function cityOf(env) {
  if (env.city) return env.city; let c = cityCache.get(env.renderer ?? env);
  if (!c) { const look = new CityLook(env.THREE, env.TSL); c = { look, mats: createCityMaterials(env.THREE, env.TSL, look, {}), shadows: null, made: true }; cityCache.set(env.renderer ?? env, c); }
  return c;
}
export function sliceToMesh(THREE, q, material) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(q.pos, 3)); g.setAttribute('cn', new THREE.BufferAttribute(q.cn, 4, true)); g.setAttribute('fuv', new THREE.BufferAttribute(q.fuv, 2)); g.setAttribute('info', new THREE.BufferAttribute(q.info, 4, true));
  g.setIndex(new THREE.BufferAttribute(q.nv < 65536 ? Uint16Array.from(q.idx) : q.idx, 1));
  const b = q.bounds; g.boundingBox = new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5])); g.boundingSphere = new THREE.Sphere(g.boundingBox.getCenter(new THREE.Vector3()), g.boundingBox.getSize(new THREE.Vector3()).length() / 2 + 1);
  const m = new THREE.Mesh(g, material); m.layers.enable(LAYER_SHADOW); m.layers.enable(LAYER_AO); return m;
}
const TIER_LOD = { phone: { lodAfter: 6, maxTris: 90000 }, desktop: { lodAfter: 80, maxTris: 600000 }, high: { lodAfter: 200, maxTris: 1200000 } };

/* createField for buildings: one mesh per building sharing the city's facade material (one pipeline). opts: { params, seed, tier, perProxy: (proxy, i) => params patch, merge, focus: [x, z] }. Returns a Field. */
export function createBuildings(env, proxies, opts = {}) {
  const { THREE } = env, city = cityOf(env), tier = opts.tier ?? 'desktop', TL = TIER_LOD[tier] ?? TIER_LOD.desktop, seed = opts.seed ?? 1;
  const field = { id: 'building', recipe, proxies, params: validate(opts.params), tier, seed, group: new THREE.Group(), time: 0, items: [], city, tris: 0, stats: { ms: 0, first: 0, buildings: 0 }, growing: null };
  field.group.name = 'recipe-field-building';
  const clear = () => { for (const it of field.items) { field.group.remove(it.mesh); unregisterHeat(it.mesh); it.mesh.geometry.dispose(); } field.items = []; if (field.packs) { field.group.remove(field.packs.group); field.packs.street.dispose(); field.packs = null; } if (field.stone) { field.group.remove(field.stone); field.stone.geometry.dispose(); field.stone = null; } };
  /* the style packs' buildings (building-packs.js): one street of the building engine, merged per cell, level of detail by distance; its meshes join the city's shadow and AO layers */
  let packMeshes = 0;
  const packLayers = () => { const g = field.packs?.group; if (!g || g.children.length === packMeshes) return; packMeshes = g.children.length; g.traverse((o) => { if (o.isMesh) { o.layers.enable(LAYER_SHADOW); o.layers.enable(LAYER_AO); } }); };
  const DEF = defaults(); let makeToken = 0;
  function buildPacks(packItems) {
    const tp = performance.now(); field.packs = createPackBuildings(env, packItems, { seed, defaults: DEF, lodNear: opts.lodNear, lodFar: opts.lodFar }); field.packs.page = pageKnobsOf(field.params); field.group.add(field.packs.group); packMeshes = 0; packLayers();
    const st = field.packs.street.stats; field.packs.ms = performance.now() - tp; field.packs.height = Math.max(...packItems.map((it) => it.fp.h));
    if (field.growing?.on) field.packs.group.position.y = -field.packs.height;
    for (const it of packItems) city.shadows?.touch?.(it.fp.cx, it.fp.cz);
    field.tris += st.trianglesByLod?.[1] ?? 0; Object.assign(field.stats, { buildings: field.stats.buildings + packItems.length, tris: field.tris, packs: packItems.length, packMs: +field.packs.ms.toFixed(1), packStats: st });
  }
  /* the packs' six materials are lit by the scene's lights (MeshStandardNodeMaterial), the city's by its own look: on a page with no light (the city stack alone) a sun and a sky light follow the look;
     the engine's sky (glass reflections, the rooms behind the panes) follows the look always */
  let lightChecked = false;
  const packLight = () => {
    const L = city.look?.U, sys = field.packs?.system; if (!L || !sys) return;
    sys.setSky({ zenith: L.skyTop.value, horizon: L.skyHor.value, ground: L.gnd.value, sunDir: L.sunDir.value, sunColor: L.sunCol.value });
    applyPage(sys, { night: L.night.value, wet: L.wet.value, snow: snowNow().amount ?? 0, page: field.packs.page });
    if (!lightChecked && field.group.parent) {
      lightChecked = true; let root = field.group; while (root.parent) root = root.parent; let lit = false; root.traverse((o) => { if (o.isLight && !o.userData.packLight) lit = true; });
      if (!lit) { const sun = new env.THREE.DirectionalLight(0xffffff, 2.2), hemi = new env.THREE.HemisphereLight(0xbcd2ff, 0x6b6150, 1.0); sun.userData.packLight = hemi.userData.packLight = true; field.packLights = { sun, hemi }; field.group.add(sun, sun.target, hemi); }
    }
    const pl = field.packLights; if (pl) { const d = L.sunDir.value; pl.sun.position.set(d.x * 400, d.y * 400, d.z * 400); pl.sun.color.copy(L.sunCol.value).multiplyScalar(0.5); pl.hemi.color.copy(L.skyHor.value); pl.hemi.groundColor.copy(L.gnd.value); }
  };
  const applyLit = () => { const L = city.look; L.U.lit.value = L.cur.lit = field.params.lit; L.to = { ...L.to, lit: field.params.lit }; };       // the page's light: windows lit at night (one value for the field; the time of day keeps the rest)
  function make() {
    const t0 = performance.now(); clear();
    const order = proxies.map((p, i) => [p, i]).sort((a, b) => { const f = opts.focus ?? [0, 0], da = Math.hypot((a[0].pos?.[0] ?? 0) - f[0], (a[0].pos?.[2] ?? 0) - f[1]), db = Math.hypot((b[0].pos?.[0] ?? 0) - f[0], (b[0].pos?.[2] ?? 0) - f[1]); return da - db; });
    let tris = 0, k = 0, times = []; const packItems = [];
    for (const [proxy, i] of order) {
      const Pi = validate({ ...field.params, ...(proxy.params ?? {}), ...(opts.perProxy?.(proxy, i) ?? {}) }), lod = k >= TL.lodAfter || tris > TL.maxTris ? 1 : (opts.lod ?? 0);
      if (isPackStyle(Pi.style)) { const fp = footprintOf(proxy), pairs = []; for (let j = 0; j < fp.ring.length; j += 2) pairs.push([fp.ring[j], fp.ring[j + 1]]); const tags = tagEdges(fp.ring, Pi.frontage === 'all' ? 'front' : Pi.frontage, proxy.front ?? 0); packItems.push({ proxy, index: i, P: Pi, fp: { ...fp, ring: pairs }, front: Math.max(0, tags.indexOf(1)), hill: hillOf(Pi, proxy) }); continue; }
      const g = generate(proxy, Pi, { seed, lod }), mesh = sliceToMesh(THREE, g.slice, city.mats.facade);
      mesh.position.set(g.center[0], g.base, g.center[1]); mesh.name = 'building-' + (proxy.id ?? i); if (g.glows?.length) mesh.userData.glows = g.glows; if (g.heat?.length) registerHeat(mesh, g.heat); field.group.add(mesh);      // glows: lantern slots [x, y, z, kind] in the mesh's frame (1 a paper lantern, 2 a box lantern), lit by the page
      field.items.push({ proxy, index: i, mesh, gen: g, params: Pi, y0: g.base, delay: (hash(hstr(String(proxy.id ?? i)), seed) % 1000) / 1000 * 0.5 }); tris += g.stats.tris; k++; times.push(g.stats.ms);
    }
    /* the hillside's stone: the bases and terraces of every house on a slope, ours and the packs' (theirs draw their own base, so only the terrace), one mesh of the masonry kit's dry stone */
    const blocks = []; for (const it of field.items) for (const b of it.gen.stone ?? []) blocks.push({ ...b, x: b.x + it.mesh.position.x, z: b.z + it.mesh.position.z, y0: b.y0 + it.y0, y1: b.y1 + it.y0, look: it.gen.stoneLook });
    for (const it of packItems) if (it.hill) for (const b of hillBlocks(it.hill, false)) blocks.push({ ...b, x: b.x + it.fp.cx, z: b.z + it.fp.cz, y0: b.y0 + it.fp.base, y1: b.y1 + it.fp.base, look: stoneLookOf(it.P.style) });
    if (blocks.length) { const tk = makeToken + 1; field.stoneP = stoneMesh(env, blocks).then((m) => { if (field.disposed || tk !== makeToken) { m.geometry.dispose(); return; } field.stone = m; field.group.add(m); }).catch((e) => console.warn('building stone', e?.message ?? e)); }
    field.tris = tris; field.stats = { ms: performance.now() - t0, buildings: k, perBuilding: times.reduce((a, b) => a + b, 0) / Math.max(1, k), first: times[0] ?? 0, tris, bytes: field.items.reduce((s, it) => s + it.gen.stats.bytes, 0) };
    /* the packs' buildings: now when the engine is loaded, else once it is (the first pack on a page waits for its module, about 1 MB; field.ready resolves after) */
    const token = ++makeToken; field.pending = null;
    if (packItems.length) { if (packEngine()) buildPacks(packItems); else field.pending = loadPackEngine().then(() => { if (token === makeToken && !field.disposed) buildPacks(packItems); return field; }); }
    applyLit(); snowDial(field, Math.max(0, ...field.items.map((it) => it.params.snow ?? 0)));      // a building "in snow" lays the page's snow (sdk/src/city/snow.js: the highest of every dial, setSnow and the weather)
    for (const it of field.items) city.shadows?.touch?.(it.mesh.position.x, it.mesh.position.z);
  }
  /** patch: any dials. Changing the style resets the style-dependent dials to the new style's own unless the patch sets them. */
  field.setParams = (patch) => {
    const next = { ...field.params, ...patch };
    if (patch.style && patch.style !== field.params.style) Object.assign(next, styleDials(patch.style), patch);
    field.params = validate(next); make(); if (field.growing) field.items.forEach((it) => { it.mesh.position.y = it.y0 - it.gen.height; });
  };
  field.update = (camera, now = field.time) => {
    field.time = now; if (city.made) city.look.update(1 / 60); tickHeat(camera);
    if (field.packs && camera) { field.packs.street.update(camera); packLayers(); packLight(); }
    const g = field.growing;
    if (g && field.packs) { const t = clamp((now - g.t0) / g.dur, 0, 1), e = 1 - Math.pow(1 - t, 3) * (1 + 1.4 * t); field.packs.group.position.y = -field.packs.height * (1 - (g.on ? e : 1 - e)); if (t >= 1 && !field.items.length) { field.growing = null; field.packs.group.position.y = g.on ? 0 : -field.packs.height; } }
    if (g && field.items.length) {
      /* e: 0 -> 1 with a little overshoot. on: the building rises from under the ground; off: it starts at full height and sinks */ let all = true; for (const it of field.items) { const t = clamp((now - g.t0 - it.delay) / g.dur, 0, 1), e = 1 - Math.pow(1 - t, 3) * (1 + 1.4 * t); it.mesh.position.y = it.y0 - it.gen.height * (1 - (g.on ? e : 1 - e)); if (t < 1) all = false; }
      if (all) { field.growing = null; for (const it of field.items) it.mesh.position.y = it.y0 - (g.on ? 0 : it.gen.height); } for (const it of field.items) city.shadows?.touch?.(it.mesh.position.x, it.mesh.position.z);
    }
  };
  field.step = () => {};
  field.grow = (on = true, dur = 1.6, now = field.time) => { field.growing = { on, dur, t0: now }; if (on) { for (const it of field.items) it.mesh.position.y = it.y0 - it.gen.height; if (field.packs) field.packs.group.position.y = -field.packs.height; } };
  field.setTime = (name, immediately) => { city.look.set(name, immediately); applyLit(); };
  field.dispose = () => { field.disposed = true; clear(); snowDial(field, 0); field.group.parent?.remove(field.group); };
  make();
  Object.defineProperty(field, 'ready', { get: () => field.pending ?? Promise.resolve(field), configurable: true }); Object.defineProperty(field, 'done', { get: () => field.ready, configurable: true });
  return field;
}

const WORDS = [['balcony', { balconies: 'continuous' }], ['balconies', { balconies: 'continuous' }], ['juliet', { balconies: 'juliet' }], ['awning', { awnings: 0.8 }], ['awnings', { awnings: 0.8 }], ['shutters', { shutters: 0.8 }], ['shuttered', { shutters: 0.8 }], ['arcade', { groundFloor: 'arcade' }], ['stoa', { groundFloor: 'arcade' }], ['colonnade', { groundFloor: 'arcade' }],
  ['shops', { groundFloor: 'shops' }], ['lobby', { groundFloor: 'lobby' }], ['garage', { groundFloor: 'garage' }], ['mansard', { roof: 'mansard' }], ['gable', { roof: 'gable' }], ['gabled', { roof: 'gable' }], ['hip', { roof: 'hip' }], ['flat', { roof: 'flat' }], ['terrace', { roof: 'terrace' }], ['rooftop', { roof: 'terrace' }], ['tiled', { roof: 'tiled' }], ['slate', { roofMaterial: 'slate' }], ['terracotta', { roofMaterial: 'terracotta' }], ['coppi', { roofMaterial: 'coppi' }], ['cotto', { roofMaterial: 'coppi' }],
  ['zinc', { roofMaterial: 'zinc' }], ['timber', { roofMaterial: 'timber' }], ['thatch', { roofMaterial: 'straw' }], ['green', { roofMaterial: 'green' }], ['brick', { palette: 'brick' }], ['concrete', { palette: 'concrete' }], ['glass', { palette: 'glass' }], ['plaster', { palette: 'plaster' }], ['pastel', { palette: 'pastel' }], ['sandstone', { palette: 'sandstone' }], ['white', { palette: 'white' }],
  ['weathered', { wear: 0.85 }], ['old', { wear: 0.8 }], ['grimy', { wear: 0.95 }], ['new', { wear: 0.08 }], ['clean', { wear: 0.05 }], ['stepped', { massing: CURVES.stepped }], ['terraced', { massing: CURVES.terraces }], ['tapered', { massing: CURVES.taper }], ['setback', { massing: CURVES.topStep }], ['podium', { massing: CURVES.podium }],
  ['church', { landmark: 'church' }], ['chapel', { landmark: 'church', plan: 'hall', tower: 'none' }], ['basilica', { landmark: 'church', plan: 'aisled' }], ['gothic', { arches: 'pointed' }], ['romanesque', { arches: 'round' }],
  ['cathedral', { landmark: 'cathedral' }], ['duomo', { landmark: 'cathedral' }], ['dome', { landmark: 'dome' }], ['domed', { landmark: 'dome' }], ['cupola', { landmark: 'dome' }], ['rotunda', { landmark: 'dome' }], ['baptistery', { landmark: 'dome', plan: 'octagon' }],
  ['striped', { banded: 1 }], ['banded', { banded: 1 }], ['copper', { domeMat: 'copper' }], ['verdigris', { domeMat: 'verdigris' }],
  ['campanile', { landmark: 'campanile' }], ['belfry', { landmark: 'campanile' }], ['bell-tower', { landmark: 'campanile' }], ['clock', { clock: 1 }], ['spire', { top: 'spire' }], ['crenellated', { top: 'crenels' }], ['battlements', { top: 'crenels' }],
  ['temple', { landmark: 'temple' }], ['doric', { landmark: 'temple', order: 'doric' }], ['ionic', { order: 'ionic' }], ['corinthian', { order: 'corinthian' }], ['peristyle', { landmark: 'temple' }], ['ruined', { ruin: 0.6 }], ['ruins', { ruin: 0.7 }],
  ['barn', { vernacular: 'barn' }], ['field-barn', { vernacular: 'barn' }], ['cart', { cartDoor: 1 }], ['outshut', { outshut: 1 }], ['lean-to', { outshut: 1 }], ['farmhouse', { vernacular: 'farmhouse' }], ['laithe', { vernacular: 'farmhouse', attached: 1 }], ['farmstead', { vernacular: 'farmstead' }], ['farmyard', { vernacular: 'farmstead' }], ['steading', { vernacular: 'farmstead' }], ['cottages', { vernacular: 'cottages' }], ['porches', { porch: 0.85 }], ['shippon', { shippon: 1 }], ['cowhouse', { shippon: 1 }], ['louvred', { louvres: 1 }], ['louvres', { louvres: 1 }], ['pinnacled', { pinnacles: 1 }], ['pinnacles', { pinnacles: 1 }],
  ['machiya', { vernacular: 'machiya' }], ['minka', { vernacular: 'machiya' }], ['lattice', { upperFront: 'lattice' }], ['kawara', { roofKind: 'kawara' }], ['shingle', { roofKind: 'shingle' }], ['lantern', { lanterns: 2 }], ['lanterns', { lanterns: 2 }]];
/* a colour word before shutters, doors or awnings names the accent, not the roof: the patch, and the words without it */
const ACC_NOUN = new Set(['shutters', 'shutter', 'shuttered', 'doors', 'door', 'awnings', 'awning']);
function accentWords(ws) { const out = [], patch = {}; for (let i = 0; i < ws.length; i++) { if (ACCENTS.includes(ws[i]) && ACC_NOUN.has(ws[i + 1])) { patch.accent = ws[i]; continue; } out.push(ws[i]); } return { ws: out, patch }; }
const STOP = new Set(['the', 'and', 'with', 'house', 'houses', 'building', 'style', 'century', 'block', 'new', 'old']);
const PACK_LIST = PACK_STYLES.map((id) => { const s = packStyleInfo(id); return { id, types: s.types ?? [], words: [...new Set(`${s.label} ${s.region ?? ''}`.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2 && !STOP.has(w)))] }; });
/* every type's phrases (building-type-words.js), longest first; the everyday types a city style builds itself (a house, a church, a barn) never pull the words to a pack */
const CITY_TYPES = new Set(['house', 'terrace', 'church', 'temple', 'tower', 'barn', 'gate', 'bridge', 'shop', 'market', 'apartment', 'civic', 'warehouse', 'kiosk']);
const TYPE_WORDS = Object.entries(TYPE_ALIASES).filter(([t]) => !CITY_TYPES.has(t)).flatMap(([t, ps]) => [t, ...ps].map((p) => [p.toLowerCase().replace(/[^a-z\- ]+/g, ' ').replace(/\s+/g, ' ').trim(), t])).concat([['skyscraper', 'supertall']]).sort((a, b) => b[0].length - a[0].length);
/* Words -> a style id and a patch of dials. Styles are scored on their tags and name; the rest are the dial words above. */
export function promptToBuilding(text, base = {}) {
  const aw = accentWords(String(text).toLowerCase().replace(/[^a-z\- ]+/g, ' ').split(/\s+/).filter(Boolean)), ws = aw.ws, scores = {};
  for (const [id, s] of Object.entries(STYLES)) { let sc = 0; for (const w of ws) { if ((s.tags ?? []).includes(w)) sc += 2; if (id.split('-').includes(w) || s.name.toLowerCase() === w || (s.region ?? '').toLowerCase() === w) sc += 3; } if (sc) scores[id] = sc; }
  const best = Object.entries(scores).sort((a, b) => b[1] - a[1])[0], patch = { ...aw.patch }, applied = aw.patch.accent ? ['accent'] : [];
  for (const [w, p] of WORDS) if (ws.includes(w)) { Object.assign(patch, p); applied.push(w); }
  { const sn = snowOfWords(text); if (sn) { patch.snow = sn.amount; applied.push('snow'); } }      // "in snow", "a dusting of snow", "thawing" (city/snow.js)
  /*
 * the style packs answer words no city style does (an alpine chalet, a pagoda, a castle, a mosque): its id 3, a word of its label or region 2; a city style that scores keeps the words
 * ; a type's word (castle, lighthouse, windmill, mosque...) sets the pack building's type
 */
  const said = ' ' + ws.join(' ') + ' ', tw = TYPE_WORDS.find(([w]) => said.includes(' ' + w + ' ')), ps = {};
  for (const s of PACK_LIST) { let sc = 0; for (const w of ws) { if (s.id.split('-').includes(w)) sc += 3; else if (s.words.includes(w)) sc += 2; } if (tw && s.types.includes(tw[1])) sc += 2; if (sc) ps[s.id] = sc; }
  let pack = Object.entries(ps).sort((a, b) => b[1] - a[1])[0] ?? null;
  if (tw && !(pack && PACK_LIST.find((s) => s.id === pack[0])?.types.includes(tw[1]))) pack = [styleForType(tw[1]), (pack?.[1] ?? 0) + 1];
  const usePack = pack && (!best || pack[1] > best[1] || tw), style = usePack ? pack[0] : best ? best[0] : base.style ?? 'athens-polykatoikia';
  if (isPackStyle(style) && tw) { patch.type = tw[1]; applied.push(tw[0]); }
  return { params: validate({ ...base, ...(base.style !== style && STYLES[style] ? styleDials(style) : {}), ...patch, style }), style, applied, styleScore: (usePack ? pack[1] : best?.[1]) ?? 0 };
}
/*
 * Knob values from a photo: ref = { wall, roof, whole: cropStats of the building's crops (fit-stats.js), size_m: { w, d, h }, words, light,
 * part: the photo reading's record of the building (scene.parts[id]: its material word and albedo) }.
 * The wall's colour, seen as albedo, picks the palette (red and saturated: brick; very dark brown: weathered timber; light and smooth: white or plaster; else stone) and its tone (a grey stone a low
 * tone, the facade's grey gritstone; a warm one a high tone, honey sandstone); how mottled the wall is says its wear and age; the roof crop's colour its material; words name the type and its knobs
 * (barn, cart door, laithe, machiya, lanterns: the dial words above) and win over the photo; the height in metres sets the storeys. Never structure beyond the schema: every value is clamped to it.
 */
const PART_PALETTE = { brick: 'brick', stone: 'sandstone', render: 'plaster', plaster: 'plaster', stucco: 'plaster', concrete: 'concrete', marble: 'white', glass: 'glass', timber: 'darkBrick', wood: 'darkBrick' };
const PART_ROOF = { slate: 'slate', tiles: 'terracotta', tile: 'terracotta', thatch: 'straw', metal: 'zinc' };
export function fitBuilding(ref = {}) {
  const aw = accentWords(String(ref.words ?? '').toLowerCase().replace(/[^a-z\- ]+/g, ' ').split(/\s+/).filter(Boolean)), out = { ...aw.patch }, W = ref.wall ?? ref.whole, Rf = ref.roof, ws = aw.ws;
  for (const [w, p] of WORDS) if (ws.includes(w)) Object.assign(out, p);
  { const sn = snowOfWords(ref.words); if (sn) out.snow = sn.amount; }
  const named = new Set(Object.keys(out)), PT = ref.part ?? null;
  // the photo reading's part: its material word (SigLIP 2) names the wall and roof material, its albedo (Marigold) is the true colour
  if (PT?.material) { const m = PART_PALETTE[PT.material], r = PART_ROOF[PT.material]; if (m && !named.has('palette')) { out.palette = m; named.add('palette'); } if (r && !named.has('roofMaterial')) { out.roofMaterial = r; named.add('roofMaterial'); } }
  if (W?.median || PT?.albedo) {
    // a wall in shade reads darker than its stone: its colour is taken between the median and its lit cluster (the stones the light still catches); the reading's albedo needs no such guess
    const a = PT?.albedo ?? toAlbedo(W.light ? mixHex(W.median, W.light, 0.45) : W.median, 0.6, ref.light), L = lumaOf(a), S = satOf(a), Hh = hueOf(a), tex0 = W?.figure?.texture ?? W?.contrast ?? 0.1, rough = out.rubble === 1 || ['barn', 'farmhouse', 'farmstead', 'cottages'].includes(out.vernacular) || ref.kind === 'tower', tex = rough ? tex0 * 0.5 : tex0;      // rubble's own joints are texture, not wear
    if (!named.has('palette')) out.palette = S > 0.3 && (Hh < 26 || Hh > 340) && L > 0.12 ? 'brick' : L < 0.12 ? 'darkBrick' : L > 0.6 && tex < 0.09 ? (S < 0.08 ? 'white' : 'plaster') : 'sandstone';
    const warm = S > 0.2 && Hh >= 18 && Hh <= 62;
    out.tone = out.palette === 'sandstone' ? (warm ? clamp(0.6 + (L - 0.3) * 0.9, 0.6, 1) : clamp((L - 0.18) * 1.5, 0.05, 0.45)) : clamp((L - 0.12) * 1.5, 0, 1);
    if (!named.has('wear')) out.wear = clamp(0.25 + tex * 2.4, 0.1, 0.95);
    out.age = clamp(0.4 + (0.38 - L) * 0.7 + tex * 1.4, 0.1, 1);
  }
  if (Rf?.median && !named.has('roofMaterial')) {
    const a = toAlbedo(Rf.median, 0.6, ref.light), L = lumaOf(a), S = satOf(a), Hh = hueOf(a);
    out.roofMaterial = S > 0.32 && (Hh < 36 || Hh > 340) ? 'terracotta' : S > 0.05 && S < 0.22 && Hh >= 18 && Hh <= 70 && L > 0.2 ? 'stone-slate' : S > 0.22 && Hh > 70 && Hh < 170 ? 'green' : S > 0.2 && Hh < 55 && L < 0.32 ? 'timber' : L > 0.5 && S < 0.1 ? 'zinc' : 'slate';
  }
  const h = ref.size_m?.h;
  if (h > 0) {
    if (out.vernacular === 'barn') { out.floors = 1; out.floorHeight = clamp(h * 0.62, 2.6, 5); }
    else if (out.landmark === 'campanile' || ref.kind === 'tower') { out.floors = clamp(Math.round(h / 4), 2, 20); out.floorHeight = clamp(h / out.floors, 3, 6); }      // a tower: its whole height is the shaft (the crenels and pinnacles stand on it)
    else { const fh = out.vernacular === 'machiya' ? 2.8 : out.vernacular === 'farmhouse' || out.vernacular === 'farmstead' || out.vernacular === 'cottages' ? 2.9 : 3.1; out.floors = clamp(Math.round((h * 0.72) / fh), 1, 70); out.floorHeight = fh; }
    out.fitHeight = 'floors';
  }
  return clampKnobs(schema, out);
}
/** Which building preset a proxy of this size gets in a style: its height decides tower / block / house (by the style's own classes), the footprint decides the district. */
export function buildingsOverProxies(proxies, style = 'athens-polykatoikia', opts = {}) {
  const items = proxies.map((proxy, i) => { const fp = footprintOf(proxy), params = validate({ ...styleDials(style), ...(opts.params ?? {}), style }); return { proxy, id: proxy.id ?? i, style, params, height: fp.h, footprint: fp.area }; });
  return { style, items, create: (env, o = {}) => createBuildings(env, proxies, { params: { ...validate({ ...styleDials(style), ...(opts.params ?? {}), style }) }, seed: opts.seed ?? 1, tier: opts.tier, ...o }) };
}
/* proxies of these classes become buildings; words pick the preset among the building presets. Merge into scene-map's CLASS_MAP. */
export const BUILDING_CLASS_MAP = { building: [{ recipe: 'building', words: ['building', 'house', 'apartment', 'block', 'tower', 'city'], share: 1 }], box: [{ recipe: 'building', words: ['building', 'block', 'house'], share: 1 }], tower: [{ recipe: 'building', words: ['tower', 'office', 'skyscraper', 'glass'], share: 1 }] };

// ---------------------------------------------------------------- presets: a building per style and a few of the city's special ones id, name, the box it was designed on (w, d, h in metres: also the preview proxy), tags (what a prompt would say), one sentence, the dials. A dial left out is the style's own. extra (optional): variations (named knob sets on the menu: { name: { about, knobs } }) and variationOf (the preset this one was made from: its lineage)
const D = (id, name, box, tags, d, params, extra = {}) => ({ id, name, proxy: { shape: 'box', w: box[0], d: box[1], h: box[2] }, tags, d, params, ...extra });
// Siena: bare brick in the Sienese hue (the facade's brick at a high tone, sdk/src/city/facade.js), the house's fittings from HOUSE_FITTINGS (shared with settle)
const SIENA_BRICK = { palette: 'brick', tone: 0.9, wear: 0.5 }, SIENA_PALAZZO = { ...HOUSE_FITTINGS['siena-palazzo'], ...SIENA_BRICK, roof: 'hip', roofMaterial: 'coppi' };
export const PRESET_DEFS = [
  D('athens-polykatoikia', 'Athens polykatoikia', [14, 16, 22], ['athens', 'greek', 'greece', 'polykatoikia', 'apartment', 'block', 'concrete', 'balcony', 'awning', 'flats'], 'The Athens apartment block of the 1960s: a balcony slab on every floor, fabric awnings, a set-back top floor with solar heaters and aerials.', { style: 'athens-polykatoikia', archetype: 1, balconies: 'continuous', awnings: 0.7, acUnits: 0.5, tone: 0.45, wear: 0.55 }),
  D('athens-stoa-block', 'Athens block on a stoa', [16, 18, 24], ['athens', 'greek', 'stoa', 'arcade', 'colonnade', 'pilotis', 'apartment', 'block', 'concrete', 'balcony'], 'An Athens block standing on a stoa of square columns, deep continuous balconies and a stepped top floor.', { style: 'athens-polykatoikia', archetype: 1, groundFloor: 'arcade', balconies: 'continuous', balconyDepth: 1.6, awnings: 0.85, acUnits: 0.6, tone: 0.2, wear: 0.65, massing: CURVES.topStep }),
  D('athens-hillside', 'Athens hillside house', [11, 13, 12], ['athens', 'greek', 'hillside', 'small', 'apartment', 'plaster', 'terrace', 'low'], 'A four-storey plaster apartment house with a roof terrace and a balcony for every flat.', { style: 'athens-polykatoikia', archetype: 1, floors: 4, fitHeight: 'floors', balconies: 'individual', awnings: 0.5, acUnits: 0.35, tone: 0.78, wear: 0.4, roof: 'terrace', palette: 'plaster' }),
  D('athens-office-1970s', 'Athens 1970s office tower', [18, 18, 46], ['athens', 'greek', 'office', 'tower', '1970s', 'stripes', 'vertical', 'stone', 'piers', 'dark glass'], 'A 1970s office tower: vertical stone piers and dark glass strips, an open ground floor on columns, aerials on the roof.', { style: 'athens-polykatoikia', archetype: 2, district: 'core', tone: 0.35, wear: 0.6, lit: 0.45 }),
  D('paris-haussmann', 'Paris Haussmann block', [18, 20, 24], ['paris', 'french', 'france', 'haussmann', 'haussmannian', 'mansard', 'limestone', 'cream', 'iron', 'balcony', 'dormer', 'chimney'], 'Cream limestone to the street line: a shop floor, long iron balconies on the second and fifth floors, a zinc mansard with dormers and chimneys.', { style: 'paris-haussmann', tone: 0.5, wear: 0.25 }),
  D('london-terrace', 'London terrace house', [6.5, 16, 15], ['london', 'british', 'england', 'terrace', 'georgian', 'victorian', 'row house', 'brick', 'townhouse', 'chimney'], 'A narrow brick terrace house: sash windows, a door up a flight of steps, a slate roof with chimney stacks on the party walls.', { style: 'london-terrace', archetype: 1, tone: 0.5, wear: 0.5 }),
  D('london-corner-pub', 'London corner pub', [11, 12, 14], ['london', 'british', 'pub', 'corner', 'tavern', 'shop', 'brick', 'victorian', 'sign'], 'A brick corner building with a dark shop floor on two streets, hanging signs and a few flats above.', { style: 'london-terrace', archetype: 2, frontage: 'corner', groundFloor: 'shops', accent: 'dark', awnings: 0.2, tone: 0.55, wear: 0.6 }),
  D('new-york-brownstone', 'New York brownstone', [6, 18, 14], ['new york', 'nyc', 'brownstone', 'stoop', 'row house', 'walk-up', 'brick', 'american', 'cornice'], 'A narrow dark brownstone: a stoop up to the door, a heavy cornice, fire escapes on the back.', { style: 'new-york', district: 'mid', archetype: 1, palette: 'darkBrick', tone: 0.6, wear: 0.45 }),
  D('new-york-tower', 'New York setback tower', [26, 26, 72], ['new york', 'nyc', 'tower', 'skyscraper', 'setback', 'wedding cake', 'art deco', 'office', 'brick', 'stepped'], 'A tower that steps back as it rises, in the manner of the 1930s: three tiers, a water tank and aerials on top.', { style: 'new-york', district: 'core', archetype: 1, massing: CURVES.wedding, tone: 0.5, wear: 0.3 }),
  D('tokyo-pencil', 'Tokyo pencil building', [6, 10, 38], ['tokyo', 'japan', 'japanese', 'pencil', 'narrow', 'slender', 'signs', 'neon', 'air conditioner', 'mixed use'], 'A slender mixed-use tower on a tiny plot: a balcony and an air-conditioner on every floor, blade signs down the front.', { style: 'tokyo-pencil', district: 'core', balconies: 'individual', acUnits: 0.55, tone: 0.55, wear: 0.4 }),
  D('greek-island-house', 'Greek island house', [10, 12, 8], ['greek', 'island', 'cyclades', 'santorini', 'mykonos', 'whitewashed', 'white', 'cube', 'blue', 'terrace', 'stairs', 'mediterranean'], 'Whitewashed cubes stepped up a hillside with blue doors and shutters, outside stairs and flat roof terraces.', { style: 'greek-island', tone: 0.95, wear: 0.15 }),
  D('italian-palazzo', 'Italian palazzo', [18, 20, 17], ['italian', 'italy', 'palazzo', 'town house', 'tuscan', 'portico', 'roman', 'ochre', 'shutters', 'terracotta', 'coppi'], 'A four-storey town palace in ochre plaster: green shutters, a rusticated ground floor, a tiled hip roof.', { style: 'italian-town', district: 'core', tone: 0.35, wear: 0.4, accent: 'green' },
    { variations: { 'Sienese brick': { about: 'bare warm brick, few shutters, no balconies, very old and well kept (Siena)', knobs: SIENA_PALAZZO }, 'Hill town': { about: 'three storeys of worn ochre stone, every window shuttered', knobs: { district: 'mid', floors: 3, fitHeight: 'floors', palette: 'sandstone', tone: 0.6, wear: 0.6, age: 0.65, shutters: 0.9 } } } }),
  D('siena-palazzo', 'Sienese brick palazzo', [16, 18, 17], ['italian', 'italy', 'siena', 'sienese', 'tuscan', 'tuscany', 'palazzo', 'town house', 'brick', 'gothic', 'medieval', 'terracotta', 'coppi'], 'A Sienese town palace in warm bare brick: four tall storeys, few shutters, no balconies, a low terracotta hip roof.', { style: 'italian-town', district: 'core', archetype: 1, ...SIENA_PALAZZO, wear: 0.77, age: 0.59 },
    { variationOf: 'italian-palazzo' }),
  D('tuscan-hill-house', 'Tuscan hill-town house', [8, 10, 10.5], ['italian', 'italy', 'tuscan', 'tuscany', 'siena', 'hill town', 'village', 'house', 'terracotta', 'coppi', 'plaster', 'ochre', 'shutters', 'medieval'], 'A narrow three-storey house of a Tuscan hill town: warm plaster under a low terracotta roof, green shutters on every window, old and sun-baked.',
    { style: 'italian-town', district: 'mid', archetype: 1, floors: 3, fitHeight: 'floors', roof: 'hip', roofMaterial: 'coppi', palette: 'plaster', tone: 0.62, ...HOUSE_FITTINGS['tuscan-hill-house'], wear: 0.68, age: 0.42 },
    { variations: { 'Sienese brick': { about: 'bare warm brick instead of plaster (Siena)', knobs: SIENA_BRICK }, 'Ochre stone': { about: 'worn ochre stone blocks', knobs: { palette: 'sandstone', tone: 0.6 } }, 'Poor and crumbling': { about: 'very old, little money: faded paint, shutters askew or gone', knobs: { age: 0.9, wealth: 0.15, wear: 0.85 } },
      'Stone farmhouse': { about: 'a Tuscan farmhouse of coursed rubble stone, brick round its arched door and windows, few shutters (podere)', knobs: { palette: 'sandstone', tone: 0.3, wear: 0.6, floors: 2, wealth: 0.55, shutters: 0.3 } } } }),
  D('siena-row', 'Sienese street row', [34, 11, 13], ['italian', 'italy', 'siena', 'sienese', 'tuscan', 'tuscany', 'row', 'terrace', 'street', 'hill town', 'slope', 'houses', 'terracotta', 'coppi', 'brick', 'medieval'],
    'A row of narrow Sienese houses sharing their walls up a sloping street: each its own height, depth and roof, render and bare brick side by side, Tuscan chimneys, now and then a roof loggia or a dovecote.',
    { style: 'italian-town', district: 'mid', archetype: 1, typology: 'row', slope: 0.1, floors: 4, roof: 'hip', roofMaterial: 'coppi', palette: 'plaster', tone: 0.62, ...HOUSE_FITTINGS['tuscan-hill-house'], wear: 0.58, age: 0.6 },
    { variationOf: 'tuscan-hill-house', variations: { 'Level street': { about: 'the same row on level ground', knobs: { slope: 0 } }, 'Steep lane': { about: 'a steep lane: the houses step up a storey every few doors', knobs: { slope: 0.2 } }, 'Brick row': { about: 'bare Sienese brick, render here and there', knobs: SIENA_BRICK } } }),
  // landmarks: the church and the campanile as components of the grammar (sdk/src/city/landmarks.js: masonry, the arch, the roofs), with members for other places
  D('siena-san-domenico', 'Sienese brick Gothic church', [62, 30, 52], ['church', 'gothic', 'brick', 'siena', 'sienese', 'italian', 'italy', 'tuscan', 'tuscany', 'basilica', 'lancet', 'rose window', 'bell tower', 'crenellated', 'landmark', 'medieval', 'terracotta'],
    'A brick Gothic hall church on a cross plan (San Domenico, Siena): a long nave and a transept under low terracotta roofs, tall lancets between buttresses, a chancel with a rose window over three lancets, chapels beside it, a crenellated tower at the end.',
    { style: 'italian-town', district: 'core', landmark: 'church', plan: 'cross', tower: 'end', top: 'crenels', belfry: 1, lights: 1, arches: 'pointed', rose: 1, clock: 0, floors: 5, floorHeight: 4.6, fitHeight: 'floors', ...SIENA_BRICK },
    { variations: { 'Aisled basilica': { about: 'a nave with lean-to aisles and a clerestory, a spired campanile beside the front', knobs: { plan: 'aisled', tower: 'side', top: 'spire', belfry: 3, lights: 2 } }, 'Romanesque': { about: 'round arches throughout', knobs: { arches: 'round' } }, 'Stone': { about: 'grey coursed stone instead of brick', knobs: { palette: 'sandstone', tone: 0.3 } } } }),
  D('stone-parish-church', 'Stone parish church', [30, 15, 26], ['church', 'parish church', 'village', 'stone', 'english', 'gothic', 'tower', 'battlements', 'aisles', 'slate', 'landmark', 'clock'],
    'A parish church of grey coursed stone: a nave with lean-to aisles and a clerestory, a lower chancel, a battlemented tower with a clock at the west end over the door, slate roofs.',
    { style: 'english-village', landmark: 'church', plan: 'aisled', tower: 'front', top: 'crenels', belfry: 1, lights: 2, arches: 'pointed', rose: 0, clock: 1, floors: 2, floorHeight: 4.2, fitHeight: 'floors', palette: 'sandstone', tone: 0.3, wear: 0.55, roofMaterial: 'slate' },
    { variationOf: 'siena-san-domenico', variations: { 'Village spire': { about: 'a stone spire with pinnacles instead of the battlements', knobs: { top: 'spire' } }, 'Brick': { about: 'red brick, a terracotta roof', knobs: { palette: 'brick', tone: 0.3, roofMaterial: 'coppi' } }, 'No tower': { about: 'a bell gable on the front instead of the tower', knobs: { tower: 'none' } } } }),
  // the board's top request: the church for farm villages, the stone parish church's member for the Dales (C12: a preset of the church op, its walls of the barns' coursed rubble)
  D('dales-parish-church', 'Dales parish church', [24, 11, 16], ['church', 'parish church', 'village', 'farm village', 'dales', 'yorkshire', 'english', 'england', 'stone', 'rubble', 'gritstone', 'tower', 'square tower', 'west tower', 'battlements', 'slate', 'stone slate', 'landmark', 'rural', 'countryside'],
    'A Dales parish church of grey rubble stone: a low nave and a lower chancel under stone-slate roofs, pointed windows in dressed surrounds, a squat square tower with battlements at the west end over the door; old, damp, lichen on the stone and moss on the roofs.',
    { style: 'english-village', landmark: 'church', plan: 'hall', tower: 'front', top: 'crenels', belfry: 1, lights: 2, arches: 'pointed', rose: 0, clock: 0, rubble: 1, louvres: 1, pinnacles: 1, floors: 1, floorHeight: 5.4, fitHeight: 'floors', palette: 'sandstone', tone: 0.22, wear: 0.65, age: 0.85, wealth: 0.35, wet: 0.65, climate: 'wet', roofMaterial: 'stone-slate' },
    { variationOf: 'stone-parish-church', variations: { 'With aisles': { about: 'lean-to aisles and a clerestory, a bigger village', knobs: { plan: 'aisled' } }, 'Clock tower': { about: 'a clock on the tower', knobs: { clock: 1 } }, 'Dressed stone': { about: 'coursed dressed blocks instead of rubble, younger', knobs: { rubble: 0, age: 0.55 } }, 'Bell gable': { about: 'a small chapel of ease: a bell gable on the front, no tower', knobs: { tower: 'none' } } } }),
  D('wayside-chapel', 'Chapel', [11, 7, 10], ['chapel', 'church', 'small', 'village', 'wayside', 'bell', 'bell gable', 'italian', 'tuscan', 'plaster', 'terracotta', 'landmark'],
    'A small chapel: a nave and a narrower chancel under a terracotta roof, round-arched windows, a door with an oculus over it, a bell gable on the front.',
    { style: 'italian-town', landmark: 'church', plan: 'hall', tower: 'none', arches: 'round', rose: 0, floors: 1, floorHeight: 4.8, fitHeight: 'floors', palette: 'plaster', tone: 0.7, wear: 0.5 },
    { variationOf: 'stone-parish-church', variations: { 'Stone chapel': { about: 'grey coursed stone, a pointed door', knobs: { palette: 'sandstone', tone: 0.3, arches: 'pointed' } }, 'Brick chapel': { about: 'bare Sienese brick', knobs: SIENA_BRICK } } }),
  D('siena-servi-campanile', 'Sienese brick campanile', [8, 8, 58], ['campanile', 'bell tower', 'tower', 'belfry', 'brick', 'siena', 'sienese', 'italian', 'italy', 'tuscan', 'romanesque', 'spire', 'landmark', 'medieval'],
    'A square brick campanile (Santa Maria dei Servi, Siena): six tiers of round-arched openings that gain a light as they climb, stone string courses and colonnettes, a steep brick spire with four pinnacles.',
    { style: 'italian-town', landmark: 'campanile', top: 'spire', belfry: 6, lights: 3, arches: 'round', clock: 0, ...SIENA_BRICK, age: 0.72, climate: 'hot' },
    { variations: { 'Crenellated tower': { about: 'San Domenico\'s tower: one tall arch a side under a corbelled parapet with merlons', knobs: { top: 'crenels', belfry: 1, lights: 1 } }, 'Village campanile': { about: 'plastered, two tiers of biforas, a low tiled pyramid', knobs: { top: 'low', belfry: 2, lights: 2, palette: 'plaster', tone: 0.6 } }, 'Gothic': { about: 'pointed arches', knobs: { arches: 'pointed' } }, 'Bell gable': { about: 'a campanile a vela as on Siena\'s roofs:a brick wall with three arches and their bells under a tiled gable, a cross on top', knobs: { top: 'vela', lights: 3, floors: 2, fitHeight: 'floors' } } } }),
  D('clock-tower', 'Clock tower', [6, 6, 26], ['clock tower', 'clock', 'tower', 'campanile', 'town hall', 'stone', 'belfry', 'landmark', 'square', 'piazza'],
    'A stone clock tower: a clock face on every side, an open belfry of biforas over it, a low tiled pyramid roof on eaves.',
    { style: 'italian-town', landmark: 'campanile', top: 'low', belfry: 1, lights: 2, arches: 'round', clock: 1, palette: 'sandstone', tone: 0.45, wear: 0.5 },
    { variationOf: 'siena-servi-campanile', variations: { 'Brick': { about: 'bare Sienese brick', knobs: SIENA_BRICK }, 'Battlements': { about: 'a corbelled parapet with merlons instead of the roof', knobs: { top: 'crenels' } } } }),
  D('stacked-church-tower', 'Stacked church tower', [10, 10, 80], ['church tower', 'tower', 'steeple', 'spire', 'dutch', 'amsterdam', 'westerkerk', 'renaissance', 'clock', 'octagon', 'crown', 'landmark', 'brick'],
    'A Dutch Renaissance church tower in the manner of Amsterdam\'s Westerkerk: a dark brick shaft, a stone stage with clocks, two open octagons and a lantern, a lead needle and a gilt crown.',
    { style: 'dutch-canal', landmark: 'campanile', top: 'stacked', belfry: 1, lights: 2, arches: 'round', clock: 1, palette: 'brick', tone: 0.1, wear: 0.4 },
    { variationOf: 'siena-servi-campanile' }),
  // the cathedral and the dome family: Siena's Duomo on San Domenico's cross plan, the Koepelkerk (reference/amsterdam), the Cycladic chapels (reference/mykonos)
  D('siena-duomo', 'Sienese cathedral', [90, 52, 82], ['cathedral', 'duomo', 'siena', 'sienese', 'italian', 'italy', 'tuscan', 'tuscany', 'marble', 'striped', 'banded', 'dome', 'campanile', 'rose window', 'landmark', 'medieval', 'romanesque', 'gothic'],
    'A cathedral in the manner of Siena\'s Duomo: walls banded in white and dark green marble, a cross plan with a dome on a hexagonal drum over the crossing, a front of three portals under gables with turrets, a gallery and a great rose, a striped campanile whose tiers gain a light each.',
    { style: 'italian-town', district: 'core', landmark: 'cathedral', floors: 6, floorHeight: 4.6, fitHeight: 'floors', palette: 'white', tone: 0.5, wear: 0.35 },
    { variationOf: 'siena-san-domenico', variations: { 'Gothic': { about: 'pointed arches', knobs: { arches: 'pointed' } }, 'Florentine dome': { about: 'a pointed dome of terracotta tiles with white ribs', knobs: { dome: 'pointed', domeMat: 'tile', ribs: 12 } }, 'Brick cathedral': { about: 'bare Sienese brick, no bands', knobs: { palette: 'brick', tone: 0.9, banded: 0 } }, 'Banded brick': { about: 'dark brick with bands of pale stone', knobs: { palette: 'brick', tone: 0.15 } } } }),
  D('amsterdam-koepelkerk', 'Domed round church', [42, 42, 46], ['dome', 'domed', 'cupola', 'round church', 'rotunda', 'church', 'lantern', 'copper', 'dutch', 'amsterdam', 'koepelkerk', 'lutheran', 'brick', 'landmark'],
    'A round brick church under a copper dome in the manner of Amsterdam\'s Koepelkerk: a sixteen-sided body with two rows of arched windows, a ring roof up to a drum, a raised ribbed dome and a lantern with its own cupola.',
    { style: 'dutch-canal', landmark: 'dome', plan: 'round', dome: 'raised', domeMat: 'copper', ribs: 16, lantern: 1, floors: 3, floorHeight: 5, fitHeight: 'floors', palette: 'brick', tone: 0.6, wear: 0.4 },
    { variations: { 'Verdigris': { about: 'the copper gone green', knobs: { domeMat: 'verdigris' } }, 'Lead dome': { about: 'a grey lead dome with eight ribs', knobs: { domeMat: 'lead', ribs: 8 } }, 'Octagonal baptistery': { about: 'an octagon in banded marble under a pointed tiled dome', knobs: { plan: 'octagon', dome: 'pointed', domeMat: 'tile', ribs: 8, palette: 'white', banded: 1 } } } }),
  D('cycladic-dome-chapel', 'Cycladic domed chapel', [7, 6, 7], ['chapel', 'church', 'dome', 'domed', 'cycladic', 'greek', 'greece', 'island', 'mykonos', 'santorini', 'whitewashed', 'white', 'red dome', 'blue dome', 'bell', 'landmark'],
    'A small whitewashed chapel of the Cyclades: a box under a flat roof with a soft parapet, a painted door and small windows, a bell gable on the front, a red dome on a short drum, a cross.',
    { style: 'greek-island', landmark: 'dome', plan: 'square', dome: 'half', domeMat: 'red', ribs: 0, lantern: 0, floors: 1, floorHeight: 3.6, fitHeight: 'floors', palette: 'white', wear: 0.2 },
    { variationOf: 'amsterdam-koepelkerk', variations: { 'Blue dome': { about: 'a blue dome and door', knobs: { domeMat: 'blue' } }, 'Saucer dome': { about: 'a low saucer dome', knobs: { dome: 'saucer' } } } }),
  // the classical temple: a member of the landmarks on the kit's column (city/classical.js)
  D('greek-doric-temple', 'Greek Doric temple', [15, 33, 10], ['temple', 'greek temple', 'doric', 'doric temple', 'classical', 'greek', 'greece', 'ancient', 'peristyle', 'colonnade', 'columns', 'portico', 'pediment', 'marble', 'hephaisteion', 'parthenon', 'paestum', 'athens', 'ruin', 'landmark', 'monument'],
    'A Greek Doric temple in marble (the Hephaisteion): three steps up to a peristyle of fluted columns, six across the front and thirteen down the sides, a walled cella with a porch of two columns, a frieze of triglyphs and metopes under a projecting cornice, a low tiled roof with a pediment at each end; old, the marble gone golden and grey.',
    { style: 'italian-town', landmark: 'temple', order: 'doric', columns: 6, ruin: 0, floors: 1, floorHeight: 5, fitHeight: 'floors', palette: 'white', tone: 0.6, wear: 0.45, age: 0.8, wealth: 0.7, wet: 0.2, climate: 'hot' },
    { variations: { 'Paestum': { about: 'the temple of Hera at Paestum: golden limestone, roofless, every column standing', knobs: { palette: 'sandstone', tone: 0.62, ruin: 0.3, age: 0.95 } }, 'Ruin': { about: 'a few columns standing, the rest broken off, their capitals and blocks lying round the foot', knobs: { ruin: 0.85, age: 0.95, wear: 0.7 } }, 'Tetrastyle': { about: 'a small temple of four columns: a hill sanctuary', knobs: { columns: 4 } }, 'Octastyle': { about: 'eight columns across the front (the Parthenon)', knobs: { columns: 8 } }, 'Ionic': { about: 'the Ionic order: slender columns with volutes, no triglyphs', knobs: { order: 'ionic' } } } }),
  // farm buildings and the Japanese village kit (reference/japan-village: Tsumago and Magome), vernacular types of the grammar (sdk/src/city/vernacular.js) dressed with the shared stone, roofs and kit; grey gritstone is the facade's sandstone at a low tone, its walls laid as coursed rubble
  D('dales-field-barn', 'Dales field barn', [10, 6, 6.6], ['barn', 'field barn', 'farm', 'farm building', 'stone', 'rubble', 'drystone', 'dales', 'yorkshire', 'swaledale', 'english', 'england', 'countryside', 'rural', 'slate', 'stone slate', 'agricultural', 'byre', 'cow house', 'outbuilding'],
    'A Yorkshire Dales field barn of grey rubble stone: rows of through-stones standing out of its walls, dressed quoins, a stone-slate roof with flush verges and coped gables on kneelers, a byre door in a stone surround and a forking hole under the eave.',
    { style: 'english-village', vernacular: 'barn', floors: 1, floorHeight: 4.2, fitHeight: 'floors', frontage: 'front', palette: 'sandstone', tone: 0.22, wear: 0.65, age: 0.85, wealth: 0.25, wet: 0.65, climate: 'wet' },
    { variations: { 'Cart door': { about: 'an arched cart door with voussoirs in the middle of the long side, a byre door beside it', knobs: { cartDoor: 1 } }, 'Outshut': { about: 'a lean-to along the back under its own lower roof', knobs: { outshut: 1 } },
      'Limestone': { about: 'paler limestone rubble, cleaner', knobs: { tone: 0.5, wear: 0.4 } }, 'Ruinous': { about: 'very old and neglected', knobs: { age: 1, wear: 0.95, wealth: 0.05 } }, 'Plain walls': { about: 'no through-stones', knobs: { throughStones: 0 } }, 'In snow': { about: 'winter: snow on the stone slates, the through-stones and the copes, melted round nothing (a barn has no fire)', knobs: { snow: 0.85 } } } }),
  D('dales-farmhouse', 'Dales farmhouse', [19, 7, 9.2], ['farmhouse', 'farm', 'laithe', 'laithe house', 'farm building', 'house', 'stone', 'rubble', 'dales', 'yorkshire', 'english', 'england', 'countryside', 'rural', 'slate', 'stone slate', 'mullioned', 'chimney', 'barn'],
    'A Dales farmhouse with its barn under the same roof (a laithe house): two storeys of grey stone, mullioned windows in stone surrounds, a door in a heavy surround, stone stacks on the ridge, and at one end the barn\'s arched cart door and forking hole.',
    { style: 'english-village', vernacular: 'farmhouse', attached: 1, floors: 2, floorHeight: 2.9, fitHeight: 'floors', frontage: 'front', palette: 'sandstone', tone: 0.28, wear: 0.55, age: 0.75, wealth: 0.45, wet: 0.6, climate: 'wet' },
    { variationOf: 'dales-field-barn', variations: { 'House alone': { about: 'the farmhouse without its barn', knobs: { attached: 0 } }, 'Warm sandstone': { about: 'warm honey sandstone (the Cotswolds, Tuscany)', knobs: { tone: 0.75 } }, 'Well kept': { about: 'younger and cared for', knobs: { age: 0.4, wear: 0.25, wealth: 0.7 } } } }),
  // the cottage row: the farmhouse's stone, surrounds, lights and roof as a terrace (city/vernacular.js cottages)
  D('dales-cottage-row', 'Dales stone cottage row', [40, 8, 9.2], ['cottage', 'cottages', 'row', 'terrace', 'stone', 'stone cottage', 'house', 'houses', 'village', 'english', 'england', 'british', 'dales', 'yorkshire', 'swaledale', 'cotswold', 'countryside', 'rural', 'hamlet', 'slate', 'stone slate', 'chimney', 'stone walls', 'lane', 'porch', 'front garden', 'mullioned', 'honey stone'],
    'A terrace of two-storey Dales stone cottages along a lane, sharing their party walls: coursed honey-grey stone, each house its own width and height so the roofline steps, a door to one side or in the middle, sash or mullioned windows in dressed surrounds with painted frames, here and there a stone porch, stacks on the party walls and gables, stone slates with coped gables, small front gardens behind low walls with a gate and a flagged path.',
    { style: 'english-village', vernacular: 'cottages', floors: 2, fitHeight: 'floors', floorHeight: 2.8, roofMaterial: 'stone-slate', frontage: 'front', palette: 'sandstone', tone: 0.6, wear: 0.5, age: 0.62, wealth: 0.45, wet: 0.6, climate: 'wet' },
    { variationOf: 'dales-farmhouse', fitted: 'a lane\'s hamlet (countryside-lane-9849, sunset: tone 0.74) and reference/dales-village/cot-04 (Thwaite, daylight: 0.45): honey-grey 0.6 between them; wear and age between the two fits (experiments/buildings/farm-fits.json)', variations: {
      'Three cottages': { about: 'a short row of three', line: 'Three cottages.', knobs: { cottages: 3 } },
      'Long terrace': { about: 'eight cottages along the lane', line: 'Eight in a row.', knobs: { cottages: 8 } },
      'Up a slope': { about: 'the lane rising: each cottage a step up, the roofline stepping with it', line: 'The row stepping up the lane.', knobs: { slope: 0.08 } },
      'Porches': { about: 'a stone porch on most doors', line: 'Stone porches.', knobs: { porch: 0.85 } },
      'No gardens': { about: 'the fronts straight on the lane', line: 'Fronts on the lane.', knobs: { garden: 0 } },
      'Grey gritstone': { about: 'dark grey gritstone (the upper dale)', line: 'Grey stone.', knobs: { tone: 0.28 } },
      'Cotswold honey stone': { about: 'warm honey-coloured stone (the Cotswolds)', line: 'Honey stone.', knobs: { tone: 0.8 } },
      'Whitewashed': { about: 'lime-washed walls', line: 'Lime-washed.', knobs: { palette: 'white', wear: 0.4 } },
      'In snow': { about: 'winter: snow on the roofs and sills, melted round the chimneys', line: 'The row in snow.', knobs: { snow: 0.85 } } } }),
  // the farmstead and the church tower: a farm's buildings round its walled fold yard (the barn and farmhouse ops on their own rectangles, city/vernacular.js farmstead) and a rural church tower (the campanile op in rubble: flush battlements, louvred belfry, pinnacles)
  D('dales-farmstead', 'Dales farmstead', [36, 26, 9.5], ['farmstead', 'farm', 'farmyard', 'fold yard', 'steading', 'farm buildings', 'farmhouse', 'barn', 'shippon', 'cow house', 'byre', 'dry stone', 'drystone', 'gate', 'stone', 'rubble', 'dales', 'yorkshire', 'swaledale', 'english', 'england', 'countryside', 'rural', 'hamlet', 'hill farm', 'stone slate', 'chimney', 'agricultural'],
    'A Dales hill farm: a long stone farmhouse with stacks on its gables across the back of a fold yard, a barn with a cart door down one side, a low shippon of byre doors down the other, the yard closed by dry-stone walls with a field gate; grey rubble and stone slates, old and damp.',
    { style: 'english-village', vernacular: 'farmstead', floors: 2, floorHeight: 2.9, fitHeight: 'floors', frontage: 'front', palette: 'sandstone', tone: 0.45, wear: 0.54, age: 0.75, roofMaterial: 'stone-slate', wealth: 0.4, wet: 0.65, climate: 'wet' },
    { variationOf: 'dales-farmhouse', fitted: 'reference/dales-farm/farm-06 (Ramps Holme, Swaledale)', variations: {
      'Round the yard': { about: 'the house across the back, a barn and a shippon down the sides', line: 'House, barn and shippon round a walled yard.', knobs: { farmLayout: 'U' } },
      'House and barn': { about: 'the house and a barn at right angles, the yard walled in', line: 'An L of house and barn.', knobs: { farmLayout: 'L' } },
      'In a row': { about: 'house and barn in one row along the back, the yard walled in front (the laithe kind)', line: 'One long range, the yard in front.', knobs: { farmLayout: 'line' } },
      'Open yard': { about: 'no fold walls: the buildings stand in the field', line: 'The ranges with no walls.', knobs: { foldYard: 0 } },
      'Ruinous': { about: 'abandoned: very old, neglected, roofs patchy', line: 'A farm left to the weather.', knobs: { age: 1, wear: 0.95, wealth: 0.05 } },
      'In snow': { about: 'winter: snow on the roofs and walls, melted round the chimneys', line: 'The farm in snow.', knobs: { snow: 0.85 } } } }),
  D('dales-church-tower', 'Dales church tower', [6.4, 6.4, 16], ['church tower', 'tower', 'west tower', 'square tower', 'bell tower', 'belfry', 'church', 'parish church', 'battlements', 'crenellated', 'pinnacles', 'louvres', 'stone', 'rubble', 'gritstone', 'dales', 'yorkshire', 'swaledale', 'english', 'england', 'village', 'hamlet', 'rural', 'countryside', 'landmark', 'medieval', 'gothic'],
    'A squat square church tower of grey rubble stone: a set-off plinth, slit windows, a two-light pointed belfry opening with louvre boards in each face, battlements flush over a string course, small corner pinnacles and a weathervane: the tower that shows over the trees of a Dales village.',
    { style: 'english-village', landmark: 'campanile', top: 'crenels', belfry: 1, lights: 2, arches: 'pointed', clock: 0, rubble: 1, louvres: 1, pinnacles: 1, floors: 4, floorHeight: 4, fitHeight: 'floors', palette: 'sandstone', tone: 0.45, wear: 0.7, age: 0.85, wealth: 0.35, wet: 0.65, climate: 'wet' },
    { variationOf: 'dales-parish-church', fitted: 'reference/dales-farm/farm-01 and farm-02 (St Andrew, Grinton)', variations: {
      'Clock': { about: 'a clock face under the belfry (Grinton from the meadow)', line: 'A clock under the louvres.', knobs: { clock: 1 } },
      'Plain battlements': { about: 'no pinnacles or vane', line: 'Battlements alone.', knobs: { pinnacles: 0 } },
      'Taller': { about: 'a fifth stage: a market-town tower', line: 'A taller tower.', knobs: { floors: 5 } },
      'Honey limestone': { about: 'warm honey stone (the Cotswolds)', line: 'The tower in honey stone.', knobs: { tone: 0.78, wear: 0.45 } },
      'In snow': { about: 'winter: snow on the leads, the merlons and every ledge', line: 'The tower in snow.', knobs: { snow: 0.85 } } } }),
  D('edo-machiya', 'Edo machiya', [9, 11, 8.6], ['japanese', 'japan', 'machiya', 'minka', 'edo', 'post town', 'tsumago', 'magome', 'nakasendo', 'kyoto', 'traditional', 'timber', 'wooden', 'lattice', 'kawara', 'tiled', 'eaves', 'lantern', 'town house', 'village'],
    'An Edo-era timber town house of the Nakasendo post towns: the upper storey out over the street on beam ends, a ground floor of lattice bays and sliding doors under a noren, a pent roof, deep eaves on rafters, a low roof of grey kawara tiles, paper lanterns and a sign board.',
    { style: 'japanese-post-town', vernacular: 'machiya', floors: 2, floorHeight: 2.8, fitHeight: 'floors', frontage: 'front', upperFront: 'lattice', roofKind: 'kawara', lanterns: 2, palette: 'darkBrick', tone: 0.15, wear: 0.6, age: 0.7, wealth: 0.5, wet: 0.5 },
    { variations: { 'Plaster upper storey': { about: 'white plaster in a dark timber frame upstairs, small lattice windows', knobs: { upperFront: 'plaster' } }, 'Balcony': { about: 'an upper balcony with a lattice rail and sliding doors behind', knobs: { upperFront: 'balcony' } },
      'Stone-weighted roof': { about: 'a roof of boards held down by battens and stones (Tsumago)', knobs: { roofKind: 'shingle' } }, 'Deep eaves': { about: 'eaves a metre and a half deep', knobs: { eaves: 1.5 } }, 'Unlit': { about: 'no lanterns', knobs: { lanterns: 0 } } } }),
  D('edo-post-town-row', 'Edo post-town row', [40, 11, 8.6], ['japanese', 'japan', 'post town', 'row', 'street', 'machiya', 'edo', 'tsumago', 'magome', 'nakasendo', 'village', 'timber', 'lattice', 'kawara', 'lanterns', 'slope', 'houses'],
    'A row of Edo timber town houses along a post-town street: each its own width and roof, lattice fronts and sliding doors under pent roofs, deep eaves, kawara tiles or stone-weighted boards, lanterns by the doors.',
    { style: 'japanese-post-town', vernacular: 'machiya', typology: 'row', slope: 0.06, floors: 2, floorHeight: 2.8, frontage: 'front', lanterns: 1, palette: 'darkBrick', tone: 0.15, wear: 0.6, age: 0.7, wealth: 0.5, wet: 0.5 },
    { variationOf: 'edo-machiya', variations: { 'Level street': { about: 'the same row on level ground', knobs: { slope: 0 } }, 'Steep street': { about: 'a steep street: the houses step up', knobs: { slope: 0.14 } }, 'Stone-weighted roofs': { about: 'boards held down by stones', knobs: { roofKind: 'shingle' } } } }),
  D('favela-stack', 'Favela stack', [7, 9, 15], ['favela', 'brazil', 'informal', 'stack', 'self-built', 'brick', 'colourful', 'rebar', 'water tank', 'rio'], 'A self-built brick tower of five unfinished storeys, painted in different colours, water tanks and rebar on the roof.', { style: 'favela', district: 'core', wear: 0.9, tone: 0.5, massing: CURVES.stepped }),
  D('dutch-canal-house', 'Dutch canal house', [5.5, 14, 15], ['dutch', 'netherlands', 'amsterdam', 'canal', 'gable', 'narrow', 'brick', 'merchant', 'hoist'], 'A tall narrow brick house with a stepped gable and big windows, leaning a little over the canal.', { style: 'dutch-canal', tone: 0.4, wear: 0.3 }),
  D('nordic-timber', 'Nordic timber house', [9, 11, 7], ['nordic', 'scandinavian', 'swedish', 'norwegian', 'timber', 'wood', 'red', 'falu', 'cottage', 'gable', 'white trim'], 'A red timber house with white corners and a steep gabled roof.', { style: 'nordic-wood', palette: 'brick', tone: 0.5, wear: 0.3, accent: 'white' }),
  D('us-suburban-house', 'US suburban house', [12, 14, 6.5], ['american', 'us', 'suburb', 'suburban', 'house', 'colonial', 'clapboard', 'porch', 'garage', 'lawn', 'family home'], 'A two-storey clapboard house with a porch and a garage, a pitched shingle roof.', { style: 'us-suburb', district: 'mid', tone: 0.6, wear: 0.15 }),
  D('glass-office', 'Glass office tower', [24, 24, 90], ['glass', 'office', 'tower', 'skyscraper', 'curtain wall', 'modern', 'corporate', 'steel', 'financial', 'downtown', 'high-rise'], 'A curtain-wall tower on a stone podium that steps back as it rises, crowned with masts.', { style: 'modern-glass', district: 'core', archetype: 1, massing: CURVES.podium, tone: 0.7, wear: 0.1 }),
  D('coral-tower', 'Coral tower', [16, 16, 56], ['coral', 'terraced', 'terraces', 'organic', 'pastel', 'green roof', 'garden', 'tower', 'alien', 'reef', 'balconies'], 'A pastel tower that steps back in terraces like a reef, continuous solid balconies and a green roof on the top one.', { style: 'modern-glass', district: 'core', archetype: 1, palette: 'pastel', massing: CURVES.terraces, balconies: 'continuous', balconyDepth: 1.5, railing: 'solid', roof: 'terrace', roofMaterial: 'green', tone: 0.15, wear: 0.1, awnings: 0 }),
];
export const PRESETS = Object.fromEntries(PRESET_DEFS.map((d) => [d.id, d.params]));
export const PRESET_META = Object.fromEntries(PRESET_DEFS.map((d) => [d.id, { name: d.name, proxy: d.proxy, tags: d.tags, description: d.d }]));
/** the style packs' presets (83, building-packs.js packPresets): sparse params, so an unset knob stays the pack's own; the recipe record lists them with ours */
/* a pack preset whose id one of ours already holds (Dutch canal house) takes its pack's id as a suffix: */
export const PACK_PRESET_DEFS = packPresets().map((d) => (PRESETS[d.id.replace(/^preset-building-/, '')] ? { ...d, id: d.id + '-' + d.style } : d));
export const PACK_PRESETS = Object.fromEntries(PACK_PRESET_DEFS.map((d) => [d.id, d.params]));
/* every building type the engine builds, one preset each (preset-building-type-<type>, 130): reachable by name */
export const TYPE_PRESET_DEFS = typePresets();
export const TYPE_PRESETS = Object.fromEntries(TYPE_PRESET_DEFS.map((d) => [d.id, d.params]));

// ---------------------------------------------------------------- the recipe record (registered so RECIPES.building, defaultsOf, validate, jsonSchema, recipeForPrompt know it)
export const recipe = { meta, schema, PRESETS: { ...PRESETS, ...PACK_PRESETS, ...TYPE_PRESETS }, defaults, validate, variant, createField: (env, id, proxies, opts) => createBuildings(env, proxies, opts), create: createBuildings, generate, styles: () => [], promptToParams: promptToBuilding, fit: fitBuilding };
registerRecipe(recipe);
export default recipe;
void bayCode; void bayOf; void floorCode;
