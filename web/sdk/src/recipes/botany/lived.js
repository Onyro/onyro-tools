// @part job: trees with a history: each species' lean, wind sweep, reach for light, limb droop and dead wood, varied by seed, one wind direction a scene
/*
 * lived.js. Pure data and maths, no three.js, no
 * other module (the tile workers read it). THE HISTORY OF A TREE is one knob, `history` (0 the tidy tree every saved scene has, 1 a tree that has lived): it adds the species' own share of the knobs the engines
 * already have, a different share for each seed, and nothing else: no new geometry code, no random draw in a tree without it.
 * NOTHING SAVED CHANGES (lesson r-a5fe6aca): a preset, a saved tree and a saved carpet carry no `history`, so they grow as they did, under the same bake keys. A NEW placement writes history: 1 into its own
 * record (livedTree: Add and the brush; carpet-layers.js newCarpetParams: every new carpet). In a carpet a lived species is its own id, `<species>-lived` (livedId), because the page's variant library is keyed by
 * species: an old and a new carpet of oak in one scene keep their own trees. The id is an alias: species.js and the size tables answer to it, but no list, menu or parser names it (not enumerable).
 * ONE WIND DIRECTION. A tree is grown swept toward one fixed direction of its own (LIVED_DIR, the engine's own windBentDir default) and STOOD so that it points down the scene's prevailing wind, give or take
 * the species' spread (livedYaw: today the turn was any of 360 degrees, so a swept wood pointed everywhere). Every level draws a copy by its yaw (whole trees, mid cards, far records), so they agree by
 * construction. The direction is read from the one wind (fields/wind.js W.lifeDir, the scene's own, not the weather's gust of the moment) when the thing is placed, and saved with it (windBentDir, degrees,
 * the way it blows toward): turning the wind later never turns a standing wood.
 * LIVED[id] the species' row   livedId(id) / baseId(id) / isLived(id)   aliasLived(table) every key of a table that has a row answers to its lived id too
 * livedKnobs(K, grove id, seed) -> the grove engine's knobs with the history in    livedNeighbours(K, seed, x, z, W)  the one neighbour that shaped the crown (light from the other side)
 * livedOurs(P, seed) the same for our own engine (arch.js, colonize.js)    livedYaw(u, dir, id) -> yaw   prevailingDir() -> degrees   livedTree(params, u) -> { params, yaw } or null
 */
import { FORMS, TREE_OWN, FORM_LEVELS, CARPET_NOW, hasForm, hasFlowerForm, formId, formLevel, newForm, isHisOwn, TREE_FORMS, nowId } from './forms.js'; import { LEAF } from './leaf-real.js'; import { joinCherries } from './cherries.js';
export const LIVED_DIR = 70, LIVED_TAG = '-lived', SWEPT_TAG = '-swept', SWEPT = 0.4, LIVED_WIND = 126.87;   /* LIVED_WIND: wind.js's own first direction, [0.8, 0.6] */
/* a row: g the grove engine's name (null: our engine draws it); each range is [least, most], the seed's own place in it
 *   lean  how far its trunks lean beside the others' (1 the spread of leanDeg)   sweep  the years of wind (the engine's windBent)   seek  reach for light   droop  limbs under their own weight
 *   dead, broken  added to the engine's 0.15 dead twigs and 0.2 snapped limbs   spread  degrees either side of the wind a copy may stand */
