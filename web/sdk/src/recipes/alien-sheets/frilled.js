// alien-sheets/frilled.js: THE FRILLED COLUMN. A tubular organic column 2 to 8 m tall: a rooted base whose folds merge into the ground, a tapered channelled wall of continuous ribbon-like ribs, a trumpet flare into a crown 0.5 to 3 m across whose scalloped wavy rim rolls over a shallow cap, and a dense fringe of fine translucent tentacles with bead tips round the rim. Blue-violet, glowing pink-violet in the channels, pale at the crown; soft translucent tissue (a back-light term on an opaque skin). Blocks (blocks.js): ONE bent lathe (latheSpine: the profile foot -> waist -> trumpet -> rim -> cap, its axis on a curving spine, so a leaning column still rolls its rim), ribbed and scalloped by one radius function; the fringe is small sweeps with beads at their tips.
import { livingLike } from '../../shading/living-skin.js'; import { roundRows } from '../../shading/look-rounds.js';   /* the living skin's four sliders */
import { mesh, latheSpine, makeFrameAt, lathePoint, profileOf, sweep, beads, finish, spineBezier, rngOf, hex, mix3, sstep, clamp, lerp, curvShade, knobsOf, num, int, colr, TAU, V } from './blocks.js';

export const FRILLED_SCHEMA = {
  height: num(5, 2, 8, 'how tall it stands, ground to the crown rim (m; a person is 1.8 m)', 'height'),
  crownDiameter: num(2.2, 0.5, 3, 'how wide the crown spreads at the rim (m)', 'crown diameter'),
  waist: num(0.18, 0.08, 0.5, 'the column at its narrowest, as a share of the crown', 'column width'),
  waistAt: num(0.45, 0.25, 0.7, 'how high the narrowest point sits', 'waist height'),
  flareAt: num(0.72, 0.5, 0.9, 'where the trumpet starts to open, as a share of the height', 'flare start'),
  baseFlare: num(3.2, 1.2, 4.5, 'how far the rooted base spreads, as a share of the column', 'base spread'),
  baseFolds: int(9, 0, 18, 'folds the base splits into on the ground', 'base folds'),
  foldDepth: num(0.5, 0, 1, 'how deep the base folds are', 'fold depth'),
  bend: num(0.12, 0, 0.45, 'how far the column curves to one side, as a share of the height', 'bend'),
  ribs: int(44, 16, 80, 'channels (ribs) round the column', 'ribs'),
  ribDepth: num(0.08, 0, 0.2, 'how deep the channels are, as a share of the radius', 'rib depth'),
  ribSharp: num(1.2, 0.2, 3, 'how sharp the channel valleys are', 'rib sharpness'),
  twist: num(0.25, -1.5, 1.5, 'how far the ribs turn round the column, base to crown (radians)', 'twist'),
  rimRoll: num(0.8, 0, 1, 'how far the rim rolls over the cap', 'rim roll'),
  scallops: int(18, 6, 40, 'scallops round the rim', 'scallops'),
  scallopDepth: num(0.12, 0, 0.3, 'how deep the scallops are, as a share of the crown', 'scallop depth'),
  rimWave: num(0.5, 0, 1, 'how much the rim waves up and down', 'rim wave'),
  capDip: num(-0.12, -0.3, 0.25, 'how deep the cap dips inside the rim (below 0 it domes up like a cap), as a share of the crown', 'cap dip'),
  fringe: int(150, 0, 360, 'fine tentacles in the fringe round the rim', 'fringe count'),
  fringeLength: num(0.09, 0.02, 0.2, 'fringe length, as a share of the crown', 'fringe length'),
  fringeThick: num(0.012, 0.004, 0.03, 'fringe radius, as a share of the crown', 'fringe thickness'),
  fringeCurl: num(0.6, 0, 1.5, 'how far the fringe curls down over the rim', 'fringe curl'),
  beadSize: num(1.6, 0, 3, 'the bead at each fringe tip, as a share of its radius', 'bead size'),
  colBase: colr('#14246a', 'colour at the foot (deep blue)', 'base'),
  colColumn: colr('#3e57c4', 'colour of the column (blue)', 'column'),
  colGlow: colr('#d58ad8', 'the pink-violet glow in the channels', 'channel glow'),
  colCrown: colr('#9cc3f2', 'colour of the crown (pale blue)', 'crown'),
  colTip: colr('#e2f1ff', 'the fringe and the rim edge (near white)', 'fringe'),
  colBead: colr('#f3b8dc', 'the fringe beads (pale pink)', 'beads'),
  colValley: colr('#0b1448', 'deep in the channels', 'channel valleys'),
  glowAt: num(0.55, 0.2, 0.9, 'how high the channel glow is brightest', 'glow height'),
  curvShade: num(0.7, 0, 1, 'how strongly the surface bend shades it', 'curvature shading'),
  gloss: num(0.55, 0, 1, 'how glossy the skin is', 'gloss'),
  sheen: num(0.5, 0, 1, 'soft sheen at the silhouette', 'sheen'),
  ...roundRows('frilled column', livingLike),
  through: num(1.6, 0, 3, 'light through the soft tissue', 'light through'),
  throughBody: num(1, 0, 2, 'the body the light goes through: 0 a thin sheet, 1 a thick body, 2 a far wrap', 'light body'),
  striation: num(0.6, 0, 1, 'fine lines along the channels', 'striation'),
  glow: num(0.45, 0, 1, 'inner glow of the channels and fringe', 'inner glow'),
  sway: num(0, 0, 1, 'sway (0 = the still variation, the one meshlets and carpets draw)', 'sway'),
  seed: int(7, 1, 99999, 'seed', 'seed'),
};
export const FRILLED_DEFAULTS = Object.fromEntries(Object.entries(FRILLED_SCHEMA).map(([k, d]) => [k, d.default]));
export const FRILLED_PRESETS = {
  'Frilled column': { knobs: {}, about: 'a channelled blue column flaring into a frilled crown' },
  'Tall (slender)': { knobs: { height: 7.5, crownDiameter: 1.7, waist: 0.16, flareAt: 0.8, ribs: 52, fringe: 120, seed: 11 }, about: 'tall and slim, a small crown' },
  'Wide crown': { knobs: { height: 4.5, crownDiameter: 3, waist: 0.2, flareAt: 0.62, scallops: 24, fringe: 240, rimRoll: 0.7, seed: 5 }, about: 'a wide trumpet crown' },
  'Leaning': { knobs: { height: 5.5, bend: 0.35, twist: 0.6, crownDiameter: 2, seed: 19 }, about: 'curving to one side' },
  'Short (stout)': { knobs: { height: 2.6, crownDiameter: 1.6, waist: 0.34, flareAt: 0.6, baseFlare: 2.2, ribs: 32, fringe: 90, seed: 23 }, about: 'short and thick' },
  'Swaying': { knobs: { sway: 0.6 }, about: 'the moving variation (off meshlets; the still one is the default)' },
};
export const FRILLED_ROLES = { base: '#14246a', column: '#3e57c4', glow: '#d58ad8', crown: '#9cc3f2', tip: '#e2f1ff' };
export const FRILLED_PARTS = ['base', 'column', 'crown', 'cap', 'fringe', 'bead'];
export const FRILLED_LEVELS = [
  { name: 'full', perRib: 3, rings: 110, fSides: 5, fSegs: 6, share: 1, bR: 3, bS: 6 },
  { name: 'mid', perRib: 1.25, rings: 44, fSides: 3, fSegs: 3, share: 0.45, bR: 2, bS: 4 },
  { name: 'far', perRib: 0.5, rings: 20, fSides: 3, fSegs: 2, share: 0.12, bR: 2, bS: 3 },
];
export const frilledKnobs = (k) => knobsOf(FRILLED_SCHEMA, k);

