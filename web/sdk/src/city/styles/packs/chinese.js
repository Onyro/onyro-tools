// Chinese courtyard house (siheyuan, Beijing hutongs), Ming–Qing. Halls of grey brick round a courtyard, grey tile
// roofs with slightly upturned eaves and a raised ridge, red-lacquered doors and columns, lattice windows, a stone
// base. Kept plain: no moon gate or carved ridge ornaments yet (noted in NOTES.md).
export default {
  id: 'chinese', label: 'Chinese courtyard house', region: 'China, Beijing', era: 'Ming and Qing',
  description: 'Grey brick halls round a courtyard, grey tile roofs with gently upturned eaves, red doors and lattice windows.',
  types: ['house', 'shop', 'gate', 'temple'],
  proportions: { storeyHeight: 3.4, groundStorey: [3.3, 3.6], plinth: [0.35, 0.5], wallThickness: 0.45, bayWidth: [3.0, 3.4], margin: 0.6, windowWidth: 2.0,
    windowHeight: 1.6, sillHeight: 0.9, doorWidth: 1.4, doorHeight: 2.5, reveal: 0.12, pitch: [26, 30], overhang: [0.7, 0.9], rake: 0.25, lean: 0.2, jitter: 0 },
  massing: { storeys: 1, footprintWidth: [14, 18], footprintDepth: [14, 18], courtyard: 1, gateForm: 'roofed' },
  roof: { forms: 'gable', covering: 'kawara', ridge: 'kawara', ridgeSag: 0.02, curvedEaves: [0.18, 0.28], chimneys: 0, gutters: 0 },
  openings: { window: 'lattice', glazingCols: 4, glazingRows: 4, shutters: 0, door: 'plank', lintel: 'none' },
  elements: { quoins: 0, baseCourse: 0.6, balconies: 0, lanterns: 0.6 },
  materials: { wall: 'brick', renderCover: 0, renderChance: 0, metal: 'iron', interior: 'home' },
  wear: { lichenAmount: 0.6, climate: 'arid' },
  palette: {
    wall: [[0.62, 0.62, 0.60]], masonry: [[0.42, 0.43, 0.44], [0.47, 0.48, 0.49], [0.38, 0.39, 0.41]], trim: [[0.55, 0.55, 0.54]],
    shutter: [[0.62, 0.12, 0.10], [0.55, 0.10, 0.09]], frame: [[0.58, 0.14, 0.11], [0.20, 0.30, 0.28]], roof: [[0.30, 0.31, 0.33], [0.26, 0.27, 0.29]],
    metal: [[0.1, 0.1, 0.1]], timber: [[0.58, 0.13, 0.10], [0.50, 0.12, 0.10]],
  },
  street: { mix: [{ type: 'house', weight: 1 }], lane: 'stone', width: 5, gap: [0.5, 2], setback: [0, 0.5] },
  presets: { 'Chinese courtyard house': { desc: 'Grey brick round a courtyard, grey tiles, red doors and lattice.', knobs: {}, wear: { age: 0.55 } } },
};
