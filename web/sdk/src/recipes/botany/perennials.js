// perennials.js: the perennial engine. Rule C12 and C14: no new builder beside the botany one. A perennial is a botany species (blooms.js BLOOMS) made from one of four FORMS, each a head the botany table already draws or one it now draws too: spike a spire of flowers up the top of the stem, the lowest open first, buds at the tip (blooms.js HEADS.bells: bells, pea flowers or open spurred flowers, `flare`) umbel a head of tiny florets on rays: domed (cow parsley) or flat-topped (yarrow's corymb, `flat` 1) (HEADS.umbel) daisy rays round a disc: flat, domed or a tall cone with the rays hanging down (coneflower) (HEADS.composite) pincushion a dome of tubular florets, the outer ring larger, pale anthers standing out of it like pins (knautia, scabious, masterwort) (HEADS.pincushion, new) Each species is a form plus its own habit (height, stems to a clump, side spikes, leaf arrangement: rosette, palmate, feathery), its colour ramp, its wind (sway) and the botany table's detail by screen size (the head's cheap path, the carpet's coarse grid). Petals and leaves are the petal mesh's sheets, so they take its translucency. ENHANCE: the fields that improve a species the table already had (foxglove, lupin), merged into it. Pure data, no imports: blooms.js reads it and the tools can too. FORMS { form: { group, head } } PERENNIALS { id: species } PERENNIAL_ORDER [id] ENHANCE { id: { field: value } } perennialOf(id) -> form name or null
export const FORMAT = 'perennials/1';

export const FORMS = {
  spike: { group: 'bells', head: { type: 'bells', lobes: 5, from: 0.45, oneSide: false, taper: 0.6 } },
  umbel: { group: 'umbel', head: { type: 'umbel', petal: 'umbellifer', flat: 0.4 } },
  daisy: { group: 'composite', head: { type: 'composite', rayOpen: 1.5, rayCurl: 0.3, phyllary: '#4a6a30' } },
  pincushion: { group: 'pincushion', head: { type: 'pincushion', cover: 0.8, outerK: 1.9 } },
};

const P = (form, o) => ({ form, group: FORMS[form].group, ...o, head: { ...FORMS[form].head, ...o.head } });

