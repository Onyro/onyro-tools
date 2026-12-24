// meshlet-cluster-core.js: THE CLUSTER BUILD AS PLAIN DATA. What it is: three r187's createMeshlets (examples/jsm/utils/MeshletGeometryUtils.js) split in two. Its first half (weld the vertices, simplify the levels, build the clusters of 64 triangles, bounds and cones) is pure arrays and a pair of wasm modules, so it runs in a worker or in Node; its second half (storage nodes, uniforms) needs three and the GPU's types, so it runs on the page (hydrateClusters). The first half here is a port of r187's, line for line where it matters (LOD_TARGETS, the weld, the padding to 64 triangles, the chunk array); The disk form (encodeClusters / decodeClusters) keeps what cannot be derived: the vertex columns as 16-bit steps (position, normal and every extra attribute; the interleaved vec4 padding is not stored), the clusters in meshopt's own form (a vertex list and 8-bit triangles a cluster; the padded index array is expanded again on load) and the chunk bounds as they are. A fresh build is passed through the same encode and decode, so a cached open and a fresh one are the same bits (positions move by at most 1/65535 of the tree's size: 0.1 mm on an 8 m tree). buildClusterData(src, M) -> raw src { position, normal, uv|null, extras [{ name, itemSize, array }], index|null, count }, M { Clusterizer, Simplifier } encodeClusters(raw) -> { head, arrays } decodeClusters(head, arrays) -> raw (raw is what hydrateClusters wants) packFile(head, arrays) -> Uint8Array unpackFile(bytes) -> { head, arrays } | null (the file: 'MLC1', header length, JSON header, 8-byte aligned arrays; the server stores it gzipped) hydrateClusters(THREE, TSL, raw, geometry) -> the object r187's pipeline keeps per geometry
export const CLUSTER_FORMAT = 1, MESHLET_SIZE = 64, MAX_MESHLET_VERTICES = MESHLET_SIZE * 3;
export const LOD_TARGETS = [
  { ratio: 1.0, error: 0.0, weights: [0.25, 0.25, 0.25, 0.5, 0.5], flags: [] },
  { ratio: 0.55, error: 0.004, weights: [0.2, 0.2, 0.2, 0.35, 0.35], flags: ['RegularizeLight', 'Permissive', 'Prune'] },
  { ratio: 0.25, error: 0.015, weights: [0.12, 0.12, 0.12, 0.2, 0.2], flags: ['RegularizeLight', 'Permissive', 'Prune'] },
  { ratio: 0.1, error: 0.05, weights: [0.08, 0.08, 0.08, 0.12, 0.12], flags: ['RegularizeLight', 'Permissive', 'Prune'] },
  { ratio: 0.04, error: 0.14, weights: [0.04, 0.04, 0.04, 0.06, 0.06], flags: ['Regularize', 'Permissive', 'Prune'] },
  { ratio: 0.015, error: 0.3, weights: [0.02, 0.02, 0.02, 0.03, 0.03], flags: ['Regularize', 'Permissive', 'Prune'] },
];
const MIN_LOD_REDUCTION = 0.85, SLOPPY_ERROR_SCALE = 4;
/*
 * FOLIAGE LEVELS, after Solstice by SamG (MIT), crates/solstice-builder/src/thin.rs (the method, rewritten here in JS; no code copied).
 * Edge collapse cannot reduce a crown of separate leaves (every edge is an outline), so meshopt pruned them and far crowns read sparse and dark, and the coarsest level stayed 1.5 % (a far beech ~11 k triangles).
 * a piece holding over 1/8 of the leaf triangles is a
 * surface, a piece over 3x the median width is set aside, fewer than 8 pieces is no foliage) and the REST (the bark), which meshopt simplifies as before. Each level keeps the pieces in the order of a hash of
 * where they are (so a coarser level's leaves are a subset of the finer one's, whatever order they were made in) until it holds the level's share of the leaf triangles, and grows the survivors so the
 * leaf area stays the same: a flat piece widens across its narrow side first (up to square), then scales evenly; a tube (a twig) thickens along its normals. The level's error is the furthest a vertex moved.
 * The levels are spaced deeper for vegetation (FOLIAGE_TARGETS: 1, .3, .1, .03, .01, .003), so the far level of a 750 k triangle beech is about 2 k triangles. r187 reads only the level count (6).
 */
export const THIN_VERSION = 3;
export const FOLIAGE_TARGETS = [
  { ratio: 1.0, error: 0.0, weights: [0.25, 0.25, 0.25, 0.5, 0.5], flags: [] },
  { ratio: 0.3, error: 0.01, weights: [0.15, 0.15, 0.15, 0.25, 0.25], flags: ['RegularizeLight', 'Permissive', 'Prune'] },
  { ratio: 0.1, error: 0.04, weights: [0.1, 0.1, 0.1, 0.15, 0.15], flags: ['RegularizeLight', 'Permissive', 'Prune'] },
  { ratio: 0.03, error: 0.1, weights: [0.05, 0.05, 0.05, 0.08, 0.08], flags: ['Regularize', 'Permissive', 'Prune'] },
  { ratio: 0.01, error: 0.2, weights: [0.03, 0.03, 0.03, 0.04, 0.04], flags: ['Regularize', 'Permissive', 'Prune'] },
  { ratio: 0.003, error: 0.4, weights: [0.02, 0.02, 0.02, 0.03, 0.03], flags: ['Regularize', 'Permissive', 'Prune'] },
];
/*
 * errScale: a thinned level's error is the furthest a vertex moved x errScale. Moving a leaf by its own width changes the coverage of a pixel much less than moving an outline by as much (the area is kept,
 * the leaves are many and overlap): at 1.0 the Overview of 200 beeches picked levels of 13 M triangles; blob: a closed piece no longer than 2x its width (a pillow,
 * a pom-pom, a pebble) scales evenly, never thickened like a twig (a twig's area grows with its radius; a ball's with its radius squared).
 */
/*
 * a level's TRIANGLE budget is what it was (the ratio of the leaf triangles), but it spends it on MORE, SMALLER pieces: it keeps as many
 * pieces as the budget holds when each is brought down (meshopt simplify, minTris a closed piece or a twig, minTrisFlat a flat one: a leaf of 17 triangles becomes 2) and grows only the area that is left, so a survivor's growth falls from 18x (beech leaves) and 409x (a Blossom tree's puffs) to about 4x and 12x
 * where the budget allows. The pieces kept are still the first by hash, so a coarser level's pieces are a subset of the finer one's. foliage.noCap (?mlcap=0) = the old way (fewest pieces, grown to keep the area). THIN_VERSION 3.
 * sizeErr: a level whose survivors are grown is only as good as its largest piece is small ON SCREEN, so its error is at least sizeErr x how much longer that piece's longest side is than the level 0's (metres): the grown piece is drawn only once its excess is a few pixels (at the tier's 3 px, 3 / 0.16 = 19 px).
 */
