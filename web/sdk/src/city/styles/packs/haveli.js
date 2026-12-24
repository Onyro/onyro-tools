// Rajasthani haveli, 17th–19th century. A merchant's house of carved sandstone round a courtyard, three or four
// storeys, projecting jharokha balconies screened in lattice, arched openings below, a flat roof with small domed
// pavilions (chhatris) at the corners.
export default {
  id: 'haveli', label: 'Indian haveli', region: 'India, Rajasthan', era: '17th–19th century',
  description: 'Sandstone round a courtyard, lattice jharokhas, arched openings, a flat roof with domed chhatris.',
  types: ['house', 'shop', 'gate', 'temple'],
  proportions: { storeyHeight: [3.0, 3.3], groundStorey: [3.4, 3.8], plinth: [0.5, 0.8], wallThickness: 0.6, bayWidth: [2.3, 2.7], margin: 0.9, windowWidth: 0.95, windowHeight: 1.5,
    sillHeight: 0.6, doorWidth: 1.5, doorHeight: 2.8, reveal: 0.3, parapet: [0.8, 1.0], lean: 0.2, jitter: 0.02 },
  massing: { storeys: [3, 4], footprintWidth: [13, 17], footprintDepth: [13, 17], courtyard: 1 },
  roof: { forms: 'flat', covering: 'flat', ridgeSag: 0, chimneys: 0, gutters: 0 },
  openings: { window: 'mashrabiya', groundWindow: 'arched', glazingCols: 2, glazingRows: 3, shutters: 0.4, shutterKind: 'panel', door: 'arched', lintel: 'stone', grille: 0.4 },
  elements: { quoins: 0, baseCourse: 0.7, stringCourse: 0.2, cornice: 0.35, balconies: 0, chhatris: 1 },
  materials: { wall: 'ashlar', renderCover: 0, renderChance: 0, trimCover: 0, metal: 'iron', interior: 'home' },
  wear: { lichenAmount: 0.2, climate: 'arid' },
  palette: {
    wall: [[0.85, 0.66, 0.46]], masonry: [[0.82, 0.62, 0.40], [0.78, 0.56, 0.36], [0.86, 0.70, 0.48]], trim: [[0.84, 0.66, 0.44]],
    shutter: [[0.20, 0.40, 0.36], [0.45, 0.20, 0.12]], frame: [[0.38, 0.26, 0.16]], roof: [[0.80, 0.62, 0.42]], metal: [[0.08, 0.08, 0.08]], timber: [[0.70, 0.52, 0.34], [0.62, 0.44, 0.28]],
  },
  street: { mix: [{ type: 'house', weight: 1 }], lane: 'stone', width: 5, gap: [0, 1], setback: [0, 0.4] },
  city: { shops: 0.85, cornerShop: 0.9 },
  presets: { 'Indian haveli': { desc: 'Carved sandstone, lattice jharokhas, arched openings, domed chhatris.', knobs: {}, wear: { age: 0.55 } } },
};
