// Flowers, pots and climbers. The flowers themselves (22 species, petals for close-ups) are in blooms.js (BLOOMS, buildBloom); FLOWERS and buildFlower here are their names for the older callers.
// Pots (geranium, basil, the orchid) are a lathe pot, soil and a plant; climbers (bougainvillea, vine) follow a wall by space colonization in the wall's plane; the flowering climbers
// (clematis, wisteria, flowering ivy) are blooms.js buildBloomClimber.
import { mulberry, hashSeed, TAU, RAD, clamp, lerp, norm, cross, add, sub, mul, rot, perp, hex, mix3, GOLDEN, smooth } from './math.js';
import { MeshBuilder } from './meshbuild.js';
import { defineShape, shapeId, FAMILY, CAT } from './shapes.js';
import { barkId } from './bark.js';
import { addCard, addGridCard, addTube, cardCode, jitterCol, randUnit, refine } from './build.js';
import { colonize, pipeRadii } from './colonize.js';
import { BLOOMS, BLOOM_ORDER, buildBloom } from './blooms.js';

const UP = [0, 1, 0], srgb = hex;
// ---- shapes of the flowers (rows in the shared table)
defineShape('petal-tulip', { w: 0.98, peak: 0.5, b1: 0.55, b2: 0.8, veinCount: 7, veinStr: 0.07, vein: '#fff0e0', tip: '#ffd37a', tipMix: 0.35, under: '#f3b8a8', underMix: 0.2 });
defineShape('petal-poppy', { w: 1.0, peak: 0.55, b1: 0.45, b2: 0.5, veinCount: 8, veinStr: 0.08, vein: '#ff8a70', tip: '#ff5a3c', tipMix: 0.25, under: '#e8452c', underMix: 0.1 });
defineShape('petal-rose', { w: 1.0, peak: 0.6, b1: 0.5, b2: 0.55, veinCount: 6, veinStr: 0.06, vein: '#ffd0d4', tip: '#ff9aa8', tipMix: 0.3, under: '#d85a6a', underMix: 0.15 });
defineShape('petal-daisy', { w: 0.45, peak: 0.55, b1: 0.8, b2: 0.8, veinCount: 0, veinStr: 0, tip: '#ffffff', tipMix: 0.2 });
defineShape('daisyhead', { family: 6, tip: '#f0b814', tipMix: 0, x1: 28, x2: 5, x3: 0.3 });
defineShape('sunflowerhead', { family: 6, tip: '#8a5220', tipMix: 0, x1: 21, x2: 13, x3: 0.52 });
defineShape('bell', { w: 0.8, peak: 0.7, b1: 0.45, b2: 0.8, veinCount: 5, veinStr: 0.35, vein: '#f3dcf0', tip: '#e0a0d8', tipMix: 0.3, under: '#f0d0ee', underMix: 0.5 });
defineShape('bract', { w: 0.9, peak: 0.5, b1: 0.7, b2: 0.9, veinCount: 9, veinStr: 0.28, vein: '#ffb0d0', tip: '#ff6aa8', tipMix: 0.25, under: '#e04888', underMix: 0.2 });
defineShape('geraniumflower', { family: 4, tip: '#ff6a5a', tipMix: 0.25, x1: 5, x2: 0.35, x3: 0.12, vein: '#a01020', veinStr: 0.4 });
defineShape('umbelflower', { family: 4, tip: '#ffffff', tipMix: 0.2, x1: 5, x2: 0.2, x3: 0.18 });
defineShape('alliumflower', { family: 4, tip: '#f0e4ff', tipMix: 0.3, x1: 6, x2: 0.55, x3: 0.12, vein: '#7a4ac0', veinStr: 0.4 });
defineShape('tulipleaf', { w: 0.5, peak: 0.4, b1: 1.0, b2: 1.5, veinCount: 0, tip: '#7ea872', tipMix: 0.3, under: '#a9c8a0', underMix: 0.4 });
defineShape('lavenderleaf', { w: 0.14, peak: 0.5, b1: 1.2, b2: 1.2, veinCount: 0, tip: '#9aa890', tipMix: 0.4, under: '#c8d0c0', underMix: 0.5 });
defineShape('foxgloveleaf', { w: 0.5, peak: 0.5, b1: 0.9, b2: 1.1, serr: 0.1, veinCount: 12, veinStr: 0.3, vein: '#c8dc98', tip: '#6f9a48', tipMix: 0.2, under: '#aac484', underMix: 0.5 });
defineShape('poppyleaf', { w: 0.45, peak: 0.55, b1: 0.9, b2: 0.9, lobes: 5, lobeDepth: 0.55, veinCount: 6, veinStr: 0.15, vein: '#c0d8a0', tip: '#7d9c5a', tipMix: 0.3, under: '#a0b888', underMix: 0.4 });
defineShape('basil', { w: 0.8, peak: 0.42, b1: 0.7, b2: 1.0, veinCount: 8, veinStr: 0.3, vein: '#a8d878', tip: '#6aaa3a', tipMix: 0.25, under: '#6a9a48', underMix: 0.2 });
defineShape('spoon', { w: 0.5, peak: 0.6, b1: 0.8, b2: 0.8, veinCount: 0, tip: '#78a850', tipMix: 0.3, under: '#98c078', underMix: 0.3 });
defineShape('grassblade', { w: 0.08, peak: 0.3, b1: 1.2, b2: 1.6, veinCount: 0, tip: '#b8c070', tipMix: 0.4 });