const row = (g, lean, sweep, seek, droop, dead, broken, spread) => ({ g, lean, sweep, seek, droop, dead, broken, spread });
export const LIVED = {
  /* the second forms: their pasts are their species'; the bent leader and the leaning stem are in the records, so they lean a little less */
  'spruce-f2': { ...row('spruce2', 0.15, [0.04, 0.12], [0, 0.1], [0.05, 0.2], [0.1, 0.4], [0.05, 0.2], 45), calm: 180 }, 'field-tree-f2': row('field2', 1.2, [0.18, 0.34], [0.05, 0.15], [0.15, 0.35], [0.12, 0.4], [0.1, 0.35], 40), 'oak-f2': row('oak2', 1, [0.1, 0.24], [0.2, 0.4], [0.2, 0.4], [0.1, 0.35], [0.1, 0.35], 45), 'scots-pine-f2': row('pine2', 0.8, [0.08, 0.24], [0.1, 0.3], [0.1, 0.3], [0.2, 0.5], [0.1, 0.35], 40), 'aleppo-pine-f2': row('aleppo', 1.3, [0.16, 0.36], [0.1, 0.3], [0.05, 0.2], [0.2, 0.5], [0.1, 0.35], 30),
  'gorse-f2': row('gorse2', 1.2, [0.25, 0.5], [0, 0.2], [0, 0.15], [0.15, 0.4], [0.05, 0.2], 30), 'jacaranda-f2': row('jacaranda2', 1.2, [0.08, 0.2], [0, 0], [0, 0.2], [0.15, 0.45], [0, 0], 50), 'fan-palm-f2': row('washingtonia2', 0.45, [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], 55),   /* the redrawn ones, their first form's past */
  /* sheltered woods: they reach for light more than they bend */
  oak: row('oak', 1, [0.1, 0.24], [0.25, 0.45], [0.3, 0.55], [0.1, 0.4], [0.1, 0.4], 45),
  beech: row('beech', 0.9, [0.08, 0.2], [0.35, 0.55], [0.15, 0.35], [0.05, 0.2], [0.05, 0.25], 50),
  ash: row('ash', 0.9, [0.1, 0.24], [0.3, 0.5], [0.15, 0.35], [0.15, 0.4], [0.1, 0.3], 45),
  maple: row('maple', 0.9, [0.1, 0.24], [0.3, 0.5], [0.15, 0.3], [0.05, 0.25], [0.05, 0.25], 50),
  alder: row('alder', 1.1, [0.08, 0.2], [0.35, 0.55], [0.1, 0.3], [0.15, 0.4], [0.1, 0.3], 50),
  hazel: row('hazel', 0.7, [0.06, 0.16], [0.4, 0.6], [0.1, 0.25], [0.1, 0.35], [0.05, 0.2], 60),
  /* open ground: hedges, fields, coasts, heaths */
  'field-tree': row('field', 1.2, [0.18, 0.34], [0.15, 0.35], [0.3, 0.55], [0.15, 0.45], [0.15, 0.45], 35),
  hawthorn: row('hawthorn', 1.4, [0.28, 0.5], [0.1, 0.3], [0.1, 0.3], [0.15, 0.45], [0.1, 0.35], 30),
  olive: row('olive', 1.4, [0.12, 0.28], [0.2, 0.4], [0.1, 0.3], [0.1, 0.4], [0.1, 0.4], 45),
  'stone-pine': row('stonepine', 1.2, [0.14, 0.3], [0.2, 0.4], [0.05, 0.2], [0.1, 0.35], [0.15, 0.45], 35),
  'scots-pine': row('pine', 1.1, [0.1, 0.32], [0.25, 0.45], [0.15, 0.4], [0.25, 0.6], [0.25, 0.6], 35),
  /* the countryside's: its trees and its big shrubs; the canes and cushions (dog rose, blackberry, honeysuckle, cistus, sage, burnet) have no trunk to lean and take none */
  'sweet-chestnut': row('chestnut', 0.9, [0.08, 0.22], [0.25, 0.45], [0.25, 0.5], [0.15, 0.45], [0.1, 0.4], 45), holly: row('holly', 0.6, [0.06, 0.18], [0.2, 0.4], [0.05, 0.2], [0.05, 0.2], [0, 0.15], 50),
  yew: row('yew', 0.8, [0.08, 0.2], [0.1, 0.3], [0.25, 0.5], [0.05, 0.25], [0.05, 0.25], 45), 'strawberry-tree': row('arbutus', 1.3, [0.12, 0.3], [0.2, 0.4], [0.1, 0.3], [0.1, 0.35], [0.05, 0.3], 40),
  'greek-fir': row('greek-fir', 0.35, [0.02, 0.08], [0, 0.1], [0.1, 0.35], [0.01, 0.06], [0, 0.15], 45), blackthorn: row('blackthorn', 1.3, [0.25, 0.5], [0.1, 0.3], [0.05, 0.2], [0.15, 0.4], [0.05, 0.25], 30),
  elder: row('elder', 1.2, [0.1, 0.26], [0.3, 0.5], [0.15, 0.35], [0.2, 0.5], [0.1, 0.35], 45), 'kermes-oak': row('kermes-oak', 1.2, [0.2, 0.45], [0, 0.2], [0.05, 0.2], [0.1, 0.35], [0.05, 0.2], 30),
  gorse: row('gorse', 1.2, [0.25, 0.5], [0, 0.2], [0, 0.15], [0.15, 0.4], [0.05, 0.2], 30), myrtle: row('myrtle', 1, [0.15, 0.35], [0.1, 0.3], [0.05, 0.2], [0.05, 0.25], [0, 0.15], 35),
  /* rainforest: still air, a fight for light */
  ...Object.fromEntries(Object.entries({ kapok: 'kapok', dipterocarp: 'dipterocarp', 'rainforest-hardwood': 'hardwood', cecropia: 'cecropia', banyan: 'banyan', 'brazil-nut': 'brazilnut', tualang: 'tualang', mahogany: 'mahogany', teak: 'teak',
    'rubber-tree': 'rubber', balsa: 'balsa', 'african-tulip-tree': 'tulip', copaia: 'copaia', breadfruit: 'breadfruit', durian: 'durian', mango: 'mango', samauma: 'samauma', tonka: 'tonka' })
    .map(([id, g]) => [id, row(g, 0.8, [0.04, 0.12], [0.4, 0.6], [0.15, 0.35], [0.05, 0.25], [0, 0.12], 60)])),
  /* palms: no crown to sweep; the stem leans and straightens (palms.js) */
  'coconut-palm': row('coconut', 2.4, [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], 35), 'oil-palm': row('oilpalm', 0.5, [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], 60),
  'stilt-palm': row('stiltpalm', 0.6, [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], 60),
  /* our own engine's trees (arch.js): lean, sweep and droop; its dead limbs are its lowest, bare of leaves (build.js) */
  birch: row(null, 0.36, [0.01, 0.06], [0, 0], [0.1, 0.3], [0.25, 0.6], [0, 0], 40), plane: row(null, 0.8, [0.06, 0.16], [0, 0], [0.05, 0.2], [0.15, 0.45], [0, 0], 55),
  willow: row(null, 1.1, [0.08, 0.2], [0, 0], [0, 0], [0.15, 0.45], [0, 0], 45), linden: row(null, 0.8, [0.06, 0.16], [0, 0], [0.1, 0.25], [0.15, 0.45], [0, 0], 55),
  spruce: row(null, 0.4, [0.04, 0.12], [0, 0], [0.1, 0.35], [0.25, 0.6], [0, 0], 45), cypress: row(null, 0.35, [0.05, 0.14], [0, 0], [0, 0], [0, 0], [0, 0], 45),
  'aleppo-pine': row(null, 2.1, [0.2, 0.42], [0, 0], [0, 0.15], [0.25, 0.6], [0, 0], 30), cherry: row(null, 1.2, [0.08, 0.2], [0, 0], [0.05, 0.25], [0.15, 0.45], [0, 0], 50),
  serviceberry: row(null, 0.9, [0.06, 0.18], [0, 0], [0, 0.15], [0.15, 0.45], [0, 0], 55), eucalyptus: row(null, 0.45, [0.12, 0.28], [0, 0], [0.1, 0.3], [0.25, 0.6], [0, 0], 45),
  jacaranda: row(null, 1.2, [0.08, 0.2], [0, 0], [0, 0.2], [0.15, 0.45], [0, 0], 50), loquat: row(null, 0.9, [0.06, 0.16], [0, 0], [0, 0.15], [0.15, 0.45], [0, 0], 55),
  lemon: row(null, 0.9, [0.05, 0.14], [0, 0], [0.05, 0.2], [0, 0], [0, 0], 60), 'bitter-orange': row(null, 0.7, [0.04, 0.12], [0, 0], [0, 0.15], [0, 0], [0, 0], 60),
  'date-palm': row(null, 0.5, [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], 50), 'fan-palm': row(null, 0.45, [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], 55),
};
/* the cherries in blossom, with the new trees on */
/* the new oak's great limbs go their own ways, so its wood shows the wind by more sweep */
if (LEAF.has('oak2')) LIVED['oak-f2'] = row('oak2', 1.3, [0.24, 0.4], [0.2, 0.4], [0.2, 0.4], [0.1, 0.35], [0.1, 0.35], 45);
if (LEAF.has('yoshino')) { joinCherries(FORMS, FORM_LEVELS, CARPET_NOW, TREE_OWN); const past = row('yoshino', 1, [0.05, 0.15], [0, 0.1], [0.1, 0.3], [0, 0.15], [0, 0.1], 60); Object.assign(LIVED, { 'cherry-f2': past, 'yoshino-cherry': past, 'weeping-cherry': row('shidare', 0.9, [0, 0.1], [0, 0], [0.1, 0.3], [0, 0.1], [0, 0.1], 60) }); }
/* slender trees stand nearly straight and nod at the top: how far the last third bends over, a share of the height */
const NOD = { birch: [0.005, 0.03], eucalyptus: [0.005, 0.02] };
const has = (id) => typeof id === 'string' && Object.prototype.hasOwnProperty.call(LIVED, id), BY_GROVE = Object.fromEntries(Object.values(LIVED).filter((r) => r.g).map((r) => [r.g, r]));
/*
 * A WOOD IS CALM unless it says it is exposed. Two lived ids a species, since a carpet's variants are the page's, by species: '-lived' (a sheltered wood)
 * and '-swept' (a coast, a ridge: windBent SWEPT on top), chosen by the carpet's own windBent (its card: Trees, Tidy / Lived-in / Wind-swept). A single tree has the wind-swept slider itself
 */
