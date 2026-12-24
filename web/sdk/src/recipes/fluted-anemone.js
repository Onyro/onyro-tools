// fluted-anemone.js: THE FLUTED ANEMONE. A sea-anemone-like organism 2 to 8 m tall, 2 to 10 m across: a FLUTED COLUMN (pleated vertical ridges, cloth-like striations, narrowing at the waist) that flows out into a SPREADING BASE split into ridged FEET on the ground, rolls over at the top into a thick CROWN RING, dips into an ORAL DISC with a central opening, and carries a DENSE CROWN OF TENTACLES (tapering, wavy, curling over) in rows. ONE PROFILE CURVE (base flare -> waist -> column top -> lip roll -> disc -> throat) revolved round the axis, its radius modulated by the flute function (pleats: rounded crests, sharp valleys, a slow twist and a cloth-like flow) and, near the ground, by the foot lobes; the tentacles are tubes swept along curling spines from rows on the crown ring. Every vertex carries the shared attributes (sdk/src/attrs/registry.js): Cd (`color`), `curvature` (signed mean curvature measured on the mesh in object space, normalised to -1 hollow.. +1 ridged, fields/loom/prepare.js vertexCurvature; never from screen derivatives), `occlusion` (cavity and ground), `curveu` (0..1 along its part), `partId` (0 base, 1 column, 2 crown ring, 3 oral disc and throat, 4 tentacle), `seed` (per tentacle), `uv` (around, along). The colour is the sheet's gradient (cool teal base -> warm peach crown -> cream tips) shaped by curvature (deeper teal in the flute valleys, lighter crests). Material (one per element, opaque, front side, no vertex colours: meshlet-safe): Cd from the attribute, striations and micro bumps (albedo; a normal perturbation on the hero only, o.bump), light through the thin tentacle tips (materials/blocks/light-through.js), a soft sheen at the rim, cavity AO from `occlusion`. SWAY (positionNode) only when knob sway > 0: the moving variation; sway 0 is the still variation that meshlets, carpets and far copies draw. LEVELS: 0 full, 1 mid, 2 far (FLUTED_LEVELS); the impostor is the LOD service's. FLUTED_SCHEMA, FLUTED_DEFAULTS, FLUTED_PRESETS ({ name: { knobs, about } }), FLUTED_ROLES, FLUTED_LEVELS flutedMesh(K, level = 0) -> { pos, nrm, col, uv, curv, occl, along, part, seed, idx, tris, parts: { name: tris }, size: [w, h, d] } pure JS (Node, workers) flutedGeometry(THREE, K, level = 0) -> BufferGeometry (userData: { tris, parts, level }) flutedMaterial(THREE, TSL, K, { sun, bump, still }) -> MeshStandardNodeMaterial FLUTED_ELEMENT the playground entry (coral/index.js CORAL_ELEMENTS shape, play 'mesh')
import { madeStill } from './still-maker.js';
import { buildSurfaceGraph, vertexCurvature } from '../fields/loom/prepare.js';
import { translucentNodes } from '../materials/blocks/translucent.js';
import { clusterHead } from './components/cluster-head.js';
import { BRANCH_SCHEMA, isBranched, branchSkeleton, tipPlacements, alignPlaces, headBag, matchFoot, decimateBag, tinyTarget, bagOf, mergeHeads, bagGeometry, branchedHeight, branchedReach, TRUNK_SHARE } from './components/tip-heads.js';
import { branchStem, strandCountOf, strandTipFrames } from './components/strand-bundle.js';
import { skinNodes } from '../materials/blocks/skin.js';
import { mulberry32Raw } from '../attrs/noise.js';
import { flagNoRandom } from './norandom.js';
import { coatSkin, macroUniforms, coatKnobs, macroRungs, bendView } from '../shading/close-detail.js'; import { veinTree, ribTilt } from '../shading/vein-tree.js'; import { livingUniforms, applyLiving, livingLike, LIVING_KEYS, livingLean } from '../shading/living-skin.js';
import { BREAKUP_SCHEMA, breakupUniforms, breakupField, surfaceDetail, viewBreakup, partBlend, sanitizeLayers, shadowLean } from '../shading/breakup.js';
import { tagParts, tagColours } from './play-sections.js';
import { partLookNodes, resolveParts, sanitizePartLook } from '../shading/part-look.js';
import { packScalars } from './components/pack-scalars.js';
import { swayOn } from '../fields/breath.js';

const num = (def, min, max, desc, plain, x = {}) => ({ type: 'number', default: def, min, max, desc, plain, ...x });
const int = (def, min, max, desc, plain, x = {}) => ({ type: 'integer', default: def, min, max, desc, plain, ...x });
const colr = (def, desc, plain) => ({ type: 'color', default: def, desc, plain });

export const FLUTED_SCHEMA = {
  height: num(5, 2, 8, 'how tall it stands, ground to the crown ring (m; a person is 1.8 m)', 'height'),
  diameter: num(5, 2, 10, 'how wide the crown spreads, tentacles included (m)', 'diameter'),
  waist: num(0.42, 0.2, 0.85, 'the column at its narrowest, as a share of the crown ring', 'waist'),
  waistAt: num(0.5, 0.3, 0.7, 'how high the waist sits on the column (0 ground, 1 crown)', 'waist height'),
  crownAt: num(0.74, 0.6, 0.9, 'how much of the height is column; the tentacles rise in the rest', 'column share'),
  lean: num(0.06, 0, 0.3, 'how far the crown leans off the base, as a share of the height', 'lean'),
  flutes: int(40, 12, 72, 'pleated ridges round the column', 'flutes'),
  fluteDepth: num(0.12, 0, 0.3, 'how deep the pleats are, as a share of the radius', 'flute depth'),
  fluteSharp: num(1, 0.2, 3, 'how sharp the valleys between the pleats are', 'valley sharpness'),
  twist: num(0.15, -1, 1, 'how far the pleats turn round the column from base to crown (radians)', 'twist'),
  flow: num(0.35, 0, 1, 'how much the pleats wave sideways as they rise, like cloth', 'flow'),
  striation: num(0.6, 0, 1, 'fine cloth-like lines along the pleats', 'striation'),
  bumps: num(0.5, 0, 1, 'fine bumps over the skin (micro texture)', 'bumps'),
  irregular: num(0.4, 0, 1, 'how uneven the column is (organic, never machined)', 'unevenness'),
  baseSpread: num(1.5, 0.8, 3, 'how far the base flows out on the ground, as a share of the crown ring', 'base spread'),
  feet: int(9, 0, 18, 'ridged feet the base splits into', 'feet'),
  footDepth: num(0.55, 0, 1, 'how deep the splits between the feet are', 'foot splits'),
  footHeight: num(0.22, 0.05, 0.45, 'how high up the column the feet reach', 'foot height'),
  lip: num(0.5, 0, 1, 'how thick the crown ring rolls over at the top', 'crown ring'),
  discDepth: num(0.25, 0, 0.6, 'how deep the oral disc dips toward the opening', 'disc depth'),
  mouth: num(0.12, 0.03, 0.4, 'the central opening, as a share of the crown ring', 'opening'),
  tentacles: int(140, 30, 420, 'tentacles in the crown', 'tentacles'),
  rows: int(3, 1, 6, 'rows of tentacles from the rim inward', 'rows'),
  tentLength: num(0.3, 0.08, 0.6, 'tentacle length, as a share of the height', 'tentacle length'),
  lengthVar: num(0.35, 0, 1, 'how much the tentacle lengths differ', 'length variation'),
  tentThick: num(0.017, 0.003, 0.03, 'tentacle radius at the root, as a share of the height', 'tentacle thickness', { label: 'Tentacle width' }),
  taper: num(0.82, 0.3, 0.97, 'how much a tentacle thins toward its tip', 'taper'),
  curl: num(1.5, 0, 2.4, 'how far the tentacle tips curl over and down', 'curl'),
  spread: num(0.85, 0, 1.2, 'how far the tentacles lean out from the crown', 'spread'),
  wave: num(0.4, 0, 1, 'how wavy each tentacle is', 'wave'),
  rootBlend: num(1, 0, 1, 'how far the tentacles grow out of the disc: the flutes run on over the rim, each foot swells and sits on a ridge, its edge melting into the skin (0 as they were, set into the disc)', 'tentacle feet'),
  mouthFolds: num(1, 0, 1, 'puckered folds and a rolled, moist lip round the opening (0 none)', 'lip folds'),
  tipDots: num(0.6, 0, 1, 'small white dots in the skin of the tendrils, thick at the tips and gone by halfway down (0 none)', 'tip dots', { live: true }),
  tipGlint: num(0.5, 0, 1, 'how much the tip dots sparkle: each leans its own way, so only a few catch the light at a time', 'tip glint', { live: true }),
  mouthVeins: num(1, 0, 1, 'veins that branch from the opening out to the tentacles (0 none)', 'mouth veins', { live: true }),
  colBase: colr('#0c4a48', 'colour at the foot (cool deep teal)', 'base'),
  colMid: colr('#3aab9a', 'colour of the column', 'column'),
  colCrown: colr('#e0855a', 'colour of the crown ring and tentacle roots (warm peach)', 'crown'),
  colTip: colr('#f7e4c8', 'colour of the tentacle tips (cream)', 'tips'),
  colValley: colr('#08343a', 'colour deep in the flute valleys', 'valleys'),
  colMouth: colr('#3b1c1e', 'colour of the opening', 'opening colour'),
  gradientAt: num(0.9, 0.5, 1, 'where on the column the teal turns to peach', 'gradient height'),
  curvShade: num(0.7, 0, 1, 'how strongly the surface bend shades it (valleys deeper, crests lighter)', 'curvature shading'),
  ...BREAKUP_SCHEMA,
  through: num(1, 0, 3, 'light through the thin tentacle tips', 'light through'),
  throughBody: num(0, 0, 2, 'the body the light goes through: 0 a thin sheet, 1 a thick body, 2 a far wrap', 'light through', { label: 'Body light' }),
  sheen: num(0.35, 0, 1, 'soft sheen at the silhouette', 'sheen'),
  ...livingLike(),
  sway: num(0, 0, 1, 'tentacles and crown sway (0 = the still variation, the one meshlets and carpets draw)', 'sway'),
  seed: int(7, 1, 99999, 'seed', 'seed'),
  ...BRANCH_SCHEMA,   /* COPY TO TIPS, off by default (components/tip-heads.js) */
};
/* every knob names its section (Shape, Body, Crown, Surface, Colour, Motion; Branching is BRANCH_SCHEMA's); ess is what leads, fine is folded under Fine tuning in its section, every other knob is open (no More); the light-through knobs are the Glow of Colour */
tagParts(FLUTED_SCHEMA, {
  shape: { keys: 'height diameter waist waistAt crownAt lean', ess: 'height diameter waist lean', fine: 'waistAt crownAt' },
  body: { keys: 'flutes fluteDepth fluteSharp twist flow baseSpread feet footDepth footHeight', ess: 'flutes fluteDepth feet', fine: 'fluteSharp footDepth footHeight' },
  crown: { keys: 'lip discDepth mouth rootBlend mouthFolds mouthVeins tentacles rows tentLength lengthVar tentThick taper curl spread wave tipDots tipGlint', ess: 'tentacles tentLength curl', fine: 'lengthVar tentThick taper' },
  surface: { keys: 'striation bumps irregular curvShade', ess: 'striation irregular' },
  colour: { keys: 'colBase colMid colCrown colTip colValley colMouth gradientAt through throughBody sheen livingMarks livingDrift livingWet livingLight breakup breakHue breakValue breakSat breakScale partSoft breakRibs breakCrease breakFacing breakRim breakIri partWave', ess: 'colBase colMid colCrown colTip colValley colMouth', fine: 'throughBody breakup breakHue breakValue breakSat breakScale partSoft breakRibs breakCrease breakFacing breakRim breakIri partWave' },
  motion: { keys: 'sway', ess: 'sway' },
});
tagColours(FLUTED_SCHEMA, { Body: 'colBase colMid colValley', Crown: 'colCrown colMouth', Tips: 'colTip', Glow: 'through throughBody sheen' });
flagNoRandom(FLUTED_SCHEMA, 'anemone');
export const FLUTED_DEFAULTS = { ...Object.fromEntries(Object.entries(FLUTED_SCHEMA).map(([k, d]) => [k, d.default])), partLook: {}, detailLayers: [] };   /* detailLayers: the typed surface layers over the colour breakup (shading/detail-layers.js); partLook: each part's saved look, sparse, see shading/part-look.js; not a slider, so not in the schema */
export const FLUTED_PRESETS = {
  'Fluted anemone': { knobs: {}, about: 'a fluted teal column, a peach crown of curling tentacles' },
  'Tall (narrow)': { knobs: { height: 7.5, diameter: 4, waist: 0.32, waistAt: 0.55, crownAt: 0.8, baseSpread: 1.4, flutes: 44, tentacles: 160, tentLength: 0.2, seed: 11 }, about: 'tall and narrow, a slim waist' },
  'Short (stout)': { knobs: { height: 2.6, diameter: 4.2, waist: 0.68, waistAt: 0.45, crownAt: 0.66, baseSpread: 1.25, flutes: 34, fluteDepth: 0.14, tentacles: 200, tentLength: 0.36, tentThick: 0.018, curl: 1.8, seed: 23 }, about: 'short and stout, a thick column' },
  'Wide (flared base)': { knobs: { height: 4.5, diameter: 6.5, waist: 0.38, baseSpread: 2.5, feet: 13, footDepth: 0.6, footHeight: 0.32, flow: 0.55, tentacles: 220, seed: 5 }, about: 'a flared base spreading into many feet' },
  'Dense (long tentacles)': { knobs: { height: 5, diameter: 7, tentacles: 380, rows: 5, tentLength: 0.46, lengthVar: 0.45, tentThick: 0.012, curl: 1.9, spread: 0.8, wave: 0.55, seed: 31 }, about: 'a dense crown of long curling tentacles' },
  'Branching': { knobs: { branching: 1, branchGens: 3, branchSplit: 2, height: 5, diameter: 5.5, tentacles: 110, seed: 12, branchSeed: 3 }, about: 'grown up a branching stem, a full fluted head at the end of every branch' },
  'Strand branching': { knobs: { branching: 1, branchGens: 3, branchSplit: 2, strandTrunk: 1, strandCount: 5, strandTwist: 0.4, height: 5, diameter: 5.5, tentacles: 110, seed: 12, branchSeed: 3 }, about: 'the branching stem made of five intertwined strands that split between the branches' },
  'Swaying': { knobs: { sway: 0.6, seed: 7 }, about: 'the moving variation: tentacles and crown sway (off meshlets; the still one is the default)' },
};
export const FLUTED_ROLES = { base: '#0c4a48', column: '#2e9a8a', crown: '#e0855a', tip: '#f7e4c8', valley: '#08343a' };
/** the levels by screen size: column segments per flute and rings, tentacle sides, segments and share */
export const FLUTED_LEVELS = [
  { name: 'full', perFlute: 5, rings: 84, sides: 6, segs: 14, share: 1 },
  { name: 'mid', perFlute: 2, rings: 34, sides: 4, segs: 7, share: 1 },
  { name: 'far', perFlute: 0.75, rings: 22, sides: 3, segs: 4, share: 0.4 },
];
export const PART_NAMES = ['base', 'column', 'crown ring', 'oral disc', 'tentacles'];
/** the parts as the Part look block reads them (shading/part-look.js): the part attribute is partId, the ramp curveu (the column's own height for base and column), and each part's default gradient is today's colours */
export const FLUTED_PART_LOOK = {
  parts: PART_NAMES.map((name, i) => ({ id: ['base', 'column', 'crown', 'disc', 'tentacles'][i], name: name.charAt(0).toUpperCase() + name.slice(1), part: i, attribute: 'partId', ramp: 'curveu' })),
  defaultStops: (K, i) => { const g = K.gradientAt; return i <= 1 ? [[0, K.colBase], [g * 0.7, K.colMid], [g, K.colMid], [1.04, K.colCrown]] : i === 2 ? [[0, K.colCrown]] : i === 3 ? [[0.55, K.colCrown], [0.95, K.colMouth]] : [[0.05, K.colCrown], [0.75, K.colTip]]; },
  toShader: (h) => [1, 3, 5].map((i) => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2)),   /* the vertex colour (Cd) is linear: a picked swatch is sRGB, so linearised, as the disc does */
};

