// Arranged bouquets: a florist's arrangement as a recipe (recipe id 'botany-arrangement'), not the floating bouquet creature (recipes/bouquet.js).
//   buildArrangement(style, seed, o) -> the flowers as one model { leaf, petal, vase: { shape, profile, material, color, water } } (the vase itself is a separate mesh: flowerfield.js arrangement())
// How a florist builds one, and what this does:
//   stems     every stem starts low in the vase on the side AWAY from where its head goes, so all of them cross at the neck (the spiral hand-tie); below the water line they show through clear glass
//   focal     the large flowers sit at different heights in a loose dome (never a flat lid), one or two set deeper, one higher; buds and half-open heads among them
//   fillers   baby's breath clouds, eucalyptus rounds, fern fronds, grass seed heads fill between the focal heads
//   trailing  ivy runs over the rim and down the side
// Styles: garden (a loose garden bouquet), ikebana (one stem, a line and a low leaf group in a shallow bowl, asymmetric, empty space), peony (lush, a clear glass cylinder),
// wildflower-jar (a mason jar of meadow flowers and grasses), bucket (a florist's zinc bucket of one species), window-box (a trough of geraniums with trailing ivy).
import { mulberry, hashSeed, TAU, GOLDEN, clamp, lerp, norm, cross, add, sub, mul, perp, rot, hex, mix3, catmull } from './math.js';
import { BLOOMS, HEADS, KIT, MIXES } from './blooms.js';
import { definePetal } from './petals.js';
import { defineShape, FAMILY } from './shapes.js';
import { KIND } from './petals.js';

const { makeCtx, frame, radial, rod, ball, floret, blade, finish, jit, srgb } = KIT;
const UP = [0, 1, 0];
defineShape('fl-round', { w: 0.98, peak: 0.5, b1: 0.5, b2: 0.55, veinCount: 5, veinStr: 0.12, vein: '#c8d4c8', tip: '#9ab0a8', tipMix: 0.2, under: '#b8c8c0', underMix: 0.5 });
defineShape('fl-grass', { w: 0.9, peak: 0.25, b1: 0.35, b2: 1.8, veinCount: 0, tip: '#c0b878', tipMix: 0.35, under: '#a8b890', underMix: 0.3 });
definePetal('spikelet', { veinN: 0, trans: 0, sheen: 0.15, rough: 0.6 });   /* blooms.js says this row first, with the same numbers, so the new shapes' rows after it keep one order whichever file loads */

