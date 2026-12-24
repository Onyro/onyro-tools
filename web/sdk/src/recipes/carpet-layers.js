// carpet-layers.js: ONE CARPET FOR ANYTHING THAT GROWS, IN LAYERS. A carpet is a MIX of members with ratios over an AREA; carpets stack in LAYERS by height (emergents, canopy, understorey, ground cover), each its own mix, density and area, aware of the layers above: no tree in a rock or a lake, the understorey and the ground cover thinning under a dense canopy. Each member's own SIZE sets its spacing, its clumping and its detail distances, so a poppy and a beech are the same kind of thing at different scales. This file plans the layers (pure JS: positions, the canopy's shade, the densities) and hands each layer to the engine that draws its size: trees and shrubs (members with a botany species: the grove engine and the tree field, real near, impostors far: botany.treeField) -> o.trees(list) ground cover and small plants (grass, flowers, ferns: the carpet engine, carpet.js, through a density field) -> o.ground({ density(x, z), members }) const plan = planLayers({ area, heightAt, layers: [{ role: 'canopy', mix: 'mostly beech with some oak', density: 1 }, { role: 'understorey', mix: [{ species: 'hawthorn', ratio: 1 }] }, { role: 'ground', mix: 'grass with some ferns' }], keepOut: [{ x, z, r }], seed }) plan.trees [{ species, x, y, z, scale, yaw, seed, layer }] the botany tree field's list (every tree-sized layer, canopy first) plan.shade(x, z) 0..1 how much canopy is over a point; plan.groundDensity(x, z) the ground layer's density there (area x (1 - shade x understoreyThin)) plan.layers each layer's own numbers (count, spacing, clump size, detail distances) Areas: { kind: 'disc', cx, cz, r } | { kind: 'ring', cx, cz, r0, r1 } (a ring round a lake) | { kind: 'hill', cx, cz, r, top } (a whole hill: above `top` m of height, eased) | { kind: 'mask', at(x, z) -> 0..1, bounds: { cx, cz, r } } | { kind: 'rect', x0, z0, x1, z1 } (a world tile: forest-stream.js plans endless forests in them round the eye) | { kind: 'endless', r } (round the eye: the plan covers r round the start; the ground carpet's own ring carries on). Recorded per version as recipes.carpets (the planner writes the same shape). THE CANOPY: plan.canopy is the canopy field of every tree-sized layer (each crown's species shade x its layer's `shade`, 0..1.3, the presets set it; understorey crowns at 0.7), published under o.canopyKey ('forest'; o.canopyKey false keeps it private) for the scene's density field; a ground layer's density reads it per class (density.sampler(cls): litter and edge flowers too).
import { canopyField, canopyRule, publishCanopy, SHADE_OF, SHADE_DEFAULT } from './canopy.js';
import { clearingField, CLEARING_KNOB } from './clearings.js';
import { hypot2, shareAt } from './space.js';
import { walkUnderCanopy, WALK_KNOBS } from './walk-canopy.js';
import { storeyTree, STOREY_KNOBS, STOREY_PRESETS, storeyLayers, JUNGLE_MIX } from './carpet-storeys.js';   /* crown lift and the trunk zone per layer */
import { jungleCarpetPresets } from './jungle-carpets.js';   /* the six jungle stands as carpets, with two variations each */
export { STOREY_KNOBS, STOREY_PRESETS, storeyLayers, JUNGLE_MIX };
import { carpetScale, fineness } from './carpet-scale.js';
import { mulberry32, noise2e as noise2eS } from '../attrs/noise.js';
import { varyOf, variedArea } from './vary.js';
import { natOf, natPad, naturalArea, shareAreas, tierOf } from './natural-edge.js';   /* the natural edge, read by every caller of areaOf */
import { createScreeField, screeRow, SCREE_TIERS, naturalH } from './scree-rocks.js';   /* rocks that follow the land's loose stone */
import { upOf, normalOf, tiltQuat, heightRangeOf } from './member-knobs.js';   /* members lean with the surface (tiltTrees) */
import { rowsToCols, rowsToColsAsync, colsToRows, colsToRowsAsync } from '../lens/bake-cols.js';
import { loadSched, yieldTask } from '../speed/scheduler.js';   /* a plan's trees baked as columns */   /* a layer's Scale and o.scale in the one carpet range, 0.001 to 1 (a saved 1.5 plans as 1) */
import { TREE_FORMS, nowId } from './botany/forms.js'; import { LEAF } from './botany/leaf-real.js'; import { CHERRY_WOOD, CHERRY_SIZE, CHERRY_CROWN } from './botany/cherries.js';
import { aliasLived, rowYaw, livedMix, prevailingDir, LIVED_WIND } from './botany/lived.js';   /* trees with a history in new carpets */
import { withLitter } from './forest-litter.js';   /* every forest carpet's litter layer (data in forest-litter.js) */
import { placeCarpetRows } from './place-carpets.js';   /* England and Greece as layered carpets of real places, new ids appended (data in place-carpets.js) */
export { WALK_KNOBS };
// CLEARINGS AND SINGLE TREES: o.clearings [{ kind: disc | lake | fall | stroke,... }] and o.clearing (the ring, m) clear every layer inside and thin a ring round each (a glade, never a hole); water rings bring alder and willow into the canopy and willow and hazel shrubs into the bank's gap; the ground layers clear too (a stroke's ground false keeps them). o.overrides [{ tag, species, at: [x, z], remove | to: [x, z] }] reach one tree: the planned tree of that forest and species nearest `at` (within 2.5 m) goes or moves. o.keepOut (discs) still works.

/** each member's size (m): a botany species by its default height, else the member's own `size` */
export const SIZE_OF = { beech: 22, oak: 18, ash: 20, birch: 16, spruce: 28, 'scots-pine': 18, 'stone-pine': 15, 'aleppo-pine': 12, cypress: 17, willow: 16, maple: 16, cherry: 12, linden: 18, hawthorn: 6, hazel: 5, box: 1.5, lentisk: 3, 'tree-fern': 4, 'jungle-fern': 1.2, olive: 7, plane: 22, alder: 16, poppy: 0.6, daisy: 0.4, grass: 0.3, fern: 0.8 };
/* spruce 16 -> 28, willow 12 -> 16, birch 12 -> 16, maple 14 -> 16 (mature 30 to 45 and 15 to 25 m) */
/*
 * GRASS HEIGHT: a ground layer's sward rows stand at
 * one of three heights (the carpet engine's row height, carpet.js o.height; the sward makes three blade heights of it, x0.85, x1.35 and x2.1). A layer's grassHeight wins, else the carpet's params.grassHeight,
 * else Meadow: a carpet saved before has no value and keeps its look. A new carpet is made with Lawn (newCarpetParams). Meadow is the engine's own 0.3, so its rows, keys and bakes are as before.
 */
export const GRASS_HEIGHTS = { lawn: { label: 'Lawn', row: 0.1, words: ['lawn', 'mown grass', 'short grass', 'cut grass', 'garden lawn'] }, meadow: { label: 'Meadow', row: 0.3, words: ['meadow', 'pasture', 'grassland'] }, tall: { label: 'Tall', row: 0.6, words: ['tall grass', 'long grass', 'overgrown grass', 'hay'] } };
export const GRASS_HEIGHT_KNOB = { def: 'meadow', made: 'lawn', options: Object.keys(GRASS_HEIGHTS), label: 'Grass height', plain: 'How tall the grass of this layer stands: a mown lawn, a meadow or tall grass' };
/** a ground layer's grass height: its own, else the carpet's (P.grassHeight), else Meadow */
export const grassHeightOf = (L, P) => { const v = L?.grassHeight ?? P?.grassHeight; return GRASS_HEIGHTS[v] ? v : GRASS_HEIGHT_KNOB.def; };
/** the carpet row height (m) a grass height asks for, or null for Meadow (the engine's own tier height) */
export const grassRowHeight = (v) => (v && v !== 'meadow' && GRASS_HEIGHTS[v] ? GRASS_HEIGHTS[v].row : null);
/*
 * A SHARED GROUND CARPET'S IDENTITY IS ITS KEY.
 * Its seed (where each blade stands) and its members' name suffix were `5 + the number of ground carpets alive` and `-f<that number>`: the same carpet laid after another carpet, or after one had left, drew different grass,
 * and two live carpets could share a suffix (the second took the first's materials by name). Now both come from a hash of the key (what the carpet is made of), so the same carpet is the same carpet.
 */
