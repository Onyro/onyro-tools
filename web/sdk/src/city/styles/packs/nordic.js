// Nordic timber house (Sweden, Norway). Vertical board-and-batten or log walls painted falu red, ochre or white,
// white window frames and corner boards, a steep gable roof of tile, metal or turf, one and a half storeys.
export default {
  id: 'nordic', label: 'Nordic timber house', region: 'Sweden, Norway', era: '18th century to today',
  description: 'Falu-red board walls, white frames and trims, steep gable roof of black tile, metal or turf.',
  types: ['house', 'barn', 'church', 'shop'],
  proportions: { storeyHeight: [2.5, 2.7], plinth: [0.45, 0.65], wallThickness: 0.25, bayWidth: [2.0, 2.6], margin: 0.6, windowWidth: 0.8, windowHeight: 1.25,
    sillHeight: 0.8, doorWidth: 0.95, doorHeight: 2.1, reveal: 0.08, pitch: [36, 45], overhang: 0.4, rake: 0.3, lean: 0.4, jitter: 0.02 },
  massing: { storeys: [1, 2], footprintWidth: [9, 12], footprintDepth: [6, 7.5] },
  roof: { forms: 'gable', covering: ['plain-tile', 'metal', 'sod'], ridgeSag: 0.07, chimneys: 1, chimneyAt: 'centre', gutters: 1 },
  openings: { window: 'casement', glazingCols: 2, glazingRows: 3, shutters: 0, door: 'panel', lintel: 'none' },
  elements: { quoins: 0, baseCourse: 0.55, balconies: 0, veranda: [0, 1.6], verandaSides: 'front', verandaRail: 1 },
  materials: { wall: 'boards', renderCover: 1, renderChance: 1, metal: 'zinc', interior: 'home' },
  wear: { lichenAmount: 1.5, climate: 'cold' },
  palette: {
    wall: [[0.55, 0.16, 0.12], [0.50, 0.14, 0.11], [0.80, 0.62, 0.32], [0.92, 0.91, 0.87]], masonry: [[0.45, 0.44, 0.42]], trim: [[0.92, 0.92, 0.90]],
    shutter: [[0.92, 0.92, 0.90], [0.18, 0.28, 0.24]], frame: [[0.94, 0.94, 0.92]], roof: [[0.12, 0.12, 0.13], [0.28, 0.30, 0.32], [0.42, 0.18, 0.14]],
    metal: [[0.5, 0.5, 0.5]], timber: [[0.40, 0.33, 0.26]],
  },
  street: { mix: [{ type: 'house', weight: 1 }], lane: 'gravel', width: 5, gap: [6, 12], setback: [2, 5] },
  presets: {
    'Nordic timber house': { desc: 'Falu red boards, white trims, steep tile or turf roof.', knobs: {}, wear: { age: 0.45 } },
    'Nordic house under snow': { climate: 'cold', desc: 'Winter: snow lying on the steep roof, frost-cracked paint.', knobs: {}, wear: { age: 0.6, snow: 0.9 } },
  },
};
