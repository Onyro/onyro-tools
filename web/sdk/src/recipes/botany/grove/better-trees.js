// @part job: the second forms of our weakest trees (oak, Scots pine, Aleppo pine) as records of the grove engine; new placements take them, old ids keep the first form (forms.js) better-trees.js. Records of the grove engine like every other, under names of their own, so the first forms (oak, pine; the Aleppo pine of build.js) grow byte for byte as saved. Data the engine reads only where a record has it (trees.js): crown.plates (the foliage as pads at uneven heights, each on its own bough), trunk.kink (a bent leader), trunk.roots (root fingers in place of the bell), snags (dead stubs under the crown). No leaf tile is added: the tiles' table is in every bake's key.
import { SPECIES } from './tree-species.js'; import { addHabits } from './tree-habit.js';

const merge = (base, over) => { const out = {}; for (const k of new Set([...Object.keys(base), ...Object.keys(over)])) { const b = base[k], o = over[k]; out[k] = (b && o && typeof b === 'object' && !Array.isArray(b)) ? { ...b, ...o } : (o !== undefined ? o : b); } return out; };

export const BETTER_GROVE = {
  /*
 * a short thick bole on roots, a few huge crooked limbs that leave it low and run almost level, and a crown of separate billows at their ends with sky and shadow between them, wider than high, flat below; leaves in clusters on
 * short twigs; an old one carries dead antlers over its top
 */
  oak2: merge(SPECIES.oak, {
    label: 'English oak', leaf: 'oak', crownLeaf: 'oakcluster',
    crown: { base: 0.24, width: 0.55, peak: 0.44, round: 0.62, irregular: 0.34, shell: 0.88, lobes: 0, clump: 0.8, holes: 0.1, holeScale: 0.1, attractors: 4000, billows: { n: 8, top: 3, size: 0.2, flat: 0.84 } },
    trunk: { radius: 0.046, leader: 0.4, lumps: 0.24, flare: 0.3, flareLobes: 6, roots: 0.65, pipeMin: 1.5, limbs: { from: 0.12, to: 0.3, crook: 0.05, rise: 0.4, girth: 0.44 } },
    grow: { tropism: -0.02, gnarl: 0.55 },
    twig: { splits: 2, length: 0.2, angle: 0.62, radius: 0.0045 },
    cards: { size: 0.5, perTwig: 7, up: 0.45, droop: 0.1 },
    snags: { antlers: 9, n: 0, from: 0.2, len: 0.05 },
  }),
  /* flat plates of needles at uneven heights on long bare boughs, a leader that has bent, dead snags on the bole, the orange upper stem */
  pine2: merge(SPECIES.pine, {
    label: 'Scots pine', leaf: 'pine', crownLeaf: 'pinetuft',
    crown: { base: 0.4, width: 0.3, peak: 0.5, round: 0.5, irregular: 0.4, shell: 0.4, lobes: 0, clump: 0.9, holes: 0.12, holeScale: 0.07, attractors: 2600, plates: { n: 13, size: 0.1, flat: 0.36, top: 3, low: 0.0, reach: 1 } },
    trunk: { radius: 0.02, leader: 0.86, lean: 0.03, sweep: 0.05, flare: 0.32, flareLobes: 5, lumps: 0.06, kink: 0.075, kinkAt: 0.62, roots: 0.5 },
    grow: { tropism: -0.02, gnarl: 0.5 },
    twig: { splits: 2, length: 0.17, angle: 0.7, radius: 0.006 },
    cards: { size: 0.4, perTwig: 9, droop: 0, up: 0.95, cross: true },
    snags: { n: 7, from: 0.3, len: 0.05 },
  }),
  /* an open, rounded, uneven crown of light green needles in bunches on two or three arching leaders, a leaning grey stem */
  aleppo: merge(SPECIES.stonepine, {
    label: 'Aleppo pine', leaf: 'pine', crownLeaf: 'pinebunch', height: 14,
    crown: { base: 0.3, width: 0.42, peak: 0.55, round: 0.6, irregular: 0.5, shell: 0.5, lobes: 0, clump: 0.85, holes: 0.2, holeScale: 0.09, attractors: 2800, plates: { n: 15, size: 0.125, flat: 0.62, top: 3, low: 0.05, reach: 1 } },
    trunk: { radius: 0.03, leader: 0.7, leaders: 2, splitAt: 0.36, leaderAngle: 0.42, lean: 0.09, sweep: 0.1, flare: 0.3, flareLobes: 5, lumps: 0.1, roots: 0.6 },
    grow: { tropism: 0.1, gnarl: 0.5 },
    twig: { splits: 2, length: 0.18, angle: 0.65, radius: 0.006 },
    cards: { size: 0.38, perTwig: 9, droop: 0.05, up: 0.7, cross: true },
    bark: { furrow: 0.6, plates: 0.55, scale: 0.2 },
    tint: { leaf: [1.05, 1.08, 0.92], bark: [1.0, 0.98, 0.95] }, snags: { n: 3, from: 0.2, len: 0.04 },
  }),
};
/* a tall straight spire in whorls: each year's ring of boughs sweeps down and lifts at its tip, foliage hanging along it in flat curtains, sky between the whorls, the lowest boughs near the ground */
BETTER_GROVE.spruce2 = merge(SPECIES.pine, { label: 'Norway spruce', height: 28, leaf: 'pine', crownLeaf: 'sprucecomb', gloss: 0.15,
  crown: { base: 0.055, width: 0.235, peak: 0.12, round: 1, irregular: 0.2, shell: 0.4, lobes: 0, clump: 0.6, holes: 0.06, holeScale: 0.03, attractors: 500, tiers: { n: 33, boughs: 6, sag: 0.62, lift: 0.3, wide: 0.3, hang: 0.03, sprays: 3300, bare: 0.34, one: 1, side: 1 } },
  rev: 2 /* a bake of the first try is not its bake */,
  trunk: { radius: 0.0108, taper: 0.85, leader: 0.985, lean: 0.008, sweep: 0.012, flare: 0.22, flareLobes: 6, lumps: 0.03, roots: 0.5 }, grow: { step: 0.017, tropism: -0.05, gnarl: 0.2 },
  twig: { splits: 1, length: 0.16, angle: 0.5, radius: 0.005 }, cards: { size: 1.15, perTwig: 8, droop: 0.45, up: 0.15, cross: false }, bark: { furrow: 0.4, plates: 0.7, scale: 0.16, upper: 2 }, tint: { leaf: [0.98, 1.08, 1.0], bark: [1.0, 0.92, 0.86] }, snags: { n: 6, from: 0.02, len: 0.03, girth: 0.3 } });
