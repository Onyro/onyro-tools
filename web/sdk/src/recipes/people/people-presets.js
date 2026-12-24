// people-presets.js: every knob, the places and times, regional everyday dress, and the seven presets.
// Dress is everyday and plain: what people actually wear in that place and season, never costume. Where unsure, neutral.

// ---------------------------------------------------------------- knobs: { type, default, min, max, step, group, desc }
export const knobs = {
  density: { type: 'number', default: 1, min: 0, max: 2.5, step: 0.05, group: 'people', desc: 'How many people, compared with what this place usually has at this time.' },
  maxPeople: { type: 'number', default: 500, min: 0, max: 1500, step: 10, group: 'people', desc: 'The most people simulated at once, whatever the density.' },
  pairs: { type: 'number', default: 0.3, min: 0, max: 0.8, step: 0.01, group: 'people', desc: 'Share of arrivals who come with someone: couples, friends, a parent and children.' },
  children: { type: 'number', default: 0.1, min: 0, max: 0.4, step: 0.01, group: 'people', desc: 'Share of children (they walk with an adult).' },
  elders: { type: 'number', default: 0.16, min: 0, max: 0.6, step: 0.01, group: 'people', desc: 'Share of older people: slower, greyer, more likely to sit.' },
  cyclists: { type: 'number', default: 0.04, min: 0, max: 0.3, step: 0.01, group: 'people', desc: 'Share of people riding bicycles along the street.' },
  walkSpeed: { type: 'number', default: 1, min: 0.6, max: 1.4, step: 0.01, group: 'behaviour', desc: 'Walking pace; 1 is an unhurried town pace.' },
  sitting: { type: 'number', default: 1, min: 0, max: 3, step: 0.05, group: 'behaviour', desc: 'How keen people are to sit on benches and café chairs.' },
  browsing: { type: 'number', default: 1, min: 0, max: 3, step: 0.05, group: 'behaviour', desc: 'How often people stop at shop windows and stalls.' },
  talking: { type: 'number', default: 1, min: 0, max: 3, step: 0.05, group: 'behaviour', desc: 'How often people stand in small groups talking.' },
  lingering: { type: 'number', default: 1, min: 0.2, max: 3, step: 0.05, group: 'behaviour', desc: 'How long people stay once they stop (sitting, talking, looking).' },
  personalSpace: { type: 'number', default: 1, min: 0.6, max: 1.6, step: 0.01, group: 'behaviour', desc: 'How much room people leave each other when they pass.' },
  phoneUse: { type: 'number', default: 0.1, min: 0, max: 0.6, step: 0.01, group: 'behaviour', desc: 'Share of stops spent standing looking at a phone.' },
  lookAround: { type: 'number', default: 0.5, min: 0, max: 1, step: 0.01, group: 'behaviour', desc: 'How much people turn their heads to look at things and each other.' },
  cameraRoom: { type: 'number', default: 0.8, min: 0, max: 3, step: 0.05, group: 'behaviour', desc: 'How much room, in metres, people leave a camera standing among them.' },
  camAware: { type: 'number', default: 0.12, min: 0, max: 1, step: 0.01, group: 'behaviour', desc: 'How often someone near the camera glances at it.' },
  umbrellas: { type: 'number', default: 1, min: 0, max: 2, step: 0.05, group: 'dress', desc: 'Umbrellas in the rain, compared with what is usual for the place.' },
  colour: { type: 'number', default: 1, min: 0.2, max: 1.6, step: 0.01, group: 'dress', desc: 'How colourful clothes are (1 = as the place dresses).' },
  heightRange: { type: 'number', default: 1, min: 0, max: 1.6, step: 0.01, group: 'bodies', desc: 'How much heights vary between people.' },
  buildRange: { type: 'number', default: 1, min: 0, max: 1.6, step: 0.01, group: 'bodies', desc: 'How much body builds vary (slim to broad).' },
  faceDist: { type: 'number', default: 7, min: 0, max: 20, step: 0.5, group: 'detail', desc: 'Within this many metres faces have modelled eyes and lids (beyond, painted eyes that still blink).' },
  nearDist: { type: 'number', default: 16, min: 4, max: 40, step: 0.5, group: 'detail', desc: 'Within this many metres people are drawn at full detail.' },
  midDist: { type: 'number', default: 46, min: 15, max: 120, step: 1, group: 'detail', desc: 'Within this many metres people are simplified meshes; beyond, animated cards.' },
  farDist: { type: 'number', default: 400, min: 80, max: 1200, step: 10, group: 'detail', desc: 'Beyond this many metres people are not drawn.' },
  shadow: { type: 'number', default: 0.75, min: 0, max: 1, step: 0.01, group: 'light', desc: 'Strength of the shadows people cast on the ground in sunshine.' },
  contact: { type: 'number', default: 0.45, min: 0, max: 1, step: 0.01, group: 'light', desc: 'Strength of the soft darkening under each person, in any light.' },
  rim: { type: 'number', default: 0.3, min: 0, max: 1, step: 0.01, group: 'light', desc: 'Soft light round the edges of figures against the sky.' },
  pastel: { type: 'number', default: 0, min: 0, max: 1, step: 0.01, group: 'look', desc: 'From photographic colour (0) to the soft Onyro pastels (1).' },
  glow: { type: 'number', default: 0, min: 0, max: 1.5, step: 0.01, group: 'look', desc: 'Onyro inner glow: figures lit softly from within.' },
  walkStyle: { type: 'string', default: 'mixed', enum: ['mixed', 'even', 'brisk', 'loose', 'swagger', 'bouncy', 'older', 'sway'], group: 'motion', desc: 'How people walk: a mix by age and build, or everyone in one gait (brisk, loose, swagger, bouncy, older, sway; children keep their own).' },
  motion: { type: 'number', default: 1, min: 0, max: 1, step: 0.01, group: 'motion', desc: 'Speed of all movement; reduced motion sets it near still.' },
};
export const defaults = Object.fromEntries(Object.entries(knobs).map(([k, v]) => [k, v.default]));

