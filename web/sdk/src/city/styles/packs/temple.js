// Japanese Buddhist temple hall (hondō) and its gate. A hall on a stone podium, an irimoya roof of grey kawara with
// deep, gently upswept eaves on bracket sets, an engawa with a railing on all sides, unpainted dark timber posts with
// white plaster, latticed and shoji doors across the front. Kept deliberately plain: no invented ornament.
export default {
  id: 'temple', label: 'Japanese temple hall', region: 'Japan', era: 'Heian to Edo forms',
  description: 'Hall on a stone podium, irimoya kawara roof with deep upswept eaves on brackets, veranda all round, lattice and shoji doors.',
  types: ['temple', 'gate', 'tower'],
  proportions: { storeyHeight: 3.6, groundStorey: [4.4, 5.0], plinth: [1.0, 1.4], wallThickness: 0.25, bayWidth: [2.7, 3.1], margin: 0.3, windowWidth: 1.8, windowHeight: 1.7,
    sillHeight: 0.7, doorWidth: 2.3, doorHeight: 3.6, reveal: 0.08, pitch: [26, 30], upperPitch: [34, 38], tierRise: [2.4, 2.9], overhang: [2.0, 2.3], rake: 1.0, lean: 0.1, jitter: 0, parapet: 0.6 },
  massing: { storeys: 1, footprintWidth: [15, 18], footprintDepth: [11, 13], towerForm: 'pagoda', gateForm: 'roofed' },
  roof: { forms: 'irimoya', covering: 'kawara', ridge: 'kawara', ridgeSag: 0, curvedEaves: [0.45, 0.6], chimneys: 0, gutters: 0, brackets: 1 },
  openings: { window: 'lattice', glazingCols: 4, glazingRows: 5, shutters: 0, door: 'sliding', lintel: 'none' },
  elements: { quoins: 0, baseCourse: 0, balconies: 0, veranda: 1.5, verandaSides: 'all', verandaRail: 1, lanterns: 0.5 },
  materials: { wall: 'timber-frame', frame: 'posts', renderCover: 1, metal: 'copper', interior: 'hall' },
  wear: { lichenAmount: 1.0, climate: 'humid' },
  palette: {
    wall: [[0.90, 0.88, 0.83], [0.86, 0.84, 0.78]], masonry: [[0.56, 0.54, 0.50]], trim: [[0.58, 0.57, 0.54]],
    shutter: [[0.30, 0.20, 0.13], [0.24, 0.17, 0.11]], frame: [[0.28, 0.19, 0.12]], roof: [[0.25, 0.26, 0.28], [0.22, 0.23, 0.25]],
    metal: [[0.48, 0.32, 0.22]], timber: [[0.26, 0.17, 0.11], [0.32, 0.21, 0.13]],
  },
  street: { mix: [{ type: 'temple', weight: 1 }], lane: 'gravel', width: 5, gap: [12, 20], setback: [6, 10] },
  presets: {
    'Temple hall': { type: 'temple', desc: 'Stone podium, irimoya kawara roof on brackets, veranda with railing, lattice doors.', knobs: {}, wear: { age: 0.55 } },
    'Temple hall, abandoned': { type: 'temple', desc: 'A mountain temple left to the forest: tiles gone, veranda boards sagging.', knobs: { ruin: 0.55, weathering: 1.5 }, wear: { age: 0.9 } },
    'Temple hall, newly restored': { type: 'temple', desc: 'After a restoration: fresh plaster, oiled timber, clean tiles.', knobs: { fresh: 1, weathering: 0.25 }, wear: { age: 0.25 } },
  },
};
