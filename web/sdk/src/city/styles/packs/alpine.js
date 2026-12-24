// Alpine chalet (Tyrol, Bernese Oberland). A whitewashed stone ground storey, larch log or board upper storeys,
// a low gable facing the valley with very deep eaves and verges, a wooden gallery running across the gable front,
// shingle roof, painted shutters and red geraniums in flower boxes.
export default {
  id: 'alpine', label: 'Alpine chalet', region: 'Austria, Switzerland, Bavaria', era: '17th–20th century',
  description: 'Whitewashed stone below, dark larch boards above, a low gable to the valley with deep eaves, wooden galleries, geraniums.',
  types: ['house', 'barn', 'shop', 'church'],
  proportions: { storeyHeight: [2.5, 2.7], groundStorey: 2.8, plinth: 0.4, wallThickness: 0.5, bayWidth: [1.7, 2.1], margin: 0.8, windowWidth: 0.85, windowHeight: 1.05,
    sillHeight: 0.85, doorWidth: 1.0, doorHeight: 2.0, reveal: 0.12, pitch: [20, 26], overhang: [1.2, 1.5], rake: [1.3, 1.6], lean: 0.3, jitter: 0.02 },
  massing: { storeys: [2, 3], footprintWidth: [10, 13], footprintDepth: [10, 13], ridgeAcross: 1 },
  roof: { forms: 'gable', covering: 'shingle', ridgeSag: 0.05, chimneys: 1, chimneyAt: 'slope', gutters: 0, brackets: 1 },
  openings: { window: 'casement', glazingCols: 2, glazingRows: 3, shutters: 0.9, shutterOpen: 0.75, shutterKind: 'panel', door: 'plank', lintel: 'none' },
  elements: { quoins: 0, baseCourse: 0.5, balconies: 0, balconyRun: 1, flowerBoxes: 0.85 },
  materials: { wall: 'rubble', upperWall: 'boards', renderCover: 1, renderChance: 1, metal: 'iron', interior: 'home' },
  wear: { lichenAmount: 1.3, climate: 'cold' },
  palette: {
    wall: [[0.93, 0.92, 0.88], [0.90, 0.88, 0.82]], masonry: [[0.55, 0.53, 0.50]], trim: [[0.62, 0.60, 0.56]],
    shutter: [[0.22, 0.35, 0.22], [0.55, 0.14, 0.12], [0.28, 0.20, 0.14]], frame: [[0.90, 0.88, 0.84], [0.30, 0.22, 0.15]],
    roof: [[0.42, 0.33, 0.25], [0.36, 0.30, 0.25]], metal: [[0.1, 0.1, 0.1]], timber: [[0.34, 0.22, 0.13], [0.28, 0.18, 0.11], [0.40, 0.27, 0.16]],
  },
  street: { mix: [{ type: 'house', weight: 4 }, { type: 'barn', weight: 1 }], lane: 'gravel', width: 5, gap: [8, 14], setback: [2, 6] },
  presets: {
    'Alpine chalet': { desc: 'Whitewashed stone below, larch above, deep eaves, galleries and geraniums.', knobs: {}, wear: { age: 0.5 } },
    'Alpine chalet in snow': { climate: 'cold', desc: 'Midwinter: snow on the roof and sills, larch gone silver.', knobs: { weathering: 1.2 }, wear: { age: 0.6, snow: 0.85 } },
    'Alpine chalet, ruined': { desc: 'A collapsed alm hut: shingles gone, boards split.', knobs: { ruin: 0.65, weathering: 1.6 }, wear: { age: 0.9 } },
  },
};