export function groundIdent(key) { let h = 2166136261; for (const c of String(key)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return { seed: 5 + (h % 1000), sfx: '-g' + h.toString(36) }; }
/** a NEW carpet's params: Lawn unless they say otherwise (Add, paint and the carpet maker call it when they make one; a loaded carpet never passes here) */
/* and its trees have a history (botany/lived.js: they lean, reach, droop and carry dead wood, all from the one wind of the scene when the carpet is made, saved as windBentDir); history 0 a tidy wood. A carpet saved before has neither and plants its own trees as it did */
export const newCarpetParams = (params) => ({ grassHeight: GRASS_HEIGHT_KNOB.made, ...newWoodParams(params) });
/* the history half alone, for a route that lays a new carpet without the Lawn (a brush stroke's, web/build-add.js placeMany): what the params already say wins */
export function newWoodParams(params) { return { history: 1, windBentDir: prevailingDir(), treeForms: TREE_FORMS /* its plants in their new shape (botany/forms.js) */, ...(params ?? {}) }; }
/* a layer of a carpet with a history (P.history > 0): its trees by their lived ids, and the wind they stand by; every other layer as it is */
export const livedLayer = (L, P) => { const hs = +P?.history > 0, fm = +P?.treeForms >= 2 ? +P.treeForms : 0, on = LEAF.any; if (!(hs || fm || on) || !L) return L; const mix = mixOf(L), to = livedMix(mix, +P.windBent >= 0.25, { forms: fm, lived: hs, ...(on ? { now: (id) => nowId(id, P, LEAF.has) } : null) /* the accepted new trees, in a carpet saved before too */ }); if (!hs) return to.every((m, i) => m === mix[i]) ? L : { ...L, mix: to };   /* windBent: the wood's exposure, calm unless its card says Wind-swept */ if (to.every((m, i) => m === mix[i])) return L; const w = +P.windBentDir; return { ...L, mix: to, windBentDir: P.windBentDir != null && Number.isFinite(w) ? w : LIVED_WIND /* never the live wind: a plan read again would turn the wood */ }; };
/** a carpet whose history has no saved direction (its History set by a tool) takes the scene's wind ONCE, on its own record: the caller saves it with the carpet */
export function fixWoodDir(rec) { const p = rec?.params; if (p && +p.history > 0 && !(p.windBentDir != null && Number.isFinite(+p.windBentDir))) { const d = prevailingDir(); if (Object.isFrozen(p)) rec.params = { ...p, windBentDir: d }; else p.windBentDir = d; } return rec; }
/* the botany species the word parser does not know (kept out of SIZE_OF so a phrase like "with a hedge" is not read as a mix) still have their own height: without it a strangler fig planned as size 1, a ground shrub, not a tree */
export const SIZE_EXTRA = { serviceberry: 6, hedge: 2.6, oleander: 2.8, 'prickly-pear': 1.8, 'date-palm': 10, 'fan-palm': 11, lemon: 4.2, 'bitter-orange': 5.2, loquat: 6.5, eucalyptus: 20, jacaranda: 9.5, 'field-tree': 15, kapok: 18, dipterocarp: 18, 'rainforest-hardwood': 18, cecropia: 11, 'strangler-fig': 18, 'coconut-palm': 10, 'oil-palm': 10, 'understory-fan-palm': 11, 'stilt-palm': 10, rattan: 10, banana: 10, heliconia: 10, monstera: 10, 'elephant-ear': 10, bamboo: 2.6, 'plank-buttress-roots': 16, 'rotting-log': 4, 'climbing-philodendron': 9, calathea: 0.9, 'torch-ginger': 4, pandanus: 7, cacao: 6, spikemoss: 0.4, 'pitcher-plant': 0.6, 'termite-mound': 3, anthurium: 0.9, 'forest-begonia': 0.5, 'spiral-ginger': 2.2, cycad: 2.6, rafflesia: 0.3, 'veiled-stinkhorn': 0.22, 'spiny-palm': 5, dieffenbachia: 1.3, caladium: 0.45, 'seedling-bank': 1, piper: 2.2, psychotria: 1.8, 'sword-fern': 0.9, 'slime-mold': 0.08, durian: 34, mango: 20, samauma: 30, tonka: 36, liana: 14, 'jade-vine': 7, passionflower: 5, hoya: 3, 'staghorn-fern': 0.9, 'basket-fern': 0.8, rhipsalis: 1.2, 'air-plant': 0.3, 'epiphyte-limb-kit': 3, 'root-curtain': 10, 'acai-palm': 13, 'buriti-palm': 24, 'inaja-palm': 16, 'twig-litter': 1, 'bark-litter': 1, 'fallen-wood': 1, 'leaf-litter-broad': 1, 'leaf-litter-oak': 1, 'leaf-litter-maple': 1, 'leaf-litter-palm': 1, 'leaf-litter-tropical': 1, 'leaf-litter-forest': 1 };   /* the under-canopy members' own sizes */
Object.assign(SIZE_EXTRA, { 'sweet-chestnut': 24, holly: 9, yew: 14, 'strawberry-tree': 7, 'greek-fir': 24, gorse: 1.8, myrtle: 3, 'kermes-oak': 2.5, blackthorn: 3.5, elder: 6, 'dog-rose': 2.5, blackberry: 1.4, honeysuckle: 2.2, cistus: 1, 'greek-sage': 0.8, 'spiny-burnet': 0.5 });   /* the English and Greek countryside's trees and shrubs (botany/countryside.js heights), so a carpet layer, the Layers sliders and the cells plant them at their size, not the stand-in 1 */
for (const [id, v] of [['thyme-f2', 0.32], ['orchid-f2', 0.35]]) Object.defineProperty(SIZE_EXTRA, id, { value: v, enumerable: false, configurable: true, writable: true });   /* two redrawn plants whose first form has no size here (a saved carpet plants it as it did); not listed. The rest take their first form's size (lived.js aliasLived) */
/** how wide a crown is for its height (conifers are narrow) */
const CROWN = { 'greek-fir': 0.24, serviceberry: 0.45, spruce: 0.22, 'scots-pine': 0.28, cypress: 0.14, 'stone-pine': 0.45, 'aleppo-pine': 0.35 };
Object.assign(SIZE_EXTRA, CHERRY_SIZE); Object.assign(CROWN, CHERRY_CROWN);   /* the Japanese cherries (botany/cherries.js) */
aliasLived(SIZE_OF); aliasLived(SIZE_EXTRA); aliasLived(CROWN);   /* a lived oak is the oak's size (not listed: no word or menu meets it) */
/* the layers, top down: what each stands for, how much the layer above thins it, and how close a layer packs its trunks */
export const LAYER_ROLES = { emergent: { rank: 0, thin: 0 }, canopy: { rank: 1, thin: 0.15, pack: +(globalThis.__lensPack ?? 0.72) }, understorey: { rank: 2, thin: 0.75 }, ground: { rank: 3, thin: 0.55 } };

/** size -> the member's numbers: spacing (m between neighbours at density 1), clump size (m), detail distances (m: real geometry to `near`, cards to `mid`, impostors or ground colour beyond) */
/*
 * a member sized by HEIGHT ({ sizeBy: 'height', height: [lo, hi] } m, member-knobs.js) keeps its range on its rule (hr) and the mean scale it plants at (hs = mean height / own
 * size), so its spacing and dart count follow its real size; each one's scale is then height / own size, seeded by where it stands, and the layer's Scale, Scale variation and Tree height do not touch it. {} for a member sized by Scale (every carpet saved before).
 */
const heightRule = (m, size) => { const hr = heightRangeOf(m); return hr && size > 0 ? { hr, hs: (hr[0] + hr[1]) / 2 / size } : {}; };
const heightPass = (m) => (m.sizeBy === 'height' && m.height ? { sizeBy: 'height', height: m.height } : {});
/*
 * a 0.47-0.72 m disc anemone whose own size is 9.61 m was dart-thrown first, as the largest, and packed the stroke at 3 a m2, so the 4-8 m fluted
 * anemones and the frilled columns found no room: 1 and 2 planted in a 40 m stroke): a member's EFFECTIVE size, the height it is planted at (the middle of its height range when sized by height, else its own
 * size), orders the fair passes and sets their classes. The big/small split stays by its own size (a mesh row or a ground member: moving it turned the valley's monstera and elephant ears into ground
 * cover, carpet-cells-test 1); its own size still turns a height into a scale
 */
export const effSize = (r) => (r.hs > 0 ? r.size * r.hs : r.size);
export function sizeRules(size, crownK = 0.35) {
  const crownR = Math.max(0.05, size * crownK);
  return { size, crownR, spacing: crownR * 1.9, clump: crownR * 7, near: Math.max(6, size * 4.5), mid: Math.max(20, size * 16), far: Math.max(60, size * 60) };
}

export function mixFromWords(text, known = Object.keys(SIZE_OF)) {
  const t = String(text ?? '').toLowerCase(), found = [];
  for (const id of known) { const re = new RegExp(`(\\b(mostly|mainly|largely|some|a few|few|a little|scattered|occasional|mixed|and|with)\\s+)?\\b${(id.endsWith('y') ? id.slice(0, -1) + '(y|ies)' : id + '(e?s)?').replace('-', '[ -]')}\\b`); const m = t.match(re); if (m) found.push({ id, at: m.index, word: m[2] ?? '' }); }
  if (!found.length) return [];
  found.sort((a, b) => a.at - b.at);
  const W = { mostly: 3, mainly: 3, largely: 3, some: 1, 'a few': 0.5, few: 0.5, 'a little': 0.4, scattered: 0.4, occasional: 0.3 };
  const w = found.map((f, i) => (W[f.word] ?? (i === 0 && found.length > 1 && /mostly|mainly/.test(t) ? 3 : 1)));
  const s = w.reduce((a, x) => a + x, 0); return found.map((f, i) => ({ id: f.id, ratio: +(w[i] / s).toFixed(3) }));
}

const mulberry = (a) => mulberry32(a);
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/* a planned scale kept to 3 decimals as before, or 3 significant digits under 0.1 */
const sc3 = (v) => (Math.abs(v) >= 0.1 ? +v.toFixed(3) : +v.toPrecision(3));
const hash2 = (x, z, s) => { const h = Math.sin(x * 127.1 + z * 311.7 + s * 74.7) * 43758.5453; return h - Math.floor(h); };
/** smooth value noise 0..1 at a scale (m) */
const vnoise = (x, z, sc, s) => noise2eS(x / sc, z / sc, hash2, s);

const MASK_MAPS = new WeakMap();
/*
 * 3,462 painted carpets took the page to 2.9 GB in 15 s and froze it; 800 KB an element, the mask's 11,000 cells kept as a Map AND
 * as two number arrays, then cloned whole to the tiles worker). A painted mask as a GRID: one Uint16 per cell of its box, the value in thousandths (every brush value is a thousandth, build-brush-tip.js
 * prof and capsule, 0 is no cell), so the answers are the same to the bit; 29 KB for a 30 m dab, copied to a worker as one block. maskGrid(cells, bounds, cell, ox, oz) from the brush's Map (keys
 * (i + 32768) * 65536 + (j + 32768), build-scatter-core.js ckey); gridAt(D) its test in world metres
 */
export function maskGrid(cells, B, cell, ox = 0, oz = 0) {
  const i0 = Math.round(B.x0 / cell), j0 = Math.round(B.z0 / cell), nx = Math.max(0, Math.round((B.x1 - B.x0) / cell)), nz = Math.max(0, Math.round((B.z1 - B.z0) / cell)), g = new Uint16Array(nx * nz);
  for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) { const v = cells.get((i0 + a + 32768) * 65536 + (j0 + b + 32768)); if (v > 0) g[a * nz + b] = Math.min(65535, Math.round(v * 1000)); }
  return { g, nx, nz, i0, j0, cell, x0: B.x0, x1: B.x1, z0: B.z0, z1: B.z1, ox, oz };
}
/*
 * a grid HELD BY REFERENCE (D.ref, D.store: the tiles worker's mask store): the grid is read from the store at each test inside the box, so it may arrive
 * after the planner was made; a test inside the box with no grid there throws a MaskNeed (never a silent 0: the worker drops its memo and asks the page for that grid, carpet-tiles.js handleTileMsg)
 */
export class MaskNeed extends Error { constructor(ref) { super('mask-need:' + ref); this.maskNeed = ref; } }
export function gridAt(D) { if (!D.g && D.ref != null) { const { ref, store, x0, x1, z0, z1, ox, oz } = D; let at = null; return (x, z) => { const lx = x - ox, lz = z - oz; if (lx < x0 || lx >= x1 || lz < z0 || lz >= z1) return 0; if (!at) { const g = store?.get(ref); if (!g) { if (store?.missing) { store.missing.add(ref); return 0; } throw new MaskNeed(ref); } at = gridAt({ ...D, g, ref: null }); } return at(x, z); }; }   /* store.missing: the worker collects every grid a tile lacks in one pass (its answer then thrown away, its memo dropped) */
  const { g, nx, nz, i0, j0, cell, x0, x1, z0, z1, ox, oz } = D; return (x, z) => { const lx = x - ox, lz = z - oz; if (lx < x0 || lx >= x1 || lz < z0 || lz >= z1) return 0; const a = Math.floor(lx / cell) - i0, b = Math.floor(lz / cell) - j0; if (a < 0 || a >= nx || b < 0 || b >= nz) return 0; const q = g[a * nz + b]; return q ? q / 1000 : 0; }; }
/*
 * gridAny(D) -> (x0, z0, x1, z1) => may any point of the box read above 0
 * (a summed table of the grid's non-zero cells, made once; true when the grid is not here yet, so the test that throws for it still runs)
 */
