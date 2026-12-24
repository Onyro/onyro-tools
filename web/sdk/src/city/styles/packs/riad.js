// Moroccan riad (Fès, Marrakech medina). Rooms round an open courtyard, flat roofs behind parapets, blank lime- or
// tadelakt-plastered street walls in ochre and pink, few small openings, carved cedar mashrabiya screens above,
// an arched street door.
export default {
  id: 'riad', label: 'Moroccan riad', region: 'Morocco, Marrakech and Fès', era: '17th century to today',
  description: 'Rooms round a courtyard, flat roofs behind parapets, ochre-pink plaster, cedar mashrabiya above, an arched door.',
  types: ['house', 'shop', 'gate'],
  proportions: { storeyHeight: [3.2, 3.6], plinth: 0.1, wallThickness: 0.6, bayWidth: [2.6, 3.4], margin: 1.2, windowWidth: 0.8, windowHeight: 1.1, sillHeight: 1.2,
    doorWidth: 1.3, doorHeight: 2.8, reveal: 0.3, parapet: [0.6, 0.9], lean: 0.3, jitter: 0.08 },
  massing: { storeys: [2, 3], footprintWidth: [11, 14], footprintDepth: [11, 14], courtyard: 1 },
  roof: { forms: 'flat', covering: 'flat', ridgeSag: 0, chimneys: 0, gutters: 0 },
  openings: { window: 'mashrabiya', groundWindow: 'casement', glazingCols: 2, glazingRows: 2, shutters: 0.5, shutterKind: 'plank', door: 'arched', lintel: 'none', grille: 0.7 },
  elements: { quoins: 0, baseCourse: 0, balconies: 0 },
  materials: { wall: 'earth', renderCover: 1, renderChance: 1, trimCover: 1, metal: 'iron', interior: 'home' },
  wear: { lichenAmount: 0.2, climate: 'arid' },
  palette: {
    wall: [[0.84, 0.58, 0.44], [0.80, 0.52, 0.40], [0.88, 0.70, 0.52], [0.86, 0.64, 0.50]], masonry: [[0.62, 0.42, 0.30]], trim: [[0.84, 0.60, 0.46]],
    shutter: [[0.16, 0.36, 0.28], [0.36, 0.22, 0.14], [0.12, 0.28, 0.48]], frame: [[0.30, 0.20, 0.13]], roof: [[0.82, 0.58, 0.44]], metal: [[0.06, 0.06, 0.06]],
    timber: [[0.42, 0.28, 0.17], [0.36, 0.23, 0.14]],
  },
  street: { mix: [{ type: 'house', weight: 1 }], lane: 'earth', width: 3.5, gap: [0, 0.5], setback: [0, 0.3] },
  presets: {
    'Moroccan riad': { desc: 'Blank ochre-pink walls, an arched door, cedar mashrabiya above, rooms round a courtyard.', knobs: {}, wear: { age: 0.5 } },
  },
};
