// tree-habit.js. @part job: a real tree's habit from a row of numbers read off photos: a crown of many small clouds of foliage inside the species' outline, and limbs that reach them through smooth forks The second forms (better-trees.js) had a crown of 8 to 15 big puffs on bent pipes. A real crown is dozens of small clouds, and its limbs divide on the way to them, each fork leaving along its parent. One engine for every tree that is not a mast in whorls (a spruce keeps better-trees.js tiersOf); a species is a row (HABITS), never a case in the code: crown.clouds { size (a cloud's radius, share of the height), gap (how far apart, in radii: 1.2 touching, 2 sky between them), flat (thickness over radius), skin (how near the crown's outside they sit: 0 all through, 0.8 a shell), masses { n, r (share of the height), flat (their width over their depth: 1.25 a ball, 3 a plate), out (how far past r they fill), part (the sky between two, share of the height), broken (how unevenly they reach the outline) }: the big heads the clouds gather in; none: spread evenly, small (how much smaller toward the outside), fill (leaf shoots in a cloud: 1 the usual) } trunk.reach { from (share of the height the first limb may leave at), share (0 every cloud its own limb off the bole... 1 few great limbs that divide late), turn (how sharply a branch may leave its parent: 0.4 broom, 1.2 square), limbs { n, vary (more or fewer), out (how far they reach, share of the crown), apart (over how much of the bole's top they leave), off (the share of the clouds that may hang on the bole itself) }: the great limbs a short bole divides into, knots (how lumpy a limb is, share of its girth), rise (how the branch ends point: -1 hanging, 0 level, 1 up), crook (how far a limb is thrown aside on its way, share of its length), bare (the inner share of a limb without shoots) } Off (LEAF.on, leaf-real.js: the one Before switch): no record is replaced, no line here runs, every tree grows as it did.
import { LEAF } from '../leaf-real.js';

const h01 = (a, b = 0) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const merge = (base, over) => { const out = { ...base }; for (const [k, o] of Object.entries(over)) { const b = base?.[k]; out[k] = b && o && typeof b === 'object' && typeof o === 'object' && !Array.isArray(b) && !Array.isArray(o) ? merge(b, o) : o; } return out; };

