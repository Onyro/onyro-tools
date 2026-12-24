// hybrid/parts.js: THE MEMBERS A HYBRID TREE IS MIXED FROM. Three swappable families, data only: SKELETONS the branch architecture: a botany parameter set (botany/arch.js growSkeleton, Weber and Penn levels 0 to 4) per form, bent by the shared shape knobs COVERINGS what dresses the branches along their length: anemone tendrils, cilia, beads, frill collars, or none TIPS what crowns each branch tip: the playground's Palette tiles, crossed and varied like any knob A new member is one row here and one builder in mesh.js; the Remix view lists every row as a tile.

/** the six colour roles a palette fills (the colour knobs of the element) */
export const COLOUR_KEYS = ['colBark', 'colBranch', 'colCover', 'colCoverTip', 'colTip', 'colGlow'];
const pal = (name, words, c) => ({ name, words, cols: Object.fromEntries(COLOUR_KEYS.map((k, i) => [k, c[i]])) });
import { reefTips } from './tideglass.js';
export const PALETTES = {
  'coral-dusk': pal('Coral dusk', 'plum bark, peach limbs, coral tendrils with cream tips', ['#5a3a48', '#c4877a', '#ef9f86', '#ffe0c8', '#ff7f66', '#ffc29a']),
  'abyss-glow': pal('Abyss glow', 'ink-blue bark, teal limbs, glowing aqua tips', ['#17213a', '#2c4b6b', '#36a0a6', '#a4f7ea', '#58e3d2', '#8dfff1']),
  orchid: pal('Orchid', 'aubergine bark, mauve limbs, pink tendrils, magenta tips', ['#3b2843', '#87588c', '#d48ac3', '#ffe3f3', '#ee6aae', '#ffb5dd']),
  'moss-gold': pal('Moss gold', 'olive bark, moss limbs, chartreuse cover, amber tips', ['#373722', '#6c7739', '#a6b749', '#f0e38c', '#f0b03c', '#ffd86e']),
  'ivory-pearl': pal('Ivory pearl', 'taupe bark, bone limbs, ivory beads with blush tips', ['#857869', '#d6c8b5', '#eee4d6', '#fffaf1', '#f0c4ba', '#fff0df']),
  lagoon: pal('Lagoon', 'deep green bark, sea-green limbs, aqua tendrils, coral tips', ['#22413c', '#3d7a6b', '#69c5ae', '#d6fff1', '#ff9076', '#ffd2b2']),
  ember: pal('Ember', 'charcoal bark, rust limbs, flame cover, gold glow', ['#211b1b', '#583126', '#b4523a', '#ffae6e', '#ffcc58', '#ffe49c']),
  'lilac-frost': pal('Lilac frost', 'slate bark, lilac limbs, periwinkle cover, ice tips', ['#47425d', '#8c84b6', '#b7b0e5', '#eef2ff', '#a4d6ff', '#e0f5ff']),
  lagoonBell: pal('Ultraviolet tide','amethyst, orchid, clear turquoise and lime',['#250d5f','#8522eb','#b357fe','#19eabb','#774dff','#bef849']),
  aurora: pal('Aurora tide','deep violet, warm apricot, opal pink and glacial blue',['#24133f','#60366c','#ed97b3','#ffc889','#9fefff','#ff89bb']),
  vesper: pal('Vesper colony','blue velvet, turquoise, chartreuse and ember orange',['#121530','#253f82','#2765a8','#8ccff2','#e1ef58','#ff6726']),
  moonmilk: pal('Moon milk','sea glass, pearl, mauve tips and a violet throat',['#291b43','#424880','#85b6ba','#ffffcd','#a187e3','#e396e7']),
  lagoonFire: pal('Fire lagoon', 'ink violet, crimson, sunlit amber and bioluminescent surf', ['#26123f','#3d3489','#fa527a','#ffbf70','#ff3669','#74ffef']),
  ion: pal('Ion garden', 'navy, viridian, luminous orchid and a mint fringe', ['#15243d','#146681','#24c9b9','#90ffcd','#9b55ed','#ff76cf']),
  ghostReef: pal('Ghost reef', 'smoky rose, porcelain, crimson and warm gold', ['#361c39','#9e3758','#ff9261','#fff5dc','#ff534d','#ffe77c']),
  nacre: pal('Porcelain tide', 'petrol blue, rose opal and apricot', ['#153654','#287b86','#d95871','#ffe5bb','#ff965c','#ffe398']),
  nightfire: pal('Nightfire', 'mulberry, electric orchid and cyan', ['#271440','#74358a','#da358c','#ffe1b3','#916bea','#44ffea']),
  brine: pal('Glacial brine', 'lapis, turquoise and acid gold', ['#111338','#166391','#15adad','#b4fff3','#6ad9bc','#ffdb48']),
};