const THIN = { minPieces: 8, maxShare: 0.125, wide: 3, errScale: 0.35, minTris: 4, minTrisFlat: 2, sizeErr: 0.16 };
/** the foliage marker of a geometry: userData.foliage (true, or { from: the first vertex that may be foliage }; false never), else a grove crown (userData.groveCrown, its leaves from userData.groveLeafFrom or found by shape); ?mlthin=0 off */
export function foliageOf(g, query = typeof location !== 'undefined' ? location.search : '') {
  const r = foliageOf0(g, query); return r && /[?&]mlcap=0(&|$)/.test(query) ? { ...r, noCap: true } : r;   /* ?mlcap=0: the old unbounded growth */
}
function foliageOf0(g, query) {
  if (/[?&]mlthin=0(&|$)/.test(query)) return null; const u = g?.userData ?? {}, f = u.foliage;
  if (f === false) return null; if (f) return { from: f === true ? 0 : Math.max(0, f.from ?? 0), ...(f.errScale > 0 ? { errScale: +f.errScale } : {}), ...(f.sizeErr > 0 ? { sizeErr: +f.sizeErr } : {}), ...(f.outline > 0 ? { outline: +f.outline } : {}), ...(f.slim > 0 ? { slim: Math.min(1, +f.slim) } : {}), ...(f.ball > 0 ? { ball: +f.ball } : {}) };   /* outline: a lobed leaf's own simplification counts as an error too (x this), opt-in, or its thinner level shows from 0 m */   /* sizeErr per crown (needles: a grown piece is drawn only once its excess is about 5 px, not 19) */   /* errScale: big pieces (lace cards) whose honest move keeps them at level 0 */
  if (u.groveCrown) return { from: Math.max(0, u.groveLeafFrom ?? 0), ...(u.foliageSizeErr > 0 ? { sizeErr: +u.foliageSizeErr } : {}) };
  return null;
}
/** the part of a cache key that says how the levels were made (empty for the plain levels, so every old key stays) */
export const foliageKey = (fo) => (fo ? '|thin' + THIN_VERSION + ':' + fo.from + (fo.errScale ? 'e' + fo.errScale : '') + (fo.sizeErr ? 's' + fo.sizeErr : '') + (fo.outline ? 'o' + fo.outline : '') + (fo.noCap ? 'n' : '') + (fo.slim > 0 ? 'w' + fo.slim : '') + (fo.ball > 0 ? 'b' + fo.ball : '') : '');
/*
 * the same for a geometry with no clusterKey, kept under its content (meshlet-worker.js). outline, slim and ball are in it too, or two crowns of one geometry
 * and other settings shared one kept result; without them the key is the old one to the letter (foliage-key-test.mjs)
 */