const TAU = Math.PI * 2, clamp = (x, a, b) => (x < a ? a : x > b ? b : x), lerp = (a, b, t) => a + (b - a) * t, sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rngOf = (s) => { let a = (s >>> 0) || 1; return mulberry32Raw(a); };
const hex = (h) => { const s = String(h ?? '#888888').replace('#', ''); return [0, 2, 4].map((i) => Math.pow(parseInt(s.slice(i, i + 2), 16) / 255 || 0, 2.2)); };   /* sRGB -> linear: the attribute is drawn as linear colour */
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** the knobs clamped to the schema */
export function flutedKnobs(k = {}) {
  const out = { ...FLUTED_DEFAULTS };
  for (const [key, d] of Object.entries(FLUTED_SCHEMA)) { const v = k[key]; if (v === undefined || v === null) continue; if (d.type === 'color') { if (/^#[0-9a-f]{6}$/i.test(v)) out[key] = v; continue; }
    let x = +v; if (!Number.isFinite(x)) continue; x = clamp(x, d.min, d.max); out[key] = d.type === 'integer' ? Math.round(x) : x; }
  if ((out.branching | 0) === 1 && (out.strandTrunk | 0) === 1) { const n = strandCountOf(out), d = FLUTED_SCHEMA.flutes; out.flutes = clamp(Math.max(n, Math.round(out.flutes / n) * n), d.min, d.max - (d.max % n)); }   /* a strand bundle's strands stand on every (flutes / strands)-th flute, so the count is a multiple of the strand count */
  out.partLook = sanitizePartLook(k.partLook, PART_NAMES.length);
  out.detailLayers = sanitizeLayers(k.detailLayers); if (k.tubeUV) out.tubeUV = 1;   /* tubeUV: no slider; a borrower of the head (Tideglass) asks for uv counted round and along each tendril, as its own skin reads it */
  return out;
}

/** the profile: control points (radius, height) from the foot to the throat, sampled by arc length; each sample knows its part */
function profileOf(K, S) {
  const more = Math.max(K.rootBlend, K.mouthFolds);
  const H = K.height, Hc = H * K.crownAt, topR = K.diameter * 0.5 * 0.58, wR = topR * K.waist, bR = topR * K.baseSpread, lipH = topR * (0.12 + 0.28 * K.lip), mR = Math.max(0.04, topR * K.mouth), dd = topR * K.discDepth, wy = Hc * K.waistAt;
  const C = [
    [bR, 0, 0], [bR * 0.84, Hc * 0.025, 0], [lerp(wR, bR, 0.5), Hc * 0.09, 0], [lerp(wR, bR, 0.2), Hc * 0.2, 0], [lerp(wR, bR, 0.05), wy * 0.75, 1], [wR, wy, 1], [lerp(wR, topR, 0.3), lerp(wy, Hc, 0.55), 1],
    [topR * 0.93, Hc * 0.97, 1], [topR * 1.02, Hc + lipH * 0.45, 2], [topR * 0.97, Hc + lipH * 0.95, 2], [topR * 0.8, Hc + lipH, 3], [lerp(mR, topR, 0.45), Hc + lipH * 0.7 - dd * 0.45, 3],
    [mR * 1.35, Hc + lipH * 0.4 - dd, 3], [mR, Hc + lipH * 0.3 - dd * 1.1, 3], [mR * 0.85, Hc - dd * 1.2 - topR * 0.25, 3],
  ];
  const cat = (p0, p1, p2, p3, t) => { const t2 = t * t, t3 = t2 * t; return [0, 1].map((i) => 0.5 * (2 * p1[i] + (-p0[i] + p2[i]) * t + (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t2 + (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * t3)); };
  const dense = [], n = C.length - 1, PER = 40;
  for (let s = 0; s < n; s++) for (let i = 0; i < PER; i++) { const t = i / PER, p = cat(C[Math.max(0, s - 1)], C[s], C[s + 1], C[Math.min(n, s + 2)], t); dense.push([Math.max(0.01, p[0]), p[1], t < 0.5 ? C[s][2] : C[s + 1][2]]); }
  dense.push([C[n][0], C[n][1], C[n][2]]);
  const L = [0]; for (let i = 1; i < dense.length; i++) L.push(L[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  const LT = L.slice(), fine = (d) => 1 + more * (d[2] === 3 ? 1.6 : d[2] === 2 ? 0.8 : 0); if (more > 0) for (let i = 1; i < dense.length; i++) L[i] = L[i - 1] + (LT[i] - LT[i - 1]) * fine(dense[i]);   /* the same number of rings, more of them on the rim and in the mouth */
  const tot = L[L.length - 1], out = []; let j = 0;
  for (let k = 0; k <= S; k++) { const want = (k / S) * tot; while (j < L.length - 2 && L[j + 1] < want) j++; const f = clamp((want - L[j]) / Math.max(1e-9, L[j + 1] - L[j]), 0, 1), a = dense[j], b = dense[j + 1];
    out.push({ r: lerp(a[0], b[0], f), y: lerp(a[1], b[1], f), part: f < 0.5 ? a[2] : b[2], u: more > 0 ? lerp(LT[j], LT[j + 1], f) / LT[LT.length - 1] : k / S }); }
  if (more > 0) for (let k = 0; k <= S; k++) { const a = out[Math.max(0, k - 1)], b = out[Math.min(S, k + 1)], dr = b.r - a.r, dy = b.y - a.y, l = Math.hypot(dr, dy) || 1; out[k].nr = dy / l; out[k].ny = -dr / l; out[k].in = sstep(Hc * 0.97, Hc + lipH * 0.5, out[k].y) || (out[k].part === 3 ? 1 : 0); }   /* the profile's own outward normal, and how far onto the rim it is */
  for (const p of out) if (p.part === 1 && p.y < Hc * K.footHeight * 0.8) p.part = 0;   /* the flowing base: the column's foot */
  for (const p of out) if (p.part === 0 && p.y > Hc * K.footHeight) p.part = 1;
  return { pts: out, H, Hc, topR, lipH, mR, dd };
}

/** one level of the anemone as plain arrays */
export function flutedMesh(K0, level = 0) {
  const K = flutedKnobs(K0), LV = FLUTED_LEVELS[clamp(level | 0, 0, FLUTED_LEVELS.length - 1)], R = rngOf(K.seed * 9781 + 13);
  const S = LV.rings, N = K.flutes, M = Math.max(24, Math.round(N * LV.perFlute)), P = profileOf(K, S), { H, Hc, topR } = P;
  const ph = Array.from({ length: 8 }, () => R() * TAU), leanA = R() * TAU, leanX = Math.cos(leanA) * K.lean * H, leanZ = Math.sin(leanA) * K.lean * H;
  const leanAt = (y) => { const t = clamp(y / Hc, 0, 1.3); return [leanX * t * t, leanZ * t * t]; };
  const under = [], pos = [], uv = [], part = [], along = [], seed = [], idx = [], nrm = [], cols = [];
  // ---- the revolved body: (S + 1) rings x (M + 1) columns (the seam column doubled so uv.x runs 0..1)
  const footH = Hc * K.footHeight, F = K.feet;
  const RB = K.rootBlend, MF = K.mouthFolds, lobes = 6 + (K.seed % 4);
  const bodyAt = (p) => { const yn = clamp(p.y / Hc, 0, 1.2), env = p.part <= 1 ? 1 : p.part === 2 ? 0.45 : 0.3 * sstep(P.mR * 1.2, topR * 0.6, p.r), e = p.part <= 1 ? Math.pow(Math.max(0, 1 - p.y / footH), 2) : 0, [lx, lz] = leanAt(p.y);
    return (th) => {
      const thf = th + K.twist * yn + K.flow * (TAU / N) * 0.9 * Math.sin(yn * 5.5 + 2 * th + ph[0]) + K.irregular * 0.04 * Math.sin(th * 3 + yn * 4 + ph[1]);
      const s = Math.abs(Math.sin(N * thf * 0.5)), g = Math.pow(s, 1 / (1 + K.fluteSharp));
      const lobe = F > 0 ? Math.pow(0.5 + 0.5 * Math.cos(F * th + ph[2] + 0.5 * Math.sin(th * 2 + ph[3])), 1.4) : 1, footLen = 1 + 0.18 * Math.sin(th * Math.max(1, Math.round(F * 0.5)) + ph[4]) + 0.1 * Math.sin(th * 3 + ph[5]);
      let r = p.r * (1 + K.irregular * 0.06 * Math.sin(th * 2 + ph[6] + yn * 3) * (p.part <= 1 ? 1 : 0.3));
      if (e > 0) r *= (1 - K.footDepth * 0.5 * e * (1 - Math.sqrt(lobe))) * (1 + 0.22 * e * (footLen - 1) * lobe);
      r += K.fluteDepth * p.r * env * (1 + 0.8 * e) * (g - 0.62);
      let y = p.y;
      if (RB > 0 && p.in > 0) { const d = RB * p.in * K.fluteDepth * 0.75 * Math.pow(p.r, 0.7) * Math.pow(topR, 0.3) * (g - 0.62 - 0.38 * sstep(topR * 0.6, topR * 0.85, p.r)); r += d * p.nr; y += d * p.ny; }   /* the flutes run on over the rim and into the mouth, standing out of the skin; on the rim itself they are cut into it, so a save's outline stays where it was */
      if (MF > 0 && p.part === 3) { const near = Math.exp(-(((p.r - 1.45 * P.mR) / (0.85 * P.mR)) ** 2)), f = Math.pow(0.5 + 0.5 * Math.cos(lobes * th + ph[1] + 0.7 * Math.sin(2 * th + ph[2])), 0.8), d = MF * P.mR * near * (0.22 + 0.62 * (f - 0.4)); r = Math.max(0.01, (r + d * p.nr) * (1 - MF * 0.3 * near * (1 - f))); y += d * p.ny; }   /* the lip: rolled, drawn into puckers */
      return [r * Math.cos(th) + lx, y, r * Math.sin(th) + lz];
    };
  };
  for (let k = 0; k <= S; k++) {
    const p = P.pts[k], at = bodyAt(p);
    for (let j = 0; j <= M; j++) {
      pos.push(...at((j % M) / M * TAU)); uv.push(j / M, p.u); part.push(p.part); seed.push(0);
      along.push(p.part <= 1 ? clamp(p.y / Hc, 0, 1) : p.part === 2 ? clamp((p.y - Hc) / Math.max(0.01, P.lipH), 0, 1) : clamp(1 - p.r / Math.max(0.01, topR), 0, 1));
    }
  }
  const W = M + 1, at = (k, j) => k * W + j;
  for (let k = 0; k <= S; k++) for (let j = 0; j <= M; j++) {   // normals from the grid (central differences, wrapped round the seam)
    const jm = j === 0 ? M - 1 : j - 1, jp = j === M ? 1 : j + 1, km = Math.max(0, k - 1), kp = Math.min(S, k + 1), A = at(k, jm) * 3, B = at(k, jp) * 3, Cc = at(km, j) * 3, D = at(kp, j) * 3;
    const tx = pos[B] - pos[A], ty = pos[B + 1] - pos[A + 1], tz = pos[B + 2] - pos[A + 2], ux = pos[D] - pos[Cc], uy = pos[D + 1] - pos[Cc + 1], uz = pos[D + 2] - pos[Cc + 2];
    let nx = uy * tz - uz * ty, ny = uz * tx - ux * tz, nz = ux * ty - uy * tx; const l = Math.hypot(nx, ny, nz) || 1; nrm.push(nx / l, ny / l, nz / l);
  }
  for (let k = 0; k < S; k++) for (let j = 0; j < M; j++) { const a = at(k, j), b = at(k, j + 1), c = at(k + 1, j), d = at(k + 1, j + 1); idx.push(a, c, b, b, c, d); }
  const bodyV = pos.length / 3, bodyT = idx.length / 3;
  // ---- the crown of tentacles: rows on the crown ring, each a tube swept along a curling spine (parallel-transport frames)
  const ringTop = P.pts.filter((p) => p.part >= 2 && p.part <= 3 && p.r > P.mR * 1.5), rootY = (rr) => { let best = ringTop[0] ?? P.pts[S]; for (const p of ringTop) if (Math.abs(p.r - rr) < Math.abs(best.r - rr)) best = p; return best.y; };
  const rows = K.rows, rowR = Array.from({ length: rows }, (_, k) => topR * (rows === 1 ? 0.95 : lerp(0.97, 0.5, k / (rows - 1)))), rSum = rowR.reduce((s, x) => s + x, 0);
  const T = Math.round(K.tentacles * LV.share), Sd = LV.sides, G = LV.segs, thickK = LV.share < 1 ? 1 / Math.sqrt(LV.share) * 0.85 : 1;
  let tentT = 0, made = 0;
  /*
 * THE FEET. What Tideglass does (hybrid/oral-disc.js): one skin from the neck over the rim to the mouth, and each tendril starts on the very points of the fold beneath it. In this plant's own
 * form: a tendril stands on the end of a flute, its first rings lie on the skin and rise out of it (NF of them, close together), wide along the flute and narrow across it, their light the skin's own and turning into the tube's
 */
  const NF = Math.min(4, Math.max(1, Math.floor(G * 0.3))), unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], mixV = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)], pitch = TAU / N;
  const ptAt = (kf) => { const k = clamp(kf, 0, S - 1e-6), i = Math.floor(k), f = k - i, a = P.pts[i], b = P.pts[i + 1]; return { r: lerp(a.r, b.r, f), y: lerp(a.y, b.y, f), nr: lerp(a.nr, b.nr, f), ny: lerp(a.ny, b.ny, f), in: lerp(a.in, b.in, f), part: f < 0.5 ? a.part : b.part }; }, skinAt = (kf, th) => bodyAt(ptAt(kf))(th);
  /* the finished skin at a place, from its own grid (what is drawn, and quick): four points and their shares */
  const gridAt = (ka, th) => { const kf = clamp(ka, 0, S - 1e-6), jf = ((th / TAU) % 1 + 1) % 1 * M, k = Math.floor(kf), j = Math.min(M - 1, Math.floor(jf)), fk = kf - k, fj = jf - j; return [at(k, j), (1 - fk) * (1 - fj), at(k, j + 1), (1 - fk) * fj, at(k + 1, j), fk * (1 - fj), at(k + 1, j + 1), fk * fj]; };
  const gridOf = (a, n, q) => { const o = [0, 0, 0]; for (let i = 0; i < n; i++) o[i] = a[q[0] * n + i] * q[1] + a[q[2] * n + i] * q[3] + a[q[4] * n + i] * q[5] + a[q[6] * n + i] * q[7]; return o; };
  let kTop = 0; if (RB > 0) for (let k = 0; k <= S; k++) if (P.pts[k].part >= 2 && P.pts[k].r >= P.pts[kTop].r * (P.pts[kTop].part >= 2 ? 1 : 0)) kTop = k;   /* the widest ring of the rim: the feet stand inside it */
  /* a foot's reach along the skin is a length, turned into rings by the profile's own arc; never below the rim */
  const kRim = Math.max(0, P.pts.findIndex((p) => p.part >= 2)), ARC = [0]; for (let k = 1; k <= S; k++) ARC.push(ARC[k - 1] + Math.hypot(P.pts[k].r - P.pts[k - 1].r, P.pts[k].y - P.pts[k - 1].y));
  const arcAt = (kf) => { const k = Math.min(S - 1, Math.floor(kf)); return lerp(ARC[k], ARC[k + 1], kf - k); }, ringAt = (x) => { let k = 0; while (k < S - 1 && ARC[k + 1] < x) k++; return k + clamp((x - ARC[k]) / Math.max(1e-9, ARC[k + 1] - ARC[k]), 0, 1); };
  const seatOf = (rr) => { let k = kTop; while (k < S - 1 && P.pts[k + 1].r > rr) k++; const a = P.pts[k], b = P.pts[Math.min(S, k + 1)]; return k + clamp((a.r - rr) / Math.max(1e-6, a.r - b.r), 0, 1); };
  /*
 * room: never moved by more than 0.3 of the space between two tendrils, or a save with few, wavy flutes had its crown gathered into tufts with gaps between.
 * the angle of the flute this tendril stands on (i of n in its row, off its row's stagger), read back through the flutes' own waves at that height
 */
  const onFlute = (i, off, n, y) => { const u = (i + off) * N / Math.max(1, n), c = Math.floor(u), want = (c + 0.5 + (u - c - 0.5) * 0.5) * pitch, yn = clamp(y / Hc, 0, 1.2); let th = want; for (let q = 0; q < 6; q++) th = want - K.twist * yn - K.flow * pitch * 0.9 * Math.sin(yn * 5.5 + 2 * th + ph[0]) - K.irregular * 0.04 * Math.sin(th * 3 + yn * 4 + ph[1]); return th; };
  for (let k = 0; k < rows; k++) {
    const n = k === rows - 1 ? T - made : Math.round(T * rowR[k] / rSum); made += n; const outer = rows === 1 ? 1 : 1 - k / (rows - 1);
    for (let i = 0; i < n; i++) {
      const jit = R() - 0.5, phi0 = (i + 0.5 * (k % 2) + jit * 0.5) / Math.max(1, n) * TAU, rr = rowR[k] * (1 + (R() - 0.5) * 0.06), kf = RB > 0 ? seatOf(Math.min(rr, P.pts[kTop].r * 0.985)) : 0, room = 0.3 * TAU / Math.max(1, n), phi = RB > 0 ? phi0 + RB * room * Math.tanh((onFlute(i, 0.5 * (k % 2) + jit * 0.12, n, ptAt(kf).y) - phi0) / room) : phi0, y0 = rootY(rr) - 0.25 * K.tentThick * H, [lx, lz] = leanAt(y0);
      const len = K.tentLength * H * (1 - 0.16 * k) * (1 + K.lengthVar * (R() - 0.5) * 1.2), r0 = K.tentThick * H * (0.85 + 0.3 * R()) * (1 - 0.12 * k) * thickK, sd = R();
      const a0 = K.spread * (0.05 + 1.05 * outer) * (0.85 + 0.3 * R()), curl = K.curl * (0.75 + 0.5 * R()) * (0.75 + 0.25 * outer), wph = R() * TAU, wf = 1.2 + R() * 1.3, o = [Math.cos(phi), 0, Math.sin(phi)], sv = [-Math.sin(phi), 0, Math.cos(phi)];
      const spine = [[rr * o[0] + lx, y0, rr * o[2] + lz]], step = new Array(G + 1).fill(len / G), arc = Array.from({ length: G + 1 }, (_, q) => q / G); let F0 = null;
      if (RB > 0) {
        const c0 = skinAt(kf, phi), Tp = unit(sub(skinAt(kf + 0.5, phi), skinAt(kf - 0.5, phi))), Tc = unit(sub(skinAt(kf, phi + 0.01), skinAt(kf, phi - 0.01))), rise = Math.min(1.9 * r0, len * 0.3);
        spine[0] = mixV(spine[0], c0, RB); for (let q = 1; q <= G; q++) step[q] = lerp(step[q], q <= NF ? rise / NF : (len - rise) / (G - NF), RB); let sum = 0; for (let q = 1; q <= G; q++) { sum += step[q]; arc[q] = sum / len; } arc[G] = 1;
        F0 = { Tp, Tc, sk: arcAt(kf), wide: 2.3 * r0, across: Math.min(1.7 * r0, 0.62 * TAU * rr / Math.max(1, n)), rr };
      }
      for (let s = 1; s <= G; s++) { const t = RB > 0 ? (arc[s - 1] + arc[s]) / 2 : (s - 0.5) / G, a = a0 + curl * 1.7 * Math.pow(t, 1.5), b = K.wave * 0.55 * Math.sin(t * Math.PI * wf + wph), sa = Math.sin(a), d = [sa * (Math.cos(b) * o[0] + Math.sin(b) * sv[0]), Math.cos(a), sa * (Math.cos(b) * o[2] + Math.sin(b) * sv[2])], q = spine[s - 1];
        spine.push([q[0] + d[0] * step[s], q[1] + d[1] * step[s], q[2] + d[2] * step[s]]); }
      const v0 = pos.length / 3, seatUV = RB > 0 ? [phi / TAU, gridOf(along, 1, gridAt(kf, phi))[0]] : null;   /* a foot's uv says where on the disc it lies (across, along): it paints the disc's skin with it. Further up the uv is the point on the tube's own circle: the tip dots stand on it, whatever the size of the head, and stay put when it sways */
      let Tn = null, Nf = null;
      for (let s = 0; s <= G; s++) {
        const p = spine[s], q = spine[Math.min(G, s + 1)], pp = spine[Math.max(0, s - 1)]; let tg = [q[0] - pp[0], q[1] - pp[1], q[2] - pp[2]]; const tl = Math.hypot(...tg) || 1; tg = tg.map((x) => x / tl);
        if (!Nf) { const ref = Math.abs(tg[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; Nf = [tg[1] * ref[2] - tg[2] * ref[1], tg[2] * ref[0] - tg[0] * ref[2], tg[0] * ref[1] - tg[1] * ref[0]]; }
        else { const dd = Nf[0] * tg[0] + Nf[1] * tg[1] + Nf[2] * tg[2]; Nf = [Nf[0] - tg[0] * dd, Nf[1] - tg[1] * dd, Nf[2] - tg[2] * dd]; }
        const nl = Math.hypot(...Nf) || 1; Nf = Nf.map((x) => x / nl); const Bf = [tg[1] * Nf[2] - tg[2] * Nf[1], tg[2] * Nf[0] - tg[0] * Nf[2], tg[0] * Nf[1] - tg[1] * Nf[0]]; Tn = tg;
        const t = arc[s], swell = F0 ? 1 + RB * 0.45 * Math.exp(-t * len / (1.1 * r0)) : 1, rad = r0 * (1 - K.taper * Math.pow(t, 1.15)) * (1 + 0.08 * Math.sin(t * 9 + wph)) * swell, wf0 = F0 ? Math.pow(sstep(0, NF, s), 1.4) : 1;
        for (let c = 0; c < Sd; c++) { const ang = c / Sd * TAU, ca = Math.cos(ang), sa = Math.sin(ang), n3 = [Nf[0] * ca + Bf[0] * sa, Nf[1] * ca + Bf[1] * sa, Nf[2] * ca + Bf[2] * sa];
          let q3 = [p[0] + n3[0] * rad, p[1] + n3[1] * rad, p[2] + n3[2] * rad], m3 = n3, place = s < NF || t < 0.3 ? seatUV : null;
          if (F0 && s < NF) {   /* a ring of the foot: on the skin at first, then the tube's */
            let a = dot3(n3, F0.Tp), b = dot3(n3, F0.Tc); const l = Math.hypot(a, b) || 1; a /= l; b /= l; const R1 = lerp(F0.wide, rad, wf0), R2 = lerp(F0.across, rad, wf0), ka = Math.max(kRim, ringAt(F0.sk + a * R1)), tb = phi + b * R2 / F0.rr;
            const q = gridAt(ka, tb), sk = gridOf(pos, 3, q), ns = unit(gridOf(nrm, 3, q)), sink = 0.05 * r0 * (1 - wf0) * (1 - wf0);
            under.push([pos.length / 3, q, RB * (1 - wf0)]); place = [tb / TAU, gridOf(along, 1, q)[0]];
            q3 = mixV(q3, mixV([sk[0] - ns[0] * sink, sk[1] - ns[1] * sink, sk[2] - ns[2] * sink], q3, wf0), RB); m3 = unit(mixV(n3, unit(mixV(ns, n3, wf0)), RB));
          }
          pos.push(...q3); nrm.push(...m3); uv.push(...(K.tubeUV ? [c / Sd, t] : place ?? [ca, sa])); part.push(4); along.push(t); seed.push(sd); }
      }
      for (let s = 0; s < G; s++) for (let c = 0; c < Sd; c++) { const a = v0 + s * Sd + c, b = v0 + s * Sd + (c + 1) % Sd, cc = a + Sd, d = b + Sd; idx.push(a, b, cc, b, d, cc); }
      const tip = spine[G], tipR = r0 * (1 - K.taper), vt = pos.length / 3; pos.push(tip[0] + Tn[0] * tipR, tip[1] + Tn[1] * tipR, tip[2] + Tn[2] * tipR); nrm.push(...Tn); uv.push(0, K.tubeUV ? 1 : 0); part.push(4); along.push(1); seed.push(sd);
      for (let c = 0; c < Sd; c++) idx.push(v0 + G * Sd + c, v0 + G * Sd + (c + 1) % Sd, vt);
    }
  }
  tentT = idx.length / 3 - bodyT;
  // ---- curvature, measured on the body's own mesh (object space, welded across the seam), normalised by the pleat's width; occlusion; colour
  const nv = pos.length / 3, P32 = new Float32Array(pos), curv = new Float32Array(nv), occl = new Float32Array(nv).fill(1);
  { const G0 = buildSurfaceGraph(P32.subarray(0, bodyV * 3), new Uint32Array(idx.slice(0, bodyT * 3)), 1e-6), cw = vertexCurvature(G0, 1);
    for (let v = 0; v < bodyV; v++) { const rr = Math.max(0.05, Math.hypot(pos[v * 3], pos[v * 3 + 2])); curv[v] = cw[G0.remap[v]] * Math.PI * rr / N; }   /* in units of the pleat's own width */
    const mags = Array.from(curv.subarray(0, bodyV), Math.abs).sort((a, b) => a - b), q = Math.max(1e-6, mags[Math.floor(mags.length * 0.95)] ?? 1);   /* normalised: the 95th percentile bend is 1 */
    for (let v = 0; v < bodyV; v++) curv[v] = clamp(curv[v] / q, -1, 1); }
  const footW = (v) => { const s = Math.floor(((v - bodyV) % (Sd * (G + 1) + 1)) / Sd); return RB > 0 && s < NF ? [0, 0.25, 0.8, 0.4][NF < 3 ? s * 3 : s] : 0; }, footIn = (v) => { const s = Math.floor(((v - bodyV) % (Sd * (G + 1) + 1)) / Sd); return RB > 0 && s < NF ? 1 - sstep(0, NF, s) : 0; };   /* the crease round a foot, and how much of a ring is still the disc's skin */
  for (let v = bodyV; v < nv; v++) curv[v] = 0.35 - RB * (0.35 * footIn(v) + 0.3 * footW(v));   /* a tube: gently convex everywhere */
  const cB = hex(K.colBase), cM = hex(K.colMid), cC = hex(K.colCrown), cT = hex(K.colTip), cV = hex(K.colValley), cO = hex(K.colMouth), col = new Float32Array(nv * 3);
  for (let v = 0; v < nv; v++) {
    const pt = part[v], y = pos[v * 3 + 1], c = curv[v]; let C;
    if (pt <= 1) { const t = clamp(y / Hc, 0, 1); C = t < K.gradientAt * 0.7 ? mix3(cB, cM, sstep(0, K.gradientAt * 0.7, t)) : mix3(cM, cC, sstep(K.gradientAt, 1.04, t)); }
    else if (pt === 2) C = cC;
    else if (pt === 3) { const t = along[v]; C = mix3(cC, cO, sstep(0.55, 0.95, t)); }
    else { const t = along[v]; C = mix3(cC, cT, sstep(0.05, 0.75, t)); const j = (seed[v] - 0.5) * 0.12; const jf = j * (1 - RB * footIn(v)); C = [C[0] * (1 + jf), C[1] * (1 + jf * 0.6), C[2] * (1 - jf * 0.3)]; }
    if (pt <= 3) { const hol = Math.max(0, -c), rid = Math.max(0, c); C = mix3(C, mix3(cV, C, pt <= 1 ? 0.15 : 0.6), K.curvShade * Math.pow(hol, 0.8) * 0.85); C = mix3(C, C.map((x) => Math.min(1, x * 1.35 + 0.01)), K.curvShade * rid * (pt === 0 ? 0.15 : 0.4)); }
    let o = 1 - 0.55 * K.curvShade * Math.pow(Math.max(0, -c), 1.2); if (pt <= 1) o *= lerp(0.55, 1, sstep(0, footH * 0.6, y)); if (pt === 3) o *= lerp(1, 0.35, sstep(0.6, 1, along[v])); if (pt === 4) { const was = lerp(0.6, 1, sstep(0, 0.35, along[v])); o = lerp(o * was, RB > 0 ? 1 - 0.2 * footW(v) : 1, RB); }
    occl[v] = clamp(o, 0.05, 1); col.set(C, v * 3);
  }
  for (const [v, q, w] of under) {   /* a foot wears the colour, the bend and the shade of the very skin it lies on, and hands over to the tendril's own as it rises */
    const c = gridOf(col, 3, q); for (let i = 0; i < 3; i++) col[v * 3 + i] = lerp(col[v * 3 + i], c[i], w);
    curv[v] = lerp(curv[v], gridOf(curv, 1, q)[0], w); occl[v] = lerp(occl[v], occl[v] * gridOf(occl, 1, q)[0], w);
  }
  let x0 = Infinity, x1 = -Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (let v = 0; v < nv; v++) { x0 = Math.min(x0, pos[v * 3]); x1 = Math.max(x1, pos[v * 3]); y1 = Math.max(y1, pos[v * 3 + 1]); z0 = Math.min(z0, pos[v * 3 + 2]); z1 = Math.max(z1, pos[v * 3 + 2]); }
  const bodyParts = [0, 0, 0, 0]; for (let t = 0; t < bodyT; t++) bodyParts[Math.max(part[idx[t * 3]], part[idx[t * 3 + 1]], part[idx[t * 3 + 2]])]++;
  return { pos: P32, nrm: new Float32Array(nrm), col, uv: new Float32Array(uv), curv, occl, along: new Float32Array(along), part: new Float32Array(part), seed: new Float32Array(seed), idx: nv > 65535 ? new Uint32Array(idx) : new Uint16Array(idx),
    tris: idx.length / 3, parts: { base: bodyParts[0], column: bodyParts[1], 'crown ring': bodyParts[2], 'oral disc': bodyParts[3], tentacles: tentT }, size: [x1 - x0, y1, z1 - z0], level: LV.name, K };
}

/*
 * ---------------------------------------------------------------- COPY TO TIPS: the head is this recipe's own mesh with its flowing base (part 0, the feet) left off and its foot at the origin; the stem wears the column's colours.
 * The merged one-geometry form for carpets, layers, Add and the playground (flutedGeometry); the plan is shared with the instanced form.
 */
const HEAD_CACHE = new Map();
const headKnobKey = (K) => Object.keys(FLUTED_SCHEMA).filter((k) => !k.startsWith('branch') && k !== 'branching').map((k) => K[k]).join(',') + (K.tubeUV ? '|tube' : '');
/** the head at level li as a bag, base cropped, foot at the origin: { bag, foot } (cached) */
export function flutedHead(K0, li, count = 1) {
  const K = flutedKnobs(K0); if (isBranched(K) && K.branchCluster === 1) return clusterHead(K, li, { layout: 'alien', height: K.height * 0.55, colours: { colColumn: K.colBase, colColumnTop: K.colMid, colDisc: K.colCrown, colMouth: K.colMouth, colTentacle: K.colCrown, colTip: K.colTip, colBead: K.colTip, colFrill: K.colCrown, colValley: K.colValley } }, count);
  if (li >= 3) { const far = flutedHead(K, 2), tg = tinyTarget(count), k3 = '3|' + headKnobKey(K) + '|' + tg; let h3 = HEAD_CACHE.get(k3); if (!h3) { h3 = { ...far, bag: decimateBag(far.bag, tg), dropped: null }; HEAD_CACHE.set(k3, h3); } return h3; }
  const key = li + '|' + headKnobKey(K); let h = HEAD_CACHE.get(key);
  if (!h) { const raw = (k) => { const m = flutedMesh(k, li), n = m.pos.length / 3;
      return bagOf(n, { position: { w: 3, data: m.pos }, normal: { w: 3, data: m.nrm }, color: { w: 3, data: m.col }, uv: { w: 2, data: m.uv }, curvature: { w: 1, data: m.curv }, occlusion: { w: 1, data: m.occl }, curveu: { w: 1, data: m.along }, partId: { w: 1, data: m.part }, seed: { w: 1, data: m.seed } }, m.idx); };
    h = headBag(raw(K), { partAttr: 'partId', drop: [0], harmonic: K.flutes, like: K.rootBlend > 0 || K.mouthFolds > 0 ? raw({ ...K, rootBlend: 0, mouthFolds: 0 }) : null });
    if (li > 0) h = matchFoot(h, flutedHead(K, 0)); if (HEAD_CACHE.size > 12) HEAD_CACHE.delete(HEAD_CACHE.keys().next().value); HEAD_CACHE.set(key, h); }
  return h;
}
/** what the skeleton needs of the head: its foot radius and yaw-free cover (the spread keeps the heads apart) */
const skelOf = (K) => { const h = flutedHead(K, 0); return { footR: h.foot.radius, shape: h.shape }; };
/** a branching stem is wound without a seam: in its last column the count round it (uv.x) ran all the way back from 1 to 0, a whole turn of ribs in one strip, drawn as a dotted line down the stem. The points of that column stand twice, once a turn on; the form is the same */
function splitSeam(THREE, g) {
  const A = g.attributes, ix = g.index.array.slice(), uv = A.uv, part = A.partId, n = A.position.count, twin = new Map(), from = [];
  for (let t = 0; t < ix.length; t += 3) { if (part.getX(ix[t]) > 1.5) continue; const u = [0, 1, 2].map((k) => uv.getX(ix[t + k])), top = Math.max(u[0], u[1], u[2]); if (top - Math.min(u[0], u[1], u[2]) < 0.5) continue;
    for (let k = 0; k < 3; k++) if (top - u[k] > 0.5) { const v = ix[t + k]; if (!twin.has(v)) { twin.set(v, n + from.length); from.push(v); } ix[t + k] = twin.get(v); } }
  if (!from.length) return 0; g.setIndex(new THREE.BufferAttribute(ix, 1));
  for (const [k, a] of Object.entries(A)) { const s = a.itemSize, q = new a.array.constructor((n + from.length) * s); q.set(a.array); from.forEach((v, i) => { for (let d = 0; d < s; d++) q[(n + i) * s + d] = a.array[v * s + d] + (k === 'uv' && d === 0 ? 1 : 0); }); g.setAttribute(k, new THREE.BufferAttribute(q, s, a.normalized)); }
  return from.length;
}
/** a branching stem's bend is 0 on its mesh (its flutes are finer than its rows), so its ribs are drawn by the material. Where a limb leaves a fork its rings turn against each other and lines round the stem would run across it as bands: those points say so
 *  here, 0.05 on a bend that is 0 (up to 1 = no rib) */
function markTwists(g) {
  const A = g.attributes, ix = g.index.array, P = A.position.array, uv = A.uv, cu = A.curvature, part = A.partId; let marked = 0;
  for (let t = 0; t < ix.length; t += 3) { const v = [ix[t], ix[t + 1], ix[t + 2]]; if (part.getX(v[0]) > 1.5) continue;
    const e = [1, 2].map((k) => [0, 1, 2].map((d) => P[v[k] * 3 + d] - P[v[0] * 3 + d])), du = [1, 2].map((k) => { return uv.getX(v[k]) - uv.getX(v[0]); }), dv = [1, 2].map((k) => uv.getY(v[k]) - uv.getY(v[0]));
    const dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], a = dt(e[0], e[0]), b = dt(e[0], e[1]), c = dt(e[1], e[1]), D = a * c - b * b; if (D < 1e-14) continue;
    const in2 = (p, q) => (c * p[0] * q[0] - b * (p[0] * q[1] + p[1] * q[0]) + a * p[1] * q[1]) / D, sk = Math.abs(in2(du, dv)) / Math.max(1e-9, Math.sqrt(in2(du, du) * in2(dv, dv)));
    if (sk > 0.4 || Math.max(Math.abs(du[0]), Math.abs(du[1]), Math.abs(du[0] - du[1])) > 0.35) for (const q of v) { if (cu.getX(q) === 0) marked++; cu.setX(q, 0.05); } }
  return marked;
}
/** the plan of a branched plant at level li (0 full, 1 mid, 2 far): the stem bag, the placements, heads(lv) */
export function flutedBranchedPlan(K0, li = 0) {
  const K = flutedKnobs(K0), t0 = typeof performance !== 'undefined' ? performance.now() : 0, h0 = flutedHead(K, 0), skel = branchSkeleton(K, { trunkLen: K.height * TRUNK_SHARE, seed: K.seed, footR: h0.foot.radius, shape: h0.shape }), places0 = tipPlacements(skel, K), places = (K.strandTrunk | 0) === 1 ? alignPlaces(places0, strandTipFrames(skel, K), h0.foot.phase ?? 0) : places0, cB = hex(K.colBase), cM = hex(K.colMid);
  const rib = { count: K.flutes, depth: Math.min(0.3, 0.6 * K.fluteDepth), fn: (ph) => Math.pow(Math.abs(Math.sin(ph * 0.5)), 1 / (1 + K.fluteSharp)) - 0.62, twist: K.flutes * K.twist * 0.5 };
  const stem = branchStem(skel, K, { level: li, rib, fill: (t, gen, j, sides) => ({ color: mix3(cB, cM, clamp(t * 1.4, 0, 1)), uv: [j / sides, clamp(t, 0, 1)], curvature: [0], occlusion: [0.9], curveu: [clamp(t, 0, 1)], partId: [1], seed: [0] }) }, flutedHead(K, li));
  return { K, skel, places, stem, heads: (lv, n = places.length) => flutedHead(K, lv, n), level: li, t0 };
}
/** the one-geometry form of a branched plant: stem and every head, each head at the level its size asks for */
export function flutedBranchedMesh(K0, level = 0) {
  const li = clamp(level | 0, 0, 2), P = flutedBranchedPlan(K0, li), M = mergeHeads(P.stem.bag, P.places, li, P.heads);
  return { ...M, stemTris: P.stem.tris, places: P.places, skel: P.skel, level: FLUTED_LEVELS[li].name, ms: Math.round((typeof performance !== 'undefined' ? performance.now() : 0) - P.t0) };
}
/** the stand height and the crown share of a plant, a single head or a branched one (coral/members.js MESH_KINDS size and crownK) */
export const flutedSize = (K0 = {}) => { const K = flutedKnobs(K0); return isBranched(K) ? Math.max(1, branchedHeight(K, K.height * 1.1, K.height, skelOf(K))) : K.height; };
export const flutedCrownK = (K0 = {}) => { const K = flutedKnobs(K0); return isBranched(K) ? branchedReach(K, K.diameter / 2, K.height, skelOf(K)) / flutedSize(K) : K.diameter * 0.5 / K.height; };

const GEO = new Map();
/** a three.js geometry of one level (cached by knobs and level: the playground and a carpet ask for the same one) */
export function flutedGeometry(THREE, K0, level = 0) {
  const K = flutedKnobs(K0), key = JSON.stringify(K, (k, v) => (k in BREAKUP_SCHEMA || k === 'mouthVeins' || k === 'tipDots' || k === 'tipGlint' || LIVING_KEYS.includes(k) || k === 'partLook' || k === 'detailLayers' ? undefined : v)) + '|' + level;   /* the colour breakup is the material's: a slider never rebuilds the mesh */ const had = GEO.get(key); if (had) return had;
  if (isBranched(K)) { const bm = flutedBranchedMesh(K, level), bg = bagGeometry(THREE, bm.bag, { tris: bm.tris, level: bm.level, recipe: 'fluted-anemone', avgLum: 0.4, branched: { heads: bm.heads, stemTris: bm.stemTris, levels: bm.levels } }); bg.userData.seam = splitSeam(THREE, bg); bg.userData.twists = markTwists(bg); packScalars(THREE, bg); if (GEO.size > 24) GEO.delete(GEO.keys().next().value); GEO.set(key, bg); return bg; }
  const m = flutedMesh(K, level), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.nrm, 3)); g.setAttribute('color', new THREE.BufferAttribute(m.col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(m.uv, 2)); g.setAttribute('curvature', new THREE.BufferAttribute(m.curv, 1)); g.setAttribute('occlusion', new THREE.BufferAttribute(m.occl, 1));
  g.setAttribute('curveu', new THREE.BufferAttribute(m.along, 1)); g.setAttribute('partId', new THREE.BufferAttribute(m.part, 1)); g.setAttribute('seed', new THREE.BufferAttribute(m.seed, 1));
  g.setIndex(new THREE.BufferAttribute(m.idx, 1)); g.computeBoundingBox(); g.computeBoundingSphere();
  packScalars(THREE, g); g.userData = { tris: m.tris, parts: m.parts, level: m.level, recipe: 'fluted-anemone', avgLum: 0.4 };
  if (GEO.size > 24) GEO.delete(GEO.keys().next().value); GEO.set(key, g); return g;
}

/* the material: one per element. o.sun, o.bump (the hero's normal perturbation; off on the service and meshlets), o.still (never sway) */
export function flutedMaterial(THREE, TSL, K0, o = {}) {
  const K = flutedKnobs(K0), { attribute, vec3, float, sin, mix, step, pow, abs, dot, normalize, clamp: cl, positionLocal, positionGeometry, uniform, normalLocal, cameraPosition, positionWorld, normalWorld, mx_noise_float, mx_noise_vec3, transformNormalToView, time, length, max } = TSL;
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.6, metalness: 0 }); m.name = 'fluted-anemone';
  const Cd = attribute('color', 'vec3'), part = attribute('partId', 'float'), along = attribute('curveu', 'float'), occ = attribute('occlusion', 'float'), uvA = attribute('uv', 'vec2'), sd = attribute('seed', 'float');
  const isT = step(3.5, part).toVar(), isBody = step(part, 1.5).toVar();
  /* these knobs are values the shader reads, never numbers in its text. valuesOf is the one place that says them: the first value and the live handle below */
  const valuesOf = (k) => ({ height: k.height, stri: TAU * k.flutes * 6, striation: k.striation, bumps: k.bumps, sheen: k.sheen * 0.35, sway: k.sway }), W0 = valuesOf(K), W = Object.fromEntries(Object.entries(W0).map(([n, v]) => [n, uniform(v)])), Hs = W.height, TIP = uniform(new THREE.Vector3(...hex(K.colTip)));
  const dist = length(cameraPosition.sub(positionWorld)), fade = cl(float(1).sub(dist.div(Hs.mul(9))), 0, 1).toVar();
  const stri = sin(uvA.x.mul(W.stri).add(mx_noise_float(positionLocal.mul(vec3(2, 0.4, 2).div(Hs.mul(0.05)))).mul(2.5))).toVar();
  const bump = mx_noise_float(positionLocal.div(Hs.mul(0.006))).toVar();
  /* the seams between the parts cross-fade along a warped line, then multi-scale hue, value and saturation breakup (shading/breakup.js) */
  /* every number the breakup reads is a UNIFORM (the seven knobs, size, seed, the seam colours, the gradient height, the column height, the rib count): a slider, a seed, a colour or a height moves a value and the shader graph stays the same, so the playground's rebuild finds its pipeline again and nothing compiles (m.userData.breakup.set(k) moves them without even a rebuild) */
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255), V3 = (h) => uniform(new THREE.Vector3(...rgb(h))), CU = { colBase: V3(K.colBase), colMid: V3(K.colMid), colCrown: V3(K.colCrown), colTip: V3(K.colTip), colMouth: V3(K.colMouth) }, GU = uniform(K.gradientAt), HC = uniform(Math.max(0.1, K.height * K.crownAt)), RF = uniform(K.flutes * 2), BR = uniform(isBranched(K) ? 1 : 0);
  const ty = cl(positionGeometry.y.div(HC), 0, 1), isB = step(part, 1.5), is2 = step(1.5, part).mul(step(part, 2.5)), is3 = step(2.5, part).mul(step(part, 3.5));
  /* THE SEAT: 1 where a foot lies on the disc, 0 on the tendril. Down there the shader works in the disc's own place (uv: across and along the disc) and as the disc's part, so colour, seam, look, bump and veins run on without an edge; it hands over where both weigh nothing */
  const seatOf = (k) => (isBranched(k) && k.branchCluster === 1 ? 0 : k.rootBlend), seatU = uniform(seatOf(K)), root = isT.mul(seatU).mul(float(1).sub(TSL.smoothstep(0.02, 0.17, along))).toVar(), tendril = isT.sub(root).toVar(), onDisc = step(0.5, root).toVar(), own = mix(float(1), abs(root.mul(2).sub(1)), isT).toVar(), partF = mix(part, float(3), onDisc).toVar(), alongF = mix(along, uvA.y, onDisc).toVar(), discy = is3.add(root).toVar();
  const sAxis0 = isB.mul(ty).add(is2.mul(1.5)).add(is3.mul(along.add(2))).add(isT.mul(along.add(10))).toVar(), sAxis = mix(sAxis0, uvA.y.add(2), onDisc).toVar();
  const has = (K.detailLayers?.length ?? 0) > 0;   /* R6: the surface layers compile only when some are saved; the first layer re-keys the shader once (play-mesh rekey) */
  const BK = breakupUniforms(TSL, K, K.height, K.seed, has ? THREE : null), field = breakupField(TSL, { THREE, size: BK.U.size, seed: BK.U.seed, U: BK.U, lean: livingLean(TSL) });
  const PL = partLookNodes(TSL, THREE, { part: partF, s: isB.mul(ty).add(float(1).sub(isB).mul(alongF)), along: alongF, creases: cl(float(1).sub(occ), 0, 1), edge: pow(float(1).sub(abs(dot(normalWorld, normalize(cameraPosition.sub(positionWorld))))), 3), field, shadeBy: Cd, nParts: PART_NAMES.length, toShader: FLUTED_PART_LOOK.toShader }); PL.set(resolveParts(FLUTED_PART_LOOK, K));   /* the Part look block (shading/part-look.js): every part's gradient, noise, bump, glow and seam as uniform arrays */
  const seam = partBlend(TSL, sAxis, [[0, CU.colBase], [GU.mul(0.7), CU.colMid], [GU, CU.colMid], [1.04, CU.colCrown], [2.55, CU.colCrown], [2.95, CU.colMouth], [10, CU.colCrown], [10.05, CU.colCrown], [10.75, CU.colTip]], { field, soft: BK.U.partSoft });
  /* the one surface engine (breakup.js surfaceDetail): layer 0 the twelve breakup sliders as before, then the saved typed layers (none by default: the colour is layer 0's exactly) */
  const SD = surfaceDetail(TSL, Cd.add(seam.delta.mul(own)).add(PL.delta.mul(own)), { field, U: BK.U, ribs: { coord: uvA.x, freq: RF, amp: isBody }, THREE, L: BK.L, along: alongF, yN: ty, cavity: cl(float(1).sub(occ), 0, 1), facing: abs(dot(normalWorld, normalize(cameraPosition.sub(positionWorld)))) }), tinted = SD.colour;
  /*
 * THE MOUTH: veins leave the opening, fork three times and end where the tendrils stand, nearly three twigs to a flute. dark ones on the disc, light ones in the dark of the
 * throat. They lie under the skin: no outline (colour and swell both start from nothing at a vein's side), thinner and fainter toward their ends, deeper here and there. Off with the Close detail switch, and at 0
 */
  const MV = uniform(K.mouthVeins), MF = uniform(K.mouthFolds), openAt = (k) => 1 - Math.max(0.04 / (k.diameter * 0.29), k.mouth), AM = uniform(openAt(K)), TR = uniform(Math.max(1, Math.round(K.flutes / 3))), DEEP = uniform(new THREE.Vector3(...hex(K.colMouth))), CROWN = uniform(new THREE.Vector3(...hex(K.colCrown)));
  const mouthOn = discy.mul(livingLean(TSL)).toVar(), vv = cl(AM.sub(mix(along, uvA.y, isT)).div(AM), 0, 1).toVar(), fuv = TSL.fwidth(uvA.x).toVar(), lipX = along.sub(AM).div(AM.oneMinus()).add(0.35).mul(1.5).toVar(), lip = is3.mul(TSL.exp(lipX.mul(lipX).negate())).mul(MF).mul(livingLean(TSL)).toVar();
  const VN = TSL.Fn(() => { const r = TSL.vec4(0).toVar(); TSL.If(mouthOn.mul(MV).greaterThan(0.001).and(fuv.lessThan(1e9)) /* fuv in the condition: a var is filled at its first use, and a derivative must be taken before the branch */, () => { const t = veinTree(TSL, { u: uvA.x, v: vv, seed: BK.U.seed.mul(0.137).fract(), px: fuv, trunks: TR, thick: mix(float(0.42), float(0.16), vv), links: 0, wrap: 1 }), f = float(1).sub(TSL.smoothstep(0.025, 0.08, fuv.div(t.gap))).mul(MV).mul(float(1).sub(TSL.smoothstep(0.3, 0.8, vv))).mul(cl(field.coarse.a.mul(0.9).add(0.85), 0.35, 1)).mul(discy); r.assign(TSL.vec4(TSL.smoothstep(0, 0.9, t.veinRound), t.veinRound, t.slope.mul(t.veinRound)).mul(f)); }); return r; })().toVar();
  /*
 * THE TIP DOTS: beads set in the skin of a tendril's outer half, one at most to a cell of the tube's own space (its thickness is the measure), uneven in size and place. White, a little raised and wet; each leans
 * its own way, so the skin's film of water (materials/blocks/skin.js) lights a few at a time from the real lights. Under two pixels they become their own mean: a slightly lighter tip, never noise
 */
  const TD = uniform(K.tipDots), TG = uniform(K.tipGlint), TT = uniform(new THREE.Vector3(K.tentLength / K.tentThick, K.taper, isBranched(K) && K.branchCluster === 1 ? 1 : 0)), ringAt = mix(uvA.div(length(uvA).max(1e-3)), TSL.vec2(TSL.cos(uvA.x.mul(TAU)), sin(uvA.x.mul(TAU))), TT.z);
  const dp = vec3(ringAt.mul(float(1).sub(TT.y.mul(pow(along, 1.15)))), along.mul(TT.x).mul(1.4)).mul(1 / 0.165).toVar(), dq = vec3(dot(dp, vec3(0.36, 0.48, -0.8)), dot(dp, vec3(-0.8, 0.6, 0)), dot(dp, vec3(0.48, 0.64, 0.6))).add(sd.mul(37)).toVar() /* the cells stand askew to the tendril: no rows */, dfp = length(TSL.fwidth(dq)).mul(0.7071).toVar(), dens = isT.mul(TSL.smoothstep(0.42, 0.92, along)).mul(TD).mul(livingLean(TSL)).toVar();
  const DOT = TSL.Fn(() => { const r = TSL.mat3(vec3(0), vec3(0), vec3(0)).toVar(); TSL.If(dens.greaterThan(0.002).and(dfp.lessThan(1e9)) /* dfp: as fuv */, () => { TSL.Loop({ start: TSL.int(0), end: TSL.int(2), type: 'int', condition: '<', name: 'tdI' }, ({ tdI }) => { const big = float(1).sub(float(tdI)).toVar(), q = dq.mul(mix(float(3.3), float(1), big)).toVar(), fp = dfp.mul(mix(float(3.3), float(1), big)), c = TSL.floor(q), h0 = TSL.fract(c.mul(vec3(0.1031, 0.103, 0.0973))).toVar(), h1 = h0.add(dot(h0, h0.yxz.add(33.33))).toVar(), h = TSL.fract(h1.xxy.add(h1.yxx).mul(h1.zyx)).toVar(), j = TSL.fract(h.mul(vec3(17.3, 31.7, 47.9)).add(h.zxy.mul(9.1))).toVar();
    const rd = mix(float(0.2), float(0.36), j.x.mul(j.x).mul(j.x).mul(j.x)).toVar(), l = length(TSL.fract(q).sub(mix(vec3(rd), float(1).sub(vec3(rd)), h))).div(rd).toVar(), aa = fp.div(rd).toVar(), near = float(1).sub(TSL.smoothstep(0.45, 1.1, aa)), here = step(j.y, dens.mul(1.45)).mul(near).toVar(), dot1 = float(1).sub(TSL.smoothstep(float(1).sub(aa).max(0.3), 1, l)).mul(here).toVar();
    /* the second time round a finer set, seen only once its dots are over two pixels: near, or on a plant many times its size */
    r.assign(TSL.select(dot1.greaterThan(r.element(0).x).or(big.greaterThan(0.5)), TSL.mat3(vec3(dot1, l, r.element(0).z.add(float(1).sub(near).mul(dens).mul(0.3).mul(big))), h.sub(0.5), vec3(max(r.element(2).x, float(1).sub(TSL.smoothstep(0.9, 1.7, l)).mul(here)), 0, 0)), TSL.mat3(r.element(0), r.element(1), vec3(max(r.element(2).x, float(1).sub(TSL.smoothstep(0.9, 1.7, l)).mul(here).mul(0.6)), 0, 0)))); }); }); return r; })().toVar(), dotOn = DOT.element(0).x.toVar(), dotFar = DOT.element(0).z;
  const base0 = tinted.mul(float(1).add(stri.mul(W.striation.mul(0.1)).mul(isBody).mul(fade))).mul(float(1).add(bump.mul(W.bumps.mul(0.12)).mul(fade))).toVar();
  const base1 = mix(base0, mix(mix(base0.mul(base0).div(max(max(base0.x, max(base0.y, base0.z)), 0.02)).mul(0.42), DEEP, 0.3), CROWN.mul(0.8), float(1).sub(TSL.smoothstep(0.05, 0.3, vv))), VN.x.mul(0.52)).toVar(); const base = mix(base1.mul(float(1).sub(dens.mul(0.2))).mul(mix(vec3(1), base1, DOT.element(2).x.mul(0.55)).mul(float(1).sub(DOT.element(2).x.mul(0.25)))), vec3(1), dotOn.mul(0.88).add(dotFar.mul(mix(float(0.12), float(0.6), TSL.smoothstep(0.1, 0.45, TSL.min(base1.x, TSL.min(base1.y, base1.z))))))).toVar();   /* dotFar, the dots melted together from afar: full on pale tips, a trace on deep ones, which it bleached */   /* white dots; the pale skin round them in its own deeper colour, so they read on a tip that is nearly white itself */
  m.colorNode = base; shadowLean(TSL, m); m.aoNode = occ; m.roughnessNode = has ? mix(float(0.66), float(0.42), tendril).sub(bump.mul(0.05)).add(SD.rough) : mix(float(0.66), float(0.42), tendril).sub(bump.mul(0.05));
  if (o.bump !== false) {   /* the hero: striations across the pleats and the fine bumps as a normal perturbation in object space (a non-instanced mesh) */
    const tA = normalize(vec3(positionLocal.z.negate(), 0, positionLocal.x).add(vec3(1e-4, 0, 0))), nz = mx_noise_vec3(positionLocal.div(Hs.mul(0.006)));
    const pert = tA.mul(stri.mul(W.striation.mul(0.22)).mul(isBody)).add(nz.mul(W.bumps.mul(0.25))).add(PL.bump.mul(own)).mul(fade);   /* fades with distance: no shimmer far off */
    const pertC = pert.mul(TSL.min(float(1), float(0.8).div(TSL.max(TSL.length(pert), 1e-4))));   /* a push never longer than 0.8: the normal cannot flip (no dark speckle) */
    m.normalNode = transformNormalToView(normalize(normalLocal.add(pertC)));
  }
  const curv0 = attribute('curvature', 'float'), straight = cl(float(1).sub(curv0.mul(20)), 0, 1).mul(BR).toVar(), CURV = cl(curv0.add(sin(uvA.x.mul(RF).mul(TAU).add(field.fine.a.mul(2.2)).add(field.coarse.a.mul(1.2))).mul(0.6).mul(isB).mul(straight)), -1, 1).toVar();   /* a branching stem has no bend on its mesh (its flutes are finer than its rows; measured there, only the forks showed, as bands across it; markTwists says where a limb's rings turn): its ribs are the colour's own (breakup.js, the first of the two waves) */
  const thinW = isT.mul(pow(along, 0.7)).add(step(1.5, part).mul(step(part, 2.5)).mul(0.12));
  const LT = translucentNodes({ THREE, TSL }, { mode: K.throughBody, strength: K.through, thinness: 0.85, sharpness: 2.5, wrap: 0.5, ambient: 0.25, tint: 0.45, colour: K.colTip, seed: K.seed }, { N: normalWorld, thick: o.bakedThick ? attribute('thick', 'float') : cl(thinW, 0, 1).oneMinus() });
  /* the light through the thin tentacles and the tip-coloured sheen are lit by every light and the sky (was emission from a fixed sun), the glow facing the eye, the colour at the rims */
  const CK = (k) => coatKnobs('fluted', { own: k, accent: k.colTip, off: { curve: k.curvShade === 0, film: k.breakIri === 0, bump: k.bumps === 0, through: k.through === 0 } }), MC = macroUniforms(TSL, THREE, CK(K)), LV = livingUniforms(TSL, CK(K)), RN = TSL.uniform(macroRungs(K.height)), girthOf = (k) => Math.PI * k.diameter * 0.58 * (0.6 * k.waist + 0.4) * (isBranched(k) ? 0.45 : 1), lenOf = (k) => k.height * k.crownAt + k.diameter * 0.4, FG = uniform(girthOf(K)), FL = uniform(lenOf(K)), LS = coatSkin(TSL, THREE, { U: MC.U, L: LV.U, size: W.height, rungs: RN, uv: uvA, along: isB.mul(ty).add(float(1).sub(isB).mul(mix(along, uvA.y, root))), bend: CURV, occ, thin: thinW, dry: discy.mul(0.9).mul(max(MV, MF)).mul(float(1).sub(lip.min(1))), sheet: tendril, gel: tendril.mul(0.4), vary: tendril.mul(along.sub(0.55).mul(1.3)).sub(isBody.mul(TSL.smoothstep(0.72, 1, along)).mul(0.7)), flow: { on: isB.add(is2).min(1).mul(mix(float(1), straight, isB.mul(BR))), calm: float(1).sub(isB.mul(BR).mul(float(1).sub(straight)).mul(0.7)), girth: FG, len: FL }, on: livingLean(TSL) });
  LS.wet.k = LS.wet.k.add(lip.mul(0.55)).add(dotOn.mul(TG).mul(9)); { const n0 = LS.normal, dl = DOT.element(0).y, tilt = ribTilt(TSL, TSL.vec2(uvA.x, vv), VN.zw.mul(0.4)).add(ribTilt(TSL, TSL.vec2(dl, along), TSL.vec2(dl.min(1).mul(dotOn).mul(0.35), 0))).toVar(); LS.normal = (nV) => bendView(TSL, normalize(n0(nV).add(tilt)), DOT.element(1).mul(dotOn).mul(TG.min(0.5)).mul(2.2)); }   /* the lip is moist; the veins stand out as round cords */
  const SK = skinNodes({ THREE, TSL }, { skinRimPower: 3, ...(o.skin ?? {}) }, { curvature: CURV, block: LT, base, p: positionLocal, N: normalWorld, V: normalize(cameraPosition.sub(positionWorld)), ao: occ, scale: TSL.max(thinW, LS.scale.sub(0.15)), rimColour: TIP.mul(mix(float(0.35), float(1), tendril)), rimK: W.sheen, keepColour: true, living: LS });
  SK.install(m); applyLiving(TSL, m, LS); m.roughnessNode = cl(m.roughnessNode.sub(lip.mul(0.3)).add(discy.mul(max(MV, MF)).mul(livingLean(TSL)).mul(0.2)), 0.05, 1); m.aoNode = occ.mul(LS.ao); shadowLean(TSL, m);
  m.emissiveNode = (m.emissiveNode ?? vec3(0)).add(PL.glow).add(PL.highlight).add(viewBreakup(TSL, tinted, { field, U: BK.U }));   /* the part glow and the soft highlight of the picked part, on top of the skin's own light */
  if (K.sway > 0 && !o.still) {   /* the moving variation: tentacles bend from their roots, the crown leans a little; its still twin (still-member.js) drops this */
    const yN = positionLocal.y.div(Hs), w = W.sway.mul(swayOn(TSL)), t = time;   /* at rest for a Library picture and under reduced motion */
    const tent = vec3(sin(t.mul(0.7).add(sd.mul(TAU)).add(yN.mul(2))), sin(t.mul(0.9).add(sd.mul(17))).mul(0.4), sin(t.mul(0.6).add(sd.mul(11)))).mul(pow(along, 2)).mul(isT).mul(Hs.mul(0.035));
    const body = vec3(sin(t.mul(0.31)), 0, sin(t.mul(0.27).add(1.3))).mul(yN.mul(yN)).mul(Hs.mul(0.012));
    m.positionNode = positionLocal.add(tent.add(body).mul(w));
  }
  m.userData.fluted = true;
  /* a handle, NOT enumerable: the meshlet path JSON-clones userData and this holds nodes */
  Object.defineProperty(m.userData, 'breakup', { enumerable: false, value: { U: BK.U, has, set(k = {}) { const KK = flutedKnobs(k); MC.set(CK(KK)); LV.set(CK(KK)); RN.value = macroRungs(KK.height); FG.value = girthOf(KK); FL.value = lenOf(KK); BK.set(KK, KK.height, KK.seed); for (const [n, u] of Object.entries(CU)) u.value.set(...rgb(KK[n])); GU.value = KK.gradientAt; HC.value = Math.max(0.1, KK.height * KK.crownAt); RF.value = KK.flutes * 2; seatU.value = seatOf(KK); MV.value = KK.mouthVeins; TD.value = KK.tipDots; TG.value = KK.tipGlint; TT.value.set(KK.tentLength / KK.tentThick, KK.taper, isBranched(KK) && KK.branchCluster === 1 ? 1 : 0); MF.value = KK.mouthFolds; AM.value = openAt(KK); TR.value = Math.max(1, Math.round(KK.flutes / 3)); DEEP.value.set(...hex(KK.colMouth)); CROWN.value.set(...hex(KK.colCrown)); BR.value = isBranched(KK) ? 1 : 0; PL.set(resolveParts(FLUTED_PART_LOOK, KK)); for (const [n, v] of Object.entries(valuesOf(KK))) W[n].value = v; TIP.value.set(...hex(KK.colTip)); LT.set({ colour: KK.colTip }); } } });
  Object.defineProperty(m.userData, 'partLook', { enumerable: false, value: { highlight: (i) => PL.setHighlight(i), parts: FLUTED_PART_LOOK } });
  return m;
}

