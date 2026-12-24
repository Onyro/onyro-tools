// the web copies re-synced from this file after the held Hive panel merge was reverted Botany recipes: trees by species (Weber & Penn architecture + space colonization), flowers for close-ups (22 species: curved translucent petals, buds that open, drifts, hanging racemes, vases; blooms.js, petals.js, petalmat.js), climbers, pots, shared materials, seasons, wind, LOD. const botany = createBotany({ THREE, TSL, renderer, wind, colliders }, { tier: 'desktop' | 'phone' | 'high' }); const t = botany.tree('oak', { x: 0, z: 0 }); // one tree, full geometry: scene.add(t.group) const f = botany.treeField(list, { camera }); // many trees with near / impostor / billboard LOD botany.setSeason('autumn'); botany.update(camera, dt);

import { createMaterials } from './materials.js';
import { ENV_KEY, barkKlein, rekeyOn, BARK_STRETCH } from './bark-klein.js';
import { closeDetail, closeSwitchU, pixelAt } from '../../shading/close-detail.js'; import { barkReal } from './bark-real.js'; import { REAL_ROW } from './bark.js'; import { viewLight } from '../../shading/view-light.js';
import { detailLayers, shadowLean } from '../../shading/detail-layers.js';   /* the surface layers on the solid bark, its shadow lean */
import { activeGrowth, onGrowth, growthTable, setGrowth } from '../../shading/palette.js';
import { buildTree } from './build.js';
import { oursWanted, resolveTree, validateTree, treeDefaults, TREE_SCHEMA, treeRecipe, TREE_PRESETS, SEASONS, seasonOfWords, speciesRecipe, promptToBotany, findBotanyPresets, variantTree } from './params.js';
import { SPECIES, SPECIES_ORDER, NAMES } from './species.js';
import { groveNameOf } from './forms.js';   /* a tree's second form may draw on the grove engine where its first does not */
import { modelBuffers, instancedGeometry, writeInstances, blobMesh } from './geometry.js';
import { hashSeed } from './math.js';
import { cardFreeFromCards, cardFreeSteps, restCards } from './card-free.js';   /* our engine's card-free crown */
import { createTreeField } from './treefield.js';
import { createGroveTree, createHedgeRow, createBramblePatch, createTreePair, createIvyOn } from './grove/index.js';
import { createFlowers, FLOWERS, FLOWER_ORDER, HANGING_ORDER, POTS, CLIMBERS, MIXES, FLOWER_LOD } from './flowerfield.js';
import { createPetalMaterial } from './petalmat.js';
import { BLOOMS, BLOOM_ORDER, buildBloom, buildHanging, buildBouquet } from './blooms.js';
import { driftItems, assignSpecies } from './drift.js';
import { createCrownShade } from '../../materials/crown-shade.js';
import { buildArrangement, arrangementRecipe, ARRANGEMENT_STYLES, ARRANGEMENT_ORDER, ARRANGEMENT_SCHEMA, arrangementDefaults, validateArrangement, variantArrangement, VASES } from './arrangement.js';
import { flowerRecipe, flowerLookPatch, FLOWER_LOOK_KEYS, FLOWER_SCHEMA, flowerDefaults, validateFlower, resolveFlower, variantFlower, FLOWER_PRESETS, OBJECT_PRESETS } from './flowerparams.js';

export const BOTANY_TIERS = {
  phone: { q: 0.42, near: 13, nearMax: 10, maxCards: 3800, tile: 96, slots: 16, flowers: 0.35 },
  desktop: { q: 1, near: 30, nearMax: 36, maxCards: 15000, tile: 192, slots: 24, flowers: 1 },
  high: { q: 1.25, near: 44, nearMax: 64, maxCards: 16000, tile: 256, slots: 28, flowers: 1.4 },
};
/*
 * their worlds as botany objects (recipe botany-flower, object.kind as for pots and climbers;
 * with botany.hedge, bramble, treePair, ivy and flowers.meadowField): a laid hedgerow, a bramble patch, trees grown into one crown, an ancient oak in ivy, the meadow engine's five
 * meadows
 */
