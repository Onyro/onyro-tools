// Growth over anything: recipes that grow ON any mesh without knowing what it is. const g = growOver(scene | meshes, 'moss', { thickness: 0.2 }, { THREE, TSL, renderer, seed: 3 }); // returns at once scene.add(g.group); await g.ready; // the skin of the scene is built once (shared by every growth over the same target) each frame: g.update(camera, now); g.step(dt); // the wind comes from env.wind, colliders from env.colliders g.setParams({ thickness: 0.3 }); g.grow(false); g.dispose(); A growth reads only CUES of the surface (growth/skin.js): up-facing, crevice (enclosure), sky exposure, convex edges, height above the ground. Each is seeded per OBJECT id, so adding or removing a building elsewhere never changes how this one grew. Growth ids: moss, lichen, algae, fur, snow, frost, crust (shell family); ivy; crystals; barnacles; anemones; grass, kelp (core strand pools); coral, brain, fans, sponges (the coral family); coral-tower (the rule that turns a tall mesh into a reef tower).
import { buildSkin, collectMeshes, weightFn } from './skin.js';
import { GROWTH_TIERS, validateParams, defaultsOfSchema, variantOf, whereSpec, REEF } from './kit.js';
import { createShell, shellSchema, shellPresets } from './shell.js';
import { GROWTHS as MORE } from './registry-more.js';
import { createWind, createColliders } from '../index.js';

export { buildSkin, collectMeshes, weightFn, GROWTH_TIERS, validateParams, defaultsOfSchema, variantOf, whereSpec, REEF };

const shellGrowth = (id, label, kind, note, tags) => ({ id, label, note, kind: 'shell', tags, schema: shellSchema, presets: shellPresets, defaults: { ...defaultsOfSchema(shellSchema), ...shellPresets[id] ?? {} },
  create: (env, skin, P, o) => createShell(env, skin, P, { ...o, kind, id }) });

export const GROWTHS = {
  moss:   shellGrowth('moss', 'Moss', 'moss', 'Shells of moss in the crevices and on the upward faces, thicker where geometry closes in.', ['moss', 'green', 'damp', 'ruin', 'overgrown']),
  lichen: shellGrowth('lichen', 'Lichen', 'moss', 'Pale crusts on walls, thin and patchy.', ['lichen', 'crust', 'grey', 'old']),
  algae:  shellGrowth('algae', 'Algae', 'moss', 'Slimy green coat near the ground and in the damp corners, swaying.', ['algae', 'slime', 'underwater', 'wet']),
  fur:    shellGrowth('fur', 'Fur', 'fur', 'Strands over every surface: fur on anything.', ['fur', 'hair', 'fuzzy', 'soft', 'animal']),
  furShort: shellGrowth('furShort', 'Short fur', 'fur', 'A short, dense nap.', ['fur', 'velvet', 'nap', 'plush']),
  snow:   shellGrowth('snow', 'Snow', 'snow', 'A smooth pile on the upward faces the sky reaches, with the weather snow look.', ['snow', 'winter', 'white', 'cold', 'powder']),
  frost:  shellGrowth('frost', 'Frost', 'snow', 'A thin crystal film on edges and walls.', ['frost', 'ice', 'rime', 'cold']),
  crust:  shellGrowth('crust', 'Coral crust', 'moss', 'A thick porous coral crust around the object, ridged like a growing stack.', ['coral', 'crust', 'reef', 'encrust']),
  ...MORE,
};

/** the schema as plain JSON (for the SDK docs, an LLM tool definition, or the lab) */
export function growthSchema(id) {
  const G = GROWTHS[id]; return { title: G.label, type: 'object', properties: Object.fromEntries(Object.entries(G.schema).map(([k, d]) => [k, { type: d.type === 'color' ? 'string' : d.type, ...(d.type === 'color' ? { format: 'color' } : {}), default: G.defaults[k] ?? d.default, ...(d.min != null ? { minimum: d.min } : {}), ...(d.max != null ? { maximum: d.max } : {}), ...(d.enum ? { enum: d.enum } : {}), description: d.desc + (d.unit ? ` (${d.unit})` : '') }])) };
}
/** which growth do these words ask for? [[id, score], ...] best first */
export function growthForPrompt(text) {
  const ws = String(text).toLowerCase().replace(/[^a-z\- ]+/g, ' ').split(/\s+/).filter(Boolean), out = [];
  for (const [id, G] of Object.entries(GROWTHS)) { let sc = 0; for (const w of ws) { if (G.tags?.includes(w)) sc += 2; if (w === id || w === G.label.toLowerCase()) sc += 3; } if (sc) out.push([id, sc]); }
  return out.sort((a, b) => b[1] - a[1]);
}

