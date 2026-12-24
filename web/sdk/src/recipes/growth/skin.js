// The growth skin: any scene's meshes as ONE welded, evenly tessellated surface with cheap growth cues. const skin = await buildSkin(THREE, sceneOrMeshes, { tier, groundY, filter, cell }) skin.sample({ density, weight, minDist, seed }) area-weighted points with normals and cues, seeded per OBJECT id (add or remove another object and this one grows the same way) skin.geometry() the whole skin as a BufferGeometry (position, normal, gcue = [crevice, sky, edge, height], gid) for the shell growths skin.trace / skin.udf a low-res distance field of the scene (sphere tracing), also what the cues come from The cues (all 0..1 unless noted, per vertex, interpolated; the same numbers feed the CPU samplers and the GPU shaders, so a growth never needs to know what a mesh is): up the surface normal's y (computed on the spot) crevice enclosure: the share of a cosine hemisphere that meets other geometry within a distance (a wall's foot, a doorway, under an eave) -> ao sky exposure: the share of an upward cone that escapes the scene (roofs ~1, under overhangs ~0) -> sky edge convex creases and corners (dihedral angle of the welded, tessellated mesh), spread over a few vertices -> edge height metres above the ground -> gh Pure JS (no shaders); THREE is only used to read matrices and attributes.
import { mulberry, hashSeed, clamp } from '../util.js';

const tick = () => new Promise((r) => setTimeout(r, 0));
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** the meshes a growth may cover: static, visible, not our own, optionally filtered */
export function collectMeshes(target, opts = {}) {
  const list = [], visit = (o) => { if (o.isMesh && o.visible !== false && !o.isInstancedMesh && !o.isSkinnedMesh && !o.userData?.growth && o.geometry?.attributes?.position && (!opts.filter || opts.filter(o))) list.push(o); };
  if (Array.isArray(target)) target.forEach((m) => (m.isMesh ? visit(m) : m.traverse?.(visit))); else { target.updateMatrixWorld?.(true); target.traverse(visit); }
  return list;
}

/** the object a mesh belongs to: the placed node directly under the root (a house, a lamp post, a tile), or the mesh itself for a list */
function objectNode(m, root) {
  if (!root || Array.isArray(root)) return m;
  let r = root; while (r.children.length === 1 && !r.isMesh) r = r.children[0];
  let o = m; while (o.parent && o.parent !== r) o = o.parent;
  return o.parent === r ? o : m;
}

function weldedTriangles(THREE, meshes, root, opts) {
  const key = new Map(), P = [], T = [], TO = [], objects = [], objIdx = new Map(), ids = new Set(), q = opts.weld ?? 1000;
  const v = new THREE.Vector3();
  for (const m of meshes) {
    m.updateWorldMatrix(true, false);
    const node = objectNode(m, root); let oi = objIdx.get(node.uuid);
    if (oi == null) {
      node.updateWorldMatrix(true, false); const wp = new THREE.Vector3().setFromMatrixPosition(node.matrixWorld);
      let id = node.userData?.growthId ?? `${node.name || m.name || 'mesh'}@${Math.round(wp.x * 10)},${Math.round(wp.y * 10)},${Math.round(wp.z * 10)}`; if (ids.has(id)) { let k = 2; while (ids.has(id + '#' + k)) k++; id += '#' + k; } ids.add(id);
      oi = objects.length; objIdx.set(node.uuid, oi); objects.push({ id, seed: hashSeed(id), tris: 0, area: 0, min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9], node });
    }
    const g = m.geometry, pa = g.attributes.position, ix = g.index, e = m.matrixWorld.elements, map = new Int32Array(pa.count).fill(-1);
    const vid = (i) => {
      let r = map[i]; if (r >= 0) return r;
      v.fromBufferAttribute(pa, i).applyMatrix4(m.matrixWorld);
      const k = Math.round(v.x * q) + ',' + Math.round(v.y * q) + ',' + Math.round(v.z * q); r = key.get(k);
      if (r == null) { r = P.length / 3; key.set(k, r); P.push(v.x, v.y, v.z); } map[i] = r; return r;
    };
    void e; const n = ix ? ix.count : pa.count, o = objects[oi];
    for (let i = 0; i + 2 < n; i += 3) {
      const a = vid(ix ? ix.getX(i) : i), b = vid(ix ? ix.getX(i + 1) : i + 1), c = vid(ix ? ix.getX(i + 2) : i + 2); if (a === b || b === c || a === c) continue;
      T.push(a, b, c); TO.push(oi);
    }
    void o;
  }
  return { P, T, TO, objects };
}

