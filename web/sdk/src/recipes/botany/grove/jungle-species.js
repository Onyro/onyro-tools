// jungle-species.js: the jungle members, as data, added to the trees build's registry (tree-species.js). Trees here grow by space colonisation like the oak; palms, big-leaved plants, ferns, bamboo and epiphytes are built by palms.js / big-leaves.js / climbers.js from the `palm`, `herb` and `epi` records below. the rest is relative to the plant's height H, as in tree-species.js.
import { SPECIES, SPRAYS, LEAF_TILES } from './tree-species.js';
import { addBetterTrees } from './better-trees.js';   /* the second forms of the oak, the Scots and the Aleppo pine */
import { addCountryTrees } from './country-trees.js';   /* the countryside's trees and shrubs, their tiles after the jungle's */

// four more leaf-spray tiles fill the 4×4 atlas (16 tiles)
LEAF_TILES.push('driptip', 'kapok', 'fig', 'bamboo');
Object.assign(SPRAYS, {
  driptip: { layout: 'cluster', shape: 'driptip', count: 14, len: 0.3, width: 0.42, under: 0.2 },
  kapok: { layout: 'digitate', shape: 'lance', count: 3, len: 0.3, width: 0.26, under: 0.2 },
  fig: { layout: 'cluster', shape: 'ovate', count: 10, len: 0.32, width: 0.55, under: 0.25 },
  bamboo: { layout: 'cluster', shape: 'lance', count: 22, len: 0.36, width: 0.13, under: 0.15 },
});

export const tree = (base, over) => {
  const out = JSON.parse(JSON.stringify(base));
  for (const [k, v] of Object.entries(over)) out[k] = v && typeof v === 'object' && !Array.isArray(v) ? { ...out[k], ...v } : v;
  return out;
};
// the base every jungle member grows from: the trees build's beech as it was when the jungle was tuned (the trees set
// has since made its beech fuller), with the lower pipe-model exponent floor that lets emergent boles reach their girth
export const broadleaf = tree(SPECIES.beech, {
  crown: { base: 0.2, width: 0.46, peak: 0.45, round: 0.8, irregular: 0.25, shell: 0.65, lobes: 11, clump: 0.55, holes: 0.24, attractors: 3400 },
  cards: { size: 0.34, perTwig: 15, up: 0.5 },
  trunk: { pipeMin: 1.45 },
});

// a record every non-colonised plant shares: the engine still reads trunk, twig, cards, bark, tint, grow and crown
const plantBase = tree(broadleaf, {
  crown: { base: 0.05, top: 1, width: 0.4, attractors: 0, lobes: 0 },
  trunk: { radius: 0.02, leader: 1, leaders: 1, stems: 1, stemSpread: 0, lean: 0, sweep: 0, flare: 0, lumps: 0, twist: 0 },
  twig: { splits: 0, length: 0.1, angle: 0.5, radius: 0.004 },
  cards: { size: 0.3, perTwig: 0, droop: 0, up: 0.3, cross: false },
  bark: { scale: 0.2, furrow: 0.2, plates: 0.1, upper: 2, rings: 0, ringFreq: 4 },
  tint: { leaf: [1, 1, 1], bark: [1, 1, 1] },
});

