// Shinto shrine (jinja), nagare-zukuri form kept simple: a gabled hall with its ridge parallel to the front,
// a green copper roof with gently curving eaves, vermilion posts and white walls on a low podium with a railed
// veranda, and a vermilion torii in front. No Buddhist elements are mixed in; chigi and katsuogi are left out.
export default {
  id: 'shrine', label: 'Shinto shrine', region: 'Japan', era: 'Heian forms, rebuilt continuously',
  description: 'Gabled hall with a green copper roof, vermilion posts and white walls, a railed veranda, a vermilion torii in front.',
  types: ['temple', 'gate'],
  proportions: { storeyHeight: 3.2, groundStorey: [3.2, 3.6], plinth: [0.7, 0.9], wallThickness: 0.2, bayWidth: [1.9, 2.3], margin: 0.25, windowWidth: 1.4, windowHeight: 1.6,
    sillHeight: 0.6, doorWidth: 1.6, doorHeight: 2.6, reveal: 0.06, pitch: [30, 34], overhang: [1.2, 1.4], rake: 0.8, lean: 0, jitter: 0 },
  massing: { storeys: 1, footprintWidth: [6, 8], footprintDepth: [5, 6.5], gateForm: 'torii' },
  roof: { forms: 'gable', covering: 'metal', ridgeSag: 0, curvedEaves: [0.2, 0.3], ridge: 'plain', chimneys: 0, gutters: 0 },
  openings: { window: 'lattice', glazingCols: 3, glazingRows: 4, shutters: 0, door: 'sliding', lintel: 'none' },
  elements: { quoins: 0, baseCourse: 0, balconies: 0, veranda: 0.9, verandaSides: 'all', verandaRail: 1, lanterns: 0 },
  materials: { wall: 'timber-frame', frame: 'posts', renderCover: 1, metal: 'copper', interior: 'hall' },
  wear: { lichenAmount: 1.2, climate: 'humid' },
  palette: {
    wall: [[0.93, 0.92, 0.88]], masonry: [[0.56, 0.54, 0.50]], trim: [[0.58, 0.57, 0.54]],
    shutter: [[0.78, 0.24, 0.12], [0.82, 0.30, 0.14]], frame: [[0.75, 0.24, 0.12]], roof: [[0.30, 0.52, 0.44], [0.34, 0.56, 0.47]],
    metal: [[0.48, 0.32, 0.22]], timber: [[0.78, 0.25, 0.12], [0.74, 0.22, 0.11]],
  },
  presets: {
    'Shinto shrine': { type: 'temple', desc: 'Vermilion posts, white walls, green copper roof, railed veranda, torii in front.', knobs: {}, wear: { age: 0.45 } },
    'Shinto shrine, mossy': { type: 'temple', climate: 'humid', desc: 'A forest shrine: copper gone dark green, moss on the steps.', knobs: { weathering: 1.4 }, wear: { age: 0.75 } },
  },
};
