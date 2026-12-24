// bundle-knobs.js: the radial bundle's knobs as the playground and every other page hold them.
import { CROWN_KEYS, CROWN_DEFAULTS } from '../../materials/crown-shade.js';
import { LBUNDLE_WORDS, LBUNDLE_DEFAULTS, lbundleValidate, flatSplit, BAKE_BYTES_PER_TRI } from '../components/lbundle.js';
import { CARD_DEFAULTS } from '../components/dendrite-cards.js';

// the look's knobs (live uniforms, never a rebuild): the colours, and the ribbons' tips, sheer, gloss and midrib; bed and bedSpread are drawn, not built the pearl look: pearl on, the share of blades in the second role, the two roles' colours, the gold rim, the grooves, the iridescence
export const BUNDLE_LOOK_KEYS = ['trunkTint', 'crownTint', 'tipTint', 'tipFrom', 'sheer', 'gloss', 'midrib', 'breakup', 'bed', 'bedSpread', 'swayWave', 'pearl', 'roleMix', 'tintA', 'tintB', 'goldRim', 'grooves', 'irid', ...CROWN_KEYS];
// every knob with words gets its default when a preset leaves it out (a slider never reads an empty value)
const FILL = { ...CROWN_DEFAULTS }; for (const k of Object.keys(LBUNDLE_WORDS)) { const d = LBUNDLE_DEFAULTS[k] ?? CARD_DEFAULTS[k]; if (d !== undefined) FILL[k] = d; }   /* the crown shading's rim colour too (a colour knob in the Crown shading section: unset, the colour tools read undefined.slice and the panel failed to open) */
/** a bundle's knobs as the playground holds them (every worded knob filled, validated) */
export const bundleFill = (k) => lbundleValidate({ ...FILL, ...k });
/* a saved variation's knobs as they were when it was saved: a knob added since takes the bundle's default (its old behaviour), never the preset's new value */
export const bundleRestore = (kn) => ({ ...LBUNDLE_DEFAULTS, ...kn });
/** the knobs that shape the mesh (the look's and the drawn-only knobs aside): what the build worker gets */
export const bundleShape = (k) => {
  const o = { ...k }; for (const x of BUNDLE_LOOK_KEYS) delete o[x];
  /* the by-split knobs at their off values are not part of the shape, so every old build key, cache and cluster file stays what it was */
  for (const x of ['spreadRamp', 'ratioRamp']) if (flatSplit(o[x])) delete o[x];
  if (!(+o.tipSpread > 0)) { delete o.tipSpread; delete o.tipSplit; }
  if (o.clusterTone !== 'cards' || o.crownMode !== 'baked') delete o.clusterTone;
  for (const x of ['clusterGrow', 'clusterThick']) if (!(+o[x] > 0) || +o[x] === 1 || o.crownMode !== 'baked') delete o[x];   /* the baked crown's cover at its off value is not part of the shape */
  /* the saved size is the same ask as a triangle target (about BAKE_BYTES_PER_TRI bytes a triangle in the gzipped cluster file); the build and the cluster key read bakeTarget alone, off is absent */
  if (!(+o.bakeTarget > 0) && +o.bakeMB > 0) o.bakeTarget = Math.round((+o.bakeMB * 1e6) / BAKE_BYTES_PER_TRI);
  delete o.bakeMB; if (!(+o.bakeTarget > 0) || o.crownMode !== 'baked') delete o.bakeTarget;
  return o;
};
