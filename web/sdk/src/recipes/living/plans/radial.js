// living/plans/radial.js: PLAN "radial": a body with arms: feather stars, worm plumes, polyps, anemone crowns, urchins, daisy rays, a fern's rosette. The body is a vessel (plans/tube.js) or none; the arms leave it from a ring (rows of them), up a helix (a Christmas tree worm's cones) or all over a dome by the golden angle (urchin spines). An arm is a tapering tube, and with pinnules a feather: hundreds of side barbs up close, one serrated vane further off, so the outline stays and the triangles go. open 0..1 is the pose (closed over the mouth to spread wide), read by the life stage and later by touch. Retires, once routed: tentacles.js proxies, alien-sheets/anemone.js crowns, the disc anemone's own ribbon rows (review section 7, plan 7). radial(cx, K, vessel) -> sockets { foot, tip (one an arm), rim, surface, inside }
import { TAU, cl, sm, norm, cross, dot, sub, add, mul, lerp, lerp3, perpTo, growSpine, spineAt, framesOf, tube, tipPath, slab, noise3, rng } from '../skin.js';
import { PART } from '../contract.js';

/** one barb: a three-sided spike with a bend, 9 triangles (its foot is sunk in the arm) */
function barb(bag, p, d, up, len, r, cu, fx, fxT, plain = false) {
  if (plain) { const X = norm(cross(d, up)), Y = cross(d, X), a = [0, 1, 2].map((k) => { const th = (TAU * k) / 3 + 0.5; return bag.v(add(p, mul(add(mul(X, Math.cos(th)), mul(Y, Math.sin(th))), r * 1.25)), k / 3, 0, cu, 2 * r, fx); }), t = bag.v(add(p, add(mul(d, len), mul(up, len * 0.12))), 0.5, len, Math.min(1, cu + 0.3), r * 0.4, fxT); for (let k = 0; k < 3; k++) bag.tri(a[k], a[(k + 1) % 3], t); return; }   /* a tentacle a pixel or two wide: three triangles */
  const X = norm(cross(d, up)), Y = cross(d, X), q = add(p, add(mul(d, len * 0.55), mul(up, len * 0.06))), e = add(p, add(mul(d, len), mul(up, len * 0.2))), a = [], b = [];
  for (let k = 0; k < 3; k++) { const th = (TAU * k) / 3 + 0.5, o = add(mul(X, Math.cos(th)), mul(Y, Math.sin(th))); a.push(bag.v(add(p, mul(o, r)), k / 3, 0, cu, 2 * r, fx)); b.push(bag.v(add(q, mul(o, r * 0.62)), k / 3, len * 0.55, cu, 1.3 * r, lerp(fx, fxT, 0.6))); }
  const t = bag.v(e, 0.5, len, Math.min(1, cu + 0.12), r * 0.4, fxT); for (let k = 0; k < 3; k++) { const j = (k + 1) % 3; bag.tri(a[k], a[j], b[j]); bag.tri(a[k], b[j], b[k]); bag.tri(b[k], b[j], t); }
}