/** vase shapes: an outer profile [r, h] (m) from the foot to the rim; the inside follows at the wall thickness. material = a materials-library id */
export const VASES = {
  urn: { profile: [[0.05, 0], [0.068, 0.02], [0.082, 0.08], [0.074, 0.15], [0.05, 0.2], [0.046, 0.215], [0.058, 0.235]], wall: 0.006, material: 'ceramic-glaze', color: '#e4ddd0', neck: 0.205 },
  cylinder: { profile: [[0.06, 0], [0.062, 0.004], [0.062, 0.26]], wall: 0.004, material: 'glass-clear', color: '#ffffff', neck: 0.24, water: 0.17 },
  bowl: { profile: [[0.1, 0], [0.13, 0.012], [0.15, 0.045], [0.152, 0.06]], wall: 0.008, material: 'black-marble', color: '#2a2a2a', neck: 0.04, water: 0.045, kenzan: true },
  jar: { profile: [[0.046, 0], [0.05, 0.006], [0.05, 0.11], [0.044, 0.122], [0.044, 0.138], [0.046, 0.14]], wall: 0.003, material: 'glass-clear', color: '#f4fbf8', neck: 0.13, water: 0.09 },
  bucket: { profile: [[0.1, 0], [0.104, 0.01], [0.13, 0.27], [0.136, 0.275], [0.134, 0.282]], wall: 0.002, material: 'plastic-matte', color: '#a3a9ab', neck: 0.26, water: 0.12 },   // galvanised zinc reads right as a matte grey anywhere; pass vase: 'aluminium-matte' where the scene has an environment map
  trough: { box: [0.9, 0.17, 0.2], wall: 0.012, material: 'terracotta', color: '#b4623a', neck: 0.15 },
};
/** the styles: focal mix, fillers, trailing, the vase, the number of stems, the height of the arrangement above the vase neck (m) and how wide it opens */
export const ARRANGEMENT_STYLES = {
  garden: { label: 'Garden bouquet', vase: 'urn', focal: { rose: 3, peony: 2, cosmos: 2, tulip: 1, daisy: 1.2 }, fillers: { babysbreath: 3, eucalyptus: 3, fern: 1 }, trailing: 2, stems: 13, height: 0.36, open: 0.62, note: 'A loose garden bouquet: roses, peonies and cosmos at different heights, baby\'s breath and eucalyptus, ivy over the rim.' },
  ikebana: { label: 'Ikebana', vase: 'bowl', focal: { peony: 1, tulip: 1, allium: 1, cosmos: 1 }, single: true, fillers: {}, trailing: 0, stems: 1, height: 0.42, open: 0.3, note: 'One stem, a line and a low leaf group in a shallow bowl: asymmetric, mostly empty space.' },
  peony: { label: 'Peonies', vase: 'cylinder', focal: { peony: 1 }, fillers: { eucalyptus: 2 }, trailing: 0, stems: 9, height: 0.26, open: 0.55, buds: 0.25, note: 'A lush armful of peonies, open and in bud, in a clear glass cylinder.' },
  'wildflower-jar': { label: 'Wildflowers in a jar', vase: 'jar', focal: { cornflower: 2, daisy: 3, poppy: 1.5, buttercup: 2, 'cow-parsley': 1.5, 'forget-me-not': 1, clover: 0.8 }, fillers: { grass: 4 }, trailing: 0, stems: 16, height: 0.24, open: 0.85, note: 'Meadow flowers and grasses, loose and airy, in a mason jar.' },
  bucket: { label: 'Florist\'s bucket', vase: 'bucket', focal: { tulip: 1 }, fillers: {}, trailing: 0, stems: 22, height: 0.3, open: 0.32, upright: true, note: 'A zinc bucket of one flower, upright and dense, outside a florist.' },
  composed: { label: 'Composed bouquet', vase: 'cylinder', composed: true, spikes: { foxglove: 1.6, lupin: 0.5, muscari: 0.6 }, discs: { gerbera: 1.2, rose: 1, peony: 0.8, cosmos: 1, lily: 0.7, radiosa: 0.5 }, sprays: { babysbreath: 1 }, family: '#b8408e', accent: '#f29a1c', counts: { spikes: 3, discs: 7, sprays: 7, threads: 9 }, height: 0.42, open: 0.72, note: 'A florist\'s composition: spikes tallest at the back, discs in the middle, sprays and fine threads on the outside, odd numbers, one colour family and one opposite colour.' },
  'window-box': { label: 'Window box', vase: 'trough', focal: { geranium: 1 }, fillers: {}, trailing: 4, stems: 0, plants: 5, height: 0.25, open: 0.4, note: 'A trough of geraniums with trailing ivy over the front lip.' },
};
export const ARRANGEMENT_ORDER = Object.keys(ARRANGEMENT_STYLES);