// ---------------------------------------------------------------- places and times
export const regions = ['mediterranean', 'english', 'japanese', 'moroccan', 'neutral', 'onyro'];
export const kinds = ['square', 'market', 'cafe', 'street', 'village', 'beach'];
export const seasons = ['summer', 'spring', 'autumn', 'winter'];
export const eras = ['modern', '1950s', '1900s'];
export const times = { dawn: 6.5, morning: 9, noon: 12.5, afternoon: 15.5, evening: 19.5, dusk: 20.5, night: 23 };
export const hourOf = t => typeof t === 'number' ? t : (times[t] ?? 12);

// how busy a kind of place is at an hour (0..1); Mediterranean and Moroccan evenings are busier (the evening walk)
export function busy(kind, hour, region = 'neutral') {
  const h = ((hour % 24) + 24) % 24, bell = (c, w) => Math.exp(-(((h - c + 36) % 24 - 12) ** 2) / (2 * w * w));
  const late = region === 'mediterranean' || region === 'moroccan' ? 1 : 0.6;
  switch (kind) {
    case 'market': return Math.min(1, 0.04 + 0.98 * bell(11.5, 2.2) + 0.25 * bell(17, 1.5));
    case 'cafe': return Math.min(1, 0.1 + 0.55 * bell(9, 1.4) + 0.75 * bell(13, 1.4) + 0.95 * late * bell(20.5, 2));
    case 'street': return Math.min(1, 0.07 + 0.8 * bell(8.5, 1.2) + 0.55 * bell(13, 2.5) + 0.85 * bell(18, 1.6) + 0.3 * late * bell(21, 1.5));
    case 'village': return Math.min(1, 0.04 + 0.4 * bell(10.5, 2.5) + 0.45 * late * bell(19.5, 2));
    case 'beach': return Math.min(1, 0.02 + 0.95 * bell(14.5, 3) + 0.35 * bell(20, 1.2));
    default: return Math.min(1, 0.06 + 0.6 * bell(12, 2.6) + 0.85 * late * bell(19.5, 2) + 0.35 * bell(8.5, 1));
  }
}
// people per square metre of walkable ground at full busy-ness
export const perM2 = { market: 0.055, square: 0.03, cafe: 0.032, street: 0.024, village: 0.008, beach: 0.014 };

