// The shading kit. Not a node editor: one shared back end so every material can be understood, recreated and adjusted, ours, one seen in a picture, or a stranger's. noises noiseKit(TSL): fractal (perlin, fbm, turbulence, ridged), cells (Worley F1, F2, edges; voronoi), bands (strata), curl; every one a dual vec4(value, gradient) blends blendKit(TSL): add, subtract, multiply, screen, overlay, min, max, difference, mix; on colours and on heights (exact gradients) remaps remapKit(TSL): levels, threshold, invert, affine, value and colour ramps projection projectKit(TSL): world and object space (no new varyings in world), triplanar for 2D maps on meshes with no UVs bump bumpKit(TSL): an analytic normal from a dual, a screen-derivative fallback for any other height stacks compileStack(env, stack, o) and layeredMaterial(env, stack, o): a material as a list of named layers (data), compiled to one shader per structure attributes attributeWriter(env, store, stack, o): a noise writes an attribute; layers read attributes with '@attr.name' tiles tileKit(TSL).sample: a texture tile triplanar and hex-tiled with its exact gradient; tileFromImage; bakeStill (a stack's still layers baked once into a tileable texture with mipmaps, Substance style; compileStack(..., { cache: tile }) draws the rest live) styles styleKit(TSL): toon, hatch, watercolour, clay as a layer on one material (target 'style'), answering the scene's lights; env.shadingLayers adds layers to every kit material shadingMode(env): 'kit' unless env.shading or the page's ?shading= says 'classic' (the adopters keep their old look selectable, to compare)
export { noiseKit } from './noise.js';
export { blendKit, BLENDS } from './blend.js';
export { remapKit } from './remap.js';
export { projectKit } from './project.js';
export { bumpKit } from './bump.js';
export { compileStack, layeredMaterial, stackKey, withCache, stillOf } from './stack.js';
export { tileKit, tileFromImage, tileFromPixels, bakeStill } from './tile.js';
export { attributeWriter } from './attr.js';
export { styleKit, STYLES } from './style.js';
export { STACKS } from './stacks.js';
export { material, setPins, pinsFor, used, improved, roles, roleSurface, roleMaterial, stackByRole, swatch, resolveRole, roleOfId, ROLE_FALLBACK } from './library.js';

/** which look an adopter draws: 'kit' (the layer stacks) or 'classic' (its look before the kit). part: the adopter ('bark', 'rock', 'ground'), so one can be kept
 *  classic alone: env.shadingOff = 'bark,ground' or the page's ?classic=bark,ground; env.shading or ?shading=classic sets them all */
export function shadingMode(env, part = null) {
  let m = env?.shading ?? null, off = env?.shadingOff ?? null;
  try { if (globalThis.location) { const q = new URLSearchParams(globalThis.location.search); m ??= q.get('shading'); off ??= q.get('classic'); } } catch { /* no page */ }
  if (m !== 'classic') m = 'kit';
  return m === 'kit' && part && off && off.split(',').includes(part) ? 'classic' : m;
}
