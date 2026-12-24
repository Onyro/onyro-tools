// The organic ops of the component system. Two general parts any living thing can be made of, so a trunk, a gourd, a cactus, a horn, a mushroom stalk, coral, roots or a crown of tendrils need no new code: stalk a generalised cylinder along +Y: a radius profile, a leaning and wandering spine, uneven vertical folds that drift, merge and fade, low lumps, a lopsided flare and a squashed section fronds a crown of branching, tapering tubes from a ring: each its own length, thickness, rise, splay, curl and kinks, with forks and fine twigs (coral, dry grass, roots) Pure JS on the hard kit's Part (no three.js). Every vertex carries uv (u round, v along: 0 root, 1 tip) and a shade (1 exposed, 0 deep in a fold or the crown), which the skin shader (components/skin.js) reads for its gradient and cavities; any other material ignores them. Seeded: the same seed and knobs give the same shape.
import { TAU } from '../hard/kit.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / ((b - a) || 1e-9), 0, 1); return t * t * (3 - 2 * t); };
/** a seeded hash in 0..1 of up to three integers */
export function h3(seed, a = 0, b = 0) { let h = (seed * 2654435761 ^ Math.imul(a + 1, 2246822519) ^ Math.imul(b + 7, 3266489917)) >>> 0; h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** v turned about the unit axis k by angle a */
const turn = (v, k, a) => { const c = Math.cos(a), s = Math.sin(a), d = dot(k, v) * (1 - c), x = cross(k, v); return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d]; };
const perpOf = (d) => unit(cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));

/** a smooth, non-overshooting curve through [[t, r], ...] (monotone cubic, Fritsch and Carlson) -> r(t) */
export function profileFn(pts) {
  const P = [...pts].sort((a, b) => a[0] - b[0]), n = P.length; if (n === 1) return () => P[0][1];
  const d = [], m = new Array(n); for (let i = 0; i < n - 1; i++) d.push((P[i + 1][1] - P[i][1]) / Math.max(1e-9, P[i + 1][0] - P[i][0]));
  m[0] = d[0]; m[n - 1] = d[n - 2]; for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) { if (Math.abs(d[i]) < 1e-12) { m[i] = 0; m[i + 1] = 0; continue; } const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b; if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; } }
  return (t) => {
    if (t <= P[0][0]) return P[0][1]; if (t >= P[n - 1][0]) return P[n - 1][1];
    let i = 0; while (i < n - 2 && t > P[i + 1][0]) i++;
    const hh = P[i + 1][0] - P[i][0], u = (t - P[i][0]) / hh, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * P[i][1] + (u3 - 2 * u2 + u) * hh * m[i] + (-2 * u3 + 3 * u2) * P[i + 1][1] + (u3 - u2) * hh * m[i + 1];
  };
}

/**
 * stalk: o = { length (m), profile [[t, r (m)], ...] (r 0 at an end closes it), rows, seg, ends (0..1: rows bunched at the ends, for domes),
 *   lean (deg), leanDir (deg, about Y from +X), bend (0 straight .. 1 all the lean near the top), wander (m: a slow sway of the spine),
 *   folds (count), foldDepth (share of the radius), foldSharp (0 round .. 1 knife valleys), foldJitter (0..1: uneven widths, depths and spacing), foldTwist (deg over the length),
 *   foldDrift (0..1: folds wander and merge up the stalk), foldSpan [t0, t1] (where the folds are), foldEase (share of the length they fade over),
 *   lumps (share of the radius: slow bulges, two harmonics that change with height), skew (share: the foot flares more one way), skewDir (deg),
 *   squash (section width over depth), rings (count of fine grooves along), ringDepth (share), crease (rad),
 *   foldFoot (x: the folds this much deeper at the foot, so the ridges spread out as roots), footSpan (share of the length the roots climb) }
 */
