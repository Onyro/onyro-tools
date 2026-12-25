// coral/index.js: THE CORAL FAMILY. - the radial bundle's two Library items: drawn with the coral look (sdk/src/materials/coral-look.js) and, on the seaweed, the shared pearl (sdk/src/materials/pearl.js) - the members and parts, each a component graph with its variations - the small meshes: the glass stone (glass-stone.js on the glass member), the white pearl grass (pearl-grass.js) and the moss cushion (moss-cushion.js), carpet members in a scene Each entry: { meta: { id, library, name, kind, words, tags, realm }, schema (plain words and ranges), defaults, PRESETS ({ name: { knobs, about } }), roles (palette role -> colour), contract, build(knobs, { preview }) (pure: meshes as arrays, no three.js; null for the small meshes, which build with THREE: geometry(THREE, knobs)), play: 'bundle' | 'component' | 'mesh' (the playground client: play-bundle.js, play-component.js, play-mesh.js) } CORAL_ELEMENTS { libraryId: entry } coralElement(id) the entry for a Library id (or a graph id such as 'coral-mass') CORAL_REALM 'abstract-organic': the world these belong to playClientFor(H, id, { asset, extraPresets }) -> Promise<client> the playground client for a Library item (a derived element: its asset's `playground` names the source and knobs)
import { LBUNDLE_PRESETS, LBUNDLE_WORDS, LBUNDLE_DEFAULTS, lbundleValidate, lbundlePreview, bundleMeshes } from '../components/lbundle.js';
import { DEFORM_KNOBS } from '../components/deform.js';
import { GLASS_STONE_SCHEMA, GLASS_STONE_DEFAULTS, GLASS_STONE_VARIATIONS, GLASS_TINTS, glassStoneGeometry, glassStoneMaterial } from './glass-stone.js';
import { pearlTuft } from './pearl-grass.js';
import { mossCushion } from './moss-cushion.js';
import { BLOOM_SCHEMA, BLOOM_DEFAULTS, BLOOM_PRESETS, BLOOM_PALETTES, coralBloomGeometry, coralBloomMaterial, bloomUpgrade } from '../coral-bloom.js';
import { FLUTED_ELEMENT } from '../fluted-anemone.js';
import { DISC_ELEMENT } from '../disc-anemone.js';
import { meta as FILAMENT_CUP_META, FILAMENT_CUP_SCHEMA, FILAMENT_CUP_DEFAULTS, FILAMENT_CUP_PRESETS, filamentCupGeometry, filamentCupUpgrade } from '../filament-cup.js';
import { filamentCupMaterial } from '../filament-cup-material.js';
import { ALIEN_SHEET_ELEMENTS } from '../alien-sheets/index.js';
import { HYBRID_ELEMENTS } from '../hybrid/index.js';   /* hybrid trees, a tree skeleton dressed in anemone parts, with the Remix section */
import { CORAL_STUDIO_MAKER } from '../coral-studio/maker.js';

import { LIVING_ELEMENTS } from '../living/index.js';   /* the Reef maker and its seabed lives */
export const CORAL_REALM = 'abstract-organic';
export const CORAL_TAGS = ['abstract organic', 'coral', 'alien', 'onyro', 'pastel'];
const num = (def, min, max, desc, x = {}) => ({ type: 'number', default: def, min, max, desc, ...x }), int = (def, min, max, desc, x = {}) => ({ type: 'integer', default: def, min, max, desc, ...x });
const seeded = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };

// ---- the radial bundle (two Library items over one recipe)
const bundleOf = (library, name, words, roles) => {
  const PRESETS = Object.fromEntries(Object.entries(LBUNDLE_PRESETS).filter(([, p]) => p.component === library).map(([n, p]) => [n, { knobs: { ...p.knobs, ...(p.look ?? {}) }, about: p.words }]));
  return { meta: { id: library.replace(/^component-/, ''), library, name, kind: 'component', words, tags: [...CORAL_TAGS, 'radial bundle'], realm: CORAL_REALM }, schema: LBUNDLE_WORDS, defaults: LBUNDLE_DEFAULTS, PRESETS, roles,
    contract: { format: 'recipe-contract/1', reads: [], writes: [], knobs: 'schema', materials: { body: 'material-coral-look', blades: 'shader-pearl' }, parts: [], uses: ['shader-pearl'], size_m: [0.3, 6], detail: { far: null, low: null, mid: null, hero: 'build' } },
    build: (knobs, { preview = false } = {}) => { const k = lbundleValidate({ ...LBUNDLE_DEFAULTS, ...knobs }); return bundleMeshes(preview ? lbundlePreview(k) : { lod: 0, ...k }); }, play: 'bundle' };
};
const LOOK_ROLES = { trunk: '#6f8f8a', limb: '#e9806d', tip: '#fcd8c8', ivory: '#f5f0e4', shade: '#c3d2cf', vein: '#a8c0cc', bark: '#8197a3', blush: '#d8958f' };

