// carpet-storeys.js: THE STOREYS OF A LAYERED CARPET. Pure JS (Node, the planning worker, the page). carpet-layers.js planLayers reads two layer knobs from here: crownLift where a tree's crown starts, as a share of its OWN drawn height (0.1.. 0.85); a taller tree of the layer lifts it a little more (its height deviation). It is the visible crown base: for the grove species it is turned into the engine's crownBase multiplier (trunkFor), so 0.6 means the leaves start at 60 % of the height whatever the species' own crown.base. Palms, banana-like tufts and ferns keep their own (their leaves sit at the top anyway). trunkZone [lo, hi] m above the foot: the clear band between the understorey and the lowest crowns. No crown or bushy herb keeps leaves in it: a tree whose crown dips into it lifts its crown to hi (as far as its species can), a plant that cannot lift (a herb, or a tree whose crown would need more than 85 %) shrinks so its top stays under lo; what still crosses is dropped. Slender stems (bamboo), palms and tufts (banana, tree fern) stand through it, as in a real forest. The storey presets set, per storey, a height range in metres (each member sized by Height, member-knobs.js: the existing Size by Height), the crown lift, the trunk zone and the density. Two jungles: Any layered carpet can use them. foliageOf(id) -> { kind, lo, trunkR, buttress, own } the species' leaf span as shares of its height and its trunk (radius share), from the grove engine's own records (jungle-species.js) foliageSpan(t, size) -> { y0, y1, r?, kind } a planned tree's leaves in metres above its foot (its trunk share and scale read) trunkFor(id, share, up) -> t.trunk the t.trunk that makes a grove tree's crown start at `share` of its height, on TRUNK_STEP levels (up: rounded up; null: the species cannot) storeyTree(L, t, size, dev) -> 'kept' | 'lifted' | 'shrunk' | 'dropped' the two knobs on one planned tree (planLayers calls it) storeyLayers(presetId, mixes) -> layers a preset's layers with the given members (the rainforest generator and the Library presets)
import { SPECIES } from './botany/species.js';
import { SPECIES as GROVE } from './botany/grove/jungle-species.js';

export const STOREYS = ['emergent', 'canopy', 'sub-canopy', 'understorey', 'ground'];
export const STOREY_KNOBS = {
  crownLift: { def: null, min: 0.1, max: 0.85, step: 0.01, label: 'Crown lift', plain: 'Where the crowns start, as a share of each tree’s height (taller trees lift theirs a little more)', words: ['high crowns', 'tall bare trunks', 'crowns overhead', 'low crowns'] },
  trunkZone: { def: null, min: 0, max: 30, step: 0.5, unit: 'm', label: 'Trunk zone', plain: 'A clear band of bare trunks: no leaves between these heights, except palms, bananas and slender stems', words: ['open understorey', 'walk under the canopy', 'clear trunks', 'see between the trunks'] },
};
const MULT = [0.4, 1.8], TOP = 0.85;
const groveOf = (id) => { const g = SPECIES[id]?.grove; return g ? GROVE[g] ?? null : null; };
const cache = new Map();
/* the members whose grove records live outside jungle-species.js: their leaf span by kind; 'object' has no leaves (logs, mounds, roots) and stands through the zone */
/* the canopy trees of jungle B2 (botany/grove/canopy-trees.js CANOPY, copied as data so the planning worker does not load the tree engine): grove key -> [crown.base, trunk radius share, buttress [h, reach] or null] */
const CANOPY_BASE = { banyan: [0.28, 0.045, null], brazilnut: [0.7, 0.024, [0.05, 1.8]], tualang: [0.68, 0.02, [0.075, 4.2]], mahogany: [0.42, 0.03, [0.06, 2.2]], teak: [0.5, 0.024, null], rubber: [0.48, 0.019, null], balsa: [0.55, 0.022, null], tulip: [0.36, 0.026, [0.05, 1.1]], copaia: [0.62, 0.018, [0.04, 1]], breadfruit: [0.26, 0.03, null], durian: [0.42, 0.022, [0.04, 1.4]], mango: [0.16, 0.034, null], samauma: [0.46, 0.03, [0.09, 2.8]], tonka: [0.5, 0.024, [0.05, 1.6]] };   /* the four canopy trees (botany/grove/canopy-b4.js) */
const KIND_OF = { 'torch-ginger': ['herb', 0.15], pandanus: ['palm', 0.55], cacao: ['crown', 0.3], 'climbing-philodendron': ['stems', 0.1], calathea: ['herb', 0.05], 'pitcher-plant': ['herb', 0.05], spikemoss: ['herb', 0.02], 'rotting-log': ['object', 1], 'termite-mound': ['object', 1], 'plank-buttress-roots': ['object', 1], 'acai-palm': ['palm', 0.7], 'buriti-palm': ['palm', 0.85], 'inaja-palm': ['palm', 0.8] };   /* the palms stand through the trunk zone; vines and epiphytes hang on their hosts (L.hangs), not in a storey */
/** the species' leaf span: kind 'crown' (a branching crown from lo up), 'stems' (bamboo: many slender stems), 'palm' (fronds at the top), 'tuft' (banana, tree fern: a stem and leaves at its top),
 *  'herb' (leaves from near the ground), lo the share of its height where the leaves start at its own crown base, trunkR the trunk's radius as a share of height, buttress { h share, reach m } or null */