export function gridAny(D) {
  let S = null, nx = 0, nz = 0, g = null;
  return (bx0, bz0, bx1, bz1) => {
    if (!S) { g = D.g ?? D.store?.get?.(D.ref) ?? null; if (!g) return true; nx = D.nx; nz = D.nz; const S1 = new Uint32Array((nx + 1) * (nz + 1));
      for (let a = 0; a < nx; a++) { let row = 0; for (let b = 0; b < nz; b++) { row += g[a * nz + b] ? 1 : 0; S1[(a + 1) * (nz + 1) + b + 1] = S1[a * (nz + 1) + b + 1] + row; } } S = S1; }   /* kept only once whole (a throw mid-fill left a half table for good: forget() never reaches it) */
    const lx0 = Math.max(bx0 - D.ox, D.x0), lx1 = Math.min(bx1 - D.ox, D.x1), lz0 = Math.max(bz0 - D.oz, D.z0), lz1 = Math.min(bz1 - D.oz, D.z1); if (lx0 > lx1 || lz0 > lz1) return false;
    const a0 = Math.max(0, Math.floor(lx0 / D.cell) - D.i0), a1 = Math.min(nx - 1, Math.floor(lx1 / D.cell) - D.i0), b0 = Math.max(0, Math.floor(lz0 / D.cell) - D.j0), b1 = Math.min(nz - 1, Math.floor(lz1 / D.cell) - D.j0); if (a0 > a1 || b0 > b1) return false;
    const W = nz + 1; return S[(a1 + 1) * W + b1 + 1] - S[a0 * W + b1 + 1] - S[(a1 + 1) * W + b0] + S[a0 * W + b0] > 0;
  };
}
/** an area -> { at(x, z) 0..1, bounds { cx, cz, r }, any?(x0, z0, x1, z1) } */
export function areaOf(A, heightAt = () => 0) { const a = edgedArea(A, heightAt), v = varyOf(A); return v ? variedArea(a, v) : a; }   /* the Vary brush's strokes over it (vary.js) */
function edgedArea(A, heightAt) {
  const n = natOf(A), a = rawAreaOf(A, heightAt); if (!n) return a; const p = natPad(n), B = a.bounds;
  return A.kind === 'mask' ? naturalArea(a, n, { cx: B.cx, cz: B.cz, r: Math.max(1, B.r - p) }, B) : A.kind === 'disc' ? naturalArea(a, n, B, { cx: B.cx, cz: B.cz, r: B.r + p }) : a;   /* a mask's maker padded its bounds (natPad: the masks travel, the tiles and the far maps are asked by them); a disc's are padded here and in boxOfArea */
}
/** a scene's layers -> what each carpet keeps where another kind holds the same place in the same tier (natural-edge.js shareAreas, tierOf: kept by tier, so a carpet's grass finds its share whichever band asks): f(L, rank) -> L's area with its share. Made once a list of layers */
const SHARED = new WeakMap();
function sharedArea(o, heightAt) {
  const list = o.shareWith ?? o.layers ?? [], raw = (L) => areaOf(L.area ?? o.area, heightAt); if (!list.some((L) => natOf(L.area ?? o.area))) return raw;
  let M = SHARED.get(list); if (!M) { M = new Map(); const rows = []; for (const L of list) { const A = raw(L); if (A.nat) for (const B of bandLayers([L], o.placed)) rows.push({ tag: L.tag, rank: LAYER_ROLES[B.role ?? 'canopy']?.rank ?? 9, A }); } shareAreas(rows).forEach((A, i) => { const k = tierOf(rows[i].rank) + '|' + (rows[i].tag ?? ''); if (!M.has(k)) M.set(k, A); }); SHARED.set(list, M); }
  return (L, rank) => { const A = raw(L); return A.nat ? M.get(tierOf(rank) + '|' + (L.tag ?? '')) ?? A : A; };
}
function rawAreaOf(A, heightAt = () => 0) {
  if (!A) return { at: () => 1, bounds: { cx: 0, cz: 0, r: 120 } };
  /* a disc's share [{ cx, cz, r }] are the carpets it overlaps; their member shares blend across the overlap (space.js shareAt), so two woods of one type read as one, never doubled */
  if (A.kind === 'disc') { const base = (x, z) => 1 - smooth(A.r * 0.85, A.r, hypot2(x - A.cx, z - A.cz)); return { at: A.share?.length ? (x, z) => base(x, z) * shareAt(A, A.share, x, z) : base, bounds: { cx: A.cx, cz: A.cz, r: A.r } }; }
  if (A.kind === 'ring') return { at: (x, z) => { const d = Math.hypot(x - A.cx, z - A.cz), e = (A.r1 - A.r0) * 0.15; return smooth(A.r0, A.r0 + e, d) * (1 - smooth(A.r1 - e, A.r1, d)); }, bounds: { cx: A.cx, cz: A.cz, r: A.r1 } };
  if (A.kind === 'hill') return { at: (x, z) => (1 - smooth(A.r * 0.85, A.r, Math.hypot(x - A.cx, z - A.cz))) * smooth((A.top ?? 0) - 2, (A.top ?? 0) + 2, heightAt(x, z)), bounds: { cx: A.cx, cz: A.cz, r: A.r } };
  if (A.kind === 'endless') return { at: () => 1, bounds: { cx: A.cx ?? 0, cz: A.cz ?? 0, r: A.r ?? 160 } };
  /* a square tile of the world; its trees' heights spread by a world noise, not by the tile's middle (no pattern of tiles) */
  if (A.kind === 'rect') { const cx = (A.x0 + A.x1) / 2, cz = (A.z0 + A.z1) / 2; return { at: (x, z) => (x >= A.x0 && x < A.x1 && z >= A.z0 && z < A.z1 ? 1 : 0), core: (x, z) => vnoise(x, z, 140, 5), bounds: { cx, cz, r: Math.hypot(A.x1 - A.x0, A.z1 - A.z0) / 2 } }; }
  /*
 * the union of strokes of one definition. at is the strokes' sum (strokes stacked over a place throw their darts together, as today's separate
 * layers do: same rules, so one layer with the summed darts is today's process), at most stack(box) (the strokes reaching a box); pick names the strongest stroke (its carpet keeps the plant);
 * the parts listed on a 32 m grid so a place reads only the strokes over it
 */
  if (A.kind === 'union') { const P = A.parts.map((q) => areaOf(q, heightAt)), G = 32, cells = new Map(); let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    P.forEach((q, k) => { const B = q.bounds; x0 = Math.min(x0, B.cx - B.r); x1 = Math.max(x1, B.cx + B.r); z0 = Math.min(z0, B.cz - B.r); z1 = Math.max(z1, B.cz + B.r);
      for (let a = Math.floor((B.cx - B.r) / G); a <= Math.floor((B.cx + B.r) / G); a++) for (let b = Math.floor((B.cz - B.r) / G); b <= Math.floor((B.cz + B.r) / G); b++) { const key = a * 65536 + b; let L = cells.get(key); if (!L) cells.set(key, (L = [])); L.push(k); } });
    const pick = (x, z) => { const L = cells.get(Math.floor(x / G) * 65536 + Math.floor(z / G)); let best = -1, v = 0; if (L) for (const k of L) { const B = P[k].bounds, dx = x - B.cx, dz = z - B.cz; if (dx * dx + dz * dz > B.r * B.r) continue; const w = P[k].at(x, z); if (w > v) { v = w; best = k; } } return best; };
    const at = (x, z) => { const L = cells.get(Math.floor(x / G) * 65536 + Math.floor(z / G)); let v = 0; if (L) for (const k of L) { const B = P[k].bounds, dx = x - B.cx, dz = z - B.cz; if (dx * dx + dz * dz <= B.r * B.r) v += P[k].at(x, z); } return v; };
    const reach = (k, ax0, az0, ax1, az1) => { const q = P[k], B = q.bounds, dx = Math.max(ax0 - B.cx, 0, B.cx - ax1), dz = Math.max(az0 - B.cz, 0, B.cz - az1); return dx * dx + dz * dz <= B.r * B.r && (!q.any || q.any(ax0, az0, ax1, az1)); };
    const stack = (ax0, az0, ax1, az1) => { const seen = new Set(); for (let a = Math.floor(ax0 / G); a <= Math.floor(ax1 / G); a++) for (let b = Math.floor(az0 / G); b <= Math.floor(az1 / G); b++) { const L = cells.get(a * 65536 + b); if (L) for (const k of L) if (!seen.has(k) && reach(k, ax0, az0, ax1, az1)) seen.add(k); } return seen.size; };
    const any = (ax0, az0, ax1, az1) => { for (let a = Math.floor(ax0 / G); a <= Math.floor(ax1 / G); a++) for (let b = Math.floor(az0 / G); b <= Math.floor(az1 / G); b++) { const L = cells.get(a * 65536 + b); if (L) for (const k of L) if (reach(k, ax0, az0, ax1, az1)) return true; } return false; };
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; return { at, any, pick, stack, parts: P, bounds: { cx, cz, r: Math.hypot(x1 - x0, z1 - z0) / 2 } }; }
  if (A.kind === 'mask') { if (typeof A.at === 'function') return { at: A.at, bounds: A.bounds }; const D = A.data; if (!D) return { at: () => 0, bounds: A.bounds }; if (D.g || D.ref != null) return { at: gridAt(D), any: gridAny(D), bounds: A.bounds, ...(D.nat ? { ready: () => !!(D.g ?? D.store?.get?.(D.ref)) } : {}) };
    /* a painted mask as plain data (cellsMask below), so a wood painted with the brush plans in the worker; the same answers as the brush tip's maskTest (build-brush-tip.js) */
    /* the cells' Map once per mask data (every forest plan asked again for every ground layer: 5 to 7 MB a plan kept, and a new Map per add) */
    let M = MASK_MAPS.get(D); if (!M) { M = new Map(); for (let q = 0; q < D.k.length; q++) M.set(D.k[q], D.v[q]); MASK_MAPS.set(D, M); } return { at: (x, z) => { const lx = x - D.ox, lz = z - D.oz; if (lx < D.x0 || lx >= D.x1 || lz < D.z0 || lz >= D.z1) return 0; return M.get((Math.floor(lx / D.cell) + 32768) * 65536 + (Math.floor(lz / D.cell) + 32768)) ?? 0; }, bounds: A.bounds }; }
  return { at: () => 1, bounds: { cx: 0, cz: 0, r: 120 } };
}

/*
 * THE FOREST'S TREE KNOBS: a forest add's params, read per layer by planLayers.
 * height is a multiplier on each species' own height (the canopy and emergents; the understorey by its square root); trunk is the share of the trunk bare of branches (unset: the species' own)
 */
export const TREE_KNOBS = {
  height: { def: 1, min: 0.5, max: 1.8, step: 0.05, label: 'Tree height', plain: 'How tall the trees grow: 1 is each species\u2019 own height', words: ['tall trees', 'short trees', 'old wood', 'young wood'] },
  heightVar: { def: 0.18, min: 0, max: 0.4, step: 0.01, label: 'Variation', plain: 'How much the trees\u2019 heights differ: taller in the middle of the wood, a little at random', words: ['even height', 'uneven canopy'] },
  trunk: { def: 0.3, min: 0, max: 0.7, step: 0.02, label: 'Clear trunk', plain: 'How high the first branches start, as a share of the tree\u2019s height (unset: each species\u2019 own)', words: ['high crowns', 'low branches', 'bare trunks'] },
  trunkVar: { def: 0.22, min: 0, max: 0.5, step: 0.01, label: 'Variation', plain: 'How much the trunks differ: taller trees carry their crowns higher', words: ['even trunks', 'varied trunks'] },
};
/*
 * THE SITE RULE: o.site = { treeLine (world m: no tree above it), band (m under it where the trees thin and
 * shrink), maxSlope (degrees: none steeper), slopeBand (degrees under it where they thin) }, plain data. Applied on the main thread (the land's heights live there): planLayers' own result and
 * hydratePlan both drop and shrink the trees (and their crowns' shade) the same way, by a hash of the place, so a tile plans the same each time.
 */
export const SITE_KNOBS = {
  treeLine: { def: 0.78, min: 0.3, max: 1.05, step: 0.01, label: 'Tree line', plain: 'How high up the land the trees reach, as a share of its height (above 1: to the peaks)', words: ['tree line', 'timber line', 'bare peaks'] },
  maxSlope: { def: 42, min: 15, max: 70, step: 1, unit: '\u00b0', label: 'Steepest ground', plain: 'No trees on ground steeper than this', words: ['cliffs', 'steep slopes', 'bare cliffs'] },
};
export function siteOf(o, heightAt) {
  const S = o.site; if (!S || (!(S.treeLine < Infinity) && !(S.maxSlope < 90))) return null;
  const line = S.treeLine ?? Infinity, band = Math.max(1, S.band ?? 60), maxS = S.maxSlope ?? 90, sBand = S.slopeBand ?? 8, e = 2;
  return (x, z, y) => {
    let keep = 1, size = 1;
    if (line < Infinity) { const u = smooth(line - band, line, y); keep *= 1 - u; size *= 1 - 0.55 * u; }
    if (maxS < 90) { const gx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e), gz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e), deg = Math.atan(Math.hypot(gx, gz)) * 57.3; keep *= 1 - smooth(maxS - sBand, maxS, deg); }
    return { keep, size };
  };
}
function applySite(o, heightAt, trees, crowns) {
  const F = siteOf(o, heightAt); if (!F) return trees;
  /* a hang follows its host, kept while a kept tree stands under it (within 1.2 m, its trunk offset), never tested by the site on its own. Its host comes before it */
  const HG = trees.some((t) => t.hangs) ? new Map() : null, hk = (i, j) => i * 73856093 ^ j * 19349663;
  const onHost = (h) => { const i0 = Math.floor(h.x) - 2, j0 = Math.floor(h.z) - 2; for (let i = i0; i <= i0 + 4; i++) for (let j = j0; j <= j0 + 4; j++) for (const t of HG.get(hk(i, j)) ?? []) if (Math.abs(t.x - h.x) <= 1.2 && Math.abs(t.z - h.z) <= 1.2) return true; return false; };
  const out = []; for (const t of trees) { if (t.layer === 'ground') { out.push(t); continue; } if (t.hangs && HG) { if (onHost(t)) out.push(t); else t.gone = true; continue; }
    const q = F(t.x, t.z, t.y ?? heightAt(t.x, t.z)); if (hash2(t.x, t.z, 29) >= q.keep) { t.gone = true; continue; } if (q.size < 1) t.scale = sc3(t.scale * q.size); out.push(t);
    if (HG) { const k = hk(Math.floor(t.x), Math.floor(t.z)); (HG.get(k) ?? HG.set(k, []).get(k)).push(t); } }
  for (const c of crowns) { const q = F(c.x, c.z, heightAt(c.x, c.z)); if (hash2(c.x, c.z, 29) >= q.keep) c.r = 0; else c.r *= q.size; }
  return out;
}
/*
 * CLUMPING: how much a member gathers in drifts of its own clump size, 0 even, 1 tight clumps with bare ground between; a member's
 * `clumping` wins over its layer's, unset keeps the old rule (0.65). PLACED MEMBERS: a member id 'r:<preset>' (recipe-members.js: any component, rock or prop) is always placed one by one, whatever its size
 */
export const CLUMP_KNOB = { def: 0.65, min: 0, max: 1, step: 0.01, label: 'Clumping', plain: 'How much this member gathers in clumps: 0 spread evenly, 1 tight clumps with open ground between', words: ['clumps', 'clustered', 'scattered evenly', 'in drifts'] };
const clumpKeep = (k, n) => (k <= 0 ? 1 : (1 - k) + k * Math.pow(n, 1 + Math.max(0, k - 0.65) * 8.5));
/* a botany species under 1.2 m would fall to the grass engine's ground rows, which draw grass, ferns and flowers, never a species: the jungle floor plants are PLACED one by one like a recipe member, whatever their size, so they plan as trees and the grove engine draws them (meshlets) */
const FLOOR_PLACED = new Set(['calathea', 'pitcher-plant', 'spikemoss', 'anthurium', 'forest-begonia', 'caladium', 'sword-fern', 'seedling-bank', 'rafflesia', 'veiled-stinkhorn', 'slime-mold', 'staghorn-fern', 'basket-fern', 'rhipsalis', 'air-plant', 'twig-litter', 'bark-litter', 'fallen-wood', 'leaf-litter-broad', 'leaf-litter-oak', 'leaf-litter-maple', 'leaf-litter-palm', 'leaf-litter-tropical', 'leaf-litter-forest', 'cistus', 'greek-sage', 'spiny-burnet']);   /* the litter patches; the Greek phrygana's low shrubs (rock rose, Greek sage, spiny burnet, 0.5 to 1 m) */
const placedOnly = (id) => typeof id === 'string' && (id.startsWith('r:') || FLOOR_PLACED.has(id));
/*
 * gb-stall-15: A LAYER'S MEMBERS, ONE READER.
 * A layer's mix is a list of members or words; every reader outside the planner takes it through here (the planner resolves words itself)
 */
