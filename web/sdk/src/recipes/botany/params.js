// Parameters of the botany recipes in the shape the recipe preset model (sdk/src/presets/presets.js, the Recipe lab) expects: Two recipes: 'botany-tree' (a tree of a species, with dials for the architecture and the foliage) and 'botany-flower' (flowers.js). A species fixes the architecture; the dials move it. Most dials are multipliers or offsets around the species (1 / 0 = as the species is); height, clear trunk, colours and the autumn colour are absolute and default to the species' own.
import { SPECIES, SPECIES_ORDER, NAMES } from './species.js';
import { hasForm, TREE_OWN } from './forms.js';
import { livedOurs, lendDefaults } from './lived.js';
import { UNDER_VARIANTS } from './under-canopy.js';
import { COUNTRY_VARIANTS } from './countryside.js';   /* the countryside's young, mature and old */
import { mixHex } from './math.js';
import { columnR } from './colonize.js';
import { toAlbedo, rgbOf, lumaOf, hueOf, satOf } from '../fit-stats.js';
import { mulberry32Raw } from '../../attrs/noise.js';
import { flagNoRandom } from '../norandom.js';

const G = { shape: 'Shape', foliage: 'Detail', colour: 'Colour', motion: 'Motion', light: 'Light' };
const num = (def, min, max, desc, group, extra = {}) => ({ type: 'number', default: def, min, max, desc, group, ...extra });
const col = (def, desc, group = 'Colour') => ({ type: 'color', default: def, desc, group });

/*
 * the crown knob runs to 3.5 (the grove field tree collapsed at 4); up to 2 every engine draws exactly as before (saved scenes and presets unchanged), past 2 the crown keeps
 * widening at a steady rate. ours-broad: a clustered broadleaf widens half as fast past 1.3 (the old green-on-green fit), the grove engine held 1.6 from 1.6 to 2. One function, so the route's
 * record width can read the same figure: crownDrawn(crown, engine) -> the width multiple the tree draws at.
 */
export function crownDrawn(c, engine = 'grove') {
  c = +c || 1; const past = Math.max(0, c - 2);
  if (engine === 'grove') return Math.min(Math.max(c, 0.6), 1.6) + past * 0.8;
  if (engine === 'ours-broad') return (c > 1.3 ? 1.3 + (Math.min(c, 2) - 1.3) * 0.5 : c) + past;
  return c;
}

