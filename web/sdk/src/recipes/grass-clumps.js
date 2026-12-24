// grass-clumps.js: THE GRASS-CLUMP ENGINE as data. One engine, six ornamental grasses as presets. A clump is one botany head of type `grassclump` (botany/blooms.js HEADS.grassclump), so it is a real head of the carpet's flower member (carpet-members.js flowerMember: CLUMP mode, the whole clump bends with the wind by height squared, a grass card far) and reaches the brush, the Library and every carpet as a flower member. crown the crown's radius (m): blades and culms rise from a disc a few cm across sink how far below the ground the blades are rooted (m), so none float blades leaf blades a clump; leafH foliage height (m); bladeW half width at the root (m); fold the V along the midrib (0 flat.. 1 deep); taper (tip width x) rise the blades' elevation at the centre and riseEdge at the crown's edge (radians from flat): the habit (upright 1.3.. arching 0.4) arch how far the long blades curl over; lenVar the length spread; dry share of dead blades (dryCol) culms [min, max] flowering stems; culmH their height (m); culmLean their outward lean (radians); culmNod how far they nod at the top; bend the wind's reach (stiff 0.3.. supple 1) panicle the seed head, a plume (HEADS.plume): size (m long), width (x size), branches, per (florets a branch), florR (m), droop (0 upright.. 1 a pony tail) seasons colours per season: leaf, leaf2 (tips), culm, panicle, panicle2, dryCol Every species keeps its real habit: upright plumes (feather reed, switchgrass), fine flowing (Mexican feather), airy heads over a low mound (moor grass), an arching fountain with bottlebrushes (fountain grass), a mound under a cloud of panicles (tufted hair grass). Pure data, no imports: botany/blooms.js reads it.

export const GRASS_CLUMP_KNOBS = {
  crown: { type: 'number', min: 0.03, max: 0.3, unit: 'm', tier: 'more', desc: 'radius of the crown the blades fan from', words: ['crown', 'base'] },
  sink: { type: 'number', min: 0, max: 0.06, unit: 'm', tier: 'expert', desc: 'how far below the ground the blades are rooted', words: [] },
  blades: { type: 'number', min: 8, max: 90, tier: 'essential', desc: 'leaf blades a clump', words: ['dense', 'sparse', 'thick clump'] },
  leafH: { type: 'number', min: 0.1, max: 1.2, unit: 'm', tier: 'essential', desc: 'height of the foliage', words: ['tall foliage', 'low mound'] },
  bladeW: { type: 'number', min: 0.0008, max: 0.01, unit: 'm', tier: 'more', desc: 'half width of a blade at its root', words: ['fine', 'broad', 'thread-like'] },
  fold: { type: 'number', min: 0, max: 1, tier: 'more', desc: 'the V fold along the midrib', words: ['folded'] },
  rise: { type: 'number', min: 0.3, max: 1.5, tier: 'essential', desc: 'how upright the centre blades stand (radians)', words: ['upright', 'arching'] },
  riseEdge: { type: 'number', min: 0.1, max: 1.5, tier: 'more', desc: 'how upright the edge blades stand: lower is a fountain', words: ['fountain', 'mound'] },
  arch: { type: 'number', min: 0, max: 2, tier: 'more', desc: 'how far long blades curl over', words: ['weeping', 'flowing'] },
  dry: { type: 'number', min: 0, max: 0.6, tier: 'more', desc: 'share of dead dry blades', words: ['dry', 'winter'] },
  culmH: { type: 'number', min: 0.2, max: 2.2, unit: 'm', tier: 'essential', desc: 'height of the flowering stems', words: ['tall plumes'] },
  culmLean: { type: 'number', min: 0, max: 0.8, tier: 'more', desc: 'outward lean of the flowering stems', words: ['spreading'] },
  bend: { type: 'number', min: 0.1, max: 1.2, tier: 'more', desc: 'how far the wind bends the clump', words: ['stiff', 'supple', 'swaying'] },
};

