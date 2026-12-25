// alien-sheets/index.js: HIS ALIEN DESIGN SHEETS AS LIBRARY ELEMENTS. Each sheet is one element module (siphon.js,...) over the shared blocks (blocks.js) and the one material (material.js); ALIEN_SHEET_ELEMENTS { libraryId: playground entry } coral/index.js CORAL_ELEMENTS (library.html?play=<id>, play 'mesh') ALIEN_SHEET_KINDS { key: MESH_KINDS row } Add > My elements, a single placement, carpets, forest layers and the brush; on meshlets through the solid route (still material), the LOD service's near, mid, far and impostor past it ALIEN_SHEET_MEMBERS { memberId: CORAL_MEMBERS row } the sheet's named variations as carpet members (a layer mixes them: varied, never chaos) alienGeometry(THREE, el, K, level) a cached BufferGeometry of a level ?alientest=1 on the playground: window.__alienTest.run() builds every preset at every level, draws it, and reports triangles per level and part, WGSL KB and compile ms, frame ms, the meshlet verdict.
import { notLiving } from '../../shading/living-skin.js';
import { madeStill } from '../still-maker.js';
import { alienMaterial } from './material.js';
import { ANEMONE_SCHEMA, ANEMONE_DEFAULTS, ANEMONE_REAL, ANEMONE_ALIEN, ANEMONE_REAL_PRESETS, ANEMONE_ALIEN_PRESETS, ANEMONE_ROLES, ANEMONE_PARTS, ANEMONE_LEVELS, anemoneMesh, anemoneOptional } from './anemone.js';
import { SPIRE_SCHEMA, SPIRE_DEFAULTS, SPIRE_PRESETS, SPIRE_ROLES, SPIRE_PARTS, SPIRE_LEVELS, spireMesh } from './spire.js';
import { FUNGUS_SCHEMA, FUNGUS_DEFAULTS, FUNGUS_PRESETS, FUNGUS_ROLES, FUNGUS_PARTS, FUNGUS_LEVELS, fungusMesh } from './fungus.js';
import { FLOWER_SCHEMA, FLOWER_DEFAULTS, FLOWER_PRESETS, FLOWER_ROLES, FLOWER_PARTS, FLOWER_LEVELS, flowerMesh } from './flower.js';
import { FRILLED_SCHEMA, FRILLED_DEFAULTS, FRILLED_PRESETS, FRILLED_ROLES, FRILLED_PARTS, FRILLED_LEVELS, frilledMesh } from './frilled.js';
import { SIPHON_SCHEMA, SIPHON_DEFAULTS, SIPHON_PRESETS, SIPHON_ROLES, SIPHON_PARTS, SIPHON_LEVELS, siphonMesh } from './siphon.js';

