// tiers-baked.js: the MIDDLE RING of the detail tiers: thousands of animated copies of a recipe, with no solver. recordVariant(ctx, field, { budget, loop, fps }) run one built recipe field for a few seconds and keep the motion of its strands as a LOOP: the lowest-ranked `budget` strands (the same rank the LOD uses: trunks before twigs), `loop` seconds at `fps` keyframes, the last second cross-faded into the first so it repeats without a seam, plus the mean pose. All of it is copied on the GPU into one storage buffer: (frames + 1) x particles x vec4. createBakedDraw(ctx, baked, capacity, { style }) draw that loop instanced. The recipe's own sweep styles (core.js makeSweep) are reused unchanged: they are given a pool-shaped object whose particle positions come from the baked buffer, per instance { position, yaw, scale, phase, tint } instead of from the solver. The displacement from the mean pose is NOT rotated with the instance (the wind blows the same way over every copy; a yawed copy still sways downwind), it is scaled with it. An instance is a record of 8 floats (x, y, z, yaw | scale, phase 0..1 of the loop, tint 0..1, 0). A per-frame visible list (the CPU frustum-culls a few thousand instances) says which ones are drawn: the sweeps' storage selection is static, ordered by visible index, and only `instanceCount` changes.
import { makeSweep } from './core.js';
import { S_SD } from './pack.js';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/** Cheaper geometry for the ring: fewer rings and sides, fewer fibres and leaf cards per strand. */
export function lowPoly(st, level = 1) {
  if (!level) return st;
  const o = { ...st };
  if (o.kind === 'tube') { o.rings = Math.min(o.rings ?? 12, 8); o.sides = Math.min(o.sides ?? 6, 4); } else if (o.kind === 'pillow') { o.rings = Math.min(o.rings ?? 12, 8); o.cols = Math.min(o.cols ?? 5, 3); } else if (o.kind === 'blade' || o.kind === 'ribbon') { o.rings = Math.min(o.rings ?? 6, 4); }
  if (o.bundle) o.bundle = { ...o.bundle, count: Math.max(2, Math.min(o.bundle.count, 4)) };
  if (o.repeat) o.repeat = Math.max(1, Math.min(o.repeat, 2));
  return o;
}

const selOf = (styles, strands, idx) => styles.map((st) => { const l = []; idx.forEach((n, c) => { if (!st.select || st.select(strands[n])) l.push(c); }); return l; });

/**
 * ctx: { THREE, TSL, renderer, wind }. field: a built, NOT streamed field (createField) of one proxy at the origin standing on y = 0.
 * Returns the baked loop (see createBakedDraw) and the geometry facts the cards need (bbox, kept strands).
 */
