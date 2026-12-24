// The rig of the vessel family: masts, booms, a gaff, a bowsprit, spreaders and the standing rigging (forestay, backstay, shrouds and lowers, a triatic between two masts, a bobstay),
// and the sails, set or furled. Set, a sail is cloth curved by the wind: camber deepest at 40 % of the chord, twist that opens the head, roach on the leech, panels with double-stitched
// seams, tapes along the leech and foot, corner patches, battens, wrinkles fanning from the clew and a slight flutter at the leech. Furled, the main lies flaked on its boom under a cover
// with lazy jacks, and the headsail is rolled on its stay with the sail's edge spiralling round the UV strip. One grammar for a sloop, a ketch, a gulet's ketch and a catamaran's sloop:
// rules over the hull form (kit/hull.js hullForm) and its house (kit/superstructure.js houseOf), never a fixed boat. Pure JavaScript on the hard kit's Part: a Worker, Node and the page.
//   RIG_SCHEMA                         the knobs, merged into the hull family's (HULL_SCHEMA); masts 0 leaves a boat without a rig, as before
//   rigOf(F) -> { masts, booms, gaffs, sails, furls, stays, shrouds, spreaders, heel }   the plan in numbers (a page can ask where the sails are and how far the boat heels)
//   rigInto(b, F, labels, { q, lod })  labels { spar, fittings (wires and blocks), sail, seam, cover }: everything into one Part, one label per piece
//   sailInto(b, { tack, head, peak, clew }, { camber, twist, lee, roach, battens, footShelf, labels: { sail, seam }, q })   one sail as cloth, both faces; any membrane with a luff can use it
// Ship-local axes as the hull's: +x aft (the bow toward -x), +y up with the waterline at 0, +z to starboard.
import { houseOf } from './superstructure.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a || 1e-9), 0, 1); return t * t * (3 - 2 * t); };
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(a[0], a[1], a[2]), unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const num = (d, desc, min, max, unit) => ({ type: 'number', default: d, min, max, desc, ...(unit ? { unit } : {}) });
const int = (d, desc, min, max) => ({ type: 'integer', default: d, min, max, desc });
const D2R = Math.PI / 180;

/** the knobs; masts 0 keeps every older boat bare */
export const RIG_SCHEMA = {
  masts: int(0, 'masts (0: no rig, 1: a sloop, 2: a ketch or a gulet)', 0, 2), mastH: num(15, 'main mast height above its step', 2, 60, 'm'),
  mastAt: num(0.4, 'main mast position, as a share of the length from the bow', 0.1, 0.75), mizzenAt: num(0.8, 'second mast position, as a share of the length from the bow', 0.3, 0.95),
  mizzenH: num(0.7, 'second mast height, as a share of the main mast', 0.3, 1.2), boom: num(0.36, 'main boom length, as a share of the hull length', 0.1, 0.7),
  boomH: num(1.4, 'boom height above the mast step', 0.4, 5, 'm'), fraction: num(0.88, 'where the forestay meets the mast, as a share of its height (1: masthead)', 0.6, 1),
  bowsprit: num(0, 'bowsprit beyond the stem', 0, 10, 'm'), jib: int(1, 'headsail: 0 none, 1 a jib, 2 an overlapping genoa', 0, 2),
  gaff: int(0, 'mainsail: 0 Bermudan (three-sided), 1 gaff (four-sided, on a gaff)', 0, 1), sails: int(1, 'sails: 0 bare spars, 1 furled (the main under its cover, the headsail rolled), 2 set and drawing', 0, 2),
  reef: num(0, 'mainsail reefed, as a share of its hoist', 0, 0.6), lee: int(1, 'the side the wind fills the sails toward (1: starboard, -1: port)', -1, 1),
  sheet: num(16, 'boom angle off the centre line when the sails are set', 0, 85, 'deg'), camber: num(0.11, 'sail depth, as a share of the chord', 0.02, 0.22),
  twist: num(12, 'the head of a set sail opens off the wind by', 0, 35, 'deg'), roach: num(0.12, 'mainsail leech curve beyond the straight line, as a share of the foot', 0, 0.4),
  spreaders: int(2, 'spreader pairs on the main mast', 0, 4), spars: int(0, 'spars: 0 aluminium, 1 varnished timber, 2 carbon', 0, 2), heel: num(12, 'heel under set sails', 0, 30, 'deg'),
  awning: num(0, 'a canvas awning over the after deck, its length as a share of the hull length (0: none)', 0, 0.5),
};

