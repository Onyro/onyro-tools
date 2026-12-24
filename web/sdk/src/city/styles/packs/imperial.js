// Imperial China, Ming and Qing: red walls and columns, yellow and blue glazed roofs with upturned eaves, white marble
// terraces, painted brackets; courtyard houses with grey tiles in the city round it.
export default {
  id: 'imperial', label: 'Imperial China', region: 'Beijing and the imperial cities', era: '15th–19th century',
  description: 'Red walls and columns, glazed roofs with upturned eaves, white marble terraces, painted brackets.',
  types: ['palacehall', 'templeofheaven', 'citygate', 'paifang', 'house'],
  lights: [2],
  proportions: { storeyHeight: [3.0, 3.4], groundStorey: [3.8, 4.4], plinth: 0.15, wallThickness: 0.5, bayWidth: [2.6, 3.4], margin: 0.6, windowWidth: [0.7, 1.0], windowHeight: [1.0, 1.4],
    sillHeight: [0.9, 1.1], doorWidth: [2.0, 2.6], doorHeight: [2.6, 3.0], reveal: 0.2, overhang: 0.5, rake: 0.3, pitch: [26, 32], parapet: 0.4, lean: 0, jitter: 0.03 },
  massing: { storeys: [1, 2], footprintWidth: [12, 24], footprintDepth: [12, 20], courtyard: [0, 1] },
  roof: { forms: ['hip'], covering: 'kawara', ridgeSag: 0.03, chimneys: 0, gutters: 0 },
  openings: { window: 'lattice', glazingCols: 1, glazingRows: 1, shutters: 0, shutterOpen: 0.35, shutterKind: 'plank', door: 'panel', lintel: 'brick' },
  elements: { quoins: 0, baseCourse: 0.3, stringCourse: 0.1, balconies: 0, balconyRun: 0, awnings: 0, signboard: [0, 1] },
  materials: { wall: 'brick', renderCover: 1, renderChance: 1, trimCover: 0, metal: 'iron', interior: 'home' },
  wear: { lichenAmount: 0.6, weathering: 1.0, climate: 'temperate' },
  palette: {
    wall: [[0.62, 0.16, 0.12], [0.58, 0.14, 0.10]], masonry: [[0.42, 0.40, 0.40]], trim: [[0.92, 0.91, 0.88]],
    shutter: [[0.55, 0.12, 0.10]], frame: [[0.20, 0.36, 0.30]], roof: [[0.86, 0.66, 0.16], [0.88, 0.68, 0.18], [0.15, 0.28, 0.55]], metal: [[0.3, 0.3, 0.3]], timber: [[0.55, 0.14, 0.10]],
  },
  city: { shops: 0.85, cornerShop: 0.9 },
  street: { mix: [{ type: 'house', weight: 1 }], lane: 'setts', width: 6, gap: [0, 0.2], setback: [0, 0] },
  presets: {},
};
