// A Middle-Eastern old town: sand-coloured walls, flat roofs with low parapets and water tanks, few small windows, wooden oriels (mashrabiya), arched doors, lanes a donkey wide, courtyards behind the walls,
// a mosque with a dome and a minaret. Walls are plain (no shader windows): window and door patches only. Palettes: 6 sandstone, 3 plaster, 5 (wood). Accent colours (COL): 7 dark, 1 blue, 2 green.
export default {
  id: 'middle-east-old-town', name: 'Old town (Middle East)', region: 'Middle East and North Africa', era: 'traditional',
  note: 'Sand-coloured flat-roofed houses on narrow shaded lanes, wooden oriels, arched doors, courtyards, a domed mosque with a minaret.',
  tags: ['middle east', 'middle-eastern', 'arab', 'arabic', 'medina', 'souk', 'old town', 'sand', 'sandstone', 'flat roof', 'courtyard', 'arch', 'dome', 'minaret', 'mosque', 'mashrabiya', 'oriel', 'lane', 'desert', 'moroccan', 'cairo', 'damascus'],
  layout: 'medina',
  furniture: { treeEvery: 110, lampEvery: 60, carChance: 0.04, trees: { palm: 3, olive: 1, none: 6 } },    // street furniture numbers for this style alone: tree spacing and the species mix of its street trees
  detail: { climate: 'hot', age: 0.5, wealth: 0.4, wet: 0.05, window: { style: 'arched', cols: 1, rows: 1, surround: 0.1, lintel: 0, bars: 1, colour: 2 }, door: { style: 'plank', arch: 1 }, railing: { style: 'wrought' }, ac: { style: 'window' }, drainChance: 0.05 },      // what its frames, doors, shutters, railings, drainpipes and units are, and how weathered and well off it is
  schema: {
    oriels: { type: 'number', default: 0.35, min: 0, max: 1, desc: 'share of upper floors with a wooden oriel window' },
    domes: { type: 'number', default: 1, min: 0, max: 3, desc: 'mosques with a dome and a minaret, relative' },
    colour: { type: 'number', default: 0.2, min: 0, max: 1, desc: 'share of doors and shutters painted blue or green' },
  },
  PRESETS: {
    Medina: { params: { oriels: 0.45, height: 1.0 } },
    Village: { params: { height: 0.6, domes: 0.5, oriels: 0.15 }, patch: { classes: { mid: { floors: [1, 2], palette: [3, 6, 3, 3] } } } },
  },
  classes: {
    core: { lotW: 9, lotD: 12, lotWVar: 0.6, lotDVar: 0.5, lots: { minFront: 4, minDepth: 4, minWidth: 6, minArea: 40, courtyardMin: 60 }, mix: { 'me.house': 7, 'me.mosque': 0.35 }, floors: [2, 3], floorH: [3.2, 3.7], bayW: [3.0, 3.8], palette: [6, 3, 6, 3, 6], setF: [0, 0.15], setS: [0, 0.1], setR: [0, 0.5], roof: ['slab'], attrs: { door: [0, 1], pal: [0, 1] } },
    mid: { lotW: 9, lotD: 13, lotWVar: 0.6, lotDVar: 0.5, lots: { minFront: 4, minDepth: 4, minWidth: 6, minArea: 40, courtyardMin: 60 }, mix: { 'me.house': 7, 'me.mosque': 0.3 }, floors: [1, 3], floorH: [3.1, 3.6], bayW: [3.0, 3.8], palette: [6, 3, 6, 3, 6], setF: [0, 0.15], setS: [0, 0.1], setR: [0, 0.5], roof: ['slab'], attrs: { door: [0, 1], pal: [0, 1] } },
    low: { lotW: 13, lotD: 18, lotWVar: 0.6, lotDVar: 0.5, lots: { minFront: 4.5, minDepth: 5, minWidth: 7, minArea: 55, courtyardMin: 80 }, mix: { 'me.house': 8, 'me.mosque': 0.2 }, floors: [1, 2], floorH: [3.0, 3.5], bayW: [3.0, 3.8], palette: [6, 3, 6, 3, 3], setF: [0, 0.4], setS: [0, 0.3], setR: [0.5, 2], roof: ['slab'], attrs: { door: [0, 1], pal: [0, 1] } },
  },
  rules: {
    'me.house': [
      { op: 'inset', front: '$setF', side: '$setS', rear: '$setR' },
      { op: 'extrude', floors: '$floors' }, { op: 'emit', as: 'mass', plain: 1 },
      { op: 'roof', type: 'slab', mat: 'sand' }, { op: 'parapet', h: 0.7, t: 0.3 },
      { op: 'stop', lod: 1 },
      { op: 'windows', edges: 'front', from: 1, to: -1, w: 0.55, h: 0.9, sill: 1.5, chance: 0.45, col: 7 },
      { op: 'door', bay: 'rand', w: 1.15, h: 2.3, col: ['if', ['gt', '$door', ['sub', 1, '$p_colour']], ['pick', 2, 1, 2], 7], y: 0 },
      { op: 'bay', every: 2, phase: 0, from: 1, to: 1, w: 1.7, depth: 0.75, pal: 5, lid: 5, canted: false, chance: '$p_oriels' },
      { op: 'stair', edges: 'rest', rise: '$floorH', len: 4, w: 0.9, pal: 6, chance: 0.25 },
      { op: 'rooftop', kind: 'tank', tank: 'poly', col: 7, n: ['if', ['chance', 0.5, 4], 1, 0], margin: 0.8 },
      { op: 'rooftop', kind: 'antenna', n: ['if', ['chance', 0.3, 5], 1, 0], margin: 0.6 },
      { op: 'trees', n: ['if', ['chance', ['mul', 0.12, '$p_green'], 6], 1, 0], species: ['olive', 'bush'], size: 0.9 },
    ],
    // the mosque: a tall cube with a dome and a minaret
    'me.mosque': [
      { op: 'inset', front: 1.5, side: 1.5, rear: 1.5 },
      { op: 'extrude', h: 8 }, { op: 'emit', as: 'mass', palette: 3, plain: 1 },
      { op: 'roof', type: 'slab', mat: 'sand' }, { op: 'parapet', h: 0.6, t: 0.3, pal: 6 },
      { op: 'stop', lod: 1 },
      { op: 'door', bay: 'mid', w: 2.4, h: 4.2, col: 7, y: 0 },
      { op: 'windows', edges: 'all', from: 0, to: 0, w: 0.9, h: 2.6, sill: 3.0, chance: 0.9, col: 7 },
      { op: 'rooftop', kind: 'dome', n: 1, r: 3.6, blue: 0, pal: 3, spike: 1.6, margin: 0.5, max: 1 },
      { op: 'rooftop', kind: 'minaret', n: 1, h: 13, pal: 3, cap: 6, margin: 0.6, max: 1 },
    ],
  },
};
