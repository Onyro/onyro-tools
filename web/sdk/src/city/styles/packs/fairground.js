// A travelling show: striped circus tents and white marquees, painted wagons.
export default {
  id: 'fairground', label: 'Fairground', region: 'Anywhere', era: '19th–20th century',
  description: 'Striped circus tents, white marquees, painted wagons.',
  types: ['bigtop', 'marquee', 'house'],
  lights: [2],
  proportions: { storeyHeight: [2.4, 2.6], groundStorey: [2.5, 2.8], plinth: 0.6, wallThickness: 0.15, bayWidth: [1.6, 2.0], margin: 0.4, windowWidth: [0.6, 0.8], windowHeight: [0.8, 1.0],
    sillHeight: [0.9, 1.0], doorWidth: [0.8, 0.9], doorHeight: [1.8, 1.9], reveal: 0.06, overhang: 0.3, rake: 0.2, pitch: [12, 18], parapet: 0, lean: 0, jitter: 0.02 },
  massing: { storeys: [1, 1], footprintWidth: [6, 8], footprintDepth: [2.4, 2.8], courtyard: 0 },
  roof: { forms: ['gable'], covering: 'metal', ridgeSag: 0, chimneys: 0.6, gutters: 0 },
  openings: { window: 'casement', glazingCols: 2, glazingRows: 2, shutters: 0.8, shutterOpen: 0.8, shutterKind: 'panel', door: 'panel', lintel: 'none' },
  elements: { quoins: 0, baseCourse: 0, stringCourse: 0, balconies: 0, balconyRun: 0, awnings: 0.4, signboard: [0.4, 1] },
  materials: { wall: 'boards', renderCover: 1, renderChance: 1, trimCover: 1, metal: 'iron', interior: 'home' },
  wear: { lichenAmount: 0.6, weathering: 1.0, climate: 'temperate' },
  palette: {
    wall: [[0.9, 0.88, 0.82]], masonry: [[0.7, 0.66, 0.6]], trim: [[0.9, 0.88, 0.84]],
    shutter: [[0.78, 0.12, 0.10], [0.14, 0.28, 0.62], [0.86, 0.62, 0.12]], frame: [[0.92, 0.9, 0.85]], roof: [[0.5, 0.3, 0.2]], metal: [[0.25, 0.25, 0.25]], timber: [[0.42, 0.30, 0.19]],
  },
  city: { shops: 0.85, cornerShop: 0.9 },
  street: { mix: [{ type: 'house', weight: 1 }], lane: 'setts', width: 6, gap: [0, 0.2], setback: [0, 0] },
  presets: {},
};
