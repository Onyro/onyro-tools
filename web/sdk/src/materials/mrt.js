// three r170 builds a material's shader once per material key and reuses it for every render context. The key has the environment, the fog, the lights and the shadow switch, but NOT the MRT (the extra outputs a post-processing pass asks for: normal, reflectivity...). A material first drawn without MRT (a probe capture, a compile pass) and then inside an MRT pass gets the one-output shader back, and WebGPU rejects the pipeline. `mrtAware` puts the current MRT into the key. Every material of the library has it; the probe applies it to the materials of the scene it captures; use it on your own materials when you mix a probe or a compile pass with a post stack. mrtAware(renderer, material) -> the same material
const DONE = new WeakSet();
export function mrtAware(renderer, mat) {
  if (!mat || DONE.has(mat) || typeof mat.customProgramCacheKey !== 'function') return mat; DONE.add(mat);
  const base = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => { const m = renderer.getMRT?.(); return base() + (m ? '|mrt' + (m.getCacheKey?.() ?? 1) : ''); };
  return mat;
}
/** every material under an object (a scene, a group) */
export function mrtAwareAll(renderer, root) { root.traverse((o) => { if (o.material) for (const m of Array.isArray(o.material) ? o.material : [o.material]) mrtAware(renderer, m); }); return root; }