export function stalkInto(b, o, seed, label, lod = 0) {
  const L = Math.max(1e-3, o.length ?? 1), q = [1, 0.7, 0.45][lod] ?? 1, R = Math.max(4, Math.round((o.rows ?? 36) * q)), C = Math.max(6, Math.round((o.seg ?? 48) * q)), rf = profileFn(o.profile ?? [[0, 0.1], [1, 0.1]]);
  const F = Math.max(0, Math.round(o.folds ?? 0)), fd = o.foldDepth ?? 0.2, sharp = clamp(o.foldSharp ?? 0.5, 0, 1), jit = clamp(o.foldJitter ?? 0.4, 0, 1), twist = (o.foldTwist ?? 0) * Math.PI / 180, drift = clamp(o.foldDrift ?? 0.3, 0, 1);
  const span = o.foldSpan ?? [0, 1], ease = Math.max(0.01, o.foldEase ?? 0.12), lumps = o.lumps ?? 0, skew = o.skew ?? 0, skewDir = (o.skewDir ?? 0) * Math.PI / 180, squash = o.squash ?? 1, rings = o.rings ?? 0, ringD = o.ringDepth ?? 0, fFoot = o.foldFoot ?? 0, fSpan = Math.max(0.01, o.footSpan ?? 0.18);
  const lean = Math.tan(clamp((o.lean ?? 0) * Math.PI / 180, -1.4, 1.4)), ld = (o.leanDir ?? 0) * Math.PI / 180, bend = clamp(o.bend ?? 0.3, 0, 1), wander = o.wander ?? 0, ends = clamp(o.ends ?? 0.5, 0, 1);
  // the folds: each its own angle, width, depth and drift (a few merge as they climb: their drift pulls them onto a neighbour)
  const fold = []; for (let k = 0; k < F; k++) fold.push({ a: TAU * (k + (h3(seed, k, 1) - 0.5) * 0.8 * jit) / F, w: 1 + (h3(seed, k, 2) - 0.5) * 1.1 * jit, d: 1 + (h3(seed, k, 3) - 0.5) * 1.4 * jit, f: 0.4 + h3(seed, k, 4) * 1.6, p: h3(seed, k, 5) * TAU, top: 1 - (h3(seed, k, 6) < 0.25 * jit ? h3(seed, k, 7) * 0.45 : 0) });
  const ph = [0, 1, 2, 3].map((k) => h3(seed, 90 + k, 9) * TAU), bw = TAU / Math.max(1, F), qexp = lerp(1.2, 0.45, sharp);
  const foldAt = (th, t) => {      // 0 in a valley .. 1 on a ridge; and the fade of the folds at this height
    let best = 0, sum = 0;
    for (const f of fold) {
      if (t > f.top) continue; const ca = f.a + twist * t + drift * Math.sin(t * TAU * f.f * 0.5 + f.p) * bw * 0.7, dd = Math.atan2(Math.sin(th - ca), Math.cos(th - ca)) / (bw * 0.62 * f.w);
      if (Math.abs(dd) >= 1) continue; const v = Math.pow(0.5 + 0.5 * Math.cos(Math.PI * dd), qexp) * f.d; sum += v; if (v > best) best = v;
    }
    return Math.min(1.25, best * 0.75 + sum * 0.25);
  };
  const tOf = (i) => { const u = i / (R - 1); return lerp(u, 0.5 - 0.5 * Math.cos(Math.PI * u), ends); };
  // the spine: the lean (all of it reached at the top, so parts placed at length * tan(lean) sit on it) and a wander that is nought at both ends
  const spine = (t) => { const k = L * lean * (t * (1 - bend) + bend * t * t), w = wander * Math.sin(Math.PI * t); return [Math.cos(ld) * k + w * (Math.sin(t * 2.3 + ph[0]) + 0.4 * Math.sin(t * 5.1 + ph[2])), t * L, Math.sin(ld) * k + w * (Math.sin(t * 1.9 + ph[1]) + 0.4 * Math.sin(t * 4.7 + ph[3]))]; };
  const rows = []; for (let i = 0; i < R; i++) rows.push(tOf(i));
  b.grid(R, C, (i, j) => {
    const t = rows[i], th = TAU * j / C, r0 = Math.max(0, rf(t)), c = spine(t), fade = F ? ss(span[0], span[0] + ease, t) * (1 - ss(span[1] - ease, span[1], t)) : 0;
    const fv = F ? foldAt(th, t) : 0.6, lump = lumps ? lumps * (0.62 * Math.sin(2 * th + ph[0] + t * 2.6) + 0.38 * Math.sin(3 * th + ph[1] - t * 3.4)) * Math.sin(Math.PI * clamp(t * 1.15, 0, 1)) : 0;
    const flare = skew ? skew * Math.cos(th - skewDir) * Math.pow(1 - t, 2.2) : 0, ring = rings ? ringD * Math.sin(t * rings * TAU) * ss(0.04, 0.12, t) * (1 - ss(0.9, 0.97, t)) : 0;
    const fdT = fFoot ? fd * (1 + fFoot * Math.pow(1 - ss(0, fSpan, t), 1.6)) : fd, r = r0 * (1 + fdT * (fv - 0.62) * fade + lump + flare + ring), p = [c[0] + Math.cos(th) * r, c[1], c[2] + Math.sin(th) * r * squash];
    p.sh = clamp(lerp(0.78, 0.12 + 0.88 * Math.pow(clamp(fv, 0, 1), 0.7), fade), 0, 1); return p;
  }, { closed: true, part: label, crease: o.crease ?? 1.3, uv: [0, 0, 1, 1], shadeAt: (p, s) => (p.sh ?? s) });
  return b;
}