const TAGS = ['alien', 'onyro', 'abstract organic', 'alien sheet', 'hero creature'];
/** the element specs: one row per sheet (meshOf, levels, parts, material extras, sizes) */
export const ALIEN_SPECS = {
  'alien-siphon-colony': {
    library: 'component-alien-siphon-colony', name: 'Bulbous siphon colony', sheet: [8, 20], addKind: 'tree', follow: 1, far: [0.62, 0.42, 0.24],
    code: 'sdk/src/recipes/alien-sheets/siphon.js',
    closest: ['component-alien-bulb (a 0.45 m living-anemone bulb with a bud: a swaying carpet member, not a still meshlet mesh)', 'component-fluted-anemone (a pleated revolved column with feet)', 'tools/library/coral-members.mjs peach bulb organism (a revolved stalk with one bulb)'],
    whyNew: 'the alien bulb is a strand-and-tentacle carpet member that sways in its shader (never on meshlets) and has no stalk, feet or base; the fluted column is one revolved profile with no curving spine. The colony needs swept towers on curving spines, several fused at one porous base: built as the shared blocks every sheet uses (sweep, mound, finish, one material)',
    words: 'A fused colony of one to five fluid towers 8 to 20 m tall: inflated, finely ribbed orange onion bulbs with a glossy cap, on flowing ribbed green stalks that narrow at the waist and flare into ribbed feet, over a soft porous orange base of fused mounds with a few small pale offshoots. Green grades into orange; glossy, slightly translucent skin.',
    tags: ['siphon', 'bulb', 'bulbous', 'colony', 'tower', 'ribbed', 'onion', 'orange', 'green', 'porous', 'translucent', 'glossy'], memberWords: ['siphon colony', 'bulb colony', 'bulbous siphon', 'onion bulb tower'],
    schema: SIPHON_SCHEMA, defaults: SIPHON_DEFAULTS, presets: SIPHON_PRESETS, roles: SIPHON_ROLES, parts: SIPHON_PARTS, levels: SIPHON_LEVELS, meshOf: siphonMesh,
    mat: { round: 'siphon colony', living: 'bulb', coat: 'siphon', sheets: [6], gels: [3, 5, 7], ribbed: { 1: 0.45, 2: 0.5 }, porous: [4], glow: [2, 3], gloss: { 2: 0.2, 3: 0.22, 5: 0.28, 4: 0.7, 6: 0.25, 7: 0.2 }, ribs: (K) => K.ribs },
    size: (K) => K.height, crownK: (K) => K.baseWidth / 2 / K.height, sizeM: (K) => [K.baseWidth, K.height, K.baseWidth],
  },
  'alien-frilled-column': {
    library: 'component-alien-frilled-column', name: 'Frilled column', sheet: [2, 8], addKind: 'tree', follow: 1, far: [0.3, 0.38, 0.75],
    code: 'sdk/src/recipes/alien-sheets/frilled.js',
    closest: ['component-fluted-anemone (a pleated revolved column under a tentacle crown)', 'component-alien-tube-sponge (a small tube member)', 'component-coral-pillar (a fluted stalk under a cap)'],
    whyNew: 'the fluted anemone is the nearest form (a revolved profile with a lip) but stands upright on a straight axis with a tentacle mop; the frilled column needs a trumpet crown with a scalloped wavy rim and a bead-tipped fringe on a column that can curve: the shared bent lathe (latheSpine) plus the sweep and bead blocks',
    words: 'A tubular organic column 2 to 8 m tall: a rooted base whose folds merge into the ground, a tapered wall of continuous ribbon-like channels, a trumpet flare into a crown 0.5 to 3 m across whose scalloped, wavy rim rolls over a shallow cap, and a dense fringe of fine translucent tentacles tipped with pale beads. Deep blue at the foot, blue-violet with a pink glow in the channels, pale blue at the crown; soft translucent tissue.',
    tags: ['column', 'frilled', 'trumpet', 'crown', 'fringe', 'tentacles', 'channelled', 'ribbed', 'scalloped', 'blue', 'violet', 'translucent', 'glowing', 'underwater'], memberWords: ['frilled column', 'trumpet column', 'frilled trumpet', 'blue column'],
    schema: FRILLED_SCHEMA, defaults: FRILLED_DEFAULTS, presets: FRILLED_PRESETS, roles: FRILLED_ROLES, parts: FRILLED_PARTS, levels: FRILLED_LEVELS, meshOf: frilledMesh,
    mat: { round: 'frilled column', living: 'bulb', porous: [], glow: [1, 2, 4, 5], gloss: { 4: 0.35, 5: 0.15 }, ribs: (K) => K.ribs },
    size: (K) => K.height, crownK: (K) => K.crownDiameter / 2 / K.height, sizeM: (K) => [K.crownDiameter, K.height, K.crownDiameter],
  },
  'alien-anemone-flower': {
    library: 'component-alien-anemone-flower', name: 'Anemone flower', sheet: [6, 20], addKind: 'tree', follow: 1, far: [0.7, 0.25, 0.32],
    code: 'sdk/src/recipes/alien-sheets/flower.js',
    closest: ['component-coral-bloom (ruffled petal sheets round a finger core, 20 to 60 cm)', 'component-alien-spiral-mouth (a small living anemone)', 'grotto-anemone-cilia'],
    whyNew: 'the coral bloom is the nearest (petal sheets round a core) but is a small plant with layered ruffles and no beaded tendrils or porous mound; the flower needs a few huge curled ribbed ribbons rising from a coral mound: the shared ribbon, mound (cone) and bead blocks',
    words: 'A flower-anemone hybrid 6 to 20 m tall and 8 to 30 m across: a chunky, porous, coral-like mound; from its top a core of thick petal bases rising into translucent, ribbed ribbon petals that curl over at their tips, round a cluster of beaded inner tendrils. Deep magenta at the base through pink to peach at the tips; an orange-red porous base with ochre lumps.',
    tags: ['flower', 'anemone', 'petals', 'curled', 'ribbon', 'tendrils', 'beads', 'porous', 'mound', 'coral', 'magenta', 'pink', 'peach', 'translucent'], memberWords: ['anemone flower', 'giant flower', 'curled petal flower', 'magenta flower'],
    schema: FLOWER_SCHEMA, defaults: FLOWER_DEFAULTS, presets: FLOWER_PRESETS, roles: FLOWER_ROLES, parts: FLOWER_PARTS, levels: FLOWER_LEVELS, meshOf: flowerMesh,
    mat: { round: 'anemone flower', living: 'petal', porous: [0], glow: [4], gloss: { 0: 0.85, 4: 0.2 }, ribs: (K) => K.petalRibs * 2 },
    size: (K) => K.height, crownK: (K) => K.diameter / 2 / K.height, sizeM: (K) => [K.diameter, K.height, K.diameter],
  },
  'alien-petal-fungus': {
    library: 'component-alien-petal-fungus', name: 'Petal fungus', sheet: [1.5, 4], addKind: 'tree', follow: 1, far: [0.85, 0.7, 0.72],
    code: 'sdk/src/recipes/alien-sheets/fungus.js',
    closest: ['library/fungus grotto-shelf-fungi (bracket shelves on rock)', 'component-coral-bloom (ruffled petal sheets)', 'library/fungus fungal-crimson-bracket-tower'],
    whyNew: 'the shelf fungi are small brackets on a host and the coral bloom a small layered rosette; the petal fungus is a few huge fan lobes that rise from one fluted stem and curl their wavy rims under: the shared ribbon block (fan width, end ruffle, end curl) on a fluted sweep',
    words: 'A petal-fungus hybrid 3 to 8 m across and 1.5 to 4 m tall: three to twelve large flowing fan lobes with wavy rims that curl over and under, layered ribbed folds beneath them with a soft thickness, rising from a short fluted base on root feet. Waxy white-lilac skin, rose in the folds, glowing peach to orange from inside near the base.',
    tags: ['fungus', 'mushroom', 'petal', 'lobes', 'fan', 'ruffled', 'wavy', 'folds', 'gills', 'translucent', 'glowing', 'white', 'lilac', 'peach', 'orange'], memberWords: ['petal fungus', 'fan fungus', 'giant fungus', 'lobed mushroom'],
    schema: FUNGUS_SCHEMA, defaults: FUNGUS_DEFAULTS, presets: FUNGUS_PRESETS, roles: FUNGUS_ROLES, parts: FUNGUS_PARTS, levels: FUNGUS_LEVELS, meshOf: fungusMesh,
    mat: { round: 'petal fungus', living: 'petal', porous: [], glow: [1, 2], gloss: { 3: 0.3 }, ribs: (K) => K.folds },
    size: (K) => K.height, crownK: (K) => K.diameter / 2 / K.height, sizeM: (K) => [K.diameter, K.height, K.diameter],
  },
  'alien-wave-spire': {
    library: 'component-alien-wave-spire', name: 'Wave spire', sheet: [15, 40], addKind: 'tree', follow: 1, far: [0.62, 0.5, 0.6],
    code: 'sdk/src/recipes/alien-sheets/spire.js',
    closest: ['library/recipe-family family-ribbon-loop (a handed-over ribbon organism)', 'component-ivory-fan-tree (the pillow canopy idea the crown takes)', 'botany tree crowns (leaf cards: off meshlets, so not joined into one mesh element)'],
    whyNew: 'nothing sweeps a tall wave of layered folds round a core; the folds are the shared ribbon block on one curving spine, the core a ribbed sweep, the crown pillow masses (mound) so the whole spire stays one opaque meshlet-safe mesh; a real leaf crown would need a second part on the card path',
    words: 'A tall organic spire 15 to 40 m high and 10 to 25 m across that sweeps up and over like a breaking wave: layered ribbon-like folds, shell or cloth, wrapped round a thickened ribbed core that flows into the ground in swirling ridges, fanning at the crest into a frilled, ruffled rim. Fine striations run along the flow; the colour grades from teal at the foot through lilac to peach at the crest, and a soft foliage crown grows from the curl.',
    tags: ['spire', 'wave', 'ribbon', 'folds', 'shell', 'frilled', 'ruffled', 'swirl', 'tower', 'teal', 'lilac', 'peach', 'foliage', 'crown', 'landmark'], memberWords: ['wave spire', 'ribbon spire', 'breaking wave tower', 'folded spire'],
    optional: (K, p) => p === 'core' && K.column === 0, schema: SPIRE_SCHEMA, defaults: SPIRE_DEFAULTS, presets: SPIRE_PRESETS, roles: SPIRE_ROLES, parts: SPIRE_PARTS, levels: SPIRE_LEVELS, meshOf: spireMesh,
    mat: { round: 'wave spire', living: 'petal', porous: [4], glow: [3], gloss: { 4: 0.85 }, ribs: (K) => K.folds },
    size: (K) => K.height, crownK: (K) => K.diameter / 2 / K.height, sizeM: (K) => [K.diameter, K.height, K.diameter],
  },
  'anemone-real': {
    library: 'component-anemone-real', name: 'Anemones: real species', sheet: [0.02, 1], addKind: 'plant', far: [0.6, 0.2, 0.22], family: 'Real species',
    code: 'sdk/src/recipes/alien-sheets/anemone.js', sheetPicture: null, request: 'two anemone sets on the alien sheets engine (real species from our anemone forms; alien crosses with the sheet blocks), one engine, sliders by part, families of presets, Cross and Vary',
    closest: ['component-fluted-anemone (a revolved column with a lip under a tentacle crown)', 'component-disc-anemone (a disc, a dome and roots)', 'component-living-anemone and the anemone recipe presets (swaying tentacle crowns: carpet members, not still meshes)', 'grotto-anemone-cilia'],
    whyNew: 'each of our anemones is its own recipe with one form; real species differ by proportions, rows, tentacle shape, warts and acrorhagi: one engine with every part a group of sliders, the species as presets, built from the same bent lathe, sweep and bead blocks as the fluted and disc anemones',
    words: 'Real sea anemones on one engine, true to their proportions and colours: the beadlet (a red dome ringed with blue beads), the snakelocks (long wavy green tentacles with purple tips), the plumose (a tall white column under a lobed crown of fine tentacles), the dahlia (a warty column, thick banded tentacles), the giant green, the carpet anemone (a wide flat disc of bulb-tipped tentacles) and the tube anemone (two rings of long fine tentacles on a ribbed tube). Cross any two, or vary each by its seed.',
    tags: ['anemone', 'sea anemone', 'beadlet', 'snakelocks', 'plumose', 'dahlia', 'giant green', 'carpet anemone', 'tube anemone', 'tentacles', 'reef', 'rock pool', 'real', 'species'], memberWords: ['sea anemone', 'anemone', 'real anemone', 'rock pool anemone'],
    defaults: { ...ANEMONE_DEFAULTS, ...ANEMONE_REAL.Beadlet }, presets: ANEMONE_REAL_PRESETS, schema: ANEMONE_SCHEMA, roles: ANEMONE_ROLES, parts: ANEMONE_PARTS, levels: ANEMONE_LEVELS, meshOf: anemoneMesh, optional: anemoneOptional, checkSkip: ['crossWith', 'cross'], curvCheck: 'spread', sliderBase: { bulge: 0.5, ribs: 24, ribDepth: 0.05, twist: 0.5, warts: 100, lobes: 4, bands: 3, frill: 0.5, petals: 4, base: 0.5, roots: 6, collarBeads: 20, tipBulb: 1, innerRing: 0.3 },
    mat: { round: 'anemones', living: 'bulb', porous: [9], glow: [4, 5, 6], gloss: { 9: 0.75, 6: 0.2 }, ribs: (K) => Math.max(6, K.ribs) },
    size: (K) => K.height * 1.15, crownK: (K) => Math.max(K.width * K.discWidth * 0.5, K.width * 0.5 * (K.base ? K.baseWidth : 1)) + K.tentLength * K.width * K.discWidth * 0.5 * Math.min(1, K.spread), sizeM: (K) => { const d = K.height * K.width * K.discWidth; return [d, K.height * 1.15, d]; },
  },
  'anemone-alien': {
    library: 'component-anemone-alien', name: 'Anemones: alien crosses', sheet: [0.4, 6], addKind: 'tree', follow: 1, far: [0.55, 0.35, 0.6], family: 'Alien crosses',
    code: 'sdk/src/recipes/alien-sheets/anemone.js', sheetPicture: null, request: 'two anemone sets on the alien sheets engine (real species from our anemone forms; alien crosses with the sheet blocks), one engine, sliders by part, families of presets, Cross and Vary',
    closest: ['the 13 component-alien-* carpet members (small living anemones, bulbs, cones, tendrils)', 'the alien sheets (skirts, petals, beads, porous bases, bulbous columns)'],
    whyNew: 'the alien members are small swaying carpet members; these are the real forms crossed with the sheet blocks as large still meshes on meshlets, each a different animal by its shape: one engine and its presets',
    words: 'Alien anemones on the same engine as the real ones, each a different animal by its shape: lantern polyps with glowing bulbs, skirted beadlets, plume towers, siphon snakes, petal crowns, mound carpets, rooted dahlias, chandelier tubes, fluted bells, spiral crowns, bead clusters, ribbon whips, parasols, pom-poms, wart pillars, twin-ring trumpets, lobed reef plates, coral cups, tasselled lanterns, flames, root walkers, petal bulbs, spiny stars, glass bells, ruffled stacks and mushroom anemones. Cross any two, or vary each by its seed.',
    tags: ['anemone', 'alien', 'cross', 'lantern', 'plume', 'skirt', 'petals', 'beads', 'bulb', 'tentacles', 'glowing', 'onyro'], memberWords: ['alien anemone', 'anemone cross', 'giant anemone', 'onyro anemone'],
    defaults: { ...ANEMONE_DEFAULTS, ...ANEMONE_ALIEN['Lantern polyp'] }, presets: ANEMONE_ALIEN_PRESETS, schema: ANEMONE_SCHEMA, roles: ANEMONE_ROLES, parts: ANEMONE_PARTS, levels: ANEMONE_LEVELS, meshOf: anemoneMesh, optional: anemoneOptional, checkSkip: ['crossWith', 'cross'], curvCheck: 'spread', sliderBase: { bulge: 0.5, ribs: 24, ribDepth: 0.05, twist: 0.5, warts: 100, lobes: 4, bands: 3, frill: 0.5, petals: 4, base: 0.5, roots: 6, collarBeads: 20, tipBulb: 1, innerRing: 0.3 },
    mat: { round: 'anemones', living: 'bulb', porous: [9], glow: [4, 5, 6], gloss: { 9: 0.75, 6: 0.2 }, ribs: (K) => Math.max(6, K.ribs) },
    size: (K) => K.height * 1.15, crownK: (K) => Math.max(K.width * K.discWidth * 0.5, K.width * 0.5 * (K.base ? K.baseWidth : 1)) + K.tentLength * K.width * K.discWidth * 0.5 * Math.min(1, K.spread), sizeM: (K) => { const d = K.height * K.width * K.discWidth; return [d, K.height * 1.15, d]; },
  },
};

