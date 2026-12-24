// disc-anemone.js: THE DISC ANEMONE. A disc-shaped anemone and mushroom hybrid, 4 to 7 m tall under a 6 to 10 m disc: a fuzzy rim of dense micro-tentacles on a tilted disc, flowing radial ribbons inside it, a central dome of micro-bumps, a thick tapering trunk whose gill folds run up and fan out under the disc to the rim, and sprawling root tendrils that bind it to the ground. One pure-JS builder (no three.js: Node checks, workers and the page all call it) and one opaque material, so it draws on meshlets: - every part is REAL closed geometry seen from its front faces only (the micro-tentacles are small tapered tubes, never cards; nothing is transparent or two sided); - ONE geometry and ONE shader for the whole organism. Everything the shader needs rides in the two numbers a flattened carpet copy keeps (uv): u is the place on the organism's palette strip (five part ramps side by side, base to mid to tip; the strip's alpha is the glow mask), v is the GEOMETRIC curvature measured on the mesh in object space (below 0.5 a hollow or fold, above a ridge), never a screen derivative. Colours, glow and shading knobs move a texture or a uniform: no rebuild, no new pipeline; - the sway is a positionNode on the MOVING version only; create({ still: true }) is the still variation carpets and meshlets take (no positionNode at all). Reuse: the roots are classic-tendril.js's own root builder (tendrilMesh with no filaments, its stem dropped, scaled to this trunk); the light through the thin rim and ribbons is the light-through block (materials/blocks/light-through.js). The coral tendrils (the radial bundle) were measured and left out: 0.5 s a preview and 4.4 s a full build is too slow under a slider. New here: the disc, rim, ribbons, dome and the gilled trunk (nothing in anemone-sweep.js or the coral graph makes a gilled trumpet). meta, schema, PRESETS, DISC_ANEMONE_KNOBS (the menu's form), normalize(params), heightOf(k) build(params, level) -> { pos, nrm, uv, curvature, curveu, part, idx, tris, parts: { name: [triStart, triEnd] }, box, ms } level 'hero' | 'mid' | 'far' paletteData(k) -> Uint8Array (PAL_W x 1 RGBA, sRGB colour + glow mask) paletteAt(data, u) -> [r, g, b, glow] 0..1 (the CPU twin of the shader's lookup) create({ THREE, TSL, renderer, seed, params, wind, level0, still }) -> { object, update(dt, camera), set(params), setLevel(l), stats(), dispose(), userData } (recipe-contract/1) THE SHARED ELEMENT PATH: DISC_ELEMENT is its entry in coral/index.js (the playground's mesh client), discGeometry(THREE, K, lod 1 | 2 | 3) and discMaterial(THREE, TSL, K, { still }) its row in coral/members.js MESH_KINDS (carpets, layers, Add); DISC_DEFAULTS the knobs' defaults. The page check: library.html?play=component-disc-anemone&discanemonetest=1 gives window.__discAnemoneTest.run() (disc-anemone-test.js, mounted by the entry's pageTest).
import { tendrilMesh, tendrilParams } from './classic-tendril.js';
import { translucentNodes } from '../materials/blocks/translucent.js';
import { clusterHead, DISC_PARTS } from './components/cluster-head.js';
import { BRANCH_SCHEMA, isBranched, branchSkeleton, tipPlacements, headBag, matchFoot, decimateBag, tinyTarget, bagOf, mergeHeads, instanceHeads, bagGeometry, branchedHeight, branchedReach, TRUNK_SHARE } from './components/tip-heads.js';
import { branchStem, strandSurface, plainBuilder, tubePath, ribPeak, STRAND_LAYOUT } from './components/strand-bundle.js';
import { skinNodes } from '../materials/blocks/skin.js';
import { noteStill } from './still-maker.js';
import { flagNoRandom } from './norandom.js';
import { coatSkin, macroUniforms, coatKnobs, macroRungs } from '../shading/close-detail.js'; import { livingUniforms, applyLiving, livingLike, livingLean } from '../shading/living-skin.js'; import { newLook, roundRows } from '../shading/look-rounds.js';
import { BREAKUP_SCHEMA, breakupField, surfaceDetail, viewBreakup, seamShift, layerUniforms, sanitizeLayers, shadowLean } from '../shading/breakup.js';
import { tagColours, tierFine } from './play-sections.js';
import { partLookNodes, resolveParts, sanitizePartLook } from '../shading/part-look.js';
import { packScalars } from './components/pack-scalars.js';
import { swayOn } from '../fields/breath.js';

export const meta = { id: 'disc-anemone', label: 'Disc anemone', format: 'recipe-contract/1', tags: ['anemone', 'disc', 'mushroom', 'bioluminescent', 'tentacles', 'ribbons', 'gills', 'roots', 'onyro'] };

/* part: the section a knob belongs to (disc, rim, ribbons, dome, trunk, roots, look, life, motion); the playground's own groups are Shape and Colour (coral/play-mesh.js playSchema), so `group` is left to it */
const plainOf = (k) => k.replace(/([A-Z])/g, ' $1').toLowerCase();
const N_ = (def, min, max, desc, part, o = {}) => ({ type: 'number', default: def, min, max, step: o.step ?? (max - min > 20 ? 1 : max - min > 2 ? 0.05 : 0.01), desc, part, tier: 'more', ...o });
const I_ = (def, min, max, desc, part, o = {}) => ({ type: 'integer', default: def, min, max, step: 1, desc, part, tier: 'more', ...o });
const C_ = (def, desc) => ({ type: 'color', default: def, desc, part: 'colour', tier: 'more' });
const E = { tier: 'essential' };

