// living/grow.js: THE GROWTH ENGINE: a genome (knobs.js) in, a living mesh in the living contract (contract.js) out. One engine for the Reef maker and the Plant maker: four body plans (plans/), a hold (holds.js), floats, guests on sockets, tufts and colonies, a life stage, four detail levels from one growth. grow(genome, level, o) -> mesh the whole build at once (Node, a worker) growSteps(genome, level, o) the same as a generator that yields when its slice (o.slice ms, 10) is used up growAsync(genome, level, o) the page's fallback when no worker answers (client.js uses the worker first) level 'draft': what the stage shows while a slider is held: mid's detail, a smaller crowd, no shut-in shading, inside a tenth of a second o: { ground(x, z) -> y, ao, slice, signal, clock (the maker's stage only: STAGE) } mesh: contract.js finishSteps, with sockets, hold { h, r }, level, guard registerPart(name, build) any recipe as a part: build(K, size, tol) -> { bag, sockets } (adapters.js registers the fluted and the disc anemone); a genome uses it as { borrow: name } CAPS: triangles a level may never pass. Over it the level is grown again coarser (its tolerance widened), the same growth underneath, so no knob, seed or save can blow the budget.
import { Bag, paintAt, ptIn, dirIn, cross, sm, frameOf, socketIn, dirOut, finishSteps, paintOf, PART, rng, cl, lerp, norm, add, sub, mul, dot, lerp3, TAU } from './contract.js';
import { makeLod, lodFor, LEVELS } from './skin.js';
import { resolve, atStage } from './knobs.js';
import { stem } from './plans/stem.js'; import { strap } from './plans/strap.js'; import { vessel } from './plans/tube.js'; import { radial } from './plans/radial.js';
import { hold, float } from './holds.js';

export { LEVELS };
export const CAPS = { hero: 200000, near: 15000, mid: 6000, low: 3000 };
const BORROW = new Map(); export const registerPart = (name, build) => { BORROW.set(name, build); }; export const parts = () => [...BORROW.keys()];

const fadeHex = (p, f) => { if (!f || !p) return p; const to = f > 0 ? [0.60, 0.56, 0.47] : [0.93, 0.92, 0.80], a = Math.abs(f), q = { ...p }; for (const k of ['base', 'mid', 'tip']) if (q[k]?.length === 3) { const l = 0.3 * q[k][0] + 0.6 * q[k][1] + 0.1 * q[k][2], g = f > 0 ? 0.25 + l : 0.55 + 0.4 * l, m = a * (k === 'tip' ? 1 : k === 'mid' ? 0.8 : 0.45); q[k] = q[k].map((v, i) => lerp(v, to[i] * g, m)); } return q; };
const PAINTS = new WeakMap(); const paintFor = (p, fade) => { if (!p) return null; let m = PAINTS.get(p); if (!m) PAINTS.set(p, (m = new Map())); const k = fade ?? 0; let v = m.get(k); if (!v) m.set(k, (v = fadeHex(paintOf(p), fade))); return v; };