// what people come to do, by kind of place (weights; only those with somewhere to do it are chosen)
export const activities = {
  square: { through: 0.32, stroll: 0.18, sit: 0.16, browse: 0.1, talk: 0.14, wait: 0.1 },
  market: { through: 0.14, stroll: 0.12, browse: 0.5, talk: 0.12, sit: 0.05, wait: 0.07 },
  cafe: { sit: 0.5, through: 0.2, stroll: 0.1, talk: 0.1, browse: 0.05, wait: 0.05 },
  street: { through: 0.58, browse: 0.2, wait: 0.1, talk: 0.06, sit: 0.06 },
  village: { stroll: 0.3, through: 0.2, sit: 0.22, talk: 0.24, browse: 0.04 },
  beach: { stroll: 0.34, sitGround: 0.36, sit: 0.1, talk: 0.12, through: 0.08 },
};

// ---------------------------------------------------------------- colours (sRGB hex, textile colours)
const C = {
  white: 0xeeeeea, offwhite: 0xe4ddd0, cream: 0xe2d6bc, lgrey: 0xb6b6b4, grey: 0x7a7c80, charcoal: 0x3c3e43, black: 0x1d1e21,
  navy: 0x232f48, denim: 0x3d5675, ldenim: 0x7891ab, sky: 0x9db7d2, beige: 0xc6b28e, khaki: 0xa39871, olive: 0x5e6340, brown: 0x5a4334,
  camel: 0xa7855a, tan: 0x9a7350, burgundy: 0x6a2730, red: 0xa3302d, terracotta: 0xae5f3e, rust: 0x8c4a2b, mustard: 0xc29a3b,
  forest: 0x2f4937, teal: 0x2f6365, pink: 0xd5a0a6, rose: 0xc58c98, lavender: 0xa49bbd, mint: 0xa6c6b2, peach: 0xe2b49a, yellow: 0xd2ad35,
  indigo: 0x2a3866, plum: 0x5a4878, emerald: 0x2e6a52, maroon: 0x5c2228, linen: 0xd8ccb4, sand: 0xc9b38a, clear: 0xdfe6ea,
};
export const COLOURS = C;
// skin tones, light to dark (sRGB), and hair
export const SKIN = [0xf0d2bf, 0xe6c0a5, 0xddb092, 0xcf9f7d, 0xc08f6b, 0xae7a56, 0x936043, 0x7a4b33, 0x5e3624, 0x44281c];
export const HAIR = { black: 0x17130f, darkbrown: 0x2e2118, brown: 0x4b3424, lightbrown: 0x7a5a3c, blond: 0xb59460, auburn: 0x6e3622, grey: 0x9a958e, white: 0xd6d2ca };

const pick = (rng, list) => list[Math.floor(rng() * list.length) % list.length];
export const pickW = (rng, w) => { let s = 0; for (const v of Object.values(w)) s += v; let r = rng() * s; for (const [k, v] of Object.entries(w)) { r -= v; if (r <= 0) return k; } return Object.keys(w)[0]; };

