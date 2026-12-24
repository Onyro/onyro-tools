// living/skin.js: THE TWO SKINS every body plan is made of, and what they grow along. Pure JS. makeLod(level, size, q) the detail rule: one tolerance in metres (a share of the organism's size a level), so a small part on a big host is coarse by itself and a level is never a second design growSpine(o) the line a part grows along: lean, bend, curl, droop (gravity or buoyancy), wander; the same line on every level tube(bag, path, o) a closed skin swept along a path [{ p, r, cu, fx }]: rows only where the line or its radius bends (reduceRows), any cross-section, rounded or pointed ends slab(bag, mid, o) a closed skin with real thickness round a middle surface (vertices, triangles, thickness a vertex): blades, fans, webs, plates. The thickness gives way where two folds come close grownRim(o) THE GROWN EDGE: a rim that got longer than the body it is on and had to buckle: diffgrowth.js growCurve, not a sine. One curve for a strap's two edges, a fan's outline and a vase's lip stitch(bag, A, B) the band between two rows of any two counts
import { crossedSteps } from './untangle.js';
import { growCurve } from '../growth/diffgrowth.js';
import { TAU, cl, sm, norm, cross, dot, sub, add, mul, lerp3, perpTo, lerp, len3, rotAbout, noise3, rng } from './contract.js';

export const LEVELS = ['hero', 'near', 'mid', 'low'];
/** the tolerance a level may miss the true form by, as a share of the size: under a pixel at the screen height that level is drawn at (hero past 900 px, near to 420, mid to 150, low to 50) */
export const TOL = [0.0008, 0.0028, 0.0065, 0.016];
export function makeLod(level, size, q = 1, tol0 = 0, draft = false) {
  const l = typeof level === 'string' ? LEVELS.indexOf(level) : level, tol = tol0 || (TOL[l] * size) / q;
  return { level: l, size, q, tol, draft, rows: (x) => Math.max(1, Math.round(x * Math.min(1, q) ** 0.8)), shows: (d) => d > tol * 0.55, minRows: [7, 5, 3, 2][l],
    sides: (r, min = [6, 5, 4, 3][l], max = 64) => { const k = 1 - tol / Math.max(r, 1e-9); return Math.round(cl(k <= -0.5 ? 3 : Math.PI / Math.acos(Math.max(-0.5, k)), min, max)); },
    /** how many of n small things to keep, and how much bigger each gets so their cover stays: things under about three tolerances across merge into fewer */
    thin: (n, across) => { const px = across / tol, keep = Math.min(1, Math.max(px < [0.4, 0.4, 0.7, 2.6][l] ? 0 : 0.06, (px / [3, 7, 10, 18][l]) ** 1.2)), m = Math.max(keep > 0 ? 1 : 0, Math.round(n * keep)); return { n: m, grow: m ? Math.min(3, Math.sqrt(n / m)) : 0 }; } };
}

/** the detail of a part of a given size on this host: the same tolerance, at the level a thing that small on the screen would be drawn at, so a tip on a far branch is never level 0 */
export const lodFor = (lod, size) => { const rel = size / lod.tol; let l = lod.level; while (l < 3 && rel < 0.28 / TOL[l]) l++; return l === lod.level ? lod : makeLod(l, size, lod.q, lod.tol, lod.draft); };

