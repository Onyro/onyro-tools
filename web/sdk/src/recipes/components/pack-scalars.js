// @part job: a mesh's one-float attributes share one vertex buffer, so an instanced copy stays within the 8 a WebGPU draw may bind pack-scalars.js: the fluted anemone bound position, normal, colour, uv and four scalars as 8 buffers, and the copies' colour or matrix was the ninth: the pipeline failed and nothing was drawn. The hybrids, alien sheets, coral fronds and Coral Studio do the same in their own builders. Same names, order and values; read them with getX, never.array. Test:
const plain = (a) => a && a.itemSize === 1 && !a.isInterleavedBufferAttribute && !a.isInstancedBufferAttribute && !a.normalized && a.array instanceof Float32Array;
function join(THREE, g, names, read, room = 0) {
  const n = g.attributes.position.count, k = names.length + room, A = new Float32Array(n * k), ib = new THREE.InterleavedBuffer(A, k);
  names.forEach((name, j) => { const at = read(name); for (let i = 0; i < n; i++) A[i * k + j] = at(i); }); names.forEach((name, j) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(ib, 1, j))); return g;
}
/** every one-float vertex attribute of a new geometry into one interleaved buffer (two or more of them). room: places kept free (4 bytes a vertex each) for one that lands after the first draw, the thickness: the buffer on the card is
 * then written again and never replaced (three keeps a replaced one until the mesh is disposed: a61b8's find). A free place has no attribute, so the names, and the cluster key made of them, stay */
export function packScalars(THREE, g, room = 1) {
  const names = Object.keys(g.attributes).filter((n) => plain(g.attributes[n])); if (names.length < 2) return g;
  return join(THREE, g, names, (n) => { const a = g.attributes[n].array; return (i) => a[i]; }, room);
}
/** one more (or a new value of one) beside the others: into its own place when it has one, into the shared buffer when the mesh has one, else a buffer of its own. v: a Float32Array, or one number for all */
export function setScalar(THREE, g, name, v) {
  const n = g.attributes.position.count, at = typeof v === 'number' ? () => v : (i) => v[i], own = g.attributes[name];
  if (own?.isInterleavedBufferAttribute) { for (let i = 0; i < n; i++) own.setX(i, at(i)); own.data.needsUpdate = true; return g; }
  const host = own ? null : Object.values(g.attributes).find((a) => a.isInterleavedBufferAttribute && a.itemSize === 1 && !a.data.isInstancedInterleavedBuffer)?.data;
  if (!host) { g.setAttribute(name, new THREE.BufferAttribute(typeof v === 'number' ? new Float32Array(n).fill(v) : v, 1)); return g; }
  const names = Object.keys(g.attributes).filter((q) => g.attributes[q].data === host), taken = new Set(names.map((q) => g.attributes[q].offset)); let free = 0; while (taken.has(free)) free++;
  if (free < host.stride && names.every((q) => g.attributes[q].itemSize === 1)) { const a = new THREE.InterleavedBufferAttribute(host, 1, free); for (let i = 0; i < n; i++) a.setX(i, at(i)); host.needsUpdate = true; g.setAttribute(name, a); return g; }
  if (names.length !== host.stride) { g.setAttribute(name, new THREE.BufferAttribute(typeof v === 'number' ? new Float32Array(n).fill(v) : v, 1)); return g; }
  return join(THREE, g, [...names, name], (q) => { if (q === name) return at; const a = g.attributes[q]; return (i) => a.getX(i); });
}
