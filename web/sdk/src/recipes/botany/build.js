// Tree geometry: a resolved species -> skeleton (arch.js, colonize.js) -> merged bark tubes + leaf / blossom / fruit cards, as plain typed arrays (no three.js: usable in a worker or node). buildTree(P, seed, { q }) -> { bark, leaf, height, crown: { c, rx, ry, rz }, radius, stats } Broadleaf crowns: leaves gathered into clusters on domes, the crown shade from the leaf area on a grid. The clusters after Athenaion by Leon Lin (MIT; reference/oss/athenaion src/vegetation/trees.js: alpha leaf cards round foliage clusters, dark inner clumps) and the larger kept leaves when the cap thins them after ez-tree by Daniel Greenheck (MIT; its leafStride with leafScale); our own formulas, no code taken. a clustered broadleaf's card is square and cut into five leaflets (shapes.js FAMILY.leaflets), its ao 0.14 at the core to 1 at the surface. q is the quality factor: 1 desktop near tree, ~0.45 phone, 0.25 for impostor-bake-only trees. It scales leaf density, colonization size and tube sides.
import { mulberry, hashSeed, TAU, RAD, clamp, smooth, lerp, norm, cross, add, mul, sub, dot, rot, perp, hex, mix3, gauss } from './math.js';
import { growSkeleton, flareAt } from './arch.js';
import { colonize, pipeRadii, flameOf, flameAxis, flameLump, flameK, columnR, columnShare, FLAME_A } from './colonize.js';
import { MeshBuilder } from './meshbuild.js';
import { FAMILY, CAT, shapeId } from './shapes.js';
import { barkId, realCode, setBark } from './bark.js';
import { livedWarp, livedOwn } from './lived.js';

const UP = [0, 1, 0];
/** the sway weight of a point at height y on a tree of height H: (y/H)^1.7 (a cantilever), times the tree size so a tall tree sways further in absolute terms */
// y0: where the plant is anchored (the soil of a pot): nothing below it sways, and the weight grows from there
const swayOf = (y, H, y0 = 0) => Math.pow(clamp((y - y0) / Math.max(H - y0, 1e-3), 0, 1), 1.7) * clamp((H - y0) / 12, 0.3, 1.6);
export const cardCode = (family, cat, shape) => family + 8 * cat + 32 * shape;
const srgb = (h) => hex(h);

// ------------------------------------------------------------------------------------------------ bark tubes
function refine(pts) {
  const out = [], n = pts.length; for (let i = 0; i < n - 1; i++) {
    out.push(pts[i]); const p0 = pts[Math.max(i - 1, 0)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(i + 2, n - 1)];
    out.push(p1.map((_, k) => (-p0[k] + 9 * p1[k] + 9 * p2[k] - p3[k]) / 16));
  }
  out.push(pts[n - 1]); return out;
}
function addTube(mb, pts, o) {
  // o: sides, kind, tint[3], H (tree height for the sway weight), crown, lobes, lobeDepth, lobeTwist, embed, cap, ground
  const n = pts.length; if (n < 2) return;
  const sides = o.sides, cs = [], sn = []; for (let s = 0; s < sides; s++) { const a = (s / sides) * TAU; cs.push(Math.cos(a)); sn.push(Math.sin(a)); }
  let t0 = norm(sub(pts[1], pts[0])), N = perp(t0), base = mb.nv;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(i - 1, 0)], b = pts[Math.min(i + 1, n - 1)], t = norm(sub(b, a));
    N = norm(sub(N, mul(t, dot(N, t)))); const B = cross(t, N);
    let c = [pts[i][0], pts[i][1], pts[i][2]]; const r = pts[i][3], z = i / (n - 1);
    if (i === 0 && o.embed) c = sub(c, mul(t, r * o.embed));
    if (i === 0 && o.ground) c[1] -= 0.25;
    const sway = swayOf(c[1], o.H, o.y0 ?? 0), amp = smooth(0.08, 0.004, r);
    const dc = [(c[0] - o.crown.c[0]) / o.crown.rx, (c[1] - o.crown.c[1]) / o.crown.ry, (c[2] - o.crown.c[2]) / o.crown.rz], rn = Math.hypot(dc[0], dc[1], dc[2]), ao = o.noAO ? 1 : clamp(0.55 + 0.45 * rn, 0.5, 1);
    const tint = o.tint;
    for (let s = 0; s < sides; s++) {
      let rr = r; if (o.lobes) rr *= 1 + o.lobeDepth * Math.cos(o.lobes * (s / sides) * TAU + (o.lobeTwist ?? 0) * z * 6) * (1 - smooth(0.5, 1, z));
      const nx = N[0] * cs[s] + B[0] * sn[s], ny = N[1] * cs[s] + B[1] * sn[s], nz = N[2] * cs[s] + B[2] * sn[s];
      mb.v(c[0] + nx * rr, c[1] + ny * rr, c[2] + nz * rr, nx, ny, nz, t[0], t[1], t[2], o.kind, sway, 0, ao, o.real ?? 0, 0, 0, 0, 0, tint[0], tint[1], tint[2], amp);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let s = 0; s < sides; s++) { const a = base + i * sides + s, b = base + i * sides + (s + 1) % sides, c2 = a + sides, d = b + sides; mb.tri(a, b, c2); mb.tri(b, d, c2); }   /* wound outward (the bark material is FrontSide; (a, c2, b) showed the inside of every trunk on our engine) */
  if (o.cap) {                                                                                    // a pointed tip so a cut twig end is not a hole
    const last = pts[n - 1], t = norm(sub(last, pts[n - 2])), apex = mb.v(last[0] + t[0] * last[3] * 1.4, last[1] + t[1] * last[3] * 1.4, last[2] + t[2] * last[3] * 1.4, t[0], t[1], t[2], t[0], t[1], t[2], o.kind, swayOf(last[1], o.H, o.y0 ?? 0), 0, 1, o.real ?? 0, 0, 0, 0, 0, o.tint[0], o.tint[1], o.tint[2], 1);
    const rb = base + (n - 1) * sides; for (let s = 0; s < sides; s++) mb.tri(rb + s, rb + (s + 1) % sides, apex);
  }
}

