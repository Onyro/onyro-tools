// living/plans/strap.js: PLAN "strap": a blade that grows along a line (kelp, wrack, eelgrass, iris, agave, a palm leaflet) or fans out from its foot (sea lettuce, a petal, a sea pen's leaf). One middle surface with a thickness a vertex, closed by skin.js slab: midrib, grown ruffled edges, tears, and ONE splitting mechanism: at a split the last row is cut into slices and every slice goes on as a strap of its own, so a frond torn into seven fingers and a wrack forking four times are the same code and one skin, with no join to hide. Retires, once the carpets route to it: strap(cx, K) writes one strap with its foot at the origin; cx: { bag, lod, R, paint, down, part } -> { sockets: { foot, tip, rim, surface } }
import { cl, sm, norm, cross, dot, sub, add, mul, lerp, lerp3, len3, rotAbout, growSpine, spineAt, framesOf, grownRim, slabSteps, noise3, rng } from '../skin.js';
import { PART } from '../contract.js';

/** the half width along a strap, 0..1 of its widest: narrow at the foot (neck), widest at `widest`, then parallel sides (taper 0) to a lance (taper 1), always closing on a round tip */
export function outline(t, K) {
  const w = K.widest, up = sm(t / Math.max(0.02, w)), base = lerp(K.neck, 1, up), k = lerp(14, 1.25, sm(K.taper) ** 0.7), u = cl((t - w * 0.6) / (1 - w * 0.6), 0, 1);
  return base * Math.sqrt(Math.max(0, 1 - u ** k));
}
const tearsOf = (R, n, amt) => Array.from({ length: n }, () => ({ t: 0.22 + 0.7 * R(), s: R() < 0.5 ? -1 : 1, d: amt * (0.35 + 0.65 * R()), w: 0.012 + 0.02 * R() }));

/** everything the middle surface collects before it becomes a slab */
function sheet() { const m = { P: [], T: [], th: [], uv: [], cu: [], fx: [] }; m.v = (p, th, u, v, cu, fx) => { m.P.push(p); m.th.push(th); m.uv.push([u, v]); m.cu.push(cu); m.fx.push(fx); return m.P.length - 1; }; return m; }
/** the band between two open rows; a below b, u rising to the right, seen from the front (+N = B x T ... the front is the side the frame's Y looks to) */
function band(m, a, b) {
  const A = a.length - 1, B = b.length - 1; let i = 0, j = 0;
  if (A === B) { for (let k = 0; k < A; k++) { if (k < A / 2) m.T.push(a[k], a[k + 1], b[k + 1], a[k], b[k + 1], b[k]); else m.T.push(a[k], a[k + 1], b[k], a[k + 1], b[k + 1], b[k]); } return; }
  while (i < A || j < B) { if (j >= B || (i < A && (i + 1) / A <= (j + 1) / B)) { m.T.push(a[i], a[i + 1], b[j]); i++; } else { m.T.push(a[i], b[j + 1], b[j]); j++; } }
}

