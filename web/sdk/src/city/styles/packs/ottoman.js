// Ottoman Istanbul, 16th–17th century: cut-stone mosques under lead domes with pencil minarets, timber houses with
// jettied upper floors, tiled roofs. Monuments: imperial mosques, a Byzantine basilica turned mosque.
export default {
  id: 'ottoman', label: 'Ottoman Istanbul', region: 'Turkey and the Ottoman lands', era: '16th–17th century',
  description: 'Cut-stone mosques under lead domes, pencil minarets, timber houses with jettied upper floors, tile roofs.',
  types: ['house', 'shop', 'ottomanmosque', 'byzantine'],
  lights: [2],
  proportions: { storeyHeight: [2.9, 3.2], groundStorey: [3.2, 3.6], plinth: 0.4, wallThickness: 0.35, bayWidth: [1.6, 2.2], margin: 0.5, windowWidth: [0.7, 0.9], windowHeight: [1.4, 1.7],
    sillHeight: [0.7, 0.9], doorWidth: [1.2, 1.5], doorHeight: [2.2, 2.4], reveal: 0.1, overhang: 1.1, rake: 0.4, pitch: [20, 26], parapet: 0, lean: 0.006, jitter: 0.04 },
  massing: { storeys: [2, 3], footprintWidth: [7, 11], footprintDepth: [8, 12], courtyard: 0, jetty: [0.4, 0.7] },
  roof: { forms: ['hip'], covering: 'coppi', ridgeSag: 0.03, chimneys: 0.3, gutters: 0 },
  openings: { window: 'sash', glazingCols: 2, glazingRows: 3, shutters: 0.3, shutterOpen: 0.5, shutterKind: 'louvred', door: 'panel', lintel: 'none' },
  elements: { quoins: 0, baseCourse: 0.6, stringCourse: 0.4, balconies: 0.15, balconyRun: 0, awnings: 0.1, signboard: [0, 0.4] },
  materials: { wall: ['boards', 'boards', 'timber-frame'], renderCover: [0.4, 1], renderChance: 0.6, trimCover: 1, metal: 'iron', interior: 'home' },
  wear: { lichenAmount: 0.6, weathering: 1.0, climate: 'temperate' },
  palette: {
    wall: [[0.86, 0.80, 0.68], [0.78, 0.55, 0.42], [0.90, 0.86, 0.78]], masonry: [[0.80, 0.74, 0.62]], trim: [[0.86, 0.82, 0.73], [0.82, 0.77, 0.66]],
    shutter: [[0.36, 0.26, 0.18]], frame: [[0.30, 0.22, 0.15]], roof: [[0.47, 0.49, 0.52], [0.42, 0.44, 0.47]], metal: [[0.3, 0.3, 0.3]], timber: [[0.38, 0.27, 0.17]],
  },
  city: { shops: 0.85, cornerShop: 0.9 },
  street: { mix: [{ type: 'house', weight: 3 }, { type: 'shop', weight: 1 }], lane: 'setts', width: 6, gap: [0, 0.2], setback: [0, 0] },
  presets: { 'Imperial mosque': { type: 'ottomanmosque', desc: 'Domed hall, forecourt, pencil minarets.', knobs: {}, wear: { age: 0.3 } }, 'Domed basilica': { type: 'byzantine', desc: 'Shallow dome on forty windows, half-domes.', knobs: {}, wear: { age: 0.6 } } },
};