/** the deck, the house roof or a catamaran's bridgedeck at (x, z): where a mast steps and a stay ends */
const deckAt = (F, H, x, z) => { const T = H?.tiers?.[0], on = T && x > T.x0 - H.lip && x < T.x1 + H.lip;      // houseOf's topAt answers past the house's ends too (capW 0 >= |0|): ask it only over the house
  return (on ? H.topAt(x, z) : null) ?? (F.topY ? F.topY(x, z) : F.deckSurfaceY(x, z)); };
const planAt = (F, x) => (F.hbPlan ?? F.hbDeck)(x);

/** the rig over a hull form, in numbers */
export function rigOf(F, H = houseOf(F)) {
  const P = F.P; if (!(P.masts > 0)) return null;
  const L = P.length, lee = P.lee < 0 ? -1 : 1, set = P.sails === 2, s = clamp(P.mastH / 15, 0.25, 3), timber = P.spars === 1;
  const mk = (at, h, main) => { const x = F.bowX + at * L, y0 = deckAt(F, H, x, 0); return { x, y0, h, y1: y0 + h, r: (timber ? 0.0095 : 0.0062) * h + 0.02, main }; };
  const masts = [mk(P.mastAt, P.mastH, true)]; if (P.masts > 1) masts.push(mk(P.mizzenAt, P.mastH * P.mizzenH, false));
  masts.sort((a, b) => a.x - b.x);
  const booms = [], gaffs = [], sails = [], furls = [], stays = [], shrouds = [], spreaders = [], a = (set ? P.sheet : 0) * D2R;
  for (const [k, m] of masts.entries()) {
    const next = masts[k + 1], hs = m.h / P.mastH, gy = m.y0 + P.boomH * (m.main ? 1 : 0.9);
    let bl = P.boom * L * (m.main ? 1 : 0.8 * hs); if (next && !set) bl = Math.min(bl, next.x - m.x - next.r - 0.3); bl = Math.min(bl, F.sternX + 0.06 * L - m.x);
    const dir = unit([Math.cos(a), Math.tan(3 * D2R), lee * Math.sin(a)]), b0 = [m.x + m.r, gy, 0], b1 = add(b0, mul(dir, bl)), boom = { a: b0, b: b1, len: bl, r: m.r * (timber ? 0.85 : 0.72), dir, mast: m };
    booms.push(boom);
    const head = [m.x + m.r * 0.8, m.y1 - (P.gaff ? 0.18 : 0.04) * m.h, 0], reef = m.main ? P.reef : 0, top = lerp3([b0[0], gy, 0], head, 1 - reef);
    let peak = top;
    if (P.gaff) {      // the gaff: up and aft from the throat, swung off a little further than the boom (twist)
      const gl = 0.62 * bl, ga = 48 * D2R, aw = a + (set ? P.twist * 0.6 * D2R : 0), gd = unit([Math.sin(ga) * Math.cos(aw), Math.cos(ga), lee * Math.sin(ga) * Math.sin(aw)]);
      const throat = set ? top : [m.x + m.r, gy + boom.r + 1.7 * clamp(0.035 * bl + 0.04, 0.08, 0.5), 0], g1 = add(throat, mul(gd, gl)); peak = set ? g1 : throat;      // furled: the gaff lowered onto the cover
      gaffs.push({ a: throat, b: set ? g1 : add(throat, mul(dir, gl)), r: boom.r * 0.8 });
    }
    if (set) sails.push({ kind: m.main ? 'main' : 'mizzen', tack: [b0[0] + 0.04, gy + 0.06, 0], head: top, peak, clew: add(b1, [0, 0.08, 0]), roach: P.gaff ? 0.03 : P.roach, battens: P.gaff ? 0 : 4, footShelf: 1 });
    else if (P.sails === 1) furls.push({ kind: 'cover', boom });
    // spreaders and shrouds each side: the cap shroud over the spreader tips to the masthead, the lowers fore and aft of the mast to the lowest spreader
    const n = m.main ? P.spreaders : Math.min(1, P.spreaders), cz = Math.max(m.r + 0.3, planAt(F, m.x + 0.1 * s) - 0.12 * s), cx = m.x + 0.12 * s;
    for (const sg of [-1, 1]) {
      const cy = deckAt(F, H, cx, sg * cz), cap = [[cx, cy, sg * cz]], lows = [];
      for (let i = 1; i <= n; i++) {
        const y = m.y0 + m.h * (i / (n + 1)) * 0.96, w = Math.max(m.r + 0.25 * s, cz * (1 - (y - m.y0) / m.h) * 1.18), tip = [m.x + 0.1 * w, y + 0.03 * w, sg * w];
        spreaders.push({ a: [m.x, y, sg * m.r * 0.9], b: tip, r: 0.022 * s + 0.004 * m.h * 0.1 }); cap.push(tip); if (i === 1) lows.push(y);
      }
      cap.push([m.x, m.y1 - 0.02 * m.h, sg * m.r]); shrouds.push(cap);
      if (lows.length) for (const dx of [-0.45 * s, 0.45 * s]) { const x = cx + dx; shrouds.push([[x, deckAt(F, H, x, sg * (planAt(F, x) - 0.12 * s)), sg * (planAt(F, x) - 0.12 * s)], [m.x, lows[0] - 0.05, sg * m.r]]); }
    }
  }
  // the headsail on the foremost mast: the forestay from the stem head (or the bowsprit's end) to the hounds
  const fm = masts[0], bowY = deckAt(F, H, F.bowX + 0.02 * L, 0), stemTop = [F.bowX + 0.015 * L, bowY + 0.12 * s, 0], bs = P.bowsprit;
  const tackPt = bs > 0 ? [F.bowX - bs, bowY + 0.25 * s + 0.04 * bs, 0] : stemTop, hounds = [fm.x, fm.y0 + P.fraction * fm.h, 0];
  stays.push([tackPt, hounds]); if (bs > 0) stays.push([tackPt, [F.wlTip + 0.3, 0.35 * s, 0]]);
  if (P.jib > 0) {
    const sl = len(sub(hounds, tackPt)), t0 = 0.6 * s / sl, head = lerp3(tackPt, hounds, 0.95), tk = lerp3(tackPt, hounds, t0), foot = (fm.x - tackPt[0]) * (P.jib === 2 ? 1.4 : 0.88), aj = Math.max(6, Math.min(P.sheet * 0.7, 14)) * D2R;
    let cx = tk[0] + foot * Math.cos(aj), czz = foot * Math.sin(aj); czz = Math.min(czz, planAt(F, cx) - 0.25 * s);
    const clew = [cx, deckAt(F, H, cx, lee * czz) + (P.jib === 2 ? 0.55 : 0.9) * s, lee * Math.max(czz, 0.1)];
    if (set) sails.push({ kind: 'jib', tack: tk, head, peak: head, clew, roach: 0, battens: 0, footShelf: 0 });
    else if (P.sails === 1) furls.push({ kind: 'roll', a: lerp3(tackPt, hounds, t0 * 0.6), b: lerp3(tackPt, hounds, 0.96) });
  }
  // backstays: to the stern from the last mast; a triatic between two mastheads
  const last = masts[masts.length - 1], sx = F.sternX - 0.012 * L, sy = deckAt(F, H, sx, 0) + 0.2 * s;
  if (masts.length > 1) stays.push([[masts[0].x, masts[0].y1 - 0.03 * masts[0].h, 0], [last.x, last.y1 - 0.03 * last.h, 0]]);
  if (F.twin) for (const sg of [-1, 1]) stays.push([[last.x, last.y1 - 0.02 * last.h, 0], [sx - 0.02 * L, deckAt(F, H, sx - 0.02 * L, sg * F.twin), sg * F.twin]]);
  else stays.push([[last.x, last.y1 - 0.02 * last.h, 0], [sx, sy, 0]]);
  return { masts, booms, gaffs, sails, furls, stays, shrouds, spreaders, bowsprit: bs > 0 ? { a: [F.bowX + 0.2 * bs, bowY + 0.12 * s, 0], b: tackPt, r: 0.05 * s + 0.012 * bs } : null, heel: set ? lee * P.heel * D2R : 0, lee, s, timber };
}

