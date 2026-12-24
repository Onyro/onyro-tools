// living/plans/stem.js: PLAN "stem": a stem that branches, or does not. One skeleton, three ways to grow it: fork (dominance 0) the stem ends in a split and every branch splits again: corals, soft corals, antlers axis (dominance 1) one leading stem with side branches off it: sargassum, a sea pen's stalk, a spruce; in between, one child leads and its sisters fall behind fill (fill > 0) the branches grow toward free space: botany/colonize.js itself (Runions 2007) from this plan's own trunk: bushes, sea fans, crowns Branches steer away from each other while they grow, some stop early or break (irregular), radii follow the pipe law. Forks are welded with tip-heads.js forkSplit (the parent's own ring, no overlap); a side branch starts on its host's skin with a collar. creep > 0 lays the stem along the ground: a rhizome, a runner. Retires, once routed: stem(cx, K) -> sockets { foot, tip (one an end), rim (round every swollen tip), surface }
import { forkSplit } from '../../components/tip-heads.js';
import { colonize, pipeRadii } from '../../botany/colonize.js';
import { TAU, cl, sm, norm, cross, dot, sub, add, mul, lerp, lerp3, len3, perpTo, rotAbout, tube, tipPath, noise3, rng, footOf } from '../skin.js';
import { PART } from '../contract.js';