/* the same by parameters alone: the lone field oak, lower, wider and more broken, with more dead wood. (A beech was tried the same way and read thinner than its first shape: it keeps that) */
BETTER_GROVE.field2 = merge(BETTER_GROVE.oak2, { label: 'Field oak', height: 15, crown: { width: 0.6, base: 0.2, billows: { n: 7, top: 2, size: 0.205, flat: 0.8 } }, trunk: { radius: 0.056, limbs: { from: 0.1, to: 0.26, crook: 0.06, rise: 0.45, girth: 0.46 } }, snags: { antlers: 14, n: 2, from: 0.12, len: 0.05 } });
export function addBetterTrees() { Object.assign(SPECIES, BETTER_GROVE); addHabits(SPECIES); }   /* the habits read off photos, with the new leaf (one switch) */

const h01 = (a, b = 0) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** the foliage pads of a record with crown.plates: [{ p: [x, y, z], r, f (its thickness over its radius) }], `top` of them making the uneven crown top, the rest standing out from the stem round the golden angle at
 *  jittered heights, no two at one level on one side; low: how far under the crown's base one may hang (share of its height). K.clumping gathers them (fewer, tighter), K.branchDensity fills them. Its own numbers: no draw of the tree's. */
export function platesOf(R, env) {
  const P = R.sp.crown.plates, K = R.K, H = R.H, s = R.seed * 57 + 11, n = Math.max(3, Math.round(P.n * (0.7 + 0.55 * K.age) / Math.max(0.6, 0.6 + 0.4 * K.clumping))), out = [], y0 = env.y0, y1 = env.y1;
  for (let i = 0; i < n; i++) {
    const top = i < P.top, u = top ? 1 - 0.09 * i - 0.05 * h01(s, i) : (i - P.top + 0.25 + 0.6 * h01(s, i + 40)) / (n - P.top), t = top ? u * 0.93 : -P.low + u * (0.84 + P.low);
    const y = y0 + t * (y1 - y0), [ax, az] = env.axis(y), a = i * 2.39996 + 1.1 * (h01(s, i + 80) - 0.5) + h01(s, 7) * 6.283, w = env.prof(Math.min(0.96, Math.max(0.06, t))) * P.reach, d = top ? env.W * 0.34 * (0.3 + h01(s, i + 120)) * (i ? 1 : 0.35) : env.W * w * (0.52 + 0.4 * h01(s, i + 120));
    const r = P.size * H * (0.74 + 0.6 * h01(s, i + 160)) * (top ? 0.95 : 1.12 - 0.3 * t) * (0.8 + 0.2 * K.crownWidth);
    out.push({ p: [ax + Math.cos(a) * d, y, az + Math.sin(a) * d], r, f: P.flat * (0.8 + 0.4 * h01(s, i + 200)) * (top ? 1.25 : 1) }); }
  return out;
}
/** the billows of a record with crown.billows, the big separate masses of an oak: the first `top` of them the uneven top, the rest round the bole at the ends of its limbs, each its own size and height -> as platesOf, side: true for
 *  the ones a limb carries. Spread by env.W (Crown width), fewer and larger with Clumps, flatter or taller with Crown roundness. Its own numbers: no draw of the tree's */
