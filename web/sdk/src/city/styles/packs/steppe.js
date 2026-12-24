// The Mongolian steppe: felt yurts with painted doors and roof crowns, a few timber houses.
export default {
  id: 'steppe', label: 'Steppe camp', region: 'Mongolia', era: 'traditional',
  description: 'Felt yurts with painted doors and roof crowns.',
  types: ['yurt', 'house'],
  lights: [2],
  proportions: { storeyHeight: [2.6, 2.8], groundStorey: [2.6, 2.9], plinth: 0.4, wallThickness: 0.3, bayWidth: [2.2, 2.8], margin: 0.6, windowWidth: [0.7, 0.9], windowHeight: [0.9, 1.1],
    sillHeight: [0.9, 1.0], doorWidth: [0.9, 1.0], doorHeight: [1.9, 2.0], reveal: 0.12, overhang: 0.4, rake: 0.3, pitch: [16, 24], parapet: 0, lean: 0, jitter: 0.03 },
  massing: { storeys: [1, 1], footprintWidth: [6, 9], footprintDepth: [6, 8], courtyard: 0 },
  roof: { forms: ['gable', 'hip'], covering: 'metal', ridgeSag: 0.02, chimneys: 1, gutters: 0 },
  openings: { window: 'casement', glazingCols: 2, glazingRows: 2, shutters: 0.4, shutterOpen: 0.6, shutterKind: 'panel', door: 'plank', lintel: 'none' },
  elements: { quoins: 0, baseCourse: 0, stringCourse: 0, balconies: 0, balconyRun: 0, awnings: 0, signboard: [0, 0.2] },
  materials: { wall: 'boards', renderCover: [0.6, 1], renderChance: 0.7, trimCover: 1, metal: 'zinc', interior: 'home' },
  wear: { lichenAmount: 0.6, weathering: 1.0, climate: 'temperate' },
  palette: {
    wall: [[0.86, 0.82, 0.74]], masonry: [[0.7, 0.66, 0.6]], trim: [[0.86, 0.82, 0.74]],
    shutter: [[0.88, 0.85, 0.78], [0.84, 0.80, 0.72]], frame: [[0.78, 0.22, 0.12]], roof: [[0.5, 0.3, 0.2]], metal: [[0.25, 0.25, 0.25]], timber: [[0.62, 0.20, 0.12]],
  },
  city: { shops: 0.85, cornerShop: 0.9 },
  street: { mix: [{ type: 'house', weight: 1 }], lane: 'setts', width: 6, gap: [0, 0.2], setback: [0, 0] },
  presets: {},
};