/** o: { len, n, from, dir, bend (rad over the length, toward side), side, curl (rad, all near the tip), droop (-1 floats up .. 1 hangs), down (unit), wander (0..1), seed } -> [{ p, d }] */
export function growSpine(o) {
  const n = o.n ?? 28, R = rng(o.seed ?? 1), h = o.len / n, down = o.down ?? [0, -1, 0]; let d = norm(o.dir ?? [0, 1, 0]), p = (o.from ?? [0, 0, 0]).slice();
  const side = norm(o.side ?? perpTo(d)), out = [{ p: p.slice(), d }], k = R() * 40, w = (o.wander ?? 0) * 2.6;
  for (let i = 1; i <= n; i++) {
    const t = i / n, ax = norm(cross(d, Math.abs(dot(d, side)) > 0.98 ? perpTo(d) : side));
    d = rotAbout(d, ax, ((o.bend ?? 0) * (0.5 + t) + (o.curl ?? 0) * 3 * t * t) / n);
    if (o.droop) d = add(d, mul(down, (o.droop * (0.4 + 1.6 * t) * 1.7) / n));
    if (w) d = add(d, mul([noise3(k + t * 2.3, 1.5, 0.5, 3) - 0.5, noise3(k + t * 2.3, 7.5, 0.5, 5) - 0.5, noise3(k + t * 2.3, 13.5, 0.5, 9) - 0.5], (w * 6) / n));
    d = norm(d);
    /* the ground: a part that sinks toward it lies down along it. floor: { up (unit), h0 (this line's origin over the ground) } */
    const room = o.floor && o.room ? o.room * sm(t / 0.3) : 0; if (o.floor) { const y = o.floor.h0 + dot(p, o.floor.up) - room, g = o.floor.gap ?? h * 0.6, dn = dot(d, o.floor.up); if (y + dn * h * 3 < g && dn < 0.25) d = norm(add(d, mul(o.floor.up, Math.min(1.4, -dn + 0.12 + Math.max(0, g - y) / h)))); }
    p = add(p, mul(d, h)); if (o.floor) { const y = o.floor.h0 + dot(p, o.floor.up) - room; if (y < 0) p = add(p, mul(o.floor.up, -y)); }
    out.push({ p, d });
  }
  return out;
}
/** how much wider (or narrower) than itself a guest's foot is: it spreads on open skin, takes a branch end's own width, and stays inside a lip. guest: { role, r (the host there, in the guest's own metres), foot } */
export const footOf = (g, r) => (g.role === 'tip' ? cl((g.r * 0.97) / r, 0.6, 1.9) - 1 : g.role === 'rim' ? cl((g.r * 0.6) / r, 0.35, 1) - 1 : 1.7 * g.foot);
export const spineLen = (S) => { let l = 0; for (let i = 1; i < S.length; i++) l += len3(sub(S[i].p, S[i - 1].p)); return l; };
/** a spine read at t 0..1 */
export function spineAt(S, t) { const f = cl(t, 0, 1) * (S.length - 1), i = Math.min(S.length - 2, Math.floor(f)), k = f - i; return { p: lerp3(S[i].p, S[i + 1].p, k), d: norm(lerp3(S[i].d, S[i + 1].d, k)) }; }
/** frames carried along a line without spinning (parallel transport) */
export function framesOf(pts, side0) {
  const n = pts.length, T = pts.map((_, i) => norm(sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]))), F = [];
  let s = side0 ? sub(side0, mul(T[0], dot(side0, T[0]))) : perpTo(T[0]); s = len3(s) < 1e-6 ? perpTo(T[0]) : norm(s);
  for (let i = 0; i < n; i++) { if (i) { const q = sub(s, mul(T[i], dot(s, T[i]))); s = len3(q) < 1e-6 ? perpTo(T[i]) : norm(q); } F.push({ T: T[i], X: s, Y: cross(T[i], s) }); }
  return F;
}

/** which samples of a path a level keeps: Douglas and Peucker on (position, radius), and no gap longer than maxStep. A straight stipe costs a few rows, a tight curl as many as it needs */
export function reduceRows(path, tol, maxStep = Infinity) {
  const n = path.length, keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1; const st = [[0, n - 1]];
  while (st.length) {
    const [a, b] = st.pop(); if (b - a < 2) continue; const A = path[a], B = path[b], d = sub(B.p, A.p), l2 = dot(d, d) || 1e-18; let best = -1, bd = tol;
    for (let i = a + 1; i < b; i++) { const q = sub(path[i].p, A.p), t = cl(dot(q, d) / l2, 0, 1), e = len3(sub(q, mul(d, t))) + Math.abs(path[i].r - lerp(A.r, B.r, t)); if (e > bd) { bd = e; best = i; } }
    if (best >= 0) { keep[best] = 1; st.push([a, best], [best, b]); }
  }
  const out = []; let acc = 0, last = 0; const L = [0]; for (let i = 1; i < n; i++) L.push(L[i - 1] + len3(sub(path[i].p, path[i - 1].p)));
  for (let i = 0; i < n; i++) if (keep[i]) { if (out.length && L[i] - L[last] > maxStep) { const m = Math.ceil((L[i] - L[last]) / maxStep); for (let k = 1, j = last + 1; k < m; k++) { const at = L[last] + ((L[i] - L[last]) * k) / m; while (j < i && L[j] < at) j++; if (j > out[out.length - 1] && j < i) out.push(j); } } out.push(i); last = i; }
  return out;
}