export function billowsOf(R, env) {
  if (env.billows) return env.billows; const B = R.sp.crown.billows, K = R.K, H = R.H, s = R.seed * 67 + 19, n = Math.max(4, Math.min(K.clumping < 0.7 ? 11 : 8, Math.round((B.n + (h01(s, 1) - 0.4) * 1.6) * (0.86 + 0.26 * K.age) * (1.25 - 0.25 * K.clumping)))), m = n - B.top, out = [], y0 = env.y0, dy = env.y1 - env.y0, a0 = h01(s, 7) * 6.283, rd = Math.pow(K.crownRound ?? 1, 0.45), fat = 1 + 0.12 * (K.clumping - 1) + 0.25 * (7 / n - 1);
  for (let i = 0; i < n; i++) { const top = i < B.top, q = i - B.top, a = top ? a0 + i * 2.7 + 0.8 * h01(s, i + 9) : a0 + ((q + 0.55 * (h01(s, i + 20) - 0.5)) * 6.2832) / m, r = B.size * H * (0.78 + 0.5 * h01(s, i + 40)) * fat * (top ? 1.06 : 1), f = Math.min(1.1, B.flat * (0.85 + 0.3 * h01(s, i + 60)) * rd);
    const y = top ? y0 + dy * (i ? 0.42 + 0.16 * h01(s, i + 80) : 0.78) - 0.1 * r : y0 + dy * (0.13 + 0.28 * h01(s, i + 80) * rd), d = top ? env.W * (i ? 0.46 : 0.1) * (0.75 + 0.5 * h01(s, i + 100)) : env.W * (0.6 + 0.24 * h01(s, i + 100)), [ax, az] = env.axis(y); out.push({ p: [ax + Math.cos(a) * d, y, az + Math.sin(a) * d], r, f, side: !top, a }); }
  if (K.history > 0) { let x = 0, z = 0, w = 0; for (const q of out) { const [ax, az] = env.axis(q.p[1]), g = q.r * q.r; x += (q.p[0] - ax) * g; z += (q.p[2] - az) * g; w += g; } for (const q of out) { q.p[0] -= x / w; q.p[2] -= z / w; } }   /* a few big masses stand off their stem by chance: of a tree with a history that is taken back, so the side it leans to is the wind's */
  return (env.billows = out);
}
/** a point of a billow: near its skin (the leaves live in the outer metre), a dome above, nearly flat below */
export function inBillow(q, rnd) { const a = rnd() * 6.2832, u = 2 * rnd() - 1, k = Math.sqrt(1 - u * u), t = 0.5 + 0.5 * Math.cbrt(rnd()), y = u * t * q.f; return [q.p[0] + Math.cos(a) * k * t * q.r, q.p[1] + (y > 0 ? y : y * 0.42) * q.r, q.p[2] + Math.sin(a) * k * t * q.r]; }
/** the great limbs (trunk.limbs: { from, to (share of the height they leave the bole at), crook (share of the height a kink throws them aside), rise (share of the run they hold level) }): one to each side billow, in the graph before
 *  the crown grows, so the billow fills from its limb's end. Marked G.limb: the damage never takes one */
