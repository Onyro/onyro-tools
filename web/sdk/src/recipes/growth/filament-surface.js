// The surface the Filament wrap walks on (growth/filament.js): any scene's meshes as ONE welded set of triangles, built in slices so the page never freezes. const S = await buildSurface(THREE, meshes, { tier, groundY }) S = { P, N, idx, FN, nt, nv, triObj, objects, min, max, unit, ground, sample(), blocked(a, b), stats } What it does that the growth skin (skin.js) does not: clusters an assembly of many small parts (a building modelled as 170 pieces, a forest of touching trees) is one CLUSTER: objects whose boxes touch are joined, and a cluster of ten or more parts much smaller than itself (the median part under an eighth of the cluster) is replaced by a SHELL, a smooth surface around the whole assembly. Strands then run the length of the whole form instead of ending at every little mesh. repeated objects that are copies of one geometry (a row of lamp posts, 609 trees) are tagged with a group, so the strands can share a flow and only some of them get a tree of their own. cheap no cue rays and no tessellation (the walker crosses triangles of any size); Every random choice is a hash of an object's id: the same meshes always give the same surface.
import { mulberry, hashSeed, clamp } from '../util.js';

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
/** a yield point: after `ms` of work, wait for the next animation frame (the page keeps drawing while the surface and the strands are made) */
export function slicer(ms = 6) {
  let t = now(); const raf = typeof requestAnimationFrame === 'function';
  const next = () => new Promise((r) => { let done = false; const go = () => { if (!done) { done = true; r(); } }; if (raf) requestAnimationFrame(go); setTimeout(go, raf ? 50 : 0); });
  const s = async () => { if (now() - t > ms) { await next(); t = now(); } }; s.spent = () => now() - t; return s;
}

// ------------------------------------------------------------------------------------------------ distance transform (squared, voxel units), Felzenszwalb & Huttenlocher, one axis at a time
function edt1(f, n, d, v, z) {
  let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
  for (let q = 1; q < n; q++) { let s; do { const p = v[k]; s = (f[q] + q * q - (f[p] + p * p)) / (2 * q - 2 * p); } while (s <= z[k] && --k >= 0); k++; v[k] = q; z[k] = s; z[k + 1] = Infinity; }
  k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const p = v[k]; d[q] = (q - p) * (q - p) + f[p]; }
}
async function edt3(g, nx, ny, nz, slice) {
  const m = Math.max(nx, ny, nz), f = new Float64Array(m), d = new Float64Array(m), v = new Int32Array(m), z = new Float64Array(m + 1);
  for (let k = 0; k < nz; k++) { for (let j = 0; j < ny; j++) { const o = (k * ny + j) * nx; for (let i = 0; i < nx; i++) f[i] = g[o + i]; edt1(f, nx, d, v, z); for (let i = 0; i < nx; i++) g[o + i] = d[i]; } await slice(); }
  for (let k = 0; k < nz; k++) { for (let i = 0; i < nx; i++) { for (let j = 0; j < ny; j++) f[j] = g[(k * ny + j) * nx + i]; edt1(f, ny, d, v, z); for (let j = 0; j < ny; j++) g[(k * ny + j) * nx + i] = d[j]; } await slice(); }
  for (let j = 0; j < ny; j++) { for (let i = 0; i < nx; i++) { for (let k = 0; k < nz; k++) f[k] = g[(k * ny + j) * nx + i]; edt1(f, nz, d, v, z); for (let k = 0; k < nz; k++) g[(k * ny + j) * nx + i] = d[k]; } await slice(); }
}

