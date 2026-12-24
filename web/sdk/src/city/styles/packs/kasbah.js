// Kasbah (tighremt) of the Drâa and Dadès valleys. A fortified rammed-earth house of three or four storeys with a
// tower at each corner, crenellated parapets, small high windows and an earth finish that washes away with rain.
export default {
  id: 'kasbah', label: 'Moroccan kasbah', region: 'Morocco, southern valleys', era: '17th–20th century',
  description: 'Fortified rammed-earth house with corner towers, crenellated parapets, small high windows.',
  types: ['house', 'tower', 'gate'],
  proportions: { storeyHeight: [3.0, 3.3], plinth: 0.2, wallThickness: 0.8, bayWidth: [3.0, 3.8], margin: 1.6, windowWidth: 0.55, windowHeight: 0.8, sillHeight: 1.3,
    doorWidth: 1.6, doorHeight: 2.8, reveal: 0.45, parapet: 0.8, lean: 0.6, jitter: 0.12 },
  massing: { storeys: [3, 4], footprintWidth: [13, 16], footprintDepth: [13, 16], cornerTowers: 1, crenellation: 1 },
  roof: { forms: 'flat', covering: 'flat', ridgeSag: 0, chimneys: 0, gutters: 0 },
  openings: { window: 'casement', glazingCols: 1, glazingRows: 2, shutters: 0.7, shutterKind: 'plank', door: 'arched', lintel: 'none', grille: 0.5 },
  elements: { quoins: 0, baseCourse: 0, balconies: 0, beamEnds: 1 },
  materials: { wall: 'earth', renderCover: [0.55, 0.8], renderChance: 1, trimCover: 1, metal: 'iron', interior: 'barn' },
  wear: { lichenAmount: 0.1, climate: 'arid' },
  palette: {
    wall: [[0.70, 0.50, 0.36], [0.74, 0.55, 0.40]], masonry: [[0.62, 0.44, 0.31], [0.58, 0.40, 0.29]], trim: [[0.70, 0.50, 0.36]],
    shutter: [[0.36, 0.24, 0.15], [0.16, 0.30, 0.36]], frame: [[0.30, 0.20, 0.13]], roof: [[0.66, 0.48, 0.35]], metal: [[0.06, 0.06, 0.06]], timber: [[0.40, 0.30, 0.20]],
  },
  street: { mix: [{ type: 'house', weight: 1 }], lane: 'earth', width: 6, gap: [10, 20], setback: [3, 8] },
  presets: {
    'Moroccan kasbah': { desc: 'Rammed earth, corner towers, crenellations, small high windows.', knobs: {}, wear: { age: 0.6 } },
    'Kasbah, eroding': { desc: 'Abandoned to the rain: walls slumping, towers broken.', knobs: { ruin: 0.55, weathering: 1.6 }, wear: { age: 0.95 } },
  },
};
