// Corporate glass: Curtain walls of tinted glass in aluminium or bronze frames, a stone or granite base with full-height lobby glass, plant floors every twenty storeys, a crane on the roof.
export default {
  id: 'corporate', label: 'Corporate glass towers', region: 'Worldwide', era: '1958 to today',
  description: 'Curtain walls of tinted glass in metal frames over stone bases, plant floors, a crane on the roof.',
  types: ['glasstower', 'twisttower', 'diagridtower', 'prismtower', 'bundletower', 'twintowers', 'penciltower', 'supertall', 'apartment', 'civic'],
  lights: [3, 0], tints: [0, 1, 3, 4, 5, 7],
  proportions: { storeyHeight: [3.9, 4.15], groundStorey: [5.5, 6.5], plinth: 0.3, wallThickness: 0.4, bayWidth: [1.5, 1.8], margin: 0.6, windowWidth: 1.4, windowHeight: 2.6,
    sillHeight: 0.6, doorWidth: 3.0, doorHeight: 3.4, reveal: 0.2, parapet: [0.8, 1.2], lean: 0, jitter: 0 },
  massing: { footprintWidth: [30, 50], footprintDepth: [24, 34] },
  roof: { forms: 'flat', covering: 'flat', ridgeSag: 0, chimneys: 0, gutters: 0 },
  openings: { window: 'picture', groundWindow: 'picture', glazingCols: 1, glazingRows: 1, shutters: 0, door: 'glazed', lintel: 'none' },
  elements: { quoins: 0, baseCourse: 0.6, balconies: 0, lightStrips: 0.2, antennas: 0.3, greebles: 0.2 },
  materials: { wall: 'ashlar', renderCover: 0, renderChance: 0, metal: 'zinc', interior: 'office' },
  wear: { lichenAmount: 0.1, weathering: 0.4, climate: 'temperate' },
  building: { care: [0.75, 1] },
  palette: {
    wall: [[0.55, 0.53, 0.5]], masonry: [[0.42, 0.40, 0.39], [0.6, 0.58, 0.55], [0.3, 0.29, 0.3]], trim: [[0.5, 0.49, 0.47]],
    shutter: [[0.2, 0.2, 0.22]], frame: [[0.72, 0.74, 0.76], [0.2, 0.2, 0.21], [0.42, 0.32, 0.22]], roof: [[0.45, 0.45, 0.45]], metal: [[0.7, 0.7, 0.72]], timber: [[0.3, 0.25, 0.2]],
  },
  city: { shops: 0.4, cornerShop: 0.6 },
  street: { mix: [{ type: 'glasstower', weight: 1 }], lane: 'asphalt', width: 16, gap: [10, 20], setback: [4, 10] },
  presets: { 'Glass tower': { type: 'glasstower', desc: 'A sheer glass slab with a plant penthouse.', knobs: {}, wear: { age: 0.25 } } },
};
