// avoid.js: SELF-AVOIDANCE for strands and branches. Pure JS, no three.js, so it runs in the build Worker and in Node. One pass over any network of points with parents (the radial bundle's net, a component's network, several members at once): a spatial hash of every segment; each free point that sits closer to another strand's segment than the two radii plus the gap is pushed out along the shortest line between them, by the overlap times the strength; the pushes are smoothed along each strand (so a blade bends away as a whole, never kinks) and faded in from every fixed point (roots, trunks, cross-joins stay where they are); a few rounds settle what still overlaps. Pairs close along the tree (the fork's own two branches, a fused foot) are never pushed: they meet by design. Shared by every bundle and strand member under the same three knobs: AVOID_KNOBS avoid (0 off, 1 on), avoidGap (m between surfaces), avoidStrength (0..1), in the component schema form avoidOverlaps(nets, { gap, strength, rounds }) in place on [{ pts: [[x,y,z]], parent, rad (per point, m), fixed?: (i) -> bool, extra?: (i) -> m added to the radius }] -> { before, after, ms, moved } (before/after: overlapping segment pairs, as overlapPairs counts them) overlapPairs(nets, { gap }) segment pairs of different strands whose surfaces touch (axis distance under the two radii plus gap), far apart along the tree

export const AVOID_KNOBS = {
  avoid: { type: 'integer', default: 0, min: 0, max: 1, desc: 'keep strands and branches from passing through each other: 1 on, 0 off', plain: 'avoid overlaps', group: 'shape', tier: 'more' },
  avoidGap: { type: 'number', default: 0.004, min: 0, max: 0.05, desc: 'the clearance kept between two strands\' surfaces (m)', plain: 'spacing', group: 'shape', tier: 'more' },
  avoidStrength: { type: 'number', default: 0.8, min: 0, max: 1, desc: 'how firmly strands are pushed apart each round: 1 clears every overlap, low leaves some touching', plain: 'strength', group: 'shape', tier: 'more' },
};
export const AVOID_KEYS = Object.keys(AVOID_KNOBS);
export const avoidOn = (K) => +K?.avoid > 0 && +(K.avoidStrength ?? 0.8) > 0;

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
/** the joined view of several nets: flat arrays, global parents, arc length from the root, strand chains and their ancestry, the fade from fixed points */
function joinNets(nets, o) {
  let n = 0; for (const N of nets) n += N.pts.length;
  const X = new Float64Array(n * 3), par = new Int32Array(n), r = new Float64Array(n), fix = new Uint8Array(n), sk = new Uint8Array(n), net = new Int32Array(n), pts = new Array(n);
  let g = 0;
  nets.forEach((N, k) => { const off = g; for (let i = 0; i < N.pts.length; i++, g++) { const p = N.pts[i]; pts[g] = p; X[g * 3] = p[0]; X[g * 3 + 1] = p[1]; X[g * 3 + 2] = p[2]; par[g] = N.parent[i] >= 0 ? N.parent[i] + off : -1; r[g] = (N.rad?.[i] ?? 0.003) + (N.extra ? N.extra(i) : 0); fix[g] = N.fixed?.(i) ? 1 : 0; sk[g] = N.skip?.(i) ? 1 : 0; if (sk[g]) fix[g] = 1; net[g] = k; } });
  // hops from the root without recursion (a parent may come after its child), then every list in that order
  const hop = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i++) { let j = i; const st = []; while (j >= 0 && hop[j] < 0) { st.push(j); j = par[j]; } let h = j >= 0 ? hop[j] : -1; while (st.length) hop[st.pop()] = ++h; }
  const ord = Int32Array.from({ length: n }, (_, i) => i).sort((a, b) => hop[a] - hop[b]), kids = new Int32Array(n); for (let i = 0; i < n; i++) if (par[i] >= 0) kids[par[i]]++;
  const arc = new Float64Array(n), chain = new Int32Array(n), cPar = [], cArc = [], free = new Float64Array(n), ramp = Math.max(1e-4, o.ramp);
  for (const i of ord) {
    const p = par[i];
    if (p < 0) { arc[i] = 0; chain[i] = cPar.length; cPar.push(-1); cArc.push(0); free[i] = 0; continue; }
    const d = Math.hypot(X[i * 3] - X[p * 3], X[i * 3 + 1] - X[p * 3 + 1], X[i * 3 + 2] - X[p * 3 + 2]); arc[i] = arc[p] + d;
    if (kids[p] === 1) chain[i] = chain[p]; else { chain[i] = cPar.length; cPar.push(chain[p]); cArc.push(arc[p]); }
    free[i] = fix[i] ? 0 : free[p] + d;   // the way since the last fixed point
  }
  const w = new Float64Array(n); for (let i = 0; i < n; i++) { const t = clamp(free[i] / ramp, 0, 1); w[i] = fix[i] ? 0 : t * t * (3 - 2 * t); }
  return { n, X, par, r, net, pts, sk, fix, arc, chain, cPar, cArc, w, kids, ord, upC: new Int32Array(64), upA: new Float64Array(64) };
}
/** the distance along the tree between two points (Infinity across nets): up both chains to the first chain they share */
function treeDist(J, i, j) {
  if (J.net[i] !== J.net[j]) return Infinity;
  const ci = J.chain[i], cj = J.chain[j]; if (ci === cj) return Math.abs(J.arc[i] - J.arc[j]);
  const UC = J.upC, UA = J.upA; let m = 0, c = ci, a = J.arc[i]; while (c >= 0 && m < UC.length) { UC[m] = c; UA[m++] = a; a = J.cArc[c]; c = J.cPar[c]; }
  c = cj; a = J.arc[j]; while (c >= 0) { for (let k = 0; k < m; k++) if (UC[k] === c) return J.arc[i] + J.arc[j] - 2 * Math.min(a, UA[k]); a = J.cArc[c]; c = J.cPar[c]; }
  return Infinity;
}
/** THE HASH: every segment (point i to its parent) in a grid of its own size class (cells doubling from the finest strands' clearance, so a trunk never floods a fine grid), sampled
 * along its length so a long one is found from any cell it crosses. pairsOf searches each class's 27 cells round a point. */
