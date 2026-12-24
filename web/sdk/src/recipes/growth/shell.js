// Shell growths: moss, lichen, fur, snow, coral crust, algae. ONE shader family over the skin of ANY scene (growth/skin.js): the skin is drawn N times, each layer pushed out along the
// smooth normal by thickness x weight, and the fragment keeps a layer only where a lumpy volume (rosettes, strands, streaks below a ledge) reaches that high. The weight (where it grows,
// how thick) is the cue spec of kit.js: the same numbers the CPU samplers use. Wind, droop and the ball / walking colliders move the upper layers; a grow uniform brings it in object by object.
//   moss / lichen / algae / crust: lumpy volume (or rosettes), fine strand break-up, a share left bare     fur: strands over an undercoat     snow: one smooth displaced layer with the weather snow look
import { WHERE_SCHEMA, whereSpec, whereUniforms, setWhere, weightNode, dripNode, tslKit, GROWTH_TIERS, validateParams } from './kit.js';
import { MOTION } from '../core.js';

export const shellSchema = {
  layers:    { type: 'integer', default: 8, min: 1, max: 16, desc: 'shell layers (the stack that gives it depth; fewer on a phone)', group: 'shape', vary: 0 },
  thickness: { type: 'number', default: 0.16, min: 0.005, max: 1.6, unit: 'm', desc: 'height of the growth where the weight is 1', group: 'shape', vary: 0.5 },
  variation: { type: 'number', default: 0.55, min: 0, max: 1, desc: 'how much the thickness varies from place to place', group: 'shape' },
  scale:     { type: 'number', default: 4, min: 0.4, max: 40, unit: '/m', desc: 'size of the lumps (per metre)', group: 'shape' },
  lumpiness: { type: 'number', default: 0.8, min: 0, max: 1, desc: '0 = an even coat, 1 = separate mounds', group: 'shape' },
  bare:      { type: 'number', default: 0.3, min: 0, max: 0.9, desc: 'share of the surface left bare (the original material shows through)', group: 'shape' },
  rosette:   { type: 'number', default: 0, min: 0, max: 1, desc: 'small round rosettes (lichen) instead of mounds', group: 'shape' },
  terrace:   { type: 'number', default: 0, min: 0, max: 1, desc: 'ridges around the object, one per terrace height (a growing stack)', group: 'shape' },
  terraceH:  { type: 'number', default: 0.55, min: 0.1, max: 3, unit: 'm', desc: 'height of one terrace', group: 'shape' },
  bulge:     { type: 'number', default: 0, min: 0, max: 2, desc: 'how much the growth swells toward the middle of the object height', group: 'shape' },
  streak:    { type: 'number', default: 14, min: 2, max: 60, unit: '/m', desc: 'how fine the streaks that run down from ledges are', group: 'shape' },
  density:   { type: 'number', default: 90, min: 8, max: 700, unit: '/m', desc: 'strand cells per metre (fine break-up of the coat)', group: 'detail' },
  strand:    { type: 'number', default: 0.45, min: 0, max: 1, desc: 'how much the coat breaks into single strands (fur = 1)', group: 'detail' },
  strandR:   { type: 'number', default: 0.5, min: 0.1, max: 1, desc: 'strand thickness relative to its cell', group: 'detail' },
  undercoat: { type: 'number', default: 0.3, min: 0, max: 0.8, desc: 'the lower share of the coat that is solid (strands start above it)', group: 'detail' },
  taper:     { type: 'number', default: 0.55, min: 0, max: 1, desc: 'strands thin toward the tip', group: 'detail' },
  droop:     { type: 'number', default: 0.12, min: 0, max: 1, desc: 'the top layers sag under gravity', group: 'motion' },
  windGain:  { type: 'number', default: 0.5, min: 0, max: 3, desc: 'how much of the shared wind reaches the coat', group: 'motion' },
  colorBase: { type: 'color', default: '#101a08', desc: 'colour at the base of the coat (rosettes: the darkest tone)', group: 'colour' },
  colorMid:  { type: 'color', default: '#3d5a1a', desc: 'colour in the middle', group: 'colour' },
  colorTip:  { type: 'color', default: '#9fbb4a', desc: 'colour at the tips (rosettes: the lightest tone)', group: 'colour' },
  tint:      { type: 'number', default: 0.35, min: 0, max: 1, desc: 'patchy colour variation', group: 'colour' },
  objectVariety: { type: 'number', default: 0.2, min: 0, max: 1, desc: 'each object gets its own hue (0 = all alike)', group: 'colour' },
  glow:      { type: 'number', default: 0, min: 0, max: 4, desc: 'emissive glow at the tips', group: 'colour' },
  rim:       { type: 'number', default: 0.35, min: 0, max: 2, desc: 'soft rim light (translucency of thin growth)', group: 'colour' },
  roughness: { type: 'number', default: 0.92, min: 0.1, max: 1, desc: 'surface roughness', group: 'colour' },
  ...WHERE_SCHEMA,
};

