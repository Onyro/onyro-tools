// Continuous glazing in thin dark mullions with spandrel bands at each floor, a taller glazed ground floor, a flat roof behind a parapet.
export default {
  id: 'office', label: 'Glass and steel office', region: 'Worldwide', era: '1960s to today',
  description: 'Bands of continuous glazing in thin dark mullions, spandrel bands at each floor, a glazed lobby, a flat roof.',
  types: ['apartment', 'civic', 'shop'],
  proportions: { storeyHeight: [3.6, 3.9], groundStorey: [4.8, 5.4], plinth: 0.1, wallThickness: 0.3, bayWidth: [1.5, 1.8], margin: 0.3, windowWidth: 1.5, windowHeight: 2.9,
    sillHeight: 0.35, doorWidth: 2.4, doorHeight: 3.0, reveal: 0.06, parapet: [0.6, 0.9], lean: 0, jitter: 0 },
  massing: { storeys: [8, 14], footprintWidth: [24, 34], footprintDepth: [18, 24] },
  roof: { forms: 'flat', covering: 'flat', ridgeSag: 0, chimneys: 0, gutters: 0 },
  openings: { window: 'ribbon', glazingCols: 1, glazingRows: 1, shutters: 0, door: 'glazed', lintel: 'none' },
  elements: { quoins: 0, baseCourse: 0, balconies: 0 },
  materials: { wall: 'concrete', renderCover: 1, renderChance: 1, trimCover: 1, metal: 'zinc', interior: 'office' },
  wear: { lichenAmount: 0.1, climate: 'temperate' },
  palette: {
    wall: [[0.20, 0.22, 0.24], [0.30, 0.33, 0.36], [0.55, 0.57, 0.58]], masonry: [[0.55, 0.55, 0.54]], trim: [[0.25, 0.26, 0.28]],
    shutter: [[0.2, 0.2, 0.2]], frame: [[0.14, 0.15, 0.16], [0.55, 0.57, 0.58]], roof: [[0.5, 0.5, 0.5]], metal: [[0.55, 0.56, 0.57]], timber: [[0.3, 0.25, 0.2]],
  },
  street: { mix: [{ type: 'apartment', weight: 1 }], lane: 'tarmac', width: 14, gap: [8, 16], setback: [4, 8] },
  presets: { 'Glass office tower': { type: 'apartment', desc: 'Continuous glazing, spandrel bands, a glazed lobby.', knobs: {}, wear: { age: 0.25 } } },
};
