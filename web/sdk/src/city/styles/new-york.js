// New York: brownstone rows with high stoops and heavy cornices on a rotated grid, iron fire escapes, mid-rise walk-ups with wooden water tanks on the roof, and avenue towers that step back as they climb.
// Palettes: 5 dark brick (brownstone), 0 red brick, 6 sandstone, 1 concrete, 2 glass. Accent colours (COL): 7 dark.
export default {
  id: 'new-york', name: 'New York', region: 'United States', era: '1860-1960',
  note: 'Brownstone rows with stoops and cornices, fire escapes, wooden water tanks on the roofs, stepped towers on the avenues.',
  tags: ['new york', 'nyc', 'manhattan', 'brooklyn', 'brownstone', 'stoop', 'fire escape', 'water tank', 'cornice', 'brick', 'walk-up', 'tower', 'setback', 'skyscraper', 'american', 'usa'],
  layout: 'ny-grid',
  furniture: { treeEvery: 16, trees: { plane: 6, none: 4 } },    // street furniture numbers for this style alone: tree spacing and the species mix of its street trees
  detail: { climate: 'temperate', age: 0.5, wealth: 0.5, wet: 0.3, window: { style: 'sash', cols: 2, rows: 2, surround: 0.06, lintel: 1, colour: 7 }, door: { style: 'glazed' }, railing: { style: 'wrought' }, ac: { style: 'window' }, awning: { scallop: 1 }, drainChance: 0.4 },      // what its frames, doors, shutters, railings, drainpipes and units are, and how weathered and well off it is
  schema: {
    stoops: { type: 'number', default: 1, min: 0, max: 1, desc: 'share of brownstones with a high stoop' },
    fireEscapes: { type: 'number', default: 0.65, min: 0, max: 1, desc: 'share of walk-ups with an iron fire escape' },
    tanks: { type: 'number', default: 0.5, min: 0, max: 1, desc: 'share of roofs with a wooden water tank' },
  },
  PRESETS: {
    Brownstone: { params: { height: 0.9, stoops: 1, fireEscapes: 0.3 }, patch: { classes: { mid: { palette: [5, 5, 5, 6], floors: [4, 4] } } } },
    Tenement: { params: { height: 1.1, stoops: 0.3, fireEscapes: 1, tanks: 0.8 }, patch: { classes: { mid: { palette: [0, 0, 5, 0], floors: [5, 6], lotW: 7.5 } } } },
  },
  classes: {
    core: { lotW: 30, lotD: 40, lotWVar: 0.5, lotDVar: 0.3, lots: { minFront: 8, minDepth: 8, minWidth: 10, minArea: 150 }, mix: { tower: 4, 'ny.midrise': 3 }, floors: [16, 42], floorH: [3.6, 4.2], bayW: [3.0, 4.0], palette: [1, 2, 6, 0, 1, 2], podium: [2, 4], setF: [0.3, 1.2], setS: [0, 0.5], tier: [2.5, 4.5], crown: [1, 4], roof: ['parapet'], plaza: 'plaza' },
    mid: { strip: true, lotW: 6.0, lotD: 31, lotWVar: 0.18, lotDVar: 0.1, lots: { minFront: 4.8, minDepth: 4.8, minWidth: 12, minArea: 70 }, mix: { 'ny.brownstone': 7, 'ny.midrise': 2 }, floors: [4, 5], floorH: [3.4, 3.8], bayW: [2.5, 3.0], palette: [5, 5, 0, 5, 6, 0], ground: 'house', setF: [1.8, 2.6], setS: [0, 0], setR: [0.5, 1], roof: ['slab'], plaza: 'plaza', attrs: { depth: [15, 18], stoop: [0, 1], fire: [0, 1], tank: [0, 1] } },
    low: { strip: true, lotW: 6.6, lotD: 30, lotWVar: 0.2, lotDVar: 0.1, lots: { minFront: 5, minDepth: 5, minWidth: 12, minArea: 80 }, mix: { 'ny.brownstone': 4, 'ny.rowhouse': 4 }, floors: [3, 4], floorH: [3.2, 3.6], bayW: [2.5, 3.0], palette: [0, 5, 0, 6], ground: 'house', setF: [2.5, 3.5], setS: [0, 0], setR: [4, 6], roof: ['slab'], plaza: 'plaza', attrs: { depth: [14, 16], stoop: [0, 1], fire: [0, 1], tank: [0, 1] } },
  },
  rules: {
    'ny.brownstone': [
      { op: 'inset', front: '$setF', side: 0, rear: 0.3 }, { op: 'depth', max: '$depth' },
      { op: 'extrude', floors: '$floors' }, { op: 'emit', as: 'mass' },
      { op: 'band', at: 1, h: 0.3, out: 0.14, pal: 6 },
      { op: 'cornice', h: 0.75, out: 0.65, pal: 6 },
      { op: 'roof', type: 'slab', mat: 'gravel' }, { op: 'parapet', h: 0.35, t: 0.3 },
      { op: 'stop', lod: 1 },
      { op: 'door', bay: ['if', ['gt', '$stoop', 0.5], 0, 99], col: ['pick', 4, 7, 7, 0], y: ['if', ['gt', '$p_stoops', ['sub', 1, '$stoop']], 2.1, 0.15], w: 1.15, h: 2.3 },
      { op: 'steps', n: 11, rise: 2.0, run: 2.8, w: 1.7, pal: 6 },
      { op: 'bay', every: 3, phase: 1, from: 0, to: 0, w: 2.2, depth: 0.7, pal: 3, chance: 0.5 },
      { op: 'balcony', from: 1, to: -1, mode: 'run', span: 0.45, depth: 0.85, rail: 'iron', h: 0.85, slab: 5, chance: ['mul', 0.9, '$p_fireEscapes'], every: 1 },
      { op: 'fence', kind: 'rail', edges: 'front', h: 0.9, gate: 1.8 },
      { op: 'rooftop', kind: 'tank', tank: 'wood', n: ['if', ['gt', '$p_tanks', '$tank'], 1, 0], margin: 2 },
    ],
    'ny.rowhouse': [
      { op: 'yard', kind: 'paved' },
      { op: 'inset', front: '$setF', side: 0, rear: 0.3 }, { op: 'depth', max: '$depth' },
      { op: 'extrude', floors: '$floors' }, { op: 'emit', as: 'mass' },
      { op: 'cornice', h: 0.5, out: 0.45, pal: 6 },
      { op: 'roof', type: 'gable', ridge: 'front', pitch: 0.3, maxRise: 2.2, overhang: 0.25, mat: 'tile' },
      { op: 'stop', lod: 1 },
      { op: 'door', bay: 0, col: ['pick', 4, 7, 0, 1], y: 0.9 }, { op: 'steps', n: 5, rise: 0.9, run: 1.4, w: 1.4, pal: 6 },
      { op: 'bay', every: 2, phase: 1, from: 0, to: 1, w: 2.2, depth: 0.7, pal: 3, chance: 0.6 },
      { op: 'chimney', at: 'party', n: 2, w: 0.8, h: 1.0, pots: 2, pal: 0, chance: 0.7 },
      { op: 'fence', kind: 'rail', edges: 'front', h: 0.9, gate: 1.6 },
      { op: 'trees', n: ['if', ['chance', ['mul', 0.3, '$p_green'], 6], 1, 0], species: ['plane'], size: 0.8 },
    ],
    // a mid-rise: brick, tight to the street, fire escapes, a water tank
    'ny.midrise': [
      { op: 'inset', front: 0.4, side: ['rand', 0, 0.6, 2], rear: 1.5 }, { op: 'depth', max: 24 },
      { op: 'extrude', floors: ['if', ['gt', '$floors', 12], 9, '$floors'] }, { op: 'emit', as: 'mass' },
      { op: 'cornice', h: 0.6, out: 0.5, pal: 6 },
      { op: 'roof', type: 'slab', mat: 'gravel' }, { op: 'parapet', h: 0.6, t: 0.3 },
      { op: 'stop', lod: 1 },
      { op: 'balcony', from: 1, to: -1, mode: 'run', span: 0.35, depth: 0.85, rail: 'iron', h: 0.85, slab: 5, chance: '$p_fireEscapes' },
      { op: 'awnings', from: 0, to: 0, depth: 1.2, fill: 0.7, col: 'rand', chance: 0.5 },
      { op: 'rooftop', kind: 'tank', tank: 'wood', per: 200, max: 2, margin: 2 },
      { op: 'rooftop', kind: 'hvac', per: 120, max: 4, margin: 1.2 },
    ],
  },
};
