// hybrid/index.js: HYBRID TREES. One element engine: a skeleton (parts.js SKELETONS, the tree engine's levels) x a covering x a tip member x a palette, every one a tile in the playground's Remix section (sdk/src/recipes/remix.js: pick, Cross, Vary), every knob a slider. Add > My elements, a single placement, carpets (any layer, the taller one included), forest layers and the brush; on meshlets through the solid route with the still material, the LOD service's near, mid and far levels and impostor past it, the one wind leaning every placed copy (members.js createSwayRig). HYBRID_SPECS { key: { library, name, preset,... } } the six starter presets, each its own Library item (so each stands in Add and in a carpet's member list) HYBRID_ELEMENTS { libraryId: playground entry } coral/index.js CORAL_ELEMENTS (library.html?play=<id>, play 'mesh', decorate: the Remix section) HYBRID_KINDS { key: MESH_KINDS row } hybridGeometry(THREE, K, level) a cached BufferGeometry; resolveKnobs(K) defaults, clamps, and the palette's colours when the palette changed (palFrom) ?hybridtest=1 on the playground: window.__hybridTest.run({ sets? }) builds every preset (or the given knob sets) at every level, draws it, and reports triangles per level and part, WGSL KB, compile ms, frame ms, the meshlet verdict.
import { madeStill } from '../still-maker.js';
import { applyLiving, livingLike, LIVING_KEYS } from '../../shading/living-skin.js'; import { newLook } from '../../shading/look-rounds.js';
import { alienMaterial } from '../alien-sheets/material.js';
import { shadowLean } from '../../shading/detail-layers.js';
import { sceneWind } from '../../fields/wind.js';
import { num, int, colr, hex, clamp } from '../alien-sheets/blocks.js';
import { reefSkin } from './reef-skin.js';
import { species } from './tideglass.js';
import { remixClient } from '../remix.js';
import { SKELETONS, COVERINGS, TIPS, PALETTES, COLOUR_KEYS } from './parts.js';
import { hybridMesh, skeletonOf, LEVELS, PART_NAMES } from './mesh.js';
import { GROWTHS } from './second-growth.js';

