// English village: stone and brick cottages with tiled gables and chimneys on big plots, hedges, lawns, a green, a church with a tower and a spire, a farm, fields where the village ends.
// Palettes: 6 sandstone (Cotswold), 0 brick, 3 plaster (whitewash). Accent colours (COL): 7 dark, 1 blue, 2 green, 0 red.
export default {
  id: 'english-village', name: 'English village', region: 'United Kingdom', era: '1600-1900',
  note: 'Stone and brick cottages with chimneys and hedges on big plots, a church with a spire, a farm, fields at the edge.',
  tags: ['english', 'england', 'british', 'uk', 'village', 'countryside', 'country', 'cottage', 'farmhouse', 'farm', 'rural', 'stone', 'cotswold', 'thatch', 'hedge', 'church', 'spire', 'field', 'green', 'gable', 'chimney', 'barn', 'field barn', 'dales', 'yorkshire', 'laithe', 'drystone'],
  layout: 'village',
  furniture: { treeEvery: 24, lampEvery: 70, carChance: 0.06, trees: { plane: 6, cypress: 1, none: 3 } },    // street furniture numbers for this style alone: tree spacing and the species mix of its street trees
  detail: { climate: 'wet', age: 0.55, wealth: 0.55, wet: 0.5, window: { style: 'casement', cols: 2, rows: 3, surround: 0.06, lintel: 0, colour: 5 }, door: { style: 'plank' }, shutter: { style: 'plank' }, railing: { style: 'timber' }, drainChance: 0.85 },      // what its frames, doors, shutters, railings, drainpipes and units are, and how weathered and well off it is
  schema: {
    hedges: { type: 'number', default: 0.7, min: 0, max: 1, desc: 'share of plots with a hedge on the lane' },
    churches: { type: 'number', default: 1, min: 0, max: 3, desc: 'churches with a tower and spire, relative' },
    farms: { type: 'number', default: 1, min: 0, max: 3, desc: 'farmhouses and barns at the edge, relative' },
  },
  PRESETS: {
    Cotswold: { params: { height: 1.1 }, patch: { classes: { mid: { palette: [6, 6, 3, 6] }, low: { palette: [6, 6, 3, 6] } } } },
    Brick: { params: { hedges: 0.9 }, patch: { classes: { mid: { palette: [0, 0, 3, 0] }, low: { palette: [0, 0, 3, 0] } } } },
  },
  classes: {
    mid: { lotW: 15, lotD: 28, lotWVar: 0.5, lotDVar: 0.3, lots: { minFront: 8, minDepth: 9, minWidth: 12, minArea: 130, courtyardMin: 300 }, mix: { 'vl.cottage': 8, 'vl.church': 0.18 }, floors: [1, 2], floorH: [2.6, 3.0], bayW: [2.2, 2.7], palette: [6, 6, 0, 3, 6], ground: 'house', setF: [2, 6], setS: [1, 4], setR: [5, 10], roof: ['gable'], attrs: { depth: [6.5, 8.5] } },
    low: { lotW: 20, lotD: 34, lotWVar: 0.5, lotDVar: 0.3, lots: { minFront: 10, minDepth: 12, minWidth: 14, minArea: 220, courtyardMin: 400 }, mix: { 'vl.cottage': 7, 'vl.farm': 1.2, 'vl.barn': 0.5, 'vl.church': 0.08 }, floors: [1, 2], floorH: [2.6, 3.0], bayW: [2.2, 2.7], palette: [6, 6, 0, 3, 6], ground: 'house', setF: [3, 9], setS: [2, 6], setR: [6, 12], roof: ['gable'], attrs: { depth: [6.5, 8.5] } },
    rural: { lotW: 36, lotD: 50, lotWVar: 0.5, lotDVar: 0.4, lots: { minFront: 14, minDepth: 16, minWidth: 20, minArea: 500, courtyardMin: 900 }, mix: { 'vl.farm': 5, 'vl.barn': 4, 'vl.cottage': 3 }, floors: [1, 2], floorH: [2.6, 3.0], bayW: [2.2, 2.7], palette: [6, 0, 6, 3], ground: 'house', setF: [8, 18], setS: [5, 12], setR: [8, 16], roof: ['gable'], attrs: { depth: [7, 9] } },
    core: { strip: true, lots: { minFront: 5, minDepth: 5, minWidth: 10, minArea: 60 }, lotW: 7, lotD: 24, lotWVar: 0.3, mix: { 'vl.cottage': 1 }, floors: [2, 3], floorH: [2.8, 3.2], bayW: [2.3, 2.8], palette: [6, 0, 3, 6], ground: 'house', setF: [0.5, 2.5], setS: [0, 0], setR: [4, 8], roof: ['gable'], attrs: { depth: [8, 10] } },
  },
  rules: {
    'vl.cottage': [
      { op: 'yard', kind: 'lawn' },
      { op: 'inset', front: '$setF', side: '$setS', rear: '$setR' }, { op: 'depth', max: '$depth' },
      { op: 'extrude', floors: '$floors' }, { op: 'emit', as: 'mass' },
      { op: 'roof', type: 'gable', ridge: ['pick', 3, 'front', 'long', 'front'], pitch: 0.78, maxRise: 4.2, overhang: 0.35, mat: 'tile' },
      { op: 'stop', lod: 1 },
      { op: 'door', bay: 'mid', col: ['pick', 4, 7, 1, 2, 0, 7], y: 0.15 },
      { op: 'shutters', from: 0, to: -1, col: ['pick', 5, 7, 5], chance: 0.35, w: 0.25 },
      { op: 'porch', w: 2.0, depth: 1.2, h: 2.4, raise: 0.2, colPal: 7, tile: 1, chance: 0.4 },
      { op: 'chimney', at: [[-0.8, 0], [0.8, 0]], n: ['pick', 6, 1, 2, 2], w: 0.75, h: 1.2, pots: 2, pal: '$palette', cap: 6, potPal: 0 },      // stacks of the house's own stone or brick
      { op: 'fence', kind: 'hedge', edges: 'front', h: 1.3, chance: '$p_hedges', gate: 1.4 },
      { op: 'fence', kind: 'hedge', edges: 'rest', h: 1.5, chance: ['mul', 0.5, '$p_hedges'], gate: 0 },
      { op: 'trees', n: ['round', ['mul', 3, '$p_green']], species: ['plane', 'plane', 'bush'], size: 1.1 },
    ],
    // a farmhouse with a barn
    'vl.farm': [
      { op: 'yard', kind: 'lawn' },
      { op: 'inset', front: '$setF', side: '$setS', rear: '$setR' }, { op: 'depth', max: 28 },
      { op: 'extrude', floors: 2 }, { op: 'emit', as: 'mass', palette: ['pick', 3, 6, 0] },
      { op: 'roof', type: 'gable', ridge: 'front', pitch: 0.72, maxRise: 4.8, overhang: 0.3, mat: 'tile' },
      { op: 'stop', lod: 1 },
      { op: 'door', bay: 'mid', col: 7, y: 0.15 },
      { op: 'chimney', at: [[-0.85, 0], [0.85, 0]], n: 2, w: 0.8, h: 1.3, pots: 2, pal: 0 },
      { op: 'rooftop', kind: 'tank', tank: 'poly', col: 7, n: 1, margin: 1 },
      { op: 'trees', n: ['round', ['mul', 3, '$p_green']], species: ['plane', 'plane', 'pine'], size: 1.2 },
    ],
    // a field barn: rubble walls with through-stones, a stone-slate roof, a byre door and a forking hole; now and then a cart door or an outshut
    'vl.barn': [
      { op: 'inset', front: '$setF', side: '$setS', rear: '$setR' }, { op: 'depth', max: 7 },
      { op: 'barn', h: ['rand', 3.6, 4.8, 51], maxLen: ['rand', 8.5, 13, 52], cart: ['chance', 0.3, 53], outshut: ['chance', 0.2, 54], throughs: ['pick', 55, 1, 2, 2] },
      { op: 'stop', lod: 1 },
      { op: 'trees', n: ['if', ['chance', 0.4, 56], 1, 0], species: ['plane'], size: 1.1 },
    ],
    // the church (city/landmarks.js): a stone nave and chancel under a steep roof, lancets between buttresses, a west tower over the door with a spire or battlements
    'vl.church': [
      { op: 'inset', front: 3, side: 3, rear: 3 }, { op: 'depth', max: 22 },
      { op: 'church', h: 8, pal: 6, plan: 'hall', tower: 'front', top: ['pick', 7, 'spire', 'crenels'], belfry: 1, lights: 2, arches: 'pointed', rose: 0, clock: ['pick', 8, 0, 1], pitch: 0.85, towerH: 2.2 },
      { op: 'stop', lod: 1 },
      { op: 'trees', n: 3, species: ['plane', 'pine'], size: 1.2 },
    ],
  },
};
