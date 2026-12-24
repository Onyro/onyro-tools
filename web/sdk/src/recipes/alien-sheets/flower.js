// alien-sheets/flower.js: THE ANEMONE FLOWER. A flower-anemone hybrid 6 to 20 m tall, 8 to 30 m across: a chunky porous coral-like mound, from its top a core of thick petal bases rising into 6 to 14 translucent ribbed ribbon petals that curl over at the tips, round a cluster of beaded inner tendrils. Deep magenta at the base, pink, peach at the tips; an orange-red porous base. Variations: tall (open), compact (closed bud), wide (splayed), asymmetric. Blocks (blocks.js): mound (cone), ribbon (each petal a curled cupped ribbed slab), sweep + beads (the tendrils).
import { livingLike } from '../../shading/living-skin.js'; import { roundRows } from '../../shading/look-rounds.js';   /* the living skin's four sliders */
import { mesh, mound, ribbon, sweep, beads, finish, rngOf, hex, mix3, sstep, clamp, lerp, curvShade, knobsOf, num, int, colr, TAU, V } from './blocks.js';

export const FLOWER_SCHEMA = {
  height: num(12, 6, 20, 'how tall it stands, ground to the top of the petals (m)', 'height'),
  diameter: num(16, 8, 30, 'how wide it spreads, petals included (m)', 'diameter'),
  petals: int(9, 5, 16, 'petals round the core', 'petal count'),
  petalWidth: num(0.15, 0.05, 0.25, 'petal width, as a share of the diameter', 'petal width'),
  open: num(0.3, 0, 1, 'how far the petals open out (0 a closed bud, 1 splayed)', 'openness'),
  curl: num(1.3, 0, 2, 'how far the petal tips curl over and down', 'curl'),
  cup: num(0.55, 0, 1, 'how hollow each petal is across', 'petal cup'),
  petalRibs: int(9, 0, 20, 'grooves along each petal', 'petal ribs'),
  ribDepth: num(0.05, 0, 0.15, 'how deep the petal grooves are', 'rib depth'),
  ruffle: num(0.25, 0, 1, 'how much the petal edges wave', 'edge ruffle'),
  edgeCurl: num(0.4, 0, 1, 'how far the petal edges roll back', 'edge roll'),
  twist: num(0.4, -1.5, 1.5, 'how far each petal turns along its length (radians)', 'petal twist'),
  asym: num(0.15, 0, 1, 'how much the petals differ in length, lean and turn', 'asymmetry'),
  layers: int(2, 1, 3, 'rings of petals (inner rings shorter and more upright)', 'petal rings'),
  tendrils: int(60, 0, 160, 'beaded tendrils in the centre', 'tendril count'),
  tendrilHeight: num(0.42, 0.15, 0.7, 'tendril height, as a share of the height', 'tendril height'),
  beadSize: num(2.2, 0, 4, 'the bead at each tendril tip, as a share of its radius', 'bead size'),
  moundHeight: num(0.36, 0.15, 0.6, 'how high the porous base rises, as a share of the height', 'base height'),
  moundWidth: num(0.6, 0.3, 0.9, 'how wide the base is, as a share of the diameter', 'base width'),
  moundLobes: int(3, 1, 6, 'masses the base is made of', 'base masses'),
  lumps: num(0.55, 0, 1, 'how chunky the base is', 'base lumps'),
  colBase: colr('#5c0a30', 'the petal bases and core (deep magenta)', 'petal base'),
  colPetal: colr('#d93f74', 'the petals (pink)', 'petal'),
  colTip: colr('#f7b58f', 'the petal tips and edges (peach)', 'petal tip'),
  colTendril: colr('#8f1a55', 'the tendrils', 'tendrils'),
  colBead: colr('#ff9aa8', 'the tendril beads', 'beads'),
  colMound: colr('#c63b22', 'the porous base (orange red)', 'base'),
  colMoundHi: colr('#e9873a', 'the base\'s lumps (ochre)', 'base lumps'),
  colValley: colr('#2e0414', 'deep in the folds and grooves', 'valleys'),
  curvShade: num(0.75, 0, 1, 'how strongly the surface bend shades it', 'curvature shading'),
  gloss: num(0.45, 0, 1, 'how glossy the petals are', 'gloss'),
  sheen: num(0.45, 0, 1, 'soft sheen at the silhouette', 'sheen'),
  ...roundRows('anemone flower', livingLike),
  through: num(1.6, 0, 3, 'light through the thin petals', 'light through'),
  throughBody: num(0, 0, 2, 'the body the light goes through: 0 a thin sheet, 1 a thick body, 2 a far wrap', 'light body'),
  pores: num(0.9, 0, 1, 'pores on the base', 'pores'),
  poreSize: num(0.18, 0.04, 0.5, 'pore size (m)', 'pore size'),
  striation: num(0.3, 0, 1, 'fine lines along the petals', 'striation'),
  glow: num(0.15, 0, 1, 'inner glow of the beads', 'inner glow'),
  sway: num(0, 0, 1, 'sway (0 = the still variation, the one meshlets and carpets draw)', 'sway'),
  seed: int(7, 1, 99999, 'seed', 'seed'),
};
export const FLOWER_DEFAULTS = Object.fromEntries(Object.entries(FLOWER_SCHEMA).map(([k, d]) => [k, d.default]));
export const FLOWER_PRESETS = {
  'Anemone flower': { knobs: {}, about: 'curled translucent petals round beaded tendrils on a porous mound' },
  'Tall (open)': { knobs: { height: 18, diameter: 15, open: 0.4, curl: 1.2, petals: 10, tendrilHeight: 0.5, moundHeight: 0.3, seed: 11 }, about: 'tall, the petals open and curling' },
  'Compact (closed)': { knobs: { height: 7, diameter: 8, open: 0, curl: 0.15, cup: 0.9, petals: 11, layers: 3, tendrils: 20, moundHeight: 0.3, petalWidth: 0.2, seed: 23 }, about: 'a closed young bud' },
  'Wide (splayed)': { knobs: { height: 9, diameter: 28, open: 1, curl: 0.8, petals: 12, petalWidth: 0.09, moundWidth: 0.5, seed: 5 }, about: 'low and wide, petals splayed out' },
  'Asymmetric': { knobs: { asym: 0.8, petals: 8, twist: 0.8, seed: 31 }, about: 'natural, uneven petals' },
  'Swaying': { knobs: { sway: 0.6 }, about: 'the moving variation (off meshlets; the still one is the default)' },
};
export const FLOWER_ROLES = { base: '#5c0a30', petal: '#d93f74', tip: '#f7b58f', mound: '#d4512b', bead: '#ff9aa8' };
export const FLOWER_PARTS = ['base', 'core', 'petal', 'tendril', 'bead'];
export const FLOWER_LEVELS = [
  { name: 'full', along: 40, across: 14, mR: 16, mS: 40, tSides: 5, tSegs: 6, share: 1, bR: 3, bS: 6 },
  { name: 'mid', along: 16, across: 6, mR: 8, mS: 20, tSides: 3, tSegs: 3, share: 0.45, bR: 2, bS: 4 },
  { name: 'far', along: 7, across: 3, mR: 4, mS: 10, tSides: 3, tSegs: 2, share: 0.12, bR: 2, bS: 3 },
];
export const flowerKnobs = (k) => knobsOf(FLOWER_SCHEMA, k);

