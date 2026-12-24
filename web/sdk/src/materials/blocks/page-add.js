// @part job: the page's own light on top of the traced picture: a shader's emissive and the skin's extras written to the tracer's G-buffer target 4 (pageAdd) THE PAGE'S OWN LIGHT ON TOP. The Ray/path tracer's Picture (sdk/src/trace/photo.js) is the traced light x the page's diffuse colour (the G-buffer's diffuseColor), so everything a shader adds on top of Lambert diffuse was dropped wherever the trace took the pixel: the emissive (a palette glow, a fixed-sun light-through stand-in, a Fresnel rim made as emission) and what an organic lighting model adds to the diffuse per light (materials/blocks/skin.js: the light through the body, the rim sheen, the thin film, the front lift). This block keeps that part from the page: a lighting model adds its extra to one shared shader variable as well as to the diffuse, only in the G-buffer's draw, and the G-buffer writes the emissive plus that variable to its own target (PAGE_ADD_TARGET); the composite lays it over the traced diffuse. Light the tracer models itself is never kept twice: a material that declares its light through (translucent.js declareLight: leaves, petals, grass) has its through part and its emissive left to the trace. addPageLight(TSL, builder, node) in a lighting model's direct() or indirect(): node is the extra it adds to the diffuse (kept only while the G-buffer target is drawn) pageAddOutput(THREE, TSL) the G-buffer target's value: vec4(emissive (unless traced through) + the extras, the diffuse share of the lit light) tracedThrough(material) true when the tracer carries this material's light through (its declared translucency) @part page-add: the page's emissive and view-dependent light kept over the Ray/path tracer's diffuse
import { lightOf } from './translucent.js';

export const PAGE_ADD_TARGET = 'slAdd';
const VARS = new WeakMap();
/** the one shader variable the extras gather in (a named property: every lighting model and the G-buffer read the same one; WGSL starts it at zero) */
export function pageAddVar(TSL) { let v = VARS.get(TSL); if (!v) { v = TSL.property('vec3', 'pageAdd', TSL.vec3(0)); VARS.set(TSL, v); } return v; }
export const tracedThrough = (mat) => (lightOf(mat)?.translucency ?? 0) > 0;
/*
 * the Ray/path tracer carries a skin host's light through itself while its subsurface switch is on; the skin's own through part is kept over the traced
 * picture only while it is off. One uniform per material: 1 keep, 0 the trace's; photo.js sets
 * it for the materials the trace scatters, nothing recompiles
 */
const KEEPS = new WeakMap(), KEEPV = new WeakMap();
export function throughKeep(TSL, mat) { if (!mat) return TSL.float(1); let u = KEEPS.get(mat); if (!u) { u = TSL.uniform(KEEPV.get(mat) ?? 1); KEEPS.set(mat, u); } return u; }
export function setThroughKeep(mat, v) { if (!mat) return; KEEPV.set(mat, v); const u = KEEPS.get(mat); if (u) u.value = v; }
/** is this build the G-buffer's (its MRT has the target)? the page's own draws never carry the extra statement */
export function pageAddWanted(builder) { const m = builder?.renderer?.getMRT?.() ?? null; return !!(m && typeof m.has === 'function' && m.has(PAGE_ADD_TARGET)); }
export function addPageLight(TSL, builder, node) { if (node && pageAddWanted(builder)) pageAddVar(TSL).addAssign(node); }

/*
 * the target's alpha is the share of the lit surface's light that is diffuse, lum(totalDiffuse) over lum(totalDiffuse +
 * totalSpecular), three's own two light sums (LightsNode: the same named properties, so this reads the variables the lighting wrote). A glossy floor's sun glint is the page's specular, the
 * trace's B x albedo diffuse light, so the gather (trace/photo.js TEACH_GATHER) compares the trace with the G-buffer colour x this share. 1 where the material lit nothing (no light sums)
 */
export function diffuseShare(TSL) {
  const D = TSL.luminance(TSL.property('vec3', 'totalDiffuse')), S = TSL.luminance(TSL.property('vec3', 'totalSpecular')), t = D.add(S);
  return TSL.select(t.greaterThan(1e-6), D.div(t.max(1e-6)).clamp(0, 1), TSL.float(1));
}
const OUT = new WeakMap();
export function pageAddOutput(THREE, TSL) {
  let n = OUT.get(TSL); if (n) return n;
  class PageAddNode extends THREE.Node {
    static get type() { return 'PageAddNode'; }
    constructor() { super('vec4'); }
    setup(builder) {
      const m = builder.material, unlit = !m || m.isMeshBasicMaterial || m.type === 'MeshBasicNodeMaterial';
      if (unlit) return TSL.vec4(0, 0, 0, 1);
      const e = tracedThrough(m) ? TSL.vec3(0) : TSL.emissive;
      return TSL.vec4(e.add(pageAddVar(TSL)), diffuseShare(TSL));
    }
  }
  n = new PageAddNode(); OUT.set(TSL, n); return n;
}
