// THE MEADOW ENGINE INSIDE BOTANY. One flower recipe (botany-flower): a flower of flora.js FLOWERS that carries a `meadow` key draws with this engine (one builder for every plant: parallel-transport stems, blades that curl, cup, fold and ruffle, phyllotaxis heads; one material with veins, grain and relief, light through thin tissue that stays dark in shade, pearl and glow; baked cards for the simple tier; a painted far speckle; drifts, clumps and rows), the rest keep our build (blooms.js). Which flower draws with which engine is judged side by side on the flowers kit before a key is set (C19: the better one survives). MEADOW_NAMES our flower name -> the engine's species (and back: meadowName) meadowKnobs(params) our dials (validateFlower) -> the engine's knobs (one name each: height -> size, stemBend, windGain -> windBend; the engine's own knobs pass through) meadowPalette(params) petalColor and leafColor onto the engine's colour roles (the species' own petal role), over its default palette createMeadowPlant(env, params, place) one plant (botany.flowers.plant for a meadow flower) createMeadowItems(env, items, o) many placed plants (botany.flowers.field): one instanced draw per species and variant, full plants (the cards and speckle belong to the field) createMeadowField(env, o) a whole meadow (botany.flowers.meadow): the engine's own field with drifts, clumps, rows, near / card / speckle tiers and growing in Light: the engine's material is lit by the scene (MeshStandardNodeMaterial with a translucency term); setLight follows the scene's first directional light.
import { createFlower, buildFlowerGeometry, makeFlowerUniforms, flowerMaterial, instancedGeometry, writeInstance, Wind, I } from './flowers.js';
import { createFlowerField } from './flower-field.js';
import { SPECIES as MEADOW_SPECIES } from './flower-species.js';
import { FLOWER_KNOBS, DEFAULT_PALETTE, PRESETS as MEADOW_PRESETS, knobDefaults } from './flower-presets.js';
import { flowerKey } from '../forms.js';   /* the new shape's own species */

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** our flower names and the engine's species (cowParsley is our cow-parsley; grass is meadow-grass; the rest share the name) */
export const MEADOW_NAMES = { poppy: 'poppy', buttercup: 'buttercup', daisy: 'daisy', cornflower: 'cornflower', 'cow-parsley': 'cowParsley', clover: 'clover', lavender: 'lavender', foxglove: 'foxglove',
  gentian: 'gentian', 'meadow-grass': 'grass', rose: 'rose', geranium: 'geranium', bougainvillea: 'bougainvillea', 'pearl-bloom': 'pearlBloom', lumen: 'lumen', veil: 'veil', 'gentian-f2': 'gentian2', 'pearl-bloom-f2': 'pearlBloom2', 'lumen-f2': 'lumen2' };
export const meadowName = (engineSpecies) => Object.keys(MEADOW_NAMES).find((k) => MEADOW_NAMES[k] === engineSpecies) ?? engineSpecies;
/** the role a species' petals are painted with (its main flower colour): petalColor goes there */
export const PETAL_ROLE = { poppy: 'red', buttercup: 'yellow', daisy: 'white', cornflower: 'blue', cowParsley: 'cream', clover: 'pink', lavender: 'violet', foxglove: 'mauve', gentian: 'gentian',
  grass: 'dry', rose: 'rose', geranium: 'scarlet', bougainvillea: 'bract', pearlBloom: 'pearl', lumen: 'glow', veil: 'pastelA', gentian2: 'gentian', pearlBloom2: 'pearl', lumen2: 'glow' };