/* the six; colours are albedos in sRGB hex, seasons the colour of the clump through the year (summer the default) */
export const GRASS_CLUMPS = [
  { key: 'feather-reed', name: 'Feather reed grass', latin: 'Calamagrostis x acutiflora', habit: 'upright plumes',
    tags: ['feather reed grass', 'calamagrostis', 'karl foerster', 'upright grass', 'plumes', 'vertical'],
    note: 'Stiff upright stems with narrow wheat-coloured plumes standing straight over a clump of green blades.',
    h: { crown: 0.11, sink: 0.02, blades: 34, leafH: 0.6, bladeW: 0.0045, fold: 0.4, taper: 0.15, rise: 1.3, riseEdge: 0.95, arch: 0.7, lenVar: 0.3, dry: 0.08,
      culms: [10, 13], culmH: 1.55, culmLean: 0.06, culmNod: 0, bend: 0.35,
      panicle: { size: 0.3, width: 0.06, branches: 16, per: 3, florR: 0.0055, droop: 0.02 } },
    seasons: { summer: { leaf: '#4f6e32', leaf2: '#7f9a4c', culm: '#a89a5a', panicle: '#c9ad74', panicle2: '#e2cf9a', dryCol: '#b8a46a' },
      early: { leaf: '#4a6c30', leaf2: '#78984a', culm: '#8a8a58', panicle: '#a8807a', panicle2: '#c8a49a', dryCol: '#b0a068' },
      autumn: { leaf: '#9a8a48', leaf2: '#c0aa64', culm: '#c4ac70', panicle: '#d6bc84', panicle2: '#ecdcac', dryCol: '#c8b47c' } } },
  { key: 'mexican-feather', name: 'Mexican feather grass', latin: 'Nassella tenuissima', habit: 'fine flowing', from: 'feather-grass',
    tags: ['mexican feather grass', 'nassella', 'stipa tenuissima', 'pony tails', 'feather grass', 'fine grass', 'flowing'],
    note: 'A soft fountain of thread-fine blades and blonde hair-like heads that flow with the lightest air.',
    h: { crown: 0.07, sink: 0.015, blades: 48, leafH: 0.42, bladeW: 0.0011, fold: 0.15, taper: 0.3, rise: 1.25, riseEdge: 0.6, arch: 1.5, lenVar: 0.35, dry: 0.12,
      culms: [10, 14], culmH: 0.58, culmLean: 0.35, culmNod: 1.0, bend: 1.0,
      panicle: { size: 0.22, width: 0.08, branches: 10, per: 3, florR: 0.004, droop: 0.9 } },
    seasons: { summer: { leaf: '#8fa45a', leaf2: '#b8c27a', culm: '#b8b080', panicle: '#d9c48c', panicle2: '#efe3b8', dryCol: '#c8b67c' },
      autumn: { leaf: '#b8a868', leaf2: '#d6c890', culm: '#c8b888', panicle: '#e0cc94', panicle2: '#f2e8c4', dryCol: '#d2c08a' } } },
  { key: 'moor', name: 'Purple moor grass', latin: 'Molinia caerulea', habit: 'airy heads over a low mound', from: 'moor-grass',
    tags: ['purple moor grass', 'molinia', 'moor grass', 'see-through grass', 'airy', 'transparent'],
    note: 'A low mound of green blades with tall see-through stems carrying narrow purple heads, all golden in autumn.',
    h: { crown: 0.1, sink: 0.02, blades: 36, leafH: 0.38, bladeW: 0.0035, fold: 0.35, taper: 0.15, rise: 1.05, riseEdge: 0.55, arch: 1.0, lenVar: 0.3, dry: 0.06,
      culms: [8, 12], culmH: 1.3, culmLean: 0.14, culmNod: 0.12, bend: 0.7,
      panicle: { size: 0.34, width: 0.1, branches: 12, per: 3, florR: 0.0028, droop: 0.15 } },
    seasons: { summer: { leaf: '#4e6c34', leaf2: '#7a9450', culm: '#8a8458', panicle: '#5e4a64', panicle2: '#8c7a86', dryCol: '#a89a60' },
      autumn: { leaf: '#c49a48', leaf2: '#dcb868', culm: '#c8a858', panicle: '#b89458', panicle2: '#d8bc84', dryCol: '#c8a860' } } },
  { key: 'fountain', name: 'Fountain grass', latin: 'Pennisetum alopecuroides', habit: 'arching fountain, bottlebrush plumes',
    tags: ['fountain grass', 'pennisetum', 'bottlebrush', 'foxtail', 'arching grass', 'mound'],
    note: 'An arching fountain of blades with soft bottlebrush plumes, cream to pink, nodding out from the centre.',
    h: { crown: 0.12, sink: 0.02, blades: 40, leafH: 0.5, bladeW: 0.0035, fold: 0.4, taper: 0.15, rise: 1.05, riseEdge: 0.35, arch: 1.6, lenVar: 0.3, dry: 0.08,
      culms: [10, 14], culmH: 0.75, culmLean: 0.4, culmNod: 0.45, bend: 0.75,
      panicle: { size: 0.13, width: 0.12, branches: 30, per: 1, florR: 0.0075, droop: 0.3 } },
    seasons: { summer: { leaf: '#4c6e34', leaf2: '#7c9a50', culm: '#9a9a6a', panicle: '#c8b4a4', panicle2: '#e6d8cc', dryCol: '#b0a068' },
      autumn: { leaf: '#c09848', leaf2: '#d8b868', culm: '#bca070', panicle: '#b8a890', panicle2: '#d8ccb4', dryCol: '#c4a864' } } },
  { key: 'switch', name: 'Switchgrass', latin: 'Panicum virgatum', habit: 'upright vase, misty panicles',
    tags: ['switchgrass', 'panicum', 'prairie grass', 'upright grass', 'misty', 'blue grass'],
    note: 'An upright vase of blue-green blades under a reddish mist of fine open panicles; gold and red in autumn.',
    h: { crown: 0.13, sink: 0.02, blades: 40, leafH: 0.9, bladeW: 0.0055, fold: 0.35, taper: 0.12, rise: 1.36, riseEdge: 1.15, arch: 0.35, lenVar: 0.25, dry: 0.05,
      culms: [10, 13], culmH: 1.45, culmLean: 0.07, culmNod: 0.05, bend: 0.45,
      panicle: { size: 0.36, width: 0.2, branches: 14, per: 5, florR: 0.0024, droop: 0.1 } },
    seasons: { summer: { leaf: '#5e8270', leaf2: '#8aa490', culm: '#8a8a66', panicle: '#9a7272', panicle2: '#c4aaa0', dryCol: '#a89a64' },
      autumn: { leaf: '#c49a3c', leaf2: '#b8643c', culm: '#b89058', panicle: '#b89a70', panicle2: '#d8c098', dryCol: '#c4a058' } } },
  { key: 'tufted-hair', name: 'Tufted hair grass', latin: 'Deschampsia cespitosa', habit: 'mound under a cloud of panicles',
    tags: ['tufted hair grass', 'deschampsia', 'hair grass', 'cloud', 'mound', 'shade grass'],
    note: 'A dense dark-green mound under a shimmering cloud of fine panicles, silvery to gold.',
    h: { crown: 0.1, sink: 0.015, blades: 50, leafH: 0.28, bladeW: 0.0014, fold: 0.5, taper: 0.2, rise: 1.0, riseEdge: 0.4, arch: 1.2, lenVar: 0.3, dry: 0.1,
      culms: [10, 13], culmH: 0.8, culmLean: 0.3, culmNod: 0.15, bend: 0.8,
      panicle: { size: 0.28, width: 0.38, branches: 12, per: 4, florR: 0.0028, droop: 0.25 } },
    seasons: { summer: { leaf: '#2f4a24', leaf2: '#4e6a34', culm: '#a89c70', panicle: '#b4a880', panicle2: '#dcd2a8', dryCol: '#a49464' },
      autumn: { leaf: '#5a6a34', leaf2: '#8a8a48', culm: '#c4b07a', panicle: '#cab47a', panicle2: '#e8dca8', dryCol: '#c0aa70' } } },
  /*
 * the field crops and the hay meadow's grasses as clumps of this table
 * (C12: no new builder). A crop plant is a few tillers (culms) over its flag leaves, its ear the plume made dense and narrow of plump grains (petal 'grain'); barley's long awns (panicle.awn, HEADS.plume);
 * a season may change the habit (season.h: the ripe ear nods). crop: true gives the farm's words in place of the garden's. Stubble is the cut stalks only (culms [0, 0]: no heads).
 */
  { key: 'wheat', name: 'Wheat', latin: 'Triticum aestivum', habit: 'upright crop', crop: true,
    tags: ['wheat', 'triticum', 'cereal', 'crop', 'corn', 'grain', 'ears', 'wheat field', 'cornfield', 'arable', 'english countryside'],
    note: 'Upright stems of a cereal, each with a dense ear of plump grains over long flag leaves; blue-green in June, gold at harvest.',
    h: { crown: 0.06, sink: 0.01, blades: 8, leafH: 0.32, bladeW: 0.0048, fold: 0.3, taper: 0.2, rise: 1.3, riseEdge: 1.1, arch: 0.7, lenVar: 0.3, dry: 0.08,
      culms: [7, 10], culmH: 0.85, culmLean: 0.05, culmNod: 0.04, bend: 0.45,
      panicle: { size: 0.1, width: 0.16, branches: 16, per: 3, florR: 0.0055, droop: 0.02, petal: 'grain' } },
    seasons: { summer: { leaf: '#3c6428', leaf2: '#6a9640', culm: '#6a9040', panicle: '#7c9c4a', panicle2: '#a8bc6a', dryCol: '#b4a060' },
      ripe: { leaf: '#b4964a', leaf2: '#d6ba68', culm: '#d2b262', panicle: '#c49a42', panicle2: '#e6c870', dryCol: '#c4a456', h: { dry: 0.6, culmNod: 0.14, arch: 1.3 } } } },
  { key: 'barley', name: 'Barley', latin: 'Hordeum vulgare', habit: 'nodding bearded crop', crop: true,
    tags: ['barley', 'hordeum', 'cereal', 'crop', 'grain', 'awns', 'bearded', 'whiskers', 'barley field', 'arable', 'english countryside'],
    note: 'A cereal whose ears carry long silky awns, a field that ripples silver in the wind and bows its heads over as it ripens.',
    h: { crown: 0.035, sink: 0.01, blades: 6, leafH: 0.3, bladeW: 0.0048, fold: 0.3, taper: 0.2, rise: 1.3, riseEdge: 1.1, arch: 0.8, lenVar: 0.3, dry: 0.08,
      culms: [4, 6], culmH: 0.72, culmLean: 0.06, culmNod: 0.2, bend: 0.55,
      panicle: { size: 0.075, width: 0.15, branches: 14, per: 2, florR: 0.005, droop: 0.12, awn: 0.11, petal: 'grain' } },
    seasons: { summer: { leaf: '#4e7a44', leaf2: '#86a868', culm: '#7a9a52', panicle: '#8aa860', panicle2: '#c8d8a0', dryCol: '#b8a466' },
      ripe: { leaf: '#b8a058', leaf2: '#dcc47c', culm: '#d6bc72', panicle: '#d2b46a', panicle2: '#f0dca0', dryCol: '#c8ac62', h: { dry: 0.6, culmNod: 0.55, arch: 1.0, panicle: { size: 0.075, width: 0.15, branches: 14, per: 2, florR: 0.005, droop: 0.7, awn: 0.11, petal: 'grain' } } } } },
  { key: 'oats', name: 'Oats', latin: 'Avena sativa', habit: 'open nodding crop', crop: true,
    tags: ['oats', 'oat', 'avena', 'cereal', 'crop', 'grain', 'spikelets', 'oat field', 'arable', 'english countryside'],
    note: 'A cereal with open loose heads of dangling spikelets, like little lanterns on fine branches.',
    h: { crown: 0.035, sink: 0.01, blades: 7, leafH: 0.34, bladeW: 0.0055, fold: 0.3, taper: 0.2, rise: 1.25, riseEdge: 1.05, arch: 0.85, lenVar: 0.3, dry: 0.08,
      culms: [4, 6], culmH: 0.8, culmLean: 0.08, culmNod: 0.1, bend: 0.6,
      panicle: { size: 0.22, width: 0.38, branches: 9, per: 2, florR: 0.0075, droop: 0.32, petal: 'grain' } },
    seasons: { summer: { leaf: '#4a7232', leaf2: '#7aa052', culm: '#7a9a50', panicle: '#9ab468', panicle2: '#c8d898', dryCol: '#b8a466' },
      ripe: { leaf: '#b4a060', leaf2: '#d4c288', culm: '#d0bc7a', panicle: '#dcc890', panicle2: '#f2e6c0', dryCol: '#c8b070', h: { dry: 0.55 } } } },
  { key: 'timothy', name: 'Timothy', latin: 'Phleum pratense', habit: 'upright meadow grass', crop: true, hay: true,
    tags: ['timothy', 'phleum', 'phleum pratense', 'meadow grass', 'hay grass', 'hay meadow', 'hay', 'cat-tail grass', 'grass', 'english countryside'],
    note: 'A hay meadow grass of tall stiff stems each tipped with a dense cylinder of a head, purple-green in flower, buff when seeding.',
    h: { crown: 0.05, sink: 0.01, blades: 16, leafH: 0.34, bladeW: 0.0045, fold: 0.3, taper: 0.2, rise: 1.15, riseEdge: 0.8, arch: 1.0, lenVar: 0.35, dry: 0.1,
      culms: [5, 9], culmH: 0.8, culmLean: 0.12, culmNod: 0.02, bend: 0.7,
      panicle: { size: 0.085, width: 0.08, branches: 20, per: 3, florR: 0.0026, droop: 0.02 } },
    seasons: { summer: { leaf: '#3e6630', leaf2: '#6a9048', culm: '#6a8a48', panicle: '#7a8a6a', panicle2: '#b8a8c0', dryCol: '#b4a468' },
      seeding: { leaf: '#6a7a40', leaf2: '#9aa060', culm: '#b8a468', panicle: '#b8a478', panicle2: '#dccca0', dryCol: '#c0ac70', h: { dry: 0.3 } } } },
  { key: 'cocksfoot', name: 'Cocksfoot', latin: 'Dactylis glomerata', habit: 'tufted meadow grass', crop: true, hay: true,
    tags: ['cocksfoot', 'orchard grass', 'dactylis', 'dactylis glomerata', 'meadow grass', 'hay grass', 'hay meadow', 'hay', 'tussock', 'grass', 'english countryside'],
    note: 'A coarse tufted grey-green grass whose stems end in clustered one-sided heads like a bird\'s foot.',
    h: { crown: 0.07, sink: 0.012, blades: 22, leafH: 0.4, bladeW: 0.007, fold: 0.55, taper: 0.2, rise: 1.0, riseEdge: 0.6, arch: 1.2, lenVar: 0.35, dry: 0.12,
      culms: [4, 7], culmH: 0.9, culmLean: 0.15, culmNod: 0.08, bend: 0.75,
      panicle: { size: 0.12, width: 0.3, branches: 6, per: 5, florR: 0.0052, droop: 0.06 } },
    seasons: { summer: { leaf: '#4a6a48', leaf2: '#7a9670', culm: '#6a8a58', panicle: '#6a7a5a', panicle2: '#9aa88a', dryCol: '#b4a468' },
      seeding: { leaf: '#6a7a50', leaf2: '#98a070', culm: '#b0a070', panicle: '#a89870', panicle2: '#ccbc98', dryCol: '#c0ac70', h: { dry: 0.3 } } } },
  { key: 'stubble', name: 'Stubble', latin: 'Triticum aestivum (cut)', habit: 'cut stalks', crop: true,
    tags: ['stubble', 'stubble field', 'cut stalks', 'after harvest', 'harvested', 'straw', 'arable', 'autumn', 'english countryside'],
    note: 'The cut stalks of a cereal left standing a hand high in rows after the harvest, bleached gold.',
    h: { crown: 0.14, sink: 0.005, blades: 36, leafH: 0.11, bladeW: 0.0024, fold: 0.9, taper: 0.05, rise: 1.5, riseEdge: 1.35, arch: 0.05, lenVar: 0.25, dry: 0.85,   /* a drilled row's worth of stalks, wider */
      culms: [0, 0], culmH: 0.1, culmLean: 0, culmNod: 0, bend: 0.15,
      panicle: { size: 0.01, width: 0.1, branches: 4, per: 2, florR: 0.002, droop: 0 } },
    seasons: { summer: { leaf: '#c8ac64', leaf2: '#e2cc8a', culm: '#d2b46a', panicle: '#d2b46a', panicle2: '#e2cc8a', dryCol: '#dcc07c' },
      autumn: { leaf: '#a89a74', leaf2: '#c4b48e', culm: '#b4a47c', panicle: '#b4a47c', panicle2: '#c4b48e', dryCol: '#bcac84' } } },
];
export const SEASONS = ['summer', 'autumn'];
export const clumpByKey = (k) => GRASS_CLUMPS.find((g) => g.key === k) ?? null;
/** the bloom id of a species in a season (the summer look has no suffix) */
export const clumpId = (key, season = 'summer') => 'grass-' + key + (season === 'summer' ? '' : '-' + season);