export function* strap(cx, K0) {
  /* far off, the last divisions are smaller than a pixel: fewer of them, the same reach and the same cover */
  const most = [9, 9, 5, 4][cx.lod.level] - (cx.lod.q < [0, 0.45, 0.45, 0.3][cx.lod.level] ? 1 : 0), K = K0.forks > most ? { ...K0, forks: Math.max(1, most), forks0: K0.forks, girth: K0.girth * 1.25 } : K0;
  const { bag, lod, R } = cx, L = K.size, W = K.girth * L, thick = Math.max(K.wall * W, L * 0.0009), limp = K.flex, m = sheet(), socks = { foot: [], tip: [], rim: [], surface: null }, spines = [];
  const flexAt = (s) => limp * L * 0.6 * (s ** 1.6) , down = cx.down ?? [0, -1, 0], q0 = bag.count;
  bag.begin(cx.part ?? PART.blade, R(), cx.paint, 'sheet');
  socks.foot.push({ role: 'foot', p: [0, 0, 0], n: [0, 1, 0], t: [0, 0, 1], r: W * K.neck / 2, fx: 0, cu: 0 });
  if (K.fan > 0) { yield* fan(cx, K, m, L, thick, flexAt, socks); }
  else {
    const splitTo = K.forks > 0 ? 1 : 0, share = K.forks > 0 ? K.splitAt : 1;
    const g = { cx, K, m, near: [], thick, flexAt, socks, down, spines, total: L }; let gen = [{ from: [0, 0, 0], dir: norm([Math.sin(K.lean), Math.cos(K.lean), 0]), nrm: [0, 0, 1], len: L * share, half: W / 2, gen: 0, s0: 0, row: null, seed: R(), cu0: 0, cu1: splitTo ? share : 1 }];
    /* one division at a time: every length of a generation finds its line before any of them gets its width, so sisters and cousins share the room there is */
    while (gen.length) { g.next = []; for (const s of gen) lineOf(g, s); for (const s of gen) yield* segment(g, s); gen = g.next; }
  }
  const cut = yield* slabSteps(bag, m, { due: cx.due, room: K.ruffle > 0.05 && !lod.draft, clean: !lod.draft && (K.ruffle > 0.05 || K.forks > 0 || Math.abs(K.curl) + Math.abs(K.twist) > 2) }); bag.cur.rounds = cut.rounds;
  bag.end();
  /* sockets on the blade's face: a pair either side of the midrib, by the spine they sit on (bladders, epiphytes) */
  socks.surface = (n, o = {}) => { const out = [], from = o.from ?? 0.15, to = o.to ?? 0.9, total = spines.reduce((s, x) => s + x.len, 0); if (!spines.length) return out;
    for (let i = 0; i < n; i++) { const pair = o.pair ? i >> 1 : i, np = o.pair ? Math.ceil(n / 2) : n; let at = (from + (to - from) * ((pair + 0.5 + 0.5 * (o.jitter ?? 0.5) * R.s()) / np)) * total, k = 0; while (k < spines.length - 1 && at > spines[k].len) { at -= spines[k].len; k++; }
      const sp = spines[k], t = cl(at / sp.len, 0.04, 0.96), a = spineAt(sp.S, t), f = sp.F[Math.round(t * (sp.F.length - 1))], sd = o.pair ? (i & 1 ? 1 : -1) : R() < 0.5 ? -1 : 1, x = sd * (o.off ?? 0.5) * sp.half * sp.w(t), lay = o.flat ? 0 : 1;
      out.push({ role: 'surface', p: add(a.p, mul(f.X, x)), n: lay ? norm(add(mul(f.Y, 1), mul(f.T, 0.2))) : f.T, t: lay ? f.T : f.Y, r: sp.half * sp.w(t), fx: flexAt((sp.s0 + t * sp.len) / L), cu: t }); }
    return out; };
  return socks;
}

/** the line one length grows along. A division looks for room: of a few ways to tilt out of its sheet it takes the one that stays furthest from everything already grown, and `free` is that room, step by step */
function lineOf(g, s) {
  const { cx, K, down } = g, last = s.gen >= K.forks, up = cx.floorAt; cx.due?.(); s.id = g.ids = (g.ids ?? 0) + 1; let best = null;
  for (const q of s.tilt ? [1, -1, 2, -2, 3, -3] : [0]) {
    const R = rng(Math.floor(s.seed * 1e9)), dir = q ? rotAbout(s.dir, s.X, s.tilt * q) : s.dir, nrm = q ? rotAbout(s.nrm, s.X, s.tilt * q) : s.nrm;
    const S = growSpine({ len: s.len, n: 26, from: s.from, dir, side: nrm, bend: K.bend * (s.gen ? 0.5 : 1) * R.v(K.irregular), curl: last ? K.curl * R.v(K.irregular * 0.7) : 0, droop: K.droop * (s.gen ? 0.8 : 1), down, wander: K.wander * (s.gen ? 0.6 : 1), floor: up, room: up ? s.half * Math.abs(dot(norm(cross(nrm, dir)), up.up)) * 0.9 : 0, seed: Math.floor(R() * 1e6) });
    let score = Infinity; for (let i = 6; i < S.length; i += 3) score = Math.min(score, Math.min(nearest(g.near, S[i].p, null, 0), s.half * 4) + (i < 9 ? s.half : 0)); score *= 1 - 0.04 * Math.abs(q);
    if (!best || score > best.score) best = { S, nrm, dir, score, tw: K.twist * (last ? 1 : 0.4) * R.v(0.4) * (R() < 0.5 ? -1 : 1) };
  }
  s.S = best.S; const F = framesOf(s.S.map((q) => q.p), norm(cross(best.nrm, best.dir))); if (best.tw) for (let i = 0; i < F.length; i++) { const X = rotAbout(F[i].X, F[i].T, best.tw * (i / (F.length - 1)) ** 1.3); F[i] = { T: F[i].T, X, Y: cross(F[i].T, X) }; } s.F = F;
  for (let i = 0; i < s.S.length; i += 2) g.near.push(s.S[i].p[0], s.S[i].p[1], s.S[i].p[2], s.id * 100 + i);
}
/** the distance to the nearest point already grown (near: x, y, z, id * 100 + step), its own line and its parent's join left out */
function nearest(N, p, s, i) { let d = Infinity; for (let k = 0; k < N.length; k += 4) { const x = N[k] - p[0], y = N[k + 1] - p[1], z = N[k + 2] - p[2], l = x * x + y * y + z * z; if (l >= d) continue; if (s) { const id = Math.floor(N[k + 3] / 100); if (id === s.id || (id === s.up && (i < 6 || N[k + 3] % 100 > 12))) continue; } d = l; } return Math.sqrt(d); }
/** half the distance to whatever else grew there: both sides keep to it, so no two lengths of a frond pass through each other. Its own parent counts only past the join */
function roomAt(g, s) { return s.S.map((p, i) => Math.min(1e6, nearest(g.near, p.p, s, i) * 0.5)); }

