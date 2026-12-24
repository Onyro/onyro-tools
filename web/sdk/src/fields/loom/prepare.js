// prepare.js: any triangle mesh as a surface a field can move. Welding by position collapses the copies a UV seam or a hard edge makes into one surface vertex, so a value on a seam is ONE value and the surface stays shut when it moves. UV-free: nothing here reads uv. buildSurfaceGraph(positions, index, eps = 1e-5) { count, positions, normals (area-weighted, unit), offsets, neighbors (CSR), remap (render -> welded), maxDegree, meanEdge } vertexCurvature(G) signed mean curvature per welded vertex (1/m): +1/R on a sphere, + on ridges, - in cavities toRenderVertices(G, values, itemSize = 1) a per-welded-vertex array scattered back to the render vertices proceduralTangents(normals) t = normalize(up x n) (x axis near the poles), w = +1: an orthogonal frame with no uv vertexReach(G, index, margin) the farthest a welded vertex may move along its normal before any triangle around it folds (m, exact, field-free); 1e9 when nothing limits it prepareArrays(positions, index, o) { graph, weld, weldNormal, curvature, reach, tangent } as typed arrays (Node and workers) prepareGeometry(geometry, o) the same written onto a three.js BufferGeometry as attributes weld, weldNormal, curvature, tangent (cached in userData) Attribute names weld and tangent wait on the registry's owner (reconcile step 0); they are geometry attributes, not field reads.
export function buildSurfaceGraph(positions, index, eps = 1e-5) {
  const nv = positions.length / 3, remap = new Uint32Array(nv), keyMap = new Map(), wp = [], q = (x) => Math.round(x / eps);
  for (let i = 0; i < nv; i++) {
    const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2], key = q(x) + ',' + q(y) + ',' + q(z);
    let id = keyMap.get(key);
    if (id === undefined) { id = wp.length / 3; keyMap.set(key, id); wp.push(x, y, z); }
    remap[i] = id;
  }
  const count = wp.length / 3, P = new Float32Array(wp), N = new Float64Array(count * 3), tri = index ?? Uint32Array.from({ length: nv }, (_, i) => i);
  const adj = Array.from({ length: count }, () => new Set());
  for (let t = 0; t + 2 < tri.length; t += 3) {
    const a = remap[tri[t]], b = remap[tri[t + 1]], c = remap[tri[t + 2]];
    if (a === b || b === c || a === c) continue;
    adj[a].add(b); adj[a].add(c); adj[b].add(a); adj[b].add(c); adj[c].add(a); adj[c].add(b);
    const e1x = P[b * 3] - P[a * 3], e1y = P[b * 3 + 1] - P[a * 3 + 1], e1z = P[b * 3 + 2] - P[a * 3 + 2], e2x = P[c * 3] - P[a * 3], e2y = P[c * 3 + 1] - P[a * 3 + 1], e2z = P[c * 3 + 2] - P[a * 3 + 2];
    const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;   /* |n| = twice the area */
    for (const v of [a, b, c]) { N[v * 3] += nx; N[v * 3 + 1] += ny; N[v * 3 + 2] += nz; }
  }
  const normals = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) { const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; normals[i * 3] = N[i * 3] / l; normals[i * 3 + 1] = N[i * 3 + 1] / l; normals[i * 3 + 2] = N[i * 3 + 2] / l; }
  const offsets = new Uint32Array(count + 1); let total = 0, maxDegree = 0, edgeSum = 0;
  for (let i = 0; i < count; i++) { offsets[i] = total; total += adj[i].size; maxDegree = Math.max(maxDegree, adj[i].size); }
  offsets[count] = total;
  const neighbors = new Uint32Array(total);
  for (let i = 0; i < count; i++) {
    let k = offsets[i];
    for (const j of [...adj[i]].sort((x, y) => x - y)) { neighbors[k++] = j; edgeSum += Math.hypot(P[j * 3] - P[i * 3], P[j * 3 + 1] - P[i * 3 + 1], P[j * 3 + 2] - P[i * 3 + 2]); }
  }
  return { count, positions: P, normals, offsets, neighbors, remap, maxDegree, meanEdge: edgeSum / Math.max(total, 1) };
}

export function vertexCurvature(G, smooth = 1) {
  let out = new Float32Array(G.count); const P = G.positions, Nn = G.normals;
  for (let i = 0; i < G.count; i++) {
    const a = G.offsets[i], b = G.offsets[i + 1], deg = b - a; if (!deg) continue;
    let lx = 0, ly = 0, lz = 0, e2 = 0;
    for (let k = a; k < b; k++) { const j = G.neighbors[k], dx = P[j * 3] - P[i * 3], dy = P[j * 3 + 1] - P[i * 3 + 1], dz = P[j * 3 + 2] - P[i * 3 + 2]; lx += dx; ly += dy; lz += dz; e2 += dx * dx + dy * dy + dz * dz; }
    lx /= deg; ly /= deg; lz /= deg; e2 /= deg;
    out[i] = (-2 * (lx * Nn[i * 3] + ly * Nn[i * 3 + 1] + lz * Nn[i * 3 + 2])) / e2;
  }
  for (let s = 0; s < smooth; s++) {   /* one umbrella pass removes single-vertex noise */
    const o2 = new Float32Array(G.count);
    for (let i = 0; i < G.count; i++) { let acc = out[i], n = 1; for (let e = G.offsets[i]; e < G.offsets[i + 1]; e++) { acc += out[G.neighbors[e]]; n++; } o2[i] = acc / n; }
    out = o2;
  }
  return out;
}