export const foliageAutoKey = (fo) => (fo ? 't' + THIN_VERSION + '.' + fo.from + (fo.errScale ? 'e' + fo.errScale : '') + (fo.sizeErr ? 's' + fo.sizeErr : '') + (fo.noCap ? 'n' : '') + (fo.outline > 0 ? 'o' + fo.outline : '') + (fo.slim > 0 ? 'w' + fo.slim : '') + (fo.ball > 0 ? 'b' + fo.ball : '') + '-' : '');
/** a well-mixed 32-bit number from a point's float bits (the survivors spread evenly, not in rows) */
const _hf = new Float32Array(3), _hu = new Uint32Array(_hf.buffer);
function placeHash(x, y, z) { _hf[0] = x; _hf[1] = y; _hf[2] = z; let h = _hu[0] ^ Math.imul(_hu[1], 0x9e3779b1) ^ Math.imul((_hu[2] << 11) | (_hu[2] >>> 21), 0x85ebca77); h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; h = Math.imul(h, 0x846ca68b); return (h ^ (h >>> 16)) >>> 0; }
/** the pieces of the foliage triangles: union of triangles sharing a POSITION (a two-sided leaf's sides are one piece), then the share, width and count rules. tri = welded indices, leafV(v) says a welded vertex may be foliage */
function findPieces(tri, P, vertexCount, leafV) {
  const nt = tri.length / 3, parent = new Int32Array(vertexCount), size = 1 << Math.ceil(Math.log2(vertexCount * 2 + 1)), table = new Int32Array(size).fill(-1), bits = new Uint32Array(P.buffer, P.byteOffset, vertexCount * 3);
  for (let v = 0; v < vertexCount; v++) {
    let h = Math.imul(bits[v * 3] ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(bits[v * 3 + 1], 0xc2b2ae35) ^ Math.imul(bits[v * 3 + 2], 0x27d4eb2f); h ^= h >>> 15; let s = (h >>> 0) & (size - 1);
    for (;;) { const o = table[s]; if (o === -1) { table[s] = v; parent[v] = v; break; } if (bits[o * 3] === bits[v * 3] && bits[o * 3 + 1] === bits[v * 3 + 1] && bits[o * 3 + 2] === bits[v * 3 + 2]) { parent[v] = o; break; } s = (s + 1) & (size - 1); }
  }
  const root = (v) => { while (parent[v] !== v) { parent[v] = parent[parent[v]]; v = parent[v]; } return v; };
  const cand = new Uint8Array(nt); let nLeaf = 0;
  for (let t = 0; t < nt; t++) { const a = tri[t * 3], b = tri[t * 3 + 1], c = tri[t * 3 + 2]; if (!leafV(a) || !leafV(b) || !leafV(c)) continue; cand[t] = 1; nLeaf++; const ra = root(a), rb = root(b), rc = root(c); if (rb !== ra) parent[rb] = ra; const rc2 = root(rc), ra2 = root(ra); if (rc2 !== ra2) parent[rc2] = ra2; }
  const id = new Int32Array(vertexCount).fill(-1), count = []; const pieceOf = new Int32Array(nt).fill(-1);
  for (let t = 0; t < nt; t++) { if (!cand[t]) continue; const r = root(tri[t * 3]); let k = id[r]; if (k === -1) { k = id[r] = count.length; count.push(0); } pieceOf[t] = k; count[k]++; }
  const start = new Int32Array(count.length + 1); for (let k = 0; k < count.length; k++) start[k + 1] = start[k] + count[k];
  const order = new Int32Array(start[count.length]), fill = start.slice(0, count.length); for (let t = 0; t < nt; t++) if (pieceOf[t] >= 0) order[fill[pieceOf[t]]++] = t;
  let pieces = []; const rest = [];
  for (let k = 0; k < count.length; k++) { const tris = order.subarray(start[k], start[k + 1]); if (tris.length > nLeaf * THIN.maxShare) { for (const t of tris) rest.push(t); continue; } pieces.push(shapeOf(tri, P, tris)); }
  if (pieces.length) {
    const w = pieces.map((p) => p.width).sort((a, b) => a - b), limit = w[w.length >> 1] * THIN.wide, keep = [];
    for (const p of pieces) { if (p.width <= limit) keep.push(p); else for (const t of p.tris) rest.push(t); }
    pieces = keep;
  }
  if (pieces.length < THIN.minPieces) { for (const p of pieces) for (const t of p.tris) rest.push(t); pieces = []; }
  for (let t = 0; t < nt; t++) if (!cand[t]) rest.push(t);
  rest.sort((a, b) => a - b);
  return { pieces, rest, leafTris: pieces.reduce((s, p) => s + p.tris.length, 0) };
}
/** a piece's vertices, area, the hash of its corner average, and its shape: flat (centre, the direction across it, length and width in its plane) or a tube (its mean radius) */
function shapeOf(tri, P, tris) {
  const vs = []; let sx = 0, sy = 0, sz = 0, nx = 0, ny = 0, nz = 0, area = 0, f0x = 0, f0y = 0, f0z = 0, ax0 = 0, ay0 = 0, az0 = 0;
  for (const t of tris) for (let k = 0; k < 3; k++) { const v = tri[t * 3 + k]; vs.push(v); sx += P[v * 3]; sy += P[v * 3 + 1]; sz += P[v * 3 + 2]; }
  for (const t of tris) {
    const a = tri[t * 3] * 3, b = tri[t * 3 + 1] * 3, c = tri[t * 3 + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2];
    const fx = uy * wz - uz * wy, fy = uz * wx - ux * wz, fz = ux * wy - uy * wx; nx += fx; ny += fy; nz += fz; area += Math.hypot(fx, fy, fz) * 0.5;
    if (!(f0x || f0y || f0z)) { f0x = fx; f0y = fy; f0z = fz; } const sg = fx * f0x + fy * f0y + fz * f0z < 0 ? -1 : 1; ax0 += fx * sg; ay0 += fy * sg; az0 += fz * sg;   /* the plane of a two-sided leaf: faces turned to agree */
  }
  const n3 = tris.length * 3, hash = placeHash(sx / n3, sy / n3, sz / n3);
  vs.sort((a, b) => a - b); let u = 0; for (let i = 0; i < vs.length; i++) if (i === 0 || vs[i] !== vs[i - 1]) vs[u++] = vs[i]; vs.length = u;
  let cx = 0, cy = 0, cz = 0; for (const v of vs) { cx += P[v * 3]; cy += P[v * 3 + 1]; cz += P[v * 3 + 2]; } cx /= u; cy /= u; cz /= u;
  const C = [0, 0, 0, 0, 0, 0];   /* xx xy xz yy yz zz */
  const posKeys = new Set(); for (const v of vs) posKeys.add(P[v * 3] + ',' + P[v * 3 + 1] + ',' + P[v * 3 + 2]);   /* a two-sided leaf (both faces on the same points) cancels its normals like a tube: it is flat */
  const nl = Math.hypot(nx, ny, nz), tube = nl * 0.5 <= area * 0.3 && posKeys.size > u * 0.6, al = Math.hypot(ax0, ay0, az0), N = al > 0 ? [ax0 / al, ay0 / al, az0 / al] : [0, 1, 0];
  for (const v of vs) { let dx = P[v * 3] - cx, dy = P[v * 3 + 1] - cy, dz = P[v * 3 + 2] - cz; if (!tube) { const d = dx * N[0] + dy * N[1] + dz * N[2]; dx -= N[0] * d; dy -= N[1] * d; dz -= N[2] * d; } C[0] += dx * dx; C[1] += dx * dy; C[2] += dx * dz; C[3] += dy * dy; C[4] += dy * dz; C[5] += dz * dz; }
  let ax = tube ? 0.57 : Math.abs(N[0]) < 0.9 ? 1 : 0, ay = tube ? 0.58 : Math.abs(N[0]) < 0.9 ? 0 : 1, az = tube ? 0.58 : 0;
  if (!tube) { const d = ax * N[0] + ay * N[1] + az * N[2]; ax -= N[0] * d; ay -= N[1] * d; az -= N[2] * d; }
  for (let i = 0; i < 16; i++) { const x = C[0] * ax + C[1] * ay + C[2] * az, y = C[1] * ax + C[3] * ay + C[4] * az, z = C[2] * ax + C[4] * ay + C[5] * az, l = Math.hypot(x, y, z); if (!(l > 1e-30)) break; ax = x / l; ay = y / l; az = z / l; }
  const ext = (dx, dy, dz) => { let lo = Infinity, hi = -Infinity; for (const v of vs) { const t = (P[v * 3] - cx) * dx + (P[v * 3 + 1] - cy) * dy + (P[v * 3 + 2] - cz) * dz; if (t < lo) lo = t; if (t > hi) hi = t; } return hi - lo; };
  const length = Math.max(ext(ax, ay, az), 1e-9);
  if (tube) { const radius = area / (2 * Math.PI * length); return { tris, vs, area, hash, tube: length > radius * 4, blob: length <= radius * 4, radius, width: radius * 2, cx, cy, cz, length }; }
  let bx = N[1] * az - N[2] * ay, by = N[2] * ax - N[0] * az, bz = N[0] * ay - N[1] * ax; const bl = Math.hypot(bx, by, bz) || 1; bx /= bl; by /= bl; bz /= bl;
  return { tris, vs, area, hash, tube: false, cx, cy, cz, across: [bx, by, bz], length, width: Math.max(ext(bx, by, bz), 1e-9) };
}

/*
 * a FAR geometry keeps only its coarse levels (src.levelsFrom, e.g. 3: levels 3 to 5 become 0 to 2). r187's occlusion table is
 * instances x the finest level's clusters x 4 B, so the far trees of a wood, drawn from their own far geometry, cost their coarse clusters only (a beech: about 1.2 k of 11.8 k).
 */
function dropLevels(k, lods, structs, bounds) { k = Math.min(Math.max(0, k | 0), lods.length - 1); if (k > 0) { lods.splice(0, k); structs.splice(0, k); bounds.splice(0, k); } }
/** a far geometry keeps only the vertices its levels use (the clusters' vertex lists renumbered), so the pool does not hold the near levels' vertices twice */
function compactVerts(k, structs, va, n, stride) {
  if (!((k | 0) > 0)) return { va, n };
  const W = stride * 4, map = new Int32Array(n).fill(-1); let m = 0;
  for (const S of structs) for (let i = 0; i < S.vertices.length; i++) { const v = S.vertices[i]; if (map[v] < 0) map[v] = m++; S.vertices[i] = map[v]; }
  const out = new Float32Array(m * W); for (let v = 0; v < n; v++) if (map[v] >= 0) out.set(va.subarray(v * W, v * W + W), map[v] * W);
  return { va: out, n: m };
}
export const levelsKey = (k) => ((k | 0) > 0 ? '|from' + (k | 0) : '');

/** the layout shared by build and decode: interleaved vec4s [x y z u][nx ny nz v] and one vec4 for each extra attribute, the padded index array and the chunk array */
function expand(lods, structs, chunkArray, vertexCount, stride) {
  let totalTriangles = 0; for (const L of lods) totalTriangles += L.numChunks * MESHLET_SIZE;
  const indexArray = new Uint32Array(totalTriangles * 3); let tri = 0, chunk = 0;
  lods.forEach((L, i) => {
    const S = structs[i]; L.chunkStart = chunk; L.triangleStart = tri; L.numTriangles = L.numChunks * MESHLET_SIZE;
    for (let m = 0; m < L.numChunks; m++) {
      const vo = S.offsets[m * 4], to = S.offsets[m * 4 + 1], tc = S.offsets[m * 4 + 3], base = (tri + m * MESHLET_SIZE) * 3, v0 = S.vertices[vo];
      for (let t = 0; t < MESHLET_SIZE; t++) for (let k = 0; k < 3; k++) indexArray[base + t * 3 + k] = t < tc ? S.vertices[vo + S.triangles[to + t * 3 + k]] : v0;
    }
    tri += L.numTriangles; chunk += L.numChunks;
  });
  return indexArray;
}

export function buildClusterData(src, M) {
  const { position, normal, uv, extras, index, count: sourceCount } = src, keyArrays = [[position, 3], [normal, 3]]; if (uv) keyArrays.push([uv, 2]); for (const e of extras) keyArrays.push([e.array, e.itemSize]);
  const keySize = keyArrays.reduce((s, a) => s + a[1], 0), indexCount = index ? index.length : sourceCount;
  const keys = new Float32Array(sourceCount * keySize), keyBits = new Uint32Array(keys.buffer), tableSize = 2 ** Math.ceil(Math.log2(sourceCount * 2 + 1)), table = new Int32Array(tableSize).fill(-1), remap = new Uint32Array(sourceCount), sources = [];
  for (let i = 0; i < sourceCount; i++) {
    const offset = i * keySize; let k = offset;
    for (const [a, n] of keyArrays) for (let c = 0; c < n; c++) keys[k++] = a[i * n + c] + 0;
    let hash = 2166136261; for (let c = offset; c < k; c++) { const b = keyBits[c]; hash = Math.imul(hash ^ b ^ (b >>> 15), 16777619); }
    hash ^= hash >>> 16; hash = Math.imul(hash, 0x85ebca6b); hash ^= hash >>> 13;   /* FNV alone moves a high bit only upwards, and the table takes the low bits: floats that differ in their high mantissa bits (bark rings, quantised attributes) all met in a few slots and a 60 k triangle bark did not finish in minutes; the order of the welded vertices is by first index, so the result is the same bits */
    let slot = (hash >>> 0) & (tableSize - 1), at = -1;
    while (table[slot] !== -1) { const other = sources[table[slot]] * keySize; let c = 0; while (c < keySize && keys[other + c] === keys[offset + c]) c++; if (c === keySize) { at = table[slot]; break; } slot = (slot + 1) & (tableSize - 1); }
    if (at === -1) { at = sources.length; sources.push(i); table[slot] = at; }
    remap[i] = at;
  }
  if (src.foliage) return buildFoliage(src, M, { keyArrays, sources, remap, indexCount });
  const vertexCount = sources.length, positions = new Float32Array(vertexCount * 3), simp = new Float32Array(vertexCount * 5), stride = 2 + extras.length, vertexArray = new Float32Array(vertexCount * stride * 4);
  for (let i = 0; i < vertexCount; i++) {
    const s = sources[i];
    for (let e = 0; e < extras.length; e++) { const n = extras[e].itemSize; for (let c = 0; c < n; c++) vertexArray[(i * stride + 2 + e) * 4 + c] = extras[e].array[s * n + c]; }
    const x = position[s * 3], y = position[s * 3 + 1], z = position[s * 3 + 2], nx = normal[s * 3], ny = normal[s * 3 + 1], nz = normal[s * 3 + 2], u = uv ? uv[s * 2] : 0, v = uv ? uv[s * 2 + 1] : 0;
    positions[i * 3] = x; positions[i * 3 + 1] = y; positions[i * 3 + 2] = z; simp[i * 5] = nx; simp[i * 5 + 1] = ny; simp[i * 5 + 2] = nz; simp[i * 5 + 3] = u; simp[i * 5 + 4] = v;
    vertexArray.set([x, y, z, u, nx, ny, nz, v], i * stride * 4);
  }
  const sourceIndices = new Uint32Array(indexCount); for (let i = 0; i < indexCount; i++) sourceIndices[i] = remap[index ? index[i] : i];
  const sourceScale = M.Simplifier.getScale(positions, 3), lods = [], structs = [], bounds = []; let indices = sourceIndices, previousError = 0;
  for (let i = 0; i < LOD_TARGETS.length; i++) {
    let error = 0;
    if (i > 0) {
      const target = LOD_TARGETS[i], targetIndexCount = Math.min(indices.length, Math.max(3, Math.floor(sourceIndices.length * target.ratio / 3) * 3));
      let simplified = M.Simplifier.simplifyWithAttributes(indices, positions, 3, simp, 5, target.weights, null, targetIndexCount, target.error, target.flags);
      if (indices.length > targetIndexCount && simplified[0].length > indices.length * MIN_LOD_REDUCTION) { const sloppy = M.Simplifier.simplifySloppy(indices, positions, 3, null, targetIndexCount, target.error * SLOPPY_ERROR_SCALE); if (sloppy[0].length >= 3 && sloppy[0].length < simplified[0].length) simplified = sloppy; }
      if (simplified[0].length >= 3) { indices = simplified[0]; error = previousError + simplified[1] * sourceScale; } else error = previousError;
    }
    previousError = error;
    const meshlets = M.Clusterizer.buildMeshlets(indices, positions, 3, MAX_MESHLET_VERTICES, MESHLET_SIZE, 0.25), b = M.Clusterizer.computeMeshletBounds(meshlets, positions, 3);
    const n = meshlets.meshletCount; lods.push({ error, numChunks: n });
    structs.push({ offsets: meshlets.meshlets.slice(0, n * 4), vertices: meshlets.vertices.slice(0, n ? meshlets.meshlets[(n - 1) * 4] + meshlets.meshlets[(n - 1) * 4 + 2] : 0), triangles: meshlets.triangles.slice(0, n ? meshlets.meshlets[(n - 1) * 4 + 1] + meshlets.meshlets[(n - 1) * 4 + 3] * 3 : 0) });
    bounds.push(b);
  }
  dropLevels(src.levelsFrom, lods, structs, bounds);
  let totalChunks = 0; for (const L of lods) totalChunks += L.numChunks;
  const chunkArray = new Float32Array(totalChunks * 8); let o = 0;
  for (const b of bounds) for (let m = 0; m < b.length; m++, o++) { const q = b[m]; chunkArray.set([q.centerX, q.centerY, q.centerZ, q.radius, q.coneAxisX, q.coneAxisY, q.coneAxisZ, q.coneCutoff], o * 8); }
  const cv = compactVerts(src.levelsFrom, structs, vertexArray, vertexCount, stride), indexArray = expand(lods, structs, chunkArray, cv.n, stride);
  return { vertexArray: cv.va, indexArray, chunkArray, stride, vertexCount: cv.n, lods, structs, extras: extras.map((e) => ({ name: e.name, itemSize: e.itemSize })), hasUv: !!uv };
}

/** the foliage build (see FOLIAGE_TARGETS): the rest simplified by meshopt, the pieces thinned and grown; the grown survivors are new vertices after the welded ones (their other attributes copied) */
function buildFoliage(src, M, { keyArrays, sources, remap, indexCount }) {
  const { position, normal, uv, extras, index } = src, from = Math.max(0, src.foliage.from ?? 0), T = FOLIAGE_TARGETS, n0 = sources.length, stride = 2 + extras.length, W = stride * 4;
  const P0 = new Float32Array(n0 * 3); for (let i = 0; i < n0; i++) { const s = sources[i]; P0[i * 3] = position[s * 3]; P0[i * 3 + 1] = position[s * 3 + 1]; P0[i * 3 + 2] = position[s * 3 + 2]; }
  const sourceIndices = new Uint32Array(indexCount); for (let i = 0; i < indexCount; i++) sourceIndices[i] = remap[index ? index[i] : i];
  const F = findPieces(sourceIndices, P0, n0, (v) => sources[v] >= from);
  if (!F.pieces.length) return buildClusterData({ ...src, foliage: null }, M);
  if (src.foliage.ball > 0) for (const p of F.pieces) if (p.tube) { p.tube = false; p.blob = true; }   /* ball, opt-in: a crown of small closed clusters (cherry blossom) has no twigs: each grows evenly, its own simplification counts x this (not THIN.errScale); absent: the same bytes */
  const pieces = F.pieces.map((p, k) => ({ ...p, k })).sort((a, b) => a.hash - b.hash || a.k - b.k), np = pieces.length, preT = new Float64Array(np + 1), preV = new Float64Array(np + 1), preA = new Float64Array(np + 1);
  for (let j = 0; j < np; j++) { preT[j + 1] = preT[j] + pieces[j].tris.length; preV[j + 1] = preV[j] + pieces[j].vs.length; preA[j + 1] = preA[j] + pieces[j].area; }
  const preM = new Float64Array(np + 1); for (let j = 0; j < np; j++) preM[j + 1] = preM[j] + Math.min(pieces[j].tris.length, pieces[j].tube || pieces[j].blob ? THIN.minTris : THIN.minTrisFlat);
  const plan = T.map((t, li) => { const target = Math.max(1, Math.ceil(F.leafTris * t.ratio)); let k = 1; while (k < np && preT[k] < target) k++; let kc = k; if (!src.foliage.noCap) while (kc < np && preM[kc + 1] <= target) kc++;   /* as many pieces as the budget holds at their smallest */
    const kk = Math.max(k, kc), growth = preA[kk] > 0 ? preA[np] / preA[kk] : 1, grows = growth > 1 + 1e-6; return { k: kk, kTri: k, shrink: Math.min(1, target / Math.max(1, preT[kk])), growth, grows, nv: li > 0 ? preV[kk] : 0 }; });   /* nv: room for the grown copies of a level's vertices (the unused tail is cut off at the end) */
  const vertexCount = n0 + plan.reduce((s, p) => s + p.nv, 0), positions = new Float32Array(vertexCount * 3), simp = new Float32Array(n0 * 5), vertexArray = new Float32Array(vertexCount * W);
  for (let i = 0; i < n0; i++) {
    const s = sources[i];
    for (let e = 0; e < extras.length; e++) { const n = extras[e].itemSize; for (let c = 0; c < n; c++) vertexArray[(i * stride + 2 + e) * 4 + c] = extras[e].array[s * n + c]; }
    const x = position[s * 3], y = position[s * 3 + 1], z = position[s * 3 + 2], nx = normal[s * 3], ny = normal[s * 3 + 1], nz = normal[s * 3 + 2], u = uv ? uv[s * 2] : 0, v = uv ? uv[s * 2 + 1] : 0;
    positions[i * 3] = x; positions[i * 3 + 1] = y; positions[i * 3 + 2] = z; simp[i * 5] = nx; simp[i * 5 + 1] = ny; simp[i * 5 + 2] = nz; simp[i * 5 + 3] = u; simp[i * 5 + 4] = v;
    vertexArray.set([x, y, z, u, nx, ny, nz, v], i * W);
  }
  const P = positions.subarray(0, n0 * 3), restSrc = new Uint32Array(F.rest.length * 3); F.rest.forEach((t, j) => { restSrc[j * 3] = sourceIndices[t * 3]; restSrc[j * 3 + 1] = sourceIndices[t * 3 + 1]; restSrc[j * 3 + 2] = sourceIndices[t * 3 + 2]; });
  const sourceScale = M.Simplifier.getScale(P, 3), lods = [], structs = [], bounds = [], thin = { pieces: np, leafTris: F.leafTris, restTris: F.rest.length, levels: [] };
  let restIdx = restSrc, restErr = 0, prevError = 0, next = n0, big0 = 0;
  for (let i = 0; i < T.length; i++) {
    const t = T[i], L = plan[i];
    if (i > 0 && restIdx.length) {
      const target = Math.min(restIdx.length, Math.max(3, Math.floor(restSrc.length * t.ratio / 3) * 3));
      let s = M.Simplifier.simplifyWithAttributes(restIdx, P, 3, simp, 5, t.weights, null, target, t.error, t.flags);
      if (restIdx.length > target && s[0].length > restIdx.length * MIN_LOD_REDUCTION) { const sl = M.Simplifier.simplifySloppy(restIdx, P, 3, null, target, t.error * SLOPPY_ERROR_SCALE); if (sl[0].length >= 3 && sl[0].length < s[0].length) s = sl; }
      if (s[0].length >= 3) { restIdx = s[0]; restErr += s[1] * sourceScale; }
    }
    const kept = pieces.slice(0, L.k).sort((a, b) => a.k - b.k), leafIdx = new Uint32Array(preT[L.k] * 3); let o = 0, moved = 0, big = 0, shrunk = 0, simpErr = 0, sumA = 0;
    const areaOf = (ix) => { let s = 0; for (let j = 0; j < ix.length; j += 3) { const A = ix[j] * 3, B = ix[j + 1] * 3, C = ix[j + 2] * 3, ux = P[B] - P[A], uy = P[B + 1] - P[A + 1], uz = P[B + 2] - P[A + 2], wx = P[C] - P[A], wy = P[C + 1] - P[A + 1], wz = P[C + 2] - P[A + 2]; s += Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx) * 0.5; } return s; };
    /* pass 1: each kept piece's triangles at this level, all of them or simplified (a level that keeps more pieces than its share asks for brings each one down; a closed piece or a twig keeps minTris, a flat one minTrisFlat), and the area that is left */
    const prep = kept.map((p) => {
      let tIdx = null, nT = p.tris.length, area = p.area;
      if (L.shrink < 0.999) { const want = Math.max(p.tube || p.blob ? THIN.minTris : THIN.minTrisFlat, Math.round(p.tris.length * L.shrink));
        if (want < p.tris.length) { /* the piece alone (its own small vertex list: meshopt walks every vertex it is given, so a whole crown's list for each of 16 000 leaves would take minutes) */
          const nvp = p.vs.length, lp = new Float32Array(nvp * 3), li = new Uint32Array(p.tris.length * 3); p.vs.forEach((v, j) => { lp[j * 3] = P[v * 3]; lp[j * 3 + 1] = P[v * 3 + 1]; lp[j * 3 + 2] = P[v * 3 + 2]; });
          for (let j = 0; j < p.tris.length * 3; j++) { const v = sourceIndices[p.tris[(j / 3) | 0] * 3 + (j % 3)]; let lo = 0, hi = nvp - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (p.vs[mid] < v) lo = mid + 1; else hi = mid; } li[j] = lo; }
          const sp = M.Simplifier.simplify(li, lp, 3, want * 3, 1.0, ['Prune']);
          if (sp[0].length >= 3) { const flat = !(p.blob || p.tube); if (!flat || src.foliage.outline) simpErr = Math.max(simpErr, sp[1] * M.Simplifier.getScale(lp, 3) * (flat ? src.foliage.outline : p.blob ? src.foliage.ball ?? THIN.errScale : THIN.errScale));   /* a flat leaf's outline moving is not seen as a ball's silhouette is: only closed pieces and twigs count, unless the crown asks for outline */
            tIdx = new Uint32Array(sp[0].length); for (let j = 0; j < tIdx.length; j++) tIdx[j] = p.vs[sp[0][j]]; nT = tIdx.length / 3; area = areaOf(tIdx); shrunk++; } } }
      sumA += area; return { p, tIdx, nT };
    });
    /* the growth that keeps the AREA of the whole level (what simplifying took is given back too) */
    const g = sumA > 0 ? Math.max(1, preA[np] / sumA) : 1, grows = g > 1 + 1e-6;
    for (const { p, tIdx, nT } of prep) {
      /* slim 0..1, opt-in: a needle cord grows evenly instead of being widened first, or it turns into a broad triangle; absent: ** 1, the same bytes (foliage-slim-test.mjs) */
      const map = grows ? new Map() : null, widen = p.tube || p.blob ? 1 : Math.min(g, Math.max(p.length / p.width, 1)) ** (1 - (src.foliage.slim > 0 ? Math.min(1, +src.foliage.slim) : 0)), sc = Math.sqrt(g / widen);
      const vmap = (v) => {
        if (!map) return v; let nv = map.get(v); if (nv !== undefined) return nv;
        const x = positions[v * 3], y = positions[v * 3 + 1], z = positions[v * 3 + 2]; let X, Y, Z;
        if (p.tube) { const nx = simp[v * 5], ny = simp[v * 5 + 1], nz = simp[v * 5 + 2], nl = Math.hypot(nx, ny, nz) || 1, d = p.radius * (g - 1) / nl; X = x + nx * d; Y = y + ny * d; Z = z + nz * d; }
        else if (p.blob) { X = p.cx + (x - p.cx) * sc; Y = p.cy + (y - p.cy) * sc; Z = p.cz + (z - p.cz) * sc; }
        else { const dx = x - p.cx, dy = y - p.cy, dz = z - p.cz, a = (dx * p.across[0] + dy * p.across[1] + dz * p.across[2]) * (widen - 1); X = p.cx + (dx + p.across[0] * a) * sc; Y = p.cy + (dy + p.across[1] * a) * sc; Z = p.cz + (dz + p.across[2] * a) * sc; }
        moved = Math.max(moved, Math.hypot(X - x, Y - y, Z - z));
        nv = next++; map.set(v, nv); positions[nv * 3] = X; positions[nv * 3 + 1] = Y; positions[nv * 3 + 2] = Z;
        vertexArray.copyWithin(nv * W, v * W, v * W + W); vertexArray[nv * W] = X; vertexArray[nv * W + 1] = Y; vertexArray[nv * W + 2] = Z; return nv; };
      let lx = Infinity, ly = Infinity, lz = Infinity, hx = -Infinity, hy = -Infinity, hz = -Infinity;
      for (let j = 0; j < nT * 3; j++) { const v = tIdx ? tIdx[j] : sourceIndices[p.tris[(j / 3) | 0] * 3 + (j % 3)], m = vmap(v); leafIdx[o++] = m;
        const x = positions[m * 3], y = positions[m * 3 + 1], z = positions[m * 3 + 2]; if (x < lx) lx = x; if (x > hx) hx = x; if (y < ly) ly = y; if (y > hy) hy = y; if (z < lz) lz = z; if (z > hz) hz = z; }
      big = Math.max(big, Math.hypot(hx - lx, hy - ly, hz - lz));
    }
    const leafCut = leafIdx.subarray(0, o), indices = new Uint32Array(restIdx.length + o); indices.set(restIdx, 0); indices.set(leafCut, restIdx.length);
    const error = i === 0 ? 0 : Math.max(prevError, restErr, moved * (src.foliage.errScale ?? THIN.errScale), grows && !src.foliage.noCap ? Math.max(0, big - big0) * (src.foliage.sizeErr ?? THIN.sizeErr) : 0, simpErr); prevError = error;   /* simpErr: how far a closed piece's own simplification moved its surface (a puff of 176 triangles brought to 4 is a tetrahedron: an honest error, so it is drawn so only where it is small) */
    if (i === 0) big0 = big;
    thin.levels.push({ tris: indices.length / 3, leaves: L.k, leavesByShare: L.kTri, shrunk, growth: +g.toFixed(2), big: +big.toFixed(4), simp: +simpErr.toFixed(4), rest: restIdx.length / 3, moved: +moved.toFixed(4), error: +error.toFixed(4) });
    const meshlets = M.Clusterizer.buildMeshlets(indices, positions, 3, MAX_MESHLET_VERTICES, MESHLET_SIZE, 0.25), b = M.Clusterizer.computeMeshletBounds(meshlets, positions, 3);
    const n = meshlets.meshletCount; lods.push({ error, numChunks: n });
    structs.push({ offsets: meshlets.meshlets.slice(0, n * 4), vertices: meshlets.vertices.slice(0, n ? meshlets.meshlets[(n - 1) * 4] + meshlets.meshlets[(n - 1) * 4 + 2] : 0), triangles: meshlets.triangles.slice(0, n ? meshlets.meshlets[(n - 1) * 4 + 1] + meshlets.meshlets[(n - 1) * 4 + 3] * 3 : 0) });
    bounds.push(b);
  }
  dropLevels(src.levelsFrom, lods, structs, bounds);
  let totalChunks = 0; for (const L of lods) totalChunks += L.numChunks;
  const chunkArray = new Float32Array(totalChunks * 8); let o = 0;
  for (const b of bounds) for (let m = 0; m < b.length; m++, o++) { const q = b[m]; chunkArray.set([q.centerX, q.centerY, q.centerZ, q.radius, q.coneAxisX, q.coneAxisY, q.coneAxisZ, q.coneCutoff], o * 8); }
  const cv = compactVerts(src.levelsFrom, structs, vertexArray.slice(0, next * W), next, stride), indexArray = expand(lods, structs, chunkArray, cv.n, stride);
  return { vertexArray: cv.va, indexArray, chunkArray, stride, vertexCount: cv.n, lods, structs, extras: extras.map((e) => ({ name: e.name, itemSize: e.itemSize })), hasUv: !!uv, thin };
}

