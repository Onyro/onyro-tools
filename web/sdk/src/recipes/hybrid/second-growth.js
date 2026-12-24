// hybrid/second-growth.js: SECOND GROWTH, a second L-system grown from a tree's first split and swept as coral fronds. The branching is the ONE crown system's split mode (crown-stack.js growFromSplit: leaders, levels, branches, reach, sweep, arc, droop, curl, with the stack's twist, lean, jitter, blend and seed); this file only sweeps each of its branches with a frond section, the frond engine's levels (coral-fronds/frond.js DETAIL) and the alien sheets' ribbon block (read only): flat to slightly cupped, fluted, tapering to a point, a slight twist along its length, the edge ruffled; the inner branches narrow stalks, the outer ones the fronds. The host is never touched: this only appends to the mesh after the host is drawn. GROWTHS the Remix tiles (none, fronds, streamers, plumes): a section and starting proportions each addSecondGrowth(B, host, G, level, o) -> { drawn, tips, of, tiers, envelope } G: the growth knobs (growthOf(K)); o.parts { flesh, vein, edge }, o.budget (triangles this growth may add) hostOfStems(stems, scale) the first split and the crown hull of a botany skeleton (the trunk's lowest child stem) Levels: full every branch; mid and far keep the stalks and a seeded share of the fronds (each branch's own number k, never by index), the kept ones a little wider so the crown keeps its cover.
import { ribbon, sweep, resample, clamp, lerp, sstep, V, TAU } from '../alien-sheets/blocks.js';
import { DETAIL, addFrond } from '../coral-fronds/frond.js';
import { growFromSplit } from '../crown-stack.js';

const { add, sub, scl, cross, norm } = V, UP = [0, 1, 0];
/** THE SECOND-GROWTH MEMBERS (a Remix slot): the section swept along each branch and the proportions it starts from */
export const GROWTHS = {
  none: { name: 'None', words: 'no second growth' },
};
/* per level: the share of the fronds kept and how much wider each kept frond is */
const KEEP = [{ share: 1, grow: 1 }, { share: 0.5, grow: 1.3 }, { share: 0.26, grow: 1.7 }];

/** the first split and the crown hull of a botany skeleton: the trunk's lowest child stem's foot; the hull of every limb point (centre, radii) */
export function hostOfStems(stems) {
  let split = null; for (const s of stems) if (s.level === 1 && s.pts.length && (!split || s.pts[0][1] < split[1])) split = s.pts[0].slice(0, 3);
  const pts = []; for (const s of stems) if (s.level >= 1) for (const q of s.pts) pts.push(q);
  if (!split) { const t = stems.find((s) => s.level === 0); split = t ? t.pts[Math.floor(t.pts.length * 0.5)].slice(0, 3) : [0, 1, 0]; }
  return { split, hull: hullOfPoints(pts.length ? pts : [split]) };
}
/** an axis-aligned hull of points as an ellipsoid: centre and radii */
export function hullOfPoints(pts) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); }
  return { centre: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], radii: [Math.max(0.05, (x1 - x0) / 2), Math.max(0.05, (y1 - y0) / 2), Math.max(0.05, (z1 - z0) / 2)] };
}

/** the stalk-to-frond width share along a branch (t 0..1): the inner branches a narrow even stalk, the tips widening from a narrow foot and tapering to a point by taper */
function widthAt(tip, taper, t) {
  if (!tip) return lerp(0.85, 1, t);
  const foot = lerp(0.3, 1, sstep(0, 0.35, t)), end = Math.sqrt(Math.max(0, 1 - Math.pow(t, 5 - 3 * taper)));
  return foot * lerp(1, 1 - 0.8 * t * t, taper) * Math.max(0.03, end);
}