export const FLOWERS = BLOOMS;
export const HANGING_ORDER = BLOOM_ORDER.filter((k) => BLOOMS[k].hanging);
export const FLOWER_ORDER = BLOOM_ORDER.filter((k) => !BLOOMS[k].hanging);
export const buildFlower = buildBloom;
import { SHAPES } from './shapes.js';
function require0(id) { return SHAPES[id]?.family ?? 0; }

// ---------------------------------------------------------------------------------------------- pots pots and their soil are hard surfaces: sway 0, so the wind moves only the plant
const lathe = (mb, profile, segs, kind, tint, H) => {
  const base = mb.nv;
  for (let i = 0; i < profile.length; i++) { const [r, y] = profile[i], nxt = profile[Math.min(i + 1, profile.length - 1)], prv = profile[Math.max(i - 1, 0)], dr = nxt[0] - prv[0], dy = nxt[1] - prv[1], ln = Math.hypot(dr, dy) || 1, nr = dy / ln, ny = -dr / ln;
    for (let s = 0; s < segs; s++) { const a = (s / segs) * TAU, c = Math.cos(a), sn = Math.sin(a); mb.v(r * c, y, r * sn, nr * c, ny, nr * sn, 0, 1, 0, kind, 0, 0, 1, 0, 0, 0, 0, 0, tint[0], tint[1], tint[2], 0); } }
  for (let i = 0; i < profile.length - 1; i++) for (let s = 0; s < segs; s++) { const a = base + i * segs + s, b = base + i * segs + (s + 1) % segs, c = a + segs, d = b + segs; mb.tri(a, c, b); mb.tri(b, c, d); }
};
export const POTS = {
  geranium: { label: 'Geranium (pot)', tags: ['geranium', 'pelargonium', 'pot', 'balcony', 'red', 'terrace', 'athens', 'window box', 'potted'], note: 'A terracotta pot of scalloped leaves and umbels of red flowers.', kind: 'geranium', color: '#d4202a', pot: 0.26 },
  'geranium-pink': { label: 'Geranium, pink', tags: ['geranium', 'pelargonium', 'pot', 'balcony', 'pink', 'potted'], note: 'The same in pink.', kind: 'geranium', color: '#e8579a', pot: 0.26 },
  orchid: { label: 'Orchid (pot)', tags: ['orchid', 'phalaenopsis', 'pot', 'indoors', 'windowsill', 'white', 'potted', 'table'], note: 'A moth orchid in a glazed pot of bark.', kind: 'orchid', color: '#fbf4f8', pot: 0.2 },
  basil: { label: 'Basil (pot)', tags: ['basil', 'herb', 'pot', 'balcony', 'kitchen', 'green', 'potted', 'ocimum'], note: 'A pot of opposite glossy leaves.', kind: 'basil', color: '#3f8a2c', pot: 0.22 },
};
export function buildPot(spec, seed, o = {}) {
  if (spec.kind === 'orchid') return buildBloom(BLOOMS.orchid, seed, { ...o, pot: true, color: spec.color });
  const q = o.q ?? 1, cheap = o.lod === 'cheap', rng = mulberry(hashSeed(spec.label, seed)), rl = mulberry(hashSeed('pot', seed)), bark = new MeshBuilder(false), leaf = new MeshBuilder(true), STEM = barkId('stem'), POT = barkId('pot'), DEAD = barkId('dead');
  const ph = spec.pot * 0.55, pr = spec.pot * 0.34, H = ph + (spec.kind === 'basil' ? 0.3 : 0.4), crown = { c: [0, ph + 0.12, 0], rx: 0.2, ry: 0.2, rz: 0.2 };
  lathe(bark, [[pr * 0.62, 0], [pr * 0.66, 0.004], [pr * 0.9, ph * 0.7], [pr, ph * 0.93], [pr * 1.08, ph * 0.97], [pr * 1.08, ph], [pr * 0.98, ph], [pr * 0.9, ph * 0.94]], cheap ? 10 : 20, POT, [1, 1, 1], H);
  lathe(bark, [[pr * 0.9, ph * 0.9], [pr * 0.45, ph * 0.9], [0.0, ph * 0.9]], cheap ? 8 : 14, DEAD, [0.35, 0.28, 0.2], H);
  const lc = { Hmax: Math.max(H, 0.2), cr: crown, aut: -1, amp: 1, noAO: true, y0: ph * 0.9 }, base = [0, ph * 0.9, 0];
  if (spec.kind === 'geranium') {
    const gl = shapeId('geranium'), nL = cheap ? 5 : Math.round(10 * clamp(q, 0.5, 1.2)), lcol = srgb('#3e7a30');
    for (let i = 0; i < nL; i++) { const az = i * GOLDEN, out = [Math.cos(az), 0, Math.sin(az)], len = 0.09 + 0.1 * rl(), sz = 0.09 + 0.05 * rl(), tip = add(add(base, mul(out, len * 0.8)), [0, len * 0.9 + 0.04, 0]);
      addTube(bark, [[base[0], base[1], base[2], 0.0028], [(base[0] + tip[0]) / 2 + out[0] * 0.01, (base[1] + tip[1]) / 2 + 0.02, (base[2] + tip[2]) / 2 + out[2] * 0.01, 0.0022], [tip[0], tip[1], tip[2], 0.0018]], { sides: 3, kind: STEM, tint: [1, 0.85, 0.7], H, crown, noAO: true, cap: true, y0: ph * 0.9 });
      const b = norm(add(mul(out, 0.35), [0, 0.75, 0])), ah = norm(cross(b, UP).map((v) => v + 1e-5)); addCard(leaf, { ...lc, H: tip, a: ah, b: rot(b, ah, 0.5), hw: sz * 0.62, L: sz, n: cross(ah, b), code: cardCode(FAMILY.palmate, CAT.always, gl), col: jitterCol(rl, lcol, mul(lcol, 1.3), rl(), 0.1), phase: rl() * TAU, hk: rl() * 0.999, flutter: 0.006, bend: 0.4, round: 0.1 }); }
    const fl = shapeId('geraniumflower'), c0 = srgb(spec.color), nS = cheap ? 2 : 4;
    for (let s = 0; s < nS; s++) { const az = s * 1.9 + 0.5, out = [Math.cos(az) * 0.05, 0, Math.sin(az) * 0.05], top = add(add(base, out), [0, 0.2 + 0.07 * rl(), 0]);
      addTube(bark, [[base[0], base[1], base[2], 0.0026], [(base[0] + top[0]) / 2, (base[1] + top[1]) / 2, (base[2] + top[2]) / 2, 0.0022], [top[0], top[1], top[2], 0.0018]], { sides: 3, kind: STEM, tint: [1, 0.8, 0.8], H, crown, noAO: true, cap: true, y0: ph * 0.9 });
      const nf = cheap ? 6 : Math.round(15 * clamp(q, 0.5, 1.2)); for (let k = 0; k < nf; k++) { const dd = norm([rl() - 0.5, 0.3 + rl() * 0.7, rl() - 0.5]), p = add(top, mul(dd, 0.045)), ah = norm(cross(dd, UP).map((v) => v + 1e-5)), b = cross(ah, dd);
        addCard(leaf, { ...lc, H: p, a: ah, b, hw: 0.013, L: 0.026, n: dd, code: cardCode(FAMILY.blossom, CAT.always, fl), col: jitterCol(rl, c0, mul(c0, 1.2), rl(), 0.1), phase: rl() * TAU, hk: rl() * 0.999, flutter: 0.002, round: 0, cup: 0, v0: -0.5, v1: 0.5 }); } }
  } else {
    const bl = shapeId('basil'), nS = cheap ? 3 : 6, lcol = srgb(spec.color);
    for (let s = 0; s < nS; s++) { const az = s * GOLDEN, off = [Math.cos(az) * 0.03, 0, Math.sin(az) * 0.03], hh = 0.2 + 0.1 * rl(), lean = [Math.cos(az) * 0.03, 0, Math.sin(az) * 0.03], pts = [0, 0.33, 0.66, 1].map((t) => [base[0] + off[0] + lean[0] * t * t, base[1] + hh * t, base[2] + off[2] + lean[2] * t * t, 0.0028 * (1 - 0.5 * t)]);
      addTube(bark, refine(pts), { sides: 4, kind: STEM, tint: [0.9, 1, 0.8], H, crown, noAO: true, cap: true, y0: ph * 0.9 });
      const pairs = cheap ? 2 : 5; for (let k = 0; k < pairs; k++) { const t = 0.3 + 0.7 * k / pairs, p = [pts[0][0] + (pts[3][0] - pts[0][0]) * t, pts[0][1] + hh * t, pts[0][2] + (pts[3][2] - pts[0][2]) * t], sz = 0.075 * (1 - 0.5 * t), ang = k * 1.571;
        for (const sg of [1, -1]) { const out = [Math.cos(az + ang) * sg, 0, Math.sin(az + ang) * sg], b = norm(add(mul(out, 0.8), [0, 0.45, 0])), ah = norm(cross(b, UP).map((v) => v + 1e-5)); addCard(leaf, { ...lc, H: p, a: ah, b, hw: sz * 0.42, L: sz, n: cross(ah, b), code: cardCode(FAMILY.simple, CAT.always, bl), col: jitterCol(rl, lcol, mul(lcol, 1.25), rl(), 0.1), phase: rl() * TAU, hk: rl() * 0.999, flutter: 0.006, bend: 0.5, round: 0.1, cup: 0.7 }); } } }
  }
  void rng; const B = bark.finish(), Lf = leaf.finish();
  return { bark: B, leaf: Lf, height: H, crown, radius: 0.22, trunkR: 0.005, stats: { cards: Lf.count / 4, barkTris: B.tris, leafTris: Lf.tris, tris: B.tris + Lf.tris, verts: B.count + Lf.count } };
}

