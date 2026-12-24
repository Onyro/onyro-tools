// Tuscan farmhouse (casa colonica), 17th–19th c. Stone under ochre stucco, low coppi roofs with deep eaves,
// green louvred shutters, often a dovecote tower (colombaia). Proportions from surveyed farmhouses of the Val d'Orcia.
export default {
  id: 'tuscan', label: 'Tuscan farmhouse', region: 'Italy, Tuscany', era: '17th–19th century',
  description: 'Stone and ochre stucco, low terracotta coppi roofs with deep eaves, green louvred shutters, a dovecote tower now and then.',
  types: ['house', 'barn', 'tower', 'church', 'shop', 'terrace', 'ruin'],
  proportions: { storeyHeight: [3.0, 3.4], plinth: 0.15, wallThickness: 0.6, bayWidth: [2.6, 3.2], margin: 1.0, windowWidth: 0.8, windowHeight: 1.15,
    sillHeight: 0.95, doorWidth: 1.2, doorHeight: 2.3, reveal: 0.26, pitch: [17, 24], overhang: [0.45, 0.65], rake: 0.3, lean: 0.7, jitter: 0.06 },
  massing: { storeys: [2, 3], footprintWidth: [11, 17], footprintDepth: [8, 10.5], wing: 0.35, tower: 0.45 },
  roof: { forms: ['hip', 'gable'], covering: 'coppi', ridgeSag: 0.08, chimneys: 1, chimneyAt: 'slope', gutters: 1 },
  openings: { window: 'casement', glazingCols: 2, glazingRows: 3, shutters: 0.95, shutterOpen: 0.6, shutterKind: 'louvred', door: 'plank', lintel: 'stone' },
  elements: { quoins: 1, baseCourse: 0, balconies: 0.2 },
  materials: { wall: 'rubble', renderCover: [0.6, 0.9], renderChance: 0.85, metal: 'copper', interior: 'home' },
  wear: { lichenAmount: 1.1, climate: 'temperate' },
  palette: {
    wall: [[0.86, 0.71, 0.50], [0.89, 0.78, 0.60], [0.82, 0.60, 0.42], [0.91, 0.83, 0.68], [0.80, 0.66, 0.50], [0.87, 0.67, 0.52]],
    masonry: [[0.66, 0.58, 0.47], [0.62, 0.55, 0.46], [0.70, 0.63, 0.52]], trim: [[0.74, 0.68, 0.58], [0.70, 0.65, 0.57]],
    shutter: [[0.24, 0.36, 0.25], [0.30, 0.42, 0.31], [0.36, 0.44, 0.33], [0.22, 0.31, 0.26], [0.42, 0.30, 0.20]],
    frame: [[0.40, 0.30, 0.20], [0.86, 0.84, 0.78], [0.30, 0.40, 0.29]], roof: [[0.66, 0.36, 0.22], [0.62, 0.33, 0.21], [0.70, 0.42, 0.27], [0.58, 0.34, 0.24]],
    metal: [[0.52, 0.34, 0.22]], timber: [[0.38, 0.28, 0.19]],
  },
  presets: {
    'Tuscan farmhouse': { desc: 'Stone and ochre stucco, low coppi roof with deep eaves, green louvred shutters.', knobs: {}, wear: { age: 0.55 } },
    'Tuscan farmhouse, sun-bleached': { desc: 'Render falling off the stone at the corners, shutters faded to grey-green.', climate: 'arid', knobs: { weathering: 1.35, renderCover: 0.6, shutterOpen: 0.75 }, wear: { age: 0.75 } },
    'Tuscan farmhouse, ruined': { desc: 'An abandoned casale: roof half gone, rafters showing, broken wall tops.', knobs: { ruin: 0.72, weathering: 1.6, renderCover: 0.45 }, wear: { age: 0.9 } },
    'Tuscan farmhouse, freshly painted': { desc: 'Just restored: fresh ochre render, bright shutters, clean coppi.', knobs: { fresh: 1, weathering: 0.35, renderCover: 1, lean: 0.3 }, wear: { age: 0.3 } },
  },
};
