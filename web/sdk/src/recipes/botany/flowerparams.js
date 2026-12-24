// Flowers as a recipe in the shape of the recipe preset model (sdk/src/presets/presets.js): schema, defaults, validate, variant, resolve, presets. Recipe id 'botany-flower'.
// The dials move a flower inside its species; the species (flora.js FLOWERS) fixes the structure: a head, petals, a spike or an umbel. Pots and climbers are objects (flora.js POTS, CLIMBERS) with presets that name them.
import { FLOWERS, FLOWER_ORDER, HANGING_ORDER, POTS, CLIMBERS } from './flora.js';
import { ARRANGEMENT_STYLES, ARRANGEMENT_ORDER } from './arrangement.js';
import { FLOWER_OWN, hasFlowerForm, flowerKey, moveOwn } from './forms.js';   /* a flower's old and new shape */
import { mulberry32Raw } from '../../attrs/noise.js';

const num = (def, min, max, desc, group, extra = {}) => ({ type: 'number', default: def, min, max, desc, group, ...extra });
const col = (def, desc, group = 'Colour') => ({ type: 'color', default: def, desc, group });

export const FLOWER_SCHEMA = {
  flower: { type: 'string', enum: [...FLOWER_ORDER], default: 'poppy', desc: 'Which flower', group: 'Shape', vary: 0 },
  /* which engine draws it: ours (blooms.js) or the meadow engine for the flowers it has; the six it brought draw with it either way */
  engine: { type: 'string', enum: ['ours', 'meadow'], default: 'ours', desc: 'Which engine draws the flower: ours, or the meadow engine (veins, light through petals, baked cards) for the flowers it knows', group: 'Shape', vary: 0, tier: 'more', plain: 'flower engine', words: ['meadow engine', 'veined petals', 'our flowers'] },
  height: num(0.55, 0.02, 2.2, 'Height of the plant', 'Shape', { unit: 'm', vary: 0.3 }),
  headSize: num(1, 0.5, 2, 'Size of the flower head (1 = the species)', 'Shape', { vary: 0.35 }),
  stemBend: num(0.2, 0, 0.8, 'How far the stem leans', 'Shape', { vary: 0.5 }),
  petalColor: col('#e0301e', 'Petal colour'),
  leafColor: col('#4f8a38', 'Leaf colour'),
  leafSize: num(1, 0.5, 2, 'Leaf size', 'Detail', { vary: 0.3 }),
  windGain: num(1, 0, 2, 'How far it sways', 'Motion', { vary: 0.25 }),
  /* the meadow engine's knobs, one name each (height carries its size, stemBend its bend, windGain its windBend). for: meadow = the flowers that draw with it, and its meadows */
  leafiness: num(1, 0, 2, "How many leaves each plant carries", 'Shape', { vary: 0.25, tier: 'more', plain: "leafy", words: ["leafier","bare stems"], for: ['meadow'] }),
  heads: num(1, 0.3, 2.5, "How many flower heads and branches each plant makes", 'Shape', { vary: 0.25, tier: 'essential', plain: "how many flowers", words: ["more flowers","fewer flowers","a single head","smothered in flowers"], for: ['meadow'] }),
  petalCup: num(1, 0, 2, "How cupped the petals are; 0 lies flat, 2 closes into a bowl", 'Shape', { vary: 0.25, tier: 'more', plain: "cupped petals", words: ["cupped","flat open petals","closed bowls"], for: ['meadow'] }),
  petalRuffle: num(1, 0, 3, "How crinkled and wavy the petal edges are", 'Shape', { vary: 0.25, tier: 'more', plain: "ruffled petals", words: ["crinkled","ruffled","smooth petals"], for: ['meadow'] }),
  budShare: num(0.25, 0, 1, "Share of heads still in bud on a plant", 'Shape', { vary: 0.25, tier: 'essential', plain: "buds", words: ["more buds","just opening","all open","early summer"], for: ['meadow'] }),
  spentShare: num(0.15, 0, 1, "Share of heads already over: seed heads and faded petals", 'Shape', { vary: 0.25, tier: 'more', plain: "gone over", words: ["seed heads","going over","late summer","fresh"], for: ['meadow'] }),
  detail: num(1, 0.5, 2, "Mesh detail of full plants near the camera; lower is cheaper", 'Detail', { vary: 0, tier: 'expert', plain: "mesh detail", words: ["performance","finer petals"], for: ['meadow'] }),
  translucency: num(1, 0, 3, "How much sunlight shines through petals and leaves from behind", 'Light', { vary: 0.25, tier: 'essential', plain: "light through petals", words: ["glowing petals","backlit","against the sun","opaque"], for: ['meadow', 'ours'] }),
  petalLight: num(1, 0, 3, "Strength of the back-lit glow of the petals (the sun's colour through them)", 'Light', { vary: 0, tier: 'more', plain: "petal light", words: ["glowing petals","brighter petals","dim petals"], for: ['ours'] }),
  petalBlock: num(0, 0, 1, "How the light through a petal is made: 0 the petal's own back-light (as it was), 1 the translucent block (one thin sheet shared with leaves and the element tools); in between mixes them", 'Light', { vary: 0, tier: 'more', plain: "petal light model", words: ["block glow","translucent block","old petal glow"], for: ['ours'] }),
  backlightFocus: num(3, 0.5, 12, "How tightly that glow gathers around the sun", 'Light', { vary: 0.25, tier: 'expert', plain: "backlight focus", words: ["only into the sun","soft glow"], for: ['meadow'] }),
  gloss: num(1, 0, 2, "Shine on glossy petals and leaves, such as buttercups and roses", 'Light', { vary: 0.25, tier: 'more', plain: "glossy", words: ["glossy petals","shiny","matt"], for: ['meadow'] }),
  colourJitter: num(0.12, 0, 0.5, "How far each plant's colour drifts from its neighbours", 'Colour', { vary: 0.25, tier: 'more', plain: "colour variety", words: ["varied colours","all alike"], for: ['meadow'] }),
  saturation: num(1, 0, 1.6, "Colour strength of every plant", 'Colour', { vary: 0.25, tier: 'more', plain: "colour strength", words: ["vivid","faded","washed out"], for: ['meadow'] }),
  baseShade: num(0.45, 0, 1, "Light reaching the base of each plant; low gives the dark floor of a dense meadow, 1 is none", 'Light', { vary: 0.25, tier: 'more', plain: "dark meadow floor", words: ["dense meadow","open ground"], for: ['meadow'] }),
  veins: num(1, 0, 2, "Veins, grain and a little relief on petals and leaves; 0 is smooth", 'Detail', { vary: 0.25, tier: 'more', plain: "veins", words: ["veined petals","smooth petals"], for: ['meadow'] }),
  glow: num(0, 0, 3, "Inner light of the Onyro florets (real flowers carry none)", 'Light', { vary: 0, tier: 'more', plain: "inner glow", words: ["glowing flowers","dreamlike","onyro"], for: ['meadow'] }),
  pearl: num(0, 0, 1.5, "Pearly rainbow sheen on the Onyro petals", 'Colour', { vary: 0, tier: 'more', plain: "pearly", words: ["pearly","iridescent","nacre"], for: ['meadow'] }),
  flutter: num(1, 0, 3, "The small quick tremble of petals in a breeze", 'Motion', { vary: 0.25, tier: 'more', plain: "petal flutter", words: ["fluttering","still petals"], for: ['meadow'] }),
  gust: num(0.6, 0, 1, "How gusty the wind is: 0 a steady breeze, 1 waves across the field", 'Motion', { vary: 0.25, tier: 'more', plain: "gusts", words: ["gusty","waves across the meadow","steady breeze"], for: ['meadow'] }),
  density: num(10, 0.5, 60, "Flowering plants per square metre where flowers grow (a meadow)", 'Field', { vary: 0.25, tier: 'essential', plain: "how many flowers", words: ["denser meadow","thick with flowers","sparse","a scatter"], for: ['meadow'] }),
  grass: num(14, 0, 60, "Grass tufts per square metre: the floor layer between the flowers (a meadow)", 'Field', { vary: 0.25, tier: 'essential', plain: "grass between", words: ["long grass","more grass","bare ground"], for: ['meadow'] }),
  clumping: num(0.6, 0, 1, "How much plants gather in clumps of their own kind instead of scattering (a meadow)", 'Field', { vary: 0.25, tier: 'more', plain: "clumps", words: ["in clumps","scattered evenly"], for: ['meadow'] }),
  drift: num(9, 2, 40, "Size of the colour drifts, in metres (a meadow)", 'Field', { vary: 0.25, tier: 'more', plain: "drift size", words: ["big drifts","small patches"], for: ['meadow'] }),
  patchiness: num(2, 0.5, 6, "How sharply one colour patch gives way to the next (a meadow)", 'Field', { vary: 0.25, tier: 'more', plain: "patchy", words: ["patchy","blended"], for: ['meadow'] }),
  bareness: num(0.25, 0, 0.9, "Share of the ground that is grassy with few flowers (a meadow)", 'Field', { vary: 0.25, tier: 'more', plain: "bare patches", words: ["gaps of grass","full of flowers"], for: ['meadow'] }),
  growTime: num(6, 0, 20, "Seconds the field takes to grow in, patch by patch", 'Motion', { vary: 0, tier: 'expert', plain: "grow-in time", words: ["slow grow","instant"], for: ['meadow'] }),
  nearDist: num(9, 3, 25, "Distance in metres where full plants give way to cards", 'Detail', { vary: 0, tier: 'expert', plain: "detail distance", words: ["performance","sharper far flowers"], for: ['meadow'] }),
  midDist: num(42, 15, 120, "Distance where cards give way to the painted speckle", 'Detail', { vary: 0, tier: 'expert', plain: "card distance", words: ["performance"], for: ['meadow'] }),
  speckle: num(1, 0, 2, "Strength of the painted flower speckle in the distance", 'Detail', { vary: 0.25, tier: 'more', plain: "far colour", words: ["colourful far meadow","plain far grass"], for: ['meadow'] }),
  form: { type: 'string', enum: ['first', 'second'], enumFor: (p) => (hasFlowerForm(p?.flower) ? ['first', 'second'] : ['first']), default: 'first', desc: 'Old shape is the plant as older scenes have it; New shape is the same plant drawn again, the one every new one takes', group: 'Shape', vary: 0, tier: 'essential', plain: 'old or new shape', words: ['new shape', 'old shape', 'the flower as it was'] },   /* said only when chosen, so a flower saved before validates to the same record */
  seed: { type: 'integer', default: 1, min: 1, max: 99999, desc: 'Growth seed', group: 'Shape', vary: 0 },
};
/* the flower's light knobs -> the botany setter's keys (B.set), one canonical name each: Petal light, Light through petals, Petal light model. The uniforms are the botany instance's own (scene-wide): the flower last shown or placed sets them. */
export const FLOWER_LOOK_KEYS = ['petalLight', 'translucency', 'petalBlock'];
export function flowerLookPatch(params = {}) { const out = {}; for (const k of FLOWER_LOOK_KEYS) if (params[k] != null && Number.isFinite(+params[k])) out[k] = +params[k]; return out; }
export function flowerDefaults(name = 'poppy') {
  const S = FLOWERS[name] ?? FLOWERS.poppy, d = Object.fromEntries(Object.entries(FLOWER_SCHEMA).map(([k, v]) => [k, v.default]));
  d.flower = name in FLOWERS ? name : 'poppy'; d.height = S.height; d.stemBend = S.bend; d.petalColor = S.head.color; d.leafColor = S.leaves.color; delete d.form; return d;
}
export function validateFlower(params = {}) {
  const nm = params.flower in FLOWERS ? params.flower : 'poppy', base = flowerDefaults(nm), out = {}, form = hasFlowerForm(nm) && (params.form === 'second' || params.form === 'first') ? params.form : null; if (form) { params = moveOwn(params, form); if (form === 'second') Object.assign(base, FLOWER_OWN[nm]?.[1]); }   /* a dial still at the other shape's own number follows the switch */
  for (const [k, d] of Object.entries(FLOWER_SCHEMA)) {
    if (k === 'form') { if (form) out.form = form; continue; }
    let v = params[k] ?? base[k];
    if (d.type === 'number' || d.type === 'integer') { v = +v; if (!Number.isFinite(v)) v = base[k]; v = Math.min(d.max, Math.max(d.min, v)); if (d.type === 'integer') v = Math.round(v); } else if (d.enum && !d.enum.includes(v)) v = base[k];
    out[k] = v;
  }
  return out;
}
/** dials -> the spec flora.js builds from */
export function resolveFlower(params = {}) {
  const p = validateFlower(params), S = JSON.parse(JSON.stringify(FLOWERS[flowerKey(p)]));
  S.height = p.height; S.bend = p.stemBend; S.head.color = p.petalColor; S.leaves.color = p.leafColor; S.leaves.size *= p.leafSize; S.windGain = p.windGain; S.sway = (S.sway ?? 1) * p.windGain;
  if (S.head.size) S.head.size *= p.headSize;
  if (S.head.layers) for (const L of S.head.layers) { L.len *= p.headSize; L.wid *= p.headSize; }
  if (S.head.radius) S.head.radius *= p.headSize;
  S.stemR *= Math.sqrt(p.height / FLOWERS[flowerKey(p)].height); S.params = p; return S;
}
export function variantFlower(params, seed = 1, amount = 0.5) {
  const p = validateFlower(params), out = { ...p }; let s = (seed * 2246822519) >>> 0;
  const rnd = mulberry32Raw(s);
  for (const [k, d] of Object.entries(FLOWER_SCHEMA)) if (d.type === 'number' && d.vary) out[k] = Math.min(d.max, Math.max(d.min, p[k] + (rnd() + rnd() + rnd() - 1.5) * 1.15 * d.vary * amount * 0.44 * (d.max - d.min)));
  const h = p.petalColor, r = parseInt(h.slice(1, 3), 16), g = parseInt(h.slice(3, 5), 16), b = parseInt(h.slice(5, 7), 16), k = 1 + (rnd() - 0.5) * 0.35 * amount, sh = (rnd() - 0.5) * 24 * amount, cl = (v) => Math.max(0, Math.min(255, Math.round(v)));
  out.petalColor = '#' + [cl(r * k + sh), cl(g * k - sh * 0.4), cl(b * k + sh * 0.3)].map((v) => v.toString(16).padStart(2, '0')).join(''); out.seed = 1 + Math.floor(rnd() * 99998);
  return out;
}
export const flowerRecipe = { meta: { id: 'botany-flower', label: 'Flowers', tags: ['flower', 'flowers', 'wildflower', 'meadow', 'garden', 'petals', 'bloom', 'blossom', 'bouquet', 'vase', 'spike', 'umbel', 'head', 'pot', 'balcony', 'climber', 'hanging', 'wisteria'], note: 'Flowers for close-ups: curved translucent petals, 22 species, buds that open.', S: 0 }, schema: FLOWER_SCHEMA, defaults: flowerDefaults, validate: validateFlower, variant: variantFlower, resolve: resolveFlower };