export function growLimbs(G, desc, F) {
  desc.roots.forEach((R, ri) => { const L = R.sp.trunk.limbs, B = R.sp.crown.billows; if (!L || !B) return; const H = R.H, s = R.seed * 43 + 3, step = R.sp.grow.step * H * 0.8, bole = []; for (let i = 0; i < G.n; i++) if (G.root[i] === ri && G.flag[i] & F.F_TRUNK) bole.push(i); G.limb ??= [];
    billowsOf(R, R.env).filter((q) => q.side).forEach((q, k) => { const yb = H * (L.from + (L.to - L.from) * h01(s, k)) * Math.min(1.5, R.K.crownBase), at = bole.reduce((b, i) => (Math.abs(G.y[i] - yb) < Math.abs(G.y[b] - yb) ? i : b), bole[0]), A = G.p(at), E = [q.p[0], q.p[1] - q.r * q.f * 0.3, q.p[2]], run = Math.hypot(E[0] - A[0], E[2] - A[2]), n = Math.max(4, Math.round(Math.hypot(run, E[1] - A[1]) / step)), sx = -(E[2] - A[2]) / run, sz = (E[0] - A[0]) / run, ph = h01(s, k + 20) * 6.283, w1 = 1.3 + 0.8 * h01(s, k + 40); let prev = at;
      for (let j = 1; j <= n; j++) { const t = j / n, env = Math.sin(Math.PI * Math.min(1, t * 1.02)), c = L.crook * H * Math.min(2, R.K.gnarl) * env, z = (u) => { const v = u * 5 + ph, i = Math.floor(v), f = v - i; return (h01(s + k * 13, i) * (1 - f) + h01(s + k * 13, i + 1) * f) * 2 - 1; }, side = c * (0.7 * Math.sin(ph + t * w1 * 4.4) + 0.75 * z(t)), up = 0.6 * c * z(t + 3.3), lv = Math.max(0, (t - L.rise) / (1 - L.rise)), y = A[1] + (E[1] - A[1]) * (0.22 * t + 0.78 * lv * lv) + up;
        prev = G.add(A[0] + (E[0] - A[0]) * t + sx * side, Math.max(0.08 * H, y), A[2] + (E[2] - A[2]) * t + sz * side, prev, t > 0.5 ? F.F_GROW : 0, ri); G.limb[prev] = L.girth * (1 - 0.62 * t) * (0.8 + 0.4 * h01(s, k + 60)); } }); });   /* its least girth there, a share of the bole's */
}
/** the boughs of a record with crown.tiers (a spruce, a fir): { n whorls, boughs a whorl, sag (how far a bough falls over its run), lift (how much its tip rises again), wide (its curtain's half width over its run), hang (how deep the
 *  curtain hangs, share of the height) } -> [{ y, a, len, r0 }] from the ground up, each whorl turned from the last, lengths a cone's (Crown roundness bends the cone out or in), every bough its own by a little. Its own numbers */
/*
 * what one tree is beside the next, spread evenly over neighbouring seeds (a wood grows variants 1000, 1007, 1014) and not left to
 * chance: narrow or broad, hollow or full in its outline, how far its stem is bare, the side that stood in another's shade, the bites where boughs broke out, the few that outreach the rest. Read from crown.tiers.one
 */
const mienOf = (R) => { const k = Math.floor(R.seed / 7) + (R.seed % 7) * 3.7, u = (a, b = 0) => { const v = k * a + b; return v - Math.floor(v); }, s = R.seed * 61 + 17, S = (R.sp.crown.tiers.one ?? 0) * Math.min(1.6, 0.5 + 0.5 * R.K.gnarl), old = Math.max(0, Math.min(1, (R.K.age - 0.2) / 0.75));
  const bites = []; const gap = Math.max(0, R.K.gaps); for (let i = 0; i < 6; i++) bites.push({ t: 0.1 + 0.13 * i + 0.16 * h01(s, i), a: u(0.7549, 0.3) * 6.283 + i * 2.39996 + h01(s, i + 9), w: (0.5 + 0.6 * h01(s, i + 19)) * Math.min(1.5, 0.6 + 0.4 * gap), h: 0.035 + 0.055 * h01(s, i + 29), d: (0.45 + 0.5 * h01(s, i + 39)) * (h01(s, i + 49) < (0.5 + 0.35 * old) * gap ? 1 : 0) });
  return { S, wide: 1 + S * (0.62 * u(0.618034, 0.2) - 0.3), cone: 1 + S * (0.75 * u(0.7549, 0.55) - 0.3), sag: 1 + S * (0.7 * u(0.5698, 0.1) - 0.25), dense: 1 + S * (0.34 * u(0.8192, 0.4) - 0.17), bare: R.sp.crown.tiers.bare * Math.pow(old, 1.2) * (0.5 + 1.1 * u(0.618034, 0.65)) * Math.min(2.2, R.K.crownBase), weak: u(0.3247, 0.15) * 6.283, thin: S * (0.3 + 0.36 * u(0.5698, 0.7)), bites, s }; };
