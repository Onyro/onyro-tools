// proximity.js: PROXIMITY AND SAMPLE NEAREST for any mesh. Growth is thickest where a plant would take hold: at the foot of a thing, in its corners, along its top edge and under the cornice. proximity(A, { groundY, baseH, topH }) A: meshAttributes(mesh) (mesh-attributes.js); about 60 ms for 8000 vertices (the 13 000 triangle test colonnade). Writes six vertex attributes, each 0..1, and returns { ms, groundY, height, baseH, topH }: x_ground 1 at the ground, falling to 0 at `baseH` above it (default a quarter of the mesh's height, 0.3 to 1.6 m): the foot x_top 1 at the mesh's local top, falling to 0 at `topH` below it (default 0.12 of the height, 0.25 to 0.9 m): "the top" is the highest occupied voxel over the vertex (its own column of space, so a cornice counts its whole top face), and any surface overhead within 1.6 x topH (a ray straight up), so a column's head under its cornice and the underside of an eave count, whatever else the mesh holds x_rise how far up the mesh stands above this point, as a share of its height (the highest point nearby less this one): what a climber can still climb; a column under a cornice 0.9 at its foot, a low step 0.1 x_edge convex creases (a rim, a cornice edge, a corner of a wall), from the dihedral angle of the welded mesh, spread over a few vertices x_corner concave corners (where a column meets a plinth or a wall meets the floor): the dihedral crease of a shared edge, and, for parts that only touch or overlap (no shared edge), the enclosure of the vertex, the share of a hemisphere about its normal that meets other geometry within a short range (12 rays on a voxel occupancy of the triangles, the growth skin's crevice cue) density the combined thickness, `thickness(...)` below; surface-scatter.js reads it by name as its weight, so moss and flowers crowd the foot, the corners and the top thickness(A, { floor, ground, top, corner, edge }) recompute `density` from the four with other weights verticalShare(A) the share of the area that is a wall: what makes a mesh climbable (0.3) nearestVertex(A, x, y, z, rmax) the vertex of A nearest a point (the grid hash widened until one is found), or -1 past rmax: the sample-nearest half of the node (what a climber's path vertex reads to know the stage, the density or the age of the surface under it) Dependency-free (no THREE), like mesh-attributes.js. Edge classification after the growth skin (growth/skin.js: the dihedral of two faces, the convex side from the opposite vertex).
import { runLayers, meshDomain } from '../attrs/layers.js';

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export function nearestVertex(A, x, y, z, rmax = 3) {
  const b = A.bounds, diag = Math.hypot(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0) || 1;
  for (let r = Math.max(diag / 40, 1e-3); r <= rmax * 2; r *= 2) {
    let best = -1, bd = r * r;
    A.near(x, y, z, Math.min(r, rmax), (v, d2) => { if (d2 < bd) { bd = d2; best = v; } });
    if (best >= 0) return best;
    if (r >= rmax) break;
  }
  return -1;
}