/** parameter patches; apply with { ...defaults, ...PRESETS.moss } (the SDK presets and the Recipe lab read the same objects) */
export const shellPresets = {
  moss:      { layers: 8, thickness: 0.2, scale: 4, density: 90, strand: 0.45, bare: 0.32, colorBase: '#1c2c0e', colorMid: '#4d7a20', colorTip: '#b4d65a', atUp: 0.55, atCrevice: 1, atWall: 0.04, atGround: 0.85, atEdge: 0, atDrip: 0.9, atBase: 0 },
  mossDeep:  { layers: 10, thickness: 0.34, scale: 2.6, density: 70, strand: 0.35, bare: 0.2, colorBase: '#0c1606', colorMid: '#2c4a14', colorTip: '#7da83a', atUp: 0.9, atCrevice: 1, atWall: 0.12, atGround: 1, atDrip: 1, atBase: 0.05 },
  lichen:    { layers: 4, thickness: 0.035, scale: 13, density: 140, strand: 0.15, lumpiness: 1, rosette: 1, bare: 0.12, colorBase: '#6b6a44', colorMid: '#b8b982', colorTip: '#ecebd0', atBase: 0.2, atUp: 0, atCrevice: 0.1, atWall: 0.3, atGround: 0, atSky: 0.1, tint: 0.25, rim: 0.1, roughness: 0.95, objectVariety: 0 },
  algae:     { layers: 6, thickness: 0.09, scale: 5, density: 150, strand: 0.7, bare: 0.25, colorBase: '#0a2a22', colorMid: '#1f7a4f', colorTip: '#8ee0a0', atUp: 0.6, atCrevice: 0.8, atWall: 0.35, atGround: 0.9, atBase: 0.1, atDrip: 0.5, droop: 0.4, windGain: 1.2 },
  fur:       { objectVariety: 1, layers: 14, thickness: 0.2, scale: 1.2, lumpiness: 0.15, density: 170, strand: 1, strandR: 0.62, undercoat: 0.4, taper: 0.8, bare: 0, colorBase: '#7a5a48', colorMid: '#d8a878', colorTip: '#fff0dc', atBase: 1, atUp: 0, atCrevice: 0, atWall: 0, atGround: 0, variation: 0.25, droop: 0.35, windGain: 1.2, rim: 0.6, tint: 0.4 },
  furShort:  { objectVariety: 1, layers: 10, thickness: 0.07, scale: 2, lumpiness: 0.1, density: 260, strand: 1, strandR: 0.62, undercoat: 0.45, taper: 0.7, bare: 0, colorBase: '#5a4a6a', colorMid: '#a888c0', colorTip: '#f4e0ff', atBase: 1, atUp: 0, atCrevice: 0, atWall: 0, atGround: 0, variation: 0.2, droop: 0.2, windGain: 0.8, rim: 0.7 },
  crust:     { layers: 10, thickness: 0.34, scale: 3.2, lumpiness: 0.9, density: 60, strand: 0.08, taper: 0.2, bare: 0.08, colorBase: '#6a3a40', colorMid: '#e0a090', colorTip: '#fff0d8', atBase: 0.55, atUp: 0.4, atCrevice: 0.5, atWall: 0.4, atGround: 0.3, atEdge: 0.5, variation: 0.5, droop: 0, windGain: 0, rim: 0.2, roughness: 0.78 },
  snow:      { layers: 1, thickness: 0.42, scale: 1.7, lumpiness: 0.5, variation: 0.7, strand: 0, bare: 0.08, droop: 0, windGain: 0, colorBase: '#b9c8e6', colorMid: '#e8f0ff', colorTip: '#ffffff', atBase: 0, atUp: 1, atCrevice: 0.35, atWall: 0, atGround: 0.25, atSky: 0, atEdge: 0.3, gateSky: 0.85, atDrip: 0, rim: 0.2, roughness: 0.82, tint: 0.15 },
  frost:     { layers: 1, thickness: 0.025, scale: 7, lumpiness: 0.4, variation: 0.6, strand: 0, bare: 0.5, droop: 0, windGain: 0, colorBase: '#9fc0e8', colorMid: '#d7ebff', colorTip: '#ffffff', atBase: 0, atUp: 0.25, atCrevice: 0.5, atWall: 0.12, atGround: 0, atSky: 0.1, atEdge: 1, rim: 0.6, glow: 0.2, roughness: 0.4 },
};

