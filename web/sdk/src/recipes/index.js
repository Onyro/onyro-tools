// Procedural recipes: createField(env, 'anemone', proxies, { params, seed, tier }) -> a Field: wind from createWind())
import { mulberry, hashSeed, clamp } from './util.js';
import { createWind, createPool, strandFrame, makeSweep, color } from './core.js';
import { promptToParams as p2p } from './prompt.js';
import { createLightRig, LIGHT_TIERS } from './lights.js';
import { createColliders } from '../sim/colliders.js';
import { scatter2D, surfaceSamples, fitProxy } from './scatter.js';
import grass from './grass.js';
import { createBubbles } from './bubbles.js';
import { createGlass } from './glass.js';
import { createStreamedField, prewarmBuildWorkers, clearBuildCache, buildStats, defaultWorkers, BUILD_VERSION } from './stream.js';
import { installShaderCache, shaderCacheStats } from './shadercache.js';

export const RECIPES = { grass };
const BUILTIN = new Set(Object.keys(RECIPES)), builtinRef = { ...RECIPES };                     // the build workers know these (a recipe added with registerRecipe is built on the main thread)
export function registerRecipe(r) { RECIPES[r.meta.id] = r; }
export { createGlass, prewarmBuildWorkers, clearBuildCache, buildStats, defaultWorkers, BUILD_VERSION, installShaderCache, shaderCacheStats };
export { createBubbles, createColliders, createLightRig, LIGHT_TIERS, createWind, createPool, strandFrame, makeSweep, color, scatter2D, surfaceSamples, fitProxy, mulberry, hashSeed };

/** Device tiers: the density multiplier and the hard strand cap (phone caps keep a field under ~20 k strands and ~0.6 M vertices). */
export const TIERS = { phone: { q: 0.3, maxStrands: 14000, lodMin: 0.12, far: 30 }, desktop: { q: 1, maxStrands: 160000, lodMin: 0.2, far: 55 }, high: { q: 1.5, maxStrands: 320000, lodMin: 0.25, far: 80 } };

/** Which recipe do these words ask for? Scores every recipe's tags (and its id and label) against the words; returns [[id, score], ...] best first (empty if nothing matches). */
export function recipeForPrompt(text) {
  const ws = String(text).toLowerCase().replace(/[^a-z\- ]+/g, ' ').split(/\s+/).filter(Boolean), out = [];
  for (const [id, r] of Object.entries(RECIPES)) { let sc = 0; for (const w of ws) { if (r.meta.tags?.includes(w)) sc += 2; if (w === id || w === r.meta.label?.toLowerCase()) sc += 3; } if (sc) out.push([id, sc]); }
  return out.sort((a, b) => b[1] - a[1]);
}
export const defaultsOf = (id) => Object.fromEntries(Object.entries(RECIPES[id].schema).map(([k, v]) => [k, v.default]));
/** Fill defaults, clamp numbers to their range, drop unknown keys. */
export function validate(id, params = {}) {
  const sc = RECIPES[id].schema, out = {};
  for (const [k, d] of Object.entries(sc)) {
    let v = params[k] ?? d.default;
    if (d.type === 'number' || d.type === 'integer') { v = +v; if (!Number.isFinite(v)) v = d.default; v = clamp(v, d.min ?? -Infinity, d.max ?? Infinity); if (d.type === 'integer') v = Math.round(v); }
    else if (d.enum && !d.enum.includes(v)) v = d.default;
    out[k] = v;
  }
  return out;
}
export function promptToParams(id, text, base) { const P = validate(id, base); const r = p2p(id, text, P, RECIPES[id].schema, RECIPES[id].PRESETS); return { params: validate(id, r.params), applied: r.applied }; }
/** The schema as plain JSON (for the SDK docs, an LLM tool definition, or a UI). */
export const jsonSchema = (id) => ({ title: RECIPES[id].meta.label, type: 'object', properties: Object.fromEntries(Object.entries(RECIPES[id].schema).map(([k, d]) => [k,
  { type: d.type === 'color' ? 'string' : d.type, ...(d.type === 'color' ? { format: 'color' } : {}), default: d.default, ...(d.min != null ? { minimum: d.min } : {}), ...(d.max != null ? { maximum: d.max } : {}), ...(d.enum ? { enum: d.enum } : {}), description: d.desc + (d.unit ? ` (${d.unit})` : '') }])) });

