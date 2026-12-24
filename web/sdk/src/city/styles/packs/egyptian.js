// New Kingdom Egypt, c. 1300 BC: mud-brick houses with flat roofs, roof terraces and small high windows, whitewashed
// or left the colour of the Nile mud; sandstone temples with pylons, courts and hypostyle halls; obelisks; pyramids.
export default {
  id: 'egyptian', label: 'Ancient Egypt', region: 'Egypt, the Nile valley', era: 'New Kingdom, c. 1300 BC',
  description: 'Flat-roofed mud-brick houses; sandstone pylon temples, hypostyle halls, obelisks and pyramids.',
  types: ['house', 'shop', 'egtemple', 'obelisk', 'pyramid'],
  ancient: { order: 'papyrus' }, lights: [2],
  proportions: { storeyHeight: [2.8, 3.1], groundStorey: [3.0, 3.4], plinth: 0.2, wallThickness: 0.6, bayWidth: [3.0, 4.0], margin: 1.2, windowWidth: [0.4, 0.6], windowHeight: [0.4, 0.6],
    sillHeight: [1.9, 2.2], doorWidth: [1.0, 1.3], doorHeight: [2.0, 2.3], reveal: 0.25, parapet: [0.5, 0.8], lean: 0.15, jitter: 0.05 },
  massing: { storeys: [1, 2], footprintWidth: [8, 14], footprintDepth: [8, 14], cubes: [0, 2], setback: [0, 2] },
  roof: { forms: 'flat', covering: 'flat', chimneys: 0, gutters: 0 },
  openings: { window: 'lattice', glazingCols: 1, glazingRows: 1, shutters: 0, door: 'plank', lintel: 'none' },
  elements: { quoins: 0, baseCourse: 0, beamEnds: 1, ladders: 0.2, flowerBoxes: 0 },
  materials: { wall: 'earth', renderCover: [0.3, 0.9], renderChance: 0.7, trimCover: 0.5, metal: 'copper', interior: 'home' },
  wear: { lichenAmount: 0, weathering: 0.9, climate: 'arid' },
  palette: {
    wall: [[0.88, 0.84, 0.74], [0.78, 0.66, 0.50], [0.86, 0.78, 0.62]], masonry: [[0.62, 0.48, 0.34], [0.56, 0.44, 0.32]], trim: [[0.84, 0.72, 0.52], [0.80, 0.68, 0.48]],
    shutter: [[0.35, 0.25, 0.15]], frame: [[0.35, 0.25, 0.15]], roof: [[0.6, 0.5, 0.36]], metal: [[0.6, 0.4, 0.2]], timber: [[0.40, 0.30, 0.18]],
  },
  street: { mix: [{ type: 'house', weight: 1 }], lane: 'earth', width: 4, gap: [0, 0.3], setback: [0, 0] },
  presets: { 'Egyptian house': { type: 'house', desc: 'Mud brick, flat roof, small high windows.', knobs: {}, wear: { age: 0.5 } }, 'Egyptian temple': { type: 'egtemple', desc: 'Pylon, court, hypostyle hall.', knobs: {}, wear: { age: 0.3 } } },
};
