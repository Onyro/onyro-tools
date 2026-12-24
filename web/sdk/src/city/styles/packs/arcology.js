// Orbital habitat / arcology: clean white composite shells with rounded corners, continuous glazing bands, terraces
// stepping back with planted edges, soft light lines along every floor. Built to last and kept clean.
export default {
  id: 'arcology', label: 'Orbital habitat or arcology', region: 'Orbit, future city', era: 'Future',
  description: 'White composite shells with rounded corners, glazing bands, planted terraces, soft light lines.',
  types: ['arcospire', 'decktower', 'podtower', 'linkedtowers', 'apartment', 'civic', 'domehab', 'landingpad', 'controltower'],
  tints: [7, 1],
  lights: [3, 0],
  proportions: { storeyHeight: [3.4, 3.8], groundStorey: [4.5, 5.5], plinth: 0.1, wallThickness: 0.3, bayWidth: [2.4, 3.0], margin: 0.25, windowWidth: 2.4, windowHeight: [1.7, 2.2],
    sillHeight: [0.5, 0.8], doorWidth: 2.4, doorHeight: 3.0, reveal: 0.25, parapet: [1.0, 1.2], lean: 0, jitter: 0 },
  massing: { storeys: [6, 14], footprintWidth: [30, 50], footprintDepth: [24, 40], fillet: [3, 8], terraces: [2, 4] },
  roof: { forms: 'flat', covering: 'flat', ridgeSag: 0, chimneys: 0, gutters: 0 },
  openings: { window: 'ribbon', groundWindow: 'picture', glazingCols: 1, glazingRows: 1, shutters: 0, door: 'glazed', lintel: 'none' },
  elements: { quoins: 0, baseCourse: 0, balconies: 0, lightStrips: 1, greebles: 0, antennas: 0.2, solar: 0.3 },
  materials: { wall: 'composite', renderCover: 0, renderChance: 1, metal: 'zinc', interior: 'office' },
  wear: { lichenAmount: 0.1, weathering: 0.35, climate: 'temperate' },
  building: { care: [0.8, 1] },
  palette: {
    wall: [[0.92, 0.92, 0.9]], masonry: [[0.9, 0.9, 0.88], [0.86, 0.87, 0.88]], trim: [[0.88, 0.88, 0.86]],
    shutter: [[0.3, 0.3, 0.32]], frame: [[0.75, 0.76, 0.78]], roof: [[0.7, 0.7, 0.7]], metal: [[0.8, 0.8, 0.82]], timber: [[0.4, 0.33, 0.25]],
  },
  city: { shops: 0.15, cornerShop: 0.3 },
  street: { mix: [{ type: 'apartment', weight: 2 }, { type: 'civic', weight: 1 }], lane: 'slabs', width: 14, gap: [12, 24], setback: [4, 10] },
  presets: { 'Arcology terrace': { type: 'apartment', desc: 'A white terraced block with rounded corners, glazing bands and planted steps.', knobs: {}, wear: { age: 0.15 } } },
};
