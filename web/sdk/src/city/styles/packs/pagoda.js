// Japanese five-storey pagoda (gojū-no-tō). Square tiers each a little smaller, a deep upswept kawara roof on brackets
// over every tier, vermilion posts and white walls, doors on all four sides of the ground tier, a bronze finial
// (sōrin) with nine rings. Proportions after published elevations of Hōryū-ji and Tō-ji.
export default {
  id: 'pagoda', label: 'Japanese pagoda', region: 'Japan', era: 'Asuka to Edo forms',
  description: 'Five square tiers stepping in, deep upswept roofs on brackets, vermilion and white, a bronze finial with nine rings.',
  types: ['tower'],
  proportions: { storeyHeight: 2.5, groundStorey: 3.3, plinth: 0.9, wallThickness: 0.2, bayWidth: [2.2, 2.5], margin: 0.25, windowWidth: 1.2, windowHeight: 1.5,
    sillHeight: 0.6, doorWidth: 1.5, doorHeight: 2.5, reveal: 0.06, pitch: [24, 27], overhang: [1.8, 2.0], rake: 1.0, lean: 0, jitter: 0 },
  massing: { storeys: 5, footprintWidth: [6.8, 7.6], footprintDepth: [6.8, 7.6], towerForm: 'pagoda' },
  roof: { forms: 'pyramid', covering: 'kawara', ridge: 'plain', ridgeSag: 0, curvedEaves: [0.45, 0.55], chimneys: 0, gutters: 0, brackets: 1 },
  openings: { window: 'lattice', shutters: 0, door: 'plank', lintel: 'none' },
  elements: { quoins: 0, baseCourse: 0, balconies: 0 },
  materials: { wall: 'timber-frame', frame: 'posts', renderCover: 1, metal: 'copper', interior: 'hall' },
  wear: { lichenAmount: 1.0, climate: 'humid' },
  palette: {
    wall: [[0.92, 0.90, 0.85]], masonry: [[0.56, 0.54, 0.50]], trim: [[0.58, 0.57, 0.54]], shutter: [[0.72, 0.22, 0.12]], frame: [[0.72, 0.22, 0.12]],
    roof: [[0.25, 0.26, 0.28]], metal: [[0.40, 0.30, 0.18]], timber: [[0.74, 0.23, 0.12], [0.68, 0.20, 0.11]],
  },
  presets: {
    'Five-storey pagoda': { type: 'tower', desc: 'Five tiers, deep upswept kawara roofs, vermilion and white, bronze finial.', knobs: {}, wear: { age: 0.5 } },
  },
};
