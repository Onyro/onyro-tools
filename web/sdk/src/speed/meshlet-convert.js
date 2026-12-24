// @part job: the one place a refused material or geometry becomes a twin the meshlet pipeline draws (back faces as triangles, vertex colours as an attribute, alpha-to-coverage off) meshlet-convert.js: THE ONE PLACE A REFUSED MATERIAL OR GEOMETRY BECOMES ONE THE MESHLET PIPELINE DRAWS. The twin of a mesh is made here and nowhere else: the hybrid's proxies (meshlet-hybrid.js: the botany plants' instanced geometry) and the LOD service's solid route (recipes/lod-solid.js, ?solidconvert=1) ask this file. The list of what converts is meshlet-rules.js (CONVERTIBLE); a material that stays refused after it (transparent, glass, bubbles, water) is the honest off list. vertexColors -> the colour attribute read in colorNode (vertexColors off) DoubleSide -> the back faces as real triangles (reversed winding, flipped normals) in the twin geometry: its triangle count is doubled and counted by every budget that reads the geometry BackSide -> the faces reversed alphaToCoverage-> off; alphaTest stays (r187 draws alpha-tested meshes) outputNode -> dropped (the grove's crossfade dither: the clusters' own levels replace it) positionNode -> kept (wind: the hybrid path allows it); only the solid route stays static, see lod-solid.js THREE and TSL come from the caller (no imports: this file is pure and runs in node tests).
import { meshletConvertWhy, meshletNeedsTwin } from './meshlet-rules.js';

const MATS = new WeakMap(), GEOS = new WeakMap();
const instancedAttr = (a) => a?.isInstancedBufferAttribute === true || (a?.isInterleavedBufferAttribute === true && a.data?.isInstancedInterleavedBuffer === true);

/** the twin material: a clone with the convertible properties set right. null when it cannot be made (no clone, vertexColors without TSL) */
export function twinMaterial(THREE, TSL, m) {
  if (!m || meshletConvertWhy(m) !== '') return null;
  if (!meshletNeedsTwin(m)) return m;
  const hit = MATS.get(m); if (hit && hit.v === m.version) return hit.twin;
  let t = null;
  try {
    t = m.clone(); t.side = 0; t.alphaToCoverage = false; t.name = (m.name || m.type) + '.meshlet';
    if (t.isNodeMaterial) { t.outputNode = null; t.maskShadowNode = null; }   /* the crossfade dither and its shadow twin: the clusters' own levels replace them */
    if (m.vertexColors) {
      if (!TSL?.attribute) return null;
      t.vertexColors = false; const col = TSL.attribute('color', 'vec3'); t.colorNode = m.colorNode ? m.colorNode.mul(col) : (TSL.materialColor ?? TSL.color(m.color)).mul(col);
    }
    t.userData = { ...(m.userData ?? {}), meshletTwinOf: m.uuid };   /* r187 clones every material it draws: a plain userData only */
    for (const k of Object.keys(t.userData)) { const v = t.userData[k]; if (v && typeof v === 'object') Object.defineProperty(t.userData, k, { value: v, enumerable: false, writable: true, configurable: true }); }
  } catch (e) { return null; }
  MATS.set(m, { v: m.version, twin: t }); return t;
}

/** the twin geometry of g for a material of this side: the vertex attributes (instanced ones are left to the caller) with the back faces added (side 2) or the faces reversed (side 1). Same geometry back when nothing changes */
export function twinGeometry(THREE, g, side = 2) {
  const pos = g?.attributes?.position; if (!pos) return null;
  const key = g, hit = GEOS.get(key); if (hit && hit.side === side && hit.pc === pos.count && hit.ic === (g.index ? g.index.count : 0) && hit.nv === (g.attributes.normal?.version | 0)) return hit.twin;
  const n = pos.count, idx = g.index, ni = idx ? idx.count : n, names = Object.keys(g.attributes).filter((k) => !instancedAttr(g.attributes[k]));
  const double = side === 2, total = double ? 2 * n : n, out = new THREE.BufferGeometry();
  for (const k of names) {
    const a = g.attributes[k], s = a.itemSize, arr = new Float32Array(total * s), neg = k === 'normal';
    for (let i = 0; i < n; i++) for (let c = 0; c < s; c++) { const v = c === 0 ? a.getX(i) : c === 1 ? a.getY(i) : c === 2 ? a.getZ(i) : a.getW(i); if (side === 1) arr[i * s + c] = neg ? -v : v; else { arr[i * s + c] = v; if (double) arr[(n + i) * s + c] = neg ? -v : v; } }
    out.setAttribute(k, new THREE.BufferAttribute(arr, s));
  }
  const I = new Uint32Array(double ? ni * 2 : ni);
  for (let t = 0; t < ni; t += 3) {
    const a = idx ? idx.getX(t) : t, b = idx ? idx.getX(t + 1) : t + 1, c = idx ? idx.getX(t + 2) : t + 2;
    if (side === 1) { I[t] = a; I[t + 1] = c; I[t + 2] = b; } else { I[t] = a; I[t + 1] = b; I[t + 2] = c; if (double) { I[ni + t] = n + a; I[ni + t + 1] = n + c; I[ni + t + 2] = n + b; } }
  }
  out.setIndex(new THREE.BufferAttribute(I, 1)); out.boundingSphere = g.boundingSphere?.clone?.() ?? null; if (!out.boundingSphere) out.computeBoundingSphere();
  out.userData.meshletTwin = { of: g.uuid, side, tris: I.length / 3 };
  GEOS.set(key, { side, pc: pos.count, ic: idx ? idx.count : 0, nv: g.attributes.normal?.version | 0, twin: out }); return out;
}

/** the twin of a (geometry, material) pair: { geometry, material, notes } or null (what no conversion helps: transparent and the rest). geometry is the same object when no face change is needed */
export function meshletTwin(THREE, TSL, geometry, material) {
  const material2 = twinMaterial(THREE, TSL, material); if (!material2) return null;
  const notes = []; if (material.side === 2) notes.push('double sided'); else if (material.side === 1) notes.push('back side'); if (material.vertexColors) notes.push('vertexColors'); if (material.alphaToCoverage) notes.push('alphaToCoverage'); if (material.isNodeMaterial && material.outputNode != null) notes.push('outputNode'); if (material.isNodeMaterial && material.maskShadowNode != null) notes.push('maskShadowNode');
  const geometry2 = material.side === 0 ? geometry : twinGeometry(THREE, geometry, material.side); if (!geometry2) return null;
  return { geometry: geometry2, material: material2, notes };
}
