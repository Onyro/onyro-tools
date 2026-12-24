// Dutch canal houses: tall, narrow brick fronts (5 to 6 m) shoulder to shoulder, big windows, a stepped, bell or neck gable facing the street, a hoist beam, a stoop. Long thin blocks.
// (Canals themselves wait for the river recipes: the streets are ordinary here.) Palettes: 0 brick, 5 dark brick, 6 sandstone. Accent colours (COL): 7 dark, 2 green, 0 red.
export default {
  id: 'dutch-canal', name: 'Dutch canal houses', region: 'Netherlands', era: '1600-1900',
  note: 'Narrow brick houses with stepped and bell gables facing the street, tall windows and a hoist beam under the gable.',
  tags: ['dutch', 'netherlands', 'amsterdam', 'holland', 'canal', 'gable', 'stepped', 'brick', 'narrow', 'tall', 'hoist', 'gabled', 'terrace'],
  layout: 'dutch',
  furniture: { treeEvery: 14, carChance: 0.12, trees: { plane: 7, none: 3 } },    // street furniture numbers for this style alone: tree spacing and the species mix of its street trees
  detail: { climate: 'wet', age: 0.35, wealth: 0.6, wet: 0.6, window: { style: 'sash', cols: 2, rows: 3, surround: 0.1, lintel: 1, colour: 5 }, door: { style: 'panelled', fanlight: 0.35 }, shutter: { style: 'louvred' }, railing: { style: 'wrought' }, drainChance: 0.7 },      // what its frames, doors, shutters, railings, drainpipes and units are, and how weathered and well off it is
  schema: {
    gable: { type: 'number', default: 0.8, min: 0, max: 1, desc: 'share of houses with a stepped gable (the rest have a plain cornice and a pitched roof)' },
    steps: { type: 'integer', default: 3, min: 1, max: 6, desc: 'steps of a stepped gable' },
  },
  PRESETS: {
    Amsterdam: { params: { gable: 0.9, steps: 4 } },
    Harbour: { params: { height: 0.7, gable: 0.5, steps: 2 }, patch: { classes: { mid: { palette: [0, 5, 6, 0], floors: [2, 4] } } } },
  },
  classes: {
    core: { strip: true, lots: { minFront: 4.2, minDepth: 4.2, minWidth: 12, minArea: 60 }, lotW: 5.5, lotD: 32, lotWVar: 0.25, lotDVar: 0.1, mix: { 'nl.house': 1 }, floors: [4, 5], floorH: [3.2, 3.7], bayW: [2.3, 2.7], palette: [0, 5, 0, 0, 5, 6], ground: 'house', setF: [0.3, 0.9], setS: [0, 0], setR: [2, 4], roof: ['gable'], tone: { roof: 'slate' }, attrs: { depth: [12, 16], hoist: [0, 1] } },
    mid: { strip: true, lots: { minFront: 4.2, minDepth: 4.2, minWidth: 12, minArea: 60 }, lotW: 5.8, lotD: 31, lotWVar: 0.3, lotDVar: 0.1, mix: { 'nl.house': 1 }, floors: [3, 4], floorH: [3.0, 3.5], bayW: [2.3, 2.8], palette: [0, 5, 0, 0, 5, 6], ground: 'house', setF: [0.5, 1.2], setS: [0, 0], setR: [3, 6], roof: ['gable'], tone: { roof: 'slate' }, attrs: { depth: [11, 14], hoist: [0, 1] } },
    low: { strip: true, lots: { minFront: 5, minDepth: 5, minWidth: 12, minArea: 80 }, lotW: 6.8, lotD: 30, lotWVar: 0.3, lotDVar: 0.1, mix: { 'nl.house': 1 }, floors: [2, 3], floorH: [2.9, 3.3], bayW: [2.4, 2.9], palette: [0, 5, 0, 6], ground: 'house', setF: [2, 4], setS: [0, 0], setR: [6, 9], roof: ['gable'], tone: { roof: 'slate' }, attrs: { depth: [10, 12], hoist: [0, 1] } },
  },
  rules: {
    'nl.house': [
      { op: 'yard', kind: 'paved' },
      { op: 'inset', front: '$setF', side: 0, rear: 0.3 }, { op: 'depth', max: '$depth' },
      { op: 'extrude', floors: '$floors' }, { op: 'emit', as: 'mass' },
      { op: 'band', at: 1, h: 0.22, out: 0.1, pal: 6 },
      { op: 'switch', on: ['if', ['chance', '$p_gable', 11], 1, 0], cases: {
        1: [{ op: 'roof', type: 'stepped', ridge: 'side', pitch: 0.95, maxRise: 5.4, overhang: 0.1, steps: '$p_steps', mat: 'tile', gablePal: '$palette' }],
        0: [{ op: 'cornice', h: 0.4, out: 0.3, pal: 6 }, { op: 'roof', type: 'gable', ridge: 'front', pitch: 0.4, maxRise: 3, overhang: 0.15, mat: 'tile' }],
      } },
      { op: 'stop', lod: 1 },
      { op: 'door', bay: ['if', ['gt', '$hoist', 0.5], 0, 99], col: ['pick', 4, 7, 2, 0, 7], y: 1.1 }, { op: 'steps', n: 5, rise: 1.0, run: 1.5, w: 1.5, pal: 6 },
      { op: 'shutters', from: 0, to: 0, col: ['pick', 6, 2, 7, 0], chance: 0.3 },
      { op: 'fence', kind: 'rail', edges: 'front', h: 0.85, chance: 0.55, gate: 1.4 },
      { op: 'trees', n: ['if', ['chance', ['mul', 0.15, '$p_green'], 6], 1, 0], species: ['plane'], size: 0.8 },
    ],
  },
};
