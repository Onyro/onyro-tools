// flowfan.js: Pure JS (Node tests, a Worker, the coral studio), no three.js. Four steps, each one knob group of the radial bundle: 1. THE FLAT SYSTEM (flowFlat): one trunk (the lower share, flowTrunk), then branches splitting again and again, mostly in two, sometimes uneven, every tip ending on ONE top line, pointing up. Every branch is a Hermite S-curve that leaves its fork along the parent's own heading (tangent-continuous: both children start on it) and arrives leaning toward the top. 2. THE BEND (placeFlow): the flat system's height axis is mapped onto the arc length of a drawn profile curve (bendProfile: Straight, Hook, S-curve, Wave crest), its width kept perpendicular: for a ring the width becomes an angle round the axis, so the copies tile one surface of revolution with no gaps. 3. COPIES on a ring (flowBundle): count copies, each its own seed, a wavy rim, an optional twist; the ring grows until the trunk lines clear each other. 4. RESOLVE (resolveFlow): lines of one copy or of different copies never pass through each other. 'remove' cuts the later line before the touching tube (its branches beyond go); 'connect' welds it into the earlier line as a smooth confluence (the same pair-of-pants junction a fork is); crossings are found between the tube radii in 3D, not the centrelines. 5. SWEPT (flowMeshes): every line a tube by the pipe model (r0^2 = r1^2 + r2^2) times the drawn widthProfile; forks are real pants (the parent's ring shared, split along a seam, the two children morphing from half-disks to circles once their axes stand a radius clear), so no two triangles of the mesh ever cross. With skin on, a thin membrane (skin) spans the gaps between neighbouring lines, welded to their lateral ring vertices (veins stand proud of it). Per vertex (canonical names, sdk/src/attrs/registry.js): u (warm share), v (depth share), shade, veinMask (1 vein.. 0 membrane), skinThick (m: the vein's radius, the skin's thickness), rimDist (m to the rim).
import { sampleCurve } from '../curve.js';

const rngOf = (seed) => { let s = ((seed >>> 0) * 2654435761 + 1013904223) >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t, ss = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]), unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/* the bend profiles (u outward, v up, in a unit box with the drawing's proportions); */
export const BEND_PROFILES = {
  Straight: [[0, 0], [0, 1]],
  Hook: [[0.4375, 0], [0.34, 0.012], [0.22, 0.05], [0.094, 0.14], [0.023, 0.27], [0, 0.39], [0, 0.625], [0.023, 0.81], [0.078, 0.945], [0.156, 1], [0.25, 0.98], [0.344, 0.93], [0.4, 0.94], [0.47, 0.915]],
  'S-curve': [[0, 0], [0.02, 0.2], [0.17, 0.4], [0.3, 0.62], [0.28, 0.8], [0.3, 1]],
  Umbrella: [[0.07, 0], [0.05, 0.15], [0.05, 0.5], [0.09, 0.62], [0.25, 0.72], [0.55, 0.76], [0.85, 0.73], [1.02, 0.62], [1.1, 0.45]],
  Mushroom: [[0.12, 0], [0.1, 0.35], [0.1, 1.15], [0.14, 1.28], [0.35, 1.4], [0.7, 1.46], [1.0, 1.4], [1.2, 1.26], [1.34, 1.08], [1.4, 0.94]],
  'Wave crest': [[0, 0], [0, 0.3], [0.06, 0.62], [0.22, 0.84], [0.42, 0.9], [0.55, 0.78], [0.62, 0.62], [0.7, 0.58], [0.78, 0.64]],
};
export const WIDTH_PROFILES = { Even: [[0, 1], [1, 1]], Tapering: [[0, 1], [0.5, 0.85], [1, 0.6]], 'Fine tips': [[0, 1], [0.6, 0.7], [1, 0.35]] };

export const FLOW_DEFAULTS = {
  flow: '0', flowDepth: 5, flowTrunk: 0.4, flowAspect: 0.9, flowSplit: 0.35, flowLean: 0.6, flowTangent: 1.1, flowJitter: 0.2, flowStep: 0.05, flowSides: 3, flowOpen: 0.08, flowFit: 1,
  bendProfile: BEND_PROFILES.Hook, bendSize: 2.4, widthProfile: WIDTH_PROFILES.Tapering, flowCover: 0.96, flowRoom: 4.4, rimWave: 0.03, rimWaves: 3, flowTwist: 0,
  resolve: 'remove', resolveGap: 0.0004, skin: '0', skinThick: 0.0006, skinFrom: 0.35, skinRim: 0.5,
};
export const flowOn = (K) => K && (K.flow === '1' || K.flow === 1 || K.flow === true);

/** THE FLAT SYSTEM in unit coordinates (height 0..1, width +-aspect/2): { nodes: [{ x, y, hx, hy, kind }], edges: [{ a, b, pts: [[x, y]...] }], tips } with every tip at y = 1 */
export function flowFlat(K0 = {}, seed = 1) {
  const K = { ...FLOW_DEFAULTS, ...K0 }, R = rngOf(seed * 977 + 13), depth = clamp(Math.round(K.flowDepth), 1, 8), n = 2 ** (depth - 1), asp = K.flowAspect;
  const xs = []; for (let k = 0; k < n; k++) xs.push((-0.5 + (k + 0.5 + (R() - 0.5) * K.flowJitter) / n) * asp);
  const yT = clamp(K.flowTrunk, 0.1, 0.75), Lmax = Math.ceil(Math.log2(n)), g = 0.62, yAt = (l) => yT + (1 - yT) * (1 - g ** l) / (1 - g ** (Lmax + 1)), up = clamp(K.flowLean, 0, 1);
  const nodes = [{ x: 0, y: 0, hx: 0, hy: 1, kind: 'root' }], edges = []; let tips = 0;
  const hermite = (p, hp, c, hc) => {
    const L = Math.hypot(c.x - p.x, c.y - p.y), m = L * K.flowTangent, N = Math.max(6, Math.ceil((L * (K._scale ?? 3)) / Math.max(0.002, K.flowStep) * 1.3)), out = [];
    for (let i = 0; i <= N; i++) { const t = i / N, t2 = t * t, t3 = t2 * t, h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
      out.push([h00 * p.x + h10 * m * hp[0] + h01 * c.x + h11 * m * hc[0], h00 * p.y + h10 * m * hp[1] + h01 * c.y + h11 * m * hc[1]]); }
    return out;
  };
  const link = (pi, ci) => {
    const p = nodes[pi], c = nodes[ci], d = [c.x - p.x, c.y - p.y], dl = Math.hypot(d[0], d[1]) || 1;
    const hc = c.kind === 'tip' ? [0, 1] : (() => { const h = [lerp(d[0] / dl, 0, up), lerp(d[1] / dl, 1, up)], hl = Math.hypot(h[0], h[1]) || 1; return [h[0] / hl, h[1] / hl]; })();
    c.hx = hc[0]; c.hy = hc[1]; const th = p.kind === 'root' ? 0 : Math.sign(p.x - c.x) * K.flowOpen, hp = [p.hx * Math.cos(th) - p.hy * Math.sin(th), p.hx * Math.sin(th) + p.hy * Math.cos(th)]; edges.push({ a: pi, b: ci, pts: hermite(p, hp, c, hc) });
  };
  // the structure first (uneven splits make some branches one level deeper), so the fork heights can be spread over the real depth and never pass the top line
  const grow = (i0, i1, l) => (i1 - i0 === 1 ? { i0, l, tip: true } : (() => { const m = clamp(Math.round(i0 + (i1 - i0) * (0.5 + (R() - 0.5) * K.flowSplit)), i0 + 1, i1 - 1); return { i0, i1, l, a: grow(i0, m, l + 1), b: grow(m, i1, l + 1) }; })());
  const T = grow(0, n, 0), deepest = (t) => (t.tip ? t.l - 1 : Math.max(deepest(t.a), deepest(t.b)));
  const Lm = Math.max(1, deepest(T)), yAtL = (l) => yT + (1 - yT) * (1 - g ** l) / (1 - g ** (Lm + 1));
  const put = (t, parent) => {
    if (t.tip) { nodes.push({ x: xs[t.i0], y: 1, hx: 0, hy: 1, kind: 'tip' }); tips++; link(parent, nodes.length - 1); return; }
    let cx = 0; for (let k = t.i0; k < t.i1; k++) cx += xs[k]; cx /= t.i1 - t.i0;
    nodes.push({ x: cx + (R() - 0.5) * K.flowJitter * asp / n * 0.5, y: yAtL(t.l), hx: 0, hy: 1, kind: 'fork' }); const me = nodes.length - 1; link(parent, me);
    put(t.a, me); put(t.b, me);
  };
  void yAt; put(T, 0);
  return { nodes, edges, tips, depth, height: 1, top: 1 };
}

