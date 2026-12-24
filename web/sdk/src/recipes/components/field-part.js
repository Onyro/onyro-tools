// field-part.js: the component graph's `field` op: a list of SOURCES (fluted lathes, copies to points, shortest-path networks) melted into one smooth surface by field-ops.js and written into the graph's Part, so a member is data like every other component (index.js) and the skin shader draws it (skin.js: florets, pores, warm by u). { id, op: 'field', material, cells (across the largest side; lod 1 and 2 take 0.55 and 0.32 of it), blend (m), dilate (m), smooth, fine (m: lines thinner than this are drawn as tubes, not melted), sources: [ { kind: 'lathe', id, profile ([[t, r (m)],...] or a curve knob), height, y0, at [x, z], flutes, fluteDepth, fluteSharp, fluteSpan, fluteJitter, twist, bend, bendDir, u, v [foot, top] }, { kind: 'copies', on (a lathe's id: points over its surface) | at [x, y, z] (one root ball), count, span [t0, t1], r, tint, levels: [{ count, cone, size, sizeJitter, out, tint, tintJitter, turnJitter, stem, keep },...], depth (how many levels of the list to use), v0 }, { kind: 'network', roots [[x, y, z],...], crown { c [x, y, z], rx, ry, rz, shape: 'fan' | 'dome' | 'ball', count, open (deg: trunks { count, split, spread, lean, jitter, head } (many trunks from one base), bouquet { stems, focal, bind, reach, form 0..3, twist, spread, filler, lines, skirt, rStem, base } (the hand-tied bouquet: field-ops.js bouquetNet), web { reaches, links, from }, crust { count, r, length, around, lift, bias, maxOrder, florets, tint, v } (lines grown on the trunk), fans { count, size, open, strands,... } (webbed fan heads on the tips, written to the part's `materials.fans` slot: thin network lines are continuous tubes (netTubes) and merge { reach, min } melts only the densest ones into the field; fan heads are plain tube veins with a field rim (fanHead: rimFrom, dense, beads, web, cells, blend, dilate, webR, tipTaper) Every number may be an expression over the knobs (index.js num). Writes uv = (u: the warm share, v: the depth share, foot 0.. finest 1) and shade (1 open.. 0 in a crevice).
import * as F from './field-ops.js';
import { h3 } from './organic.js';
import { colonize } from '../botany/colonize.js';
import { faceTol, FACES, simplifyMesh } from './simplify.js';

const CACHE = new Map(), CACHE_MAX = 24;
/*
 * THE BILL: while fieldBill(obj) is set, fieldInto adds each kind's triangles to obj (field: the melted body; lines: plain tubes; fanVeins, fanRim, fanRibs,
 * fanMembrane: the fan heads; sway: the floating tendrils), so a tool can say where a tree's faces go. fieldBill(null) stops it.
 */
