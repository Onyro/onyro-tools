// place-carpets.js: LAYERED CARPETS OF REAL PLACES. Pure data and one small function, no three, no DOM; canopy (trees) > shrubs (understorey) > accents (a few real flowers or ferns as rows) > litter (patches and a fallen-leaf floor) > ground (the cover: grass, moss, flowers, ferns) ROUND 2: * new ids, never an upgrade in place: Those five are parents (parent: the old id) and stay as they were. * rows are accents, the cover is the ground carpet: every row counts against the device's near trees, so bulk flowers and ferns are ground members (garden-*), and a gap fern (gaps/fern.js: every copy at one level, no culling) only a few. * words: Order in the ground storey: a layer keeps the spacing of the ones listed before it, so the few accents go first (after a litter layer they planted 0 of 50), the litter patches next (after 4,000 flower rows they planted none), the cover last; the patches also keep the storeys' spacing above, so the litter's fallen-leaf floor lies under the crowns. ROUND 4: a rows layer is written as what is meant (S: plants a hectare, each member's share of them) and the planner's density and ratios are solved (place-carpets-tune.mjs -> place-carpets.tuned.js): written ratios planted 97 boxes to 5 hazels and hawthorns. Members of one layer are of a like size; a much bigger or smaller one has its own layer (foxgloves over bluebells, rafflesia). The real holly, yew, gorse, myrtle, strawberry tree, kermes oak, Greek fir, cistus, Greek sage and spiny burnet (botany/countryside.js) replace the stand-ins; ferns count through the mid band (place-carpets-node.mjs FERN), so they stay in the ground storey; words that took a generic wood or jungle prompt are gone. A member that stands in for a plant the Library does not have yet carries standsFor: '<the plant>'. PLACE_CARPETS [{ id, name, place, parent?, about, words, layers, noBase? }] England, Greece and the rainforests, all new ids placeCarpetRows(P) FOREST_PRESETS with the place carpets appended (an id already there is left alone); returns the list STAND_INS { member id: [missing plants] } over every carpet, for the report and the swap
import { litterLayer } from './forest-litter.js';
import { TUNED } from './place-carpets.tuned.js';

/* a member: id, its share of the layer, its size range (its own height times this), clumping; standsFor names the missing plant it stands in for */
const M = (id, ratio, o = {}) => ({ id, ratio, ...o });
const F = (slug, ratio, o = {}) => M('r:botany-flower-' + slug, ratio, o);   /* a Library flower (the flower field, cells family 'flower') */
const G = (slug, ratio, o = {}) => M('r:preset-gap-' + slug, ratio, o);      /* a Library gap recipe (fern, moss, rock; cells family 'recipe') */
/*
 * the litter of a kind (forest-litter.js LITTER_KINDS) at k times its density, as members, in the ground role and planned before the flowers (they grow round it). Two parts:
 * the patch rows (leaves, twigs, bark, fallen wood: 1 m patches placed one by one) and a fallen-leaf floor (CORAL_GROUND garden-fallen-*, the ground carpet). The patches keep the spacing of the
 * storeys above (carpet-tiles.js nearAbove), so under 113 olives or 60 lentisks they found no room at all; the fallen-leaf floor lies everywhere, under the crowns too
 */
const FALLEN = { broadleaf: [['garden-fallen-oak', 0.6], ['garden-fallen-maple', 0.4]], oak: [['garden-fallen-oak', 1]], beech: [['garden-fallen-beech', 1]], birch: [['garden-fallen-birch', 1]],
  dry: [['garden-fallen-green', 0.5], ['garden-stone-chip', 0.5]], conifer: [['garden-fallen-birch', 0.6], ['garden-stone-chip', 0.4]],
  jungle: [['garden-fallen-green', 0.65], ['garden-fallen-maple', 0.35]] };
const litter = (kind, k, leaves = kind) => { const L = litterLayer(kind, k), fl = FALLEN[leaves] ?? FALLEN.broadleaf, share = 0.5;
  return { role: 'ground', tag: 'litter', name: 'Litter', density: L.density, members: [...L.mix.map((m) => ({ id: m.id, ratio: m.ratio * (1 - share), size: m.size, crown: m.crown, asIs: true })),
    ...fl.map(([id, r]) => ({ id, ratio: r * share }))] }; };
const L = (role, tag, name, density, members, o = {}) => ({ role, tag, name, density, members, ...o });
/*
 * a layer planted one by one (rows), written as WHAT IS MEANT: the plants a hectare and each member's share of them (the member's number). The planner's own density and ratios are not counts (a dart is
 * thrown by ratio over spacing squared, then loses to its neighbours: tuned() puts them in.
 * place-carpets-node.mjs fails a planted share off the meant one, or a layer edited here and not tuned again
 */
const S = (role, tag, name, perHa, members, o = {}) => ({ role, tag, name, perHa, members, ...o });
const H = (lo, hi) => ({ height: [lo, hi], sizeBy: 'height' });   /* a member's planted height, metres */

