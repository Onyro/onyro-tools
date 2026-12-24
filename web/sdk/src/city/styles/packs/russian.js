// Muscovite Russia, 16th–17th century: whitewashed churches with zakomary and five onion domes in gold, blue or green,
// tented bell towers; log houses with carved frames.
export default {
  id: 'russian', label: 'Muscovite Russia', region: 'Russia', era: '16th–17th century',
  description: 'Whitewashed churches, zakomary, onion domes in gold, blue or green, tented bell towers, log houses.',
  types: ['house', 'onionchurch'],
  lights: [2],
  proportions: { storeyHeight: [2.8, 3.1], groundStorey: [2.9, 3.2], plinth: 0.7, wallThickness: 0.35, bayWidth: [2.2, 2.8], margin: 0.8, windowWidth: [0.7, 0.9], windowHeight: [1.1, 1.3],
    sillHeight: [0.8, 1.0], doorWidth: [1.0, 1.2], doorHeight: [2.0, 2.2], reveal: 0.12, overhang: 0.7, rake: 0.5, pitch: [36, 45], parapet: 0, lean: 0.004, jitter: 0.04 },
  massing: { storeys: [1, 2], footprintWidth: [7, 10], footprintDepth: [8, 11], courtyard: 0 },
  roof: { forms: ['gable'], covering: 'shingle', ridgeSag: 0.03, chimneys: 1, gutters: 0 },
  openings: { window: 'casement', glazingCols: 2, glazingRows: 2, shutters: 0.9, shutterOpen: 0.7, shutterKind: 'panel', door: 'plank', lintel: 'none' },
  elements: { quoins: 0, baseCourse: 0, stringCourse: 0, balconies: 0, balconyRun: 0, awnings: 0, signboard: [0, 0.2] },
  materials: { wall: 'boards', renderCover: 0, renderChance: 0, trimCover: 1, metal: 'iron', interior: 'home' },
  wear: { lichenAmount: 0.6, weathering: 1.0, climate: 'temperate' },
  palette: {
    wall: [[0.94, 0.93, 0.89], [0.86, 0.42, 0.34]], masonry: [[0.90, 0.89, 0.85]], trim: [[0.95, 0.94, 0.90], [0.92, 0.91, 0.87]],
    shutter: [[0.32, 0.24, 0.16]], frame: [[0.28, 0.2, 0.13]], roof: [[0.92, 0.74, 0.32], [0.16, 0.30, 0.66], [0.20, 0.50, 0.36]], metal: [[0.3, 0.3, 0.3]], timber: [[0.42, 0.30, 0.19]],
  },
  city: { shops: 0.85, cornerShop: 0.9 },
  street: { mix: [{ type: 'house', weight: 3 }, { type: 'shop', weight: 1 }], lane: 'setts', width: 6, gap: [0, 0.2], setback: [0, 0] },
  presets: { 'Onion-dome church': { type: 'onionchurch', desc: 'Five onion domes, tented bell tower.', knobs: {}, wear: { age: 0.3 } } },
};