export const JUNGLE = {
  // ---- emergents and canopy (space colonisation, like the oak)
  kapok: tree(broadleaf, {
    label: 'Kapok (ceiba)', group: 'emergent', region: 'amazon', height: 48, leaf: 'kapok', gloss: 0.4,
    crown: { base: 0.6, width: 0.5, peak: 0.5, round: 0.42, irregular: 0.35, shell: 0.7, lobes: 12, lobeSize: 0.08, clump: 0.7, holes: 0.38, holeScale: 0.06, attractors: 2600 },
    trunk: { radius: 0.03, leader: 0.12, lean: 0.01, sweep: 0.02, flare: 0, lumps: 0.08, buttress: { height: 0.14, count: 7, reach: 4.5 } },
    grow: { step: 0.02, influence: 7, kill: 1.6, tropism: -0.18, gnarl: 0.32, maxIter: 190 },
    twig: { splits: 2, length: 0.4, angle: 0.55, radius: 0.007 },
    cards: { size: 0.62, perTwig: 9, droop: 0.25, up: 0.45 },
    bark: { scale: 0.5, furrow: 0.12, plates: 0.25, upper: 2 },
    tint: { leaf: [1, 1.02, 0.95], bark: [1.15, 1.15, 1.12] },
  }),
  dipterocarp: tree(broadleaf, {
    label: 'Dipterocarp (meranti)', group: 'emergent', region: 'borneo', height: 55, leaf: 'driptip', gloss: 0.5,
    crown: { base: 0.64, width: 0.36, peak: 0.45, round: 0.62, irregular: 0.4, shell: 0.72, lobes: 16, lobeSize: 0.06, clump: 0.88, holes: 0.3, holeScale: 0.05, lumps: 0.5, attractors: 2800 },
    trunk: { radius: 0.021, leader: 0.18, lean: 0.01, sweep: 0.015, flare: 0, lumps: 0.05, buttress: { height: 0.1, count: 5, reach: 3.4 } },
    grow: { step: 0.018, influence: 7, kill: 1.6, tropism: 0.05, gnarl: 0.3, maxIter: 200 },
    twig: { splits: 2, length: 0.34, angle: 0.55, radius: 0.006 },
    cards: { size: 0.56, perTwig: 11, droop: 0.2, up: 0.5 },
    bark: { scale: 0.35, furrow: 0.35, plates: 0.7, upper: 2 },
    tint: { leaf: [0.95, 1.0, 0.95], bark: [1.12, 1.0, 0.92] },
  }),
  hardwood: tree(broadleaf, {
    label: 'Canopy hardwood', group: 'canopy', region: 'both', height: 28, leaf: 'driptip', gloss: 0.55,
    crown: { base: 0.5, width: 0.42, peak: 0.6, round: 0.5, irregular: 0.4, shell: 0.7, lobes: 11, lobeSize: 0.09, clump: 0.75, holes: 0.32, holeScale: 0.07, attractors: 2400 },
    trunk: { radius: 0.022, leader: 0.25, lean: 0.03, sweep: 0.04, flare: 0, lumps: 0.06, buttress: { height: 0.08, count: 4, reach: 2.0 } },
    grow: { step: 0.022, tropism: 0.02, gnarl: 0.34, maxIter: 180 },
    twig: { splits: 2, length: 0.3, angle: 0.55, radius: 0.005 },
    cards: { size: 0.5, perTwig: 11, droop: 0.3, up: 0.45 },
    bark: { scale: 0.3, furrow: 0.15, plates: 0.4, upper: 2 },
    tint: { leaf: [1, 1, 1], bark: [1.12, 1.12, 1.1] },
  }),
  cecropia: tree(broadleaf, {
    label: 'Cecropia', group: 'canopy', region: 'amazon', height: 17, leaf: 'maple', gloss: 0.25,
    crown: { base: 0.6, width: 0.3, peak: 0.7, round: 0.4, irregular: 0.45, shell: 0.85, lobes: 6, lobeSize: 0.08, clump: 0.6, holes: 0.5, holeScale: 0.08, attractors: 420 },
    trunk: { radius: 0.012, leader: 0.4, lean: 0.04, sweep: 0.05, flare: 0.25, lumps: 0.02, buttress: null },
    grow: { step: 0.035, influence: 8, kill: 2, tropism: 0.55, gnarl: 0.12, maxIter: 90 },
    twig: { splits: 0, length: 0.3, angle: 0.5, radius: 0.012 },
    cards: { size: 1.1, perTwig: 5, droop: 0.45, up: 0.6 },
    bark: { scale: 0.25, furrow: 0.05, plates: 0.1, upper: 2, rings: 0.6, ringFreq: 1.6 },
    tint: { leaf: [0.95, 1.02, 0.95], bark: [1.3, 1.3, 1.28] },
  }),
  fig: tree(broadleaf, {
    label: 'Strangler fig', group: 'canopy', region: 'both', height: 32, leaf: 'fig', gloss: 0.7,
    crown: { base: 0.55, width: 0.5, peak: 0.5, round: 0.55, irregular: 0.4, shell: 0.7, lobes: 13, lobeSize: 0.09, clump: 0.75, holes: 0.28, holeScale: 0.07, attractors: 2600 },
    trunk: { radius: 0.03, leader: 0.15, lean: 0.01, sweep: 0.02, flare: 0, lumps: 0.1, buttress: null },
    grow: { step: 0.02, tropism: -0.1, gnarl: 0.38, maxIter: 190 },
    twig: { splits: 2, length: 0.3, angle: 0.55, radius: 0.005 },
    cards: { size: 0.5, perTwig: 11, droop: 0.2, up: 0.45 },
    bark: { scale: 0.3, furrow: 0.1, plates: 0.3, upper: 2 },
    tint: { leaf: [0.92, 0.98, 0.92], bark: [1.2, 1.18, 1.12] },
  }),

  // ---- palms (palms.js): no branching; a ringed stem and fronds as meshes
  coconut: tree(plantBase, { label: 'Coconut palm', group: 'palm', region: 'both', height: 18, gloss: 0.6, bark: { scale: 0.25, furrow: 0.3, rings: 0.7, ringFreq: 3.2 },
    tint: { bark: [1.25, 1.18, 1.05] },
    palm: { radius: 0.17, bole: 0.35, lean: 0.22, curve: 0.5, fronds: 26, frondLen: 5.2, frondWidth: 0.85, leaflets: 64, droop: 1.6, fold: 0.6, dead: 4, rise: 0.55 } }),
  oilpalm: tree(plantBase, { label: 'Oil palm', group: 'palm', region: 'borneo', height: 11, gloss: 0.55, bark: { scale: 0.3, furrow: 0.6, rings: 0.3, ringFreq: 2 },
    tint: { bark: [1.05, 1.0, 0.9] },
    palm: { radius: 0.3, bole: 0.15, lean: 0.03, curve: 0.05, fronds: 40, frondLen: 6, frondWidth: 0.9, leaflets: 80, droop: 1.25, fold: 0.9, dead: 5, rise: 0.7, bases: 60 } }),
  fanpalm: tree(plantBase, { label: 'Understory fan palm', group: 'palm', region: 'borneo', height: 3.2, gloss: 0.7, bark: { scale: 0.1, furrow: 0.4, rings: 0.4, ringFreq: 8 },
    palm: { radius: 0.035, bole: 0, lean: 0.06, curve: 0.1, fronds: 13, frondLen: 2.0, frondWidth: 0.85, leaflets: 22, droop: 0.4, fold: 0.15, dead: 2, rise: 0.75, fan: true, petiole: 0.55 } }),
  stiltpalm: tree(plantBase, { label: 'Stilt-root palm', group: 'palm', region: 'amazon', height: 15, gloss: 0.5, bark: { scale: 0.2, furrow: 0.2, rings: 0.55, ringFreq: 3 },
    tint: { bark: [1.15, 1.15, 1.1] },
    palm: { radius: 0.09, bole: 0, lean: 0.02, curve: 0.04, fronds: 10, frondLen: 4.8, frondWidth: 0.9, leaflets: 28, droop: 1.1, fold: 0.35, dead: 1, rise: 0.6, stilts: 9 } }),
  rattan: tree(plantBase, { label: 'Rattan', group: 'palm', region: 'borneo', height: 7, gloss: 0.45, bark: { scale: 0.15, furrow: 0.2, rings: 0.5, ringFreq: 3 },
    tint: { bark: [1.05, 1.15, 0.95] },
    palm: { radius: 0.025, canes: 5, fronds: 9, frondLen: 1.8, frondWidth: 0.42, leaflets: 30, droop: 0.9, fold: 0.3, dead: 1, whip: 1 } }),

  // ---- big leaves, ferns and bamboo (big-leaves.js)
  banana: tree(plantBase, { label: 'Wild banana', group: 'herb', greenStem: 0.85, region: 'both', height: 4.5, gloss: 0.35, bark: { scale: 0.15, furrow: 0.08, plates: 0.6 },
    tint: { bark: [0.95, 1.25, 0.8] },
    herb: { kind: 'banana', stems: 2, stemRadius: 0.11, leaves: 9, leafLen: 2.4, leafWidth: 0.34, droop: 0.55, damage: 0.65, dead: 2 } }),
  heliconia: tree(plantBase, { label: 'Heliconia', group: 'herb', greenStem: 0.9, region: 'amazon', height: 2.6, gloss: 0.5,
    tint: { bark: [0.9, 1.2, 0.8] },
    herb: { kind: 'heliconia', stems: 6, stemRadius: 0.02, leaves: 4, leafLen: 1.25, leafWidth: 0.2, droop: 0.4, damage: 0.35, dead: 1, bracts: 9 } }),
  monstera: tree(plantBase, { label: 'Monstera', group: 'herb', greenStem: 0.9, region: 'amazon', height: 1.6, gloss: 0.8,
    tint: { bark: [0.9, 1.2, 0.8] },
    herb: { kind: 'monstera', stems: 1, stemRadius: 0.03, leaves: 9, leafLen: 1.15, leafWidth: 0.46, droop: 0.35, damage: 0.15, dead: 0, petiole: 0.42 } }),
  alocasia: tree(plantBase, { label: 'Elephant ear', group: 'herb', greenStem: 0.9, region: 'borneo', height: 2.2, gloss: 0.9,
    tint: { bark: [0.9, 1.15, 0.85] },
    herb: { kind: 'alocasia', stems: 1, stemRadius: 0.05, leaves: 6, leafLen: 1.7, leafWidth: 0.5, droop: 0.25, damage: 0.12, dead: 1, petiole: 0.45 } }),
  fern: tree(plantBase, { label: 'Ground fern', group: 'herb', greenStem: 0.7, region: 'both', height: 1.1, gloss: 0.2,
    herb: { kind: 'fern', stems: 1, stemRadius: 0.02, leaves: 15, leafLen: 1.25, leafWidth: 0.21, droop: 0.75, damage: 0.15, dead: 2, leaflets: 26 } }),
  treefern: tree(plantBase, { label: 'Tree fern', group: 'herb', region: 'both', height: 5, gloss: 0.2, bark: { scale: 0.08, furrow: 0.9, plates: 0.9 },
    tint: { bark: [0.75, 0.7, 0.65] },
    herb: { kind: 'treefern', stems: 1, stemRadius: 0.13, leaves: 17, leafLen: 2.9, leafWidth: 0.42, droop: 0.9, damage: 0.2, dead: 4, leaflets: 34 } }),
  bamboo: tree(broadleaf, { label: 'Bamboo clump', group: 'bamboo', region: 'borneo', height: 14, leaf: 'bamboo', gloss: 0.3,
    crown: { base: 0.3, top: 1, width: 0.3, attractors: 0, lobes: 0 },
    trunk: { radius: 0.05, leader: 1, stems: 28, stemSpread: 1.1, lean: 0, sweep: 0, flare: 0, lumps: 0, twist: 0 },
    twig: { splits: 1, length: 0.35, angle: 0.6, radius: 0.004 },
    cards: { size: 0.55, perTwig: 9, droop: 0.4, up: 0.2 },
    bark: { scale: 0.2, furrow: 0.04, plates: 0.2, upper: 2, rings: 0.8, ringFreq: 1.4 },
    tint: { leaf: [1.0, 1.05, 0.9], bark: [1.15, 1.35, 0.8] } }),

  // ---- epiphytes (climbers.js): rosettes of strap leaves sitting in forks
  bromeliad: tree(plantBase, { label: 'Bromeliad', group: 'epiphyte', region: 'amazon', height: 0.6, gloss: 0.8,
    epi: { leaves: 16, leafLen: 0.55, leafWidth: 0.05, droop: 0.5, curl: 0.6, rise: 1.0, flower: 1 } }),
  nestfern: tree(plantBase, { label: "Bird's nest fern", group: 'epiphyte', region: 'borneo', height: 0.9, gloss: 0.6,
    epi: { leaves: 12, leafLen: 1.0, leafWidth: 0.09, droop: 0.35, curl: 0.2, rise: 1.3, flower: 0 } }),
  orchid: tree(plantBase, { label: 'Orchid', group: 'epiphyte', region: 'both', height: 0.35, gloss: 0.7,
    epi: { leaves: 5, leafLen: 0.3, leafWidth: 0.04, droop: 1.2, curl: 0.3, rise: 0.4, flower: 1 } }),
};
Object.assign(SPECIES, JUNGLE);
addCountryTrees(); addBetterTrees();

export const JUNGLE_ORDER = Object.keys(JUNGLE);
export { SPECIES };
