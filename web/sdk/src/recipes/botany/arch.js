// This is our own code written from the paper's description of its parameters (shape envelope, BaseSize, Ratio / RatioPower, Flare, per-level Length / Curve / CurveRes / CurveBack / DownAngle / Rotate / SegSplits / SplitAngle / Branches, AttractionUp); nothing is taken from Blender's Sapling add-on (GPL). growSkeleton(P, rng, opts) -> { stems, height, bounds, trunkLen, trunkR } a stem is { level, parent, t, pts: [[x, y, z, radius],...], dirs, rights, len, id }, parents before children; level 0 is the trunk. P = a resolved species (species.js): { height, heightV, shape | shapeCurve, baseSize, ratio, ratioPower, flare, levels, L: [ {len, lenV, n, start, taper, curve, curveV, curveBack, res, down, downV, rot, rotV, splits, splitAng, splitAngV, twist, up, forkAt},... ] } Angles are degrees in the data and radians inside. Lengths of level 1 are fractions of the trunk length (times the envelope), deeper levels fractions of their parent's length.
import { RAD, TAU, clamp, add, mul, cross, norm, rot } from './math.js';

const sub0 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** The envelope ratio of the paper: ratio = 1 at the bottom of the branching zone, 0 at the top. 0 conical, 1 spherical, 2 hemispherical, 3 cylindrical, 4 tapered cylinder, 5 flame, 6 inverse conical, 7 tend flame. */
export function shapeRatio(shape, r, curve) {
  if (curve) { for (let i = 1; i < curve.length; i++) if (r <= curve[i][0]) { const a = curve[i - 1], b = curve[i], f = (r - a[0]) / ((b[0] - a[0]) || 1); return a[1] + (b[1] - a[1]) * f; } return curve[curve.length - 1][1]; }
  switch (shape | 0) {
    case 0: return 0.2 + 0.8 * r;
    case 1: return 0.2 + 0.8 * Math.sin(Math.PI * r);
    case 2: return 0.2 + 0.8 * Math.sin(0.5 * Math.PI * r);
    case 3: return 1;
    case 4: return 0.5 + 0.5 * r;
    case 5: return r <= 0.7 ? r / 0.7 : (1 - r) / 0.3;
    case 6: return 1 - 0.8 * r;
    case 7: return r <= 0.7 ? 0.5 + 0.5 * r / 0.7 : 0.5 + 0.5 * (1 - r) / 0.3;
    default: return 1;
  }
}
/** radius factor along a stem, z in [0, 1]: taper 0..1 linear to a point (1 = a cone), 1..2 rounded (a sphere-like end), above 2 the same as 2 */
export function taperAt(taper, z) {
  if (taper <= 1) return Math.max(1 - taper * z, 0.04);
  const t = Math.min(taper - 1, 1), sph = Math.sqrt(Math.max(1 - z * z, 0)); return Math.max((1 - t) * (1 - z) + t * sph, 0.04);
}
/** the trunk's root flare of the paper: 1 + Flare at the ground, falling to 1 by an eighth of the trunk's length */
export const flareAt = (flare, z) => 1 + flare * (Math.pow(100, Math.max(0, 1 - 8 * z)) - 1) / 100;

