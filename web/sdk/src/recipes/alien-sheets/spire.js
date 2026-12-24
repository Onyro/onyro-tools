// alien-sheets/spire.js: THE WAVE SPIRE. A tall organic spire 15 to 40 m, 10 to 25 m across, sweeping up and over like a breaking wave: layered ribbon-like folds (shell or cloth) wrapped round a thickened ribbed core that flows into the ground in swirling ridges, flaring at the top into a frilled, ruffled rim; fine striations along the flow; a colour gradient teal at the base through lilac to peach at the crest; a foliage crown growing out of the curl. Blocks (blocks.js): sweep (the ribbed core with its swirling foot), ribbon (each fold a cupped, ribbed slab fanning out to a frilled rim), mound (the foliage crown as a pillow canopy: soft leafy masses, opaque, so the whole spire stays one meshlet-safe mesh; the leaf grain is the material's).
import { livingLike } from '../../shading/living-skin.js'; import { roundRows } from '../../shading/look-rounds.js';   /* the living skin's four sliders */
import { mesh, sweep, ribbon, slab, mound, finish, frames, spineBezier, catmull, rngOf, hex, mix3, sstep, clamp, lerp, curvShade, knobsOf, num, int, colr, TAU, V } from './blocks.js';

export const SPIRE_SCHEMA = {
  height: num(26, 15, 40, 'how tall the spire stands, ground to the crest (m)', 'height'),
  diameter: num(18, 10, 25, 'how wide it spreads at the crest (m)', 'diameter'),
  girth: num(1, 0.35, 1.6, 'how thick the whole spire is across (core, folds and sweep), the height kept: lower for a thinner, taller look', 'thickness'),
  bend: num(0, -1, 1, 'a slight curve of the whole spire to one side', 'bend'),
  curl: num(0.85, 0, 1.2, 'how far the crest sweeps forward over itself, like a breaking wave', 'curl'),
  lean: num(0.3, 0, 0.6, 'how far the foot leans back against the sweep', 'lean back'),
  close: num(0, 0, 1, 'how far the wave shell wraps round: 0 the open folds, 1 a closed wavy tube', 'close'),
  column: int(1, 0, 1, 'the central column (when the shell is fully closed it is off unless set)', 'column'),
  layers: int(4, 2, 6, 'ribbon folds wrapped round the core', 'fold layers'),
  wrap: num(0.6, 0.2, 1, 'how far the folds wrap round the core', 'wrap'),
  fanWidth: num(0.65, 0.25, 0.9, 'how wide each fold fans out at the crest, as a share of the diameter', 'fan width'),
  cup: num(0.45, 0, 1.5, 'how much each fold curls round across its width', 'fold curl'),
  folds: int(22, 6, 40, 'ridges along each fold', 'ridges'),
  foldDepth: num(0.03, 0, 0.08, 'how deep the ridges are', 'ridge depth'),
  frill: num(0.8, 0, 1.5, 'how ruffled the rim is', 'rim frill'),
  frillN: int(9, 3, 16, 'ruffles across a fold\'s rim', 'ruffle count'),
  rimRoll: num(0.4, 0, 1, 'how far the rim rolls back', 'rim roll'),
  twist: num(0.9, -2, 2, 'how far the folds swirl round, foot to crest (radians)', 'swirl'),
  coreWidth: num(0.12, 0.05, 0.25, 'the core\'s width, as a share of the height', 'core width'),
  coreHeight: num(0.7, 0.3, 0.95, 'how high the core rises inside the folds', 'core height'),
  baseFlare: num(2.2, 1, 3.5, 'how far the foot flares into the ground', 'base flare'),
  coreRibs: int(48, 16, 96, 'flow ridges round the core', 'core ridges'),
  crownOn: int(1, 0, 1, 'the foliage crown on or off (off: no masses at all)', 'crown'),
  crown: int(9, 0, 18, 'leafy masses in the foliage crown (0: none)', 'crown masses'),
  crownAt: num(0.93, 0.5, 1, 'where along the spire the crown sits, foot 0 to crest 1', 'crown height'),
  crownSpread: num(1, 0.3, 2, 'how far apart the crown masses spread', 'crown spread'),
  crownInset: num(0, 0, 1, 'how far the crown masses sink inwards, into the spire', 'crown inset'),
  crownSize: num(0.2, 0.08, 0.35, 'the crown\'s spread, as a share of the height', 'crown size'),
  crownLumps: num(0.7, 0, 1, 'how lumpy the crown masses are', 'crown lumps'),
  colBase: colr('#1d6c78', 'the foot (teal)', 'base'),
  colMid: colr('#8a72aa', 'the middle (lilac)', 'middle'),
  colTop: colr('#f0a07c', 'the crest (peach)', 'crest'),
  colTip: colr('#ffd9c6', 'the frilled rim', 'rim'),
  colCrown: colr('#5f8a26', 'the foliage crown', 'crown'),
  colCrownHi: colr('#b4c64a', 'the crown\'s sunlit tops', 'crown light'),
  colValley: colr('#0e2a36', 'deep between the folds', 'valleys'),
  gradientAt: num(0.5, 0.2, 0.8, 'where lilac sits between the teal foot and the peach crest', 'gradient middle'),
  curvShade: num(0.7, 0, 1, 'how strongly the surface bend shades it', 'curvature shading'),
  gloss: num(0.45, 0, 1, 'how glossy the skin is', 'gloss'),
  sheen: num(0.45, 0, 1, 'soft sheen at the silhouette', 'sheen'),
  ...roundRows('wave spire', livingLike),
  through: num(1.3, 0, 3, 'light through the thin rims', 'light through'),
  throughBody: num(0, 0, 2, 'the body the light goes through: 0 a thin sheet, 1 a thick body, 2 a far wrap', 'light body'),
  pores: num(0.85, 0, 1, 'the crown\'s leafy grain', 'leaf grain'),
  poreSize: num(0.35, 0.1, 1, 'leaf cluster size in the crown (m)', 'leaf size'),
  striation: num(0.6, 0, 1, 'fine striations along the flow', 'striation'),
  glow: num(0, 0, 1, 'glow of the rim', 'rim glow'),
  sway: num(0, 0, 1, 'sway (0 = the still variation, the one meshlets and carpets draw)', 'sway'),
  seed: int(7, 1, 99999, 'seed', 'seed'),
};
export const SPIRE_DEFAULTS = Object.fromEntries(Object.entries(SPIRE_SCHEMA).map(([k, d]) => [k, d.default]));
export const SPIRE_PRESETS = {
  'Wave spire': { knobs: {}, about: 'a sweeping wave of layered folds, teal to peach, a frilled crest and a foliage crown' },
  'Tall (slender)': { knobs: { height: 38, diameter: 12, curl: 0.5, fanWidth: 0.5, coreWidth: 0.09, seed: 11 }, about: 'tall and slender' },
  'Breaking curl': { knobs: { curl: 1.2, lean: 0.45, height: 24, diameter: 20, cup: 1.2, seed: 23 }, about: 'the crest curling far over' },
  'Wide fan': { knobs: { height: 18, diameter: 25, fanWidth: 0.8, layers: 5, wrap: 0.85, curl: 0.3, seed: 5 }, about: 'a short spire fanning wide' },
  'Bare crest': { knobs: { crown: 0, frill: 1, frillN: 11, seed: 31 }, about: 'no foliage, a fuller frilled crest' },
  'Closed tube': { knobs: { close: 1, column: 0, folds: 18, frillN: 9, seed: 7 }, about: 'the wave shell closed into a full wavy cylinder, bent and swirled, no central column' },
  'Swaying': { knobs: { sway: 0.6 }, about: 'the moving variation (off meshlets; the still one is the default)' },
};
export const SPIRE_ROLES = { base: '#1d6c78', middle: '#8a72aa', crest: '#f0a07c', rim: '#ffd9c6', crown: '#5f8a26' };
export const SPIRE_PARTS = ['base', 'core', 'fold', 'rim', 'crown'];
export const SPIRE_LEVELS = [
  { name: 'full', along: 48, across: 34, coreSides: 96, coreRings: 48, cR: 9, cS: 22, shell: 192 },
  { name: 'mid', along: 18, across: 10, coreSides: 32, coreRings: 18, cR: 5, cS: 12, shell: 88 },
  { name: 'far', along: 8, across: 4, coreSides: 12, coreRings: 7, cR: 3, cS: 7, shell: 48 },
];
export const spireKnobs = (k) => knobsOf(SPIRE_SCHEMA, k);

