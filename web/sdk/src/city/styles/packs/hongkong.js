// Hong Kong residential: pastel-painted or tiled concrete towers of forty storeys on shopping podiums, small windows,
// AC units under nearly every one, washing poles, neon on the podium streets, wet half the year.
export default {
  id: 'hongkong', label: 'Hong Kong residential', region: 'Hong Kong', era: '1970 to today',
  description: 'Pastel and tiled towers of forty storeys on podiums, small windows, AC units everywhere, neon below.',
  types: ['hkestate', 'apartment', 'shop'],
  lights: [1, 0, 2], tints: [7, 0],
  proportions: { storeyHeight: [2.8, 3.0], groundStorey: [4.4, 5], plinth: 0.2, wallThickness: 0.25, bayWidth: [2.0, 2.6], margin: 0.4, windowWidth: [0.9, 1.3], windowHeight: [1.1, 1.4],
    sillHeight: [0.8, 1.0], doorWidth: 1.6, doorHeight: 2.6, reveal: 0.1, parapet: [1.0, 1.2], lean: 0, jitter: 0 },
  massing: { footprintWidth: [12, 20], footprintDepth: [14, 20] },
  roof: { forms: 'flat', covering: 'flat', ridgeSag: 0, chimneys: 0, gutters: 0 },
  openings: { window: 'casement', groundWindow: 'picture', glazingCols: 2, glazingRows: 1, shutters: 0, door: 'glazed', lintel: 'none' },
  elements: { quoins: 0, baseCourse: 0, balconies: 0, ac: 1, wires: 0, neonSigns: 0.6, signboard: [0, 1], awnings: 0.3, antennas: 0.6, greebles: 0.3, flowerBoxes: 0.2 },
  materials: { wall: 'concrete', renderCover: 1, renderChance: 1, trimCover: 1, metal: 'zinc', interior: 'home' },
  wear: { lichenAmount: 0.8, weathering: 1.3, climate: 'humid' },
  building: { care: [0.3, 0.7] },
  palette: {
    wall: [[0.86, 0.82, 0.72], [0.78, 0.84, 0.82], [0.88, 0.76, 0.70], [0.80, 0.80, 0.86], [0.92, 0.90, 0.84]], masonry: [[0.6, 0.6, 0.58]], trim: [[0.85, 0.84, 0.8]],
    shutter: [[0.85, 0.2, 0.2], [0.2, 0.6, 0.9]], frame: [[0.7, 0.72, 0.72]], roof: [[0.5, 0.5, 0.5]], metal: [[0.6, 0.6, 0.6]], timber: [[0.3, 0.25, 0.2]],
  },
  city: { shops: 0.95, cornerShop: 1 },
  street: { mix: [{ type: 'apartment', weight: 1 }], lane: 'asphalt', width: 10, gap: [0, 2], setback: [0, 0] },
  presets: { 'Hong Kong estate': { type: 'hkestate', desc: 'Cross-plan towers on a podium, AC units everywhere.', knobs: {}, wear: { age: 0.6 } } },
};