export const schema = {
  height:         N_(5.5, 4, 7, 'how tall it stands: the trunk rises this high to carry the disc', 'disc', { unit: 'm', ...E, words: ['taller', 'shorter'] }),
  discDiameter:   N_(8, 6, 10, 'how wide the disc is across, rim to rim', 'disc', { unit: 'm', ...E, words: ['wider disc', 'smaller disc'] }),
  tilt:           N_(18, 0, 40, 'how far the disc tips over from level', 'disc', { unit: 'deg', ...E, words: ['more tilted', 'upright'] }),
  tiltDir:        N_(200, 0, 360, 'which way the disc faces when it tips', 'disc', { unit: 'deg' }),
  lean:           N_(0.5, 0, 1, 'how far the trunk leans to carry a tipped disc', 'disc'),
  discCup:        N_(0.1, 0, 0.3, 'how deeply the disc is dished, as a share of its radius', 'disc'),
  discThickness:  N_(0.45, 0.2, 1.2, 'how thick the disc is at its heart', 'disc', { unit: 'm' }),
  rimThickness:   N_(1.3, 0.4, 2.2, 'how fat the fuzzy rim is', 'rim', { unit: 'm', ...E, words: ['fatter rim', 'thin rim'] }),
  rimLumps:       N_(0.5, 0, 1, 'how lumpy and uneven the rim is', 'rim'),
  microDensity:   I_(3200, 300, 6000, 'how many micro-tentacles stand on the rim', 'rim', { ...E, words: ['fuzzier rim', 'sparser fuzz'] }),
  microLength:    N_(0.2, 0.05, 0.5, 'how long a micro-tentacle is', 'rim', { unit: 'm', ...E, words: ['longer fuzz', 'short fuzz'] }),
  microRadius:    N_(0.045, 0.012, 0.08, 'how thick a micro-tentacle is', 'rim', { unit: 'm', step: 0.001 }),
  microCurl:      N_(0.35, 0, 1, 'how much the micro-tentacles curl over', 'rim'),
  ribbonCount:    I_(56, 12, 120, 'how many ribbons flow out from the dome', 'ribbons', { ...E, words: ['more ribbons', 'fewer ribbons'] }),
  ribbonWave:     N_(0.6, 0, 1.5, 'how wavy the ribbons are', 'ribbons', { ...E, words: ['wavier ribbons', 'straight ribbons'] }),
  ribbonWidth:    N_(0.15, 0.04, 0.35, 'how wide a ribbon is', 'ribbons', { unit: 'm', ...E, words: ['wider ribbons', 'fine ribbons'] }),
  ribbonThickness: N_(0.62, 0.25, 1, 'how thick a ribbon is against its width (1 is round)', 'ribbons'),
  ribbonSwirl:    N_(0.35, -1, 1, 'how far the ribbons sweep round the disc like a pinwheel', 'ribbons'),
  ribbonCurl:     N_(0.6, 0, 1.2, 'how tightly the ribbon ends curl near the rim', 'ribbons'),
  ribbonLift:     N_(0.5, 0, 1, 'how much the ribbons pile over one another', 'ribbons'),
  domeSize:       N_(0.75, 0.3, 1.5, 'the radius of the central dome', 'dome', { unit: 'm', ...E, words: ['bigger dome', 'small dome'] }),
  domeHeight:     N_(0.7, 0.3, 1.2, 'how high the dome stands against its radius', 'dome'),
  bumpScale:      N_(0.14, 0.05, 0.4, 'the size of one micro-bump plate on the dome', 'dome', { unit: 'm', ...E, words: ['bigger bumps', 'finer bumps'] }),
  bumpDepth:      N_(0.035, 0, 0.1, 'how deep the grooves between the bumps are', 'dome', { unit: 'm', step: 0.005 }),
  trunkRadius:    N_(0.7, 0.25, 1.2, 'how thick the trunk is', 'trunk', { unit: 'm', ...E, words: ['thicker trunk', 'slender trunk'] }),
  trunkTaper:     N_(0.55, 0, 0.9, 'how much the trunk narrows at its waist', 'trunk', { ...E }),
  gillCount:      I_(44, 12, 96, 'how many gill folds run up the trunk and fan under the disc', 'trunk', { ...E, words: ['more gills', 'fewer gills'] }),
  gillDepth:      N_(0.16, 0, 0.3, 'how deep the gill folds are', 'trunk', { unit: 'm' }),
  gillTwist:      N_(14, -60, 60, 'how far the gills wind round the trunk on the way up', 'trunk', { unit: 'deg' }),
  gillFlare:      N_(0.22, 0.1, 0.4, 'how deep the trumpet under the disc is, as a share of its radius', 'trunk'),
  /* the FLOWING trunk (strand-bundle.js) and the VEINED underside */
  trunkMode:      I_(0, 0, 1, 'a flowing trunk: many thin ribbed stalks rise from a narrow base, run close at the waist, then fan out and meet the disc underside near its rim (0 is the solid gilled trunk)', 'trunk', { words: ['flowing trunk', 'lines flowing to the disc', 'fluted skirt', 'driftwood trunk', 'solid trunk'] }),
  flowCount:      I_(24, 12, 36, 'how many stalks the flowing trunk has', 'trunk', { words: ['more stalks', 'fewer stalks'] }),
  flowFlare:      N_(0.5, 0, 1, 'how thick the stalks grow as they fan out under the disc: 0 thin lines, 1 a ribbed skirt', 'trunk', { words: ['thicker stalks', 'thin lines'] }),
  flowRing:       N_(0.78, 0.6, 0.85, 'where the stalks of the flowing trunk meet the disc: the ring they end on, as a share of the disc radius (towards the rim, so you see between them to the dark underside)', 'trunk', { words: ['stalks to the rim', 'stalks nearer the centre'] }),
  flowWaist:      N_(0.5, 0, 1, 'how far the stalks pinch together low down before they bow out: 0 a loose bundle, 1 a tight waist', 'trunk', { words: ['tighter waist', 'looser bundle'] }),
  stalkTwist:      N_(0.2, -0.3, 0.3, 'how many turns the stalks wind round the trunk on the way up', 'trunk', { words: ['more twist', 'straight stalks'] }),
  underRibs:      I_(0, 0, 48, 'how many raised gill ribs run from the stem out to the rim under the disc (0 is smooth); they carry the ribMask attribute so a shader can light them', 'trunk', { words: ['ribbed underside', 'gill ribs', 'veined cap', 'gills under the cap'] }),
  underRibFork:   N_(0.6, 0, 1, 'how much the under-disc ribs fork towards the rim, like veins: 0 straight, 1 three forks', 'trunk', { words: ['more forking ribs', 'straight ribs'] }),
  underRibHeight: N_(0.5, 0.1, 1, 'how fat the under-disc ribs stand', 'trunk', { words: ['taller ribs', 'low ribs'] }),
  rootsOn:        I_(1, 0, 1, 'the sprawling root tendrils: off builds none (no triangles, no cost)', 'roots', { ...E, toggle: true, words: ['roots on', 'no roots'] }),
  rootCount:      I_(14, 4, 28, 'how many root tendrils sprawl from the foot', 'roots', { ...E, when: { rootsOn: 1 }, words: ['more roots', 'fewer roots'] }),
  rootSpread:     N_(3.6, 1.5, 7, 'how far the roots reach over the ground', 'roots', { unit: 'm', ...E, when: { rootsOn: 1 }, words: ['sprawling roots', 'tight roots'] }),
  rootBranch:     N_(0.6, 0, 1, 'how many of the roots fork', 'roots', { ...E, when: { rootsOn: 1 }, words: ['branching roots'] }),
  rootRadius:     N_(0.2, 0.08, 0.45, 'how thick a root is where it leaves the trunk', 'roots', { unit: 'm', when: { rootsOn: 1 } }),
  rootWave:       N_(0.7, 0, 1.5, 'how much the roots wind over the ground', 'roots', { when: { rootsOn: 1 }, words: ['winding roots', 'straight roots'] }),
  rimBase:        C_('#46764a', 'the rim under the fuzz'),
  rimMid:         C_('#8ab672', 'the body of the micro-tentacles'),
  rimTip:         C_('#c9e8a4', 'the tips of the micro-tentacles'),
  ribbonBase:     C_('#0b4460', 'the ribbons where they leave the dome, and the disc under them'),
  ribbonMid:      C_('#177aa2', 'the body of the ribbons'),
  ribbonTip:      C_('#4cc4da', 'the curled ends of the ribbons'),
  domeBase:       C_('#0c3f74', 'the grooves of the dome'),
  domeMid:        C_('#1a70b4', 'the body of the dome'),
  domeTip:        C_('#62c0ea', 'the crowns of the dome\'s bumps'),
  trunkBase:      C_('#1b5559', 'the foot of the trunk'),
  trunkMid:       C_('#2f9a94', 'the trunk under the disc'),
  trunkTip:       C_('#5e9c70', 'the gills where they reach the rim'),
  rootBase:       C_('#2a7068', 'the roots at the trunk'),
  rootMid:        C_('#4f9273', 'the body of the roots'),
  rootTip:        C_('#9cc79a', 'the root tips'),
  glowColor:      C_('#b4ffd8', 'the colour of the bioluminescent glow'),
  hueShift:       N_(0, -180, 180, 'turns the whole palette round the colour wheel', 'colour', { unit: 'deg', words: ['shift the palette'] }),
  saturation:     N_(1, 0, 1.6, 'how rich the whole palette is', 'colour'),
  brightness:     N_(1, 0.4, 1.6, 'how light the whole palette is', 'colour'),
  glow:           N_(0.8, 0, 4, 'how brightly the rim tips glow (bioluminescence)', 'look', { ...E, words: ['brighter glow', 'dim', 'no glow'] }),
  ribbonGlow:     N_(0.2, 0, 1, 'how much of the glow the ribbons carry', 'look'),
  domeGlow:       N_(0.4, 0, 1, 'how much of the glow the dome\'s bumps carry', 'look'),
  gillGlow:       N_(0.12, 0, 1, 'how much of the glow runs out along the gills', 'look'),
  cavity:         N_(0.6, 0, 1, 'how dark the hollows and folds are (shading by curvature)', 'look'),
  ridgeLight:     N_(0.35, 0, 1, 'how much the ridges and crowns catch the light (shading by curvature)', 'look'),
  roughness:      N_(0.6, 0.1, 1, 'how matt the skin is', 'look'),
  microBump:      N_(0.4, 0, 1, 'the fine skin grain seen close up (fades with distance)', 'look'),
  lightThrough:   N_(0.7, 0, 3, 'how much light comes through the thin rim and ribbons when the sun is behind', 'look'),
  /* the shared colour breakup and soft seams (shading/breakup.js), live uniforms like the rest of Look */
  ...Object.fromEntries(Object.entries(BREAKUP_SCHEMA).map(([k, d]) => [k, N_(d.default, d.min, d.max, d.desc, 'look', { plain: d.plain, live: true })])),
  throughBody:    N_(0, 0, 2, 'the body the light goes through: 0 a thin sheet, 1 a thick body, 2 a far wrap', 'look', { label: 'Body light' }),
  ...roundRows('disc', () => Object.fromEntries(Object.entries(livingLike()).map(([k, d]) => [k, N_(d.default, d.min, d.max, d.desc, 'look', { plain: d.plain, live: true })]))),
  age:            N_(0.4, 0, 1, 'how old it is: an old one droops, dulls and curls more', 'life', { attr: 'age', words: ['older', 'younger'] }),
  health:         N_(1, 0, 1, 'how healthy it is: a sick one loses colour and glow', 'life', { attr: 'health', words: ['healthy', 'sickly'] }),
  sway:           N_(0.35, 0, 1, 'how much it sways in the wind or water (the moving version; 0 is still)', 'motion', { ...E, words: ['sway more', 'still'] }),
  swaySpeed:      N_(0.5, 0.1, 2, 'how fast the sway is', 'motion'),
  flutter:        N_(0.5, 0, 1, 'how much the rim fuzz and ribbon ends flutter', 'motion'),
  seed:           I_(1, 1, 99999, 'seed', 'disc'),
  ...BRANCH_SCHEMA,
};
/* the parts above map to the bar's sections (play-sections.js PART_SECTION: disc Shape, rim and trunk Body, roots Roots, ribbons and dome Crown, look and life Surface, colour Colour, motion Motion). These go to another section than their part: the rim hairs (micro) to Crown, gills and under-ribs to Surface, the colour breakup and the four glow knobs to Colour (Glow heading), age and health a Weathering group in Surface. Eight swatches lead, every other swatch and the expert knobs sit under Fine tuning, nothing waits behind More */
for (const [k, d] of Object.entries(schema)) {
  if (/^micro/.test(k)) schema[k] = { ...d, group: 'crown' };
  else if (/^(gill|underRib)/.test(k) && !/Glow$/.test(k)) schema[k] = { ...d, group: 'surface' };
  else if (k in BREAKUP_SCHEMA || /^(glow|ribbonGlow|domeGlow|gillGlow)$/.test(k)) schema[k] = { ...d, group: 'colour' };
}
const OPEN = 'trunkBase trunkTip rimBase rimTip ribbonBase ribbonTip domeTip glowColor';
for (const k of OPEN.split(' ')) schema[k] = { ...schema[k], tier: 'essential' };
tierFine(schema, 'tiltDir microRadius microCurl ribbonSwirl ribbonLift bumpDepth gillTwist gillFlare flowRing flowWaist stalkTwist underRibFork underRibHeight rootWave swaySpeed trunkMid rimMid ribbonMid domeMid domeBase rootBase rootMid rootTip ' + Object.keys(BREAKUP_SCHEMA).join(' '));
tagColours(schema, { Body: 'trunkBase trunkMid trunkTip rootBase rootMid rootTip', Crown: 'rimBase rimMid rimTip domeBase domeMid domeTip', Tips: 'ribbonBase ribbonMid ribbonTip', Glow: 'glowColor glow ribbonGlow domeGlow gillGlow' });
for (const k of ['age', 'health']) schema[k] = { ...schema[k], sub: 'Weathering', subAt: 5 };
flagNoRandom(schema, 'anemone');
for (const [k, d] of Object.entries(schema)) d.plain ??= plainOf(k);
export const DISC_DEFAULTS = { ...Object.fromEntries(Object.entries(schema).map(([k, d]) => [k, d.default])), partLook: {}, detailLayers: [] };   /* detailLayers: the typed surface layers over the colour breakup, a saved list (shading/detail-layers.js); partLook: each part's saved look, sparse, see shading/part-look.js; not a slider, so not in the schema */

/** the knobs in the menu's form (colours as type 'color'), what the playground and the planner read */
export const DISC_ANEMONE_KNOBS = Object.fromEntries(Object.entries(schema).filter(([k]) => k !== 'seed').map(([k, d]) => [k, d.type === 'color'
  ? { type: 'color', default: d.default, desc: d.desc, tier: d.tier, group: 'colour' }
  : { type: d.type, default: d.default, min: d.min, max: d.max, step: d.step, ...(d.unit ? { unit: d.unit } : {}), desc: d.desc, tier: d.tier, group: d.part, ...(d.words ? { words: d.words } : {}), ...(d.attr ? { attr: d.attr } : {}) }]));

export const PRESETS = {
  upright:       { name: 'Upright', words: ['upright', 'level disc', 'the sheet\'s front view'], knobs: { tilt: 6, lean: 0.3, seed: 3 } },
  tilted:        { name: 'Tilted', words: ['tilted', 'tipped disc', 'the sheet\'s side view'], knobs: { tilt: 28, lean: 0.7, tiltDir: 205, seed: 5 } },
  'small-young': { name: 'Small young', words: ['small', 'young', 'juvenile'], knobs: { height: 4, discDiameter: 6, tilt: 12, rimThickness: 0.9, microDensity: 1800, microLength: 0.16, microRadius: 0.04, ribbonCount: 34, ribbonCurl: 0.35, domeSize: 0.6, trunkRadius: 0.4, trunkTaper: 0.4,
    gillCount: 32, rootCount: 8, rootSpread: 2.4, rootBranch: 0.3, rootRadius: 0.15, age: 0.08, glow: 1.2, brightness: 1.08, seed: 9 } },
  'old-wide':    { name: 'Old wide', words: ['old', 'wide', 'ancient', 'sprawling'], knobs: { height: 6.6, discDiameter: 10, tilt: 14, rimThickness: 1.8, rimLumps: 0.85, microDensity: 4400, microLength: 0.26, microCurl: 0.6, ribbonCount: 88, ribbonWave: 0.9, ribbonCurl: 0.95,
    domeSize: 0.95, bumpScale: 0.18, trunkRadius: 0.95, trunkTaper: 0.7, gillCount: 64, gillDepth: 0.2, rootWave: 1.1, rootCount: 22, rootSpread: 5.6, rootBranch: 0.9, rootRadius: 0.3, age: 0.85, glow: 0.6, seed: 14 } },
  /* COPY TO TIPS: grown up an L-system, a full disc head at the end of every branch */
  branching:     { name: 'Branching', words: ['branching', 'many heads', 'multi-headed', 'grown up a branching stem', 'candelabra', 'bouquet of discs'], knobs: { branching: 1, branchGens: 3, branchSplit: 2, height: 5.5, discDiameter: 7, tilt: 14, microDensity: 2400, seed: 6, branchSeed: 4 } },
  'strand-branching': { name: 'Strand branching', words: ['strand trunk', 'intertwined strands', 'braided stem', 'woven stalks', 'rope of lines'], knobs: { branching: 1, branchGens: 3, branchSplit: 2, strandTrunk: 1, strandCount: 5, strandTwist: 0.4, height: 5.5, discDiameter: 7, tilt: 14, microDensity: 2400, seed: 6, branchSeed: 4 } },
  flowing:       { name: 'Flowing trunk', words: ['flowing trunk', 'many thin stalks', 'waisted bundle', 'driftwood bands', 'twisted ribbed stalks'], knobs: { trunkMode: 1, flowCount: 24, flowFlare: 0.55, stalkTwist: 0.2, height: 6, discDiameter: 8, tilt: 18, seed: 7 } },
  veined:        { name: 'Veined cap', words: ['veined underside', 'gill ribs', 'forking veins', 'ribbed cap', 'radiating gills'], knobs: { underRibs: 28, underRibFork: 0.7, underRibHeight: 0.55, tilt: 22, discDiameter: 8, seed: 8 } },
};