const obj = (id, name, kind, extra, tags, description, proxy) => ({ format: 'recipe-preset/1', id, name, recipe: 'botany-flower', seed: 1, params: { flower: 'poppy' }, object: { kind, ...extra }, palette: [], motion: { wind: 1, words: ['sways in the wind'] },
  interaction: { touch: 'sways', note: 'leaves and stems bend away from a walker' }, proxy, tags: ['botany', ...tags], description, lock: ['seed'], camera: null, searchText: [name, id, ...tags, description].join(' ').toLowerCase() });
export const WORLD_PRESETS = [
  obj('botany-hedgerow-laid', 'Laid hedgerow', 'hedge', { length: 24, height: 2.1, width: 1.6, laid: 1 }, ['hedge', 'hedgerow', 'laid hedge', 'hawthorn', 'hazel', 'field boundary', 'countryside', 'english'], 'A laid hedgerow of hawthorn, hazel and field maple along a line, 2 m high, grown on the grove engine.', { shape: 'box', w: 24, h: 2.1, d: 1.6 }),
  obj('botany-bramble-patch', 'Bramble patch', 'bramble', { radius: 1.6, height: 1.1 }, ['bramble', 'brambles', 'blackberry', 'thicket', 'hedge foot', 'woodland edge'], 'A bramble patch: arching canes that root again at their tips, a thicket at a hedge foot or a wood edge.', { shape: 'cylinder', radius: 1.6, height: 1.1 }),
  obj('botany-tree-pair-oak', 'Two oaks grown together', 'tree-pair', { members: [{ species: 'oak', x: -3.4, z: 0.4, h: 17, lean: 0.06 }, { species: 'oak', x: 3.6, z: -0.3, h: 15.5, lean: 0.07 }] }, ['two oaks', 'pair of trees', 'trees grown together', 'one crown', 'parkland', 'oak'], 'Two oaks grown into one crown, leaning away from each other where they meet.', { shape: 'cylinder', radius: 10, height: 17 }),
  obj('botany-tree-pair-oak-beech', 'Oak and beech sharing one crown', 'tree-pair', { members: [{ species: 'oak', x: -3.2, z: 0, h: 16 }, { species: 'beech', x: 3.2, z: 0.5, h: 20 }] }, ['oak and beech', 'pair of trees', 'one crown', 'woodland edge', 'parkland'], 'An oak and a beech grown into one shared crown.', { shape: 'cylinder', radius: 10, height: 20 }),
  obj('botany-ivy-oak', 'Ancient oak wrapped in ivy', 'ivy-tree', { species: 'oak', preset: 'oak-ancient', share: 1 }, ['ivy', 'ivy-clad tree', 'ancient oak', 'veteran tree', 'woodland', 'climber'], 'An ancient oak whose trunk is wrapped in climbing ivy, lobed sprays facing out.', { shape: 'cylinder', radius: 9, height: 19 }),
  ...[['meadow', 'English wildflower meadow', ['wildflower meadow', 'meadow', 'buttercups', 'daisies', 'clover', 'cow parsley', 'english']], ['poppyField', 'Poppy field', ['poppy field', 'poppies', 'red field', 'cornflowers']], ['lavenderRows', 'Lavender rows', ['lavender', 'lavender field', 'rows', 'provence', 'purple']], ['alpine', 'Alpine flowers', ['alpine meadow', 'gentians', 'mountain flowers', 'alpine']], ['onyro', 'Onyro florets', ['onyro', 'pearl florets', 'dream meadow', 'glowing flowers', 'pastel']]]
    .map(([k, name, tags]) => obj('botany-meadow-' + k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()), name, 'meadow-field', { preset: k, w: 20, d: 20 }, ['meadow', 'flowers', 'field', ...tags], name + ': a whole meadow on the meadow engine (drifts and clumps, full plants near, baked cards, a painted far speckle).', { shape: 'box', w: 20, h: 0.6, d: 20 })),
];
export const BOTANY_PRESETS = [...Object.values(TREE_PRESETS), ...Object.values(FLOWER_PRESETS), ...OBJECT_PRESETS, ...WORLD_PRESETS];
export { seasonOfWords, flowerRecipe, flowerLookPatch, FLOWER_LOOK_KEYS, FLOWER_SCHEMA, flowerDefaults, validateFlower, resolveFlower, variantFlower, FLOWER_PRESETS, OBJECT_PRESETS, FLOWERS, FLOWER_ORDER, HANGING_ORDER, POTS, CLIMBERS, MIXES, FLOWER_LOD, BLOOMS, BLOOM_ORDER, buildBloom, buildHanging, buildBouquet, driftItems, assignSpecies, buildArrangement, arrangementRecipe, ARRANGEMENT_STYLES, ARRANGEMENT_ORDER, ARRANGEMENT_SCHEMA, arrangementDefaults, validateArrangement, variantArrangement, VASES, SPECIES, SPECIES_ORDER, NAMES, TREE_SCHEMA, treeRecipe, TREE_PRESETS, SEASONS, speciesRecipe, promptToBotany, findBotanyPresets, variantTree, resolveTree, validateTree, treeDefaults, buildTree };

