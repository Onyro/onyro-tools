// THE GROVE ENGINE INSIDE BOTANY. One tree recipe (botany-tree): a species of species.js names its drawing engine. Species with a `grove` key draw with this engine (two-pass space colonisation, pipe-model radii, twigs and damage, leaf-spray atlas, a density grid for self-shadow, hemi-octahedral impostors, three-layer damped wind, dithered LOD that never pops, the shared LOD service); the rest keep our Weber & Penn build (build.js). Which species draws with which engine was judged side by side on the trees kit. groveOf(params) the grove species a botany-tree param set draws as, or null (our build) groveKnobs(params) our dials -> the engine's knobs (one name each: crown -> crownWidth, trunk -> crownBase, girth -> trunkGirth, fullness -> branchDensity, clumps -> clumping, depth -> selfShadow, windGain -> windResponse, lean degrees -> a share of the height; gnarl, leafSize, leafDensity and the grove's own knobs pass through) groveColours(params) the fitted colours (leafColor, leafColor2, barkColor) as the engine's appearance palette (leaf in shade, leaf in sun, bark), the species' palette for the rest createGroveField(env, items, o) many trees (items: { params, x, y, z, scale, yaw, seed }): one createForest per species and palette; { group, update(camera, dt), setSun, useLod, stats, dispose } createGroveTree(env, params, place) one hero tree (the same engine), the shape botany.tree returns sunFrom(root) the scene's sun and sky for the engine's own light (its leaves light themselves from a density grid: appearance colours, not albedo) The LOD service (sdk/src/recipes/lod-service.js): pass env.lod (a createLodService) and every part of every grown variant registers with it; without it the engine runs its own dithered levels. field.useLod(service) moves a standing field onto the service (it regrows once).
import { setBark } from '../bark.js';
import { createWorld, createGrove } from './trees.js';
import { createHedge, createBramble } from './hedge.js';
import { groveNameOf, FORMS } from '../forms.js';
import { createIvy } from './ivy.js';
import { SPECIES as GROVE } from './jungle-species.js';
import { describePlant } from './jungle.js';   /* the layered jungle stand is retired: a jungle is a forest carpet (recipes/jungle-carpets.js) */
import { PALETTES as JUNGLE_PALETTES } from './jungle-presets.js';
import { PALETTES, AGES, knobDefaults, KNOBS } from './tree-presets.js';
import { bloomSize } from '../blossom-skin.js'; import { LOCKED_ON } from '../../../speed/locked.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const hex = (h) => { const n = parseInt(String(h).replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const toHex = (c) => '#' + c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
const shade = (h, k) => toHex(hex(h).map((v) => v * k));
const mul = (a, b) => toHex(hex(a).map((v, i) => v * hex(b)[i] / 255));
/* how bright the engine's own light is against the scene's */
export const LIGHT_K = { sun: 0.85, sky: 1.5 };   /* no longer used to light the trees (they are lit by the scene's own lights); kept for callers that read it */
/*
 * under the scene's own photo light (scene.userData.lightFeed) the engine's
 * light is in the land's units: three lights a surface of colour c by c x E / pi (Lambert), so a crown's leaf colour under the same sun and sky reads as a field of that colour does,
 * at any exposure.
 */
export const SCENE_K = { sun: 1 / Math.PI, sky: 1 / Math.PI };