const pickW = (rng, m) => { const k = Object.keys(m).filter((n) => BLOOMS[n] || ['babysbreath', 'eucalyptus', 'fern', 'grass'].includes(n)), w = k.map((n) => m[n]), t = w.reduce((a, b) => a + b, 0); let a = rng() * t; for (let i = 0; i < k.length; i++) { a -= w[i]; if (a < 0) return k[i]; } return k[0]; };
/** a stem through the vase: from low on the far side, through the neck point, out to the head (Catmull-Rom through four points) */
function stemThrough(ctx, foot, neck, out, head, r, col) {
  const P = [foot, neck, out, head], pts = []; const n = ctx.cheap ? 5 : 12;
  for (let i = 0; i <= n; i++) { const t = i / n, p = catmull(P, t); pts.push([p[0], p[1], p[2], r * (1 - 0.3 * t)]); }
  rod(ctx, pts, col, { sides: ctx.cheap ? 3 : 4, cap: false }); return pts;
}
// ---- fillers
function babysBreath(ctx, base, dir, len, rng) {
  const sc = srgb('#7a8a5a'), wc = srgb('#f6f6ee'), lvls = ctx.cheap ? 2 : 3;
  const grow = (p, d, L, lv) => { const end = add(p, mul(d, L)); rod(ctx, [[p[0], p[1], p[2], 0.0009 * (lvls - lv + 1) * 0.5], [end[0], end[1], end[2], 0.0005]], sc, { sides: 3, cap: false });
    if (lv >= lvls) { const m = ctx.cheap ? 3 : 7; for (let k = 0; k < m; k++) { const dd = norm(add(d, mul([rng() - 0.5, rng() - 0.3, rng() - 0.5], 1.6))), fp = add(end, mul(dd, 0.012 + 0.01 * rng())); rod(ctx, [[end[0], end[1], end[2], 0.0003], [fp[0], fp[1], fp[2], 0.00025]], sc, { sides: 3, cap: false }); floret(ctx, fp, dd, 0.0028 * (0.8 + 0.4 * rng()), 'gypsophila', jit(ctx.rl, wc, 0.04), { delay: rng() * 0.5, cup: 0.6 }); } return; }
    const nb = 3; for (let k = 0; k < nb; k++) grow(end, norm(add(d, mul(rot(perp(d), d, k * 2.1 + rng()), 0.7))), L * 0.55, lv + 1); };
  grow(base, dir, len * 0.45, 1);
}
function eucalyptus(ctx, base, dir, len, rng) {
  const pts = [], n = 8, sc = srgb('#8a6a5a'), lc = srgb('#8fa69c'); let p = base, d = dir;
  for (let i = 0; i <= n; i++) { pts.push([p[0], p[1], p[2], 0.0016 * (1 - 0.5 * i / n)]); d = norm(add(d, [0, -0.06, 0])); p = add(p, mul(d, len / n)); }
  rod(ctx, pts, sc, { sides: 3 });
  for (let i = 2; i <= n; i++) { const q = pts[i], t = i / n, s = 0.04 * (1 - 0.55 * t), side = norm(cross(d, UP)); for (const sg of [1, -1]) { const ld = norm(add(add(mul(side, sg), mul(d, 0.4)), [0, 0.15, 0])); blade(ctx, q.slice(0, 3), ld, s, s * 0.5, 'fl-round', lc, { arch: 0.15, fold: 0.05, twist: (rng() - 0.5) * 0.6, swayK: 0.5 }); } }
}
function fern(ctx, base, dir, len, rng) { blade(ctx, base, dir, len, len * 0.32, 'fern', jit(ctx.rl, srgb('#4f7a34'), 0.08), { arch: 0.9 + 0.3 * rng(), fold: 0.15, swayK: 0.6 }); }
function grass(ctx, base, dir, len, rng) {
  const pts = [], n = 6, sc = srgb('#a8a070'); let p = base, d = dir; for (let i = 0; i <= n; i++) { pts.push([p[0], p[1], p[2], 0.0008]); d = norm(add(d, [0.02 * (rng() - 0.5), -0.03, 0])); p = add(p, mul(d, len / n)); }
  rod(ctx, pts, sc, { sides: 3 }); const top = pts[n];
  for (let k = 0; k < (ctx.cheap ? 3 : 9); k++) { const t = 0.75 + 0.25 * k / 9, a = pts[Math.min(n, Math.round(t * n))], sd = norm(add(d, mul(rot(perp(d), d, k * 2.4), 0.4))); ball(ctx, add(a.slice(0, 3), mul(sd, 0.004)), 0.0022, jit(ctx.rl, srgb('#c8bc80'), 0.08), { kind: KIND.static, U: sd, stretch: 2.2 }); }
  void top;
}
const FILLERS = { babysbreath: babysBreath, eucalyptus, fern, grass };
function ivyTrail(ctx, rim, out, len, rng) {
  const pts = [], n = ctx.cheap ? 4 : 9, sc = srgb('#5a4a3a'), lc = srgb('#2f5a2a'); let p = rim, d = norm(add(out, [0, 0.4, 0]));
  for (let i = 0; i <= n; i++) { pts.push([p[0], p[1], p[2], 0.0012]); d = norm(add(d, [0, -0.35, 0])); p = add(p, mul(d, len / n)); }
  rod(ctx, pts, sc, { sides: 3 });
  for (let i = 1; i <= n; i++) { const q = pts[i], sg = i % 2 ? 1 : -1, side = norm(cross(d, UP)), ld = norm(add(add(out, mul(side, sg * 0.8)), [0, 0.1, 0])); blade(ctx, q.slice(0, 3), ld, 0.03 * (1 - 0.4 * i / n), 0.015, 'ivy', jit(ctx.rl, lc, 0.1), { arch: 0.2, swayK: 0.5 }); }
}

