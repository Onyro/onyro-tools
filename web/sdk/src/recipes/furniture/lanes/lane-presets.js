// lane-presets.js: seven countryside recipes in plain words, for lanes, walls, fences, hedges and verges.
// Each preset is data only: the kinds and the knobs that differ from each kind's own defaults.
//   lane:      createLane kind + knobs
//   laneSides: what lines the lane (both sides): { type: 'wall' | 'hedge' | 'fence' | 'none', kind, knobs } or a wall-presets.js id
//   fields:    what bounds the fields, used in turn for each field boundary
//   verge:     createVerge knobs; ground: three field colours (the host's terrain would supply its own)
//   gate:      'stone' or 'wood' gateposts; grid: true for a cattle grid; sky: zenith and horizon
import { laneKnobs, kindDefaults, wallKnobs } from './knobs.js';

export const presets = {
  cotswold: {
    name: 'Cotswold lane',
    desc: 'A narrow tarmac lane between honey limestone walls, grass down the middle, cow parsley in the verges.',
    lane: { kind: 'tarmac', knobs: { width: 3.1, surface: '#4b4842', surface2: '#8c8270', crownGrass: 0.45, edgeWear: 0.55, patches: 0.4, verge: 1.0, vergeRise: 0.12, bank: 1.2 } },
    laneSides: { type: 'wall', kind: 'drystone', knobs: {} },
    fields: [{ type: 'wall', kind: 'drystone' }, { type: 'hedge', kind: 'hedge', knobs: { trees: 0.6, flowers: 0.25 } }, { type: 'wall', kind: 'drystone' }],
    verge: { umbels: 0.7, lush: 0.6, dry: 0.2 },
    ground: ['#58782f', '#7d8c3c', '#3f5d28'], gate: 'stone', grid: false,
    sky: ['#5a88cc', '#d3dee8'],
  },
  tuscan: {
    name: 'Tuscan white road',
    desc: 'Strada bianca: pale limestone gravel with loose stones on the crown, packed wheel tracks, dust-dry verges and low rubble walls.',
    lane: { kind: 'gravel', knobs: { width: 3.8, surface: '#cfc4ae', surface2: '#ece6d8', soil: '#a99376', crownGrass: 0.08, edgeWear: 0.8, rutDepth: 0.04, puddles: 0.05, verge: 0.6, vergeRise: 0.05, bank: 1.6, follow: 18, grain: 0.6, dust: 0.6, ripples: 0.15 } },
    laneSides: { type: 'wall', kind: 'rubble', knobs: { height: 0.75, span: 0.3 } },
    fields: [{ type: 'wall', kind: 'rubble', knobs: { span: 0.3 } }, { type: 'fence', kind: 'postrail', knobs: { wood: '#9a8d78', weather: 0.85 } }],
    verge: { dry: 0.9, lush: 0.35, umbels: 0.15, nettles: 0.05, vergeColour: '#8b8a45', strawColour: '#c2ab72' },
    ground: ['#8e8f4a', '#b5a464', '#6e7a3a'], gate: 'wood', grid: false,
    sky: ['#4f86d6', '#e6dcc8'],
  },
  dales: {
    name: 'Yorkshire Dales walls',
    desc: 'Grey limestone walls with through-stones and cock-and-hen coping running up the fellsides; a cattle grid where the lane meets the moor.',
    lane: { kind: 'tarmac', knobs: { width: 3.0, surface: '#47484a', surface2: '#7d7f80', crownGrass: 0.3, edgeWear: 0.6, verge: 0.6, vergeRise: 0.08, bank: 1.0 } },
    laneSides: { type: 'wall', kind: 'dales', knobs: {} },
    fields: [{ type: 'wall', kind: 'dales' }, { type: 'wall', kind: 'dales', knobs: { collapses: 0.3 } }],
    verge: { umbels: 0.2, lush: 0.4, dry: 0.35, nettles: 0.45 },
    ground: ['#5c7a36', '#7f8a48', '#4a6630'], gate: 'stone', grid: true,
    sky: ['#6c8fbf', '#d6dde3'],
  },
  boreen: {
    name: 'Irish boreen',
    desc: 'A single-track lane, mostly grass down the middle, between gappy field-stone walls topped with fuchsia and bramble.',
    lane: { kind: 'dirt', knobs: { width: 2.5, surface: '#5d5240', surface2: '#837867', crownGrass: 1, rutDepth: 0.07, puddles: 0.6, verge: 0.3, vergeRise: 0.15, bank: 0.8, sink: 0.6, bankSlope: 1.3 } },
    laneSides: 'irishField',
    fields: [{ type: 'hedge', kind: 'hedge', knobs: { flowers: 0.55, flower: '#c42c54', leaf: '#35512a', height: 2.2, trees: 0.3 } }, 'irishField', 'irishLace'],
    verge: { lush: 0.8, nettles: 0.5, umbels: 0.25, dry: 0.1 },
    ground: ['#4f7a2c', '#6f8f36', '#3a6326'], gate: 'wood', grid: false,
    sky: ['#7b93b3', '#d9dfe2'],
  },
  alpine: {
    name: 'Alpine track',
    desc: 'A stony track climbing a meadow, deep wheel ruts and puddles, larch post-and-rail fences and barbed wire.',
    lane: { kind: 'gravel', knobs: { width: 3.0, surface: '#8b8478', surface2: '#b5ada0', soil: '#6a5b48', crownGrass: 0.7, rutDepth: 0.09, puddles: 0.45, bumps: 0.035, maxGrade: 0.2, follow: 8, edgeWear: 0.9, grain: 0.9, verge: 0.4, bank: 1.6, bankSlope: 1.0, drains: 0.6 } },
    laneSides: { type: 'fence', kind: 'postrail', knobs: { wood: '#7b6a55', rails: 2, weather: 0.6, spacing: 2.8 } },
    fields: [{ type: 'fence', kind: 'barbed' }, 'swiss', { type: 'fence', kind: 'postrail', knobs: { wood: '#7b6a55', rails: 2 } }],
    verge: { lush: 0.5, umbels: 0.5, dry: 0.3, flowerColour: '#f5f1ea' },
    ground: ['#5f8a34', '#86973f', '#4a7030'], gate: 'wood', grid: true,
    sky: ['#3f7fdc', '#d7e3ee'],
  },
  japan: {
    name: 'Japanese country road',
    desc: 'A narrow asphalt road with white edge lines and a concrete gutter, trimmed tea hedges along it, bamboo fences between the fields.',
    lane: { kind: 'tarmac', knobs: { width: 3.6, surface: '#45464a', surface2: '#77787a', lines: 0.9, gutter: 1, crownGrass: 0.02, edgeWear: 0.15, patches: 0.25, potholes: 0.02, verge: 0.5, vergeRise: 0.03, bank: 1.4, shoulder: 0.45 } },
    laneSides: { type: 'hedge', kind: 'hedge', knobs: { height: 1.15, width: 0.95, ragged: 0.08, laid: 0, trees: 0.12, leaf: '#2c4a26', leaf2: '#456b2c', flowers: 0 } },
    fields: [{ type: 'fence', kind: 'wattle', knobs: { wood: '#b3a57a', weather: 0.3 } }, { type: 'none' }],
    verge: { lush: 0.4, umbels: 0.05, nettles: 0.05, dry: 0.15, tufts: 0.5, flood: 1 },
    ground: ['#5d8436', '#86a346', '#4b7030'], gate: 'wood', grid: false,
    sky: ['#6d9ad6', '#e4e9ee'],
  },
  onyro: {
    name: 'Onyro path',
    desc: 'A pale pearl path with glowing edges, rounded pastel stone walls with light in their joints, soft lavender fields.',
    lane: { kind: 'pearl', knobs: { width: 2.8, glow: 1.4, sheen: 0.9, surface: '#f4eaf1', soil: '#e7d8ea', glowColour: '#ffd3ef', verge: 0.8, vergeRise: 0.06, motes: 0.5 } },
    laneSides: { type: 'wall', kind: 'pearl', knobs: { glow: 0.9 } },
    fields: [{ type: 'hedge', kind: 'hedge', knobs: { leaf: '#b7a6d6', leaf2: '#e7bfd6', flower: '#fff3f8', flowers: 0.5, glow: 0.25, glowColour: '#ffd3ef', ragged: 0.3, trees: 0.4 } }, { type: 'wall', kind: 'pearl', knobs: { glow: 0.7 } }],
    verge: { vergeColour: '#b9c6a6', strawColour: '#e8d7e2', flowerColour: '#fff6fb', nettleColour: '#a39cc6', lush: 0.6, umbels: 0.6, dry: 0.5 },
    ground: ['#93c4a4', '#c1a6e2', '#7fb595'], gate: 'wood', grid: false, exposure: 0.85,
    sky: ['#b3a9e6', '#f6dcea'],
  },
};

// a short name for any set of lane knobs, from what stands out
export function autoName(kind, k) {
  const d = { ...laneKnobs }, parts = [];
  const def = key => (kindDefaults[kind] && key in kindDefaults[kind]) ? kindDefaults[kind][key] : d[key].default;
  if (k.width < 2.6) parts.push('narrow'); else if (k.width > 4.2) parts.push('wide');
  if (k.sink > 0.8) parts.push('sunken');
  if (k.crownGrass > 0.7) parts.push('green-centred');
  if (k.rutDepth > 0.08) parts.push('rutted');
  if (k.puddles > 0.5 || k.wetness > 0.5) parts.push('wet');
  if (k.edgeWear > 0.75 && kind === 'tarmac') parts.push('crumbling');
  if (k.glow > 0.5) parts.push('glowing');
  const noun = { tarmac: 'lane', gravel: 'white road', dirt: 'track', cobble: 'cobbled street', field: 'field track', pearl: 'pearl path' }[kind];
  return (parts.slice(0, 3).join(' ') + ' ' + noun).trim().replace(/^./, c => c.toUpperCase());
}
export { laneKnobs, wallKnobs };