/** one tube along pts with radii rs (each a number), uv v from v0 to v1, shade by the exposure function ex(v) */
function sweep(b, pts, rs, sides, v0, v1, label, ex) {
  const n = pts.length; if (n < 2) return; const tan = pts.map((p, i) => unit(sub(pts[Math.min(i + 1, n - 1)], pts[Math.max(i - 1, 0)]))); let u = perpOf(tan[0]); const fr = [];
  for (let i = 0; i < n; i++) { if (i > 0) { const ax = cross(tan[i - 1], tan[i]), s = Math.hypot(...ax); if (s > 1e-8) u = turn(u, mul(ax, 1 / s), Math.asin(Math.min(1, s))); } fr.push([u, unit(cross(tan[i], u))]); }
  b.grid(n, sides, (i, j) => { const a = TAU * j / sides, c = Math.cos(a) * rs[i], s = Math.sin(a) * rs[i], [uu, ww] = fr[i], p = [pts[i][0] + uu[0] * c + ww[0] * s, pts[i][1] + uu[1] * c + ww[1] * s, pts[i][2] + uu[2] * c + ww[2] * s]; p.sh = ex(lerp(v0, v1, i / (n - 1))); return p; },
    { closed: true, part: label, crease: 1.65, uv: [0, v0, 1, v1], shadeAt: (p, s) => (p.sh ?? s) });   // smooth round its few sides: a pentagon's faces meet at 72 degrees
}

/**
 * fronds: o = { count, ring: [r0, r1] (m, the roots' distance from the axis), y: [y0, y1] (m, the roots' heights), face (deg about Y from +X), bias (0 all round .. 1 crowded toward face),
 *   faceRise (deg: the full side's fronds rise this much more, splay less and run longer),
 *   length (m), lengthVar (0..1), radius (m at the root), radiusVar (0..1), tip (tip radius over the root's), taper (exponent),
 *   rise: [a, b] (deg above the horizontal at the root), splay (deg: how far each falls outward over its length), droop (0..1: the tips sag), curl (deg: the turn near the tip, each its own way), curlVar (0..1),
 *   kink (deg: the small random turns of each segment), branches (forks per frond, at most), branchAt: [a, b] (share along), branchAngle (deg), branchLength (share of what is left), twigs (fine forks at the tips),
 *   coral (0..1: the share that are thick, short and much forked), wiry (0..1: the share that are thin, long and grassy), segs, sides }
 */
