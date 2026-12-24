// Gap recipe 6: ROCK OUTCROPS AND CLIFFS with strata. A stacked-slab generator (a simpler cousin of the world's surface nets, sdk/src/world): beds of rock piled on each other, every bed a star-shaped polygon with its own thickness, step in or out (overhangs and ledges), lean and ragged edge, bevelled so each bed edge catches light; boulders of rubble at the foot. One mesh per type, shared by every placement, and ONE material: the rock-strata look written as a lit node material so the scene's light and fog apply (the library's own rock-strata is a display-referred unlit material). Mossable: field.meshes are plain static meshes, `mossOver(env, field)` grows the growth recipe's moss on them. A second form: BOULDERS, the rounded corestones of Aegean granite, some split through by a joint, in the Library's rock-granite material (lichen spots, joints, feldspar and mica). Each rock has a hero and a low level (THREE.LOD by distance), and reads the world's wet field where a page has one (darker, glossier).
import { N, I, C, E, makeGap, mulberry, hashSeed, TAU, v3, clamp } from './kit.js';
import { compileStack, projectKit, shadingMode, STACKS, stackByRole } from '../../shading/index.js';
import { cropStats, rgbOf, hexOf, hueOf, lumaOf, mixHex, shadeHex, toAlbedo, clampKnobs } from '../fit-stats.js';
import { wetSurface } from '../../materials/wet.js';
import { tileTextures, WEATHER } from '../../detail/index.js';
import { decalsOf, rosettesOf } from '../../detail/decals.js';
import { erode } from '../terrain/erosion.js';
import { lazyPbr } from '../terrain/pbr.js';
import { buildRockLibraryAsync, scatterRows, settleRows, createRockField, SHAPE_KNOBS, SCATTER_KNOBS, FIELD_KNOBS, kindShape, qMul, qAxis } from './rock-stones.js';
import { createRockMaterials, LOOK_KNOBS, WEAR_KNOBS } from './rock-wear.js';
import { createCliff, CLIFF_STYLES, SCREE_KNOBS, torRows } from './rock-face.js';
import { noise1 as noise1S, noise3 as noise3S } from '../../attrs/noise.js';

/*
 * THE PHOTO SETS: credits in
 * web/tex/pbr/SOURCES.md, one Library item each: A set never sets the colour: the fitted colours stay the recipe's (the fit contract); the photo brings its light
 * and dark round them, its relief in the light (normal) and its height (cavities darker and rougher, lichen on the raised grain). size: the metres one tile covers (its real size on Poly
 * Haven); mean: its mean albedo (linear, pack.json) until pack.json is read; rough: the set's mean roughness. A page without the sets draws the stone's own procedural surface.
 */
export const ROCK_PHOTOS = {
  rock_boulder_dry:     { name: 'Rock Boulder Dry', stone: 'limestone', size: 1.8, mean: [0.4075, 0.3459, 0.2781], rough: 0.634, authors: ['Dimitrios Savva', 'Rico Cilliers'], line: 'Pale weathered stone, pitted and eroded: the Dales limestone (pavement, scar, erratics)' },
  rock_08:              { name: 'Rock 08', stone: 'gritstone', size: 1.5, mean: [0.284, 0.2141, 0.1358], rough: 0.517, authors: ['Rob Tuytel'], line: 'Coarse bare boulder stone: Pennine gritstone' },
  worn_rock_natural_01: { name: 'Worn Rock Natural 01', stone: 'sandstone', size: 2.0, mean: [0.4037, 0.2814, 0.1458], rough: 0.848, authors: ['Rob Tuytel', 'Dimitrios Savva'], line: 'Worn yellow sandstone, flat and chipped: the strata outcrops and cliffs' },
  dark_rock:            { name: 'Dark Rock', stone: 'basalt', size: 2.4, mean: [0.0117, 0.0083, 0.0056], rough: 0.797, authors: ['Amal Kumar'], line: 'Black fissured rock, flaking in plates: basalt columns and lava' },
  dry_ground_01:        { name: 'Dry Ground 01', stone: 'clay', size: 4.0, mean: [0.2468, 0.2063, 0.1508], rough: 0.829, authors: ['Rob Tuytel'], line: 'Pale baked clay cracked into plates: the crete badlands' },
  tiger_rock:           { name: 'Tiger Rock', stone: 'granite', size: 2.55, mean: [0.1817, 0.0958, 0.0573], rough: 0.831, authors: ['Dario Barresi'], line: 'Coarse speckled granite, weathered: Aegean corestones and tors' },
  rock_01:              { name: 'Rock 01', stone: 'river', size: 1.5, mean: [0.1896, 0.1541, 0.1151], rough: 0.516, authors: ['Rob Tuytel'], line: 'Smooth water-worn grey stone: river boulders and cobbles' },
  lichen_rock:          { name: 'Lichen Rock', stone: 'lichen', size: 2.0, mean: [0.0693, 0.0547, 0.0384], rough: 0.801, authors: ['Rico Cilliers'], line: 'Dark rock crusted with pale lichen: moorland gritstone boulders' },
};
const PHOTO_OF = { limestone: 'rock_boulder_dry', gritstone: 'rock_08', sandstone: 'worn_rock_natural_01', basalt: 'dark_rock', clay: 'dry_ground_01', granite: 'tiger_rock' };
/** the set a rock draws (P.photo, or its stone's own when 'auto'; none: null) */
export const photoOf = (P) => (P.photo === 'none' ? null : ROCK_PHOTOS[P.photo] ? P.photo : PHOTO_OF[P.stone ?? 'sandstone'] ?? null);

// THE ROCK FAMILY: one recipe, four forms (strata, boulders, pavement, columns) and five stones over three Library stacks, so a new rock is a preset: Dales limestone pavement (clints and grikes, plants in the cracks: sockets('cracks')), a limestone scar, gritstone tors (pillowy beds) and boulders, river-worn boulders strewn over a bed, Tuscan crete badlands (calanchi: a soft clay mound with gullies cut down it), basalt columns and dark lava boulders. Three tiers (hero, low, far). fitRock(ref) reads a crop and the words; rockFor(words, kind) and rockCompanion(region) are the region bill's hook.
export const schema = {
  form:      E('strata', ['strata', 'boulders', 'pavement', 'columns', 'badlands', 'stones', 'face'], 'how the rock is built: stacked beds, rounded boulders split by joints, a limestone pavement of clints and grikes, basalt columns, clay badlands carved by rain, a field of loose stones (river stones, scree, pebbles, slabs, blocks), or a long cliff face with scree at its foot', 'shape', { vary: 0, tier: 'essential', plain: 'how the rock is built', words: ['a stacked cliff', 'round boulders', 'a limestone pavement', 'basalt columns', 'loose stones', 'a riverbed of stones', 'a long cliff face'] }),
  stone:     E('sandstone', ['sandstone', 'granite', 'limestone', 'gritstone', 'basalt', 'clay'], 'which stone: sandstone (the strata stack, banded), or close-detail\'s rough stone with moss and lichen (granite, limestone, gritstone, basalt), or bare clay (the badlands); each with its photo set', 'surface', { vary: 0 }),
  photo:     E('auto', ['auto', 'none', 'rock_boulder_dry', 'rock_08', 'worn_rock_natural_01', 'dark_rock', 'dry_ground_01', 'tiger_rock', 'rock_01', 'lichen_rock'], 'the CC0 photo set laid over the stone (its light and dark, relief and pits): auto the stone\'s own, none the procedural surface alone', 'surface', { vary: 0 }),
  photoScale:N(0, 0, 8, 'metres one tile of the photo covers (0: its real size)', 'surface', { unit: 'm', vary: 0 }),
  photoMix:  N(0.75, 0, 1, 'how strongly the photo\'s light and dark and its relief show over the stone\'s own', 'surface', { vary: 0.1 }),
  rough:     N(0.86, 0.3, 1, 'roughness of the dry stone (wet stone is glossier by the world\'s wet field)', 'surface', { vary: 0 }),
  cliff:     N(0, 0, 1, 'the columns form: 0 a causeway stepping down from one side, 1 a cliff of tall columns standing in a wall with a talus at its foot', 'shape', { vary: 0 }),
  talus:     N(0.3, 0, 0.7, 'height of the scree heaped against a column cliff\'s foot, as a share of the cliff', 'shape', { vary: 0.2 }),
  boulders:  I(4, 1, 60, 'boulders in the cluster (the boulder form)', 'shape', { vary: 0 }),
  pillow:    N(0, 0, 1, 'how rounded each bed is at its edges: 1 the pillowy slabs of a gritstone tor', 'shape', { vary: 0.15 }),
  ledges:    N(1, 0, 1, 'how far the hard beds stand out against the soft ones: 0 a smooth clay slope', 'shape', { vary: 0 }),
  rills:     I(0, 0, 40, 'gullies cut down the flanks: down each side of a badlands ridge, or the same in every bed of a stack', 'shape', { vary: 0 }),
  rillDepth: N(0.35, 0, 0.8, 'how deep a gully cuts into the slope, as a share of its radius', 'shape', { vary: 0.25 }),
  erode:     N(0.6, 0, 1, 'rain run over the clay (the badlands form: erosion): fine rills between the gullies, knife-edged spurs, a fan of washed clay at the foot', 'shape', { vary: 0.2 }),
  karren:    N(0, 0, 0.2, 'depth of the runnels rain dissolves down a clint\'s top and over its edge (rundkarren)', 'shape', { unit: 'm', vary: 0.25 }),
  pits:      N(0.4, 0, 1, 'weathering pans and solution pits cut into the upward faces', 'shape', { vary: 0.25 }),
  grain:     N(1, 0.3, 3, 'size of the close-up surface (close-detail\'s rough stone: facets, knobbles, flakes and pits), relative', 'surface', { vary: 0 }),
  flat:      N(0, 0, 0.8, 'how flattened the boulders are (river-worn stones lie flat)', 'shape', { vary: 0.2 }),
  spread:    N(0, 0, 1, 'how the boulders lie: 0 heaped round the biggest, 1 strewn over the footprint like a stream bed', 'shape', { vary: 0.2 }),
  clint:     N(1.6, 0.4, 5, 'size of a pavement block (clint) between the fissures', 'shape', { unit: 'm', vary: 0.25 }),
  grike:     N(0.14, 0.03, 0.6, 'width of the fissures (grikes) between the clints', 'shape', { unit: 'm', vary: 0.25 }),
  column:    N(0.6, 0.2, 2.5, 'width of a basalt column', 'shape', { unit: 'm', vary: 0.2 }),
  round:     N(0.75, 0, 1, 'how rounded the boulders are: 1 a weathered corestone, 0 a blocky joint block', 'shape', { vary: 0.1 }),
  split:     N(0.4, 0, 1, 'share of boulders split through by a joint', 'shape', { vary: 0.2 }),
  lod:       N(16, 4, 80, 'distance where a rock switches to its low level, in rock radii', 'detail', { vary: 0 }),
  far:       N(60, 10, 300, 'distance where a rock switches to its far level (a coarse shell; a pavement becomes one slab the material cracks), in rock radii', 'detail', { vary: 0 }),
  lichen:    N(0.45, 0, 1, 'lichen crusts on the granite (grey-green and orange spots)', 'surface', { vary: 0.2 }),
  height:    N(5, 0.6, 120, 'height of the outcrop (the face form: of the cliff)', 'shape', { unit: 'm', vary: 0.35 }),
  radius:    N(3, 0.5, 24, 'radius of the footprint (the long half-length of a cliff)', 'shape', { unit: 'm', vary: 0.3 }),
  aspect:    N(1.3, 0.35, 7, 'length against width (a cliff is long and thin)', 'shape', { vary: 0.3 }),
  beds:      I(9, 2, 34, 'beds of rock in the stack', 'shape', { vary: 0.3 }),
  bedVar:    N(0.75, 0, 0.95, 'relative spread of bed thicknesses', 'shape'),
  taper:     N(0.5, 0, 0.95, 'how much narrower the top is than the foot', 'shape', { vary: 0.3 }),
  overhang:  N(0.3, 0, 1, 'how far a bed steps out or in against the one below (ledges and overhangs)', 'shape', { vary: 0.3 }),
  lean:      N(0.18, 0, 0.8, 'how far the beds drift sideways as they rise', 'shape', { vary: 0.3 }),
  ragged:    N(0.28, 0, 0.8, 'ragged outline of each bed', 'shape', { vary: 0.3 }),
  tilt:      N(0.07, 0, 0.4, 'dip of the beds (how far each bed slopes, and how the dip wanders)', 'shape', { vary: 0.3 }),
  chips:     N(0.8, 0, 3, 'chipped notches in the edge of each bed', 'shape', { vary: 0.3 }),
  collapsed: I(2, 0, 8, 'slabs that have fallen off and lean on the foot', 'shape', { vary: 0.3 }),
  sink:      N(0.12, 0, 0.7, 'how deep the mass is sunk into the ground, as a share of its height (the stones form: each stone, as the ATTRS bury)', 'shape', { vary: 0.3, attr: 'bury' }),
  skirt:     N(0.55, 0, 2.5, 'height of the lumpy collar of soil round the foot (painted earth and moss)', 'shape', { unit: 'm', vary: 0.3 }),
  rubble:    I(7, 0, 40, 'boulders heaped at the foot', 'shape', { vary: 0.3 }),
  points:    I(18, 8, 96, 'points on the outline of a bed', 'detail', { vary: 0 }),
  strata:    N(0.9, 0.15, 8, 'thickness of the colour bands in the surface (m); the face form: the average thickness of a rock layer', 'surface', { vary: 0.3, unit: 'm' }),
  relief:    N(1, 0, 2.5, 'how far the hard beds stand out in relief', 'surface'),
  cracks:    N(0.8, 0, 1.6, 'hairline cracks across the beds', 'surface'),
  dust:      N(0.35, 0, 1, 'dust on the upward faces', 'surface'),
  moss:      N(0.65, 0, 1, 'moss on the upward faces and the foot', 'surface', { vary: 0.3 }),
  colorDark: C('#5a3b32', 'the dark beds'),
  colorMid:  C('#a8664a', 'the middle beds'),
  colorLight:C('#e0bf9c', 'the pale beds'),
  colorAccent: C('#6f8a84', 'a cool grey-green bed now and then'),
  colorDust: C('#b8aa7c', 'dust on the tops'),
  colorMoss: C('#4f7d2a', 'moss, deep tone'),
  colorMoss2:C('#9cc23f', 'moss, young tone'),
  /*
 * two more forms of this one recipe, 'stones' (rock-stones.js: SDF stones of five kinds,
 * an instanced field with geomorphing LODs, settled into the ground, soil rings, coverage colour far off) and 'face' (rock-face.js: a cliff along a line, five styles, scree and tors), both
 * drawn by rock-wear.js's one material (lichen, moss, dust, streaks, wet band, waterline). Their 97 knobs below, one name each: where ours meant the same (moss, lichen, dust, rough, sink, talus,
 * relief, strata, bedVar, tilt, rills, rillDepth, karren, chips, cracks, round, flat, grain, height) ours carries it and the forms convert (resolveStones, resolveFace). THE RULE for the two forms:
 * a knob left at its default takes the stone set's (or the cliff style's) value; a knob moved from its default wins. for: the forms a knob acts on (the menu and the planner read it).
 */
  set:       E('river', ['river', 'alpine', 'tuscan', 'sea', 'desert', 'glass'], 'the stone set (stones and face forms): the kinds of stone and their shapes, the look, wear and colours of river stones, alpine granite, Tuscan limestone, a sea shore, desert sandstone or Onyro glass', 'shape', { vary: 0, tier: 'essential', plain: 'which stones', words: ['river stones', 'alpine granite', 'tuscan limestone', 'sea shore stones', 'desert sandstone', 'glass stones'], for: ['stones', 'face'] }),
  care:      N(0, 0, 1, 'how cared for the stone is: 1 cleaned and kept (no lichen, moss or dust, few chips), 0 left to the weather (drives wear and damage down; ATTRS wear, damage)', 'surface', { vary: 0.2, tier: 'essential', plain: 'how cared for', words: ['clean stones', 'well kept', 'weathered', 'neglected', 'pristine'], for: ['stones', 'face'], attr: ['wear', 'damage'] }),
  wear:      N(0.6, 0, 1, 'the master weathering: lichen, moss, dust and streaks all scale with it', 'surface', { vary: 0.25, tier: 'essential', plain: 'how weathered', words: ['more weathered', 'fresh broken stone', 'old and worn', 'crusted'], for: ['stones', 'face'], attr: 'wear' }),
  moisture:  N(0.4, 0, 1, 'how damp the place is: feeds moss and darkens the hollows', 'surface', { vary: 0.25, tier: 'essential', plain: 'how damp', words: ['damp', 'wet stones', 'dry stones', 'bone dry'], for: ['stones', 'face'], attr: 'wetness' }),
  count:     I(1200, 0, 6000, 'how many stones the field tries to place (the stones form)', 'scatter', { vary: 0.3, tier: 'essential', plain: 'how many stones', words: ['more stones', 'fewer stones', 'a scatter', 'thick with stones'], for: ['stones'] }),
  sizeMax:   N(1.6, 0.1, 6, 'the largest stone, in metres', 'scatter', { unit: 'm', vary: 0.3, tier: 'essential', plain: 'biggest stone', words: ['bigger boulders', 'only small stones', 'huge blocks'], for: ['stones'], attr: 'pscale' }),
  length:    N(120, 10, 1000, 'length of the cliff along its line (the face form), in metres', 'shape', { unit: 'm', vary: 0.3, tier: 'essential', plain: 'how long the cliff runs', words: ['a longer cliff', 'a short crag', 'a kilometre of cliff'], for: ['face'] }),
  faceStyle: E('auto', ['auto', 'sedimentary', 'granite', 'limestone', 'sea', 'sandstone'], 'the cliff\'s rock (the face form): auto the stone set\'s own; layered sedimentary, sheeted granite, jointed limestone, a sea cliff with a wave-cut notch, desert sandstone with tafoni', 'shape', { vary: 0, tier: 'essential', plain: 'what kind of cliff', words: ['granite cliff', 'sea cliff', 'layered cliff', 'sandstone cliff', 'limestone cliff'], for: ['face'] }),
  kindRiver: N(0, 0, 1, 'share of river stones (smooth, flattish) in the mix; all five at 0: the stone set\'s own mix', 'scatter', { vary: 0.2, tier: 'more', plain: 'river stones share', words: ['more river stones', 'rounded stones'], for: ['stones'] }),
  kindAngular: N(0, 0, 1, 'share of broken angular rocks in the mix', 'scatter', { vary: 0.2, tier: 'more', plain: 'broken rocks share', words: ['more broken rock', 'angular rocks', 'sharp rubble'], for: ['stones'] }),
  kindSlab:  N(0, 0, 1, 'share of flat slabs in the mix', 'scatter', { vary: 0.2, tier: 'more', plain: 'slabs share', words: ['more slabs', 'flat stones'], for: ['stones'] }),
  kindPebble:N(0, 0, 1, 'share of pebbles in the mix', 'scatter', { vary: 0.2, tier: 'more', plain: 'pebbles share', words: ['more pebbles', 'gravel', 'shingle'], for: ['stones'] }),
  kindBlock: N(0, 0, 1, 'share of jointed blocks in the mix', 'scatter', { vary: 0.2, tier: 'more', plain: 'blocks share', words: ['more blocks', 'jointed blocks', 'boulders'], for: ['stones'] }),
  /* each stone's shape: multipliers on its kind's own (1: the kind's), so one move shapes every kind alike; round, flat, chips, cracks and grain above are ours and convert */
  elong:     N(1, 0.5, 2, 'how long the stones are against their width, times their kind\'s', 'stone shape', { vary: 0.2, tier: 'more', plain: 'how elongated', words: ['longer stones', 'rounder in plan'], for: ['stones', 'face'] }),
  facets:    N(1, 0, 2.5, 'how many fracture planes break each stone into faces, times its kind\'s', 'stone shape', { vary: 0.2, tier: 'expert', plain: 'faceted', words: ['more faceted', 'smoother outline'], for: ['stones', 'face'], rebuilds: true }),
  cut:       N(1, 0, 2, 'how deep the fracture planes cut, times the kind\'s', 'stone shape', { vary: 0.2, tier: 'expert', plain: 'how deep the faces cut', words: ['blockier', 'softer shapes'], for: ['stones', 'face'], rebuilds: true }),
  planeBias: N(0, -1, 1, 'fractures across the stone (-) or round its sides as in a slab (+), added to the kind\'s', 'stone shape', { vary: 0.2, tier: 'expert', plain: 'slab-like breaks', words: ['slab-like', 'blocky breaks'], for: ['stones', 'face'], rebuilds: true }),
  chipSize:  N(1, 0.3, 2.5, 'size of the chips knocked out of the edges, times the kind\'s', 'stone shape', { vary: 0.2, tier: 'expert', plain: 'chip size', words: ['bigger chips', 'fine chips'], for: ['stones', 'face'], rebuilds: true, attr: 'damage' }),
  crackWidth:N(1, 0.2, 4, 'width of the cracks across a stone, times the kind\'s', 'stone shape', { vary: 0.2, tier: 'expert', plain: 'crack width', words: ['wider cracks', 'hairline cracks'], for: ['stones', 'face'], rebuilds: true, attr: 'damage' }),
  crackDepth:N(1, 0.2, 3, 'how deep the cracks go, times the kind\'s', 'stone shape', { vary: 0.2, tier: 'expert', plain: 'crack depth', words: ['deeper cracks', 'shallow cracks'], for: ['stones', 'face'], rebuilds: true, attr: 'damage' }),
  layering:  N(1, 0, 4, 'depth of the grooves and ledges between a stone\'s layers, times the kind\'s', 'stone shape', { vary: 0.2, tier: 'more', plain: 'layered stones', words: ['more layered', 'banded stones', 'no layers'], for: ['stones', 'face'], rebuilds: true }),
  layers:    N(1, 0.3, 3, 'how many layers cross a stone, times the kind\'s', 'stone shape', { vary: 0.2, tier: 'expert', plain: 'layer count', words: ['thinner layers', 'fewer layers'], for: ['stones', 'face'], rebuilds: true }),
  layerTilt: N(1, 0, 4, 'tilt of a stone\'s layers from level, times the kind\'s', 'stone shape', { vary: 0.2, tier: 'expert', plain: 'layer tilt', words: ['tilted layers', 'level layers'], for: ['stones', 'face'], rebuilds: true }),
  lumps:     N(1, 0, 3, 'broad unevenness of each stone, times the kind\'s', 'stone shape', { vary: 0.2, tier: 'more', plain: 'lumpy', words: ['lumpier', 'smooth shapes'], for: ['stones', 'face'], rebuilds: true }),
  detail:    I(5, 3, 6, 'mesh detail of the finest stone level (icosphere level: 5 about 20k triangles, 6 about 82k); the next levels are one, two and three coarser', 'detail', { vary: 0, tier: 'expert', plain: 'stone mesh detail', words: ['finer stones', 'cheaper stones', 'performance'], for: ['stones', 'face'], rebuilds: true }),
  /* the scatter (stones form): a patch radius x aspect each side along the placement's yaw (the flow of a river runs along it) */
  sizeMin:   N(0.08, 0.02, 1, 'the smallest stone, in metres', 'scatter', { unit: 'm', vary: 0.3, tier: 'more', plain: 'smallest stone', words: ['finer gravel', 'no small stones'], for: ['stones'], attr: 'pscale' }),
  sizeSkew:  N(2.2, 0.5, 5, 'how strongly small stones outnumber big ones', 'scatter', { vary: 0.3, tier: 'more', plain: 'mostly small', words: ['mostly small stones', 'more big ones'], for: ['stones'] }),
  clusters:  N(0.55, 0, 1, 'share of stones that gather in clusters rather than spread evenly', 'scatter', { vary: 0.3, tier: 'more', plain: 'clustered', words: ['clustered', 'evenly spread', 'in heaps'], for: ['stones'] }),
  clusterSize: N(4, 0.5, 20, 'size of a cluster, in metres', 'scatter', { unit: 'm', vary: 0.3, tier: 'more', plain: 'cluster size', words: ['bigger heaps', 'tight clusters'], for: ['stones'] }),
  spacing:   N(0.9, 0, 1.5, 'how far apart the stones keep (1 just touching, 0 overlapping)', 'scatter', { vary: 0.2, tier: 'more', plain: 'spacing', words: ['packed tight', 'spread apart'], for: ['stones'] }),
  sinkVar:   N(0.15, 0, 0.4, 'how much the sinking varies from stone to stone', 'scatter', { vary: 0.2, tier: 'more', plain: 'sink variety', words: ['some half buried', 'all sit alike'], for: ['stones'], attr: 'bury' }),
  tiltToGround: N(0.7, 0, 1, 'how much stones lie along the slope (1) rather than level (0)', 'scatter', { vary: 0.2, tier: 'more', plain: 'follow the slope', words: ['follow the slope', 'lie level'], for: ['stones'], attr: 'orient' }),
  tiltRandom:N(12, 0, 60, 'random tilt of each stone, in degrees', 'scatter', { vary: 0.3, tier: 'more', plain: 'random tilt', words: ['jumbled', 'neatly laid'], for: ['stones'], attr: 'orient' }),
  imbricate: N(0, 0, 40, 'river stones lean upstream, shingled like roof tiles, by this many degrees (the flow runs along the placement)', 'scatter', { vary: 0.3, tier: 'more', plain: 'shingled by the flow', words: ['shingled', 'imbricated', 'water-laid'], for: ['stones'], attr: 'orient' }),
  tufts:     N(0.6, 0, 1, 'grass tufts round the bases of the larger stones (the field\'s own; field.contacts feeds a grass skirt instead)', 'scatter', { vary: 0.3, tier: 'more', plain: 'grass round stones', words: ['grass round the stones', 'bare stones'], for: ['stones'] }),
  lodBias:   N(1, 0.25, 3, 'detail with distance: higher keeps the fine stone meshes further out', 'detail', { vary: 0, tier: 'expert', plain: 'detail distance', words: ['sharper far stones', 'performance'], for: ['stones', 'face'], attr: 'lod' }),
  cullPx:    N(1.2, 0, 4, 'stones smaller than this many pixels across are not drawn (the ground takes their colour)', 'detail', { vary: 0, tier: 'expert', plain: 'smallest drawn', words: ['performance', 'draw tiny stones'], for: ['stones', 'face'], attr: 'lod' }),
  /* the look of the shared rock material (rock-wear.js); rough, moss, lichen and dust above are ours */
  contrast:  N(0.4, 0, 1, 'how strongly the stone is mottled between its dark and light tones', 'look', { vary: 0.25, tier: 'more', plain: 'mottled', words: ['more mottled', 'even tone'], for: ['stones', 'face'] }),
  grainScale:N(6, 1, 30, 'size of the surface grain: features per metre', 'look', { vary: 0.25, tier: 'more', plain: 'surface grain', words: ['coarser grain', 'fine grain'], for: ['stones', 'face'] }),
  bump:      N(0.6, 0, 1.5, 'depth of the fine surface relief that catches the light', 'look', { vary: 0.25, tier: 'more', plain: 'surface relief', words: ['rougher surface', 'smoother surface'], for: ['stones', 'face'] }),
  speckle:   N(0.2, 0, 1, 'dark and light mineral grains, as in granite', 'look', { vary: 0.25, tier: 'more', plain: 'speckled', words: ['speckled', 'granite grains', 'plain stone'], for: ['stones', 'face'] }),
  speckleScale: N(140, 20, 400, 'how fine those grains are: grains per metre', 'look', { vary: 0.25, tier: 'expert', plain: 'speckle size', words: ['finer speckle', 'coarser speckle'], for: ['stones', 'face'] }),
  veins:     N(0.1, 0, 1, 'thin pale quartz veins running through the stone', 'look', { vary: 0.25, tier: 'more', plain: 'quartz veins', words: ['quartz veins', 'veined', 'no veins'], for: ['stones', 'face'] }),
  strataContrast: N(0.3, 0, 1, 'how different neighbouring rock layers are in colour', 'look', { vary: 0.25, tier: 'more', plain: 'banded colour', words: ['strongly banded', 'one colour'], for: ['stones', 'face'] }),
  edgeWear:  N(0.35, 0, 1, 'fresh, paler stone along chipped and worn edges', 'look', { vary: 0.25, tier: 'more', plain: 'pale edges', words: ['worn edges', 'fresh breaks'], for: ['stones', 'face'], attr: 'wear' }),
  cavityDark:N(0.55, 0, 1, 'how dark the hollows and cracks are', 'look', { vary: 0.25, tier: 'more', plain: 'dark hollows', words: ['darker hollows', 'flatter light'], for: ['stones', 'face'], attr: 'occlusion' }),
  tintVar:   N(0.25, 0, 0.6, 'how much each stone differs in brightness from its neighbours', 'look', { vary: 0.25, tier: 'more', plain: 'stone to stone variety', words: ['varied stones', 'all alike'], for: ['stones', 'face'], attr: 'tint' }),
  accentShare: N(0.25, 0, 1, 'share of stones in the accent colour (a second rock mixed in)', 'look', { vary: 0.25, tier: 'more', plain: 'second rock share', words: ['mixed rocks', 'one rock'], for: ['stones', 'face'] }),
  glassGlow: N(0.6, 0, 2, 'glass stones: how much soft light they hold and give off', 'glass', { vary: 0.25, tier: 'more', plain: 'glass glow', words: ['glowing glass', 'dim glass'], for: ['stones'] }),
  glassClarity: N(0.5, 0, 1, 'glass stones: clear (1) or milky and clouded (0)', 'glass', { vary: 0.25, tier: 'more', plain: 'glass clarity', words: ['clear glass', 'milky glass', 'sea glass'], for: ['stones'] }),
  /* the wear layer; moss, lichen and dust above are ours */
  lichenScale: N(7, 1, 25, 'lichen patch size: patches per metre', 'wear', { vary: 0.25, tier: 'more', plain: 'lichen patches', words: ['bigger lichen patches', 'fine lichen'], for: ['stones', 'face'], attr: 'lichen' }),
  mossFacing:N(0, -180, 180, 'compass direction of the shaded side moss prefers, in degrees (0 = +z)', 'wear', { vary: 0, tier: 'expert', plain: 'moss side', words: ['moss on the north side'], for: ['stones', 'face'], attr: 'moss' }),
  waterLevel:N(-100, -100, 50, 'world height of the water; stone below it is wet, glossy and takes the water\'s colour (-100: no water)', 'wear', { unit: 'm', vary: 0, tier: 'more', plain: 'water level', words: ['in the water', 'half submerged', 'dry land'], for: ['stones', 'face'], attr: 'wetness' }),
  wetBand:   N(0.3, 0, 3, 'how far above the water stone stays wet (splash, spray), in metres', 'wear', { unit: 'm', vary: 0.25, tier: 'more', plain: 'splash band', words: ['spray', 'wet above the water'], for: ['stones', 'face'], attr: 'wetness' }),
  rain:      N(0, 0, 1, 'rain: darkens and glosses every surface', 'wear', { vary: 0.25, tier: 'more', plain: 'rain', words: ['rain soaked', 'after rain', 'dry day'], for: ['stones', 'face'], attr: 'wetness' }),
  streaks:   N(0.3, 0, 1, 'dark rain streaks running down steep faces', 'wear', { vary: 0.25, tier: 'more', plain: 'rain streaks', words: ['streaked', 'clean faces', 'black streaks'], for: ['stones', 'face'] }),
  soilBand:  N(0.6, 0, 1, 'the soil and moss band where stone meets the ground, and the soil ring round each stone', 'wear', { vary: 0.25, tier: 'more', plain: 'soil at the foot', words: ['earthy base', 'sitting in soil', 'clean base'], for: ['stones', 'face'] }),
  soilHeight:N(0.1, 0.01, 0.6, 'height of that band above the ground, in metres', 'wear', { unit: 'm', vary: 0.25, tier: 'more', plain: 'soil band height', words: ['muddier', 'lower band'], for: ['stones', 'face'] }),
  waterline: N(0.5, 0, 1, 'a thin wet sheen and a darker line where stone meets the water surface', 'wear', { vary: 0.25, tier: 'more', plain: 'waterline', words: ['tide line', 'wet line'], for: ['stones', 'face'], attr: 'wetness' }),
  underwater:N(0.6, 0, 1, 'how strongly stone below the water takes the water\'s colour and darkens with depth', 'wear', { vary: 0.25, tier: 'more', plain: 'under the water', words: ['deep water stones', 'clear water'], for: ['stones', 'face'], attr: 'wetness' }),
  /* the cliff (face form); height, strata (layer thickness), bedVar, relief, tilt (the dip), rills and rillDepth (gullies), karren (runnels), talus are ours */
  batter:    N(0.12, -0.1, 0.6, 'how much the face leans back: metres back per metre up', 'cliff', { vary: 0.25, tier: 'more', plain: 'lean back', words: ['sheer', 'leaning back', 'overhanging'], for: ['face'] }),
  jointSpacing: N(4, 0.8, 20, 'distance between the vertical joints, in metres', 'cliff', { unit: 'm', vary: 0.25, tier: 'more', plain: 'joint spacing', words: ['wider blocks', 'closely jointed'], for: ['face'] }),
  jointDepth:N(0.35, 0, 2, 'how deep the joints are cut, in metres', 'cliff', { unit: 'm', vary: 0.25, tier: 'more', plain: 'joint depth', words: ['deep joints', 'tight joints'], for: ['face'] }),
  jointWidth:N(0.35, 0.05, 1.5, 'width of a joint crack, in metres', 'cliff', { unit: 'm', vary: 0.25, tier: 'expert', plain: 'joint width', words: ['wide cracks', 'thin cracks'], for: ['face'] }),
  jointLean: N(0, 0, 40, 'how far joints lean off vertical, in degrees; each layer leans its own way', 'cliff', { vary: 0.25, tier: 'expert', plain: 'joint lean', words: ['leaning joints', 'straight joints'], for: ['face'] }),
  jointJitter: N(0.4, 0, 1, 'how irregular the joint spacing is', 'cliff', { vary: 0.25, tier: 'expert', plain: 'irregular joints', words: ['irregular blocks', 'regular blocks'], for: ['face'] }),
  blockTilt: N(0, 0, 3, 'each block\'s face tilts its own way by up to this many metres, so faces are not flush', 'cliff', { unit: 'm', vary: 0.25, tier: 'expert', plain: 'block tilt', words: ['jumbled blocks', 'flush faces'], for: ['face'] }),
  layerWarp: N(0.5, 0, 3, 'how much the layers bend and swell (granite sheets curve with the surface)', 'cliff', { vary: 0.25, tier: 'more', plain: 'bent layers', words: ['curving sheets', 'straight layers'], for: ['face'] }),
  stagger:   N(0.6, 0, 1, 'joints step sideways from layer to layer (1) or run straight down (0)', 'cliff', { vary: 0.25, tier: 'expert', plain: 'staggered joints', words: ['brick-like', 'straight down'], for: ['face'] }),
  blockRelief: N(0.5, 0, 2.5, 'how far each block between joints sits in or out, in metres', 'cliff', { unit: 'm', vary: 0.25, tier: 'more', plain: 'blocky face', words: ['blockier face', 'flat face'], for: ['face'] }),
  blockRound:N(0.1, 0, 3, 'rounding of the block corners, in metres (granite weathers to rounded blocks)', 'cliff', { unit: 'm', vary: 0.25, tier: 'more', plain: 'rounded blocks', words: ['rounded blocks', 'sharp blocks'], for: ['face'] }),
  sheeting:  N(0, 0, 1, 'horizontal joints round the blocks too, as in granite sheets', 'cliff', { vary: 0.25, tier: 'more', plain: 'sheeted', words: ['sheeted granite', 'no sheets'], for: ['face'] }),
  notch:     N(0, 0, 4, 'depth of a wave-cut notch at the foot, in metres (sea cliffs)', 'cliff', { unit: 'm', vary: 0.25, tier: 'more', plain: 'wave notch', words: ['wave-cut notch', 'undercut'], for: ['face'] }),
  notchHeight: N(1.2, 0, 8, 'height of that notch above the ground, in metres', 'cliff', { unit: 'm', vary: 0.25, tier: 'expert', plain: 'notch height', words: ['higher notch'], for: ['face'] }),
  alcoves:   N(0, 0, 1, 'honeycomb hollows (tafoni) eaten into the face', 'cliff', { vary: 0.25, tier: 'more', plain: 'honeycomb hollows', words: ['tafoni', 'honeycomb', 'pitted face'], for: ['face'] }),
  alcoveSize:N(2.2, 0.4, 8, 'size of those hollows, in metres', 'cliff', { unit: 'm', vary: 0.25, tier: 'expert', plain: 'hollow size', words: ['bigger hollows', 'small pits'], for: ['face'] }),
  faceRough: N(0.6, 0, 1.5, 'irregularity of the whole face, in metres', 'cliff', { unit: 'm', vary: 0.25, tier: 'more', plain: 'rough face', words: ['craggy', 'smooth face'], for: ['face'] }),
  topVar:    N(0.18, 0, 0.6, 'how much the cliff\'s height wanders along its length', 'cliff', { vary: 0.25, tier: 'more', plain: 'uneven top', words: ['ragged skyline', 'level top'], for: ['face'] }),
  topRound:  N(1.2, 0.2, 6, 'radius of the rounded lip at the top, in metres', 'cliff', { unit: 'm', vary: 0.25, tier: 'expert', plain: 'rounded lip', words: ['rounded top', 'sharp edge'], for: ['face'] }),
  endTaper:  N(30, 2, 120, 'length over which the cliff dies into the ground at each end, in metres', 'cliff', { unit: 'm', vary: 0.25, tier: 'more', plain: 'ends taper', words: ['abrupt ends', 'fading ends'], for: ['face'] }),
  apron:     N(14, 2, 60, 'how far the talus and scree reach out from the foot, in metres', 'cliff', { unit: 'm', vary: 0.25, tier: 'more', plain: 'scree reach', words: ['wide scree apron', 'tight foot'], for: ['face'] }),
  cell:      N(0.4, 0.2, 1.5, 'mesh spacing of the closest cliff detail level, in metres', 'detail', { unit: 'm', vary: 0, tier: 'expert', plain: 'cliff mesh detail', words: ['finer cliff', 'performance'], for: ['face'], rebuilds: true }),
  flip:      E('no', ['no', 'yes'], 'turn the face to the other side of its line', 'cliff', { vary: 0, tier: 'expert', plain: 'face the other way', words: ['turn it round', 'face the other way'], for: ['face'] }),
  screeCount:N(6, 0, 30, 'scree stones per metre of cliff', 'scree', { vary: 0.25, tier: 'more', plain: 'how much scree', words: ['more scree', 'clean foot', 'rockfall'], for: ['face'] }),
  cones:     N(0.6, 0, 1, 'how much scree gathers in cones below the gullies rather than spreading evenly', 'scree', { vary: 0.25, tier: 'more', plain: 'scree cones', words: ['scree cones', 'even scree'], for: ['face'] }),
  screeMin:  N(0.08, 0.02, 1, 'the smallest scree stone, in metres', 'scree', { unit: 'm', vary: 0.25, tier: 'more', plain: 'smallest scree', words: ['fine scree'], for: ['face'], attr: 'pscale' }),
  screeMax:  N(1.4, 0.1, 5, 'the largest scree stone, in metres', 'scree', { unit: 'm', vary: 0.25, tier: 'more', plain: 'biggest scree', words: ['big fallen blocks', 'small scree'], for: ['face'], attr: 'pscale' }),
  sorting:   N(0.7, 0, 1, 'big blocks roll further out than small ones', 'scree', { vary: 0.25, tier: 'expert', plain: 'size sorting', words: ['sorted scree', 'mixed scree'], for: ['face'] }),
  tors:      I(0, 0, 8, 'granite tors (stacked corestones) on the ground in front of the cliff', 'scree', { vary: 0, tier: 'more', plain: 'tors', words: ['a tor', 'stacked boulders'], for: ['face'] }),
  colorLichen: C('#b5b28f', 'lichen, main tone', 'colour', { for: ['stones', 'face'], plain: 'lichen colour' }),
  colorLichenAlt: C('#d6d2c2', 'lichen, second tone (orange or pale)', 'colour', { for: ['stones', 'face'], plain: 'second lichen colour' }),
  colorSoil: C('#5c4d3c', 'the soil round and under the stones', 'colour', { for: ['stones', 'face'], plain: 'soil colour' }),
  colorGrass:C('#6c7a3e', 'the grass of the soil rings and tufts', 'colour', { for: ['stones', 'face'], plain: 'grass colour' }),
  colorGlassA: C('#f3c8dc', 'glass stones, first tint', 'colour', { for: ['stones'], plain: 'glass tint 1' }),
  colorGlassB: C('#c8d8f4', 'glass stones, second tint', 'colour', { for: ['stones'], plain: 'glass tint 2' }),
  colorGlassC: C('#d4f0e2', 'glass stones, third tint', 'colour', { for: ['stones'], plain: 'glass tint 3' }),
  colorWater:C('#2e4a46', 'the water the stones sit in (their tint below the waterline)', 'colour', { for: ['stones', 'face'], plain: 'water colour' }),
};
const hash = (a, b = 0) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const vnoise = (x, k) => noise1S(x, hash, k) * 2 - 1;