/* ---- the disk form */
const colsOf = (raw) => { const c = [3, 3]; if (raw.hasUv) c.push(2); for (const e of raw.extras) c.push(e.itemSize); return c; };
/** the meaningful floats of each vertex: where they sit in the interleaved vec4s [x y z u][nx ny nz v][extra...] */
function columnMap(raw) {
  const m = [0, 1, 2, 4, 5, 6]; if (raw.hasUv) m.push(3, 7);
  raw.extras.forEach((e, j) => { for (let c = 0; c < e.itemSize; c++) m.push((2 + j) * 4 + c); }); return m;
}
export function encodeClusters(raw, key = '', fp = '') {
  const map = columnMap(raw), C = map.length, n = raw.vertexCount, W = raw.stride * 4, lo = new Float64Array(C).fill(Infinity), hi = new Float64Array(C).fill(-Infinity), whole = new Uint8Array(C).fill(1);
  for (let i = 0; i < n; i++) for (let c = 0; c < C; c++) { const v = raw.vertexArray[i * W + map[c]]; if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v; if (whole[c] && v !== Math.round(v)) whole[c] = 0; }
  const step = new Float64Array(C), q = new Uint16Array(n * C);
  for (let c = 0; c < C; c++) { const r = hi[c] - lo[c]; step[c] = !(r > 0) ? 1 : whole[c] && r <= 65535 ? 1 : r / 65535; }
  for (let i = 0; i < n; i++) for (let c = 0; c < C; c++) q[i * C + c] = Math.round((raw.vertexArray[i * W + map[c]] - lo[c]) / step[c]);
  let nm = 0, nv = 0, nt = 0; for (const S of raw.structs) { nm += S.offsets.length / 4; nv += S.vertices.length; nt += S.triangles.length; }
  const counts = new Uint8Array(nm * 2), verts = new Uint32Array(nv), tris = new Uint8Array(nt); let mi = 0, vo = 0, to = 0;
  for (const S of raw.structs) { for (let m = 0; m < S.offsets.length / 4; m++, mi++) { counts[mi * 2] = S.offsets[m * 4 + 2]; counts[mi * 2 + 1] = S.offsets[m * 4 + 3]; } verts.set(S.vertices, vo); vo += S.vertices.length; tris.set(S.triangles, to); to += S.triangles.length; }
  /* each cluster's vertices are written as steps from the one before (clusters are local: the steps are small, which is what gzip needs) */
  const vd = new Int32Array(nv); { let at = 0; for (const S of raw.structs) { for (let m = 0; m < S.offsets.length / 4; m++) { let prev = 0; for (let i = 0; i < S.offsets[m * 4 + 2]; i++) { const x = S.vertices[S.offsets[m * 4] + i]; vd[at + S.offsets[m * 4] + i] = x - prev; prev = x; } } at += S.vertices.length; } }
  const head = { fmt: CLUSTER_FORMAT, key, fp, vertexCount: n, stride: raw.stride, hasUv: raw.hasUv, extras: raw.extras, cols: C, lo: Array.from(lo), step: Array.from(step), lods: raw.lods.map((L) => ({ error: L.error, numChunks: L.numChunks, nv: 0, nt: 0 })), ...(raw.thin ? { thin: raw.thin } : {}) };
  head.lods.forEach((L, i) => { L.nv = raw.structs[i].vertices.length; L.nt = raw.structs[i].triangles.length; });
  return { head, arrays: { q, counts, vd, tris, chunk: raw.chunkArray } };
}
export function decodeClusters(head, arrays) {
  const raw = { stride: head.stride, vertexCount: head.vertexCount, hasUv: head.hasUv, extras: head.extras, lods: head.lods.map((L) => ({ error: L.error, numChunks: L.numChunks })), chunkArray: arrays.chunk.slice(), ...(head.thin ? { thin: head.thin } : {}) }, map = columnMap(raw), C = head.cols, n = head.vertexCount, W = head.stride * 4;
  const va = new Float32Array(n * W), q = arrays.q, lo = head.lo, st = head.step;
  for (let i = 0; i < n; i++) for (let c = 0; c < C; c++) va[i * W + map[c]] = lo[c] + q[i * C + c] * st[c];
  raw.vertexArray = va; raw.structs = []; let mi = 0, vo = 0, to = 0;
  for (const L of head.lods) {
    const offsets = new Uint32Array(L.numChunks * 4), vertices = new Uint32Array(L.nv); let v = 0, t = 0;
    for (let m = 0; m < L.numChunks; m++, mi++) { const vc = arrays.counts[mi * 2], tc = arrays.counts[mi * 2 + 1]; offsets[m * 4] = v; offsets[m * 4 + 1] = t; offsets[m * 4 + 2] = vc; offsets[m * 4 + 3] = tc; v += vc; t += tc * 3; }
    for (let m = 0; m < L.numChunks; m++) { let prev = 0; for (let i = 0; i < offsets[m * 4 + 2]; i++) { prev += arrays.vd[vo + offsets[m * 4] + i]; vertices[offsets[m * 4] + i] = prev; } }
    raw.structs.push({ offsets, vertices, triangles: arrays.tris.subarray(to, to + L.nt) }); vo += L.nv; to += L.nt;
  }
  raw.indexArray = expand(raw.lods, raw.structs, raw.chunkArray, n, head.stride);
  return raw;
}