export async function recordVariant(ctx, field, o = {}) {
  const tS = performance.now();
  const { THREE, TSL, renderer, wind } = ctx, { Fn, instanceIndex, uniform, storage, float, uint, vec3, vec4, mix, clamp, Loop } = TSL;
  const pool = field.pool, S = pool.S, S1 = pool.S1, strands = pool.strands, N = pool.N;
  const budget = Math.max(4, o.budget ?? 48), fps = o.fps ?? 15, loop = o.loop ?? 2.4, T = Math.max(8, Math.round(loop * fps)), X = Math.max(2, Math.round((o.xfade ?? 0.4) * fps)), spf = Math.max(1, Math.round(60 / fps));
  // ---- which strands: the lowest ranks first (a tree keeps its trunk and branches, a field of grass keeps a random share), at most `budget`
  const order = strands.map((s, n) => n).sort((a, b) => (strands[a].rank ?? 0) - (strands[b].rank ?? 0) || a - b), idx = order.slice(0, Math.min(budget, N)).sort((a, b) => a - b), Nk = idx.length, Pk = Nk * S1;
  const widthComp = Math.min(3.2, Math.max(1, Math.sqrt(N / Math.max(Nk, 1)) * (o.widen ?? 0.8)));
  const sdA = pool.bufs.sdA.array, restA = pool.bufs.restA.array, cSD = new Float32Array(Nk * S_SD * 4), cRST = new Float32Array(Nk * S1 * 4), keepIdx = new Uint32Array(Pk);
  const bb = { minX: 1e9, maxX: -1e9, minY: 1e9, maxY: -1e9, minZ: 1e9, maxZ: -1e9 };
  idx.forEach((n, c) => {
    cSD.set(sdA.subarray(n * S_SD * 4, (n + 1) * S_SD * 4), c * S_SD * 4); cRST.set(restA.subarray(n * S1 * 4, (n + 1) * S1 * 4), c * S1 * 4);
    for (let k = 0; k < S1; k++) keepIdx[c * S1 + k] = n * S1 + k;
    if (sdA[n * S_SD * 4 + 21] < 0.5) for (let k = 0; k < S1; k++) { const x = sdA[n * S_SD * 4] + restA[(n * S1 + k) * 4], y = sdA[n * S_SD * 4 + 1] + restA[(n * S1 + k) * 4 + 1], z = sdA[n * S_SD * 4 + 2] + restA[(n * S1 + k) * 4 + 2]; bb.minX = Math.min(bb.minX, x); bb.maxX = Math.max(bb.maxX, x); bb.minY = Math.min(bb.minY, y); bb.maxY = Math.max(bb.maxY, y); bb.minZ = Math.min(bb.minZ, z); bb.maxZ = Math.max(bb.maxZ, z); }
  });
  const styles = field.recipe.styles(field.params, S), sel = selOf(styles, strands, idx);
  // a group that differs from an already recorded one only in colours (a second palette of the same preset) shares its motion: same strands, other styles
  if (o.share && o.share.strandsTotal === N && o.share.Nk === Nk) return { ...o.share, styles, sel, shared: true };

  // ---- buffers and kernels: copy the kept particles of every keyframe, close the loop, take the mean
  const rec = new THREE.StorageBufferAttribute(new Float32Array((T + X) * Pk * 4), 4), bake = new THREE.StorageBufferAttribute(new Float32Array((T + 1) * Pk * 4), 4);
  const KEEP = storage(new THREE.StorageBufferAttribute(keepIdx, 1), 'uint', Pk).toReadOnly(), RECW = storage(rec, 'vec4', (T + X) * Pk), RECR = storage(rec, 'vec4', (T + X) * Pk).toReadOnly(), BAKEW = storage(bake, 'vec4', (T + 1) * Pk);
  const U = { rec: uniform(0) };
  const copyK = Fn(() => { const j = instanceIndex; RECW.element(U.rec.toUint().mul(Pk).add(j)).assign(pool.STR.element(KEEP.element(j).mul(2))); })().compute(Pk);
  const loopK = Fn(() => {
    const g = instanceIndex, i = g.div(Pk), j = g.mod(Pk), ia = TSL.min(i, uint(X - 1)).add(T), a = RECR.element(ia.mul(Pk).add(j)), b = RECR.element(i.mul(Pk).add(j));
    const w = clamp(i.toFloat().add(0.5).div(X), 0, 1), ws = w.mul(w).mul(float(3).sub(w.mul(2)));
    BAKEW.element(g).assign(mix(a, b, ws));
  })().compute(T * Pk);
  const meanK = Fn(() => { const j = instanceIndex, s = vec3(0, 0, 0).toVar(); Loop(T, ({ i }) => { s.addAssign(BAKEW.element(i.toUint().mul(Pk).add(j)).xyz); }); BAKEW.element(j.add(T * Pk)).assign(vec4(s.div(T), 0)); })().compute(Pk);

  // ---- run it: grow at once, settle, then T + X keyframes (spf solver steps between two); the wind clock is ours while recording and put back after
  const tSetup = performance.now() - tS, t0 = wind.U.time.value, dt = 1 / 60, warm = o.warm ?? 36; let tick = 0;
  const step = () => { wind.U.time.value = (t0 + 31.7 + tick * dt) % 7200; tick++; field.step(dt); };
  field.grow(true, 0.01, -99); field.update(null, 0); step(); field.update(null, 0.02);
  for (let s = 0; s < warm; s++) step();
  for (let f = 0; f < T + X; f++) { for (let s = 0; s < spf; s++) step(); U.rec.value = f; renderer.compute(copyK); }
  renderer.compute(loopK); renderer.compute(meanK);
  wind.U.time.value = t0; const tSteps = performance.now() - tS - tSetup;
  await renderer.backend.device.queue.onSubmittedWorkDone();
  return { T, X, Pk, Nk, S, S1, loop, bake, cSD, cRST, sel, styles, widthComp, bbox: bb, strandsTotal: N, kept: Nk, recipe: field.recipe.meta.id, idx, rankOrder: idx.map((n, c) => c).sort((a, b) => (strands[idx[a]].rank ?? 0) - (strands[idx[b]].rank ?? 0) || a - b), ms: { setup: Math.round(tSetup), steps: Math.round(tSteps), wait: Math.round(performance.now() - tS - tSetup - tSteps) } };
}

/**
 * The instanced draw of one baked variant. capacity = most instances (one more slot is kept for the card bake).
 *   draw.group            the sweeps' meshes
 *   draw.setInstances(l)  l = [{ x, y, z, yaw, scale, phase, tint }]
 *   draw.cull(frustum, cam, maxDist)  fills the visible list, sets the draw counts, returns the number visible
 *   draw.only(i)          draw just instance i (the card bake uses the spare slot); draw.restore()
 */