/** the profile as a table of arc length: { s[], u[], v[], total, at(s) -> { u, v, tu, tv } } in metres (box height = size); beyond the ends it runs on along the end tangents */
export function profileTable(prof, size) {
  const poly = sampleCurve(prof?.length >= 2 ? prof : BEND_PROFILES.Hook, 24), P = poly.map(([u, v]) => [u * size, v * size]), s = [0];
  for (let i = 1; i < P.length; i++) s.push(s[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const total = s[s.length - 1] || 1e-6;
  const dirAt = (i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(d[0], d[1]) || 1; return [d[0] / l, d[1] / l]; };
  return { total, P, at(q) {
    if (q <= 0) { const d = dirAt(0); return { u: P[0][0] + d[0] * q, v: P[0][1] + d[1] * q, tu: d[0], tv: d[1] }; }
    if (q >= total) { const d = dirAt(P.length - 1), e = P[P.length - 1]; return { u: e[0] + d[0] * (q - total), v: e[1] + d[1] * (q - total), tu: d[0], tv: d[1] }; }
    let lo = 0, hi = s.length - 1; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (s[mid] <= q) lo = mid; else hi = mid; }
    const f = (q - s[lo]) / Math.max(1e-9, s[hi] - s[lo]), d0 = dirAt(lo), d1 = dirAt(hi), d = unit([lerp(d0[0], d1[0], f), lerp(d0[1], d1[1], f), 0]);
    return { u: lerp(P[lo][0], P[hi][0], f), v: lerp(P[lo][1], P[hi][1], f), tu: d[0], tv: d[1] };
  } };
}
const rampOf = (pts, x) => { const p = sampleCurve(pts?.length >= 2 ? pts : [[0, 1], [1, 1]], 12); x = clamp(x, p[0][0], p[p.length - 1][0]); for (let i = 1; i < p.length; i++) if (p[i][0] >= x) { const f = (x - p[i - 1][0]) / Math.max(1e-9, p[i][0] - p[i - 1][0]); return lerp(p[i - 1][1], p[i][1], f); } return p[p.length - 1][1]; };

/**
 * THE BUNDLE: count flat systems bent along the profile and copied on a ring -> { chains, nodes, K, stats }.
 * A chain is one line between two junctions: { copy, level, P[], R[] (tube radius), L[] (lateral), N[] (surface normal), Y[] (flat height 0..1), Hrim (the copy's rim height share), a, b (node ids) }
 */
export function flowBundle(o = {}) {
  const K = { ...FLOW_DEFAULTS, ...o }, N = Math.max(1, Math.round(K.count ?? 24)), size = K.bendSize, tab = profileTable(K.bendProfile, size), Rg = rngOf((K.seed ?? 1) * 7 + 3), ring = N === 1 ? 0 : K.ring ?? 0.09;
  const copies = [], depth = clamp(Math.round(K.flowDepth), 1, 8), nTips = 2 ** (depth - 1), pipe = Math.max(1.2, K.pipe ?? 2), step = clamp(K.flowStep, 0.004, 0.05);
  // the ring: the trunk lines (radius rT) must clear each other at the narrowest place of the profile, 2.4 radii apart
  const rT = K.rTip * Math.pow(nTips, 1 / pipe) * Math.max(0.2, rampOf(K.widthProfile, 0)), umin = Math.min(...tab.P.map((p) => p[0]), 0);
  const needR = N > 1 && K.flowFit !== 0 ? (N * 2.5 * rT) / (2 * Math.PI) : 0, R0 = N === 1 ? 0 : Math.max(ring, needR - umin);
  const wedge = Math.PI / N * K.flowCover, asp = K.flowAspect;
  const need = N > 2 && K.flowFit !== 0 ? needProfile(flowFlat({ ...K, _scale: tab.total }, (K.seed ?? 1) * 1000 + 5), K, N, pipe) : null;
  const capOn = (K.skin === '1' || K.skin === 1) && N > 2, Rc = rngOf((K.seed ?? 1) * 13 + 1), phc = Rc() * Math.PI * 2, phd = Rc() * Math.PI * 2, wv = Math.max(1, Math.round(K.rimWaves));
  const capH = (az) => 1 + (K.rimWave * (Math.sin(az * wv + phc) + 0.4 * Math.sin(az * (2 * wv + 1) + phd))) / 1.4;   // the rim's gentle wave, one function of the azimuth (the membrane and every line read it)
  const surf = (az, fy, hs) => { const c = tab.at(fy * hs * tab.total), rho = N === 1 ? R0 + c.u : Math.max(0.004, need ? smax(R0 + c.u, need(fy), 0.02) : R0 + c.u); return { c, rho }; };
  const nodes = [], chains = [];
  for (let ci = 0; ci < N; ci++) {
    const az0 = (ci / N) * Math.PI * 2 + (Rg() - 0.5) * (Math.PI * 2 / N) * 0.2, sc = 1 + (Rg() - 0.5) * 2 * (K.scaleJitter ?? 0.06), ph = Rg() * Math.PI * 2;
    const rim = 1 + K.rimWave * Math.sin(az0 * Math.round(K.rimWaves) + ph) + (Rg() - 0.5) * 0.02, F = flowFlat({ ...K, _scale: tab.total }, (K.seed ?? 1) * 1000 + ci * 17 + 5), Hs = capOn ? 1 : rim * sc;
    const place = (fx, fy, z = 0) => {   // a flat point -> { p, lat, nor }
      const azp = az0 + (N > 2 ? (fx / (asp / 2)) * wedge : 0), az = capOn ? azp + K.flowTwist * fy : azp + K.flowTwist * (fy * Hs), { c, rho } = surf(az, fy, capOn ? capH(az) : Hs);
      const nu = c.tv, nv = -c.tu, ca = Math.cos(az), sa = Math.sin(az), lat = [-sa, 0, ca], nor = [nu * ca, nv, nu * sa];
      const rr = rho + nu * z, hh = c.v + nv * z; let px = rr * ca, pz = rr * sa;
      if (N <= 2) { const lx = fx * tab.total; px += -sa * lx; pz += ca * lx; }
      return { p: [px, hh, pz], lat, nor };
    };
    // the tips below every node (the pipe model), the depth of each
    const nn = F.nodes.length, kids = Array.from({ length: nn }, () => []); for (const e of F.edges) kids[e.a].push(e);
    const tipsBelow = new Array(nn).fill(0), lvl = new Array(nn).fill(0);
    const walk = (i, l) => { lvl[i] = l; if (!kids[i].length) { tipsBelow[i] = 1; return 1; } let t = 0; for (const e of kids[i]) t += walk(e.b, l + 1); tipsBelow[i] = t; return t; };
    walk(0, 0);
    const base = nodes.length; for (let i = 0; i < nn; i++) nodes.push({ id: base + i, kind: F.nodes[i].kind, in: [], out: [], copy: ci });
    for (const e of F.edges) {
      const c = { id: chains.length, copy: ci, level: lvl[e.b], a: base + e.a, b: base + e.b, P: [], R: [], L: [], N: [], Y: [], tipsBelow: tipsBelow[e.b], Hs };
      const n0 = e.pts.length; let acc = 0, prev = null; const keep = [];
      for (let i = 0; i < n0; i++) { const q = place(e.pts[i][0], e.pts[i][1]); if (prev) acc += len(sub(q.p, prev)); prev = q.p; keep.push({ q, f: e.pts[i], acc }); }
      const total = acc, cnt = Math.max(2, Math.round(total / step)), pick = [0]; let k = 0;
      for (let s = 1; s < cnt; s++) { const want = (total * s) / cnt; while (k < keep.length - 2 && keep[k + 1].acc < want) k++; pick.push(k + (keep[k + 1].acc - want < want - keep[k].acc ? 1 : 0)); }
      pick.push(keep.length - 1);
      let last = -1; for (const idx of pick) { if (idx <= last) continue; last = idx; const { q, f } = keep[idx]; c.P.push(q.p); c.L.push(q.lat); c.N.push(q.nor); c.Y.push(f[1]); c.R.push(0); }
      chains.push(c); nodes[c.a].out.push(c.id); nodes[c.b].in.push(c.id);
    }
  }
  const B = { chains, nodes, K, R0, ringR: R0, tab, capOn, capH, surf, N, stats: {} };
  setRadii(B);
  return B;
}

const smax = (a, b, k) => 0.5 * (a + b + Math.sqrt((a - b) * (a - b) + k * k));
/** the circle the lines of one flat system need at each flat height (N copies, every line 2.3 radii wide): the stem widens where the lines multiply, so they always have room */
function needProfile(F, K, N, pipe) {
  const nn = F.nodes.length, kids = Array.from({ length: nn }, () => []); for (const e of F.edges) kids[e.a].push(e);
  const tb = new Array(nn).fill(0), walk = (i) => { if (!kids[i].length) return (tb[i] = 1); let t = 0; for (const e of kids[i]) t += walk(e.b); return (tb[i] = t); }; walk(0);
  const E = F.edges.map((e) => ({ y0: e.pts[0][1], y1: e.pts[e.pts.length - 1][1], r: K.rTip * Math.pow(tb[e.b], 1 / pipe) })), M = 48, tab = [];
  for (let i = 0; i <= M; i++) { const y = i / M; let w = 0; for (const e of E) if (e.y0 <= y && y <= e.y1) w += (K.flowRoom ?? 4.4) * e.r * Math.max(0.2, rampOf(K.widthProfile, y)); tab.push((N * w * 1.1) / (2 * Math.PI)); }
  return (y) => { const f = clamp(y, 0, 1) * M, i = Math.min(M - 1, Math.floor(f)); return lerp(tab[i], tab[i + 1], f - i); };
}

/** the pipe model: a chain's radius = rTip x (tips below it)^(1/pipe) x the drawn widthProfile at its flat height; a tip's tube shrinks to the rTip it started from */
export function setRadii(B) {
  const K = B.K, pipe = Math.max(1.2, K.pipe ?? 2), live = B.chains.filter((c) => !c.dead);
  const below = new Map(); const tipsOf = (n) => { if (below.has(n)) return below.get(n); const outs = B.nodes[n].out.map((i) => B.chains[i]).filter((c) => !c.dead); let t = 0; if (!outs.length) t = 1; else for (const c of outs) t += tipsOf(c.b); below.set(n, t); return t; };
  for (const c of live) { const t = Math.max(1, tipsOf(c.b)) + (c.extraTips ?? 0), base = K.rTip * Math.pow(t, 1 / pipe); for (let i = 0; i < c.P.length; i++) c.R[i] = base * Math.max(0.15, rampOf(K.widthProfile, c.Y[i])); c.tipsBelow = t; }
}

/** the shortest distance between two segments, and the parameters on each */
function segSeg(p1, q1, p2, q2) {
  const d1 = sub(q1, p1), d2 = sub(q2, p2), r = sub(p1, p2), a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r); let s, t;
  if (a < 1e-18 && e < 1e-18) return { d: len(r), s: 0, t: 0 };
  if (a < 1e-18) { s = 0; t = clamp(f / e, 0, 1); } else { const c = dot(d1, r); if (e < 1e-18) { t = 0; s = clamp(-c / a, 0, 1); } else { const b = dot(d1, d2), den = a * e - b * b; s = den > 1e-18 ? clamp((b * f - c * e) / den, 0, 1) : 0; t = (b * s + f) / e; if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); } } }
  const c1 = add(p1, mul(d1, s)), c2 = add(p2, mul(d2, t)); return { d: len(sub(c1, c2)), s, t };
}