/** the geometry of one outcrop in model space (foot at y = 0, centred): { position, index, height, rim[], ledges[], faces[], top }.
 *  Irregular on purpose: beds of very different thickness (thin slivers, thick blocks), soft beds that recede and hard ones that stand out, ragged outlines with chipped notches, a dip per bed,
 *  a few slabs that have collapsed and lean on the foot, the whole mass sunk into the ground, and a lumpy skirt of soil round it. */
/** the stacked-bed kit every bedded form shares: vertex arrays, and bed(ring, y0, y1, dipX, dipZ, xf, closeBottom, bh, pillow) that extrudes one outline into a bevelled slab.
 *  aBed per vertex: x the bed's hash (negative = soil), y where the vertex sits in the bed's height (0 its underside: the material's crevice; 1 its top). pillow (0..1) rounds the slab's
 *  edges into a cushion (more rows, the underside curled in): the deep creases between the beds of a gritstone tor. */
function bedKit(R, sink) {
  const pos = [], bedA = [], idx = [], cur = [0, 0], push = (x, yy, zz) => { pos.push(x, yy - sink, zz); bedA.push(cur[0], cur[1]); return pos.length / 3 - 1; };
  const PILLOW_S = [0, 0.07, 0.22, 0.5, 0.78, 0.93, 1];
  const bed = (ring, y0, y1, dipX, dipZ, xf, closeBottom, bh = 0.5, pillow = 0, o = null) => {   /* o: { bevelK (1), topInset (0: the top drawn in toward the next bed, a slope not a step), dome (m) } */
    const Fm = ring.length, cxm = ring.reduce((a2, p) => a2 + p[0], 0) / Fm, czm = ring.reduce((a2, p) => a2 + p[1], 0) / Fm, t = y1 - y0, bevel = Math.min(t * 0.22, R * 0.05) * (o?.bevelK ?? 1), over = t * 0.25, ti = o?.topInset ?? 0;
    const dy = (p) => dipX * (p[0] - cxm) + dipZ * (p[1] - czm), inset = (p, kk) => [p[0] + (cxm - p[0]) * kk, p[1] + (czm - p[1]) * kk], k = bevel / Math.max(R * 0.5, 0.1);
    let rows, bvs;
    if (pillow > 0.02) { const rm = ring.reduce((a2, p) => a2 + Math.hypot(p[0] - cxm, p[1] - czm), 0) / Fm, K = Math.min(0.45, pillow * 0.5 * t / Math.max(rm, 0.05));
      rows = PILLOW_S.map((s) => [y0 + s * t - (s === 0 ? over * 0.3 : 0), K * (1 - Math.sqrt(Math.max(0, 1 - (2 * s - 1) ** 2)))]); bvs = PILLOW_S; }
    else { rows = [[y0 - over, k * 1.6], [y0 + bevel * 0.5, 0], [y1 - bevel * 0.5, ti * 0.95], [y1, Math.max(k * 1.6, ti)]]; bvs = [0, 0.08, 0.92, 1]; }
    const first = [], L = rows.length - 1, put = (x, yy, z) => { const q = xf ? xf([x, yy, z]) : [x, yy, z]; return push(q[0], q[1], q[2]); };
    rows.forEach(([yy, kk], ri) => { const ids = []; cur[0] = bh; cur[1] = bvs[ri]; for (let i = 0; i < Fm; i++) { const q = kk > 0 ? inset(ring[i], kk) : ring[i]; ids.push(put(q[0], yy + dy(ring[i]), q[1])); } first.push(ids); });
    for (let rI = 0; rI < L; rI++) for (let i = 0; i < Fm; i++) { const a2 = first[rI][i], b2 = first[rI][(i + 1) % Fm], c = first[rI + 1][i], d = first[rI + 1][(i + 1) % Fm]; idx.push(a2, c, b2, b2, c, d); }
    cur[0] = bh; cur[1] = 1; const topC = put(cxm, y1 + (pillow > 0.02 ? t * 0.06 * pillow : bevel * 0.25) + (o?.dome ?? 0), czm); for (let i = 0; i < Fm; i++) idx.push(first[L][(i + 1) % Fm], first[L][i], topC);
    if (closeBottom) { const botC = put(cxm, rows[0][0], czm); for (let i = 0; i < Fm; i++) idx.push(first[0][i], first[0][(i + 1) % Fm], botC); }
    return { cxm, czm };
  };
  return { pos, bedA, idx, cur, push, bed };
}