/*
 * Reach: the farthest each welded vertex may move along its welded normal before ANY triangle around it folds, whatever the height field. A triangle with
 * vertices moved d_a, d_b, d_c is multi-affine in the three distances (the d_k squared terms cross a normal with itself: 0), so its facing n(d).n0 stays positive on the
 * box [0,t]^3 exactly when it does at the 8 corners; along a corner (d = t c) it is the quadratic |n0|^2 + A t + B t^2, and its first crossing of margin*|n0|^2 is the
 * triangle's t. A vertex is capped at the smallest t of its triangles (so each triangle's three distances are all under its t): 0 flips by construction, creases, fins and
 * slivers included; flat, convex and gently curved skin is not capped at any usual amount. margin keeps a triangle's facing above that share of its own area.
 */
export function vertexReach(G, index = null, margin = 0.05) {
  const P = G.positions, Nn = G.normals, out = new Float32Array(G.count).fill(1e9), nv = G.remap.length, tri = index ?? Uint32Array.from({ length: nv }, (_, i) => i);
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const pt = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], nm = (i) => [Nn[i * 3], Nn[i * 3 + 1], Nn[i * 3 + 2]];
  for (let t = 0; t + 2 < tri.length; t += 3) {
    const ia = G.remap[tri[t]], ib = G.remap[tri[t + 1]], ic = G.remap[tri[t + 2]]; if (ia === ib || ib === ic || ia === ic) continue;
    const pa = pt(ia), e1 = sub(pt(ib), pa), e2 = sub(pt(ic), pa), n0 = cr(e1, e2), q = dt(n0, n0); if (q < 1e-18) continue;
    const na = nm(ia), nb = nm(ib), nc = nm(ic); let best = 1e9;
    for (let c = 1; c < 8; c++) {
      const ca = c & 1, cb = (c >> 1) & 1, cc = (c >> 2) & 1, u = [cb * nb[0] - ca * na[0], cb * nb[1] - ca * na[1], cb * nb[2] - ca * na[2]], v = [cc * nc[0] - ca * na[0], cc * nc[1] - ca * na[1], cc * nc[2] - ca * na[2]];
      const w1 = cr(u, e2), w2 = cr(e1, v), A = dt(n0, [w1[0] + w2[0], w1[1] + w2[1], w1[2] + w2[2]]), B = dt(n0, cr(u, v)), C = (1 - margin) * q;   /* B t^2 + A t + C = 0 */
      let r = 1e9;
      if (Math.abs(B) < 1e-14 * q) { if (A < 0) r = -C / A; }
      else { const D = A * A - 4 * B * C; if (D >= 0) { const sq = Math.sqrt(D), r1 = (-A - sq) / (2 * B), r2 = (-A + sq) / (2 * B); if (r1 > 0) r = r1; if (r2 > 0 && r2 < r) r = r2; } }
      if (r < best) best = r;
    }
    if (best < out[ia]) out[ia] = best; if (best < out[ib]) out[ib] = best; if (best < out[ic]) out[ic] = best;
  }
  return out;
}

export function toRenderVertices(G, values, itemSize = 1) {
  const out = new Float32Array(G.remap.length * itemSize);
  for (let i = 0; i < G.remap.length; i++) for (let c = 0; c < itemSize; c++) out[i * itemSize + c] = values[G.remap[i] * itemSize + c];
  return out;
}

export function proceduralTangents(n) {
  const count = n.length / 3, t = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const nx = n[i * 3], ny = n[i * 3 + 1], nz = n[i * 3 + 2], polar = Math.abs(ny) > 0.99, rx = polar ? 1 : 0, ry = polar ? 0 : 1;
    let tx = ry * nz, ty = -rx * nz, tz = rx * ny - ry * nx;   /* r x n with r = (rx, ry, 0) */
    const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
    const d = tx * nx + ty * ny + tz * nz; tx -= d * nx; ty -= d * ny; tz -= d * nz; const l2 = Math.hypot(tx, ty, tz) || 1;   /* one Gram-Schmidt pass: orthogonal to the f32 normal */
    t[i * 4] = tx / l2; t[i * 4 + 1] = ty / l2; t[i * 4 + 2] = tz / l2; t[i * 4 + 3] = 1;
  }
  return t;
}

export function prepareArrays(positions, index, o = {}) {
  const graph = buildSurfaceGraph(positions, index, o.weldEps ?? 1e-5), weldNormal = toRenderVertices(graph, graph.normals, 3);
  graph.reach = vertexReach(graph, index, o.reachMargin ?? 0.05);
  return { graph, weld: Float32Array.from(graph.remap), weldNormal, curvature: toRenderVertices(graph, vertexCurvature(graph, o.curvatureSmooth ?? 1)), reach: toRenderVertices(graph, graph.reach), tangent: proceduralTangents(weldNormal) };
}

export function prepareGeometry(geometry, o = {}) {
  if (geometry.userData?.loomPrepared) return geometry.userData.loomPrepared;
  const A = geometry.attributes.position; if (!A?.isBufferAttribute || A.isInterleavedBufferAttribute || !(A.array instanceof Float32Array) || A.itemSize !== 3) throw new Error('prepareGeometry: needs a plain float position attribute');
  const BA = A.constructor, pos = A.array;   /* BufferAttribute or Float32BufferAttribute: both take a Float32Array as it is */
  const r = prepareArrays(pos, geometry.index ? geometry.index.array : null, o);
  geometry.setAttribute('weld', new BA(r.weld, 1)); geometry.setAttribute('weldNormal', new BA(r.weldNormal, 3));
  geometry.setAttribute('curvature', new BA(r.curvature, 1)); geometry.setAttribute('reach', new BA(r.reach, 1)); geometry.setAttribute('tangent', new BA(r.tangent, 4));
  geometry.userData.loomPrepared = { graph: r.graph };
  return geometry.userData.loomPrepared;
}