const en = (def, options, desc, plain) => ({ type: 'enum', default: def, options, desc, plain });
const G = (d, group) => ({ ...d, group });
const P0 = PALETTES['coral-dusk'].cols;
export const HYBRID_SCHEMA = {
  skeleton: en('weeping', Object.keys(SKELETONS), 'the branch architecture: weeping, spire, fan, candelabra, cloud or lantern', 'skeleton'),
  covering: en('tendrils', Object.keys(COVERINGS), 'what dresses the limbs along their length', 'covering'),
  tips: en('beads', Object.keys(TIPS), 'what crowns every branch tip', 'tips'),
  palette: en('coral-dusk', Object.keys(PALETTES), 'the colours: six roles from bark to glow', 'palette'),
  look: en('plain', ['plain', 'burrow'], 'the surface noise: plain, or the Burrow look (strong multi-scale blotches along limbs, darker creases at forks, glowing tips)', 'surface look'),
  height: G(num(7, 2, 16, 'how tall it stands (m; a person is 1.8 m)', 'height'), 'shape'),
  levels: G(int(4, 1, 5, 'branch levels: 1 a single stem, 5 limbs on limbs on limbs', 'levels'), 'shape'),
  spread: G(num(1, 0.4, 1.6, 'how far the limbs reach out', 'spread'), 'shape'),
  branching: G(num(1, 0.4, 1.6, 'how many limbs each level grows', 'branching'), 'shape'),
  droop: G(num(0, -1, 1, 'below 0 the limbs lift, above 0 they bow and hang', 'droop'), 'shape'),
  twist: G(num(0.2, 0, 1, 'how much the limbs wander and twist', 'twist'), 'shape'),
  girth: G(num(1, 0.5, 2, 'how thick the trunk and limbs are', 'girth'), 'shape'),
  lean: G(num(4, 0, 20, 'how far the trunk leans (degrees)', 'lean'), 'shape'),
  coverDensity: G(num(0.7, 0, 5, 'how thickly the cover fills the limbs (past 1 the far levels keep their cost)', 'cover density'), 'cover'),
  reefBody: G(en('auto',['auto','solid','twisted','dense','lattice','cavernous'],'original seed, solid buttresses, braided roots, dense cells, adjustable cells or paired openings','body type'), 'shape'),
  reefWindows: G(num(0,0,1,'fewer ribs and larger irregular openings on a Disc L-system with vine strands','lattice openings'), 'shape'),
  reefLinks: G(int(0,0,18,'lattice rib thickness or short curved bridges between nearby vines and between limbs, per layer','woven bridges'), 'shape'),
  reefVines: G(int(0,0,8,'Disc L-system lattice density or vine supports on other stems, zero restores the solid trunk. Coral bundles keep their original roots','vine strands'), 'shape'),
  reefReach: G(num(1,0.2,1.8,'length of the rising tendrils on reef crowns','tendril length'), 'cover'),
  reefCount: G(int(18,0,24,'maximum rising tendrils per reef crown, within the detail budget','tendrils per crown'), 'cover'),
  reefSpace: G(num(1,0,1.5,'zero keeps the seeded order, higher values leave space around reef crowns','crown spacing'), 'cover'),
  coverLength: G(num(0.12, 0.02, 0.4, 'the cover\'s length, as a share of the height', 'cover length'), 'cover'),
  coverThick: G(num(1, 0.3, 3, 'how thick the cover is: each tendril, cilium and bead along the limbs (the beads that end them are Tip beads)', 'cover thickness'), 'cover'),
  hang: G(num(0.6, -1, 1, 'positive hangs, negative lifts the cover; reef heads follow the limb', 'hang'), 'cover'),
  curl: G(num(0.4, 0, 1.5, 'how much the tendrils curl', 'curl'), 'cover'),
  coverReach: G(int(2, 1, 4, 'how many of the finest levels carry cover', 'cover reach'), 'cover'),
  tipSize: G(num(0.07, 0.02, 0.2, 'the tip members\' size, as a share of the height', 'tip size'), 'cover'),
  /* the frond tips' and covering's shape (coral-fronds/frond.js); only frond members read them */
  frondWidth: G(num(0.18, 0.04, 0.8, 'how wide each frond is, as a share of its length (frond tips and covering)', 'frond width'), 'fronds'),
  frondSplits: G(int(2, 1, 4, 'how many branches a frond splits into', 'frond splits'), 'fronds'),
  frondSplitAngle: G(num(30, 0, 90, 'the angle the split branches of a frond spread to (degrees)', 'frond split angle'), 'fronds'),
  frondCurl: G(num(25, -60, 90, 'how far each frond curls back along its length (degrees)', 'frond curl'), 'fronds'),
  frondFluting: G(int(3, 0, 8, 'grooves along each frond', 'frond fluting'), 'fronds'),
  frondRuffle: G(num(0.15, 0, 0.6, 'how far a frond\'s edges ripple', 'frond ruffle'), 'fronds'),
  frondFlare: G(num(0.4, 0, 2, 'how far the frond tips turn outward from the trunk', 'frond flare'), 'fronds'),
  /* SECOND GROWTH, a second L-system from the trunk's first split, its branches swept as fronds in its own palette (crown-stack.js split mode; second-growth.js) */
  growth: en('none', Object.keys(GROWTHS), 'a second crown grown from the trunk\'s first split through the first and out past it: none, frond sweeps, streamers or plumes', 'second growth'),
  growthLeaders: G(int(10, 2, 28, 'how many leaders start at the trunk\'s first split', 'leaders'), 'growth'),
  growthLevels: G(int(3, 1, 5, 'how many times the second growth branches', 'levels'), 'growth'),
  growthBranches: G(num(2.2, 1, 4, 'how many branches each of its branches splits into', 'branches'), 'growth'),
  growthReach: G(num(1.2, 0.6, 2, 'how far it grows against the tree\'s crown (above 1: past its outline)', 'reach'), 'growth'),
  growthSweep: G(num(0.55, 0, 1, 'how open its angles are: 0 a tight upright plume, 1 wide and level', 'sweep'), 'growth'),
  growthArc: G(num(0.5, 0, 1, 'how far each branch bows outward and over', 'arc'), 'growth'),
  growthDroop: G(num(0.3, 0, 1, 'how far its outer branches sag at their ends', 'droop'), 'growth'),
  growthCurl: G(num(0.15, -1, 1, 'how far its branches swirl round the trunk', 'curl'), 'growth'),
  growthRadiate: G(num(0, 0, 1, 'how far its outer branches turn to point straight out from the middle of the crown: up at the top, out at the sides (a dome)', 'radiate'), 'growth'),
  growthRatio: G(num(0.68, 0.4, 1.3, 'how long each branch is against its parent: near 1 and past it the fronds at the ends grow long', 'length ratio'), 'growth'),
  growthWidth: G(num(1, 0.3, 3, 'how wide its fronds are (1: the member\'s own)', 'frond width'), 'growth'),
  growthRuffle: G(num(0.15, 0, 0.6, 'how far its fronds\' edges ripple', 'ruffle'), 'growth'),
  growthBladeTwist: G(num(0.3, 0, 1, 'how far each frond twists along its length (a tube: how far its vein spirals)', 'blade twist'), 'growth'),
  growthTipBlades: G(num(0, 0, 1, 'Tube sweep: the share of the tube ends that carry a coral blade (0 none)', 'tip blades'), 'growth'),
  growthTipBladeSize: G(num(0.5, 0.1, 1.5, 'Tube sweep: how long the tip blades are, against a tip tube', 'tip blade size'), 'growth'),
  growthTurn: G(num(0, 0, 180, 'how far the second crown is turned about the trunk (degrees)', 'rotation'), 'growth'),
  growthBlend: G(num(0.3, 0, 0.7, 'how much it thins where it lies deep inside the tree\'s crown, so the two read as one', 'blend'), 'growth'),
  growthJitter: G(num(0.15, 0, 0.4, 'how much each leader and branch differs (varied, never chaos)', 'variety'), 'growth'),
  growthSeed: G(int(1, 1, 9999, 'which second growth of this kind', 'growth seed'), 'growth'),
  colGrowth: colr('#df5579', 'the second growth\'s flesh', 'growth'),
  colGrowthTip: colr('#f6a0bc', 'the second growth\'s tips and edges', 'growth tips'),
  colGrowthVein: colr('#43f0ff', 'the second growth\'s veins', 'growth veins'),
  tipCount: G(num(0.8, 0, 5, 'the share of the tips that carry a member; past 1 more members gather along each tip', 'tip count'), 'cover'),
  tipBead: G(num(0.5, 0, 2.5, 'the beads that end things: tendril and bead-string ends, cup rims, tuft ends (0 none); their size alone', 'tip beads'), 'cover'),
  clearTrunk: G(num(0.32, 0, 0.9, 'the bare trunk below the first limbs, as a share of the height', 'clear trunk'), 'shape'),
  colBark: colr(P0.colBark, 'the trunk at its foot', 'bark'),
  colBranch: colr(P0.colBranch, 'the limbs', 'limbs'),
  colCover: colr(P0.colCover, 'the cover where it leaves the limb', 'cover'),
  colCoverTip: colr(P0.colCoverTip, 'the cover at its ends', 'cover tips'),
  colTip: colr(P0.colTip, 'the tip members', 'tips'),
  colGlow: colr(P0.colGlow, 'the glowing caps and beads', 'glow colour'),
  colourVary: G(num(0.4, 0, 1, 'how much each tendril and tip differs in colour', 'colour variety'), 'colour'),
  gloss: G(num(0.45, 0, 1, 'how glossy the skin is', 'gloss'), 'skin'),
  sheen: G(num(0.4, 0, 1, 'the soft sheen at the edges', 'sheen'), 'skin'),
  ...(newLook('hybrid trees') || newLook('tideglass') ? livingLike({ group: 'skin' }) : {}),
  through: G(num(0.8, 0, 1.5, 'how much light comes through the thin parts', 'translucency'), 'skin'),
  glow: G(num(0.4, 0, 1.5, 'the inner glow of the caps and beads', 'glow'), 'skin'),
  sway: G(num(0.5, 0, 1, 'how much it moves in the wind on this stage (placed copies lean in the one wind)', 'sway'), 'skin'),
  palFrom: { type: 'string', default: 'coral-dusk', desc: 'the palette the colours were last taken from (a new palette pick replaces them)' },
  skelFrom: { type: 'string', default: 'weeping', desc: 'the skeleton Clear trunk was last taken from (a new skeleton pick brings its own)' },
  knobsV: { type: 'string', default: '2', desc: 'what the knobs mean: 2 (Tip beads size the tendril end beads alone); an older save is read as it looked' },
  seed: int(1, 1, 9999, 'which tree of this kind', 'seed'),
};
const MATERIAL_ONLY = ['gloss', 'sheen', 'through', 'glow', 'sway', 'look'];
export { MATERIAL_ONLY };
/** knobs: defaults, clamped, the enums valid; a palette pick (palette differs from palFrom) brings its six colours */
export function resolveKnobs(K = {}) {
  const out = {}, old = K.knobsV == null;
  for (const [k, d] of Object.entries(HYBRID_SCHEMA)) {
    const v = K[k];
    if (d.type === 'enum') out[k] = d.options.includes(v) ? v : d.default;
    else if (d.type === 'string') out[k] = typeof v === 'string' ? v : d.default;
    else if (d.type === 'color') out[k] = /^#[0-9a-f]{6}$/i.test(v ?? '') ? v : d.default;
    else { let x = +v; if (v == null || !Number.isFinite(x)) x = d.default; x = clamp(x, d.min, d.max); out[k] = d.type === 'integer' ? Math.round(x) : x; }
  }
  if (out.palFrom !== out.palette) { Object.assign(out, PALETTES[out.palette].cols); out.palFrom = out.palette; }
  /* Clear trunk: a save without it, or a new skeleton pick, takes the skeleton's own bare trunk */
  if (K.clearTrunk == null || out.skelFrom !== out.skeleton) { out.clearTrunk = SKELETONS[out.skeleton].baseSize; out.skelFrom = out.skeleton; }
  /*
 * a tendril's end bead was sized by both; now Cover thickness is the cover alone and Tip beads the end beads alone.
 * A save from before reads as it looked: its Tip beads re-expressed so the bead keeps its size (old bead = thickness x (1.2 + 2.2 x beads), new = 1.2 + 2.2 x beads)
 */
  if (old && out.covering === 'tendrils' && out.tipBead > 0.05 && out.coverThick !== 1) out.tipBead = clamp(Math.max(0.06, (out.coverThick * (1.2 + 2.2 * out.tipBead) - 1.2) / 2.2), 0, HYBRID_SCHEMA.tipBead.max);
  out.knobsV = '2';
  return out;
}
/** knobs over a base (an element's own, a preset's): an older save's Tip beads are read in its own meaning (resolveKnobs above), never in the base's */
export function overKnobs(base, K) {
  if (!K) return base; const m = { ...base, ...K };
  if (K.knobsV == null && K.tipBead != null) delete m.knobsV;
  return m;
}
export const HYBRID_DEFAULTS = resolveKnobs({});

