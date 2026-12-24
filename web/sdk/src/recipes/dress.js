// Dress: recipes upon recipes. Houdini's copy-to-points: the surface of one recipe (the HOST) is covered with many copies of another (the GUEST), placed by a RULE, and every copy rides the host on the GPU. dress(env, host, guest, rule) -> a Dressed { group, pool, update(camera, now), step(dt), grow(on, dur, now), dispose(), stats, frames } (a Dressed is itself a host: dress(env, dressed,...)) host a recipe or gap field (createField, gap.create: anything with.pool), a strand pool, a Dressed, a THREE.Mesh (static or moved rigidly), or heightHost(env, {...}) (an animated terrain) guest { recipe: 'grass' | a recipe module | a gap, preset, params, seed, variants: 3, unit: 'auto' | 'build', proxy: { radius, height } }: any strand recipe, drawn by its own sweep styles rule { density (per m2 of host surface) | count, max, spacing (m), on: [host style ids], where: { along: [a, b], height: [a, b], courses: { count, width, depth, offset } (rows at set heights, as thatch is laid), facing: { dir, min, soft }, tips: k, curvature: k, noise: { scale, cut, soft }, fn(sample) -> 0..1 }, orient: { comb: 0..1 (lie along the host toward its tip), along: [x, y, z] (a mesh host: comb along this axis of the mesh's own space, projected onto the surface; [0, -1, 0] combs thatch downhill and hangs it at the eave), up: 0..1 (turn toward the sky), flow: [x, y, z], flowK, spin: 0..1, tilt: rad }, scale: { length (m) | fit (x the host's local thickness), min, max, ladder: [[size, share],...], along: [at the foot, at the tip], jitter }, color: { host: 0..1 (share of the host's colour), vary, tip (keep the guest's own tip colour), root (darkening at the root), glow (share of the host's glow) }, motion: { mode: 'dynamic' (a pinned root, the rest trails with the guest's own stiffness, damping and the wind: follow-through) | 'rigid' (fibres fixed on a body), stiff, minStiff, wind, damp }, sink (share of the guest's length sunk into the host), delay, detail, seed, segs (particles per guest strand, the guest recipe's own S when absent: more for strands that wave and curl), lod: { near, far, min } (m: how far the guest strands are drawn, thinning with distance; a host without its own level of detail takes this, else the pool's 12 / 55 m: a big organism's hair is seen from much further) } How the guests ride. Every guest copy (a UNIT: one blade, one tendril, one flower with its petals) has an attachment on the host: on a strand host (the strand, v along it, the angle round it or the place across it), on a mesh (a local point, normal and tangent), on a height host (x, z). Each step one small compute pass (a thread per unit) evaluates the host's surface where the unit sits, in the host's CURRENT pose (strandFrame and the host style's own sweep maths: tube, pillow, blade), and writes a frame per unit: root, scale and two axes. A second pass (a thread per guest strand, one dispatch per level so petals follow their stem) places every particle of the strand in that frame and lets it trail with the guest's own stiffness, the shared wind and heavy damping; the root is pinned to the surface every step, so nothing floats. The guest pool is an ordinary recipes-core pool, drawn by the guest recipe's own sweep styles (one shader per style, as always). The host side is an ADAPTER: { kind, candidates(rule, rng) (the JS twin: points, normals, colours on the rest surface, for placing), frame -> { P, N, T, gate } (the GPU side), proxies, lodOf }. A host made of strands, a mesh and a height field are built in; an animated terrain, a skinned mesh or any deformer plugs in by giving an adapter (see heightHost).
import { mulberry, hashSeed, TAU, clamp, v3 } from './util.js';
import { createPool, strandFrame, MOTION } from './core.js';
import { packStrands, S_SD } from './pack.js';
import { noise3 as noise3S } from '../attrs/noise.js';

const KIND = { tube: 0, pillow: 1, blade: 2, ribbon: 2 }, kindOf = (st) => (st.kind === 'tube' && (st.bundle?.count ?? 1) > 1 ? 3 : KIND[st.kind]);
const ss = (a, b, x) => { const t = clamp((x - a) / ((b - a) || 1e-9), 0, 1); return t * t * (3 - 2 * t); };
const band = (x, r, soft = 0.04) => ss(r[0] - soft, r[0] + soft, x) * (1 - ss(r[1] - soft, r[1] + soft, x));
const rgb = (c) => [c.r, c.g, c.b];
const mix3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const DEF = {
  where: {}, orient: { comb: 0, up: 0, flow: null, flowK: 0, spin: 1, tilt: 0.25 },
  scale: { fit: 1.5, min: 0.004, max: 10, ladder: [[1.5, 0.12], [1, 0.38], [0.6, 0.5]], along: [1, 1], jitter: 0.25 },
  color: { host: 0.7, vary: 0.18, tip: 0.35, root: 0.55, glow: 0.5 }, motion: { mode: 'dynamic', stiff: 1, minStiff: 0.06, wind: 1, damp: 1 }, sink: 0.06, delay: 1.1, detail: 1,
};

