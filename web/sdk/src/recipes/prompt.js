// A deterministic keyword table (no model call, so it is instant and free); an LLM or the planner may instead emit the JSON parameters directly, validated by the recipe's schema (validate() in index.js clamps and fills in defaults). Each rule: words (any match, whole word or prefix) -> a patch. A patch value is a number/string (set) or { mul } (scale the current value). Order matters: later rules win, so "tall glowing coral" applies tall, then glowing, then coral.

export const PALETTES = {   // [base, mid, tip/top, glow]
  teal: ['#0b3f4a', '#1b9a96', '#7be0d2', '#aaffee'], orange: ['#5a1d08', '#e0661c', '#ffc070', '#ffd9a0'], magenta: ['#3b0a33', '#b21e86', '#ff6ad0', '#ffb4ea'], pink: ['#5b2040', '#e8609a', '#ffc2dd', '#ffe0ee'],
  violet: ['#1d1048', '#6a3fd0', '#c2a4ff', '#e2d4ff'], purple: ['#1d1048', '#6a3fd0', '#c2a4ff', '#e2d4ff'], blue: ['#0a1c4a', '#2a63d0', '#8fc4ff', '#c9e4ff'], cyan: ['#07324a', '#1ab3d0', '#9af0ff', '#d2fbff'],
  green: ['#10301a', '#3d8a2a', '#c4e070', '#d6ff9a'], lime: ['#1c3a0a', '#7acb24', '#e4ff8a', '#f1ffc0'], gold: ['#4a2f08', '#d09a22', '#ffe08a', '#fff0b4'], yellow: ['#4a3d08', '#e0c422', '#fff29a', '#fff8c4'],
  red: ['#3a0808', '#c41e1e', '#ff8a70', '#ffc0b0'], coral: ['#4a1a14', '#ee6a52', '#ffb8a0', '#ffd8c8'], white: ['#4a5560', '#cfd8e0', '#ffffff', '#ffffff'], black: ['#050507', '#16161c', '#46465a', '#8080c0'],
  silver: ['#2a2f36', '#a6b0bc', '#f0f4fa', '#ffffff'], brown: ['#2a1a0c', '#6e4a2a', '#c09a6a', '#e8d0a8'], dry: ['#3a2c10', '#a58a3a', '#e8d8a0', '#fff0c0'], autumn: ['#3a1a08', '#b0541c', '#f0b040', '#ffd890'],
};
const RULES = [   // generic (every recipe): words -> patch keyed by the roles below; recipe files map roles to their own keys in ROLE_KEYS
  { w: ['glow', 'glowing', 'luminous', 'bioluminescent', 'radiant', 'neon', 'lit'], set: { glow: { mul: 2.2, min: 2 }, rim: { mul: 1.3 } } },
  { w: ['dim', 'matte', 'dull', 'plain'], set: { glow: { mul: 0.2 }, rim: { mul: 0.5 } } },
  { w: ['translucent', 'glassy', 'glass', 'see-through', 'transparent', 'jelly', 'jellylike', 'crystal', 'iridescent', 'watery'], set: { glass: 0.85 } },
  { w: ['windy', 'gale', 'stormy'], set: { windGain: { mul: 1.6 }, sway: { mul: 1.6 } } },
  { w: ['calm', 'still', 'sleepy', 'slow'], set: { windGain: { mul: 0.5 }, sway: { mul: 0.5 } } },
  { w: ['dense', 'thick', 'lush', 'overgrown', 'crowded'], set: { density: { mul: 1.6 }, tendrils: { mul: 1.4 }, count: { mul: 1.4 }, meridians: { mul: 1.25 } } },
  { w: ['sparse', 'thin', 'scattered', 'barren'], set: { density: { mul: 0.45 }, tendrils: { mul: 0.6 }, count: { mul: 0.6 } } },
  { w: ['tall', 'long', 'towering', 'lanky'], set: { height: { mul: 1.6 }, tendrilLen: { mul: 1.5 }, length: { mul: 1.5 } } },
  { w: ['short', 'stubby', 'low', 'tiny', 'trimmed', 'lawn'], set: { height: { mul: 0.5 }, tendrilLen: { mul: 0.6 }, length: { mul: 0.6 } } },
  { w: ['fat', 'plump', 'swollen', 'bulbous', 'puffy'], set: { bulge: { mul: 1.25 }, pressure: { mul: 1.2 } } },
];
export const ROLE_KEYS = { colorBase: ['colorBase', 'colorStem', 'colorDeep'], colorMid: ['colorMid', 'colorCap', 'colorBody'], colorTip: ['colorTip', 'colorTop', 'colorEdge'], glowColor: ['glowColor'] };

