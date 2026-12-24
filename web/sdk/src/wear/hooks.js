// The wear hooks for the city's materials (sdk/src/city/materials.js has a `weather` slot that every material calls with its unlit albedo; the weather layer fills it with wet and snow, this fills it with age).
//   const wear = createWear(THREE, TSL, { age: 'old', care: 0.7 });
//   const hooks = createWearHooks(wear);                                   // { wall, roof, slab, road }
//   const mats = createCityMaterials(THREE, TSL, look, { shadows, lamps, ao, weather: composeHooks(hooks, cityHooks(TSL, weather, layer.surface)) });   // age first, then rain and snow on top
// Exactly what each hook is given (the city's own calls, today): wall({ albedo, roughness, normal, position, ao, up }), roof({ albedo, roughness, normal, position, ao }), slab({ albedo, roughness, normal, position, ao, lawn }), road({ albedo (LIT), roughness, normal, position, ao, wet }).
// What the city owners can add, one line each, and the wear gets better (all optional; each missing one falls back to something cheap):
//   seed   the building's seed (the facade has it: `seed`), so all of a building's walls, its roof and its pavement age as one history. Without it, an area of about 20 m shares a history.
//   edge   0..1 how close the surface is to a convex corner (the facade knows the bay fractions `f` and the floor line: edge = 1 - smoothstep(0, 0.35, min(fx, 1-fx) * bayW) is enough), drives chipped paint and cracks
//   drip   0..1 how close it is under a ledge or a sill (`sillStreak`, `slabStreak`); the wall hook already takes `up` for it
//   metal  0..1 for metal parts (the lamp posts, the awnings' frames), so they rust
//   fixture an id 0..1 of a window or frame, so a share of them are replaced in another colour
//   ageShift, careShift  this object's own age and care against the layer's (per object: a kept windmill beside a ruined one; the material library's dial block carries them)
export function createWearHooks(wear, o = {}) {
  const { TSL } = wear, { float, vec2, vec3, vec4, clamp, floor } = TSL, S = wear.surface;
  const seedAt = (P) => { const c = floor(vec2(P.x, P.z).div(o.cell ?? 20)); const p3 = c.mul(vec2(0.1031, 0.1030)).fract(); return p3.x.add(p3.y).mul(p3.x.add(37.7)).fract(); };      // an area-sized fallback id
  const histOf = (seed, expo) => { const r = (k) => seed.mul(k).add(0.37).fract(); return vec4(r(12.9898), r(78.233), expo ?? r(37.719).mul(0.65).add(0.35), r(94.673)); };
  const common = (a, extra = {}) => {
    const seed = float(a.seed ?? seedAt(a.position)), ao = a.ao ?? float(1), drip = clamp(float(a.drip ?? a.up ?? 0).mul(1.2).add(a.drip === undefined ? 0.22 : 0), 0, 1), edge = float(a.edge ?? 0.32);   // without the city's own edge and drip: a middling default, so walls still crack, chip and streak
    return { P: a.position, N: a.normal, color: a.albedo, roughness: float(a.roughness ?? 0.85), cue: vec4(float(1).sub(ao), clamp(ao.mul(1.15), 0, 1), edge, drip), hist: histOf(seed), misc: vec4(seed, float(a.metal ?? 0), float(a.fixture ?? 0), float(a.foliage ?? 0)), shift: a.ageShift !== undefined ? vec2(a.ageShift, a.careShift ?? 0) : null, ...extra };
  };
  const out = (r) => ({ albedo: r.color, roughness: r.roughness, normal: r.normal });
  return {
    /** walls (unlit albedo in, albedo, roughness and normal out) */
    wall: (a) => out(S.surface(common(a, { tags: o.tags !== false }))),
    /** roofs (albedo in, albedo out) */
    roof: (a) => ({ albedo: S.surface(common(a, { tags: false, N: a.normal })).color }),
    /** pavements and lawns (albedo in, albedo out); a lawn counts as foliage */
    slab: (a) => ({ albedo: S.surface(common({ ...a, foliage: a.lawn ?? 0 }, { tags: false })).color }),
    /** roads get the LIT colour: the wear is applied as the ratio of a mid-grey proxy before and after, so the lighting is kept */
    road: (a) => { const r = S.surface({ ...common({ ...a, albedo: vec3(0.5), normal: a.normal ?? vec3(0, 1, 0) }, { tags: false }) }); return { albedo: a.albedo.mul(clamp(r.color.div(0.5), 0, 1.4)) }; },
  };
}

/** run two sets of hooks one after the other: b sees what a returned (age first, then weather on top) */
export function composeHooks(a, b) {
  const keys = new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})]), out = {};
  for (const k of keys) {
    const fa = a?.[k], fb = b?.[k]; if (!fa || !fb) { out[k] = fa ?? fb; continue; }
    out[k] = (args) => { const ra = fa(args) ?? {}, rb = fb({ ...args, albedo: ra.albedo ?? args.albedo, roughness: ra.roughness ?? args.roughness, normal: ra.normal ?? args.normal }) ?? {}; return { ...ra, ...rb }; };
  }
  return out;
}