/** an arm along +dir from `from`; returns its tip socket. o: { from, dir, up (away from the body's axis turned to the mouth), len, r, fx0, seed } */
export function arm(cx, K, o) {
  const { bag, lod } = cx, R = rng(o.seed), len = o.len, limp = K.flex * len * 0.6, S = growSpine({ len, n: 24, from: o.from, dir: o.dir, side: cross(o.up, o.dir), bend: K.bend * R.v(K.irregular), curl: -K.curl * R.v(K.irregular * 0.6), droop: K.droop, down: cx.down ?? [0, -1, 0], wander: K.wander, floor: cx.floorAt, room: o.r + (K.pinnules > 0 ? K.pinnuleLen * len * 0.3 : 0), seed: Math.floor(R() * 1e6) });
  const feather = K.pinnules > 0, rT = lerp(0.85, 0.12, K.taper), fx = (t) => o.fx0 + limp * t ** 1.7; let path = S.map((q, i) => { const t = i / (S.length - 1); return { p: q.p, r: o.r * lerp(1, rT, t), cu: t, fx: fx(t) }; });
  if (!feather && o.r * 2 < lod.tol * 3) { bag.begin(cx.armPart ?? PART.arm, R(), cx.paintArm ?? cx.paint, 'barbs'); const m = S[12].p, e0 = S[24].p; barb(bag, S[0].p, norm(sub(lerp3(m, e0, 0.6), S[0].p)), norm(sub(o.up, mul(o.dir, dot(o.up, o.dir) * 0.99))), len * 0.95, Math.max(o.r, lod.tol * 0.45), 0.5, o.fx0, fx(1), o.r * 2 < lod.tol * 1.6); bag.end(); return { role: 'tip', p: e0, n: S[24].d, t: o.up, r: o.r, fx: fx(1), cu: 1 }; }
  const plen = K.pinnuleLen * len, pw = (t) => sm(t / 0.12) * Math.sqrt(Math.max(0, 1 - t ** 3.2)) * (0.92 + 0.16 * noise3(t * 9, o.seed % 97, 1, 3)), F = framesOf(S.map((q) => q.p), cross(o.up, o.dir)), lv = lod.level;
  /* far off a feather is one toothed vane; up close a shaft with its barbs */
  const nP = Math.round(K.pinnules), px = plen / lod.tol, vane = feather && (lv >= 2 || px < 6), kept = lod.thin(nP, plen * [0.4, 0.1, 0.05, 0.05][lv]);
  if (!vane || !feather) {
    path = tipPath(path, K.tip, K.tipSize); bag.begin(cx.armPart ?? PART.arm, R(), cx.paintArm ?? cx.paint, 'tube');
    const beads = K.lumps > 0.02 && lv < 2 && lod.shows(o.r * K.lumps); tube(bag, path, { lod, sides: lod.sides(o.r * 1.1, [6, 4, 3, 3][lv], 18), flat: K.flat > 0.5 && !feather ? 0.35 : 1, side0: F[0].X, maxStep: beads ? o.r * 2.2 : Infinity, section: beads ? (th, t, q) => 1 + K.lumps * 0.5 * Math.sin((t * len) / (o.r * 1.4)) * (1 - t * 0.5) + 0 * q.r : null }); bag.end();
  }
  if (feather && !vane) {
    bag.begin(PART.pinnule, R(), cx.paintArm ?? cx.paint, 'barbs'); const n = kept.n, r = Math.max(plen * 0.035, lod.tol * 0.4) * Math.min(1.8, kept.grow);
    for (let i = 0; i < n * 2; i++) { const t = lerp(0.05, 0.985, ((i >> 1) + 0.5 + 0.25 * (i & 1)) / n), s = i & 1 ? 1 : -1, q = spineAt(S, t), f = F[Math.round(t * (F.length - 1))], L = plen * pw(t) * R.v(0.12); if (L < plen * 0.08 || R() < K.irregular * 0.06) continue; const d = norm(add(add(mul(f.X, s * (0.86 - 0.35 * t)), mul(q.d, 0.42 + 0.4 * t)), mul(o.upAt ? o.upAt(q.p) : f.Y, -0.22))); barb(bag, add(q.p, mul(f.X, s * o.r * 0.5)), d, mul(f.Y, -1), L, r * (0.7 + 0.3 * pw(t)), cl(0.35 + 0.6 * t, 0, 1), fx(t), fx(t) + K.flex * L * 0.4); }
    bag.end();
  } else if (feather) {
    const m = { P: [], T: [], th: [], uv: [], cu: [], fx: [] }, rows = [0, 0, 7, 2][lv] || 14; let prev = null;
    for (let i = 0; i <= rows; i++) { const t = lerp(0.02, 1, i / rows), q = spineAt(S, t), f = F[Math.round(t * (F.length - 1))], w = Math.max(plen * pw(Math.min(t, 0.985)) * (lv === 2 ? (i & 1 ? 1 : 0.74) : 0.85) * 0.86, plen * 0.05), ids = []; for (const x of [-1, 0, 1]) { m.P.push(add(q.p, add(mul(f.X, x * w), add(mul(q.d, Math.abs(x) * w * 0.45), mul(f.Y, Math.abs(x) * w * 0.2))))); m.th.push(x ? Math.max(plen * 0.07, len * 0.004) : Math.max(o.r * 1.5 * lerp(1, rT, t), len * 0.006)); m.uv.push([(x + 1) / 2, t * len]); m.cu.push(cl(0.2 + 0.75 * t + 0.1 * Math.abs(x), 0, 1)); m.fx.push(fx(t)); ids.push(m.P.length - 1); }
      if (prev) for (let k = 0; k < 2; k++) m.T.push(prev[k], prev[k + 1], ids[k + 1], prev[k], ids[k + 1], ids[k]); prev = ids; }
    bag.begin(PART.arm, R(), cx.paintArm ?? cx.paint, 'sheet'); slab(bag, m, { clean: true }); bag.end();
  }
  const e = S[S.length - 1]; return { role: 'tip', p: e.p, n: e.d, t: F[F.length - 1].Y, r: o.r * rT, fx: fx(1), cu: 1 };
}

