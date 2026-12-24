// Venice, 14th–18th century: brick palazzi rendered ochre, red and rose rising from the canals, Istrian stone trims,
// pointed and ogee windows, balconies, tile roofs.
export default {
  id: 'venetian', label: 'Venice', region: 'Venice', era: '14th–18th century',
  description: 'Rendered brick palazzi rising from the canals, Istrian stone trim, pointed windows, balconies, tile roofs.',
  types: ['house', 'apartment', 'civic'],
  lights: [2],
  proportions: { storeyHeight: [3.0, 3.4], groundStorey: [3.8, 4.4], plinth: 0.15, wallThickness: 0.5, bayWidth: [2.6, 3.4], margin: 0.6, windowWidth: [0.7, 1.0], windowHeight: [1.0, 1.4],
    sillHeight: [0.9, 1.1], doorWidth: [2.0, 2.6], doorHeight: [2.6, 3.0], reveal: 0.2, overhang: 0.5, rake: 0.3, pitch: [18, 24], parapet: 0.4, lean: 0, jitter: 0.03 },
  massing: { storeys: [3, 5], footprintWidth: [12, 24], footprintDepth: [12, 20], courtyard: [0, 1] },
  roof: { forms: ['gable', 'hip'], covering: 'coppi', ridgeSag: 0.02, chimneys: 1, gutters: 0 },
  openings: { window: 'pointed', glazingCols: 1, glazingRows: 1, shutters: 0.9, shutterOpen: 0.35, shutterKind: 'plank', door: 'arched', lintel: 'brick' },
  elements: { quoins: 0, baseCourse: 0.3, stringCourse: 0.1, balconies: 0.6, balconyRun: 0.3, awnings: 0, signboard: [0, 1] },
  materials: { wall: 'brick', renderCover: [0.2, 0.8], renderChance: 0.7, trimCover: 0, metal: 'iron', interior: 'home' },
  wear: { lichenAmount: 0.6, weathering: 1.0, climate: 'temperate' },
  palette: {
    wall: [[0.82, 0.58, 0.40], [0.72, 0.34, 0.26], [0.86, 0.70, 0.62], [0.90, 0.80, 0.62]], masonry: [[0.62, 0.36, 0.26]], trim: [[0.92, 0.90, 0.85]],
    shutter: [[0.22, 0.34, 0.24], [0.30, 0.22, 0.16]], frame: [[0.9, 0.9, 0.86]], roof: [[0.66, 0.36, 0.24]], metal: [[0.2, 0.2, 0.2]], timber: [[0.32, 0.22, 0.14]],
  },
  city: { shops: 0.85, cornerShop: 0.9 },
  street: { mix: [{ type: 'apartment', weight: 3 }, { type: 'house', weight: 1 }], lane: 'setts', width: 6, gap: [0, 0.2], setback: [0, 0] },
  presets: {},
};
