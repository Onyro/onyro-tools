// Minka farmhouse (nōka), Edo period. One tall storey under a steep thatched hip-and-gable (irimoya) roof, heavy dark
// timber posts with earth-plaster infill and boards below, a raised floor with an engawa veranda under the deep eaves,
// shoji screens and sliding doors.
export default {
  id: 'minka', label: 'Japanese minka farmhouse', region: 'Japan, rural Honshū', era: 'Edo period',
  description: 'Steep thatched irimoya roof over one tall storey, heavy timber frame, engawa veranda, shoji and sliding doors.',
  types: ['house', 'barn'],
  proportions: { storeyHeight: 3.2, groundStorey: [3.2, 3.6], plinth: 0.5, wallThickness: 0.2, bayWidth: 1.82, margin: 0.25, windowWidth: 1.5, windowHeight: 1.6,
    sillHeight: 0.55, doorWidth: 1.7, doorHeight: 2.2, reveal: 0.05, pitch: [44, 50], upperPitch: [44, 50], tierRise: [3.2, 3.8], overhang: 1.05, rake: 0.6, lean: 0.4, jitter: 0 },
  massing: { storeys: 1, footprintWidth: [13, 17], footprintDepth: [8, 10] },
  roof: { forms: 'irimoya', covering: 'thatch', ridgeSag: 0.06, chimneys: 0, gutters: 0 },
  openings: { window: 'shoji', glazingCols: 3, glazingRows: 3, shutters: 0, door: 'sliding', lintel: 'none' },
  elements: { quoins: 0, baseCourse: 0, balconies: 0, veranda: 0.95, verandaSides: 'front', lanterns: 0.2 },
  materials: { wall: 'timber-frame', frame: 'posts', renderCover: 1, metal: 'iron', interior: 'japanese' },
  wear: { lichenAmount: 1.4, climate: 'humid' },
  palette: {
    wall: [[0.72, 0.62, 0.46], [0.66, 0.56, 0.42], [0.80, 0.73, 0.60]], masonry: [[0.50, 0.46, 0.40]], trim: [[0.50, 0.49, 0.46]],
    shutter: [[0.30, 0.22, 0.15]], frame: [[0.26, 0.19, 0.13]], roof: [[0.56, 0.47, 0.31], [0.50, 0.42, 0.29], [0.47, 0.41, 0.31]],
    metal: [[0.1, 0.1, 0.1]], timber: [[0.20, 0.14, 0.10], [0.26, 0.18, 0.12]],
  },
  street: { mix: [{ type: 'house', weight: 3 }, { type: 'barn', weight: 1 }], lane: 'earth', width: 4, gap: [10, 18], setback: [4, 9] },
  presets: {
    'Minka farmhouse': { desc: 'Thatched irimoya roof, dark timber, engawa veranda, shoji.', knobs: {}, wear: { age: 0.6 } },
    'Minka farmhouse, ruined': { desc: 'Abandoned: thatch rotting through, rafters bare, shoji torn away.', knobs: { ruin: 0.6, weathering: 1.6 }, wear: { age: 0.9 } },
    'Minka farmhouse, rethatched': { desc: 'New golden thatch, scrubbed timber, fresh plaster.', knobs: { fresh: 1, weathering: 0.25 }, wear: { age: 0.25 } },
  },
};