/** one organism (or one guest), its foot at the origin, +y up, in metres. host: { down, fade } from what it stands on */
function* build(K0, lod, o) {
  const K = atStage(K0), bag = new Bag(), R = rng(K.seed), paint = paintFor(K.paint ?? {}, K.fade ?? o.fade), hp = K.paintHold ? paintFor(K.paintHold, K.fade ?? o.fade) : paint, out = { foot: [], tip: [], rim: [], inside: [], surface: null, hold: { h: 0, r: 0 } };
  if (K.borrow) { const f = BORROW.get(K.borrow); if (!f) throw new Error('living: no part called ' + K.borrow + ' (registerPart)'); const p = f(K, K.size, lod.tol); if (K.guests.length) yield* guests(p.bag, K, p.sockets, R.fork('guests'), { lod, gravity: o.down ?? [0, -1, 0], stream: o.stream ?? [1, 0, 0], due: o.due, floorAt: null, floorG: null }); return { bag: p.bag, socks: { ...out, ...p.sockets } }; }
  const cxOf = (b, r, x = {}) => ({ bag: b, lod, R: r, paint, paintArm: K.paintArm ? paintFor(K.paintArm, K.fade ?? o.fade) : null, paintHold: hp, paintFloat: K.paintFloat ? paintFor(K.paintFloat, K.fade ?? o.fade) : null, down: K.drift > 0 ? norm(lerp3(o.down ?? [0, -1, 0], o.stream ?? [1, 0, 0], K.drift)) : o.down, stream: o.stream ?? [1, 0, 0], due: o.due, memo: o.memo, ground: o.ground, guest: K.count > 1 ? null : o.guest ?? null, part: K.part ? PART[K.part] : undefined, armPart: K.armPart ? PART[K.armPart] : undefined, max: o.max, gravity: o.down ?? [0, -1, 0], lift: (K.lift ?? 0) * K.size, floorAt: K.creep ? null : o.floorAt ?? (o.ground === null ? null : { up: [0, 1, 0], h0: (K.lift ?? 0) * K.size }), floorG: o.floorAt ?? (o.ground === null ? null : { up: [0, 1, 0], h0: 0 }), ...x });
  const body = function* (b, k, r, x) { const cx = cxOf(b, r, x), s = k.plan === 'stem' ? yield* stem(cx, k) : k.plan === 'strap' ? yield* strap(cx, k) : k.plan === 'tube' ? yield* vessel(cx, k) : yield* radial(cx, k, vessel);
    if (k.bladders > 0) { const n = Math.round(k.bladders * (1 - (K.thinned ?? 0))), rr = k.bladderSize * k.size, t = lod.thin(n, rr * 2), at = s.surface(t.n, { from: 0.12, to: 0.9, pair: !!k.bladderPair && k.plan === 'strap', off: 0.5, place: k.plan === 'strap' ? undefined : 'spiral', minGen: k.plan === 'stem' && k.forks ? 1 : undefined, jitter: 0.8 }), fr = r.fork('float'), fcx = { ...cx, R: fr }; for (const q of at) { const on = k.plan === 'strap'; float(fcx, on ? { ...q, n: q.t, side: q.n, p: sub(q.p, mul(q.t, 0)) } : q, { r: rr * fr.v(0.3) * t.grow, neck: on ? 0 : 1.6, long: on ? 1.5 : 1.12, squash: on ? 0.9 : 1 }); } }
    yield* guests(b, k, s, r.fork('guests'), cx); return s; };
  const lowOK = -0.022 * K.size;

  /* a fur of polyps too small to draw one by one still has a width: the stem wears it */
  if (K.plan === 'stem') { K.fur = 0; K.tipFur = 0; } if (K.plan === 'stem') for (const g of K.guests) if ((g.at === 'surface' || g.at === 'rim') && g.n > 60) { const sz = g.size * K.size, wide = sz * Math.max(g.girth, g.reach * 1.2), t = lod.thin(g.n, wide); if (t.n < g.n * 0.8) { const k = g.at === 'rim' ? 'tipFur' : 'fur'; K[k] = (K[k] ?? 0) + sz * 0.5 * (1 - t.n / g.n); } }
  const n = Math.max(1, K.count), kindHold = K.hold;
  /* a colony on a crust: the hold first, then its members stand on it by its own slope */
  let H = null; if (n > 1 && kindHold === 'crust') { H = yield* hold(cxOf(bag, R.fork('hold')), K, { r: K.girth * K.size * 0.5 }); }
  if (n === 1 && K.lift > 0) {   /* a body that stands clear of the ground on its hold (a feather star on its hooks) */
    const b = new Bag(), up = K.lift * K.size, f = frameOf({ p: [0, up + (o.ground?.(0, 0) ?? 0), 0], n: [0, 1, 0], t: [0, 0, 1], fx: 0 }), s = yield* body(b, K, R.fork('body'), { floor: null, ground: o.ground ? (x, z) => o.ground(x, z) - f.o[1] : o.ground }); bag.append(b, f, 0); for (const k of ['tip', 'rim', 'inside', 'foot']) out[k] = (s[k] ?? []).map((q) => socketIn(f, q)); out.foot = [{ ...s.foot[0], p: [0, 0, 0] }]; out.surface = () => [];
  } else if (n === 1) { const s = yield* body(bag, K, R.fork('body'), {}); Object.assign(out, s); }
  else {
    const per = K.size * K.clump, keep = lod.level < 2 || n <= 12 ? n : Math.max(Math.min(n, 5), Math.round(lod.thin(n, K.size * Math.sqrt(K.girth) * 1.2).n * Math.min(1, lod.q) ** 0.6)), fat = Math.min(1.7, Math.sqrt(n / keep)), bank = new Map(), S0 = R.fork('places');
    for (let i = 0; i < keep; i++) {
      let h00 = o.floorAt?.h0 ?? 0; const up0 = o.floorAt?.up ?? [0, 1, 0], gi = Math.floor((i * n) / keep), S = S0.fork(gi), u = Math.sqrt((gi + 0.4) / n), a = gi * 2.39996 + S.s() * 0.5, away = [Math.cos(a), 0, Math.sin(a)]; let sock;
      if (H?.place) { sock = H.place(gi, n, S); } else { const x = away[0] * u * per, z = away[2] * u * per; sock = { role: 'foot', p: [x, o.ground?.(x, z) ?? 0, z], n: norm(add([0, 1, 0], mul(away, Math.tan(cl(K.splay * u * S.v(0.35), 0, 1.35))))), t: away, r: 0, fx: 0, edge: u }; }
      const old = S() < K.ages ? 1.25 + 0.7 * S() : S() < K.ages * 0.4 ? 0.45 + 0.4 * S() : 1, big = K.creep ? 1 : S.v(0.42 * K.irregular + 0.06) * (1 - 0.3 * u * K.irregular) * (S() < K.irregular * 0.22 ? 0.5 : 1), key = n <= 14 || K.creep ? gi : gi % 5; if (o.ground) h00 = -o.ground(sock.p[0], sock.p[2]); let fr = frameOf(sock, { scale: big, roll: K.creep ? 0 : K.plan === 'strap' ? S.s() * (K.fan > 0 ? 0.5 + 1.6 * K.irregular : 0.6) : S() * TAU, sink: K.size * 0.004 });
      const floor = { up: dirOut(fr, up0), h0: (h00 + dot(up0, fr.o)) / fr.s }; const mine = K.creep || dot(fr.Y, up0) > 0.75 ? key : 'own' + gi; let it = bank.get(mine);   /* one that leans far out grows for its own ground, by its place and never by this level's points: every level grows the same */
      if (!it) { const b = new Bag(), flip = K.fan > 0 && S() < K.irregular * 0.6 ? -0.8 : 1, k = atStage({ ...K, count: 1, girth: Math.min(1.6, K.girth * fat), lean: K.lean + S.s() * 0.12 * K.irregular, stage: old, bend: K.bend * flip * S.v(0.6 * K.irregular), curl: K.curl * S.v(0.7 * K.irregular), fan: Math.min(5.6, K.fan * S.v(0.35 * K.irregular)), split: K.plan === 'stem' && K.dominance >= 0.5 ? Math.max(1, Math.round(K.split * S.v(K.irregular * 0.8))) : K.split }); const s = yield* body(b, k, R.fork('unit' + key), { ground: K.creep && o.ground ? (x, z) => o.ground(sock.p[0] + fr.X[0] * x + fr.Z[0] * z, sock.p[2] + fr.X[2] * x + fr.Z[2] * z) - sock.p[1] : null, ...(old === 1 ? {} : { paint: paintFor(K.paint ?? {}, k.fade ?? 0) }), floorAt: o.floorAt === null && !H?.place ? null : floor }); it = { b, s }; bank.set(mine, it); }
      if (!K.creep && lowOf(it.b, fr, up0, h00) < lowOK) fr = raised(it.b, fr, up0, h00, lowOK).f;
      bag.append(it.b, fr, S()); if (bag.I.length > (o.max ?? Infinity)) throw OVER;
      if (kindHold !== 'none' && kindHold !== 'crust') {   /* its own hold, plumb on its own ground */
        const p = sock.p, hk = 'h' + (o.ground ? gi : key); let hb = bank.get(hk); if (!hb) { hb = new Bag(); yield* hold(cxOf(hb, R.fork('hold' + key), { ground: o.ground ? (x, z) => o.ground(p[0] + x, p[2] + z) - p[1] : null }), K, it.s.foot[0]); bank.set(hk, hb); } bag.append(hb, { ...frameOf({ p, n: [0, 1, 0], t: [0, 0, 1] }), s: o.ground ? 1 : big }, 0); }
      for (const t of it.s.tip) out.tip.push(socketIn(fr, t)); out.foot.push(socketIn(fr, it.s.foot[0])); if (o.due()) yield;
    }
    out.surface = () => [];
  }
  if (!o.guest) settle(bag, K.size, o.ground, out);
  if (!H && n > 1) H = { h: K.size * K.holdSize * 0.4, r: K.size * (K.holdSize + K.clump) };
  if (!H) { const f = n === 1 ? out.foot[0] : { r: Math.max(K.size * K.clump * 0.55, K.size * K.girth * 0.3) }; H = yield* hold(cxOf(bag, R.fork('hold')), K, f ?? { r: K.girth * K.size * 0.5 }); }
  out.hold = { h: H.h, r: H.r }; if (n > 1 || !out.foot.length) out.foot = [{ role: 'foot', p: [0, 0, 0], n: [0, 1, 0], t: [0, 0, 1], r: H.r || K.size * K.clump, fx: 0, cu: 0 }];
  return { bag, socks: out };
}

