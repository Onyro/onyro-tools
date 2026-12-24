// carpet-effector-mask.js: One contract for every carpet: createCarpet(env, {..., mask }) (carpet.js) reads it in its cull and its member shaders. WHERE 'all' the whole object 'height' a band up the object: From / To (shares of y0..y1), Softness fades inward from both ends (0 hard edges) 'effector' inside effector(s) EFFECTORS up to MASK_SLOTS balls or boxes, the very weight of fields/effectors.js (smoothstep(0, softness, -sdf) ^ falloff; 0 outside, 1 deeper than softness), the union is the max; a box carries a turn (rot, world -> local 3x3) so it may be rotated later. Each effector sets this carpet's Scale and Density inside it (0.001 to 1, carpet-scale.js), blended by weight. A ROW m = the mask at its root; it stays when its own number rd < m x density, and its size is m x scale (so the edge thins and shrinks: a smooth falloff of count and size) GROWTH a storage buffer per row eases each row toward that target, damped and staggered (tau x 0.6..1.4 by rd): moved, the carpet grows in behind and recedes where it left; hold keeps what was reached (a sweep that leaves bloom behind it). Reduced motion or tau 0: at once. LIVE every number is a uniform: where, the band, each effector's centre, size, softness, turn, scale and density. set(spec) every frame builds no pipeline and lays nothing again. const M = createCarpetMask({ THREE, TSL }, { where: 'effector', effectors: [{ shape: 'sphere', center: [0, 2, 0], radius: 1.5, softness: 0.4, scale: 0.5, density: 0.8 }] }) createCarpet(env, {..., mask: M }) M.set(spec) (live) M.setEffector(k, { center, radius | size, softness,... }) (live, per frame for a sweep; a timeline can drive it later) maskAt(spec, p) -> { m, s, d } rowTarget(spec, pos4, shp4) -> size factor (0 = gone) countRows(spec, rows) -> { count, inside, edge, outside,... } the JS twin (tests, planners) M.read(renderer) -> Float32Array the grown value of every row from the GPU (a check reads what is drawn) HEADROOM: a row stays when rd < m x density, so above 1 only the soft edge filled. Rows from rows.headFrom on are headroom rows, laid at (MASK_DENSITY_MAX - 1) x the carpet's density where an effector asks for more than 1 (carpet-over-mesh.js headroom): such a row stays when 1 + rd x (MAX - 1) < m x density. The base rows give min(m d, 1), the headroom max(0, m d - 1): m x density of the carpet up to 4, the edge as smooth as before. One uniform (headFrom) and one select in the shader; outside effectors, in 'all' and 'height', m d <= 1 and no headroom row ever shows. maskHeadNeed(spec) says where rows are wanted.
import { carpetScale } from './carpet-scale.js';

export const MASK_SLOTS = 4;
export const WHERE_KINDS = ['all', 'height', 'effector'];
export const WHERE_WORDS = { all: 'Whole object', height: 'Height band', effector: 'Inside effector' };
export const MASK_TAU = 0.45;
export const GROWN_MIN = 0.002;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const num = (v, d) => (Number.isFinite(+v) ? +v : d);
const smooth = (e0, e1, x) => { if (!(e1 > e0)) return x >= e1 ? 1 : 0; const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const ID3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];

