// alien-sheets/siphon.js: THE BULBOUS SIPHON COLONY. A fused colony of 1 to 5 fluid towers, 8 to 20 m: each an inflated, finely ribbed bulb that opens at its top into a frilled mouth with a lit throat, and at its shoulder into a smaller one, on a flowing ribbed stalk that narrows at the waist and flares at the foot into ribbed feet; a ruffled collar under the bulb; a soft base crowded with round buds, and young ones of the same kind. Green stalks grade into orange bulbs; glossy, slightly translucent skin. Blocks (blocks.js): each tower is ONE sweep along a curving spine whose profile flares (foot), narrows (waist), swells (bulb), draws in, rolls open (mouth) and turns back down inside itself (throat), ribbed by one rib function; the base is mounds (pores in the material); the offshoots are the same tower, small. the method is ours.
import { livingLike } from '../../shading/living-skin.js'; import { roundRows } from '../../shading/look-rounds.js';   /* the living skin's four sliders */
import { mesh, grid, slab, beads, frames, sweep, mound, finish, spineBezier, catmull, rngOf, hex, mix3, sstep, clamp, lerp, smax, curvShade, knobsOf, num, int, colr, TAU } from './blocks.js';

export const SIPHON_SCHEMA = {
  height: num(14, 8, 20, 'how tall the tallest tower stands, ground to the cap (m)', 'height'),
  baseWidth: num(16, 10, 30, 'how wide the colony spreads on the ground, base mounds included (m)', 'base width'),
  bulbDiameter: num(6, 3, 10, 'the biggest bulb across (m)', 'bulb diameter'),
  bulbs: int(2, 1, 5, 'towers in the colony (each a bulb on a stalk)', 'bulb count'),
  bulbTall: num(1.15, 0.8, 1.6, 'how tall a bulb is for its width (onion 1.1, tall 1.5)', 'bulb height'),
  bulbPoint: num(0.55, 0, 1, 'how pointed the bulb rises to its cap', 'bulb point'),
  shrink: num(0.18, 0, 0.4, 'how much smaller each next tower is', 'tower falloff'),
  neck: num(0.21, 0.1, 0.4, 'the stalk at its waist, as a share of the bulb', 'stalk thickness'),
  waistAt: num(0.5, 0.25, 0.75, 'how high the waist sits on the stalk', 'waist height'),
  flare: num(2.4, 1.2, 4, 'how far the foot flares out, as a share of the waist', 'foot flare'),
  feet: int(7, 0, 14, 'ribbed feet the foot splits into', 'feet'),
  footDepth: num(0.5, 0, 1, 'how deep the splits between the feet are', 'foot splits'),
  lean: num(0.2, 0, 0.4, 'how far each tower leans out from the colony, as a share of its height', 'lean'),
  sweep: num(0.7, 0, 1, 'how much the stalks curve as they rise (a flowing S)', 'sweep'),
  spacing: num(0.6, 0.2, 1, 'how far apart the towers stand at the foot, as a share of the bulb', 'spacing'),
  ribs: int(40, 24, 64, 'ribs round a stalk (they run on up the bulb to the cap)', 'rib count'),
  ribDepth: num(0.07, 0, 0.2, 'how deep the stalk ribs are, as a share of its radius', 'stalk rib depth'),
  bulbRibDepth: num(0.025, 0, 0.08, 'how deep the bulb ribs are', 'bulb rib depth'),
  ribSharp: num(1, 0.2, 3, 'how sharp the valleys between the ribs are', 'rib sharpness'),
  ribFlow: num(0.35, 0, 1, 'how much the ribs wave and twist as they rise', 'rib flow'),
  cap: num(0.09, 0.03, 0.18, 'how wide the mouth at the top is, as a share of the bulb', 'mouth size'),
  lip: num(0.6, 0, 1, 'how far the mouth rolls open, and how deep its scallops are', 'mouth frill'),
  spout: num(0.6, 0, 1, 'the second, smaller mouth on the shoulder of each bulb (0 = none)', 'side mouth'),
  collar: num(0.55, 0, 1, 'the ruffled skirt where the stalk meets the bulb (0 = none)', 'collar'),
  buds: num(0.6, 0, 1, 'how thickly small round buds crowd the base (0 = bare)', 'buds'),
  mounds: int(4, 0, 8, 'soft porous masses in the base', 'base mounds'),
  moundHeight: num(0.11, 0.03, 0.2, 'how high the base masses rise, as a share of the height', 'base height'),
  lumps: num(0.55, 0, 1, 'how lumpy the base masses are', 'base lumps'),
  offshoots: int(3, 0, 8, 'small pale offshoots round the base', 'offshoots'),
  offshootHeight: num(0.13, 0.05, 0.25, 'offshoot height, as a share of the height', 'offshoot height'),
  colStalkBase: colr('#2c5136', 'the stalk at the foot (deep green)', 'stalk foot'),
  colStalk: colr('#79a36c', 'the stalk (sage green)', 'stalk'),
  colBulb: colr('#e5803f', 'the bulb (orange)', 'bulb'),
  colTip: colr('#f8c9a0', 'the bulb ridges and cap (pale peach)', 'bulb tip'),
  colValley: colr('#173326', 'deep in the stalk ribs', 'rib valleys'),
  colMound: colr('#e2792b', 'the porous base', 'base'),
  colOffshoot: colr('#efc79e', 'the offshoots', 'offshoots'),
  gradientAt: num(0.9, 0.6, 1.1, 'where the green turns orange, as a share of the stalk', 'gradient height'),
  curvShade: num(0.7, 0, 1, 'how strongly the surface bend shades it (valleys deeper, crests lighter)', 'curvature shading'),
  gloss: num(0.75, 0, 1, 'how glossy the skin is', 'gloss'),
  sheen: num(0.35, 0, 1, 'soft sheen at the silhouette', 'sheen'),
  ...roundRows('siphon colony', livingLike),
  through: num(1.1, 0, 3, 'light through the thin bulb skin', 'light through'),
  throughBody: num(1, 0, 2, 'the body the light goes through: 0 a thin sheet, 1 a thick body, 2 a far wrap', 'light body'),
  pores: num(0.8, 0, 1, 'pores on the base', 'pores'),
  poreSize: num(0.12, 0.03, 0.4, 'pore size (m)', 'pore size'),
  striation: num(0.5, 0, 1, 'fine lines along the ribs', 'striation'),
  glow: num(0.15, 0, 1, 'inner glow of the bulbs and the throats', 'inner glow'),
  sway: num(0, 0, 1, 'sway in the wind (0 = the still variation, the one meshlets and carpets draw)', 'sway'),
  seed: int(7, 1, 99999, 'seed', 'seed'),
};
export const SIPHON_DEFAULTS = Object.fromEntries(Object.entries(SIPHON_SCHEMA).map(([k, d]) => [k, d.default]));
export const SIPHON_PRESETS = {
  'Siphon colony': { knobs: {}, about: 'two inflated ribbed bulbs on flowing green stalks over a porous orange base' },
  'Tall (slender)': { knobs: { height: 19, bulbDiameter: 4.4, neck: 0.18, bulbTall: 1.3, lean: 0.12, sweep: 0.65, baseWidth: 12, mounds: 3, seed: 11 }, about: 'tall slender towers, small high bulbs' },
  'Stout (wide)': { knobs: { height: 10, bulbDiameter: 8, neck: 0.3, bulbTall: 1.0, flare: 2.1, spacing: 0.5, baseWidth: 22, mounds: 5, lean: 0.12, seed: 23 }, about: 'short and wide, big bulbs on thick stalks' },
  'Multi-cluster': { knobs: { bulbs: 5, height: 13, bulbDiameter: 4.8, shrink: 0.12, spacing: 0.55, lean: 0.22, baseWidth: 19, mounds: 6, offshoots: 4, seed: 31 }, about: 'three to five bulbs fused at one base' },
  'Young (small)': { knobs: { height: 8, bulbDiameter: 3, bulbs: 2, ribs: 28, neck: 0.24, baseWidth: 10, mounds: 2, offshoots: 2, moundHeight: 0.07, seed: 5 }, about: 'a young colony, small bulbs' },
  'Swaying': { knobs: { sway: 0.6 }, about: 'the moving variation: the towers lean in the wind (off meshlets; the still one is the default)' },
};
export const SIPHON_ROLES = { stalkFoot: '#2c5136', stalk: '#79a36c', bulb: '#e5803f', tip: '#f8c9a0', base: '#e2792b' };
export const SIPHON_PARTS = ['foot', 'stalk', 'bulb', 'mouth', 'base', 'offshoot', 'collar', 'bud'];
/** the levels by screen size: sides per rib, rings along a tower, the base and offshoot grids */
export const SIPHON_LEVELS = [
  { name: 'full', perRib: 3, rings: 110, mRings: 12, mSegs: 40, oSides: 30, oRings: 34, throat: 16, bud: [5, 9], frill: 5 },
  { name: 'mid', perRib: 1.25, rings: 44, mRings: 7, mSegs: 20, oSides: 14, oRings: 16, throat: 7, bud: [3, 6], frill: 3 },
  { name: 'far', perRib: 0.5, rings: 20, mRings: 4, mSegs: 12, oSides: 6, oRings: 8, throat: 3, bud: null, frill: 2 },
];
export const siphonKnobs = (k) => knobsOf(SIPHON_SCHEMA, k);