// Regional everyday dress. p.* are probabilities; f = women, m = men. Palettes by season group (warm / cool).
export const regionDress = {
  mediterranean: {
    skin: [3, 5, 6, 5, 3, 1.5, 1, 0.6, 0.4, 0.2], hair: { black: 3, darkbrown: 4, brown: 2, lightbrown: 0.8, blond: 0.3, auburn: 0.2 },
    warm: { top: ['white', 'offwhite', 'sky', 'navy', 'linen', 'terracotta', 'olive', 'pink', 'mint', 'black', 'lgrey', 'mustard'], bottom: ['beige', 'khaki', 'white', 'ldenim', 'navy', 'olive', 'denim', 'linen'],
      dress: ['white', 'sky', 'terracotta', 'pink', 'mustard', 'navy', 'linen', 'mint'], shoes: ['tan', 'white', 'brown', 'navy', 'black', 'grey'] },
    cool: { top: ['navy', 'grey', 'black', 'burgundy', 'olive', 'cream', 'charcoal'], bottom: ['denim', 'navy', 'charcoal', 'black', 'khaki'], coat: ['navy', 'black', 'camel', 'charcoal', 'olive', 'brown'], shoes: ['brown', 'black', 'tan'] },
    extra: ['beige', 'navy', 'white', 'terracotta', 'black', 'olive'],
    p: { shortSleeve: 0.72, shorts: 0.32, skirt: 0.32, longSkirt: 0.12, dress: 0.3, hat: 0.08, coatCool: 0.7, scarfCool: 0.25 }, rain: { umbrella: 0.65, hood: 0.1 },
  },
  english: {
    skin: [5, 5, 3, 2, 1.6, 1.4, 1.2, 1, 0.8, 0.5], hair: { darkbrown: 3, brown: 3, lightbrown: 2.5, blond: 1.5, auburn: 0.8, black: 1.6 },
    warm: { top: ['white', 'grey', 'navy', 'black', 'sky', 'red', 'mustard', 'forest', 'pink', 'lgrey', 'denim', 'burgundy'], bottom: ['denim', 'ldenim', 'black', 'khaki', 'navy', 'beige', 'charcoal'],
      dress: ['navy', 'black', 'red', 'sky', 'mustard', 'forest', 'pink', 'white'], shoes: ['white', 'black', 'grey', 'brown', 'navy'] },
    cool: { top: ['grey', 'navy', 'black', 'burgundy', 'forest', 'charcoal', 'cream', 'mustard'], bottom: ['denim', 'black', 'charcoal', 'navy', 'khaki'], coat: ['navy', 'black', 'camel', 'olive', 'charcoal', 'forest', 'red', 'yellow', 'grey'], shoes: ['black', 'brown', 'white', 'grey'] },
    extra: ['black', 'navy', 'grey', 'red', 'burgundy', 'mustard', 'forest'],
    p: { shortSleeve: 0.62, shorts: 0.28, skirt: 0.24, longSkirt: 0.08, dress: 0.2, hat: 0.02, coatCool: 0.88, scarfCool: 0.32, beanieCool: 0.14, backpack: 0.14 }, rain: { umbrella: 0.42, hood: 0.36 }, keepLeft: true,
  },
  japanese: {
    skin: [3, 5, 5, 2.5, 1, 0.3, 0.1, 0.05, 0.05, 0.05], hair: { black: 6, darkbrown: 3, brown: 1 },
    warm: { top: ['white', 'black', 'navy', 'beige', 'lgrey', 'olive', 'cream', 'brown', 'lavender', 'sky'], bottom: ['black', 'navy', 'beige', 'grey', 'brown', 'khaki', 'denim', 'cream'],
      dress: ['beige', 'black', 'navy', 'cream', 'olive', 'lavender', 'white'], shoes: ['white', 'black', 'beige', 'brown'] },
    cool: { top: ['black', 'navy', 'grey', 'cream', 'brown', 'charcoal', 'beige'], bottom: ['black', 'navy', 'charcoal', 'beige', 'brown'], coat: ['black', 'navy', 'camel', 'beige', 'charcoal', 'brown', 'grey'], shoes: ['black', 'brown', 'white'] },
    extra: ['black', 'navy', 'beige', 'white', 'grey', 'brown'], robe: ['indigo', 'navy', 'sky', 'pink', 'plum', 'white', 'black'], umbrella: ['clear', 'clear', 'clear', 'black', 'navy', 'beige'],
    p: { shortSleeve: 0.55, shorts: 0.08, skirt: 0.3, longSkirt: 0.38, dress: 0.2, hat: 0.06, coatCool: 0.85, scarfCool: 0.3, suit: 0.16, yukataSummerEvening: 0.14, parasolSun: 0.1 }, rain: { umbrella: 0.88, hood: 0.02 }, keepLeft: true,
  },
  moroccan: {
    skin: [1, 2.5, 4, 5, 4, 3, 1.5, 0.8, 0.5, 0.3], hair: { black: 6, darkbrown: 3, brown: 1 },
    warm: { top: ['white', 'offwhite', 'sky', 'navy', 'beige', 'olive', 'black', 'grey', 'mustard', 'terracotta'], bottom: ['beige', 'khaki', 'denim', 'navy', 'black', 'grey', 'olive'],
      dress: ['sky', 'rose', 'beige', 'navy', 'emerald', 'lavender', 'maroon'], shoes: ['tan', 'brown', 'black', 'white', 'yellow'] },
    cool: { top: ['navy', 'grey', 'black', 'brown', 'olive', 'cream'], bottom: ['denim', 'navy', 'black', 'grey', 'khaki'], coat: ['black', 'navy', 'brown', 'grey', 'olive'], shoes: ['brown', 'black', 'tan', 'yellow'] },
    extra: ['black', 'navy', 'beige', 'rose', 'sky', 'burgundy', 'olive', 'white', 'lavender', 'teal'],
    robeM: ['cream', 'brown', 'grey', 'white', 'navy', 'olive', 'beige'], robeF: ['sky', 'rose', 'maroon', 'emerald', 'beige', 'lavender', 'black', 'navy'],
    p: { shortSleeve: 0.45, shorts: 0.05, skirt: 0.06, longSkirt: 0.55, dress: 0.1, hat: 0.04, coatCool: 0.6, scarfCool: 0.15, djellabaM: 0.3, djellabaF: 0.38, headscarf: 0.6, beard: 0.32 }, rain: { umbrella: 0.4, hood: 0.3 },
  },
  neutral: {
    skin: [3, 3, 3, 3, 3, 3, 2.5, 2, 1.5, 1], hair: { black: 3, darkbrown: 3, brown: 2.5, lightbrown: 1.5, blond: 1, auburn: 0.4 },
    warm: { top: ['white', 'grey', 'navy', 'black', 'sky', 'beige', 'olive', 'lgrey', 'denim'], bottom: ['denim', 'black', 'khaki', 'navy', 'beige', 'charcoal'], dress: ['navy', 'black', 'beige', 'sky', 'olive'], shoes: ['white', 'black', 'brown', 'grey'] },
    cool: { top: ['grey', 'navy', 'black', 'charcoal', 'cream', 'olive'], bottom: ['denim', 'black', 'charcoal', 'navy'], coat: ['navy', 'black', 'camel', 'charcoal', 'olive', 'grey'], shoes: ['black', 'brown', 'white'] },
    extra: ['black', 'navy', 'grey', 'beige', 'olive'],
    p: { shortSleeve: 0.6, shorts: 0.2, skirt: 0.22, longSkirt: 0.12, dress: 0.18, hat: 0.03, coatCool: 0.8, scarfCool: 0.25, beanieCool: 0.1, backpack: 0.1 }, rain: { umbrella: 0.55, hood: 0.2 },
  },
  // the Onyro art world: soft robes in pastels, nobody in a hurry
  onyro: {
    skin: [2, 2, 2, 2, 2, 2, 2, 2, 2, 2], hair: { white: 2, grey: 1, lightbrown: 1, blond: 1 },
    warm: { top: ['white', 'pink', 'lavender', 'mint', 'sky', 'cream'], bottom: ['white', 'lavender', 'sky', 'cream'], dress: ['white', 'pink', 'lavender', 'mint', 'sky'], shoes: ['white', 'cream'] },
    cool: { top: ['white', 'lavender', 'sky'], bottom: ['white', 'lavender'], coat: ['white', 'pink', 'lavender', 'mint', 'sky', 'cream'], shoes: ['white'] },
    extra: ['white', 'pink', 'lavender', 'mint', 'sky'], robe: ['pink', 'lavender', 'mint', 'sky', 'peach', 'rose'],
    p: { shortSleeve: 0.2, robe: 0.75, hoodUp: 0.3 }, rain: { umbrella: 0.2, hood: 0.4 },
  },
};

