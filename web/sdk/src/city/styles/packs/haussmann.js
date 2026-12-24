// Parisian Haussmann block, 1853–1914. Cream ashlar, a tall ground floor of shops with an entresol, continuous iron
// balconies on the second and top storeys, tall French windows, a heavy cornice and a zinc mansard roof with
// chimney stacks. Dormers in the mansard are not built yet (noted in NOTES.md).
export default {
  id: 'haussmann', label: 'Parisian Haussmann block', region: 'France, Paris', era: '1853–1914',
  description: 'Cream ashlar, shops below, iron balconies on the second and top floors, tall French windows, zinc mansard.',
  types: ['apartment', 'shop', 'civic'],
  proportions: { storeyHeight: [3.0, 3.3], groundStorey: [4.2, 4.6], plinth: 0.1, wallThickness: 0.6, bayWidth: [2.5, 2.9], margin: 0.9, windowWidth: 1.15, windowHeight: 2.2,
    sillHeight: 0.35, doorWidth: 2.6, doorHeight: 3.8, reveal: 0.3, pitch: [68, 72], upperPitch: [14, 18], tierRise: [2.6, 3.0], overhang: 0.15, rake: 0, lean: 0, jitter: 0 },
  massing: { storeys: [5, 6], footprintWidth: [16, 24], footprintDepth: [12, 15] },
  roof: { forms: 'mansard', covering: 'metal', ridgeSag: 0, chimneys: 3, chimneyAt: 'slope', gutters: 1 },
  openings: { window: 'casement', groundWindow: 'picture', glazingCols: 2, glazingRows: 4, shutters: 0.25, shutterOpen: 0.9, shutterKind: 'louvred', door: 'panel', lintel: 'none' },
  elements: { quoins: 0, baseCourse: 0, stringCourse: 0.22, cornice: 0.55, balconies: 0, balconyRun: 1, awnings: 0.5 },
  materials: { wall: 'ashlar', renderCover: 0, renderChance: 0, metal: 'iron', interior: 'home' },
  wear: { lichenAmount: 0.3, climate: 'temperate' },
  palette: {
    wall: [[0.88, 0.84, 0.74]], masonry: [[0.84, 0.79, 0.68], [0.80, 0.76, 0.66], [0.86, 0.82, 0.72]], trim: [[0.85, 0.80, 0.70]],
    shutter: [[0.20, 0.24, 0.22], [0.10, 0.12, 0.16], [0.45, 0.12, 0.10]], frame: [[0.92, 0.90, 0.86]], roof: [[0.48, 0.50, 0.52], [0.42, 0.44, 0.46]],
    metal: [[0.05, 0.05, 0.05]], timber: [[0.30, 0.22, 0.15]],
  },
  street: { mix: [{ type: 'apartment', weight: 1 }], lane: 'tarmac', width: 12, gap: [0, 0], setback: [0, 0] },
  city: { chamfer: 3.5, cornerShop: 0.95, shops: 0.9 },
  presets: {
    'Haussmann block': { type: 'apartment', desc: 'Cream ashlar, shops below, iron balconies on the second and top floors, zinc mansard.', knobs: {}, wear: { age: 0.45 } },
    'Haussmann block, ravalé': { type: 'apartment', desc: 'Freshly cleaned stone, new paint on the shopfronts.', knobs: { fresh: 1, weathering: 0.3 }, wear: { age: 0.25 } },
  },
};