export function buildRock(P, seed, q = 1) {
  const rng = mulberry(hashSeed('rock', seed)), F = Math.max(8, Math.round(P.points * q)), H = P.height, R = P.radius, asp = P.aspect, out = { rim: [], ledges: [], faces: [] };
  const sink = P.sink * H, K = bedKit(R, sink), { pos, bedA, idx, cur, push, bed } = K, pillow = P.pillow ?? 0, ledgesK = P.ledges ?? 1;
  // bed thicknesses add up to H: slivers, normal beds and a few thick blocks
  const th = Array.from({ length: P.beds }, () => { const r = rng(); let t = 1 + (rng() * 2 - 1) * P.bedVar; if (r < 0.2) t *= 0.28; else if (r > 0.86) t *= 1.9; return Math.max(t, 0.12); }), sum = th.reduce((a2, b2) => a2 + b2, 0);
  // gullies (badlands): the same angles in every bed, drifting a little as they rise, a V cut deepest in the upper slope; their own generator so the beds draw the same numbers as before
  const rillRng = mulberry(hashSeed('rills', seed)), rills = Array.from({ length: P.rills ?? 0 }, (_, k) => ({ a: (k + 0.5 + (rillRng() - 0.5) * 0.7) / Math.max(1, P.rills) * TAU, drift: (rillRng() - 0.5) * 0.25, d: 0.6 + 0.4 * rillRng(), w: TAU / Math.max(1, P.rills) * (0.38 + 0.2 * rillRng()) }));
  const angDist = (a, b) => { const d = ((a - b) % TAU + TAU) % TAU; return Math.min(d, TAU - d); };
  let y = 0, cx = 0, cz = 0, dipX = (rng() - 0.5) * 2 * P.tilt, dipZ = (rng() - 0.5) * 2 * P.tilt, ring0 = null;
  for (let b2 = 0; b2 < P.beds; b2++) {
    const t = th[b2] / sum * H, u = (y + t / 2) / H, hard = hash(b2, Math.floor(seed * 7)), base = R * (1 - P.taper * Math.pow(ledgesK < 0.5 ? y / H : u, 1.1)), step = (1 - 0.14 * ledgesK + 0.26 * ledgesK * hard) * (1 + P.overhang * (rng() * 2 - 1) * 0.4), sc = Math.max(base * step, R * 0.12), ph = rng() * 50, rot = rng() * 0.6;
    cx += (rng() - 0.5) * P.lean * R * 0.6 + P.lean * R * 0.08; cz += (rng() - 0.5) * P.lean * R * 0.6; dipX += (rng() - 0.5) * P.tilt * 0.9; dipZ += (rng() - 0.5) * P.tilt * 0.9; dipX = clamp(dipX, -P.tilt * 1.6, P.tilt * 1.6); dipZ = clamp(dipZ, -P.tilt * 1.6, P.tilt * 1.6);
    const ring = [], chips = []; for (let c = 0; c < Math.round(P.chips * (1 + 2 * rng())); c++) chips.push({ at: Math.floor(rng() * F), w: 1 + Math.floor(rng() * 2), d: 0.18 + 0.3 * rng() });
    const rillK = (P.rillDepth ?? 0) * (0.45 + 0.55 * u) * (1 - 0.5 * Math.pow(u, 6));
    for (let i = 0; i < F; i++) {
      const a2 = i / F * TAU + rot; let rr = sc * (1 + P.ragged * (0.6 * vnoise(i * 0.9 + ph, b2) + 0.3 * vnoise(i * 2.3 + ph, b2 + 91) + 0.18 * vnoise(i * 5.1 + ph, b2 + 7)));
      for (const c of chips) { const dd = Math.min((i - c.at + F) % F, (c.at - i + F) % F); if (dd <= c.w) rr *= 1 - c.d * (1 - dd / (c.w + 1)); }          // a chipped notch
      for (const g of rills) { const dd = angDist(a2, g.a + g.drift * u); if (dd < g.w) rr *= 1 - rillK * g.d * Math.pow(1 - dd / g.w, 1.4); }               // a gully: a V, sharp at its floor
      ring.push([Math.cos(a2) * rr * asp + cx, Math.sin(a2) * rr + cz]);
    }
    const slopeK = ledgesK < 0.5 ? 1 - ledgesK * 2 : 0, baseTop = R * (1 - P.taper * Math.pow(Math.min(1, (y + t) / H), 1.1)), topInset = slopeK * clamp(1 - baseTop / Math.max(base, 1e-3), 0, 0.6);   /* soft beds (a clay slope): each bed leans in to the next */
    const { cxm, czm } = bed(ring, y, y + t, dipX, dipZ, null, b2 === 0, hash(b2 + 3, Math.floor(seed * 13) + 5) * 0.98 + 0.01, pillow, slopeK ? { topInset, bevelK: 0.3 } : null); if (b2 === 0) ring0 = ring;
    for (let i = 0; i < F; i += 2) out.ledges.push({ p: [ring[i][0], y + t - sink, ring[i][1]], n: v3.norm([ring[i][0] - cxm, 0, ring[i][1] - czm]), scale: t * 0.2, rank: rng() });
    if (b2 === P.beds - 1) for (let i = 0; i < F; i++) out.rim.push({ p: [ring[i][0], y + t - sink, ring[i][1]], n: v3.norm([ring[i][0] - cxm, 0, ring[i][1] - czm]), scale: R * 0.15, rank: rng() });
    for (let i = 1; i < F; i += 3) { const nn = v3.norm([ring[i][0] - cxm, 0, ring[i][1] - czm]); out.faces.push({ p: [ring[i][0], y + t * (0.2 + 0.6 * rng()) - sink, ring[i][1]], n: nn, scale: t * 0.4, rank: rng() }); }
    out.top = { p: [cxm, y + t - sink, czm], radius: Math.max(...ring.map((p) => Math.hypot(p[0] - cxm, p[1] - czm))) };
    y += t;
  }
  // collapsed slabs: thin plates fallen off the stack, leaning on its foot, half buried
  for (let c = 0; c < P.collapsed; c++) {
    const a2 = rng() * TAU, d = R * (0.95 + 0.5 * rng()) * (Math.abs(Math.cos(a2)) * (asp - 1) * 0.6 + 1), rs = R * (0.25 + 0.3 * rng()), tt = Math.max(0.12, H * (0.03 + 0.05 * rng())), Fm = 10, ring = [], ph = rng() * 9;
    for (let i = 0; i < Fm; i++) { const q = i / Fm * TAU, rr = rs * (1 + 0.3 * vnoise(i * 1.3 + ph, c)); ring.push([Math.cos(q) * rr * (1 + 0.5 * rng()), Math.sin(q) * rr]); }
    const ax = rng() * TAU, tiltA = (0.2 + 0.45 * rng()), ca = Math.cos(tiltA), sa = Math.sin(tiltA), yaw = rng() * TAU, cy = Math.cos(yaw), sy = Math.sin(yaw), px = Math.cos(a2) * d, pz = Math.sin(a2) * d * 0.85;
    const xf = ([x, yy, z]) => { const y1 = yy * ca - z * sa * Math.cos(ax), z1 = z * ca + yy * sa * Math.cos(ax), x1 = x + yy * sa * Math.sin(ax); return [x1 * cy + z1 * sy + px, y1 + rs * sa * 0.5 + sink, z1 * cy - x1 * sy + pz]; };
    bed(ring, 0, tt, 0, 0, xf, true, hash(c + 40, Math.floor(seed * 13)) * 0.98 + 0.01, pillow);
  }
  // the skirt of soil: a lumpy collar round the foot of the stack that falls to the ground (the material paints it earth and moss)
  { const ring = ring0 ?? [], Fm = ring.length, ph = rng() * 30, sh = P.skirt, i0 = [], i1 = []; cur[0] = -1; cur[1] = 0;
    for (let i = 0; i < Fm; i++) { const p = ring[i], k0 = 0.9, k1 = 1.45 + 0.35 * vnoise(i * 0.7 + ph, 2), lump = 0.5 + 0.5 * vnoise(i * 1.3 + ph, 3); i0.push(push(p[0] * k0, sh * (0.5 + 0.7 * lump) + sink, p[1] * k0)); i1.push(push(p[0] * k1, sink * 0.8, p[1] * k1)); }
    for (let i = 0; i < Fm; i++) { const a2 = i0[i], b2 = i0[(i + 1) % Fm], c = i1[i], d = i1[(i + 1) % Fm]; idx.push(a2, b2, c, b2, d, c); } }
  // rubble: lumpy boulders round the foot
  for (let i = 0; i < P.rubble; i++) {
    const a2 = rng() * TAU, d = R * (0.85 + 0.55 * rng()) * (a2 > Math.PI / 2 && a2 < 1.5 * Math.PI ? asp * 0.8 : 1), r = (0.07 + 0.16 * rng()) * Math.min(H, R * 2) * (0.5 + 0.8 * rng()), bx = Math.cos(a2) * d, bz = Math.sin(a2) * d * 0.8, sq = 0.55 + 0.35 * rng(), ph = rng() * 9, M = 10, N2 = 7, base = pos.length / 3; cur[0] = hash(i + 70, Math.floor(seed * 13)) * 0.98 + 0.01; cur[1] = 0.5;
    for (let j = 0; j <= N2; j++) for (let m = 0; m < M; m++) { const th2 = j / N2 * Math.PI, ph2 = m / M * TAU, k = 1 + 0.28 * vnoise(j * 1.7 + m * 0.9 + ph, i) + 0.12 * vnoise(m * 3.1 + j, i + 40); push(bx + Math.sin(th2) * Math.cos(ph2) * r * k * 1.15, Math.max(Math.cos(th2) * r * k * sq + r * sq * 0.35, 0.01) + sink, bz + Math.sin(th2) * Math.sin(ph2) * r * k); }
    for (let j = 0; j < N2; j++) for (let m = 0; m < M; m++) { const a0 = base + j * M + m, b0 = base + j * M + (m + 1) % M, c0 = a0 + M, d0 = b0 + M; idx.push(a0, b0, c0, b0, d0, c0); }
  }
  return { position: new Float32Array(pos), bed: new Float32Array(bedA), index: new Uint32Array(idx), height: H - sink, radius: R * asp, ...out };
}

const h3 = (x, y, z, k) => hash(Math.floor(x) * 73 + Math.floor(y) * 151 + Math.floor(z) * 283, k);
/** smooth 3D value noise in -1..1 (CPU, for the boulders' lumps) */
function noise3(x, y, z, k) { return noise3S(x, y, z, h3, k) * 2 - 1; }
/*
 * the boulder form: rounded granite corestones (a superellipsoid with lumps, flattened where it sits), the largest in the middle, the rest round it; a share split through by a joint
 * ; small stones at the foot. Same output as buildRock. q: detail (1 hero, ~0.4 low).
 */
/** a smooth minimum of a and b over a width k (a rounded arris where two faces meet) */
const smin = (a, b, k) => { const h = clamp(0.5 + 0.5 * (b - a) / Math.max(k, 1e-6), 0, 1); return b + (a - b) * h - k * h * (1 - h); };
export function buildBoulders(P, seed, q = 1) {
  const rng = mulberry(hashSeed('boulders', seed)), pos = [], bedA = [], idx = [], out = { rim: [], ledges: [], faces: [] }, H = P.height, R = P.radius, asp = P.aspect, sink = P.sink * H;
  const M0 = Math.max(8, Math.round(34 * q)), N0 = Math.max(5, Math.round(20 * q)), pexp = 2 + (1 - P.round) * 5, pitsK = P.pits ?? 0.4;
  const one = (c, r, sc, bh, k, cut) => {   /* a small stone gets fewer rings */
    const base = pos.length / 3, ph = rng() * 50, sz = Math.pow(clamp(r / Math.max(H * 0.62, 1e-3), 0.15, 1), 0.75), M = Math.max(8, Math.round(M0 * sz)), N2 = Math.max(5, Math.round(N0 * sz));
    // FRACTURE FACES, where the block broke along a joint (flat, cut by a plane), their arrises worn round by weathering (a smooth minimum `round` wide), a corestone keeps none; and WEATHERING PANS, flat-bottomed cups on the upward faces (granite pans, limestone solution pits), `pits` many and deep
    const cuts = [], nf = Math.max(0, Math.round((1 - P.round) * 3.4 + rng() * 1.3 - 0.5));
    for (let f = 0; f < nf; f++) { const az = rng() * TAU, el = rng() * 1.2 - 0.3, n = [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)]; cuts.push({ n, o: 0.5 + 0.32 * rng(), k: 0.05 + 0.24 * P.round }); }
    const pans = Array.from({ length: Math.round(pitsK * (0.6 + 2.6 * rng())) }, () => { const az = rng() * TAU, el = 0.45 + 0.95 * rng(); return { d: [Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)], rad: 0.16 + 0.22 * rng(), dep: (0.025 + 0.05 * rng()) * (0.5 + pitsK) }; });
    for (let j = 0; j <= N2; j++) for (let m = 0; m < M; m++) {
      const th = j / N2 * Math.PI, fi = m / M * TAU, d = [Math.sin(th) * Math.cos(fi), Math.cos(th), Math.sin(th) * Math.sin(fi)];
      const box = 1 / Math.pow(Math.pow(Math.abs(d[0]), pexp) + Math.pow(Math.abs(d[1]), pexp) + Math.pow(Math.abs(d[2]), pexp), 1 / pexp);
      const lump = 1 + 0.16 * noise3(d[0] * 1.6 + ph, d[1] * 1.6, d[2] * 1.6, k) + 0.06 * noise3(d[0] * 4.2, d[1] * 4.2 + ph, d[2] * 4.2, k + 9);
      const u = d.map((x) => x * box * lump);
      for (const cu of cuts) { const s = u[0] * cu.n[0] + u[1] * cu.n[1] + u[2] * cu.n[2] - cu.o, s2 = smin(s, 0, cu.k) + 0.012 * noise3(u[0] * 5 + ph, u[1] * 5, u[2] * 5, k + 3) * Math.min(1, Math.max(0, s) * 20); for (let a = 0; a < 3; a++) u[a] += cu.n[a] * (s2 - s); }
      for (const pn of pans) { const ang = Math.acos(clamp(d[0] * pn.d[0] + d[1] * pn.d[1] + d[2] * pn.d[2], -1, 1)), f = smooth01((pn.rad - ang) / (pn.rad * 0.45)); if (f > 0) for (let a = 0; a < 3; a++) u[a] -= d[a] * pn.dep * f; }
      let p = [c[0] + u[0] * r * sc[0], c[1] + u[1] * r * sc[1], c[2] + u[2] * r * sc[2]], bv = 0.5;
      if (p[1] < c[1] - r * sc[1] * 0.55) { p[1] = c[1] - r * sc[1] * 0.55 + (p[1] - (c[1] - r * sc[1] * 0.55)) * 0.25; bv = 0.12; }
      if (cut) { const dd = (p[0] - c[0]) * cut.n[0] + (p[2] - c[2]) * cut.n[2]; const sd = dd * cut.s; if (sd < cut.g) { p[0] += cut.n[0] * cut.s * (cut.g - sd); p[2] += cut.n[2] * cut.s * (cut.g - sd); bv = 0.03; }
        const lift = Math.max(0, p[1] - (c[1] - r * sc[1])); p[0] += cut.n[0] * cut.s * lift * cut.tilt; p[2] += cut.n[2] * cut.s * lift * cut.tilt; }
      pos.push(p[0], p[1] - sink, p[2]); bedA.push(bh, bv);
    }
    for (let j = 0; j < N2; j++) for (let m = 0; m < M; m++) { const a0 = base + j * M + m, b0 = base + j * M + (m + 1) % M, c0 = a0 + M, d0 = b0 + M; idx.push(a0, b0, c0, b0, d0, c0); }
  };
  const n = P.boulders, rocks = [], spread = P.spread ?? 0, flatK = 1 - 0.62 * (P.flat ?? 0), strew = mulberry(hashSeed('strew', seed));
  for (let i = 0; i < n; i++) {
    let r = i === 0 ? H * 0.62 : H * 0.62 * (0.3 + 0.45 * rng()), a = rng() * TAU, dist = i === 0 ? 0 : R * (0.45 + 0.6 * rng());
    if (spread > 0) {   /* strewn (a stream bed): many small and a few big, over the whole footprint, kept from sitting inside each other (their own generator: the heap's numbers stay) */
      r *= 1 + spread * (0.25 + 1.1 * Math.pow(strew(), 2.6) - 0.6);
      for (let k = 0; k < 8; k++) { const a1 = strew() * TAU, d1 = R * 1.05 * Math.sqrt(strew()), x1 = Math.cos(a1) * d1 * asp, z1 = Math.sin(a1) * d1;
        if (k === 7 || !rocks.some((o) => Math.hypot(o.c[0] - x1, o.c[2] - z1) < (o.r * o.sc[0] + r) * 0.85)) { a = a1; dist = d1 * spread + dist * (1 - spread); break; } }
    }
    const sc = [1.1 + 0.25 * rng(), (0.78 + 0.18 * rng()) * flatK, 0.9 + 0.2 * rng()], c = [Math.cos(a) * dist * asp, r * 0.62 * flatK, Math.sin(a) * dist], bh = hash(i + 5, Math.floor(seed * 13)) * 0.98 + 0.01;
    if (rng() < P.split) { const az = rng() * TAU, nn = [Math.cos(az), 0, Math.sin(az)], g = r * (0.02 + 0.03 * rng()), tilt = 0.03 + 0.08 * rng(); one(c, r, sc, bh, i * 2, { n: nn, s: 1, g, tilt }); one(c, r, sc, bh, i * 2 + 1, { n: nn, s: -1, g, tilt }); }
    else one(c, r, sc, bh, i * 2, null);
    rocks.push({ c, r, sc });
  }
  for (let i = 0; i < P.rubble; i++) { const a = rng() * TAU, d = R * (0.8 + 0.7 * rng()), r = H * (0.04 + 0.08 * rng()); one([Math.cos(a) * d * asp, r * 0.4, Math.sin(a) * d], r, [1.2, 0.7, 1], hash(i + 60, Math.floor(seed * 13)) * 0.98 + 0.01, 100 + i, null); }
  const big = rocks[0], topY = big.c[1] + big.r * big.sc[1] - sink;
  for (const b of rocks) out.ledges.push({ p: [b.c[0], b.c[1] + b.r * b.sc[1] * 0.92 - sink, b.c[2]], n: [0, 1, 0], scale: b.r * 0.5, rank: rng() });
  for (let m = 0; m < 12; m++) { const fi = m / 12 * TAU, nn = [Math.cos(fi), 0, Math.sin(fi)]; out.rim.push({ p: [big.c[0] + nn[0] * big.r * 0.7, topY - big.r * 0.25, big.c[2] + nn[2] * big.r * 0.7], n: nn, scale: big.r * 0.2, rank: rng() }); out.faces.push({ p: [big.c[0] + nn[0] * big.r * big.sc[0], big.c[1] - sink, big.c[2] + nn[2] * big.r * big.sc[2]], n: nn, scale: big.r * 0.4, rank: rng() }); }
  out.top = { p: [big.c[0], topY, big.c[2]], radius: big.r * 0.6 };
  return { position: new Float32Array(pos), bed: new Float32Array(bedA), index: new Uint32Array(idx), height: topY, radius: R * asp + big.r, ...out };
}

/** the footprint's ragged edge: 1 at the centre, 0 on the edge (an ellipse R * aspect by R whose radius wanders with the angle), <0 outside */
const inFoot = (x, z, R, asp, ph, rag = 0.22) => { const a = Math.atan2(z, x / asp), rr = R * (1 + rag * (0.7 * vnoise(a * 2.2 + ph, 3) + 0.3 * vnoise(a * 5.3 + ph, 4))); return 1 - Math.hypot(x / asp, z) / Math.max(rr, 0.01); };

/** the pavement form: a LIMESTONE PAVEMENT (the Dales, the Burren). Two joint sets near right angles cut the bed into clints, long blocks with rounded, solution-worn edges; the master
 *  joints run through, the cross joints are staggered strip by strip; the fissures between them (grikes, `grike` wide) go down to the turf, so whatever the ground grows shows in them, and
 *  `cracks` lists points along them for the plants that live there (hart's-tongue, herb robert: sockets('cracks')). The clints sink into the turf toward the ragged edge. Far (q < 0.25): one
 *  low slab the limestone material cracks by itself (its own grike layer). Same output as buildRock, plus cracks[]. */
export function buildPavement(P, seed, q = 1) {
  const rng = mulberry(hashSeed('pavement', seed)), H = P.height, R = P.radius, asp = P.aspect, sink = P.sink * H, K = bedKit(R, sink), { pos, bedA, idx, bed } = K, out = { rim: [], ledges: [], faces: [], cracks: [] };
  const ph = rng() * 40, Fq = Math.max(6, Math.round(Math.min(P.points, 24) * q)), RX = R * asp * 1.3;
  if (q < 0.25) {   /* the far slab: the footprint's outline, the height of an average clint */
    const ring = []; for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, rr = R * (1 + 0.22 * (0.7 * vnoise(a * 2.2 + ph, 3) + 0.3 * vnoise(a * 5.3 + ph, 4))); ring.push([Math.cos(a) * rr * asp, Math.sin(a) * rr]); }
    bed(ring, -H * 0.6, H * 0.75, 0, 0, null, false, 0.22, 0);   /* the darker end of the stone: the grikes' shade averaged in */ out.top = { p: [0, H * 0.75 - sink, 0], radius: R };
    return { position: new Float32Array(pos), bed: new Float32Array(bedA), index: new Uint32Array(idx), height: H * 0.75 - sink, radius: R * asp, ...out };
  }
  const a0 = rng() * Math.PI, a1 = a0 + Math.PI / 2 + (rng() - 0.5) * 0.45, e0 = [Math.cos(a0), Math.sin(a0)], e1 = [Math.cos(a1), Math.sin(a1)];
  const W0 = P.clint * 1.25, W1 = P.clint * 0.8, g = P.grike;
  /* 3b (a patio, not a pavement): the joints wander, each set bending slowly across the other, so the grikes run in long uneven lines and no two clints are the same parallelogram */
  const world = (s0, t0) => { const s = s0 + W0 * 0.22 * vnoise(t0 / W1 * 0.45 + ph, 61), t = t0 + W1 * 0.28 * vnoise(s0 / W0 * 0.5 + ph, 62); return [s * e0[0] + t * e1[0], s * e0[1] + t * e1[1]]; };
  // each clint is BUILT, a raised slab whose top domes and rolls over a worn round arris (`pillow`) into the grike wall, the grike going down to the turf between; rain's runnels (rundkarren, `karren` deep) run from the crown down the top and notch the edge and flute the wall; solution pans (kamenitzas, `pits`) sit in the top.
  const push = (x, y, z, bh, bv) => { pos.push(x, y - sink, z); bedA.push(bh, bv); return pos.length / 3 - 1; };
  const kar = P.karren ?? 0, pitsK = P.pits ?? 0.4, pil = P.pillow ?? 0.5, yBot = -H * 0.6;
  const clint = (ring, hTop, dipX, dipZ, bh, dome, sd) => {
    const F = ring.length, cx = ring.reduce((a, p) => a + p[0], 0) / F, cz = ring.reduce((a, p) => a + p[1], 0) / F, cr = mulberry(hashSeed('clint', sd)), ph2 = cr() * TAU;
    const per = ring.reduce((a, p, i) => a + Math.hypot(p[0] - ring[(i + 1) % F][0], p[1] - ring[(i + 1) % F][1]), 0), nR = Math.max(3, Math.min(Math.floor(F / 3.2), Math.round(per / 0.45)));
    const e = Math.min(0.42 * Math.max(0.05, hTop - 0.02), 0.02 + 0.16 * pil), lean = (x, z) => dipX * (x - cx) + dipZ * (z - cz);
    // the runnel under each outline point (0 none, 1 a runnel's floor): nR channels round the crown, wandering, each its own depth
    const gR = ring.map((_, i) => { const a = i / F * TAU, v = 0.5 + 0.5 * Math.cos(nR * a + 1.1 * Math.sin(2 * a + ph2) + 0.6 * Math.sin(5 * a + ph2 * 2)); return Math.pow(v, 3) * (0.55 + 0.45 * hash(i % Math.max(1, Math.round(F / nR)) + 3, sd)); });
    const pans = Array.from({ length: Math.round(pitsK * 2.2 * cr()) }, () => { const s = 0.15 + 0.45 * cr(), i = Math.floor(cr() * F); return { x: cx + (ring[i][0] - cx) * s, z: cz + (ring[i][1] - cz) * s, rad: 0.12 + 0.2 * cr(), dep: 0.02 + 0.045 * cr() * pitsK }; });
    const panAt = (x, z) => pans.reduce((a, pn) => a + pn.dep * smooth01((pn.rad - Math.hypot(x - pn.x, z - pn.z)) / (pn.rad * 0.5)), 0);
    const lumpAt = (x, z) => H * 0.05 * noise3(x * 1.7 + ph2, 0.5, z * 1.7, 21) + H * 0.025 * noise3(x * 3.1, 1.5, z * 3.1 + ph2, 23);   /* 3b: a smooth 2D undulation (the 1D noise stepped across z) */
    const inward = (i, d) => { const p = ring[i], dx = cx - p[0], dz = cz - p[1], l = Math.max(1e-4, Math.hypot(dx, dz)); return [p[0] + dx / l * Math.min(d, l * 0.8), p[1] + dz / l * Math.min(d, l * 0.8)]; };
    // the profile from the grike's floor up the wall, over the arris and in across the top: [inset (m) or top share (s < 0: from the crown), height, aBed.y]
    const hi = q >= 0.7, rows = [[-0.012, yBot, 0], ...(hi ? [[0.004, (hTop - e) * 0.45, 0.3]] : []), [0, hTop - e, 0.55], ...(hi ? [[e * 0.29, hTop - e * 0.29, 0.8]] : []), [e, hTop, 0.95], ...(hi ? [[-0.8, 0, 1]] : []), [-0.52, 0, 1], ...(hi ? [[-0.25, 0, 1]] : [])];
    const ids = rows.map(([ins, y, bv]) => ring.map((p, i) => {
      const gk = gR[i] * kar;
      if (ins >= 0) {   /* the wall and the arris: the runnel notches the edge and flutes the wall below it */
        const [x, z] = inward(i, ins + gk * (y >= hTop - e ? 0.9 : 0.5)); return push(x, y + (y > yBot ? lean(x, z) : 0) - (y > hTop - e * 0.5 ? gk * 0.6 : 0), z, bh, bv - (bv > 0.5 ? gk * 1.5 : 0));
      }
      const s = -ins, [ex, ez] = inward(i, e + gk * 0.9), x = cx + (ex - cx) * s, z = cz + (ez - cz) * s, deep = gk * smooth01((s - 0.12) / 0.55);   /* the top: domed, the runnels deepening toward the edge */
      return push(x, hTop + dome * (1 - s * s) + lean(x, z) + lumpAt(x, z) * s - deep - panAt(x, z), z, bh, 1 - deep * 2);
    }));
    const L = rows.length - 1;
    for (let r = 0; r < L; r++) for (let i = 0; i < F; i++) { const a2 = ids[r][i], b2 = ids[r][(i + 1) % F], c = ids[r + 1][i], d = ids[r + 1][(i + 1) % F]; idx.push(a2, c, b2, b2, c, d); }
    const cId = push(cx, hTop + dome - panAt(cx, cz), cz, bh, 1); for (let i = 0; i < F; i++) idx.push(ids[L][(i + 1) % F], ids[L][i], cId);
  };
  // the master joints: strips across the field (s), each cut by its own staggered cross joints (t)
  const strips = []; for (let s = -RX; s < RX;) { const w = W0 * (0.45 + 1.1 * rng()); strips.push([s, s + w]); s += w; }
  let top = { y: -1e9 }, n = 0;
  for (const [si, [s0, s1]] of strips.entries()) {
    for (let t = -RX + rng() * W1; t < RX;) {
      const w = W1 * (0.35 + 1.5 * rng()), t0 = t, t1 = t + w; t = t1;
      const cs = (s0 + s1) / 2, ct = (t0 + t1) / 2, [cx, cz] = world(cs, ct), edge = inFoot(cx, cz, R, asp, ph); if (edge < 0) continue;
      // the clint's outline: a rounded parallelogram (a superellipse in the joints' own axes), inset by half a grike, ragged and chipped; its top lower toward the pavement's edge
      const hs = Math.max(0.08, (s1 - s0) / 2 - g / 2), ht = Math.max(0.08, (t1 - t0) / 2 - g / 2), ring = [], pe = 2 / (3.6 + 3 * rng()), pk = rng() * 30;
      const Fc = Math.max(8, Math.round(clamp(Math.round(2 * (hs + ht) * 2.1 / 0.21), 10, Math.max(10, P.points * 1.6)) * q));   /* outline points by the clint's size: enough for its runnels */
      for (let i = 0; i < Fc; i++) { const a = i / Fc * TAU, ca = Math.cos(a), sa = Math.sin(a), k = 1 + P.ragged * (0.5 * vnoise(i / Fc * 18 * 1.3 + pk, si) + 0.25 * vnoise(i / Fc * 18 * 3.7 + pk, si + 50)), ls = Math.sign(ca) * Math.pow(Math.abs(ca), pe) * hs * k, lt = Math.sign(sa) * Math.pow(Math.abs(sa), pe) * ht * k, w2 = world(cs + ls, ct + lt); ring.push(w2); }
      const und = 0.86 + 0.1 * noise3(cx * 0.21 + ph, 0.5, cz * 0.21, 7) + 0.08 * (rng() - 0.5),   /* 3b: one flat bed, the clints nearly level */ hTop = H * und * (0.25 + 0.75 * smooth01(edge * 3.2)), dip = P.tilt * (rng() - 0.5) * 2;
      clint(ring, hTop, dip, (rng() - 0.5) * P.tilt, hash(n++ + 11, Math.floor(seed * 13)) * 0.98 + 0.01, H * (0.012 + 0.03 * rng()) * (0.3 + pil), seed * 1000 + n);
      if (hTop - sink > top.y) top = { y: hTop - sink, p: [cx, hTop - sink, cz], r: Math.min(hs, ht) };
      out.ledges.push({ p: [cx, hTop - sink, cz], n: [0, 1, 0], scale: Math.min(hs, ht), rank: rng() });
      if (edge < 0.18) out.rim.push({ p: [cx, hTop - sink, cz], n: v3.norm([cx, 0, cz]), scale: Math.min(hs, ht), rank: rng() });
      for (const [ds, dt] of [[1, 0], [0, 1], [1, 1]]) {   /* the grikes on two sides and the corner where four meet (where the plants are thickest) */
        const [gx, gz] = world(ds ? s1 : cs, dt ? t1 : ct); if (inFoot(gx, gz, R, asp, ph) < 0.04) continue;
        out.cracks.push({ p: [gx, 0.02 - sink * 0.2, gz], n: [0, 1, 0], scale: g * (ds && dt ? 1.6 : 1), rank: rng() });
      }
      const [fx, fz] = world(s1 - g / 2, ct); out.faces.push({ p: [fx, hTop * 0.5 - sink, fz], n: [e0[0], 0, e0[1]], scale: hTop * 0.5, rank: rng() });
    }
  }
  out.top = { p: top.p ?? [0, H - sink, 0], radius: top.r ?? R * 0.2 };
  return { position: new Float32Array(pos), bed: new Float32Array(bedA), index: new Uint32Array(idx), height: Math.max(0.05, top.y), radius: R * asp, ...out };
}
const smooth01 = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

