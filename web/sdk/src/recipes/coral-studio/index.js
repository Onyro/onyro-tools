// coral-studio/index.js: CORAL STUDIO IN OUR APP. Reef vault is the first Library item: one element with its three saved examples as presets (one shared crown fed by every branch; separate cushions; separate cushions with their own polyps). Add > My elements, the brush, a carpet layer and a recipe cluster, on meshlets through the solid route with the still material (no positionNode), near, mid and low levels by screen size and the far card past them. CORAL_STUDIO_SCHEMA, CORAL_STUDIO_PRESETS, resolveStudio(K) the knobs CORAL_STUDIO_ELEMENTS { libraryId: playground entry } CORAL_STUDIO_KINDS { key: MESH_KINDS row } studioGeometry(THREE, K, level) a cached BufferGeometry (hero | near | mid | low) The playground's Randomize and Vary are ours (sdk/src/recipes/randomize.js): colour-vary.patch) cannot happen here.
import { livingLike } from '../../shading/living-skin.js'; import { roundRows } from '../../shading/look-rounds.js';   /* the living skin's four sliders */
import { madeStill } from '../still-maker.js';
import { num, int, colr, hex } from '../alien-sheets/blocks.js';
import { presets as SPECIES, limits, coralStudioGeometry, coralStudioGeometryAsync, clampKnobs, LEVELS, CAPS, BARK_PAD } from './geometry.js';
import { coralStudioMaterial, LIVE_KEYS } from './material.js';

