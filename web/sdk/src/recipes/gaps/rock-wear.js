// No textures: everything is procedural. One material per type, shared by every rock, pebble, slab and cliff in a scene: rock opaque stone: mottling, strata bands, speckle, veins, cavity and edge tone, micro bump, then the wear layer glass the Onyro glass stones: pastel, softly glowing, opaque (a faked translucency, no transmission pass) skirt the soil/moss ring round a rock's base (alpha to coverage, no sorting) tuft small grass tufts round larger rocks (alpha to coverage) Presets and slider moves only change uniforms, so nothing recompiles. Geometry contract (rocks.js and cliffs.js both follow it): vertex attributes position, normal, rdata = (cavity 0..1, edge 0..1, strata coordinate, crack 0..1) instance attributes iPos = (P, pscale), iRot = orient, iInfo = (seed, wetness, tint, age), iGround = (ground height, slope x, slope z, lod + morph) — every component is listed below and in ATTRIBUTES.md (8 vertex buffers in all: WebGPU's default limit, so a new per-instance value must take a free slot, not a new attribute) The wear layer (one knob, `wear`, scales it all): lichen on exposed upward faces, moss on damp shaded faces and low down, dust in cracks and hollows, dark rain streaks on steep faces, wet darkening near water, a soil band at the ground. Credits: noise is a PCG hash;

import { wetSurface } from '../../materials/wet.js';
export const LOOK_KNOBS = {
  contrast:       { type: 'float', default: 0.4, min: 0, max: 1, step: 0.01, group: 'look', desc: 'How strongly the stone is mottled between its dark and light tones.' },
  grainScale:     { type: 'float', default: 6, min: 1, max: 30, step: 0.5, group: 'look', desc: 'Size of the surface grain: features per metre.' },
  bump:           { type: 'float', default: 0.6, min: 0, max: 1.5, step: 0.01, group: 'look', desc: 'Depth of the fine surface relief that catches the light.' },
  speckle:        { type: 'float', default: 0.2, min: 0, max: 1, step: 0.01, group: 'look', desc: 'Dark and light mineral grains, as in granite.' },
  speckleScale:   { type: 'float', default: 140, min: 20, max: 400, step: 5, group: 'look', desc: 'How fine those grains are: grains per metre.' },
  veins:          { type: 'float', default: 0.1, min: 0, max: 1, step: 0.01, group: 'look', desc: 'Thin pale quartz veins running through the stone.' },
  strataContrast: { type: 'float', default: 0.3, min: 0, max: 1, step: 0.01, group: 'look', desc: 'How different neighbouring rock layers are in colour.' },
  edgeWear:       { type: 'float', default: 0.35, min: 0, max: 1, step: 0.01, group: 'look', desc: 'Fresh, paler stone along chipped and worn edges.' },
  cavityDark:     { type: 'float', default: 0.55, min: 0, max: 1, step: 0.01, group: 'look', desc: 'How dark hollows and cracks are.' },
  roughness:      { type: 'float', default: 0.82, min: 0.3, max: 1, step: 0.01, group: 'look', desc: 'Dry surface roughness: lower is more polished.' },
  tintVar:        { type: 'float', default: 0.25, min: 0, max: 0.6, step: 0.01, group: 'look', desc: 'How much each stone differs in brightness from its neighbours.' },
  accentShare:    { type: 'float', default: 0.25, min: 0, max: 1, step: 0.01, group: 'look', desc: 'Share of stones in the accent colour (a second rock type mixed in).' },
  glassGlow:      { type: 'float', default: 0.6, min: 0, max: 2, step: 0.01, group: 'glass', desc: 'Glass stones: how much soft light they give off.' },
  glassClarity:   { type: 'float', default: 0.5, min: 0, max: 1, step: 0.01, group: 'glass', desc: 'Glass stones: clear (1) or milky and clouded (0).' },
};