// how an era changes dress (applied over the region)
export const eraDress = {
  modern: {},
  '1950s': { suitM: 0.6, hatM: 0.5, hatF: 0.3, skirtF: 0.8, shortsM: 0.05, palette: ['navy', 'charcoal', 'brown', 'camel', 'cream', 'sky', 'pink', 'mint', 'burgundy', 'olive', 'beige'] },
  '1900s': { suitM: 0.9, hatM: 0.75, hatF: 0.55, skirtF: 1, longSkirtF: 0.95, shortsM: 0, palette: ['black', 'navy', 'brown', 'charcoal', 'cream', 'grey', 'offwhite', 'maroon', 'olive'] },
};

export const seasonOf = (season, temp) => temp == null ? season : temp < 9 ? 'winter' : temp < 17 ? (season === 'autumn' ? 'autumn' : 'spring') : 'summer';
export { pick };

// ---------------------------------------------------------------- presets
export const presets = {
  'quiet village': { place: { region: 'mediterranean', kind: 'village', season: 'summer', era: 'modern' }, time: 10, weather: { rain: 0 },
    knobs: { density: 0.8, pairs: 0.35, elders: 0.4, children: 0.08, walkSpeed: 0.85, sitting: 2, talking: 1.8, lingering: 1.8, cyclists: 0.02 }, view: 'square' },
  'market day': { place: { region: 'mediterranean', kind: 'market', season: 'summer', era: 'modern' }, time: 11.5, weather: { rain: 0 },
    knobs: { density: 1.2, pairs: 0.35, browsing: 2.2, talking: 1.2, walkSpeed: 0.9, children: 0.12 }, view: 'market' },
  'café terrace': { place: { region: 'mediterranean', kind: 'cafe', season: 'spring', era: 'modern' }, time: 19.5, weather: { rain: 0 },
    knobs: { density: 1, sitting: 2.4, pairs: 0.45, lingering: 1.6, talking: 1.2 }, view: 'cafe' },
  'Kyoto evening': { place: { region: 'japanese', kind: 'street', season: 'summer', era: 'modern' }, time: 19.8, weather: { rain: 0 },
    knobs: { density: 0.9, pairs: 0.4, walkSpeed: 0.92, browsing: 1.6, personalSpace: 1.15, phoneUse: 0.14, cyclists: 0.06 }, view: 'street' },
  'rainy high street': { place: { region: 'english', kind: 'street', season: 'autumn', era: 'modern' }, time: 16.5, weather: { rain: 0.7 },
    knobs: { density: 1, walkSpeed: 1.15, sitting: 0.2, talking: 0.4, browsing: 1.2, cyclists: 0.05 }, view: 'street' },
  beach: { place: { region: 'mediterranean', kind: 'beach', season: 'summer', era: 'modern' }, time: 15, weather: { rain: 0 },
    knobs: { density: 1, pairs: 0.45, children: 0.16, walkSpeed: 0.85, lingering: 2 }, view: 'beach' },
  'Onyro wanderers': { place: { region: 'onyro', kind: 'square', season: 'summer', era: 'modern' }, time: 18.5, weather: { rain: 0 },
    knobs: { density: 0.55, pairs: 0.2, walkSpeed: 0.62, sitting: 0.6, talking: 0.5, lingering: 2.4, cyclists: 0, phoneUse: 0, children: 0, elders: 0, pastel: 0.55, glow: 0.55, colour: 1.3, lookAround: 0.25, shadow: 0.3, rim: 0.7 }, view: 'square' },
};

