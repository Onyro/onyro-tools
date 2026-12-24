// alien-sheets/siphon.js: THE BULBOUS SIPHON COLONY. A fused colony of 1 to 5 fluid towers, 8 to 20 m: each an inflated, finely ribbed onion bulb with a small glossy cap at its tip, on a flowing ribbed stalk that narrows at the waist and flares at the foot into ribbed feet; a soft porous orange base of fused mounds round the feet, a few small pale offshoots. Green stalks grade into orange bulbs; glossy, slightly translucent skin. Blocks (blocks.js): each tower is ONE sweep along a curving spine whose profile flares (foot), narrows (waist), swells (bulb) and closes (cap), ribbed by one rib function; the base is mounds (pores in the material); the offshoots are small closed sweeps. the method is ours.
import { livingLike } from '../../shading/living-skin.js'; import { roundRows } from '../../shading/look-rounds.js';   /* the living skin's four sliders */
import { mesh, sweep, mound, finish, spineBezier, catmull, rngOf, hex, mix3, sstep, clamp, lerp, smax, curvShade, knobsOf, num, int, colr, TAU } from './blocks.js';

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
  cap: num(0.09, 0.03, 0.18, 'the glossy cap at the bulb tip, as a share of the bulb', 'cap size'),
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
  glow: num(0, 0, 1, 'inner glow of the bulbs', 'inner glow'),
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
export const SIPHON_PARTS = ['foot', 'stalk', 'bulb', 'cap', 'base', 'offshoot'];
/** the levels by screen size: sides per rib, rings along a tower, the base and offshoot grids */
export const SIPHON_LEVELS = [
  { name: 'full', perRib: 3, rings: 96, mRings: 12, mSegs: 36, oSides: 10, oRings: 14 },
  { name: 'mid', perRib: 1.25, rings: 40, mRings: 7, mSegs: 20, oSides: 6, oRings: 7 },
  { name: 'far', perRib: 0.5, rings: 18, mRings: 4, mSegs: 12, oSides: 4, oRings: 4 },
];
export const siphonKnobs = (k) => knobsOf(SIPHON_SCHEMA, k);