// ------------------------------------------------------------------------------------------------ cards
/** one card: hinge, across axis a (unit), along axis b (unit), half width, length; corners (-1,0) (1,0) (-1,1) (1,1) */
function addCard(mb, o) {
  const { H, a, b, hw, L, n, code, cr, col, Hmax, phase, aut, hk, amp, flutter, bend = 0, cup = 0.25, v0 = 0, v1 = 1, round = 0.7 } = o;
  const base = mb.nv;
  for (let k = 0; k < 4; k++) {
    const u = k & 1 ? 1 : -1, v = k & 2 ? v1 : v0, tv = v - v0 > 0.5 ? 1 : 0;
    const droop = bend * tv * L * 0.35;
    const p = [H[0] + a[0] * u * hw + b[0] * (v * L) - UP[0] * droop, H[1] + a[1] * u * hw + b[1] * (v * L) - droop, H[2] + a[2] * u * hw + b[2] * (v * L) - UP[2] * droop];
    // soft crown volume: the card normal leans toward the outside of the crown; a small cup across the width keeps single leaves from reading as flat
    // o.outN / o.aoK (the flame crown): the outward normal of the card's own tuft and how deep in a crease it sits, in place of the crown ellipsoid's alone
    const out = o.outN ?? norm([(p[0] - cr.c[0]) / (cr.rx * cr.rx), (p[1] - cr.c[1]) / (cr.ry * cr.ry), (p[2] - cr.c[2]) / (cr.rz * cr.rz)]), nc = norm(add(n, mul(a, u * cup)));
    const nn = norm(add(mul(nc, 1 - round), mul(out, round)));
    // o.crownAO (leaflet cards, after hills-webgpu): 0.14 at the crown's core to 1 at its surface, in place of the old floor of 0.3 (the core is dark, the rim open)
    const rn = Math.hypot((p[0] - cr.c[0]) / cr.rx, (p[1] - cr.c[1]) / cr.ry, (p[2] - cr.c[2]) / cr.rz), ao = o.noAO ? 1 : (o.crownAO ? 0.14 + 0.86 * smooth(0.3, 1, rn) : clamp(0.32 + 0.68 * Math.pow(rn, 1.25), 0.3, 1)) * (o.aoK ?? 1);
    mb.v(p[0], p[1], p[2], nn[0], nn[1], nn[2], u, v, code, phase, swayOf(H[1], Hmax, o.y0 ?? 0), flutter, ao, aut, H[0], H[1], H[2], hk, col[0], col[1], col[2], amp);
  }
  mb.tri(base, base + 1, base + 2); mb.tri(base + 1, base + 3, base + 2);
}
/** a card on a grid of vertices (curved fans and fronds): fn(u, v) -> [x, y, z]; u -1..1, v 0..1 */
function addGridCard(mb, o) {
  const { nu = 3, nv = 4, fn, code, cr, col, Hmax, phase, aut, hk, amp, flutter, H, normalFn } = o, base = mb.nv;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const u = -1 + 2 * i / (nu - 1), v = j / (nv - 1), p = fn(u, v), nrm = normalFn ? normalFn(u, v, p) : [0, 1, 0], rn = Math.hypot((p[0] - cr.c[0]) / cr.rx, (p[1] - cr.c[1]) / cr.ry, (p[2] - cr.c[2]) / cr.rz);
    mb.v(p[0], p[1], p[2], nrm[0], nrm[1], nrm[2], u, v, code, phase, swayOf(H[1], Hmax, o.y0 ?? 0), flutter, clamp(0.4 + 0.6 * rn, 0.4, 1), aut, H[0], H[1], H[2], hk, col[0], col[1], col[2], amp);
  }
  for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) { const a = base + j * nu + i, b = a + 1, c = a + nu, d = c + 1; mb.tri(a, b, c); mb.tri(b, d, c); }
}
const randUnit = (rng) => { const z = rng() * 2 - 1, a = rng() * TAU, r = Math.sqrt(1 - z * z); return [r * Math.cos(a), z, r * Math.sin(a)]; };
const jitterCol = (rng, c1, c2, mixT, v) => { const m = mix3(c1, c2, clamp(mixT, 0, 1)), k = 1 + (rng() - 0.5) * 2 * v; return [m[0] * k, m[1] * k * (1 + (rng() - 0.5) * 0.1), m[2] * k * (1 + (rng() - 0.5) * 0.12)]; };
/** orientation frame for a leaf at a site: along-axis b, across a, normal n */
function leafFrame(rng, dir, lf, roll0 = null) {
  let b = norm(add(add(mul(dir, 0.35), mul(randUnit(rng), 0.85)), [0, -lf.droop, 0]));
  let ah = Math.abs(b[1]) > 0.97 ? [1, 0, 0] : norm(cross(b, UP)), nh = cross(ah, b);
  const th = roll0 ?? (rng() * 2 - 1) * Math.PI * (1 - lf.faceUp * 0.85);
  return { b, a: rot(ah, b, th), n: rot(nh, b, th) };
}

// ------------------------------------------------------------------------------------------------ trees
/** The 'clouds' crown (an old open-grown oak): one lobe of foliage on the outer part of every big limb of the scaffold (at e.at of its length, nudged outward and up), plus one over the top.
 *  Lobe radius e.lobe x the tree height (x the crown dial); the envelope's box becomes the box of the lobes so the attractors are sampled where the lobes are. */
