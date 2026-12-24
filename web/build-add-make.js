// build-add-make.js: One small adapter per recipe family, each on the family's own public entry point: botany trees, single flowers, pots and bouquets (recipes/botany: GAPS[recipe].create with one placement) furniture createFurniture with the material library (recipes/furniture, materials) vehicles one fleet (recipes/hard: defineVehicle, add per frame, flush) buildings createBuildings with one box (recipes/building.js) people a crowd: one people-system preset as a round patch of ground (recipes/people, createPeople) components a recipe of recipes as data (recipes/components: createComponent with the material library; its dressed strands through dress() and the organic recipes) The organic strand recipes are not here: they are stamps of the recipe brush's paint layer (web/build-recipe-paint.js), which grows them, saves them and undoes them already. make(rec) -> handle { group, X, xf, setGrow(k 0..1), setXform({ x, y, z, yaw, s, up }), update(now, dt), dispose() } rec: { family, recipe, preset (full, with params), params, seed, x, y, z, yaw, s, object?, wall? }
import { worldVary } from '/sdk/src/recipes/vary.js';
import { livedRow } from '/sdk/src/recipes/botany/lived.js';   /* a new carpet's Library trees have a history too */
import { dropTree } from '/sdk/src/recipes/drop-object.js';   /* a dropped drawing's objects fire dispose, so three r187 lets their render objects go */
import { askAgain } from '/sdk/src/speed/ask-again.js';
import { variationList, variationId } from "./library-variations.js";
import { PAD_FAMILIES, padRef, attachPad, villaLand } from "./build-add-pad.js";
import { pinPivot, carriesPlace } from './build-root-pivot.js';   /* rec.pivot, the item's base */
import { loadSched, yieldTask } from '/sdk/src/speed/scheduler.js';
import { refreshBoxes } from '/sdk/src/recipes/ground-boxes.js';   /* a frame's ground joins refresh their own boxes */
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export function createMakers(C) {
  const { THREE, TSL, scene, camera } = C, Q = new URLSearchParams(location.search), PLANT_TILES = Q.get('planttiles') !== '0', phone = Q.get('tier') === 'phone' || (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) <= 820), tier = phone ? 'phone' : 'desktop';
  const root = new THREE.Group(); root.name = 'adds'; scene.add(root);
  const S = { env: null, wind: null, ownWind: false, bot: null, ownBot: false, gaps: null, furn: null, lib: null, hard: null, fleet: null, look: null, vehicles: new Map(), bld: null, n: 0 };
  // the shared env: the recipe scene's own wind and colliders when it has them (so added plants move with the rest), else our own
  async function envOf() {
    if (S.env) return S.env; const rec = C.rec?.();
    if (rec?.wind) { S.wind = rec.wind; S.env = { THREE, TSL, renderer: C.renderer, wind: rec.wind, colliders: rec.colliders }; return S.env; }
    const I = await import('/sdk/src/recipes/index.js'); S.wind = I.createWind(THREE, TSL, { strength: 0.4, gust: 24 }); S.ownWind = true; S.env = { THREE, TSL, renderer: C.renderer, wind: S.wind, colliders: I.createColliders(THREE, TSL, 8) }; return S.env;
  }
  if (Q.get('stringytest') === '1') import('/sdk/src/recipes/tree-check.js').then((m) => m.install({ envOf })).catch((e) => console.warn('[stringytest]', e?.message ?? e));   /* ?stringytest=1 gives the page window.__stringyTest.run(), every tree slider min against max on the GPU build */
  const sun = () => { const A = C.getLook?.()?.atmosphere ?? {}, az = (A.sunAzimuth ?? 135) * Math.PI / 180, el = (A.sunElevation ?? 35) * Math.PI / 180, c = A.sunColour ?? [1, 0.95, 0.85]; return { dir: new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize(), col: new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace), el: A.sunElevation ?? 35 }; };
  async function botany() {
    if (S.bot) return S.bot; const rec = C.rec?.();
    if (rec?.botany) { S.bot = rec.botany; return S.bot; }   // a natural scene already grows real trees: the same materials, sun and update
    /* one botany for the page even when items ask at once (two callers each made their own while the import was awaited); its make timed into __forestT */
    return (S.botP ??= (async () => { const B = await import('/sdk/src/recipes/botany/index.js'), env = await envOf(); if (S.bot) return S.bot; const tB = performance.now(); S.bot = B.createBotany(env, { tier }); const s = sun(); S.bot.setSun(s.dir, s.col); S.ownBot = true;
      const d = performance.now() - tB; if (d > 30) (globalThis.__forestT ??= []).push(['createBotany', Math.round(d), Math.round(tB)]); return S.bot; })().catch((e) => { S.botP = null; throw e; }));
  }
  async function materialLib() { if (S.lib) return S.lib; const M = await import('/sdk/src/materials/index.js'), env = { THREE, TSL, renderer: C.renderer }; S.lib = M.createMaterialLibrary(env); try { const p = camera.position, probe = M.createProbe(env, scene, { position: [p.x, Math.max(1.2, p.y), p.z], size: phone ? 64 : 128 }); S.lib.setProbe(probe); } catch (e) { console.warn('add: probe', e); } try { await S.lib.surfaceReady?.(); } catch (e) { console.warn('add: surface materials', e); } return S.lib; }
  async function fleet() {
    if (S.fleet) return S.fleet; const H = await import('/sdk/src/recipes/hard/index.js'); S.hard = H; S.look = new H.HardLook(THREE, TSL); const s = sun(); S.look.set(s.el < 4 ? 'night' : s.el < 14 ? 'dusk' : 'day', true);
    S.fleet = H.createFleet({ THREE, TSL, renderer: C.renderer }, { look: S.look, tonemap: true, cull: true, tier, lodScale: 1 }); root.add(S.fleet.group); return S.fleet;
  }

  // ---- every handle carries its transform X { x, y, z, yaw, s, up? }. setXform(patch) moves, turns, scales or leans it at once, without building it again; xf says what it allows ({ lift } or null when it is fixed to a wall or is a drift).
  const UPV = new THREE.Vector3(0, 1, 0), qLean = new THREE.Quaternion(), vLean = new THREE.Vector3();
  /** an object's rotation: the turn about up, then its lean (the up attribute) */
  const orient = (obj, yaw, up) => { obj.quaternion.setFromAxisAngle(UPV, yaw); if (up) { qLean.setFromUnitVectors(UPV, vLean.set(up[0], up[1], up[2]).normalize()); obj.quaternion.premultiply(qLean); } };
  const X0 = (rec) => ({ x: rec.x, y: rec.y, z: rec.z, yaw: rec.yaw ?? 0, s: rec.s ?? 1, up: rec.up ?? null });

  /** a single botany object or tree: grows by its own scale (botany places its instances by x, y, z, yaw and scale; a lean is kept as the attribute but not drawn) */
  /*
 * THE BOTANY WORLDS: a laid hedgerow, a bramble patch, trees grown into one crown, an ancient oak in ivy, the meadow engine's
 * meadows. Each is a world-space field the botany update drives (B.update); it is made at the click and fixed there (delete and place again to move it), standing on the ground
 * height of the click (the grove engine has no ground function: a hedge across a slope floats at its far end).
 */
  async function makeWorld(rec, b) {
    const o = rec.object, s = rec.s || 1, X = X0(rec), M = await import('/sdk/src/recipes/botany/index.js'), gyf = (x, z) => (C.gy ? C.gy(x, z) : 0), seed = rec.seed ?? 1; let w, stands = false;
    if (o.kind === 'hedge') { const L = (o.length ?? 24) * s, c = Math.cos(rec.yaw || 0), si = Math.sin(rec.yaw || 0); w = b.hedge([[rec.x - c * L / 2, rec.z + si * L / 2], [rec.x + c * L / 2, rec.z - si * L / 2]], { height: (o.height ?? 2.1) * s, width: (o.width ?? 1.6) * s, laid: o.laid ?? 1, seed, ground: gyf, where: rec.where }); stands = true; }
    else if (o.kind === 'bramble') { w = b.bramble({ x: rec.x, z: rec.z, radius: (o.radius ?? 1.6) * s, height: (o.height ?? 1.1) * s, seed, ground: gyf }); stands = true; }
    else if (o.kind === 'tree-pair') w = b.treePair((o.members ?? []).map((m) => ({ ...m, x: rec.x + m.x * s, z: rec.z + m.z * s, h: m.h * s })), { seed });
    else if (o.kind === 'ivy-tree') { const pr = M.TREE_PRESETS?.[o.preset]?.params ?? {}, tree = b.tree({ species: o.species ?? 'oak', ...pr, seed }, { x: rec.x, y: rec.y, z: rec.z, scale: s, seed }); w = b.ivy(tree, { share: o.share ?? 1, seed }); if (w) { const d = w.dispose; w.dispose = () => { d(); tree.dispose?.(); }; } }
    else if (o.kind === 'meadow-field') { const W = (o.w ?? 20) * s, D = (o.d ?? 20) * s; w = b.flowers.meadowField({ preset: o.preset, region: { x0: rec.x - W / 2, z0: rec.z - D / 2, x1: rec.x + W / 2, z1: rec.z + D / 2 }, heightAt: gyf, where: rec.where, camera, seed }); }
    if (!w?.group) throw new Error('the ' + o.kind + ' world made nothing');
    root.add(w.group); if (o.kind !== 'meadow-field' && !stands) w.group.position.y += rec.y; let K = 0.02, grown = false; w.group.visible = false;
    return { group: w.group, item: w, X, xf: null, grown() { return K; }, setGrow(k) { K = k; w.group.visible = k > 0.02; if (!grown && k > 0.02) { grown = true; w.grow?.(true, { spread: 1.6, dur: 1.4, origin: [rec.x, rec.y, rec.z] }, performance.now() / 1000); } }, setXform() {}, update() {}, dispose() { w.dispose?.(); w.group.removeFromParent(); } };
  }
  async function makeBotany(rec) {
    /* a tree (anything but a little flower) is made at its full size and placed once; only a flower starts small and rises (web/build-grow.js) */
    const whole = true, b = await botany(), o = rec.object, P = rec.params, place = { x: rec.x, y: rec.y, z: rec.z, yaw: rec.yaw, scale: whole ? (rec.s || 1) : 0.02, seed: rec.seed, progressive: rec.progressive ?? true /* a grove tree builds over frames (shown whole when built: build-add.js holdTillBuilt); the playground asks rec.progressive false, its stage shows the tree when build() returns */ };
    await new Promise((r) => setTimeout(r, 0)); const tB = performance.now();   /* one 1448 ms task): every plant waiting on the one botany built in the same task when it resolved; each builds in a task of its own */
    if (['hedge', 'bramble', 'tree-pair', 'ivy-tree', 'meadow-field'].includes(o?.kind)) return makeWorld(rec, b);
    let item;
    /* a tree or plant placed again grows one of 3 to 6 shared variants of its kind in this scene (botany caches a model by its dials and seed; a new seed was a new model every time) */
    if (copyOn(rec) && (rec.recipe === 'botany-tree' || !o?.kind)) { const CP = await COPYP, v = CP.variantOf(root, 'botany|' + rec.recipe + '|' + CP.hash32(JSON.stringify(P ?? {})), rec.seed ?? 1); rec = { ...rec, seed: v.seed }; place.seed = v.seed; place.service = C.rec?.()?.lod?.service ?? null; }
    let fo = null;
    if (rec.recipe === 'botany-tree' && copyOn(rec) && b.treeCopy) { if (b.copyRoot && b.copyRoot.parent !== root) root.add(b.copyRoot); item = b.treeCopy({ ...P, seed: rec.seed }, place); if (item.copy) { const CP = await COPYP; fo = CP.followObject(item.group, (M, shown) => item.setShown(shown)); const d = item.dispose; item.dispose = () => { fo.dispose(); d(); }; } }   /* a tree of a model the scene already has is one more instance of its pool */
    else if (rec.recipe === 'botany-tree') item = b.tree({ ...P, seed: rec.seed }, place);
    else if (o?.kind === 'pot') item = b.flowers.pot(o.id, place);
    else if (o?.kind === 'arrangement') item = b.flowers.arrangement(place, { style: o.id });
    else if (o?.kind === 'climber') { const w = rec.wall; if (!w) throw new Error('a climber needs a wall'); item = b.flowers.climber(o.id, w, { seed: rec.seed }); }
    else if (o?.kind === 'hanging') { const y = rec.y + 2.3 * rec.s; item = b.flowers.hanging(o.id, [-0.45, -0.18, 0.08, 0.33].map((dx, i) => ({ p: [rec.x + Math.cos(rec.yaw) * dx, y, rec.z - Math.sin(rec.yaw) * dx + (i % 2 ? 0.03 : -0.03)] })), { seed: rec.seed }); }
    else { const FP = await import('/sdk/src/recipes/botany/flowerparams.js'); b.set?.(FP.flowerLookPatch(P ?? {})); item = b.flowers.plant({ ...P, seed: rec.seed }, place); }   /* a placed flower's Light knobs (scene-wide uniforms, the last one placed wins) */
    { const d = performance.now() - tB; if (d > 30) (globalThis.__forestT ??= []).push(['botany ' + (rec.recipe ?? o?.kind ?? '?'), Math.round(d), Math.round(tB)]); }
    root.add(item.group); const fixed = o?.kind === 'climber' || o?.kind === 'hanging', X = X0(rec); let K = whole ? 1 : 0.02;
    const apply = () => { if (fixed) { item.group.scale.setScalar(1); item.group.visible = K > 0.01; return; } item.setPlace?.({ x: X.x, y: X.y, z: X.z, yaw: X.yaw, scale: Math.max(0.02, X.s * K) }); };
    return { group: item.group, item, X, xf: fixed ? null : { lift: true }, heightM() { const h = item.model?.height; return h != null ? +(h * X.s).toFixed(2) : (rec.h ?? null); }, grown() { return K; }, setGrow(k) { if (k === K && (whole || fixed)) return; K = k; apply(); }, setXform(p) { Object.assign(X, p); apply(); }, update() {}, dispose() { item.dispose?.(); item.group.removeFromParent(); } };   /* a whole tree is not placed again by setGrow(1) */
  }
  /** a drift of flowers (or a lawn's meadow flowers): one instanced field, each plant rising at its own moment */
  async function makeDrift(rec) {
    const b = await botany(); await new Promise((r) => setTimeout(r, 0)); const mix = { [rec.params.flower ?? rec.preset.params?.flower ?? 'poppy']: 1 }, r = rec.radius ?? 2.4, n = rec.n ?? 24;
    const items = b.flowers.drift({ area: { type: 'disc', cx: rec.x, cz: rec.z, r }, mix, density: n / (Math.PI * r * r), seed: rec.seed, heightAt: (x, z) => C.gy(x, z) });
    for (const it of items) it.scale = (it.scale ?? 1) * rec.s;
    const f = b.flowers.field(items); root.add(f.group); let grown = false;
    return { group: f.group, field: f, count: items.length, X: X0(rec), xf: null, setXform() {}, setGrow(k) { if (!grown && k > 0) { grown = true; f.grow?.(true, { spread: 1.6, dur: 1.4, origin: [rec.x, rec.y, rec.z], speed: 3 }, performance.now() / 1000); } }, update(now, dt) { if (!S.ownBot) return; }, dispose() { f.dispose?.(); f.group.removeFromParent(); } };
  }
  /** rocks, ferns, reeds, moss: the field is built at its place, then hung on a pivot at its foot, so moving, turning and scaling are the pivot's (no rebuild) */
  async function makeGap(rec) {
    S.gaps ??= await import('/sdk/src/recipes/gaps/index.js'); const g = S.gaps.GAPS[rec.recipe]; if (!g) throw new Error('no such recipe ' + rec.recipe);
    const env = await envOf(), P = g.validate(rec.params), base = { id: 'add-' + (S.n++), x: rec.x, y: rec.y, z: rec.z, yaw: rec.yaw };
    /*
 * a rock placed again was a new rock each time (its own build, geometry and material). A rock is now one of a few shared variants per
 * kind per scene (variantOf: the first one is exactly the first made), built once at the origin and cloned (geometry and material shared), with a slight tilt and a small scale change per copy
 */
    if (copyOn(rec) && rec.recipe === 'gap-rock' && P.form !== 'stones' && P.form !== 'face') {
      const CP = await COPYP, kind = 'gap-rock|' + JSON.stringify(P), V = CP.variantOf(root, kind, rec.seed ?? 1), reg = CP.sharedOf(root, 'rocks'), tk = kind + '#' + V.slot;
      let T = reg.get(tk); if (!T) { T = g.create(env, { params: P, seed: V.seed, tier, placements: [{ id: 'v', x: 0, y: 0, z: 0, yaw: 0, scale: 1 }] }); reg.set(tk, T); CP.COPIES.kind('rock'); }
      const VR = CP.copyVary(rec.seed ?? 1, null, CP.copyRule('rock', { tilt: 0.12 })), pivot = new THREE.Group(), inner = new THREE.Group(); CP.COPIES.copy('rock');
      /* on the scene's LOD service each variant is ONE kind with the rock's own three levels (hero, low, far): every copy is an instance, so draws stay flat; without a service, a clone (its own THREE.LOD) */
      const svc = C.rec?.()?.lod?.service ?? null; let sc = null;
      if (svc && !T.kind && !T.noKind) { try { const L = T.group.getObjectByProperty('isLOD', true), lv = L?.levels ?? []; if (lv.length) { const m0 = lv[0].object; T.kind = svc.register('rock.' + CP.hash32(tk), { warm: false, levels: lv.map((l, i) => ({ geometry: l.object.geometry, material: m0.material, maxPixels: [Infinity, 220, 60][i] ?? 30 })), impostor: null, far: false, castShadow: true, receiveShadow: true }); } else T.noKind = true; } catch (e) { T.noKind = true; console.warn('rock kind', e?.message ?? e); } }
      inner.rotation.set(VR.tilt[0], 0, VR.tilt[1]); inner.scale.setScalar(VR.scale); pivot.add(inner); root.add(pivot); const X = X0(rec); let K = T.kind ? 1 : 0.02; if (!T.kind) inner.add(T.group.clone(true));
      const apply = () => { pivot.position.set(X.x, X.y, X.z); orient(pivot, X.yaw, X.up); const s = X.s; pivot.scale.set(s * (0.85 + 0.15 * K), s * Math.max(0.02, K), s * (0.85 + 0.15 * K)); }; apply();
      if (T.kind) { try { sc = CP.serviceCopy(THREE, T.kind, inner); } catch (e) { inner.add(T.group.clone(true)); } const bb = new THREE.Box3().setFromObject(T.group), px = new THREE.Mesh(new THREE.BoxGeometry(...bb.getSize(new THREE.Vector3()).toArray()).translate(...bb.getCenter(new THREE.Vector3()).toArray())); px.visible = false; Object.assign(px.userData, { noLod: true, noPick: true, growth: true, meshlet: false }); inner.add(px); }
      return { group: pivot, field: null, X, xf: { lift: true }, shared: !!sc, appeared: !!sc, setGrow(k) { if (sc) return; K = k; apply(); }, setXform(p) { Object.assign(X, p); apply(); }, update() {}, dispose() { sc?.dispose(); CP.COPIES.copy('rock', -1); pivot.removeFromParent(); } };
    }
    const pl = rec.recipe === 'gap-tower' ? { ...base, scale: rec.s } : rec.recipe === 'gap-fern' ? { ...base, scale: rec.s } : rec.recipe === 'gap-rock' ? { ...base, scale: rec.s } : rec.recipe === 'gap-bubble-moss' ? { ...base, radius: (P.radius ?? 1) * rec.s, height: (P.height ?? 0.3) * rec.s, hostRadius: 0, bubbleScale: 1.5 } : rec.recipe === 'gap-moss-hang' ? { ...base, radius: 1.2 * rec.s, height: 2.2 * rec.s } : { ...base, scale: rec.s };
    const field = g.create(env, { params: P, seed: rec.seed, tier, placements: [pl] }), grp = field.group, pivot = new THREE.Group(); let started = false, K = 0.02; const own = !field.grow;
    grp.position.set(-rec.x, -rec.y, -rec.z); pivot.add(grp); root.add(pivot); const X = X0(rec), yaw0 = rec.yaw ?? 0, s0 = rec.s || 1;
    const apply = () => { pivot.position.set(X.x, X.y, X.z); orient(pivot, X.yaw - yaw0, X.up); const r = X.s / s0, k = own ? K : 1; pivot.scale.set(r * (0.85 + 0.15 * k), r * Math.max(0.02, k), r * (0.85 + 0.15 * k)); };
    apply(); return { group: pivot, field, X, xf: { lift: true }, setGrow(k, now) { K = k; if (!own && !started && k > 0) { started = true; if (now) field.grow(true, 0.01, -1e5); else field.grow(true, 1.5, performance.now() / 1000); } apply(); }, setXform(p) { Object.assign(X, p); apply(); }, update(now, dt) { field.update?.(camera, now); field.step?.(dt); }, dispose() { field.dispose?.(); pivot.removeFromParent(); } };
  }
  /*
 * a piece of furniture (a bench, a lamp, a settlement's bollards and lamps) placed again was built again, with its own geometry and materials.
 * A kind (recipe and knobs) is now built ONCE per scene and every placement is a clone (geometry and materials shared), so the LOD service's adoptMeshes draws all of them as one kind per part.
 * Not shared: line furniture (walls, fences, hedges along a line: each line is its own shape) and planters with a plant (botany).
 */
  async function furnitureCopy(recipe, params, presetId = '') {
    const CP = await COPYP; S.furn ??= await import('/sdk/src/recipes/furniture/index.js'); const F = S.furn.FURNITURE?.[recipe], P = F?.validate ? F.validate(params ?? {}) : params;
    if (!F || F.liveOf?.(P) || params?.plant || params?.line) return null;
    const reg = CP.sharedOf(root, 'kinds'), kk = 'furniture|' + recipe + '|' + CP.hash32(JSON.stringify(params ?? {})); let TP = reg.get(kk), had = !!TP;
    if (!TP) reg.set(kk, (TP = (async () => { const lib = await materialLib(), f = S.furn.createFurniture({ THREE, TSL, lib, botany: null, lodService: null }, recipe, params, { lod: phone ? 1 : 0 }); if (f.ready) await f.ready; CP.COPIES.kind('furniture'); let last = -1; return { f, tick(now) { if (now === last) return; last = now; f.update?.(camera, now); } }; })()));
    const T = await TP, g = T.f.group.clone(true); g.name = recipe; CP.COPIES.copy('furniture');
    return { group: g, had, size: T.f.size, update: (cam, now) => T.tick(now), dispose() { CP.COPIES.copy('furniture', -1); g.removeFromParent(); } };
  }
  /*
 * a LANE or PATH drawn along a line (furniture-lane, params.line, relative to the item's middle) lies on the land's own height (C.gy, as makeTerrain's road)
 * and registers the carpet engine's CLEAR ZONE (web/build-recipes.js clearZone) over its track and shoulder, thinning out over lane.clearAt's fade: no grass, tuft or forest carpet row stands on a path, so it is walkable at eye height.
 * window.__laneGround.get(id).measure() -> carpet rows inside the track before and after (0 after). Taken away with the lane (dispose). ?lanegrass=0 skips the zone.
 */
  async function makeLane(rec) {
    S.furn ??= await import('/sdk/src/recipes/furniture/index.js'); const lib = await materialLib(), X = X0(rec), P = rec.params ?? {}, at = (lx, lz) => (C.gy ? C.gy(lx + X.x, lz + X.z) : 0), outer = new THREE.Group(), RC = () => globalThis.BUILD?.rec, zid = 'lane-' + rec.id;
    const f = S.furn.createFurniture({ THREE, TSL, lib, botany: null, lodService: C.rec?.()?.lod?.service ?? null }, rec.recipe, P, { lod: phone ? 1 : 0, line: P.line, ground: at }); outer.add(f.group); root.add(outer); if (f.ready) await f.ready;
    let K = 0.02; const apply = () => { outer.position.set(X.x, 0, X.z); outer.visible = K > 0.01; outer.scale.set(1, Math.max(0.02, K), 1); }; apply();
    const lane = f.engine?.lane; let zoned = false;
    if (lane?.clearAt && !/[?&]lanegrass=0(&|$)/.test(location.search)) try {
      const pad = (lane.knobs.width ?? 2) / 2 + (lane.knobs.shoulder ?? 0.3) + 2, xs = P.line.map((q) => q[0] + X.x), zs = P.line.map((q) => q[1] + X.z), wbox = { x0: Math.min(...xs) - pad, x1: Math.max(...xs) + pad, z0: Math.min(...zs) - pad, z1: Math.max(...zs) + pad };
      const onTrack = (x, z) => 1 - lane.clearAt(x - X.x, z - X.z), inBox = (x, z) => x >= wbox.x0 && x <= wbox.x1 && z >= wbox.z0 && z <= wbox.z1, before = RC()?.rowsIn?.((x, z) => inBox(x, z) && onTrack(x, z) > 0.98) ?? null;
      RC()?.clearZone?.(zid, { box: wbox, inside: onTrack }); zoned = true;
      (window.__laneGround ??= new Map()).set(rec.id, { zone: zid, before, measure: () => ({ before, after: RC()?.rowsIn?.((x, z) => inBox(x, z) && onTrack(x, z) > 0.98) ?? null, zones: RC()?.zones?.length ?? 0 }) });
    } catch (err) { console.warn('lane ground', err); }
    return { group: outer, X, xf: null, setGrow(k) { K = k; apply(); }, setXform(p) { Object.assign(X, p); apply(); }, update(now) { f.update?.(camera, now); }, dispose() { if (zoned) { RC()?.unclearZone?.(zid); window.__laneGround?.delete(rec.id); } f.dispose(); outer.removeFromParent(); } };
  }
  async function makeFurniture(rec) {
    if (rec.recipe === 'furniture-lane' && Array.isArray(rec.params?.line) && rec.params.line.length > 1) return makeLane(rec);
    S.furn ??= await import('/sdk/src/recipes/furniture/index.js'); const lib = await materialLib(), b = rec.preset?.params?.plant ? await botany().catch(() => null) : null;
    const fc = copyOn(rec) && !b ? await furnitureCopy(rec.recipe, rec.params) : null;
    if (fc) { const outer = new THREE.Group(); outer.add(fc.group); root.add(outer); const X = X0(rec); let K = fc.had ? 1 : 0.02;
      const apply = () => { outer.position.set(X.x, X.y, X.z); orient(outer, X.yaw, X.up); const s = X.s; outer.scale.set(s * (0.85 + 0.15 * K), s * Math.max(0.02, K), s * (0.85 + 0.15 * K)); }; apply();
      return { group: outer, X, xf: { lift: true }, shared: true, appeared: fc.had, setGrow(k) { if (fc.had) return; K = k; apply(); }, setXform(p) { Object.assign(X, p); apply(); }, update(now) { fc.update(camera, now); }, dispose() { fc.dispose(); outer.removeFromParent(); } }; }
    const f = S.furn.createFurniture({ THREE, TSL, lib, botany: b, lodService: C.rec?.()?.lod?.service ?? null }, rec.recipe, rec.params, { lod: phone ? 1 : 0 }), outer = new THREE.Group(); outer.add(f.group); root.add(outer); const X = X0(rec); let K = 0.02; if (f.ready) await f.ready;
    const apply = () => { outer.position.set(X.x, X.y, X.z); orient(outer, X.yaw, X.up); const s = X.s; outer.scale.set(s * (0.85 + 0.15 * K), s * Math.max(0.02, K), s * (0.85 + 0.15 * K)); }; apply();
    return { group: outer, X, xf: { lift: true }, setGrow(k) { K = k; apply(); }, setXform(p) { Object.assign(X, p); apply(); }, update(now) { f.update?.(camera, now); }, dispose() { f.dispose(); outer.removeFromParent(); } };
  }
  async function makeComponent(rec) {
    S.comp ??= await import('/sdk/src/recipes/components/index.js'); const graph = rec.preset?.graph; if (!graph) throw new Error('a component preset carries its graph');
    const lib = await materialLib(), env = await envOf(), I = await import('/sdk/src/recipes/index.js'), D = await import('/sdk/src/recipes/dress.js'), bot = JSON.stringify(graph.parts ?? []).includes('"climber"') ? await botany() : null;
    S.compBundle ??= fetch('presets/components.json').then((r) => r.json()); const refs = await S.comp.loadRefs(graph, async (gid) => (await S.compBundle).presets.find((p) => p.graph?.id === gid)?.graph);
    /*
 * the pure-JS build runs in the
 * component worker (or comes from its cache) through sdk/src/recipes/components/build-off.js; createComponent takes the result (o.built) and only makes the three.js meshes
 */
    S.compOff ??= import('/sdk/src/recipes/components/build-off.js'); const BO = await S.compOff, lodC = phone ? 1 : 0, builtOf = (params) => BO.buildOff(graph, params, { lod: lodC, refs });
    /*
 * a kit piece (a bollard, a light post, a hydrant, a sign, a pot, a window, a boat, a chapel) placed
 * again was its whole component built again. A still component (no spinning sails, ropes, climbers or dressing) is now built once per kind and variant (graph, knobs, copies.js variantOf: 3 a kind)
 * and every placement is a clone (geometry and materials shared, drawn by the LOD service's adoptMeshes as one kind per part) with a slight tilt and a small scale change (copyVary); a kind the scene
 * has appears at once. A moving one keeps its own build. ?copies=0: the old path.
 */
    let own = null;
    if (copyOn(rec) && !bot && !rec.surface) {
      const CP = await COPYP, reg = CP.sharedOf(root, 'kinds'), base = 'component|' + graph.id + '|' + CP.hash32(JSON.stringify(rec.params ?? {}));
      if (!reg.has('moving:' + base)) {
        const V = CP.variantOf(root, base, rec.seed ?? 1, CP.COPY_RULE.minVariants), kk = base + '#' + V.slot; let TP = reg.get(kk); const had = !!TP;
        if (!TP) reg.set(kk, (TP = (async () => { const pv = { ...rec.params, seed: V.seed }, built = await builtOf(pv), t = S.comp.createComponent({ ...env, recipes: I.RECIPES, dress: D.dress, botany: null }, graph, pv, { lib, lod: lodC, refs, built }); const still = !t.spins?.length && !t.climbers?.length && !t.dressed?.length && !t.ropes?.length; if (still) CP.COPIES.kind('component'); return { c: t, still }; })()));
        const T = await TP;
        if (!T.still) { reg.delete(kk); reg.set('moving:' + base, true); own = T.c; }
        else {
          const Vc = CP.copyVary(rec.seed ?? 1, null, CP.copyRule('component')), g = cloneComp(T.c.group), inner = new THREE.Group(), outer = new THREE.Group(); inner.rotation.set(Vc.tilt[0], 0, Vc.tilt[1]); inner.scale.setScalar(Vc.scale); inner.add(g); outer.add(inner); root.add(outer); CP.COPIES.copy('component');
          const X = X0(rec); let K = had ? 1 : 0.02; const apply = () => { outer.position.set(X.x, X.y, X.z); orient(outer, X.yaw, X.up); const s = X.s; outer.scale.set(s * (0.85 + 0.15 * K), s * Math.max(0.02, K), s * (0.85 + 0.15 * K)); }; apply();
          return { group: outer, X, xf: { lift: true }, shared: true, appeared: had, setGrow(k) { if (had) return; K = k; apply(); }, setXform(p) { Object.assign(X, p); apply(); }, update() {}, dispose() { CP.COPIES.copy('component', -1); outer.removeFromParent(); } };
        }
      }
    }
    const pOwn = { ...rec.params, seed: rec.seed }, builtOwn = own ? null : await builtOf(pOwn), c = own ?? S.comp.createComponent({ ...env, recipes: I.RECIPES, dress: D.dress, botany: bot }, graph, pOwn, { lib, lod: lodC, refs, built: builtOwn }), outer = new THREE.Group(); outer.add(c.group); root.add(outer); const X = X0(rec); let K = 0.02, grown = false;
    // a mass on a wall (the bougainvillea mass, any component of climbers): placed on the surface it was dropped on (c.placeOn with the hit's point and normal), fixed to it, and grown in by its
    // `stage` (each layer staggered and damped by the component), not by scale
    if (rec.surface) {
      c.placeOn(rec.surface); if (c.climbers?.length) c.setStage(0, true);
      return { group: outer, component: c, X, xf: null, wall: true, setGrow(k, now) { if (grown || k <= 0) return; grown = true; if (now) c.setStage(1, true); else c.grow(true, 1.6); }, setXform() {}, update(t, dt) { c.update(camera, t); c.step(dt); }, dispose() { c.dispose(); outer.removeFromParent(); } };
    }
    const apply = () => { outer.position.set(X.x, X.y, X.z); orient(outer, X.yaw, X.up); const s = X.s; outer.scale.set(s * (0.85 + 0.15 * K), s * Math.max(0.02, K), s * (0.85 + 0.15 * K)); }; apply();
    return { group: outer, component: c, X, xf: { lift: true }, setGrow(k, now) { K = k; apply(); if (!grown && (now || k > 0.6)) { grown = true; if (now && c.setStage) c.setStage(1, true); else c.grow(true, now ? 0.01 : 1.6); } }, setXform(p) { Object.assign(X, p); apply(); }, update(now, dt) { c.update(camera, now); c.step(dt); }, dispose() { c.dispose(); outer.removeFromParent(); } };   /* now = whole at once (its stage set, no rise) */
  }
  /* a ready element of the coral world (family element, web/presets/elements.json) stands as one coral member built from HIS knobs (coral/members.js createCoralMembers, library-elements.js), on plain instanced meshes so it moves, turns and scales with its handle */
  /*
 * the same element placed again (Add, or every point of a scatter stroke) was a whole
 * new coral member each time: its own bundle, its own look (new materials, new pipelines) and its own draws. Now a member is built ONCE per scene (the template, never drawn) and every placement is a copy
 * in one InstancedMesh per part (copies.js createCopyPool) that follows its handle's group, with a slight tilt, a small scale change and a colour spread from the copy's seed (copyVary). ?copies=0: the old path.
 */
  const COPYP = import('/sdk/src/recipes/copies.js'), COPIES_ON = Q.get('copies') !== '0';
  /*
 * a carpet's recipe member is built by this maker as a TEMPLATE
 * (recBuild: rec.template), flattened by recipe-members.js flattenObject and shared per variant there. The copy branches below hand back a placement that is an invisible proxy, its meshes in a scene-wide
 * copy pool, so the template flattened to 0 triangles (8.0 M with ?copies=0). A template is never a copy: the copy rule is for placed items, the carpet's members have their own one-kind-per-variant rule
 */
  const copyOn = (rec) => COPIES_ON && !rec?.template && rec?.copy !== false;   /* rec.copy false, one tree of its own (the Library playground's stage): not a copy of a scene pool drawn elsewhere a frame later */
  /* a component group carries its api in userData.component (components/index.js), which points back at the group; three's clone copies userData through JSON, so every still component copy threw "circular structure" and drew nothing. The api is left off the copy. */
  const cloneComp = (g) => { const ud = g.userData, c = ud.component; delete ud.component; try { return g.clone(true); } finally { ud.component = c; } };
  async function makeVehicle(rec) {
    const fl = await fleet(), H = S.hard, name = `add-${rec.recipe}-${S.n++}`; H.defineVehicle(fl, name, rec.recipe, rec.params); const t = fl.types.get(name), hex = rec.params.colorBody ?? rec.params.colorFrame ?? '#a8231f', col = fl.toLinear ? fl.toLinear(hex) : [0.5, 0.1, 0.1];
    const v = { name, k: 0, t, rec, col, X: X0(rec) }; S.vehicles.set(name, v);
    return { group: null, X: v.X, xf: { lift: false }, setGrow(k) { v.k = k; }, setXform(p) { Object.assign(v.X, p); }, update() {}, dispose() { S.vehicles.delete(name); fl.remove(name); } };
  }
  async function makeBuilding(rec) {
    S.bld ??= await import('/sdk/src/recipes/building.js'); const p = rec.box ?? rec.preset?.proxy ?? { w: 12, d: 12, h: 16 }, w = (p.w ?? 12) * rec.s, d = (p.d ?? 12) * rec.s, h = (p.h ?? 16) * rec.s;
    const field = S.bld.createBuildings({ THREE, TSL, renderer: C.renderer }, [{ id: 'add-bld-' + (rec.id ?? S.n++), shape: 'box', pos: [0, h / 2, 0], w, d, h, front: 0 }], { params: rec.params, seed: rec.seed, tier }), outer = new THREE.Group(); outer.add(field.group); root.add(outer); const X = X0(rec), s0 = rec.s || 1; let K = 0.02;
    const apply = () => { outer.position.set(X.x, X.y, X.z); orient(outer, X.yaw, X.up); const r = X.s / s0; outer.scale.set(r * (0.9 + 0.1 * K), r * Math.max(0.02, K), r * (0.9 + 0.1 * K)); }; apply();
    return { group: outer, X, xf: { lift: true }, setGrow(k) { K = k; apply(); }, setXform(p) { Object.assign(X, p); apply(); }, update(now) { field.update?.(camera, now); }, dispose() { field.dispose?.(); outer.removeFromParent(); } };
  }
  /*
 * TERRAIN DRAWN ON THE LAND: the country road and the stream along the drawn line (params.line), the ground cover over the drawn area (params.area),
 * each on the land's own height (C.gy), so a road follows rolling ground. The line and the area are relative to the item's middle, as every drawn item's (web/build-add.js); it moves, it does not turn.
 */
  async function makeTown(rec) {
    const T = await import('/sdk/src/recipes/building-district.js'), X = X0(rec), p = rec.params ?? {}, y0 = rec.y ?? 0;
    const town = await T.createTown({ THREE, TSL, renderer: C.renderer }, { preset: p.preset ?? rec.preset?.params?.preset, seed: rec.seed ?? 1, heightAt: () => 0 });
    town.group.position.set(X.x, y0, X.z); root.add(town.group); let K = 0;
    return { group: town.group, town, X, xf: null, setGrow(k) { K = k; town.group.visible = k > 0.05; }, setXform() {}, update(now) { if (K > 0.05) town.update?.(camera, now); }, dispose() { town.dispose?.(); town.group.removeFromParent(); } };
  }
  /*
 * A FOREST CARPET: the preset's layers (canopy, understorey, ground) planned on a disc round the click
 * (params.radius, 40 m by default; the preset's seed), on the land's own height; the trees of the layers the botany engine knows grow as one tree field (its LOD); the ground layer and species of other engines (the coral forest's)
 * are planned but not drawn here yet. It is made where it is placed (delete and place again to move it). Saved with the version as the add (preset, place, params).
 */
  /*
 * STACKED FOREST CARPETS: every forest add is a set of layers; the adds are planned TOGETHER (one planLayers call over every add's layers, sorted by height role: emergent,
 * canopy, understorey, ground), so where two overlap a later add's canopy thins under the first's crowns, its understorey fills the gaps, nothing stands inside another trunk. An add's `layer` knob (auto = its preset's own roles, or ground,
 * understorey, canopy, emergent) puts all of its layers at one height: Each layer plans from its own seed, so an add does not move when another is placed; only the adds
 * that overlap it redraw.
 */
  /* the carpets' map counts its own changes (ver), so a list read from it is kept by its version, never by its size (one carpet out and one in kept the old list) */
  class VerMap extends Map { constructor() { super(); this.ver = 0; } set(k, v) { this.ver++; return super.set(k, v); } delete(k) { this.ver++; return super.delete(k); } clear() { this.ver++; return super.clear(); } }
  const FO = {};
  const RFILE = { gaps: 'gaps', furniture: 'furniture', components: 'components', grotto: 'grotto', blossom: 'blossom', organism: 'organisms', villa: 'villas', botany: 'botany', vehicles: 'families', element: 'elements', grove: 'grove' };   /* the coral elements and the grove too: every family Add makes that a layer may repeat */   /* villas, and the plants and cars a villa's placeholders are filled with */   /* organisms as layer members */
  const recIndex = () => (FO.rix ??= import('./app/local-saves.js').then((m) => m.addIndex()).then((rows) => new Map(rows.map((p) => [p.id, p]))).catch((e) => { FO.rix = null; console.warn('[add] the list of items could not be read, asked again at the next item:', e?.message ?? e); return new Map(); }));   /* a failed read is not an empty list */
  /* a variation with knobs is a preset of its own: its parent's record with those knobs over its params (add_index.mjs lists the same ids) */
  const variationPresets = (list) => list.flatMap((p) => variationList(p.variations).filter((v) => v.knobs && !v.draft).map((v) => ({ ...p, id: variationId(p.id, v.name), name: p.name + ', ' + v.name, params: { ...(p.params ?? {}), ...v.knobs }, variationOf: p.id })));
  const recFull = async (fam, id) => { const f = RFILE[fam]; if (!f) return null; FO.rfull ??= new Map(); if (!FO.rfull.has(f)) FO.rfull.set(f, askAgain(`presets/${f}.json`, { tries: 3 }).then((j) => new Map([...j.presets, ...(f === 'components' ? variationPresets(j.presets) : [])].map((p) => [p.id, p]))).catch((e) => { FO.rfull.delete(f); console.warn('[add] presets/' + f + '.json could not be read, asked again at the next item:', e?.message ?? e); return new Map(); })); return (await FO.rfull.get(f)).get(id) ?? null; };
  /* a villa fills its placeholders with Library items: villaChild(id) builds any add-index preset (the designer furniture kit, botany, cars) as a handle not yet placed, villaGlb(url) loads a collection model */
  const villaChild = async (pid, over = {}) => { const ix = (await recIndex()).get(pid); if (!ix) return null; const full = await recFull(ix.family, pid); if (!full) return null; return build({ id: 'child-' + pid + '-' + (S.n++), kind: 'recipe', family: ix.family, recipe: ix.recipe, preset: full, name: ix.name, params: { ...(full.params ?? {}) }, seed: full.seed ?? 1, x: 0, y: 0, z: 0, yaw: 0, s: 1, ...(ix.object ? { object: ix.object } : {}), ...over }); };
  const GLBL = {}; const villaGlb = async (url) => { GLBL.l ??= (async () => { const [A, B, K] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js'), import('three/addons/loaders/KTX2Loader.js')]); const k = new K.KTX2Loader().setTranscoderPath('https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/libs/basis/'); try { k.detectSupport(C.renderer); } catch (e) { /* no renderer yet */ } return new A.GLTFLoader().setMeshoptDecoder(B.MeshoptDecoder).setKTX2Loader(k); })(); const l = await GLBL.l; return new Promise((res) => l.load(url, res, undefined, () => res(null))); };
  /* a Library mesh as a layer member ('r:lib:<asset id>', sdk/src/recipes/library-mesh.js): the asset's record and its GLB through the villa loader, built once like any recipe */
  const LIBM = () => (FO.libm ??= import('/sdk/src/recipes/library-mesh.js')), libAsset = async (pid) => { FO.lasset ??= new Map(); const id = pid.replace(/^lib:/, ''); if (!FO.lasset.has(id)) FO.lasset.set(id, fetch(`${C.SAVE_URL}/library/${id}`, { cache: 'no-store' }).then((r) => r.json()).catch(() => null)); return FO.lasset.get(id); };
  const recSize = async (pid) => { if (FO.rsize?.has(pid)) return FO.rsize.get(pid); if (pid.startsWith('lib:')) { const a = await libAsset(pid), h = Math.max(0.05, (await LIBM()).heightOf(a) ?? 1); (FO.rsize ??= new Map()).set(pid, h); { const sm = Array.isArray(a?.size_m) ? a.size_m : null, w = sm ? Math.max(+sm[0] || 0, +sm[2] || 0) : 0; if (w > 0) (FO.rfoot ??= new Map()).set(pid, +(w / 2).toFixed(3)); }   /* its footprint radius, the planner's spacing */ return h; } const ix = (await recIndex()).get(pid), full = ix ? await recFull(ix.family, pid) : null, h = Math.max(0.1, +(full?.size_m?.[1] ?? ix?.h ?? 1) || 1); (FO.rsize ??= new Map()).set(pid, h); return h; };
  const DETAIL_CAP = 60, SETTLE_KEYS = ['density', 'growth', 'spread', 'age', 'wear', 'hero', 'layout', 'greenery', 'details', 'lotVary', 'falloff', 'gardens', 'openSpace', 'variants', 'gardenCap'];   /* the City maker's lot, fall-off, garden, open-space and variation knobs reach the plan */
  const furnPresets = () => (S.furnP ??= fetch('presets/furniture.json').then((r) => r.json()).then((j) => new Map(j.presets.map((q) => [q.id, q]))).catch(() => new Map()));
  async function makeSettlement(rec) {
    /* STAGE TIMERS. window.__cityStages.get(rec.id) = [{ stage, ms (since the stage before), heapMB, at }]; run10k returns them with the long tasks, so the stage that holds the page is named. */
    const STG = []; (window.__cityStages ??= new Map()).set(rec.id, STG); let stgT = performance.now(); const t00 = stgT; const stg = (stage) => { const n = performance.now(); STG.push({ stage, ms: Math.round(n - stgT), at: Math.round(n - t00), heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null }); stgT = n; }; stg('start');
    const [SM, ST, LY, LD, SRM] = await Promise.all([import('/sdk/src/city/settlement.js'), import('./build-settle.js'), null, import('/sdk/src/city/land-dry.js'), import('/sdk/src/city/settle-room.js')]), { FP } = await ST.libs(), XR = X0(rec), p = rec.params ?? {}, P = SM.settlementPreset(p.preset ?? rec.preset?.params?.preset);
    if (!P) throw new Error('no settlement ' + (p.preset ?? rec.preset?.id));
    const size = Math.max(30, +(p.radius ?? rec.r ?? P.size ?? 160));
    /*
 * a town with a ground of its own finds its place on the land WITHOUT that ground (scene-fill.js __landMute; its stamp is saved with the scene): a town at a shore, reloaded, found new land
 * under its click and moved up to 36 m. A town with no ground reads the land as before
 */
    const MU = (p.layers ?? P.layers ?? []).some((l) => l.role === 'district' && (l.ground === 'level' || l.ground === 'own')) && rec.id != null ? globalThis.__landMute ?? null : null;
    const gW = (x, z) => { if (!C.gy) return 0; if (!MU) return C.gy(x, z); const was = MU.id; MU.id = 'stamp-ground-' + rec.id; try { return C.gy(x, z); } finally { MU.id = was; } };
    /*
 * THE LAND RULE and THE SPACE RULE for a settlement.
 * dry(x, z): above the sea (layout.sea.level, 1.2 m for the beach) and outside the lakes and rivers and not steeper than 40 degrees (sdk/src/city/land-dry.js). A click just off the land slides to the best ground within 60 m;
 * the plan clips its area by dry and its radius to the land that runs from the click (planSettlement o.land), so streets, lots, hero, details and trees stay on the island. Settlements placed EARLIER and objects
 * placed earlier are footprints the new lots make room for (sdk/src/city/settle-room.js into planSettlement o.space: the space rule's relax moves, shrinks or displaces a lot, never stacks it). params.land 'anywhere' plans over water too.
 */
    const lay = C.rec?.()?.layout, seaL = lay?.sea, terr = lay?.terrain, onLand = p.land !== 'anywhere';
    const wetW = (x, z) => !!(terr?.lakes?.inLake?.(x, z, -2) || terr?.rivers?.inRiver?.(x, z, 2) || seaL?.wet?.(x, z)), dryW = LD.dryLand({ heightAt: gW, level: seaL && Number.isFinite(+seaL.level) ? +seaL.level : null, wet: wetW });
    /* a settlement painted by a stroke plans on land = dry AND inside the stroke's mask (params.mask, in the item's own frame); 'anywhere' plans on the mask alone */
    const MT = p.mask?.path?.length ? (FO.BT ??= await import('./build-brush-tip.js')).maskTest(p.mask) : null, inM = MT ? (x, z) => MT.at(x - XR.x, z - XR.z) > 0 : null;
    const dryM = inM ? Object.assign((x, z) => inM(x, z) && (!onLand || dryW(x, z)), { water: (x, z) => inM(x, z) && (!onLand || dryW.water(x, z)) }) : dryW, clipped = onLand || !!inM;
    const lf = clipped ? LD.landFor(dryM, XR.x, XR.z, size) : null, X = lf ? { ...XR, x: lf.x, z: lf.z } : XR, areaR = inM ? size + Math.hypot(X.x - XR.x, X.z - XR.z) : size;
    const y0 = C.gy ? gW(X.x, X.z) : (rec.y ?? 0), gyf = (x, z) => (C.gy ? gW(X.x + x, X.z + z) - y0 : 0);
    const knobs = { size, ...Object.fromEntries(SETTLE_KEYS.filter((k) => p[k] != null).map((k) => [k, p[k]])) }, native = p.layers ?? P.layers;
 await globalThis.BUILD?.space?.ready;
    const SPC = [...(globalThis.BUILD?.space?.heaviesIn?.(rec, X, size * 1.05) ?? [])], SIGN = JSON.stringify(globalThis.BUILD?.space?.heaviesIn?.(rec, XR, +(p.radius ?? rec.r ?? 160) * 1.05) ?? []);   /* SIGN: the signature web/build-space.js sync compares, made as it makes it */
    if (onLand) for (const [id, it] of globalThis.BUILD?.add?.items ?? []) { if (id === rec.id) break; const q = it.rec; if (!q || q.kind !== 'recipe' || q.drift || !Number.isFinite(q.x) || ['settlement', 'forest', 'terrain', 'landform', 'life', 'sim', 'flow', 'organic', 'clouds', 'caves'].includes(q.family)) continue;
      const fp = globalThis.BUILD?.space?.footOf?.(id); if (!fp || fp.weight > (globalThis.BUILD.space.engine?.WEIGHTS?.settlement ?? 3) || fp.weight <= (globalThis.BUILD.space.engine?.WEIGHTS?.carpet ?? 2)) continue; const [bx, bz, br] = fp.box; if (Math.hypot(bx - X.x, bz - X.z) > size * 1.05 + br) continue; const h = SRM.objectHeavy(fp, X); if (h) SPC.push(h); }   /* a tree, a well, a statue placed before it: */
    /* a city saved by the City maker carries its districts (params.city): the plan gets the district at a point and its lot scale, so the centre, old town, suburbs and industry plan as they were drawn */
    const CMk = p.city?.districts?.length ? await import('/sdk/src/city/city-maker.js') : null, cityHooks = CMk ? { districtAt: CMk.districtAtOf(p.city), lotAt: CMk.lotAtOf(p.city) } : {};
    const planOpts = { ...cityHooks, cooperative: true, preset: P, knobs, area: { kind: 'disc', cx: 0, cz: 0, r: areaR }, heightAt: gyf, seed: rec.seed ?? 1, layers: native, tag: rec.id, water: true, space: SPC, ...(clipped ? { land: Object.assign((x, z) => dryM(X.x + x, X.z + z), { water: (x, z) => dryM.water(X.x + x, X.z + z) }) } : {}), sun: () => { const s = sun(); return { dir: s.dir, colour: s.col }; } };
    const plan0 = lf || !clipped ? await SM.planSettlement(planOpts) : null; stg('plan');
    if (!plan0 || !plan0.footprints.length) {   /* no dry ground under the click, or none that holds a lot: the item stays (move or delete it), nothing is built in the water */
      C.toast?.(plan0 ? 'No room for a town here' : 'No dry land here', { sub: 'The settlement stays off the water: place it on the island', ms: 3600 });
      const grp = new THREE.Group(); grp.name = 'settlement (no land)'; grp.position.set(XR.x, 0, XR.z); root.add(grp);
      return { group: grp, settlement: null, plan: plan0 ?? { plots: [], footprints: [], details: [], streets: [], squares: [], area: { cx: 0, cz: 0, r: 0 }, stats: { buildings: 0 } }, spaceSig: SIGN, stats: { buildings: 0 }, X: XR, xf: null, clearR: 0, heightM() { return rec.h ?? 14; }, field: null, coral: null, setGrow() {}, setXform() {}, update() {}, dispose() { grp.removeFromParent(); } };
    }
    /* the buildings come block by block, nearest first, a few ms a frame (sdk/src/city/city-rings.js); ?citystream=0 builds them all at once as before */ const st = await SM.createSettlement({ THREE, TSL, renderer: C.renderer }, { ...planOpts, plan: plan0, stream: !/[?&]citystream=0(&|$)/.test(location.search) }), plan = st.plan, A = plan.area ?? { cx: 0, cz: 0 }, cx = A.cx ?? 0, cz = A.cz ?? 0;
    const ox = X.x - cx, oz = X.z - cz, group = new THREE.Group(); group.name = 'settlement'; group.position.set(ox, y0, oz); group.add(st.group); root.add(group);
    /* the footprint it clears: the farthest plot, footprint or the hero from the middle */
    let clearR = plan.hero ? Math.hypot(plan.hero.x - cx, plan.hero.z - cz) + 20 : 0; for (const q of plan.plots) clearR = Math.max(clearR, Math.hypot(q.x - cx, q.z - cz) + Math.max(q.w, q.d) / 2 + 3); for (const f of plan.footprints) for (const [x, z] of f.polygon) clearR = Math.max(clearR, Math.hypot(x - cx, z - cz) + 3);
    /* the furniture at points (walls, fences and hedges are lines: the line maker below) */
    stg('createSettlement');
    const details = [], FPS = await furnPresets(); S.furn ??= await import('/sdk/src/recipes/furniture/index.js'); const lib = await materialLib(), dg = new THREE.Group(); dg.name = 'settlement details'; group.add(dg);
    const pts = plan.details.filter((d) => d.preset && !d.line && FPS.has(d.preset)).map((d) => ({ d, h: Math.abs(Math.sin(d.x * 12.9898 + d.z * 78.233)) })).sort((a, b) => a.h - b.h).slice(0, DETAIL_CAP).map((o) => o.d);
    for (const d of pts) { try { const q = FPS.get(d.preset), f = (COPIES_ON ? await furnitureCopy(q.recipe, q.params, d.preset) : null) ?? S.furn.createFurniture({ THREE, TSL, lib, botany: null, lodService: C.rec?.()?.lod?.service ?? null }, q.recipe, q.params, { lod: phone ? 1 : 0 }); f.group.position.set(d.x, d.y, d.z); f.group.rotation.y = d.yaw ?? 0; dg.add(f.group); details.push(f); } catch (err) { console.warn('settlement detail', d.kind, err); } }
    /*
 * THE LINE MAKER. Each line detail (a wall, fence or hedge along its polyline, in the settlement's frame) is its Library
 * boundary preset (furniture-boundary: the lanes engine's createWall / createFence, wall-presets.js) drawn along that line on the land (ground: the same heightAt the plan used), nearest the middle first, up to LINE_CAP
 */
    const LINE_CAP = phone ? 24 : 80, lines = plan.details.filter((d) => d.preset && Array.isArray(d.line) && d.line.length > 1 && FPS.has(d.preset)).sort((a, b) => Math.hypot(a.x - cx, a.z - cz) - Math.hypot(b.x - cx, b.z - cz)).slice(0, LINE_CAP);
    for (const d of lines) { try { const q = FPS.get(d.preset), f = S.furn.createFurniture({ THREE, TSL, lib, botany: null, lodService: C.rec?.()?.lod?.service ?? null }, q.recipe, { ...q.params, route: d.line }, { lod: phone ? 1 : 0, line: d.line, ground: plan.heightAt ?? gyf /* the ground the town stands on, not the land before it was levelled */ }); dg.add(f.group); details.push(f); } catch (err) { console.warn('settlement line', d.kind, err); } }
    /*
 * STREET PROPS. sdk/src/city/street-props.js plans markings, crossings, signals, bus stops, benches, bins, planters, suburb trees and the yard props of industrial districts from the plan's streets;
 * street-props-draw.js draws each prop type as one InstancedMesh (Library furniture presets and the SimReady collection's own GLBs). Street trees and shrubs join the plan's greenery below, so the forest stack draws them as our botany trees. ?streetprops=0 skips it (the control); ?streettest=1 reports it.
 */
    stg('details');
    let streetP = null;
    if (!/[?&]streetprops=0(&|$)/.test(location.search) && plan.streets?.length) try {
      const SPm = await import('/sdk/src/city/street-props.js'), SPD = await import('/sdk/src/city/street-props-draw.js'), RR = SPm.planStreetProps(plan, { details: plan.knobs?.details ?? 1, cars: /[?&]cars=1(&|$)/.test(location.search) });
      if (plan.greenery?.trees && RR.trees.length) for (const t of RR.trees) plan.greenery.trees.push({ species: t.species, x: t.x, y: t.y, z: t.z, scale: t.scale, yaw: t.yaw, seed: t.seed, layer: t.layer });
      const D = await SPD.drawStreetProps({ THREE, TSL, lib, lodService: C.rec?.()?.lod?.service ?? null }, RR, { presets: FPS, furn: S.furn, centre: { x: cx, z: cz }, loadGlb: async (id) => (await villaGlb('/library/f/prop/' + id + '/Q0.glb'))?.scene ?? null });
      group.add(D.group); details.push({ dispose: () => D.dispose() }); streetP = { plan: RR, stats: D.stats, group: D.group }; (window.__streetProps ??= new Map()).set(rec.id, streetP);
    } catch (err) { console.warn('street props', err); }
    /* web/build-open-space.js draws plan.open's props and ponds; ?openspace=0 skips it */
    stg('streetProps');
    if (plan.open?.length && !/[?&]openspace=0(&|$)/.test(location.search)) try {
      const OSm = await import('./build-open-space.js'), DO = await OSm.drawOpenSpace({ THREE, TSL, renderer: C.renderer, lib, lodService: C.rec?.()?.lod?.service ?? null }, plan, { sun, heightAt: (x, z) => plan.heightAt(x, z), loadGlb: async (id) => (await villaGlb('/library/f/prop/' + id + '/Q0.glb'))?.scene ?? null });
      group.add(DO.group); details.push(DO); (window.__openSpace ??= new Map()).set(rec.id, DO.stats);
    } catch (err) { console.warn('open space', err); }
    /* the greenery: pre-planned by the settlement (masks keep it off buildings and streets), shifted into the world, drawn by the forest stack */
    stg('openSpace');
    const greens = [];
    if (plan.greenery?.trees?.length) try {
      const b = await botany(), MOST = 260, near = plan.greenery.trees.map((q) => [Math.hypot(q.x, q.z), q]).sort((a, c) => a[0] - c[0]).slice(0, MOST);
      if (b.copyRoot) group.add(b.copyRoot);
      for (const [, q] of near) { if (typeof q.species !== 'string') continue; try { greens.push(b.treeCopy({ species: q.species, seed: 1 + ((q.seed ?? 0) % 2) }, { x: q.x + ox, y: q.y + y0, z: q.z + oz, yaw: q.yaw ?? 0, scale: q.scale ?? 1 })); } catch (err) { console.warn('town tree', q.species, err?.message ?? err); } }
    } catch (err) { console.warn('town trees', err); }
    let K = 0;
    /*
 * the carpet engine's own CLEAR ZONE (web/build-recipes.js clearZone) over the city's roads, pavements, kerbs, building footprints and paved squares
 * (sdk/src/city/city-ground.js, a pure function of the plan). Every row of the scene's ground carpets and of painted carpets inside is out; the gardens, parks, verges and pocket gardens keep their lawn (the garden carpet the plan plans). A stroke painted
 * after the city stays. Taken away with the city (dispose); nothing is baked, the scene saves the city's seed and params. window.__cityGround.get(id).measure() -> carpet rows inside the outline before and after, and on the roads after (0). ?citygrass=0 skips it.
 */
    stg('greenery');
    let GZ = null; const zid = 'city-' + rec.id, RC = () => globalThis.BUILD?.rec;
    if (plan.streets?.length && !/[?&]citygrass=0(&|$)/.test(location.search)) try {
      const GM = await import('/sdk/src/city/city-ground.js'); GZ = GM.cityGroundMask(plan); const b = GZ.box, wbox = { x0: b.x0 + ox, x1: b.x1 + ox, z0: b.z0 + oz, z1: b.z1 + oz }, inCity = (x, z) => x >= wbox.x0 && x <= wbox.x1 && z >= wbox.z0 && z <= wbox.z1 && Math.hypot(x - ox, z - oz) <= (plan.area?.r ?? 1e9) * 1.08;
      const onRoad = (x, z) => GZ.inside(x - ox, z - oz), before = RC()?.rowsIn?.(inCity) ?? null;
      RC()?.clearZone?.(zid, { box: wbox, inside: (x, z) => onRoad(x, z) });
      (window.__cityGround ??= new Map()).set(rec.id, { zone: zid, stats: GZ.stats, before, measure: () => ({ before, inside: RC()?.rowsIn?.(inCity) ?? null, onRoads: RC()?.rowsIn?.((x, z) => inCity(x, z) && onRoad(x, z)) ?? null, zones: RC()?.zones?.length ?? 0 }) });
    } catch (err) { console.warn('city ground', err); }
    stg('groundZone');
    globalThis.BUILD?.space?.noteSettlement?.(rec, plan);
    return { group, settlement: st, plan, spaceSig: SIGN, get stats() { return st.stats; }, X, xf: null, clearR, heightM() { return rec.h ?? 14; }, 
      setGrow(k) { K = k; group.visible = k > 0.05; }, setXform() {},
      update(now, dt) { if (K <= 0.05) return; st.update(camera, now, (dt || 0.016) * 1000); for (const f of details) f.update?.(camera, now); },
      dispose() { if (GZ) { RC()?.unclearZone?.(zid); window.__cityGround?.delete(rec.id); } st.dispose?.(); for (const f of details) f.dispose?.(); group.removeFromParent(); for (const g of greens) g.dispose(); } };
  }
  /*
 * one mesh per tree kind, tagged for the meshlet path),
 * seeded spots in a disc round the click, each tree on the ground where it stands. Moves, turns and scales as one item (the trees keep their heights from where it was placed).
 */
  const OBJECT_FAMILIES = new Set(['villa', 'furniture', 'buildings', 'vehicles', 'settlement', 'town', 'people']);
  async function make(rec) {
    padRef(rec, true); const h = await build(rec); if (rec.id != null && h?.group) h.group.userData.addId = rec.id;
    if (h?.group && h.xf && Array.isArray(rec.pivot) && carriesPlace(h)) pinPivot(THREE, h.group, rec.pivot);   /* its place is its base, so a lean turns it about its foot; a record without pivot keeps the old origin */
    /* web/build-add-pad.js, one rule for villa, buildings, settlement and town */
    if (h && PAD_FAMILIES.has(rec.family) && rec.params?.levelPlot !== false && rec.recipe !== 'villa-street' && rec.recipe !== 'villa-room') attachPad({ ...C, THREE }, h, rec, rec.family === 'villa');
    /* built things are Objects by their family, not by their part names (a bed, a floor rug or a sofa cover read as Land or Carpets in sdk/src/view/view-mode.js classify) */
    if (h?.group && OBJECT_FAMILIES.has(rec.family) && !h.group.userData.viewLayer) h.group.userData.viewLayer = 'objects';
    return h;
  }
  async function build(rec) {
    if (rec.family === 'botany') return rec.drift ? makeDrift(rec) : makeBotany(rec);
    if (rec.family === 'gaps') return makeGap(rec);
    if (rec.family === 'furniture') return makeFurniture(rec);
    if (rec.family === 'vehicles') return makeVehicle(rec);
    if (rec.family === 'buildings') return makeBuilding(rec);
    if (rec.family === 'components') return makeComponent(rec);
    if (rec.family === 'villa') return (await import('/sdk/src/onyro/villas.js')).makeVillaItem({ THREE, TSL, renderer: C.renderer, gy: C.gy, root, camera, wind: null, index: recIndex, child: villaChild, loadGlb: villaGlb, getLook: C.getLook, land: villaLand({ ...C, THREE }, padRef(rec)) }, rec);
    if (rec.family === 'town') return makeTown(rec);
    if (rec.family === 'settlement') return makeSettlement(rec);
    throw new Error('no maker for ' + rec.family);
  }
  /** a variation of a preset's dials, by the family's own rule (a deterministic sibling for a seed) */
  async function variantOf(family, recipe, params, seed, amount = 0.35) {
    try {
      if (family === 'botany' && recipe === 'botany-tree') { const B = await import('/sdk/src/recipes/botany/index.js'); return B.validateTree(B.variantTree(params, seed, amount)); }
      if (family === 'botany') { const B = await import('/sdk/src/recipes/botany/index.js'); return B.variantFlower ? B.validateFlower(B.variantFlower(params, seed, amount)) : params; }
      if (family === 'gaps') { S.gaps ??= await import('/sdk/src/recipes/gaps/index.js'); const g = S.gaps.GAPS[recipe]; return g.validate(g.variant(params, seed, amount)); }
      if (family === 'furniture') { S.furn ??= await import('/sdk/src/recipes/furniture/index.js'); return S.furn.validate(recipe, S.furn.variant(recipe, seed, params, amount)); }
      if (family === 'vehicles') { const H = await import('/sdk/src/recipes/hard/index.js'); return H.validate(recipe, H.variant(recipe, seed, params, amount)); }
      if (family === 'components') { S.comp ??= await import('/sdk/src/recipes/components/index.js'); const full = await (await fetch('presets/components.json')).json(), g = full.presets.find((p) => p.recipe === recipe)?.graph; return g ? S.comp.variant(g, params, seed, amount) : params; }
    } catch (e) { console.warn('add: variant', e); }
    return params;
  }
  /** each frame: the vehicles are re-added and drawn, our own botany and wind step */
  const tmpCam = camera;
  function tick(now, dt) {
    S.lib?.update?.(dt); if (S.ownWind) S.wind?.tick?.(dt); if (S.ownBot) S.bot?.update(camera, dt);
    if (S.fleet) { S.look?.update(dt); for (const v of S.vehicles.values()) { const t = v.t, Hh = t?.size?.[1] ?? 1.5, r = v.rec, X = v.X; S.fleet.add(v.name, { x: X.x, y: X.y + (t?.floor ? t.floor + 0.02 : 0) - (1 - v.k) * Hh * 1.1, z: X.z, yaw: X.yaw, wheel: 0, color: v.col, flake: 0.35, seed: 0.3, livery: r.params.livery ?? 0, dirt: clamp(0.02 + (r.wear ?? 0), 0, 1), bob: 0 }); } S.fleet.flush(tmpCam); }
  }
  return { root, make, variantOf, tick, botany, envOf, get stats() { return { vehicles: S.vehicles.size, ownBotany: S.ownBot }; } };
}