const GEO = new Map();
/** a three.js geometry of one level (cached by element, knobs and level: the playground and a carpet ask for the same one) */
export function alienGeometry(THREE, key, K, level = 0) {
  const sp = ALIEN_SPECS[key], k = JSON.stringify(K ?? {}, notLiving) + '|' + key + '|' + level, had = GEO.get(k); if (had) return had;
  const m = sp.meshOf(K, level), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.nrm, 3)); g.setAttribute('color', new THREE.BufferAttribute(m.col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(m.uv, 2));
  /*
 * the six scalars the material reads share ONE interleaved vertex buffer: with position, normal, colour and uv that is 5 buffers, so instanced copies (instanceMatrix, instanceColor) stay within the 8 allowed
 * . curvature is read too now (no strips), so it joined them; it keeps its place in the list, stored meshlets go by it
 */
  const nv = m.pos.length / 3, IL = new Float32Array(nv * 6); for (let v = 0; v < nv; v++) { IL[v * 6] = m.occl[v]; IL[v * 6 + 1] = m.along[v]; IL[v * 6 + 2] = m.part[v]; IL[v * 6 + 3] = m.seed[v]; IL[v * 6 + 4] = m.thick[v]; IL[v * 6 + 5] = m.curv[v]; }
  const ib = new THREE.InterleavedBuffer(IL, 6); g.setAttribute('curvature', new THREE.InterleavedBufferAttribute(ib, 1, 5));
  g.setAttribute('occlusion', new THREE.InterleavedBufferAttribute(ib, 1, 0)); g.setAttribute('curveu', new THREE.InterleavedBufferAttribute(ib, 1, 1)); g.setAttribute('partId', new THREE.InterleavedBufferAttribute(ib, 1, 2));
  g.setAttribute('seed', new THREE.InterleavedBufferAttribute(ib, 1, 3)); g.setAttribute('thick', new THREE.InterleavedBufferAttribute(ib, 1, 4));
  g.setIndex(new THREE.BufferAttribute(m.idx, 1)); g.computeBoundingBox(); g.computeBoundingSphere();
  g.userData = { tris: m.tris, parts: m.parts, level: m.level, recipe: key, avgLum: 0.45, uvCharts: m.uvCharts ?? null, partNames: sp.parts ?? null };   /* the grids' natural charts and the part names by partId, CPU only, for the kind atlas (kind-uv-page.js payloadOf) */
  if (globalThis.__rowCacheOff) return g;   /* a mesh lane's worker keeps no levels (mesh-off.js meshJob; its jobs are packed and moved, a cache there only held memory) */
  if (GEO.size > 32) GEO.delete(GEO.keys().next().value); GEO.set(k, g); return g;
}
const knobs = (sp, K) => ({ ...sp.defaults, ...(K ?? {}) });
const matOf = (THREE, TSL, sp, K, o = {}) => { const k = knobs(sp, K); return alienMaterial(THREE, TSL, k, { ...o, name: sp.library.replace(/^component-/, ''), porous: sp.mat.porous, glow: sp.mat.glow, gloss: sp.mat.gloss, ribs: sp.mat.ribs?.(k), round: sp.mat.round, living: sp.mat.living, coat: sp.mat.coat, sheets: sp.mat.sheets, gels: sp.mat.gels, seats: sp.mat.seats, ribbed: sp.mat.ribbed, flow: sp.mat.flow }); };