export const TREE_SCHEMA = {
  species: { type: 'string', enum: [...SPECIES_ORDER], default: 'oak', desc: 'Which tree', group: 'Shape', vary: 0 },
  /* which engine draws it: auto (the grove engine for the species that have it, ours for the rest), grove, or ours */
  engine: { type: 'string', enum: ['auto', 'grove', 'ours'], enumFor: (p) => (SPECIES[p?.species]?.oursNot ? ['auto', 'grove'] : ['auto', 'grove', 'ours']), default: 'auto', desc: 'Which engine draws the tree: auto, the grove engine (the trees pack), or ours', group: 'Shape', vary: 0, tier: 'more', plain: 'tree engine', words: ['grove engine', 'our trees', 'the old trees'] },
  height: num(13, 0.2, 30, 'Height of the mature tree or shrub', 'Shape', { unit: 'm', vary: 0.25 }),
  crown: num(1, 0.4, 3.5, 'Crown width (1 = the species; past 2 a broad parkland crown, the broadleaves above all: 2 draws as before, 3.5 about 1.75 times as wide; vary 0.25 keeps the old spread over the wider range)', 'Shape', { vary: 0.25, tier: 'essential', plain: 'crown width', words: ['wider crown', 'spreading', 'broad crown', 'parkland tree', 'narrow crown'] }),
  taper: num(1, 0.3, 2.5, 'How fast a columnar crown closes to its tip (cypress)', 'Shape', { vary: 0.3 }),
  widest: num(0.35, 0.1, 0.7, 'Where a columnar crown is widest, as a share of its height (cypress)', 'Shape', { vary: 0.3 }),
  trunk: num(0.3, 0, 0.8, 'Clear trunk: the share of the trunk bare of branches', 'Shape', { vary: 0.35 }),
  girth: num(1, 0.5, 2, 'Trunk and limb thickness', 'Shape', { vary: 0.35 }),
  gnarl: num(1, 0, 2.5, 'Wander, twist and fluting of the trunk (a cypress: how tufted, twisted and bent its flame)', 'Shape', { vary: 0.5 }),
  branchAngle: num(0, -25, 25, 'Branch angle from the trunk (degrees added to the species)', 'Shape', { unit: 'deg', vary: 0.5 }),
  droop: num(0, -1, 2, 'Branches and twigs droop (positive) or reach up (negative)', 'Shape', { vary: 0.5 }),
  fullness: num(1, 0.4, 2, 'How many branches and twigs', 'Detail', { vary: 0.35 }),
  lean: num(0, 0, 15, 'Lean of the trunk', 'Shape', { unit: 'deg', vary: 0.3 }),
  leafDensity: num(1, 0.2, 2, 'Leaves per twig', 'Detail', { vary: 0.3 }),
  leafSize: num(1, 0.5, 2, 'Leaf size', 'Detail', { vary: 0.3 }),
  // the species gives the default (the six broadleaves 1, every other 0, so they grow as before)
  clumps: num(0, 0, 2, 'Leaf clusters: how much the leaves gather into clumps at the twig ends (0 an even scatter)', 'Detail', { vary: 0.2 }),
  leaflets: num(1, 0, 1, 'Leaflets: a clustered crown\'s cards cut into five soft leaflets each (0 one leaf drawn card-sized)', 'Detail', { vary: 0 }),
  depth: num(0, 0, 2, 'Crown depth: how dark the shaded core under the sunlit rim (the sky each leaf sees through the crown; 0 the old soft shading)', 'Light', { vary: 0.2 }),
  turn: num(0, 0, 1, 'How far its leaves have turned toward their autumn colour (0 summer green)', 'Colour', { vary: 0 }),
  leafColor: col('#4d7a2e', 'Leaf colour in summer'),
  leafColor2: col('#7aa23c', 'Colour of young leaves at the outside of the crown'),
  barkColor: col('#ffffff', 'Bark tint (white = the species)'),
  autumn: num(0.48, -1, 1, 'Autumn colour: 0 yellow, 0.5 orange, 1 red, -1 evergreen', 'Colour', { vary: 0.4 }),
  blossomColor: col('#f7cfdb', 'Blossom colour (species that blossom)'),
  blossomAmount: num(1, 0, 2, 'How much blossom', 'Detail', { vary: 0.3 }),
  bloomStage: num(1, 0, 2, 'Bloom of a tree in blossom: 0 in bud, 1 in full bloom, 2 the petals fallen and the first leaves out', 'Detail', { vary: 0, tier: 'essential', plain: 'bloom', words: ['in bud', 'full bloom', 'petals falling', 'last blossom'], for: ['blossom'] }),
  fruitColor: col('#e6a030', 'Fruit colour (species that fruit)'),
  fruitAmount: num(1, 0, 2.5, 'How much fruit', 'Detail', { vary: 0.3 }),
  windGain: num(1, 0, 2, 'How far it sways', 'Motion', { vary: 0.25 }),
  /* the grove engine's own knobs, one name each (crown, trunk, girth, fullness, clumps, depth, windGain, lean, gnarl, leafSize and leafDensity above carry the ones that meant the same). for: grove = the species that draw with it */
  age: num(0.55, 0, 1, "How old the tree is: young trees are slim and tidy, ancient ones thick, broken and hollow", 'Shape', { vary: 0.25, tier: 'essential', plain: "how old", words: ["young tree","old tree","ancient","veteran","sapling"], for: ['grove'] }),
  /*
 * a tree that has lived (lived.js): the species' own lean, wind sweep, reach for light, limb droop and dead wood, a different share for every seed.
 * 0 is every tree saved before (validateTree leaves it out then, so their keys and bakes are as they were); new placements write 1
 */
  /* which form of the species (forms.js). Absent is the first, every tree saved before; new placements write 'second' */
  form: { type: 'string', enum: ['first', 'second'], enumFor: (p) => (hasForm(p?.species) || SPECIES[p?.species]?.formOf ? ['first', 'second'] : ['first']), default: 'first', desc: 'Old shape is the plant as older scenes have it; New shape is the same plant drawn again, the one every new one takes', group: 'Shape', vary: 0, tier: 'essential', plain: 'old or new shape', words: ['better oak', 'new shape', 'old shape', 'the tree as it was'] },
  /* the two the engine had no knob for, on every tree the grove draws. Taller: Clear trunk down; fuller and more leaves: their own sliders */
  crownRound: num(1, 0.3, 3, "How round the crown's outline is: low is boxy and flat-topped, high draws in to a dome and then a point", 'Shape', { vary: 0, tier: 'essential', plain: 'crown roundness', words: ['rounder crown', 'flat-topped', 'pointed crown', 'dome'], for: ['grove'] }),
  branchLevels: { ...num(0, -1, 2, 'How many more times every shoot forks: each level is finer twigs and more leaves on them, and more triangles', 'Shape', { vary: 0, tier: 'essential', plain: 'branching levels', words: ['more branching', 'deeper branching', 'coarser tree'], for: ['grove'] }), type: 'integer' },
  history: num(0, 0, 1, "How much of a past the tree has: it leans, the wind has swept it, its branches reach for light and it carries dead wood, each species its own way and every seed differently (0 a tidy tree; trees and palms, not the small plants)", 'Shape', { vary: 0, tier: 'essential', plain: 'history', words: ['lived-in tree', 'a tree with a past', 'weathered', 'natural tree', 'tidy tree', 'perfect tree'] }),
  gaps: num(1, 0, 2, "How many sky holes the crown has", 'Shape', { vary: 0.25, tier: 'essential', plain: "gaps in the crown", words: ["gappy crown","dense crown","see the sky through it"], for: ['grove'] }),
  leanDir: num(40, -180, 180, "Which way the trunk leans, in degrees round the compass", 'Shape', { vary: 0, tier: 'more', plain: "lean direction", words: ["leaning north","leaning east"], for: ['grove'] }),
  windBent: num(0, 0, 1, "How much years of one prevailing wind have swept the tree downwind", 'Shape', { vary: 0.25, tier: 'essential', plain: "wind-swept", words: ["windswept","bent by the wind","sea wind","exposed"], for: ['grove'] }),
  windBentDir: num(70, -180, 180, "Which way the prevailing wind blows, in degrees", 'Shape', { vary: 0, tier: 'more', plain: "prevailing wind", words: ["wind from the west","wind from the sea"], for: ['grove'] }),
  broken: num(0.2, 0, 1, "How many limbs have snapped off, leaving stubs", 'Shape', { vary: 0.25, tier: 'more', plain: "broken limbs", words: ["storm-broken","snapped branches","intact"], for: ['grove'] }),
  deadWood: num(0.15, 0, 1, "How many bare dead twigs and limbs poke out of the crown", 'Shape', { vary: 0.25, tier: 'more', plain: "dead wood", words: ["stag-headed","dead branches","healthy crown"], for: ['grove'] }),
  seekLight: num(0, 0, 1, "How much the branches reach for open sky, bending away from crowded wood and neighbouring trees", 'Shape', { vary: 0, tier: 'more', plain: "reach for light", words: ["reaching for the light","lopsided toward the sky","edge of a wood"], for: ['grove'] }),
  limbDroop: num(0, 0, 1, "How much the long limbs sag under their own weight", 'Shape', { vary: 0, tier: 'more', plain: "limbs droop", words: ["drooping limbs","heavy boughs","sagging branches"], for: ['grove'] }),
  fineTwigs: num(1, 0, 1.5, "How many times every branch tip forks again into finer twigs", 'Detail', { vary: 0.25, tier: 'expert', plain: "fine twigs", words: ["finer twigs","coarse branching"], for: ['grove'] }),
  detail: num(1, 0.5, 1.5, "How round the branches are near the camera (more sides)", 'Detail', { vary: 0, tier: 'expert', plain: "branch detail", words: ["smoother branches","performance"], for: ['grove'] }),
  woodMin: num(0.007, 0, 0.02, "The thinnest wood drawn as a branch at full detail, in metres; finer twigs are left to the leaf sprays", 'Detail', { vary: 0, tier: 'expert', plain: "thinnest branch", words: ["finer twigs drawn","lighter tree"], for: ['grove'] }),
  triBudget: num(0, 0, 400, "The most triangles the tree has at full detail, in thousands (0 no cap): over it, fewer and larger leaf sprays", 'Detail', { vary: 0, tier: 'expert', plain: "triangle budget", words: ["lighter tree","performance"], for: ['grove'] }),
  leafShare: num(0.6, 0.2, 1, "The share of leaf sprays kept at full detail, each grown to cover the same area", 'Detail', { vary: 0, tier: 'expert', plain: "leaf sprays kept", words: ["more leaf sprays","lighter crown"], for: ['grove'] }),
  /* the crown as cards or as real leaves of the species' own shape (grove/leaf-crown.js); the engine's cardFree knob */
  crownLeaves: { type: 'string', enum: ['cards', 'card-free'], default: 'cards', desc: 'How the crown is drawn: leaf cards, or card-free, real leaves of the species\' own shape (the distant levels stay the same)', group: 'Detail', vary: 0, tier: 'more', plain: 'card-free crown', words: ['card-free', 'real leaves', 'no cards', 'leaf geometry', 'close-up leaves'], for: ['grove'] },
  leafCup: num(0, 0, 1, "How cupped each leaf spray is near the camera (0 flat cards; any cup doubles the near leaf triangles)", 'Detail', { vary: 0, tier: 'expert', plain: "cupped leaves", words: ["curled leaves","close-up leaves"], for: ['grove'] }),
  tatter: num(0.35, 0, 1, "How torn, holed and browned the big leaves and fronds are (storms, insects, age)", 'Detail', { vary: 0.25, tier: 'more', plain: "torn leaves", words: ["tattered","insect holes","pristine leaves"], for: ['grove'] }),
  selfShadow: num(1, 0, 2.5, "How dark the inside of the crown is where leaves shade each other", 'Light', { vary: 0.25, tier: 'more', plain: "dark crown core", words: ["deeper shade","lighter crown"], for: ['grove'] }),
  ambient: num(0.75, 0, 1, "How much the crown interior and trunk lose sky light", 'Light', { vary: 0.25, tier: 'more', plain: "sky shading", words: ["darker inside","open light"], for: ['grove'] }),
  crownDepth: num(0.6, 0, 1, "How much darker and cooler the leaves deep inside the crown are than the outer ones", 'Light', { vary: 0.2, tier: 'more', plain: "crown depth", words: ["deep crown shade","cool inner leaves","flat crown"], for: ['grove'] }),
  softness: num(0.35, 0, 1, "How far sunlight wraps round leaves facing away from the sun", 'Light', { vary: 0.25, tier: 'more', plain: "soft light", words: ["softer light","crisp light"], for: ['grove'] }),
  translucency: num(0.6, 0, 1.5, "How much sunlight glows through leaves seen against the sun", 'Light', { vary: 0.25, tier: 'more', plain: "backlit glow", words: ["glowing leaves","against the light"], for: ['grove'] }),
  transmission: num(0.8, 0, 1.5, "How much sunlight passes through the leaves to their shaded side, from any view", 'Light', { vary: 0.2, tier: 'more', plain: "light through the leaves", words: ["sunlit crown","green not black"], for: ['grove'] }),
  rim: num(1, 0, 2, "How bright the crown's edge glows when the sun is behind it", 'Light', { vary: 0.2, tier: 'more', plain: "backlit rim", words: ["rim light","bright edge","backlit"], for: ['grove'] }),
  crownSmooth: num(0.45, 0, 1, "How much the crown shades as one soft mass rather than leaf by leaf", 'Light', { vary: 0.25, tier: 'more', plain: "crown as one mass", words: ["soft crown","leaf by leaf"], for: ['grove'] }),
  leafTint: num(0.6, 0, 1.5, "How much the leaves vary in colour, from yellow-green to blue-green", 'Colour', { vary: 0.25, tier: 'more', plain: "leaf colour variety", words: ["varied greens","even green"], for: ['grove'] }),
  barkContrast: num(1, 0, 2, "How strongly the bark furrows show", 'Colour', { vary: 0.25, tier: 'more', plain: "bark furrows", words: ["deep furrows","smooth bark"], for: ['grove'] }),
  barkKlein: num(0, 0, 2, "Bark: 0 follows the scene's Bark switch, 1 Klein-made bark for the species, 2 the procedural bark", 'Colour', { vary: 0, tier: 'more', plain: "Klein bark", words: ["realistic bark","painted bark","klein bark"], for: ['grove'] }),
  barkDetail: num(1, 0, 3, "How strongly the Klein bark's grain, furrows and relief show", 'Colour', { vary: 0, tier: 'more', plain: "bark detail", words: ["more bark detail","smoother bark"], for: ['grove'] }),
  glow: num(0, 0, 1, "Soft light from within the foliage, for the dreamlike Onyro look (0 for photos)", 'Light', { vary: 0, tier: 'more', plain: "inner glow", words: ["glowing tree","dreamlike","onyro"], for: ['grove'] }),
  moss: num(0.35, 0, 1, "How much moss and lichen cover the bark (wet woods high)", 'Colour', { vary: 0.25, tier: 'essential', plain: "mossy bark", words: ["mossy trunk","lichen","clean bark"], for: ['grove'] }),
  sheen: num(1, 0, 2, "How glossy the leaves are: the soft highlight on waxy leaves", 'Colour', { vary: 0.25, tier: 'more', plain: "glossy leaves", words: ["glossy","matt leaves","waxy"], for: ['grove'] }),
  standDensity: num(0.85, 0, 1, "How much the surrounding canopy shades plants growing under it (a wood or a jungle)", 'Light', { vary: 0.25, tier: 'expert', plain: "canopy shade", words: ["under the canopy","open ground"], for: ['grove'] }),
  trunkSway: num(1, 0, 2, "How far the trunk bends and sways", 'Motion', { vary: 0.25, tier: 'more', plain: "trunk sway", words: ["swaying trunk","stiff trunk"], for: ['grove'] }),
  branchSway: num(1, 0, 2, "How far branches and twigs swing", 'Motion', { vary: 0.25, tier: 'more', plain: "branch sway", words: ["swinging branches","still branches"], for: ['grove'] }),
  flutter: num(1, 0, 2, "How much single leaves tremble", 'Motion', { vary: 0.25, tier: 'more', plain: "leaf flutter", words: ["fluttering leaves","quiet leaves"], for: ['grove'] }),
  damping: num(0.75, 0, 1, "How heavy and slow the motion is (1 slow, damped, underwater-calm)", 'Motion', { vary: 0.25, tier: 'more', plain: "heavy, slow motion", words: ["calm motion","lively"], for: ['grove'] }),
  gustSpeed: num(6, 1, 20, "How fast gusts roll across a group of trees, in metres per second", 'Motion', { vary: 0.25, tier: 'expert', plain: "gust speed", words: ["gusty","rolling gusts"], for: ['grove'] }),
  motion: num(1, 0, 1, "Overall motion speed (0.05 under reduced motion)", 'Motion', { vary: 0, tier: 'expert', plain: "motion speed", words: ["reduced motion","still"], for: ['grove'] }),
  lodMid: num(32, 10, 150, "Distance where a 15 m tree swaps full detail for the simpler model, in metres (the LOD service uses its own when present)", 'Detail', { vary: 0, tier: 'expert', plain: "detail distance", words: ["performance","sharper far trees"], for: ['grove'] }),
  lodFar: num(80, 30, 400, "Distance where a 15 m tree becomes an impostor, in metres", 'Detail', { vary: 0, tier: 'expert', plain: "impostor distance", words: ["performance","far trees"], for: ['grove'] }),
  fade: num(0.3, 0.05, 0.6, "How long the crossfade between detail levels is, as a share of the distance", 'Detail', { vary: 0, tier: 'expert', plain: "detail crossfade", words: ["no popping"], for: ['grove'] }),
  seed: { type: 'integer', default: 1, min: 1, max: 99999, desc: 'Growth seed', group: 'Shape', vary: 0 },
};
flagNoRandom(TREE_SCHEMA, 'tree');   /* leaf, twig and detail counts are left alone by Randomize (norandom.js) */
void G;

