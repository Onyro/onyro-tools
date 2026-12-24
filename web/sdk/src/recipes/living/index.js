// living/index.js: THE REEF MAKER AND ITS LIBRARY ITEMS IN OUR APP. coral/index.js CORAL_ELEMENTS (the playground, Save, Save as new), coral/members.js MESH_KINDS. No route of its own. REEF_ITEMS { key: { library, name, K, about, words, tags } } the twelve seabed lives, and five crosses and bolder ones LIVING_ELEMENTS { libraryId: playground entry } the maker itself (component-reef-maker) and every item, one schema (flat.js), every item a preset of every other LIVING_KINDS { key: MESH_KINDS row } reef-maker and one row an item loadLiving() -> Promise the growth, the skin and the panel (full.js), brought in by the first living thing opened, placed or grown; every row carries it as `load`
import { madeStill } from '../still-maker.js';
import { PARTS } from './contract.js';
import { REEF_SCHEMA, SECTIONS, LOOK_KEYS, flatten, unflatten, resolveFlat } from './flat.js';
import { SPECIES, CROSSES, ALIENS } from './species.js';
import { REEF_SIZES } from './sizes.js';
import { reckon } from './reckon.js';

/* THE OTHER HALF COMES WITH THE FIRST LIVING THING (full.js): a page that only knows of them reads this file alone. A tool in Node has it at once: it walks every kind's geometry in one pass */
let FULL = null, coming = null; export const loadLiving = () => (coming ??= import('./full.js').then((m) => (FULL = m), (e) => { coming = null; throw e; }));
if (globalThis.process?.versions?.node && !globalThis.WorkerGlobalScope) await loadLiving();
const need = () => { if (!FULL) throw new Error('living: not loaded yet (await row.load() first)'); return FULL; };
const LEVELS = ['hero', 'near', 'mid', 'low'], levelOf = (l) => (LEVELS.includes(l) || l === 'draft' ? l : ['near', 'mid', 'low'][Math.min(2, Math.max(0, (l | 0) - 1))]);
export const livingGeo = (...a) => need().livingGeo(...a), livingMaterial = (...a) => need().livingMaterial(...a), livingGeoAsync = async (...a) => (await loadLiving()).livingGeoAsync(...a);
const TAGS = ['reef maker', 'seabed', 'reef', 'underwater', 'sea life', 'living', 'onyro'];
const ROWS = [
  ['bull-kelp', 'Bull kelp', SPECIES['bull kelp'], { gloss: 0.7, through: 1.3, sheen: 0.4, glow: 0, pores: 0 }, 'A whip of a stipe three metres tall with one pear float, long ruffled blades streaming from it and a fist of claws in the rock', ['kelp', 'kelp forest', 'giant kelp', 'seaweed', 'nereocystis'], ['kelp', 'seaweed', 'algae', 'olive gold']],
  ['bladder-wrack', 'Bladder wrack', SPECIES['bladder wrack'], { gloss: 0.72, through: 0.9, glow: 0, pores: 0.1 }, 'Leathery olive straps forking again and again, a midrib, paired blisters either side of it and swollen ends', ['wrack', 'seaweed', 'rockweed', 'fucus'], ['wrack', 'seaweed', 'algae', 'olive']],
  ['sea-lettuce', 'Sea lettuce', SPECIES['sea lettuce'], { gloss: 0.62, through: 1.8, sheen: 0.5, glow: 0, pores: 0 }, 'Thin bright green sheets tumbling over each other from one point, ruffled and notched, no two the same size', ['green seaweed', 'ulva', 'lettuce', 'algae'], ['seaweed', 'algae', 'green', 'ruffled']],
  ['posidonia', 'Posidonia meadow', SPECIES.posidonia, { gloss: 0.45, through: 1.2, glow: 0, pores: 0 }, 'A thick mat of ribbons off creeping rhizomes: every length, tips bent, broken and torn, old ones brown over a felt of dead sheaths', ['seagrass', 'sea grass', 'eelgrass', 'neptune grass', 'meadow'], ['seagrass', 'meadow', 'ground', 'green']],
  ['sea-whip', 'Red sea whip', SPECIES['sea whip'], { gloss: 0.4, through: 1, sheen: 0.6, glow: 0.1 }, 'Scarlet whips from one crust, some single, some forking low or late, furred with open polyps', ['gorgonian', 'whip coral', 'sea whips'], ['coral', 'gorgonian', 'red', 'polyps']],
  ['sea-pen', 'Orange sea pen', SPECIES['sea pen'], { gloss: 0.55, through: 1.5, sheen: 0.6, glow: 0.25 }, 'A fleshy quill standing in the sand: a bare stalk, then two ranks of overlapping leaves, longest in the middle', ['sea pens', 'pen coral', 'quill'], ['coral', 'orange', 'feather', 'sand']],
  ['barrel-sponge', 'Giant barrel sponge', SPECIES['barrel sponge'], { gloss: 0.12, through: 0.4, sheen: 0.3, glow: 0, pores: 1 }, 'A fat rough barrel with a wall as thick as a hand, ragged broken ribs and a deep dark throat', ['sponge', 'barrel', 'sponges'], ['sponge', 'terracotta', 'vessel']],
  ['vase-sponge', 'Azure vase sponge', SPECIES['vase sponge'], { gloss: 0.25, through: 1.6, sheen: 0.7, glow: 0.35, pores: 0.4, skinFilm: 0.5 }, 'Thin azure goblets that flare wide to a folded lip, one big and its smaller sisters', ['vase', 'sponge', 'blue sponge', 'goblet'], ['sponge', 'violet', 'blue', 'vessel']],
  ['feather-star', 'Feather star', SPECIES['feather star'], { gloss: 0.4, through: 1.2, sheen: 0.7, glow: 0.2 }, 'A small cup on hooked claws, two dozen long arms sweeping out and curling in, feathered to the tip', ['crinoid', 'feather stars', 'sea lily'], ['crinoid', 'crimson', 'gold', 'arms']],
  ['feather-duster', 'Feather duster worms', SPECIES['tube worm'], { gloss: 0.3, through: 1.2, sheen: 0.6, glow: 0.15 }, 'Papery ringed tubes on one stone, each with a dense spiral crown of feathered rays', ['tube worm', 'tube worms', 'fan worm', 'sabella'], ['worm', 'plume', 'cream', 'rose']],
  ['sea-squirts', 'Blue sea squirts', SPECIES['sea squirt colony'], { gloss: 0.75, through: 1.6, sheen: 0.8, glow: 0.4, skinFilm: 0.5 }, 'A crowd of soft glassy bags on one lump, each with a mouth on top and a second at its shoulder, all sizes', ['sea squirt', 'tunicate', 'ascidian', 'squirts'], ['tunicate', 'blue', 'lime', 'colony']],
  ['carnation-coral', 'Carnation coral', SPECIES['soft coral'], { gloss: 0.5, through: 1.3, sheen: 0.7, glow: 0.3 }, 'A pale fleshy trunk that splits into fat arms, each ending in a cauliflower of rosy polyps', ['soft coral', 'tree coral', 'dendronephthya', 'cauliflower coral'], ['coral', 'soft coral', 'pink', 'polyps']],
  ['sargasso-gold', 'Sargasso gold', CROSSES.sargassum, { gloss: 0.6, through: 1.3, glow: 0.1, pores: 0 }, 'Bladder wrack crossed onto a branching stem: a bush of small toothed blades hung with golden berries', ['sargassum', 'gulfweed', 'seaweed bush', 'floating weed'], ['seaweed', 'cross', 'gold', 'berries']],
  ['ember-chalice', 'Ember chalice', CROSSES['plumed vase'], { gloss: 0.3, through: 1.6, sheen: 0.8, glow: 0.5, skinFilm: 0.6 }, 'A violet vase sponge crossed with a feather star: ember plumes curling up from the whole of its folded lip', ['plumed vase', 'feathered sponge', 'chalice'], ['cross', 'alien', 'violet', 'ember', 'plumes']],
  ['orchid-tide', 'Orchid tide', ALIENS['lantern whip'], { gloss: 0.6, through: 1.7, sheen: 1, glow: 0.8, skinFilm: 0.7 }, 'A black fluted stem that twists over and hangs a cascade of ruffled blooms, magenta to sea green at the rim', ['alien orchid', 'braided stem', 'orchid', 'lantern whip'], ['alien', 'orchid', 'magenta', 'bioluminescent']],
  ['violet-oracle', 'Violet oracle', ALIENS['crowned throat'], { gloss: 0.5, through: 1.4, sheen: 1, glow: 0.7, skinFilm: 0.7 }, 'A twisted ribbed column opening into a deep folded mouth, a golden plume rising out of its throat', ['alien throat', 'oracle', 'plumed column'], ['alien', 'violet', 'copper', 'vessel']],
];
export const REEF_ITEMS = Object.fromEntries(ROWS.map(([slug, name, g, look, about, words, tags]) => ['living-' + slug, { library: 'component-living-' + slug, name, K: flatten(g, look), about, words: [name.toLowerCase(), ...words], tags: [...new Set([...TAGS, ...tags])] }]));
export const MAKER = { key: 'reef-maker', library: 'component-reef-maker', name: 'Reef maker', about: 'Anything that lives on the seabed: pick a body, shape it, let the current run over it, cross two, save what you like' };
export const REEF_PRESETS = Object.fromEntries(Object.values(REEF_ITEMS).map((r) => [r.name, { about: r.about, knobs: r.K, component: r.library }]));
export const REEF_DEFAULTS = REEF_ITEMS['living-carnation-coral'].K;