/* THE SIX STARTERS */
export const HYBRID_PRESETS = {
  'Weeping tendril willow': { about: 'A weeping willow whose curtains are long sea-green anemone tendrils with coral bead tips', knobs: { look: 'burrow', skeleton: 'weeping', covering: 'tendrils', tips: 'beads', palette: 'lagoon', levels: 4, height: 9, spread: 1.1, droop: 0.45, coverDensity: 0.85, coverLength: 0.2, coverThick: 0.9, hang: 0.95, curl: 0.3, coverReach: 2, tipSize: 0.035, tipCount: 0.55, tipBead: 0.6, glow: 0.3, sway: 0.6 } },
  'Coral-tipped spire': { follow: 1, about: 'A tall spire of upturned tiers in a peach fur of cilia, every tip a ribbed coral bulb with a glowing cap', knobs: { skeleton: 'spire', covering: 'cilia', tips: 'bulbs', palette: 'coral-dusk', levels: 5, height: 11, branching: 1.1, coverDensity: 0.85, coverLength: 0.1, hang: 0.1, curl: 0.2, coverReach: 2, tipSize: 0.04, tipCount: 0.75, glow: 0.55, sway: 0.35 } },
  'Beaded fan': { about: 'A flat ivory sea fan strung with pearls, little strings hanging, blush pearl clusters at the tips', knobs: { skeleton: 'fan', covering: 'beads', tips: 'beads', palette: 'ivory-pearl', levels: 4, height: 5, spread: 1.2, coverDensity: 0.8, coverThick: 1.3, hang: 0.6, coverReach: 3, tipSize: 0.05, tipCount: 0.85, glow: 0.15, sheen: 0.75, gloss: 0.7, sway: 0.3 } },
  'Frilled candelabra': { about: 'Level arms turning up into candles, ruffled orchid collars along them and a scalloped pink cup on every candle', knobs: { skeleton: 'candelabra', covering: 'frills', tips: 'cups', palette: 'orchid', levels: 3, height: 7, spread: 1.15, coverDensity: 0.4, coverLength: 0.09, coverReach: 2, tipSize: 0.1, tipCount: 1, tipBead: 0.7, glow: 0.45, sway: 0.3 } },
  'Cilia cloud': { about: 'A round wandering crown furred in teal cilia, each tip an anemone crown of glowing aqua tendrils', knobs: { skeleton: 'cloud', covering: 'cilia', tips: 'tufts', palette: 'abyss-glow', levels: 4, height: 6, spread: 1.2, twist: 0.45, coverDensity: 1, coverLength: 0.12, coverReach: 3, tipSize: 0.06, tipCount: 0.7, tipBead: 0.85, glow: 0.95, through: 1.1, sway: 0.5 } },
  'Bulb lantern': { about: 'An umbrella of bowed ribs hung with ember tendrils, glowing gold bulbs at every rib end like lanterns', knobs: { skeleton: 'lantern', covering: 'tendrils', tips: 'bulbs', palette: 'ember', levels: 3, height: 6, spread: 1.1, droop: 0.3, coverDensity: 0.5, coverLength: 0.14, hang: 1, curl: 0.5, coverReach: 2, tipSize: 0.08, tipCount: 1, tipBead: 0.4, glow: 1.15, sway: 0.45 } },
  Tideglass: { about: 'A branching reef of fluted anemones with opal eyes, floating petal sails and curling filaments. Remix the crowns or grow a new species from a seed.', knobs: species(7) },
};
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const TAGS = ['hybrid tree', 'abstract tree', 'alien tree', 'onyro', 'abstract organic', 'anemone', 'tendrils', 'remix'];
export const HYBRID_SPECS = Object.fromEntries(Object.entries(HYBRID_PRESETS).map(([name, p]) => {
  const K = resolveKnobs(p.knobs), key = 'hybrid-tree-' + slug(name);
  return [key, { library: 'component-' + key, name, preset: name, about: p.about, K, ...(p.follow != null ? { follow: p.follow } : {}), words: slug(name).replace(/-/g, ' '),
    tags: [...new Set([...TAGS, K.skeleton, COVERINGS[K.covering].name.toLowerCase(), TIPS[K.tips].name.toLowerCase(), PALETTES[K.palette].name.toLowerCase()])] }];
}));