/** the dials of a species as it comes: absolute ones from the species data, the multipliers at 1 / 0 */
export function treeDefaults(species = 'oak') {
  const S = SPECIES[species] ?? SPECIES.oak, d = Object.fromEntries(Object.entries(TREE_SCHEMA).map(([k, v]) => [k, v.default]));
  d.species = species in SPECIES ? species : 'oak'; d.height = S.height; d.trunk = S.baseSize; d.leafColor = S.leaf?.color ?? S.fronds?.color ?? '#4d7a2e'; d.leafColor2 = S.leaf?.color2 ?? S.fronds?.color2 ?? '#7aa23c'; d.autumn = S.autumn; d.windGain = 1;
  d.clumps = S.clumps ?? 0; d.leaflets = S.leaflets ?? 1; d.depth = S.depth ?? 0; d.blossomColor = S.blossom?.color ?? '#f7cfdb'; d.fruitColor = S.fruit?.color ?? '#e6a030'; d.lean = S.lean ?? 0; d.taper = S.colonize?.env?.taper ?? 1; d.widest = S.colonize?.env?.widest ?? 0.35;
  for (const k of ['form', 'crownRound', 'branchLevels']) delete d[k]; if (S.form) d.form = S.form;   /* said only when chosen, so a tree saved before validates to the same record and key */
  if (S.history > 0) d.history = S.history; else delete d.history; delete d.bloomStage; if (S.windBent > 0) d.windBent = S.windBent;   /* only a lived species has one */
  if (S.moss != null) d.moss = S.moss;   /* a species' own moss (a stinkhorn's white stem, a slime mold, a flower: none) */
  if (!S.blossom) d.blossomAmount = 0; if (!S.fruit) d.fruitAmount = 0;
  return d;
}
lendDefaults(treeDefaults); const SAID = { bloomStage: 1, history: 1, form: 1, crownRound: 1, branchLevels: 1 };   /* knobs a saved tree says nothing of */
export function validateTree(params = {}) {
  const sp = params.species in SPECIES ? params.species : 'oak', base = treeDefaults(sp), out = {}; if (params.form === 'second' && Object.hasOwn(TREE_OWN, sp)) for (const [k, [, is]] of Object.entries(TREE_OWN[sp])) base[k] = is;   /* a New shape's own colours when none is written */
  for (const [k, d] of Object.entries(TREE_SCHEMA)) {
    let v = params[k] ?? base[k]; if (SAID[k] && v == null) continue;   /* a tree saved before says nothing of a history: it validates to the same record, model key and bake key */
    if (d.type === 'number' || d.type === 'integer') { v = +v; if (!Number.isFinite(v)) v = base[k]; v = Math.min(d.max, Math.max(d.min, v)); if (d.type === 'integer') v = Math.round(v); }
    else if (d.enum && !(d.enumFor ? d.enumFor({ species: sp }) : d.enum).includes(v)) v = base[k];   /* a species ours cannot draw (species.oursNot) takes auto for a saved "ours" */
    out[k] = v;
  }
  return out;
}

