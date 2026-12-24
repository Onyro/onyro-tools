// displace.js: a height field moves any mesh along its welded normal. P' = P + N_weld * h(P) * amount, in the vertex stage (material.positionNode), on any mesh prepared by prepare.js; UV-free, crack-free across seams (the copies of a seam vertex share P and N_weld, so they move as one). The normal is rebuilt from two more field evaluations along the procedural tangent frame and written into normalLocal, so stock lighting just works. Any field of the contract with a scalar value serves: field.noise.*, loom.<name>@N; its live params stay uniforms. normalDisplacement(ref, { amount = 0.05, eps = 0.01, normalAttr = 'weldNormal', base = positionGeometry, normal = null }) -> { positionNode, normal (varying, fragment side), height (varying), F (fieldNode: F.set(params) -> { rebuild }), amount (uniform) } displaceArrays(prepared, positions, ref, { amount }) the JS twin: displaced render positions (Float32Array), the field read at each welded vertex once displaceStats(prepared, positions, index, displaced) proof B's numbers: outward share, flipped triangles (smooth faces, creases, slivers), seam cracks, tangent orthogonality A crease or a triangle smaller than the amount, whose welded normals fan apart, folds under an even offset; each vertex is capped at its reach (min of its triangles' exact fold distance), CPU twin and vertex stage alike (attribute reach, o.reachAttr = null turns it off): proof B asks 0 flips on smooth faces; creases, fins and slivers are held by the reach cap (prepare.js vertexReach, exact and field-free): 0 flips at any amount.
import * as T from 'three/tsl';
import { fieldNode } from '../field-tsl.js';
import { getField, resolveParams } from '../field.js';

export function normalDisplacement(ref, o = {}) {
  const amount = T.uniform(o.amount ?? 0.05), eps = o.eps ?? 0.01, vN = T.varyingProperty('vec3', 'loomDispN'), vH = T.varyingProperty('float', 'loomDispH');
  const base = o.base ?? T.positionGeometry, N0 = o.normal ?? T.normalize(T.attribute(o.normalAttr ?? 'weldNormal', 'vec3'));
  const reachNode = o.reachAttr === null ? null : T.attribute(o.reachAttr ?? 'reach', 'float'), P = T.vec3(base), F = fieldNode(ref, { p: P }), nodes = {};
  for (const [k, s] of Object.entries(F.def.params)) nodes[k] = s.type === 'vec3' ? T.vec3(...F.uniforms[k]) : s.live ? F.uniforms[k] : F.params[k];
  const at = (q) => F.def.tsl({ T, p: q, params: nodes });   /* the same field and the same uniforms at another point */
  const positionNode = T.Fn(() => {
    const N = T.vec3(N0).toVar();
    const ref0 = T.select(T.abs(N.y).lessThan(0.99), T.vec3(0, 1, 0), T.vec3(1, 0, 0)), Tn = T.normalize(T.cross(ref0, N)).toVar(), Bn = T.cross(N, Tn).toVar();
    const rch = reachNode ? T.float(reachNode).toVar() : null, cap = (v) => (rch ? T.min(v, rch) : v);
    const h0 = cap(T.float(F.node).mul(amount)).toVar(), PT = P.add(Tn.mul(eps)).toVar(), PB = P.add(Bn.mul(eps)).toVar();
    const hT = cap(T.float(at(PT)).mul(amount)), hB = cap(T.float(at(PB)).mul(amount));
    const P0 = P.add(N.mul(h0)).toVar(), n = T.normalize(T.cross(PT.add(N.mul(hT)).sub(P0), PB.add(N.mul(hB)).sub(P0))).toVar();
    vN.assign(n); vH.assign(h0); T.normalLocal.assign(n);
    return P0;
  })();
  return { positionNode, normal: vN, height: vH, F, amount };
}

export function displaceArrays(prepared, positions, ref, o = {}) {
  const G = prepared.graph, def = typeof ref === 'string' ? getField(ref) : ref?.tsl ? ref : getField(ref?.field), params = resolveParams(def, ref?.params ?? {}), amt = o.amount ?? 0.05;
  const h = new Float64Array(G.count), reach = o.reach === false ? null : G.reach;   /* G.reach: vertexReach per welded vertex (prepareArrays) */
  for (let i = 0; i < G.count; i++) h[i] = def.js({ p: [G.positions[i * 3], G.positions[i * 3 + 1], G.positions[i * 3 + 2]], params }) * amt;
  if (reach) for (let i = 0; i < G.count; i++) h[i] = Math.min(h[i], reach[i]);
  const out = new Float32Array(positions.length);
  for (let i = 0; i < G.remap.length; i++) { const w = G.remap[i]; for (let a = 0; a < 3; a++) out[i * 3 + a] = G.positions[w * 3 + a] + G.normals[w * 3 + a] * h[w]; }
  return out;
}