function* segment(g, s) {
  const { cx, K, m, thick, flexAt, socks, spines, total } = g, { lod } = cx, R = rng(Math.floor(s.seed * 1e9) + 5), last = s.gen >= K.forks, len = s.len, half = s.half;
  const S = s.S, F = s.F;
  /* a first length keeps its width to the split; a finger or the only length closes on its tip */
  /* an old blade ends where it broke: shorter, and square */
  const bk = R.fork('break'), broken = last && s.gen === 0 && bk() < K.torn * 0.9, whole = broken ? 0.45 + 0.45 * bk() : 1;
  const w = broken ? (t) => (s.gen ? 1 : outline(t * 0.7, { ...K, taper: 0 })) * (1 - 0.35 * sm((t - 0.93) / 0.07) - 0.5 * K.taper * t) : last ? (s.gen ? (t) => outline(0.28 + 0.72 * t, { ...K, neck: 1, widest: 0.3 }) * lerp(1, 1 - 0.35 * K.taper, t) : (t) => outline(t, K)) : (t) => lerp(s.gen ? 1 : outline(t * K.splitAt / Math.max(K.splitAt, 0.4), { ...K, taper: 0 }), 1, sm(t)) * (s.gen ? 1 : 1);
  spines.push({ S, F, w, half, len, s0: s.s0 }); const free = s.gen ? roomAt(g, s) : null;
  const Rr = R.fork('rim'), nl = Math.max(2, 1 + Math.round(((lod.level < 2 ? K.ruffleCount : K.ruffleCount * 0.6) * len) / total)), am = K.ruffle * (s.gen ? 0.75 : 1), rim = am > 0.02 && lod.level < 3 ? [grownRim({ waves: nl, amount: am, seed: Math.floor(Rr() * 1e5) }), grownRim({ waves: Math.max(2, Math.round(nl * (0.8 + 0.4 * Rr()))), amount: am * (0.75 + 0.25 * Rr()), seed: Math.floor(Rr() * 1e5) })] : null;
  const tears = lod.level < 2 ? tearsOf(R.fork('tear'), Math.round(K.torn * 7), K.torn) : [], kids = last ? 0 : K.split;
  /* the tessellation: rows follow the ruffle's own length, the bend, or the tears; columns the width, and always enough to hand every child its slice */
  const perWave = [9, 6, 4, 0][lod.level], rowsBend = Math.ceil(Math.max(lod.minRows, Math.min(24, 0.45 * Math.sqrt(len / lod.tol) * (0.25 + Math.abs(K.bend) + Math.abs(K.curl) + Math.abs(K.droop) * 0.6 + K.wander * 0.7 + Math.abs(K.twist) * 0.4)))), rowsAll = Math.max(rim ? Math.min(Math.round(perWave * nl * (0.7 + 0.8 * am)), Math.ceil(len / (lod.tol * 2.5))) : 0, rowsBend, tears.length ? [40, 22][lod.level] ?? 0 : 0, last ? Math.min([9, 6, 4, 3][lod.level], Math.max(2, Math.ceil(len / (lod.tol * 7)))) : 0), rows = Math.max(2, lod.rows(rowsAll));
  let cols = lod.level === 3 && !kids ? 1 : 2 * Math.round(cl(half / (lod.tol * (rim ? 9 : 16)), 1, rim ? [5, 4, 2, 1][lod.level] : [4, 3, 1, 1][lod.level])); if (K.midrib > 0.05 && lod.level < 2 && lod.shows(thick * K.midrib) && lod.q > 0.6) cols = Math.max(cols, 6);
  const colsEnd = kids ? Math.max(cols, kids * (lod.level < 2 ? 2 : 1)) : cols, ribW = 0.13, rowOf = [];
  const inner = s.row ? s.row.map((i) => m.P[i]) : null, blend = s.row ? Math.min(len * 0.45, half * 1.6) : 0;
  let prev = s.row; if (s.row) rowOf.push(s.row);
  for (let r = s.row ? 1 : 0; r <= rows; r++) {
    const t0 = r / rows, t = last ? 1 - (1 - t0) ** 1.35 * 1 : t0, isTip = last && !broken && r === rows, a = spineAt(S, t * whole), fi = Math.min(F.length - 1.001, t * whole * (F.length - 1)), i0 = Math.floor(fi), k0 = fi - i0, X = norm(lerp3(F[i0].X, F[i0 + 1].X, k0)), Y = norm(cross(a.d, X)), h = Math.min(half * Math.max(w(t), 0), free ? Math.max(lerp(free[i0], free[i0 + 1], k0) * 0.97 - thick * 0.8, thick * 0.8) : Infinity, s.hw ? s.hw + t * len * 0.9 : Infinity), nC = kids && r === rows ? colsEnd : cols, ids = [];
    const cut = (sd) => { let c = 1; for (const q of tears) if (q.s === sd) c = Math.min(c, 1 - q.d * Math.exp(-(((t - q.t) / q.w) ** 2))); return c; }, cL = cut(-1), cR = cut(1), sAll = (s.s0 + t * whole * len) / total;
    for (let c = 0; c <= nC; c++) {
      let x = (2 * c) / nC - 1; if (lod.level < 2 && nC >= 6 && K.midrib > 0.05) x = Math.sign(x) * Math.abs(x) ** 1.35; const xa = Math.abs(x), hh = h * (x < 0 ? cL : cR), e = xa ** 1.9;
      let p = add(a.p, mul(X, x * hh)), off = K.cup * (x * x - 0.33) * h * 0.9;
      if (rim) { const [ds, dn] = rim[x < 0 ? 0 : 1](t), g1 = Math.sin(Math.PI * cl(t * 1.02, 0, 1)) ** 0.35, scale = Math.min(1, h / half); off += dn * len * e * g1 * scale; p = add(p, mul(a.d, ds * len * e * g1 * scale)); }
      p = add(p, mul(Y, off));
      if (inner && blend > 0) { const b = sm((t * len) / blend); if (b < 1) { const fj = ((c / nC) * (inner.length - 1)), j = Math.min(inner.length - 2, Math.floor(fj)), base = add(lerp3(inner[j], inner[j + 1], fj - j), sub(a.p, S[0].p)); p = lerp3(base, p, b); } }
      const rib = K.midrib * Math.exp(-((x / ribW) ** 2)) * (1 - 0.65 * t * (last ? 1 : 0)) * (last ? 1 : sm((1 - t) / 0.22)) * (s.gen ? sm(t / 0.22) : 1), th = thick * (0.55 + 0.45 * (1 - xa ** 3)) * (1 + 3.2 * rib) * (last ? 1 - 0.35 * t : 1);
      ids.push(m.v(p, th, (x + 1) / 2, t * len, cl(lerp(s.cu0, s.cu1, t) + 0.0 * xa, 0, 1), flexAt(sAll)));
      if (isTip) break;
    }
    if (isTip) { /* the tip row is a round end: outline() is 0 there, so the last ring folds to one point */
      const c = ids[0]; m.P[c] = lerp3(m.P[prev[0]], m.P[prev[prev.length - 1]], 0.5).map((v, k) => lerp(v, spineAt(S, 1).p[k], 0.85)); for (let j = 0; j < prev.length - 1; j++) m.T.push(prev[j], prev[j + 1], c); rowOf.push(ids); continue; }
    if (prev) band(m, prev, ids); prev = ids; rowOf.push(ids);
  }
  if (cx.due?.()) yield;
  const end = spineAt(S, 1), fe = F[F.length - 1];
  if (last) { socks.tip.push({ role: 'tip', p: end.p, n: end.d, t: fe.Y, r: half * w(0.7), fx: flexAt((s.s0 + len) / total), cu: 1 }); return; }
  /* the split: each child takes a slice of the last row and turns away from its sisters */
  const n = kids, per = colsEnd / n;
  for (let c = 0; c < n; c++) {
    /* where a child begins comes from the line, never from this level's rows: every level grows the same frond */
    const a = Math.round(c * per), b = Math.round((c + 1) * per), row = prev.slice(a, b + 1), H1 = Math.min(half * Math.max(w(1), 0), free ? Math.max(free[free.length - 1] * 0.97 - thick * 0.8, thick * 0.8) : Infinity), hw = H1 / n, mid = add(end.p, mul(fe.X, ((2 * c + 1) / n - 1) * H1)), u = n > 1 ? (2 * c) / (n - 1) - 1 : 0;
    const turn = (K.spread / 2) * u * R.v(K.irregular * 0.5), tilt = (n > 2 ? (c & 1 ? 1 : -1) * 0.22 : (R() < 0.5 ? -1 : 1) * 0.3) * (0.5 + R()) * (0.5 + K.irregular), stub = s.gen >= 1 && R() < K.irregular * 0.22;
    const left = total * (1 - K.splitAt), f0 = K.forks0 ?? K.forks, fall = K.falloff ** s.gen * (K.forks0 && s.gen + 1 >= K.forks ? 1.7 : 1), cl0 = (f0 > 1 ? (left / f0) * 1.35 * fall : left) * (1 - K.irregular * 0.55 * R()) * (n > 2 ? 1 - 0.16 * Math.abs(u) : 1);
    g.next.push({ from: mid, dir: norm(rotAbout(end.d, fe.Y, turn)), nrm: fe.Y, X: fe.X, tilt, up: s.id, hw: hw * 0.98, len: Math.max(cl0 * (stub ? 0.45 : 1), hw * 2.5), half: hw * (n > 2 ? lerp(0.92, 0.6, K.taper) : lerp(1.8, 1.2, K.taper)), gen: stub ? K.forks : s.gen + 1, s0: s.s0 + len, row, seed: R(), cu0: s.cu1, cu1: s.gen + 1 >= K.forks || stub ? 1 : lerp(s.cu1, 1, 1 / (K.forks - s.gen)) });
  }
}

