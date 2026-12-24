// country-trees.js: the English and Greek countryside's woody plants on the grove engine. Sixteen species, each a record of the grove engine (space colonisation, meshlet crowns, cards mid, impostor far) made from the records it already has: trees sweet chestnut (spiral-furrowed bole, long toothed leaves, cream catkins), holly (dark spiny glossy leaves, red berries), yew (dark flat needles, red-brown bark, a broad low dome), strawberry tree (red peeling bark, glossy toothed leaves, red fruit), Greek fir (a dark cone of stiff needles) shrubs gorse (a spiny mound in yellow flower), myrtle (small glossy leaves, white flowers), kermes oak (a holly-leaved grey-green scrub oak), blackthorn (white blossom, sloes), elder (pinnate leaves, cream flat flower heads), dog rose (arching canes, pink flowers), blackberry (a bramble mound, berries), honeysuckle (a scrambling tangle, cream trumpets), cistus (grey leaves, pink rock roses), Greek sage (a grey-white cushion, lilac whorls), spiny burnet (a low thorny cushion of the phrygana) Flowers and fruit are the engine's bloom: a share of the leaf sprays in the flower colour (canopy-trees.js; groveColours reads it with the Blossom colour and amount dials). Three leaf tiles join the card atlas (chestnut, holly, yew: drawn by the atlas's own spray drawer, no new drawing code; 20 tiles still fit its 5 rows) and four near forms join leaf-crown.js FORMS. addCountryTrees() is called once by jungle-species.js after the jungle's own tiles. Tile ids are indices into LEAF_TILES (+ its length for a card's second spray), so adding tiles renumbers the second sprays of every species and moves ivy (ivy.js pushes its tile after, when it loads later): the grove bake key carries the table (trees.js groveBakeKey, gb7).
import { SPECIES, SPRAYS, LEAF_TILES } from './tree-species.js';

const merge = (base, over) => {
  const out = {};
  for (const k of new Set([...Object.keys(base), ...Object.keys(over)])) {
    const b = base[k], o = over[k];
    out[k] = (b && o && typeof b === 'object' && !Array.isArray(b)) ? { ...b, ...o } : (o !== undefined ? o : b);
  }
  return out;
};

/** the card tiles: long toothed chestnut leaves, a holly's spiny ovals (a deep serration on the ovate), the yew's flat dark needles */
export const COUNTRY_SPRAYS = {
  chestnut: { layout: 'cluster', shape: 'lance', count: 10, len: 0.34, width: 0.26, under: 0.2, serrate: 0.08 },
  holly: { layout: 'cluster', shape: 'ovate', count: 14, len: 0.17, width: 0.62, under: 0.3, serrate: 0.17 },
  yew: { layout: 'needles', count: 90, len: 0.15, width: 0.02, under: 0.2 },
};

