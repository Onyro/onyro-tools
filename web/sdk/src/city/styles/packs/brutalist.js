// Brutalist block, 1955–1980.
export default {
  id: 'brutalist', label: 'Brutalist block', region: 'Europe, UK, worldwide', era: '1955–1980',
  description: 'Board-marked concrete, deep ribbon windows, solid concrete balconies, a flat roof, sometimes on pilotis.',
  types: ['apartment', 'civic', 'warehouse'],
  proportions: { storeyHeight: [2.9, 3.1], groundStorey: [3.6, 4.2], plinth: 0.2, wallThickness: 0.45, bayWidth: [3.0, 3.6], margin: 1.2, windowWidth: 2.4, windowHeight: 1.45,
    sillHeight: 0.95, doorWidth: 2.0, doorHeight: 2.6, reveal: 0.5, parapet: [0.9, 1.2], lean: 0, jitter: 0 },
  massing: { storeys: [6, 10], footprintWidth: [24, 36], footprintDepth: [12, 15], pilotis: [0, 1] },
  roof: { forms: 'flat', covering: 'flat', ridgeSag: 0, chimneys: 0, gutters: 0 },
  openings: { window: 'ribbon', glazingCols: 1, glazingRows: 1, shutters: 0, door: 'glazed', lintel: 'none' },
  elements: { quoins: 0, baseCourse: 0, balconies: 0, balconyRun: 1, ac: 0.3 },
  materials: { wall: 'concrete', renderCover: 0, renderChance: 0, metal: 'zinc', interior: 'home' },
  wear: { lichenAmount: 0.5, climate: 'temperate' },
  palette: {
    wall: [[0.62, 0.61, 0.58]], masonry: [[0.60, 0.59, 0.56], [0.55, 0.55, 0.53], [0.65, 0.63, 0.59]], trim: [[0.60, 0.59, 0.56]],
    shutter: [[0.20, 0.22, 0.24], [0.50, 0.20, 0.12]], frame: [[0.18, 0.18, 0.19]], roof: [[0.55, 0.55, 0.53]], metal: [[0.5, 0.5, 0.5]], timber: [[0.30, 0.25, 0.20]],
  },
  street: { mix: [{ type: 'apartment', weight: 1 }], lane: 'tarmac', width: 10, gap: [10, 20], setback: [4, 10] },
  presets: { 'Brutalist block': { type: 'apartment', desc: 'Board-marked concrete, deep ribbon windows, solid balconies.', knobs: {}, wear: { age: 0.6 } } },
};