export function frondsInto(b, o, seed, label, lod = 0) {
  const n = Math.max(0, Math.round(o.count ?? 40)); if (!n) return b;
  const segs = Math.max(4, Math.round((o.segs ?? 12) * ([1, 0.7, 0.5][lod] ?? 1))), sides = Math.max(3, Math.round((o.sides ?? 5) - lod)), ring = o.ring ?? [0.1, 0.2], ys = o.y ?? [0, 0];
  const face = (o.face ?? 0) * Math.PI / 180, bias = clamp(o.bias ?? 0, 0, 1), Lm = o.length ?? 1, Lv = clamp(o.lengthVar ?? 0.35, 0, 1), Rm = o.radius ?? 0.02, Rv = clamp(o.radiusVar ?? 0.4, 0, 1);
  const tipK = clamp(o.tip ?? 0.12, 0, 1), taper = o.taper ?? 1.1, rise = o.rise ?? [35, 80], splay = (o.splay ?? 30) * Math.PI / 180, droop = clamp(o.droop ?? 0.2, 0, 1), curl = (o.curl ?? 90) * Math.PI / 180, curlV = clamp(o.curlVar ?? 0.6, 0, 1);
  const kink = (o.kink ?? 8) * Math.PI / 180, nbMax = lod > 1 ? 0 : Math.max(0, Math.round(o.branches ?? 2)), bAt = o.branchAt ?? [0.3, 0.75], bAng = (o.branchAngle ?? 32) * Math.PI / 180, bLen = o.branchLength ?? 0.6, twigs = lod ? 0 : Math.max(0, Math.round(o.twigs ?? 1));
  const faceRise = o.faceRise ?? 0, coral = clamp(o.coral ?? 0.25, 0, 1), wiry = clamp(o.wiry ?? 0.3, 0, 1), ex = (v) => clamp(0.3 + 0.7 * Math.pow(clamp(v * 1.4, 0, 1), 0.8), 0, 1);
  let key = 0;
  /** grow one tube from p0 heading d0: L long, root radius r0, v from v0; its own curl axis and amounts; forks below `depth` */
  const grow = (p0, d0, L, r0, v0, depth, st) => {
    const k = key++, out0 = unit([d0[0], 0, d0[2]]), outward = Math.hypot(out0[0], out0[2]) > 1e-6 ? out0 : [1, 0, 0], sAx = unit(cross([0, 1, 0], outward)), cAx0 = turn(perpOf(d0), d0, h3(seed, k, 11) * TAU);
    const cur = curl * st.curl * (1 - curlV + curlV * 2 * h3(seed, k, 12)) * (h3(seed, k, 13) < 0.5 ? -1 : 1), spl = splay * st.splay * (0.4 + 1.2 * h3(seed, k, 14)), dl = L / segs, pts = [p0], rs = [], dirs = [d0];
    let p = p0, d = d0;
    for (let s = 1; s <= segs; s++) {
      const t = s / segs; d = turn(d, sAx, -spl / segs * (0.6 + 0.8 * t)); d = turn(d, cAx0, cur / segs * 2.2 * Math.pow(t, 1.4));
      const ka = kink * st.kink * (h3(seed, k * 64 + s, 15) - 0.5) * 2; d = turn(d, perpOf(d), ka);
      d = unit(sub(d, [0, droop * st.droop * t * 0.35, 0])); p = add(p, mul(d, dl)); pts.push(p); dirs.push(d);
    }
    for (let s = 0; s <= segs; s++) { const t = s / segs; rs.push(r0 * (tipK * st.tip + (1 - tipK * st.tip) * Math.pow(1 - t, taper)) * (1 + 0.18 * Math.pow(1 - t, 6) * (depth ? 0 : 1)) * (1 + 0.12 * Math.sin(t * 17 + k))); }
    const v1 = 1; sweep(b, pts, rs, sides, v0, v1, label, ex);
    if (depth >= 2) return;
    const ext = nbMax ? st.extra : 0, nb = depth === 0 ? Math.round(h3(seed, k, 16) * (nbMax + ext + 0.49)) : twigs;
    for (let c = 0; c < nb; c++) {
      const at = depth === 0 ? lerp(bAt[0], bAt[1], (c + h3(seed, k * 8 + c, 17)) / Math.max(1, nb)) : lerp(0.55, 0.92, h3(seed, k * 8 + c, 18)), si = Math.min(segs - 1, Math.max(1, Math.round(at * segs)));
      const dd = turn(dirs[si], turn(perpOf(dirs[si]), dirs[si], h3(seed, k * 8 + c, 19) * TAU), bAng * (depth ? 0.8 : 1) * (0.7 + 0.6 * h3(seed, k * 8 + c, 20)));
      const cl = L * (1 - at) * (depth ? 0.55 : bLen) * (0.6 + 0.6 * h3(seed, k * 8 + c, 21));
      if (cl > L * 0.05) grow(pts[si], dd, cl, rs[si] * 0.72, lerp(v0, v1, at), depth + 1, st);
    }
  };
  for (let f = 0; f < n; f++) {
    const sel = h3(seed, f, 1), style = sel < coral ? 'coral' : sel < coral + wiry ? 'wiry' : 'plain';
    const st = style === 'coral' ? { len: 0.85, rad: 1.3, curl: 1.3, splay: 1.1, kink: 1.3, droop: 0.6, tip: 1, extra: 2 } : style === 'wiry' ? { len: 1.25, rad: 0.6, curl: 0.7, splay: 0.6, kink: 0.6, droop: 1.3, tip: 0.5, extra: 0 } : { len: 1, rad: 1, curl: 1, splay: 1, kink: 1, droop: 1, tip: 1, extra: 0 };
    const u = h3(seed, f, 2) * 2 - 1, az = face + Math.PI * Math.sign(u) * Math.pow(Math.abs(u), 1 + 2.5 * bias) + (h3(seed, f, 3) - 0.5) * 0.2, rr = lerp(ring[0], ring[1], Math.sqrt(h3(seed, f, 4)));
    // the crown's full side stands taller (faceRise: more rise, less splay, a little longer there: a flame on one side, a fountain on the other)
    const fc = faceRise ? Math.max(0, Math.cos(az - face)) : 0, sf = { ...st, splay: st.splay * (1 - 0.65 * fc) };
    const y = lerp(ys[0], ys[1], h3(seed, f, 5)), el = Math.min(88, lerp(rise[0], rise[1], Math.pow(h3(seed, f, 6), 0.8)) + faceRise * fc) * Math.PI / 180, out = [Math.cos(az), 0, Math.sin(az)];
    const d0 = unit([out[0] * Math.cos(el), Math.sin(el), out[2] * Math.cos(el)]), L = Lm * st.len * (1 - Lv + Lv * 2 * h3(seed, f, 7)) * (1 + 0.25 * fc), r0 = Rm * st.rad * (1 - Rv + Rv * 2 * h3(seed, f, 8));
    grow([out[0] * rr, y, out[2] * rr], d0, L, r0, 0, 0, sf);
  }
  return b;
}
