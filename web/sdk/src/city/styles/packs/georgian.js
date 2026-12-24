// Georgian terrace (London, Bath, Dublin), 1714–1830. Brick fronts of three or four storeys over a raised basement,
// six-over-six sash windows diminishing upwards, a stone band at the first floor, a parapet hiding the roof,
// a black panelled door under a fanlight.
export default {
  id: 'georgian', label: 'Georgian terrace', region: 'Britain and Ireland', era: '1714–1830',
  description: 'Brick fronts over a raised basement, six-over-six sashes, a stone band and parapet, fanlit black doors.',
  types: ['terrace', 'civic', 'shop'],
  proportions: { storeyHeight: [3.0, 3.3], groundStorey: [3.4, 3.7], plinth: [0.9, 1.2], wallThickness: 0.45, bayWidth: [1.9, 2.2], margin: 0.6, windowWidth: 1.0, windowHeight: 1.9,
    sillHeight: 0.6, doorWidth: 1.1, doorHeight: 2.9, reveal: 0.12, parapet: [0.8, 1.0], lean: 0.2, jitter: 0 },
  massing: { storeys: [3, 4], footprintWidth: [5.8, 7.0], footprintDepth: [10, 13] },
  roof: { forms: 'flat', covering: 'flat', ridgeSag: 0, chimneys: 2, gutters: 0 },
  openings: { window: 'sash', glazingCols: 3, glazingRows: 4, shutters: 0, door: 'panel', fanlight: 1, lintel: 'brick' },
  elements: { quoins: 0, baseCourse: 1.0, stringCourse: 0.16, cornice: 0.25, balconies: 0 },
  materials: { wall: 'brick', renderCover: 0, renderChance: 0, metal: 'iron', interior: 'home' },
  wear: { lichenAmount: 0.6, climate: 'temperate' },
  palette: {
    wall: [[0.88, 0.85, 0.78]], masonry: [[0.56, 0.36, 0.26], [0.62, 0.44, 0.32], [0.50, 0.33, 0.25]], trim: [[0.84, 0.81, 0.74]],
    shutter: [[0.05, 0.05, 0.06], [0.08, 0.12, 0.10], [0.30, 0.08, 0.08]], frame: [[0.95, 0.95, 0.93]], roof: [[0.40, 0.40, 0.40]], metal: [[0.05, 0.05, 0.05]], timber: [[0.30, 0.22, 0.15]],
  },
  street: { mix: [{ type: 'terrace', weight: 1 }], lane: 'tarmac', width: 9, gap: [0, 0], setback: [0, 0] },
  city: { cornerShop: 0.6, shops: 0.5 },
  presets: {
    'Georgian terrace': { type: 'terrace', desc: 'Brick over a raised basement, six-over-six sashes, parapet, fanlit black doors.', knobs: {}, wear: { age: 0.5 } },
  },
};