/** the skeleton: chains [{ pts: [[x,y,z]], kind: 'root' | 'fork' | 'side', parent, at (index in the parent), gen, kids, r: [m] }] */
export function* growSkeleton(cx, K) {
  const { R } = cx, H = K.size, G = K.forks, flat = K.flat, chains = [], NODES = [], down = cx.down ?? [0, -1, 0], ds = H / 42;
  const trunk = G > 0 && K.dominance < 0.5 ? H * K.splitAt : H;
  /* only what stands within reach, found by its cell, in the order it grew (a sum keeps its last digits): a bush of 400 branches asked every point about every other, minutes of it */
  const cell = Math.max(H * 1e-4, ((K.girth * H) / 2) * 0.75 * 3.2), CELLS = new Map(), keyOf = (x, y, z) => ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) | 0, note = (q) => { q.i = NODES.push(q) - 1; const k = keyOf(Math.floor(q.p[0] / cell), Math.floor(q.p[1] / cell), Math.floor(q.p[2] / cell)), l = CELLS.get(k); if (l) { if (l.length < (chains.length > 150 ? 12 : 96)) l.push(q); } else CELLS.set(k, [q]); };
  const around = (p, reach) => { const n = Math.ceil(reach / cell), a = Math.floor(p[0] / cell), b = Math.floor(p[1] / cell), c = Math.floor(p[2] / cell), out = [], seen = new Set(); for (let x = a - n; x <= a + n; x++) for (let y = b - n; y <= b + n; y++) for (let z = c - n; z <= c + n; z++) { const k = keyOf(x, y, z); if (seen.has(k)) continue; seen.add(k); const l = CELLS.get(k); if (l) for (const q of l) out.push(q); } return out.sort((s, t) => s.i - t.i); };
  const steer = (p, d, me, r) => { let a = [0, 0, 0]; const reach = r * 3.2; for (const q of around(p, reach)) { if (q.c === me.id || q.c === me.parent || me.sis === q.sis && q.k < 6) continue; const v = sub(p, q.p), l = len3(v); if (l < reach && l > 1e-6) a = add(a, mul(v, ((reach - l) / reach) / l)); } return len3(a) > 0 ? norm(add(d, mul(a, 0.55))) : d; };
  const grow = function* (o) {
    if (cx.due?.()) yield;
    const c = { id: chains.length, pts: [], dirs: [], kind: o.kind, parent: o.parent, at: o.at, gen: o.gen, kids: [], sis: o.sis, seed: R(), lead: o.lead }, n = Math.max(6, Math.min(48, Math.ceil(o.len / ds))), h = o.len / n, nk = R() * 50, wob = K.wander * 2.4, bax = norm(cross(o.dir, perpTo(o.dir))); chains.push(c);
    let p = o.from, d = o.first ?? o.dir; c.pts.push(p); c.dirs.push(d); const rr = (K.girth * H) / 2 * (0.75 ** o.gen);
    for (let i = 1; i <= n; i++) {
      const t = i / n; if (o.first && i < 4) d = norm(lerp3(o.first, o.dir, i / 4));
      d = rotAbout(d, o.gen ? bax : [0, 0, 1], ((K.bend * (o.gen ? 0.7 : 1) * o.turn) * (0.5 + t) + K.curl * 3 * t * t * o.turn) / n);
      d = add(d, mul(down, ((K.droop * (o.gen ? 1.5 : 0.8)) * (0.4 + t)) / n)); d = add(d, mul([noise3(nk + t * 2.6, 1.5, 0.5, 3) - 0.5, noise3(nk + t * 2.6, 7.5, 0.5, 5) - 0.5, noise3(nk + t * 2.6, 13.5, 0.5, 9) - 0.5], (wob * 5) / n));
      if (flat) d[2] *= 1 - flat * 0.6; d = norm(d); if (o.gen && i > 2) d = steer(p, d, c, rr);
      if (K.creep) { const y = (cx.ground?.(p[0] + d[0] * h, p[2] + d[2] * h) ?? 0) + rr * 0.35; p = [p[0] + d[0] * h, lerp(p[1] + d[1] * h, y, K.creep), p[2] + d[2] * h]; } else p = add(p, mul(d, h));
      if (flat) p[2] *= 1 - flat * 0.12; if (cx.floorAt && !K.creep) { const y = cx.floorAt.h0 + dot(p, cx.floorAt.up); const lie = rr * (o.gen ? 1.5 : 1.5 * sm((t - 0.15) / 0.3)); if (y < lie && (o.gen || t > 0.15)) { p = add(p, mul(cx.floorAt.up, lie - y)); d = norm(add(d, mul(cx.floorAt.up, 0.3))); } } c.pts.push(p); c.dirs.push(d);
    }
    for (let i = 0; i < c.pts.length; i++) note({ p: c.pts[i], c: c.id, sis: c.sis, k: i });
    if (o.gen >= G || c.stub) return c; const S = K.split, az0 = o.gen * 2.39996 + R() * TAU, sp = K.spread / 2;
    if (K.dominance >= 0.5) {   /* side branches off a leader, golden angle or two ranks */
      const m = Math.max(0, Math.round(S * (o.gen ? 0.55 : 1) * (1 + K.irregular * 1.3 * R.s()))); for (let k = 0; k < m; k++) { const t = lerp(o.gen ? 0.25 : K.splitAt, 0.93, (k + 0.5 + 0.35 * K.irregular * R.s()) / m), i = Math.max(1, Math.min(n - 1, Math.round(t * n))); if (R() < K.irregular * 0.18) continue; yield* side(c, i, flat > 0.5 ? (k & 1) * Math.PI + (R.s() * 0.25) : az0 + k * 2.39996 + R.s() * K.irregular, o.len * K.falloff * lerp(1, 0.35, t * K.taper) * R.v(K.irregular * 0.6), t); }
    } else {
      const e = c.pts[n], sis = chains.length, X = flat > 0.5 ? norm(sub([1, 0, 0], mul(d, d[0]))) : perpTo(d), Y = cross(d, X); c.fork = true;
      for (let k = 0; k < S; k++) { const a = flat > 0.5 && S === 2 ? k * Math.PI + R.s() * 0.2 : az0 + (k / S) * TAU + R.s() * 0.35 * K.irregular, out = norm(add(mul(X, Math.cos(a)), mul(Y, Math.sin(a)))), lead = k === 0 ? 1 - K.dominance * 1.2 : 1 + K.dominance * 0.5, ang = sp * lead * R.v(K.irregular * 0.7), dir = norm(add(mul(d, Math.cos(ang)), mul(out, Math.sin(ang)))), stub = o.gen >= 1 && R() < K.irregular * 0.25;
        const kid = yield* grow({ from: e, dir, first: d, len: (H - trunk) * (1 - K.falloff) / (1 - K.falloff ** G || 1) * K.falloff ** o.gen * (k === 0 ? 1 + 0.4 * K.dominance : 1 - 0.3 * K.dominance) * R.v(K.irregular * 0.5) * (stub ? 0.4 : 1), gen: stub ? G : o.gen + 1, kind: 'fork', parent: c.id, at: n, turn: R() < 0.5 ? -1 : 1, sis, lead: k === 0 }); kid.out = out; kid.stub = stub; c.kids.push(kid.id); }
    }
    return c;
  };
  const side = function* (c, i, a, len, t) { const d = c.dirs[i], X = flat > 0.5 ? norm(sub([1, 0, 0], mul(d, d[0]))) : perpTo(d), Y = cross(d, X), out = add(mul(X, Math.cos(a)), mul(Y, Math.sin(a))), ang = K.spread * lerp(1.1, 0.65, t) * R.v(K.irregular * 0.3), k = yield* grow({ from: c.pts[i], dir: norm(add(mul(d, Math.cos(ang)), mul(out, Math.sin(ang)))), len, gen: c.gen + 1, kind: 'side', parent: c.id, at: i, turn: -1, sis: -c.id - 2 }); c.kids.push(k.id); };
  yield* grow({ from: [0, 0, 0], dir: norm([Math.sin(K.lean), Math.cos(K.lean), 0]), len: trunk, gen: 0, kind: 'root', parent: -1, at: 0, turn: 1, sis: -1 });
  if (K.fill > 0) fillSpace(cx, K, chains);
  radiiOf(K, chains, R); return chains;
}
/** the free space above the trunk filled by space colonisation: attractors in an envelope pull branches toward them (flat: a sheet across the current, a sea fan) */
function fillSpace(cx, K, chains) {
  const H = K.size, W = H * 0.5 * cl(K.fill, 0.1, 1.6), stems = chains.map((c) => ({ id: c.id, level: c.gen, parent: null, pts: c.pts.map((p) => [...p, 0.01]) })), top = chains[0].pts[chains[0].pts.length - 1], D = H * 0.022, r = rng(Math.floor(cx.R() * 1e6)), f = 1 - 0.94 * K.flat;
  const env = { c: [top[0] * 0.6, H * 0.6, top[2] * 0.6], rx: W, ry: H * 0.42, rz: Math.max(W * f, H * 0.012), kind: 'ellipsoid' }; const quick = cx.lod.draft ? 0.25 : 1; cx.due?.(); colonize({ stems }, env, { n: Math.round(quick * (140 + 420 * Math.min(1, K.fill) * (K.flat > 0.5 ? 0.6 : 1))), dI: H * 0.16, dK: H * (0.075 - 0.03 * cl(K.split / 8, 0, 1)), D, maxIter: cx.lod.draft ? 30 : 70, level: 1, fromLevel: 0, shell: 0.5, maxNodes: cx.lod.draft ? 300 : 1500, tropism: [0, 0.12 - 0.3 * K.droop, 0] }, r);
  pipeRadii({ stems }, 0.01, 2.2, 0, 0);
  for (const s of stems) if (s.colonized) { const c = { id: chains.length, pts: s.pts.map((q) => [q[0], q[1], q[2]]), kind: 'side', parent: s.pstem, at: s.attachK, gen: chains[s.pstem].gen + 1, kids: [], seed: cx.R() }; c.dirs = c.pts.map((_, i) => norm(sub(c.pts[Math.min(c.pts.length - 1, i + 1)], c.pts[Math.max(0, i - 1)]))); chains[s.pstem].kids.push(c.id); chains.push(c); }
}
/** the pipe law (r^p adds up at a join), then scaled so the foot has the girth the knob asks; taper sets how much a stem thins on its own */
function radiiOf(K, chains, R) {
  const p = lerp(3.4, 1.9, K.taper);
  for (let i = chains.length - 1; i >= 0; i--) {
    const c = chains[i], n = c.pts.length, ends = c.fork ? c.kids.map((k) => chains[k]) : [], r1 = ends.length ? ends.reduce((s, k) => s + k.r[0] ** p, 0) ** (1 / p) : 1 * R.v(K.irregular * 0.3), own = lerp(1.03, 1.9, K.taper), r = new Array(n);
    let acc = r1 ** p; for (let k = n - 1; k >= 0; k--) { for (const s of c.fork ? [] : c.kids) if (chains[s].at === k) acc += (chains[s].r[0] * 0.8) ** p; r[k] = acc ** (1 / p) * lerp(own, 1, k / (n - 1)); } c.r = r;
  }
  const f = (K.girth * K.size) / 2 / chains[0].r[0]; for (const c of chains) for (let k = 0; k < c.r.length; k++) c.r[k] = Math.max(c.r[k] * f, K.size * 0.0011);
}