export function autoName({ place, time, weather, knobs: k = {} }) {
  const d = (k.density ?? 1) * busy(place.kind, hourOf(time), place.region);
  const crowd = d < 0.15 ? 'empty' : d < 0.35 ? 'quiet' : d < 0.7 ? 'lively' : d < 1.1 ? 'busy' : 'packed';
  const h = hourOf(time), when = h < 5 || h >= 22 ? 'at night' : h < 8 ? 'at dawn' : h < 11 ? 'in the morning' : h < 14 ? 'at noon' : h < 18 ? 'in the afternoon' : h < 21 ? 'in the evening' : 'at dusk';
  const reg = { mediterranean: 'Mediterranean', english: 'English', japanese: 'Japanese', moroccan: 'Moroccan', neutral: '', onyro: 'Onyro' }[place.region] || '';
  const kind = { square: 'square', market: 'market', cafe: 'café terrace', street: 'street', village: 'village', beach: 'beach' }[place.kind];
  const r = weather?.rain || 0, wx = r > 0.6 ? ', heavy rain' : r > 0.25 ? ', rain' : r > 0.05 ? ', drizzle' : (weather?.snow || 0) > 0.2 ? ', snow' : '';
  const era = place.era && place.era !== 'modern' ? ` (${place.era})` : '';
  const look = (k.glow || 0) > 0.4 ? ', glowing' : '';
  return `${crowd} ${reg ? reg + ' ' : ''}${kind} ${when}${place.season && place.season !== 'summer' ? ' in ' + place.season : ''}${wx}${era}${look}`.replace(/\s+/g, ' ').trim();
}