function triArea(P, a, b, c) { const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2]; return 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx); }

/** split every edge longer than L (shared midpoints, so no cracks); 1-to-4, 1-to-3 and 1-to-2 patterns */
function tessellate(P, T, TO, L, maxTris) {
  const L2 = L * L, ek = (a, b) => (a < b ? a * 16777216 + b : b * 16777216 + a);
  for (let pass = 0; pass < 10; pass++) {
    const marked = new Set(); const len2 = (a, b) => { const dx = P[a * 3] - P[b * 3], dy = P[a * 3 + 1] - P[b * 3 + 1], dz = P[a * 3 + 2] - P[b * 3 + 2]; return dx * dx + dy * dy + dz * dz; };
    for (let t = 0; t < T.length; t += 3) { const a = T[t], b = T[t + 1], c = T[t + 2]; if (len2(a, b) > L2) marked.add(ek(a, b)); if (len2(b, c) > L2) marked.add(ek(b, c)); if (len2(c, a) > L2) marked.add(ek(c, a)); }
    if (!marked.size) break;
    const mid = new Map(), midOf = (a, b) => { const k = ek(a, b); let m = mid.get(k); if (m == null) { m = P.length / 3; P.push((P[a * 3] + P[b * 3]) / 2, (P[a * 3 + 1] + P[b * 3 + 1]) / 2, (P[a * 3 + 2] + P[b * 3 + 2]) / 2); mid.set(k, m); } return m; };
    const T2 = [], TO2 = [];
    for (let t = 0, ti = 0; t < T.length; t += 3, ti++) {
      const a = T[t], b = T[t + 1], c = T[t + 2], tr = [a, b, c], mk = [marked.has(ek(a, b)), marked.has(ek(b, c)), marked.has(ek(c, a))], k = mk[0] + mk[1] + mk[2], o = TO[ti], add = (x, y, z) => { T2.push(x, y, z); TO2.push(o); };
      if (k === 0) add(a, b, c);
      else if (k === 3) { const ab = midOf(a, b), bc = midOf(b, c), ca = midOf(c, a); add(a, ab, ca); add(ab, b, bc); add(ca, bc, c); add(ab, bc, ca); }
      else if (k === 1) { const i = mk.indexOf(true), v0 = tr[i], v1 = tr[(i + 1) % 3], v2 = tr[(i + 2) % 3], m = midOf(v0, v1); add(v0, m, v2); add(m, v1, v2); }
      else { const i = mk.indexOf(false), v0 = tr[(i + 1) % 3], v1 = tr[(i + 2) % 3], v2 = tr[i], m01 = midOf(v0, v1), m12 = midOf(v1, v2); add(m01, v1, m12);
        if (len2(v0, m12) < len2(m01, v2)) { add(v0, m01, m12); add(v0, m12, v2); } else { add(v0, m01, v2); add(m01, m12, v2); } }
    }
    T.length = 0; for (let i = 0; i < T2.length; i++) T.push(T2[i]); TO.length = 0; for (let i = 0; i < TO2.length; i++) TO.push(TO2[i]);
    if (T.length / 3 > maxTris) break;
  }
}