// ------------------------------------------------------------------------------------------------ one sail as cloth
/** the camber line: zero at the luff and the leech, deepest at 40 % of the chord (normalised to 1) */
const camberAt = (u) => (u <= 0 || u >= 1 ? 0 : (Math.pow(u, 0.85) * Math.pow(1 - u, 1.25)) / 0.2425);
/**
 * One sail, both faces: corners { tack, head, peak, clew } (peak = head for a three-sided sail; the luff runs tack to head, the leech clew to peak).
 * o: camber (depth over chord), twist (deg, the head opens to leeward), lee (+1 / -1: the side the cloth bellies toward, in z), roach (share of the foot), battens (count),
 *    footShelf (1: the foot flattens onto a boom), panel (seam spacing, m; default by the luff), labels { sail, seam }, q (detail 0.35..1)
 */
export function sailInto(b, S, o = {}) {
  const q = o.q ?? 1, lab = o.labels ?? {}, LS = lab.sail ?? 18, LM = lab.seam ?? LS, lee = (o.lee ?? 1) < 0 ? -1 : 1, tw = (o.twist ?? 12) * D2R, cam = o.camber ?? 0.11;
  const { tack, head, clew } = S, peak = S.peak ?? head, luffV = sub(head, tack), luff = len(luffV), up = unit(luffV), foot = len(sub(clew, tack)), roach = (o.roach ?? 0) * foot;
  if (luff < 0.2 || foot < 0.1) return;
  let n0 = unit(cross(up, sub(clew, tack))); if (n0[2] * lee < 0) n0 = mul(n0, -1);
  const panel = o.panel ?? clamp(luff / 13, 0.5, 1.4), seamW = clamp(0.0025 * luff, 0.02, 0.06), tape = clamp(0.004 * luff, 0.03, 0.1), patch = clamp(0.05 * foot, 0.25, 1.4);
  // rows: even, with a thin band at every seam and batten; columns even, denser toward the leech
  const nr = Math.round(clamp(luff / 0.45, 14, 40) * q), nc = Math.round(clamp(foot / 0.4, 10, 22) * q), vs = new Set(), band = new Map();
  for (let i = 0; i <= nr; i++) vs.add(i / nr);
  const mark = (v, w, kind) => { const h = w / 2 / luff; if (v - h <= 0.01 || v + h >= 0.99) return; vs.add(v - h); vs.add(v + h); band.set(+(v - h).toFixed(6), kind); };
  for (let y = panel; y < luff - panel * 0.4; y += panel) mark(y / luff, seamW, 'seam');
  const nb = o.battens ?? 0; for (let k = 1; k <= nb; k++) mark(k / (nb + 1), seamW * 1.8, 'batten');
  const V = [...vs].sort((x, y) => x - y), U = []; for (let j = 0; j <= nc; j++) { const t = j / nc; U.push(1 - Math.pow(1 - t, 1.35)); }
  const kindOf = (i) => band.get(+V[i].toFixed(6)) ?? null;
  // the shape: at height v the chord from the luff L(v) to the leech E(v), stretched by the roach, turned to leeward by the twist, bellied by the camber, wrinkled at the clew and the leech
  const rows = V.map((v) => {
    const Lp = lerp3(tack, head, v), E = lerp3(clew, peak, v), c = sub(E, Lp), cu = dot(c, up), cp = sub(c, mul(up, cu)), w0 = len(cp);
    const e1 = w0 > 1e-6 ? mul(cp, 1 / w0) : unit(sub(clew, tack)); let e2 = cross(up, e1); if (dot(e2, n0) < 0) e2 = mul(e2, -1);
    const w = w0 + roach * 4 * v * (1 - v), th = tw * Math.pow(v, 1.1), d = add(mul(e1, Math.cos(th)), mul(e2, Math.sin(th))), nn = add(mul(e1, -Math.sin(th)), mul(e2, Math.cos(th)));
    const depth = cam * (1 - 0.35 * v) * (o.footShelf ? 0.4 + 0.6 * smooth(0, 0.14, v) : 1);
    return { v, Lp, cu, w, d, nn, depth };
  });
  const pt = (i, j) => {
    const R = rows[i], u = U[j], fx = (1 - u) * foot, fy = R.v * luff, rho = Math.hypot(fx, fy), phi = Math.atan2(fy, fx);
    const wr = 0.007 * foot * Math.exp(-rho / (0.24 * foot)) * smooth(0.03 * foot, 0.12 * foot, rho) * Math.sin(phi * 15)      // creases fanning from the clew
      + 0.0035 * foot * smooth(0.86, 1, u) * Math.sin(fy * (2 * Math.PI / Math.max(0.35, 0.03 * luff)) + u * 3) * (0.4 + 0.6 * R.v);      // a slight flutter at the leech
    const k = R.depth * R.w * camberAt(u) + wr;
    return [R.Lp[0] + up[0] * R.cu * u + R.d[0] * R.w * u + R.nn[0] * k, R.Lp[1] + up[1] * R.cu * u + R.d[1] * R.w * u + R.nn[1] * k, R.Lp[2] + up[2] * R.cu * u + R.d[2] * R.w * u + R.nn[2] * k];
  };
  const part = (cell) => {
    const i = cell.i, j = cell.j, kd = kindOf(i), um = (U[j] + U[j + 1]) / 2, vm = (V[i] + V[i + 1]) / 2, R = rows[i], w = R.w;
    if (kd === 'seam') return LM;
    if (kd === 'batten' && um > 1 - Math.min(0.4, 1.4 / Math.max(w, 0.1))) return LM;
    if ((1 - um) * w < tape || vm * luff < tape) return LM;      // the leech and foot tapes
    const fx = (1 - um) * foot, fy = vm * luff, ht = Math.hypot(um * foot, fy), hh = (1 - vm) * luff;
    if (Math.hypot(fx, fy) < patch || ht < patch * 0.8 || hh < patch * 1.2) return LM;      // the corner patches: clew, tack, head
    return LS;
  };
  for (const flip of [false, true]) b.grid(V.length, U.length, pt, { part, out: null, flip, crease: 0.9 });
}

