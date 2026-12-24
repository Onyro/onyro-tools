// tip-puffs.js: PUFFS ON BRANCH TIPS FOR ANY TREE. One knob set for every recipe that has tips (TIP_PUFF_SCHEMA: none, cotton or cumulus, size, density, colour, how many); the tips are found on the BUILT object, so no recipe needs code of its own: the crown's outer shell (the upper part of the object) is cut into cells and each cell's vertex farthest from the crown's centre is a tip (an InstancedMesh's instances count as vertices). The puffs are drawn by sdk/src/light/clouds-puffs.js (one draw for all of them; its march works in world space, so its mesh stays at the scene's origin with the world positions in its points). TIP_PUFF_SCHEMA the shared knob shape (tier, words): tipPuffs, puffSize, puffDensity, puffColour, puffCount tipsOf(THREE, object, { count, size, frame }) -> { points: Float32Array (x, y, z, r) in `frame`'s space (default the object's own), axes: Float32Array (x, y, z), n } puffsAt(env, { tips, matrices, knobs, max }) -> Promise<puffs mesh | null> tips: tipsOf's result in a member's own space; matrices: a world Matrix4 per instance (nearest first) attachTipPuffs(env, object, knobs, { scene }) -> Promise<{ mesh, refresh(), dispose() } | null> one placed object: its tips in world space, the mesh added to `scene` wantsPuffs(knobs) -> 'cotton' | 'cumulus' | null
export const TIP_PUFF_SCHEMA = {
  tipPuffs: { type: 'string', default: 'none', enum: ['none', 'cotton', 'cumulus'], desc: 'puffs on the branch tips: none, cotton candy (spun sugar, light glowing through) or small cumulus (cauliflower lobes)', plain: 'Tip puffs', group: 'tips', tier: 'essential', words: ['cotton candy tips', 'cloud puffs on the tips', 'puffy tips'] },
  puffSize: { type: 'number', default: 1, min: 0.2, max: 3, step: 0.01, desc: 'how big each puff is: 1 is under half the gap to the next tip and at most 18 cm', plain: 'Puff size', group: 'tips', tier: 'essential', words: ['bigger puffs', 'smaller puffs'] },
  puffDensity: { type: 'number', default: 1, min: 0.1, max: 3, step: 0.01, desc: 'puffs per tip: 1 is one soft cluster on every tip, 2 adds a smaller one down each branch, 0.5 dresses half the tips', plain: 'Puff density', group: 'tips', tier: 'more', words: ['denser puffs', 'sparser puffs', 'more puffs per tip'] },
  puffColour: { type: 'color', default: '#ffc9dc', desc: 'the puffs\' colour (the cumulus puffs take it as a tint over white)', plain: 'Puff colour', group: 'tips', tier: 'essential', words: ['pink puffs', 'white puffs'] },
  puffCount: { type: 'integer', default: 60, min: 4, max: 400, step: 1, desc: 'how many puffs one tree carries at most', plain: 'Puffs per tree', group: 'tips', tier: 'more', words: ['more puffs', 'fewer puffs'] },
};
export const wantsPuffs = (k) => (k?.tipPuffs === 'cotton' || k?.tipPuffs === 'cumulus' ? k.tipPuffs : null);
const val = (k, key) => k?.[key] ?? TIP_PUFF_SCHEMA[key].default;

/*
 * the tips of a built object: the crown's points (above 42 % of its height, outside 35 % of its radius)
 * binned on a fine grid (R / 14); a cell is a tip when its farthest-from-centre point is the farthest within 1.5 cells round it (a local end of a branch). A puff's radius is under 0.45 x the gap to the
 * nearest other tip (so no puff holds two tips), 0.1 x the crown radius and 0.18 m, times the size knob; `count` keeps the outermost tips. stats: { tips, crownR, maxR, gapMin }
 */