/** dials + species -> the resolved parameter set the generator (build.js) reads */
export function resolveTree(params = {}) {
  const p = validateTree(params), S = SPECIES[p.species], P = JSON.parse(JSON.stringify(S));
  P.name = S.livedOf ?? p.species;   /* a lived oak draws from the oak's own random stream */ P.speciesHeight = S.height; P.height = p.height; P.crownMul = p.crown;
  // A SAVED TREE DRAWS WELL: a clustered broadleaf holds the summer green its knobs meant (an olive or yellow-green leaf colour, hue 45 to 160, held to 88..130; a copper beech, a red or a true yellow is left as chosen; turn > 0 or the season turns it), and a crown dial past 1.3 (the old figure fit read green-on-green crops too wide) widens half as fast, so a clustered crown stays a tree with a trunk under it, not a ball
  const broad = S.group === 'broadleaf' && p.clumps > 0;
  if (broad && p.crown > 1.3) P.crownMul = crownDrawn(p.crown, 'ours-broad'); P.baseSize = p.trunk; P.ratio *= p.girth; P.lean = p.lean; P.taper = p.taper; P.widest = p.widest; P.fullness = p.fullness; P.leafDensity = p.leafDensity; P.leafSize = p.leafSize; P.clumps = p.clumps; P.leaflets = p.leaflets ?? 1; P.depth = p.depth; P.turn = p.turn; if (P.fronds) P.fronds.count = Math.round(P.fronds.count * Math.min(p.fullness, 1.4));
  P.windGain = (S.windGain ?? 1) * p.windGain; P.autumn = p.autumn; P.blossomAmount = p.blossomAmount; P.fruitAmount = p.fruitAmount;
  const L0 = P.L[0]; L0.curveV *= p.gnarl; L0.twist = (L0.twist ?? 0) * p.gnarl; if (P.lobeDepth) P.lobeDepth *= p.gnarl;
  for (let i = 1; i < P.L.length; i++) { const L = P.L[i]; if (i === 1) L.down += p.branchAngle; L.curve = (L.curve ?? 0) - p.droop * (i === 1 ? 12 : 9); L.up = (L.up ?? 0) - p.droop * 0.5; L.curveV *= (0.6 + 0.4 * p.gnarl); }
  if (P.leaf) { P.leaf.color = broad && !(p.turn > 0) ? summerOf(p.leafColor, 0.3, 0.66) : p.leafColor; P.leaf.color2 = broad && !(p.turn > 0) ? summerOf(p.leafColor2, 0.4, 0.74) : p.leafColor2; P.leaf.density *= 1; } if (P.fronds) { P.fronds.color = p.leafColor; P.fronds.color2 = p.leafColor2; } P.bark.color = p.barkColor;
  if (P.blossom) { P.blossom.color = p.blossomColor; P.blossom.color2 = mixHex(p.blossomColor, '#ffffff', 0.55); P.blossom.density *= p.blossomAmount; }
  else if (p.blossomAmount > 0 && p.species !== 'oak') { /* species without blossom: nothing */ }
  if (P.fruit) { P.fruit.color = p.fruitColor; P.fruit.density *= p.fruitAmount; }
  if (P.colonize) { P.colonize = { ...P.colonize }; }
  if (P.colonize?.env?.kind === 'column' && P.L[1]) {   // a columnar crown is mostly its short first branches: the crown dial is their length, and their envelope is the column's own outline
    P.L[1].len *= p.crown; const e = { widest: p.widest, taper: p.taper }; P.shapeCurve = Array.from({ length: 17 }, (_, k) => { const r = k / 16; return [r, Math.max(0.04, columnR(e, 1 - r))]; });
    const fl = P.colonize.env.flame; if (fl) P.colonize.env.flame = { ...fl, tufts: fl.tufts * p.gnarl, tipBend: fl.tipBend * p.gnarl, twist: fl.twist * Math.min(p.gnarl, 1.5), bulge: fl.bulge * (0.5 + 0.5 * p.gnarl) };   // the flame crown: gnarl is how tufted, bent and twisted it is
  }
  P.params = p; if (p.history > 0) P.livedOf = (seed) => livedOurs(p, seed);   /* the seed's own past, asked by build.js once it knows the seed */
  return P;
}

