// hybrid/mesh.js: ONE HYBRID TREE AS ONE MESH. A skeleton from the tree engine (botany/arch.js growSkeleton, the Weber and Penn levels, read only), its limbs swept as tubes, dressed along its finest limbs by a covering and crowned at every tip by a tip member (parts.js), coloured by a palette. Built from the alien sheets' shared blocks (alien-sheets/blocks.js: sweep, slab, beads, finish with measured curvature; read only), so it carries the same attributes and draws with the same one meshlet-safe material. hybridMesh(K, level) -> { pos, nrm, col, uv, curv, occl, along, part, seed, thick, idx, tris, parts, level, size } LEVELS (F1, detail by screen size): the skeleton grows ONCE per knobs; every level draws the same limbs, sites and tips, coarser: full (every site, round tubes), mid (a quarter of the sites, thicker so the cover reads the same, the finest limbs left to their cover), far (a tenth, the main limbs only, the tips as low beads). Same seed, same silhouette. Parts: 0 trunk, 1 limbs, 2 cover, 3 cover tips (the beads that end a tendril), 4 tip members, 5 tip accents (glowing caps, rim beads).
import { lattice } from './reef-lattice.js';
import { scatterBand, laceHosts, vineBase, spreadTips, mantleRoots, floaters } from './reef-growth.js';
import { addCrown, discSkeleton } from './tideglass.js';
import { growSkeleton } from '../botany/arch.js';
import { mesh, sweep, slab, beads, finish, rngOf, hex, mix3, sstep, clamp, lerp, curvShade, catmull, resample, frames, V, TAU } from '../alien-sheets/blocks.js';
import { ALIEN_SPECS } from '../alien-sheets/index.js';
import { SKELETONS, COVERINGS, TIPS } from './parts.js';
import { addFrond } from '../coral-fronds/frond.js';   /* the frond tips and covering */
import { addSecondGrowth, hostOfStems, hullOfPoints, GROWTHS } from './second-growth.js';   /* Second growth, from the first split */
import { bundleMeshes } from '../components/lbundle.js';
import { crownCards, cardStems, netAtlasLines, atlasLines } from '../components/dendrite-cards.js';
import { laceSprigs, laceBuild } from '../components/dendrite-lace.js';
import { faceTol } from '../components/simplify.js';
import { LIBRARY_ELEMENTS } from '../coral/library-elements.js';

export const LEVELS = [{ name: 'full' }, { name: 'mid' }, { name: 'far' }];
/* parts 6 to 8: the second growth's flesh, its veins (a glow mask) and its edges and tips (an edge mask) */
export const PART_NAMES = ['trunk', 'limbs', 'cover', 'cover tips', 'tips', 'tip accents', 'growth', 'growth veins', 'growth edges', 'crown', 'streamers', 'oral disc', 'feeding tentacles'];
/* each level's triangles for the second growth (F1: its share of the tree's budget; the stalks always, the fronds in their seeded order up to it) */
const GROWTH_TRIS = [50000, 9000, 1800];
/** the second-growth knobs of a hybrid tree's knobs (crown-stack.js split mode names) */
export const growthOf = (K) => ({ kind: K.growth, leaders: K.growthLeaders, levels: K.growthLevels, branches: K.growthBranches, reach: K.growthReach, sweep: K.growthSweep, arc: K.growthArc, droop: K.growthDroop,
  curl: K.growthCurl, radiate: K.growthRadiate, ratio: K.growthRatio, width: K.growthWidth, ruffle: K.growthRuffle, bladeTwist: K.growthBladeTwist, turn: K.growthTurn, blend: K.growthBlend, jitter: K.growthJitter, seed: K.growthSeed, fluting: K.frondFluting, tipBlades: K.growthTipBlades, tipBladeSize: K.growthTipBladeSize });
/* per level: limb sides by depth, spine subdivision, share of the sites drawn, tube sides and segments of a strand, bead rings and segments, the deepest limb level drawn (from the end) */
const DETAIL = [
  { sides: [10, 7, 5, 4, 3], sub: 2, share: 1, strand: [4, 7], cil: [3, 3], bead: [3, 6], dropDeep: 0, tipSides: 10, tipSegs: 8, cupM: 16, cupS: 4 },
  { sides: [7, 5, 4, 3, 3], sub: 1, share: 0.25, strand: [3, 4], cil: [3, 2], bead: [2, 4], dropDeep: 1, tipSides: 6, tipSegs: 5, cupM: 9, cupS: 3 },
  { sides: [5, 4, 3, 3, 3], sub: 1, share: 0.09, strand: [3, 2], cil: [3, 1], bead: [2, 3], dropDeep: 2, tipSides: 4, tipSegs: 3, cupM: 6, cupS: 2 },
];
/* each level's triangle budget for what Cover density and Tip count add past 1 (F1: a hero tree close up 100 to 150 k; the mid and far levels stay light, so copies far off cost about what they did).
   Below 1 nothing is capped: every saved tree builds as before. TIP_EST: a tip member's triangles at each level, as a share of its full cost (parts.js TIPS cost) */
const LEVEL_TRIS = [150000, 25000, 5000], TIP_EST = [1.3, 0.45, 0.1];
const UP = [0, 1, 0];
const { add, sub, scl, dot, cross, norm } = V;
/** a direction rotated about an axis by an angle (Rodrigues) */
const perp = (d) => norm(Math.abs(d[1]) > 0.95 ? cross(d, [1, 0, 0]) : cross(d, UP));
const rotA = (v, ax, a) => { const c = Math.cos(a), s = Math.sin(a), k = dot(ax, v); return add(add(scl(v, c), scl(cross(ax, v), s)), scl(ax, k * (1 - c))); };

/** THE SKELETON of a set of knobs (cached: every level and the Remix tiles ask for the same one) */
const SKEL = new Map();
/* a bundle host's meshes per lod (the item's own knobs, built once; 1 s at lod 0) */
const BUNDLE = new Map();
/* a bundle host built as the coral world builds its Library item (coral/bundle-worker.js, the card crown): the limbs eased into the cards' stems, and the crown's own cards. Near: the cards as their
   opaque lace twin (crownMode geometry, dendrite-lace.js, the meshlet route's own form of the same cards) to a triangle budget; mid and far: the same cards as opaque plates, a seeded share of them
   (each card's own hash, never by index), so the crown reads as the violet mass it is from afar (the lace's laceSheet idea at a fraction of its cost) */
