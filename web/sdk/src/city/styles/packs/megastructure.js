// Brutalist megastructure: massive concrete slabs, upper floors cantilevered over the street, deep fins and giant
// louvres, slot windows, ventilation shafts and stair cores rising off the roof. Stained, streaked, enormous.
export default {
  id: 'megastructure', label: 'Brutalist megastructure', region: 'Future city', era: 'Future',
  description: 'Massive concrete slabs, cantilevers, deep fins and giant louvres, shafts and cores above the roof.',
  types: ['megablock', 'apartment', 'civic', 'warehouse', 'coolingtower', 'reactor'],
  tints: [3, 7],
  lights: [3, 2],
  proportions: { storeyHeight: [3.2, 3.6], groundStorey: [5, 6.5], plinth: 0.3, wallThickness: 0.6, bayWidth: [3.6, 4.8], margin: [1.5, 2.5], windowWidth: [1.2, 2.6], windowHeight: [1.2, 1.8],
    sillHeight: [0.9, 1.2], doorWidth: 3.0, doorHeight: 3.4, reveal: 0.6, parapet: [1.2, 1.5], lean: 0, jitter: 0 },
  massing: { storeys: [10, 22], footprintWidth: [36, 70], footprintDepth: [18, 28], cantilever: [2, 6] },
  roof: { forms: 'flat', covering: 'flat', ridgeSag: 0, chimneys: 0, gutters: 0 },
  openings: { window: ['picture', 'ribbon'], glazingCols: 1, glazingRows: 1, shutters: 0, door: 'glazed', lintel: 'none' },
  elements: { quoins: 0, baseCourse: 0, balconies: 0, fins: [0.6, 1], shafts: [2, 4], greebles: 0.3, lightStrips: 0.2, antennas: 0.3 },
  materials: { wall: 'concrete', renderCover: 0, renderChance: 0, metal: 'zinc', interior: 'office' },
  wear: { lichenAmount: 0.6, weathering: 1.4, climate: 'temperate' },
  palette: {
    wall: [[0.6, 0.59, 0.56]], masonry: [[0.58, 0.57, 0.54], [0.52, 0.52, 0.5], [0.64, 0.62, 0.58]], trim: [[0.58, 0.57, 0.54]],
    shutter: [[0.2, 0.2, 0.22]], frame: [[0.15, 0.15, 0.16]], roof: [[0.5, 0.5, 0.48]], metal: [[0.4, 0.4, 0.4]], timber: [[0.3, 0.25, 0.2]],
  },
  street: { mix: [{ type: 'apartment', weight: 1 }], lane: 'asphalt', width: 18, gap: [14, 30], setback: [6, 12] },
  presets: { 'Megastructure slab': { type: 'apartment', desc: 'A vast concrete slab with a cantilevered top, fins and shafts.', knobs: {}, wear: { age: 0.7 } } },
};