/** how far the lowest point of a grown part would stand over the ground (up, h0: the host's height over it) */
function lowOf(b, f, up, h0) { const x = dot(f.X, up) * f.s, y = dot(f.Y, up) * f.s, z = dot(f.Z, up) * f.s, P = b.P; let m = Infinity; for (let i = 0; i < P.length; i += 3) { const v = x * P[i] + y * P[i + 1] + z * P[i + 2]; if (v < m) m = v; } return m + h0 + dot(f.o, up); }
/** a grown part whose lowest point is under the ground is bent up from its foot, no further than it needs */
function raised(b, f, up, h0, ok) { const at = (k) => { const Y = norm(add(f.Y, mul(up, k))), Z = norm(sub(f.Z, mul(Y, dot(f.Z, Y)))), q = { ...f, X: cross(Y, Z), Y, Z }; return { k, l: lowOf(b, q, up, h0), f: q }; }; let best = { k: 0, l: lowOf(b, f, up, h0), f }, lo = 0; for (const k of [0.2, 0.45, 0.8, 1.4, 2.4]) { const q = at(k); if (q.l > best.l + 1e-9) best = q; if (q.l >= ok) { let hi = k; for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2, r = at(m); if (r.l >= ok) { hi = m; best = r; } else lo = m; } break; } lo = k; } return best; }
/** a guest's foot laid on its host: each point of its lowest rings goes to the host's own skin round the socket, a little under it, less and less as the rings climb. onto(x across, y along) is the host's skin; a tip or a lip has none and is taken as round */
function seat(bag, v0, base, q, f, tol) {
  const n = norm(q.n), T = norm(sub(q.t, mul(n, dot(q.t, n)))), A = q.across ?? norm(cross(T, n)), rh = q.role === 'inside' ? 1e3 : Math.max(1e-6, q.r), under = Math.min(Math.max(base.r * f.s * 0.1, tol * 2.8), q.r * 0.45);
  const skin = q.onto ?? ((x, y) => { const l = Math.hypot(x, y), d = Math.min(l, rh * 0.88); if (l > d) { x *= d / l; y *= d / l; } return { p: sub(add(q.p, add(mul(A, x), mul(T, y))), mul(n, rh - Math.sqrt(rh * rh - d * d))), nn: n }; });
  for (const b of base) { const l = b.d[0] || b.d[1] || b.d[2] ? dirIn(f, b.d) : [0, 0, 0], r = Math.hypot(l[0], l[1], l[2]) * f.s * (1 + (base.spread ?? 0) * b.w), x0 = dot(l, A), y0 = dot(l, T), m = Math.hypot(x0, y0), s = skin(m > 1e-9 ? (x0 / m) * r : 0, m > 1e-9 ? (y0 / m) * r : 0), i = (v0 + b.i) * 3; for (let k = 0; k < 3; k++) bag.P[i + k] = lerp(bag.P[i + k], s.p[k] - s.nn[k] * under, b.w); }
}
/** the skin runs on: a guest wears its host's colour at its foot and comes into its own as it leaves */
function blend(bag, v0, q, r, c) { const far = r * 2.6, id = bag.tints.push(c) - 1; for (let v = v0; v < bag.count; v++) { const i = v * 3, d = Math.hypot(bag.P[i] - q.p[0], bag.P[i + 1] - q.p[1], bag.P[i + 2] - q.p[2]) / far; if (d < 1 && bag.TW[v] === 0) { bag.TK[v] = id; bag.TW[v] = 1 - sm((d - 0.3) / 0.7); } } }
/** the last of it: where something still dips, everything standing over that place is lifted together, by a smooth sheet of lifts over the ground: a column moves as one, so nothing is flattened and nothing crosses. The hold is the only part that goes under */
function settle(bag, size, ground, out) {
  const n = bag.count, P = bag.P, ok = -0.003 * size, c = size / 24, rad = 3; let dip = 0, x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; const G = (i) => (ground ? ground(P[i], P[i + 2]) : 0);
  for (let v = 0; v < n; v++) { const i = v * 3; x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); z0 = Math.min(z0, P[i + 2]); z1 = Math.max(z1, P[i + 2]); if (bag.PT[v] !== PART.holdfast) dip = Math.min(dip, P[i + 1] - G(i)); } out.dip = -dip / size; if (dip >= ok) return;
  x0 -= c * (rad + 1); z0 -= c * (rad + 1); const W = Math.ceil((x1 - x0) / c) + rad + 3, H = Math.ceil((z1 - z0) / c) + rad + 3; let A = new Float32Array(W * H);
  for (let v = 0; v < n; v++) { if (bag.PT[v] === PART.holdfast) continue; const i = v * 3, d = ok - (P[i + 1] - G(i)); if (d > 0) { const k = Math.round((P[i] - x0) / c) + W * Math.round((P[i + 2] - z0) / c); if (d > A[k]) A[k] = d; } }
  /* the widest need spreads over its neighbours, then is smoothed over one cell less, so no place is left short */
  const pass = (r, max) => { for (const step of [1, W]) { const B = new Float32Array(W * H), len = step === 1 ? W : H; for (let k = 0; k < W * H; k++) { const at = step === 1 ? k % W : Math.floor(k / W); let q = 0; for (let j = -r; j <= r; j++) { const x = A[k + (Math.max(0, Math.min(len - 1, at + j)) - at) * step]; q = max ? Math.max(q, x) : q + x / (2 * r + 1); } B[k] = q; } A = B; } }; pass(rad, true); pass(1, false); pass(1, false);
  for (let v = 0; v < n; v++) { if (bag.PT[v] === PART.holdfast) continue; const i = v * 3, u = (P[i] - x0) / c, w = (P[i + 2] - z0) / c, a = Math.floor(u), b = Math.floor(w), k = a + W * b; P[i + 1] += lerp(lerp(A[k], A[k + 1], u - a), lerp(A[k + W], A[k + W + 1], u - a), w - b); }
}