export const PERENNIALS = {
  delphinium: P('spike', { label: 'Delphinium', tags: ['delphinium', 'larkspur', 'delphinium elatum', 'blue', 'cobalt', 'violet', 'spike', 'tall', 'cottage', 'border', 'perennial', 'spur'],
    note: 'Tall dense spires of open spurred flowers in true blue, each with a dark bee at its eye, over deeply cut leaves.',
    height: 1.6, stemR: 0.006, bend: 0.06, sway: 0.45, stem: '#4f7a3a', plant: { stalks: [1, 2], clump: 0.06, spread: 0.06 },
    head: { color: '#3a5ad0', ramp: ['#2a3aa8', '#3a5ad0', '#9ab0f0'], bell: 'delphinium', flare: 1.25, spur: 0.7, eye: 'delphinium-bee', eyeCol: '#2a1a3a', size: 0.065, count: 34, from: 0.5, nod: 0.05, taper: 0.55 },
    leaves: { shape: 'fl-buttercup', color: '#3f6e34', n: 8, size: 0.16, arr: 'basal', rise: 0.5, arch: 0.45, petiole: 0.14, stemLeaves: 4, stemShape: 'fl-buttercup' } }),
  echinacea: P('daisy', { label: 'Purple coneflower', tags: ['coneflower', 'purple coneflower', 'echinacea', 'echinacea purpurea', 'pink', 'magenta', 'purple', 'daisy', 'cone', 'prairie', 'perennial', 'bees', 'butterflies'],
    note: 'Rosy purple rays hanging down from a tall bristly orange-brown cone, on stiff branching stems.',
    height: 0.85, stemR: 0.0032, bend: 0.12, sway: 0.7, stem: '#4e6a34', plant: { stalks: [1, 3], clump: 0.05, branch: 1, buds: [0, 1] },
    head: { color: '#c8508e', ramp: ['#a03a78', '#c8508e', '#eaa6c8'], size: 0.1, rays: 15, ray: 'echinacea-ray', rayLen: 0.5, rayOpen: 2.05, rayCurl: -0.15, rayTwist: 0.35, rayCup: 0.3, disc: 'echinacea-disc', discR: 0.3, dome: 1.1, phyllaries: 14, far: 'echinacea-far' },
    leaves: { shape: 'fl-lance', color: '#3f6a30', n: 6, size: 0.12, arr: 'basal', rise: 0.45, arch: 0.4, petiole: 0.06, stemLeaves: 3 } }),
  yarrow: P('umbel', { label: 'Yarrow', tags: ['yarrow', 'achillea', 'achillea millefolium', 'milfoil', 'white', 'pink', 'flat head', 'umbel', 'meadow', 'prairie', 'perennial', 'feathery'],
    note: 'Flat plates of tiny florets on stiff stems over soft feathery leaves; white in the wild, pink to cerise in gardens.',
    height: 0.6, stemR: 0.0022, bend: 0.14, sway: 0.9, stem: '#6a8250', plant: { stalks: [2, 4], clump: 0.05, spread: 0.1, branch: 1 },
    head: { color: '#f2e8ea', ramp: ['#d8b0c0', '#f2e8ea', '#fbfaf4'], petal: 'yarrow', size: 0.09, rays: 18, flat: 1, umbellet: 8, florR: 0.0024, carpet: { florR: 0.0036, umbellet: 8 } },
    leaves: { shape: 'fl-feather', color: '#5a7e44', n: 7, size: 0.13, arr: 'basal', rise: 0.55, arch: 0.5, stemLeaves: 4, stemSize: 0.08 } }),
  knautia: P('pincushion', { label: 'Knautia', tags: ['knautia', 'knautia macedonica', 'scabious', 'pincushion', 'crimson', 'wine', 'red', 'button', 'wiry', 'perennial', 'bees', 'cottage', 'prairie'],
    note: 'Small crimson pincushions dancing on long wiry branching stems, pale pins standing out of each.',
    height: 0.7, stemR: 0.0013, bend: 0.3, sway: 1.25, stem: '#5a7442', plant: { stalks: [3, 5], clump: 0.07, spread: 0.3, branch: 1, buds: [1, 2] },
    head: { color: '#8a1438', ramp: ['#5a0a26', '#8a1438', '#c04a6e'], petal: 'knautia', outer: 'knautia-outer', far: 'knautia-outer', size: 0.032, count: 44, florR: 0.0024, pins: '#f0d8e4', phyllary: '#5a7442' },
    leaves: { shape: 'fl-lance', color: '#4a6e3a', n: 7, size: 0.13, arr: 'basal', rise: 0.4, arch: 0.45, stemLeaves: 2 } }),
  // the candles (the spike head of florets in whorls, HEADS.spike), the masterwort's pincushion in a collar of bracts, the vervain's flat clusters
  mullein: P('spike', { label: 'Mullein', group: 'spike', tags: ['mullein', 'verbascum', 'verbascum olympicum', 'yellow', 'candle', 'candelabra', 'tall', 'woolly', 'silver', 'grey', 'spike', 'perennial', 'gravel', 'dry'],
    note: 'A candelabra of tall yellow candles over a big rosette of woolly silver-grey leaves.',
    height: 1.7, stemR: 0.007, bend: 0.06, sway: 0.4, stem: '#a8b098', plant: { stalks: [2, 3], clump: 0.05, spread: 0.12 },
    head: { type: 'spike', color: '#f4cc1c', ramp: ['#d8a810', '#f4cc1c', '#fae68a'], petal: 'verbascum', calyx: '#a8b098', size: 0.015, whorls: 22, per: 4, from: 0.45, reach: 1.1, calyxK: 0, buds: 0.8, core: 0.7 },
    leaves: { shape: 'fl-ovate', color: '#a8b0a0', n: 9, size: 0.34, arr: 'basal', rise: 0.25, arch: 0.35, stemLeaves: 3, stemSize: 0.12 } }),
  'woodland-sage': P('spike', { label: 'Woodland sage', group: 'spike', tags: ['woodland sage', 'salvia', 'salvia nemorosa', 'sage', 'violet', 'purple', 'blue', 'spike', 'short', 'perennial', 'bees', 'prairie', 'border'],
    note: 'A dense clump of upright violet spikes with purple bracts, knee high.',
    height: 0.5, stemR: 0.0018, bend: 0.12, sway: 0.9, stem: '#5a6a48', plant: { stalks: [5, 8], clump: 0.07, spread: 0.12 },
    head: { type: 'spike', color: '#6a48c0', ramp: ['#4a2a98', '#6a48c0', '#a890e0'], petal: 'salvia', calyx: '#5a3a78', size: 0.0055, whorls: 11, per: 3, from: 0.55, reach: 0.9, calyxK: 0, buds: 0.75, core: 0.6 },
    leaves: { shape: 'fl-lance', color: '#4e6a3a', n: 7, size: 0.08, arr: 'basal', rise: 0.45, arch: 0.4, stemLeaves: 2 } }),
  'blazing-star': P('spike', { label: 'Blazing star', group: 'spike', tags: ['blazing star', 'liatris', 'liatris spicata', 'gayfeather', 'purple', 'magenta', 'spike', 'fluffy', 'prairie', 'perennial', 'butterflies'],
    note: 'Fluffy rosy-purple spikes that open from the top down, over grassy leaves.',
    height: 0.75, stemR: 0.0028, bend: 0.06, sway: 0.7, stem: '#5a7a42', plant: { stalks: [2, 4], clump: 0.05, spread: 0.06 },
    head: { type: 'spike', color: '#a24ac0', ramp: ['#7a2a98', '#a24ac0', '#d8a8ea'], petal: 'liatris', calyx: '#6a4a6a', size: 0.0062, whorls: 22, per: 5, from: 0.55, reach: 1.0, calyxK: 0, buds: 0.7, topDown: true, core: 0.8 },
    leaves: { shape: 'fl-linear', color: '#4e7a3a', n: 10, size: 0.22, hw: 0.004, arr: 'tuft', rise: 1.0, arch: 0.6, stemLeaves: 6, stemShape: 'fl-linear', stemSize: 0.1 } }),
  masterwort: P('pincushion', { label: 'Masterwort', tags: ['masterwort', 'astrantia', 'astrantia major', 'pincushion', 'white', 'pink', 'blush', 'papery', 'woodland', 'cottage', 'perennial'],
    note: 'Blush-white pincushions held in a ruff of papery green-tipped bracts, on branching stems.',
    height: 0.6, stemR: 0.0018, bend: 0.2, sway: 1.0, stem: '#5a7442', plant: { stalks: [2, 4], clump: 0.06, spread: 0.2, branch: 2, buds: [0, 1] },
    head: { color: '#ecd4dc', ramp: ['#c890a8', '#ecd4dc', '#fbf6f8'], petal: 'knautia-outer', far: 'knautia-outer', size: 0.034, count: 28, florR: 0.0026, pins: '#f8f0f2', collar: 'astrantia-bract', collarN: 16, collarLen: 0.7, collarCol: '#e8d8de' },
    leaves: { shape: 'fl-buttercup', color: '#3f6a34', n: 6, size: 0.12, arr: 'basal', rise: 0.5, arch: 0.4, petiole: 0.14, stemLeaves: 2, stemShape: 'fl-buttercup' } }),
  'russian-sage': P('spike', { label: 'Russian sage', group: 'spike', tags: ['russian sage', 'perovskia', 'salvia yangii', 'lavender blue', 'blue', 'silver', 'haze', 'airy', 'gravel', 'dry', 'perennial', 'prairie'],
    note: 'An airy haze of tiny lavender-blue flowers on many fine silver stems.',
    height: 1.1, stemR: 0.0022, bend: 0.14, sway: 1.0, stem: '#b4bab0', plant: { stalks: [5, 8], clump: 0.1, spread: 0.22, branch: 1 },
    head: { type: 'spike', color: '#8a8ad8', ramp: ['#6a6ab8', '#8a8ad8', '#c4c8f0'], petal: 'perovskia', calyx: '#9a9ab8', size: 0.0075, whorls: 12, per: 4, from: 0.45, reach: 1.2, calyxK: 0, buds: 0.85, core: 0.5 },
    leaves: { shape: 'fl-feather', color: '#a0aa98', n: 5, size: 0.07, arr: 'basal', rise: 0.6, arch: 0.4, stemLeaves: 3, stemSize: 0.05 } }),
  verbena: P('umbel', { label: 'Purpletop vervain', tags: ['vervain', 'verbena', 'verbena bonariensis', 'purpletop', 'lilac', 'purple', 'tall', 'see-through', 'airy', 'wiry', 'perennial', 'butterflies', 'prairie'],
    note: 'Small flat lilac clusters held high on tall wiry branching stems you can see through.',
    height: 1.5, stemR: 0.0022, bend: 0.1, sway: 1.1, stem: '#5a7442', plant: { stalks: [2, 3], clump: 0.05, spread: 0.12, branch: 2 },
    head: { color: '#9a5ad0', ramp: ['#6a3aa8', '#9a5ad0', '#c8a0ea'], petal: 'verbena', size: 0.055, rays: 10, flat: 0.85, umbellet: 6, florR: 0.0036, carpet: { florR: 0.0032, umbellet: 6 } },
    leaves: { shape: 'fl-lance', color: '#4a6a38', n: 3, size: 0.08, arr: 'basal', rise: 0.5, arch: 0.4, stemLeaves: 3, stemSize: 0.06 } }),
};
export const PERENNIAL_ORDER = Object.keys(PERENNIALS);

