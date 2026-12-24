// The five material classes: ONE node-graph, ONE shader, ONE material instance each. metal F0 from the colour, patterns: mottle, brushed, hammered, patina, grain dielectric opaque and uncoated: plaster, stone, wood, terracotta, rubber, plastic coated a dielectric with a clear coat on top (the coat sees the smooth surface, the base sees the relief): glaze, lacquer, painted wood glass transmission with thickness, tint and refraction (blur from roughness) cloth sheen at grazing angles (velvet, linen, leather, wool) A preset is not a material: it is a block of numbers (kit.js DIAL) that the class's shader reads per OBJECT, so a hundred meshes in thirty presets cost five pipelines. Lighting is three's own (MeshPhysicalNodeMaterial): the scene's lights, shadows, fog and tone mapping apply, and the environment is the scene's, or a reflection probe's (probe.js).
import { createKit, KIND } from './kit.js';
import { mrtAware } from './mrt.js';
import { createWeathering } from './weathering.js';

/** which pattern kinds each class carries in its code (a class contains only the code it can use) */
export const KINDS_OF = {
  metal: [KIND.mottle, KIND.brushed, KIND.hammered, KIND.patina, KIND.grain],
  dielectric: [KIND.mottle, KIND.concrete, KIND.wood, KIND.marble, KIND.terrazzo, KIND.grain],
  coated: [KIND.mottle, KIND.wood, KIND.peel],
  glass: [KIND.frost, KIND.ripple],
  cloth: [KIND.weave, KIND.pile, KIND.felt, KIND.leather, KIND.boucle],
};
/** how much a pattern's height (mm of relief at scale 1) turns into slope: a screen-space bump is tiny at true scale, so the dial is a design unit, not a measurement */
export const BUMP_GAIN = 30;

/**
 * Build the material of one class.
 * env: { THREE, TSL };  opts: { wear: hooks from createWearHooks(wear) (the `wall` hook is used), probe: a ProbeEnv node (probe.js), tonemap }
 * Returns the material; its dial nodes are on material.userData.lensDials.
 */
export function buildClassMaterial(env, cls, opts = {}) {
  const { THREE, TSL } = env, K = createKit(THREE, TSL), D = K.dialNodes(opts.perInstance ? { perInstance: true, rows: opts.rows } : null);
  const { float, vec4, mix, clamp, smoothstep, length, normalize, abs, step, dFdx, dFdy, positionLocal, positionWorld, normalLocal, normalWorldGeometry: normalWorld, modelScale, cameraViewMatrix } = TSL;
  const kinds = KINDS_OF[cls] ?? [];
  const engine = K.engine(kinds, 'lm_engine_' + cls);

  const mat = new THREE.MeshPhysicalNodeMaterial();
  mat.name = 'lens-' + cls + (opts.perInstance ? '-inst' : ''); mat.userData.lensClass = cls; mat.userData.lensDials = D; if (opts.perInstance) mat.userData.lensTable = D;

  const pObj = positionLocal.mul(modelScale), P = mix(pObj, positionWorld, D.space).toVar('lmP');
  const fpPat = TSL.max(length(dFdx(P)), length(dFdy(P))).mul(D.scale).toVar('lmFp');
  const pat = engine(P, normalLocal, D.kind, D.scale, D.amount, D.axis, D.plank, D.seed, fpPat).toVar('lmPat');

  // ---- colour: base -> colour 2 by the mask, then colour 3 by the second mask
  let alb = mix(mix(D.color, D.color2, pat.x), D.color3, pat.w).toVar('lmAlb');
  let rough = clamp(mix(D.rough, D.rough2, pat.x).add(pat.z.mul(D.rvar)), 0.02, 1).toVar('lmRough');



  // ---- metalness: whole for metals; a patina crust is not metal any more
  let metal = float(0);
  if (cls === 'metal') metal = D.metal.mul(float(1).sub(pat.x.mul(float(1).sub(step(0.5, abs(D.kind.sub(KIND.patina))))).mul(0.97)));

  // ---- Weathering (weathering.js): this object's four knobs (age, oxidation, edge wear, dirt) are the twelfth dial, uniforms: no new program per knob; the block sits behind one runtime If on their sum.
  //      Its pitted height joins the pattern's relief below, so the crust is one bump, not two
  const WX = createWeathering(env), cv = WX.curvature(positionWorld, normalWorld), cvE = cv.edge.toVar('lmEdge'), cvC = cv.cavity.toVar('lmCav'), upY = clamp(normalize(normalWorld).y, 0, 1);
  const wx = WX.apply({ albedo: alb, rough, metal, edge: cvE, cavity: cvC, up: upY, noise: K.fbm2(P.mul(2.3)), fine: K.fbm2(P.mul(11.0)), height: pat.y }, { age: D.age, oxidation: D.oxidation, edgeWear: D.edgeWear, dirt: D.dirt });
  alb = wx.albedo.toVar('lmAlbW'); rough = wx.rough.toVar('lmRoughW'); metal = wx.metal;

  // ---- relief: the pattern's height, in design millimetres, to a world normal through screen-space derivatives; faded where one pixel covers a whole feature
  const fw = length(dFdx(positionWorld)).add(length(dFdy(positionWorld))), fade = float(1).sub(smoothstep(0.002, 0.012, fw.mul(D.scale))), h = pat.y.mul(D.bump).add(wx.bump.mul(D.bump.max(0.4))).mul(0.001 * BUMP_GAIN);
  let nW = K.bumpWorld(h, normalize(normalWorld), positionWorld, fade).toVar('lmN');

  // ---- Age & Wear: the city's hook shape ({ albedo, roughness, normal, position, ao, metal }) -> { albedo, roughness, normal }; the library's colour goes in, the aged colour comes out
  if (opts.wear?.wall) {
    const r = opts.wear.wall({ albedo: alb, roughness: rough, normal: nW, position: positionWorld, ao: float(1), up: clamp(nW.y, 0, 1), metal, seed: D.seed.mul(0.6180339).add(0.37).fract(), ageShift: D.wearAge, careShift: D.wearCare });
    if (r?.albedo) alb = r.albedo; if (r?.roughness) rough = r.roughness; if (r?.normal) nW = r.normal;
  }
  mat.colorNode = vec4(alb, 1);
  mat.roughnessNode = rough;
  mat.metalnessNode = metal;
  mat.normalNode = normalize(cameraViewMatrix.mul(vec4(nW, 0)).xyz);
  mat.emissiveNode = D.color.mul(D.emissive);

  if (cls === 'coated') {          // the coat is smooth: it does not see the relief of what is under it
    mat.clearcoatNode = D.clearcoat; mat.clearcoatRoughnessNode = D.ccRough;
    mat.clearcoatNormalNode = normalize(cameraViewMatrix.mul(vec4(normalWorld, 0)).xyz);
  }
  if (cls === 'cloth') { mat.sheenNode = D.sheenColor.mul(D.sheen); mat.sheenRoughnessNode = D.sheenRough; }
  if (cls === 'glass') {
    mat.transmissionNode = D.transmission; mat.thicknessNode = D.thickness; mat.iorNode = D.ior;
    mat.attenuationColorNode = D.attColor; mat.attenuationDistanceNode = D.attDist;
    mat.transparent = true; mat.depthWrite = false;      // drawn after the opaque pass: the refraction samples what is already on screen behind it
  }
  if (opts.probe) mat.envNode = opts.probe;
  if (env.renderer) mrtAware(env.renderer, mat);        // see mrt.js: a post stack with MRT and a probe capture would otherwise share one shader
  return mat;
}