/** a deterministic variation inside the dials' ranges (the same arguments give the same tree on every machine) */
export function variantTree(params, seed = 1, amount = 0.5) {
  const p = validateTree(params), out = { ...p }; let s = (seed * 2654435761) >>> 0; const rnd = mulberry32Raw(s);
  const g = () => (rnd() + rnd() + rnd() - 1.5) * 1.15;
  for (const [k, d] of Object.entries(TREE_SCHEMA)) {
    if (d.type === 'number' && d.vary) { const w = d.vary * amount * 0.22 * (d.max - d.min); out[k] = Math.min(d.max, Math.max(d.min, p[k] + g() * w * 2)); }
  }
  const dh = (rnd() - 0.5) * 0.08 * amount;
  void dh; out.seed = 1 + Math.floor(rnd() * 99998);
  return out;
}

/** the recipe objects in the shape of sdk/src/recipes/*.js (meta, schema, defaults, validate, variant, PRESETS) */
export const treeRecipe = {
  meta: { id: 'botany-tree', label: 'Trees', tags: ['tree', 'trees', 'species', 'avenue', 'street tree', 'forest', 'orchard', 'grove', 'woodland', 'leaves', 'bark', 'canopy'], note: 'Trees by species from a parametric architecture model.', S: 0 },
  schema: TREE_SCHEMA, defaults: treeDefaults, validate: validateTree, variant: variantTree, resolve: resolveTree, fit: fitTree,
};

/** the outline of a species at crown 1 (height / widest width), measured on the studio stage; a fitted crown dial is this over the photo's own */
// v2: about 4.4 tall to 1 wide at crown 1, a little wider for its height when young
const BASE_ASPECT = { cypress: (h) => h / (0.228 * h + 0.02) };
/* a broadleaf crown's width over its height at crown 1; the crown dial scales the width about linearly */
const CROWN_WH = { oak: 1.36, ash: 0.8, beech: 1.28, plane: 0.91, maple: 0.87, linden: 0.71 };
/** THE FIT (sdk/src/recipes/fit.js): a tree's dials from a photo's crop of one tree. ref = { tree: cropStats(photo, box) with its figure, size_m: { h }, words, species }.
 *  Outline (crown width from the figure's height over its widest row, taper from its width near the top, where it is widest, lean), foliage colours from its own clusters, density from how solid it is. */
