// Art Deco New York, 1925–1940: limestone and buff brick in setback stages under the zoning envelope, deep piers
// between window columns, banded bases, and stainless or stone crowns with masts. Also the walk-ups and lofts around.
export default {
  id: 'artdeco', label: 'Art Deco New York', region: 'United States, New York', era: '1925–1940',
  description: 'Limestone and buff brick in setback stages, deep piers, banded bases, stainless crowns and masts.',
  types: ['decotower', 'apartment', 'shop', 'civic', 'warehouse'],
  lights: [3, 2], tints: [7, 2],
  proportions: { storeyHeight: [3.5, 3.8], groundStorey: [4.8, 5.6], plinth: 0.4, wallThickness: 0.5, bayWidth: [1.9, 2.4], margin: 1.0, windowWidth: [1.0, 1.2], windowHeight: [1.7, 2.0],
    sillHeight: 0.8, doorWidth: 2.6, doorHeight: 3.6, reveal: 0.22, parapet: [0.9, 1.3], lean: 0, jitter: 0 },
  massing: { footprintWidth: [16, 30], footprintDepth: [20, 30] },
  roof: { forms: 'flat', covering: 'flat', ridgeSag: 0, chimneys: 0, gutters: 0 },
  openings: { window: 'sash', groundWindow: 'picture', glazingCols: 1, glazingRows: 2, shutters: 0, door: 'glazed', lintel: 'stone' },
  elements: { quoins: 0, baseCourse: 1.2, stringCourse: 0.25, cornice: 0.3, balconies: 0, fins: [0, 0.2], awnings: 0.3, antennas: 0.2 },
  materials: { wall: ['ashlar', 'brick'], renderCover: 0, renderChance: 0, trimCover: 0, metal: 'iron', interior: 'office' },
  wear: { lichenAmount: 0.3, weathering: 1.0, climate: 'temperate' },
  palette: {
    wall: [[0.78, 0.72, 0.62]], masonry: [[0.78, 0.73, 0.64], [0.70, 0.60, 0.48], [0.62, 0.5, 0.40], [0.80, 0.77, 0.70]], trim: [[0.82, 0.78, 0.70]],
    shutter: [[0.2, 0.2, 0.2]], frame: [[0.25, 0.25, 0.24], [0.45, 0.35, 0.22]], roof: [[0.4, 0.4, 0.4]], metal: [[0.6, 0.6, 0.62]], timber: [[0.3, 0.25, 0.2]],
  },
  city: { shops: 0.8, cornerShop: 0.9 },
  street: { mix: [{ type: 'apartment', weight: 2 }, { type: 'decotower', weight: 1 }], lane: 'asphalt', width: 14, gap: [0, 0.3], setback: [0, 0] },
  presets: { 'Art Deco tower': { type: 'decotower', desc: 'Limestone setbacks, piers and a stainless crown.', knobs: {}, wear: { age: 0.5 } } },
};
