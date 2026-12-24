// Modernist villa, 1925–1965 (after Le Corbusier's five points and the white villas of the period, methods only).
// A white rendered box lifted on thin round columns, long ribbon windows, a flat roof terrace.
export default {
  id: 'villa', label: 'Modernist villa', region: 'Europe, worldwide', era: '1925–1965',
  description: 'A white box on thin columns, long ribbon windows, a flat roof terrace.',
  types: ['house', 'civic'],
  proportions: { storeyHeight: [2.9, 3.1], groundStorey: [2.8, 3.0], plinth: 0.05, wallThickness: 0.3, bayWidth: [2.6, 3.2], margin: 0.5, windowWidth: 2.6, windowHeight: 1.0,
    sillHeight: 0.95, doorWidth: 1.0, doorHeight: 2.2, reveal: 0.1, parapet: [0.9, 1.1], lean: 0, jitter: 0 },
  massing: { storeys: 2, footprintWidth: [13, 17], footprintDepth: [9, 12], pilotis: 1 },
  roof: { forms: 'flat', covering: 'flat', ridgeSag: 0, chimneys: 0, gutters: 0 },
  openings: { window: 'ribbon', glazingCols: 1, glazingRows: 1, shutters: 0, door: 'glazed', lintel: 'none' },
  elements: { quoins: 0, baseCourse: 0, balconies: 0 },
  materials: { wall: 'concrete', renderCover: 1, renderChance: 1, trimCover: 1, metal: 'zinc', interior: 'home' },
  wear: { lichenAmount: 0.3, climate: 'temperate' },
  palette: {
    wall: [[0.95, 0.94, 0.91], [0.93, 0.93, 0.92]], masonry: [[0.6, 0.6, 0.58]], trim: [[0.94, 0.93, 0.90]],
    shutter: [[0.2, 0.2, 0.22]], frame: [[0.12, 0.12, 0.13]], roof: [[0.9, 0.9, 0.88]], metal: [[0.4, 0.4, 0.4]], timber: [[0.3, 0.25, 0.2]],
  },
  street: { mix: [{ type: 'house', weight: 1 }], lane: 'gravel', width: 5, gap: [12, 20], setback: [6, 12] },
  presets: { 'Modernist villa': { desc: 'White box on pilotis, ribbon windows, roof terrace.', knobs: {}, wear: { age: 0.3 } } },
};