export function fitTree(ref = {}) {
  const w = (ref.words ?? '').toLowerCase(), named = Object.keys(NAMES).filter((k) => w.includes(k)).sort((a, b) => b.length - a.length)[0], species = ref.species ?? (named ? NAMES[named][0] : 'oak'), d = treeDefaults(species), out = { species };
  const F = ref.tree?.figure;
  if (F?.share > 0.02) {
    const ba = BASE_ASPECT[species] ?? 1.6, base = typeof ba === 'function' ? ba(ref.size_m?.h ?? d.height) : ba, column = SPECIES[species]?.colonize?.env?.kind === 'column';
    // v2: a column's figure is trusted only as far as it looks like one. A cypress crop whose foot runs into the hedges and hillside behind it reads as wide as its crop; untrusted, the outline stays the species' own and its width is read from the middle rows (36 to 55 % of its height, clear of the foot), each over the species' own share there, since the widest row is the one a foot in the hedges spoils
    const mid = column && F.profile?.length > 6 ? [4, 5, 6].map((k) => F.profile[k] / Math.max(0.2, columnR({ widest: d.widest, taper: d.taper }, k / 11))).reduce((a, v) => a + v, 0) / 3 : 1, aspect = column ? F.aspect / Math.max(0.3, mid) : F.aspect;
    const trust = column ? Math.min(Math.max(0, Math.min(1, (0.62 - (F.widest ?? 0.3)) / 0.2)), Math.max(0, Math.min(1, (aspect / base - 0.5) / 0.3))) : 1, blend = (v, d0) => d0 + (v - d0) * trust;
    out.crown = clampN(blend(base / Math.max(0.3, aspect), 1), 0.4, column && !/\b(broad|wide|fat)\b/.test(w) ? 1.35 : 2);
    const prof = (F.profile ?? []).slice(0, 10), sw = prof.reduce((a, v) => a + v, 0) || 1, cen = prof.reduce((a, v, k) => a + v * (k / 11), 0) / sw;
    out.widest = clampN(blend(0.12 + 0.45 * cen, d.widest), 0.18, 0.5);
    const u = (1 - 0.85) / (1 - out.widest); out.taper = clampN(blend(Math.log(Math.max(0.05, F.topTaper)) / (0.85 * Math.log(u)), d.taper), 0.3, 2.5);
    out.lean = clampN(Math.abs(F.lean) * (column ? trust : 1), 0, 12);
    out.leafDensity = clampN(0.7 + F.fill, 0.6, 1.6); out.fullness = clampN(0.75 + F.fill * 0.6, 0.6, 1.5);
    // a column's flame: how tufted, twisted and bent it is from how much the light varies inside it (sunlit tufts over deep creases read as a wide luma spread; an evening cypress is flat)
    if (column) out.gnarl = clampN(0.45 + (F.texture - 0.08) * 6, 0.4, 1.6);
    out.leafColor = toAlbedo(mixHex(F.median, F.light, 0.2), 0.3, ref.light); out.leafColor2 = toAlbedo(mixHex(F.median, F.light, 0.55), 0.5, ref.light);
    // a column against the sky: the figure's light end is the sky in its fringe; its own two darkest clusters that are not sky are the shade core and the lit tufts
    const own = column ? (ref.tree.colours ?? []).map((c) => ({ hex: c.hex, rgb: rgbOf(c.hex) })).filter((c) => !(c.rgb[2] > c.rgb[1] && c.rgb[2] > c.rgb[0]) && lumaOf(c.hex) < 0.6).sort((a, b) => lumaOf(a.hex) - lumaOf(b.hex)) : [];
    if (own.length >= 2) { out.leafColor = toAlbedo(own[0].hex, 0.3, ref.light); out.leafColor2 = toAlbedo(own[1].hex, 0.5, ref.light); }
  }
  // v3: a crop round the crown alone (ref.crown: cropStats with.crown = crownStats) reads how closed the crown is, how dark its core is under its lit rim, and its leaves' colours. The width: the crown crop's width over the tree crop's height (the figure is unreliable for a green tree on green hills). Colour: a summer tree is green whatever the grade (a golden evening reads its leaves olive): its hue held to 85..125 unless the crown is warmer than the land round it (then it has turned).
  const C = ref.crown?.crown ?? null;
  if (C?.median && SPECIES[species]?.group === 'broadleaf') {
    if (C.px) out.crown = clampN((C.px[0] / Math.max(1, C.px[1])) / (CROWN_WH[species] ?? 1), 0.6, 1.6);
    const cov = C.cover, k = clampN((cov - 0.45) / 0.5, 0, 1);
    out.leafDensity = clampN(0.2 + 1.25 * Math.pow(k, 1.5), 0.2, 1.6); out.fullness = clampN(0.45 + 0.85 * k, 0.45, 1.4);   /* clumps stay the species' own: a thin crown is fewer leaves in its clusters with daylight between them, not leaves spread evenly */ out.leafSize = clampN(0.6 + 0.4 * k, 0.6, 1);
    out.depth = clampN((1 + (0.75 - C.coreRim) * 3) * Math.sqrt(out.crown ?? 1), 0.35, 1.8);   /* a wider crown spreads its leaves thinner: more depth for the same core */
    const hc = hueOf(C.median), ha = C.around ? hueOf(C.around) : 90, sc = satOf(C.median), autumnal = /\b(autumn(al)?|fall|turning|golden leaves|copper)\b/.test(w) || (sc > 0.3 && hc < 46 && hc < ha - 14);
    if (autumnal) { out.turn = clampN((60 - hc) / 40, 0.3, 1); out.autumn = clampN(hc < 18 ? 0.95 : hc < 34 ? 0.5 : 0.12, 0, 1); }
    const healthy = (hex, lo, hi) => (autumnal ? hex : greenOf(hex, lo, hi));
    // the albedo from the lit leaves: the photo's dark core is the crown's own shade, which the crown shade (depth) draws again
    out.leafColor = healthy(toAlbedo(mixHex(C.median, C.lit, 0.6), 0.5, ref.light), 0.36, 0.62); out.leafColor2 = healthy(toAlbedo(C.lit, 0.6, ref.light), 0.48, 0.74);   /* a dim evening photo is not a dark leaf: the value is held to a summer leaf's */
  }
  if (/\b(windswept|wind-bent|bent|twisted|old)\b/.test(w) && SPECIES[species]?.colonize?.env?.kind === 'column') out.gnarl = 1.6;
  if (ref.size_m?.h) out.height = ref.size_m.h;
  if (/\b(tall|towering)\b/.test(w)) out.height = (out.height ?? d.height) * 1.2; if (/\b(young|small)\b/.test(w)) out.height = (out.height ?? d.height) * 0.6;
  return validateTree({ ...d, ...out });
}
const clampN = (v, a, b) => +Math.max(a, Math.min(b, v)).toFixed(3);
/** a summer leaf as its knob meant it: an olive or yellow-green (hue 45 to 160, not grey) is held to 88..130 (greenOf); a red, a true yellow, a copper or a grey is left as chosen */
export function summerOf(hex, lo, hi) { const h = hueOf(hex), s = satOf(hex); return s < 0.12 || h < 45 || h > 160 ? hex : greenOf(hex, lo, hi); }
/** a leaf colour held to healthy summer green: hue 85 to 125, saturation 0.38 to 0.75, its value held to lo..hi */
export function greenOf(hex, lo = 0.26, hi = 0.66) {
  const [r, g, b] = rgbOf(hex), v = Math.max(r, g, b), h = Math.max(88, Math.min(130, hueOf(hex))), s = Math.max(0.38, Math.min(0.75, satOf(hex))), V = Math.max(lo, Math.min(hi, v));
  const c = V * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = V - c, rgb = h < 120 ? [x, c, 0] : [0, c, x];
  return '#' + rgb.map((q) => Math.round((q + m) * 255).toString(16).padStart(2, '0')).join('');
}

