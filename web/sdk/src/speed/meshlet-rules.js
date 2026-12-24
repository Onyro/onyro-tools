// meshlet-rules.js: THE ONE LIST OF WHAT CAN DRAW ON MESHLETS. Pure, no imports: the hybrid drawing path (meshlet-hybrid.js), the LOD service's solid route (recipes/lod-solid.js), whole woods' still copy (recipes/botany/whole-woods.js), the Library scan and stamp and node tests all import this file; none keeps a list of its own. Four copies had drifted: the hybrid's refusal list, whole-woods' NO_STILL (the same, less maskShadowNode, and no look at flat shading, depth state, clipping or texture channels), lod-solid's UNSUPPORTED (the same plus positionNode and maskNode) and the scan's own. What stays different is named here, with its reason, not copied.

/** node hooks r187's meshlet pipeline cannot draw (MeshletDrawingPipeline isSupportedMaterial, read before the pipeline exists: nothing is queued that it would refuse) */
export const REFUSED_NODES = ['vertexNode', 'geometryNode', 'depthNode', 'fragmentNode', 'outputNode', 'contextNode', 'backdropNode', 'backdropAlphaNode', 'alphaTestNode', 'castShadowNode', 'maskShadowNode'];
/** the solid route draws a kind placed ONCE with CPU matrices: it must be static, so vertex motion (positionNode) and a cut-out (maskNode) keep a kind on the service as well */
export const STATIC_ONLY_NODES = ['positionNode', 'maskNode'];
/** a still copy (whole woods) drops these hooks and keeps the kind: vertex motion, the cut-out and its shadow twin */
export const STILL_DROPPABLE_NODES = ['positionNode', 'maskNode', 'maskShadowNode'];

/* why this material cannot draw on meshlets: the first failing property as a short phrase, '' when none. opts.ignore: node hooks not counted (a still copy removes them) */
export function meshletMaterialWhy(m, opts = null) {
  if (!m) return 'no material';
  const cv = opts?.convert === true;   /* the properties meshlet-convert.js turns into something the pipeline draws are not refusals (CONVERTIBLE) */
  if (m.transparent) return 'transparent'; if (m.transmission > 0) return 'transmission'; if (m.alphaHash) return 'alphaHash'; if (m.alphaToCoverage && !cv) return 'alphaToCoverage';
  if (m.side !== 0 && !cv) return m.side === 2 ? 'double sided' : 'back side'; if (m.vertexColors && !cv) return 'vertexColors'; if (m.flatShading) return 'flatShading'; if (m.wireframe) return 'wireframe'; if (m.displacementMap) return 'displacementMap';
  if (m.clippingPlanes?.length) return 'clippingPlanes'; if (m.depthTest === false) return 'depthTest off'; if (m.depthWrite === false) return 'depthWrite off'; if (m.colorWrite === false) return 'colorWrite off'; if (m.polygonOffset) return 'polygonOffset';
  for (const k in m) { const v = m[k]; if (v && typeof v === 'object' && v.isTexture === true && v.channel !== 0) return 'texture channel ' + v.channel; }
  if (m.isNodeMaterial) { const ig = opts?.ignore; for (const k of REFUSED_NODES) if (m[k] != null && !(ig && ig.includes(k)) && !(cv && CONVERTED_NODES.includes(k))) return k; }
  return '';
}
/*
 * THE CONVERSIONS, one list. What the pipeline refuses but sdk/src/speed/meshlet-convert.js turns into something it draws (the twin):
 * vertexColors -> the colour read as an attribute in colorNode; DoubleSide (and BackSide) -> the back faces as real triangles with flipped normals (counted in the triangle budget); alphaToCoverage -> off, the alphaTest stays
 * (r187 draws alpha-tested meshes: its depth pass copies the alpha); outputNode (the grove's crossfade dither) -> dropped, the clusters' own levels replace it. positionNode (wind) stays on the hybrid path (the
 * solid route stays static). What no conversion helps is the honest off list: transparent, transmission, alphaHash, depth state off, clipping, wireframe, flat shading, displacement, polygon offset.
 */