/** a tower: one skin that climbs its spine, swells, draws in to a neck, rolls open at the mouth and runs back down inside as the throat. o: { sp, Di (bulb across), rs (waist), rf (foot), ub (where the bulb starts), M (sides), throat (rows), part (offset for the young), ... } */
function tower(B, K, o) {
  const { sp, len, Di, rs, rf, ub, footU, wU, M, seed, ph, N } = o, S = sp.length - 1, F = frames(sp), Rb = Di / 2, L = K.lip, mr = Rb * clamp(0.09 + K.cap * 2.2, 0.15, 0.48), tw = Math.max(rs * 0.02, mr * 0.09);
  const tMax = lerp(0.44, 0.33, K.bulbPoint), pw = Math.log(0.5) / Math.log(tMax), tN = 0.86, pet = 5 + Math.round(((seed * 977) % 1) * 3), T = Math.max(3, o.throat);
  const P = [[0, rf], [footU * 0.35, rf * 0.7], [footU, rs * 1.32], [lerp(footU, wU, 0.5), rs * 1.06], [wU, rs], [lerp(wU, ub, 0.6), rs * 1.12], [ub, rs * 1.7], [ub + (1 - ub) * 0.25, rs * 1.5], [1, rs * 0.4]];
  const open = (t) => sstep(tN - 0.04, 1, t);
  const smooth = (u) => { const st = Math.max(1e-4, catmull(P, u)); if (u <= ub) return st; const t = (u - ub) / (1 - ub), to = Math.min(1, t / 0.985), on = Rb * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(to, pw))), to < tMax ? 1.1 : lerp(0.72, 1.05, K.bulbPoint));
    const e = open(t), nk = mr * sstep(0.45, tN, t) * (1 + (0.35 + 0.9 * L) * e * e); return Math.max(1e-4, smax(smax(on * (1 - 0.6 * e), st * (1 - sstep(0.15, 0.7, t)), Rb * 0.14), nk, Rb * 0.035)); };
  const flow = (u, th) => K.ribFlow * (0.35 * Math.sin(u * 4.5 + ph[0]) + 0.25 * u + 0.1 * Math.sin(u * 9 + th * 2 + ph[1])) + 0.03 * Math.sin(th * 3 + ph[1]);   /* also in uv.x, so the shader's fine lines run along the ribs */
  /* the ribs: they wander, some swell where others fade, and every third is a strong one, so the skin is pleated and never combed */
  const skin = (u, th, e) => {
    const t = u < ub ? 0 : (u - ub) / (1 - ub), thf = th + flow(u, th);
    const g = Math.pow(Math.abs(Math.sin(N * thf * 0.5)), 1 / (1 + K.ribSharp)), big = Math.pow(0.5 + 0.5 * Math.cos((N / 3) * thf + ph[2]), 1.3), life = 0.65 + 0.5 * Math.sin(th * 5 + u * 7 + ph[3]) * Math.sin(th * 2 - u * 5 + ph[4]);
    const amp = (u < ub ? K.ribDepth : lerp(K.ribDepth, K.bulbRibDepth * 1.25, sstep(0, 0.22, t))) * (1 - 0.15 * e), body = u < ub ? 0 : Math.sin(Math.PI * clamp(t / tN, 0, 1));
    return (1 + amp * life * (g - 0.6) * 2) * (1 + K.bulbRibDepth * 0.9 * body * (big - 0.45)) * (1 + 0.045 * body * Math.sin(th * 2 + ph[5] + u * 4) + 0.03 * body * Math.sin(th * 3 - u * 6 + ph[0]));
  };
  const foot = (u, th) => { if (u >= footU) return 1; const e = Math.pow(1 - u / footU, 1.6), lobe = K.feet > 0 ? Math.pow(0.5 + 0.5 * Math.cos(K.feet * th + ph[2] + 0.5 * Math.sin(th * 2 + ph[3])), 1.4) : 1; return (1 - K.footDepth * 0.55 * e * (1 - Math.sqrt(lobe))) * (1 + 0.18 * e * Math.sin(th * 3 + ph[4])); };
  const petal = (th) => 0.62 * Math.cos(pet * th + ph[1]) + 0.26 * Math.cos((pet * 2 + 1) * th + ph[3]) + 0.12 * Math.sin(pet * 5 * th + ph[5]);
  const frame = (s) => { const x = clamp(s, 0, 1) * S, k = Math.min(S - 1, Math.floor(x)), f = x - k, a = F[k], b = F[k + 1], q = (n) => [0, 1, 2].map((i) => lerp(a[n][i], b[n][i], f)); return { p: q('p'), N: q('N'), B: q('B'), T: q('T') }; };
  const put = (s, r, th, lift) => { const f = frame(s), c = Math.cos(th) * r, d = Math.sin(th) * r; const q = [0, 1, 2].map((i) => f.p[i] + f.N[i] * c + f.B[i] * d + f.T[i] * lift); q[1] = Math.max(q[1], -0.03 * K.height); return q; };   /* a leaning foot never dips far under the ground: the whole colony stands on one level */
  const lipR = smooth(1), scal = (e, th) => 1 + e * L * 0.2 * petal(th), up = (e, th) => mr * L * e * e * (0.55 * petal(th) - 0.35);
  /* the way down: over the lip, in to the neck, then the throat opens inside the bulb and closes */
  const down = (q) => { const d = q * 0.62, t = 1 - d; const inn = q < 0.12 ? lerp(lipR - tw, mr * 0.86, sstep(0, 0.12, q)) : mr * (0.86 - 0.16 * sstep(0.12, 0.3, q)) * Math.sqrt(Math.max(0, 1 - Math.pow(clamp((q - 0.3) / 0.7, 0, 1), 2.2))); return { t, r: Math.max(1e-4, inn) }; };
  const rows = S + 2 + T, W = o.part ?? 0;
  grid(B, rows, M, (k, j) => {
    const th = (j % M) / M * TAU;
    if (k <= S) { const u = k / S, t = u < ub ? 0 : (u - ub) / (1 - ub), e = u < ub ? 0 : open(t), r = smooth(u) * skin(u, th, e) * foot(u, th) * scal(e, th), part = W || (u < footU ? 0 : u < ub ? 1 : t < 0.8 ? 2 : 3);
      return { p: put(u, r, th, up(e, th)), part, along: u, thick: u < ub * 0.9 ? 0.85 : lerp(0.72, 0.48, e), fs: Math.max(0.03, Math.PI * smooth(u) / N * (u < ub ? 2 : 3)), seed, u: j / M + flow(u, th) / TAU, v: u }; }
    const q = k - S; if (q <= 1) return { p: put(1, (lipR - tw * 0.45) * scal(1, th), th, up(1, th) + tw * 0.55), part: W || 3, along: 1, thick: 0.42, fs: tw * 2, seed, u: j / M + flow(1, th) / TAU, v: 1 };
    const g = (q - 1) / (T + 1), d = down(g), e = open(d.t); return { p: put(ub + (1 - ub) * d.t, d.r * scal(e, th) * (1 + 0.05 * Math.cos(N * 0.5 * th) * (1 - g)), th, up(e, th)), part: W || 3, along: 1 + g, thick: 0.55, fs: mr, seed, u: j / M + flow(1, th) / TAU, v: 1 - g * 0.3 };
  }, { wrap: true, pole: F[S].T });
  return { frame, smooth, skin, mr, ub, Rb };
}
/** the side mouth: a short curved pipe out of the shoulder, open the same way */
function spout(B, K, t, th, o) {
  const s = t.ub + (1 - t.ub) * 0.6, f = t.frame(s), R0 = t.smooth(s), out = [0, 1, 2].map((i) => f.N[i] * Math.cos(th) + f.B[i] * Math.sin(th)), at = (r, l) => [0, 1, 2].map((i) => f.p[i] + out[i] * r + f.T[i] * l), r = t.mr * (0.45 + 0.4 * K.spout), h = t.Rb * (0.32 + 0.4 * K.spout);
  const sp = spineBezier(at(R0 * 0.55, -h * 0.2), at(R0 * 1.0, 0), at(R0 + h * 0.62, h * 0.12), at(R0 + h * 0.72, h * 0.85), o.rings), F = frames(sp), S = sp.length - 1, T = Math.max(3, o.throat >> 1), tw = r * 0.14, pet = 5, lipR = r * (1.25 + 0.7 * K.lip);
  const petal = (a) => Math.cos(pet * a + o.ph) + 0.35 * Math.cos(11 * a + o.ph * 2), M = o.sides, W = o.part ?? 0;
  grid(B, S + 1 + T, M, (k, j) => {
    const a = (j % M) / M * TAU, inn = k > S, g = inn ? (k - S) / (T + 1) : 0, u = inn ? 1 - g * 0.7 : k / S, e = sstep(0.7, 1, u), f1 = F[Math.round(u * S)], rib = 1 + 0.07 * Math.pow(Math.abs(Math.sin(a * o.ribs * 0.5)), 0.6);
    let R = lerp(r * lerp(2.1, 1, sstep(0, 0.45, u)), lipR, e * e) * rib; if (inn) R = Math.max(1e-4, (R - tw) * Math.sqrt(Math.max(0, 1 - Math.pow(g, 4)))); R *= 1 + e * K.lip * 0.16 * petal(a); const l = r * K.lip * e * e * (0.35 * petal(a) - 0.2);
    return { p: [0, 1, 2].map((i) => f1.p[i] + f1.N[i] * Math.cos(a) * R + f1.B[i] * Math.sin(a) * R + f1.T[i] * l), part: W || (u < 0.45 && !inn ? 2 : 3), along: inn ? 1 + g : lerp(t.ub + (1 - t.ub) * 0.62, 1, u), thick: inn ? 0.55 : lerp(0.62, 0.46, e), fs: r, seed: o.seed, u: j / M, v: u };
  }, { wrap: true, pole: F[S].T });
}