const G = (d, group, x = {}) => ({ ...d, group, ...x });
const L = (k) => limits[k];
/* Shape, Body, Crown, Branching, Surface, Colour */
export const CORAL_STUDIO_SCHEMA = {
  height: G(num(3.45, ...L('height').slice(0, 2), 'how tall it stands (m)', 'height'), 'shape', { main: 0, tier: 'essential' }),
  trunk: G(int(55, ...L('trunk').slice(0, 2), 'the trunk\'s girth, per cent of the species\' own', 'trunk %'), 'body', { main: 1, tier: 'essential' }),
  leaders: G(int(3, ...L('leaders').slice(0, 2), 'how many trunks rise from the foot', 'leaders', { norandom: true }), 'body', { main: 2, tier: 'essential' }),
  spread: G(num(1.19, ...L('spread').slice(0, 2), 'how far the trunks part', 'spread'), 'body', { main: 3, tier: 'essential' }),
  bend: G(num(0.25, ...L('bend').slice(0, 2), 'how far the whole coral leans', 'lean'), 'shape', { main: 4, tier: 'essential' }),
  flute: G(num(0.49, ...L('flute').slice(0, 2), 'how deep the grooves run along trunks and branches', 'fluting'), 'body', { main: 5, tier: 'essential' }),
  width: G(num(1.16, ...L('width').slice(0, 2), 'how wide the crown fans out (m)', 'fan width'), 'crown', { main: 6, tier: 'essential' }),
  depth: G(int(7, ...L('depth').slice(0, 2), 'how many times the branches fork under the crown', 'branching', { norandom: true }), 'branching', { main: 7, tier: 'essential' }),
  relief: G(num(0.59, ...L('relief').slice(0, 2), 'how high the crown rises over its branches (m)', 'crown rise'), 'crown', { main: 8, tier: 'essential' }),
  polyp: G(num(0.092, ...L('polyp').slice(0, 2), 'the polyp rosettes\' radius (m); 0 none', 'polyps'), 'crown', { main: 9, tier: 'essential' }),
  cushion: G(int(68, ...L('cushion').slice(0, 2), 'how full the crown cushions are, per cent', 'cushion %'), 'crown', { main: 10, tier: 'essential' }),
  bridges: G(num(0.89, ...L('bridges').slice(0, 2), 'how many branches join their neighbours (a lattice under the crown)', 'lattice'), 'branching', { main: 11, tier: 'essential' }),
  shared: G(int(1, 0, 1, 'one shared crown fed by every branch, or a separate cushion per leader', 'one shared cushion', { toggle: true, norandom: true }), 'crown', { main: 12, tier: 'essential' }),
  capDetail: G(int(0, 0, 1, 'separate cushions: their own fine polyps (area and facing sampled)', 'individual cushion polyps', { toggle: true, norandom: true, when: { shared: 0 } }), 'crown', { main: 13, tier: 'essential' }),
  frills: G(int(0, ...L('frills').slice(0, 2), 'rolled skirts in tiers round the shared crown\'s wall; 0 none', 'frills', { when: { shared: 1 } }), 'crown', { tier: 'fine' }),
  wave: G(int(80, ...L('wave').slice(0, 2), 'how much the skirts ruffle, per cent', 'wave %', { when: { shared: 1 } }), 'crown', { tier: 'fine' }),
  maze: G(int(0, ...L('maze').slice(0, 2), 'brain-coral channels over the shared crown; 0 none', 'brain folds', { when: { shared: 1 } }), 'crown', { tier: 'fine' }),
  rootTint: G(colr('#374453', 'the trunk at its foot', 'root'), 'colour', { main: 20, sub: 'Body', tier: 'essential' }),
  stemTint: G(colr('#90aaa3', 'the trunks and branches', 'stem'), 'colour', { main: 21, sub: 'Body', tier: 'essential' }),
  tipTint: G(colr('#ff8869', 'the crown and the polyps', 'crown'), 'colour', { main: 22, sub: 'Crown', tier: 'essential' }),
  crestTint: G(colr('#ffdfa6', 'the polyp tips and the ridges of the folds', 'ridge'), 'colour', { sub: 'Tips', tier: 'fine' }),
  frillTint: G(colr('#ffdda1', 'the skirts\' rolled edge', 'frill edge'), 'colour', { sub: 'Crown', tier: 'fine' }),
  pore: G(num(1, 0, 6, 'the pore relief: polyp cells, grain, threads and pits in the skin', 'pore relief', { live: true }), 'surface', { main: 25, tier: 'essential' }),
  barkAmount: G(num(1, 0, 4, 'bark irregularity: the trunks\' shared sway by elevation and their weathered clefts and scales', 'bark irregularity', { live: true }), 'surface', { main: 26, tier: 'essential' }),
  iridescence: G(num(1.12, 0, 4, 'the pearl film at the shoulders, its hue turning as you orbit', 'iridescence', { live: true }), 'surface', { main: 27, tier: 'essential' }),
  curvatureLight: G(num(0.88, 0, 4, 'crests catch light, recesses go darker', 'curvature highlights', { live: true }), 'surface', { main: 28, tier: 'essential' }),
  fresnel: G(num(0.84, 0, 4, 'the rim of colour at grazing angles, tinted by the part', 'Fresnel rim', { live: true }), 'surface', { main: 29, tier: 'essential' }),
  through: G(num(0.5, 0, 2, 'the scene\'s light passing through the soft cushions, polyps and membranes (lit by every light, never see-through)', 'light through', { live: true }), 'surface', { main: 30, tier: 'essential' }),
  ...roundRows('coral studio', () => livingLike({ group: 'surface' })),
  detail: { type: 'enum', default: 'hero', options: LEVELS, desc: 'which detail level the stage draws: hero (full), near, mid or low, as a carpet draws them by screen size', plain: 'detail level', group: 'shape', tier: 'fine', norandom: true },
  seed: int(894, 1, 999999, 'which coral of this kind', 'seed'),
};
const SKIP = new Set(['seed', 'detail']);
/* knobs: defaults, clamped; no frills or maze on separate cushions, capDetail 0 when a save omits it, tones from the three tints */
export const SUPPORTED = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
export function resolveStudio(K0 = {}) {
  const K = { ...K0 }, out = { id: SUPPORTED.includes(+K.id) ? +K.id : 8 };
  const sp = SPECIES[out.id - 1];
  if (K.tones && !K.rootTint) { const [a, b, c] = String(K.tones).split(' '); Object.assign(K, { rootTint: '#' + a, stemTint: '#' + b, tipTint: '#' + c }); }
  for (const [k, d] of Object.entries(CORAL_STUDIO_SCHEMA)) {
    const v = K[k] ?? (k in sp ? sp[k] : undefined);
    if (d.type === 'enum') out[k] = d.options.includes(v) ? v : d.default;
    else if (d.type === 'color') out[k] = /^#[0-9a-f]{6}$/i.test(v ?? '') ? v : d.default;
    else { let x = +v; if (v == null || !Number.isFinite(x)) x = d.default; x = Math.max(d.min, Math.min(d.max, x)); out[k] = d.type === 'integer' ? Math.round(x) : x; }
  }
  if (!out.shared) { out.maze = 0; if (out.id !== 10) out.frills = 0; }   /* Ruffle bloom wears its skirts on separate stems */
  out.name = sp.name; out.span = +(K.span ?? 88); out.skirt = !!K.skirt; out.tones = [out.rootTint, out.stemTint, out.tipTint].map((c) => c.slice(1)).join(' ');
  return out;
}