/** the flowers of an arrangement as one model; o = { species (bucket, ikebana, window-box), colors: { rose: '#hex' }, stems, length (window box), q, lod } */
export function buildArrangement(styleName = 'garden', seed = 1, o = {}) {
  const st = ARRANGEMENT_STYLES[styleName] ?? ARRANGEMENT_STYLES.garden, V = VASES[o.vaseShape ?? st.vase], spec = { label: 'Arrangement ' + styleName, height: st.height, stemR: 0.0026, sway: 0.18, stem: '#5a7a3a', leaves: { color: '#3f6a32' } };
  const ctx = makeCtx(spec, seed, o), rng = mulberry(hashSeed('arr:' + styleName, seed)), neckY = V.neck, focalMix = o.species ? { [o.species]: 1 } : o.mix ? (typeof o.mix === 'string' ? MIXES[o.mix] ?? st.focal : o.mix) : st.focal;
  { const sw0 = ctx.sw; ctx.sw = (y) => sw0(Math.max(0, y - neckY)); }
  const vase = { shape: o.vaseShape ?? st.vase, ...V };
  if (st.vase === 'trough') {   // a window box: plants along the trough, ivy over the front lip
    const L = o.length ?? V.box[0], np = Math.max(2, Math.round((st.plants ?? 5) * L / 0.9)), name = o.species ?? 'geranium';
    vase.box = [L, V.box[1], V.box[2]];
    for (let i = 0; i < np; i++) { const x = -L / 2 + L * (i + 0.5) / np + (rng() - 0.5) * 0.04, base = [x, neckY, (rng() - 0.5) * 0.04], m = buildFlowerInto(ctx, name, base, rng); void m; }
    for (let i = 0; i < (st.trailing ?? 0); i++) { const x = -L / 2 + L * (i + 0.5) / st.trailing; ivyTrail(ctx, [x + (rng() - 0.5) * 0.08, neckY + 0.01, V.box[2] / 2 - 0.01], [0, 0, 1], 0.18 + 0.2 * rng(), rng); }
    ctx.H = neckY + st.height; return { ...finish(ctx, { radius: L * 0.55 }), vase, style: styleName };
  }
  const n = o.stems ?? (ctx.cheap ? Math.ceil(st.stems * 0.5) : st.stems), rIn = V.profile ? V.profile[Math.max(1, V.profile.length - 2)][0] * 0.7 : 0.05, neck = [0, neckY, 0];
  if (st.composed) return composedBouquet(ctx, st, V, vase, neckY, rIn, rng, o, styleName);
  if (st.single) {   // ikebana: shin (the tall flower, leaning), soe (a line: a bare curved twig with a few leaves), hikae (a low leaf group); set off-centre in the bowl on a hidden kenzan
    const name = o.species ?? pickW(rng, focalMix), S = BLOOMS[name], foot = [0.045, V.neck - 0.01, -0.02], lean = 0.25 + 0.15 * rng(), az = -0.6 + rng() * 0.4, H = st.height * (0.9 + 0.2 * rng());
    const head = [foot[0] + Math.sin(az) * Math.sin(lean) * H, foot[1] + Math.cos(lean) * H, foot[2] + Math.cos(az) * Math.sin(lean) * H], mid = add(lerpV(foot, head, 0.5), [0.02, 0, 0]);
    const pts = stemThrough(ctx, foot, add(foot, [0, 0.02, 0]), mid, head, Math.max(S.stemR, 0.0025), srgb(S.stem ?? '#5a7a3a'));
    HEADS[S.head.type](ctx, frame(head, norm(sub(pts[pts.length - 1], pts[pts.length - 3])), 0), S.head, { scale: 1.1, stalk: pts, color: o.colors?.[name] });
    const twig = [], tz = add(foot, [-0.012, 0, 0.01]); let p = tz, d = norm([-0.45, 1, 0.2]);
    for (let i = 0; i <= 10; i++) { twig.push([p[0], p[1], p[2], 0.0055 * (1 - 0.6 * i / 10)]); d = norm(rot(d, [0, 0, 1], 0.09)); p = add(p, mul(d, H * 0.085)); }
    rod(ctx, twig, srgb('#4a3a2c'), { sides: 4 });
    for (let k = 0; k < 7; k++) { const q = twig[3 + k]; blade(ctx, q.slice(0, 3), norm([-0.6 + rng() * 0.5, 0.3 + 0.2 * rng(), (k % 2 ? 0.5 : -0.5)]), 0.05 + 0.02 * rng(), 0.018, 'fl-lance', srgb('#4a6a32'), { arch: 0.35 }); }
    for (let k = 0; k < 3; k++) blade(ctx, add(foot, [0, 0.005, 0]), norm([0.6 + 0.3 * rng(), 0.35 + 0.2 * k, 0.4 * (rng() - 0.3)]), 0.11 + 0.04 * k, 0.03, k === 1 ? 'fl-strap' : 'fl-lance', srgb('#3f6a32'), { arch: 0.6, fold: 0.3 });
    ctx.H = neckY + st.height; return { ...finish(ctx, { radius: 0.2 }), vase, style: styleName };
  }
  // the dome of heads: points on a cap above the neck, jittered in height (some deeper, one higher), each head's stem crossing at the neck
  const heads = [];
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n, az = i * GOLDEN + rng() * 0.5, spread = st.upright ? 0.15 + 0.2 * Math.sqrt(k) : st.open * Math.sqrt(k), h = st.height * (st.upright ? 0.85 + 0.25 * rng() : (1 - 0.35 * k * k) * (0.82 + 0.3 * rng()) + (i === 1 ? 0.06 : 0));
    const dir = norm([Math.sin(spread) * Math.cos(az), Math.cos(spread), Math.sin(spread) * Math.sin(az)]), head = add(neck, mul(dir, h + 0.04)); heads.push({ head, dir, az });
  }
  const sorted = heads.sort((a, b) => a.head[1] - b.head[1]);
  sorted.forEach((hd, i) => {
    const name = pickW(rng, focalMix), S = BLOOMS[name], foot = [-Math.cos(hd.az) * rIn * (0.4 + 0.5 * rng()), 0.012, -Math.sin(hd.az) * rIn * (0.4 + 0.5 * rng())], nk = add(neck, [(rng() - 0.5) * rIn * 0.5, -0.01, (rng() - 0.5) * rIn * 0.5]), out = add(nk, mul(hd.dir, 0.06));
    const pts = stemThrough(ctx, foot, nk, out, hd.head, Math.max(S.stemR, 0.0024), srgb(S.stem ?? '#5a7a3a')), tan = norm(sub(pts[pts.length - 1], pts[pts.length - 3]));
    const bud = rng() < (st.buds ?? 0.12);
    HEADS[S.head.type](ctx, frame(hd.head, S.head.type === 'spike' || S.head.type === 'bells' ? UP : tan, ctx.sw(hd.head[1])), S.head, { scale: (st.upright ? 1 : 0.9 + 0.25 * rng()) * (styleName === 'peony' ? 1.12 : 1), bud, delay: rng() * 0.5, stalk: pts, color: o.colors?.[name] });
    if (!ctx.cheap && !st.upright && S.leaves.shape !== 'fern') { const a = pts[Math.round(pts.length * 0.62)], d = norm(add(hd.dir, [Math.cos(hd.az + 1.3) * 0.8, 0.1, Math.sin(hd.az + 1.3) * 0.8])); blade(ctx, a.slice(0, 3), d, 0.06 + 0.03 * rng(), 0.022, S.leaves.shape === 'fl-strap' ? 'fl-strap' : 'fl-lance', srgb(S.leaves.color), { arch: 0.5 }); }
    if (st.upright && !ctx.cheap && S.leaves.shape === 'fl-strap' && i % 2 === 0) { const a = pts[Math.round(pts.length * 0.45)]; blade(ctx, a.slice(0, 3), norm([Math.cos(hd.az), 1.6, Math.sin(hd.az)]), 0.16, 0.018, 'fl-strap', srgb(S.leaves.color), { arch: 0.5, fold: 0.3 }); }
  });
  const fillers = Object.keys(st.fillers ?? {}); if (fillers.length && !ctx.cheap) {
    const nf = Math.round(Object.values(st.fillers).reduce((a, b) => a + b, 0) * 1.4);
    for (let i = 0; i < nf; i++) { const f = pickW(rng, st.fillers), az = rng() * TAU, spread = st.open * (0.55 + 0.5 * rng()), dir = norm([Math.sin(spread) * Math.cos(az), Math.cos(spread), Math.sin(spread) * Math.sin(az)]), len = st.height * (f === 'fern' ? 0.9 : f === 'grass' ? 1.15 : 0.95) * (0.8 + 0.3 * rng());
      const foot = [-Math.cos(az) * rIn * 0.6, 0.012, -Math.sin(az) * rIn * 0.6], base = add(neck, mul(dir, 0.05));
      if (f !== 'fern') rod(ctx, [[foot[0], foot[1], foot[2], 0.0015], [neck[0], neck[1], neck[2], 0.0015], [base[0], base[1], base[2], 0.0013]], srgb('#6a7a50'), { sides: 3, cap: false });
      FILLERS[f](ctx, base, dir, len, rng); }
  }
  for (let i = 0; i < (st.trailing ?? 0); i++) { const az = rng() * TAU, rim = V.profile[V.profile.length - 1], out = [Math.cos(az), 0, Math.sin(az)]; ivyTrail(ctx, [out[0] * rim[0] * 0.9, rim[1] + 0.005, out[2] * rim[0] * 0.9], out, 0.16 + 0.12 * rng(), rng); }
  ctx.H = neckY + st.height; return { ...finish(ctx, { radius: 0.25 }), vase, style: styleName };
}
// ---- colour: one family (hue, saturation and lightness stepped round a base colour) and its opposite as the accent
const toHsl = ([r, g, b]) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn; if (d < 1e-6) return [0, 0, l]; const s = d / (1 - Math.abs(2 * l - 1)); let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [(h * 60 + 360) % 360, s, l]; };
const toHex = ([h, s, l]) => { const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2, k = Math.floor(((h % 360) + 360) % 360 / 60), [r, g, b] = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][k]; return '#' + [r, g, b].map((v) => Math.round(clamp(v + m, 0, 1) * 255).toString(16).padStart(2, '0')).join(''); };
/* a composed bouquet: spikes tallest near the back, discs in a loose dome in the middle, sprays and fine threads on the outside; odd numbers of each; one colour family plus one opposite */
function composedBouquet(ctx, st, V, vase, neckY, rIn, rng, o, styleName) {
  const C = st.counts, neck = [0, neckY, 0], fam = toHsl(hex(o.family ?? st.family)), acc = o.accent ? toHsl(hex(o.accent)) : st.accent ? toHsl(hex(st.accent)) : [(fam[0] + 180) % 360, fam[1], 0.55];
  const famCol = () => toHex([fam[0] + (rng() - 0.5) * 34, clamp(fam[1] * (0.8 + 0.4 * rng()), 0.15, 1), clamp(fam[2] + (rng() - 0.5) * 0.32, 0.32, 0.86)]), a0 = rng() * TAU, H = st.height;
  const pick = (m) => { const k = Object.keys(m).filter((n) => BLOOMS[n] || FILLERS[n]), t = k.reduce((s, n) => s + m[n], 0); let a = rng() * t; for (const n of k) { a -= m[n]; if (a < 0) return n; } return k[0]; };
  const stem = (dir, h, az, r, col) => { const head = add(neck, mul(dir, h)), foot = [-Math.cos(az) * rIn * (0.4 + 0.5 * rng()), 0.012, -Math.sin(az) * rIn * (0.4 + 0.5 * rng())], nk = add(neck, [(rng() - 0.5) * rIn * 0.5, -0.01, (rng() - 0.5) * rIn * 0.5]);
    return { head, pts: stemFromVase(ctx, foot, nk, add(nk, mul(dir, 0.06)), head, r, col, rIn * 1.15, neckY) }; };
  const dirAt = (spread, az) => norm([Math.sin(spread) * Math.cos(az), Math.cos(spread), Math.sin(spread) * Math.sin(az)]);
  // spikes: the tallest, close to upright, a little toward the back
  for (let i = 0; i < C.spikes; i++) { const name = pick(st.spikes), S = BLOOMS[name], az = -Math.PI / 2 + (i - (C.spikes - 1) / 2) * 0.75 + (rng() - 0.5) * 0.25, dir = dirAt(0.2 + 0.14 * rng(), az), s = stem(dir, H * (1.2 + 0.18 * rng()), az, Math.max(S.stemR, 0.0026), srgb(S.stem));
    HEADS[S.head.type](ctx, frame(s.head, [0, 1, 0], ctx.sw(s.head[1])), { ...S.head, from: 0.74 }, { scale: 0.85, stalk: s.pts, color: famCol(), delay: 0.1 * i }); }
  // discs: a loose dome in the middle, one of them in the opposite colour
  const accentAt = Math.floor(rng() * C.discs);
  for (let i = 0; i < C.discs; i++) { const name = pick(st.discs), S = BLOOMS[name], k = (i + 0.5) / C.discs, az = a0 + i * GOLDEN, spread = 0.12 + st.open * 0.75 * Math.sqrt(k), h = H * (0.88 - 0.25 * k * k) * (0.92 + 0.16 * rng()), dir = dirAt(spread, az), s = stem(dir, h + 0.04, az, Math.max(S.stemR, 0.0024), srgb(S.stem));
    const tan = norm(sub(s.pts[s.pts.length - 1], s.pts[s.pts.length - 3])), col = i === accentAt ? toHex([acc[0] + (rng() - 0.5) * 16, acc[1], acc[2]]) : famCol();
    HEADS[S.head.type](ctx, frame(s.head, tan, ctx.sw(s.head[1])), S.head, { scale: 0.92 + 0.2 * rng(), stalk: s.pts, color: col, delay: 0.15 + 0.4 * k });
    if (i % 2 === 0) { const a = s.pts[Math.round(s.pts.length * 0.6)], d = norm(add(dir, [Math.cos(az + 1.3) * 0.8, 0.1, Math.sin(az + 1.3) * 0.8])); blade(ctx, a.slice(0, 3), d, 0.07 + 0.03 * rng(), 0.024, 'fl-lance', srgb(S.leaves?.color ?? '#3f6a32'), { arch: 0.5 }); } }
  // sprays on the outside: airy fillers round the rim
  for (let i = 0; i < C.sprays; i++) { const f = pick(st.sprays), az = a0 + i * TAU / C.sprays + (rng() - 0.5) * 0.4, spread = st.open * (1.0 + 0.2 * rng()), dir = dirAt(spread, az), len = H * (0.78 + 0.2 * rng()), base = add(neck, mul(dir, 0.05)), foot = [-Math.cos(az) * rIn * 0.6, 0.012, -Math.sin(az) * rIn * 0.6];
    rod(ctx, [[foot[0], foot[1], foot[2], 0.0015], [neck[0], neck[1], neck[2], 0.0015], [base[0], base[1], base[2], 0.0013]], srgb('#6a7a50'), { sides: 3, cap: false }); FILLERS[f](ctx, base, dir, len, rng); }
  // fine threads beyond everything: long thin arcs with pale tips in the family colour (lit lines, threads.js)
  const tc0 = hex(toHex([fam[0], fam[1] * 0.8, 0.32])), tc1 = hex(toHex([fam[0], 0.35, 0.9]));
  for (let i = 0; i < (C.threads ?? 0); i++) { const az = a0 + i * TAU / C.threads + (rng() - 0.5) * 0.5, dir = dirAt(st.open * (1.05 + 0.25 * rng()), az), L = H * (1.05 + 0.3 * rng()), b = add(neck, mul(dir, 0.04)), pts = [];
    for (let k = 0; k <= 7; k++) { const t = k / 7; pts.push(add(add(b, mul(dir, L * t)), [0, -0.22 * L * t * t, 0])); }
    ctx.threads.push({ pts, r: 0.0006, c0: tc0, c1: tc1, delay: 0.5 + 0.3 * rng() }); }
  ctx.H = neckY + H * 1.4; return { ...finish(ctx, { radius: 0.32 }), vase, style: styleName };
}