export function foliageOf(id) {
  if (cache.has(id)) return cache.get(id);
  const G = groveOf(id), S = SPECIES[id], own = G?.height ?? S?.height ?? 10; let f;
  const CB = G ? null : CANOPY_BASE[SPECIES[id]?.grove];
  if (CB) f = { kind: 'crown', lo: CB[0], trunkR: CB[1], buttress: CB[2] ? { h: CB[2][0], reach: CB[2][1] } : null };
  else if (KIND_OF[id]) f = { kind: KIND_OF[id][0], lo: KIND_OF[id][1], trunkR: 0.02 };
  else if (G?.palm) f = { kind: 'palm', lo: Math.max(0.2, 1 - 0.6 * (G.palm.frondLen ?? 2) / own), trunkR: (G.palm.radius ?? 0.05) / own };
  else if (G?.herb) { const k = G.herb.kind, tuft = k === 'banana' || k === 'treefern'; f = { kind: tuft ? 'tuft' : 'herb', lo: tuft ? Math.max(0.3, 1 - 0.7 * (G.herb.leafLen ?? 1) / own) : k === 'heliconia' ? 0.25 : 0.08, trunkR: (G.herb.stemRadius ?? 0.03) * Math.sqrt(G.herb.stems ?? 1) / own }; }
  else if (G?.crown) f = { kind: (G.trunk?.stems ?? 1) > 3 ? 'stems' : 'crown', lo: G.crown.base ?? 0.4, trunkR: G.trunk?.radius ?? 0.02, buttress: G.trunk?.buttress ? { h: G.trunk.buttress.height, reach: G.trunk.buttress.reach } : null };
  else f = { kind: 'crown', lo: S?.baseSize ?? 0.3, trunkR: 0.02 };
  f.own = own; f.base = S?.baseSize ?? null; cache.set(id, f); return f;
}
/** the share of the height where a planned tree's leaves start (its t.trunk read the way the grove engine reads it: crownBase = t.trunk / baseSize) */
export function liftOf(t) {
  const f = foliageOf(t.species); if ((f.kind === 'crown' || f.kind === 'stems') && t.trunk != null && f.base) return Math.min(TOP, f.lo * Math.min(MULT[1], Math.max(MULT[0], t.trunk / f.base)));
  return f.lo;
}
/** a planned tree's leaves in metres above its foot; size = the member's own height (the plan's size) */
export function foliageSpan(t, size) { const H = size * (t.scale ?? 1); return { y0: liftOf(t) * H, y1: H, H, kind: foliageOf(t.species).kind }; }
/** the t.trunk that starts a grove crown at `share` of its height, or null when the species has no crownBase to turn (a palm, a herb) */
/*
 * A CROWN LIFT IS A FEW LEVELS, NOT A CONTINUUM. The grove engine
 * grows one world, and one set of variants, per distinct knob set (grove/index.js createGroveField keys by K; K.crownBase = t.trunk / baseSize), and its registry shares a grown variant across carpets only on
 * equal knobs. A continuous lift (the height deviation, the zone's top over each tree's own height) gave almost every tree its own K: four jungle discs held 366 distinct (species, trunk) pairs in 1,459
 * trees, so each tree grew, meshed, clustered and baked its own trunk, crown, density volume and far cards. The crownBase multiplier now steps by TRUNK_STEP (a crown start moves at most 2.5 % of the
 * multiplier's own span); a lift out of the trunk zone rounds UP (up = true), so no crown dips into the zone.
 */
