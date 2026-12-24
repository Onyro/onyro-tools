// @part job: water and rock edges drawn by the view: chunk levels from screen size, a guard band that widens with the turn, the 6 s park rule for full-detail buffers view-water.js. ONE rule for the river ribbon's chunks (sea/water-river.js) and the rock skirts (gaps/rock-stones.js), the same numbers as the woods (view-woods.js, sse.js): - a CHUNK has levels 0 (full), 1, 2 (the floor: a few triangles, ALWAYS kept, so a camera turn has something correct to draw on the next frame); - the level comes from the screen size of its cells (pixels per metre from sse.js), not from distance; - what lies outside the frustum, widened by a guard band (fixed metres plus the angle the eye turns in turnS seconds), is not drawn, and its full-detail buffers are let go after parkMs; - the CPU keeps every level's data (index arrays, instance rows), so a chunk is uploaded in the same frame it is wanted: nothing is rebuilt while the user waits. Pure. levelFor(cellM, dist, ppr, levels, cellPx) the coarsest level whose cell (cellM x its step) is still under cellPx on screen; levels: [{ step }] guardRadius(dist, omega, K) metres a bounding sphere is widened by: guardM + dist * tan(omega * turnS) createPark(parkMs) { seen(id, now), due(now) -> ids unseen for parkMs, forget(id) } chunkSpans(s[], chunkM) row ranges [{ a, b }] of a line sampled at arc length s (b inclusive: neighbours share the boundary row) gridIndex(rows, cols, rowStep, colStep) the index of a rows x (cols+1) lattice sampled every rowStep rows (the last row always kept) and colStep columns
import { pxPerRadian } from './sse.js';

export const VIEW_WATER = { chunkM: 48, parkMs: 6000, guardM: 24, turnS: 0.35, cellPx: 5, minPx: 0.8, levels: [{ step: 1 }, { step: 2 }, { step: 4 }] };

export function levelFor(cellM, dist, ppr, levels = VIEW_WATER.levels, cellPx = VIEW_WATER.cellPx) {
  const ppm = ppr / Math.max(1e-3, dist); let pick = 0;
  for (let i = 1; i < levels.length; i++) if (cellM * levels[i].step * ppm <= cellPx) pick = i; else break;
  return pick;
}
export const pprOf = (fov, height) => pxPerRadian({ fov, height });
export const guardRadius = (dist, omega = 0, K = VIEW_WATER) => K.guardM + dist * Math.tan(Math.min(1.2, Math.abs(omega) * K.turnS));

export function createPark(parkMs = VIEW_WATER.parkMs) {
  const last = new Map();
  return { seen(id, now) { last.set(id, now); }, forget(id) { last.delete(id); }, due(now) { const out = []; for (const [id, t] of last) if (now - t >= parkMs) out.push(id); return out; }, size: () => last.size };
}

export function chunkSpans(s, chunkM = VIEW_WATER.chunkM) {
  const out = []; let a = 0;
  for (let i = 1; i < s.length; i++) if (s[i] - s[a] >= chunkM || i === s.length - 1) { out.push({ a, b: i }); a = i; }
  return out.length ? out : [{ a: 0, b: Math.max(0, s.length - 1) }];
}

export function gridIndex(rows, cols, rowStep = 1, colStep = 1) {
  const R = []; for (let r = 0; r < rows; r += rowStep) R.push(r); if (R[R.length - 1] !== rows - 1) R.push(rows - 1);
  const C = []; for (let c = 0; c <= cols; c += colStep) C.push(c); if (C[C.length - 1] !== cols) C.push(cols);
  const idx = [], W = cols + 1;
  for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < C.length - 1; j++) {
    const a = R[i] * W + C[j], b = R[i] * W + C[j + 1], c = R[i + 1] * W + C[j], d = R[i + 1] * W + C[j + 1];
    idx.push(a, b, c, b, d, c);
  }
  return idx;
}
export const viewWaterOff = () => /[?&]viewwater=0/.test(globalThis.location?.search ?? '');
/** the eye's turn rate, rad/s, from the camera's world matrix elements (the forward column) and the time in ms: update(elements, now) -> omega */
export function createTurnRate() {
  let last = null, t = 0, w = 0;
  return { update(e, now) { const f = [e[8], e[9], e[10]]; if (last && now > t + 1) { const d = Math.min(1, Math.max(-1, f[0] * last[0] + f[1] * last[1] + f[2] * last[2])); w = Math.acos(d) / ((now - t) / 1000); last = f; t = now; } else if (!last) { last = f; t = now; } return w; } };
}

/*
 * THE HEARTBEAT:
 * one zero-area triangle with the water's own material and vertex layout, never culled, never hidden; it draws nothing and is what handles L.water.mesh and keeps update(camera) running. like: a chunk's geometry
 */
export function heartbeat(THREE, like, attach, name) {
  const g = new THREE.BufferGeometry();
  for (const k in like.attributes) { const it = like.attributes[k].itemSize; g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(3 * it), it)); }
  g.setIndex([0, 1, 2]); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  const m = attach(new THREE.Mesh(g)); m.name = name; m.frustumCulled = false; m.userData.noMirror = true; return m;
}

/*
 * BURY, SWEEP: update(camera) runs inside a draw's onBeforeRender, so a buffer disposed there may already be in the frame's recorded commands.
 * A buffer is let go ms later (default 250: several frames), never in the call that stopped using it. bury(fn) queues the dispose; sweep(now) runs those that are old enough.
 */
export function createGrave(ms = 250) {
  const q = [];
  return { bury(fn, now = performance.now()) { q.push([now, fn]); }, sweep(now = performance.now()) { while (q.length && now - q[0][0] >= ms) { try { q.shift()[1](); } catch { /* already gone */ } } }, size: () => q.length };
}
