// Japanese castle towns, 16th–17th century: white-plastered keeps on battered granite bases under dark tile roofs.
export default {
  id: 'shiro', label: 'Japanese castle town', region: 'Japan', era: '16th–17th century',
  description: 'White-plastered keeps on battered granite bases, dark tile roofs, timber town houses.',
  types: ['tenshu', 'house'],
  lights: [2],
  proportions: { storeyHeight: [2.6, 2.9], groundStorey: [2.8, 3.1], plinth: 0.4, wallThickness: 0.2, bayWidth: [1.8, 1.8], margin: 0.3, windowWidth: [1.2, 1.6], windowHeight: [1.1, 1.3],
    sillHeight: [0.8, 0.9], doorWidth: [1.6, 1.8], doorHeight: [1.9, 2.0], reveal: 0.05, overhang: 0.9, rake: 0.5, pitch: [24, 30], parapet: 0, lean: 0, jitter: 0.02 },
  massing: { storeys: [1, 2], footprintWidth: [6, 9], footprintDepth: [10, 14], courtyard: 0 },
  roof: { forms: ['gable', 'irimoya'], covering: 'kawara', ridgeSag: 0.02, chimneys: 0, gutters: 0 },
  openings: { window: 'lattice', glazingCols: 1, glazingRows: 1, shutters: 0, shutterOpen: 0, shutterKind: 'plank', door: 'sliding', lintel: 'none' },
  elements: { quoins: 0, baseCourse: 0, stringCourse: 0, balconies: 0, balconyRun: 0, awnings: 0.2, signboard: [0, 0.6] },
  materials: { wall: ['timber-frame', 'boards'], renderCover: [0.4, 0.9], renderChance: 0.7, trimCover: 0, metal: 'iron', interior: 'japanese' },
  wear: { lichenAmount: 0.6, weathering: 1.0, climate: 'temperate' },
  palette: {
    wall: [[0.94, 0.94, 0.92]], masonry: [[0.56, 0.55, 0.53]], trim: [[0.58, 0.57, 0.55], [0.52, 0.51, 0.5]],
    shutter: [[0.18, 0.16, 0.15]], frame: [[0.2, 0.18, 0.16]], roof: [[0.30, 0.31, 0.33]], metal: [[0.3, 0.3, 0.3]], timber: [[0.22, 0.19, 0.17]],
  },
  city: { shops: 0.85, cornerShop: 0.9 },
  street: { mix: [{ type: 'apartment', weight: 3 }, { type: 'house', weight: 1 }], lane: 'setts', width: 6, gap: [0, 0.2], setback: [0, 0] },
  presets: {},
};