export function createBotany(env, opts = {}) {
  const { THREE } = env, tier = BOTANY_TIERS[opts.tier ?? 'desktop'], mats = createMaterials(env), models = new Map(), fields = [], B = {};
  { const pm = createPetalMaterial(env, mats); mats.petal = pm.material; mats.petalTex = pm.tex; mats.refreshPetals = pm.refresh; mats.petalBlend = pm.blend; }   /* the petal shader's block switch PB (0 the old terms, 1 the translucent block), set by B.set({ petalBlock }) */   // the flowers' heads: one shader for every petal (petalmat.js)
  const seasonState = { cur: { ...SEASONS.summer }, to: { ...SEASONS.summer }, name: 'summer', t: 1, dur: 1.2, from: { ...SEASONS.summer } };
  /** build (or fetch) the geometry of a tree: cached by the resolved dials and the seed; { bark, leaf, height, crown, radius, stats, buffers, buildMs } */
  B.model = (params, seed = 1, q = tier.q) => {
    const P = resolveTree(params), key = JSON.stringify([P.params, seed, q.toFixed(2), tier.maxCards]);
    let m = models.get(key); if (m) return m;
    const t0 = performance.now(); m = buildTree(P, seed, { q, maxCards: tier.maxCards }); m.buildMs = performance.now() - t0; m.P = P; m.key = key; m.buffers = { bark: modelBuffers(THREE, m.bark), leaf: modelBuffers(THREE, m.leaf) }; models.set(key, m); return m;
  };
  const meshOf = (mat, buffers, cap, name) => { const g = instancedGeometry(THREE, buffers, cap), mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.name = name; return mesh; };
  /** one tree at a place, full geometry (the arboretum, a hero tree). params: a species name or the dials. */
  B.tree = (what, place = {}) => {
    /* a species the grove engine draws (species.js grove key; place.grove false keeps ours) is its hero tree, updated by B.update like a field */
    { const pr = typeof what === 'string' ? { species: what } : what; if (groveNameOf(pr, SPECIES) && place.grove !== false && !oursWanted(pr)) { const g = createGroveTree(env, validateTree(pr), place, { SPECIES, service: place.service ?? null, progressive: place.progressive ?? null });   /* place.service shares the grove kinds */ g.bark = g.leaf = null; fields.push(g); const d = g.dispose; g.dispose = () => { g.disposed = true; d(); }; return g; } }
    const params = typeof what === 'string' ? { species: what } : what, seed = place.seed ?? params.seed ?? 1, m = B.model(params, seed, place.q ?? tier.q), group = new THREE.Group(), s = place.scale ?? 1;
    /* the card-free crown of our engine (card-free.js): the leaf cards become the species' own leaves as one opaque mesh; blossom and fruit stay cards */
    const cf = validateTree(params).crownLeaves === 'card-free' ? cardFreeOf(m) : null;
    const bark = meshOf(mats.bark, m.buffers.bark, 1, 'bark'), leaf = cf ? (cf.rest ? meshOf(mats.card, cf.rest, 1, 'leaves') : null) : meshOf(mats.card, m.buffers.leaf, 1, 'leaves'); group.add(bark); if (leaf) group.add(leaf);
    const crown = cf ? new THREE.InstancedMesh(cf.geometry, crownMat(), 1) : null; if (crown) { crown.name = 'ours-crown-cardfree'; crown.castShadow = place.shadow !== false; group.add(crown); }
    if (place.shadow !== false) { const bl = blobMesh(THREE, mats.blob, 1); bl.set([{ x: place.x ?? 0, y: place.y ?? 0, z: place.z ?? 0, r: m.radius * s * 0.85 }]); group.add(bl.mesh); }
    const item = { x: place.x ?? 0, y: place.y ?? 0, z: place.z ?? 0, scale: s, yaw: place.yaw ?? 0, seed: (hashSeed(m.key) % 1000) / 1000 };
    const place1 = () => { writeInstances(bark.geometry, [item]); if (leaf) writeInstances(leaf.geometry, [item]); if (crown) { crownM.compose(crownV.set(item.x, item.y, item.z), crownQ.setFromAxisAngle(crownY, item.yaw), crownS.setScalar(item.scale)); crown.setMatrixAt(0, crownM); crown.instanceMatrix.needsUpdate = true; crown.computeBoundingSphere(); } };
    place1();
    return { group, model: m, bark, leaf, crown, cardFree: cf?.stats ?? null, item, setPlace(p) { Object.assign(item, p); place1(); }, dispose() { bark.geometry.dispose(); leaf?.geometry.dispose(); crown?.dispose(); group.removeFromParent(); } };
  };
  /* our engine's card-free crown, made once per model (the leaf mesh's cards read back and laid with the species' own leaves) */
  const crownM = new THREE.Matrix4(), crownV = new THREE.Vector3(), crownQ = new THREE.Quaternion(), crownY = new THREE.Vector3(0, 1, 0), crownS = new THREE.Vector3(); let crownMatV = null;
  const crownMat = () => (crownMatV ??= Object.assign(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.FrontSide, roughness: 0.72, metalness: 0 }), { name: 'botany-crown-cardfree' }));
  const cardFreeOf = (m, o = {}) => { const g = cardFreeOfSteps(m, o); let r = g.next(); while (!r.done) r = g.next(); return r.value; };
  /* the same crown in steps (card-free.js cardFreeSteps; o.due says when a slice is spent), so a whole wood of our species builds its crowns without a freeze */
  const cardFreeOfSteps = function* (m, o = {}) {   /* o.target, a wood's leaner crown (treefield.js), kept apart from the full one */
    const wk = o.target ? 'cardFreeT' + o.target : 'cardFree'; if (m[wk] !== undefined) return m[wk];
    const t0 = performance.now(), C = yield* cardFreeSteps(m.leaf, { ...(o.target ? { target: o.target } : {}), backs: true, due: o.due }), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(C.position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(C.normal, 3)); g.setAttribute('color', new THREE.BufferAttribute(C.color, 3)); g.setIndex(new THREE.BufferAttribute(C.index, 1)); g.computeBoundingSphere();
    const R = restCards(m.leaf, C.rest.keepCards);
    return (m[wk] = { geometry: g, rest: R && R.tris ? modelBuffers(THREE, R) : null, stats: { ...C.stats, ms: +(performance.now() - t0).toFixed(1) } });
  };
  /*
 * the tree field's near crowns (treefield.js) take the same crown; its material for the meshlet path: opaque, one sided, the colours read as a plain
 * attribute (r187's meshlet pipeline refuses vertexColors and DoubleSide), one for every species
 */
  B.cardFreeOf = cardFreeOf; B.cardFreeOfSteps = cardFreeOfSteps; B.leafBacks = true; B.allCardFree = false; let crownSolidV = null, barkSolidV = null;
  /*
 * the crown's leaves take the light through them as the cards do (materials.js: the back lobe toward the sun and the shaded side's transmission), from the
 * same sun (U.sun, toward the sun; U.sunCol; U.trans, off while the impostors bake). A leaf's back face (leaf-crown.js withBacks) is turned from the sun when its front faces it, so the light comes through it
 */
  B.crownSolidMat = () => { if (crownSolidV) return crownSolidV; const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.72, metalness: 0 }), T = env.TSL; m.name = 'botany-crown-solid';
    if (T?.attribute) { const col = T.attribute('color', 'vec3'), U = mats.U; m.colorNode = col;
      if (U?.sun && T.normalWorld) { const nW = T.normalize(T.normalWorld), V = T.normalize(T.positionWorld.sub(T.cameraPosition)), ndl = T.dot(nW, U.sun), away = ndl.negate(), sm = (a, b, x) => T.smoothstep(a, b, x);
        const back = T.pow(T.max(T.dot(V, U.sun), 0), 4).mul(sm(-0.2, 0.3, away).mul(0.6).add(0.4)), thru = sm(-0.1, 0.5, away).mul(T.clamp(U.sun.y.mul(4), 0, 1));
        m.emissiveNode = col.mul(U.sunCol).mul(back.mul(0.55).add(thru.mul(0.5))).mul(T.vec3(1.04, 1.18, 0.78)).mul(U.trans).mul(0.6); } }
    return (crownSolidV = m); };
  /* our bark as the meshlet pipeline draws it beyond the near ring of a whole wood (treefield.js): its own colour per vertex (aCol, linear), no wind, no dither */
  /*
 * the surface layers reach it as they reach the near bark, in the tree's own metres; its shadow is
 * position only (shadowLean: the colour stays out of the shadow map)
 */
  B.barkSolidMat = () => { if (barkSolidV) return barkSolidV; const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.86, metalness: 0 }); m.name = 'botany-bark-solid'; const T = env.TSL;
    const setup = (M) => { if (!T?.attribute) return; const K = barkKlein(THREE, T), raw = T.attribute('color', 'vec3'), kind = T.floor(raw.y.mul(0.5).add(0.02)).toVar('sKind'), row = T.floor(raw.z.mul(0.5).add(0.02)).toVar('sRow'), cg = raw.y.sub(kind.mul(2)), c0 = T.max(T.vec3(raw.x, cg, T.min(raw.z.sub(row.mul(2)), T.mix(T.float(1), T.max(raw.x, cg).mul(1.3), T.step(0.95, raw.z)))), 0).toVar('sTint');   /* the cap: where a far level's triangle joins a stem with a row to a twig without one, the blue between them is no colour */
      /* the near bark's own colours: its kind's (the table), and its plates or dashes at real sizes while a pixel can hold them, their mean after (bark-real.js); New bark at 0: the plain tint, as before */
      const realC = () => { const k = T.max(kind.sub(1), 0), ca = mats.lvl(mats.barkRow(k, 2)).xyz.toVar(), cb = mats.lvl(mats.barkRow(k, 3)).xyz.toVar(), p = T.positionGeometry, on = T.step(0.5, kind).mul(K.own).mul(T.step(0.5, closeSwitchU(T))), RB = barkReal(T, THREE, { gate: on.mul(T.step(0.5, row)), p, T: T.vec3(0, 1, 0), N: T.normalGeometry, face: T.dot(T.normalize(T.normalViewGeometry), T.positionViewDirection), foot: p.y, row: (i) => mats.lvl(mats.barkRow(row.add(REAL_ROW), i)), a: ca, b: cb, px: pixelAt(T, T.positionWorld) });
        return T.mix(c0, c0.mul(T.mix(T.mix(ca, cb, 0.35), RB.col.mul(RB.ao), RB.on.mul(T.step(0.5, row)))), on); };
      const c = (K.ownHas ? realC() : c0).toVar('sBase'), LY = K.layersHas ? detailLayers(T, THREE, null, { L: K.layers, p: T.positionGeometry, size: T.float(1), axis: T.vec3(0, 1, 0), cavity: T.float(0.3) }) : null;
      M.colorNode = LY ? LY.apply(c) : c; const CD = closeDetail(T, THREE, { U: K.close.U, axis: T.vec3(0, 1, 0), stretch: BARK_STRETCH, upright: true }), c1 = CD.colour(LY ? LY.apply(c) : c).toVar('sClose');
      M.colorNode = c1; M.normalNode = CD.normalView(T.normalize(T.normalViewGeometry)); M.roughnessNode = T.clamp(T.float(0.86).add(CD.rough).add(LY ? LY.rough : 0), 0.05, 1); M.emissiveNode = viewLight(T, THREE, c1, { U: K.view.U, h: CD.h }); shadowLean(T, M); };
    setup(m); if (T?.attribute) rekeyOn(barkKlein(THREE, T), m, setup); return (barkSolidV = m); };
  /*
 * B.treeCopy(what, place) is B.tree's copy: every tree of the same model (dials and seed) stands in ONE bark, ONE leaf and
 * ONE shadow mesh (the pool doubles its capacity when full), so a tree placed again is one more instance, no new draw. Same handle shape as B.tree (group is an empty holder; the pool lives in
 * B.copyRoot, which the host adds to its scene once). Grove species stay B.tree's (their own engine).
 */
  const pools = new Map(); B.copyRoot = new THREE.Group(); B.copyRoot.name = 'botany-tree-copies';
  B.treeCopy = (what, place = {}) => {
    const params = typeof what === 'string' ? { species: what } : what; if (groveNameOf(params, SPECIES) && place.grove !== false && !oursWanted(params)) return B.tree(what, place); if (params.crownLeaves === 'card-free') return B.tree(what, place);   /* a card-free crown is its own mesh */
    const seed = place.seed ?? params.seed ?? 1, m = B.model(params, seed, place.q ?? tier.q); let P = pools.get(m.key);
    /*
 * the pool drew every copy at its FULL model (bark and leaf cards, about 130 k
 * triangles a willow) at every distance, with no impostor and no whole-woods crown: a tree placed with Add never got cheaper far away. The pool is now ONE tree field of its copies (createTreeField: the
 * near geometry, the impostors past the near ring, the whole-woods crown on meshlets when the path is live), the same LOD a carpet's trees have, built again a frame after a copy is added, moved,
 * shown, hidden or removed (the model, its impostor slot and its whole-woods kinds are kept, so a rebuild makes no new tree). The same model (dials and seed) as before: modelSeed. ?copytreefield=0 the old pool.
 */
    const FIELD = !/[?&]copytreefield=0(&|$)/.test(globalThis.location?.search ?? '');
    const make = (cap) => { const old = P?.meshes; const bark = meshOf(mats.bark, m.buffers.bark, cap, 'bark'), leaf = meshOf(mats.card, m.buffers.leaf, cap, 'leaves'), bl = blobMesh(THREE, mats.blob, cap); B.copyRoot.add(bark, leaf, bl.mesh); if (old) for (const o of old) { B.copyRoot.remove(o); o.geometry.dispose(); } return { bark, leaf, bl, meshes: [bark, leaf, bl.mesh], cap }; };
    if (!P) { P = FIELD ? { items: new Set(), field: null, due: false } : { items: new Set(), ...make(8) }; pools.set(m.key, P); }
    /* the field is made on the scene's LOD service when the host gives one (place.service, as a carpet's trees are): its whole-woods kinds are then the service's, shared with every wood, and the field
     * before a rebuild stays (hidden) until the new one has its crowns, so a moved tree never stands bare while its crown is clustered again */
    const rebuild = () => { P.due = false; const list = [...P.items].filter((t) => t.shown !== false).map((t) => ({ params, modelSeed: seed, x: t.x, y: t.y, z: t.z, scale: t.scale, yaw: t.yaw, seed: t.seed }));
      const E = B.env ?? env, prev = E.lod; if (place.service) E.lod = place.service; let f = null; try { f = list.length ? B.treeField(list, { variants: 1, grove: false }) : null; } finally { E.lod = prev; }
      const old = P.field; P.field = f; if (f) { f.group.name = 'botany-copy-field'; B.copyRoot.add(f.group); }
      if (P.retire) { P.retire.dispose(); P.retire = null; } if (!old) return; if (!f || f.whole?.state === 'off') { old.dispose(); return; }
      old.setShown?.(false); P.retire = old; const iv = setInterval(() => { if (P.retire !== old) { clearInterval(iv); return; } const st = f.whole?.state; if (f.disposed || st === 'on' || st === 'off') { clearInterval(iv); old.dispose(); P.retire = null; } }, 400); };
    /* a copy that only moved, grew or turned moves in place (field.setPlaces: no new field, the crowns keep their clusters); one added, removed, shown or hidden makes the field again, a frame later */
    const listNow = () => [...P.items].filter((t) => t.shown !== false);
    const write = FIELD ? () => { if (P.due) return; if (P.field && !P.retire && P.field.setPlaces?.(listNow())) return; P.due = true; (globalThis.requestAnimationFrame ?? ((f) => setTimeout(f, 16)))(rebuild); }
      : () => { const list = [...P.items].filter((t) => t.shown !== false); if (list.length > P.cap) Object.assign(P, make(Math.max(P.cap * 2, list.length))); writeInstances(P.bark.geometry, list); writeInstances(P.leaf.geometry, list); P.bl.set(list.map((t) => ({ x: t.x, y: t.y, z: t.z, r: m.radius * t.scale * 0.85 }))); };
    const item = { x: place.x ?? 0, y: place.y ?? 0, z: place.z ?? 0, scale: place.scale ?? 1, yaw: place.yaw ?? 0, seed: (hashSeed(m.key + '/' + P.items.size) % 1000) / 1000, shown: true }; P.items.add(item); write();
    return { group: new THREE.Group(), model: m, item, copy: true, field: () => P.field ?? null, setPlace(p) { Object.assign(item, p); write(); }, setShown(on) { item.shown = !!on; write(); }, dispose() { P.items.delete(item); write(); } };
  };
  /* the grove engine's other worlds: a hedgerow along a line, a bramble patch, two trees grown into one crown, ivy on a tree or a field's trunks; updated by B.update */
  const keep = (w) => { if (!w) return w; const d = w.dispose; w.dispose = () => { w.disposed = true; d(); }; fields.push(w); return w; };
  B.hedge = (line, o = {}) => keep(createHedgeRow(env, line, o)); B.bramble = (o = {}) => keep(createBramblePatch(env, o)); B.treePair = (members, o = {}) => keep(createTreePair(env, members, { ...o, SPECIES })); B.ivy = (host, o = {}) => keep(createIvyOn(env, host?.grove ?? host, o));
  B.treeField = (list, o = {}) => { const f = createTreeField(B, env, mats, tier, list, o); fields.push(f); return f; };
  B.crownShade = (knobs, t) => { const C = (B._crown ??= createCrownShade(THREE, env.TSL)); C.apply(mats.card, null, null, true); if (t) { const h = t.model.height * t.item.scale, r = Math.max(t.model.radius * t.item.scale, h * 0.3); C.setCrownWorld({ centre: [t.item.x, t.item.y + h * 0.64, t.item.z], radii: [r, h * 0.4, r] }); } if (knobs) C.set(knobs); return C; };   // crown shading: one tree's leaf cards, in the world form; not applied unless asked
  B._fields = fields; B.flowers = createFlowers(B, env, mats, tier);
  B.setSeason = (name, dur = 1.2) => {
    const to = typeof name === 'string' ? SEASONS[name] : name; if (!to) return; Object.assign(seasonState.from, seasonState.cur); seasonState.to = { ...to }; seasonState.name = typeof name === 'string' ? name : 'custom'; seasonState.t = 0; seasonState.dur = Math.max(dur, 0.001);
    if (dur <= 0) { seasonState.t = 1; Object.assign(seasonState.cur, to); mats.U.season.value.set(to.autumn, to.bare, to.blossom, to.fruit); mats.U.snow.value = to.snow ?? 0; for (const f of fields) f.seasonChanged?.(); }
  };
  B.season = () => seasonState.name;
  /** the season the words ask for (params.js seasonOfWords: snow, winter, autumn, spring), set over dur seconds; words that name none leave the trees as they are. -> the name or null */
  B.seasonFromWords = (words, dur = 1.2) => { const s = seasonOfWords(words); if (s) B.setSeason(s, dur); return s; };
  /* the cards take the colour at their own lightness; the impostor sheet is drawn again so the far trees follow */
  /* one leaf set written over the palette's leaf role through setGrowth (the reader's pink trees take the same path as a palette); null hands the palette's own leaves back */
  B.setLeafTint = (hex, amount = 0.85) => { const lighter = (h) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(String(h).slice(i, i + 2), 16) * 0.8 + 255 * 0.2).toString(16).padStart(2, '0')).join(''); setGrowth(hex ? { leaf: [{ id: 'tint', name: 'Tint', young: lighter(hex), mature: hex, autumn: hex, weight: 1 }], amount: { leaf: Math.max(0, Math.min(1, amount)) } } : { leaf: null }); };
  /** the palette's roles into the shared uniforms (materials.js): the leaf, bract and flower sets and how far they recolour; the far trees' impostor sheets are drawn again so they follow. g is null when no palette is in force: amounts 0, the species' own colours */
  const applyGrowth = (g) => {
    const U = mats.U, fill = (role, n, rowsU, set, cumU, amount) => { const rows = growthTable(role, n, g); if (!rows.length) { cumU.value.w = 0; return; } rows.forEach((r, i) => set(rowsU[i].value, r.set)); cumU.value.set(rows[0].cum, rows[1].cum, rows[2]?.cum ?? 2, g.amount?.[amount] ?? 0); };
    fill('leaf', 3, U.leafM, (v, s) => v.set(s.mature), U.leafCum, 'leaf'); fill('leaf', 3, U.leafY, (v, s) => v.set(s.young ?? s.mature), U.leafCum, 'leaf'); fill('leaf', 3, U.leafA, (v, s) => v.set(s.autumn ?? s.mature), U.leafCum, 'leaf');
    fill('bract', 3, U.bractR, (v, s) => v.set(s.hex), U.bractCum, 'bract'); fill('flower', 8, U.flowerR, (v, s) => v.set(s.hex), U.flowerCum, 'flower'); const fr = growthTable('flower', 8, g); U.flowerCum2.value.set(fr[3]?.cum ?? 2, fr[4]?.cum ?? 2, fr[5]?.cum ?? 2, fr[6]?.cum ?? 2);
    U.leafLift.value = g?.amount?.lift ?? 0;   /* how far the set's own lightness replaces the leaf's: 0 keeps the leaf's shading, higher reads paler (a high-value palette like Secret Garden) */
    for (const f of fields) f.rebake?.();
  };
  const offGrowth = onGrowth(applyGrowth); applyGrowth(activeGrowth());
  B.setSun = (dir, color, petalLight) => { if (dir) mats.U.sun.value.copy(dir).normalize(); if (color) mats.U.sunCol.value.copy(color); if (petalLight != null) mats.U.petalLight.value = petalLight; };
  /** the hook for species atlases painted later through the queue (nothing is called here): a texture of cut-out cards on an 8 x 16 grid, one tile per shape id (shapes.js SHAPES[i].id) */
  B.setSpeciesAtlas = (texture, mix = 1) => { if (texture) { mats.U.atlasMix.value = mix; mats.atlasTex.image = texture.image; mats.atlasTex.needsUpdate = true; } else mats.U.atlasMix.value = 0; };
  B.update = (camera, dt) => {
    mats.refreshTables(); mats.refreshPetals();
    for (let i = fields.length - 1; i >= 0; i--) if (fields[i].disposed) fields.splice(i, 1);          // a field that was disposed (a scene was cleared) is no longer updated
    if (seasonState.t < 1) { seasonState.t = Math.min(1, seasonState.t + dt / seasonState.dur); const k = seasonState.t * seasonState.t * (3 - 2 * seasonState.t), a = seasonState.from, b = seasonState.to; for (const key of ['autumn', 'bare', 'blossom', 'fruit', 'snow']) seasonState.cur[key] = (a[key] ?? 0) + ((b[key] ?? 0) - (a[key] ?? 0)) * k; const c = seasonState.cur; mats.U.season.value.set(c.autumn, c.bare, c.blossom, c.fruit); mats.U.snow.value = c.snow; if (seasonState.t >= 1) for (const f of fields) f.seasonChanged?.(); }
    for (const f of fields) f.update(camera, dt);
  };
  const BARK_DETAIL_MAP = Object.entries(ENV_KEY).map(([k, e]) => [e, k]);   /* one map, the new bark knobs included */
  B.set = (patch) => { if (patch.growSeconds != null) mats.U.growDur.value = patch.growSeconds; if (patch.petalLight != null) mats.U.petalLight.value = patch.petalLight; if (patch.windGain != null) mats.U.windGain.value = patch.windGain; if (patch.translucency != null) mats.U.trans.value = patch.translucency; if (patch.leafBlock) mats.leafBlock.set(patch.leafBlock); if (patch.petalBlock != null) mats.petalBlend.value = Math.max(0, Math.min(1, patch.petalBlock));   /* the leaf light-through block's own knobs (sharpness, thinness, ambient...) */ if (patch.leafVariety != null) mats.U.leafVar.value = patch.leafVariety; if (patch.collisionMargin != null) mats.U.colMargin.value = patch.collisionMargin; if (patch.groundY != null) mats.U.groundY.value = patch.groundY; if (patch.barkKlein != null || patch.barkDetail != null || BARK_DETAIL_MAP.some(([k]) => patch[k] != null)) mats.barkKlein.set({ on: patch.barkKlein != null ? patch.barkKlein > 0.5 : undefined, detail: patch.barkDetail, ...Object.fromEntries(BARK_DETAIL_MAP.map(([k, d]) => [d, patch[k]])), scene: !!patch.scene }); if (patch.barkFollow) mats.barkKlein.follow(); /* the Bark switch and the Bark detail slider */ };
  B.dispose = () => { offGrowth(); for (const f of fields) f.dispose?.(); fields.length = 0; models.clear(); };
  B.tier = tier; B.materials = mats; B.models = models; B.env = env;
  return B;
}
