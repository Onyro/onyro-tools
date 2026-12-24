// New England clapboard house, 1700–1900 (Cape and Colonial). White-painted clapboard, black louvred shutters,
// six-over-six sashes, a steep gable roof of wood or asphalt shingles, a central chimney, a front porch.
export default {
  id: 'newengland', label: 'New England clapboard', region: 'USA, New England', era: '1700–1900',
  description: 'White clapboard, black shutters, six-over-six sashes, a steep shingle roof, central chimney, front porch.',
  types: ['house', 'church', 'shop', 'barn', 'civic'],
  proportions: { storeyHeight: [2.6, 2.8], plinth: [0.5, 0.7], wallThickness: 0.25, bayWidth: [1.9, 2.3], margin: 0.8, windowWidth: 0.9, windowHeight: 1.5, sillHeight: 0.75,
    doorWidth: 1.0, doorHeight: 2.2, reveal: 0.06, pitch: [36, 42], overhang: 0.3, rake: 0.2, lean: 0.3, jitter: 0 },
  massing: { storeys: [1, 2], footprintWidth: [10, 13], footprintDepth: [7.5, 9], wing: 0.3 },
  roof: { forms: 'gable', covering: 'shingle', ridgeSag: 0.04, chimneys: 1, chimneyAt: 'centre', gutters: 1 },
  openings: { window: 'sash', glazingCols: 3, glazingRows: 4, shutters: 0.95, shutterOpen: 1, shutterKind: 'louvred', door: 'panel', fanlight: 0, lintel: 'none' },
  elements: { quoins: 0, baseCourse: 0.55, balconies: 0, veranda: [0, 2.2], verandaSides: 'front', verandaRail: 1 },
  materials: { wall: 'clapboard', renderCover: 1, renderChance: 1, metal: 'zinc', interior: 'home' },
  wear: { lichenAmount: 1.2, climate: 'cold' },
  palette: {
    wall: [[0.95, 0.95, 0.93], [0.93, 0.92, 0.88], [0.84, 0.86, 0.84], [0.88, 0.82, 0.62], [0.55, 0.16, 0.12]], masonry: [[0.48, 0.46, 0.44]], trim: [[0.55, 0.53, 0.50]],
    shutter: [[0.06, 0.06, 0.07], [0.10, 0.18, 0.12], [0.12, 0.16, 0.28]], frame: [[0.95, 0.95, 0.93]], roof: [[0.25, 0.25, 0.26], [0.33, 0.30, 0.27]], metal: [[0.5, 0.5, 0.5]], timber: [[0.55, 0.50, 0.44]],
  },
  street: { mix: [{ type: 'house', weight: 1 }], lane: 'tarmac', width: 6, gap: [8, 14], setback: [4, 8] },
  presets: { 'New England clapboard': { desc: 'White clapboard, black shutters, steep shingle roof, porch.', knobs: {}, wear: { age: 0.45 } } },
};
