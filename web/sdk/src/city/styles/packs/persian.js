// Safavid Persia, 17th century: brick mosques and madrasas round courts, iwans in tall pishtaq frames, bulbous domes
// in turquoise tile, lattice screens; flat-roofed brick houses.
export default {
  id: 'persian', label: 'Safavid Persia', region: 'Iran', era: '17th century',
  description: 'Brick courts with iwans in tall portals, turquoise bulbous domes, lattice screens, flat-roofed houses.',
  types: ['house', 'shop', 'iwanmosque'],
  lights: [2],
  proportions: { storeyHeight: [3.2, 3.6], groundStorey: [3.4, 3.8], plinth: 0.3, wallThickness: 0.7, bayWidth: [3, 4], margin: 1.2, windowWidth: [0.8, 1.1], windowHeight: [1.4, 1.9],
    sillHeight: [1.2, 1.6], doorWidth: [1.2, 1.6], doorHeight: [2.3, 2.6], reveal: 0.4, overhang: 0, rake: 0, pitch: [18, 24], parapet: 0.9, lean: 0, jitter: 0.03 },
  massing: { storeys: [1, 2], footprintWidth: [12, 18], footprintDepth: [12, 18], courtyard: [0, 1] },
  roof: { forms: ['flat'], covering: 'flat', ridgeSag: 0, chimneys: 0, gutters: 0 },
  openings: { window: 'mashrabiya', glazingCols: 1, glazingRows: 1, shutters: 0, shutterOpen: 0, shutterKind: 'plank', door: 'arched', lintel: 'brick' },
  elements: { quoins: 0, baseCourse: 0, stringCourse: 0, balconies: 0, balconyRun: 0, awnings: 0.1, signboard: [0, 0.3] },
  materials: { wall: ['brick', 'earth'], renderCover: [0, 0.6], renderChance: 0.4, trimCover: 0, metal: 'iron', interior: 'home' },
  wear: { lichenAmount: 0.6, weathering: 1.0, climate: 'temperate' },
  palette: {
    wall: [[0.80, 0.68, 0.52], [0.74, 0.62, 0.48]], masonry: [[0.76, 0.64, 0.50]], trim: [[0.78, 0.70, 0.56], [0.72, 0.62, 0.48]],
    shutter: [[0.32, 0.24, 0.16]], frame: [[0.28, 0.2, 0.13]], roof: [[0.14, 0.56, 0.62], [0.12, 0.48, 0.58]], metal: [[0.3, 0.3, 0.3]], timber: [[0.36, 0.26, 0.17]],
  },
  city: { shops: 0.85, cornerShop: 0.9 },
  street: { mix: [{ type: 'house', weight: 3 }, { type: 'shop', weight: 1 }], lane: 'setts', width: 6, gap: [0, 0.2], setback: [0, 0] },
  presets: { 'Four-iwan mosque': { type: 'iwanmosque', desc: 'Court, four iwans, turquoise dome.', knobs: {}, wear: { age: 0.4 } } },
};