const LACE = { 0: { tris: 95000, tube: 4 }, 2: { tris: 11000, tube: 3 } }, PLATE_SHARE = { 3: 0.008 };   /* near and mid the cards' strands as low-res tubes (dendrite-lace.js laceTube), far a few plates */
const hashOf = (i) => { let h = Math.imul(i + 1, 2654435761) >>> 0; h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
function platesOf(c, share) {
  const per = c.cards > 0 ? Math.round(c.idx.length / c.cards) : 0, perV = c.cards > 0 ? Math.round(c.pos.length / 3 / c.cards) : 0; if (!per || !perV) return c;
  const idx = [], pos = [], nrm = [], U = [], V = []; let nv = 0;
  for (let k = 0; k < c.cards; k++) { if (hashOf(k) >= share) continue; const v0 = k * perV;
    for (let v = 0; v < perV; v++) { for (let a = 0; a < 3; a++) { pos.push(c.pos[(v0 + v) * 3 + a]); nrm.push(c.nrm[(v0 + v) * 3 + a]); } U.push(c.u[v0 + v]); V.push(c.v[v0 + v]); }
    for (let t = 0; t < per; t++) idx.push(c.idx[k * per + t] - v0 + nv); nv += perV; }
  /* a card is a thin sheet drawn from both sides; the still material draws front faces only (meshlets), so each plate gets its back: the same points, the normal turned, the winding reversed,
     each face wound to its own normal */
  const nf = nv, ni = idx.length;
  for (let v = 0; v < nf; v++) { for (let a = 0; a < 3; a++) { pos.push(pos[v * 3 + a]); nrm.push(-nrm[v * 3 + a]); } U.push(U[v]); V.push(V[v]); }
  for (let t = 0; t < ni; t += 3) idx.push(idx[t] + nf, idx[t + 2] + nf, idx[t + 1] + nf);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2], e1 = [0, 1, 2].map((q) => pos[b * 3 + q] - pos[a * 3 + q]), e2 = [0, 1, 2].map((q) => pos[c * 3 + q] - pos[a * 3 + q]);
    const g = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], n = [0, 1, 2].map((q) => nrm[a * 3 + q] + nrm[b * 3 + q] + nrm[c * 3 + q]);
    if (g[0] * n[0] + g[1] * n[1] + g[2] * n[2] < 0) { idx[t + 1] = c; idx[t + 2] = b; }
  }
  return { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), u: Float32Array.from(U), v: Float32Array.from(V), idx: Uint32Array.from(idx), tris: idx.length / 3 };
}
function bundleBuild(item, lod, share = 1) {
  const K = { ...(LIBRARY_ELEMENTS[item]?.knobs ?? {}), lod }, cards = K.canopy === 'cards', M = bundleMeshes(cards ? { ...K, tubeEnds: (Bd) => cardStems(Bd, K) } : K);
  if (cards) {
    const n = Math.max(1, Math.round(K.cardVariants ?? 8)), cols = Math.ceil(Math.sqrt(n * 2)), rows = Math.ceil(n / cols);
    if (LACE[lod]) {
      const LK = { ...K, laceTris: Math.round(LACE[lod].tris * share), laceTube: LACE[lod].tube, laceTubeWidth: 7, laceSheet: 0 }, list = (M.members ?? [M.bundle]).map((Bd) => crownCards(Bd, LK, { cols, rows, variants: n, lace: true })), A = LK.cardNet === 'net' ? netAtlasLines(LK, { variants: n }) : atlasLines(LK, { variants: n });
      M.lace = laceBuild(list.flatMap((c) => c.frames), laceSprigs(A, { widen: LK.laceWiden, kmin: LK.laceKmin, kmax: LK.laceKmax, taper: LK.laceTaper, tip: LK.laceTip }), LK);
    } else M.lace = platesOf(crownCards(M.bundle, K, { cols, rows, variants: n, tol: faceTol(lod) }), PLATE_SHARE[lod] ?? 0.05);
  }
  return M;
}
const bundleOf = (item, lod, share = 1) => { const k = item + '|' + lod + '|' + share; if (!BUNDLE.has(k)) { if (BUNDLE.size > 8) BUNDLE.delete(BUNDLE.keys().next().value); BUNDLE.set(k, bundleBuild(item, lod, share)); } return BUNDLE.get(k); };
/* trunk), its crown hull; scaled uniformly so its top meets Height */
function bundleSkeleton(K, S) {
  const M = bundleOf(S.bundle, 0), Bd = M.bundle, net = Bd.net, P = net.pts, par = net.parent, n = P.length, f = K.height / Math.max(0.1, Bd.crownTop);
  const kids = new Int32Array(n), first = new Int32Array(n).fill(-1); for (let i = 0; i < n; i++) if (par[i] >= 0) { kids[par[i]]++; if (first[par[i]] < 0) first[par[i]] = i; }
  const child = new Map(); for (let i = 0; i < n; i++) if (par[i] >= 0 && kids[par[i]] === 1) child.set(par[i], i);
  const at = (i) => [P[i][0] * f, P[i][1] * f, P[i][2] * f, Math.max(1e-3, Bd.rad[i] * f)], stems = [], stemOf = new Map();
  for (let i = 0; i < n; i++) {
    if (par[i] >= 0 && kids[par[i]] === 1) continue;
    const pts = par[i] >= 0 ? [at(par[i])] : [], ids = []; let j = i, guard = 0; while (j != null && guard++ < 100000) { pts.push(at(j)); ids.push(j); j = kids[j] === 1 ? child.get(j) : null; }
    if (pts.length < 2) continue;
    const dirs = pts.map((q, k) => { const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)]; return norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]].map((x) => x + 1e-9)); });
    const st = { id: stems.length, level: Bd.trunkOf[i] ? 0 : Math.max(1, Bd.level[i]), pts, dirs, parent: par[i] >= 0 ? { id: null, node: par[i] } : null, last: ids[ids.length - 1] };
    stems.push(st); stemOf.set(st.last, st);
  }
  for (const st of stems) if (st.parent) { const p = stemOf.get(st.parent.node) ?? null; st.parent = p ? { id: p.id } : null; }
  const split = Bd.split.map((x) => x * f), crown = []; for (let i = 0; i < n; i += 7) if (P[i][1] * f > split[1]) crown.push([P[i][0] * f, P[i][1] * f, P[i][2] * f]);
  const deepest = Math.max(...stems.map((s) => s.level)), b0 = [Infinity, 0, Infinity], b1 = [-Infinity, 0, -Infinity];
  for (const s of stems) for (const q of s.pts) for (const a of [0, 2]) { b0[a] = Math.min(b0[a], q[a]); b1[a] = Math.max(b1[a], q[a]); }
  b1[1] = K.height;
  return { bundle: S.bundle, f, stems, height: K.height, levels: deepest + 1, deepest, bounds: { min: b0, max: b1 }, split, hull: hullOfPoints(crown) };
}
export function skeletonOf(K) {
  if (SKELETONS[K.skeleton]?.bundle) { const key = 'B' + K.skeleton + '|' + K.height, had = SKEL.get(key); if (had) return had; const sk = bundleSkeleton(K, SKELETONS[K.skeleton]); if (SKEL.size > 24) SKEL.delete(SKEL.keys().next().value); SKEL.set(key, sk); return sk; }
  const key =JSON.stringify([K.skeleton, K.levels, K.height, K.spread, K.branching, K.droop, K.twist, K.girth, K.lean, K.seed, K.clearTrunk]), had = SKEL.get(key); if (had) return had;
  const S = SKELETONS[K.skeleton] ?? SKELETONS.weeping, levels = clamp(K.levels | 0, 1, 5);
  const L = S.L.map((l, i) => {
    const o = { ...l };
    if (i === 1) { o.len *= K.spread; o.n = l.n * K.branching; }
    if (i === 2) { o.len *= lerp(1, K.spread, 0.5); o.n = l.n * Math.sqrt(K.branching); }
    if (i >= 1) { o.curve = (l.curve ?? 0) - K.droop * 55 * (i === 1 ? 0.6 : 1); o.down = clamp((l.down ?? 45) + K.droop * 18, 5, 170); o.curveV = (l.curveV ?? 0) + K.twist * 45; o.twist = (l.twist ?? 0) + K.twist * 30; }
    if (i >= 2 && K.droop > 0) o.up = (l.up ?? 0) - K.droop * 1.6;
    return o;
  });
  /* the stem count kept under the cap by thinning the deepest levels (the recursion is depth first: a cap would cut whole limbs off one side) */
  const CAP = 1100; let est = 1, acc = 1; for (let i = 1; i < Math.min(L.length, levels); i++) { acc *= Math.max(1, L[i].n * 0.8); est += acc; }
  if (est > CAP) { const f = Math.pow(CAP / est, 1 / Math.max(1, levels - 2)); for (let i = 2; i < levels; i++) L[i].n = Math.max(1, L[i].n * f); }
  const P = { height: K.height, heightV: 0, shape: S.shape, baseSize: K.clearTrunk ?? S.baseSize, ratio: S.ratio * K.girth, ratioPower: 1.25, flare: S.flare, levels, lean: K.lean, L };
  const sk = K.skeleton === 'discL' ? discSkeleton(K) : growSkeleton(P, rngOf((K.seed | 0) * 7919 + 13), { maxStems: 1600 });
  /* limbs never thinner than a reading width (abstract trees: the finest limb still carries its cover) */
  /* the Height knob is the real height: the grown skeleton scaled so its highest limb meets it (a candelabra's candles rise past the trunk) */
  const f = K.height / Math.max(0.1, sk.height); for (const s of sk.stems) for (const q of s.pts) { q[0] *= f; q[1] *= f; q[2] *= f; q[3] *= f; }
  for (const b of [sk.bounds.min, sk.bounds.max]) for (let i = 0; i < 3; i++) b[i] *= f; sk.height = K.height;
  const rMin = K.height * 0.0022 * K.girth; for (const s of sk.stems) for (const q of s.pts) q[3] = Math.max(q[3], rMin);
  sk.levels = levels; sk.deepest = Math.max(...sk.stems.map((s) => s.level));
  if (SKEL.size > 24) SKEL.delete(SKEL.keys().next().value); SKEL.set(key, sk); return sk;
}