/*
 * ONE LAYER FORM, MEMBERS. A layer was saved three ways: words (mix:
 * 'mostly beech with some oak'), a mix list (mix: [{ id, ratio, size, crown, sizeBy, height }]) and members (the carpet maker's). Members are the one form now: the presets are written as members, and
 * a saved layer in an old form turns into members when its scene opens. A member made from
 * an old form carries asIs: it plants exactly as it did (its own id, never mapped to a Library plant; its ratio, size, crown and height as saved), so no plant moves. mixOf is the one reader: every
 * planner, the cells, the far shell and the bands read a layer through it, whatever its form
 */
/** a member as the planner's mix entry (idOf: the page's Library mapping of a bare slug, web/build-layers.js normLayers) */
export const memberMix = (m, idOf = null) => { const own = m.asIs === true, id = own || !idOf ? m.id : idOf(m.id), hr = own ? null : heightRangeOf(m);
  return { id, ...(+m.copy > 1 ? { key: m.id + '#' + m.copy } : id !== m.id ? { key: m.id } : own && m.key ? { key: m.key } : {}), ratio: own ? +(m.ratio ?? 1) : Math.max(0.001, +m.ratio || 0), ...(m.clumping != null ? { clumping: +m.clumping } : {}), ...(m.sizeRange ? { sizeRange: m.sizeRange } : {}), ...(m.align != null ? { align: +m.align } : {}), ...(own ? heightPass(m) : hr ? { sizeBy: 'height', height: hr } : {}), ...(own && m.size > 0 ? { size: +m.size } : {}), ...(own && m.crown > 0 ? { crown: +m.crown } : {}) }; };
/*
 * gb-stall-19: A STONE FIELD AS A MEMBER. The stone-field presets (rock-carpet.js
 * ROCK_SKIPPED: hundreds of stones over metres, placing their own instances) cannot be repeated as one member, so a layer that names one plants what the Scree rocks carpet plants for loose stone
 * (scree-rocks.js SCREE_TIERS: its stones and pebbles, the field's share split by their weights, each at its natural height and the tier's size range): the scree has its rocks, the same in every path
 * (the planner, the library, the far shell: all read mixOf)
 */
export const FIELD_AS = Object.fromEntries(['alpine-scree', 'riverbed', 'tuscan-stones', 'shore-stones', 'desert-stones'].map((n) => ['preset-gap-rock-' + n, ['stone', 'pebble']]));
const fieldOf = (e) => FIELD_AS[String(e?.id ?? e?.species ?? '').replace(/^r:/, '')];
export function fieldMix(e) {
  const tiers = fieldOf(e); if (!tiers) return [e]; const list = tiers.flatMap((t) => SCREE_TIERS[t]?.members ?? []), tot = list.reduce((s, m) => s + m[1], 0) || 1, r = +(e.ratio ?? 1) || 0;
  return list.map(([id, w, range]) => ({ ...e, id: 'r:' + id, species: undefined, key: (e.key ?? e.id ?? e.species) + '>' + id, ratio: (r * w) / tot, size: naturalH(id), sizeRange: e.sizeRange ?? range }));
}
/** a layer's mix entries, whatever its form: its planner mix (a list), its words, else its members (a stone field as its stones: fieldMix) */
export const mixOf = (L) => (typeof L?.mix === 'string' ? mixFromWords(L.mix) : Array.isArray(L?.mix) ? (L.mix.some(fieldOf) ? L.mix.flatMap(fieldMix) : L.mix) : Array.isArray(L?.members) ? L.members.filter((m) => m?.id).flatMap((m) => fieldMix(memberMix(m))) : []);
/** an old-form layer as members (asIs: planted as before); a layer with members loses its dead mix (members always won); any other layer is returned as it is */
export function layerMembers(L) {
  if (!L || typeof L !== 'object' || L.mix == null) return L;
  const { mix, ...rest } = L; if (Array.isArray(L.members)) return rest;
  const src = typeof mix === 'string' ? mixFromWords(mix) : Array.isArray(mix) ? mix : [];
  return { ...rest, members: src.filter((m) => m && typeof (m.id ?? m.species) === 'string' && (m.ratio ?? 1) > 0).map((m) => { const { species, ...o } = m; return { ...o, id: m.id ?? species, ratio: m.ratio ?? 1, asIs: true }; }) };
}
/** a scene's carpets in the one form (pure data in, data out; the page runs it as the scene opens: web/build.js, as stand-migrate) -> { pkg, report } */
export function migrateCarpetLayers(pkg) {
  const report = { adds: 0, layers: 0, words: 0, lists: 0 }, items = pkg?.adds?.items; if (!Array.isArray(items)) return { pkg, report };
  let any = false; const out = items.map((r) => { const Ls = r?.recipe === 'carpet-layers' ? r.params?.layers : null; if (!Array.isArray(Ls) || !Ls.some((L) => L && L.mix != null)) return r; any = true; report.adds++;
    return { ...r, params: { ...r.params, layers: Ls.map((L) => { if (!L || L.mix == null) return L; report.layers++; if (typeof L.mix === 'string') report.words++; else report.lists++; return layerMembers(L); }) } }; });
  return any ? { pkg: { ...pkg, adds: { ...pkg.adds, items: out } }, report } : { pkg, report };
}
/** a member the planner lays as a row (a tree, a placed element, a recipe member), not as a ground member of its layer (resolveLayer's big/small split by its own size) */
export const isRowMember = (id, size, placed = null) => placedOnly(id) || (!!placed && placed.includes(id)) || +size >= 1.2;
/*
 * the ground storey has no mid rows, so they had none and reshuffled at the hand-over; and Ony_Anemone's canopy layer of 0.1 m filament cups, 183,547 a 40 m disc,
 * stood above them and left the 5 m discs no room at all). A ROW MEMBER'S BAND IS ITS PLANTED HEIGHT, NOT ITS LAYER'S ROLE: its height range's middle, else its own size (effSize). A ground layer's
 * member over BAND_CEIL.ground plans with the understorey (canopy past BAND_CEIL.understorey); a canopy or emergent layer's member at or under BAND_CEIL.ground plans with the ground (trees in a
 * canopy layer stay canopy; an understorey keeps its small members: it has mid rows, and on Alien Anemones v3 its 0.6 m discs under the ground storey's rule took 61 % of the rows). Each moved group is a part of its layer (part: its role; its own key, its layer's seed turned by the part; ratioTot keeps every member's ratio over the whole layer's,
 * bigShare its rows' share of the layer's darts), so a tall member gets mid rows and far records as any member its size and a small one is decided under them. Small (non-row) members never move.
 * A plan rule, no save format: the tile planner (the one that makes mid rows and far records) takes its layers through here, each part keeping its layer's index; planLayers (the old engine's one
 * plan, whose layer infos the page reads by index) does not
 */
export const BAND_CEIL = { ground: 1.5, understorey: 8 };
export function bandLayers(layers, placed = null) {
  const out = [], BANDS = ['ground', 'understorey', 'canopy', 'emergent'];
  for (const L of layers ?? []) {
    const mix = BANDS.includes(L?.role) && !L.hangs && !L.part && !L.landMask && !L.whole ? mixOf(L) : [];   /* gb-stall-16b (the engine merge, scree-rocks-test 3, 4b): a layer its maker keeps whole (whole: true, scree-rocks.js: boulders to pebbles, each its own tier, thin and order) or that the land's masks plant keeps its band: split by height its boulders and blocks went to an understorey part under another key, which its mask's thin and the tier reads never met */
    if (!mix.length) { out.push(L); continue; }
    const PL = L.placed ?? placed, wt = (m) => +(m.ratio ?? 1) || 0, tot = mix.reduce((a, m) => a + wt(m), 0) || 1, to = new Map(), rows = [];
    for (const m of mix) { const id = m.id ?? m.species, sz0 = L.size?.[id] ?? m.size ?? SIZE_OF[id] ?? SIZE_EXTRA[id], sz = sz0 ?? 1, hr = heightRangeOf(m), h = hr ? (hr[0] + hr[1]) / 2 : +sz;
      let b = L.role; if (typeof id === 'string' && isRowMember(id, sz, PL) && (hr || sz0 != null)) {   /* a member of unknown size (a recipe member before the page measured it: its size 1 is a stand-in) keeps its layer's band */ rows.push(m); b = L.role === 'ground' ? (h > BAND_CEIL.understorey ? 'canopy' : h > BAND_CEIL.ground ? 'understorey' : 'ground') : L.role !== 'understorey' && h <= BAND_CEIL.ground ? 'ground' : L.role; }
      if (!to.has(b)) to.set(b, []); to.get(b).push(m); }
    if (to.size === 1 && to.has(L.role)) { out.push(L); continue; }
    const sum = (ms) => ms.reduce((a, m) => a + wt(m), 0), rowTot = sum(rows) || 1;
    for (const role of [L.role, ...BANDS.filter((r) => r !== L.role)]) { const ms = to.get(role); if (!ms?.length) continue; const share = sum(ms.filter((m) => rows.includes(m))) / rowTot;
      out.push(role === L.role ? { ...L, mix: ms, ratioTot: tot, bigShare: share } : { ...L, role, part: role, plantRole: L.role, mix: ms, ratioTot: tot, bigShare: share, grassHeight: undefined }); }   /* plantRole: a part plants by its whole layer's rules (thinning under shade, packing, height); only its band and order are its own */
  }
  return out;
}
/* darts thrown per member spacing cell */
const TRIES = +(globalThis.__lensTries ?? 30);
/*
 * LEAN TO THE SURFACE: every planned member whose up is over 0 (member-knobs.js upOf: the member
 * record's align, else the layer's up map, L.up { id: 0..1 }, the host's kind defaults: coral/members.js coralPlacing) takes q, the tilt from world up toward the land's normal at its root by up x the
 * slope's angle, after its own random yaw (so it still turns about its own up). Trees and every member with no up stand as before (no q). A tree that already has q (a surface plan) keeps it; 'r:' members
 * lean in their own drawer (recipe-members.js placePose, the Align slider). Returns the trees (changed in place).
 */
export function tiltTrees(o, trees, heightAt) {
  if (!trees?.length) return trees; const ups = new Map();
  for (const L of o.layers ?? []) { const mix = mixOf(L); for (const m of mix) { const id = m.id ?? m.species, u = upOf(m, L.up?.[id] ?? 0); if (u > 0.001) ups.set((L.tag ?? '') + '|' + (L.role ?? 'canopy') + '|' + (m.key ?? id), u); } }
  if (!ups.size) return trees;
  for (const t of trees) { if (t.q || placedOnly(t.species)) continue; const u = ups.get((t.tag ?? '') + '|' + t.layer + '|' + (t.member ?? t.species)); if (!u) continue; const q = tiltQuat(normalOf(heightAt, t.x, t.z, Math.max(0.25, Math.min(2, 0.5 * (t.scale ?? 1)))), u, t.yaw ?? 0); if (q) t.q = q.map((v) => +v.toFixed(5)); }
  return trees;
}
/** plan the layers (see the header) */
/** a plan's member heights (m): a layer's size map, a mix entry's size, o.sizes, the species' own */
export const sizeOfPlan = (o) => (id) => { for (const L of o.layers ?? []) { const v = L.size?.[id] ?? mixOf(L).find((m) => (m.id ?? m.species) === id)?.size; if (v > 0) return +v; } return o.sizes?.[id] ?? SIZE_OF[id] ?? SIZE_EXTRA[id] ?? 1; };
/* WALK UNDER THE CANOPY: o.walk { eye, margin, clearTrunk, paths,... } clears every tree's trunk to head height after the site rule; the rest become shrubs off the paths */
const applyWalk = (o, out, heightAt) => { if (o.walk) out.walk = walkUnderCanopy(out.trees, { walk: o.walk, sizeOf: sizeOfPlan(o), layers: o.layers, heightAt }); };
/*
 * a mix entry may carry `key`, the member's copy in its layer ('grass#2'); the id stays
 * the engine's (sizes, species, kinds), the key rides on its trees (t.member) and its ground members, so each copy keeps its own colours and size. No key: the plan is exactly as before
 */