/** the grove species a param set draws as (a species of ours with a `grove` key), else null */
export function groveOf(params, SPECIES) { const g = groveNameOf(params ?? { species: null }, SPECIES); return g && GROVE[g] ? g : null; }   /* form 'second' is the species' better record (forms.js) */
/** our dials (a validated botany-tree param set) -> the engine's knobs */
export function groveKnobs(p, S) {
  const d = knobDefaults(), out = { ...d };
  for (const k of Object.keys(KNOBS)) if (p[k] !== undefined && typeof p[k] === 'number') out[k] = p[k];   /* the grove's own knobs live in TREE_SCHEMA under their own names */
  out.crownWidth = clamp(p.crown ?? 1, KNOBS.crownWidth.min, KNOBS.crownWidth.max) + Math.max(0, (p.crown ?? 1) - 2) * 0.8;   /* past 2 a broad parkland crown; up to 2 as before */
  if (S?.baseSize) out.crownBase = clamp((p.trunk ?? S.baseSize) / S.baseSize, KNOBS.crownBase.min, KNOBS.crownBase.max);
  out.trunkGirth = clamp(p.girth ?? 1, KNOBS.trunkGirth.min, KNOBS.trunkGirth.max);
  out.branchDensity = clamp(p.fullness ?? 1, KNOBS.branchDensity.min, KNOBS.branchDensity.max);
  if (p.clumps > 0) out.clumping = clamp(p.clumps, 0, 2);
  if (p.depth > 0) out.selfShadow = clamp(p.depth * 1.25, 0, 2.5);
  if (p.bloomStage != null && S?.bloomed) out.leafSize *= bloomSize(p.bloomStage);   /* a tree in bud, or with its petals down, wears small clusters */
  out.windResponse = clamp(p.windGain ?? 1, 0, 2);
  out.lean = clamp(Math.tan(((p.lean ?? 0) * Math.PI) / 180), 0, KNOBS.lean.max);
  const g2 = S?.formOf ? S.grove : p.form === 'second' ? FORMS[p.species] : null; if (g2 && GROVE[g2]?.under) { out.blossom = clamp((GROVE[g2].bloom?.dials === 'fruit' ? p.fruitAmount : S.blossom ? p.blossomAmount : 1) ?? 1, 0, 2); out.form = { droop: p.droop ?? 0, gaps: p.gaps ?? 1, broken: p.broken ?? 0.2, deadWood: p.deadWood ?? 0, tatter: p.tatter ?? 0.35, lean: p.lean ?? 0, leanDir: p.leanDir ?? 40, lift: Number.isFinite(p.trunk) ? +(p.trunk - (S.baseSize ?? 0.3)).toFixed(3) : 0, fruit: p.fruitAmount ?? 1 }; }   /* the better forms (../forms2.js) carry their flowers as geometry; no older species has the key, so its bake key holds */
  out.cardFree = p.crownLeaves === 'card-free' || p.cardFree > 0 ? 1 : 0;   /* the card-free crown, per tree or per species of a wood */
  return out;
}
/** the fitted colours as the engine's palette: leaf in shade (the summer leaf colour, darkened as a crown's shade is), leaf in sun (the young outer leaves'), bark (the species' palette bark times our tint) */
export function groveColours(p, g) {
  const reg = GROVE[g]?.region, base = reg ? JUNGLE_PALETTES[reg === 'borneo' ? 'borneo' : 'amazon'] : PALETTES[['olive', 'stonepine', 'cypress', 'aleppo'].includes(g) ? 'mediterranean' : 'summer'] ?? PALETTES.summer;
  /* a crown in bloom (the species' bloom share x the Blossom amount dial, in the Blossom colour) and the bee nests' colour */
  const B = GROVE[g]?.bloom, bloom = B ? { flower: (B.dials === 'fruit' ? p.fruitColor : p.blossomColor) ?? B.colour, bloom: +(B.share * clamp((B.dials === 'fruit' ? p.fruitAmount : p.blossomAmount) ?? 1, 0, 2)).toFixed(3), ...(p.bloomStage != null ? { stage: p.bloomStage } : null) } : {}, nest = GROVE[g]?.nests ? { nest: GROVE[g].nests.colour } : {};
  return { ...base, leaf: shade(p.leafColor ?? '#4d7a2e', 0.72), leafLit: shade(p.leafColor2 ?? '#7aa23c', 1.08), bark: mul(GROVE[g]?.barkColour ?? base.bark, p.barkColor ?? '#ffffff'), ...(setBark(p.barkColor) ? { barkOwn: true } : {}), ...bloom, ...nest, ...(GROVE[g]?.dryColour ? { dry: GROVE[g].dryColour } : {}) };   /* dryColour, a species' own dead leaf; a species' own fruit colour is forms.js TREE_OWN. barkColour: a species' own bark in place of the palette's (the tualang's silver-white) */
}
/** a forest's own colours over a species' palette (forest-colours.js resolveForestColours): main in shade and in sun, the accent and tip sets each tree may take (leafB, leafC with the shares in
 *  leafCum), the bark swatch; R without swatches (natural) leaves the species' own */