export const isLived = (id) => typeof id === 'string' && (id.endsWith(LIVED_TAG) || id.endsWith(SWEPT_TAG)) && has(id.slice(0, -LIVED_TAG.length));
export const isSwept = (id) => isLived(id) && id.endsWith(SWEPT_TAG);
export const baseId = (id) => (isLived(id) ? id.slice(0, -LIVED_TAG.length) : id);
/** the species' lived id, or the id itself when it has no history (a fern, a flower, a coral) */
export const livedId = (id, swept = false) => (has(id) ? id + (swept ? SWEPT_TAG : LIVED_TAG) : id);
/** a table keyed by species (a size, a crown share, a shade): every key with a row answers to its lived id with the same value; not listed by keys(), so a word parser or a menu never meets it */
/* form: the second form's entry from the first's (forms.js); a table of sizes or shades keeps the first's value */
export function aliasLived(table, make = (v) => v, form = (v) => v) {
  const hide = (k, value) => Object.defineProperty(table, k, { value, enumerable: false, configurable: true, writable: true });
  for (const k of Object.keys(table)) if (hasForm(k) || hasFlowerForm(k)) { const f = k + '-f2', v = form(table[k], k); hide(f, v); for (const tag of [LIVED_TAG, SWEPT_TAG]) hide(f + tag, make(v, f, tag === SWEPT_TAG)); }
  for (const k of Object.keys(table)) if (has(k)) for (const tag of [LIVED_TAG, SWEPT_TAG]) Object.defineProperty(table, k + tag, { value: make(table[k], k, tag === SWEPT_TAG), enumerable: false, configurable: true, writable: true }); return table; }

