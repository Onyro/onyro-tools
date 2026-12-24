// Andalusian white village (pueblo blanco). Limewashed rubble walls, a painted plinth band (zócalo), low roofs of
// terracotta tejas árabes, iron window grilles (rejas), small iron balconies, dark wooden doors, flowerpots.
export default {
  id: 'spanish', label: 'Spanish white village', region: 'Spain, Andalusia', era: '16th century to today',
  description: 'Limewashed walls with a painted plinth band, low terracotta roofs, iron rejas and balconies, dark wooden doors.',
  types: ['terrace', 'house', 'shop', 'church', 'tower'],
  proportions: { storeyHeight: [2.8, 3.1], plinth: 0.2, wallThickness: 0.55, bayWidth: [2.2, 2.8], margin: 0.7, windowWidth: 0.9, windowHeight: 1.3, sillHeight: 0.8,
    doorWidth: 1.1, doorHeight: 2.3, reveal: 0.2, pitch: [16, 22], overhang: 0.3, rake: 0.1, lean: 0.4, jitter: 0.06 },
  massing: { storeys: [2, 3], footprintWidth: [6, 9], footprintDepth: [8, 11] },
  roof: { forms: ['gable', 'hip'], covering: 'coppi', ridgeSag: 0.05, chimneys: 1, chimneyAt: 'slope', gutters: 0 },
  openings: { window: 'casement', glazingCols: 2, glazingRows: 3, shutters: 0.35, shutterOpen: 0.7, shutterKind: 'plank', door: 'plank', lintel: 'none', grille: 0.8 },
  elements: { quoins: 0, baseCourse: [0.5, 0.8], balconies: 0.45, flowerBoxes: 0.35 },
  materials: { wall: 'rubble', renderCover: 1, renderChance: 1, trimCover: 0, metal: 'iron', interior: 'home' },
  wear: { lichenAmount: 0.6, climate: 'arid' },
  palette: {
    wall: [[0.96, 0.95, 0.92], [0.95, 0.94, 0.90]], masonry: [[0.62, 0.58, 0.52]], trim: [[0.78, 0.62, 0.30], [0.45, 0.47, 0.50], [0.70, 0.36, 0.22], [0.25, 0.32, 0.45]],
    shutter: [[0.18, 0.28, 0.18], [0.30, 0.20, 0.13], [0.40, 0.25, 0.14]], frame: [[0.30, 0.20, 0.13], [0.92, 0.92, 0.90]], roof: [[0.70, 0.40, 0.25], [0.64, 0.36, 0.22], [0.58, 0.38, 0.26]],
    metal: [[0.06, 0.06, 0.06]], timber: [[0.30, 0.20, 0.13]],
  },
  street: { mix: [{ type: 'terrace', weight: 1 }], lane: 'stone', width: 4, gap: [0, 0], setback: [0, 0] },
  presets: {
    'Spanish white village': { type: 'terrace', desc: 'Limewash, a painted plinth band, terracotta roofs, iron rejas and balconies.', knobs: {}, wear: { age: 0.45 } },
    'Spanish village, freshly limewashed': { type: 'terrace', desc: 'Limewashed for the feria: brilliant white, clean plinth bands.', knobs: { fresh: 1, weathering: 0.25 }, wear: { age: 0.25 } },
  },
};