/* the lines do not change while a level looks for its detail: they are grown once a level (memo, grow.js) and copied, for the tries after change their radii */
function* linesOf(cx, K) {
  if (!cx.memo) return yield* growSkeleton(cx, K); const copy = (C) => C.map((c) => ({ ...c, r: c.r.slice(), kids: c.kids.slice() })), k = JSON.stringify([cx.R.seed, cx.R.count(), cx.down, cx.floorAt, !!cx.lod.draft, { ...K, guests: 0, paint: 0, paintHold: 0, paintArm: 0, paintFloat: 0, like: 0 }]), had = cx.ground && K.creep ? null : cx.memo.get(k); if (had) { cx.R.skip(had.n); return copy(had.C); }
  const n0 = cx.R.count(), C = yield* growSkeleton(cx, K); if (C.length > 24 && cx.memo.size < 400) cx.memo.set(k, { C: copy(C), n: cx.R.count() - n0 }); return C;
}
export function* stem(cx, K) {
  const { bag, lod, R } = cx, H = K.size, chains = yield* linesOf(cx, K), socks = { foot: [{ role: 'foot', p: [0, 0, 0], n: [0, 1, 0], t: [0, 0, 1], r: chains[0].r[0], fx: 0, cu: 0 }], tip: [], rim: [], surface: null }; if (cx.due?.()) yield;
  const reach = chains.reduce((far, c) => { c.s0 = c.parent < 0 ? 0 : chains[c.parent].s0 + (chains[c.parent].L * c.at) / (chains[c.parent].pts.length - 1); c.L = c.pts.reduce((s, q, i) => s + (i ? len3(sub(q, c.pts[i - 1])) : 0), 0); return Math.max(far, c.s0 + c.L); }, 0);
  const fx = (s) => (K.creep ? 0 : K.flex * H * 0.6 * (s / reach) ** 1.7), rings = [], nRib = Math.round(K.ribs), kk = R() * 40, SN = Math.floor(kk * 5), lv = lod.level;
  const B = { v: (p, t, g, j, sides) => bag.v(p, 0.5, 0, B.cu, B.th, B.fx), at: (i) => bag.at(i), cu: 0, th: 0, fx: 0 };
  if (K.hold === 'disc' && !K.creep) { const c = chains[0], r0 = c.r[0]; let s = 0; for (let i = 0; i < c.r.length; i++) { if (i) s += len3(sub(c.pts[i], c.pts[i - 1])); c.r[i] *= 1 + 0.45 * Math.exp(-s / (r0 * 0.9)); } }   /* the body itself spreads where it meets its hold */
  const guest = K.creep ? null : cx.guest, rl = chains[0].r[0], fk = guest ? footOf(guest, rl) : 0, ends = guest && guest.role !== 'surface' && guest.role !== 'inside'; if (guest) { const c = chains[0]; let s = 0; for (let i = 0; i < c.r.length; i++) { if (i) s += len3(sub(c.pts[i], c.pts[i - 1])); if (ends) c.r[i] *= 1 + fk * Math.exp(-s / (rl * 2.2)); else if (s < rl * 3) c.r[i] *= 1 + 0.25 * fk * Math.exp(-s / rl); } socks.base = Object.assign([], { r: rl * (1 + fk), spread: ends ? 0 : fk * 0.75 }); }
  for (const c of chains) {
    if (cx.due?.()) yield; const n = c.pts.length, gScale = c.r[0]; if (c.kind === 'side' && gScale + (K.fur ?? 0) * 2 < lod.tol * 0.22) { c.gone = true; continue; } if (c.parent >= 0 && chains[c.parent].gone) { c.gone = true; continue; }
    let path = c.pts.map((p, i) => ({ p, r: c.r[i] + (K.fur ?? 0), cu: K.creep ? 0.3 : cl((c.s0 + (c.L * i) / (n - 1)) / reach, 0, 1), fx: fx(c.s0 + (c.L * i) / (n - 1)) })); const end = !c.fork;
    /* a fork as fat as its branches are long has no room for a weld to turn in: the stem ends in a knuckle and the branches leave it whole */
    c.knuckle = c.fork && c.kids.some((k) => c.r[n - 1] > chains[k].L * 0.26); if (c.knuckle) path = tipPath(path, 'blunt', 1, 0, path[path.length - 1].cu);
    if (end) path = tipPath(path, c.stub ? 'blunt' : K.tip, K.tipSize, K.tipFur);
    const ribN = nRib && lv < 3 ? Math.max(3, Math.round(nRib * (gScale / chains[0].r[0]) ** 0.5)) : 0, section = (ribN && K.ribDepth > 0) || K.lumps > 0.01 ? (th, t, q) => { const x = Math.cos(th) * 1.3, y = Math.sin(th) * 1.3; return 1 + (ribN ? K.ribDepth * Math.cos(ribN * (th + K.twist * t * 2 + 0.5 * (noise3(x + 5, y + 5, t * 3 + c.seed * 30, SN) - 0.5))) * sm(t / 0.1) : 0) + (lv < 3 ? K.lumps * (noise3(x + q.p[0] / q.r * 0.7 + kk, y + q.p[1] / q.r * 0.7, q.p[2] / q.r * 0.7, SN) - 0.5) * 0.9 : 0); } : null;
    const o = { lod, section, maxStep: section && lv < 3 ? Math.max(gScale * [1.1, 1.7, 4][lv], c.L / [70, 36, 10][lv]) : Infinity, minRows: K.flex > 0.15 ? [12, 8, 4, 3][lv] : undefined, sides: Math.max(lod.sides(gScale * 1.05), ribN && K.ribDepth > 0 ? Math.min([72, 40, 14][lv], ribN * [5, 3, 1.5][lv]) | 0 : 0) };
    bag.begin(c.gen === 0 ? (cx.part ?? PART.stem) : (cx.part ?? PART.branch), c.seed, cx.paint, 'tube');
    if (c.kind === 'fork' && chains[c.parent].knuckle) { o.start = 'cap'; }
    else if (c.kind === 'fork' && rings[c.parent]) {
      const P = rings[c.parent], par = chains[c.parent]; if (!P.split) { const pq = P.path[P.path.length - 1]; B.cu = pq.cu; B.th = 2 * pq.r; B.fx = pq.fx; P.split = forkSplit(B, P.ids, pq.p, P.f.T, P.f.X, P.f.Y, par.kids.filter((k) => chains[k].kind === 'fork').map((k) => ({ out: chains[k].out, tag: k })), pq.r, 0, 0); }
      const D = P.split.find((q) => q.tag === c.id), ce = mul(D.pos.reduce((s, q) => add(s, q), [0, 0, 0]), 1 / D.pos.length), sh = sub(ce, path[0].p), bl = Math.max(gScale * 2.2, c.L * 0.08); let acc = 0, prev = path[0].p;
      path = path.map((q) => { acc += len3(sub(q.p, prev)); prev = q.p; return { ...q, p: add(q.p, mul(sh, 1 - sm(acc / (bl * 2.5)))) }; }); o.start = { ids: D.ids, pos: D.pos, blend: bl }; o.side0 = P.f.X;
    } else if (c.kind === 'side' && c.parent >= 0) {   /* a collar on the host's skin: the ring where this branch leaves its parent's cylinder, a little under the surface */
      const par = chains[c.parent], a = par.pts[c.at], T = par.dirs[c.at], Rp = par.r[c.at], d = norm(sub(path[Math.min(3, path.length - 1)].p, path[0].p)), X = norm(cross(d, Math.abs(dot(T, d)) > 0.98 ? perpTo(d) : T)), Y = cross(d, X), M = o.sides, dp = sub(d, mul(T, dot(d, T))), dd = dot(dp, dp), ids = [], pos = [];
      for (let j = 0; j < M; j++) { const th = (TAU * j) / M, q = add(mul(X, Math.cos(th) * gScale * 1.45), mul(Y, Math.sin(th) * gScale * 1.45)), qp = sub(q, mul(T, dot(q, T))), b = dot(qp, dp), cc = dot(qp, qp) - (Rp * 0.93) ** 2, disc = b * b - dd * cc, s = dd > 1e-4 && disc > 0 ? cl((-b + Math.sqrt(disc)) / dd, 0, Rp * 3) : 0; const pt = add(a, add(q, mul(d, s))); pos.push(pt); ids.push(bag.v(pt, 1 - Math.abs((2 * j) / M - 1), 0, path[0].cu, 2 * gScale, path[0].fx)); }
      const cen = mul(pos.reduce((s, q) => add(s, q), [0, 0, 0]), 1 / M), off = dot(sub(cen, path[0].p), d); let acc = 0; const cut = []; for (let i = 0; i < path.length; i++) { if (i) acc += len3(sub(path[i].p, path[i - 1].p)); if (acc > off * 1.02 + gScale * 0.2) cut.push(path[i]); }
      if (cut.length < 3) { bag.pieces.pop(); bag.cur = null; c.gone = true; continue; } path = [{ ...cut[0], p: cen }, ...cut]; o.start = { ids, pos, blend: gScale * 1.3 }; o.side0 = X;
    }
    if (c.fork && !c.knuckle) o.end = 'open'; const res = tube(bag, path, o); bag.end();
    if (guest && c.parent < 0) { const h = rl * (1 + fk) * 1.5, P0 = path[0].p, seen = bag.pieces[bag.pieces.length - 1]; for (let v = seen.v0; v < seen.v1; v++) { const p = bag.at(v), y = dot(sub(p, P0), c.dirs[0]); if (y < h) socks.base.push({ i: v, d: sub(sub(p, P0), mul(c.dirs[0], y)), w: (1 - Math.max(0, y) / h) ** 2 }); } }
    const li = res.rows.length - 1; rings[c.id] = { ids: res.rows[li], f: res.frames[res.kept[li]], path };
    if (end) { const e = path[path.length - 1], f = res.frames[res.frames.length - 1]; const rm = path.slice(-9).reduce((m, q) => Math.max(m, q.r), 0), s = { role: 'tip', p: e.p, n: f.T, t: f.X, r: rm, fx: e.fx, cu: 1, chain: c.id, core: sub(e.p, mul(f.T, rm)) }; socks.tip.push(s); }
  }
  /* round a swollen end: places on the bulb's shoulder, in as many groups as `groups` asks (bull kelp's blades leave its float in a few tufts) */
  socks.rimAt = (n, ph = 0, o = {}) => { const out = [], tips = socks.tip; for (let i = 0; i < n; i++) { const t = tips[i % tips.length], g = o.groups ?? 0, k = Math.floor(i / tips.length), nn = Math.ceil(n / tips.length), a = ph + (g ? Math.floor((k * g) / nn) * (TAU / g) + (R.s() * 0.9) / g : k * 2.39996 + R.s() * 0.25), pol = (o.polar ?? 0.75) * (g ? 1 : Math.sqrt((k + 0.5) / nn)), X = t.t, Y = cross(t.n, X), dir = norm(add(mul(t.n, Math.cos(pol)), mul(add(mul(X, Math.cos(a)), mul(Y, Math.sin(a))), Math.sin(pol)))); out.push({ role: 'rim', p: add(t.core, mul(dir, t.r * 0.93)), n: dir, t: norm(cross(dir, t.n)), out: dir, up: t.n, r: t.r * 0.2, fx: t.fx, cu: 1 }); } return out; };
  /** places along the branches: 'spiral' (golden angle), 'bilateral' (two ranks), 'none' (scattered); only: 'ends' the outer branches, 'all' */
  socks.surface = (n, o = {}) => {
    const live = chains.filter((c) => !c.gone && (o.only !== 'ends' || !c.fork) && (o.minGen == null || c.gen >= o.minGen)), W = live.map((c) => c.L * (o.byArea ? c.r[0] : 1)), tot = W.reduce((a, b) => a + b, 0), out = []; if (!live.length) return out;
    for (let i = 0; i < n; i++) {
      let u = o.place === 'none' ? R() : (i + 0.5) / n, k = 0, at = u * tot; if (o.place === 'bilateral') at = ((i >> 1) + 0.5) / Math.ceil(n / 2) * tot; while (k < live.length - 1 && at > W[k]) { at -= W[k]; k++; }
      const c = live[k], t = lerp(o.from ?? 0.1, o.to ?? 0.97, at / W[k]), f = t * (c.pts.length - 1), j = Math.min(c.pts.length - 2, Math.floor(f)), p = lerp3(c.pts[j], c.pts[j + 1], f - j), T = c.dirs[j], r = lerp(c.r[j], c.r[j + 1], f - j), X = K.creep ? norm(cross(T, [0, 1, 0])) : K.flat > 0.5 || o.place === 'bilateral' ? norm(sub([1, 0, 0], mul(T, T[0]))) : perpTo(T), Y = cross(T, X), a = K.creep ? (o.place === 'none' ? R() * Math.PI : -Math.PI / 2 + (i & 1 ? 1 : -1) * (Math.PI / 2 - Math.abs(o.fold ?? 1)) * R.v(0.4)) : o.place === 'bilateral' ? (i & 1) * Math.PI + (o.fold ?? 0) * (i & 1 ? -1 : 1) + R.s() * 0.12 * K.irregular : o.place === 'none' ? R() * TAU : i * 2.39996 + R.s() * K.irregular, d = add(mul(X, Math.cos(a)), mul(Y, Math.sin(a)));
      out.push({ role: 'surface', p: add(p, mul(d, r * 0.9)), n: d, t: T, axis: T, r, fx: fx(c.s0 + c.L * t), cu: t, s: t, across: cross(T, d), onto: (x, y) => { const g = cl(t + y / c.L, 0, 1) * (c.pts.length - 1), q = Math.min(c.pts.length - 2, Math.floor(g)), b = x / r, e = add(mul(d, Math.cos(b)), mul(cross(T, d), Math.sin(b))); return { p: add(lerp3(c.pts[q], c.pts[q + 1], g - q), mul(e, lerp(c.r[q], c.r[q + 1], g - q))), nn: e }; } });
    }
    return out;
  };
  socks.chains = chains; return socks;
}
