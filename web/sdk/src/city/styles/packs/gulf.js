// Gulf skyline, 2000s to today: silver and blue glass towers on sand-coloured stone podiums, white metal fins,
// palm-lined boulevards, lit crowns at night; desert dust low on every wall.
export default {
  id: 'gulf', label: 'Gulf skyline', region: 'United Arab Emirates, Qatar', era: '2000 to today',
  description: 'Silver and blue glass towers on sand-stone podiums, white fins, lit crowns, desert dust.',
  types: ['supertall', 'twisttower', 'glasstower', 'penciltower', 'diagridtower', 'apartment', 'civic'],
  lights: [3, 0, 7], tints: [1, 4, 6, 0],
  proportions: { storeyHeight: [3.8, 4.1], groundStorey: [6, 7], plinth: 0.3, wallThickness: 0.4, bayWidth: [1.5, 1.8], margin: 0.8, windowWidth: 1.6, windowHeight: 2.4,
    sillHeight: 0.6, doorWidth: 3.2, doorHeight: 3.8, reveal: 0.25, parapet: [1.0, 1.4], lean: 0, jitter: 0 },
  massing: { footprintWidth: [30, 50], footprintDepth: [24, 34] },
  roof: { forms: 'flat', covering: 'flat', ridgeSag: 0, chimneys: 0, gutters: 0 },
  openings: { window: 'picture', groundWindow: 'picture', glazingCols: 1, glazingRows: 1, shutters: 0, door: 'glazed', lintel: 'none' },
  elements: { quoins: 0, baseCourse: 0.8, balconies: 0.2, lightStrips: 0.6, fins: [0, 0.3], antennas: 0.2 },
  materials: { wall: ['ashlar', 'composite'], renderCover: 0, renderChance: 0, metal: 'zinc', interior: 'office' },
  wear: { lichenAmount: 0, weathering: 0.5, climate: 'arid' },
  building: { care: [0.8, 1] },
  palette: {
    wall: [[0.85, 0.80, 0.70]], masonry: [[0.86, 0.80, 0.68], [0.78, 0.70, 0.58], [0.9, 0.9, 0.88]], trim: [[0.9, 0.88, 0.84]],
    shutter: [[0.3, 0.3, 0.3]], frame: [[0.8, 0.82, 0.84], [0.6, 0.62, 0.66]], roof: [[0.6, 0.6, 0.58]], metal: [[0.8, 0.8, 0.82]], timber: [[0.4, 0.33, 0.25]],
  },
  city: { shops: 0.5, cornerShop: 0.6 },
  street: { mix: [{ type: 'glasstower', weight: 1 }], lane: 'asphalt', width: 20, gap: [12, 30], setback: [6, 14] },
  presets: { 'Desert supertall': { type: 'supertall', desc: 'Three arms, spiral setbacks, a long spire.', knobs: {}, wear: { age: 0.2 } } },
};