export const COUNTRY_GROVE = {
  chestnut: merge(SPECIES.oak, {
    label: 'Sweet chestnut', group: 'broadleaf', height: 24, leaf: 'chestnut', crownLeaf: 'chestnut', gloss: 0.3,
    crown: { base: 0.2, width: 0.62, peak: 0.45, round: 0.7, irregular: 0.35, shell: 0.6, lobes: 12, lobeSize: 0.14, clump: 0.6, holes: 0.3, attractors: 2800 },
    trunk: { radius: 0.05, leader: 0.3, leaders: 2, splitAt: 0.3, leaderAngle: 0.45, flare: 0.6, lumps: 0.25, twist: 0.45 },
    grow: { tropism: 0.05, gnarl: 0.42 },
    cards: { size: 0.46, perTwig: 9 },
    bark: { furrow: 0.95, plates: 0.25, scale: 0.18 },
    tint: { leaf: [0.95, 1.0, 0.86], bark: [0.86, 0.8, 0.74] },
    bloom: { share: 0.05, colour: '#e6d99a' },
  }),
  holly: merge(SPECIES.box, {
    label: 'Holly', group: 'broadleaf', height: 9, leaf: 'holly', crownLeaf: 'holly', gloss: 0.75,
    crown: { base: 0.06, width: 0.38, peak: 0.34, round: 0.9, irregular: 0.22, shell: 0.88, lobes: 10, lobeSize: 0.12, clump: 0.4, holes: 0.07, holeScale: 0.1, attractors: 2600 },
    trunk: { radius: 0.022, leader: 0.75, stems: 1, stemSpread: 0, leaderAngle: 0.35, flare: 0.25, lumps: 0.05, lean: 0.02, sweep: 0.04 },
    grow: { step: 0.03, tropism: 0.3, gnarl: 0.25 },
    twig: { splits: 2, length: 0.14, angle: 0.55, radius: 0.003 },
    cards: { size: 0.3, perTwig: 9, up: 0.4 },
    bark: { furrow: 0.08, plates: 0.04, scale: 0.12 },
    tint: { leaf: [0.82, 0.92, 0.84], bark: [0.78, 0.8, 0.76] },
    barkColour: '#7c7c70',
    bloom: { share: 0.08, colour: '#c8181a' },
  }),
  yew: merge(SPECIES.oak, {
    label: 'Yew', group: 'conifer', height: 14, leaf: 'yew', crownLeaf: 'yew', gloss: 0.35,
    crown: { base: 0.05, width: 0.55, peak: 0.42, round: 0.8, irregular: 0.25, shell: 0.92, lobes: 12, lobeSize: 0.1, clump: 0.45, holes: 0.05, holeScale: 0.08, attractors: 3400 },
    trunk: { radius: 0.06, leader: 0.15, leaders: 4, splitAt: 0.08, leaderAngle: 0.55, stems: 1, flare: 0.75, flareLobes: 7, lumps: 0.45, twist: 0.25 },
    grow: { step: 0.028, tropism: 0.0, gnarl: 0.5 },
    twig: { splits: 2, length: 0.18, angle: 0.6, radius: 0.0035 },
    cards: { size: 0.42, perTwig: 12, droop: 0.15, up: 0.3 },
    bark: { furrow: 0.35, plates: 0.75, scale: 0.12 },
    tint: { leaf: [0.62, 0.72, 0.64], bark: [1.0, 0.9, 0.85] },
    barkColour: '#5e3e30',
    bloom: { share: 0.03, colour: '#d01e28' },
  }),
  arbutus: merge(SPECIES.hawthorn, {
    label: 'Strawberry tree', group: 'broadleaf', height: 7, leaf: 'chestnut', crownLeaf: 'cherry', gloss: 0.6,
    crown: { base: 0.18, width: 0.5, peak: 0.5, round: 0.75, irregular: 0.4, shell: 0.65, lobes: 9, lobeSize: 0.17, clump: 0.6, holes: 0.3, holeScale: 0.12, attractors: 1900 },
    trunk: { radius: 0.026, leader: 0.3, stems: 3, stemSpread: 0.3, leaderAngle: 0.45, flare: 0.25, lumps: 0.18, lean: 0.06, sweep: 0.14, twist: 0.2 },
    grow: { step: 0.03, tropism: 0.05, gnarl: 0.6 },
    twig: { splits: 2, length: 0.17, angle: 0.6, radius: 0.0035 },
    cards: { size: 0.3, perTwig: 6, up: 0.4 },
    bark: { furrow: 0.15, plates: 0.6, scale: 0.16 },
    tint: { leaf: [0.86, 0.94, 0.84], bark: [1.15, 0.8, 0.7] },
    barkColour: '#9a4630',
    bloom: { share: 0.12, colour: '#d8361c' },
  }),
  'greek-fir': merge(SPECIES.oak, {
    label: 'Greek fir', group: 'conifer', height: 24, leaf: 'yew', crownLeaf: 'spruce', gloss: 0.2,
    crown: { base: 0.08, width: 0.22, peak: 0.22, round: 1.1, irregular: 0.2, shell: 0.8, lobes: 14, lobeSize: 0.08, clump: 0.55, holes: 0.14, holeScale: 0.08, attractors: 3000 },
    trunk: { radius: 0.03, leader: 0.95, leaders: 1, splitAt: 0, flare: 0.35, flareLobes: 6, lumps: 0.06, lean: 0.01, sweep: 0.02, twist: 0 },
    grow: { step: 0.024, influence: 6, tropism: 0.55, gnarl: 0.2 },
    twig: { splits: 2, length: 0.24, angle: 0.75, radius: 0.004 },
    cards: { size: 0.5, perTwig: 12, droop: 0.05, up: 0.2 },
    bark: { furrow: 0.45, plates: 0.35, scale: 0.12 },
    tint: { leaf: [0.72, 0.82, 0.8], bark: [0.8, 0.78, 0.76] },
  }),
  gorse: merge(SPECIES.box, {
    label: 'Gorse', group: 'shrub', height: 1.8, leaf: 'pine', crownLeaf: 'gorse', gloss: 0.15,
    crown: { base: 0.04, width: 0.6, peak: 0.45, round: 0.7, irregular: 0.4, shell: 0.75, lobes: 9, lobeSize: 0.22, clump: 0.55, holes: 0.14, holeScale: 0.18, attractors: 1500 },
    trunk: { radius: 0.014, leader: 0.4, stems: 7, stemSpread: 0.35, leaderAngle: 0.45, lumps: 0.05, sweep: 0.08 },
    grow: { step: 0.04, tropism: 0.1, gnarl: 0.5 },
    twig: { splits: 2, length: 0.1, angle: 0.7, radius: 0.002 },
    cards: { size: 0.2, perTwig: 5, up: 0.5 },
    tint: { leaf: [0.74, 0.86, 0.68], bark: [0.7, 0.62, 0.5] },
    bloom: { share: 0.42, colour: '#f2c418' },
  }),
  myrtle: merge(SPECIES.box, {
    label: 'Myrtle', group: 'shrub', height: 3, leaf: 'box', crownLeaf: 'box', gloss: 0.6,
    crown: { base: 0.03, width: 0.55, peak: 0.5, round: 0.8, irregular: 0.28, shell: 0.85, lobes: 9, lobeSize: 0.16, clump: 0.45, holes: 0.1, holeScale: 0.14, attractors: 1800 },
    trunk: { radius: 0.016, leader: 0.45, stems: 5, stemSpread: 0.25, leaderAngle: 0.4, lumps: 0.08, sweep: 0.06 },
    grow: { step: 0.04, tropism: 0.15, gnarl: 0.4 },
    cards: { size: 0.19, perTwig: 7, up: 0.45 },
    tint: { leaf: [0.86, 0.96, 0.84], bark: [1.0, 0.86, 0.72] },
    bloom: { share: 0.18, colour: '#f5f1e4' },
  }),
  'kermes-oak': merge(SPECIES.box, {
    label: 'Kermes oak', group: 'shrub', height: 2.5, leaf: 'holly', crownLeaf: 'holly', gloss: 0.45,
    crown: { base: 0.02, width: 0.65, peak: 0.42, round: 0.7, irregular: 0.4, shell: 0.88, lobes: 10, lobeSize: 0.18, clump: 0.5, holes: 0.07, holeScale: 0.14, attractors: 1800 },
    trunk: { radius: 0.018, leader: 0.35, stems: 6, stemSpread: 0.35, leaderAngle: 0.45, lumps: 0.15, sweep: 0.1 },
    grow: { step: 0.04, tropism: 0.0, gnarl: 0.65 },
    cards: { size: 0.18, perTwig: 8, up: 0.45 },
    tint: { leaf: [0.88, 0.94, 0.84], bark: [0.85, 0.8, 0.72] },
  }),
  blackthorn: merge(SPECIES.hawthorn, {
    label: 'Blackthorn', group: 'shrub', height: 3.5, leaf: 'box', crownLeaf: 'box', gloss: 0.2,
    crown: { base: 0.06, width: 0.5, peak: 0.5, round: 0.65, irregular: 0.5, shell: 0.7, lobes: 9, lobeSize: 0.18, clump: 0.6, holes: 0.3, attractors: 1600 },
    trunk: { radius: 0.02, leader: 0.3, stems: 6, stemSpread: 0.35, leaderAngle: 0.45, lumps: 0.2, sweep: 0.12 },
    grow: { step: 0.032, tropism: -0.02, gnarl: 0.7 },
    cards: { size: 0.2, perTwig: 4 },
    bark: { furrow: 0.3, plates: 0.2, scale: 0.1 },
    tint: { leaf: [0.86, 0.92, 0.86], bark: [0.5, 0.46, 0.46] },
    bloom: { share: 0.3, colour: '#f6f4ee' },
  }),
  elder: merge(SPECIES.hazel, {
    label: 'Elder', group: 'shrub', height: 6, leaf: 'ash', crownLeaf: 'ash', gloss: 0.15,
    crown: { base: 0.15, width: 0.55, peak: 0.55, round: 0.7, irregular: 0.45, shell: 0.6, lobes: 8, lobeSize: 0.2, clump: 0.55, holes: 0.34, holeScale: 0.15, attractors: 1500 },
    trunk: { radius: 0.02, leader: 0.4, stems: 5, stemSpread: 0.4, leaderAngle: 0.45, lumps: 0.2, sweep: 0.2 },
    grow: { step: 0.035, tropism: -0.05, gnarl: 0.45 },
    cards: { size: 0.32, perTwig: 4 },
    bark: { furrow: 0.55, plates: 0.2, scale: 0.14 },
    tint: { leaf: [0.9, 0.98, 0.86], bark: [0.9, 0.86, 0.76] },
    bloom: { share: 0.22, colour: '#f0ead0' },
  }),
  'dog-rose': merge(SPECIES.hazel, {
    label: 'Dog rose', group: 'shrub', height: 2.5, leaf: 'ash', crownLeaf: 'rose', gloss: 0.3,
    crown: { base: 0.02, width: 0.6, peak: 0.5, round: 0.6, irregular: 0.55, shell: 0.6, lobes: 8, lobeSize: 0.22, clump: 0.5, holes: 0.38, holeScale: 0.18, attractors: 1300 },
    trunk: { radius: 0.008, leader: 0.6, stems: 9, stemSpread: 0.6, leaderAngle: 0.5, lumps: 0.02, sweep: 0.35 },
    grow: { step: 0.04, tropism: -0.12, gnarl: 0.35 },
    cards: { size: 0.22, perTwig: 4 },
    tint: { leaf: [0.86, 0.94, 0.84], bark: [0.9, 0.95, 0.75] },
    bloom: { share: 0.16, colour: '#f2b6c6' },
  }),
  blackberry: merge(SPECIES.hazel, {
    label: 'Blackberry', group: 'shrub', height: 1.4, leaf: 'bramble', crownLeaf: 'bramble', gloss: 0.3,
    crown: { base: 0.02, width: 0.85, peak: 0.4, round: 0.55, irregular: 0.5, shell: 0.7, lobes: 9, lobeSize: 0.22, clump: 0.55, holes: 0.2, holeScale: 0.2, attractors: 1400 },
    trunk: { radius: 0.007, leader: 0.6, stems: 10, stemSpread: 0.8, leaderAngle: 0.6, lumps: 0.02, sweep: 0.45 },
    grow: { step: 0.045, tropism: -0.25, gnarl: 0.35 },
    cards: { size: 0.22, perTwig: 4 },
    tint: { leaf: [0.84, 0.9, 0.82], bark: [0.9, 0.7, 0.7] },
    bloom: { share: 0.12, colour: '#2a1426' },
  }),
  honeysuckle: merge(SPECIES.hazel, {
    label: 'Honeysuckle', group: 'shrub', height: 2.2, leaf: 'beech', crownLeaf: 'twiner', gloss: 0.25,
    crown: { base: 0.02, width: 0.6, peak: 0.55, round: 0.6, irregular: 0.6, shell: 0.62, lobes: 8, lobeSize: 0.22, clump: 0.55, holes: 0.36, holeScale: 0.2, attractors: 1200 },
    trunk: { radius: 0.006, leader: 0.6, stems: 8, stemSpread: 0.5, leaderAngle: 0.55, lumps: 0.02, sweep: 0.4, twist: 0.6 },
    grow: { step: 0.04, tropism: 0.05, gnarl: 0.8 },
    cards: { size: 0.2, perTwig: 4 },
    tint: { leaf: [0.86, 0.94, 0.88], bark: [0.95, 0.8, 0.7] },
    bloom: { share: 0.2, colour: '#f4dc9c' },
  }),
  cistus: merge(SPECIES.box, {
    label: 'Cistus', group: 'shrub', height: 1.0, leaf: 'olive', crownLeaf: 'shrublet', gloss: 0.1,
    crown: { base: 0.04, width: 0.6, peak: 0.45, round: 0.7, irregular: 0.35, shell: 0.75, lobes: 8, lobeSize: 0.2, clump: 0.5, holes: 0.16, holeScale: 0.18, attractors: 1200 },
    trunk: { radius: 0.012, leader: 0.4, stems: 6, stemSpread: 0.3, leaderAngle: 0.45, lumps: 0.06, sweep: 0.08 },
    grow: { step: 0.045, tropism: 0.1, gnarl: 0.45 },
    cards: { size: 0.16, perTwig: 5, up: 0.5 },
    tint: { leaf: [0.9, 0.94, 0.86], bark: [0.86, 0.76, 0.66] },
    bloom: { share: 0.2, colour: '#e88cb6' },
  }),
  'greek-sage': merge(SPECIES.box, {
    label: 'Greek sage', group: 'shrub', height: 0.8, leaf: 'olive', crownLeaf: 'shrublet', gloss: 0.05,
    crown: { base: 0.04, width: 0.6, peak: 0.45, round: 0.8, irregular: 0.3, shell: 0.8, lobes: 8, lobeSize: 0.2, clump: 0.5, holes: 0.14, holeScale: 0.18, attractors: 1100 },
    trunk: { radius: 0.01, leader: 0.4, stems: 7, stemSpread: 0.3, leaderAngle: 0.45, lumps: 0.04, sweep: 0.06 },
    grow: { step: 0.045, tropism: 0.2, gnarl: 0.4 },
    cards: { size: 0.15, perTwig: 5, up: 0.55 },
    tint: { leaf: [1.05, 1.05, 1.0], bark: [0.86, 0.8, 0.72] },
    bloom: { share: 0.15, colour: '#b8a2d8' },
  }),
  'spiny-burnet': merge(SPECIES.box, {
    label: 'Spiny burnet', group: 'shrub', height: 0.5, leaf: 'box', crownLeaf: 'burnet', gloss: 0.1,
    crown: { base: 0.02, width: 0.75, peak: 0.4, round: 0.75, irregular: 0.3, shell: 0.85, lobes: 7, lobeSize: 0.2, clump: 0.45, holes: 0.1, holeScale: 0.2, attractors: 1000 },
    trunk: { radius: 0.009, leader: 0.3, stems: 8, stemSpread: 0.4, leaderAngle: 0.5, lumps: 0.05, sweep: 0.05 },
    grow: { step: 0.05, tropism: 0.05, gnarl: 0.75 },
    cards: { size: 0.12, perTwig: 5, up: 0.5 },
    tint: { leaf: [0.84, 0.9, 0.78], bark: [0.7, 0.62, 0.55] },
    bloom: { share: 0.08, colour: '#b8402a' },
  }),
};

let added = false;
/** the tiles, sprays and records into the grove's tables (once) */
export function addCountryTrees() {
  if (added) return; added = true;
  for (const [k, s] of Object.entries(COUNTRY_SPRAYS)) { SPRAYS[k] = s; if (!LEAF_TILES.includes(k)) LEAF_TILES.push(k); }
  Object.assign(SPECIES, COUNTRY_GROVE);
}