const GEO = new Map();
/** a three.js geometry of one level (cached by knobs and level: the playground, a carpet and Add ask for the same one) */
export function hybridGeometry(THREE, K0, level = 0) {
  const K = resolveKnobs(K0), geoK = Object.fromEntries(Object.entries(K).filter(([k]) => !MATERIAL_ONLY.includes(k) && !LIVING_KEYS.includes(k))), k = JSON.stringify(geoK) + '|' + level, had = GEO.get(k); if (had) return had;
  const m = hybridMesh(K, level), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.nrm, 3)); g.setAttribute('color', new THREE.BufferAttribute(m.col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(m.uv, 2));
  /* curvature joined them, the skin reads it (no strips); it and the seed keep their place in the list, stored meshlets go by it */
  /* the five scalars the material reads share ONE vertex buffer (interleaved): with position, normal, colour and uv that is 5 buffers, so an instanced copy (instanceMatrix) stays well under the */
  const nv = m.pos.length / 3, IL = new Float32Array(nv * 5); for (let v = 0; v < nv; v++) { IL[v * 5] = m.occl[v]; IL[v * 5 + 1] = m.along[v]; IL[v * 5 + 2] = m.part[v]; IL[v * 5 + 3] = m.thick[v]; IL[v * 5 + 4] = m.curv[v]; }
  const ib = new THREE.InterleavedBuffer(IL, 5); g.setAttribute('curvature', new THREE.InterleavedBufferAttribute(ib, 1, 4)); g.setAttribute('seed', new THREE.BufferAttribute(m.seed, 1));
  g.setAttribute('occlusion', new THREE.InterleavedBufferAttribute(ib, 1, 0)); g.setAttribute('curveu', new THREE.InterleavedBufferAttribute(ib, 1, 1)); g.setAttribute('partId', new THREE.InterleavedBufferAttribute(ib, 1, 2)); g.setAttribute('thick', new THREE.InterleavedBufferAttribute(ib, 1, 3));
  g.setIndex(new THREE.BufferAttribute(m.idx, 1)); g.computeBoundingBox(); g.computeBoundingSphere();
  if (TIPS[K.tips]?.reef) g.boundingSphere.radius += K.height * 0.13;
  /* foliage: the cover and tips are many separate small pieces; on meshlets their coarser levels thin them (fewer, grown) as a crown's leaves, so a far tree's clusters fall */
  g.userData = { tris: m.tris, parts: m.parts, level: m.level, recipe: 'hybrid-tree', avgLum: 0.45, foliage: { from: m.coverFrom },
    /* the second growth is canopy, its veins a glow mask, its edges an edge mask; the crown envelope of both crowns (crown-stack split mode) for crown-shade */
    partRoles: { 0: 'trunk', 1: 'limbs', 2: 'canopy', 3: 'canopy', 4: 'canopy', 5: 'canopy', 6: 'canopy', 7: 'canopy', 8: 'canopy', 10: 'canopy', 11: 'canopy', 12: 'canopy' }, masks: { glow: [3, 5, 7], edge: [8] }, ...(m.growth ? { growth: m.growth, crown: m.envelope, tiers: m.tiers } : {}) };
  if (globalThis.__rowCacheOff) return g;   /* a mesh lane's worker keeps no levels (mesh-off.js meshJob; its jobs are packed and moved, a cache there only held memory) */
  if (GEO.size > 40) GEO.delete(GEO.keys().next().value); GEO.set(k, g); return g;
}
/** the one material (alien-sheets/material.js, read only): opaque, front side, translucency as a back-light term weighted by `thick`, glow on the caps and beads; still for every placed copy */
export function hybridMaterial(THREE, TSL, K0, o = {}) {
  const K = resolveKnobs(K0);
  const reef = TIPS[K.tips]?.reef;
  /* the knobs are values the shader reads, never numbers in its text */
  const V = Object.fromEntries(['height', 'gloss', 'sheen', 'glow', 'through', 'sway'].map((n) => [n, TSL.uniform(+K[n] || 0)])), hue = (c) => TSL.uniform(new THREE.Vector3(...hex(c)));
  let field;
  const m = alienMaterial(THREE, TSL, { ...(reef ? { skinFilm:0.32, skinCurve:0.81, skinFilmThickness:435, edgeShade:0.76, breakup:0.62, breakHue:14, breakRibs:2.6, breakCrease:1.15 } : {}), height: K.height, gloss: K.gloss, sheen: K.sheen, through: K.through, throughBody: 1, pores: 0, striation: 0.25, glow: K.glow, sway: 0, colTip: K.colCoverTip, colGlow: K.colGlow, seed: K.seed, look: K.look, ...Object.fromEntries(LIVING_KEYS.map((n) => [n, K[n]])) },
    { name: 'hybrid-tree', porous: [], glow: [3, 5, 7], gloss: { 0: 0.78, 1: 0.62, 4: 0.3, 5: 0.22, 6: 0.36, 7: 0.3, 8: 0.32 }, ribs: 14, round: reef ? 'tideglass' : 'hybrid trees', living: reef ? 'glass' : 'pearl', livingLast: !!reef, coat: reef ? 'tideglass' : null, ribWave: true, ribbed: { 2: 0.8, 3: 0.8, 4: 1, 5: 1 }, ...o, onBreakupField: f=>{field=f;} });
  if (reef) {
    // Radial capillaries and pearlescent margins, using only existing attributes.
    const {attribute, float, step, smoothstep, sin, mix, abs, vec3, clamp:limit}=TSL;
    const uv=attribute('uv','vec2'), part=attribute('partId','float');
    const membrane=float(1).sub(step(0.5,abs(part.sub(4)))).toVar();
    const flow=uv.x.mul(6.2831853).toVar(), v=uv.y.toVar();
    const {dFdx,dFdy,cross,dot,sign,normalize,normalViewGeometry,positionView}=TSL;
    const along=attribute('curveu','float'), thin=float(1).sub(attribute('thick','float'));
    const tissue=membrane.mul(smoothstep(0.04,0.34,along)).toVar();
    const edge=smoothstep(0.43,0.94,along).mul(tissue).toVar();
    // Two scales of ribs with integer periods across the UV seam. Fade each
    // before it becomes subpixel. Never differentiate an already filtered wave.
    const phase=flow.mul(9).add(v.mul(5)).add(sin(v.mul(9)).mul(0.5)).toVar();
    const capillary=phase.mul(3).add(sin(phase).mul(1.35)).sub(v.mul(7)).toVar();
    const resolved=p=>float(1).sub(smoothstep(0.65,2.7,abs(dFdx(p)).add(abs(dFdy(p)))));
    const broad=resolved(phase).toVar(), fine=resolved(capillary).toVar();
    const flute=sin(phase).toVar(), thread=sin(capillary).toVar();
    const vein=smoothstep(0.58,1,thread).mul(fine).mul(tissue).toVar();
    const ridge=flute.mul(broad).mul(tissue).toVar();
    const pigment=hue(K.colGlow), nacre=hue(K.colCoverTip);
    const pearl=edge.mul(thin).mul(V.sheen).toVar();
    m.colorNode=mix(m.colorNode.mul(ridge.mul(0.135).add(1).sub(vein.mul(0.17))),nacre,pearl.mul(0.29));
    m.roughnessNode=limit(m.roughnessNode.sub(pearl.mul(0.18)).sub(ridge.mul(0.055)).add(vein.mul(0.09)),0.12,1);
    // Depth-coloured fringes, pigment spots and a soft pulse along the living fibres.
    const fibre=float(1).sub(step(0.5,abs(part.sub(10)))).toVar();
    const tip=fibre.mul(smoothstep(0.68,0.98,along)).toVar();
    const cycle=TSL.positionLocal.y.mul(float(2.4).div(V.height)).add(along.mul(18)).add(TSL.positionLocal.x.mul(float(4).div(V.height)));
    const clock=o.still?float(0):sceneWind().nodes(THREE,TSL).U.t;
    const pulse=sin(cycle.sub(clock.mul(1.35))).mul(0.5).add(0.5).toVar();
    const freckle=flow.mul(17).add(sin(v.mul(19)).mul(1.8)), band=v.mul(94).add(sin(flow.mul(7)).mul(2));
    const spots=smoothstep(1.68,1.98,sin(freckle).add(sin(band))).mul(resolved(freckle)).mul(resolved(band)).mul(tissue).toVar();
    const facing=abs(dot(normalize(normalViewGeometry),normalize(TSL.positionViewDirection))).clamp(0,1);
    const grazing=float(1).sub(facing).pow(2).mul(V.sheen).toVar();
    const dichroic=mix(hue(K.colTip),pigment,sin(facing.mul(9).add(along.mul(4))).mul(0.5).add(0.5));
    const margin=grazing.mul(tissue.mul(0.56).add(fibre.mul(0.39))).toVar();
    m.colorNode=mix(m.colorNode,dichroic,margin).add(nacre.mul(spots.mul(0.52)));
    m.roughnessNode=limit(m.roughnessNode.sub(spots.mul(0.13)).sub(fibre.mul(V.gloss.mul(0.19))),0.09,1);
    const light=vein.mul(0.24).add(pearl.mul(0.18)).add(spots.mul(0.48)).add(tip.mul(0.61))
      .add(fibre.mul(pulse.pow(4)).mul(0.23)).add(margin.mul(0.14));
    m.emissiveNode=m.emissiveNode.add(pigment.mul(light).mul(V.glow));
    // Paired oblique filaments branch from the ribs like feather barbs.
    // Periodic angular harmonics share the seam. Filter each phase separately
    // and only differentiate raw fields, never a derivative-filtered signal.
    const stalk=float(1).sub(step(1.5,part)).toVar();
    const organ=float(1).sub(step(0.5,abs(part.sub(5)))).toVar();
    const silk=float(1).sub(step(0.5,abs(part.sub(2)))).add(fibre).toVar();
    const skin=membrane.add(stalk.mul(0.73)).add(silk.mul(0.41)).add(organ.mul(0.56)).toVar();
    const grain=flow.mul(63).add(sin(phase).mul(1.9)).add(v.mul(24)).toVar();
    const chevron=v.mul(208).add(abs(sin(phase)).mul(8)).add(sin(grain).mul(0.68)).toVar();
    const grainLOD=resolved(grain).toVar();
    const microLOD=resolved(chevron).mul(grainLOD).toVar();
    const fibril=sin(grain).toVar(), barb=sin(chevron).toVar();
    const comb=fibril.mul(grainLOD).mul(0.42).add(barb.mul(microLOD).mul(0.58)).mul(skin).toVar();
    const flecks=smoothstep(1.63,1.98,barb.add(fibril)).mul(microLOD).mul(skin).toVar();
    const film=mix(nacre,dichroic,facing.mul(0.68));
    const wet=comb.mul(0.5).add(0.5).mul(flecks.add(margin)).mul(V.sheen).toVar();
    m.colorNode=m.colorNode.mul(comb.mul(0.13).add(1)).add(film.mul(wet.mul(0.22)));
    m.roughnessNode=limit(m.roughnessNode.sub(comb.mul(0.084)).sub(wet.mul(0.14))
      .sub(stalk.mul(V.gloss.mul(0.31))).add(float(1).sub(grainLOD).mul(skin).mul(0.038)),0.105,1);
    // Keep detail and shadows in the mouth even with bioluminescence enabled.
    m.emissiveNode=m.emissiveNode.mul(float(1).sub(organ.mul(0.42)))
      .add(pigment.mul(flecks).mul(V.glow.mul(0.13)));
    const coat=reefSkin(TSL,{ ...K, ...V },field,{part,v,flow,along,thin,membrane,stalk,fibre,silk,organ,pigment,nacre,
      resolved,base:m.colorNode});
    m.colorNode=coat.colour(m.colorNode); shadowLean(TSL, m);   /* the reef coat's colour writes (above) replaced the alien sheet's lean, so its shadow carried the coat again; leaned after the last write */
    m.roughnessNode=limit(mix(m.roughnessNode,coat.rough,0.84),0.29,0.96);
    m.emissiveNode=m.emissiveNode.mul(0.66).add(coat.emit);
    // Surface gradient in view space, no tangents, textures or extra attributes.
    // Cap the slope even on very small triangles and edge-on surfaces.
    const N=normalize(normalViewGeometry).toVar(), dx=dFdx(positionView), dy=dFdy(positionView);
    const a=cross(dy,N).toVar(), b=cross(N,dx).toVar(), det=dot(dx,a).toVar();
    const slope=derivative=>derivative(flute).mul(broad).add(derivative(thread).mul(fine).mul(0.19)).mul(tissue)
      .add(derivative(fibril).mul(grainLOD).mul(skin).mul(0.10))
      .add(derivative(barb).mul(microLOD).mul(skin).mul(0.067)).add(coat.slope(derivative));
    const grad=a.mul(slope(dFdx)).add(b.mul(slope(dFdy))).mul(sign(det))
      .mul(V.height.mul(0.00021)).div(abs(det).max(1e-10)).toVar();
    m.normalNode=normalize(N.sub(grad.div(TSL.length(grad).mul(float(3.2).sub(coat.relief)).max(1))));
    if (m.userData.breakup.living) applyLiving(TSL, m, m.userData.breakup.living); shadowLean(TSL, m);   /* over the reef coat, the last write */
  }
  /*
 * the stage copy's sway in the one wind, as the alien material's but with no `seed` attribute:
 * Its flick phase comes from the position instead. Still copies (o.still) never move: the one wind leans them by their instance (members.js createSwayRig).
 * r187's meshlet pipeline runs a positionNode in a compute pass with no object and no attribute but position and
 * normal; So the sway reads position only: the gust at the stage copy's root (it
 * stands at the origin), the flick weighted by height (the thin cover is high) instead of the `thick` attribute.
 */
  if (K.sway > 0 && !o.still) {
    const { vec3, float, sin, max, clamp: cl, positionLocal } = TSL, W = sceneWind().nodes(THREE, TSL), U = W.U, Hs = max(V.height, 0.1), yN = cl(positionLocal.y.div(Hs), 0, 1.2), g = W.gust(float(0), float(0), U.t);
    const thinW = cl(yN.sub(0.3).mul(1.4), 0, 1), bend = yN.mul(yN).mul(Hs).mul(0.025).mul(V.sway).mul(U.k).mul(g.add(0.3));
    const flick = sin(U.t.mul(1.7).add(positionLocal.y.mul(0.9)).add(positionLocal.x.add(positionLocal.z).mul(3.1))).mul(thinW).mul(Hs.mul(0.006)).mul(V.sway).mul(U.k);
    if (reef) {
      // One spatial wave per organism, continuous at grafts. At rest the base stays pinned.
      const y=cl(yN,0,1).toVar(), phase=U.t.mul(0.62).sub(y.mul(2.7)).add(positionLocal.x.div(Hs).mul(1.7)).toVar();
      const amp=y.mul(y).mul(Hs).mul(V.sway).mul(0.053).toVar();
      const drift=sin(phase).add(sin(phase.mul(1.73)).mul(0.23));
      const stream=TSL.attribute('curveu','float').clamp(0,1).toVar();
      const mask=float(1).sub(TSL.step(0.5,TSL.abs(TSL.attribute('partId','float').sub(10))));
      const current=phase.add(positionLocal.z.div(Hs).mul(5.2)).sub(stream.mul(3.4)).toVar();
      const flex=mask.mul(stream.mul(stream)).mul(Hs).mul(V.sway.mul(0.042));
      const swim=vec3(sin(current.mul(1.43)),sin(current).mul(0.16),sin(current.add(1.5)).mul(0.76));
      m.positionNode=positionLocal.add(vec3(drift,sin(phase.mul(1.3)).mul(0.12),sin(phase.add(1.4)).mul(0.44)).mul(amp)).add(swim.mul(flex));
    } else m.positionNode = positionLocal.add(vec3(U.dir.x, 0, U.dir.y).mul(bend.add(flick)));
  }
  return m;
}