// ------------------------------------------------------------------------------------------------ growOver
const skins = new WeakMap();
/** the skin of a target (a scene, a group or a list of meshes), built once and shared. Resolves to the skin; skin.stat has the numbers. */
export function skinOf(THREE, target, opts = {}) {
  const key = Array.isArray(target) ? target[0] : target; if (!key) throw new Error('growOver: nothing to grow on');
  const sig = [opts.tier ?? 'desktop', opts.cell ?? '', opts.edge ?? '', opts.groundY ?? '', Array.isArray(target) ? target.length : '', opts.filter ? opts.filterKey ?? 'f' : ''].join('|');
  let m = skins.get(key); if (!m) skins.set(key, (m = new Map()));
  if (!m.has(sig)) m.set(sig, buildSkin(THREE, target, opts));
  return m.get(sig);
}
export function forgetSkin(target) { const key = Array.isArray(target) ? target[0] : target; skins.delete(key); }

/** Environment for the growths: pass one (THREE, TSL, renderer, wind, colliders ...) or let growOver make a wind and colliders from THREE / TSL. */
export function growthEnv(o = {}) {
  const env = o.env ?? { THREE: o.THREE, TSL: o.TSL, renderer: o.renderer, wind: o.wind, colliders: o.colliders, glass: o.glass, snowSurface: o.snowSurface };
  if (!env.THREE || !env.TSL) throw new Error('growOver needs { THREE, TSL } (three/webgpu and three/tsl) in the options or in opts.env');
  env.wind ??= createWind(env.THREE, env.TSL, { strength: 0.5 }); env.colliders ??= createColliders(env.THREE, env.TSL, 8); return env;
}

/**
 * growOver(target, growthId, params, opts) -> handle
 *   target   a Scene / Object3D, or an array of meshes
 *   opts     { THREE, TSL, renderer, wind, colliders, env, seed = 1, tier = 'desktop' | 'phone' | 'high', filter(mesh), skin (reuse one), grown = true, groundY, onProgress }
 *   handle   { id, group, ready (Promise<handle>), params, setParams(patch), grow(on, dur), update(camera, now), step(dt), dispose(), stats, tris, skin, impl }
 * Growths run on the cues of the skin, so a scene that is entirely unknown to us works: a house, a car, a photogrammetry scan.
 */
export function growOver(target, growthId, params = {}, opts = {}) {
  const G = GROWTHS[growthId]; if (!G) throw new Error('growOver: unknown growth ' + growthId + ' (' + Object.keys(GROWTHS).join(', ') + ')');
  // a growth that brings its own lighter surface (Bloom) skips the skin: it takes the meshes and returns a handle of the same shape
  if (G.over) { const env0 = growthEnv(opts), list = Array.isArray(target) ? target : collectMeshes(target); return G.over(list, params, { ...opts, ...env0 }); }
  const env = growthEnv(opts), tier = opts.tier ?? 'desktop', seed = opts.seed ?? 1, P0 = validateParams(G.schema, { ...G.defaults, ...params }), group = new env.THREE.Group(); group.name = 'growth-' + growthId; group.userData.growth = true;
  const h = { id: growthId, label: G.label, group, params: P0, impl: null, skin: null, disposed: false, stats: { skinMs: 0, buildMs: 0, tris: 0 }, pending: [], time: 0 };
  h.ready = (async () => {
    const t0 = performance.now(), skin = opts.skin ?? await skinOf(env.THREE, target, { tier, filter: opts.filter, groundY: opts.groundY, onProgress: opts.onProgress, cell: opts.cell });
    if (h.disposed) return h; h.skin = skin; h.stats.skinMs = Math.round(performance.now() - t0);
    const t1 = performance.now(); h.impl = await G.create(env, skin, h.params, { seed, tier, grown: opts.grown !== false, onProgress: opts.onProgress, camera: opts.camera, target });
    if (h.disposed) { h.impl.dispose?.(); return h; }
    group.add(h.impl.group); h.stats.buildMs = Math.round(performance.now() - t1); h.stats.tris = h.impl.tris ?? 0; for (const f of h.pending) f(); h.pending.length = 0; return h;
  })();
  h.setParams = (patch) => { h.params = validateParams(G.schema, { ...h.params, ...patch }); const f = () => h.impl.setParams(patch); h.impl ? f() : h.pending.push(f); return h; };
  h.grow = (on = true, dur = 2.2) => { const f = () => h.impl.grow(on, dur, h.time); h.impl ? f() : h.pending.push(f); return h; };
  h.update = (camera, now) => { h.time = now; h.impl?.update?.(camera, now); };
  h.step = (dt) => h.impl?.step?.(dt);
  h.dispose = () => { h.disposed = true; h.impl?.dispose?.(); group.removeFromParent(); };
  Object.defineProperty(h, 'tris', { get: () => h.impl?.tris ?? 0 });
  return h;
}