/** one level of the colony as plain arrays */
export function siphonMesh(K0, level = 0) {
  const K = siphonKnobs(K0), LV = SIPHON_LEVELS[clamp(level | 0, 0, SIPHON_LEVELS.length - 1)], R = rngOf(K.seed * 7919 + 3), B = mesh(), H = K.height;
  const N = K.ribs, M = Math.max(16, Math.round(N * LV.perRib)), S = LV.rings, a0 = R() * TAU, towers = [];
  // ---- the towers, leaning out from the colony's middle
  for (let i = 0; i < K.bulbs; i++) {
    const f = Math.pow(1 - K.shrink, i) * (1 + (R() - 0.5) * 0.08), Hi = H * (i === 0 ? 1 : f * (0.92 + R() * 0.08)), Di = K.bulbDiameter * (i === 0 ? 1 : f), ph = Array.from({ length: 6 }, () => R() * TAU);
    const ang = K.bulbs === 1 ? a0 : a0 + i * 2.39996 + (R() - 0.5) * 0.4, ring = K.bulbs === 1 ? 0 : Di * K.spacing * (0.7 + 0.25 * Math.sqrt(i)) * (i === 0 ? 0.6 : 1), out = [Math.cos(ang), 0, Math.sin(ang)], side = [-out[2], 0, out[0]];
    const b = [out[0] * ring, -0.02 * H, out[2] * ring], lean = K.lean * Hi * (K.bulbs === 1 ? 0.5 : 1), sw = K.sweep * Hi * 0.12, wob = (R() - 0.5) * 0.25 * Hi * K.sweep;
    const top = [b[0] + out[0] * lean + side[0] * wob * 0.3, Hi, b[2] + out[2] * lean + side[2] * wob * 0.3];
    const p1 = [b[0] - out[0] * sw + side[0] * wob, Hi * 0.32, b[2] - out[2] * sw + side[2] * wob], p2 = [top[0] - out[0] * lean * 0.25, Hi * 0.62, top[2] - out[2] * lean * 0.25];
    const sp = spineBezier(b, p1, p2, top, S), len = sp.length_, bulbH = Math.min(len * 0.6, Di * K.bulbTall * 1.12), ub = 1 - bulbH / len, rs = Di * K.neck, rf = rs * K.flare, footU = Math.min(0.2, 1.4 * rf / len), seed = R();
    const t = tower(B, K, { sp, len, Di, rs, rf, ub, footU, wU: ub * K.waistAt, M, N, seed, ph, throat: LV.throat });
    if (K.spout > 0) spout(B, K, t, ph[0] + (i ? 2.1 : 0), { rings: Math.max(6, LV.throat), throat: LV.throat, sides: Math.max(8, Math.round(M * 0.4)), ribs: 18, ph: ph[3], seed });
    /* the collar: a ruffled sheet that hangs from under the bulb, its waves growing to the rim */
    if (K.collar > 0) { const f0 = t.frame(ub * 0.97), r0 = t.smooth(ub * 0.97) * 0.9, w = Di * (0.1 + 0.2 * K.collar), nW = 9 + Math.round(R() * 4), q = R() * TAU, cM = Math.max(18, Math.round(M * 1.6)), nP = Math.floor(cM / 5), cS = LV.frill * 2;
      slab(B, cS, cM, (k, j) => { const v = k / cS, a = (j % cM) / cM * TAU, wv = Math.sin(nW * a + q) + 0.45 * Math.sin((nW * 2 + 1) * a + q * 2.3), r = r0 + w * (v * (1 - 0.12 * v) + 0.1 * v * v * Math.sin(3 * a + q)), l = -w * 0.55 * v * v + w * 0.26 * K.collar * Math.pow(v, 1.5) * wv + w * 0.12 * Math.sin(Math.PI * v) + w * 0.035 * Math.sqrt(v) * (Math.pow(Math.abs(Math.sin(nP * a * 0.5 + 0.5 * Math.sin(3 * a + q))), 0.7) - 0.6);   /* fine pleats run out to the rim */
        return { p: [0, 1, 2].map((x) => f0.p[x] + f0.N[x] * Math.cos(a) * r + f0.B[x] * Math.sin(a) * r + f0.T[x] * l), t: Math.max(0.004 * Di, 0.03 * Di * (1 - 0.8 * v)), part: 6, along: v, thick: lerp(0.7, 0.44, v), fs: w * 0.12, seed, u: j / cM, v }; }, { wrap: true, pole: f0.T }); }
    towers.push({ b, rf, Hi, ub, len });
  }
  // ---- the base: soft masses round the feet, crowded with round buds
  const W2 = K.baseWidth * 0.5, G = [];
  for (let i = 0; i < K.mounds; i++) {
    const t = towers[i % towers.length], a = a0 + i * 2.1 + R() * 1.2, dr = R(), s = (0.6 + 0.6 * R()) * W2 * 0.32, d = lerp(t.rf * 0.6, Math.min(W2 * 0.55, t.rf + s * 0.45), dr), c = [t.b[0] + Math.cos(a) * d, 0, t.b[2] + Math.sin(a) * d], Q = rngOf(K.seed * 131 + i * 17 + 5);   /* the buds draw their own numbers: a level without them grows the same colony */
    const rz = s * (0.7 + 0.4 * R()), h = K.moundHeight * H * (0.55 + 0.6 * R()) * (1 - 0.3 * d / W2) * 0.8;
    const v0 = mound(B, { c, rx: s, rz, h, lumps: K.lumps * 0.7, scale: Math.max(0.3, s * 0.35), rings: LV.mRings, segs: LV.mSegs, part: 4, seed: K.seed + i * 13, seed01: R(), lobes: 2 + (i % 3), lobeDepth: 0.16, thick: 0.9, round: 0.9, sink: 0.03 * H });
    /* the buds sit on the mound itself: a point of its skin, a little out along its normal */
    const n = LV.bud ? Math.round(K.buds * 210) : 0, r0 = Math.min(s, rz) * 0.13, W1 = LV.mSegs + 1; for (let b = 0; b < n; b++) {
      const q = Math.sqrt((b + 0.5) / n), y = Math.min(LV.mRings - 1.001, Math.asin(q) * 2 / Math.PI * LV.mRings), x = (((b * 0.381966 + 0.04 * Q()) % 1) * LV.mSegs), k = Math.floor(y), j = Math.floor(x), fy = y - k, fx = x - j, at = (A) => [0, 1, 2].map((q3) => { const g = (kk, jj) => A[(v0 + kk * W1 + jj) * 3 + q3]; return lerp(lerp(g(k, j), g(k, j + 1), fx), lerp(g(k + 1, j), g(k + 1, j + 1), fx), fy); });
      const p = at(B.pos), nn = at(B.nrm), r = r0 * (0.35 + 1.15 * Math.pow(Q(), 3)) * (1.2 - 0.6 * q); G.push({ p: [p[0] + nn[0] * r * 0.4, p[1] + nn[1] * r * 0.4, p[2] + nn[2] * r * 0.4], r, squash: 0.95 + 0.4 * Q(), part: 7, seed: Q(), thick: 0.55 }); }
  }
  if (LV.bud && G.length) beads(B, G, { rings: LV.bud[0], segs: LV.bud[1] });
  // ---- the young: the same tower, small, round the base's edge
  for (let i = 0; i < K.offshoots; i++) {
    const a = a0 + Math.PI * 0.6 + i * 1.3 + R() * 0.6, d = W2 * (0.3 + 0.4 * R()), h = K.offshootHeight * H * (0.7 + 0.7 * R()), c = [Math.cos(a) * d, -0.05 * h, Math.sin(a) * d], tl = 0.25 + 0.3 * R(), tx = Math.cos(a) * h * tl, tz = Math.sin(a) * h * tl, ph = Array.from({ length: 6 }, () => R() * TAU), seed = R();
    const sp = spineBezier(c, [c[0] - tx * 0.3, h * 0.35, c[2] - tz * 0.3], [c[0] + tx * 0.6, h * 0.7, c[2] + tz * 0.6], [c[0] + tx, h, c[2] + tz], LV.oRings), Di = h * (0.42 + 0.16 * R()), rs = Di * 0.24;
    tower(B, { ...K, cap: Math.max(0.12, K.cap), feet: 0 }, { sp, len: sp.length_, Di, rs, rf: rs * 2, ub: 0.4, footU: 0.14, wU: 0.22, M: LV.oSides, N: Math.max(6, Math.round(N * 0.3)), seed, ph, throat: Math.max(3, LV.throat >> 1), part: 5 });
  }
  // ---- colour: the stalk melts into the bulb, the bulb pales to its mouth, the throat falls dark; the young and the buds are the same family, paler
  const cSB = hex(K.colStalkBase), cS = hex(K.colStalk), cBu = hex(K.colBulb), cT = hex(K.colTip), cV = hex(K.colValley), cM = hex(K.colMound), cO = hex(K.colOffshoot), dim = (c, k) => c.map((x) => x * k), rich = (c, k) => { const y = 0.21 * c[0] + 0.72 * c[1] + 0.07 * c[2]; return c.map((x) => Math.max(0, y + (x - y) * k)); }, cDeep = dim(rich(cBu, 1.35), 0.3), cThroat = dim(rich(mix3(cBu, cM, 0.5), 1.5), 0.16);
  const m = finish(B, (v, c) => {
    let C, o = 1; const p = c.part, u = c.along, g0 = towers[0]?.ub ?? 0.6, gA = g0 * K.gradientAt;
    if (p <= 3 || p === 5) {
      const young = p === 5, w0 = young ? 0.15 : gA * 0.72, w1 = young ? 0.55 : Math.min(0.98, gA + (1 - g0) * 0.42), t = clamp((u - g0) / (1 - g0), 0, 1);
      C = u < w0 ? mix3(cSB, cS, sstep(0, w0, u)) : mix3(cS, young ? mix3(cO, cBu, 0.35) : cBu, sstep(w0, w1, u)); C = mix3(C, cT, 0.12 * sstep(0.3, 0.8, t) + 0.42 * sstep(0.9, 1, t));
      if (u > 1) C = mix3(mix3(cBu, cT, 0.3), cThroat, sstep(1.02, 1.32, u));
      else { const valley = mix3(cV, cDeep, sstep(w0, w1, u)); C = curvShade(C, c.curv, valley, K.curvShade, 0.55); if (c.curv > 0 && u > w0) C = mix3(C, cT, K.curvShade * Math.min(1, c.curv) * 0.14); }
      o = u > 1 ? lerp(0.8, 0.12, sstep(1, 1.45, u)) : lerp(0.4, 1, sstep(0, H * (young ? 0.02 : 0.06), c.y)) * (1 - 0.5 * K.curvShade * Math.pow(Math.max(0, -c.curv), 1.2)) * (young ? 1 : 1 - 0.35 * sstep(0.12, 0, Math.abs(u - g0 * 0.93)) * (K.collar > 0 ? 1 : 0));
    } else if (p === 6) { C = mix3(mix3(dim(cBu, 0.6), cBu, sstep(0, 0.5, u)), cT, 0.75 * sstep(0.55, 1, u)); C = curvShade(C, c.curv, cDeep, K.curvShade, 0.55); o = lerp(0.45, 1, sstep(0, 0.6, u)); }
    else if (p === 7) { const s = c.seed; C = mix3(mix3(cM, dim(cM, 0.45), 1 - sstep(0.1, 0.65, u)), s > 0.72 ? cO : cT, sstep(0.6, 1, u) * (0.25 + 0.6 * s)); o = lerp(0.3, 1, sstep(0.15, 0.8, u)); }
    else { C = curvShade(mix3(dim(cM, 0.6), cM, 0.5 * c.along), c.curv, mix3(cM, cV, 0.6), K.curvShade, 0.4); o = lerp(0.35, 0.8, sstep(0, H * 0.04, c.y)) * (1 - 0.45 * Math.max(0, -c.curv)); }
    const j = (c.seed - 0.5) * 0.16; return { c: [C[0] * (1 + j), C[1] * (1 - j * 0.35), C[2] * (1 - j * 0.6)], o };
  }, SIPHON_PARTS);
  m.level = LV.name; m.K = K; return m;
}