/** the columns form: COLUMNAR BASALT (a causeway, an organ-pipe wall, the black columns in a dry riverbed). Prisms of five to seven sides on a jittered hexagonal lattice, `column` wide,
 *  their tops stepping down from a high side (taper) with noise (bedVar); each column in segments (the cross joints, dark creases in the material), the segments a hair narrower in turn;
 *  `rubble` fallen segments lie at the foot. Low and far levels use fewer, wider columns. Same output as buildRock; cracks[] are the joints at the foot where moss and ferns take hold. */
export function buildBasalt(P, seed, q = 1) {
  const rng = mulberry(hashSeed('columns', seed)), H = P.height, R = P.radius, asp = P.aspect, sink = P.sink * H, K = bedKit(R, sink), { pos, bedA, idx, bed } = K, out = { rim: [], ledges: [], faces: [], cracks: [] };
  const c = P.column / Math.sqrt(Math.max(q, 0.1)), ph = rng() * 40, hi = rng() * TAU, hd = [Math.cos(hi), Math.sin(hi)], dy = c * 0.866, gap = c * 0.035, cliffK = P.cliff ?? 0;
  // each column is the VORONOI CELL of a jittered lattice point (five, six or seven sides that tile with their neighbours, as cooling joints do); a column breaks at its own cross joints, so its height is a whole number of its segments (the tops stand in terraces, a causeway's steps) and some are snapped short; the mass is a stepping hill, high on one side and falling to short stubs at its edge; tops cupped, domed or broken off at a slant with a chipped corner, their rims worn round; the segments hidden between taller neighbours are one plain prism. Fallen segments and broken pieces at the foot.
  const NR = Math.ceil(R * 1.4 / dy), NC = Math.ceil(R * asp * 1.4 / c), cells = new Map(), list = [];
  for (let row = -NR; row <= NR; row++) for (let col = -NC; col <= NC; col++) { const x = (col + (row & 1 ? 0.5 : 0) + (rng() - 0.5) * 0.4) * c, z = (row + (rng() - 0.5) * 0.4) * dy, cl = { row, col, x, z, edge: cliffK > 0.5 ? Math.min(1 - Math.abs(x) / (R * asp * (1 + 0.1 * vnoise(z + ph, 35))), 1 - Math.abs(z) / R) : inFoot(x, z, R, asp, ph, 0.18), r: rng() };   /* a cliff stands on a strip with a straight front */ cells.set(row + ',' + col, cl); list.push(cl); }
  const near = (cl, k = 2) => { const o = []; for (let dr = -k; dr <= k; dr++) for (let dc = -k; dc <= k; dc++) { const nb = (dr || dc) && cells.get((cl.row + dr) + ',' + (cl.col + dc)); if (nb) o.push(nb); } return o; };
  const clip = (poly, px, pz, nx, nz) => { const o = [], dd = (p) => (p[0] - px) * nx + (p[1] - pz) * nz; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], da = dd(a), db = dd(b); if (da <= 0) o.push(a); if ((da < 0) !== (db < 0)) { const t = da / (da - db); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return o; };
  const live = list.filter((cl) => cl.edge >= 0);
  for (const cl of live) {
    let poly = Array.from({ length: 6 }, (_, i) => [cl.x + Math.cos(i / 6 * TAU) * c * 1.3, cl.z + Math.sin(i / 6 * TAU) * c * 1.3]);
    for (const nb of near(cl)) { const dx = nb.x - cl.x, dz = nb.z - cl.z, l = Math.hypot(dx, dz); if (l < c * 2.2) poly = clip(poly, (cl.x + nb.x) / 2, (cl.z + nb.z) / 2, dx / l, dz / l); }
    poly = poly.filter((p, i) => Math.hypot(p[0] - poly[(i + 1) % poly.length][0], p[1] - poly[(i + 1) % poly.length][1]) > c * 0.07);   /* merge the slivers: five, six or seven sides */
    cl.ring = poly.map((p) => { const dx = p[0] - cl.x, dz = p[1] - cl.z, l = Math.max(1e-4, Math.hypot(dx, dz)); return [p[0] - dx / l * gap, p[1] - dz / l * gap]; });
    cl.rad = cl.ring.reduce((a, p) => a + Math.hypot(p[0] - cl.x, p[1] - cl.z), 0) / Math.max(1, cl.ring.length);
    const side = ((cl.x / (R * asp)) * hd[0] + (cl.z / R) * hd[1] + 1) / 2, hN = 0.5 + 0.5 * vnoise(cl.x * 0.35 + ph, Math.floor(cl.z * 0.35) + 3);
    const hill = (1 - P.taper * (1 - side)) * (0.28 + 0.72 * smooth01(cl.edge * 2.4));
    // round 3b: `cliff` stands the columns in a wall, all near full height (the skyline wanders by whole joints), falling off only at its two ends; the front row (+z, toward the talus) has lost segments to the scree
    const endF = smooth01((1 - Math.abs(cl.x) / (R * asp * (1 + 0.12 * vnoise(cl.z * 0.5 + ph, 31)))) * 3.2), front = clamp((cl.z / R + 1) / 2, 0, 1);
    const wall = (0.8 + 0.2 * (0.5 + 0.5 * vnoise(cl.x * 0.45 + ph, 33))) * (0.3 + 0.7 * endF), h0 = H * clamp(hill * (1 - cliffK) + wall * cliffK + P.bedVar * 0.3 * (1 - cliffK * 0.6) * (hN - 0.5) * 2 + 0.04 * (cl.r - 0.5), 0.03, 1.1);
    cl.segL = c * (1.0 + 0.2 * hash(cl.row * 31 + 7, cl.col + 9));   /* one flow cools to one joint spacing: the tops line up in terraces */ cl.nSeg = Math.max(1, Math.round(h0 / cl.segL));
    if (cliffK > 0.5 && front > 0.72 && cl.r < 0.5) cl.nSeg = Math.max(1, cl.nSeg - 1 - Math.floor(cl.r * 7) % 3);   /* the front row: segments fallen into the talus */
    cl.h = cl.nSeg * cl.segL;
    if (cl.r < 0.22) { cl.h -= cl.segL * (0.25 + 0.5 * cl.r / 0.22); cl.broken = true; } else cl.broken = cl.r > 0.8;   /* snapped short, or broken off at a slant */
  }
  let top = { y: -1e9 }, n = 0;
  for (const cl of live) {
    if (!cl.ring || cl.ring.length < 3) continue;
    const { x, z, ring, h, segL, rad } = cl, bh = cliffK > 0.5 ? 0.12 + 0.36 * hash(n++ + 17, Math.floor(seed * 13)) : hash(n++ + 17, Math.floor(seed * 13)) * 0.98 + 0.01, nbs = near(cl, 1).filter((nb) => nb.edge >= 0 && nb.h != null), hide = nbs.length >= 5 ? Math.min(...nbs.map((nb) => nb.h)) - c * 0.15 : 0;
    // the hidden core (below every neighbour's top): one plain prism; then the visible segments, a hair narrower in turn, each its own bed so its joint is a real crease
    const s0 = Math.max(0, Math.min(cl.nSeg - 1, Math.floor(hide / segL))); if (s0 > 0) bed(ring, -H * 0.15, s0 * segL, 0, 0, null, false, bh, 0, { bevelK: 0.1 });
    for (let s = s0; s * segL < h - 1e-4; s++) {
      const y0 = s === 0 ? -H * 0.15 : s * segL, last = (s + 1) * segL >= h - 1e-4, y1 = last ? h : (s + 1) * segL, k = 1 - 0.03 * ((s * 7 + n) % 3);
      let rs = ring.map((p) => [x + (p[0] - x) * k, z + (p[1] - z) * k]);
      if (!last) { bed(rs, y0, y1, 0, 0, null, false, bh, 0, { bevelK: 0.3 }); continue; }
      // the top: cupped (a socket), domed (a ball) or broken off at a slant with a chipped corner; its rim worn round
      const tr = hash(n + 5, Math.floor(seed * 7)), slant = Math.min(cl.broken ? 0.25 + 0.35 * tr : P.tilt * 0.6, 0.6 * (y1 - y0) / Math.max(rad, 1e-3)), az = tr * TAU * 3, dX = Math.cos(az) * slant, dZ = Math.sin(az) * slant;
      if (cl.broken) { const ci = Math.floor(tr * 97) % rs.length; rs = rs.map((p, i) => (i === ci ? [x + (p[0] - x) * 0.55, z + (p[1] - z) * 0.55] : p)); }
      const dome = cl.broken ? 0 : (tr < 0.55 ? -1 : 1) * c * (0.04 + 0.05 * hash(n + 9, 3));
      const shear = ([px, py, pz]) => [px, py + clamp((py - y0) / (y1 - y0), 0, 1) * (dX * (px - x) + dZ * (pz - z)), pz];   /* the slant tips the top only: the joint below stays level */
      bed(rs, y0, y1, 0, 0, shear, false, bh, 0, { bevelK: cl.broken ? 0.7 : cliffK > 0.5 ? 0.7 : 1.8, dome });
    }
    if (h - sink > top.y) top = { y: h - sink, p: [x, h - sink, z] };
    out.ledges.push({ p: [x, h - sink, z], n: [0, 1, 0], scale: rad, rank: cl.r });
    if (cl.edge < 0.15) { out.rim.push({ p: [x, h - sink, z], n: v3.norm([x, 0, z]), scale: rad, rank: cl.r }); out.cracks.push({ p: [x * 1.05, 0.02 - sink * 0.2, z * 1.05], n: [0, 1, 0], scale: rad, rank: cl.r }); out.faces.push({ p: [x, h * 0.5 - sink, z], n: v3.norm([x, 0, z]), scale: h * 0.4, rank: cl.r }); }
  }
  // THE TALUS (3b, cliff): a scree slope heaped against the wall's foot at its angle of rest (about 34 degrees), `talus` of the cliff high, lumpy with blocks, highest mid-wall and gone at
  // the ends; it starts under the front row so no seam shows. A grid of the slope (its own bed hash: the stone's mixed tones), the fallen segments and chunks lie on it
  const TL = cliffK > 0.5 ? (P.talus ?? 0.3) * H : 0, frontZ = () => R, talusH = (x) => TL * (0.55 + 0.45 * (0.5 + 0.5 * vnoise(x * 0.3 + ph, 41))) * smooth01((1 - Math.abs(x) / (R * asp)) * 2.5);
  const talusY = (x, d) => { const t = talusH(x), D = t * 1.48 + 1e-3; return d < 0 ? t : t * Math.pow(Math.max(0, 1 - d / D), 1.15); };
  if (TL > 0.05) {
    const st = Math.max(c * 0.42, 0.12) / Math.min(1, q * 1.4), nxT = Math.ceil(2 * R * asp / st), D0 = TL * 1.48, nd = Math.max(4, Math.ceil((D0 + c) / st)), base = pos.length / 3, bhT = hash(77, Math.floor(seed * 13)) * 0.98 + 0.01;
    for (let jd = 0; jd <= nd; jd++) for (let ix = 0; ix <= nxT; ix++) {
      const x = -R * asp + ix * (2 * R * asp / nxT), d = -c * 0.8 + jd * (D0 + c * 0.8) / nd, z = frontZ(x) + d, lump = (c * 0.3 * noise3(x * 1.1 / c, 0.5, z * 1.1 / c, 43) + c * 0.12 * noise3(x * 3.3 / c, 2.5, z * 3.3 / c, 44)) * smooth01(jd / 2);
      pos.push(x, Math.max(0, talusY(x, d) + lump) - sink, z); bedA.push(0.05 + 0.3 * (0.4 * bhT + 0.6 * hash(ix * 13 + jd, Math.floor(seed * 7))), 0.5);   /* scree: the stone's darker tones, lumpy with blocks */
    }
    for (let jd = 0; jd < nd; jd++) for (let ix = 0; ix < nxT; ix++) { const v00 = base + jd * (nxT + 1) + ix, v10 = v00 + 1, v01 = v00 + nxT + 1, v11 = v01 + 1; idx.push(v00, v01, v10, v10, v01, v11); }
  }
  // fallen segments at the foot, lying on their sides or propped on each other at a tilt, mostly below the high side (a cliff: over its talus); and broken pieces (short chunks) among them
  for (let i = 0; i < P.rubble; i++) {
    let a = hi + (rng() - 0.5) * 2.6 + (rng() < 0.3 ? Math.PI : 0), d = R * (0.95 + 0.45 * rng()), bx = Math.cos(a) * d * asp, bz = Math.sin(a) * d, by = 0; const sides = rng() < 0.6 ? 6 : 5, rad = c * 0.5 * (0.85 + 0.15 * rng()), chunk = rng() < 0.45, L = c * (chunk ? 0.3 + 0.4 * rng() : 0.9 + 1.2 * rng()), ring = [], yaw = rng() * TAU, roll = rng() * TAU, prop = rng() < 0.3 ? 0.25 + 0.3 * rng() : 0;
    if (TL > 0.05) { bx = (a / TAU % 1 + 1) % 1 * 1.8 * R * asp - 0.9 * R * asp; const dd = Math.pow(d / R - 0.95, 0.7) / 0.6 * TL * 1.6; bz = frontZ(bx) + dd; by = Math.max(0, talusY(bx, dd) - rad * 0.4); }
    for (let k = 0; k < sides; k++) { const t = roll + (k + (rng() - 0.5) * 0.3) / sides * TAU; ring.push([Math.cos(t) * rad, Math.sin(t) * rad]); }
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(prop), sp = Math.sin(prop), xf = ([x, y, z]) => { const lx = x, ly0 = z + rad * 0.85, lz0 = L / 2 - y, ly = ly0 * cp + (lz0 + L / 2) * sp, lz = lz0 * cp - ly0 * sp; return [bx + lx * cy + lz * sy, ly + by + sink - rad * 0.12, bz + lz * cy - lx * sy]; };
    bed(ring, 0, L, chunk ? (rng() - 0.5) * 0.6 : 0, chunk ? (rng() - 0.5) * 0.6 : 0, xf, true, hash(i + 90, Math.floor(seed * 13)) * 0.98 + 0.01, 0, { bevelK: 0.5 });
  }
  out.top = { p: top.p ?? [0, H - sink, 0], radius: c };
  return { position: new Float32Array(pos), bed: new Float32Array(bedA), index: new Uint32Array(idx), height: Math.max(0.1, top.y), radius: R * asp, ...out };
}

/*
 * the badlands' height field (memoised per shape and seed: the three tiers and every variant of one seed share it). A clay ridge (its spine wandering, its flanks concave, steep above and
 * easing into a fan) cut by `rills` V gullies down each flank (they meander downhill, branch near the crest, deepest mid-slope), then RAIN:
 * at build) runs droplets over it, `erode` many, which cut the fine rills between the gullies and wash clay to the foot; then the spurs are sharpened into knife ridges (the crest of each
 * raised against its blur). -> { hf, flow, nx, nz, X, Z, sx, sz }
 */
const BADLANDS = new Map();
function badlandsField(P, seed) {
  const key = [seed, P.height, P.radius, P.aspect, P.rills, P.rillDepth, P.erode, P.ragged, P.taper].join('|'); if (BADLANDS.has(key)) return BADLANDS.get(key);
  const R = P.radius, asp = P.aspect, H = P.height, X = R * asp * 1.3, Z = R * 1.5, nx = 176, nz = Math.max(48, Math.round(176 * Z / X)), sx = 2 * X / (nx - 1), sz = 2 * Z / (nz - 1);
  const rng = mulberry(hashSeed('badlands', seed)), ph = rng() * 40, hf = new Float32Array(nx * nz), gN = Math.max(2, P.rills || 12), spacing = 2 * R * asp / gN, depth = Math.min((P.rillDepth ?? 0.4) * H * 0.7, (P.rillDepth ?? 0.4) * spacing * 1.5), prof = 1.15 + 0.5 * (1 - (P.taper ?? 0.85));
  // round 3b: the crest rises to peaks and drops to saddles; the gullies cut at full depth from just under the crest (which they serrate) to the foot, and their cross-profile is cusped (pow < 1), so the land between two gullies is a knife ridge, not a rounded rib; each gully mouth spills a FAN of washed clay out past the foot 3b: the rain runs over the ridge's envelope FIRST (its fine rills and washed foot), then the gullies are cut into it, so their Vs and the knife spurs stay crisp
  const cut = new Float32Array(nx * nz), fan = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = -X + i * sx, z = -Z + j * sz, spine = R * 0.22 * vnoise(x / (R * asp) * 1.7 + ph, 5), zz = z - spine;
    const L0 = R * asp * 0.5, ax = Math.max(0, Math.abs(x) - L0) / (R * asp * (1 + 0.1 * vnoise(z * 0.3 + ph, 9)) - L0), e = Math.hypot(ax, zz / (R * (1 + P.ragged * 0.8 * vnoise(x * 0.25 + ph, 7)))), t = clamp(1 - e, 0, 1);
    hf[j * nx + i] = H * Math.pow(t, prof) * (0.7 + 0.3 * vnoise(x * 0.14 + ph, 19));   /* the crest rises to peaks and drops to saddles along the ridge */
    const mid = smooth01((e - 0.03) / 0.22) * (1 - smooth01((e - 0.78) / 0.22)), side = zz < 0 ? 0.5 : 0;   /* the divide stays whole: each gully heads just under it */
    const u = x / spacing + 0.55 * vnoise(x / spacing * 0.45 + ph, 17 + (zz < 0 ? 1 : 0)) + side + 0.45 * vnoise(zz * 0.35 + ph, 11) * Math.abs(zz) / R, tri = Math.abs((((u % 1) + 1) % 1) - 0.5) * 2;
    const u2 = u * 2 + 0.3 * vnoise(zz * 0.6 + ph, 13), tri2 = Math.abs((((u2 % 1) + 1) % 1) - 0.5) * 2;
    cut[j * nx + i] = depth * mid * Math.pow(1 - tri, 0.85) + depth * 0.35 * mid * Math.pow(1 - tri2, 0.85) * smooth01((0.45 - e) / 0.25);   /* a gully as deep as about its own width (the face's mass stays); the branching heads only high up */
    const foot = smooth01((e - 0.7) / 0.2) * (1 - smooth01((e - 1.0) / 0.4));
    fan[j * nx + i] = H * 0.028 * (0.4 + (P.erode ?? 0.6)) * foot * (0.35 + 0.65 * Math.max(0, 1 - tri * clamp(1.1 - (e - 0.8), 0.45, 1.1)));   /* the fans at the gully mouths, low and spreading till they run together into an apron */
  }
  const { flow } = erode(hf, nx, nz, { drops: Math.round(nx * nz * 0.8 * (P.erode ?? 0.6)), steps: 50, inertia: 0.55, capacity: 3, erode: 0.25, deposit: 0.05, evaporate: 0.02, radius: 3, seed: (Math.abs(Math.round(seed * 31)) % 99990) + 7 });
  // the droplets leave a grain a cell across: one 3 x 3 smoothing keeps their rills and drops the grain
  { const b = hf.slice(); for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { let s = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) s += b[(j + dj) * nx + i + di]; hf[j * nx + i] = b[j * nx + i] * 0.65 + s / 9 * 0.35; } }
  for (let a = 0; a < nx * nz; a++) hf[a] = hf[a] - Math.min(Math.max(hf[a], 0) * 0.88, cut[a]) + fan[a];
  // knife ridges: each crest raised against its own 3 x 3 blur (the gullies keep their floors), never more than a few hands (3b: twice, stronger)
  for (let pass = 0; pass < 2; pass++) { const b = hf.slice(); for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { let s = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) s += hf[(j + dj) * nx + i + di]; const a = j * nx + i, d = b[a] - s / 9; if (d > 0) b[a] += Math.min(d * 0.9, H * 0.012); } hf.set(b); }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * nx + i; hf[a] = Math.max(0, hf[a]) * smooth01(Math.min(i, nx - 1 - i, j, nz - 1 - j) / 5); }
  const out = { hf, flow, nx, nz, X, Z, sx, sz }; BADLANDS.set(key, out); if (BADLANDS.size > 12) BADLANDS.delete(BADLANDS.keys().next().value); return out;
}
/** the badlands form: CALANCHI (the crete senesi, Tuscany): the eroded clay field as a mesh, every q-th cell (hero all, low 2nd, far 5th), cells that are bare ground left out.
 *  aBed: the colour by soft clay bands (x), 0.5 in y (the strata material's relief). Sockets: ledges on the spurs (where shrubs hold on), cracks where the gullies open onto the fan. */
export function buildBadlands(P, seed, q = 1) {
  const F = badlandsField(P, seed), { hf, flow, nx, nz, X, Z, sx, sz } = F, st = q >= 0.7 ? 1 : q >= 0.3 ? 2 : 5, sink = P.sink * P.height, rng = mulberry(hashSeed('badlands-sockets', seed));
  const pos = [], bedA = [], idx = [], out = { rim: [], ledges: [], faces: [], cracks: [] }, ci = [], cj = [], band = Math.max(0.2, (P.strata ?? 0.6) * 2.5);
  for (let i = 0; i < nx; i += st) ci.push(i); if (ci[ci.length - 1] !== nx - 1) ci.push(nx - 1);
  for (let j = 0; j < nz; j += st) cj.push(j); if (cj[cj.length - 1] !== nz - 1) cj.push(nz - 1);
  const W = ci.length, Hn = cj.length, vid = new Int32Array(W * Hn).fill(-1);
  const need = (a, b) => hf[cj[b] * nx + ci[a]] > 0.06;   /* the washed clay thinner than a hand is the ground's */
  for (let b = 0; b < Hn; b++) for (let a = 0; a < W; a++) {
    let any = false; for (let db = -1; db <= 1 && !any; db++) for (let da = -1; da <= 1 && !any; da++) { const a2 = a + da, b2 = b + db; if (a2 >= 0 && b2 >= 0 && a2 < W && b2 < Hn && need(a2, b2)) any = true; }
    if (!any) continue;
    const i = ci[a], j = cj[b], x = -X + i * sx, z = -Z + j * sz, y = hf[j * nx + i], fl = flow[j * nx + i];
    const bh = clamp(0.32 + 0.3 * hash(Math.floor((y + 0.6 * vnoise(x * 0.15, 3)) / band), Math.floor(seed * 13)) - 0.12 * fl, 0.02, 0.99);
    vid[b * W + a] = pos.length / 3; pos.push(x, y - sink, z); bedA.push(bh, 0.5);
  }
  for (let b = 0; b < Hn - 1; b++) for (let a = 0; a < W - 1; a++) {
    const v00 = vid[b * W + a], v10 = vid[b * W + a + 1], v01 = vid[(b + 1) * W + a], v11 = vid[(b + 1) * W + a + 1];
    if (v00 < 0 || v10 < 0 || v01 < 0 || v11 < 0 || !(need(a, b) || need(a + 1, b) || need(a, b + 1) || need(a + 1, b + 1))) continue;
    idx.push(v00, v01, v10, v10, v01, v11);
  }
  let top = { y: -1, p: [0, 0, 0] };
  for (let k = 0; k < 900; k++) {
    const i = 1 + Math.floor(rng() * (nx - 2)), j = 1 + Math.floor(rng() * (nz - 2)), a = j * nx + i, y = hf[a], x = -X + i * sx, z = -Z + j * sz; if (y < 0.05) continue;
    const m = (hf[a - 1] + hf[a + 1] + hf[a - nx] + hf[a + nx]) / 4, gx = (hf[a + 1] - hf[a - 1]) / (2 * sx), gz = (hf[a + nx] - hf[a - nx]) / (2 * sz), nn = v3.norm([-gx, 1, -gz]);
    if (y > top.y) top = { y, p: [x, y - sink, z] };
    if (y > m + 0.02 * P.height / 10 && y > P.height * 0.12 && out.ledges.length < 80) out.ledges.push({ p: [x, y - sink, z], n: nn, scale: sx * 3, rank: rng() });
    else if (flow[a] > 0.55 && y < P.height * 0.25 && out.cracks.length < 60) out.cracks.push({ p: [x, y - sink, z], n: [0, 1, 0], scale: sx * 2, rank: rng() });
    else if (out.faces.length < 80) out.faces.push({ p: [x, y - sink, z], n: nn, scale: sx * 3, rank: rng() });
    if (y > P.height * 0.8 && out.rim.length < 40) out.rim.push({ p: [x, y - sink, z], n: nn, scale: sx * 3, rank: rng() });
  }
  out.top = { p: top.p, radius: P.radius * 0.3 };
  return { position: new Float32Array(pos), bed: new Float32Array(bedA), index: new Uint32Array(idx), height: Math.max(0.1, top.y - sink), radius: P.radius * P.aspect, ...out };
}

