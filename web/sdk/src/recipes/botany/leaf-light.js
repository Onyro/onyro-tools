// leaf-light.js: THE ONE SOURCE OF THE LEAF'S LIGHT THROUGH for both tree engines. The translucent block (materials/blocks/translucent.js), thin mode, one uniform set per TSL: the ours engine (botany/materials.js) and the grove engine (botany/grove/trees.js) take their spec, their uniforms and the calibration from here, so B.set({ leafBlock }) (or a grove world's set) moves the knobs of every leaf of both, and the Leaf translucency slider scales the block in both. The numbers are measured: KV and KW on the crowns of the ours engine, KG on the grove crowns.
import { translucentNodes, translucentUniforms, declareLight } from '../../materials/blocks/translucent.js';
export const LEAF_SPEC = Object.freeze({ mode: 0, strength: 1, thinness: 0.7, distortion: 0.1, sharpness: 4, wrap: 0.35, ambient: 0.15, variation: 0.35, scale: 0.15 });
export const KV = 16, KW = 1.02, KG = 6.0;   /* KG: the grove's calibration (L4c: measured on the oak and the beech against the sun) */
const SHARED = new WeakMap();
/** the one uniform set of this TSL: { LBU, spec, KV, KW, KG, nodes(inputs) -> the block on the shared uniforms, set(knobs) } */
export function leafLight(env) {
  let S = SHARED.get(env.TSL); if (S) return S;
  const LBU = translucentUniforms(env, { ...LEAF_SPEC }); let setter = null;
  S = { LBU, spec: LEAF_SPEC, KV, KW, KG, nodes(inputs) { const B = translucentNodes(env, { ...LEAF_SPEC }, { uniforms: LBU, ...inputs }); setter ??= B.set; return B; }, set(k) { return setter?.(k); } };
  SHARED.set(env.TSL, S); return S;
}
/*
 * THE SUN'S WAY ACROSS THE CROWN before it comes through a leaf, for both engines. nl is the crown's outward (soft) normal. toward the sun: a leaf on
 * the sunlit hull or the silhouette (nl >= 0) is the first the sun meets; on the far side the sun crossed a chord of about 2R x -nl of foliage, so Beer-Lambert with a crown's optical depth (CROSS_DEPTH
 * over -nl) and a floor for the light passed on leaf to leaf (CROSS_FLOOR). Was none: the whole shaded side glowed as if every leaf were the first, so back-lit crowns read as bright as front-lit
 */
export const CROSS_DEPTH = 4, CROSS_FLOOR = 0.12;
export const crossCrown = (TSL, nl) => TSL.max(TSL.exp(TSL.max(nl.negate(), 0).mul(-CROSS_DEPTH)), CROSS_FLOOR);
/*
 * every leaf of both engines declares its light here (translucent.js declareLight), so the tracer and the light cache read the same slider. LEAF_THROUGH is the share of
 * the light a leaf lets through at the slider's default (a sunlit leaf transmits about as much as it reflects: albedo x 0.5); scale() is the slider over its default, read at each BVH build
 */
export const LEAF_THROUGH = 0.5;
export function declareLeaf(mat, scale = () => 1, cutout = null, mode = 0) { return declareLight(mat, { translucency: () => LEAF_THROUGH * scale(), mode, cutout }); }
