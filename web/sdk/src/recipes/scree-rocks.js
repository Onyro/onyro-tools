// scree-rocks.js: REAL ROCKS WHERE THE LAND SHOWS SCREE. One carpet (carpet-layers.js layers, no engine change), the Scree rocks carpet: four size bands, many small and few big (pebble clusters, stones, blocks, boulders), every member one of the rock recipes the Library already has (rock-carpet.js ROCK_PLACED: the gap rocks and the component-kit stones). WHERE: the land shader's own masks, read where each rock stands. A layer carries `landMask: { kind: 'scree', tier, sprinkle, gain }`. The planner (carpet-tiles.js, in the workers, which have no heights) plants the layer's darts as for any rock layer; the PAGE'S finish step (finishTileSteps, where the ground's heights, the site rule and the water already are) keeps a rock with the probability the land's masks give there (screeRow below), sinks it into the ground and picks its member by the land's rock colour. The same decision runs in planLayers (the whole plan path), so a page with the cells off sees the same rocks. HOW: keep = clamp(sprinkle + gain. [scree, rubble, broken, rock]) x (1 - slope fade, no block stands on a cliff) x (1 - 0.85 snow). sprinkle is the scattered blocks anywhere, gain the loose layers. A dropped dart still blocks its neighbours, as the site rule's do, so a tile plants the same rocks every time and an edit by stable id never moves. SIT: partly buried: sink = a share of the rock's height plus half its height times the slope's tangent, so the downhill side never floats (the cells' rows carry a yaw and a scale, no tilt; planLayers rows and the Add path lean by their own up). COLOUR: the member nearest the land's rock mean colour (LAND_TWIN.means, the picked rock sets' mean) gets the most weight, as a preference not a rule. Pure JS (Node, a worker or the page). The knobs: density, size, scatter, reach, bigShare.
import { ROCK_PLACED, ROCK_MATERIALS } from './rock-carpet.js';
import { createLandMasks, LAND_TWIN } from '../land/land-masks.js';
import { hexLinear, labOf } from './carpet-land-follow.js';