/*
 * the existing spires, improved: the foxglove's bells down one side of the spire over a big rosette, sometimes a second, shorter spire; the lupin's palmate leaves (a fan of leaflets on a long stalk),
 * several spires to a clump and a denser spire
 */
export const ENHANCE = {
  foxglove: { form: 'spike', plant: { stalks: [1, 2], clump: 0.05, spread: 0.08 },
    head: { oneSide: true, count: 28 },
    leaves: { shape: 'fl-ovate', color: '#4a7a3a', n: 12, size: 0.26, arr: 'basal', rise: 0.3, arch: 0.55, stemLeaves: 5, stemSize: 0.14 } },
  lupin: { form: 'spike', height: 1.0, plant: { stalks: [1, 2], clump: 0.06, spread: 0.07 },
    head: { count: 36, from: 0.45 },
    leaves: { shape: 'fl-lance', color: '#4a7a3a', n: 8, size: 0.075, arr: 'palmate', leaflets: 9, petiole: 0.2, rise: 0.55, stemLeaves: 1, stemSize: 0.055 } },
};
/* the ornamental onion: a drift of a few drumsticks to a clump at varied heights, the thin leaves already yellowing at flowering */
ENHANCE['allium-drumstick'] = { form: 'pincushion', height: 0.75, plant: { stalks: [1, 3], clump: 0.035, spread: 0.08 },
  leaves: { shape: 'fl-linear', color: '#6a8a50', n: 3, size: 0.25, hw: 0.004, arr: 'basal', rise: 0.8, arch: 1.0, yellow: 0.5 } };
export const perennialOf = (id) => PERENNIALS[id]?.form ?? ENHANCE[id]?.form ?? null;