// ---------------------------------------------------------------------------------------------- climbers
export const CLIMBERS = {
  bougainvillea: { label: 'Bougainvillea', tags: ['bougainvillea', 'climber', 'vine', 'wall', 'magenta', 'pink', 'bracts', 'mediterranean', 'greek', 'athens', 'balcony'], note: 'A climber that follows the wall, a mass of papery magenta bracts.', bract: '#d6246e', bract2: '#f0589a', leaf: '#4c8a3a', density: 1.7, bracts: 3.2, fill: 2.2, vein: '#5a4a38' },
  'bougainvillea-orange': { label: 'Bougainvillea, orange', tags: ['bougainvillea', 'climber', 'wall', 'orange', 'bracts', 'mediterranean'], note: 'An orange variety.', bract: '#f06a22', bract2: '#ffa04a', leaf: '#4c8a3a', density: 1.7, bracts: 3.2, fill: 2.2, vein: '#5a4a38' },
  clematis: { label: 'Clematis', bloom: 'clematis', tags: ['clematis', 'climber', 'wall', 'trellis', 'purple', 'violet', 'star', 'garden'], note: 'A twining climber of broad violet stars.', bract: '#6a3cae', leaf: '#3f6a32' },
  wisteria: { label: 'Wisteria', bloom: 'wisteria', tags: ['wisteria', 'climber', 'wall', 'pergola', 'lilac', 'hanging', 'raceme', 'cascade'], note: 'A woody climber hung with lilac racemes.', bract: '#a68ae2', leaf: '#5a8a3a' },
  'flowering-ivy': { label: 'Flowering ivy', bloom: 'flowering-ivy', tags: ['ivy', 'toadflax', 'climber', 'wall', 'lilac', 'small', 'trailing'], note: 'Small ivy leaves and tiny lilac flowers over a wall.', bract: '#c4a8ee', leaf: '#3f6a34' },
  vine: { label: 'Vine', tags: ['vine', 'ivy', 'virginia creeper', 'climber', 'wall', 'green', 'leaves', 'grape'], note: 'A green creeper covering a wall in lobed leaves.', bract: '#5a8a3a', bract2: '#7aaa4a', leaf: '#4a8a34', density: 1.4, bracts: 0, vein: '#5a4a38', leafShape: 'ivy' },
};
/** wall = { origin: [x, y, z] (bottom left foot), right: unit, up: unit, normal: unit (away from the wall), w, h } */
/**
 * spec (CLIMBERS) plus optional massing knobs, each 1 (or off) by default so a plain climber is unchanged: thick (stem and trunk radius), depth (the attractor slab off the wall),
 * sun [x, y] (the sun-facing side in the wall's frame, -1..1) with sunBias (how strongly bracts gather there), fallen (bracts lying on the ground in front of the foot),
 * leafSize and bractSize (scales), cluster (bracts in a cluster, 3 by default; more make a panicle round the stem tip)
 */