/*
 * how tall one stands and how wide its crown is: measured for the items as they come, else reckoned from the knobs (reckon.js). Never grown here: this is read by getters, on the page and
 * A copy is drawn at its mesh's own metres whatever this says (natural, coral/members.js placedScale)
 */
const same = (A, B) => Object.keys(REEF_SCHEMA).every((k) => LOOK_KEYS.includes(k) || A[k] === B[k]);
const sizeBox = (key, base) => { let last = null; return (K) => { const t = REEF_SIZES[key], F = resolveFlat({ ...base, ...(K ?? {}) }); if (t && same(F, base)) return t; const q = JSON.stringify(F); if (last?.q !== q) last = { q, b: reckon(unflatten(F)) }; return last.b; }; };
const farOf = (K) => [1, 3, 5].map((i) => +(parseInt(K.colMid.slice(i, i + 2), 16) / 255).toFixed(2));

function entryOf(key, r, first) {
  const P = { [first]: REEF_PRESETS[first], ...REEF_PRESETS }, over = (K) => resolveFlat({ ...r.K, ...(K ?? {}) });
  return {
    meta: { id: key, library: r.library, name: r.name, kind: 'component', words: r.about, tags: r.tags ?? TAGS, realm: 'abstract-organic' },
    load: loadLiving, schema: REEF_SCHEMA, defaults: r.K, PRESETS: P, roles: {},
    contract: { format: 'recipe-contract/1', reads: [], writes: ['Cd', 'curvature', 'occlusion', 'curveu', 'partId', 'seed', 'uv', 'thick', 'flex'], knobs: 'schema', materials: { skin: 'alien-sheets/material.js on materials/blocks/skin.js' }, parts: PARTS, uses: ['translucent'], size_m: [0.03, 6], detail: { far: 'far card (far-bake.mjs)', low: `level low (3,000 cap)`, mid: `level mid (6,000 cap)`, near: `level near (15,000 cap)`, hero: `level hero (200,000, the stage)` } },
    build: null, geometry: (THREE, K) => livingGeo(THREE, over(K), over(K).detail), geometryAsync: async (THREE, K, i, o) => { const k = over(K); return livingGeoAsync(THREE, k, k.detail, { ...o, clock: k.detail === 'hero' ? (await loadLiving()).STAGE.hero : undefined }); },   /* the maker's stage: its hero alone has a clock */
    levels: (THREE, K) => ['near', 'mid', 'low'].map((l) => livingGeo(THREE, over(K), l)), stillMaterial: (THREE, TSL, K, o = {}) => madeStill(livingMaterial(THREE, TSL, over(K), o)),
    layout: () => [{ at: [0, 0, 0], yaw: 0, scale: 1, knobs: {} }], material: (H, K) => ({ mat: livingMaterial(H.THREE, H.TSL, over(K), { move: true }), attach: (m) => { m.frustumCulled = false; } }),
    decorate: (client, H) => { for (const [n, p] of Object.entries(REEF_PRESETS)) if (client.presets[n]?.component === MAKER.library) client.presets[n].component = p.component; return need().decorateReef(client, H, { sections: SECTIONS }); }, play: 'mesh',   /* a preset here is a Library item of its own: Save keeps a variation with that item, Save as new makes a child of it */
  };
}
export const LIVING_ELEMENTS = { [MAKER.library]: entryOf(MAKER.key, { ...MAKER, K: REEF_DEFAULTS, tags: TAGS }, 'Carnation coral'), ...Object.fromEntries(Object.entries(REEF_ITEMS).map(([key, r]) => [r.library, entryOf(key, r, r.name)])) };
const kindOf = (key, r, member) => { const box = sizeBox(key, r.K); return { library: member, member, defaults: r.K, load: loadLiving, natural: true, geometry: (THREE, K, lod) => livingGeo(THREE, { ...r.K, ...K }, levelOf(lod)), geometryAsync: (THREE, K, lod) => livingGeoAsync(THREE, { ...r.K, ...K }, levelOf(lod)),
  material: (THREE, TSL, K, o) => madeStill(livingMaterial(THREE, TSL, { ...r.K, ...K }, { bakedThick: o?.bakedThick })), far: farOf(r.K), sheet: [0.05, 5], size: (K) => box(K).h, crownK: (K) => box(K).k, addKind: 'plant', name: r.name, words: r.words ?? ['reef maker'] }; };
/** the MESH_KINDS rows (coral/members.js wraps each with its mk) */
export const LIVING_KINDS = { [MAKER.key]: { ...kindOf(MAKER.key, { ...MAKER, K: REEF_DEFAULTS }, null), tool: true },   /* the maker is a tool, not a thing to place: no library id, so Add never lists it; */ ...Object.fromEntries(Object.entries(REEF_ITEMS).map(([key, r]) => [key, kindOf(key, r, r.library)])) };