export function planLayers(o = {}) {
  if (o.surface) return planSurfaceLayers(o);
  const heightAt = o.heightAt ?? (() => 0); let rnd = mulberry(o.seed ?? 7); const keep = o.keepOut ?? [], trees = [], placed = [], crowns = [];
  const layers = [...(o.layers ?? [])].map((L) => ({ ...L, role: L.role ?? 'canopy' })).sort((a, b) => (LAYER_ROLES[a.role]?.rank ?? 9) - (LAYER_ROLES[b.role]?.rank ?? 9));
  const out = { trees, layers: [], placed }, hostSize = {};   /* each planted species' own size, for a layer that hangs on them */
  /*
 * a hangs-on layer hangs on ITS OWN carpet's trees only (the host's tag is the layer's; no tag: the untagged trees). Before, the page's
 * one plan over 330 carpets hung every carpet's epiphytes, vines and curtains on every carpet's canopy. The trees by tag, indexed as they are planted (one pass over the new ones at each hangs layer)
 */
  /* which carpet a layer is: its tag when it carries its place in a carpet (li: the page, web/build-add-make.js forestPlan, tags every layer with its carpet's id); a preset planned alone (its layers tagged by storey: emergent, canopy, epiphytes) is one carpet, every tree a host */
  const carpetOf = (L) => (L.li != null ? L.tag ?? null : undefined);
  const byTag = new Map(); let tagged = 0;
  const hostsOf = (tag) => { for (; tagged < trees.length; tagged++) { const t = trees[tagged], k = t.tag ?? null; (byTag.get(k) ?? byTag.set(k, []).get(k)).push(t); } return byTag.get(tag ?? null) ?? []; };
  const CLF = clearingField([...(o.clearings ?? []), ...keep.map((k) => ({ kind: 'disc', x: k.x, z: k.z, r: k.r, margin: 0 }))], o.clearing ?? CLEARING_KNOB.def); out.clearings = CLF;
  const WET = { 1: [['alder', 0.6], ['willow', 0.4]], 2: [['willow', 0.55], ['hazel', 0.45]] }, wetRule = {};
  const wetPick = (rank, h) => { const L = WET[Math.max(1, rank)]; let k = L[L.length - 1][0]; for (const [id, w] of L) { if (h < w) { k = id; break; } h -= w; } return (wetRule[k] ??= { id: k, ratio: 0, ...sizeRules(SIZE_OF[k], CROWN[k] ?? 0.35) }); };
  // the canopy's shade at a point: every crown above it, softly (the understorey and the ground thin under it)
  const cells = new Map(), CELL = 12, key = (i, j) => i * 73856093 ^ j * 19349663;
  const addShade = (t, r) => { const i0 = Math.floor((t.x - r) / CELL), i1 = Math.floor((t.x + r) / CELL), j0 = Math.floor((t.z - r) / CELL), j1 = Math.floor((t.z + r) / CELL); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = key(i, j); (cells.get(k) ?? cells.set(k, []).get(k)).push([t.x, t.z, r]); } };
  const shade = (x, z) => { const k = key(Math.floor(x / CELL), Math.floor(z / CELL)), L = cells.get(k); if (!L) return 0; let s = 0; for (const [cx, cz, r] of L) { const d2 = ((x - cx) ** 2 + (z - cz) ** 2) / (r * r); if (d2 < 1) s += (1 - d2) * 0.8; } return Math.min(1, s); };
  out.shade = shade;
  const areaFor = sharedArea(o, heightAt);
  for (const L of layers) {
    if (L.seed != null) rnd = mulberry(L.seed);   /* a layer with its own seed plans the same trees whatever was planned before it */
    const A = areaFor(L, LAYER_ROLES[L.role ?? 'canopy']?.rank ?? 9), mix = mixOf(L).map((m) => ({ id: m.id ?? m.species, ratio: m.ratio ?? 1, ...(m.size > 0 ? { size: +m.size } : {}), ...(m.clumping != null ? { clumping: +m.clumping } : {}), ...(m.sizeRange ? { sizeRange: m.sizeRange } : {}), ...(m.key ? { key: m.key } : {}), ...(m.crown > 0 ? { crown: +m.crown } : {}), ...(m.align != null ? { align: +m.align } : {}), ...heightPass(m) })), dens = (L.density ?? 1) * (L.cover ? Math.min(1, mix.reduce((q, m) => q + (+m.ratio || 0), 0)) : 1);   /* a cover layer fills only the sum of its shares, the rest stays empty (over 1 they scale down) */
    const tot = mix.reduce((a, m) => a + m.ratio, 0) || 1, rules = mix.map((m) => { const sz = L.size?.[m.id] ?? m.size ?? SIZE_OF[m.id] ?? SIZE_EXTRA[m.id] ?? 1; return { ...m, ratio: m.ratio / tot, ...sizeRules(sz, m.crown > 0 ? m.crown / sz : CROWN[m.id] ?? 0.35), ...heightRule(m, sz) }; });   /* a member's own footprint radius (`crown`, m: a Library mesh's half width) sets its spacing, not its height */
    const thin = LAYER_ROLES[L.role]?.thin ?? 0.5, info = { role: L.role, ...(L.tag != null ? { tag: L.tag } : {}), ...(L.li != null ? { li: L.li } : {}) /* the layer's place in its carpet's record, so the page reads ITS record, not the k-th of its role */, mix: rules.map((r) => ({ id: r.id, ratio: +r.ratio.toFixed(3), size: r.size, spacing: +r.spacing.toFixed(2), clump: +r.clump.toFixed(1), near: +r.near.toFixed(0), mid: +r.mid.toFixed(0), far: +r.far.toFixed(0) })), count: 0 };
    out.layers.push(info);
    /*
 * L.hangs = { on: ['emergent', 'canopy'], share 0..1, per (most a host), lo, hi } puts the layer's members ON the trees of the layers above: a host takes
 * its share of them (a hash of its place), each at lo..hi of the host's own height up its trunk (0 = at its foot: a climber; 0.2 to 0.7: bromeliads, orchids and nest ferns on trunk and limbs), a trunk's width off the middle. They are placed
 * trees at a height (y), never darts: no spacing, no shade, they follow their host (the same plan, the same bake).
 */
    if (L.hangs) {
      const H = L.hangs, on = H.on ?? ['emergent', 'canopy'], share = Math.max(0, Math.min(1, H.share ?? 0.2)), per = Math.max(1, Math.round(H.per ?? 2)), lo = H.lo ?? 0.2, hi = Math.max(lo, H.hi ?? 0.7), hosts = (carpetOf(L) === undefined ? trees : hostsOf(carpetOf(L))).filter((t) => on.includes(t.layer) && hostSize[t.species] > 0);
      let seq = 0; for (const h of hosts) {
        if (hash2(h.x, h.z, 301 + (L.li ?? 0)) >= share) continue; const hh = (h.scale ?? 1) * hostSize[h.species]; const n = 1 + Math.floor(hash2(h.z, h.x, 311) * per);
        for (let q = 0; q < n; q++) {
          let pick = hash2(h.x + q, h.z, 321) * rules.reduce((a, r) => a + r.ratio, 0), m = rules[rules.length - 1]; for (const r of rules) { if (pick < r.ratio) { m = r; break; } pick -= r.ratio; }
          const a = hash2(h.x, h.z + q, 331) * 6.283, off = Math.min(0.8, 0.12 * Math.sqrt(hh)) * (0.6 + 0.8 * hash2(h.z, h.x + q, 341)), up = hh * (lo + (hi - lo) * hash2(h.x - q, h.z, 351));
          const s2 = m.hr ? (m.hr[0] + (m.hr[1] - m.hr[0]) * hash2(h.x, h.z, 361 + q)) / m.size : 1.025 * carpetScale(L.scale);
          trees.push({ species: m.id, ...(m.key ? { member: m.key } : {}), x: +(h.x + Math.cos(a) * off).toFixed(2), y: +(h.y + up).toFixed(2), z: +(h.z + Math.sin(a) * off).toFixed(2), scale: sc3(s2), yaw: +(hash2(h.x, h.z, 371 + q) * 6.283).toFixed(3), seed: 1 + Math.floor(hash2(h.z, h.x, 381 + q) * 1e6), layer: L.role, ...(L.tag != null ? { tag: L.tag } : {}), hangs: 1 }); info.count++; seq++;
        }
      }
      for (const r of rules) hostSize[r.id] ??= r.size; continue;
    }
    for (const r of rules) hostSize[r.id] ??= r.size;
    /*
 * a member the ground carpet cannot draw (an element tool: coral bloom, filament cup; any coral 'mesh'
 * or stone member, the host's o.placed / L.placed list, coral/members.js placedIds) is PLACED one by one whatever its size. Before, a coral bloom (0.4 m) or a filament cup (0.1 m) fell into the
 * ground layer's members and grew as plain grass, so a layer of four elements showed only the two big anemones. A layer that mixes such small elements with others plans FAIR: one dart pass per
 * member (largest first, the small ones fill round them), its tries and its share of the layer's cap (L.max, 6000) by its share; a member that reaches its cap is reported in info.thinned
 */
    const PL = L.placed ?? o.placed ?? null, plc = (id) => placedOnly(id) || (!!PL && PL.includes(id));
    const big = rules.filter((r) => r.size >= 1.2 || plc(r.id)), small = rules.filter((r) => r.size < 1.2 && !plc(r.id)), fair = big.length > 1 && big.some((r) => r.size < 1.2 && !placedOnly(r.id));
    if (big.length) {
      // dart throwing over the area's bounds: each dart picks a member by the mix, keeps its member's spacing from every tree already placed (this layer and above: no trunk inside another
      // crown's core), stays out of rocks and water (keepOut), and passes the clumping noise (members gather in drifts of their own clump size) and the shade of the layers above
      const FN = fineness(L.fineness), B = A.bounds, cap = L.max ?? 6000, sp0 = Math.min(big[0].spacing * (big[0].hs ?? 1), ...big.filter((r) => placedOnly(r.id)).map((r) => r.spacing * (r.hs ?? 1))), tries = Math.min(200000, Math.round((Math.PI * B.r * B.r) / (sp0 ** 2) * TRIES * dens / (FN * FN)));   /* the darts rise by 1 / f^2 (the cap above still rules) */
      const grid = new Map(), GC = 6, gk = (x, z) => key(Math.floor(x / GC), Math.floor(z / GC));
      const near = (x, z, r) => { const i0 = Math.floor((x - r) / GC), i1 = Math.floor((x + r) / GC), j0 = Math.floor((z - r) / GC), j1 = Math.floor((z + r) / GC); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const p of grid.get(key(i, j)) ?? []) if ((p[0] - x) ** 2 + (p[1] - z) ** 2 < (r + p[2]) ** 2 * 0.25) return true; return false; };
      for (const p of placed) (grid.get(gk(p.x, p.z)) ?? grid.set(gk(p.x, p.z), []).get(gk(p.x, p.z))).push([p.x, p.z, p.r]);
      const SCREEF = L.landMask ? createScreeField(heightAt) : null;   /* the land's loose-stone masks for a layer that follows them */
      /* L.grid = { count, spacing, jitter, members: [id,...] } plants the layer on a square grid instead of by darts: the probe's forest, tree for tree */
      if (L.grid) { const Gd = L.grid, h = (a2, b2 = 0) => { let q = (a2 * 374761393 + b2 * 668265263 + 1274126177) | 0; q = Math.imul(q ^ (q >>> 13), 1274126177); return ((q ^ (q >>> 16)) >>> 0) / 4294967296; };
        const gn = Math.max(1, Math.min(cap, Math.round(Gd.count ?? 200))), side = Math.ceil(Math.sqrt(gn)), SP = +Gd.spacing || 9, jit = Gd.jitter ?? 0.5, ids = (Gd.members?.length ? Gd.members : big.map((r) => r.id)).filter((id) => rules.some((r) => r.id === id));
        for (let i = 0; i < gn && ids.length; i++) { const cx = i % side, cz = Math.floor(i / side), x = B.cx + (cx - (side - 1) / 2) * SP + (h(i, 1) - 0.5) * SP * jit, z = B.cz + (cz - (side - 1) / 2) * SP + (h(i, 2) - 0.5) * SP * jit, m = rules.find((r) => r.id === ids[i % ids.length]);
          const t = { species: m.id, ...(m.key ? { member: m.key } : {}), x: +x.toFixed(2), y: +heightAt(x, z).toFixed(2), z: +z.toFixed(2), scale: sc3((0.85 + h(i, 4) * 0.3) * carpetScale(L.scale) * FN), yaw: +rowYaw(L, m.id, h(i, 3) * 6.283).toFixed(3), seed: 1 + Math.floor(h(i, 5) * 1e6), layer: L.role, ...(L.tag != null ? { tag: L.tag } : {}) };
          trees.push(t); placed.push({ x, z, r: m.spacing }); if (LAYER_ROLES[L.role]?.rank <= 1) addShade(t, m.crownR); info.count++; crowns.push({ t, rank: LAYER_ROLES[L.role]?.rank ?? 9, x, z, r: m.crownR, shade: (SHADE_OF[m.id] ?? SHADE_DEFAULT) * (L.shade ?? 1) }); } }
      const bigTot = big.reduce((a, r) => a + r.ratio, 0) || 1, byMix = () => { let pick = rnd() * bigTot, m = big[big.length - 1]; for (const r of big) { if (pick < r.ratio) { m = r; break; } pick -= r.ratio; } return m; };
      const shot = (pickM) => {
        const a = rnd() * Math.PI * 2, rr = B.r * Math.sqrt(rnd()), x = B.cx + Math.cos(a) * rr, z = B.cz + Math.sin(a) * rr;
        let m = pickM();
        // TREE HEIGHT: a mean (L.height, x the species; the understorey follows by its square root, the ground layer not at all) and a seeded spread round it (L.heightVar): part the tree's own draw, part where it stands (taller in the middle of the wood, shorter at its rim), smooth, never steps. The default spread keeps the old range (0.8.. 1.25 x).
        const u = rnd(), rank = LAYER_ROLES[L.role]?.rank ?? 9, H = rank <= 1 ? (L.height ?? 1) : rank === 2 ? Math.sqrt(L.height ?? 1) : 1, hv = L.heightVar ?? TREE_KNOBS.heightVar.def;
        const core = A.core ? A.core(x, z) : smooth(0, 1, 1 - Math.min(1, Math.hypot(x - B.cx, z - B.cz) / B.r)), dev = Math.max(-1, Math.min(1, 0.62 * (2 * u - 1) + 0.38 * (2 * core - 1)));
        let s = 1.025 * H * (1 + hv * dev) * carpetScale(L.scale) * FN, sp = m.spacing * s * (LAYER_ROLES[L.role]?.pack ?? 1) / Math.sqrt(dens);
        if (m.hr) { s = (m.hr[0] + (m.hr[1] - m.hr[0]) * hash2(x, z, 71)) / m.size * FN; sp = m.spacing * s * (LAYER_ROLES[L.role]?.pack ?? 1) / Math.sqrt(dens); }   /* a member sized by Height stands at its height, whatever the layer's Scale and the forest's Tree height */
        if (!CLF.empty) {
          // the clearings: gone inside, thinning across the ring (a hash of the place, so a forest without clearings plans as before); in a water ring the bank shrubs thin less (they take the gap)
          const q = CLF.at(x, z, m.crownR * 0.3 * s), keepP = (1 - q.clear) * (1 - q.band * (rank === 2 && q.wet > 0 ? 0.25 : 0.7));
          if (hash2(x, z, 91) > keepP) return false;
          if (q.wet > 0.05 && rank <= 2 && SIZE_OF[m.id] != null && hash2(x, z, 57) < q.wet * 0.75) { m = wetPick(rank, hash2(z, x, 13)); if (rank === 2 && m.id === 'willow') s *= 0.45; sp = m.spacing * s * (LAYER_ROLES[L.role]?.pack ?? 1) / Math.sqrt(dens); }
        }
        if (rnd() > A.at(x, z)) return false;
        { const cn = vnoise(x, z, m.clump, (o.seed ?? 7) + info.count % 3), ck = m.clumping ?? L.clumping; if (rnd() > (ck == null ? 0.35 + 0.65 * cn : clumpKeep(ck, cn))) return false; }
        if (thin && rnd() < shade(x, z) * thin) return false;
        if (near(x, z, sp)) return false;
        const t = { species: m.id, ...(m.key ? { member: m.key } : {}), x: +x.toFixed(2), y: +heightAt(x, z).toFixed(2), z: +z.toFixed(2), scale: sc3(s), yaw: +rowYaw(L, m.id, rnd() * 6.283).toFixed(3), seed: 1 + Math.floor(rnd() * 1e6), layer: L.role, ...(L.tag != null ? { tag: L.tag } : {}) };
        // CLEAR TRUNK: a mean (L.trunk; unset = each species' own) and a spread (L.trunkVar) from the tree's own seed, leaning with its height (a tall tree carries its crown higher); three steps a forest, so the tree field builds few models
        if (L.trunk != null && rank <= 2) { const u2 = hash2(t.seed, 3.7, 11), lvl = Math.round(Math.max(-1, Math.min(1, 0.6 * (2 * u2 - 1) + 0.55 * dev))); t.trunk = +Math.max(0, Math.min(0.8, L.trunk * (1 + (L.trunkVar ?? TREE_KNOBS.trunkVar.def) * lvl))).toFixed(3); }
        /* the layer's crown lift (visible crown start, a share of the height) and its trunk zone (no leaves between two heights: crowns lift, herbs shrink under it) */
        if ((L.crownLift != null || L.trunkZone) && rank <= 2 && !placedOnly(m.id)) { const r = storeyTree(L, t, m.size, dev); if (r === 'dropped') { info.zone = { ...(info.zone ?? {}), dropped: (info.zone?.dropped ?? 0) + 1 }; return false; } if (r !== 'kept') { info.zone = { ...(info.zone ?? {}), [r]: (info.zone?.[r] ?? 0) + 1 }; s = t.scale; } }
        if (SCREEF) { const q = screeRow(L.landMask, SCREEF, x, z, t.y, m.id, hash2(x, z, 31), hash2(z, x, 33)); if (!q) { placed.push({ x, z, r: sp }); (grid.get(gk(x, z)) ?? grid.set(gk(x, z), []).get(gk(x, z))).push([x, z, sp]); return false; } t.y = +(t.y - q.sink).toFixed(2); if (q.species !== m.id) t.species = q.species; }   /* the rock stands only where the land shows loose stone, sunk into it; a dropped one still keeps its distance, as the tile planner's do */
        trees.push(t); placed.push({ x, z, r: sp }); (grid.get(gk(x, z)) ?? grid.set(gk(x, z), []).get(gk(x, z))).push([x, z, sp]);
        if (LAYER_ROLES[L.role]?.rank <= 1) addShade(t, m.crownR * s); info.count++;
        crowns.push({ t, rank, x, z, r: m.crownR * s, shade: (SHADE_OF[m.id] ?? SHADE_DEFAULT) * (L.shade ?? 1) * (LAYER_ROLES[L.role]?.rank === 2 ? 0.7 : 1) * (0.75 + 0.25 * Math.min(1, s)) });
        return true;
      };
      if (L.grid) { /* the grid planted them */ }
      else if (!fair) { let n = 0; for (; n < tries && info.count < cap; n++) shot(byMix); if (info.count >= cap && n < tries) { const th = {}; for (const r of big) th[r.key ?? r.id] = { placed: Math.round(info.count * r.ratio / bigTot), asked: Math.round((info.count * tries / Math.max(1, n)) * r.ratio / bigTot) }; info.thinned = th; } }   /* a layer of one kind says it too when the cap stopped the darts */
      else {
        const area = Math.PI * B.r * B.r / (FN * FN), th = {};
        /* by SIZE CLASS (a factor of 3), the largest class first, so the small fill round the big and never crowd them out; inside a class a round robin of 32 rounds (the order turning each
         * round), so no member of it takes all the room before the next starts */
        const runs = [...big].sort((p, q) => effSize(q) - effSize(p)).map((m) => { const sh = m.ratio / bigTot; return { m, capM: Math.max(1, Math.round(cap * sh)), triesM: Math.min(200000, Math.max(50, Math.round((area / ((m.spacing * (m.hs ?? 1)) ** 2)) * TRIES * dens * sh))), got: 0, n: 0 }; });
        const classes = []; for (const R of runs) { const c = classes[classes.length - 1]; if (c && effSize(R.m) >= c.top / 3) c.runs.push(R); else classes.push({ top: effSize(R.m), runs: [R] }); }
        for (const c of classes) for (let rd = 1; rd <= 32; rd++) for (let j = 0; j < c.runs.length; j++) { const R = c.runs[(j + rd) % c.runs.length], upto = Math.round((R.triesM * rd) / 32); for (; R.n < upto && R.got < R.capM; R.n++) if (shot(() => R.m)) R.got++; }
        for (const R of runs) { const k = R.m.key ?? R.m.id; info.placedBy = { ...(info.placedBy ?? {}), [k]: R.got }; if (R.got >= R.capM && R.n < R.triesM) th[k] = { placed: R.got, asked: Math.round((R.got * R.triesM) / Math.max(1, R.n)) }; }
        if (Object.keys(th).length) info.thinned = th;
      }
    }
    if (small.length) info.ground = { members: small.map((r) => ({ id: r.id, ratio: r.ratio, size: r.size, ...(r.sizeRange ? { sizeRange: r.sizeRange } : {}), ...(r.key ? { key: r.key } : {}) })), scale: carpetScale(L.scale), ...(fineness(L.fineness) !== 1 ? { fineness: fineness(L.fineness) } : {}), ...(grassRowHeight(L.grassHeight) ? { height: grassRowHeight(L.grassHeight) } : {}), density: groundDensity(o, areaFor(L, 3), dens, thin, shade, CLF, () => out.canopy) };   /* scale: the ground carpet's Scale (carpet.js o.scale) */
  }
  // SINGLE TREES: each override finds its tree (same forest, same species, nearest its `at` within 2.5 m) and removes or moves it; its crown follows
  out.overrides = { asked: (o.overrides ?? []).length, applied: 0 };
  for (const ov of o.overrides ?? []) {
    let best = -1, bd = 2.5; for (let i = 0; i < trees.length; i++) { const t = trees[i]; if ((ov.tag != null && t.tag !== ov.tag) || (ov.species && t.species !== ov.species) || !ov.at) continue; const d = Math.hypot(t.x - ov.at[0], t.z - ov.at[1]); if (d < bd) { bd = d; best = i; } }
    if (best < 0) continue; const t = trees[best], c = crowns.find((c) => c.t === t); out.overrides.applied++;
    if (ov.remove) { trees.splice(best, 1); if (c) c.r = 0; }
    else if (ov.to) { t.x = +ov.to[0].toFixed(2); t.z = +ov.to[1].toFixed(2); t.y = +heightAt(t.x, t.z).toFixed(2); t.moved = true; if (c) { c.x = t.x; c.z = t.z; } }
  }
  // o.raw (the worker's half, planLayersAsync): plain data only; hydratePlan makes the functions back on the main thread
  if (o.raw) return { trees, layers: out.layers.map(({ ground, ...l }) => (ground ? { ...l, ground: { members: ground.members, scale: ground.scale, ...(ground.fineness != null ? { fineness: ground.fineness } : {}) } } : l)), crowns: crowns.filter((c) => c.r > 0).map(({ t, ...c }) => c), overrides: out.overrides };
  out.trees = tiltTrees(o, applySite(o, heightAt, trees, crowns), heightAt); applyWalk(o, out, heightAt);
  out.crowns = crowns.filter((c) => c.r > 0).map(({ t, ...c }) => c);
  out.canopy = canopyField(crowns.filter((c) => c.r > 0)); if (o.canopyKey !== false) publishCanopy(o.canopyKey ?? 'forest', out.canopy);
  const g = out.layers.find((l) => l.ground); out.groundDensity = g ? g.ground.density : null;
  return out;
}

