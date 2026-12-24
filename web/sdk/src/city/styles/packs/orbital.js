// Orbital stations: white composite hulls, gold foil, dark solar cells, glazed rims.
export default {
  id: 'orbital', label: 'Orbital', region: 'Earth orbit', era: 'near future',
  description: 'White composite hulls, gold foil, solar cells, glazed rims.',
  types: ['torusstation', 'oneill', 'modularstation', 'dockinghub'],
  lights: [2],
  proportions: { storeyHeight: [3.0, 3.4], groundStorey: [3.8, 4.4], plinth: 0.15, wallThickness: 0.5, bayWidth: [2.6, 3.4], margin: 0.6, windowWidth: [0.7, 1.0], windowHeight: [1.0, 1.4],
    sillHeight: [0.9, 1.1], doorWidth: [2.0, 2.6], doorHeight: [2.6, 3.0], reveal: 0.2, overhang: 0.5, rake: 0.3, pitch: [18, 24], parapet: 0.4, lean: 0, jitter: 0.03 },
  massing: { storeys: [1, 5], footprintWidth: [12, 24], footprintDepth: [12, 20], courtyard: [0, 1] },
  roof: { forms: ['gable', 'hip'], covering: 'coppi', ridgeSag: 0.02, chimneys: 0, gutters: 0 },
  openings: { window: 'casement', glazingCols: 1, glazingRows: 1, shutters: 0.9, shutterOpen: 0.35, shutterKind: 'plank', door: 'arched', lintel: 'brick' },
  elements: { quoins: 0, baseCourse: 0.3, stringCourse: 0.1, balconies: 0, balconyRun: 0, awnings: 0, signboard: [0, 1] },
  materials: { wall: 'earth', renderCover: 0, renderChance: 0, trimCover: 0, metal: 'iron', interior: 'home' },
  wear: { lichenAmount: 0.6, weathering: 1.0, climate: 'temperate' },
  palette: {
    wall: [[0.62, 0.60, 0.56]], masonry: [[0.90, 0.90, 0.88]], trim: [[0.92, 0.92, 0.90]],
    shutter: [[0.85, 0.66, 0.22]], frame: [[0.3, 0.3, 0.32]], roof: [[0.5, 0.5, 0.5]], metal: [[0.85, 0.68, 0.25]], timber: [[0.4, 0.4, 0.4]],
  },
  city: { shops: 0.85, cornerShop: 0.9 },
  street: { mix: [{ type: 'torusstation', weight: 1 }], lane: 'setts', width: 6, gap: [0, 0.2], setback: [0, 0] },
  presets: {},
};