// ------------------------------------------------------------------------------------------------ the shell of a cluster: voxels, distance, outside, surface nets
async function shellOf(meshes, lo, hi, res, slice) {
  const ext = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]], cell = Math.max(ext[0], ext[1], ext[2]) / res, pad = 3, o = lo.map((x) => x - pad * cell);
  const nx = Math.ceil(ext[0] / cell) + 2 * pad + 1, ny = Math.ceil(ext[1] / cell) + 2 * pad + 1, nz = Math.ceil(ext[2] / cell) + 2 * pad + 1, NV = nx * ny * nz, g = new Float32Array(NV).fill(1e20);
  const at = (i, j, k) => (k * ny + j) * nx + i, mark = (x, y, z) => { const i = Math.round((x - o[0]) / cell - 0.5), j = Math.round((y - o[1]) / cell - 0.5), k = Math.round((z - o[2]) / cell - 0.5); if (i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz) g[at(i, j, k)] = 0; };
  // mark: points on every triangle at half a voxel apart
  const a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0], e = new Float32Array(16);
  for (const m of meshes) {
    const pa = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : pa.count; m.matrixWorld.toArray(e);
    const tw = (i, out) => { const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i); out[0] = e[0] * x + e[4] * y + e[8] * z + e[12]; out[1] = e[1] * x + e[5] * y + e[9] * z + e[13]; out[2] = e[2] * x + e[6] * y + e[10] * z + e[14]; };
    for (let t = 0; t + 2 < n; t += 3) {
      tw(ix ? ix.getX(t) : t, a); tw(ix ? ix.getX(t + 1) : t + 1, b); tw(ix ? ix.getX(t + 2) : t + 2, c);
      const L = Math.max(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]), Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2])), s = Math.min(400, Math.ceil(L / (cell * 0.5)));
      for (let u = 0; u <= s; u++) for (let v = 0; v <= s - u; v++) { const fu = u / s || 0, fv = v / s || 0, fw = 1 - fu - fv; mark(a[0] * fw + b[0] * fu + c[0] * fv, a[1] * fw + b[1] * fu + c[1] * fv, a[2] * fw + b[2] * fu + c[2] * fv); }
      if ((t & 1023) === 0) await slice();
    }
  }
  await edt3(g, nx, ny, nz, slice); for (let i = 0; i < NV; i++) g[i] = Math.sqrt(g[i]);
  // the outside: flood from the border through voxels farther than the shell's offset; what it cannot reach (inside walls, closed rooms) is solid
  const iso = 1.1, out = new Uint8Array(NV), stack = new Int32Array(NV); let sp = 0;
  const push = (q) => { if (!out[q] && g[q] > iso) { out[q] = 1; stack[sp++] = q; } };
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (i === 0 || j === 0 || k === 0 || i === nx - 1 || j === ny - 1 || k === nz - 1) push(at(i, j, k));
  let steps = 0; while (sp) { const q = stack[--sp], i = q % nx, j = ((q / nx) | 0) % ny, k = (q / (nx * ny)) | 0; if (i > 0) push(q - 1); if (i < nx - 1) push(q + 1); if (j > 0) push(q - nx); if (j < ny - 1) push(q + nx); if (k > 0) push(q - nx * ny); if (k < nz - 1) push(q + nx * ny); if ((++steps & 65535) === 0) await slice(); }
  for (let q = 0; q < NV; q++) g[q] = out[q] || g[q] <= iso ? g[q] - iso : -1;
  // surface nets: one vertex per cell the surface crosses (the mean of the crossings on its edges), one quad per crossed edge
  const vid = new Int32Array(NV).fill(-1), P = [], Nn = [], corners = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], val = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) { for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let inside = 0; for (let c8 = 0; c8 < 8; c8++) { const [di, dj, dk] = corners[c8]; val[c8] = g[at(i + di, j + dj, k + dk)]; if (val[c8] < 0) inside++; }
    if (inside === 0 || inside === 8) continue; let sx = 0, sy = 0, sz = 0, cnt = 0;
    for (const [p, q] of edges) { const vp = val[p], vq = val[q]; if ((vp < 0) === (vq < 0)) continue; const t = vp / (vp - vq), A = corners[p], B = corners[q]; sx += A[0] + (B[0] - A[0]) * t; sy += A[1] + (B[1] - A[1]) * t; sz += A[2] + (B[2] - A[2]) * t; cnt++; }
    const gx = (val[1] - val[0] + val[3] - val[2] + val[5] - val[4] + val[7] - val[6]), gy = (val[2] - val[0] + val[3] - val[1] + val[6] - val[4] + val[7] - val[5]), gz = (val[4] - val[0] + val[5] - val[1] + val[6] - val[2] + val[7] - val[3]), gl = Math.hypot(gx, gy, gz) || 1;
    vid[at(i, j, k)] = P.length / 3; P.push(o[0] + (i + 0.5 + sx / cnt) * cell, o[1] + (j + 0.5 + sy / cnt) * cell, o[2] + (k + 0.5 + sz / cnt) * cell); Nn.push(gx / gl, gy / gl, gz / gl);
  } await slice(); }
  const idx = [], quad = (q0, q1, q2, q3, flip) => { if (q0 < 0 || q1 < 0 || q2 < 0 || q3 < 0) return; if (flip) idx.push(q0, q2, q1, q0, q3, q2); else idx.push(q0, q1, q2, q0, q2, q3); };
  for (let k = 1; k < nz - 1; k++) { for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a0 = g[at(i, j, k)] < 0;
    if (i < nx - 1 && a0 !== (g[at(i + 1, j, k)] < 0)) quad(vid[at(i, j - 1, k - 1)], vid[at(i, j, k - 1)], vid[at(i, j, k)], vid[at(i, j - 1, k)], !a0);
    if (j < ny - 1 && a0 !== (g[at(i, j + 1, k)] < 0)) quad(vid[at(i - 1, j, k - 1)], vid[at(i - 1, j, k)], vid[at(i, j, k)], vid[at(i, j, k - 1)], !a0);
    if (k < nz - 1 && a0 !== (g[at(i, j, k + 1)] < 0)) quad(vid[at(i - 1, j - 1, k)], vid[at(i, j - 1, k)], vid[at(i, j, k)], vid[at(i - 1, j, k)], !a0);
  } await slice(); }
  // every triangle faces the way the distance grows (outward), whatever the winding above came out as; then two passes of smoothing
  const Pf = new Float32Array(P), Nf = new Float32Array(Nn), I = new Uint32Array(idx);
  for (let t = 0; t < I.length; t += 3) { const ia = I[t], ib = I[t + 1], ic = I[t + 2], ux = Pf[ib * 3] - Pf[ia * 3], uy = Pf[ib * 3 + 1] - Pf[ia * 3 + 1], uz = Pf[ib * 3 + 2] - Pf[ia * 3 + 2], vx = Pf[ic * 3] - Pf[ia * 3], vy = Pf[ic * 3 + 1] - Pf[ia * 3 + 1], vz = Pf[ic * 3 + 2] - Pf[ia * 3 + 2];
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx, dn = fx * (Nf[ia * 3] + Nf[ib * 3] + Nf[ic * 3]) + fy * (Nf[ia * 3 + 1] + Nf[ib * 3 + 1] + Nf[ic * 3 + 1]) + fz * (Nf[ia * 3 + 2] + Nf[ib * 3 + 2] + Nf[ic * 3 + 2]); if (dn < 0) { I[t + 1] = ic; I[t + 2] = ib; } }
  const nv = Pf.length / 3, nb = Array.from({ length: nv }, () => new Set()); for (let t = 0; t < I.length; t += 3) for (let q = 0; q < 3; q++) { nb[I[t + q]].add(I[t + (q + 1) % 3]); nb[I[t + q]].add(I[t + (q + 2) % 3]); }
  for (let it = 0; it < 2; it++) { const prev = Pf.slice(); for (let v = 0; v < nv; v++) { const s = nb[v]; if (!s.size) continue; let x = 0, y = 0, z = 0; for (const w of s) { x += prev[w * 3]; y += prev[w * 3 + 1]; z += prev[w * 3 + 2]; } Pf[v * 3] = prev[v * 3] * 0.5 + x / s.size * 0.5; Pf[v * 3 + 1] = prev[v * 3 + 1] * 0.5 + y / s.size * 0.5; Pf[v * 3 + 2] = prev[v * 3 + 2] * 0.5 + z / s.size * 0.5; } await slice(); }
  return { P: Pf, N: Nf, idx: I, cell, voxels: NV };
}