// ---------------------------------------------------------------- the knob index's shape PEOPLE_SCHEMA: every knob above plus the place, the time and the weather, in the shared shape { type, default, min, max, desc, group, enum, vary } with tier (essential: what the planner sets from a photo or words, or what the presets vary most; more: other look and behaviour; expert: detail and performance), words (what a planner or a person would say for it) and applies ('live' read next frame, 'look' a uniform, 'repopulate' the crowd is dressed and filled again).
const T = { density: ['essential', ['busy', 'crowded', 'quiet', 'empty', 'how many people', 'packed']], maxPeople: ['expert', ['most people', 'cap', 'performance']],
  pairs: ['essential', ['couples', 'friends', 'families', 'together', 'groups']], children: ['more', ['children', 'kids', 'families']], elders: ['more', ['old people', 'elderly', 'pensioners']],
  cyclists: ['more', ['bikes', 'bicycles', 'cyclists', 'riding']], walkSpeed: ['essential', ['hurried', 'rushing', 'strolling', 'leisurely', 'pace']], sitting: ['essential', ['sitting', 'benches', 'seated', 'resting']],
  browsing: ['more', ['shopping', 'window shopping', 'browsing', 'market stalls']], talking: ['more', ['chatting', 'talking', 'conversation', 'groups']], lingering: ['more', ['lingering', 'staying', 'idle', 'relaxed']],
  personalSpace: ['expert', ['personal space', 'distance between people', 'crowded together']], phoneUse: ['more', ['phones', 'on their phones', 'texting']], lookAround: ['more', ['looking around', 'heads turning', 'curious']],
  cameraRoom: ['expert', ['room around the camera', 'make way for the camera']], camAware: ['expert', ['glance at the camera', 'looking at us', 'aware of the camera']], umbrellas: ['more', ['umbrellas', 'umbrellas up', 'brollies']],
  colour: ['more', ['colourful clothes', 'drab', 'bright clothing']], heightRange: ['more', ['tall', 'short', 'height variety']], buildRange: ['more', ['slim', 'broad', 'build variety']],
  faceDist: ['expert', ['face detail distance', 'detailed faces']], nearDist: ['expert', ['full detail distance', 'full detail people']], midDist: ['expert', ['card distance', 'mesh distance', 'simplified people']], farDist: ['expert', ['draw distance', 'how far people show']],
  shadow: ['more', ['shadows under people', 'cast shadows']], contact: ['more', ['contact shadow', 'grounded', 'feet on the ground']], rim: ['more', ['rim light', 'backlit', 'edge light']], pastel: ['more', ['pastel', 'Onyro colours', 'dreamy']],
  walkStyle: ['more', ['walking style', 'gait', 'brisk walk', 'swagger']], glow: ['more', ['glowing people', 'inner glow', 'Onyro']], motion: ['expert', ['reduced motion', 'still', 'slow motion']] };