/* ENGLAND (lowland woods of southern and middle England; the Caledonian pinewood is Scotland's, offered as Britain's) */
const ENGLAND = [
  { id: 'forest-england-oak-bluebell', parent: 'forest-oak', name: 'England \u00b7 Oak and bluebell', place: 'england', about: 'pedunculate oak and ash over hazel and hawthorn, a blue carpet of bluebells in spring, bracken and foxglove at the edges, moss and oak leaves underfoot',
    words: ['bluebell wood', 'english oak wood', 'english woodland', 'ancient woodland', 'oak and bluebell'],
    layers: [
      S('canopy', 'canopy', 'Oak and ash', 60, [M('oak', 0.78), M('ash', 0.22)], { shade: 0.95 }),
      S('understorey', 'shrubs', 'Hazel, hawthorn, holly', 120, [M('hazel', 0.5), M('hawthorn', 0.3), M('holly', 0.2, H(2.5, 6))]),
      S('ground', 'spires', 'Foxgloves and bracken', 40, [F('foxglove', 0.6, { clumping: 0.6 }), G('fern-bracken', 0.4, { clumping: 0.7 })]),
      S('ground', 'accents', 'Bluebells', 80, [F('bluebell', 1, { clumping: 0.8 })]),
      litter('oak', 3.5),
      L('ground', 'ground', 'Bluebells, bracken, grass and moss', 1, [M('garden-bluebell', 0.32, { sizeRange: [0.8, 1.2], clumping: 0.8 }), M('garden-tall-fern', 0.12, { clumping: 0.7, sizeRange: [0.8, 1.2] }), M('grass', 0.26, { sizeRange: [0.8, 1.2] }), M('garden-foxglove', 0.04, { clumping: 0.7 }), M('garden-moss-cushion', 0.12), M('garden-wood-sorrel', 0.07), M('garden-fallen-oak', 0.07)]),
    ] },
  { id: 'forest-england-beech-hanger', parent: 'forest-beech', name: 'England \u00b7 Beech hanger', place: 'england', about: 'tall beech on a chalk slope, a few ash and yew, almost no shrubs, the floor bare but for copper leaves, a few hart\u2019s-tongue ferns and moss on the roots',
    words: ['beech hanger', 'chiltern beech', 'cathedral beech wood'], noBase: true,
    layers: [
      S('canopy', 'canopy', 'Beech with some ash and yew', 60, [M('beech', 0.84), M('ash', 0.08), M('yew', 0.08, H(8.5, 13))], { shade: 1.15 }),
      S('understorey', 'shrubs', 'A few hollies', 20, [M('holly', 0.7, H(2, 5)), M('hawthorn', 0.3)]),
      S('ground', 'accents', 'Ferns on the bank', 40, [G('fern-harts-tongue', 0.6, { clumping: 0.8 }), G('fern-wall-polypody', 0.4, { clumping: 0.8 })]),
      litter('broadleaf', 4, 'beech'),
      L('ground', 'ground', 'Beech leaves, moss and ferns', 1, [M('garden-fallen-beech', 0.66, { sizeRange: [0.9, 1.3] }), M('garden-moss-mound', 0.16, { clumping: 0.85 }), M('garden-fern-fan', 0.06, { clumping: 0.8 }), M('garden-brown-cap', 0.04), M('grass', 0.08)]),
    ] },
  { id: 'forest-england-birch-heath', parent: 'forest-birch', name: 'England \u00b7 Birch and heather heath', place: 'england', about: 'silver birch and a few Scots pine over a lowland heath of heather, gorse and bilberry, bracken in the hollows',
    words: ['birch heath', 'heathland', 'lowland heath', 'birch and heather', 'surrey heath'],
    layers: [
      S('canopy', 'canopy', 'Silver birch and Scots pine', 60, [M('birch', 0.85), M('scots-pine', 0.15)], { shade: 0.55 }),
      S('understorey', 'shrubs', 'Gorse and hazel', 150, [M('gorse', 0.7), M('hazel', 0.3, H(2, 3.2))]),
      S('ground', 'accents', 'Foxgloves and bracken', 60, [F('foxglove', 0.7, { clumping: 0.7 }), G('fern-bracken', 0.3, { clumping: 0.8 })]),
      litter('broadleaf', 2, 'birch'),
      L('ground', 'ground', 'Heather, bilberry, gorse and bracken', 1, [M('garden-heather', 0.3, { clumping: 0.7 }), M('garden-bell-heather', 0.14, { clumping: 0.7 }), M('garden-bilberry', 0.14), M('garden-gorse', 0.1, { clumping: 0.8 }), M('garden-tall-fern', 0.08, { clumping: 0.8 }), M('garden-moor-grass', 0.16), M('garden-lichen', 0.08)]),
    ] },
  { id: 'forest-england-hazel-coppice', name: 'England \u00b7 Hazel coppice and primroses', place: 'england', about: 'oak standards over cut hazel stools, the light let in: primroses, wood anemones, bluebells and foxgloves, ferns and moss',
    words: ['hazel coppice', 'coppice', 'coppiced wood', 'coppice with standards', 'primrose wood', 'english coppice'],
    layers: [
      S('canopy', 'canopy', 'Oak standards', 30, [M('oak', 0.85), M('ash', 0.15)], { shade: 0.7 }),
      S('understorey', 'shrubs', 'Hazel stools', 220, [M('hazel', 0.85, { clumping: 0.55 }), M('hawthorn', 0.15)]),
      S('ground', 'spires', 'Foxgloves', 50, [F('foxglove', 1, { clumping: 0.7 })]),
      S('ground', 'accents', 'Primroses and wood anemones', 80, [F('primrose', 0.55, { clumping: 0.7 }), F('wood-anemone', 0.45, { clumping: 0.7 })]),
      litter('broadleaf', 3),
      L('ground', 'ground', 'Primroses, anemones, bluebells, grass and moss', 1, [M('garden-primrose', 0.2, { clumping: 0.75 }), M('garden-wood-sorrel', 0.12), M('garden-bluebell', 0.16, { clumping: 0.8 }), M('garden-forget-me-not', 0.06, { clumping: 0.7 }), M('grass', 0.3, { sizeRange: [0.8, 1.2] }), M('garden-moss-tuft', 0.12), M('garden-fern-fan', 0.04)]),
    ] },
  { id: 'forest-england-alder-riverside', parent: 'forest-waterside', name: 'England \u00b7 Alder and willow riverside', place: 'england', about: 'alder on the wet ground with willow and birch, hawthorn and hazel on the bank, ferns, cow parsley and forget-me-nots, sedge, grass and moss',
    words: ['alder carr', 'english river', 'wet woodland', 'alder and willow'],
    layers: [
      S('canopy', 'canopy', 'Alder, willow and birch', 80, [M('alder', 0.6), M('willow', 0.25), M('birch', 0.15)], { shade: 0.85 }),
      S('understorey', 'shrubs', 'Hazel, hawthorn and elder', 100, [M('hazel', 0.5), M('hawthorn', 0.3), M('elder', 0.2)]),
      S('ground', 'accents', 'Cow parsley, forget-me-nots and ferns', 100, [F('forget-me-not', 0.4, { clumping: 0.7 }), F('cow-parsley', 0.4, { clumping: 0.7 }), G('fern-harts-tongue', 0.2, { clumping: 0.7 })]),
      litter('broadleaf', 3),
      L('ground', 'ground', 'Cow parsley, ferns, sedge, grass and moss', 1, [M('grass', 0.32, { sizeRange: [0.9, 1.3] }), M('garden-queen-annes-lace', 0.1, { clumping: 0.7 }), M('garden-forget-me-not', 0.06, { clumping: 0.7 }), M('garden-sedge-tuft', 0.16, { clumping: 0.7 }), M('garden-moss-cushion', 0.16), M('garden-lady-fern', 0.12, { clumping: 0.7 }), M('garden-clover-leaf', 0.08)]),
    ] },
  { id: 'forest-england-caledonian-pine', name: 'Britain \u00b7 Caledonian pine and heather', place: 'britain', about: 'old Scots pine with birch, rowan and juniper, deep heather and bilberry, bracken and moss, pine needles and fallen wood (Scotland\u2019s native pinewood)',
    words: ['caledonian pine', 'caledonian forest', 'scots pine forest', 'native pinewood', 'highland pine', 'pine and heather', 'scottish pinewood'],
    layers: [
      S('canopy', 'canopy', 'Scots pine and birch', 85, [M('scots-pine', 0.82), M('birch', 0.18)], { shade: 0.75 }),
      S('understorey', 'shrubs', 'Juniper and rowan', 80, [M('yew', 0.6, { ...H(1.5, 3), standsFor: 'juniper' }), M('hawthorn', 0.4, { standsFor: 'rowan' })]),
      S('ground', 'bracken', 'Bracken', 20, [G('fern-bracken', 1, { clumping: 0.8 })]),
      S('ground', 'accents', 'Hair grass', 45, [F('grass-tufted-hair', 1, { standsFor: 'wavy-hair-grass' })]),
      litter('conifer', 4),
      L('ground', 'ground', 'Heather, bilberry, bracken and moss', 1, [M('garden-heather', 0.28, { clumping: 0.7 }), M('garden-bilberry', 0.26, { clumping: 0.6 }), M('garden-tall-fern', 0.08, { clumping: 0.8 }), M('garden-moss-mound', 0.18, { clumping: 0.7 }), M('garden-moor-grass', 0.12), M('garden-lichen', 0.08)]),
    ] },
];

