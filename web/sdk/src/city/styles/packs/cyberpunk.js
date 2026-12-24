// Cyberpunk megablock: dense towers of stained panels and concrete, ribbon and picture windows, neon fascias and
// vertical signs, holographic billboards, pipes and ducts up the walls, AC units, wires and antennas, wet at night.
export default {
  id: 'cyberpunk', label: 'Cyberpunk megablock', region: 'Megacity', era: 'Future',
  description: 'Towering stained blocks, neon and holo billboards, pipes, ducts, AC units and wires, glossy in the rain.',
  types: ['cybertower', 'linkedtowers', 'megablock', 'apartment', 'shop', 'warehouse'],
  tints: [3, 1],
  lights: [1, 0, 7, 2],
  proportions: { storeyHeight: [3.0, 3.3], groundStorey: [4.0, 4.6], plinth: 0.1, wallThickness: 0.3, bayWidth: [2.4, 3.2], margin: [0.4, 0.8], windowToWall: [0.5, 0.7], windowWidth: [1.4, 2.2], windowHeight: [1.3, 1.7],
    sillHeight: [0.7, 0.9], doorWidth: 1.6, doorHeight: 2.6, reveal: 0.15, parapet: [0.8, 1.2], lean: 0, jitter: 0 },
  massing: { storeys: [8, 18], footprintWidth: [10, 20], footprintDepth: [14, 22], setback: [0, 2.5], cantilever: [0, 2.5] },
  roof: { forms: 'flat', covering: 'flat', ridgeSag: 0, chimneys: 0, gutters: 0 },
  openings: { window: ['picture', 'ribbon', 'picture'], groundWindow: 'picture', glazingCols: 1, glazingRows: 1, shutters: 0, door: ['glazed', 'airlock'], lintel: 'none' },
  elements: { quoins: 0, baseCourse: 0, balconies: 0.2, ac: 1, wires: 1, awnings: 0.2, signboard: [0, 1], neonSigns: 1, lightStrips: 0.5, greebles: 0.8, antennas: 0.7, pipes: 1, holoSigns: 0.6, shafts: [0, 2] },
  materials: { wall: ['panels', 'concrete', 'panels'], renderCover: [0.3, 0.9], renderChance: 1, trimCover: 1, metal: 'zinc', interior: 'office' },
  wear: { lichenAmount: 0.4, weathering: 1.5, climate: 'humid' },
  building: { care: [0.1, 0.45] },
  palette: {
    wall: [[0.35, 0.36, 0.38], [0.28, 0.30, 0.33], [0.45, 0.42, 0.40], [0.22, 0.24, 0.27], [0.55, 0.5, 0.45]], masonry: [[0.42, 0.43, 0.44], [0.5, 0.49, 0.47]], trim: [[0.3, 0.3, 0.32]],
    shutter: [[0.85, 0.20, 0.50], [0.20, 0.75, 0.95], [0.95, 0.70, 0.20]], frame: [[0.12, 0.12, 0.13]], roof: [[0.3, 0.3, 0.3]], metal: [[0.35, 0.35, 0.36]], timber: [[0.2, 0.2, 0.2]],
  },
  city: { shops: 1, cornerShop: 1 },
  street: { mix: [{ type: 'shop', weight: 2 }, { type: 'apartment', weight: 2 }], lane: 'asphalt', width: 8, gap: [0, 0.4], setback: [0, 0] },
  presets: { 'Cyberpunk megablock': { type: 'apartment', desc: 'A tall stained block: neon, holo billboards, pipes and AC units.', knobs: {}, wear: { age: 0.7, wet: 0.8 }, night: 1 } },
};