const base = (id, name, S, extra) => ({ format: 'recipe-preset/1', id, name, recipe: 'botany-flower', seed: 1, motion: { wind: 1, words: ['sways in the wind'] }, interaction: { touch: 'sways', note: 'stems and leaves bend away from a ball or a hand' }, lock: ['flower', 'seed'], camera: null, ...extra,
  tags: ['flower', 'botany', ...(extra.tags ?? [])], searchText: [name, id, ...(S.tags ?? []), S.note ?? ''].join(' ').toLowerCase() });
export function flowerPreset(name) {
  const S = FLOWERS[name], d = flowerDefaults(name);
  return base('botany-flower-' + name, S.label, S, { params: d, palette: [d.petalColor, d.leafColor], proxy: { shape: 'cylinder', radius: 0.25, height: S.height }, tags: [name, ...S.tags], description: `${S.label}: ${S.note}` });
}
export const FLOWER_PRESETS = Object.fromEntries(FLOWER_ORDER.map((k) => [k, flowerPreset(k)]));
/** pots and climbers are objects of the botany recipes too (not dials): presets that name them */
export const OBJECT_PRESETS = [
  ...Object.entries(POTS).map(([id, S]) => base('botany-pot-' + id, S.label, S, { params: flowerDefaults('poppy'), object: { kind: 'pot', id }, palette: [S.color], proxy: { shape: 'cylinder', radius: 0.15, height: 0.45 }, tags: ['potted plant', ...S.tags], description: S.note })),
  ...HANGING_ORDER.map((id) => { const S = FLOWERS[id]; return base('botany-hanging-' + id, S.label + ' (hanging)', S, { params: flowerDefaults('poppy'), object: { kind: 'hanging', id }, palette: [S.head.color, S.leaves.color], proxy: { shape: 'cylinder', radius: 0.15, height: S.height }, tags: ['hanging', 'ceiling', ...S.tags], description: S.note }); }),
  ...ARRANGEMENT_ORDER.map((id) => { const A = ARRANGEMENT_STYLES[id]; return base('botany-arrangement-' + id, A.label, { tags: ['bouquet', 'arrangement', 'vase', 'table', 'florist', id], note: A.note }, { params: flowerDefaults('rose'), object: { kind: 'arrangement', id }, palette: ['#d4234a', '#f2a2bc'], proxy: { shape: 'cylinder', radius: 0.2, height: 0.75 }, tags: ['bouquet', 'arrangement', 'vase', 'table', id], description: A.note }); }),
  ...Object.entries(CLIMBERS).map(([id, S]) => base('botany-climber-' + id, S.label, S, { params: flowerDefaults('poppy'), object: { kind: 'climber', id }, palette: [S.bract, S.leaf], proxy: { shape: 'box', w: 4, h: 2.6, d: 0.3 }, tags: ['climber', ...S.tags], description: S.note })),
];
globalThis.__botanyFlowerPresets = [...Object.values(FLOWER_PRESETS), ...OBJECT_PRESETS];
