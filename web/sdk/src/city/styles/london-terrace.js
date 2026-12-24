// London terrace: brick rows with raised ground floors, bay windows, front steps and railings, slate roofs with party-wall chimney stacks and pots. Detached villas on the outskirts.
// Palettes: 0 brick, 5 dark brick (London stock), 6 sandstone / stucco 3 (Regency). Colour accents (COL): 0 red, 1 blue, 2 green, 3 yellow, 4 purple, 5 white, 6 orange, 7 dark.
export default {
  id: 'london-terrace', name: 'London terrace', region: 'United Kingdom', era: '1790-1910',
  note: 'Brick and stucco terraces with bay windows, steps, railings and chimney stacks; villas with hedges further out.',
  tags: ['london', 'uk', 'england', 'britain', 'brick', 'terrace', 'terraced', 'bay', 'chimney', 'victorian', 'georgian', 'sash', 'slate', 'railings'],
  layout: 'london',
  furniture: { treeEvery: 20, trees: { plane: 8, none: 2 } },    // street furniture numbers for this style alone: tree spacing and the species mix of its street trees
  detail: { climate: 'wet', age: 0.4, wealth: 0.65, wet: 0.5, window: { style: 'sash', cols: 3, rows: 4, surround: 0.06, sill: 0.1, lintel: 1, colour: 5 }, door: { style: 'panelled', fanlight: 0.35, step: 0.12 }, railing: { style: 'wrought' }, drainChance: 0.85 },      // what its frames, doors, shutters, railings, drainpipes and units are, and how weathered and well off it is
  schema: {
    storeys: { type: 'integer', default: 4, min: 2, max: 6, desc: 'storeys of a terrace house, with the raised ground floor' },
    bay: { type: 'number', default: 0.75, min: 0, max: 1, desc: 'share of houses with a bay window' },
    chimneys: { type: 'number', default: 1, min: 0, max: 2, desc: 'chimney stacks and pots, relative' },
    railings: { type: 'number', default: 0.85, min: 0, max: 1, desc: 'share of front gardens with iron railings' },
    stucco: { type: 'number', default: 0.0, min: 0, max: 1, desc: 'share of white stucco houses instead of brick' },
  },
  PRESETS: {
    Georgian: { params: { storeys: 4, bay: 0.1, stucco: 0.35 }, patch: { classes: { mid: { palette: [6, 3, 6, 0], bayW: [2.6, 3.2] } } } },
    Victorian: { params: { storeys: 3, bay: 0.95, chimneys: 1.4 } },
    Stucco: { params: { storeys: 5, bay: 0.5, stucco: 0.9 }, patch: { classes: { mid: { palette: [3, 7, 3, 3] } } } },
  },
  classes: {
    mid: { strip: true, lots: { minFront: 4.8, minDepth: 4.8, minWidth: 12, minArea: 70 }, lotW: 5.8, lotD: 31, lotWVar: 0.2, lotDVar: 0.1, mix: { 'london.terrace': 8, 'london.villa': 1 }, floors: [3, 4], floorH: [3.1, 3.6], bayW: [2.4, 2.9], palette: [0, 5, 0, 0, 5, 6], ground: 'house', setF: [2.8, 4.2], setS: [0, 0], setR: [8, 11], roof: ['gable'], tone: { roof: 'slate' }, attrs: { door: [0, 1], depth: [10, 13] } },
    core: { strip: true, lots: { minFront: 4.8, minDepth: 4.8, minWidth: 12, minArea: 70 }, lotW: 6.2, lotD: 32, lotWVar: 0.2, lotDVar: 0.1, mix: { 'london.terrace': 6, 'london.mansion': 2 }, floors: [4, 5], floorH: [3.3, 3.8], bayW: [2.5, 3.0], palette: [3, 6, 0, 3], ground: 'house', setF: [2.4, 3.4], setS: [0, 0], setR: [8, 11], roof: ['gable'], tone: { roof: 'slate' }, attrs: { door: [0, 1], depth: [10, 13] } },
    low: { lots: { minFront: 8, minDepth: 9, minWidth: 12, minArea: 120 }, lotW: 11, lotD: 34, lotWVar: 0.3, lotDVar: 0.15, mix: { 'london.villa': 1 }, floors: [2, 3], floorH: [2.9, 3.3], bayW: [2.5, 3.0], palette: [0, 5, 0, 6], ground: 'house', setF: [5, 8], setS: [2.2, 3.4], setR: [9, 12], roof: ['gable', 'hip'], tone: { roof: 'slate' }, attrs: { door: [0, 1], depth: [10, 13] } },
    rural: { lotW: 20, lotD: 42, mix: { 'london.villa': 1 }, floors: [2, 2], floorH: [2.9, 3.3], bayW: [2.6, 3.1], palette: [0, 6], ground: 'house', setF: [8, 14], setS: [4, 8], setR: [12, 18], roof: ['gable', 'hip'], tone: { roof: 'slate' }, attrs: { door: [0, 1], depth: [10, 13] } },
  },
  rules: {
    // an attached house: no side gaps, a front garden, a back garden; ridge parallel to the street, stacks on the party walls
    'london.terrace': [
      { op: 'yard', kind: 'lawn' },
      { op: 'inset', front: '$setF', side: 0, rear: 0.3 }, { op: 'depth', max: '$depth' },
      { op: 'extrude', floors: '$floors' }, { op: 'emit', as: 'mass', palette: ['if', ['chance', '$p_stucco', 9], 3, '$palette'] },
      { op: 'cornice', h: 0.4, out: 0.32 },
      { op: 'roof', type: 'gable', ridge: 'front', pitch: 0.34, maxRise: 3.4, overhang: 0.12, mat: 'tile' },
      { op: 'stop', lod: 1 },
      { op: 'door', bay: ['if', ['gt', '$door', 0.5], 0, 99], col: ['pick', 4, 7, 1, 2, 0, 7], y: 0.9 },
      { op: 'steps', n: 5, rise: 0.9, run: 1.3, w: 1.5, pal: 6 },
      { op: 'bay', every: 2, phase: 1, from: 0, to: 1, w: 2.3, depth: 0.75, pal: 7, chance: '$p_bay' },
      { op: 'chimney', at: 'party', n: 2, w: 0.75, h: 1.0, pots: 3, pal: 0, cap: 6, potPal: 6, chance: ['mul', 0.85, '$p_chimneys'] },
      { op: 'fence', kind: 'rail', edges: 'front', h: 1.0, gate: 1.4, chance: '$p_railings' },
    ],
    // a detached villa on a wider plot with hedges and a tree
    'london.villa': [
      { op: 'yard', kind: 'lawn' },
      { op: 'inset', front: '$setF', side: '$setS', rear: 1 }, { op: 'depth', max: '$depth' },
      { op: 'extrude', floors: '$floors' }, { op: 'emit', as: 'mass' },
      { op: 'cornice', h: 0.3, out: 0.25 },
      { op: 'roof', type: ['pick', 3, 'hip', 'gable', 'hip'], ridge: 'long', pitch: 0.55, maxRise: 4.2, overhang: 0.4, mat: 'tile' },
      { op: 'stop', lod: 1 },
      { op: 'door', bay: 'mid', col: ['pick', 4, 7, 1, 2], y: 0.5 }, { op: 'steps', n: 3, rise: 0.5, run: 1.0, w: 1.4 },
      { op: 'bay', every: 2, phase: 0, from: 0, to: 0, w: 2.4, depth: 0.8, pal: 7, chance: 0.8 },
      { op: 'chimney', at: [[-0.7, 0], [0.7, 0]], n: 2, w: 0.8, h: 1.1, pots: 2, pal: 0, cap: 6, potPal: 6 },
      { op: 'fence', kind: 'hedge', edges: 'front', h: 1.2, chance: ['mul', 0.8, '$p_green'], gate: 3 },
      { op: 'trees', n: ['round', ['mul', 2, '$p_green']], species: ['plane', 'plane', 'bush'], size: 1.0 },
    ],
    // a grander stuccoed house, taller, with a balcony across the first floor
    'london.mansion': [
      { op: 'yard', kind: 'paved' },
      { op: 'inset', front: '$setF', side: 0, rear: 0.3 }, { op: 'depth', max: 14 },
      { op: 'extrude', floors: '$floors' }, { op: 'emit', as: 'mass', palette: 3 },
      { op: 'band', at: 1, h: 0.3, out: 0.15, pal: 7 }, { op: 'cornice', h: 0.5, out: 0.4, pal: 7 },
      { op: 'roof', type: 'mansard', h1: 2.5, run: 1.3, top: 0.5, overhang: 0.2 },
      { op: 'stop', lod: 1 },
      { op: 'balcony', from: 1, to: 1, mode: 'run', span: 0.9, depth: 0.9, rail: 'iron' },
      { op: 'door', bay: 'mid', col: 7, y: 0.9 }, { op: 'steps', n: 6, rise: 1.0, run: 1.6, w: 2.0, pal: 7 },
      { op: 'dormers', n: 2, w: 1.1, h: 1.4 }, { op: 'chimney', at: 'party', n: 2, w: 0.8, h: 1.0, pots: 4, pal: 0 },
      { op: 'fence', kind: 'rail', edges: 'front', h: 1.1, gate: 2 },
    ],
  },
};