const cl = (x, a, b) => (x < a ? a : x > b ? b : x);
const ss = (a, b, x) => { const t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const GAP = 'preset-gap-rock-';
const G = (n) => GAP + n;
/** THE LADDER: four placed layers, the big first (a rock keeps its distance from the rocks planted before it, so the small skirt the big). Each: members [catalogue id (ROCK_PLACED), share, size range x its natural
 *  height, the rock material its colour comes from (ROCK_MATERIALS)]; hMid the metres a rock of the band stands (for how deep it sinks); space the metres the planner keeps between two of them (the layer's crown,
 *  since a layer's own density is 1: the engine's density knob grows the spacing as 1 / sqrt(density), which would starve the layers below); thin the share of the planned rocks the land's masks can keep at full
 *  strength (the planner plants at its packing, the masks thin to the wanted count: per rows a m2 on loose stone); sprinkle the share kept on bare ground (the scattered blocks, relatively more of the big);
 *  gain the weights of [scree, rubble, broken, bare rock]; sink the share of its height it stands in the ground. */
export const SCREE_TIERS = {
  boulder: { label: 'Boulders', hMid: 3.2, space: 9, thin: 0.5, per: 0.006, sprinkle: 0.02, gain: [1.2, 0.6, 0.7, 0.5], sink: 0.3, clump: 0.2, members: [[G('aegean-granite'), 3, [1.0, 1.8], 'rock-granite'], [G('granite-tor'), 1, [0.65, 1.1], 'rock-granite']] },
  block: { label: 'Blocks', hMid: 1.4, space: 4, thin: 0.8, per: 0.017, sprinkle: 0.03, gain: [1.2, 0.8, 0.7, 0.4], sink: 0.28, clump: 0.3, members: [[G('granite-boulder'), 3, [0.6, 1.3], 'rock-granite'], [G('limestone-boulder'), 3, [0.6, 1.3], 'rock-limestone'], [G('gritstone-boulder'), 2, [0.6, 1.3], 'photo-lichen-rock'], [G('lava-boulders'), 1.2, [0.6, 1.3], 'photo-dark-rock'], [G('aegean-granite'), 1.5, [0.4, 0.8], 'rock-granite']] },
  stone: { label: 'Stones', hMid: 0.55, space: 2, thin: 0.9, per: 0.06, sprinkle: 0.035, gain: [1, 0.75, 0.55, 0.25], sink: 0.25, clump: 0.4, members: [[G('granite-boulder'), 3, [0.22, 0.55], 'rock-granite'], [G('limestone-boulder'), 3, [0.25, 0.6], 'rock-limestone'], [G('gritstone-boulder'), 2, [0.22, 0.55], 'photo-lichen-rock'], [G('lava-boulders'), 1.2, [0.25, 0.6], 'photo-dark-rock']] },
  pebble: { label: 'Pebbles', hMid: 0.26, space: 1, thin: 0.95, per: 0.2, sprinkle: 0.01, gain: [1, 0.8, 0.6, 0.25], sink: 0.2, clump: 0.45, members: [['preset-component-kit-stones', 1, [1.0, 2.4], 'cobbles']] },
};
const BY_ID = new Map(ROCK_PLACED.map((p) => [p.id, p]));
/** a member's natural height (m) from the catalogue (the plan's size of a recipe member) */
export const naturalH = (id) => BY_ID.get(String(id).replace(/^r:/, ''))?.h ?? 1;
/** a member's tone: the mid colour of its rock material (Lab of its linear rgb) */
const toneOf = (mat) => { const c = ROCK_MATERIALS[mat]?.colours?.[1]; return c ? labOf(hexLinear(c)) : null; };
const MEMBERS = Object.fromEntries(Object.entries(SCREE_TIERS).map(([t, T]) => [t, T.members.map(([id, w, range, mat]) => ({ id: 'r:' + id, w, range, mat, h: naturalH(id), lab: toneOf(mat) }))]));

export const SCREE_KNOBS = {
  density: { def: 1, min: 0.2, max: 3, step: 0.05, label: 'Density', plain: 'How many rocks where the land shows loose stone: every band thickens together', words: ['more rocks', 'sparse rocks', 'rock field', 'scattered stones'] },
  size: { def: 1, min: 0.5, max: 1.6, step: 0.05, label: 'Size', plain: 'How big the rocks grow: 1 is the sizes named in the Library, every band scales together', words: ['big rocks', 'small rocks', 'pebbles', 'blocks'] },
  scatter: { def: 1, min: 0, max: 4, step: 0.05, label: 'Scattered', plain: 'Lone rocks on the plain ground, away from the scree: 0 only where the land is stony', words: ['scattered blocks', 'lone rocks', 'bare of rocks'] },
  reach: { def: 1, min: 0, max: 2, step: 0.05, label: 'Reach', plain: 'How far the rocks follow the land\u2019s loose stone: 0 only on its scree aprons, 2 across rubble, broken rock and bare rock too', words: ['scree only', 'rubble and rock', 'stony slopes'] },
  bigShare: { def: 1, min: 0, max: 2, step: 0.05, label: 'Big rocks', plain: 'How many blocks and boulders against the small stones: 0 leaves only stones and pebbles', words: ['more boulders', 'no boulders', 'few big rocks'] },
};
export const SCREE_CARPET = { name: 'Scree rocks carpet', words: ['scree rocks', 'scree', 'loose rocks', 'rocks on scree', 'scattered blocks', 'rubble and boulders', 'stony ground', 'rock fall'],
  about: 'Real rocks lying where the land shows scree, rubble and broken rock (read from the land shader\u2019s own masks), pebbles and stones many, blocks and boulders few, partly buried, with a few lone blocks across the plain ground.' };
const r3 = (v) => +v.toFixed(3);

/** the preset's layers from the knobs: one placed layer a band, the big first (role ground, 'r:' recipe members as the All rocks carpet), each with its landMask spec. density moves the kept share (thin), never the
 *  planner's density (that would move the spacing); size scales the ranges; bigShare thins the blocks and boulders */
export function screeRockLayers(k = {}) {
  const K = { density: k.density ?? 1, size: k.size ?? 1, scatter: k.scatter ?? 1, reach: k.reach ?? 1, bigShare: k.bigShare ?? 1 }, layers = [];
  for (const [tier, T] of Object.entries(SCREE_TIERS)) {
    const big = tier === 'block' || tier === 'boulder', tot = MEMBERS[tier].reduce((a, m) => a + m.w, 0);
    layers.push({ role: 'ground', band: tier, whole: true, density: 1, max: 200000, clumping: T.clump,   /* whole: the tile planner plants each tier as one layer, never split by height (carpet-layers.js bandLayers) */
      members: MEMBERS[tier].map((m) => ({ id: m.id, name: m.id.replace(/^r:preset-(gap-rock|component)-/, '').replace(/-/g, ' '), ratio: r3(m.w / tot), size: m.h, crown: r3(T.space / 2.2), sizeRange: [r3(m.range[0] * K.size), r3(m.range[1] * K.size)] })),
      landMask: { kind: 'scree', tier, thin: r3(T.thin * K.density * (big ? K.bigShare : 1)), sprinkle: r3(T.sprinkle * K.scatter), reach: r3(K.reach) } });
  }
  return layers;
}

/* ---------------------------------------------------------------------------------------------------- the land read at a rock */
/** the land's masks sampled on a 1 m grid (the masks' finest feature is the 6.5 m noise): per cell [scree, rubble, broken, rock, snow, slope degrees]; built lazily, held for one finish */
export function createScreeField(heightAt, o = {}) {
  const K = o.klein ?? LAND_TWIN.klein, M = createLandMasks({ heightAt, klein: K, e: o.e ?? 1 }), cells = new Map(), W = {}, step = o.cell ?? 1;
  return {
    masks: M, key: M.key,
    at(x, z) {
      const ix = Math.floor(x / step), iz = Math.floor(z / step), k = (ix + 65536) * 131072 + (iz + 65536); let c = cells.get(k);
      if (!c) { const cx = (ix + 0.5) * step, cz = (iz + 0.5) * step; M.weightsInto(cx, cz, W); c = [W.scree, W.rubble, W.broken, W.rock, W.snow, M.slope(cx, cz).deg]; if (cells.size > 60000) cells.clear(); cells.set(k, c); }
      return c;
    },
  };
}
/** the land's rock colour at a cell (Lab) from the picked sets' means: the loose layers' means weighted by their shares; null when the page has not read the sets */
function landTone(c, means) {
  if (!means) return null; const w = [c[0], c[1], c[2], c[3]], names = ['scree', 'rubble', 'broken', 'rock'], s = w[0] + w[1] + w[2] + w[3];
  const rgb = [0, 0, 0]; for (let i = 0; i < 4; i++) { const m = means[names[i]] ?? means.rock; if (!m) continue; const q = s > 1e-4 ? w[i] / s : (i === 3 ? 1 : 0); rgb[0] += m[0] * q; rgb[1] += m[1] * q; rgb[2] += m[2] * q; }
  return rgb[0] + rgb[1] + rgb[2] > 0 ? labOf(rgb) : null;
}
const dE = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** the member for a rock: the planner's pick, or a sibling of its band nearer the land's rock colour (a preference, exp(-dE / 18) x the member's share), by u2 (a hash of the place); the planner's pick when the
 *  page has not read the land's sets */
export function toneMember(tier, species, tone, u2) {
  const L = MEMBERS[tier]; if (!L || L.length < 2 || !tone) return species;
  const wt = L.map((m) => m.w * (m.lab ? Math.exp(-dE(m.lab, tone) / 18) : 1)), tot = wt.reduce((a, b) => a + b, 0); let acc = 0;
  for (let i = 0; i < L.length; i++) { acc += wt[i] / tot; if (u2 < acc) return L[i].id; } return L[L.length - 1].id;
}
/**
 * THE DECISION for one rock, the one function the finish step and planLayers both call. spec: the layer's landMask; field: createScreeField(heightAt); x, z, g (the ground's height), species (its member),
 * u and u2 two hashes of the place in 0..1 -> null (no rock stands here) or { sink (m below the ground), species (maybe a sibling by tone), keep (the probability, for the test) }
 */
export function screeRow(spec, field, x, z, g, species, u, u2) {
  const T = SCREE_TIERS[spec.tier]; if (!T) return null;
  const c = field.at(x, z), R = spec.reach ?? 1, gn = T.gain, thin = spec.thin ?? T.thin;
  const loose = cl(thin * (gn[0] * c[0] + R * (gn[1] * c[1] + gn[2] * c[2] + gn[3] * c[3])), 0, 1);
  const keep = cl((spec.sprinkle ?? T.sprinkle) + loose, 0, 1) * (1 - ss(40, 54, c[5])) * (1 - 0.85 * cl(c[4], 0, 1));
  if (!(u < keep)) return null;
  const H = T.hMid, tan = Math.tan(Math.min(c[5], 40) * Math.PI / 180), sink = Math.min(0.6 * H, H * T.sink + 0.5 * H * tan);
  return { sink: +sink.toFixed(3), species: toneMember(spec.tier, species, landTone(c, LAND_TWIN.means), u2), keep };
}

/*
 * the loose layers' mean colours (linear rgb) from the texture-set index and the ids the land picked (landKlein.picked): { rock, broken, rubble, scree }; a layer with no pick takes its
 * first accepted set's, a layer the index lacks is left out (the rock's stands in)
 */
export function looseMeans(index, picked = {}) {
  const out = {}; for (const m of ['rock', 'broken', 'rubble', 'scree']) { const sets = index?.materials?.[m]?.sets ?? [], s = sets.find((q) => q.id === picked[m]) ?? sets.find((q) => q.status === 'accepted') ?? null; if (s?.mean) out[m] = hexLinear(s.mean); }
  return out;
}