/** what stands on a body: each guest picks its sockets, is grown a few times over (never one copy repeated), and is set down at its host's flex */
function* guests(bag, K, socks, R, cx) {
  const o_down = cx.gravity ?? [0, -1, 0];   /* a guest feels its host's gravity, not its host's drift */
  const { lod } = cx;
  for (let gi = 0; gi < K.guests.length; gi++) {
    const g = K.guests[gi], S0 = R.fork('g' + gi), size = g.size * K.size, wide = size * (g.plan === 'strap' && g.fan ? 0.8 : g.plan === 'strap' ? Math.sqrt(g.girth) * 0.8 : g.plan === 'radial' ? Math.max(g.girth, g.reach * 1.2) : Math.max(g.girth, 0.04)), want = Math.max(1, Math.round(g.n * (1 - (K.thinned ?? 0)))), th = want <= 8 ? { n: size < lod.tol * 1.6 ? 0 : want, grow: 1 } : lod.thin(want, wide), m = th.n; /* a few big parts are the plant's outline: none is dropped and none swells far off; the level is met with coarser parts */ if (!m || size < lod.tol * 1.6) continue;
    const all = g.at === 'rim' ? socks.rimAt?.(want, S0() * TAU, socks.chains ? { groups: g.groups, polar: 0.35 + g.from } : 0.5) ?? [] : g.at === 'surface' ? socks.surface(want, { from: g.from, to: g.to, place: g.symmetry === 'radial' ? 'spiral' : g.symmetry, pair: g.symmetry === 'bilateral', fold: g.fold, only: g.symmetry === 'none' ? undefined : 'all', byArea: g.symmetry === 'none' }) : g.at === 'inside' && socks.inside?.length ? socks.inside : g.at === 'foot' ? socks.foot : socks.tip.length <= want ? socks.tip : Array.from({ length: want }, (_, i) => socks.tip[Math.floor((i * socks.tip.length) / want)]), cnt = Math.min(all.length, Math.max(1, Math.round((all.length * m) / want))), at = cnt >= all.length ? all.map((q, i) => ({ ...q, gi: i })) : Array.from({ length: cnt }, (_, i) => { const j = Math.floor(((i + 0.5) * all.length) / cnt); return { ...all[j], gi: j }; });   /* the same places on every level: a coarser one keeps some of them */
    const long = (g.plan === 'strap' && !g.fan) || g.plan === 'stem', wider = long ? Math.min(3, th.grow ** 1.6) : 1, bigger = long ? 1 : Math.min(Math.max(1.12, 1 + 0.06 * K.size / size), th.grow ** 0.8);   /* blades and stalks that stand for their dropped neighbours grow wider, never longer, and a bloom or a head hardly bigger (small polyps as before: 6 % of the plant at most): the posidonia stood 0.88 m near and 1.25 m far */
    const uniq = Math.min(at.length, at.length <= 10 || (at.length <= 48 && (g.drift > 0 || g.droop > 0.5 || K.creep > 0)) ? at.length : lod.level < 2 ? 6 : 3), bank = new Map(); if (!at.length) continue;
    for (let i = 0; i < at.length; i++) {
      const q = at[i], gi = q.gi, S = S0.fork(gi), t = q.s ?? q.cu ?? 0.5, run = cl((t - g.from) / Math.max(0.01, g.to - g.from), 0, 1); let N = q.n, T = q.t; if (g.tilt && g.at !== 'tip') { const ax = q.axis ?? q.up ?? q.t, c = cl(g.tilt * S.v(0.2 * K.irregular), -1.55, 1.55); N = norm(add(mul(q.n, Math.cos(c)), mul(ax, Math.sin(c)))); T = ax; }
      const scale = bigger * S.v(0.1 + 0.3 * g.irregular) * (g.fall >= 0 ? lerp(1, 1 - 0.85 * g.fall, run) : lerp(1 + 0.85 * g.fall, 1, run)) * lerp(1, Math.sin(Math.PI * cl(run, 0.06, 0.94)) ** 0.7, g.swell) * (g.at === 'tip' && socks.tip.length > 1 ? 1 : 1);
      let f = frameOf({ ...q, n: N, t: T }, { scale, roll: g.face + S.s() * 0.25 * g.irregular, sink: Math.min(q.r * 0.4, size * 0.03) }), key = uniq >= at.length ? gi : gi % uniq; let it = bank.get(key);
      let up = (cx.floorAt ?? cx.floorG)?.up, h0 = (cx.floorAt ?? cx.floorG)?.h0 ?? 0; if (up && cx.ground) { const e = K.size * 0.04, x = f.o[0], z = f.o[2], g = cx.ground(x, z); up = norm([cx.ground(x - e, z) - cx.ground(x + e, z), 2 * e, cx.ground(x, z - e) - cx.ground(x, z + e)]); h0 = -dot([x, g, z], up); }   /* on a slope, the ground as it lies under this one */
      const lowOK = -0.006 * K.size; let own = key;
      if (up && dot(f.Y, up) < 0.6 && h0 + dot(f.o, up) < size * f.s) { own = 'own' + gi; it = bank.get(own); }   /* a copy that could reach the ground is grown for its own place, by where it stands and never by this level's points */
      if (!it) { const open = q.mouth && g.plan === 'radial' ? Math.min(g.open, Math.max(0, (Math.atan2(q.mouth.r, Math.max(1e-6, q.mouth.d - g.bodyH * size * scale)) - 0.1) / 1.5)) : g.open;   /* arms that rise through a throat stay inside it until they are out of the mouth, then bend away */
        it = yield* build({ ...g, girth: g.girth * wider, open, bend: g.bend + (g.open - open) * 0.9, size, seed: Math.floor(S0.fork('k' + key)() * 1e6) + 1, stage: K.stage === 1 ? g.stage : cl(K.stage + g.stage - 1, 0, 2) }, lodFor(lod, size), { due: cx.due, max: cx.max, memo: cx.memo, guest: { role: q.role, r: q.r / f.s, foot: g.foot ?? 0.5 }, down: dirOut(f, o_down), stream: dirOut(f, cx.stream), ground: null, floorAt: (cx.floorAt ?? cx.floorG) ? { up: dirOut(f, (cx.floorAt ?? cx.floorG).up), h0: Math.max(0, h0 + dot(f.o, up)) / f.s } : null, fade: K.fade }); bank.set(own, it); }
      if (up && lowOf(it.bag, f, up, h0) < lowOK) { const best = raised(it.bag, f, up, h0, lowOK); if (best.l < -0.03 * K.size) continue; f = best.f; }   /* bent up from its foot; one with no room at all is not grown */
      const v0 = bag.count; bag.append(it.bag, f, S()); if (it.socks.base) seat(bag, v0, it.socks.base, q, f, lod.tol); if (cx.paint && !g.borrow) blend(bag, v0, q, (it.socks.base?.r ?? size * 0.05) * f.s, paintAt(cx.paint, q.cu ?? 0.5)); if (bag.I.length > (cx.max ?? Infinity)) throw OVER; if (cx.due?.()) yield;
    }
  }
}

