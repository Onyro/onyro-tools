// Scandinavian wooden town: one and two storey houses of painted timber (falu red, ochre, white), steep roofs, white corner boards and window frames, picket fences, pines and birches, space between the houses.
// Palettes: 0 (falu red), 4 pastel, 3 ochre, 7 white. Roofs: dark tiles / tin. Accent colours (COL): 5 white, 7 dark.
export default {
  id: 'nordic-wood', name: 'Scandinavian wood', region: 'Sweden, Norway, Finland', era: '1850-1950',
  note: 'Painted timber houses in falu red, ochre and white with steep roofs, picket fences and pines, a barn where the town thins out.',
  tags: ['scandinavian', 'nordic', 'sweden', 'swedish', 'norway', 'finland', 'wooden', 'wood', 'timber', 'red', 'falu', 'steep', 'pine', 'picket', 'cottage', 'barn', 'painted'],
  layout: 'nordic',
  furniture: { treeEvery: 22, trees: { cypress: 5, plane: 3, none: 2 } },    // street furniture numbers for this style alone: tree spacing and the species mix of its street trees
  detail: { climate: 'cold', age: 0.3, wealth: 0.55, wet: 0.4, window: { style: 'casement', cols: 2, rows: 2, surround: 0.07, lintel: 0, colour: 5 }, door: { style: 'plank' }, shutter: { style: 'plank' }, railing: { style: 'timber' }, drainChance: 0.8 },      // what its frames, doors, shutters, railings, drainpipes and units are, and how weathered and well off it is
  schema: {
    red: { type: 'number', default: 0.55, min: 0, max: 1, desc: 'share of falu-red houses (the rest are ochre, yellow, white)' },
    steep: { type: 'number', default: 0.85, min: 0.4, max: 1.3, desc: 'roof pitch' },
    pines: { type: 'number', default: 1, min: 0, max: 2.5, desc: 'pines and birches, relative' },
  },
  PRESETS: {
    Falu: { params: { red: 1 } },
    Harbour: { params: { red: 0.2, steep: 0.7, height: 1.3 }, patch: { classes: { mid: { floors: [2, 3], lotW: 13, setS: [0.2, 0.8] } } } },
  },
  classes: {
    mid: { lotW: 17, lotD: 28, lotWVar: 0.35, lotDVar: 0.25, lots: { minFront: 9, minDepth: 10, minWidth: 13, minArea: 150, courtyardMin: 300 }, mix: { 'no.house': 8, 'no.barn': 0.6 }, floors: [1, 2], floorH: [2.7, 3.0], bayW: [2.2, 2.7], palette: [0, 4, 3, 7, 0], ground: 'house', setF: [4, 7], setS: [2.5, 5], setR: [4, 7], roof: ['gable'], tone: { roof: 'slate' }, attrs: { depth: [7, 9], redp: [0, 1] } },
    low: { lotW: 22, lotD: 34, lotWVar: 0.4, lotDVar: 0.25, lots: { minFront: 11, minDepth: 12, minWidth: 14, minArea: 220, courtyardMin: 400 }, mix: { 'no.house': 7, 'no.barn': 1.4 }, floors: [1, 2], floorH: [2.7, 3.0], bayW: [2.2, 2.7], palette: [0, 4, 3, 7, 0], ground: 'house', setF: [6, 10], setS: [4, 8], setR: [6, 10], roof: ['gable'], tone: { roof: 'slate' }, attrs: { depth: [7, 9], redp: [0, 1] } },
    rural: { lotW: 34, lotD: 46, lotWVar: 0.5, lots: { minFront: 14, minDepth: 16, minWidth: 18, minArea: 400, courtyardMin: 700 }, mix: { 'no.house': 4, 'no.barn': 2 }, floors: [1, 2], floorH: [2.7, 3.0], bayW: [2.2, 2.7], palette: [0, 3, 0, 7], ground: 'house', setF: [10, 18], setS: [6, 12], setR: [8, 14], roof: ['gable'], tone: { roof: 'slate' }, attrs: { depth: [8, 10], redp: [0, 1] } },
    core: { strip: true, lots: { minFront: 6, minDepth: 6, minWidth: 12, minArea: 90 }, lotW: 9, lotD: 26, lotWVar: 0.3, mix: { 'no.house': 1 }, floors: [2, 3], floorH: [2.8, 3.1], bayW: [2.3, 2.8], palette: [0, 4, 3, 7], ground: 'house', setF: [1, 2.5], setS: [0, 0.4], setR: [4, 7], roof: ['gable'], tone: { roof: 'slate' }, attrs: { depth: [9, 11], redp: [0, 1] } },
  },
  rules: {
    'no.house': [
      { op: 'yard', kind: 'lawn' },
      { op: 'inset', front: '$setF', side: '$setS', rear: '$setR' }, { op: 'depth', max: '$depth' },
      { op: 'extrude', floors: '$floors' }, { op: 'emit', as: 'mass', palette: ['if', ['gt', '$p_red', '$redp'], 0, ['pick', 7, 4, 3, 7, 4]] },
      { op: 'band', at: 0, h: 0.12, out: 0.05, pal: 7 },
      { op: 'roof', type: 'gable', ridge: ['pick', 3, 'long', 'long', 'front'], pitch: '$p_steep', maxRise: 5, overhang: 0.55, mat: 'tile' },
      { op: 'stop', lod: 1 },
      { op: 'door', bay: 'mid', col: ['pick', 4, 5, 7, 5], y: 0.35 }, { op: 'steps', n: 3, rise: 0.4, run: 1.0, w: 1.3, pal: 7 },
      { op: 'shutters', from: 0, to: -1, col: 5, chance: 0.5, w: 0.2 },
      { op: 'porch', w: 2.6, depth: 1.4, h: 2.5, raise: 0.4, colPal: 7, tile: 0, chance: 0.4 },
      { op: 'chimney', at: [[0.0, 0.1]], n: 1, w: 0.6, h: 1.0, pots: 0, pal: 0, chance: 0.8 },
      { op: 'fence', kind: 'picket', edges: 'all', h: 0.95, chance: 0.5, gate: 0 },
      { op: 'trees', n: ['round', ['mul', 3, '$p_pines']], species: ['pine', 'pine', 'plane', 'bush'], size: 1.05 },
    ],
    // a red barn
    'no.barn': [
      { op: 'inset', front: '$setF', side: '$setS', rear: 1 }, { op: 'depth', max: 14 },
      { op: 'extrude', floors: 2 }, { op: 'emit', as: 'mass', palette: 0, plain: 1 },
      { op: 'roof', type: 'gable', ridge: 'long', pitch: 0.55, maxRise: 4.4, overhang: 0.4, mat: 'gravel', gablePal: 0 },
      { op: 'stop', lod: 1 },
      { op: 'door', bay: 'mid', w: 3, h: 3.4, col: 5, y: 0 },
      { op: 'windows', edges: 'front', from: 1, to: 1, w: 0.7, h: 0.9, sill: 0.8, chance: 0.5, col: 5 },
      { op: 'trees', n: ['round', ['mul', 2, '$p_pines']], species: ['pine', 'plane'], size: 1 },
    ],
  },
};