export function addSecondGrowth(B, host, G, level = 0, o = {}) {
  const lvl = clamp(level | 0, 0, 2), D = DETAIL[lvl], KP = KEEP[lvl], mem = GROWTHS[G.kind] ?? GROWTHS.fronds, P = { flesh: 6, vein: 7, edge: 8, ...(o.parts ?? {}) };
  const res = growFromSplit(host, { leaders: G.leaders, levels: G.levels, branches: G.branches, reach: G.reach, sweep: G.sweep, arc: G.arc, droop: G.droop, curl: G.curl, radiate: G.radiate, ratio: G.ratio, twist: G.turn, lean: G.lean ?? 0.05, jitter: G.jitter, blend: G.blend, seed: G.seed });
  const all = res.branches.filter((b) => !b.drop), L = Math.max(1, Math.round(G.levels)), tipLen = all.filter((b) => b.tip).reduce((a, b) => a + b.len, 0) / Math.max(1, all.filter((b) => b.tip).length);
  /* the frond width in metres: the member's share of a frond's length times Width (1: the member's own), the stalks narrower toward the trunk */
  const W = Math.max(0.01, (G.width ?? 1) * mem.width * tipLen), cup = mem.cup, budget = o.budget ?? Infinity, t0 = B.idx.length / 3, hc = host.hull.centre;
  /* the fronds kept at this level: a seeded share (each frond's own number k) */
  const tips = all.filter((b) => b.tip).sort((a, b) => a.k - b.k), want = Math.max(1, Math.round(tips.length * KP.share));
  let drawn = 0, ft = 0;
  const sweepOne = (b) => {
    if (mem.tube) return tubeOne(b);
    const tip = b.tip, S = Math.max(2, Math.round(D.S * 0.7 * clamp(0.5 + b.len / Math.max(1e-3, tipLen) * 0.5, 0.6, 1.4))), sp = resample(b.pts, S), n = sp.length - 1;
    const wS = tip ? W * KP.grow * (0.85 + 0.3 * b.seed) : W * lerp(0.28, 0.6, b.lvl / Math.max(1, L - 1)), tw = (G.bladeTwist ?? 0.3) * Math.PI * (b.seed < 0.5 ? -1 : 1);
    /* the face looks out of the crown (its across direction level and round the trunk), turned by the blade twist along the frond */
    const side = (k) => { const a = sp[Math.max(0, k - 1)], c = sp[Math.min(n, k + 1)], T = norm(sub(c, a)), out = norm([sp[k][0] - hc[0] + 1e-6, 0.35, sp[k][2] - hc[2]]); let s = cross(T, out); if (Math.hypot(...s) < 1e-4) s = cross(T, UP); s = norm(s); return tip ? norm(add(scl(s, Math.cos(tw * k / n)), scl(cross(T, s), Math.sin(tw * k / n)))) : s; };
    const flute = lvl < 2 && tip ? Math.round((G.fluting ?? 3) * mem.flute) : 0, thk = Math.max(0.003, wS * (tip ? 0.12 : 0.3));
    ribbon(B, { spine: sp, side, width: (t) => Math.max(1e-4, wS * widthAt(tip, mem.taper, t)), M: tip ? Math.max(2, D.M - 2) : 2, cup: tip ? cup : cup * 0.3, ribs: flute, ribDepth: flute ? 0.08 : 0,
      ruffle: lvl < 2 && tip ? G.ruffle : 0, ruffleN: 5, endRuffle: lvl < 2 && tip ? G.ruffle * 0.3 : 0, endN: 3, thick: (t) => thk * lerp(1.3, 0.6, t), seed: b.seed, phase: b.seed * TAU,
      part: (t, x) => { const ax = Math.abs(x); if ((tip && t > 0.93) || ax > 0.84) return P.edge; if (ax < 0.13) return P.vein; return P.flesh; },
      along: (t) => clamp((b.lvl + t) / L, 0, 1), thin: (t, x) => clamp(0.2 + 0.6 * (1 - Math.abs(x)) * (1 - 0.5 * t), 0, 1) });
    drawn++;
  };
  /*
 * TUBE SWEEP: a round section tapering along each branch, thicker toward the split, the tips closed to a soft
 * point; one line of the tube is the vein (a glow mask), the very tip the edge mask. Tip blades: a coral blade from the frond engine
 * (coral-fronds/frond.js addFrond) on a seeded share of the tips, sized by Tip blade size
 */
  const SIDES = [7, 5, 3][lvl], R = Math.max(0.004, (G.width ?? 1) * mem.width * tipLen);
  const tubeOne = (b) => {
    const tip = b.tip, S = Math.max(2, Math.round(D.S * 0.6 * clamp(0.5 + b.len / Math.max(1e-3, tipLen) * 0.5, 0.6, 1.4))), sp = resample(b.pts, S), f = b.lvl / Math.max(1, L - 1);
    const r0 = R * KP.grow * lerp(1.7, 1, f) * (0.9 + 0.2 * b.seed), r1 = tip ? r0 * 0.22 : R * KP.grow * lerp(1.7, 1, (b.lvl + 1) / Math.max(1, L - 1));
    sweep(B, sp, (u) => lerp(r0, r1, Math.pow(u, 0.8)), { sides: SIDES, partAt: (u, th) => (tip && u > 0.94 ? P.edge : th < 1e-3 ? P.vein : P.flesh), along: (u) => clamp((b.lvl + u) / L, 0, 1), thick: () => clamp(0.6 - 0.35 * f, 0.15, 1),
      fs: () => Math.max(0.004, r0), seed: b.seed, close: tip, closeOut: r1 * 1.5, twist: (G.bladeTwist ?? 0.3) * Math.PI });
    drawn++;
    if (tip && (G.tipBlades ?? 0) > 0 && b.k2 < G.tipBlades && lvl < 2) {
      const e = sp[sp.length - 1], d = norm(sub(e, sp[sp.length - 2])), out = norm([e[0] - hc[0] + 1e-6, 0.35, e[2] - hc[2]]); let s = cross(d, out); if (Math.hypot(...s) < 1e-4) s = cross(d, UP);
      addFrond(B, { member: 'blade', length: Math.max(0.05, (G.tipBladeSize ?? 0.5) * tipLen), width: 0.18, thickness: Math.max(0.003, R * 0.4), splits: 2, splitAngle: 30, forks: 1, splitAt: 0.6, fluting: G.fluting ?? 3, veins: 0.5,
        ruffle: G.ruffle ?? 0.15, ruffleN: 5, curl: 25, droop: 0.05, taper: 0.4, cup: 0.15, lattice: 0, variety: 0.3 }, { p: e, T: d, S: norm(s), s: KP.grow, parts: { blade: P.flesh, vein: P.vein, edge: P.edge } }, lvl, Math.floor(b.seed * 1e6) + 3);
    }
  };
  for (const b of res.branches) b.k2 = (b.seed * 7.31 + b.k * 3.7) % 1;   /* which tips carry a blade: each tip's own numbers */
  /* the fronds in their seeded order, each bringing the stalks it stands on (drawn once): a coarser level or the budget drops whole fronds evenly over the crown, never a stalk with nothing on it */
  const byId = new Map(res.branches.map((b) => [b.id, b])), done = new Set();
  for (const b of tips) {
    if (ft >= want || B.idx.length / 3 - t0 > budget) break;
    const chain = []; for (let p = byId.get(b.parent); p && !done.has(p.id); p = byId.get(p.parent)) chain.push(p);
    for (const s of chain.reverse()) { sweepOne(s); done.add(s.id); }
    sweepOne(b); ft++;
  }

  return { drawn, tips: ft, of: tips.length, tiers: res.tiers, envelope: res.envelope, merged: res.merged, tris: B.idx.length / 3 - t0 };
}