/** the band between two closed or open rows of any two counts; a runs with b, the front face to the left of a's direction (toward b) */
export function stitch(bag, a, b, closed = true) {
  const A = closed ? a.length : a.length - 1, B = closed ? b.length : b.length - 1, ai = (i) => a[closed ? i % a.length : i], bi = (i) => b[closed ? i % b.length : i]; let i = 0, j = 0;
  if (A === B) { for (let k = 0; k < A; k++) { const d1 = k & 1; if (d1) bag.I.push(ai(k), ai(k + 1), bi(k), ai(k + 1), bi(k + 1), bi(k)); else bag.I.push(ai(k), ai(k + 1), bi(k + 1), ai(k), bi(k + 1), bi(k)); } return; }
  while (i < A || j < B) { if (j >= B || (i < A && (i + 1) / A <= (j + 1) / B)) { bag.I.push(ai(i), ai(i + 1), bi(j)); i++; } else { bag.I.push(ai(i), bi(j + 1), bi(j)); j++; } }
}
export const mirrorU = (j, M) => 1 - Math.abs((2 * j) / M - 1);

/**
 * A closed skin along a path [{ p, r, cu, fx }]. o: { lod, sides, section(th, t, p) -> radius factor, flat (the cross-section's second axis over its first), side0, maxStep (m), start: 'cap' | 'open' | ring ids with { ids, pos, blend (m) },
 * end: 'cap' | 'open', skip (rows left out at the start) }. -> { rows: [ids], frames, kept (path indices), M }
 */
export function tube(bag, path, o) {
  const lod = o.lod, total = path.reduce((s, q, i) => s + (i ? len3(sub(q.p, path[i - 1].p)) : 0), 0) || 1e-9, kept = reduceRows(path, lod.tol * (o.rowTol ?? 0.7), Math.min(o.maxStep ?? Infinity, total / (o.minRows ?? lod.minRows)));
  const F = framesOf(path.map((q) => q.p), o.side0), rMax = path.reduce((m, q) => Math.max(m, q.r), 0), ring0 = o.start?.ids ? o.start : null, M = ring0 ? ring0.ids.length : o.sides ?? lod.sides(rMax), rows = [], flat = o.flat ?? 1;
  let psi = null; let along = 0, prev = path[0].p;
  if (ring0) {   /* its own points first, then a blend into this tube's own round over `blend` metres */
    const f = F[0], c = path[0].p, q = ring0.pos.map((p) => sub(p, c)); let per = 0; const cum = [0]; for (let j = 1; j <= M; j++) { per += len3(sub(ring0.pos[j % M], ring0.pos[j - 1])); cum.push(per); }
    const a0 = Math.atan2(dot(q[0], f.Y), dot(q[0], f.X)); psi = cum.slice(0, M).map((x) => a0 + TAU * (x / per));
  }
  for (let ri = 0; ri < kept.length; ri++) {
    const i = kept[ri], s = path[i], f = F[i], ids = []; along += len3(sub(s.p, prev)); prev = s.p; const t = along / total;
    if (ring0 && ri === 0) { rows.push(ring0.ids); continue; }
    const w = ring0 ? sm(along / ring0.blend) : 1;
    for (let j = 0; j < M; j++) {
      const th = psi ? psi[j] : (TAU * j) / M, rr = s.r * (o.section ? o.section(th, t, s) : 1); let p = add(s.p, add(mul(f.X, Math.cos(th) * rr), mul(f.Y, Math.sin(th) * rr * flat)));
      if (w < 1) p = lerp3(add(ring0.pos[j], sub(s.p, path[0].p)), p, w);
      ids.push(bag.v(p, mirrorU(j, M), along, s.cu, Math.max(2 * s.r * Math.min(1, flat), 1e-5), s.fx));
    }
    rows.push(ids);
  }
  for (let i = 0; i + 1 < rows.length; i++) stitch(bag, rows[i], rows[i + 1]);
  const cap = (ids, q, th, fl) => { const c = bag.v(q.p, 0.5, along, q.cu, th, q.fx); for (let j = 0; j < M; j++) fl ? bag.tri(ids[(j + 1) % M], ids[j], c) : bag.tri(ids[j], ids[(j + 1) % M], c); };
  if (!ring0 && (o.start ?? 'cap') === 'cap') cap(rows[0], path[0], 2 * path[0].r, true);
  if ((o.end ?? 'cap') === 'cap') cap(rows[rows.length - 1], path[path.length - 1], Math.max(1e-5, 2 * path[path.length - 1].r), false);
  return { rows, frames: F, kept, M, total };
}
/** appends the round (or swollen) end of a tube to its path: kind point | blunt | bulb | bladder; size: the swelling over the radius there */
export function tipPath(path, kind = 'blunt', size = 2, fur = 0, cuEnd = 1) {
  const n = path.length, L = [0]; for (let i = 1; i < n; i++) L.push(L[i - 1] + len3(sub(path[i].p, path[i - 1].p))); const T = L[n - 1], out = path.map((q) => ({ ...q })), e = out[n - 1], d = norm(sub(e.p, out[n - 2].p));
  if (kind === 'point') { for (let i = 0; i < n; i++) { const t = L[i] / T; out[i].r *= t > 0.55 ? Math.max(0.12, 1 - ((t - 0.55) / 0.45) ** 1.6) : 1; } return out; }
  if (kind === 'bulb' || kind === 'bladder') {
    const R = e.r * size + fur, len = kind === 'bladder' ? R * 5.2 : R * 1.6, r0 = out.map((q) => q.r);   /* a bladder draws out of its stipe over a long neck; a bulb sits on it like a bead */
    for (let i = 0; i < n; i++) { const x = (T - L[i]) / len; if (x < 1) out[i].r = lerp(r0[i], R, kind === 'bladder' ? sm(1 - x) ** 1.5 : sm(1 - x)); }
  }
  const R = out[n - 1].r; for (let k = 1; k <= 8; k++) { const a = (k / 8) * Math.PI * 0.5; out.push({ ...e, p: add(e.p, mul(d, Math.sin(a) * R)), r: Math.max(R * 0.06, Math.cos(a) * R), cu: cuEnd }); }
  return out;
}