export const CONVERTED_NODES = ['outputNode', 'maskShadowNode'];
export const CONVERTIBLE = ['double sided', 'back side', 'vertexColors', 'alphaToCoverage', 'outputNode', 'alphaTest', 'positionNode'];
/** can this material draw on meshlets after its twin is made ('' when yes, else the reason nothing can help) */
export const meshletConvertWhy = (m, opts = null) => meshletMaterialWhy(m, { ...opts, convert: true });
/** does the material need a twin (some convertible property is set) */
export const meshletNeedsTwin = (m) => !!m && (m.side !== 0 || m.vertexColors === true || m.alphaToCoverage === true || (m.isNodeMaterial === true && (m.outputNode != null || m.maskShadowNode != null)));
/** can this material draw on meshlets: opaque, one sided, no vertex colours, default depth state, texture channel 0. opts.ignore: node hooks not counted (a still copy removes them) */
export function meshletMaterialOk(m, opts = null) { return meshletMaterialWhy(m, opts) === ''; }
/*
 * A DECLARED CUT-OUT. A material that says userData.meshletCut === true carries a maskNode that reads only what every pass of the pipeline has: its own vertex attributes, positionView, their screen derivatives (taken outside any branch or loop) and constant uniforms; never a texture or the object's own uniforms (the oak's shoots, botany/leaf-spray.js; the needles cut out of a
 * spruce's strips, botany/needle-skin.js), so the pipeline runs it on every cluster. It must arrive WITH its cut: a copy that lost it would draw a whole wood as wide solid strips, so it is refused by name, aloud, once a name.
 * Nothing that does not declare it is touched
 */
export const CUT_LOST = 'its cut-out was dropped (userData.meshletCut)';
const told = new Set();
export const lostCut = (m) => { const bad = m?.userData?.meshletCut === true && m.maskNode == null; if (bad && !told.has(m.name)) { told.add(m.name); console.error(`meshlets: ${m.name || 'a material'} is refused: ${CUT_LOST}; it would draw as solid strips`); } return bad; };
/** the first node hook that keeps a material off the solid route ('' when none): the pipeline's list plus the static-only hooks */
export function solidRefusedNode(m) {
  /*
 * a material that DECLARES userData.meshletWind = reach (metres) carries a positionNode that is a pure vertex sway: it reads only the vertex's own
 * attributes, the shared wind uniforms and the instance index, never a GPU row or a storage buffer, and moves a vertex at most `reach` m. A whole-object vouched kind (userData.meshlet = true: the carpets' baked patches) may
 * carry it, because the pipeline runs the vertex stage of the cloned material on every cluster. Any other positionNode stays refused.
 * NO PRODUCER PADS THE CLUSTERS' BOUNDS BY THE REACH. r187 bounds a deformed cluster itself (createDeformation: the position node
 * sampled at 7 points of the sphere, a fitted matrix plus a margin, recomputed every frame), and only when the node reads positionGeometry, normal, instanceIndex and uniforms: any other attribute (the old
 * patch wind's cw) gives a margin of 1e20, drawn but never culled. Its radius takes the fitted matrix's longest column, short of a shear's true stretch (up to 24 cm on a 1.26 m cluster at a 0.45 lean):
 * carpet-meshlets.js leanNode pads its curvature by LEAN_PAD for that, behind ?carpetpatchcull=1.
 */
  const wind = m?.isNodeMaterial && m.userData?.meshletWind > 0 && m.userData.meshletWind <= 1, cut = m?.isNodeMaterial === true && m.userData?.meshletCut === true; if (lostCut(m)) return CUT_LOST;
  if (m?.isNodeMaterial) for (const k of REFUSED_NODES.concat(STATIC_ONLY_NODES)) if (m[k] != null && !(wind && k === 'positionNode') && !(cut && k === 'maskNode')) return k;
  return '';
}
