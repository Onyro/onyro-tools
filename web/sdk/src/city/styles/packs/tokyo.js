// Tokyo zakkyo building (multi-tenant mid-rise), 1970s to today. Narrow plots, four to eight storeys of tiled or
// rendered concrete with plain windows, shops and bars on the ground floor, projecting vertical signs that glow at
// night, air-conditioning units everywhere, overhead wires.
export default {
  id: 'tokyo', label: 'Tokyo zakkyo building', region: 'Japan, Tokyo', era: '1970s to today',
  description: 'Narrow mid-rises of tile and render, shopfronts below, glowing vertical signs, AC units and wires.',
  types: ['shop', 'apartment', 'house'],
  proportions: { storeyHeight: [3.0, 3.3], groundStorey: [3.4, 3.8], plinth: 0.1, wallThickness: 0.25, bayWidth: [2.2, 3.0], margin: 0.4, windowToWall: [0.5, 0.75], windowHeight: [1.3, 1.9],
    sillHeight: [0.5, 0.9], doorWidth: 1.2, doorHeight: 2.3, reveal: 0.08, parapet: [0.6, 1.0], lean: 0, jitter: 0 },
  massing: { storeys: [4, 8], footprintWidth: [5, 9], footprintDepth: [11, 16] },
  roof: { forms: 'flat', covering: 'flat', ridgeSag: 0, chimneys: 0, gutters: 0 },
  openings: { window: 'picture', groundWindow: 'picture', glazingCols: 1, glazingRows: 1, shutters: 0, door: 'glazed', lintel: 'none' },
  elements: { quoins: 0, baseCourse: 0, balconies: 0.25, ac: 1, wires: 1, awnings: 0.3, signboard: [0, 1], neonSigns: 0.8 },
  materials: { wall: 'concrete', renderCover: 1, renderChance: 1, trimCover: 1, metal: 'zinc', interior: 'office' },
  wear: { lichenAmount: 0.3, climate: 'humid' },
  palette: {
    wall: [[0.82, 0.80, 0.74], [0.62, 0.58, 0.52], [0.88, 0.86, 0.82], [0.55, 0.42, 0.34], [0.72, 0.74, 0.74], [0.45, 0.46, 0.48]],
    masonry: [[0.55, 0.55, 0.53]], trim: [[0.6, 0.6, 0.58]], shutter: [[0.85, 0.20, 0.18], [0.20, 0.45, 0.85], [0.95, 0.80, 0.20], [0.30, 0.80, 0.50], [0.90, 0.40, 0.70]],
    frame: [[0.55, 0.57, 0.58], [0.15, 0.15, 0.16]], roof: [[0.55, 0.55, 0.53]], metal: [[0.6, 0.6, 0.6]], timber: [[0.3, 0.25, 0.2]],
  },
  city: { shops: 0.95, cornerShop: 1 },
  street: { mix: [{ type: 'shop', weight: 1 }], lane: 'asphalt', width: 5, gap: [0, 0.3], setback: [0, 0] },
  presets: { 'Tokyo zakkyo building': { type: 'shop', desc: 'Narrow mid-rise, shopfront, glowing vertical signs, AC units.', knobs: {}, wear: { age: 0.45 } } },
};