/** per-recipe words: the same grammar. The recipe id is the key. */
export const RECIPE_RULES = {
  anemone: [
    { w: ['coral', 'reef'], set: { bulge: 0.85, lip: 0.3, ribDepth: 0.5, tendrils: 16, tendrilLen: 0.3, bodyFrac: 0.85 } },
    { w: ['vase', 'goblet', 'trumpet'], set: { lip: 0.05, bulge: 0.8, baseRadius: 0.35, tendrils: 6 } },
    { w: ['ribbed', 'fluted', 'pleated'], set: { ribDepth: 0.7, meridians: { mul: 1.2 } } },
    { w: ['smooth', 'sleek'], set: { ribDepth: 0.1, ribLines: 0 } },
    { w: ['tentacled', 'tendrils', 'hairy', 'shaggy'], set: { tendrils: { mul: 1.8 }, tendrilLen: { mul: 1.3 } } },
  ],
  grass: [
    { w: ['meadow', 'field', 'prairie', 'grass'], preset: 'meadow' },
    { w: ['wiry', 'alien', 'threads', 'strands', 'filaments'], preset: 'alienWiry' },
    { w: ['coral', 'turf', 'forked', 'branching'], preset: 'coralTurf' },
    { w: ['networked', 'fused', 'webbed', 'bundled', 'tangled'], set: { fuseRadius: { mul: 1.5, min: 0.08 }, fuseProb: 0.4 } },
    { w: ['reeds', 'reed', 'marsh', 'bulrush'], set: { mixReed: 0.6, mixBlade: 0.3, mixRibbon: 0.1, height: { mul: 1.6 }, width: { mul: 0.8 } } },
    { w: ['fur', 'furry', 'hair', 'fibres', 'fibers'], preset: 'mossFur' },
    { w: ['moss', 'mossy', 'lichen', 'carpet', 'squiggly'], preset: 'moss' },
    { w: ['fronds', 'ferns', 'ribbon', 'ribbons'], set: { mixRibbon: 0.7, mixBlade: 0.2, mixReed: 0.1, width: { mul: 1.4 } } },
    { w: ['wild', 'tussock', 'tufts', 'clumps'], set: { clump: 0.9, tufts: 9 } },
  ],
  'anemone-sweep': [
    { w: ['wave', 'sweeping', 'flowing'], set: { flare: 1.25, rampPow: 1.6 } },
    { w: ['sheet', 'flat', 'ribbon'], set: { flatten: 0.3 } },
    { w: ['dense', 'fine'], set: { lines: 120 } },
  ],
  'anemone-mouth': [
    { w: ['spiral', 'eye', 'swirl', 'whirl'], set: { spiral: 1.8 } },
    { w: ['deep', 'funnel', 'throat'], set: { mouthDepth: 1.4 } },
    { w: ['open', 'wide'], set: { flare: 1.4 } },
  ],
  'anemone-cone': [
    { w: ['tall', 'slender'], set: { baseRadius: 0.24, topRadius: 0.07 } },
    { w: ['squat', 'wide'], set: { baseRadius: 0.46, topRadius: 0.16 } },
    { w: ['tufted', 'fringed'], set: { tendrils: 70, tendrilLen: 0.16 } },
  ],
  'anemone-bulb': [
    { w: ['bumpy', 'smooth', 'cheap', 'far'], set: { ribs: 'bump' } },
    { w: ['lines', 'ribbed', 'hero'], set: { ribs: 'lines' } },
    { w: ['buds', 'budded', 'sprouting', 'sibling'], set: { buds: 4 } },
    { w: ['blind', 'closed'], set: { eye: 0 } },
  ],
  bouquet: [
    { w: ['flowers', 'blossom', 'bloom'], set: { petals: 11, dots: 14, attachDepth: 2 } },
    { w: ['simple', 'plain'], set: { attachDepth: 1, dots: 4 } },
    { w: ['drifting', 'floating', 'hovering'], set: { drift: 2, hover: 0.9 } },
  ],
  tentacles: [
    { w: ['medusa', 'octopus', 'squid', 'kraken'], set: { count: 14, length: 1.4 } },
    { w: ['hair', 'hairy', 'fibres'], set: { count: 40, thickness: { mul: 0.4 } } },
    { w: ['lazy', 'drifting'], set: { undulation: { mul: 1.6 } } },
  ],
  tree: [
    { w: ['coral', 'branching'], set: { preset: 'coral' } },
    { w: ['spiral', 'twisting', 'twisted', 'alien'], set: { preset: 'spiral' } },
    { w: ['stringy', 'moor', 'thin'], set: { preset: 'stringy' } },
    { w: ['bare', 'dead', 'winter'], set: { leaves: 0 } },
    { w: ['leafy', 'frond', 'fronds', 'lush'], set: { leaves: 1 } },
  ],
  mushroom: [
    { w: ['balloon', 'puffy', 'inflated', 'bubble'], set: { pressure: { mul: 1.25 }, capRadius: { mul: 1.2 } } },
    { w: ['flat', 'saucer', 'parasol'], set: { capHeight: 0.35 } },
    { w: ['rippling', 'wavy', 'pulsing'], set: { ripple: { mul: 1.8 } } },
  ],
  anthozoica: [
    { w: ['cells', 'bubbles', 'blobs'], set: { cells: 6 } },
    { w: ['arch', 'loop', 'rainbow'], set: { archHeight: { mul: 1.4 } } },
  ],
};