/** the playground entry (coral/index.js CORAL_ELEMENTS shape; play 'mesh' via play-mesh.js) */
export const FLUTED_ELEMENT = {
  meta: { id: 'fluted-anemone', library: 'component-fluted-anemone', name: 'Fluted anemone', kind: 'component', words: 'A giant sea anemone 2 to 8 m tall: a fluted, pleated teal column narrowing at the waist, flowing out into ridged feet on the ground, a peach crown ring round an oral disc and a dense crown of curling cream-tipped tentacles.', tags: ['anemone', 'fluted anemone', 'sea anemone', 'onyro', 'abstract organic', 'alien', 'underwater', 'hero creature', 'tentacles', 'teal', 'peach'], realm: 'abstract-organic' },
  schema: FLUTED_SCHEMA, defaults: FLUTED_DEFAULTS, PRESETS: FLUTED_PRESETS, roles: { ...FLUTED_ROLES },
  contract: { format: 'recipe-contract/1', reads: [], writes: ['Cd', 'curvature', 'occlusion', 'curveu', 'partId', 'seed', 'uv'], knobs: 'schema', materials: { skin: 'fluted-anemone' }, parts: PART_NAMES, uses: ['light-through'], size_m: [2, 8], detail: { far: 'impostor', low: 'level far', mid: 'level mid', hero: 'level full' } },
  build: null,
  geometry: (THREE, K) => flutedGeometry(THREE, K, 0),
  levels: (THREE, K) => FLUTED_LEVELS.map((_, i) => flutedGeometry(THREE, K, i)),
  stillMaterial: (THREE, TSL, K, o = {}) => madeStill(flutedMaterial(THREE, TSL, K, { ...o, bump: false, still: true })),   /* carpets, far copies, meshlets */
  layout: () => [{ at: [0, 0, 0], yaw: 0, scale: 1, knobs: {} }],
  material: (H, K) => { if (H?.renderer) installTest(H); return { mat: flutedMaterial(H.THREE, H.TSL, K, { sun: H.SUN, bump: true }) }; },
  play: 'mesh', partLook: FLUTED_PART_LOOK, extraKnobs: ['partLook', 'detailLayers'],
};

