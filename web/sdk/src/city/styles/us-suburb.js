// US suburb: detached houses on lawns with driveways, garages, porches, pitched shingle roofs and picket fences, trees, curving streets with big blocks; townhouses near the centre.
// Palettes: 3 plaster, 4 pastel, 7 white (siding), 6, 0. Shingles: gravel roofs (dark grey). Accent colours (COL): 5 white, 7 dark, 1 blue, 0 red, 2 green.
export default {
  id: 'us-suburb', name: 'US suburb', region: 'United States', era: '1950-2000',
  note: 'Detached houses with lawns, driveways, garages and porches on curving streets; picket fences and trees; townhouses close to the centre.',
  tags: ['american', 'usa', 'us', 'suburb', 'suburban', 'detached', 'lawn', 'driveway', 'garage', 'porch', 'picket', 'siding', 'cul-de-sac', 'house', 'low density', 'shingle'],
  layout: 'suburb',
  furniture: { treeEvery: 16, trees: { plane: 8, cypress: 1, none: 1 } },    // street furniture numbers for this style alone: tree spacing and the species mix of its street trees
  detail: { climate: 'temperate', age: 0.25, wealth: 0.6, wet: 0.25, window: { style: 'sash', cols: 2, rows: 2, surround: 0.06, lintel: 0, colour: 5 }, door: { style: 'panelled' }, shutter: { style: 'louvred' }, railing: { style: 'timber' }, ac: { style: 'wall' }, drainChance: 0.7 },      // what its frames, doors, shutters, railings, drainpipes and units are, and how weathered and well off it is
  schema: {
    garages: { type: 'number', default: 0.8, min: 0, max: 1, desc: 'share of houses with a garage door on the street' },
    fences: { type: 'number', default: 0.3, min: 0, max: 1, desc: 'share of lots with a picket fence' },
    porches: { type: 'number', default: 0.6, min: 0, max: 1, desc: 'share of houses with a porch' },
  },
  PRESETS: {
    Ranch: { params: { height: 0.6, garages: 1, porches: 0.2 }, patch: { classes: { low: { floors: [1, 1], lotW: 26 } } } },
    Colonial: { params: { height: 1.6, porches: 0.9, fences: 0.5 }, patch: { classes: { low: { floors: [2, 2], palette: [7, 3, 7, 4] } } } },
    Estate: { params: { lot: 1.5, green: 1.6, height: 1.3 } },
  },
  classes: {
    core: { strip: true, lots: { minFront: 5, minDepth: 5, minWidth: 12, minArea: 80 }, lotW: 6.6, lotD: 28, lotWVar: 0.2, mix: { 'us.townhouse': 1 }, floors: [2, 3], floorH: [2.9, 3.3], bayW: [2.5, 3.0], palette: [0, 5, 3, 0], ground: 'house', setF: [4, 6], setS: [0, 0], setR: [5, 8], roof: ['gable'], attrs: { depth: [10, 12] } },
    mid: { lotW: 17, lotD: 30, lotWVar: 0.3, lotDVar: 0.2, lots: { minFront: 9, minDepth: 12, minWidth: 14, minArea: 200, courtyardMin: 400 }, mix: { 'us.house': 6, 'us.townhouse': 1 }, floors: [1, 2], floorH: [2.8, 3.1], bayW: [2.6, 3.2], palette: [3, 4, 7, 3, 6, 0], ground: 'house', setF: [5, 8], setS: [2.5, 4.5], setR: [4, 8], roof: ['gable', 'hip'], attrs: { depth: [9, 12], garage: [0, 1], fenceP: [0, 1], porch: [0, 1], side: [0, 1] } },
    low: { lotW: 23, lotD: 36, lotWVar: 0.3, lotDVar: 0.2, lots: { minFront: 11, minDepth: 14, minWidth: 16, minArea: 260, courtyardMin: 500 }, mix: { 'us.house': 1 }, floors: [1, 2], floorH: [2.8, 3.1], bayW: [2.6, 3.2], palette: [3, 4, 7, 3, 6, 7], ground: 'house', setF: [7, 11], setS: [3.5, 6], setR: [6, 10], roof: ['gable', 'hip'], attrs: { depth: [9, 13], garage: [0, 1], fenceP: [0, 1], porch: [0, 1], side: [0, 1] } },
    rural: { lotW: 40, lotD: 52, lotWVar: 0.4, lots: { minFront: 14, minDepth: 18, minWidth: 20, minArea: 600, courtyardMin: 900 }, mix: { 'us.house': 1 }, floors: [1, 2], floorH: [2.8, 3.1], bayW: [2.6, 3.2], palette: [3, 7, 6, 0], ground: 'house', setF: [14, 24], setS: [8, 14], setR: [10, 16], roof: ['gable'], attrs: { depth: [10, 14], garage: [0, 1], fenceP: [0, 1], porch: [0, 1], side: [0, 1] } },
  },
  rules: {
    'us.house': [
      { op: 'yard', kind: 'lawn' },
      { op: 'inset', front: '$setF', side: '$setS', rear: '$setR' }, { op: 'depth', max: '$depth' },
      { op: 'extrude', floors: '$floors' }, { op: 'emit', as: 'mass' },
      { op: 'roof', type: ['pick', 2, 'gable', 'gable', 'hip'], ridge: ['pick', 4, 'front', 'side'], pitch: 0.55, maxRise: 3.6, overhang: 0.55, mat: 'gravel' },
      { op: 'stop', lod: 1 },
      { op: 'door', bay: 'mid', col: ['pick', 3, 7, 1, 0, 2, 5], y: 0.35 },
      { op: 'porch', w: 3.4, depth: 1.8, h: 2.6, raise: 0.4, colPal: 7, tile: 0, chance: '$p_porches' },
      { op: 'shutters', from: 0, to: -1, col: ['pick', 5, 7, 1, 2], chance: ['if', ['chance', 0.35, 8], 0.9, 0], w: 0.3 },
      { op: 'driveway', w: 3.2, len: ['add', '$setF', 1] },
      { op: 'chimney', at: [[-0.8, 0.3]], n: 1, w: 0.7, h: 0.9, pots: 0, pal: 0, chance: 0.6 },
      { op: 'fence', kind: 'picket', edges: 'rest', h: 1.0, chance: '$p_fences', gate: 0 },
      { op: 'fence', kind: 'picket', edges: 'front', h: 0.9, chance: ['mul', 0.5, '$p_fences'], gate: 2.4 },
      { op: 'trees', n: ['round', ['mul', 2.4, '$p_green']], species: ['plane', 'plane', 'pine', 'bush'], size: 1 },
    ],
    'us.townhouse': [
      { op: 'yard', kind: 'lawn' },
      { op: 'inset', front: '$setF', side: 0, rear: 0.5 }, { op: 'depth', max: '$depth' },
      { op: 'extrude', floors: '$floors' }, { op: 'emit', as: 'mass' },
      { op: 'cornice', h: 0.3, out: 0.3 },
      { op: 'roof', type: 'gable', ridge: 'front', pitch: 0.3, maxRise: 2, overhang: 0.3, mat: 'gravel' },
      { op: 'stop', lod: 1 },
      { op: 'door', bay: 0, col: ['pick', 3, 7, 1, 0, 2], y: 0.9 }, { op: 'steps', n: 5, rise: 0.8, run: 1.2, w: 1.3 },
      { op: 'balcony', from: 1, to: 1, mode: 'bay', everyBay: 2, depth: 0.8, fill: 0.5, chance: 0.5 },
      { op: 'trees', n: ['if', ['chance', ['mul', 0.5, '$p_green'], 6], 1, 0], species: ['plane'], size: 0.85 },
    ],
  },
};