// ---- the small meshes
const PEARL_GRASS_SCHEMA = { stalks: int(6, 2, 14, 'how many pearl-tipped stalks rise from one tuft', { plain: 'stalks' }), height: num(0.24, 0.08, 0.6, 'how tall the tallest stalk stands (m)', { plain: 'height' }),
  lean: num(0.32, 0, 0.9, 'how far the stalks lean out from the root (radians)', { plain: 'lean' }), pearlMin: num(0.005, 0.002, 0.02, 'the smallest pearl\'s radius (m)', { plain: 'small pearls', group: 'shape' }),
  pearlMax: num(0.01, 0.003, 0.03, 'the biggest pearl\'s radius (m)', { plain: 'big pearls' }), seed: int(7, 1, 99999, 'seed') };
const pearlKnobs = (k) => { const o = { ...k }; if (Array.isArray(o.pearl)) { o.pearlMin = o.pearl[0]; o.pearlMax = o.pearl[1]; delete o.pearl; } return o; };
const MOSS_SCHEMA = { r: num(0.11, 0.04, 0.4, 'how wide a cushion is across (m)', { plain: 'width' }), h: num(0.05, 0.01, 0.15, 'how high it domes (m)', { plain: 'height' }), lumps: int(7, 2, 14, 'how many fused mounds make one cushion', { plain: 'mounds' }), seed: int(5, 1, 99999, 'seed') };
const ring = (n, R, f) => Array.from({ length: n }, (_, i) => f(i, i === 0 ? 0 : R * Math.sqrt(i / n), i * 2.39996));
const vertexMat = (H, rough) => ({ mat: new H.THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: rough, metalness: 0 }) });

