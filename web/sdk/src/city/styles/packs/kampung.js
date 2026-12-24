// Malay and Bajau stilt villages: timber houses on posts over the shallows, board walls, louvred windows, steep
// thatched roofs, decks and boardwalks.
export default {
  id: 'kampung', label: 'Stilt village', region: 'Maritime Southeast Asia', era: 'traditional',
  description: 'Timber houses on posts over the shallows, board walls, steep thatched roofs, decks and boardwalks.',
  types: ['stilthouse', 'boardwalk', 'house'],
  lights: [2],
  proportions: { storeyHeight: [3.0, 3.4], groundStorey: [3.8, 4.4], plinth: 0.15, wallThickness: 0.5, bayWidth: [2.6, 3.4], margin: 0.6, windowWidth: [0.7, 1.0], windowHeight: [1.0, 1.4],
    sillHeight: [0.9, 1.1], doorWidth: [2.0, 2.6], doorHeight: [2.6, 3.0], reveal: 0.2, overhang: 0.5, rake: 0.3, pitch: [34, 42], parapet: 0.4, lean: 0, jitter: 0.03 },
  massing: { storeys: [1, 5], footprintWidth: [12, 24], footprintDepth: [12, 20], courtyard: [0, 1] },
  roof: { forms: ['gable'], covering: 'thatch', ridgeSag: 0.03, chimneys: 0, gutters: 0 },
  openings: { window: 'casement', glazingCols: 1, glazingRows: 1, shutters: 0.6, shutterOpen: 0.35, shutterKind: 'plank', door: 'arched', lintel: 'brick' },
  elements: { quoins: 0, baseCourse: 0.3, stringCourse: 0.1, balconies: 0, balconyRun: 0, awnings: 0, signboard: [0, 1] },
  materials: { wall: 'boards', renderCover: 0, renderChance: 0, trimCover: 0, metal: 'iron', interior: 'home' },
  wear: { lichenAmount: 0.6, weathering: 1.0, climate: 'temperate' },
  palette: {
    wall: [[0.56, 0.42, 0.28], [0.48, 0.36, 0.24], [0.62, 0.50, 0.36]], masonry: [[0.5, 0.46, 0.4]], trim: [[0.5, 0.4, 0.28]],
    shutter: [[0.40, 0.30, 0.20], [0.30, 0.44, 0.40]], frame: [[0.36, 0.26, 0.17]], roof: [[0.50, 0.42, 0.28]], metal: [[0.3, 0.3, 0.3]], timber: [[0.42, 0.31, 0.20]],
  },
  city: { shops: 0.85, cornerShop: 0.9 },
  street: { mix: [{ type: 'stilthouse', weight: 1 }], lane: 'setts', width: 6, gap: [0, 0.2], setback: [0, 0] },
  presets: {},
};