export function proximity(A, o = {}) {
  const t0 = now(), b = A.bounds, nv = A.nv, nf = A.nf, P = A.pos, ix = A.index, diag = Math.hypot(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0) || 1;
  const groundY = o.groundY ?? b.y0, height = Math.max(b.y1 - Math.max(groundY, b.y0), 1e-3), baseH = o.baseH ?? clamp(height * 0.25, 0.3, 1.6), topH = o.topH ?? clamp(height * 0.12, 0.25, 0.9);
  const ground = A.vertex('x_ground'), top = A.vertex('x_top'), rise = A.vertex('x_rise'), edge = A.vertex('x_edge'), corner = A.vertex('x_corner');

  // the foot: height over the ground
  for (let v = 0; v < nv; v++) ground[v] = 1 - sm(0, baseH, P[v * 3 + 1] - groundY);

  // a voxel occupancy of the triangles (a lattice of points on every triangle, finer than a voxel): the heightfield of the top below, and the rays of the enclosure further down
  let cell = Math.max(diag / 90, 0.03); const pad = 3, dim = () => [Math.ceil((b.x1 - b.x0) / cell) + 2 * pad, Math.ceil((b.y1 - b.y0) / cell) + 2 * pad, Math.ceil((b.z1 - b.z0) / cell) + 2 * pad];
  let [nx, ny, nz] = dim(); while (nx * ny * nz > 6e6) { cell *= 1.25; [nx, ny, nz] = dim(); }
  const occ = new Uint8Array(nx * ny * nz), inv = 1 / cell, cx0 = b.x0 - pad * cell, cy0 = b.y0 - pad * cell, cz0 = b.z0 - pad * cell, at = (x, y, z) => { const i = ((x - cx0) * inv) | 0, j = ((y - cy0) * inv) | 0, k = ((z - cz0) * inv) | 0; return i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? -1 : i + nx * (j + ny * k); };
  for (let t = 0; t < nf; t++) {
    const a = ix[t * 3] * 3, c1 = ix[t * 3 + 1] * 3, c2 = ix[t * 3 + 2] * 3, ux = P[c1] - P[a], uy = P[c1 + 1] - P[a + 1], uz = P[c1 + 2] - P[a + 2], vx = P[c2] - P[a], vy = P[c2 + 1] - P[a + 1], vz = P[c2 + 2] - P[a + 2];
    const m = Math.max(1, Math.ceil(Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(ux - vx, uy - vy, uz - vz)) / (cell * 0.6)));
    for (let i = 0; i <= m; i++) for (let j = 0; j <= m - i; j++) { const s1 = i / m, s2 = j / m, q = at(P[a] + ux * s1 + vx * s2, P[a + 1] + uy * s1 + vy * s2, P[a + 2] + uz * s1 + vz * s2); if (q >= 0) occ[q] = 1; }
  }

  // the top: the highest occupied voxel over this one (the cornice counts its whole top face, not only its edge vertices), a column's rise to it
  const hm = new Float32Array(nx * nz).fill(-1e30);
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) for (let j = ny - 1; j >= 0; j--) if (occ[i + nx * (j + ny * k)]) { hm[i + nx * k] = cy0 + (j + 1) * cell; break; }
  for (let v = 0; v < nv; v++) {
    const i = Math.floor((P[v * 3] - cx0) * inv), k = Math.floor((P[v * 3 + 2] - cz0) * inv), m = Math.max(P[v * 3 + 1], i >= 0 && k >= 0 && i < nx && k < nz ? hm[i + nx * k] : -1e30);
    top[v] = 1 - sm(0, topH, m - P[v * 3 + 1]); rise[v] = clamp((m - P[v * 3 + 1]) / height, 0, 1);
  }

  // creases: weld the vertices by position (a mesh with split normals still shares its corners), then the dihedral of every edge with two faces
  const wid = new Int32Array(nv), key = new Map(), WP = [];
  const scale = 1 / Math.max(diag * 1e-4, 1e-6);
  for (let v = 0; v < nv; v++) {
    const k = Math.round(P[v * 3] * scale) + ',' + Math.round(P[v * 3 + 1] * scale) + ',' + Math.round(P[v * 3 + 2] * scale); let w = key.get(k);
    if (w == null) { w = WP.length; key.set(k, w); WP.push(v); } wid[v] = w;
  }
  const nw = WP.length, FN = new Float32Array(nf * 3), edges = new Map(), ek = (a, c) => (a < c ? a * 16777216 + c : c * 16777216 + a);
  const ce = new Float32Array(nw), cc = new Float32Array(nw), deg = new Uint32Array(nw + 1), nbEdges = [];
  for (let t = 0; t < nf; t++) {
    const i0 = ix[t * 3], i1 = ix[t * 3 + 1], i2 = ix[t * 3 + 2], ux = P[i1 * 3] - P[i0 * 3], uy = P[i1 * 3 + 1] - P[i0 * 3 + 1], uz = P[i1 * 3 + 2] - P[i0 * 3 + 2], vx = P[i2 * 3] - P[i0 * 3], vy = P[i2 * 3 + 1] - P[i0 * 3 + 1], vz = P[i2 * 3 + 2] - P[i0 * 3 + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; FN[t * 3] = nx / l; FN[t * 3 + 1] = ny / l; FN[t * 3 + 2] = nz / l;
    for (let k = 0; k < 3; k++) {
      const a = wid[ix[t * 3 + k]], c = wid[ix[t * 3 + (k + 1) % 3]]; if (a === c) continue; const e = ek(a, c); let f = edges.get(e);
      if (!f) { f = { a, c, t: [] }; edges.set(e, f); deg[a]++; deg[c]++; nbEdges.push(f); } f.t.push(t, ix[t * 3 + (k + 2) % 3]);
    }
  }
  const off = new Uint32Array(nw + 1); for (let i = 0; i < nw; i++) off[i + 1] = off[i] + deg[i];
  const list = new Uint32Array(off[nw]), fill = new Uint32Array(nw);
  for (const f of nbEdges) {
    list[off[f.a] + fill[f.a]++] = f.c; list[off[f.c] + fill[f.c]++] = f.a;
    if (f.t.length !== 4) continue;
    const t1 = f.t[0], t2 = f.t[2], op = f.t[3], d = FN[t1 * 3] * FN[t2 * 3] + FN[t1 * 3 + 1] * FN[t2 * 3 + 1] + FN[t1 * 3 + 2] * FN[t2 * 3 + 2];
    if (d >= 0.9) continue;
    const va = WP[f.a], side = (P[op * 3] - P[va * 3]) * FN[t1 * 3] + (P[op * 3 + 1] - P[va * 3 + 1]) * FN[t1 * 3 + 1] + (P[op * 3 + 2] - P[va * 3 + 2]) * FN[t1 * 3 + 2], s = clamp((1 - d) * 1.6, 0, 1), arr = side < 0 ? ce : cc;
    arr[f.a] = Math.max(arr[f.a], s); arr[f.c] = Math.max(arr[f.c], s);
  }
  for (const arr of [ce, cc]) for (let rep = 0; rep < 2; rep++) { const n2 = Float32Array.from(arr); for (let i = 0; i < nw; i++) for (let j = off[i]; j < off[i + 1]; j++) n2[i] = Math.max(n2[i], arr[list[j]] * 0.55); arr.set(n2); }
  for (let v = 0; v < nv; v++) { edge[v] = ce[wid[v]]; corner[v] = cc[wid[v]]; }

  // concave corners between parts that only touch or overlap (a column standing on a plinth, under a cornice: no shared edge, so no crease): the enclosure of each vertex, the share of a hemisphere about its normal that
  // meets other geometry within a short range, on a voxel occupancy of the triangles (the growth skin's crevice cue, growth/skin.js, at a coarser cost: 12 rays)
  const range = clamp(diag * 0.06, 0.5, 2.5), RAYS = 12, hemi = Array.from({ length: RAYS }, (_, i) => { const u = (i + 0.5) / RAYS, an = i * 2.399963229728653, r = Math.sqrt(u), z = Math.sqrt(1 - u); return [r * Math.cos(an), r * Math.sin(an), Math.max(z, 0.18)]; }), N = A.nrm;
  for (let v = 0; v < nv; v++) {
    const nxv = N[v * 3], nyv = N[v * 3 + 1], nzv = N[v * 3 + 2], ref = Math.abs(nyv) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let t1x = ref[1] * nzv - ref[2] * nyv, t1y = ref[2] * nxv - ref[0] * nzv, t1z = ref[0] * nyv - ref[1] * nxv; const tl = Math.hypot(t1x, t1y, t1z) || 1; t1x /= tl; t1y /= tl; t1z /= tl;
    const t2x = nyv * t1z - nzv * t1y, t2y = nzv * t1x - nxv * t1z, t2z = nxv * t1y - nyv * t1x, o0 = cell * 1.6, ox = P[v * 3] + nxv * o0, oy = P[v * 3 + 1] + nyv * o0, oz = P[v * 3 + 2] + nzv * o0; let hit = 0;
    for (const h of hemi) {
      const dx = t1x * h[0] + t2x * h[1] + nxv * h[2], dy = t1y * h[0] + t2y * h[1] + nyv * h[2], dz = t1z * h[0] + t2z * h[1] + nzv * h[2], l = Math.hypot(dx, dy, dz) || 1;
      for (let s = cell * 0.9; s < range; s += cell * 0.9) { const q = at(ox + dx / l * s, oy + dy / l * s, oz + dz / l * s); if (q < 0) break; if (occ[q]) { hit += 1 - s / range * 0.5; break; } }
    }
    corner[v] = Math.max(corner[v], clamp(hit / RAYS * 2.4, 0, 1));
    // and straight up: a surface overhead within reach (the head of a column under its cornice, the underside of an eave) is "the top" too
    const reach = topH * 1.6; for (let s = cell * 0.9; s < reach; s += cell * 0.9) { const q = at(ox, oy + s, oz); if (q < 0) break; if (occ[q]) { top[v] = Math.max(top[v], clamp(1 - s / reach, 0, 1)); break; } }
  }

  thickness(A, o.weights);
  return { ms: +(now() - t0).toFixed(2), groundY: +groundY.toFixed(3), height: +height.toFixed(2), baseH: +baseH.toFixed(2), topH: +topH.toFixed(2), welded: nw, creases: { convex: ce.reduce((s, x) => s + (x > 0.3 ? 1 : 0), 0), concave: cc.reduce((s, x) => s + (x > 0.3 ? 1 : 0), 0) } };
}

