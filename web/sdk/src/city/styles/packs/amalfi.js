// Amalfi coast village (Positano, Atrani, Amalfi). Pastel-rendered houses stacked up a cliff, flat roof terraces
// behind low parapets, green or white shutters, small iron balconies, stair-lanes instead of streets.
export default {
  id: 'amalfi', label: 'Amalfi coast house', region: 'Italy, Campania', era: '17th century to today',
  description: 'Pastel render stacked up a cliff, flat roof terraces, green shutters, iron balconies, stair-lanes.',
  types: ['house', 'terrace', 'shop', 'church'],
  proportions: { storeyHeight: [2.9, 3.2], plinth: 0.2, wallThickness: 0.5, bayWidth: [2.2, 2.8], margin: 0.7, windowWidth: 0.85, windowHeight: 1.4, sillHeight: 0.8,
    doorWidth: 1.0, doorHeight: 2.3, reveal: 0.2, parapet: [0.6, 0.9], lean: 0.4, jitter: 0.06 },
  massing: { storeys: [2, 4], footprintWidth: [6, 9], footprintDepth: [7, 10], cubes: [0, 2], setback: [0, 2.5] },
  roof: { forms: 'flat', covering: 'flat', ridgeSag: 0, chimneys: 1, gutters: 0 },
  openings: { window: 'casement', glazingCols: 2, glazingRows: 3, shutters: 0.85, shutterOpen: 0.7, shutterKind: 'louvred', door: 'plank', lintel: 'none' },
  elements: { quoins: 0, baseCourse: 0.5, cornice: [0, 0.2], balconies: 0.55, flowerBoxes: 0.3 },
  materials: { wall: 'rubble', renderCover: 1, renderChance: 1, trimCover: 1, metal: 'iron', interior: 'home' },
  wear: { lichenAmount: 0.6, climate: 'coastal' },
  palette: {
    wall: [[0.95, 0.85, 0.60], [0.94, 0.76, 0.66], [0.97, 0.92, 0.84], [0.90, 0.68, 0.52], [0.95, 0.95, 0.93], [0.86, 0.80, 0.62]],
    masonry: [[0.60, 0.56, 0.50]], trim: [[0.94, 0.92, 0.86]], shutter: [[0.22, 0.42, 0.30], [0.30, 0.48, 0.38], [0.92, 0.92, 0.88], [0.20, 0.36, 0.50]],
    frame: [[0.92, 0.92, 0.88]], roof: [[0.90, 0.88, 0.82]], metal: [[0.06, 0.06, 0.06]], timber: [[0.40, 0.30, 0.20]],
  },
  street: { mix: [{ type: 'house', weight: 1 }], lane: 'flagstones', width: 3, gap: [0, 1], setback: [0, 0.5] },
  presets: { 'Amalfi coast house': { desc: 'Pastel render, roof terrace, green shutters, iron balcony.', knobs: {}, wear: { age: 0.5 } } },
};