let BILL = null;
export const fieldBill = (o) => { BILL = o; };
const billAdd = (k, n) => { if (BILL && n) BILL[k] = (BILL[k] ?? 0) + n; };
/** the mesh of a field part for these resolved sources (cached by their JSON: a patch of copies of one species builds it once) */
export function fieldMeshOf(R, lod = 0, res = lod) {   /* res: the field's resolution tier alone (the playground's faithful coarse pass: every crust line, tuft and tendril kept, a coarser melt) */
  const key = JSON.stringify(R) + '|' + lod + '|' + res + '|' + FACES.reduce; if (CACHE.has(key)) return CACHE.get(key);
  const q = [1, 0.5, 0.3, 0.2][res] ?? 1, prims = [], thin = [], lines = [], lathes = {}, fine = R.fine ?? 0, fans = [], sway = [];
  for (const s of R.sources) {
    // a fan head alone (the fan sheet, the beaded rim), standing on its stem at `at`
    if (s.kind === 'fan') { fans.push(...fansOf({ heads: [{ p: s.at ?? [0, 0, 0], dir: s.dir ?? [0, 1, 0], size: 1 }] }, { seed: s.seed, fans: { variants: 1, sizeJitter: 0, ...s } }, lod)); continue; }
    if (s.kind === 'lathe') { const L = F.lathe(s); lathes[s.id ?? 'lathe'] = L; prims.push(L); continue; }
    if (s.kind === 'copies') {
      const L = s.on ? lathes[s.on] : null, roots = L ? F.latheSurface(L, s.count ?? 10, s.seed ?? 1, s.span ?? [0.1, 1]).map((p) => ({ p: p.p, n: p.n, r: s.r ?? 0.05, tint: s.tint ?? 0.5 }))
        : [{ p: s.at ?? [0, 0, 0], n: s.n ?? [0, 1, 0], r: s.r ?? 0.2, tint: s.tint ?? 0.5 }];
      const levels = (s.levels ?? []).slice(0, Math.max(0, Math.round(s.depth ?? 3) - (L ? 1 : 0))), cp = F.copyToPoints(roots, levels, s.seed ?? 1);
      prims.push(...F.copiesToPrims(cp, { skipRoots: !L && s.skipRoot !== false, depths: Math.max(1, levels.length), v0: s.v0 ?? 0.55 })); continue;
    }
    if (s.kind === 'network') {
      const net = networkOf(s, lod), sp = s.sweep ?? {}, sw = F.sweepDepth(net, sp);
      // a hop thinner than `fine` is a plain tube along its chain (netTubes: shared joints, fine tips), unless it sits where the network is densest (s.merge { reach, min }: mergeDense), where the field melts it with its neighbours; thicker hops (the trunk and limbs, with their crust) are the field's
      const dense = s.merge ? F.mergeDense(sw, s.merge).dense : null, lineI = new Set();
      sw.forEach((c, k) => { if (Math.max(c.ra, c.rb) >= fine || (dense && dense[k])) prims.push(c); else if (c.i != null) lineI.add(c.i); else thin.push(c); });
      if (lineI.size) { const u0 = sp.u0 ?? 0.2, u1 = sp.u1 ?? 0.8, uc = sp.uCurve ?? 1.5; lines.push(F.netTubes(net, { tol: faceTol(lod), rad: F.pipeRadius(net, sp), keep: (i) => lineI.has(i), sides: lod ? 4 : 5, u: (i) => lerp(u0, u1, Math.pow(net.order[i], uc)), v: (i) => net.order[i], shade: () => 0.85 })); }
      // a crust of lines grown on the trunk and limbs, melted into them by the same field
      if (s.crust && (s.crust.count ?? 0) > 0) prims.push(...F.crustOn(sw, { ...s.crust, seed: (s.seed ?? 1) + 41, count: Math.round(s.crust.count * ([1, 0.5, 0.25, 0.15][lod] ?? 1)) }));
      // tufts of fibres grown out of the trunk and limbs, plain tubes, only each tuft's foot melted into the field
      if (s.tufts && (s.tufts.count ?? 0) > 0) { const T = F.tuftsOn(sw, { ...s.tufts, seed: (s.seed ?? 1) + 53, count: Math.round(s.tufts.count * ([1, 0.5, 0.25, 0.15][lod] ?? 1)) }); prims.push(...T.prims); if (T.net) lines.push(F.netTubes(T.net, { tol: faceTol(lod), stray: 1.5, rad: T.net.rad, sides: 3, u: (i) => T.net.u[i], v: (i) => T.net.order[i], shade: () => 0.8 })); }
      // long single fibres out of the surface, rising against their weight (rise), meandering (wander); drawn in their own slot (`materials.sway`), whose shader sways them slowly, heavily damped (skin.js sway); v runs 0 at the root.. 1 at the tip
      if (s.tendrils && (s.tendrils.count ?? 0) > 0) { const T = F.tuftsOn(sw, { fibres: 1, base: 1.4, along: true, ...s.tendrils, seed: (s.seed ?? 1) + 67, count: Math.round(s.tendrils.count * ([1, 0.6, 0.35, 0.2][lod] ?? 1)) }); prims.push(...T.prims); if (T.net) sway.push(F.netTubes(T.net, { tol: faceTol(lod), stray: 1, rad: T.net.rad, sides: 3, u: (i) => T.net.u[i], v: (i) => T.net.order[i], shade: () => 0.85 })); }
      // webbed fan heads on the crown's tips (their own finer field, then placed)
      if (s.fans && (s.fans.count ?? 0) > 0) fans.push(...fansOf(net, s, lod));
      // buds: copies to points on the tips (the same for-each op as the florets), so a crown's ends turn granular
      if (s.buds && (s.buds.r ?? 0) > 0) {
        const u1 = s.sweep?.u1 ?? 0.8, roots = [], only = net.filler ? new Set(net.filler) : null; net.isTip.forEach((t, i) => { if (!t || i >= (net.crownEnd ?? Infinity) || (only && !only.has(i)) || h3(s.seed ?? 1, i, 31) > (s.buds.share ?? 1)) return; const p = net.pts[i], q = net.pts[net.parent[i]] ?? p; roots.push({ p, n: [p[0] - q[0], p[1] - q[1] + 1e-3, p[2] - q[2]], r: s.buds.r * (0.6 + 0.8 * h3(s.seed ?? 1, i, 32)), tint: u1 }); });
        const levels = (s.buds.levels ?? []).slice(0, Math.max(0, Math.round(s.buds.depth ?? 1) - 1)), cp = F.copyToPoints(roots, levels, (s.seed ?? 1) + 17);
        prims.push(...F.copiesToPrims(cp, { skipRoots: false, depths: Math.max(1, levels.length), v0: 0.85 }));
      }
      continue;
    }
    throw new Error('field: unknown source ' + s.kind);
  }
  const m = F.fieldMesh(prims, { cells: Math.max(12, Math.round((R.cells ?? 96) * q)), blend: R.blend ?? 0.015, dilate: R.dilate ?? 0, smooth: res ? Math.min(1, R.smooth ?? 0) : R.smooth ?? 0, simplify: faceTol(Math.max(lod, res)) }), t = thin.length || lines.length ? F.joinMeshes([thin.length ? F.tubesMesh(thin, { sides: lod ? 3 : 5, tol: faceTol(lod) }) : null, ...lines]) : null;
  const swayM = sway.length ? F.joinMeshes(sway) : null;
  const out = { field: m, tubes: t, fans, sway: swayM, tris: m.tris + (t?.tris ?? 0) + fans.reduce((a, f) => a + f.tris, 0) + (swayM?.tris ?? 0), ms: m.ms };
  CACHE.set(key, out); if (CACHE.size > CACHE_MAX) CACHE.delete(CACHE.keys().next().value);
  return out;
}
/** the network source's points: roots, a trunk column of fill points, targets in the crown's shape; then shortest paths, bend and the tip web */
/*
 * ROUND 6, THE CORAL TREE: a real tree's branching from the botany recipe's own skeleton (botany/colonize.js, space colonisation; reused,
 * not rewritten: a leaning, curving trunk, then attractors in a dome crown pull branch chains out of its upper part until the crown is full; the chains become one network
 * (pts, parent) the field ops sweep, fork finer and melt like any other. t: { height (m, the trunk's top), lean (m), curve (m: the S in the trunk), crown { rx, ry, rz, kind ('umbrella':
 * a dome), n (attractors), D (step, m), dI, dK }, seed } -> net
 */
