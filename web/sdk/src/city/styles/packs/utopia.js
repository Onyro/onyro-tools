// Solarpunk garden city: a hopeful future. White and warm render with honey timber, rounded corners and stepped
// terraces, planted balconies with green spilling over every edge, roof gardens, timber brise-soleil, solar on the roofs,
// garden towers of clear glass. Kept immaculate; soft warm light at night.
export default {
  id: 'utopia', label: 'Solarpunk garden city', region: 'A hopeful future', era: 'Future',
  description: 'White render and honey timber, rounded and terraced, planted balconies, roof gardens, timber fins, solar.',
  types: ['apartment', 'civic', 'house', 'shop', 'gardentower', 'domehab', 'arcospire', 'podtower', 'landingpad'],
  tints: [7, 5], lights: [2, 3],
  proportions: { storeyHeight: [3.2, 3.5], groundStorey: [4.0, 4.6], plinth: 0.2, wallThickness: 0.35, bayWidth: [2.4, 3.0], margin: 0.5, windowToWall: [0.55, 0.75], windowWidth: [1.6, 2.2], windowHeight: [1.7, 2.1],
    sillHeight: [0.4, 0.7], doorWidth: 2.0, doorHeight: 2.6, reveal: 0.25, parapet: [0.9, 1.1], lean: 0, jitter: 0 },
  massing: { storeys: [3, 8], footprintWidth: [20, 36], footprintDepth: [14, 24], fillet: [1.5, 5], terraces: [0, 2] },
  roof: { forms: 'flat', covering: 'flat', ridgeSag: 0, chimneys: 0, gutters: 0 },
  openings: { window: ['picture', 'ribbon'], groundWindow: 'picture', glazingCols: 1, glazingRows: 1, shutters: 0, door: 'glazed', lintel: 'none' },
  elements: { quoins: 0, baseCourse: 0, balconies: 0, greenFacade: [0.5, 0.85], roofGarden: 0.85, timberFins: [0, 0.8], solar: 0.4, lightStrips: 0.3, awnings: 0.3 },
  materials: { wall: ['composite', 'boards', 'composite'], upperWall: 'same', renderCover: [0.4, 1], renderChance: 1, trimCover: 1, metal: 'zinc', interior: 'home' },
  wear: { lichenAmount: 0.6, weathering: 0.25, climate: 'temperate' },
  building: { care: [0.9, 1] },
  palette: {
    wall: [[0.95, 0.93, 0.88], [0.92, 0.88, 0.80], [0.84, 0.88, 0.82], [0.94, 0.86, 0.78]], masonry: [[0.92, 0.91, 0.88]], trim: [[0.93, 0.92, 0.88]],
    shutter: [[0.55, 0.40, 0.25]], frame: [[0.55, 0.42, 0.28], [0.45, 0.45, 0.42]], roof: [[0.5, 0.55, 0.4]], metal: [[0.75, 0.75, 0.72]], timber: [[0.70, 0.52, 0.32], [0.62, 0.45, 0.28]],
  },
  city: { shops: 0.3, cornerShop: 0.5 },
  street: { mix: [{ type: 'apartment', weight: 3 }, { type: 'civic', weight: 1 }], lane: 'slabs', width: 12, gap: [8, 16], setback: [4, 8] },
  presets: {
    'Garden terrace': { type: 'apartment', desc: 'Rounded, terraced, planted balconies, a roof garden.', knobs: {}, wear: { age: 0.15 } },
    'Garden tower': { type: 'gardentower', desc: 'Clear glass, a planted balcony on every floor, turbines on the roof.', knobs: {}, wear: { age: 0.1 } },
  },
};
