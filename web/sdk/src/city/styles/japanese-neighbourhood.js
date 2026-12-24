// A Japanese residential neighbourhood: two-storey houses with grey tiled hip roofs and deep eaves, concrete-block garden walls, small lanes with no pavement, carports, air-conditioners, utility poles and wires.
// Palettes: 3 plaster, 1 concrete, 7 white. Roofs: slate tiles. Accent colours (COL): 5 white, 7 dark.
export default {
  id: 'japanese-neighbourhood', name: 'Japanese neighbourhood', region: 'Japan', era: '1960-2020',
  note: 'Low two-storey houses with grey tiled roofs and block walls on small lanes, with poles and wires overhead.',
  tags: ['japanese', 'japan', 'neighbourhood', 'suburb', 'residential', 'tiled', 'tile', 'hip', 'eaves', 'lane', 'low', 'wires', 'poles', 'block wall', 'small houses', 'machiya'],
  layout: 'tokyo',
  furniture: { treeEvery: 50, lampEvery: 28, carChance: 0.2, trees: { plane: 2, none: 8 } },    // street furniture numbers for this style alone: tree spacing and the species mix of its street trees
  detail: { climate: 'temperate', age: 0.35, wealth: 0.5, wet: 0.4, window: { style: 'casement', cols: 2, rows: 1, surround: 0.03, lintel: 0, colour: 7 }, door: { style: 'glazed' }, railing: { style: 'tube' }, ac: { style: 'wall' }, drainChance: 0.55 },      // what its frames, doors, shutters, railings, drainpipes and units are, and how weathered and well off it is
  schema: {
    wires: { type: 'number', default: 1, min: 0, max: 1, desc: 'utility poles and overhead wires' },
    walls: { type: 'number', default: 0.85, min: 0, max: 1, desc: 'share of lots with a garden wall on the lane' },
    ac: { type: 'number', default: 0.3, min: 0, max: 0.8, desc: 'share of windows with an air-conditioner' },
  },
  PRESETS: {
    Older: { params: { walls: 1, wires: 1 }, patch: { classes: { mid: { floors: [1, 2], palette: [3, 6, 3, 1] } } } },
    Newer: { params: { walls: 0.6, ac: 0.4 }, patch: { classes: { mid: { floors: [2, 3], palette: [7, 1, 3, 7], roof: ['slab', 'slab', 'hip'] } } } },
  },
  classes: {
    mid: { lotW: 9, lotD: 14, lotWVar: 0.45, lotDVar: 0.3, lots: { minFront: 4.2, minDepth: 5, minWidth: 8, minArea: 50 }, mix: { 'jp.house': 1 }, floors: [2, 2], floorH: [2.7, 3.0], bayW: [2.2, 2.8], palette: [3, 1, 7, 3, 6, 1], setF: [0.9, 1.8], setS: [0.45, 1.0], setR: [1, 2], roof: ['hip', 'hip', 'gable'], tone: { roof: 'slate' }, attrs: { depth: [7, 9] } },
    low: { lotW: 11, lotD: 17, lotWVar: 0.45, lotDVar: 0.3, lots: { minFront: 5, minDepth: 6, minWidth: 9, minArea: 70 }, mix: { 'jp.house': 1 }, floors: [1, 2], floorH: [2.7, 3.0], bayW: [2.2, 2.8], palette: [3, 1, 7, 3, 6], setF: [1.2, 2.4], setS: [0.7, 1.4], setR: [1.5, 3], roof: ['hip', 'hip', 'gable'], tone: { roof: 'slate' }, attrs: { depth: [7, 9] } },
    core: { strip: true, lots: { minFront: 3.6, minDepth: 3.6, minWidth: 8, minArea: 40 }, lotW: 5.6, lotD: 14, lotWVar: 0.3, mix: { 'jp.house': 1 }, floors: [3, 3], floorH: [2.8, 3.1], bayW: [2.3, 2.8], palette: [3, 1, 7, 3], setF: [0.2, 0.5], setS: [0, 0.1], setR: [0.6, 1.2], roof: ['slab', 'hip'], tone: { roof: 'slate' }, attrs: { depth: [8, 10] } },
  },
  rules: {
    'jp.house': [
      { op: 'inset', front: '$setF', side: '$setS', rear: '$setR' }, { op: 'depth', max: '$depth' },
      { op: 'extrude', floors: '$floors' }, { op: 'emit', as: 'mass' },
      { op: 'roof', type: '$roofType', ridge: ['pick', 5, 'front', 'side', 'long'], pitch: 0.42, maxRise: 2.8, overhang: 0.65, mat: 'tile' },
      { op: 'stop', lod: 1 },
      { op: 'door', bay: 'rand', col: ['pick', 3, 7, 5, 6], y: 0.25 },
      { op: 'balcony', from: 1, to: 1, mode: 'run', span: 0.55, depth: 1.0, rail: 'solid', h: 0.85, chance: 0.6 },
      { op: 'acunits', from: 0, to: -1, chance: '$p_ac', pal: 3 },
      { op: 'fence', kind: 'wall', edges: 'front', h: 1.25, w: 0.2, pal: 1, gate: 1.8, chance: '$p_walls' },
      { op: 'trees', n: ['if', ['chance', ['mul', 0.5, '$p_green'], 6], 1, 0], species: ['bush', 'plane'], size: 0.8 },
      { op: 'wires', heights: [6.4, 5.8, 5.2], off: 0.9, pole: ['mul', 0.5, '$p_wires'], drops: ['round', ['mul', 2, '$p_wires']], sag: ['mul', 0.35, '$p_wires'] },
    ],
  },
};
