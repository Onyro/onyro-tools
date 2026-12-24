// filament-cup-material.js: THE FILAMENT CUP'S ONE MATERIAL. Opaque, front side, no vertex-colour flag, no position or output hooks: it draws on meshlets (sdk/src/speed/meshlet-rules.js). It reads only the attributes every path keeps (color: Cd with the cavity already in it, from filament-cup.js; uv: x curveu, y curvature 0..1), so the same material draws the element in the playground, as a carpet member (recipe-members.js keeps position, normal, uv, color) and on the meshlet route. colour Cd x (1 + curvature x shade): geometric curvature from the mesh in object space (ridges and the outer side of a bend lighter, folds and the inner side darker), never screen derivatives roughness the knob, a little glossier on ridges micro-bump a vector noise in object space bends the view normal; its grain is the bumpScale knob (mm) and it fades out by 0.9 m from the eye (F11: detail only where it is seen) light the skin block: thin filament tips glow when a light is behind them, lit by that light and its shadow (opaque, meshlet-safe); a soft sheen at the rims filamentCupMaterial({ THREE, TSL }, K, { L, clay }) -> { mat, attach(mesh), uniforms } o.L is no longer read; clay: a 0..1 node (the playground's Clay view)
import { livingSkin, livingUniforms, applyLiving } from '../shading/living-skin.js'; import { newLook } from '../shading/look-rounds.js';
import { translucentNodes } from '../materials/blocks/translucent.js';
import { skinNodes } from '../materials/blocks/skin.js';
import { coloursOf } from './filament-cup.js';   /* the tip light takes the same rim tip the build coloured (an old saved palette laid in, as the mesh) */

export function filamentCupMaterial(env, K, o = {}) {
  const { THREE, TSL } = env, { attribute, uniform, float, vec3, mix, smoothstep, normalize, pow, clamp, positionLocal, positionView, normalViewGeometry, normalWorldGeometry, cameraPosition, positionWorld, mx_noise_vec3 } = TSL;
  const U = { curv: uniform(K.curvatureShade ?? 0.5), bump: uniform(K.bump ?? 0.4), freq: uniform(1000 / Math.max(0.05, K.bumpScale ?? 0.35)), sheen: uniform(K.sheen ?? 0.35), rough: uniform(K.roughness ?? 0.62) };
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: K.roughness ?? 0.62, metalness: 0 }); mat.name = 'filament-cup';
  const cd = attribute('color', 'vec3'), uvA = attribute('uv', 'vec2'), along = uvA.x, curv = uvA.y.mul(2).sub(1).toVar();
  let base = cd.mul(float(1).add(curv.mul(U.curv).mul(0.45))).toVar();
  if (o.clay) base = mix(base, vec3(0.6, 0.58, 0.56), o.clay).toVar();
  mat.colorNode = base;
  mat.roughnessNode = clamp(U.rough.sub(curv.mul(0.12)), 0.05, 1);
  const fade = float(1).sub(smoothstep(0.12, 0.9, positionView.z.negate()));
  const nz = mx_noise_vec3(positionLocal.mul(U.freq)).toVar();
  mat.normalNode = normalize(normalViewGeometry.add(nz.mul(U.bump.mul(0.35).mul(fade))));
  const tipC = coloursOf(K).rimTip ?? '#f8c9b0';
  const LT = translucentNodes(env, { mode: K.throughBody ?? 0, strength: K.glow ?? 0.8, thinness: 0.78, distortion: 0.35, sharpness: 3, wrap: 0.45, ambient: 0.22, variation: 0.3, scale: 0.05, tint: 0.3, colour: tipC, seed: K.seed ?? 1 },
    { p: positionLocal, N: normalWorldGeometry, V: normalize(cameraPosition.sub(positionWorld)), edge: smoothstep(0.5, 1, along), thick: o.bakedThick ? attribute('thick', 'float') : smoothstep(0.5, 1, along).oneMinus() });
  const tipMask = pow(smoothstep(0.05, 1, along), float(1.5));
  /*
 * the tips' light through and the sheen are lit by every light (colour, shadow) and the sky instead of emission from o.L; the glow faces the eye, the colour at the rims;
 * the mesh's curvature (uv.y) feeds the skin
 */
  const LV = livingUniforms(TSL, K), LS = !newLook('filament cup') ? null : livingSkin(TSL, THREE, { kind: 'film', U: LV.U, size: uniform(Math.max(0.005, K.height ?? 0.06)), along, bend: curv, thin: tipMask });
  const SK = skinNodes(env, { skinRimPower: 3, skinCurve: 0.3, ...(o.skin ?? {}) }, { block: LT, base, p: positionLocal, N: normalWorldGeometry, V: normalize(cameraPosition.sub(positionWorld)), scale: tipMask, curvature: curv, rimColour: base, rimK: U.sheen.mul(0.5), keepColour: true, ...(LS ? { living: LS } : {}) });
  SK.install(mat); if (LS) applyLiving(TSL, mat, LS); Object.defineProperty(mat.userData, 'breakup', { enumerable: false, configurable: true, value: { U: LV.U, set: (k = {}) => LV.set(k) } }); return { mat, uniforms: { ...U, through: LT.uniforms, skin: SK.uniforms }, attach: () => {}, skin: SK };
}
