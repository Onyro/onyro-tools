// Frontier colony: prefab modules on a dry world. Ribbed and panelled metal, low boxes and Quonset vaults, airlocks,
// solar arrays, antennas, conduits and vents everywhere, lit strips by the doors; dust drifting against every wall.
export default {
  id: 'frontier', label: 'Frontier colony', region: 'Off-world, desert', era: 'Future',
  description: 'Prefab modules of ribbed and panelled metal, airlocks, solar arrays, antennas and vents, dust against the walls.',
  types: ['house', 'warehouse', 'hangar', 'landingpad', 'controltower', 'domehab', 'commsmast', 'containers', 'spaceship', 'kiosk'],
  tints: [1],
  lights: [2, 3, 0],
  proportions: { storeyHeight: [2.8, 3.1], groundStorey: [3.0, 3.4], plinth: [0.3, 0.6], wallThickness: 0.2, bayWidth: [2.6, 3.4], margin: [0.5, 0.9], windowWidth: [0.9, 1.4], windowHeight: [0.6, 0.9],
    sillHeight: [1.1, 1.4], doorWidth: 1.2, doorHeight: 2.2, reveal: 0.12, parapet: [0.25, 0.4], overhang: 0.25, rake: 0.1, pitch: 12, lean: 0, jitter: 0 },
  massing: { storeys: [1, 2], footprintWidth: [8, 16], footprintDepth: [6, 10], cubes: [0, 2], wing: 0.3 },
  roof: { forms: ['flat', 'flat', 'vault'], covering: 'metal', ridgeSag: 0, chimneys: 0, gutters: 0 },
  openings: { window: 'picture', glazingCols: 1, glazingRows: 1, shutters: 0, door: 'airlock', lintel: 'none' },
  elements: { quoins: 0, baseCourse: 0, balconies: 0, ac: 0.4, lightStrips: 0.5, greebles: 1, antennas: 0.6, solar: 0.5, pipes: 0.4, shafts: [0, 1] },
  materials: { wall: ['ribbed', 'panels'], renderCover: [0.6, 0.95], renderChance: 1, trimCover: 1, metal: 'zinc', interior: 'lab' },
  wear: { lichenAmount: 0, weathering: 1.2, climate: 'arid' },
  palette: {
    wall: [[0.80, 0.78, 0.72], [0.72, 0.66, 0.55], [0.62, 0.64, 0.62], [0.78, 0.45, 0.22], [0.55, 0.58, 0.52]], masonry: [[0.52, 0.53, 0.54]], trim: [[0.45, 0.46, 0.47]],
    shutter: [[0.3, 0.3, 0.32]], frame: [[0.2, 0.2, 0.21]], roof: [[0.6, 0.6, 0.58], [0.55, 0.5, 0.42]], metal: [[0.45, 0.45, 0.45]], timber: [[0.3, 0.3, 0.3]],
  },
  street: { mix: [{ type: 'house', weight: 3 }, { type: 'containers', weight: 1 }, { type: 'warehouse', weight: 1 }], lane: 'earth', width: 8, gap: [4, 10], setback: [2, 6] },
  presets: {
    'Frontier module': { type: 'house', desc: 'A ribbed prefab module with an airlock, solar on the roof, an antenna.', knobs: {}, wear: { age: 0.5 } },
    'Frontier hangar': { type: 'hangar', desc: 'A ribbed barrel-vault hangar, one door leaf slid open.', knobs: {}, wear: { age: 0.5 } },
    'Landed ship': { type: 'spaceship', desc: 'A ship on its legs, ramp down, tail scorched.', knobs: {}, wear: { age: 0.4 } },
  },
};
