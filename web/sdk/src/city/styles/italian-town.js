// Italian town: a hill town or a Roman centre. Ochre, cream and rose plaster, terracotta roofs, green shutters, small balconies, arcades round the square, a campanile, narrow winding lanes, piazzas with a fountain. Palettes: 3 plaster, 6 sandstone, 4 pastel, 0 brick. Accent colours (COL): 2 green, 7 dark. On the old facade the plaster is the old town's range and green is a range from bottle to sage, one house in eight brown; no orange shutters or doors (they read as toys)
const SHUT = ['pick', 2, 2, 2, 2, 2, 7];
export default {
  id: 'italian-town', name: 'Italian town', region: 'Italy', era: 'medieval to baroque',
  note: 'Plaster houses with terracotta roofs and green shutters on winding lanes, arcades and a piazza with a fountain, a campanile above the roofs.',
  tags: ['italian', 'italy', 'rome', 'roman', 'tuscan', 'tuscany', 'umbrian', 'terracotta', 'plaster', 'ochre', 'shutters', 'piazza', 'arcade', 'hill', 'medieval', 'campanile', 'mediterranean', 'stucco'],
  layout: 'italian',
  furniture: { treeEvery: 40, carChance: 0.1, trees: { cypress: 4, olive: 3, plane: 2, none: 3 } },    // street furniture numbers for this style alone: tree spacing and the species mix of its street trees
  detail: { old: true, climate: 'hot', age: 0.45, wealth: 0.5, wet: 0.2, window: { style: 'casement', cols: 2, rows: 3, surround: 0.07, lintel: 0, colour: 5 }, door: { style: 'panelled', arch: 1 }, shutter: { style: 'louvred' }, railing: { style: 'wrought' }, drainChance: 0.4 },      // what its frames, doors, shutters, railings, drainpipes and units are, and how weathered and well off it is; old: the old town's facade (old-facade.js)
  schema: {
    shutters: { type: 'number', default: 0.85, min: 0, max: 1, desc: 'share of windows with shutters' },
    arcades: { type: 'number', default: 0.3, min: 0, max: 1, desc: 'share of town-centre houses with an arcade at street level' },
    balconies: { type: 'number', default: 0.35, min: 0, max: 1, desc: 'share of windows with a small balcony' },
  },
  PRESETS: {
    'Hill town': { params: { height: 0.8, arcades: 0.1 }, patch: { classes: { mid: { lotW: 8, floors: [2, 3] } } } },
    'Roman centre': { params: { height: 1.35, arcades: 0.5, balconies: 0.55, shutters: 0.6 }, patch: { classes: { mid: { palette: [6, 3, 6, 3, 3, 6], floors: [4, 5] } } } },
    Tuscan: { params: { height: 0.7, shutters: 1, green: 1.5, balconies: 0.15 }, patch: { classes: { mid: { palette: [6, 3, 6, 6], lotW: 11 } } } },
  },
  classes: {
    core: { lotW: 9.5, lotD: 17, lotWVar: 0.5, lotDVar: 0.35, lots: { minFront: 4.5, minDepth: 4.8, minWidth: 8, minArea: 50 }, mix: { 'it.portico': 3, 'it.house': 4, 'it.tower': 0.35 }, floors: [3, 5], floorH: [3.2, 3.8], bayW: [2.6, 3.2], palette: [3, 6, 3, 0, 3, 6, 4], setF: [0, 0.2], setS: [0, 0.15], setR: [0.5, 2], roof: ['gable', 'hip'], tone: { roof: 'coppi' }, plaza: 'it.piazza', attrs: { depth: [9, 13], arc: [0, 1] } },
    mid: { lotW: 8.5, lotD: 15, lotWVar: 0.55, lotDVar: 0.4, lots: { minFront: 4.2, minDepth: 4.5, minWidth: 7, minArea: 40 }, mix: { 'it.house': 8, 'it.portico': 1.4, 'it.tower': 0.3 }, floors: [2, 4], floorH: [3.0, 3.5], bayW: [2.6, 3.2], palette: [3, 6, 3, 0, 3, 6, 4], setF: [0, 0.2], setS: [0, 0.15], setR: [0.5, 2], roof: ['gable', 'hip'], tone: { roof: 'coppi' }, plaza: 'it.piazza', attrs: { depth: [8, 12], arc: [0, 1] } },
    low: { lotW: 14, lotD: 22, lotWVar: 0.6, lotDVar: 0.4, lots: { minFront: 5, minDepth: 5.5, minWidth: 9, minArea: 70 }, mix: { 'it.house': 6, 'it.villa': 1.6 }, floors: [1, 3], floorH: [3.0, 3.4], bayW: [2.6, 3.3], palette: [3, 6, 3, 6, 4], setF: [0.5, 3], setS: [0.5, 2.5], setR: [3, 6], roof: ['gable', 'hip'], tone: { roof: 'coppi' }, plaza: 'it.piazza', attrs: { depth: [8, 11], arc: [0, 1] } },
  },
  rules: {
    // a town house on the lane: attached, shutters, a deep eave, a few balconies
    'it.house': [
      { op: 'inset', front: '$setF', side: '$setS', rear: '$setR' }, { op: 'depth', max: '$depth' },
      { op: 'extrude', floors: '$floors' }, { op: 'emit', as: 'mass' },
      { op: 'roof', type: ['pick', 3, 'gable', 'gable', 'hip'], ridge: ['pick', 5, 'front', 'front', 'side'], pitch: 0.4, maxRise: 3, overhang: 0.45, mat: 'tile' },
      { op: 'stop', lod: 1 },
      { op: 'shutters', from: 0, to: -1, col: SHUT, chance: '$p_shutters', skipGround: 0 },
      { op: 'door', bay: ['if', ['gt', '$arc', 0.5], 0, 99], col: ['pick', 4, 7, 7, 2, 2], y: 0.15 },
      { op: 'balcony', from: 1, to: -1, mode: 'juliet', everyBay: 2, fill: 0.55, chance: '$p_balconies', rail: 'iron' },
      { op: 'balcony', from: 1, to: 1, mode: 'bay', everyBay: 3, fill: 0.5, depth: 0.8, chance: ['mul', 0.5, '$p_balconies'], rail: 'iron' },
      { op: 'chimney', at: [[0.62, 0.38], [0.15, -0.42]], n: 2, w: 0.62, h: 0.75, kind: 'tuscan', pal: 0, chance: 0.55 },     // Tuscan chimneys: brick stacks with a tiled cap on four piers, toward one end of the ridge
      { op: 'walllamps', every: 17 }, { op: 'pots', chance: 0.28, door: 0.45 }, { op: 'plates', chance: 0.25 }, { op: 'signs', from: 0, to: 0, chance: 0.12, mode: 'blade', at: 2.1, cols: [0, 2, 7] },     // lanterns on iron brackets, geraniums, blue plates, a shop's blade sign
      { op: 'altana', chance: 0.2, open: 0.45 }, { op: 'bellgable', chance: 0.35, every: 44 },     // the bell gable: one candidate spot per 44 m square of town, drawn at 0.35 (rare, never on neighbours) { op: 'dovecote', chance: 0.09 }, { op: 'skylights', chance: 0.3 },                                                           // a roof loggia or a dovecote tower at the other end, now and then
      { op: 'trees', n: ['if', ['chance', ['mul', 0.25, '$p_green'], 6], 1, 0], species: ['olive', 'bush'], size: 0.9 },
    ],
    // a house with an arcade (a portico) at street level, the upper floors carried over it
    'it.portico': [
      { op: 'inset', front: '$setF', side: '$setS', rear: '$setR' }, { op: 'depth', max: '$depth' },
      { op: 'save', name: 'foot' },
      { op: 'inset', front: 2.8, side: 0, rear: 0 }, { op: 'extrude', floors: 1 }, { op: 'emit', as: 'mass' },
      { op: 'piers', w: 0.72, spacing: ['mul', '$bayW', 1.25], edges: 'front', off: 2.8, round: 0, arch: 1, pal: 6 },        // a stone arcade: round arches on square piers out to the corners (they were bare posts and a beam)
      { op: 'restore', name: 'foot' }, { op: 'soffit' },
      { op: 'extrude', floors: ['max', 1, ['sub', '$floors', 1]] }, { op: 'emit', as: 'mass' },
      { op: 'cornice', h: 0.35, out: 0.35, pal: 6 },
      { op: 'roof', type: 'hip', pitch: 0.35, maxRise: 2.6, overhang: 0.6, mat: 'tile' },
      { op: 'stop', lod: 1 },
      { op: 'shutters', from: 0, to: -1, col: SHUT, chance: '$p_shutters' },
      { op: 'balcony', from: 0, to: 0, mode: 'bay', everyBay: 2, fill: 0.55, depth: 0.9, chance: '$p_balconies', rail: 'iron' },
      { op: 'pots', chance: 0.22, from: 0, door: 0 },      // geraniums on the sills over the arcade
    ],
    // a campanile (city/landmarks.js): a square shaft of stone or brick, tiers of round-arched lights, and by the lot a brick spire with pinnacles, a low tiled pyramid or battlements
    'it.tower': [
      { op: 'inset', front: 1.2, side: 1.2, rear: 1.2 },
      { op: 'campanile', floors: ['add', '$floors', 3], pal: ['pick', 9, 6, 0, 0, 6], top: ['pick', 7, 'spire', 'low', 'low', 'crenels'], belfry: ['pick', 8, 1, 2, 2, 3], lights: ['pick', 10, 1, 2, 2, 3], arches: 'round', clock: ['pick', 11, 0, 0, 1] },
    ],
    // a detached villa with a hip roof and a garden of olives and cypresses
    'it.villa': [
      { op: 'inset', front: '$setF', side: '$setS', rear: '$setR' }, { op: 'depth', max: 12 },
      { op: 'extrude', floors: '$floors' }, { op: 'emit', as: 'mass' },
      { op: 'cornice', h: 0.3, out: 0.3, pal: 6 },
      { op: 'roof', type: 'hip', pitch: 0.4, maxRise: 3, overhang: 0.7, mat: 'tile' },
      { op: 'stop', lod: 1 },
      { op: 'shutters', from: 0, to: -1, col: SHUT, chance: 0.95 },
      { op: 'door', bay: 'mid', col: 7, y: 0.5 }, { op: 'steps', n: 3, rise: 0.5, run: 1.0, w: 1.6 },
      { op: 'fence', kind: 'wall', edges: 'front', h: 1.2, w: 0.25, pal: 6, gate: 2.2 },
      { op: 'trees', n: ['round', ['mul', 3, '$p_green']], species: ['cypress', 'olive', 'olive', 'plane'], size: 1 },
    ],
    // the piazza: paved, a fountain in the middle, plane trees
    'it.piazza': [
      { op: 'stop', lod: 1 }, { op: 'fountain', pal: 6, r: 3.4 }, { op: 'trees', n: 4, species: ['plane', 'olive'], size: 1.05 },
    ],
  },
};