/** a crown leaf with its needles cut out, in place of its own when that switch is on (LEAF.needles) */
export const CUT_OF = { sprucetwig: 'sprucecut' };
/** the species' numbers, laid over their second form (what a row does not say stays as it was); rev: part of every bake's key */
/* reach.face: the bark's normals turned to the side their face is on (faceNormals), where a limb leaves its parent */
/* from: the record a new tree starts from, when it has none of its own */
export const HABITS = {
  /* oak-whole-2, -3, -4: a dome a little wider than high from a fifth of the height, filled with small clumps; a short bole that breaks into many crooked limbs, all rising, forking again and again */
  oak2: { rev: 6, crownLeaf: 'oakspray',
    crown: { innerEdge: 0.03, base: 0.17, width: 0.54, peak: 0.42, round: 0.5, irregular: 0.22, billows: null, attractors: 5200, holes: 0.12, holeScale: 0.05, lobeSize: 0.12, clouds: { onBoughs: true, inner: 0.03, size: 0.07, gap: 1.12, flat: 0.78, skin: 0.35, small: 0.15, fill: 1, between: 0.05, masses: { n: 15, r: 0.2, part: 0.022, broken: 0.08 } } },
    trunk: { radius: 0.036, leader: 0.58, lean: 0.045, kink: 0.06, kinkAt: 0.12, limbs: null, roots: 0.5, rootPow: 6.5, rootSoft: 2.4, flareLobes: 5, flare: 0.09, sweep: 0.045, reach: { boughs: { side: 9, at: [0.03, 0.53], girth: [0.4, 0.42], fork: [0.36, 0.74], part: 0.85, orders: 4, bend: 0.85, every: 0.05, wood: { min: 0.016, mid: 0.05, big: 2.5, tol: [3, 4.5, 6], sides: [6, 4, 3, 3, 3], collar: 0.1 }, wander: 0.022, oval: 1.9, sag: 0.3, bare: 0.05, low: 0.02 }, from: 0.15, share: 0.55, turn: 0.8, rise: 0.35, crook: 0.17, bare: 0.3, knots: 0.16 } },
    grow: { gnarl: 0.3, tropism: 0.02, step: 0.02 }, twig: { splits: 2, length: 0.2, angle: 0.7, radius: 0.0042 }, cards: { size: 0.56, perTwig: 4, up: 0.4, droop: 0.12 }, snags: { antlers: 3, n: 0, from: 0.12, len: 0.04 } },
  /* scots-whole-6, -3, -5: a bare orange bole to more than half the height, a crown wider than deep of flat clouds with sky between them, on bare twisting limbs that turn up at their ends; needles only at the twig ends */
  pine2: { rev: 5, crownLeaf: 'scotstwig',
    crown: { base: 0.4, width: 0.38, peak: 0.36, round: 0.5, irregular: 0.5, plates: null, attractors: 4200, holes: 0.1, holeScale: 0.05, clouds: { size: 0.062, gap: 1.12, flat: 0.5, skin: 0.35, small: 0.15, fill: 1, between: 0, masses: { n: 17, r: 0.13, flat: 2.9, out: 0.16, part: 0.034, broken: 0.2 } } },
    trunk: { radius: 0.0195, leader: 0.6, taper: 0.7, lean: 0.02, kink: 0.05, kinkAt: 0.3, roots: 0.8, rootPow: 9, flareLobes: 6, reach: { face: 1, from: 0.36, share: 0.35, turn: 1.1, rise: 0.7, crook: 0.16, bare: 0.62 } },
    grow: { gnarl: 0.35, tropism: 0.06, step: 0.02 }, twig: { splits: 2, length: 0.17, angle: 0.75, radius: 0.0055 }, cards: { size: 0.42, perTwig: 11, up: 0.9, droop: 0, cross: false }, snags: { n: 9, from: 0.25, len: 0.045 } },
  /*
 * yoshino-whole-6, -whole-3, -near-3: a short dark bole that divides low into five or six great limbs, rising and then spreading level, wider than high;
 * flowers in clusters all along them, before any leaf
 */
  yoshino: { from: 'oak2', rev: 3, label: 'Yoshino cherry', height: 10, crownLeaf: 'cherrytwig', bloom: { share: 1, colour: '#fbf1f3' },
    crown: { bounce: 0.6, innerEdge: 0.02, base: 0.2, width: 0.64, peak: 0.5, round: 0.45, irregular: 0.26, billows: null, attractors: 5200, holes: 0.12, holeScale: 0.05, lobeSize: 0.12, clouds: { size: 0.08, gap: 1.15, flat: 0.55, skin: 0.25, small: 0.15, fill: 1, between: 0.1, masses: { n: 15, r: 0.18, part: 0.055, broken: 0.25 } } },
    trunk: { radius: 0.03, leader: -0.08, limbs: null, roots: 0.6, rootPow: 5, flareLobes: 5, flare: 0.12, sweep: 0.03, reach: { boughs: null, face: 1, limbs: { n: 4, vary: 2, out: 0.58, apart: 0.3, off: 0, lead: 0, open: 0.8, at: [0.15, 0.42] }, from: 0.12, share: 0.6, turn: 0.75, rise: 0.1, crook: 0.26, bare: 0.12, knots: 0.16, steep: 1 } },
    grow: { gnarl: 0.3, tropism: 0, step: 0.02 }, twig: { splits: 2, length: 0.2, angle: 0.65, radius: 0.0042 }, cards: { size: 0.58, perTwig: 6, up: 0.55, droop: 0, cross: false }, snags: { n: 0, antlers: 0, from: 0.2, len: 0.03 }, barkColour: '#6b5b52' },
  /* shidare-whole-3, -1, -2 (the weeping cherries of Gion and Miharu): a stout old bole to a third of the height, crooked level limbs in a wide flat head, and from all of it long thin twigs hanging nearly to the ground, in flower to their ends */
  shidare: { from: 'oak2', rev: 3, label: 'Weeping cherry', height: 11, crownLeaf: 'shidaretwig', bloom: { share: 1, colour: '#f3a9c2' },
    crown: { bounce: 0.6, innerEdge: 0.02, base: 0.3, width: 0.54, peak: 0.42, round: 0.95, irregular: 0.5, billows: null, attractors: 3400, holes: 0.12, holeScale: 0.05, lobeSize: 0.12, strands: { n: 280, short: { n: 520, len: 0.07, low: 0.25 }, vary: 0.42, skew: 1.1, groups: 17, len: 0.74, to: 0.07, kick: 0.5, sway: 0.1, full: 3.4, size: 0.72, outer: 0.18 }, clouds: { size: 0.085, gap: 1.2, flat: 0.5, skin: 0.25, small: 0.15, fill: 1, between: 0.08, masses: { n: 13, r: 0.22, part: 0.05, broken: 0.08 } } },
    trunk: { radius: 0.055, leader: 0.3, lean: 0.07, kink: 0.1, kinkAt: 0.4, limbs: null, roots: 0.8, rootPow: 5, flareLobes: 6, flare: 0.16, sweep: 0.05, reach: { boughs: null, face: 1, limbs: { n: 6, vary: 1, out: 0.72, apart: 0.95, off: 0.05, open: 0.75, at: [0.05, 0.75] }, from: 0.2, share: 0.55, turn: 0.9, rise: -0.05, crook: 0.24, bare: 0.2, knots: 0.2 } },
    grow: { gnarl: 0.45, tropism: 0, step: 0.02 }, twig: { splits: 1, length: 0.22, angle: 0.65, radius: 0.0042 }, cards: { size: 0.5, perTwig: 5, up: 0.3, droop: 0, cross: false }, snags: { n: 0, antlers: 0, from: 0.2, len: 0.03 }, barkColour: '#64544a' },
  /* spruce-whole-3 (18 % sky, three quarters as wide as its crown is deep): its tiers were read off photos before this file; only its bough end is new here */
  spruce2: { rev: 5, crownLeaf: 'spruceboughs', crown: { width: 0.32, tiers: { cone: 0.92, one: 0.45, sprays: 5200, n: 24, even: 0.85, sag: 0.95, lift: 0.45 } } },
  /* aleppo-whole-6, -1, -4: a leaning grey bole that opens low into a fan of thin rising limbs, all of them seen through a light, uneven dome of small loose tufts */
  aleppo: { rev: 5, crownLeaf: 'aleppospray',
    crown: { base: 0.17, width: 0.45, peak: 0.42, round: 0.6, irregular: 0.3, plates: null, attractors: 3600, holes: 0.1, holeScale: 0.05, clouds: { size: 0.066, gap: 1.12, flat: 0.7, skin: 0.4, small: 0.15, fill: 1, between: 0.02, masses: { n: 19, r: 0.18, part: 0.03, broken: 0.14 } } },
    trunk: { radius: 0.027, leader: 0.45, leaders: 1, taper: 0.8, lean: 0.06, sweep: 0.08, roots: 0.8, rootPow: 9, reach: { face: 1, from: 0.2, share: 0.55, turn: 0.75, rise: 0.75, crook: 0.12, bare: 0.55 } },
    grow: { gnarl: 0.3, tropism: 0.08, step: 0.02 }, twig: { splits: 2, length: 0.18, angle: 0.6, radius: 0.0055 }, cards: { size: 0.5, perTwig: 10, up: 1.5, droop: 0.05, cross: false }, snags: { n: 6, from: 0.15, len: 0.05 } },
};
/** a better foot alone, for a tree whose whole new form is still to come: values on the shape it has (its height, crown and place stay; a girth knob still counts on top). Greek fir: abies cephalonica at 24 m has a bole of some 80 cm that thins
 *  evenly to the tip; it lost its girth in one step where the crown began and stood on a six-sided cone */
export const FEET = { 'greek-fir': { rev: 1, trunk: { radius: 0.0165, taper: 0.85, flare: 0.22, lumps: 0.03, roots: 0.6 } } };
export function addHabits(SPECIES) { for (const [k, h] of Object.entries(FEET)) if (SPECIES[k] && LEAF.has(k)) SPECIES[k] = merge(SPECIES[k], h); for (const [k, h] of Object.entries(HABITS)) if (LEAF.has(k)) { SPECIES[k] = merge(SPECIES[h.from ?? k], h); const c = LEAF.needles ? CUT_OF[h.crownLeaf] : null; if (c) SPECIES[k].crownLeaf = c; } }