/**
 * RESOLVE: no two lines pass through each other. mode 'remove' cuts the later line (the deeper one, the later copy) at the last sample that still clears the earlier tube, with a clean end, and drops
 * its branches beyond; 'connect' welds the later line into the earlier one: it bends to meet it along the earlier line's own heading and ends in a confluence node (the earlier line takes the
 * extra thickness there, easing back), its branches beyond dropped. The tubes' radii are compared in 3D (segment against segment), the zone round a shared junction left alone.
 * -> stats { pairs, cut, welded, dropped }
 */
export function resolveFlow(B, mode = B.K.resolve) {
  const stats = B.stats = { pairs: 0, cut: 0, welded: 0, dropped: 0, mode };
  if (mode === 'none' || !mode) return stats;
  const gap = B.K.resolveGap ?? 0.0004, order = B.chains.map((c) => c.id).sort((x, y) => B.chains[x].level - B.chains[y].level || B.chains[x].copy - B.chains[y].copy || x - y);
  let rmax = 0, smax = 0; for (const c of B.chains) { for (const r of c.R) rmax = Math.max(rmax, r); for (let i = 1; i < c.P.length; i++) smax = Math.max(smax, len(sub(c.P[i], c.P[i - 1]))); }
  const cs = Math.max(smax * 1.5, rmax * 6, 0.02), grid = new Map(), key = (i, j, k) => i * 73856093 ^ j * 19349663 ^ k * 83492791;
  const cell = (p) => [Math.floor(p[0] / cs), Math.floor(p[1] / cs), Math.floor(p[2] / cs)];
  const add2 = (c, k) => { const m = mul(add(c.P[k], c.P[k + 1]), 0.5), [i, j, l] = cell(m), h = key(i, j, l); let a = grid.get(h); if (!a) grid.set(h, a = []); a.push(c.id * 4096 + k); };
  const sibZone = new Map(), zoneOf = (c, k) => { const t = c.R[Math.min(k, c.R.length - 1)]; return t; };
  const arcFrom = (c, k, end) => { let s = 0; if (end === 'a') for (let i = 0; i < k; i++) s += len(sub(c.P[i + 1], c.P[i])); else for (let i = c.P.length - 1; i > k; i--) s += len(sub(c.P[i], c.P[i - 1])); return s; };
  const related = (cp, kp, cq, kq) => {   // chains meeting at a junction: leave the zone round it alone
    for (const [ep, nq] of [['a', cp.a], ['b', cp.b]]) for (const [eq, nr] of [['a', cq.a], ['b', cq.b]]) if (nq === nr) {
      let z = Math.max(14 * (cp.R[kp] + cq.R[kq]) + 0.01, 2.5 * smax);
      if (ep === eq) {   // siblings: while they are less than 2.4 tube widths apart, round their shared junction (the pants' own morph keeps them apart)
        const key = cp.id < cq.id ? cp.id + '_' + cq.id + ep : cq.id + '_' + cp.id + ep; let zs = sibZone.get(key);
        if (zs === undefined) { zs = 0; const nmax = Math.min(cp.P.length, cq.P.length); for (let t = 1; t < nmax; t++) { const i = ep === 'a' ? t : cp.P.length - 1 - t, j = ep === 'a' ? t : cq.P.length - 1 - t; zs = Math.max(zs, arcFrom(cp, i, ep)); if (len(sub(cp.P[i], cq.P[j])) >= 2.4 * (cp.R[i] + cq.R[j])) break; }
          for (let t = 1; t < nmax - 1; t++) { const i = ep === 'a' ? t : cp.P.length - 1 - t, j = ep === 'a' ? t : cq.P.length - 1 - t, i2 = ep === 'a' ? i + 1 : i - 1, j2 = ep === 'a' ? j + 1 : j - 1;   // and while their tubes still touch anywhere along the way out
            if (segSeg(cp.P[i], cp.P[i2], cq.P[j], cq.P[j2]).d < 1.3 * (cp.R[i] + cq.R[j])) zs = Math.max(zs, arcFrom(cp, i2, ep)); }
          sibZone.set(key, zs); }
        z = Math.max(z, zs + 3 * smax);
      }
      if (arcFrom(cp, kp, ep) < z && arcFrom(cq, kq, eq) < z) return true;
    }
    return false;
  };
  const clearOf = (pts, r, skip) => {   // does a new run of points keep its tube clear of every line already placed (but those in skip)?
    for (let i = 0; i < pts.length - 1; i++) { const m = mul(add(pts[i], pts[i + 1]), 0.5), [ci, cj, ck] = cell(m);
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) for (let dk = -1; dk <= 1; dk++) { const arr = grid.get(key(ci + di, cj + dj, ck + dk)); if (!arr) continue;
        for (const code of arr) { const pid = (code / 4096) | 0, pk = code % 4096, Pc = B.chains[pid]; if (skip.has(pid) || Pc.dead || pk >= Pc.P.length - 1) continue; if (segSeg(pts[i], pts[i + 1], Pc.P[pk], Pc.P[pk + 1]).d < (r + Pc.R[pk]) * 1.1 + gap) return false; } } }
    return true;
  };
  const dropBelow = (id) => { const c = B.chains[id]; if (c.dead) return; c.dead = true; stats.dropped++; for (const o of B.nodes[c.b].out) dropBelow(o); };
  for (const id of order) {
    const Q = B.chains[id]; if (Q.dead) continue;
    let hit = -1, other = null, kHit = -1;
    for (let k = 0; k < Q.P.length - 1 && hit < 0; k++) {
      const m = mul(add(Q.P[k], Q.P[k + 1]), 0.5), [ci, cj, ck] = cell(m);
      for (let di = -1; di <= 1 && hit < 0; di++) for (let dj = -1; dj <= 1 && hit < 0; dj++) for (let dk = -1; dk <= 1 && hit < 0; dk++) {
        const arr = grid.get(key(ci + di, cj + dj, ck + dk)); if (!arr) continue;
        for (const code of arr) {
          const pid = (code / 4096) | 0, pk = code % 4096, Pc = B.chains[pid]; if (pid === id || Pc.dead || pk >= Pc.P.length - 1) continue;
          const ra = zoneOf(Q, k) * 1.1 + zoneOf(Pc, pk) * 1.1 + gap;
          if (len(sub(m, mul(add(Pc.P[pk], Pc.P[pk + 1]), 0.5))) > ra + smax * 1.2) continue;
          const sg = segSeg(Q.P[k], Q.P[k + 1], Pc.P[pk], Pc.P[pk + 1]); if (sg.d >= ra) continue;
          if (related(Q, k, Pc, pk)) continue;
          hit = k; other = { c: Pc, k: pk, t: sg.t, s: sg.s }; break;
        }
      }
    }
    if (hit >= 0) {
      stats.pairs++; let oldEnd = Q.b, joiner = Q;
      let U = mode === 'connect' ? connectInto(B, Q, hit, other, gap, clearOf) : null;
      if (!U && mode === 'connect') { const Pc = other.c, endP = Pc.b; U = connectInto(B, Pc, other.k, { c: Q, k: hit, t: other.s }, gap, clearOf); if (U) { joiner = Pc; oldEnd = endP; } }   // else the earlier line joins the later one, whichever has the room
      if (U) { stats.welded++; for (let k = 0; k < U.P.length - 1; k++) add2(U, k); for (const c of [joiner === Q ? other.c : Q, joiner]) for (let k = 0; k < c.P.length - 1; k++) add2(c, k); }
      else { cutChain(B, Q, hit, gap); stats.cut++; }
      for (const o of B.nodes[oldEnd].out) dropBelow(o);   // a cut or welded line's branches beyond go
    }
    for (let k = 0; k < Q.P.length - 1; k++) add2(Q, k);
    if (Q.dead) continue;
  }
  // chains that lost every point of their own, and the pass-through nodes they left
  for (const c of B.chains) if (!c.dead && c.P.length < 2) c.dead = true;
  setRadii(B);
  return stats;
}
/** where Q's tube first clears: back along Q from the contact until the line is a tube's width plus a margin away, then the line ends in a tip (its node a tip) */
function cutChain(B, Q, hit, gap) {
  const back = Math.max(2, Math.ceil((Q.R[hit] * 3) / Math.max(1e-4, len(sub(Q.P[Math.min(hit + 1, Q.P.length - 1)], Q.P[hit])))) + 1), keep = hit - back;
  if (keep < 2) { Q.dead = true; B.stats.dropped++; return; }
  trimChain(B, Q, keep + 1);
}
function trimChain(B, Q, n) {
  for (const k of ['P', 'R', 'L', 'N', 'Y']) Q[k].length = n;
  const old = B.nodes[Q.b]; old.in = old.in.filter((i) => i !== Q.id); const nn = { id: B.nodes.length, kind: 'tip', in: [Q.id], out: [], copy: Q.copy, cut: true }; B.nodes.push(nn); Q.b = nn.id;
}
/** the later line Q joins the earlier line P at the confluence: P splits at its closest point M into P below and P above, Q arrives at M by a Hermite bridge along P's heading */
function connectInto(B, Q, hit, other, gap, clear) {
  const P = other.c, pk = other.k, back = Math.max(2, Math.ceil((Q.R[hit] * 8) / Math.max(1e-4, len(sub(Q.P[Math.min(hit + 1, Q.P.length - 1)], Q.P[hit]))))), k0 = Math.max(0, hit - back);
  const WHY = () => false;
  if (k0 < 5 || pk < 9 || pk > P.P.length - 2 || Q.a === P.a || Q.a === P.b || Q.b === P.a) return WHY("lim");
  const M = add(P.P[pk], mul(sub(P.P[pk + 1], P.P[pk]), clamp(other.t, 0, 1))), tP = unit(sub(P.P[pk + 1], P.P[pk])), p0 = Q.P[k0], t0 = k0 > 0 ? unit(sub(Q.P[k0], Q.P[k0 - 1])) : unit(sub(Q.P[1], Q.P[0])), L = len(sub(M, p0));
  if (L < 1e-6) return false;
  // the bridge: from Q's point k0 along its own heading, arriving at M along P's heading
  const ta = unit(add(tP, mul(unit(sub(M, p0)), 0.9))), nb = Math.max(4, Math.ceil(L / Math.max(0.004, B.K.flowStep))), bridge = [], mk = L * 1.1;
  for (let i = 1; i <= nb; i++) { const t = i / nb, t2 = t * t, t3 = t2 * t, h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
    bridge.push([0, 1, 2].map((a) => h00 * p0[a] + h10 * mk * t0[a] + h01 * M[a] + h11 * mk * ta[a])); }
  // the bridge must not run into other lines on the way: it is checked by the caller's next pairs (the later line is already in the grid); here only its own clearance from P before M
  for (let i = 0; i < bridge.length - 6; i++) for (let j = Math.max(0, pk - 40); j < Math.min(P.P.length - 1, pk + 1); j++) { const sg = segSeg(bridge[i], bridge[i + 1], P.P[j], P.P[j + 1]); if (sg.d < (Q.R[k0] + P.R[j]) * 1.1 + gap && (len(sub(bridge[i], M)) > 14 * (Q.R[k0] + P.R[pk]) + 0.01)) return WHY("bridge"); }
  const f = (arr, i) => arr[Math.min(arr.length - 1, i)];
  // the fused line above the confluence needs room for its junction to open (8 points): a short tail of P is carried on along its own heading
  const tailP = [M, ...P.P.slice(pk + 1)], tailL = [P.L[pk], ...P.L.slice(pk + 1)], tailN = [P.N[pk], ...P.N.slice(pk + 1)], tailY = [P.Y[pk], ...P.Y.slice(pk + 1)];
  if (tailP.length < 14 && B.nodes[P.b].out.length) return WHY('forkTail');   // a fused line that ends in a fork of its own needs room for both junctions
  if (tailP.length < 8) { const dir = unit(sub(P.P[P.P.length - 1], P.P[Math.max(0, P.P.length - 3)])), st = Math.max(0.01, len(sub(P.P[pk + 1], P.P[pk]))), ext = []; while (tailP.length < 8) { const q = add(tailP[tailP.length - 1], mul(dir, st)); ext.push(q); tailP.push(q); tailL.push(tailL[tailL.length - 1]); tailN.push(tailN[tailN.length - 1]); tailY.push(tailY[tailY.length - 1]); }
    if (clear && !clear([tailP[tailP.length - ext.length - 1], ...ext], P.R[pk] * 1.5, new Set([P.id, Q.id]))) return WHY('ext'); }
  if (clear && !clear(bridge, Q.R[k0] || P.R[pk], new Set([P.id, Q.id]))) return WHY('bridgeOthers');
  // split P at pk+1: lower keeps points 0..pk and M, upper starts at M
  const mid = { id: B.nodes.length, kind: 'merge', in: [], out: [], copy: P.copy }; B.nodes.push(mid);
  const U = { id: B.chains.length, copy: P.copy, level: P.level, a: mid.id, b: P.b, P: tailP, R: [], L: tailL, N: tailN, Y: tailY, tipsBelow: P.tipsBelow, Hs: P.Hs, extraTips: P.extraTips ?? 0 };
  U.R = U.P.map((_, i) => 0); B.chains.push(U);
  const oldB = B.nodes[P.b]; oldB.in = oldB.in.map((i) => (i === P.id ? U.id : i));
  for (const k of ['P', 'L', 'N', 'Y']) P[k].length = pk + 1; P.P.push(M); P.L.push(P.L[pk]); P.N.push(P.N[pk]); P.Y.push(P.Y[pk]); P.R.length = P.P.length; P.b = mid.id; mid.in.push(P.id);
  // Q ends at M
  Q.P.length = k0 + 1; Q.R.length = k0 + 1; Q.L.length = k0 + 1; Q.N.length = k0 + 1; Q.Y.length = k0 + 1;
  for (const b of bridge) { Q.P.push(b); Q.L.push(f(Q.L, Q.L.length - 1)); Q.N.push(f(Q.N, Q.N.length - 1)); Q.Y.push(f(Q.Y, Q.Y.length - 1)); Q.R.push(0); }
  const oldQ = B.nodes[Q.b]; oldQ.in = oldQ.in.filter((i) => i !== Q.id); Q.b = mid.id; mid.in.push(Q.id); mid.out.push(U.id);
  // the confluence's flow: the earlier line below it carries on, so the line above takes both: its tube swells to the sum of the two areas at M and eases back
  U.merge = { rQ: Q.R[k0] || 0, sampled: true }; Q.joined = true; P.joined = true;
  // the radii of the new chains are set from the tips below by setRadii; U counts the tips of Q's cut branches as one more
  U.extraTips = (U.extraTips ?? 0) + 1;
  return U;
}