/* GREECE (the Aegean coast and islands, the lowland groves, the gorges and the mountains of the mainland) */
const GREECE = [
  { id: 'forest-greece-aleppo-coast', parent: 'forest-mediterranean', name: 'Greece \u00b7 Aleppo pine coast', place: 'greece', about: 'Aleppo pine leaning to the sea with a few stone pines and cypresses, lentisk and myrtle under them, cistus and lavender, golden grass and pine needles',
    words: ['aleppo pine', 'aegean coast', 'greek pine forest', 'pine coast', 'coastal pine wood'],
    layers: [
      S('canopy', 'canopy', 'Aleppo pine, stone pine, cypress', 100, [M('aleppo-pine', 0.74), M('stone-pine', 0.18), M('cypress', 0.08)], { shade: 0.55 }),
      S('understorey', 'shrubs', 'Myrtle, lentisk, kermes oak, oleander', 180, [M('myrtle', 0.45), M('lentisk', 0.25), M('kermes-oak', 0.2), M('oleander', 0.1)]),
      S('ground', 'accents', 'Cistus and sage', 120, [M('cistus', 0.65, { clumping: 0.7 }), M('greek-sage', 0.35, { clumping: 0.6 })]),
      litter('dry', 4),
      L('ground', 'ground', 'Golden grass, cranesbill and lavender', 0.85, [M('grass', 0.42, { sizeRange: [0.7, 1.1] }), M('garden-moor-grass', 0.2), M('garden-lavender', 0.12, { clumping: 0.7 }), M('garden-geranium', 0.08, { clumping: 0.7 }), M('garden-stone-chip', 0.1), M('garden-lichen', 0.08)], { grassHeight: 'meadow' }),
    ] },
  { id: 'forest-greece-olive-grove', name: 'Greece \u00b7 Olive grove with poppies', place: 'greece', about: 'old olive trees well apart, a little lentisk, a spring floor of poppies, daisies, clover and long golden grass',
    words: ['olive grove', 'greek olive grove', 'olive orchard', 'poppies under olives', 'spring olive grove'],
    layers: [
      S('canopy', 'canopy', 'Olives', 200, [M('olive', 1)], { shade: 0.45 }),
      S('understorey', 'shrubs', 'Lentisk', 20, [M('lentisk', 1)]),
      S('ground', 'accents', 'Daisies and clover', 150, [F('daisy', 0.6, { clumping: 0.7, standsFor: 'crown-daisy' }), F('clover', 0.4)]),
      litter('dry', 2),
      L('ground', 'ground', 'Long grass, poppies, daisies and clover', 1, [M('grass', 0.5, { sizeRange: [0.9, 1.3] }), M('garden-poppy', 0.22, { clumping: 0.8 }), M('garden-oxeye-daisy', 0.12, { clumping: 0.7, standsFor: 'crown-daisy' }), M('garden-red-clover', 0.08), M('garden-buttercup', 0.08)], { grassHeight: 'tall' }),
    ] },
  { id: 'forest-greece-maquis', name: 'Greece \u00b7 Cypress and oak maquis', place: 'greece', about: 'cypress spires and evergreen oak over dense maquis of lentisk, myrtle, strawberry tree, kermes oak and oleander, cistus, sage and lavender between, dry grass and stones',
    words: ['maquis', 'macchia', 'greek maquis', 'evergreen scrub', 'mediterranean scrub', 'cretan cypress'],
    layers: [
      S('canopy', 'canopy', 'Cypress and evergreen oak', 60, [M('oak', 0.88, { standsFor: 'holm-oak', sizeRange: [0.45, 0.6] }), M('cypress', 0.12)], { shade: 0.6 }),
      S('understorey', 'shrubs', 'Myrtle, kermes oak, strawberry tree, lentisk, oleander', 320, [M('myrtle', 0.3), M('kermes-oak', 0.25), M('strawberry-tree', 0.2, H(3, 5.5)), M('lentisk', 0.15), M('oleander', 0.1)]),
      S('ground', 'accents', 'Cistus and sage', 120, [M('cistus', 0.55, { clumping: 0.6 }), M('greek-sage', 0.45, { clumping: 0.6 })]),
      litter('dry', 3),
      L('ground', 'ground', 'Cranesbill, lavender, dry grass and stones', 0.85, [M('garden-geranium', 0.16, { clumping: 0.7 }), M('garden-lavender', 0.16, { clumping: 0.7 }), M('grass', 0.36, { sizeRange: [0.6, 1] }), M('garden-moor-grass', 0.14), M('garden-stone-chip', 0.12), M('garden-lichen', 0.06)]),
    ] },
  { id: 'forest-greece-plane-gorge', name: 'Greece \u00b7 Plane tree gorge', place: 'greece', about: 'oriental planes along a gorge stream with alder and willow, oleander on the gravel, maidenhair and hart\u2019s-tongue ferns on the wet rock, moss and grass',
    words: ['plane tree gorge', 'oriental plane', 'samaria gorge', 'greek gorge', 'platanus'],
    layers: [
      S('canopy', 'canopy', 'Plane, alder and willow', 55, [M('plane', 0.6), M('alder', 0.25), M('willow', 0.15)], { shade: 0.95 }),
      S('understorey', 'shrubs', 'Oleander and hazel', 140, [M('oleander', 0.65), M('hazel', 0.35)]),
      S('ground', 'accents', 'Forget-me-nots, hart\u2019s-tongue and maidenhair ferns', 60, [F('forget-me-not', 0.45, { clumping: 0.6 }), G('fern-harts-tongue', 0.35, { clumping: 0.8 }), G('fern-maidenhair', 0.2, { clumping: 0.8 })]),
      litter('broadleaf', 3),
      L('ground', 'ground', 'Moss, ferns and grass', 1, [M('garden-moss-cushion', 0.26, { clumping: 0.7 }), M('garden-lady-fern', 0.14, { clumping: 0.7 }), M('garden-fern-fan', 0.08, { clumping: 0.7 }), M('grass', 0.3, { sizeRange: [0.8, 1.2] }), M('garden-mossy-stone', 0.1), M('garden-forget-me-not', 0.04), M('garden-sedge-tuft', 0.08)]),
    ] },
  { id: 'forest-greece-mountain-fir', name: 'Greece \u00b7 Mountain fir and black pine', place: 'greece', about: 'Greek fir and black pine on the mountains (Parnassus, Pindus, Taygetos), juniper under them, tufted grass, gentians and bracken, needles and fallen wood',
    words: ['greek fir', 'greek mountains', 'pindus forest', 'parnassus fir', 'abies cephalonica'],
    layers: [
      S('canopy', 'canopy', 'Greek fir and black pine', 90, [M('greek-fir', 0.65), M('scots-pine', 0.35, { standsFor: 'black-pine' })], { shade: 0.95 }),
      S('understorey', 'shrubs', 'Juniper and hawthorn', 60, [M('yew', 0.65, { ...H(1.5, 3), standsFor: 'juniper' }), M('hawthorn', 0.35, H(2.5, 4.5))]),
      S('ground', 'accents', 'Gentians', 100, [F('gentian', 1, { clumping: 0.7 })]),
      litter('conifer', 3.5),
      L('ground', 'ground', 'Tufted grass, bracken, moss and stones', 0.85, [M('grass', 0.38, { sizeRange: [0.7, 1.1] }), M('garden-fine-grass', 0.12), M('garden-tall-fern', 0.08, { clumping: 0.8 }), M('garden-moss-mound', 0.16), M('garden-stone-chip', 0.12), M('garden-lichen', 0.06), M('garden-bilberry', 0.08)]),
    ] },
  { id: 'forest-greece-phrygana', name: 'Greece \u00b7 Phrygana hillside', place: 'greece', about: 'the dry Aegean hillside: low cushions of thyme, spiny burnet and cistus, lavender and sage, a few wind-cut olives and pines, golden grass, stones and bare red earth between',
    words: ['phrygana', 'garrigue', 'greek hillside', 'aegean hillside', 'thyme hillside', 'island hillside'],
    layers: [
      S('canopy', 'canopy', 'A few olives and pines', 14, [M('olive', 0.75), M('aleppo-pine', 0.25)], { shade: 0.3 }),
      S('understorey', 'shrubs', 'Kermes oak and lentisk', 40, [M('kermes-oak', 0.7, H(1.2, 2.2)), M('lentisk', 0.3, H(1.8, 2.7))]),
      S('ground', 'accents', 'Burnet, cistus, sage and thyme cushions', 450, [M('spiny-burnet', 0.4, { clumping: 0.6 }), M('cistus', 0.25, { clumping: 0.6 }), M('greek-sage', 0.27, { clumping: 0.6 }), M('thyme', 0.08, { clumping: 0.5 })], { placed: ['thyme'] }),
      litter('dry', 1.5),
      L('ground', 'ground', 'Golden grass, lavender and stones', 0.6, [M('grass', 0.4, { sizeRange: [0.6, 0.9] }), M('garden-moor-grass', 0.14), M('garden-lavender', 0.1, { clumping: 0.7 }), M('garden-stone-chip', 0.12), M('garden-lichen', 0.08)], { grassHeight: 'meadow' }),
    ] },
];