/** one level of the colony as plain arrays */
export function siphonMesh(K0, level = 0) {
  const K = siphonKnobs(K0), LV = SIPHON_LEVELS[clamp(level | 0, 0, SIPHON_LEVELS.length - 1)], R = rngOf(K.seed * 7919 + 3), B = mesh(), H = K.height;
  const N = K.ribs, M = Math.max(16, Math.round(N * LV.perRib)), S = LV.rings, a0 = R() * TAU, towers = [];
  // ---- the towers: one sweep each, base on a small ring, leaning out from the colony's middle
  for (let i = 0; i < K.bulbs; i++) {
    const f = Math.pow(1 - K.shrink, i) * (1 + (R() - 0.5) * 0.08), Hi = H * (i === 0 ? 1 : f * (0.92 + R() * 0.08)), Di = K.bulbDiameter * (i === 0 ? 1 : f), ph = Array.from({ length: 6 }, () => R() * TAU);
    const ang = K.bulbs === 1 ? a0 : a0 + i * 2.39996 + (R() - 0.5) * 0.4, ring = K.bulbs === 1 ? 0 : Di * K.spacing * (0.7 + 0.25 * Math.sqrt(i)) * (i === 0 ? 0.6 : 1), out = [Math.cos(ang), 0, Math.sin(ang)], side = [-out[2], 0, out[0]];
    const b = [out[0] * ring, -0.02 * H, out[2] * ring], lean = K.lean * Hi * (K.bulbs === 1 ? 0.5 : 1), sw = K.sweep * Hi * 0.12, wob = (R() - 0.5) * 0.25 * Hi * K.sweep;
    const top = [b[0] + out[0] * lean + side[0] * wob * 0.3, Hi, b[2] + out[2] * lean + side[2] * wob * 0.3];
    const p1 = [b[0] - out[0] * sw + side[0] * wob, Hi * 0.32, b[2] - out[2] * sw + side[2] * wob], p2 = [top[0] - out[0] * lean * 0.25, Hi * 0.62, top[2] - out[2] * lean * 0.25];
    const sp = spineBezier(b, p1, p2, top, S), len = sp.length_;
    const bulbH = Math.min(len * 0.55, Di * K.bulbTall), ub = 1 - bulbH / len, rs = Di * 0.5 * K.neck * 2, rf = rs * K.flare, Rb = Di * 0.5, capR = Di * K.cap, footU = Math.min(0.2, 1.4 * rf / len);
    const wU = ub * K.waistAt, tMax = lerp(0.42, 0.3, K.bulbPoint), pw = Math.log(0.5) / Math.log(tMax), cw = Math.min(0.3, capR * 1.15 / bulbH), tEnd = 1 - cw * 0.55;
    const P = [[0, rf], [footU * 0.35, rf * 0.72], [footU, rs * 1.35], [lerp(footU, wU, 0.5), rs * 1.08], [wU, rs], [lerp(wU, ub, 0.6), rs * 1.15], [ub, rs * 1.85], [ub + (1 - ub) * 0.25, rs * 1.6], [1, rs * 0.4]];
    /* the bulb: an onion sin(pi t^p)^q (widest at tMax, pointing to the cap), the stalk running on inside it, the cap a small round knob above, joined by smooth maxima (a soft crease) */
    const radius = (u) => { const st = Math.max(0.0001, catmull(P, u)); if (u <= ub) return st; const t = (u - ub) / (1 - ub), to = Math.min(1, t / tEnd), on = Rb * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(to, pw))), to < tMax ? 1.25 : lerp(0.62, 0.9, K.bulbPoint));
      const cap = capR * Math.sqrt(Math.max(0, 1 - Math.pow((t - (1 - cw)) / cw, 2))); return Math.max(0.0001, smax(smax(on, st * (1 - sstep(0.15, 0.7, t)), Rb * 0.16), cap, capR * 0.12)); };
    const capU = ub + (1 - ub) * (1 - cw * 1.25), NR = N;
    const prof = (u, th) => {
      let r = radius(u);
      const yn = u, thf = th + K.ribFlow * (0.35 * Math.sin(yn * 4.5 + ph[0]) + 0.25 * yn) + 0.03 * Math.sin(th * 3 + ph[1]);
      const g = Math.pow(Math.abs(Math.sin(NR * thf * 0.5)), 1 / (1 + K.ribSharp)), amp = u < ub ? K.ribDepth : lerp(K.ribDepth, K.bulbRibDepth, sstep(ub, ub + (1 - ub) * 0.2, u)) * (1 - sstep(capU - 0.02, capU, u));
      const e = u < footU ? Math.pow(1 - u / footU, 1.6) : 0, lobe = K.feet > 0 ? Math.pow(0.5 + 0.5 * Math.cos(K.feet * th + ph[2] + 0.5 * Math.sin(th * 2 + ph[3])), 1.4) : 1;
      if (e > 0) r *= (1 - K.footDepth * 0.55 * e * (1 - Math.sqrt(lobe))) * (1 + 0.18 * e * Math.sin(th * 3 + ph[4]));
      return r * (1 + amp * (1 + 0.6 * e) * (g - 0.6) * 2) * (1 + 0.025 * Math.sin(th * 2 + ph[5] + u * 5));
    };
    const partAt = (u) => (u < footU ? 0 : u < ub ? 1 : u < capU ? 2 : 3), seed = R();
    sweep(B, sp, prof, { sides: M, partAt, close: true, closeOut: capR * 0.15, seed, along: (u) => u, thick: (u) => (u < ub * 0.9 ? 0.85 : u < capU ? 0.32 : 0.45), fs: (u) => Math.max(0.05, Math.PI * radius(u) / NR * (u < ub ? 2 : 3)) });
    towers.push({ b, rf, Hi, ub, len, capU });
  }
  // ---- the base: porous masses round the feet, inside the base width
  const W2 = K.baseWidth * 0.5;
  for (let i = 0; i < K.mounds; i++) {
    const t = towers[i % towers.length], a = a0 + i * 2.1 + R() * 1.2, d = lerp(t.rf * 0.6, W2 * 0.55, R()), c = [t.b[0] + Math.cos(a) * d, 0, t.b[2] + Math.sin(a) * d];
    const s = (0.6 + 0.6 * R()) * W2 * 0.32, h = K.moundHeight * H * (0.55 + 0.6 * R()) * (1 - 0.3 * d / W2);
    mound(B, { c, rx: s, rz: s * (0.7 + 0.4 * R()), h, lumps: K.lumps, scale: Math.max(0.3, s * 0.35), rings: LV.mRings, segs: LV.mSegs, part: 4, seed: K.seed + i * 13, seed01: R(), lobes: 2 + (i % 3), lobeDepth: 0.22, thick: 1, round: 1.1 });
  }
  // ---- the offshoots: small closed sweeps with a swollen tip, near the base's edge
  for (let i = 0; i < K.offshoots; i++) {
    const a = a0 + Math.PI * 0.6 + i * 1.3 + R() * 0.6, d = W2 * (0.25 + 0.35 * R()), h = K.offshootHeight * H * (0.6 + 0.6 * R()), r = h * 0.07, c = [Math.cos(a) * d, -0.05 * h, Math.sin(a) * d], tilt = (R() - 0.5) * 0.4 * h;
    const sp = spineBezier(c, [c[0], h * 0.4, c[2]], [c[0] + tilt * 0.6, h * 0.8, c[2] + tilt * 0.3], [c[0] + tilt, h, c[2] + tilt * 0.5], LV.oRings);
    const P = [[0, r * 1.8], [0.12, r], [0.75, r * 0.92], [0.88, r * 1.18], [0.96, r * 0.9], [1, 0.0001]];
    sweep(B, sp, (u) => catmull(P, u), { sides: LV.oSides, part: 5, close: true, closeOut: r * 0.2, seed: R(), along: (u) => u, thick: () => 0.45, fs: () => r });
  }
  // ---- colour: green stalk grading to orange bulb, curvature in the ribs, pores in the material
  const cSB = hex(K.colStalkBase), cS = hex(K.colStalk), cBu = hex(K.colBulb), cT = hex(K.colTip), cV = hex(K.colValley), cM = hex(K.colMound), cO = hex(K.colOffshoot), cBv = mix3(cBu, [0.25, 0.05, 0.01], 0.55);
  const m = finish(B, (v, c) => {
    let C, o = 1; const p = c.part, u = c.along;
    if (p <= 3) {
      const g0 = towers[0]?.ub ?? 0.6, gA = g0 * K.gradientAt;
      C = u < gA * 0.55 ? mix3(cSB, cS, sstep(0, gA * 0.55, u)) : mix3(cS, cBu, sstep(gA * 0.9, Math.min(0.999, gA + (1 - g0) * 0.25), u));
      if (p === 3) C = mix3(cBu, cT, 0.75);
      const valley = u < g0 ? cV : cBv; C = curvShade(C, c.curv, valley, K.curvShade, u < g0 ? 0.45 : 0.6);
      if (p >= 2 && c.curv > 0) C = mix3(C, cT, K.curvShade * Math.min(1, c.curv) * 0.35);
      o = lerp(0.45, 1, sstep(0, H * 0.06, c.y)) * (1 - 0.5 * K.curvShade * Math.pow(Math.max(0, -c.curv), 1.2));
    } else if (p === 4) { C = curvShade(mix3(cM, cT, 0.15 * c.along), c.curv, mix3(cM, [0.2, 0.04, 0], 0.6), K.curvShade, 0.4); o = lerp(0.5, 1, sstep(0, H * 0.04, c.y)) * (1 - 0.45 * Math.max(0, -c.curv)); }
    else { C = mix3(mix3(cO, cM, 0.35), cO, sstep(0, 0.4, c.along)); o = lerp(0.6, 1, c.along); }
    const j = (c.seed - 0.5) * 0.08; return { c: [C[0] * (1 + j), C[1] * (1 + j * 0.5), C[2]], o };
  }, SIPHON_PARTS);
  m.level = LV.name; m.K = K; return m;
}
