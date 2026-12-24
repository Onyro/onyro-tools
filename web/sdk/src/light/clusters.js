// clusters.js: THE 3D LIGHT CLUSTER GRID AS PLAIN MATH. One source of the cluster rules that the GPU passes follow line for line and a Node test checks against brute force, so a binning change is proved by numbers before it ever takes a GPU turn. The grid: nx x ny screen tiles (fractions of the screen, not pixels, so the fragment and the binning can never disagree about a tile) x nz depth slices, logarithmic from zNear to far with one extra slice [near, zNear] for everything right in front of the camera (log slices from 0.03 m spend half the grid on the first metre). A light belongs to a cluster when its sphere touches the cluster's view-space box (the exact test; the old projected-rectangle test kept every cluster in the light's depth range). Lists: 'fixed' (perCluster slots each, the rest dropped, as today) or 'packed' (count, prefix sum, fill: every cluster as long as it needs, from one pool; nothing dropped while the pool holds). const g = clusterGrid({ nx: 16, ny: 9, nz: 24, near, far, zNear: 1, p00, p11 }) p00, p11: projectionMatrix.elements[0], [5] sliceOf(g, depth) sliceEdge(g, s) clusterBox(g, cx, cy, cz) clusterOfView(g, x, y, z) candidates(g, x, y, z, r) touches(g, x, y, z, r, cx, cy, cz) binLights(g, lights, { lists: 'fixed' | 'packed', perCluster: 32, pool, test: 'sphere' | 'rect' }) lights: Float32Array (x, y, z, r) per light, view space (z < 0 in front) View space is three's: the camera looks down -z; depth d = -z. Tile rows count from the top of the screen (as screenCoordinate does).

export const CLUSTER_DEFAULTS = { nx: 16, ny: 9, nz: 24, zNear: 1, perCluster: 32, poolPer: 128 };

export function clusterGrid({ nx = 16, ny = 9, nz = 24, near = 0.03, far = 1500, zNear = 1, p00 = 1, p11 = 1 } = {}) {
  const z0 = Math.min(Math.max(zNear, near * 1.0001), far * 0.5);
  return { nx, ny, nz, near, far, zNear: z0, p00, p11, n: nx * ny * nz, logK: (nz - 1) / Math.log(far / z0) };
}

/** the depth slice of a view depth d (> 0): slice 0 is [near, zNear], slices 1..nz-1 are log-spaced from zNear to far */
export function sliceOf(g, d) {
  if (d < g.zNear) return 0;
  return Math.min(g.nz - 1, Math.max(1, 1 + Math.floor(Math.log(d / g.zNear) * g.logK)));
}
/** the near depth of slice s (s = nz gives far) */
export function sliceEdge(g, s) {
  if (s <= 0) return g.near;
  if (s >= g.nz) return g.far;
  return g.zNear * Math.exp((s - 1) / g.logK);
}
export const clusterIndex = (g, cx, cy, cz) => cx + cy * g.nx + cz * g.nx * g.ny;

/** the cluster a view-space point is shaded from (what the fragment shader does) */
export function clusterOfView(g, x, y, z) {
  const d = Math.max(-z, g.near), u = (x * g.p00 / d) * 0.5 + 0.5, v = 0.5 - (y * g.p11 / d) * 0.5;
  const cx = Math.min(g.nx - 1, Math.max(0, Math.floor(u * g.nx))), cy = Math.min(g.ny - 1, Math.max(0, Math.floor(v * g.ny)));
  return clusterIndex(g, cx, cy, sliceOf(g, d));
}

/** a cluster's view-space box in (x, y, depth): the 8 corners of its frustum piece, boxed */
export function clusterBox(g, cx, cy, cz) {
  const d0 = sliceEdge(g, cz), d1 = sliceEdge(g, cz + 1);
  const ax = (cx / g.nx) * 2 - 1, bx = ((cx + 1) / g.nx) * 2 - 1, ay = 1 - ((cy + 1) / g.ny) * 2, by = 1 - (cy / g.ny) * 2;
  const xs = [ax * d0 / g.p00, ax * d1 / g.p00, bx * d0 / g.p00, bx * d1 / g.p00], ys = [ay * d0 / g.p11, ay * d1 / g.p11, by * d0 / g.p11, by * d1 / g.p11];
  return [Math.min(...xs), Math.min(...ys), d0, Math.max(...xs), Math.max(...ys), d1];
}