export function spireMesh(K0, level = 0) {
  const K = spireKnobs(K0), LV = SPIRE_LEVELS[clamp(level | 0, 0, SPIRE_LEVELS.length - 1)], R = rngOf(K.seed * 2711 + 3), B = mesh(), H = K.height, D = K.diameter * K.girth;   /* girth: every width across, the height kept */
  const fa = R() * TAU, fwd = [Math.cos(fa), 0, Math.sin(fa)], cw = H * K.coreWidth * 0.5 * K.girth, ph = Array.from({ length: 4 }, () => R() * TAU), sideV = [-fwd[2], 0, fwd[0]], bw = K.bend * H * 0.16;   /* bend: the middle control points move sideways, a bow */
  const bk = D * K.lean * 0.5, fw = D * K.curl * 0.55, spine = spineBezier([-fwd[0] * bk, 0, -fwd[2] * bk], [-fwd[0] * bk * 1.3 + sideV[0] * bw, H * 0.32, -fwd[2] * bk * 1.3 + sideV[2] * bw], [fwd[0] * fw * 0.2 + sideV[0] * bw, H * 0.68, fwd[2] * fw * 0.2 + sideV[2] * bw], [fwd[0] * fw, H, fwd[2] * fw], LV.along);
  const F = frames(spine);
  // ---- the core: a ribbed sweep up the lower part of the spine, its foot flaring into swirling ridges
  const nc = Math.max(3, Math.round(LV.along * K.coreHeight)), cs = spine.slice(0, nc + 1), CP = [[0, cw * K.baseFlare], [0.08, cw * 1.35], [0.3, cw], [0.8, cw * 0.85], [1, cw * 0.4]];
  const colOn = K0.column === undefined ? K.close < 0.999 : K.column > 0;
  if (colOn) sweep(B, cs, (u, th) => { const sw = th + K.twist * 0.6 * u + 0.15 * Math.sin(u * 6 + ph[0]), g = Math.pow(Math.abs(Math.sin(K.coreRibs * sw * 0.5)), 0.8), e = Math.pow(Math.max(0, 1 - u / 0.12), 1.5);
    return catmull(CP, u) * (1 + 0.05 * (g - 0.6) * 2 * (1 + e)) * (1 - 0.3 * e * (1 - Math.pow(0.5 + 0.5 * Math.cos(7 * th + ph[1] + u * 3), 1.3))); },
    { sides: LV.coreSides, partAt: (u) => (u < 0.12 ? 0 : 1), close: true, along: (u) => u * K.coreHeight, thick: () => 0.9, seed: R(), fs: () => Math.PI * cw / K.coreRibs * 2 });
  // ---- the folds: ribbons round the core, each on its own side of the spine, swirling up and fanning into a frilled crest
  if (K.close > 0) shellWave(B, K, LV, F, H, D, cw, ph);
  else for (let i = 0; i < K.layers; i++) {
    const a = Math.PI + (i / Math.max(1, K.layers - 1) - 0.5) * K.wrap * TAU * 0.75 + (R() - 0.5) * 0.3, sc = 1 - 0.18 * Math.abs(i / Math.max(1, K.layers - 1) - 0.5) * 2, top = 1 - 0.08 * (i % 2) - 0.06 * R();
    const n = Math.max(3, Math.round(LV.along * top)), pts = [], sides = [];
    for (let k = 0; k <= n; k++) { const f = F[k], u = k / LV.along, ang = a + K.twist * u, rd = V.add(V.scl(f.N, Math.cos(ang)), V.scl(f.B, Math.sin(ang))), off = cw * catmull(CP, Math.min(1, u / K.coreHeight)) / cw * 0.9 * (1 - sstep(K.coreHeight * 0.8, 1, u) * 0.5);
      pts.push(V.add(V.add(f.p, V.scl(rd, off + D * K.fanWidth * 0.18 * sstep(0.45, 1, u))), V.scl(fwd, D * 0.12 * K.curl * sstep(0.6, 1, u) * Math.max(0, Math.cos(ang - fa))))); sides.push(V.norm(V.cross(f.T, rd))); }
    const W = D * K.fanWidth * sc, sd = R();
    ribbon(B, { spine: pts, side: (k) => sides[k], width: (t) => (t < 0.3 ? lerp(cw * 3.2, cw * 2, t / 0.3) : lerp(cw * 2, W, Math.pow(sstep(0.3, 1, t), 1.2))) * (t < 0.06 ? lerp(1.3, 1, t / 0.06) : 1),
      M: LV.across, cup: K.cup, ribs: K.folds, ribDepth: K.foldDepth, ruffle: 0.15, ruffleN: 4, endRuffle: K.frill, endN: K.frillN, endCurl: -K.rimRoll * 0.8, edgeCurl: K.rimRoll * 0.4, phase: sd * 7, seed: sd,
      thick: (t) => lerp(cw * 0.5, cw * 0.06, sstep(0, 0.9, t)), part: (t) => (t < 0.06 ? 0 : t > 0.88 ? 3 : 2), along: (t) => t * top, thin: (t) => lerp(0.85, 0.12, sstep(0.3, 1, t)) });
  }
  // ---- the foliage crown: soft leafy masses in the curl, behind the crest
  const ct = F[Math.round(LV.along * K.crownAt)], back = V.scl(fwd, -1), cR = H * K.crownSize, nCrown = K.crownOn ? K.crown : 0, sp = K.crownSpread, ins = 1 - K.crownInset;   /* crown height, spread and inset: inset pulls each mass toward the spine, into the folds */
  for (let i = 0; i < nCrown; i++) {
    const a = R() * TAU, d = Math.sqrt(R()) * cR * 0.55 * sp, c0 = V.add(V.add(ct.p, V.scl(back, cR * 0.25)), [Math.cos(a) * d, cR * (0.05 + 0.35 * R()) * sp, Math.sin(a) * d]), c = V.add(ct.p, V.scl(V.sub(c0, ct.p), ins)), s = cR * (0.32 + 0.25 * R());
    mound(B, { c, rx: s, rz: s * (0.8 + 0.3 * R()), h: s * (0.75 + 0.3 * R()), lumps: K.crownLumps, scale: Math.max(0.2, s * 0.35), rings: LV.cR, segs: LV.cS, part: 4, seed: K.seed + i * 29, seed01: R(), lobes: 3, lobeDepth: 0.2, round: 1.1, sink: s * 0.35, thick: 0.6 });
  }
  if (!K.crownOn) mound(B, { c: [spine[0][0], -cw * 0.6, spine[0][2]], rx: cw * 0.05, rz: cw * 0.05, h: cw * 0.03, lumps: 0, rings: 2, segs: 6, part: 4, thick: 1 });   /* crown off: the part's one knot buried under the foot, out of sight */
  else if (!K.crown) mound(B, { c: V.add(ct.p, [0, -cw * 0.5, 0]), rx: cw * 0.3, rz: cw * 0.3, h: cw * 0.2, lumps: 0, rings: 2, segs: 6, part: 4, thick: 1 });   /* every part at every level: a hidden knot inside the crest */
  // ---- colour: teal foot -> lilac -> peach crest, pale frilled rim, green crown
  const cB = hex(K.colBase), cM = hex(K.colMid), cT = hex(K.colTop), cRm = hex(K.colTip), cC = hex(K.colCrown), cCh = hex(K.colCrownHi), cV = hex(K.colValley);
  const m = finish(B, (v, c) => {
    const p = c.part; let C, o = 1;
    if (p <= 3) { const t = clamp(c.y / H, 0, 1); C = t < K.gradientAt ? mix3(cB, cM, sstep(0.05, K.gradientAt, t)) : mix3(cM, cT, sstep(K.gradientAt, 0.95, t)); if (p === 3) C = mix3(C, cRm, 0.55); C = curvShade(C, c.curv, mix3(cV, C, 0.3), K.curvShade, 0.45); o = lerp(0.45, 1, sstep(0, H * 0.1, c.y)) * (p === 1 ? 0.75 : 1); }
    else { C = mix3(cC, cCh, clamp(0.5 + c.curv * 0.5 + (c.along - 0.5) * 0.4, 0, 1)); o = lerp(0.55, 1, c.along); }
    const j = (c.seed - 0.5) * 0.08; return { c: [C[0] * (1 + j), C[1], C[2] * (1 - j)], o };
  }, SPIRE_PARTS);
  m.level = LV.name; m.K = K; return m;
}