/** a stem's spine, smoothed (Catmull-Rom through its points) and resampled by length: [{ p, r }] */
function spineOf(st, sub = 1) {
  const n = st.pts.length; if (n < 2) return null; const steps = Math.max(2, (n - 1) * sub), raw = [];
  for (let i = 0; i <= steps * 3; i++) { const t = i / (steps * 3); raw.push([0, 1, 2].map((c) => catmull(st.pts.map((q) => q[c]), t))); }
  const sp = resample(raw, steps), R = st.pts.map((q) => q[3]);
  return { sp, r: (u) => Math.max(1e-4, catmull(R, u)) };
}

/** every covering site and every tip, drawn once per skeleton and knobs with their own seeds, so a level is a subset, never a reshuffle */
function sitesOf(K, sk) {
  const rng = rngOf((K.seed | 0) * 131 + 7), reach = clamp(K.coverReach | 0, 1, 4), cov = COVERINGS[K.covering] ?? COVERINGS.none, from = Math.max(sk.deepest === 0 ? 0 : 1, sk.deepest - reach + 1);
  const stems = sk.stems.filter((s) => s.level >= from && s.pts.length > 1), lenOf = (s) => { let l = 0; for (let i = 1; i < s.pts.length; i++) l += Math.hypot(s.pts[i][0] - s.pts[i - 1][0], s.pts[i][1] - s.pts[i - 1][1], s.pts[i][2] - s.pts[i - 1][2]); return l; };
  /* past Density 1 the sites grow with it; hybridMesh draws them up to the level's budget (LEVEL_TRIS) */
  const dens = Math.max(0, K.coverDensity), want = Math.round(cov.sites * dens);
  const tot = stems.reduce((a, s) => a + lenOf(s), 0) || 1, every = tot / Math.max(1, want), sites = [];
  if (want > 0) for (const s of stems) {
    const sp = spineOf(s, 1); if (!sp) continue; const F = frames(sp.sp), L = lenOf(s), n = Math.max(0, Math.floor(L / every + rng()));
    const t0 = s.level === 0 ? 0.35 : 0.08;
    for (let i = 0; i < n; i++) {
      const u = t0 + (1 - t0) * ((i + rng()) / Math.max(1, n)), x = u * (F.length - 1), k = Math.min(F.length - 2, Math.floor(x)), f = x - k, a = F[k], b = F[k + 1];
      const p = add(a.p, scl(sub(b.p, a.p), f)), T = norm(add(a.T, scl(sub(b.T, a.T), f))), N = norm(add(a.N, scl(sub(b.N, a.N), f))), B = cross(N, T), th = rng() * TAU;
      sites.push({ host:s.id, p, T, out: norm(add(scl(N, Math.cos(th)), scl(B, Math.sin(th)))), r: sp.r(u), u, lvl: s.level, seed: rng(), k: rng(), len: 0.65 + 0.7 * rng() });
    }
  }
  return {sites,tips:tipPlan(K,sk,rng)};
}