/** the big heads of a crown: a few middles set apart round it, each its own size and its own reach (one side of a tree always got more light). A point belongs to its nearest; between two there is sky */
function massesOf(R, env) {
  const M = R.sp.crown.clouds.masses, H = R.H, s = R.seed * 91 + 7, dy = env.y1 - env.y0, out = [], n = Math.round(M.n * Math.pow(1 / Math.max(0.4, R.K.clumping), 0.6));
  /* round the crown by the golden angle and up it by turns, so no side is left empty; each a little off its place */
  for (let i = 0; i < n; i++) { const t = 0.2 + 0.62 * ((i * 0.618034 + h01(s, 1)) % 1) + 0.1 * (h01(s, i + 100) - 0.5), y = env.y0 + dy * t, a = i * 2.39996 + 6.283 * h01(s, 2) + 0.5 * (h01(s, i + 200) - 0.5), [ax, az] = env.axis(y), q = (0.5 + 0.28 * h01(s, i + 300)) * (t > 0.7 ? 0.7 : 1); let d = 0; while (d < H && env.s(ax + Math.cos(a) * d, y, az + Math.sin(a) * d) < q) d += 0.01 * H;
    out.push({ p: [ax + Math.cos(a) * d, y, az + Math.sin(a) * d], r: M.r * H * (0.8 + 0.45 * h01(s, i + 30000)), lim: 1.04 - M.broken * h01(s, i + 40000) }); }
  const part = M.part * H * Math.pow(Math.max(0.3, R.K.gaps), 0.5); return (p, q) => { let a = 1e9, b = 1e9, m = null; for (const o of out) { const d = Math.hypot(o.p[0] - p[0], (o.p[1] - p[1]) * (M.flat ?? 1.25), o.p[2] - p[2]) - o.r; if (d < a) { b = a; a = d; m = o; } else if (d < b) b = d; } return !m || (a < (M.out ?? 0.4) * m.r && b - a > part && q < m.lim); };
}
/* how hard an axis turns at k against its own girth: over 1 the rings of two steps cross on the inside of the bend */
export function pinchAt(P, rad, k) { const a = P[k - 1], b = P[k], c = P[k + 1], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - b[0], c[1] - b[1], c[2] - b[2]], lu = Math.hypot(...u) || 1e-6, lv = Math.hypot(...v) || 1e-6; return Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (lu * lv)))) * rad[k] / ((lu + lv) / 2); }
/** thick wood never turns in one ring: where it would, the turn is spread along the axis (the ends stay), or one side of the bole pinches and the other stands out as a ledge */
export function easeAxis(P, rad, max = 0.6) {
  const n = P.length; for (let pass = 0; pass < 60; pass++) { const w = new Uint8Array(n); let any = false; for (let k = 1; k < n - 1; k++) if (rad[k] > 0.03 && pinchAt(P, rad, k) > max) { any = true; for (let j = Math.max(1, k - 3); j <= Math.min(n - 2, k + 3); j++) w[j] = 1; } if (!any) break;
    const Q = P.map((p) => p); for (let k = 1; k < n - 1; k++) if (w[k]) Q[k] = [0, 1, 2].map((c) => P[k][c] * 0.5 + (P[k - 1][c] + P[k + 1][c]) * 0.25); for (let k = 1; k < n - 1; k++) P[k] = Q[k]; }
}
/*
 * a weeping tree's hanging twigs (crown.strands { n, len (the longest, share of the height), to (how near the ground the lowest may end, share of the height), kick (how far each leaves along its branch before it falls), sway,
 * size (their clusters', against the crown's own), outer (only from this far out in the crown, 0 the axis), full (how thickly they are clothed) }): one long thread of nodes each, from points spread evenly over the crown's wood. Its own numbers: no draw of the tree's
 */
export function hangStrands(G, desc, F) {
  desc.roots.forEach((R, ri) => {
    const S = R.sp.crown.strands; if (!S) return; const H = R.H, s = R.seed * 83 + 19, step = 0.04 * H, N0 = G.n, pick = [], from = [], n = Math.round(S.n * (0.6 + 0.4 * R.K.branchDensity)), GN = S.groups ?? 0, g0 = 6.283 * h01(s, 77), GR = Array.from({ length: GN }, (_, g) => ({ a: g0 + g * 2.39996, y: h01(s, g + 700), l: 0.3 + 0.8 * h01(s, g + 720), d: 0.12 + 0.88 * h01(s, g + 740) })), grp = (i) => { const [ax, az] = R.env.axis(G.y[i]), a = Math.atan2(G.z[i] - az, G.x[i] - ax), t = (G.y[i] - R.env.y0) / (R.env.y1 - R.env.y0); let b = null, bd = 1e9; for (const g of GR) { const w = Math.abs(Math.atan2(Math.sin(a - g.a), Math.cos(a - g.a))) + 1.6 * Math.abs(t - g.y); if (w < bd) { bd = w; b = g; } } return b; };   /* the curtains hang in groups, each its own length and how full it is, with gaps between */ G.hang ??= new Set(); G.fixR ??= [];
    for (let i = 0; i < N0; i++) if (G.root[i] === ri && !(G.flag[i] & (F.F_TRUNK | F.F_DEAD | F.F_STUB | F.F_GONE)) && G.parent[i] >= 0 && R.env.s(G.x[i], G.y[i], G.z[i]) > S.outer && (!GN || h01(s, i + 40000) < grp(i).d)) from.push(i);
    if (!from.length) return; from.sort((a, b) => h01(s, a) - h01(s, b)); let gap = 0.05 * H;
    for (let round = 0; round < 5 && pick.length < n; round++, gap *= 0.72) for (const i of from) { if (pick.length >= n) break; if (pick.every((j) => (G.x[i] - G.x[j]) ** 2 + (G.y[i] - G.y[j]) ** 2 * 0.3 + (G.z[i] - G.z[j]) ** 2 > gap * gap)) pick.push(i); }
    for (const [k, i] of pick.entries()) {
      const p = G.parent[i], [ax, az] = R.env.axis(G.y[i]), o = unit([G.x[i] - ax, 0, G.z[i] - az]), b = unit([G.x[i] - G.x[p], G.y[i] - G.y[p], G.z[i] - G.z[p]]), end = H * (S.to + (S.vary ?? 0.3) * h01(s, k + 9000) ** (S.skew ?? 2.2)), L = Math.min(G.y[i] - end, S.len * H * (0.45 + 0.55 * h01(s, k + 9100))) * (GN ? grp(i).l : 1); if (L < 2 * step) continue;
      let d = unit([b[0] * 0.5 + o[0] * S.kick, Math.max(0.05, b[1] * 0.2), b[2] * 0.5 + o[2] * S.kick]), at = i, x = G.x[i], y = G.y[i], z = G.z[i]; const m = Math.ceil(L / step);
      for (let j = 0; j < m; j++) { const w = S.sway * (h01(s + k * 7, j) - 0.5), v = S.sway * (h01(s + k * 7, j + 500) - 0.5); d = unit([d[0] * 0.62 + w, d[1] * 0.62 - 0.38, d[2] * 0.62 + v]); x += d[0] * step; y += d[1] * step; z += d[2] * step; if (y < end * 0.8) break; at = G.add(x, y, z, at, F.F_TWIG, ri); G.hang.add(at); G.fixR[at] = 0.0092 - 0.0019 * j / m; /* just over the thinnest wood that is drawn (woodMin) */ }
    }
    /* short flowering twigs all along the arching limbs (short: { n, len (share of the height), low (from where in the crown) }): they give the crown its mass, the long ones only its hem */
    const Q = S.short; if (!Q) return; const y1 = R.env.y0 + (R.env.y1 - R.env.y0) * (Q.low ?? 0), at0 = []; for (let i = 0; i < N0; i++) if (G.root[i] === ri && !(G.flag[i] & (F.F_TRUNK | F.F_DEAD | F.F_STUB | F.F_GONE)) && G.parent[i] >= 0 && G.y[i] > y1) at0.push(i); at0.sort((a, b) => h01(s + 5, a) - h01(s + 5, b));
    for (const [k, i] of at0.slice(0, Q.n).entries()) { const a = 6.283 * h01(s, k + 9400), m = Math.max(2, Math.round(Q.len * H * (0.5 + h01(s, k + 9500)) / (step * 0.6))); let d = unit([Math.cos(a), 0.7 * h01(s, k + 9600), Math.sin(a)]), at = i, x = G.x[i], y = G.y[i], z = G.z[i]; for (let j = 0; j < m; j++) { d = unit([d[0] * 0.85, d[1] * 0.85 - 0.2, d[2] * 0.85]); x += d[0] * step * 0.6; y += d[1] * step * 0.6; z += d[2] * step * 0.6; at = G.add(x, y, z, at, F.F_TWIG, ri); G.hang.add(at); G.fixR[at] = 0.0085 - 0.0012 * j / m; } }
  });
}
/** the clouds of a crown: [{ p, r, f }], spread through the outline (env.s: 0 the axis, 1 the outside) so that no two are nearer than their gap. Clumping makes them fewer and larger, Gaps moves them apart. Its own numbers: no draw of the tree's */
export function cloudsOf(R, env) {
  if (env.clouds) return env.clouds; const C = R.sp.crown.clouds, K = R.K, H = R.H, s = R.seed * 71 + 13, out = [], size = C.size * H * Math.pow(Math.max(0.3, K.clumping), 0.45), gap = C.gap * Math.pow(Math.max(0.3, K.gaps), 0.18), B = env.box, dy = env.y1 - env.y0, inMass = C.masses ? massesOf(R, env) : null;
  for (let i = 0; i < 9000 && out.length < 400; i++) {
    const p = [B[0] + (B[3] - B[0]) * h01(s, i * 4), env.y0 + dy * h01(s, i * 4 + 1), B[2] + (B[5] - B[2]) * h01(s, i * 4 + 2)], q = env.s(...p); if (q > 1 || q < C.skin * h01(s, i * 4 + 3)) continue; if (inMass && !inMass(p, q)) continue;
    const r = size * (0.72 + 0.56 * h01(s, i + 50000)) * (1 - C.small * q); if (out.some((o) => { const e = (o.p[1] - p[1]) / Math.max(0.6, C.flat); return (o.p[0] - p[0]) ** 2 + e * e + (o.p[2] - p[2]) ** 2 < (gap * (o.r + r) / 2) ** 2; })) continue;
    out.push({ p, r, f: C.flat * (0.8 + 0.4 * h01(s, i + 60000)), q });
  }
  return (env.clouds = out);
}
/** a point of a cloud: near its skin, a dome above and flat below */
export function inCloud(q, rnd) { const a = rnd() * 6.2832, u = 2 * rnd() - 1, k = Math.sqrt(1 - u * u), t = 0.35 + 0.65 * Math.cbrt(rnd()), y = u * t * q.f; return [q.p[0] + Math.cos(a) * k * t * q.r, q.p[1] + (y > 0 ? y : y * 0.5) * q.r, q.p[2] + Math.sin(a) * k * t * q.r]; }