/* HOW MUCH THERE IS TO GROW, before any of it is grown: the lengths of stem, blade and arm a genome asks for. Every slider at its end asks for billions; no creature we drew asks for 15,000. Past MOST, or past
 * OWN for one body, it loses some: a division, some of a crowd, some arms, the same on every level, so its levels stay one creature */
const MOST = 16000, OWN = 320, TOP = 1e9;
export function strands(K) {
  let n = 1; if (K.borrow) return 120;
  if (K.plan === 'stem' || (K.plan === 'strap' && !(K.fan > 0))) { let g = 1; for (let i = 0; i < K.forks && n < TOP; i++) { g *= K.plan === 'stem' && K.dominance >= 0.5 && i ? Math.max(1, K.split * 0.55) : K.split; n += g; } if (K.plan === 'stem' && K.fill > 0) n += 260 * K.fill; }
  else if (K.plan === 'radial') n = 1 + K.arms * (1 + K.pinnules * 0.06); else n = K.plan === 'tube' ? 30 : 14; return Math.min(TOP, n + K.bladders * 0.5);   /* a vessel or a ruffled sheet is as much work as some dozens of stems */
}
export const partsOf = (K) => Math.min(TOP, K.count * (strands(K) + K.guests.reduce((s, g) => s + g.n * partsOf(g), 0)));
const slimBody = (K, own) => { let k = K; for (let i = 0; i < 60 && strands(k) > own; i++) k = k.plan === 'stem' && k.fill > 0.25 ? { ...k, fill: k.fill * 0.75 } : k.forks > 0 && (k.plan === 'stem' || k.plan === 'strap') ? (k.split > 3 ? { ...k, split: Math.max(2, Math.floor(k.split * 0.7)) } : { ...k, forks: k.forks - 1 }) : { ...k, arms: Math.ceil(k.arms * 0.8), pinnules: Math.floor(k.pinnules * 0.85), bladders: Math.floor(k.bladders * 0.6), fill: k.fill * 0.7 }; return k; };
export function bounded(K0, most = MOST, own = OWN) {
  let K = { ...slimBody(K0, own), guests: K0.guests.map((g) => bounded({ ...g, guests: g.guests ?? [] }, most / 4, own * 0.44)) };
  for (let i = 0; i < 60 && partsOf(K) > most; i++) { const w = K.guests.map((g) => g.n * partsOf(g)), top = w.reduce((m, x, j) => (x > (w[m] ?? 0) ? j : m), 0), body = strands(K); if (w.length && w[top] > body && K.guests[top].n > 1) K = { ...K, guests: K.guests.map((g, j) => (j === top ? { ...g, n: Math.max(1, Math.floor(g.n * 0.75)) } : g)) }; else if (K.count > 1) K = { ...K, count: Math.max(1, Math.floor(K.count * 0.75)) }; else K = slimBody(K, body * 0.7); }
  return K;
}
/* a creature with more parts than any tolerance can hold inside the cap loses some of them too. The cap is a promise */
const leaner = (K, by = 0.75) => bounded(K, Math.max(1, partsOf(K) * by), Math.max(2, strands(K) * (0.5 + by / 2)));
/* what is left when nothing else came in time: the body alone, one division, unfolded */
const plain = (K) => ({ ...slimBody({ ...K, ruffle: 0, fill: 0, forks: Math.min(1, K.forks), split: Math.min(3, K.split), bladders: 0, pinnules: Math.min(6, K.pinnules), arms: Math.min(16, K.arms) }, 24), count: Math.min(5, K.count), guests: [] });
/* a level already far over its cap is dropped as soon as it shows: the next, coarser growth starts at once */
const OVER = new Error('living: over the cap'), SLOW = new Error('living: out of time');
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
/*
 * THE CLOCK IS THE STAGE'S ALONE (the review of 0f6092f44). A level that is placed, saved or stored is a rule of its knobs and seed, bounded by the count of its parts, the same bytes on every machine: it has no clock.
 * what it waits between slices is not counted): past it, it grows again coarser, then with fewer parts, at the last the body alone, and says so (mesh.cut). A cut mesh
 * is never kept under a level's own key (full.js, coral/mesh-off.js). A draft always has a clock and is never asked for by anything that places
 */
