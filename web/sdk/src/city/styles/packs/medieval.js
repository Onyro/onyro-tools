// High-medieval fortification, 12th–14th century: rubble and ashlar walls, round towers with slate cones, gatehouses,
// castles with keeps. Town houses in stone with tile roofs.
export default {
  id: 'medieval', label: 'Medieval fortress', region: 'Western Europe', era: '12th–14th century',
  description: 'Rubble and ashlar curtain walls, round towers with slate cones, gatehouses, keeps.',
  types: ['house', 'citywall', 'walltower', 'gatehouse', 'castle', 'romanesque', 'cloister', 'motte', 'towerhouse', 'watermill', 'housebridge', 'markethall', 'tithebarn'],
  lights: [2],
  proportions: { storeyHeight: [2.6, 3.0], groundStorey: [3.0, 3.4], plinth: 0.3, wallThickness: 0.5, bayWidth: [2.0, 2.6], margin: 0.6, windowWidth: [0.6, 0.8], windowHeight: [0.9, 1.2],
    sillHeight: [0.9, 1.1], doorWidth: [1.0, 1.3], doorHeight: [2.0, 2.3], reveal: 0.25, overhang: 0.5, rake: 0.4, pitch: [45, 55], parapet: 0, lean: 0.01, jitter: 0.05 },
  massing: { storeys: [2, 3], footprintWidth: [6, 9], footprintDepth: [9, 13], courtyard: 0, jetty: [0.3, 0.6] },
  roof: { forms: ['gable'], covering: ['slate', 'thatch', 'plain-tile'], ridgeSag: 0.04, chimneys: 0.7, gutters: 0, dormers: 0.15 },
  openings: { window: 'casement', glazingCols: 2, glazingRows: 3, shutters: 0.6, shutterOpen: 0.5, shutterKind: 'plank', door: 'plank', lintel: 'stone' },
  elements: { quoins: 0.3, baseCourse: 0, stringCourse: 0, balconies: 0, balconyRun: 0, awnings: 0.15, signboard: [0, 1] },
  materials: { wall: ['rubble', 'timber-frame', 'timber-frame'], renderCover: [0.3, 0.8], renderChance: 0.4, trimCover: 0, metal: 'iron', interior: 'home' },
  wear: { lichenAmount: 0.6, weathering: 1.0, climate: 'temperate' },
  palette: {
    wall: [[0.64, 0.60, 0.52], [0.58, 0.55, 0.49], [0.70, 0.64, 0.54]], masonry: [[0.62, 0.58, 0.50], [0.56, 0.53, 0.47]], trim: [[0.70, 0.66, 0.58]],
    shutter: [[0.32, 0.24, 0.16]], frame: [[0.28, 0.2, 0.13]], roof: [[0.30, 0.32, 0.36], [0.34, 0.35, 0.38]], metal: [[0.25, 0.25, 0.25]], timber: [[0.36, 0.26, 0.17]],
  },
  city: { shops: 0.85, cornerShop: 0.9 },
  street: { mix: [{ type: 'house', weight: 1 }], lane: 'setts', width: 6, gap: [0, 0.2], setback: [0, 0] },
  presets: { 'Castle': { type: 'castle', desc: 'Curtain wall, towers, keep, hall.', knobs: {}, wear: { age: 0.6 } } },
};