/**
 * A closed skin with real thickness round a middle surface. mid: { P: [[x,y,z]], T: [a,b,c ...] (counter-clockwise from the front), th: [m], uv: [[u,v]], cu, fx }. Front and back stand half a thickness each
 * side; the rim is closed by its own wall. room: look for folds that come close and thin the sheet there (never under a seventh of what was asked, so it never reaches zero).
 */
export function slab(bag, mid, o = {}) { const it = slabSteps(bag, mid, o); let r = it.next(); while (!r.done) r = it.next(); return r.value; }
export function* slabSteps(bag, mid, o = {}) {
  const n = mid.P.length, I = mid.T, P = mid.P, want = mid.th.slice(), th = mid.th.slice(), E = new Map(), K2 = (a, b) => (a < b ? a * 1048576 + b : b * 1048576 + a); let nr;
  for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) { const a = I[t + e], b = I[t + ((e + 1) % 3)], k = K2(a, b); E.set(k, E.has(k) ? null : [a, b]); }
  const T = []; for (let t = 0; t < I.length; t += 3) T.push(I[t], I[t + 1], I[t + 2], I[t] + n, I[t + 2] + n, I[t + 1] + n); for (const e of E.values()) if (e) { const [p, q] = e; T.push(q, p, p + n, q, p + n, q + n); }
  const face = () => { const N = new Float64Array(n * 3); for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [I[t], I[t + 1], I[t + 2]], x = cross(sub(P[b], P[a]), sub(P[c], P[a])); for (const i of [a, b, c]) for (let k = 0; k < 3; k++) N[i * 3 + k] += x[k]; } nr = P.map((_, i) => norm([N[i * 3], N[i * 3 + 1], N[i * 3 + 2]])); };
  const fit = () => {
    let m = 0; for (const x of want) m = Math.max(m, x); const h = m * 2.6, h5 = h / 5, G = new Map(), seen = new Set(), key = (a, b, c) => ((a * 73856093) ^ (b * 19349663) ^ (c * 83492791)) | 0;
    /* one point a fifth of a cell stands for its neighbours: a thick sheet drawn finely has hundreds in a cell */
    for (let i = 0; i < n; i++) { const p = P[i], u = key(Math.floor(p[0] / h5), Math.floor(p[1] / h5), Math.floor(p[2] / h5)); if (seen.has(u)) continue; seen.add(u); const k = key(Math.floor(p[0] / h), Math.floor(p[1] / h), Math.floor(p[2] / h)), l = G.get(k); if (l) l.push(i); else G.set(k, [i]); }
    const lim = want.slice(), h2 = h * h;
    for (let i = 0; i < n; i++) { if ((i & 255) === 255) o.due?.(); const q = P[i], N = nr[i], a = Math.floor(q[0] / h), b = Math.floor(q[1] / h), c = Math.floor(q[2] / h); let room = h2;
      for (let x = a - 1; x <= a + 1; x++) for (let y = b - 1; y <= b + 1; y++) for (let z = c - 1; z <= c + 1; z++) { const l = G.get(key(x, y, z)); if (!l) continue; for (const j of l) { if (j === i) continue; const p = P[j], vx = p[0] - q[0], vy = p[1] - q[1], vz = p[2] - q[2], L = vx * vx + vy * vy + vz * vz; if (L >= room) continue; const d = vx * N[0] + vy * N[1] + vz * N[2]; if (d * d > 0.3025 * L) room = L; } }
      if (room < h2) lim[i] = Math.min(want[i], Math.sqrt(room) * 0.42); }
    /* a fold can be no tighter than the sheet is thick: where it turns harder, the sheet is thinner there */
    const K = new Float64Array(n); for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) { const a = I[t + e], b = I[t + ((e + 1) % 3)], d = sub(P[b], P[a]), l2 = dot(d, d); if (l2 < 1e-18) continue; const k = Math.abs(dot(sub(nr[b], nr[a]), d)) / l2; if (k > K[a]) K[a] = k; if (k > K[b]) K[b] = k; }
    for (let i = 0; i < n; i++) th[i] = Math.max(want[i] * 0.14, Math.min(lim[i], K[i] > 0 ? 1.1 / K[i] : want[i]));
  };
  const skin = () => { const Q = new Float64Array(n * 6); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { Q[i * 3 + k] = P[i][k] + nr[i][k] * th[i] / 2; Q[(n + i) * 3 + k] = P[i][k] - nr[i][k] * th[i] / 2; } return Q; };
  face(); yield; if (o.room) { fit(); yield; } let Q = skin(), rounds = 0;
  if (o.clean) {   /* the last look: where the skin still catches itself, the middle surface is eased toward its neighbours and thinned, wider each round */
    let nb = null, lastHits = Infinity; for (; rounds < 12; rounds++) {
      const hits = yield* crossedSteps(Q, T); yield; if (!hits.length || (rounds > 3 && hits.length > lastHits * 0.8)) break; lastHits = hits.length; nb ??= (() => { const L = Array.from({ length: n }, () => new Set()); for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) { L[I[t + e]].add(I[t + ((e + 1) % 3)]); L[I[t + ((e + 1) % 3)]].add(I[t + e]); } return L.map((x) => [...x]); })();
      let S = new Set(); for (const t of hits) for (let e = 0; e < 3; e++) S.add(T[t * 3 + e] % n); for (let g = 0; g < 1 + rounds; g++) { const W = new Set(S); for (const i of S) for (const j of nb[i]) W.add(j); S = W; }
      for (let pass = 0; pass < 2 + rounds; pass++) { o.due?.(); const M = new Map(); for (const i of S) { if (i === 0 && o.keepFoot) continue; const L = nb[i]; let x = 0, y = 0, z = 0; for (const j of L) { x += P[j][0]; y += P[j][1]; z += P[j][2]; } const c = 1 / L.length; M.set(i, lerp3(P[i], [x * c, y * c, z * c], 0.55)); } for (const [i, p] of M) P[i] = p; }
      for (const i of S) want[i] = Math.max(mid.th[i] * 0.14, want[i] * 0.75); face(); yield; if (o.room) fit(); else for (let i = 0; i < n; i++) th[i] = want[i]; Q = skin();
    }
  }
  const v0 = bag.count; for (let s = 0; s < 2; s++) for (let i = 0; i < n; i++) { const j = (s * n + i) * 3; bag.v([Q[j], Q[j + 1], Q[j + 2]], mid.uv[i][0], mid.uv[i][1], mid.cu[i], th[i], mid.fx[i]); }
  for (let i = 0; i < T.length; i++) bag.I.push(T[i] + v0); return { normals: nr, th, rounds };
}