/*
 * RAINFORESTS. New ids beside the 17 jungles (each parent: the closest jungle, which stays as it is). The jungles plan their floor
 * plants as rows; here the rows are the accents only (heliconia, calathea, anthurium, bromeliads, ferns, planted one by one by the grove engine)
 * and the floor is the ground carpet: tropical leaves, ferns, ivy-leaf creepers, moss and fungi. All members are Library species (botany/species.js, grove); bromeliad and the jungle and
 * bird's-nest ferns are under 1.2 m, so their layer names them placed (rows, never grass); an orchid (0.35 m) among the cloud forest's accents took every place, so it is left out
 */
const RAINFOREST = [
  { id: 'forest-rainforest-amazon-kapok', parent: 'forest-jungle-amazon', name: 'Rainforest \u00b7 Amazon kapok and heliconia', place: 'rainforest', about: 'kapok giants over a closed canopy of hardwoods, strangler figs and cecropia, stilt palms, tree ferns and monstera beneath, heliconia, calathea and bromeliads on a floor of leaves, ferns and moss',
    words: ['terra firme'],
    layers: [
      S('canopy', 'canopy', 'Kapok, stilt palms, hardwoods, strangler fig, cecropia', 45, [M('kapok', 0.12, H(38.5, 48)), M('stilt-palm', 0.2, H(12, 17.2)), M('rainforest-hardwood', 0.3, H(22.7, 32)), M('strangler-fig', 0.16, H(26, 36)), M('cecropia', 0.22, H(13.8, 19.3))], { shade: 1.2 }),
      S('understorey', 'shrubs', 'Tree ferns, heliconia, monstera, psychotria', 110, [M('heliconia', 0.22, { ...H(2.1, 3), clumping: 0.7 }), M('tree-fern', 0.22, H(4, 5.7)), M('monstera', 0.22, H(1.3, 1.8)), M('psychotria', 0.2, H(1.4, 2.2)), M('banana', 0.14, H(3.6, 5.1))]),
      S('ground', 'accents', 'Calathea, anthurium, bromeliads and ferns', 200, [M('calathea', 0.41, { clumping: 0.7 }), M('anthurium', 0.12), M('bromeliad', 0.18, { clumping: 0.6 }), M('jungle-fern', 0.29, { clumping: 0.7 })], { placed: ['bromeliad', 'jungle-fern'] }),
      litter('jungle', 3),
      L('ground', 'ground', 'Leaves, ferns, creepers and moss', 1, [M('garden-fallen-green', 0.3, { sizeRange: [0.9, 1.3] }), M('garden-fallen-maple', 0.12), M('garden-fern-fan', 0.14, { clumping: 0.75 }), M('garden-lady-fern', 0.1, { clumping: 0.75 }), M('garden-ivy-leaf', 0.12, { clumping: 0.7 }), M('garden-moss-cushion', 0.12), M('garden-shelf-fungus', 0.04), M('garden-brown-cap', 0.06)]),
    ] },
  { id: 'forest-rainforest-borneo-dipterocarp', parent: 'forest-jungle-borneo', name: 'Rainforest \u00b7 Borneo dipterocarp and fan palm', place: 'rainforest', about: 'dipterocarp giants and strangler figs over fan palms, rattan and elephant ears, pitcher plants, begonias and bird\u2019s-nest ferns on a floor of leaves, ferns and moss',
    words: ['sabah', 'kalimantan'],
    layers: [
      S('canopy', 'canopy', 'Dipterocarps, hardwoods, strangler fig', 25, [M('dipterocarp', 0.4, H(44, 55)), M('rainforest-hardwood', 0.4, H(22.7, 32)), M('strangler-fig', 0.2, H(26, 36))], { shade: 1.25 }),
      S('understorey', 'shrubs', 'Fan palms, rattan, elephant ears', 110, [M('understory-fan-palm', 0.35, H(2.6, 3.7)), M('rattan', 0.15, H(5.6, 8)), M('elephant-ear', 0.2, H(1.8, 2.5)), M('tree-fern', 0.15, H(4, 5.7)), M('dieffenbachia', 0.15, H(1, 1.6))]),
      S('ground', 'rafflesia', 'Rafflesia', 7, [M('rafflesia', 1)]),
      S('ground', 'accents', 'Pitcher plants, begonias, bird\u2019s-nest ferns', 180, [M('pitcher-plant', 0.2, { clumping: 0.7 }), M('forest-begonia', 0.2, { clumping: 0.7 }), M('birds-nest-fern', 0.25, { clumping: 0.6 }), M('caladium', 0.1), M('jungle-fern', 0.2, { clumping: 0.7 })], { placed: ['birds-nest-fern', 'jungle-fern'] }),
      litter('jungle', 3),
      L('ground', 'ground', 'Leaves, ferns, spikemoss and fungi', 1, [M('garden-fallen-green', 0.28, { sizeRange: [0.9, 1.3] }), M('garden-fallen-maple', 0.14), M('garden-fern-fan', 0.16, { clumping: 0.75 }), M('garden-fiddlehead', 0.06, { clumping: 0.8 }), M('garden-moss-mound', 0.14), M('garden-variegated-ivy', 0.1, { clumping: 0.7 }), M('garden-crimson-bracket', 0.04), M('garden-brown-cap', 0.08)]),
    ] },
  { id: 'forest-rainforest-river-heliconia', parent: 'forest-jungle-river-bank', name: 'Rainforest \u00b7 River bank heliconia and banana', place: 'rainforest', about: 'cecropia and strangler figs leaning over the water, banana, heliconia and elephant ears where the light gets in, calathea and ferns on the wet bank, moss and leaves',
    words: ['heliconia bank'],
    layers: [
      S('canopy', 'canopy', 'Cecropia, stilt palms, strangler fig, hardwoods', 45, [M('cecropia', 0.4, H(13.8, 19.3)), M('stilt-palm', 0.15, H(12, 17.2)), M('strangler-fig', 0.15, H(26, 36)), M('rainforest-hardwood', 0.3, H(22.7, 32))], { shade: 0.9 }),
      S('understorey', 'shrubs', 'Banana, heliconia, elephant ears', 100, [M('banana', 0.35, H(3.6, 5.1)), M('heliconia', 0.35, H(2.1, 3)), M('elephant-ear', 0.3, H(1.8, 2.5))]),
      S('ground', 'accents', 'Calathea, anthurium and ferns', 140, [M('calathea', 0.3, { clumping: 0.75 }), M('anthurium', 0.15), M('caladium', 0.15, { clumping: 0.7 }), M('sword-fern', 0.2, { clumping: 0.7 }), M('jungle-fern', 0.2, { clumping: 0.7 })], { placed: ['jungle-fern'] }),
      litter('jungle', 2),
      L('ground', 'ground', 'Ferns, sedge, moss and leaves', 1, [M('garden-lady-fern', 0.16, { clumping: 0.75 }), M('garden-fern-fan', 0.12, { clumping: 0.75 }), M('garden-sedge-tuft', 0.16, { clumping: 0.7 }), M('garden-moss-cushion', 0.18), M('garden-fallen-green', 0.22), M('garden-ivy-leaf', 0.1, { clumping: 0.7 }), M('garden-mossy-stone', 0.06)]),
    ] },
  { id: 'forest-rainforest-clearing-bamboo', parent: 'forest-jungle-clearing', name: 'Rainforest \u00b7 Clearing edge, bamboo and banana', place: 'rainforest', about: 'a gap where a giant fell: bamboo, banana, rattan and oil palm crowd to the light, young hardwoods and cecropia, heliconia and seedlings below, a bright floor of ferns and creepers',
    words: ['treefall gap'],
    layers: [
      S('canopy', 'canopy', 'Bamboo, cecropia, oil palm, young hardwoods', 60, [M('bamboo', 0.3, { ...H(11.2, 16), clumping: 0.7 }), M('cecropia', 0.3, H(13.8, 19.3)), M('oil-palm', 0.2, H(9, 12)), M('rainforest-hardwood', 0.2, H(17, 22))], { shade: 0.6 }),
      S('understorey', 'shrubs', 'Banana, rattan, heliconia', 100, [M('banana', 0.45, H(3.6, 5.1)), M('rattan', 0.15, H(5.6, 8)), M('heliconia', 0.25, H(2.1, 3)), M('monstera', 0.15, H(1.3, 1.8))]),
      S('ground', 'accents', 'Seedlings, calathea and ferns', 110, [M('seedling-bank', 0.3, { clumping: 0.7 }), M('calathea', 0.2, { clumping: 0.7 }), M('caladium', 0.15), M('jungle-fern', 0.25, { clumping: 0.7 }), M('spikemoss', 0.1)], { placed: ['jungle-fern'] }),
      litter('jungle', 2),
      L('ground', 'ground', 'Ferns, creepers, grass and leaves', 1, [M('garden-fern-fan', 0.18, { clumping: 0.75 }), M('garden-tall-fern', 0.1, { clumping: 0.75 }), M('garden-ivy-leaf', 0.16, { clumping: 0.7 }), M('grass', 0.18, { sizeRange: [0.8, 1.2] }), M('garden-fallen-green', 0.2), M('garden-moss-tuft', 0.1), M('garden-clover-leaf', 0.08)]),
    ] },
  { id: 'forest-rainforest-cloud-tree-fern', parent: 'forest-jungle-amazon', name: 'Rainforest \u00b7 Cloud forest, tree ferns and moss', place: 'rainforest', about: 'the misty mountain rainforest of the Andes and Costa Rica: low mossy hardwoods and strangler figs, tree ferns, bromeliads, begonias and anthuriums, a deep floor of moss, ferns and fungi',
    words: ['cloud forest', 'monteverde'],
    layers: [
      S('canopy', 'canopy', 'Mossy hardwoods and strangler fig', 45, [M('rainforest-hardwood', 0.7, H(16.3, 21.1)), M('strangler-fig', 0.3, H(18.4, 23.8))], { shade: 1.1 }),
      S('understorey', 'shrubs', 'Tree ferns and palms', 130, [M('tree-fern', 0.55, H(4, 5.7)), M('stilt-palm', 0.15, H(6, 7.8)), M('psychotria', 0.3, H(1.4, 2.2))]),
      S('ground', 'accents', 'Bromeliads, begonias, anthurium and ferns', 120, [M('bromeliad', 0.3, { clumping: 0.7 }), M('forest-begonia', 0.15), M('anthurium', 0.15), M('birds-nest-fern', 0.25), M('jungle-fern', 0.15, { clumping: 0.7 })], { placed: ['bromeliad', 'birds-nest-fern', 'jungle-fern'] }),
      litter('jungle', 2.5),
      L('ground', 'ground', 'Deep moss, ferns and fungi', 1, [M('garden-moss-cushion', 0.24), M('garden-moss-mound', 0.18, { clumping: 0.8 }), M('garden-moss-tuft', 0.1), M('garden-fern-fan', 0.14, { clumping: 0.75 }), M('garden-fiddlehead', 0.06, { clumping: 0.8 }), M('garden-lichen', 0.06), M('garden-fallen-green', 0.14), M('garden-orange-coral', 0.04, { standsFor: 'coral fungus' }), M('garden-brown-cap', 0.04)]),
    ] },
  { id: 'forest-rainforest-congo-oil-palm', parent: 'forest-jungle-borneo', name: 'Rainforest \u00b7 Congo kapok and oil palm', place: 'rainforest', about: 'the Central African rainforest: kapok and tall hardwoods, wild oil palms, a dense layer of calathea-like arrowroot leaves (Marantaceae) and elephant ears, ferns and leaves underfoot',
    words: ['congo', 'marantaceae'],
    layers: [
      S('canopy', 'canopy', 'Kapok, hardwoods and oil palm', 35, [M('kapok', 0.1, H(38.5, 48)), M('rainforest-hardwood', 0.6, H(22.7, 32)), M('oil-palm', 0.3, H(9, 12))], { shade: 1.1 }),
      S('understorey', 'shrubs', 'Elephant ears, palms and dieffenbachia', 200, [M('elephant-ear', 0.3, H(1.8, 2.5)), M('understory-fan-palm', 0.25, H(2.6, 3.7)), M('dieffenbachia', 0.25, H(1, 1.6)), M('psychotria', 0.2, H(1.4, 2.2))]),
      S('ground', 'accents', 'Arrowroot leaves and ferns', 130, [M('calathea', 0.5, { clumping: 0.8, standsFor: 'african arrowroot (Marantaceae)' }), M('caladium', 0.15), M('sword-fern', 0.2, { clumping: 0.7 }), M('anthurium', 0.15)]),
      litter('jungle', 3),
      L('ground', 'ground', 'Leaves, ferns, creepers and moss', 1, [M('garden-fallen-green', 0.3, { sizeRange: [0.9, 1.3] }), M('garden-fallen-maple', 0.14), M('garden-fern-fan', 0.14, { clumping: 0.75 }), M('garden-ivy-leaf', 0.14, { clumping: 0.7 }), M('garden-moss-mound', 0.12), M('garden-lady-fern', 0.08, { clumping: 0.75 }), M('garden-shelf-fungus', 0.04), M('garden-brown-cap', 0.04)]),
    ] },
];
/** what is meant: carpet id -> layer tag -> { perHa, shares: [[member id, share]] } (rows layers only) */
export const MEANT = Object.fromEntries([...ENGLAND, ...GREECE, ...RAINFOREST].map((C) => [C.id, Object.fromEntries(C.layers.filter((l) => l.perHa).map((l) => { const t = l.members.reduce((a, m) => a + m.ratio, 0); return [l.tag, { perHa: l.perHa, shares: l.members.map((m) => [m.id, m.ratio / t]) }]; }))]));
/** a rows layer as the planner takes it: its solved density and ratios (place-carpets.tuned.js), or a start for the solver when it has none */
export const tuned = (id, l, T = TUNED) => { if (!l.perHa) return l; const { perHa, ...q } = l, t = T[id]?.[l.tag]; return { ...q, density: t?.density ?? ({ canopy: 0.6, understorey: 0.15 }[l.role] ?? 0.002), members: l.members.map((m) => ({ ...m, ratio: t?.ratio?.[m.id] ?? m.ratio })) }; };
export const PLACE_CARPETS = [...ENGLAND, ...GREECE, ...RAINFOREST].map((C) => ({ ...C, layers: C.layers.map((l) => tuned(C.id, l)) }));
/** every stand-in: member id -> [the missing plants it stands for] */
export const STAND_INS = (() => { const o = {}; for (const P of PLACE_CARPETS) for (const L of P.layers) for (const m of L.members) if (m.standsFor) (o[m.id] ??= new Set()).add(m.standsFor); return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, [...v]])); })();

/** FOREST_PRESETS with the place carpets appended (an id already there is left alone). A word that contains an older preset's word is dropped (route-forest.js pickForest takes the
 *  longest word a text contains, so it would take a text another preset answers today); returns the list */
export function placeCarpetRows(presets) {
  const old = presets.flatMap((p) => (p.words ?? []).map((w) => String(w).toLowerCase()));
  for (const C of PLACE_CARPETS) {
    if (presets.some((p) => p.id === C.id)) continue;
    const words = C.words.filter((w) => !old.some((o) => w.toLowerCase().includes(o)));
    presets.push({ id: C.id, name: C.name, words, note: C.about, place: C.place, ...(C.parent ? { parent: C.parent } : {}), layers: C.layers.map((L) => ({ ...L, members: L.members.map((m) => ({ ...m })) })), ...(C.noBase ? { noBase: true } : {}) });
  }
  return presets;
}
