// @part job: a flat grid of water (a lake) cut into blocks drawn by the view: culled, levelled by screen size, floor level always resident view-grid.js: the river ribbon's rule (sdk/src/speed/view-water.js) for a grid: nx x nz vertices, row-major, a quad kept when keep(i, j). The grid is cut into blocks of blockCells x blockCells quads (about blockM metres); each block is its own mesh with its own vertex slice and three index levels (1, 2, 4 quads a cell: a coarse quad is kept when any quad under it is), the floor (4) always resident; update(camera) draws a block only inside the frustum widened by the guard band, at the level its cell size on screen asks for, and lets the finer GPU index buffers go after parkMs out of view. The CPU keeps every level, so a turn uploads in the same frame. viewWaterOff() (?viewwater=0) draws one block, the whole grid, as before.
import { revOf } from './depth-mode.js';
import * as THREE from 'three';
import { VIEW_WATER, levelFor, pprOf, guardRadius, createPark, createTurnRate, createGrave } from './view-water.js';

/** the index of one block: lattice lines every `s` quads (the last kept), a coarse quad kept when keep() holds for any fine quad under it; wind: 'a' = (a, c, b, b, c, d) */
export function blockIndex(bw, bh, s, keep, i0, j0) {
  const X = [], Z = []; for (let i = 0; i < bw; i += s) X.push(i); X.push(bw); for (let j = 0; j < bh; j += s) Z.push(j); Z.push(bh);
  const W = bw + 1, idx = [];
  for (let b = 0; b < Z.length - 1; b++) for (let a = 0; a < X.length - 1; a++) {
    let k = false; for (let j = Z[b]; j < Z[b + 1] && !k; j++) for (let i = X[a]; i < X[a + 1]; i++) if (keep(i0 + i, j0 + j)) { k = true; break; }
    if (!k) continue;
    const p = Z[b] * W + X[a], q = Z[b] * W + X[a + 1], r = Z[b + 1] * W + X[a], t = Z[b + 1] * W + X[a + 1];
    idx.push(p, r, q, q, r, t);
  }
  return idx;
}

export function createGridChunks({ pos, attrs, nx, nz, step, keep, attach, blockM = VIEW_WATER.chunkM, name = 'grid-water' }) {
  const off = (globalThis.location?.search ?? '').includes('viewwater=0'), VW = VIEW_WATER, LV = [1, 2, 4];
  const B = off ? Math.max(nx, nz) : Math.max(4, Math.round(Math.max(4, blockM / step) / 4) * 4), group = new THREE.Group(), chunks = [];
  for (let j0 = 0; j0 < nz - 1; j0 += B) for (let i0 = 0; i0 < nx - 1; i0 += B) {
    const bw = Math.min(B, nx - 1 - i0), bh = Math.min(B, nz - 1 - j0), W = bw + 1, H = bh + 1, geo = new THREE.BufferGeometry();
    const P = new Float32Array(W * H * 3); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const s = ((j0 + j) * nx + i0 + i) * 3; P.set([pos[s], pos[s + 1], pos[s + 2]], (j * W + i) * 3); }
    geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
    for (const k in attrs) { const { array, item } = attrs[k], A = new Float32Array(W * H * item); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const s = ((j0 + j) * nx + i0 + i) * item; for (let c = 0; c < item; c++) A[(j * W + i) * item + c] = array[s + c]; } geo.setAttribute(k, new THREE.BufferAttribute(A, item)); }
    const cpu = (off ? [1] : LV).map((s) => Uint32Array.from(blockIndex(bw, bh, s, keep, i0, j0)));
    if (!cpu[0].length) { geo.dispose(); continue; }
    const mesh = attach(new THREE.Mesh(geo)); mesh.name = name; geo.setIndex(new THREE.BufferAttribute(cpu[0], 1)); geo.computeBoundingSphere();
    const c = { mesh, geo, cpu, gpu: new Array(cpu.length).fill(null), level: 0, sph: geo.boundingSphere.clone(), drawn: off }; c.gpu[0] = geo.index; group.add(mesh); chunks.push(c);
  }
  const last = chunks[0] ? chunks[0].cpu.length - 1 : 0, park = createPark(VW.parkMs), fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sp = new THREE.Sphere(), turn = createTurnRate(), grave = createGrave();
  const S = { id: name, chunks: chunks.length, shown: 0, tris: 0, levels: [0, 0, 0], parked: 0, uploads: 0, floorTris: chunks.reduce((s, c) => s + c.cpu[last].length / 3, 0), totalTris: chunks.reduce((s, c) => s + c.cpu[0].length / 3, 0), whole: off, bytes: () => { let vert = 0, idx = 0; for (const c of chunks) { if (!c.drawn) continue; for (const k in c.geo.attributes) vert += c.geo.attributes[k].array.byteLength; for (const a of c.gpu) if (a) idx += a.array.byteLength; } return { vert, idx }; } };
  let lastKey = '', nextPark = 0;
  function pick(camera) {
    if (off) return;
    grave.sweep();
    const t0 = performance.now(), e = camera.matrixWorld.elements, key = e.join() + camera.projectionMatrix.elements[5] + (camera.view?.fullHeight ?? ''), omega = turn.update(e, t0);
    if (key === lastKey && t0 < nextPark) return;
    lastKey = key; nextPark = t0 + 1000;
    pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm, THREE.WebGPUCoordinateSystem, revOf(camera));
    const cp = camera.position, ppr = pprOf(camera.fov ?? 50, camera.view?.fullHeight || globalThis.innerHeight || 1080);
    S.shown = 0; S.tris = 0; S.levels = [0, 0, 0];
    chunks.forEach((c, i) => {
      const d = Math.max(0.01, Math.hypot(c.sph.center.x - cp.x, c.sph.center.y - cp.y, c.sph.center.z - cp.z) - c.sph.radius);
      sp.center.copy(c.sph.center); sp.radius = c.sph.radius + guardRadius(d, omega, VW);
      if (!fr.intersectsSphere(sp)) { c.mesh.visible = false; return; }
      park.seen(i, t0);
      const L = levelFor(step, d, ppr, LV.map((s) => ({ step: s })), VW.cellPx);
      if (!c.gpu[L]) { c.gpu[L] = new THREE.BufferAttribute(c.cpu[L], 1); S.uploads++; }
      if (c.level !== L) { c.geo.setIndex(c.gpu[L]); c.level = L; }
      c.mesh.visible = true; c.drawn = true; S.shown++; S.levels[L]++; S.tris += c.cpu[L].length / 3;
    });
    for (const i of park.due(t0)) {
      const c = chunks[i]; park.forget(i);
      if (c.level !== last) { c.gpu[last] ??= new THREE.BufferAttribute(c.cpu[last], 1); c.geo.setIndex(c.gpu[last]); c.level = last; }
      for (let L = 0; L < last; L++) if (c.gpu[L]) { const a = c.gpu[L]; grave.bury(() => a.dispose?.()); c.gpu[L] = null; S.parked++; }
    }
  }
  (globalThis.__viewWater ??= new Set()).add(S);
  return { group, chunks, pick, stats: S, dispose() { for (const c of chunks) c.geo.dispose(); globalThis.__viewWater?.delete(S); } };
}
