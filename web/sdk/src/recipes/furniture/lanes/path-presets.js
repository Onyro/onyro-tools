// path-presets.js: twenty dirt roads and paths, in the same shape as lane-presets.js. Data only.
//   lane: createLane kind + knobs;  sides: a wall-presets.js id, 'none', or { type: 'hedge' | 'fence', kind, knobs }
//   fields: list of the same, used in turn for field boundaries;  verge: createVerge knobs;  ground: three field colours
//   ford: true puts a ford on the lane;  grid: a cattle grid;  sky: zenith and horizon
const hedge = (knobs = {}) => ({ type: 'hedge', kind: 'hedge', knobs });
const fence = (kind, knobs = {}) => ({ type: 'fence', kind, knobs });
const GREEN = ['#58782f', '#7d8c3c', '#3f5d28'], SKY = ['#5a88cc', '#d3dee8'];

export const pathPresets = {
  farmTrack: {
    name: 'Farm track', desc: 'Two bare wheel strips with a raised grass ridge between them, tufts creeping in from the edges.',
    lane: { kind: 'field', knobs: { width: 2.6, crownGrass: 1 } },
    sides: hedge({ trees: 0.4 }), fields: [hedge(), 'cotswold'], verge: { umbels: 0.5 }, ground: GREEN, sky: SKY, gate: 'wood',
  },
  ruttedMud: {
    name: 'Rutted mud track', desc: 'Deep wheel ruts full of standing water, churned brown mud and tread marks.',
    lane: { kind: 'dirt', knobs: { width: 3.2, rutDepth: 0.16, puddles: 0.85, crownGrass: 0.6, bumps: 0.04, wetness: 0.3 } },
    sides: fence('postrail', { broken: 0.25 }), fields: [fence('barbed')], verge: { lush: 0.7, nettles: 0.5 }, ground: GREEN, sky: ['#77879e', '#d0d6db'], gate: 'wood',
  },
  dustRoad: {
    name: 'Dry dust road', desc: 'Pale powdery surface with soft edges, dust drifted onto the verges, washboard ripples.',
    lane: { kind: 'gravel', knobs: { width: 4, surface: '#d2c19c', surface2: '#e8dcc0', soil: '#c4ae86', dust: 0.9, ripples: 0.3, rutDepth: 0.03, crownGrass: 0.05, puddles: 0 } },
    sides: 'none', fields: [fence('postrail', { wood: '#9a8d78', weather: 0.9 })], verge: { dry: 0.95, lush: 0.3, vergeColour: '#8f8a4a', strawColour: '#c9b47c' },
    ground: ['#9a9350', '#c0ab6c', '#7a7a40'], sky: ['#4f86d6', '#e6dcc8'], gate: 'wood',
  },
  holloway: {
    name: 'Sunken holloway', desc: 'Worn metres below the fields, steep banks, roots across the path, trees meeting overhead.',
    lane: { kind: 'dirt', knobs: { width: 2.4, sink: 2.2, bankSlope: 1.8, bank: 0.6, verge: 0.2, roots: 0.7, litter: 0.6, crownGrass: 0.4, puddles: 0.3, surface: '#55432f' } },
    sides: hedge({ height: 2.6, trees: 1.0, ragged: 0.8 }), fields: [hedge({ trees: 0.6 })], verge: { lush: 0.8, nettles: 0.6, umbels: 0.2 },
    ground: ['#4c6e2a', '#6b8034', '#36552a'], sky: SKY, gate: 'wood',
  },
  loggingRoad: {
    name: 'Forest logging road', desc: 'Wide gravel and mud, heavy tyre ruts, bark chips on the edges, wet patches.',
    lane: { kind: 'gravel', knobs: { width: 4.5, surface: '#6d6153', surface2: '#8d8476', soil: '#4e4134', rutDepth: 0.12, puddles: 0.5, litter: 0.35, litterColour: '#6a4a2c', bumps: 0.03, edgeWear: 0.9 } },
    sides: hedge({ height: 3.2, width: 2.2, trees: 1.0, ragged: 0.9, laid: 0 }), fields: [hedge({ height: 3.2, trees: 1.0, laid: 0 })], verge: { lush: 0.6, nettles: 0.4 },
    ground: ['#3f5e28', '#58702e', '#2f4a22'], sky: ['#6d8fb8', '#d2dbe2'], gate: 'wood',
  },
  /*
 * the woodland footpath for a rainforest: a narrow trodden earth trail, roots and leaf litter across it,
 * edges that fade into the floor, damp; no hedge or verge (the jungle's own carpets come up to it, kept off its corridor by the carpets' clearing strokes)
 */
  junglePath: {
    name: 'Jungle path', desc: 'A narrow winding trail of trodden red-brown earth, roots and leaf litter across it, damp, its edges fading into the forest floor.',
    lane: { kind: 'dirt', knobs: { width: 1.25, widthVar: 0.25, tracks: 1, trackWidth: 0.45, meander: 0.5, roots: 1, litter: 1, litterColour: '#5a3a1e', crownGrass: 0, shoulder: 0.45, verge: 0.4, vergeRise: 0.02, bank: 0.25, rutDepth: 0.02, surface: '#4e3424', surface2: '#6e4e34', soil: '#3e2a1c', puddles: 0.2, wetness: 0.35, bumps: 0.04, edgeWear: 1, potholes: 0, grain: 0.7, colourVar: 0.7, verges: 0 } },
    sides: 'none', fields: [], verge: { lush: 0.9, nettles: 0, tufts: 0.3, umbels: 0 },
    ground: ['#2f4a22', '#3f5e28', '#26401c'], sky: ['#6d8fb8', '#d2dbe2'],
  },
  woodlandPath: {
    name: 'Woodland footpath', desc: 'A narrow packed-earth path wandering between trees, roots across it, leaf litter.',
    lane: { kind: 'dirt', knobs: { width: 0.9, tracks: 1, trackWidth: 0.3, meander: 0.4, roots: 0.8, litter: 0.9, crownGrass: 0, shoulder: 0.3, verge: 1.6, vergeRise: 0.03, bank: 0.6, rutDepth: 0.03, surface: '#5a4634', puddles: 0.1 } },
    sides: hedge({ height: 2.2, width: 1.2, trees: 1.0, ragged: 0.6, laid: 0 }), fields: [hedge({ height: 3, trees: 1.0, laid: 0 })], verge: { lush: 0.5, nettles: 0.4, tufts: 0.5 },
    ground: ['#46602a', '#5f6e30', '#33482a'], sky: SKY, gate: 'wood',
  },
  // the forest path in three styles, one recipe: a trodden track 1.6 m wide through trees, sides 'none', roots crossing, leaf litter thinning toward the middle, ground kept low beside it
  forestMud: {
    name: 'Forest path, muddy', desc: 'A trodden forest path of dark wet mud: foot and wheel ruts holding puddles that mirror the canopy, roots crossing, leaf litter at the edges.',
    lane: { kind: 'dirt', knobs: { width: 1.7, tracks: 2, trackWidth: 0.32, rutSpread: 0.55, meander: 0.35, rutDepth: 0.11, puddles: 0.9, wetness: 0.5, roots: 0.75, litter: 0.75, litterColour: '#5e3d1f', crownGrass: 0.05, shoulder: 0.35, verge: 1.1, vergeRise: 0.04, bank: 0.5, bumps: 0.03, surface: '#3c2f23', surface2: '#5a4b3a', soil: '#34281d', follow: 8 } },
    sides: 'none', fields: [], verge: { lush: 0.7, nettles: 0.2, tufts: 0.5 }, ground: ['#3d5a26', '#52652c', '#2b4220'], sky: ['#7f93a8', '#cdd5da'], gate: 'wood',
  },
  forestSlush: {
    name: 'Forest path, slushy', desc: 'A forest path in the thaw or after days of rain: grey-brown churned slush, meltwater films in the dips, wet roots, dark soaked edges.',
    lane: { kind: 'dirt', knobs: { width: 1.8, tracks: 2, trackWidth: 0.34, rutSpread: 0.55, meander: 0.35, rutDepth: 0.08, puddles: 0.45, wetness: 0.7, slush: 0.9, roots: 0.6, litter: 0.45, litterColour: '#6b5238', crownGrass: 0.03, shoulder: 0.4, verge: 1.1, vergeRise: 0.04, bank: 0.5, bumps: 0.035, surface: '#4a413a', surface2: '#6e6760', soil: '#403831', follow: 8 } },
    sides: 'none', fields: [], verge: { lush: 0.5, nettles: 0.1, tufts: 0.4, dry: 0.3 }, ground: ['#4a5a3a', '#5c6540', '#37472c'], sky: ['#8c9aa8', '#d4d9dc'], gate: 'wood',
  },
  forestDirt: {
    name: 'Forest path, dry dirt', desc: 'A dry, packed-earth forest path trodden bare: compacted centre, faint foot ruts, roots crossing, leaf litter thinning toward the middle.',
    lane: { kind: 'dirt', knobs: { width: 1.5, tracks: 2, trackWidth: 0.3, rutSpread: 0.5, meander: 0.4, rutDepth: 0.04, puddles: 0, wetness: 0, roots: 0.85, litter: 0.9, litterColour: '#7a4c24', crownGrass: 0.04, shoulder: 0.3, verge: 1.2, vergeRise: 0.03, bank: 0.4, dust: 0.15, bumps: 0.025, surface: '#6e5a43', surface2: '#8c7a62', soil: '#5a4936', follow: 8 } },
    sides: 'none', fields: [], verge: { lush: 0.45, nettles: 0.15, tufts: 0.5, dry: 0.4 }, ground: ['#4f6a2b', '#6b7633', '#3a5226'], sky: ['#6d8fb8', '#d2dbe2'], gate: 'wood',
  },
  moorlandPath: {
    name: 'Moorland path', desc: 'Peat-black and braided where walkers dodge the bog, stone flags laid over the wettest stretches.',
    lane: { kind: 'field', knobs: { width: 3.2, tracks: 3, trackWidth: 0.3, meander: 0.6, slabs: 0.85, surface: '#2e2620', soil: '#2e2620', surface2: '#7b7466', puddles: 0.6, crownGrass: 1, rutDepth: 0.06 } },
    sides: 'none', fields: ['dales'], verge: { dry: 0.6, lush: 0.2, vergeColour: '#77723f', strawColour: '#a39466', umbels: 0 },
    ground: ['#6b6b3c', '#8a7a4a', '#4f5530'], sky: ['#7a8ca6', '#d5d8db'], gate: 'stone',
  },
  laterite: {
    name: 'Red laterite road', desc: 'Rust-red earth against green verges, rain-cut gullies down the camber.',
    lane: { kind: 'dirt', knobs: { width: 4, surface: '#9c4a26', surface2: '#c0683a', soil: '#8a3f20', gullies: 0.6, rutDepth: 0.08, crownGrass: 0.2, puddles: 0.15 } },
    sides: 'none', fields: [fence('barbed', { wood: '#6d5a44' })], verge: { lush: 0.8, vergeColour: '#4f7a26' },
    ground: ['#4a7a2a', '#6b9234', '#355e22'], sky: ['#5d8fd2', '#e2e4dc'], gate: 'wood',
  },
  washboard: {
    name: 'Washboard desert track', desc: 'Hard pale ground with regular ripples across the road, loose stones, faint tyre lines.',
    lane: { kind: 'gravel', knobs: { width: 5, surface: '#c9b28c', surface2: '#ddc9a5', soil: '#bba37e', ripples: 1, dust: 0.6, rutDepth: 0.02, crownGrass: 0, edgeWear: 1, puddles: 0, verge: 0.3, vergeRise: 0.02 } },
    sides: 'none', fields: [], verge: { dry: 1, lush: 0.1, tufts: 0.25, tuftHeight: 0.35, vergeColour: '#8d8150', strawColour: '#b9a171', umbels: 0, nettles: 0 },
    ground: ['#b49a6c', '#c8ad7a', '#9a865c'], sky: ['#3f7fd8', '#e9dcc4'], gate: 'wood',
  },
  sandyTrack: {
    name: 'Sandy dune track', desc: 'Soft sand with no real edges, deep shapeless ruts, marram grass.',
    lane: { kind: 'dirt', knobs: { width: 3, surface: '#d8c49a', surface2: '#e9dbb8', soil: '#d8c49a', rutDepth: 0.12, bumps: 0.05, edgeWear: 1, shoulder: 1.0, crownGrass: 0.1, puddles: 0, dust: 0.7 } },
    sides: fence('postrail', { wood: '#9b9183', weather: 1, broken: 0.4, rails: 1 }), fields: [], verge: { dry: 0.8, lush: 0.4, vergeColour: '#7f8a4c', strawColour: '#c9b98a', tuftHeight: 0.7 },
    ground: ['#b8ab78', '#d1c28f', '#8f8f55'], sky: ['#5f93d6', '#e7e8e2'], gate: 'wood',
  },
  snowTrack: {
    name: 'Snow track', desc: 'Packed snow with slush and mud in the wheel tracks, walls under snow.',
    lane: { kind: 'gravel', knobs: { width: 3.2, snow: 0.85, puddles: 0.3, surface: '#6f6a62', rutDepth: 0.05 } },
    sides: 'dales', fields: ['dales'], verge: { tufts: 0.3, umbels: 0 }, wallSnow: 0.8,
    ground: ['#7b8466', '#8f9474', '#62704f'], sky: ['#8ea2bf', '#e4e8ec'], gate: 'stone',
  },
  bridleway: {
    name: 'Bridleway', desc: 'A hoof-churned centre line through grass, horseshoe prints in the mud.',
    lane: { kind: 'dirt', knobs: { width: 2.2, tracks: 1, trackWidth: 0.5, hooves: 0.9, rutDepth: 0.05, puddles: 0.4, crownGrass: 0.2 } },
    sides: hedge({ trees: 0.5 }), fields: [hedge(), fence('postrail')], verge: { lush: 0.7, umbels: 0.5 }, ground: GREEN, sky: SKY, gate: 'wood',
  },
  sheepTrail: {
    name: 'Sheep trails', desc: 'Very narrow trodden lines following the slope, several running side by side.',
    lane: { kind: 'field', knobs: { width: 3.0, tracks: 3, trackWidth: 0.16, meander: 0.9, rutDepth: 0.06, rutSpread: 0.9, crownGrass: 1, shoulder: 0.1, verge: 0.1, bank: 0.5, vergeRise: 0 } },
    sides: 'none', fields: ['dales'], verge: { tufts: 0.3, umbels: 0.1 }, ground: ['#5c7a36', '#7f8a48', '#4a6630'], sky: ['#6c8fbf', '#d6dde3'], gate: 'stone',
  },
  droveRoad: {
    name: 'Old drove road', desc: 'A grass corridor fifteen metres wide between walls, faint tracks wandering inside.',
    lane: { kind: 'field', knobs: { width: 14, rutSpread: 2.5, tracks: 3, trackWidth: 0.4, meander: 0.5, verge: 0.5, shoulder: 0.1, widthVar: 0.25, crownGrass: 1 } },
    sides: 'cotswold', fields: ['cotswold', hedge()], verge: { umbels: 0.4 }, ground: GREEN, sky: SKY, gate: 'stone',
  },
  switchback: {
    name: 'Mountain switchback track', desc: 'A stony track cut into the slope with a bank below, loose stones and stone cross-drains.',
    lane: { kind: 'gravel', knobs: { width: 3.2, maxGrade: 0.25, follow: 5, bankSlope: 1.4, drains: 0.8, surface: '#8a8378', surface2: '#aaa294', soil: '#6a5b48', rutDepth: 0.06, crownGrass: 0.4, bumps: 0.035, grain: 1, edgeWear: 0.9 } },
    sides: 'none', fields: [fence('barbed')], verge: { lush: 0.5, umbels: 0.5 }, ground: ['#5f8a34', '#86973f', '#4a7030'], sky: ['#3f7fdc', '#d7e3ee'], gate: 'wood',
  },
  orchardTrack: {
    name: 'Orchard track', desc: 'A straight grassy track with mown stripes between rows of fruit trees in blossom.',
    lane: { kind: 'field', knobs: { width: 3.2, mown: 1, crownGrass: 1, rutDepth: 0.04 } },
    sides: hedge({ height: 1.5, width: 1.0, ragged: 0.25, trees: 1.0, laid: 0, flowers: 0.6, flower: '#f6eef0' }), fields: [hedge({ height: 1.4, width: 1.0, ragged: 0.2, trees: 1.0, laid: 0, flowers: 0.6, flower: '#f6eef0' })],
    verge: { lush: 0.4, tufts: 0.4 }, ground: ['#5e8a32', '#7c9a3c', '#4a7428'], sky: SKY, gate: 'wood',
  },
  paddyBund: {
    name: 'Rice-paddy bund path', desc: 'A narrow raised earth dyke with flooded paddies on both sides.',
    lane: { kind: 'field', knobs: { width: 1.4, sink: -0.6, bank: 0.6, bankSlope: 1.2, verge: 0.2, vergeRise: 0, shoulder: 0.1, tracks: 1, trackWidth: 0.3, crownGrass: 1, puddles: 0.2 } },
    sides: 'none', fields: [], verge: { flood: 1, tufts: 0.4, umbels: 0, nettles: 0, vergeColour: '#5f8a34' },
    ground: ['#5d8436', '#86a346', '#4b7030'], sky: ['#6d9ad6', '#e4e9ee'], gate: 'wood',
  },
  patchedTrack: {
    name: 'Patched and repaired track', desc: 'Hardcore, brick rubble and old tarmac chunks tipped into the potholes.',
    lane: { kind: 'dirt', knobs: { width: 3.2, rubble: 0.8, puddles: 0.5, surface: '#5e5446', rutDepth: 0.08, crownGrass: 0.5 } },
    sides: fence('postrail', { broken: 0.35 }), fields: [fence('barbed', { broken: 0.4 })], verge: { nettles: 0.6, lush: 0.6 }, ground: GREEN, sky: ['#7f8ea4', '#d5d9dd'], gate: 'wood',
  },
  ford: {
    name: 'Ford crossing', desc: 'The track runs down into a stream bed and out again, wet stones and mud on both banks.',
    lane: { kind: 'dirt', knobs: { width: 3, puddles: 0.5, crownGrass: 0.5, rutDepth: 0.07 } },
    sides: hedge({ trees: 0.6 }), fields: [hedge(), 'cotswold'], verge: { lush: 0.8 }, ford: true, ground: GREEN, sky: SKY, gate: 'wood',
  },
  onyroDust: {
    name: 'Onyro dream path', desc: 'Soft glowing pastel dust, petals and light motes settled in the ruts.',
    lane: { kind: 'dirt', knobs: { width: 2.8, surface: '#e9d3df', surface2: '#fff1f6', soil: '#dcc6dc', motes: 0.9, dust: 0.5, glowColour: '#ffd3ef', crownGrass: 0.3, puddles: 0.2, rutDepth: 0.05 } },
    sides: { type: 'wall', kind: 'pearl', knobs: { glow: 0.9 } }, fields: [hedge({ leaf: '#b7a6d6', leaf2: '#e7bfd6', flower: '#fff3f8', flowers: 0.5, glow: 0.25, glowColour: '#ffd3ef', ragged: 0.3, trees: 0.4 })],
    verge: { vergeColour: '#b9c6a6', strawColour: '#e8d7e2', flowerColour: '#fff6fb', nettleColour: '#a39cc6', lush: 0.6, umbels: 0.6, dry: 0.5 },
    ground: ['#93c4a4', '#c1a6e2', '#7fb595'], sky: ['#b3a9e6', '#f6dcea'], exposure: 0.85, gate: 'wood',
  },
};