/** the world's wet field where a page has one (sdk/src/recipes/attributes.js FIELD_ATTRS: the sea's swash and the rain): wet stone is darker and glossier */
function wetten(TSL, mat, S, W, env) {
  const wet = env?.attrs?.field ? env.attrs.field('wet', W.p) : null; if (!wet) return;
  const WS = wetSurface(TSL, { color: S.color, roughness: mat.roughnessNode ?? TSL.float(0.9), wetness: wet.clamp(0, 1).mul(env.attrs.fieldLevel ? TSL.float(1).sub(TSL.smoothstep(env.attrs.fieldLevel.add(0.3), env.attrs.fieldLevel.add(1.2), TSL.positionWorld.y)) : TSL.float(1)) }); mat.colorNode = WS.color; mat.roughnessNode = WS.roughness;   /* the one wet surface in place of x0.55 / 0.28; wet only in the splash band, fading from 0.3 to 1.2 m over the sea's level (the field says wet over the whole rock where it stands in water) */
}

/*
 * granite, gritstone, basalt and limestone.
 * painted joints, grikes, bedding lines, solution-pit dots and lichen patches on;
 * [the detail id, its role]. Sandstone and clay stay the strata stack.
 */
export const STONE_STACKS = { granite: ['detail:rough-stone', 'stone:granite'], gritstone: ['detail:rough-stone', 'stone:gritstone'], basalt: ['detail:rough-stone', 'stone:basalt'], limestone: ['detail:rough-stone', 'stone:limestone'], clay: ['detail:rough-stone', 'stone:clay'] };
/** a stone's lichen and moss by kind: rosettes per unit of the `lichen` knob, their yellow share (Xanthoria on sunny tops, more on dark volcanic and coastal rock), the rosettes' own grey
 *  (pale on dark stone, a little warmer on gritstone), and how far the faces lean up before moss takes them */
const LICHEN = { granite: { share: 1.0, yellow: 0.15, grey: [0.42, 0.43, 0.37] }, gritstone: { share: 0.8, yellow: 0.08, grey: [0.3, 0.31, 0.26] }, basalt: { share: 0.8, yellow: 0.22, grey: [0.27, 0.28, 0.25] }, limestone: { share: 1.1, yellow: 0.1, grey: [0.42, 0.42, 0.38] }, clay: { share: 0, yellow: 0, grey: [0.4, 0.4, 0.36] } };
/*
 * THE PHOTO, TRIPLANAR (round 3b): the set's two textures on the three planes of the rock's own metres, each plane shifted so the three never
 * line up. -> { l (its light and dark about its mean, 1 until it has loaded), s (x, y, z: each plane's slope in that plane's axes), h (0..1, 0.5 until loaded), k (its weight: photoMix once in) }
 */
function photoTri(THREE, TSL, P, U, p, w) {
  const { texture, float, vec2, vec3, dot, mix, clamp: tc } = TSL, id = photoOf(P); if (!id) return null;
  const S = lazyPbr(THREE, TSL, id, { mean: ROCK_PHOTOS[id].mean }), sc = float(1 / Math.max(0.2, P.photoScale || ROCK_PHOTOS[id].size)), k = U.photoMix.mul(S.ready).toVar();
  const uX = p.zy.mul(sc), uY = p.xz.mul(sc).add(vec2(0.31, 0.17)), uZ = p.xy.mul(sc).add(vec2(0.57, 0.43));
  const nX = texture(S.n, uX), nY = texture(S.n, uY), nZ = texture(S.n, uZ), c = texture(S.c, uX).rgb.mul(w.x).add(texture(S.c, uY).rgb.mul(w.y)).add(texture(S.c, uZ).rgb.mul(w.z));
  const l = mix(float(1), tc(dot(c, vec3(0.2126, 0.7152, 0.0722)).div(S.meanL), 0.3, 2.2), k), h = mix(float(0.5), nX.b.mul(w.x).add(nY.b.mul(w.y)).add(nZ.b.mul(w.z)), S.ready).toVar();
  const sl = (n) => n.rg.mul(2).sub(1).mul(k);
  return { id, set: S, l, h, k, sX: sl(nX), sY: sl(nY), sZ: sl(nZ), wX: nX.rg.sub(0.5).mul(S.ready), wY: nY.rg.sub(0.5).mul(S.ready), wZ: nZ.rg.sub(0.5).mul(S.ready) };
}
/*
 * THE STONE UP CLOSE: split facets, knobbles, flakes, pits and hairline cracks, as height, cavity and normal, mip-safe) laid
 * TRIPLANAR in the rock's own metres (`grain`), its normal blended into the geometry's (a UDN blend), so the surface is depth that the light finds, not paint. Colour: the bed's own stone
 * (its hash between the four colours), each facet its tone, the hollows darker by the tile's cavity and the geometry's crevices (aBed.y near 0: under a bed, a split, a grike's foot).
 * Wall moss (decals.js decalsOf, its moss rule: in the crevices, on up faces and low, with neglect = `moss`) on the face's own plane; lichen ROSETTES (decals.js rosettesOf: thick on up faces
 * and the weather side, sparse in the damp foot) triplanar, `lichen` many. No noise patches anywhere: what is not a rosette, a moss cushion or the rock's own depth is the stone.
 */
function rockMaterialDetail(THREE, TSL, P, U, env) {
  const { attribute, float, vec2, vec3, vec4, mix, smoothstep, max, abs, pow, normalize, texture, positionLocal, normalLocal, modelWorldMatrix, modelNormalMatrix, cameraViewMatrix, select, uniform } = TSL, W = projectKit(TSL).world();
  const { t1, t2, tile } = tileTextures(THREE, 'rough-stone'), LK = LICHEN[P.stone] ?? LICHEN.granite;
  Object.assign(U, { grain: uniform(P.grain ?? 1), lichenK: uniform((P.lichen ?? 0.3) * LK.share), yellow: uniform(LK.yellow), exposure: uniform(0.7), wetK: uniform(0.2), lift: uniform(P.form === 'pavement' ? 0.3 : 0), relief: U.relief, photoMix: uniform(P.photoMix ?? 0.75), roughK: uniform(P.rough ?? 0.86) });
  U.setLichen = (v) => { U.lichenK.value = v * LK.share; };
  const abed = attribute('aBed', 'vec2'), bh = abed.x, bv = abed.y, soil = float(bh.lessThan(0)).toVar(), hv2 = max(bh, 0);
  const pick = mix(mix(vec3(U.dark), vec3(U.mid), smoothstep(0.15, 0.45, hv2)), mix(vec3(U.light), vec3(U.acc), smoothstep(0.72, 0.9, hv2)), smoothstep(0.45, 0.62, hv2));
  // the tile, three ways: each plane's sample weighted by how squarely the face looks along its axis
  const p = positionLocal.toVar(), nG = normalize(normalLocal).toVar(), w4 = pow(abs(nG), vec3(4)), w = w4.div(w4.x.add(w4.y).add(w4.z)).toVar();
  const ts = float(1 / tile.tileW).div(U.grain), uX = p.zy.mul(ts), uY = p.xz.mul(ts), uZ = p.xy.mul(ts);
  const aX = texture(t1, uX), aY = texture(t1, uY), aZ = texture(t1, uZ), bX = texture(t2, uX), bY = texture(t2, uY), bZ = texture(t2, uZ);
  const s1 = aX.mul(w.x).add(aY.mul(w.y)).add(aZ.mul(w.z)).toVar(), ledgeT = bX.z.mul(w.x).add(bY.z.mul(w.y)).add(bZ.z.mul(w.z));
  const hgt = s1.x, tone = s1.z, cav = s1.w;
  // round 3b: the photo set over it (its light and dark, relief and height);
  const PH = photoTri(THREE, TSL, P, U, p, w), pk = PH ? PH.k : float(0), back = float(1).sub(pk.mul(0.5)), ph = PH ? PH.h : float(0.5);
  // the normal: each plane's tile normal turned into the rock's frame (x along u, y along v), and the photo's, summed onto the geometry's
  const tn = (b) => b.xy.mul(2).sub(1).mul(U.relief.min(1.6)).mul(back);
  const tX = PH ? tn(bX).add(PH.sX) : tn(bX), tY = PH ? tn(bY).add(PH.sY) : tn(bY), tZ = PH ? tn(bZ).add(PH.sZ) : tn(bZ), nT = normalize(nG.add(vec3(0, tX.y, tX.x).mul(w.x)).add(vec3(tY.x, 0, tY.y).mul(w.y)).add(vec3(tZ.x, tZ.y, 0).mul(w.z))).toVar();
  const crevice = float(1).sub(smoothstep(0.0, 0.14, bv)).mul(float(1).sub(soil)).toVar();
  const photoL = PH ? PH.l.mul(mix(float(1), float(0.82).add(ph.mul(0.36)), pk)) : float(1);
  const stoneC = mix(pick.mul(mix(float(1), float(0.78).add(tone.mul(0.44)), back)).mul(float(0.88).add(hgt.mul(0.18))).mul(photoL), vec3(0.16, 0.115, 0.07), soil);
  const Nw = normalize(modelWorldMatrix.mul(vec4(nT, 0)).xyz).toVar(), up = smoothstep(0.35, 0.85, Nw.y), above = p.y.add(U.lift);
  // wall moss: the face's own plane (the axis it looks along most), crevices and grikes as the wall's gaps, up faces as its ledges; nothing else of decalsOf (its crust, lichen, soot and stains need age, held at 0 here)
  const uvM = select(w.x.greaterThan(max(w.y, w.z)), p.zy, select(w.y.greaterThan(w.z), p.xz, p.xy)), seed = vec2(((P.seed ?? 1) * 0.618) % 1 * 37, 3.1);
  const c3 = (u) => { const v = vec3(u); return [v.x, v.y, v.z]; };
  const D = decalsOf(TSL, { color: stoneC, mask: float(1).sub(max(crevice.mul(0.85), soil)), cav, ledge: max(ledgeT, up.mul(0.8)).max(crevice.mul(0.6)), spots: float(0), uvM, above, top: float(1e3),
    U: { age: float(0), wet: U.wetK, care: float(1).sub(U.moss), exposure: U.exposure, seed }, P: { moss: c3(U.mossA), mossLit: c3(U.mossB), crustShare: 0, lichenShare: 0 } });
  // lichen rosettes, triplanar (sharper weights, so a seam shows few doubled rosettes)
  const Ur = { age: float(0.85), wet: U.wetK, exposure: U.exposure, seed, weather: uniform(new THREE.Vector3(...WEATHER).normalize()) }, rMask = float(1).sub(max(crevice, soil)).mul(mix(float(1), smoothstep(0.25, 0.55, ph), pk));   /* the crust holds on the raised grain, not in the pits */
  const colony = smoothstep(0.0, 0.5, TSL.mx_noise_float(p.mul(0.55).add(vec3(seed, 1.7)))).mul(1.9);   /* lichen grows in colonies: the rosettes cluster, the stone between stays bare */
  // round 3b: the crust is one colour to its edge (no paler rim), a little bigger so neighbours run together, and its outline warped by the photo's own relief (each plane by its own tap: free), so the edge follows the grain in ragged bays instead of the even lobes of a flower
  const rP = { rosetteShare: U.lichenK.mul(colony), rosetteYellowShare: U.yellow, rosetteSize: 0.95, rosette: LK.grey, rosetteRim: LK.grey.map((v) => v * 1.03) };
  const ro = (uv) => rosettesOf(TSL, { uvM: uv, U: Ur, P: rP, mask: rMask, above, top: float(1e3), Nw, wet: U.wetK });
  const warp = (uv, d) => (PH ? uv.add(d.mul(0.045)) : uv.add(vec2(TSL.mx_noise_float(uv.mul(31)), TSL.mx_noise_float(uv.mul(31).add(5.2))).mul(0.012)));
  const RX = ro(warp(p.zy, PH?.wX)), RY = ro(warp(p.xz, PH?.wY)), RZ = ro(warp(p.xy, PH?.wZ)), w8 = w.mul(w), wr = w8.div(w8.x.add(w8.y).add(w8.z)).toVar();
  const cX = RX.cov.mul(wr.x), cY = RY.cov.mul(wr.y), cZ = RZ.cov.mul(wr.z), rCov = cX.add(cY).add(cZ).toVar(), rCol = RX.color.mul(cX).add(RY.color.mul(cY)).add(RZ.color.mul(cZ)).div(max(rCov, 1e-4));
  const col = mix(D.color, mix(rCol, D.color, 0.45), rCov.mul(float(1).sub(D.moss)).clamp(0, 0.95));   /* a rosette is a crust on the stone, a little of the stone shows through */
  // the hollows: the tile's cavity, the geometry's crevices (a grike's foot, under a bed, a split), soil at the foot
  const occ = mix(float(0.6), float(1), cav).mul(mix(float(1), float(0.5), crevice));
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.9, metalness: 0 }); mat.name = 'gap-rock-' + (P.stone ?? 'stone');
  mat.colorNode = col.mul(occ); mat.roughnessNode = D.rough.sub(0.92).add(U.roughK).add(float(0.5).sub(ph).mul(0.14).mul(pk)).clamp(0.3, 1);   /* the stone's own (fitted), rougher in the photo's pits; moss and wet as decalsOf has them */
  const nV = normalize(mix(nT, nG, D.moss.mul(0.5)));
  mat.normalNode = normalize(cameraViewMatrix.mul(vec4(modelNormalMatrix.mul(nV), 0)).xyz);
  mat.userData.detail = { uniforms: U, tile: 'rough-stone', photo: PH?.id ?? null, uses: ['detail:rough-stone', 'detail:lichen-rosettes', 'detail:decals', ...(PH ? ['photo:' + PH.id] : [])] };
  if (PH) mat.userData.photo = PH.set;
  wetten(TSL, mat, { color: mat.colorNode }, W, env);
  return { material: mat, uniforms: U };
}

/*
 * the rock through the shading kit: the beds' own colours from the geometry, then the kit's rock stack: strata bands, cellular cracks
 * in two sizes, grit as bump, the ledges in relief, dust on the tops, moss low and on top. The same uniforms as the classic material, so setParams drives both.
 */
function rockMaterialKit(THREE, TSL, P, U, env) {
  const { attribute, float, vec3, mix, smoothstep, max, fract } = TSL, W = projectKit(TSL).world();
  const abed = attribute('aBed', 'vec2'), bh = abed.x, bv = abed.y, soilM = float(bh.lessThan(0)), hv2 = max(bh, 0), hv = fract(hv2.mul(7.31).add(0.37));
  const pick = mix(mix(vec3(U.dark), vec3(U.mid), smoothstep(0.15, 0.45, hv2)), mix(vec3(U.light), vec3(U.acc), smoothstep(0.72, 0.9, hv2)), smoothstep(0.45, 0.62, hv2));
  const bedColour = mix(pick, vec3(0.16, 0.115, 0.07), soilM), ledge = smoothstep(0.0, 0.3, bv).mul(float(1).sub(smoothstep(0.7, 1.0, bv))).mul(hv.mul(0.8).add(0.2));
  const mossWhere = max(max(smoothstep(0.45, 0.85, W.n.y).mul(0.85), float(1).sub(smoothstep(0.0, 1.1, W.p.y)).mul(0.9)), soilM.mul(0.8));
  const S = stackByRole({ THREE, TSL, shadingLayers: env?.shadingLayers }, 'stone:strata', STACKS.rock, { p: W.p, n: W.n, toView: W.toView, inputs: { bedColour, strataAxis: vec3(0, float(1).div(U.strata), 0), ledge, relief: U.relief, cracks: U.crack, dust: U.dustK, moss: U.moss, dustColour: vec3(U.dust), mossA: vec3(U.mossA), mossB: vec3(U.mossB), mossWhere } });
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.92, metalness: 0 }); mat.name = 'gap-rock-kit';
  mat.colorNode = S.color; mat.normalNode = S.normalView; mat.roughnessNode = mix(S.roughness, float(0.7), ledge.mul(0.4)); mat.userData.stack = S; if (S.output) mat.outputNode = S.output;
  // round 3b: the stone's photo set over the stack (sandstone: worn_rock_natural_01): its light and dark on the stack's colour, its relief added to the stack's normal (the difference it makes
  // to the geometry's, in view space), rougher in its pits
  U.photoMix = TSL.uniform(P.photoMix ?? 0.75);
  const { positionLocal, normalLocal, normalize, abs, pow, vec4, cameraViewMatrix, modelNormalMatrix } = TSL, p = positionLocal, nG = normalize(normalLocal), w4 = pow(abs(nG), vec3(4)), w = w4.div(w4.x.add(w4.y).add(w4.z)).toVar(), PH = photoTri(THREE, TSL, P, U, p, w);
  if (PH) {
    const toV = (n) => normalize(cameraViewMatrix.mul(vec4(modelNormalMatrix.mul(n), 0)).xyz), nP = normalize(nG.add(vec3(0, PH.sX.y, PH.sX.x).mul(w.x)).add(vec3(PH.sY.x, 0, PH.sY.y).mul(w.y)).add(vec3(PH.sZ.x, PH.sZ.y, 0).mul(w.z)));
    mat.colorNode = S.color.mul(PH.l); mat.normalNode = normalize(S.normalView.add(toV(nP).sub(toV(nG)))); mat.roughnessNode = mat.roughnessNode.add(float(0.5).sub(PH.h).mul(0.14).mul(PH.k)).clamp(0.3, 1); mat.userData.photo = PH.set;
  }
  wetten(TSL, mat, { color: mat.colorNode }, W, env);
  return { material: mat, uniforms: U, stack: S };
}

/** the strata material: beds by world height warped by noise, a colour per bed from its hash, hard beds in relief (a derivative bump), hairline cracks, dust on the tops. Lit by the scene.
 *  With the shading kit on (the default; ?shading=classic for this one) the kit's rock stack draws it instead. */
export function rockMaterial(THREE, TSL, P, env = null) {
  const { uniform, attribute, float, vec3, mix, smoothstep, clamp: tc, pow, abs, floor, fract, sin, dot, cross, normalize, positionWorld, normalGeometry, dFdx, dFdy, sign, mx_noise_float, transformNormalToView, normalWorldGeometry: normalWorld, max } = TSL;
  const col = (h) => new THREE.Color(h), U = { dark: uniform(col(P.colorDark)), mid: uniform(col(P.colorMid)), light: uniform(col(P.colorLight)), acc: uniform(col(P.colorAccent)), dust: uniform(col(P.colorDust)), strata: uniform(P.strata), relief: uniform(P.relief), crack: uniform(P.cracks), dustK: uniform(P.dust), moss: uniform(P.moss), mossA: uniform(col(P.colorMoss)), mossB: uniform(col(P.colorMoss2)) };
  if (STONE_STACKS[P.stone]) return rockMaterialDetail(THREE, TSL, P, U, env);
  if (shadingMode(env, 'rock') === 'kit') return rockMaterialKit(THREE, TSL, P, U, env);
  const n3 = (p) => mx_noise_float(p), h1 = (x) => fract(sin(x.mul(12.9898)).mul(43758.5453)), pw = positionWorld;
  const abed = attribute('aBed', 'vec2'), bh = abed.x, bv = abed.y, soilM = float(bh.lessThan(0)), hv2 = max(bh, 0), hv = fract(hv2.mul(7.31).add(0.37));
  const warp = n3(vec3(pw.x.mul(0.11), pw.y.mul(0.05), pw.z.mul(0.11))).mul(0.5).add(n3(vec3(pw.x.mul(0.4), pw.y.mul(0.2), pw.z.mul(0.4))).mul(0.12)), lam = fract(pw.y.mul(float(1).div(U.strata)).mul(7).add(warp.mul(2.5)).add(hv2.mul(9)));
  const ledge = smoothstep(0.0, 0.3, bv).mul(float(1).sub(smoothstep(0.7, 1.0, bv))), bedHard = hv.mul(0.8).add(0.2), laminae = smoothstep(0.0, 0.12, lam).mul(float(1).sub(smoothstep(0.88, 1.0, lam)));
  const crack = pow(float(1).sub(abs(n3(vec3(pw.x.mul(0.5), pw.y.mul(1.4), pw.z.mul(0.5))))), 14), grain = n3(pw.mul(3.1)).mul(0.5).add(n3(pw.mul(9.7)).mul(0.22));
  const hgt = ledge.mul(bedHard).mul(0.6).add(grain.mul(0.12)).mul(U.relief), N0 = normalize(normalWorld);
  const dpdx = dFdx(pw), dpdy = dFdy(pw), dhx = dFdx(hgt), dhy = dFdy(hgt), r1 = cross(dpdy, N0), r2 = cross(N0, dpdx), det = dot(dpdx, r1), grad = sign(det).mul(dhx.mul(r1).add(dhy.mul(r2))), Np = normalize(abs(det).mul(N0).sub(grad.mul(0.22)));
  const pick = mix(mix(vec3(U.dark), vec3(U.mid), smoothstep(0.15, 0.45, hv2)), mix(vec3(U.light), vec3(U.acc), smoothstep(0.72, 0.9, hv2)), smoothstep(0.45, 0.62, hv2));
  const body0 = pick.mul(float(0.72).add(ledge.mul(0.3))).mul(float(0.82).add(laminae.mul(0.18))).mul(float(0.85).add(grain.mul(0.35))).mul(float(1).sub(crack.mul(U.crack).mul(0.6))), body = mix(body0, vec3(0.16, 0.115, 0.07).mul(float(0.7).add(grain.mul(0.6))), soilM);
  const dustM = smoothstep(0.55, 0.9, Np.y.add(grain.mul(0.5).sub(0.1))).mul(U.dustK), dusty = mix(body, vec3(U.dust).mul(float(0.85).add(grain.mul(0.3))), dustM);
  const lowK = float(1).sub(smoothstep(0.0, 1.1, pw.y.add(grain.mul(0.5)))), topK = smoothstep(0.45, 0.85, Np.y.add(grain.mul(0.45).sub(0.12))), mossM = tc(U.moss.mul(topK.mul(0.85).add(lowK.mul(0.9))).mul(float(0.7).add(n3(pw.mul(0.9)).mul(0.5))), 0, 1), mossC = mix(vec3(U.mossA), vec3(U.mossB), smoothstep(0.1, 0.8, n3(pw.mul(1.7)).mul(0.5).add(0.5).add(topK.mul(0.2)))).mul(float(0.8).add(grain.mul(0.5))), albedo = mix(dusty, mossC, smoothstep(0.25, 0.6, max(mossM, soilM.mul(0.8))));
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.92, metalness: 0 });
  mat.colorNode = albedo; mat.normalNode = transformNormalToView(Np); mat.roughnessNode = mix(float(0.95), float(0.7), ledge.mul(0.4)); void tc; void max; void normalGeometry;
  return { material: mat, uniforms: U };
}