/** the share of a mesh's surface area that is a WALL (face normal within 9 degrees of horizontal): a house is about 0.67, a colonnade 0.38, a tower or a tree trunk most of it, a ball 0.1, a boulder 0.2, a floor 0. What decides that a mesh is climbable (0.3). */
export function verticalShare(A) {
  const P = A.pos, ix = A.index; let up = 0, all = 0;
  for (let t = 0; t < A.nf; t++) {
    const i0 = ix[t * 3] * 3, i1 = ix[t * 3 + 1] * 3, i2 = ix[t * 3 + 2] * 3, ux = P[i1] - P[i0], uy = P[i1 + 1] - P[i0 + 1], uz = P[i1 + 2] - P[i0 + 2], vx = P[i2] - P[i0], vy = P[i2 + 1] - P[i0 + 1], vz = P[i2 + 2] - P[i0 + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz); all += l; if (l > 0 && Math.abs(ny) / l < 0.16) up += l;
  }
  return all > 0 ? up / all : 0;
}

/* the density rule as a layer list (attrlayers/1, sdk/src/attrs/layers.js): a floor so no surface is bare, then the foot, the top, the corners and (lighter) the convex edges add, closed to 0..1. */
export const thicknessLayers = (w = {}) => ({ attr: 'density', clamp: [0, 1], layers: [
  { op: 'set', value: w.floor ?? 0.12 },
  { op: 'set', from: '@x_ground', blend: 'add', amount: w.ground ?? 0.75 },
  { op: 'set', from: '@x_top', blend: 'add', amount: w.top ?? 0.7 },
  { op: 'set', from: '@x_corner', blend: 'add', amount: w.corner ?? 0.85 },
  { op: 'set', from: '@x_edge', blend: 'add', amount: w.edge ?? 0.3 }] });
/** `density` from the four proximities (the layer list above, run over the mesh's vertices) */
export function thickness(A, w = {}) {
  for (const k of ['x_ground', 'x_top', 'x_edge', 'x_corner']) A.vertex(k);
  const dn = A.vertex('density');
  runLayers(thicknessLayers(w), meshDomain(A, 'vertex'));
  return dn;
}