/* ---- the Remix tiles: each value drawn as a small picture (data URLs, no files) ---- */
const svg = (body, bg = '#16191e') => 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="6" fill="${bg}"/>${body}</svg>`);
const THUMB = new Map();
/** a skeleton tile: the real skeleton at three levels, side on, limbs by their radius */
function skeletonThumb(v) {
  const K = resolveKnobs({ skeleton: v, levels: 3, height: 10, seed: 3, palette: 'ivory-pearl' }), sk = skeletonOf(K), b = sk.bounds, w = Math.max(b.max[0] - b.min[0], b.max[1], 1), s = 54 / w, cx = (b.max[0] + b.min[0]) / 2;
  /* a bundle skeleton has thousands of fine chains: the tile draws every few points of its trunk and first levels */
  const thin = (st) => (sk.bundle ? { ...st, pts: st.pts.filter((_, i, a) => i % 6 === 0 || i === a.length - 1) } : st), stems = sk.bundle ? sk.stems.filter((st) => st.level <= 3).map(thin) : sk.stems;
  const lines = stems.map((st) => `<polyline fill="none" stroke="#d9d2c5" stroke-linecap="round" stroke-opacity="${st.level ? 0.85 : 1}" stroke-width="${Math.max(0.6, st.pts[0][3] * s * 1.8).toFixed(2)}" points="${st.pts.map((q) => `${(32 + (q[0] - cx) * s).toFixed(1)},${(60 - q[1] * s).toFixed(1)}`).join(' ')}"/>`).join('');
  return svg(lines);
}
const ICON = {
  tendrils: '<path d="M12 14 Q30 10 52 14" stroke="#8a7a6a" stroke-width="3" fill="none"/>' + [14, 22, 30, 38, 46].map((x, i) => `<path d="M${x} 15 q${4 - i} 14 -2 24 t3 14" stroke="#ef9f86" stroke-width="1.6" fill="none" stroke-linecap="round"/><circle cx="${x + 1}" cy="54" r="2" fill="#ffe0c8"/>`).join(''),
  cilia: '<path d="M8 40 Q32 28 56 40" stroke="#8a7a6a" stroke-width="4" fill="none"/>' + Array.from({ length: 15 }, (_, i) => { const x = 10 + i * 3.1, y = 40 - Math.sin((i / 14) * Math.PI) * 9; return `<line x1="${x}" y1="${y}" x2="${x - 1 + i * 0.15}" y2="${y - 11}" stroke="#ef9f86" stroke-width="1.1" stroke-linecap="round"/>`; }).join(''),
  beads: '<path d="M8 26 Q32 18 56 26" stroke="#8a7a6a" stroke-width="3" fill="none"/>' + [12, 20, 28, 36, 44, 52].map((x, i) => `<circle cx="${x}" cy="${24 - Math.sin(i / 5 * Math.PI) * 4}" r="3.2" fill="#eee4d6"/>`).join('') + '<circle cx="24" cy="32" r="2.6" fill="#eee4d6"/><circle cx="24" cy="38" r="2.2" fill="#eee4d6"/><circle cx="24" cy="43" r="1.8" fill="#f0c4ba"/><circle cx="42" cy="32" r="2.4" fill="#eee4d6"/><circle cx="42" cy="37" r="1.9" fill="#f0c4ba"/>',
  frills: '<line x1="32" y1="6" x2="32" y2="60" stroke="#8a7a6a" stroke-width="4"/>' + [18, 34, 50].map((y) => `<path d="M14 ${y} q4 -5 9 0 t9 0 t9 0 t9 0" stroke="#d48ac3" stroke-width="3" fill="none" stroke-linecap="round"/>`).join(''),
  fronds: '<path d="M8 44 Q32 32 56 44" stroke="#8a7a6a" stroke-width="3" fill="none"/>' + '<g transform="translate(14 42) rotate(-30)"><path d="M0 0 C-5 -8 -6 -18 -4 -24 L-6 -30 L-1 -26 L0 -32 L1 -26 L6 -30 L4 -24 C6 -18 5 -8 0 0Z" fill="#e0587c"/><line x1="0" y1="-2" x2="0" y2="-24" stroke="#3fe6f2" stroke-width="0.9"/></g><g transform="translate(26 38) rotate(-10)"><path d="M0 0 C-5 -8 -6 -18 -4 -24 L-6 -30 L-1 -26 L0 -32 L1 -26 L6 -30 L4 -24 C6 -18 5 -8 0 0Z" fill="#e0587c"/><line x1="0" y1="-2" x2="0" y2="-24" stroke="#3fe6f2" stroke-width="0.9"/></g><g transform="translate(38 38) rotate(10)"><path d="M0 0 C-5 -8 -6 -18 -4 -24 L-6 -30 L-1 -26 L0 -32 L1 -26 L6 -30 L4 -24 C6 -18 5 -8 0 0Z" fill="#e0587c"/><line x1="0" y1="-2" x2="0" y2="-24" stroke="#3fe6f2" stroke-width="0.9"/></g><g transform="translate(50 42) rotate(30)"><path d="M0 0 C-5 -8 -6 -18 -4 -24 L-6 -30 L-1 -26 L0 -32 L1 -26 L6 -30 L4 -24 C6 -18 5 -8 0 0Z" fill="#e0587c"/><line x1="0" y1="-2" x2="0" y2="-24" stroke="#3fe6f2" stroke-width="0.9"/></g>',
  none: '<path d="M10 40 Q32 26 54 40" stroke="#8a7a6a" stroke-width="3" fill="none"/>',
};
const TIP_ICON = {
  ...Object.fromEntries(['vellum','medusa','aureole','choir','spireFlute','spiral','nova','manta','vesper','moonmilk','aurora','lagoonBell'].map((name,i)=>[name,
    Array.from({length: 8+i*2},(_,j)=>'<ellipse cx="32" cy="18" rx="'+[6,2,4,3,3,5,2,7,3,2,2,4][i]+'" ry="14" fill="'+['#ff9176','#6ed2c3','#ba83ff','#ffa594','#8affdd','#9669ff','#fd5686','#88befc','#ff8a30','#fdebbb','#9fefef','#96ee70'][i]+'" transform="rotate('+j*360/(8+i*2)+' 32 32)"/>').join('')+'<circle cx="32" cy="32" r="8" fill="#ffdd86"/>'])),
  bulbs: '<line x1="32" y1="62" x2="32" y2="40" stroke="#8a7a6a" stroke-width="3"/><path d="M32 40 C18 34 20 14 32 10 C44 14 46 34 32 40Z" fill="#ff7f66"/><path d="M27 14 C30 11 34 11 37 14 C35 18 29 18 27 14Z" fill="#ffc29a"/>' + [26, 32, 38].map((x) => `<path d="M${x} 38 Q${x + (x - 32) * 0.6} 25 ${x} 12" stroke="#c4877a" stroke-width="0.8" fill="none"/>`).join(''),
  beads: '<line x1="32" y1="62" x2="32" y2="34" stroke="#8a7a6a" stroke-width="3"/><circle cx="32" cy="28" r="7" fill="#eee4d6"/><circle cx="21" cy="33" r="4.5" fill="#f0c4ba"/><circle cx="43" cy="33" r="4.5" fill="#f0c4ba"/><circle cx="25" cy="19" r="4" fill="#fffaf1"/><circle cx="40" cy="19" r="4" fill="#fffaf1"/>',
  cups: '<line x1="32" y1="62" x2="32" y2="36" stroke="#8a7a6a" stroke-width="3"/><path d="M31 37 C22 30 12 22 10 14 q5 -3 8 0 t7 0 t7 0 t7 0 t7 0 t8 0 C52 22 42 30 33 37Z" fill="#d48ac3"/>' + [12, 20, 28, 36, 44, 52].map((x) => `<circle cx="${x}" cy="12" r="1.8" fill="#ffb5dd"/>`).join(''),
  tufts: '<line x1="32" y1="62" x2="32" y2="38" stroke="#8a7a6a" stroke-width="3"/>' + [-50, -30, -12, 12, 30, 50].map((a) => { const r = (a * Math.PI) / 180, x = 32 + Math.sin(r) * 20, y = 38 - Math.cos(r) * 22; return `<path d="M32 38 Q${(32 + Math.sin(r) * 10).toFixed(1)} ${(30 - Math.cos(r) * 14).toFixed(1)} ${x.toFixed(1)} ${(y + 6).toFixed(1)}" stroke="#36a0a6" stroke-width="1.6" fill="none" stroke-linecap="round"/><circle cx="${x.toFixed(1)}" cy="${(y + 6).toFixed(1)}" r="2.2" fill="#8dfff1"/>`; }).join(''),
  alien: '<path d="M26 62 C28 50 30 42 29 30 C22 24 16 20 14 14 C24 16 40 16 50 14 C48 20 42 24 35 30 C34 42 36 50 38 62Z" fill="#5a63b8"/>' + [16, 22, 28, 34, 40, 46].map((x) => `<line x1="${x}" y1="15" x2="${x}" y2="22" stroke="#c6cdf5" stroke-width="1"/><circle cx="${x}" cy="23" r="1.3" fill="#e8ecff"/>`).join(''),
  'frond-blades': '<line x1="32" y1="62" x2="32" y2="40" stroke="#8a7a6a" stroke-width="3"/><g transform="translate(32 42) rotate(-40)"><path d="M0 0 C-5 -8 -6 -18 -4 -24 L-6 -30 L-1 -26 L0 -32 L1 -26 L6 -30 L4 -24 C6 -18 5 -8 0 0Z" fill="#e0587c"/><line x1="0" y1="-2" x2="0" y2="-24" stroke="#3fe6f2" stroke-width="0.9"/></g><g transform="translate(32 42) rotate(-14)"><path d="M0 0 C-5 -8 -6 -18 -4 -24 L-6 -30 L-1 -26 L0 -32 L1 -26 L6 -30 L4 -24 C6 -18 5 -8 0 0Z" fill="#e0587c"/><line x1="0" y1="-2" x2="0" y2="-24" stroke="#3fe6f2" stroke-width="0.9"/></g><g transform="translate(32 42) rotate(14)"><path d="M0 0 C-5 -8 -6 -18 -4 -24 L-6 -30 L-1 -26 L0 -32 L1 -26 L6 -30 L4 -24 C6 -18 5 -8 0 0Z" fill="#e0587c"/><line x1="0" y1="-2" x2="0" y2="-24" stroke="#3fe6f2" stroke-width="0.9"/></g><g transform="translate(32 42) rotate(40)"><path d="M0 0 C-5 -8 -6 -18 -4 -24 L-6 -30 L-1 -26 L0 -32 L1 -26 L6 -30 L4 -24 C6 -18 5 -8 0 0Z" fill="#e0587c"/><line x1="0" y1="-2" x2="0" y2="-24" stroke="#3fe6f2" stroke-width="0.9"/></g>',
  'frond-fans': '<line x1="32" y1="62" x2="32" y2="44" stroke="#8a7a6a" stroke-width="3"/><path d="M32 44 L18 22 M32 44 L46 22 M32 44 L32 16 M25 33 L14 30 M39 33 L50 30 M18 22 L12 14 M18 22 L22 12 M46 22 L52 14 M46 22 L42 12 M20 26 L44 26 M16 18 L48 18" stroke="#b05ad0" stroke-width="1.6" fill="none" stroke-linecap="round"/>',
  'frond-antlers': '<line x1="32" y1="62" x2="32" y2="44" stroke="#8a7a6a" stroke-width="3"/><path d="M32 44 L22 30 L16 18 M22 30 L26 16 M32 44 L42 30 L48 18 M42 30 L38 16 M32 44 L32 22" stroke="#ef7a5a" stroke-width="4" fill="none" stroke-linecap="round"/>',
  'frond-lobes': '<line x1="32" y1="62" x2="32" y2="44" stroke="#8a7a6a" stroke-width="3"/><path d="M32 46 C20 40 12 30 12 22 q4 -4 8 0 t8 0 t8 0 t8 0 t8 0 C52 30 44 40 32 46Z" fill="#f08a4a"/>',
  none: '<line x1="32" y1="62" x2="32" y2="18" stroke="#8a7a6a" stroke-width="3" stroke-linecap="round"/>',
};
/* the Second growth tiles: a trunk with its first split, the tree's crown as a soft violet dome, the second growth's sweeps fanning out from the split past it */
const growthIcon = (w, n, bow, col) => '<line x1="32" y1="62" x2="32" y2="34" stroke="#6a4a88" stroke-width="4" stroke-linecap="round"/><ellipse cx="32" cy="24" rx="17" ry="13" fill="#4b5fb4" opacity="0.55"/>'
  + Array.from({ length: n }, (_, i) => { const a = (-75 + (150 * i) / (n - 1)) * Math.PI / 180, ex = 32 + Math.sin(a) * 28, ey = 34 - Math.cos(a) * 28 + Math.abs(Math.sin(a)) * bow, mx = 32 + Math.sin(a) * 16, my = 34 - Math.cos(a) * 20 - 4;
    return `<path d="M32 34 Q${mx.toFixed(1)} ${my.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}" stroke="${col}" stroke-width="${w}" fill="none" stroke-linecap="round"/>`; }).join('') + '<circle cx="32" cy="34" r="2.2" fill="#43f0ff"/>';
const GROWTH_ICON = { none: '<line x1="32" y1="62" x2="32" y2="34" stroke="#6a4a88" stroke-width="4" stroke-linecap="round"/><ellipse cx="32" cy="24" rx="17" ry="13" fill="#4b5fb4" opacity="0.55"/>',
  tubes: growthIcon(2.4, 9, 10, '#d04a74'), fronds: growthIcon(3.4, 7, 8, '#df5579'), streamers: growthIcon(1.4, 9, 16, '#f6a0bc'), plumes: growthIcon(5.5, 5, 4, '#e0709a') };
function paletteThumb(v) { const c = PALETTES[v].cols; return svg(`<rect x="8" y="40" width="48" height="16" rx="3" fill="${c.colBark}"/><rect x="8" y="30" width="48" height="10" fill="${c.colBranch}"/><rect x="8" y="20" width="48" height="10" fill="${c.colCover}"/><rect x="8" y="10" width="24" height="10" fill="${c.colCoverTip}"/><rect x="32" y="10" width="24" height="10" fill="${c.colTip}"/><circle cx="48" cy="15" r="3" fill="${c.colGlow}"/>`); }
export function hybridThumb(slot, v) {
  const k = slot + ':' + v; if (THUMB.has(k)) return THUMB.get(k); let u = null;
  try { u = slot === 'skeleton' ? skeletonThumb(v) : slot === 'covering' ? svg(ICON[v] ?? ICON.none) : slot === 'tips' ? svg(TIP_ICON[v] ?? TIP_ICON.none) : slot === 'palette' ? paletteThumb(v) : slot === 'growth' ? svg(GROWTH_ICON[v] ?? GROWTH_ICON.none) : null; } catch { u = null; }
  THUMB.set(k, u); return u;
}
export const REMIX_SLOTS = [
  { key: 'skeleton', plain: 'Skeleton', words: 'the branch architecture', table: SKELETONS },
  { key: 'covering', plain: 'Covering', words: 'what dresses the limbs', table: COVERINGS },
  { key: 'tips', plain: 'Tips', words: 'what crowns every tip', table: TIPS },
  { key: 'palette', plain: 'Palette', words: 'the colours', table: PALETTES },
  { key: 'growth', plain: 'Second growth', words: 'a second crown grown from the trunk\'s first split', table: GROWTHS },
].map((s) => ({ ...s, options: Object.entries(s.table).map(([v, r]) => [v, r.name]), thumb: (v) => hybridThumb(s.key, v) }));

/** the playground client, decorated: the Remix section first (slot tiles, Cross, Vary), the knobs in Shape, Covering, Colour and Skin, a palette pick bringing its colours */
function decorate(client) {
  const v0 = client.validate; client.validate = (k) => { const v = v0(k); if (k?.knobsV == null && k?.tipBead != null) delete v.knobsV; return resolveKnobs(v); }; client.restore = (kn) => resolveKnobs(overKnobs(HYBRID_DEFAULTS, kn));
  client.groups = [['shape', 'Shape'], ['cover', 'Covering and tips'], ['fronds', 'Fronds'], ['growth', 'Second growth'], ['colour', 'Colour'], ['skin', 'Skin']];
  if(client.schema.reefBody) client.schema.reefBody.when={skeleton:['discL'],tips:Object.keys(TIPS).filter(k=>TIPS[k].reef)};
  if(client.schema.reefWindows) client.schema.reefWindows.when={skeleton:['discL'],tips:Object.keys(TIPS).filter(k=>TIPS[k].reef)};
  for(const key of ['reefLinks','reefVines','reefReach','reefCount','reefSpace']) if(client.schema[key]) client.schema[key].when={tips:Object.keys(TIPS).filter(k=>TIPS[k].reef)};
  const locks=new Set();
  const traits={
    Structure:key=>HYBRID_SCHEMA[key]?.group==='shape'||['seed','skeleton','skelFrom'].includes(key),
    Crowns:key=>['tips','tipSize','tipCount','tipBead','reefSpace','reefReach','reefCount'].includes(key),
    Cover:key=>key==='covering'||(HYBRID_SCHEMA[key]?.group==='cover'&&!traits.Crowns(key)),
    Pigment:key=>key==='palette'||key==='palFrom'||key.startsWith('col'),
    Skin:key=>HYBRID_SCHEMA[key]?.group==='skin',
    Growth:key=>key==='growth'||HYBRID_SCHEMA[key]?.group==='growth'
  };
  const retain=(next,source)=>{
    const out={...next};
    for(const key of Object.keys(source)) for(const group of locks) if(traits[group](key)) out[key]=source[key];
    return out;
  };
  remixClient(client, { slots: REMIX_SLOTS, schema: HYBRID_SCHEMA,
    fix: K=>retain({...K,palFrom:K.palette,skelFrom:K.skeleton,knobsV:'2'},globalThis.PLAYGROUND?.state?.k??{}) });
  client.remix.locks=locks;
  let amount=0.35, lastSeed=null;
  const vary=client.remix.vary;
  client.remix.vary=()=>vary(amount);
  const extra = client.groupExtra;
  client.remix.species = seed => {
    const pg = globalThis.PLAYGROUND;
    if (!pg || !Number.isInteger(seed) || seed < 1 || seed > 9999) return false;
    const before=pg.state, next=client.validate(retain({...before.k,...resolveKnobs(species(seed))},before.k));
    lastSeed=seed;
    pg.sync(next);
    pg.set('seed', next.seed, { commit: true, before });
    return true;
  };
  client.groupExtra = (group, body, k) => {
    extra?.(group, body, k);
    if (group !== 'remix') return;
    const box=document.createElement('div');
    box.className='pg-remix';
    box.innerHTML='<div class="rx-acts"><button type="button" class="ui-btn is-sm">New species</button><input type="number" required min="1" max="9999" aria-label="Species seed" title="Species seed, 1 to 9999" style="width:5em"><button type="button" class="ui-btn is-sm">Grow seed</button></div>';
    const [random,grow]=box.querySelectorAll('button'), input=box.querySelector('input');
    const current=locks.has('Structure')?(lastSeed??k.seed):k.seed;
    input.value=String(current);
    const controls=document.createElement('div');
    controls.className='rx-keep'; controls.style.cssText='display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px 4px;margin:9px 0;font-size:11px';
    const caption=document.createElement('span');
    caption.style.gridColumn='1/-1';
    caption.textContent='Keep';
    controls.append(caption);
    for(const name of Object.keys(traits)) {
      const label=document.createElement('label'), check=document.createElement('input');
      check.type='checkbox'; check.checked=locks.has(name);
      check.onchange=()=>{if(check.checked) locks.add(name);else locks.delete(name);};
      label.append(check,name); controls.append(label);
    }
    const change=document.createElement('label');
    change.className='rx-mix';
    change.innerHTML='<span>Variation</span><input type="range" min="0.05" max="1" step="0.05"><output></output>';
    const range=change.querySelector('input'), readout=change.querySelector('output');
    range.value=String(amount);
    range.oninput=()=>{amount=Number(range.value);readout.value=Math.round(100*amount)+'%';};
    range.oninput();
    box.append(controls,change);
    random.onclick=()=>client.remix.species(1+((current+crypto.getRandomValues(new Uint32Array(1))[0]%9998)%9999));
    grow.onclick=()=>{ if (input.reportValidity()) client.remix.species(input.valueAsNumber); };
    body.prepend(box);
  };
  /* the knobs shown before More: the slots, then the ones that change the look most */
  const MAIN = ['height','reefBody','reefWindows','reefVines','reefLinks', 'levels', 'clearTrunk', 'spread', 'branching', 'droop', 'coverDensity', 'coverLength', 'hang', 'curl', 'tipSize', 'tipCount', 'reefReach', 'reefCount', 'reefSpace', 'growthReach', 'growthSweep', 'growthLeaders', 'colCover', 'colTip', 'colGrowth', 'glow', 'sway'];
  for (const [k, s] of Object.entries(client.schema)) if (s.group !== 'remix') { const i = MAIN.indexOf(k); if (i < 0) delete s.main; else s.main = REMIX_SLOTS.length + i; }
  return client;
}

function entryOf(key, sp) {
  /* every preset with its whole knobs (resolved: today's meaning, its skeleton's clear trunk), so a preset picked on another starter's stage never takes that starter's values for a knob it does not name */
  const R = Object.fromEntries(Object.entries(HYBRID_PRESETS).map(([n, p]) => [n, { ...p, knobs: resolveKnobs(p.knobs) }])), own = { [sp.preset]: R[sp.preset], ...R };
  return {
    meta: { id: key, library: sp.library, name: sp.name, kind: 'component', words: sp.about, tags: sp.tags, realm: 'abstract-organic' },
    schema: HYBRID_SCHEMA, defaults: sp.K, PRESETS: own, roles: {},
    contract: { format: 'recipe-contract/1', reads: [], writes: ['Cd', 'curvature', 'occlusion', 'curveu', 'partId', 'seed', 'uv', 'thick'], knobs: 'schema', materials: { skin: 'alien-sheets/material.js' }, parts: PART_NAMES, uses: ['translucent'], size_m: [2, 16], detail: { far: 'impostor', low: 'level far', mid: 'level mid', hero: 'level full' } },
    build: null,
    geometry: (THREE, K) => hybridGeometry(THREE, overKnobs(sp.K, K), 0),
    levels: (THREE, K) => LEVELS.map((_, i) => hybridGeometry(THREE, overKnobs(sp.K, K), i)),
    stillMaterial: (THREE, TSL, K, o = {}) => madeStill(hybridMaterial(THREE, TSL, overKnobs(sp.K, K), { ...o, still: true })),
    layout: () => [{ at: [0, 0, 0], yaw: 0, scale: 1, knobs: {} }],
    material: (H, K) => { if (H?.renderer) installTest(H); return { mat: hybridMaterial(H.THREE, H.TSL, overKnobs(sp.K, K), { sun: H.SUN }) }; },
    decorate,
    play: 'mesh',
  };
}
export const HYBRID_ELEMENTS = Object.fromEntries(Object.entries(HYBRID_SPECS).map(([key, sp]) => [sp.library, entryOf(key, sp)]));
const crownOf = (K) => (SKELETONS[K.skeleton]?.crown ?? 0.4) * K.spread;
/** the MESH_KINDS rows (coral/members.js wraps each with its mk); member: the item itself, so each starter stands in a carpet's member list */
export const HYBRID_KINDS = Object.fromEntries(Object.entries(HYBRID_SPECS).map(([key, sp]) => [key, {
  library: sp.library, member: sp.library, defaults: sp.K,
  geometry: (THREE, K, lod) => hybridGeometry(THREE, overKnobs(sp.K, K), Math.max(0, (lod | 0) - 1)),
  material: (THREE, TSL, K, o) => hybridMaterial(THREE, TSL, overKnobs(sp.K, K), { sun: o?.sunDir ? { x: o.sunDir[0], y: o.sunDir[1], z: o.sunDir[2] } : undefined, still: true, bakedThick: o?.bakedThick }),
  far: hex(sp.K.colCover), sheet: [2, 16], size: (K) => resolveKnobs(K).height, crownK: (K) => crownOf(resolveKnobs(K)), addKind: 'tree', ...(sp.follow != null ? { follow: sp.follow } : {}), name: sp.name,   /* the coral-tipped spire follows the land on Add; the other starters stand upright */
  words: [sp.words, sp.words + ' tree', 'hybrid tree', 'tendril tree'].filter((w, i, a) => a.indexOf(w) === i),
}]));

/** ?hybridtest=1 on any hybrid tree's playground: every preset at every level */
function installTest(H) {
  try { if (!/[?&]hybridtest=1(&|$)/.test(globalThis.location?.search ?? '') || globalThis.__hybridTest) return; } catch { return; }
  globalThis.__hybridTest = { async run(o = {}) {
    const { THREE, TSL, renderer } = H, scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 1.5, 0.1, 800), rows = [], { meshletMaterialWhy } = await import('../../speed/meshlet-rules.js');
    scene.add(new THREE.HemisphereLight(0xbfd8e0, 0x203030, 1.2)); const sun = new THREE.DirectionalLight(0xffffff, 2.5); sun.position.set(4, 8, 3); scene.add(sun);
    for (const [name, P] of Object.entries(o.sets ?? HYBRID_PRESETS)) {   /* o.sets: other knob sets by name */
      if (o.only && !o.only.includes(name)) continue;
      const K = resolveKnobs(P.knobs), still = hybridMaterial(THREE, TSL, K, { still: true }), hero = hybridMaterial(THREE, TSL, K, {}), row = { preset: name, levels: [] };
      for (let i = 0; i < LEVELS.length; i++) {
        const t1 = performance.now(), g = hybridGeometry(THREE, K, i), buildMs = Math.round(performance.now() - t1), mesh = new THREE.Mesh(g, i === 0 ? hero : still); scene.add(mesh); const r = g.boundingSphere.radius; cam.position.set(r * 1.6, r * 1.1, r * 1.6); cam.lookAt(0, g.boundingSphere.center.y, 0);
        const t0 = performance.now(); let wgsl = null; try { renderer.render(scene, cam); } catch (e) { row.error = String(e?.message ?? e); } const compileMs = Math.round(performance.now() - t0);
        try { const sh = await renderer.debug.getShaderAsync(scene, cam, mesh); wgsl = sh.vertexShader.length + sh.fragmentShader.length; } catch { wgsl = null; }
        const f0 = performance.now(); for (let q = 0; q < 4; q++) renderer.render(scene, cam); await new Promise((res) => requestAnimationFrame(res)); const frameMs = +((performance.now() - f0) / 4).toFixed(2);
        row.levels.push({ level: LEVELS[i].name, tris: g.userData.tris, parts: g.userData.parts, buildMs, compileMs, wgslKB: wgsl ? +(wgsl / 1024).toFixed(1) : null, frameMs, meshlet: meshletMaterialWhy(mesh.material) || 'ok' });
        scene.remove(mesh);
      }
      row.ok = !row.error && row.levels.every((l) => Object.keys(l.parts).length > 0); rows.push(row);
    }
    const out = { ok: rows.every((r) => r.ok), rows }; console.log('[hybridtest]', JSON.stringify(out)); return out;
  } };
}
export { COLOUR_KEYS };
