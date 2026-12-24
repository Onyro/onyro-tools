// Nabataean Petra and the rock-hewn churches: rose and red sandstone cut into fronts, tombs and churches.
export default {
  id: 'nabataean', label: 'Rock-cut sandstone', region: 'Jordan, Ethiopia', era: '1st century BC – 13th century',
  description: 'Rose and red sandstone cut into temple fronts, tombs and churches.',
  types: ['rockfacade', 'rockchurch', 'house'],
  lights: [2],
  proportions: { storeyHeight: [2.8, 3.2], groundStorey: [3.0, 3.4], plinth: 0.2, wallThickness: 0.6, bayWidth: [2.4, 3.2], margin: 0.8, windowWidth: [0.5, 0.7], windowHeight: [0.7, 0.9],
    sillHeight: [1.2, 1.5], doorWidth: [1.0, 1.2], doorHeight: [2.0, 2.2], reveal: 0.3, overhang: 0, rake: 0, pitch: [18, 24], parapet: 0.5, lean: 0, jitter: 0.04 },
  massing: { storeys: [1, 2], footprintWidth: [7, 11], footprintDepth: [7, 11], courtyard: 0 },
  roof: { forms: ['flat'], covering: 'flat', ridgeSag: 0, chimneys: 0, gutters: 0 },
  openings: { window: 'casement', glazingCols: 1, glazingRows: 1, shutters: 0.7, shutterOpen: 0.3, shutterKind: 'plank', door: 'plank', lintel: 'stone' },
  elements: { quoins: 0, baseCourse: 0, stringCourse: 0, balconies: 0, balconyRun: 0, awnings: 0.1, signboard: [0, 0.2], beamEnds: 1 },
  materials: { wall: 'rubble', renderCover: 0, renderChance: 0, trimCover: 0, metal: 'iron', interior: 'home' },
  wear: { lichenAmount: 0.6, weathering: 1.0, climate: 'temperate' },
  palette: {
    wall: [[0.78, 0.56, 0.46]], masonry: [[0.74, 0.52, 0.42]], trim: [[0.80, 0.56, 0.46], [0.74, 0.48, 0.40]],
    shutter: [[0.32, 0.24, 0.16]], frame: [[0.28, 0.2, 0.13]], roof: [[0.40, 0.42, 0.24]], metal: [[0.25, 0.25, 0.25]], timber: [[0.36, 0.26, 0.17]],
  },
  city: { shops: 0.85, cornerShop: 0.9 },
  street: { mix: [{ type: 'house', weight: 1 }], lane: 'setts', width: 6, gap: [0, 0.2], setback: [0, 0] },
  presets: {},
};
