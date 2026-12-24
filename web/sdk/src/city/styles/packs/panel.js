// Soviet prefabricated panel block (khrushchyovka and later series), 1958–1990. Long five- to nine-storey slabs of
// grey or beige concrete panels, a regular grid of windows, glazed-in balconies added by residents, a flat roof,
// set in open ground between paths and trees.
export default {
  id: 'panel', label: 'Soviet panel block', region: 'Former USSR, Eastern Europe', era: '1958–1990',
  description: 'Long slabs of concrete panels, a regular window grid, resident-glazed balconies, open ground between.',
  types: ['apartment', 'civic', 'shop'],
  proportions: { storeyHeight: [2.7, 2.8], groundStorey: [2.8, 3.0], plinth: [0.6, 0.9], wallThickness: 0.35, bayWidth: [3.0, 3.3], margin: 0.8, windowWidth: [1.3, 1.6], windowHeight: 1.45,
    sillHeight: 0.85, doorWidth: 1.2, doorHeight: 2.2, reveal: 0.12, parapet: [0.4, 0.6], lean: 0, jitter: 0 },
  massing: { storeys: [5, 9], footprintWidth: [48, 84], footprintDepth: [11, 13] },
  roof: { forms: 'flat', covering: 'flat', ridgeSag: 0, chimneys: 0, gutters: 0 },
  openings: { window: 'casement', glazingCols: 2, glazingRows: 2, shutters: 0, door: 'glazed', lintel: 'none' },
  elements: { quoins: 0, baseCourse: 0.8, balconies: 0.6, ac: 0.15 },
  materials: { wall: 'concrete', renderCover: [0, 0.6], renderChance: 0.6, trimCover: 1, metal: 'zinc', interior: 'home' },
  wear: { lichenAmount: 0.6, climate: 'cold' },
  palette: {
    wall: [[0.80, 0.76, 0.66], [0.74, 0.78, 0.80], [0.86, 0.80, 0.70], [0.72, 0.72, 0.70]], masonry: [[0.58, 0.58, 0.56], [0.62, 0.61, 0.58], [0.54, 0.55, 0.55]], trim: [[0.6, 0.6, 0.58]],
    shutter: [[0.35, 0.25, 0.18], [0.25, 0.32, 0.40]], frame: [[0.88, 0.88, 0.86], [0.45, 0.32, 0.22]], roof: [[0.40, 0.40, 0.40]], metal: [[0.4, 0.4, 0.4]], timber: [[0.3, 0.25, 0.2]],
  },
  street: { mix: [{ type: 'apartment', weight: 1 }], lane: 'asphalt', width: 9, gap: [20, 30], setback: [10, 20] },
  presets: { 'Soviet panel block': { type: 'apartment', desc: 'Long concrete panel slab, window grid, glazed balconies.', knobs: {}, wear: { age: 0.65 } } },
};
