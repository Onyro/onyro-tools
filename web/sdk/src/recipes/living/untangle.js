// living/untangle.js: THE LAST LOOK AT A SHEET: a ruffled, bent, torn blade can still catch itself in a place or two. This finds the triangles of a closed skin that pass through others of the same skin (growth/diffgrowth.js counts them; here their numbers are needed), and slab() then eases the middle surface and thins it there, a round or two, until none is left. A clean sheet pays one pass. crossed(P, I) -> [triangle ids] P positions (flat), I indices; triangles that share a vertex are neighbours, not crossings
const seg = (P, p, q, a, b, c, eps) => {
  const ox = P[p], oy = P[p + 1], oz = P[p + 2], dx = P[q] - ox, dy = P[q + 1] - oy, dz = P[q + 2] - oz, e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2], e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2];
  const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x, det = e1x * hx + e1y * hy + e1z * hz; if (Math.abs(det) < 1e-24) return false; const f = 1 / det, sx = ox - P[a], sy = oy - P[a + 1], sz = oz - P[a + 2], u = f * (sx * hx + sy * hy + sz * hz); if (u < eps || u > 1 - eps) return false;
  const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = f * (dx * qx + dy * qy + dz * qz); if (v < eps || u + v > 1 - eps) return false; const t = f * (e2x * qx + e2y * qy + e2z * qz); return t > eps && t < 1 - eps;
};
export function crossed(P, I, eps) { const it = crossedSteps(P, I, eps); let r = it.next(); while (!r.done) r = it.next(); return r.value; }
export function* crossedSteps(P, I, eps = 1e-4) {
  const nt = I.length / 3, B = new Float32Array(nt * 6); let ext = 0;
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) { const x = P[I[t * 3] * 3 + k], y = P[I[t * 3 + 1] * 3 + k], z = P[I[t * 3 + 2] * 3 + k], lo = Math.min(x, y, z), hi = Math.max(x, y, z); B[t * 6 + k] = lo; B[t * 6 + 3 + k] = hi; ext += hi - lo; }
  const h = Math.max(1e-9, (ext / (nt * 3)) * 1.6); let size = 1; while (size < nt * 2) size <<= 1; const head = new Int32Array(size).fill(-1), next = [], item = [], key = (x, y, z) => ((Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) >>> 0) & (size - 1), hit = new Uint8Array(nt), seen = new Int32Array(nt).fill(-1);
  /* each triangle's own plane: two triangles can only cross where each has corners on both sides of the other's, which settles nearly every pair at once */
  const N = new Float64Array(nt * 4); for (let t = 0; t < nt; t++) { const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; N[t * 4] = x; N[t * 4 + 1] = y; N[t * 4 + 2] = z; N[t * 4 + 3] = -(x * P[a] + y * P[a + 1] + z * P[a + 2]); }
  const clear = (t, p, q, r) => { const x = N[t * 4], y = N[t * 4 + 1], z = N[t * 4 + 2], w = N[t * 4 + 3], a = x * P[p] + y * P[p + 1] + z * P[p + 2] + w, b = x * P[q] + y * P[q + 1] + z * P[q + 2] + w; if (a * b <= 0) return false; return a * (x * P[r] + y * P[r + 1] + z * P[r + 2] + w) > 0; };
  for (let t = 0; t < nt; t++) {
    if ((t & 1023) === 1023) yield;
    const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2], x0 = Math.floor(B[t * 6] / h), x1 = Math.floor(B[t * 6 + 3] / h), y0 = Math.floor(B[t * 6 + 1] / h), y1 = Math.floor(B[t * 6 + 4] / h), z0 = Math.floor(B[t * 6 + 2] / h), z1 = Math.floor(B[t * 6 + 5] / h);
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const k = key(x, y, z);
      for (let e = head[k]; e >= 0; e = next[e]) { const u = item[e]; if (u === t || seen[u] === t) continue; seen[u] = t; if (B[u * 6] > B[t * 6 + 3] || B[u * 6 + 3] < B[t * 6] || B[u * 6 + 1] > B[t * 6 + 4] || B[u * 6 + 4] < B[t * 6 + 1] || B[u * 6 + 2] > B[t * 6 + 5] || B[u * 6 + 5] < B[t * 6 + 2]) continue;
        const d = I[u * 3], f = I[u * 3 + 1], g = I[u * 3 + 2]; if (d === a || d === b || d === c || f === a || f === b || f === c || g === a || g === b || g === c) continue; const A = a * 3, Bb = b * 3, C = c * 3, D = d * 3, F = f * 3, G = g * 3; if (clear(t, D, F, G) || clear(u, A, Bb, C)) continue;
        if (seg(P, A, Bb, D, F, G, eps) || seg(P, Bb, C, D, F, G, eps) || seg(P, C, A, D, F, G, eps) || seg(P, D, F, A, Bb, C, eps) || seg(P, F, G, A, Bb, C, eps) || seg(P, G, D, A, Bb, C, eps)) hit[t] = hit[u] = 1; }
      next.push(head[k]); item.push(t); head[k] = item.length - 1;
    }
  }
  const out = []; for (let t = 0; t < nt; t++) if (hit[t]) out.push(t); return out;
}