export const TRUNK_STEP = 0.05;
export function trunkFor(id, share, up = false) {
  const f = foliageOf(id); if (!(f.kind === 'crown' || f.kind === 'stems') || !f.base) return null;
  const m0 = Math.min(MULT[1], Math.max(MULT[0], share / f.lo)), q = m0 / TRUNK_STEP, m = Math.min(MULT[1], Math.max(MULT[0], (up ? Math.ceil(q - 1e-6) : Math.round(q)) * TRUNK_STEP));
  return +(m * f.base).toFixed(4);
}
/** the highest crown start a species can reach (share) */
export const liftMax = (id) => { const f = foliageOf(id); return f.kind === 'crown' || f.kind === 'stems' ? Math.min(TOP, f.lo * MULT[1]) : f.lo; };
const zoneOf = (L) => (Array.isArray(L?.trunkZone) && L.trunkZone.length === 2 && +L.trunkZone[1] > +L.trunkZone[0] ? [+L.trunkZone[0], +L.trunkZone[1]] : null);
/** the two knobs on one planned tree (changes t.trunk and t.scale in place); dev -1..1 the tree's height deviation (taller ones lift more) */
export function storeyTree(L, t, size, dev = 0) {
  const f = foliageOf(t.species), canLift = (f.kind === 'crown' || f.kind === 'stems') && !!f.base;
  if (L.crownLift != null && canLift) t.trunk = trunkFor(t.species, Math.min(TOP, Math.max(0.05, +L.crownLift * (1 + 0.12 * Math.max(0, dev)))));
  const Z = zoneOf(L); if (!Z || f.kind === 'palm' || f.kind === 'tuft' || f.kind === 'stems' || f.kind === 'object') return 'kept';
  const H = size * (t.scale ?? 1), y0 = liftOf(t) * H;
  if (H <= Z[0] || y0 >= Z[1]) return 'kept';
  if (canLift && Z[1] / H <= liftMax(t.species)) { t.trunk = trunkFor(t.species, Math.min(TOP, Z[1] / H + 0.01), true); return 'lifted'; }
  const s = (Z[0] * 0.97) / size; if (s >= 0.2 * (t.scale ?? 1) && s * size >= 0.3) { t.scale = +s.toFixed(3); return 'shrunk'; }
  return 'dropped';
}

/** THE STOREY PRESETS: per storey a height range (m), crown lift, density (x the layer's), and one trunk zone for the carpet. Heights from field surveys of lowland rainforest (emergents 45 to 60 m,
 *  a canopy of 25 to 40 m with crowns from about 15 m, a sub-canopy of 10 to 20 m, an understorey of 1 to 6 m, herbs under 1 m) */