// ------------------------------------------------------------------------------------------------ the JS twin of a strand's curve (the same Catmull-Rom and side frame as core.js strandFrame)
function curveAt(pts, S, v) {
  const s = clamp(v, 0, 1) * S, i = Math.min(Math.floor(s), S - 1), f = s - i, p0 = pts[Math.max(i - 1, 0)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(i + 2, S)], f2 = f * f, f3 = f2 * f;
  const P = [0, 1, 2].map((c) => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * f + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * f2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * f3));
  const d = [0, 1, 2].map((c) => 0.5 * ((-p0[c] + p2[c]) + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * 2 * f + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * 3 * f2));
  return { P, T: v3.norm([d[0], d[1] + 1e-4, d[2]]), i, f };
}
function frameAt(pts, S, v, sideAng) {
  const c = curveAt(pts, S, v), side = [Math.cos(sideAng), 0, Math.sin(sideAng)], d = v3.dot(side, c.T);
  const W = v3.norm([side[0] - c.T[0] * d + 1e-4, side[1] - c.T[1] * d, side[2] - c.T[2] * d + 1e-4]);
  return { ...c, W, N: v3.cross(c.T, W) };
}
const radiusAt = (u, t) => { const tp = Math.pow(Math.max(1 - t, 0), u.taper.value), r = u.r0.value * (u.tip.value + (1 - u.tip.value) * tp) * (1 + u.swell.value * Math.sin(clamp(t / u.swellEnd.value, 0, 1) * Math.PI)); return r + u.bulb.value * ss(0.82, 0.96, t) * (1 - ss(0.97, 1, t)); };
/** a sweep style's colour at t along a strand (the JS twin of makeSweep's gradient), linear RGB */
function styleColor(sw, t, rnd) {
  const u = sw.u, useD = !!sw.style.color?.d, a = rgb(u.ca.value), b = rgb(u.cb.value), c = rgb(u.cc.value), d = rgb(u.cd.value);
  const base = mix3(a, b, ss(0, useD ? 0.35 : 0.55, t)); let body = useD ? mix3(base, c, ss(0.3, 0.72, t)) : mix3(base, c, ss(0.4, 1, t)); if (useD) body = mix3(body, d, ss(0.7, 1, t));
  const k = (1 + (rnd - 0.5) * u.vary.value * 2) * (1 - u.fade.value + u.fade.value * ss(0, 0.45, t)); return body.map((x) => x * k);
}
const styleGlow = (sw, t) => { const u = sw.u, g = u.gstr.value * ss(u.gstart.value, 1, t); return rgb(u.gcol.value).map((x) => x * g); };
/** smooth 3D value noise in [0, 1] (placement only) */
const dressHash = (i, j, k, seed) => { let n = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 2147483647) ^ Math.imul(seed + 1, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
function noise3(x, y, z, seed = 0) { return noise3S(x, y, z, dressHash, seed); }

// ------------------------------------------------------------------------------------------------ host adapters
/** A host made of strands: a recipe field's pool, a gap's pool, or a Dressed (its guests are strands too). */
function poolHost(env, pool, o = {}) {
  const S = pool.S, strands = pool.strands, restOf = o.restPoint ?? ((n, k) => { const s = strands[n], r = s.rest; return [s.root[0] + r[k * 4], s.root[1] + r[k * 4 + 1], s.root[2] + r[k * 4 + 2]]; });
  const ptsCache = new Map(), pts = (n) => { let p = ptsCache.get(n); if (!p) { p = Array.from({ length: S + 1 }, (_, k) => restOf(n, k)); ptsCache.set(n, p); } return p; };
  const rwAt = (n, v) => { const r = strands[n].rest, s = clamp(v, 0, 1) * S, i = Math.min(Math.floor(s), S - 1), f = s - i; return r[i * 4 + 3] * (1 - f) + r[(i + 1) * 4 + 3] * f; };
  const selOf = (sw) => { const pre = pool.sel?.[(pool.sweeps ?? []).indexOf(sw)]; if (pre?.length) return Array.from(pre).filter((n) => !strands[n]?.skin);   // a packed pool (built in a worker) keeps slim strands with no.group for select(): its own selection lists
    const out = []; strands.forEach((s, n) => { if (!s.skin && (!sw.style.select || sw.style.select(s))) out.push(n); }); return out; };
  // proxies: one per host proxy, a bounding sphere of its rest strands (the guests' LOD and growth follow the host proxy by proxy)
  const NP = pool.NP ?? 1, lo = Array.from({ length: NP }, () => [Infinity, Infinity, Infinity]), hi = Array.from({ length: NP }, () => [-Infinity, -Infinity, -Infinity]), bmin = [Infinity, Infinity, Infinity], bmax = [-Infinity, -Infinity, -Infinity];
  strands.forEach((s, n) => { if (s.skin) return; const i = Math.min(s.proxy ?? 0, NP - 1); for (const k of [0, S >> 1, S]) { const p = restOf(n, k); for (let c = 0; c < 3; c++) { lo[i][c] = Math.min(lo[i][c], p[c]); hi[i][c] = Math.max(hi[i][c], p[c]); bmin[c] = Math.min(bmin[c], p[c]); bmax[c] = Math.max(bmax[c], p[c]); } } });
  const proxies = lo.map((a, i) => (Number.isFinite(a[0]) ? { center: a.map((x, c) => (x + hi[i][c]) / 2), bound: v3.len(v3.sub(hi[i], a)) / 2 } : { center: [0, 0, 0], bound: 1 }));
  // the host surface where a guest sits, at rest (JS) -> { p, n, T, size }
  function surface(sw, n, v, ac, side) {
    const st = sw.style, kind = kindOf(st), s = strands[n], F = frameAt(pts(n), S, v, s.sideAng ?? 0), u = sw.u, rnd = s.rand ?? 0, th = u.twist.value * v + rnd * u.twist.value * 0.5;
    const W = kind === 2 ? v3.add(v3.mul(F.W, Math.cos(th)), v3.mul(v3.cross(F.T, F.W), Math.sin(th))) : F.W, Nn = v3.cross(F.T, W);
    if (kind === 1) {
      const ax = s.axis ?? [s.root[0], s.root[2]], rel = [F.P[0] - ax[0], 0, F.P[2] - ax[1]], rho = Math.hypot(rel[0], rel[2]), rad = v3.norm([rel[0] + 1e-5, 0, rel[2]]), hw = rho * Math.PI / Math.max(s.around ?? 1, 1) * u.cover.value;
      const Nr = v3.dot(Nn, rad) < 0 ? v3.mul(Nn, -1) : Nn, dep = hw * u.depth.value * (1 - ac * ac);
      return { p: v3.add(F.P, v3.add(v3.mul(W, ac * hw), v3.mul(Nr, dep))), n: v3.norm(v3.add(Nr, v3.mul(W, ac * u.depth.value * 1.6))), T: F.T, size: Math.max(hw * 2, 0.002), r: 0, hw };
    }
    const r0 = (st.widthFromRest ? rwAt(n, v) * u.cover.value : radiusAt(u, v)) * (s.rscale ?? 1) * (kind === 0 ? 1 + u.ribDepth.value * Math.cos(ac * u.ribs.value) : 1);
    if (kind === 0) { const d = v3.add(v3.mul(W, Math.cos(ac)), v3.mul(Nn, Math.sin(ac))); return { p: v3.add(F.P, v3.mul(d, r0)), n: d, T: F.T, size: Math.max(r0, 0.001), r: r0, th }; }
    if (kind === 3) {
      const K = st.bundle.count, cov = st.bundle.cover ?? 1, sK = Math.sin(Math.PI / K) * cov, rho = r0 / (1 + sK), rf = rho * sK, ang = (side / K + u.bTwist.value * v + rnd) * TAU, d = v3.add(v3.mul(W, Math.cos(ac)), v3.mul(Nn, Math.sin(ac)));
      const c = v3.add(v3.mul(W, Math.cos(ang) * rho), v3.mul(Nn, Math.sin(ang) * rho)); return { p: v3.add(F.P, v3.add(c, v3.mul(d, rf))), n: d, T: F.T, size: Math.max(rf, 0.001), r: r0, rf, th, K, cov };
    }
    return { p: v3.add(F.P, v3.mul(W, ac * r0)), n: v3.mul(Nn, side), T: F.T, size: Math.max(r0, 0.001), r: r0, th };
  }
  /** the JS twin: candidate attachments over the host's rest surface, weighted by area */
  function candidates(rule, rng, accept) {
    const on = rule.on ? new Set([].concat(rule.on)) : null, cells = [];
    for (const sw of pool.sweeps ?? []) {
      const st = sw.style, kd = kindOf(st); if (!sw.count || !sw.u || kd == null || (on && !on.has(st.id))) continue;
      for (const n of selOf(sw)) for (let k = 0; k < S; k++) {
        const vm = (k + 0.5) / S, a = curveAt(pts(n), S, k / S).P, b = curveAt(pts(n), S, (k + 1) / S).P, len = v3.len(v3.sub(b, a)), q = surface(sw, n, vm, 0, 0);
        const per = kd === 0 ? TAU * q.r : kd === 1 ? 2 * q.hw : kd === 3 ? TAU * q.rf * q.K : 4 * q.r; if (per * len > 0) cells.push({ sw, n, k, area: per * len });
      }
    }
    const cdf = new Float64Array(cells.length); let A = 0; cells.forEach((c, i) => { A += c.area; cdf[i] = A; });
    const draw = () => {
      const x = rng() * A; let l = 0, h = cells.length - 1; while (l < h) { const m = (l + h) >> 1; if (cdf[m] < x) l = m + 1; else h = m; }
      const c = cells[l], kind = kindOf(c.sw.style), v = (c.k + rng()) / S, ac = kind === 0 || kind === 3 ? rng() * TAU : (rng() * 2 - 1) * 0.92, side = kind === 3 ? Math.floor(rng() * c.sw.style.bundle.count) : rng() < 0.5 ? -1 : 1, q = surface(c.sw, c.n, v, ac, side), s = strands[c.n];
      const T0 = curveAt(pts(c.n), S, Math.max(v - 0.04, 0)).T, T1 = curveAt(pts(c.n), S, Math.min(v + 0.04, 1)).T, L = curveAt(pts(c.n), S, 1).P, curv = v3.len(v3.sub(T1, T0)) / 0.08;
      const sw = c.sw, u = sw.u, H1 = kind === 1 ? [0, u.cover.value, u.depth.value, 0] : kind === 3 ? [q.r, q.K, u.bTwist.value, q.th ?? 0] : [q.r, 0, 0, q.th ?? 0];
      void L;
      return { H: [[c.n, v, ac, kind], H1, [kind === 3 ? 1 : side, u.fuseSwell.value, kind === 3 ? side : 0, q.cov ?? 1]], p: q.p, n: q.n, T: q.T, v, size: q.size, curv, rank: s.rank ?? 0, proxy: Math.min(s.proxy ?? 0, NP - 1),
        color: o.colorOf ? o.colorOf(c.n, v, sw) : styleColor(sw, v, s.rand ?? 0), glow: styleGlow(sw, v), style: sw.style.id };
    };
    return { area: A, draw, accept };
  }
  /** the GPU side: the host surface where unit j sits, in the host's current pose */
  function frame(TSL, H0, H1, H2) {
    const { float, vec2, vec3, normalize, cross, dot, cos, sin, max, abs, length, clamp: tc, mix, step } = TSL;
    const F = strandFrame(pool, H0.x.toUint(), H0.y), pr = pool.PRX.element(F.C.x.toUint().mul(2)), stg = pool.U?.stagger ?? float(0), gS = tc(pr.x.sub(F.B.w.mul(stg)).div(float(1).sub(stg)), 0, 1).toVar('dgS');
    const ac = H0.z, kind = H0.w, W = F.W.mul(cos(H1.w)).add(cross(F.T, F.W).mul(sin(H1.w))).toVar('dW'), Nn = cross(F.T, W).toVar('dN');
    const mT = max(float(1).sub(abs(kind)), 0), mP = max(float(1).sub(abs(kind.sub(1))), 0), mF = max(float(1).sub(abs(kind.sub(2))), 0), mB = max(float(1).sub(abs(kind.sub(3))), 0);
    const r = H1.x.mul(gS).mul(pr.z).mul(float(1).add(H2.y.mul(F.fw))).toVar('dR'), d = W.mul(cos(ac)).add(Nn.mul(sin(ac))).toVar('dd');
    const K = max(H1.y, 2), sK = sin(float(Math.PI).div(K)).mul(H2.w), rhoB = r.div(sK.add(1)), angB = H2.z.div(K).add(H1.z.mul(H0.y)).add(F.D.w).mul(TAU), pB = W.mul(cos(angB)).add(Nn.mul(sin(angB))).mul(rhoB).add(d.mul(rhoB.mul(sK)));
    const rel = vec2(F.P.x.sub(F.D.x), F.P.z.sub(F.D.y)), rho = length(rel), rad = normalize(vec3(rel.x, 0, rel.y).add(vec3(1e-5, 0, 0))), hw = rho.mul(Math.PI).div(max(F.C.w, 1)).mul(H1.y).mul(pr.x);
    const Nr = Nn.mul(step(0, dot(Nn, rad)).mul(2).sub(1)), pP = W.mul(ac.mul(hw)).add(Nr.mul(hw.mul(H1.z).mul(float(1).sub(ac.mul(ac))))), nP = normalize(Nr.add(W.mul(ac.mul(H1.z).mul(1.6))));
    const P = F.P.add(d.mul(r).mul(mT)).add(pP.mul(mP)).add(W.mul(ac.mul(r)).mul(mF)).add(pB.mul(mB));
    const N = normalize(d.mul(mT.add(mB)).add(nP.mul(mP)).add(Nn.mul(H2.x).mul(mF)).add(vec3(0, 1e-5, 0)));
    const live = float(F.B.w.lessThan(pr.y)).mul(float(pr.x.greaterThan(0.004)));
    return { P, N, T: F.T, gate: live.mul(TSL.smoothstep(0.15, 0.75, gS)) };
  }
  return { kind: 'pool', pool, proxies, bounds: { min: bmin, max: bmax }, lodOf: pool.lodOf, lod: pool.lod, candidates, frame, restPts: pts };
}

/** A mesh host (static, or moved rigidly by its matrixWorld): area-weighted points on its triangles. */
function meshHost(env, mesh) {
  const { THREE, TSL } = env, g = mesh.geometry, P = g.attributes.position, Nm = g.attributes.normal, I = g.index ? g.index.array : null, nt = (I ? I.length : P.count) / 3;
  mesh.updateMatrixWorld(true); const M = mesh.matrixWorld, uM = TSL.uniform(new THREE.Matrix4().copy(M)), col = mesh.material?.color ? rgb(mesh.material.color) : [0.5, 0.5, 0.5];
  const vtx = (i) => [P.getX(i), P.getY(i), P.getZ(i)], tri = (t) => (I ? [I[t * 3], I[t * 3 + 1], I[t * 3 + 2]] : [t * 3, t * 3 + 1, t * 3 + 2]);
  const toW = (p) => { const q = new THREE.Vector3(...p).applyMatrix4(M); return [q.x, q.y, q.z]; };
  const cdf = new Float64Array(nt); let A = 0; for (let t = 0; t < nt; t++) { const [a, b, c] = tri(t).map((i) => toW(vtx(i))); A += v3.len(v3.cross(v3.sub(b, a), v3.sub(c, a))) / 2; cdf[t] = A; }
  g.computeBoundingBox(); const bb = g.boundingBox, bmin = toW([bb.min.x, bb.min.y, bb.min.z]), bmax = toW([bb.max.x, bb.max.y, bb.max.z]), hgt = Math.max(bb.max.y - bb.min.y, 1e-6);
  function candidates(rule, rng) {
    const draw = () => {
      const x = rng() * A; let l = 0, h = nt - 1; while (l < h) { const m = (l + h) >> 1; if (cdf[m] < x) l = m + 1; else h = m; }
      const [ia, ib, ic] = tri(l), a = vtx(ia), b = vtx(ib), c = vtx(ic); let r1 = rng(), r2 = rng(); if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
      const p = v3.add(a, v3.add(v3.mul(v3.sub(b, a), r1), v3.mul(v3.sub(c, a), r2))), fn = v3.norm(v3.cross(v3.sub(b, a), v3.sub(c, a)));
      const n = Nm ? v3.norm(v3.add(v3.mul([Nm.getX(ia), Nm.getY(ia), Nm.getZ(ia)], 1 - r1 - r2), v3.add(v3.mul([Nm.getX(ib), Nm.getY(ib), Nm.getZ(ib)], r1), v3.mul([Nm.getX(ic), Nm.getY(ic), Nm.getZ(ic)], r2)))) : fn;
      let t = v3.norm(v3.sub(b, a)); const ax = rule?.orient?.along; if (ax) { const d = v3.sub(ax, v3.mul(n, v3.dot(ax, n))); if (v3.len(d) > 1e-3) t = v3.norm(d); }
      const pw = toW(p), nw = v3.norm(v3.sub(toW(v3.add(p, n)), pw)), tw = v3.norm(v3.sub(toW(v3.add(p, t)), pw)), v = (p[1] - bb.min.y) / hgt;
      return { H: [[...p, 0], [...n, 0], [...t, 0]], p: pw, n: nw, T: tw, v, size: Math.sqrt(A) * 0.05, curv: 0, rank: 0, proxy: 0, color: col, glow: [0, 0, 0], style: 'mesh' };
    };
    return { area: A, draw };
  }
  function frame(T, H0, H1, H2) { const { vec4, normalize, float } = T; return { P: uM.mul(vec4(H0.xyz, 1)).xyz, N: normalize(uM.mul(vec4(H1.xyz, 0)).xyz), T: normalize(uM.mul(vec4(H2.xyz, 0)).xyz), gate: float(1) }; }
  const c = v3.mul(v3.add(bmin, bmax), 0.5), cL = new THREE.Vector3((bb.min.x + bb.max.x) / 2, (bb.min.y + bb.max.y) / 2, (bb.min.z + bb.max.z) / 2), cW = new THREE.Vector3();
  // centerNow: where the host's middle is now (a component placed after it was made carries its dress with it; the guests' level of detail measures from here, not from where it was built)
  return { kind: 'mesh', proxies: [{ center: c, bound: v3.len(v3.sub(bmax, bmin)) / 2 }], bounds: { min: bmin, max: bmax }, lodOf: null, candidates, frame, update() { mesh.updateMatrixWorld(); uM.value.copy(mesh.matrixWorld); },
    centerNow() { cW.copy(cL).applyMatrix4(mesh.matrixWorld); return [cW.x, cW.y, cW.z]; } };
}

/**
 * A height host: an animated terrain (shifting dunes, swelling hills, height from a flowing field). Everything dressed on it follows its height and tilts with its slope.
 *   heightNode(x, z)  TSL float node (the GPU side; may read time uniforms: the land moves, the guests ride it)
 *   heightAt(x, z)    the JS twin at the current time (placing, picking, walking)
 *   area              [x0, z0, x1, z1]; colorAt(x, z) -> [r, g, b] linear (optional); eps: the finite-difference step for the slope (m)
 */
export function heightHost(env, { heightNode, heightAt, area, colorAt = null, eps = 0.05, lod = null }) {
  const [x0, z0, x1, z1] = area, A = (x1 - x0) * (z1 - z0);
  const hJS = (x, z) => heightAt(x, z), nJS = (x, z) => v3.norm([-(hJS(x + eps, z) - hJS(x - eps, z)) / (2 * eps), 1, -(hJS(x, z + eps) - hJS(x, z - eps)) / (2 * eps)]);
  function candidates(rule, rng) {
    return { area: A, draw: () => { const x = x0 + rng() * (x1 - x0), z = z0 + rng() * (z1 - z0), y = hJS(x, z); return { H: [[x, z, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], p: [x, y, z], n: nJS(x, z), T: [1, 0, 0], v: 0, size: 1, curv: 0, rank: 0, proxy: 0, color: colorAt ? colorAt(x, z) : [0.25, 0.3, 0.15], glow: [0, 0, 0], style: 'height' }; } };
  }
  function frame(T, H0) {
    const { float, vec3, normalize } = T, x = H0.x, z = H0.y, e = float(eps), h = heightNode(x, z), hx = heightNode(x.add(e), z).sub(heightNode(x.sub(e), z)).div(e.mul(2)), hz = heightNode(x, z.add(e)).sub(heightNode(x, z.sub(e))).div(e.mul(2));
    return { P: vec3(x, h, z), N: normalize(vec3(hx.negate(), 1, hz.negate())), T: normalize(vec3(1, hx, 0)), gate: float(1) };
  }
  const cy = hJS((x0 + x1) / 2, (z0 + z1) / 2);
  return { isHeightHost: true, kind: 'height', heightAt: hJS, normalAt: nJS, proxies: [{ center: [(x0 + x1) / 2, cy, (z0 + z1) / 2], bound: Math.hypot(x1 - x0, z1 - z0) / 2 + 2 }], bounds: { min: [x0, cy - 1, z0], max: [x1, cy + 1, z1] }, lodOf: null, lod, candidates, frame };
}

function asHost(env, host) {
  if (host?.isDressed) return poolHost(env, host.pool, { restPoint: host.restPoint, colorOf: host.colorOf });
  if (host?.candidates && host?.frame) return host;
  if (host?.isMesh && host.geometry) return meshHost(env, host);
  const pool = host?.pool ?? (host?.STR && host?.sweeps ? host : null);
  if (pool) { if (!pool.strands?.[0]?.rest) throw new Error('dress: this host pool keeps no strands (a streamed field); build it with createField without stream'); return poolHost(env, pool); }
  throw new Error('dress: unsupported host');
}

// ------------------------------------------------------------------------------------------------ guests: units cut from a few builds of the guest recipe
function paramsOf(recipe, gap, preset, params) {
  const d = {}; for (const [k, s] of Object.entries(recipe.schema ?? {})) d[k] = s.default;
  const pp = preset ? (gap ? gap.PRESETS?.[preset]?.params : recipe.PRESETS?.[preset]) ?? {} : {};
  return { ...d, ...pp, ...(params ?? {}) };
}
function guestUnits(env, guest) {
  const gap = guest.recipe?.create && guest.recipe?.recipe ? guest.recipe : null, recipe = gap ? gap.recipe : typeof guest.recipe === 'string' ? env.recipes?.[guest.recipe] : guest.recipe;
  if (!recipe?.build) throw new Error('dress: unknown guest recipe ' + (guest.recipe?.meta?.id ?? guest.recipe));
  const P = paramsOf(recipe, gap, guest.preset, guest.params), S = guest.S ?? recipe.meta.S, units = [], variants = guest.variants ?? 3, pr = { radius: 0.3, height: 0.3, ...(guest.proxy ?? {}) };
  for (let k = 0; k < variants; k++) {
    const proxy = { id: `dress-guest-${k}`, shape: 'cylinder', pos: [0, pr.height / 2, 0], radius: pr.radius, height: pr.height, scale: pr.scale ?? 1 };
    const b = recipe.build({ proxy, params: P, rng: mulberry(hashSeed('dress-guest:' + (recipe.meta.id ?? ''), (guest.seed ?? 1) * 31 + k)), S, q: guest.q ?? 1, index: 0, budget: guest.budget ?? 6000 });
    const ss_ = b.strands, top = new Int32Array(ss_.length);
    ss_.forEach((s, i) => { let j = i, guard = 0; while (ss_[j].parent != null && ss_[j].parent >= 0 && guard++ < 64) j = ss_[j].parent; top[i] = j; });
    const groups = new Map(); ss_.forEach((s, i) => { if (s.skin) return; const key = guest.unit === 'build' ? 0 : top[i]; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(i); });
    for (const [key, list] of groups) {
      const anchor = guest.unit === 'build' ? [0, 0, 0] : ss_[key].root; let L = 0;
      for (const i of list) { const s = ss_[i]; for (let q = 0; q <= S; q++) L = Math.max(L, v3.len([s.root[0] - anchor[0] + s.rest[q * 4], s.root[1] - anchor[1] + s.rest[q * 4 + 1], s.root[2] - anchor[2] + s.rest[q * 4 + 2]])); }
      const local = new Map(list.map((i, n) => [i, n]));
      units.push({ anchor, len: Math.max(L, 1e-4), strands: list.map((i) => ({ s: ss_[i], parentLocal: ss_[i].parent != null && ss_[i].parent >= 0 && local.has(ss_[i].parent) ? local.get(ss_[i].parent) : -1 })) });
    }
  }
  if (!units.length) throw new Error('dress: the guest recipe built nothing');
  const meanLen = units.reduce((a, u) => a + u.len, 0) / units.length;
  return { recipe, P, S, units, meanLen, styles: recipe.styles(P, S) };
}

// ------------------------------------------------------------------------------------------------ orientation (the same maths on the GPU and in JS)
/** guest frame from the host surface: Y = the guest's growth axis (the normal, combed toward the host tip, lifted to the sky, bent by a flow), X and Z = cross axes (Z downstream), spun per unit */
function orientJS(o, N, T, O) {
  const n = N, Tn = v3.sub(T, v3.mul(n, v3.dot(T, n))), C = v3.norm(v3.add(Tn, [1e-5, 2e-5, 1e-5])), B = v3.cross(n, C);
  const up0 = v3.norm(mix3(n, C, o.comb)), up1 = v3.norm(mix3(up0, [0, 1, 0], o.up)), up2 = v3.norm(v3.add(up1, v3.mul(o.flow ?? [0, 0, 0], o.flowK ?? 0)));
  const td = v3.add(v3.mul(B, Math.cos(O[1])), v3.mul(C, Math.sin(O[1]))), Y = v3.norm(v3.add(up2, v3.mul(td, O[2])));
  const ref = Math.abs(v3.dot(Y, C)) >= 0.92 ? B : C, Z0 = v3.norm(v3.add(v3.sub(ref, v3.mul(Y, v3.dot(ref, Y))), [1e-5, 0, 1e-5])), X0 = v3.cross(Y, Z0);
  const X = v3.add(v3.mul(X0, Math.cos(O[0])), v3.mul(v3.cross(Y, X0), Math.sin(O[0])));
  return { X, Y, Z: v3.cross(X, Y) };
}
function orientTSL(TSL, u, N, T, O) {
  const { normalize, cross, dot, mix, cos, sin, vec3, abs, step } = TSL;
  const n = N.toVar('dn'), C = normalize(T.sub(n.mul(dot(T, n))).add(vec3(1e-5, 2e-5, 1e-5))).toVar('dC'), B = cross(n, C).toVar('dB');
  const up0 = normalize(mix(n, C, u.comb)), up1 = normalize(mix(up0, vec3(0, 1, 0), u.up)), up2 = normalize(up1.add(u.flow.mul(u.flowK)));
  const td = B.mul(cos(O.y)).add(C.mul(sin(O.y))), Y = normalize(up2.add(td.mul(O.z))).toVar('dY');
  const ref = mix(C, B, step(0.92, abs(dot(Y, C)))), Z0 = normalize(ref.sub(Y.mul(dot(ref, Y))).add(vec3(1e-5, 0, 1e-5))), X0 = cross(Y, Z0).toVar('dX0');
  return { X: X0.mul(cos(O.x)).add(cross(Y, X0).mul(sin(O.x))), Y, n };
}

// ------------------------------------------------------------------------------------------------ dress
export function dress(env, host, guest, rule = {}) {
  const { THREE, TSL, renderer, wind } = env, R = { ...DEF, ...rule, where: { ...DEF.where, ...(rule.where ?? {}) }, orient: { ...DEF.orient, ...(rule.orient ?? {}) }, scale: { ...DEF.scale, ...(rule.scale ?? {}) }, color: { ...DEF.color, ...(rule.color ?? {}) }, motion: { ...DEF.motion, ...(rule.motion ?? {}) } };
  const t0 = performance.now(), H = asHost(env, host), G = guestUnits(env, R.segs > 1 ? { ...guest, S: Math.round(R.segs) } : guest), S = G.S, S1 = S + 1, rng = mulberry(hashSeed('dress', R.seed ?? guest.seed ?? 1));

  // ---- placing: candidates over the host's rest surface, weighted by the WHERE rule, spaced (each guest has its own room), sized by the scale ladder
  const W = R.where, src = H.candidates(R, rng), bmin = H.bounds.min, bmax = H.bounds.max, hgt = Math.max(bmax[1] - bmin[1], 1e-6);
  if (!(src.area > 0)) throw new Error('dress: the host has no surface this rule can dress (no strands its sweeps select)');
  const weight = (c) => {
    let w = 1;
    if (W.along) w *= band(c.v, W.along, W.alongSoft ?? 0.04);
    if (W.height) w *= band((c.p[1] - bmin[1]) / hgt, W.height, W.heightSoft ?? 0.04);
    if (W.facing) { const f = W.facing, d = v3.norm(f.dir ?? [0, 1, 0]), m = f.min ?? 0, so = f.soft ?? 0.2; w *= ss(m - so, m + so, v3.dot(c.n, d)); }
    if (W.courses) { const k = W.courses, f = (((c.v * (k.count ?? 6) + (k.offset ?? 0)) % 1) + 1) % 1, wd = k.width ?? 0.45; w *= 1 - (k.depth ?? 0.75) * (1 - ss(1 - wd - 0.06, 1 - wd + 0.06, f)); }
    if (W.tips) w *= W.tips > 0 ? Math.pow(c.v, W.tips) : Math.pow(1 - c.v, -W.tips);
    if (W.curvature) w *= 1 - W.curvature + W.curvature * ss(W.curvRange?.[0] ?? 0.6, W.curvRange?.[1] ?? 3, c.curv);
    if (W.noise) { const nz = W.noise, sc = nz.scale ?? 3, x = noise3(c.p[0] * sc, c.p[1] * sc, c.p[2] * sc, nz.seed ?? 7); w *= ss((nz.cut ?? 0.45) - (nz.soft ?? 0.12), (nz.cut ?? 0.45) + (nz.soft ?? 0.12), x); }
    if (W.fn) w *= clamp(W.fn(c), 0, 1);
    return w;
  };
  const want = Math.min(R.count ?? Math.round((R.density ?? 2000) * src.area), R.max ?? 24000), tries = R.count ? want * 80 : want, spacing = R.spacing ?? 0, cellS = Math.max(spacing * 2, 1e-3), grid = new Map(), units = [];
  const near = (p) => { if (!spacing) return false; const i0 = Math.floor(p[0] / cellS), j0 = Math.floor(p[1] / cellS), k0 = Math.floor(p[2] / cellS); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) for (const q of grid.get(`${i0 + i},${j0 + j},${k0 + k}`) ?? []) if (v3.len(v3.sub(p, q)) < spacing) return true; return false; };
  const ladder = R.scale.ladder, lt = ladder.reduce((a, l) => a + l[1], 0) || 1, pickL = () => { let a = rng() * lt; for (const l of ladder) { a -= l[1]; if (a < 0) return l[0]; } return 1; };
  for (let t = 0; t < tries && units.length < want; t++) {
    const c = src.draw(); if (rng() >= weight(c) || near(c.p)) continue;
    if (spacing) { const key = `${Math.floor(c.p[0] / cellS)},${Math.floor(c.p[1] / cellS)},${Math.floor(c.p[2] / cellS)}`; if (!grid.has(key)) grid.set(key, []); grid.get(key).push(c.p); }
    const sc = R.scale, L0 = (sc.length ?? sc.fit * c.size) * pickL() * (sc.along[0] + (sc.along[1] - sc.along[0]) * c.v) * (1 + (rng() * 2 - 1) * sc.jitter), L = clamp(L0, sc.min, sc.max);
    const unit = G.units[Math.floor(rng() * G.units.length)], s = L / G.meanLen, O = [rng() * TAU * R.orient.spin, rng() * TAU, R.orient.tilt * (0.3 + 0.7 * rng()), s];
    const front = rng() < 0.35 ? rng() : c.v, rank = c.rank + (1 - c.rank) * (0.02 + 0.96 * front);
    units.push({ c, unit, s, O, rank, vary: rng() });
  }
  const U = units.length; if (!U) throw new Error('dress: the rule placed nothing (check where, on and density)');

  // ---- the guest strands: every unit's strands, rooted in its frame (local coordinates, the recipe's own up = +Y), parents before children
  const strands = [], unitOf = [], colorOf = [], O_ = R.orient, sink = R.sink;
  units.forEach((g, j) => {
    const base = strands.length, f = orientJS(O_, g.c.n, g.c.T, g.O), root0 = v3.sub(g.c.p, v3.mul(g.c.n, sink * g.s * G.meanLen)), toW = (l) => v3.add(root0, v3.mul(v3.add(v3.add(v3.mul(f.X, l[0]), v3.mul(f.Y, l[1])), v3.mul(f.Z, l[2])), g.s));
    const hc = g.c.color.map((x) => x * (1 + (g.vary - 0.5) * 2 * R.color.vary)), hg = g.c.glow.map((x) => x * R.color.glow);
    for (const { s, parentLocal } of g.unit.strands) {
      const lr = v3.sub(s.root, g.unit.anchor), mid = Math.max(1, S >> 1), a = toW(v3.add(lr, [s.rest[(mid - 1) * 4], s.rest[(mid - 1) * 4 + 1], s.rest[(mid - 1) * 4 + 2]])), b = toW(v3.add(lr, [s.rest[mid * 4], s.rest[mid * 4 + 1], s.rest[mid * 4 + 2]])), tw = v3.sub(b, a);
      strands.push({ root: lr, rest: s.rest, level: s.level ?? (parentLocal >= 0 ? 1 : 0), parent: parentLocal >= 0 ? base + parentLocal : -1, attachU: s.attachU ?? S, proxy: g.c.proxy, group: s.group, leaf: s.leaf,
        stiff: Math.max((s.stiff ?? 0.05) * R.motion.stiff, R.motion.minStiff), windK: (s.windK ?? 1) * R.motion.wind, damp: Math.min((s.damp ?? 0.95) * R.motion.damp, 0.995), gravity: s.gravity ?? 0, wobble: 0, phase: s.phase ?? 0,
        rank: Math.min(g.rank + (s.level ? 0.0005 * s.level : 0), 0.9999), rand: s.rand ?? g.vary, sideAng: Math.atan2(tw[2], tw[0]) + Math.PI / 2 + ((s.rand ?? 0.5) - 0.5) * 0.6, axis: [root0[0], root0[2]], rscale: (s.rscale ?? 1) * g.s, net: 0, around: s.around ?? 0, _toW: toW, _lr: lr });
      unitOf.push(j); colorOf.push(hc, hg);
    }
  });
  const packed = packStrands(strands, S), N = packed.N, remap = packed.remap, restWorld = new Float32Array(N * S1 * 3), strandCol = new Float32Array(N * 8);
  strands.forEach((s, i) => {
    const n = remap[i]; packed.sd[n * S_SD * 4 + 22] = unitOf[i]; strandCol.set([...colorOf[i * 2], 0, ...colorOf[i * 2 + 1], 0], n * 8);
    for (let k = 0; k <= S; k++) { const w = s._toW(v3.add(s._lr, [s.rest[k * 4], s.rest[k * 4 + 1], s.rest[k * 4 + 2]])); restWorld.set(w, (n * S1 + k) * 3); const o = (n * S1 + k) * 8; packed.state.set(w, o); packed.state.set(w, o + 4); }
  });
  for (const s of packed.strands) { delete s._toW; delete s._lr; }

  // ---- the guest pool: an ordinary recipes-core pool (its sweeps draw it); its own solver never runs, the two passes below move it
  const proxies = H.proxies.map((p, i) => ({ id: 'dress-' + i, center: p.center, bound: p.bound + G.meanLen * 2.5 }));
  const pool = createPool(env, { S, packed, proxies, styles: G.styles, lod: H.lod ?? R.lod ?? undefined, detail: R.detail });
  const { Fn, If, Loop, uniform, storage, instanceIndex, float, vec3, vec4, mix, normalize, cross, dot, length, max, min, floor, pow, clamp: tc } = TSL;
  const u = { comb: uniform(O_.comb), up: uniform(O_.up), flow: uniform(new THREE.Vector3(...(O_.flow ?? [0, 0, 0]))), flowK: uniform(O_.flowK ?? 0), sink: uniform(sink * G.meanLen), units: uniform(U),
    rigid: uniform(R.motion.mode === 'rigid' ? 1 : 0), calmWind: uniform(MOTION.wind), calmDamp: uniform(MOTION.damp), dt2: uniform(1 / 3600), tipSoft: uniform(0.45), vmax: uniform(0.3), base: uniform(0), count: uniform(0), segs: uniform(S1) };
  const att = new Float32Array(U * 16); units.forEach((g, j) => { att.set(g.c.H[0], j * 16); att.set(g.c.H[1], j * 16 + 4); att.set(g.c.H[2], j * 16 + 8); att.set(g.O, j * 16 + 12); });
  const attA = new THREE.StorageBufferAttribute(att, 4), frA = new THREE.StorageBufferAttribute(new Float32Array(U * 12), 4), ATT = storage(attA, 'vec4', U * 4).toReadOnly(), FRW = storage(frA, 'vec4', U * 3), FRR = storage(frA, 'vec4', U * 3).toReadOnly();
  // pass 1: a frame per unit from the host's current surface
  const attachK = Fn(() => {
    const j = instanceIndex, o = j.mul(4);
    If(j.lessThan(u.units.toUint()), () => {
      const h0 = ATT.element(o), h1 = ATT.element(o.add(1)), h2 = ATT.element(o.add(2)), O = ATT.element(o.add(3)), hs = H.frame(TSL, h0, h1, h2), f = orientTSL(TSL, u, hs.N, hs.T, O);
      FRW.element(j.mul(3)).assign(vec4(hs.P.sub(f.n.mul(u.sink.mul(O.w))), O.w.mul(hs.gate))); FRW.element(j.mul(3).add(1)).assign(vec4(f.X, 0)); FRW.element(j.mul(3).add(2)).assign(vec4(f.Y, 0));
    });
  })().compute(U);
  // pass 2: every guest strand in its unit's frame (parents first), trailing with its own stiffness, the wind and heavy damping; the root pinned to the surface
  const SD = pool.SD, RST = pool.RST, PRX = pool.PRX, STW = storage(pool.bufs.stateA, 'vec4', N * S1 * 2), stg = pool.U.stagger;
  const rotBy = (v, rk, rc, rs) => v.mul(rc).add(cross(rk, v).mul(rs)).add(rk.mul(dot(rk, v).mul(float(1).sub(rc))));
  const strandK = Fn(() => {
    const sid = instanceIndex.add(u.base.toUint()).toVar('gsid'), o = sid.mul(S_SD), A = SD.element(o), B = SD.element(o.add(1)), C = SD.element(o.add(2)), E = SD.element(o.add(4)), F5 = SD.element(o.add(5));
    const pr = PRX.element(C.x.toUint().mul(2)), grow = tc(pr.x.sub(B.w.mul(stg)).div(float(1).sub(stg)), 0, 1).toVar('ggrow');
    If(instanceIndex.lessThan(u.count.toUint()).and(B.w.lessThan(pr.y)).and(pr.x.greaterThan(0.002)), () => {
      const uo = F5.z.toUint().mul(3), f0 = FRR.element(uo), X = FRR.element(uo.add(1)).xyz.toVar('gX'), Y = FRR.element(uo.add(2)).xyz.toVar('gY'), Z = cross(X, Y).toVar('gZ'), sc = f0.w.toVar('gsc'), i0 = sid.mul(S1);
      const toW = (l) => X.mul(l.x).add(Y.mul(l.y)).add(Z.mul(l.z));
      const root = f0.xyz.add(toW(A.xyz.mul(sc))).toVar('groot'), rk = vec3(0, 1, 0).toVar('grk'), rc = float(1).toVar('grc'), rs = float(0).toVar('grs');
      If(C.y.greaterThan(-0.5), () => {
        const pi = C.y.toUint().mul(S1), ai = min(floor(C.z), float(S - 1)), fa = C.z.sub(ai), ii = pi.add(ai.toUint()), q0 = STW.element(ii.mul(2)).xyz, q1 = STW.element(ii.add(1).mul(2)).xyz;
        const curT = normalize(q1.sub(q0).add(vec3(0, 1e-6, 0))), restT = normalize(toW(RST.element(ii.add(1)).xyz.sub(RST.element(ii).xyz)).add(vec3(0, 1e-6, 0)));
        root.assign(mix(q0, q1, fa)); const ax = cross(restT, curT), sn = length(ax); rk.assign(ax.div(max(sn, 1e-5))); rc.assign(dot(restT, curT)); rs.assign(sn);
      });
      STW.element(i0.mul(2)).assign(vec4(root, 0)); STW.element(i0.mul(2).add(1)).assign(vec4(root, 0));
      const pp = root.toVar('gpp'), ramp = TSL.smoothstep(0.35, 1.0, grow), dampE = mix(E.y.mul(0.84), E.y, ramp).mul(u.calmDamp), first = float(pr.w.greaterThan(0.5));
      Loop({ start: 1, end: u.segs }, ({ i }) => {
        const t = i.toFloat().div(S), idx = i0.add(i.toUint()), x = STW.element(idx.mul(2)).xyz.toVar('gx'), xp = STW.element(idx.mul(2).add(1)).xyz;
        const rl = RST.element(idx).xyz, rv = rotBy(toW(rl.mul(sc.mul(grow))), rk, rc, rs), target = root.add(rv).toVar('gtgt');
        const acc = wind.at(x).mul(B.y).mul(u.calmWind).mul(pow(t, 1.3)).mul(ramp).add(vec3(0, E.x.mul(-9.8), 0)), stiff = B.x.mul(float(1).sub(u.tipSoft.mul(t)));
        const vel = x.sub(xp), vl = max(length(vel), 1e-6), velC = vel.mul(min(float(1), u.vmax.div(vl)));
        const xn = x.add(velC.mul(dampE)).add(acc.mul(u.dt2)).add(target.sub(x).mul(stiff)).toVar('gxn');
        const far = max(length(rl).mul(sc).mul(3), 0.02), snap = max(first, float(length(x.sub(target)).greaterThan(far))).toVar('gsnap');
        xn.assign(mix(xn, target, max(snap, u.rigid)));
        const segL = length(rl.sub(RST.element(idx.sub(1)).xyz)).mul(sc).mul(grow), d = xn.sub(pp); xn.assign(pp.add(d.div(max(length(d), 1e-6)).mul(segL)));
        STW.element(idx.mul(2)).assign(vec4(xn, 0)); STW.element(idx.mul(2).add(1)).assign(vec4(mix(x, xn, snap), 0)); pp.assign(xn);
      });
    });
  })().compute(1);
  const levels = packed.levels, DT = 1 / 60; let acc = 0;
  const dispatch = () => { renderer.compute(attachK); for (const l of levels) { u.base.value = l.start; u.count.value = l.count; strandK.count = l.count; strandK.updateDispatchCount?.(); renderer.compute(strandK); } };

  // ---- colour from the host: each guest instance carries the host's colour (and glow) where it sits; the guest keeps its own shading along its length and, a little, its own tips;
  //      its own emission (rim, tip glow) keeps its strength but takes the host's hue, so a green-rimmed grass blade on an orange lip glows orange

  const uc = { host: uniform(R.color.host), tip: uniform(R.color.tip), root: uniform(R.color.root), glow: uniform(1) };
  for (const sw of pool.sweeps) {
    if (!sw.mat || !sw.count) continue;
    const st = sw.style, rep = Math.max(1, st.bundle?.count ?? st.repeat ?? 1), sel = []; pool.strands.forEach((s, n) => { if (!st.select || st.select(s)) sel.push(n); });
    const arr = new Float32Array(sel.length * 8); sel.forEach((n, i) => arr.set(strandCol.subarray(n * 8, n * 8 + 8), i * 8));
    const HC = storage(new THREE.StorageBufferAttribute(arr, 4), 'vec4', sel.length * 2).toReadOnly(), ii = instanceIndex.div(rep), hc = TSL.varying(HC.element(ii.mul(2)).xyz, 'dressHC' + st.id), hg = TSL.varying(HC.element(ii.mul(2).add(1)).xyz, 'dressHG' + st.id);
    const tN = TSL.varyingProperty('float', st.id + 'T'), k = uc.host.mul(float(1).sub(uc.tip.mul(TSL.smoothstep(0.55, 1, tN)))), shade = mix(uc.root, float(1.15), TSL.smoothstep(0, 0.9, tN));
    const lum = (c) => dot(c, vec3(0.2126, 0.7152, 0.0722)), em = sw.mat.emissiveNode, hcN = hc.div(max(lum(hc), 0.03));
    sw.mat.colorNode = mix(sw.mat.colorNode, hc.mul(shade), k);
    sw.mat.emissiveNode = mix(em, hcN.mul(lum(em)), k).add(hg.mul(TSL.smoothstep(0.25, 1, tN)).mul(uc.glow)); sw.mat.needsUpdate = true;
  }

  // ---- the Dressed
  const group = new THREE.Group(); group.name = 'dressed-' + (G.recipe.meta.id ?? 'guest'); group.add(pool.group);
  const tris = pool.sweeps.reduce((a, s) => a + (s.tris ?? 0), 0);
  const d = { isDressed: true, group, pool, host: H, guest: G, units, rule: R, frames: FRR, frameAttr: frA, uniforms: { ...u, ...uc },
    stats: { units: U, strands: N, particles: N * S1, tris, area: +src.area.toFixed(3), buildMs: Math.round(performance.now() - t0), levels: levels.length, guest: G.recipe.meta.id },
    /** world rest point of guest strand n (sorted), particle k: what a dress on this Dressed places on */
    restPoint: (n, k) => [restWorld[(n * S1 + k) * 3], restWorld[(n * S1 + k) * 3 + 1], restWorld[(n * S1 + k) * 3 + 2]],
    /** the colour this Dressed shows at strand n, v along it (its style mixed with the host colour it took) */
    colorOf: (n, v, sw) => { const own = styleColor(sw, v, pool.strands[n].rand ?? 0), hc = [strandCol[n * 8], strandCol[n * 8 + 1], strandCol[n * 8 + 2]], k = R.color.host * (1 - R.color.tip * ss(0.55, 1, v)); return mix3(own, hc.map((x) => x * (R.color.root + (1.15 - R.color.root) * ss(0, 0.9, v))), k); },
    /** TSL: the frame of unit j (an instanced mesh guest, a pebble or a tree, reads it in its vertex stage: root + (X x + Y y + Z z) * scale) */
    frameAt: (j) => { const f0 = FRR.element(j.mul(3)), X = FRR.element(j.mul(3).add(1)).xyz, Y = FRR.element(j.mul(3).add(2)).xyz; return { root: f0.xyz, scale: f0.w, X, Y, Z: cross(X, Y) }; },
    update(camera, now) {
      H.update?.(); if (H.centerNow && proxies.length === 1) proxies[0].center = H.centerNow();
      if (H.lodOf) { for (let i = 0; i < pool.NP; i++) pool.lodOf[i] = H.lodOf[Math.min(i, H.lodOf.length - 1)]; pool.update(null, now); }
      else pool.update(camera, now);
    },
    step(dt) { if (!N) return; acc = Math.min(acc + dt, DT * 3); while (acc >= DT) { acc -= DT; dispatch(); } },
    grow(on, dur = 3.4, now = pool.state2.t, o) { pool.grow(on ? 1 : 0, dur, now + (on ? R.delay : 0), o); },
    setColor(p) { for (const [k2, v] of Object.entries(p)) if (uc[k2]) uc[k2].value = v; },
    setOrient(p) { for (const [k2, v] of Object.entries(p)) { if (k2 === 'flow') u.flow.value.set(...v); else if (u[k2]) u[k2].value = v; } },
    kernels: [attachK, strandK],
    dispose() { pool.dispose(); group.removeFromParent(); } };
  return d;
}

export default dress;