/*
 * THE LAYERS ON ANY SURFACE: the same layers, mixes, sizes, densities, clumping and Scale, planned on a surface instead of the ground.
 * o.sizes { id: m } the members' heights a layer does not give (coral/members.js coralSizes); o.surface = { sample(n, seed) -> [{ P: [x, y, z], q: [x, y, z, w], keep 0..1, free m, light, roof 0..1 }], area m2 }: points spread by area with the member's frame (its up is the hang) and how much may
 * grow there; o.scale (every member larger or smaller together: spacing follows size, so the count goes as 1 / scale^2 and the cover holds); o.veil (members on the roof longer).
 * Big members (size >= 1.2 m, or r:) are dart-thrown on the points with their 3D spacing and clamped so they never reach the rock (free: the open length along their up; too little room drops them);
 * the small ones go to the carpet engine as each layer's info.ground = { members, density } (the host makes the rows, weighted by keep). Returns { trees: [{ species, x, y, z, q, scale, seed, layer, light }], layers }
 */
export function planSurfaceLayers(o = {}) {
  const rnd = mulberry(o.seed ?? 7), sc = carpetScale(o.scale), S = o.surface, trees = [], placed = [], out = { trees, layers: [], placed, surface: true }, veil = o.veil ?? 1;
  const layers = [...(o.layers ?? [])].map((L) => ({ ...L, role: L.role ?? 'canopy' })).sort((a, b) => (LAYER_ROLES[a.role]?.rank ?? 9) - (LAYER_ROLES[b.role]?.rank ?? 9));
  const G = new Map(), GC = 2, gk = (x, y, z) => (Math.floor(x / GC) * 73856093) ^ (Math.floor(y / GC) * 19349663) ^ (Math.floor(z / GC) * 83492791);
  const near = (p, r) => { const R = Math.ceil(r / GC); for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) for (let c = -R; c <= R; c++) for (const q of G.get(gk(p[0] + a * GC, p[1] + b * GC, p[2] + c * GC)) ?? []) if ((q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2 < ((r + q[3]) * 0.5) ** 2) return true; return false; };
  for (const L of layers) {
    const mix = typeof L.mix === 'string' && !L.members ? mixFromWords(L.mix) : (L.members ?? L.mix ?? []).map((m) => ({ id: String(m.id ?? m.species ?? '').replace(/^r:botany-(?:flower|tree)-/, ''), ratio: m.ratio ?? 1, ...(m.clumping != null ? { clumping: +m.clumping } : {}), ...(m.sizeRange ? { sizeRange: m.sizeRange } : {}), ...(m.key ? { key: m.key } : {}), ...(m.crown > 0 ? { crown: +m.crown } : {}), ...(m.align != null ? { align: +m.align } : {}), ...heightPass(m) })), dens = (L.density ?? 1) * (L.cover ? Math.min(1, (L.members ?? L.mix ?? []).reduce((q, m) => q + (+m.ratio || 0), 0)) : 1);
    const tot = mix.reduce((a, m) => a + m.ratio, 0) || 1, rules = mix.map((m) => { const sz = L.size?.[m.id] ?? m.size ?? o.sizes?.[m.id] ?? SIZE_OF[m.id] ?? SIZE_EXTRA[m.id] ?? 1; return { ...m, ratio: m.ratio / tot, ...sizeRules(sz, m.crown > 0 ? m.crown / sz : CROWN[m.id] ?? 0.35), ...heightRule(m, sz) }; });
    const info = { role: L.role, mix: rules.map((r) => ({ id: r.id, ratio: +r.ratio.toFixed(3), size: r.size })), count: 0, tried: 0 }; out.layers.push(info);
    const PL = L.placed ?? o.placed ?? null, plc = (id) => placedOnly(id) || (!!PL && PL.includes(id));   /* the placed elements, as planLayers */
    const big = rules.filter((r) => r.size >= 1.2 || plc(r.id)), small = rules.filter((r) => r.size < 1.2 && !plc(r.id)), ls = carpetScale(carpetScale(L.scale) * sc * fineness(L.fineness));
    if (big.length && dens > 0) {
      const sp0 = Math.min(...big.map((r) => r.spacing)) * ls, want = Math.min(L.max ?? 6000, Math.round((S.area / (sp0 * sp0)) * dens * 1.2)), pts = S.sample(Math.min(120000, want * 12 + 200), (o.seed ?? 7) * 31 + out.layers.length);
      const bigTot = big.reduce((a, r) => a + r.ratio, 0) || 1;
      for (const p of pts) {
        if (info.count >= want) break; info.tried++;
        let pick = rnd() * bigTot, m = big[big.length - 1]; for (const r of big) { if (pick < r.ratio) { m = r; break; } pick -= r.ratio; }
        if (rnd() > p.keep * Math.min(1, dens)) continue;
        { const cn = vnoise(p.P[0] + p.P[1] * 0.37, p.P[2] - p.P[1] * 0.61, Math.max(0.5, m.clump * ls), (o.seed ?? 7) + 3), ck = m.clumping ?? L.clumping; if (rnd() > (ck == null ? 0.35 + 0.65 * cn : clumpKeep(ck, cn))) continue; }
        const sr = m.sizeRange ?? [0.8, 1.2], u = rnd(); let s = m.hr ? (m.hr[0] + (m.hr[1] - m.hr[0]) * u) / m.size * fineness(L.fineness) : ls * (sr[0] + (sr[1] - sr[0]) * u) * (1 + (veil - 1) * (p.roof ?? 0));   /* Height lands the member at its own height range */
        const room = (0.85 * (p.free ?? Infinity)) / m.size; if (room < s) { if (room < 0.4 * s) continue; s = room; }
        const sp = (m.spacing * s * (LAYER_ROLES[L.role]?.pack ?? 1)) / Math.sqrt(dens); if (near(p.P, sp)) continue;
        const t = { species: m.id, ...(m.key ? { member: m.key } : {}), x: +p.P[0].toFixed(3), y: +p.P[1].toFixed(3), z: +p.P[2].toFixed(3), q: p.q, scale: sc3(s), seed: 1 + Math.floor(rnd() * 1e6), layer: L.role, light: p.light ?? 1 };
        trees.push(t); placed.push({ x: t.x, y: t.y, z: t.z, r: sp }); const g = gk(p.P[0], p.P[1], p.P[2]); (G.get(g) ?? G.set(g, []).get(g)).push([p.P[0], p.P[1], p.P[2], sp]); info.count++;
      }
    }
    if (small.length) info.ground = { members: small.map((r) => ({ id: r.id, ratio: r.ratio, size: r.size, ...(r.sizeRange ? { sizeRange: r.sizeRange } : {}), ...(r.key ? { key: r.key } : {}) })), scale: ls, ...(fineness(L.fineness) !== 1 ? { fineness: fineness(L.fineness) } : {}), ...(grassRowHeight(L.grassHeight) ? { height: grassRowHeight(L.grassHeight) } : {}), density: dens * small.reduce((a, r) => a + r.ratio, 0) };
  }
  out.groundDensity = null;
  return out;
}