// ------------------------------------------------------------------------------------------------ the whole rig
const tube = (b, a, c, r, part, sides = 8, caps = true) => b.tube({ pts: [a, c], r, sides, caps, part });
/** everything of the rig into the Part */
export function rigInto(b, F, l, o = {}) {
  const R = rigOf(F); if (!R) return null;
  const P = F.P, q = o.q ?? 1, lod = o.lod ?? 0, s = R.s, sides = (n) => Math.max(3, Math.round(n * q)), wr = clamp(0.0007 * P.mastH + 0.003, 0.004, 0.022), WS = lod >= 2 ? 3 : 4;
  const LS = l.spar, LW = l.fittings, LC = l.cover ?? l.sail;
  // masts: tapered, a boot at the step, a masthead with its light and wind vane
  for (const m of R.masts) {
    b.tube({ pts: [[m.x, m.y0 - 0.05, 0], [m.x, m.y0 + m.h * 0.5, 0], [m.x, m.y1, 0]], r: (t) => m.r * (R.timber ? 1 - 0.4 * t : 1 - 0.38 * t * t), sides: sides(R.timber ? 10 : 9), caps: true, part: LS });
    tube(b, [m.x, m.y0 - 0.02, 0], [m.x, m.y0 + 0.16 * s, 0], m.r * 1.6, LC, sides(10));
    b.box({ s: [m.r * 2.4, 0.12 * s, m.r * 1.4], c: [m.x + m.r * 0.6, m.y1 + 0.04 * s, 0], round: 0.02 * s, part: LW });
    if (lod < 2) { tube(b, [m.x, m.y1, 0], [m.x, m.y1 + 0.5 * s, 0], 0.008 * s, LW, 3); b.blob({ c: [m.x, m.y1 + 0.52 * s, 0], r: [0.035 * s, 0.035 * s, 0.035 * s], seg: 6, part: LW }); }
  }
  for (const sp of R.spreaders) b.tube({ pts: [sp.a, sp.b], r: (t) => sp.r * (1 - 0.45 * t), sides: sides(6), caps: true, part: LS });
  for (const bm of R.booms) {
    tube(b, bm.a, bm.b, bm.r, LS, sides(R.timber ? 10 : 8));
    b.blob({ c: bm.a, r: [bm.r * 1.4, bm.r * 1.4, bm.r * 1.4], seg: 8, part: LW });
    if (lod < 3) { const m = bm.mast, v0 = [m.x + m.r, m.y0 + 0.28 * s, 0], v1 = add(bm.a, mul(bm.dir, 0.28 * bm.len)); tube(b, v0, v1, 0.022 * s, LW, 6);      // the kicker
      const e = add(bm.a, mul(bm.dir, 0.86 * bm.len)), dy = deckAt(F, houseOf(F), e[0], e[2]);      // the mainsheet: two falls to a block on the deck below
      if (e[1] - dy > 0.3) { for (const dz of [-0.03, 0.03]) tube(b, [e[0], e[1] - bm.r, e[2] + dz], [e[0], dy + 0.12 * s, e[2] + dz], wr * 0.8, LW, WS, false); b.blob({ c: [e[0], dy + 0.1 * s, e[2]], r: [0.06 * s, 0.08 * s, 0.05 * s], seg: 6, part: LW }); } }
  }
  for (const g of R.gaffs) { tube(b, g.a, g.b, g.r, LS, sides(8)); b.box({ s: [0.3 * s, 0.14 * s, 0.22 * s], c: g.a, round: 0.04 * s, part: LW }); }
  if (R.bowsprit) { const bs = R.bowsprit; b.tube({ pts: [bs.a, bs.b], r: (t) => bs.r * (1 - 0.3 * t), sides: sides(10), caps: true, part: LS }); }
  // the standing rigging: thin wire, a turnbuckle and a chainplate at every deck end
  if (lod < 3) {
    const wire = (pts) => b.tube({ pts, r: wr, sides: WS, caps: false, part: LW });
    for (const st of R.stays) wire(st);
    for (const sh of R.shrouds) { wire(sh); const f = sh[0]; if (lod < 2) { tube(b, f, add(f, mul(unit(sub(sh[1], f)), 0.3 * s)), wr * 2.6, LW, 6); b.box({ s: [0.12 * s, 0.05 * s, 0.05 * s], c: f, round: 0.01, part: LW }); } }
  }
  // the sails
  for (const S of R.sails) sailInto(b, S, { camber: P.camber * (S.kind === 'jib' ? 0.9 : 1), twist: P.twist * (S.kind === 'jib' ? 0.8 : 1), lee: R.lee, roach: S.roach, battens: lod < 2 ? S.battens : 0, footShelf: S.footShelf, labels: { sail: l.sail, seam: l.seam }, q });
  for (const f of R.furls) {
    if (f.kind === 'cover') {      // the main flaked on its boom: a cover over the stack, thicker at the mast, lazy jacks from the mast to its top
      const bm = f.boom, rc = clamp(0.035 * bm.len + 0.04, 0.08, 0.5), n = 12, pts = [], rr = (t) => rc * (1 - 0.45 * t) * (1 + 0.05 * Math.sin(t * 29));
      for (let k = 0; k <= n; k++) { const t = k / n, p = add(bm.a, mul(bm.dir, (0.04 + 0.86 * t) * bm.len)); pts.push([p[0], p[1] + bm.r + rr(t) * 0.82, p[2]]); }
      b.tube({ pts, r: rr, sides: sides(10), caps: true, part: LC, sub: 1 });
      b.blob({ c: [bm.a[0] + rc * 0.2, bm.a[1] + bm.r + rc, 0], r: [rc * 0.9, rc * 1.1, rc * 1.05], seg: sides(8), part: LC });
      if (lod < 2) { const m = bm.mast, top = [m.x, m.y0 + 0.42 * m.h, 0]; for (const t of [0.3, 0.62, 0.88]) for (const dz of [-1, 1]) { const p = pts[Math.round(t * n)]; tube(b, top, [p[0], p[1] + rr(t) * 0.5, p[2] + dz * rr(t) * 0.8], wr * 0.7, LW, 3, false); } }
    } else {      // the headsail rolled on its stay: the UV strip outside, the sail's edge spiralling round it, the furling drum at the tack
      const ax = sub(f.b, f.a), al = len(ax), d = unit(ax), e1 = unit(cross(d, [0, 0, 1])), e2 = cross(d, e1), rj = clamp(0.006 * al + 0.04, 0.05, 0.3), rr = (t) => rj * Math.pow(1 - t, 0.7) + 0.02 * s;
      const pts = []; for (let k = 0; k <= 10; k++) pts.push(add(f.a, mul(ax, k / 10)));
      b.tube({ pts, r: rr, sides: sides(9), caps: true, part: LC });
      if (lod < 2) { const turns = al / 0.75, hp = []; for (let k = 0, nk = Math.round(turns * 8); k <= nk; k++) { const t = k / nk, ph = t * turns * Math.PI * 2, r = rr(t) + 0.004; hp.push(add(add(f.a, mul(ax, t)), add(mul(e1, Math.cos(ph) * r), mul(e2, Math.sin(ph) * r)))); }
        b.tube({ pts: hp, r: 0.012 * s, sides: 3, caps: false, part: l.sail }); }
      tube(b, sub(f.a, mul(d, 0.25 * s)), add(f.a, mul(d, 0.02)), 0.09 * s, LW, sides(10));
    }
  }
  if (P.awning > 0) awningInto(b, F, l, s, q);
  return R;
}

