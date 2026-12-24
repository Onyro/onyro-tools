// meshlet-family.js: VARIANTS THAT ARE ONE SHAPE DRAW AS ONE KIND. A kind's clusters cost about 150 bytes a triangle and one set of table rows per GEOMETRY. Two variants whose knobs differ only in what the shape ignores (the look, the cards, a colour) bake the same triangles, yet each got its own geometry, its own cluster file and its own batch. Here a geometry is fingerprinted by its content (every non-instanced attribute and the index); the first one with a fingerprint is the family's one geometry, a later one with the same content is dropped and the first is used, so the kinds share one cluster set and the pipeline batches their draws. Per-instance transform and tint stay on the instances (an InstancedMesh a look); only the geometry is shared. Pure, no imports:
const B_PER_TRI = 150;

/** 32-bit FNV-1a over the words of a typed array, folded into h */
function fold(h, arr) {
  const u = new Uint32Array(arr.buffer, arr.byteOffset, Math.floor(arr.byteLength / 4));
  for (let i = 0; i < u.length; i++) { h ^= u[i]; h = Math.imul(h, 16777619) >>> 0; }
  return h;
}
/** the content fingerprint of a BufferGeometry: triangle count plus two independent hashes of index and attributes (a collision needs both) */
export function fingerprint(g) {
  const pos = g?.attributes?.position; if (!pos) return null;
  let a = 2166136261, b = 0x9e3779b9;
  const names = Object.keys(g.attributes).filter((k) => !g.attributes[k].isInstancedBufferAttribute).sort();
  for (const k of names) { const at = g.attributes[k]; if (!at.array) return null; a = fold(a, at.array); b = fold(b ^ at.itemSize, at.array); for (let i = 0; i < k.length; i++) a = Math.imul(a ^ k.charCodeAt(i), 16777619) >>> 0; }
  if (g.index) { a = fold(a, g.index.array); b = fold(b, g.index.array); }
  const tris = Math.round((g.index ? g.index.count : pos.count) / 3);
  return `${tris}:${names.join(',')}:${a.toString(36)}${b.toString(36)}`;
}
/** a registry: canon(g) -> the family's one geometry (g itself when it is the first of its content). stats() counts what was shared */
export function createFamilies() {
  const by = new Map(), S = { geometries: 0, kinds: 0, shared: 0, trisSaved: 0 };
  return {
    canon(g) {
      const fp = fingerprint(g); S.geometries++; if (fp == null) { S.kinds++; return g; }
      const f = by.get(fp);
      if (!f) { by.set(fp, { geo: g, members: 1, tris: +fp.split(':')[0] }); S.kinds++; return g; }
      f.members++; S.shared++; S.trisSaved += f.tris; return f.geo;
    },
    stats() { return { ...S, clusterMBSaved: Math.round(S.trisSaved * B_PER_TRI / 1e5) / 10, families: [...by.values()].map((f) => ({ tris: f.tris, members: f.members })) }; },
  };
}
export const FAMILIES = createFamilies();
