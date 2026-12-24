// Korean hanok, Joseon period. A single-storey timber-frame house on a raised stone base, white walls between dark
// posts, hanji-paper lattice windows and doors, a wooden maru veranda, and a hip-and-gable (paljak) roof of grey giwa
// tiles whose eaves sweep up at the corners.
export default {
  id: 'hanok', label: 'Korean hanok', region: 'Korea', era: 'Joseon period',
  description: 'Raised stone base, white walls between dark posts, paper lattice doors, a maru veranda, sweeping grey giwa roof.',
  types: ['house', 'temple', 'gate'],
  proportions: { storeyHeight: 3.0, groundStorey: [2.9, 3.2], plinth: [0.55, 0.75], wallThickness: 0.2, bayWidth: [2.4, 2.7], margin: 0.25, windowWidth: 1.6,
    windowHeight: 1.5, sillHeight: 0.55, doorWidth: 1.7, doorHeight: 2.0, reveal: 0.05, pitch: [28, 32], upperPitch: [36, 40], tierRise: [1.8, 2.2], overhang: [1.2, 1.4], rake: 0.6, lean: 0.2, jitter: 0 },
  massing: { storeys: 1, footprintWidth: [11, 15], footprintDepth: [6, 7.5], gateForm: 'roofed' },
  roof: { forms: 'irimoya', covering: 'kawara', ridge: 'kawara', ridgeSag: 0, curvedEaves: [0.7, 0.9], chimneys: 0, gutters: 0 },
  openings: { window: 'shoji', glazingCols: 3, glazingRows: 4, shutters: 0, door: 'sliding', lintel: 'none' },
  elements: { quoins: 0, baseCourse: 0, balconies: 0, veranda: 1.0, verandaSides: 'front' },
  materials: { wall: 'timber-frame', frame: 'posts', renderCover: 1, metal: 'iron', interior: 'japanese' },
  wear: { lichenAmount: 1.0, climate: 'temperate' },
  palette: {
    wall: [[0.93, 0.92, 0.88], [0.90, 0.88, 0.82]], masonry: [[0.58, 0.56, 0.52]], trim: [[0.60, 0.58, 0.55]],
    shutter: [[0.40, 0.30, 0.20]], frame: [[0.38, 0.28, 0.19]], roof: [[0.27, 0.28, 0.30], [0.24, 0.25, 0.27]], metal: [[0.1, 0.1, 0.1]], timber: [[0.36, 0.25, 0.16], [0.30, 0.21, 0.14]],
  },
  street: { mix: [{ type: 'house', weight: 1 }], lane: 'stone', width: 4, gap: [3, 6], setback: [1, 3] },
  presets: { 'Korean hanok': { desc: 'Stone base, white walls and dark posts, paper doors, maru, sweeping giwa roof.', knobs: {}, wear: { age: 0.5 } } },
};
