// Greek island village: whitewashed cubes stacked up a slope, blue doors and shutters, flat roofs, outside stairs, a blue-domed chapel, alleys instead of streets.
// Walls are plain (no shader windows): small dark window patches with shutters, so a wall is mostly wall. Walls and trims are the page's palette (plaster:coloured, Cycladic by default: mostly whitewash, blue trims),
// grouped by street; `coloured: 0` gives the old white and blue. Accent colours (COL): 1 blue, 5 white, 7 dark.
import { COLOURED } from '../../shading/palette.js';
// the trim (doors, shutters, window frames): the street's trim colour from the page's palette (grammar.js painted), else the old blue or green by the `blue` dial
const TRIM = ['if', ['gt', '$trim', 0], '$trim', ['if', ['gt', '$door', ['sub', 1, '$p_blue']], 1, 2]];
export default {
  id: 'greek-island', name: 'Greek island', region: 'Greece', era: 'traditional',
  note: 'Whitewashed cubes stacked on a hillside, blue doors and shutters, flat roofs, outside stairs and a blue-domed chapel.',
  tags: ['greek', 'greece', 'island', 'cyclades', 'santorini', 'mykonos', 'whitewashed', 'white', 'cube', 'flat', 'blue', 'dome', 'mediterranean', 'stairs', 'hill'],
  layout: 'island',
  furniture: { treeEvery: 80, carChance: 0.04, trees: { olive: 3, cypress: 1, none: 8 } },    // street furniture numbers for this style alone: tree spacing and the species mix of its street trees
  detail: { climate: 'hot', age: 0.25, wealth: 0.4, wet: 0.1, window: { style: 'plain', surround: 0.05, sill: 0.1, cols: 1, rows: 1, lintel: 0 }, door: { style: 'plank' }, shutter: { style: 'plank' }, railing: { style: 'wrought' }, drainChance: 0.1, sign: { style: 'plate' } },      // what its frames, doors, shutters, railings, drainpipes and units are, and how weathered and well off it is
  schema: {
    blue: { type: 'number', default: 1, min: 0, max: 1, desc: 'share of blue doors and shutters (the rest are green or brown)' },
    windows: { type: 'number', default: 0.55, min: 0.1, max: 1, desc: 'how many small windows a wall has' },
    stairs: { type: 'number', default: 0.55, min: 0, max: 1, desc: 'share of houses with an outside stair' },
    coloured: { type: 'number', default: 1, min: 0, max: 1, desc: 'paint the houses from the page\'s palette (0: plain white with blue or green trims)' },
    chapels: { type: 'number', default: 1, min: 0, max: 3, desc: 'blue-domed chapels, relative' },
  },
  PRESETS: {
    Cyclades: { params: { blue: 1, windows: 0.5, stairs: 0.6 } },
    Terraced: { params: { windows: 0.7, stairs: 0.9 }, patch: { classes: { mid: { mix: { 'gi.stack': 8, 'gi.cube': 2, 'gi.chapel': 0.25 }, floors: [2, 3] } } } },
  },
  classes: {
    mid: { lotW: 10.5, lotD: 13, lotWVar: 0.55, lotDVar: 0.5, lots: { minFront: 3.6, minDepth: 3.8, minWidth: 5.5, minArea: 34, courtyardMin: 60 }, mix: { 'gi.cube': 5, 'gi.stack': 4, 'gi.chapel': 0.25 }, floors: [1, 2], floorH: [2.9, 3.2], bayW: [3.2, 4.0], palette: [COLOURED], setF: [0.2, 0.9], setS: [0, 0.8], setR: [0, 1], roof: ['slab'], attrs: { door: [0, 1], pal: [0, 1] } },
    low: { lotW: 15, lotD: 17, lotWVar: 0.6, lotDVar: 0.5, lots: { minFront: 4, minDepth: 4.5, minWidth: 6, minArea: 45, courtyardMin: 60 }, mix: { 'gi.cube': 5, 'gi.stack': 2, 'gi.chapel': 0.35 }, floors: [1, 2], floorH: [2.9, 3.2], bayW: [3.2, 4.0], palette: [COLOURED], setF: [0.8, 3], setS: [0.6, 2.4], setR: [1, 3], roof: ['slab'], attrs: { door: [0, 1], pal: [0, 1] } },
  },
  rules: {
    'gi.cube': [
      { op: 'inset', front: '$setF', side: '$setS', rear: '$setR' },
      { op: 'extrude', floors: '$floors' }, { op: 'emit', as: 'mass', plain: 1 },
      { op: 'roof', type: 'slab', mat: 'white' }, { op: 'parapet', h: 0.45, t: 0.25, pal: '$palette' },
      { op: 'stop', lod: 1 },
      { op: 'windows', edges: 'front', from: 0, to: -1, w: 0.62, h: 1.0, sill: 0.95, chance: '$p_windows', col: 7, shutter: TRIM, shutterChance: 0.75 },
      { op: 'door', bay: 'rand', w: 1.0, h: 2.0, col: TRIM, y: 0 },
      { op: 'stair', edges: 'rest', rise: '$floorH', len: 4.2, w: 0.95, pal: '$palette', chance: '$p_stairs' },
      { op: 'rooftop', kind: 'tank', tank: 'poly', col: 5, n: ['if', ['chance', 0.45, 3], 1, 0], margin: 0.8 },
      { op: 'trees', n: ['if', ['chance', ['mul', 0.4, '$p_green'], 4], 1, 0], species: ['bush'], size: 0.9 },
    ],
    // a ground floor and a smaller cube on top, with an outside stair up to its terrace
    'gi.stack': [
      { op: 'inset', front: '$setF', side: '$setS', rear: '$setR' },
      { op: 'extrude', floors: 1 }, { op: 'emit', as: 'mass', plain: 1 },
      { op: 'windows', edges: 'front', from: 0, to: 0, w: 0.62, h: 1.0, sill: 0.95, chance: '$p_windows', col: 7, shutter: TRIM, shutterChance: 0.75 },
      { op: 'door', bay: 'rand', w: 1.0, h: 2.0, col: TRIM, y: 0 },
      { op: 'stair', edges: 'rest', rise: '$floorH', len: 4.4, w: 0.95, pal: '$palette', chance: 1 },
      { op: 'inset', all: ['rand', 1.1, 2.4, 3] },
      { op: 'extrude', floors: ['max', 1, ['sub', '$floors', 0]] }, { op: 'emit', as: 'mass', plain: 1 },
      { op: 'roof', type: 'slab', mat: 'white' }, { op: 'parapet', h: 0.45, t: 0.25, pal: '$palette' },
      { op: 'stop', lod: 1 },
      { op: 'windows', edges: 'front', from: 0, to: -1, w: 0.62, h: 1.0, sill: 0.95, chance: '$p_windows', col: 7, shutter: TRIM, shutterChance: 0.75 },
      { op: 'rooftop', kind: 'tank', tank: 'poly', col: 5, n: ['if', ['chance', 0.4, 3], 1, 0], margin: 0.8 },
    ],
    // a white cube with a blue dome
    'gi.chapel': [
      { op: 'inset', front: 1.5, side: 1.5, rear: 1.5 },
      { op: 'dome', plan: 'square', dome: 'half', domeMat: ['pick', 7, 'blue', 'blue', 'red'], ribs: 0, lantern: 0, pal: 7, h: 4.2 },
    ],
  },
};