/* ---- the file */
const TYPES = { f4: Float32Array, u4: Uint32Array, i4: Int32Array, u2: Uint16Array, u1: Uint8Array };
const codeOf = (a) => { for (const [k, T] of Object.entries(TYPES)) if (a instanceof T) return k; throw new Error('cluster file: unknown array type'); };
export function packFile(head, arrays) {
  const table = {}; let off = 0; for (const [k, a] of Object.entries(arrays)) { table[k] = { t: codeOf(a), o: off, n: a.length }; off += Math.ceil(a.byteLength / 8) * 8; }
  const hj = new TextEncoder().encode(JSON.stringify({ ...head, table })), hl = Math.ceil((8 + hj.length) / 8) * 8 - 8, out = new Uint8Array(8 + hl + off);
  out.set([0x4d, 0x4c, 0x43, 0x31], 0); new DataView(out.buffer).setUint32(4, hl, true); out.fill(0x20, 8, 8 + hl); out.set(hj, 8);
  for (const [k, a] of Object.entries(arrays)) out.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), 8 + hl + table[k].o);
  return out;
}
export function unpackFile(bytes) {
  try {
    if (!bytes || bytes.length < 16 || bytes[0] !== 0x4d || bytes[1] !== 0x4c || bytes[2] !== 0x43 || bytes[3] !== 0x31) return null;
    if (bytes.byteOffset % 8) bytes = bytes.slice();
    const hl = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(4, true), head = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + hl)));
    if (head.fmt !== CLUSTER_FORMAT) return null;
    const arrays = {}, base = bytes.byteOffset + 8 + hl;
    for (const [k, d] of Object.entries(head.table)) { const T = TYPES[d.t]; if (!T || base + d.o + d.n * T.BYTES_PER_ELEMENT > bytes.byteOffset + bytes.length) return null; arrays[k] = new T(bytes.buffer, base + d.o, d.n); }
    delete head.table; return { head, arrays };
  } catch (e) { return null; }
}

