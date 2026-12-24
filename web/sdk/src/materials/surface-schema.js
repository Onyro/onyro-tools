// The textured surface materials as one recipe schema: every knob of sdk/src/materials/surface-kit.js, surface-textures.js and weathering.js (surface weather) in the shared shape { type, default, min, max, desc, group, tier, words, to } (C17: the planner reaches every knob; tiers and planner words by hand). Pure data, no three.js: kit kit-wide (every textured surface on the page): hex tiling, height blend, parallax, grain weather the world's weather on a scene; this material's own amount on a preset (each surface takes the larger of the two, times its object's attribute) layer the ground's layer rules, for the layer named by the `layer` knob; cover:<layer> one layer's coverage foliage a leaf or petal material's own object each object's values (attributes tint, seed, age, wetness, lod, attention; a preset sets the default every object starts from) texture:<recipe>:<knob> the baked texture of one recipe (kit-wide; a change re-bakes that texture, about 18 ms) Colours are '#rrggbb' sRGB here; the kit keeps them linear.
import { TERRAIN_KNOBS, LAYER_KNOBS, DETAIL_KNOBS, FOLIAGE_KNOBS, INSTANCE_ATTRIBUTES, linToHex, hexToLin, tintOf, tintHex } from './surface-kit.js';
export { linToHex, hexToLin, tintOf, tintHex };
import { KNOBS as TEXTURE_KNOBS } from './surface-textures.js';
import { WEATHER_KNOBS } from './weathering.js';

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const num = (d, group, to, extra = {}) => ({ type: 'number', default: d.default, min: d.min, max: d.max, desc: d.desc, group, to, ...extra });

/** the ground layers every ground preset draws (one shader for all of them: a preset turns a layer off with coverage 0) */
export const GROUND_LAYERS = ['soil', 'sand', 'grass', 'rock', 'snow'];

/* hand-written tiers and planner words */
const META = {
  wet: { tier: 'essential', words: ['wetter', 'after rain', 'rain soaked', 'puddles', 'drier'] },
  snow: { tier: 'essential', words: ['snowier', 'more snow', 'snow covered', 'frosted', 'less snow', 'snow free'] },
  moss: { tier: 'essential', words: ['mossier', 'mossy', 'lichen', 'clean stone'] },
  wear: { tier: 'essential', words: ['more worn', 'weathered', 'worn', 'pristine'] },
  dust: { tier: 'essential', words: ['dustier', 'dusty', 'dust', 'cleaner', 'no dust'] },
  age: { tier: 'essential', words: ['older', 'ancient', 'aged', 'newer', 'brand new'] },
  tint: { tier: 'essential', words: ['brown tint', 'grey tint', 'recolour', 'tint'] },
  grassCover: { tier: 'essential', words: ['grassier', 'grassy'] },
  rockCover: { tier: 'essential', words: ['rockier', 'more rock', 'stony', 'less rock', 'fewer rocks'] },
  sandCover: { tier: 'essential', words: ['sandier', 'more sand', 'sandy', 'less sand'] },
  streaks: { tier: 'more', words: ['rain streaks', 'streaky', 'more streaks', 'no streaks'] },
  snowCover: { tier: 'more', words: ['snow on the tops', 'snowy ground', 'less ground snow'] },
  soilCover: { tier: 'more', words: ['more soil', 'bare soil', 'less soil'] },
  wetness: { tier: 'more', words: ['this one wetter', 'keep it dry', 'under cover'] },
  seed: { tier: 'more', words: ['another one', 'a different one', 'reroll'] },
  pom: { tier: 'more', words: ['deeper relief', 'recessed joints', 'flatter'] },
  grain: { tier: 'more', words: ['fine grain', 'more grain', 'smoother up close'] },
  translucency: { tier: 'more', words: ['light through the leaves', 'translucent', 'more glow through', 'opaque leaves'] },
  sheen: { tier: 'more', words: ['velvet sheen', 'silky', 'more sheen', 'no sheen'] },
  gloss: { tier: 'more', words: ['glossier leaves', 'waxy', 'matte leaves'] },
  wind: { tier: 'more', words: ['flutter more', 'windier', 'still leaves'] },
  heightBlend: { tier: 'more', words: ['stones through the grass', 'crisp layer edges', 'soft fade'] },
  stochastic: { tier: 'more', words: ['hide the repeats', 'no tiling', 'plain tiling'] },
};
const EXPERT = /^(debug|pomSteps|pomDistance|grainDistance|patchBlend|patchSize|rotation|blendDepth|triplanar|normalStrength|noiseScale|mossFacing|lod|attention|layer|altMin|altMax|slopeMin|slopeMax|steep|soft|breakup|hollow|tile|coverage|width|tip|serration|veins|sheenSoftness)$/;
const tierOf = (k) => META[k]?.tier ?? (EXPERT.test(k) ? 'expert' : 'more');

function build() {
  const S = {};
  const put = (k, d) => { S[k] = { ...d, tier: tierOf(k), ...(META[k]?.words ? { words: META[k].words } : {}) }; };
  for (const [k, d] of Object.entries(TERRAIN_KNOBS)) put(k, num(d, k === 'debug' ? 'Debug' : 'Tiling and blend', 'kit', k === 'debug' ? { desc: 'Paints each ground layer, and each weather mask, a flat colour to show where it wins (1 = on).' } : {}));
  for (const [k, d] of Object.entries(DETAIL_KNOBS)) put(k, num(d, 'Close up', 'kit'));
  for (const [k, d] of Object.entries(WEATHER_KNOBS)) if (k !== 'debug') put(k, num(d, 'Weather', 'weather'));
  put('layer', { type: 'string', enum: GROUND_LAYERS, default: 'grass', desc: 'Which ground layer the layer rules below edit (soil is the base under every other).', group: 'Ground layers', to: 'layer' });
  for (const [k, d] of Object.entries(LAYER_KNOBS)) put(k, num(d, 'Ground layers', 'layer'));
  for (const L of GROUND_LAYERS) put(L + 'Cover', { type: 'number', default: L === 'soil' ? 1 : { sand: 0.55, grass: 0.62, rock: 0.34, snow: 0 }[L], min: 0, max: 1, desc: `How much of the ground the ${L} layer covers (0 = none).`, group: 'Ground layers', to: 'cover:' + L });
  for (const [k, d] of Object.entries(FOLIAGE_KNOBS)) put(k, num(d, 'Leaf and petal', 'foliage'));
  for (const [k, d] of Object.entries(INSTANCE_ATTRIBUTES)) {
    if (k === 'snow' || k === 'moss') continue;   /* an object's own share of snow and moss is the attribute of that name; the knob of that name is the amount (Weather) */
    put(k, d.type === 'color' ? { type: 'color', default: tintHex(d.default), desc: d.desc + ' (#808080 = as authored)', group: 'Each object', to: 'object', attr: k } : num(d, 'Each object', 'object', { attr: k }));
  }
  for (const [rec, K] of Object.entries(TEXTURE_KNOBS)) for (const [k, d] of Object.entries(K)) {
    if (k === 'unused') continue;
    const key = rec + cap(k), to = `texture:${rec}:${k}`;
    S[key] = d.type === 'color' ? { type: 'color', default: linToHex(d.default), desc: d.desc, group: 'Texture: ' + rec, to, tier: 'more' } : { ...num(d, 'Texture: ' + rec, to), tier: k === 'tile' || k === 'relief' ? 'expert' : 'more' };
  }
  return S;
}
export const SURFACE_KIT_SCHEMA = build();

