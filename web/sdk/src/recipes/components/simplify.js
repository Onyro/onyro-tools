// simplify.js: FACE REDUCTION for any indexed mesh of field-ops' shape. Pure JS, no three.js, no package: our own quadric edge collapse (Garland and Heckbert 1997, half-edge form, the passes of meshoptimizer's simplifier). simplifyMesh(m, { error, attrs, normalDot, passes }) -> a new mesh with every per-vertex array of m carried (pos, nrm, u, v, shade, web, xs, tag...), idx, tris, verts, reduced { from, to } error: metres; a vertex is folded into a neighbour only when the area-weighted mean squared distance of the merged surface from its planes stays under error^2, and its own faces' planes lie within 1.5 x error of where it goes, so the silhouette moves by about `error` at most attrs: { name: tolerance }: a fold is refused when the two vertices differ by more in that attribute (the warm share u, the depth v, the crevice shade, the lace's web), so colour ramps, the cut rim's holes and the crevice shading keep their shape Borders (an edge with one face) and non-manifold edges are held, faces never flip (normalDot) and never thin to slivers; the kept vertex keeps its own position, normal and attributes. FACE_TOL: the tiers' geometric tolerance (m): From the screen: the near tier draws a tree once its bound passes 420 px (coral/members.js MID_PX), so 2 mm is under half a pixel for a 2.4 m tree from about 600 px; each coarser tier doubles it.

export const FACE_TOL = [0.002, 0.004, 0.008, 0.016];
/* setFaceTol([near, mid, far, farthest]) */
export const setFaceTol = (t) => { t.forEach((x, i) => { if (x > 0 && i < FACE_TOL.length) FACE_TOL[i] = x; }); };
/* the switch a tool flips to build the old, unreduced meshes beside the new */
export const FACES = { reduce: true };
export const faceTol = (lod = 0) => FACE_TOL[Math.max(0, Math.min(3, lod | 0))];
const ARRAYS = ['nrm', 'u', 'v', 'shade', 'web', 'xs', 'tag', 'uv'];

