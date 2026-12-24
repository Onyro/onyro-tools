// Cycladic island house (Santorini, Mykonos, Naxos). Whitewashed stone cubes stepping with the slope, flat roofs
// behind soft parapets, small deep openings, blue (sometimes green or red) doors and shutters.
export default {
  id: 'cycladic', label: 'Cycladic house', region: 'Greece, Cyclades', era: '18th century to today',
  description: 'Whitewashed stepped cubes, flat roofs behind soft parapets, blue doors and shutters.',
  types: ['house', 'shop', 'church', 'tower', 'ruin'],
  proportions: { storeyHeight: 2.8, plinth: 0.1, wallThickness: 0.6, bayWidth: 2.4, margin: 0.8, windowWidth: 0.7, windowHeight: 0.95, sillHeight: 0.95,
    doorWidth: 0.9, doorHeight: 2.1, reveal: 0.3, overhang: 0, rake: 0, parapet: 0.45, lean: 0.4, jitter: 0.08 },
  massing: { storeys: [1, 2], footprintWidth: [6.5, 10.5], footprintDepth: [5.5, 8], cubes: 2, tower: 0.55 },
  roof: { forms: 'flat', covering: 'flat', ridgeSag: 0, chimneys: 1, gutters: 0 },
  openings: { window: 'casement', glazingCols: 2, glazingRows: 2, shutters: 0.9, shutterOpen: 0.45, shutterKind: 'plank', door: 'plank', lintel: 'none' },
  elements: { quoins: 0, baseCourse: 0, balconies: 0 },
  materials: { wall: 'rubble', renderCover: 1, renderChance: 1, trimCover: 1, metal: 'zinc', interior: 'home' },
  wear: { lichenAmount: 0.4, climate: 'coastal' },
  palette: {
    wall: [[0.96, 0.96, 0.94], [0.95, 0.95, 0.95], [0.97, 0.96, 0.93]], masonry: [[0.62, 0.60, 0.56], [0.58, 0.55, 0.50]], trim: [[0.96, 0.96, 0.94]],
    shutter: [[0.10, 0.30, 0.62], [0.14, 0.42, 0.70], [0.08, 0.24, 0.52], [0.14, 0.45, 0.62], [0.18, 0.46, 0.30], [0.62, 0.16, 0.14]],
    frame: [[0.10, 0.30, 0.62], [0.95, 0.95, 0.94]], roof: [[0.94, 0.94, 0.92]], metal: [[0.45, 0.46, 0.47]], timber: [[0.42, 0.33, 0.24]],
  },
  presets: {
    'Cycladic house': { desc: 'Whitewashed stepped cubes, flat roofs behind soft parapets, blue doors and shutters.', knobs: {}, wear: { age: 0.45 } },
    'Cycladic house, ruined': { desc: 'Abandoned: whitewash flaking off grey stone, roofs fallen in, shutters gone.', knobs: { ruin: 0.65, weathering: 1.7, renderCover: 0.7 }, wear: { age: 0.9 } },
    'Cycladic house, freshly painted': { desc: 'Whitewashed this spring: brilliant white, deep blue shutters.', knobs: { fresh: 1, weathering: 0.2 }, wear: { age: 0.25 } },
  },
};
