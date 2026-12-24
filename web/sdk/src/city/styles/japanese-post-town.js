// A Japanese post town of the Edo period: rows of two-storey timber town houses (machiya) along one sloping street, each its own width, the upper storey out over the street, lattice fronts, sliding doors and noren, pent roofs, deep eaves, low gable roofs of grey kawara tiles or of boards held down by stones, paper lanterns, a sign board by the door; pines and a few bushes; no poles or wires. The house is the vernacular op `machiya` (sdk/src/city/vernacular.js). Palettes: 5 dark timber (the walls are timber parts), 7 white plaster. Roofs: slate (kawara grey), boards.
export default {
  id: 'japanese-post-town', name: 'Japanese post town', region: 'Japan', era: '1600-1870',
  note: 'Edo-era timber town houses in rows along one street: lattice fronts, an upper storey over the street, deep eaves, tiled or stone-weighted roofs, paper lanterns.',
  tags: ['japanese', 'japan', 'edo', 'post town', 'village', 'traditional', 'machiya', 'minka', 'timber', 'wooden', 'lattice', 'kawara', 'tiled', 'eaves', 'lantern', 'lanterns', 'tsumago', 'magome', 'nakasendo', 'kyoto', 'old town'],
  layout: 'village',
  furniture: { treeEvery: 60, lampEvery: 40, carChance: 0, trees: { pine: 2, none: 8 } },
  detail: { climate: 'wet', age: 0.7, wealth: 0.5, wet: 0.5, door: { style: 'plank' }, drainChance: 0 },      // plank doors, old, no drainpipes (the eaves throw the rain clear)
  schema: {
    lanterns: { type: 'number', default: 1, min: 0, max: 3, desc: 'paper lanterns per house: a chochin at the door, a box lantern, a second chochin' },
    plaster: { type: 'number', default: 0.25, min: 0, max: 1, desc: 'share of houses whose upper storey is white plaster in a timber frame' },
    stones: { type: 'number', default: 0.3, min: 0, max: 1, desc: 'share of roofs of boards held down by stones instead of kawara tiles' },
  },
  PRESETS: {
    Tsumago: { params: { stones: 0.45, plaster: 0.2, lanterns: 1 } },
    Kyoto: { params: { stones: 0, plaster: 0.35, lanterns: 2 }, patch: { classes: { core: { floors: [2, 2], floorH: [2.8, 3.0] } } } },
  },
  classes: {
    core: { strip: true, lots: { minFront: 5, minDepth: 6, minWidth: 6, minArea: 45 }, lotW: 8.5, lotD: 15, lotWVar: 0.35, lotDVar: 0.25, mix: { 'jp.machiya': 1 }, floors: [2, 2], floorH: [2.7, 2.95], bayW: [2.2, 2.6], palette: [5], setF: [0.6, 1.4], setS: [0.15, 0.5], setR: [1.5, 3], roof: ['gable'], attrs: { depth: [9, 12] } },
    mid: { strip: true, lots: { minFront: 5, minDepth: 6, minWidth: 6, minArea: 45 }, lotW: 9.5, lotD: 17, lotWVar: 0.4, lotDVar: 0.3, mix: { 'jp.machiya': 1 }, floors: [2, 2], floorH: [2.7, 2.95], bayW: [2.2, 2.6], palette: [5], setF: [0.8, 1.8], setS: [0.3, 1.0], setR: [2, 4], roof: ['gable'], attrs: { depth: [9, 12] } },
    low: { lotW: 12, lotD: 20, lotWVar: 0.4, lotDVar: 0.3, lots: { minFront: 6, minDepth: 7, minWidth: 8, minArea: 70 }, mix: { 'jp.machiya': 1 }, floors: [1, 2], floorH: [2.7, 2.95], bayW: [2.2, 2.6], palette: [5], setF: [1.5, 3], setS: [0.8, 2], setR: [3, 6], roof: ['gable'], attrs: { depth: [9, 11] } },
  },
  rules: {
    'jp.machiya': [
      { op: 'inset', front: '$setF', side: '$setS', rear: '$setR' }, { op: 'depth', max: '$depth' },
      { op: 'machiya', upper: ['if', ['chance', '$p_plaster', 41], 'plaster', ['pick', 42, 'lattice', 'lattice', 'balcony']], roofKind: ['if', ['chance', '$p_stones', 43], 'shingle', 'kawara'], lanterns: ['round', ['rand', ['mul', 0.6, '$p_lanterns'], ['mul', 1.4, '$p_lanterns'], 44]], pent: 1, sign: ['chance', 0.5, 45] },
      { op: 'stop', lod: 1 },
      { op: 'trees', n: ['if', ['chance', ['mul', 0.3, '$p_green'], 46], 1, 0], species: ['pine', 'bush'], size: 0.8 },
    ],
  },
};