// ------------------------------------------------------------------------------------------------ the mesh

/** the ring's angles: n = 2m vertices (m odd, 3 or more), the seams (vertex 0 and m) at the surface normal, a gap of 2 delta at each lateral side (the membrane's edge) */
export function ringLayout(m, delta) {
  const n = 2 * m, h = (m - 1) / 2, ang = new Array(n), d = clamp(delta, 0.05, Math.PI / 2 - 0.08); ang[0] = Math.PI / 2; ang[m] = 1.5 * Math.PI;
  for (let j = 1; j <= h; j++) ang[j] = Math.PI / 2 + (Math.PI / 2 - d) * (j / h);
  for (let j = h + 1; j <= m - 1; j++) ang[j] = 1.5 * Math.PI - (Math.PI / 2 - d) * ((m - j) / h);
  for (let j = m + 1; j <= m + h; j++) ang[j] = 1.5 * Math.PI + (Math.PI / 2 - d) * ((j - m) / h);
  for (let j = m + h + 1; j < n; j++) ang[j] = 2 * Math.PI + d + (Math.PI / 2 - d) * ((j - (m + h + 1)) / h);
  return ang.map((a) => [Math.cos(a), Math.sin(a)]);
}

/**
 * THE SWEEP. Every chain is a tube of 2m sides; at a fork (or a confluence) the three arms share vertices: the stem's end ring is split along its seam, each of the two arms starting as a
 * half-disk that morphs into its own circle once its axis stands a radius clear of the seam plane, the seam's chord vertices shared. Returns { pos, nrm, idx, u, v, shade, veinMask, skinThick, rimDist, copy, tris }.
 */