/** 3D exact euclidean distance transform (Felzenszwalb), squared, in cell units; f: Float32Array with 0 at sources and BIG elsewhere */
function edt3(f, nx, ny, nz) {
  const n = Math.max(nx, ny, nz), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1), BIG = 1e12;
  const line = (len, get, set) => {
    let k = 0; v[0] = 0; z[0] = -BIG; z[1] = BIG;
    for (let q = 1; q < len; q++) { const fq = get(q); let s; for (;;) { const p = v[k]; s = ((fq + q * q) - (get(p) + p * p)) / (2 * q - 2 * p); if (s <= z[k] && k > 0) k--; else break; } k++; v[k] = q; z[k] = s; z[k + 1] = BIG; }
    k = 0; for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; const p = v[k]; d[q] = (q - p) * (q - p) + get(p); }
    for (let q = 0; q < len; q++) set(q, d[q]);
  };
  for (let y = 0; y < ny; y++) for (let zz = 0; zz < nz; zz++) { const o = nx * (y + ny * zz); line(nx, (q) => f[o + q], (q, val) => { f[o + q] = val; }); }
  for (let x = 0; x < nx; x++) for (let zz = 0; zz < nz; zz++) { const o = x + nx * ny * zz; line(ny, (q) => f[o + q * nx], (q, val) => { f[o + q * nx] = val; }); }
  for (let x = 0; x < nx; x++) for (let y = 0; y < ny; y++) { const o = x + nx * y, st = nx * ny; line(nz, (q) => f[o + q * st], (q, val) => { f[o + q * st] = val; }); }
}

const fib = (n, hemi) => Array.from({ length: n }, (_, i) => { const u = (i + 0.5) / n, a = i * 2.399963229728653, r = hemi ? Math.sqrt(u) : Math.sqrt(1 - u * u), z = hemi ? Math.sqrt(1 - u) : u; return [r * Math.cos(a), r * Math.sin(a), z]; });   // hemi: cosine weighted around +z; else a cap of the upward cone

export const SKIN_TIERS = { phone: { tris: 60000, cell: 0.35, rays: [10, 6] }, desktop: { tris: 220000, cell: 0.25, rays: [16, 10] }, high: { tris: 400000, cell: 0.2, rays: [24, 14] } };

/**
 * Build the skin of a scene (or a list of meshes). Async so a page stays alive: it yields now and then.
 * opts: { tier, groundY, filter(mesh), cell (m, the cue volume's voxel), edge (m, longest triangle edge), range (m, crevice reach), onProgress(0..1), idOf }
 */