const LOOK_KNOBS = new Set(['rim', 'pastel', 'glow', 'colour', 'shadow', 'contact']);
export const PEOPLE_SCHEMA = {
  preset: { type: 'string', default: 'market day', enum: Object.keys(presets), desc: 'A whole crowd in plain words: the place, the time, the weather and how people behave (people-presets.js presets).', group: 'people', tier: 'essential', words: ['crowd', 'people', 'scene', 'mood'], applies: 'repopulate' },
  region: { type: 'string', default: 'neutral', enum: regions, desc: 'Where the people are from: their everyday dress, which side they cycle on and how late the evening walk runs.', group: 'place', tier: 'essential', words: ['Mediterranean', 'English', 'Japanese', 'Moroccan', 'Onyro', 'where'], applies: 'repopulate' },
  kind: { type: 'string', default: 'square', enum: kinds, desc: 'What kind of place it is: how busy it gets by hour and what people come to do.', group: 'place', tier: 'essential', words: ['square', 'market', 'cafe', 'street', 'village', 'beach'], applies: 'live' },
  season: { type: 'string', default: 'summer', enum: seasons, desc: 'The season people dress for (a temperature, when the weather gives one, wins).', group: 'place', tier: 'essential', words: ['summer', 'winter', 'autumn', 'spring', 'coats', 'shorts'], applies: 'repopulate' },
  era: { type: 'string', default: 'modern', enum: eras, desc: 'When: modern clothes, the 1950s or the 1900s.', group: 'place', tier: 'more', words: ['1950s', '1900s', 'old days', 'period', 'historic'], applies: 'repopulate' },
  time: { type: 'number', default: 12, min: 0, max: 24, unit: 'hour', desc: 'The hour: how many people are out and what they do (the evening walk, night is nearly empty).', group: 'place', tier: 'essential', words: ['morning', 'noon', 'evening', 'night', 'dusk', 'time of day'], applies: 'live' },
  rain: { type: 'number', default: 0, min: 0, max: 1, desc: 'Rain: people hurry, open umbrellas and fewer sit (from the scene\'s weather when it has one).', group: 'place', tier: 'essential', words: ['rain', 'rainy', 'wet', 'drizzle', 'umbrellas'], applies: 'live' },
  ...Object.fromEntries(Object.entries(knobs).map(([k, d]) => [k, { type: d.type, default: d.default, ...(d.enum ? { enum: d.enum } : {}), min: d.min, max: d.max, step: d.step, desc: d.desc, group: d.group, tier: T[k]?.[0] ?? 'more', words: T[k]?.[1] ?? [k], applies: LOOK_KNOBS.has(k) ? 'look' : k === 'walkStyle' ? 'repopulate' : 'live', vary: 0 }])),
};
/* words with every merge: each knob a plain line (its first sentence, at most 80 characters) and 2 to 4 phrases a person would say */
for (const d of Object.values(PEOPLE_SCHEMA)) { let s = d.desc.split(/(?<=[.;])\s/)[0].replace(/[.;]$/, '').replace(/\s*\([^)]*$/, ''); if (s.length > 80) s = s.slice(0, s.lastIndexOf(' ', 80)).replace(/\s*\([^)]*$/, '').replace(/[,:;(]$/, ''); d.plain = s; d.words = d.words.slice(0, 4); }
/** the preset as the knob index and the Library hold it: its place, time and weather flattened to PEOPLE_SCHEMA's keys (the rest as the preset wrote it) */
export const presetValues = (name) => { const p = presets[name]; if (!p) return null; return { preset: name, region: p.place.region, kind: p.place.kind, season: p.place.season, era: p.place.era, time: hourOf(p.time), rain: p.weather?.rain ?? 0, ...p.knobs }; };
