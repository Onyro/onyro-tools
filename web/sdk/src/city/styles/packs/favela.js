// Favelas and hillside self-built cities: brick and concrete frames stacked up steep slopes, bright render on some,
// flat roofs carrying water tanks and rebar for the next floor, stairs for streets.
export default {
  id: 'favela', label: 'Favela', region: 'Brazil and the hillside cities', era: '1970s–now',
  description: 'Self-built brick and concrete houses stacked up a steep hill, some rendered in bright colours, flat roofs with water tanks and rebar.',
  types: ['house', 'shop'],
  lights: [2],
  proportions: { storeyHeight: [3.0, 3.4], groundStorey: [3.8, 4.4], plinth: 0.15, wallThickness: 0.5, bayWidth: [2.6, 3.4], margin: 0.6, windowWidth: [0.7, 1.0], windowHeight: [1.0, 1.4],
    sillHeight: [0.9, 1.1], doorWidth: [2.0, 2.6], doorHeight: [2.6, 3.0], reveal: 0.2, overhang: 0.5, rake: 0.3, pitch: [18, 24], parapet: 0.4, lean: 0, jitter: 0.03 },
  massing: { storeys: [2, 4], footprintWidth: [5, 8], footprintDepth: [5, 8], courtyard: 0, cubes: [0, 1] },
  roof: { forms: ['flat'], covering: 'flat', ridgeSag: 0, chimneys: 0, gutters: 0 },
  openings: { window: 'casement', glazingCols: 1, glazingRows: 1, shutters: 0.2, shutterOpen: 0.35, shutterKind: 'plank', door: 'arched', lintel: 'brick' },
  elements: { quoins: 0, baseCourse: 0, stringCourse: 0, balconies: 0.25, balconyRun: 0, awnings: 0.1, signboard: [0, 0.3], waterTanks: 0.8, rebar: 0.5, antennas: 0.3 },
  materials: { wall: 'brick', renderCover: [0.6, 1], renderChance: 0.45, trimCover: 0, metal: 'iron', interior: 'home' },
  wear: { lichenAmount: 0.6, weathering: 1.0, climate: 'temperate' },
  palette: {
    wall: [[0.86, 0.34, 0.30], [0.95, 0.80, 0.30], [0.30, 0.55, 0.75], [0.40, 0.70, 0.45], [0.92, 0.88, 0.80], [0.85, 0.50, 0.65]], masonry: [[0.66, 0.36, 0.26], [0.70, 0.40, 0.28]], trim: [[0.62, 0.62, 0.6]],
    shutter: [[0.14, 0.38, 0.72], [0.18, 0.44, 0.78]], frame: [[0.5, 0.5, 0.5]], roof: [[0.55, 0.55, 0.55]], metal: [[0.3, 0.3, 0.3]], timber: [[0.42, 0.31, 0.20]],
  },
  city: { shops: 0.85, cornerShop: 0.9 },
  street: { mix: [{ type: 'apartment', weight: 3 }, { type: 'house', weight: 1 }], lane: 'setts', width: 6, gap: [0, 0.2], setback: [0, 0] },
  presets: {},
};
