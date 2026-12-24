// Dutch canal house (Amsterdam grachtenpand), 17th–18th century. Narrow and tall, dark brick, the gable to the street
// in a stepped or bell outline, big sash windows growing smaller upwards, white frames, a stoop up to the door.
export default {
  id: 'dutch', label: 'Dutch canal house', region: 'Netherlands, Amsterdam', era: '17th–18th century',
  description: 'Narrow tall brick fronts, stepped or bell gables to the street, big white sash windows, a stoop to the door.',
  types: ['terrace', 'shop', 'warehouse', 'church'],
  proportions: { storeyHeight: [2.9, 3.2], groundStorey: [3.3, 3.6], plinth: [0.8, 1.1], wallThickness: 0.35, bayWidth: [1.9, 2.3], margin: 0.55, windowWidth: 1.0, windowHeight: 1.75,
    sillHeight: 0.7, doorWidth: 1.05, doorHeight: 2.5, reveal: 0.1, pitch: [48, 55], overhang: 0.05, rake: 0, lean: 1.1, jitter: 0.01 },
  massing: { storeys: [3, 5], footprintWidth: [5.5, 7.5], footprintDepth: [12, 16], ridgeAcross: 1, gable: ['stepped', 'bell'] },
  roof: { forms: 'gable', covering: 'plain-tile', ridgeSag: 0.04, chimneys: 1, chimneyAt: 'slope', gutters: 1 },
  openings: { window: 'sash', glazingCols: 3, glazingRows: 4, shutters: 0.3, shutterOpen: 0.9, shutterKind: 'panel', door: 'panel', fanlight: 1, lintel: 'brick' },
  elements: { quoins: 0, baseCourse: 0.9, stringCourse: 0.12, balconies: 0 },
  materials: { wall: 'brick', renderCover: 0, renderChance: 0, metal: 'iron', interior: 'home' },
  wear: { lichenAmount: 1.2, climate: 'coastal' },
  palette: {
    wall: [[0.85, 0.83, 0.78]], masonry: [[0.42, 0.22, 0.17], [0.36, 0.20, 0.16], [0.48, 0.28, 0.20], [0.30, 0.20, 0.17]], trim: [[0.86, 0.84, 0.78]],
    shutter: [[0.10, 0.22, 0.14], [0.08, 0.08, 0.09], [0.38, 0.10, 0.10]], frame: [[0.95, 0.95, 0.93]], roof: [[0.48, 0.24, 0.17], [0.22, 0.22, 0.23]],
    metal: [[0.06, 0.06, 0.06]], timber: [[0.30, 0.22, 0.15]],
  },
  street: { mix: [{ type: 'terrace', weight: 1 }], lane: 'stone', width: 7, gap: [0, 0], setback: [0, 0] },
  presets: {
    'Dutch canal house': { type: 'terrace', desc: 'Tall narrow brick, a stepped or bell gable, big white sashes.', knobs: {}, wear: { age: 0.5 } },
    'Dutch canal house, leaning': { type: 'terrace', desc: 'Sinking piles: the whole front tips forward and sideways.', knobs: { lean: 2.3 }, wear: { age: 0.6 } },
  },
};