// 0..1, snow lying on the upper faces of leaves, needles and branches (materials.js U.snow); winter is bare, snow is bare with snow on it (the evergreens keep their needles and carry the snow), spring is the blossom; the reader's season words (winter, spring) and weather (snow) name these directly
const season = (s) => ({ summer: { autumn: 0, bare: 0, blossom: 0, fruit: 1, snow: 0 }, autumn: { autumn: 1, bare: 0.3, blossom: 0, fruit: 1, snow: 0 }, bare: { autumn: 1, bare: 1, blossom: 0, fruit: 0.2, snow: 0 }, blossom: { autumn: 0, bare: 0, blossom: 1, fruit: 0, snow: 0 }, snow: { autumn: 1, bare: 1, blossom: 0, fruit: 0, snow: 0.85 } })[s];
export const SEASONS = { summer: season('summer'), autumn: season('autumn'), bare: season('bare'), blossom: season('blossom'), winter: season('bare'), spring: season('blossom'), snow: season('snow') };
/** the season the words ask of the trees: 'snow' (snow, snowy, snowed in, blizzard), 'winter' (winter, wintry, bare), 'autumn', 'spring', or null (the scene's own). Snow wins over the season. */
export function seasonOfWords(words) {
  const w = String(words ?? '').toLowerCase();
  if (/\b(snow(s|y|ing|fall|ed|ed[- ]in|bound|-covered|-laden)?|blizzard|hoar ?frost)\b/.test(w)) return 'snow';
  if (/\b(winter|wintry|wintertime|leafless|bare trees)\b/.test(w)) return 'winter';
  if (/\b(autumn(al)?|fall colou?rs?|in the fall)\b/.test(w)) return 'autumn';
  if (/\b(spring(time)?|blossom(ing)?)\b/.test(w)) return 'spring';
  return null;
}

export function treePreset(species) {
  const S = SPECIES[species], d = treeDefaults(species), id = 'botany-tree-' + species;
  const desc = `${S.label}: ${S.note} About ${S.height} m tall${S.autumn >= 0 ? ', turning ' + (S.autumn > 0.75 ? 'red' : S.autumn > 0.35 ? 'orange' : 'yellow') + ' in autumn' : ', evergreen'}.`;
  return { format: 'recipe-preset/1', id, name: S.label, recipe: 'botany-tree', seed: 1, params: d, palette: [d.leafColor, d.leafColor2, ...(S.blossom ? [d.blossomColor] : []), ...(S.fruit ? [d.fruitColor] : [])], motion: { wind: S.windGain ?? 1, words: ['sways in the wind'] },
    interaction: { touch: 'sways', note: 'low branches bend away from a ball or a walker' }, proxy: { shape: 'cylinder', radius: Math.max(S.crownR * 0.5, Math.min(0.8, S.height * 0.5)), height: S.height }, tags: ['tree', 'botany', species, ...S.tags], description: desc, lock: ['species', 'seed'], camera: null,
    searchText: [S.label, species, ...S.tags, S.note, S.group].join(' ').toLowerCase() };
}
export const TREE_PRESETS = Object.fromEntries(SPECIES_ORDER.map((k) => [k, treePreset(k)]));
/*
 * its ages (young, ancient, wind-bent; mature is the species itself) as presets of every grove-drawn tree (the engine's AGES, grove/tree-presets.js), one
 * name each: botany-tree-<species>-<age>
 */
const GROVE_AGES = {
  young: { label: 'Young', heightScale: 0.45, knobs: { age: 0.15, broken: 0, deadWood: 0.02, fullness: 0.75, girth: 0.85, gnarl: 0.7 }, words: ['young', 'sapling', 'slim', 'newly planted'], line: 'slim and tidy, a few years old' },
  ancient: { label: 'Ancient', heightScale: 1.08, knobs: { age: 0.95, broken: 0.75, deadWood: 0.55, gnarl: 1.45, girth: 1.5, gaps: 1.3, crown: 1.12, moss: 0.62 }, words: ['ancient', 'veteran', 'old', 'hollow', 'stag-headed', 'gnarled'], line: 'a veteran: a thick hollowing trunk, snapped limbs, dead wood in the crown, moss on the bark' },
  windbent: { label: 'Wind-bent', heightScale: 0.8, knobs: { age: 0.6, windBent: 0.85, windBentDir: 70, broken: 0.3, deadWood: 0.2, gnarl: 1.3 }, words: ['windswept', 'wind-bent', 'exposed', 'coastal', 'on a ridge'], line: 'swept downwind by years of one prevailing wind' },
};
/* grove/jungle-presets.js AGES) */
const JUNGLE_AGES = { young: GROVE_AGES.young, ancient: { ...GROVE_AGES.ancient, knobs: { age: 0.95, broken: 0.6, deadWood: 0.45, gnarl: 1.35, girth: 1.4, moss: 0.7, tatter: 0.55 }, line: 'a veteran of the forest: a thick buttressed trunk, broken limbs, moss and torn leaves' }, storm: { label: 'Storm-damaged', heightScale: 0.95, knobs: { age: 0.6, broken: 0.95, deadWood: 0.5, gaps: 1.6, tatter: 0.95 }, words: ['storm-damaged', 'storm', 'battered', 'torn', 'after the cyclone'], line: 'battered by a storm: snapped limbs, gaps and torn leaves' } };
const JUNGLE_AGED = new Set(['kapok', 'dipterocarp', 'rainforest-hardwood', 'cecropia', 'strangler-fig', 'coconut-palm', 'oil-palm', 'stilt-palm']);
/*
 * the cypress too (ours draws it; its age, girth and gnarl move), hazel and box ancient only (shrubs), and the jungle understory
 * (fan palm, rattan, banana, heliconia, monstera, elephant ear, ground fern, tree fern, bamboo) young, ancient and storm
 */