// ------------------------------------------------------------------------------------------------ the surface
export async function buildSurface(THREE, meshes, o = {}) {
  const t0 = now(), slice = slicer(o.sliceMs ?? 6), tier = o.tier ?? 'desktop', res = o.shellRes ?? (tier === 'phone' ? 44 : tier === 'high' ? 96 : 76), stats = { meshes: meshes.length };
  // ---- objects (one per mesh), the scene's bounds and scale
  const objs = [], ids = new Set(), bx = new THREE.Box3(), wp = new THREE.Vector3(), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const m of meshes) {
    if (!m?.geometry?.attributes?.position) continue; m.updateWorldMatrix?.(true, false); if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); bx.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld); wp.setFromMatrixPosition(m.matrixWorld);
    let id = `${m.name || 'mesh'}@${Math.round(wp.x * 10)},${Math.round(wp.y * 10)},${Math.round(wp.z * 10)}`; if (ids.has(id)) { let k = 2; while (ids.has(id + '#' + k)) k++; id += '#' + k; } ids.add(id);
    const mn = bx.min.toArray(), mx = bx.max.toArray(); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], mn[k]); hi[k] = Math.max(hi[k], mx[k]); }
    objs.push({ id, seed: hashSeed(id), mesh: m, min: mn, max: mx, geo: m.geometry.uuid, size: Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) });
  }
  if (!objs.length) throw new Error('filament: nothing to wrap');
  const ext = Math.max(hi[0] - lo[0], hi[2] - lo[2], 1e-3), sizes = objs.filter((ob) => ob.size <= ext * 0.5 && ob.max[1] - ob.min[1] >= 0.15 * Math.max(ob.max[0] - ob.min[0], ob.max[2] - ob.min[2])).map((ob) => ob.size).sort((a, b) => a - b);
  const unit = o.unit ?? (sizes.length ? clamp(sizes[sizes.length >> 1] / 2.2, 0.01, 30) : clamp(ext / 60, 0.01, 30)), ground = o.groundY ?? lo[1];
  for (const ob of objs) { const w = ob.max[0] - ob.min[0], h = ob.max[1] - ob.min[1], d = ob.max[2] - ob.min[2]; ob.ground = h < 0.15 * Math.max(w, d) && ob.min[1] < ground + 0.6 * unit; }
  // ---- repeated geometry: copies of one mesh share a group
  const byGeo = new Map(); for (const ob of objs) byGeo.set(ob.geo, (byGeo.get(ob.geo) ?? 0) + 1);
  // ---- clusters: boxes that touch (a sweep along x), the ground left out
  const parent = objs.map((_, i) => i), find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; }, gap = 0.03 * unit;
  const order = objs.map((_, i) => i).filter((i) => !objs[i].ground).sort((a, b) => objs[a].min[0] - objs[b].min[0]), active = [];
  for (const i of order) {
    const A = objs[i]; for (let q = active.length - 1; q >= 0; q--) if (objs[active[q]].max[0] < A.min[0] - gap) active.splice(q, 1);
    for (const j of active) { const B = objs[j]; if (A.min[1] <= B.max[1] + gap && B.min[1] <= A.max[1] + gap && A.min[2] <= B.max[2] + gap && B.min[2] <= A.max[2] + gap) { const ra = find(i), rb = find(j); if (ra !== rb) parent[ra] = rb; } }
    active.push(i); if ((i & 255) === 0) await slice();
  }
  const groups = new Map(); for (const i of order) { const r = find(i); (groups.get(r) ?? groups.set(r, []).get(r)).push(i); }
  const shells = [];
  for (const members of groups.values()) {
    if (members.length < 10) continue; const cl = [Infinity, Infinity, Infinity], ch = [-Infinity, -Infinity, -Infinity]; for (const i of members) for (let k = 0; k < 3; k++) { cl[k] = Math.min(cl[k], objs[i].min[k]); ch[k] = Math.max(ch[k], objs[i].max[k]); }
    const csize = Math.max(ch[0] - cl[0], ch[1] - cl[1], ch[2] - cl[2]), ms = members.map((i) => objs[i].size).sort((a, b) => a - b); if (ms[ms.length >> 1] > 0.12 * csize) continue;   // an assembly of many small parts (a model in pieces, a forest), not a row of houses
    shells.push({ members, lo: cl, hi: ch, size: csize });
  }
  // ---- triangles: plain objects welded, shells built
  const inShell = new Uint8Array(objs.length); for (const s of shells) for (const i of s.members) inShell[i] = 1;
  const P = [], N = [], T = [], TO = [], key = new Map(), q = Math.max(ext, 1e-3) * 2e-6, e = new Float32Array(16), v = [0, 0, 0], outObjs = [], remap = new Int32Array(objs.length).fill(-1);
  for (let oi = 0; oi < objs.length; oi++) {
    if (inShell[oi]) continue; const ob = objs[oi], m = ob.mesh, pa = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : pa.count, map = new Int32Array(pa.count).fill(-1); m.matrixWorld.toArray(e);
    const no = outObjs.length; remap[oi] = no; outObjs.push({ id: ob.id, seed: ob.seed, min: ob.min, max: ob.max, size: ob.size, ground: ob.ground, group: (byGeo.get(ob.geo) ?? 1) >= 12 ? ob.geo : null, copies: byGeo.get(ob.geo) ?? 1 });
    const vid = (i) => { let r = map[i]; if (r >= 0) return r; const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i); v[0] = e[0] * x + e[4] * y + e[8] * z + e[12]; v[1] = e[1] * x + e[5] * y + e[9] * z + e[13]; v[2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      const k = Math.round(v[0] / q) + ',' + Math.round(v[1] / q) + ',' + Math.round(v[2] / q); r = key.get(k); if (r == null) { r = P.length / 3; key.set(k, r); P.push(v[0], v[1], v[2]); } map[i] = r; return r; };
    for (let t = 0; t + 2 < n; t += 3) { const a = vid(ix ? ix.getX(t) : t), b = vid(ix ? ix.getX(t + 1) : t + 1), c = vid(ix ? ix.getX(t + 2) : t + 2); if (a === b || b === c || a === c) continue; T.push(a, b, c); TO.push(no); if ((t & 4095) === 0) await slice(); }
  }
  const shellInfo = [];
  for (const s of shells) {
    const sh = await shellOf(s.members.map((i) => objs[i].mesh), s.lo, s.hi, res, slice), base = P.length / 3, no = outObjs.length, id = 'cluster:' + objs[s.members[0]].id;
    outObjs.push({ id, seed: hashSeed(id), min: s.lo, max: s.hi, size: s.size, ground: false, shell: true, parts: s.members.length, group: null, copies: 1 });
    for (let i = 0; i < sh.P.length; i++) P.push(sh.P[i]); for (let i = 0; i < sh.idx.length; i += 3) { T.push(sh.idx[i] + base, sh.idx[i + 1] + base, sh.idx[i + 2] + base); TO.push(no); }
    shellInfo.push({ parts: s.members.length, tris: sh.idx.length / 3, cell: +sh.cell.toFixed(4), voxels: sh.voxels, normals: sh.N, base }); await slice();
  }
  // ---- normals, areas
  const Pf = new Float32Array(P), idx = new Uint32Array(T), triObj = new Uint32Array(TO), nv = Pf.length / 3, nt = idx.length / 3, FN = new Float32Array(nt * 3), Nf = new Float32Array(nv * 3), area = new Float32Array(nt);
  for (let t = 0; t < nt; t++) {
    const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2], ux = Pf[b * 3] - Pf[a * 3], uy = Pf[b * 3 + 1] - Pf[a * 3 + 1], uz = Pf[b * 3 + 2] - Pf[a * 3 + 2], vx = Pf[c * 3] - Pf[a * 3], vy = Pf[c * 3 + 1] - Pf[a * 3 + 1], vz = Pf[c * 3 + 2] - Pf[a * 3 + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); area[t] = l / 2; if (l > 0) { nx /= l; ny /= l; nz /= l; } FN[t * 3] = nx; FN[t * 3 + 1] = ny; FN[t * 3 + 2] = nz;
    for (const w of [a, b, c]) { Nf[w * 3] += nx * l; Nf[w * 3 + 1] += ny * l; Nf[w * 3 + 2] += nz * l; }
    if ((t & 16383) === 0) await slice();
  }
  for (let w = 0; w < nv; w++) { const l = Math.hypot(Nf[w * 3], Nf[w * 3 + 1], Nf[w * 3 + 2]) || 1; Nf[w * 3] /= l; Nf[w * 3 + 1] /= l; Nf[w * 3 + 2] /= l; }
  // ---- a coarse grid of triangles: does a segment pass through anything?
  const GC = Math.max(ext, hi[1] - lo[1]) / 48, gk = (i, j, k) => (i * 1031 + j) * 1031 + k, tgrid = new Map();
  for (let t = 0; t < nt; t++) {
    const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2]; const i0 = Math.floor((Math.min(Pf[a * 3], Pf[b * 3], Pf[c * 3]) - lo[0]) / GC), i1 = Math.floor((Math.max(Pf[a * 3], Pf[b * 3], Pf[c * 3]) - lo[0]) / GC);
    const j0 = Math.floor((Math.min(Pf[a * 3 + 1], Pf[b * 3 + 1], Pf[c * 3 + 1]) - lo[1]) / GC), j1 = Math.floor((Math.max(Pf[a * 3 + 1], Pf[b * 3 + 1], Pf[c * 3 + 1]) - lo[1]) / GC), k0 = Math.floor((Math.min(Pf[a * 3 + 2], Pf[b * 3 + 2], Pf[c * 3 + 2]) - lo[2]) / GC), k1 = Math.floor((Math.max(Pf[a * 3 + 2], Pf[b * 3 + 2], Pf[c * 3 + 2]) - lo[2]) / GC);
    if ((i1 - i0 + 1) * (j1 - j0 + 1) * (k1 - k0 + 1) > 4096) continue;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) { const kk = gk(i, j, k); let l = tgrid.get(kk); if (!l) tgrid.set(kk, (l = [])); l.push(t); }
    if ((t & 8191) === 0) await slice();
  }
  /** true when the segment a -> b (its middle part, `ends` of it left out at each end) passes through a triangle */
  const blocked = (A, B, ends = 0.1) => {
    const dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], L = Math.hypot(dx, dy, dz), steps = Math.ceil(L / (GC * 0.5)) + 1, seen = new Set();
    for (let s = 0; s <= steps; s++) { const u = s / steps, i = Math.floor((A[0] + dx * u - lo[0]) / GC), j = Math.floor((A[1] + dy * u - lo[1]) / GC), k = Math.floor((A[2] + dz * u - lo[2]) / GC), l = tgrid.get(gk(i, j, k)); if (!l) continue;
      for (const t of l) { if (seen.has(t)) continue; seen.add(t); const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2];
        const e1x = Pf[b * 3] - Pf[a * 3], e1y = Pf[b * 3 + 1] - Pf[a * 3 + 1], e1z = Pf[b * 3 + 2] - Pf[a * 3 + 2], e2x = Pf[c * 3] - Pf[a * 3], e2y = Pf[c * 3 + 1] - Pf[a * 3 + 1], e2z = Pf[c * 3 + 2] - Pf[a * 3 + 2];
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-12) continue; const inv = 1 / det;
        const tx = A[0] - Pf[a * 3], ty = A[1] - Pf[a * 3 + 1], tz = A[2] - Pf[a * 3 + 2], uu = (tx * px + ty * py + tz * pz) * inv; if (uu < 0 || uu > 1) continue;
        const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, vv = (dx * qx + dy * qy + dz * qz) * inv; if (vv < 0 || uu + vv > 1) continue;
        const tt = (e2x * qx + e2y * qy + e2z * qz) * inv; if (tt > ends && tt < 1 - ends) return true; } }
    return false;
  };
  // ---- area-weighted points, seeded per object (an object's points never depend on another object)
  function sample({ density = 1, weight = () => 1, seed = 1, salt = 0, cap = 1e6 } = {}) {
    let total = 0; for (let t = 0; t < nt; t++) total += area[t]; const dens = Math.min(density, cap / Math.max(total, 1e-9) * 1.2), rngs = outObjs.map((ob) => mulberry(hashSeed(ob.id, (seed * 7919 + salt * 104729) | 0))), out = [], c = { ny: 0, gh: 0, rnd: 0 };
    for (let t = 0; t < nt; t++) {
      const oi = triObj[t], rng = rngs[oi], a = idx[t * 3], b = idx[t * 3 + 1], d = idx[t * 3 + 2]; let k = Math.floor(Math.min(area[t] * dens, 256) + rng());
      for (; k > 0; k--) { let u = rng(), w = rng(); if (u + w > 1) { u = 1 - u; w = 1 - w; } const z = 1 - u - w, rnd = rng(), acc = rng(), px = Pf[a * 3] * z + Pf[b * 3] * u + Pf[d * 3] * w, py = Pf[a * 3 + 1] * z + Pf[b * 3 + 1] * u + Pf[d * 3 + 1] * w, pz = Pf[a * 3 + 2] * z + Pf[b * 3 + 2] * u + Pf[d * 3 + 2] * w;
        c.ny = FN[t * 3 + 1]; c.gh = py - ground; c.rnd = rnd; if (acc > weight(c, outObjs[oi])) continue; out.push(px, py, pz, FN[t * 3], FN[t * 3 + 1], FN[t * 3 + 2], oi, t, rnd); if (out.length / 9 >= cap) break; }
      if (out.length / 9 >= cap) break;
    }
    const n = out.length / 9, S = { count: n, pos: new Float32Array(n * 3), nrm: new Float32Array(n * 3), obj: new Uint32Array(n), tri: new Uint32Array(n), rnd: new Float32Array(n) };
    for (let i = 0; i < n; i++) { const o9 = i * 9; S.pos[i * 3] = out[o9]; S.pos[i * 3 + 1] = out[o9 + 1]; S.pos[i * 3 + 2] = out[o9 + 2]; S.nrm[i * 3] = out[o9 + 3]; S.nrm[i * 3 + 1] = out[o9 + 4]; S.nrm[i * 3 + 2] = out[o9 + 5]; S.obj[i] = out[o9 + 6]; S.tri[i] = out[o9 + 7]; S.rnd[i] = out[o9 + 8]; }
    return S;
  }
  stats.ms = Math.round(now() - t0); stats.tris = nt; stats.verts = nv; stats.objects = outObjs.length; stats.shells = shellInfo.map((s) => ({ parts: s.parts, tris: s.tris, cell: s.cell, voxels: s.voxels })); stats.unit = +unit.toFixed(3);
  stats.repeated = [...byGeo.values()].filter((n) => n >= 12).reduce((a, n) => a + n, 0);
  return { P: Pf, N: Nf, idx, FN, nt, nv, triObj, objects: outObjs, min: lo, max: hi, unit, ground, area, sample, blocked, stats };
}
