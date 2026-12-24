// Cappadocia and Andalusian cave towns: cream tuff cones and cliffs carved into homes, whitewashed fronts and chimneys.
export default {
  id: 'cappadocia', label: 'Cave towns', region: 'Cappadocia, Andalusia', era: 'traditional',
  description: 'Cream tuff cones and cliffs carved into homes, whitewashed fronts, chimneys.',
  types: ['fairychimneys', 'cavehouses', 'house'],
  lights: [2],
  proportions: { storeyHeight: [2.8, 3.2], groundStorey: [3.0, 3.4], plinth: 0.3, wallThickness: 0.6, bayWidth: [2.4, 3.0], margin: 0.8, windowWidth: [0.7, 0.9], windowHeight: [1.0, 1.3],
    sillHeight: [0.9, 1.1], doorWidth: [1.0, 1.3], doorHeight: [2.0, 2.4], reveal: 0.3, overhang: 0, rake: 0, pitch: [18, 24], parapet: 0.5, lean: 0, jitter: 0.04 },
  massing: { storeys: [1, 2], footprintWidth: [7, 11], footprintDepth: [8, 11], courtyard: [0, 1] },
  roof: { forms: ['flat'], covering: 'flat', ridgeSag: 0, chimneys: 0.5, gutters: 0 },
  openings: { window: 'arched', glazingCols: 2, glazingRows: 2, shutters: 0.5, shutterOpen: 0.5, shutterKind: 'panel', door: 'arched', lintel: 'stone' },
  elements: { quoins: 0, baseCourse: 0, stringCourse: 0.3, balconies: 0.1, balconyRun: 0, awnings: 0.1, signboard: [0, 0.3] },
  materials: { wall: ['rubble', 'ashlar'], renderCover: [0, 1], renderChance: 0.5, trimCover: 0, metal: 'iron', interior: 'home' },
  wear: { lichenAmount: 0.6, weathering: 1.0, climate: 'temperate' },
  palette: {
    wall: [[0.94, 0.93, 0.90]], masonry: [[0.86, 0.80, 0.68]], trim: [[0.88, 0.80, 0.66], [0.84, 0.76, 0.62]],
    shutter: [[0.24, 0.40, 0.56], [0.52, 0.20, 0.14]], frame: [[0.28, 0.2, 0.13]], roof: [[0.40, 0.42, 0.24]], metal: [[0.25, 0.25, 0.25]], timber: [[0.36, 0.26, 0.17]],
  },
  city: { shops: 0.85, cornerShop: 0.9 },
  street: { mix: [{ type: 'house', weight: 1 }], lane: 'setts', width: 6, gap: [0, 0.2], setback: [0, 0] },
  presets: {},
};