export function growSkeleton(P, rng, opts = {}) {
  const qs = opts.qSeg ?? 1, qb = opts.qBranch ?? 1, maxStems = opts.maxStems ?? 2600, stems = [];
  const H = P.height * (1 + (rng() * 2 - 1) * (P.heightV ?? 0)), levels = Math.min(P.levels, P.L.length), L0 = P.L[0];
  const trunkLen = H * L0.len, trunkR = trunkLen * P.ratio * (P.scale0 ?? 1), lenRef = [trunkLen, 0, 0, 0, 0];
  // the axis a stem bends about: positive angles bend it up
  const horiz = (d, az) => (Math.hypot(d[0], d[2]) < 0.2 ? [Math.cos(az), 0, Math.sin(az)] : norm(cross(d, [0, 1, 0])));
  const orth = (rr, d) => { const k = rr[0] * d[0] + rr[1] * d[1] + rr[2] * d[2]; return norm(sub0(rr, mul(d, k))); };

  function grow(level, origin, dir, r0, length, parent, t, depth = 0) {
    if (stems.length >= maxStems || length < 0.02) return null;
    const Lp = P.L[level], segs = Math.max(2, Math.round((Lp.res ?? 4) * qs)), segLen = length / segs, az0 = rng() * TAU;
    let d = norm(dir), rr = horiz(d, az0), p = origin.slice();
    const stem = { level, parent, t, pts: [[p[0], p[1], p[2], r0]], dirs: [d], rights: [rr], len: length, id: stems.length, r0 }; stems.push(stem);
    const half = segs / 2, curve = Lp.curve ?? 0, back = Lp.curveBack ?? 0, forks = Lp.forkAt && depth === 0 ? Lp.forkAt : null;
    let forked = false;
    /* Lp.hem, a hanging stem's hem: it stops where it falls below hem x the tree height (hemV the ragged spread), so a weeping curtain ends just over the ground whatever its length; only a level that sets it reads it (no draw otherwise) */
    const hemY = Lp.hem != null ? H * Math.max(0, Lp.hem + (rng() * 2 - 1) * (Lp.hemV ?? 0)) : -1e9;
    for (let i = 1; i <= segs; i++) {
      let bend = back ? (i <= half ? curve / half : back / half) : curve / segs;
      bend += (rng() * 2 - 1) * (Lp.curveV ?? 0) / segs;
      d = rot(d, rr, bend * RAD);
      if (Lp.up) d = norm([d[0], d[1] + Lp.up * 0.22 / segs, d[2]]);
      if (Lp.twist) { const a = (Lp.twist * (0.7 + 0.6 * rng())) * RAD; rr = rot(rr, d, a); d = rot(d, rr, (rng() - 0.5) * 0.12); }
      rr = orth(rr, d);
      p = add(p, mul(d, segLen));
      const z = i / segs, rad = r0 * taperAt(Lp.taper ?? 0.8, z) * (level === 0 ? flareAt(P.flare ?? 0, z) : 1);
      stem.pts.push([p[0], p[1], p[2], rad]); stem.dirs.push(d); stem.rights.push(rr);
      if (p[1] < hemY && i > 1) { stem.len = segLen * i; break; }
      // the trunk forks (olive, eucalyptus, maple): explicit leaders from a height; any stem may also split by chance (SegSplits)
      if (forks && !forked && z >= forks[0] && i < segs) {
        forked = true; const n = forks[1] | 0, ang = forks[2] * RAD, az = rng() * TAU, rem = length * (1 - z) * (forks[3] ?? 0.95);
        for (let c = 0; c < n; c++) {
          const a = az + (c / n) * TAU + (rng() - 0.5) * 0.6, ax = rot(rr, d, a), tilt = ang * (0.6 + 0.6 * rng()) * (c === 0 ? 0.4 : 1);
          grow(level, p, rot(d, ax, tilt), rad * (0.8 / Math.sqrt(n / 2 + 0.5)), rem * (0.8 + 0.3 * rng()), stem, z, depth + 1);
        }
        stem.cut = i; break;                                                                 // the original stem ends here; its leaders continue
      }
      if (Lp.splits && i < segs - 1 && depth < 3 && rng() < Lp.splits) {
        const ang = ((Lp.splitAng ?? 25) + (rng() * 2 - 1) * (Lp.splitAngV ?? 8)) * RAD, ax = rot(rr, d, rng() * TAU), rem = segLen * (segs - i);
        grow(level, p, rot(d, ax, ang), rad * 0.72, rem * 0.92, stem, z, depth + 1);
        d = rot(d, ax, -ang * 0.45); rr = orth(rr, d);
      }
    }
    if (level >= levels - 1) return stem;
    // children: Lc.n of them from `start` to the tip, spiralled round the stem by Rotate, tilted away by DownAngle, shortened by the envelope (level 1) or by their position (deeper)
    const Lc = P.L[level + 1], last = stem.cut ?? segs, start = level === 0 ? (P.baseSize ?? 0.2) : (Lc.start ?? 0);
    let nb = (Lc.n ?? 0) * qb * (level === 0 ? 1 : clamp(0.25 + 0.75 * (length / (lenRef[level] || length)), 0.2, 1.1));
    if (stem.cut) nb *= stem.cut / segs;
    nb = Math.round(nb + rng() - 0.5); let ang = rng() * TAU;
    for (let k = 0; k < nb; k++) {
      const zf = (k + 0.25 + rng() * 0.5) / nb, z = start + zf * ((last / segs) - start); if (z <= 0 || z >= 1) continue;
      const fi = z * segs, i0 = Math.min(Math.floor(fi), stem.pts.length - 2), f = fi - i0, A = stem.pts[i0], B = stem.pts[i0 + 1];
      const pos = [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, A[2] + (B[2] - A[2]) * f], parentR = A[3] + (B[3] - A[3]) * f;
      const D0 = stem.dirs[i0], D1 = stem.dirs[i0 + 1], dd = norm([D0[0] + (D1[0] - D0[0]) * f, D0[1] + (D1[1] - D0[1]) * f, D0[2] + (D1[2] - D0[2]) * f]), rg = stem.rights[i0];
      ang += Lc.rot >= 0 ? (Lc.rot + (rng() * 2 - 1) * (Lc.rotV ?? 0)) * RAD : Math.PI + (rng() - 0.5) * Math.abs(Lc.rot) * RAD;
      const ratio = clamp((1 - z) / ((1 - start) || 1), 0, 1), frac = clamp((z - start) / ((1 - start) || 1), 0, 1);
      let down = (Lc.down ?? 60) + ((Lc.downV ?? 0) >= 0 ? (rng() * 2 - 1) * (Lc.downV ?? 0) : -Lc.downV * (1 - 2 * frac));   // a negative DownAngleV varies the angle systematically with height instead of at random
      down = clamp(down, 5, 175) * RAD;
      const a = rot(rg, dd, ang), cd = norm(add(mul(dd, Math.cos(down)), mul(cross(a, dd), Math.sin(down))));
      const cl = level === 0 ? trunkLen * ((Lc.len ?? 0.6) + (rng() * 2 - 1) * (Lc.lenV ?? 0)) * shapeRatio(P.shape, ratio, P.shapeCurve) : length * ((Lc.len ?? 0.5) + (rng() * 2 - 1) * (Lc.lenV ?? 0)) * (1 - 0.6 * z);
      if (cl < 0.03) continue;
      if (!lenRef[level + 1]) lenRef[level + 1] = cl;
      const cr = Math.min(parentR * 0.95, r0 * Math.pow(cl / length, P.ratioPower ?? 1.3) * (Lc.girth ?? 1));
      grow(level + 1, pos, cd, Math.max(cr, 0.0015), cl, stem, z, 0);
    }
    return stem;
  }
  const lean = (P.lean ?? 0) * RAD, ax0 = rng() * TAU, d0 = norm([Math.sin(lean) * Math.cos(ax0), Math.cos(lean), Math.sin(lean) * Math.sin(ax0)]);
  grow(0, [0, 0, 0], d0, trunkR, trunkLen, null, 0);
  const bounds = { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] }; let top = 0;
  for (const s of stems) for (const q of s.pts) { for (let k = 0; k < 3; k++) { bounds.min[k] = Math.min(bounds.min[k], q[k]); bounds.max[k] = Math.max(bounds.max[k], q[k]); } top = Math.max(top, q[1]); }
  return { stems, height: top, bounds, trunkLen, trunkR };
}