/** a limb's foot as wood that swells out of its parent: rings close to the join, half as wide again there and down to the limb's own girth over three of its radii. swell 0..1: less where a limb leaves nearly along its parent (reach.steep), or its collar stands out as a lip round the fork. te: how far from P[0] the parent's surface is, rp the parent's radius -> [P, rad, chain] */
export function collar(P, rad, chain, te, r, rp, swell = 1) {
  const S = [0]; for (let k = 1; k < P.length; k++) S.push(S[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1], P[k][2] - P[k - 1][2])); const end = S[S.length - 1], m = swell * Math.min(1, Math.max(0, 1.35 - r / rp)), rows = [[0, 0.95], [0.3, 0.55], [0.8, 0.26], [1.6, 0.09], [3, 0]].map(([d, w]) => [te * 0.8 + d * r, 1 + w * m]).filter(([d]) => d < end * 0.6); if (rows.length < 3) return null;
  const P2 = [P[0]], r2 = [rad[0]], c2 = [chain[0]]; for (const [d, w] of rows) { let k = 1; while (k < S.length - 1 && S[k] < d) k++; const f = Math.max(0, Math.min(1, (d - S[k - 1]) / Math.max(1e-6, S[k] - S[k - 1]))); P2.push(mix(P[k - 1], P[k], f)); r2.push(Math.min((rad[k - 1] + (rad[k] - rad[k - 1]) * f) * w, rp)); c2.push(chain[k]); }
  const last = rows[rows.length - 1][0]; for (let k = 1; k < P.length; k++) if (S[k] > last + 0.4 * r) { P2.push(P[k]); r2.push(rad[k]); c2.push(chain[k]); } return P2.length > rows.length + 1 ? [P2, r2, c2] : null;
}
/** the grown wood's corners taken off, through its forks too: every node toward the middle of its parent and its heaviest child (the bole stays), so a limb is a curve and not a row of straight pipes */
export function smoothWood(G, F, iters = 5) {
  const n = G.n, w = new Float64Array(n).fill(1), heavy = new Int32Array(n).fill(-1); for (let i = n - 1; i >= 0; i--) { const p = G.parent[i]; if (p >= 0) w[p] += w[i]; } for (let i = 0; i < n; i++) { const p = G.parent[i]; if (p >= 0 && (heavy[p] < 0 || w[i] > w[heavy[p]])) heavy[p] = i; }
  for (let it = 0; it < iters; it++) for (const k of ['x', 'y', 'z']) { const v = G[k], o = v.slice(); for (let i = 0; i < n; i++) { const p = G.parent[i], c = heavy[i]; if (p < 0 || c < 0 || G.flag[i] & F.F_TRUNK) continue; o[i] = 0.5 * v[i] + 0.25 * (v[p] + v[c]); } G[k] = o; }
}
/** the wood's girth by what it carries, areas adding up at every fork (the children's cross-sections make the parent's), from the bole's own girth down; only the last thin wood falls off faster, to the species' twig. share: the part of all the tree's tips it carries */
export const pipeGirth = (share, tips, rb, tw) => { const x0 = 0.004; if (share >= x0) return rb * Math.sqrt(share); const r0 = rb * Math.sqrt(x0), x1 = Math.min(x0 * 0.5, share / Math.max(1, tips)), e = Math.max(0.5, Math.log(r0 / tw) / Math.log(x0 / x1)); return Math.max(tw, r0 * Math.pow(share / x0, e)); };
/** a limb thins all the way, not in steps at its forks: every radius toward its parent's and its own next one's, never under what it carries. has: a root's height from which its bole thins too (0 the root has no habit), so it runs out into its limbs and does not end as a post */
export function taperWood(G, has, F, iters = 14) { const n = G.n, main = new Int32Array(n).fill(-1); for (let i = 0; i < n; i++) { const p = G.parent[i]; if (p >= 0 && (main[p] < 0 || G.r[i] > G.r[main[p]])) main[p] = i; }
  for (let it = 0; it < iters; it++) { const r = G.r, o = r.slice(); for (let i = 0; i < n; i++) { const p = G.parent[i], m = main[i]; if (p < 0 || m < 0 || !has[G.root[i]] || (G.flag[i] & F.F_TRUNK && G.y[i] < has[G.root[i]])) continue; o[i] = Math.max(r[m], main[p] === i ? 0.5 * r[i] + 0.25 * (r[p] + r[m]) : 0.6 * r[i] + 0.4 * r[m]); } G.r = o; } }