/** the engine's species for a param set of ours (a FLOWERS entry with a meadow key), else null */
export function meadowOf(params, FLOWERS) { const f = typeof params === 'string' ? params : flowerKey(params); const m = FLOWERS?.[f]?.meadow ?? FLOWERS?.[f]?.meadowAs; return m && MEADOW_SPECIES[m] ? m : null; }
/** our dials -> the engine's knobs */
export function meadowKnobs(p, m) {
  const out = knobDefaults();
  for (const k of Object.keys(FLOWER_KNOBS)) if (typeof p[k] === 'number') out[k] = p[k];   /* the engine's own knobs live in FLOWER_SCHEMA under their own names */
  const H = MEADOW_SPECIES[m]?.height ?? 0.5;
  out.size = clamp((p.height ?? H) / H, FLOWER_KNOBS.size.min, FLOWER_KNOBS.size.max);
  if (typeof p.stemBend === 'number') out.stemBend = clamp(p.stemBend * 2, 0, FLOWER_KNOBS.stemBend.max);   /* ours 0..0.8 (a lean), the engine's 0..1.5 (curve and lean) */
  if (typeof p.windGain === 'number') out.windBend = clamp(p.windGain, 0, FLOWER_KNOBS.windBend.max);
  if (typeof p.leafSize === 'number' && p.leafiness === undefined) out.leafiness = clamp(p.leafSize, 0, 2);
  return out;
}
/** the fitted colours onto the engine's roles */
export function meadowPalette(p, m) { const pal = { ...DEFAULT_PALETTE }; if (p.petalColor && PETAL_ROLE[m]) pal[PETAL_ROLE[m]] = p.petalColor; if (p.leafColor) { pal.leaf = p.leafColor; pal.stem = p.leafColor; } return pal; }
const sceneOf = (o) => { let r = o; while (r?.parent) r = r.parent; return r; };
/** the scene's sun for the engine's translucency (it is lit by the scene's lights otherwise) */
export function sunOf(root) { let s = null; root?.traverse?.((o) => { if (!s && o.isDirectionalLight) s = o; }); if (!s) return null; const d = s.position.clone().sub(s.target?.position ?? s.position.clone().setScalar(0)).normalize(); return { dir: d, colour: s.color.clone().multiplyScalar(s.intensity) }; }

/** one plant of a meadow flower, the shape botany.flowers.plant returns ({ group, update, dispose }) */
export function createMeadowPlant(env, params, place = {}, o = {}) {
  const { THREE, TSL } = env, m = meadowOf(params, o.FLOWERS), stage = place.bloom === undefined ? 'mixed' : place.bloom < 0.25 ? 'bud' : place.bloom > 1.05 ? 'spent' : 'open';
  const f = createFlower({ THREE, TSL, species: m, seed: place.seed ?? params.seed ?? 1, stage, knobs: meadowKnobs(params, m), colours: meadowPalette(params, m) });
  f.group.position.set(place.x ?? 0, place.y ?? 0, place.z ?? 0); if (place.yaw) f.group.rotation.y = place.yaw; if (place.scale) f.group.scale.setScalar(place.scale);
  let lit = false;
  return { group: f.group, flower: f, meadow: m, stats: f.stats, update(camera, dt = 1 / 60, wind) { if (!lit) { const s = sunOf(sceneOf(f.group)); if (s) { f.setLight(s.dir, s.colour); lit = true; } } f.update(dt, wind ?? { strength: 0.3, angle: 60 }); },
    setPlace(p) { if (p.x !== undefined) f.group.position.set(p.x, p.y ?? f.group.position.y, p.z); if (p.yaw !== undefined) f.group.rotation.y = p.yaw; if (p.scale !== undefined) f.group.scale.setScalar(p.scale); },
    model: { height: (MEADOW_SPECIES[m]?.height ?? 0.5) * (params.height ? params.height / (MEADOW_SPECIES[m]?.height ?? 0.5) : 1) },
    grow(on) { if (on) f.regrow(); }, dispose() { f.dispose(); f.group.removeFromParent(); } };
}