/** one effector of a mask, resolved: shape, centre, half extents (a ball's radius in hx), softness, falloff, the turn (world -> local, row-major 3x3), this carpet's scale and density inside it */
export const MASK_DENSITY_MAX = 8;   /* 8 (headroom rows HEAD_K = 7 x the carpet) */
export function resolveMaskEffector(e = {}) {
  if (e.half && e.size == null && e.radius == null) e = { ...e, size: e.half.map((v) => v * 2), radius: e.half[0] };   /* an already resolved one */
  const box = e.shape === 'box', sz = e.size ?? [e.sx ?? 2, e.sy ?? 2, e.sz ?? 2], r = Math.max(1e-4, num(e.radius, 1));
  return { id: e.id ?? null, shape: box ? 'box' : 'sphere', center: [0, 1, 2].map((i) => num(e.center?.[i], 0)), half: box ? sz.map((v) => Math.max(1e-4, num(v, 2) * 0.5)) : [r, r, r],
    softness: Math.max(0, num(e.softness, 0)), falloff: clamp(num(e.falloff, 1), 0.1, 8), rot: Array.isArray(e.rot) && e.rot.length === 9 ? e.rot.map(Number) : ID3,
    scale: carpetScale(e.scale ?? 1), density: Math.min(MASK_DENSITY_MAX, Math.max(0.001, num(e.density, 1))),
    vary: clamp(num(e.vary, 0), 0, 1) };   /* each member's scale x a seeded random in [1 - v, 1 + v] inside the effector */   /* density inside an effector goes up to at least 4 */
}
/** a mask spec, resolved (null or {} is the whole object) */
export function resolveMask(m = {}) {
  m = m ?? {}; const where = WHERE_KINDS.includes(m.where) ? m.where : 'all', b = [clamp(num(m.band?.[0], 0), 0, 1), clamp(num(m.band?.[1], 1), 0, 1)].sort((x, y) => x - y);
  const y0 = num(m.y0, 0), y1 = Math.max(y0 + 1e-3, num(m.y1, y0 + 1));
  return { where, band: b, softness: clamp(num(m.softness, 0), 0, 0.5), y0, y1, effectors: (m.effectors ?? []).slice(0, MASK_SLOTS).map(resolveMaskEffector), tau: Math.max(0, num(m.tau, MASK_TAU)), hold: !!m.hold, resolved: true };
}
/** an effector's weight at p (fields/effectors.js's formula, with the turn) */
export function effectorWeight(E, p) {
  const d = [p[0] - E.center[0], p[1] - E.center[1], p[2] - E.center[2]], R = E.rot, q = [R[0] * d[0] + R[1] * d[1] + R[2] * d[2], R[3] * d[0] + R[4] * d[1] + R[5] * d[2], R[6] * d[0] + R[7] * d[1] + R[8] * d[2]];
  let sdf;
  if (E.shape === 'box') { const a = q.map((v, i) => Math.abs(v) - E.half[i]); sdf = Math.hypot(Math.max(a[0], 0), Math.max(a[1], 0), Math.max(a[2], 0)) + Math.min(Math.max(a[0], a[1], a[2]), 0); }
  else sdf = Math.hypot(q[0], q[1], q[2]) - E.half[0];
  return Math.pow(smooth(0, Math.max(E.softness, 1e-5), -sdf), E.falloff);
}
/** the mask at a point: m (0..1), and the scale and density inside the effectors there */
export function maskAt(spec, p) {
  const M = spec?.resolved ? spec : resolveMask(spec);
  if (M.where === 'all') return { m: 1, s: 1, d: 1, v: 0 };
  if (M.where === 'height') {
    const v = (p[1] - M.y0) / (M.y1 - M.y0), [lo, hi] = M.band, f = Math.min(M.softness, 0.5 * (hi - lo));
    if (v < lo || v > hi) return { m: 0, s: 1, d: 1 };
    return { m: smooth(lo, lo + f, v) * (1 - smooth(hi - f, hi, v)), s: 1, d: 1, v: 0 };
  }
  let mx = 0, W = 0, S = 0, D = 0, V = 0;
  for (const E of M.effectors) { const w = effectorWeight(E, p); if (w > mx) mx = w; W += w; S += w * E.scale; D += w * E.density; V += w * E.vary; }
  return W > 0 ? { m: mx, s: S / W, d: D / W, v: V / W } : { m: 0, s: 1, d: 1, v: 0 };
}
/** a row's own number (the GPU twin uses the same sums on shp.z and shp.w) */
export const rowRandom = (z, w) => { const x = z * 37.3 + w * 61.1 + 0.57; return x - Math.floor(x); };
/** a second seeded number per row (not rowRandom's, so size is independent of who stands): the member's scale is x (1 + v m (2u - 1)), v the effector's Scale variation, m the mask (soft at the edge) */
export const rowVar = (z, w) => { const x = z * 17.9 + w * 91.7 + 0.31; return x - Math.floor(x); };
export const varFactor = (k, u) => Math.max(0.02, 1 + k.v * k.m * (2 * u - 1));
/** the number a row is held to: its own, or past 1 for a headroom row (it stands only where m x density passes 1) */
export const HEAD_K = MASK_DENSITY_MAX - 1;
export const rowLevel = (rd, head) => (head ? 1 + rd * HEAD_K : rd);
/** where headroom rows are wanted: the effectors asking for more than density 1, each as its world box [x0, y0, z0, x1, y1, z1] (a turned box by its turn), grown by pad (a number or E => number); null: none */
export function maskHeadNeed(spec, pad = 0) {
  const M = spec?.resolved ? spec : resolveMask(spec); if (M.where !== 'effector') return null;
  const boxes = M.effectors.filter((E) => E.density > 1).map((E) => { const R = E.rot, h = [0, 1, 2].map((i) => Math.abs(R[i]) * E.half[0] + Math.abs(R[3 + i]) * E.half[1] + Math.abs(R[6 + i]) * E.half[2]), p = typeof pad === 'function' ? pad(E) : pad;
    return [0, 1, 2].map((i) => E.center[i] - h[i] - p).concat([0, 1, 2].map((i) => E.center[i] + h[i] + p)); });
  return boxes.length ? boxes : null;
}
/** a resolved effector's signed distance at p (negative inside) */
export function effectorSdf(E, p) {
  const d = [p[0] - E.center[0], p[1] - E.center[1], p[2] - E.center[2]], R = E.rot, q = [R[0] * d[0] + R[1] * d[1] + R[2] * d[2], R[3] * d[0] + R[4] * d[1] + R[5] * d[2], R[6] * d[0] + R[7] * d[1] + R[8] * d[2]];
  if (E.shape === 'box') { const a = q.map((v, i) => Math.abs(v) - E.half[i]); return Math.hypot(Math.max(a[0], 0), Math.max(a[1], 0), Math.max(a[2], 0)) + Math.min(Math.max(a[0], a[1], a[2]), 0); }
  return Math.hypot(q[0], q[1], q[2]) - E.half[0];
}
/* where headroom rows are laid is the effectors' own shapes (grown by pad), not their boxes: a ball is half its box, and a tree's surface in the box corners is rows that never show */
export function maskHeadShapes(spec, pad = 0) {
  const M = spec?.resolved ? spec : resolveMask(spec); if (M.where !== 'effector') return null;
  const out = M.effectors.filter((E) => E.density > 1).map((E) => { const p = typeof pad === 'function' ? pad(E) : pad; return { ...E, half: E.half.map((h) => h + p) }; }); return out.length ? out : null;
}
/** the shape n (a resolved effector) lies wholly inside the convex shape o */
export function shapeInside(n, o) {
  if (n.shape !== 'box') return effectorSdf(o, n.center) + n.half[0] <= 1e-6;
  for (let s = 0; s < 8; s++) { const c = n.center.slice(); for (let i = 0; i < 3; i++) { const sg = (s >> i) & 1 ? 1 : -1; for (let q = 0; q < 3; q++) c[q] += sg * n.half[i] * n.rot[3 * i + q]; } if (effectorSdf(o, c) > 1e-6) return false; }
  return true;
}
export const withinShapes = (shapes) => (x, y, z) => { const p = [x, y, z]; return shapes.some((E) => effectorSdf(E, p) <= 0); };
/** every box of a inside one box of b */
export const boxesInside = (a, b) => !!b && (a ?? []).every((x) => b.some((y) => x[0] >= y[0] && x[1] >= y[1] && x[2] >= y[2] && x[3] <= y[3] && x[4] <= y[4] && x[5] <= y[5]));
/** what a row grows to under the mask (0: gone): pos4 / shp4 any array-likes with x y z (w) */
export function rowTarget(spec, pos, shp, o = 0, head = false) {
  const k = maskAt(spec, [pos[o], pos[o + 1], pos[o + 2]]), rd = rowLevel(rowRandom(Math.fround(shp[o + 2]), Math.fround(shp[o + 3])), head);
  return rd < k.m * k.d ? k.m * k.s * varFactor(k, rowVar(Math.fround(shp[o + 2]), Math.fround(shp[o + 3]))) : 0;
}
/** the JS twin over a carpet's rows: how many stand, their centroid and sizes, and how many in the soft edge (0 < m < 1) */
export function countRows(spec, rows, o = {}) {
  const M = resolveMask(spec), n = rows.count, hf = rows.headFrom ?? n, out = { rows: 0, count: 0, inside: 0, edge: 0, outside: 0, head: 0, centroid: [0, 0, 0], y: [Infinity, -Infinity], sizes: [], factor: [] };
  for (let i = 0; i < n; i++) {
    const h = rows.shp[4 * i]; if (!(h > 0.01) || (rows.alive && !rows.alive[i])) continue; out.rows++;
    const p = [rows.pos[4 * i], rows.pos[4 * i + 1], rows.pos[4 * i + 2]], k = maskAt(M, p), rd = rowLevel(rowRandom(Math.fround(rows.shp[4 * i + 2]), Math.fround(rows.shp[4 * i + 3])), i >= hf), t = rd < k.m * k.d ? k.m * k.s * varFactor(k, rowVar(Math.fround(rows.shp[4 * i + 2]), Math.fround(rows.shp[4 * i + 3]))) : 0;
    if (!(t > GROWN_MIN)) { if (k.m <= 0) out.outside++; continue; }
    out.count++; if (i >= hf) out.head++; if (k.m >= 1) out.inside++; else out.edge++; for (let q = 0; q < 3; q++) out.centroid[q] += p[q]; out.y[0] = Math.min(out.y[0], p[1]); out.y[1] = Math.max(out.y[1], p[1]);
    if (o.sizes !== false) { out.sizes.push(h * t); out.factor.push(t); }
  }
  if (out.count) out.centroid = out.centroid.map((v) => v / out.count);
  const med = (a) => { if (!a.length) return 0; const s = Float64Array.from(a).sort(); return s[s.length >> 1]; };
  out.medianSize = med(out.sizes); out.medianFactor = med(out.factor); out.edgeShare = out.count ? out.edge / out.count : 0; delete out.sizes; delete out.factor; return out;
}