/* the closed wave shell: one slab wrapped round the spine, span = close x 360 deg (0.3 turn at the first hint of close); at close 1 the first and last columns share positions and normals, and the wave count and ruffle count are whole numbers so the pattern has no step at the join */
function shellWave(B, K, LV, F, H, D, cw, ph) {
  const closed = K.close >= 0.999, span = closed ? TAU : TAU * lerp(0.3, 1, K.close), M = LV.shell, S = F.length - 1, Nw = Math.max(2, Math.round(K.folds)), Ne = Math.max(2, Math.round(K.frillN)), a0 = Math.PI - span * 0.5;
  const rOf = (t) => lerp(cw * 3.2, D * K.fanWidth * 0.5, Math.pow(sstep(0, 1, t), 1.1)) * (1 + 0.35 * Math.max(0, 1 - t / 0.1));
  slab(B, S, M, (k, j) => {
    const t = k / S, x = j / M, th = a0 + x * span, f = F[k], ang = th + K.twist * t, rd = V.add(V.scl(f.N, Math.cos(ang)), V.scl(f.B, Math.sin(ang))), r = rOf(t), fade = LV.name === 'far' ? 0.3 : 1;
    const wave = K.foldDepth * 3 * fade * r * Math.cos(Nw * th + ph[2]) * sstep(0.03, 0.2, t), rim = K.frill * r * 0.22 * fade * Math.sin(Ne * th + ph[3]) * Math.pow(t, 3), roll = K.rimRoll * r * 0.25 * Math.pow(t, 6);
    const rr = Math.max(cw * 0.3, r * (1 + K.cup * 0.1 * Math.sin(th * 2 + ph[1])) + wave - roll);
    return { p: V.add(V.add(f.p, V.scl(rd, rr)), V.scl(f.T, rim)), part: t < 0.06 ? 0 : t > 0.88 ? 3 : 2, along: t, thick: lerp(0.85, 0.12, sstep(0.3, 1, t)), seed: 0, t: lerp(cw * 0.35, cw * 0.05, sstep(0, 0.9, t)), fs: Math.max(0.01, r * 2 * Math.PI / Nw / 2), u: x, v: t };
  }, { wrap: closed, edges: closed ? ['rows'] : ['rows', 'cols'] });
}