function hashOf(J, gap) {
  const X = J.X, rs = []; for (let i = 0; i < J.n; i += 5) rs.push(J.r[i]); rs.sort((a, b) => a - b);
  const c0 = Math.max(2 * (rs[rs.length >> 2] ?? 0.003) + gap, 1e-3), H = new Map(), levels = new Set();
  for (let i = 0; i < J.n; i++) {
    const p = J.par[i]; if (p < 0 || J.sk[i]) continue; const rj = Math.max(J.r[i], J.r[p]), L = Math.min(12, Math.max(0, Math.ceil(Math.log2((2 * rj + gap) / c0)))), cell = c0 * 2 ** L, inv = 1 / cell; levels.add(L);
    const len = Math.hypot(X[i * 3] - X[p * 3], X[i * 3 + 1] - X[p * 3 + 1], X[i * 3 + 2] - X[p * 3 + 2]), m = Math.max(1, Math.ceil(len / (cell * 0.5)));
    let last = null;
    for (let s = 0; s <= m; s++) { const t = s / m, k = keyOf(L, Math.floor((X[p * 3] + (X[i * 3] - X[p * 3]) * t) * inv), Math.floor((X[p * 3 + 1] + (X[i * 3 + 1] - X[p * 3 + 1]) * t) * inv), Math.floor((X[p * 3 + 2] + (X[i * 3 + 2] - X[p * 3 + 2]) * t) * inv));
      if (k === last) continue; last = k; let b = H.get(k); if (!b) H.set(k, (b = [])); b.push(i); }
  }
  return { H, c0, levels: [...levels] };
}
const keyOf = (L, x, y, z) => ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791) ^ (L * 1640531527)) | 0;
/** the closest point on segment (a, b) to p: [t, qx, qy, qz] */
function closest(X, a, b, px, py, pz, out) {
  const ax = X[a * 3], ay = X[a * 3 + 1], az = X[a * 3 + 2], dx = X[b * 3] - ax, dy = X[b * 3 + 1] - ay, dz = X[b * 3 + 2] - az, L = dx * dx + dy * dy + dz * dz;
  const t = L > 1e-18 ? clamp(((px - ax) * dx + (py - ay) * dy + (pz - az) * dz) / L, 0, 1) : 0; out[0] = t; out[1] = ax + dx * t; out[2] = ay + dy * t; out[3] = az + dz * t; return out;
}
/** segment-to-segment distance (two clamped closest points, alternating a few times: enough for counting) */
function segDist(X, a0, a1, b0, b1) {
  const q = [0, 0, 0, 0]; let px = X[a0 * 3], py = X[a0 * 3 + 1], pz = X[a0 * 3 + 2], best = Infinity;
  for (let it = 0; it < 3; it++) {
    closest(X, b0, b1, px, py, pz, q); const bx = q[1], by = q[2], bz = q[3]; closest(X, a0, a1, bx, by, bz, q); px = q[1]; py = q[2]; pz = q[3];
    best = Math.min(best, Math.hypot(px - bx, py - by, pz - bz));
  }
  return best;
}
const sepOf = (o) => Math.max(0, +o.gap || 0);
/** the near-along-the-tree rule: two places closer along the tree than this many of their clearances are a fork or a fused foot, never pushed or counted */
const NEAR = 6;
function pairsOf(J, gap, fn, o = {}) {
  const { H, c0, levels } = hashOf(J, gap), X = J.X, seen = new Int32Array(J.n), only = o.only;
  for (let i = 0; i < J.n; i++) {
    if (J.sk[i] || (only && !only(i))) continue; const x = X[i * 3], y = X[i * 3 + 1], z = X[i * 3 + 2], stamp = i + 1;
    for (const L of levels) {
      const inv = 1 / (c0 * 2 ** L), cx = Math.floor(x * inv), cy = Math.floor(y * inv), cz = Math.floor(z * inv);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
        const B = H.get(keyOf(L, cx + a, cy + b, cz + c)); if (!B) continue;
        for (const j of B) { if (j === i || J.par[j] === i || J.par[i] === j || seen[j] === stamp) continue; seen[j] = stamp; fn(i, j); }
      }
    }
  }
}
/** segment pairs of different strands whose surfaces touch (axis distance under the two radii plus gap), far apart along the tree */
export function overlapPairs(nets, o = {}) {
  const J = nets.X ? nets : joinNets(nets, { ramp: 1 }), gap = sepOf(o), got = new Set();
  pairsOf(J, gap, (i, j) => {
    const pi = J.par[i], pj = J.par[j]; if (pi < 0 || pj < 0 || pi === pj || (J.fix[i] && J.fix[j])) return; const key = Math.min(i, j) * J.n + Math.max(i, j); if (got.has(key)) return;
    const rr = (J.r[i] + J.r[pi] + J.r[j] + J.r[pj]) / 2 + gap; if (treeDist(J, i, j) < NEAR * rr) return;
    if (segDist(J.X, pi, i, pj, j) < rr) { got.add(key); o.each?.(i, j, J); }
  });
  return got.size;
}
/** push strands apart, in place on every net's points (see the head) */
export function avoidOverlaps(nets, o = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now(), gap = sepOf(o), k = clamp(+(o.strength ?? 0.8), 0, 1), rounds = Math.max(1, Math.round(o.rounds ?? 4));
  let rMed = 0; { const all = []; for (const N of nets) for (let i = 0; i < N.pts.length; i += 7) all.push((N.rad?.[i] ?? 0.003) + (N.extra ? N.extra(i) : 0)); all.sort((a, b) => a - b); rMed = all[all.length >> 1] ?? 0.003; }
  const J = joinNets(nets, { ramp: o.ramp ?? (NEAR / 2) * (2 * rMed + gap) }), X = J.X, n = J.n, D = new Float64Array(n * 3), C = new Float64Array(n), q = [0, 0, 0, 0];
  const before = o.count === false ? -1 : overlapPairs(J, { gap: 0 });
  let moved = 0;
  for (let round = 0; round < rounds && k > 0; round++) {
    D.fill(0); C.fill(0); let any = 0;
    pairsOf(J, gap, (i, j) => {
      if (J.w[i] <= 0) return; const pj = J.par[j]; if (pj < 0) return;
      const rj = J.r[j] + (J.r[pj] - J.r[j]) * 0.5, need = J.r[i] + rj + gap; if (treeDist(J, i, j) < NEAR * need) return;
      const x = X[i * 3], y = X[i * 3 + 1], z = X[i * 3 + 2]; closest(X, pj, j, x, y, z, q);
      let dx = x - q[1], dy = y - q[2], dz = z - q[3], d = Math.hypot(dx, dy, dz); if (d >= need) return;
      if (d < 1e-9) {   // axes crossing exactly: out along the two strands' common normal
        const p = J.par[i] >= 0 ? J.par[i] : i, ax = X[i * 3] - X[p * 3], ay = X[i * 3 + 1] - X[p * 3 + 1], az = X[i * 3 + 2] - X[p * 3 + 2], bx = X[j * 3] - X[pj * 3], by = X[j * 3 + 1] - X[pj * 3 + 1], bz = X[j * 3 + 2] - X[pj * 3 + 2];
        dx = ay * bz - az * by; dy = az * bx - ax * bz; dz = ax * by - ay * bx; d = Math.hypot(dx, dy, dz); if (d < 1e-12) { dx = 0; dy = 1; dz = 0; d = 1; }
        const s = need / d; dx *= s; dy *= s; dz *= s; d = need; D[i * 3] += dx * k * 0.5; D[i * 3 + 1] += dy * k * 0.5; D[i * 3 + 2] += dz * k * 0.5; C[i]++; any++; return;
      }
      const s = ((need - d) / d) * k * 0.5; D[i * 3] += dx * s; D[i * 3 + 1] += dy * s; D[i * 3 + 2] += dz * s; C[i]++; any++;   // half each side: the other strand's points push themselves
    }, { only: (i) => J.w[i] > 0 });
    if (!any) break; moved += any;
    for (let i = 0; i < n; i++) if (C[i] > 1) { const c = 1 / Math.sqrt(C[i]); D[i * 3] *= c; D[i * 3 + 1] *= c; D[i * 3 + 2] *= c; }
    // smooth the pushes along each strand (parent and children), three passes, so a strand bends away as a whole
    const S = new Float64Array(n * 3), W = new Float64Array(n);
    for (let pass = 0; pass < 3; pass++) {
      S.fill(0); W.fill(0);
      for (let i = 0; i < n; i++) { S[i * 3] += D[i * 3] * 2; S[i * 3 + 1] += D[i * 3 + 1] * 2; S[i * 3 + 2] += D[i * 3 + 2] * 2; W[i] += 2; const p = J.par[i]; if (p < 0) continue;
        S[i * 3] += D[p * 3]; S[i * 3 + 1] += D[p * 3 + 1]; S[i * 3 + 2] += D[p * 3 + 2]; W[i]++; S[p * 3] += D[i * 3]; S[p * 3 + 1] += D[i * 3 + 1]; S[p * 3 + 2] += D[i * 3 + 2]; W[p]++; }
      for (let i = 0; i < n; i++) { D[i * 3] = S[i * 3] / W[i]; D[i * 3 + 1] = S[i * 3 + 1] / W[i]; D[i * 3 + 2] = S[i * 3 + 2] / W[i]; }
    }
    // the push carried down each strand from where it acts (a child follows its parent's move, so the blade swings instead of denting), faded in from the fixed points
    const A = new Float64Array(n * 3);
    // a skipped point (not drawn as a strand: the finer lines a card or a pillow carries) moves with its parent, so what hangs on it stays attached
    const E = new Float64Array(n * 3);
    for (const i of J.ord) {
      const p = J.par[i];
      if (J.sk[i]) { if (p >= 0) for (let a = 0; a < 3; a++) E[i * 3 + a] = E[p * 3 + a]; continue; }
      const on = J.w[i] > 0 ? 1 : 0, w = J.w[i];
      for (let a = 0; a < 3; a++) { A[i * 3 + a] = ((p >= 0 && !J.sk[p] ? A[p * 3 + a] : 0) * 0.85 + D[i * 3 + a]) * on; E[i * 3 + a] = A[i * 3 + a] * w; }
    }
    for (let i = 0; i < n * 3; i++) X[i] += E[i];
  }
  for (let i = 0; i < n; i++) { const p = J.pts[i]; p[0] = X[i * 3]; p[1] = X[i * 3 + 1]; p[2] = X[i * 3 + 2]; }
  const after = o.count === false ? -1 : overlapPairs(joinNets(nets, { ramp: 1 }), { gap: 0 });
  return { before, after, moved, ms: Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0) };
}