export function frilledMesh(K0, level = 0) {
  const K = frilledKnobs(K0), LV = FRILLED_LEVELS[clamp(level | 0, 0, FRILLED_LEVELS.length - 1)], R = rngOf(K.seed * 6007 + 1), B = mesh(), H = K.height, Rc = K.crownDiameter / 2;
  const w = Rc * K.waist, bR = w * K.baseFlare, ph = Array.from({ length: 6 }, () => R() * TAU), ba = R() * TAU, bd = [Math.cos(ba), 0, Math.sin(ba)], bx = K.bend * H;
  const sp = spineBezier([0, 0, 0], [0, H * 0.35, 0], [bd[0] * bx * 0.4, H * 0.7, bd[2] * bx * 0.4], [bd[0] * bx, H, bd[2] * bx], 48), frameAt = makeFrameAt(sp);
  const fa = H * K.flareAt, roll = K.rimRoll, dip = K.capDip * Rc * 2;
  const C = [[bR, -0.02 * H, 0], [bR * 0.62, H * 0.025, 0], [lerp(w, bR, 0.3), H * 0.1, 0], [w * 1.12, H * 0.22, 1], [w, H * K.waistAt, 1], [lerp(w, Rc, 0.08), fa, 1], [lerp(w, Rc, 0.3), lerp(fa, H, 0.55), 2],
    [Rc * 0.8, lerp(fa, H, 0.85), 2], [Rc * (0.98 + 0.05 * roll), H * 0.995 - Rc * 0.06 * roll, 2], [Rc * (1.02 + 0.03 * roll), H - Rc * 0.08 * roll, 2], [Rc * (1.0 + 0.02 * roll), H - Rc * 0.02 * roll, 2], [Rc * 0.96, H + Rc * 0.035, 2],
    [Rc * 0.88, H + Rc * 0.04, 3], [Rc * 0.6, H + Rc * 0.04 - dip * 0.5, 3], [Rc * 0.25, H + Rc * 0.04 - dip, 3], [0, H + Rc * 0.04 - dip * 1.05, 3]];
  const prof = profileOf(C, LV.rings), N = K.ribs, M = Math.max(16, Math.round(N * LV.perRib)), kRim = prof.reduce((b, p, i) => (p.part === 2 && p.r > prof[b].r ? i : b), 0);
  for (const p of prof) { p.along = p.part <= 1 ? clamp(p.y / H, 0, 1) : p.part === 2 ? clamp((p.y - fa) / (H - fa), 0, 1) : clamp(1 - p.r / Rc, 0, 1); p.thick = p.part === 0 ? 0.9 : p.part === 1 ? 0.6 : p.part === 2 ? 0.3 : 0.4; p.fs = Math.max(0.02, Math.PI * Math.max(w, p.r) / N * 2); }
  const rimW = (k) => sstep(0.6, 1, prof[k].part === 2 ? prof[k].r / Rc : prof[k].part === 3 ? prof[k].r / Rc : 0);
  const rad = (k, th) => {
    const p = prof[k], yn = clamp(p.y / H, 0, 1), thf = th + K.twist * yn + 0.25 * Math.sin(yn * 5 + ph[0]) * 0.3, g = Math.pow(Math.abs(Math.sin(N * thf * 0.5)), 1 / (1 + K.ribSharp));
    const e = p.part === 0 ? Math.pow(Math.max(0, 1 - p.y / (H * 0.12)), 1.5) : 0, lobe = K.baseFolds > 0 ? Math.pow(0.5 + 0.5 * Math.cos(K.baseFolds * th + ph[1] + 0.5 * Math.sin(th * 2 + ph[2])), 1.3) : 1;
    let m = 1 + K.ribDepth * (p.part === 3 ? 0.3 : 1) * (g - 0.6) * 2 * (1 + 0.5 * e);
    if (e > 0) m *= (1 - K.foldDepth * 0.55 * e * (1 - Math.sqrt(lobe)));
    const rw = rimW(k); m *= 1 + K.scallopDepth * rw * (Math.cos(K.scallops * th + ph[3]) * 0.5 - 0.25);
    return m * (1 + 0.02 * Math.sin(th * 2 + ph[4] + yn * 4));
  };
  const lift = (k, th) => K.rimWave * Rc * 0.1 * rimW(k) * Math.sin(K.scallops * 0.5 * th + ph[5]) + (prof[k].part === 3 ? 0 : 0);
  latheSpine(B, prof, sp, M, rad, { lift, seed: R() });
  // ---- the fringe: fine tentacles from the rim, each a small sweep with a bead at its tip, curling out and down
  const T = Math.round(K.fringe * LV.share), Pk = prof[kRim], beadList = [], fr = K.fringeThick * Rc * (LV.share < 1 ? 1 / Math.sqrt(LV.share) * 0.7 : 1);
  for (let i = 0; i < T; i++) {
    const th = (i + R() * 0.6) / Math.max(1, T) * TAU, rr = Pk.r * rad(kRim, th), q = lathePoint(frameAt, rr, th, Pk.y, lift(kRim, th)), f = q.f, out = V.norm(V.add(V.scl(f.N, Math.cos(th)), V.scl(f.B, Math.sin(th))));
    const len = K.fringeLength * Rc * 2 * (0.7 + 0.6 * R()), curl = K.fringeCurl * (0.7 + 0.6 * R()), pts = [q.p];
    for (let s = 1; s <= LV.fSegs; s++) { const t = s / LV.fSegs, a = 0.35 + curl * 1.6 * t, d = V.norm(V.add(V.scl(out, Math.sin(Math.PI * 0.5 - 0.6 + a) + 0.2), V.scl(f.T, Math.cos(Math.PI * 0.5 - 0.6 + a)))); pts.push(V.add(pts[s - 1], V.scl(d, len / LV.fSegs))); }
    const sd = R(); sweep(B, pts, (u) => fr * (1 - 0.55 * u), { sides: LV.fSides, part: 4, seed: sd, along: (u) => u, thick: () => 0.15, fs: () => fr * 2 });
    if (K.beadSize > 0) beadList.push({ p: pts[pts.length - 1], r: fr * K.beadSize * (0.8 + 0.4 * R()), part: 5, seed: sd, thick: 0.2 });
  }
  beads(B, beadList, { rings: LV.bR, segs: LV.bS });
  if (!beadList.length) beads(B, [{ p: lathePoint(frameAt, 0, 0, H - dip).p, r: Rc * 0.02, part: 5, thick: 0.3 }], { rings: 2, segs: 3 });   /* every part at every level: a seed bead in the cap */
  // ---- colour: deep blue foot -> blue column, pink-violet glow in the channels, pale crown, near-white fringe
  const cB = hex(K.colBase), cC = hex(K.colColumn), cG = hex(K.colGlow), cK = hex(K.colCrown), cT = hex(K.colTip), cBd = hex(K.colBead), cV = hex(K.colValley);
  const m = finish(B, (v, c) => {
    const p = c.part; let C, o = 1;
    if (p <= 1) { const t = clamp(c.y / H, 0, 1); C = mix3(cB, cC, sstep(0, 0.45, t)); C = mix3(C, cK, sstep(K.flareAt * 0.9, 1, t)); const gl = Math.exp(-Math.pow((t - K.glowAt) / 0.28, 2)) * Math.max(0, -c.curv * 0.6 + 0.4); C = mix3(C, cG, clamp(gl, 0, 0.8)); C = curvShade(C, c.curv, cV, K.curvShade, 0.5); o = lerp(0.45, 1, sstep(0, H * 0.08, c.y)); }
    else if (p === 2) { C = mix3(mix3(cC, cK, 0.6), cK, c.along); C = mix3(C, cG, 0.25 * (1 - c.along) * Math.max(0, -c.curv)); C = curvShade(C, c.curv, mix3(cV, cC, 0.4), K.curvShade, 0.6); C = mix3(C, cT, sstep(0.85, 1, c.along) * 0.5); }
    else if (p === 3) { C = mix3(cK, mix3(cC, cG, 0.5), sstep(0.2, 1, c.along)); C = curvShade(C, c.curv, cV, K.curvShade * 0.6, 0.3); o = lerp(1, 0.55, c.along); }
    else if (p === 4) C = mix3(cK, cT, sstep(0, 0.7, c.along));
    else C = cBd;
    const j = (c.seed - 0.5) * 0.1; return { c: [C[0] * (1 - j * 0.3), C[1], C[2] * (1 + j)], o };
  }, FRILLED_PARTS);
  m.level = LV.name; m.K = K; return m;
}