function cloudLobes(env, skel, e, Hn, mul2, rng) {
  let sx = 0, sz = 0, n = 0; for (const s of skel.stems) if (s.level === 1) { const p = s.pts[s.pts.length - 1]; sx += p[0]; sz += p[2]; n++; }
  const cx = n ? sx / n : env.c[0], cz = n ? sz / n : env.c[2], lobes = [], rl = (e.lobe ?? 0.15) * Hn * mul2, at = e.at ?? [1, 0.62], minLen = Hn * (e.minLen ?? 0.12);
  for (const s of skel.stems) {
    if (s.level !== 1 || s.len < minLen) continue;
    for (const f of at) {
      const k = Math.min(s.pts.length - 1, Math.round(f * (s.pts.length - 1))), p = s.pts[k], ox = p[0] - cx, oz = p[2] - cz, ol = Math.hypot(ox, oz) || 1, r = rl * (0.75 + 0.5 * rng()) * (f < 1 ? 0.82 : 1);
      lobes.push([p[0] + (ox / ol) * r * 0.3, p[1] + r * (e.lift ?? 0.35), p[2] + (oz / ol) * r * 0.3, r]);
    }
  }
  let top = 0; for (const s of skel.stems) for (const p of s.pts) top = Math.max(top, p[1]);
  lobes.push([cx, top - rl * 0.2, cz, rl * 1.25]);
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (const l of lobes) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], l[k] - l[3]); mx[k] = Math.max(mx[k], l[k] + l[3]); }
  env.lobes = lobes; env.c = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2]; env.rx = (mx[0] - mn[0]) / 2; env.ry = (mx[1] - mn[1]) / 2; env.rz = (mx[2] - mn[2]) / 2;
}
export function buildTree(P, seed, o = {}) {
  const q = o.q ?? 1, rng = mulberry(hashSeed(P.name + ':' + seed)), rngL = mulberry(hashSeed('leaf:' + P.name, seed));
  const LV = P.livedOf?.(seed) ?? null;   /* this seed's past, or null */
  if (P.builder === 'palm') return buildPalm(P, seed, o, rng, rngL, LV);
  const skel = growSkeleton(P, rng, { qSeg: clamp(q, 0.6, 1.2), qBranch: clamp(Math.sqrt(q) * (P.fullness ?? 1), 0.5, 1.6) });
  const H0 = skel.height;
  // ---- crown by space colonization on top of the Weber & Penn scaffold
  let col = null, flame = null;
  if (P.colonize && q > 0.2) {
    const c = P.colonize, e = c.env, mul2 = P.crownMul ?? 1, saved = skel.stems.map((s) => s.pts.map((p) => p[3]));
    let sx = 0, sz = 0, sn = 0; for (const s of skel.stems) if (s.level >= 1) for (const p of s.pts) { sx += p[0]; sz += p[2]; sn++; }
    const cx = sn ? sx / sn : 0, cz = sn ? sz / sn : 0, Hn = Math.max(P.height, H0 * 0.8);
    const env = { c: [cx, Hn * e.cy, cz], rx: Hn * e.rx * mul2, ry: Hn * e.ry, rz: Hn * e.rz * mul2, kind: e.kind, ...(e.cut ? { cut: Hn * e.cut } : {}), ...(e.kind === 'column' ? { widest: P.widest ?? e.widest, taper: P.taper ?? e.taper } : {}) };   // cut: no foliage below this share of the height (the browse line of a tree in pasture)
    if (e.kind === 'clouds') cloudLobes(env, skel, e, Hn, mul2, rng);
    if (e.kind === 'column' && e.flame) {   // the flame crown (colonize.js flameOf): its own seeded draw, so trees without one grow as before; the scaffold follows the bent axis so the leader stays inside the tip
      env.flame = flameOf(mulberry(hashSeed('flame:' + P.name, seed)), e.flame, env.ry * 2); flame = env; if (LV) { const Hf = env.ry * 2, l = Math.tan(LV.lean) * Hf, k = LV.sweep * 0.32 * Hf; env.flame.sway = [LV.dir[0] * l + LV.wind[0] * k, LV.dir[1] * l + LV.wind[1] * k]; }
      for (const s of skel.stems) for (const p of s.pts) { const t = ((p[1] - env.c[1]) / env.ry + 1) / 2; if (t <= 0) continue; const a = flameAxis(env.flame, Math.min(t, 1)); p[0] += a[0]; p[2] += a[1]; }
    }
    col = colonize(skel, env, { n: Math.round(c.n * clamp(q, 0.2, 1.4) * (P.fullness ?? 1) * ((P.clumps ?? 0) > 0 ? clamp(mul2 * mul2, 1, 1.4) * clamp(P.height / (P.speciesHeight ?? P.height), 0.35, 1) : 1)),   /* a clustered crown: more attractors for a wider one, fewer for a young tree (a 4 m oak is not a 18 m one squeezed) */ D: c.D, dI: Math.max(c.dI, c.D * 9), dK: c.dK, tropism: c.tropism, level: P.levels, fromLevel: c.fromLevel ?? 1, maxIter: c.maxIter, shell: c.shell ?? 0.6, maxNodes: Math.round(4200 * clamp(q, 0.3, 1.2)) }, rng);
    pipeRadii(skel, c.rTip, 2.2, 0);
    skel.stems.forEach((s, i) => { if (saved[i]) s.pts.forEach((p, k) => { if (s.level <= 1) { p[3] = Math.max(p[3], saved[i][k] * 0.9); } }); });   // the scaffold keeps its Weber & Penn taper, blended with the pipe model
    for (const s of skel.stems) if (s.level === 0) s.pts.forEach((p, k) => { p[3] *= flareAt(P.flare ?? 0, k / (s.pts.length - 1)) / (1 + (P.flare ?? 0) * 0.01); });
    // the flame crown: its ascending branches would carry wood and sprigs up and out past the outline (a shoulder at 70 % of the height); every branch point outside is brought back to the surface
    if (flame) for (const s of skel.stems) if (s.level >= 1) for (const p of s.pts) { const sh = columnShare(flame, p[0], p[1], p[2]); if (sh > 1 && sh < 50) { const t = ((p[1] - flame.c[1]) / flame.ry + 1) / 2, a = flameAxis(flame.flame, clamp(t, 0, 1)), cx0 = flame.c[0] + a[0], cz0 = flame.c[2] + a[1]; p[0] = cx0 + (p[0] - cx0) / sh; p[2] = cz0 + (p[2] - cz0) / sh; } }
  }
  if (LV && !flame) { const W = livedWarp(LV, H0, ...livedOwn(skel.stems, H0)); for (const s of skel.stems) for (const p of s.pts) W(p); }   /* before the crown box, the bark and the leaves, so all follow */
  let H = 0; const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (const s of skel.stems) for (const p of s.pts) { H = Math.max(H, p[1]); for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], p[k]); mx[k] = Math.max(mx[k], p[k]); } }
  // the crown for shading: the box of everything that is not the trunk bole
  const cb = [1e9, 1e9, 1e9], ce = [-1e9, -1e9, -1e9]; for (const s of skel.stems) if (s.level >= 1) for (const p of s.pts) for (let k = 0; k < 3; k++) { cb[k] = Math.min(cb[k], p[k]); ce[k] = Math.max(ce[k], p[k]); }
  if (cb[0] > ce[0]) { cb.splice(0, 3, mn[0], H * 0.4, mn[2]); ce.splice(0, 3, mx[0], H, mx[2]); }
  const crown = { c: [(cb[0] + ce[0]) / 2, (cb[1] + ce[1]) / 2, (cb[2] + ce[2]) / 2], rx: Math.max((ce[0] - cb[0]) / 2 * 1.08, 0.5), ry: Math.max((ce[1] - cb[1]) / 2 * 1.08, 0.5), rz: Math.max((ce[2] - cb[2]) / 2 * 1.08, 0.5) };
  const bark = new MeshBuilder(false), leaf = new MeshBuilder(true), BK = barkId(P.bark.kind), TW = barkId('twig'), tintT = srgb(P.bark.twig), tintB = srgb(P.bark.color), Q2 = clamp(Math.sqrt(q), 0.5, 1.2);
  for (const s of skel.stems) {
    let pts = s.pts; if (pts.length < 2) continue; const rmax = pts[0][3];
    if (rmax > 0.05 && pts.length < 40) pts = refine(pts); if (rmax > 0.2 && pts.length < 60) pts = refine(pts);
    let sides = rmax > 0.2 ? 14 : rmax > 0.07 ? 10 : rmax > 0.03 ? 7 : rmax > 0.012 ? 5 : 4; sides = Math.max(3, Math.round(sides * (q < 0.6 ? 0.7 : 1)));
    const thin = rmax < 0.03, kind = thin ? TW : BK;
    if (q < 0.45 && pts[0][3] < 0.006 && s.level >= 2) continue;
    if ((P.clumps ?? 0) >= 0.8 && pts[0][3] < 0.005 && s.level >= 2 && P.colonize) continue;
    if (P.leaf?.arr === 'strand' && s.level >= P.levels - 1 && s.level >= 1 && pts[0][3] < 0.008) continue;   /* a hanging whip is drawn by its sprig cards' own rachis; its 4-sided tube was 45k triangles nobody sees */   // a clustered crown: the finest twigs sit inside the leaf clusters, never seen
    addTube(bark, pts, { sides, kind, real: thin ? 0 : realCode(P.name, rmax, setBark(P.bark.color)), tint: thin ? tintT.map((v, i) => clamp(v / [0.435, 0.408, 0.314][i], 0.2, 1.6) * 0.85) : tintB, H, crown, embed: s.level > 0 ? 0.6 : 0, ground: s.level === 0, cap: true, lobes: s.level === 0 ? (P.lobes ?? 0) : 0, lobeDepth: P.lobeDepth ?? 0, lobeTwist: P.L[0].twist ?? 0 });
  }
  // ---- leaves, blossom, fruit on the twigs
  const lf = P.leaf, family = FAMILY[lookupFamily(lf.shape)], sid = shapeId(lf.shape), cA = srgb(lf.color), cB = srgb(lf.color2), cYoung = lf.young ? srgb(lf.young) : null;
  // a clustered crown wider than its species (crown > 1) keeps its leaf cover: its card cap grows with the crown's area, to twice and never past 1.6 x the tier's cap
  const autumn = P.autumn, bl = P.blossom, fr = P.fruit, maxCards = Math.min((o.maxCards ?? 12000) * (P.cardsMul ?? 1) * ((P.clumps ?? 0) > 0 ? clamp((P.crownMul ?? 1) ** 2, 1, 2) : 1), Math.max((o.maxCards ?? 12000) * (P.cardsMul ?? 1), (o.maxCards ?? 12000) * 1.5));
  let cards = 0, nSites = 0; const sites = [], cutK = Math.max(P.colonize?.env?.cut ?? 0, (P.clumps ?? 0) > 0 && P.colonize ? (P.colonize.env?.kind === 'clouds' ? 0.3 : 0.22) : 0), floorY = cutK > 0 ? Math.max(P.height, H0 * 0.8) * cutK : -1e9;   /* a clustered crown leaves its lower trunk clear */
  for (const s of skel.stems) {
    if (!(s.colonized || s.level >= P.levels - 1)) continue; if (LV && s.level > 0 && LV.dead(s.id ?? 0, s.pts[0][1], crown.c[1] - crown.ry, crown.c[1] + crown.ry)) continue;   /* a dead limb low in the crown keeps its wood, bare */
    for (let i = 0; i < s.pts.length - 1; i++) {
      const a = s.pts[i], b = s.pts[i + 1]; if (a[3] > lf.maxR || a[1] < floorY) continue;
      const seg = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); let k = seg * lf.density * q * (P.leafDensity ?? 1); k = Math.floor(k + rngL());
      for (let j = 0; j < k; j++) { const t = rngL(); sites.push({ p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], dir: norm(sub(b, a)), tip: (i + t) / (s.pts.length - 1), r: a[3] }); }
    }
  }
  const keep = sites.length * (lf.arr === 'opposite' ? 2 : lf.cluster) > maxCards ? maxCards / (sites.length * (lf.arr === 'opposite' ? 2 : lf.cluster)) : 1;
  // LEAF CLUSTERS. clumps 0 keeps the old scatter; over 0 every leaf goes to the nearest cluster centre (one per ~1.45 clumpR of crown, the outer shell first) and sits on its dome, facing out of it. When the card cap thins the leaves (keep < 1), the cards that stay grow so the crown keeps its leaf area (the cover), at most 1.45 times.
  const clumpK = clamp(P.clumps ?? 0, 0, 2), clumps = clumpK > 0 && lf.arr === 'spiral' && !flame && sites.length > 24 ? clusterSites(sites, crown, (P.clumpR ?? 0.045) * Math.max(P.height, H0 * 0.8) * Math.sqrt(P.crownMul ?? 1), mulberry(hashSeed('clump:' + P.name, seed))) : null;
  // LEAFLET CARDS: a clustered crown's card is a spray of five soft-edged leaflets on a square card, not one leaf drawn card-sized (the "flaky masses"); knob `leaflets` (default 1 where the crown is clustered, 0 keeps the single leaf). Simple and palmate leaves; compound ones (ash) are leaflets already.
  const leafletsOn = !!clumps && (family === FAMILY.simple || family === FAMILY.palmate) && (P.leaflets ?? 1) > 0;
  const sizeMul = (P.leafSize ?? 1) * (lf.cardScale ?? 2.5) * (clumps && keep < 1 ? Math.min(1.45, 1 / Math.sqrt(keep)) : 1), reach = (lf.reach ?? lf.size * 2.2) * sizeMul  / 2.5;
  const turn = clamp(P.turn ?? 0, 0, 1), autumnHex = (t) => mix3(mix3([0.8, 0.68, 0.2], [0.79, 0.49, 0.18], smooth(0.1, 0.5, t)), [0.62, 0.2, 0.13], smooth(0.5, 0.95, t));
  const emit = (st, shapeFam, shapeIdN, cat, size, aspect, colA, colB, opts2 = {}) => {
    const fl = cat === CAT.blossom ? (bl.spring ? 1 : 0) : 0;
    const fr2 = rngL(); const dc = [(st.p[0] - crown.c[0]) / crown.rx, (st.p[1] - crown.c[1]) / crown.ry, (st.p[2] - crown.c[2]) / crown.rz], rn = Math.hypot(dc[0], dc[1], dc[2]);
    const hkFlags = (cat === CAT.foliage && bl && bl.spring ? 1 : 0) + 2 * (cat === CAT.blossom ? Math.round((bl.always ?? 0) * 3) : 0);
    void fl;
    const hk = rngL() * 0.999 + 2 * hkFlags, L = size * (1 + gauss(rngL) * lf.sizeV * 0.5) * sizeMul, hw = L * 0.5 * aspect, code = cardCode(shapeFam, cat, shapeIdN);
    const tipT = clamp(st.tip, 0, 1), colr = jitterCol(rngL, colA, colB, smooth(0.5, 1.05, rn) * 0.75 + rngL() * 0.3, lf.colorV);
    if (cYoung && cat === CAT.foliage) { const m = mix3(colr, cYoung, smooth(0.8, 1, tipT) * 0.7); colr[0] = m[0]; colr[1] = m[1]; colr[2] = m[2]; }
    if (turn > 0 && cat === CAT.foliage && autumn >= 0) { const m = mix3(colr, autumnHex(clamp(autumn + (rngL() - 0.5) * 0.4, 0, 1)), turn * (0.55 + 0.45 * rngL())); colr[0] = m[0]; colr[1] = m[1]; colr[2] = m[2]; }   // turn: this tree's leaves part way to its autumn colour (a photo of an autumn tree), whatever the season
    return { L, hw, code, hk, colr, amp: smooth(0.08, 0.004, st.r) * 0.5 + 0.5, aut: cat === CAT.foliage ? autumn : -1, flutter: 0.1 * L + 0.006, phase: rngL() * TAU, ...opts2 };
  };
  for (const st of sites) {
    if (keep < 1 && rngL() > keep) continue;
    // the flame crown's tufts: each card takes the normal of the tuft it sits in (lit on its top and sunward side) and the shade of the creases between tufts; a leaf in a crease reaches out less
    let fl = null;
    if (flame) {
      const f = flame.flame, ry2 = 2 * flame.ry, t = clamp(((st.p[1] - flame.c[1]) / flame.ry + 1) / 2, 0, 1), ax = flameAxis(f, t), th = Math.atan2(st.p[2] - flame.c[2] - ax[1], st.p[0] - flame.c[0] - ax[0]);
      // the outline is the flame's, not the scaffold's: the ascending branches carry their sprigs up and out past it (a shoulder at 70 % of the height), so a sprig outside is brought back to its surface
      const sh = columnShare(flame, st.p[0], st.p[1], st.p[2]); if (sh > 1 && sh < 50) { const cx0 = flame.c[0] + ax[0], cz0 = flame.c[2] + ax[1]; st.p = [cx0 + (st.p[0] - cx0) / sh, st.p[1], cz0 + (st.p[2] - cz0) / sh]; }
      const L = flameLump(f, th, t), A = FLAME_A * f.tufts, dTh = (flameLump(f, th + 0.02, t) - flameLump(f, th - 0.02, t)) / 0.04, dT = (flameLump(f, th, t + 0.002) - flameLump(f, th, t - 0.002)) / 0.004;
      const R0 = columnR(flame, t) * flameK(f, th, t) * flame.rx, slope = (columnR(flame, Math.min(1, t + 0.01)) - columnR(flame, Math.max(0, t - 0.01))) / 0.02 * flame.rx / ry2;
      fl = { L, n: norm([Math.cos(th) + Math.sin(th) * A * dTh * 0.6, -(slope + R0 * A * dT / ry2) + 0.12, Math.sin(th) - Math.cos(th) * A * dTh * 0.6]), ao: 0.4 + 0.6 * smooth(-0.75, 0.75, L), sz: 0.35 + 0.65 * smooth(0.99, 0.78, t) };   // sz: sprigs shrink over the top fifth, so the flame closes to a point instead of a fuzzy ball
    }
    // a leaf of a cluster: on its centre's dome at 0.45 to 1 of its radius (most near the outside), facing out of it and out of the crown; a leaf on the dome's inner face or deep in it
    // is shaded by the cluster's own leaves (ao), one on its outer face is the fresher growth (lighter, toward leafColor2)
    let cl = null;
    if (clumps && st.cl >= 0) {
      const C = clumps[st.cl], d = sub(st.p, C.p), dl = Math.hypot(d[0], d[1], d[2]) || 1, rr = C.r * (0.45 + 0.55 * Math.sqrt(rngL())), dir = norm(add(add(mul(d, 1 / dl), mul(C.out, 0.8)), mul(randUnit(rngL), 0.6))), face = dot(dir, C.out);
      const q = add(C.p, mul(dir, rr)), k = Math.min(1, clumpK); st.p = [st.p[0] + (q[0] - st.p[0]) * k, st.p[1] + (q[1] - st.p[1]) * k, st.p[2] + (q[2] - st.p[2]) * k];
      cl = { n: norm(add(mul(dir, 0.6 * k), mul(C.out, 1 - 0.6 * k))), ao: 1 - k * 0.5 * (1 - smooth(-0.7, 0.8, face) * (0.55 + 0.45 * rr / C.r)) * (clumpK > 1 ? 1 + 0.5 * (clumpK - 1) : 1), face: smooth(0, 0.9, face) * k };
    }
    if (reach > 0 && !P.noReach && !cl) { const o2 = randUnit(rngL), outv = norm([st.p[0] - crown.c[0], (st.p[1] - crown.c[1]) * 0.5, st.p[2] - crown.c[2]]), k2 = reach * (0.2 + 0.8 * rngL()) * (fl ? (0.4 + 0.6 * smooth(-0.6, 0.8, fl.L)) * fl.sz : 1); st.p = [st.p[0] + (o2[0] * 0.7 + outv[0] * 0.5) * k2, st.p[1] + (o2[1] * 0.7 + outv[1] * 0.5) * k2, st.p[2] + (o2[2] * 0.7 + outv[2] * 0.5) * k2]; }
    const roundL = lf.round ?? 0.7;
    if (lf.arr === 'tuft') {                                                                  // needle sprigs fan out from the twig tip region: `cluster` cards round the direction of growth
      for (let c = 0; c < lf.cluster; c++) {
        const ang = (c / lf.cluster) * TAU + rngL() * 0.8, ax = rot(perp(st.dir), st.dir, ang), b = norm(add(mul(st.dir, 0.55), mul(ax, 0.75 + rngL() * 0.3)).map((v, i) => v + (i === 1 ? -lf.droop * 0.5 : 0)));
        const ah = norm(cross(b, UP).map((v) => v + 1e-5)), n = cross(ah, b), e = emit(st, FAMILY.needles, sid, CAT.foliage, lf.size * (fl ? fl.sz : 1), lf.aspect, cA, cB);
        if (fl) e.colr = mix3(e.colr, cB, 0.5 * smooth(0.1, 0.9, fl.L));   // a tuft's crown is the fresh growth, lighter than the creases
        addCard(leaf, { H: st.p, a: ah, b, hw: e.hw, L: e.L, n, code: e.code, cr: crown, col: e.colr, Hmax: H, phase: e.phase, aut: e.aut, hk: e.hk, amp: e.amp, flutter: e.flutter, round: roundL, cup: 0.1, outN: fl?.n, aoK: fl?.ao }); cards++;
      }
    } else if (lf.arr === 'strand') {
      /*
 * a hanging whip clothed in leaves. Each site is `cluster` crossed sprig cards (a rachis of narrow leaves, one card a length of whip)
 * hung from the site along the whip itself, rolled round it so the curtain reads from every side
 */
      const b = norm(add(st.dir, [0, -lf.droop, 0])), az = rngL() * TAU, ah0 = Math.abs(b[1]) > 0.97 ? [Math.cos(az), 0, Math.sin(az)] : norm(cross(b, UP)), th0 = rngL() * Math.PI;
      for (let c = 0; c < lf.cluster; c++) {
        const th = th0 + (c / lf.cluster) * Math.PI + (rngL() - 0.5) * 0.3, aa = norm(rot(ah0, b, th)), nn = norm(cross(aa, b)), e = emit(st, family, sid, CAT.foliage, lf.size, lf.aspect, cA, cB);
        addCard(leaf, { H: st.p, a: aa, b, hw: e.hw, L: e.L, n: nn, code: e.code, cr: crown, col: e.colr, Hmax: H, phase: e.phase + c, aut: e.aut, hk: e.hk, amp: e.amp, flutter: e.flutter, round: roundL, cup: 0.15 }); cards++;
      }
    } else if (lf.arr === 'opposite') {                                                        // pairs on opposite sides of the twig (olive, lemon)
      const f0 = leafFrame(rngL, st.dir, lf); const sp = norm(cross(st.dir, f0.a)), e0 = emit(st, family, sid, CAT.foliage, lf.size, lf.aspect, cA, cB);
      for (const sgn of [1, -1]) { const b = norm(add(mul(st.dir, 0.5), add(mul(f0.a, 0.85 * sgn), [0, -lf.droop * 0.5, 0]))), ah = norm(cross(b, UP).map((v) => v + 1e-5)), n = cross(ah, b), th = (rngL() - 0.5) * 0.8, aa = rot(ah, b, th), nn = rot(n, b, th); void sp;
        addCard(leaf, { H: st.p, a: aa, b, hw: e0.hw, L: e0.L, n: nn, code: e0.code, cr: crown, col: e0.colr, Hmax: H, phase: e0.phase + sgn, aut: e0.aut, hk: e0.hk, amp: e0.amp, flutter: e0.flutter, bend: lf.droop * 0.4, round: roundL }); cards++; }
    } else {
      for (let c = 0; c < lf.cluster; c++) {
        const fr3 = leafFrame(rngL, st.dir, lf), e = emit(st, leafletsOn ? FAMILY.leaflets : family, sid, CAT.foliage, lf.size, leafletsOn ? 1 : lf.aspect, cA, cB), sh = fl ?? cl;   /* leaflet cards stay leaf size x cardScale: at 0.82 x the beech and linden went thin (crown-check cover 0.79, 0.82) */
        if (cl) e.colr = mix3(e.colr, mix3(cB, e.colr, 0.4), 0.45 * cl.face);
        // a cluster's leaf spreads a little in the plane of its dome (the leaf's own frame leans toward the dome's tangent), so a cluster reads as a mass of leaves, not a ball of edges
        const ff = cl ? { a: fr3.a, b: norm(add(fr3.b, mul(cl.n, -0.45 * dot(fr3.b, cl.n)))), n: norm(add(fr3.n, mul(cl.n, 0.5 * Math.sign(dot(fr3.n, cl.n) || 1)))) } : fr3;
        addCard(leaf, { H: st.p, a: ff.a, b: ff.b, hw: e.hw, L: e.L, n: ff.n, code: e.code, cr: crown, col: e.colr, Hmax: H, phase: e.phase, aut: e.aut, hk: e.hk, amp: e.amp, flutter: e.flutter, bend: lf.droop * 0.5, round: roundL, outN: sh?.n, aoK: sh?.ao, crownAO: leafletsOn }); cards++;
      }
    }
    // blossom: small flat flowers facing outward, in loose clusters on the same twigs
    if (bl && bl.density > 0) {
      const nbl = Math.floor(bl.density * (0.02 + 0.04 * lf.density / 20) * (P.blossomAmount ?? 1) * 1.0 + rngL());
      for (let c = 0; c < nbl; c++) {
        const dir = norm(add(randUnit(rngL), [0, 0.2, 0])), out = norm([(st.p[0] - crown.c[0]), (st.p[1] - crown.c[1]) * 0.6, (st.p[2] - crown.c[2])]), n0 = norm(add(mul(out, 0.8), mul(dir, 0.7))), ah = norm(cross(n0, UP).map((v) => v + 1e-5)), b = cross(n0, ah), e = emit(st, FAMILY.blossom, shapeId(bl.shape), CAT.blossom, bl.size, 1, srgb(bl.color), srgb(bl.color2 ?? bl.color), {});
        const p0 = add(st.p, mul(n0, e.L * 0.7)); const sp = { ...st, p: p0 }; void sp;
        addCard(leaf, { H: p0, a: ah, b: rot(b, n0, rngL() * TAU), hw: e.L * 0.5, L: e.L, n: n0, code: e.code, cr: crown, col: e.colr, Hmax: H, phase: e.phase, aut: -1, hk: e.hk, amp: e.amp, flutter: e.flutter * 0.5, round: 0.2, cup: 0, v0: -0.5, v1: 0.5 }); cards++;
      }
    }
    if (fr && fr.density > 0 && rngL() < fr.density * 0.05 * (P.fruitAmount ?? 1) * 20 / Math.max(lf.density, 10)) {
      const size = fr.size, hang = fr.hang ?? 0.2, c0 = srgb(fr.color), p0 = [st.p[0], st.p[1] - size * (1 + hang * 3), st.p[2]], e = emit(st, FAMILY.sphere, shapeId('fruit'), CAT.fruit, size * 2, 1, c0, c0, {});
      for (let k = 0; k < 2; k++) { const ang = k * Math.PI / 2 + rngL() * 0.3, a = [Math.cos(ang), 0, Math.sin(ang)]; addCard(leaf, { H: add(p0, mul(UP, -size * (fr.long ?? 1) * 0)), a, b: UP, hw: size * (fr.pit ? 1 : 1), L: size * 2 * (fr.long ?? 1), n: [-Math.sin(ang), 0, Math.cos(ang)], code: e.code, cr: crown, col: e.colr, Hmax: H, phase: e.phase, aut: -1, hk: e.hk, amp: 0.4, flutter: 0.01, round: 0.1, cup: 0, v0: -0.5, v1: 0.5 }); }
      cards++;
    }
  }
  void nSites;
  const shade = (P.depth ?? 0) > 0 ? crownShade(leaf, bark, P.depth) : null;
  const B = bark.finish(), Lf = leaf.finish();
  return Object.defineProperty({ bark: B, leaf: Lf, height: H, crown, radius: Math.max(crown.rx, crown.rz), trunkR: skel.trunkR, stats: { stems: skel.stems.length, colonized: col, cards, clusters: clumps?.length ?? 0, leaflets: leafletsOn, shadeMs: shade?.ms ?? 0, barkTris: B.tris, leafTris: Lf.tris, tris: B.tris + Lf.tris, verts: B.count + Lf.count } }, 'skel', { value: skel });   /* skel: not enumerable (a worker message stays as it was), read by tree-parts/frames.js */
}
/** the cluster centres of a crown's leaf sites (Poisson thinning, the outer shell first) and each site's centre (st.cl, -1 for none): [{ p, out, r }] */
function clusterSites(sites, crown, rc, rng) {
  const rn = (p) => Math.hypot((p[0] - crown.c[0]) / crown.rx, (p[1] - crown.c[1]) / crown.ry, (p[2] - crown.c[2]) / crown.rz), C = [];
  // two hash grids of the centres with numeric keys: spacing (cell 1.6 rc) and reach (cell 2.2 rc), each searched over its 27 neighbouring cells
  const gridOf = (cell) => ({ cell, m: new Map(), key: (x, y, z) => ((Math.floor(x / cell) + 4096) * 8192 + (Math.floor(y / cell) + 4096)) * 8192 + (Math.floor(z / cell) + 4096) });
  const add2 = (G, j) => { const p = C[j].p, k = G.key(p[0], p[1], p[2]); let a = G.m.get(k); if (!a) G.m.set(k, a = []); a.push(j); };
  const each = (G, p, f) => { const c = G.cell; for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) { const a = G.m.get(G.key(p[0] + x * c, p[1] + y * c, p[2] + z * c)); if (a) for (const j of a) f(j); } };
  const S = gridOf(rc * 1.45), A = gridOf(rc * 2.2), sp2 = (rc * 1.45) ** 2, reach2 = (rc * 2.2) ** 2;
  const order = sites.map((s, i) => [rn(s.p) + rng() * 0.45, i]).sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) {
    const p = sites[i].p; let ok = true; each(S, p, (j) => { if (ok) { const q = C[j].p, d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2; if (d < sp2) ok = false; } }); if (!ok) continue;
    const g = [(p[0] - crown.c[0]) / (crown.rx * crown.rx), (p[1] - crown.c[1]) / (crown.ry * crown.ry) + 0.25 / crown.ry, (p[2] - crown.c[2]) / (crown.rz * crown.rz)];
    C.push({ p, out: norm(g), r: rc * (0.8 + 0.4 * rng()), n: 0 }); add2(S, C.length - 1); add2(A, C.length - 1);
  }
  for (const s of sites) { let best = -1, bd = reach2; const p = s.p; each(A, p, (j) => { const q = C[j].p, d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2; if (d < bd) { bd = d; best = j; } }); s.cl = best; if (best >= 0) C[best].n++; }
  for (const s of sites) if (s.cl >= 0 && C[s.cl].n < 4) s.cl = -1;   // a lone leaf or three stay where they grew
  return C;
}
/*
 * CROWN SHADE: the sky each leaf card and bark vertex sees through the crown's own leaves, from the leaf area on a grid
 * (Beer-Lambert, G = 0.5, 10 directions over the upper hemisphere and the horizon). depth 0 keeps the crown ellipsoid's ao, 1 the full occlusion, 2 darker still; written into the ao
 * attribute (aWind.z) the card and bark materials read (and the impostor bake with them). -> { ms }
 */