/*
 * ------------------------------------------------------------------------------------------------ SHEETS: the same promise for ribbons and slabs (petals, lobes, fans)
 * A strand is pushed apart by its points; a sheet is a whole parametric surface, so it is relaxed by its own placement knobs instead: each sheet is built on a probe mesh from a ladder of placements
 * (angular phase, lean, curl, then width as the last resort), and the first placement whose surface crosses no sheet already placed (and no fixed obstacle) is kept. Pure JS, Node and Workers.
 * sheetCrossings(a, b, { ignore, max })   triangle pairs of two meshes { pos: flat xyz, idx } whose surfaces pass through each other (an edge of one pierces the other; shared edges do not count)
 * relaxSheets(sheets, { probe, obstacles, ignore })
 * sheets: [{ ladder: function* () -> placement objects, easiest first, widest last, build(placement, probe) -> { pos, idx } }]; obstacles: fixed meshes (a stem)
 * -> [{ placement, crossings, tries }] in order (crossings > 0 only when the whole ladder was used up: the fewest-crossing placement stays)
 */
/* flat typed arrays and no allocation in the loops: a placement ladder asks hundreds of times */
function triPrep(m) {
  const P = Float64Array.from(m.pos), I = m.idx, n = I.length / 3, bb = new Float64Array(n * 6), cen = new Float64Array(n * 3), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) { const x = P[I[t * 3] * 3 + k], y = P[I[t * 3 + 1] * 3 + k], z = P[I[t * 3 + 2] * 3 + k], mn = x < y ? (x < z ? x : z) : (y < z ? y : z), mx = x > y ? (x > z ? x : z) : (y > z ? y : z); bb[t * 6 + k] = mn; bb[t * 6 + 3 + k] = mx; cen[t * 3 + k] = (x + y + z) / 3; if (mn < lo[k]) lo[k] = mn; if (mx > hi[k]) hi[k] = mx; }
  return { P, I, n, bb, cen, lo, hi };
}
export function sheetCrossings(a, b, o = {}) {
  const A = a.P ? a : triPrep(a), B = b.P ? b : triPrep(b); if (!A.n || !B.n) return 0;
  const max = o.max ?? Infinity, ign = o.ignore, cell = o.cell ?? Math.max(1e-3, Math.max(...[0, 1, 2].map((k) => Math.max(B.hi[k], A.hi[k]) - Math.min(B.lo[k], A.lo[k]))) / 36), key = (x, y, z) => (x + 2048) + 4096 * ((y + 2048) + 4096 * (z + 2048));
  const cellsOf = (bb, t, fn) => { const x0 = Math.floor(bb[t * 6] / cell), y0 = Math.floor(bb[t * 6 + 1] / cell), z0 = Math.floor(bb[t * 6 + 2] / cell), x1 = Math.floor(bb[t * 6 + 3] / cell), y1 = Math.floor(bb[t * 6 + 4] / cell), z1 = Math.floor(bb[t * 6 + 5] / cell); for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) fn(key(x, y, z), x, y, z); };
  let grid = B.grid && B.cell === cell ? B.grid : null;   /* the obstacle's grid stays on it: a placement ladder asks the same mesh many times */
  if (!grid) { grid = new Map(); for (let t = 0; t < B.n; t++) cellsOf(B.bb, t, (k) => { let l = grid.get(k); if (!l) grid.set(k, (l = [])); l.push(t); }); B.grid = grid; B.cell = cell; }
  const ab = A.bb, bb = B.bb, AP = A.P, BP = B.P, AI = A.I, BI = B.I; let n = 0;
  for (let i = 0; i < A.n && n < max; i++) { if (ign && ign([A.cen[i * 3], A.cen[i * 3 + 1], A.cen[i * 3 + 2]])) continue;
    cellsOf(ab, i, (k, cx, cy, cz) => { const l = grid.get(k); if (!l) return; for (let m = 0; m < l.length; m++) { const j = l[m];
      if (Math.floor(Math.max(ab[i * 6], bb[j * 6]) / cell) !== cx || Math.floor(Math.max(ab[i * 6 + 1], bb[j * 6 + 1]) / cell) !== cy || Math.floor(Math.max(ab[i * 6 + 2], bb[j * 6 + 2]) / cell) !== cz) continue;   /* a pair is tested in one cell only: the one holding the corner of the two boxes' overlap (no seen-set) */
      if (ab[i * 6] > bb[j * 6 + 3] || bb[j * 6] > ab[i * 6 + 3] || ab[i * 6 + 1] > bb[j * 6 + 4] || bb[j * 6 + 1] > ab[i * 6 + 4] || ab[i * 6 + 2] > bb[j * 6 + 5] || bb[j * 6 + 2] > ab[i * 6 + 5]) continue; if (ign && ign([B.cen[j * 3], B.cen[j * 3 + 1], B.cen[j * 3 + 2]])) continue;
      const a0 = AI[i * 3] * 3, a1 = AI[i * 3 + 1] * 3, a2 = AI[i * 3 + 2] * 3, b0 = BI[j * 3] * 3, b1 = BI[j * 3 + 1] * 3, b2 = BI[j * 3 + 2] * 3;
      if (sepPlane(AP, a0, a1, a2, BP, b0, b1, b2) || sepPlane(BP, b0, b1, b2, AP, a0, a1, a2)) continue;   /* all three corners of one triangle on one side of the other's plane: no edge can pierce it */
      if (segThroughTriX(AP, a0, a1, BP, b0, b1, b2) || segThroughTriX(AP, a1, a2, BP, b0, b1, b2) || segThroughTriX(AP, a2, a0, BP, b0, b1, b2) || segThroughTriX(BP, b0, b1, AP, a0, a1, a2) || segThroughTriX(BP, b1, b2, AP, a0, a1, a2) || segThroughTriX(BP, b2, b0, AP, a0, a1, a2)) n++; } });
  }
  return n;
}
/** the triangle a0 a1 a2 of PS lies wholly on one side of the plane of the triangle b0 b1 b2 of PT */
function sepPlane(PS, a0, a1, a2, PT, b0, b1, b2) {
  const e1x = PT[b1] - PT[b0], e1y = PT[b1 + 1] - PT[b0 + 1], e1z = PT[b1 + 2] - PT[b0 + 2], e2x = PT[b2] - PT[b0], e2y = PT[b2 + 1] - PT[b0 + 1], e2z = PT[b2 + 2] - PT[b0 + 2];
  const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x, ox = PT[b0], oy = PT[b0 + 1], oz = PT[b0 + 2];
  const d0 = nx * (PS[a0] - ox) + ny * (PS[a0 + 1] - oy) + nz * (PS[a0 + 2] - oz), d1 = nx * (PS[a1] - ox) + ny * (PS[a1 + 1] - oy) + nz * (PS[a1 + 2] - oz), d2 = nx * (PS[a2] - ox) + ny * (PS[a2 + 1] - oy) + nz * (PS[a2 + 2] - oz);
  return (d0 > 1e-12 && d1 > 1e-12 && d2 > 1e-12) || (d0 < -1e-12 && d1 < -1e-12 && d2 < -1e-12);
}
/** the segment p q of one vertex array through the triangle a b c of another */
function segThroughTriX(PS, p, q, PT, a, b, c) {
  const e1x = PT[b] - PT[a], e1y = PT[b + 1] - PT[a + 1], e1z = PT[b + 2] - PT[a + 2], e2x = PT[c] - PT[a], e2y = PT[c + 1] - PT[a + 1], e2z = PT[c + 2] - PT[a + 2], dx = PS[q] - PS[p], dy = PS[q + 1] - PS[p + 1], dz = PS[q + 2] - PS[p + 2];
  const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x, det = e1x * hx + e1y * hy + e1z * hz; if (det < 1e-14 && det > -1e-14) return false;
  const f = 1 / det, sx = PS[p] - PT[a], sy = PS[p + 1] - PT[a + 1], sz = PS[p + 2] - PT[a + 2], u = f * (sx * hx + sy * hy + sz * hz); if (u < 1e-4 || u > 1 - 1e-4) return false;
  const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = f * (dx * qx + dy * qy + dz * qz); if (v < 1e-4 || u + v > 1 - 1e-4) return false;
  const t = f * (e2x * qx + e2y * qy + e2z * qz); return t > 1e-4 && t < 1 - 1e-4;
}
export function relaxSheets(sheets, o = {}) {
  const placed = (o.obstacles ?? []).map(triPrep), out = []; let cell = o.cell, cellFixed = false;
  for (const S of sheets) {
    let best = null, tries = 0;
    for (const pl of S.ladder()) {
      tries++; const m = triPrep(S.build(pl, o.probe)); if (cell === undefined || (!o.cell && !cellFixed)) { cell = Math.max(1e-3, Math.max(m.hi[0] - m.lo[0], m.hi[1] - m.lo[1], m.hi[2] - m.lo[2]) / 14); cellFixed = true; }   /* the grid is sized by the first sheet (a thin stem would make cells far smaller than a lobe's triangles) */ let c = 0; for (const P of placed) { if (m.lo[0] > P.hi[0] || P.lo[0] > m.hi[0] || m.lo[1] > P.hi[1] || P.lo[1] > m.hi[1] || m.lo[2] > P.hi[2] || P.lo[2] > m.hi[2]) continue; c += sheetCrossings(m, P, { ignore: o.ignore, max: 400, cell }); }
      if (!best || c < best.c) best = { pl, c, m }; if (!c) break;
    }
    placed.push(best.m); out.push({ placement: best.pl, crossings: best.c, tries }); if (best.c && o.stopOnFail) break;
  }
  return out;
}
