// forms2.js: THE NEW SHAPES OF THE FLOWERS AND GRASSES. A better shape is the same species with form: 'second' (forms.js, one mechanism with the trees): the spec is BLOOMS['<id>-f2'], not listed, so no menu or word meets it; The woody ones are grove/forms2-woody.js and forms2-jungle.js. FORM_PETALS, defineFormRows(definePetal) their petal rows, defined once, as blooms.js loads (after every older row, so the older ids hold) FLOWER_FORMS [species, head patch, fields]: what differs from the species' own row
export const FORM_PETALS = [
  /* five notched petals round an orange eye; two deep lobes (campion); six smooth white tepals */
  ['primrose-2', { w: 0.5, peak: 0.76, b1: 0.85, b2: 0.3, notch: 0.24, veinN: 9, veinStr: 0.1, vein: '#e8d060', throat: '#e8a01c', throatSize: 0.2, crinkle: 0.02, trans: 0.85, sheen: 0.12, rough: 0.6, rIn: 0.62, nPet: 5, under: '#f8f0c0', underMix: 0.2 }],
  ['campion-2', { w: 0.5, peak: 0.72, b1: 1.0, b2: 0.3, notch: 0.34, veinN: 10, veinStr: 0.18, vein: '#a0245a', throat: '#f8e4ee', throatSize: 0.12, crinkle: 0.03, trans: 0.85, sheen: 0.15, rough: 0.55, rIn: 0.5, nPet: 5, under: '#e8a0c0', underMix: 0.2 }],
  ['anemone-2', { w: 0.34, peak: 0.5, b1: 0.6, b2: 0.55, veinN: 7, veinStr: 0.14, vein: '#d8c8d8', crinkle: 0.02, trans: 1.0, sheen: 0.15, rough: 0.55, rIn: 0.5, nPet: 7, under: '#e8c8dc', underMix: 0.45 }],
  ['awn-2', { w: 0.03, peak: 0.3, b1: 0.4, b2: 1.4, veinN: 0, tip: '#ffffff', tipMix: 0.35, trans: 1.3, sheen: 0.55, rough: 0.5 }],
];
export function defineFormRows(define) { for (const [n, row] of FORM_PETALS) define(n, row); }