const HEX = /^#[0-9a-f]{6}$/i;
/** fill defaults, clamp numbers to their range, keep hex colours */
export function normalize(params = {}) {
  const out = {};
  for (const [k, d] of Object.entries(schema)) {
    let v = params[k] ?? d.default;
    if (d.type === 'color') v = HEX.test(String(v)) ? String(v).toLowerCase() : d.default;
    else { v = +v; if (!Number.isFinite(v)) v = d.default; v = Math.min(d.max, Math.max(d.min, v)); if (d.type === 'integer') v = Math.round(v); }
    out[k] = v;
  }
  out.partLook = sanitizePartLook(params.partLook, 5);
  out.detailLayers = sanitizeLayers(params.detailLayers);
  return out;
}
/** how tall one stands (what the stage frames and a layer spaces it by) */
export const heightOf = (k = {}) => (isBranched(k) ? Math.max(1, branchedHeight(normalize(k), normalize(k).height * 1.1, normalize(k).height, skelOf(normalize(k)))) : Math.max(1, +(k.height ?? schema.height.default) || 5.5));
/** the stand height and the crown share of a plant, a single head or a branched one (coral/members.js MESH_KINDS size and crownK) */
export const discSize = (K0 = {}) => { const K = normalize(K0); return isBranched(K) ? heightOf(K) : K.height; };
export const discCrownK = (K0 = {}) => { const K = normalize(K0); return isBranched(K) ? branchedReach(K, K.discDiameter / 2, K.height, skelOf(K)) / heightOf(K) : K.discDiameter / 2 / K.height; };
/** the knobs that only move a texture or a uniform (no rebuild) */
export const LIVE_GROUPS = new Set(['colour', 'look', 'motion']);
const isLive = (k) => (LIVE_GROUPS.has(schema[k]?.part) || k === 'health') && k !== 'age';

/* the detail levels by screen size: hero up close, mid, far; a carpet's impostor beyond is the LOD service's (recipe-members.js) */
export const LEVELS = {
  hero: { px: 420, gill: [4, 48, 256], trunk: 22, under: 14, top: [6, 48], rim: [96, 12], micro: 1, microSides: 4, microRows: 3, microFat: 1, ribbon: 1, ribbonSegs: 26, ribbonSides: 6, ribbonFat: 1, dome: [56, 20], roots: 'hero', rootShare: 1 },
  mid:  { px: 110, gill: [2, 24, 96], trunk: 10, under: 7, top: [3, 24], rim: [48, 8], micro: 0.22, microSides: 3, microRows: 2, microFat: 2.1, ribbon: 1, ribbonSegs: 12, ribbonSides: 4, ribbonFat: 1.15, dome: [24, 9], roots: 'near', rootShare: 0.6 },
  far:  { px: 0, gill: [0, 16, 16], trunk: 5, under: 3, top: [2, 12], rim: [20, 5], micro: 0, microSides: 3, microRows: 2, microFat: 1, ribbon: 0.34, ribbonSegs: 5, ribbonSides: 3, ribbonFat: 2.4, dome: [10, 4], roots: 'far', rootShare: 0.3 },
};
export const LEVEL_KEYS = ['hero', 'mid', 'far'];
export const PARTS = ['rim', 'ribbons', 'dome', 'trunk', 'roots'];
const NP = PARTS.length, PART = Object.fromEntries(PARTS.map((p, i) => [p, i]));
export const PAL_BAND = 64, PAL_W = PAL_BAND * NP;