/* the three saved Vault examples (fixtures 08-shared, 08-plain, 08-polyps): seed 894 */
const VAULT = { id: 8, seed: 894, height: 3.45, trunk: 55, leaders: 3, spread: 1.19, bend: 0.25, flute: 0.49, width: 1.16, depth: 7, relief: 0.59, polyp: 0.092, cushion: 68, bridges: 0.89, frills: 0, wave: 80, maze: 0,
  rootTint: '#374453', stemTint: '#90aaa3', tipTint: '#ff8869', crestTint: '#ffdfa6', frillTint: '#ffdda1', pore: 1, barkAmount: 1, iridescence: 1.12, curvatureLight: 0.88, fresnel: 0.84, through: 0.5 };
export const CORAL_STUDIO_PRESETS = {
  'Reef vault': { about: 'One continuous soft crown fed by every branch, ringed with polyp rosettes, on three fluted teal trunks', knobs: { ...VAULT, shared: 1, capDetail: 0 } },
  'Reef vault, separate cushions': { about: 'Each leader carries its own cushion: the plain version', knobs: { ...VAULT, shared: 0, capDetail: 0 } },
  'Reef vault, cushion polyps': { about: 'Separate cushions, each covered in its own fine polyps', knobs: { ...VAULT, shared: 0, capDetail: 1 } },
};
export const STUDIO_DEFAULTS = resolveStudio(CORAL_STUDIO_PRESETS['Reef vault'].knobs);

export const PART_NAMES = ['stem', 'branch', 'bridge', 'cushion', 'polyp', 'crown', 'skirt', 'membrane'];
const GEO = new Map();
/** one level's geometry, cached by the shape knobs and the level (the skin knobs never rebuild; barkAmount is baked, so it is part of the key) */
const keyOf = (K, level) => JSON.stringify(Object.fromEntries(Object.entries(K).filter(([k]) => !LIVE_KEYS.includes(k) || k === 'barkAmount').filter(([k]) => k !== 'detail'))) + '|' + level;
function dressed(g, K, key) {
  /* trunk, limbs, canopy; the polyps glow */
  const parts = {}, pa = g.attributes.partId; for (let i = 0; i < g.index.count; i += 3) { const n = PART_NAMES[pa.getX(g.index.getX(i))]; parts[n] = (parts[n] ?? 0) + 1; }
  g.userData = { ...g.userData, recipe: 'coral-studio', species: K.name, avgLum: 0.42, parts, partRoles: { 0: 'trunk', 1: 'limbs', 2: 'limbs', 3: 'canopy', 4: 'canopy', 5: 'canopy', 6: 'canopy', 7: 'canopy' }, masks: { glow: [4], edge: [6, 7] } };
  if (globalThis.__rowCacheOff) return g;   /* a mesh lane's worker keeps no levels (mesh-off.js meshJob) */
  if (GEO.size > 24) { const k0 = GEO.keys().next().value; GEO.delete(k0); }
  GEO.set(key, g); return g;
}
export function studioGeometry(THREE, K0, level = 'hero') {
  THREE_ ??= THREE;
  const K = resolveStudio(K0), key = keyOf(K, level), had = GEO.get(key); if (had) return had;
  return dressed(coralStudioGeometry(THREE, K, level), K, key);
}
/* the same, yielding between the budget guard's builds */
export async function studioGeometryAsync(THREE, K0, level = 'hero', o = {}) {
  THREE_ ??= THREE;
  const K = resolveStudio(K0), key = keyOf(K, level), had = GEO.get(key); if (had) return had;
  const g = await coralStudioGeometryAsync(THREE, K, level, o);
  return GEO.get(key) ?? dressed(g, K, key);
}

let THREE_ = null;
export { LEVELS, CAPS, SKIP, clampKnobs };