export function createBakedDraw(ctx, baked, capacity, o = {}) {
  const { THREE, TSL, renderer, wind } = ctx, { storage, uniform, float, uint, vec3, vec4, mix, fract, floor, sin, cos, length, smoothstep, cameraPosition } = TSL;
  const { T, Pk, Nk, S, S1, loop } = baked, cap = capacity, group = new THREE.Group(); group.name = 'tier-mid:' + baked.recipe;
  const instArr = new Float32Array((cap + 1) * 8), visArr = new Uint32Array(cap + 1), instA = new THREE.StorageBufferAttribute(instArr, 4), visA = new THREE.StorageBufferAttribute(visArr, 1);
  instA.setUsage?.(THREE.DynamicDrawUsage); visA.setUsage?.(THREE.DynamicDrawUsage);
  const BAKE = storage(baked.bake, 'vec4', (T + 1) * Pk).toReadOnly(), CSD = storage(new THREE.StorageBufferAttribute(baked.cSD, 4), 'vec4', Nk * S_SD).toReadOnly(), CRST = storage(new THREE.StorageBufferAttribute(baked.cRST, 4), 'vec4', Nk * S1).toReadOnly();
  const INST = storage(instA, 'vec4', (cap + 1) * 2).toReadOnly(), VIS = storage(visA, 'uint', cap + 1).toReadOnly();
  const U = { fade: uniform(new THREE.Vector4(-2, -1, 1e8, 2e8)), comp: uniform(baked.widthComp) };            // fade: scale 0 -> 1 between x and y metres from the camera, 1 -> 0 between z and w (infinite worlds; off otherwise)
  const inst = (vi) => { const id = VIS.element(vi).toVar(), A = INST.element(id.mul(2)).toVar(), B = INST.element(id.mul(2).add(1)).toVar(); return { id, A, B }; };
  const sOf = (A, B) => { const d = length(A.xz.sub(cameraPosition.xz)); return B.x.mul(smoothstep(U.fade.x, U.fade.y, d)).mul(float(1).sub(smoothstep(U.fade.z, U.fade.w, d))); };
  // the particle buffer the sweeps read ("STR": .element(2 * particle) = position, fused amount): the baked loop at this instance's time, moved, yawed and scaled
  // what is the same for every particle of one strand is built ONCE per strand node (the sweeps ask for 4 to 6 particles of it): the walk down an index expression (sid * k + n) * 2 finds the strand node
  const rootOf = (e) => { let r = e; while (r && r.isOperatorNode && r.aNode) r = r.aNode; return r; }, memo = new WeakMap();
  const strandCtx = (sidNode, vs) => {
    const hit = sidNode && memo.get(sidNode); if (hit) return hit;
    const sv = vs.mod(Nk).toVar(), vi = vs.div(Nk), { id, A, B } = inst(vi), ph = fract(wind.U.time.div(loop).add(B.y)).mul(T).toVar(), fa = floor(ph), ua = fa.toUint().toVar(), ub = ua.add(1).mod(T).toVar(), ft = ph.sub(fa).toVar(), s = sOf(A, B).toVar(), c = cos(A.w).toVar(), sn = sin(A.w).toVar();
    const r = { id, sv, A, B, ua, ub, ft, s, c, sn }; if (sidNode) memo.set(sidNode, r); return r;
  };
  const STR = { element: (a) => {
    const gi = a.div(2), root = rootOf(a), vs = gi.div(S1), n = gi.mod(S1), { sv, A, ua, ub, ft, s, c, sn } = strandCtx(root, root === a ? vs : root), j = sv.mul(S1).add(n);
    const qa = BAKE.element(ua.mul(Pk).add(j)), qb = BAKE.element(ub.mul(Pk).add(j)), m = BAKE.element(j.add(T * Pk)), q = mix(qa, qb, ft);
    const rm = vec3(m.x.mul(c).add(m.z.mul(sn)), m.y, m.z.mul(c).sub(m.x.mul(sn)));
    return vec4(A.xyz.add(rm.mul(s)).add(q.xyz.sub(m.xyz).mul(s)), 0);        // w (the fused amount) is not baked: the recorded swelling is not drawn in the ring
  } };
  // strand data: the kept strands' rows, with C.x = the instance (so the sweep's proxy lookup finds its scale), D.xy = the axis in world space, D.z = side angle - yaw, D.w = rand + tint
  const SD = { element: (o6) => {
    const root = rootOf(o6), k = o6.mod(S_SD), { id, sv, A, B, s, c, sn } = strandCtx(root, root === o6 ? o6.div(S_SD) : root), e = CSD.element(sv.mul(S_SD).add(k)).toVar();
    const isC = float(k.equal(2)), isD = float(k.equal(3));
    const ax = A.x.add(e.x.mul(c).add(e.y.mul(sn)).mul(s)), az = A.z.add(e.y.mul(c).sub(e.x.mul(sn)).mul(s));
    return vec4(mix(mix(e.x, id.toFloat(), isC), ax, isD), mix(e.y, az, isD), mix(e.z, e.z.sub(A.w), isD), mix(e.w, fract(e.w.add(B.z)), isD));
  } };
  const RST = { element: (idx) => CRST.element(idx.div(S1).mod(Nk).mul(S1).add(idx.mod(S1))) };
  const PRX = { element: (k) => { const id = k.div(2), A = INST.element(id.mul(2)), B = INST.element(id.mul(2).add(1)); return vec4(sOf(A, B), 2.0, U.comp, 0); } };
  // static selection per style, ordered by visible index: visible block v holds the selected strands of the instance VIS[v]
  const frac = clamp(o.frac ?? 1, 0.05, 1), keepSet = frac < 1 ? new Set(baked.rankOrder.slice(0, Math.max(2, Math.ceil(frac * Nk)))) : null, selL = baked.sel.map((l) => (keepSet ? l.filter((c) => keepSet.has(c)) : l));   // a far draw keeps the lowest-ranked share of the strands (the LOD's rule) and widens them
  U.comp.value = baked.widthComp * (keepSet ? Math.min(1.9, 1 / Math.sqrt(frac)) : 1);
  const sels = selL.map((l) => { const a = new Uint32Array((cap + 1) * l.length); for (let v = 0; v <= cap; v++) for (let i = 0; i < l.length; i++) a[v * l.length + i] = v * Nk + l[i]; return a; });
  const fake = { THREE, TSL, env: ctx.env ?? ctx, wind, S, S1, S_SD, STR, SD, RST, PRX, sel: sels, strands: [] };
  const sweeps = [];
  baked.styles.forEach((st, k) => { const lp = lowPoly(st, o.lowPoly ?? 1), sw = makeSweep(fake, lp, k); if (!sw.mesh?.isMesh) return; sw.cnt = selL[k].length; sw.rep = Math.max(1, lp.bundle?.count ?? lp.repeat ?? 1); sw.mesh.geometry.instanceCount = 0; sw.mesh.visible = false; sw.mesh.name = 'tier-mid-' + st.id; group.add(sw.mesh); sweeps.push(sw); });
  const upload = (a) => { a.needsUpdate = true; renderer._attributes?.update(a, 3); };
  const draw = { group, sweeps, baked, capacity: cap, count: 0, nVis: 0, U, instArr,
    setInstances(list, len = list.length) { const n = Math.min(len, cap);   /* len: the pooled list's live length (the infinite ring keeps its arrays at full size) */ for (let i = 0; i < n; i++) { const t = list[i]; const o = i * 8; instArr[o] = t.x; instArr[o + 1] = t.y; instArr[o + 2] = t.z; instArr[o + 3] = t.yaw ?? 0; instArr[o + 4] = t.scale ?? 1; instArr[o + 5] = t.phase ?? 0; instArr[o + 6] = t.tint ?? 0; instArr[o + 7] = 0; }   /* no array literal per instance */ draw.count = n; draw.list = list; upload(instA); },
    /** the card bake's own slot: one instance at the origin, no yaw, scale 1, phase 0 */
    setBakeSlot(scale = 1) { instArr.set([0, 0, 0, 0, scale, 0, 0.5, 0], cap * 8); upload(instA); },
    show(n) { draw.nVis = n; for (const sw of sweeps) { sw.mesh.geometry.instanceCount = n * sw.cnt * sw.rep; sw.mesh.visible = n > 0; } },
    only(id) { visArr[0] = id; upload(visA); draw.show(1); },
    /** frustum + distance culling of the instances; the visible ones go to the list the shader reads */
    cull(frustum, cam, maxDist = 1e9, sph = new THREE.Sphere()) {
      const L = draw.list, n = draw.count, b = baked.bbox, R = Math.max(b.maxX - b.minX, b.maxZ - b.minZ, b.maxY) * 0.6 + 0.3, hy = Math.max(b.maxY, 0.2) * 0.5; let v = 0;
      for (let i = 0; i < n; i++) { const t = L[i], dx = t.x - cam.x, dz = t.z - cam.z; if (dx * dx + dz * dz > maxDist * maxDist) continue; sph.center.set(t.x, t.y + hy * t.scale, t.z); sph.radius = R * t.scale; if (!frustum.intersectsSphere(sph)) continue; visArr[v++] = i; }
      upload(visA); draw.show(v); return v;
    },
    dispose() { group.removeFromParent(); for (const sw of sweeps) { sw.mesh.geometry.dispose(); sw.mat?.dispose(); } },
  };
  return draw;
}
