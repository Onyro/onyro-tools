// Nagara temples of northern and central India, 10th–11th century: sandstone shikharas of stacked courses with
// miniature towers, amalakas, pillared mandapas under stepped roofs, on high plinths.
export default {
  id: 'nagara', label: 'Nagara temples', region: 'Northern and central India', era: '10th–11th century',
  description: 'Sandstone shikharas of stacked courses and miniature towers, amalakas, pillared mandapas on high plinths.',
  types: ['house', 'shikhara'],
  lights: [2],
  proportions: { storeyHeight: [3.0, 3.4], groundStorey: [3.2, 3.6], plinth: 0.5, wallThickness: 0.45, bayWidth: [2.4, 3.2], margin: 0.8, windowWidth: [0.7, 0.9], windowHeight: [1.1, 1.4],
    sillHeight: [0.8, 1.0], doorWidth: [1.2, 1.5], doorHeight: [2.2, 2.4], reveal: 0.2, overhang: 0.4, rake: 0, pitch: [18, 24], parapet: 0.7, lean: 0, jitter: 0.03 },
  massing: { storeys: [1, 3], footprintWidth: [8, 12], footprintDepth: [9, 13], courtyard: 0 },
  roof: { forms: ['flat'], covering: 'flat', ridgeSag: 0, chimneys: 0, gutters: 0 },
  openings: { window: 'lattice', glazingCols: 1, glazingRows: 1, shutters: 0.5, shutterOpen: 0.5, shutterKind: 'plank', door: 'plank', lintel: 'stone' },
  elements: { quoins: 0, baseCourse: 0.4, stringCourse: 0.3, balconies: 0.3, balconyRun: 0, awnings: 0.2, signboard: [0, 0.4] },
  materials: { wall: ['ashlar', 'earth'], renderCover: [0.4, 1], renderChance: 0.6, trimCover: 0, metal: 'iron', interior: 'home' },
  wear: { lichenAmount: 0.6, weathering: 1.0, climate: 'temperate' },
  palette: {
    wall: [[0.80, 0.64, 0.48], [0.74, 0.56, 0.42]], masonry: [[0.76, 0.60, 0.45]], trim: [[0.80, 0.62, 0.46], [0.74, 0.55, 0.40]],
    shutter: [[0.32, 0.24, 0.16]], frame: [[0.28, 0.2, 0.13]], roof: [[0.62, 0.36, 0.26]], metal: [[0.3, 0.3, 0.3]], timber: [[0.36, 0.26, 0.17]],
  },
  city: { shops: 0.85, cornerShop: 0.9 },
  street: { mix: [{ type: 'house', weight: 3 }, { type: 'shop', weight: 1 }], lane: 'setts', width: 6, gap: [0, 0.2], setback: [0, 0] },
  presets: { 'Shikhara temple': { type: 'shikhara', desc: 'Curvilinear tower, mandapa, plinth.', knobs: {}, wear: { age: 0.6 } } },
};