function entryOf(key, sp) {
  return {
    meta: { id: key, library: sp.library, name: sp.name, kind: 'component', words: sp.words, tags: [...new Set([...TAGS, ...sp.tags])], realm: 'abstract-organic' },
    schema: sp.schema, defaults: sp.defaults, PRESETS: sp.presets, roles: { ...sp.roles },
    contract: { format: 'recipe-contract/1', reads: [], writes: ['Cd', 'curvature', 'occlusion', 'curveu', 'partId', 'seed', 'uv', 'thick'], knobs: 'schema', materials: { skin: 'alien-sheets/material.js' }, parts: sp.parts, uses: ['translucent'], size_m: sp.sheet, detail: { far: 'impostor', low: 'level far', mid: 'level mid', hero: 'level full' } },
    build: null,
    geometry: (THREE, K) => alienGeometry(THREE, key, knobs(sp, K), 0),
    levels: (THREE, K) => sp.levels.map((_, i) => alienGeometry(THREE, key, knobs(sp, K), i)),
    stillMaterial: (THREE, TSL, K, o = {}) => madeStill(matOf(THREE, TSL, sp, K, { ...o, still: true })),
    layout: () => [{ at: [0, 0, 0], yaw: 0, scale: 1, knobs: {} }],
    material: (H, K) => { if (H?.renderer) installTest(H); return { mat: matOf(H.THREE, H.TSL, sp, K, { sun: H.SUN }) }; },
    play: 'mesh',
  };
}
export const ALIEN_SHEET_ELEMENTS = Object.fromEntries(Object.entries(ALIEN_SPECS).map(([key, sp]) => [sp.library, entryOf(key, sp)]));
/** the MESH_KINDS rows (coral/members.js wraps each with its mk) */
export const ALIEN_SHEET_KINDS = Object.fromEntries(Object.entries(ALIEN_SPECS).map(([key, sp]) => [key, {
  library: sp.library, member: sp.library, defaults: sp.defaults,
  geometry: (THREE, K, lod) => alienGeometry(THREE, key, knobs(sp, K), Math.max(0, (lod | 0) - 1)),
  material: (THREE, TSL, K, o) => matOf(THREE, TSL, sp, K, { sun: o?.sunDir ? { x: o.sunDir[0], y: o.sunDir[1], z: o.sunDir[2] } : undefined, still: true, bakedThick: o?.bakedThick }),
  far: sp.far, sheet: sp.sheet, size: sp.size, crownK: sp.crownK, addKind: sp.addKind, ...(sp.follow != null ? { follow: sp.follow } : {}), name: sp.name, words: sp.memberWords,   /* follow 1 = a single Add placement stands on the land normal */
}]));
const slug = (s) => s.toLowerCase().replace(/\(.*?\)/g, '').trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** the named variations as members (the base and the moving one excluded): '<library>-<variation>' */
export const ALIEN_SHEET_MEMBERS = Object.fromEntries(Object.entries(ALIEN_SPECS).flatMap(([key, sp]) => Object.entries(sp.presets).slice(1).filter(([, p]) => !(p.knobs.sway > 0)).map(([n, p]) => {
  const K = { ...sp.defaults, ...p.knobs };
  return [sp.library + '-' + slug(n), { name: sp.name + ' (' + n.toLowerCase() + ')', kind: 'mesh', mesh: key, knobs: p.knobs, sheet: sp.sheet, size: +sp.size(K).toFixed(2), crownK: +sp.crownK(K).toFixed(2), words: sp.memberWords.map((w) => slug(n).replace(/-/g, ' ') + ' ' + w) }];
})));

