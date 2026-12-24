// living/plans/tube.js: PLAN "tube": one skin that goes up the outside, rolls over a lip and comes back down inside, so every vessel has a real wall and a real throat (barrel and vase sponges, worm tubes, sea squirts, pitchers, a cactus when the throat is 0). Ribs fork and fade as they climb, the lip may be a grown rim (skin.js grownRim). One closed surface, no open bottom. Retires, once routed: alien-sheets sweep's vessels, component-alien-tube-sponge (review section 7, plan 4). lathe.js and bottle.js stay: glass and turned things are exact, these are grown. vessel(cx, K) -> sockets { foot, tip (the mouth, facing up), rim (round the lip), surface, inside (the throat's floor) }
import { TAU, cl, sm, norm, cross, sub, add, mul, lerp, growSpine, spineAt, framesOf, grownRim, stitch, noise3, footOf } from '../skin.js';
import { crossedSteps } from '../untangle.js';
import { PART } from '../contract.js';


/** a vessel is grown, looked at, and grown again with gentler folds and ribs if its wall met itself anywhere (coarse levels draw a deep fold with few points) */
export function* vessel(cx, K0) {
  const R0 = cx.R.fork('vessel'); for (let n = 0; ; n++) {
    const K = n > 1 || (n && cx.lod.level > 2) ? { ...K0, throat: K0.throat * (1 - 0.1 * n) } : K0;   /* and a shallower throat, when gentler is not enough */
    const at = cx.bag.mark(), s = yield* grownVessel({ ...cx, R: R0.fork('one') }, K, cl(1 - n * 0.22, 0.12, 1)); if (cx.lod.draft || n >= 4 || !(K.ruffle > 0.02 || K.ribDepth > 0.02 || K.lumps > 0.1 || K.throat > 0.3)) return s;
    const v = at.v, I = []; for (let i = at.i; i < cx.bag.I.length; i++) I.push(cx.bag.I[i] - v); const hits = yield* crossedSteps(cx.bag.P.slice(v * 3), I); if (!hits.length) return s; cx.bag.rewind(at); }
}
function* grownVessel(cx, K, soft) {
  const { bag, lod, R } = cx, H = K.size, r0 = (K.girth * H) / 2, k = R() * 60, seedN = Math.floor(k * 7);
  const S = growSpine({ len: H, n: 30, dir: norm([Math.sin(K.lean), Math.cos(K.lean), 0]), side: [0, 0, 1], bend: K.bend, curl: K.curl * 0.4, droop: K.droop * 0.5, down: cx.down, wander: K.wander, floor: cx.floorAt, room: r0 * 0.9, seed: Math.floor(R() * 1e6) }), F = framesOf(S.map((q) => q.p), [1, 0, 0]);
  const fx = (t) => K.flex * H * 0.6 * t ** 1.7;
  /* the outside radius by height: a foot, a belly, a neck, a lip */
  const guest = cx.guest, lipped = guest && K.plan === 'tube' && K.throat > 0.02, rl = r0 * K.neck, fk = guest ? footOf(guest, rl) : 0, ends = guest && guest.role !== 'surface' && guest.role !== 'inside';   /* a guest grows out of its host: its foot spreads there, and its own mouth is thin and opens a little */
  const prof = (t) => (1 + (ends ? fk * Math.exp((-t * H) / (rl * 2.2)) : 0)) * (1 + (lipped ? 0.24 * sm((t - 0.66) / 0.34) ** 2 : 0)) * r0 * (lerp(K.neck, 1, sm(t / 0.34)) * (1 + K.belly * Math.sin(Math.PI * cl(t * 1.05, 0, 1)) ** 1.4) * lerp(1, 1 - 0.55 * K.taper, t) + K.flare * Math.max(0, (t - 0.25) / 0.75) ** 2.6);
  cx.due?.(); const wall = Math.max(K.wall * r0, H * 0.0016), depth = lipped ? Math.max(K.throat, 0.55) : K.throat, nRib = Math.round(K.ribs), rd = K.ribDepth * soft, lvl = lod.level;
  /* ribs wander, split in two part way up and break into knobs: one count at the foot, more at the lip */
  const jit = K.irregular, rib = (th, t) => { if (!nRib || rd <= 0) return 0; const wob = (noise3(Math.cos(th) * 1.3 + 9, Math.sin(th) * 1.3 + 9, t * 2.2 + k, seedN) - 0.5) * jit * 2.2 / Math.max(1, nRib / 9), a = nRib * (th + wob + K.twist * t), split = sm((t - 0.35 - 0.3 * noise3(Math.cos(th) * 2 + 5, Math.sin(th) * 2 + 5, 1, seedN + 3)) / 0.25), c = lerp(Math.cos(a), Math.cos(2 * a) * 0.75, split * jit), ridge = 1 - Math.sqrt(Math.sin(a / 2) ** 2 + 0.03) * lerp(1, 0.0, split * jit * 0.5); return (0.6 * c + 0.4 * (2 * ridge - 1)) * (0.7 + 0.6 * noise3(Math.cos(th) * 2.4 + 3, Math.sin(th) * 2.4 + 3, t * 7 + k, seedN + 1)); };
  const lump = (th, t) => K.lumps * ((noise3(Math.cos(th) * 1.6 + 4, Math.sin(th) * 1.6 + 4, t * H / r0 * 0.8 + k, seedN + 5) - 0.5) * 0.5 + (noise3(Math.cos(th) * 4.4 + 4, Math.sin(th) * 4.4 + 4, t * H / r0 * 2.4 + k, seedN + 6) - 0.5) * 0.28);
  const ring = K.rings > 0 ? (t) => 0.05 * (0.6 + 0.8 * noise3(t * 6, 2, k, 3)) * (Math.abs(((t * K.rings + 0.35 * noise3(t * 9, k, 1, 4)) % 1) * 2 - 1) ** 2 - 0.3) : () => 0;
  const am = K.ruffle, waves = Math.max(3, Math.round(K.ruffleCount * (lvl < 2 ? 1 : 0.6))), rim = am > 0.02 && lvl < 3 ? grownRim({ waves, amount: am, seed: Math.floor(R() * 1e5) }) : null, lipR = prof(1), arc = TAU * lipR;
  const ribbed = nRib && lod.shows(rd * r0), lumpy = lod.shows(K.lumps * r0 * 0.3), ringed = K.rings > 0 && lod.shows(0.03 * r0), M = Math.round(cl(Math.max(lod.sides(Math.max(lipR, r0) * 1.1, [10, 8, 6, 5][lvl], 72), ribbed && lvl < 3 ? lod.rows(nRib * [9, 6, 2][lvl]) : 0, lumpy ? Math.min(lod.rows([110, 44, 18, 0][lvl]), (TAU * r0) / (lod.tol * 7)) : 0, rim ? lod.rows(waves * [9, 6, 3.4, 0][lvl]) : 0), 5, [200, 130, 40, 9][lvl]));
  const rowsUp = Math.round(Math.min(120, Math.max(lumpy || ribbed ? Math.min(H / (lod.tol * 9), lod.rows((H / r0) * [24, 10, 3.2, 1][lvl])) : 0, rim ? lod.rows([22, 13, 7, 3][lvl]) : 0, lod.rows([14, 9, 5, 3][lvl]), ringed && lvl < 2 ? Math.min(H / (lod.tol * 5), lod.rows(K.rings * [4, 2][lvl])) : 0, lvl === 3 ? 3 : 4)));
  /* inside, the ribs and knobs are fainter, but never so faint that a deep groove outside would meet the throat */
  const seenRim = rim ? cl(M / (waves * 6), 0.15, 1) * soft : 1;   /* a fold drawn by too few points is a fold too deep: it settles as the level coarsens */
  const inShare = cl(1 - (0.55 * wall * 0.8) / Math.max(1e-9, Math.max(r0, lipR) * (rd * 1.1 + K.lumps * 0.4)), 0.35, 1);
  const at = (th, t, out, inset) => { const q = spineAt(S, t), i = Math.min(F.length - 1, Math.round(t * (F.length - 1))), f = F[i]; let r = prof(t) * (1 + (rd * rib(th, t) + lump(th, t)) * sm(t / 0.12) * (out ? 1 : inShare) + (out ? ring(t) : 0)), p;
    r = Math.max(r, H * 0.002); let dn = 0, ds = 0; if (rim) { const w = sm((t - 0.42) / 0.58) ** 1.6; if (w > 0) { const x = rim(th / TAU); dn = x[1] * arc * w * seenRim; ds = x[0] * TAU * w * seenRim; } }
    const a = th + ds, X = add(mul(f.X, Math.cos(a)), mul(f.Y, Math.sin(a))), sl = cl((prof(Math.min(1, t + 0.03)) - prof(Math.max(0, t - 0.03))) / (0.06 * H), -2, 2), nn = norm(sub(X, mul(f.T, sl)));
    p = add(q.p, mul(X, Math.max(r, wall * 1.2))); p = add(p, mul(nn, dn)); return inset ? { p: sub(p, mul(X, Math.min(inset * Math.hypot(1, sl), Math.max(r, wall * 1.2) * 0.86))), nn, q } : { p, nn, q }; };   /* the wall is laid straight inward, as thick as its slope needs: every ring stays at its own height, so the throat can never cross the outside */
  const base = guest ? [] : null, footH = (rl * (1 + fk) * 1.35) / H;
  bag.begin(cx.part ?? PART.body, R(), cx.paint, 'vase');
  const rows = [], put = (t, out, inset, cu, th, cuIn) => { const ids = []; for (let j = 0; j < M; j++) { const a = (TAU * j) / M, s = at(a, t, out, inset); ids.push(bag.v(s.p, 1 - Math.abs((2 * j) / M - 1), (out ? t : 2 - t) * H, cuIn ?? cu, th, fx(t))); if (base && out && t < footH) { const q = spineAt(S, t).p; base.push({ i: ids[j], d: sub(s.p, q), w: (1 - t / footH) ** 2 }); } } rows.push(ids); };
  const ts = []; const wAt = (t) => wall * lerp(1.35, 0.8, t) * (lipped ? 1 - 0.6 * sm((t - 0.5) / 0.5) : 1), solid = depth <= 0.02;
  for (let i = 0; i <= rowsUp; i++) ts.push((i / rowsUp) ** 0.92 * (solid ? 0.9 : 1)); if (guest && fk > 0.05 && lvl < 3) { const ft = (rl * 2.4) / H; for (const x of lvl < 2 ? [0.1, 0.22, 0.4, 0.66] : [0.3]) if (ft * x < 0.4) ts.push(ft * x); ts.sort((x, y) => x - y); for (let i = 1; i < ts.length - 1; i++) if (ts[i] - ts[i - 1] < ft * 0.1) { ts.splice(i, 1); i--; } } if (!solid && lvl >= 2) { const f = 1 - depth; ts.push(f); ts.sort((x, y) => x - y); for (let i = 1; i < ts.length; i++) if (ts[i] - ts[i - 1] < 0.03) { ts.splice(ts[i] === f && i < ts.length - 1 ? i - 1 || i : i, 1); i--; } if (ts[ts.length - 1] !== 1) ts[ts.length - 1] = 1; }   /* coarse levels keep a ring where the throat ends */
  for (const t of ts) { put(t, true, 0, t, solid ? 2 * prof(t) : wAt(t)); if (cx.due?.()) yield; }
  if (!solid) {
    const ap = lvl < 2 ? [[0.3, 0.6], [0.7, 0.6]] : lvl === 2 ? [[0.5, 0.7]] : [];   /* the lip rolls over: it rises half a wall and comes down inside */
    const wL = wAt(1); for (const [f, up] of ap) { const ids = []; for (let j = 0; j < M; j++) { const a = (TAU * j) / M, s = at(a, 1, true, wL * f), T = spineAt(S, 1).d; ids.push(bag.v(add(s.p, mul(T, wL * up * 0.7)), 1 - Math.abs((2 * j) / M - 1), H, 1, wL, fx(1))); } rows.push(ids); }
    /* the way down stops at the heights of the way up, so a coarse level's straight lines keep the wall between them */
    const t1 = 1 - depth, up = ts.filter((t) => t > t1 + depth * 0.06), down = up.reverse().filter((_, i, A) => lvl >= 1 || i % 2 === 0 || i === A.length - 1); down.push(t1); for (const t of down) { const low = sm(1 - (t - t1) / Math.max(0.02, depth * 0.3)), k = (1 - t) / depth; put(t, false, wAt(t) * (1 + low * 0.5), lerp(0.75, 0.05, k), wAt(t)); if (cx.due?.()) yield; }
  }
  const nOut = ts.length; bag.cur.lip = nOut;
  for (let i = 0; i + 1 < rows.length; i++) stitch(bag, rows[i], rows[i + 1]);
  if (base) { base.r = rl * (1 + fk); base.spread = ends ? 0 : fk; }
  const foot = bag.v(S[0].p, 0.5, 0, 0, solid ? 2 * prof(0) : wall, 0), first = rows[0], lastR = rows[rows.length - 1];
  if (base) base.push({ i: foot, d: [0, 0, 0], w: 1 });
  for (let j = 0; j < M; j++) bag.tri(first[(j + 1) % M], first[j], foot);
  const tb = solid ? 1 : 1 - depth, qb = spineAt(S, tb), c = bag.v(solid ? qb.p : sub(qb.p, mul(qb.d, wall * 0.2)), 0.5, H, solid ? 1 : 0.02, solid ? r0 : wall, fx(tb)); for (let j = 0; j < M; j++) bag.tri(lastR[j], lastR[(j + 1) % M], c);
  /* the throat keeps its own part: masks and shaders read the inside apart from the outside */
  if (!solid) { for (let r = nOut; r < rows.length; r++) for (const i of rows[r]) bag.PT[i] = r < nOut + 2 ? PART.lip : PART.throat; bag.PT[c] = PART.throat; }
  bag.end();
  const E = spineAt(S, 1), Fe = F[F.length - 1], socks = { foot: [{ role: 'foot', p: [0, 0, 0], n: [0, 1, 0], t: [0, 0, 1], r: prof(0.05), fx: 0, cu: 0 }], tip: [{ role: 'tip', p: solid ? spineAt(S, 0.94).p : E.p, n: E.d, t: Fe.X, r: lipR, fx: fx(1), cu: 1 }], inside: solid ? [] : [{ role: 'inside', p: qb.p, n: qb.d, t: Fe.X, r: Math.max(0.2 * r0, prof(tb) - wall * 1.6), fx: fx(tb), cu: 0, mouth: { d: H * depth, r: Math.max(0.1 * r0, Math.min(prof(1), prof(1 - depth / 2)) - wall * 1.4) } }], rim: [], surface: null, base };
  socks.rimAt = (n, ph = 0, inset = 0.5) => Array.from({ length: n }, (_, i) => { const a = ph + (TAU * i) / n, s = at(a, solid ? 0.86 : 1, true, wall * inset); return { role: 'rim', p: s.p, n: solid ? s.nn : norm(add(mul(s.nn, 0.5), E.d)), t: norm(cross(E.d, s.nn)), out: s.nn, up: E.d, r: wall, fx: fx(1), cu: 1 }; });
  const onto = (a0, t0) => (x, y) => { const t = cl(t0 + y / H, 0.001, 1), r = Math.max(prof(t), H * 0.004); return at(a0 + x / r, t, true, 0); };   /* the skin round a place on it: x across, y up the body, in metres */
  socks.surface = (n, o = {}) => Array.from({ length: n }, (_, i) => { const t = lerp(o.from ?? 0.2, o.to ?? 0.95, o.place === 'spiral' ? (i + 0.5) / n : R()), a = o.place === 'spiral' ? i * 2.39996 : o.place === 'bilateral' ? (i & 1) * Math.PI + 0.3 * R.s() : R() * TAU, s = at(a, t, true, 0); return { role: 'surface', p: s.p, n: s.nn, t: E.d, r: wall, fx: fx(t), cu: t, onto: onto(a, t), across: norm(cross(E.d, s.nn)) }; });
  return socks;
}