function crownShade(leaf, bark, depth) {
  const t0 = performance.now(), Pp = leaf.p, W = leaf.w, nC = Math.floor(leaf.nv / 4); if (nC < 8) return { ms: 0 };
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let i = 0; i < Pp.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], Pp[i + k]); mx[k] = Math.max(mx[k], Pp[i + k]); }
  const n = 24, size = Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) / n + 1e-4, G = new Float32Array(n * n * n), cellOf = (x, y, z) => { const i = Math.floor((x - mn[0]) / size), j = Math.floor((y - mn[1]) / size), k = Math.floor((z - mn[2]) / size); return i < 0 || j < 0 || k < 0 || i >= n || j >= n || k >= n ? -1 : (j * n + k) * n + i; };
  const ctr = new Float32Array(nC * 3);
  for (let c = 0; c < nC; c++) {
    const v = c * 12, ax = Pp[v + 3] - Pp[v], ay = Pp[v + 4] - Pp[v + 1], az = Pp[v + 5] - Pp[v + 2], bx = Pp[v + 6] - Pp[v], by = Pp[v + 7] - Pp[v + 1], bz = Pp[v + 8] - Pp[v + 2];
    const area = Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) * 0.55, x = (Pp[v] + Pp[v + 9]) / 2, y = (Pp[v + 1] + Pp[v + 10]) / 2, z = (Pp[v + 2] + Pp[v + 11]) / 2;
    ctr[c * 3] = x; ctr[c * 3 + 1] = y; ctr[c * 3 + 2] = z; const g = cellOf(x, y, z); if (g >= 0) G[g] += area;
  }
  const kV = 0.5 / (size * size);   // optical depth per cell crossed: G x leaf area / cell volume x the step (one cell)
  const DIRS = [[0, 1, 0, 1.4]]; for (let a = 0; a < 6; a++) DIRS.push([Math.cos(a * 1.047) * 0.71, 0.71, Math.sin(a * 1.047) * 0.71, 1]); for (let a = 0; a < 3; a++) DIRS.push([Math.cos(a * 2.094 + 0.5) * 0.98, 0.17, Math.sin(a * 2.094 + 0.5) * 0.98, 0.6]);
  const wSum = DIRS.reduce((s, d) => s + d[3], 0), visAt = (x, y, z) => { let acc = 0; for (const d of DIRS) { let tau = 0; for (let s = 1; s < n * 1.75; s++) { const g = cellOf(x + d[0] * size * s, y + d[1] * size * s, z + d[2] * size * s); if (g < 0) break; tau += G[g] * kV; if (tau > 6) break; } acc += d[3] * Math.exp(-tau); } return acc / wSum; };
  // the sky seen from the lattice's corners, worked out once each as they are asked for and blended between them (every card and bark ring in a cell shares its eight corners)
  const n1 = n + 1, LAT = new Float32Array(n1 * n1 * n1).fill(-1), corner = (i, j, k) => { const q = (j * n1 + k) * n1 + i; if (LAT[q] < 0) LAT[q] = visAt(mn[0] + i * size, mn[1] + j * size, mn[2] + k * size); return LAT[q]; };
  const vis = (x, y, z) => { const fx = clamp((x - mn[0]) / size, 0, n - 1e-3), fy = clamp((y - mn[1]) / size, 0, n - 1e-3), fz = clamp((z - mn[2]) / size, 0, n - 1e-3), i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz), u = fx - i, v = fy - j, w = fz - k;
    const a = corner(i, j, k) * (1 - u) + corner(i + 1, j, k) * u, b = corner(i, j + 1, k) * (1 - u) + corner(i + 1, j + 1, k) * u, c = corner(i, j, k + 1) * (1 - u) + corner(i + 1, j, k + 1) * u, d = corner(i, j + 1, k + 1) * (1 - u) + corner(i + 1, j + 1, k + 1) * u;
    return (a * (1 - v) + b * v) * (1 - w) + (c * (1 - v) + d * v) * w; };
  const d1 = Math.min(1, depth);
  // the outermost leaves see the open sky: the sky each card sees over the 95th percentile of the crown's, so the rim reaches 1
  const SV = new Float32Array(nC); for (let c = 0; c < nC; c++) SV[c] = vis(ctr[c * 3], ctr[c * 3 + 1], ctr[c * 3 + 2]);
  const svTop = Math.max(0.2, Float32Array.from(SV).sort()[Math.floor(nC * 0.95)]);
  for (let c = 0; c < nC; c++) { const sv = 0.3 + 0.7 * Math.min(1, SV[c] / svTop); for (let k = 0; k < 4; k++) { const i = (c * 4 + k) * 4 + 2; W[i] = Math.pow(W[i], 1 - 0.5 * d1) * Math.pow(sv, depth); } }
  if (bark) { const BP = bark.p, BW = bark.w; for (let v = 0; v < bark.nv; v++) { const sv = 0.3 + 0.7 * vis(BP[v * 3], BP[v * 3 + 1], BP[v * 3 + 2]); BW[v * 4 + 2] *= 1 - d1 + d1 * Math.pow(sv, depth); } }
  return { ms: performance.now() - t0 };
}
const lookupFamily = (name) => { const sid = shapeId(name); return FAMILY_BY_ID(sid); };
import { SHAPES } from './shapes.js';
const FAMILY_BY_ID = (id) => ['simple', 'palmate', 'needles', 'compound', 'blossom', 'sphere', 'head'][SHAPES[id]?.family ?? 0];