// Isolate reef placement from the number of random draws spent on the cover.
export function tipPlan(K,sk,coverRng,all=false) {
  const rng=TIPS[K.tips]?.reef ? rngOf(K.seed*7919+59) : coverRng;
  /* the tips: the end of every deepest stem (and of a stem with no children at a level above), its direction the stem's last */
  const hasChild = new Set(sk.stems.map((s) => s.parent?.id).filter((x) => x != null)), tipRow = TIPS[K.tips] ?? TIPS.none, tips = [];
  for (const s of sk.stems) {
    if (hasChild.has(s.id) && s.level < sk.deepest) continue; if (s.level === 0 && sk.deepest > 0) continue;
    const q = s.pts[s.pts.length - 1], d = s.dirs[s.dirs.length - 1]; tips.push({ p: [q[0], q[1], q[2]], d: norm(d), r: q[3], seed: rng(), k: rng(), lvl: s.level, st: s });
  }
  if(all) return tips;
  /* the share of the tips dressed (Tip count), the most a member allows, chosen by each tip's own number (stable) */
  const tc = Math.max(0, K.tipCount), most = Math.round(tipRow.most * clamp(tc, 0, 1)), keep = tips.length ? Math.min(1, most / tips.length) : 0;
  const dressed = tipRow.reef ? spreadTips(K,tips,most) : tips.filter((t) => t.k < keep).slice(0, Math.max(0, most));
  /*
 * past Tip count 1: first the tips the member's cap left bare, then more members gathering back along each tip's own stem, smaller, turned out;
 * the total under the level's budget (LEVEL_TRIS). Every extra has its own numbers drawn from its tip's, so Tip count 1 and below is exactly as before.
 */
  if (tc > 1 && dressed.length) {
    const want = Math.round(dressed.length * tc);
    const left = tips.filter((t) => !dressed.includes(t)).sort((a, b) => a.k - b.k); while (dressed.length < want && left.length) dressed.push({ ...left.shift(), extra: true });
    const base = dressed.slice(), per = Math.max(0, want - base.length) / base.length;
    for (const t of base) {
      const rt = rngOf(Math.floor(t.seed * 1e6) + 17), n = Math.floor(per + rt()), P = t.st.pts, D = t.st.dirs;
      for (let j = 1; j <= n; j++) {
        const f = Math.max(0.35, 1 - j * 0.16 - rt() * 0.06) * (P.length - 1), i = Math.min(P.length - 2, Math.floor(f)), w = f - i, a = P[i], b = P[i + 1];
        const p = [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w, a[2] + (b[2] - a[2]) * w], d0 = norm(D[Math.min(D.length - 1, i + 1)]), o = rotA(perp(d0), d0, rt() * TAU);
        dressed.push({ p, d: norm(add(scl(d0, 0.6), scl(o, 0.8))), r: a[3] + (b[3] - a[3]) * w, seed: rt(), k: rt(), lvl: t.lvl, small: 0.8 - 0.25 * Math.min(1, j / 4), extra: true });
      }
    }
  }
  return dressed;
}

/** the frond knobs a hybrid tree gives its frond tips and covering (the Frond knobs; length from the tip or cover size) */
const frondOf = (K, member, length) => ({ member, length, width: K.frondWidth ?? 0.18, thickness: Math.max(0.003, length * 0.03), splits: member === 'lobe' ? 1 : K.frondSplits ?? 2, splitAngle: K.frondSplitAngle ?? 30, forks: member === 'fan' ? 4 : member === 'lobe' ? 0 : member === 'antler' ? 2 : 1,
  splitAt: member === 'fan' ? 0.25 : 0.6, fluting: K.frondFluting ?? 3, veins: 0.5, ruffle: K.frondRuffle ?? 0.15, ruffleN: 5, curl: K.frondCurl ?? 25, droop: Math.max(0, K.hang) * 0.15, taper: 0.4, cup: member === 'lobe' ? 0.4 : 0.15, lattice: 0.6, variety: 0.3 + 0.4 * (K.colourVary ?? 0.4) * 0.5 });
/** a strand (tendril, cilium) from p in direction d0: n segments of length len, pulled down by hang, curling by curl; returns the spine points */
function strandSpine(p, d0, len, n, hang, curl, ph) {
  const pts = [p], seg = len / n; let d = norm(d0), q = p; const side = perp(d);
  for (let i = 1; i <= n; i++) {
    const u = i / n; d = norm(add(d, add(scl(UP, -hang * 0.5 / n * (1 + 2 * u)), scl(rotA(side, d, ph + u * 5), curl * 0.9 / n * (0.4 + u)))));
    q = add(q, scl(d, seg)); pts.push(q);
  }
  return pts;
}

/* scaled and turned onto each tip) */
let ALIEN = null;
const alienPiece = () => ALIEN ??= (() => { const sp = ALIEN_SPECS['alien-frilled-column']; if (!sp) return null; const m = sp.meshOf({ ...sp.defaults, fringe: 40 }, 2); return { m, h: Math.max(0.01, m.size[1]) }; })();