const AGED_ONLY = { hazel: ['ancient'], box: ['ancient'] };
for (const k of SPECIES_ORDER) { const S = SPECIES[k]; if (!S.grove && k !== 'cypress') continue; if (S.jungle && ['bromeliad', 'birds-nest-fern', 'orchid'].includes(k)) continue; if (S.under || S.country) continue;   /* the under-canopy members have their own presets (UNDER_VARIANTS); the countryside's too (countryside.js COUNTRY_VARIANTS) */
  for (const [age, A] of Object.entries(S.jungle ? JUNGLE_AGES : GROVE_AGES)) { if (S.bloomed /* the Japanese cherries come at one age, full grown */ || AGED_ONLY[k] && !AGED_ONLY[k].includes(age)) continue; const p = treePreset(k), id = p.id + '-' + age; p.id = id; p.name = A.label + ' ' + S.label.toLowerCase(); p.params = validateTree({ ...p.params, ...A.knobs, height: +(S.height * A.heightScale).toFixed(1) });
    p.tags = [...p.tags, ...A.words]; p.description = A.label + ' ' + S.label.toLowerCase() + ': ' + A.line + '.'; p.searchText += ' ' + A.words.join(' '); p.age = age; TREE_PRESETS[k + '-' + age] = p; } }
/* each under-canopy member's own presets (under-canopy.js UNDER_VARIANTS), botany-tree-<species>-<key>: the base and these, 5 a member */
for (const [k, list] of Object.entries({ ...UNDER_VARIANTS, ...COUNTRY_VARIANTS })) { const S = SPECIES[k]; if (!S) continue; for (const A of list) { const p = treePreset(k), { leafColor, leafColor2, ...kn } = A.knobs; p.id += '-' + A.key; p.name = A.label + ' ' + S.label.toLowerCase();
  p.params = validateTree({ ...p.params, ...kn, ...(leafColor ? { leafColor, leafColor2 } : {}), height: +(S.height * A.heightScale).toFixed(2) }); if (leafColor) p.palette = [leafColor, leafColor2];
  p.tags = [...p.tags, ...A.words]; p.description = A.label + ' ' + S.label.toLowerCase() + ': ' + A.line + '.'; p.searchText += ' ' + A.words.join(' '); p.age = A.key; TREE_PRESETS[k + '-' + A.key] = p; } }
/* an oak with the grove engine's glow, soft light and a smooth crown */

/** the species a name or a sentence asks for ('bitter orange', 'a row of plane trees', 'olive grove') -> { species, overrides } or null */
export function speciesRecipe(name) {
  const t = String(name).toLowerCase().trim(); if (NAMES[t]) return resolveName(NAMES[t]);
  let best = null, bl = 0; for (const k of Object.keys(NAMES)) if (t.includes(k) && k.length > bl) { best = k; bl = k.length; }
  if (best) return resolveName(NAMES[best]);
  for (const sp of SPECIES_ORDER) if (t.includes(sp.replace('-', ' ')) || t.includes(sp)) return { id: 'botany-tree', species: sp, params: treeDefaults(sp) };
  for (const sp of SPECIES_ORDER) if (SPECIES[sp].tags.some((w) => t.split(/[^a-z]+/).includes(w))) return { id: 'botany-tree', species: sp, params: treeDefaults(sp) };
  return null;
}
function resolveName([species, over = {}]) { return { id: 'botany-tree', species, params: validateTree({ ...treeDefaults(species), ...over }) }; }

/* Deterministic, instant, no AI; returns { species, params, season, applied } */
export function promptToBotany(text, base = null) {
  const t = String(text).toLowerCase(), hit = speciesRecipe(t), species = hit?.species ?? base?.species ?? 'oak', p = { ...treeDefaults(species), ...(base ?? {}), species }, applied = [];
  const rule = (re, f, label) => { if (re.test(t)) { f(p); applied.push(label); } };
  rule(/\b(tall|towering|lofty)\b/, (q) => { q.height *= 1.4; }, 'taller'); rule(/\b(short|small|young|dwarf|little)\b/, (q) => { q.height *= 0.6; }, 'smaller');
  rule(/\b(old|ancient|gnarled|twisted)\b/, (q) => { q.gnarl = 1.8; q.girth = 1.3; }, 'gnarled'); rule(/\b(dense|lush|thick|full)\b/, (q) => { q.fullness = 1.5; q.leafDensity = 1.5; }, 'denser');
  rule(/\b(sparse|thin|open|bare crown)\b/, (q) => { q.fullness = 0.6; q.leafDensity = 0.5; }, 'sparser'); rule(/\b(weeping|drooping|hanging)\b/, (q) => { q.droop = 1.4; }, 'weeping');
  rule(/\b(wide|spreading|broad)\b/, (q) => { q.crown = 1.4; }, 'wider'); rule(/\b(narrow|columnar|slim)\b/, (q) => { q.crown = 0.6; }, 'narrower');
  rule(/\b(windy|gale|storm)\b/, (q) => { q.windGain = 1.7; }, 'windier'); rule(/\b(calm|still)\b/, (q) => { q.windGain = 0.4; }, 'calmer');
  rule(/\b(leaning|windswept)\b/, (q) => { q.lean = 10; }, 'leaning');
  let seasonName = null; for (const s of ['autumn', 'fall', 'bare', 'winter', 'blossom', 'spring', 'summer']) if (new RegExp('\\b' + s + '\\b').test(t)) { seasonName = { fall: 'autumn', winter: 'bare', spring: 'blossom' }[s] ?? s; break; }
  if (/\bred\b/.test(t) && seasonName === 'autumn') p.autumn = 0.95; if (/\bgolden|yellow\b/.test(t) && seasonName === 'autumn') p.autumn = 0.08;
  if (/\bpink\b/.test(t)) p.blossomColor = '#f4b6cb'; if (/\bwhite blossom\b/.test(t)) p.blossomColor = '#fdf6f6';
  return { species, params: validateTree(p), season: seasonName, applied: [...(hit ? ['species: ' + species] : []), ...applied, ...(seasonName ? ['season: ' + seasonName] : [])] };
}

export function findBotanyPresets(query, k = 6, list = null) {
  const words = String(query).toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2), all = list ?? [...Object.values(TREE_PRESETS), ...(globalThis.__botanyFlowerPresets ?? [])];
  return all.map((p) => { let sc = 0; for (const w of words) { if (p.searchText.includes(w)) sc += 1; if (p.tags.includes(w)) sc += 2; if (p.name.toLowerCase() === w) sc += 3; } return [p, sc]; }).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, k).map((x) => x[0]);
}
/* the dials ask for our engine and our engine can draw this species (species.oursNot says it cannot: Spiral ginger and the other cane herbs, rosettes, epiphytes and creepers stay on the grove engine) */
export const oursWanted = (p) => p?.engine === 'ours' && !SPECIES[p.species ?? 'oak']?.oursNot;