export function simplifyMesh(m, o = {}) {
  const err = Math.max(0, o.error ?? 0), nv = m?.pos ? m.pos.length / 3 : 0, nt0 = m?.idx ? m.idx.length / 3 : 0;
  if (!(err > 0) || nt0 < 8) return m;
  const P = m.pos, idx = Uint32Array.from(m.idx), err2 = err * err, local = err * 1.5, ndot = o.normalDot ?? 0.25, attrs = Object.entries(o.attrs ?? {}).filter(([k]) => m[k]?.length === nv);
  const AV = attrs.map(([k]) => m[k]), AT = attrs.map(([, t]) => t), AN = attrs.length;
  // the quadrics: per vertex the area-weighted sum of its faces' planes (10 terms) and the area
  const Q = new Float64Array(nv * 10), A = new Float64Array(nv);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2], ax = P[3 * a], ay = P[3 * a + 1], az = P[3 * a + 2];
    const ux = P[3 * b] - ax, uy = P[3 * b + 1] - ay, uz = P[3 * b + 2] - az, vx = P[3 * c] - ax, vy = P[3 * c + 1] - ay, vz = P[3 * c + 2] - az;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-20) continue;
    const w = l * 0.5; nx /= l; ny /= l; nz /= l; const d = -(nx * ax + ny * ay + nz * az);
    for (const v of [a, b, c]) { const q = v * 10; Q[q] += w * nx * nx; Q[q + 1] += w * nx * ny; Q[q + 2] += w * nx * nz; Q[q + 3] += w * nx * d; Q[q + 4] += w * ny * ny; Q[q + 5] += w * ny * nz; Q[q + 6] += w * ny * d; Q[q + 7] += w * nz * nz; Q[q + 8] += w * nz * d; Q[q + 9] += w * d * d; A[v] += w; }
  }
  const qAt = (a, b, x, y, z) => { const p = a * 10, q = b * 10;
    return (Q[p] + Q[q]) * x * x + 2 * (Q[p + 1] + Q[q + 1]) * x * y + 2 * (Q[p + 2] + Q[q + 2]) * x * z + 2 * (Q[p + 3] + Q[q + 3]) * x + (Q[p + 4] + Q[q + 4]) * y * y + 2 * (Q[p + 5] + Q[q + 5]) * y * z
      + 2 * (Q[p + 6] + Q[q + 6]) * y + (Q[p + 7] + Q[q + 7]) * z * z + 2 * (Q[p + 8] + Q[q + 8]) * z + Q[p + 9] + Q[q + 9]; };
  const remap = new Int32Array(nv); for (let i = 0; i < nv; i++) remap[i] = i;
  let nt = nt0; const passes = o.passes ?? 14;
  for (let pass = 0; pass < passes; pass++) {
    // the faces round every vertex (CSR) and the edges' face counts (borders and non-manifold edges hold their vertices)
    const deg = new Int32Array(nv + 1); for (let t = 0; t < nt * 3; t++) deg[idx[t] + 1]++;
    for (let i = 0; i < nv; i++) deg[i + 1] += deg[i];
    const fill = deg.slice(0, nv), VF = new Int32Array(nt * 3); for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) VF[fill[idx[3 * t + k]]++] = t;
    // an edge a-b is interior when exactly two of a's faces hold b (counted per vertex with a stamp, no map)
    const lock = new Uint8Array(nv), cnt = new Int32Array(nv), stamp = new Int32Array(nv).fill(-1);
    for (let a = 0; a < nv; a++) {
      for (let f = deg[a]; f < deg[a + 1]; f++) { const t = VF[f]; for (let k = 0; k < 3; k++) { const b = idx[3 * t + k]; if (b === a) continue; if (stamp[b] !== a) { stamp[b] = a; cnt[b] = 0; } cnt[b]++; } }
      for (let f = deg[a]; f < deg[a + 1] && !lock[a]; f++) { const t = VF[f]; for (let k = 0; k < 3; k++) { const b = idx[3 * t + k]; if (b !== a && cnt[b] !== 2) { lock[a] = 1; lock[b] = 1; break; } } }
    }
    // every free vertex's cheapest neighbour to fold into
    const cand = [];
    for (let a = 0; a < nv; a++) {
      if (lock[a] || deg[a + 1] === deg[a] || !(A[a] > 0)) continue; let best = -1, bc = Infinity;
      for (let f = deg[a]; f < deg[a + 1]; f++) { const t = VF[f]; for (let k = 0; k < 3; k++) { const b = idx[3 * t + k]; if (b === a) continue;
        let ok = true; for (let k = 0; k < AN; k++) if (Math.abs(AV[k][a] - AV[k][b]) > AT[k]) { ok = false; break; } if (!ok) continue;
        const c = qAt(a, b, P[3 * b], P[3 * b + 1], P[3 * b + 2]) / (A[a] + A[b]); if (c < bc) { bc = c; best = b; } } }
      if (best >= 0 && bc <= err2) cand.push(bc, a, best);
    }
    if (!cand.length) break;
    const order = Array.from({ length: cand.length / 3 }, (_, i) => i).sort((x, y) => cand[3 * x] - cand[3 * y]), touched = new Uint8Array(nv), mark = new Int32Array(nv).fill(-1); let done = 0;
    for (const ci of order) {
      const a = cand[3 * ci + 1], b = cand[3 * ci + 2]; if (touched[a] || touched[b]) continue;
      // the link condition: a and b share exactly the two neighbours across their edge, or the fold would pinch the surface into a fin (two faces on the same three corners)
      for (let f = deg[a]; f < deg[a + 1]; f++) { const t = VF[f]; for (let k = 0; k < 3; k++) mark[remap[idx[3 * t + k]]] = ci; }
      let shared = 0; for (let f = deg[b]; f < deg[b + 1]; f++) { const t = VF[f]; for (let k = 0; k < 3; k++) { const v = remap[idx[3 * t + k]]; if (v !== a && v !== b && mark[v] === ci) { mark[v] = -2 - ci; shared++; } } }
      if (shared !== 2 || (deg[a + 1] - deg[a] <= 3 && deg[b + 1] - deg[b] <= 3)) continue;   /* and never a tetrahedron's last fold (a bead would become two faces back to back) */
      const bx = P[3 * b], by = P[3 * b + 1], bz = P[3 * b + 2]; let ok = true;
      for (let f = deg[a]; f < deg[a + 1] && ok; f++) {
        const t = VF[f], i0 = remap[idx[3 * t]], i1 = remap[idx[3 * t + 1]], i2 = remap[idx[3 * t + 2]]; if (i0 === b || i1 === b || i2 === b || i0 === i1 || i1 === i2 || i0 === i2) continue;   /* corners through this pass's folds */
        // the face turned so a comes first: (a, c, d); old normal (c - a) x (d - a), new (c - b) x (d - b)
        const c = i0 === a ? i1 : i1 === a ? i2 : i0, d = i0 === a ? i2 : i1 === a ? i0 : i1, ax = P[3 * a], ay = P[3 * a + 1], az = P[3 * a + 2];
        const cx = P[3 * c], cy = P[3 * c + 1], cz = P[3 * c + 2], dx = P[3 * d], dy = P[3 * d + 1], dz = P[3 * d + 2];
        let ux = cx - ax, uy = cy - ay, uz = cz - az, vx = dx - ax, vy = dy - ay, vz = dz - az; const n0x = uy * vz - uz * vy, n0y = uz * vx - ux * vz, n0z = ux * vy - uy * vx, l0 = Math.hypot(n0x, n0y, n0z);
        ux = cx - bx; uy = cy - by; uz = cz - bz; vx = dx - bx; vy = dy - by; vz = dz - bz; const n1x = uy * vz - uz * vy, n1y = uz * vx - ux * vz, n1z = ux * vy - uy * vx, l1 = Math.hypot(n1x, n1y, n1z);
        if (l0 < 1e-20) continue; if (l1 < 1e-20) { ok = false; break; }
        if ((n0x * n1x + n0y * n1y + n0z * n1z) / (l0 * l1) < ndot) { ok = false; break; }
        // the old face's plane: where b stands must lie near it (the local bound), and the new face must not thin to a sliver (its area against its longest edge squared)
        if (Math.abs((n0x * (bx - ax) + n0y * (by - ay) + n0z * (bz - az)) / l0) > local) { ok = false; break; }
        const e = Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz, (dx - cx) ** 2 + (dy - cy) ** 2 + (dz - cz) ** 2); if (l1 * 0.5 < e * 0.02) { ok = false; break; }
        // no face twice: if b already has a face on c and d, the fold would lay a second face on it (a fin)
        for (let g = deg[b]; g < deg[b + 1] && ok; g++) { const s = VF[g], j0 = remap[idx[3 * s]], j1 = remap[idx[3 * s + 1]], j2 = remap[idx[3 * s + 2]]; if ((j0 === c || j1 === c || j2 === c) && (j0 === d || j1 === d || j2 === d)) ok = false; }
        if (!ok) break;
      }
      if (!ok) continue;
      remap[a] = b; for (let k = 0; k < 10; k++) Q[b * 10 + k] += Q[a * 10 + k]; A[b] += A[a]; done++;
      touched[a] = touched[b] = 1;
    }
    // the folds applied: faces that lost a corner go
    let w = 0; for (let t = 0; t < nt; t++) { const a = remap[idx[3 * t]], b = remap[idx[3 * t + 1]], c = remap[idx[3 * t + 2]]; if (a === b || b === c || a === c) continue; idx[w++] = a; idx[w++] = b; idx[w++] = c; }
    nt = w / 3; for (let i = 0; i < nv; i++) if (remap[i] !== i) remap[i] = i;
    if (done < Math.max(16, nv * 0.004)) break;
  }
  // the kept vertices, compacted
  const keep = new Int32Array(nv).fill(-1); let n = 0; for (let t = 0; t < nt * 3; t++) if (keep[idx[t]] < 0) keep[idx[t]] = n++;
  const out = { ...m, idx: new Uint32Array(nt * 3), tris: nt, verts: n, reduced: { from: nt0, to: nt } }; for (let t = 0; t < nt * 3; t++) out.idx[t] = keep[idx[t]];
  const pack = (src, k) => { const D = new src.constructor(n * k); for (let i = 0; i < nv; i++) { const j = keep[i]; if (j < 0) continue; for (let c = 0; c < k; c++) D[j * k + c] = src[i * k + c]; } return D; };
  out.pos = pack(P, 3); for (const key of ARRAYS) if (m[key]?.length) { const k = m[key].length / nv; if (Number.isInteger(k)) out[key] = pack(m[key], k); }
  return out;
}

