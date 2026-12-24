// Classical Greece, 5th–4th century BC: whitewashed rubble and mud-brick courtyard houses of one or two storeys with
// low tiled roofs and few small windows; marble temples, stoas, tholoi and theatres; Doric and Ionic orders.
export default {
  id: 'greek', label: 'Classical Greece', region: 'Greece and the Aegean', era: '5th–4th century BC',
  description: 'Whitewashed courtyard houses with low tiled roofs; marble temples, stoas, tholoi and theatres.',
  types: ['house', 'shop', 'greektemple', 'tholos', 'stoa', 'theatre'],
  ancient: { order: 'doric' }, lights: [2],
  proportions: { storeyHeight: [2.8, 3.1], groundStorey: [3.0, 3.4], plinth: 0.2, wallThickness: 0.5, bayWidth: [3.0, 4.0], margin: 1.0, windowWidth: [0.5, 0.7], windowHeight: [0.6, 0.8],
    sillHeight: [1.5, 1.8], doorWidth: [1.2, 1.5], doorHeight: [2.1, 2.4], reveal: 0.2, overhang: 0.4, rake: 0.2, pitch: [14, 18], parapet: 0.3, lean: 0.1, jitter: 0.05 },
  massing: { storeys: [1, 2], footprintWidth: [12, 18], footprintDepth: [10, 16], courtyard: [0, 1], cubes: [0, 2] },
  roof: { forms: ['gable', 'hip', 'lean-to'], covering: 'coppi', ridgeSag: 0.04, chimneys: 0, gutters: 0 },
  openings: { window: 'casement', glazingCols: 1, glazingRows: 1, shutters: 0.8, shutterKind: 'plank', door: 'plank', lintel: 'stone' },
  elements: { quoins: 0, baseCourse: 0.5, balconies: 0, flowerBoxes: 0.1 },
  materials: { wall: ['rubble', 'earth'], renderCover: [0.5, 0.9], renderChance: 0.85, trimCover: 0.6, metal: 'iron', interior: 'home' },
  wear: { lichenAmount: 0.4, weathering: 1.0, climate: 'arid' },
  palette: {
    wall: [[0.92, 0.90, 0.84], [0.86, 0.80, 0.70], [0.90, 0.84, 0.74]], masonry: [[0.70, 0.64, 0.55], [0.62, 0.56, 0.48]], trim: [[0.90, 0.88, 0.82], [0.92, 0.90, 0.85]],
    shutter: [[0.35, 0.40, 0.42], [0.42, 0.30, 0.20]], frame: [[0.35, 0.28, 0.2]], roof: [[0.70, 0.40, 0.26], [0.64, 0.38, 0.25]], metal: [[0.3, 0.3, 0.3]], timber: [[0.40, 0.30, 0.20]],
  },
  street: { mix: [{ type: 'house', weight: 1 }], lane: 'earth', width: 4, gap: [0, 0.3], setback: [0, 0] },
  presets: { 'Greek house': { type: 'house', desc: 'Whitewashed courtyard house, low tiled roof.', knobs: {}, wear: { age: 0.5 } }, 'Greek temple': { type: 'greektemple', desc: 'Doric peripteral temple.', knobs: {}, wear: { age: 0.2 } }, 'Ruined temple': { type: 'greektemple', desc: 'The same temple two thousand years on.', knobs: { ruin: 0.7 }, wear: { age: 0.9 } } },
};