export async function buildSkin(THREE, target, opts = {}) {
  const t0 = now(), tier = SKIN_TIERS[opts.tier ?? 'desktop'] ?? SKIN_TIERS.desktop, meshes = collectMeshes(target, opts), stat = { meshes: meshes.length };
  const { P: Pa, T: Ta, TO: TOa, objects } = weldedTriangles(THREE, meshes, Array.isArray(target) ? null : target, opts); stat.weldedTris = Ta.length / 3;
  let area = 0; for (let t = 0; t < Ta.length; t += 3) area += triArea(Pa, Ta[t], Ta[t + 1], Ta[t + 2]);
  const minB = [1e9, 1e9, 1e9], maxB = [-1e9, -1e9, -1e9]; for (let i = 0; i < Pa.length; i += 3) for (let c = 0; c < 3; c++) { minB[c] = Math.min(minB[c], Pa[i + c]); maxB[c] = Math.max(maxB[c], Pa[i + c]); }
  const ext = Math.max(maxB[0] - minB[0], maxB[1] - minB[1], maxB[2] - minB[2], 1e-3);
  let cell = opts.cell ?? Math.max(tier.cell, ext / 200), L = opts.edge ?? cell * 1.5;
  L = Math.max(L, Math.sqrt(area / (tier.tris * 0.38)));   // a triangle budget: a huge scene gets a coarser skin
  tessellate(Pa, Ta, TOa, L, tier.tris * 1.4); await tick();
  const nv = Pa.length / 3, nt = Ta.length / 3, P = Float32Array.from(Pa), idx = Uint32Array.from(Ta), triObj = Uint16Array.from(TOa); stat.verts = nv; stat.tris = nt; stat.edgeLen = +L.toFixed(3);
  for (let i = 0; i < nt; i++) { const o = objects[triObj[i]], a = idx[i * 3], b = idx[i * 3 + 1], c = idx[i * 3 + 2]; o.tris++; o.area += triArea(P, a, b, c); for (const vv of [a, b, c]) for (let k = 0; k < 3; k++) { o.min[k] = Math.min(o.min[k], P[vv * 3 + k]); o.max[k] = Math.max(o.max[k], P[vv * 3 + k]); } }

  // ---- smooth normals (angle weighted) and the face normals
  const N = new Float32Array(nv * 3), FN = new Float32Array(nt * 3);
  for (let t = 0; t < nt; t++) {
    const ia = idx[t * 3], ib = idx[t * 3 + 1], ic = idx[t * 3 + 2], V = [ia, ib, ic];
    const e = (a, b) => [P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2]], u = e(ia, ib), w = e(ia, ic);
    let nx = u[1] * w[2] - u[2] * w[1], ny = u[2] * w[0] - u[0] * w[2], nz = u[0] * w[1] - u[1] * w[0]; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; FN[t * 3] = nx; FN[t * 3 + 1] = ny; FN[t * 3 + 2] = nz;
    for (let k = 0; k < 3; k++) { const p = V[k], q = V[(k + 1) % 3], r = V[(k + 2) % 3], a = e(p, q), b = e(p, r), la = Math.hypot(...a) || 1, lb = Math.hypot(...b) || 1, ang = Math.acos(clamp((a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (la * lb), -1, 1)); N[p * 3] += nx * ang; N[p * 3 + 1] += ny * ang; N[p * 3 + 2] += nz * ang; }
  }
  for (let i = 0; i < nv; i++) { const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; N[i * 3] /= l; N[i * 3 + 1] /= l; N[i * 3 + 2] /= l; }

  // ---- adjacency (CSR) and the edge cue (convex creases from the dihedral angle)
  const deg = new Uint32Array(nv + 1), efaces = new Map();
  const ek = (a, b) => (a < b ? a * 16777216 + b : b * 16777216 + a);
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) { const a = idx[t * 3 + k], b = idx[t * 3 + (k + 1) % 3], key = ek(a, b); let f = efaces.get(key); if (!f) { f = []; efaces.set(key, f); deg[a]++; deg[b]++; } f.push(t); }
  const off = new Uint32Array(nv + 1); for (let i = 0; i < nv; i++) off[i + 1] = off[i] + deg[i];
  const list = new Uint32Array(off[nv]), fill = new Uint32Array(nv), edge = new Float32Array(nv);
  for (const [key, f] of efaces) {
    const a = Math.floor(key / 16777216), b = key % 16777216; list[off[a] + fill[a]++] = b; list[off[b] + fill[b]++] = a;
    if (f.length === 2) {
      const t1 = f[0], t2 = f[1], d = FN[t1 * 3] * FN[t2 * 3] + FN[t1 * 3 + 1] * FN[t2 * 3 + 1] + FN[t1 * 3 + 2] * FN[t2 * 3 + 2];
      if (d < 0.97) {
        let op = idx[t2 * 3]; for (let k = 0; k < 3; k++) { const v = idx[t2 * 3 + k]; if (v !== a && v !== b) op = v; }
        const side = (P[op * 3] - P[a * 3]) * FN[t1 * 3] + (P[op * 3 + 1] - P[a * 3 + 1]) * FN[t1 * 3 + 1] + (P[op * 3 + 2] - P[a * 3 + 2]) * FN[t1 * 3 + 2];
        if (side < -1e-4) { const s = clamp((1 - d) * 1.6, 0, 1); edge[a] = Math.max(edge[a], s); edge[b] = Math.max(edge[b], s); }   // the opposite vertex lies behind the first face's plane: a convex crease
      }
    }
  }
  for (let rep = 0; rep < 2; rep++) { const e2 = Float32Array.from(edge); for (let i = 0; i < nv; i++) for (let j = off[i]; j < off[i + 1]; j++) e2[i] = Math.max(e2[i], edge[list[j]] * 0.55); edge.set(e2); }
  await tick();

  // ---- the distance field of the scene: surface voxels, then an exact distance transform
  const pad = cell * 2, bx = minB[0] - pad, by = minB[1] - pad, bz = minB[2] - pad;
  let nx = Math.ceil((maxB[0] + pad - bx) / cell) + 1, ny = Math.ceil((maxB[1] + pad - by) / cell) + 1, nz = Math.ceil((maxB[2] + pad - bz) / cell) + 1;
  while (nx * ny * nz > 7e6) { cell *= 1.25; nx = Math.ceil((maxB[0] + pad - bx) / cell) + 1; ny = Math.ceil((maxB[1] + pad - by) / cell) + 1; nz = Math.ceil((maxB[2] + pad - bz) / cell) + 1; }
  const inv = 1 / cell, vol = new Float32Array(nx * ny * nz).fill(1e12);
  const mark = (x, y, z) => { const i = Math.floor((x - bx) * inv), j = Math.floor((y - by) * inv), k = Math.floor((z - bz) * inv); if (i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz) vol[i + nx * (j + ny * k)] = 0; };
  for (let t = 0; t < nt; t++) {   // a lattice of points on every triangle, finer than a voxel, so a coarse skin still closes the distance field
    const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2], ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2], ux = P[b * 3] - ax, uy = P[b * 3 + 1] - ay, uz = P[b * 3 + 2] - az, vx = P[c * 3] - ax, vy = P[c * 3 + 1] - ay, vz = P[c * 3 + 2] - az;
    const m = Math.max(1, Math.ceil(Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(ux - vx, uy - vy, uz - vz)) / (cell * 0.6)));
    for (let i = 0; i <= m; i++) for (let j = 0; j <= m - i; j++) { const s1 = i / m, s2 = j / m; mark(ax + ux * s1 + vx * s2, ay + uy * s1 + vy * s2, az + uz * s1 + vz * s2); }
  }
  edt3(vol, nx, ny, nz); for (let i = 0; i < vol.length; i++) vol[i] = Math.sqrt(vol[i]) * cell; await tick();
  stat.volume = [nx, ny, nz]; stat.cell = +cell.toFixed(3);

  const hit = cell * 0.8, minStep = cell * 0.6;
  /** sphere trace the distance field: distance along the ray to the first surface within `maxT`, or -1 */
  const trace = (ox, oy, oz, dx, dy, dz, maxT) => {
    let t = 0;
    while (t < maxT) {
      const i = ((ox + dx * t - bx) * inv) | 0, j = ((oy + dy * t - by) * inv) | 0, k = ((oz + dz * t - bz) * inv) | 0;
      if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return -1;
      const d = vol[i + nx * (j + ny * k)]; if (d < hit) return t; t += Math.max(d * 0.85, minStep);
    }
    return -1;
  };
  const udf = (x, y, z) => { const i = ((x - bx) * inv) | 0, j = ((y - by) * inv) | 0, k = ((z - bz) * inv) | 0; return i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? 1e3 : vol[i + nx * (j + ny * k)]; };

  // ---- ground level: a low percentile of the upward faces
  let ground = opts.groundY; if (ground == null) { const ys = []; for (let i = 0; i < nv; i++) if (N[i * 3 + 1] > 0.8) ys.push(P[i * 3 + 1]); ys.sort((a, b) => a - b); ground = ys.length ? ys[Math.floor(ys.length * 0.02)] : minB[1]; }

  // ---- cues per vertex
  const cue = new Float32Array(nv * 4), cue2 = new Float32Array(nv * 4), range = opts.range ?? clamp(ext * 0.06, 1.2, 3), hemi = fib(tier.rays[0], true), sky = fib(tier.rays[1], false).map(([x, y, z]) => [x * 0.9, y * 0.9, Math.max(z, 0.5)]);
  const up = [0, 1, 0], top = maxB[1] + pad;
  for (let v = 0; v < nv; v++) {
    const nxv = N[v * 3], nyv = N[v * 3 + 1], nzv = N[v * 3 + 2], ref = Math.abs(nyv) > 0.9 ? [1, 0, 0] : up;
    let t1x = ref[1] * nzv - ref[2] * nyv, t1y = ref[2] * nxv - ref[0] * nzv, t1z = ref[0] * nyv - ref[1] * nxv; const tl = Math.hypot(t1x, t1y, t1z) || 1; t1x /= tl; t1y /= tl; t1z /= tl;
    const t2x = nyv * t1z - nzv * t1y, t2y = nzv * t1x - nxv * t1z, t2z = nxv * t1y - nyv * t1x, o = cell * 2;
    const ox = P[v * 3] + nxv * o, oy = P[v * 3 + 1] + nyv * o, oz = P[v * 3 + 2] + nzv * o;
    let occ = 0; for (const h of hemi) { const dx = t1x * h[0] + t2x * h[1] + nxv * h[2], dy = t1y * h[0] + t2y * h[1] + nyv * h[2], dz = t1z * h[0] + t2z * h[1] + nzv * h[2], t = trace(ox, oy, oz, dx, dy, dz, range); if (t >= 0) occ += 1 - t / range; }
    let esc = 0; for (const s of sky) { const l = Math.hypot(s[0], s[1], s[2]); if (trace(ox, oy, oz, s[0] / l, s[2] / l, s[1] / l, (top - oy) / (s[2] / l) + 1) < 0) esc++; }
    { const dr = 3, tu = trace(ox, oy, oz, 0, 1, 0, dr); cue2[v * 4] = tu >= 0 ? 1 - tu / dr : 0; }   // a surface above (a ledge, an eave): moisture runs down from it
    cue[v * 4] = clamp(occ / hemi.length * 2.4, 0, 1); cue[v * 4 + 1] = esc / sky.length; cue[v * 4 + 2] = edge[v]; cue[v * 4 + 3] = P[v * 3 + 1] - ground;
    if ((v & 4095) === 4095) { opts.onProgress?.(v / nv); await tick(); }
  }
  void trace;
  stat.ms = Math.round(now() - t0); stat.area = +area.toFixed(1);

  // ---- sampling
  const cueAt = (tri, u, v, w, out) => { const a = idx[tri * 3], b = idx[tri * 3 + 1], c = idx[tri * 3 + 2]; for (let k = 0; k < 4; k++) out[k] = cue[a * 4 + k] * u + cue[b * 4 + k] * v + cue[c * 4 + k] * w; return out; };
  const skin = {
    THREE, nv, nt, P, N, idx, FN, cue, cue2, triObj, objects, adj: { off, list }, min: minB, max: maxB, cell, ground, area, stat, tier: opts.tier ?? 'desktop', udf, trace, range,
    /**
     * Points on the surface, seeded per object (an object's points never depend on another object).
     *  density   per m2 where the weight is 1;  weight(c) -> 0..1 with c = { ao, sky, edge, gh, ny, rnd };  minDist keeps points apart;  cap limits the total (density is scaled down to fit)
     *  objectFilter(object) -> bool;  salt: another stream
     *  returns { count, pos, nrm, cue (4 per point), obj, tri, rnd (a stable 0..1 per point), area }
     */
    sample({ density = 10, weight = () => 1, minDist = 0, cap = 1e6, seed = 1, salt = 0, objectFilter = null, maxPerTri = 64 } = {}) {
      let dens = density, est = 0; if (cap) { est = area * density * 0.5; if (est > cap * 2) dens = density * (cap * 2) / est; }
      const out = [], cnt = new Uint32Array(objects.length), rngs = objects.map((o) => mulberry(hashSeed(o.id, (seed * 7919 + salt * 104729) | 0))), tmp = [0, 0, 0, 0], c = { ao: 0, sky: 0, edge: 0, gh: 0, ny: 0, rnd: 0 };
      const grid = minDist > 0 ? new Map() : null, cs = minDist, gk = (i, j, k) => ((i + 4096) * 8192 + (j + 4096)) * 8192 + (k + 4096);
      for (let t = 0; t < nt; t++) {
        const oi = triObj[t], o = objects[oi]; if (objectFilter && !objectFilter(o)) continue;
        const rng = rngs[oi], a = idx[t * 3], b = idx[t * 3 + 1], d = idx[t * 3 + 2], ar = triArea(P, a, b, d), lam = Math.min(ar * dens, maxPerTri); let k = Math.floor(lam + rng());
        // quick reject: a triangle whose vertices all weigh nothing
        for (; k > 0; k--) {
          let u = rng(), v = rng(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = 1 - u - v, rnd = rng(), acc = rng();
          cueAt(t, w, u, v, tmp); const px = P[a * 3] * w + P[b * 3] * u + P[d * 3] * v, py = P[a * 3 + 1] * w + P[b * 3 + 1] * u + P[d * 3 + 1] * v, pz = P[a * 3 + 2] * w + P[b * 3 + 2] * u + P[d * 3 + 2] * v;
          let nxx = N[a * 3] * w + N[b * 3] * u + N[d * 3] * v, nyy = N[a * 3 + 1] * w + N[b * 3 + 1] * u + N[d * 3 + 1] * v, nzz = N[a * 3 + 2] * w + N[b * 3 + 2] * u + N[d * 3 + 2] * v; const nl = Math.hypot(nxx, nyy, nzz) || 1; nxx /= nl; nyy /= nl; nzz /= nl;
          c.ao = tmp[0]; c.sky = tmp[1]; c.edge = tmp[2]; c.gh = tmp[3]; c.ny = nyy; c.drip = (cue2[a * 4] * w + cue2[b * 4] * u + cue2[d * 4] * v); c.rnd = rnd; c.nx = nxx; c.nz = nzz; c.y = py; c.x = px; c.z = pz; c.obj = oi;
          if (acc > weight(c)) continue;
          if (grid) { const gi = Math.floor(px / cs), gj = Math.floor(py / cs), gl = Math.floor(pz / cs); let ok = true;
            for (let i = -1; i <= 1 && ok; i++) for (let j = -1; j <= 1 && ok; j++) for (let l = -1; l <= 1 && ok; l++) { const e = grid.get(gk(gi + i, gj + j, gl + l)); if (e) for (const q of e) if ((q[0] - px) ** 2 + (q[1] - py) ** 2 + (q[2] - pz) ** 2 < cs * cs) { ok = false; break; } }
            if (!ok) continue; const key = gk(gi, gj, gl); let e = grid.get(key); if (!e) grid.set(key, (e = [])); e.push([px, py, pz]); }
          out.push(px, py, pz, nxx, nyy, nzz, tmp[0], tmp[1], tmp[2], tmp[3], oi, t, rnd); cnt[oi]++;
          if (out.length / 13 >= cap) break;
        }
        if (out.length / 13 >= cap) break;
      }
      const n = out.length / 13, S = { count: n, pos: new Float32Array(n * 3), nrm: new Float32Array(n * 3), cue: new Float32Array(n * 4), obj: new Uint16Array(n), tri: new Uint32Array(n), rnd: new Float32Array(n), perObject: cnt };
      for (let i = 0; i < n; i++) { const o = i * 13; S.pos.set(out.slice(o, o + 3), i * 3); S.nrm.set(out.slice(o + 3, o + 6), i * 3); S.cue.set(out.slice(o + 6, o + 10), i * 4); S.obj[i] = out[o + 10]; S.tri[i] = out[o + 11]; S.rnd[i] = out[o + 12]; }
      return S;
    },
    /** the whole skin as one BufferGeometry (shared by every shell growth; do not dispose it per growth) */
    geometry() {
      if (skin._geo) return skin._geo;
      const g = new THREE.BufferGeometry(), gid = new Float32Array(nv), gobj = new Float32Array(nv * 2);
      for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) { const v = idx[t * 3 + k], ob = objects[triObj[t]]; gid[v] = ((ob.seed % 1000) / 1000); gobj[v * 2] = clamp((P[v * 3 + 1] - ob.min[1]) / Math.max(ob.max[1] - ob.min[1], 1e-3), 0, 1); gobj[v * 2 + 1] = ob.max[1] - ob.min[1]; }
      g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('gcue', new THREE.BufferAttribute(cue, 4)); g.setAttribute('gcue2', new THREE.BufferAttribute(cue2, 4)); g.setAttribute('gid', new THREE.BufferAttribute(gid, 1)); g.setAttribute('gsel', new THREE.BufferAttribute(new Float32Array(nv).fill(1), 1)); g.setAttribute('gobj', new THREE.BufferAttribute(gobj, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1));
      g.computeBoundingSphere(); g.userData.growth = true; return (skin._geo = g);
    },
    /** per-object numbers any rule can use: size, height, how much of its area is vertical wall */
    objectInfo() {
      if (skin._info) return skin._info; const info = objects.map((o) => ({ id: o.id, w: o.max[0] - o.min[0], d: o.max[2] - o.min[2], h: o.max[1] - o.min[1], base: o.min[1], area: o.area, wall: 0 })); const wallA = new Float64Array(objects.length);
      for (let t = 0; t < nt; t++) { const ny = FN[t * 3 + 1]; if (Math.abs(ny) < 0.2) wallA[triObj[t]] += triArea(P, idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]); } info.forEach((o, i) => { o.wall = wallA[i] / Math.max(o.area, 1e-6); }); return (skin._info = info);
    },
    /** a filter for the rule "a tall boxy thing" (a building, a tower, a silo): height, width and a share of vertical walls, by geometry only */
    towerFilter({ minHeight = 2.2, minWall = 0.3, minWidth = 1.2 } = {}) { const info = skin.objectInfo(), ok = new Set(objects.filter((o, i) => info[i].h >= minHeight && info[i].wall >= minWall && Math.min(info[i].w, info[i].d) >= minWidth).map((o) => o.id)); return (o) => ok.has(o.id); },
    /** group sample indices into cubic chunks (a field per chunk keeps frustum and distance culling local) */
    chunks(S, size = 8) {
      const m = new Map(); for (let i = 0; i < S.count; i++) { const k = Math.floor(S.pos[i * 3] / size) + ':' + Math.floor(S.pos[i * 3 + 1] / size) + ':' + Math.floor(S.pos[i * 3 + 2] / size); let e = m.get(k); if (!e) m.set(k, (e = { key: k, idx: [] })); e.idx.push(i); }
      return [...m.values()];
    },
    dispose() { skin._geo?.dispose(); },
  };
  return skin;
}

