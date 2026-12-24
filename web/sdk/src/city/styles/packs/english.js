// English cottage and terrace, 1780–1900. Red brick (sometimes limewashed render), steep slate roofs, white sash
// windows 6-over-6, soldier-course lintels, panelled doors with fanlights, chimney stacks with clay pots.
export default {
  id: 'english', label: 'English cottage / terrace', region: 'England', era: 'Georgian to Victorian',
  description: 'Red brick or limewashed render, steep slate roofs, white sash windows, painted panel doors, chimney stacks with pots.',
  types: ['house', 'terrace', 'shop', 'church', 'warehouse', 'civic', 'ruin'],
  proportions: { storeyHeight: [2.6, 2.8], plinth: 0.25, wallThickness: 0.35, bayWidth: 2.3, margin: 0.7, windowWidth: 0.82, windowHeight: 1.35, sillHeight: 0.8,
    doorWidth: 0.92, doorHeight: 2.45, reveal: 0.12, pitch: [36, 44], overhang: 0.25, rake: 0.08 , lean: 0.5, jitter: 0.02 },
  massing: { storeys: 2, footprintWidth: [8, 10], footprintDepth: [5.5, 7] },
  roof: { forms: 'gable', covering: 'slate', ridgeSag: 0.05, chimneys: 2, chimneyAt: 'gable', gutters: 1 },
  openings: { window: 'sash', glazingCols: 3, glazingRows: 4, shutters: 0, shutterKind: 'panel', door: 'panel', fanlight: 1, lintel: 'brick' },
  elements: { quoins: 0, baseCourse: 0.35, balconies: 0 },
  materials: { wall: 'brick', renderCover: 1, renderChance: 0.25, metal: 'iron', interior: 'home' },
  wear: { lichenAmount: 1.5, climate: 'temperate' },
  palette: {
    wall: [[0.93, 0.90, 0.82], [0.88, 0.86, 0.78], [0.84, 0.80, 0.68], [0.80, 0.84, 0.82]],
    masonry: [[0.58, 0.29, 0.20], [0.54, 0.26, 0.18], [0.62, 0.36, 0.25], [0.50, 0.30, 0.22]], trim: [[0.80, 0.77, 0.70], [0.74, 0.72, 0.66]],
    shutter: [[0.50, 0.10, 0.10], [0.10, 0.16, 0.30], [0.12, 0.27, 0.18], [0.07, 0.07, 0.08], [0.20, 0.38, 0.45], [0.55, 0.45, 0.20]],
    frame: [[0.93, 0.92, 0.88], [0.90, 0.89, 0.84]], roof: [[0.27, 0.29, 0.32], [0.30, 0.30, 0.34], [0.25, 0.27, 0.28]], metal: [[0.06, 0.06, 0.06]], timber: [[0.30, 0.22, 0.15]],
  },
  city: { cornerShop: 0.7, shops: 0.6 },
  presets: {
    'English village terrace': { desc: 'Red brick, steep slate roofs, white sash windows, chimney stacks with pots.', type: 'terrace', knobs: {}, wear: { age: 0.5 } },
    'English cottage, rendered': { desc: 'Limewashed render over brick, mossy slate, a coloured door with a fanlight.', climate: 'humid', knobs: { renderChance: 1, lichenAmount: 1.8, weathering: 1.2 }, wear: { age: 0.6 } },
    'English terrace, ruined': { desc: 'Derelict: slates stripped, windows out, gable walls broken.', type: 'terrace', knobs: { ruin: 0.7, weathering: 1.6 }, wear: { age: 0.9 } },
    'English terrace, freshly painted': { desc: 'Repointed brick, new white sashes, glossy doors.', type: 'terrace', knobs: { fresh: 1, weathering: 0.3, lean: 0.2 }, wear: { age: 0.3 } },
  },
};