export function flowMeshes(B, o = {}) {
  const K = B.K, lod = o.lod ?? 0, m = Math.round(o.sides ?? [K.flowSides, 3, 3][lod] ?? 3), every = (B.capOn ? [1, 4, 8] : [1, 2, 4])[lod] ?? 4, mm = m % 2 ? m : m + 1, n = 2 * mm, skinOn = K.skin === '1' || K.skin === 1;
  const live = B.chains.filter((c) => !c.dead && c.P.length >= 2), byId = new Map(); const nodeIn = new Map(), nodeOut = new Map();
  // working copies: samples thinned for the level, pass-through nodes joined
  const W = new Map(); for (const c of live) { const keep = []; for (let i = 0; i < c.P.length; i += every) keep.push(i); if (keep[keep.length - 1] !== c.P.length - 1) { if (c.P.length - 1 - keep[keep.length - 1] < every / 2 && keep.length > 2) keep[keep.length - 1] = c.P.length - 1; else keep.push(c.P.length - 1); }
    W.set(c.id, { id: c.id, copy: c.copy, level: c.level, a: c.a, b: c.b, P: keep.map((i) => c.P[i]), R: keep.map((i) => c.R[i]), L: keep.map((i) => c.L[i]), N: keep.map((i) => c.N[i]), Y: keep.map((i) => c.Y[i]), Hs: c.Hs }); byId.set(c.id, W.get(c.id)); }
  const refresh = () => { nodeIn.clear(); nodeOut.clear(); for (const c of W.values()) { (nodeIn.get(c.b) ?? nodeIn.set(c.b, []).get(c.b)).push(c); (nodeOut.get(c.a) ?? nodeOut.set(c.a, []).get(c.a)).push(c); } };
  refresh();
  for (let again = true; again;) { again = false; for (const [nd, ins] of nodeIn) { const outs = nodeOut.get(nd) ?? []; if (ins.length === 1 && outs.length === 1 && ins[0] !== outs[0]) {
    const c1 = ins[0], c2 = outs[0]; c1.P = c1.P.concat(c2.P.slice(1)); c1.R = c1.R.concat(c2.R.slice(1)); c1.L = c1.L.concat(c2.L.slice(1)); c1.N = c1.N.concat(c2.N.slice(1)); c1.Y = c1.Y.concat(c2.Y.slice(1)); c1.b = c2.b; W.delete(c2.id); refresh(); again = true; break; } } }
  const pos = [], U = [], V = [], VM = [], TH = [], RD = [], CP = [], idx = [];
  let curC = -1; const CHN = []; const addV = (p, u, v, vm, th, rd, cp) => { CHN.push(curC); pos.push(p[0], p[1], p[2]); U.push(u); V.push(v); VM.push(vm); TH.push(th); RD.push(rd); CP.push(cp); return pos.length / 3 - 1; };
  const frameAt = (c, k) => {   // surface-aligned ring axes: the lateral and the normal squeezed perpendicular to the line
    const a = c.P[Math.max(0, k - 1)], b = c.P[Math.min(c.P.length - 1, k + 1)], t = unit(sub(b, a)); let e1 = sub(c.L[k], mul(t, dot(c.L[k], t))); if (len(e1) < 1e-6) e1 = cross(t, c.N[k]); e1 = unit(e1);
    let e2 = sub(sub(c.N[k], mul(t, dot(c.N[k], t))), mul(e1, dot(c.N[k], e1))); if (len(e2) < 1e-6) e2 = cross(t, e1); e2 = unit(e2); return { t, e1, e2 };
  };
  const delta = (r) => (skinOn ? clamp(Math.asin(clamp(K.skinThick / (2 * Math.max(r, 1e-5)), 0, 0.95)), Math.PI / (4 * mm), 0.9) : Math.PI / (2 * mm));
  const attrs = (c, k) => { const y = c.Y[k], rim = (1 - y) * (c.Hs ?? 1) * (B.tab?.total ?? 1); return [0.1 + 0.9 * Math.pow(clamp(y, 0, 1), 0.9), clamp(y, 0, 1), rim]; };
  const rings = new Map(); for (const c of W.values()) rings.set(c.id, new Array(c.P.length).fill(null));
  const bind = new Map();   // chain id + end -> { ring: Int32Array, D: Dvec[n], c: node point, e1, side, r }
  // the junctions
  const nodesSeen = new Set([...nodeIn.keys(), ...nodeOut.keys()]); let forks = 0, unsplit = 0;
  for (const nd of nodesSeen) {
    const ins = nodeIn.get(nd) ?? [], outs = nodeOut.get(nd) ?? [];
    let S, arms, sEnd; if (ins.length === 1 && outs.length === 2) { S = ins[0]; arms = outs; sEnd = 'b'; } else if (ins.length === 2 && outs.length === 1) { S = outs[0]; arms = ins; sEnd = 'a'; } else continue;
    forks++; curC = -100 - nd;
    const ks = sEnd === 'a' ? 0 : S.P.length - 1, fr = frameAt(S, ks), cN = S.P[ks], rS = S.R[ks], lay = ringLayout(mm, delta(rS)), [u0, v0, rd0] = attrs(S, ks);
    const ringS = new Int32Array(n); for (let j = 0; j < n; j++) ringS[j] = addV(add(cN, add(mul(fr.e1, rS * lay[j][0]), mul(fr.e2, rS * lay[j][1]))), u0, v0, 1, rS, rd0, S.copy);
    const chord = []; for (let i = 1; i < mm; i++) chord.push(addV(add(cN, mul(fr.e2, rS * (1 - (2 * i) / mm))), u0, v0, 1, rS, rd0, S.copy));
    bind.set(S.id + sEnd, { ring: ringS });
    const side = (a) => { const e = sEnd === 'a' ? 'b' : 'a', kk = e === 'a' ? Math.min(a.P.length - 1, 6) : Math.max(0, a.P.length - 7); return dot(sub(a.P[kk], cN), fr.e1); };
    const sorted = [...arms].sort((x, y) => side(y) - side(x)), A = sorted[0], Bm = sorted[1], vx = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
    const ringA = [ringS[0], ...chord, ringS[mm], ...Array.from(ringS).slice(mm + 1)], ringB = [ringS[0], ...Array.from(ringS).slice(1, mm), ringS[mm], ...[...chord].reverse()];
    for (const [arm, rg, sg] of [[A, ringA, 1], [Bm, ringB, -1]]) { const e = sEnd === 'a' ? 'b' : 'a'; bind.set(arm.id + e, { ring: Int32Array.from(rg), D: rg.map((i) => sub(vx(i), cN)), c: cN, e1: fr.e1, side: sg, r0: rS }); }
  }
  // weights of an arm's morph, from the junction outward: a circle once the axis stands a radius clear of the seam plane
  const dirOut = (c, k, end) => (end === 'a' ? unit(sub(c.P[Math.min(c.P.length - 1, k + 1)], c.P[Math.max(0, k === c.P.length - 1 ? k - 1 : k)])) : unit(sub(c.P[Math.max(0, k - 1)], c.P[k === 0 ? 1 : k])));
  const rotTo = (a, b, v) => {   // the minimal turn taking direction a to direction b, applied to v
    const cs = dot(a, b); if (cs > 0.99999) return v; const ax = cross(a, b), sn = len(ax); if (sn < 1e-9) return v; const k = mul(ax, 1 / sn);
    return add(add(mul(v, cs), mul(cross(k, v), sn)), mul(k, dot(k, v) * (1 - cs)));
  };
  const wOf = (c, end, bd) => {
    const L = c.P.length, w = new Array(L).fill(1), tr = new Array(L).fill(null); let cur = 0; const k0 = end === 'a' ? 0 : L - 1, t0 = dirOut(c, k0, end);
    for (let t = 0; t < L; t++) { const k = end === 'a' ? t : L - 1 - t, tk = dirOut(c, k, end), d = dot(sub(c.P[k], bd.c), bd.e1) * bd.side, r = c.R[k], x = (d - 1.08 * r) / Math.max(1e-6, 1.1 * r); cur = Math.max(cur, ss(x)); w[k] = t === 0 ? 0 : cur; tr[k] = [t0, tk]; }
    if (w[end === 'a' ? L - 1 : 0] < 0.999 && L > 3) { unsplit++; } return { w, tr };
  };
  const sgnOf = new Map();
  for (const c of W.values()) { curC = c.id;
    const L = c.P.length, ba = bind.get(c.id + 'a'), bb = bind.get(c.id + 'b'), MA = ba?.D ? wOf(c, 'a', ba) : null, MB = bb?.D ? wOf(c, 'b', bb) : null, wa = MA?.w, wb = MB?.w, R = rings.get(c.id);
    for (let k = 0; k < L; k++) {
      if (k === 0 && ba) { R[k] = ba.ring; continue; } if (k === L - 1 && bb) { R[k] = bb.ring; continue; }
      const fr = frameAt(c, k), r = c.R[k], lay = ringLayout(mm, delta(r)), [u, v, rd] = attrs(c, k), rg = new Int32Array(n);
      for (let j = 0; j < n; j++) {
        let off = add(mul(fr.e1, r * lay[j][0]), mul(fr.e2, r * lay[j][1]));
        if (wa && wa[k] < 1 && !(wb && k > (L - 1) / 2)) off = add(off, mul(sub(rotTo(MA.tr[k][0], MA.tr[k][1], ba.D[j]), off), 1 - wa[k]));
        if (wb && wb[k] < 1 && !(wa && k <= (L - 1) / 2)) off = add(off, mul(sub(rotTo(MB.tr[k][0], MB.tr[k][1], bb.D[j]), off), 1 - wb[k]));
        rg[j] = addV(add(c.P[k], off), u, v, 1, r, rd, c.copy);
      }
      R[k] = rg;
    }
    // the winding: judged on a ring in the middle, against the way out
    const km = Math.min(L - 2, Math.max(0, L >> 1)), r0 = R[km], r1 = R[km + 1], j0 = 1, a = r0[j0], b = r0[(j0 + 1) % n], cc = r1[(j0 + 1) % n];
    const pa = [pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2]], pb = [pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2]], pc = [pos[cc * 3], pos[cc * 3 + 1], pos[cc * 3 + 2]];
    const nrm = cross(sub(pb, pa), sub(pc, pa)), out = sub(pa, c.P[km]); let flip = dot(nrm, out) < 0; sgnOf.set(c.id, flip);
    for (let k = 0; k < L - 1; k++) for (let j = 0; j < n; j++) {
      const j1 = (j + 1) % n, qa = R[k][j], qb = R[k][j1], qc = R[k + 1][j1], qd = R[k + 1][j];
      if (!flip) idx.push(qa, qb, qc, qa, qc, qd); else idx.push(qa, qc, qb, qa, qd, qc);
    }
    // the ends: a tip closes in a point a little beyond the last ring, the foot's first ring closes below
    const tipEnd = !bb, rootEnd = !ba;
    if (tipEnd) { const fr = frameAt(c, L - 1), ap = addV(add(c.P[L - 1], mul(fr.t, c.R[L - 1] * 1.4)), ...attrs(c, L - 1).slice(0, 2), 1, c.R[L - 1], 0, c.copy), r = R[L - 1]; for (let j = 0; j < n; j++) { const j1 = (j + 1) % n; if (!flip) idx.push(r[j], r[j1], ap); else idx.push(r[j], ap, r[j1]); } }
    if (rootEnd) { const fr = frameAt(c, 0), ap = addV(sub(c.P[0], mul(fr.t, c.R[0] * 1.0)), ...attrs(c, 0).slice(0, 2), 1, c.R[0], 0, c.copy), r = R[0]; for (let j = 0; j < n; j++) { const j1 = (j + 1) % n; if (!flip) idx.push(r[j1], r[j], ap); else idx.push(r[j1], ap, r[j]); } }
  }
  let skin = null;
  if (skinOn) skin = capMesh(B, lod);
  const nv = pos.length / 3, P = Float32Array.from(pos), I = Uint32Array.from(idx), Nr = new Float32Array(nv * 3);
  for (let t = 0; t < I.length; t += 3) { const a = I[t], b = I[t + 1], c = I[t + 2], ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const q of [a, b, c]) { Nr[q * 3] += nx; Nr[q * 3 + 1] += ny; Nr[q * 3 + 2] += nz; } }
  for (let i = 0; i < nv; i++) { const l = Math.hypot(Nr[i * 3], Nr[i * 3 + 1], Nr[i * 3 + 2]) || 1; Nr[i * 3] /= l; Nr[i * 3 + 1] /= l; Nr[i * 3 + 2] /= l; }
  const vein = { chain: Int32Array.from(CHN), pos: P, nrm: Nr, idx: I, u: Float32Array.from(U), v: Float32Array.from(V), shade: new Float32Array(nv).fill(0.87), veinMask: Float32Array.from(VM), skinThick: Float32Array.from(TH), rimDist: Float32Array.from(RD), copy: Float32Array.from(CP), tris: I.length / 3 };
  return { tubes: vein, skin, forks, unsplit, tris: vein.tris + (skin?.tris ?? 0) };
}