/** a ground layer's density (x, z) with .sampler(cls) and .at(cls, x, z): the area x the layer's density, thinned under the canopy layers' shade and by the clearings, then the canopy's rule per class */
function groundDensity(o, A, dens, thin, shade, CLF, canopyOf) {
  const base = (x, z) => Math.max(0, A.at(x, z) * dens * (A.vary ? A.vary.at(x, z).more : 1) * (1 - shade(x, z) * thin) * (CLF.empty ? 1 : 1 - CLF.at(x, z).ground)), kc = o.canopy ?? 1;
  /* a wood's margin grows grass and flowers past its own ground (canopyRule's edge); with a natural edge it stops where the carpet and its share stop, so it never fills a neighbour's patch */
  const own = (r, x, z) => { if (!A.nat && !A.vary) return r; const a = A.at(x, z); return a >= 1 ? r : Math.min(r, base(x, z) + a * r); };
  const by = (cls) => (x, z) => { const F = canopyOf(); return F ? own( canopyRule(cls, cls === 'litter' ? 0 : base(x, z), F.at(x, z), F.edge(x, z), kc), x, z) : (cls === 'litter' ? 0 : base(x, z)); };
  const density = by('grass'); density.sampler = by; density.at = (cls, x, z) => by(cls)(x, z); return density;
}

/*
 * PLANNING OFF THE MAIN THREAD: planLayersAsync(o) plans in a module worker when every area is plain data
 * (disc, ring, endless) and returns what planLayers returns, the same trees in the same order; any other area (a hill reads the land's height, a mask is a function) plans here as before
 */
let worker = null, wid = 0; const waiting = new Map();
/*
 * a mask area may carry its cells as data ({ kind: 'mask', at, bounds, data: cellsMask(...) }),
 * then the plan runs in the worker. ?maskworker=0 plans masked woods here as before
 */
/** a brush mask's cells (Map of ckey -> 0..1 on a cell grid, keys (i + 32768) * 65536 + (j + 32768)) as plain data, placed at (ox, oz); box x0..x1, z0..z1 in the mask's own frame */
export function cellsMask(cells, cell, box, ox, oz) { const k = [], v = []; for (const [a, b] of cells) { k.push(a); v.push(b); } return { k, v, cell, x0: box.x0, x1: box.x1, z0: box.z0, z1: box.z1, ox, oz }; }
export function planLayersAsync(o = {}) {
  const plain = (A) => !A || ['disc', 'ring', 'endless', 'rect'].includes(A.kind) || (A.kind === 'mask' && !!A.data);
  /* a mask with its data goes to the worker as data only (its function stays here) */
  o = { ...o, layers: (o.layers ?? []).map((L) => (L.area?.kind === 'mask' && L.area.data ? { ...L, area: { kind: 'mask', bounds: L.area.bounds, data: L.area.data } } : L)) };
  /*
 * 34 carpets planned 'the old way' on the page, a 1,571 ms task): o.workerOnly never plans here (a plan that cannot go to the worker, or a worker that fails, rejects), and every
 * worker plan is hydrated in slices (hydratePlanAsync, as the rows are)
 */
  const here = () => (o.workerOnly ? Promise.reject(new Error('planLayers: this plan cannot go to the worker (workerOnly)')) : Promise.resolve(planLayers(o)));
  if (typeof Worker === 'undefined' || o.sync || !plain(o.area) || !(o.layers ?? []).every((L) => plain(L.area))) return here();
  try { worker ??= new Worker(new URL('./carpet-layers-worker.js', import.meta.url), { type: 'module' }); worker.onmessage = (e) => { const w = waiting.get(e.data.id); waiting.delete(e.data.id); if (!w) return; if (e.data.error) w.fail(new Error(e.data.error)); else w.done(e.data.raw); }; }
  catch (e) { return here(); }
  /* the trees and crowns come back as columns (carpet-layers-worker.js), made rows again in slices, and the plan is hydrated in a task of its own (?forestcols=0: objects as before) */
  const cols = !/[?&]forestcols=0(&|$)/.test(globalThis.location?.search ?? ''), breathe = () => loadSched.breathe('forest-rows', false, 40);
  const { heightAt, workerOnly, ...rest } = o, id = ++wid, data = JSON.parse(JSON.stringify({ ...rest, raw: true, canopyKey: false, cols }));
  return new Promise((done, fail) => { waiting.set(id, { done, fail }); worker.postMessage({ id, o: data }); })
    .then(async (raw) => { if (raw?.$cols) { raw.trees = await colsToRowsAsync(raw.trees, breathe); raw.crowns = await colsToRowsAsync(raw.crowns, breathe); delete raw.$cols; } await yieldTask(); return hydratePlanAsync(o, raw, false, breathe); }).catch((e) => { if (o.workerOnly) throw e; console.warn('planLayers worker, planned here instead', e); return planLayers(o); });
}
/** a worker's plain plan -> planLayers' result: the trees on the land's height, the shade of the canopy layers, the clearings, each ground layer's density, the canopy (published) */
/* hydratePlan in steps: one body, yields between chunks; hydratePlan runs it through, hydratePlanAsync breathes */
export function hydratePlan(o, raw, baked = false) { const it = hydrateSteps(o, raw, baked); let r; do r = it.next(); while (!r.done); return r.value; }
export async function hydratePlanAsync(o, raw, baked = false, breathe = null) { const it = hydrateSteps(o, raw, baked); let r, s0 = performance.now(); for (;;) { r = it.next(); if (r.done) return r.value; if (breathe && performance.now() - s0 > 1.5) { await breathe(); s0 = performance.now(); } } }
function* hydrateSteps(o, raw, baked) {
  const heightAt = o.heightAt ?? (() => 0), out = { trees: raw.trees, layers: raw.layers, placed: [], overrides: raw.overrides };
  if (baked) { if (raw.walk !== undefined) out.walk = raw.walk; out.baked = true; }   /* planFromBake: the trees stand where they were planned, site and walk rules already applied */
  else { for (const t of raw.trees) t.y = +(heightAt(t.x, t.z) + (t.hangs ? t.y : 0)).toFixed(2);   /* a hanging plant keeps its height on its host (the worker plans on flat land: its y is the height up the host); it was put on the ground */
  out.trees = applySite(o, heightAt, raw.trees, raw.crowns); applyWalk(o, out, heightAt); }
  if (baked) { const T = out.trees; for (let a = 0; a < T.length; a += 1500) { tiltTrees(o, T.slice(a, a + 1500), heightAt); yield; } } else out.trees = tiltTrees(o, out.trees, heightAt);   /* tiltTrees turns each tree in place: a baked plan's in chunks; a worker's or a baked plan leans as a plan made here (the tilt is made from the land's height on this thread, never baked) */
  raw.crowns = raw.crowns.filter((c) => c.r > 0); out.crowns = raw.crowns;
  const keep = o.keepOut ?? [], CLF = clearingField([...(o.clearings ?? []), ...keep.map((k) => ({ kind: 'disc', x: k.x, z: k.z, r: k.r, margin: 0 }))], o.clearing ?? CLEARING_KNOB.def); out.clearings = CLF;
  const cells = new Map(), CELL = 12, key = (i, j) => i * 73856093 ^ j * 19349663;
  /* the shade from each crown at its tree's place as planLayers adds it (the tree's x and z kept to 2 decimals), so a worker's or a baked plan shades exactly as a plan made here */
  let nC = 0; for (const c of raw.crowns) if (c.rank <= 1) { if ((++nC & 2047) === 0) yield; const cx = +c.x.toFixed(2), cz = +c.z.toFixed(2); for (let i = Math.floor((cx - c.r) / CELL); i <= Math.floor((cx + c.r) / CELL); i++) for (let j = Math.floor((cz - c.r) / CELL); j <= Math.floor((cz + c.r) / CELL); j++) { const k = key(i, j); (cells.get(k) ?? cells.set(k, []).get(k)).push([cx, cz, c.r]); } }
  const shade = (x, z) => { const L = cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL))); if (!L) return 0; let s = 0; for (const [cx, cz, r] of L) { const d2 = ((x - cx) ** 2 + (z - cz) ** 2) / (r * r); if (d2 < 1) s += (1 - d2) * 0.8; } return Math.min(1, s); };
  out.shade = shade;
  const layers = [...(o.layers ?? [])].map((L) => ({ ...L, role: L.role ?? 'canopy' })).sort((a, b) => (LAYER_ROLES[a.role]?.rank ?? 9) - (LAYER_ROLES[b.role]?.rank ?? 9));
  const areaFor = sharedArea(o, heightAt);
  layers.forEach((L, i) => { const info = out.layers[i]; if (!info?.ground) return; const gh = grassRowHeight(L.grassHeight); if (gh) info.ground.height = gh; else delete info.ground.height;   /* the grass height from the layer, so a worker's or a baked plan grows what is asked now */
    info.ground.density = groundDensity(o, areaFor(L, 3), (L.density ?? 1) * (L.cover ? Math.min(1, (L.members ?? L.mix ?? []).reduce((q, m) => q + (+m.ratio || 0), 0)) : 1), LAYER_ROLES[L.role]?.thin ?? 0.5, shade, CLF, () => out.canopy); });
  yield; out.canopy = canopyField(raw.crowns); if (o.canopyKey !== false) publishCanopy(o.canopyKey ?? 'forest', out.canopy);
  const g = out.layers.find((l) => l.ground); out.groundDensity = g ? g.ground.density : null;
  return out;
}
/*
 * THE SCENE BAKE OF A PLAN: what a plan worked out, as plain data: the trees as they stand (on the land's height, after the site and walk rules),
 * the crowns (the canopy's shade), each layer's numbers (a ground layer's members and scale; its density is made again from the area). planFromBake(o, baked) is planLayers' result again with no darts,
 * no height samples and no site rule: the shade, clearings, ground densities and canopy are rebuilt from the crowns (cheap). The same o (areas, clearings) as the plan was made with.
 */
