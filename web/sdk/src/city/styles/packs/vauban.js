// Bastioned fortification, 17th–18th century: stone-faced scarps under earth ramparts, grass glacis, sentry boxes,
// brick barracks round a parade.
export default {
  id: 'vauban', label: 'Bastioned fort', region: 'Europe', era: '17th–18th century',
  description: 'Stone-faced scarps under grassed earth ramparts, a ditch and glacis, sentry boxes, barracks.',
  types: ['house', 'starfort'],
  lights: [2],
  proportions: { storeyHeight: [3.0, 3.3], groundStorey: [3.2, 3.6], plinth: 0.3, wallThickness: 0.6, bayWidth: [2.6, 3.0], margin: 0.8, windowWidth: [0.9, 1.1], windowHeight: [1.6, 1.9],
    sillHeight: [0.8, 1.0], doorWidth: [1.2, 1.5], doorHeight: [2.4, 2.7], reveal: 0.22, overhang: 0.3, rake: 0.25, pitch: [40, 48], parapet: 0, lean: 0, jitter: 0.02 },
  massing: { storeys: [2, 3], footprintWidth: [8, 12], footprintDepth: [9, 12], courtyard: 0 },
  roof: { forms: ['hip', 'gable'], covering: 'slate', ridgeSag: 0.01, chimneys: 0.8, gutters: 1, dormers: 0.4 },
  openings: { window: 'sash', glazingCols: 2, glazingRows: 4, shutters: 0.7, shutterOpen: 0.6, shutterKind: 'panel', door: 'panel', lintel: 'stone' },
  elements: { quoins: 0.6, baseCourse: 0.6, stringCourse: 0.4, balconies: 0, balconyRun: 0, awnings: 0, signboard: [0, 0.3] },
  materials: { wall: ['brick', 'ashlar'], renderCover: 0, renderChance: 0, trimCover: 0, metal: 'iron', interior: 'home' },
  wear: { lichenAmount: 0.6, weathering: 1.0, climate: 'temperate' },
  palette: {
    wall: [[0.62, 0.38, 0.28], [0.70, 0.66, 0.58]], masonry: [[0.66, 0.62, 0.54]], trim: [[0.74, 0.70, 0.62]],
    shutter: [[0.20, 0.30, 0.24]], frame: [[0.9, 0.9, 0.88]], roof: [[0.30, 0.32, 0.36]], metal: [[0.25, 0.25, 0.25]], timber: [[0.36, 0.26, 0.17]],
  },
  city: { shops: 0.85, cornerShop: 0.9 },
  street: { mix: [{ type: 'house', weight: 1 }], lane: 'setts', width: 6, gap: [0, 0.2], setback: [0, 0] },
  presets: { 'Star fort': { type: 'starfort', desc: 'Five bastions, ditch, glacis.', knobs: {}, wear: { age: 0.4 } } },
};