/** the form's geometry builder (each returns { position, bed, index, height, radius, rim, ledges, faces, top } and pavement and columns also cracks) */
export const BUILDERS = { strata: buildRock, boulders: buildBoulders, pavement: buildPavement, columns: buildBasalt, badlands: buildBadlands };
const rotYOf = (yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return (p) => [p[0] * c + p[2] * s, p[1], p[2] * c - p[0] * s]; };
const ease = (x) => { x = clamp(x, 0, 1); return 1 - Math.pow(1 - x, 3) * (1 + 1.4 * x); };
export function create(env, o = {}) {
  if (o.params?.form === 'stones' || o.params?.form === 'face') { const P0 = rock.validate(o.params), pls = o.placements?.length ? o.placements : [{ x: 0, y: 0, z: 0 }]; return P0.form === 'stones' ? createStones(env, P0, pls, o) : createFace(env, P0, pls, o); }
  const { THREE } = env, P = rock.validate(o.params ?? {}), placements = o.placements?.length ? o.placements : [{ x: 0, y: 0, z: 0 }], group = new THREE.Group(), nv = Math.min(3, placements.length);
  const { material, uniforms } = rockMaterial(THREE, env.TSL, P, env), geos = [], models = [];
  const build = BUILDERS[P.form] ?? buildRock, toGeo = (m) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(m.position, 3)); g.setAttribute('aBed', new THREE.BufferAttribute(m.bed, 2)); g.setIndex(new THREE.BufferAttribute(m.index, 1)); g.computeVertexNormals(); geos.push(g); return g; };
  const heroGeos = [], lowGeos = [], farGeos = [];   // the hero level is the source; the low level is the same rock (same seed) with fewer points and rings; the far level a coarse shell
  for (let i = 0; i < nv; i++) { const sd = (o.seed ?? 1) * 11 + i, m = build(P, sd, 1); heroGeos.push(toGeo(m)); lowGeos.push(toGeo(build(P, sd, 0.4))); farGeos.push(toGeo(build(P.form === 'strata' ? { ...P, rubble: Math.round(P.rubble * 0.3) } : P, sd, 0.15))); models.push(m); }
  const meshes = [], assign = placements.map((pl, i) => {
    const mi = hashSeed(String(pl.id ?? i), o.seed ?? 1) % nv, hero = new THREE.Mesh(heroGeos[mi], material), low = new THREE.Mesh(lowGeos[mi], material), far = new THREE.Mesh(farGeos[mi], material), lod = new THREE.LOD();
    for (const x of [hero, low, far]) { x.castShadow = x !== far; x.receiveShadow = true; x.name = 'gap-rock'; }
    lod.addLevel(hero, 0); lod.addLevel(low, P.lod * models[mi].radius * (pl.scale ?? 1)); lod.addLevel(far, Math.max(P.far, P.lod * 1.5) * models[mi].radius * (pl.scale ?? 1)); lod.position.set(pl.x ?? 0, pl.y ?? 0, pl.z ?? 0); lod.rotation.y = pl.yaw ?? 0; lod.scale.setScalar(pl.scale ?? 1); lod.name = 'gap-rock';
    hero.userData.growthId = 'rock-' + (pl.id ?? i); group.add(lod); meshes.push(hero); return { pl, i, mi, mesh: lod, hero, s0: pl.scale ?? 1 };
  });
  const state = { on: true, anim: false, t0: 0, dur: 1.6 };
  const sockets = (kind, opts = {}) => {
    const rng = mulberry(hashSeed('rock-sockets:' + kind, opts.seed ?? 1)), dens = opts.density ?? 1, out = [];
    for (const a of assign) { const m = models[a.mi], rot = rotYOf(a.pl.yaw ?? 0), at = [a.mesh.position.x, a.mesh.position.y, a.mesh.position.z], list = kind === 'top' ? [{ p: m.top.p, n: [0, 1, 0], scale: m.top.radius, rank: 0 }] : kind === 'rim' ? m.rim : kind === 'tips' ? m.ledges : kind === 'base' ? [{ p: [0, 0, 0], n: [0, 1, 0], scale: m.radius, rank: 0 }] : kind === 'cracks' ? (m.cracks ?? m.ledges) : m.faces;
      for (const s of list) { if (dens < 1 && rng() > dens) continue; out.push({ p: rot(s.p).map((x, k) => x * a.s0 + at[k]), up: kind === 'top' || kind === 'base' || kind === 'cracks' ? [0, 1, 0] : rot(s.n), n: rot(s.n ?? [0, 1, 0]), scale: (s.scale ?? 0.2) * a.s0, rank: s.rank, host: a.i }); } }
    return out;
  };
  const f = { group, meshes, count: placements.length, tris: assign.reduce((n, a) => n + models[a.mi].index.length / 3, 0), params: P, material, uniforms, sockets, update(camera, now) {
      if (!state.anim) return; const k = clamp((now - state.t0) / Math.max(state.dur, 0.01), 0, 1), g = state.on ? ease(k) : 1 - ease(k); for (const a of assign) a.mesh.scale.set(a.s0, a.s0 * Math.max(g, 0.001), a.s0); if (k >= 1) state.anim = false; },
    step() {}, grow(on, dur = 1.6, now = 0) { state.on = on; state.t0 = now; state.dur = dur; state.anim = true; if (on) for (const a of assign) a.mesh.scale.set(a.s0, a.s0 * 0.001, a.s0); },
    setOffset(i, off) { const a = assign[i]; if (a) a.mesh.position.set((a.pl.x ?? 0) + off[0], (a.pl.y ?? 0) + off[1], (a.pl.z ?? 0) + off[2]); },
    setParams(patch) { for (const [k, v] of Object.entries(patch)) { if (k === 'colorDark') uniforms.dark.value.set(v); else if (k === 'colorMid') uniforms.mid.value.set(v); else if (k === 'colorLight') uniforms.light.value.set(v); else if (k === 'colorAccent') uniforms.acc.value.set(v); else if (k === 'colorDust') uniforms.dust.value.set(v); else if (k === 'strata') uniforms.strata.value = v; else if (k === 'relief') uniforms.relief.value = v; else if (k === 'cracks') uniforms.crack.value = v; else if (k === 'dust') uniforms.dustK.value = v; else if (k === 'moss') uniforms.moss.value = v; else if (k === 'colorMoss') uniforms.mossA.value.set(v); else if (k === 'colorMoss2') uniforms.mossB.value.set(v); else if (k === 'lichen') uniforms.setLichen?.(v); } },
    dispose() { for (const g of geos) g.dispose(); material.dispose(); group.removeFromParent(); } };
  return f;
}
/** grow the growth recipe's moss (or lichen, ivy ...) over the rocks of a field: growOver(field.meshes, id, params, env). Returns the growth (add g.group to the scene; g.update / g.step each frame). */
export async function mossOver(env, field, { id = 'moss', params = {}, seed = 1, tier = 'desktop' } = {}) {
  const { growOver } = await import('../growth/index.js'); field.group.updateMatrixWorld(true);
  return growOver(field.meshes, id, params, { THREE: env.THREE, TSL: env.TSL, renderer: env.renderer, wind: env.wind, colliders: env.colliders, seed, tier, groundY: 0 });
}

// ------------------------------------------------------------------------------------------------ the stones and face forms
/*
 * THE STONE SETS: the kinds and their shapes, the look and wear of the one rock material, the scatter, the cliff style and scree,
 * and the colours by role. A gap-rock preset of the stones or face form names a set and moves only the knobs it changes (the rule in the schema).
 */
export const STONE_SETS = {
  river: { name: 'River stones',
    colours: { dark: '#4a4640', mid: '#8b8479', light: '#cdc6b8', accent: '#646a70', lichen: '#b9b58c', lichenAlt: '#ddd8bf', moss: '#59682c', soil: '#5a4936', dust: '#a99d88', grass: '#6b7c36', glassA: '#f3c8dc', glassB: '#c8d8f4', glassC: '#d4f0e2', water: '#2e4a46' },
    look: { contrast: 0.45, grainScale: 7, bump: 0.5, speckle: 0.35, speckleScale: 160, veins: 0.3, strataContrast: 0.25, edgeWear: 0.2, roughness: 0.72, tintVar: 0.4, accentShare: 0.4 },
    wear: { wear: 0.55, lichen: 0.12, moss: 0.45, moisture: 0.7, wetBand: 0.2, dust: 0.2, streaks: 0.08, skirt: 0.6, skirtHeight: 0.08 },
    kinds: { river: 0.6, pebble: 0.3, slab: 0.1 }, shape: {},
    scatter: { count: 2200, sizeMin: 0.1, sizeMax: 1.3, sizeSkew: 1.7, clusters: 0.45, imbricate: 18, tufts: 0.7 },
    cliff: { style: 'sedimentary', height: 18 }, scree: { screeCount: 2 } },
  alpine: { name: 'Alpine granite',
    colours: { dark: '#55524d', mid: '#a09c94', light: '#dcd8d0', accent: '#b49f94', lichen: '#bfc23a', lichenAlt: '#e3dfcf', moss: '#4d5c29', soil: '#4a3f33', dust: '#b4ada1', grass: '#5e7434', glassA: '#f3c8dc', glassB: '#c8d8f4', glassC: '#d4f0e2', water: '#2f4f5a' },
    look: { contrast: 0.32, grainScale: 6, bump: 0.75, speckle: 0.9, speckleScale: 190, veins: 0.08, strataContrast: 0.1, edgeWear: 0.4, roughness: 0.86, tintVar: 0.2, accentShare: 0.3 },
    wear: { wear: 0.7, lichen: 0.75, lichenScale: 6, moss: 0.22, moisture: 0.35, dust: 0.25, streaks: 0.35, skirt: 0.6 },
    kinds: { angular: 0.5, block: 0.35, slab: 0.15 }, shape: { angular: { round: 0.025, chips: 12 }, block: { round: 0.16 } },
    scatter: { count: 900, sizeMin: 0.1, sizeMax: 1.6, sizeSkew: 2, clusters: 0.5, tufts: 0.7 },
    cliff: { style: 'granite', height: 42 }, scree: { screeCount: 6, screeMax: 2.2 }, tors: 3 },
  tuscan: { name: 'Tuscan limestone',
    colours: { dark: '#8a7f6c', mid: '#cfc4ab', light: '#efe7d4', accent: '#c7a47a', lichen: '#8f907f', lichenAlt: '#d9a253', moss: '#6b6a38', soil: '#8b5636', dust: '#d9ccb2', grass: '#8a8a48', glassA: '#f3c8dc', glassB: '#c8d8f4', glassC: '#d4f0e2', water: '#3c5650' },
    look: { contrast: 0.3, grainScale: 5, bump: 0.55, speckle: 0.05, veins: 0.18, strataContrast: 0.35, edgeWear: 0.3, roughness: 0.86, tintVar: 0.22, accentShare: 0.25 },
    wear: { wear: 0.65, lichen: 0.4, moss: 0.12, moisture: 0.2, dust: 0.5, streaks: 0.65, skirt: 0.55 },
    kinds: { angular: 0.45, slab: 0.35, block: 0.2 }, shape: { slab: { strata: 0.9 }, angular: { strata: 0.35 } },
    scatter: { count: 1100, sizeMin: 0.08, sizeMax: 1.4, tufts: 0.45 },
    cliff: { style: 'limestone', height: 30 }, scree: { screeCount: 6 } },
  sea: { name: 'Sea cliff',
    colours: { dark: '#38373a', mid: '#6d6964', light: '#aba59b', accent: '#7c6450', lichen: '#e2a13a', lichenAlt: '#e9e5d9', moss: '#3f4a29', soil: '#6c5c47', dust: '#c0b39b', grass: '#6a7a3f', glassA: '#f3c8dc', glassB: '#c8d8f4', glassC: '#d4f0e2', water: '#21434c' },
    look: { contrast: 0.42, grainScale: 6, bump: 0.7, speckle: 0.15, veins: 0.22, strataContrast: 0.45, edgeWear: 0.3, roughness: 0.78, tintVar: 0.3, accentShare: 0.3 },
    wear: { wear: 0.6, lichen: 0.55, lichenScale: 8, moss: 0.06, moisture: 0.45, wetBand: 1.4, dust: 0.25, streaks: 0.55, skirt: 0.45 },
    kinds: { river: 0.45, angular: 0.4, slab: 0.15 }, shape: { river: { round: 0.36 } },
    scatter: { count: 1400, sizeMin: 0.1, sizeMax: 1.5, imbricate: 6, tufts: 0.15 },
    cliff: { style: 'sea', height: 48 }, scree: { screeCount: 7, screeMax: 2.5 } },
  desert: { name: 'Desert sandstone',
    colours: { dark: '#8a4a2d', mid: '#c4784b', light: '#e9bc8d', accent: '#ddb084', lichen: '#4f4a44', lichenAlt: '#9c5d3b', moss: '#6b6a40', soil: '#c98e5e', dust: '#e3b78c', grass: '#8d8552', glassA: '#f3c8dc', glassB: '#c8d8f4', glassC: '#d4f0e2', water: '#4c5a4a' },
    look: { contrast: 0.32, grainScale: 4, bump: 0.45, speckle: 0, veins: 0.02, strataContrast: 0.8, edgeWear: 0.25, roughness: 0.92, tintVar: 0.18, accentShare: 0.25 },
    wear: { wear: 0.6, lichen: 0.08, moss: 0, moisture: 0.05, dust: 0.65, streaks: 0.75, skirt: 0.5, wetBand: 0.15 },
    kinds: { slab: 0.4, angular: 0.35, river: 0.25 }, shape: { slab: { strata: 1, strataFreq: 20 }, angular: { round: 0.05, strata: 0.6 }, river: { round: 0.22, strata: 0.5 } },
    scatter: { count: 900, sizeMin: 0.08, sizeMax: 1.5, tufts: 0.1 },
    cliff: { style: 'sandstone', height: 55 }, scree: { screeCount: 5, screeMax: 2.8 } },
  glass: { name: 'Onyro glass stones', glass: true,
    colours: { dark: '#a99dc2', mid: '#dad0e8', light: '#f8f2fc', accent: '#f1d4e2', lichen: '#ffe8f3', lichenAlt: '#fff6d9', moss: '#c8e6d9', soil: '#c3b4d6', dust: '#f3e3f0', grass: '#9fcdb9', glassA: '#f59cc4', glassB: '#8fb4f7', glassC: '#93e6c0', water: '#9fb8d6' },
    look: { contrast: 0.25, grainScale: 3, bump: 0.25, speckle: 0, veins: 0.15, strataContrast: 0.4, edgeWear: 0.5, roughness: 0.7, tintVar: 0.1, accentShare: 0.4, glassGlow: 1.1, glassClarity: 0.45 },
    wear: { wear: 0.25, lichen: 0.25, moss: 0.4, moisture: 0.4, dust: 0.1, streaks: 0, skirt: 0.5, wetBand: 0.2 },
    kinds: { river: 0.55, pebble: 0.45 }, shape: { river: { round: 0.42, facets: 5, lumps: 0.05 } },
    scatter: { count: 1200, sizeMin: 0.06, sizeMax: 1.3, tufts: 0.5 },
    cliff: { style: 'sandstone', height: 22, blockRound: 1.6, alcoves: 0, rough: 0.3, relief: 1.6 }, scree: { screeCount: 1.5 } },
};
const ROLE_KEY = { dark: 'colorDark', mid: 'colorMid', light: 'colorLight', accent: 'colorAccent', dust: 'colorDust', moss: 'colorMoss', lichen: 'colorLichen', lichenAlt: 'colorLichenAlt', soil: 'colorSoil', grass: 'colorGrass', glassA: 'colorGlassA', glassB: 'colorGlassB', glassC: 'colorGlassC', water: 'colorWater' };
/* [the engine's name, ours (when it differs)] */
const MAT_MAP = [['contrast'], ['grainScale'], ['bump'], ['speckle'], ['speckleScale'], ['veins'], ['strataContrast'], ['edgeWear'], ['cavityDark'], ['roughness', 'rough'], ['tintVar'], ['accentShare'], ['glassGlow'], ['glassClarity'],
  ['wear'], ['lichen'], ['lichenScale'], ['moss'], ['mossFacing'], ['moisture'], ['waterLevel'], ['wetBand'], ['rain'], ['dust'], ['streaks'], ['skirt', 'soilBand'], ['waterline'], ['underwater'], ['skirtHeight', 'soilHeight']];
const SCATTER_MAP = [['count'], ['sizeMin'], ['sizeMax'], ['sizeSkew'], ['clusters'], ['clusterSize'], ['spacing'], ['bury', 'sink'], ['buryVar', 'sinkVar'], ['tiltToGround'], ['tiltRandom'], ['imbricate'], ['tufts'], ['lodBias'], ['cullPx']];
/* the cliff: [the engine's name, ours, ours -> the engine's] */
const CLIFF_MAP = [['layerThick', 'strata'], ['layerVar', 'bedVar'], ['relief'], ['dip', 'tilt', (v) => Math.atan(v) * 180 / Math.PI], ['gullies', 'rills', (v) => Math.min(0.6, v / 40)], ['gullyDepth', 'rillDepth', (v) => v * 4],
  ['runnels', 'karren', (v) => Math.min(1, v / 0.2)], ['talus', 'talus', (v) => Math.min(0.4, v)], ['rough', 'faceRough'], ['flip', 'flip', (v) => v === 'yes'],
  ...['batter', 'jointSpacing', 'jointDepth', 'jointWidth', 'jointLean', 'jointJitter', 'blockTilt', 'layerWarp', 'stagger', 'blockRelief', 'blockRound', 'sheeting', 'notch', 'notchHeight', 'alcoves', 'alcoveSize', 'topVar', 'topRound', 'endTaper', 'apron', 'cell'].map((k) => [k])];
const SCREE_MAP = [['screeCount'], ['cones'], ['screeMin'], ['screeMax'], ['sorting']];
/** a knob moved from its default (the rule: a knob at its default takes the set's or the style's value) */
const moved = (P, k) => P[k] !== undefined && schema[k] && P[k] !== schema[k].default;
const fromMap = (P, map, setVals = {}, defs = {}) => { const o = {}; for (const [their, ours = their, xf] of map) { const v = moved(P, ours) ? (xf ? xf(P[ours]) : P[ours]) : setVals[their] ?? defs[their]?.default; if (v !== undefined) o[their] = v; } return o; };
/** what the two forms resolve from P: the set, the colours by role, the material's look and wear knobs (care drives wear and damage down), the kinds and each kind's shape */
export function resolveStones(P) {
  const S = STONE_SETS[P.set] ?? STONE_SETS.river, care = clamp(P.care ?? 0, 0, 1);
  const colours = Object.fromEntries(Object.entries(ROLE_KEY).map(([role, k]) => [role, moved(P, k) ? P[k] : S.colours[role] ?? P[k]]));
  const mat = fromMap(P, MAT_MAP, { ...S.look, ...S.wear }, { ...LOOK_KNOBS, ...WEAR_KNOBS });
  mat.wear = (mat.wear ?? 0.6) * (1 - care); mat.edgeWear = (mat.edgeWear ?? 0.35) * (1 - care * 0.7);
  const own = { river: P.kindRiver, angular: P.kindAngular, slab: P.kindSlab, pebble: P.kindPebble, block: P.kindBlock }, sum = Object.values(own).reduce((a, v) => a + (v || 0), 0);
  const kinds = sum > 0 ? Object.fromEntries(Object.entries(own).filter(([, v]) => v > 0)) : { ...S.kinds };
  const shapeOf = (kind) => {
    const k = kindShape(kind, S.shape?.[kind] ?? {}), dmg = 1 - care * 0.8, lim = (n, v) => clamp(v, SHAPE_KNOBS[n].min, SHAPE_KNOBS[n].max);
    return { ...k, elong: lim('elong', k.elong * P.elong), flat: lim('flat', k.flat * (1 - P.flat)), facets: Math.round(lim('facets', k.facets * P.facets)), cut: lim('cut', k.cut * P.cut), planeBias: clamp(k.planeBias + P.planeBias, -1, 1),
      round: lim('round', k.round * P.round / 0.75), chips: Math.round(lim('chips', k.chips * P.chips / 0.8 * dmg)), chipSize: lim('chipSize', k.chipSize * P.chipSize), cracks: Math.round(lim('cracks', k.cracks * P.cracks / 0.8 * dmg)),
      crackWidth: lim('crackWidth', k.crackWidth * P.crackWidth), crackDepth: lim('crackDepth', k.crackDepth * P.crackDepth), strata: lim('strata', k.strata * P.layering), strataFreq: lim('strataFreq', k.strataFreq * P.layers),
      strataTilt: lim('strataTilt', k.strataTilt * P.layerTilt), lumps: lim('lumps', k.lumps * P.lumps), grain: lim('grain', k.grain * P.grain) };
  };
  const d = clamp(P.detail ?? 5, 3, 6), levels = [d, d - 1, d - 2, Math.max(1, d - 3)];
  return { S, colours, mat, kinds, shapeOf, levels, scatter: fromMap(P, SCATTER_MAP, S.scatter, { ...SCATTER_KNOBS, ...FIELD_KNOBS, count: { default: 1200 }, sizeMin: { default: 0.08 }, sizeMax: { default: 1.6 }, sizeSkew: { default: 2.2 }, clusters: { default: 0.55 }, clusterSize: { default: 4 }, spacing: { default: 0.9 } }) };
}
/** the stone library a field draws, cached by its shapes (one build for every placement and every field with the same stones; built on worker threads in a page) */
const LIBS = new Map();
function stoneLibrary(kindsShapes, levels, seed) {
  const key = JSON.stringify([kindsShapes, levels, seed]); if (LIBS.has(key)) return LIBS.get(key);
  const kinds = Object.fromEntries(Object.keys(kindsShapes).map((k) => [k, 1])), p = buildRockLibraryAsync({ kinds, variants: 4, seed, knobs: kindsShapes, levels });
  LIBS.set(key, p); if (LIBS.size > 24) LIBS.delete(LIBS.keys().next().value); return p;
}
/** the placement's frame: local (x along the yaw, z across) to the world, and the host's ground (o.heightAt, env.heightAt, else level at the placement) */
function frameOf(env, o, pl) {
  const yaw = pl.yaw ?? 0, c = Math.cos(yaw), s = Math.sin(yaw), x0 = pl.x ?? 0, z0 = pl.z ?? 0, y0 = pl.y ?? 0, host = o.heightAt ?? env.heightAt ?? null;
  const toW = (x, z) => [x0 + x * c + z * s, z0 + z * c - x * s], H = host ? (x, z) => host(x, z) : () => y0;
  return { yaw, c, s, toW, H, Hl: (x, z) => { const w = toW(x, z); return H(w[0], w[1]); }, scale: pl.scale ?? 1 };
}
/* a camera in the group's own space: the field culls and picks levels in the space its rows are in */
function localCamera(THREE) {
  const lc = { position: new THREE.Vector3(), matrixWorld: new THREE.Matrix4(), matrixWorldInverse: new THREE.Matrix4(), projectionMatrix: null, fov: 50, view: null }, inv = new THREE.Matrix4();
  return (group, camera) => {
    group.updateWorldMatrix(true, false); if (group.matrixWorld.equals(IDENTITY ??= new THREE.Matrix4())) return camera;
    inv.copy(group.matrixWorld).invert(); lc.matrixWorld.multiplyMatrices(inv, camera.matrixWorld); lc.matrixWorldInverse.copy(lc.matrixWorld).invert(); lc.position.setFromMatrixPosition(lc.matrixWorld);
    lc.projectionMatrix = camera.projectionMatrix; lc.fov = camera.fov; lc.view = camera.view; return lc;
  };
}
let IDENTITY = null;
const easeIn = (x) => { x = clamp(x, 0, 1); return 1 - Math.pow(1 - x, 3); };
/** the grow-in every gap field has: the group rises from the ground */
function growState(group) {
  const st = { on: true, anim: false, t0: 0, dur: 1.6 };
  return { tick(now) { if (!st.anim) return; const k = clamp((now - st.t0) / Math.max(st.dur, 0.01), 0, 1), g = st.on ? easeIn(k) : 1 - easeIn(k); group.scale.y = Math.max(g, 0.001); if (k >= 1) st.anim = false; },
    grow(on, dur = 1.6, now = 0) { st.on = on; st.t0 = now; st.dur = dur; st.anim = true; if (on) group.scale.y = 0.001; } };
}
/** what a stones or face field answers to the shared-material knobs without a rebuild (look, wear, colours) */
function setMaterial(mats, P0, patch) {
  const P = rock.validate({ ...P0, ...patch }), R = resolveStones(P); Object.assign(P0, P); mats.set(R.mat); mats.setColours(R.colours);
}
/** sockets on a field of stones: the top of each stone over 25 cm (for plants, moss, a bird), its foot ('base', 'rim': where grass skirts it) */
const stoneSockets = (rows) => (kind, opts = {}) => {
  const dens = opts.density ?? 1, R = mulberry(hashSeed('stone-sockets:' + kind, opts.seed ?? 1)), out = [];
  rows.forEach((r, i) => { if (r.scale < 0.25 || (dens < 1 && R() > dens)) return; const top = kind === 'top' || kind === 'faces' || kind === 'tips';
    out.push({ p: [r.x, top ? r.y + (r.height ?? r.scale * 0.5) * 0.5 : r.groundY, r.z], up: [0, 1, 0], n: [0, 1, 0], scale: top ? r.scale * 0.3 : r.foot ?? r.scale * 0.4, rank: r.scale > 1 ? 0 : 1, host: i }); });
  return out;
};