/*
 * A LEVEL'S TRIANGLE CAP: the named parts of a bundle (field-ops meshes) folded with a growing error, the colour
 * tolerances relaxed a little each pass, until their triangles plus `fixed` (parts left alone, the crown cards) are under cap; at most 10 passes. Mutates M's parts, returns { from, to, passes, error, ms }.
 */
export function capTris(M, cap, { parts = ['field', 'tubes', 'canopy'], fixed = ['cards'], error0 = FACE_TOL[0] } = {}) {
  const P = parts.filter((k) => M[k]?.idx?.length), tri = () => P.reduce((s, k) => s + M[k].idx.length / 3, 0) + fixed.reduce((s, k) => s + (M[k]?.idx?.length ?? 0) / 3, 0), from = tri(), t0 = (typeof performance !== 'undefined' ? performance : Date).now();
  let e = error0, k = 1, n = 0, free = false;   /* free: once the colour tolerances stop the folds (a pass under 1 %), they are dropped and faces may turn further (normalDot 0) */
  while (tri() > cap && n < 12) { n++; const was = tri(); for (const p of P) M[p] = simplifyMesh(M[p], { error: e, normalDot: free ? 0 : 0.25, attrs: free ? {} : { u: 0.06 * k, v: 0.06 * k, shade: 0.12 * k, web: 0.12 * k } }); e *= 1.7; k *= 1.35; if (tri() > was * 0.99 && n > 2) { if (free) break; free = true; } }
  return { from, to: tri(), passes: n, free, error: +(n ? e / 1.7 : 0).toFixed(4), ms: Math.round((typeof performance !== 'undefined' ? performance : Date).now() - t0) };
}
