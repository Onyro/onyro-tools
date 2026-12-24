// Tokyo, the pencil: narrow 5 to 7 m buildings, 4 to 12 storeys, shop signs stacked up the facade, air-conditioner units, small balconies, tanks and aerials on the roof, utility poles and wires along tiny lanes.
// Palettes: 1 concrete, 2 glass, 3 plaster, 6, 7 white. Accent colours (COL, for the signs): 0 red, 1 blue, 2 green, 3 yellow, 4 purple, 6 orange.
export default {
  id: 'tokyo-pencil', name: 'Tokyo', region: 'Japan', era: '1970-2020',
  note: 'Narrow pencil buildings with stacked shop signs and air-conditioners, tiny lanes, utility poles and a tangle of wires.',
  tags: ['tokyo', 'japan', 'japanese', 'osaka', 'pencil', 'narrow', 'signs', 'signage', 'neon', 'wires', 'poles', 'lanes', 'alley', 'dense', 'concrete', 'air conditioner', 'vending', 'urban'],
  layout: 'tokyo',
  furniture: { treeEvery: 70, lampEvery: 26, carChance: 0.2, trees: { plane: 1, none: 9 } },    // street furniture numbers for this style alone: tree spacing and the species mix of its street trees
  detail: { climate: 'temperate', age: 0.35, wealth: 0.5, wet: 0.3, window: { style: 'casement', cols: 2, rows: 1, surround: 0.04, lintel: 0, colour: 7 }, door: { style: 'glazed' }, railing: { style: 'tube' }, ac: { style: 'wall' }, sign: { style: 'blade' }, drainChance: 0.3 },      // what its frames, doors, shutters, railings, drainpipes and units are, and how weathered and well off it is
  schema: {
    signs: { type: 'number', default: 0.6, min: 0, max: 1, desc: 'how many floors carry a sign' },
    wires: { type: 'number', default: 1, min: 0, max: 1, desc: 'utility poles and overhead wires (0 = buried)' },
    ac: { type: 'number', default: 0.18, min: 0, max: 0.8, desc: 'share of windows with an air-conditioner unit' },
  },
  PRESETS: {
    Shinjuku: { params: { height: 1.4, signs: 1 }, patch: { classes: { core: { floors: [10, 16], palette: [2, 1, 2, 7, 1] } } } },
    Backstreets: { params: { height: 0.65, signs: 0.4, wires: 1, ac: 0.45 }, patch: { classes: { mid: { floors: [3, 5] } } } },
    Quiet: { params: { height: 0.5, signs: 0.1, wires: 0.5, green: 1.4 } },
  },
  classes: {
    core: { strip: true, lots: { minFront: 3.6, minDepth: 3.6, minWidth: 8, minArea: 40 }, lotW: 6.2, lotD: 15, lotWVar: 0.3, lotDVar: 0.2, mix: { 'tk.pencil': 1 }, floors: [8, 13], floorH: [3.0, 3.3], bayW: [2.4, 3.0], palette: [1, 2, 7, 3, 1, 6], setF: [0, 0.1], setS: [0, 0.1], setR: [0.5, 1.2], roof: ['slab'], attrs: { depth: [11, 14] } },
    mid: { strip: true, lots: { minFront: 3.6, minDepth: 3.6, minWidth: 8, minArea: 40 }, lotW: 6.0, lotD: 15, lotWVar: 0.3, lotDVar: 0.2, mix: { 'tk.pencil': 1 }, floors: [4, 8], floorH: [2.9, 3.2], bayW: [2.4, 3.0], palette: [1, 3, 7, 1, 6, 3], setF: [0, 0.2], setS: [0, 0.1], setR: [0.5, 1.2], roof: ['slab'], attrs: { depth: [10, 13] } },
    low: { lotW: 9.5, lotD: 16, lotWVar: 0.4, lotDVar: 0.25, lots: { minFront: 4.5, minDepth: 5, minWidth: 9, minArea: 60 }, mix: { 'tk.house': 1 }, floors: [2, 3], floorH: [2.7, 3.0], bayW: [2.2, 2.8], palette: [3, 1, 7, 3, 6], setF: [0.8, 1.6], setS: [0.5, 1.0], setR: [1, 2], roof: ['hip'], tone: { roof: 'slate' }, attrs: { depth: [8, 10] } },
  },
  rules: {
    'tk.pencil': [
      { op: 'inset', front: '$setF', side: '$setS', rear: '$setR' }, { op: 'depth', max: '$depth' },
      { op: 'extrude', floors: '$floors' }, { op: 'emit', as: 'mass' },
      { op: 'roof', type: 'slab', mat: 'gravel' }, { op: 'parapet', h: 1.0, t: 0.18 },
      { op: 'stop', lod: 1 },
      { op: 'signs', from: 1, to: -1, mode: 'blade', cols: [0, 1, 2, 3, 4, 6, 0, 3], chance: ['mul', 0.5, '$p_signs'], h: 2.6 },
      { op: 'signs', from: 0, to: -1, mode: 'flat', cols: [0, 1, 3, 4, 6, 5], chance: ['mul', 0.4, '$p_signs'], w: 0.7, h: 1.4 },
      { op: 'balcony', from: 2, to: -1, mode: 'bay', everyBay: 2, fill: 0.7, depth: 0.7, rail: 'iron', h: 0.9, chance: 0.4 },
      { op: 'acunits', from: 1, to: -1, chance: '$p_ac', pal: ['pick', 3, 7, 1] },
      { op: 'rooftop', kind: 'tank', tank: 'poly', col: 5, n: ['if', ['chance', 0.5, 4], 1, 0], margin: 0.8 },
      { op: 'rooftop', kind: 'antenna', n: ['if', ['chance', 0.5, 5], 1, 0], margin: 0.6 },
      { op: 'rooftop', kind: 'hvac', per: 25, max: 3, margin: 0.8 },
      { op: 'wires', heights: [7.8, 6.9], off: 1.0, pole: ['mul', 0.5, '$p_wires'], drops: ['round', ['mul', 2, '$p_wires']], sag: ['mul', 0.4, '$p_wires'] },
    ],
    // a low two-storey house: tiled hip roof, a concrete-block wall, air-conditioners, a pole and wires
    'tk.house': [
      { op: 'inset', front: '$setF', side: '$setS', rear: '$setR' }, { op: 'depth', max: '$depth' },
      { op: 'extrude', floors: '$floors' }, { op: 'emit', as: 'mass' },
      { op: 'roof', type: 'hip', pitch: 0.4, maxRise: 2.8, overhang: 0.6, mat: 'tile' },
      { op: 'stop', lod: 1 },
      { op: 'door', bay: 'rand', col: ['pick', 3, 7, 5, 6], y: 0.2 },
      { op: 'balcony', from: 1, to: 1, mode: 'run', span: 0.6, depth: 1.0, rail: 'solid', h: 0.85 },
      { op: 'acunits', from: 0, to: -1, chance: '$p_ac', pal: 3 },
      { op: 'fence', kind: 'wall', edges: 'front', h: 1.2, w: 0.2, pal: 1, gate: 1.6, chance: 0.85 },
      { op: 'trees', n: ['if', ['chance', ['mul', 0.5, '$p_green'], 6], 1, 0], species: ['bush', 'plane'], size: 0.8 },
      { op: 'wires', heights: [6.4, 5.8, 5.2], off: 0.9, pole: ['mul', 0.5, '$p_wires'], drops: ['round', ['mul', 2, '$p_wires']], sag: ['mul', 0.35, '$p_wires'] },
    ],
  },
};