/** The weight spec every growth shares: a plain object read by the CPU samplers (weightFn) and by the shell shaders (see shell.js). All fields optional. */
export const DEFAULT_CUES = { drip: 0, gate: 0, base: 0, up: 0, upLo: 0.55, upHi: 0.95, down: 0, crevice: 0, cLo: 0.05, cHi: 0.6, sky: 0, sLo: 0.2, sHi: 0.9, dry: 0, edge: 0, ground: 0, hMin: 0, hMax: 1e4, hFade: 0.6, wall: 0 };
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** weight(c) from a spec: base + up x facing-up + crevice x enclosure + sky x exposure + edge x convex edges + wall x vertical faces + down x downward faces, faded by height */
export function weightFn(spec) {
  const s = { ...DEFAULT_CUES, ...spec };
  return (c) => {
    let w = s.base + s.up * ss(s.upLo, s.upHi, c.ny) + s.crevice * ss(s.cLo, s.cHi, c.ao) + s.sky * ss(s.sLo, s.sHi, c.sky) + s.edge * ss(0.05, 0.6, c.edge) + s.wall * (1 - ss(0.25, 0.7, Math.abs(c.ny))) + s.down * ss(-0.3, -0.8, c.ny) + s.ground * (1 - ss(0.2, 1.6, c.gh));
    w += s.drip * c.drip * (1 - ss(0.3, 0.75, Math.abs(c.ny))); w *= (1 - s.gate + s.gate * ss(0.2, 0.8, c.sky)); w *= ss(s.hMin - 0.15, s.hMin, c.gh) * (1 - ss(s.hMax, s.hMax + s.hFade * 4, c.gh)); return clamp(w, 0, 1);
  };
}