/** THE GPU MASK for one carpet. env { THREE, TSL }; spec as resolveMask. carpet.js calls bind() once with its row buffers, keep(i) in its culls, over() on each member material, tick() a frame. */
export function createCarpetMask(env, spec = {}) {
  const { THREE, TSL } = env, { uniform, float, vec2, vec3, vec4, Fn, If, instanceIndex, uint, storage, smoothstep, mix, select, abs, length, max, min, pow, exp, fract } = TSL;
  const U = { headFrom: uniform(1e9), all: uniform(1), band: uniform(0), eff: uniform(0), lo: uniform(0), hi: uniform(1), f: uniform(0), y0: uniform(0), y1: uniform(1), tau: uniform(MASK_TAU), dt: uniform(1 / 60), hold: uniform(0), keepY: uniform(1),
    toWorld: uniform(new THREE.Matrix4()) };
  const SL = Array.from({ length: MASK_SLOTS }, () => ({ c: uniform(new THREE.Vector3()), h: uniform(new THREE.Vector3(1, 1, 1)), box: uniform(0), soft: uniform(0), fall: uniform(1), use: uniform(0), s: uniform(1), d: uniform(1), v: uniform(0), R: uniform(new THREE.Matrix3()) }));
  const RM = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const B = { gA: null, Gw: null, Gr: null, kernel: null, count: 0, direct: true, last: 0, renderer: null };
  let M = resolveMask(spec);

  /** the mask's TSL at a root P (row space): { m, s, d } */
  function maskNode(P) {
    const Pw = U.toWorld.mul(vec4(P, 1)).xyz.toVar();
    const v = Pw.y.sub(U.y0).div(U.y1.sub(U.y0).max(1e-4)).toVar(), inB = float(v.greaterThanEqual(U.lo)).mul(float(v.lessThanEqual(U.hi)));
    const fB = U.f.max(1e-5), mB = inB.mul(smoothstep(U.lo, U.lo.add(fB), v)).mul(float(1).sub(smoothstep(U.hi.sub(fB), U.hi, v)));
    let mx = float(0), W = float(0), S = float(0), D = float(0), V = float(0);
    for (const k of SL) {
      const q = k.R.mul(Pw.sub(k.c)).toVar(), a = abs(q).sub(k.h).toVar();
      const sdf = mix(length(q).sub(k.h.x), length(max(a, vec3(0))).add(min(max(a.x, max(a.y, a.z)), float(0))), k.box);
      const w = pow(smoothstep(float(0), k.soft.max(1e-5), sdf.negate()), k.fall).mul(k.use).toVar();
      mx = max(mx, w); W = W.add(w); S = S.add(w.mul(k.s)); D = D.add(w.mul(k.d)); V = V.add(w.mul(k.v));
    }
    const has = float(W.greaterThan(1e-6)), Wd = W.max(1e-6);
    const m = U.all.add(U.band.mul(mB)).add(U.eff.mul(mx)).toVar(), s = mix(float(1), mix(float(1), S.div(Wd), has), U.eff), d = mix(float(1), mix(float(1), D.div(Wd), has), U.eff);
    const vr = mix(float(0), V.div(Wd), has).mul(U.eff);
    return { m, s, d, v: vr };
  }
  const rdOf = (S) => fract(S.z.mul(37.3).add(S.w.mul(61.1)).add(0.57)), uOf = (S) => fract(S.z.mul(17.9).add(S.w.mul(91.7)).add(0.31));
  /* a headroom row (index from headFrom on) is held to 1 + rd x (MAX - 1): it stands only where m x density passes 1 */
  const targetNode = (P, S, i) => { const k = maskNode(P), r0 = rdOf(S), rd = select(float(i).greaterThanEqual(U.headFrom), r0.mul(HEAD_K).add(1), r0); const vf = max(float(0.02), float(1).add(k.v.mul(k.m).mul(uOf(S).mul(2).sub(1)))); return select(rd.lessThan(k.m.mul(k.d)), k.m.mul(k.s).mul(vf), float(0)); };

  function write() {
    const w = M.where; U.all.value = w === 'all' ? 1 : 0; U.band.value = w === 'height' ? 1 : 0; U.eff.value = w === 'effector' ? 1 : 0;
    U.lo.value = M.band[0]; U.hi.value = M.band[1]; U.f.value = Math.min(M.softness, 0.5 * (M.band[1] - M.band[0])); U.y0.value = M.y0; U.y1.value = M.y1; U.tau.value = RM ? 0 : M.tau;
    const wasHold = U.hold.value > 0; U.hold.value = M.hold ? 1 : 0; if (M.hold && !wasHold) U.keepY.value = 0;
    SL.forEach((k, i) => { const E = M.effectors[i]; k.use.value = E ? 1 : 0; if (!E) return; k.c.value.set(...E.center); k.h.value.set(...E.half); k.box.value = E.shape === 'box' ? 1 : 0; k.soft.value = E.softness; k.fall.value = E.falloff; k.s.value = E.scale; k.d.value = E.density; k.v.value = E.vary; k.R.value.set(...E.rot); });
  }
  write();

  const api = {
    get spec() { return M; }, uniforms: U, slots: SL, get direct() { return B.direct; }, get count() { return B.count; },
    /** carpet.js: the row buffers (posA, shpA: vec4 storage attributes) and the row capacity; with no compute the shaders read the target at once */
    bind({ posA, shpA, count, renderer }) {
      B.count = count; B.renderer = renderer ?? null; B.direct = !renderer?.compute || !THREE.StorageBufferAttribute; if (B.direct) return api;
      B.gA = new THREE.StorageBufferAttribute(new Float32Array(count * 2), 2);
      B.Gw = storage(B.gA, 'vec2', count).setName('carpetMaskGrowBuf'); B.Gr = storage(B.gA, 'vec2', count).toReadOnly().setName('carpetMaskGrowReadBuf');
      const Pc = storage(posA, 'vec4', count).toReadOnly().setName('carpetMaskPosBuf'), Sc = storage(shpA, 'vec4', count).toReadOnly().setName('carpetMaskShpBuf');
      B.kernel = Fn(() => {
        const i = instanceIndex;
        If(i.lessThan(uint(count)), () => {
          const P = Pc.element(i).xyz, S = Sc.element(i).toVar(), g = B.Gw.element(i).toVar(), t = targetNode(P, S, i).toVar();
          const reach = max(t, g.y.mul(U.hold).mul(U.keepY)).toVar(), rd = rdOf(S), tau = U.tau.mul(rd.mul(0.8).add(0.6));
          const rate = select(tau.greaterThan(1e-4), float(1).sub(exp(U.dt.negate().div(tau.max(1e-4)))), float(1)), x = g.x.add(reach.sub(g.x).mul(rate));
          B.Gw.element(i).assign(vec2(select(abs(reach.sub(x)).lessThan(0.004), reach, x), reach.mul(U.hold)));
        });
      })().compute(count);
      return api;
    },
    /** the grown size factor of row i (a TSL node; the draw and the cull read it) */
    grown(i, P, S) { return B.direct ? targetNode(P, S, i) : B.Gr.element(i).x; },
    /** for a cull's size(i): 1 while the row stands under the mask */
    keep(i, P, S) { return float(api.grown(i, P, S).greaterThan(GROWN_MIN)); },
    /** wraps a member material: the position scaled about the row's root by the grown factor */
    over(mt, rootOf, idOf, shpOf) {
      if (!mt?.isNodeMaterial || !mt.positionNode || mt.userData?.carpetMask) return false;
      const pn = TSL.nodeObject(mt.positionNode);
      mt.positionNode = Fn(() => { const P = rootOf().toVar(), g = api.grown(idOf(), P, shpOf()); return P.add(pn.sub(P).mul(g)); })();
      mt.userData.carpetMask = true; return true;
    },
    /** carpet.js update: one step of the growth (before the culls) */
    tick(renderer) { if (B.direct || !B.kernel) return; const now = performance.now(); U.dt.value = B.last ? Math.min(0.1, Math.max(1e-3, (now - B.last) / 1000)) : 1 / 60; B.last = now; renderer.compute(B.kernel); U.keepY.value = 1; },
    get kernel() { return B.kernel; },
    /** live: the whole spec (uniforms only) */
    set(next = {}) { M = resolveMask({ ...M, ...next, effectors: next.effectors ?? M.effectors, resolved: false }); write(); return api; },
    /** live: effector k of this mask, per frame if wanted (a sweep, later a timeline) */
    setEffector(k, e = {}) { const E = M.effectors.slice(); E[k] = resolveMaskEffector({ ...(E[k] && !e.shape ? { ...E[k], size: E[k].half.map((v) => v * 2), radius: E[k].half[0] } : {}), ...e }); M = { ...M, effectors: E.filter(Boolean).slice(0, MASK_SLOTS) }; write(); return api; },
    /** the rows' frame to world (an object carpet's group matrix: rows were laid in the world at the lay, the host may move since) */
    setRowsToWorld(m4) { U.toWorld.value.copy(m4); },
    /** the first headroom row (rows.headFrom; none: the row count or more), a uniform */
    setHeadFrom(n) { U.headFrom.value = Number.isFinite(+n) ? +n : 1e9; return api; },
    get headFrom() { return U.headFrom.value; },
    /** rows laid again from `from` on start from nothing (they grow in; no row inherits another's grown value) */
    resetGrown(from = 0, to = B.count) {
      if (B.direct || !B.gA) return; const a = Math.max(0, from | 0), b = Math.min(B.count, to | 0); if (!(b > a)) return; B.gA.array.fill(0, 2 * a, 2 * b);
      const be = B.renderer?.backend, buf = be?.get?.(B.gA)?.buffer; if (buf && be.device) be.device.queue.writeBuffer(buf, 8 * a, B.gA.array, 2 * a, 2 * (b - a)); else B.gA.needsUpdate = true;
    },
    /** the GPU's grown value per row (x) */
    async read(renderer) { if (B.direct || !B.gA) return null; const ab = await renderer.getArrayBufferAsync(B.gA); const a = new Float32Array(ab), out = new Float32Array(B.count); for (let i = 0; i < B.count; i++) out[i] = a[2 * i]; return out; },
    maskAt: (p) => maskAt(M, p), countRows: (rows, o) => countRows(M, rows, o),
    dispose() { B.kernel?.dispose?.(); },
  };
  return api;
}