/** a limb's own unevenness at a ring: now and then a knob on one side where a branch was lost, a little thicker and thinner between -> what to multiply the radius by */
export const knotAt = (node, seed, th, k) => { const a = h01(seed * 7 + 1, node), b = h01(seed * 7 + 2, node), c = Math.max(0, Math.cos(th - 6.283 * h01(seed * 7 + 3, node))); return 1 + k * (0.7 * (b - 0.5) + (a > 0.72 ? 2.6 * (a - 0.6) * c * c * 1.6 : 0)); };
/* in the crease where two great limbs meet, the parent's normal laid on the limb can point against the face it sits on: that vertex is turned just enough to face its own side (0.4 % of an oak's bark). In place */
export function faceNormals(pos, nor, idx) {
  let turned = 0; for (let pass = 0; pass < 3; pass++) for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z); if (l < 1e-12) continue;
    if (x * (nor[a] + nor[b] + nor[c]) + y * (nor[a + 1] + nor[b + 1] + nor[c + 1]) + z * (nor[a + 2] + nor[b + 2] + nor[c + 2]) >= 0) continue;
    x /= l; y /= l; z /= l; turned++;
    for (const q of [a, b, c]) { const d = nor[q] * x + nor[q + 1] * y + nor[q + 2] * z; if (d >= 0.1) continue; const k = 0.1 - d, X = nor[q] + x * k, Y = nor[q + 1] + y * k, Z = nor[q + 2] + z * k, L = Math.hypot(X, Y, Z) || 1; nor[q] = X / L; nor[q + 1] = Y / L; nor[q + 2] = Z / L; }
  }
  return turned;
}
/** the wood's normal where a limb leaves its parent: the parent's own there, turning into the limb's over a radius and a half, so the two shade as one surface. J: { A a point of the parent's axis, pa its direction, rp, r } */
export function crotchNormal(J, p, n) { const v = [p[0] - J.A[0], p[1] - J.A[1], p[2] - J.A[2]], h = dot(v, J.pa), q = [v[0] - J.pa[0] * h, v[1] - J.pa[1] * h, v[2] - J.pa[2] * h], d = Math.hypot(q[0], q[1], q[2]); if (d < 1e-6) return n; const t = Math.max(0, Math.min(1, 1 - (d - J.rp) / (1.5 * J.r))), w = 0.92 * t * t * (3 - 2 * t); return w <= 0 ? n : unit(mix(n, [q[0] / d, q[1] / d, q[2] / d], w)); }
/** how far a point is from the middle of its nearest cloud, in that cloud's radii */
export function cloudAt(C, x, y, z) { let m = 81; for (const q of C) { const a = x - q.p[0], b = z - q.p[2], e = (y - q.p[1]) / q.f, d = (a * a + b * b + e * e) / (q.r * q.r); if (d < m) m = d; } return Math.sqrt(m); }
/** how leafy the wood at a point is: full in its cloud, nearly bare between two (a limb passing through shade carries few leaves) */
export function cloudShare(R, p) { const m = cloudAt(R.env.clouds, p[0], p[1], p[2]), t = Math.max(0, Math.min(1, (1.7 - m) / 0.7)), g = R.sp.crown.clouds.between ?? 0.08; return g + (1 - g) * t * t * (3 - 2 * t); }

/*
 * THE BOUGHS OF AN OPEN-GROWN OAK: heavy side limbs leave the bole at their own heights, turn by turn round it, the low ones nearly level; the main stem goes on, crooked, into
 * the crown and thins at every limb it gives off. A limb runs in short straight pieces with an elbow between (an oak's shoot stops and a side bud takes over), always outward and to the light; at an elbow's outside it gives off a lesser bough that
 * does the same, order after order, into the emptiest way it finds, until the crown's outline. Every piece knows its girth as a share of the bole's (G.wood: the areas of a fork's two make the one before it), never less than what it carries.
 * b { side, at: [low, high] of the crown, girth: [lowest limb's share of the bole there, highest's], fork: [thinnest, thickest a lesser bough is of its parent], part, orders, bend, every, sag, bare, low }
 */