export function treeNet(t, seed = 1) {
  const H = t.height ?? 1.4, lean = t.lean ?? 0.4, cu = t.curve ?? 0.12, K = 14, cr = t.crown ?? {}, trunk = [];
  let s0 = seed >>> 0; const rng = () => ((s0 = (s0 * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let k = 0; k <= K; k++) { const f = k / K, x = lean * f * f + Math.sin(f * Math.PI) * cu, z = Math.sin(f * Math.PI * 2) * cu * 0.4; trunk.push([x, H * f, z, 0.01]); }
  const dirs = trunk.map((_, i) => { const a = trunk[Math.max(0, i - 1)], b = trunk[Math.min(K, i + 1)], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1; return d.map((v) => v / l); });
  const skel = { stems: [{ level: 0, id: 0, pts: trunk, dirs, rights: dirs.map(() => [1, 0, 0]), len: H, r0: 0.01 }] };
  const ry = cr.ry ?? H * 0.45, env = { c: [lean + (cr.dx ?? 0), H + ry * (cr.up ?? 0.35), cr.dz ?? 0], rx: cr.rx ?? H * 0.75, ry, rz: cr.rz ?? H * 0.7, kind: cr.kind ?? 'umbrella' }, D = cr.D ?? 0.045;
  colonize(skel, env, { n: Math.round((cr.n ?? 1400) * ([1, 0.6, 0.35, 0.25][t.lod ?? 0] ?? 1)), D, dI: cr.dI ?? D * 9, dK: cr.dK ?? D * 1.6, tropism: [0, 0.04, 0], level: 1, fromLevel: 0, maxIter: cr.maxIter ?? 90, shell: cr.shell ?? 0.7, maxNodes: cr.maxNodes ?? 9000 }, rng);
  const pts = [], parent = [], at = new Map(), idOf = (st, k) => at.get(st + ':' + k);
  for (const st of skel.stems) st.pts.forEach((p, k) => {
    if (k === 0 && st.colonized) { at.set(st.id + ':0', idOf(st.pstem, st.attachK)); return; }
    pts.push([p[0], p[1], p[2]]); parent.push(k === 0 ? -1 : idOf(st.id, k - 1)); at.set(st.id + ':' + k, pts.length - 1);
  });
  // the depth share (0 at the root .. 1 at the farthest tip), along the paths
  const dist = new Float64Array(pts.length); let mx = 1e-9; for (let i = 1; i < pts.length; i++) { const p = parent[i]; dist[i] = dist[p] + Math.hypot(pts[i][0] - pts[p][0], pts[i][1] - pts[p][1], pts[i][2] - pts[p][2]); mx = Math.max(mx, dist[i]); }
  const order = Array.from(dist, (d) => d / mx), { tips, kids } = F.retip(parent), isTip = Array.from(kids, (c, i) => (c === 0 && parent[i] >= 0 ? 1 : 0));
  return { pts, parent, tips, order, hops: order.map((x) => Math.round(x * 40)), isTip, extra: [], crownEnd: pts.length };
}
export function networkOf(s, lod = 0) {
  if (s.tree && (s.tree.height ?? 0) > 0) { let net = treeNet({ ...s.tree, lod }, (s.seed ?? 1) + 29); if (s.bend) net = F.bendNetwork(net, { ...s.bend, seed: (s.seed ?? 1) + 3 }); if (s.fork) net = F.forkTips(net, { ...s.fork, seed: (s.seed ?? 1) + 5 }); if (s.smooth) net = F.smoothNetwork(net, s.smooth); return net; }
  if (s.bouquet && (s.bouquet.stems ?? 0) > 0) { let net = F.bouquetNet({ ...s.bouquet, seed: (s.seed ?? 1) + 13 }); if (s.web) net = F.webNetwork(net, s.web); return net; }
  const seed = s.seed ?? 1, cr = s.crown ?? {}, c = cr.c ?? [0, 2, 0], rx = cr.rx ?? 1, ry = cr.ry ?? 0.6, rz = cr.rz ?? 0.3, n = Math.round(cr.count ?? 500), open = (cr.open ?? 160) * Math.PI / 180, roots = s.roots ?? [[0, 0, 0]];
  const tg = [];
  // the crown's targets round a centre; the fan shape opens across `spin`
  const crownPts = (cc, rx, ry, rz, m, sd, spin = 0) => {
    const cs = Math.cos(spin), sn = Math.sin(spin), put = (x, y, z) => tg.push([cc[0] + x * cs - z * sn, cc[1] + y, cc[2] + x * sn + z * cs]);
    for (let i = 0; i < m; i++) {
      const a = h3(sd, i, 1), b = h3(sd, i, 2), e = h3(sd, i, 3);
      if (cr.shape === 'fan') { const th = (a - 0.5) * open, rr = Math.sqrt(0.15 + 0.85 * b); put(Math.sin(th) * rr * rx, (Math.cos(th) * rr - 0.35) * ry * 1.4, (e - 0.5) * 2 * rz * (0.4 + 0.6 * rr)); }
      else { const u = a * 2 - 1, ph = b * Math.PI * 2, rr = Math.cbrt(0.2 + 0.8 * e), sq = Math.sqrt(1 - u * u), y = cr.shape === 'dome' ? Math.abs(u) : u; put(sq * Math.cos(ph) * rr * rx, y * rr * ry, sq * Math.sin(ph) * rr * rz); }
    }
  };
  const fl = s.fill ?? {}, fn = Math.round(fl.count ?? 30), top = fl.top ?? c[1] - ry * 0.4, fr = fl.r ?? 0.12, r0 = roots[0], T = Math.max(1, Math.round(s.trunks?.count ?? 1));
  if (T < 2) {
    crownPts(c, rx, ry, rz, n, seed);
    for (let i = 0; i < fn; i++) { const t = (i + h3(seed, i, 7)) / fn, w = fr * (0.3 + t); tg.push([lerp(r0[0], c[0], t) + (h3(seed, i, 8) - 0.5) * w, lerp(r0[1], top, t), lerp(r0[2], c[2], t) + (h3(seed, i, 9) - 0.5) * w]); }
  } else {
    // ROUND 3, MANY TRUNKS: one base, T trunks rising apart from a split height, each with its own head; per-trunk lean and height jitter; the shortest paths share the column below the split, and the field melts the join into one grown base
    const tr = s.trunks, split = tr.split ?? c[1] * 0.25, spread = (tr.spread ?? 24) * Math.PI / 180, lj = tr.lean ?? 0.15, hj = tr.jitter ?? 0.2, hs = tr.head ?? 0.6, az0 = h3(seed, 9, 9) * 6.283;
    const sp = [r0[0], r0[1] + split, r0[2]], per = Math.max(3, Math.round(n / T)), fill0 = Math.round(fn * 0.3);
    for (let i = 0; i < fill0; i++) { const t = (i + h3(seed, i, 7)) / fill0, w = fr * 0.5; tg.push([r0[0] + (h3(seed, i, 8) - 0.5) * w, lerp(r0[1], sp[1], t), r0[2] + (h3(seed, i, 9) - 0.5) * w]); }
    for (let k = 0; k < T; k++) {
      const az = az0 + (k / T) * Math.PI * 2 + (h3(seed, k, 21) - 0.5) * (Math.PI / T), tilt = spread * (0.7 + 0.6 * h3(seed, k, 22)), L = Math.max(0.1, (c[1] - split) * (1 + (h3(seed, k, 23) - 0.5) * 2 * hj));
      const lx = (h3(seed, k, 24) - 0.5) * 2 * lj, lz = (h3(seed, k, 25) - 0.5) * 2 * lj, d = [Math.sin(tilt) * Math.cos(az), Math.cos(tilt), Math.sin(tilt) * Math.sin(az)];
      const ck = [sp[0] + d[0] * L + lx + (c[0] - r0[0]) * 0.5, sp[1] + d[1] * L, sp[2] + d[2] * L + lz + (c[2] - r0[2]) * 0.5], m = Math.round((fn - fill0) / T);
      crownPts(ck, rx * hs, ry * hs, rz * hs, per, seed + 100 * (k + 1), -az + Math.PI / 2);
      for (let i = 0; i < m; i++) { const t = (i + h3(seed + k, i, 7)) / m, w = fr * 0.4 * (0.3 + t); tg.push([lerp(sp[0], ck[0], t) + (h3(seed + k, i, 8) - 0.5) * w, lerp(sp[1], ck[1] - ry * hs * 0.4, t), lerp(sp[2], ck[2], t) + (h3(seed + k, i, 9) - 0.5) * w]); }
    }
  }
  const nCrown = T < 2 ? n : tg.length - Math.round(fn * 0.3) - T * Math.round((fn - Math.round(fn * 0.3)) / T);
  // the crown's targets come first in tg for one trunk; for many, they are interleaved with each trunk's fill, so mark the crown by membership instead
  let net = F.shortestPathTree(roots, tg, { k: s.k ?? 8, power: s.power ?? 2.2, up: s.up ?? 0.6 }); net.crownEnd = T < 2 ? roots.length + n : net.pts.length; void nCrown;
  if (s.bend) net = F.bendNetwork(net, { ...s.bend, seed: seed + 3 });
  if (s.fork) net = F.forkTips(net, { ...s.fork, seed: seed + 5 });
  if (s.connect) net = F.connectTips(net, s.connect);
  if (s.web) net = F.webNetwork(net, s.web);
  if (s.smooth) net = F.smoothNetwork(net, s.smooth);
  return net;
}
const lerp = (a, b, t) => a + (b - a) * t;
const FAN_CACHE = new Map();
/*
 * Round 3: webbed FAN HEADS on a network's tips. s.fans: { count (heads on far-apart crown tips; a bouquet's heads are its own), size (m: the fan's height),
 * sizeJitter, width (share of size), open (deg), cup, ruffle, ruffles, strands, power, fork { levels, count, spread, len }, web { reaches (shares of size), links, from }, rTip, rRoot (m at
 * size 1), cells, blend, dilate, smooth (the field that bunches the lines), webR (m: how far from a line the webbing counts as membrane), variants (fan shapes built, reused round the
 * crown), up (tilt of each head toward the sky) }. Each variant is built once in its own fine field, then placed and scaled at every head: the lines bunch, the gaps stay open.
 */
function fansOf(net, s, lod) {
  const f = s.fans, V = Math.max(1, Math.round(f.variants ?? 2)), q = [1, 0.6, 0.35, 0.25][lod] ?? 1, sz = f.size ?? 0.45, out = [];
  const sites = net.heads ?? F.tipSites(net, Math.round(f.count), { up: f.up ?? 0.6 });
  const tpl = [];
  for (let v = 0; v < V; v++) {
    const o = { width: sz * (f.width ?? 0.95), height: sz, open: f.open ?? 120, cup: sz * (f.cup ?? 0.18), ruffle: sz * (f.ruffle ?? 0.05), ruffles: f.ruffles ?? 7, strands: Math.round((f.strands ?? 650) * Math.max(0.35, q)), power: f.power ?? 2.6, k: 7,
      edge: f.edge ?? 0.45, rimShare: f.rimShare ?? 0.3, ease: f.ease ?? 2, fork: f.fork ?? { levels: 2, count: 2, spread: 14, len: 0.4, share: 0.85 }, rTip: (f.rTip ?? 0.0005) * (lod ? 1.6 : 1), rRoot: f.rRoot ?? 0.0045, pipe: f.pipe ?? 2.9, seed: (s.seed ?? 1) + 61 + v * 7 };
    // the fan surface's frill and scallops, and the sheet (ribs and membrane) when sheetOn
    for (const k of ['frill', 'frills', 'scallop', 'scallops', 'lobeCup', 'lobeTwist', 'split', 'splits']) if (f[k] != null) o[k] = k === 'frill' ? f[k] * sz : f[k];
    const key = JSON.stringify(['v6', o, f.web, f.cells, f.blend, f.dilate, f.smooth, f.webR, f.rimFrom, f.dense, f.beads, f.sheetOn, f.sheet, f.rimOnly, f.windows, lod, FACES.reduce]); let m = FAN_CACHE.get(key);
    if (!m) { m = fanHead(o, f, sz, lod, q); FAN_CACHE.set(key, m); if (FAN_CACHE.size > 12) FAN_CACHE.delete(FAN_CACHE.keys().next().value); }
    tpl.push(m);
  }
  // tilt (deg) turns each head off its limb's heading at random, so no two face the same way; 0 as before
  const tl = Math.tan(((f.tilt ?? 0) * Math.PI) / 180), sd = s.seed ?? 1;
  sites.forEach((st, k) => {
    if (!tpl[k % V]?.idx?.length) return; const m = tpl[k % V], j = 1 + ((h3(sd, k, 71) - 0.5) * 2) * (f.sizeJitter ?? 0.15);
    const d = tl ? [st.dir[0] + (h3(sd, k, 73) - 0.5) * 2 * tl, st.dir[1] + (h3(sd, k, 74) - 0.5) * tl, st.dir[2] + (h3(sd, k, 75) - 0.5) * 2 * tl] : st.dir;
    out.push(F.placeMesh(m, st.p, d, h3(sd, k, 72) * 0.8 - 0.4 + (k % 2) * Math.PI, (st.size ?? 1) * j));
  });
  return out;
}
/*
 * "the actual strands, or the network of fans, are more finer... they could be just tubes... the veins, they can be lines, they don't need to be
 * VDBs, but as they enter the finest, densest network of lines towards the edge, that's where the blobbing can begin, and that's where it creates the kind of rim"):
 * 1. the veins: the quickest paths from the base out to points crowded toward the rim (edge), eased smooth, every tip forking finer twice, so they branch finer and denser outward;
 * 2. the web: connect adjacent at shrinking reach, only in the outer band (rimFrom: the radial share where the band begins);
 * 3. LINES STAY LINES: every hop is a plain swept tube, radius by depth, its leaf ending in a fine point (netTubes), never fielded;
 * 4. ONLY WHERE DENSEST (mergeDense: at least dense.min hop middles within dense.reach, inside the band) do the lines, the web and a bead on most rim tips melt in the field
 * (fieldMesh, dilate, then smooth): the frilled, beaded rim, and nowhere else. The rim's u is the field's web, so the lace shader opens holes only where its web is open; the tubes'
 * u is 1 (a vein never opens). v is the radial share (base 0 .. rim 1) for the colour.
 * f: { rimFrom, dense { reach (share of size), min }, beads { r (in tip radii), share }, web { reaches (shares of size), links }, cells, blend, dilate, smooth, webR, tipTaper } -> one mesh
 */
export function fanHead(o, f, sz, lod = 0, q = 1) {
  let { net, surf: FS } = F.fanStrands({ ...o, connect: null });
  // the radial share is the surface's own s, so a scalloped rim counts as rim all round its lobes
  const R0 = Math.max(o.width, o.height), r5 = (f.sheetOn ?? 0) > 0 || f.rimOnly || (o.scallop ?? 0) > 0, radial = (p) => Math.min(1, r5 ? FS.share(p) : Math.hypot(p[0], p[1], p[2]) / R0), rimFrom = f.rimFrom ?? 0.74, W = f.web ?? { reaches: [0.03, 0.016, 0.008], links: [1, 2, 2] };
  const pts0 = net.pts; net = F.webNetwork(net, { reaches: W.reaches.map((r) => r * sz), links: W.links, from: 0, only: (i) => radial(pts0[i]) >= rimFrom + 0.04 });
  const pr = { rTip: o.rTip, rRoot: o.rRoot, pipe: o.pipe, tipTaper: f.tipTaper ?? 0.3 }, rad = F.pipeRadius(net, pr), sw = F.sweepDepth(net, { ...pr, u0: 1, u1: 1 });
  for (const c of sw) c.v = radial(c.b);
  const D = f.dense ?? { reach: 0.05, min: 5 }, { dense } = F.mergeDense(sw, { reach: D.reach * sz, min: D.min, where: (c) => c.e || radial(c.a) >= rimFrom });
  const field = [], lineI = new Set();
  sw.forEach((c, k) => { if (dense[k] || (c.e && radial(c.a) >= rimFrom)) field.push(c); else if (c.i != null) lineI.add(c.i); });
  // beads along the rim: a small ball on most rim tips, melted with the rim's lines
  const B = f.beads ?? { r: 4, share: 0.9, along: 0.3 }, nb = field.length;
  net.isTip.forEach((t, i) => { if (!t || radial(net.pts[i]) < 0.9 || h3(o.seed, i, 81) > B.share) return; const r = o.rTip * B.r * (0.6 + 0.8 * h3(o.seed, i, 82)); field.push({ a: net.pts[i], b: net.pts[i], ra: r, rb: r, u: 1, v: 1 }); });
  // and beads strung along the rim's own lines, smaller, so the edge reads as a frill of beads and not a rope
  for (let k = 0; k < nb; k++) { const c = field[k]; if (c.e || radial(c.b) < rimFrom + 0.06 || h3(o.seed, k, 83) > (B.along ?? 0.3)) continue; const r = o.rTip * B.r * (0.4 + 0.5 * h3(o.seed, k, 84)); field.push({ a: c.b, b: c.b, ra: r, rb: r, u: 0.9, v: radial(c.b) }); }
  // ROUND 5, THE SHEET: the veins above stay as the skeleton inside; fine ribs leave the stem side by side and fork to keep their spacing (fanRibs), each a plain tube (lines stay lines), and a thin membrane is skinned between them where they run close (membrane: the dense lines merged into a sheet, sagging between the ribs so they stand as ridges); every rib's last hop and a bead on most rib ends melt into the rim's field, so the beaded rim runs unbroken round the sheet. Opt in (f.sheetOn > 0): f.rimOnly: the beaded rim alone (its own component, coral-beaded-rim): no veins inside it, no sheet.
  let ribT = null, mem = null, ribs = null;
  if (f.rimOnly) lineI.clear();
  // ROUND 6, THE VEINED SHEET: the ribs stay only as the membrane's scaffold (not drawn), the membrane is thinner, barely corrugated, and all of it the deep webbing colour (ribU = midU, low), so the veins above (bolder: f.rRoot, f.rTip, f.pipe) stand out pale and raised against a darker sheet lit through.
  const V2 = (f.sheetOn ?? 0) >= 2;
  if ((f.sheetOn ?? 0) > 0 && !f.rimOnly) {
    const SH = { gap: V2 ? 0.03 : 0.014, rows: V2 ? 24 : 34, base: 10, sag: V2 ? 0.12 : 0.35, thick: V2 ? 0.0004 : 0.0007, ribTip: 0.0006, ribRoot: 0.0022, beads: 0.85, midU: V2 ? 0.08 : 0.4, ...(f.sheet ?? {}) }, gap = SH.gap * sz / Math.max(0.5, q), rows = Math.max(10, Math.round(SH.rows * Math.max(0.45, q)));
    ribs = F.fanRibs(FS, { base: SH.base, gap, rows, seed: o.seed + 5, wander: SH.wander ?? 0.9, relax: SH.relax ?? 0.2 });
    const rr = F.pipeRadius(ribs, { rTip: SH.ribTip * (lod ? 1.5 : 1), rRoot: SH.ribRoot, pipe: 2.6, tipTaper: 0.8 }), step = sz / rows;
    ribT = V2 ? null : F.netTubes(ribs, { tol: faceTol(lod), rad: rr, sides: 3, u: () => 1, v: (i) => ribs.order[i], shade: () => 0.95 });
    mem = F.membrane(ribs, { reach: Math.max(gap * 2.6, step * 1.8), sag: SH.sag * gap, thick: SH.thick, mids: lod < 2, midU: SH.midU, ribU: V2 ? SH.midU : 1, shade: 0.9 });
    ribs.isTip.forEach((t, i) => {
      if (!t) return; const p = ribs.pts[i], pp = ribs.pts[ribs.parent[i]], r = rr[ribs.parent[i]];
      field.push({ a: pp, b: p, ra: r, rb: r * 0.8, u: 1, v: 1 });
      if (h3(o.seed, i, 85) < (V2 && f.beads ? Math.min(SH.beads, B.share) : SH.beads)) { const rb = o.rTip * B.r * (0.55 + 0.7 * h3(o.seed, i, 86)); field.push({ a: p, b: p, ra: rb, rb, u: 1, v: 1 }); }
    });
  }
  const fm = field.length ? F.fieldMesh(field, { cells: Math.max(60, Math.round((f.cells ?? 340) * q)), blend: f.blend ?? 0.001, dilate: f.dilate ?? 0.0014, smooth: lod ? 1 : f.smooth ?? 1, web: f.webR ?? 0.0028, ao: [1.5, 3], aoStrength: 0.45, simplify: faceTol(lod) }) : null;
  if (fm?.web) fm.u = fm.web;
  const tubes = F.netTubes(net, { tol: faceTol(lod), rad, keep: (i) => lineI.has(i), sides: lod ? 4 : 5, u: () => 1, v: (i) => radial(net.pts[i]), shade: () => 0.92 });
  // the parts that are never cut (veins, ribs, membrane) come first and the rim's field last; f.windows (share of the size): each membrane vertex's u becomes its nearness to a vein (1 on one.. 0 that far away or more), so the lace shader cuts windows in the middle of the gaps and the membrane stays whole along the veins; the windowed membrane then goes with the cut rim
  const win = V2 && mem && (f.windows ?? 0) > 0 ? f.windows * sz : 0;
  if (win) {
    const g = new Map(), cs = win, key = (x, y, z) => Math.floor(x / cs) + ',' + Math.floor(y / cs) + ',' + Math.floor(z / cs), P = net.pts;
    for (const i of lineI) { const p = P[i], q = P[net.parent[i]], r = rad[i]; for (const t of [0, 0.5]) { const s = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t], k = key(...s); let L = g.get(k); if (!L) g.set(k, (L = [])); L.push([s, r]); } }
    const nv = mem.pos.length / 3;
    for (let v = 0; v < nv; v++) {
      const x = mem.pos[3 * v], y = mem.pos[3 * v + 1], z = mem.pos[3 * v + 2], cx = Math.floor(x / cs), cy = Math.floor(y / cs), cz = Math.floor(z / cs); let d = win;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) for (const [s, r] of g.get((cx + a) + ',' + (cy + b) + ',' + (cz + c)) ?? []) d = Math.min(d, Math.hypot(x - s[0], y - s[1], z - s[2]) - r);
      mem.u[v] = Math.max(0, Math.min(1, 1 - d / win));
    }
  }
  // the membrane's even rows of faces folded where it lies flat, its windows (u), depth and shade held, never more than a millimetre off
  if (mem && FACES.reduce && mem.idx.length) mem = simplifyMesh(mem, { error: Math.min(faceTol(lod), 0.001), attrs: { u: 0.08, v: 0.06, shade: 0.12 } });
  const solid = [tubes, ribT, win ? null : mem].filter((x) => x && x.idx.length), m = F.joinMeshes([...solid, fm, win ? mem : null]);
  m.split = solid.reduce((a, x) => a + x.idx.length, 0); m.splitV = solid.reduce((a, x) => a + x.pos.length / 3, 0); m.parts = { fieldTris: fm?.tris ?? 0, tubeTris: tubes.tris, ribTris: ribT?.tris ?? 0, membraneTris: mem?.tris ?? 0, membraneV: mem ? mem.pos.length / 3 : 0, ribs: ribs ? ribs.rows[ribs.rows.length - 1].length : 0, merged: field.length, lines: lineI.size, cellMm: fm ? +(fm.cell * 1000).toFixed(2) : 0, ms: fm?.ms ?? 0 };
  return m;
}