/** a sheet that grows outward from its foot: rows are arcs, each longer than the last; the outline has lobes and notches, the rim is one grown line round the whole edge */
function* fan(cx, K, m, L, thick, flexAt, socks) {
  const { lod, R } = cx, ang = K.fan, S = growSpine({ len: L, n: 24, dir: norm([0, Math.cos(K.lean), Math.sin(K.lean)]), side: [0, 0, 1], bend: K.bend, curl: K.curl, droop: K.droop, down: cx.down ?? [0, -1, 0], wander: K.wander * 0.5, floor: cx.floorAt, seed: Math.floor(R() * 1e6) }), F = framesOf(S.map((q) => q.p), [1, 0, 0]);
  const arc = ang * L * 0.8, waves = Math.max(3, Math.round(K.ruffleCount * (lod.level < 2 ? 1 : 0.6))), ripples = K.ruffle > 0.02 ? [R(), R()] : null /* drawn on every level, or a coarser one's notches, lobes and lean come out another plant's (the sea lettuce was 0.18 m near and 0.23 m far) */, rim = ripples && lod.level < 3 ? grownRim({ waves, amount: K.ruffle, seed: Math.floor(ripples[0] * 1e5) }) : null, rim2 = rim && lod.level < 2 ? grownRim({ waves: Math.max(3, Math.round(waves * 0.26)), amount: Math.min(1, K.ruffle * 1.1), seed: Math.floor(ripples[1] * 1e5) }) : null;
  const k1 = R() * 9, notch = Array.from({ length: Math.round(2 + 4 * K.torn + 3 * K.irregular) }, () => ({ u: 0.1 + 0.8 * R(), d: (0.1 + 0.45 * R()) * (0.3 * K.irregular + K.torn), w: 0.016 + 0.026 * R() })), lob = K.irregular * 0.42;
  const rad = (u) => { const e = 1 - (Math.abs(2 * u - 1) ** 3.2) * 0.5; let r = (1 - lob * 0.5 + lob * Math.sin(u * 7.3 + k1) * 0.55 + lob * 0.35 * Math.sin(u * 17.1 + k1 * 3)) * e; if (lod.level < 3) for (const q of notch) r *= 1 - q.d * Math.exp(-(((u - q.u) / q.w) ** 2)); return r; };
  const outer = Math.min(arc / (lod.tol * 2.2), lod.rows(rim ? waves * [15, 9, 4, 0][lod.level] || 4 : [28, 18, 10, 4][lod.level])), rows = Math.max(2, Math.min(Math.ceil(L / (lod.tol * 5)), lod.rows(rim ? [16, 10, 6, 3][lod.level] : [9, 7, 4, 3][lod.level]))); let prev = null;
  for (let r = 0; r <= rows; r++) {
    const w = r / rows, t = w ** 0.85, ids = []; let n = Math.max(2, Math.round(outer * (0.12 + 0.88 * t ** 1.1))); if (r && prev && n < prev.length - 1) n = prev.length - 1;
    for (let c = 0; c <= n; c++) {
      const u = c / n, e = t ** 4.2, ew = Math.sin(Math.PI * u) ** 0.6, rm = rim ? rim(u) : null, th = (u + (rm ? rm[0] * e * ew : 0) - 0.5) * ang, rr = Math.max(0.02, t) * rad(u), own = arc * rad(u), f = F[Math.round(cl(Math.cos(th) * rr, 0, 1) * (F.length - 1))];
      /* the sheet bends as the spine bends: a point sits at its own height on the spine, then out along the row */
      const x = Math.sin(th) * rr * L * lerp(K.girth, 1, 0.15), y = Math.cos(th) * rr, base = y >= 0 ? spineAt(S, y).p : mul(S[0].d, y * L); let p = add(base, mul(f.X, x)), Y = f.Y, off = K.cup * (x * x) / L * 1.4;
      if (rm) off += rm[1] * own * e * ew;
      if (rim2) off += rim2(cl(u + 0.03 * Math.sin(k1), 0, 1))[1] * own * t ** 1.9 * ew * 0.7; off += (noise3(u * 5.5 + k1, t * 3.2, 1, 3) + 0.5 * noise3(u * 13 + k1, t * 7, 2, 4) - 0.75) * L * 0.16 * K.ruffle * t;
      p = add(p, mul(Y, off));
      ids.push(m.v(p, thick * (1.25 - 0.75 * t), u, rr * L, t, flexAt(rr)));
    }
    if (prev) band(m, prev, ids); prev = ids; if (cx.due?.()) yield;
  }
  /* the bottom: where an edge would sink, that whole side of the sheet is lifted, its ripples kept as they are (pressing them flat would push them through each other) */
  if (cx.floorAt) { const U = cx.floorAt.up, NB = 48, Yf = F[F.length >> 1].Y, s0 = Yf[0] * U[0] + Yf[1] * U[1] + Yf[2] * U[2], k0 = Math.sign(s0 || 1) / Math.max(0.4, Math.abs(s0)), Q = [Yf[0] * k0, Yf[1] * k0, Yf[2] * k0],   /* off its own face, so a point never slides past its neighbour */
     need = new Float32Array(NB + 1), y = (p) => cx.floorAt.h0 + p[0] * U[0] + p[1] * U[1] + p[2] * U[2]; for (let i = 0; i < m.P.length; i++) { const k = Math.round(m.uv[i][0] * NB), w = m.cu[i] ** 1.4, d = L * 0.015 - y(m.P[i]); if (d > 0 && w > 0.02) need[k] = Math.max(need[k], d / Math.max(w, 0.12)); }
    let A = need; for (let pass = 0; pass < 3; pass++) { const B2 = new Float32Array(NB + 1); for (let k = 0; k <= NB; k++) { let q = 0; for (let j = -4; j <= 4; j++) { const x = A[Math.max(0, Math.min(NB, k + j))]; q = pass ? q + x / 9 : Math.max(q, x); } B2[k] = q; } A = B2; }
    for (let i = 0; i < m.P.length; i++) { const f = m.uv[i][0] * NB, k = Math.min(NB - 1, Math.floor(f)), h = lerp(A[k], A[k + 1], f - k) * m.cu[i] ** 1.4; if (h > 0) m.P[i] = add(m.P[i], [Q[0] * h, Q[1] * h, Q[2] * h]); } }
  const N = prev.length; for (let k = 1; k < 8; k++) { const i = prev[Math.floor((k / 8) * (N - 1))]; socks.rim.push({ role: 'rim', p: m.P[i], n: norm(sub(m.P[i], [0, 0, 0])), t: F[F.length - 1].Y, r: thick, fx: m.fx[i], cu: 1 }); }
  socks.tip.push({ role: 'tip', p: m.P[prev[N >> 1]], n: S[S.length - 1].d, t: F[F.length - 1].Y, r: thick * 3, fx: flexAt(1), cu: 1 });
}