/**
 * proxies: [{ id, shape: 'cylinder' | 'sphere' | 'box', pos: [x, y, z] (centre), radius, height | w, h, d }]
 * opts: { params, seed = 1, tier = 'desktop', lod }
 */
export function createField(env, id, proxies, opts = {}) {
  if (env.unit && Math.abs(Math.log(env.unit)) > 0.2) return metricField(env, id, proxies, opts);   // a scene that is not in metres (a 1:100 diorama): build in metres, show it scaled
  const recipe = RECIPES[id], tier = TIERS[opts.tier ?? 'desktop'], seed = opts.seed ?? 1;
  if (recipe?.createField) return recipe.createField(env, id, proxies, opts);   // recipes that make meshes, not solver pools (e.g. building.js), build their own field
  // opts.stream (or env.stream, a host that must never block: lensOver): build in the worker pool, nearest proxies first, and return at once (field.ready / field.done / field.pools); recipes with extras or a driver are built as before
  if ((opts.stream || env.stream) && !recipe.extras && !recipe.driver) return createStreamedField({ createPool, RECIPES, validate, TIERS }, env, id, proxies, opts, BUILTIN.has(id) && RECIPES[id] === builtinRef[id]);
  const field = { id, recipe, proxies, params: validate(id, opts.params), tier, seed, pool: null, extras: null, group: new env.THREE.Group(), time: 0 };
  field.group.name = 'recipe-field-' + id;
  function make() {
    const P = field.params, S = recipe.meta.S;
    let q = tier.q, built;
    for (let attempt = 0; attempt < 4; attempt++) {                                   // over the tier's strand cap: thin the field and try again
      built = proxies.map((proxy, i) => recipe.build({ proxy, params: P, rng: mulberry(hashSeed(String(proxy.id ?? i), seed)), S, q, index: i, budget: Math.max(1, Math.floor(tier.maxStrands / proxies.length)) }));
      const count = built.reduce((n, b) => n + b.strands.length, 0); if (count <= tier.maxStrands) break; q *= Math.min(0.8, (tier.maxStrands / count) * 0.92);   // over the tier's cap: scale the density by the ratio and rebuild
    }
    const strands = [], pdefs = [], offsets = [];
    built.forEach((b, i) => {
      const off = strands.length, f = fitProxy(proxies[i]); offsets.push(off);
      for (const s of b.strands) { strands.push({ ...s, proxy: i, parent: s.parent != null && s.parent >= 0 ? s.parent + off : -1, skin: s.skin ? s.skin.map((q) => ({ ...q, as: q.as + off, bs: q.bs + off })) : undefined }); }
      pdefs.push({ id: proxies[i].id, center: f.center, bound: b.bound, delay: 0.5 * (hashSeed(String(proxies[i].id ?? i), 7) % 1000) / 1000, collide: b.collide });
    });
    const driver = recipe.driver ? recipe.driver({ env, params: P, proxies, built, tier: { ...tier, name: opts.tier ?? 'desktop' } }) : null, pool = createPool(env, { S, strands, proxies: pdefs, driver, fuse: recipe.fuse?.(P) ?? null, movable: !!(opts.movable || recipe.meta.movable), styles: recipe.styles(P, S), sep: recipe.sep?.(P) ?? null, lod: { ...(opts.lod ?? {}), min: tier.lodMin, far: tier.far }, detail: tier.detail, ...(recipe.poolOpts?.(P) ?? {}) });
    field.pool = pool; field.group.add(pool.group); field.quality = q;
    field.extras = recipe.extras ? recipe.extras({ env, pool, params: P, proxies, built, offsets, driver, seed, tier: { ...tier, name: opts.tier ?? 'desktop' } }) : null; if (field.extras?.group) field.group.add(field.extras.group);
    field.stats = pool.stats; field.glowPoints = built.flatMap((b) => b.glowPoints ?? []); field.tris = pool.sweeps.reduce((n, s) => n + (s.tris ?? 0), 0) + (field.extras?.tris ?? 0);
  }
  field.setParams = (patch) => { const g = field.growing; field.params = validate(id, { ...field.params, ...patch }); field.dispose(true); make(); if (g != null) field.pool.grow(g, 0.01, -99); };
  field.setOffset = (i, o) => field.pool?.setOffset(i, o);                  // a recipe riding a moving rigid body: pass { movable: true } to createField, then set the body's translation each frame
  field.update = (camera, now) => { field.time = now; field.pool.update(camera, now); field.extras?.update?.(camera, now); };
  field.step = (dt) => { field.extras?.pre?.(dt); field.pool.step(dt); field.extras?.step?.(dt); };
  field.grow = (on, dur = 1.8, now = field.time, o) => { field.growing = on ? 1 : 0; field.pool.grow(on ? 1 : 0, dur, now, o); field.extras?.grow?.(on, dur, now, o); };   // o: { origin, speed, delay, jitter } spreads the growth (core.js pool.grow)
  field.dispose = (keep) => { if (!field.pool) return; field.group.remove(field.pool.group); field.pool.dispose(); if (field.extras?.group) field.group.remove(field.extras.group); field.extras?.dispose?.(); field.pool = null; field.extras = null; void keep; };
  make();
  field.ready = field.done = Promise.resolve(field);
  return field;
}