/*
 * ?flutedtest=1 on the playground (library.html?play=component-fluted-anemone&flutedtest=1): window.__flutedTest.run() builds every preset at every level, draws each, reports
 * triangles per level and part, WGSL bytes and compile ms, frame ms, the meshlet verdict, and whether every part drew
 */
function installTest(H) {
  try { if (!/[?&]flutedtest=1(&|$)/.test(globalThis.location?.search ?? '') || globalThis.__flutedTest) return; } catch { return; }
  globalThis.__flutedTest = { async run() {
    const { THREE, TSL, renderer } = H, scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 1.5, 0.1, 400), rows = [], { meshletMaterialWhy } = await import('../speed/meshlet-rules.js');
    scene.add(new THREE.HemisphereLight(0xbfd8e0, 0x203030, 1.2)); const sun = new THREE.DirectionalLight(0xffffff, 2.5); sun.position.set(4, 8, 3); scene.add(sun);
    for (const [name, P] of Object.entries(FLUTED_PRESETS)) {
      const K = flutedKnobs(P.knobs), still = flutedMaterial(THREE, TSL, K, { bump: false, still: true }), hero = flutedMaterial(THREE, TSL, K, { bump: true }), row = { preset: name, levels: [] };
      for (let i = 0; i < FLUTED_LEVELS.length; i++) {
        const g = flutedGeometry(THREE, K, i), mesh = new THREE.Mesh(g, i === 0 ? hero : still); scene.add(mesh); cam.position.set(K.diameter * 1.4, K.height * 0.7, K.diameter * 1.4); cam.lookAt(0, K.height * 0.5, 0);
        const t0 = performance.now(); let wgsl = null; try { await renderer.compileAsync(mesh, cam, scene); } catch (e) { row.error = String(e?.message ?? e); } const compileMs = Math.round(performance.now() - t0);
        try { const sh = await renderer.debug.getShaderAsync(scene, cam, mesh); wgsl = sh.vertexShader.length + sh.fragmentShader.length; } catch { wgsl = null; }
        const f0 = performance.now(); for (let r = 0; r < 4; r++) renderer.render(scene, cam); await new Promise((res) => requestAnimationFrame(res)); const frameMs = +((performance.now() - f0) / 4).toFixed(2);
        const drawn = Object.entries(g.userData.parts).filter(([, t]) => t > 0).map(([p]) => p);
        row.levels.push({ level: FLUTED_LEVELS[i].name, tris: g.userData.tris, parts: g.userData.parts, drawn: drawn.length, compileMs, wgslKB: wgsl ? +(wgsl / 1024).toFixed(1) : null, frameMs, meshlet: meshletMaterialWhy(mesh.material) || 'ok' });
        scene.remove(mesh);
      }
      row.ok = row.levels.every((l) => l.drawn === PART_NAMES.length) && !row.error; rows.push(row);
    }
    const out = { ok: rows.every((r) => r.ok), rows }; console.log('[flutedtest]', JSON.stringify(out)); return out;
  } };
}