/** a canvas awning over the after deck on timber posts (a gulet's), sagging a little between them */
function awningInto(b, F, l, s, q) {
  const P = F.P, L = P.length, x1 = F.sternX - 0.035 * L, x0 = x1 - P.awning * L, H = houseOf(F), hy = (x) => F.deckY(x) + 2.25, wz = (x) => Math.max(0.5, planAt(F, x) - 0.2);
  const nx = Math.max(6, Math.round(14 * q)), nz = Math.max(4, Math.round(8 * q)), pt = (i, j) => { const x = lerp(x0, x1, i / nx), u = j / nz * 2 - 1, w = wz(x); return [x, hy(x) + 0.12 * (1 - u * u) - 0.05 * Math.sin(Math.PI * i / nx * 3) ** 2, u * w]; };
  for (const flip of [false, true]) b.grid(nx + 1, nz + 1, pt, { part: l.cover ?? l.sail, out: null, flip, crease: 0.8 });
  for (const t of [0, 0.5, 1]) { const x = lerp(x0, x1, t); for (const sg of [-1, 1]) { const z = sg * wz(x) * 0.98, y0 = H?.topAt?.(x, z) ?? F.deckY(x); tube(b, [x, y0, z], [x, hy(x), z], 0.05, l.spar, 6); } }
}
