// Sahel mud-brick house (Djenné, Timbuktu style), Sudano-Sahelian. Earth-plastered banco walls with pilasters that rise
// above the parapet into pointed pinnacles, rows of projecting toron (palm sticks), small screened windows, a flat
// roof. Dwellings only: the Great Mosque is not improvised here.
export default {
  id: 'sahel', label: 'Sahel mud-brick house', region: 'Mali, Djenné', era: '19th century to today',
  description: 'Earth walls with pilasters rising into pinnacles, rows of projecting toron, small screened windows, flat roof.',
  types: ['house', 'shop', 'gate'],
  proportions: { storeyHeight: [3.0, 3.3], plinth: 0.2, wallThickness: 0.6, bayWidth: [2.0, 2.6], margin: 1.0, windowWidth: 0.6, windowHeight: 0.8, sillHeight: 1.1,
    doorWidth: 1.1, doorHeight: 2.3, reveal: 0.35, parapet: [0.7, 1.0], lean: 0.6, jitter: 0.08 },
  massing: { storeys: 2, footprintWidth: [8, 12], footprintDepth: [8, 11] },
  roof: { forms: 'flat', covering: 'flat', ridgeSag: 0, chimneys: 0, gutters: 0 },
  openings: { window: 'lattice', glazingCols: 1, glazingRows: 2, shutters: 0, door: 'plank', lintel: 'none' },
  elements: { quoins: 0, baseCourse: 0, balconies: 0, beamEnds: 1, pinnacles: 1 },
  materials: { wall: 'earth', renderCover: [0.7, 0.95], renderChance: 1, trimCover: 1, metal: 'iron', interior: 'barn' },
  wear: { lichenAmount: 0.05, climate: 'arid' },
  palette: {
    wall: [[0.66, 0.50, 0.36], [0.70, 0.54, 0.38]], masonry: [[0.58, 0.43, 0.30]], trim: [[0.66, 0.50, 0.36]],
    shutter: [[0.32, 0.22, 0.14], [0.22, 0.30, 0.36]], frame: [[0.34, 0.24, 0.15]], roof: [[0.64, 0.48, 0.34]], metal: [[0.1, 0.1, 0.1]], timber: [[0.48, 0.38, 0.26]],
  },
  street: { mix: [{ type: 'house', weight: 1 }], lane: 'earth', width: 5, gap: [0, 1.5], setback: [0, 0.5] },
  presets: { 'Sahel mud-brick house': { desc: 'Earth walls, pinnacled pilasters, toron rows.', knobs: {}, wear: { age: 0.6 } } },
};