export function tipsOf(THREE, object, { count = 60, size = 1, frame = object } = {}) {
  object.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(frame.matrixWorld).invert(), M = new THREE.Matrix4(), I = new THREE.Matrix4(), v = new THREE.Vector3(), P = [];
  object.traverse((o) => { if (!o.isMesh || o.visible === false || o.name?.startsWith?.('tip-puffs')) return; const pos = o.geometry?.attributes?.position; if (!pos) return;
    if (o.isInstancedMesh) { const n = o.count, st = Math.max(1, Math.floor(n / 4000)); for (let i = 0; i < n; i += st) { o.getMatrixAt(i, I); M.multiplyMatrices(o.matrixWorld, I); v.setFromMatrixPosition(M).applyMatrix4(inv); P.push(v.x, v.y, v.z); } return; }
    M.multiplyMatrices(inv, o.matrixWorld); const st = Math.max(1, Math.floor(pos.count / 20000)); for (let i = 0; i < pos.count; i += st) { v.fromBufferAttribute(pos, i).applyMatrix4(M); P.push(v.x, v.y, v.z); } });
  const N = P.length / 3, none = { points: new Float32Array(0), axes: new Float32Array(0), n: 0, stats: { tips: 0 } }; if (N < 4) return none;
  let y0 = Infinity, y1 = -Infinity, cx = 0, cz = 0; for (let i = 0; i < N; i++) { y0 = Math.min(y0, P[i * 3 + 1]); y1 = Math.max(y1, P[i * 3 + 1]); cx += P[i * 3]; cz += P[i * 3 + 2]; } cx /= N; cz /= N;
  const H = Math.max(1e-3, y1 - y0), yb = y0 + H * 0.42, C = [cx, y0 + H * 0.68, cz];
  let R = 0; for (let i = 0; i < N; i++) if (P[i * 3 + 1] > yb) R = Math.max(R, Math.hypot(P[i * 3] - cx, P[i * 3 + 1] - C[1], P[i * 3 + 2] - cz));
  if (R < 1e-3) return none;
  const cell = R / 14, key = (a, b, c) => a + ',' + b + ',' + c, best = new Map();
  for (let i = 0; i < N; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; if (y <= yb) continue; const d = Math.hypot(x - C[0], y - C[1], z - C[2]); if (d < R * 0.35) continue;
    const a = Math.floor(x / cell), b = Math.floor(y / cell), c = Math.floor(z / cell), k = key(a, b, c), q = best.get(k); if (!q || d > q[3]) best.set(k, [x, y, z, d, a, b, c]); }
  const tips = [];
  for (const q of best.values()) { let top = true; for (let da = -1; da <= 1 && top; da++) for (let db = -1; db <= 1 && top; db++) for (let dc = -1; dc <= 1 && top; dc++) { if (!da && !db && !dc) continue; const o = best.get(key(q[4] + da, q[5] + db, q[6] + dc)); if (o && o[3] > q[3] && Math.hypot(o[0] - q[0], o[1] - q[1], o[2] - q[2]) < cell * 1.5) top = false; } if (top) tips.push(q); }
  tips.sort((a, b) => b[3] - a[3]); const T = tips.slice(0, Math.max(1, count)), n = T.length, points = new Float32Array(n * 4), axes = new Float32Array(n * 3);
  const cap = Math.min(R * 0.1, 0.18); let maxR = 0, gapMin = Infinity;
  T.forEach((t, i) => { let g = Infinity; for (let j = 0; j < n; j++) if (j !== i) g = Math.min(g, Math.hypot(T[j][0] - t[0], T[j][1] - t[1], T[j][2] - t[2])); gapMin = Math.min(gapMin, g);
    const r = Math.min(g * 0.45, Math.max(0.015, cap)) * size; maxR = Math.max(maxR, r); points.set([t[0], t[1], t[2], r], i * 4); const d = t[3] || 1; axes.set([(t[0] - C[0]) / d, (t[1] - C[1]) / d, (t[2] - C[2]) / d], i * 3); });
  return { points, axes, n, stats: { tips: n, found: tips.length, crownR: +R.toFixed(3), maxR: +maxR.toFixed(3), gapMin: +(isFinite(gapMin) ? gapMin : 0).toFixed(3) } };
}