function growBoughs(G, R, ri, F, N, add) {
  const b = R.sp.trunk.reach.boughs, H = R.H, K = R.K, env = R.env, st = 0.0125 * H, s = R.seed * 61 + 17, cell = 0.05 * H, occ = new Map(), W = (G.wood ??= []), key = (x, y, z) => (Math.round(x / cell) + 500) * 1e6 + (Math.round(y / cell) + 500) * 1e3 + Math.round(z / cell) + 500; let c = 0; const r = () => h01(s, c++), far = (a) => a[0] + (a[1] - a[0]) * r();
  const put = (p) => { const k = key(...p); occ.set(k, (occ.get(k) ?? 0) + 1); }, crowd = (p) => { let m = 0; for (const [a, e, f] of [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) m += occ.get(key(p[0] + a * cell, p[1] + e * cell, p[2] + f * cell)) ?? 0; return m; };
  const y0 = env.y0, dy = env.y1 - y0, Q = [], ends = new Set(), turn = (d, a, t) => { const w1 = unit(Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [-d[2], 0, d[0]]), w2 = [d[1] * w1[2] - d[2] * w1[1], d[2] * w1[0] - d[0] * w1[2], d[0] * w1[1] - d[1] * w1[0]]; return unit([0, 1, 2].map((q) => d[q] * Math.cos(t) + (w1[q] * Math.cos(a) + w2[q] * Math.sin(a)) * Math.sin(t))); };
  const [mx, mz] = env.axis(y0 + 0.15 * dy), mid = [mx, y0 + 0.15 * dy, mz], outward = (v, p, least) => { const o = unit([p[0] - mid[0], (p[1] - mid[1]) * 0.9, p[2] - mid[2]]); for (let k = 0; k < 6 && dot(v, o) < least; k++) v = unit(mix(v, o, 0.3)); return v; };   /* no piece turns back into the crown */
  const bole = N.slice().sort((a, q) => G.y[a.i] - G.y[q.i]), stem = []; for (let i = 0; i < G.n; i++) if (G.root[i] === ri && G.flag[i] & F.F_TRUNK && G.y[i] > 0) stem.push(i);
  for (const i of stem) { const y = G.y[i] / H, k = Math.min(1, y / 0.12), a = (b.wander ?? 0) * H * k * Math.min(1.8, 0.6 + K.gnarl * 0.4), n1 = (f, o) => { const q = y * f + o, m = Math.floor(q), t = q - m, u = t * t * (3 - 2 * t); return (h01(s + o, m) * (1 - u) + h01(s + o, m + 1) * u) * 2 - 1; }; G.x[i] += a * (n1(6.5, 3) + 0.45 * n1(15, 7)); G.z[i] += a * (n1(6.5, 11) + 0.45 * n1(15, 17)); }   /* no bole stands like a pole */
  for (const n of bole) put([G.x[n.i], G.y[n.i], G.z[n.i]]);
  const a0 = 6.283 * r(), nS = Math.max(3, Math.round(b.side * Math.sqrt(K.branchDensity ?? 1))), off = new Map();
  for (let j = 0; j < nS; j++) { const u = (j + 0.25 + 0.5 * r()) / nS, y = y0 + dy * (b.at[0] + (b.at[1] - b.at[0]) * u), n = bole.reduce((a, q) => (Math.abs(G.y[q.i] - y) < Math.abs(G.y[a.i] - y) ? q : a)), az = a0 + j * 2.4 + 0.5 * (r() - 0.5), rise = b.low + (0.9 - b.low) * u ** 1.3 + 0.14 * (r() - 0.5), g = (b.girth[0] + (b.girth[1] - b.girth[0]) * u) * (0.88 + 0.24 * r()) * (h01(s, 7001 + j) > 0.88 ? 1.3 : 1) /* now and then a really heavy one */; off.set(n.i, Math.min(0.7, Math.hypot(off.get(n.i) ?? 0, g))); (G.swell ??= []).push([ri, G.y[n.i], az, g]); Q.push({ i: n.i, d: unit([Math.cos(az), rise + 0.25, Math.sin(az)]), rise, ord: 1, len: 1.5 * H, g }); }
  let w = 1; const at = new Map(), low = stem.filter((i) => G.y[i] < G.y[bole[0].i] - 1e-6).sort((a, q) => G.y[a] - G.y[q]).map((i) => ({ i })), all = [...low, ...bole]; const taper = (y) => 1.1 - 0.17 * Math.min(1, y / y0); for (const n of low) W[n.i] = taper(G.y[n.i]); w = taper(y0); for (const n of bole) { at.set(n.i, w); w *= Math.sqrt(1 - (off.get(n.i) ?? 0) ** 2) * 0.997; W[n.i] = w; }
  for (let it = 0; it < 40; it++) for (let k = 1; k < all.length - 1; k++) W[all[k].i] = 0.5 * W[all[k].i] + 0.25 * (W[all[k - 1].i] + W[all[k + 1].i]); w = W[bole[bole.length - 1].i];   /* it thins over a length, never in a step */
  for (const q of Q) q.w = q.g * at.get(q.i);
  { const n = bole[bole.length - 1], m = bole[Math.max(0, bole.length - 4)], d = unit([G.x[n.i] - G.x[m.i], G.y[n.i] - G.y[m.i], G.z[n.i] - G.z[m.i]]); Q.unshift({ i: n.i, d, rise: 2.2, ord: 1, len: 1.5 * H, w: w * 0.97, stem: true }); }   /* the main stem goes on as a bough of its own */
  for (let h = 0; h < Q.length; h++) {   /* breadth first: the great limbs take their room before the lesser ones look for theirs */
    const q = Q[h]; let d = q.d, prev = q.i, p = [G.x[prev], G.y[prev], G.z[prev]], gone = 0, next = 0, side = r() < 0.5 ? 1 : -1, end = 0, wd = Math.min(q.w, W[q.i] ?? 1); const line = []; const every = b.every * H * (q.stem ? 0.55 : q.ord === 1 ? 1.2 : q.ord === 2 ? 0.9 : 0.75), bare = b.bare * H * (q.stem ? 0.3 : q.ord === 1 ? 1 : 0.35), out0 = unit([q.d[0], 0, q.d[2]]), wig = b.bend * Math.min(1.8, K.gnarl) * (q.stem ? 0.75 : q.ord > 2 ? 0.8 : 1);
    let aim = d; for (let guard = 0; guard < 400 && gone < q.len; guard++) {
      const e = env.s(p[0], p[1], p[2]); if (e > 0.94 && ++end > 1) break;
      const [ax, az] = env.axis(p[1]), rad = [p[0] - ax, 0, p[2] - az], rl = Math.hypot(rad[0], rad[2]), out = rl > 0.03 * H ? unit([out0[0] * 0.55 + rad[0] / rl * 0.45, 0, out0[2] * 0.55 + rad[2] / rl * 0.45]) : out0, t = Math.min(1, e), lift = q.rise - (q.stem ? 0 : b.sag * Math.sin(Math.PI * Math.min(1, t * 1.15))) + 0.35 * Math.max(0, t - 0.7) / 0.3;
      const goal = unit([out[0], lift, out[2]]);
      if (gone >= next) {   /* an elbow: the shoot ends and a side bud goes on, now to one side, now to the other; its outside carries a lesser bough */
        next = gone + every * (0.45 + 1.1 * r()); side = -side; const a = (side > 0 ? 0 : Math.PI) + 1.9 * (r() - 0.5); aim = turn(goal, a, wig * (0.4 + 1.0 * r())); if (gone > 0) aim = outward(aim, p, q.stem ? 0.75 : 0.45);
        if (gone > bare && q.ord < b.orders && e < 0.92) { let best = null, bc = Infinity; for (let k = 0; k < 6; k++) { const v = turn(d, a + Math.PI + 1.9 * (r() - 0.5) * (1 + k * 0.4), b.part * (0.75 + 0.5 * r())), z = outward(unit([v[0], v[1] * 0.8 + 0.1, v[2]]), p, 0.3), near = (m) => crowd([p[0] + z[0] * m * H, p[1] + z[1] * m * H, p[2] + z[2] * m * H]), m = near(0.09) + near(0.05) + (z[1] < -0.35 ? 6 : 0); if (m < bc) { bc = m; best = z; } }
          const f = b.fork[0] + (b.fork[1] - b.fork[0]) * r() ** (q.stem ? 0.8 : 2.2);   /* mostly lesser boughs, now and then a true fork */ if (env.s(...p.map((v, k) => v + best[k] * 0.07 * H)) < 0.96) { Q.push({ i: prev, d: best, rise: best[1] * 0.4 + 0.45 * Math.max(0, Math.min(1, q.rise)) + 0.5 * Math.max(0, (p[1] - y0) / dy) ** 1.5 + 0.05, ord: q.ord + (q.stem ? 0 : 1), len: (q.stem ? 1.5 : q.ord === 1 ? 0.42 : 0.22) * H * (0.5 + 0.9 * r()), w: wd * f }); wd *= Math.sqrt(1 - f * f); } } }
      d = unit(mix(d, aim, 0.72)); aim = unit(mix(aim, goal, 0.03)); p = [p[0] + d[0] * st, Math.max(0.05 * H, p[1] + d[1] * st), p[2] + d[2] * st]; gone += st;
      prev = G.add(p[0], p[1], p[2], prev, gone > bare ? F.F_GROW : 0, ri); W[prev] = wd * (1 - 0.8 * t ** 4); line.push(prev); add(prev, d, gone + (q.ord - 1) * 0.1 * H, 1); put(p);
    }
    for (let k = line.length - 1, m = 0; k >= 0; k--, m += st) W[line[k]] = Math.min(W[line[k]], 0.07 + (m * 0.085) / (R.sp.trunk.radius * H));   /* a bough runs out to a twig however soon it ends, never blunt */
    q.line = line; ends.add(prev); const tip = N[N.length - 1]; if (tip.i === prev) tip.kids = 0;
  }
  /* a great limb makes its first elbow within a bole's width or two: up and to one side, back past its line, and on; what it carries goes with it */
  const mv = new Map(), E = [[0, 0], [0.048, 1], [0.1, -0.7], [0.155, 0]]; for (const [h, q] of Q.entries()) { const b0 = mv.get(q.i) ?? [0, 0, 0], el = q.ord === 1 && !q.stem && q.line.length > 14, z = 6.283 * h01(s, h + 8100), k0 = 0.8 + 0.5 * h01(s, h + 8200), v = turn(q.d, z, 1.57), w = unit([v[0], Math.abs(v[1]) + 0.5, v[2]]), a = 0.026 * H * (0.7 + 0.6 * h01(s, h + 8300)); q.line.forEach((n, k) => { let m = 0; if (el) { const g = ((k + 1) * st) / H / k0; for (let e = 1; e < E.length; e++) if (g <= E[e][0]) { m = a * (E[e - 1][1] + (E[e][1] - E[e - 1][1]) * (g - E[e - 1][0]) / (E[e][0] - E[e - 1][0])); break; } } const o = [b0[0] + w[0] * m, b0[1] + w[1] * m, b0[2] + w[2] * m]; mv.set(n, o); G.x[n] += o[0]; G.y[n] += o[1]; G.z[n] += o[2]; }); }
  for (const n of bole) n.kids = 4; for (const i of stem) G.flag[i] &= ~F.F_GROW;   /* no whips straight from the bole to a far cloud: the boughs carry the twigs */
  /* the leaves stand where the boughs end: each cloud on a bough's last shoots, no two nearer than their gap, the outer ones first; what a crown's inside gets is thin (crown.clouds.inner) */
  const C = R.sp.crown.clouds; if (!C.onBoughs) return; const inMass = C.masses ? massesOf(R, env) : null, size = C.size * H * Math.pow(Math.max(0.3, K.clumping), 0.45), gap = C.gap * Math.pow(Math.max(0.3, K.gaps), 0.18), out = [];
  const T0 = N.map((n) => ({ p: [G.x[n.i], G.y[n.i], G.z[n.i]], i: n.i })).filter((n) => !(G.flag[n.i] & F.F_TRUNK)).map((n) => ({ ...n, q: env.s(...n.p), tip: ends.has(n.i) })).filter((n) => n.q > 0.42 && (n.tip || n.q > 0.8 || h01(s, n.i + 900000) < C.inner)).sort((a, q) => (q.tip - a.tip) || h01(s, a.i + 700000) - h01(s, q.i + 700000));
  for (const n of T0) { if (out.length >= 400) break; if (inMass && !inMass(n.p, Math.min(n.q, 0.99)) && !(n.q < 0.5 && !n.tip)) continue; const r = size * (0.7 + 0.65 * h01(s, n.i + 50000)) * (n.q < 0.55 ? 0.7 : 1), p = [n.p[0], n.p[1] + 0.25 * r, n.p[2]]; if (out.some((o) => { const e = (o.p[1] - p[1]) / Math.max(0.6, C.flat); return (o.p[0] - p[0]) ** 2 + e * e + (o.p[2] - p[2]) ** 2 < (gap * (o.r + r) / 2) ** 2; })) continue; out.push({ p, r, f: C.flat * (0.8 + 0.4 * h01(s, n.i + 60000)), q: n.q }); }
  env.clouds = out;
}

/** the join of a limb and its parent: it swells out of the parent on every side, more under it than over it. out: how far past the parent's surface (m), r the limb's radius, down: how much this side faces back down the parent (-1..1) */
export function joinSwell(out, r, down) { const t = Math.max(0, out) / (1.5 * r); return t > 3 ? 1 : 1 + Math.exp(-t * 1.6) * (0.14 + 0.42 * Math.max(0, down) ** 1.3); }

/** how a bole swells towards the limbs it carries, most just under them. L: G.swell rows [root, height, compass angle, girth share], az: the way this point faces */
export function limbSwell(L, ri, y, az, H) { let m = 0; for (const [r, h, a, g] of L) if (r === ri) { const d = (y - h) / H, w = d > 0 ? Math.exp(-((d / 0.04) ** 2)) : Math.exp(-((d / 0.075) ** 2)); if (w > 0.02) m = Math.max(m, 0.3 * g * w * Math.max(0, Math.cos(az - a)) ** 2); } return 1 + m; }

/** the twigs a tube is not spent on, for a tree without its leaves (in leaf the sprays draw their own stems): one long thin triangle a piece, base to tip. thin: the girth under which a branch is drawn this way (m) -> { position, index } */
export function twigSlivers(G, thin = 0.007, skip = 0, shoots = 3) {
  const pos = [], idx = [], one = (a, b, r0, i) => { const d = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), t = 6.283 * h01(71, i), w1 = unit(Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [-d[2], 0, d[0]]), w2 = [d[1] * w1[2] - d[2] * w1[1], d[2] * w1[0] - d[0] * w1[2], d[0] * w1[1] - d[1] * w1[0]], e = Math.max(0.0035, r0), v = [0, 1, 2].map((q) => (w1[q] * Math.cos(t) + w2[q] * Math.sin(t)) * e), n = pos.length / 3;
    pos.push(a[0] - v[0], a[1] - v[1], a[2] - v[2], a[0] + v[0], a[1] + v[1], a[2] + v[2], b[0] + d[0] * 0.04, b[1] + d[1] * 0.04, b[2] + d[2] * 0.04); idx.push(n, n + 1, n + 2); return d; };
  for (let i = 0; i < G.n; i++) { const p = G.parent[i]; if (p < 0 || G.flag[i] & skip || !(G.r[i] < thin)) continue; const a = [G.x[p], G.y[p], G.z[p]], b = [G.x[i], G.y[i], G.z[i]], d = one(a, b, G.r[i], i);
    for (let k = 0; k < shoots; k++) { const h = (j) => h01(i * 13 + k, j) - 0.5, q = unit([d[0] + 1.7 * h(1), d[1] + 1.7 * h(2) + 0.12, d[2] + 1.7 * h(3)]), l = 0.12 + 0.3 * (h(4) + 0.5), t = (k + 0.5) / shoots, o = mix(a, b, t); one(o, [o[0] + q[0] * l, o[1] + q[1] * l, o[2] + q[2] * l], 0.003, i + k * 7919); } }   /* the year's side shoots */
  return { position: new Float32Array(pos), index: new Uint32Array(idx) };
}

