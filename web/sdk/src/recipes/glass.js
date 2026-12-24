// Real glass for the recipes: screen-space refraction of what is already drawn behind a glass surface, chromatic dispersion, thickness tint, fresnel and thin-film hue,
// per tier (phone keeps the v1 alpha-blended glass).
//
// v1 glass was blended: opacity from thickness and fresnel, a tint and a thin-film hue, drawn over the frame. Nothing behind it bent.
// Here a glass material FIRST COPIES the frame drawn so far (one framebuffer copy per glass layer per frame: `renderOrder` is the layer, inner objects have the lower order, so the
// tube refracts the cells inside it and the cells refract the ground), then looks the copy up at a point displaced along the surface normal (more for a thicker or more tilted
// surface, a little more for blue than for red), tints it with the glass colour, and composites the glass surface (rim, glow, iridescence) over it. The result is drawn nearly opaque
// (alpha 0.93) so the stack of layers stays correct without sorting inside a layer; the 7 % that remains lets what an earlier object of the same layer drew show through.
//
//   const glass = createGlass(THREE, TSL, renderer, { mode: 'refract' | 'blend' })      mode 'blend' makes everything below a no-op (phone tier)
//   env.glass = glass                                                                   createPool/makeSweep and the membrane recipes pick it up
//   glass.upgrade(material, mesh, { strength, dispersion, absorb, tint, thickness, refract, coverage })               turns an existing transparent node material (its colorNode / emissiveNode / opacityNode = the v1 look) into refracted glass
//   glass.stats                                                                         { copies } framebuffer copies in the last frame
export function createGlass(THREE, TSL, renderer, opts = {}) {
  const mode = opts.mode ?? 'refract', layers = new Map(), size = new THREE.Vector2(), stats = { copies: 0 }; let statFrame = -1;
  const { float, vec2, vec3, vec4, texture, screenUV, mix, pow, normalize, max, clamp, abs, dot, positionView, normalViewGeometry: normalView, uniform, exp } = TSL;
  const frameKey = () => renderer.info?.render?.frame ?? renderer.info?.frame ?? renderer._nodes?.nodeFrame?.frameId ?? 0;
  const U = { strength: uniform(opts.strength ?? 0.05), dispersion: uniform(opts.dispersion ?? 0.05), exposure: uniform(renderer.toneMappingExposure ?? 1) };
  function layer(order) {
    let L = layers.get(order); if (L) return L;
    const tex = new THREE.FramebufferTexture(); tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter; L = { order, tex, frame: -1, node: texture(tex) }; layers.set(order, L); return L;
  }
  /** copy the frame drawn so far into this layer's texture, once per frame (called from a glass mesh's onBeforeRender) */
  function grab(order) {
    const L = layer(order), f = frameKey(); if (L.frame === f) return; L.frame = f; if (statFrame !== f) { statFrame = f; stats.copies = 0; } stats.copies++;
    renderer.getDrawingBufferSize(size); const img = L.tex.image; if (img.width !== size.width || img.height !== size.height) { img.width = size.width; img.height = size.height; L.tex.needsUpdate = true; }
    renderer.copyFramebufferToTexture(L.tex);
  }
  /** the refracted backdrop (linear colour) behind the fragment, for glass in layer `order` with surface normal nV (view space) and a thickness in 0..1+ */
  function backdrop(order, nV, thick, disp) {
    const L = layer(order), k = U.strength.mul(thick).div(max(positionView.z.negate(), 0.35)), off = vec2(nV.x, nV.y.negate()).mul(k), uv = screenUV;
    const s = (m) => texture(L.tex, clamp(uv.add(off.mul(m)), 0.002, 0.998)).rgb;
    const bd = vec3(s(1).r, s(float(1).add(disp)).g, s(float(1).add(disp.mul(2))).b);
    return pow(max(bd, 0), vec3(2.2));                                                // the copy holds the display-referred (tone mapped, sRGB) frame
  }
  function upgrade(mat, mesh, o = {}) {
    if (mode !== 'refract' || !mat || !mesh) return false;
    const order = mesh.renderOrder ?? 0, nV = normalize(mat.normalNode ?? normalView), ndv = abs(dot(nV, normalize(positionView.negate()))), thick = float(o.thickness ?? 1).mul(float(o.refract ?? 1)).mul(float(1).add(float(1).sub(ndv).mul(1.6)));   // thickness, refract (the index of refraction's share), absorb and coverage may each be a uniform node: a knob then moves them with no recompile
    const disp = U.dispersion.mul(o.dispersion ?? 1), tint = o.tint ? TSL.nodeObject(o.tint) : vec3(1, 1, 1), absorb = float(o.absorb ?? 0.6);
    const a = clamp(TSL.nodeObject(mat.opacityNode ?? float(0.5)), 0, 1), surfaceLinear = TSL.nodeObject(mat.colorNode ?? vec3(0.5)).mul(0.35).add(TSL.nodeObject(mat.emissiveNode ?? vec3(0)));
    const bd = backdrop(order, nV, thick, disp).mul(mix(vec3(1, 1, 1), tint, absorb.mul(float(1).sub(ndv).mul(0.6).add(0.4)))), shown = TSL.toneMapping ? TSL.toneMapping(renderer.toneMapping, U.exposure, vec4(surfaceLinear, 1)).rgb : surfaceLinear;
    mat.toneMapped = false; mat.colorNode = vec3(0, 0, 0); mat.roughness = 1; mat.metalness = 0;
    mat.emissiveNode = mix(bd, shown, clamp(a.mul(float(o.coverage ?? 0.6)), 0, 1)); mat.opacityNode = float(0.93); mat.transparent = true; mat.depthWrite = false; mat.needsUpdate = true;
    const prev = mesh.onBeforeRender; mesh.onBeforeRender = function (...args) { grab(order); return prev?.apply(this, args); };
    return true;
  }
  return { mode, U, stats, upgrade, grab, layer, backdrop, refract: mode === 'refract' };
}