let PUFFS = null; const puffsLib = () => (PUFFS ??= import('../light/clouds-puffs.js'));
/* puffs per tip: density 1 keeps one per tip, under 1 a share of the tips (seeded), over 1 adds smaller puffs stepped back down each branch (0.8 x the radius, 1.5 radii apart) */
export function perTip(tips, density = 1) {
  const d = Math.max(0, +density || 0), h = (i, k) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); }, P = [], A = [];
  for (let i = 0; i < tips.n; i++) { const want = Math.floor(d) + (h(i, 1) < d - Math.floor(d) ? 1 : 0), x = tips.points[i * 4], y = tips.points[i * 4 + 1], z = tips.points[i * 4 + 2], r = tips.points[i * 4 + 3], ax = tips.axes.subarray(i * 3, i * 3 + 3);
    for (let k = 0; k < want; k++) { const back = k * 1.5 * r, rr = k ? r * 0.8 : r; P.push(x - ax[0] * back, y - ax[1] * back, z - ax[2] * back, rr); A.push(ax[0], ax[1], ax[2]); } }
  return { ...tips, points: new Float32Array(P), axes: new Float32Array(A), n: P.length / 4 };
}
/** puffs over many instances of one member: its tips (its own space) carried by each instance's world matrix, nearest instances first, at most `max` puffs */
export async function puffsAt({ THREE, TSL }, { tips, matrices, knobs = {}, max = 1500, sunDir = null } = {}) {
  const kind = wantsPuffs(knobs); if (!kind || !tips?.n || !matrices?.length) return null;
  tips = perTip(tips, val(knobs, 'puffDensity'));   /* the density knob is puffs per tip (count = tips x density), each a small soft cluster at its tip */
  const per = tips.n, n = Math.min(matrices.length * per, max), pts = new Float32Array(n * 4), ax = new Float32Array(n * 3), v = new THREE.Vector3(), a = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(); let k = 0;
  for (const m of matrices) { m.decompose(v, Q, S); const s = (Math.abs(S.x) + Math.abs(S.y) + Math.abs(S.z)) / 3; for (let i = 0; i < per && k < n; i++, k++) { v.set(tips.points[i * 4], tips.points[i * 4 + 1], tips.points[i * 4 + 2]).applyMatrix4(m); pts.set([v.x, v.y, v.z, tips.points[i * 4 + 3] * s], k * 4); a.set(tips.axes[i * 3], tips.axes[i * 3 + 1], tips.axes[i * 3 + 2]).applyQuaternion(Q); ax.set([a.x, a.y, a.z], k * 3); } if (k >= n) break; }
  const { createPuffs } = await puffsLib(), col = val(knobs, 'puffColour');
  const mesh = createPuffs({ THREE, TSL, points: pts.subarray(0, k * 4), axes: ax.subarray(0, k * 3), kind, colour: kind === 'cotton' ? col : new THREE.Color('#ffffff').lerp(new THREE.Color(col), 0.25), ...(sunDir ? { sunDir } : {}) });
  mesh.set({ density: kind === 'cotton' ? 1.1 : 1.4 }); mesh.name = 'tip-puffs:' + kind; mesh.userData.puffs = k; return mesh;
}
/** puffs on one placed object (a tree Add placed): its tips in world space; refresh() after it moves or regrows */
export async function attachTipPuffs(env, object, knobs, { scene, sunDir = null } = {}) {
  const { THREE } = env; if (!wantsPuffs(knobs) || !scene) return null; let mesh = null;
  const make = async () => { mesh?.removeFromParent(); mesh?.dispose?.(); const tips = tipsOf(THREE, object, { count: val(knobs, 'puffCount'), size: val(knobs, 'puffSize'), frame: scene }); mesh = await puffsAt(env, { tips, matrices: [new THREE.Matrix4()], knobs, max: Math.ceil(val(knobs, 'puffCount') * Math.max(1, val(knobs, 'puffDensity'))), sunDir }); if (mesh) mesh.userData.tips = tips.stats; if (mesh) scene.add(mesh); return mesh; };
  await make(); if (!mesh) return null;
  return { get mesh() { return mesh; }, refresh: make, dispose() { mesh?.removeFromParent(); mesh?.dispose?.(); mesh = null; } };
}
