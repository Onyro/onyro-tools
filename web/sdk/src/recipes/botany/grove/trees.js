/* they come back one at a time */
// trees.js: (Jungle build: extends the trees build with blades, buttresses, palm rings, moss, sheen, stand light and anchors.) three.js 0.187.0, WebGPU renderer, TSL. Nothing is loaded: branches, leaf sprays, bark and impostors are all made here. createTree({ THREE, TSL, renderer?, species, seed, height, knobs, colours: { bark, leaf, leafLit, leafUnder?, barkUpper? } }) createGrove({...same, members: [{ species, x, z, h, seed?, lean? }] }) two or more trees grown into one crown createForest({ THREE, TSL, renderer, trees: [{ species, x, z, h, seed, y? }], knobs, colours, variants? }) any of them with service: { lod, height?, fov? }: drawn, culled and LOD'd by the shared LOD service (../generative-lens-lod) instead of our own instancing; the host adds lod.group and calls lod.update(dt) after world.update() each returns { group, lod(level), set(knobs), update(dt, wind, camera?), bake(renderer), stats, dispose() } Methods (no code copied): space colonisation (Runions, Lane & Prusinkiewicz 2007), pipe-model radii (Shinozaki 1964), layered trunk/branch/leaf wind after SpeedTree, hemi-octahedral impostors after Ryan Brucks (2018). The recipe shape (branch tubes + leaf cards + plain knobs) follows ez-tree by Dan Greenheck (MIT); written fresh here.
import { reallyDrawn, MISS_MAX } from '../../../speed/really-drawn.js';   /* a card's row counts when it was really drawn */
import { revOf } from '../../../speed/depth-mode.js';
import { detailLayers, shadowLean } from '../../../shading/detail-layers.js';
import { SPECIES, SPRAYS, LEAF_TILES } from './tree-species.js';
import { KNOBS, knobDefaults } from './tree-presets.js';
import { cloudsOf, inCloud, cloudShare, growReach, smoothWood, collar, easeAxis, cloudAt, taperWood, limbSwell, joinSwell, knotAt, crotchNormal, faceNormals, pipeGirth, hangStrands } from './tree-habit.js';
import { needleSkin, needleColour } from '../needle-skin.js'; import { leafSpray } from '../leaf-spray.js'; import { blossomSkin, blossomColour } from '../blossom-skin.js'; import { twigCut, TWIGS, petalColour, needleTone } from '../twig-cut.js';
import { LEAF, leafCode, decodeLeaf, leafSurface, kindId, crownKind, bladeKind } from '../leaf-real.js';   /* the leaf up close; off: nothing of it is made */
import { mulberry32Raw } from '../../../attrs/noise.js';
import { platesOf, billowsOf, inBillow, growLimbs, tiersOf, inBough, growBoughs, curtainCards, balance, addSnags } from './better-trees.js';
import { livedKnobs, livedNeighbours, livedTurn, livedShape } from '../lived.js';
import { barkId, BARKS, plateTexels, REAL_BARKS, GROVE_KIND, SET_ROWS, groveCode } from '../bark.js'; import { barkReal } from '../bark-real.js';   /* the species' bark kind is the array slice */
import { barkKleinNodes, GROVE_BARK, BARK_SLICES, KLEIN_NODES, TILE_M, barkRelief, rekeyOn as rekeyOnK, BARK_STRETCH } from '../bark-klein.js';
import { closeDetail, barkSwitchU as closeSwitchU, pixelAt } from '../../../shading/close-detail.js'; import { newLook } from '../../../shading/look-rounds.js'; import { viewLight } from '../../../shading/view-light.js';
import { crackHeight } from '../bark-relief.js';   /* the shader's deep and large cracks pushed into the full-detail trunk at build time */
import { sceneBake, bakeKey } from '../../../lens/scene-bake.js';
import { budgetedCompile } from '../../../lens/slice-pace.js';   /* the impostor compile awaits prepare and holds its target */
import { sceneWind, createSwayRig, WIND } from '../../../fields/wind.js';
import { whenClusteredKind, whenClustered, bakedRoute } from '../../../speed/meshlet-baked.js';
import { createSolidRoute, meshletLive } from '../../lod-solid.js';   /* the card-free crown's plain route when the meshlets are off */
import * as WW from '../whole-woods.js';
import { CROWN, leafTemplates, cardsOfLeafGeometrySteps, innerCardsSteps, joinCards, crownPlan, corePlan, skinOf, leafCrownRange, withBacksSteps, NEEDLE_SIZE_ERR } from './leaf-crown.js';   /* the beech crown as real leaf geometry */
import { bladeLeafMesh, bladeColour } from './blade-crown.js';   /* blades as solid geometry for the meshlet route */
import { maskCoverage } from '../../../materials/blocks/translucent.js';
import { leafLight, declareLeaf, crossCrown } from '../leaf-light.js';   /* the leaf's light through is the translucent block, one source with the ours engine */
import { speedQ, LOCKED_ON } from '../../../speed/locked.js';
import { marchOn, marchNodes, MARCH } from '../../impostor-march.js';   /* the far card marched in depth, after SamG's SmartImposter (MIT); Switches > Plants in depth at mid range */
/* the one wind is on with the bark on meshlets (?meshlettrees=1), so bark and leaves lean together; ?onewind=1 or 0 decides it either way */
const ONE_WIND = (() => { try { const q = new URLSearchParams(globalThis.location?.search ?? ''), o = q.get('onewind'); return o != null ? o !== '0' : LOCKED_ON.wholewoods === '1'; } catch { return false; } })();   /* whole woods (locked on, ?wholewoods=1) turns the one wind on: bark and leaves lean together */
/*
 * THE SOLID NEAR BARK off the LOD service (a playground's tree,
 * a world with our own instancing). r187's meshlet pipeline refuses the grove bark (outputNode: the bake and debug views; maskShadowNode: the level dither) and reads no per-object slots, so the near
 * level's bark gets a second mesh: one InstancedMesh a variant with the solid bark material (solidBark: no positionNode, outputNode or mask, the slot values in vertex attributes), its instance
 * matrices the near trees' places (and the one wind's lean, the same formula as the leaves' shader), shown only once the hybrid has its clusters; the dithered bark then hides. The mid and far
 * levels keep their fade. Only with the hybrid live and Plants on meshlets on (the hybrid's own switch: ?meshletproxy=1 or gl.speed.meshletproxy), the grove's own wind still or the one wind on
 * , the debug view off. ?solidnear=0 keeps the old path; globalThis.__noSolidNear = true turns it off live (one load, before and after).
 */
const solidNearWanted = () => { try { const q = new URLSearchParams(globalThis.location?.search ?? ''); if (q.get('solidnear') === '0') return false; const p = q.get('meshletproxy'); if (p != null) return p === '1' || q.get('solidnear') === '1'; const ls = globalThis.localStorage; return ls?.getItem('gl.speed.meshletproxy') === '1' || JSON.parse(ls?.getItem('gl.sw') ?? '{}')?.meshletproxy === true || q.get('solidnear') === '1'; } catch { return false; } };   /* read when the hybrid is first seen (the Switches write the address on load) */
const SN_SMOOTH = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/* ?beechbaked=1 draws a beech's bark AND crown as one baked mesh a variant on meshlets (leaf clusters of real opaque leaves, leaf-crown.js); =all every leafy plant; ?beechtris=N the leaf triangles a variant; off by default */
const CROWN_Q = (k) => { try { return speedQ(k); } catch { return null; } };   /* locked-on switches need no address */
const CROWN_TRIS = +(CROWN_Q('beechtris') ?? CROWN.defaultTarget);
/*
 * THE CARD-FREE CROWN FOR EVERY SPECIES. The knob cardFree (1: the crown is real leaves, the species' own form,
 * leaf-crown.js FORMS) asks for it per tree, so a playground or a wood's species can; The leaf target is the form's own (shrubs less, needles more)
 */
const crownTarget = (T) => (CROWN_Q('beechtris') != null ? CROWN_TRIS : T.target ?? CROWN.defaultTarget);
/*
 * a WOOD's crown (the near crown gate, crownGateRun) is the lean crown: leaves only (the bark stays the service's own near level), its leaf triangle
 * target x CROWN_WOOD (fewer, larger leaves: crownPlan grows them to keep the cover, to its cap), position, normal and ONE colour attribute (sbA: colour + the sky occlusion already applied) instead of
 * bark + leaves with nine floats of bark data on every leaf vertex: 116 -> 40 bytes a vertex in the geometry and in the pipeline's cluster store. ?woodcrown=N the share (default 0.4: Beech wood 1465 MB against 1174 with cards, 0.5 read 1545), ?woodcrown=full the
 * old whole crown (bark + leaves, solid bark attributes)
 */
const CROWN_WOOD_Q = CROWN_Q('woodcrown'), CROWN_WOOD = CROWN_WOOD_Q === 'full' ? null : Number.isFinite(+CROWN_WOOD_Q) && CROWN_WOOD_Q !== null && CROWN_WOOD_Q !== '' ? Math.max(0.1, Math.min(1, +CROWN_WOOD_Q)) : 0.4;
/* does this tree wear the new leaf here (leaf-real.js: its species is in the app, or the trial is on)? */
const leafNew = (P) => LEAF.on || LEAF.has((P.desc ?? P).roots?.[0]?.species);
const crownKeyOf = (P, g) => `${solidClusterKey(P, g)}|${CROWN.tag}|${P.crown.form}|${P.crown.target}|${CROWN_SIDES}${CROWN_BACKS ? 'b' : ''}|${CROWN_INNER}${P.crown.lean ? '|lean' : ''}${LEAN_JUNGLE && P.desc.jungle ? '|jl2' : ''}${leafNew(P) ? '|lf2' : ''}${P.crown.two ? '|2s' : ''}`;
/*
 * WHOLE WOODS ON MESHLETS (?wholewoods=1, Switches row "Whole woods on meshlets"). Every grove tree on a
 * service is card-free at every distance: its whole crown (bark and leaves, one mesh a variant, leaf target x CROWN_WOOD) on the meshlet route, whose clusters lower the detail by distance (the foliage levels
 * thin the leaves and grow the survivors, meshlet-cluster-core.js); no mid cards. On the small-card tier (globalThis.__deviceBudget.small) the far card stays as the fallback: the crown is gated at the far
 * switch point (crownGateRun) and the far card draws beyond it. Meshlets off: the crown route refuses it and the cards stay.
 */
const WHOLE = CROWN_Q('wholewoods') === '1';
/*
 * THE STAND SHADE AS A PER-INSTANCE TINT. A jungle stand's plants read the canopy cover map by world position in their shader (stand(): standOn), which a solid crown cannot do (one geometry a variant, shared by every
 * instance), so a stand's crowns never left the cards. Now the map is read on the CPU at each instance (standTint) and written as its instance colour, the sun and sky terms of stand() at the plant's middle height averaged: the shaded
 * understorey is darker, the emergent giants full, with no world-position map in the solid shader. The crown is wanted for every plant of a stand (no cardFree knob needed); ?standtint=0 gives the old behaviour (cards in a stand).
 */
const STAND_TINT = (() => { try { return new URLSearchParams(globalThis.location?.search ?? '').get('standtint') !== '0'; } catch { return true; } })();
/* the jungle species (desc.jungle) and the blade plants (desc.solidBlades: palms, herbs, aroids, epiphytes, lianas, the understorey) are whole woods of their own: the solid crown at every distance, no cards under it, on live meshlets. ?junglemeshlet=0 gives the cards back */
const JUNGLE_MESHLET = (() => { try { return new URLSearchParams(globalThis.location?.search ?? '').get('junglemeshlet') !== '0'; } catch { return true; } })();
const jungleOf = (P) => JUNGLE_MESHLET && !!(P?.desc?.jungle || P?.desc?.solidBlades);
const crownWanted = (P, K, whole = WHOLE) => whole || jungleOf(P) || (P.desc.K ?? K)?.cardFree > 0 || (STAND_TINT && (P.worldU ?? P.U)?.standOn?.value > 0);
/** what the path tracer takes for a solid crown (pathtrace/bvh.js reads userData.ptMaterial before the material's colour, which is one shared white): the mean of the colours baked in sbA, rough, two sided */
const crownPt = (geo) => { const a = geo?.attributes?.sbA; if (!a) return null; const n = a.count, step = Math.max(1, Math.floor(n / 4000)); let r = 0, g = 0, b = 0, k = 0; for (let i = 0; i < n; i += step) { r += a.getX(i); g += a.getY(i); b += a.getZ(i); k++; } return k ? { albedo: [r / k, g / k, b / k], rough: 0.8, metal: 0, transmission: 0, ior: 1.5, emissive: [0, 0, 0], twoSided: true, tint: [1, 1, 1] } : null; };
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** the instance colour [r, g, b] a stand gives a plant at it (x, y, z, scale): near 1 in the open, down to 0.2 under a thick closed canopy; null when the world has no stand */
function standTint(P, it) {
  const U = P.worldU ?? P.U; if (!(U?.standOn?.value > 0)) return null;
  const tex = U.standTex?.value, d = tex?.image?.data, N = tex?.image?.width | 0; if (!d || !N) return null;
  const b = U.standBox.value, sam = (x, z) => { const u = (x - b.x) / b.z, v = (z - b.y) / b.w; if (u < 0 || u > 1 || v < 0 || v > 1) return [0, 0]; const i = Math.min(N - 1, Math.floor(u * N)), j = Math.min(N - 1, Math.floor(v * N)), o = (j * N + i) * 4; return [d[o] / 255, d[o + 1] / 255]; };
  const H = (P.H ?? P.desc?.H ?? 8) * (it.scale ?? 1), y = (it.y ?? 0) + H * 0.45, here = sam(it.x, it.z), hm = here[1] * 80, below = sstep(hm + 3, hm - 5, y);
  const sd = U.sunDir?.value ?? { x: 0, y: 1, z: 0 }, k = Math.max(sd.y, 0.2), run = Math.max(hm - y, 0), q = sam(it.x + sd.x / k * run, it.z + sd.z / k * run);
  const sun = 1 - q[0] * below * (U.standDensity?.value ?? 1), sky = 1 - here[0] * below * 0.7;
  /* a colour, not one number: the sun term is the warm light, the sky term the cool one, so a plant in a pool of sun reads warm and one under the canopy reads cool and dark, as stand() lit it */
  const m = 0.5 * sun + 0.5 * sky, w = 0.14 * (sun - sky), cl = (v) => Math.max(0.2, Math.min(1.05, v));
  return [cl(m + w), cl(m + w * 0.2), cl(m - w)];
}
/** a placement list for the solid kinds of a plant in a stand: each entry carries its tint (the solid route writes it as the instance colour); the list itself otherwise */
const tintedList = (P, list, inst = P.instances) => { if (!STAND_TINT || !((P.worldU ?? P.U)?.standOn?.value > 0)) return list; return list.map((e, i) => { const t = inst[i] ? standTint(P, inst[i]) : null; return t == null ? e : { ...e, tint: t }; }); };
/* a card-free crown with the meshlet path off (a playground, a lone tree): drawn whole as a plain instanced mesh while its instances stay few (CROWN_PLAIN triangles in all); more goes back to the cards */
/*
 * ONE GROVE STATE PER PAGE. from the sdk's
 * modules): two module copies, each with its own build queue (and its own 8 ms a frame), grove materials, shared-variant table, draw gate and leaf atlas. Every copy now takes the one set kept on
 * globalThis.__groveOne, so the page has one queue, one budget, one set of materials and one variant table whichever copy a wood came from. ?groveone=0 keeps a state per copy (the before).
 */
const ONE_STATE = (() => { const fresh = () => ({ queue: { budget: 8, slice: 4, jobs: [], raf: 0, stepT0: undefined }, shaders: new WeakMap(), kinds: new WeakMap(), gates: new WeakMap(), atlas: null, copies: 0 });
  let off = false; try { off = new URLSearchParams(globalThis.location?.search ?? '').get('groveone') === '0'; } catch { off = false; }
  const S = off ? fresh() : (globalThis.__groveOne ??= fresh()); S.copies++; return S; })();
/* may a world with no LOD service (a playground) draw its stand's crowns as one solid mesh: only where the meshlet pipeline draws them by levels (its toggle is on or the path is live); never as plain full-detail meshes */
const ownMeshletOK = () => { try { return meshletLive() || globalThis.localStorage?.getItem('gl.pg.meshlets') === '1'; } catch { return false; } };
const CROWN_PLAIN = 4e6, PLAIN_ROUTES = new WeakMap();
/* a species whose description asks for solidBlades (understorey.js) is a crown with its blades as solid geometry (blade-crown.js), or its bark alone */
const crownCan = (P, shaders) => !!shaders?.solidBark && (P.desc.solidBlades || (P.geo[0].leaf.index.count > 0 && !P.geo[0].blade.index.count && !!P.geo[0].leaf.attributes.info)) && (P.U.standOn.value <= 0 || STAND_TINT) && P.geo[0].bark.index.count > 0 && !!P.geo[0].bark.attributes.normal && !!P.geo[0].bark.attributes.buv;
/* why a variant that asked for a card-free crown has none (globalThis.__crownWhy: asked, the first failing condition by name, no solid route, taken, refused with the route's reasons) */
const crownWhyNot = (P, shaders) => !shaders?.solidBark ? 'no solid material' : P.desc.solidBlades ? (P.U.standOn.value > 0 && !STAND_TINT ? 'stand map' : !(P.geo[0].bark.index.count > 0) ? 'no bark' : '') : !(P.geo[0].leaf.index.count > 0) ? 'no leaves' : P.geo[0].blade.index.count ? 'blades' : P.U.standOn.value > 0 && !STAND_TINT ? 'stand map' : !(P.geo[0].bark.index.count > 0) ? 'no bark' : !P.geo[0].bark.attributes.normal ? 'no bark normal' : !P.geo[0].bark.attributes.buv ? 'no bark buv' : !P.geo[0].leaf.attributes.info ? 'no leaf info' : '';
/*
 * WHOLE WOODS ONLY ON LIVE MESHLETS, WITHIN A BUDGET. The meshlet route refused the crowns (the path not live there: not on, not started, or fallen back) and the plain route below took every variant
 * under CROWN_PLAIN, so each tree drew its whole 560 k-triangle crown with no levels. Now a whole wood never takes the plain route: with the meshlet path not live (waited for up to 20 s while it starts)
 * or the wood's crowns past WHOLE_MB (a small card 450 MB, else 1800; ?wholemb=N), a variant keeps its cards; the path falling back later rebuilds the world on cards (update). Why, for the chip:
 * globalThis.__wholeWoods { on, crowns, cards, why, usedMB, budgetMB } and the window event 'lens:wholewoods'.
 */
const HERO_N = 4, HERO_CAP_TRIS = 2200000, HERO_ON = CROWN_Q('herocrown') !== '0';   /* a lone tree's full crown (?herocrown=0 the wood's lean one) */
const WHOLE_CAP_TRIS = 580000;   /* meshlet-baked.js takes a kind of at most 1.5 x its 400 k slice (600 k) */
/* the budget, the reasons and the meshlet state are the one whole-woods policy (../whole-woods.js), shared with our engine's woods (treefield.js) and the recipe members */
const wholeNote = (k, why = '') => WW.wholeNote(k, why, 'grove'), WHOLE_MB = WW.WHOLE_MB, WHOLE_BYTES_PER_TRI = WW.WHOLE_BYTES_PER_TRI, meshletWhy = WW.meshletWhy;
const crownWhy = (k, n = 1) => { const W = (globalThis.__crownWhy ??= { whole: WHOLE }); W[k] = (W[k] ?? 0) + n; return W; };
const plainCrownRoute = (THREE, lod) => { let r = PLAIN_ROUTES.get(lod); if (r) return r; const group = new THREE.Group(); group.name = 'grove-crown-plain'; (lod.group ?? lod.solidGroup)?.add?.(group);
  r = createSolidRoute({ THREE, group, cfg: { needMeshlet: false, sliceTris: 1e9, kindBudget: 1e9, clusterBudget: 1e9 } }); PLAIN_ROUTES.set(lod, r); return r; };
/* ?leafsides=2 gives every crown leaf its back face (one faced by default: the meshlet pipeline draws FrontSide only); ?leafinner=0 leaves the inner wood bare, =N sets the inner sprays' share of the tip cards (default 0.55) */
/* LEAF BACKS ON MESHLETS (on; ?leafbacks=0 or the Switches row off): the one faced crown gets every leaf's back face added as geometry (leaf-crown.js withBacks), the front faces unchanged */
const LEAN_JUNGLE = CROWN_Q('leancrown') !== '0';   /* ?leancrown=0 the jungle's old crowns (560 k leaf triangles each), for a before and after on one build */
const CROWN_BACKS = CROWN_Q('leafsides') !== '2', twoFaced = (T) => CROWN_BACKS && T.backs !== false;   /* blossom has no back faces */
const CROWN_SIDES = CROWN_Q('leafsides') === '2' ? 2 : 1, CROWN_INNER = CROWN.innerFrac;
/*
 * LIGHT INSIDE THE CROWN, for cards, card-free crowns and far cards alike. The density grid's open sky (the share of sky a point sees through the crown, already read
 * by every leaf: the cards' varying, sbA.w on the card-free crowns) stands for the depth into the crown from its hull: deep leaves take a darker, cooler albedo (the sky light that reaches them is blue and
 * dim), outer leaves a little brighter; light through the leaves (the back lobe and the shaded-side transmission) comes out warm and saturated, as sun through a green leaf does. The card-free crowns had
 * no light through them at all: they now take the same two terms from the one sun (CLU, written by every world's set). Knob crownDepth (look, live); Switches "Light inside tree crowns" (?crownlight=0
 * the old look; globalThis.__crownLight = false turns it off live, for one-load before and after). No vertex bytes: the depth is the sky value each leaf already carries.
 */
const bakeK = (K) => { if (!K) return K; const { crownDepth, seekLight, limbDroop, history, crownRound, branchLevels, ...r } = K; void crownDepth; if (crownRound != null && crownRound !== 1) r.crownRound = crownRound; if (branchLevels) r.branchLevels = branchLevels; if (history) r.history = history; if (seekLight) r.seekLight = seekLight; if (limbDroop) r.limbDroop = limbDroop; return r; };

// ---------------------------------------------------------------- small maths
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function rng(seed) {
  let a = (seed * 2654435761) >>> 0 || 1;
  return mulberry32Raw(a);
}
export function hash3(x, y, z, s) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1440662683) + Math.imul(s | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function vnoise3(x, y, z, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const fx = x - xi, fy = y - yi, fz = z - zi, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), uz = fz * fz * (3 - 2 * fz);
  const c = (i, j, k) => hash3(xi + i, yi + j, zi + k, s);
  return lerp(lerp(lerp(c(0, 0, 0), c(1, 0, 0), ux), lerp(c(0, 1, 0), c(1, 1, 0), ux), uy),
    lerp(lerp(c(0, 0, 1), c(1, 0, 1), ux), lerp(c(0, 1, 1), c(1, 1, 1), ux), uy), uz);
}
// compass degrees â†’ unit xz (0 = north = âˆ’z, 90 = east = +x)
export const compass = deg => [Math.sin(deg * Math.PI / 180), -Math.cos(deg * Math.PI / 180)];
const norm3 = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const randUnit = r => { const z = r() * 2 - 1, a = r() * Math.PI * 2, s = Math.sqrt(1 - z * z); return [s * Math.cos(a), z, s * Math.sin(a)]; };
const rotAbout = (v, ax, ang) => { /* Rodrigues */
  const c = Math.cos(ang), s = Math.sin(ang), d = dot3(ax, v), x = cross3(ax, v);
  return [v[0] * c + x[0] * s + ax[0] * d * (1 - c), v[1] * c + x[1] * s + ax[1] * d * (1 - c), v[2] * c + x[2] * s + ax[2] * d * (1 - c)];
};

// ---------------------------------------------------------------- the branch graph
const F_TRUNK = 1, F_GROW = 2, F_TWIG = 4, F_DEAD = 8, F_STUB = 16, F_GONE = 32;
class Graph {
  constructor() { this.x = []; this.y = []; this.z = []; this.parent = []; this.flag = []; this.root = []; this.kids = []; }
  get n() { return this.x.length; }
  add(x, y, z, parent, flag, root) {
    const i = this.x.length; this.x.push(x); this.y.push(y); this.z.push(z); this.parent.push(parent); this.flag.push(flag); this.root.push(root); this.kids.push([]);
    if (parent >= 0) this.kids[parent].push(i); return i;
  }
  p(i) { return [this.x[i], this.y[i], this.z[i]]; }
}

// ---------------------------------------------------------------- describing a plant
// A plant description is plain data: roots (stems with their own species and knobs), crown envelopes, and how to
// grow. createTree / createGrove / hedge.js all make one and hand it to buildPlant.
function trunkOffset(R, y) { /* the stem's xz offset from its base at height y (lean grows with height, plus a bow) */
  const t = clamp(y / R.H, 0, 1.2), T = R.sp.trunk;
  const lean = R.lean, bow = Math.sin(Math.PI * Math.min(t, 1)) * T.sweep * R.H * (R.shape ? 0.15 : 1);   /* the bow of a trunk with a history is in its own line (R.shape); the species' small one stays a little */
  const ls = R.shape ? R.shape(t) : Math.pow(t, 1.3);   /* a trunk with a history has its own line (lived.js livedShape: a tilt, a curve back upright, an S) */
  const kk = T.kink ? T.kink * R.H * smooth(T.kinkAt ?? 0.6, 1.05, t) * Math.min(1.6, R.K.gnarl) : 0;   /* a bent leader (better-trees.js) */
  return [lean[0] * R.H * ls + R.bowDir[0] * bow + (kk ? R.bowDir[1] * kk : 0), lean[1] * R.H * ls + R.bowDir[1] * bow - (kk ? R.bowDir[0] * kk : 0)];
}

function makeEnvelope(R) {
  const c = R.sp.crown, K = R.K, H = R.H, a = K.age;
  const y0 = clamp(c.base * K.crownBase * H, 0.02 * H, 0.85 * H), y1 = c.top * H;
  const W = c.width * K.crownWidth * H * (0.85 + 0.25 * a);
  const ex = Math.log(0.5) / Math.log(clamp(c.peak, 0.08, 0.92));
  const prof = t => Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(t, ex))), c.round * (K.crownRound ?? 1));   /* the Crown roundness slider */
  const wb = K.windBent, wd = compass(K.windBentDir), shear = wb * 0.32 * H;
  const irr = c.irregular * (0.7 + 0.6 * K.gnarl / 2.5 + 0.3 * a);
  const seed = R.seed * 31 + 7;
  const axis = y => { const t = clamp((y - y0) / (y1 - y0), 0, 1), o = trunkOffset(R, Math.min(y, y0 + 0.5 * (y1 - y0))); return [R.x + o[0] + wd[0] * shear * t, R.z + o[1] + wd[1] * shear * t]; };
  const s = (x, y, z) => {
    const t = (y - y0) / (y1 - y0); if (t <= 0 || t >= 1) return 9;
    const [ax, az] = axis(y), dx = x - ax, dz = z - az, d = Math.hypot(dx, dz) + 1e-6, th = Math.atan2(dz, dx);
    const n = vnoise3(Math.cos(th) * 1.7 + 11, t * 2.6, Math.sin(th) * 1.7, seed) * 0.65 + vnoise3(Math.cos(th) * 4 + 3, t * 6, Math.sin(th) * 4, seed + 1) * 0.35;
    // lumps: the outline bulges and dents in 3D, so clumps stand proud and the silhouette is never a smooth dome
    const ls = 1 / (c.lobeSize * H * 1.1), lump = vnoise3(x * ls, y * ls, z * ls, seed + 3) * 0.7 + vnoise3(x * ls * 2.2, y * ls * 2.2, z * ls * 2.2, seed + 4) * 0.3;
    let r = W * prof(t) * (1 + irr * (2 * n - 1)) * (1 + (c.lumps ?? 0.35) * (2 * lump - 1));
    r *= 1 - wb * 0.55 * Math.max(0, -(dx * wd[0] + dz * wd[1]) / d); /* the windward side stays thin */
    return d / Math.max(r, 1e-4);
  };
  const reach = W * (1 + irr) + Math.abs(shear) + Math.hypot(R.lean[0], R.lean[1]) * H + c.width * H * 0.2;
  const box = [R.x - reach, y0, R.z - reach, R.x + reach, y1, R.z + reach];
  return { y0, y1, W, s, axis, box, R, prof };
}

// one tree's root record
function describeRoot(species, { x = 0, z = 0, H, seed = 1, K, lean = 0, leanDir }) {
  const sp = SPECIES[species]; if (!sp) throw new Error(`unknown species ${species}`);
  const r = rng(seed * 7 + 3);
  const ld = compass(leanDir ?? K.leanDir), wd = compass(K.windBentDir);
  const leanAmt = sp.trunk.lean * (0.5 + r()) + K.lean + lean;
  const la = livedTurn(K, r() * Math.PI * 2); /* the species' own lean goes any way; the knob's lean goes leanDir */
  const own = K.history > 0 ? 0.12 : 1;   /* the history's own spread of leans is the lean; the species' small one stays a little */
  const L = [Math.cos(la) * own * sp.trunk.lean * (0.5 + r()) + ld[0] * (K.lean + lean) + wd[0] * K.windBent * 0.1,
    Math.sin(la) * own * sp.trunk.lean * (0.5 + r()) + ld[1] * (K.lean + lean) + wd[1] * K.windBent * 0.1];
  const ba = r() * Math.PI * 2;
  const R = { species, sp, x, z, H, seed, K, lean: L, leanAmt, bowDir: [Math.cos(ba), Math.sin(ba)], shape: livedShape(K, seed) };
  R.env = makeEnvelope(R);
  return R;
}

export function describeTree({ species, seed = 1, height, knobs = {}, x = 0, z = 0, lean = 0, leanDir }) {
  const K = livedKnobs({ ...knobDefaults(), ...knobs }, species, seed), sp = SPECIES[species];   /* its history, from its species and seed (the same object when it has none) */
  const H = height ?? sp.height;
  const root = describeRoot(species, { x, z, H, seed, K, lean, leanDir }), nb = livedNeighbours(K, seed, x, z, root.env.W);
  return { key: `${species}|${seed}|${H.toFixed(2)}${sp.rev ? '|r' + sp.rev : ''}`, roots: [root], K, seed, H, jungle: !!sp.region, ...(nb ? { neighbours: nb } : {}) };   /* a jungle species (jungle-species.js region) draws as its solid crown on meshlets wherever a carpet or a stand places it */
}

// ---------------------------------------------------------------- growing
function growTrunks(G, desc, rnd) {
  desc.roots.forEach((R, ri) => {
    const T = R.sp.trunk, H = R.H, step = R.sp.grow.step * H, y0 = R.env.y0;
    const top = y0 + T.leader * (R.env.y1 - y0);
    const nStems = T.stems || 1;
    for (let s = 0; s < nStems; s++) {
      // shrubs: several stems from the ground, splayed outward
      const sa = (s / nStems) * Math.PI * 2 + rnd() * 1.2, sr = nStems > 1 ? T.stemSpread * (0.3 + 0.7 * rnd()) : 0;
      const bx = R.x + Math.cos(sa) * sr, bz = R.z + Math.sin(sa) * sr;
      const splay = nStems > 1 ? T.leaderAngle * (0.6 + 0.8 * rnd()) : 0;
      const stemTop = nStems > 1 ? top * (0.75 + 0.35 * rnd()) : (T.leaders > 1 ? T.splitAt * H : top);
      let prev = G.add(bx, T.buttress ? -0.7 : -0.25, bz, -1, F_TRUNK, ri);
      const bh = T.buttress ? T.buttress.height * H : 0;
      const ys = []; for (let y = 0; y < bh; y += step * 0.3) if (y > 0) ys.push(y);
      const n0 = Math.max(3, Math.ceil((stemTop - bh) / step));
      for (let k = 1; k <= n0; k++) ys.push(bh + (stemTop - bh) * k / n0);
      let px = bx, pz = bz;
      for (const y of ys) {
        const o = trunkOffset(R, y);
        let x = R.x + o[0] + (bx - R.x), z = R.z + o[1] + (bz - R.z);
        if (nStems > 1) { const out = Math.sin(splay) * y * (1 - 0.35 * y / stemTop); x += Math.cos(sa) * out; z += Math.sin(sa) * out; }
        if (T.twist) { const ph = T.twist * y / H * Math.PI * 2 + s; x += Math.cos(ph) * T.radius * H * 0.35; z += Math.sin(ph) * T.radius * H * 0.35; }
        const fl = F_TRUNK | (y > y0 - 0.06 * H ? F_GROW : 0);
        prev = G.add(x, y, z, prev, fl, ri); px = x; pz = z;
      }
      const n = ys.length;
      if (nStems === 1 && T.leaders > 1) {
        // a forked trunk: several leaders leave the split and arc up into the crown (olive, stone pine, field tree)
        const split = prev, sp0 = G.p(split), phase = rnd() * Math.PI * 2;
        for (let l = 0; l < T.leaders; l++) {
          const a = phase + l / T.leaders * Math.PI * 2 + (rnd() - 0.5) * 0.8, ang = T.leaderAngle * (0.7 + 0.6 * rnd()) * (l === 0 ? 0.35 : 1);
          let d = norm3([Math.cos(a) * Math.sin(ang), Math.cos(ang), Math.sin(a) * Math.sin(ang)]);
          let p = sp0.slice(), par = split, guard = 0;
          const lTop = top * (0.85 + 0.25 * rnd());
          while (p[1] < lTop && guard++ < 200) {
            if (T.twist) d = norm3(rotAbout(d, [0, 1, 0], T.twist * 0.08));
            d = norm3([d[0] + (rnd() - 0.5) * 0.25 * R.sp.grow.gnarl, d[1] + 0.06, d[2] + (rnd() - 0.5) * 0.25 * R.sp.grow.gnarl]);
            p = [p[0] + d[0] * step, p[1] + d[1] * step, p[2] + d[2] * step];
            par = G.add(p[0], p[1], p[2], par, F_TRUNK | (p[1] > y0 - 0.06 * H ? F_GROW : 0), ri);
          }
        }
      }
    }
  });
}

/* the trees round root ri: the group's other roots and desc.neighbours, as [x, z, crown radius] */
const nbOf = (desc, ri) => [...desc.roots.filter((_, k) => k !== ri).map(R => [R.x, R.z, R.env?.W ?? R.H * 0.3]), ...(desc.neighbours ?? []).map(q => [q[0], q[1], q[2] ?? 4])];
function* sampleAttractors(desc, rnd) {   /* steps: yields when the step's time slice is spent (due) */
  const out = [], seen = new Set();
  for (let ri = 0; ri < desc.roots.length; ri++) {
    const R = desc.roots[ri], c = R.sp.crown, K = R.K, H = R.H, env = R.env;
    if (seen.has(env)) continue; seen.add(env);
    const count = Math.round(c.attractors * (env.attractorScale || 1) * (0.55 + 0.6 * K.age) * K.branchDensity);
    const clump = clamp(c.clump * K.clumping, 0, 0.97), holes = clamp(c.holes * K.gaps + 0.12 * (K.age - 0.5), 0, 0.85);
    const lobeR = c.lobeSize * H, hs = 1 / (c.holeScale * H);
    if (c.clouds) {   /* a crown of many small clouds; its limbs have already reached them (growReach) */
      const Q = cloudsOf(R, env), A = Q.reduce((a, q) => a + q.r * q.r, 0); env.lobeR = 0; env.ri = ri; env.pads = true;
      for (const q of Q) for (let k = Math.max(3, Math.round((count * c.clouds.fill * q.r * q.r) / A)); k > 0; k--) { const p = inCloud(q, rnd), hn = vnoise3(p[0] * hs, p[1] * hs, p[2] * hs, R.seed + 5); if (hn < 0.18 + holes * 0.52) continue; out.push(p[0], p[1], p[2], ri); if ((k & 511) === 0 && due()) yield; }
      continue; }
    if (c.billows) {   /* the oak's separate billows */
      const Q = billowsOf(R, env), A = Q.reduce((a, q) => a + q.r * q.r, 0); env.lobes = Q.map((q) => q.p); env.lobeR = Q.reduce((a, q) => a + q.r, 0) / Q.length; env.ri = ri; env.pads = true;
      for (const q of Q) for (let k = Math.round((count * q.r * q.r) / A); k > 0; k--) { const p = inBillow(q, rnd), hn = vnoise3(p[0] * hs, p[1] * hs, p[2] * hs, R.seed + 5); if (hn < 0.18 + holes * 0.52) continue; out.push(p[0], p[1], p[2], ri); if ((k & 511) === 0 && due()) yield; }
      continue; }
    if (c.tiers) {   /* the spruce's whorls of hanging boughs */
      const Q = tiersOf(R, env), A = Q.reduce((a, q) => a + Math.pow(q.len, 1.5), 0); env.ri = ri; env.pads = true;
      for (const q of Q) for (let k = Math.max(4, Math.round((count * Math.pow(q.len, 1.5)) / A)); k > 0; k--) { const p = inBough(R, env, q, rnd), hn = vnoise3(p[0] * hs, p[1] * hs, p[2] * hs, R.seed + 5); if (hn < 0.18 + holes * 0.52) continue; out.push(p[0], p[1], p[2], ri); if ((k & 511) === 0 && due()) yield; }
      continue; }
    if (c.plates) {   /* pads of foliage at uneven heights (better-trees.js), sampled straight inside each pad: a dome on a flat base */
      const Q = platesOf(R, env), A = Q.reduce((a, q) => a + q.r * q.r, 0); env.lobes = Q.map((q) => q.p); env.lobeR = Q.reduce((a, q) => a + q.r, 0) / Q.length; env.ri = ri; env.pads = true;
      for (const q of Q) for (let k = Math.round((count * q.r * q.r) / A); k > 0; k--) { const a = rnd() * 6.2832, rr = Math.sqrt(rnd()), edge = 0.78 + 0.44 * vnoise3(Math.cos(a) * 1.6, q.p[1], Math.sin(a) * 1.6, R.seed + 5), x = q.p[0] + Math.cos(a) * rr * q.r * edge, z = q.p[2] + Math.sin(a) * rr * q.r * edge, hn = vnoise3(x * hs, q.p[1] * hs, z * hs, R.seed + 9), y = q.p[1] + q.r * q.f * ((1 - rr * rr) * rnd() - 0.18 * rnd()); if (hn < 0.18 + holes * 0.52) continue; out.push(x, y, z, ri); if ((k & 511) === 0 && due()) yield; }
      continue; }
    // clump centres: near the outside of the crown
    const lobes = env.lobes = []; let tries = 0;
    while (lobes.length < c.lobes && tries++ < 4000) {
      const p = [lerp(env.box[0], env.box[3], rnd()), lerp(env.box[1], env.box[4], rnd()), lerp(env.box[2], env.box[5], rnd())];
      const s = env.s(...p); if (s > 0.45 && s < 0.95 && lobes.every(l => Math.hypot(l[0] - p[0], l[1] - p[1], l[2] - p[2]) > lobeR * 1.2)) lobes.push(p);
    }
    env.lobeR = lobeR; env.ri = ri;
    tries = 0;
    let got = 0;
    while (got < count && tries++ < count * 120) {
      if ((tries & 511) === 511 && due()) yield;
      const p = [lerp(env.box[0], env.box[3], rnd()), lerp(env.box[1], env.box[4], rnd()), lerp(env.box[2], env.box[5], rnd())];
      const s = env.s(...p); if (s > 1) continue;
      let w = lerp(1, smooth(0.35, 0.9, s), c.shell);
      // lobeFlat < 1: clumps are pads, squashed and flat on top (Scots pine), not balls
      const fl = c.lobeFlat ?? 1, fy = 1 / (fl * fl);
      if (lobes.length) { let m = 1e9; for (const l of lobes) { const dy = p[1] - l[1]; m = Math.min(m, (p[0] - l[0]) ** 2 + dy * dy * (dy > 0 ? fy * fy : fy) + (p[2] - l[2]) ** 2); } w *= lerp(1, Math.exp(-m / (lobeR * lobeR)), clump); }
      const hn = vnoise3(p[0] * hs, p[1] * hs, p[2] * hs, R.seed + 5) * 0.7 + vnoise3(p[0] * hs * 2.3, p[1] * hs * 2.3, p[2] * hs * 2.3, R.seed + 9) * 0.3;
      if (hn < 0.18 + holes * 0.52) w *= 0.03;
      /* seekLight thins the crown where it reaches into a neighbour's (the group's other trunks, desc.neighbours): a crown in a wood grows away from the trees round it */
      if (K.seekLight > 0) for (const q of nbOf(desc, ri)) { const d = Math.hypot(p[0] - q[0], p[2] - q[1]), own = Math.hypot(p[0] - R.x, p[2] - R.z); if (d < q[2] * 2.5) w *= 1 - K.seekLight * 0.9 * smooth(0.3, 0.6, own / (own + d + 1e-3)); }
      if (rnd() < w) { out.push(p[0], p[1], p[2], ri); got++; }
    }
  }
  return out;
}

// space colonisation: every free attractor pulls its nearest growing node; each pulled node sprouts one step
function* colonise(G, A, desc, rnd, o = {}) {   /* steps: it yields after every growth round, so a forest's build can stop between frames (runSteps runs it straight through) */
  const nA = A.length / 4; if (!nA) return;
  const maxKids = o.maxKids ?? 3;
  const P = desc.roots.map(R => {
    const step = R.sp.grow.step * R.H * (o.stepMul ?? 1), wb = R.K.windBent, wd = compass(R.K.windBentDir);
    return { step, infl: o.infl ? o.infl * R.H : R.sp.grow.influence * step, kill: o.kill ? o.kill * R.H : R.sp.grow.kill * step,
      trop: [wd[0] * wb * 0.55, R.sp.grow.tropism, wd[1] * wb * 0.55], gnarl: R.sp.grow.gnarl * R.K.gnarl * (o.gnarlMul ?? 1), seek: clamp(R.K.seekLight ?? 0, 0, 1) };
  });
  const infl = Math.max(...P.map(p => p.infl)), cs = infl;
  const key = (i, j, k) => ((i + 512) * 1024 + (j + 512)) * 1024 + (k + 512);
  /*
 * GROWTH THAT REACTS TO SPACE (knob seekLight, 0 = the old growth, no random draw added). The wood grown so far is counted in cells two influence radii across
 * (every root's: a grove grown together counts its neighbours' wood), and each growing tip bends down that count's slope, toward open sky (an upward pull), and away from the other trunks of the
 * group and any desc.neighbours ([x, z, crown radius], trees around this one). Seeded and deterministic: it reads only the graph.
 */
  const SEEK = P.some(p => p.seek > 0), occS = cs * 2, occ = SEEK ? new Map() : null, occKey = (x, y, z) => key(Math.floor(x / occS), Math.floor(y / occS), Math.floor(z / occS));
  const occAdd = i => { const k = occKey(G.x[i], G.y[i], G.z[i]); occ.set(k, (occ.get(k) ?? 0) + 1); };
  const others = SEEK ? [...desc.roots.map((R, ri) => [R.x, R.z, R.env?.W ?? R.H * 0.3, ri]), ...(desc.neighbours ?? []).map(q => [q[0], q[1], q[2] ?? 4, -1])] : [];
  const openDir = (i, ri) => {
    const x = G.x[i], y = G.y[i], z = G.z[i], c = (dx, dy, dz) => occ.get(occKey(x + dx * occS, y + dy * occS, z + dz * occS)) ?? 0;
    const c0 = c(0, 0, 0), gx = c(1, 0, 0) - c(-1, 0, 0), gy = c(0, 1, 0) - c(0, -1, 0), gz = c(0, 0, 1) - c(0, 0, -1), m = 1 / (1 + c0 + Math.abs(gx) + Math.abs(gy) + Math.abs(gz));
    let ax = -gx * m, ay = -gy * m + 0.45, az = -gz * m;
    for (const q of others) { if (q[3] === ri) continue; const dx = x - q[0], dz = z - q[1], d = Math.hypot(dx, dz) + 1e-3, reach = q[2] * 1.6 + infl; if (d < reach) { const w = (1 - d / reach) * 1.4; ax += dx / d * w; az += dz / d * w; } }
    return norm3([ax, ay, az]);
  };
  if (SEEK) for (let i = 0; i < G.n; i++) occAdd(i);
  const grid = new Map();
  for (let a = 0; a < nA; a++) {
    const kk = key(Math.floor(A[a * 4] / cs), Math.floor(A[a * 4 + 1] / cs), Math.floor(A[a * 4 + 2] / cs));
    let b = grid.get(kk); if (!b) grid.set(kk, b = []); b.push(a);
  }
  const alive = new Uint8Array(nA).fill(1), near = new Int32Array(nA).fill(-1), nearD = new Float32Array(nA);
  for (let a = 0; a < nA; a++) nearD[a] = P[A[a * 4 + 3]].infl ** 2;
  const visit = i => {
    const x = G.x[i], y = G.y[i], z = G.z[i], ci = Math.floor(x / cs), cj = Math.floor(y / cs), ck = Math.floor(z / cs), kill2 = P[G.root[i]].kill ** 2;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) for (let dk = -1; dk <= 1; dk++) {
      const b = grid.get(key(ci + di, cj + dj, ck + dk)); if (!b) continue;
      for (const a of b) {
        if (!alive[a]) continue;
        const d2 = (A[a * 4] - x) ** 2 + (A[a * 4 + 1] - y) ** 2 + (A[a * 4 + 2] - z) ** 2;
        if (d2 < kill2) { alive[a] = 0; continue; }
        if (d2 < nearD[a]) { nearD[a] = d2; near[a] = i; }
      }
    }
  };
  yield;
  for (let i = 0; i < G.n; i++) { if ((i & 255) === 255 && due()) yield; if (G.flag[i] & F_GROW) visit(i); }
  yield;
  const maxIter = Math.max(...desc.roots.map(R => R.sp.grow.maxIter));
  const acc = new Map();
  for (let it = 0; it < maxIter; it++) {
    acc.clear();
    for (let a = 0; a < nA; a++) {
      if ((a & 1023) === 1023 && due()) yield;
      const i = near[a]; if (!alive[a] || i < 0) continue;
      const dx = A[a * 4] - G.x[i], dy = A[a * 4 + 1] - G.y[i], dz = A[a * 4 + 2] - G.z[i], l = Math.hypot(dx, dy, dz) || 1;
      let v = acc.get(i); if (!v) acc.set(i, v = [0, 0, 0]);
      v[0] += dx / l; v[1] += dy / l; v[2] += dz / l;
    }
    if (!acc.size) break;
    const added = [];
    for (const [i, v] of acc) {
      const p = P[G.root[i]], g = randUnit(rnd);
      let d = norm3(v);
      d = norm3([d[0] + p.trop[0] + g[0] * p.gnarl, d[1] + p.trop[1] + g[1] * p.gnarl, d[2] + p.trop[2] + g[2] * p.gnarl]);
      if (p.seek > 0) { const L = openDir(i, G.root[i]), s = p.seek * 0.9; d = norm3([d[0] + L[0] * s, d[1] + L[1] * s, d[2] + L[2] * s]); }
      const np = [G.x[i] + d[0] * p.step, G.y[i] + d[1] * p.step, G.z[i] + d[2] * p.step];
      if (np[1] < 0.15) continue;
      let dup = G.kids[i].length >= maxKids;
      for (const c of G.kids[i]) if ((G.x[c] - np[0]) ** 2 + (G.y[c] - np[1]) ** 2 + (G.z[c] - np[2]) ** 2 < (0.45 * p.step) ** 2) dup = true;
      if (dup) continue;
      added.push(G.add(np[0], np[1], np[2], i, F_GROW, G.root[i]));
    }
    if (SEEK) for (const a of added) occAdd(a);
    if (!added.length) break;
    for (let k = 0; k < added.length; k++) { if ((k & 255) === 255 && due()) yield; visit(added[k]); }
    yield;
  }
}

function smoothGraph(G, iters = 2) {
  for (let it = 0; it < iters; it++) {
    const nx = G.x.slice(), ny = G.y.slice(), nz = G.z.slice();
    for (let i = 0; i < G.n; i++) {
      if (G.flag[i] & F_TRUNK || G.parent[i] < 0 || G.kids[i].length !== 1) continue;
      const p = G.parent[i], c = G.kids[i][0];
      nx[i] = 0.5 * G.x[i] + 0.25 * (G.x[p] + G.x[c]); ny[i] = 0.5 * G.y[i] + 0.25 * (G.y[p] + G.y[c]); nz[i] = 0.5 * G.z[i] + 0.25 * (G.z[p] + G.z[c]);
    }
    G.x = nx; G.y = ny; G.z = nz;
  }
}

// extremities split finer: every tip forks again (and again) into twigs
function* extendTwigs(G, desc, rnd) {   /* steps: yields when the step's time slice is spent (due) */
  const tips = []; for (let i = 0; i < G.n; i++) if (!G.kids[i].length && !(G.flag[i] & F_TRUNK)) tips.push(i);
  for (const i of tips) {
    if (due()) yield;
    const R = desc.roots[G.root[i]], tw = R.sp.twig, levels = Math.max(0, Math.round(tw.splits * R.K.fineTwigs) + Math.round(R.K.branchLevels ?? 0));   /* the Branching levels slider */
    const fork = (n, level) => {
      if (level <= 0) return;
      const p = G.parent[n], d = norm3([G.x[n] - G.x[p], G.y[n] - G.y[p], G.z[n] - G.z[p]]);
      const kids = rnd() < 0.25 ? 3 : 2, len = tw.length * Math.pow(0.78, levels - level) * (0.7 + 0.6 * rnd());
      for (let k = 0; k < kids; k++) {
        const ax = norm3(rotAbout(norm3(cross3(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), d, rnd() * Math.PI * 2));
        const ang = tw.angle * (0.6 + 0.8 * rnd()) * (k === 0 ? 0.3 : 1);
        let nd = rotAbout(d, ax, ang); const g = randUnit(rnd);
        nd = norm3([nd[0] + g[0] * 0.2, nd[1] + 0.12 + R.sp.grow.tropism * 0.3 + g[1] * 0.2 + (R.K.seekLight ?? 0) * 0.35, nd[2] + g[2] * 0.2]);   /* the twigs turn up to the light */
        const end = G.add(G.x[n] + nd[0] * len, G.y[n] + nd[1] * len, G.z[n] + nd[2] * len, n, F_TWIG, G.root[n]);
        fork(end, level - 1);
      }
    };
    if (G.parent[i] >= 0) fork(i, levels);
  }
}

// pipe model: a branch carries the summed cross-sections of what grows from it; the exponent is solved per stem
// so the base meets the species' trunk radius exactly
function pipeRadii(G, desc) {
  const n = G.n, tips = new Float64Array(n), r = new Float32Array(n);
  for (let i = n - 1; i >= 0; i--) { if (!G.kids[i].length) tips[i] = 1; const p = G.parent[i]; if (p >= 0) tips[p] += tips[i]; }
  const ex = desc.roots.map((R, ri) => {
    let base = 0; for (let i = 0; i < n; i++) if (G.root[i] === ri && G.parent[i] < 0) base = Math.max(base, tips[i]);
    const stems = R.sp.trunk.stems || 1;
    const rb = R.sp.trunk.radius * R.H * (0.55 + 0.9 * R.K.age) * R.K.trunkGirth / Math.sqrt(stems);
    // pipeMin: the lowest exponent allowed. 1.8 keeps temperate boles as tuned (the olive's triples at 1.45);
    // the jungle's species set 1.45 so a kapok bole reaches its girth
    return { base, area: !!R.env?.clouds && !!(R.sp.trunk.reach?.limbs || R.sp.trunk.reach?.boughs), tw: R.sp.twig.radius, e: clamp(Math.log(Math.max(base, 2)) / Math.log(Math.max(rb / R.sp.twig.radius, 1.5)), R.sp.trunk.pipeMin ?? 1.8, 3.4), rb };
  });
  for (let i = 0; i < n; i++) { const q = ex[G.root[i]]; r[i] = G.fixR?.[i] ?? (q.area ? pipeGirth(tips[i] / q.base, tips[i], q.rb, q.tw) : q.tw * Math.pow(tips[i], 1 / q.e)); if (G.wood?.[i]) r[i] = G.flag[i] & F_TRUNK ? G.wood[i] * q.rb : Math.max(r[i], G.wood[i] * q.rb); }
  // the bole keeps the species' girth even where the pipe model's exponent ran out of range; only below the crown, so
  // a leader running up into the foliage (cypress, box) still thins to a twig instead of poking out bare
  // (twisted boles, the olive, opt out: their lumps and helix at that girth fold into a flat slab at the ground)
  for (let i = 0; i < n; i++) if (G.flag[i] & F_TRUNK && !G.wood?.[i] && G.fixR?.[i] == null && !(desc.roots[G.root[i]].sp.trunk.twist > 0)) {
    const R = desc.roots[G.root[i]], y0 = R.env?.y0 ?? R.H * 0.3, T = R.sp.trunk;
    // forked trunks and multi-stemmed shrubs share the cross-section: each of n stems gets rb/âˆšn (pipe model), or
    // three olive leaders each as thick as the whole bole fuse into a slab
    const n = (T.stems || 1) * (T.leaders > 1 && G.y[i] > (T.splitAt || 0) * R.H ? T.leaders : 1);
    r[i] = Math.max(r[i], ex[G.root[i]].rb / Math.sqrt(n) * (1 - 0.4 * clamp(G.y[i] / R.H, 0, 1)) * smooth(y0 * (T.limbs ? 2.1 : 1.15), y0 * (T.limbs ? 0.5 : 0.7), G.y[i]));   /* a bole that gives off great limbs thins past them, no shoulder */
  }
  for (let i = 0; i < n; i++) if (G.flag[i] & F_TRUNK && G.fixR?.[i] == null) { const R = desc.roots[G.root[i]], q = R.sp.trunk.taper; if (q) r[i] = Math.max(r[i], ex[G.root[i]].rb * Math.pow(Math.max(0, 1 - G.y[i] / (1.01 * R.H)), q)); }   /* one mast from the ground to the tip (a spruce), its girth no longer lost where the crown starts */
  if (G.limb) for (let i = 0; i < n; i++) if (G.limb[i]) r[i] = Math.max(r[i], ex[G.root[i]].rb * G.limb[i]);
  G.r = r; G.tips = tips; G.rb = ex.map(q => q.rb);
}

/*
 * LIMBS DROOP BY WEIGHT (knob limbDroop, 0 = none). A beam's bend per length is its load's moment over its stiffness (M / EI, I ~ r^4): each node's moment is the
 * wood it carries (length x r^2 of everything beyond it) times that wood's horizontal reach; the bend is scaled by the tree's own 90th percentile, so every species and size droops alike at one knob value.
 * Each segment turns down about its own horizontal axis by its share (upright wood barely: x its horizontal share), and the turn is carried out to its tips (the limb's tip end hangs lowest). The trunk stays.
 */
function limbSag(G, desc) {
  const n = G.n, amt = desc.roots.map(R => clamp(R.K.limbDroop ?? 0, 0, 1)); if (!amt.some(a => a > 0)) return;
  const r = G.r, mass = new Float64Array(n), reach = new Float64Array(n), kap = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) { const p = G.parent[i]; if (p < 0) continue; const dx = G.x[i] - G.x[p], dz = G.z[i] - G.z[p], h = Math.hypot(dx, dz), L = Math.hypot(dx, G.y[i] - G.y[p], dz);
    mass[i] += L * r[i] * r[i]; mass[p] += mass[i]; reach[p] = Math.max(reach[p], reach[i] + h); }
  const ref = desc.roots.map((_, ri) => { const v = []; for (let i = 0; i < n; i++) if (G.root[i] === ri && G.parent[i] >= 0 && !(G.flag[i] & F_TRUNK)) { kap[i] = mass[i] * (reach[i] + 0.05) / Math.max(r[i] ** 4, 1e-12); v.push(kap[i]); } v.sort((a, b) => a - b); return v.length ? v[Math.floor(v.length * 0.9)] || 1 : 1; });
  const M = new Float64Array(n * 9), nx = new Float64Array(n), ny = new Float64Array(n), nz = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const p = G.parent[i], o = i * 9;
    if (p < 0) { M.set([1, 0, 0, 0, 1, 0, 0, 0, 1], o); nx[i] = G.x[i]; ny[i] = G.y[i]; nz[i] = G.z[i]; continue; }
    const s = [G.x[i] - G.x[p], G.y[i] - G.y[p], G.z[i] - G.z[p]], L = Math.hypot(...s) || 1, hz = Math.hypot(s[0], s[2]) / L, q = p * 9, ri = G.root[i];
    let R = [M[q], M[q + 1], M[q + 2], M[q + 3], M[q + 4], M[q + 5], M[q + 6], M[q + 7], M[q + 8]];
    if (!(G.flag[i] & F_TRUNK) && amt[ri] > 0 && hz > 0.05) {
      const th = -amt[ri] * 0.085 * Math.min(kap[i] / ref[ri], 1.5) * hz, ax = norm3(cross3(s, [0, 1, 0])), c = Math.cos(th), sn = Math.sin(th), t = 1 - c, [x, y, z] = ax;
      const B = [t * x * x + c, t * x * y - sn * z, t * x * z + sn * y, t * x * y + sn * z, t * y * y + c, t * y * z - sn * x, t * x * z - sn * y, t * y * z + sn * x, t * z * z + c];
      R = [0, 1, 2].flatMap(a => [0, 1, 2].map(b => R[a * 3] * B[b] + R[a * 3 + 1] * B[3 + b] + R[a * 3 + 2] * B[6 + b]));
    }
    M.set(R, o);
    nx[i] = nx[p] + R[0] * s[0] + R[1] * s[1] + R[2] * s[2]; ny[i] = Math.max(0.15, ny[p] + R[3] * s[0] + R[4] * s[1] + R[5] * s[2]); nz[i] = nz[p] + R[6] * s[0] + R[7] * s[1] + R[8] * s[2];
  }
  for (let i = 0; i < n; i++) { G.x[i] = nx[i]; G.y[i] = ny[i]; G.z[i] = nz[i]; }
}

// orders, the main continuation of every node, and per-node wind data (distance along the limb and twig, phases)
function* structure(G, rnd) {   /* steps: yields when the step's time slice is spent (due) */
  const n = G.n, main = new Int32Array(n).fill(-1), order = new Uint8Array(n);
  for (let i = 0; i < n; i++) { let best = -1, br = -1; for (const c of G.kids[i]) if (!(G.flag[c] & F_GONE) && G.r[c] > br) { br = G.r[c]; best = c; } main[i] = best; }
  yield;
  const d1 = new Float32Array(n), d2 = new Float32Array(n), ph1 = new Float32Array(n), ph2 = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if ((i & 1023) === 1023 && due()) yield;
    const p = G.parent[i];
    if (p < 0) { order[i] = 0; continue; }
    order[i] = main[p] === i ? order[p] : Math.min(order[p] + 1, 9);
    if (G.flag[i] & F_TRUNK && G.flag[p] & F_TRUNK) order[i] = 0;
    const seg = Math.hypot(G.x[i] - G.x[p], G.y[i] - G.y[p], G.z[i] - G.z[p]);
    if (order[i] === 0) continue;
    const newLimb = order[p] === 0, newTwig = order[i] >= 2 && order[p] < 2;
    d1[i] = (newLimb ? 0 : d1[p]) + seg; ph1[i] = newLimb ? rnd() * 6.283 : ph1[p];
    d2[i] = order[i] < 2 ? 0 : (newTwig ? 0 : d2[p]) + seg; ph2[i] = newTwig || order[i] < 2 ? rnd() * 6.283 : ph2[p];
  }
  Object.assign(G, { main, order, d1, d2, ph1, ph2 });
}

// imperfection: snapped limbs leave stubs; dead twigs and stag-headed tops keep their wood but lose their leaves
function damage(G, desc, rnd) {
  const n = G.n;
  const cut = i => { const st = [i]; while (st.length) { const j = st.pop(); G.flag[j] |= F_GONE; for (const c of G.kids[j]) st.push(c); } };
  const kill = i => { const st = [i]; while (st.length) { const j = st.pop(); G.flag[j] |= F_DEAD; for (const c of G.kids[j]) st.push(c); } };
  for (let i = 0; i < n; i++) {
    const p = G.parent[i]; if (p < 0 || G.flag[i] & (F_GONE | F_TRUNK | F_DEAD)) continue;
    if (G.main[p] === i || G.limb?.[i]) continue; /* only side limbs start a break */
    const R = desc.roots[G.root[i]], rb = G.rb[G.root[i]], rel = G.r[i] / rb, K = R.K;
    if (rel > (R.sp.crown.tiers ? 0.028 : 0.07) /* a spruce's boughs are thin for its stem */ && rel < (R.sp.trunk.reach?.boughs ? 0.16 : K.history > 0 ? 0.26 : 0.5) && rnd() < K.broken * 0.16) {   /* a tree with a history keeps its main limbs (a swept oak had lost most of its crown to one) */
      let j = i; for (let s = 1 + Math.floor(rnd() * 4); s > 0 && G.main[j] >= 0; s--) j = G.main[j];
      for (const c of G.kids[j]) cut(c); G.flag[j] |= F_STUB; continue;
    }
    const high = (G.y[i] - R.env.y0) / (R.env.y1 - R.env.y0);
    const pDead = K.deadWood * (rel < 0.06 ? 0.045 : K.history > 0 && rel > 0.11 ? 0 : 0.02) + (high > 0.8 && rel > 0.05 ? K.deadWood * K.age * K.age * 0.35 : 0);
    const low = K.history > 0 && high < 0.4 && rel > 0.015 && rel < 0.11 ? (K.lowDead ?? 0) * 0.9 * (1 - Math.max(0, high) / 0.4) : 0;   /* the lowest limbs, shaded out, stand bare under the crown */
    if (rnd() < pDead + low) kill(i);
  }
}

// leaf sprays sit along every thin outer shoot (so many per metre), facing out and up; each card is a cluster of
// several leaves. The deep inside of the crown, where real trees shed their shaded leaves, keeps only a few.
function* placeCards(G, desc, rnd, outward) {   /* steps: yields every 1024 nodes (a big beech places 83k cards) */
  const cards = [];
  if (desc.roots.every((R) => R.sp.crown.tiers)) return curtainCards(G, desc, { F_DEAD, F_STUB, F_GONE }, LEAF_TILES.indexOf(desc.roots[0].sp.leaf), LEAF_TILES.length);   /* the spruce's needles lie along its boughs */
  let hc = 0, hi = 0;
  for (let i = 0; i < G.n; i++) {
    if ((i & 31) === 31 && due()) yield;
    const p = G.parent[i]; if (p < 0 || G.flag[i] & (F_GONE | F_DEAD | F_STUB)) continue; const R = desc.roots[G.root[i]]; if (G.flag[i] & F_TRUNK) continue;
    const C = R.sp.cards, K = R.K, tw = R.sp.twig;
    if (G.r[i] > tw.radius * 3.4) continue;
    const a = G.p(i), b = G.p(p), L = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), tip = !G.kids[i].length;
    const inner = R.env.s(...a);
    if (R.sp.trunk.reach?.boughs) { const o = trunkOffset(R, a[1]); if (inner < 0.24 || (a[1] < R.env.y0 + 0.12 * (R.env.y1 - R.env.y0) && Math.hypot(a[0] - R.x - o[0], a[2] - R.z - o[1]) < 0.1 * R.H)) continue; }   /* no leaves on the bole and the feet of the limbs */
    const keep = R.env.pads ? 1 : inner < 9 ? 0.15 + 0.85 * smooth(0.2, 0.75, inner) : 1;
    let count = C.perTwig / (tw.length * 1.6) * K.leafDensity * (L + (tip ? tw.length * 0.25 : 0)) * keep * (G.hang?.has(i) ? R.sp.crown.strands.full : R.env.clouds ? cloudShare(R, a) : 1);
    const hangs = !!G.hang?.has(i); if (hangs) { const c0 = Math.floor(hc); hc += count; count = Math.floor(hc) - c0; } else   /* along a hanging twig they come evenly, and thin out evenly (the golden sequence), or it hangs bare in stretches */
    count = Math.floor(count) + (rnd() < count % 1 ? 1 : 0);
    const dt = norm3([a[0] - b[0], a[1] - b[1], a[2] - b[2]]);
    for (let k = 0; k < count; k++) {
      const t = rnd() * (1 + (tip ? tw.length * 0.25 / Math.max(L, 1e-3) : 0)), g = randUnit(rnd), sp = C.size * 0.55 * rnd();
      // short spurs off the shoot carry most sprays, so they sit a little way out from it
      const at = [lerp(b[0], a[0], t) + g[0] * sp, lerp(b[1], a[1], t) + g[1] * sp, lerp(b[2], a[2], t) + g[2] * sp];
      const o = outward(at, R);
      let up = norm3([dt[0] * 0.55 + o[0] * 0.5 + g[0] * 0.45, dt[1] * 0.55 + o[1] * 0.5 + g[1] * 0.45 + C.up * 0.6 - C.droop * 0.6, dt[2] * 0.55 + o[2] * 0.5 + g[2] * 0.45]);
      const g2 = randUnit(rnd);
      let nr = [o[0] * 0.6 + g2[0] * 0.55, o[1] * 0.6 + 0.55 + g2[1] * 0.55, o[2] * 0.6 + g2[2] * 0.55];
      const dn = dot3(nr, up); nr = norm3([nr[0] - up[0] * dn, nr[1] - up[1] * dn, nr[2] - up[2] * dn]);
      let size = C.size * K.leafSize * (0.75 + 0.5 * rnd()) * (0.8 + 0.25 * K.age); if (hangs) { size *= R.sp.crown.strands.size; for (let q = 0; q < 3; q++) { at[q] -= g[q] * sp * 0.9; up[q] = dt[q] + 0.35 * g[q]; } up = norm3(up); const e = dot3(nr, up); nr = norm3([nr[0] - up[0] * e, nr[1] - up[1] * e, nr[2] - up[2] * e]); }   /* on a hanging twig the clusters sit along it */
      cards.push({ at, up, n: nr, size, node: i, o, rnd: hangs ? (hi++ * 0.618034) % 1 : rnd(), cross: C.cross, tile: LEAF_TILES.indexOf(R.sp.leaf) });
      const c = cards[cards.length - 1]; if ((c.rnd * 7.31) % 1 < 0.5) c.tile += LEAF_TILES.length;
    }
  }
  return cards;
}

const defaultOutward = (p, R) => {
  const [ax, az] = R.env.axis(p[1]), cy = lerp(R.env.y0, R.env.y1, 0.45);
  return norm3([p[0] - ax, (p[1] - cy) * 0.6, p[2] - az]);
};

// the whole recipe: trunk(s) â†’ colonisation â†’ smoothing â†’ twigs â†’ radii â†’ structure â†’ damage â†’ leaf cards
export function growPlant(desc) { return runSteps(growPlantSteps(desc)); }
// a generator run straight through (the sync path: the same steps and random draws, so a tree built in slices is the same tree)
export const runSteps = (g) => { let r; while (!(r = g.next()).done); return r.value; };
export function* growPlantSteps(desc) {
  const t0 = performance.now();
  const rnd = rng(desc.seed * 13 + 5), G = new Graph();
  (desc.trunks || growTrunks)(G, desc, rnd, { F_TRUNK, F_GROW, F_TWIG }); if (!desc.trunks) { growLimbs(G, desc, { F_TRUNK, F_GROW }); growBoughs(G, desc, { F_TRUNK, F_GROW }); growReach(G, desc, { F_TRUNK, F_GROW }); }
  if (!desc.noColonise) {
    yield; GROVE_BUILD.at = 'attract'; const A = yield* sampleAttractors(desc, rnd); yield; GROVE_BUILD.at = 'colonise';
    // scaffold first: a few strong limbs reach out to the foliage clumps, then the clumps fill in from them
    const S = [], seen = new Set();
    for (const R of desc.roots) {
      const env = R.env; if (seen.has(env) || !env.lobes?.length) continue; seen.add(env);
      for (const l of env.lobes) for (let k = 0; k < 3; k++) S.push(l[0] + (rnd() - 0.5) * env.lobeR * 0.6, l[1] + (rnd() - 0.5) * env.lobeR * 0.6, l[2] + (rnd() - 0.5) * env.lobeR * 0.6, env.ri);
    }
    if (S.length) yield* colonise(G, S, desc, rnd, { stepMul: 1.5, infl: 0.9, kill: 0.07, maxKids: 2, gnarlMul: 0.6 });
    yield* colonise(G, A, desc, rnd, { maxKids: 3 }); GROVE_BUILD.at = 'smooth';
    if (desc.roots.some((R) => R.env.clouds)) smoothWood(G, { F_TRUNK }, desc.roots.some((R) => R.sp.trunk.reach?.boughs) ? 1 : 5); else smoothGraph(G, 2);
  }
  balance(G, desc); GROVE_BUILD.at = 'after'; desc.afterGrow?.(G, desc, rnd); yield; GROVE_BUILD.at = 'twigs';
  yield* extendTwigs(G, desc, rnd); hangStrands(G, desc, { F_TRUNK, F_TWIG, F_DEAD, F_STUB, F_GONE });   /* a weeping tree's long hanging twigs; no other tree has the row */ addSnags(G, desc, { F_TRUNK, F_DEAD }); yield; GROVE_BUILD.at = 'radii';
  pipeRadii(G, desc); limbSag(G, desc); yield;
  yield* structure(G, rnd); yield; GROVE_BUILD.at = 'damage';
  damage(G, desc, rnd); yield; GROVE_BUILD.at = 'structure';
  yield* structure(G, rnd); yield; GROVE_BUILD.at = 'post';
  if (desc.roots.some((R) => R.env?.clouds)) taperWood(G, desc.roots.map((R) => (R.env?.clouds ? Math.max(0.01, (R.sp.trunk.reach?.limbs || R.sp.trunk.reach?.boughs ? (R.sp.trunk.reach?.boughs ? 0.9 : 0.45) /* from under the crown, so no shoulder where the first limb leaves */ : 1.1) * R.env.y0) : 0)), { F_TRUNK }, G.wood ? 4 : 14);   /* after the damage, which breaks a limb by its girth */
  desc.post?.(G, desc, rnd); yield; GROVE_BUILD.at = 'cards';
  const cards = desc.noCards ? [] : yield* placeCards(G, desc, rnd, desc.outward || defaultOutward); yield;
  const blades = desc.blades ? desc.blades(G, desc, rnd) : [];
  return { G, cards, blades, growMs: performance.now() - t0 };
}

// ---------------------------------------------------------------- meshes
const isTrunkChain = (G, s) => G.parent[s] < 0 && !!(G.flag[s] & F_TRUNK);
/*
 * THE TUBE PLAN, fewer triangles made at the source:
 * at full detail no wood thinner than woodMin (the leaf sprays paint their own stems there, as the hedge does), so no tube has fewer than four sides; sides by thickness (16 trunk, 12, 10, 8, 6 limbs,
 * 5, 4 twigs); rings only where the branch bends or thins (a dropped ring sits within a share of its own radius of the chord); a side branch starts at its parent's surface, not its centre
 * (nothing hidden inside the parent); every cut end closes with a short cone; chains in branch-by-branch order (neighbours stay together for clusters). Shading normals stay round (from the axis).
 * Leaves: leafShare of the sprays kept at full detail, each grown to cover the same area (the mid level's own rule), then triBudget (thousands) caps the whole tree.
 */
const segsV2 = r => r > 0.3 ? 16 : r > 0.15 ? 12 : r > 0.07 ? 10 : r > 0.035 ? 8 : r > 0.018 ? 6 : r > 0.01 ? 5 : 4;
/* the full-detail trunk (12 cm and thicker) below DISP_TOP (m) has rings every 6 cm and is pushed in by the shader's deep and large cracks (bark-relief.js), faded out over its top 0.8 m; the bump stays for the rest */
const DISP_TOP = 3.2, DISP_M = 0.025;
/** the chain's rings that matter: keep a node when leaving it out moves the tube more than tol x its radius off the chord, or the radius off its straight taper by rTol */
function thinChain(P, rad, tol = 1.5, rTol = 0.3, maxRun = 400) {
  const keep = [0]; let a = 0;
  for (let k = 2; k < P.length; k++) {
    let ok = true;
    const ax = P[k][0] - P[a][0], ay = P[k][1] - P[a][1], az = P[k][2] - P[a][2], L2 = ax * ax + ay * ay + az * az || 1e-12;
    if (Math.sqrt(L2) > maxRun * Math.max(rad[a], 1e-4)) ok = false;
    for (let j = a + 1; ok && j < k; j++) {
      const bx = P[j][0] - P[a][0], by = P[j][1] - P[a][1], bz = P[j][2] - P[a][2], t = clamp((bx * ax + by * ay + bz * az) / L2, 0, 1);
      const dx = bx - ax * t, dy = by - ay * t, dz = bz - az * t;
      if (Math.sqrt(dx * dx + dy * dy + dz * dz) > tol * rad[j]) ok = false;
      else if (Math.abs(lerp(rad[a], rad[k], t) - rad[j]) > rTol * rad[j]) ok = false;
    }
    if (!ok) { keep.push(k - 1); a = k - 1; }
  }
  keep.push(P.length - 1); return keep;
}
/** chain starts in branch-by-branch order (depth first from each root, side branches before the continuation) */
function chainOrder(G) {
  const out = [], st = []; for (let i = G.n - 1; i >= 0; i--) if (G.parent[i] < 0) st.push(i);
  while (st.length) { const i = st.pop(); out.push(i); const m = G.main[i]; if (m >= 0) st.push(m); for (let c = G.kids[i].length - 1; c >= 0; c--) { const k = G.kids[i][c]; if (k !== m) st.push(k); } }
  return out;
}
/*
 * a side branch's join. Its weight falls from 1 where the limb leaves the parent's surface to 0 over about the parent's radius plus two of its own (held between
 * 6 and 55 % of the limb's length, as ProcThreeTree's junction strip). The parent's axis segment nearest the limb's base is found once; each vertex then searches a few segments round it
 */
function joinOf(jn, P, Lc) {
  const C = jn.C, Lj = Math.min(0.55 * Lc, Math.max(0.06 * Lc, 1.2 * jn.rp + 2 * jn.r)), x0 = P[Math.min(1, P.length - 1)];
  let hint = 0, best = Infinity; for (let j = 0; j < C.P.length - 1; j++) { const d = segDist(C.P[j], C.P[j + 1], P[0]); if (d < best) { best = d; hint = j; } }
  const J = { C, Lj, start: jn.emerge, hint, ref: 0 }; J.ref = parentAngle(J, x0).th; return J;
}
function segDist(a, b, x) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L2 = dot3(d, d) || 1e-12, f = clamp(((x[0] - a[0]) * d[0] + (x[1] - a[1]) * d[1] + (x[2] - a[2]) * d[2]) / L2, 0, 1); return Math.hypot(x[0] - a[0] - d[0] * f, x[1] - a[1] - d[1] * f, x[2] - a[2] - d[2] * f); }
/** where x sits round the parent's drawn axis: its angle in the parent's ring frame (the frame its buv.x was made in) and the parent's running length there */
function parentAngle(J, x) {
  const C = J.C, n = C.P.length; let j0 = J.hint, best = Infinity;
  for (let j = Math.max(0, J.hint - 6); j < Math.min(n - 1, J.hint + 7); j++) { const d = segDist(C.P[j], C.P[j + 1], x); if (d < best) { best = d; j0 = j; } }
  const a = C.P[j0], b = C.P[j0 + 1], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(d[0], d[1], d[2]) || 1e-9, t = [d[0] / L, d[1] / L, d[2] / L];
  const along = (x[0] - a[0]) * t[0] + (x[1] - a[1]) * t[1] + (x[2] - a[2]) * t[2], f = clamp(along / L, 0, 1);
  const T = norm3([lerp(C.TT[j0][0], C.TT[j0 + 1][0], f), lerp(C.TT[j0][1], C.TT[j0 + 1][1], f), lerp(C.TT[j0][2], C.TT[j0 + 1][2], f)]);
  let N = [lerp(C.NN[j0][0], C.NN[j0 + 1][0], f), lerp(C.NN[j0][1], C.NN[j0 + 1][1], f), lerp(C.NN[j0][2], C.NN[j0 + 1][2], f)]; const nd = dot3(N, T); N = norm3([N[0] - T[0] * nd, N[1] - T[1] * nd, N[2] - T[2] * nd]);
  const B = cross3(T, N), c = [a[0] + d[0] * f, a[1] + d[1] * f, a[2] + d[2] * f], r = [x[0] - c[0], x[1] - c[1], x[2] - c[2]];
  return { th: Math.atan2(dot3(r, B), dot3(r, N)), va: C.VA[j0] + along };
}
/** one vertex's bjn (the last vertex pushed into pos): the parent's (u, v, round repeats, weight), or zeros past the join */
function joinPush(out, J, pos, s) {
  const w = J ? 1 - smooth01((s - J.start) / J.Lj) : 0;
  if (w <= 0.001) { out.push(0, 0, 0, 0); return; }
  const i = pos.length - 3, A = parentAngle(J, [pos[i], pos[i + 1], pos[i + 2]]), C = J.C;
  let th = A.th - J.ref; th -= Math.round(th / (2 * Math.PI)) * 2 * Math.PI; th += J.ref;   /* unwrapped round the limb's own direction: no u jump across the limb */
  out.push(th / (2 * Math.PI) * C.uRep + C.twist * A.va * 0.35, A.va / C.scale, Math.abs(C.uRep), w);
}
const smooth01 = (t) => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };
/* thin wood bends as wood does. The thinned axis keeps its points (what hangs on them stays put); a span beside a bend becomes a curve through them, one or two rings more by how sharp it is */
function softenAxis(P, rad, chain) {
  const n = P.length; if (n < 3) return [P, rad, chain]; const D = [], L = []; for (let k = 0; k < n - 1; k++) { const d = [0, 1, 2].map((i) => P[k + 1][i] - P[k][i]), l = Math.hypot(...d) || 1e-9; L.push(l); D.push(d.map((x) => x / l)); }
  const bend = P.map((_, k) => (k > 0 && k < n - 1 ? Math.acos(clamp(dot3(D[k - 1], D[k]), -1, 1)) : 0)), M = P.map((_, k) => (k === 0 ? D[0] : k === n - 1 ? D[n - 2] : norm3([0, 1, 2].map((i) => D[k - 1][i] * L[k] + D[k][i] * L[k - 1])))), A = [P[0]], B = [rad[0]], C = [chain[0]];
  for (let k = 0; k < n - 1; k++) { const b = Math.max(bend[k], bend[k + 1]), m = Math.min(rad[k] > 0.012 ? 4 : 2, b > 0.9 ? 4 : b > 0.5 ? 3 : b > 0.2 ? 2 : 1); for (let q = 1; q < m; q++) { const s = q / m, h1 = s * s * (3 - 2 * s), g0 = s * (1 - s) * (1 - s) * L[k], g1 = -s * s * (1 - s) * L[k]; A.push([0, 1, 2].map((i) => lerp(P[k][i], P[k + 1][i], h1) + g0 * M[k][i] + g1 * M[k + 1][i])); B.push(lerp(rad[k], rad[k + 1], s)); C.push(chain[k + (s > 0.5 ? 1 : 0)]); } A.push(P[k + 1]); B.push(rad[k + 1]); C.push(chain[k + 1]); }
  return [A, B, C];
}
function* buildBark(THREE, G, desc, lod) {   /* steps: yields every 512 nodes */
  const pos = [], nor = [], buv = [], wnd = [], idx = [], btRanges = [];
  /*
 * THE JUNCTION BLEND's data. Every drawn tube records its axis as drawn (points, the
 * running length, the ring frame, its round repeats and twist); a side branch's vertices near the join carry the PARENT's bark coordinates at that point (the parent's u round its axis, v along it,
 * its round repeats) and a weight 1 -> 0 over the join, so the shader draws the parent's own bark flowing into the limb (trBark is in the tube's uv: without it every limb starts a fresh pattern,
 * the 'tube pushed into a tube' seam). bjn = (u, v, repeats, weight); 0 weight past the join, so the shader's extra bark sample costs nothing there
 */
  const bjn = [], CH = [], owner = new Int32Array(G.n).fill(-1);
  const detail = desc.K.detail, Hmax = Math.max(...desc.roots.map(R => R.H));
  // desc.barkCut (m): thinner wood gets no tube even up close (a hedge's twigs are hidden in its leaves; the sprays draw their own stems)
  const WL = G.wood ? globalThis.__woodLean ?? desc.roots.map((R) => R.sp.trunk.reach?.boughs?.wood).find(Boolean) : null;   /* { min, tol: [..], sides: [..] } by girth: tol over 3 cm, 1.8 and under, sides over 6 cm, 3.5, 1.8, 1.2 and under; collar: from what girth a join has its own rings */
  const cut0 = Math.max(desc.barkCut ?? 0, desc.K.woodMin ?? 0.007, WL?.min ?? 0);
  const cutR = lod === 1 ? Math.max(0.018, 0.0016 * Hmax, desc.barkCut ?? 0, WL?.mid ?? 0) : cut0;
  const segsFor = r => lod === 1 ? Math.max(3, Math.round(segsV2(r) * 0.5)) : Math.max(4, Math.round(segsV2(r) * detail));
  const fewer = lod === 0 && !!G.wood, sides = (r) => (fewer && r <= 0.1 ? (WL?.sides ?? [8, 8, 5, 4, 3])[r > 0.06 ? 0 : r > 0.035 ? 1 : r > 0.018 ? 2 : r > 0.012 ? 3 : 4] : segsFor(r));   /* the sides go to the bole and the great limbs, the many thin boughs get few */
  const starts = chainOrder(G);
  /* every drawn node's place on its tube's axis as drawn (after thinning): position, radius, tangent; side branches start from it (parents are built before their children) */
  const AX = { v: new Float32Array(G.n * 7), has: new Uint8Array(G.n) };
  const axisOf = (all, kk, P, rad, i0) => {
    const put = (n, p, r, t) => { const o = n * 7; AX.v[o] = p[0]; AX.v[o + 1] = p[1]; AX.v[o + 2] = p[2]; AX.v[o + 3] = r; AX.v[o + 4] = t[0]; AX.v[o + 5] = t[1]; AX.v[o + 6] = t[2]; AX.has[n] = 1; };
    for (let j = 0; j < P.length - 1; j++) {
      const a = P[j], b = P[j + 1], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L2 = dot3(d, d) || 1e-12, t = norm3(d), i1 = kk ? kk[j] : j, i2 = kk ? kk[j + 1] : j + 1;
      for (let i = Math.max(i1, i0); i < i2 || (i === i2 && j === P.length - 2); i++) {
        const q = G.p(all[i]), f = clamp(((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1] + (q[2] - a[2]) * d[2]) / L2, 0, 1);
        put(all[i], [a[0] + d[0] * f, a[1] + d[1] * f, a[2] + d[2] * f], lerp(rad[j], rad[j + 1], f), t);
      }
    }
  };
  for (let si = 0; si < G.n; si++) {
    const s = starts[si]; if (s === undefined) break;
    if ((si & 15) === 15 && due()) yield;
    if (G.flag[s] & F_GONE) continue;
    const par = G.parent[s];
    if (par >= 0 && G.main[par] === s) continue; /* s continues its parent's branch */
    /* bare dead twigs carry no sprays to stand in for them: they keep the earlier cut (four sides at least) */
    const cutS = lod === 0 && (G.flag[s] & F_DEAD) ? Math.min(cutR, desc.barkCut ?? 0) : cutR;
    if (G.r[s] < cutS) continue;
    let chain = []; if (par >= 0) chain.push(par);
    for (let c = s; c >= 0; c = G.main[c]) { if (G.r[c] < cutS * 0.7 && chain.length > 1) break; chain.push(c); }
    if (chain.length < 2) continue;
    const R = desc.roots[G.root[s]], T = R.sp.trunk, bark = R.sp.bark, isTrunk = !!(G.flag[s] & F_TRUNK);
    if (T.reach?.boughs && par >= 0 && G.flag[chain[chain.length - 1]] & F_STUB) { let l = 0; for (let k = 1; k < chain.length; k++) l += Math.hypot(...G.p(chain[k]).map((v, i) => v - G.p(chain[k - 1])[i])); if (l < 7 * G.r[s]) continue; }   /* a lost limb's short stump is grown over on an old oak: drawn, it was a round cut hole beside the bole at 10 m */
    const BT = isTrunkChain(G, s) && T.buttress ? T.buttress : null;
    const TK = !BT && isTrunkChain(G, s);   /* the bole near gets more sides, root ridges, an oval section and finer rings in the flare */
    const seg = BT ? (lod === 1 ? 24 : Math.round(56 * detail)) : TK && lod === 0 ? Math.max(segsFor(G.r[s]), Math.round(clamp(2 * Math.PI * G.r[s] / 0.09, 16, 48) * detail)) : sides(G.r[s]), uRep = Math.max(1, Math.round(2 * Math.PI * G.r[s] / bark.scale));
    const fins = BT ? Array.from({ length: BT.count }, (_, i) => (i + 0.35 * hash3(i, s, 7, R.seed)) / BT.count * Math.PI * 2) : null;
    let P = chain.map(i => G.p(i)), rad = chain.map((i, k) => k === 0 && par >= 0 ? G.r[s] : G.r[i]), all = chain, kk = null;
    if (!isTrunk && !BT && G.r[s] < 0.3 * G.rb[G.root[s]] && P.length > 2) {
      kk = thinChain(P, rad, R.sp.trunk.reach?.boughs ? (rad[0] > 0.05 ? 0.4 * (WL?.big ?? 1) : (WL?.tol ?? [0.9, 1.5, 2.6])[rad[0] > 0.03 ? 0 : rad[0] > 0.018 ? 1 : 2]) : 1.5 /* a crooked limb keeps its bends */); chain = kk.map(k => chain[k]); P = kk.map(k => P[k]); rad = kk.map(k => rad[k]);
    }
    const ease = (LEAF.on || R.env?.clouds) && G.r[s] > 0.03; if (ease) easeAxis(P, rad);   /* before anything hangs on it */
    if (par < 0) axisOf(all, kk, P, rad, 0);
    if (TK && lod === 0) {
      /* three rings a span where the root flare curves (after axisOf: children still hang on the same straight spans) */
      const fH = 0.05 * R.H + 3 * G.rb[G.root[s]], P2 = [P[0]], r2 = [rad[0]], c2 = [chain[0]];
      for (let k = 1; k < P.length; k++) { const nS = G.r[s] >= 0.12 && P[k - 1][1] < DISP_TOP ? Math.ceil(Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1], P[k][2] - P[k - 1][2]) / 0.06) : P[k - 1][1] < fH ? 3 : 1; for (let q = 1; q < nS; q++) { const f = q / nS; P2.push([lerp(P[k - 1][0], P[k][0], f), lerp(P[k - 1][1], P[k][1], f), lerp(P[k - 1][2], P[k][2], f)]); r2.push(lerp(rad[k - 1], rad[k], f)); c2.push(chain[k - 1]); } P2.push(P[k]); r2.push(rad[k]); c2.push(chain[k]); }
      P = P2; rad = r2; chain = c2; if (ease) easeAxis(P, rad);   /* the finer rings meet the corner again */
    }
    let cr = null;   /* the crotch's shared normals */
    let jn = null;   /* the junction (parent chain, where the limb leaves the parent's surface, the parent's radius) */
    if (par >= 0 && P.length > 1) {
      /*
 * a side branch grows out of its parent's tube AS DRAWN. The tube plan's thinning lets a limb's drawn
 * axis wander up to 1.5 radii off its nodes, so a twig started at the node floated beside the limb.
 * Now: the base sits on the parent's drawn axis, slid out only as far as its whole rim stays inside the parent (the open end is always hidden), no wider than the parent there,
 * and on wood 2 cm and thicker (5 cm at the mid level) a collar ring just outside the parent's surface (a share wider, less for forks) so the join reads as wood swelling out of the parent.
 */
      const ax = AX.has[par] ? par * 7 : -1, A = ax >= 0 ? [AX.v[ax], AX.v[ax + 1], AX.v[ax + 2]] : P[0], rp = ax >= 0 ? AX.v[ax + 3] : G.r[par], PR = T.reach?.boughs && owner[par] >= 0 ? CH[owner[par]] : null, hold = PR ? 0.8 * Math.cos(Math.PI / PR.seg) : 0.9;
      /* the bole as drawn is oval, lumpy and moved a little by its finer rings, and thin wood has flat sides: the base sits on the axis AS DRAWN and keeps inside its flats */
      if (PR) { let bd = 1e9, bq = A; for (let k = 1; k < PR.P.length; k++) { const a = PR.P[k - 1], e = [PR.P[k][0] - a[0], PR.P[k][1] - a[1], PR.P[k][2] - a[2]], f = clamp(((A[0] - a[0]) * e[0] + (A[1] - a[1]) * e[1] + (A[2] - a[2]) * e[2]) / (dot3(e, e) || 1e-12), 0, 1), q = [a[0] + e[0] * f, a[1] + e[1] * f, a[2] + e[2] * f], dd = Math.hypot(q[0] - A[0], q[1] - A[1], q[2] - A[2]); if (dd < bd) { bd = dd; bq = q; } } A[0] = bq[0]; A[1] = bq[1]; A[2] = bq[2]; }
      let pa = ax >= 0 ? [AX.v[ax + 4], AX.v[ax + 5], AX.v[ax + 6]] : null;
      if (!pa) { const pp = G.parent[par], pm = G.main[par], A0 = pp >= 0 ? G.p(pp) : P[0], A1 = pm >= 0 && pm !== s ? G.p(pm) : P[0]; pa = norm3([A1[0] - A0[0], A1[1] - A0[1], A1[2] - A0[2]]); }
      P[0] = A; axisOf(all, kk, P, rad, 1);   /* the children of this branch hang on its tube as drawn, from the parent's axis on */
      const d = [P[1][0] - A[0], P[1][1] - A[1], P[1][2] - A[2]], L = Math.hypot(d[0], d[1], d[2]);
      if (L > 1e-6) {
        const u = [d[0] / L, d[1] / L, d[2] / L], cs = Math.abs(dot3(u, pa)), sn = Math.sqrt(Math.max(0, 1 - cs * cs)), r = G.r[s], r0 = Math.min(r, hold * rp);
        const w1 = norm3(cross3(u, Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), w2 = cross3(u, w1);
        const offAxis = (t) => { let m = 0; for (let j = 0; j < 12; j++) { const th = j / 12 * Math.PI * 2, c = Math.cos(th) * r0, si2 = Math.sin(th) * r0, q = [u[0] * t + w1[0] * c + w2[0] * si2, u[1] * t + w1[1] * c + w2[1] * si2, u[2] * t + w1[2] * c + w2[2] * si2], h = dot3(q, pa); m = Math.max(m, Math.hypot(q[0] - pa[0] * h, q[1] - pa[1] * h, q[2] - pa[2] * h)); } return m; };
        let lo = 0, hi = Math.min(0.6 * L, rp / Math.max(sn, 0.2), 0.8 * rp);
        if (offAxis(hi) <= hold * rp) lo = hi; else for (let it = 0; it < 10; it++) { const mid = (lo + hi) / 2; if (offAxis(mid) <= hold * rp) lo = mid; else hi = mid; }
        P[0] = [A[0] + u[0] * lo, A[1] + u[1] * lo, A[2] + u[2] * lo]; rad[0] = (T.reach?.steep || T.reach?.boughs) && r > 0.03 ? Math.min(r0, 0.55 * rp) : r0;   /* a great limb of a steep fork starts narrow inside the bole, or its open end shows as a lip */
        if (owner[par] >= 0) jn = { C: CH[owner[par]], emerge: Math.max(0, rp / Math.max(sn, 0.2) - lo), rp, r };
        const te = rp / Math.max(sn, 0.2) + 0.25 * r, rc = Math.min(rp, r * (1 + 0.4 * clamp(1 - r / rp, 0, 1)));
        const CO = R.env?.clouds && lod === 0 && r >= (T.reach?.boughs ? WL?.collar ?? 0.05 : 0.022) ? collar(P, rad, chain, Math.max(0, te - lo), r, rp, T.reach?.boughs ? 0.18 : T.reach?.steep ? clamp((sn - 0.3) / 0.6, 0.15, 1) : 1) : null;
        if (CO) { P = CO[0]; rad = CO[1]; chain = CO[2]; cr = { A, pa, rp, r }; }
        else if (r >= 0.02 && (lod === 0 || r > 0.05) && te > lo + 0.5 * r && te < 0.75 * L && rc > r * 1.02) { P.splice(1, 0, [A[0] + u[0] * te, A[1] + u[1] * te, A[2] + u[2] * te]); rad.splice(1, 0, rc); chain = [chain[0], par, ...chain.slice(1)]; }
      }
    }
    if (lod === 0 && T.reach?.boughs && !TK && !BT) { [P, rad, chain] = softenAxis(P, rad, chain); }
    if (globalThis.__barkChains) globalThis.__barkChains.push({ s, par, all, kk, P: P.map(q => q.slice()), rad: rad.slice() });
    const last = chain[chain.length - 1], stub = G.flag[last] & F_STUB, heal = stub && !!T.reach?.boughs && rad[rad.length - 1] > 0.004, dead = (G.flag[s] & F_DEAD) && !heal ? -1 : 1;   /* heal: an old oak closes over a lost limb: a rounded knob in the bark's own colour. Drawn as a snapped end it read as a round cut hole beside the bole at 10 m */
    let N = null, vAcc = 0;
    globalThis.__barkBase?.push(pos.length / 3); const base = pos.length / 3, flareH = 0.05 * R.H + 3 * G.rb[G.root[s]], twist = T.twist || 0;
    const rec = { P, seg, VA: [], NN: [], TT: [], uRep, twist, scale: bark.scale }, ci = CH.length; CH.push(rec); for (let q = par >= 0 ? 1 : 0; q < all.length; q++) owner[all[q]] = ci;
    let Lc = 0; for (let k = 1; k < P.length; k++) Lc += Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1], P[k][2] - P[k - 1][2]);
    const J = jn ? joinOf(jn, P, Lc) : null, HW = R.env?.clouds && lod === 0 && !isTrunk ? T.reach?.knots ?? 0 : 0;
    for (let k = 0; k < P.length; k++) {
      const a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)], Tg = norm3([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      if (!N) N = norm3(cross3(Tg, Math.abs(Tg[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
      else { const d = dot3(N, Tg); N = norm3([N[0] - Tg[0] * d, N[1] - Tg[1] * d, N[2] - Tg[2] * d]); }
      const B = cross3(Tg, N);
      if (k > 0) vAcc += Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1], P[k][2] - P[k - 1][2]);
      rec.VA.push(vAcc); rec.NN.push(N); rec.TT.push(Tg);
      const node = chain[k], y = P[k][1];
      const flare = isTrunk && y < flareH ? Math.pow(1 - Math.max(y, 0) / flareH, 2) * T.flare : 0;
      const lumpy = !BT && (isTrunk || G.r[node] > 0.3 * G.rb[G.root[s]]) ? T.lumps * (0.4 + 1.2 * R.K.age) : 0;
      const ph = (G.root[s] * 1.7 + s * 0.13) % 6.283;
      for (let j = 0; j <= seg; j++) {
        const th = j / seg * Math.PI * 2, c = Math.cos(th), sn = Math.sin(th);
        let m = 1;
        if (flare && TK) {
          /* root ridges: each lobe its own strength, wandering a little round the bole, valleys between them; an oval bole that rounds out into the flare */
          const a = T.flareLobes * (th + 0.07 * Math.sin(3 * th + ph)) + ph, li = ((Math.round(a / (Math.PI * 2)) % T.flareLobes) + T.flareLobes) % T.flareLobes;
          const ridge = Math.pow(0.5 + 0.5 * Math.cos(a), 2.2) * (0.55 + 0.9 * hash3(li, 5, 2, R.seed));
          if (T.roots) { const q = Math.max(0, y) / flareH, rf = Math.pow(1 - Math.min(1, q), T.rootPow ?? 5) * T.roots, fing = Math.pow(0.5 + 0.5 * Math.cos(a), T.rootSoft ?? 3.5) * (0.35 + 1.3 * hash3(li, 5, 2, R.seed)); m += flare * flare * 0.8 / Math.max(T.flare, 1e-3) + rf * fing * 1.2; }   /* root fingers run out of the bole at the ground, no bell */
          else m += flare * (0.75 + 1.5 * ridge);
        } else if (flare) m += flare * (1.2 + 0.9 * Math.cos(T.flareLobes * th + ph));
        if (TK && T.reach?.boughs && G.swell) m *= limbSwell(G.swell, G.root[s], y, Math.atan2(N[2] * c + B[2] * sn, N[0] * c + B[0] * sn), R.H);   /* the bole swells into its limbs */
        if (TK) m *= 1 + (T.reach?.boughs?.oval ?? 1) * (0.05 + 0.07 * hash3(1, 2, 3, R.seed)) * Math.cos(2 * th - 6.283 * hash3(4, 5, 6, R.seed)) * (1 - 0.6 * Math.min(1, flare / Math.max(T.flare, 1e-3)));
        if (BT && y < BT.height * R.H) {
          // plank buttresses: thin walls that run out from the trunk and fall to the ground, wandering as they go
          const prof = Math.pow(1 - Math.max(y, 0) / (BT.height * R.H), 1.25);
          let fin = 0;
          for (let f = 0; f < fins.length; f++) {
            let d = Math.abs(((th - fins[f] - 0.18 * Math.sin(y * 0.7 + f) + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
            // a plank has a flat top and steep sides, not a knife edge
            fin = Math.max(fin, Math.pow(Math.max(0, 1 - d / (0.1 + 0.12 * (1 - prof))), 0.35) * (0.55 + 0.45 * hash3(f, 3, 1, R.seed)));
          }
          m += BT.reach * prof * Math.pow(fin, 0.8);
        }
        if (lumpy) m *= 1 + lumpy * 0.5 * (vnoise3(c * 1.8 + 5, (y + twist * th * 0.15) * 0.9 / Math.max(G.r[node], 0.05) * 0.3, sn * 1.8, R.seed) - 0.5);
        if (HW && k > 0 && rad[k] > 0.03) m *= knotAt(node, R.seed, th, HW);
        const dir = [N[0] * c + B[0] * sn, N[1] * c + B[1] * sn, N[2] * c + B[2] * sn]; if (cr && k > 0 && T.reach?.boughs) { const q = [P[k][0] - cr.A[0], P[k][1] - cr.A[1], P[k][2] - cr.A[2]], h = dot3(q, cr.pa); m *= joinSwell(Math.hypot(q[0] - cr.pa[0] * h, q[1] - cr.pa[1] * h, q[2] - cr.pa[2] * h) - cr.rp, cr.r, -Math.sign(cr.pa[1] || 1) * dot3(dir, cr.pa)); }
        const rr = rad[k] * m;
        pos.push(P[k][0] + dir[0] * rr, P[k][1] + dir[1] * rr, P[k][2] + dir[2] * rr);
        if (cr) { const q = pos.length, w = crotchNormal(cr, [pos[q - 3], pos[q - 2], pos[q - 1]], dir); nor.push(w[0], w[1], w[2]); } else nor.push(dir[0], dir[1], dir[2]);
        buv.push(j / seg * uRep + twist * vAcc * 0.35, vAcc / bark.scale, uRep * dead);
        wnd.push(G.d1[node], G.d2[node], G.ph1[node], G.ph2[node]);
        joinPush(bjn, J, pos, vAcc);
      }
      if (k > 0) { const r0 = base + (k - 1) * (seg + 1), r1 = base + k * (seg + 1); for (let j = 0; j < seg; j++) idx.push(r0 + j, r1 + j + 1, r1 + j, r0 + j, r0 + j + 1, r1 + j + 1); }
    }
    if (BT || TK) btRanges.push([base, pos.length / 3, seg, TK && lod === 0 && G.r[s] >= 0.12]);   /* the shaped bole lights from its own surface (ridges, oval), the seam column shared */
    if (globalThis.__barkTubes) for (let k = 1; k < P.length; k++) globalThis.__barkTubes.push({ r: Math.max(rad[k - 1], rad[k]), seg, w: seg * 2 });
    if (stub || G.r[last] > (T.reach?.boughs && lod === 0 ? 0.004 : 0.012)) {
      // close the end: a jagged splintered tip for snapped limbs, a little cone otherwise
      const k = P.length - 1, a = P[k - 1], b = P[k], Tg = norm3([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), r0 = base + k * (seg + 1);
      const tipLen = stub ? rad[k] * 0.9 : rad[k] * 1.6, ci = pos.length / 3;
      pos.push(b[0] + Tg[0] * tipLen, b[1] + Tg[1] * tipLen, b[2] + Tg[2] * tipLen); nor.push(...Tg);
      buv.push(0.5, (vAcc + tipLen) / bark.scale, uRep * (stub && !heal ? -1 : dead)); wnd.push(G.d1[last], G.d2[last], G.ph1[last], G.ph2[last]); joinPush(bjn, J, pos, vAcc + tipLen);
      if (heal) for (let j = 0; j <= seg; j++) for (let q = 0; q < 3; q++) { const v = (r0 + j) * 3 + q; pos[v] = b[q] + (pos[v] - b[q]) * 0.62 + Tg[q] * rad[k] * 0.35; } else if (stub) for (let j = 0; j <= seg; j++) { const v = r0 + j, l = 0.2 + 0.8 * hash3(j % seg, s, 3, 1); pos[v * 3] += Tg[0] * rad[k] * l; pos[v * 3 + 1] += Tg[1] * rad[k] * l; pos[v * 3 + 2] += Tg[2] * rad[k] * l; }
      for (let j = 0; j < seg; j++) idx.push(r0 + j, r0 + j + 1, ci);
    }
  }
  if (desc.roots.some((R) => R.sp.trunk.reach?.boughs || R.sp.trunk.reach?.face)) faceNormals(pos, nor, idx);
  const g = new THREE.BufferGeometry(), A = THREE.BufferAttribute;
  g.setAttribute('position', new A(yield* typed(pos), 3));
  g.setAttribute('normal', new A(yield* typed(nor), 3));
  g.setAttribute('buv', new A(yield* typed(buv), 3));
  g.setAttribute('wind', new A(yield* typed(wnd), 4));
  g.setAttribute('bjn', new A(yield* typed(bjn), 4));   /* the junction blend (above) */
  g.setIndex(new A(yield* typed(idx, pos.length / 3 > 65535 ? Uint32Array : Uint16Array), 1));
  if (btRanges.length) {
    // buttressed boles: real surface normals, so plank sides face sideways instead of lighting like the trunk
    const tmp = g.clone(); tmp.computeVertexNormals();
    const n = g.attributes.normal, tn = tmp.attributes.normal;
    for (const [a, b, sg] of btRanges) {
      for (let v = a; v < b; v++) n.setXYZ(v, tn.getX(v), tn.getY(v), tn.getZ(v));
      for (let v = a; v + sg < b; v += sg + 1) { const x = n.getX(v) + n.getX(v + sg), y = n.getY(v) + n.getY(v + sg), z = n.getZ(v) + n.getZ(v + sg), l = Math.hypot(x, y, z) || 1; n.setXYZ(v, x / l, y / l, z / l); n.setXYZ(v + sg, x / l, y / l, z / l); }
    }
    /* the full-detail trunk pushed in along its smooth normal by the shader's own crack layers (the normals stay the smooth ones: the shader's bump draws the same cracks, not twice) */
    const KL = [...(globalThis[Symbol.for('lens.barkKlein')]?.all ?? [])][0], KD = { deep: KL?.deep?.value ?? 0.6, large: KL?.large?.value ?? 0.6 }, ps = g.attributes.position;
    for (const [a, b, , disp] of btRanges) if (disp) for (let v = a; v < b; v++) {
      const x = ps.getX(v), y = ps.getY(v), z = ps.getZ(v), f = 1 - smooth(DISP_TOP - 0.8, DISP_TOP, y); if (f <= 0) continue;
      const h = crackHeight(x, y, z, KD) * DISP_M * f; ps.setXYZ(v, x + n.getX(v) * h, y + n.getY(v) * h, z + n.getZ(v) * h);
    }
    tmp.dispose();
  }
  return g;
}

/* a tree's level meshes straight through, for Node checks: { bark, leaf, blade } BufferGeometry */
/* pausing it anywhere must not change it */
export function* plantSteps(THREE, desc) { const { G, cards, blades } = yield* growPlantSteps(desc), geo = [{}, {}]; for (const l of [0, 1]) { geo[l].bark = yield* buildBark(THREE, G, desc, l); yield; geo[l].leaf = yield* buildLeaves(THREE, G, cards, l, desc.K.leafCup ?? 0, l === 0 ? leafKeep0(desc, cards, geo[l].bark.index.count / 3) : 1); yield; geo[l].blade = buildBlades(THREE, G, blades, l); yield; } const dens = yield* buildDensity(THREE, G, cards, blades); return { G, cards, blades, geo, dens }; }
export function treeLevelMeshes(THREE, desc, grown, lod) { const bark = runSteps(buildBark(THREE, grown.G, desc, lod)); return { bark, leaf: runSteps(buildLeaves(THREE, grown.G, grown.cards, lod, desc.K.leafCup ?? 0, lod === 0 ? leafKeep0(desc, grown.cards, bark.index.count / 3) : 1)), blade: buildBlades(THREE, grown.G, grown.blades, lod) }; }
/* the share of leaf sprays the full-detail level keeps: leafShare, lowered further when bark + leaves would pass triBudget (thousands of triangles; 0 = no cap) */
function leafKeep0(desc, cards, barkTris) {
  const K = desc.K, cup = K.leafCup ?? 0; let share = clamp(K.leafShare ?? 0.65, 0.2, 1);
  const B = (K.triBudget ?? 0) * 1000;
  if (B > 0) { let full = 0; for (const c of cards) full += (cup && !c.cross ? 4 : 2) + (c.cross ? 2 : 0); if (full * share + barkTris > B) share = clamp((B - barkTris) / Math.max(full, 1), 0.2, share); }
  return share;
}

function* buildLeaves(THREE, G, cards, lod, cup = 0, keep0 = 1) {   /* steps: yields every 8192 cards; keep0: the share kept at full detail (leafKeep0), each grown to cover the same area */
  const keep = lod === 1 ? cards.midKeep ?? 0.12 : keep0, grow = lod === 1 ? Math.sqrt(1 / keep) * 0.92 : keep < 1 ? Math.sqrt(1 / keep) * 0.97 : 1;
  let pos, uv, nor, wnd, info, idx;
  // a card is flat, or (cup > 0, near level only) cupped: a centre line raised along its normal so the edges fall away, with normals rolling across it; written straight into typed arrays sized by a counting pass (growing plain arrays of millions of numbers stalled a step for 10 to 20 ms)
  const crossed = (c) => c.cross || (lod === 1 && !!cards.midCross), kOf = c => lod === 0 && !c.cross ? cup * (0.6 + 0.8 * ((c.rnd * 3.7) % 1)) : 0;
  let nv = 0, ni = 0;
  for (const c of cards) { if (keep < 1 && c.rnd > keep) continue; const k = kOf(c); nv += k ? 6 : 4; ni += k ? 12 : 6; if (crossed(c)) { nv += 4; ni += 6; } }
  yield;
  pos = new Float32Array(nv * 3); uv = new Float32Array(nv * 2); nor = new Float32Array(nv * 3); wnd = new Float32Array(nv * 4); info = new Float32Array(nv * 4); idx = new (nv > 65535 ? Uint32Array : Uint16Array)(ni);
  let v = 0, q = 0;
  const quad = (c, up, side, n, sz, k) => {
    const b = v, a = c.at, h = sz * 0.5, d = k * h * 0.45;
    const cols = k ? [-h, 0, h] : [-h, h];
    for (const sy of [0, sz]) for (const sx of cols) {
      const lift = k && sx === 0 ? d : 0, t = k ? Math.sign(sx) * k * 0.8 : 0;
      pos[v * 3] = a[0] + side[0] * sx + up[0] * sy + n[0] * lift; pos[v * 3 + 1] = a[1] + side[1] * sx + up[1] * sy + n[1] * lift; pos[v * 3 + 2] = a[2] + side[2] * sx + up[2] * sy + n[2] * lift;
      const nn = norm3([n[0] + side[0] * t, n[1] + side[1] * t, n[2] + side[2] * t]);
      uv[v * 2] = sx / sz + 0.5; uv[v * 2 + 1] = sy / sz; nor[v * 3] = nn[0]; nor[v * 3 + 1] = nn[1]; nor[v * 3 + 2] = nn[2];
      wnd[v * 4] = G.d1[c.node]; wnd[v * 4 + 1] = G.d2[c.node]; wnd[v * 4 + 2] = G.ph1[c.node]; wnd[v * 4 + 3] = G.ph2[c.node];
      info[v * 4] = c.o[0]; info[v * 4 + 1] = c.o[1]; info[v * 4 + 2] = c.o[2]; info[v * 4 + 3] = c.tile + c.rnd * 0.99;
      v++;
    }
    const w = cols.length;
    for (let i = 0; i < w - 1; i++) { idx[q++] = b + i; idx[q++] = b + i + 1; idx[q++] = b + w + i + 1; idx[q++] = b + i; idx[q++] = b + w + i + 1; idx[q++] = b + w + i; }
  };
  for (let ci = 0; ci < cards.length; ci++) {
    const c = cards[ci]; if ((ci & 127) === 127 && due()) yield;
    if (keep < 1 && c.rnd > keep) continue;
    const sz = c.size * grow, side = cross3(c.up, c.n), k = kOf(c);
    quad(c, c.up, side, c.n, sz, k);
    if (crossed(c)) quad(c, c.up, c.n, side.map(v => -v), sz, 0);
  }
  const g = new THREE.BufferGeometry(), A = THREE.BufferAttribute;
  g.setAttribute('position', new A(pos, 3)); g.setAttribute('uv', new A(uv, 2)); g.setAttribute('normal', new A(nor, 3));
  g.setAttribute('wind', new A(wnd, 4)); g.setAttribute('info', new A(info, 4)); g.setIndex(new A(idx, 1));
  return g;
}
// a plain array into a typed one, a block at a time (the leaves of a big beech are millions of numbers)
function* typed(arr, Type = Float32Array) {
  const out = new Type(arr.length);
  for (let i = 0; i < arr.length; i += 32768) { const e = Math.min(arr.length, i + 32768); for (let j = i; j < e; j++) out[j] = arr[j]; if (due()) yield; }
  return out;
}


// ---------------------------------------------------------------- blades: big leaves and palm fronds as real geometry
// A blade is a strip along a drooping spine: u runs across (âˆ’1 edge, 0 midrib, +1 edge), v along (0 base, 1 tip).
// Shape is geometry (width profile, V-fold, curl, twist, droop); tears, holes and leaflet splits are cut in the shader.
// Blade types (binfo.x): 0 entire, 1 banana (torn into strips), 2 monstera (holes and slits), 3 pinnate (palm/fern),
// 4 fan (palmate, split at the rim), 5 bract (heliconia, palette `flower`), 6 striped (calathea: feathered bands, binfo.y the band count), 7 wood (fungus brackets, dead leaves: palette `dry`).
export const BLADE = { entire: 0, banana: 1, monstera: 2, pinnate: 3, fan: 4, bract: 5, striped: 6, wood: 7 };
const PROFILES = {
  ovate: v => Math.pow(Math.sin(Math.PI * Math.pow(v, 0.8)), 0.8) * (1 - 0.6 * smooth(0.85, 1, v)),        /* drip tip */
  oblong: v => smooth(0, 0.06, v) * (1 - smooth(0.88, 1, v) * 0.85) * (0.88 + 0.12 * Math.sin(Math.PI * v)),
  heart: v => Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(0.12 + 0.88 * v, 0.62))), 0.9),
  frond: v => Math.pow(Math.sin(Math.PI * Math.pow(v, 0.65)), 0.75),
  fan: v => Math.pow(v, 0.9) * (1 - smooth(0.92, 1, v) * 0.5),
  strap: v => (1 - smooth(0.6, 1, v) * 0.9) * smooth(0, 0.05, v),
  pad: v => Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(0.04 + 0.96 * v, 1.25))), 0.55),   /* a cactus pad, widest past the middle */
  /* a fan leaf's segment (tapering, and blunt); the radius of a wrapped blade along its length: a pitcher, its rolled lip, a bud, a spore head on its stalk; a vein lying on the ground */
  gore: v => (v < 0.58 ? 0.06 + 0.94 * v / 0.58 : Math.max(0.03, 1 - Math.pow((v - 0.58) / 0.42, 1.25))), gore2: v => 0.06 + 0.94 * v * (1 - 0.35 * smooth(0.93, 1, v)),
  urn: v => Math.sin(Math.PI * Math.min(0.5, 0.06 + v * 1.25)) * (1 - 0.34 * smooth(0.3, 0.68, v)) + 0.16 * smooth(0.75, 1, v), lip: v => 0.78 + 0.32 * Math.sin(Math.PI * v), bud: v => Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(0.05 + 0.95 * v, 0.85))), 0.7),
  /* a fan leaf's pleat: widens straight from the stalk, a short tooth at the rim */
  pleat: v => (v < 0.9 ? 0.02 + 0.98 * v : 0.902 * (1 - 0.72 * (v - 0.9) / 0.1)),
  pod: v => Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(0.05 + 0.95 * v, 0.82))), 0.62) * (1 - 0.45 * smooth(0.72, 1, v)),   /* a cacao pod: a short neck, a heavy middle, a drawn-out tip */
  spore: v => (v < 0.55 ? 0.22 : 0.22 + 0.78 * Math.sin(Math.PI * Math.min(1, (v - 0.55) / 0.45 * 0.85 + 0.12))), vein: () => 1,
};
function buildBlades(THREE, G, blades, lod) {
  const pos = [], uv = [], wnd = [], info = [], idx = [];
  for (const b of blades) {
    if (lod === 1 && b.near) continue;   /* a blade drawn close only; the ones left widen (b.grow). No older plant sets either */
    const wide = lod === 1 && b.grow ? b.grow : 1;
    const rows = Math.max(3, Math.round((b.rows ?? 12) * (lod === 1 ? 0.5 : 1))), cols = Math.max(1, Math.round((b.cols ?? 3) * (lod === 1 ? 0.5 : 1)));
    const prof = PROFILES[b.profile] || PROFILES.ovate, pet = b.petiole ?? 0;
    let d = norm3(b.dir), p = b.base.slice();
    let face = norm3(b.face ?? [0, 1, 0]); { const k = dot3(face, d); face = norm3([face[0] - d[0] * k, face[1] - d[1] * k, face[2] - d[2] * k]); }
    const base = pos.length / 3, w4 = [G.d1[b.node], G.d2[b.node], G.ph1[b.node], G.ph2[b.node]], ds0 = b.length / rows;
    /* b.space puts the rows where the outline turns: 'ends' both ends (a round pad, a fruit), 'rim' the far end (a pleat's teeth). Unset: evenly, as ever */
    const vAt = b.space === 'ends' ? (r) => 0.5 - 0.5 * Math.cos(Math.PI * r / rows) : b.space === 'rim' ? (r) => 1 - Math.pow(1 - r / rows, 1.9) : null;
    for (let r = 0; r <= rows; r++) {
      const v = vAt ? vAt(r) : r / rows, ds = vAt ? b.length * (r ? v - vAt(r - 1) : 0) : ds0;
      if (r > 0) {
        // droop: gravity bends the spine more the further out it is; twist turns the face about the spine
        d = norm3([d[0], d[1] - b.droop * ds / b.length * (0.4 + 1.6 * v), d[2]]);
        p = [p[0] + d[0] * ds, p[1] + d[1] * ds, p[2] + d[2] * ds];
        if (b.twist) face = rotAbout(face, d, b.twist / rows);
      }
      let side = norm3(cross3(d, face)); face = norm3(cross3(side, d));
      const vv = (v - pet) / (1 - pet), w = (vv <= 0 ? b.width * 0.03 : b.width * prof(vv)) * wide;
      if (b.wrap) {   /* the blade closed into a tube round its spine, w its radius there: pitchers, buds */
        for (let c = -cols; c <= cols; c++) { const u = c / cols, t = Math.PI * u, w1 = b.ridge ? w * (1 - b.ridge * (c & 1)) : w, s = Math.sin(t) * w1, k = Math.cos(t) * w1; pos.push(p[0] + side[0] * s + face[0] * k, p[1] + side[1] * s + face[1] * k, p[2] + side[2] * s + face[2] * k); uv.push(u, v); wnd.push(...w4); info.push(b.type + (b.rnd ?? 0.5) * 0.99, b.count ?? 10, b.damage ?? 0, b.length); }
        continue; }
      for (let c = -cols; c <= cols; c++) {
        const u = c / cols, a = Math.abs(u) * w;
        const down = a * Math.sin(b.fold ?? 0) + u * u * w * (b.curl ?? 0) * (0.4 + 0.6 * v) - (b.bulge ? b.bulge * Math.sqrt(1 - u * u) * (vv > 0 ? Math.min(1, prof(vv)) : 0) : 0);
        pos.push(p[0] + side[0] * u * w - face[0] * down, p[1] + side[1] * u * w - face[1] * down, p[2] + side[2] * u * w - face[2] * down);
        uv.push(u, v); wnd.push(...w4); info.push(b.type + (b.rnd ?? 0.5) * 0.99, b.count ?? 10, b.damage ?? 0, b.length);
      }
    }
    const rc = 2 * cols + 1;
    for (let r = 0; r < rows; r++) for (let c = 0; c < rc - 1; c++) { const a = base + r * rc + c, e = a + rc; idx.push(a, e, e + 1, a, e + 1, a + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('wind', new THREE.Float32BufferAttribute(wnd, 4));
  g.setAttribute('binfo', new THREE.Float32BufferAttribute(info, 4));
  g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  if (pos.length) g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- foliage density: self-shadowing and sky light
// Leaf area per voxel (a 3D texture). Sunlight is marched through it in the shaders, so the crown darkens inside,
// clumps shade each other and the sun can move for free. Channel G holds how much open sky each voxel sees.
function* buildDensity(THREE, G, cards, blades = [], bounce = 0) {   /* steps: yields when the step's time slice is spent (due) */
  const box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  const grow = p => { for (let a = 0; a < 3; a++) { box[a] = Math.min(box[a], p[a]); box[a + 3] = Math.max(box[a + 3], p[a]); } };
  for (let i = 0; i < G.n; i++) { if ((i & 1023) === 1023 && due()) yield; if (!(G.flag[i] & F_GONE)) grow(G.p(i)); }
  for (let ci = 0; ci < cards.length; ci++) { if ((ci & 1023) === 1023 && due()) yield; const c = cards[ci]; grow([c.at[0] + c.up[0] * c.size, c.at[1] + c.up[1] * c.size, c.at[2] + c.up[2] * c.size]); }
  for (const b of blades) { grow(b.base); grow([b.base[0] + b.dir[0] * b.length, b.base[1] + b.dir[1] * b.length - b.droop * b.length * 0.5, b.base[2] + b.dir[2] * b.length]); }
  yield; GROVE_BUILD.at = 'density splat';
  const ext = Math.max(box[3] - box[0], box[4] - box[1], box[5] - box[2]), cell = ext / 30;
  const dims = [0, 1, 2].map(a => Math.min(44, Math.ceil((box[a + 3] - box[a]) / cell) + 4));
  const org = [box[0] - 2 * cell, box[1] - 2 * cell, box[2] - 2 * cell];
  const [nx, ny, nz] = dims, N = nx * ny * nz, D = new Float32Array(N), vol = cell ** 3;
  const id = (i, j, k) => (k * ny + j) * nx + i;
  const splat = (p, amt) => {
    const fx = (p[0] - org[0]) / cell - 0.5, fy = (p[1] - org[1]) / cell - 0.5, fz = (p[2] - org[2]) / cell - 0.5;
    const i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz), u = fx - i, v = fy - j, w = fz - k;
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let c = 0; c < 2; c++) {
      const ii = i + a, jj = j + b, kk = k + c; if (ii < 0 || jj < 0 || kk < 0 || ii >= nx || jj >= ny || kk >= nz) continue;
      D[id(ii, jj, kk)] += amt * (a ? u : 1 - u) * (b ? v : 1 - v) * (c ? w : 1 - w);
    }
  };
  // a spray card covers about half its square; seen from a random direction leaf area projects at 0.5
  for (let ci = 0; ci < cards.length; ci++) { if ((ci & 1023) === 1023 && due()) yield; const c = cards[ci]; splat([c.at[0] + c.up[0] * c.size * 0.5, c.at[1] + c.up[1] * c.size * 0.5, c.at[2] + c.up[2] * c.size * 0.5], c.size * c.size * 0.5 * (c.cross ? 1.6 : 1) * 0.5 / vol); }
  // a blade: its area spread along its (roughly drooped) spine
  for (const b of blades) for (let k = 0; k < 4; k++) {
    const v = (k + 0.5) / 4, L = b.length * v;
    splat([b.base[0] + b.dir[0] * L, b.base[1] + b.dir[1] * L - b.droop * L * v * 0.5, b.base[2] + b.dir[2] * L], b.length * b.width * 1.2 * (b.type === 3 ? 0.55 : 1) * 0.5 / 4 / vol);
  }
  for (let i = 0; i < G.n; i++) {
    if ((i & 1023) === 1023 && due()) yield;
    const p = G.parent[i]; if (p < 0 || G.flag[i] & F_GONE || G.r[i] < 0.03) continue;
    const L = Math.hypot(G.x[i] - G.x[p], G.y[i] - G.y[p], G.z[i] - G.z[p]);
    splat([(G.x[i] + G.x[p]) / 2, (G.y[i] + G.y[p]) / 2, (G.z[i] + G.z[p]) / 2], 2 * G.r[i] * L / vol);
  }
  // one soft blur so single cards don't make hard voxel shadows
  const blur = (src, axis) => {
    const out = new Float32Array(N), st = axis === 0 ? 1 : axis === 1 ? nx : nx * ny, lim = dims[axis];
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const c = [i, j, k][axis], o = id(i, j, k);
      out[o] = src[o] * 0.5 + (c > 0 ? src[o - st] : 0) * 0.25 + (c < lim - 1 ? src[o + st] : 0) * 0.25;
    }
    return out;
  };
  yield; GROVE_BUILD.at = 'density blur'; const S1 = blur(D, 0); yield; const S2 = blur(S1, 1); yield; const S = blur(S2, 2); yield; GROVE_BUILD.at = 'density sky';
  let mx = 0; for (let i = 0; i < N; i++) mx = Math.max(mx, S[i]);
  // sky visibility: march 7 directions of the upper sky through the density
  const dirs = [[0, 1, 0]]; for (let a = 0; a < 6; a++) dirs.push(norm3([Math.cos(a * 1.047) * 0.8, 0.6, Math.sin(a * 1.047) * 0.8]));
  const sky = new Float32Array(N);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) {
    if (due()) yield;
    for (let i = 0; i < nx; i++) {
    let vis = 0;
    for (const d of dirs) {
      let tau = 0, x = i + 0.5, y = j + 0.5, z = k + 0.5;
      for (let s = 0; s < 16; s++) {
        x += d[0] * 1.5; y += d[1] * 1.5; z += d[2] * 1.5;
        if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) break;
        tau += S[id(x | 0, y | 0, z | 0)] * 1.5 * cell;
      }
      vis += Math.exp(-tau);
    }
    /* bounce, the share of the light a crown stops that it passes on instead of drinking. Leaves drink it (0, as every tree before); petals scatter it, so inside a cloud of blossom it is dim, never night. At 0 the cherries' boughs went to black out of the sun and their inner flowers to slate */
    sky[id(i, j, k)] = vis / dirs.length + (1 - vis / dirs.length) * bounce;
    }
  }
  yield; GROVE_BUILD.at = 'density pack';
  const data = new Uint8Array(N * 4);
  for (let i = 0; i < N; i++) { data[i * 4] = Math.round(255 * S[i] / (mx || 1)); data[i * 4 + 1] = Math.round(255 * sky[i]); data[i * 4 + 3] = 255; }
  const tex = new THREE.Data3DTexture(data, nx, ny, nz);
  tex.format = THREE.RGBAFormat; tex.type = THREE.UnsignedByteType; tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = tex.wrapR = THREE.ClampToEdgeWrapping; tex.unpackAlignment = 1; tex.needsUpdate = true;
  const size = dims.map(d => d * cell);
  return { tex, origin: org, size, densMax: mx, cell, box, ext };
}

// ---------------------------------------------------------------- leaf atlas, drawn once on a canvas
// RGBA: R leaf shading (veins, per-leaf brightness), G per-leaf hue, B 0 upper side / 0.5 underside / 1 wood, A cover.
let atlasCache = null;   /* kept on ONE_STATE.atlas too, so every copy of this module paints one atlas */
// two drawings of every spray (the second mirrored, with its own leaves), so close-up crowns don't repeat one picture;
// tile i + nÂ·v is drawing v of spray i, 8 tiles across
export const ATLAS_COLS = 8, atlasRows = () => Math.ceil(2 * LEAF_TILES.length / ATLAS_COLS);
export function leafAtlas(THREE) {
  atlasCache ??= ONE_STATE.atlas; if (atlasCache) return atlasCache;
  const S = 512, cv = document.createElement('canvas'), n = LEAF_TILES.length; cv.width = S * ATLAS_COLS; cv.height = S * atlasRows();
  const ctx = cv.getContext('2d');
  for (let v = 0; v < 2; v++) LEAF_TILES.forEach((name, i) => {
    const t = i + n * v;
    ctx.save(); ctx.translate((t % ATLAS_COLS) * S, Math.floor(t / ATLAS_COLS) * S); ctx.beginPath(); ctx.rect(2, 2, S - 4, S - 4); ctx.clip();
    if (v) { ctx.translate(S, 0); ctx.scale(-1, 1); }
    drawSpray(ctx, SPRAYS[name], S, rng(i * 97 + 11 + v * 5003)); ctx.restore();
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.flipY = false; tex.colorSpace = THREE.NoColorSpace; tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.anisotropy = 4;
  return (atlasCache = ONE_STATE.atlas = { tex, canvas: cv });
}

/*
 * the share of the atlas the leaves cover at the cards' alpha test (0.5), read once from the canvas the cards draw: the share of the shadow rays a leaf card stops in the
 * tracer (translucent.js declareLight); null where there is no canvas (node)
 */
let atlasCov;
export function atlasCoverage() {
  if (atlasCov !== undefined) return atlasCov;
  const cv = (atlasCache ?? ONE_STATE.atlas)?.canvas; if (!cv?.getContext) return null;
  try { atlasCov = maskCoverage(cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, 0.5, 13); } catch { atlasCov = null; }
  return atlasCov;
}

const colour = (shade, hue, kind) => `rgb(${Math.round(clamp(shade, 0, 1) * 255)},${Math.round(clamp(hue, 0, 1) * 255)},${kind === 'wood' ? 255 : kind === 'under' ? 128 : 0})`;
function leafOutline(shape, u, serr) {
  let w;
  switch (shape) {
    case 'lance': w = Math.pow(Math.sin(Math.PI * u), 1.1); break;
    case 'driptip': w = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.72)), 0.85) * (1 - 0.82 * smooth(0.7, 1, u)); break; /* rainforest: a long drip tip */
    case 'lobed': w = Math.pow(Math.sin(Math.PI * Math.pow(u, 1.25)), 0.8) * (0.55 + 0.45 * Math.pow(Math.abs(Math.sin(u * Math.PI * 4.5)), 0.7)) + (u < 0.08 ? 0.25 * (1 - u / 0.08) : 0); break;
    default: w = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.78)), 0.85);
  }
  if (serr) w *= 1 + serr * (((u * 26) % 1) - 0.5) * 2 * Math.min(1, u * 5);
  return w;
}
function drawLeaf(ctx, x, y, ang, L, W, shape, serr, kind, shade, hue) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
  const blade = (l, w, sh) => {
    ctx.beginPath(); const n = 40;
    for (let k = 0; k <= n; k++) { const u = k / n; ctx.lineTo(leafOutline(sh, u, serr) * w * l * 0.5, -u * l); }
    for (let k = n; k >= 0; k--) { const u = k / n; ctx.lineTo(-leafOutline(sh, u, serr) * w * l * 0.5, -u * l); }
    ctx.closePath(); ctx.fill();
  };
  ctx.fillStyle = colour(shade, hue, kind);
  if (shape === 'palm' || shape === 'hawthorn' || shape === 'ivy') {
    // ivy: three to five short, broad, triangular lobes from a heart-shaped base
    const lobes = shape === 'palm' ? [[-1.25, 0.5], [-0.62, 0.85], [0, 1], [0.62, 0.85], [1.25, 0.5]] : shape === 'ivy' ? [[-1.05, 0.62], [-0.5, 0.8], [0, 1], [0.5, 0.8], [1.05, 0.62]] : [[-0.75, 0.6], [-0.3, 0.85], [0.05, 1], [0.45, 0.8], [0.85, 0.55]];
    for (const [a, s] of lobes) { ctx.save(); ctx.rotate(a); blade(L * s, shape === 'palm' ? 0.42 : shape === 'ivy' ? 0.62 : 0.38, shape === 'ivy' ? 'lance' : 'ovate'); ctx.restore(); }
    ctx.beginPath(); ctx.arc(0, -L * 0.12, L * (shape === 'ivy' ? 0.3 : 0.17), 0, Math.PI * 2); ctx.fill();
  } else blade(L, W, shape);
  // midrib and a few side veins, a touch darker
  ctx.strokeStyle = colour(shade * 0.8, hue, kind); ctx.lineWidth = Math.max(1.2, L * 0.022);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -L * 0.88); ctx.stroke();
  if (L > 60 && shape !== 'lance') { ctx.lineWidth = Math.max(0.8, L * 0.01); for (let v = 0.2; v < 0.8; v += 0.13) for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, -v * L); ctx.lineTo(sd * W * L * 0.32 * leafOutline(shape === 'palm' ? 'ovate' : shape, v + 0.1, 0), -(v + 0.12) * L); ctx.stroke(); } }
  ctx.restore();
}
function drawSpray(ctx, sp, S, r) {
  const wood = (w, pts) => { ctx.strokeStyle = colour(0.7, 0.5, 'wood'); ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); };
  const leafKind = () => r() < sp.under ? 'under' : 'top';
  const L = sp.len * S;
  if (sp.layout === 'alternate' || sp.layout === 'cluster') {
    const twigs = sp.layout === 'cluster' ? 4 : 1, per = Math.ceil(sp.count / twigs);
    for (let t = 0; t < twigs; t++) {
      const ta = twigs > 1 ? (t / (twigs - 1) - 0.5) * 1.3 : 0, bend = (r() - 0.5) * 0.25 * S;
      const len = twigs > 1 ? S * 0.62 : S * 0.78;
      const pt = u => [S / 2 + Math.sin(ta) * u * len + bend * u * u, S - Math.cos(ta) * u * len];
      wood(sp.layout === 'cluster' ? 3 : 5, Array.from({ length: 9 }, (_, k) => pt(k / 8)));
      for (let k = 0; k < per; k++) {
        const u = 0.18 + 0.82 * (k + 0.5) / per, [x, y] = pt(u), side = (k % 2 ? 1 : -1) * (sp.layout === 'cluster' ? (r() < 0.5 ? 1 : -1) : 1);
        const terminal = k === per - 1 && sp.layout === 'alternate';
        const ang = ta + (terminal ? (r() - 0.5) * 0.3 : side * (0.6 + 0.5 * r()));
        const ll = L * (terminal ? 1 : 0.75 + 0.3 * Math.sin(Math.PI * u)) * (0.85 + 0.3 * r());
        drawLeaf(ctx, x, y, ang, ll, sp.width * (0.55 + 0.45 * r()), sp.shape, sp.serrate || 0, leafKind(), 0.72 + 0.28 * r(), r());
      }
    }
  } else if (sp.layout === 'digitate') {
    // kapok: long stalks each ending in a hand of 5â€“7 narrow leaflets
    for (let k = 0; k < sp.count; k++) {
      const a = (k / Math.max(1, sp.count - 1) - 0.5) * 1.1, bx = S / 2 + Math.sin(a) * S * 0.3, by = S - Math.cos(a) * S * 0.36;
      wood(3, [[S / 2, S], [bx, by]]);
      const n = 5 + Math.floor(r() * 3);
      for (let j = 0; j < n; j++) drawLeaf(ctx, bx, by, a + (j / (n - 1) - 0.5) * 2.4, L * (0.75 + 0.3 * Math.sin(Math.PI * j / (n - 1))), sp.width, sp.shape, 0, leafKind(), 0.72 + 0.28 * r(), r());
    }
  } else if (sp.layout === 'palmate') {
    wood(5, [[S / 2, S], [S / 2, S * 0.7]]);
    for (let k = 0; k < sp.count; k++) {
      const a = (k / (sp.count - 1) - 0.5) * 1.7 + (r() - 0.5) * 0.3, pl = S * (0.12 + 0.12 * r());
      const bx = S / 2 + Math.sin(a) * pl, by = S * 0.72 - Math.cos(a) * pl;
      wood(2.5, [[S / 2, S * 0.72], [bx, by]]);
      drawLeaf(ctx, bx, by, a * 0.8, L * (0.75 + 0.25 * r()), 1, 'palm', 0.04, leafKind(), 0.72 + 0.28 * r(), r());
    }
  } else if (sp.layout === 'pinnate') {
    for (let c = 0; c < sp.count; c++) {
      const a = (c ? 1 : -1) * (0.25 + 0.2 * r()), len = S * 0.85;
      const pt = u => [S / 2 + Math.sin(a) * u * len, S - Math.cos(a) * u * len];
      wood(3, [pt(0), pt(1)]);
      const pairs = 4;
      for (let k = 0; k < pairs; k++) {
        const u = 0.3 + 0.62 * k / pairs, [x, y] = pt(u);
        for (const sd of [-1, 1]) drawLeaf(ctx, x, y, a + sd * (1.05 + 0.2 * r()), L * (0.85 + 0.25 * r()), sp.width, 'lance', sp.serrate, leafKind(), 0.72 + 0.28 * r(), r());
      }
      const [x, y] = pt(0.94); drawLeaf(ctx, x, y, a, L, sp.width, 'lance', sp.serrate, leafKind(), 0.75 + 0.25 * r(), r());
    }
  } else if (sp.layout === 'needles') {
    wood(7, [[S / 2, S], [S / 2, S * 0.45]]);
    for (let k = 0; k < sp.count; k++) {
      const u = 0.25 + 0.75 * Math.pow(r(), 0.7), x = S / 2, y = S - u * S * 0.55;
      const a = (r() - 0.5) * 2.3 * (1 - 0.35 * u), l = L * (0.6 + 0.5 * r()), curl = (r() - 0.5) * 0.4;
      ctx.strokeStyle = colour(0.62 + 0.38 * r(), r(), r() < sp.under ? 'under' : 'top'); ctx.lineWidth = Math.max(2, sp.width * S); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + Math.sin(a) * l * 0.5, y - Math.cos(a) * l * 0.5, x + Math.sin(a + curl) * l, y - Math.cos(a + curl) * l); ctx.stroke();
    }
  } else if (sp.layout === 'frond') {
    // cypress: flat sprays of scale leaves, branching three times
    const branch = (x, y, a, len, w, depth) => {
      const ex = x + Math.sin(a) * len, ey = y - Math.cos(a) * len;
      ctx.strokeStyle = depth === 3 ? colour(0.7, 0.5, 'wood') : colour(0.62 + 0.38 * r(), r(), 'top'); ctx.lineWidth = w; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.stroke();
      if (depth <= 0) return;
      const n = depth === 3 ? 7 : 5;
      for (let k = 1; k <= n; k++) {
        const u = k / (n + 1), side = k % 2 ? 1 : -1;
        branch(x + Math.sin(a) * len * u, y - Math.cos(a) * len * u, a + side * (0.55 + 0.25 * r()), len * (0.42 - 0.12 * u) * (0.8 + 0.4 * r()), w * 0.75, depth - 1);
      }
    };
    for (let k = 0; k < sp.count; k++) branch(S / 2, S, (k / (sp.count - 1) - 0.5) * 0.7, S * 0.55 * (0.85 + 0.3 * r()), 12, 3);
  } else if (sp.layout === 'trifoliate') {
    for (let c = 0; c < 2; c++) {
      const a = (c ? 1 : -1) * (0.35 + 0.2 * r()), len = S * 0.4, ex = S / 2 + Math.sin(a) * len, ey = S - Math.cos(a) * len;
      wood(3.5, [[S / 2, S], [ex, ey]]);
      for (const la of [-1.1, 0, 1.1]) drawLeaf(ctx, ex, ey, a + la * 0.8, L * (la ? 0.8 : 1), sp.width, 'ovate', sp.serrate, leafKind(), 0.72 + 0.28 * r(), r());
    }
  }
}

// ---------------------------------------------------------------- materials (TSL)
// One shader per material type (bark, leaves, impostor); every tree and species shares them, only uniforms differ.
// The palette is appearance: `leaf` is foliage in shadow, `leafLit` foliage in full sun, `bark` sunlit bark.
// A surface is shadowColourÂ·skyÂ·ao + (litColour âˆ’ shadowColour)Â·sunÂ·wrap(nÂ·l)Â·selfShadow, so palettes taken from a
// photo come out as they were photographed.
function makeShaders(THREE, TSL) {
  const { output, cameraViewMatrix } = TSL;   /* the lit material's own output (bake and debug views) and the view matrix (its normal) */
  const { Fn, float, vec2, vec3, vec4, attribute, uv, texture, texture3D, varying, mix, step, smoothstep, clamp: cl, sin, cos, pow, exp, abs, sign,
    max, min, fract, floor, dot, cross, normalize, length, log2, fwidth, screenCoordinate, faceDirection, cameraPosition, positionWorld,
    positionGeometry, modelWorldMatrix, modelWorldMatrixInverse, diffuseColor, Loop, wgslFn, select, int, uint, ivec2 } = TSL;
  const sgn = v => select(v.greaterThanEqual(0), float(1), float(-1));
  const MARCH_ON = marchOn(), MN = MARCH_ON ? marchNodes(TSL) : null, MARCH_PX = MARCH.maxPx;   /* the far card marched in depth; read once when the shaders are made (the switch applies after a reload) */
  /* the crown light's shared numbers: on (the switch), and the one sun and the knobs for the card-free crowns, whose material is shared by every world (the last world set wins: one sun a scene) */
  const CLU = { on: TSL.uniform(1), sunDir: TSL.uniform(new THREE.Vector3(0.4, 0.8, 0.3).normalize()), sunCol: TSL.uniform(new THREE.Color(1, 1, 1)), depth: TSL.uniform(0.6), thru: TSL.uniform(0.8), back: TSL.uniform(0.6) };
  const COOL = vec3(0.66, 0.74, 0.88), WARM = vec3(1.18, 1.05, 0.55);
  /* the albedo factor by depth into the crown (sky: 1 on the open hull, toward 0 deep inside): darker and cooler inside, a little brighter outside; and the warm tint of light through a leaf */
  /* only the truly deep leaves darken, the open half lifts as much, so the crown's mean stays and its depth shows */
  /* the cards still 7 to 13 % darker overall): the outer lift wider and stronger, the cool a little lighter */
  const crownTint = (sky, leafness, depthK) => { const k = leafness.mul(depthK).mul(CLU.on).toVar(), inner = float(1).sub(smoothstep(0.08, 0.55, sky)).mul(k), outer = smoothstep(0.3, 0.85, sky).mul(k);
    return mix(vec3(1), COOL, inner).mul(outer.mul(0.4).add(1)); };
  const warmTint = (leafness) => mix(vec3(1), WARM, leafness.mul(CLU.on));
  /*
 * THE LEAF'S LIGHT THROUGH is the translucent block, thin mode (botany/leaf-light.js: the uniform set the ours engine draws with), replacing the two hand-made terms (the back lobe pow(V.sun, 4) x translucency and the shaded side's smoothstep x transmission).
 * The crown's own occlusion multiplies it, mix(0.12, 1, smoothstep(0.15, 0.7, sky)), so deep leaves get little and the crown keeps its holes and depth (without it the crown went flat); the sun's visibility (the key's shade, the stand) and the sun's height gate it as before.
 * Sliders: Leaf translucency (translucency, 0.6 is the default: x 1) scales it, transmission (0.8 default) is a second gain on the same light. KG is the calibration measured on the crowns (leaf-leaf-grove-stills).
 */
  const LL = leafLight({ THREE, TSL }), crownOcc = (sky) => mix(float(0.12), float(1), smoothstep(0.15, 0.7, sky));
  /* the sun crosses the crown before it comes through a leaf (leaf-light.js crossCrown); the leaf normals lean to the crown's outside, so the seen face's normal stands for it */
  const crossK = (nW, L) => crossCrown(TSL, dot(nW, L));
  const leafThrough = (nW, L, vis, sky, trans, thru) => LL.nodes({ p: positionWorld, N: nW, V: normalize(cameraPosition.sub(positionWorld)), L }).through.mul(LL.KG).mul(crossK(nW, L)).mul(trans.mul(1 / 0.6)).mul(thru.mul(1 / 0.8)).mul(crownOcc(sky)).mul(mix(float(0.35), float(1), vis)).mul(cl(L.y.mul(4), 0, 1));

  // every tree part is a LIT material. The scene's key, sky fill, shadows, AO, bounce and the camera's exposure light its colour as they light the land; what light does through and around leaves (the light through them, the backlit rim, the narrow lobe toward the sun) is added from the same sun (U.sunCol, U.sunDir: read from the scene's light every frame), and the crown's own self-shadow (the density grid) dims the key's shadow and its sky occlusion the indirect light. The bake views and the debug views keep their raw data (outputNode). Was: MeshBasicNodeMaterial with its own light (palette x LIGHT_K), which read dark under one exposure and luminous under another.
  class TreeMaterial extends THREE.MeshStandardNodeMaterial {
    constructor(o) { super(o); this.roughness = 0.85; this.metalness = 0; this.userData.aoOwn = true; }
    // premulNode = 1 while baking impostors: the atlas holds colour Ã— coverage, so filtering it stays exact
    setupDiffuseColor(builder) { super.setupDiffuseColor(builder); if (this.albedoNode) { diffuseColor.assign(vec4(this.albedoNode, diffuseColor.a)); return; } if (this.surfaceNode) diffuseColor.assign(vec4(this.surfaceNode.mul(mix(float(1), diffuseColor.a, this.premulNode ?? float(0))), diffuseColor.a)); }
  }

  // integer hash and value noise, deterministic across GPUs (PCG, O'Neill)
  const hashFn = wgslFn(`fn trHash(p: vec2<i32>) -> f32 { var h = bitcast<u32>(p.x) * 747796405u + bitcast<u32>(p.y) * 2891336453u + 12345u;
    h = ((h >> ((h >> 28u) + 4u)) ^ h) * 277803737u; h = (h >> 22u) ^ h; return f32(h) * (1.0 / 4294967295.0); }`);
  const noiseFn = wgslFn(`fn trNoise(p: vec2<f32>, period: f32) -> f32 {
    let i = floor(p); let f = p - i; let u = f * f * (3.0 - 2.0 * f);
    let per = max(period, 1.0);
    let x0 = i32(i.x - per * floor(i.x / per)); let x1 = i32((i.x + 1.0) - per * floor((i.x + 1.0) / per)); let y0 = i32(i.y);
    return mix(mix(trHash(vec2<i32>(x0, y0)), trHash(vec2<i32>(x1, y0)), u.x), mix(trHash(vec2<i32>(x0, y0 + 1)), trHash(vec2<i32>(x1, y0 + 1)), u.x), u.y); }`, [hashFn]);
  // bark: long plates split by furrows, seamless round the branch (the noise repeats exactly uRep times)
  const barkFn = wgslFn(`fn trBark(uv: vec3<f32>, furrow: f32, plates: f32) -> f32 {
    let rep = abs(uv.z);
    let a = trNoise(vec2<f32>(uv.x * 3.0, uv.y * 0.9), rep * 3.0);
    let b = trNoise(vec2<f32>(uv.x * 7.0 + 3.1, uv.y * 2.6), rep * 7.0);
    let c = trNoise(vec2<f32>(uv.x * 2.0 + 9.0, uv.y * 0.35), rep * 2.0);
    let ridge = abs(a * 2.0 - 1.0) + (b - 0.5) * 0.35;
    let plate = smoothstep(0.08, 0.42, ridge);
    let fine = 0.86 + 0.28 * b;
    let blot = mix(1.0, 0.75 + 0.5 * c, plates);
    return mix(1.0, mix(0.36, 1.08, plate), furrow) * fine * blot; }`, [noiseFn]);
  /*
 * KLEIN BARK. the shade is a
 * scalar here (the palette colour stays ours), so the ratio's luminance rides on it. uv is the bark uv (x repeats round the branch, y is metres over the species' bark scale), kind the array slice (a uniform in the lit bark, an attribute in the solid one)
 */
  const KN = barkKleinNodes(THREE, TSL), KB = KN.K;
  /*
 * the uv-by-screen-derivatives scale is gone. It was one isotropic number per 2x2 pixel
 * quad (noisy mips: the moire) on a uv that is NOT even in metres (u repeats round the base radius of each branch, so on the tapering trunk and the buttress the round axis shrinks or grows against the
 * length: the stretch). tri-planar in the tree's own space (positionGeometry, before the wind, so the bark never swims), metres over the kind's TILE_M,
 * the smooth projected coordinates giving the sampler true mips. Far: the set is a detail ratio (mean 1) that its mips average to 1, so a second, MACRO sample at 3.7 tiles (plates and light patches
 * a metre across) rides on it and grows with distance: the bark's pattern still reads where the fine grain is under a pixel. One sample feeds the colour and the relief (kleinAt)
 */
  const TILE_ARR = Array.from({ length: BARK_SLICES }, () => 0.6); for (const [k, m] of Object.entries(TILE_M)) { const i = barkId(k); if (i >= 0 && i < BARK_SLICES) TILE_ARR[i] = m; }
  const TILE_U = TSL.uniformArray(TILE_ARR, 'float'), LUM = vec3(0.2126, 0.7152, 0.0722);
  /* each kind's relief row, one vec4 and one float a slice: uniform arrays, so the one shader serves every kind (the meshlet bark carries the kind as an attribute) */
  const RLA = Array.from({ length: BARK_SLICES }, () => new THREE.Vector4(8, 4, 0.2, 0)), RLM = Array.from({ length: BARK_SLICES }, () => 0.01);
  for (const b of BARKS) if (b.id < BARK_SLICES) { const r = barkRelief(b); RLA[b.id].set(r[0], r[1], r[2], r[3]); RLM[b.id] = r[4]; }
  /* the plates of an oak and a Scots pine at real sizes (bark.js REAL_BARKS, bark-real.js), four vec4 a row, over the Original bark by KB.own (Env, Bark: New bark, on; Before: 0) */
  /* the bark's two warps, drawn in two places: with the real plates one function in the shader (0.8 KB less), without them the text it always was */
  const warp3 = (q, a, b, c, m) => vec3(noise3(a ? q.add(a) : q), noise3(q.add(b)), noise3(q.add(c))).mul(m), warpF = Fn(([q]) => warp3(q.mul(5), 0, 5.2, 9.7, 0.06).add(warp3(q.mul(18), 2.1, 6.3, 3.9, 0.02))).setLayout({ name: 'barkWarp', type: 'vec3', inputs: [{ name: 'q', type: 'vec3' }] });
  const noiseF = Fn(([q]) => TSL.mx_noise_float(q)).setLayout({ name: 'bNz', type: 'float', inputs: [{ name: 'q', type: 'vec3' }] }), noise3 = (q) => (KB.ownHas ? noiseF(q) : TSL.mx_noise_float(q));
  const warps = (p) => (KB.ownHas ? [warpF(p), null] : [warp3(p.mul(5), 0, 5.2, 9.7, 0.06), warp3(p.mul(18), 2.1, 6.3, 3.9, 0.02)]);
  const RPA = Array.from({ length: (BARK_SLICES + SET_ROWS + Object.keys(REAL_BARKS).length + 1) * 4 }, () => new THREE.Vector4()), putRow = (at, r, set) => { if (r.plates) plateTexels(r.plates, true, set).forEach((v, i) => RPA[at * 4 + i].set(...v)); }; for (const [k, r] of Object.entries(GROVE_KIND)) putRow(barkId(k), REAL_BARKS[r]); for (const r of Object.values(REAL_BARKS)) { putRow(BARK_SLICES + r.row, r); putRow(BARK_SLICES + SET_ROWS + r.row, r, true); } const REAL_U = TSL.uniformArray(RPA, 'vec4');
  const RELIEF_U = TSL.uniformArray(RLA, 'vec4'), RELIEF_M = TSL.uniformArray(RLM, 'float');
  /** the layered colour (KS from kleinAt): the bark's surface layers (Scales, Weathering, Lichen on the one surface engine) landed on the lit colour */
  const weatherCol = (col, S) => (S.layer ? S.layer.apply(col) : col);
  /* the surface-layer re-key: when Scales, Weathering or Lichen first rises above 0 (or all return to 0) the material's nodes are built again and it recompiles once; dropped on dispose */
  const rekeyOn = (mat, setup) => rekeyOnK(KB, mat, setup);   /* the one registration (the botany kit's bark uses it too) */
  /* a tree's bark number is its kind + BARK_SLICES x its own row at real sizes (bark.js GROVE_REAL; 0: the kind's) */
  const kindOf = (code) => { const row = floor(code.add(0.5).div(BARK_SLICES)).toVar(), kind = code.sub(row.mul(BARK_SLICES)).toVar(); return { kind, real: mix(kind, row.add(BARK_SLICES), step(0.5, row)) }; };
  const kleinAt = (kind, nObj, girth = null, o = {}) => {
    const t = TILE_U.element(TSL.int(cl(kind, 0, BARK_SLICES - 1))), p = o.pom ? o.pom.xyz : positionGeometry, n = normalize(nObj ?? attribute('normal', 'vec3'));
    /* and tints, is multiplied by that 0. So with New bark they are not in the shader at all; the crack networks stay while a surface layer is up, whose cavity reads them (nets) */
    const klein = !KB.ownHas, nets = klein || KB.layersHas, no = float(0);
    const f = klein ? KN.triSample(p.div(t), n, kind, true) : { ratio: vec3(1), height: no, has: no }, mc = klein ? KN.triSample(p.div(t.mul(3.7)).add(vec3(0.37, 0.11, 0.73)), n, kind) : f, far = smoothstep(5, 30, TSL.positionView.z.negate());
    const lr = !klein ? float(1) : dot(f.ratio, LUM).mul(TSL.pow(max(dot(mc.ratio, LUM), 0.05), far.mul(0.75).add(0.35)));
    const tpp = TSL.length(fwidth(TSL.positionView)).div(t).mul(512);   /* the relief fades by footprint, not a fixed distance */
    /*
 * covers more than a fifth of its size (no aliasing far). Crevices: ridged noise, 3 cm across and 12 cm along, domain-warped into streaks up the trunk; cracks: the cellular edges between 6 to 11 cm
 * plates; grain: two octaves at 0.7 and 1.4 cm with shallow pits. Each deepens the height (the relief) and darkens the crevices; the cracks roughen. Crevices, Cracks, Grain: the Env Bark row
 */
    const mpp = TSL.length(fwidth(TSL.positionView)).toVar(), fd = (L) => float(1).sub(smoothstep(0.2, 0.6, mpp.div(L)));
    /*
 * the crevices are organic now (near-isotropic ridged noise, a two-scale domain warp of 6 and 2 cm, no axis-aligned streaks);
 * two DEEP crack networks (cells 15 to 30 cm and 40 to 80 cm, wider and deeper than the fine ones); colour splats at centimetres: green moss and lichen, brown tint variation. All in the tree's own
 * rest space (positionGeometry: the pattern sticks to the tree when it or the camera moves)
 */
    const nz3 = noise3, [w1, w2] = warps(p);
    const wp = (w2 ? p.add(w1).add(w2) : p.add(w1)).toVar();
    const cv = !nets ? no : smoothstep(0.74, 1, float(1).sub(abs(nz3(wp.mul(vec3(26, 20, 26)))))).mul(fd(0.03)).mul(KB.crevice).toVar();
    const wc = !nets ? null : TSL.mx_worley_noise_vec2(wp.mul(vec3(16, 12, 16)).add(3.3)).toVar('barkWc'), ck = !nets ? no : float(1).sub(smoothstep(0, 0.08, wc.y.sub(wc.x))).mul(fd(0.06)).mul(KB.crack).toVar();
    const wd1 = !nets ? null : TSL.mx_worley_noise_vec2(wp.mul(vec3(4.5, 3.5, 4.5)).add(1.7)).toVar('barkWd1'), wd2 = !nets ? null : TSL.mx_worley_noise_vec2(wp.mul(vec3(1.7, 1.3, 1.7)).add(8.1)).toVar('barkWd2');   /* every Worley held in a var: read as.y -.x it was emitted twice (each a 27-cell loop nest), twice the work and the driver's compile */
    const dk = !nets ? no : float(1).sub(smoothstep(0, 0.1, wd1.y.sub(wd1.x))).mul(0.8).add(float(1).sub(smoothstep(0, 0.07, wd2.y.sub(wd2.x)))).min(1).mul(fd(0.2)).mul(KB.deep).toVar();
    /* LARGE cracks, cells about 19 cm, between the fine (6 cm) and the deep networks */
    const wl = !nets ? null : TSL.mx_worley_noise_vec2(wp.mul(vec3(5.3, 4, 5.3)).add(6.6)).toVar('barkWl'), lk = !nets ? no : float(1).sub(smoothstep(0, 0.09, wl.y.sub(wl.x))).mul(fd(0.12)).mul(KB.large).toVar();
    const gr = nz3(wp.mul(vec3(140, 100, 140))).mul(0.6).add(nz3(wp.mul(vec3(70, 50, 70)).add(11.7)).mul(0.4)), pit = smoothstep(0.5, 0.75, nz3(p.mul(90).add(17.3)));
    const gw = fd(0.007).mul(KB.grain), on = KB.on.toVar();
    const hd = !klein ? no : gr.mul(0.12).sub(pit.mul(0.25)).mul(gw).sub(cv.mul(0.7)).sub(ck.mul(0.5)).sub(lk.mul(0.9)).sub(dk.mul(1.4)).mul(on);
    const dark = !klein ? float(1) : mix(float(1), float(1).sub(cv.mul(0.45)).sub(ck.mul(0.35)).sub(lk.mul(0.4)).sub(dk.mul(0.5)).add(gr.mul(gw).mul(0.06)).sub(pit.mul(gw).mul(0.08)).max(0.15), on);
    /*
 * moss GROWS WHERE IT WOULD, in the crevices and cracks, on the tree's north (-z, its own side, so it turns with the tree) and low on the trunk,
 * in soft-edged patches of 25, 8 and 2.5 cm; lichen as pale grey-green spots where the moss is not
 */
    const place = cl(cv.add(ck).add(lk).add(dk).min(1).mul(0.9).add(smoothstep(0.1, 0.8, n.z.negate()).mul(0.5)).add(float(1).sub(smoothstep(0.5, 3.5, p.y)).mul(0.6)).sub(0.3), 0, 1);
    const patch = nz3(wp.mul(4).add(4.4)).mul(0.6).add(nz3(wp.mul(13).add(1.3)).mul(0.3)).add(nz3(wp.mul(40).add(8.8)).mul(0.15));
    const ms = smoothstep(0.05, 0.55, patch.add(place.mul(0.5)).sub(0.25)).mul(place).mul(fd(0.02)).mul(KB.mossy).min(1).toVar();
    const lic = smoothstep(0.62, 0.8, nz3(wp.mul(22).add(7.7))).mul(float(1).sub(ms)).mul(fd(0.015)).mul(KB.mossy).mul(0.5).min(1);
    const tv = nz3(wp.mul(7).add(2.2)).mul(0.6).add(nz3(wp.mul(28).add(5.5)).mul(0.4)).mul(KB.tintVar).mul(fd(0.02));
    const tint = !klein ? vec3(1) : mix(vec3(1), mix(mix(vec3(1).add(vec3(0.1, 0.02, -0.06).mul(tv)), vec3(0.55, 0.82, 0.32), ms), vec3(1.1, 1.14, 1.04), lic), on);
    /*
 * THE FINE LAYERS on the one surface engine (shading/breakup.js surfaceDetail,
 * detail-layers.js): the Scales, Weathering and Lichen sliders are the amounts of the SamG bark stack's scales, weather and crust layers, each 0 = off. They read
 * the tree's own warped metres and the bark's cavity (the crevices, cracks and deep networks above, where dirt gathers); each fades by its footprint inside the engine, so far bark pays one loop of
 * skipped slots. Out: a colour map (col x A + B, landed on the lit colour by weatherCol), the relief (lips up, faults down, the crust's rim) and the roughness
 */
    const cavity = !nets ? no : cl(cv.mul(0.7).add(ck.mul(0.5)).add(lk.mul(0.9)).add(dk.mul(1.4)), 0, 1).toVar();
    const layer = KB.layersHas ? detailLayers(TSL, THREE, null, { L: KB.layers, p: wp, size: float(1), axis: vec3(0, 1, 0), cavity }) : null;   /* R6: compiled only while a slider is up; the first one re-keys the bark shaders once (rekeyOn) */
    const near = float(1).sub(smoothstep(4, 16, tpp)).mul(mix(float(1), cl(pixelAt(TSL, positionWorld).div(t).mul(512 * 1.6), 0.08, 1), closeSwitchU(TSL).mul(KB.fine.min(1)))),   /* closer than the picture's texels its relief eases off and the close detail takes over, as far as that is up */ h0 = !klein ? no : f.height.mul(max(KB.detail, 0)).mul(on.mul(f.has)).mul(near).add(hd), h = layer ? h0.add(layer.height) : h0;
    /*
 * BARK DEPTH. Found: the relief above is 2.5 cm a unit of a height that spans about 1 unit from
 * Now: the kind's own relief
 * (RELIEF_U: oak furrows between rounded ridges, pine plates split by thin cracks, birch peeling bands) in metres, deeper on thick wood (girth: the branch's round repeats |buv.z|, 1 on a twig, 10+ on
 * a trunk), faded by footprint; the furrows darken (cavity) in the colour and the sky's occlusion. Depth 0 adds nothing
 */
    const ki = TSL.int(cl(kind, 0, BARK_SLICES - 1)), RL = RELIEF_U.element(ki), dpt = max(KB.depth, 0).toVar();
    const wr = TSL.mx_worley_noise_vec2(wp.mul(vec3(RL.x, RL.y, RL.x)).add(4.9)).toVar('barkWr'), ridge = smoothstep(0, RL.z, wr.y.sub(wr.x).mul(0.5));
    const bn = nz3(vec3(wp.x.mul(2.5), wp.y.mul(26), wp.z.mul(2.5)).add(2.7)), band = smoothstep(0.05, 0.3, bn).mul(float(1).sub(smoothstep(0.3, 0.55, bn).mul(0.35)));
    const hs = mix(ridge, ridge.mul(0.35).add(band.mul(0.65)), RL.w), gk = girth ? smoothstep(1, 6, abs(girth)).mul(0.85).add(0.15) : float(1);
    const rk = fd(float(1).div(RL.x)).mul(gk).mul(o.carve ? max(dpt, o.carve) : dpt).toVar(), hm = hs.sub(1).mul(RELIEF_M.element(ki)).mul(rk), cav = float(1).sub(float(1).sub(hs).mul(TSL.min(rk, 1.5)).mul(0.42));
    /*
 * YOUNG SKIN. Thin wood (o.young: 1 on twigs, from the tube's round repeats) keeps a tenth of the
 * relief and little of the crevice darkening: fissures fade out on young branches. 0 (the Young skin slider at 0, or a trunk) changes nothing
 */
    const yk = o.young ?? null, keep = yk ? float(1).sub(yk.mul(0.9)) : null;
    const darkF = dark.mul(cav);
    /* juvenile skin (the Juvenile slider raises young skin on the whole tree, youngOf): lenticels, short dashes round the stem, on the young skin only */
    const lent = yk ? smoothstep(0.55, 0.75, nz3(wp.mul(vec3(26, 170, 26)).add(9.1))).mul(yk).mul(fd(0.004)).mul(0.4) : float(0);
    /* thin limbs keep the bark they had: a plate as wide as the limb is no plate */
    if (!KB.ownHas) return { real: null, lr, h: keep ? h.mul(keep) : h, hm: keep ? hm.mul(keep) : hm, hs, kd: dpt, has: f.has, dark: (keep ? mix(darkF, float(1), yk.mul(0.8)) : darkF).mul(float(1).sub(lent)), cav: keep ? mix(cav, float(1), yk.mul(0.8)) : cav, tint, rough: ck.mul(0.12).add(lk.mul(0.1)).add(dk.mul(0.1)).mul(on), young: yk ?? float(0), layer, wRough: layer?.rough ?? null, close: mix(float(1), float(0.3), RL.w) };   /* compiled only while Real plates is up */
    const own = KB.own.mul(girth ? smoothstep(1.2, 2.2, abs(girth)) : float(1)), RB = barkReal(TSL, THREE, { p, T: vec3(0, 1, 0), foot: p.y, gate: own, only: 'plates', great: true, face: dot(normalize(TSL.normalViewGeometry), TSL.positionViewDirection), old: girth ? smoothstep(28, 50, abs(girth)) : float(1), row: (i) => REAL_U.element(TSL.int((o.real ?? kind).add(0.5)).mul(4).add(i - 5)), a: vec3(0.3), b: vec3(0.045, 0.035, 0.028), px: pixelAt(TSL, positionWorld) }), rOn = RB.on.mul(own).toVar('bOwn');
    /* close: how much of the close detail this bark takes (a banded birch or cherry little) */
    const real = { on: rOn, ao: RB.ao, crack: RB.crack }, dry = float(1).sub(rOn), hmr = keep ? hm.mul(keep) : hm, h1 = (keep ? h.mul(keep) : h).mul(dry);
    return { real, lr, h: h1, hm: mix(hmr, RB.h, rOn), hs, kd: dpt, has: f.has, dark: (keep ? mix(darkF, float(1), yk.mul(0.8)) : darkF).mul(float(1).sub(lent)), cav: mix(keep ? mix(cav, float(1), yk.mul(0.8)) : cav, float(1), rOn), tint: mix(tint, RB.col.div(0.3), rOn), rough: no, young: yk ?? float(0), layer, wRough: layer?.rough ?? null, close: mix(mix(float(1), float(0.3), RL.w), float(0.25), rOn) };
  };
  /*
 * CARVED DEPTH, a parallax march with self-shadow, NEAR ONLY. The kind's relief (RELIEF_U: the Worley
 * furrows Bark depth draws, in the tree's own metres, warped as kleinAt warps them) is marched along the eye ray below the surface (10 steps, the last two interpolated), then toward the sun (4
 * steps at squared distances) for the furrow walls' own shadow. The march runs only where a relief cell spans more than about 16 pixels, on wood older than young skin, facing the eye: a real
 * branch, nothing beyond it. Our bark has no tangent frame (solid noise, no uv), so the eye and sun rays are taken into the tree's own space by the screen derivatives of the view and rest positions
 * (the instance's turn and scale, whichever instancing drew it). Returns (the hit point in the tree's space, the sun's share) and the carve (the relief's strength there, for kleinAt)
 */
  const POM_STEPS = 10, POM_SHADOW = 4;
  const barkPom = Fn(([kindP, nObjP, girthP, ykP, sunWorld]) => {
    const p0 = positionGeometry.toVar('pomP0'), pv = TSL.positionView.toVar('pomPv'), nv = normalize(TSL.normalViewGeometry).toVar('pomNv');
    const a = TSL.dFdx(pv).toVar('pomA'), b = TSL.dFdy(pv).toVar('pomB'), ao = TSL.dFdx(p0).toVar('pomAo'), bo = TSL.dFdy(p0).toVar('pomBo'), mpp = length(fwidth(pv)).toVar('pomMpp');
    const cbn = cross(b, nv).toVar('pomCbn'), cna = cross(nv, a).toVar('pomCna'), det = dot(a, cbn).toVar('pomDet'), sc = length(ao).div(max(length(a), 1e-9)).toVar('pomSc');
    const ki = TSL.int(cl(kindP, 0, BARK_SLICES - 1)), RL = RELIEF_U.element(ki).toVar('pomRl'), RM = RELIEF_M.element(ki).toVar('pomRm');
    const vr = normalize(pv).toVar('pomVr'), cosv = dot(vr, nv).negate().toVar('pomCos');
    const gk = smoothstep(1, 6, abs(girthP)).mul(0.85).add(0.15);
    const detail = float(1).sub(ykP).mul(float(1).sub(smoothstep(1 / 48, 1 / 16, mpp.mul(RL.x)))).mul(max(KB.parallax, 0)).mul(step(mpp.mul(mpp).mul(1e-3), abs(det))).mul(smoothstep(0.08, 0.38, cosv)).toVar('pomDl');
    const out = vec4(p0, 1).toVar('pomOut');
    TSL.If(detail.greaterThan(0.001), () => {
      const toObj = (v) => ao.mul(dot(v, cbn)).add(bo.mul(dot(v, cna))).div(det).add(nObjP.mul(sc).mul(dot(v, cross(a, b)).div(det)));
      const depth = RM.mul(gk).mul(detail).toVar('pomDp');
      const slope = toObj(vr.add(nv.mul(cosv)).div(max(cosv, 0.32))).mul(depth).toVar('pomSl');
      const [o1, o2] = warps(p0), woff = (o2 ? o1.add(o2) : o1).toVar('pomWa');
      const H = (q) => { const wr = TSL.mx_worley_noise_vec2(q.add(woff).mul(vec3(RL.x, RL.y, RL.x)).add(4.9)).toVar(); return smoothstep(0, RL.z, wr.y.sub(wr.x).mul(0.5)); };
      const prev = float(1).sub(H(p0)).toVar('pomPv0'), hit = float(1).toVar('pomHit');
      TSL.Loop({ start: int(1), end: int(POM_STEPS + 1), type: 'int', condition: '<' }, ({ i }) => {
        const layer = float(i).div(POM_STEPS), gap = float(1).sub(layer).sub(H(p0.add(slope.mul(layer)))).toVar('pomGap');
        TSL.If(gap.lessThanEqual(0), () => { hit.assign(layer.add(gap.div(max(prev.sub(gap), 1e-4)).div(POM_STEPS))); TSL.Break(); });
        prev.assign(gap);
      });
      const ph = p0.add(slope.mul(hit)).toVar('pomHitP'), L = normalize(cameraViewMatrix.mul(vec4(sunWorld, 0)).xyz), lz = dot(L, nv).toVar('pomLz'), shadow = float(1).toVar('pomSh');
      TSL.If(lz.greaterThan(0.02), () => {
        const lt = toObj(L.sub(nv.mul(lz))).mul(depth).toVar('pomLt'), blocked = float(0).toVar('pomBk');
        TSL.Loop({ start: int(1), end: int(POM_SHADOW + 1), type: 'int', condition: '<' }, ({ i }) => {
          const d = float(i).mul(float(i)).mul(0.052);
          blocked.assign(max(blocked, H(ph.add(lt.mul(d))).sub(float(1).sub(hit)).sub(lz.mul(d)).sub(0.045).div(d.add(0.08))));
        });
        shadow.assign(float(1).sub(detail.min(1).mul(0.78).mul(smoothstep(0, 0.48, blocked))));
      });
      out.assign(vec4(ph, shadow));
    });
    return vec4(out.xyz, TSL.floor(detail.min(2).mul(500)).add(out.w.mul(0.499)));   /* w: the carve in 1/500 steps, plus the sun's share x 0.499 */
  });
  /** the march's result as kleinAt's options: the point, the carve (Carved depth near, 0 beyond), the sun's share (1 unshadowed) */
  const pomOf = (kind, nObj, girth, yk, sunWorld, real = null) => {
    /* a trunk that wears real plates is not marched: the march carves the old furrows, bent the plates and left the shadows of furrows that are not there; ten steps of Worley saved */
    const still = KB.ownHas ? max(yk, KB.own.mul(smoothstep(1.2, 2.2, abs(girth))).mul(step(0.001, REAL_U.element(TSL.int((real ?? kind).add(0.5)).mul(4)).x))) : yk;
    const r = barkPom(kind, nObj, girth, still, sunWorld).toVar('bPom'), sh = fract(r.w).div(0.499);
    /* the furrow walls' shadow darkens only what the sun lights (a face turned from the sun keeps its colour): ProcThreeTree darkens the key light itself */
    const sunFace = smoothstep(0, 0.3, dot(normalize(TSL.normalViewGeometry), normalize(cameraViewMatrix.mul(vec4(sunWorld, 0)).xyz)));
    return { pom: r, shadow: mix(float(1), sh, sunFace), carve: TSL.floor(r.w).div(500) }; };
  const kleinShade = (S, shade) => { if (!KLEIN_NODES) return shade; const s = mix(mix(shade, max(mix(float(1), S.lr, max(KB.detail, 0)), 0.04).mul(0.9), KB.on.mul(S.has)).mul(S.dark), S.hs.mul(1.6).add(0.05), cl(KB.rdebug, 0, 1)); return S.real ? mix(s, S.real.ao, S.real.on) : s; };
  /*
 * MOSS ON REAL PLATES, only where they are drawn: dark olive to grey green, on the tree's own north side and low down, thickest in the furrows,
 * its edge broken by the relief. amt: how much moss the tree has, hr: 0 at the foot, 1 at the top. The old moss gives way by dryMoss
 */
  const dryMoss = (S, moss) => (S.real ? moss.mul(float(1).sub(S.real.on)) : moss);
  const realMoss = (S, L, amt, mc, nL, hr, mn) => { if (!S.real) return L; const lum = dot(mc, vec3(0.2126, 0.7152, 0.0722)), dull = mix(vec3(0.86, 1.0, 0.56).mul(lum), mc, 0.2).mul(0.36), side = nL.z.negate().mul(0.5).add(0.5);
    const grow = side.mul(0.75).add(float(1).sub(hr).mul(0.2)).add(S.real.crack.mul(0.3)).add(mn.mul(0.35)).add(S.hm.mul(25)), w = smoothstep(0.62, 0.95, grow).mul(mix(float(0.55), float(1), S.real.crack)).mul(cl(amt.mul(1.6), 0, 0.9)).mul(S.real.on);
    return mix(L, dull.mul(S.real.ao.mul(0.6).add(0.4)), w); };
  const kleinRelief = (S, base) => { const sp = TSL.positionView, h = S.h.mul(0.025).mul(S.kd.mul(1.5).add(1)).add(S.hm), dpx = TSL.dFdx(sp), dpy = TSL.dFdy(sp), nv = normalize(base ?? TSL.normalView), r1 = TSL.cross(dpy, nv), r2 = TSL.cross(nv, dpx), det = dot(dpx, r1);
    const pert = r1.mul(TSL.dFdx(h)).add(r2.mul(TSL.dFdy(h))).mul(det.sign()).div(max(det.abs(), 1e-6)); return normalize(nv.sub(pert.mul(TSL.min(float(1), float(0.85).div(max(TSL.length(pert), 1e-6)))))); };

  /*
 * THE JUNCTION BLEND. Near a join (bjn.w > 0, buildBark joinPush) the limb's own bark shade is
 * blended with the PARENT's at the parent's coordinates, height-biased so the parent's pattern reaches the limb through its crevices first; KB.join is the Junction blend slider (0: as before). One
 * extra trBark only where the weight is above 0: a real branch, so the rest of the tree pays nothing
 */
  const barkJoin = Fn(([buvJ, bjnJ, jw, furrow, plates]) => {
    const own = barkFn({ uv: buvJ, furrow, plates }).toVar('barkOwn');
    TSL.If(jw.greaterThan(0.001), () => {
      const par = barkFn({ uv: bjnJ.xyz, furrow, plates }), hh = cl(own.sub(0.36).div(0.72), 0, 1);
      own.assign(mix(own, par, smoothstep(0, 1, cl(jw.add(hh.sub(0.5).mul(jw).mul(float(1).sub(jw)).mul(2.5)), 0, 1))));
    });
    return own;
  });
  /** young skin's weight from the tube's round repeats |buv.z| (1 on twigs and thin limbs, 0 from about 2.5 repeats), times the Young skin slider */
  const youngOf = (girth) => max(float(1).sub(smoothstep(1, 2.5, abs(girth))).mul(KB.young), KB.juvenile.max(0).min(1));   /* the Juvenile slider: young skin on the whole tree */
  /** the shade softened on young skin: its contrast down to a third round a light mean */
  const youngShade = (shade, yk) => mix(shade, mix(float(0.92), shade, 0.35), yk);

  const rotY = (v, a) => { const c = cos(a), s = sin(a); return vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s))); };
  const h2 = (x, y) => hashFn({ p: ivec2(int(floor(x)), int(floor(y))) });
  const aaStep = sd => cl(sd.div(max(fwidth(sd), 0.0001)).add(0.5), 0, 1); /* antialiased "inside" for a signed distance */
  const ign = () => fract(float(52.9829189).mul(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715)))));
  const octEnc = n => {
    const a = n.div(abs(n.x).add(abs(n.y)).add(abs(n.z)));
    const folded = vec2(float(1).sub(abs(a.z)).mul(sgn(a.x)), float(1).sub(abs(a.x)).mul(sgn(a.z)));
    return mix(vec2(a.x, a.z), folded, step(a.y, 0)).mul(0.5).add(0.5);
  };
  const octDec = e => {
    const f = e.mul(2).sub(1), y = float(1).sub(abs(f.x)).sub(abs(f.y)), t = max(y.negate(), 0);
    return normalize(vec3(f.x.sub(sgn(f.x).mul(t)), y, f.y.sub(sgn(f.y).mul(t))));
  };

  // svc: the shared LOD service's nodes (lod-service.js `lod.nodes`), or null for our own instancing. Under the service
  // it owns the instance transform (it wraps positionNode, so ours returns plant-local space), the crossfade dither (it
  // ANDs its mask with ours, so keep() is off) and the rotation, as a quaternion: q in the vertex stage, qV in fragments
  function build(PU, U, atlasTex, svc = null) {
    const inst = svc ? null : attribute('iPos', 'vec4'), inst2 = svc ? null : attribute('pscale', 'vec4');
    const yaw = svc ? null : inst.w, scl = svc ? svc.scale : inst2.x, iPos = svc ? svc.position : inst.xyz;
    const phase = svc ? float(svc.iid.mul(uint(2654435761)).shiftRight(8)).div(16777216).mul(6.283) : inst2.w;
    const IHv = fract(phase.mul(0.15915494)); let IH = float(0);   /* each tree's own 0..1 (its wind phase is a random angle): which of the forest's colour sets it takes; packed into a varying each part already has (a leaf pipeline on the LOD service is at the 16-varying limit) */
    const qrot = (q, v) => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2)), qinv = q => vec4(q.xyz.negate(), q.w);
    const toPlant = v => svc ? qrot(qinv(svc.q), v) : rotY(v, yaw.negate());            /* world â†’ plant, vertex stage */
    const keep = () => { const n = ign(); return n.greaterThanEqual(inst2.y).and(n.lessThan(inst2.z)); };
    const mask = () => svc ? null : keep();
    // the shadow pass takes maskShadowNode instead of maskNode, so under the service it carries the service's dither itself
    const maskShadow = (a = null) => svc ? (a ? svc.keep.and(a) : null) : (a ? keep().and(a) : keep());
    const toWorldDir = v => normalize(modelWorldMatrix.mul(vec4(svc ? qrot(svc.qV, v) : rotY(v, yaw), 0)).xyz);
    const sunLocal = () => normalize(toPlant(U.sunModel));
    const sunLocalF = () => svc ? normalize(qrot(qinv(svc.qV), U.sunModel)) : sunLocal();  /* for fragment code (impostor) */

    const sunVis = Fn(([p, sl]) => {
      const uvw = p.sub(PU.gridOrigin).div(PU.gridSize).toVar();
      const stepW = PU.marchLen.div(6);
      const du = sl.mul(stepW).div(PU.gridSize).toVar();
      const tau = float(0).toVar();
      Loop(6, ({ i }) => { tau.addAssign(PU.dens.sample(uvw.add(du.mul(float(i).add(0.75)))).level(0).r); });
      return exp(tau.mul(PU.densMax).mul(stepW).mul(U.selfShadow).negate());
    });
    const skyVis = p => PU.dens.sample(p.sub(PU.gridOrigin).div(PU.gridSize)).level(0).g;

    // the wind, in tree space: a damped trunk bend riding on gust waves that roll through the group,
    // slow limb swing, quicker but small twig sway, and a leaf tremble that damping almost stills
    /*
 * THE ONE WIND (sdk/src/fields/wind.js). The trunk and limbs move as one rigid whole, the field's L1 lean about the foot
 * from the same formula and clock the coral and the solid bark on meshlets use (bark on meshlets: instance matrices, createSwayRig in registerProto); only the leaves and blades keep their own tremble,
 * timed by the field's clock. The grove's own trunk bend, limb swing and twig sway (below) run only with ?onewind=0.
 */
    const ONE = ONE_WIND ? sceneWind().nodes(THREE, TSL) : null;
    const windOne = (p, leaf) => {
      const still = svc ? svc.isBake.or(U.bakeMode.greaterThan(0.5)) : U.bakeMode.greaterThan(0.5);
      let off = ONE.cardWind({ local: p, position: iPos, qInv: toPlant, sectors: false, flutter: false, still }).sub(p);
      if (leaf) {
        const big = leaf.big ? 1 : 0, damp = U.damping, ws = ONE.U.k.mul(0.35).mul(U.windResponse).mul(float(1).sub(float(still))), t = ONE.U.t;
        const a3 = U.flutter.mul(ws).mul(big ? 0.09 : 0.12).mul(damp.mul(big ? -0.4 : -0.75).add(1)).mul(leaf.v), f3 = big ? mix(float(3.4), float(1.7), damp) : mix(float(13), float(6.5), damp);
        off = off.add(leaf.n.mul(a3.mul(sin(t.mul(f3).add(leaf.rnd.mul(40)).add(phase)))));
      }
      return off;
    };
    const windOffset = (p, w4, leaf) => {
      if (ONE) return windOne(p, leaf);
      const H = PU.H, ws = U.wind.mul(U.windResponse), t = U.time, damp = U.damping;
      const dirL = toPlant(U.windModel), perp = vec3(dirL.z.negate(), 0, dirL.x), up = vec3(0, 1, 0);
      const tg = t.sub(dot(iPos.xz, U.windModel.xz).div(U.gustSpeed));
      const gw = sin(tg.mul(0.69)).mul(0.45).add(sin(tg.mul(0.29).add(1.7)).mul(0.35)).add(sin(tg.mul(1.43).add(0.6)).mul(0.2)).mul(0.5).add(0.5);
      const G = mix(float(1), gw, U.gustiness), ph = phase;
      const h = max(p.y, 0).div(H), f = h.mul(h);
      const bend = U.trunkSway.mul(ws).mul(H).mul(ws.mul(0.028).mul(G.mul(0.6).add(0.4)).add(sin(t.mul(0.9).add(ph)).mul(0.0045)));
      const side = U.trunkSway.mul(ws).mul(H).mul(0.003).mul(sin(t.mul(0.63).add(ph.mul(1.7))));
      let off = dirL.mul(bend.mul(f)).add(perp.mul(side.mul(f)));
      const q1 = max(w4.x.div(H.mul(0.35)), 0.0001);
      const a1 = U.branchSway.mul(ws).mul(G.mul(0.65).add(0.35)).mul(H).mul(0.014).mul(pow(q1, 1.4));
      const f1 = mix(float(3.0), float(1.7), damp);
      const s1 = sin(t.mul(f1).add(w4.z)), s1b = sin(t.mul(f1.mul(1.31)).add(w4.z.mul(2.3)));
      off = off.add(dirL.mul(s1.mul(0.5).add(0.5)).add(up.mul(s1b.mul(0.35))).add(perp.mul(s1b.mul(0.25))).mul(a1));
      const q2 = max(w4.y.div(1.2), 0.0001);
      const a2 = U.branchSway.mul(ws).mul(G.mul(0.7).add(0.3)).mul(0.06).mul(pow(q2, 1.2)).mul(damp.mul(-0.6).add(1));
      const f2 = mix(float(6.0), float(3.2), damp);
      const s2 = sin(t.mul(f2).add(w4.w)), c2 = sin(t.mul(f2.mul(0.83)).add(w4.w.mul(1.7)));
      off = off.add(perp.mul(s2).add(up.mul(c2.mul(0.6))).add(dirL.mul(c2.mul(0.3))).mul(a2));
      if (leaf) {
        const big = leaf.big ? 1 : 0;
        const a3 = U.flutter.mul(ws).mul(G.mul(0.7).add(0.3)).mul(big ? 0.09 : 0.12).mul(damp.mul(big ? -0.4 : -0.75).add(1)).mul(leaf.v);
        const f3 = big ? mix(float(3.4), float(1.7), damp) : mix(float(13), float(6.5), damp);
        off = off.add(leaf.n.mul(a3.mul(sin(t.mul(f3).add(leaf.rnd.mul(40)).add(w4.w)))));
      }
      return off;
    };
    const place = pl => (svc ? pl : inst.xyz.add(rotY(pl.mul(scl), yaw))).add(PU.drive);   /* drive: 0, the per-object update that points the shared textures at this mesh's variant */

    // palette â†’ (shadow colour, lit colour) for a surface described by (shade, hue, kind): kind 0 bark, 0.5 leaf underside, 1 leaf
    const colours = (shade, hue, kind, yN, dead, ex = {}) => {
      const k = (hue.sub(0.5)).mul(2).mul(U.leafTint);
      const tint = vec3(1).add(vec3(0.12, 0.05, -0.3).mul(max(k, 0))).add(vec3(-0.1, -0.02, 0.06).mul(max(k.negate(), 0)));
      const sh = shade.mul(1.12);
      /* the tree's own set (forest colours): main below leafCum.x, accent below leafCum.y, tip above, by its instance hash */
      const k1 = step(U.leafCum.x, IH), k2 = step(U.leafCum.y, IH);
      const leafS = mix(mix(U.leaf, U.leafB, k1), U.leafC, k2).mul(PU.leafTint).mul(tint).mul(sh), leafL = mix(mix(U.leafLit, U.leafLitB, k1), U.leafLitC, k2).mul(PU.leafTint).mul(tint).mul(sh);
      const under = smoothstep(0.3, 0.6, kind).mul(float(1).sub(smoothstep(0.6, 0.9, kind)));
      const underL = U.leafUnder.mul(PU.leafTint).mul(sh);
      const lS = mix(leafS, underL.mul(U.shadowRatio), under.mul(0.7)), lL = mix(leafL, underL, under.mul(0.7));
      const barkC = mix(U.bark, U.barkUpper, smoothstep(PU.upper, PU.upper.add(0.12), yN)).mul(PU.barkTint);
      const bc = mix(float(1), shade, U.barkContrast).mul(barkC);
      let deadB = mix(bc, vec3(dot(bc, vec3(0.33))).mul(1.25), dead);
      deadB = mix(deadB, U.leafLit.mul(0.75).mul(shade.mul(0.4).add(0.7)), PU.green);
      if (ex.moss) deadB = mix(deadB, U.mossCol.mul(shade.mul(0.3).add(0.8)), ex.moss);
      const isLeaf = smoothstep(0.2, 0.35, kind);
      let S = mix(deadB.mul(U.shadowRatio), lS, isLeaf), L = mix(deadB, lL, isLeaf);
      if (ex.dry) { S = mix(S, U.dry.mul(U.shadowRatio).mul(sh), ex.dry); L = mix(L, U.dry.mul(sh), ex.dry); }
      if (ex.flower) { S = mix(S, U.flower.mul(U.shadowRatio.mul(1.4)), ex.flower); L = mix(L, U.flower, ex.flower); }
      /* A CROWN IN BLOOM. A share of the leaf sprays (U.bloom, by each spray's own number) takes the flower colour: the tulip tree's orange, the copaia's purple; 0 for every other tree */
      const blm = step(fract(hue.mul(37.13)), U.bloom).mul(isLeaf);
      S = mix(S, U.flower.mul(U.shadowRatio.mul(1.4)).mul(sh), blm); L = mix(L, U.flower.mul(sh), blm);
      return { S, L, leafness: isLeaf };
    };
    // the stand: other plants' canopy, from a 2D cover map (R cover, G canopy middle height / 80 m). Sunlight is looked up
    // where the sun ray from this point crosses the canopy, so understorey gets moving pools and flecks of light
    const stand = () => {
      const pW = positionWorld, uvOf = xz => xz.sub(U.standBox.xy).div(U.standBox.zw);
      const here = texture(U.standTex.value, uvOf(pW.xz)).level(0), hm = here.g.mul(80);
      const below = smoothstep(hm.add(3), hm.sub(5), pW.y).mul(U.standOn);
      const q = pW.xz.add(U.sunDir.xz.div(max(U.sunDir.y, 0.2)).mul(max(hm.sub(pW.y), 0)));
      const c = texture(U.standTex.value, uvOf(q)).level(0).r;
      return { sun: float(1).sub(c.mul(below).mul(U.standDensity)), sky: float(1).sub(here.r.mul(below).mul(0.7)) };
    };
    const light = (c, nW, vis0, sky0, gloss = null) => {
      const st = stand(), vis = vis0.mul(st.sun), sky = sky0.mul(st.sky);
      const ndl = dot(nW, U.sunDir), w = U.softness;
      const dif = cl(ndl.add(w).div(w.add(1)), 0, 1);
      const ao = mix(float(1), sky, U.ambient);
      const V = normalize(positionWorld.sub(cameraPosition));
      const lth = leafThrough(nW, U.sunDir, vis, sky, U.translucency, U.transmission).mul(c.leafness);
      // leaves pass sunlight to their shaded side from any view, not only along the sun's narrow lobe (back): with the sun behind the crown, its edge (the crown's own normal across the view) glows with the light through the outermost leaves
      const rimL = pow(float(1).sub(abs(dot(nW, V))), 3).mul(smoothstep(0, 0.6, dot(V, U.sunDir))).mul(U.rim).mul(c.leafness).mul(mix(float(0.5), float(1), vis));
      // the shade takes light from below as well as the sky, as every lit material does (three's hemisphere ground term and the land's bounce): faces turned down see the ground's light, faces turned up the sky's; without sun.ground the sky alone, as before
      const amb = mix(U.skyCol, mix(U.groundCol, U.skyCol, nW.y.mul(0.5).add(0.5)), U.groundOn);
      let out = c.S.mul(ao).mul(amb).add(c.L.sub(c.S).mul(U.sunCol).mul(dif).mul(vis))
        .add(c.L.mul(U.sunCol).mul(lth)).add(c.L.mul(U.sunCol).mul(rimL)).add(c.L.mul(U.glow).mul(sky.mul(0.65).add(0.35)));
      if (gloss) {
        // waxy tropical leaves: a soft sun highlight, and a little sky sheen at grazing angles
        const hv = normalize(U.sunDir.sub(V)), spec = pow(max(dot(nW, hv), 0), 40).mul(vis).mul(step(0, ndl));
        const fres = pow(float(1).sub(abs(dot(nW, V))), 4).mul(ao).mul(0.25);
        out = out.add(U.sunCol.mul(spec.mul(0.45)).add(U.skyCol.mul(c.L.mul(0.5).add(0.25)).mul(fres)).mul(gloss.mul(U.sheen)));
      }
      return out;
    };
    // the lit material's parts: the leaf's colour for the scene's lights, the light it adds from the same sun, its own occlusion and self-shadow
    const useLight = (X, c, nW0, vis0, sky0, gloss, raw) => {
      /*
 * a thin sheet (leaf card, blade, impostor) is shaded on the face the eye sees: the shading normal (card normal blended with the crown's) is
 * turned to the viewer, so a leaf seen from its shaded side reflects no sun and shows the light through it; was the crown normal unturned, so the far side of a crown read sunlit from behind
 */
      const two = X.side === THREE.DoubleSide, nW = two ? normalize(nW0.mul(sgn(dot(nW0, cameraPosition.sub(positionWorld))))).toVar() : nW0;
      const st = stand(), vis = vis0.mul(st.sun).toVar(), sky = sky0.mul(st.sky), ndl = dot(nW, U.sunDir), V = normalize(positionWorld.sub(cameraPosition));
      const lth = leafThrough(nW, U.sunDir, vis, sky, U.translucency, U.transmission).mul(c.leafness);
      const rimL = pow(float(1).sub(abs(dot(nW, V))), 3).mul(smoothstep(0, 0.6, dot(V, U.sunDir))).mul(U.rim).mul(c.leafness).mul(mix(float(0.5), float(1), vis));
      X.albedoNode = c.L.mul(crownTint(sky0, c.leafness, U.crownDepth));   /* deeper in the crown darker and cooler (its own crown's depth: the stand's shade already dims a wood's light) */
      X.emissiveNode = c.L.mul(U.sunCol).mul(lth.mul(warmTint(c.leafness)).add(rimL)).add(c.L.mul(U.glow).mul(sky.mul(0.65).add(0.35)));
      X.aoNode = mix(float(1), sky, U.ambient);
      X.roughnessNode = gloss ? mix(float(0.85), float(0.4), cl(gloss.mul(U.sheen), 0, 1)) : float(0.85); X.metalnessNode = float(0);
      X.normalNode = normalize(cameraViewMatrix.mul(vec4(nW, 0)).xyz); if (two) X.normalNode = X.normalNode.mul(faceDirection);   /* three-compat turns a double-sided normalNode by faceDirection: undone, nW already faces the eye */
      /* the key's shadow map shades leaf by leaf; the density grid's self-shadow on top of it read the crowns twice as dark: it stays on the light through the leaves only */
      X.outputNode = mix(output, vec4(raw.mul(mix(float(1), output.a, step(0.5, U.bakeMode))), output.a), step(0.5, U.bakeMode.add(U.debug)));
    };
    const dbg = (lit, vis, sky, nL, shade, hue, kind) => {
      const d = U.debug, is = k => step(k - 0.5, d).mul(step(d, k + 0.5));
      return lit.mul(is(0)).add(vec3(vis).mul(is(1))).add(vec3(sky).mul(is(2))).add(nL.mul(0.5).add(0.5).mul(is(3))).add(vec3(shade, hue, kind).mul(is(4)));
    };
    const bakeOut = (lit, shade, hue, kind, nL, pL) => {
      const depth = PU.impR.sub(dot(pL.sub(PU.impC), U.bakeDir)).div(PU.impR.mul(2));
      const A = vec3(shade, hue, kind), B = vec3(octEnc(nL), cl(depth, 0, 1));
      return mix(mix(lit, A, step(0.5, U.bakeMode)), B, step(1.5, U.bakeMode));
    };

    // ---- bark
    const bark = new TreeMaterial({ side: THREE.FrontSide });
    const setupBark = (M = bark) => {   /* M, so the off-frame warm builds the same nodes on a twin (shading/layer-warm.js) */   /* a function, so the surface-layer re-key can build the nodes again (rekeyOn) */
      const w4 = attribute('wind', 'vec4'), buv = attribute('buv', 'vec3');
      M.positionNode = place(positionGeometry.add(windOffset(positionGeometry, w4, null)));
      const vVS = varying(vec3(sunVis(positionGeometry, sunLocal()), skyVis(positionGeometry), IHv)), vVis = vVS.x, vSky = vVS.y; IH = vVS.z;
      const nL = normalize(attribute('normal', 'vec3'));
      // palm rings: a dark band at every old leaf scar
      const ring = float(1).sub(PU.rings.mul(0.45).mul(float(1).sub(smoothstep(0, 0.12, fract(buv.y.mul(PU.ringFreq))))));
      const bjn = attribute('bjn', 'vec4'), jw = bjn.w.mul(KB.join).toVar('barkJw'), yk = youngOf(buv.z).toVar('barkYoung');   /* the junction blend and young skin */
      const BK = kindOf(PU.barkKind), gJ = mix(abs(buv.z), bjn.z, jw), PO = pomOf(BK.kind, nL, gJ, yk, U.sunDir, BK.real);
      const KS = kleinAt(BK.kind, nL, gJ, { real: BK.real, young: yk, pom: PO.pom, carve: PO.carve }), shade = kleinShade(KS, youngShade(barkJoin(buv, bjn, jw, PU.furrow, PU.plates), yk)).mul(ring);
      // moss and lichen: patchy, thicker low down and on upward faces
      const mn = noiseFn({ p: vec2(buv.x.mul(1.3), buv.y.mul(0.45)), period: abs(buv.z).mul(1.3) });
      const moss = U.moss.mul(smoothstep(0.45, 0.8, mn.mul(0.7).add(max(nL.y, 0).mul(0.45)).add(float(1).sub(positionGeometry.y.div(PU.H)).mul(0.3))));
      const c = colours(shade, float(0.5), float(0), positionGeometry.y.div(PU.H), step(buv.z, 0), { moss: dryMoss(KS, moss) });
      /* the bark up close in the tree's own metres, on the lit colour and the relief only: the baked cards never read it */
      const CD = closeDetail(TSL, THREE, { U: KB.close.U, axis: vec3(0, 1, 0), stretch: BARK_STRETCH, gain: KS.close }), Lc = CD.colour(KLEIN_NODES ? weatherCol(realMoss(KS, c.L.mul(KS.tint), U.moss, U.mossCol, nL, positionGeometry.y.div(PU.H), mn), KS).mul(PO.shadow) : c.L).toVar('barkClose');
      useLight(M, { ...c, L: Lc }, toWorldDir(nL), vVis, vSky, null, bakeOut(dbg(vec3(0), vVis, vSky, nL, shade, float(0.5), float(0)), shade, float(0.5), float(0), nL, positionGeometry));
      if (KLEIN_NODES) { M.normalNode = kleinRelief(KS, M.normalNode); M.aoNode = M.aoNode.mul(KS.cav); if (KS.wRough) M.roughnessNode = cl(M.roughnessNode.add(KS.wRough), 0.3, 1); }   /* the weathering's roughness (0 with Weather and Lichen at 0) */   /* the furrows hold less sky (Bark depth) */
      if (newLook('bark')) M.normalNode = CD.normalView(M.normalNode, (g) => cameraViewMatrix.mul(modelWorldMatrix.mul(vec4(svc ? qrot(svc.qV, g) : rotY(g, yaw), 0))).xyz); if (newLook('bark')) M.roughnessNode = cl(M.roughnessNode.add(CD.rough), 0.3, 1); if (newLook('bark')) M.emissiveNode = M.emissiveNode.add(viewLight(TSL, THREE, Lc, { U: KB.view.U, h: CD.h, sunK: vVis, skyK: vSky }));
      M.maskNode = mask(); M.premulNode = step(0.5, U.bakeMode);
      M.maskShadowNode = maskShadow();
    };
    setupBark(); { const sb = (M) => { const ih = IH; setupBark(M); IH = ih; }; rekeyOn(bark, sb); }

    // ---- leaves
    const leaves = new TreeMaterial({ side: THREE.DoubleSide, alphaTest: 0.5, alphaToCoverage: true });
    {
      const w4 = attribute('wind', 'vec4'), info = attribute('info', 'vec4'), nC = attribute('normal', 'vec3');
      const tileId = floor(info.w), rnd = fract(info.w);
      const AR = atlasRows(), tile = vec2(tileId.mod(ATLAS_COLS), floor(tileId.div(ATLAS_COLS)));
      leaves.positionNode = place(positionGeometry.add(windOffset(positionGeometry, w4, { v: uv().y.mul(PU.cardSize), n: nC, rnd })));
      const vVS = varying(vec3(sunVis(positionGeometry, sunLocal()), skyVis(positionGeometry), IHv)), vVis = vVS.x, vSky = vVS.y; IH = vVS.z;
      const auv = vec2(tile.x.add(uv().x), tile.y.add(float(1).sub(uv().y))).div(vec2(ATLAS_COLS, AR));
      const tx = texture(atlasTex, auv);
      const lvl = max(log2(max(fwidth(auv.x).mul(512 * ATLAS_COLS), fwidth(auv.y).mul(512 * AR))), 0);
      leaves.colorNode = vec4(0, 0, 0, tx.a.mul(lvl.mul(0.3).add(1)));
      // mips average colour with the transparent black around each leaf: divide by coverage to get the leaf back
      const txc = min(tx.rgb.div(max(tx.a, 0.004)), vec3(1));
      const kind = float(1).sub(txc.b), shade = txc.r.mul(float(0.88).add(rnd.mul(0.24))), hue = mix(txc.g, rnd, 0.5);
      const nF = normalize(nC.mul(faceDirection));
      const nL = normalize(mix(nF, normalize(info.xyz), U.crownSmooth));
      const c = colours(shade, hue, kind, positionGeometry.y.div(PU.H), float(0));
      useLight(leaves, c, toWorldDir(nL), vVis, vSky, PU.gloss, bakeOut(dbg(vec3(0), vVis, vSky, nL, shade, hue, kind), shade, hue, kind, nL, positionGeometry));
      leaves.maskNode = mask(); leaves.premulNode = step(0.5, U.bakeMode);
      leaves.maskShadowNode = maskShadow(tx.a.greaterThan(0.5));
    }

    // ---- blades: big leaves and fronds
    const blades = new TreeMaterial({ side: THREE.DoubleSide, alphaTest: 0.5, alphaToCoverage: true });
    {
      const w4 = attribute('wind', 'vec4'), bi = attribute('binfo', 'vec4'), nB = attribute('normal', 'vec3');
      const type = floor(bi.x), rnd = fract(bi.x), N = bi.y, dmg = bi.z, len = bi.w;
      const u = uv().x, v = uv().y, au = abs(u);
      blades.positionNode = place(positionGeometry.add(windOffset(positionGeometry, w4, { v: v.mul(len), n: nB, rnd, big: true })));
      const vVS = varying(vec3(sunVis(positionGeometry, sunLocal()), skyVis(positionGeometry), IHv)), vVis = vVS.x, vSky = vVS.y; IH = vVS.z;
      const is = k => step(k - 0.5, type).mul(step(type, k + 0.5));
      // pinnate: leaflets leave the rachis angled towards the tip and taper to points; fern pinnae are lobed
      const ph = v.mul(N).sub(au.mul(N).mul(0.09)), f = fract(ph);
      const lw = pow(float(1).sub(au), 0.55).mul(0.6).add(0.06).mul(sin(au.mul(46)).mul(0.12).add(0.9));
      const pin = max(aaStep(lw.sub(f)), step(au, 0.035)).mul(step(0.02, v));
      // fan: the rim splits between the folds
      const seg = fract(u.mul(0.5).add(0.5).mul(N)), fanCut = step(0.62, v).mul(step(seg, v.sub(0.62).mul(0.35).add(0.015)));
      // banana: wind shreds the blade into strips, from the edge almost to the midrib
      const sv = v.mul(N), bCut = step(h2(sv, rnd.mul(97)), dmg).mul(step(fract(sv), 0.06)).mul(step(0.07, au));
      // monstera: oval holes in rows between the veins, slits from the edge
      const mk = v.mul(N), mf = fract(mk), hd = length(vec2(au.sub(0.5).div(0.13), mf.sub(0.5).div(0.26)));
      const mHole = step(hd, 1).mul(step(h2(mk, 13.0), 0.85)).mul(step(0.18, v)).mul(step(v, 0.86));
      const mSlit = step(0.72, au).mul(step(abs(mf.sub(0.12)), 0.035)).mul(step(0.15, v));
      // everyone: small insect holes and a ragged edge, by damage
      const ic = vec2(u.mul(7), v.mul(len).mul(6)), icl = fract(ic).sub(0.5), ih = h2(ic.x, ic.y.add(rnd.mul(311)));
      const insect = step(ih, dmg.mul(0.18)).mul(step(length(icl), ih.mul(2).add(0.12)));
      const ragged = step(float(1).sub(dmg.mul(0.3).mul(noiseFn({ p: vec2(v.mul(len).mul(9), rnd.mul(50)), period: 4096 }))), au);
      const keepA = float(1).sub(cl(insect.add(ragged.mul(step(type, 2.5))), 0, 1));
      const alpha = keepA.mul(mix(float(1), pin, is(3))).mul(float(1).sub(fanCut.mul(is(4)))).mul(float(1).sub(bCut.mul(is(1))))
        .mul(float(1).sub(cl(mHole.add(mSlit), 0, 1).mul(is(2))));
      blades.colorNode = vec4(0, 0, 0, alpha);
      // veins: a pale midrib, fine darker laterals; age browns the tip and the edges; heliconia bracts take `flower`
      const lat = fract(v.mul(16).sub(au.mul(1.4)));
      /* calathea's feathered bands between the laterals (binfo.y the band count) and its dark margin; wood blades (brackets, dead leaves) take the dry colour */
      const cb = fract(v.mul(N).sub(au.mul(0.9))), band = smoothstep(0.3, 0.45, cb).mul(float(1).sub(smoothstep(0.7, 0.85, cb))).mul(float(1).sub(smoothstep(0.7, 0.85, au)));
      const stripe = mix(float(1), band.mul(0.62).add(0.6).mul(mix(float(1), float(0.72), step(0.8, au))), is(6));
      const shade = float(0.84).add(rnd.mul(0.16)).add(float(1).sub(smoothstep(0.015, 0.05, au)).mul(0.14)).mul(smoothstep(0, 0.07, lat).mul(0.08).add(0.92)).mul(stripe);
      const kind = mix(float(0.5), float(1), step(0, faceDirection));
      const dry = max(cl(dmg.mul(smoothstep(0.55, 1, max(au, v))).add(step(0.95, dmg)), 0, 1).mul(float(1).sub(is(5))), is(7));
      const hue = mix(rnd, float(1), dry);
      const nL = normalize(nB.mul(faceDirection));
      const c = colours(shade, hue, kind, positionGeometry.y.div(PU.H), float(0), { dry, flower: is(5) });
      useLight(blades, c, toWorldDir(nL), vVis, vSky, PU.gloss, bakeOut(dbg(vec3(0), vVis, vSky, nL, shade, hue, kind), shade, hue, kind, nL, positionGeometry));
      blades.maskNode = mask(); blades.premulNode = step(0.5, U.bakeMode);
      blades.maskShadowNode = maskShadow(alpha.greaterThan(0.5));
    }

    // ---- impostor: a camera-facing card that blends the three nearest of NÃ—N baked views (hemi-octahedral)
    const imp = new TreeMaterial({ side: THREE.DoubleSide, alphaTest: 0.5, alphaToCoverage: true });
    /*
 * THE CARD IN DEPTH (sdk/src/recipes/impostor-march.js, after SamG's SmartImposter-WebGPU, MIT). The card stands through the
 * centre facing the eye, wide enough to hold the bound sphere's outline in perspective; each pixel casts the eye's own ray (plant space), picks ONE of the three views around the eye by chance (weights
 * to the fourth power), marches that view's baked depth (impB: depth x coverage in z, coverage in a) from the frame box's entry in fixed steps, lights the hit as the near tree and writes its depth,
 * so the cards cross each other and the land. The atlas is the one baked before (no new channel: impB already held the normal and the depth). Switch off (marchOn): the three-view blend below
 */
    if (MARCH_ON) {
      const NF = PU.frames, q = positionGeometry.xy, C = PU.impC, R = PU.impR;
      const camModel = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz, camL = toPlant(camModel.sub(iPos)).div(scl).toVar();
      const toC = camL.sub(C), dl = max(length(toC), R.mul(1.05)), Vr = toC.div(max(length(toC), 1e-4));
      const Rw = R.mul(dl).div(TSL.sqrt(max(dl.mul(dl).sub(R.mul(R)), R.mul(R).mul(0.01)))).mul(1.04);   /* the sphere's outline cut at the centre plane, 4 % spare */
      const Rb = normalize(cross(vec3(0, 1, 0), Vr).add(vec3(0.0001, 0, 0))), Ub = cross(Vr, Rb), Pq = C.add(Rb.mul(q.x).add(Ub.mul(q.y)).mul(Rw));
      const h = max(Pq.y, 0).div(PU.H), ws = ONE ? float(0) : U.wind.mul(U.windResponse), tg = U.time.sub(dot(iPos.xz, U.windModel.xz).div(U.gustSpeed));
      const gw = sin(tg.mul(0.69)).mul(0.45).add(sin(tg.mul(0.29).add(1.7)).mul(0.35)).add(sin(tg.mul(1.43).add(0.6)).mul(0.2)).mul(0.5).add(0.5);
      const bend = U.trunkSway.mul(ws).mul(PU.H).mul(ws.mul(0.028).mul(mix(float(1), gw, U.gustiness).mul(0.6).add(0.4)).add(sin(U.time.mul(0.9).add(phase)).mul(0.0045)));
      const Pb = Pq.add(toPlant(U.windModel).mul(bend.mul(h.mul(h))));
      imp.positionNode = place(Pb);
      const vA = varying(vec4(Pb, scl)), vB = varying(vec4(camL, IHv)); IH = vB.w;   /* two varyings (the blend took four) */
      // fragment: the ray, the view picked, the march, the hit lit as the near tree
      const cL = vB.xyz, ray = normalize(vA.xyz.sub(cL)).toVar(), sc = vA.w, Vc = cL.sub(C), V = normalize(vec3(Vc.x, max(Vc.y, length(Vc).mul(0.02)), Vc.z));
      const sA = abs(V.x).add(abs(V.y)).add(abs(V.z)), px = V.x.div(sA), pz = V.z.div(sA), g = vec2(px.add(pz), px.sub(pz)).mul(0.5).add(0.5).mul(NF.sub(1));
      const F = MN.pickFrame(g, NF, MN.dither(IH));
      const e = F.div(NF.sub(1)).mul(2).sub(1), ex = e.x.add(e.y).mul(0.5), ez = e.x.sub(e.y).mul(0.5), bd = normalize(vec3(ex, float(1).sub(abs(ex)).sub(abs(ez)), ez)).toVar();
      const br = normalize(cross(vec3(0, 1, 0), bd)).toVar(), bu = cross(bd, br).toVar();   /* the bake's basis (IMP_FRAMES is even: no frame looks straight down) */
      const { A, B } = MN.frameSpace(cL, ray, C, R, bd, br, bu), tt = MN.clipBox(A, B), half = float(0.5).div(PU.frameRes);
      /* the card's size on screen (the bound sphere's diameter, px: 2R x P11 x height / 2 / distance; the plant's scale cancels): over MARCH.maxPx the plain read, so a screen-filling card never runs the march */
      const big = R.mul(TSL.cameraProjectionMatrix.element(1).y).mul(TSL.screenSize.y).div(max(length(Vc), R.mul(1.05))).greaterThan(MARCH_PX);
      // WebGPU viewports start top-left: frame row j sits j frames down, and its image's up is at the frame's top
      const auv = (uv) => { const luv = cl(uv, vec2(half), vec2(float(1).sub(half))); return vec2(F.x.add(luv.x), F.y.add(1).sub(luv.y)).div(NF); };
      const rdB = (uv) => texture(PU.impB, auv(uv)).level(0);
      /* the loops are stacked when the shader is built, so the march runs inside a Fn (built once, at the top of the fragment): hit (0 or 1), ray length, uv at the hit */
      const MR = Fn(() => { const M = MN.march({ A, B, t0: tt.x, t1: tt.y, height: (uv) => { const b = rdB(uv); return vec2(float(1).sub(min(b.z.div(max(b.a, 0.05)), 1).mul(2)), step(0.05, b.a)); }, cover: (uv) => rdB(uv).a, big });
        return vec4(select(M.hit.and(tt.x.lessThan(tt.y)), float(1), float(0)), M.t, M.s.x, M.s.y); })().toVar('groveMarch');
      const M = { t: MR.y, s: MR.zw };
      const ok = MR.x.greaterThan(0.5).toVar(), ah = auv(M.s).toVar(), a = texture(PU.impA, ah).level(0), b = texture(PU.impB, ah).level(0);
      const A3 = min(a.rgb.div(max(a.a, 0.15)), vec3(1)), B3 = min(b.xyz.div(max(b.a, 0.15)), vec3(1));
      imp.colorNode = vec4(0, 0, 0, select(ok, float(1), float(0)));
      const pL = cL.add(ray.mul(M.t)).toVar(), nL = normalize(octDec(min(B3.xy, vec2(1))));
      const c = colours(A3.x, A3.y, A3.z, pL.y.div(PU.H), float(0));
      const iVis = sunVis(pL, sunLocalF()), iSky = skyVis(pL);
      useLight(imp, c, toWorldDir(nL), iVis, iSky, PU.gloss, dbg(vec3(0), iVis, iSky, nL, A3.x, A3.y, A3.z));
      /* the hit's own depth (the eye plus the ray in world metres: the plant's scale, the mesh's matrix a rotation and a move); the shadow pass keeps its own (three reuses depthNode there) */
      const hitW = cameraPosition.add(toWorldDir(ray).mul(M.t.mul(sc))), clip = TSL.cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(hitW, 1))), Dh = select(ok, clip.z.div(clip.w), TSL.depth);
      imp.depthNode = Fn((_, builder) => (builder.material === imp ? Dh : TSL.depth))();
      imp.maskNode = mask();
    } else {
      const NF = PU.frames, q = positionGeometry.xy, C = PU.impC, R = PU.impR;
      const camModel = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz;
      const camL = toPlant(camModel.sub(iPos)).div(scl);
      const Vr = normalize(camL.sub(C)), V = normalize(vec3(Vr.x, max(Vr.y, 0.02), Vr.z));
      const sA = abs(V.x).add(abs(V.y)).add(abs(V.z)), px = V.x.div(sA), pz = V.z.div(sA);
      const g = vec2(px.add(pz), px.sub(pz)).mul(0.5).add(0.5).mul(NF.sub(1));
      const cell = cl(floor(g), vec2(0), vec2(NF.sub(2))), f = g.sub(cell), upper = step(1, f.x.add(f.y));
      const F0 = cell.add(vec2(upper)), F1 = cell.add(mix(vec2(1, 0), vec2(0, 1), upper)), F2 = cell.add(mix(vec2(0, 1), vec2(1, 0), upper));
      const W = mix(vec3(float(1).sub(f.x).sub(f.y), f.x, f.y), vec3(f.x.add(f.y).sub(1), float(1).sub(f.x), float(1).sub(f.y)), upper);
      const dec = F => { const e = F.div(NF.sub(1)).mul(2).sub(1), x = e.x.add(e.y).mul(0.5), z = e.x.sub(e.y).mul(0.5); return normalize(vec3(x, float(1).sub(abs(x)).sub(abs(z)), z)); };
      const basis = d => { const r = normalize(cross(vec3(0, 1, 0), d)); return { d, r, u: cross(d, r) }; };
      const Rb = normalize(cross(vec3(0, 1, 0), V).add(vec3(0.0001, 0, 0))), Ub = cross(V, Rb);
      const Pq = C.add(Rb.mul(q.x).add(Ub.mul(q.y)).mul(R));
      const frameUv = F => { const b = basis(dec(F)), rel = Pq.sub(C), Pp = rel.sub(V.mul(dot(rel, b.d).div(dot(V, b.d)))); return vec2(dot(Pp, b.r), dot(Pp, b.u)).div(R.mul(2)).add(0.5); };
      const vUv = [varying(vec4(frameUv(F0), F0)), varying(vec4(frameUv(F1), F1)), varying(vec4(frameUv(F2), F2))], vW4 = varying(vec4(W, IHv)), vW = vW4.xyz; IH = vW4.w;
      const h = max(Pq.y, 0).div(PU.H);
      const ws = ONE ? float(0) : U.wind.mul(U.windResponse), tg = U.time.sub(   /* under the one wind the far card stands still (the field fades out by 110 m) */dot(iPos.xz, U.windModel.xz).div(U.gustSpeed));
      const gw = sin(tg.mul(0.69)).mul(0.45).add(sin(tg.mul(0.29).add(1.7)).mul(0.35)).add(sin(tg.mul(1.43).add(0.6)).mul(0.2)).mul(0.5).add(0.5);
      const bend = U.trunkSway.mul(ws).mul(PU.H).mul(ws.mul(0.028).mul(mix(float(1), gw, U.gustiness).mul(0.6).add(0.4)).add(sin(U.time.mul(0.9).add(phase)).mul(0.0045)));
      imp.positionNode = place(Pq.add(toPlant(U.windModel).mul(bend.mul(h.mul(h)))));
      // fragment: blend the three views; rebuild position and normal; light exactly as the near tree
      const half = float(0.5).div(PU.frameRes);
      let alpha = float(0), wsum = float(0), shade = float(0), hue = float(0), kind = float(0), nAcc = vec3(0), pAcc = vec3(0);
      const reads = vUv.map((v, k) => {
        const luv = cl(v.xy, vec2(half), vec2(float(1).sub(half)));
        const inside = step(0, v.x).mul(step(v.x, 1)).mul(step(0, v.y)).mul(step(v.y, 1));
        // WebGPU viewports start top-left: frame row j sits j frames down, and its image's up is at the frame's top
        const auv = vec2(v.z.add(luv.x), v.w.add(1).sub(luv.y)).div(NF);
        const a = texture(PU.impA, auv), b = texture(PU.impB, auv);
        const wk = [vW.x, vW.y, vW.z][k].mul(inside);
        const bs = basis(dec(v.zw));
        const pos = C.add(bs.r.mul(luv.x.sub(0.5)).add(bs.u.mul(luv.y.sub(0.5))).mul(R.mul(2))).add(bs.d.mul(R.sub(min(b.z.div(max(b.a, 0.15)), 1).mul(R.mul(2)))));
        return { a, b, wk, pos };
      });
      for (const r of reads) { alpha = alpha.add(r.wk.mul(r.a.a)); wsum = wsum.add(r.wk.mul(r.a.a)); }
      const inv = float(1).div(max(wsum, 0.0001));
      for (const r of reads) {
        // filtered texels at leaf edges carry colour Ã— coverage: un-premultiply before blending the views
        // below ~15 % coverage the 8-bit premultiplied values are too coarse to divide back: floor the divisor, clamp the result
        const w = r.wk.mul(r.a.a).mul(inv), A = min(r.a.rgb.div(max(r.a.a, 0.15)), vec3(1)), B = min(r.b.xyz.div(max(r.b.a, 0.15)), vec3(1));
        shade = shade.add(A.x.mul(w)); hue = hue.add(A.y.mul(w)); kind = kind.add(A.z.mul(w));
        nAcc = nAcc.add(octDec(min(B.xy, vec2(1))).mul(w)); pAcc = pAcc.add(r.pos.mul(w));
      }
      // three blended views agree less at leaf edges than one: lift coverage back to what a single view holds
      imp.colorNode = vec4(0, 0, 0, min(alpha.mul(2.1), 1));
      const pL = pAcc.toVar(), nL = normalize(nAcc);
      const c = colours(shade, hue, kind, pL.y.div(PU.H), float(0));
      const iVis = sunVis(pL, sunLocalF()), iSky = skyVis(pL);
      useLight(imp, c, toWorldDir(nL), iVis, iSky, PU.gloss, dbg(vec3(0), iVis, iSky, nL, shade, hue, kind));
      imp.maskNode = mask();
    }
    /* the leaves' light for the tracer and the light cache, on the Leaf translucency slider (0.6 is x 1); the leaf cards' cut-out is the atlas, its coverage read once from the canvas */
    const a2Scale = () => (U.translucency?.value ?? 0.6) / 0.6;
    declareLeaf(leaves, a2Scale, { kind: 'atlas', coverage: atlasCoverage }); declareLeaf(blades, a2Scale, { kind: 'atlas', coverage: null }); declareLeaf(imp, a2Scale, { kind: 'atlas', coverage: null }, 2);
    return { bark, leaves, blades, imp };
  }

  // ONE MATERIAL GRAPH PER PART. Every world and variant draws with the same bark, leaves, blades and far card (one set for our own instancing, one per LOD service). Their numbers are slots read per object by name: each mesh carries its variant's uniforms (userData.groveP) and its world's (userData.groveU), and one drive node points the shared textures (density grid, far-card atlases, stand map) at that mesh's own before it draws, and back at 1-pixel stand-ins after.
  const { uniform } = TSL, sets = new Map();
  const slot = (seed, read) => uniform(seed).onObjectUpdate(({ object }) => read(object.userData));
  const blank = (tex) => Object.assign(tex, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true });
  let dummies = null;
  function shared(P0, U0, atlasTex, svc = null) {
    const key = svc || 'own'; let S = sets.get(key); if (S) return S;
    dummies ??= { dens: blank(new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1)), imp: blank(new THREE.DataTexture(new Uint8Array(4), 1, 1)), stand: emptyStand(THREE) };
    const PU = {}, U = {};
    for (const [k, v] of Object.entries(P0)) if (v?.isNode) PU[k] = slot(v.value, (d) => d.groveP?.[k]?.value);
    for (const [k, v] of Object.entries(U0)) if (v?.isNode) U[k] = slot(v.value, (d) => d.groveU?.[k]?.value);
    const T = { dens: TSL.texture3D(dummies.dens), impA: TSL.texture(dummies.imp), impB: TSL.texture(dummies.imp), stand: TSL.texture(dummies.stand) };
    PU.dens = T.dens; PU.impA = T.impA; PU.impB = T.impB; U.standTex = { value: T.stand };
    const drive = uniform(0).onObjectUpdate(({ object }) => {
      const P = object.userData.groveP, W = object.userData.groveU;
      if (P) { T.dens.value = P.dens; T.impA.value = P.impA; T.impB.value = P.impB; }
      if (W) T.stand.value = W.standTex.value;
      return 0;
    });
    drive.updateAfterType = THREE.NodeUpdateType.OBJECT;
    drive.updateAfter = () => { T.dens.value = dummies.dens; T.impA.value = T.impB.value = dummies.imp; T.stand.value = dummies.stand; };
    PU.drive = drive;
    S = build(PU, U, atlasTex, svc); sets.set(key, S); return S;
  }
  // THE SOLID BARK. ONE material for the bark of every variant and world, so three's meshlet pipeline draws all of it as one batch: no positionNode (static: the instance matrix places it), no outputNode, no mask, no per-object slot (the pipeline batches by material and updates no object uniforms). What the shared bark reads from its slots and the density grid is written into five vertex attributes by solidBarkGeometry (below): sbA bark colour + open sky, sbB furrow, plates, contrast, moss, sbC moss colour + glow, sbD rings, ring frequency, ambient, height share, sbE the green-stem colour + its share. The look is the lit bark's (useLight with leafness 0): albedo, glow on the sky, sky occlusion.
  let solidMat = null;
  function solidBark() {
    if (solidMat) return solidMat;
    const m = new THREE.MeshStandardNodeMaterial({ side: THREE.FrontSide }); m.name = 'grove-bark-solid'; m.roughness = 0.85; m.metalness = 0; m.userData.aoOwn = true;
    const setup = (M = m) => {   /* re-runnable for the surface-layer re-key (rekeyOn); M: the warm's twin */
    const buv = attribute('buv', 'vec3'), A = attribute('sbA', 'vec4'), B0 = attribute('sbB', 'vec4'), Cm = attribute('sbC', 'vec4'), D = attribute('sbD', 'vec4'), E = attribute('sbE', 'vec4');
    const LREAL = LEAF.on, B = LREAL ? B0.mul(step(0.00001, E.y)).toVar('sbBark') : B0;   /* a leaf vertex keeps its place on the leaf in sbB.xy; the bark reads zero there */
    const nL = normalize(attribute('normal', 'vec3'));
    const ring = float(1).sub(D.x.mul(0.45).mul(float(1).sub(smoothstep(0, 0.12, fract(buv.y.mul(D.y))))));
    const code = floor(B.y.div(4).add(0.02)).toVar('sbCode'), pl = max(B.y.sub(code.mul(4)), 0), BK = kindOf(code), kd = BK.kind;   /* 0.02: a packed value may come back a hair low (speed/source-pack.js) */   /* sbB.y = plates + 4 x the bark kind's array slice (an attribute, not a uniform: the meshlet batch updates no per-object uniforms) */
    const yk = youngOf(buv.z).toVar('barkYoung');   /* young skin (the junction blend needs the bjn attribute, which the solid bark has no vertex buffer left for: the lit near bark draws it) */
    const PO = pomOf(kd, nL, buv.z, yk, CLU.sunDir, BK.real);   /* carved depth, near only (the one sun of the crowns) */
    const KS = kleinAt(kd, nL, buv.z, { real: BK.real, young: yk, pom: PO.pom, carve: PO.carve }), shade = kleinShade(KS, youngShade(barkFn({ uv: buv, furrow: B.x, plates: pl }), yk)).mul(ring).toVar();
    const mn = noiseFn({ p: vec2(buv.x.mul(1.3), buv.y.mul(0.45)), period: abs(buv.z).mul(1.3) });
    const moss = B.w.mul(smoothstep(0.45, 0.8, mn.mul(0.7).add(max(nL.y, 0).mul(0.45)).add(float(1).sub(D.w).mul(0.3))));
    const bc = mix(float(1), shade, B.z).mul(A.xyz);
    let c = mix(bc, vec3(dot(bc, vec3(0.33))).mul(1.25), step(buv.z, 0));
    c = mix(c, E.xyz.mul(shade.mul(0.4).add(0.7)), E.w);
    c = mix(c, Cm.xyz.mul(shade.mul(0.3).add(0.8)), dryMoss(KS, moss)).toVar();
    /* a leaf vertex of a card-free crown (sbE zero: every bark vertex carries the green-stem colour there) takes the crown light: its depth tint and the warm light through it */
    const lf = float(1).sub(step(0.00001, E.y)).toVar(), lw = LREAL ? lf : null, clean = (x, y) => (lw ? mix(x, y, lw) : x);   /* a leaf vertex takes off the bark's tint and relief only with the new leaves (?leaf=new); in the app it stays as it was */
    const c0 = (KLEIN_NODES ? clean(weatherCol(realMoss(KS, c.mul(KS.tint), B.w, Cm.xyz, nL, D.w, mn), KS).mul(PO.shadow), c) : c).mul(crownTint(A.w, lf, CLU.depth)).toVar('barkC0'), CD = closeDetail(TSL, THREE, { U: KB.close.U, axis: vec3(0, 1, 0), stretch: BARK_STRETCH, upright: true, gain: KS.close }), c1 = mix(CD.colour(c0), c0, lf).toVar('barkClose');   /* the bark up close; a leaf vertex (lf) keeps its own colour and normal */
    M.colorNode = c1; M.emissiveNode = c.mul(Cm.w).mul(A.w.mul(0.65).add(0.35)).add(crownThru(c, A.w, lf)).add(viewLight(TSL, THREE, c1, { U: KB.view.U, h: CD.h, sunK: A.w, skyK: A.w }).mul(float(1).sub(lf))); M.aoNode = mix(float(1), A.w, D.z);
    const LS = LREAL ? leafSurface(TSL, THREE, { ...decodeLeaf(TSL, B0.xy), col: c0, keep: lf }) : null;
    if (LS) { const lc = LS.through(LS.col); M.colorNode = mix(c1, LS.col, lf); M.emissiveNode = c.mul(Cm.w).mul(A.w.mul(0.65).add(0.35)).add(crownThru(mix(c, lc, lf), A.w, lf)).add(viewLight(TSL, THREE, M.colorNode, { U: KB.view.U, h: mix(CD.h, float(0), lf), sunK: A.w, skyK: A.w }).mul(mix(float(1), LS.near.mul(0.6), lf))); }
    shadowLean(TSL, M);   /* its shadow is position only (the 6.5 s swap frame was this bark's shadow shader with the layers) */
    /* the cracks a little rougher. a leaf vertex wears no bark: */
    if (KLEIN_NODES) { M.normalNode = clean(kleinRelief(KS), normalize(TSL.normalView)); if (lw) M.normalNode = normalize(M.normalNode); const rB = cl((KS.wRough ? float(0.85).add(KS.rough).add(KS.wRough) : float(0.85).add(KS.rough)).sub(yk.mul(0.12)), 0.3, 1); M.roughnessNode = clean(rB, float(0.85).sub(yk.mul(0.12))); M.aoNode = M.aoNode.mul(clean(KS.cav, float(1))); }
    { const nB = M.normalNode ?? normalize(TSL.normalViewGeometry); M.normalNode = normalize(mix(CD.normalView(nB), nB, lf)); M.roughnessNode = cl(float(M.roughnessNode ?? 0.85).add(CD.rough.mul(float(1).sub(lf))), 0.3, 1); if (LS) { M.roughnessNode = mix(M.roughnessNode, LS.rough(0.85), lf); M.normalNode = normalize(mix(M.normalNode, LS.normalView(nB), lf)); } }
    };
    setup(); rekeyOn(m, setup);
    return (solidMat = m);
  }
  /* the light through a card-free leaf, the cards' two terms (useLight: the back lobe toward the sun, the shaded side's transmission) from the one sun; the open sky stands for the sun's way in */
  function crownThru(col, sky, leafness) {
    /* the block, as the cards (leafThrough above); the open sky stands for the sun's way in */
    const nW = normalize(TSL.normalWorld);
    return col.mul(CLU.sunCol).mul(leafThrough(nW, CLU.sunDir, sky, sky, CLU.back, CLU.thru)).mul(WARM).mul(leafness.mul(CLU.on));
  }
  /* the lean crown's material (a wood's near crowns): colour and the sky's occlusion from sbA, the world's glow (one material a glow value, every variant of that glow) */
  const leafMats = new Map();
  function crownLeaf(glow = 0, ambient = 0.75, stage = 1, real = LEAF.on, two = false) {
    const key = Math.round(glow * 100), ka = Math.round(ambient * 100), mk = real ? `real${key}|${ka}${two ? '|2' : ''}` : key * 1000 + ka; let m = leafMats.get(mk); if (m) return m;
    m = new THREE.MeshStandardNodeMaterial({ side: real && two ? THREE.DoubleSide : THREE.FrontSide }); m.name = 'grove-crown-leaf'; m.roughness = 0.72; m.metalness = 0; m.userData.aoOwn = true;
    const A = attribute('sbA', 'vec4'); m.aoNode = A.w;
    /* sbA.w is the ambient occlusion here (1 - ambient x (1 - open sky)), so the open sky is read back with the world's ambient (in the material's key) for the crown light */
    const sky = ka > 0 ? cl(float(1).sub(float(1).sub(A.w).div(ka / 100)), 0, 1).toVar() : float(1), one = float(1);
    m.colorNode = A.xyz.mul(crownTint(sky, one, CLU.depth));
    const LS = real ? leafSurface(TSL, THREE, { ...decodeLeaf(TSL, attribute('uv', 'vec2')), ...(two ? { back: TSL.select(TSL.frontFacing, float(0), float(1)) } : null), col: m.colorNode }) : null;
    if (LS) { m.colorNode = LS.col; shadowLean(TSL, m); /* the shadow map never runs the leaf's picture: 13 KB to 3 */ m.roughnessNode = LS.rough(0.72); m.normalNode = two ? LS.normalView(TSL.normalViewGeometry.mul(TSL.faceDirection)).mul(TSL.faceDirection) : LS.normalView(TSL.normalViewGeometry); }   /* two: turned to the eye here, and once more to undo three-compat's own turn */
    m.emissiveNode = LS ? crownThru(LS.through(LS.col), sky, one).add(viewLight(TSL, THREE, LS.col, { U: KB.view.U, sunK: sky, skyK: sky }).mul(LS.near).mul(0.6)) : crownThru(A.xyz, sky, one); if (key > 0) m.emissiveNode = m.emissiveNode.add(A.xyz.mul(key / 100).mul(A.w.mul(0.65).add(0.35)));
    declareLeaf(m, () => (CLU.back?.value ?? 0.6) / 0.6);   /* real leaves, no cut-out; CLU.back is the Leaf translucency slider (crownLightSync) */
    leafMats.set(mk, m); return m;
  }
  /*
 * a crown in blossom: its own material (the crown leaf's stays as it is): the flowers of blossom-skin.js on each cluster, half the crown's shade (petals are thin and pass it on), and the light through them without
 * the leaf's warm green-gold, which would turn a white cherry yellow. stage is a uniform's value: every stage is the same shader
 */
  function crownPetal(glow = 0, ambient = 0.75, stage = 1) {
    const key = Math.round(glow * 100), ka = Math.round(ambient * 100), st = Math.round(stage * 50) / 50, mk = `petal${key}|${ka}|${st}`; let m = leafMats.get(mk); if (m) return m;
    m = new THREE.MeshStandardNodeMaterial({ side: THREE.FrontSide }); m.name = 'grove-crown-petal'; m.roughness = 0.6; m.metalness = 0; m.userData.aoOwn = true;
    const A = attribute('sbA', 'vec4'), sky = ka > 0 ? cl(float(1).sub(float(1).sub(A.w).div(ka / 100)), 0, 1).toVar() : float(1), L = decodeLeaf(TSL, attribute('uv', 'vec2')), su = TSL.uniform(st), skin = blossomSkin(TSL, { ...L, stage: su }), col = blossomColour(TSL, A.xyz, skin, undefined, su, L.rnd).toVar('petalCol');
    m.aoNode = mix(float(0.55), float(1), A.w); m.colorNode = col;
    /* only the small faces that stand out from a cluster are cut, to their petals (blossom-skin.js) */
    m.maskNode = skin.x.greaterThan(-0.5); m.userData.meshletCut = true;
    /* a cluster of petals scatters its light: no hard dark side, so the normal leans to the open sky */
    m.normalNode = normalize(TSL.normalViewGeometry.mul(0.62).add(TSL.cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz.mul(0.5)));
    m.emissiveNode = col.mul(CLU.sunCol).mul(leafThrough(normalize(TSL.normalWorld), CLU.sunDir, sky, sky, CLU.back, CLU.thru)).mul(vec3(1.04, 1, 1.01)).mul(CLU.on); if (key > 0) m.emissiveNode = m.emissiveNode.add(A.xyz.mul(key / 100).mul(A.w.mul(0.65).add(0.35)));
    declareLeaf(m, () => (CLU.back?.value ?? 0.6) / 0.6); leafMats.set(mk, m); return m;
  }
  /* a conifer's crown whose needles are cut out of its cords (needle-skin.js): its own material, so no other crown pays for the cut-out. Colour and mask share one call (two would run the needles twice) */
  function crownNeedle(glow = 0, ambient = 0.75) {
    const key = Math.round(glow * 100), ka = Math.round(ambient * 100), mk = `needle${key}|${ka}`; let m = leafMats.get(mk); if (m) return m;
    m = new THREE.MeshStandardNodeMaterial({ side: THREE.FrontSide }); m.name = 'grove-crown-needle'; m.roughness = 0.62; m.metalness = 0; m.userData.aoOwn = true; m.userData.meshletCut = true;
    const A = attribute('sbA', 'vec4'), sky = ka > 0 ? cl(float(1).sub(float(1).sub(A.w).div(ka / 100)), 0, 1).toVar() : float(1), S = needleSkin(TSL, decodeLeaf(TSL, attribute('uv', 'vec2'))), col = needleColour(TSL, A.xyz.mul(crownTint(sky, float(1), CLU.depth)), S).toVar('needleCol');
    m.maskNode = S.keep; m.aoNode = A.w; m.colorNode = col;
    m.emissiveNode = crownThru(col, sky, float(1).sub(S.twig)); if (key > 0) m.emissiveNode = m.emissiveNode.add(A.xyz.mul(key / 100).mul(A.w.mul(0.65).add(0.35)));
    declareLeaf(m, () => (CLU.back?.value ?? 0.6) / 0.6); leafMats.set(mk, m); return m;
  }
  /* a crown of shoots, each leaf cut to its own outline at its real size (leaf-spray.js) and drawn as any near leaf (leaf-real.js). Mask, colour and relief share one call */
  function crownShoot(glow = 0, ambient = 0.75) {
    const key = Math.round(glow * 100), ka = Math.round(ambient * 100), mk = `shoot${key}|${ka}`; let m = leafMats.get(mk); if (m) return m;
    m = new THREE.MeshStandardNodeMaterial({ side: THREE.FrontSide }); m.name = 'grove-crown-shoot'; m.roughness = 0.72; m.metalness = 0; m.userData.aoOwn = true; m.userData.meshletCut = true;
    const A = attribute('sbA', 'vec4'), sky = ka > 0 ? cl(float(1).sub(float(1).sub(A.w).div(ka / 100)), 0, 1).toVar() : float(1), one = float(1), L = decodeLeaf(TSL, attribute('uv', 'vec2'));
    /* the card's length in metres, from its own place on the screen: the same all over a card */
    const Q = TSL.positionView, du = vec2(TSL.dFdx(L.u), TSL.dFdy(L.u)), dv = vec2(TSL.dFdx(L.v), TSL.dFdy(L.v)), metres = TSL.length(TSL.dFdx(Q).mul(du.y).sub(TSL.dFdy(Q).mul(du.x))).div(max(abs(dv.x.mul(du.y).sub(dv.y.mul(du.x))), 1e-9)), S = leafSpray(TSL, THREE, { u: L.u, v: L.v, rnd: L.rnd, metres });
    const base = A.xyz.mul(crownTint(sky, one, CLU.depth)).mul(S.shade.mul(0.3).add(0.8)).mul(fract(S.rnd.mul(5.3)).mul(0.36).add(0.82)), c0 = mix(base, vec3(0.075, 0.05, 0.03), S.stem).toVar('shootC'), LS = leafSurface(TSL, THREE, { u: S.u, v: S.v, ux: S.ux, vx: S.vx, tilt: S.tilt, row: float(kindId('oakleaf')), rnd: S.rnd, back: L.back, col: c0, keep: float(1).sub(S.stem) });
    m.maskNode = S.keep; m.aoNode = A.w; m.colorNode = LS.col; shadowLean(TSL, m); m.roughnessNode = LS.rough(0.72); m.normalNode = LS.normalView(TSL.normalViewGeometry);
    m.emissiveNode = crownThru(LS.through(LS.col), sky, float(1).sub(S.stem)).add(viewLight(TSL, THREE, LS.col, { U: KB.view.U, sunK: sky, skyK: sky }).mul(LS.near).mul(0.6)); if (key > 0) m.emissiveNode = m.emissiveNode.add(A.xyz.mul(key / 100).mul(A.w.mul(0.65).add(0.35)));
    declareLeaf(m, () => (CLU.back?.value ?? 0.6) / 0.6); leafMats.set(mk, m); return m;
  }
  /* a crown of twigs that carry flowers or needles, cut to their real size (twig-cut.js): one material a kind of twig. A petal is thin: half the crown's shade, and the light through it without the leaf's green-gold */
  /* a drag of Bloom asks for a material a step: the last six stay, an older one is freed (a tree still at that stage makes it again, the shader is the same text) */
  const freeStages = (head, now) => { const of = [...leafMats.keys()].filter((k) => typeof k === 'string' && k.startsWith(head) && k !== now); for (const k of of.slice(0, Math.max(0, of.length - 5))) { const m = leafMats.get(k); leafMats.delete(k); m.dispose(); } };
  function crownTwig(glow = 0, ambient = 0.75, stage = 1, name = 'cherry') {
    const key = Math.round(glow * 100), ka = Math.round(ambient * 100), R = TWIGS[name], fl = R.kind === 'flower', st = fl ? Math.round(stage * 50) / 50 : 1, mk = `twig${name}${key}|${ka}|${st}`; let m = leafMats.get(mk); if (m) return m;
    m = new THREE.MeshStandardNodeMaterial({ side: THREE.FrontSide }); m.name = `grove-crown-twig-${name}`; m.roughness = fl ? 0.8 : 0.95; m.metalness = 0; m.userData.aoOwn = true; m.userData.meshletCut = true;
    const A = attribute('sbA', 'vec4'), sky = ka > 0 ? cl(float(1).sub(float(1).sub(A.w).div(ka / 100)), 0, 1).toVar() : float(1), L = decodeLeaf(TSL, attribute('uv', 'vec2'));
    /* the card's length in metres, as crownShoot */
    const Q = TSL.positionView, du = vec2(TSL.dFdx(L.u), TSL.dFdy(L.u)), dv = vec2(TSL.dFdx(L.v), TSL.dFdy(L.v)), metres = TSL.length(TSL.dFdx(Q).mul(du.y).sub(TSL.dFdy(Q).mul(du.x))).div(max(abs(dv.x.mul(du.y).sub(dv.y.mul(du.x))), 1e-9)), S = twigCut(TSL, THREE, { u: L.u, v: L.v, rnd: L.rnd, metres, stage: fl ? TSL.uniform(st) : 1 }, R);
    const col = (fl ? petalColour(TSL, A.xyz, S) : needleTone(TSL, A.xyz.mul(crownTint(sky, float(1), CLU.depth)), S, R)).toVar('twigCol'), lean = vec3(S.lean, 0), up = TSL.cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz;
    m.maskNode = S.keep; m.colorNode = col; m.aoNode = fl ? mix(float(0.72), float(1), A.w) : A.w;
    m.normalNode = fl ? normalize(TSL.normalViewGeometry.mul(0.45).add(lean.mul(0.45)).add(up.mul(0.7))) : normalize(TSL.normalViewGeometry.mul(0.55).add(lean.mul(0.6)).add(up.mul(0.5)));
    /* needles hide each other: no sheen at a grazing look, which laid grey patches on a crown against the sun */
    if (!fl) m.setupSpecular = () => { TSL.specularColor.assign(vec3(0.012)); TSL.specularColorBlended.assign(vec3(0.012)); TSL.specularF90.assign(0.08); };
    m.emissiveNode = fl ? col.mul(CLU.sunCol).mul(leafThrough(normalize(TSL.normalWorld), CLU.sunDir, sky, sky, CLU.back, CLU.thru).add(sky.mul(cl(CLU.sunDir.y.mul(4), 0, 1)).mul(0.05)) /* white petals light each other: the shaded side warm, not the sky's grey blue */).mul(vec3(1.04, 1, 1.01)).mul(CLU.on) : crownThru(col, sky, float(1).sub(S.wood)); if (key > 0) m.emissiveNode = m.emissiveNode.add(A.xyz.mul(key / 100).mul(A.w.mul(0.65).add(0.35)));
    declareLeaf(m, () => (CLU.back?.value ?? 0.6) / 0.6); leafMats.set(mk, m); if (fl) freeStages(`twig${name}${key}|${ka}|`, mk); return m;
  }
  return { build, shared, solidBark, crownLeaf, crownNeedle, crownShoot, crownTwig, crownPetal, CLU, LL, bark: KB, march: MARCH_ON };
}
/* the far card's material for node tests: the grove's own shaders on stand-in textures and numbers, under a LOD service's nodes or our own instancing */
export function __groveImpForTest(THREE, TSL, svc = null) {
  const S = makeShaders(THREE, TSL), { uniform } = TSL, K = knobDefaults(), U = makeWorldUniforms(THREE, TSL, K, { leaf: '#335522', leafLit: '#88aa44', bark: '#553322' }, null), tex = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  const P = { H: uniform(12), dens: new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1), gridOrigin: uniform(new THREE.Vector3()), gridSize: uniform(new THREE.Vector3(1, 1, 1)), densMax: uniform(1), marchLen: uniform(1), furrow: uniform(0.5), plates: uniform(0.5), upper: uniform(0.5), barkKind: uniform(0),
    leafTint: uniform(new THREE.Vector3(1, 1, 1)), barkTint: uniform(new THREE.Vector3(1, 1, 1)), cardSize: uniform(1), rings: uniform(0), ringFreq: uniform(4), gloss: uniform(0), green: uniform(0), impC: uniform(new THREE.Vector3(0, 6, 0)), impR: uniform(7), frames: uniform(IMP_FRAMES), frameRes: uniform(64), impA: tex, impB: tex };
  return { mats: S.shared(P, U, tex, svc), march: S.march, PU: P, U };
}
// a mesh drawn with the shared grove materials: its variant's and its world's numbers, read by name per object
const tagMesh = (m, P, U) => { m.userData.groveP = P.PU; m.userData.groveU = U; return m; };

// ---------------------------------------------------------------- world: uniforms shared by every tree in one object
let emptyStandTex = null;
const emptyStand = THREE => emptyStandTex || (emptyStandTex = Object.assign(new THREE.DataTexture(new Uint8Array(4), 1, 1), { needsUpdate: true }));
// a stand cover map that several worlds share (createJungle fills it): R cover, G canopy middle height / 80 m
export function makeStandMap(THREE, size = 512) {
  const tex = new THREE.DataTexture(new Uint8Array(size * size * 4), size, size);
  tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.needsUpdate = true;
  return { tex, size, box: [0, 0, 1, 1] };
}
// fill a stand map from crowns [{ x, z, R, mid, h }]: soft discs with clumps and holes, blurred so light flecks have soft
// edges. `weight(c)` (0..1) scales a crown's cover; forests pass how crowded it is, so a lone tree doesn't shade itself twice
export function fillStandMap(stand, crowns, { seed = 1, margin = 30, weight = () => 1, box = null } = {}) {
  const N = stand.size;
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const c of crowns) { x0 = Math.min(x0, c.x); z0 = Math.min(z0, c.z); x1 = Math.max(x1, c.x); z1 = Math.max(z1, c.z); }
  const [bx, bz, bw, bd] = box || (crowns.length ? [x0 - margin, z0 - margin, x1 - x0 + 2 * margin, z1 - z0 + 2 * margin] : [0, 0, 1, 1]);
  stand.box = [bx, bz, bw, bd];
  const cover = new Float32Array(N * N), mid = new Float32Array(N * N);
  for (const p of crowns) {
    const wgt = weight(p); if (wgt <= 0) continue;
    const i0 = Math.floor((p.x - p.R - bx) / bw * N), i1 = Math.ceil((p.x + p.R - bx) / bw * N);
    const j0 = Math.floor((p.z - p.R - bz) / bd * N), j1 = Math.ceil((p.z + p.R - bz) / bd * N);
    for (let j = Math.max(0, j0); j <= Math.min(N - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(N - 1, i1); i++) {
      const wx = bx + (i + 0.5) / N * bw, wz = bz + (j + 0.5) / N * bd, d = Math.hypot(wx - p.x, wz - p.z) / p.R;
      if (d > 1) continue;
      const holes = vnoise3(wx * 0.45, p.h, wz * 0.45, seed) * 0.6 + vnoise3(wx * 1.3, 2, wz * 1.3, seed) * 0.4;
      const v = wgt * (1 - d * d) * 1.15 * (0.25 + 0.75 * Math.min(1, Math.max(0, (holes - 0.26) / 0.14))), o = j * N + i;
      if (v > cover[o]) { cover[o] = Math.min(1, v); mid[o] = p.mid; }
    }
  }
  const t = new Float32Array(N * N);
  for (let pass = 0; pass < 2; pass++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = pass ? cover : t, b = pass ? t : cover, o = j * N + i, st = pass ? N : 1, c = pass ? j : i;
    a[o] = b[o] * 0.5 + (c > 0 ? b[o - st] : b[o]) * 0.25 + (c < N - 1 ? b[o + st] : b[o]) * 0.25;
  }
  const data = stand.tex.image.data;
  for (let o = 0; o < N * N; o++) { data[o * 4] = Math.round(cover[o] * 255); data[o * 4 + 1] = Math.round(Math.min(1, mid[o] / 80) * 255); data[o * 4 + 3] = 255; }
  stand.tex.needsUpdate = true;
  return { coverAt: (x, z) => { const i = Math.floor((x - bx) / bw * N), j = Math.floor((z - bz) / bd * N); return i < 0 || j < 0 || i >= N || j >= N ? 0 : cover[j * N + i]; } };
}

function makeWorldUniforms(THREE, TSL, K, colours, stand) {
  const { uniform } = TSL;
  const U = {
    time: uniform(0), wind: uniform(0.35), gustiness: uniform(0.7), windModel: uniform(new THREE.Vector3(1, 0, 0)),
    sunDir: uniform(new THREE.Vector3(0.4, 0.8, 0.3).normalize()), sunModel: uniform(new THREE.Vector3(0.4, 0.8, 0.3).normalize()),
    sunCol: uniform(new THREE.Color(1, 1, 1)), skyCol: uniform(new THREE.Color(1, 1, 1)), groundCol: uniform(new THREE.Color(0, 0, 0)), groundOn: uniform(0),   /* the light from the ground (sun.ground) */
    leaf: uniform(new THREE.Color()), leafLit: uniform(new THREE.Color()), leafUnder: uniform(new THREE.Color()),
    /* a forest's accent and tip sets, each tree picking main, accent or tip by its own hash against the shares in leafCum (2, 2: every tree main, as before) */
    leafB: uniform(new THREE.Color()), leafLitB: uniform(new THREE.Color()), leafC: uniform(new THREE.Color()), leafLitC: uniform(new THREE.Color()), leafCum: uniform(new THREE.Vector2(2, 2)),
    bark: uniform(new THREE.Color()), barkUpper: uniform(new THREE.Color()), shadowRatio: uniform(0.4),
    bakeMode: uniform(0), bakeDir: uniform(new THREE.Vector3(0, 0, 1)), debug: uniform(0),
    mossCol: uniform(new THREE.Color()), dry: uniform(new THREE.Color()), flower: uniform(new THREE.Color()), bloom: uniform(0), nest: uniform(new THREE.Color()),   /* the share of the crown in flower; the colour of hanging bee nests (tualang) */
    // stand light: shared 2D canopy cover (see createJungle); off until a jungle fills it
    standTex: { value: stand?.tex || emptyStand(THREE) }, standBox: uniform(new THREE.Vector4(...(stand?.box || [0, 0, 1, 1]))), standOn: uniform(stand ? 1 : 0),
  };
  for (const n of ['selfShadow', 'ambient', 'softness', 'translucency', 'transmission', 'rim', 'crownDepth', 'crownSmooth', 'leafTint', 'barkContrast', 'glow', 'moss', 'sheen', 'standDensity', 'windResponse', 'trunkSway', 'branchSway', 'flutter', 'damping', 'gustSpeed'])
    U[n] = uniform(K[n]);
  return U;
}
/* a bark tint or a forest's bark swatch): then the real bark keeps that colour */
const barkCodeOf = (desc, U) => groveCode(desc.roots[0].species, GROVE_BARK[desc.roots[0].species], BARK_SLICES, !!U.barkSet);
function applyColours(THREE, U, c) {
  U.barkSet = !!c.barkOwn;
  const col = v => new THREE.Color(v);
  U.leaf.value.copy(col(c.leaf)); U.leafLit.value.copy(col(c.leafLit)); U.bark.value.copy(col(c.bark));
  U.leafB.value.copy(col(c.leafB ?? c.leaf)); U.leafLitB.value.copy(col(c.leafLitB ?? c.leafLit)); U.leafC.value.copy(col(c.leafC ?? c.leaf)); U.leafLitC.value.copy(col(c.leafLitC ?? c.leafLit));
  U.leafCum.value.set(...(c.leafCum ?? [2, 2]));
  U.barkUpper.value.copy(c.barkUpper ? col(c.barkUpper) : col(c.bark).lerp(new THREE.Color(0.75, 0.42, 0.22), 0.45));
  // undersides: paler and greyer than the lit top (olive gets its own silver from the palette)
  const lit = col(c.leafLit), l = 0.3 * lit.r + 0.59 * lit.g + 0.11 * lit.b;
  U.leafUnder.value.copy(c.leafUnder ? col(c.leafUnder) : lit.clone().lerp(new THREE.Color(l, l, l), 0.45).multiplyScalar(1.12));
  const lum = x => 0.2126 * x.r + 0.7152 * x.g + 0.0722 * x.b;
  U.shadowRatio.value = clamp(lum(col(c.leaf)) / Math.max(lum(col(c.leafLit)), 1e-3), 0.12, 0.9);
  U.mossCol.value.copy(c.moss ? col(c.moss) : col(c.leafLit).lerp(new THREE.Color(0.55, 0.6, 0.2), 0.35).multiplyScalar(0.85));
  U.dry.value.copy(c.dry ? col(c.dry) : col(c.bark).lerp(new THREE.Color(0.62, 0.48, 0.26), 0.6).multiplyScalar(1.25));
  U.flower.value.copy(col(c.flower || '#c9452c')); U.bloom.value = clamp(c.bloom ?? 0, 0, 0.9); U.stage = c.stage ?? 1; U.nest.value.copy(col(c.nest || '#3b2614'));
}

// ---------------------------------------------------------------- a prototype: one grown plant, its LODs and impostor
const IMP_FRAMES = 8; /* even, so no frame looks straight down (its basis would be undefined) */
/*
 * A GROWN VARIANT IS BAKED WITH THE SCENE. A forest's variant (opts.bake: the progressive path) keeps its levels' geometry
 * (bark, leaves, blades: every attribute and the index) and its density grid under a key of everything that grows it (desc without functions, the leaf cup, GROVE_BAKE_CODE); an open with the bake
 * makes the same arrays with no growth, no meshing and no density pass (Sea 1: about 1 s of work per beech variant, sliced over hundreds of frames). G is null on a baked variant (anchors need a
 * grown one: climbers never take this path). Bump GROVE_BAKE_CODE when growth, meshing or the density grid change what they make.
 */
export const GROVE_BAKE_CODE = 'gb7';   /* gb2: the tube plan; gb3: side branches start on the parent's drawn tube, with collars; gb4: bark tubes and end cones wound outward (counter-clockwise seen from outside: FrontSide had drawn the inside of the back wall); gb5: the bole near: 28 sides, root ridges, oval, finer flare rings, surface normals; gb6: the near trunk displaced by the deep and large cracks (bark-relief.js); gb7: the leaf tile table grew (chestnut, holly, yew) and a card's alternate tile is base + LEAF_TILES.length, so every older bake named the wrong tiles: the key now carries the table itself */
export const groveBakeKey = (desc) => bakeKey('grove', GROVE_BAKE_CODE, desc.key, bakeK(desc.K ?? null), desc.roots?.length ?? 0, desc.noImpostor ? 1 : 0, desc.K?.leafCup ?? 0, LEAF_TILES.join(','), ...(leafNew(desc) ? ['lf1'] : []));   /* the leaf tile table (order and length) is in the key: a card's tile id is its index, + LEAF_TILES.length for the second spray, so a table change must never reuse a bake */   /* desc.key: the species, seed and height (the plant's own tables are code: GROVE_BAKE_CODE) */
const geoOut = (g) => ({ a: Object.fromEntries(Object.entries(g.attributes).map(([k, at]) => [k, { d: at.array, s: at.itemSize, ...(at.normalized ? { nz: 1 } : {}) }])), i: g.index ? g.index.array : null });
function geoIn(THREE, o) { const g = new THREE.BufferGeometry(); for (const [k, at] of Object.entries(o.a)) g.setAttribute(k, new THREE.BufferAttribute(at.d, at.s, !!at.nz)); if (o.i) g.setIndex(new THREE.BufferAttribute(o.i, 1)); return g; }
function densTex(THREE, data, nx, ny, nz) {
  const tex = new THREE.Data3DTexture(data, nx, ny, nz);
  tex.format = THREE.RGBAFormat; tex.type = THREE.UnsignedByteType; tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = tex.wrapR = THREE.ClampToEdgeWrapping; tex.unpackAlignment = 1; tex.needsUpdate = true; return tex;
}
function* buildProtoSteps(THREE, TSL, shaders, U, desc, opts) {
  const t0 = performance.now(), bk = opts.bake ? groveBakeKey(desc) : null;
  let B = bk ? sceneBake.get(bk) : undefined; if (bk && !B) { yield sceneBake.fetchLocal(bk); B = sceneBake.get(bk); }
  let G = null, cards = [], blades = [], growMs = 0, geo = [{}, {}], dens = null, fromBake = false, t1, t2, t3;
  if (B && B.code === GROVE_BAKE_CODE && B.geo?.length === 2) {
    GROVE_BUILD.at = 'from bake';
    geo = B.geo.map((l) => ({ bark: geoIn(THREE, l.bark), leaf: geoIn(THREE, l.leaf), blade: geoIn(THREE, l.blade) })); if (B.nests) desc.nests = B.nests; yield;   /* the bee nests' places ride with the bake */
    const D = B.dens; dens = { tex: densTex(THREE, D.data, D.nx, D.ny, D.nz), origin: D.origin, size: D.size, densMax: D.densMax, cell: D.cell, box: D.box, ext: D.ext };
    t1 = t2 = t3 = performance.now(); fromBake = true;
  } else {
    GROVE_BUILD.at = 'grow'; ({ G, cards, blades, growMs } = yield* growPlantSteps(desc));
    t1 = performance.now();
    for (const l of [0, 1]) { GROVE_BUILD.at = 'bark' + l; geo[l].bark = yield* buildBark(THREE, G, desc, l); yield; GROVE_BUILD.at = 'leaf' + l; geo[l].leaf = yield* buildLeaves(THREE, G, cards, l, desc.K.leafCup ?? 0, l === 0 ? leafKeep0(desc, cards, geo[l].bark.index.count / 3) : 1); yield; GROVE_BUILD.at = 'blade' + l; geo[l].blade = buildBlades(THREE, G, blades, l); yield; }
    GROVE_BUILD.at = 'density';
    t2 = performance.now();
    dens = yield* buildDensity(THREE, G, cards, blades, desc.roots[0].sp.crown?.bounce ?? 0); yield; GROVE_BUILD.at = 'mats';
    t3 = performance.now();
    if (bk) { const im = dens.tex.image; sceneBake.put(bk, { code: GROVE_BAKE_CODE, geo: geo.map((l) => ({ bark: geoOut(l.bark), leaf: geoOut(l.leaf), blade: geoOut(l.blade) })), ...(desc.nests?.length ? { nests: desc.nests } : {}), dens: { data: im.data, nx: im.width, ny: im.height, nz: im.depth, origin: dens.origin, size: dens.size, densMax: dens.densMax, cell: dens.cell, box: dens.box, ext: dens.ext }, st: { nodes: G.n, cards: cards.length, blades: blades.length, growMs: +growMs.toFixed(1), meshMs: +(t2 - t1).toFixed(1), densityMs: +(t3 - t2).toFixed(1) } }); }
  }
  const H = Math.max(...desc.roots.map(R => R.H));
  const box = dens.box, impC = new THREE.Vector3((box[0] + box[3]) / 2, (box[1] + box[4]) / 2, (box[2] + box[5]) / 2);
  /*
 * the impostor sphere was the half DIAGONAL of the plant's box, the sphere through its corners, where a
 * dome of leaves never reaches (a 24 m beech got a 42 m card). It is now the farthest real vertex (bark, leaves, blades, level 0) from the centre, never above the box's own sphere and never under 0.55 of it; the card, the bake's view,
 * the cull sphere and the level hand-over distances all read this one radius, so the trees keep their detail distances and each card covers about half the area. ?impr=box keeps the corner sphere
 */
  const impRBox = Math.hypot(box[3] - box[0], box[4] - box[1], box[5] - box[2]) / 2 * 1.02;
  const impR = (() => { if (/[?&]impr=box(&|$)/.test(globalThis.location?.search ?? '')) return impRBox; try { let r2 = 0; for (const part of [geo[0]?.bark, geo[0]?.leaf, geo[0]?.blade]) { const a = part?.attributes?.position; if (!a || !a.count) continue; for (let i = 0, n = a.count; i < n; i++) { const dx = a.getX(i) - impC.x, dy = a.getY(i) - impC.y, dz = a.getZ(i) - impC.z, d = dx * dx + dy * dy + dz * dz; if (d > r2) r2 = d; } } const r = Math.sqrt(r2) * 1.03; return r > 0 ? Math.min(impRBox, Math.max(impRBox * 0.55, r)) : impRBox; } catch (e) { return impRBox; } })();
  (globalThis.__groveImp ??= []).push({ sp: desc.roots[0]?.sp?.label ?? desc.key, H: +Math.max(...desc.roots.map(R => R.H)).toFixed(1), impR: +impR.toFixed(2), box: +impRBox.toFixed(2) });
  const sp0 = desc.roots[0].sp, { uniform } = TSL;
  // small plants get small atlases; thin things (lianas, epiphytes) get none and fade out instead
  const noFar = !!desc.noImpostor, res = noFar ? 16 : Math.min(opts.impostorRes || 1024, H < 4 ? 512 : 4096);
  // 4Ã— MSAA in the bake: alpha-to-coverage then stores partial cover at leaf edges instead of a hard cut
  const mkRT = () => { const rt = new THREE.RenderTarget(res, res, { type: THREE.UnsignedByteType, depthBuffer: true, samples: 4 }); rt.texture.minFilter = rt.texture.magFilter = THREE.LinearFilter; rt.texture.generateMipmaps = false; rt.texture.name = 'output'; return rt; };
  const impA = mkRT(), impB = mkRT();
  const avgTint = key => [0, 1, 2].map(i => desc.roots.reduce((s, R) => s + R.sp.tint[key][i], 0) / desc.roots.length);
  const PU = {
    H: uniform(H), dens: dens.tex, gridOrigin: uniform(new THREE.Vector3(...dens.origin)), gridSize: uniform(new THREE.Vector3(...dens.size)),
    densMax: uniform(dens.densMax * 1.4), marchLen: uniform(dens.ext * 0.55),
    furrow: uniform(sp0.bark.furrow), plates: uniform(sp0.bark.plates), upper: uniform(sp0.bark.upper), barkKind: uniform(barkCodeOf(desc, U)),
    leafTint: uniform(new THREE.Vector3(...avgTint('leaf'))), barkTint: uniform(new THREE.Vector3(...avgTint('bark'))),
    cardSize: uniform(sp0.cards.size * desc.K.leafSize),
    rings: uniform(sp0.bark.rings ?? 0), ringFreq: uniform(sp0.bark.ringFreq ?? 4), gloss: uniform(sp0.gloss ?? 0), green: uniform(sp0.greenStem ?? 0),
    impC: uniform(impC), impR: uniform(impR), frames: uniform(IMP_FRAMES), frameRes: uniform(res / IMP_FRAMES), impA: impA.texture, impB: impB.texture,
  };
  yield; GROVE_BUILD.at = 'shaders';
  const mats = shaders.shared(PU, U, leafAtlas(THREE).tex, opts.svc);   /* the first variant only builds the four node graphs (and paints the leaf atlas) */
  const tris = l => (geo[l].bark.index.count + geo[l].leaf.index.count + geo[l].blade.index.count) / 3;
  const S0 = fromBake ? B.st : null;
  return {
    desc, G, cards, blades, geo, dens, PU, U, mats, impA, impB, H, impC, impR, baked: false, noFar, instances: [], fromBake, fastBake: fromBake,
    stats: { nodes: S0 ? S0.nodes : G.n, cards: S0 ? S0.cards : cards.length, blades: S0 ? S0.blades : blades.length, tris0: tris(0), tris1: tris(1), barkTris0: geo[0].bark.index.count / 3, leafTris0: geo[0].leaf.index.count / 3, bladeTris0: geo[0].blade.index.count / 3,
      growMs: +growMs.toFixed(1), meshMs: +(t2 - t1).toFixed(1), densityMs: +(t3 - t2).toFixed(1), totalMs: +(t3 - t0).toFixed(1), grid: [dens.tex.image.width, dens.tex.image.height, dens.tex.image.depth], ...(fromBake ? { fromBake: true } : {}) },
  };
}

// bake the hemi-octahedral impostor atlas: NÃ—N orthographic views, two passes (surface data, normal + depth)
function bakeProto(THREE, renderer, P, U) { runSteps(bakeProtoSteps(THREE, renderer, P, U, false)); }
/*
 * AN UNSLICED BAKE DREW NOTHING: three r187 builds a render pipeline asynchronously and skips a draw until it is ready, so a
 * bake made in one go drew its 128 views before its pipelines existed and kept an EMPTY far-card atlas; it then ran again once they were compiled.
 * EVERY BAKE ON A PAGE GOES THROUGH THE QUEUE (askBake): a small world's first cards (12 or fewer trees of a species, one tree) and every re-bake (the Bark row,
 * Crown smoothing) compile first, then take one row of 8 views a frame (two on a desktop card), as a forest's build does; they were 128 passes a variant in one go, every variant of every world in the same task. Until a
 * first card is in, the world draws its meshes there (P.baked); a re-bake draws beside the card that stands and is copied over it whole, so the old card shows until then.
 * ONE LIST FOR THE PAGE: a variant once however many worlds share it, one at a time, so one pair of 4x scratch targets. Asked for again while it bakes: that bake is dropped and starts over, once. A first card goes before
 * the trees still being built (it was baked on the spot), a re-bake after them; a first card is read back once in (farCardEmpty) and baked again when it holds nothing, three times at most. ?bakewarm=0: in one go, the old way
 */
const BAKE_WARM = !/[?&]bakewarm=0(&|$)/.test(globalThis.location?.search ?? '');
const REBAKE = (ONE_STATE.queue.rebake ??= { list: new Map(), cur: null, job: null, asked: 0, baked: 0, restarts: 0, rows: 0, get busy() { return !!this.cur || this.list.size > 0 || this.rows > 0; } });
const queued = (renderer) => BAKE_WARM && !!renderer?.compileAsync && typeof globalThis.requestAnimationFrame === 'function';
async function farCardEmpty(renderer, P) {
  const rt = P.impA, N = IMP_FRAMES, fr = Math.floor(rt.width / N), at = Math.floor(N / 2) * fr;
  try { const px = await Promise.race([renderer.readRenderTargetPixelsAsync(rt, at, at, fr, fr), new Promise((ok) => setTimeout(() => ok(new Uint8Array(4)), 4000))]); for (let i = 3; i < px.length; i += 4) if (px[i] > 8) return false; return true; } catch { return false; }
}
function askBake(THREE, renderer, P0, U) {
  const P = P0.joined?.P ?? P0, R = REBAKE; if (P.gone || P.noFar || P.crownWhole) return; if (!queued(renderer)) { bakeProto(THREE, renderer, P, U); return; }
  const had = R.list.get(P); if (had) { had.U = U; return; }
  R.asked++; if (R.cur?.P === P) R.cur.stale = true; if (!P.baked) { P.stats.farTries = 0.5; P.stats.farEmpty = undefined; } R.list.set(P, { THREE, renderer, U });   /* farTries > 0 with farEmpty unset: this card is on its way (far-bake.js groveBusy waits for it) */
  if (!R.job) { const job = R.job = { gen: bakeList(), prio: () => (R.cur?.first || [...R.list.keys()].some((p) => !p.baked) ? 2 * MID : 1e6), done: () => { if (R.job === job) R.job = null; } }; GROVE_BUILD.jobs.push(job); } kickBuild();
}
/*
 * ANOTHER BAKE'S ROWS IN THE SAME QUEUE: each step a function of at most 8 render passes, taken one a frame (two on a desktop card) with the grove's own rows,
 * never beside them. steps: an iterable, read as it goes (a step added while it runs is taken); first: before the trees still being built. -> a promise, when every step has run. No page frames (node): at once
 */
export function queueRows(steps, { first = false } = {}) {
  const run = (f) => { try { f(); } catch (e) { console.warn('bake row', e?.message ?? e); } }; if (typeof globalThis.requestAnimationFrame !== 'function' || !BAKE_WARM) { for (const f of steps) run(f); return Promise.resolve(); }
  return new Promise((done) => { REBAKE.rows++; GROVE_BUILD.jobs.push({ gen: (function* () { for (const f of steps) { yield BAKE_ROW; GROVE_BUILD.rows = (GROVE_BUILD.rows ?? 0) + 1; run(f); REBAKE.baked++; } })(), prio: () => (first ? 2 * MID : 1e6), done: () => { REBAKE.rows--; done(); } }); kickBuild(); });
}
function* bakeList() {
  const R = REBAKE;
  while (R.list.size) {
    const P = [...R.list.keys()].find((p) => !p.baked) ?? R.list.keys().next().value, e = R.list.get(P); R.list.delete(P); if (P.gone || P.crownWhole) { P.stats.farEmpty ??= false; continue; }
    const cur = R.cur = { P, stale: false, first: !P.baked }, st = P.stats;
    try {
      for (let k = 1; k <= (cur.first ? 4 : 1) && !cur.stale && !P.gone; k++) {
        const gen = bakeProtoSteps(e.THREE, e.renderer, P, e.U, true); let r = null; if (cur.first) st.farTries = k;
        try { for (r = gen.next(); !r.done; r = gen.next()) { yield r.value; if (cur.stale || P.gone) break; } } finally { if (!r?.done) gen.return(); }
        if (!r.done) { if (cur.stale) R.restarts++; break; }
        if (cur.first && !P.baked) { st.farEmpty = true; console.warn('grove: a far card given up, its pipeline never came'); break; }
        R.baked++; if (!cur.first) break;
        let empty = false; yield farCardEmpty(e.renderer, P).then((x) => { empty = x; }); if (P.gone || cur.stale) break; if (!empty) { st.farEmpty = false; break; } if (k === 4) st.farEmpty = true;
      }
    } catch (err) { console.warn('grove: far card bake', err?.message ?? err); st.farEmpty ??= true; } finally { R.cur = null; }
    if (P.gone) st.farEmpty ??= true; yield;
  }
}
/* the Bark row and its sliders: */
const PRESS = (ONE_STATE.press ??= (() => { const S = { down: false, wait: new Set() }, on = globalThis.addEventListener?.bind(globalThis), up = () => { if (!S.down) return; S.down = false; const W = [...S.wait]; S.wait.clear(); for (const f of W) f(); }, o = { capture: true, passive: true };
  if (on && typeof document !== 'undefined') { on('pointerdown', () => { S.down = true; }, o); on('pointerup', up, o); on('pointercancel', up, o); on('blur', up); on('pointermove', (e) => { if (S.down && e.buttons === 0) up(); }, o); } return S; })());
const letGo = (f, ms = 250) => { let t = 0; const ask = () => { clearTimeout(t); if (PRESS.down) { PRESS.wait.add(ask); return; } t = setTimeout(() => (PRESS.down ? ask() : f()), ms); }; ask.cancel = () => { clearTimeout(t); PRESS.wait.delete(ask); }; return ask; };
// sliced (a forest's build): the pipelines compile first off the frame (compileAsync: the bake materials are opaque), then a row of views a step; the renderer's state
// is set and put back around every row, since the page renders its own frames between them (the atlas keeps what was drawn: no clear after a mode's first row)
function* bakeProtoSteps(THREE, renderer, P, U, sliced) {
  const t0 = performance.now(), N = IMP_FRAMES, res = P.impA.width, fr = res / N;
  const scene = new THREE.Scene(), inst = (geo) => {
    const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; for (const [k, v] of Object.entries(geo.attributes)) g.setAttribute(k, v);
    g.setAttribute('iPos', new THREE.InstancedBufferAttribute(new Float32Array([0, 0, 0, 0]), 4)); g.setAttribute('pscale', new THREE.InstancedBufferAttribute(new Float32Array([1, 0, 1, 0]), 4)); g.instanceCount = 1; return g;
  };
  const parts = [['bark', 'bark'], ['leaf', 'leaves'], ['blade', 'blades']].filter(([g]) => P.geo[0][g].index.count)
    .map(([g, m]) => { const mesh = tagMesh(new THREE.Mesh(inst(P.geo[0][g]), P.mats[m]), P, U); mesh.frustumCulled = false; mesh.userData.lodBakeKind = 0; scene.add(mesh); return mesh; });
  const R = P.impR, cam = new THREE.OrthographicCamera(-R, R, R, -R, 0.01, R * 4);
  let prev = null;
  const enter = (mode, rt) => {
    prev = { rt: renderer.getRenderTarget(), auto: renderer.autoClear, mode: U.bakeMode.value, wind: U.wind.value, clear: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha() };
    U.wind.value = 0; renderer.autoClear = false; renderer.setClearColor(0x000000, 0); U.bakeMode.value = mode; renderer.setRenderTarget(rt);
  };
  const leave = () => { renderer.setRenderTarget(prev.rt); renderer.autoClear = prev.auto; renderer.setClearColor(prev.clear, prev.alpha); U.bakeMode.value = prev.mode; U.wind.value = prev.wind; prev = null; };
  /*
 * the atlases are baked into 4x MSAA targets (alpha to coverage at leaf edges),
 * then the resolved pictures are copied into plain targets with no depth and the MSAA ones destroyed; a later re-bake makes fresh MSAA scratch and copies into the plain ones it keeps.
 * ?impmsaa=keep (or globalThis.__keepImpMsaa) keeps the old way.
 */
  const lean = !!renderer.copyTextureToTexture && !globalThis.__keepImpMsaa && !/[?&]impmsaa=keep(&|$)/.test(globalThis.location?.search ?? '');
  const msaaRT = (src) => { const rt = new THREE.RenderTarget(res, res, { type: THREE.UnsignedByteType, depthBuffer: true, samples: 4 }); rt.texture.minFilter = rt.texture.magFilter = THREE.LinearFilter; rt.texture.generateMipmaps = false; rt.texture.name = src.texture.name; renderer.initRenderTarget?.(rt); return rt; };   /* initialised, so its pipelines know the depth format */
  const tgt = { impA: !lean || P.impA.samples ? P.impA : msaaRT(P.impA), impB: !lean || P.impB.samples ? P.impB : msaaRT(P.impB) };
  let done = false;
  try {
  if (sliced && renderer.compileAsync) {
    /*
 * two of these compiles ran at once (a re-bake
 * gives up waiting after 4 s and the next variant starts its own); r187 keeps one precompilation state on the renderer, so the second's end found it null. One compile at a time on the page
 * (ONE_STATE.compiling), each waited for before the next starts, at most 6 s
 */
    GROVE_BUILD.at = 'compile'; for (const rt of [tgt.impA, tgt.impB]) { const tw = performance.now(); while (ONE_STATE.compiling && performance.now() - tw < 6000) yield ONE_STATE.compiling; let p = null; try { p = budgetedCompile(renderer, scene, cam, undefined, { target: rt, mrt: null, name: 'grove impostor', wrap: (f) => { enter(1, rt); try { return f(); } finally { leave(); } } }); } catch (e) { p = null; }
      if (p) { const q = Promise.race([Promise.resolve(p).catch(() => 0), new Promise((ok) => setTimeout(ok, 6000))]).then(() => { if (ONE_STATE.compiling === q) ONE_STATE.compiling = null; }); ONE_STATE.compiling = q; yield q; } }
  }
  for (const [mode, rt] of [[1, tgt.impA], [2, tgt.impB]]) {
    if (sliced) yield BAKE_ROW; enter(mode, rt); renderer.clear();
    for (let j = 0, miss = 0; j < N; j++) {
      let whole = true; if (sliced && (j > 0 || miss)) { leave(); yield BAKE_ROW; enter(mode, rt); }   /* a row of 8 views a step for a variant from the scene bake too; it has no CPU build left to spread) */
      GROVE_BUILD.at = 'bake'; GROVE_BUILD.rows = (GROVE_BUILD.rows ?? 0) + 1;
      for (let i = 0; i < N; i++) {
      const e = [i / (N - 1) * 2 - 1, j / (N - 1) * 2 - 1], x = (e[0] + e[1]) / 2, z = (e[0] - e[1]) / 2;
      const d = new THREE.Vector3(x, 1 - Math.abs(x) - Math.abs(z), z).normalize();
      const r = new THREE.Vector3(0, 1, 0).cross(d).normalize(), u = new THREE.Vector3().crossVectors(d, r);
      cam.position.copy(P.impC).addScaledVector(d, R * 2);
      cam.matrixAutoUpdate = false; cam.matrixWorld.makeBasis(r, u, d).setPosition(cam.position); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
      cam.updateProjectionMatrix();
      U.bakeDir.value.copy(d);
      rt.viewport.set(i * fr, j * fr, fr, fr);
      if (!reallyDrawn(renderer, () => renderer.render(scene, cam), parts.length)) whole = false;
      }
      /* a row the no-stall layer left a draw out of (its pipeline still being made) is drawn again next frame; one that never comes gives the card up: no far card, the tree keeps its meshes */
      if (sliced && !whole) { if (++miss > MISS_MAX) { P.stats.farEmpty ??= true; P.stats.farLeftOut = miss; return; } j--; } else miss = 0;
    }
    rt.viewport.set(0, 0, res, res);
    leave();
  }
  done = true;
  } finally {
    if (prev) leave(); for (const m of parts) m.geometry.dispose();
    if (lean) for (const k of ['impA', 'impB']) {
      const src = tgt[k]; if (!src.samples) continue;
      if (!done) { if (src !== P[k]) src.dispose(); continue; }   /* a bake cut short: the first one keeps its MSAA target (as before), a re-bake drops its scratch */
      let dst = src === P[k] ? null : P[k];
      if (!dst) { dst = new THREE.RenderTarget(res, res, { type: THREE.UnsignedByteType, depthBuffer: false, samples: 0 }); dst.texture.minFilter = dst.texture.magFilter = THREE.LinearFilter; dst.texture.generateMipmaps = false; dst.texture.name = src.texture.name; renderer.initRenderTarget?.(dst); }
      renderer.copyTextureToTexture(src.texture, dst.texture);
      if (src === P[k]) { P[k] = dst; P.PU[k] = dst.texture; }
      src.dispose();
    }
  }
  P.baked = true; P.stats.bakeMs = +(performance.now() - t0).toFixed(1);
}

// ---------------------------------------------------------------- the runtime: protos, instances, LOD, wind
const shaderCache = ONE_STATE.shaders;   /* one set of grove materials for every copy of this module */
// switch sizes in the LOD service's terms (level i drawn while the bound covers â‰¤ maxPixels, px = 2rÂ·projScale/d) for
// this set's distance knobs: d / sizeK crossing lodMid / lodFar becomes 2Â·impRÂ·proj / (lod Â· sizeK) at scale 1
function protoPixels(P, K, { height = 1080, fov = 45 } = {}) {
  const proj = height / 2 / Math.tan(fov * Math.PI / 360);
  const sizeK = Math.max(P.H / 15, 0.3) * (P.desc.lodScale ?? 1), px = d => Math.round(2 * P.impR * proj / (d * sizeK));
  return { mid: px(K.lodMid), far: px(K.lodFar) };
}

// under the shared LOD service (service: { lod, height, fov }): every grown variant registers one kind per part (bark, leaves, blades) with the same bound and switch sizes, so the cull picks the same level for all of a plant's parts. Our impostor is the last mesh level of the leaves' kind (it lights with our model; the service's bakes albedo only); the other parts get an invisible stub there. Thin plants without an impostor fade out instead, gone where our own fade band ends (the service's fade starts sooner: it spans farFade Ã— in screen size). THE SOLID BARK'S ATTRIBUTES: the shared bark's slot values and the open sky from the density grid, per vertex, so one material draws every variant (solidBark above). The positions, normals, bark coordinates and index are the near level's own (shared, not copied). sig() is the values' key: a world's colours or knobs that change write them again.
const solidSig = (P) => { const U = P.U, PU = P.PU, c = (k) => U[k].value; return [c('bark').getHex(), c('barkUpper').getHex(), c('mossCol').getHex(), c('leafLit').getHex(), c('barkContrast'), c('moss'), c('glow'), c('ambient'), PU.green.value, PU.barkKind.value, PU.barkTint.value.x, PU.barkTint.value.y, PU.barkTint.value.z].join(','); };
/* the saved clusters' key (meshlet-cache.js): everything that makes this bark, its shape (groveBakeKey: species, seed, knobs, code), the slot values (solidSig) and a sample of the sky values, since the clusters carry the vertex attributes */
function solidClusterKey(P, g) {
  const a = g.attributes.sbA.array; let h = 2166136261; const f = new Float32Array(1), u = new Uint32Array(f.buffer);
  for (let i = 3; i < a.length; i += 44) { f[0] = a[i]; h = Math.imul(h ^ u[0], 16777619); }
  return `grove|${groveBakeKey(P.desc)}|${solidSig(P)}|${(h >>> 0).toString(36)}|b2${P.PU.barkKind.value >= BARK_SLICES ? '|r' + Math.floor(P.PU.barkKind.value / BARK_SLICES) : ''}`;
}
function solidBarkGeometry(THREE, P, into = null) {
  const src = P.geo[0].bark, pos = src.attributes.position, nrm = src.attributes.normal, n = pos.count, U = P.U, PU = P.PU, H = PU.H.value;
  const g = into ?? new THREE.BufferGeometry();
  if (!into) { for (const k of ['position', 'normal', 'buv']) if (src.attributes[k]) g.setAttribute(k, src.attributes[k]); g.setIndex(src.index); g.boundingSphere = src.boundingSphere?.clone() ?? null; if (!g.boundingSphere) g.computeBoundingSphere(); g.userData.groveSolid = true; }
  const arr = (k) => g.attributes[k]?.array?.length === n * 4 ? g.attributes[k].array : new Float32Array(n * 4);
  const A = arr('sbA'), B = arr('sbB'), Cm = arr('sbC'), D = arr('sbD'), E = arr('sbE');
  const bark = U.bark.value, up = U.barkUpper.value, tint = PU.barkTint.value, upper = PU.upper.value, moss = U.mossCol.value, leafLit = U.leafLit.value;
  const kind = PU.barkKind?.value ?? BARK_SLICES - 1, furrow = PU.furrow.value, plates = PU.plates.value, contrast = U.barkContrast.value, mossAmt = U.moss.value, glow = U.glow.value, rings = PU.rings.value, ringFreq = PU.ringFreq.value, ambient = U.ambient.value, green = PU.green.value;
  // the open sky (density grid G channel), trilinear, at the vertex: the shared bark's skyVis
  const img = P.dens.tex.image, gd = img.data, nx = img.width, ny = img.height, nz = img.depth, o = PU.gridOrigin.value, sz = PU.gridSize.value;
  const at = (i, j, k) => gd[(((Math.min(nz - 1, Math.max(0, k)) * ny + Math.min(ny - 1, Math.max(0, j))) * nx + Math.min(nx - 1, Math.max(0, i))) * 4) + 1] / 255;
  const sky = (x, y, z) => { const fx = (x - o.x) / sz.x * nx - 0.5, fy = (y - o.y) / sz.y * ny - 0.5, fz = (z - o.z) / sz.z * nz - 0.5, i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz), u = fx - i, v = fy - j, w = fz - k;
    const l = (a, b, t) => a + (b - a) * t; return l(l(l(at(i, j, k), at(i + 1, j, k), u), l(at(i, j + 1, k), at(i + 1, j + 1, k), u), v), l(l(at(i, j, k + 1), at(i + 1, j, k + 1), u), l(at(i, j + 1, k + 1), at(i + 1, j + 1, k + 1), u), v), w); };
  const nests = P.desc?.nests?.length ? P.desc.nests : null;
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), yN = y / H, t = Math.min(1, Math.max(0, (yN - upper) / 0.12)), s = t * t * (3 - 2 * t), o4 = i * 4;
    A[o4] = (bark.r + (up.r - bark.r) * s) * tint.x; A[o4 + 1] = (bark.g + (up.g - bark.g) * s) * tint.y; A[o4 + 2] = (bark.b + (up.b - bark.b) * s) * tint.z; A[o4 + 3] = sky(x, y, z);
    B[o4] = furrow; B[o4 + 1] = plates + 4 * kind; B[o4 + 2] = contrast; B[o4 + 3] = mossAmt;
    Cm[o4] = moss.r; Cm[o4 + 1] = moss.g; Cm[o4 + 2] = moss.b; Cm[o4 + 3] = glow;
    D[o4] = rings; D[o4 + 1] = ringFreq; D[o4 + 2] = ambient; D[o4 + 3] = yN;
    E[o4] = leafLit.r * 0.75; E[o4 + 1] = leafLit.g * 0.75; E[o4 + 2] = leafLit.b * 0.75; E[o4 + 3] = green;
    if (nests) for (const q of nests) { const dx = x - q[0], dz = z - q[2], dy = y - q[1]; if (dy < 0.15 && dy > -q[4] - 0.1 && dx * dx + dz * dz < q[3] * q[3] * 2.6) { const nc = U.nest.value; A[o4] = nc.r; A[o4 + 1] = nc.g; A[o4 + 2] = nc.b; B[o4] = 0.05; B[o4 + 3] = 0; break; } }   /* a bee nest's comb (desc.nests: x, y, z, radius, length), dark and smooth, no moss */
  }
  for (const [k, a] of [['sbA', A], ['sbB', B], ['sbC', Cm], ['sbD', D], ['sbE', E]]) { if (g.attributes[k]?.array === a) g.attributes[k].needsUpdate = true; else g.setAttribute(k, new THREE.BufferAttribute(a, 4)); }
  void nrm; return g;
}
/* a grown prototype's solid bark geometry and the shared solid material, for the WGSL size in Node */
export const solidBarkMaterial = (TSL) => shaderCache.get(TSL)?.solidBark() ?? null;
export function groveSolidBark(THREE, TSL, P) { return { geometry: solidBarkGeometry(THREE, P), material: shaderCache.get(TSL)?.solidBark() ?? null }; }

/*
 * THE BAKED CROWN. One mesh a variant: the bark (solidBarkGeometry's vertices and the five solid attributes) then the leaf clusters (leaf-crown.js) of the near level's cards, in the same
 * attributes, so the one solid bark material draws it: a leaf vertex carries its colour in sbA (sunlit mix by the open sky, a hashed spread), no furrow or moss (sbB zero), the glow and ambient of the bark. Steps: slices of cards.
 */
function skyOf(P) {
  const PU = P.PU, img = P.dens.tex.image, gd = img.data, nx = img.width, ny = img.height, nz = img.depth, o = PU.gridOrigin.value, sz = PU.gridSize.value;
  const at = (i, j, k) => gd[(((Math.min(nz - 1, Math.max(0, k)) * ny + Math.min(ny - 1, Math.max(0, j))) * nx + Math.min(nx - 1, Math.max(0, i))) * 4) + 1] / 255;
  return (x, y, z) => { const fx = (x - o.x) / sz.x * nx - 0.5, fy = (y - o.y) / sz.y * ny - 0.5, fz = (z - o.z) / sz.z * nz - 0.5, i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz), u = fx - i, v = fy - j, w = fz - k;
    const l = (a, b, t) => a + (b - a) * t; return l(l(l(at(i, j, k), at(i + 1, j, k), u), l(at(i, j + 1, k), at(i + 1, j + 1, k), u), v), l(l(at(i, j, k + 1), at(i + 1, j, k + 1), u), l(at(i, j + 1, k + 1), at(i + 1, j + 1, k + 1), u), v), w); };
}
function fillCrownColours(P, g, nb, lean = false) { runSteps(fillCrownColoursSteps(P, g, nb, lean)); }
/* the crown's colours in steps (due), a 600k-vertex crown was one 300 ms step */
function* fillCrownColoursSteps(P, g, nb, lean = false) {
  const A = g.attributes.sbA.array, lean0 = lean ? nb : 0, B = lean ? null : g.attributes.sbB.array, Cm = lean ? null : g.attributes.sbC.array, D = lean ? null : g.attributes.sbD.array, E = lean ? null : g.attributes.sbE.array, pos = g.attributes.position.array, rid = P.crown.rid, N = pos.length / 3 + lean0;   /* lean (a wood's crown): leaves only, from vertex 0, sbA alone (w: the sky occlusion) */
  const U = P.U, PU = P.PU, leaf = U.leaf.value, lit = U.leafLit.value, glow = U.glow.value, ambient = U.ambient.value, lt = PU.leafTint?.value, tr = lt?.x ?? 1, tg = lt?.y ?? 1, tb = lt?.z ?? 1, sky = skyOf(P), H = PU.H.value;
  /*
 * each leaf its own colour within a narrow spread: the sun and open sky (young outer leaves lighter and yellower), the leaf's own number (a little warmer
 * or bluer, lighter or darker), a lighter base toward the stalk, and the odd one turned: about 2 in 100 yellowed, 1.5 in 100 browning at the tip (never a speckle: one leaf, one colour)
 */
  let pLk = -1, petal = false; const PETAL = kindId('petal'), uvL = lean && P.crown.family !== 'blossom' && P.crown.twig == null && P.crown.cut == null ? g.attributes.uv?.array : null, ROW = uvL ? crownKind(P.crown.form, P.crown.family) : 0;
  const lk = P.crown.lk, lv = P.crown.lv, bloom = U.bloom?.value ?? 0, flw = U.flower.value;
  for (let i = nb; i < N; i++) {
    if (((i - nb) & 4095) === 4095 && due()) yield;
    const o4 = (i - lean0) * 4, pi = (i - lean0) * 3, y = pos[pi + 1], s = sky(pos[pi], y, pos[pi + 2]), t = Math.min(1, Math.max(0, (s - 0.12) / 0.7)), tt = t * t * (3 - 2 * t), r = rid[i], hv = 0.8 + 0.4 * ((r * 13.7) % 1), lerp = lk ? 0.45 + 0.5 * tt : 0.3 + 0.6 * tt, lift = lk ? 1.1 : 1;   /* solid leaves get no light through them (the cards do): a little lighter */
    let cr = (leaf.r + (lit.r - leaf.r) * lerp) * tr * hv * lift, cg = (leaf.g + (lit.g - leaf.g) * lerp) * tg * hv * lift, cb = (leaf.b + (lit.b - leaf.b) * lerp) * tb * hv * lift * (0.92 + 0.16 * ((r * 7.3) % 1));
    if (lk) {
      const h = lk[i], v = lv[i], warm = (h * 7.13) % 1 - 0.5, base = 1 + 0.08 * Math.max(0, 1 - v * 3), yl = (tt * 0.06 + warm * 0.08);
      cr *= base * (1 + yl * 1.6); cg *= base * (1 + yl * 0.5); cb *= base * (1 - yl * 1.2);
      const L = (cr * 0.3 + cg * 0.59 + cb * 0.11);
      if (h < 0.02) { const k = 0.65; cr += (L * 1.9 - cr) * k; cg += (L * 1.45 - cg) * k; cb += (L * 0.25 - cb) * k; }
      else if (h < 0.035) { const k = 0.5 * Math.min(1, Math.max(0, (v - 0.35) / 0.4)); cr += (L * 1.5 - cr) * k; cg += (L * 0.95 - cg) * k; cb += (L * 0.45 - cb) * k; }
    }
    if (lk && lk[i] !== pLk) { pLk = lk[i]; petal = bloom > 0 && ((pLk * 37.13) % 1) < bloom * (0.55 + 0.9 * tt); }
    if (P.crown.family === 'blossom' || TWIGS[P.crown.twig]?.kind === 'flower') {   /* petals: the Blossom colour, each cluster a little paler or pinker */
      const h = lk[i], pk = (h * 7.13) % 1, v = 0.9 + 0.1 * tt + 0.08 * ((h * 13.7) % 1 - 0.5); cr = flw.r * v; cg = flw.g * v * (1 - 0.16 * pk); cb = flw.b * v * (1 - 0.09 * pk);
    } else if (petal) { const k = (0.78 + 0.32 * tt) * lift; cr = flw.r * k; cg = flw.g * k; cb = flw.b * k; }   /* a crown in bloom, the flowers on the sunlit outside first (one leaf, one colour) */
    A[o4] = cr; A[o4 + 1] = cg; A[o4 + 2] = cb; A[o4 + 3] = s; if (lean) { A[o4 + 3] = 1 - ambient * (1 - s); if (uvL) { const q = (i - lean0) * 2, was = Math.floor(Math.floor((uvL[q] + 2) / 4) / 2); uvL[q] += 8 * ((petal ? PETAL : ROW) - was); } continue; }
    B[o4] = 0; B[o4 + 1] = 0; if (P.crown.lu) { const c = leafCode(petal && P.crown.family !== 'blossom' ? PETAL : P.crown.kind, i >= P.crown.front, P.crown.lu[i], lv[i], lk[i]); B[o4] = c[0]; B[o4 + 1] = c[1]; } B[o4 + 2] = 0; B[o4 + 3] = 0; Cm[o4] = 0; Cm[o4 + 1] = 0; Cm[o4 + 2] = 0; Cm[o4 + 3] = glow; D[o4] = 0; D[o4 + 1] = 0; D[o4 + 2] = ambient; D[o4 + 3] = y / H; E[o4] = 0; E[o4 + 1] = 0; E[o4 + 2] = 0; E[o4 + 3] = 0;
  }
  if (uvL) g.attributes.uv.needsUpdate = true;
  for (const k of lean ? ['sbA'] : ['sbA', 'sbB', 'sbC', 'sbD', 'sbE']) g.attributes[k].needsUpdate = true;
}
/** a crown's own material: petals, cut needles, else leaves */
const crownMat = (shaders, P) => (!leafNew(P) ? shaders.crownLeaf : P.crown.twig ? shaders.crownTwig : P.crown.family === 'blossom' ? shaders.crownPetal : P.crown.cut === 'needles' ? shaders.crownNeedle : P.crown.cut === 'spray' ? shaders.crownShoot : shaders.crownLeaf)(P.U.glow?.value ?? 0, P.U.ambient?.value ?? 0.75, P.U.stage ?? 1, P.crown.twig && leafNew(P) ? P.crown.twig : leafNew(P), !!P.crown.two);
export const __crownMat = crownMat;
function* crownGeometrySteps(THREE, P, o = {}) {
  const src = P.geo[0].bark, lf = P.geo[0].leaf, LEAN = !!o.lean, gb = LEAN ? null : solidBarkGeometry(THREE, P), nb = src.attributes.position.count, bi = src.index.array; yield;   /* a lean crown never makes the bark's solid colours (it has no bark) */
  GROVE_BUILD.at = 'crown cards'; const Q0 = yield* cardsOfLeafGeometrySteps(lf.attributes.position.array, lf.index.array, lf.attributes.info.array, due); yield;
  GROVE_BUILD.at = 'crown inner'; const QI = CROWN_INNER > 0 ? yield* innerCardsSteps(src.attributes.position.array, bi, Q0, { frac: CROWN_INNER, normals: src.attributes.normal.array, ...(P.desc.roots[0]?.sp?.trunk?.reach?.boughs ? { clear: ((R) => [R.x, R.z, 0.075 * R.H, R.env.y0 + 0.35 * (R.env.y1 - R.env.y0)])(P.desc.roots[0]) } : null), ...(P.desc.roots[0]?.sp?.crown?.innerEdge ? { maxEdge: P.desc.roots[0].sp.crown.innerEdge } : null) }, due) : null, Q = QI && QI.n ? joinCards(Q0, QI) : Q0; yield;
  /*
 * the species' own leaf form (leaf-crown.js FORMS by the grove leaf tile) and its triangle target (?beechtris=N still overrides); the variants differ in size (a holed
 * leaf, a spray of another count), so the arrays are made for the largest and trimmed; lk and lv carry each leaf's number and the place along it to the colours
 */
  /*
 * the jungle's crown spends its leaves where the sky sees them. Each card's weight is its share of open sky (the density grid, as the colours use it); the keep order is the card's number over
 * that weight, so the dark interior (sprays set on the inner wood, tip cards deep in the crown) goes first and the outer shell keeps its leaves; the kept ones grow by the cover the weights give (Q.eff). ?leancrown=0 the old plan.
 */
  if (LEAN_JUNGLE && P.desc.jungle && P.dens?.tex?.image) {
    const sk = skyOf(P), key = new Float32Array(Q.n); let eff = 0;
    for (let i = 0; i < Q.n; i++) { const o = sk(Q.at[i * 3], Q.at[i * 3 + 1], Q.at[i * 3 + 2]), t = Math.min(1, Math.max(0, (o - 0.1) / 0.4)), w = 0.3 + 0.7 * t * t * (3 - 2 * t); key[i] = Q.rnd[i] / w; eff += w; if ((i & 8191) === 8191 && due()) yield; }
    Q.key = key; Q.eff = eff;
  }
  GROVE_BUILD.at = 'crown plan'; let T = leafTemplates({ leaf: P.desc.roots[0]?.sp?.crownLeaf ?? P.desc.roots[0]?.sp?.leaf ?? P.desc.roots[0]?.species, sides: CROWN_SIDES, lean: LEAN_JUNGLE && !!P.desc.jungle }), target0 = Math.round(crownTarget(T) * (o.share ?? 1) * (twoFaced(T) && globalThis.__deviceBudget?.small ? 0.5 : 1)), target = o.capTris ? Math.min(target0, Math.floor(o.capTris / (twoFaced(T) ? 2 : 1))) : target0; let plan; const two = !!(o.lone && LEAF.on && !LEAN && twoFaced(T) && !T.twig && !T.cut && T.family !== 'blossom'), doubled = twoFaced(T) && !two;
  if (o.lone && LEAF.on && !LEAN && T.plain && !T.core && !globalThis.__deviceBudget?.small) { const mean = (V) => V.reduce((a, v) => a + v.tris, 0) / V.length, keep = Math.min(Q.n, Math.floor(target / mean(T.variants))); for (const fine of [8, 7, 6, 5]) { if (fine <= T.plain) break; const N = leafTemplates({ leaf: P.desc.roots[0]?.sp?.crownLeaf ?? P.desc.roots[0]?.sp?.leaf ?? P.desc.roots[0]?.species, sides: CROWN_SIDES, lean: LEAN_JUNGLE && !!P.desc.jungle, fine }), need = keep * mean(N.variants); if (need <= 440000) { T = N; target = Math.ceil(need); break; } } }   /* a tree standing alone: the same sprays at the same size, each leaf with as many points round its edge as 440,000 faces a side allow (a full beech has 700,000) */
  if (T.core) { yield; const C = P.desc.roots[0]?.env?.clouds, open = C ? new Float32Array(Q.n) : skinOf(Q); if (C) for (let i = 0; i < Q.n; i++) { open[i] = cloudAt(C, Q.at[i * 3], Q.at[i * 3 + 1], Q.at[i * 3 + 2]) + 0.12 * Q.rnd[i]; if ((i & 1023) === 1023 && due()) yield; } yield; if (T.core.low) for (let i = 0; i < Q.n; i++) if (Q.at[i * 3 + 1] < T.core.low) open[i] = 9 + Math.max(0, T.core.low - Q.at[i * 3 + 1]);   /* what hangs within reach of the eye wears the real leaf, inside or not: from under a tree one looks at its inside */ plan = corePlan(Q, T, target, open, C ? T.core.heart : undefined); } else plan = crownPlan(Q, T, target);   /* a whole wood's crown within the meshlet route's one-slice size (oak 720 k and stone pine 640 k with backs were refused there) */   /* on a small card the backs come at today's memory: half the leaves, grown to keep the cover, each with its back */
  { const L = (globalThis.__crownPlans ??= []); L.push({ form: T.form, round: T.round ?? 0, sprays: Q.n, kept: plan.n, scale: +plan.scale?.toFixed?.(2), target }); if (L.length > 12) L.shift(); }
  const perV = Math.max(...T.variants.map((v) => v.pos.length / 3)), perI = Math.max(...T.variants.map((v) => v.idx.length)), cV = T.core ? Math.max(...T.core.variants.map((v) => v.pos.length / 3)) : 0, cI = T.core ? Math.max(...T.core.variants.map((v) => v.idx.length)) : 0, nl0 = (plan.nTwig ?? plan.n) * perV + (plan.nCore ?? 0) * cV, nil0 = (plan.nTwig ?? plan.n) * perI + (plan.nCore ?? 0) * cI, N0 = nb + nl0;   /* spread-ok: the few sprig variants of a leaf form (leafTemplates), never the crown's pieces */
  const pos0 = new Float32Array(N0 * 3), nrm0 = new Float32Array(N0 * 3), rid00 = new Float32Array(N0), lk00 = new Float32Array(N0), lv00 = new Float32Array(N0), lu00 = leafNew(P) ? new Float32Array(N0) : null, lidx0 = new Uint32Array(nil0);
  if (!LEAN) { pos0.set(src.attributes.position.array, 0); nrm0.set(src.attributes.normal.array, 0); }
  const out = { pos: pos0, nrm: nrm0, rid: rid00, lk: lk00, lv: lv00, lu: lu00, idx: lidx0 };
  let v0 = nb, i0 = 0; GROVE_BUILD.at = 'crown leaves';
  for (let c = 0; c < Q.n; c += 1500) { const r = leafCrownRange(Q, T, plan, out, c, Math.min(Q.n, c + 1500), v0, i0, 3); v0 = r[0]; i0 = r[1]; if (due()) yield; }
  let pos = pos0, nrm = nrm0, rid0 = rid00, lk0 = lk00, lv0 = lv00, lu0 = lu00, lidx = lidx0; const vFront = v0;   /* the front faces end here; the backs follow (withBacksSteps) */
  if (doubled) {   /* each leaf's back face, the same points, reversed, the normal flipped (rid, lk and lv copied: a back takes its front's colour) */
    GROVE_BUILD.at = 'crown backs'; const B = yield* withBacksSteps({ position: [pos.subarray(0, v0 * 3), 3], normal: [nrm.subarray(0, v0 * 3), 3], rid: [rid0.subarray(0, v0), 1], lk: [lk0.subarray(0, v0), 1], lv: [lv0.subarray(0, v0), 1], ...(lu0 ? { lu: [lu0.subarray(0, v0), 1] } : null) }, lidx.subarray(0, i0), nb, due);
    pos = B.cols.position[0]; nrm = B.cols.normal[0]; rid0 = B.cols.rid[0]; lk0 = B.cols.lk[0]; lv0 = B.cols.lv[0]; if (lu0) lu0 = B.cols.lu[0]; lidx = B.index instanceof Uint32Array ? B.index : Uint32Array.from(B.index); v0 = pos.length / 3; i0 = lidx.length; yield;
  }
  if (LEAN) {   /*
 * the lean crown, the leaves alone, made straight from the leaf vertices in steps (it was the whole crown, bark and five
 * colour columns, coloured, then cut down and coloured again: one 600 ms step a beech variant); the same geometry, byte for byte
 */
    GROVE_BUILD.at = 'crown lean'; const N = v0, ln = N - nb, nil = i0, inPlace = ln > 65535 && lidx instanceof Uint32Array && lidx.length === nil, lidx2 = inPlace ? lidx : new (ln > 65535 ? Uint32Array : Uint16Array)(nil); yield;   /* the backs' own index renumbered where it lies (a 7 MB array made here cost a 70 to 90 ms collection) */
    for (let k = 0; k < nil; k++) { lidx2[k] = lidx[k] - nb; if ((k & 32767) === 32767 && due()) yield; }
    const L = new THREE.BufferGeometry(); L.setAttribute('position', new THREE.BufferAttribute(pos.slice(nb * 3, N * 3), 3)); yield; L.setAttribute('normal', new THREE.BufferAttribute(nrm.slice(nb * 3, N * 3), 3)); yield; L.setAttribute('sbA', new THREE.BufferAttribute(new Float32Array(ln * 4), 4)); L.setIndex(new THREE.BufferAttribute(lidx2, 1)); yield;
    if (lu0) { const kind = crownKind(T.form, T.family), xy = new Float32Array(ln * 2); for (let i = 0; i < ln; i++) { const j = i + nb, c = leafCode(kind, j >= vFront, lu0[j], lv0[j], lk0[j]); xy[i * 2] = c[0]; xy[i * 2 + 1] = c[1]; if ((i & 16383) === 16383 && due()) yield; } L.setAttribute('uv', new THREE.BufferAttribute(xy, 2)); yield; }   /* in uv, which a meshlet cluster stores beside the position and the normal whether a mesh has one or not (meshlet-cluster-core.js): no extra byte there */
    const ridN = rid0.slice(0, N), lkN = lk0.slice(0, N); yield; P.crown = { nb, nl: ln, rid: ridN, lk: lkN, lv: lv0.slice(0, N), tris: nil / 3, leafTris: nil / 3, cards: Q0.n, inner: Q.n - Q0.n, sides: CROWN_SIDES, backs: twoFaced(T), kept: plan.n, scale: plan.scale, form: T.form, family: T.family, cut: T.cut ?? null, twig: T.twig ?? null, target, lean: true }; yield;
    GROVE_BUILD.at = 'crown colours'; yield* fillCrownColoursSteps(P, L, nb, true); yield; L.boundingSphere = yield* sphereSteps(THREE, L.attributes.position.array); L.userData.groveSolid = true; L.userData.groveCrown = true; if (T.family === 'needles') L.userData.foliageSizeErr = NEEDLE_SIZE_ERR; if (T.thin) L.userData.foliageThin = T.thin; if (twoFaced(T)) L.userData.backsFrom = vFront - nb;   /* where the back faces start, for the cluster build */
    return L;
  }
  const N = v0, nl = N - nb, nil = i0, rid = rid0.slice(0, N), idx = new (N > 65535 ? Uint32Array : Uint16Array)(bi.length + nil), buv = new Float32Array(N * 3);
  idx.set(bi, 0); idx.set(lidx.subarray(0, nil), bi.length); buv.set(src.attributes.buv.array, 0);
  GROVE_BUILD.at = 'crown whole'; yield; for (let i = nb; i < N; i++) buv[i * 3 + 2] = 1;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos.slice(0, N * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm.slice(0, N * 3), 3)); yield; g.setAttribute('buv', new THREE.BufferAttribute(buv, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  for (const k of ['sbA', 'sbB', 'sbC', 'sbD', 'sbE']) { yield; const a = new Float32Array(N * 4); a.set(gb.attributes[k].array, 0); g.setAttribute(k, new THREE.BufferAttribute(a, 4)); }
  P.crown = { nb, nl, rid, lk: lk0.slice(0, N), lv: lv0.slice(0, N), tris: idx.length / 3, leafTris: nil / 3, cards: Q0.n, inner: Q.n - Q0.n, sides: CROWN_SIDES, backs: doubled, two, kept: plan.n, scale: plan.scale, form: T.form, family: T.family, cut: T.cut ?? null, twig: T.twig ?? null, target, lu: lu0 ? lu0.slice(0, N) : null, front: vFront, kind: crownKind(T.form, T.family) }; yield;
  yield* fillCrownColoursSteps(P, g, nb); yield; g.boundingSphere = yield* sphereSteps(THREE, g.attributes.position.array); g.userData.groveSolid = true; g.userData.groveCrown = true; g.userData.groveLeafFrom = nb; if (T.family === 'needles') g.userData.foliageSizeErr = NEEDLE_SIZE_ERR;   /* the foliage levels thin the leaves only (the bark is simplified) */
  return g;
}
/* BufferGeometry.computeBoundingSphere in steps, the same sphere (the box's centre, the farthest point's distance) */
function* sphereSteps(THREE, a) {
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < a.length; i += 3) { if ((i % 196608) === 196605 && due()) yield; const x = a[i], y = a[i + 1], z = a[i + 2]; if (x < x0) x0 = x; if (y < y0) y0 = y; if (z < z0) z0 = z; if (x > x1) x1 = x; if (y > y1) y1 = y; if (z > z1) z1 = z; }
  const c = new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); let m = 0;
  for (let i = 0; i < a.length; i += 3) { if ((i % 196608) === 196605 && due()) yield; const dx = a[i] - c.x, dy = a[i + 1] - c.y, dz = a[i + 2] - c.z, d = dx * dx + dy * dy + dz * dz; if (d > m) m = d; }
  return new THREE.Sphere(c, Math.sqrt(m));
}
function recolourCrown(THREE, P, g) {
  if (P.crown.blades) { P.crown.recolour(g); return; }   /* the solid blade crown (bladeCrownSteps) */
  if (P.crown.lean) { fillCrownColours(P, g, P.crown.nb, true); return; }   /* the lean crown has no bark */
  const gb = solidBarkGeometry(THREE, P), nb = P.crown.nb;
  for (const k of ['sbA', 'sbB', 'sbC', 'sbD', 'sbE']) g.attributes[k].array.set(gb.attributes[k].array.subarray(0, nb * 4), 0);
  fillCrownColours(P, g, nb);
}

// the variants every world on one LOD service shares, by what makes them (createWorld buildSteps: join or grow)
const SHARED_KINDS = ONE_STATE.kinds;   /* a variant grown under one copy of this module is joined from the other */
const sharedKinds = (lod) => SHARED_KINDS.get(lod) ?? SHARED_KINDS.set(lod, new Map()).get(lod);
/* the shared variants on a service, for the draw checks: [{ key, refs, instances }] */
export const groveSharedList = (lod) => [...(SHARED_KINDS.get(lod) ?? new Map())].map(([key, E]) => ({ key, refs: E.refs?.size ?? 0, instances: [...(E.refs ?? [])].reduce((a, P) => a + (P.instances?.length ?? 0), 0) }));
/* the shared variants of a service (their protos) and a re-bake of one, for the probes */
globalThis.__groveVariants ??= (lod) => [...(SHARED_KINDS.get(lod) ?? new Map()).values()].map((E) => E.P).filter(Boolean);
globalThis.__groveRebake ??= (THREE, renderer, P) => bakeProto(THREE, renderer, P, P.worldU ?? P.U);
const sharedKey = (name, desc, colours, K, impostorRes, castSmall) => [name, desc.key, desc.noImpostor ? 1 : 0, desc.lodScale ?? 1, impostorRes ?? 0, castSmall ? 1 : 0, JSON.stringify(colours ?? null), JSON.stringify(K)].join('#');

/*
 * a variant whose bark waits for its clusters shows its leaves only when the bark can be drawn (a tree is never leaves without a trunk); fn runs at once for any other variant,
 * and after READY_WAIT_MS in any case (the meshlet path off or stuck). owner.cancelAdd (the variant left) ends the wait.
 */
/*
 * A PLACED TREE'S PLACE IS READ, NEVER KEPT.
 * web/build-add-make.js setGrow -> setPlace), and a variant's trees were listed ONCE while it registered: (a) the bark and leaf kinds that wait for the crown's clusters (whenSolidReady) were added seconds later
 * from that first list, at scale 0.02, after the grow had finished (nothing drawn until a move); (b) the one wind's rig (fields/wind.js createSwayRig) kept its own rest matrix from the same list and wrote it
 * over the crown's instance every frame, so a move reached the bark and never the crown. Now every late add lists the trees as they stand,
 * and world.placed() carries a changed place to every taker at once: the service's kinds, the solid kinds, the rig's rest pose, the near-crown list. ?treemove=0 the old way (a check)
 */
const TREE_MOVE = (() => { try { return new URLSearchParams(globalThis.location?.search ?? '').get('treemove') !== '0'; } catch { return true; } })();
const placeList = (P) => P.instances.map((it) => ({ x: it.x, y: it.y, z: it.z, scale: it.scale, yaw: it.yaw }));
const PLACED = { calls: 0, kinds: 0, solids: 0, rigs: 0, late: 0 }; globalThis.__grovePlaced = PLACED;
function placedProto(P) {
  if (!P || P.gone || P.hiddenW || !P.instances?.length) return;
  const K = P.joined?.P ?? P, list = placeList(P), ids = Object.hasOwn(P, 'ids') ? P.ids : null, sids = P.joined ? P.solidIds : P.ownSolidIds, n = list.length;
  K.kinds?.forEach((h, i) => { if (ids?.[i]?.length === n) { h.update(ids[i], list); PLACED.kinds++; } });
  if (!TREE_MOVE || !K.crownGate) K.solidKinds?.forEach((h, i) => { if (sids?.[i]?.length === n) { h.update?.(sids[i], list); PLACED.solids++; } });   /* a gated crown's slots are the near list's (crownGateRun) */
  if (!TREE_MOVE) return;
  if (P.rigTok != null && K.rig) { K.rig.move(P.rigTok, list); PLACED.rigs++; }
  const st = CGS.get(K.solidKinds?.[0]); if (st) st.sig = '';
}
const READY_WAIT_MS = 120000;
function whenSolidReady(P, owner, fn) {
  const g = P.solidGeo, H = () => globalThis.__meshlet;
  if (!P.solidKinds?.length || !g || H()?.ready?.(g)) return fn();
  const t0 = performance.now(), iv = setInterval(() => { if (owner.cancelAdd) { clearInterval(iv); return; } const h = H(); if (h?.ready?.(g) || performance.now() - t0 > READY_WAIT_MS || !h?.state?.().on || h.state().fellBack) { clearInterval(iv); fn(); } }, 250);
}
/*
 * THE EMPTY-LEVEL GATE. Every grove kind on the LOD service has a mesh per level (near, mid, far card), each an
 * indirect draw the CPU encodes every frame (and again in the shadow pass) whether the GPU cull put any tree in it or not: at a ground view 61 of 75 plant meshes of a 3-wood scene drew nothing. Once a frame,
 * per service, the gate runs the cull's own screen-size rule (cull.js: px = 2 r projScale / d x quality, x the budget's bias below the near band) on the CPU over each grove kind's instances (the service's
 * CPU copies of the places), with every margin widened (the frustum by the shadow margin + 2 m + 10 %, the switch points by the hysteresis x GATE_SAFE), and hides a level no tree in view can be on;
 * a level stays shown for the fade time and a little after its last tree left (the dithered hand-over still draws it). Nothing changes in what is drawn: only empty draws go. ?treegate=0 is the old path.
 */
const GATE_SAFE = 1.25, GATES = ONE_STATE.gates;
/* cull.js's budget bias eases in below the near switch (?biasstep=1 the old step); the gate copies the rule (cull.js biasedPx) */
const BIAS_STEP = (() => { try { return new URLSearchParams(globalThis.location?.search ?? '').get('biasstep') === '1'; } catch { return false; } })();
const gateOf = (lod) => GATES.get(lod) ?? GATES.set(lod, { kinds: new Map(), t: -1, cam: new Float64Array(20), stats: { kinds: 0, meshes: 0, shown: 0, ms: 0 } }).get(lod);
const gateAdd = (lod, h, levels) => { gateOf(lod).kinds.set(h, { h, stub: levels.map((lv) => !!lv.geometry.userData.stub), until: levels.map(() => 0) }); };
const gateDrop = (lod, h) => { GATES.get(lod)?.kinds.delete(h); };
let gateFr = null, gateM = null, gateV = null;
function gateRun(THREE, lod, camera, renderer) {
  const G = gateOf(lod), now = performance.now(); if (!G.kinds.size) return;
  const cu = lod.cull?.U, pos = lod.cull?.posArr, quat = lod.cull?.quatArr, K = lod.knobs ?? {};
  const off = globalThis.__noTreeGate || !camera || !cu || !pos || !quat || cu.force.value >= 0 || cu.solo.value >= 0 || cu.frustum.value < 0.5;
  if (!off) { const e = camera.matrixWorld.elements, c = G.cam; let same = now - G.t < 4; for (let k = 0; k < 16 && same; k++) if (c[k] !== e[k]) same = false; if (same) return; for (let k = 0; k < 16; k++) c[k] = e[k]; }
  G.t = now; const t0 = now;
  gateFr ??= new THREE.Frustum(); gateM ??= new THREE.Matrix4(); gateV ??= new THREE.Vector2();
  if (!off) { camera.updateMatrixWorld(); gateM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); gateFr.setFromProjectionMatrix(gateM, camera.coordinateSystem ?? THREE.WebGPUCoordinateSystem, revOf(camera)); }
  const h = renderer?.getDrawingBufferSize ? renderer.getDrawingBufferSize(gateV).y : 0, projScale = h > 0 && camera?.isPerspectiveCamera ? h / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) : cu?.projScale.value ?? 1;
  const cx = camera?.matrixWorld.elements[12] ?? 0, cy = camera?.matrixWorld.elements[13] ?? 0, cz = camera?.matrixWorld.elements[14] ?? 0, planes = gateFr.planes;
  const q = cu?.quality.value ?? 1, bias = cu?.bias.value ?? 1, hy = cu?.hyst.value ?? 0.12, sLo = (1 - hy) / GATE_SAFE, sHi = (1 + hy) * GATE_SAFE, margin = (cu?.margin.value ?? 0) + 2;
  const hold = ((K.fadeTime ?? 0.35) * 1.5 + 0.25) * 1000, need = [false, false, false, false];
  /* the cull's codeAt: 0 near, 1..3 the next levels by their switch points t (a level's maxPixels), 5 below the far size (not drawn) */
  const codeAt = (px, t, far, s) => { if (px < far * s) return 5; let c = 0; if (px < t[0] * s) c = 1; if (px < t[1] * s) c = 2; if (px < t[2] * s) c = 3; return c; };
  let nMesh = 0, nShown = 0;
  for (const E of G.kinds.values()) {
    const kd = lod.kinds?.[E.h.index], ms = E.h.meshes;
    if (!kd || kd.dead || kd.name !== E.h.kind) continue;
    need.fill(off || !kd.shown ? true : false);
    if (!off && kd.shown && kd.rows) {
      const b = kd.rows[0], t = kd.rows[1], far = kd.rows[2][0], nearPx = t[0] > 0 ? t[0] : t[3];
      for (const i of kd.ids) {
        const o = i * 4, s = pos[o + 3], qx = quat[o], qy = quat[o + 1], qz = quat[o + 2], qw = Math.sqrt(Math.max(0, 1 - qx * qx - qy * qy - qz * qz));
        const vx = b[0] * s, vy = b[1] * s, vz = b[2] * s;   /* qrot(q, v) = v + 2 q.xyz x (q.xyz x v + q.w v) */
        const ux = qy * vz - qz * vy + qw * vx, uy = qz * vx - qx * vz + qw * vy, uz = qx * vy - qy * vx + qw * vz;
        const px_ = pos[o] + vx + 2 * (qy * uz - qz * uy), py_ = pos[o + 1] + vy + 2 * (qz * ux - qx * uz), pz_ = pos[o + 2] + vz + 2 * (qx * uy - qy * ux), rad = b[3] * s;
        let inside = true; const rm = rad * 1.1 + margin; for (let p = 0; p < 6 && inside; p++) { const pl = planes[p]; if (pl.normal.x * px_ + pl.normal.y * py_ + pl.normal.z * pz_ + pl.constant < -rm) inside = false; }
        if (!inside) continue;
        const dist = Math.max(Math.hypot(px_ - cx, py_ - cy, pz_ - cz), 0.001), px0 = (rad * 2 * projScale / dist) * q;
        const px = BIAS_STEP ? (px0 >= nearPx && nearPx > 0 ? px0 : px0 * bias) : px0 * (bias + (1 - bias) * (nearPx > 0 ? Math.min(1, Math.max(0, px0 / nearPx)) : 0)), a = codeAt(px, t, far, sLo), z = codeAt(px, t, far, sHi);   /* sLo gives the finest code, sHi the coarsest */
        for (let c = a; c <= z && c < 4; c++) need[c] = true;
        if (need[0] && need[1] && need[2] && (ms.length < 4 || need[3])) break;
      }
    }
    for (let l = 0; l < ms.length; l++) {
      if (E.stub[l]) continue; nMesh++;
      if (need[l]) E.until[l] = now + hold;
      const v = kd.shown && (need[l] || now < E.until[l]); if (ms[l].visible !== v) ms[l].visible = v; if (v) nShown++;
    }
  }
  Object.assign(G.stats, { kinds: G.kinds.size, meshes: nMesh, shown: nShown, ms: +(performance.now() - t0).toFixed(3), on: !off, runs: (G.stats.runs ?? 0) + 1, eye: [Math.round(cx), Math.round(cy), Math.round(cz)], projScale: Math.round(projScale), cullProjScale: Math.round(cu?.projScale.value ?? 0) }); globalThis.__treeGate = G.stats; globalThis.__groveShared ??= () => groveSharedList(lod);
}
/** the gate's numbers for a service: { kinds, meshes, shown, ms, on } (the probe and the View panel's checks read it) */
export const treeGateStats = (lod) => GATES.get(lod)?.stats ?? null;
/* add a kind, run a frame, drop it */
export const __treeGate = { add: (...a) => gateAdd(...a), run: (...a) => gateRun(...a), drop: (...a) => gateDrop(...a) };
/* the crown build steps for the Node checks */
/*
 * THE SOLID BLADE CROWN of a species with desc.solidBlades: one mesh a variant in the card-free crown's format (the solid bark's vertices and five
 * attributes, then the blades as opaque two-sided geometry, blade-crown.js, a leaf vertex with sbE zero), drawn by the one solid bark material on the meshlet route; a bark-only member (a log, a mound) is its bark
 */
function* bladeCrownSteps(THREE, P) {
  const gb = solidBarkGeometry(THREE, P), src = P.geo[0].bark, nb = src.attributes.position.count, bl = P.geo[0].blade; yield;
  const M = bl.index?.count ? bladeLeafMesh({ position: bl.attributes.position.array, normal: bl.attributes.normal.array, uv: bl.attributes.uv.array, info: bl.attributes.binfo.array }) : { n: 0, idx: new Uint32Array(0), pos: new Float32Array(0), nrm: new Float32Array(0), u: new Float32Array(0), v: new Float32Array(0), info: new Float32Array(0), tris: 0 }; yield;
  const N = nb + M.n, pos = new Float32Array(N * 3), nrm = new Float32Array(N * 3), buv = new Float32Array(N * 3), bi = src.index.array, idx = new (N > 65535 ? Uint32Array : Uint16Array)(bi.length + M.idx.length);
  pos.set(src.attributes.position.array, 0); pos.set(M.pos, nb * 3); nrm.set(src.attributes.normal.array, 0); nrm.set(M.nrm, nb * 3); buv.set(src.attributes.buv.array, 0); for (let i = nb; i < N; i++) buv[i * 3 + 2] = 1;
  idx.set(bi, 0); for (let k = 0; k < M.idx.length; k++) idx[bi.length + k] = M.idx[k] + nb;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setAttribute('buv', new THREE.BufferAttribute(buv, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  for (const k of ['sbA', 'sbB', 'sbC', 'sbD', 'sbE']) { const a = new Float32Array(N * 4); a.set(gb.attributes[k].array, 0); g.setAttribute(k, new THREE.BufferAttribute(a, 4)); }
  const recolour = (G) => {
    const gb2 = solidBarkGeometry(THREE, P); for (const k of ['sbA', 'sbB', 'sbC', 'sbD', 'sbE']) G.attributes[k].array.set(gb2.attributes[k].array.subarray(0, nb * 4), 0);
    const U = P.U, PU = P.PU, sky = skyOf(P), H = PU.H.value, lt = PU.leafTint?.value, o = { leaf: U.leaf.value, leafLit: U.leafLit.value, flower: U.flower.value, dry: U.dry.value, tint: [lt?.x ?? 1, lt?.y ?? 1, lt?.z ?? 1] }, glow = U.glow.value, amb = U.ambient.value;
    const A = G.attributes.sbA.array, B = G.attributes.sbB.array, C = G.attributes.sbC.array, D = G.attributes.sbD.array, E = G.attributes.sbE.array, p = G.attributes.position.array;
    for (let j = 0; j < M.n; j++) { const i = nb + j, o4 = i * 4, x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], s = sky(x, y, z), inf = M.info[j], c = bladeColour(o, Math.floor(inf), inf % 1, M.u[j], M.v[j], s, 9, LEAF.on);
      A[o4] = c[0]; A[o4 + 1] = c[1]; A[o4 + 2] = c[2]; A[o4 + 3] = s; B[o4] = B[o4 + 1] = B[o4 + 2] = B[o4 + 3] = 0; if (LEAF.on) { const q = leafCode(bladeKind(P.desc?.roots?.[0]?.species, Math.floor(inf)), j >= M.front, M.lu[j], M.lv[j], M.ln[j]); B[o4] = q[0]; B[o4 + 1] = q[1]; } C[o4] = C[o4 + 1] = C[o4 + 2] = 0; C[o4 + 3] = glow; D[o4] = D[o4 + 1] = 0; D[o4 + 2] = amb; D[o4 + 3] = y / H; E[o4] = E[o4 + 1] = E[o4 + 2] = E[o4 + 3] = 0; }
    for (const k of ['sbA', 'sbB', 'sbC', 'sbD', 'sbE']) G.attributes[k].needsUpdate = true;
  };
  P.crown = { nb, nl: M.n, rid: null, lk: null, lv: null, tris: idx.length / 3, leafTris: M.tris, cards: 0, inner: 0, sides: 2, backs: true, kept: M.tris, scale: 1, form: 'blades', family: 'blades', target: M.tris, lean: false, blades: true, recolour }; yield;
  recolour(g); g.boundingSphere = yield* sphereSteps(THREE, pos); g.userData.groveSolid = true; g.userData.groveCrown = true; g.userData.groveLeafFrom = nb;
  return g;
}
export const __groveShaders = (TSL) => shaderCache.get(TSL);
export const __bladeCrownSteps = (THREE, P) => bladeCrownSteps(THREE, P);
/*
 * a tree standing alone, with the new trees on: its leaves draw as a mesh of their own, in the crown's own material (petals, cut needles, the leaf up close), as a wood's do; its bark keeps the bark's. Both are views of the
 * one geometry's arrays, so nothing is held twice but the leaves' colour (its w is the shade a wood's crown carries: 1 - ambient x (1 - open sky)) and their place on the leaf
 */
function splitCrown(THREE, P) {
  const g = P.solidGeo, nb = P.crown.nb, I = g.index.array, bi = I.length - P.crown.leafTris * 3, bark = new THREE.BufferGeometry(), leaf = new THREE.BufferGeometry(), nl = g.attributes.position.count - nb, sbB = g.attributes.sbB.array, uv = new Float32Array(nl * 2);
  for (const [k, a] of Object.entries(g.attributes)) bark.setAttribute(k, new THREE.BufferAttribute(a.array.subarray(0, nb * a.itemSize), a.itemSize));
  bark.setIndex(new THREE.BufferAttribute(I.slice(0, bi), 1)); bark.boundingSphere = g.boundingSphere;
  for (const k of ['position', 'normal']) leaf.setAttribute(k, new THREE.BufferAttribute(g.attributes[k].array.subarray(nb * 3), 3));
  const ix = new Uint32Array(I.length - bi); for (let i = 0; i < ix.length; i++) ix[i] = I[bi + i] - nb; for (let i = 0; i < nl; i++) { uv[i * 2] = sbB[(nb + i) * 4]; uv[i * 2 + 1] = sbB[(nb + i) * 4 + 1]; }
  leaf.setAttribute('sbA', new THREE.BufferAttribute(new Float32Array(nl * 4), 4)); leaf.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); leaf.setIndex(new THREE.BufferAttribute(ix, 1)); leaf.boundingSphere = g.boundingSphere;
  P.crownSplit = { bark, leaf }; splitColours(P); return P.crownSplit;
}
function splitColours(P) {
  const S = P.crownSplit; if (!S) return; const from = P.solidGeo.attributes.sbA.array, to = S.leaf.attributes.sbA.array, o = P.crown.nb * 4, amb = P.U.ambient?.value ?? 0.75;
  for (let i = 0; i < to.length; i += 4) { to[i] = from[o + i]; to[i + 1] = from[o + i + 1]; to[i + 2] = from[o + i + 2]; to[i + 3] = 1 - amb * (1 - from[o + i + 3]); }
  { const B = P.solidGeo.attributes.sbB.array, U = S.leaf.attributes.uv; for (let i = 0; i < U.array.length; i += 2) { U.array[i] = B[o + i * 2]; U.array[i + 1] = B[o + i * 2 + 1]; } U.needsUpdate = true; }   /* a leaf that turned flower, or back, takes its row along */
  S.leaf.attributes.sbA.needsUpdate = true; for (const k of ['sbA', 'sbB', 'sbC', 'sbD', 'sbE']) S.bark.attributes[k].needsUpdate = true;
}
export const __splitCrown = splitCrown;
export const __crownSteps = (THREE, P, o) => crownGeometrySteps(THREE, P, o);
export const __treePlaced = { proto: (P) => placedProto(P), list: (P) => placeList(P), stats: () => PLACED };
export const __farTrunk = (THREE, P) => farTrunkOf(THREE, P);
/*
 * THE NEAR CROWN GATE, a card-free crown in a WOOD. A wood's variant wears its card-free crown (bark and leaves, one mesh a variant,
 * on the meshlet route) only on the trees the LOD service could put on its full-detail level; the mid cards and the far card stay the service's own (the full-detail level of its bark and leaf kinds is a stub).
 * Per world, when the eye or the wind moved: the cull's own screen size (px = 2 r s projScale / d x quality, cull.js) of each tree's crown sphere against the variant's near switch point, widened by the
 * hysteresis x GATE_SAFE so no tree falls between the crown and the cards (a tree in the band shows both, the cards dithering in under the crown); in view (the frustum by the shadow margin + 2 m).
 * The near trees of every world sharing the variant (its refs) are written to the crown mesh's first slots and its count set to them: a zero-scaled instance still costs the meshlet pipeline its
 * coarsest clusters (run 1: 8.6 k clusters, 0.55 M triangles drawn with no tree near), so nothing else is kept in the draw. Each near tree leans with the one wind (the snWrite formula). Runs per variant
 * when the eye, the wind or the variant's trees changed (the first world to ask in a frame). ?crowngate=0: every tree wears the crown at every distance.
 * Stats: globalThis.__crownGate { kinds, trees, near, writes, ms }
 */
const CROWN_GATE = (() => { try { return new URLSearchParams(globalThis.location?.search ?? '').get('crowngate') !== '0'; } catch { return true; } })();
const CGS = new Map(), CG_STATS = { kinds: 0, trees: 0, near: 0, writes: 0, ms: 0 }; let cgT = null;
const TREE_UPD = (() => { try { return new URLSearchParams(globalThis.location?.search ?? '').get('treeupd') !== '0'; } catch { return true; } })();
const PKO = new WeakMap();   /* the service's per-kind counts, read once a frame (stats() builds an object and walks the service's meshes: 239 worlds asked it every frame) */
const perKindOnce = (lod) => { const ft = globalThis.document?.timeline?.currentTime ?? null; let c = PKO.get(lod); if (!TREE_UPD || ft === null || !c || c.ft !== ft) { c = { ft, per: lod.stats().perKind || {} }; PKO.set(lod, c); } return c.per; };
const CG_MEMO = (() => { try { return new URLSearchParams(globalThis.location?.search ?? '').get('crowngatememo') !== '0'; } catch { return true; } })();
function crownGateRun(THREE, lod, camera, renderer, protos) {
  if (!camera || !protos.length) return;
  let any = false; for (const Q of protos) if (Q.crownGate) { any = true; break; } if (!any) return;
  const t0 = performance.now();
  cgT ??= { fr: new THREE.Frustum(), pm: new THREE.Matrix4(), v2: new THREE.Vector2(), M: new THREE.Matrix4(), R: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(), a: new THREE.Vector3(), Y: new THREE.Vector3(0, 1, 0) };
  const T_ = cgT, cu = lod.cull?.U, q = cu?.quality?.value ?? 1, hy = cu?.hyst?.value ?? 0.12, sLo = (1 - hy) / GATE_SAFE, margin = (cu?.margin?.value ?? 0) + 2;
  /* the camera's half (frustum, size scale, matrix text) is made once a frame for the first world that asks, not once a world; and the wind's phase left the near-list signature: with any wind the signature changed every frame, so every instance of every crown-gated wood was tested (frustum, size, trig) every frame; now the list is kept while the eye and the woods hold still and only the wind lean of the near trees is redone a frame (?crowngatememo=0 the old way) */
  const ft = globalThis.document?.timeline?.currentTime ?? null, memo = ft !== null && T_.ft === ft && T_.cam === camera && T_.cu === cu && CG_MEMO;
  if (!memo) {
    camera.updateMatrixWorld(); T_.pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); T_.fr.setFromProjectionMatrix(T_.pm, camera.coordinateSystem ?? THREE.WebGPUCoordinateSystem, revOf(camera));
    const hgt = renderer?.getDrawingBufferSize ? renderer.getDrawingBufferSize(T_.v2).y : 0; T_.projScale = hgt > 0 && camera.isPerspectiveCamera ? hgt / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) : cu?.projScale?.value ?? 1;
    const e0 = camera.matrixWorld.elements; let g = T_.projScale + ',' + q + (CG_MEMO ? '' : ',' + (sceneWind()?.U?.t?.value ?? 0)); for (let k = 0; k < 16; k++) g += ',' + e0[k]; T_.geoSig = g; T_.ft = ft; T_.cam = camera; T_.cu = cu;
  }
  const projScale = T_.projScale, planes = T_.fr.planes, ce = camera.matrixWorld.elements, cx = ce[12], cy = ce[13], cz = ce[14], geoSig = T_.geoSig;
  const WU = sceneWind()?.U ?? null, wk = WU ? WU.k.value : 0, wt = WU ? WU.t.value : 0, dx = WU ? WU.dir.value.x : 0, dz = WU ? WU.dir.value.y : 0, lam = WU ? WU.lam.value : 1, wcx = WU ? WU.cam.value.x : 0, wcz = WU ? WU.cam.value.z : 0;
  for (const Q of protos) {
    if (!Q.crownGate) continue;
    const own = Q.joined ? Q.joined.P : Q, H = own?.solidKinds?.[0], mesh = H?.meshes?.[0]; if (!H || !mesh) continue;
    const refs = own.shared?.refs?.size ? [...own.shared.refs] : [own]; let total = 0; for (const R of refs) total += R.cancelAdd ? 0 : R.instances?.length ?? 0;
    let st = CGS.get(H); if (!st) CGS.set(H, (st = { sig: '', near: 0, n: 0, mesh: null }));
    const ksig = geoSig + ',' + total + ',' + H.count + ',' + mesh.uuid, geoSame = CG_MEMO && st.sig === ksig && !!st.list && !globalThis.__noSigSkip; if (geoSame && !(wk > 0) && !(st.wk > 0) && mesh.count === st.near) continue; st.wk = wk; st.sig = ksig; st.n = total; st.mesh = mesh;
    const mid = own.crownGate.mid * sLo, iC = own.impC, iR = own.impR, cap = mesh.instanceMatrix.count; let near = 0;
    const put = (it) => {
      const s = it.scale; T_.q.setFromAxisAngle(T_.Y, it.yaw); T_.M.compose(T_.p.set(it.x, it.y, it.z), T_.q, T_.s.setScalar(s));
      if (wk > 0) { const A = wk * (1 - SN_SMOOTH(WIND.reach[0], WIND.reach[1], Math.hypot(it.x - wcx, it.z - wcz))), lean = (0.5 + 0.5 * Math.sin(((it.x * dx + it.z * dz) / lam) * 6.2832 - wt * WIND.speed)) * WIND.lean * A; if (lean) { T_.a.set(-dz, 0, dx).applyAxisAngle(T_.Y, -it.yaw); T_.M.multiply(T_.R.makeRotationAxis(T_.a, lean)); } }
      mesh.setMatrixAt(near++, T_.M);
    };
    if (geoSame) { for (const it of st.list) put(it); }
    else {
      const list = (st.list = []);
      for (const R of refs) {
        if (R.cancelAdd) continue;
        for (const it of R.instances ?? []) {
          if (near >= cap) break;
          const s = it.scale, c = Math.cos(it.yaw), sn = Math.sin(it.yaw), ox = iC.x * s, oz = iC.z * s, px_ = it.x + ox * c + oz * sn, py_ = it.y + iC.y * s, pz_ = it.z + oz * c - ox * sn, rad = iR * s;
          let inside = true; const rm = rad * 1.1 + margin; for (let p = 0; p < 6 && inside; p++) { const pl = planes[p]; if (pl.normal.x * px_ + pl.normal.y * py_ + pl.normal.z * pz_ + pl.constant < -rm) inside = false; }
          if (!inside || (rad * 2 * projScale / Math.max(Math.hypot(px_ - cx, py_ - cy, pz_ - cz), 0.001)) * q < mid) continue;
          list.push(it); put(it);
        }
      }
    }
    mesh.count = near; mesh.instanceMatrix.clearUpdateRanges(); mesh.instanceMatrix.addUpdateRange(0, Math.max(1, near) * 16); mesh.instanceMatrix.needsUpdate = true; st.near = near; CG_STATS.writes++;
  }
  let k = 0, tr = 0, nr = 0; for (const [H, st] of CGS) { if (!st.mesh?.parent) { CGS.delete(H); continue; } k++; tr += st.n; nr += st.near; }
  Object.assign(CG_STATS, { kinds: k, trees: tr, near: nr, ms: +(performance.now() - t0).toFixed(3) }); globalThis.__crownGate = CG_STATS;
}
/*
 * THE FAR TRUNK. A whole wood's far trees drew the mid bark under their meshlet crown, every branch
 * (a beech 2.9 k triangles a tree, a stone pine 6.1 k, at any distance, no level below it), more than the crown's coarsest clusters. The far level is now the trunk and the main limbs alone: the mid bark's
 * triangles whose shortest edge is over max(0.1 m, 1 % of the height) (a ring edge is 2 r sin(pi / seg): only thick wood passes), its own compact copy (beech 326, oak 314, hawthorn and hazel none:
 * their stems are under a pixel out there). ?wholebark=mid the old far level
 */
const WHOLE_BARK_MID = CROWN_Q('wholebark') === 'mid';
/*
 * A WHOLE WOOD'S CROWN THINS SOONER. The foliage levels' error is the furthest a leaf moved x errScale (meshlet-cluster-core.js, 0.35 for every crown): with it a beech kept
 * its 168 k-triangle level to 210 m and 17 k at 500 m, so Sea 1's woods drew about 40 M triangles in view. A whole wood's crown carries its own errScale (geometry
 * userData.foliage, the cluster cache key has it): WHOLE_THIN, ?wholethin=N (0.35 the old levels)
 */
const WHOLE_THIN = (() => { const v = +CROWN_Q('wholethin'); return v > 0 ? v : 0.08; })();
function farTrunkOf(THREE, P) {
  if (P.farTrunk) return P.farTrunk;
  const b = P.geo[1].bark; if (WHOLE_BARK_MID) return (P.farTrunk = b);
  const p = b.attributes.position.array, ix = b.index.array, me = Math.max(0.1, 0.01 * (P.H ?? 10)), keep = [];
  for (let t = 0; t < ix.length; t += 3) { let m = Infinity; for (let e = 0; e < 3; e++) { const a = ix[t + e] * 3, c = ix[t + (e + 1) % 3] * 3; m = Math.min(m, Math.hypot(p[a] - p[c], p[a + 1] - p[c + 1], p[a + 2] - p[c + 2])); } if (m > me) keep.push(ix[t], ix[t + 1], ix[t + 2]); }
  const g = new THREE.BufferGeometry();
  if (!keep.length) { for (const [k, v] of Object.entries(b.attributes)) g.setAttribute(k, v); g.setIndex([0, 0, 0]); g.userData.stub = true; return (P.farTrunk = g); }   /* a stub: never drawn, disposed with the others (svcGeo) */
  const map = new Map(), order = []; for (const v of keep) if (!map.has(v)) { map.set(v, order.length); order.push(v); }
  for (const [k, at] of Object.entries(b.attributes)) { const s = at.itemSize, a = new at.array.constructor(order.length * s); for (let i = 0; i < order.length; i++) for (let j = 0; j < s; j++) a[i * s + j] = at.array[order[i] * s + j]; g.setAttribute(k, new THREE.BufferAttribute(a, s, at.normalized)); }
  g.setIndex(keep.map((v) => map.get(v))); g.computeBoundingSphere(); g.userData.farTrunk = true; P.svcGeo?.push(g);
  return (P.farTrunk = g);
}
function* registerProto(THREE, P, K, S, name, shadow, shaders = null) {   /* steps: a kind a step, then the instances */
  const lod = S.lod, T = protoPixels(P, K, S), bounds = { center: P.impC.clone(), radius: P.impR };
  const parts = [['bark', 'bark'], ['leaf', 'leaves'], ['blade', 'blades']].filter(([g]) => P.geo[0][g].index.count);
  const host = (parts.find(([g]) => g === 'leaf') || parts.find(([g]) => g === 'blade') || parts[0])[0];
  P.solidKinds = [];
  // a stub keeps a part's level count in step with the host's: its attributes, one degenerate triangle, never drawn
  const stub = src => { const g = new THREE.BufferGeometry(); for (const [k, v] of Object.entries(src.attributes)) g.setAttribute(k, v); g.setIndex([0, 0, 0]); g.userData.stub = true; return g; };
  P.svcGeo = [];
  P.kinds = [];
  let crownDone = false;
  /* whole woods only on live meshlets and within the budget (WHOLE_MB); otherwise this variant is an ordinary one (cards) */
  if ((WHOLE || jungleOf(P)) && crownCan(P, shaders) && lod.solid && !meshletLive() && !globalThis.__crownTap && !ONE_STATE.wholeWaited) yield (ONE_STATE.wholeWait ??= new Promise((res) => { const t0 = performance.now(), iv = setInterval(() => { const s = globalThis.__meshlet?.state?.(); if (meshletLive() || s?.fellBack || (s && !s.on) || performance.now() - t0 > 20000) { clearInterval(iv); ONE_STATE.wholeWaited = true; res(); } }, 200); }));   /* one wait a page, shared by every variant */
  let whole = (WHOLE || jungleOf(P)) && !globalThis.__crownTap && !P.desc.noWhole;   /* a cards twin (a join past the meshlet budget) */
  if (whole && !meshletLive()) { whole = false; wholeNote('cards', meshletWhy() || 'meshlets not live'); }
  /* a lone tree (a variant of at most HERO_N trees, while the wood's budget has room) is a HERO crown: the full leaf count (crownGeometrySteps still halves it on a small card), its cap lifted, the foliage levels' own error (0.35), not the wood's lean 0.4 share, 580 k cap and 0.08 thinning that suit hundreds of trees */
  /* a crown with an inside of its own (T.core, the new forms) has ONE share, all of it, in every carpet and at every open: a carpet's cell variant is a world with one tree, and the lone tree rule below took each for a hero until half the budget was spent, so the same wood opened with some trees full and others at 0.4 */
  const ownShare = whole && leafNew(P) && !!((T) => T.core || T.thin)(leafTemplates({ leaf: P.desc.roots[0]?.sp?.crownLeaf ?? P.desc.roots[0]?.sp?.leaf ?? P.desc.roots[0]?.species, sides: CROWN_SIDES, lean: LEAN_JUNGLE && !!P.desc.jungle }));   /* a spruce's too (thin): one count for a wood's tree and a lone one */
  const wholeT = whole ? leafTemplates({ leaf: P.desc.roots[0]?.sp?.crownLeaf ?? P.desc.roots[0]?.sp?.leaf ?? P.desc.roots[0]?.species, sides: CROWN_SIDES, lean: LEAN_JUNGLE && !!P.desc.jungle }) : null, heroT = whole ? crownTarget(wholeT) : 0, heroShare = 1, heroMB = Math.min(HERO_CAP_TRIS, heroT * heroShare * (whole && twoFaced(wholeT) ? (globalThis.__deviceBudget?.small ? 1 : 2) : 1)) * WHOLE_BYTES_PER_TRI / 1048576;
  const hero = HERO_ON && whole && !ownShare && !jungleOf(P) && !!globalThis.__meshlet?.workerOk?.() && CROWN_WOOD !== null && P.instances.length <= HERO_N && (globalThis.__wholeWoods?.usedMB ?? 0) + heroMB <= 0.5 * WHOLE_MB(), crownShare = hero ? heroShare : ownShare ? 1 : CROWN_WOOD, crownCap = hero ? HERO_CAP_TRIS : WHOLE_CAP_TRIS;
  let wantMB = whole && P.desc.solidBlades ? (P.geo[0].bark.index.count + 2 * P.geo[0].blade.index.count) / 3 * WHOLE_BYTES_PER_TRI / 1048576 : whole ? Math.min(crownCap, crownTarget(wholeT) * (hero ? heroShare : ownShare ? 1 : (CROWN_WOOD ?? 1)) * (twoFaced(wholeT) ? (globalThis.__deviceBudget?.small ? 1 : 2) : 1)) * WHOLE_BYTES_PER_TRI / 1048576 : 0;
  /* a jungle variant's crown takes the room left over the jungle variants still to build (the nearest first), its leaf share scaled down to it, so the budget is spent evenly and none of them falls back to cards */
  /*
 * the estimate is scaled by what built crowns really reserve in the pool (ONE_STATE.bpt, learned below) and the room is the
 * smaller of the woods line and the pool's own room (hybrid room()), so a crown is cut to fit instead of being refused by the pool's cap after it was hidden
 */
  if (whole && jungleOf(P)) wantMB *= ONE_STATE.bpt ?? 1;
  const poolMB = whole ? (globalThis.__meshlet?.room?.() ?? Infinity) / 1048576 : Infinity;
  let jShare = 1; if (whole && jungleOf(P) && !P.desc.solidBlades) { const jMB = Math.max(2.5, Math.min(WHOLE_MB() * 0.92 - (globalThis.__wholeWoods?.usedMB ?? 0), poolMB * 0.9) / Math.max(1, P.desc.jleft ?? 1)); if (wantMB > jMB) { jShare = Math.max(0.03, jMB / wantMB); wantMB *= jShare; } }
  if (whole && (globalThis.__wholeWoods?.usedMB ?? 0) + wantMB > WHOLE_MB()) { whole = false; wholeNote('cards', `over the whole-woods budget (${WHOLE_MB()} MB)`); }
  const wantCrown = (WHOLE || jungleOf(P)) ? whole : crownWanted(P, K);   /* whole woods asked and refused here means cards, never another crown switch's crown (beechbaked, cardFree) on the plain route */
  /* cards stayed (whole woods run 1: 0 crowns). The crown waits for the path to be published (at most ~10 s of build steps); meshlets off still keeps the cards */
  if (wantCrown && crownCan(P, shaders) && lod.solid && !globalThis.__meshlet?.state) yield new Promise((res) => { const t0 = performance.now(), iv = setInterval(() => { if (globalThis.__meshlet?.state || performance.now() - t0 > 10000) { clearInterval(iv); res(); } }, 100); });   /* waits as a promise: the job steps aside */
  if (wantCrown) { crownWhy('asked'); const why = crownWhyNot(P, shaders); if (why) crownWhy(why); else if (!lod.solid) crownWhy('no solid route'); }
  if (wantCrown && crownCan(P, shaders) && lod.solid) {   /* any species by its cardFree knob */
    const lean = (CROWN_GATE || whole) && !globalThis.__crownTap && CROWN_WOOD !== null,   /* whole woods take the lean crown too (Sea 1 with the whole crown read 3.9 GB) */ geo = P.desc.solidBlades ? yield* bladeCrownSteps(THREE, P) : yield* crownGeometrySteps(THREE, P, lean ? { share: crownShare * jShare, lean: true, ...(whole ? { capTris: crownCap } : {}) } : whole ? { share: (CROWN_WOOD ?? 1) * jShare } : {}), cmat = lean && !P.desc.solidBlades ? crownMat(shaders, P) : shaders.solidBark();
    /* the meshlet probe beech stage takes the baked crown geometry here (globalThis.__crownTap) and draws it itself */
    if (whole && lean && !P.desc.solidBlades) geo.userData.foliage = { from: 0, errScale: hero ? 0.35 : WHOLE_THIN, ...(geo.userData.foliageSizeErr ? { sizeErr: geo.userData.foliageSizeErr } : {}), ...(geo.userData.foliageThin ?? {}), ...(geo.userData.backsFrom ? { backsFrom: geo.userData.backsFrom } : {}) };   /* the whole wood's thinning (WHOLE_THIN); a hero crown (oak-crown) and the needle size error (pine-needles) both kept */
    /* what this crown really reserves in the pool, learned (ONE_STATE.bpt, never below 1) and checked: a crown the pool cannot hold stays on cards, visible, never hidden for good */
    const HY = globalThis.__meshlet, needMB = whole && HY?.needOf ? HY.needOf(geo) / 1048576 : 0; if (needMB > 0 && wantMB > 0 && jungleOf(P)) ONE_STATE.bpt = Math.max(ONE_STATE.bpt ?? 1, Math.min(4, needMB / wantMB));
    const noRoom = whole && needMB > 0 && needMB > (HY?.room?.() ?? Infinity) / 1048576; if (noRoom) { wholeNote('cards', 'the meshlet pool is full'); crownWhy('pool full'); }
    let h = noRoom ? null : globalThis.__crownTap?.(geo, P, shaders) ?? bakedRoute(THREE, lod).take(`${name}|${P.desc.key}|crown`, { geometry: geo, material: cmat, count: P.instances.length, castShadow: shadow, receiveShadow: false, ptMaterial: jungleOf(P) ? crownPt(geo) : null }), plain = false;
    if (!h && !whole && !WHOLE && !jungleOf(P) && P.crown.tris * P.instances.length <= CROWN_PLAIN) {   /* never in a whole wood (the plain route draws every leaf of every tree) */ h = plainCrownRoute(THREE, lod).take(`${name}|${P.desc.key}|crown`, { geometry: geo, material: cmat, count: P.instances.length, castShadow: shadow, receiveShadow: false }); plain = !!h; }   /* the meshlets off, a few trees: drawn whole */
    if (h && !plain && whole && HY?.prepare && !globalThis.__crownTap && !HY.prepare(geo, { urgent: true, plant: { lods: 0 } })) { try { h.dispose(); } catch { /* gone */ } h = null; wholeNote('cards', 'the meshlet pool is full'); crownWhy('pool full'); }   /* the pool reserves now, not when the watcher asks (other crowns took the room in between: 14 hidden for good) */
    if (h) crownWhy(plain ? 'plain' : 'taken'); else { if (whole) wholeNote('cards', 'the meshlet route refused it: ' + (Object.keys(bakedRoute(THREE, lod).stats?.().refused ?? {}).join(', ') || 'no reason')); const W = crownWhy('refused'); W.route = { ...bakedRoute(THREE, lod).stats?.().refused }; W.meshlet = !!globalThis.__meshlet?.state?.().on; }
    if (h) {
      for (const m of h.meshes) { m.userData.groveSolid = true; m.name = `${name}|${P.desc.key}|crown.solid`; }
      geo.userData.clusterKey = crownKeyOf(P, geo);
      P.solidWatch = plain ? null : whenClusteredKind(h); P.crown.route = plain ? 'plain' : 'meshlet'; P.solidGeo = geo; P.solidSigV = solidSig(P); P.solidKinds.push(h); crownDone = true;
      if (whole) { P.crownWhole = true; P.wholeMB = (needMB || wantMB); { const W = wholeNote('crowns'); W.usedMB += (needMB || wantMB); W.engines.grove.mb = +((W.engines.grove.mb ?? 0) + (needMB || wantMB)).toFixed(1); } }   /* whole woods, every distance, on every card: no gate, and the far card is not drawn (below); the far trees cost their coarse clusters */
      else if (CROWN_GATE && !globalThis.__crownTap && !P.desc.solidBlades) P.crownGate = { mid: T.mid };   /* only the near trees wear the crown; the mid and far cards stay the service's (crownGateRun) */
    } else { geo.dispose(); P.crown = null; }
  }
  for (const [g, m] of parts) {
    yield;
    if (crownDone && !P.crownGate && (g === 'leaf' || (g === 'blade' && P.crown?.blades) || (g === 'bark' && !P.crown?.lean))) continue;   /* a gated crown keeps the service's mid and far levels */
    const geoOf = l => (P.crownGate && l < (P.crownGate.stubs ?? 1) && (g === 'leaf' || (g === 'bark' && !P.crown?.lean))) || !P.geo[l][g].index.count ? stub(P.geo[0][g]) : P.geo[l][g];   /* a gated crown is the full-detail level of its bark and leaves */
    const levels = [{ geometry: geoOf(0), material: P.mats[m], maxPixels: Infinity }, { geometry: geoOf(1), material: P.mats[m], maxPixels: T.mid, castShadow: false }];
    if (!P.noFar) {
      const quad = new THREE.PlaneGeometry(2, 2); quad.deleteAttribute('uv');
      levels.push(g === host && !P.crownWhole ? { geometry: quad, material: P.mats.imp, maxPixels: T.far } : P.crownWhole && g === 'bark' && P.geo[1].bark.index.count ? { geometry: farTrunkOf(THREE, P), material: P.mats[m], maxPixels: T.far, castShadow: false } : { geometry: stub(P.geo[0][g]), material: P.mats[m], maxPixels: T.far });   /* a whole wood's far trees keep their mid bark under the meshlet crown, never the far card */
    }
    for (const lv of levels) if (lv.geometry.userData.stub || lv.material === P.mats.imp) P.svcGeo.push(lv.geometry);
    const h = lod.register(`${name}|${P.desc.key}|${g}`, { levels, bounds, far: false, minPixels: P.noFar ? T.far / (1 + K.fade / 2) : 1.5, castShadow: shadow, receiveShadow: false });
    gateAdd(lod, h, levels);   /* the empty-level gate (gateRun) */
    h.meshes.forEach((mesh, i) => { tagMesh(mesh, P, P.U); if (levels[i].geometry.userData.stub) mesh.visible = false; if (levels[i].material === P.mats.imp || i === 1) mesh.castShadow = false; });   /* near-only shadows, the mid level casts none */
    P.kinds.push(h);
  }
  P.hostKind = `${name}|${P.desc.key}|${host}`;   /* by name: the bark may be on the solid route, not in P.kinds */
  const list = P.instances.map(it => ({ x: it.x, y: it.y, z: it.z, scale: it.scale, yaw: it.yaw }));
  P.ids = [];
  if (P.solidKinds.length) whenSolidReady(P, P, () => { if (!P.cancelAdd && !P.addOff) { const L = TREE_MOVE ? placeList(P) : list; PLACED.late++; for (const h of P.kinds) P.ids.push(h.add(L)); } });   /* the trees as they stand now (a placed tree has grown since) */   /* addOff, a hidden world added its own (syncShown) */
  else for (const h of P.kinds) { yield; P.ids.push(h.add(list)); }
  P.ownSolidIds = [];
  const sList = tintedList(P, list); for (const h of P.solidKinds) { yield; P.ownSolidIds.push(h.add(sList)); }
  /* the bark on meshlets leans with the one wind by its instance matrices, the leaves by the same formula in their shader */
  if ((ONE_WIND || crownDone) && !P.crownGate && P.solidKinds.length) {   /* a card-free crown always leans with the one wind (a gated crown leans in crownGateRun, near trees only) */ P.rig ??= createSwayRig(THREE, sceneWind(), { pivot: 0, parts: P.solidKinds.map((h) => ({ handle: h, sector: 4 })) }); P.rigTok = P.rig.add(list, P.ownSolidIds); }
  P.baked = true;
}

// A FOREST GROWS OVER FRAMES. createWorld({ progressive: true | { budget } }) builds its variants in steps on one queue shared by every world: growth rounds, each mesh, the density grid, the bake's pipelines (compiled off the frame) and its views a row at a time, at most `budget` ms of work a frame (GROVE_BUILD.budget, 8). A variant draws once it is whole and baked, so a wood fills in variant by variant; the steps and random draws are the sync path's, so the trees are the same. world.ready resolves when all are in.
export const GROVE_BUILD = ONE_STATE.queue;   /* one queue and one budget a frame for every copy of this module */
// long loops (bark, leaves, cards, growth rounds, twigs, the density grid and its sky) ask due() and yield once their step has used `slice` ms. Only the queue sets stepT0, so the sync path (runSteps) never yields mid-loop; where it yields never changes a random draw, so the trees stay the same.
function due() { const t = GROVE_BUILD.stepT0; return t !== undefined && performance.now() - t > GROVE_BUILD.slice; }
const nextFrame = (f) => (globalThis.requestAnimationFrame ? globalThis.requestAnimationFrame(f) : setTimeout(() => f(performance.now()), 16));
/*
 * NEAREST FIRST, ONLY WHAT IS SEEN. The queue used to build every world's variants in the order
 * the worlds were made, all of them, whether any of their trees could be seen. Now, between variants, the queue takes the variant whose nearest tree is closest to the eye among those that can be seen:
 * in the view (its crown's sphere in the frustum, widened by 2 m) and at least MIN_PX tall on screen, or within NEAR_M of the eye in any direction (so turning round finds them built). A variant another
 * world already grew is joined first (no work). A world with nothing left in view PARKS (job.parked: its world reads not building, its ready resolves); the eye moving wakes the queue (noteView, from
 * update) and a variant coming into view is built then, nearest first, within the same budget a frame. A variant is never started and dropped: once begun it is finished. No eye seen yet (a page with no
 * camera in update, the Node checks): the old order, everything built. GROVE_BUILD.order: its numbers.
 */
/*
 * and both cold opens with it on came back with a black canvas ('Destroyed texture (swap buffer) used in a submit'; 0 of 3 with it off); on three woods it left 80 to 100 of about 200 trees unbuilt
 * with memory within the noise. ?groveorder=1 (Switches: 'Trees built in view first', or globalThis.__groveOrderOn) turns it on for trying.
 */
const ORDER_ON = (() => { try { return new URLSearchParams(globalThis.location?.search ?? '').get('groveorder') === '1' || !!globalThis.__groveOrderOn; } catch { return !!globalThis.__groveOrderOn; } })();
const BAKE_ROW = { bakeRow: true };   /* yielded before each row of 8 card views, so the queue knows whose next step is render passes */
const PARK = { park: true }, NEAR_M = 40, MIN_PX = 1.5, MID = -1e7;   /* MID: a job in the middle of a variant goes before any other, the nearest of those first (two run at once when one waits on a read or a compile) */
GROVE_BUILD.view ??= { cam: null, e: new Float64Array(16), p0: 0, p5: 0, ver: 0, ps: 1, fr: null, frVer: -1, m: null };
GROVE_BUILD.order ??= { on: ORDER_ON, picks: 0, joins: 0, parks: 0, wakes: 0, pending: 0, parkedJobs: 0 };
globalThis.__groveBuild ??= GROVE_BUILD; globalThis.__groveBuilds ??= []; if (!globalThis.__groveBuilds.includes(GROVE_BUILD)) globalThis.__groveBuilds.push(GROVE_BUILD);   /* the probes read the queues here: a page can load this module from two paths (/sdk/src and /recipes), each its own queue */
/** the eye, from a world's update: a change bumps view.ver (every variant's score is read again) and wakes a queue that has parked jobs */
function noteView(THREE, camera, renderer) {
  if (!ORDER_ON || !camera?.isPerspectiveCamera) return;
  const V = GROVE_BUILD.view, e = camera.matrixWorld.elements, pe = camera.projectionMatrix.elements;
  let same = V.cam === camera && V.p0 === pe[0] && V.p5 === pe[5]; for (let k = 0; k < 16 && same; k++) if (V.e[k] !== e[k]) same = false;
  if (same) return;
  for (let k = 0; k < 16; k++) V.e[k] = e[k]; V.cam = camera; V.p0 = pe[0]; V.p5 = pe[5]; V.ver++;
  const h = renderer?.getDrawingBufferSize ? renderer.getDrawingBufferSize(V.v2 ??= new THREE.Vector2()).y : 0; V.ps = (h > 0 ? h : 1080) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  if (!V.fr) { V.fr = new THREE.Frustum(); V.m = new THREE.Matrix4(); V.cs = THREE.WebGPUCoordinateSystem; }
  if (!GROVE_BUILD.raf && GROVE_BUILD.jobs.some((j) => j.parked)) { GROVE_BUILD.order.wakes++; kickBuild(); }
}
/** the frustum of the eye last seen (made once per view.ver) */
function viewFrustum() {
  const V = GROVE_BUILD.view; if (V.frVer === V.ver) return V.fr;
  V.cam.matrixWorldInverse.copy(V.cam.matrixWorld).invert(); V.m.multiplyMatrices(V.cam.projectionMatrix, V.cam.matrixWorldInverse); V.fr.setFromProjectionMatrix(V.m, V.cam.coordinateSystem ?? V.cs, revOf(V.cam)); V.frVer = V.ver; return V.fr;
}
/** the job to step next: one in the middle of a variant first (it is finished before another starts), then the lowest score (a join, then the nearest tree in view); none in view: parked. noBake: this frame's rows of card
 *  views are spent, a job whose next step is one is passed over (the others go on building) */
function pickJob(Q, noBake = false) {
  let best = null, bs = Infinity, hold = Infinity; const now = performance.now();
  /* a nearer variant waiting a moment on a read (its bake from the local store) holds farther ones from starting; a long wait (a compile) lets them go on as before */
  if (ORDER_ON) for (const j of Q.jobs) if (j.wait && j.isMid?.() && now - (j.waitT ?? now) < 250) hold = Math.min(hold, j.cur());
  for (const j of Q.jobs) {
    if (j.wait || (noBake && j.bakes)) continue;
    const s = j.prio ? j.prio() : MID;
    if (s === null) { if (!j.parked) { j.parked = true; GROVE_BUILD.order.parks++; j.onPark?.(); } continue; }
    j.parked = false;
    if (s > MID / 2 && s > hold) continue;
    if (s < bs) { bs = s; best = j; }
  }
  return best;
}
/*
 * THE CARD BAKES' PASSES A FRAME. A row of 8 views costs the page well under a millisecond and the card 8 render passes, so the budget in ms alone let a dozen
 * rows through a frame: one row a frame, two on a desktop card; the queue's other jobs go on in the milliseconds left
 */
const bakeRows = () => (globalThis.__deviceTier?.cls === 'desktop' ? 2 : 1);
function pumpBuild() {
  const Q = GROVE_BUILD; Q.raf = 0; Q.rows = 0; const most = bakeRows();
  const t0 = performance.now();
  while (performance.now() - t0 < Q.budget) {
    const job = pickJob(Q, Q.rows >= most); if (!job) break;
    const s0 = performance.now(); let r; Q.stepT0 = s0; try { r = job.gen.next(); } catch (e) { console.warn('grove build', e); r = { done: true }; } finally { Q.stepT0 = undefined; }
    const ds = performance.now() - s0; Q.steps = (Q.steps ?? 0) + 1; Q.workMs = (Q.workMs ?? 0) + ds; if (ds > (Q.maxStepMs ?? 0)) { Q.maxStepMs = ds; Q.maxStepAt = Q.at; } (Q.byAt ??= {})[Q.at] = Math.max(Q.byAt[Q.at] ?? 0, +ds.toFixed(1)); if (ds > Q.slice * 2) (Q.over ??= []).push([Q.at, +ds.toFixed(1)]);
    job.bakes = r.value === BAKE_ROW; if (r.done) { Q.jobs.splice(Q.jobs.indexOf(job), 1); job.done?.(); continue; }
    if (r.value === PARK) { if (!job.parked) { job.parked = true; Q.order.parks++; job.onPark?.(); } continue; }
    if (r.value && typeof r.value.then === 'function') { job.wait = true; job.waitT = performance.now(); r.value.then(() => 0, (e) => console.warn('grove compile', e)).then(() => { job.wait = false; kickBuild(); }); }
  }
  let parked = 0, pending = 0; for (const j of Q.jobs) { if (j.parked) parked++; pending += j.pendingN?.() ?? 0; } Q.order.parkedJobs = parked; Q.order.pending = pending;
  if (Q.jobs.some((j) => !j.wait && !j.parked)) kickBuild();
}
function kickBuild() { if (!GROVE_BUILD.raf) GROVE_BUILD.raf = nextFrame(pumpBuild); }

export function createWorld({ THREE, TSL, renderer = null, colours, knobs = {}, items, impostorRes, stand = null, name = 'trees', castSmall = true, service = null, progressive = false }) {
  if (!shaderCache.has(TSL)) shaderCache.set(TSL, makeShaders(THREE, TSL));
  const shaders = shaderCache.get(TSL);
  let K = { ...knobDefaults(), ...knobs };
  const U = makeWorldUniforms(THREE, TSL, K, colours, stand);
  if (K.barkKlein > 0.5) shaders.bark.set({ on: K.barkKlein < 1.5, detail: K.barkDetail });   /* 0 Scene (the default, every saved tree) follows the Env Bark row and touches nothing; */
  const rebake = letGo(() => { if (building) building.bakeAgain = true; if (renderer) for (const P of protos) if (!P.noFar) askBake(THREE, renderer, P, U); }), barkSub = rebake;   /* the far cards bake the bark's shade, so a Bark switch or detail change bakes them again, once let go (askBake) */
  shaders.bark.subs?.add(barkSub);
  applyColours(THREE, U, colours);
  const group = new THREE.Group(); group.name = name;
  if (service && !service.height && renderer) service = { ...service, height: renderer.getDrawingBufferSize(new THREE.Vector2()).y };
  let protos = [], forced = null, motionTime = 0, gustState = 0;
  const frustum = new THREE.Frustum(), m4 = new THREE.Matrix4(), v3 = new THREE.Vector3();
  /* the card-free crowns' shared light numbers from this world (its sun and knobs) and the live switch */
  const crownLightSync = () => { const C = shaders.CLU; if (!C) return; C.sunDir.value.copy(U.sunDir.value); C.sunCol.value.copy(U.sunCol.value); C.depth.value = K.crownDepth ?? 0.6; C.thru.value = K.transmission ?? 0.8; C.back.value = K.translucency ?? 0.6;
    C.on.value = globalThis.__crownLight !== false ? 1 : 0; };
  crownLightSync();
  /*
 * the per-instance level pass writes and uploads every level's attributes each frame, and the Japanese village's 342 one-tree
 * worlds did that 690 times a frame (and made a Vector3 per instance, 82 MB/s of garbage). It now runs only when its inputs changed: the eye (pose, fov, aspect, near, far; not the jitter), the group's matrix,
 * the forced level, a knob (ver), the protos (count, baked, instance count and a hash of their places). Nothing moved: the last levels stand and nothing is uploaded.
 */
  let ver = 0; const SIG = { a: [], b: [] }, wpV = new THREE.Vector3(), wpC = { center: wpV, radius: 1 };
  function sameSig(camera) {
    const b = SIG.b; let n = 0; b[n++] = ver; b[n++] = forced === null ? -1 : forced; b[n++] = protos.length;
    const ge = group.matrixWorld.elements; for (let k = 0; k < 16; k++) b[n++] = ge[k];
    if (camera) { const ce = camera.matrixWorld.elements, pe = camera.projectionMatrix.elements; for (let k = 0; k < 16; k++) b[n++] = ce[k]; b[n++] = pe[0]; b[n++] = pe[5]; b[n++] = pe[10]; b[n++] = pe[14]; } else b[n++] = 0;
    for (const P of protos) { const c = (P.sigHash ??= { n: -1, age: 99, ver: -1, h: 0 }); /* the sum over every instance ran every frame; it is kept and taken again when the count or the world's version changes and every 30 frames (a tree moved in place shows within half a second) */ if (c.n !== P.instances.length || c.ver !== ver || ++c.age >= 30) { let h = 0; for (const it of P.instances) h += it.x * 1.31 + it.y * 0.71 + it.z * 1.73 + it.scale * 3.1 + it.yaw * 0.37; c.h = h; c.n = P.instances.length; c.ver = ver; c.age = 0; } const h = c.h; b[n++] = P.instances.length; b[n++] = (P.baked ? 1 : 0) + (P.noFar ? 2 : 0); b[n++] = h; b[n++] = P.levels ? 1 : 0; }
    b.length = n; const o = SIG.a; if (o.length === n) { let same = true; for (let k = 0; k < n; k++) if (o[k] !== b[k]) { same = false; break; } if (same) { GROVE_BUILD.sigSkips = (GROVE_BUILD.sigSkips ?? 0) + 1; return true; } }
    { let w = -1; if (o.length === n) for (let k = 0; k < n; k++) if (o[k] !== b[k]) { w = k; break; } GROVE_BUILD.sigRuns = (GROVE_BUILD.sigRuns ?? 0) + 1; GROVE_BUILD.sigWhy = o.length !== n ? 'len ' + o.length + '>' + n : 'at ' + w; }
    SIG.a = b; SIG.b = o; return false;
  }

  let job = null, building = null, readyDone = null;
  /* the build order's state for this world (pickJob, noteView): the variants not yet started, and whether one is being built */
  const st = { pending: [], mid: true, reg: null };
  /** a variant's score for the queue: -2 a join (another world grew it), else the distance of its nearest tree that can be seen (in view and MIN_PX tall, or within NEAR_M), null none; 0 with no eye yet */
  function groupScore(g) {
    const V = GROVE_BUILD.view; if (!V.cam) return 0;
    if (g.ver === V.ver) return g.score; g.ver = V.ver;
    if (g.skey && st.reg?.get(g.skey)?.done) return (g.score = -2);
    const fr = viewFrustum(), pl = fr.planes, e = V.e, ex = e[12], ey = e[13], ez = e[14], H = g.H, me = service ? null : (group.updateWorldMatrix(true, false), group.matrixWorld.elements);
    const ms = me ? Math.hypot(me[0], me[1], me[2]) : 1; let best = Infinity;
    for (const it of g.list) {
      const s = it.scale * ms, lx = it.x, ly = it.y + H * 0.5 * it.scale, lz = it.z;
      const x = me ? me[0] * lx + me[4] * ly + me[8] * lz + me[12] : lx, y = me ? me[1] * lx + me[5] * ly + me[9] * lz + me[13] : ly, z = me ? me[2] * lx + me[6] * ly + me[10] * lz + me[14] : lz;
      const d = Math.hypot(x - ex, y - ey, z - ez); if (d >= best) continue;
      if (d < NEAR_M) { best = d; continue; }
      const r = H * 0.6 * s; if (2 * r * V.ps / d < MIN_PX) continue;
      let inside = true; const rm = r + 2; for (let p = 0; p < 6 && inside; p++) { const P = pl[p]; if (P.normal.x * x + P.normal.y * y + P.normal.z * z + P.constant < -rm) inside = false; }
      if (inside) best = d;
    }
    return (g.score = best === Infinity ? null : best);
  }
  /** the pending variant to build next (the lowest score; the first on a tie, so no eye keeps the old order), -1 none in view */
  function pickGroup() { let bi = -1, bs = Infinity; for (let i = 0; i < st.pending.length; i++) { const s = groupScore(st.pending[i]); if (s !== null && s < bs) { bs = s; bi = i; } } return bi; }
  // one variant at a time: grown, meshed, baked, then drawn (its levels, or its kinds on the LOD service); sliced is the forest's path
  function* buildSteps(sliced) {
    const groups = new Map();
    for (const it of items) { const desc = it.make(K); let g = groups.get(desc.key); if (!g) groups.set(desc.key, (g = { desc, list: [] })); g.list.push(it); }
    const reg = service && !stand && !/[?&]groveshare=0/.test(globalThis.location?.search ?? '') ? sharedKinds(service.lod) : null;   /* ?groveshare=0: every world its own kinds (the before) */
    const order = sliced && ORDER_ON; st.reg = reg; st.pending = [...groups.values()];
    for (const g of st.pending) { g.skey = reg ? sharedKey(name, g.desc, colours, K, impostorRes, castSmall) : null; g.H = Math.max(1, ...g.desc.roots.map((R) => R.H ?? 0)); g.ver = -1; }
    st.mid = !order;
    ONE_STATE.jleft = (ONE_STATE.jleft ?? 0) + st.pending.filter((g) => jungleOf({ desc: g.desc })).length;
    if (sliced) yield sceneBake.ready;   /* the scene's bake is read before a forest grows anything */
    while (st.pending.length) {
      let gi = 0;
      if (order) { st.mid = false; gi = pickGroup(); while (gi < 0) { yield PARK; gi = pickGroup(); } GROVE_BUILD.order.picks++; }
      const g = st.pending.splice(gi, 1)[0]; if (jungleOf({ desc: g.desc })) { g.desc.jleft = Math.max(1, ONE_STATE.jleft ?? 1); ONE_STATE.jleft = Math.max(0, (ONE_STATE.jleft ?? 1) - 1); } st.mid = true; st.picked = true; st.cur = order ? (g.score ?? 0) : 0;
      /*
 * THE SAME PLANT IS ONE SET OF KINDS. Every painted forest is its own field and world, and each registered its own kinds for the
 * same grown variant (same species, seed, height, colours and knobs): Sea 1 v6's 27 woods made 526 grove kinds for 1,922 trees (hazel 152 kinds for 848), past the old 128 table, and every
 * kind after the 128th never drew. A world now joins a variant another world on the same service already grew: its instances go into those kinds (no growth, no bake, no new kind).
 */
      let skey = g.skey;
      let E = skey ? reg.get(skey) : null;
      if (E && !E.done && !sliced) { E = null; skey = null; }   /* a world built in one go cannot wait for another's steps: it grows its own */
      if (E && !E.done && !E.failed) yield E.ready;   /* waits as a promise (the job steps aside), so the world growing it keeps its turn */
      /*
 * a join adds this world's copies to the owner's whole crown, which was admitted for the owner's copies only. When the crown has no
 * room left in the page's copies x clusters (lod-solid.js handle.room, meshlet-admit.js), this world's copies join the variant's CARDS twin instead (grown once a variant, no whole crown): the woods
 * the eye reaches first fill the budget (the queue follows the eye), the farther ones stay on cards
 */
      if (E && E.done && !E.failed && E.P?.crownWhole && E.P.solidKinds?.some((h) => typeof h.room === 'function' && h.room() < g.list.length)) { GROVE_BUILD.order.toCards = (GROVE_BUILD.order.toCards ?? 0) + 1; wholeNote('cards', 'over the meshlet budget of copies x clusters'); skey += '|cards'; g.desc = { ...g.desc, key: g.desc.key + '~cards', noWhole: true }; E = reg.get(skey) ?? null; if (E && !E.done && !E.failed) yield E.ready; }
      if (E && E.done && !E.failed && E.P) {
        GROVE_BUILD.at = 'join';
        /* a torn-down owner sets E.P.cancelAdd before handing the variant on, so every later joiner read it and added no trees (Sea 1 woods 1158 trees at 139 s, 0 at 199 s); the joiner starts false */
        const Pb = Object.create(E.P); Pb.cancelAdd = false; Pb.hiddenW = false; Pb.addOff = false; /* never the owner's hidden flags */ Pb.instances = []; Pb.joined = E; Pb.worldU = U; for (const it of g.list) { Pb.instances.push(it); it.proto = Pb; }
        const list = Pb.instances.map((it) => ({ x: it.x, y: it.y, z: it.z, scale: it.scale, yaw: it.yaw }));
        Pb.ids = []; whenSolidReady(E.P, Pb, () => { if (!Pb.cancelAdd && !Pb.addOff) { const L = TREE_MOVE ? placeList(Pb) : list; PLACED.late++; Pb.ids = E.P.kinds.map((h) => h.add(L)); } }); Pb.solidIds = E.P.solidKinds.map((h) => h.add(tintedList(Pb, list)));
        Pb.rigTok = E.P.rig ? E.P.rig.add(list, Pb.solidIds) : null;   /* a joined copy leans with the kind's rig */
        E.refs.add(Pb); protos.push(Pb); syncShown(); if (TREE_MOVE) placedProto(Pb);   /* a place changed while it joined */ GROVE_BUILD.at = 'next'; GROVE_BUILD.order.joins++; if (sliced) { st.mid = !order; yield; } continue;
      }
      E = skey ? { done: false, failed: false, refs: new Set(), P: null } : null; if (E) { E.ready = new Promise((r) => { E.resolve = r; }); reg.set(skey, E); }
      try {
        const P = (building = yield* buildProtoSteps(THREE, TSL, shaders, U, g.desc, { impostorRes, svc: service?.lod.nodes, bake: sliced && !/[?&]grovebake=0/.test(globalThis.location?.search ?? '') }));
        if (sliced) yield; GROVE_BUILD.at = 'levels';
        for (const it of g.list) { P.instances.push(it); it.proto = P; }
        if (!service && crownWanted(P, K) && crownCan(P, shaders) && (ownMeshletOK() || WHOLE || (P.desc.K ?? K)?.cardFree > 0 || !(jungleOf(P) || (STAND_TINT && P.U.standOn.value > 0)))) { const inStand = STAND_TINT && P.U.standOn.value > 0, lone = LEAF.on && !inStand && items.length <= HERO_N, standOwn = inStand || (jungleOf(P) && !lone); P.solidGeo = P.desc.solidBlades ? yield* bladeCrownSteps(THREE, P) : yield* crownGeometrySteps(THREE, P, standOwn && CROWN_WOOD !== null ? { share: Math.min(CROWN_WOOD, 0.2) } : { lone }); if (standOwn && !P.desc.solidBlades) P.solidGeo.userData.foliage = { from: 0, errScale: WHOLE_THIN };   /* a stand has hundreds of plants: the wood's leaf share and thinning, not one hero crown each */ P.solidSigV = solidSig(P); P.crown.route = 'own'; if (leafNew(P) && P.crown.lu && !P.desc.solidBlades && !standOwn) { P.crown.allLevels = true; P.noFar = true; P.crownOwnLeaf = true; }   /* real leaves at every distance, so no cards and no far picture are made */ if (jungleOf(P) || (STAND_TINT && P.U.standOn.value > 0)) P.crown.allLevels = true; }   /* a stand's own crown is every distance (the clusters make the levels); no cards under it */   /* a world drawing its own levels draws the card-free crown as its full-detail level */
        if (!service) { makeLevels(P); if (sliced) yield; }
        /*
 * a whole wood's crown draws no far card, so its 2 x N x N views were baked for nothing (and re-baked when they read empty): with whole woods on the
 * variant is registered first and baked only when it kept its cards (the budget, the route or the meshlet path said no)
 */
        const bakeFirst = !((WHOLE || jungleOf(P)) && service);
        if (bakeFirst && renderer && !P.noFar) { if (sliced) yield* bakeProtoSteps(THREE, renderer, P, U, true); else askBake(THREE, renderer, P, U); }
        if (service) { GROVE_BUILD.at = 'register'; yield* registerProto(THREE, P, K, service, name, castSmall || P.H >= 5 || P.instances.length <= 4, shaders); }
        if (!bakeFirst && renderer && !P.noFar && !P.crownWhole) { if (sliced) yield* bakeProtoSteps(THREE, renderer, P, U, true); else askBake(THREE, renderer, P, U); }
        protos.push(P); building = null; syncShown(); if (TREE_MOVE) placedProto(P);   /* a place changed while it was built and baked */ GROVE_BUILD.at = 'next'; if (P.bakeAgain && renderer) { P.bakeAgain = false; askBake(THREE, renderer, P, U); }   /* the bark changed while this one baked */
        if (E) { E.P = P; P.shared = E; P.worldU = U; E.refs.add(P); E.done = true; E.resolve(); }
      } finally { if (E && !E.done) { E.failed = true; E.resolve(); if (reg.get(skey) === E) reg.delete(skey); } }
      if (sliced) { st.mid = !order; yield; }   /* between variants the queue ranks this world against the others again */
    }
  }
  let ready = null;
  function build() {
    protos = []; ready = new Promise((r) => { readyDone = r; });
    if (!progressive) { runSteps(buildSteps(false)); readyDone?.(); return; }
    const me = (job = { gen: buildSteps(true), done: () => { if (job === me) job = null; readyDone?.(); },
      /* the queue's view of this world: its score (pickJob), the variants not started, and a park (nothing left in view: ready for this view) */
      prio: () => { if (st.mid || !st.pending.length) return MID + (st.cur ?? 0); let m = null; for (const g of st.pending) { const s = groupScore(g); if (s !== null && (m === null || s < m)) m = s; } return m; },
      pendingN: () => st.pending.length, isMid: () => st.mid && st.picked, cur: () => st.cur ?? 0, onPark: () => readyDone?.() });
    if (typeof progressive === 'object' && progressive.budget) GROVE_BUILD.budget = progressive.budget;
    GROVE_BUILD.jobs.push(me); kickBuild();
  }
  function makeLevels(P) {
    {
      const cap = P.instances.length;
      P.levels = [0, 1, 2].map(l => {
        const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), b = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
        a.setUsage(THREE.DynamicDrawUsage); b.setUsage(THREE.DynamicDrawUsage);
        const mk = (geo, mat, shadow) => {
          const g = new THREE.InstancedBufferGeometry(); g.index = geo.index;
          for (const [k, v] of Object.entries(geo.attributes)) g.setAttribute(k, v);
          g.setAttribute('iPos', a); g.setAttribute('pscale', b); g.instanceCount = 0;
          // castSmall false (a jungle): small plants in a crowd don't cast into the sun's shadow map (the stand map shades
          // them); a lone one still does. Hedges and field shrubs keep their shadows.
          /*
 * each level's geometry carries a bounding sphere of the instances
 * it drew this frame (update, below), so the mesh is culled per camera (the shadow cameras too); only the full-detail level casts, the mid level does not (near-only shadows)
 */
          g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0); g.boundingBox = new THREE.Box3();
          const m = tagMesh(new THREE.Mesh(g, mat), P, U); m.frustumCulled = true; m.castShadow = shadow && l === 0 && (castSmall || P.H >= 5 || cap <= 4); m.receiveShadow = false; group.add(m); return m;
        };
        // empty parts get no mesh (WebGPU refuses zero-size buffers)
        /* the card-free crown is the full-detail level (one instanced mesh, bark and leaves, placed once); the mid and far levels stay the cards' own */
        if (l === 0 && P.crown?.route === 'own' && P.solidGeo) {
          const SP = P.crownOwnLeaf ? splitCrown(THREE, P) : null, cm = new THREE.InstancedMesh(SP ? SP.bark : P.solidGeo, shaders.solidBark(), Math.max(1, cap)), M4 = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), S3 = new THREE.Vector3();
          P.instances.forEach((it, i) => cm.setMatrixAt(i, M4.compose(V.set(it.x, it.y, it.z), Q4.setFromAxisAngle(Y, it.yaw), S3.setScalar(it.scale))));
          { const col = new THREE.Color(); P.instances.forEach((it, i) => { const t = standTint(P, it); if (t != null) cm.setColorAt(i, col.setRGB(t[0], t[1], t[2])); }); if (cm.instanceColor) cm.instanceColor.needsUpdate = true; if (!SP && ownMeshletOK()) { cm.userData.meshlet = true; if (P.crown?.allLevels) P.crownWatch = whenClustered(cm); } }   /* hidden until its clusters exist: the plain draw has nine vertex buffers with the instance colour (the limit is eight) */   /* a stand's crown wears its shade as the instance colour; vouched for the hybrid where meshlets are on */
          cm.count = P.instances.length; cm.instanceMatrix.needsUpdate = true; cm.computeBoundingSphere(); cm.frustumCulled = true; cm.castShadow = castSmall || P.H >= 5 || cap <= 4; cm.receiveShadow = false; cm.userData.groveSolid = true; cm.userData.desc = P.desc.key; cm.userData.crownTarget = P.crown?.target ?? null; cm.userData.jungle = !!P.desc.jungle; cm.name = 'grove-crown-own'; { const pt = crownPt(P.solidGeo); if (pt) cm.userData.ptMaterial = pt; }
          if (SP) { const lm = new THREE.InstancedMesh(SP.leaf, crownMat(shaders, P), Math.max(1, cap)); lm.instanceMatrix = cm.instanceMatrix; if (cm.instanceColor) lm.instanceColor = cm.instanceColor; lm.count = cm.count; lm.boundingSphere = cm.boundingSphere; lm.castShadow = cm.castShadow; lm.receiveShadow = false; lm.name = 'grove-crown-leaves'; lm.userData.groveSolid = true; if (cm.userData.ptMaterial) lm.userData.ptMaterial = cm.userData.ptMaterial; cm.add(lm); }
          group.add(cm); P.crownMesh = cm; return { a, b, meshes: [], n: 0 };
        }
        if (P.crown?.allLevels && P.crownMesh) return { a, b, meshes: [], n: 0 };   /* no mid or far cards under a stand's solid crown */
        if (l < 2) return { a, b, meshes: [['bark', 'bark'], ['leaf', 'leaves'], ['blade', 'blades']].filter(([g]) => P.geo[l][g].index.count).map(([g, m]) => { const x = mk(P.geo[l][g], P.mats[m], true); x.userData.grovePart = g; return x; }), n: 0 };
        if (P.noFar) return { a, b, meshes: [], n: 0 };
        const quad = new THREE.PlaneGeometry(2, 2); quad.deleteAttribute('normal'); quad.deleteAttribute('uv');
        return { a, b, meshes: [mk(quad, P.mats.imp, false)], n: 0 };
      });
    }
  }
  /* THE SOLID NEAR BARK (solidNearWanted, top of the file). snLive: the hybrid on, not fallen back, and wanted (read at most twice a second) */
  const SN = { wanted: null, live: false, checkT: -1e9 }, snM = new THREE.Matrix4(), snR = new THREE.Matrix4(), snQ = new THREE.Quaternion(), snP = new THREE.Vector3(), snS = new THREE.Vector3(), snA = new THREE.Vector3(), snY = new THREE.Vector3(0, 1, 0);
  function snLive() {
    const now = performance.now(); if (now - SN.checkT < 500) return SN.live; SN.checkT = now;
    const H = globalThis.__meshlet; if (!H) return (SN.live = false);
    if (SN.wanted === null) SN.wanted = solidNearWanted();
    let s = null; try { s = H.state?.(); } catch (e) { s = null; }
    return (SN.live = !!SN.wanted && !!s?.on && !s.fellBack);
  }
  /** a variant's solid near bark: made once, the first time it can be used */
  function solidNearOf(P) {
    if (P.solidNear !== undefined) return P.solidNear; P.solidNear = null;
    const src = P.geo[0].bark, own = P.levels?.[0]?.meshes.find((x) => x.userData.grovePart === 'bark');
    if (!own || !src.index?.count || !src.attributes.normal || !src.attributes.buv || P.U.standOn.value > 0) return null;   /* a jungle stand keeps the stand map's shade: the dithered bark */
    const geo = solidBarkGeometry(THREE, P); geo.userData.clusterKey = solidClusterKey(P, geo);
    const m = new THREE.InstancedMesh(geo, shaders.solidBark(), Math.max(1, P.instances.length)); m.count = 0; m.frustumCulled = false; m.castShadow = own.castShadow; m.receiveShadow = false;
    m.name = `${name}|${P.desc.key}|bark.near-solid`; m.userData.meshlet = true; m.userData.groveSolid = true; m.userData.solidNear = true;
    group.add(m); own.userData.meshlet = false;   /* the dithered bark is never offered to the hybrid (r187 refuses its material) */
    P.solidGeo = geo; P.solidSigV = solidSig(P);   /* set() writes the colours and knobs into it again when they change */
    ver++;   /* the next update runs the level pass, which fills its near list */
    return (P.solidNear = { mesh: m, own, watch: whenClustered(m), list: [], sig: '' });
  }
  /** the near trees' instance matrices: place, turn, scale, then the one wind's lean (its L1, exactly as the leaves' shader: windOne, sdk/src/fields/wind.js cardWind with sectors off) */
  function snWrite(S) {
    const m = S.mesh, L = S.list, WU = ONE_WIND ? sceneWind().U : null;
    const k = WU ? WU.k.value : 0, t = WU ? WU.t.value : 0, dx = WU ? WU.dir.value.x : 0, dz = WU ? WU.dir.value.y : 0, lam = WU ? WU.lam.value : 1, cx = WU ? WU.cam.value.x : 0, cz = WU ? WU.cam.value.z : 0;
    const n = Math.min(L.length, m.instanceMatrix.count);
    for (let i = 0; i < n; i++) {
      const it = L[i]; snQ.setFromAxisAngle(snY, it.yaw); snM.compose(snP.set(it.x, it.y, it.z), snQ, snS.setScalar(it.scale));
      if (k > 0) {
        const A = k * (1 - SN_SMOOTH(WIND.reach[0], WIND.reach[1], Math.hypot(it.x - cx, it.z - cz))), lean = (0.5 + 0.5 * Math.sin(((it.x * dx + it.z * dz) / lam) * 6.2832 - t * WIND.speed)) * WIND.lean * A;
        if (lean) { snA.set(-dz, 0, dx).applyAxisAngle(snY, -it.yaw); snM.multiply(snR.makeRotationAxis(snA, lean)); }
      }
      m.setMatrixAt(i, snM);
    }
    m.count = n; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, Math.max(1, n) * 16); m.instanceMatrix.needsUpdate = true;
  }
  /** every frame (cheap): which bark draws. The solid one once its clusters exist and while it may be used; the dithered one otherwise. A moving one wind rewrites the near matrices (F12: only then) */
  function snUpkeep() {
    if (service) return; const live = snLive();
    for (const P of protos) {
      if (!P.levels) continue;
      const use = live && !globalThis.__noSolidNear && U.debug.value === 0 && U.bakeMode.value === 0 && (ONE_WIND || U.wind.value * U.windResponse.value < 1e-4);
      const S = use ? solidNearOf(P) : P.solidNear; if (!S) continue;
      S.watch.shown = use; if (!use && S.mesh.visible) S.mesh.visible = false;
      if (use && ONE_WIND) { const WU = sceneWind().U, sig = WU ? `${WU.t.value},${WU.k.value},${WU.dir.value.x},${WU.cam.value.x},${WU.cam.value.z}` : ''; if (sig !== S.sig) { S.sig = sig; snWrite(S); } }
      const on = P.levels[0].n > 0 && !(S.mesh.visible && S.mesh.count >= P.levels[0].n); if (S.own.visible !== on) S.own.visible = on;
    }
  }
  /*
 * A WORLD HIDDEN. On the LOD service its trees are instances in shared kinds (the service's group,
 * not this one), so a hidden flag hid nothing: hidden, this world's instances leave every kind (near, mid, far cards, the card-free crowns, the meshlet bark, the sway rig) and come back when shown.
 * A variant still building while hidden joins hidden (syncShown after each protos.push); cancelAdd stops a late whenSolidReady add. Off the service the group's flag does it.
 */
  var shownW;
  function syncShown() {
    const hide = shownW === false; group.visible = !hide;
    for (const P of protos) {
      const E = P.joined ?? P.shared, K = E?.P ?? P, sk = P.joined ? 'solidIds' : 'ownSolidIds';
      if (hide && !P.hiddenW) {
        P.cancelAdd = true; P.addOff = true; K.kinds?.forEach((h, i) => { if (P.ids?.[i]?.length) h.remove(P.ids[i]); }); K.solidKinds?.forEach((h, i) => { if (P[sk]?.[i]?.length) h.remove(P[sk][i]); });
        if (P.rigTok != null) K.rig?.remove(P.rigTok); P.ids = []; P[sk] = []; P.rigTok = null; P.hiddenW = true;
        /* the card-free near crowns (crownGateRun) are written by a visible world's update: with every world of the variant hidden nobody writes them, so they go here */
        const H = K.solidKinds?.[0], m = H?.meshes?.[0], refs = E?.refs?.size ? [...E.refs] : [P]; if (K.crownGate && m && refs.every((R) => R.cancelAdd)) { m.count = 0; const st = CGS.get(H); if (st) { st.near = 0; st.sig = ''; } }
      } else if (!hide && P.hiddenW) {
        const list = P.instances.map((it) => ({ x: it.x, y: it.y, z: it.z, scale: it.scale, yaw: it.yaw }));
        P.ids = (K.kinds ?? []).map((h) => h.add(list)); P[sk] = (K.solidKinds ?? []).map((h) => h.add(tintedList(P, list))); P.rigTok = K.rig ? K.rig.add(list, P[sk]) : null; P.hiddenW = false; P.cancelAdd = false; { const st = CGS.get(K.solidKinds?.[0]); if (st) st.sig = ''; }
      }
    }
    ver++;
  }
  function teardown() {
    if (job) { GROVE_BUILD.jobs.splice(GROVE_BUILD.jobs.indexOf(job), 1); try { job.gen.return(); } catch (e) { /* closed */ } job = null; }
    for (let P of building ? [...protos, building] : protos) {
      /* a variant shared with other worlds (buildSteps' join): this world's instances leave its kinds; the last world out disposes it, an owner leaving early hands its world's numbers on */
      P.cancelAdd = true;
      const E = P.joined ?? P.shared;
      if (E && E.P) {
        const own = P.joined ? P : E.P, ids = own === E.P ? E.P.ids : P.ids, sids = own === E.P ? E.P.ownSolidIds : P.solidIds;
        E.P.kinds?.forEach((h, i) => { if (ids?.[i]?.length) h.remove(ids[i]); }); E.P.solidKinds?.forEach((h, i) => { if (sids?.[i]?.length) h.remove(sids[i]); });
        E.P.rig?.remove(own === E.P ? E.P.rigTok : P.rigTok);
        if (own === E.P) { E.P.ids = []; E.P.ownSolidIds = []; } E.refs.delete(P); P.instances = [];
        if (E.refs.size) {
          if (own === E.P) { const next = [...E.refs][0]; E.P.U = next.worldU; for (const h of E.P.kinds ?? []) for (const m of h.meshes) m.userData.groveU = next.worldU; }
          continue;
        }
        const reg = sharedKinds(service.lod); for (const [k, v] of reg) if (v === E) reg.delete(k);
        if (P.joined) P = E.P;   /* the last one out disposes the variant itself */
      }
      if (Object.prototype.hasOwnProperty.call(P, 'rig')) { P.rig?.dispose(); P.rig = null; }   /* the variant's rig goes with its bark */
      if (P.wholeMB && globalThis.__wholeWoods) { globalThis.__wholeWoods.usedMB = Math.max(0, globalThis.__wholeWoods.usedMB - P.wholeMB); P.wholeMB = 0; }   /* the whole-woods budget back */
      for (const h of P.solidKinds ?? []) h.dispose(); P.solidKinds = []; P.solidGeo?.dispose(); P.solidGeo = null;   /* the bark on meshlets (its geometry shares the near level's buffers) */
      if (P.kinds) { for (const h of P.kinds) { gateDrop(service.lod, h); service.lod.unregister(h); } for (const g of P.svcGeo) g.dispose(); }
      else { for (const L of P.levels ?? []) for (const m of L.meshes) { group.remove(m); m.geometry.dispose(); } if (P.solidNear) { P.solidNear.watch.dead = true; group.remove(P.solidNear.mesh); P.solidNear.mesh.dispose(); P.solidNear = null; } }   /* the solid near bark (its geometry is P.solidGeo, disposed above) */
      if (P.crownMesh) { group.remove(P.crownMesh); P.crownMesh.dispose?.(); P.crownMesh = null; } if (P.crownSplit) { P.crownSplit.bark.dispose(); P.crownSplit.leaf.dispose(); P.crownSplit = null; }   /* its geometry is P.solidGeo, disposed above */
      for (const l of P.geo) { l.bark.dispose(); l.leaf.dispose(); l.blade.dispose(); }
      /* the materials are shared by every variant and world (makeShaders' shared): never disposed here */
      P.gone = true; P.dens.tex.dispose(); P.impA.dispose(); P.impB.dispose(); P.instances = [];
    }
    protos = []; building = null;
  }
  build();

  // per frame: wind clock, then every instance gets a level (or two, crossfading) from its distance
  let wholeRebuilt = false;
  const MC = new Float64Array(23);   /* the last matrix, wind and sun of this world */
  function update(dt = 1 / 60, wind = {}, camera = null) {
    motionTime += dt * K.motion;
    U.time.value = motionTime; crownLightSync();
    if (camera && job) noteView(THREE, camera, renderer);
    if (WHOLE && !wholeRebuilt && protos.some((P) => P.crownWhole) && globalThis.__meshlet?.state?.()?.fellBack) { wholeRebuilt = true; wholeNote('cards', meshletWhy()); teardown(); build(); return; }   /* the meshlet path fell back after the crowns were taken: the world again, on cards (once) */   /* the build queue follows the eye */
    const strength = wind.strength ?? wind.speed ?? 0.35;
    // the gust envelope is low-passed here as well, so even a jumpy host wind arrives heavy and slow
    gustState += (strength - gustState) * Math.min(1, dt * K.motion * (1.5 - K.damping));
    U.wind.value = gustState; U.gustiness.value = wind.gust ?? 0.7;
    const wd = wind.dir !== undefined ? (typeof wind.dir === 'number' ? compass(wind.dir) : wind.dir) : [1, 0];
    /* 239 worlds update every frame on Sea 1 and each walked its own children (updateMatrixWorld), inverted its matrix, wrote both model directions and built a frustum even when nothing had moved: only this group's own world matrix is taken now (the renderer updates the children), the inverse and the two directions are redone when the matrix, the wind or the sun moved, and the frustum only when the signature below misses (?treeupd=0 the old way) */
    if (TREE_UPD) group.updateWorldMatrix(true, false); else group.updateMatrixWorld();
    const ge = group.matrixWorld.elements, sd = U.sunDir.value; let mover = !TREE_UPD || wd[0] !== MC[16] || wd[1] !== MC[17] || sd.x !== MC[18] || sd.y !== MC[19] || sd.z !== MC[20]; for (let k = 0; k < 16 && !mover; k++) if (ge[k] !== MC[k]) mover = true;
    if (mover) { for (let k = 0; k < 16; k++) MC[k] = ge[k]; MC[16] = wd[0]; MC[17] = wd[1]; MC[18] = sd.x; MC[19] = sd.y; MC[20] = sd.z; m4.copy(group.matrixWorld).invert();
      U.windModel.value.set(wd[0], 0, wd[1]).transformDirection(m4).setY(0).normalize();
      U.sunModel.value.copy(U.sunDir.value).transformDirection(m4); }
    const eye = () => { if (camera) { frustum.setFromProjectionMatrix(m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), undefined, revOf(camera)); } };
    if (camera) { const ft = globalThis.document?.timeline?.currentTime ?? null; if (!TREE_UPD || ft === null || camera.__umwT !== ft) { camera.updateMatrixWorld(); camera.__umwT = ft; } }
    if (!TREE_UPD) eye();
    const camPos = camera ? v3.setFromMatrixPosition(camera.matrixWorld) : null;
    if (!service && !globalThis.__noSigSkip && sameSig(camera)) { snUpkeep(); return; }   /* nothing the levels read has changed */
    if (TREE_UPD && !service) eye();
    const counts = [0, 0, 0];
    if (service) {   /* the service culls and picks levels on the GPU; its counts arrive every few frames */
      gateRun(THREE, service.lod, camera, renderer);   /* empty levels hidden (once a frame per service, whichever world asks first) */
      crownGateRun(THREE, service.lod, camera, renderer, protos);   /* the card-free crowns of this world's near trees */
      const per = perKindOnce(service.lod);
      for (const P of protos) (per[P.hostKind] || []).forEach((n, l) => { if (l < 3) counts[l] += n; });
      api.lodCounts = counts; return;
    }
    for (const P of protos) {
      for (const L of P.levels) { L.n = 0; (L.bb ??= [0, 0, 0, 0, 0, 0]).fill(Infinity, 0, 3).fill(-Infinity, 3, 6); }
      const SNL = P.solidNear ? P.solidNear.list : null; if (SNL) SNL.length = 0;   /* the near trees of the solid bark */
      const reach = Math.hypot(P.impC.x, P.impC.z) + P.impR * 1.05, cy = P.impC.y, ry = P.impR * 1.05;   /* the crown's sphere round its centre (any yaw), not a cube round the root: an 80 m box under a 24 m tree put the playground's effector underground */
      for (const it of P.instances) {
        const s = it.scale, sizeK = Math.max(P.H * s / 15, 0.3) * (P.desc.lodScale ?? 1);
        let w = [1, 0, 0];
        if (forced !== null) w = [forced === 0 ? 1 : 0, forced === 1 ? 1 : 0, forced === 2 ? 1 : 0];
        else if (camPos) {
          const c = Math.cos(it.yaw), sn = Math.sin(it.yaw), cx = P.impC.x * s, cz = P.impC.z * s;
          const wp = wpV.set(it.x + cx * c + cz * sn, it.y + P.impC.y * s, it.z + cz * c - cx * sn).applyMatrix4(group.matrixWorld); wpC.radius = P.impR * s * 1.4 + 4;
          if (!frustum.intersectsSphere(wpC)) continue;
          const d = wp.distanceTo(camPos) / Math.max(sizeK, 0.2), b = K.fade;
          const t1 = smooth(K.lodMid * (1 - b / 2), K.lodMid * (1 + b / 2), d), t2 = smooth(K.lodFar * (1 - b / 2), K.lodFar * (1 + b / 2), d);
          w = [1 - t1, t1 - t2, t2];
          if (P.noFar) w[2] = 0; /* thin things fade out: the dither keeps nothing for the far share */
          else if (!P.baked) { w[1] += w[2]; w[2] = 0; }
        }
        // complementary dither ranges: level 0 keeps [0, w0), level 1 [w0, w0 + w1), level 2 the rest
        let lo = 0;
        for (let l = 0; l < 3; l++) {
          if (w[l] < 0.002 || (l === 2 && P.noFar)) continue;
          const L = P.levels[l], hi = l === 2 || lo + w[l] > 0.998 ? 1.01 : lo + w[l];
          L.a.array.set([it.x, it.y, it.z, it.yaw], L.n * 4); L.b.array.set([s, lo, hi, it.phase], L.n * 4); L.n++; if (l === 0 && SNL) SNL.push(it);
          { const r = reach * s, y0 = it.y + (cy - ry) * s, y1 = it.y + (cy + ry) * s, B = L.bb; if (it.x - r < B[0]) B[0] = it.x - r; if (y0 < B[1]) B[1] = y0; if (it.z - r < B[2]) B[2] = it.z - r; if (it.x + r > B[3]) B[3] = it.x + r; if (y1 > B[4]) B[4] = y1; if (it.z + r > B[5]) B[5] = it.z + r; } lo = hi; counts[l]++;
        }
      }
      for (const L of P.levels) {
        L.a.clearUpdateRanges(); L.a.addUpdateRange(0, L.n * 4); L.a.needsUpdate = true;
        L.b.clearUpdateRanges(); L.b.addUpdateRange(0, L.n * 4); L.b.needsUpdate = true;
        for (const m of L.meshes) { m.geometry.instanceCount = L.n; m.visible = L.n > 0; if (L.n > 0) { const B = L.bb, gs = m.geometry.boundingSphere, gb = m.geometry.boundingBox; gb.min.set(B[0], B[1], B[2]); gb.max.set(B[3], B[4], B[5]); gb.getCenter(gs.center); gs.radius = gb.min.distanceTo(gb.max) / 2; } }
      }
      if (P.solidNear) { snWrite(P.solidNear); P.solidNear.sig = ''; }   /* the near list changed (snUpkeep below writes the wind's lean again) */
      if (P.crownMesh && !P.crownWatch) P.crownMesh.visible = P.crown?.allLevels ? P.instances.length > 0 : P.levels[0].n > 0;   /* the card-free crown shows while any tree is on the full-detail level (the mid cards dither in under it) */
    }
    snUpkeep();
    api.lodCounts = counts;
  }

  function set(next = {}) {
    const { colours: c, sun, leafBlock, ...kn } = next;
    if (leafBlock) shaders.LL?.set(leafBlock);   /* the leaf light block's own knobs (sharpness, thinness, ambient...), the same as B.set({ leafBlock }) of the ours engine: one uniform set */
    if (c) { applyColours(THREE, U, c); for (const P of protos) if (P.PU?.barkKind) P.PU.barkKind.value = barkCodeOf(P.desc, U); }
    if (sun) {
      if (sun.dir) U.sunDir.value.set(...sun.dir).normalize();
      if (sun.colour) U.sunCol.value.set(sun.colour).multiplyScalar(sun.strength ?? 1);
      else if (sun.strength !== undefined) U.sunCol.value.setScalar(sun.strength);
      if (sun.sky !== undefined || sun.skyColour) U.skyCol.value.set(sun.skyColour ?? 0xffffff).multiplyScalar(sun.sky ?? 1);
      if (Array.isArray(sun.ground)) { U.groundCol.value.setRGB(...sun.ground); U.groundOn.value = 1; }   /* linear rgb, the ground's light from below (the sky's ground colour and the sun bounced off the land) */
    }
    const rebuild = Object.keys(kn).some(n => KNOBS[n]?.rebuild && kn[n] !== K[n]); if (Object.keys(kn).some((n) => kn[n] !== K[n])) ver++;   /* the host sets colours, sun and the same knobs every frame: only a changed knob changes the levels */
    const bkCh = kn.barkKlein !== undefined && kn.barkKlein !== K.barkKlein, bdCh = kn.barkDetail !== undefined && kn.barkDetail !== K.barkDetail;
    K = { ...K, ...kn };
    for (const n of Object.keys(kn)) if (U[n] && KNOBS[n] && !KNOBS[n].rebuild) U[n].value = K[n];
    if (bkCh) { if (K.barkKlein > 0.5) shaders.bark.set({ on: K.barkKlein < 1.5, detail: K.barkDetail }); else shaders.bark.follow?.(); } else if (bdCh) shaders.bark.set({ detail: K.barkDetail });   /* only a CHANGED tree control moves the shared switch; 0 Scene goes back to the Env row */   /* the Bark switch and the Bark detail slider: the shared uniforms (the last world set wins, as the crown light's) */
    crownLightSync();
    /* the solid bark carries its world's colours and knobs in its attributes: written again when they change (the host sets the same ones every frame: compared first) */
    if (!rebuild) for (const P of protos) if (P.solidGeo) { const s = solidSig(P); if (s !== P.solidSigV) { P.solidSigV = s; if (P.crown) { recolourCrown(THREE, P, P.solidGeo); splitColours(P); P.solidGeo.userData.clusterKey = crownKeyOf(P, P.solidGeo); } else { solidBarkGeometry(THREE, P, P.solidGeo); P.solidGeo.userData.clusterKey = solidClusterKey(P, P.solidGeo); } } }
    if (rebuild) { teardown(); build(); if (!service) update(0); }
    // crownSmooth bends the leaf normals the impostors were baked with: rebake once the slider rests
    else if ('crownSmooth' in kn && renderer) rebake();
    return api;
  }

  const api = {
    group, uniforms: U, lodCounts: [0, 0, 0],
    get ready() { return ready; }, get building() { return !!job && !job.parked; },   /* a parked world (nothing left in view to build) is not building */
    get waiting() { return job ? st.pending.length : 0; },
    get knobs() { return { ...K }; },
    get protos() { return protos; },
    /* the items' places changed (a placed tree moved, turned, grew): every taker of every variant reads them again */
    placed() { PLACED.calls++; for (const P of protos) placedProto(P); ver++; return api; },
    lod(level) { ver++; forced = level === null || level === 'auto' ? null : level; if (service && forced !== null) console.warn('trees: forced LOD is ignored under the LOD service (use lod.setQuality)'); return api; },
    set, update, setShown(on) { shownW = !!on; syncShown(); return api; }, get shown() { return shownW; },
    bake(r) { ver++; renderer = r; for (const P of protos) if (!P.baked && !P.noFar) askBake(THREE, r, P, U); return api; },
    anchors: () => anchorsOf(protos, group),
    // the same switch points in the shared LOD service's terms (lod-service.js register(): level i drawn while the
    // bound covers â‰¤ maxPixels, px = 2rÂ·projScale/d), so a port keeps what was tuned here
    lodPixels(view = {}) {
      return protos.map(P => { const T = protoPixels(P, K, view); return { key: P.desc.key, radius: +P.impR.toFixed(2), levels: [Infinity, T.mid], impostor: P.noFar ? null : T.far }; });
    },
    get stats() {
      const p = protos.map(P => P.stats);
      return { protos: protos.length, instances: items.length, lod: api.lodCounts, tris0: p.reduce((s, x) => s + x.tris0, 0), tris1: p.reduce((s, x) => s + x.tris1, 0),
        buildMs: +p.reduce((s, x) => s + x.totalMs, 0).toFixed(1), bakeMs: +p.reduce((s, x) => s + (x.bakeMs || 0), 0).toFixed(1), perProto: p };
    },
    dispose() { shaders.bark.subs?.delete(barkSub); rebake.cancel(); teardown(); group.removeFromParent(); },
  };
  group.userData.groveWorld = { get asked() { return items.length; }, get placed() { return protos.reduce((s, P) => s + P.instances.length, 0); }, get building() { return !!job && !job.parked; }, get waiting() { return job ? st.pending.length : 0; }, get shared() { return protos.filter((P) => P.joined).length; }, get solid() { return protos.filter((P) => P.solidKinds?.length).length; }, get protos() { return protos.length; } };   /* what the kinds checks count */
  /* off the LOD service the instances are written once here, every one at its own place (level 0, no camera), so a world draws from its first frame; update(camera) then culls and picks levels */
  group.userData.treeStats = () => api.stats;   /* the playground's triangle readout (web/library-play-meshlets.js) */
  if (!service) update(0);
  return api;
}

// where climbers and epiphytes can hold on, in world space: forks, limbs and the trunk surface of every instance
function anchorsOf(protos, group) {
  const out = [];
  group.updateMatrixWorld();
  const e = group.matrixWorld.elements, toW = (x, y, z) => [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]];
  for (const P of protos) {
    if (!P.G && !P.anchors) continue;   /* a variant from the scene bake has no grown skeleton */
    if (!P.anchors) {
      const G = P.G, A = P.anchors = [];
      for (let i = 0; i < G.n; i++) {
        if (G.flag[i] & F_GONE || G.parent[i] < 0) continue;
        const r = G.r[i], live = G.kids[i].filter(c => !(G.flag[c] & F_GONE)).length;
        const type = G.flag[i] & F_TRUNK ? 'trunk' : live >= 2 && r > 0.05 ? 'fork' : G.order[i] === 1 && r > 0.04 && i % 3 === 0 ? 'limb' : null;
        if (type) A.push({ type, p: G.p(i), r, dir: norm3([G.x[i] - G.x[G.parent[i]], G.y[i] - G.y[G.parent[i]], G.z[i] - G.z[G.parent[i]]]) });
      }
    }
    for (const it of P.instances) {
      const c = Math.cos(it.yaw), s = Math.sin(it.yaw), k = it.scale;
      const tr = (v, w) => [v[0] * c + v[2] * s, v[1], v[2] * c - v[0] * s].map((q, j) => q * k + (w ? [it.x, it.y, it.z][j] : 0));
      for (const a of P.anchors) { const p = tr(a.p, 1), d = tr(a.dir, 0); out.push({ type: a.type, p: toW(...p), r: a.r * k, dir: d, item: it }); }
    }
  }
  return out;
}

const itemFrom = (t, i, make) => {
  const r = rng((t.seed ?? i + 1) * 101 + 17);
  return { x: t.x ?? 0, y: t.y ?? 0, z: t.z ?? 0, yaw: t.yaw ?? r() * Math.PI * 2, phase: r() * 6.283, scale: t.scale ?? 1, make };
};

// ---------------------------------------------------------------- public
export function createTree({ THREE, TSL, renderer = null, species = 'oak', seed = 1, height, knobs = {}, colours, impostorRes = 2048, service = null }) {
  const item = itemFrom({ seed, yaw: 0 }, 0, K => describeTree({ species, seed, height, knobs: K }));
  return createWorld({ THREE, TSL, renderer, colours, knobs, items: [item], impostorRes, service });
}

// two or more trees grown together: one colonisation, shared attractors, so the crowns compete and merge like real ones
export function describeGrove({ members, seed = 1, K }) {
  const roots = members.map((m, i) => describeRoot(m.species, {
    x: m.x, z: m.z, H: m.h ?? SPECIES[m.species].height, seed: (m.seed ?? seed * 10 + i), K,
    // partners lean away from each other, as trees do when they grow up close
    lean: m.lean ?? 0.05, leanDir: m.leanDir ?? (Math.atan2(m.x - members.reduce((s, o) => s + o.x, 0) / members.length, -(m.z - members.reduce((s, o) => s + o.z, 0) / members.length)) * 180 / Math.PI),
  }));
  return { key: 'grove|' + members.map(m => `${m.species}@${m.x},${m.z}`).join('|') + '|' + seed, roots, K, seed, H: Math.max(...roots.map(r => r.H)) };
}
export function createGrove({ THREE, TSL, renderer = null, members, seed = 1, knobs = {}, colours, impostorRes = 2048, service = null }) {
  const item = itemFrom({ seed, yaw: 0 }, 0, K => describeGrove({ members, seed, K }));
  return createWorld({ THREE, TSL, renderer, colours, knobs, items: [item], impostorRes, service });
}

// many trees: a few grown variants per species, instanced; heights scale the variant
// stand: false (default) | 'map' | true. 'map' builds the canopy-cover map from the crowns (world.stand, for the host's
// ground and grass); true also shades the trees with it, so trunks and lower crowns inside the wood sit in their
// neighbours' shade with sun flecks (a lone tree adds none: its own crown already shades it). Measured on the 303-tree
// forest: +1.0 ms for about 6 % darker interiors, hence off by default. lod: { mid, far } overrides the knobs.
export function createForest({ THREE, TSL, renderer, trees, knobs = {}, colours, variants = 2, impostorRes = 1024, stand = false, lod = null, seed = 1, service = null }) {
  const items = trees.map((t, i) => {
    const sp = SPECIES[t.species], v = ((t.seed ?? i) % variants + variants) % variants;
    // per-tree knob overrides (e.g. edge trees with low crowns) make their own grown variant
    const it = itemFrom(t, i, K => { const d = describeTree({ species: t.species, seed: 1000 + v * 7, height: sp.height, knobs: { ...K, ...t.knobs } }); if (t.knobs) d.key += JSON.stringify(t.knobs); return d; });
    it.scale = (t.h ?? sp.height) / sp.height; return it;
  });
  let map = null;
  if (stand) {
    map = makeStandMap(THREE, 512);
    const K = { ...knobDefaults(), ...knobs };
    const crowns = trees.map(t => {
      const sp = SPECIES[t.species], h = t.h ?? sp.height, k = { ...K, ...t.knobs };
      const base = Math.min(0.9, sp.crown.base * k.crownBase);
      return { x: t.x, z: t.z, h, R: sp.crown.width * k.crownWidth * h * 0.95, mid: h * (base + sp.crown.top) / 2 };
    });
    // crowding: how many neighbours' crowns reach this one (0 alone, 1 from three up)
    const crowd = c => Math.min(1, crowns.filter(o => o !== c && Math.hypot(o.x - c.x, o.z - c.z) < (o.R + c.R) * 0.9).length / 3);
    fillStandMap(map, crowns, { seed, weight: crowd });
  }
  const K2 = lod ? { ...knobs, lodMid: lod.mid, lodFar: lod.far } : knobs;
  const w = createWorld({ THREE, TSL, renderer, colours, knobs: K2, items, impostorRes, stand: stand === true ? map : null, service });
  if (map) { w.stand = map; const d = w.dispose; w.dispose = () => { d(); map.tex.dispose(); }; }
  return w;
}
