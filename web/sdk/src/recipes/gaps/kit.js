// The gap recipes' shared kit: `strandGap`. Pure JS here: no three.js, so node tools and the lab's list can read the schemas. A GAP is the object the lab, the composer and the role mapper all use: { meta: { id, label, note, tags, group, roles[] }, schema, defaults(), validate(p), variant(p, seed, amount, lock), PRESETS: { name: { label, params, tags, description } }, create(env, { params, seed, tier, placements, follow }) -> field } field = { group, update(camera, now), step(dt), grow(on, dur, now), dispose(), sockets(kind, opts), setOffset(i, [dx, dy, dz]), frame, tris, count } placements = [{ id?, x, y, z, yaw?, scale?, up?, w?, h?, anchors?...}] (a recipe reads what it needs); `follow: true` asks for setOffset (a recipe riding a moving socket).
import { validateParams, defaultsOfSchema, variantOf, shiftHue } from '../growth/kit.js';
import { mulberry, hashSeed, clamp, TAU, v3 } from '../util.js';
import { registerRecipe, createField, RECIPES } from '../index.js';

export { validateParams, defaultsOfSchema, variantOf, shiftHue, mulberry, hashSeed, clamp, TAU, v3 };

// ---- schema helpers (the same dial shape as every recipe schema: type, default, min, max, unit, desc, group, vary)
export const N = (def, min, max, desc, group = 'shape', o = {}) => ({ type: 'number', default: def, min, max, desc, group, ...o });
export const I = (def, min, max, desc, group = 'shape', o = {}) => ({ type: 'integer', default: def, min, max, desc, group, ...o });
export const C = (def, desc, group = 'colour', o = {}) => ({ type: 'color', default: def, desc, group, ...o });
export const E = (def, list, desc, group = 'shape', o = {}) => ({ type: 'string', default: def, enum: list, desc, group, ...o });
export const SEED = { type: 'integer', default: 1, min: 1, max: 99999, desc: 'Growth seed', group: 'shape', vary: 0 };

/** device tiers for the gaps: the density multiplier and the strand cap per field (the recipes core's tiers are applied again inside createField) */
export const GAP_TIERS = { phone: { q: 0.3, sides: 3 }, desktop: { q: 1, sides: 5 }, high: { q: 1.4, sides: 6 } };

/** the registry entry of a gap: schema + presets + the lab's helpers */
export function makeGap({ id, label, note, tags = [], group, roles = [], schema, presets = {}, create, extra = {} }) {
  const sc = { ...schema, seed: SEED };
  const g = { meta: { id, label, note, tags, group, roles, family: 'gaps' }, schema: sc, PRESETS: presets, create, ...extra,
    defaults: (preset) => ({ ...defaultsOfSchema(sc), ...(preset ? presets[preset]?.params ?? {} : {}) }),
    validate: (p) => validateParams(sc, p),
    variant: (p, seed = 1, amount = 0.4, lock = []) => variantOf(sc, p, seed, amount, lock) };
  g.preset = (name, over = {}) => g.validate({ ...g.defaults(), ...(presets[name]?.params ?? {}), ...over });
  return g;
}

/** Placements -> grey proxies the recipes core fits to: a cylinder per placement (radius, height from the placement or the recipe's own numbers) */
export function proxiesOf(placements, { id, radius = 0.4, height = 1 }) {
  return placements.map((pl, i) => {
    const s = pl.scale ?? 1, r = (pl.radius ?? radius) * s, h = (pl.height ?? height) * s;
    return { id: `${id}-${pl.id ?? i}`, shape: 'cylinder', pos: [pl.x ?? 0, (pl.y ?? 0) + h / 2, pl.z ?? 0], radius: r, height: h, yaw: pl.yaw, scale: s, up: pl.up, anchors: pl.anchors, link: pl };
  });
}

/** the recipe's extras hook for every strand gap: keeps what createField built (strands per proxy and their sockets) so the field can answer sockets() */
export const gapExtras = (ctx) => ({ built: ctx.built, offsets: ctx.offsets, update() {}, step() {}, dispose() {} });

/**
 * The generic strand gap: register the recipe in the recipes core on first use, build one field over all the placements (ONE pool for any number of clumps: one pipeline per type),
 * and expose sockets + setOffset. `recipe.build` may return `sockets: { kind: [{ p, up, tan, scale, rank, track: [[localStrand, v], ...] }] }` (positions are the rest pose, in world space).
 * `sizeOf(P)` gives the proxy a clump is fitted to ({ radius, height }).
 */
export const strandCreate = (recipe, sizeOf) => (env, o = {}) => {
  if (!RECIPES[recipe.meta.id]) registerRecipe(recipe);
  const P = validateParams(recipe.schema, o.params ?? {}), placements = o.placements?.length ? o.placements : [{ x: 0, y: 0, z: 0 }];
  const proxies = proxiesOf(placements, { id: recipe.meta.id, ...sizeOf(P) });
  const field = createField(env, recipe.meta.id, proxies, { params: P, seed: o.seed ?? 1, tier: o.tier ?? 'desktop', movable: !!o.follow || !!o.movable });
  field.gapProxies = proxies; field.count = proxies.length; field.tris ??= 0;
  field.sockets = (kind, opts = {}) => socketsOf(field, kind, opts);
  return field;
};
/** every proxy's sockets of a kind, with the strand indices mapped to the pool's sorted order (the follower reads them) */
function socketsOf(field, kind, opts) {
  const ex = field.extras, built = ex?.built; if (!built) return [];
  const out = [], rng = mulberry(hashSeed('sockets:' + kind, opts.seed ?? 1)), dens = opts.density ?? 1, remap = field.pool?.remap;
  built.forEach((b, i) => {
    for (const s of b.sockets?.[kind] ?? []) {
      if (dens < 1 && rng() > dens) continue;
      out.push({ ...s, host: i, hostId: field.gapProxies[i]?.id, track: s.track?.map(([k, v]) => [remap ? remap[k + ex.offsets[i]] : k + ex.offsets[i], v]) });
    }
  });
  return out;
}

/** the seeded orientation frame at a point whose growth direction is `up` */
export function frameOf(up) {
  const u = v3.norm(up), ref = Math.abs(u[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], a = v3.norm(v3.cross(u, ref)), b = v3.cross(u, a);
  return { u, a, b };
}
/** a palette from a few colour words (gaps use the Onyro palette: teal, copper, pale) */
export const PALETTES = {
  onyro: ['#1f8a8c', '#b8703a', '#f4e1c8'], moss: ['#2f5a1f', '#6fa532', '#c4e07a'], pearl: ['#c9bfae', '#efe7da', '#ffffff'], copper: ['#6a2f19', '#b8703a', '#f0c9a0'], teal: ['#0f4f58', '#2a8c8a', '#d8f2ec'],
};