export function forestGroveColours(C, R) {
  const S = R?.swatches; if (!S) return C;
  const lit = (h) => shade(h, 1.08), dark = (h) => shade(h, 0.72);
  return { ...C, leaf: dark(S.main), leafLit: lit(S.main), leafB: dark(S.accent ?? S.main), leafLitB: lit(S.accent ?? S.main), leafC: dark(S.tip ?? S.main), leafLitC: lit(S.tip ?? S.main),
    leafCum: [R.cum?.[0] ?? 2, R.cum?.[1] ?? 2], ...(S.bark ? { bark: S.bark, barkUpper: S.bark, barkOwn: true } : {}) };
}
/** the scene's sun and sky, read from the lights in the scene the group stands in (the first directional light; a hemisphere light's sky) */
// the engine lights itself, so it must take the SAME light as everything else. When the photo light runs (sdk/src/light/rig.js adoptPhotoLight) it publishes scene.userData.lightFeed { dir, colour, strength, sky, skyColour, floor }: the fitted key, the fitted sky fill and the shade floor (the shade's least light, the same F every lit material gets), so the crowns' shade is never darker than the photo's. And the light is re-read whenever any of it changes (the fit moves the key and the fill without moving the sun: the old check on the direction alone left the crowns at the engine's default light of 1)
/* sunKey built two strings (toFixed on a dozen numbers) every frame for every field; sunSame compares the same numbers in place, no allocation */
const _n4 = (a, b) => a === b || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 5e-5), _c = (a) => a?.getHex?.() ?? a;
export const sunSame = (a, b) => { if (a === b) return true; if (!a || !b) return !a && !b; const da = a.dir, db = b.dir; if (!da || !db || da.length !== db.length) return false; for (let i = 0; i < da.length; i++) if (!_n4(da[i], db[i])) return false;
  if (!_n4(a.strength, b.strength) || !_n4(a.sky, b.sky)) return false; const ga = a.ground ?? [], gb = b.ground ?? []; if (ga.length !== gb.length) return false; for (let i = 0; i < ga.length; i++) if (!_n4(ga[i], gb[i])) return false;
  return _c(a.colour) === _c(b.colour) && _c(a.skyColour) === _c(b.skyColour); };
export const sunKey = (s) => (s ? [...s.dir, s.strength, s.sky, ...(s.ground ?? []), s.colour?.getHex?.() ?? s.colour, s.skyColour?.getHex?.() ?? s.skyColour].map((v) => (typeof v === 'number' ? +v.toFixed(4) : v)).join(',') : '');
const LIGHTS = new WeakMap(), frameNow = () => globalThis.document?.timeline?.currentTime ?? null;
function lightsOf(root) {
  const t = frameNow(), c = root && LIGHTS.get(root); if (c && t !== null && c.t === t) return c;
  let sun = null, hemi = null; root?.traverse?.((o) => { if (!sun && o.isDirectionalLight && o.visible !== false) sun = o; if (!hemi && o.isHemisphereLight) hemi = o; });
  const r = { t, sun, hemi }; if (root) LIGHTS.set(root, r); return r;
}
export function sunFrom(root) {
  const F = root?.userData?.lightFeed;
  if (F?.dir) return { dir: F.dir, colour: F.colour, strength: F.strength * SCENE_K.sun, sky: Math.max(F.sky, F.floor ?? 0) * SCENE_K.sky, skyColour: F.skyColour, ...(Array.isArray(F.ground) ? { ground: F.ground.map((v) => v * SCENE_K.sky) } : {}) };
  const { sun, hemi } = lightsOf(root);   /* SPEED: the walk once a frame per scene */
  if (!sun) return null;
  const d = sun.position.clone().sub(sun.target?.position ?? sun.position.clone().setScalar(0)).normalize();
  return { dir: [d.x, d.y, d.z], colour: sun.color, strength: sun.intensity * SCENE_K.sun, sky: (hemi ? hemi.intensity : 1) * SCENE_K.sky, skyColour: hemi ? hemi.color : '#ffffff' };
}
const sceneOf = (o) => { let r = o; while (r?.parent) r = r.parent; return r; };