export const FLOWER_FORMS = [
  ['primrose', { type: 'flat', petal: 'primrose-2', n: 5, open: 1.5, cupA: 0.12, curl: 0.12, tube: 0.42, tubeR: 0.075, calyx: '#a8b860', stamens: 0, size: 0.036, face: 0.45, nu: 4, nv: 5, sepals: null, whorls: [], centre: null },
    { height: 0.105, bend: 0.3, plant: { stalks: [15, 22], clump: 0.026, branch: 0, buds: [3, 5], spread: 0.75 }, stemR: 0.001, stem: '#b0a878', leaves: { shape: 'spoon', color: '#5a8a3a', n: 19, size: 0.092, hw: 0.024, arr: 'basal', rise: 0.52, arch: 0.92, fold: 0.34, yellow: 0.12 } }   /* lower and fuller: a cushion of flowers just over its leaves */],
  ['wood-anemone', { type: 'flat', petal: 'anemone-2', n: 6, open: 1.32, cupA: 0.3, curl: 0.16, tube: 0, calyx: '#8a9a58', stamens: 26, stamenLen: 0.17, filament: '#f0ecd0', anther: '#f0d848', boss: '#a8b848', size: 0.036, face: 0.3, whorls: [], sepals: null, centre: null },
    { bend: 0.2, plant: { stalks: [2, 4], clump: 0.05, branch: 0, buds: [0, 1], nodBud: true }, stemR: 0.0009, leaves: { shape: 'fl-buttercup', color: '#4a7a34', n: 3, size: 0.036, arr: 'ruff', at: 0.62, petiole: 0.016 } }],
  ['red-campion', { type: 'flat', petal: 'campion-2', n: 5, open: 1.46, cupA: 0.08, curl: 0.14, tube: 0.5, tubeR: 0.13, calyx: '#8a4a4a', stamens: 0, corona: '#fbf0f4', size: 0.029, face: 0.5, whorls: [], sepals: null, centre: null },
    { plant: { stalks: [2, 4], clump: 0.04, branch: 4, buds: [0, 1] }, leaves: { shape: 'fl-ovate', color: '#4a6a34', n: 5, size: 0.075, arr: 'opp', from: 0.05, to: 0.72, arch: 0.5 } }],
  ['forget-me-not', { type: 'cluster', count: 8, florR: 0.0044, spread: 0.0125, buds: 4 },
    { height: 0.24, bend: 0.25, plant: { stalks: [4, 6], clump: 0.035, spread: 0.3, branch: 3, buds: [0, 1] }, leaves: { shape: 'fl-lance', color: '#5a8a48', n: 5, size: 0.045, hw: 0.007, arr: 'alt', from: 0.05, to: 0.7, arch: 0.4 } }],
  /* these three are drawn by the meadow engine (their row's meadow key); their second form is a second species of it, so its sliders (heads, buds, cupped, ruffled, glow, pearl) stay */
  ['gentian', {}, { meadow: 'gentian2' }], ['lumen', {}, { meadow: 'lumen2' }], ['pearl-bloom', {}, { meadow: 'pearlBloom2' }],
  /* clipped by hand: the trunk runs into the body, the surface is a little uneven, the sprigs are finer and lie flat */
  ['topiary-ball', { type: 'clipped', shape: 'ball', count: 5200, sprig: 0.016, uneven: 0.03, stray: 0.05 }, { height: 0.07 }],
  ['topiary-cone', { type: 'clipped', shape: 'cone', count: 5200, sprig: 0.016, uneven: 0.028, stray: 0.05 }, { height: 0.07 }],
  ['topiary-column', { type: 'clipped', shape: 'column', count: 5400, sprig: 0.016, uneven: 0.028, stray: 0.05 }, { height: 0.07 }],
  ['topiary-tiers', { type: 'clipped', shape: 'tiers', count: 5200, sprig: 0.015, uneven: 0.035, stray: 0.06 }, { height: 0.12 }],
  /* a tall spiny egg in a cage of long bracts that curl up past it; a spiny ball under a shaving brush */
  ['teasel', { type: 'egg', size: 0.045, tall: 1.75, spines: 130, bracts: 7, belt: '#b8a0d0', florR: 0.0022 }, { plant: { stalks: [1, 2], clump: 0.05, spread: 0.12, branch: 4, buds: [0, 1] }, leaves: { shape: 'fl-lance', color: '#4a6a34', n: 7, size: 0.24, arr: 'opp', from: 0.06, to: 0.6, arch: 0.55 } }],
  ['spear-thistle', { type: 'thistle', size: 0.044, spines: 70, tuft: 46 }, { plant: { stalks: [2, 3], clump: 0.05, spread: 0.2, branch: 5, buds: [1, 2] }, leaves: { shape: 'fl-feather', color: '#5a7a48', n: 11, size: 0.27, hw: 0.045, arr: 'alt', from: 0.05, to: 0.7, arch: 0.6, fold: 0.35 } }],
  /* a rose on arching stems with buds beside it, fewer and larger petals */
  ['rose', { petals: 20, size: 0.088 }, { bend: 0.42, stemR: 0.0036, plant: { stalks: [2, 3], buds: [1, 2], clump: 0.05, spread: 0.3, branch: 1, thorns: 9 }, leaves: { shape: 'fl-leaflet', color: '#2f5a2a', n: 7, size: 0.055, arr: 'compound', leaflets: 5 } }],
  /* the ornamental grasses with blades as wide as their rows say (petals.js floors the older ones at 2 % of their length) */
  ['grass-fountain', { thin: true, nv: 6, blades: 64, riseEdge: 0.6, arch: 1.15 }, { height: 0.8, clumpH: 0.8, plant: { stalks: [1, 1], stemless: true } }],
  ['grass-fountain-autumn', { thin: true, nv: 6, blades: 64, riseEdge: 0.6, arch: 1.15 }, { height: 0.8, clumpH: 0.8, plant: { stalks: [1, 1], stemless: true } }],
  ['grass-moor', { thin: true, nv: 6, blades: 64, riseEdge: 0.7, arch: 0.8 }, { height: 1.4, clumpH: 1.4, plant: { stalks: [1, 1], stemless: true } }],
  ['grass-moor-autumn', { thin: true, nv: 6, blades: 64, riseEdge: 0.7, arch: 0.8 }, { height: 1.4, clumpH: 1.4, plant: { stalks: [1, 1], stemless: true } }],
  ['grass-switch', { thin: true, nv: 6, blades: 60 }, { height: 1.5, clumpH: 1.5, plant: { stalks: [1, 1], stemless: true } }],
  ['grass-switch-autumn', { thin: true, nv: 6, blades: 60 }, { height: 1.5, clumpH: 1.5, plant: { stalks: [1, 1], stemless: true } }],
  /* Stipa pennata: thread-fine blades and silver awns a hand long, streaming one way */
  ['feather-grass', { type: 'grassclump', crown: 0.05, sink: 0.012, blades: 84, leafH: 0.3, bladeW: 0.0009, thin: true, nv: 6, fold: 0.1, rise: 1.35, riseEdge: 0.9, arch: 0.7, lenVar: 0.4, dry: 0.1, leaf: '#7f9258', leaf2: '#a8b078', dryCol: '#c8b67c', culm: '#b8b080',
    culms: [9, 12], culmH: 0.52, culmLean: 0.22, culmNod: 0.35, panicle: { type: 'awns', count: 5, size: 0.26, wide: 1, droop: 1.15, color: '#e4dcc0', color2: '#fbf8ec' } }, { height: 0.72, clumpH: 0.72, bend: 0, plant: { stalks: [1, 1], stemless: true }, leaves: { shape: 'fl-linear', color: '#7f9258', n: 0, size: 0.3 } }],
  ['grass-mexican-feather', { blades: 90, bladeW: 0.0008, thin: true, nv: 6, crown: 0.055, riseEdge: 0.85, arch: 0.85, panicle: { type: 'awns', count: 7, size: 0.13, wide: 0.7, droop: 1.3, color: '#d9c48c', color2: '#f4eac8' } }, { height: 0.62, clumpH: 0.62, plant: { stalks: [1, 1], stemless: true } }],
  ['grass-mexican-feather-autumn', { blades: 90, bladeW: 0.0008, thin: true, nv: 6, crown: 0.055, riseEdge: 0.85, arch: 0.85, panicle: { type: 'awns', count: 7, size: 0.13, wide: 0.7, droop: 1.3, color: '#e0cc94', color2: '#f6eccc' } }, { height: 0.62, clumpH: 0.62, plant: { stalks: [1, 1], stemless: true } }],
];