export function hybridMesh(K, level = 0) {
  const body=K.skeleton==='discL' && TIPS[K.tips]?.reef ? K.reefBody : 'auto';
  if(body && body!=='auto') {
    K={...K,reefVines:body==='solid'?0:K.reefVines||5,reefWindows:body==='dense'?0:K.reefWindows};
  }
  const D = DETAIL[clamp(level | 0, 0, 2)], sk = skeletonOf(K), H = K.height, B = mesh(), { sites, tips } = sitesOf(K, sk), cov = K.covering, tip = K.tips;
  const reef = TIPS[tip]?.reef;
  const drop = !reef && D.dropDeep && sk.deepest >= 2 ? Math.min(D.dropDeep, sk.deepest - 1) : 0;
  /* 1. the limbs */
  if (sk.bundle) {
    /* the crown takes less of the level's budget when a covering or tip members dress the tree too (F1: the hero tree stays under 160 k) */
    const M = bundleOf(sk.bundle, [0, 2, 3][clamp(level | 0, 0, 2)], cov !== 'none' || tip !== 'none' ? 0.6 : 1), f = sk.f;
    /* below the first split the trunk, above it the limbs; along is the height share (the bundle's own u and v are its texture's, not a length) */
    /* the crown: the item's own lace cards as their opaque lace twin (part 9), the u of each strand carried in seed for the glints */
    for (const m of [M.field, M.tubes, M.canopy, M.lace]) {
      if (!m?.pos || !m.idx) continue; const v0 = B.pos.length / 3, nv = m.pos.length / 3, sy = sk.split[1] * 0.97, crown = m === M.lace;
      for (let i = 0; i < nv; i++) { const y = m.pos[i * 3 + 1] * f; B.pos.push(m.pos[i * 3] * f, y, m.pos[i * 3 + 2] * f); B.nrm.push(m.nrm ? m.nrm[i * 3] : 0, m.nrm ? m.nrm[i * 3 + 1] : 1, m.nrm ? m.nrm[i * 3 + 2] : 0);
        B.uv.push(m.u ? m.u[i] : 0, m.v ? m.v[i] : 0); B.part.push(crown ? 9 : y < sy ? 0 : 1); B.along.push(clamp(y / Math.max(0.1, H), 0, 1)); B.seed.push(crown && m.u ? clamp(m.u[i], 0, 1) : 0); B.thick.push(crown ? 0.35 : 1); B.fs.push((crown ? 0.02 : 0.06) * f); }
      for (let t = 0; t < m.idx.length; t += 3) { B.idx.push(v0 + m.idx[t], v0 + m.idx[t + 1], v0 + m.idx[t + 2]); const p = B.part[v0 + m.idx[t]]; B.partTris[p] = (B.partTris[p] ?? 0) + 1; }
    }
  }
  let forkY=H;
  if (reef && K.reefVines) for (const s of sk.stems) if(s.level===1) forkY=Math.min(forkY,s.pts[0][1]);
  const bridges=[];
  const terminals = new Map();
  if (reef) for (const tip of tips) if (tip.st) terminals.set(tip.st,tip);
  let attachment;
  if (reef && K.reefVines && K.skeleton==='discL' && body!=='twisted') attachment=lattice(B,sk,K,level,terminals,LEVEL_TRIS[clamp(level | 0, 0, 2)]*0.6);
  if (!attachment && !sk.bundle) for (const s of sk.stems) {
    if (s.level > sk.deepest - drop) continue; const sp = spineOf(s, D.sub); if (!sp) continue;
    const M = D.sides[Math.min(4, s.level)], lvlA = s.level / Math.max(1, sk.levels), lvlB = (s.level + 1) / Math.max(1, sk.levels);
    if (reef && s.level === 0 && !vineBase(B,sp,K,level,forkY)) {
      // Buttress roots twist into the trunk. Keep the centre line tied to the actual stem.
      const count = [10, 7, 4][level], steps = [14, 7, 4][level];
      for (let j = 0; j < count; j++) {
        const path = [];
        for (let i = 0; i <= steps; i++) {
          const u = i / steps, q = u * (sp.sp.length - 1) * 0.83;
          const ix = Math.floor(q), p = sp.sp[ix], next = sp.sp[ix+1];
          const a = TAU*j/count + u*2.7 + K.twist*u;
          const r = sp.r(u*0.83)*(0.94-0.42*u) + H*0.058*(1-u)**6;
          path.push(add(add(scl(p,1-q+ix),scl(next,q-ix)),[r*Math.cos(a),0,r*Math.sin(a)]));
        }
        sweep(B,path,u=>sp.r(u*0.83)*(0.47-0.29*u),{sides:[7,4,3][level],part:0,
          along:u=>0.62-0.47*u,thick:()=>0.8,seed:j/count,close:true,start:true});
      }
    }
    const stem = sweep(B, sp.sp, (u) => sp.r(u), { sides: M, part: s.level === 0 ? 0 : 1, along: (u) => lerp(lvlA, lvlB, u), thick: () => clamp(1 - 0.5 * lvlA, 0.35, 1), fs: (u) => sp.r(u) * 2, seed: (s.id * 0.618) % 1, close: K.skeleton === 'discL' || s.level >= sk.deepest - drop, start: s.level === 0 });
    if(reef && K.reefLinks && s.level===1 && bridges.length<32) {
      scatterBand(bridges,s.id,u=>{
        const f=u*(sp.sp.length-1), i=Math.floor(f);
        return add(sp.sp[i],scl(sub(sp.sp[i+1],sp.sp[i]),f-i));
      },2,K.seed*229+s.id*41);
    }
    const terminal = terminals.get(s);
    if (terminal) terminal.socket = { ...stem.frames.at(-1), sides:M, first:stem.v0+(sp.sp.length-1)*(M+1), along:lvlB };
  }
  if(bridges.length) laceHosts(B,bridges,K,level,K.reefLinks,1);
  const coverFrom = B.pos.length / 3;   /* the first vertex of the cover and tips: many separate small pieces, thinned as foliage on meshlets (index.js hybridGeometry userData.foliage) */
  /* 2. the cover along the limbs: a stable subset by share (every site has its own number k), thicker where fewer stand so the cover reads alike */
  /* past Density 1 the mid level draws a share falling with its square root and the far level with it, so a copy far off costs what it did at 1; the full level's strands a little coarser past 1.5 */
  const dens = Math.max(1, K.coverDensity), share = level === 1 ? D.share / Math.sqrt(dens) : level === 2 ? D.share / dens : D.share, fat = 1 / Math.sqrt(Math.max(0.05, share)), cL = K.coverLength * H, cT1 = H * 0.0035, cT = K.coverThick * cT1;
  const coarse = level === 0 && dens > 1.5, strand = coarse ? [3, 6] : D.strand, cil = coarse ? [3, 2] : D.cil;
  /* past 1 the sites go in the order of their own numbers (an even spread over the tree), and stop at the cover budget once density 1's count is drawn (F1: a hero tree close up) */
  const reserved=attachment?.reserve??0;
  const tipEst = tips.filter((t) => !t.extra && !(Math.floor(t.k * 997) % (level === 0 ? 1 : level === 1 ? 2 : 4))).length * (TIPS[tip]?.cost ?? 0) * TIP_EST[clamp(level | 0, 0, 2)], coverRoom = LEVEL_TRIS[clamp(level | 0, 0, 2)] - tipEst - reserved;
  const frondCover = !!COVERINGS[cov]?.frond, order = K.coverDensity > 1 || frondCover ? sites.slice().sort((a, b) => a.k - b.k) : sites, floorN = Math.round((COVERINGS[cov]?.sites ?? 0) * share); let drawn = 0;
  for (const s of order) {
    if (s.k >= share) continue;   /* a site on a limb this level leaves out stays: the cover stands for the limb */
    if (order !== sites && drawn >= floorN && B.idx.length / 3 > coverRoom) break; if (frondCover && B.idx.length / 3 > coverRoom - 2000) break; drawn++;   /* frond cover always within the budget, in its even-spread order */
    const base = attachment ? attachment.anchor(s) : add(s.p, scl(s.out, s.r * 0.75)), ps = { part: 2, seed: s.seed };
    if (cov === 'tendrils') {
      const n = strand[1], len = cL * s.len, pts = strandSpine(base, add(scl(s.out, 0.8), scl(s.T, 0.35)), len, n, K.hang, K.curl, s.seed * TAU), r0 = cT * Math.min(1.8, fat) * (0.7 + 0.6 * s.seed);
      sweep(B, pts, (u) => r0 * (1 - 0.78 * u), { sides: strand[0], part: 2, along: (u) => u, thick: (u) => 0.25 - 0.15 * u, fs: () => r0 * 2, seed: s.seed, close: true, closeOut: r0 * 0.3 });
      /* the end bead: Tip beads alone */
      if (K.tipBead > 0.05 && (level === 0 || s.seed < 0.5)) beads(B, [{ p: pts[pts.length - 1], r: cT1 * Math.min(1.8, fat) * (0.7 + 0.6 * s.seed) * (1.2 + 2.2 * K.tipBead), part: 3, seed: s.seed, along: 1, thick: 0.3 }], { rings: D.bead[0], segs: D.bead[1] });
    } else if (cov === 'cilia') {
      const len = cL * 0.32 * s.len, pts = strandSpine(base, add(s.out, scl(UP, 0.25)), len, cil[1], K.hang * 0.3, K.curl * 0.4, s.seed * TAU), r0 = cT * 0.55 * Math.min(2.2, fat);
      sweep(B, pts, (u) => r0 * (1 - 0.7 * u), { sides: cil[0], part: 2, along: (u) => u, thick: () => 0.15, fs: () => r0 * 2, seed: s.seed, close: true, closeOut: r0 });
    } else if (cov === 'beads') {
      const br = cT * 2.4 * (0.55 + 0.8 * s.seed) * Math.min(1.6, fat), list = [{ p: add(s.p, scl(s.out, s.r + br * 0.55)), r: br, ...ps, along: 0.3, thick: 0.5 }];
      /* the strings hang (Hang above 0) or rise (below 0); the bead that ends each is sized by Tip beads (x1 at its default 0.5) */
      const ah = Math.abs(K.hang), dn = K.hang < 0 ? -1 : 1, endK = 0.4 + 1.2 * K.tipBead;
      if (s.len > 1.18 - 0.5 * ah) { let q = list[0].p, r = br * 0.8; const nb = 2 + Math.floor(s.seed * 4 * (0.5 + ah)); for (let i = 0; i < nb; i++) { const last = i === nb - 1, step = r * 2.1; r *= 0.86; const rr = last && endK !== 1 ? r * endK : r; q = add(q, [0, -dn * (step + (rr - r)), 0]); list.push({ p: q, r: rr, part: last ? 3 : 2, seed: s.seed, along: (i + 1) / nb, thick: 0.45 }); } }
      // Keep neighbouring pearls in contact, with an outward arc instead of
      // suspended vertical stacks. Their centre distance follows both radii.
      if (reef) for (let j=1;j<list.length;j++) {
        const a=list[j-1], b=list[j], bend=0.16+0.48*j/list.length;
        const dir=norm([s.out[0]*bend,-dn,s.out[2]*bend]);
        b.p=add(a.p,scl(dir,0.78*(a.r+b.r)));
      }
      beads(B, list, { rings: D.bead[0], segs: D.bead[1] });
    } else if (COVERINGS[cov]?.frond) {
      /* a small coral frond from the limb, out and a little up, its flesh the cover and its veins and edges the cover tips */
      const len = cL * 0.6 * s.len * Math.min(1.5, Math.sqrt(fat)), T0 = norm(add(scl(s.out, 0.85), scl(UP, 0.35)));
      addFrond(B, frondOf(K, COVERINGS[cov].frond, len), { p: base, T: T0, S: perp(T0), s: 1, parts: { blade: 2, vein: 3, edge: 3 } }, level, Math.floor(s.seed * 1e6));
    } else if (cov === 'frills') {
      const fw = cL * 0.28 * s.len * Math.min(1.4, Math.sqrt(fat)), M = Math.max(6, D.cupM), S2 = Math.max(1, D.cupS - 2), lob = 5 + Math.floor(s.seed * 5), ph = s.seed * TAU, N0 = s.out, B0 = cross(s.T, N0);
      slab(B, S2, M, (k, j) => { const u = k / S2, th = (j / M) * TAU, rr = s.r * 1.05 + fw * u * (1 + 0.12 * Math.cos(th * lob + ph)), w = Math.sin(th * lob + ph) * fw * 0.32 * u * u;
        return { p: add(add(s.p, scl(s.T, w - fw * 0.15 * u)), add(scl(N0, Math.cos(th) * rr), scl(B0, Math.sin(th) * rr))), part: u > 0.99 ? 3 : 2, along: u, thick: 0.2, t: Math.max(0.004, fw * 0.07), seed: s.seed }; }, { wrap: true, edges: ['rows'] });
    }
  }
  /* 3. the tips (at the full level all; at mid every second, at far every fourth as low beads) */
  /* Hang below 0 turns every tip member toward the sky; 0 and above leaves them as they were */
  const tS = K.tipSize * H, tipEvery = level === 0 ? 1 : level === 1 ? 2 : 4, lift = Math.max(0, -K.hang), hangT = K.hang >= 0 ? 0.6 + K.hang * 0.6 : 0.6 + K.hang * 1.6;
  /* frond tips: in the order of their own numbers (an even spread over the crown), stopping at the level's budget, so a heavy frond never bares one side */
  const frondTip = !!TIPS[tip]?.frond;
  const roots = [];
  let crowns = 0;
  for (const t of frondTip ? tips.slice().sort((a, b) => a.k - b.k) : tips) {
    if (!reef && Math.floor(t.k * 997) % tipEvery) continue; if (frondTip && B.idx.length / 3 > LEVEL_TRIS[clamp(level | 0, 0, 2)]) break; if (t.extra && B.idx.length / 3 > LEVEL_TRIS[clamp(level | 0, 0, 2)]) break;   /* the members past Tip count 1 stop at the level's budget */ const grow = tipEvery > 1 ? 1 + 0.25 * (tipEvery - 1) * 0.5 : 1, sz = tS * (0.7 + 0.6 * t.seed) * grow * (t.small ?? 1);
    const td = lift > 0 ? norm(add(scl(t.d, 1 - 0.85 * lift), scl(UP, 0.85 * lift))) : t.d, up = lift > 0 ? norm(add(scl(t.d, 0.55 * (1 - lift)), scl(UP, 0.45 + 0.55 * lift))) : norm(add(scl(t.d, 0.55), scl(UP, 0.45)));
    if (reef) {
      if (crowns >= TIPS[tip].most || (crowns && B.idx.length / 3 + TIPS[tip].cost * [1,0.22,0.02][level] > LEVEL_TRIS[level]-reserved)) break;
      const start=B.part.length;
      addCrown(B, K, t, sz/grow, level, crowns);
      roots.push(mantleRoots(B,start,t,sz/grow,Math.max(18,K.reefCount??18)));
      crowns++;
      continue;
    }
    if ((level === 2 && !frondTip) || tip === 'beads') {
      const n = level === 2 ? 1 : 3 + Math.floor(t.seed * 4), list = [{ p: add(t.p, scl(td, sz * 0.2)), r: sz * 0.22, part: 4, seed: t.seed, along: 0.6, thick: 0.4 }];
      const ax = perp(td); for (let i = 1; i < n; i++) { const a = (i / (n - 1)) * TAU + t.seed * 5, o = rotA(ax, td, a); list.push({ p: add(list[0].p, add(scl(o, sz * 0.3), scl(td, -sz * 0.06 * i))), r: sz * (0.1 + 0.06 * ((i * 0.37 + t.seed) % 1)), part: 5, seed: t.seed, along: 1, thick: 0.3 }); }
      if (tip !== 'none') beads(B, list, { rings: D.bead[0] + (level === 0 ? 1 : 0), segs: D.bead[1] + (level === 0 ? 1 : 0) });
      continue;
    }
    if (tip === 'bulbs') {
      const len = sz * 1.1, p0 = t.p, sp = resample([p0, add(p0, scl(td, len * 0.25)), add(p0, scl(up, len * 0.6)), add(p0, add(scl(up, len), scl(td, len * 0.05)))], D.tipSegs), rn = Math.max(t.r, sz * 0.05), rb = sz * 0.36, ribs = 10 + Math.floor(t.seed * 6);
      sweep(B, sp, (u, th) => (u < 0.5 ? lerp(rn, rb, sstep(0, 0.5, u)) : rb * Math.sqrt(Math.max(0, 1 - Math.pow((u - 0.5) / 0.5, 2)))) * (1 + 0.07 * Math.cos(th * ribs)), { sides: D.tipSides, partAt: (u) => (u > 0.78 ? 5 : 4), along: (u) => u, thick: (u) => 0.55 - 0.3 * u, fs: () => rb * 0.5, seed: t.seed, close: true, closeOut: rb * 0.1 });
    } else if (tip === 'cups') {
      const S = D.cupS, M = D.cupM, cupR = sz * 0.5, Lc = sz * 0.7, sc = 9 + Math.floor(t.seed * 6), N0 = perp(up), B0 = cross(up, N0), rn = Math.max(t.r, sz * 0.04);
      const at = (u, th) => { const rr = (rn + (cupR - rn) * Math.pow(u, 1.7)) * (1 + 0.09 * Math.cos(th * sc) * u), s2 = Lc * u - Lc * 0.18 * sstep(0.82, 1, u) + Math.sin(th * sc) * cupR * 0.16 * u * u * u; return add(add(t.p, scl(up, s2)), add(scl(N0, Math.cos(th) * rr), scl(B0, Math.sin(th) * rr))); };
      slab(B, S, M, (k, j) => { const u = k / S; return { p: at(u, (j / M) * TAU), part: u > 0.85 ? 5 : 4, along: u, thick: 0.25 + 0.3 * (1 - u), t: Math.max(0.004, cupR * 0.06), seed: t.seed }; }, { wrap: true, edges: ['rows'] });
      if (K.tipBead > 0.05 && level === 0) { const list = []; for (let j = 0; j < M * 2; j += 2) { const th = (j / (M * 2)) * TAU; list.push({ p: at(1.02, th), r: cupR * 0.07 * (0.6 + K.tipBead), part: 5, seed: t.seed, along: 1, thick: 0.3 }); } beads(B, list, { rings: 3, segs: 4 }); }
    } else if (tip === 'tufts') {
      const n = level === 0 ? 6 + Math.floor(t.seed * 3) : 4, ax = perp(up);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + t.seed * 3, o = rotA(ax, up, a), dir = norm(add(scl(up, 0.6), scl(o, 0.8))), len = sz * (0.8 + 0.4 * ((i * 0.61 + t.seed) % 1)), r0 = sz * 0.035 * (level === 0 ? 1 : 1.5);
        const pts = strandSpine(t.p, dir, len, Math.max(2, D.strand[1] - 1), hangT, 0.4 + K.curl, a);
        sweep(B, pts, (u) => r0 * (1 - 0.75 * u), { sides: D.strand[0], part: 4, along: (u) => u, thick: () => 0.2, fs: () => r0 * 2, seed: t.seed, close: true, closeOut: r0 * 0.3 });
        if (K.tipBead > 0.05 && level === 0) beads(B, [{ p: pts[pts.length - 1], r: r0 * (1.3 + 2 * K.tipBead), part: 5, seed: t.seed, along: 1, thick: 0.3 }], { rings: 3, segs: 5 });
      }
    } else if (TIPS[tip]?.frond) {
      /* a coral frond on the tip, grown along the branch and turned out and up by the Frond flare (Hang below 0 lifts it as every tip member), its face looking out of the crown */
      const T0 = norm(add(add(scl(td, 1), scl(norm([t.p[0], 0, t.p[2]].map((x) => x + 1e-6)), K.frondFlare ?? 0.4)), scl(UP, 0.25))), Sx = norm(cross(UP, T0).map((x) => x + 1e-7));
      addFrond(B, frondOf(K, TIPS[tip].frond, sz * 1.6), { p: t.p, T: T0, S: Sx, s: 1, parts: { blade: 4, vein: 5, edge: 4 } }, level, Math.floor(t.seed * 1e6));
    } else if (tip === 'alien') {
      const A = alienPiece(); if (!A) continue; const k = sz * 1.3 / A.h, Y = up, X = perp(Y), Z = cross(X, Y), m = A.m, v0 = B.pos.length / 3;
      for (let v = 0; v < m.pos.length / 3; v++) {
        const x = m.pos[v * 3], y = m.pos[v * 3 + 1], z = m.pos[v * 3 + 2], nx = m.nrm[v * 3], ny = m.nrm[v * 3 + 1], nz = m.nrm[v * 3 + 2];
        B.pos.push(t.p[0] + (X[0] * x + Y[0] * y + Z[0] * z) * k, t.p[1] + (X[1] * x + Y[1] * y + Z[1] * z) * k, t.p[2] + (X[2] * x + Y[2] * y + Z[2] * z) * k);
        B.nrm.push(X[0] * nx + Y[0] * ny + Z[0] * nz, X[1] * nx + Y[1] * ny + Z[1] * nz, X[2] * nx + Y[2] * ny + Z[2] * nz);
        const al = clamp(y / A.h, 0, 1); B.uv.push(m.uv[v * 2], m.uv[v * 2 + 1]); B.part.push(al > 0.8 ? 5 : 4); B.along.push(al); B.seed.push(t.seed); B.thick.push(m.thick[v]); B.fs.push(sz * 0.08);
      }
      for (let i = 0; i < m.idx.length; i += 3) { B.idx.push(v0 + m.idx[i], v0 + m.idx[i + 1], v0 + m.idx[i + 2]); const pt = clamp(m.pos[m.idx[i] * 3 + 1] / A.h, 0, 1) > 0.8 ? 5 : 4; B.partTris[pt] = (B.partTris[pt] ?? 0) + 1; }
    }
  }
  /* 3b. SECOND GROWTH: a second L-system from the trunk's first split, its branches swept as fronds (second-growth.js, crown-stack.js split mode); the tree above is untouched */
  let growth = null;
  if (GROWTHS[K.growth] && K.growth !== 'none') {
    const host = sk.bundle ? { split: sk.split, hull: sk.hull } : hostOfStems(sk.stems);
    growth = addSecondGrowth(B, host, growthOf(K), level, { budget: GROWTH_TRIS[clamp(level | 0, 0, 2)] });
  }
  if (reef) floaters(B,roots,K,level,LEVEL_TRIS[clamp(level | 0, 0, 2)]-B.idx.length/3-reserved);
  const GC = { flesh: hex(K.colGrowth ?? '#df5579'), tip: hex(K.colGrowthTip ?? '#f6a0bc'), vein: hex(K.colGrowthVein ?? '#43f0ff') }, veinsIn = !!sk.bundle;
  /* 4. colour: the palette's six roles by part, the limbs graded bark to branch by depth, the cover base to tip, each site a little varied, hollows shaded by the measured curvature */
  const C = Object.fromEntries(['colBark', 'colBranch', 'colCover', 'colCoverTip', 'colTip', 'colGlow'].map((k) => [k, hex(K[k])])), valley = mix3(C.colBark, [0, 0, 0], 0.45), cv = K.colourVary;
  const shadeReef=(rgb,curvature)=>curvShade(rgb,curvature,valley,0.48,0.23).map(x=>clamp(x,0,1));
  const m = finish(B, (v, c) => {
    let col;
    if (reef && !sk.bundle && c.part<=1 && K.reefVines && c.y<forkY+0.19*H) {
      const vein=sstep(0.1,0.8,c.along);
      const shade=mix3(C.colBranch,C.colCover,0.16+0.28*c.seed);
      const meeting=sstep(forkY-0.09*H,forkY+0.03*H,c.y);
      const braid=mix3(mix3(shade,C.colCoverTip,0.16*vein),C.colBranch,meeting);
      const hue=mix3(braid,mix3(C.colBark,C.colBranch,sstep(0.05,0.85,c.along)),
        sstep(forkY+0.03*H,forkY+0.19*H,c.y));
      return {c:curvShade(hue,c.curv,valley,0.46,0.25).map(x=>clamp(x,0,1)),o:0.72+0.2*vein};
    }
    if(c.part===4 && K.tips==='lagoonBell') return {c:shadeReef(mix3(C.colBranch,C.colCover,sstep(0.18,1,c.along)),c.curv),o:0.8+0.2*c.along};
    if(c.part===11) {
      const core=sstep(0.78,0.94,c.along), colony=K.tips==='vesper';
      const tissue=mix3(C.colCover,colony?C.colBark:C.colTip,sstep(0.08,0.72,c.along));
      return {c:shadeReef(mix3(tissue,scl(C.colBark,0.13),core),c.curv),o:1-0.67*core};
    }
    if(c.part===12) {
      const colony=K.tips==='vesper';
      const base=mix3(C.colBranch,C.colCover,c.seed);
      const flesh=K.tips==='aurora'?mix3(C.colTip,C.colCoverTip,sstep(0.19,0.83,c.seed)):C.colCoverTip;
      const body=mix3(base,colony?C.colTip:flesh,sstep(0.04,0.46,c.along));
      return {c:shadeReef(mix3(body,C.colGlow,sstep(colony?0.49:0.72,1,c.along)),c.curv),o:0.46+0.54*c.along};
    }
    if (c.part === 10) {
      const silk=mix3(C.colTip,C.colCoverTip,sstep(0,0.64,c.along));
      return {c:mix3(silk,C.colGlow,sstep(0.69,1,c.along)),o:0.72+0.28*c.along};
    }
    if (c.part >= 6 && c.part <= 8) {
      /* the second growth: its own palette, flesh to tip along it, the veins glowing, the edges paler */
      /* the stalks (inside the crown, up to the last level) deep violet-flesh with the glowing vein down them; the fronds flesh to tip, their midrib only a little toward the vein colour */
      const Lg = Math.max(1, K.growthLevels | 0), fr = sstep((Lg - 1) / Lg - 0.08, (Lg - 1) / Lg + 0.05, c.along), stalk = mix3(mix3(GC.flesh, C.colBark, 0.55), GC.flesh, fr);
      col = c.part === 7 ? mix3(mix3(stalk, GC.tip, c.along * fr), GC.vein, lerp(0.75, 0.2, fr)) : c.part === 8 ? mix3(mix3(stalk, GC.tip, fr), [1, 0.92, 0.95], 0.12 * fr) : mix3(stalk, GC.tip, sstep(0.55, 1.05, c.along) * fr);
      const j = (c.seed - 0.5) * cv; col = col.map((x, i) => clamp(x * (1 + j * (i === 1 ? 0.12 : 0.3)), 0, 1));
      return { c: curvShade(col, c.curv, valley, 0.6, 0.3).map((x) => clamp(x, 0, 1)), o: clamp(0.6 + 0.4 * c.along, 0.4, 1) };
    }
    if (reef && c.part === 4) {
      const heart = mix3(C.colBranch, C.colCover, sstep(0,0.38,c.along));
      const lip = mix3(C.colTip, C.colCoverTip, sstep(0.7,1,c.along));
      const pigment = mix3(heart,lip,sstep(0.32,0.68,c.along));
      return { c: curvShade(pigment,c.curv,valley,0.58,0.26).map(x=>clamp(x,0,1)), o:0.62+0.38*c.along };
    }
    if (c.part === 9) {
      /* deep violet from the limbs, glinting toward the glow colour at the strands' ends */
      col = mix3(mix3(C.colBranch, C.colBark, 0.35), C.colGlow, 0.4 * sstep(0.95, 1, c.seed));
      return { c: curvShade(col, c.curv, valley, 0.5, 0.3).map((x) => clamp(x, 0, 1)), o: clamp(0.55 + 0.45 * c.along, 0.3, 1) };
    }
    if (c.part <= 1 && veinsIn) {
      /* a bundle trunk: bark to limbs, the glow colour running in the grooves between its braided strands (the measured hollows), from the upper trunk into the limbs */
      /* the limbs glow cyan where they leave the trunk and darken to the limb colour up into the crown */
      const sY = sk.split[1] / Math.max(0.1, H);
      if (c.part === 1) col = mix3(mix3(C.colGlow, C.colBranch, 0.35), C.colBranch, sstep(sY + 0.02, sY + 0.3, c.along));
      else col = mix3(C.colBark, mix3(C.colBark, C.colBranch, 0.4), sstep(0.1, sY, c.along));
      col = mix3(col, C.colGlow, 0.8 * sstep(0.2, 0.65, -c.curv) * sstep(sY * 0.45, sY, c.along));
      return { c: col.map((x) => clamp(x, 0, 1)), o: clamp(0.55 + 0.45 * c.along, 0.3, 1) };
    }
    if (c.part <= 1) col = mix3(C.colBark, C.colBranch, sstep(0.05, 0.85, c.along));
    else if (c.part === 2) col = mix3(mix3(C.colBranch, C.colCover, 0.75), C.colCoverTip, Math.pow(c.along, 0.85));
    else if (c.part === 3) col = mix3(C.colCoverTip, C.colGlow, 0.35);
    else if (c.part === 4) col = mix3(mix3(C.colCover, C.colTip, 0.55), C.colTip, sstep(0, 0.6, c.along));
    else col = mix3(C.colTip, C.colGlow, 0.65);
    const j = (c.seed - 0.5) * cv; col = [col[0] * (1 + j * 0.35), col[1] * (1 + j * 0.12), col[2] * (1 - j * 0.3)];
    col = curvShade(col, c.curv, valley, 0.6, 0.3);
    const yN = clamp(c.y / Math.max(0.1, H), 0, 1), o = (0.5 + 0.5 * Math.pow(yN, 0.5)) * (c.part >= 2 ? 0.75 + 0.25 * c.along : 1);
    return { c: col.map((x) => clamp(x, 0, 1)), o };
  }, PART_NAMES);
  m.level = LEVELS[clamp(level | 0, 0, 2)].name; m.coverFrom = coverFrom; m.sites = sites.length; m.tipsCount = tips.length; m.stems = sk.stems.length;
  if (growth) { m.growth = { branches: growth.drawn, fronds: growth.tips, of: growth.of, tris: growth.tris }; m.envelope = growth.envelope; m.tiers = growth.tiers; }
  return m;
}