/** the squared distance from a sphere's centre to a cluster box; the sphere touches when it is under r^2 */
export function boxDist2(b, x, y, d) {
  const qx = Math.max(b[0] - x, 0, x - b[3]), qy = Math.max(b[1] - y, 0, y - b[4]), qd = Math.max(b[2] - d, 0, d - b[5]);
  return qx * qx + qy * qy + qd * qd;
}
/** the exact squared distance from a point to a cluster's frustum piece (not its box), by alternating projections onto its six planes (Dykstra); for checks only */
export function frustumDist2(g, cx, cy, cz, x, y, d, iters = 60) {
  const d0 = sliceEdge(g, cz), d1 = sliceEdge(g, cz + 1), ax = (cx / g.nx) * 2 - 1, bx = ((cx + 1) / g.nx) * 2 - 1, ay = 1 - ((cy + 1) / g.ny) * 2, by = 1 - (cy / g.ny) * 2;
  const P = [[0, 0, -1, -d0], [0, 0, 1, d1], [-g.p00, 0, ax, 0], [g.p00, 0, -bx, 0], [0, -g.p11, ay, 0], [0, g.p11, -by, 0]].map(([a, b, c, h]) => { const l = Math.hypot(a, b, c); return [a / l, b / l, c / l, h / l]; });
  let p = [x, y, d]; const q = P.map(() => [0, 0, 0]);
  for (let it = 0; it < iters; it++) for (let k = 0; k < 6; k++) {
    const [a, b, c, h] = P[k], y0 = [p[0] + q[k][0], p[1] + q[k][1], p[2] + q[k][2]], e = a * y0[0] + b * y0[1] + c * y0[2] - h, t = e > 0 ? e : 0, np = [y0[0] - t * a, y0[1] - t * b, y0[2] - t * c];
    q[k] = [y0[0] - np[0], y0[1] - np[1], y0[2] - np[2]]; p = np;
  }
  return (p[0] - x) ** 2 + (p[1] - y) ** 2 + (p[2] - d) ** 2;
}
export const touches = (g, x, y, z, r, cx, cy, cz) => boxDist2(clusterBox(g, cx, cy, cz), x, y, -z) <= r * r;

/** the clusters a light could touch: its depth range in slices and its screen rectangle in tiles (conservative; null when it misses the view) */
export function candidates(g, x, y, z, r) {
  const d = -z, dn = Math.max(d - r, g.near), df = Math.min(d + r, g.far);
  if (!(df > dn)) return null;
  const xa = (x - r) * g.p00, xb = (x + r) * g.p00, ya = (y - r) * g.p11, yb = (y + r) * g.p11;
  const x0 = Math.min(xa / dn, xa / df), x1 = Math.max(xb / dn, xb / df), y0 = Math.min(ya / dn, ya / df), y1 = Math.max(yb / dn, yb / df);
  if (x1 < -1 || x0 > 1 || y1 < -1 || y0 > 1) return null;
  const cl = (v, n) => Math.min(n - 1, Math.max(0, Math.floor(v)));
  return { s0: sliceOf(g, dn), s1: sliceOf(g, df), tx0: cl((x0 * 0.5 + 0.5) * g.nx, g.nx), tx1: cl((x1 * 0.5 + 0.5) * g.nx, g.nx), ty0: cl((0.5 - y1 * 0.5) * g.ny, g.ny), ty1: cl((0.5 - y0 * 0.5) * g.ny, g.ny) };
}

/** bin the lights; the GPU passes do the same in three steps (count, prefix sum, fill) */
export function binLights(g, L, { lists = 'packed', perCluster = CLUSTER_DEFAULTS.perCluster, pool = g.n * CLUSTER_DEFAULTS.poolPer, test = 'sphere' } = {}) {
  const n = L.length / 4, counts = new Uint32Array(g.n), touched = [];
  for (let i = 0; i < n; i++) {
    const x = L[i * 4], y = L[i * 4 + 1], z = L[i * 4 + 2], r = L[i * 4 + 3], c = r > 0 ? candidates(g, x, y, z, r) : null, mine = [];
    if (c) for (let cz = c.s0; cz <= c.s1; cz++) for (let cy = c.ty0; cy <= c.ty1; cy++) for (let cx = c.tx0; cx <= c.tx1; cx++)
      if (test === 'rect' || touches(g, x, y, z, r, cx, cy, cz)) mine.push(clusterIndex(g, cx, cy, cz));
    touched.push(mine); for (const k of mine) counts[k]++;
  }
  let pairs = 0, max = 0, used = 0; for (let k = 0; k < g.n; k++) { pairs += counts[k]; if (counts[k] > max) max = counts[k]; if (counts[k]) used++; }
  const offset = new Uint32Array(g.n + 1), stored = new Uint32Array(g.n), clipped = new Set();
  if (lists === 'fixed') for (let k = 0; k <= g.n; k++) offset[k] = k * perCluster;
  else for (let k = 0; k < g.n; k++) offset[k + 1] = offset[k] + counts[k];
  const cap = lists === 'fixed' ? g.n * perCluster : Math.min(pool, offset[g.n]), index = new Uint32Array(Math.max(1, cap));
  let overflowPairs = 0;
  for (let i = 0; i < n; i++) for (const k of touched[i]) {
    const s = stored[k], room = lists === 'fixed' ? s < perCluster : offset[k] + s < cap;
    if (room) { index[offset[k] + s] = i; stored[k]++; } else { overflowPairs++; clipped.add(i); }
  }
  return { grid: g, lists, touched, counts, stored, offset, index, pairs, max, used, overflowPairs, lightsClipped: clipped.size, poolNeeded: offset[g.n], poolSize: cap,
    has(k, i) { for (let s = 0; s < stored[k]; s++) if (index[offset[k] + s] === i) return true; return false; } };
}
