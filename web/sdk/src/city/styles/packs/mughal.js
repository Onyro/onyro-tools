// Mughal India, 17th century: white marble tombs on plinths, red sandstone gates and walls, onion domes, chhatris,
// jali screens; havelis in the towns.
export default {
  id: 'mughal', label: 'Mughal India', region: 'Northern India', era: '17th century',
  description: 'Marble tombs on plinths, red sandstone, onion domes, chhatris and minarets, jali screens.',
  types: ['house', 'shop', 'mughaltomb'],
  lights: [2],
  proportions: { storeyHeight: [3.3, 3.8], groundStorey: [3.8, 4.4], plinth: 0.6, wallThickness: 0.6, bayWidth: [2.6, 3.4], margin: 0.9, windowWidth: [0.9, 1.2], windowHeight: [1.6, 2.1],
    sillHeight: [0.6, 0.9], doorWidth: [1.6, 2.0], doorHeight: [2.6, 3.0], reveal: 0.3, overhang: 0.6, rake: 0, pitch: [18, 24], parapet: 0.9, lean: 0, jitter: 0.02 },
  massing: { storeys: [2, 3], footprintWidth: [12, 18], footprintDepth: [12, 18], courtyard: [0, 1] },
  roof: { forms: ['flat'], covering: 'flat', ridgeSag: 0, chimneys: 0, gutters: 0 },
  openings: { window: 'mashrabiya', glazingCols: 1, glazingRows: 1, shutters: 0, shutterOpen: 0, shutterKind: 'panel', door: 'arched', lintel: 'stone' },
  elements: { quoins: 0, baseCourse: 0.6, stringCourse: 0.4, balconies: 0.4, balconyRun: 0, awnings: 0, signboard: [0, 0.3], chhatris: 0.4 },
  materials: { wall: ['ashlar', 'ashlar', 'brick'], renderCover: 0, renderChance: 0, trimCover: 0, metal: 'iron', interior: 'home' },
  wear: { lichenAmount: 0.6, weathering: 1.0, climate: 'temperate' },
  palette: {
    wall: [[0.68, 0.38, 0.30], [0.74, 0.46, 0.36]], masonry: [[0.66, 0.36, 0.28]], trim: [[0.93, 0.92, 0.89], [0.91, 0.90, 0.86]],
    shutter: [[0.32, 0.24, 0.16]], frame: [[0.28, 0.2, 0.13]], roof: [[0.90, 0.89, 0.86]], metal: [[0.3, 0.3, 0.3]], timber: [[0.36, 0.26, 0.17]],
  },
  city: { shops: 0.85, cornerShop: 0.9 },
  street: { mix: [{ type: 'house', weight: 3 }, { type: 'shop', weight: 1 }], lane: 'setts', width: 6, gap: [0, 0.2], setback: [0, 0] },
  presets: { 'Marble tomb': { type: 'mughaltomb', desc: 'Chamfered block, onion dome, chhatris, minarets.', knobs: {}, wear: { age: 0.2 } } },
};