export const STAGE = { draft: 50, hero: 3200 };
/** the genome's own size decides every tolerance; a tuft or a creeping mat is judged by its reach */
export function* growSteps(genome, level = 'near', o = {}) {
  const draft = level === 'draft'; let name = draft ? 'mid' : typeof level === 'string' ? level : LEVELS[level];
  const cap = CAPS[draft ? 'near' : name], slice = o.slice ?? 10, limit = o.clock ?? (draft ? STAGE.draft : Infinity), asked = resolve(genome); let K = bounded(asked, draft ? 400 : MOST, draft ? 120 : OWN), lean = !draft && partsOf(K) < partsOf(asked);
  let t0 = now(), q = o.q ?? (draft ? 0.7 : 1), guard = 0, longest = 0, res = null, steps = 0, spent = 0, dead = limit * 0.62, tries = 0, cut = false;
  const due = () => { const t = now() - t0; if (spent + t > dead) throw SLOW; return t >= slice; }, rest = () => { const t = now() - t0; longest = Math.max(longest, t); spent += t; steps++; }, run = function* (it) { let r = it.next(); while (!r.done) { if (due()) { rest(); yield; t0 = now(); } r = it.next(); } return r.value; };
  const memo = new Map(); let lo = 0, hi = 0, back = 0, fits = null;   /* the coarsest detail that is too much, the finest that fits: a level uses what it may */
  for (;;) {
    let tris; try { res = yield* run(build(K, makeLod(name, K.size, q, 0, draft || tries > 0), { due, memo, ground: o.ground, max: cap * 3 * 2.4 })); tris = res.bag.I.length / 3; }
    catch (e) { if (e === SLOW) { cut = true; if (fits) { res = fits.res; q = fits.q; break; } lean = true; tries++; hi = lo = back = 0; const many = partsOf(K) > 1500; if (draft && tries === 1) { name = 'low'; q = 1; } else q *= many ? 0.8 : 0.5; if (tries > 2) { K = plain(K); q = Math.min(q, 0.4); } else if ((many && !draft) || tries > 1) K = leaner(K, 0.25);   /* from here on no sheet is looked over for crossings (what usually took the time); a big crowd loses some; a few heavy parts are drawn coarser */ dead = tries < 3 ? spent + (now() - t0) + limit * (draft ? 0.4 : 0.14) : Infinity; rest(); yield; t0 = now(); continue; } if (e !== OVER) throw e; tris = cap * 2.4; }
    if (tris <= cap) { hi = q; fits = { res, q }; if (draft || !lo || tris > cap * 0.7 || back >= 2) break; back++; q = Math.sqrt(lo * hi); }
    else { lo = q; if (hi) { if (back >= 2) { res = fits.res; q = fits.q; break; } back++; q = Math.sqrt(lo * hi); } else { if (guard >= 30) break; if (guard >= 6) { K = leaner(K, 0.5); lean = true; } q *= Math.max(0.35, Math.min(guard > 4 ? 0.7 : 0.86, Math.sqrt(cap / tris) * 0.93)); } }
    guard++; rest(); yield; t0 = now();
  }
  dead = Infinity; const mesh = yield* run(finishSteps(res.bag, { size: K.size, due, ao: o.ao ?? (draft ? 0 : tries && name === 'hero' ? 96 : { hero: 160, near: 128, mid: 72, low: 40 }[name]) })); rest();
  return Object.assign(mesh, { sockets: res.socks, hold: res.socks.hold, dip: res.socks.dip ?? 0, level: name, guard, q, longest, steps, lean, cut, grownMs: spent, over: mesh.tris > cap });
}
export function grow(genome, level, o = {}) { const it = growSteps(genome, level, { ...o, slice: o.slice ?? Infinity }); let r = it.next(); while (!r.done) r = it.next(); return r.value; }
export async function growAsync(genome, level, o = {}) { const it = growSteps(genome, level, o); let r = it.next(); while (!r.done) { if (o.signal?.aborted) { it.return(); throw Object.assign(new Error('aborted'), { name: 'AbortError' }); } await new Promise((k) => setTimeout(k, 0)); r = it.next(); } return r.value; }

