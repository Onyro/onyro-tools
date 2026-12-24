// Modern Japanese house, 1990s to today. A compact two-storey box in charred cedar boards (yakisugi) or grey siding,
// a shallow metal mono-pitch roof, big plain windows, air-conditioning units and overhead service wires.
export default {
  id: 'japan-modern', label: 'Modern Japanese house', region: 'Japan, suburbs', era: '1990s to today',
  description: 'Compact box in dark charred cedar, shallow metal mono-pitch roof, big plain windows, AC units and wires.',
  types: ['house', 'shop', 'apartment', 'kiosk'],
  proportions: { storeyHeight: 2.8, plinth: 0.45, wallThickness: 0.2, bayWidth: [2.4, 3.2], margin: 0.4, windowToWall: [0.45, 0.6], windowHeight: [1.2, 1.9],
    sillHeight: [0.3, 0.85], doorWidth: 0.95, doorHeight: 2.2, reveal: 0.06, pitch: [6, 10], overhang: [0.3, 0.6], rake: 0.3, lean: 0, jitter: 0, parapet: 0.2 },
  massing: { storeys: 2, footprintWidth: [7, 9.5], footprintDepth: [7, 9] },
  roof: { forms: ['lean-to', 'flat'], covering: 'metal', ridgeSag: 0, chimneys: 0, gutters: 1 },
  openings: { window: 'picture', glazingCols: 1, glazingRows: 1, shutters: 0, door: 'glazed', lintel: 'none' },
  elements: { quoins: 0, baseCourse: 0.3, balconies: 0.3, ac: 0.9, wires: 1 },
  materials: { wall: 'boards', renderCover: 0, renderChance: 0, metal: 'zinc', interior: 'home' },
  wear: { lichenAmount: 0.4, climate: 'humid' },
  palette: {
    wall: [[0.9, 0.9, 0.88]], masonry: [[0.5, 0.5, 0.5]], trim: [[0.6, 0.6, 0.58]], shutter: [[0.15, 0.15, 0.15], [0.55, 0.42, 0.28]], frame: [[0.20, 0.20, 0.20], [0.62, 0.62, 0.60]],
    roof: [[0.32, 0.33, 0.34], [0.22, 0.24, 0.26]], metal: [[0.6, 0.6, 0.6]], timber: [[0.07, 0.065, 0.06], [0.10, 0.09, 0.08], [0.48, 0.46, 0.43]],
  },
  presets: {
    'Modern Japanese house': { desc: 'Charred cedar box, metal mono-pitch roof, big windows, AC units.', knobs: {}, wear: { age: 0.3 } },
  },
};