/** the limbs: every cloud, from the bole out, is joined to the wood that reaches it best: near, not turning sharply, not already far along a long limb; the branch leaves along its parent's own direction and bends over to its cloud, so a fork is
 *  a smooth crotch and never a pipe stuck in a pipe */
export function growReach(G, desc, F) {
  desc.roots.forEach((R, ri) => {
    const T = R.sp.trunk.reach; if (!T || !R.sp.crown.clouds) return; const H = R.H, K = R.K, s = R.seed * 47 + 5, step = R.sp.grow.step * H, N = [], from = T.from * H * Math.min(1.6, K.crownBase);
    const add = (i, d, len, kids = 0, bole = 0) => N.push({ i, d, len, kids, bole }), at = (i) => [G.x[i], G.y[i], G.z[i]];
    for (let i = 0; i < G.n; i++) if (G.root[i] === ri && G.flag[i] & F.F_TRUNK && G.parent[i] >= 0) { const a = at(G.parent[i]), b = at(i); if (b[1] >= from) add(i, unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), 0, 1, 1); }
    if (!N.length) return; const top = N.reduce((a, b) => (G.y[b.i] > G.y[a.i] ? b : a)), base = at(N[0].i), C = cloudsOf(R, R.env).map((q, k) => ({ q, k, d: Math.hypot(q.p[0] - base[0], (q.p[1] - base[1]) * 0.8, q.p[2] - base[2]) })).sort((a, b) => a.d - b.d); top.kids = 0;
    /* the great limbs: a short bole divides near its top into a few heavy ones that spread round it (one of them climbs), and the clouds hang on those: the bole goes over into them */
    const GL = T.limbs, spots = []; if (GL) { const m = Math.max(3, Math.round(GL.n + 2 * GL.vary * (h01(s, 900) - 0.5))), y0 = R.env.y0, dy = R.env.y1 - y0, lead = GL.lead ?? 1 /* 0: no limb climbs on, the bole ends in its limbs (a vase) */, a0 = 6.283 * h01(s, 901), n0 = N.length; for (const n of N) n.kids = 2; for (let j = 0; j < m; j++) { const up = lead && j === m - 1, az = a0 + (j + 0.55 * (h01(s, 910 + j) - 0.5)) * 6.283 / (m - (lead ? 1 : 0)), hs = GL.at ?? [0.26, 0.6], y = y0 + dy * (up ? 0.62 : hs[0] + (hs[1] - hs[0]) * h01(s, 920 + j)), [ax, ez] = R.env.axis(y), q = up ? 0.12 : GL.out * (0.85 + 0.3 * h01(s, 930 + j)); let d = 0; while (d < H && R.env.s(ax + Math.cos(az) * d, y, ez + Math.sin(az) * d) < q) d += 0.01 * H; spots.push({ k: 5000 + j, E: [ax + Math.cos(az) * d, y, ez + Math.sin(az) * d], from: N[up ? n0 - 1 : Math.max(0, n0 - 1 - Math.floor(h01(s, 940 + j) * n0 * GL.apart))] }); } }
    if (T.boughs) growBoughs(G, R, ri, F, N, add);
    for (const { q, k, E: E0, from: f0 } of [...spots, ...C]) {
      const E = E0 ?? [q.p[0], q.p[1] - q.r * q.f * 0.35, q.p[2]]; let best = f0 ?? null, bc = Infinity;
      if (T.boughs && !f0) { let m = Infinity; for (const n of N) m = Math.min(m, (G.x[n.i] - q.p[0]) ** 2 + ((G.y[n.i] - q.p[1]) / q.f) ** 2 + (G.z[n.i] - q.p[2]) ** 2); if (m < (0.95 * q.r) ** 2) continue; }   /* a bough is already there: the cloud's own twigs start from it */
      if (!f0) for (const n of N) { const P = at(n.i), v = [E[0] - P[0], E[1] - P[1], E[2] - P[2]], D = Math.hypot(...v); if (D < step || (GL && n.bole && h01(s, k * 7 + 5) > GL.off)) continue; const th = Math.acos(Math.max(-1, Math.min(1, dot(v, n.d) / D))) / Math.max(0.2, T.turn), c = D * (1 + 0.55 * th * th) + (1 - T.share) * 0.9 * n.len + n.kids * n.kids * 0.05 * H; if (c < bc) { bc = c; best = n; } }
      if (!best) continue; const A = at(best.i), v = [E[0] - A[0], E[1] - A[1], E[2] - A[2]], D = Math.hypot(...v), to = unit(v), out = unit([v[0], 0, v[2]]), m0 = unit(mix(best.d, to, E0 && GL.open ? GL.open : (T.boughs ? 0.6 : 0.35) + 0.25 * h01(s, k))), e = T.boughs ? unit([to[0], to[1] + 0.2, to[2]]) : unit([out[0] * 0.8 + to[0] * 0.5, T.rise * 1.1 + to[1] * 0.3, out[2] * 0.8 + to[2] * 0.5]), n = Math.max(2, Math.round(D / step));
      const w1 = unit(Math.abs(to[1]) > 0.95 ? [1, 0, 0] : [-to[2], 0, to[0]]), w2 = [to[1] * w1[2] - to[2] * w1[1], to[2] * w1[0] - to[0] * w1[2], to[0] * w1[1] - to[1] * w1[0]], amp = T.crook * D * Math.min(2, K.gnarl) * (0.5 + h01(s, k + 300)), wave = (u, o) => { const x = u * (2.2 + D / (0.12 * H)) + o, i = Math.floor(x), f = x - i, g = f * f * (3 - 2 * f); return (h01(s + k * 13, i) * (1 - g) + h01(s + k * 13, i + 1) * g) * 2 - 1; };
      let prev = best.i, last = A; best.kids++;
      for (let j = 1; j <= n; j++) {
        const u = j / n, u2 = u * u, u3 = u2 * u, a = 2 * u3 - 3 * u2 + 1, b = u3 - 2 * u2 + u, c = -2 * u3 + 3 * u2, d = u3 - u2, bend = Math.sin(Math.PI * u) * amp, x = bend * wave(u, 3), y = bend * 0.6 * wave(u, 91);
        const p = [0, 1, 2].map((q) => A[q] * a + m0[q] * D * 0.95 * b + E[q] * c + e[q] * D * 0.7 * d + w1[q] * x + w2[q] * y); p[1] = Math.max(0.06 * H, p[1]);
        prev = G.add(p[0], p[1], p[2], prev, u > T.bare ? F.F_GROW : 0, ri); add(prev, unit([p[0] - last[0], p[1] - last[1], p[2] - last[2]]), best.len + D * u, j === n ? 0 : 1); last = p;
      }
    }
  });
}