export const WEAR_KNOBS = {
  wear:        { type: 'float', default: 0.6, min: 0, max: 1, step: 0.01, group: 'wear', desc: 'Master weathering: lichen, moss, dust and streaks all scale with it.' },
  lichen:      { type: 'float', default: 0.4, min: 0, max: 1, step: 0.01, group: 'wear', desc: 'Crusty lichen rosettes on exposed, upward, convex faces.' },
  lichenScale: { type: 'float', default: 7, min: 1, max: 25, step: 0.5, group: 'wear', desc: 'Lichen patch size: patches per metre.' },
  moss:        { type: 'float', default: 0.35, min: 0, max: 1, step: 0.01, group: 'wear', desc: 'Moss on damp, shaded, upward faces and low down near the ground.' },
  mossFacing:  { type: 'float', default: 0, min: -180, max: 180, step: 1, group: 'wear', desc: 'Compass direction of the shaded side moss prefers, in degrees (0 = +z).' },
  moisture:    { type: 'float', default: 0.4, min: 0, max: 1, step: 0.01, group: 'wear', desc: 'How damp the place is: feeds moss and darkens hollows.' },
  waterLevel:  { type: 'float', default: -100, min: -100, max: 50, step: 0.01, group: 'wear', desc: 'World height of water; stone below it is wet and glossy.' },
  wetBand:     { type: 'float', default: 0.3, min: 0, max: 3, step: 0.01, group: 'wear', desc: 'How far above the water stone stays wet (splash, spray), in metres.' },
  rain:        { type: 'float', default: 0, min: 0, max: 1, step: 0.01, group: 'wear', desc: 'Rain: darkens and glosses every surface.' },
  dust:        { type: 'float', default: 0.35, min: 0, max: 1, step: 0.01, group: 'wear', desc: 'Dust and grit settled in cracks, hollows and on ledges.' },
  streaks:     { type: 'float', default: 0.3, min: 0, max: 1, step: 0.01, group: 'wear', desc: 'Dark rain streaks running down steep faces.' },
  skirt:       { type: 'float', default: 0.6, min: 0, max: 1, step: 0.01, group: 'wear', desc: 'Soil and moss band where stone meets the ground, and the soil ring round it.' },
  waterline:   { type: 'float', default: 0.5, min: 0, max: 1, step: 0.01, group: 'wear', desc: 'A thin wet sheen and a darker line where stone meets the water surface.' },
  underwater:  { type: 'float', default: 0.6, min: 0, max: 1, step: 0.01, group: 'wear', desc: 'How strongly stone below the water takes the water\'s colour and darkens with depth.' },
  skirtHeight: { type: 'float', default: 0.1, min: 0.01, max: 0.6, step: 0.01, group: 'wear', desc: 'Height of that band above the ground, in metres.' },
};

// colour roles; a preset or a photo supplies them (sRGB hex or THREE.Color)
export const COLOUR_ROLES = ['dark', 'mid', 'light', 'accent', 'lichen', 'lichenAlt', 'moss', 'soil', 'dust', 'grass', 'glassA', 'glassB', 'glassC', 'water'];
const NEUTRAL = { water: '#2e4a46', dark: '#55524d', mid: '#8c8880', light: '#c4c0b8', accent: '#77757a', lichen: '#b5b28f', lichenAlt: '#d6d2c2',
  moss: '#5a6634', soil: '#5c4d3c', dust: '#a59c8c', grass: '#6c7a3e', glassA: '#f3c8dc', glassB: '#c8d8f4', glassC: '#d4f0e2' };

export const knobDefaults = defs => Object.fromEntries(Object.entries(defs).map(([k, d]) => [k, d.default]));