export function tiersOf(R, env) {
  if (env.tiers) return env.tiers; const B = R.sp.crown.tiers, K = R.K, s = R.seed * 83 + 29, out = [], y0 = env.y0, dy = env.y1 - y0, M = (env.mien = mienOf(R)), n = Math.max(6, Math.round(B.n * M.dense * (0.75 + 0.45 * K.age) * (1.2 - 0.2 * K.clumping))), e = ((B.cone ?? 1.12) /* under 1 full in the middle, over 1 hollow */ * M.cone) / Math.pow(K.crownRound ?? 1, 0.8), wd = [Math.sin(K.windBentDir * Math.PI / 180), -Math.cos(K.windBentDir * Math.PI / 180)];   /* over 1: a slightly hollow cone */
  for (let i = 0; i < n; i++) { const t0 = 1 - Math.pow(1 - (i + 0.35 + 0.5 * (h01(s, i) - 0.5)) / n, 1.3) /* closer whorls toward the top, where the boughs are short */, m = Math.max(3, Math.round(B.boughs * (1.05 - 0.45 * t0) + (h01(s, i + 60) - 0.5))), turn = i * 1.13 + h01(s, i + 90); for (let j = 0; j < m; j++) { const k = i * 16 + j, t = Math.min(0.985, t0 + (0.9 / n) * (h01(s, k + 200) - 0.5)), a = turn + ((j + 0.4 * Math.min(2, K.gnarl) * (h01(s, k + 600) - 0.5)) * 6.2832) / m;
    /* its length: the cone's, then what this tree went through: the shaded side short, a slow wave up the crown, a bite where boughs broke out, now and then one that outreaches the rest, the windward side cropped */
    const c1 = Math.cos(a - M.weak), wave = 0.3 * M.S * (Math.sin(t * 9 + 1.3 * Math.cos(a) + M.s) * 0.6 + Math.sin(t * 21 + 2 * Math.sin(a) + M.s * 1.7) * 0.4) * Math.min(1, 2.5 * (1 - t)); let g = (0.8 + 0.34 * h01(s, k + 1000) + (h01(s, k + 1400) > 0.9 ? 0.34 * M.S * (1 - t) : 0)) * (1 - M.thin * Math.max(0, c1) * (1 - 0.6 * t)) * (1 + wave) * (1 - 0.5 * Math.min(1, K.windBent) * Math.max(0, -(Math.cos(a) * wd[0] + Math.sin(a) * wd[1])));
    for (const q of M.bites) if (Math.abs(t - q.t) < q.h && Math.cos(a - q.a) > Math.cos(q.w)) g *= 1 - q.d;
    const len = env.W * M.wide * Math.pow(1 - t, e) * Math.min(1, 0.82 + 2.2 * t) * g, y = y0 + t * dy, low = (y / R.H - M.bare) / (0.05 + 0.1 * M.bare) + 0.8 * (h01(s, k + 1800) - 0.5), dead = low < 0 && M.bare > 0.02;   /* under M.bare the boughs are gone, some of them still there as dead sticks; just above, thin */
    if (dead && h01(s, k + 2200) > 0.5) continue; if (len > 0.004 * R.H) out.push({ y, a, len: dead ? len * (0.06 + 0.4 * h01(s, k + 2600) * h01(s, k + 2700)) : len * Math.min(1, 0.62 + 0.38 * low), t, k, dead, thin: dead ? 0 : Math.min(1, 0.45 + 0.55 * low) }); } }
  return (env.tiers = out);
}
/** a point s (0 the stem, 1 the tip) along bough q: down from the stem, up again at the end; older, lower boughs fall more */
export function boughAt(R, env, q, s) { const B = R.sp.crown.tiers, [ax, az] = q.at ?? env.axis(q.y), age = (env.mien?.sag ?? 1) * 1.25 * (1 - q.t) - 0.25 - 3.4 * Math.max(0, q.t - 0.9) * 10 * 0.5 /* the top's young boughs still climb, the last round the leader stand nearly up */, r = q.len * s * (q.t > 0.94 ? 0.3 : 1), fall = q.len * age * (B.sag * Math.sin(Math.min(1, s * 0.92) * 1.5708) - B.lift * s * s * s); return [ax + Math.cos(q.a) * r, Math.max(0.12, q.y - (fall > 0 ? fall / (1 + fall / (1.1 * q.y)) : fall)) /* a low bough lies out over the ground, it does not dive into it */, az + Math.sin(q.a) * r]; }
/** a point of a bough's hanging curtain */
export function inBough(R, env, q, rnd) { const B = R.sp.crown.tiers, s = 0.16 + 0.86 * Math.sqrt(rnd()), p = boughAt(R, env, q, s), w = q.len * B.wide * (1.12 - s) * (2 * rnd() - 1), dn = B.hang * R.H * (0.35 + 0.65 * (1 - q.t)) * rnd() * rnd() * Math.min(1, s * 2) * (1 - 0.6 * Math.max(0, s - 0.6)); return [p[0] - Math.sin(q.a) * w, Math.max(0.12, p[1] - dn - 0.25 * Math.abs(w)), p[2] + Math.cos(q.a) * w]; }
/** the boughs themselves in the graph, before the curtains grow from them */
export function growBoughs(G, desc, F) {
  desc.roots.forEach((R, ri) => { if (!R.sp.crown.tiers) return; const bole = []; for (let i = 0; i < G.n; i++) if (G.root[i] === ri && G.flag[i] & F.F_TRUNK) bole.push(i); const step = R.sp.grow.step * R.H * 1.1; let b = 0;
    for (const q of tiersOf(R, R.env)) { while (b < bole.length - 1 && G.y[bole[b + 1]] <= q.y) b++; while (b > 0 && G.y[bole[b]] > q.y) b--; let prev = bole[b]; { const c = bole[Math.min(bole.length - 1, b + 1)], f = Math.max(0, Math.min(1, (q.y - G.y[prev]) / Math.max(1e-6, G.y[c] - G.y[prev]))); q.at = [G.x[prev] + (G.x[c] - G.x[prev]) * f, G.z[prev] + (G.z[c] - G.z[prev]) * f]; }   /* where the stem really is: the crown's own axis stands still over its middle, a leaning top left its boughs behind */ const n = Math.max(2, Math.round(q.len / step)); for (let j = 1; j <= n; j++) { const p = boughAt(R, R.env, q, (j / n) * 0.9); prev = G.add(p[0], p[1], p[2], prev, q.dead ? F.F_DEAD : F.F_GROW, ri); if (q.dead) (G.fixR ??= [])[prev] = R.sp.trunk.radius * R.H * 0.075 * (1 - 0.6 * j / n); (q.nodes ??= []).push(prev); } q.foot = bole[b];
      if (R.sp.crown.tiers.side && !q.dead && q.len > 0.055 * R.H) for (let j = 1; j < n - 1; j++) { const u = j / n; if (u < 0.22 || h01(R.seed * 29 + 3, q.k * 31 + j) > 0.75) continue; const sg = j % 2 ? 1 : -1, a = q.a + sg * (0.75 + 0.35 * h01(R.seed * 29 + 5, q.k * 31 + j)), L = q.len * 0.36 * (1.15 - u) * (0.7 + 0.6 * h01(R.seed * 29 + 7, q.k * 31 + j)), m = Math.max(1, Math.round(L / (step * 1.3))), o = G.p(q.nodes[j - 1]); let at = q.nodes[j - 1]; const N = []; for (let i = 1; i <= m; i++) { const v = i / m; at = G.add(o[0] + Math.cos(a) * L * v, Math.max(0.12, o[1] - L * 0.32 * v), o[2] + Math.sin(a) * L * v, at, F.F_GROW, ri); N.push(at); } (q.sides ??= []).push({ nodes: N, foot: q.nodes[j - 1], a, len: L }); } } R.env.leader = bole.filter((i) => G.y[i] > 0.9 * R.H); });
}
/** the needles of a tree of boughs, laid along the wood as it stands (not at random twig ends, which read as puffs): long feathered sprays shingled out along each bough, wide near the stem and narrow at the tip, every one drooping, and under
 *  them a curtain that hangs. Sizes follow the bough, so the top closes to a point. Read by placeCards; Leaf density is how many, Leaf size how long, a dead or broken bough has none. Its own numbers */
