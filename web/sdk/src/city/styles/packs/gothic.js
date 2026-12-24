// Gothic parish church (northern Europe), 13th–15th century. A long nave of grey ashlar with buttresses between tall
// pointed windows of stained glass, a steep slate roof, a west tower with a broach spire, an arched west door.
// Kept plain and correctly proportioned; tracery, pinnacles and a chancel/apse are not modelled.
export default {
  id: 'gothic', label: 'Gothic church', region: 'Northern Europe', era: '13th–15th century',
  description: 'Grey ashlar nave with buttresses and tall pointed stained-glass windows, steep slate roof, west tower and spire.',
  types: ['cathedral', 'church', 'tower', 'civic', 'gate'],
  proportions: { storeyHeight: [3.8, 4.4], groundStorey: [9, 11], plinth: 0.5, wallThickness: 1.0, bayWidth: [4.0, 4.6], margin: 1.2, windowWidth: 1.6, windowHeight: 5.0,
    sillHeight: 2.6, doorWidth: 2.2, doorHeight: 4.4, reveal: 0.45, pitch: [50, 56], overhang: 0.25, rake: 0.1, lean: 0.15, jitter: 0 },
  massing: { storeys: 1, footprintWidth: [11, 14], footprintDepth: [26, 34] },
  roof: { forms: 'gable', covering: 'slate', ridgeSag: 0.05, chimneys: 0, gutters: 1 },
  openings: { window: 'pointed', glazingCols: 3, glazingRows: 7, shutters: 0, door: 'arched', lintel: 'stone' },
  elements: { quoins: 1, baseCourse: 0.6, stringCourse: 0, buttresses: 1 },
  materials: { wall: 'ashlar', renderCover: 0, renderChance: 0, metal: 'iron', interior: 'hall' },
  wear: { lichenAmount: 1.3, climate: 'temperate' },
  palette: {
    wall: [[0.8, 0.78, 0.72]], masonry: [[0.60, 0.58, 0.54], [0.66, 0.63, 0.57], [0.55, 0.53, 0.50]], trim: [[0.68, 0.66, 0.60]],
    shutter: [[0.30, 0.20, 0.13]], frame: [[0.35, 0.36, 0.37]], roof: [[0.26, 0.28, 0.31]], metal: [[0.05, 0.05, 0.05]], timber: [[0.30, 0.22, 0.15]],
  },
  presets: {
    'Gothic church': { type: 'church', desc: 'Grey ashlar, buttresses, pointed stained glass, steep slate, west spire.', knobs: {}, wear: { age: 0.7 } },
    'Gothic church, ruined abbey': { type: 'church', desc: 'A roofless abbey: walls broken, windows empty, grass inside.', knobs: { ruin: 0.85, weathering: 1.6 }, wear: { age: 0.95 } },
  },
};