/*
 * THE MEMBRANE: ONE continuous parametric surface, never stitched between lines. The same surface of revolution the lines lie on (the bend profile, the rim's wave), a closed dome over the
 * stem's top (apex pole, rings out to skinFrom of the height) and the cap out to the rim: one disc, its only open edge the rim. The flow lines are projected onto it as raised veins: every vertex takes the distance to
 * the nearest line (a spatial hash of the segments) -> veinMask 1 on a vein, 0 between, lifted by the vein's radius and thickened to it. { pos, nrm, idx, u, v, shade, veinMask, skinThick, rimDist, copy, tris }
 */
function capMesh(B, lod) {
  if (!B.capOn) return null;
  const K = B.K, A = [80, 56, 36][lod] ?? 36, M = [40, 24, 12][lod] ?? 14, Kd = [4, 3, 2][lod] ?? 2, fy0 = clamp(K.skinFrom, 0.05, 0.95), th = K.skinThick, total = B.tab.total, TAU = Math.PI * 2, bulge = K.capBulge ?? 0.1;
  const cell = 0.06, H = new Map(), hk = (x, y, z) => ((x + 600) * 1280 + (y + 600)) * 1280 + (z + 600), seg = [];
  for (const c of B.chains) if (!c.dead && c.P.length >= 2) for (let i = 0; i < c.P.length - 1; i++) { const q = { a: c.P[i], b: c.P[i + 1], ra: c.R[i], rb: c.R[i + 1] }, k = seg.push(q) - 1, seen = new Set();
    for (const e of [q.a, q.b]) { const key = hk(Math.floor(e[0] / cell), Math.floor(e[1] / cell), Math.floor(e[2] / cell)); if (!seen.has(key)) { seen.add(key); (H.get(key) ?? H.set(key, []).get(key)).push(k); } } }
  const nearest = (p) => {   // -> { dd: distance to the nearest line's surface, r: its radius }
    const cx = Math.floor(p[0] / cell), cy = Math.floor(p[1] / cell), cz = Math.floor(p[2] / cell); let bd = 1e9, br = 0.003;
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) { const l = H.get(hk(cx + x, cy + y, cz + z)); if (!l) continue;
      for (const k of l) { const q = seg[k], d = sub(q.b, q.a), ll = dot(d, d) || 1e-12, t = clamp(dot(sub(p, q.a), d) / ll, 0, 1), r = lerp(q.ra, q.rb, t), dist = len(sub(p, [q.a[0] + d[0] * t, q.a[1] + d[1] * t, q.a[2] + d[2] * t])) - r; if (dist < bd) { bd = dist; br = r; } } }
    return { dd: Math.max(0, bd), r: br };
  };
  const pos = [], VM = [], TH = [], RD = [], UU = [], CP = [], idx = [], pole = (() => { const q = B.surf(0, fy0, B.capH(0)), h0 = q.c.v + bulge * q.rho; return [0, h0, 0]; })();
  const vert = (p, nor, fy, rd, cp) => {
    const { dd, r } = nearest(p), w = r * 2.2 + 0.0015, mask = 1 - ss(dd / w), up = [-nor[0], -nor[1], -nor[2]];
    pos.push(p[0] + up[0] * mask * r * 0.35, p[1] + up[1] * mask * r * 0.35, p[2] + up[2] * mask * r * 0.35); VM.push(mask); TH.push(lerp(th, r, mask)); RD.push(rd); UU.push(fy); CP.push(cp); return pos.length / 3 - 1;
  };
  const rows = [];   // rows[0] = ring 1 of the dome ... the last = the rim; each A vertices
  const rowAt = (kind, j) => { const out = [];
    for (let a = 0; a < A; a++) { const az = (a / A) * TAU, ca = Math.cos(az), sa = Math.sin(az), hs = B.capH(az), cp = Math.floor((a / A) * B.N);
      if (kind === 'dome') { const t = j / Kd, q = B.surf(az, fy0, hs), rho0 = q.rho, h0 = q.c.v; out.push(vert([rho0 * t * ca, h0 + bulge * rho0 * (1 - t * t), rho0 * t * sa], [0, -1, 0], fy0 * t, (1 - fy0) * hs * total + (1 - t) * rho0, cp)); }
      else { const fy = fy0 + (1 - fy0) * (j / M), q = B.surf(az, fy, hs); out.push(vert([q.rho * ca, q.c.v, q.rho * sa], [q.c.tv * ca, -q.c.tu, q.c.tv * sa], fy, (1 - fy) * hs * total, cp)); } }
    return out; };
  const poleV = (() => { pos.push(...pole); VM.push(0); TH.push(th); RD.push((1 - fy0) * total + 0.5); UU.push(0); CP.push(0); return 0; })();
  for (let j = 1; j < Kd; j++) rows.push(rowAt('dome', j));
  for (let j = 0; j <= M; j++) rows.push(rowAt('cap', j));
  for (let a = 0; a < A; a++) idx.push(poleV, rows[0][(a + 1) % A], rows[0][a]);
  for (let r = 0; r + 1 < rows.length; r++) for (let a = 0; a < A; a++) { const a1 = (a + 1) % A, i0 = rows[r][a], i1 = rows[r][a1], o0 = rows[r + 1][a], o1 = rows[r + 1][a1]; idx.push(i0, i1, o0, i1, o1, o0); }
  const nv = pos.length / 3, P = Float32Array.from(pos), I = Uint32Array.from(idx), Nr = new Float32Array(nv * 3);
  for (let t = 0; t < I.length; t += 3) { const a = I[t], b = I[t + 1], c = I[t + 2], ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const q of [a, b, c]) { Nr[q * 3] += nx; Nr[q * 3 + 1] += ny; Nr[q * 3 + 2] += nz; } }
  for (let i = 0; i < nv; i++) { const l = Math.hypot(Nr[i * 3], Nr[i * 3 + 1], Nr[i * 3 + 2]) || 1; Nr[i * 3] /= l; Nr[i * 3 + 1] /= l; Nr[i * 3 + 2] /= l; }
  return { pos: P, nrm: Nr, idx: I, u: Float32Array.from(UU), v: Float32Array.from(UU), shade: new Float32Array(nv).fill(0.9), veinMask: Float32Array.from(VM), skinThick: Float32Array.from(TH), rimDist: Float32Array.from(RD), copy: Float32Array.from(CP), tris: I.length / 3 };
}