/** write a field part's mesh into a Part (its current transform), label and uv = (u, v), shade from the field */
export function fieldInto(b, R, label, lod = 0, fanLabel = label, swayLabel = label, rimLabel = fanLabel, res = lod) {
  const { field, tubes, fans, sway } = fieldMeshOf(R, lod, res), M = b.M, det = M[0] * (M[5] * M[10] - M[6] * M[9]) - M[1] * (M[4] * M[10] - M[6] * M[8]) + M[2] * (M[4] * M[9] - M[5] * M[8]);
  // a range of a mesh
  const put = (m, lab = label, v0 = 0, v1 = m ? m.pos.length / 3 : 0, i0 = 0, i1 = m ? m.idx.length : 0) => {
    if (!m || i1 <= i0) return; const base = b.pos.length / 3 - v0, label = lab;
    for (let i = v0; i < v1; i++) {
      const x = m.pos[3 * i], y = m.pos[3 * i + 1], z = m.pos[3 * i + 2], nx = m.nrm[3 * i], ny = m.nrm[3 * i + 1], nz = m.nrm[3 * i + 2];
      b.pos.push(M[0] * x + M[1] * y + M[2] * z + M[3], M[4] * x + M[5] * y + M[6] * z + M[7], M[8] * x + M[9] * y + M[10] * z + M[11]);
      const wx = M[0] * nx + M[1] * ny + M[2] * nz, wy = M[4] * nx + M[5] * ny + M[6] * nz, wz = M[8] * nx + M[9] * ny + M[10] * nz, l = Math.hypot(wx, wy, wz) || 1; b.nrm.push(wx / l, wy / l, wz / l);
      b.lab.push(label); b.shd.push(m.shade[i]); b.pv.push(M[3], M[7], M[11], 0); b.uvs.push(m.u[i], m.v[i]);
    }
    for (let t = i0; t < i1; t += 3) { if (det < 0) b.idx.push(base + m.idx[t], base + m.idx[t + 2], base + m.idx[t + 1]); else b.idx.push(base + m.idx[t], base + m.idx[t + 1], base + m.idx[t + 2]); }
  };
  put(field); put(tubes); billAdd('field', field?.tris ?? 0); billAdd('lines', tubes?.tris ?? 0); billAdd('sway', sway?.tris ?? 0);
  for (const f of fans ?? []) { const q = f.parts; if (!q) { billAdd('fans', f.tris); continue; } billAdd('fanVeins', q.tubeTris); billAdd('fanRim', q.fieldTris); billAdd('fanRibs', q.ribTris); billAdd('fanMembrane', q.membraneTris); }
  for (const f of fans ?? []) { if (rimLabel === fanLabel || f.split == null) put(f, fanLabel); else { const nv = f.pos.length / 3; put(f, fanLabel, 0, f.splitV, 0, f.split); put(f, rimLabel, f.splitV, nv, f.split, f.idx.length); } }
  put(sway, swayLabel);
}