/**
 * One shell growth on a skin. kind: 'moss' | 'fur' | 'snow' (anything else is the moss shader). Returns a handle { group, mesh, material, setParams, grow, update, dispose, stats }.
 * env: { THREE, TSL, wind, colliders?, snowSurface? (weather createSurface(...): its snowCover gives the sparkle and bumps) }
 * One graph per kind (moss, fur and crust share it); everything else is a uniform. Values used more than once are .toVar() so the WGSL stays small.
 */
export function createShell(env, skin, params, o = {}) {
  const { THREE, TSL, wind, colliders } = env, kind = o.kind ?? 'moss', tier = GROWTH_TIERS[o.tier ?? 'desktop'], snow = kind === 'snow';
  const { Fn, uniform, attribute, instanceIndex, float, vec2, vec3, mix, sin, clamp, max, abs, length, normalize, dot, floor, fract, step, cameraPosition, positionGeometry, normalGeometry, positionWorld, varyingProperty, transformNormalToView, positionView, normalViewGeometry: normalView, faceDirection } = TSL;
  const K = tslKit(TSL), { ss, h33, n01 } = K, P = validateParams(shellSchema, params), pick = (c, a, b) => mix(TSL.nodeObject(b), TSL.nodeObject(a), float(c));
  const col = (hex) => new THREE.Color(hex);
  const u = { layers: uniform(1), thick: uniform(P.thickness), vary: uniform(P.variation), scale: uniform(P.scale), lump: uniform(P.lumpiness), bare: uniform(P.bare), ros: uniform(P.rosette), streakF: uniform(P.streak), terr: uniform(P.terrace), terrH: uniform(P.terraceH), bulge: uniform(P.bulge), dens: uniform(P.density), strandy: uniform(P.strand), rad: uniform(P.strandR), under: uniform(P.undercoat), taper: uniform(P.taper), droop: uniform(P.droop), windK: uniform(P.windGain * MOTION.wind),
    cA: uniform(col(P.colorBase)), cB: uniform(col(P.colorMid)), cC: uniform(col(P.colorTip)), tint: uniform(P.tint), variety: uniform(P.objectVariety), glow: uniform(P.glow), rim: uniform(P.rim), grow: uniform(0), far: uniform(o.far ?? tier.far) };
  const W = whereUniforms(TSL, whereSpec(P));
  const vBase = varyingProperty('vec3', 'gsBase'), vH = varyingProperty('float', 'gsH'), vW = varyingProperty('float', 'gsW'), vD = varyingProperty('float', 'gsD'), vN = varyingProperty('vec3', 'gsN'), vC = varyingProperty('float', 'gsC'), vG = varyingProperty('float', 'gsG');

  const mat = new THREE.MeshStandardNodeMaterial({ roughness: P.roughness, metalness: 0, side: THREE.FrontSide });
  mat.positionNode = Fn(() => {
    const pg = positionGeometry, ng = normalize(normalGeometry).toVar(), cue = attribute('gcue', 'vec4').toVar(), cue2 = attribute('gcue2', 'vec4'), gid = attribute('gid', 'float'), sel = attribute('gsel', 'float'), obj = attribute('gobj', 'vec2'), li = instanceIndex.toFloat();
    const dist = length(cameraPosition.sub(pg)).toVar(), lvis = max(float(1), u.layers.mul(float(1).sub(ss(u.far.mul(0.3), u.far, dist).mul(0.75)))).toVar(), live = li.lessThan(lvis).and(dist.lessThan(u.far));
    const h = snow ? float(1) : li.add(1).div(lvis), w = weightNode(TSL, W, cue, ng.y).mul(sel).toVar(), dr = dripNode(TSL, W, cue2, ng.y).mul(sel).toVar();
    const gg = clamp(u.grow.mul(1.7).sub(gid.mul(0.7)), 0, 1), ge = float(1).sub(float(1).sub(gg).pow(3)).toVar();
    const nz = n01(pg.mul(u.scale.mul(0.45))), T = u.thick.mul(clamp(w.add(dr.mul(0.8)), 0, 1).pow(snow ? 0.75 : 1)).mul(mix(float(1), nz.mul(1.4).add(0.2), u.vary)).mul(float(1).add(u.terr.mul(sin(pg.y.div(u.terrH).mul(6.2832)).mul(0.5).add(0.15)))).mul(float(1).add(u.bulge.mul(sin(obj.x.mul(3.1416))))).mul(ge).toVar();
    const p = pg.add(ng.mul(T.mul(h))).toVar();
    if (!snow) {
      const hh = h.mul(h).toVar(), wq = wind.at(pg).mul(u.windK).mul(0.0035);
      p.addAssign(vec3(0, -1, 0).mul(u.droop.mul(hh).mul(T)).add(vec3(wq.x, 0, wq.z).mul(hh).mul(T.mul(6).min(1.5))));
      if (colliders) p.assign(mix(p, colliders.apply(p, 0.03), ss(0.05, 0.4, h)));
    }
    vBase.assign(pg); vH.assign(h); vW.assign(w); vD.assign(dr); vN.assign(ng); vC.assign(cue.x); vG.assign(gid);
    return pick(live.and(ge.greaterThan(0.01)), p, vec3(0, -1e4, 0));
  })();

  // ---- fragment: the coat is where the lumpy volume (or the rosettes, or the streaks below a ledge) reaches this layer's height, and not in the share left bare
  const nodeN = varyingProperty('vec3', 'gsN'), nB = varyingProperty('vec3', 'gsBase'), nH = varyingProperty('float', 'gsH'), nW = varyingProperty('float', 'gsW'), nD = varyingProperty('float', 'gsD'), nC = varyingProperty('float', 'gsC'), nG = varyingProperty('float', 'gsG');
  const nn = normalize(nodeN).toVar(), q = nB.mul(u.scale).toVar();
  const lump = n01(q).mul(0.6).add(n01(q.mul(2.7).add(vec3(5.2, 1.3, 8.1))).mul(0.4)).toVar();
  // rosettes: one disc per 3D cell (flattened onto the surface), two cell sizes, each its own tone
  const rosOf = (qq) => { const id = floor(qq).toVar(), r = h33(id).toVar(), dv = fract(qq).sub(0.5).sub(r.sub(0.5).mul(0.5)).toVar(), dt = dv.sub(nn.mul(dot(dv, nn))), R = r.x.mul(0.16).add(0.22), dd = length(dt).div(R).toVar(), inside = float(dd.lessThan(1)).mul(float(r.z.lessThan(0.42))); return vec3(inside.mul(float(0.45).add(float(1).sub(dd).max(0).sqrt().mul(0.55))), r.y, float(1).sub(dd)); };
  const ra = rosOf(q.mul(1.3)).toVar(), rb = rosOf(q.mul(2.9).add(vec3(3.1, 7.7, 1.3))).toVar(), rosH = max(ra.x, rb.x.mul(0.8)).toVar(), rosPick = mix(rb, ra, float(ra.x.greaterThanEqual(rb.x.mul(0.8)))).toVar();
  const lumpy = mix(mix(float(0.7), lump, u.lump), rosH, u.ros).toVar();
  const cell = nB.mul(u.dens).toVar(), sr = h33(floor(cell)).toVar(), sd = fract(cell).sub(0.5).sub(sr.sub(0.5).mul(0.55)).toVar(), sdt = sd.sub(nn.mul(dot(sd, nn))), rr = length(sdt).mul(2);
  const strand = float(rr.lessThan(u.rad.mul(float(1).sub(nH.mul(u.taper)).add(0.12)))).mul(float(nH.lessThan(sr.z.mul(0.6).add(0.4)))), under = float(nH.lessThan(u.under));
  const hproj = dot(nB.xz, vec2(nn.z.negate(), nn.x)), streak = ss(0.35, 0.7, n01(vec3(hproj.mul(u.streakF), nB.y.mul(0.35), 0.37))).toVar();
  const cover = nW.add(nD.mul(streak)).toVar(), loc = clamp(cover.mul(lumpy.mul(0.85).add(0.15)).sub(u.bare).div(float(1).sub(u.bare)), 0, 1).toVar();
  const vis = float(nH.lessThan(loc.add(0.001))).mul(float(loc.greaterThan(0.002))).mul(mix(float(1), max(strand, under), u.strandy)).toVar();
  const edgeSoft = snow ? clamp(loc.sub(0.04).div(0.1), 0, 1) : vis;
  mat.opacityNode = edgeSoft; mat.alphaTest = 0.5; mat.alphaToCoverage = true;
  const tone = mix(nH, clamp(rosPick.y.mul(0.65).add(rosPick.z.mul(0.5)), 0, 1), u.ros).toVar(), patch = n01(q.mul(0.37).add(vec3(2.2, 8.8, 1.1))).toVar();
  const ramp = mix(mix(u.cA, u.cB, ss(0, 0.5, tone)), u.cC, ss(0.5, 1, tone)).toVar();
  const perm = nG.mul(3).floor().toVar(), hueR = mix(mix(ramp, ramp.gbr, float(perm.equal(1))), ramp.brg, float(perm.equal(2))), ramp2 = mix(ramp, hueR, u.variety).mul(mix(float(1), nG.mul(7).fract().mul(0.5).add(0.75), u.variety)).toVar();
  const color = ramp2.mul(mix(float(1), patch.mul(0.9).add(0.55), u.tint)).mul(mix(float(1), float(0.45), nC.mul(0.7))).mul(snow ? float(1) : mix(float(0.62), float(1), mix(ss(0, 0.9, nH), float(1), u.ros))).toVar();
  const vdir = normalize(positionView.negate()), ndv = abs(dot(normalize(normalView), vdir)), fres = float(1).sub(ndv).pow(3);
  const emis = u.cC.mul(u.rim).mul(fres).mul(snow ? float(0.5) : nH).add(u.cC.mul(u.glow).mul(ss(0.55, 1, nH))).toVar();
  let nrm = nn, colorF = color, emisF = emis;
  if (snow) {   // the weather snow cover look: soft bumps from noise, sparkle near the camera
    const pw = positionWorld.toVar(), e = 0.07, gx = n01(pw.mul(3.1).add(vec3(e, 0, 0))).sub(n01(pw.mul(3.1).sub(vec3(e, 0, 0)))), gz = n01(pw.mul(3.1).add(vec3(0, 0, e))).sub(n01(pw.mul(3.1).sub(vec3(0, 0, e))));
    nrm = normalize(nn.add(vec3(gx, 0, gz).mul(1.5))).toVar();
    const dc = length(cameraPosition.sub(pw)), cl = floor(pw.mul(46)), spark = step(0.9965, K.h31(cl.add(floor(normalize(cameraPosition.sub(pw)).mul(5)).mul(3.7)))).mul(ss(9, 1.5, dc)).mul(0.9);
    if (o.snowSurface) { const s = o.snowSurface.snowCover(color, nn, pw, {}); colorF = mix(color, s.albedo, 0.6).toVar(); emisF = emis.add(s.emissive); } else emisF = emis.add(vec3(spark).mul(vec3(0.9, 0.95, 1)));
    colorF = mix(colorF, colorF.mul(vec3(0.93, 0.97, 1.03)), nC).toVar();
  }
  mat.colorNode = colorF; mat.emissiveNode = emisF.add(colorF.mul(snow ? 0.0 : 0.14)); mat.normalNode = transformNormalToView(nrm).mul(faceDirection);

  // ---- the mesh: the skin's attributes, drawn once per layer
  const base = skin.geometry(), geo = new THREE.InstancedBufferGeometry();
  for (const [k, a] of Object.entries(base.attributes)) geo.setAttribute(k, a); geo.setIndex(base.index);
  if (o.objectFilter) { const sel = new Float32Array(skin.nv); for (let t = 0; t < skin.nt; t++) if (o.objectFilter(skin.objects[skin.triObj[t]])) for (let k = 0; k < 3; k++) sel[skin.idx[t * 3 + k]] = 1; geo.setAttribute('gsel', new THREE.BufferAttribute(sel, 1)); }
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true; mesh.name = 'growth-' + kind; mesh.renderOrder = 1; mesh.userData.growth = true;
  const group = new THREE.Group(); group.name = 'growth-' + kind; group.add(mesh); group.userData.growth = true;
  const state = { grow: 0, to: 0, t0: 0, dur: 2.2, P };
  function layersFor(Pn) { return Math.max(1, Math.round((kind === 'snow' ? Math.min(Pn.layers, 2) : Pn.layers) * tier.layers)); }
  function apply(Pn) {
    state.P = Pn; const L = layersFor(Pn); u.layers.value = L; geo.instanceCount = L;
    u.thick.value = Pn.thickness; u.vary.value = Pn.variation; u.scale.value = Pn.scale; u.lump.value = Pn.lumpiness; u.bare.value = Pn.bare; u.ros.value = Pn.rosette; u.streakF.value = Pn.streak; u.terr.value = Pn.terrace; u.terrH.value = Pn.terraceH; u.bulge.value = Pn.bulge; u.dens.value = Pn.density; u.strandy.value = Pn.strand; u.rad.value = Pn.strandR; u.under.value = Pn.undercoat; u.taper.value = Pn.taper; u.droop.value = Pn.droop; u.windK.value = Pn.windGain * MOTION.wind;
    u.cA.value.set(Pn.colorBase); u.cB.value.set(Pn.colorMid); u.cC.value.set(Pn.colorTip); u.tint.value = Pn.tint; u.variety.value = Pn.objectVariety; u.glow.value = Pn.glow; u.rim.value = Pn.rim; mat.roughness = Pn.roughness; setWhere(W, whereSpec(Pn));
  }
  apply(P);
  const api = {
    id: o.id ?? kind, kind, group, mesh, material: mat, uniforms: u, get params() { return state.P; },
    setParams(patch) { apply(validateParams(shellSchema, { ...state.P, ...patch })); },
    grow(on = true, dur = 2.2, t = api.time ?? 0) { state.to = on ? 1 : 0; state.t0 = t; state.dur = dur; state.from = state.grow; state.animating = true; },
    update(camera, t) { api.time = t; if (state.animating) { const x = Math.min(1, (t - state.t0) / state.dur), v = (state.from ?? 0) + (state.to - (state.from ?? 0)) * x; state.grow = v; u.grow.value = v; state.animating = x < 1; } },
    step() {},
    get tris() { return skin.nt * u.layers.value; },
    dispose() { group.removeFromParent(); mat.dispose(); },
  };
  u.grow.value = 0; if (o.grown !== false) { state.grow = 1; state.to = 1; u.grow.value = 1; }
  return api;
}