export const PLAN_BAKE_CODE = 'pb1';   /* gb-stall-15: kept at pb1 on purpose (audit item 6): the saved plan is the tile conversion's source of today's counts (capK); a new code would leave every carpet unconverted and planted uncapped. Its rows' places are stale only on the ?planttiles=0 path */
/* bakePlan with its tree and crown columns made in slices (bake-cols.js rowsToColsAsync, breathe: speed/scheduler.js loadSched.breathe); the very same record */
export async function bakePlanAsync(p, breathe = null) {
  const L = (p.layers ?? []).map(({ ground, ...l }) => (ground ? { ...l, ground: { members: ground.members, scale: ground.scale, ...(ground.fineness != null ? { fineness: ground.fineness } : {}) } } : l));
  const trees = await rowsToColsAsync(p.surface ? p.trees : p.trees.map((t) => (t.q ? (({ q, ...r }) => r)(t) : t)), { compact: true }, breathe), crowns = await rowsToColsAsync(p.crowns ?? [], { compact: true }, breathe);
  return { code: PLAN_BAKE_CODE, fmt: 3, trees, layers: JSON.parse(JSON.stringify(L)), crowns, overrides: p.overrides ?? null, ...(p.walk !== undefined ? { walk: JSON.parse(JSON.stringify(p.walk ?? null)) } : {}) };
}
export function bakePlan(p) {
  const L = (p.layers ?? []).map(({ ground, ...l }) => (ground ? { ...l, ground: { members: ground.members, scale: ground.scale, ...(ground.fineness != null ? { fineness: ground.fineness } : {}) } } : l));
  /* the trees as columns (scene-bake.js rowsToCols: Float64 numbers, species / tag / layer by a small table), fmt 2 */
  /* fmt 3, the smallest column that holds each number (whole numbers in Uint8 / Uint16, metres in Float32 within 0.5 mm) and the crowns as columns too (133 547 JSON objects were 13 MB of Sea 1's 28 MB bake). fmt 1 and 2 still read */
  return { code: PLAN_BAKE_CODE, fmt: 3, trees: rowsToCols(p.surface ? p.trees : p.trees.map((t) => (t.q ? (({ q, ...r }) => r)(t) : t)), { compact: true }) /* the lean is never baked, hydratePlan makes it again from the land */, layers: JSON.parse(JSON.stringify(L)), crowns: rowsToCols(p.crowns ?? [], { compact: true }), overrides: p.overrides ?? null, ...(p.walk !== undefined ? { walk: JSON.parse(JSON.stringify(p.walk ?? null)) } : {}) };
}
export function planFromBake(o, B) {
  const T = B?.trees && !Array.isArray(B.trees) ? colsToRows(B.trees) : B?.trees;   /* fmt 2 columns, or the older JSON list */
  if (!B || B.code !== PLAN_BAKE_CODE || !Array.isArray(T)) return null;
  const raw = { trees: T.map((t) => ({ ...t })), layers: JSON.parse(JSON.stringify(B.layers ?? [])), crowns: (Array.isArray(B.crowns) ? B.crowns : colsToRows(B.crowns) ?? []).map((c) => ({ ...c })), overrides: B.overrides ?? null, ...(B.walk !== undefined ? { walk: B.walk } : {}) };
  return hydratePlan(o, raw, true);
}

/* THE FOREST PRESETS: forests are carpets of trees, each a stack of layers; words are what the planner and Add hear */
export const FOREST_PRESETS = [
  { id: 'forest-beech', name: 'Beech wood', words: ['beech wood', 'beech forest', 'beechwood'], layers: [{ role: 'canopy', members: [{ id: 'beech', ratio: 0.75, asIs: true }, { id: 'oak', ratio: 0.25, asIs: true }], density: 1, shade: 1.1 }, { role: 'understorey', members: [{ id: 'hazel', ratio: 0.5, asIs: true }, { id: 'hawthorn', ratio: 0.5, asIs: true }], density: 0.35 }, { role: 'ground', members: [{ id: 'grass', ratio: 0.5, asIs: true }, { id: 'fern', ratio: 0.5, asIs: true }], density: 0.8 }] },
  { id: 'forest-oak', name: 'Oak wood', words: ['oak wood', 'oak forest', 'oakwood'], layers: [{ role: 'canopy', members: [{ id: 'oak', ratio: 0.75, asIs: true }, { id: 'ash', ratio: 0.25, asIs: true }], density: 0.8, shade: 0.9 }, { role: 'understorey', members: [{ id: 'hawthorn', ratio: 0.5, asIs: true }, { id: 'hazel', ratio: 0.5, asIs: true }], density: 0.5 }, { role: 'ground', members: [{ id: 'grass', ratio: 1, asIs: true }], density: 1 }] },
  { id: 'forest-mixed-broadleaf', name: 'Mixed broadleaf wood', words: ['mixed wood', 'broadleaf forest', 'deciduous forest', 'woodland'], layers: [{ role: 'canopy', members: [{ id: 'oak', ratio: 0.25, asIs: true }, { id: 'beech', ratio: 0.25, asIs: true }, { id: 'ash', ratio: 0.25, asIs: true }, { id: 'birch', ratio: 0.25, asIs: true }], density: 0.9, shade: 1 }, { role: 'understorey', members: [{ id: 'hazel', ratio: 0.5, asIs: true }, { id: 'hawthorn', ratio: 0.5, asIs: true }], density: 0.45 }, { role: 'ground', members: [{ id: 'grass', ratio: 0.5, asIs: true }, { id: 'fern', ratio: 0.5, asIs: true }], density: 0.9 }] },
  { id: 'forest-pine-spruce', name: 'Pine and spruce forest', words: ['pine forest', 'spruce forest', 'conifer forest', 'evergreen forest'], layers: [{ role: 'canopy', members: [{ id: 'spruce', ratio: 0.75, asIs: true }, { id: 'scots-pine', ratio: 0.25, asIs: true }], density: 1.1, shade: 1.05 }, { role: 'ground', members: [{ id: 'fern', ratio: 0.5, asIs: true }, { id: 'grass', ratio: 0.5, asIs: true }], density: 0.6 }] },
  { id: 'forest-birch', name: 'Birch wood', words: ['birch wood', 'birch forest', 'silver birch'], layers: [{ role: 'canopy', members: [{ id: 'birch', ratio: 1, asIs: true }], density: 0.9, shade: 0.7 }, { role: 'ground', members: [{ id: 'grass', ratio: 1, asIs: true }], density: 1 }] },
  { id: 'forest-waterside', name: 'Trees by water', words: ['trees by the water', 'lakeside trees', 'riverside trees', 'alder', 'alders', 'willows by the water'], note: 'alder on the wet ground, willow and birch among them (alder is a botany species now)', layers: [{ role: 'canopy', members: [{ id: 'alder', ratio: 0.6, asIs: true }, { id: 'willow', ratio: 0.2, asIs: true }, { id: 'birch', ratio: 0.2, asIs: true }], density: 0.8, shade: 0.85 }, { role: 'ground', members: [{ id: 'grass', ratio: 1, asIs: true }], density: 1 }] },
  { id: 'forest-mediterranean', name: 'Mediterranean pine and cypress', words: ['mediterranean forest', 'pine and cypress', 'umbrella pines', 'tuscan cypresses'], layers: [{ role: 'canopy', members: [{ id: 'stone-pine', ratio: 0.6, asIs: true }, { id: 'cypress', ratio: 0.2, asIs: true }, { id: 'aleppo-pine', ratio: 0.2, asIs: true }], density: 0.6, shade: 0.6 }, { role: 'understorey', members: [{ id: 'lentisk', ratio: 1, asIs: true }], density: 0.4 }, { role: 'ground', members: [{ id: 'grass', ratio: 1, asIs: true }], density: 0.7 }] },
  { id: 'forest-cherry', name: 'Cherry blossom wood', words: ['cherry blossom wood', 'cherry blossom forest', 'sakura forest', 'sakura', 'cherry trees', 'blossom covered hills', 'flowering cherry', 'yoshino'], layers: [{ role: 'canopy', members: [{ id: 'cherry', ratio: 0.75, asIs: true }, { id: 'maple', ratio: 0.25, asIs: true }], density: 0.7, shade: 0.75 }, { role: 'ground', members: [{ id: 'grass', ratio: 0.5, asIs: true }, { id: 'fern', ratio: 0.5, asIs: true }], density: 0.9 }] },
  /* scattered shrubs over a hillside, a shrub layer with no canopy over it */
  /* the jungle in clear storeys, emergent to herbs, a trunk zone between; walkable (open understorey) and dense */
  ...Object.entries(STOREY_PRESETS).map(([k, P]) => ({ id: 'forest-' + k, name: P.name, words: [...P.words, 'jungle', 'rainforest', 'tropical forest'], note: 'storeys: emergent 45-60 m, canopy 25-40 m, sub-canopy 10-20 m, understorey 1-6 m, herbs under 1 m; no crown leaves ' + P.trunkZone.join(' to ') + ' m', layers: storeyLayers(k, JUNGLE_MIX) })),
  ...jungleCarpetPresets(),   /* Amazon, Borneo, clearing edge, river bank, river at golden hour, each with a walkable and a dense variation (jungle-carpets.js, retired stands) */
  { id: 'forest-shrubs-hill', name: 'Shrubs on a hill', words: ['distant shrubs on hill', 'shrubs on a hill', 'scattered shrubs', 'bushes on the hillside', 'scrub', 'hillside scrub', 'gorse and hawthorn'], layers: [{ role: 'understorey', members: [{ id: 'hawthorn', ratio: 0.75, asIs: true }, { id: 'hazel', ratio: 0.25, asIs: true }], density: 0.14 }, { role: 'ground', members: [{ id: 'grass', ratio: 1, asIs: true }], density: 1 }] },
];
placeCarpetRows(FOREST_PRESETS);   /* appended only; every older preset stays as it was (saved towns expand g.forest from this list) */
if (LEAF.has('yoshino')) FOREST_PRESETS.splice(FOREST_PRESETS.findIndex((p) => p.id === 'forest-cherry') + 1, 0, CHERRY_WOOD);   /* beside the old one, with the new trees on */
withLitter(FOREST_PRESETS);   /* the floor under every forest: fallen leaves, twigs, bark and wood patches (forest-litter.js) */
for (const P of FOREST_PRESETS) if (Array.isArray(P.layers)) P.layers = P.layers.map(layerMembers);   /* every preset in the one form, members (the storeys, the jungles and the litter are made as mix lists) */
/* the planner's own rules for the tile planner (carpet-tiles.js plants any tile alone with the same rules); nothing here changes planLayers */
export const PLAN_PARTS = { CROWN, TRIES, clumpKeep, placedOnly, heightRule, heightPass, sc3, hash2, vnoise, effSize };
