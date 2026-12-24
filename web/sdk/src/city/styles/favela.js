// A favela: self-built stacked boxes of raw brick, concrete and painted plaster on a hillside, grown by accretion: every floor was added later, in another material, a little off the one below,
// with rebar sticking out of the roof, blue water tanks, outside stairs and alleys 2 to 4 m wide, a tangle of wires. (Flat ground for now: the slope comes with the terrain.)
// Palettes: 0 brick, 1 concrete, 3 plaster, 4 pastel (painted), 5. Accent colours (COL): 1 blue, 5 white, 7 dark.
export default {
  id: 'favela', name: 'Favela', region: 'Brazil', era: 'self-built',
  note: 'Stacked brick and concrete boxes, a floor added at a time in another colour, rebar on the roofs, blue tanks, stairs and alleys, wires everywhere.',
  tags: ['favela', 'brazil', 'brazilian', 'rio', 'sao paulo', 'slum', 'informal', 'self-built', 'hillside', 'brick', 'concrete', 'rebar', 'tank', 'stairs', 'alley', 'wires', 'painted', 'colourful', 'accretion', 'shanty', 'barrio', 'comuna'],
  layout: 'favela',
  furniture: { treeEvery: 120, lampEvery: 80, carChance: 0.05, trees: { palm: 2, plane: 1, none: 8 } },    // street furniture numbers for this style alone: tree spacing and the species mix of its street trees
  detail: { climate: 'hot', age: 0.7, wealth: 0.15, wet: 0.3, window: { style: 'plain', cols: 1, rows: 1, surround: 0.02, sill: 0.04, lintel: 0, colour: 1 }, door: { style: 'plank' }, railing: { style: 'tube' }, ac: { style: 'window' }, drainChance: 0.1 },      // what its frames, doors, shutters, railings, drainpipes and units are, and how weathered and well off it is
  schema: {
    paint: { type: 'number', default: 0.55, min: 0, max: 1, desc: 'share of floors painted in a colour (the rest are raw brick and concrete)' },
    tanks: { type: 'number', default: 0.7, min: 0, max: 1, desc: 'blue water tanks and rebar on the roofs' },
    wires: { type: 'number', default: 1, min: 0, max: 1, desc: 'poles and overhead wires' },
  },
  PRESETS: {
    Raw: { params: { paint: 0.15, tanks: 0.5 } },
    Painted: { params: { paint: 0.95, tanks: 0.9 } },
  },
  classes: {
    mid: { lotW: 6.5, lotD: 9, lotWVar: 0.8, lotDVar: 0.7, lots: { minFront: 2.6, minDepth: 3, minWidth: 4, minArea: 24, courtyardMin: 60 }, mix: { 'fv.stack': 1 }, floors: [2, 5], floorH: [2.5, 2.9], bayW: [2.0, 2.7], palette: [0, 1, 3, 4, 1, 0, 5, 3], setF: [0, 0.15], setS: [0, 0.1], setR: [0, 0.2], roof: ['slab'], skew: 1.1, attrs: { floorsX: [0, 1] } },
    low: { lotW: 8, lotD: 11, lotWVar: 0.8, lotDVar: 0.7, lots: { minFront: 3, minDepth: 3.5, minWidth: 5, minArea: 30, courtyardMin: 70 }, mix: { 'fv.stack': 1 }, floors: [1, 3], floorH: [2.5, 2.9], bayW: [2.0, 2.7], palette: [0, 1, 3, 4, 1, 0], setF: [0, 0.3], setS: [0, 0.2], setR: [0, 0.5], roof: ['slab'], skew: 1.2, attrs: { floorsX: [0, 1] } },
    core: { lotW: 6, lotD: 9, lotWVar: 0.8, lotDVar: 0.7, lots: { minFront: 2.6, minDepth: 3, minWidth: 4, minArea: 22, courtyardMin: 60 }, mix: { 'fv.stack': 1 }, floors: [3, 6], floorH: [2.5, 2.9], bayW: [2.0, 2.7], palette: [0, 1, 3, 4, 1, 0, 5, 3], setF: [0, 0.1], setS: [0, 0.1], setR: [0, 0.2], roof: ['slab'], skew: 1.0, attrs: { floorsX: [0, 1] } },
  },
  rules: {
    // the ground floor, then a floor at a time: each in its own material, nudged in a little (the family added a room)
    'fv.stack': [
      { op: 'inset', front: '$setF', side: '$setS', rear: '$setR' },
      { op: 'extrude', floors: 1 }, { op: 'emit', as: 'mass', palette: ['pick', 0, 0, 1, 1, 3, 4], plain: ['if', ['chance', ['mul', 0.5, '$p_paint'], 9], 1, 0] },
      { op: 'door', bay: 'rand', w: 0.95, h: 2.0, col: ['pick', 3, 1, 5, 7], y: 0 },
      { op: 'repeat', n: ['sub', '$floors', 1], body: [
        { op: 'inset', all: ['if', ['chance', 0.35, 5], ['rand', 0.15, 0.6, '$_i'], 0.02] },
        { op: 'extrude', floors: 1 }, { op: 'emit', as: 'mass', palette: ['pick', ['add', '$_i', 11], 0, 1, 3, 4, 4, 1, 5, 3], plain: ['if', ['chance', '$p_paint', ['add', '$_i', 21]], 1, 0] },
      ] },
      { op: 'roof', type: 'slab', mat: 'concrete' },
      { op: 'stop', lod: 1 },
      { op: 'balcony', from: 1, to: -1, mode: 'bay', everyBay: 3, fill: 0.45, depth: 0.8, rail: 'iron', h: 0.8, chance: 0.2 },
      { op: 'windows', edges: 'front', from: 0, to: -1, w: 0.7, h: 0.9, sill: 1.0, chance: 0.28, col: 7, shutter: 1, shutterChance: 0.2 },
      { op: 'stair', edges: 'rest', rise: '$floorH', len: 3.6, w: 0.85, pal: 1, chance: 0.5 },
      { op: 'rooftop', kind: 'rebar', n: 1, margin: 0.3, max: 1 },
      { op: 'rooftop', kind: 'tank', tank: 'poly', col: 1, n: ['if', ['chance', '$p_tanks', 4], 1, 0], margin: 0.5 },
      { op: 'rooftop', kind: 'antenna', n: ['if', ['chance', 0.5, 6], 1, 0], margin: 0.4 },
      { op: 'wires', heights: [6.6, 5.6, 4.8], off: 0.4, pole: ['mul', 0.55, '$p_wires'], drops: ['round', ['mul', 3, '$p_wires']], sag: ['mul', 0.5, '$p_wires'] },
    ],
  },
};