/** many placed plants (items: { params, x, y, z, scale, yaw, seed, bloom }): one instanced mesh per species and variant, all full plants, one material per palette */
export function createMeadowItems(env, items, o = {}) {
  const { THREE, TSL } = env, group = new THREE.Group(); group.name = 'meadow-flowers';
  const V = o.variants ?? 3, byPal = new Map(), meshes = [], winds = [], t0 = performance.now();
  for (const it of items) { const m = meadowOf(it.params, o.FLOWERS); if (!m) continue; const K = meadowKnobs(it.params, m), pal = meadowPalette(it.params, m), key = JSON.stringify([pal, K]);
    let e = byPal.get(key); if (!e) byPal.set(key, (e = { K, pal, by: new Map() })); const v = ((it.seed ?? 1) % V + V) % V, vk = m + ':' + v; (e.by.get(vk) ?? e.by.set(vk, { m, v, list: [] }).get(vk)).list.push(it); }
  for (const e of byPal.values()) {
    const U = makeFlowerUniforms(THREE, TSL, e.K, e.pal), mat = flowerMaterial(THREE, TSL, U), wind = new Wind(U, false); U.setLook(e.K); winds.push({ U, wind });
    for (const { m, v, list } of e.by.values()) {
      const built = buildFlowerGeometry(THREE, m, { seed: 1000 + v * 7, stage: 'mixed', knobs: e.K }), g = instancedGeometry(THREE, built.geometry, list.length), a = g.userData.inst.array;
      list.forEach((it, i) => writeInstance(a, i, { x: it.x ?? 0, y: it.y ?? 0, z: it.z ?? 0, pscale: it.scale ?? 1, yaw: it.yaw ?? ((it.seed ?? i) * 2.399) % 6.283, birth: 0, seed: ((it.seed ?? i) * 0.618034) % 1 }));
      g.instanceCount = list.length; g.userData.inst.needsUpdate = true;
      const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mesh.name = 'meadow:' + m; group.add(mesh); meshes.push({ mesh, built });
    }
  }
  let lit = false;
  return { group, meshes, count: items.length, stats: { buildMs: Math.round(performance.now() - t0), draws: meshes.length },
    update(camera, dt = 1 / 60, w) { if (!lit) { const s = sunOf(sceneOf(group)); if (s) { for (const x of winds) { x.U.sunDir.value.copy(s.dir); x.U.sunColor.value.copy(s.colour); } lit = true; } } for (const x of winds) { x.wind.step(dt, w ?? { strength: 0.3, angle: 60 }); x.U.grow.value += dt; } },
    grow(on) { if (on) for (const x of winds) x.U.grow.value = 0; },
    dispose() { for (const x of meshes) { x.mesh.geometry.dispose(); x.built.geometry.dispose(); } group.removeFromParent(); } };
}

/** a whole meadow by the engine's own field: o { region: { x0, z0, x1, z1 } | from shape, mix: { ourName: weight }, density, knobs, palette, layout, preset, seed, camera, heightAt } */
export function createMeadowField(env, o = {}) {
  const { THREE, TSL, renderer } = env, P = o.preset ? MEADOW_PRESETS[o.preset] : null;
  const mix = Object.fromEntries(Object.entries(o.mix ?? P?.mix ?? { buttercup: 1 }).map(([k, w]) => [MEADOW_NAMES[k] ?? k, w]).filter(([k]) => MEADOW_SPECIES[k]));
  const f = createFlowerField({ THREE, TSL, renderer, camera: o.camera, region: o.region, mix, density: o.density ?? P?.knobs?.density, heightAt: o.heightAt ?? env.heightAt ?? (() => 0),
    knobs: { ...(P?.knobs ?? {}), ...(o.knobs ?? {}) }, palette: { ...(P?.palette ?? {}), ...(o.palette ?? {}) }, layout: o.layout ?? P?.layout ?? null, seed: o.seed ?? 1, avoid: o.where ? (x, z) => !o.where(x, z) || !!o.avoid?.(x, z) : o.avoid });
  let lit = false;
  return { group: f.group, field: f, groundNode: f.groundNode, stats: () => f.stats,
    update(camera, dt = 1 / 60, w) { if (!lit) { const s = sunOf(sceneOf(f.group)); if (s) { f.setLight(s.dir, s.colour); lit = true; } } f.update(dt, w ?? { strength: 0.3, angle: 60 }); },
    set: (k) => f.set(k), grow(on) { if (on) f.regrow?.(); }, dispose() { f.dispose(); f.group.removeFromParent(); } };
}
export { MEADOW_SPECIES, MEADOW_PRESETS, FLOWER_KNOBS as MEADOW_KNOBS, DEFAULT_PALETTE as MEADOW_PALETTE, I as MEADOW_INSTANCE };