export function buildClimber(spec, wall, seed, o = {}) {
  const q = o.q ?? 1, rng = mulberry(hashSeed(spec.label, seed)), rl = mulberry(hashSeed('cl', seed)), bark = new MeshBuilder(false), leaf = new MeshBuilder(true), W = wall.w, Hh = wall.h;
  const to3 = (x, y, z) => add(add(add(wall.origin, mul(wall.right, x)), mul(wall.up, y)), mul(wall.normal, z));
  // colonization in the wall's own frame (x across, y up, z off the wall): a thin slab of attractors, a trunk at the foot
  const th = spec.thick ?? 1, dz = spec.depth ?? 1, sun = spec.sun ?? null, sunB = spec.sunBias ?? 0.8, ls = spec.leafSize ?? 1, bs = spec.bractSize ?? 1, nb = Math.max(1, Math.round(spec.cluster ?? 3));
  const stems = [{ level: 0, parent: null, t: 0, pts: [[W * 0.5, 0, 0.05, 0.02 * th], [W * 0.5 + (rng() - 0.5) * 0.2, Hh * 0.25, 0.05, 0.02 * th], [W * 0.5 + (rng() - 0.5) * 0.4, Hh * 0.5, 0.06, 0.015 * th]], dirs: [[0, 1, 0], [0, 1, 0], [0, 1, 0]], rights: [[1, 0, 0], [1, 0, 0], [1, 0, 0]], len: Hh * 0.5, id: 0, r0: 0.02 * th }];
  const sk = { stems };
  colonize(sk, { c: [W * 0.5, Hh * 0.62, 0.12 * dz], rx: W * 0.5, ry: Hh * 0.5, rz: 0.12 * dz, kind: 'ellipsoid' }, { n: Math.round(520 * clamp(q, 0.3, 1.2) * (W * Hh / 12) * (spec.fill ?? 1)), D: 0.14, dI: 0.7, dK: 0.2, tropism: [0, 0.01, 0], level: 1, fromLevel: 0, maxIter: 70, shell: 0.2, maxNodes: 3000 }, rng);
  pipeRadii(sk, 0.0016 * th, 2.2, 0);
  const STEM = barkId('stem'), TWIG = barkId('twig'), crown = { c: to3(W / 2, Hh / 2, 0.1), rx: W / 2, ry: Hh / 2, rz: 0.3 };
  const lsid = shapeId(spec.leafShape ?? 'ovate'), lfam = FAMILY[['simple', 'palmate'][require0(lsid)] ?? 'simple'], lcol = srgb(spec.leaf), bsid = shapeId('bract'), fsid = shapeId('citrusflower'), b1 = srgb(spec.bract), b2 = srgb(spec.bract2);
  for (const s of stems) {
    const pts3 = s.pts.map((p) => { const w = to3(p[0], p[1], p[2]); return [w[0], w[1], w[2], p[3]]; }); if (pts3.length < 2) continue;
    addTube(bark, pts3.length < 8 ? refine(pts3) : pts3, { sides: pts3[0][3] > 0.01 ? 6 : 4, kind: pts3[0][3] > 0.01 ? TWIG : STEM, tint: [0.8, 0.7, 0.55], H: Hh, crown, noAO: true, cap: true, ground: s.level === 0 });
    if (s.level === 0) continue;
    for (let i = 1; i < s.pts.length; i++) {
      const a = s.pts[i - 1], b = s.pts[i], k = Math.floor(spec.density * 1.6 * clamp(q, 0.4, 1.2) + rl());
      for (let c = 0; c < k; c++) {
        const t = rl(), p = to3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 0.03 + (a[2] + (b[2] - a[2]) * t)), out = norm(add(mul(wall.normal, 0.5 + 0.5 * rl()), add(mul(wall.right, (rl() - 0.5) * 1.6), mul(wall.up, (rl() - 0.5) * 1.6 - 0.25)))), ah = norm(cross(out, wall.up).map((v) => v + 1e-5)), size = 0.085 * ls * (0.8 + 0.5 * rl());
        addCard(leaf, { H: p, a: ah, b: out, hw: size * 0.5, L: size, n: cross(ah, out), code: cardCode(lfam, CAT.always, lsid), cr: crown, col: jitterCol(rl, lcol, mul(lcol, 1.3), rl(), 0.12), Hmax: Hh, phase: rl() * TAU, aut: -1, hk: rl() * 0.999, amp: 0.7, flutter: 0.008, bend: 0.3, round: 0.15, noAO: true });
      }
      const sw = sun ? clamp(1 + sunB * ((b[0] / W * 2 - 1) * sun[0] + (b[1] / Hh * 2 - 1) * sun[1]), 0.15, 2.2) : 1;
      if (spec.bracts && rl() < 0.2 * spec.bracts * sw * clamp(q, 0.4, 1.2)) {                                       // a cluster of three bracts round a small white flower
        const p = to3(b[0], b[1], 0.05 + b[2] + 0.02), out = norm(add(wall.normal, mul(wall.up, -0.3))), ah0 = norm(cross(out, wall.up).map((v) => v + 1e-5));
        for (let k2 = 0; k2 < nb; k2++) { const ang = k2 * 2.1 + rl(), bd = norm(add(mul(out, 0.6), add(mul(ah0, Math.cos(ang) * 0.7), mul(wall.up, Math.sin(ang) * 0.7)))), ah = norm(cross(bd, wall.up).map((v) => v + 1e-5)), sz = 0.05 * bs * (0.85 + 0.3 * rl());
          const pk = k2 < 3 ? p : add(p, add(mul(ah0, (rl() - 0.5) * 0.09 * bs), add(mul(wall.up, (rl() - 0.6) * 0.09 * bs), mul(out, rl() * 0.03))));
          addCard(leaf, { H: pk, a: ah, b: bd, hw: sz * 0.5, L: sz, n: cross(ah, bd), code: cardCode(FAMILY.simple, CAT.always, bsid), cr: crown, col: jitterCol(rl, b1, b2, rl(), 0.1), Hmax: Hh, phase: rl() * TAU, aut: -1, hk: rl() * 0.999, amp: 0.8, flutter: 0.006, bend: 0.4, round: 0.1, noAO: true }); }
        addCard(leaf, { H: add(p, mul(out, 0.01)), a: ah0, b: wall.up, hw: 0.007, L: 0.014, n: out, code: cardCode(FAMILY.blossom, CAT.always, fsid), cr: crown, col: [1, 1, 0.95], Hmax: Hh, phase: 0, aut: -1, hk: 0.5, amp: 0.8, flutter: 0.002, round: 0, cup: 0, noAO: true, v0: -0.5, v1: 0.5 });
      }
    }
  }
  // fallen bracts: flat on the ground in front of the foot, thickest under the mass, a little faded
  const nf = Math.round((spec.fallen ?? 0) * clamp(q, 0.4, 1.2)), fade = [0.42, 0.3, 0.22];
  for (let k = 0; k < nf; k++) {
    const u = (rl() + rl() + rl()) / 3, x = W * (0.08 + 0.84 * u), z = 0.04 + 0.5 * rl() * rl(), p = to3(x, 0.006 + 0.004 * rl(), z), ang = rl() * TAU, bd = norm(add(mul(wall.right, Math.cos(ang)), mul(wall.normal, Math.sin(ang)))), ah = norm(cross(bd, wall.up)), sz = 0.05 * bs * (0.8 + 0.4 * rl()), c0 = jitterCol(rl, b1, b2, rl(), 0.1), t = 0.08 + 0.22 * rl();
    addCard(leaf, { H: p, a: ah, b: bd, hw: sz * 0.5, L: sz, n: wall.up, code: cardCode(FAMILY.simple, CAT.always, bsid), cr: crown, col: c0.map((v, i) => v + (fade[i] - v) * t), Hmax: Hh, phase: rl() * TAU, aut: -1, hk: rl() * 0.999, amp: 0, flutter: 0, bend: 0, round: 0.1, noAO: true });
  }
  const B = bark.finish(), Lf = leaf.finish();
  return { bark: B, leaf: Lf, height: Hh, crown, radius: Math.max(W, Hh) * 0.5, trunkR: 0.02, stats: { cards: Lf.count / 4, barkTris: B.tris, leafTris: Lf.tris, tris: B.tris + Lf.tris, verts: B.count + Lf.count } };
}
void smooth;