/** the far level (lod 3, 300 triangles or fewer for a 36 copy trunk): per copy one ribbon along its main route (the trunk, then the first live arm at every fork), 3 segments, facing out */
export function farMesh(B) {
  const pos = [], idx = [], U = [], V = [], VM = [], TH = [], RD = [], CP = [], byA = new Map(); let copies = 0;
  for (const c of B.chains) if (!c.dead) (byA.get(c.a) ?? byA.set(c.a, []).get(c.a)).push(c);
  const roots = B.chains.filter((c) => !c.dead && c.level === 1);
  for (const r0 of roots) {
    const route = []; let c = r0; while (c) { for (let i = route.length ? 1 : 0; i < c.P.length; i++) route.push({ p: c.P[i], l: c.L[i], n: c.N[i], r: c.R[i], y: c.Y[i], copy: c.copy }); c = (byA.get(c.b) ?? [])[0]; }
    if (route.length < 4) continue; copies++;
    const pick = [0, 1, 2, 3].map((k) => route[Math.round((k / 3) * (route.length - 1))]), base = pos.length / 3;
    for (const q of pick) for (const s of [-1, 1]) { const w = Math.max(q.r, 0.0005) * 2.4; pos.push(q.p[0] + q.l[0] * w * s, q.p[1] + q.l[1] * w * s, q.p[2] + q.l[2] * w * s); U.push(0.1 + 0.9 * q.y); V.push(q.y); VM.push(1); TH.push(q.r); RD.push((1 - q.y) * (B.tab?.total ?? 1)); CP.push(q.copy); }
    for (let k = 0; k < 3; k++) { const a = base + k * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  }
  const nv = pos.length / 3, P = Float32Array.from(pos), I = Uint32Array.from(idx), Nr = new Float32Array(nv * 3);
  for (let t = 0; t < I.length; t += 3) { const a = I[t], b = I[t + 1], c = I[t + 2], ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const q of [a, b, c]) { Nr[q * 3] += nx; Nr[q * 3 + 1] += ny; Nr[q * 3 + 2] += nz; } }
  for (let i = 0; i < nv; i++) { const l = Math.hypot(Nr[i * 3], Nr[i * 3 + 1], Nr[i * 3 + 2]) || 1; Nr[i * 3] /= l; Nr[i * 3 + 1] /= l; Nr[i * 3 + 2] /= l; }
  return { pos: P, nrm: Nr, idx: I, u: Float32Array.from(U), v: Float32Array.from(V), shade: new Float32Array(nv).fill(0.87), veinMask: Float32Array.from(VM), skinThick: Float32Array.from(TH), rimDist: Float32Array.from(RD), copy: Float32Array.from(CP), tris: I.length / 3, copies };
}