const wordsOf = (text) => String(text).toLowerCase().replace(/[^a-z\- ]+/g, ' ').split(/\s+/).filter(Boolean);
const hit = (ws, list) => list.some((w) => ws.includes(w) || ws.some((x) => x.length > 3 && w.startsWith(x)));
/** Apply the table to a copy of `P` (already schema-filled); `schema` is used to know which keys exist. Returns { params, applied: [rule words] }. */
export function promptToParams(recipeId, text, P, schema, presets) {
  const ws = wordsOf(text), out = { ...P }, applied = [];
  const put = (k, v) => {
    if (!(k in schema)) return;
    if (v && typeof v === 'object' && 'mul' in v) { let n = out[k] * v.mul; if (v.min != null && out[k] < v.min) n = Math.max(n, v.min); out[k] = n; } else out[k] = v;
  };
  for (const rule of [...RULES, ...(RECIPE_RULES[recipeId] ?? [])]) if (hit(ws, rule.w)) { applied.push(rule.w[0]); for (const [k, v] of Object.entries(rule.preset ? (presets?.[rule.preset] ?? {}) : rule.set)) put(k, v); }
  // colours: the first one or two palette words set base/mid/tip; "teal to orange" blends the body from the first to the second
  const found = ws.filter((w) => PALETTES[w]);
  if (found.length) {
    const a = PALETTES[found[0]], b = PALETTES[found[found.length > 1 ? 1 : 0]], pick = (role) => ROLE_KEYS[role].find((k) => k in schema);
    const set = (role, c) => { const k = pick(role); if (k) out[k] = c; };
    set('colorBase', a[0]); set('colorMid', found.length > 1 ? a[1] : a[1]); set('colorTip', b[2]); set('glowColor', b[3]); applied.push('palette:' + found.slice(0, 2).join('+'));
  }
  return { params: out, applied };
}