/** ?alientest=1 on any alien sheet playground: every preset of every alien element at every level */
function installTest(H) {
  try { if (!/[?&]alientest=1(&|$)/.test(globalThis.location?.search ?? '') || globalThis.__alienTest) return; } catch { return; }
  globalThis.__alienTest = { async run(o = {}) {
    const { THREE, TSL, renderer } = H, scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 1.5, 0.1, 800), rows = [], { meshletMaterialWhy } = await import('../../speed/meshlet-rules.js');
    scene.add(new THREE.HemisphereLight(0xbfd8e0, 0x203030, 1.2)); const sun = new THREE.DirectionalLight(0xffffff, 2.5); sun.position.set(4, 8, 3); scene.add(sun);
    for (const [key, sp] of Object.entries(ALIEN_SPECS)) {
      if (o.only && !o.only.includes(key)) continue;
      for (const [name, P] of Object.entries(sp.presets)) {
        const K = knobs(sp, P.knobs), still = matOf(THREE, TSL, sp, K, { still: true }), hero = matOf(THREE, TSL, sp, K, {}), row = { element: key, preset: name, levels: [] };
        for (let i = 0; i < sp.levels.length; i++) {
          const g = alienGeometry(THREE, key, K, i), mesh = new THREE.Mesh(g, i === 0 ? hero : still); scene.add(mesh); const r = g.boundingSphere.radius; cam.position.set(r * 1.6, r * 1.1, r * 1.6); cam.lookAt(0, g.boundingSphere.center.y, 0);
          const t0 = performance.now(); let wgsl = null; try { mesh.onBeforeRender = () => {}; renderer.render(scene, cam); } catch (e) { row.error = String(e?.message ?? e); } const compileMs = Math.round(performance.now() - t0);
          try { const sh = await renderer.debug.getShaderAsync(scene, cam, mesh); wgsl = sh.vertexShader.length + sh.fragmentShader.length; } catch { wgsl = null; }
          const f0 = performance.now(); for (let q = 0; q < 4; q++) renderer.render(scene, cam); await new Promise((res) => requestAnimationFrame(res)); const frameMs = +((performance.now() - f0) / 4).toFixed(2);
          row.levels.push({ level: sp.levels[i].name, tris: g.userData.tris, parts: g.userData.parts, compileMs, wgslKB: wgsl ? +(wgsl / 1024).toFixed(1) : null, frameMs, meshlet: meshletMaterialWhy(mesh.material) || 'ok' });
          scene.remove(mesh);
        }
        row.ok = !row.error && row.levels.every((l) => Object.keys(l.parts).length > 0); rows.push(row);
      }
    }
    const out = { ok: rows.every((r) => r.ok), rows }; console.log('[alientest]', JSON.stringify(out)); return out;
  } };
}