export const STOREY_PRESETS = {
  'jungle-walkable': { name: 'Jungle, walkable', words: ['walkable jungle', 'open understorey', 'jungle with paths', 'rainforest floor'], trunkZone: [3, 8],
    storeys: { emergent: { height: [45, 60], crownLift: 0.62, density: 0.55 }, canopy: { height: [25, 40], crownLift: 0.6, density: 0.8 }, 'sub-canopy': { height: [10, 20], crownLift: 0.62, density: 0.55 },
      understorey: { height: [1.2, 6], density: 0.38 }, ground: { height: [0.35, 0.95], density: 0.06 }, rows: { density: 1 } } },
  'jungle-dense': { name: 'Jungle, dense', words: ['dense jungle', 'thick rainforest', 'impenetrable jungle', 'jungle slopes'], trunkZone: [4, 7],
    storeys: { emergent: { height: [45, 60], crownLift: 0.6, density: 0.6 }, canopy: { height: [25, 40], crownLift: 0.6, density: 1.1 }, 'sub-canopy': { height: [10, 20], crownLift: 0.55, density: 1 },
      understorey: { height: [1.2, 6], density: 0.5 }, ground: { height: [0.4, 1.2], density: 0.1 }, rows: { density: 1 } } },
};
/** THE JUNGLE'S MEMBERS by storey (the 20 jungle species of botany/grove; size = each one's own height, crown = its leaf spread in m, height = a member's own range inside its storey's).
 *  Bamboo stands in the sub-canopy (slender stems), heliconia stays under 2.8 m (its leaves run down the stems), young oil palms fill the upper understorey. */
const J = (id, ratio, size, crown, height) => ({ id, ratio, size, crown, ...(height ? { height } : {}) });
export const JUNGLE_MIX = {
  emergent: [J('kapok', 0.5, 48, 13), J('dipterocarp', 0.5, 55, 11)],
  canopy: [J('rainforest-hardwood', 0.62, 28, 6.2), J('strangler-fig', 0.2, 32, 7.5), J('kapok', 0.18, 48, 10)],
  'sub-canopy': [J('cecropia', 0.34, 17, 4.2), J('stilt-palm', 0.26, 15, 2.8), J('oil-palm', 0.16, 11, 3), J('bamboo', 0.14, 14, 3.2), J('rattan', 0.1, 7, 2)],
  understorey: [J('banana', 0.22, 4.5, 1.7), J('heliconia', 0.16, 2.6, 1.2, [1.2, 2.8]), J('tree-fern', 0.24, 5, 1.9, [2.5, 6]), J('understory-fan-palm', 0.24, 3.2, 1.5, [1.5, 4]), J('oil-palm', 0.14, 11, 2.2, [3, 6])],
  ground: [J('monstera', 0.34, 1.6, 0.9), J('elephant-ear', 0.3, 2.2, 1.1), J('jungle-fern', 0.36, 1.1, 0.7)],
  rows: [{ id: 'fern', ratio: 0.75 }, { id: 'grass', ratio: 0.25 }],
};
const ROLE = { emergent: 'emergent', canopy: 'canopy', 'sub-canopy': 'canopy', understorey: 'understorey', ground: 'understorey', rows: 'ground' };
/** a preset's layers: mixes { emergent: [{ id, ratio, crown? }], canopy, 'sub-canopy', understorey, ground, rows } (rows: the ground carpet's members, grass and fern). Every member is sized by Height in its
 *  storey's range (member-knobs.js sizeBy), every tree layer carries the crown lift and the trunk zone; tag = the storey */
export function storeyLayers(presetId, mixes = JUNGLE_MIX, o = {}) {
  const P = STOREY_PRESETS[presetId] ?? STOREY_PRESETS['jungle-walkable'], d = o.density ?? 1, out = [];
  for (const st of [...STOREYS, 'rows']) {
    const mix = mixes?.[st]; if (!mix?.length) continue; const S = P.storeys[st] ?? {};
    const L = { role: ROLE[st], tag: st, ...(S.height && st !== 'rows' ? { sizeBy: 'height' } : {}), density: +((S.density ?? 1) * d).toFixed(3), mix: mix.map((m) => ({ ...m, ...(S.height && st !== 'rows' ? { sizeBy: 'height', height: m.height ?? S.height } : {}) })) };
    if (st !== 'rows') { if (S.crownLift != null) L.crownLift = S.crownLift; if (P.trunkZone) L.trunkZone = [...P.trunkZone]; }
    if (st === 'emergent' || st === 'canopy' || st === 'sub-canopy') L.height = 1;
    out.push(L);
  }
  return out;
}
