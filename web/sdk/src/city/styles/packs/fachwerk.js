// German half-timbered house (Fachwerkhaus), 15th–18th century. Stone ground storey, braced timber-frame upper
// storeys with limewashed infill, a steep gable to the street, red plain tiles, flower boxes.
// Jettying (oversailing upper floors) is described in the schema but not built yet; the frame is drawn flush.
export default {
  id: 'fachwerk', label: 'Half-timbered German house', region: 'Germany (Franconia, Hesse, Lower Saxony)', era: '15th–18th century',
  description: 'Stone ground floor, braced dark timber frame above with limewashed infill, a steep gable to the street, red tiles.',
  types: ['house', 'terrace', 'shop', 'civic', 'barn'],
  proportions: { storeyHeight: [2.6, 2.9], groundStorey: [2.8, 3.1], plinth: 0.35, wallThickness: 0.3, bayWidth: [2.0, 2.4], margin: 0.75, windowWidth: 0.85, windowHeight: 1.2,
    sillHeight: 0.85, doorWidth: 1.1, doorHeight: 2.15, reveal: 0.08, pitch: [50, 58], tierRise: 4.0, overhang: 0.3, rake: 0.25, lean: 1.4, jitter: 0.04 },
  massing: { storeys: [2, 4], footprintWidth: [7, 10], footprintDepth: [10, 13], ridgeAcross: 1 },
  roof: { forms: ['gable', 'half-hip'], covering: 'plain-tile', ridgeSag: 0.1, chimneys: 1, chimneyAt: 'slope', gutters: 1 },
  openings: { window: 'casement', glazingCols: 2, glazingRows: 3, shutters: 0.5, shutterOpen: 0.8, shutterKind: 'panel', door: 'plank', lintel: 'none' },
  elements: { quoins: 1, baseCourse: 0.4, balconies: 0, flowerBoxes: 0.55, signboard: [0, 1] },
  materials: { wall: 'rubble', upperWall: 'timber-frame', frame: 'braced', renderCover: 0.85, renderChance: 1, metal: 'zinc', interior: 'home' },
  wear: { lichenAmount: 1.2, climate: 'temperate' },
  palette: {
    wall: [[0.93, 0.90, 0.82], [0.92, 0.86, 0.70], [0.88, 0.84, 0.80]], masonry: [[0.58, 0.52, 0.44], [0.62, 0.44, 0.34]], trim: [[0.66, 0.60, 0.52]],
    shutter: [[0.18, 0.30, 0.20], [0.50, 0.14, 0.10], [0.20, 0.25, 0.38]], frame: [[0.92, 0.90, 0.86]], roof: [[0.55, 0.26, 0.17], [0.50, 0.24, 0.18]],
    metal: [[0.5, 0.5, 0.5]], timber: [[0.24, 0.16, 0.11], [0.40, 0.17, 0.12], [0.20, 0.17, 0.15]],
  },
  street: { mix: [{ type: 'house', weight: 3 }, { type: 'shop', weight: 1 }], lane: 'stone', width: 6, gap: [0.6, 2.5], setback: [0, 0.6] },
  presets: {
    'Half-timbered house': { desc: 'Stone below, braced dark timbers above, a steep tiled gable to the street.', knobs: {}, wear: { age: 0.55 } },
    'Half-timbered house, crooked': { desc: 'Five hundred years of settling: leaning, sagging ridge, warped frame.', knobs: { lean: 2.4, ridgeSag: 0.25, weathering: 1.3 }, wear: { age: 0.8 } },
  },
};