/** a stem from inside the vase: straight from its foot to the neck (inside the glass), then a curve up to its head; nothing below the neck leaves the vase */
function stemFromVase(ctx, foot, nk, out, head, r, col, rMax, neckY) {
  const pts = []; for (let i = 0; i < 4; i++) { const t = i / 4; pts.push([foot[0] + (nk[0] - foot[0]) * t, foot[1] + (nk[1] - foot[1]) * t, foot[2] + (nk[2] - foot[2]) * t, r]); }
  const n2 = ctx.cheap ? 5 : 11; for (let i = 0; i <= n2; i++) { const t = i / n2, p = catmull([nk, out, head], t); pts.push([p[0], p[1], p[2], r * (1 - 0.3 * t)]); }
  for (const q of pts) if (q[1] < neckY + 0.005) { const rr = Math.hypot(q[0], q[2]); if (rr > rMax) { q[0] *= rMax / rr; q[2] *= rMax / rr; } }
  rod(ctx, pts, col, { sides: ctx.cheap ? 3 : 4, cap: false }); return pts;
}
const lerpV = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** a whole plant (window box) built into the same context at a base point */
function buildFlowerInto(ctx, name, base, rng) {
  const S = BLOOMS[name], h = S.head, ns = 2 + Math.floor(rng() * 2), sc = srgb(S.stem);
  for (let s = 0; s < ns; s++) { const az = rng() * TAU, lean = 0.2 + 0.25 * rng(), H = S.height * (0.55 + 0.25 * rng()), head = add(base, [Math.cos(az) * Math.sin(lean) * H, Math.cos(lean) * H, Math.sin(az) * Math.sin(lean) * H]);
    const pts = stemThrough(ctx, base, add(base, [0, H * 0.2, 0]), add(base, [Math.cos(az) * Math.sin(lean) * H * 0.5, H * 0.6, Math.sin(az) * Math.sin(lean) * H * 0.5]), head, S.stemR, sc);
    HEADS[h.type](ctx, frame(head, norm(sub(pts[pts.length - 1], pts[pts.length - 3])), ctx.sw(head[1])), h, { scale: 0.9 + 0.2 * rng(), delay: rng() * 0.5, stalk: pts }); }
  const L = S.leaves, lc = srgb(L.color);
  for (let i = 0; i < (ctx.cheap ? 4 : 16); i++) { const az = i * GOLDEN + rng(), d = norm([Math.cos(az), 0.35 + 0.3 * rng(), Math.sin(az)]), top = add(base, mul(norm(add(d, [0, 0.9, 0])), (L.petiole ?? 0.06) * (0.5 + 0.9 * rng())));
    rod(ctx, [[base[0], base[1], base[2], 0.0012], [top[0], top[1], top[2], 0.0009]], sc, { sides: 3, cap: false }); blade(ctx, top, norm(add(d, [0, 0.2, 0])), L.size * (0.8 + 0.4 * rng()), L.size * 0.4, L.shape, lc, { arch: 0.25 }); }
}