// ------------------------------------------------------------------------------------------------ palms
function buildPalm(P, seed, o, rng, rngL, LV = null) {
  const q = o.q ?? 1, H = P.height * (1 + (rng() * 2 - 1) * (P.heightV ?? 0)), fr = P.fronds, bark = new MeshBuilder(false), leaf = new MeshBuilder(true);
  const trunkR = H * P.ratio, segs = 18, lean = (rng() - 0.5) * 0.16, az = rng() * TAU, pts = [];
  for (let i = 0; i <= segs; i++) {
    const z = i / segs, bow = Math.sin(z * Math.PI) * lean * H * 0.5, rad = trunkR * (1 + (P.flare ?? 0) * Math.pow(1 - z, 6) * 2.5) * (1 - 0.18 * z) * (1 + 0.5 * Math.pow(smooth(0.93, 1, z), 1) * (fr.fan ? 0.1 : 0.6));
    pts.push([Math.cos(az) * bow + Math.sin(i * 1.3) * 0.015 * H * 0.1, z * H, Math.sin(az) * bow, rad]);
  }
  if (LV) { const l = Math.tan(LV.lean) * H; for (const p of pts) { const t = p[1] / H, k = l * (2 * t - t * t); p[0] += LV.dir[0] * k; p[2] += LV.dir[1] * k; } }   /* the stem leans down the wind and straightens under its crown */
  const top = pts[segs], crown = { c: [top[0], top[1] - fr.length * 0.2, top[2]], rx: fr.length * 1.05, ry: fr.length * 0.6, rz: fr.length * 1.05 }, BK = barkId(P.bark.kind);
  addTube(bark, refine(pts), { sides: q < 0.6 ? 9 : 14, kind: BK, tint: srgb(P.bark.color), H, crown, noAO: true, ground: true, cap: true });
  const cA = srgb(fr.color), cB = srgb(fr.color2), sid = shapeId(fr.shape), fam = FAMILY[FAMILY_BY_ID(sid)], n = Math.round(fr.count * clamp(q, 0.5, 1.2)), dead = srgb('#7a6a3a');
  for (let i = 0; i < n + Math.round(n * (fr.skirt ?? 0)); i++) {
    const isDead = i >= n, k = isDead ? (i - n) / Math.max(1, Math.round(n * fr.skirt)) : i / n, az2 = i * 2.39996 + rng() * 0.3;
    const tilt = isDead ? (125 + rng() * 30) * RAD : (lerp(fr.tilt - 38, fr.tilt + 52, k) + (rng() - 0.5) * 12) * RAD;          // from the vertical: young fronds stand up, old ones hang
    const len = fr.length * (0.85 + 0.3 * rng()) * (isDead ? 0.8 : 1) * (1 - 0.18 * (1 - k) * (isDead ? 0 : 1)), base = [top[0], top[1] - (isDead ? 0.25 + 0.7 * k * (fr.fan ? 1.8 : 0.8) : 0.1 * (1 - k)), top[2]];
    const hdir = [Math.cos(az2), 0, Math.sin(az2)], ah = [-Math.sin(az2), 0, Math.cos(az2)];
    let d = norm(add(mul(UP, Math.cos(tilt)), mul(hdir, Math.sin(tilt)))), cur = base.slice(); const spine = [cur.slice()], dirs = [d];
    const nseg = fr.fan ? 5 : 9;
    for (let s = 1; s <= nseg; s++) { const t = s / nseg; d = norm([d[0], d[1] - (fr.droop ?? 0.8) * 0.22 * t * (isDead ? 1.4 : 1) / (nseg / 5), d[2]]); cur = add(cur, mul(d, (fr.fan ? fr.petiole : len) / nseg)); spine.push(cur.slice()); dirs.push(d); }
    const hk = rngL() * 0.999, ph = rngL() * TAU, amp = 0.55 + 0.4 * rngL(), col = jitterCol(rngL, isDead ? dead : cA, isDead ? dead : cB, rngL(), 0.1), aut = -1;
    if (fr.fan) {                                                                                      // petiole = a green stem, the blade a palmate card on a curved grid
      addTube(bark, spine.map((p, j) => [p[0], p[1], p[2], 0.016 * (1 - 0.35 * j / nseg)]), { sides: 5, kind: barkId('stem'), tint: [1.05, 0.95, 0.7], H, crown, noAO: true, cap: true });
      const end = spine[nseg], dd = dirs[nseg], R = fr.length * (0.8 + 0.4 * rngL()), bdir = norm([dd[0], Math.max(dd[1], -0.2) * 0.6 + 0.35, dd[2]]), acr = norm(cross(bdir, UP).map((v) => v + 1e-5)), nrm = cross(acr, bdir);
      addGridCard(leaf, { nu: 5, nv: 5, H: end, cr: crown, col, Hmax: H, phase: ph, aut, hk, amp, flutter: 0.05, code: cardCode(FAMILY.palmate, CAT.foliage, sid),
        fn: (u, v) => { const cy = 0.38, x = u * R, y = (v - cy) * R, rr = Math.hypot(u, v - cy), fold = 0.5 * rr * rr; return add(add(end, add(mul(acr, x), mul(bdir, (y + cy * R * 0.9)))), mul(UP, -fold * R * (isDead ? 1.1 : 0.7))); },
        normalFn: () => nrm });
    } else {                                                                                            // pinnate frond: a strip of cards along the arching rachis, wider in the middle, with a shallow V fold
      addTube(bark, spine.map((p, j) => [p[0], p[1], p[2], 0.022 * (1 - 0.8 * j / nseg)]), { sides: 4, kind: barkId('stem'), tint: [1.0, 0.9, 0.6], H, crown, noAO: true, cap: true });
      const ns = nseg;
      for (let s = 0; s < ns; s++) {
        const t0 = s / ns, t1 = (s + 1) / ns, w0 = fr.width * Math.sin(Math.PI * Math.pow(t0 * 0.92 + 0.05, 0.75)) * 0.9 + 0.05, w1 = fr.width * Math.sin(Math.PI * Math.pow(t1 * 0.92 + 0.05, 0.75)) * 0.9 + 0.05;
        const p0 = spine[s], p1 = spine[s + 1], nr = norm(cross(ah, dirs[s]).map((v, j) => v + (j === 1 ? 0.3 : 0))), fold = 0.22;
        const base4 = leaf.nv, corner = (p, w, side, vv) => { const pos = add(add(p, mul(ah, side * w)), mul(UP, w * fold * -0 + w * fold)); return { pos, vv }; };
        for (const [p, w, vv] of [[p0, w0, t0], [p1, w1, t1]]) for (const side of [-1, 1]) {
          const cp = corner(p, w, side, vv).pos, rn = Math.hypot((cp[0] - crown.c[0]) / crown.rx, (cp[1] - crown.c[1]) / crown.ry, (cp[2] - crown.c[2]) / crown.rz), nn = norm(add(nr, mul(UP, 0.6)));
          leaf.v(cp[0], cp[1], cp[2], nn[0], nn[1], nn[2], side, vv, cardCode(fam, CAT.foliage, sid), ph, swayOf(cp[1], H), 0.04, clamp(0.5 + 0.5 * rn, 0.5, 1), aut, p[0], p[1], p[2], hk, col[0], col[1], col[2], amp);
        }
        leaf.tri(base4, base4 + 1, base4 + 2); leaf.tri(base4 + 1, base4 + 3, base4 + 2);
      }
    }
  }
  if (P.fruit?.cluster) {                                                                              // a bunch of dates on a stalk under the crown
    const cf = srgb(P.fruit.color); for (let b = 0; b < 3; b++) { const a = rng() * TAU, bp = [top[0] + Math.cos(a) * 0.5, top[1] - 0.6, top[2] + Math.sin(a) * 0.5];
      for (let k = 0; k < P.fruit.cluster * 0.4; k++) { const p0 = [bp[0] + (rng() - 0.5) * 0.4, bp[1] - rng() * 0.8, bp[2] + (rng() - 0.5) * 0.4], sz = P.fruit.size, e = rngL();
        for (let c = 0; c < 2; c++) { const ang = c * Math.PI / 2, aa = [Math.cos(ang), 0, Math.sin(ang)]; addCard(leaf, { H: p0, a: aa, b: UP, hw: sz, L: sz * 2.2, n: [-Math.sin(ang), 0, Math.cos(ang)], code: cardCode(FAMILY.sphere, CAT.fruit, shapeId('fruit')), cr: crown, col: jitterCol(rngL, cf, cf, e, 0.1), Hmax: H, phase: e * TAU, aut: -1, hk: e * 0.999, amp: 0.5, flutter: 0.01, round: 0.1, cup: 0, v0: -0.5, v1: 0.5, noAO: true }); } } }
  }
  const B = bark.finish(), Lf = leaf.finish();
  return { bark: B, leaf: Lf, height: H, crown, radius: fr.length * 1.0, trunkR, stats: { stems: 1, cards: 0, barkTris: B.tris, leafTris: Lf.tris, tris: B.tris + Lf.tris, verts: B.count + Lf.count } };
}
export { randUnit, addCard, addGridCard, addTube, refine, jitterCol, leafFrame };
void smooth;
