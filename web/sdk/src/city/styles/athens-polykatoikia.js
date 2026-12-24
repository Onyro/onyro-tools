// Athens: the polykatoikia, the 5 to 8 storey concrete apartment block that filled the city after 1950: a stoa at street level (square columns, a recessed shopfront), a cantilevered balcony slab on EVERY floor with a railing of thin vertical bars, retractable fabric awnings, air-conditioners and potted plants on the balconies, a set-back top floor with a terrace, solar heaters, tanks, aerials and a flag on the roof; weathered off-white, beige and grey concrete. behind the blocks are courtyards of bare concrete and light wells, with loquat and bitter-orange trees. Low neoclassical houses with tiled hip roofs, shutters and cypresses on the edges. Palettes: 1 concrete, 3 plaster, 6 sandstone, 7 white. Accent colours (COL): 5 cream / beige fabric, 2 green, 7 dark.
const BALCONY = { op: 'balcony', from: 0, to: -1, mode: 'run', span: 1.0, depth: ['rand', 1.3, 1.7, 3], rail: 'bars', h: 1.0, railc: 7, slab: '$palette', plants: '$p_plants', glaze: 0.1 };
const POLY = [
  { op: 'inset', front: '$setF', side: '$setS', rear: '$setR' }, { op: 'depth', max: '$depth' },
  { op: 'save', name: 'foot' },
  // street level: a stoa (the block stands on square columns over a recessed shopfront) or shops flush with the street
  { op: 'switch', on: ['if', ['gt', '$pilo', ['sub', 1, '$p_pilotis']], 1, 0], cases: {
    1: [{ op: 'inset', front: ['rand', 2.4, 3.2, 8], side: 0, rear: 0 }, { op: 'extrude', floors: 1 }, { op: 'emit', as: 'mass' }, { op: 'clerestory', y0: 0.66, y1: 0.98 }, { op: 'signs', from: 0, to: 0, mode: 'flat', cols: [5, 2, 0, 1, 7], chance: 0.6, w: 1.6, h: 1.0 }, { op: 'piers', w: 0.62, spacing: 5.2, round: 0, edges: 'front', off: 2.6, beam: true, pal: 1 }, { op: 'restore', name: 'foot' }, { op: 'soffit', pal: 1 }],
    0: [{ op: 'extrude', floors: 1 }, { op: 'emit', as: 'mass' }],
  } },
  { op: 'extrude', floors: ['max', 1, ['sub', '$floors', 2]] }, { op: 'emit', as: 'mass' },
  BALCONY,
  { ...BALCONY, edges: 'rear', depth: ['rand', 1.1, 1.4, 4], plants: 0, chance: 0.45 },
  { op: 'awnings', from: 0, to: -1, depth: 1.2, fill: 0.5, cols: [6, 3, 5, 5, 6, 2, 5], rolled: 0.35, chance: ['if', ['chance', '$p_awnings', 5], 0.55, 0] },
  { op: 'rollers', from: 0, to: -1, chance: 0.3 },
  { op: 'acunits', from: 0, to: -1, chance: ['mul', 0.3, '$p_ac'], pal: ['pick', 3, 7, 1], out: 0.85, y: 0.05 },
  { op: 'cornice', h: 0.3, out: 0.25, edges: 'front' },
  // the top floor steps back from the street and has a terrace
  { op: 'inset', front: ['rand', 2.2, 3.0, 6], side: ['rand', 0.5, 1.4, 7], rear: 0.5 },
  { op: 'extrude', floors: 1 }, { op: 'emit', as: 'mass' },
  { op: 'balcony', from: 0, to: 0, mode: 'run', span: 0.98, depth: 1.3, rail: 'bars', h: 1.0, railc: 7, slab: '$palette', plants: 0.5 },
  { op: 'roof', type: 'slab', mat: 'concrete' }, { op: 'parapet', h: 0.5, t: 0.22 },
  { op: 'stop', lod: 1 },
  { op: 'rooftop', kind: 'solar', per: ['div', 70, ['max', 0.1, '$p_solar']], max: 3, margin: 1.2 },
  { op: 'rooftop', kind: 'tank', tank: 'poly', col: 5, per: 160, max: 2, margin: 1 },
  { op: 'rooftop', kind: 'antenna', n: ['if', ['chance', 0.6, 7], 2, 1], margin: 1 },
  { op: 'rooftop', kind: 'plant', n: ['round', ['mul', 2.5, '$p_plants']], margin: 0.7 }, { op: 'rooftop', kind: 'cypress', n: ['if', ['chance', 0.12, 11], 1, 0], margin: 0.8 },
  { op: 'rooftop', kind: 'flag', n: ['if', ['chance', 0.18, 9], 1, 0], margin: 1 },
  { op: 'rooftop', kind: 'billboard', n: ['if', ['chance', 0.06, 10], 1, 0], margin: 1.5, w: 9, h: 3.2, cols: [5, 1, 2, 0] },
  // overhead trolley wires over the near lane
  { op: 'wires', heights: [7.6, 7.6], off: 3.4, pole: 0, drops: 0, sag: 0.12 },
  // behind the block: fair-faced concrete walls round the light wells and courtyards, loquat and bitter-orange trees
  { op: 'signs', from: 1, to: 1, mode: 'wall', edges: 'rest', cols: [5, 2, 1, 0], chance: 0.12, w: 5, h: 3.2 },
  { op: 'fence', kind: 'wall', edges: 'rear', h: 2.4, w: 0.25, pal: 1, chance: 0.5 },
  { op: 'trees', n: ['round', ['mul', 1.4, '$p_green']], species: ['olive', 'olive', 'bush'], size: 0.8 },
];
// a 1950s-60s block of 4 to 5 storeys: a flat face, ribbon windows, a thin canopy slab over a ground floor of garage and shop, a marble doorway
const FIFTIES = [
  { op: 'inset', front: ['rand', 0, 0.5, 12], side: 0.3, rear: 2.5 }, { op: 'depth', max: 16 },
  { op: 'extrude', floors: 1 }, { op: 'emit', as: 'mass' },
  { op: 'door', bay: 0, w: 1.15, h: 2.3, col: 7, y: 0.5, surround: 5, plate: 1 }, { op: 'steps', n: 3, rise: 0.5, run: 1.0, w: 1.7, pal: 7 },
  { op: 'cornice', h: 0.22, out: 1.0, pal: 1, edges: 'front' },
  { op: 'extrude', floors: ['max', 2, ['sub', '$floors', 1]] }, { op: 'emit', as: 'mass' },
  { op: 'rollers', from: 0, to: -1, chance: 0.5, col: 7 }, { op: 'acunits', from: 0, to: -1, chance: 0.12, pal: ['pick', 3, 7, 1], out: 0.2, y: 0.5 },
  { op: 'roof', type: 'slab', mat: 'concrete' }, { op: 'parapet', h: 0.6, t: 0.25 },
  { op: 'stop', lod: 1 },
  { op: 'rooftop', kind: 'antenna', n: ['if', ['chance', 0.6, 7], 2, 1], margin: 1 }, { op: 'rooftop', kind: 'tank', tank: 'poly', col: 5, per: 120, max: 2, margin: 1 }, { op: 'rooftop', kind: 'plant', n: ['round', ['mul', 2, '$p_plants']], margin: 0.7 },
  { op: 'wires', heights: [6.4, 6.0], off: 0.9, pole: 0.35, drops: 1, sag: 0.3 },
];
// a contemporary block: white render, stacked box balconies in brown and taupe, a recessed garage floor, a set-back top floor with a planted terrace
const MODERN = [
  { op: 'inset', front: ['rand', 0.3, 1.2, 13], side: 0.4, rear: 3 }, { op: 'depth', max: 18 },
  { op: 'save', name: 'foot' },
  { op: 'inset', front: 2.2, side: 0, rear: 0 }, { op: 'extrude', floors: 1 }, { op: 'emit', as: 'mass' },
  { op: 'door', bay: 0, w: 1.2, h: 2.3, col: 7, y: 0.4, surround: 5, plate: 1 }, { op: 'steps', n: 3, rise: 0.4, run: 1.0, w: 1.8, pal: 7 },
  { op: 'restore', name: 'foot' }, { op: 'soffit', pal: 5 },
  { op: 'extrude', floors: ['max', 2, ['sub', '$floors', 2]] }, { op: 'emit', as: 'mass', palette: ['pick', 14, 7, 7, 1, 7, 3] },
  { op: 'bay', every: 2, phase: ['floor', ['mul', 2, '$bph']], from: 0, to: -1, w: 2.3, depth: 1.0, pal: 5, lid: 5, canted: false, chance: 0.85 },
  { op: 'balcony', from: 0, to: -1, mode: 'bay', everyBay: 2, phase: 1, fill: 0.5, depth: 1.1, rail: 'bars', slab: 5, chance: 0.5 },
  { op: 'awnings', from: 0, to: -1, depth: 1.0, fill: 0.4, cols: [6, 5, 3], rolled: 0.4, chance: 0.25 },
  { op: 'inset', front: 2.4, side: 0.8, rear: 0.5 }, { op: 'extrude', floors: 1 }, { op: 'emit', as: 'mass', palette: 7 },
  { op: 'balcony', from: 0, to: 0, mode: 'run', span: 0.95, depth: 1.5, rail: 'bars', slab: 5, plants: 0.6 },
  { op: 'roof', type: 'slab', mat: 'concrete' }, { op: 'parapet', h: 0.5, t: 0.22, pal: 5 },
  { op: 'stop', lod: 1 },
  { op: 'rooftop', kind: 'plant', n: ['round', ['mul', 3, '$p_plants']], margin: 0.7 }, { op: 'rooftop', kind: 'rooftree', n: ['if', ['chance', 0.3, 12], 1, 0], margin: 1 }, { op: 'rooftop', kind: 'solar', per: 90, max: 2, margin: 1.2 },
  { op: 'trees', n: ['if', ['chance', 0.5, 13], 1, 0], species: ['olive', 'bush'], size: 0.7 },
];
const TOWER = [
  { op: 'inset', front: 1.2, side: 0.8, rear: 1 }, { op: 'depth', max: 28 },
  { op: 'save', name: 'foot' },
  { op: 'inset', front: 3.4, side: 0, rear: 0 }, { op: 'extrude', floors: 1 }, { op: 'emit', as: 'mass', palette: 2 },
  { op: 'piers', w: 0.95, spacing: 6.4, round: 0, edges: 'front', off: 3.4, beam: true, pal: 7 }, { op: 'restore', name: 'foot' }, { op: 'soffit', pal: 7 },
  { op: 'extrude', floors: ['add', 15, ['mul', 9, '$top']] }, { op: 'emit', as: 'mass', palette: 7, plain: 1 },
  { op: 'glassBands', from: 0, fill: 0.62, pal: 2 },
  { op: 'cornice', h: 0.9, out: 0.35, pal: 7 },
  { op: 'roof', type: 'slab', mat: 'concrete' }, { op: 'parapet', h: 0.7, t: 0.3, pal: 7 },
  { op: 'stop', lod: 1 },
  { op: 'rooftop', kind: 'antenna', n: 4, margin: 1.5 }, { op: 'rooftop', kind: 'hvac', per: 90, max: 4, margin: 1.5 },
  { op: 'wires', heights: [7.6, 7.6], off: 3.4, pole: 0, drops: 0, sag: 0.12 },
];
export default {
  id: 'athens-polykatoikia', name: 'Athens', region: 'Greece', era: '1950-1990',
  note: 'Concrete apartment blocks on a stoa of square columns, a balcony on every floor with thin bar railings and fabric awnings, set-back top floors, solar heaters on the roof; an office tower with stone piers and dark glass; concrete courtyards.',
  tags: ['greek', 'greece', 'athens', 'polykatoikia', 'apartment', 'concrete', 'balcony', 'balconies', 'awning', 'awnings', 'pilotis', 'stoa', 'arcade', 'solar', 'flat', 'cypress', 'olive', 'loquat', 'bitter orange', 'neoclassical', 'mediterranean', 'weathered', 'tower', 'office', 'cantilevered', 'railings'],
  layout: 'athens',
  materials: { weathered: true, marble: true },    // the look's material switches this style turns on (CityLook.setMaterials): off-white, beige and grey concrete with rain streaks, marble pavements
  furniture: { treeEvery: 22, trees: { olive: 4, cypress: 3, plane: 1, palm: 0.4, none: 1.5 } },    // street furniture numbers for this style alone: tree spacing and the species mix of its street trees
  detail: { climate: 'hot', age: 0.4, wealth: 0.45, wet: 0.15, window: { style: 'casement', cols: 2, rows: 2, surround: 0.05, lintel: 0, colour: 5 }, door: { style: 'glazed' }, shutter: { style: 'louvred' }, railing: { style: 'wrought' }, ac: { style: 'wall' }, drainChance: 0.45 },      // what its frames, doors, shutters, railings, drainpipes and units are, and how weathered and well off it is
  schema: {
    awnings: { type: 'number', default: 0.7, min: 0, max: 1, desc: 'share of blocks with retractable fabric awnings on their balconies' },
    pilotis: { type: 'number', default: 0.6, min: 0, max: 1, desc: 'share of blocks that stand on a stoa of square columns over a recessed ground floor' },
    solar: { type: 'number', default: 1, min: 0.2, max: 2, desc: 'rooftop solar heaters and tanks, relative' },
    plants: { type: 'number', default: 0.25, min: 0, max: 1, desc: 'potted plants on the balconies' },
    ac: { type: 'number', default: 0.5, min: 0, max: 1, desc: 'air-conditioner units on the balconies' },
  },
  PRESETS: {
    Avenue: { params: { height: 1.15, awnings: 0.75, pilotis: 0.85 }, patch: { classes: { core: { floors: [7, 9], mix: { 'ath.poly': 1, 'ath.tower': 0.2 } } } } },
    Hillside: { params: { height: 0.6, awnings: 0.4, pilotis: 0.5 }, patch: { classes: { mid: { floors: [3, 5], palette: [3, 3, 7, 6] } } } },
    Suburb: { params: { height: 0.5, awnings: 0.3, pilotis: 0.2, green: 1.5 }, patch: { classes: { mid: { mix: { 'ath.house': 5, 'ath.poly': 3 } } } } },
  },
  classes: {
    core: { paved: true, lotW: 15.5, lotD: 25, lotWVar: 0.3, lotDVar: 0.2, lots: { minFront: 7, minDepth: 7, minWidth: 10, minArea: 90 }, mix: { 'ath.poly': 1, 'ath.tower': 0.07, 'ath.fifties': 0.3, 'ath.modern': 0.3 }, floors: [6, 8], floorH: [3.0, 3.25], bayW: [3.0, 3.5], palette: [1, 1, 7, 1, 1, 6, 1], setF: [0, 0.8], setS: [0.25, 0.6], setR: [2.5, 4], roof: ['slab'], attrs: { depth: [15, 19], pilo: [0, 1], top: [0, 1], bph: [0, 1] } },
    mid: { paved: true, lotW: 15, lotD: 24, lotWVar: 0.35, lotDVar: 0.25, lots: { minFront: 7, minDepth: 7, minWidth: 10, minArea: 90 }, mix: { 'ath.poly': 7, 'ath.house': 1.2, 'ath.tower': 0.05, 'ath.fifties': 2.4, 'ath.modern': 2.0 }, floors: [4, 7], floorH: [3.0, 3.2], bayW: [3.0, 3.8], palette: [1, 1, 1, 7, 1, 6, 3], setF: [0, 1.2], setS: [0.25, 0.7], setR: [3, 5], roof: ['slab'], attrs: { depth: [14, 18], pilo: [0, 1], top: [0, 1], bph: [0, 1] } },
    low: { paved: true, lotW: 16, lotD: 26, lotWVar: 0.4, lotDVar: 0.3, lots: { minFront: 8, minDepth: 8, minWidth: 11, minArea: 110 }, mix: { 'ath.house': 5, 'ath.poly': 2 }, floors: [2, 4], floorH: [3.0, 3.3], bayW: [2.7, 3.3], palette: [3, 4, 6, 3, 7], setF: [2.5, 4.5], setS: [1.4, 2.8], setR: [4, 7], roof: ['hip'], tone: { roof: 'terracotta' }, attrs: { depth: [10, 12], pilo: [0, 1], top: [0, 1] } },
  },
  rules: {
    'ath.poly': POLY,
    'ath.tower': TOWER, 'ath.fifties': FIFTIES, 'ath.modern': MODERN,
    // a low neoclassical house: tiled hip roof, shutters, a garden wall and cypresses
    'ath.house': [
      { op: 'inset', front: '$setF', side: '$setS', rear: '$setR' }, { op: 'depth', max: '$depth' },
      { op: 'extrude', floors: '$floors' }, { op: 'emit', as: 'mass' },
      { op: 'cornice', h: 0.3, out: 0.3, pal: 7 },
      { op: 'roof', type: 'hip', pitch: 0.42, maxRise: 3.2, overhang: 0.55, mat: 'tile' },
      { op: 'stop', lod: 1 },
      { op: 'shutters', from: 0, to: -1, col: ['pick', 2, 2, 2, 7, 1], chance: 0.85 },
      { op: 'door', bay: 'mid', col: ['pick', 3, 7, 1, 2], y: 0.4 }, { op: 'steps', n: 3, rise: 0.4, run: 0.9, w: 1.4, pal: 7 },
      { op: 'balcony', from: 1, to: 1, mode: 'juliet', everyBay: 2, fill: 0.6, chance: 0.6, rail: 'iron' },
      { op: 'chimney', at: [[-0.6, 0]], n: 1, w: 0.6, h: 0.9, pots: 1, pal: 0, chance: 0.5 },
      { op: 'fence', kind: 'wall', edges: 'front', h: 1.0, w: 0.22, pal: 6, gate: 1.6 },
      { op: 'trees', n: ['round', ['mul', 2.4, '$p_green']], species: ['cypress', 'olive', 'olive', 'bush'], size: 1 },
    ],
  },
};
