// A modern glass downtown: curtain-wall towers on stone podiums that step back as they rise, crowned by masts; wide streets, plazas with trees and a fountain, glass and steel slabs between.
// Uses the original tower and block rules of the endless city (the first style, kept as data). Palettes: 2 glass and steel, 7 white modern, 1 concrete, 6 stone.
export default {
  id: 'modern-glass', name: 'Glass downtown', region: 'anywhere', era: '1990-today',
  note: 'Glass curtain-wall towers on podiums, stepped crowns with masts, wide streets and plazas.',
  tags: ['modern', 'glass', 'downtown', 'skyscraper', 'tower', 'office', 'business', 'steel', 'curtain wall', 'financial', 'high-rise', 'contemporary', 'plaza', 'cbd'],
  layout: 'glass',
  furniture: { treeEvery: 14, trees: { plane: 5, none: 5 } },    // street furniture numbers for this style alone: tree spacing and the species mix of its street trees
  detail: { climate: 'temperate', age: 0.1, wealth: 0.85, wet: 0.2, window: { chance: 0 }, railing: { style: 'tube' }, drainChance: 0.2 },      // what its frames, doors, shutters, railings, drainpipes and units are, and how weathered and well off it is
  schema: {
    crowns: { type: 'number', default: 1, min: 0, max: 2, desc: 'stepped crowns, relative' },
    glass: { type: 'number', default: 0.65, min: 0, max: 1, desc: 'share of glass towers (the rest are white or concrete)' },
  },
  PRESETS: {
    Business: { params: { height: 1.0, glass: 0.8 } },
    Mixed: { params: { height: 0.6, glass: 0.4 }, patch: { classes: { core: { palette: [1, 7, 6, 2, 1] } } } },
  },
  classes: {
    core: { lotW: 34, lotD: 42, lots: { minFront: 8, minDepth: 8, minWidth: 10, minArea: 150 }, mix: { tower: 3, block: 2 }, floors: [16, 40], floorH: [3.7, 4.3], bayW: [3.0, 4.2], palette: [2, 2, 7, 2, 1, 6], podium: [2, 4], setF: [1.0, 2.5], setS: [0.4, 1.2], tier: [3, 6], crown: [0, 3], roof: ['parapet'], plaza: 'gl.plaza' },
    mid: { lotW: 26, lotD: 34, lots: { minFront: 8, minDepth: 8, minWidth: 10, minArea: 130 }, mix: { block: 5, tower: 1 }, floors: [6, 14], floorH: [3.4, 3.9], bayW: [2.9, 3.8], palette: [2, 7, 1, 2, 6, 1], podium: [1, 2], setF: [1.5, 3.5], setS: [0.3, 1.0], tier: [2, 4], crown: [0, 1], roof: ['parapet', 'flat'], plaza: 'gl.plaza' },
    low: { lotW: 30, lotD: 38, lots: { minFront: 8, minDepth: 8, minWidth: 10, minArea: 130 }, mix: { block: 4, shed: 1 }, floors: [3, 6], floorH: [3.4, 3.9], bayW: [3.0, 4.0], palette: [7, 1, 2, 6], podium: [1, 1], setF: [3, 6], setS: [1.5, 3], tier: [2, 3], crown: [0, 0], roof: ['parapet', 'flat'], plaza: 'gl.plaza' },
  },
  rules: {
    'gl.plaza': [{ op: 'stop', lod: 1 }, { op: 'fountain', pal: 1, r: 3.6 }, { op: 'trees', n: ['round', ['mul', 6, '$p_green']], species: ['plane'], size: 1 }],
  },
};