/** the second half of r187's createMeshlets: the storage nodes and uniforms on top of the arrays. TSL: { vec2, storage, uniform, uniformArray } */
export function hydrateClusters(THREE, TSL, raw, geometry) {
  const { StorageBufferAttribute, Vector4 } = THREE, { vec2, storage, uniform, uniformArray } = TSL, { vertexArray, indexArray, chunkArray, stride, lods } = raw, vertexCount = raw.vertexCount, totalChunks = chunkArray.length / 8, totalTriangles = indexArray.length / 3;
  const swizzle = (node, n) => (n === 1 ? node.x : n === 2 ? node.xy : n === 3 ? node.xyz : node);
  if (geometry.boundingSphere === null) geometry.computeBoundingSphere(); if (geometry.boundingBox === null) geometry.computeBoundingBox();
  const boundingBox = geometry.boundingBox.clone(), boundingSphere = geometry.boundingSphere.clone();
  const vertexBuffer = storage(new StorageBufferAttribute(vertexArray, 4), 'vec4', vertexCount * stride).toReadOnly(), strideNode = uniform(stride, 'uint'), element = (vertex, offset) => vertexBuffer.element(vertex.mul(strideNode).add(offset));
  const chunkBuffer = storage(new StorageBufferAttribute(chunkArray, 4), 'vec4', totalChunks * 2).toReadOnly();
  const lodOffsets = LOD_TARGETS.map((t, i) => { const l = lods[i]; return l !== undefined ? new Vector4(l.triangleStart, l.numTriangles, l.chunkStart, l.error) : new Vector4(); });
  const attributes = new Map(raw.extras.map(({ name, itemSize }, e) => [name, { offset: 2 + e, itemSize }]));
  const instancedAttributes = Object.keys(geometry.attributes).filter((n) => geometry.attributes[n].isInstancedBufferAttribute === true && geometry.attributes[n].itemSize <= 4).map((n) => ({ name: n, itemSize: geometry.attributes[n].itemSize }));
  const layoutKey = raw.extras.map(({ name, itemSize }) => name + ':' + itemSize).join(',') + '|' + instancedAttributes.map(({ name, itemSize }) => name + ':' + itemSize).join(',');
  return {
    position: (v) => element(v, 0).xyz, normal: (v) => element(v, 1).xyz, uv: (v) => vec2(element(v, 0).w, element(v, 1).w), hasAttribute: (n) => attributes.has(n), attribute: (n, v) => swizzle(element(v, attributes.get(n).offset), attributes.get(n).itemSize),
    indexBuffer: storage(new StorageBufferAttribute(indexArray, 1), 'uint', totalTriangles * 3).toReadOnly(), chunkBounds: (c) => chunkBuffer.element(c.mul(2)), chunkCone: (c) => chunkBuffer.element(c.mul(2).add(1)),
    chunkArray, chunkCount: totalChunks, lodOffsets: uniformArray(lodOffsets, 'vec4'), lodOffsetValues: lodOffsets, lodTriangleEnds: lods.map((l) => l.triangleStart + l.numTriangles), lodCount: lods.length, maxChunks: lods[0].numChunks,
    instancedAttributes, vertexArray, stride, indexArray, attributeLayout: attributes, layoutKey, geometry, boundingSphere, boundingBox,
  };
}