export function createRockMaterials({ THREE, TSL, colours = {}, knobs = {} }) {
  const { Fn, wgsl, wgslFn, uniform, attribute, varying, property, float, vec3, vec4, positionGeometry, normalGeometry, positionWorld,
    cameraPosition, cameraViewMatrix, modelWorldMatrix, dFdx, dFdy, mix, smoothstep, saturate, max, min, abs, normalize, dot,
    cross, pow, sign, step, fract, floor, sin, cos, uv, luminance, time, select, exp } = TSL;

  const K = { ...knobDefaults(LOOK_KNOBS), ...knobDefaults(WEAR_KNOBS), ...knobs };
  const U = {};
  for (const k of [...Object.keys(LOOK_KNOBS), ...Object.keys(WEAR_KNOBS)]) U[k] = uniform(Number(K[k]));
  U.mossFacing.value = K.mossFacing * Math.PI / 180;
  const C = {};
  for (const r of COLOUR_ROLES) C[r] = uniform(new THREE.Color(colours[r] ?? NEUTRAL[r]));
  U.sunDir = uniform(new THREE.Vector3(0.3, 0.8, 0.5).normalize());   /* for the glass back-glow; the host keeps it current */
  U.motion = uniform(1);

  // ---------------------------------------------------------------- noise (WGSL)
  const LIB = wgsl(/* wgsl */`
fn rk_pcg(v: u32) -> u32 { let s = v * 747796405u + 2891336453u; let w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
fn rk_h(c: vec3i, salt: u32) -> f32 {
  let h = rk_pcg((bitcast<u32>(c.x) * 73856093u) ^ (bitcast<u32>(c.y) * 19349663u) ^ (bitcast<u32>(c.z) * 83492791u) ^ (salt * 2654435769u));
  return f32(h >> 8u) * (1.0 / 16777216.0);
}
fn rk_noise(p: vec3f, salt: u32) -> f32 {
  let i = vec3i(floor(p)); let f = fract(p); let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  let a = rk_h(i, salt); let b = rk_h(i + vec3i(1, 0, 0), salt); let c = rk_h(i + vec3i(0, 1, 0), salt); let d = rk_h(i + vec3i(1, 1, 0), salt);
  let e = rk_h(i + vec3i(0, 0, 1), salt); let g = rk_h(i + vec3i(1, 0, 1), salt); let k = rk_h(i + vec3i(0, 1, 1), salt); let l = rk_h(i + vec3i(1, 1, 1), salt);
  return mix(mix(mix(a, b, u.x), mix(c, d, u.x), u.y), mix(mix(e, g, u.x), mix(k, l, u.x), u.y), u.z);
}
`);
  // value noise 0..1; the rotation hides the lattice axes between calls at different scales
  const noise = wgslFn(`fn rk_n(p: vec3f, salt: f32) -> f32 {
  let r = mat3x3f(0.80, 0.36, -0.48, -0.60, 0.48, -0.64, 0.0, 0.80, 0.60);
  return rk_noise(r * p, u32(salt));
}`, [LIB]);
  const N = (p, s) => noise({ p, salt: float(s) });
  // one hash per lattice cell, no blending: 1/8 the cost of a noise tap, for speckle and per-layer colour
  const cellFn = wgslFn(`fn rk_c(p: vec3f, salt: f32) -> f32 { return rk_h(vec3i(floor(p)), u32(salt)); }`, [LIB]);
  const cell = (p, s) => cellFn({ p, salt: float(s) });

  // ---------------------------------------------------------------- shared vertex inputs
  // per vertex, written by rocks.js buildRockData (stones) and cliffs.js build (cliffs):
  //   position: P, m; stones in unit space (longest half-axis 0.5, scaled by iPos.w), cliffs in world metres. Read: here.
  //   normal: N, unit vector from the SDF gradient (stones) or the finest grid (cliffs); every LOD shares it. Read: here.
  //   rdata.x: occlusion (cavity), 0..1, SDF ambient occlusion / recess below the local mean; cliffs add a damp base band. Read: rock surface.
  //   rdata.y: curvature (edge), 0..1, convexity from the SDF laplacian / offset above the local mean. Read: rock surface.
  //   rdata.z: strata, layer coordinate (integer part = layer index, fraction = position in the layer), unbounded. Read: rock surface.
  //   rdata.w: crack, 0..1, nearness to a crack (stones) or a joint (cliffs). Read: rock surface (dust).
  // per instance, written by rocks.js createRockField.update (field), createRock (close-up stone), cliffs.js (one per chunk):
  //   iPos.xyz: P, world m, the stone's centre (0 for close-up stones and cliffs, which use the mesh transform). Read: here.
  //   iPos.w: pscale, m, the stone's longest length (1 for cliffs). Read: here, glass unit space.
  //   iRot.xyzw: orient, unit quaternion (x, y, z, w) from the row's q. Read: here.
  //   iInfo.x: seed, 0..1, the row's hash; picks accent tone, brightness, vein direction. Read: rock surface.
  //   iInfo.y: wetness, 0..1, the row's moisture (near water, shade); feeds moss and darkens hollows. Read: rock surface.
  //   iInfo.z: tint, 0..1, position along the glass palette (glassA -> glassB -> glassC). Read: glass surface only.
  //   iInfo.w: age, 0..2 (1 = default), multiplies the wear layer (lichen, moss, dust, streaks) for this instance. Read: rock surface.
  //   iGround.x: height of the ground under the instance centre, world m (-1e4 = none, cliffs). Read: rock surface (soil band, moss).
  //   iGround.y, iGround.z: slope of that ground, dy/dx and dy/dz (unitless). Read: rock surface.
  //   iGround.w: lod + morph: integer = icosphere level of this LOD mesh, fraction 0.001..0.991 = geomorph 0..1; < 0 = off. Read: here.
  const iPos = attribute('iPos', 'vec4'), iRot = attribute('iRot', 'vec4');
  const iInfo = attribute('seed', 'vec4'), iGround = attribute('groundY', 'vec4'), rdata = attribute('occlusion', 'vec4');
  const qrot = (q, v) => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2));
  // geomorph (rocks.js): iGround.w = the LOD mesh's level + morph (0..1); vertices born at that level slide from the
  // midpoint of their parent edge (rmorph.xyz) to their true place. w < 0 turns it off (close-up stones, cliffs).
  //   rmorph.xyz (per vertex): rest, same space as position: where the vertex sits on the next coarser LOD (its parent edge's midpoint).
  //   rmorph.w (per vertex): lod, the icosphere level the vertex appears at (0 = base; -1 = never morphs, cliffs). Read: here.
  const rmorph = attribute('rest', 'vec4');
  const top = floor(iGround.w), mf = iGround.w.sub(top).sub(0.001).div(0.99).clamp(0, 1);
  const own = abs(rmorph.w.sub(top)).lessThan(0.5).and(iGround.w.greaterThanEqual(0));
  const localPos = mix(rmorph.xyz, positionGeometry, select(own, mf, float(1)));
  const instancePosition = qrot(iRot, localPos.mul(iPos.w)).add(iPos.xyz);
  const vN = varying(qrot(iRot, normalGeometry), 'vRkN');
  const vP = varying(localPos.mul(iPos.w), 'vRkP');   /* metres, fixed to the stone (noise rides with it) */
  const vD = varying(rdata, 'vRkD');
  const vI = varying(iInfo, 'vRkI');   /* iInfo for the fragment stage (seed, wetness, tint, age) */
  const vS = varying(iPos.w, 'vRkS');   /* pscale for the fragment stage (glass unit space) */
  const vG = varying(vec4(iGround.x.sub(iGround.y.mul(iPos.x)).sub(iGround.z.mul(iPos.z)), iGround.yzw), 'vRkG');   /* ground plane y = x + y*X + z*Z (world), w = lod */

  const worldNormal = () => normalize(modelWorldMatrix.mul(vec4(vN, 0)).xyz);
  // smoothstep with a > b (falling): WGSL/Metal leave reversed edges undefined, so spell it out
  const fall = (a, b, x) => smoothstep(b, a, x).oneMinus();
  const toView = n => normalize(cameraViewMatrix.mul(vec4(n, 0)).xyz);

  // perturb a world normal by a height field (metres) using screen-space derivatives
  const bumped = (N0, h) => {
    const dpx = dFdx(positionWorld), dpy = dFdy(positionWorld);
    const r1 = cross(dpy, N0), r2 = cross(N0, dpx);
    const det = dot(dpx, r1);
    const grad = r1.mul(dFdx(h)).add(r2.mul(dFdy(h))).mul(sign(det));
    return normalize(N0.mul(abs(det)).sub(grad));
  };

  // ---------------------------------------------------------------- rock surface + wear
  const rockSurface = () => {
    const N0 = worldNormal().toVar();
    const P = vP, W = positionWorld, D = vD, I = vI;
    const g = U.grainScale;
    const n1 = N(P.mul(g.mul(0.13)), 1).toVar();   /* broad mottle */
    const n2 = N(P.mul(g), 2).toVar();   /* grain */
    const n3 = N(P.mul(g.mul(3.1)), 3).toVar();   /* fine grain */
    const n4 = cell(P.mul(U.speckleScale), 4).toVar();   /* mineral speckle: one hash per grain */
    const cav = D.x, edge = D.y, strat = D.z, crack = D.w;
    const up = N0.y;
    const wearK = U.wear.mul(I.w.mul(2));   /* global wear x this instance's wear (0.5 = the preset's) */

    // ---- masks (wear)
    const shadeDir = vec3(sin(U.mossFacing), 0, cos(U.mossFacing));
    const shade = dot(N0, shadeDir).mul(0.5).add(0.5);
    const moist = saturate(I.y.mul(0.6).add(U.moisture).sub(0.15).add(cav.mul(0.3))).toVar();
    const hGround = W.y.sub(vG.x.add(vG.y.mul(W.x)).add(vG.z.mul(W.z))).toVar();
    const nearGround = fall(0.7, 0.0, hGround);
    // lichen: rosettes on exposed, upward, convex, not-too-wet stone
    const lN = N(P.mul(U.lichenScale), 11).mul(0.6).add(n1.mul(0.4));   /* the broad mottle clusters the rosettes */
    const lExp = saturate(up.mul(0.55).add(0.45).add(edge.mul(0.35)).sub(cav.mul(0.9)).sub(moist.mul(0.25)).sub(nearGround.mul(0.4)));
    const lA = U.lichen.mul(wearK).mul(lExp);
    const lTh = lA.mul(-0.5).add(0.8);
    const lV = lN.add(n3.sub(0.5).mul(0.07));
    const lichen = smoothstep(lTh, lTh.add(0.035), lV).mul(0.92).toVar();
    const lRim = lichen.sub(smoothstep(lTh.add(0.03), lTh.add(0.09), lV));
    // moss: damp, shaded, upward, hollows, low down
    const mExp = saturate(up.mul(0.5).add(0.15).add(shade.sub(0.5).mul(0.6)).add(moist.mul(0.55)).add(cav.mul(0.25)).add(nearGround.mul(0.35)).sub(edge.mul(0.35)));
    const mA = U.moss.mul(wearK).mul(mExp);
    const mTh = mA.mul(-0.9).add(1.05);
    const moss = smoothstep(mTh, mTh.add(0.1), n1.mul(0.55).add(n2.mul(0.45)).add(n3.sub(0.5).mul(0.18))).toVar();
    // dust: cracks, hollows, ledges
    const dust = saturate(crack.mul(0.9).add(cav.mul(0.7)).add(saturate(up).mul(cav).mul(0.6))).mul(U.dust).mul(wearK)
      .mul(smoothstep(0.25, 0.65, n3.add(0.15))).toVar();
    // streaks: long vertical stains on steep faces
    const steep = fall(0.7, 0.15, abs(up));
    const sN = N(vec3(W.x.mul(7), W.y.mul(0.28), W.z.mul(7)), 7);
    const streak = smoothstep(0.5, 0.8, sN).mul(steep).mul(U.streaks).mul(wearK).mul(n1.add(0.35)).toVar();
    // soil band at the ground (rocks only; cliffs carry a ground plane far below)
    const band = saturate(U.skirtHeight.mul(n2.mul(0.9).add(0.55)).sub(hGround).div(U.skirtHeight.mul(0.6))).mul(U.skirt).toVar();
    // wet: water's edge, spray band and rain
    const wetW = fall(U.waterLevel.add(U.wetBand.mul(n2.mul(0.5).add(0.75))).add(0.001), U.waterLevel.add(U.wetBand.mul(0.15)), W.y);
    const wet = max(max(U.rain, wetW), band.mul(moist).mul(0.5)).toVar();
    // nothing grows where the water reaches
    lichen.assign(lichen.mul(wetW.oneMinus())); moss.assign(moss.mul(wetW.mul(0.8).oneMinus()));

    // ---- relief
    const hRock = n2.mul(0.6).add(n3.mul(0.34)).add(n4.mul(0.06)).mul(U.bump).mul(0.0045);
    const hMoss = n3.mul(0.75).add(n4.mul(0.25)).mul(0.004);
    const h = mix(hRock, hMoss, moss).mul(wet.mul(-0.3).add(1)).add(lichen.mul(0.0006));
    const Nb = bumped(N0, h);

    // ---- colour
    const hash = I.x;
    const base = mix(C.mid, C.accent, step(U.accentShare.oneMinus(), fract(hash.mul(7.31)))).mul(hash.sub(0.5).mul(U.tintVar).add(1)).toVar();
    const m = n1.mul(0.65).add(n2.mul(0.35)).sub(0.5).mul(2.2).mul(U.contrast);
    const col = mix(base, C.dark, saturate(m.negate())).toVar();
    col.assign(mix(col, C.light, saturate(m)));
    const layer = cell(vec3(strat, hash.mul(37), 0.5), 21).sub(0.5).mul(2.0).mul(U.strataContrast);
    col.assign(mix(col, C.dark, saturate(layer.negate())));
    col.assign(mix(col, C.light, saturate(layer)));
    const lam = fall(0.09, 0.0, min(fract(strat), fract(strat).oneMinus()));
    col.assign(col.mul(lam.mul(U.strataContrast).mul(-0.3).add(1)));
    col.assign(mix(col, C.dark.mul(0.7), step(0.8, n4).mul(U.speckle).mul(0.6)));
    col.assign(mix(col, C.light, step(n4, 0.16).mul(U.speckle).mul(0.45)));
    // quartz veins: one or two wavy parallel bands through about half the stones, at a direction of their own
    const vDir = normalize(vec3(sin(hash.mul(20.1)), cos(hash.mul(31.7)), sin(hash.mul(47.3))));
    const vc = dot(P, vDir).mul(g.mul(0.22)).add(n1.mul(0.9)).add(n2.mul(0.12));
    const vein = fall(0.022, 0.006, abs(fract(vc).sub(0.5))).mul(step(0.45, fract(hash.mul(13.7))));
    col.assign(mix(col, C.light.mul(1.12), vein.mul(U.veins)));
    col.assign(mix(col, C.light, saturate(edge).mul(U.edgeWear).mul(0.55)));
    col.assign(col.mul(cav.mul(U.cavityDark).mul(-0.55).add(1)));
    col.assign(mix(col, C.dust, dust));
    col.assign(col.mul(streak.mul(-0.5).add(1)));
    const lCol = mix(C.lichen, C.lichenAlt, smoothstep(0.45, 0.65, n2)).mul(n3.mul(0.3).add(0.85));
    col.assign(mix(col, lCol.mul(lRim.mul(0.25).add(1)), lichen));
    col.assign(mix(col, mix(C.moss.mul(0.62), C.moss.mul(1.12), n3), moss));
    const soil = mix(C.soil, C.moss.mul(0.8), moist.mul(0.4).mul(smoothstep(0.4, 0.7, n2)));
    col.assign(mix(col, soil.mul(0.8), band));
    // wet: darker, richer
    col.assign(wetSurface(TSL, { color: col, roughness: float(U.roughness), wetness: wet }).color);
    // at the water: a dark wet line just above the surface and a pale sheen right at it; below, the water's colour with depth
    const dw = W.y.sub(U.waterLevel);
    const line = smoothstep(0.0, 0.012, dw).mul(fall(0.05, 0.012, dw)).mul(U.waterline);
    const sheen = fall(0.012, 0.0, abs(dw)).mul(U.waterline);
    col.assign(col.mul(line.mul(-0.45).add(1)));
    col.assign(mix(col, C.light.mul(0.9), sheen.mul(0.35)));
    const depthW = saturate(dw.negate().div(1.2));
    col.assign(mix(col, mix(col.mul(C.water).mul(2.2), C.water.mul(0.6), depthW), saturate(dw.negate().mul(40)).mul(U.underwater).mul(depthW.mul(0.6).add(0.4))));

    const dryRough = mix(mix(mix(U.roughness, 0.92, lichen), 1.0, moss), 0.95, max(dust, band));
    const rough = wetSurface(TSL, { color: col, roughness: dryRough, wetness: wet.mul(moss.mul(-0.7).add(1)) }).roughness;
    return { albedo: max(col, vec3(0)), n: Nb, rough, ao: cav.mul(-0.55).add(1) };
  };

  // ---------------------------------------------------------------- glass stones (Onyro art world)
  // glass reads as glass by three cues: a dark, almost colourless diffuse body; colour that deepens with thickness
  // (Beer–Lambert: thick centre saturated, thin edges pale); and light carried through it, a bright caustic core on the
  // side away from the sun plus a glow when the sun is behind. Sharp highlights come from a clearcoat.
  const glassSurface = () => {
    const N0 = worldNormal().toVar();
    const P = vP, I = vI;
    const V = normalize(cameraPosition.sub(positionWorld));
    const nv = saturate(dot(N0, V)).toVar();
    const hue = I.z;
    const a = mix(C.glassA, C.glassB, smoothstep(0.2, 0.55, hue));
    const pastel = mix(a, C.glassC, smoothstep(0.6, 0.9, hue)).toVar();
    const sz = vS.max(0.02);
    const q = P.div(sz);   /* unit space: the cloud fills each stone the same way */
    const t = time.mul(U.motion).mul(0.03);
    const cloud = N(q.mul(2.2).add(vec3(0, t, 0)), 41).mul(0.6).add(N(q.mul(5.1), 42).mul(0.4)).toVar();
    const thick = pow(nv, 0.7).mul(mix(cloud.mul(0.6).add(0.7), 1, U.glassClarity));
    const absorb = vec3(1).sub(pastel).mul(mix(4.0, 2.2, U.glassClarity));
    const through = exp(absorb.mul(thick).negate()).toVar();   /* what light keeps after crossing the stone */
    const sun = U.sunDir;
    const caustic = pow(saturate(dot(N0, sun.negate()).mul(0.5).add(0.5)), 5).mul(nv).mul(1.4);
    const back = pow(saturate(dot(V, sun.negate())), 4).mul(1.2);
    const milk = cloud.mul(U.glassClarity.oneMinus()).mul(0.35);
    const glow = through.mul(nv.mul(0.45).add(0.2).add(back).add(caustic)).add(pastel.mul(milk)).mul(U.glassGlow);
    const rim = mix(pastel, vec3(1), 0.5).mul(pow(nv.oneMinus(), 4).mul(0.35));
    const h = N(q.mul(9), 43).mul(0.0008);
    return { albedo: mix(through, pastel, 0.3).mul(0.14), n: bumped(N0, h), rough: mix(0.18, 0.05, U.glassClarity), emissive: glow.add(rim) };
  };

  // the surface runs in setupDiffuseColor, not colorNode: three r186's shadow pass multiplies by colorNode.a, so a heavy
  // colorNode would run per shadow-map texel (see generative-lens-materials NOTES)
  let mid = 0;
  function surfaceMaterial(build, { emissive = false, Ctor = THREE.MeshStandardNodeMaterial } = {}) {
    const id = mid++;
    const nP = property('vec3', 'rkN' + id), rP = property('float', 'rkR' + id), aoP = property('float', 'rkA' + id);
    const alP = property('vec3', 'rkC' + id), eP = property('vec3', 'rkE' + id);
    const call = Fn(() => {
      const s = build();
      nP.assign(s.n); rP.assign(s.rough); aoP.assign(s.ao ?? 1); eP.assign(s.emissive ?? vec3(0));
      return s.albedo;
    })();
    const Kls = class extends Ctor {
      setupDiffuseColor(builder) { alP.assign(call); return super.setupDiffuseColor(builder); }
    };
    const mat = new Kls();
    mat.positionNode = instancePosition;
    mat.colorNode = alP;
    mat.roughnessNode = rP;
    mat.metalnessNode = float(0);
    mat.normalNode = toView(nP);
    mat.aoNode = aoP;
    if (emissive) mat.emissiveNode = eP;
    return mat;
  }

  const rock = surfaceMaterial(rockSurface);
  rock.name = 'rock';
  const glass = surfaceMaterial(glassSurface, { emissive: true, Ctor: THREE.MeshPhysicalNodeMaterial });
  glass.clearcoatNode = float(1); glass.clearcoatRoughnessNode = float(0.03); glass.specularIntensityNode = float(1);
  glass.name = 'rock-glass';

  // ---------------------------------------------------------------- soil skirt
  // per vertex: position.xz = unit direction round the ring, position.y = radial step 0..1 (inner to outer edge)
  // per instance, written by rocks.js buildContacts, read here:
  //   sA.xyz: P, world m: x, ground height at the centre, z.   sA.w: pscale, m: the stone's footprint radius at the ground.
  //   sB.x, sB.y: slope of the ground, dy/dx and dy/dz.   sB.z: seed, 0..1 (edge raggedness).
  //   sB.w: wetness 0..0.99 plus 2 when the stone lies on gravel or talus (grit ring instead of soil and grass)
  const sA = attribute('iPos', 'vec4'), sB = attribute('slope', 'vec4');
  const skirt = new THREE.MeshStandardNodeMaterial();
  skirt.name = 'rock-skirt';
  {
    const t = positionGeometry.y, dir = positionGeometry.xz;
    const r = mix(0.55, 1.75, t).mul(sA.w).mul(U.skirt.mul(0.6).add(0.55));
    const off = dir.mul(r);
    const mound = t.oneMinus().mul(t.oneMinus()).mul(sA.w).mul(0.07);
    skirt.positionNode = vec3(sA.x.add(off.x), sA.y.add(sB.x.mul(off.x)).add(sB.y.mul(off.y)).add(mound).add(0.012), sA.z.add(off.y));
    const vT = varying(t, 'vSkT'), vDir = varying(dir, 'vSkD'), vS = varying(sB, 'vSkB'), vR = varying(sA.w, 'vSkR');
    const en = N(vec3(vDir.x.mul(2.6), vDir.y.mul(2.6), vS.z.mul(53)), 51);
    const fine = N(positionWorld.mul(9), 52);
    const edgeT = vT.add(en.sub(0.5).mul(0.55)).add(fine.sub(0.5).mul(0.15));
    skirt.opacityNode = fall(0.95, 0.55, edgeT).mul(step(0.02, U.skirt));
    const g = smoothstep(0.2, 0.75, edgeT.add(fine.sub(0.5).mul(0.4)));
    const gravel = step(1.5, vS.w), moistS = vS.w.sub(gravel.mul(2));
    const green = mix(C.grass, C.moss, saturate(moistS.add(U.moisture).sub(0.3)));
    const soilS = mix(C.soil, green, 0.35).mul(0.85);
    const grit = mix(C.dust, C.mid, fine.mul(0.6)).mul(0.82);
    const outer = mix(green.mul(0.9), grit, gravel), inner = mix(soilS, grit.mul(0.8), gravel);
    skirt.colorNode = mix(inner, outer, g).mul(mix(mix(0.6, 0.8, gravel), 1, smoothstep(0.0, 0.4, vT)));
    skirt.roughnessNode = float(0.97);
    skirt.normalNode = toView(normalize(vec3(sB.x.negate(), 1, sB.y.negate())));
    skirt.alphaToCoverage = true;
  }

  // ---------------------------------------------------------------- grass tufts
  // per vertex: position (two crossed unit quads, y up 0..1), uv (blade space)
  // per instance, written by rocks.js buildContacts, read here:
  //   tA.xyz: P, world m, the tuft's base on the ground.   tA.w: height of the tuft, m (0.07..0.45 x 0.6..1.4).
  //   tB.x: orient, yaw in radians.   tB.y: seed, 0..1 (blade layout and shade).   tB.z, tB.w: unused (0)
  const tA = attribute('iPos', 'vec4'), tB = attribute('angle', 'vec4');
  const tuft = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide });
  tuft.name = 'rock-tuft';
  {
    const p = positionGeometry, c = cos(tB.x), s = sin(tB.x);
    const w = tA.w.mul(1.1);
    const lx = p.x.mul(w), lz = p.z.mul(w), ly = p.y.mul(tA.w);
    tuft.positionNode = vec3(tA.x.add(lx.mul(c)).sub(lz.mul(s)), tA.y.add(ly).sub(0.01), tA.z.add(lx.mul(s)).add(lz.mul(c)));
    const vS = varying(tB.y, 'vTfS');
    const blades = wgslFn(`fn rk_tuft(uv: vec2f, seed: f32) -> f32 {
  var a = 0.0;
  for (var i = 0u; i < 9u; i++) {
    let h = rk_h(vec3i(i32(i), i32(seed * 9973.0), 7), 61u); let h2 = rk_h(vec3i(i32(i), i32(seed * 9973.0), 8), 61u);
    let top = 0.45 + 0.55 * h2; let y = uv.y / top;
    let x = 0.5 + (h - 0.5) * 0.55 + (h2 - 0.5) * 0.9 * y * y;
    let hw = 0.035 * (1.0 - y);
    a = max(a, (1.0 - smoothstep(hw * 0.4, hw, abs(uv.x - x))) * step(y, 1.0));
  }
  return a;
}`, [LIB]);
    tuft.opacityNode = blades({ uv: uv(), seed: vS });
    tuft.colorNode = mix(C.grass.mul(0.4), mix(C.grass, C.light.mul(0.3).add(C.grass.mul(0.8)), 0.25), uv().y).mul(N(vec3(vS.mul(91), 0, 0), 62).mul(0.4).add(0.8));
    tuft.roughnessNode = float(0.85);
    tuft.normalNode = toView(vec3(0, 1, 0));
    tuft.alphaToCoverage = true;
  }

  function set(k = {}) {
    for (const [key, v] of Object.entries(k)) {
      if (!(key in U) || typeof v !== 'number') continue;
      K[key] = v;
      U[key].value = key === 'mossFacing' ? v * Math.PI / 180 : v;
    }
  }
  function setColours(c = {}) { for (const r of COLOUR_ROLES) if (c[r] != null) C[r].value.set(c[r]); }
  function setSun(dir) { U.sunDir.value.copy(dir).normalize(); }

  return {
    rock, glass, skirt, tuft, uniforms: U, colours: C, knobs: K, set, setColours, setSun, noise: N,
    dispose() { for (const m of [rock, glass, skirt, tuft]) m.dispose(); },
  };
}