export function* radial(cx, K, vessel) {
  const { R: R0, lod, bag } = cx, H = K.size, bodyH = H * (K.arms < 1 ? Math.max(0.2, K.bodyH) : K.bodyH); let socks, place;
  const speck = K.arms > 0 && K.pinnules === 0 && H < lod.tol * 11;   /* a polyp too small for a body of its own is a star on its host */
  if (bodyH > 0 && !speck) { const body = { ...K, size: bodyH, girth: (K.girth * H) / bodyH, bend: 0, curl: 0, droop: 0, wander: 0, lean: 0, flex: 0, ruffle: 0, taper: K.bodyTaper ?? 0 }; socks = yield* vessel({ ...cx, part: PART.body }, body); }
  else socks = { foot: [{ role: 'foot', p: [0, 0, 0], n: [0, 1, 0], t: [0, 0, 1], r: K.girth * H / 2, fx: 0, cu: 0 }], tip: [], inside: [], rim: [], rimAt: () => [], surface: () => [] };
  const reach = K.reach * H, r = (K.armGirth * reach) / 2, rows = Math.max(1, Math.round(K.rows)), rimR = (K.girth * H) / 2, top = socks.tip[0] ?? { p: [0, speck ? 0 : bodyH, 0], n: [0, 1, 0], t: [1, 0, 0], r: rimR }, Y = top.n, X = norm(sub(top.t, mul(Y, dot(top.t, Y)))), Z = cross(Y, X), tips = [];
  const N0 = Math.max(1, Math.round(K.arms)); let n = Math.round(K.arms); const small = lod.thin(n, Math.max(r * 3, K.pinnules > 0 ? K.pinnuleLen * reach * 1.1 : 0)), mode = K.symmetry; if (speck) n = Math.min(n, 5); else if (n > 24 || lod.level >= 2) n = Math.max(Math.min(n, K.pinnules > 0 ? [30, 24, 11, 6][lod.level] : 5), small.n); const fat = Math.min(2.2, Math.max(1, Math.round(K.arms) / n) ** 0.5), broken = K.irregular;
  const lostAt = R0() * TAU, lost = (a, R) => R() < K.loss * (0.5 + 0.8 * (Math.cos(a - lostAt) > 0.2 ? 1 : 0));   /* arms are lost on one side more than the other */
  for (let i = 0; i < n; i++) {
    if (cx.due?.()) yield; const gi = Math.floor(((i + 0.5) * N0) / n), R = R0.fork(gi); let a, out, dir, from, up = Y, L = reach * R.v(broken * 0.3), el;
    if (mode === 'dome') { const g = (gi + 0.5) / N0, y = 1 - g * (1 + (K.cover ?? 0.15)); a = gi * 2.39996 + R.s() * broken * 0.4; const s = Math.sqrt(Math.max(0, 1 - y * y)); out = add(mul(X, Math.cos(a)), mul(Z, Math.sin(a))); dir = norm(add(mul(out, s), mul(Y, y))); const c = sub(top.p, mul(Y, bodyH * 0.5)); from = add(c, add(mul(out, s * rimR * 0.9), mul(Y, y * bodyH * 0.45))); up = perpTo(dir); L *= lerp(1, 0.6, Math.abs(g - 0.45)); }
    else if (mode === 'helix') { const g = (gi + 0.5) / N0, tw = K.turns * TAU; a = g * tw + R.s() * 0.06; out = add(mul(X, Math.cos(a)), mul(Z, Math.sin(a))); const cone = lerp(1, 0.2, g * Math.min(1, K.coneH / 0.8)); from = add(top.p, add(mul(Y, g * reach * K.coneH), mul(out, rimR * 0.35 * cone))); el = 0.12 + K.open * 1.45 - 0.35 * g * K.fold0 + R.s() * broken * 0.2; dir = norm(add(mul(out, Math.sin(el)), mul(Y, Math.cos(el)))); L *= cone * R.v(broken * 0.15); }
    else if (mode === 'spiral') { const g = gi / N0; a = gi * 2.39996 + R.s() * broken * 0.3; out = add(mul(X, Math.cos(a)), mul(Z, Math.sin(a))); el = lerp(K.open, 1.0 * K.open + (1 - K.open) * 0.0 - 0.55, g); from = add(top.p, mul(out, rimR * lerp(0.95, 0.15, g))); dir = norm(add(mul(out, Math.sin(cl(0.15 + el * 1.45, -0.2, 2.2))), mul(Y, Math.cos(cl(0.15 + el * 1.45, -0.2, 2.2))))); L *= lerp(1, 0.55, g); }
    else { const row = gi % rows, m = Math.ceil(N0 / rows); a = ((Math.floor(gi / rows) + (row & 1) * 0.5) / m) * TAU + R.s() * broken * (2.2 / m); out = add(mul(X, Math.cos(a)), mul(Z, Math.sin(a))); el = 0.1 + K.open * 1.5 + (row / rows - 0.3) * K.fold0 + R.s() * broken * 0.28; from = add(top.p, mul(out, rimR * lerp(0.92, 0.6, row / rows))); dir = norm(add(mul(out, Math.sin(el)), mul(Y, Math.cos(el)))); L *= lerp(1, 0.78, row / rows); }
    if (lost(a, R)) { if (R() < 0.5) continue; L *= 0.35; }
    if (cx.floor != null) from = [from[0], Math.max(from[1], cx.floor), from[2]];
    tips.push(arm(cx, K, { from: sub(from, mul(dir, Math.max(r, Math.min(lod.tol * 1.2, rimR * 0.5)))), dir, up: mode === 'dome' ? up : norm(sub(Y, mul(dir, dot(Y, dir) * 0.999))), len: L, r: r * fat, fx0: 0, seed: Math.floor(R() * 1e9) }));
  }
  return { ...socks, tip: tips, inside: socks.inside?.length ? socks.inside : [{ role: 'inside', p: top.p, n: Y, t: X, r: rimR * 0.5, fx: 0, cu: 0 }] };
}