/** one botany level: len (share of the parent), n (children), down (degrees from the parent), curve / curveBack (degrees over the stem), curveV, rot (degrees round the parent; below 0
 *  alternates by 180, a flat fan), res (segments), up (pull up, below 0 a droop), twist, taper, start */
const lv = (o) => ({ len: 0.5, lenV: 0.08, n: 4, start: 0, taper: 0.85, curve: 0, curveV: 12, curveBack: 0, res: 5, down: 45, downV: 10, rot: 137.5, rotV: 12, splits: 0, ...o });
/** THE SKELETONS: a botany parameter set each (shape: the crown outline of the paper, 0 conical, 1 spherical, 2 hemispherical, 3 cylindrical, 6 inverse conical, 7 tend flame); all five levels
 *  are given, the element's Levels knob uses the first 1 to 5. crown: the crown's radius over the height (the planner's spacing). */
export const SKELETONS = {
  weeping: { name: 'Weeping', words: 'arching limbs that fall in long curtains', crown: 0.42, shape: 7, baseSize: 0.32, ratio: 0.028, flare: 0.5,
    L: [lv({ len: 1, n: 1, res: 9, curveV: 14, taper: 0.9 }), lv({ n: 9, len: 0.55, down: 52, downV: 14, curve: 40, curveBack: -120, res: 7 }), lv({ n: 5, len: 0.62, down: 62, curve: -55, res: 6, up: -1.6 }),
      lv({ n: 4, len: 0.55, down: 38, curve: -35, res: 4, up: -2 }), lv({ n: 3, len: 0.5, down: 30, curve: -20, res: 3, up: -2 })] },
  spire: { name: 'Spire', words: 'a tall cone of short upturned tiers', crown: 0.22, shape: 0, baseSize: 0.22, ratio: 0.024, flare: 0.4,
    L: [lv({ len: 1, n: 1, res: 11, curveV: 6, taper: 0.95 }), lv({ n: 15, len: 0.36, down: 62, downV: 8, curve: 28, res: 5, rot: 137.5 }), lv({ n: 5, len: 0.46, down: 42, curve: 16, res: 4 }),
      lv({ n: 3, len: 0.45, down: 36, curve: 10, res: 3 }), lv({ n: 2, len: 0.5, down: 30, res: 3 })] },
  fan: { name: 'Fan', words: 'a flat sea fan opening from a short stem', crown: 0.45, shape: 3, baseSize: 0.12, ratio: 0.04, flare: 0.6,
    L: [lv({ len: 0.4, n: 1, res: 6, curveV: 8, taper: 0.8 }), lv({ n: 9, len: 1.9, lenV: 0.2, down: 52, downV: 22, curve: -14, curveV: 16, res: 8, rot: -6, rotV: 4 }), lv({ n: 5, len: 0.5, down: 32, curve: 8, res: 5, rot: -24 }),
      lv({ n: 4, len: 0.5, down: 28, res: 4, rot: -24 }), lv({ n: 3, len: 0.48, down: 26, res: 3, rot: -24 })] },
  candelabra: { name: 'Candelabra', words: 'level arms that turn up into candles', crown: 0.33, shape: 3, baseSize: 0.34, ratio: 0.03, flare: 0.5,
    L: [lv({ len: 1, n: 1, res: 9, curveV: 6, taper: 0.9 }), lv({ n: 6, len: 0.62, down: 88, downV: 4, curve: 100, curveV: 6, res: 9 }), lv({ n: 3, len: 0.5, down: 82, curve: 86, res: 6 }),
      lv({ n: 2, len: 0.5, down: 72, curve: 62, res: 5 }), lv({ n: 2, len: 0.5, down: 60, curve: 40, res: 4 })] },
  cloud: { name: 'Cloud', words: 'a round, wandering crown like a cumulus', crown: 0.46, shape: 1, baseSize: 0.3, ratio: 0.026, flare: 0.4,
    L: [lv({ len: 1, n: 1, res: 9, curveV: 18, taper: 0.9 }), lv({ n: 12, len: 0.5, down: 55, downV: 24, curveV: 60, res: 6, twist: 8 }), lv({ n: 5, len: 0.55, down: 46, curveV: 50, res: 5, twist: 8 }),
      lv({ n: 4, len: 0.5, down: 40, curveV: 40, res: 4 }), lv({ n: 3, len: 0.46, down: 40, curveV: 30, res: 3 })] },
  lantern: { name: 'Lantern', words: 'an umbrella of ribs that bow down at the edge', crown: 0.5, shape: 2, baseSize: 0.5, ratio: 0.03, flare: 0.5,
    L: [lv({ len: 1, n: 1, res: 9, curveV: 8, taper: 0.9 }), lv({ n: 8, len: 0.62, down: 72, downV: 8, curve: -72, res: 8 }), lv({ n: 4, len: 0.5, down: 50, curve: -40, res: 6, up: -1.5 }),
      lv({ n: 3, len: 0.45, down: 32, curve: -22, res: 4, up: -2 }), lv({ n: 2, len: 0.4, down: 28, res: 3 })] },
  /* item's own knobs, read only); only Height scales it. The shape knobs leave it as it is; covering and tips follow its own branch chains, and Second growth starts at its first split */
  discL: { name: 'Disc L-system', words: 'the branching anemone, forks carrying a colony of crowns', crown: 0.6,
    shape: 1, baseSize: 0.4, ratio: 0.025, flare: 0.4, L: [] },
};