const TAU = Math.PI * 2, DEG = Math.PI / 180;
const cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), sm = (x) => { const t = cl(x); return t * t * (3 - 2 * t); };
const rngOf = (seed) => { let s = (Math.imul(seed | 0, 2654435761) ^ 0x9e3779b9) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const comb = (a, ka, b, kb, c, kc) => [a[0] * ka + b[0] * kb + c[0] * kc, a[1] * ka + b[1] * kb + c[1] * kc, a[2] * ka + b[2] * kb + c[2] * kc];

/* the mesh being made: grids of rows by columns (columns always wrap), each vertex with its place on its part's ramp (t), a curvature bias (b) and, per grid, how much of the measured curvature it takes (geo) */
function mesher() {
  const pos = [], tt = [], bias = [], part = [], idx = [], grids = [], ranges = [];
  let cur = 0;
  const begin = (p) => { if (ranges.length) ranges[ranges.length - 1][2] = idx.length / 3; cur = p; ranges.push([p, idx.length / 3, 0]); };
  const vert = (p, t, b) => { pos.push(p[0], p[1], p[2]); tt.push(t); bias.push(b); part.push(cur); return pos.length / 3 - 1; };
  /* f(k, j) -> [p, t, b]; winding: front faces look along (column direction) x (row direction). o: { wrapRows, flip, capEnd: [p, t, b], geo } */
  function grid(rows, cols, f, o = {}) {
    const base = pos.length / 3;
    for (let k = 0; k < rows; k++) for (let j = 0; j < cols; j++) { const v = f(k, j); vert(v[0], v[1], v[2]); }
    const R = o.wrapRows ? rows : rows - 1;
    for (let k = 0; k < R; k++) { const kn = (k + 1) % rows; for (let j = 0; j < cols; j++) { const jn = (j + 1) % cols, a0 = base + k * cols + j, a1 = base + k * cols + jn, b0 = base + kn * cols + j, b1 = base + kn * cols + jn;
      if (o.flip) idx.push(a0, b0, a1, a1, b0, b1); else idx.push(a0, a1, b0, a1, b1, b0); } }
    if (o.capStart) { const c = vert(o.capStart[0], o.capStart[1], o.capStart[2]); for (let j = 0; j < cols; j++) { const jn = (j + 1) % cols; if (o.flip) idx.push(base + j, base + jn, c); else idx.push(base + jn, base + j, c); } }
    if (o.capEnd) { const c = vert(o.capEnd[0], o.capEnd[1], o.capEnd[2]), r0 = base + (rows - 1) * cols; for (let j = 0; j < cols; j++) { const jn = (j + 1) % cols; if (o.flip) idx.push(r0 + j, c, r0 + jn); else idx.push(r0 + j, r0 + jn, c); } }
    grids.push([base, rows, cols, o.wrapRows ? 1 : 0, o.geo ?? 0]);
  }
  /* triangles made elsewhere (the roots), appended whole */
  function raw(P, I, tOf, bOf) { const base = pos.length / 3; for (let i = 0; i < P.length; i += 3) vert([P[i], P[i + 1], P[i + 2]], tOf(i / 3), bOf(i / 3)); for (let i = 0; i < I.length; i++) idx.push(base + I[i]); return base; }
  return { pos, tt, bias, part, idx, grids, ranges, begin, grid, raw, end: () => { if (ranges.length) ranges[ranges.length - 1][2] = idx.length / 3; } };
}

/** the whole organism as arrays; the foot at the origin, y up, metres */
export function build(params, level = 'hero') {
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0, K = normalize(params), L = LEVELS[level] ?? LEVELS.hero, M = mesher(), rnd = rngOf(K.seed * 13 + 5);
  const Rad = K.discDiameter / 2, a = K.rimThickness / 2, bV = a * 0.8, Rc = Math.max(a * 1.6, Rad - a), tilt = K.tilt * DEG, da = K.tiltDir * DEG, d = [Math.cos(da), 0, Math.sin(da)], st = Math.sin(tilt), ct = Math.cos(tilt);
  /* the disc's frame: N its normal, U the way it faces downhill, W across; a point of the disc is C + (U cos a + W sin a) r + N h */
  const N = [d[0] * st, ct, d[2] * st], U = [d[0] * ct, -st, d[2] * ct], W = cross(N, U);
  const cup = K.discCup * Rad, flare = K.gillFlare * Rad, drop = cup + K.discThickness + flare, sag = K.age * 0.06 * Rad;
  const Cy = Math.max(K.height - bV - Rc * st * 0.5, Rc * st + a + drop * 0.35 + 0.6), off = K.height * 0.35 * st * K.lean, C = [d[0] * off, Cy, d[2] * off];
  const disc = (r, an, h) => comb(U, r * Math.cos(an), W, r * Math.sin(an), N, h).map((v, i) => v + C[i]);
  const hTop = (r) => { const q = r / Rc; return -cup * (1 - q * q) + 0.3 * bV * q * q * q * q - sag * q * q; };
  const domeR = Math.min(K.domeSize, Rc * 0.45);

  /* ---- the trunk and the gilled trumpet under the disc: one skin from the ground to the rim */
  const P3 = sub(C, mul(N, drop)), P1 = [0, Math.max(0.5, 0.42 * P3[1]), 0], P2 = sub(P3, mul(N, 0.38 * K.height)), P0 = [0, 0, 0];
  const bez = (s) => { const q = 1 - s, w0 = q * q * q, w1 = 3 * q * q * s, w2 = 3 * q * s * s, w3 = s * s * s; return [P0[0] * w0 + P1[0] * w1 + P2[0] * w2 + P3[0] * w3, P0[1] * w0 + P1[1] * w1 + P2[1] * w2 + P3[1] * w3, P0[2] * w0 + P1[2] * w1 + P2[2] * w2 + P3[2] * w3]; };
  const rTop = K.trunkRadius * 1.2, rWaist = K.trunkRadius * (1 - 0.55 * K.trunkTaper), rBase = K.trunkRadius * (1.5 + 0.6 * K.trunkTaper);
  const rAt = (s) => (s < 0.45 ? rWaist + (rBase - rWaist) * Math.pow(1 - s / 0.45, 2.2) : rWaist + (rTop - rWaist) * sm((s - 0.45) / 0.55));
  const gSegs = L.gill[0] ? cl(Math.round(K.gillCount * L.gill[0]), L.gill[1], L.gill[2]) : L.gill[1], gAmp = L.gill[0] ? K.gillDepth : 0, twist = K.gillTwist * DEG, nT = L.trunk, nU = L.under;
  const ridge = (an, s) => { const c = 0.5 + 0.5 * Math.cos(K.gillCount * (an + twist * s)); return c * c - 0.3; };
  const flow = K.trunkMode === 1 && level !== 'far', ribsOn = K.underRibs > 0 && level !== 'far';
  M.begin(PART.trunk);
  const rowAt = (k, j) => {
    const an = (j / gSegs) * TAU;
    if (k <= nT) {
      const s = k / nT, c = bez(s), T = norm(sub(bez(Math.min(1, s + 0.01)), bez(Math.max(0, s - 0.01)))), Uk = norm(sub(U, mul(T, dot(U, T)))), Wk = cross(T, Uk), g = gAmp * (0.25 + 0.75 * s) * sm(s / 0.06 + 0.3) * ridge(an, s), r = rAt(s) + g;
      return [comb(Uk, r * Math.cos(an), Wk, r * Math.sin(an), c, 1), 0.5 * s, 0];
    }
    const u = (k - nT) / nU, r = rTop + (Rc - rTop) * Math.pow(u, 1.3), h = -drop * Math.pow(1 - u, 2.4) - 0.45 * bV * u - sag * u * u, g = gAmp * (1 - 0.6 * u * u * u) * ridge(an, 1), w = sm(u * 1.5);
    return [disc(r + g * (1 - w), an, h - g * w), 0.5 + 0.5 * u, 0];
  };
  if (flow) M.grid(nU + 1, gSegs, (k, j) => rowAt(k + nT, j), { geo: 2.6, capStart: [P3, 0.5, -0.6] });
  else M.grid(nT + 1 + nU, gSegs, rowAt, { geo: 2.6, capStart: [[0, 0, 0], 0, -0.6] });
  /* the underside as a surface: a point at (u, an), and the way out of the body there */
  const under = (u, an) => { const r = rTop + (Rc - rTop) * Math.pow(u, 1.3), h = -drop * Math.pow(1 - u, 2.4) - 0.45 * bV * u - sag * u * u; return disc(r, an, h); };
  /* the FLOWING trunk: many thin ribbed stalks that rise from a narrow base, run touching low down (welded where they meet, never crossing), pinch at a waist, then bow out as SEPARATE stalks with gaps between them and meet the disc on a ring near the rim (flowRing) */
  let flowMesh = null;
  if (flow) {
    const hero = level === 'hero', nF = hero ? K.flowCount : Math.min(K.flowCount, 16), tauC = 0.5, sb = plainBuilder(), fl = K.flowFlare, rib = hero ? { fn: (ph) => { const c = 0.5 + 0.5 * Math.cos(ph); return c * c - 0.3; }, depth: Math.min(0.3, 0.12 + 0.8 * K.gillDepth), count: 3 } : null;
    if (rib) rib.fmax = ribPeak(rib.fn);
    const SW = 0.62, sw = bez(SW), Tw = norm(sub(bez(SW + 0.01), bez(SW - 0.01))), Rg = cl(K.flowRing, 0.6, 0.85) * Rc, uT = Math.pow(Math.max(0, (Rg - rTop) / (Rc - rTop)), 1 / 1.3), pinch = K.flowWaist;
    const trunkPt = (q, an) => { const sq = q * SW, c = bez(sq), T = norm(sub(bez(Math.min(1, sq + 0.01)), bez(Math.max(0, sq - 0.01)))), Uk = norm(sub(U, mul(T, dot(U, T)))), Wk = cross(T, Uk), r = rAt(sq) * (1 - 0.4 * pinch * sm(q)); return comb(Uk, r * Math.cos(an), Wk, r * Math.sin(an), c, 1); };
    const at = (tau, j) => {
      const an = (TAU * j) / nF + TAU * K.stalkTwist * Math.min(1, tau / tauC);
      if (tau <= tauC) return { c: trunkPt(tau / tauC, an), hint: comb(U, -Math.sin(an), W, Math.cos(an), [0, 0, 0], 0) };
      const p = (0.985 * (tau - tauC)) / (1 - tauC), A = trunkPt(1, an), Tp = add(under(uT, an), mul(N, 0.04)), dist = Math.hypot(...sub(Tp, A)), B1 = add(A, mul(Tw, 0.45 * dist)), B2 = sub(Tp, mul(N, 0.4 * dist)), q = 1 - p, c = [0, 1, 2].map((k) => A[k] * q * q * q + 3 * B1[k] * q * q * p + 3 * B2[k] * q * p * p + Tp[k] * p * p * p);
      return { c, hint: comb(U, -Math.sin(an), W, Math.cos(an), [0, 0, 0], 0) };
    };
    strandSurface(sb, { n: nF, steps: hero ? 30 : 18, layout: STRAND_LAYOUT[hero ? 0 : 1], at, rib,
      want: (tau, half) => { const u = Math.max(0, (tau - tauC) / (1 - tauC)), fm = (0.2 + 0.25 * fl) * (hero ? 1 : 0.9), ft = 0.45 + 0.35 * fl, base = 1 - (1 - fm) * sm(u * 3), f = base + (ft - base) * sm((u - 0.45) / 0.55); return Math.max(0.012, Math.min(half * f, 0.1 + 0.14 * fl, half)); },
      t: (tau) => (tau <= tauC ? 0.5 * (tau / tauC) : 0.5 + (0.5 * (tau - tauC)) / (1 - tauC)) });
    for (let i = 1; i < sb.pos.length; i += 3) if (sb.pos[i] < 0) sb.pos[i] = 0;
    M.raw(sb.pos, sb.idx, (v) => sb.tt[v], () => 0.12); flowMesh = { pos: sb.pos, idx: sb.idx };
  }
  /* the VEINED underside: raised gill ribs from the stem to the rim, each forking towards the rim like a vein; a fork's children stay inside the parent's sector (so no two ribs ever cross); every rib vertex carries ribMask 1, the skin 0 */
  let ribRange = null, ribMesh = null;
  if (ribsOn) {
    const hero = level === 'hero', n = hero || K.underRibs <= 24 ? K.underRibs : Math.round(K.underRibs / 2), G = Math.min(hero ? 3 : 1, Math.round(K.underRibFork * 3)), sides = hero ? 6 : 4, sb = plainBuilder(), FORK = [0.3, 0.52, 0.74], U1 = 0.97, h = K.underRibHeight, tree = []; let root = 0;
    const outward = (u, an) => { const e = 0.012, du = sub(under(Math.min(1, u + e), an), under(Math.max(0, u - e), an)), da = sub(under(u, an + e), under(u, an - e)), nr = norm(cross(du, da)); return dot(nr, N) > 0 ? mul(nr, -1) : nr; };
    const grow = (aFrom, aTo, uFrom, g, sec) => {
      const uTo = g < G ? FORK[g] : U1, steps = Math.max(2, Math.round((uTo - uFrom) * (hero ? 18 : 6))), pts = [], rad = [];
      for (let i = 0; i <= steps; i++) { const q = i / steps, u = uFrom + (uTo - uFrom) * q, an = aFrom + (aTo - aFrom) * sm(q), rr = rTop + (Rc - rTop) * Math.pow(u, 1.3), ar = Math.max(0.008, h * 0.25 * rr * sec * (0.9 - 0.25 * u)); pts.push(add(under(u, an), mul(outward(u, an), ar * 0.35))); rad.push(ar * (1 - 0.15 * q)); }
      const sp = tubePath(sb, pts, rad, sides, (i) => 0.5 + 0.5 * (uFrom + ((uTo - uFrom) * i) / steps)); for (let v = sp.first; v < sp.last; v++) tree[v] = root;
      if (g < G) { for (const sg of [-1, 1]) grow(aTo, aTo + (sg * sec) / 4, uTo, g + 1, sec / 2); }
    };
    for (let i = 0; i < n; i++) { const an0 = ((i + 0.5) * TAU) / n; root = i; grow(an0, an0, 0.06, 0, TAU / n); }
    ribRange = M.raw(sb.pos, sb.idx, (v) => sb.tt[v], () => 0.3); ribMesh = { pos: sb.pos, idx: sb.idx, tree, from: ribRange, count: sb.pos.length / 3 };
  }

  /* ---- the top of the disc under the ribbons (dished; the dome covers its heart, the rim its edge) */
  M.begin(PART.ribbons);
  { const [nR, nS] = L.top, rIn = domeR * 0.5; M.grid(nR + 1, nS, (k, j) => { const r = rIn + (Rc - rIn) * (k / nR), an = (j / nS) * TAU; return [disc(r, an, hTop(r)), 0.02 + 0.1 * (k / nR), -0.55 + 0.2 * Math.cos(K.ribbonCount * an)]; }, { flip: true }); }

  /* ---- the ribbons: flattened tubes flowing out from the dome, waving, sweeping round, their ends curling near the rim */
  { const n = Math.max(3, Math.round(K.ribbonCount * L.ribbon)), segs = L.ribbonSegs, sides = L.ribbonSides, rr = rngOf(K.seed * 13 + 7), rOut = Math.max(domeR * 1.6, Rc - a * 0.9), curl = K.ribbonCurl * (1 + 0.4 * K.age);
    for (let i = 0; i < n; i++) {
      const a0 = ((i + 0.5 + (rr() - 0.5) * 0.7) / n) * TAU, r0 = domeR * (0.7 + 0.22 * rr()), r1 = rOut * (0.62 + 0.42 * rr()), sg = rr() < 0.78 ? 1 : -1, ph = rr() * TAU, fq = 1.1 + 0.9 * rr(), layer = rr(), w0 = K.ribbonWidth * (0.6 + 0.4 * rr()) * L.ribbonFat;
      const cs = [], ws = [], len = (r1 - r0) * (1 + 0.25 * K.ribbonWave); let x = r0 * Math.cos(a0), y = r0 * Math.sin(a0);
      for (let k = 0; k <= segs; k++) { const q = k / segs, e = Math.max(0, (q - 0.68) / 0.32), r = Math.min(rOut, Math.hypot(x, y)), an = Math.atan2(y, x), w = w0 * (0.6 + 0.4 * sm(q * 5)) * (1 - 0.55 * q * q);
        cs.push(disc(r, an, hTop(r) + w * K.ribbonThickness * 0.5 + w0 * K.ribbonLift * layer * 1.6 * (0.25 + 0.75 * Math.sin(Math.PI * q)))); ws.push(w);
        const hd = an + K.ribbonSwirl * 0.9 + K.ribbonWave * 0.9 * Math.sin(q * TAU * fq + ph) * (0.3 + 0.7 * q) + sg * curl * 4.4 * e * e, ds = (len / segs) * (1 - 0.5 * e); x += Math.cos(hd) * ds; y += Math.sin(hd) * ds; const rr2 = Math.hypot(x, y); if (rr2 > rOut) { x *= rOut / rr2; y *= rOut / rr2; } }
      const tip = add(cs[segs], mul(sub(cs[segs], cs[segs - 1]), 0.35));
      M.grid(segs + 1, sides, (k, j) => { const T = norm(sub(cs[Math.min(segs, k + 1)], cs[Math.max(0, k - 1)])), A = norm(cross(N, T)), th = (j / sides) * TAU, w = ws[k] * 0.5, sn = Math.sin(th);
        return [comb(A, w * Math.cos(th), N, w * K.ribbonThickness * sn, cs[k], 1), 0.05 + 0.95 * Math.pow(k / segs, 1.4), sn * 0.55 - 0.1]; }, { capEnd: [tip, 1, 0.6] });
    } }

  /* ---- the central dome: a low dome of plates with grooves between them (a cell pattern on the sphere, real displaced geometry) */
  M.begin(PART.dome);
  { const [nLon, nLat] = L.dome, D0 = disc(0, 0, hTop(0) - 0.02), bd = domeR * K.domeHeight, nf = Math.round(cl((TAU * domeR * domeR) / (K.bumpScale * K.bumpScale), 6, 360)), fr = rngOf(K.seed * 13 + 11), F = [], cell = Math.sqrt(TAU / nf);
    for (let i = 0; i < nf; i++) { const z = 1 - (i + 0.5) / nf * 0.98, r = Math.sqrt(Math.max(0, 1 - z * z)), an = i * 2.39996 + fr() * 0.9; F.push([r * Math.cos(an), r * Math.sin(an), z + (fr() - 0.5) * cell * 0.5]); }
    const plate = (v) => { let f1 = 9, f2 = 9; for (let i = 0; i < nf; i++) { const q = F[i], dd = Math.hypot(v[0] - q[0], v[1] - q[1], v[2] - q[2]); if (dd < f1) { f2 = f1; f1 = dd; } else if (dd < f2) f2 = dd; } return sm((f2 - f1) / (cell * 0.55)); };
    const at = (v) => { const pl = level === 'far' ? 0.6 : plate(v), k = 1 + (K.bumpDepth * (pl - 0.4)) / domeR; return [comb(U, v[0] * domeR * k, W, v[1] * domeR * k, N, v[2] * bd * k).map((x, i) => x + D0[i]), 0.12 + 0.55 * pl + 0.33 * Math.max(0, v[2]), (pl - 0.6) * 0.7]; };
    M.grid(nLat, nLon, (k, j) => { const la = -0.18 + (Math.PI / 2 - 0.06 + 0.18) * (k / (nLat - 1)), an = (j / nLon) * TAU; return at([Math.cos(la) * Math.cos(an), Math.cos(la) * Math.sin(an), Math.sin(la)]); }, { capEnd: at([0, 0, 1]), geo: 1.4 }); }

  /* ---- the rim: a lumpy ring, and on it the micro-tentacles (small tapered tubes with club tips, real geometry) */
  M.begin(PART.rim);
  { const [nMaj, nTube] = L.rim, p1 = rnd() * TAU, p2 = rnd() * TAU, fuzz = L.micro ? 1 : 1 + (K.microLength * 0.55) / a;
    const lump = (ph, ps) => 1 + K.rimLumps * 0.12 * (Math.sin(ph * 7 + p1) * 0.5 + Math.sin(ph * 13 + p2) * 0.3 + Math.sin(ps * 3 + ph * 5) * 0.2);
    const er = (ph) => comb(U, Math.cos(ph), W, Math.sin(ph), N, 0);
    M.grid(nMaj, nTube, (k, j) => { const ph = (k / nMaj) * TAU, ps = (j / nTube) * TAU, e = er(ph), lu = lump(ph, ps) * fuzz, q = comb(e, Rc + a * Math.cos(ps) * lu, N, -bV * Math.sin(ps) * lu - sag, C, 1);
      return [q, L.micro ? 0.14 + 0.2 * (lu - 0.85) : 0.5 + 0.2 * Math.sin(ph * 29 + ps * 5), L.micro ? -0.3 : 0.1]; }, { wrapRows: true, geo: 1.2 });
    const n = Math.round(K.microDensity * L.micro), mr = rngOf(K.seed * 13 + 17), sides = L.microSides, rows = L.microRows, droop = K.age * 0.45, tR = rows === 3 ? [0.3, 0.6, 0.88] : [0.35, 0.8], bR = rows === 3 ? [-0.7, -0.1, 0.5] : [-0.5, 0.4], fR = rows === 3 ? [0, 0.5, 0.88] : [0, 0.85], wR = rows === 3 ? [1, 0.72, 0.85] : [1, 0.8];
    for (let i = 0; i < n; i++) {
      const ph = mr() * TAU, ps0 = mr() * TAU, keep = mr(), len = K.microLength * (0.55 + 0.75 * mr()), r0 = K.microRadius * (0.75 + 0.5 * mr()) * L.microFat, jx = mr() - 0.5, jy = mr() - 0.5, jz = mr() - 0.5, sg = mr() < 0.5 ? -1 : 1;
      const ps = Math.cos(ps0) < -0.35 && keep > 0.45 ? ps0 + Math.PI : ps0, e = er(ph), et = comb(U, -Math.sin(ph), W, Math.cos(ph), N, 0), lu = lump(ph, ps);
      const nr = norm(comb(e, Math.cos(ps) / a, N, -Math.sin(ps) / bV, e, 0)), p0 = comb(e, Rc + a * Math.cos(ps) * lu, N, -bV * Math.sin(ps) * lu - sag, C, 1);
      const dir = norm([nr[0] + jx * 0.7 + N[0] * 0.15, nr[1] + jy * 0.7 + N[1] * 0.15 - droop, nr[2] + jz * 0.7 + N[2] * 0.15]), cu = mul(et, sg * K.microCurl * len);
      let A = cross(dir, et); if (Math.hypot(A[0], A[1], A[2]) < 0.05) A = cross(dir, N); A = norm(A); const B = cross(dir, A);
      const cOf = (f) => [p0[0] + dir[0] * len * f + cu[0] * f * f * 0.45 - nr[0] * r0 * 0.4 * (1 - f), p0[1] + dir[1] * len * f + cu[1] * f * f * 0.45 - nr[1] * r0 * 0.4 * (1 - f), p0[2] + dir[2] * len * f + cu[2] * f * f * 0.45 - nr[2] * r0 * 0.4 * (1 - f)];
      M.grid(rows, sides, (k, j) => { const th = (j / sides) * TAU, c = cOf(fR[k]), r = r0 * wR[k]; return [comb(A, r * Math.cos(th), B, r * Math.sin(th), c, 1), tR[k], bR[k]]; }, { capEnd: [cOf(1), 1, 0.9] });
    } }

  /* ---- the roots: classic-tendril.js's own root builder (no filaments, its stem dropped), a few crowns turned round the foot and scaled to this trunk */
  M.begin(PART.roots);
  if (K.rootsOn >= 1) { const total = Math.max(1, Math.round(K.rootCount * L.rootShare)), per = L.roots === 'hero' ? 10 : L.roots === 'near' ? 4 : 3, calls = Math.ceil(total / per), S = K.rootRadius / 0.11, reach = K.rootSpread;
    for (let c = 0; c < calls; c++) {
      const nr = Math.min(per, total - c * per), TP = tendrilParams({ height: 4, stemRadius: 0.1, thicken: 1, roots: nr, rootSpread: cl(reach / (S * 3.6), 0.1, 1.2), rootBranch: K.rootBranch, filaments: 0, sCurve: 0, tilt: 0, variety: 0.22, sway: 0 });
      const tm = tendrilMesh(TP, K.seed * 31 + c * 7 + 1, L.roots), from = tm.info.stemTris[1] * 3, yaw = (c / calls) * TAU + 0.4, cy = Math.cos(yaw), sy = Math.sin(yaw), map = new Map(), P = [], I = [];
      for (let i = from; i < tm.idx.length; i++) { const v = tm.idx[i]; let q = map.get(v); if (q === undefined) { q = P.length / 3; map.set(v, q); const x = tm.pos[v * 3] * S, y = tm.pos[v * 3 + 1] * S, z = tm.pos[v * 3 + 2] * S; const xr = x * cy - z * sy, zr = x * sy + z * cy, rr3 = Math.hypot(xr, zr), dl = K.rootWave * 0.22 * Math.sin((rr3 / reach) * TAU * 1.3 + c * 2.1 + Math.atan2(zr, xr) * 2) * sm(rr3 / (reach * 0.3)), cd = Math.cos(dl), sd = Math.sin(dl), lift = K.rootRadius * 2.4 * Math.pow(Math.max(0, 1 - rr3 / (rBase * 2.4)), 2); P.push(xr * cd - zr * sd, y + lift, xr * sd + zr * cd); } I.push(q); }
      M.raw(P, I, (v) => cl(Math.hypot(P[v * 3], P[v * 3 + 2]) / (reach * 1.15)), () => 0);
    } }
  M.end();

  /* ---- normals, then the curvature: measured on the mesh where the form is real (gills, dome plates, rim lumps), the part's own where it is a thin tube */
  const nv = M.pos.length / 3, pos = new Float32Array(M.pos), idx = new Uint32Array(M.idx), nrm = new Float32Array(nv * 3);
  for (let f = 0; f < idx.length; f += 3) { const i0 = idx[f] * 3, i1 = idx[f + 1] * 3, i2 = idx[f + 2] * 3, ux = pos[i1] - pos[i0], uy = pos[i1 + 1] - pos[i0 + 1], uz = pos[i1 + 2] - pos[i0 + 2], vx = pos[i2] - pos[i0], vy = pos[i2 + 1] - pos[i0 + 1], vz = pos[i2 + 2] - pos[i0 + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; nrm[i0] += nx; nrm[i0 + 1] += ny; nrm[i0 + 2] += nz; nrm[i1] += nx; nrm[i1 + 1] += ny; nrm[i1 + 2] += nz; nrm[i2] += nx; nrm[i2 + 1] += ny; nrm[i2 + 2] += nz; }
  for (let i = 0; i < nrm.length; i += 3) { const l = Math.hypot(nrm[i], nrm[i + 1], nrm[i + 2]) || 1; nrm[i] /= l; nrm[i + 1] /= l; nrm[i + 2] /= l; }
  const curvature = new Float32Array(nv); for (let i = 0; i < nv; i++) curvature[i] = M.bias[i];
  for (const [base, rows, cols, wrap, geo] of M.grids) {
    if (!geo) continue;
    for (let k = 0; k < rows; k++) for (let j = 0; j < cols; j++) {
      const i = base + k * cols + j, ks = [wrap ? (k + rows - 1) % rows : Math.max(0, k - 1), wrap ? (k + 1) % rows : Math.min(rows - 1, k + 1)], q = [base + k * cols + (j + 1) % cols, base + k * cols + (j + cols - 1) % cols, base + ks[0] * cols + j, base + ks[1] * cols + j];
      let lx = 0, ly = 0, lz = 0, len = 0; for (const o of q) { const dx = pos[o * 3] - pos[i * 3], dy = pos[o * 3 + 1] - pos[i * 3 + 1], dz = pos[o * 3 + 2] - pos[i * 3 + 2]; lx += dx; ly += dy; lz += dz; len += Math.hypot(dx, dy, dz); }
      if (len > 1e-9) curvature[i] = cl(M.bias[i] - geo * 4 * (lx * nrm[i * 3] + ly * nrm[i * 3 + 1] + lz * nrm[i * 3 + 2]) / len, -1, 1);
    }
  }
  const uv = new Float32Array(nv * 2), curveu = new Float32Array(nv), part = new Float32Array(nv);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < nv; i++) { const t = cl(M.tt[i]); curveu[i] = t; part[i] = M.part[i]; uv[i * 2] = (M.part[i] + 0.03 + 0.94 * t) / NP; uv[i * 2 + 1] = 0.5 + 0.5 * curvature[i];
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  const parts = {}; for (const [p, s, e] of M.ranges) { const nm = PARTS[p]; parts[nm] = parts[nm] ? [Math.min(parts[nm][0], s), Math.max(parts[nm][1], e), parts[nm][2] + (e - s)] : [s, e, e - s]; }
  let ribMask = null; if (K.underRibs > 0) { ribMask = new Float32Array(nv); if (ribMesh) ribMask.fill(1, ribMesh.from * 1, ribMesh.from + ribMesh.count); }
  return { pos, nrm, uv, curvature, curveu, part, ribMask, flowMesh, ribMesh, idx, tris: idx.length / 3, verts: nv, parts, box: { min: [x0, y0, z0], max: [x1, y1, z1] }, level, frame: { C, N, U, W, Rc, a }, ms: Math.round((typeof performance !== 'undefined' ? performance.now() : 0) - t0) };
}

/* ---------------------------------------------------------------- the palette strip: five part ramps side by side (sRGB), the glow mask in alpha */
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
function hsvShift(c, hue, sat, val) {
  const mx = Math.max(c[0], c[1], c[2]), mn = Math.min(c[0], c[1], c[2]), dl = mx - mn; let h = 0;
  if (dl > 1e-6) h = mx === c[0] ? ((c[1] - c[2]) / dl) % 6 : mx === c[1] ? (c[2] - c[0]) / dl + 2 : (c[0] - c[1]) / dl + 4;
  h = (((h / 6 + hue / 360) % 1) + 1) % 1; const s = cl((mx > 1e-6 ? dl / mx : 0) * sat), v = cl(mx * val), i = Math.floor(h * 6), f = h * 6 - i, p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
  return [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][i % 6];
}
const toLin = (v) => Math.pow(v, 2.2), toSrgb = (v) => Math.pow(cl(v), 1 / 2.2);
/** the parts as the Part look block reads them (shading/part-look.js): attribute part, ramp curveu; each part's default gradient is its palette ramp (base, mid, tip after the age, health, hue and brightness knobs), so the block adds nothing until a part is edited */
const RAMP_PREFIX = ['rim', 'ribbon', 'dome', 'trunk', 'root'], toHexS = (lin) => '#' + lin.map((v) => Math.round(255 * toSrgb(v)).toString(16).padStart(2, '0')).join('');
export const DISC_PART_LOOK = {
  parts: PARTS.map((name, i) => ({ id: name, name: name.charAt(0).toUpperCase() + name.slice(1), part: i, attribute: 'part', ramp: 'curveu' })),
  defaultStops: (K0, i) => { const K = normalize(K0), sat = K.saturation * (1 - 0.35 * K.age) * (0.55 + 0.45 * K.health), val = K.brightness * (1 - 0.14 * K.age), n = RAMP_PREFIX[i], c = ['Base', 'Mid', 'Tip'].map((x) => toHexS(hsvShift(hexRgb(K[n + x]), K.hueShift, sat, val).map(toLin)));
    return [[0, c[0]], [0.5, c[1]], [1, c[2]]]; },
  toShader: (h) => hexRgb(h).map(toLin),
};
export function paletteData(params) {
  const K = normalize(params), out = new Uint8Array(PAL_W * 4), sat = K.saturation * (1 - 0.35 * K.age) * (0.55 + 0.45 * K.health), val = K.brightness * (1 - 0.14 * K.age);
  const ramp = (n) => ['Base', 'Mid', 'Tip'].map((s) => hsvShift(hexRgb(K[n + s]), K.hueShift, sat, val).map(toLin)), R = [ramp('rim'), ramp('ribbon'), ramp('dome'), ramp('trunk'), ramp('root')];
  const glowOf = [(t) => Math.pow(sm((t - 0.5) / 0.42), 1.5), (t) => K.ribbonGlow * (0.1 + 0.55 * t), (t) => K.domeGlow * 0.7 * sm((t - 0.3) / 0.6), (t) => K.gillGlow * 0.6 * sm((t - 0.45) / 0.5), () => 0];
  for (let p = 0; p < NP; p++) for (let i = 0; i < PAL_BAND; i++) {
    const t = cl((i + 0.5) / PAL_BAND, 0, 1), [b, m, e] = R[p], f = t < 0.5 ? sm(t / 0.5) : sm((t - 0.5) / 0.5), c0 = t < 0.5 ? b : m, c1 = t < 0.5 ? m : e, o = (p * PAL_BAND + i) * 4;
    for (let c = 0; c < 3; c++) out[o + c] = Math.round(255 * toSrgb(c0[c] + (c1[c] - c0[c]) * f));
    out[o + 3] = Math.round(255 * cl(glowOf[p](t)));
  }
  return out;
}
/** the CPU twin of the shader's lookup: linear rgb and the glow mask at u */
export function paletteAt(data, u) { const x = cl(u) * PAL_W - 0.5, i0 = cl(Math.floor(x), 0, PAL_W - 1), i1 = Math.min(PAL_W - 1, i0 + 1), f = cl(x - i0), o = [0, 0, 0, 0];
  for (let c = 0; c < 4; c++) { const v0 = data[i0 * 4 + c] / 255, v1 = data[i1 * 4 + c] / 255; o[c] = c < 3 ? toLin(v0) + (toLin(v1) - toLin(v0)) * f : v0 + (v1 - v0) * f; } return o; }
/** the CPU twin of the shader's colour: albedo and emission from uv and the look knobs (the test's still and the Library colours read it) */
export function shadeAt(K, data, u, v) { const p = paletteAt(data, u), c = v * 2 - 1, ridge = Math.max(0, c), hollow = Math.max(0, -c), k = 1 - hollow * K.cavity + ridge * K.ridgeLight, g = hexRgb(K.glowColor).map(toLin), e = p[3] * K.glow * (0.5 + 0.5 * K.health) * (0.75 + 0.5 * ridge);
  return { albedo: [p[0] * k, p[1] * k, p[2] * k], emissive: [g[0] * e, g[1] * e, g[2] * e] }; }

/*
 * what the tracer's material table reads (pathtrace/bvh.js ptMaterialOf). The colour is made in the shader on
 * three's white, and the roughness in a node over three's default 1, so the trace bounced white off the anemones and gave them no sheen; the table now has the palette's mean colour
 * (every part's ramp, the ridges' lift and the cavities' dark on average) and the skin's roughness. Drawing is unchanged (colorNode and roughnessNode win)
 */
function traceHint(mat, K, data) {
  const s = [0, 0, 0], n = 64; for (let i = 0; i < n; i++) { const p = shadeAt(K, data, (i + 0.5) / n, 0.5); for (let c = 0; c < 3; c++) s[c] += p.albedo[c]; }
  mat.userData.albedoHint = s.map((v) => +Math.min(0.9, v / n).toFixed(4)); mat.roughness = Math.min(1, Math.max(0.08, K.roughness)); return mat;
}
/* ---------------------------------------------------------------- the material: one for the whole organism, opaque and one sided */
function makeMaterial(env, K, o = {}) {
  const { THREE, TSL } = env, { uniform, texture, uv, vec2, vec3, float, positionLocal, positionWorld, normalLocal, cameraPosition, transformNormalToView, normalize: nz, sin, cos, clamp, smoothstep, floor, fract, length } = TSL;
  const mat = new THREE.MeshStandardNodeMaterial({ metalness: 0 }); mat.name = 'disc-anemone' + (o.still ? '-still' : ''); if (o.still) noteStill(mat);
  const data = paletteData(K), tex = new THREE.DataTexture(data, PAL_W, 1, THREE.RGBAFormat); tex.colorSpace = THREE.SRGBColorSpace; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.needsUpdate = true;
  const U = { cavity: uniform(K.cavity), ridge: uniform(K.ridgeLight), rough: uniform(K.roughness), glow: uniform(K.glow * (0.5 + 0.5 * K.health)), glowCol: uniform(new THREE.Color(K.glowColor)), bump: uniform(K.microBump * 0.35), bumpFreq: uniform(140), bumpFar: uniform(Math.max(6, K.height * 2.2)),
    time: uniform(0), sway: uniform(K.sway), flutter: uniform(K.flutter * 0.05), wind: uniform(new THREE.Vector3(1, 0, 0.3).normalize()), tall: uniform(Math.max(1, K.height)), bkSize: uniform(Math.max(0.05, K.height)), bkSeed: uniform(K.seed), ...Object.fromEntries(Object.keys(BREAKUP_SCHEMA).map((k) => [k, uniform(K[k])])) };
  /* the seams between the five parts cross-fade along a warped line: near a band's edge the palette is read a little way into its neighbour, moved by the seam noise */
  const st = uv(), bandPos = st.x.mul(NP), edgeD = TSL.min(fract(bandPos), float(1).sub(fract(bandPos))), nearEdge = float(1).sub(smoothstep(0, 0.2, edgeD));
  const fresh = newLook('disc');   /* the coat waits for the disc's own round */
  const bkField = breakupField(TSL, { THREE, size: U.bkSize, seed: U.bkSeed, U, ...(fresh ? { lean: livingLean(TSL) } : {}) }), seamMove = seamShift(TSL, bkField).mul(U.partSoft).mul(0.12 / NP).mul(nearEdge), pal = texture(tex, vec2(st.x.add(seamMove), 0.5)), curv = st.y.mul(2).sub(1).toVar(), ridge = curv.max(0).toVar(), hollow = curv.negate().max(0).toVar();
  const PL = partLookNodes(TSL, THREE, { part: TSL.attribute('part', 'float'), s: TSL.attribute('curveu', 'float'), along: TSL.attribute('curveu', 'float'), creases: hollow, edge: TSL.pow(float(1).sub(TSL.abs(TSL.dot(TSL.normalWorld, nz(cameraPosition.sub(positionWorld))))), 3), field: bkField, nParts: NP, toShader: DISC_PART_LOOK.toShader }); PL.set(resolveParts(DISC_PART_LOOK, K));   /* the Part look block: every part's gradient, noise, bump, glow and seam as uniform arrays */
  /* the one surface engine (breakup.js surfaceDetail): layer 0 the twelve breakup sliders as before, then the saved typed layers (none by default: the colour is layer 0's exactly) */
  /* R6: the layers compile only when some are saved (has); the first layer added rebuilds the material once (playground rekey, create().set), later edits move uniforms */
  const has = (K.detailLayers?.length ?? 0) > 0, DL = has ? layerUniforms(TSL, THREE, K.detailLayers) : null, V = nz(cameraPosition.sub(positionWorld));
  const SD = surfaceDetail(TSL, pal.rgb.add(PL.delta), { field: bkField, U, ribs: { coord: TSL.atan(TSL.positionGeometry.z, TSL.positionGeometry.x).div(Math.PI * 2), freq: 28 }, THREE, L: DL, along: TSL.attribute('curveu', 'float'), yN: clamp(TSL.positionGeometry.y.div(U.bkSize), 0, 1), cavity: hollow, facing: TSL.abs(TSL.dot(TSL.normalWorld, V)) }), tinted = SD.colour;
  const base = tinted.mul(float(1).sub(hollow.mul(U.cavity)).add(ridge.mul(U.ridge))).toVar();
  mat.colorNode = base; shadowLean(TSL, mat);   /* the shadow shader without the colour and its layers */
  mat.roughnessNode = clamp(has ? U.rough.add(hollow.mul(0.25)).sub(ridge.mul(0.2)).add(SD.rough) : U.rough.add(hollow.mul(0.25)).sub(ridge.mul(0.2)), 0.08, 1);
  const coatOf = (k) => coatKnobs('disc', { own: k, accent: k.glowColor, off: { curve: k.cavity === 0 && k.ridgeLight === 0, glow: k.glow === 0, film: k.breakIri === 0, bump: k.microBump === 0, through: k.lightThrough === 0 } }), CK = coatOf(K), isP = (i) => TSL.step(TSL.abs(TSL.attribute('part', 'float').sub(i)), 0.5), isPlate = isP(1).mul(TSL.step(TSL.attribute('curveu', 'float'), 0.13)).toVar() /* the floor under the ribbons (curveu 0.02 to 0.12): one wide dish, no fold of its own, and dull, or its cells shine like scratches */, MC = macroUniforms(TSL, THREE, CK), LVC = livingUniforms(TSL, CK), LS = !fresh ? null : coatSkin(TSL, THREE, { U: MC.U, L: LVC.U, rungs: uniform(macroRungs(K.height)), uv: vec2(TSL.atan(TSL.positionGeometry.z, TSL.positionGeometry.x).div(Math.PI * 2), TSL.attribute('curveu', 'float')), occ: float(1).sub(hollow), on: livingLean(TSL), size: U.bkSize, along: TSL.attribute('curveu', 'float'), bend: curv.mul(float(1).sub(isPlate.mul(0.8))), dry: isPlate.mul(0.75), thin: ridge.mul(0.5).add(pal.a), vary: isPlate.mul(0.2).add(isP(1).add(isP(0)).mul(TSL.attribute('curveu', 'float').sub(0.3).mul(0.5).add(bkField.fine.r.mul(1.2)))).sub(isP(3).mul(smoothstep(0.7, 1, TSL.attribute('curveu', 'float'))).mul(0.8)), sheet: isP(1), gel: isP(0).mul(0.8).add(isP(2).mul(0.6)) });
  let em = ((g) => (LS ? g.mul(LS.lit) : g))(U.glowCol.mul(pal.a.mul(U.glow).mul(ridge.mul(0.5).add(0.75)))).add(PL.glow).add(PL.highlight), through = null;
  /*
 * the light through is lit by every light (colour, shadow) and the sky instead of emission from the block's fixed 40/55 degree sun; the glow faces the eye, the
 * palette's colour at the rims; the palette's curvature (uv.y) feeds the skin. The palette glow (pal.a) stays emission: a light of its own
 */
  if (o.lightThrough !== false) { try { through = translucentNodes({ THREE, TSL }, { mode: K.throughBody, strength: K.lightThrough, thinness: 0.62, wrap: 0.35, variation: 0.3, scale: 1.5 }, { edge: ridge, thick: o.bakedThick ? TSL.attribute('thick', 'float') : clamp(ridge, 0, 1).oneMinus() });
    skinNodes({ THREE, TSL }, { skinCurve: 0.3, ...(o.skin ?? {}) }, { block: through, base, scale: LS ? TSL.max(pal.a.mul(0.6).add(0.4), LS.scale.mul(0.5)) : pal.a.mul(0.6).add(0.4), curvature: curv, rimK: 0, keepColour: true, ...(LS ? { living: LS } : {}) }).install(mat); } catch (e) { through = null; console.warn('[disc anemone] light-through left out:', e?.message ?? e); } }
  if (LS?.glow) em = em.add(LS.glow.mul(U.glow.min(1)));
  mat.emissiveNode = em.add(viewBreakup(TSL, tinted, { field: bkField, U }));   /* 441 review: facing, rim and iridescence ride on the paint, never in the colour */
  traceHint(mat, K, data);
  /* the skin grain: an analytic gradient of a small sine lattice in object space (no screen derivatives), gone past a few heights away */
  const q = positionLocal.mul(U.bumpFreq).toVar(), g = vec3(cos(q.x).mul(sin(q.y)).mul(sin(q.z)), sin(q.x).mul(cos(q.y)).mul(sin(q.z)), sin(q.x).mul(sin(q.y)).mul(cos(q.z)));
  const fade = float(1).sub(smoothstep(U.bumpFar.mul(0.25), U.bumpFar, length(cameraPosition.sub(positionWorld))));
  mat.normalNode = transformNormalToView(nz(normalLocal.add(((dn) => dn.mul(TSL.min(float(1), float(0.8).div(TSL.max(TSL.length(dn), 1e-4)))))(g.mul(U.bump.mul(fade)).add(PL.bump.mul(fade))))));   /* the layers' relief is not routed here: three builds the normal in its own scope, so reading SD.height would emit the layer loop a second time (detail-layers.js) */
  if (LS) { applyLiving(TSL, mat, LS); mat.aoNode = LS.ao; } shadowLean(TSL, mat);
  if (!o.still) {
    /* the sway (the moving version only): the whole body bends with height, the rim fuzz and the ribbon ends flutter a little on top */
    const ph = U.time, y = clamp(positionLocal.y.div(U.tall), 0, 1.4), bend = y.mul(y).mul(U.sway).mul(U.tall).mul(0.05), beat = sin(ph).mul(0.6).add(sin(ph.mul(0.37).add(1.3)).mul(0.4));
    const band = st.x.mul(NP), soft = float(1).sub(clamp(floor(band).sub(1), 0, 1)), fl = sin(ph.mul(2.3).add(positionLocal.x.mul(1.7)).add(positionLocal.z.mul(1.3))).mul(fract(band)).mul(soft).mul(U.sway).mul(U.flutter).mul(U.tall);
    mat.positionNode = positionLocal.add(U.wind.mul(beat.mul(bend)).add(normalLocal.mul(fl)).mul(swayOn(TSL)));   /* at rest for a Library picture and under reduced motion */
  }
  const setLook = (k) => { U.cavity.value = k.cavity; U.ridge.value = k.ridgeLight; U.rough.value = k.roughness; U.glow.value = k.glow * (0.5 + 0.5 * k.health); U.glowCol.value.set(k.glowColor); U.bump.value = k.microBump * 0.35; U.sway.value = k.sway; U.flutter.value = k.flutter * 0.05; for (const bk of Object.keys(BREAKUP_SCHEMA)) U[bk].value = k[bk]; { const c = coatOf(k); MC.set(c); LVC.set(c); } DL?.set(k.detailLayers); U.bkSize.value = Math.max(0.05, k.height); U.bkSeed.value = k.seed;
    through?.set?.({ strength: k.lightThrough, mode: k.throughBody }); PL.set(resolveParts(DISC_PART_LOOK, k)); tex.image.data.set(paletteData(k)); tex.needsUpdate = true; traceHint(mat, k, tex.image.data); };
  return { mat, U, tex, PL, setLook, has, dispose: () => { tex.dispose(); mat.dispose(); } };
}

/* ---------------------------------------------------------------- the shared element path (coral/index.js CORAL_ELEMENTS, coral/members.js MESH_KINDS) */
function toGeometry(THREE, b) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(b.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(b.nrm, 3)); g.setAttribute('uv', new THREE.BufferAttribute(b.uv, 2));
  /* the shared attribute names (sdk/src/attrs/registry.js): curvature, curveu (how far along its part, base 0 to tip 1); the part of each vertex and each part's triangle range in userData */
  g.setAttribute('curvature', new THREE.BufferAttribute(b.curvature, 1)); g.setAttribute('curveu', new THREE.BufferAttribute(b.curveu, 1)); g.setAttribute('part', new THREE.BufferAttribute(b.part, 1));
  if (b.ribMask) g.setAttribute('ribMask', new THREE.BufferAttribute(b.ribMask, 1));
  packScalars(THREE, g);   /* the scalars share one vertex buffer (8 a draw) */
  g.setIndex(new THREE.BufferAttribute(b.idx, 1)); g.boundingBox = new THREE.Box3(new THREE.Vector3(...b.box.min), new THREE.Vector3(...b.box.max)); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
  g.userData = { level: b.level, parts: b.parts, partNames: PARTS, tris: b.tris, ms: b.ms, verts: b.verts };
  return g;
}
/*
 * ---------------------------------------------------------------- COPY TO TIPS: grown up an L-system, a full head at the end of every branch (components/tip-heads.js; knob branching, off by default)
 * The head is THIS recipe's own build (hero, mid or far by its screen size) with its sprawling roots left off and its foot at the origin; the stem wears the trunk's ramp of the same palette strip
 * (one geometry, one material, one shader: the carpets and meshlets take it as before). Merged for the one-mesh route (discGeometry: carpets, layers, Add); instanced in create() (one geometry a level, N copies).
 */
const HEAD_CACHE = new Map();
const headKey = (K, li) => li + '|' + Object.keys(schema).filter((k) => schema[k].part !== 'branch' && !isLive(k)).map((k) => K[k]).join(',');
/** the head at level li (0 hero, 1 mid, 2 far) as a bag, roots cropped, foot at the origin: { bag, foot } (cached) */
export function discHead(K0, li, count = 1) {
  const K = normalize(K0); if (isBranched(K) && K.branchCluster === 1) return clusterHead(K, li, { layout: 'strip', np: NP, stripPart: DISC_PARTS, height: K.discDiameter * 0.5, extra: K.underRibs > 0 ? { ribMask: 0 } : {} }, count);
  if (li >= 3) { const far = discHead(K, 2), tg = tinyTarget(count), k3 = headKey(K, 3) + '|' + tg; let h3 = HEAD_CACHE.get(k3); if (!h3) { h3 = { ...far, bag: decimateBag(far.bag, tg), dropped: null }; HEAD_CACHE.set(k3, h3); } return h3; }
  const key = headKey(K, li); let h = HEAD_CACHE.get(key);
  if (!h) { const b = build(K, LEVEL_KEYS[li]); h = headBag(bagOf(b.verts, { position: { w: 3, data: b.pos }, normal: { w: 3, data: b.nrm }, uv: { w: 2, data: b.uv }, curvature: { w: 1, data: b.curvature }, curveu: { w: 1, data: b.curveu }, part: { w: 1, data: b.part }, ...(b.ribMask ? { ribMask: { w: 1, data: b.ribMask } } : {}) }, b.idx), { partAttr: 'part', drop: [PART.roots] }); if (li > 0) h = matchFoot(h, discHead(K, 0)); if (HEAD_CACHE.size > 12) HEAD_CACHE.delete(HEAD_CACHE.keys().next().value); HEAD_CACHE.set(key, h); }
  return h;
}
/** what the skeleton needs of the head: its foot radius and yaw-free cover (the spread keeps the heads apart) */
const skelOf = (K) => { const h = discHead(K, 0); return { footR: h.foot.radius, shape: h.shape }; };
/** the plan of a branched plant at level li: the stem bag, the placements, and (heads(lv)) each head level's bag */
export function branchedPlan(K0, li = 0) {
  const K = normalize(K0), t0 = typeof performance !== 'undefined' ? performance.now() : 0, h0 = discHead(K, 0), skel = branchSkeleton(K, { trunkLen: K.height * TRUNK_SHARE, seed: K.seed, footR: h0.foot.radius, shape: h0.shape }), places = tipPlacements(skel, K);
  const tt = (t) => Math.max(0, Math.min(1, t)), rib = { count: K.gillCount, depth: Math.min(0.3, 0.6 * K.gillDepth / K.trunkRadius), fn: (ph) => { const c = 0.5 + 0.5 * Math.cos(ph); return c * c - 0.3; }, twist: K.gillCount * K.gillTwist * DEG * 0.5 };
  const stem = branchStem(skel, K, { level: li, rib, fill: (t) => ({ uv: [(PART.trunk + 0.03 + 0.94 * tt(t)) / NP, 0.5], curvature: [0], curveu: [tt(t)], part: [PART.trunk], ...(K.underRibs > 0 ? { ribMask: [0] } : {}) }) }, discHead(K, li));
  return { K, skel, places, stem, heads: (lv, n = places.length) => discHead(K, lv, n), level: li, t0 };
}
/** the one-geometry form: stem and every head merged, each head at the level its size asks for */
export function branchedMesh(K0, level = 'hero') {
  const li = Math.max(0, LEVEL_KEYS.indexOf(level)), P = branchedPlan(K0, li), M = mergeHeads(P.stem.bag, P.places, li, P.heads);
  return { ...M, stemTris: P.stem.tris, places: P.places, skel: P.skel, level, ms: Math.round((typeof performance !== 'undefined' ? performance.now() : 0) - P.t0) };
}
/** one level as a geometry: lod 1 hero, 2 mid, 3 far (0 reads as hero) */
export const discGeometry = (THREE, K, lod = 1) => {
  const lv = LEVEL_KEYS[Math.max(0, Math.min(2, (lod || 1) - 1))];
  if (!isBranched(K)) return toGeometry(THREE, build(K, lv));
  const m = branchedMesh(K, lv); return packScalars(THREE, bagGeometry(THREE, m.bag, { level: lv, tris: m.tris, partNames: PARTS, branched: { heads: m.heads, stemTris: m.stemTris, levels: m.levels } }));
};
/** the material: still by default (what carpets, far copies and meshlets take); { still: false } the moving one, which sways when Sway is above 0 */
export function discMaterial(THREE, TSL, K0, o = {}) { const K = normalize(K0), still = o.still !== false || K.sway <= 0, M = makeMaterial({ THREE, TSL }, K, { still, bakedThick: o.bakedThick }); Object.defineProperty(M.mat.userData, 'disc', { value: M, enumerable: false, configurable: true, writable: true });
  /* the playground's live knobs (playground.js client.live -> play-mesh.js): the colour breakup and the part looks move uniforms on this material, never a rebuild; non-enumerable, they hold nodes */
  Object.defineProperty(M.mat.userData, 'breakup', { value: { U: M.U, has: M.has, set: (k = {}) => M.setLook(normalize(k)) }, enumerable: false, configurable: true });   /* has: whether this shader carries the surface layers (play-mesh rekey) */
  Object.defineProperty(M.mat.userData, 'partLook', { value: { highlight: (i) => M.PL.setHighlight(i), parts: DISC_PART_LOOK }, enumerable: false, configurable: true });
  return M.mat; }   /* the handle holds the material, so it is not enumerable: three's Material.copy JSON-copies userData, and r187's meshlet pipeline clones every material it draws */
export const DISC_PRESETS = Object.fromEntries(Object.values(PRESETS).map((p) => [p.name, { knobs: p.knobs, about: p.words.join(', ') }]));
/** the playground's entry (coral/index.js): one element on the stage, every knob a slider, the sheet's four variations as presets; the moving material, its time fed by the test or the stage */
export const DISC_ELEMENT = {
  meta: { id: 'disc-anemone', library: 'component-disc-anemone', name: 'Disc anemone', kind: 'component', words: 'A disc-shaped anemone and mushroom hybrid 4 to 7 m tall: a fuzzy glowing rim of micro-tentacles on a tilted disc, flowing wavy ribbons inside it, a central dome of micro-bumps, a thick gilled trunk fanning out under the disc, on sprawling root tendrils.', tags: ['anemone', 'disc anemone', 'mushroom', 'onyro', 'abstract organic', 'alien', 'underwater', 'bioluminescent', 'micro-tentacles', 'ribbons', 'gills', 'roots', 'teal', 'moss green'], realm: 'abstract-organic' },
  schema, defaults: DISC_DEFAULTS, PRESETS: DISC_PRESETS, roles: { rim: schema.rimMid.default, ribbons: schema.ribbonMid.default, dome: schema.domeMid.default, trunk: schema.trunkMid.default, roots: schema.rootMid.default, glow: schema.glowColor.default },
  contract: { format: 'recipe-contract/1', reads: [], writes: ['curvature', 'curveu', 'part', 'uv', 'ribMask'], knobs: 'schema', materials: { skin: 'disc-anemone' }, parts: PARTS, uses: ['light-through', 'classic-tendril roots'], size_m: [4, 7], detail: { far: 'impostor', low: 'level far', mid: 'level mid', hero: 'level hero' } },
  build: null,
  geometry: (THREE, K) => discGeometry(THREE, K, 1),
  levels: (THREE, K) => [1, 2, 3].map((l) => discGeometry(THREE, K, l)),
  stillMaterial: (THREE, TSL, K) => discMaterial(THREE, TSL, K, { still: true }),
  layout: () => [{ at: [0, 0, 0], yaw: 0, scale: 1, knobs: {} }],
  material: (H, K) => { const mat = discMaterial(H.THREE, H.TSL, K, { still: false }), U = mat.userData.disc.U, k = normalize(K), t0 = typeof performance !== 'undefined' ? performance.now() : 0;
    /* the sway's clock: the material's own (no stage hook needed), read once a frame as the mesh is drawn */
    return { mat, attach: (m) => { if (!mat.positionNode) return; const prev = m.onBeforeRender; m.onBeforeRender = function (...a) { U.time.value = ((performance.now() - t0) / 1000) * (0.6 + 1.6 * k.swaySpeed); prev?.apply(this, a); }; } }; },
  play: 'mesh', partLook: DISC_PART_LOOK, extraKnobs: ['partLook', 'detailLayers'],
  pageTest: (H, client) => import('./disc-anemone-test.js').then((m) => m.install(H, client)).catch((e) => console.warn('[discanemonetest]', e?.message ?? e)),
};

/** recipe-contract/1: one disc anemone. still: true is the still variation (no positionNode: what carpets and meshlets take); level0 locks a level ('hero' | 'mid' | 'far', 'low' reads as far) */
export function create({ THREE, TSL, renderer = null, seed = 1, params = {}, wind = null, level0 = null, still = false, lightThrough = true } = {}) {
  let K = normalize({ ...params, seed: params.seed ?? seed });
  /* the still variation: asked for (a carpet member, a meshlet copy), or simply Sway at 0 */
  const forced = !!still || params.still === true, object = new THREE.Group(); object.name = 'Disc anemone';
  let isStill = forced || K.sway <= 0, M = makeMaterial({ THREE, TSL }, K, { still: isStill, lightThrough });
  const geos = {}, built = {};
  const lock0 = level0 === 'low' ? 'far' : LEVEL_KEYS.includes(level0) ? level0 : null; let lock = lock0, level = lock ?? 'hero', t = 0, buildMs = 0;
  const geoOf = (lv) => {
    if (geos[lv]) return geos[lv];
    const b = build(K, lv), g = toGeometry(THREE, b); buildMs = b.ms; built[lv] = { tris: b.tris, verts: b.verts, ms: b.ms, parts: Object.fromEntries(Object.entries(b.parts).map(([n, r]) => [n, r[2]])) };
    return (geos[lv] = g);
  };
  const mesh = new THREE.Mesh(isBranched(K) ? new THREE.BufferGeometry() : geoOf(level), M.mat); mesh.name = 'disc-anemone'; mesh.castShadow = true; mesh.receiveShadow = true; object.add(mesh);
  /* COPY TO TIPS (branching 1): the stem is one mesh and the heads ONE InstancedMesh a level (the head's own geometry, never copied); the single mesh above then stays hidden */
  let br = null, hgeos = [];
  const layBranched = () => {
    br?.dispose(); br = null; for (const g of hgeos) g?.dispose(); hgeos = [];
    mesh.visible = !isBranched(K); if (mesh.visible) { if (mesh.geometry !== geos[level]) mesh.geometry = geoOf(level); return; }
    const li = Math.max(0, LEVEL_KEYS.indexOf(level)), P = branchedPlan(K, li), stemG = bagGeometry(THREE, P.stem.bag, { level, partNames: PARTS, tris: P.stem.tris }), hg = hgeos, headGeo = (lv) => (hg[lv] ??= bagGeometry(THREE, P.heads(lv).bag, { level: LEVEL_KEYS[Math.min(2, lv)] }));
    br = instanceHeads(THREE, stemG, P.places, li, headGeo, M.mat, 'disc-anemone'); object.add(br.group);
    const tris = P.stem.tris + br.counts.reduce((n, c, lv) => n + (c ? c * (P.heads(lv).bag.idx.length / 3) : 0), 0);
    built[level] = { tris, heads: P.places.length, drawCalls: 1 + br.meshes.length, headLevels: br.counts.slice(), stemTris: P.stem.tris, ms: Math.round((typeof performance !== 'undefined' ? performance.now() : 0) - P.t0) }; buildMs = built[level].ms;
  };
  if (isBranched(K)) layBranched();
  const attrs = () => ({ seed: K.seed, age: K.age, health: K.health, growth: 1, height: K.height });
  object.userData.attrs = attrs(); object.userData.recipe = meta.id; object.userData.still = isStill;
  const show = (lv) => { if (isBranched(K)) { if (lv === level && br) return; level = lv; layBranched(); return; } if (lv === level && mesh.geometry === geos[lv]) return; level = lv; mesh.geometry = geoOf(lv); };
  const C0 = new THREE.Vector3(), E0 = new THREE.Vector3(), S0 = new THREE.Vector3();
  const handle = {
    object, params: K, still: isStill,
    update(dt = 0.016, camera = null) {
      if (!isStill) { t += Math.min(0.1, dt) * (0.6 + 1.6 * K.swaySpeed); M.U.time.value = t; const w = typeof wind === 'function' ? wind() : null; if (w && (w.x || w.z)) { const l = Math.hypot(w.x, w.z) || 1; M.U.wind.value.set(w.x / l, 0, w.z / l); M.U.sway.value = K.sway * (0.4 + 0.6 * Math.min(1, l)); } }
      if (lock || !camera?.projectionMatrix) return;
      /* the level by screen size, with a tenth of slack so it does not flicker on a line */
      object.getWorldPosition(C0); camera.getWorldPosition(E0); const s = object.getWorldScale(S0).y, d = Math.max(0.1, C0.distanceTo(E0)), vh = renderer?.domElement?.height || 1080, px = (Math.max(K.height, K.discDiameter) * s * camera.projectionMatrix.elements[5] * vh) / (2 * d), hp = LEVELS.hero.px, mp = LEVELS.mid.px;
      const want = px >= hp * 1.1 ? 'hero' : px < mp * 0.9 ? 'far' : level === 'hero' && px < hp * 0.9 ? 'mid' : level === 'far' && px >= mp * 1.1 ? 'mid' : level;
      if (want !== level) show(want);
    },
    set(p = {}) {
      const next = normalize({ ...K, ...p }), shape = Object.keys(schema).some((k) => next[k] !== K[k] && !isLive(k)); K = next; handle.params = K; M.setLook(K); M.U.tall.value = Math.max(1, K.height); object.userData.attrs = attrs();
      const stillNow = forced || K.sway <= 0;
      if (stillNow !== isStill || (K.detailLayers.length > 0) !== M.has) { const old = M;   /* the first surface layer (or the last removed) re-keys the shader once */ isStill = stillNow; M = makeMaterial({ THREE, TSL }, K, { still: isStill, lightThrough }); mesh.material = M.mat; if (br) { br.stem.material = M.mat; for (const m of br.meshes) m.material = M.mat; } handle.material = M.mat; handle.uniforms = M.U; handle.still = isStill; object.userData.still = isStill; old.dispose(); }
      if (shape) { for (const lv of Object.keys(geos)) { geos[lv].dispose(); delete geos[lv]; delete built[lv]; } layBranched(); }
      return handle;
    },
    setPalette() { return handle; },
    setLevel(lv) { lock = lv == null ? lock0 : lv === 'low' ? 'far' : LEVEL_KEYS.includes(lv) ? lv : lock; if (lock) show(lock); return handle; },
    instances() { return handle; },
    stats: () => ({ level, tris: built[level]?.tris ?? 0, levels: { ...built }, parts: PARTS, buildMs, still: isStill, material: M.mat.name }),
    uniforms: M.U, material: M.mat, mesh,
    dispose() { br?.dispose(); for (const g of hgeos) g?.dispose(); for (const g of Object.values(geos)) g.dispose(); M.dispose(); object.removeFromParent(); },
  };
  return handle;
}