export const CORAL_ELEMENTS = {
  'component-coral-tree-bundle': bundleOf('component-coral-tree-bundle', 'Coral tree bundle', 'The radial bundle (an L-system swept and fused into one skin): coral trees with lacy dendritic crowns, tendrils, seaweed ribbons and the pearl flame.', { ...LOOK_ROLES }),
  'component-glass-stone': { meta: { id: 'glass-stone', library: 'component-glass-stone', name: 'Glass stone', kind: 'component', words: 'River-worn glass: a pebble or a marble of coloured glass, clear or frosted, a bright rim where the light catches its edge.', tags: [...CORAL_TAGS, 'glass', 'stone'], realm: CORAL_REALM },
    schema: { ...GLASS_STONE_SCHEMA, ...DEFORM_KNOBS }, defaults: { ...GLASS_STONE_DEFAULTS, upLift: 0, upTwist: 0 }, PRESETS: GLASS_STONE_VARIATIONS, roles: { ...GLASS_TINTS },
    contract: { format: 'recipe-contract/1', reads: [], writes: [], knobs: 'schema', materials: { glass: 'material-glass-member' }, parts: [], uses: [], size_m: [0.02, 1.2], detail: { far: null, low: null, mid: 'instances', hero: 'build' } },
    build: null, geometry: (THREE, K) => glassStoneGeometry(THREE, K),
    layout: (K, preview) => ring(preview ? 3 : 6, K.size * 1.6, (i, d, a) => ({ at: [Math.cos(a) * d, K.size * 0.3 * (0.55 + 0.45 * K.roundness), Math.sin(a) * d], yaw: a * 1.7, scale: K.size * (1 - 0.06 * i), knobs: { seed: K.seed + i } })),
    material: (H, K) => { const { mat, glass } = glassStoneMaterial(H.THREE, H.TSL, H.glassMember, K, { sunDir: [H.SUN.x, H.SUN.y, H.SUN.z] }); return { mat, attach: (m) => glass.attach(m) }; }, play: 'mesh' },
  'component-pearl-grass': { meta: { id: 'pearl-grass', library: 'component-pearl-grass', name: 'White pearl grass', kind: 'component', words: 'A meadow of thin short stalks, each tipped with a small white pearl, swaying gently.', tags: [...CORAL_TAGS, 'grass', 'pearls', 'carpet member'], realm: CORAL_REALM },
    schema: { ...PEARL_GRASS_SCHEMA, ...DEFORM_KNOBS }, defaults: Object.fromEntries(Object.entries({ ...PEARL_GRASS_SCHEMA, ...DEFORM_KNOBS }).map(([k, d]) => [k, d.default])),
    PRESETS: { 'white pearl grass': { knobs: { stalks: 7, height: 0.2, lean: 0.32, pearlMin: 0.0045, pearlMax: 0.009, seed: 3 }, about: 'the valley\'s floor: short stalks, small pearls' }, 'tall skirt': { knobs: pearlKnobs({ stalks: 5, height: 0.32, lean: 0.4, pearl: [0.006, 0.012], seed: 9 }), about: 'taller, fewer stalks with bigger pearls, for the feet of trees and masses' } },
    roles: { stalk: '#aebfb2', stalkTop: '#ebefe6', pearl: '#fdfbf6', blush: '#f3e2dc' }, fromItem: pearlKnobs,
    contract: { format: 'recipe-contract/1', reads: [], writes: [], knobs: 'schema', materials: {}, parts: [], uses: [], size_m: [0.08, 0.6], detail: { far: 'carpet cards', low: 'carpet cull', mid: null, hero: 'carpet mesh member' } },
    build: null, geometry: (THREE, K) => pearlTuft(THREE, { stalks: K.stalks, height: K.height, lean: K.lean, pearl: [K.pearlMin, Math.max(K.pearlMin, K.pearlMax)], seed: K.seed }),
    layout: (K, preview) => { const R = seeded(K.seed * 31 + 7); return ring(preview ? 7 : 24, K.height * 1.3, (i, d, a) => ({ at: [Math.cos(a) * d, 0, Math.sin(a) * d], yaw: R() * 6.28, scale: 0.75 + 0.5 * R(), knobs: { seed: K.seed + i * 13 } })); },
    material: (H) => vertexMat(H, 0.42), play: 'mesh' },
  'component-moss-cushion': { meta: { id: 'moss-cushion', library: 'component-moss-cushion', name: 'Moss cushion', kind: 'component', words: 'A low lumpy cushion of moss: a few fused mounds, darker in the folds, a fine stipple.', tags: [...CORAL_TAGS, 'moss', 'carpet member'], realm: CORAL_REALM },
    schema: { ...MOSS_SCHEMA, ...DEFORM_KNOBS }, defaults: Object.fromEntries(Object.entries({ ...MOSS_SCHEMA, ...DEFORM_KNOBS }).map(([k, d]) => [k, d.default])), PRESETS: { 'moss cushion': { knobs: { r: 0.12, h: 0.05, lumps: 7, seed: 5 }, about: 'the valley\'s moss: low, a few mounds' } },
    roles: { grass: '#d9e4d4', fold: '#5f6f5c' },
    contract: { format: 'recipe-contract/1', reads: [], writes: [], knobs: 'schema', materials: {}, parts: [], uses: [], size_m: [0.04, 0.4], detail: { far: 'carpet cards', low: 'carpet cull', mid: null, hero: 'carpet mesh member' } },
    build: null, geometry: (THREE, K) => mossCushion(THREE, K),
    layout: (K, preview) => ring(preview ? 3 : 7, K.r * 2.6, (i, d, a) => ({ at: [Math.cos(a) * d, 0, Math.sin(a) * d], yaw: a, scale: 1 - 0.07 * i, knobs: { seed: K.seed + i * 7 } })),
    material: (H) => vertexMat(H, 0.9), play: 'mesh' },
  /* meshlet-ready (opaque, front side, no motion) */
  'component-coral-bloom': { meta: { id: 'coral-bloom', library: 'component-coral-bloom', name: 'Coral bloom', kind: 'component', words: 'A layered, ruffled bloom of flowing petal sheets round a dense core of finger-like folds, on a twisting fibrous stalk with budding nubs at its foot: coral and sea anemone, peach cream at the rims to deep violet in the folds.', tags: [...CORAL_TAGS, 'bloom', 'petals', 'anemone', 'flower', 'carpet member'], realm: CORAL_REALM },
    schema: { ...BLOOM_SCHEMA, ...DEFORM_KNOBS }, defaults: { ...BLOOM_DEFAULTS, upLift: 0, upTwist: 0 }, PRESETS: BLOOM_PRESETS, upgrade: bloomUpgrade, roles: { ...BLOOM_PALETTES.sheet },
    contract: { format: 'recipe-contract/1', reads: [], writes: [], knobs: 'schema', materials: { bloom: 'coral-bloom (light-through, curvature)' }, parts: ['stalk', 'nub', 'inner', 'secondary', 'outer'], uses: ['light-through'], size_m: [0.2, 0.6], detail: { far: 'impostor', low: 'lod 3', mid: 'lod 2', hero: 'lod 0' } },
    build: null, geometry: (THREE, K) => coralBloomGeometry(THREE, K, { lod: 0 }),
    layout: () => [{ at: [0, 0, 0], yaw: 0, scale: 1, knobs: {} }],
    material: (H, K) => { const { mat } = coralBloomMaterial(H.THREE, H.TSL, K, { sunDir: H.SUN ? [H.SUN.x, H.SUN.y, H.SUN.z] : undefined }); return { mat }; }, play: 'mesh',
  },
  /* one element on the stage, one opaque meshlet-ready material, the playground's rim light through its tips */
  'component-filament-cup': { meta: FILAMENT_CUP_META, schema: FILAMENT_CUP_SCHEMA, defaults: FILAMENT_CUP_DEFAULTS, PRESETS: FILAMENT_CUP_PRESETS, upgrade: filamentCupUpgrade, roles: { rim: '#e38e7b', rimTip: '#f8c9b0', disc: '#7fb7bc', rosette: '#5b8f9a', stalk: '#f1dccb' },
    contract: { format: 'recipe-contract/1', reads: [], writes: ['curvature', 'occlusion', 'curveu', 'partId', 'Cd'], knobs: 'schema', materials: { skin: 'sdk/src/recipes/filament-cup-material.js' }, parts: ['rim', 'disc', 'stalk', 'free'], uses: ['light-through'], size_m: [0.05, 0.15], detail: { far: 'far level', low: 'mid level', mid: 'mid level', hero: 'near level' } },
    build: null, geometry: (THREE, K) => filamentCupGeometry(THREE, K), layout: () => [{ at: [0, 0, 0], yaw: 0, scale: 1, knobs: {} }],
    material: (H, K) => filamentCupMaterial({ THREE: H.THREE, TSL: H.TSL }, K, { L: H.SUNU, clay: H.VIEW?.clay }), play: 'mesh' },
  'component-disc-anemone': DISC_ELEMENT,
  'component-fluted-anemone': FLUTED_ELEMENT,
  ...ALIEN_SHEET_ELEMENTS,
  ...HYBRID_ELEMENTS,   /* the six hybrid tree starters (hybrid/index.js) */
  'component-coral-studio': CORAL_STUDIO_MAKER,
  ...LIVING_ELEMENTS,   /* the Reef maker, twelve seabed lives and five crosses and bolder ones (living/index.js) */
};
/** the entry for a Library id or a graph id */
export function coralElement(id) { return CORAL_ELEMENTS[id] ?? CORAL_ELEMENTS['component-' + id] ?? null; }
/* the bundle's playground words converted, the others as they are */
export function elementKnobs(el) {
  const out = {};
  for (const [k, d] of Object.entries(el.schema ?? {})) {
    if (d.type && d.type !== 'choice' && d.type !== 'colour' && !d.range) { if (d.type !== 'curve') out[k] = { ...d, ...(d.type === 'role' ? { type: 'enum', options: d.options } : {}) }; continue; }
    const def = el.defaults?.[k];
    if (d.type === 'choice') out[k] = { type: 'enum', options: d.options.map((o) => o[0]), default: def ?? d.options[0][0], desc: d.words };
    else if (d.type === 'colour') out[k] = { type: 'color', default: def ?? null, desc: d.words };
    else if (d.range) out[k] = { type: d.int ? 'integer' : 'number', min: d.range[0], max: d.range[1], default: def ?? d.range[0], desc: d.words };
  }
  return out;
}

