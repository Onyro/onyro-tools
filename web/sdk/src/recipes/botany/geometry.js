// Typed arrays -> three.js geometry. A model's attribute buffers are uploaded once and shared by every mesh that draws it; each mesh has its own instance buffers (iPos, iAux).
//   iPos  vec4  x, y, z of the foot, scale
//   iAux  vec4  yaw, grow (0 as built; < 0 held at that bloom; > 0 grows in from wind time grow - 1: materials.js growOf), fade (1 = fully there; <1 dithers out for the LOD cross-fade), a seed 0..1
export function modelBuffers(THREE, geo) {
  const b = {
    position: new THREE.BufferAttribute(geo.position, 3), normal: new THREE.BufferAttribute(geo.normal, 3), aUV: new THREE.BufferAttribute(geo.aUV, 4), aWind: new THREE.BufferAttribute(geo.aWind, 4),
    aCol: new THREE.BufferAttribute(geo.aCol, 4, true), index: new THREE.BufferAttribute(geo.index, 1),
  };
  if (geo.aHinge) b.aHinge = new THREE.BufferAttribute(geo.aHinge, 4);
  if (geo.aAxis) b.aAxis = new THREE.BufferAttribute(geo.aAxis, 4);
  return b;
}
export function instancedGeometry(THREE, buffers, capacity, extra = 0) {   // extra: 4 adds iAttr (x = the instance's index in an attribute store, attributes.js) to the same interleaved buffer
  const g = new THREE.InstancedBufferGeometry();
  for (const [k, v] of Object.entries(buffers)) { if (k === 'index') g.setIndex(v); else g.setAttribute(k, v); }
  // iPos and iAux share ONE interleaved instance buffer: a flower's petal mesh has seven vertex attributes and WebGPU allows eight vertex buffers in all
  const W = extra ? 12 : 8, ib = new THREE.InstancedInterleavedBuffer(new Float32Array(capacity * W), W, 1); ib.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('iPos', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('iAux', new THREE.InterleavedBufferAttribute(ib, 4, 4)); if (extra) g.setAttribute('iAttr', new THREE.InterleavedBufferAttribute(ib, 4, 8)); g.instanceCount = 0;
  g.userData.capacity = capacity; return g;
}
/** write n instances: items = [{ x, y, z, scale, yaw, g?, fade?, seed? }] */
export function writeInstances(geom, items) {
  const iPos = geom.getAttribute('iPos'), iAux = geom.getAttribute('iAux'), n = Math.min(items.length, geom.userData.capacity);
  if (iPos.isInterleavedBufferAttribute) { const a = iPos.data.array, W = iPos.data.stride; for (let i = 0; i < n; i++) { const t = items[i], o = i * W; if (W >= 12) a[o + 8] = t.idx ?? i; a[o] = t.x; a[o + 1] = t.y; a[o + 2] = t.z; a[o + 3] = t.scale ?? 1; a[o + 4] = t.yaw ?? 0; a[o + 5] = t.g ?? 0; a[o + 6] = t.fade ?? 1; a[o + 7] = t.seed ?? ((i * 0.6180339) % 1); } iPos.data.needsUpdate = true; geom.instanceCount = n; return n; }
  for (let i = 0; i < n; i++) { const t = items[i]; iPos.array.set([t.x, t.y, t.z, t.scale ?? 1], i * 4); iAux.array.set([t.yaw ?? 0, t.g ?? 0, t.fade ?? 1, t.seed ?? ((i * 0.6180339) % 1)], i * 4); }
  geom.instanceCount = n; iPos.needsUpdate = true; iAux.needsUpdate = true; return n;
}
export function disposeGeometry(g) { g.dispose?.(); }

/** the soft contact shadow of trees: an instanced flat quad (mats.blob reads iPos = x, y, z, radius); returns { mesh, set(items: [{ x, y, z, r }]) } */
export function blobMesh(THREE, material, capacity) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, -1, 0, 1, 1, 0, 1]), 3)); g.setIndex([0, 2, 1, 1, 2, 3]); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
  const iPos = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4); iPos.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iPos', iPos); g.instanceCount = 0;
  const mesh = new THREE.Mesh(g, material); mesh.frustumCulled = false; mesh.renderOrder = -1; mesh.name = 'botany-shadows';
  return { mesh, set(items) { const n = Math.min(items.length, capacity); for (let i = 0; i < n; i++) iPos.array.set([items[i].x, items[i].y, items[i].z, items[i].r], i * 4); g.instanceCount = n; iPos.needsUpdate = true; } };
}