/** a species in a season as a botany table entry (botany/blooms.js BLOOMS): a stemless plant whose one head is the whole clump */
export function clumpBloom(g, season = 'summer') {
  const c = g.seasons[season] ?? g.seasons.summer, h = { ...g.h, ...(c.h ?? {}) };   /* a season may change the habit (the ripe ear nods) */
  return { label: g.name + (season === 'summer' ? '' : ', ' + season), group: 'plume', tags: [...g.tags, 'grass', ...(g.crop ? ['field', 'farm', 'meadow', 'clump'] : ['ornamental grass', 'clump', 'garden', 'border']), g.latin.toLowerCase(), season],
    note: g.note, latin: g.latin, habit: g.habit, season, clump: g.key,
    height: 0.02, stemR: 0.0012, bend: 0, sway: 1, stem: c.culm, plant: { stalks: [1, 1] },
    head: { type: 'grassclump', color: c.panicle, size: Math.max(h.leafH, h.culmH), ...h, panicle: { ...h.panicle, color: c.panicle, color2: c.panicle2, petal: h.panicle.petal ?? 'plume' },
      leaf: c.leaf, leaf2: c.leaf2, culm: c.culm, dryCol: c.dryCol },
    leaves: { shape: 'fl-linear', color: c.leaf, n: 0 } };
}
/** every species in every season it has, as { id: entry } */
export function clumpBlooms() {
  const out = {};
  for (const g of GRASS_CLUMPS) for (const s of Object.keys(g.seasons)) out[clumpId(g.key, s)] = clumpBloom(g, s);
  return out;
}
/** the brush member of a clump (bloom-brush.js flower kind): its real head at its true size (scale 1 x headK 1 = metres), its card from `near` metres */
export const clumpMember = (key, weight, o = {}) => ({ kind: 'flower', id: clumpId(key, o.season), weight, heads: 1, leaves: 0, real: true, headTris: 4000, headRes: 0.55, headQ: 0.35, scale: 1, headK: 1, recolour: 0, card: 'grass', near: o.near ?? 7, tall: 1, skirt: 0.35, size: o.size ?? [0.8, 1.15] });