/* { field, tubes, canopy, skin, tris, ms, bundle, members } (the studio, the worker and the camera marks read these) */
export function flowResult(K0 = {}, lod = 0) {
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()), t0 = now(), K = { ...FLOW_DEFAULTS, ...K0 };
  // the far level is built from a REDUCED flow (two branching levels, the same stem width, no resolve, no skin): its ribbons follow the trunk and the first arm only
  const pipe = Math.max(1.2, K.pipe ?? 2), dFull = clamp(Math.round(K.flowDepth), 1, 8), dFar = Math.min(dFull, 2), Kf = lod >= 3 && dFull > dFar ? { ...K, flowDepth: dFar, skin: '0', rTip: K.rTip * Math.pow(2 ** (dFull - dFar), 1 / pipe) } : K, B = flowBundle(Kf); if (lod < 3) resolveFlow(B, K.resolve);
  const M = lod >= 3 ? (() => { const f = farMesh(B); return { tubes: f, skin: null, tris: f.tris, forks: 0, unsplit: 0 }; })() : flowMeshes(B, { lod, sides: lod === 0 ? K.sides : undefined }), pts = [], top = [0, 0, 0]; let n = 0;
  for (const c of B.chains) if (!c.dead) for (let i = 0; i < c.P.length; i += 3) { pts.push(c.P[i]); if (c.Y[i] > 0.9) { top[0] += c.P[i][0]; top[1] += c.P[i][1]; top[2] += c.P[i][2]; n++; } }
  const crown = n ? top.map((x) => x / n) : [0, B.tab.total * 0.8, 0], bundle = { net: { pts }, trunkOf: new Array(pts.length).fill(0), level: new Array(pts.length).fill(1), base: [0, 0, 0], split: [0, B.tab.total * 0.3, 0], crown, stats: { chains: B.chains.length, ...B.stats, forks: M.forks, unsplit: M.unsplit }, K };
  return { field: null, tubes: M.tubes, canopy: null, skin: M.skin, tris: M.tris, ms: Math.round(now() - t0), bundle, members: [bundle], pillows: 0, spacing: null, avoided: null, flow: B.stats };
}