/* the seed's own draws: a small hash, never the engine's random stream (a tree without history draws exactly as before) */
const h01 = (seed, k) => { let h = Math.imul((seed | 0) ^ Math.imul(k + 1, 0x9e3779b1), 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
const at = (r, u) => r[0] + (r[1] - r[0]) * u, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** how much history a knob set asks for, 0..1 */
export const historyOf = (K) => clamp(+(K?.history ?? 0) || 0, 0, 1);
/** what a seed's life did to it, in shares: { lean, leanDir (degrees off the wind), sweep, seek, droop, dead, broken, age } */
/* THE LEANS OF A WOOD (degrees from upright, by a share u of its trees): as the eye reads them: a third nearly upright, most 3 to 7, a few 9 to 14 */
const LEANS = [[0, 0.4], [0.24, 3.2], [0.84, 9], [0.88, 12], [1, 17]];   /* the whole trunk's; its lower half, what the eye reads, stands at about three quarters of it */
export const leanDeg = (u) => { for (let i = 1; i < LEANS.length; i++) if (u <= LEANS[i][0]) { const [a, p] = LEANS[i - 1], [b, q] = LEANS[i]; return p + ((q - p) * (u - a)) / (b - a); } return LEANS[LEANS.length - 1][1]; };
/** a trunk's own line, as a share of its lean at height share t (0 the foot, 1 the top): kind < 0.35 a slow tilt; < 0.8 it started over and corrected upward toward the light (a curve that ends upright); else it started the
 *  other way first (an S). null without a history */
export function livedShape(K, seed) { if (!(historyOf(K) > 0)) return null; const k = h01(seed, 12), c = 0.7 + 0.3 * h01(seed, 13); if (k < 0.35) return (t) => Math.pow(t, 1.45); if (k < 0.8) return (t) => { const q = Math.min(1, t); return (1 - c) * Math.pow(t, 1.3) + c * 0.75 * q * (2 - q); }; return (t) => 1.25 * Math.pow(t, 1.3) - 0.28 * Math.sin(Math.PI * Math.min(1, t)); }
/* a seed's place among the leans: the golden step, so the four variants a carpet grows (seeds 7 apart) fall in four different parts of the spread: two nearly upright, two that lean, never four alike; each species starts somewhere else */
const leanU = (R, seed) => { let o = 7; for (const c of String(R.g ?? R.sweep.join())) o = (Math.imul(o, 31) + c.charCodeAt(0)) >>> 0; return (((seed - 1000) * 0.6180339887 + 0.05 + 0.3 * ((o % 997) / 997)) % 1 + 1) % 1; };
/** ex: how exposed it stands (the wind-swept knob, 0 sheltered): more of the wood leans, and further */
export function lifeOf(R, seed, h = 1, ex = 0) {
  const u = leanU(R, seed), deg = Math.min(24, leanDeg(u + (1 - u) * Math.min(0.6, ex)) * R.lean);
  return { deg: h * deg, stiff: Math.min(1, 0.4 + 0.6 * R.lean) /* a stiff tree (a cypress, a fir) gives less to the same wind */, lean: h * Math.tan((deg * Math.PI) / 180), leanOff: (h01(seed, 2) + h01(seed, 3) - 1) * 55, sweep: h * 0.4 * at(R.sweep, h01(seed, 4)), seek: h * at(R.seek, h01(seed, 5)), droop: h * at(R.droop, h01(seed, 6)),
    dead: h * at(R.dead, h01(seed, 7)), broken: h * at(R.broken, h01(seed, 8)), age: h * (h01(seed, 9) - 0.5) * 0.24 };
}
/** the grove engine's knobs with the history added (each on top of what the knob says, so the sliders still move it); K itself when there is none */
export function livedKnobs(K, grove, seed) {
  const h = historyOf(K), R = h > 0 ? BY_GROVE[grove] : null; if (!R) return K; const L = lifeOf(R, seed, h, K.windBent ?? 0), wd = K.windBentDir ?? LIVED_DIR, old = clamp((K.age ?? 0.55) / 0.45, 0, 1);   /* old: a sapling has had no time to lose limbs */
  /* the lean is mostly the wind's: its direction within 55 degrees of it. A lean the knobs already give (its own direction) adds as a vector */
  const a = ((wd + L.leanOff) * Math.PI) / 180, b = ((K.leanDir ?? 40) * Math.PI) / 180, k0 = K.lean ?? 0, lx = L.lean * Math.sin(a) + k0 * Math.sin(b), lz = L.lean * Math.cos(a) + k0 * Math.cos(b);
  return { ...K, age: clamp((K.age ?? 0.55) + L.age, 0, 1), lean: +clamp(Math.hypot(lx, lz), 0, 0.3).toFixed(4), leanDir: +((Math.atan2(lx, lz) * 180) / Math.PI).toFixed(2), windBent: clamp((K.windBent ?? 0) * L.stiff + L.sweep, 0, 1), lowDead: +(L.dead * 1.4 * old).toFixed(4),
    seekLight: clamp((K.seekLight ?? 0) + L.seek, 0, 1), limbDroop: clamp((K.limbDroop ?? 0) + L.droop, 0, 1), deadWood: clamp((K.deadWood ?? 0) + L.dead * old, 0, 1), broken: clamp((K.broken ?? 0) + L.broken * old, 0, 1) };
}
/** a random turn a (radians, x = cos, z = sin) of a tree with a history: folded to within 45 degrees of its wind (its own lean and bow follow the years of wind too); a itself without one */
export function livedTurn(K, a) { if (!(historyOf(K) > 0)) return a; const w = ((K.windBentDir ?? LIVED_DIR) * Math.PI) / 180, c = Math.atan2(-Math.cos(w), Math.sin(w)), s = Math.PI / 4; return c + (a / Math.PI - 1) * s; }
/** the crown is lopsided because something stood beside it: one tree on one side (within 45 degrees of upwind: the crown opens to lee), as desc.neighbours [[x, z, crown radius]] (trees.js: the crown thins there and its tips turn away) */
export function livedNeighbours(K, seed, x, z, W) { if (!(historyOf(K) > 0) || !(W > 0)) return null; const a = livedTurn(K, h01(seed, 10) * Math.PI * 2) + Math.PI, d = W * (1.25 + 0.6 * h01(seed, 11)); return [[x + Math.cos(a) * d, z + Math.sin(a) * d, W * 0.9]]; }
/** a palm's stem: { az (radians, x = cos, z = sin), lean } on top of the species' own lean, or null */
export function livedStem(K, grove, seed) { const h = historyOf(K), R = h > 0 ? BY_GROVE[grove] : null; if (!R) return null; const L = lifeOf(R, seed, h, K.windBent ?? 0), a = ((LIVED_DIR + L.leanOff * 0.7) * Math.PI) / 180; return { az: Math.atan2(-Math.cos(a), Math.sin(a)), lean: L.lean }; }
/** our engine (params.js resolveTree's P): { lean radians, shape (t), dir [x, z] of the lean, wind [x, z], sweep, droop, dead (stem) -> its leaves are gone } or null */
export function livedOurs(p, seed) {
  const h = historyOf(p), R = h > 0 ? LIVED[baseId(p.species)] : null; if (!R) return null; const L = lifeOf(R, seed, h, p.windBent ?? 0), dir = (deg) => { const a = (deg * Math.PI) / 180; return [Math.sin(a), -Math.cos(a)]; };
  return { lean: Math.atan(L.lean), dir: dir(LIVED_DIR + L.leanOff), wind: dir(LIVED_DIR), sweep: Math.min(1, L.sweep + (p.windBent ?? 0) * L.stiff), droop: L.droop, nod: h * at(NOD[baseId(p.species)] ?? [0, 0], h01(seed, 15)), shape: livedShape(p, seed), dead: (k, y, y0, y1) => { const q = (y - y0) / Math.max(1e-3, y1 - y0); return q < 0.35 && h01(seed * 131 + k, 14) < L.dead * (1 - q / 0.35); } };
}

/** our engine's tree bent by its history: one continuous map of space over the finished skeleton (so every limb stays on its trunk and every twig on its limb): the lean (from the ground up), the wind's shear of the
 *  crown and its thin windward side, the limbs' droop with their reach. L = livedOurs(); H the tree's height; cx, cz: most of the growth's own chance lopsidedness taken back (livedOwn), so the side a crown leans to is the wind's -> (point [x, y, z, ...]) moved in place */
export function livedWarp(L, H, cx = 0, cz = 0) {
  const T = Math.tan(L.lean) * H, S = L.sweep * 0.32 * H, y0 = 0.25 * H, [wx, wz] = L.wind, [dx, dz] = L.dir;
  return (p) => { const y = p[1]; if (!(y > 0)) return p; const q = Math.min(1, y / H); p[0] -= cx * q; p[2] -= cz * q; const t = Math.min(1.2, y / H), l = T * L.shape(t), u = clamp((y - y0) / (H - y0), 0, 1), s = u * u * (3 - 2 * u), r = Math.hypot(p[0], p[2]), a = p[0] * wx + p[2] * wz;
    const back = a < 0 ? -a * 0.5 * L.sweep * s : 0, n = clamp((t - 0.62) / 0.38, 0, 1.3), k = S * s + back + (L.nod ?? 0) * H * n * n; p[0] += dx * l + wx * k; p[2] += dz * l + wz * k;
    if (L.droop > 0) p[1] = Math.max(Math.min(y, 0.12 * H), y - L.droop * Math.min(0.35 * r, (0.75 * r * r) / H)); return p; };
}
/** where the upper half of a skeleton stands off its trunk's foot by chance, 0.85 of it, for livedWarp (at the top) */
export function livedOwn(stems, H) { let x = 0, z = 0, y = 0, n = 0; for (const s of stems) for (const p of s.pts) if (p[1] > 0.5 * H) { x += p[0]; z += p[2]; y += p[1]; n++; } if (!n) return [0, 0]; const k = 0.85 / Math.max(0.5, y / n / H) / n; return [x * k, z * k]; }

/* the scene's prevailing wind, the way it blows toward, in degrees round the compass (0 = -z, 90 = +x): */
export function prevailingDir() { const d = globalThis.__wind?.lifeDir; return Array.isArray(d) && Math.hypot(d[0], d[1]) > 1e-6 ? +((Math.atan2(d[0], -d[1]) * 180) / Math.PI).toFixed(1) : LIVED_WIND; }
const TAU = Math.PI * 2;
/** the turn (radians) that points a lived tree down the wind `dir` (degrees): u in [0, 1) its place in the species' spread. The mean of the band is the wind; three's rotateY */
/* a spruce stands nearly straight in a calm wood, so it turns any way (row.calm): four grown shapes seen from every side are a wood, from one side four trees repeated. On a windy ridge (-swept) it keeps to its wind */
const yawId = (p) => (p?.form === 'second' && LIVED[formId(p.species)]?.calm && !(+p.windBent >= 0.25) ? formId(p.species) : p?.species);   /* a single tree says its shape in its params, not in its id */
const spreadOf = (id) => { const r = LIVED[baseId(id)]; return (r?.calm && !isSwept(id) ? r.calm : r?.spread) ?? 45; };
export function livedYaw(u, dir, id) { const s = (spreadOf(id) * Math.PI) / 180, y = ((LIVED_DIR - (+dir || 0)) * Math.PI) / 180 + (2 * u - 1) * s; return ((y % TAU) + TAU) % TAU; }
/** the same turn as the far records keep it (a byte a turn: far-points.js): [the wind's byte, the spread's] */
export const livedTurnBytes = (dir, id) => [Math.round((livedYaw(0.5, dir, id) / TAU) * 256) & 255, Math.max(1, Math.round((spreadOf(id) / 360) * 256))];
/** a row's yaw in a carpet layer: L.windBentDir set (a lived carpet) and a lived species: toward the wind; else its own */
export const rowYaw = (L, id, yaw) => (L?.windBentDir != null && isLived(id) ? livedYaw((((yaw % TAU) + TAU) % TAU) / TAU, L.windBentDir, id) : yaw);
/** a layer's planner mix with every species that can as its lived id (the member's own key kept, so its colours, ranges, counts and sliders still find it) */
export const livedMix = (mix, swept = false, o = {}) => (Array.isArray(mix) ? mix.map((m) => { const id = m?.id ?? m?.species, f0 = o.forms ? formId(id, o.forms === true ? 2 : o.forms) : id, f = o.now ? o.now(f0) : f0, to = o.lived === false ? f : livedId(f, swept); if (to === id) return m; const { species, ...r } = m; return { ...r, id: to, key: m.key ?? id }; }) : mix);
/** a carpet's Library tree (a member 'r:botany-tree-...', params its preset's): its history and turn from the carpet's own params (P.history, windBent, windBentDir), null for a carpet saved before, a plant with no row or a preset that says its own */
let DEF = null; export const lendDefaults = (f) => { DEF = f; };   /* params.js treeDefaults (it imports this file) */
/* a Library tree that is its species as it comes, whatever its colours: one with a shape of its own keeps the tree it was made on */
const asItComes = (p) => { const d = DEF?.(p.species) ?? {}; return Object.keys(p).every((k) => k === 'species' || p[k] === d[k] || /colou?r|autumn|blossom|fruit|seed/i.test(k)); };
export function livedRow(P, params, yaw, pid = null) {
  if (isHisOwn(pid) || params?.history != null) return null; const F = +P?.treeForms >= 2 ? newForm(params, +P.treeForms) : nowId(params?.species, P, LEAF.has) !== params?.species && asItComes(params) ? newForm(params, Math.max(TREE_FORMS, formLevel(params.species))) : params, fp = F !== params ? Object.fromEntries(Object.entries(F).filter(([k, v]) => params[k] !== v)) : {};
  if (!(+P?.history > 0) || !has(params?.species) || params.history != null) return F !== params ? { params: fp, yaw } : null; const w = +P.windBentDir, u = ((((+yaw || 0) % TAU) + TAU) % TAU) / TAU;
  return { params: { ...fp, history: +P.history, ...(+P.windBent >= 0.25 ? { windBent: SWEPT } : {}) }, yaw: +livedYaw(u, P.windBentDir != null && Number.isFinite(w) ? w : LIVED_WIND, yawId({ ...params, ...fp, ...(+P.windBent >= 0.25 ? { windBent: SWEPT } : {}) })).toFixed(3) };
}
/*
 * the band of background trees a scene grows from its species list (recipes.trees): stampBand writes on a NEW scene that its band has a history and the new shapes, and by which wind (saved: turning the wind later turns no wood); a rebuild passes
 * the version before it (prev), so a scene made before says nothing and keeps the trees it had. bandTree is one of its trees: { params, yaw } or null, null for a tree with sliders of its own
 */
export function stampBand(trees, prev = undefined) { if (trees?.engine !== 'botany') return trees; if (prev !== undefined) { for (const k of ['treeForms', 'windBentDir']) { if (prev?.[k] != null) trees[k] = prev[k]; else delete trees[k]; } return trees; } trees.treeForms = TREE_FORMS; trees.windBentDir = prevailingDir(); return trees; }
export function bandTree(trees, species, yaw, knobs = null) { if (!(+trees?.treeForms >= 2) || (knobs && Object.keys(knobs).length)) return null; const w = +trees.windBentDir; return livedTree({ species }, ((((yaw % TAU) + TAU) % TAU) / TAU), Number.isFinite(w) && trees.windBentDir != null ? w : LIVED_WIND, { forms: +trees.treeForms }); }
/** a new tree placed by hand or by the brush: its params with the history and its turn (u in [0, 1)); null for a plant that has none, or one that says its own history */
export function livedTree(params0, u, dir = prevailingDir(), o = {}) { if (!params0 || isHisOwn(o.preset)) return null; const params = !(o.forms ?? true) ? params0 : newForm(params0, typeof o.forms === 'number' ? o.forms : undefined); if (!has(params0.species)) return params !== params0 ? { params, yaw: null } : null;   /* a redrawn plant without a history (a cushion, a flower) takes its new shape and its own turn */ const history = params.history ?? 1; return { params: { ...params, history }, yaw: history > 0 ? +livedYaw(u, dir, yawId(params)).toFixed(3) : null }; }