/** THE STONES FORM: a field of loose stones over each placement's patch (radius x aspect along its yaw, radius across): scattered, settled into the host's ground by their own shape, one
 *  instanced draw per kind, variant and level, geomorphing levels, soil rings, the stones' colour on the ground far off (groundNode for the host's terrain). Builds on worker threads; the field
 *  appears when its stones are ready (f.ready). */
function createStones(env, P, placements, o) {
  const { THREE, TSL } = env, group = new THREE.Group(); group.name = 'gap-rock-stones';
  const R = resolveStones(P), mats = createRockMaterials({ THREE, TSL, colours: R.colours, knobs: R.mat }), glass = !!R.S.glass, seed = o.seed ?? P.seed ?? 1;
  const rows = [], hosts = [];
  placements.forEach((pl, pi) => {
    const F = frameOf(env, o, pl), a = (P.radius ?? 3) * (P.aspect ?? 1.3) * F.scale, b = (P.radius ?? 3) * F.scale; hosts.push(F);
    const region = { x0: -a, z0: -b, x1: a, z1: b, heightAt: F.Hl, kinds: R.kinds, flow: () => [1, 0], sizeAt: () => F.scale, moisture: () => clamp(R.mat.moisture + 0.2, 0, 1) };
    for (const r of scatterRows(region, { ...R.scatter, count: Math.round(R.scatter.count) }, seed * 31 + pi)) { r.place = pi; rows.push(r); }
  });
  const field = { group, meshes: [], count: placements.length, tris: 0, params: P, material: mats.rock, materials: mats, uniforms: mats.uniforms, rows, contacts: [], stats: null, field: null,
    sockets: stoneSockets(rows), step() {}, setOffset() {}, terrainDelta: () => 0,
    /*
 * rock material's own positionNode: the four geomorphing levels share one buffer, the morph rides in groundY.w), so the field keeps its own cull and levels (110 / 34 / 10 px, cullPx) for now.
 * To join: lod.register('rock-stones:' + kind, { levels: one per icosphere level with its own index buffer and the rock material reading lod.nodes.lod for the morph }), rows to handle.add
 * ({ x, y, z, scale, q, tint, seed }), ATTRS wetness and wear by handle.setAttributes; the coverage map (groundNode) stays or becomes the service's far merge (far.colour).
 */
    lod: { kind: 'rock-stones', levels: [110, 34, 10], cullPx: R.scatter.cullPx ?? 1.2, rows, register: null } };
  const grow = growState(group), toLocal = localCamera(THREE);
  field.ready = stoneLibrary(Object.fromEntries(Object.keys(R.kinds).map((k) => [k, R.shapeOf(k)])), R.levels, seed).then((lib) => {
    if (field.disposed) return field;
    /* settle in each placement's own frame (its ground), then turn every row into the world (position, orientation, ground slope) */
    for (const [pi, F] of hosts.entries()) settleRows(rows.filter((r) => r.place === pi), lib, F.Hl);
    for (const r of rows) { const F = hosts[r.place], w = F.toW(r.x, r.z), sx = r.sx, sz = r.sz; r.x = w[0]; r.z = w[1]; r.q = qMul(qAxis(0, 1, 0, F.yaw), r.q); r.sx = sx * F.c + sz * F.s; r.sz = sz * F.c - sx * F.s; }
    const hostAt = (x, z) => { let best = hosts[0], bd = Infinity; for (const [pi, F] of hosts.entries()) { const pl = placements[pi], d = (x - (pl.x ?? 0)) ** 2 + (z - (pl.z ?? 0)) ** 2; if (d < bd) { bd = d; best = F; } } return best.H(x, z); };
    const f = createRockField({ THREE, TSL, materials: mats, library: lib, rows, knobs: { ...R.scatter, waterLevel: R.mat.waterLevel }, heightAt: hostAt, glass });
    group.add(f.group); field.field = f; field.contacts = f.contacts; field.groundNode = f.groundNode; field.meshes = f.group.children.filter((m) => m.isMesh);
    field.tris = rows.reduce((n, r) => n + (lib.kinds[r.kind]?.[0]?.lods?.[0]?.length ?? 0) / 3, 0); field.stats = () => f.stats;
    return field;
  });
  field.update = (camera, now = performance.now() / 1000) => { grow.tick(now); if (field.field && camera) field.field.update(toLocal(group, camera)); };
  field.grow = grow.grow;
  field.setParams = (patch) => setMaterial(mats, P, patch);
  field.setSun = (dir) => mats.setSun(dir);
  field.dispose = () => { field.disposed = true; field.field?.dispose(); mats.dispose(); group.removeFromParent(); };
  return field;
}

/*
 * THE FACE FORM: a cliff along a line through each placement (length along its yaw, a gentle bow by the seed), the style's strata, joints, gullies, notch, tafoni and karren, its foot under
 * scree (cones below the gullies, sorted by size) and the set's tors; terrainDelta(x, z) is what a host adds to its ground.
 */
function createFace(env, P, placements, o) {
  const { THREE, TSL } = env, group = new THREE.Group(); group.name = 'gap-rock-face';
  const R = resolveStones(P), S = R.S, mats = createRockMaterials({ THREE, TSL, colours: R.colours, knobs: R.mat }), seed = o.seed ?? P.seed ?? 1;
  const style = P.faceStyle !== 'auto' && CLIFF_STYLES[P.faceStyle] ? P.faceStyle : S.cliff?.style ?? 'sedimentary';
  const setCliff = P.faceStyle === 'auto' ? Object.fromEntries(Object.entries(S.cliff ?? {}).filter(([k]) => k !== 'style' && k !== 'height')) : {};
  const knobs = { ...setCliff, ...fromMap(P, CLIFF_MAP.filter(([their, ours = their]) => moved(P, ours)), {}, {}) }, height = moved(P, 'height') ? P.height : S.cliff?.height ?? 30;
  const screeK = fromMap(P, SCREE_MAP, S.scree ?? {}, SCREE_KNOBS), tors = moved(P, 'tors') ? P.tors : S.tors ?? 0;
  const cliffs = [], hosts = [], rng = mulberry(hashSeed('rock-face', seed));
  placements.forEach((pl, pi) => {
    const F = frameOf(env, o, pl), L = P.length * F.scale, bow = (rng() - 0.5) * 0.12 * L, line = [];
    for (let i = 0; i <= 8; i++) { const t = i / 8, x = (t - 0.5) * L, z = bow * Math.sin(Math.PI * t) + (rng() - 0.5) * 0.015 * L; line.push(F.toW(x, z)); }
    const c = createCliff(line, height * F.scale, { THREE, TSL, heightAt: F.H, knobs, style, seed: seed * 7 + pi, materials: mats, colours: R.colours });
    group.add(c.group); cliffs.push(c); hosts.push(F);
  });
  const delta = (x, z) => cliffs.reduce((a, c) => Math.max(a, c.terrainDelta(x, z)), 0);
  const field = { group, meshes: cliffs.flatMap((c) => c.group.children), count: placements.length, tris: cliffs.reduce((n, c) => n + (c.stats.tris?.[0] ?? 0), 0), params: P, material: mats.rock, materials: mats, uniforms: mats.uniforms,
    cliffs, rows: [], contacts: [], terrainDelta: delta, step() {}, setOffset() {}, sockets: (kind, opts) => stoneSockets(field.rows)(kind, opts),
    lod: { kind: 'rock-face', levels: [55, 180], register: null } };   /* the LOD service hook: each cliff chunk picks its level by distance today (55 / 180 m) */
  const grow = growState(group), toLocal = localCamera(THREE);
  const screeKinds = { angular: 1, block: 1, slab: 1 };
  field.ready = stoneLibrary(Object.fromEntries(Object.keys(screeKinds).map((k) => [k, R.shapeOf(k)])), R.levels, seed).then((lib) => {
    if (field.disposed) return field;
    const rows = [];
    cliffs.forEach((c, i) => { const F = hosts[i], h2 = (x, z) => F.H(x, z) + delta(x, z); rows.push(...c.scree(screeK, seed * 13 + i, h2));
      for (let t = 0; t < tors; t++) { const col = c.columns[Math.floor((t + 0.5) / tors * c.columns.length)], d = (knobs.apron ?? 14) * (0.9 + rng() * 0.8); if (col) rows.push(...torRows({ library: lib, x: col.x + col.n[0] * d, z: col.z + col.n[1] * d, heightAt: h2, seed: seed + t, height: 5 + rng() * 3 })); } });
    const hostAt = (x, z) => hosts[0].H(x, z) + delta(x, z);
    settleRows(rows, lib, hostAt); field.rows.push(...rows);
    if (rows.length) { const f = createRockField({ THREE, TSL, materials: mats, library: lib, rows, knobs: { ...R.scatter, waterLevel: R.mat.waterLevel }, heightAt: hostAt }); group.add(f.group); field.field = f; field.contacts = f.contacts; field.groundNode = f.groundNode; }
    return field;
  });
  field.update = (camera, now = performance.now() / 1000) => { grow.tick(now); if (!camera) return; const lc = toLocal(group, camera); for (const c of cliffs) c.update(lc); field.field?.update(lc); };
  field.grow = grow.grow;
  field.setParams = (patch) => setMaterial(mats, P, patch);
  field.setSun = (dir) => mats.setSun(dir);
  field.dispose = () => { field.disposed = true; for (const c of cliffs) c.dispose(); field.field?.dispose(); mats.dispose(); group.removeFromParent(); };
  return field;
}
/*
 * a rock palette from a photo's pixels: luminance percentiles of the greyest, most stone-like pixels give the dark, mid and light; the most
 * saturated green the moss. fitRock stays the fit (crop clusters, words, light); this is the quick read a page can make of any picture or canvas without a crop.
 */
export function rockPaletteFromPixels(rgba, { sample = 4 } = {}) {
  const px = [];
  for (let i = 0; i < rgba.length; i += 4 * sample) { const r = rgba[i] / 255, g = rgba[i + 1] / 255, b = rgba[i + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b); px.push({ r, g, b, l: 0.2126 * r + 0.7152 * g + 0.0722 * b, s: mx > 0 ? (mx - mn) / mx : 0, green: g - Math.max(r, b) }); }
  const stone = px.filter((p) => p.s < 0.35).sort((a, b) => a.l - b.l), greens = px.filter((p) => p.green > 0.04).sort((a, b) => a.l - b.l);
  const at = (arr, q) => { const n = arr.length; if (!n) return '#888888'; const a = arr.slice(Math.floor(q * n * 0.9), Math.max(Math.floor(q * n * 0.9) + 1, Math.floor((q * 0.9 + 0.1) * n))); const m = a.reduce((s, p) => [s[0] + p.r, s[1] + p.g, s[2] + p.b], [0, 0, 0]).map((v) => v / a.length); return '#' + m.map((v) => Math.round(Math.min(1, v) * 255).toString(16).padStart(2, '0')).join(''); };
  return { colorDark: at(stone, 0.1), colorMid: at(stone, 0.5), colorLight: at(stone, 0.88), ...(greens.length > px.length * 0.02 ? { colorMoss: at(greens, 0.4) } : {}) };
}
/* a name from what the knobs do, e.g. 'damp lichened rounded pale stones': */
export function rockAutoName(P0) {
  const P = rock.validate(P0), R = resolveStones(P), w = R.mat, words = [];
  const lum = (hex) => { const n = parseInt(String(hex).replace('#', ''), 16); return ((n >> 16 & 255) * 0.2126 + (n >> 8 & 255) * 0.7152 + (n & 255) * 0.0722) / 255; };
  if (R.S.glass) words.push('glowing', 'glass');
  else {
    if ((w.moisture ?? 0.4) > 0.6 || (w.rain ?? 0) > 0.4) words.push('damp'); else if ((w.moisture ?? 0.4) < 0.12) words.push('dry');
    if ((w.wear ?? 0.6) * (w.moss ?? 0.35) > 0.25) words.push('mossy'); else if ((w.wear ?? 0.6) * (w.lichen ?? 0.4) > 0.35) words.push('lichened');
    if ((w.wear ?? 0.6) * (w.streaks ?? 0.3) > 0.35) words.push('streaked');
    if ((w.speckle ?? 0.2) > 0.6) words.push('speckled'); else if ((w.strataContrast ?? 0.3) > 0.6) words.push('banded');
  }
  const top = Object.entries(R.kinds).sort((a, b) => b[1] - a[1])[0]?.[0] || 'angular', round = top === 'river' || top === 'pebble';
  words.push(round ? 'rounded' : top === 'slab' ? 'flat' : 'angular');
  const L = lum(R.colours.mid || '#888'); if (L > 0.68) words.push('pale'); else if (L < 0.38) words.push('dark');
  words.push(P.form === 'face' ? 'cliff' : top === 'pebble' ? 'pebbles' : top === 'slab' ? 'slabs' : top === 'block' || (R.scatter.sizeMax ?? 1) > 3 ? 'boulders' : 'stones');
  return words.join(' ');
}

const GRANITE = { form: 'boulders', stone: 'granite', colorDark: '#9c9892', colorMid: '#bdb9b2', colorLight: '#d8d4cc', colorAccent: '#cbbdb4', colorDust: '#d9d0c2', colorMoss: '#6f7448', colorMoss2: '#a8a060', moss: 0.12, sink: 0.08, rough: 0.82 };
/*
 * limestone from pavement-01, basalt from basalt-02, the river's granite from river-02; gritstone by eye,
 * its photo's tor is furred green with algae, which the fit reads as such)
 */
const LIMESTONE = { stone: 'limestone', colorDark: '#7d776e', colorMid: '#9c968e', colorLight: '#b8b4b0', colorAccent: '#958c80', colorDust: '#b0aaa3', colorMoss: '#55652e', colorMoss2: '#8f9a48', lichen: 0.2, dust: 0.1, rough: 0.88 };
const GRITSTONE = { stone: 'gritstone', colorDark: '#45403a', colorMid: '#6b6457', colorLight: '#8e8574', colorAccent: '#7c7b6a', colorDust: '#a39a86', colorMoss: '#4f5a2c', colorMoss2: '#7d8240', lichen: 0.35, moss: 0.12, sink: 0.06, rough: 0.9 };
const BASALT = { stone: 'basalt', colorDark: '#33312f', colorMid: '#4a4744', colorLight: '#6e6a65', colorAccent: '#5a4e46', colorDust: '#77736f', colorMoss: '#3f4a26', colorMoss2: '#6d7436', lichen: 0.12, moss: 0.04, rough: 0.78 };
const PRESETS = {
  'aegean-granite': { label: 'Aegean granite boulders', description: 'Rounded grey granite corestones, one split by a joint, lichen spots: the boulders of Mykonos and Delos.', tags: ['granite', 'boulder', 'boulders', 'aegean', 'cycladic', 'mykonos', 'greek', 'rounded', 'lichen', 'corestone', 'tor', 'rocks'], params: { ...GRANITE, height: 2.4, radius: 2.6, aspect: 1.3, boulders: 5, split: 0.4, rubble: 6 } },
  'granite-boulder': { label: 'Granite boulder', description: 'One rounded granite boulder, about 1.5 m, cracked through by a joint.', tags: ['granite', 'boulder', 'single', 'rounded', 'aegean', 'lichen', 'stone'], params: { ...GRANITE, height: 1.5, radius: 0.6, aspect: 1, boulders: 1, split: 1, rubble: 2 } },
  'granite-tor': { label: 'Granite tor', description: 'A heap of big weathered granite blocks on a hillside, 4 m high, some split, with lichen.', tags: ['granite', 'tor', 'outcrop', 'hillside', 'aegean', 'blocks', 'lichen', 'crag'], params: { ...GRANITE, height: 4, radius: 4, aspect: 1.4, boulders: 9, round: 0.55, split: 0.5, rubble: 10 } },
  outcrop: { label: 'Rock outcrop', description: 'A 5 m stack of nine ochre and brown beds, ledges and overhangs, boulders at the foot.', tags: ['rock', 'outcrop', 'strata', 'ledge', 'sandstone', 'ochre'], params: {} },
  /* 'cliff' is the merged face form now; the same size as the old preset (14 m high, 40 m long) so a plan that names it keeps its footprint; 'limestone-scar' and 'outcrop' keep the stacked beds */
  pillar: { label: 'Rock pillar', description: 'A tall thin stack of beds, wider in the middle, like a balanced hoodoo.', tags: ['pillar', 'hoodoo', 'tall', 'stack', 'spire'], params: { height: 11, radius: 1.6, aspect: 1, beds: 14, taper: 0.55, overhang: 0.55, rubble: 4, ragged: 0.2 } },
  terraces: { label: 'Terraced ledges', description: 'Wide low beds like steps, for a floor of stone that moss and ferns can sit on.', tags: ['terrace', 'ledges', 'steps', 'low', 'flat'], params: { height: 2.2, radius: 4.5, aspect: 1.5, beds: 6, taper: 0.7, overhang: 0.2, rubble: 12 } },
  'teal-strata': { label: 'Teal and copper strata', description: 'Bands of verdigris teal and copper, the anemone forest\'s rock.', tags: ['teal', 'copper', 'verdigris', 'colourful', 'strata'], params: { colorDark: '#3a2a2a', colorMid: '#a85a34', colorLight: '#e0b080', colorAccent: '#4f8f86', colorDust: '#b8c8a0', strata: 0.55 } },
  // colours from the Commons crops (reference/rocks), refitted to any photo by fitRock
  'limestone-pavement': { label: 'Limestone pavement', line: 'Grey clints split by deep grikes, turf and ferns in the cracks: a Dales pavement', description: 'A Dales limestone pavement: pale grey clints, long blocks with rounded edges, split by deep grikes where turf, ferns and herbs grow; it sinks into the turf at its edge.', tags: ['limestone', 'pavement', 'limestone pavement', 'clints', 'grikes', 'karst', 'dales', 'yorkshire', 'burren', 'malham', 'flat', 'grey'], params: { ...LIMESTONE, form: 'pavement', height: 0.8, radius: 7, aspect: 1.4, clint: 1.7, grike: 0.18, sink: 0.08, ragged: 0.2, tilt: 0.04, points: 18, rubble: 0, moss: 0.35, pillow: 0.15, karren: 0.07, pits: 0.6, grain: 0.8, lod: 8 } },
  'limestone-scar': { label: 'Limestone scar', line: 'A pale grey crag of thick limestone beds, ledges, black streaks', description: 'A Dales limestone scar: a pale grey crag of thick level beds, ledges and overhangs streaked black by runoff, scree at its foot.', tags: ['limestone', 'scar', 'crag', 'cliff', 'dales', 'malham', 'grey', 'ledges', 'karst'], params: { ...LIMESTONE, form: 'strata', height: 10, radius: 4.5, aspect: 2.8, beds: 9, bedVar: 0.45, taper: 0.12, overhang: 0.18, lean: 0.03, ragged: 0.14, tilt: 0.02, chips: 1.4, collapsed: 2, rubble: 14, moss: 0.3 } },
  'limestone-boulder': { label: 'Limestone boulder', line: 'A blocky pale limestone erratic, pitted and streaked', description: 'A blocky limestone boulder, pale grey, pitted and streaked: a Dales erratic or a block fallen from a scar.', tags: ['limestone', 'boulder', 'erratic', 'block', 'dales', 'grey', 'stone'], params: { ...LIMESTONE, form: 'boulders', height: 1.3, radius: 0.7, aspect: 1.2, boulders: 1, round: 0.35, split: 0.3, rubble: 3, moss: 0.3, pits: 0.8 } },
  'gritstone-tor': { label: 'Gritstone tor', line: 'Stacked pillowy slabs of dark gritstone, deep creases, lichen', description: 'A Pennine gritstone tor: thick, rounded, pillowy slabs of dark brown-grey grit stacked and overhanging, creased deep at every bed, crusted with pale lichen.', tags: ['gritstone', 'millstone grit', 'tor', 'pennine', 'brimham', 'moor', 'moorland', 'crag', 'edge', 'peak district', 'dark', 'lichen'], params: { ...GRITSTONE, form: 'strata', height: 5.5, radius: 2.6, aspect: 1.5, beds: 6, bedVar: 0.8, taper: 0.2, overhang: 0.65, lean: 0.1, ragged: 0.14, tilt: 0.04, chips: 0.4, pillow: 0.85, collapsed: 2, rubble: 5, skirt: 0.4, points: 28, grain: 1.5, relief: 1.3 } },
  'gritstone-boulder': { label: 'Gritstone boulder', line: 'A rounded dark gritstone boulder with a flat top, lichen crusts', description: 'A rounded gritstone boulder on the moor, flattish on top, dark brown-grey with pale lichen crusts, one or two smaller ones by it.', tags: ['gritstone', 'boulder', 'moor', 'moorland', 'pennine', 'dales', 'dark', 'lichen', 'rounded', 'stone'], params: { ...GRITSTONE, form: 'boulders', height: 1.4, radius: 1.3, aspect: 1.3, boulders: 3, round: 0.6, split: 0.25, flat: 0.35, rubble: 3, photo: 'lichen_rock', photoMix: 0.85 } },
  'river-boulders': { label: 'River boulders', line: 'Water-worn boulders and cobbles strewn over a stream bed, wet at the foot', description: 'River-worn boulders and cobbles strewn over a stream bed: rounded and flattish, mixed greys and browns, a few big ones among many small, moss low down; dark and glossy where the water wets them.', tags: ['river', 'stream', 'riverbed', 'stream bed', 'beck', 'boulders', 'cobbles', 'rounded', 'water-worn', 'canyon', 'bed', 'wet'], params: { ...GRANITE, colorDark: '#736f6c', colorMid: '#8d8782', colorLight: '#a19b94', colorAccent: '#908c87', colorDust: '#9f9892', form: 'boulders', height: 1.4, radius: 3.2, aspect: 1.6, boulders: 32, round: 0.95, split: 0.05, flat: 0.4, spread: 0.9, rubble: 26, lichen: 0.02, moss: 0.15, sink: 0.15, photo: 'rock_01', photoMix: 0.6, rough: 0.6 } },
  'crete-badlands': { label: 'Crete badlands', line: 'A bare grey clay ridge cut by sharp gullies: Tuscan calanchi', description: 'Tuscan crete badlands (calanchi): a bare blue-grey clay ridge cut by dense sharp gullies, knife-edged spurs between them, a fan of washed clay at the foot, mud-cracked and dusty.', tags: ['crete', 'crete senesi', 'calanchi', 'badlands', 'clay', 'gullies', 'erosion', 'tuscany', 'siena', 'biancane', 'grey', 'bare'], params: { form: 'badlands', stone: 'clay', rough: 0.95, photoMix: 0.85, grain: 2.5, lichen: 0, height: 14, radius: 7.5, aspect: 2.3, beds: 30, bedVar: 0.25, taper: 0.7, overhang: 0.03, ledges: 0.05, lean: 0.04, ragged: 0.12, tilt: 0.02, chips: 0, collapsed: 0, rubble: 0, skirt: 0, points: 96, rills: 11, rillDepth: 0.75, erode: 0.7, strata: 0.5, relief: 0.25, cracks: 0, dust: 0.6, moss: 0, sink: 0.02, colorDark: '#8a8068', colorMid: '#b5a888', colorLight: '#d6c8aa', colorAccent: '#a69c80', colorDust: '#d9ccb0', colorMoss: '#6d6a45', colorMoss2: '#8d8a55' } },
  'basalt-columns': { label: 'Basalt columns', line: 'A cliff of dark basalt columns, cross-jointed, a talus of fallen pieces at its foot', description: 'Columnar basalt in a cliff: tall dark grey-black prisms of five to seven sides standing packed in a wall, cut by cross joints, the skyline ragged by whole joints, the front row broken; a talus of scree and fallen segments heaped at its foot.', tags: ['basalt', 'columns', 'columnar', 'hexagonal', 'organ pipes', 'volcanic', 'lava', 'dark', 'black', 'iceland', 'cliff', 'talus', 'scree'], params: { ...BASALT, form: 'columns', cliff: 1, talus: 0.4, height: 7, radius: 1.6, aspect: 4.2, column: 0.5, taper: 0.6, bedVar: 0.6, tilt: 0.05, rubble: 34, sink: 0.04, lod: 10 } },
  'basalt-causeway': { label: 'Basalt causeway', line: 'Dark hexagonal columns stepping down to the sea like a causeway', description: 'A basalt causeway: the tops of dark prisms of five to seven sides packed tight, stepping down in terraces from one side by their cross joints, fallen segments at the foot.', tags: ['basalt', 'columns', 'columnar', 'hexagonal', 'causeway', 'giant\'s causeway', 'steps', 'volcanic', 'dark', 'coast'], params: { ...BASALT, form: 'columns', height: 4.2, radius: 4, aspect: 1.5, column: 0.55, taper: 0.6, bedVar: 0.6, tilt: 0.05, rubble: 16, sink: 0.04, lod: 10 } },
  'lava-boulders': { label: 'Lava boulders', line: 'Rough black volcanic blocks, angular, orange and pale lichen', description: 'Dark volcanic rock: rough black-brown lava blocks, angular and lumpy, a few split, pale and orange lichen on the tops, dark grit round them.', tags: ['lava', 'volcanic', 'basalt', 'black', 'dark', 'boulders', 'blocks', 'iceland', 'canary', 'etna', 'scoria', 'rough'], params: { ...BASALT, form: 'boulders', height: 1.3, radius: 2, aspect: 1.4, boulders: 7, round: 0.2, split: 0.2, rubble: 12, pits: 0.7 } },
  // its six stone sets as fields of loose stones and as cliff faces (forms stones and face), one name each; a knob left at its default takes the set's value
  riverbed: { label: 'Riverbed stones', line: 'Smooth river stones and pebbles shingled by the flow, wet and mossy low down', description: 'A riverbed of loose stones: smooth flattish river stones, pebbles and a few slabs, shingled upstream by the flow, settled into the bed by their own shape, damp and mossy at the foot, soil and grass round the bigger ones.', tags: ['river', 'riverbed', 'river bed', 'stream bed', 'river stones', 'pebbles', 'shingle', 'gravel bar', 'beck', 'brook', 'cobbles', 'stones', 'wet'], params: { form: 'stones', set: 'river', radius: 10, aspect: 3, count: 2200 } },
  'alpine-scree': { label: 'Alpine scree', line: 'Broken grey granite blocks and slabs, sharp, speckled, crusted with lichen', description: 'A field of broken alpine granite: sharp angular rocks, jointed blocks and slabs, speckled grey with yellow-green lichen, dust in the cracks; a boulder field, a moraine or the scree below a crag.', tags: ['scree', 'talus', 'boulder field', 'moraine', 'alpine', 'granite', 'broken rock', 'rubble', 'blocks', 'mountain', 'lichen'], params: { form: 'stones', set: 'alpine', radius: 9, aspect: 1.5, count: 900 } },
  'tuscan-stones': { label: 'Tuscan field stones', line: 'Pale limestone stones and slabs in dry ground, dusty, streaked', description: 'Pale Tuscan limestone stones: angular pieces and flat slabs, cream and warm grey, dusty and rain-streaked, sitting in red-brown soil; the stony ground of a dry hillside or a field edge.', tags: ['tuscan', 'tuscany', 'limestone', 'field stones', 'stony ground', 'slabs', 'pale', 'dry', 'mediterranean', 'stones'], params: { form: 'stones', set: 'tuscan', radius: 8, aspect: 1.4, count: 1100 } },
  'shore-stones': { label: 'Shore stones', line: 'Dark sea-worn stones and broken rock on a shore, orange lichen above the spray', description: 'Stones on a rocky sea shore: dark sea-worn rounded stones mixed with broken angular rock and slabs, a wet band from the spray, orange and pale lichen on the dry tops.', tags: ['shore', 'beach', 'sea', 'coast', 'coastal', 'shore stones', 'rocky beach', 'boulder beach', 'dark', 'lichen', 'wet'], params: { form: 'stones', set: 'sea', radius: 9, aspect: 2, count: 1400 } },
  'desert-stones': { label: 'Desert stones', line: 'Red sandstone slabs and rocks, banded, dusty, on bare sand', description: 'Desert sandstone stones: red and ochre slabs with strong bands, broken rocks and a few worn ones, dusty and streaked, lying on bare sandy ground.', tags: ['desert', 'sandstone', 'red rock', 'hamada', 'slabs', 'banded', 'ochre', 'dry', 'canyon floor', 'stones'], params: { form: 'stones', set: 'desert', radius: 9, aspect: 1.5, count: 900 } },
  'glass-stones': { label: 'Glass stones', line: 'Pastel glass pebbles that hold the light: pink, blue and mint', description: 'Onyro glass stones: rounded pebbles of pastel glass, pink, blue and mint, a dark clear body that deepens in colour at its thickest, light carried through to a glowing core and a back glow when the sun is behind.', tags: ['glass', 'glass stones', 'glass pebbles', 'sea glass', 'onyro', 'pastel', 'glowing', 'abstract', 'dream', 'pebbles'], params: { form: 'stones', set: 'glass', radius: 5, aspect: 1.6, count: 1200 } },
  cliff: { label: 'Layered cliff', line: 'A cliff of stepped sedimentary layers, hard beds proud, joints and gullies, scree below', description: 'A layered sedimentary cliff along a line: beds of random thickness, the hard ones standing proud over soft recesses, staggered joints and blocks set in and out, a few gullies, a rounded lip, scree in cones below the gullies.', tags: ['cliff', 'cliff face', 'layered cliff', 'sedimentary', 'strata', 'escarpment', 'bluff', 'rock face', 'scree', 'talus', 'crag'], params: { form: 'face', set: 'river', faceStyle: 'sedimentary', length: 40, height: 14, endTaper: 8, apron: 8 } },
  'granite-cliff': { label: 'Granite cliff', line: 'A sheeted granite wall of big rounded blocks, lichen, tors and scree at its foot', description: 'An alpine granite cliff: thick curving sheets split by leaning joints into big rounded blocks whose faces tilt their own ways, deep gullies, speckled grey with yellow-green lichen; scree and granite tors below.', tags: ['granite', 'granite cliff', 'big wall', 'alpine', 'mountain', 'cliff', 'sheeted', 'tors', 'scree', 'lichen', 'crag'], params: { form: 'face', set: 'alpine', faceStyle: 'granite', length: 200 } },
  'limestone-cliff': { label: 'Limestone cliff', line: 'A pale jointed limestone wall, runnels and black streaks, scree below', description: 'A jointed limestone cliff: pale cream and grey beds cut into tall blocks by close vertical joints, rain runnels (karren) and dark streaks down the face, gullies, dusty ledges, scree below.', tags: ['limestone', 'limestone cliff', 'jointed', 'karren', 'runnels', 'cliff', 'crag', 'tuscan', 'pale', 'streaks', 'scree'], params: { form: 'face', set: 'tuscan', faceStyle: 'limestone', length: 160 } },
  'sea-cliff': { label: 'Sea cliff', line: 'A dark layered sea cliff, a wave-cut notch at its foot, spray-wet, orange lichen', description: 'A sea cliff: dark tilted beds and blocks over a wave-cut notch, gullies down the face, a wet band from the spray, orange and pale lichen above it, broken rock and sea-worn stones at the foot.', tags: ['sea cliff', 'coastal cliff', 'coast', 'cliff', 'wave-cut', 'notch', 'headland', 'dark', 'lichen', 'shore'], params: { form: 'face', set: 'sea', faceStyle: 'sea', length: 200 } },
  'sandstone-cliff': { label: 'Sandstone cliff', line: 'A red desert sandstone wall, banded, honeycombed with tafoni, rounded blocks', description: 'A desert sandstone cliff: thick red and ochre beds with strong bands, rounded blocks, honeycomb hollows (tafoni) gathered on the soft beds and the lower face, dust and long streaks.', tags: ['sandstone', 'sandstone cliff', 'desert', 'red rock', 'canyon wall', 'mesa', 'tafoni', 'honeycomb', 'banded', 'cliff'], params: { form: 'face', set: 'desert', faceStyle: 'sandstone', length: 200 } },
  'pastel-cliff': { label: 'Pastel cliff', line: 'A soft lilac and pink sandstone wall of rounded blocks, for the Onyro worlds', description: 'An Onyro cliff: soft lilac, pink and cream beds of rounded blocks with gentle relief, no hollows, moss in mint; the glass stones\' world.', tags: ['pastel', 'onyro', 'lilac', 'pink', 'dream', 'abstract', 'cliff', 'soft', 'alien'], params: { form: 'face', set: 'glass', faceStyle: 'auto', length: 120 } },
};
/* The recipe contract. */
export const contract = {
  format: 'recipe-contract/1',
  reads: ['wet'],   /* the stones and face forms also read the host's ground (o.heightAt or env.heightAt) and write per-stone ATTRS: P, pscale, orient, seed, wetness, tint, wear, bury, occlusion, curvature, rest, lod */
  writes: [],
  knobs: 'schema',
  materials: { rock: 'rock-strata', stones: 'rock-wear (the merged pack: one material for every stone and cliff of the stones and face forms, plus glass, soil ring and tuft)' },   /* granite, gritstone, basalt and limestone: */
  uses: ['rock-strata', 'detail:rough-stone', 'detail:lichen-rosettes', 'photo-rock-boulder-dry', 'photo-rock-08', 'photo-worn-rock-natural-01', 'photo-dark-rock', 'photo-dry-ground-01', 'photo-tiger-rock', 'photo-rock-01', 'photo-lichen-rock'],
  parts: [],
  size_m: [0.4, 1000],
  fit: 'fitRock (FITS gap-rock): a crop of the rock and the words -> the preset (rockFor) and its colours, moss and lichen',
  detail: { far: null, low: 'THREE.LOD, two levels below the hero: the same rock with fewer points and rings (columns wider) from lod radii, then a coarse shell from far radii (q 0.15, no shadow; a pavement becomes one slab its limestone material cracks)', mid: null, hero: 'the full rock (beds, boulders, clints or columns), mossOver on top; sockets of kind cracks for the plants in the grikes' },
  detail_forms: { stones: 'four nested icosphere levels sharing one vertex buffer (about 20k / 5k / 1.3k / 320 triangles at detail 5), picked per stone by projected radius (110 / 34 / 10 px) and geomorphed (no pop); stones under cullPx hand over to the ground colour (groundNode); the LOD service hook is field.lod', face: 'chunks of 72 columns, three levels (every 1st, 3rd and 9th column and row) sharing one buffer, by distance (55 / 180 m); scree as a stones field' },
};
export const rock = makeGap({
  id: 'gap-rock', label: 'Rock outcrop', note: 'Rocks of every kind from one recipe: fields of loose stones (riverbeds, scree, shore and desert stones, glass stones), long cliff faces with scree (layered, granite, limestone, sea, sandstone), stacked beds with strata (outcrops, cliffs, scars, gritstone tors, clay badlands), boulders (granite, gritstone, river-worn, lava), limestone pavements and basalt columns.', tags: ['rock', 'rocks', 'outcrop', 'cliff', 'stones', 'scree', 'riverbed', 'pebbles', 'cliff face', 'glass stones', 'strata', 'stone', 'boulder', 'ledge', 'sandstone', 'crag', 'limestone', 'gritstone', 'basalt', 'pavement'], group: 'Rocks', roles: ['rock', 'outcrop', 'cliff', 'stones', 'scree', 'talus', 'riverbed', 'pebbles', 'cliff face', 'rock face', 'glass stones', 'boulder', 'stone', 'ledge', 'crag', 'hoodoo', 'strata', 'granite', 'tor', 'limestone', 'pavement', 'clints', 'gritstone', 'badlands', 'calanchi', 'basalt', 'columns', 'lava', 'cobbles'],
  schema, presets: PRESETS, create, extra: { contract, fit: (ref) => fitRock(ref) },
});