export function flowerMesh(K0, level = 0) {
  const K = flowerKnobs(K0), LV = FLOWER_LEVELS[clamp(level | 0, 0, FLOWER_LEVELS.length - 1)], R = rngOf(K.seed * 4241 + 9), B = mesh(), H = K.height, D = K.diameter;
  const mh = H * K.moundHeight, mr = D * K.moundWidth * 0.5, a0 = R() * TAU;
  // ---- the base: porous coral-like masses, a cone round the core
  for (let i = 0; i < K.moundLobes; i++) {
    const a = a0 + (i / K.moundLobes) * TAU + (R() - 0.5) * 0.6, d = K.moundLobes === 1 ? 0 : mr * (0.18 + 0.12 * R()), s = mr * (K.moundLobes === 1 ? 1 : 0.78 + 0.2 * R());
    mound(B, { c: [Math.cos(a) * d, 0, Math.sin(a) * d], rx: s, rz: s * (0.75 + 0.3 * R()), h: mh * (0.85 + 0.25 * R()), lumps: K.lumps, scale: Math.max(0.25, s * 0.18), rings: LV.mR, segs: LV.mS, part: 0, seed: K.seed + i * 17, seed01: R(), lobes: 2, lobeDepth: 0.15, cone: 0.65, round: 0.9, sink: mh * 0.05, thick: 1 });
  }
  // ---- the petals: rings of curled ribbons from inside the base's top, rising, opening and curling over
  const coreY = mh * 0.7, petals = [];
  for (let L = 0; L < K.layers; L++) {
    const n = Math.max(3, Math.round(K.petals * (L === 0 ? 1 : 0.7 / L))), inner = L / Math.max(1, K.layers);
    for (let i = 0; i < n; i++) {
      const ph = a0 + (i + 0.5 * L) / n * TAU + (R() - 0.5) * 0.4 * K.asym, out = [Math.cos(ph), 0, Math.sin(ph)], sd = [-out[2], 0, out[0]], as = (R() - 0.5) * K.asym;
      const len = (H - coreY) * (1.05 - 0.28 * inner) * (1 + as * 0.5) * 1.12, open = clamp(K.open * (1 - 0.45 * inner) + as * 0.3, 0, 1.2), reach = D * 0.5 * (0.35 + 0.65 * open) * (1 - 0.3 * inner);
      const a0p = lerp(0.02, 0.5, open), curl = K.curl * (1 - 0.35 * inner) * (0.85 + 0.3 * R()), r0 = mr * 0.12 * (1 - 0.4 * inner);
      /* the spine integrated by hand: heading from up toward out by a(t) */
      const pts = [[out[0] * r0, coreY, out[2] * r0]];
      /* the heading leaves the vertical by a0p (how open), then bends out and over by the curl, mostly near the tip: a hook (a closed bud bends back in) */
      for (let k = 1; k <= LV.along; k++) { const t = (k - 0.5) / LV.along, a = a0p + (open - 0.15) * 0.6 * t + curl * 2.4 * Math.pow(t, 3.2) * (open < 0.1 ? 0.15 : 1) - (open < 0.1 ? 0.25 * t : 0), stp = len / LV.along;
        const d = V.add(V.scl(out, Math.sin(a)), [0, Math.cos(a), 0]); pts.push(V.add(pts[k - 1], V.scl(d, stp))); }
      const W = D * K.petalWidth * (1 - 0.25 * inner) * (0.9 + 0.2 * R()), tw = K.twist * (0.7 + 0.6 * R()) * (R() < 0.5 ? -1 : 1);
      petals.push({ pts, sd, out, W, tw, seed: R(), inner });
    }
  }
  for (const P of petals) {
    const S = P.pts.length - 1;
    ribbon(B, { spine: P.pts, side: (k) => { const t = k / S, a = P.tw * t; return V.add(V.scl(P.sd, Math.cos(a)), V.scl(P.out, Math.sin(a))); }, width: (t) => P.W * (0.42 + 0.75 * Math.sin(Math.PI * Math.pow(Math.min(1, t * 0.93 + 0.04), 0.75))) * (1 - 0.85 * sstep(0.85, 1, t)),
      M: LV.across, cup: K.cup * (1 - 0.6 * sstep(0.7, 1, 0)), ribs: K.petalRibs, ribDepth: K.ribDepth, ruffle: K.ruffle, ruffleN: 7, edgeCurl: K.edgeCurl, phase: P.seed * 6, seed: P.seed,
      thick: (t) => P.W * lerp(0.14, 0.025, sstep(0, 0.4, t)), part: (t) => (t < 0.22 ? 1 : 2), along: (t) => t, thin: (t, x) => lerp(0.75, 0.1, sstep(0.1, 0.6, t)) * (1 - 0.5 * Math.abs(x)) });
  }
  // ---- the inner tendrils: a cluster of beaded stalks in the centre
  const T = Math.round(K.tendrils * LV.share), tr = H * 0.006 * (LV.share < 1 ? 1 / Math.sqrt(LV.share) * 0.7 : 1), bl = [];
  for (let i = 0; i < T; i++) {
    const a = R() * TAU, d = Math.sqrt(R()) * mr * 0.16, h = H * K.tendrilHeight * (0.7 + 0.45 * R()), lean = d / (mr * 0.16) * 0.3 + 0.05, o = [Math.cos(a), 0, Math.sin(a)], c = [o[0] * d, coreY - 0.2, o[2] * d];
    const pts = []; for (let s = 0; s <= LV.tSegs; s++) { const t = s / LV.tSegs; pts.push([c[0] + o[0] * lean * h * t * t, c[1] + h * t, c[2] + o[2] * lean * h * t * t]); }
    const sd = R(); sweep(B, pts, (u) => tr * (1 - 0.35 * u), { sides: LV.tSides, part: 3, seed: sd, along: (u) => u, thick: () => 0.4, fs: () => tr * 2 });
    if (K.beadSize > 0) bl.push({ p: pts[pts.length - 1], r: tr * K.beadSize * (0.8 + 0.4 * R()), part: 4, seed: sd, thick: 0.25 });
  }
  if (!bl.length) bl.push({ p: [0, coreY + H * 0.05, 0], r: H * 0.01, part: 4, thick: 0.3 });
  if (!T) sweep(B, [[0, coreY, 0], [0, coreY + H * 0.08, 0]], () => H * 0.004, { sides: 3, part: 3 });   /* every part at every level */
  beads(B, bl, { rings: LV.bR, segs: LV.bS });
  // ---- colour: magenta core -> pink -> peach tips; porous orange-red base with ochre lumps
  const cB = hex(K.colBase), cP = hex(K.colPetal), cT = hex(K.colTip), cTe = hex(K.colTendril), cBd = hex(K.colBead), cM = hex(K.colMound), cMh = hex(K.colMoundHi), cV = hex(K.colValley);
  const m = finish(B, (v, c) => {
    const p = c.part; let C, o = 1;
    if (p === 0) { C = mix3(cM, cMh, clamp(c.curv * 0.9 - 0.15, 0, 0.8)); C = curvShade(C, c.curv, mix3(cV, cM, 0.3), K.curvShade, 0.3); o = lerp(0.5, 1, sstep(0, mh * 0.2, c.y)) * (1 - 0.4 * Math.max(0, -c.curv)); }
    else if (p <= 2) { const t = c.along; C = t < 0.45 ? mix3(cB, cP, sstep(0.05, 0.45, t)) : mix3(cP, cT, sstep(0.55, 1, t)); C = curvShade(C, c.curv, cV, K.curvShade, 0.5); if (c.curv > 0.4) C = mix3(C, cT, 0.25 * K.curvShade * (c.curv - 0.4)); o = lerp(0.55, 1, sstep(0, 0.3, t)); }
    else if (p === 3) { C = mix3(cB, cTe, sstep(0, 0.6, c.along)); o = lerp(0.5, 1, c.along); }
    else C = cBd;
    const j = (c.seed - 0.5) * 0.12; return { c: [C[0] * (1 + j), C[1], C[2] * (1 - j * 0.5)], o };
  }, FLOWER_PARTS);
  m.level = LV.name; m.K = K; return m;
}