/** many trees drawn by the engine: one world per species and palette (it shares one palette and grows `variants` per species) */
export function createGroveField(env, items, o = {}) {
  const { THREE, TSL, renderer } = env, group = new THREE.Group(); group.name = 'grove-trees';
  const SPECIES = o.SPECIES, by = new Map();
  for (const it of items) { const p = it.params, g = groveOf(p, SPECIES); if (!g) continue; const C = forestGroveColours(groveColours(p, g), o.colours), K = groveKnobs(p, SPECIES[p.species]), key = g + JSON.stringify(C) + JSON.stringify(K);
    let e = by.get(key); if (!e) by.set(key, (e = { g, C, K, trees: [] })); e.trees.push({ species: g, x: it.x ?? 0, y: it.y ?? 0, z: it.z ?? 0, h: (p.height ?? GROVE[g].height) * (it.scale ?? 1), seed: it.seed ?? e.trees.length + 1, yaw: it.yaw }); }
  let worlds = [], lod = env.lod ?? o.lod ?? null, lastSun = null, t0 = performance.now(), shown = true;
  /* a world per species and palette: its trees share `variants` grown variants (describePlant: trees, palms, herbs, bamboo, epiphytes), each instance scaled to its own height */
  /* with whole woods on a small card a wood grows one variant a species (each a crown of its own in the cluster pool); ?wholevariants=2 the two */
  const wholeSmall = (() => { try { const q = new URLSearchParams(globalThis.location?.search ?? ''); return LOCKED_ON.wholewoods === '1' && !!globalThis.__deviceBudget?.small && q.get('wholevariants') !== '2'; } catch { return false; } })();
  const V = o.variants ?? (wholeSmall ? 1 : 2), itemsOf = (e) => e.trees.map((t, i) => { const sp = GROVE[t.species], v = (((t.seed ?? i) % V) + V) % V, r = Math.sin((t.seed ?? i) * 12.9898) * 43758.5453;
    return { x: t.x, y: t.y, z: t.z, yaw: t.yaw ?? (r - Math.floor(r)) * Math.PI * 2, phase: ((r * 7) % 1 + 1) % 1 * 6.283, scale: t.h / sp.height, make: (K) => describePlant({ species: t.species, seed: 1000 + v * 7, height: sp.height, K }) }; });
  /*
 * A FOREST: o.forest, or a field of more than 12 trees, builds over frames (createWorld progressive: a variant at a time, its far-card bake a row
 * of views a step, a few ms a frame) and bakes its far cards at 512 (o.impostorRes; a lone tree or a small group keeps 1024): a forest's far cards stand 60 m out and beyond, and each
 * 1024 atlas pair held about 70 MB of multisampled targets on the card
 */
  const forest = o.forest ?? items.length > 12;
  const grow = () => { for (const w of worlds) w.dispose(); worlds = [...by.values()].map((e) => { const w = createWorld({ THREE, TSL, renderer, colours: e.C, knobs: e.K, items: itemsOf(e), impostorRes: forest ? (o.impostorRes ?? 512) : (o.impostorRes ?? 1024), progressive: forest, name: 'grove-' + e.g, castSmall: !GROVE[e.g]?.region, service: lod ? { lod, height: o.height, fov: o.fov } : null }); group.add(w.group); if (!shown) w.setShown?.(false); return w; }); };
  grow();
  const field = { group, worlds, count: items.length, stats: { buildMs: Math.round(performance.now() - t0), forests: worlds.length },
    /** the scene's light, read once and again when it moves (o.sun overrides: { dir, colour, strength, sky, skyColour }) */
    setSun(s) { lastSun = s; for (const w of worlds) w.set({ sun: s }); },
    update(camera, dt = 1 / 60, wind = o.wind ?? { strength: 0.3, dir: 60 }) {
      const s = o.sun ?? sunFrom(sceneOf(group)); if (s && !sunSame(s, lastSun)) field.setSun(s);
      for (const w of worlds) w.update(dt, wind, camera);
    },
    /* move onto the shared LOD service: every forest regrows once under it */
    useLod(service) { if (!service || service === lod) return field; lod = service; grow(); field.worlds = worlds; if (lastSun) field.setSun(lastSun); return field; },
    /* hide or show every tree of this field, on the LOD service too (trees.js setShown takes its instances out of the shared kinds) */
    setShown(on) { shown = !!on; group.visible = shown; for (const w of worlds) w.setShown?.(shown); return field; },
    get lodStats() { return worlds.map((w) => w.stats); },
    dispose() { for (const w of worlds) w.dispose(); group.removeFromParent(); } };
  return field;
}
/** one hero tree of a grove species, in the shape botany.tree returns ({ group, model, setPlace, dispose }) */
/* A HERO TREE KEEPS ITS DETAIL: a hero's levels swap at three times a field tree's distances (lodMid 32 m, lodFar 80 m for a 15 m tree become 96 and 240 m); one tree, so the cost is one tree's mesh */
export const HERO_LOD = 3;
export function createGroveTree(env, params, place = {}, o = {}) {
  const { THREE, TSL, renderer } = env, SPECIES = o.SPECIES, g = groveOf(params, SPECIES), S = SPECIES[params.species], seed = place.seed ?? params.seed ?? 1;
  /*
 * under the shared LOD service a world's trees are drawn from their
 * items' own positions, so this group's place, turn and scale were lost and every hero tree stood at (0, 0, 0). A hero tree draws itself (no service) until its item carries the place
 */
  /*
 * o.service (the scene's LOD service) makes a hero tree one instance of the grove's kinds shared on that service
 * (trees.js buildSteps joins a variant another world already grew: no growth, no bake, no new kind); its item carries the place, and setPlace moves the instance (no rebuild)
 */
  if (o.service) {
    const h1 = params.height ?? GROVE[g].height, sc0 = place.scale ?? 1, it = { x: place.x ?? 0, y: place.y ?? 0, z: place.z ?? 0, yaw: place.yaw ?? 0, phase: 1, scale: sc0, make: (K) => ({ ...describePlant({ species: g, seed, height: h1, K }), lodScale: o.lodScale ?? HERO_LOD }) };
    const w1 = createWorld({ THREE, TSL, renderer, colours: groveColours(params, g), knobs: groveKnobs(params, S), service: { lod: o.service }, items: [it], impostorRes: 1024, ...(o.progressive ? { progressive: o.progressive } : {}) }), group = new THREE.Group(); group.add(w1.group); group.userData.grove = w1;
    const t = { x: it.x, y: it.y, z: it.z, scale: sc0, yaw: it.yaw }, move = () => w1.placed();   /* the world carries the place to every taker (trees.js placed(): kinds, solid crown, the wind rig's rest pose) */
    return { group, world: w1, shared: true, model: { height: h1, radius: (GROVE[g].crown?.width ?? 0.5) * h1, grove: g, stats: w1.stats }, item: it, get ready() { return w1.ready; },
      update(camera, dt = 1 / 60, wind) { w1.update(dt, wind ?? { strength: 0.3, dir: 60 }, camera); },
      setPlace(p) { for (const k of ['x', 'y', 'z', 'yaw', 'scale']) if (p[k] !== undefined) t[k] = p[k]; Object.assign(it, t); move(); },
      dispose() { w1.dispose(); group.removeFromParent(); } };
  }
  const h = params.height ?? GROVE[g].height, w = createWorld({ THREE, TSL, renderer, colours: groveColours(params, g), knobs: groveKnobs(params, S), service: null,
    items: [{ x: 0, y: 0, z: 0, yaw: 0, phase: 1, scale: 1, make: (K) => ({ ...describePlant({ species: g, seed, height: h, K }), lodScale: o.lodScale ?? HERO_LOD }) }], impostorRes: 2048, ...(o.progressive ? { progressive: o.progressive } : {}) /* a placed tree may grow over frames (island-v2: two lone pines were 737 and 684 ms tasks) */ });
  const group = new THREE.Group(); group.add(w.group); group.userData.grove = w;   /* the engine's world on its group, so checks read its light (uniforms) */ group.position.set(place.x ?? 0, place.y ?? 0, place.z ?? 0); group.rotation.y = place.yaw ?? 0; group.scale.setScalar(place.scale ?? 1);   /* the tree is grown once at its height */
  const cw = (GROVE[g].crown?.width ?? 0.5) * h;
  return { group, world: w, model: { height: h, radius: cw, grove: g, stats: w.stats }, item: { x: place.x ?? 0, y: place.y ?? 0, z: place.z ?? 0 },
    update(camera, dt = 1 / 60, wind) { const s = sunFrom(sceneOf(group)); if (s) w.set({ sun: s }); w.update(dt, wind ?? { strength: 0.3, dir: 60 }, camera); },
    setPlace(p) { group.position.set(p.x ?? group.position.x, p.y ?? group.position.y, p.z ?? group.position.z); if (p.yaw !== undefined) group.rotation.y = p.yaw; if (p.scale !== undefined) group.scale.setScalar(p.scale); },
    dispose() { w.dispose(); group.removeFromParent(); } };
}
/** THE HAND-BACK'S OTHER WORLDS on the same engine, each with the scene's sun and the field shape (update(camera, dt), dispose): a laid hedgerow along a line (laid hawthorn, hazel and maple),
 *  a bramble patch, two or more trees grown into one crown (members: [{ species: our name, x, z, h, lean }]), and ivy climbing the trunks of any grove field or tree (its world) */
