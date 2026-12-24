// organic/analysis.js: PRINCIPAL AND GAUSSIAN CURVATURE of a mesh at build time, per vertex, stored as attributes so a fragment reads them for free (stable under LOD, orientation and instancing; no derivative, meshlet-safe). Method: at each vertex a 2x2 shape operator S (symmetric) fitted by least squares to its one-ring: for each neighbour, the edge e and the normal change dn, both in the vertex's tangent plane, satisfy dn = S e. The eigenvalues of S are the principal curvatures k1 >= k2 (1/m; positive = convex with outward normals: a sphere of radius R gives 1/R); mean H = (k1 + k2) / 2, Gaussian K = k1 k2. One smoothing pass over the one-ring evens the noise of a coarse mesh. Attributes: 'curvature' (float, mean H, the registry's canonical name) and 'curvPrincipal' (vec2: k1, k2; Gaussian is k1 * k2 in the shader). bakeCurvature(geometry, { smooth = 1, maxK }) -> { min, max, meanAbs, ms } maxK (1/m) clamps both principal values the geometry must be indexed and welded (shared vertices), with normals shapeIndex(k1, k2) -> -1 cup, -0.5 rut, 0 saddle, 0.5 ridge, 1 cap (Koenderink) curvedness(k1, k2) -> how strongly it bends (1/m) curvatureReadNodes(T, { source }) -> { k1, k2, H, K, si, C } the shader side: the baked attribute, or the screen-space mean (utility-nodes curvatureNode) mixed by a 0..1 uniform
import { curvatureNode } from '../utility-nodes.js';

export const shapeIndex = (k1, k2) => (2 / Math.PI) * Math.atan2(k1 + k2, Math.max(k1 - k2, 0));
export const curvedness = (k1, k2) => Math.sqrt((k1 * k1 + k2 * k2) / 2);

export function bakeCurvature(g, o = {}) {
  const t0 = performance.now(), P = g.attributes.position, Nn = g.attributes.normal, I = g.index;
  if (!P || !Nn || !I) throw new Error('bakeCurvature: an indexed geometry with normals');
  const n = P.count, p = P.array, nn = Nn.array, ix = I.array;
  const ring = Array.from({ length: n }, () => new Set());
  for (let f = 0; f < ix.length; f += 3) { const a = ix[f], b = ix[f + 1], c = ix[f + 2]; ring[a].add(b).add(c); ring[b].add(a).add(c); ring[c].add(a).add(b); }
  const k1 = new Float32Array(n), k2 = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const nx = nn[i * 3], ny = nn[i * 3 + 1], nz = nn[i * 3 + 2];
    let tx = Math.abs(nx) < 0.9 ? 1 : 0, ty = Math.abs(nx) < 0.9 ? 0 : 1, tz = 0; const d = tx * nx + ty * ny; tx -= d * nx; ty -= d * ny; tz -= d * nz; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    const bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx;
    let m00 = 1e-12, m01 = 0, m11 = 1e-12, m12 = 0, m22 = 1e-12, r0 = 0, r1 = 0, r2 = 0;
    for (const j of ring[i]) {
      const ex = p[j * 3] - p[i * 3], ey = p[j * 3 + 1] - p[i * 3 + 1], ez = p[j * 3 + 2] - p[i * 3 + 2], dx = nn[j * 3] - nx, dy = nn[j * 3 + 1] - ny, dz = nn[j * 3 + 2] - nz;
      const eu = ex * tx + ey * ty + ez * tz, ev = ex * bx + ey * by + ez * bz, du = dx * tx + dy * ty + dz * tz, dv = dx * bx + dy * by + dz * bz, w = 1 / Math.max(eu * eu + ev * ev, 1e-12);
      /* rows [eu ev 0].(a b c) = du and [0 eu ev].(a b c) = dv, weighted by 1/|e|^2 (short edges and long edges count alike) */
      m00 += w * eu * eu; m01 += w * eu * ev; m11 += w * (ev * ev + eu * eu); m12 += w * eu * ev; m22 += w * ev * ev;
      r0 += w * eu * du; r1 += w * (ev * du + eu * dv); r2 += w * ev * dv;
    }
    /* the 3x3 normal equations [[m00 m01 0][m01 m11 m12][0 m12 m22]] x = r, by Cramer */
    const A = [m00, m01, 0, m01, m11, m12, 0, m12, m22], det3 = (M) => M[0] * (M[4] * M[8] - M[5] * M[7]) - M[1] * (M[3] * M[8] - M[5] * M[6]) + M[2] * (M[3] * M[7] - M[4] * M[6]);
    const det = det3(A); if (Math.abs(det) < 1e-18) continue;
    const col = (k) => { const M = A.slice(); M[k] = r0; M[3 + k] = r1; M[6 + k] = r2; return det3(M) / det; };
    const a = col(0), b = col(1), c = col(2);
    const h = (a + c) / 2, q = Math.sqrt(((a - c) / 2) ** 2 + b * b); k1[i] = h + q; k2[i] = h - q;
  }
  for (let s = 0; s < (o.smooth ?? 1); s++) {
    const a1 = k1.slice(), a2 = k2.slice();
    for (let i = 0; i < n; i++) { let s1 = a1[i] * 2, s2 = a2[i] * 2, w = 2; for (const j of ring[i]) { s1 += a1[j]; s2 += a2[j]; w++; } k1[i] = s1 / w; k2[i] = s2 / w; }
  }
  if (o.maxK > 0) for (let i = 0; i < n; i++) { k1[i] = Math.max(-o.maxK, Math.min(o.maxK, k1[i])); k2[i] = Math.max(-o.maxK, Math.min(o.maxK, k2[i])); }   /* a pole's sliver ring fits wild values */
  const H = new Float32Array(n), K2 = new Float32Array(n * 2); let lo = Infinity, hi = -Infinity, abs = 0;
  for (let i = 0; i < n; i++) { H[i] = (k1[i] + k2[i]) / 2; K2[i * 2] = k1[i]; K2[i * 2 + 1] = k2[i]; lo = Math.min(lo, H[i]); hi = Math.max(hi, H[i]); abs += Math.abs(H[i]); }
  g.setAttribute('curvature', new (g.attributes.position.constructor)(H, 1));
  g.setAttribute('curvPrincipal', new (g.attributes.position.constructor)(K2, 2));
  return { min: lo, max: hi, meanAbs: abs / n, ms: Math.round(performance.now() - t0) };
}

/* the shader side. o.source: a 0..1 uniform node (0 the baked attribute, 1 the screen-space fallback for a mesh that has none); o.baked: another node for the baked pair. Positive = convex. */
export function curvatureReadNodes(T, o = {}) {
  const { float, attribute, mix, atan, sqrt, max, vec2 } = T;
  const baked = o.baked ?? attribute('curvPrincipal', 'vec2'), scr = curvatureNode(T, {}).k, src = o.source ?? float(0);
  const kk = mix(baked, vec2(scr, scr), src).toVar();
  const k1 = kk.x, k2 = kk.y;
  const H = k1.add(k2).mul(0.5).toVar(), K = k1.mul(k2);
  const si = atan(k1.add(k2), max(k1.sub(k2), float(1e-4))).mul(2 / Math.PI).toVar();
  const C = sqrt(k1.mul(k1).add(k2.mul(k2)).mul(0.5)).toVar();
  return { k1, k2, H, K, si, C };
}