export function curtainCards(G, desc, F, tile, more) {
  const cards = [], unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  desc.roots.forEach((R) => { const B = R.sp.crown.tiers, C = R.sp.cards, K = R.K; if (!B) return; const s = R.seed * 101 + 37, Q = tiersOf(R, R.env), want = B.sprays * K.leafDensity * (0.6 + 0.4 * K.branchDensity), pw = (B.side ? 1.12 : 1.35) + 0.65 * (B.even ?? 0), evenly = (x) => (B.even ? x + (C.size * 0.9 - x) * B.even : x),   /* even: cords of one length over the whole tree, more of them where the boughs are long, instead of the largest at eye height */ sum = Q.reduce((a, q) => a + (q.dead ? 0 : Math.pow(q.len, pw)), 0), H = R.H; let id = 0;
    const put = (at, dir, face, size0, node) => { const size = B.side ? Math.min(size0, 0.25 + 1.1 * at[1]) : size0;   /* a low bough's cords end above the ground */ const up = unit(dir), d = face[0] * up[0] + face[1] * up[1] + face[2] * up[2], n = unit([face[0] - up[0] * d, face[1] - up[1] * d, face[2] - up[2] * d]), r = h01(s, 7000 + id * 3), [ax, az] = R.env.axis(at[1]); cards.push({ at, up, n, size: size * K.leafSize * (0.86 + 0.28 * h01(s, 7001 + id * 3)), node, o: unit([at[0] - ax, 0.35 * R.env.W, at[2] - az]), rnd: r, cross: C.cross, tile: tile + ((r * 7.31) % 1 < 0.5 ? more : 0) }); id++; };
    for (const q of Q) { if (q.dead) continue; const nodes = (q.nodes ?? []).filter((i) => !(G.flag[i] & F.F_GONE)); if (!nodes.length) continue; const P = [q.foot, ...nodes].map((i) => [G.x[i], G.y[i], G.z[i]]), n = Math.max(3, Math.round((want * q.thin * (q.sides ? 0.72 : 1) * Math.pow(q.len, pw)) / sum)), size = evenly(Math.min(C.size * 1.5, C.size * (0.3 + 0.36 * q.len / (0.1 * H)) + 0.12 * q.len));
      if (q.t > 0.22 && !(G.flag[nodes[0]] & (F.F_DEAD | F.F_STUB))) put(P[0], [Math.cos(q.a + 0.5) * 0.6, q.t > 0.93 ? 0.9 : -0.55, Math.sin(q.a + 0.5) * 0.6], [Math.cos(q.a), 0.4, Math.sin(q.a)], size * 0.62, nodes[0]);   /* one against the stem, so the crown is closed to the foot */
      for (let j = 0; j < n; j++) { const u = Math.min(0.999, Math.pow((j + 0.5 + 0.6 * (h01(s, q.k * 97 + j) - 0.5)) / n, 0.82)), x = u * (P.length - 1), i = Math.floor(x), g = x - i, a = P[i], b = P[i + 1], at = [a[0] + (b[0] - a[0]) * g, a[1] + (b[1] - a[1]) * g, a[2] + (b[2] - a[2]) * g], node = nodes[Math.max(0, i - 1 + (g > 0.5 ? 1 : 0))] ?? nodes[0]; if (G.flag[node] & (F.F_DEAD | F.F_STUB)) continue;
        const hang = j % 3 === 2, side = (j % 2 ? 1 : -1) * (1.15 - 0.95 * u) * (0.55 + 0.6 * h01(s, q.k * 89 + j + 500)), ca = Math.cos(q.a + side), sa = Math.sin(q.a + side), top = q.t > 0.93, dn = top ? -0.9 : hang ? 1.5 - 0.6 * u : 0.24 + 0.3 * (1 - q.t) * (1 - u);
        put(at, [ca, -dn, sa], hang ? [ca, 0.5, sa] : [ca * 0.35, 1, sa * 0.35], size * (hang ? 0.8 : 1) * (1.05 - 0.3 * u), node); }
      if (B.side) put(P[P.length - 1], [Math.cos(q.a), q.t > 0.9 ? 0.5 : -0.12, Math.sin(q.a)], [-Math.cos(q.a) * 0.1, 1, -Math.sin(q.a) * 0.1], size * 0.62, nodes[nodes.length - 1]); }   /* the tip carries its own shoot */
    for (const q of Q) for (const [si, S] of (q.sides ?? []).entries()) { const N = S.nodes.filter((i) => !(G.flag[i] & (F.F_GONE | F.F_DEAD | F.F_STUB))); if (N.length < S.nodes.length || G.flag[S.foot] & (F.F_GONE | F.F_DEAD | F.F_STUB)) continue; const P = [S.foot, ...N].map((i) => [G.x[i], G.y[i], G.z[i]]), n = Math.max(2, Math.round(want * q.thin * 0.8 * Math.pow(S.len, pw) / sum)), size = evenly(Math.min(C.size * 1.25, C.size * 0.42 + 0.3 * S.len));   /* the side branches of a long bough: a flat fan, its cords hanging */
      for (let j = 0; j < n; j++) { const x = Math.min(0.99, (j + 0.4 + 0.3 * h01(s, q.k * 71 + si * 13 + j)) / n) * (P.length - 1), i = Math.floor(x), g = x - i, a = P[i], b = P[i + 1], w = S.a + (j % 2 ? 0.35 : -0.35) * h01(s, q.k * 73 + si * 17 + j); put([a[0] + (b[0] - a[0]) * g, a[1] + (b[1] - a[1]) * g, a[2] + (b[2] - a[2]) * g], [Math.cos(w), -0.3, Math.sin(w)], [Math.cos(w) * 0.25, 1, Math.sin(w) * 0.25], size, N[Math.min(N.length - 1, i)]); } }
    const L = (R.env.leader ?? []).filter((i) => !(G.flag[i] & F.F_GONE)); for (const [m, i] of L.entries()) { const t = (G.y[i] / H - 0.9) / 0.1; for (let j = 0; j < 3; j++) { const a = (m * 3 + j) * 2.39996; put([G.x[i], G.y[i], G.z[i]], [Math.cos(a) * 0.45, 1.1, Math.sin(a) * 0.45], [Math.cos(a), 0.3, Math.sin(a)], C.size * (0.5 - 0.26 * Math.min(1, t)), i); } } });   /* the leader: short sprays pressed up along it to a clean point */
  cards.midKeep = 0.27; cards.midCross = true;   /* few and long: the mid level keeps a quarter (an eighth of them would be puffs again) and crosses each, so none is lost edge on; near, the real needles have their own depth */
  return cards;
}
/** the same once the crown has grown (each mass fills as it can): the wood (by its upper half, the side the eye reads a lean from) moved back over its own stem's line by one shift that grows with height, so nothing comes apart. Only a tree of billows with a history */
export function balance(G, desc) {
  desc.roots.forEach((R, ri) => { if (!R.sp.crown.billows || !(R.K.history > 0)) return; let x = 0, z = 0, y = 0, n = 0; for (let i = 0; i < G.n; i++) if (G.root[i] === ri && !G.kids[i].length && G.y[i] > 0.5 * R.H) { const [ax, az] = R.env.axis(G.y[i]); x += G.x[i] - ax; z += G.z[i] - az; y += G.y[i]; n++; } if (!n) return;
    const k = 1 / Math.max(0.2, y / n / R.H) / n; for (let i = 0; i < G.n; i++) if (G.root[i] === ri && G.y[i] > 0) { const q = Math.min(1, G.y[i] / R.H); G.x[i] -= x * k * q; G.z[i] -= z * k * q; } });
}
/** dead stubs on the bole under the crown (snags: { n, from (share of the height), len (share) }): nodes into the graph with their own radius, flagged dead; its own numbers, after the twigs, so nothing else moves */
export function addSnags(G, desc, F) {
  desc.roots.forEach((R, ri) => { const S = R.sp.snags; if (!S) return;
    if (S.antlers) { const s = R.seed * 73 + 9, n = Math.round(S.antlers * Math.max(0, (R.K.age - 0.6) / 0.4) * (0.6 + R.K.deadWood)), tops = []; if (n > 0) { G.fixR ??= []; for (let i = 0; i < G.n; i++) if (G.root[i] === ri && !(G.flag[i] & F.F_DEAD)) tops.push(i); tops.sort((a, b) => G.y[b] - G.y[a]); const hi = tops.slice(0, Math.max(12, Math.round(tops.length * 0.06)));   /* an old oak's antlers: bare forked wood over the top */
      for (let k = 0; k < n; k++) { const at0 = hi[Math.floor(h01(s, k) * hi.length)], a = h01(s, k + 20) * 6.283, L = R.H * (0.045 + 0.055 * h01(s, k + 40)); const fork = (at, d, l, lv, r) => { const q = G.add(G.x[at] + d[0] * l, G.y[at] + d[1] * l, G.z[at] + d[2] * l, at, F.F_DEAD, ri); G.fixR[q] = r; if (lv > 0) for (const sg of [-1, 1]) { const c = Math.cos(a + lv + sg * 1.2) * 0.55, e = Math.sin(a + lv + sg * 1.2) * 0.55, m = Math.hypot(d[0] + c, d[1] + 0.1, d[2] + e); fork(q, [(d[0] + c) / m, (d[1] + 0.1) / m, (d[2] + e) / m], l * (0.62 + 0.2 * h01(s, k * 5 + lv + sg)), lv - 1, r * 0.6); } }; fork(at0, [Math.cos(a) * 0.35, 0.92, Math.sin(a) * 0.35], L, 2, 0.0021 * R.H); } } }
    if (!S.n) return; const s = R.seed * 91 + 5, n = Math.round(S.n * (0.5 + 0.5 * R.K.age + R.K.deadWood)), bole = []; for (let i = 0; i < G.n; i++) if (G.root[i] === ri && G.flag[i] & F.F_TRUNK && G.y[i] > S.from * R.H && G.y[i] < R.env.y0 + 0.15 * (R.env.y1 - R.env.y0)) bole.push(i); if (!bole.length) return;
    G.fixR ??= []; const rb = R.sp.trunk.radius * R.H;
    for (let k = 0; k < n; k++) { let at = bole[Math.floor(h01(s, k) * bole.length)]; const a = k * 2.39996 + h01(s, k + 30), L = S.len * R.H * (0.4 + 1.1 * h01(s, k + 60)), m = 2 + (h01(s, k + 90) > 0.6 ? 1 : 0); let d = [Math.cos(a), 0.12 - 0.35 * h01(s, k + 120), Math.sin(a)];
      for (let j = 1; j <= m; j++) { const q = G.add(G.x[at] + d[0] * L / m, G.y[at] + d[1] * L / m, G.z[at] + d[2] * L / m, at, F.F_DEAD, ri); G.fixR[q] = rb * (S.girth ?? 1) * (0.13 + 0.1 * h01(s, k + 150)) * (1 - 0.3 * j / m); at = q; d = [d[0] + 0.35 * (h01(s, k * 7 + j) - 0.5), d[1] - 0.12, d[2] + 0.35 * (h01(s, k * 11 + j) - 0.5)]; } } });
}