/** the recipe in the shape of the preset model: schema, defaults, validate, variant (seeded siblings: other stems, angles and heights) */
export const ARRANGEMENT_SCHEMA = {
  style: { type: 'string', enum: ARRANGEMENT_ORDER, default: 'garden', desc: 'Style', group: 'Shape', vary: 0 },
  species: { type: 'string', enum: ['', ...Object.keys(BLOOMS).filter((k) => !BLOOMS[k].hanging)], default: '', desc: 'One species (bucket, ikebana, window box); empty = the style\'s mix', group: 'Shape', vary: 0 },
  vase: { type: 'string', default: '', desc: 'Vase material (a materials-library id; empty = the style\'s)', group: 'Vase', vary: 0 },
  vaseColor: { type: 'color', default: '', desc: 'Vase colour (empty = the material\'s)', group: 'Vase' },
  stems: { type: 'integer', default: 0, min: 0, max: 40, desc: 'Stems (0 = the style\'s)', group: 'Shape', vary: 0.3 },
  scale: { type: 'number', default: 1, min: 0.5, max: 2, desc: 'Overall size', group: 'Shape', vary: 0.15 },
  seed: { type: 'integer', default: 1, min: 1, max: 99999, desc: 'Arrangement seed', group: 'Shape', vary: 0 },
};
export const arrangementDefaults = (style = 'garden') => ({ ...Object.fromEntries(Object.entries(ARRANGEMENT_SCHEMA).map(([k, d]) => [k, d.default])), style });
export function validateArrangement(p = {}) { const d = arrangementDefaults(p.style in ARRANGEMENT_STYLES ? p.style : 'garden'), out = { ...d }; for (const [k, s] of Object.entries(ARRANGEMENT_SCHEMA)) { let v = p[k] ?? d[k]; if (s.type === 'number' || s.type === 'integer') { v = Math.min(s.max, Math.max(s.min, +v || d[k])); if (s.type === 'integer') v = Math.round(v); } else if (s.enum && !s.enum.includes(v)) v = d[k]; out[k] = v; } return out; }
export const variantArrangement = (p, seed = 1) => ({ ...validateArrangement(p), seed: 1 + (hashSeed('arr', seed) % 99998) });
export const arrangementRecipe = { meta: { id: 'botany-arrangement', label: 'Arranged bouquet', tags: ['bouquet', 'arrangement', 'vase', 'flowers', 'florist', 'table', 'ikebana', 'peony', 'jar', 'bucket', 'window box', 'centrepiece'], note: 'A florist\'s arrangement in a vase: focal flowers at varied heights, fillers, trailing greenery.' },
  schema: ARRANGEMENT_SCHEMA, defaults: arrangementDefaults, validate: validateArrangement, variant: variantArrangement };
void clamp; void lerp; void hex; void mix3; void FAMILY; void radial;