// ------------------------------------------------------------------------------------------------ the fit and the region bill's hook
/** which rock some words name, first match wins (the most particular first). kind: the region's kind ('stream', 'cliff', 'floor') picks the rock that kind brings when the words name a stone
 *  but not a form; null when nothing fits that kind (a clay floor brings no boulders). */
export const ROCK_KINDS = [
  /* glass stones and the named cliffs first (a 'granite cliff' is a cliff, not a boulder); a cliff with no stone named stays the land's (null below) */
  { preset: 'glass-stones', words: /\b(glass (stones?|pebbles?|rocks?)|sea ?glass|onyro (stones?|pebbles?))\b/ },
  { preset: 'sea-cliff', words: /\b(sea cliffs?|coastal cliffs?|wave.?cut|cliffs? (by|over|above) the sea)\b/ },
  { preset: 'granite-cliff', words: /\b(granite (cliffs?|walls?|faces?)|big walls?|alpine (cliffs?|walls?))\b/ },
  { preset: 'sandstone-cliff', words: /\b(sandstone (cliffs?|walls?)|desert cliffs?|canyon walls?|mesas?|tafoni|red rock (cliffs?|walls?))\b/ },
  { preset: 'limestone-cliff', words: /\blimestone (cliffs?|walls?|faces?)\b/ },
  { preset: 'pastel-cliff', words: /\b(pastel|onyro|lilac|pink) (cliffs?|rock walls?)\b/ },
  { preset: 'shore-stones', words: /\b(shore stones?|rocky (beach|shore)|boulder beach|beach stones?|shingle beach)\b/ },
  { preset: 'desert-stones', words: /\b(desert (stones?|rocks?|pavement)|hamada|red rocks?)\b/ },
  { preset: 'alpine-scree', words: /\b(scree|talus|boulder fields?|moraines?|rock fields?|broken rocks?|rubble)\b/ },
  { preset: 'tuscan-stones', words: /\b(stony (ground|fields?|hillsides?)|field ?stones?|tuscan stones?)\b/ },
  { preset: 'limestone-pavement', words: /\b(limestone pavements?|clints?|grikes?|karst|pavements? of limestone|burren)\b/ },
  { preset: 'crete-badlands', words: /\b(calanch\w*|badlands?|biancane|crete senesi|crete|clay (hills?|slopes?|ridges?|banks?)|eroded clay|gull(y|ies) of clay)\b/ },
  { preset: 'basalt-causeway', words: /\b(causeway|giant'?s causeway|basalt steps|hexagonal (steps|stepping stones))\b/ },
  { preset: 'basalt-columns', words: /\b(basalt columns?|columnar|columns? of basalt|organ pipes?|hexagonal (rocks?|columns?|stones?))\b/ },
  { preset: 'lava-boulders', words: /\b(basalt|lava|volcanic|scoria|obsidian|tuff|black rocks?|black stones?|black boulders?)\b/ },
  { preset: 'gritstone-boulder', words: /\b(gritstone|millstone grit) (boulders?|stones?|blocks?)\b|\bboulders? of gritstone\b/ },
  { preset: 'gritstone-tor', words: /\b(gritstone|millstone grit|brimham|stanage|almscliff|pennine edge)\b/ },
  { preset: 'limestone-boulder', words: /\blimestone (boulders?|blocks?|erratics?|stones?)\b|\berratics?\b/ },
  { preset: 'limestone-scar', words: /\b(limestone|scars?|malham)\b/ },
  { preset: 'granite-tor', words: /\b(granite tors?|dartmoor|tors?)\b/ },
  { preset: 'riverbed', words: /\b(riverbeds?|river ?beds?|stream ?beds?|river stones?|shingle|gravel bars?|pebbles?)\b/ },
  { preset: 'river-boulders', words: /\b(river|stream|riverbed|river ?bed|stream ?bed|beck|brook|creek|burn|ford|water.?worn|rounded (stones?|boulders?|cobbles?)|cobbles?)\b/ },
  { preset: 'aegean-granite', words: /\b(granite|aegean|cycladic|corestones?)\b/ },
  { preset: 'cliff', words: /\b(layered cliffs?|sedimentary cliffs?|escarpments?|bluffs?|cliff faces?|rock faces?|cliffs?)\b/ },
];
/* a cliff preset (the face form) in a cliff region brings its set's loose stones to the foot (the land draws the cliff); on a floor, never a whole cliff */
const FACE_FOOT = { cliff: null, 'granite-cliff': 'alpine-scree', 'limestone-cliff': 'tuscan-stones', 'sea-cliff': 'shore-stones', 'sandstone-cliff': 'desert-stones', 'pastel-cliff': 'glass-stones' };
const FOR_KIND = {   /* what a region of each kind brings when its words name a stone: the boulders at a cliff's foot, the rock on a floor */
  stream: () => 'river-boulders',
  cliff: (p) => (p in FACE_FOOT ? FACE_FOOT[p] : { 'riverbed': 'granite-boulder', 'limestone-pavement': 'limestone-boulder', 'limestone-scar': 'limestone-boulder', 'gritstone-tor': 'gritstone-boulder', 'basalt-columns': 'lava-boulders', 'basalt-causeway': 'lava-boulders', 'crete-badlands': null, 'river-boulders': 'granite-boulder', 'aegean-granite': 'granite-boulder' }[p] ?? p),
  floor: (p) => (p === 'limestone-scar' ? 'limestone-pavement' : p === 'river-boulders' || p === 'riverbed' || p in FACE_FOOT ? null : p),
};
export function rockFor(words, { kind = null } = {}) {
  const w = String(words ?? '').toLowerCase(), hit = ROCK_KINDS.find((r) => r.words.test(w))?.preset ?? null;
  if (!kind || !FOR_KIND[kind]) return hit;
  if (kind === 'stream') return 'river-boulders';
  return hit ? FOR_KIND[kind](hit) : null;
}
const low = (s) => String(s ?? '').toLowerCase(), isGreen = (c) => { const h = hueOf(c.hex); return c.sat > 0.28 && h > 55 && h < 170; }, isBlue = (c) => { const h = hueOf(c.hex); return c.sat > 0.16 && h > 180 && h < 260; }, isSky = (c) => c.luma > 0.88 && c.sat < 0.1;
/** THE FIT (the fit contract, sdk/src/recipes/fit.js FITS 'gap-rock'). ref { rock: cropStats of a crop of the rock, words, light, preset } -> the preset's knobs with the crop's own stone:
 *  its colours (the stone's clusters, not the grass or the water, lifted to albedo under the light), how mossy (the olive share), how much lichen (pale yellow-grey and orange specks on a
 *  grainy stone). With no crop, the preset the words name; with neither, {}. A dark grey crop with no words reads as lava, a pale grey one as limestone. */
export function fitRock(ref = {}) {
  const C = ref.rock, words = low(ref.words);
  let name = ref.preset ?? rockFor(words);
  const stones = (C?.colours ?? []).filter((c) => !isGreen(c) && !isBlue(c) && !isSky(c)).sort((a, b) => a.luma - b.luma);
  if (!name && stones.length) { const m = stones.reduce((a, c) => a + c.luma * c.share, 0) / Math.max(1e-6, stones.reduce((a, c) => a + c.share, 0)), s = stones.reduce((a, c) => a + c.sat * c.share, 0) / Math.max(1e-6, stones.reduce((a, c) => a + c.share, 0));
    name = m < 0.2 && s < 0.3 ? 'lava-boulders' : m > 0.5 && s < 0.12 ? 'limestone-scar' : 'granite-boulder'; }
  if (!name) return {};
  const out = { ...(PRESETS[name]?.params ?? {}) };
  const stone = stones.length ? stones : [...(C?.colours ?? [])].filter((c) => !isSky(c) && !isBlue(c)).sort((a, b) => a.sat - b.sat).slice(0, 2).sort((a, b) => a.luma - b.luma);   /* a rock furred with green algae: its least green clusters */
  if (stone.length) {
    /* the stone's colour: hue and chroma from the crop's stone clusters (share-weighted); brightness half from the crop and half from the preset, since a photo's exposure and its shadows
     * say little about how pale a stone is (a sunlit dust or a wet sheen reads as pale rock); the darks, lights and accent keep the preset's steps from the mid */
    const al = (hex) => toAlbedo(hex, 0.4, ref.light ?? null), w = stone.reduce((a, c) => a + c.share, 0), mean = al(hexOf([0, 1, 2].map((i) => stone.reduce((a, c) => a + rgbOf(c.hex)[i] * c.share, 0) / w)));
    const B = PRESETS[name]?.params ?? {}, Lp = (k, d) => lumaOf(B[k] ?? d), Lm = Lp('colorMid', mean), Lc = lumaOf(mean), Lt = Math.sqrt(Math.max(1e-4, Lc) * Math.max(1e-4, Lm)), tint = (hex, Lx) => { const l = lumaOf(hex); return l > 1e-3 ? shadeHex(hex, Lx / l) : hex; };
    const dk = stone[0].hex, lt = stone[stone.length - 1].hex, step = (k) => Lt * Lp(k, mean) / Math.max(1e-3, Lm);
    out.colorMid = tint(mean, Lt); out.colorDark = tint(mixHex(dk, mean, 0.5), step('colorDark')); out.colorLight = tint(mixHex(lt, mean, 0.35), step('colorLight')); out.colorDust = tint(mixHex(out.colorMid, out.colorLight, 0.5), step('colorDust'));
    const acc = [...stone].sort((a, b) => Math.abs(hueOf(b.hex) - hueOf(mean)) * b.sat - Math.abs(hueOf(a.hex) - hueOf(mean)) * a.sat)[0]; out.colorAccent = tint(mixHex(acc.hex, mean, 0.4), step('colorAccent'));
    /* round 3b: how much the photo set shows, from how far apart the crop's stone tones are (a mottled stone: more of the photo's light and dark; an even one: less) */
    out.photoMix = +clamp(0.5 + (stone[stone.length - 1].luma - stone[0].luma) * 0.6, 0.45, 0.9).toFixed(3);
  }
  if (C?.colours) {   /* round 3b: a stone in water (a blue share in the crop) is glossier */
    const water = C.colours.filter(isBlue).reduce((a, c) => a + c.share, 0), r0 = PRESETS[name]?.params?.rough ?? 0.86; if (water > 0.03) out.rough = +clamp(r0 - water * 0.5, 0.45, 1).toFixed(3);
  }
  if (C?.colours) {
    const olive = C.colours.filter((c) => { const h = hueOf(c.hex); return h > 45 && h < 120 && c.sat > 0.18 && c.luma < 0.45; }).reduce((a, c) => a + c.share, 0);
    const m0 = PRESETS[name]?.params?.moss ?? 0.2; out.moss = +clamp(m0 * 0.5 + olive * 0.7, 0, Math.min(0.75, m0 + 0.3)).toFixed(3);   /* a crop's olive is mostly the plants round the rock: a hint, not a measure */
    if (STONE_STACKS[out.stone ?? 'sandstone']?.[0] === 'rock-granite') {
      const L = C.luma ?? 0.4, spot = (c) => c.share < 0.2, pale = C.colours.filter((c) => spot(c) && c.luma > L * 1.25 && c.sat > 0.05 && c.sat < 0.35 && hueOf(c.hex) > 35 && hueOf(c.hex) < 110).reduce((a, c) => a + c.share, 0), orange = C.colours.filter((c) => spot(c) && c.luma > 0.3 && c.sat > 0.45 && hueOf(c.hex) > 12 && hueOf(c.hex) < 45).reduce((a, c) => a + c.share, 0);
      out.lichen = +clamp(0.15 + pale * 1.5 + orange * 3, 0, 1).toFixed(3);
    }
    const g = C.colours.filter(isGreen); if (g.length && out.moss > 0.05) { const d = [...g].sort((a, b) => a.luma - b.luma); out.colorMoss = toAlbedo(d[0].hex, 0.65, ref.light ?? null); out.colorMoss2 = toAlbedo(d[d.length - 1].hex, 0.65, ref.light ?? null); }
  }
  return clampKnobs(rock.schema, out);
}
/** what fitRock reads from a photo: the crop's colour statistics (a page: canvas getImageData; Node: sharp raw RGBA) */
export const rockBlobs = (img, box) => cropStats(img, box, { figure: false });

/*
 * THE REGION BILL'S HOOK: the rock a region of this kind and these words brings, fitted to its crop. region { kind, part, name,
 * words, box }, o { img (RGBA), light, words, box (the crop, else the region's box) } -> a bill companion { role, preset, where, knobs, size, every, weight, spacing, near, fitted, crop,
 * colours } or null. where: a stream's 'bank-rock', a cliff's 'foot-rock', a floor's 'floor' (spacing: metres between two of them, a rock feature is not scattered like flora).
 */
/** a rock that comes dressed with its plants when it lies on a floor: the composer's combo (gap-compose; the fitted rock knobs go through to its host) */
const DRESSED = { 'limestone-pavement': 'preset-gap-compose-pavement-ferns' };
export function rockCompanion(region = {}, o = {}) {
  const w = [region.name, region.words, o.words].filter(Boolean).join(' '), name = rockFor(w, { kind: region.kind }); if (!name || !PRESETS[name]) return null;
  const box = o.box ?? region.box ?? null, st = o.img && box ? rockBlobs(o.img, box) : null, knobs = fitRock({ rock: st, words: w, light: o.light ?? null, preset: name });
  const form = PRESETS[name].params.form, dressed = DRESSED[name] && region.kind === 'floor', base = { preset: dressed ? DRESSED[name] : 'preset-gap-rock-' + name, knobs, ...(dressed ? { host: 'preset-gap-rock-' + name } : {}), fitted: !!st, crop: box ? box.map((v) => Math.round(v * 100) / 100) : null, ...(st ? { colours: (st.colours ?? []).slice(0, 4).map((c) => c.hex) } : {}) };
  if (region.kind === 'stream') return { role: 'river boulders', where: 'bank-rock', size: [0.5, 1.4], every: 10, ...base };
  if (region.kind === 'cliff') return { role: 'fallen ' + PRESETS[name].label.toLowerCase(), where: 'foot-rock', size: [0.7, 2.0], every: 2, ...base };
  if (region.kind === 'floor') return { role: PRESETS[name].label.toLowerCase(), where: 'floor', weight: form === 'pavement' ? 2.5 : form === 'boulders' ? 1 : form === 'stones' ? 1.5 : 0.35, spacing: form === 'pavement' ? 16 : form === 'boulders' ? 7 : form === 'stones' ? 24 : 30, near: form === 'strata' || form === 'columns' ? 25 : 4, ...base };
  return null;
}
void I;
export default rock;
