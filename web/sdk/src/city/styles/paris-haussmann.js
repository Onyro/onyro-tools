// Paris, Haussmann: six storeys of cream limestone to the street line, a shop floor, a stone string course, long iron balconies on the second and fifth floors, a zinc mansard with dormers and rows of chimney pots.
// Boulevards radiate from hubs (layout 'paris'); blocks are rings of building round a courtyard, squares have a fountain. Palettes: 3 plaster (cream), 6 sandstone, 5 dark. Slate roofs by seed tone.
export default {
  id: 'paris-haussmann', name: 'Paris', region: 'France', era: '1853-1914',
  note: 'Cream limestone blocks with long iron balconies, a shop floor, zinc mansard roofs with dormers and rows of chimneys, on radiating boulevards.',
  tags: ['paris', 'france', 'french', 'haussmann', 'haussmannian', 'mansard', 'limestone', 'cream', 'balcony', 'iron', 'zinc', 'boulevard', 'dormer', 'cornice', 'stone'],
  layout: 'paris',
  furniture: { treeEvery: 10, trees: { plane: 10 } },    // street furniture numbers for this style alone: tree spacing and the species mix of its street trees
  detail: { climate: 'temperate', age: 0.35, wealth: 0.8, wet: 0.3, window: { style: 'sash', cols: 2, rows: 3, surround: 0.08, sill: 0.14, lintel: 1, colour: 5 }, door: { style: 'panelled', fanlight: 0.35 }, railing: { style: 'wrought' }, drainChance: 0.7 },      // what its frames, doors, shutters, railings, drainpipes and units are, and how weathered and well off it is
  schema: {
    storeys: { type: 'integer', default: 6, min: 4, max: 8, desc: 'floors below the mansard' },
    dormers: { type: 'number', default: 1, min: 0, max: 1.6, desc: 'dormer windows in the mansard, relative' },
    balconies: { type: 'number', default: 1, min: 0, max: 1, desc: 'share of buildings with the long iron balconies' },
    chimneys: { type: 'number', default: 1, min: 0, max: 2, desc: 'chimney stacks and pots, relative' },
  },
  PRESETS: {
    Boulevard: { params: { storeys: 7, dormers: 1.2 }, patch: { classes: { mid: { lotW: 22, floors: [7, 7], floorH: [3.3, 3.5] } } } },
    Faubourg: { params: { storeys: 5, dormers: 0.8, balconies: 0.6 }, patch: { classes: { mid: { lotW: 13, floors: [4, 5], palette: [3, 6, 3, 0] } } } },
  },
  classes: {
    core: { lotW: 19, lotD: 28, lotWVar: 0.4, lotDVar: 0.25, lots: { minFront: 8, minDepth: 8, minWidth: 10, minArea: 110, courtyardMin: 120 }, mix: { 'paris.block': 1 }, floors: [6, 7], floorH: [3.1, 3.4], bayW: [2.4, 2.8], palette: [3, 3, 3, 6], setF: [0, 0.3], setS: [0, 0], setR: [1, 2], roof: ['mansard'], tone: { roof: 'slate' }, plaza: 'paris.place', attrs: { depth: [12, 14] } },
    mid: { lotW: 17, lotD: 28, lotWVar: 0.4, lotDVar: 0.25, lots: { minFront: 8, minDepth: 8, minWidth: 10, minArea: 100, courtyardMin: 120 }, mix: { 'paris.block': 1 }, floors: [5, 6], floorH: [3.1, 3.4], bayW: [2.4, 2.8], palette: [3, 3, 6, 3, 6], setF: [0, 0.3], setS: [0, 0], setR: [1, 2], roof: ['mansard'], tone: { roof: 'slate' }, plaza: 'paris.place', attrs: { depth: [12, 14] } },
    low: { lotW: 12, lotD: 26, lotWVar: 0.4, lotDVar: 0.25, lots: { minFront: 6, minDepth: 6, minWidth: 9, minArea: 80 }, mix: { 'paris.block': 1 }, floors: [3, 4], floorH: [3.0, 3.3], bayW: [2.4, 2.8], palette: [3, 6, 3, 0], setF: [0, 0.5], setS: [0, 0], setR: [3, 5], roof: ['mansard'], tone: { roof: 'slate' }, plaza: 'paris.place', attrs: { depth: [11, 13] } },
  },
  rules: {
    'paris.block': [
      { op: 'inset', front: '$setF', side: '$setS', rear: '$setR' }, { op: 'depth', max: '$depth' },
      { op: 'extrude', floors: ['if', ['gt', '$floors', 4], '$p_storeys', '$floors'] }, { op: 'emit', as: 'mass' },
      { op: 'band', at: 1, h: 0.32, out: 0.12, pal: 6 },
      { op: 'cornice', h: 0.55, out: 0.45, pal: 6 },
      { op: 'roof', type: 'mansard', h1: 3.0, run: 1.6, top: 0.8, overhang: 0.15, mat: 'tile', topMat: 'slate' },
      { op: 'stop', lod: 1 },
      { op: 'balcony', from: 1, to: 1, mode: 'run', span: 1.0, depth: 0.85, rail: 'iron', h: 1.0, slab: 6, chance: '$p_balconies' },
      { op: 'balcony', from: -2, to: -2, mode: 'run', span: 1.0, depth: 0.85, rail: 'iron', h: 1.0, slab: 6, chance: '$p_balconies' },
      { op: 'balcony', from: 2, to: -3, mode: 'juliet', everyBay: 1, fill: 0.5, chance: ['mul', 0.9, '$p_balconies'], rail: 'iron' },
      { op: 'dormers', n: ['min', 7, ['round', ['mul', '$p_dormers', ['div', '$front', 4.4]]]], w: 1.15, h: 1.5, side: 'front' },
      { op: 'chimney', at: 'ridge', n: ['min', 4, ['round', ['mul', '$p_chimneys', ['div', '$front', 9]]]], w: 0.85, h: 1.1, pots: 2, pal: 6, cap: 6, potPal: 0 },
    ],
    // a paved place with a fountain and a ring of plane trees
    'paris.place': [{ op: 'stop', lod: 1 }, { op: 'fountain', pal: 6, r: 4, obelisk: 1 }, { op: 'trees', n: 6, species: ['plane'], size: 1.1 }],
  },
};