const RIMS = new Map();
/**
 * o: { waves (buckles along it), amount 0..1 (how much longer than its host it grew), seed, closed }. -> at(u) -> [ds, dn], u 0..1 along the host edge: how far the rim slid along the edge and stood off it, in
 * shares of the edge's own length. Both ends are held (closed: the ends meet). One grown line serves every edge that asks for the same numbers.
 */
export function grownRim(o) {
  const waves = Math.max(2, Math.min(26, Math.round(o.waves))), am = Math.round(cl(o.amount, 0, 1) * 20) / 20, seed = ((o.seed ?? 1) >>> 0) % 12, key = waves + '|' + am + '|' + seed; if (!(am > 0)) return () => [0, 0];
  let tab = RIMS.get(key);
  if (!tab) {
    const c = growCurve({ start: { shape: 'line', from: [-1, 0, 0], to: [1, 0, 0], count: waves * 2 + 1 }, growth: { map: 'uniform', noise: 0.75, noiseScale: 6 }, dials: { grow: 0.55, repel: 0.55, smooth: 0.45 }, steps: Math.round(26 + 74 * am), budget: { verts: 420 }, anchor: { where: 'ends' } }, { seed: seed + 1 });
    const P = c.positions, n = P.length / 3, L = [0], sc = 1 / Math.abs(P[(n - 1) * 3]); for (let i = 1; i < n; i++) L.push(L[i - 1] + Math.hypot(P[i * 3] - P[i * 3 - 3], P[i * 3 + 1] - P[i * 3 - 2]));
    tab = new Float32Array(513 * 2); for (let k = 0, i = 0; k <= 512; k++) { const at = (k / 512) * L[n - 1]; while (i < n - 2 && L[i + 1] < at) i++; const f = (at - L[i]) / (L[i + 1] - L[i] || 1), x = lerp(P[i * 3], P[i * 3 + 3], f) * sc, y = lerp(P[i * 3 + 1], P[i * 3 + 4], f) * sc; tab[k * 2] = (x + 1) / 2; tab[k * 2 + 1] = y / 2; }
    /* a fold may lean but not hang over its neighbour: between a straight host line and an overhanging rim the sheet would have to pass through itself. So the slide along the edge always advances (at least a third of an even step), and every line between host and rim stays a clean one */
    const lo = new Float64Array(513), hi = new Float64Array(513), st = 0.34 / 512; lo[0] = 0; for (let k = 1; k <= 512; k++) lo[k] = Math.max(tab[k * 2], lo[k - 1] + st); hi[512] = 1; for (let k = 511; k >= 0; k--) hi[k] = Math.min(tab[k * 2], hi[k + 1] - st);
    const at = (k) => (lo[k] + hi[k]) / 2, a0 = at(0), a1 = at(512); for (let k = 0; k <= 512; k++) tab[k * 2] = (at(k) - a0) / (a1 - a0) - k / 512;
    /* and no fold steeper than about 70 degrees or sharper than a seventh of its own length: a crease tighter than that is thinner than any sheet that could make it */
    { const D = new Float64Array(513), U = new Float64Array(513), X = (k) => tab[k * 2] + k / 512, G = 2.8; for (let k = 0; k <= 512; k++) D[k] = U[k] = tab[k * 2 + 1]; for (let k = 1; k <= 512; k++) { const s = G * (X(k) - X(k - 1)); D[k] = Math.min(D[k], D[k - 1] + s); U[k] = Math.max(U[k], U[k - 1] - s); } for (let k = 511; k >= 0; k--) { const s = G * (X(k + 1) - X(k)); D[k] = Math.min(D[k], D[k + 1] + s); U[k] = Math.max(U[k], U[k + 1] - s); }
      let V = D.map((x, k) => (x + U[k]) / 2); const w = Math.max(1, Math.round(512 / waves / 14)); for (let pass = 0; pass < 2; pass++) { const Q = new Float64Array(513); for (let k = 0; k <= 512; k++) { let s = 0, c = 0; for (let j = -w; j <= w; j++) { const i = k + j; if (i < 0 || i > 512) continue; s += V[i]; c++; } Q[k] = s / c; } V = Q; } for (let k = 0; k <= 512; k++) tab[k * 2 + 1] = V[k] - lerp(V[0], V[512], k / 512); }
    if (RIMS.size > 160) RIMS.delete(RIMS.keys().next().value); RIMS.set(key, tab);
  }
  return (u) => { const f = cl(u, 0, 1) * 512, i = Math.min(511, Math.floor(f)), k = f - i; return [lerp(tab[i * 2], tab[i * 2 + 2], k), lerp(tab[i * 2 + 1], tab[i * 2 + 3], k)]; };
}
export { TAU, cl, sm, norm, cross, dot, sub, add, mul, lerp3, perpTo, lerp, len3, rotAbout, noise3, rng };