/**
 * env.unit = metres per scene unit (roles.js: roles.scale.unit). Every recipe is written in metres: strand thickness, blade length, moss depth. In a scene drawn at another scale the field
 * is built from proxies converted to metres and its group is scaled back by 1 / unit, so an anemone fitted to a 28 m building in a 5-unit diorama has strands of its own size, not 5 times thicker.
 * What the outside sees stays in scene units: field.proxies (the ripple's arrival times), update(camera) (a metric view of the camera for the level of detail) and grow(o) (origin, speed, delayOf).
 */
function metricField(env, id, proxies, opts) {
  const u = env.unit, T = env.THREE, S = new T.Matrix4().makeScale(u, u, u), m = (v) => (Array.isArray(v) ? v.map((x) => x * u) : typeof v === 'number' ? v * u : v);
  const toMetres = (p) => { const q = { ...p }; for (const k of ['pos', 'center', 'w', 'd', 'h', 'radius', 'height', 'base', 'top', 'size', 'r']) if (q[k] != null) q[k] = m(q[k]); return q; };
  const f = createField({ ...env, unit: 1 }, id, proxies.map(toMetres), opts); f.group.scale.multiplyScalar(1 / u); f.proxies = proxies; f.unit = u;
  const cam = new T.PerspectiveCamera(); cam.matrixAutoUpdate = false;
  const view = (c) => { if (!c) return c; c.updateMatrixWorld?.(); cam.projectionMatrix.copy(c.projectionMatrix); cam.projectionMatrixInverse.copy(c.projectionMatrixInverse ?? c.projectionMatrix.clone().invert()); cam.matrix.multiplyMatrices(S, c.matrixWorld); cam.updateMatrixWorld(true); return cam; };
  const up = f.update, gr = f.grow; f.update = (c, now) => up(view(c), now);
  f.grow = (on, dur, now, o) => gr(on, dur, now, o && { ...o, ...(o.origin ? { origin: m(o.origin) } : {}), ...(o.speed ? { speed: o.speed * u } : {}), ...(o.delayOf ? { delayOf: (c) => o.delayOf(c.map((x) => x / u)) } : {}) });
  for (const k of ['ready', 'done']) if (f[k]?.then) f[k] = f[k].then(() => f);
  return f;
}

/** createField with the streamed build, resolved when the first (nearest) chunk is on screen; field.done resolves when the rest has joined it. */
export async function createFieldAsync(env, id, proxies, opts = {}) { const f = createField(env, id, proxies, { ...opts, stream: true }); await f.ready; return f; }

// play area and detail tiers (tiers.js: extent, soft limit, middle ring of recorded loops, baked far cards)
export { createTiers, normalizeExtent, applyExtent, edgeFog, softLimit, splitItems, EXTENT_DEFAULT, createRidges, normalizeBackdrop, backdropKindFor, TREE_KINDS } from './tiers.js';