/** THE COVERINGS (along the branches): kind names the builder in mesh.js; sites the most sites at the full level (at Density 1); cost the triangles per site at full (a guide for the budget) */
export const COVERINGS = {
  tendrils: { name: 'Tendrils', words: 'long anemone tendrils that hang and curl', sites: 620, cost: 70 },
  cilia: { name: 'Cilia', words: 'a fine fur of short straight cilia', sites: 1500, cost: 16 },
  beads: { name: 'Beads', words: 'beads sitting on the limbs, a few hanging strings', sites: 760, cost: 48 },
  frills: { name: 'Frills', words: 'ruffled collars round the limbs', sites: 300, cost: 110 },
  /* small coral blades along the limbs, from the frond engine (coral-fronds/frond.js) */
  none: { name: 'Bare', words: 'nothing along the limbs', sites: 0, cost: 0 },
};
/** THE TIPS (at the end of each finest branch) */
export const TIPS = {
  bulbs: { name: 'Bulbs', words: 'ribbed onion bulbs with a glowing cap', most: 140, cost: 230 },
  beads: { name: 'Bead clusters', words: 'clusters of pearls', most: 220, cost: 100 },
  cups: { name: 'Frilled cups', words: 'scalloped trumpet cups with a beaded rim', most: 110, cost: 300 },
  tufts: { name: 'Tendril tufts', words: 'anemone crowns of curling tendrils', most: 120, cost: 320 },
  alien: { name: 'Alien columns', words: 'little frilled columns from an alien sheet', most: 26, cost: 1250 },
  /* the coral fronds family's members at every tip (coral-fronds/frond.js; the Frond knobs shape them, Tip size sizes them, Tip count is their density) */
  none: { name: 'Bare', words: 'nothing at the tips', sites: 0, most: 0, cost: 0 },
  ...reefTips,
};