/** the playground client for a Library item. A derived element (made by Save as new element) carries asset.playground = { from (the source's Library id), preset, knobs }: it opens as its own
 *  preset on its source's client, and its saves go to its own item */
export async function playClientFor(H, id, o = {}) {
  const a = o.asset ?? null, pg = a?.playground?.from ? a.playground : null, srcId = pg?.from ?? id, el = coralElement(srcId); if (!el) return null; await el.load?.();   /* the living things' growth and panel come with the first one opened */
  const extra = { ...(o.extraPresets ?? {}) };
  if (pg) extra[a.name] = { words: a.description ?? a.name, knobs: { ...(el.fromItem ? el.fromItem(pg.knobs ?? {}) : pg.knobs ?? {}) }, component: a.id, panel: LBUNDLE_PRESETS[pg.preset]?.panel };
  let client;
  if (el.play === 'bundle') client = (await import('./play-bundle.js')).bundleClient(H, { extraPresets: extra });
  else {
    if (el.meta.library === 'component-glass-stone' && !H.glassMember) H.glassMember = (await import('../../materials/glass-member.js')).glassMember;
    client = (await import('./play-mesh.js')).meshClient(H, el, { component: el.meta.library, extraPresets: extra });
  }
  // which preset this item opens on: a derived element its own; a bundle item its first preset; else the client's first
  client.openOn = pg ? a.name : Object.keys(el.PRESETS)[0] ?? Object.keys(client.presets)[0];
  client.element = el;
  el.decorate?.(client, H);   /* an element may shape its own client (the hybrid trees' Remix section: slot tiles, Cross, Vary; sdk/src/recipes/remix.js) */
  /* an element's own page check (?<id>test=1, its module mounts window.__<id>Test); any element may carry one */
  if (el.pageTest && new RegExp('[?&]' + el.meta.id.replace(/-/g, '') + 'test=1(&|$)').test(globalThis.location?.search ?? '')) el.pageTest(H, client);
  return client;
}