const wrap = (w, o = {}) => { let last = null; const sc = (g) => { let r = g; while (r?.parent) r = r.parent; return r; };
  return { group: w.group, world: w, stats: () => w.stats, anchors: w.anchors, update(camera, dt = 1 / 60, wind = o.wind ?? { strength: 0.3, dir: 60 }) { const s = sunFrom(sc(w.group)); if (s && sunKey(s) !== last) { last = sunKey(s); w.set({ sun: s }); } w.update(dt, wind, camera); }, dispose() { w.dispose(); } }; };
const PAL = (name) => PALETTES[name] ?? PALETTES.summer;
export function createHedgeRow(env, line, o = {}) { const { THREE, TSL, renderer } = env; return wrap(createHedge(line, { THREE, TSL, renderer, colours: o.colours ?? PAL(o.palette), seed: o.seed ?? 1, knobs: o.knobs ?? {}, height: o.height ?? 2.1, width: o.width ?? 1.6, laid: o.laid ?? 1, mix: o.mix, sprays: o.sprays ?? 0.6, ground: o.ground ?? null, where: o.where ?? null }), o); }
export function createBramblePatch(env, o = {}) { const { THREE, TSL, renderer } = env; return wrap(createBramble({ THREE, TSL, renderer, colours: o.colours ?? PAL(o.palette), x: o.x ?? 0, z: o.z ?? 0, radius: o.radius ?? 1.6, height: o.height ?? 1.1, seed: o.seed ?? 1, knobs: o.knobs ?? {}, ground: o.ground ?? null }), o); }
export function createTreePair(env, members, o = {}) { const { THREE, TSL, renderer } = env, SP = o.SPECIES ?? {}; const m = members.map((x) => ({ ...x, species: SP[x.species]?.grove ?? x.species }));
  return wrap(createGrove({ THREE, TSL, renderer, members: m, seed: o.seed ?? 1, knobs: o.knobs ?? {}, colours: o.colours ?? PAL(o.palette), service: env.lod ? { lod: env.lod } : null }), o); }
export function createIvyOn(env, host, o = {}) { const { THREE, TSL, renderer } = env, w = host?.world ?? host?.worlds?.[0] ?? host; if (!w?.anchors) return null; return wrap(createIvy(w, { THREE, TSL, renderer, colours: o.colours ?? PAL(o.palette), seed: o.seed ?? 1, share: o.share ?? 0.5, maxHeight: o.maxHeight ?? 9, stems: o.stems ?? 2, knobs: o.knobs ?? {} }), o); }
export { AGES as GROVE_AGES, GROVE as GROVE_SPECIES, JUNGLE_PALETTES };
