// self-shade.js: HOW MUCH OF THE SKY EACH PLACE OF A MESH SEES: the dark between folds, under a petal and down at the root, measured on the shape itself and carried in the occlusion every alien sheet already has (no new attribute). The surface is dropped into a grid of cells; each vertex sends RAYS over its open side and counts how far they get. Cheap and once per geometry: about 50 to 90 ms for 50 thousand vertices. selfShade(m, { cells, rays, reach }) -> Float32Array, 1 open.. 0 buried m { pos, nrm, idx }; reach: how far a wall still counts, as a share of the longest side
const RAYS = Array.from({ length: 14 }, (_, i) => { const y = 0.12 + 0.86 * (i + 0.5) / 14, r = Math.sqrt(1 - y * y), a = i * 2.399963; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
export function selfShade(m, o = {}) {
  const P = m.pos, N = m.nrm, I = m.idx, nv = P.length / 3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i++) { const k = i % 3; if (P[i] < lo[k]) lo[k] = P[i]; if (P[i] > hi[k]) hi[k] = P[i]; }
  const long = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1, c = long / (o.cells ?? 96), D = [0, 1, 2].map((k) => Math.ceil((hi[k] - lo[k]) / c) + 3), G = new Uint8Array(D[0] * D[1] * D[2]), at = (x, y, z) => ((z | 0) * D[1] + (y | 0)) * D[0] + (x | 0), q = (v, k) => (v - lo[k]) / c + 1;
  for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, d = I[t + 2] * 3, L = Math.max(Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]), Math.hypot(P[a] - P[d], P[a + 1] - P[d + 1], P[a + 2] - P[d + 2]), Math.hypot(P[d] - P[b], P[d + 1] - P[b + 1], P[d + 2] - P[b + 2])), n = Math.max(1, Math.ceil(L / c * 1.4));
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, v = j / n, w = 1 - u - v; G[at(q(P[a] * w + P[b] * u + P[d] * v, 0), q(P[a + 1] * w + P[b + 1] * u + P[d + 1] * v, 1), q(P[a + 2] * w + P[b + 2] * u + P[d + 2] * v, 2))] = 1; } }
  const steps = Math.max(3, Math.round((o.reach ?? 0.16) * long / c)), out = new Float32Array(nv);
  for (let v = 0; v < nv; v++) {
    const n0 = N[v * 3], n1 = N[v * 3 + 1], n2 = N[v * 3 + 2], s = n2 >= 0 ? 1 : -1, a = -1 / (s + n2), b = n0 * n1 * a, T = [1 + s * n0 * n0 * a, s * b, -s * n0], B = [b, s + n1 * n1 * a, -n1]; let open = 0, all = 0;
    const x0 = q(P[v * 3], 0) + n0 * 1.9, y0 = q(P[v * 3 + 1], 1) + n1 * 1.9, z0 = q(P[v * 3 + 2], 2) + n2 * 1.9;
    for (const r of RAYS) { const dx = T[0] * r[0] + n0 * r[1] + B[0] * r[2], dy = T[1] * r[0] + n1 * r[1] + B[1] * r[2], dz = T[2] * r[0] + n2 * r[1] + B[2] * r[2]; let k = 0, hit = 0; for (; k < steps; k++) { const x = x0 + dx * k, y = y0 + dy * k, z = z0 + dz * k; if (x < 0 || y < 0 || z < 0 || x >= D[0] || y >= D[1] || z >= D[2]) break; if (G[at(x, y, z)]) { hit = 1; break; } }
      const w = r[1]; all += w; open += w * (hit ? Math.pow(k / steps, 1.5) * 0.6 : 1); }
    out[v] = open / all;
  }
  return out;
}