const faceN = (P, a, b, c) => { const e1 = [P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2]], e2 = [P[c * 3] - P[a * 3], P[c * 3 + 1] - P[a * 3 + 1], P[c * 3 + 2] - P[a * 3 + 2]]; return [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; };
export function displaceStats(prepared, renderPositions, index, displaced, tangents = null, normals = null) {
  const G = prepared.graph, nv = renderPositions.length / 3, positions = new Float32Array(renderPositions.length);   /* flips are judged against the welded surface (the seam copies a weld merges can sit up to its eps apart, and that gap alone collapses a sliver: not a displacement fold) */
  for (let i = 0; i < nv; i++) for (let a = 0; a < 3; a++) positions[i * 3 + a] = G.positions[G.remap[i] * 3 + a];
  const tri = index ?? Uint32Array.from({ length: nv }, (_, i) => i);
  let outward = 0, still = 0, inward = 0;
  for (let i = 0; i < nv; i++) {
    const w = G.remap[i]; let d = 0; for (let a = 0; a < 3; a++) d += (displaced[i * 3 + a] - positions[i * 3 + a]) * G.normals[w * 3 + a];
    if (d > 0) outward++; else if (d === 0) still++; else inward++;
  }
  /* a flip is counted on a smooth face (its three welded normals within about 25 degrees of it), on a crease, or on a sliver (its smallest height under 1% of the mean edge: any
     spread of its normals folds it, whatever the field) */
  let flips = 0, faces = 0, creaseFlips = 0, sliverFlips = 0; const sliver = 0.01 * G.meanEdge;
  for (let t = 0; t + 2 < tri.length; t += 3) {
    const n0 = faceN(positions, tri[t], tri[t + 1], tri[t + 2]), l = Math.hypot(...n0); if (l < 1e-14) continue; faces++;
    const n1 = faceN(displaced, tri[t], tri[t + 1], tri[t + 2]); if (n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2] > 0) continue;
    const P_ = positions, longest = Math.max(...[[0, 1], [1, 2], [2, 0]].map(([x, y]) => { const a = tri[t + x], b = tri[t + y]; return Math.hypot(P_[a * 3] - P_[b * 3], P_[a * 3 + 1] - P_[b * 3 + 1], P_[a * 3 + 2] - P_[b * 3 + 2]); }));
    if (l / longest < sliver) { sliverFlips++; continue; }
    let md = 1; for (let e = 0; e < 3; e++) { const w = G.remap[tri[t + e]]; md = Math.min(md, (n0[0] * G.normals[w * 3] + n0[1] * G.normals[w * 3 + 1] + n0[2] * G.normals[w * 3 + 2]) / l); }
    if (md < 0.9) creaseFlips++; else flips++;
  }
  const first = new Int32Array(G.count).fill(-1); let seamVerts = 0, crack = 0;
  for (let i = 0; i < nv; i++) {
    const w = G.remap[i]; if (first[w] < 0) { first[w] = i; continue; } seamVerts++;
    const j = first[w]; crack = Math.max(crack, Math.hypot(displaced[i * 3] - displaced[j * 3], displaced[i * 3 + 1] - displaced[j * 3 + 1], displaced[i * 3 + 2] - displaced[j * 3 + 2]));
  }
  let ortho = 0; if (tangents && normals) for (let i = 0; i < normals.length / 3; i++) ortho = Math.max(ortho, Math.abs(tangents[i * 4] * normals[i * 3] + tangents[i * 4 + 1] * normals[i * 3 + 1] + tangents[i * 4 + 2] * normals[i * 3 + 2]));
  return { vertices: nv, welded: G.count, outward: outward / nv, still, inward, faces, flips, creaseFlips, sliverFlips, allFlips: flips + creaseFlips + sliverFlips, seamVerts, crack, tangentDot: ortho };
}
