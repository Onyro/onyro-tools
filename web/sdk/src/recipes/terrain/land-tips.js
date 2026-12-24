// land-tips.js: THE LAND TIPS. A land stroke has a KIND (hill, mountain range, ridge, plateau: terrain/land-brush.js FEATURES) and a TIP. The tip is a small seeded height field that reshapes what the kind lays down along the stroke: it multiplies into the kind's profile (a gully pattern, broken slabs, rolling swells, crags, dunes, scattered knolls) or steps it (terraces). Pure JS, CPU, no three.js. Round is today's stroke (no tip). LAND_TIPS [{ id, name, about, shape? }] the six height-field tips (eroded ridge, broken plateau, rolling hills, crag cluster, terraces, dune field) and two land shapes of their own (Valley, River valley: shape 'valley', the kind becomes Valley; V or U by tipAmt; terrain/valley-river.js lays the river); PROFILE_TIPS the six tipFor(stroke) -> { id, amt, scale, seed } | null the tip a stroke carries (null: Round, Line, Lasso and unknown ids lay today's stroke; Line and Lasso work on the points) tipApply(tip, v, x, z, r) -> v' the profile value v (0.. about 1) at the world point (x, z) of a stroke of half-width r, reshaped by the tip tipFields(id, { soft, amt, scale, seed }) -> the fields a stroke carries for that tip (Soft round: a soft edge and a rounder mass; Lasso fill: a filled outline; a height field: tip, tipAmt, tipScale, tipSeed) tipPoints(id, pts, p) -> the stroke's points after the pointer reaches p (Line keeps its start and follows the pointer; the others add) TIP_DEFAULTS { amt, scale, seed } The knobs: tip, tipAmt (0.. 1, how much of the tip shows), tipScale (0.3.. 3, the size of its forms against the stroke's width), tipSeed (any whole number).
import { noise2 as noise2S } from '../../attrs/noise.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const h2 = (i, j, s) => { let v = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s | 0, 144665); v = Math.imul(v ^ (v >>> 13), 1274126177); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; };
const vn = (x, z, s) => noise2S(x, z, h2, s);
/** the two nearest jittered feature points of a cell grid: { d1, d2 (in cells), c (the nearest cell's hash 0 .. 1), px, pz (its point, in cells) } */
function cells(x, z, s) {
  const ci = Math.floor(x), cj = Math.floor(z); let d1 = 9, d2 = 9, c = 0, px = 0, pz = 0;
  for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const i = ci + a, j = cj + b, qx = i + 0.15 + 0.7 * h2(i, j, s + 1), qz = j + 0.15 + 0.7 * h2(i, j, s + 2), d = Math.hypot(x - qx, z - qz);
    if (d < d1) { d2 = d1; d1 = d; c = h2(i, j, s + 3); px = qx; pz = qz; } else if (d < d2) d2 = d; }
  return { d1, d2, c, px, pz };
}
export const TIP_DEFAULTS = { amt: 0.85, scale: 1, seed: 7 };
/** each tip: [unit length against the stroke's half-width, f(v, u, w, seed) -> a multiplier on the profile (or, for terraces, the new profile when the 5th is true)]; u, w the point in the tip's own units */
const FN = {
  /* gullies and ribs running down the flanks: ridged noise, deepest on the flanks (v mid), the crest stays */
  'eroded-ridge': [0.9, (v, u, w, s) => { let a = 1, sum = 0, n = 0; for (let o = 0; o < 3; o++) { sum += a * Math.pow(1 - Math.abs(2 * vn(u * (1 + 1.1 * o) + 3.7 * o, w * (1 + 1.1 * o), s + o * 17) - 1), 2.2); n += a; a *= 0.5; } const cut = 1 - Math.min(1, 0.1 + 1.25 * sum / n), flank = 0.35 + 0.65 * clamp(4 * v * (1 - Math.min(1, v)), 0, 1); return 1 - cut * flank; }],
  /* slabs split by joints: a cell per slab, each at its own level, a deep crack between */
  'broken-plateau': [1.1, (v, u, w, s) => { const c = cells(u, w, s), crack = sm(0.02, 0.2, c.d2 - c.d1); return (0.5 + 0.5 * c.c) * (0.12 + 0.88 * crack); }],
  /* broad smooth swells: two soft octaves, no sharp edge anywhere */
  'rolling-hills': [1.4, (v, u, w, s) => { const a = 6.2832 * h2(s, 3, 7), wave = 0.5 + 0.5 * Math.sin(6.2832 * (u * Math.cos(a) + w * Math.sin(a)) + 1.6 * vn(u * 0.7, w * 0.7, s + 4)), n = 0.6 * wave + 0.4 * (0.65 * vn(u, w, s) + 0.35 * vn(u * 2.1 + 5, w * 2.1, s + 9)); return 0.22 + 0.9 * sm(0.15, 0.85, n); }],
  /* a spike a cell, each its own height, bare shoulders between */
  'crag-cluster': [0.8, (v, u, w, s) => { let best = 0; const ci = Math.floor(u), cj = Math.floor(w); for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const i = ci + a, j = cj + b, qx = i + 0.2 + 0.6 * h2(i, j, s + 1), qz = j + 0.2 + 0.6 * h2(i, j, s + 2), hh = 0.5 + 0.6 * h2(i, j, s + 3), rho = 0.42 + 0.3 * h2(i, j, s + 4), d = Math.hypot(u - qx, w - qz) / rho; if (d < 1) best = Math.max(best, hh * Math.pow(1 - d, 0.75)); } return Math.max(0.14, best); }],
  /* the profile stepped into ledges that wander a little, flat treads and steep risers (the profile itself, not a multiplier) */
  'terraces': [0.7, (v, u, w, s) => { const steps = 6, vj = clamp(v + 0.05 * (vn(u, w, s) - 0.5), 0, 2), q = Math.floor(vj * steps) / steps + sm(0.7, 1, (vj * steps) % 1) / steps; return q; }, true],
  /* crescent ridges lying across a wind direction, a gap between each: a dune field */
  'dune-field': [0.55, (v, u, w, s) => { const a = 6.2832 * h2(s, 5, 9), t0 = u * Math.cos(a) + w * Math.sin(a) + 0.7 * vn(u * 0.4, w * 0.4, s + 3), t = t0 - Math.floor(t0), crest = t < 0.72 ? sm(0, 0.72, t) : 1 - sm(0.72, 1, t); return 0.12 + 0.95 * crest * (0.65 + 0.35 * vn(u * 0.5 + 9, w * 0.5, s + 5)); }],
  /* Soft round on land: the flanks rise early and the top rounds off, a bulky soft mass (the profile itself) with the soft edge of the stroke */
  'soft': [1, (v) => (v >= 1 ? v : 1 - Math.pow(1 - Math.max(0, v), 1.9)), true],
  /* separate knolls with open ground between (the Scatter tip on land) */
  'scatter': [0.9, (v, u, w, s) => { const c = cells(u, w, s), rho = 0.3 + 0.2 * c.c; return sm(1.0, 0.45, c.d1 / rho); }],
};
export const LAND_TIPS = [
  { id: 'eroded-ridge', name: 'Eroded ridge', about: 'Gullies and ribs cut down the flanks, the crest left standing.' },
  { id: 'broken-plateau', name: 'Broken plateau', about: 'Slabs at their own heights, split by deep joints.' },
  { id: 'rolling-hills', name: 'Rolling hills', about: 'Broad soft swells, no sharp edge anywhere.' },
  { id: 'crag-cluster', name: 'Crag cluster', about: 'A spike each, every one its own height, bare shoulders between.' },
  { id: 'terraces', name: 'Terraces', about: 'The land stepped into ledges that wander: flat treads, steep risers.' },
  { id: 'dune-field', name: 'Dune field', about: 'Crescent ridges one after another, with a gap between each.' },
  { id: 'valley', name: 'Valley', about: 'A valley cut down along the stroke, its sides rising either side: a wide U with a flat floor or a V.', shape: 'valley' },
  { id: 'river-valley', name: 'River valley', about: 'A valley with a river winding down its floor, running downhill.', shape: 'valley' },
];
/** the tips that reshape a kind's profile (the rest, Valley and River valley, are land shapes of their own: they set the kind to Valley) */
export const PROFILE_TIPS = LAND_TIPS.filter((t) => !t.shape);
/** the kind a tip puts the stroke on: Valley and River valley a valley, Rolling hills a hill (when the kind is a cut or a repair), none for the rest */
export const tipKind = (id, kind) => (id === 'valley' || id === 'river-valley' ? 'valley' : id === 'rolling-hills' && ['valley', 'flatten', 'raise', 'lower', 'erode', 'level'].includes(kind) ? 'hill' : null);
/** the amount a tip starts at (Valley and River valley: 0 a U, 1 a V) */
export const tipAmtDefault = (id) => (id === 'valley' || id === 'river-valley' ? 0.5 : id === 'scatter' ? 1 : TIP_DEFAULTS.amt);
/** the tip a stroke carries, its knobs made safe; null when it carries none (Round: today's stroke, untouched) */
export function tipFor(s) {
  const id = s?.tip; if (!id || !FN[id]) return null;
  return { id, amt: clamp(Number.isFinite(+s.tipAmt) ? +s.tipAmt : id === 'scatter' ? 1 : TIP_DEFAULTS.amt, 0, 1), scale: clamp(Number.isFinite(+s.tipScale) ? +s.tipScale : 1, 0.3, 3), seed: Number.isFinite(+s.tipSeed) ? Math.round(+s.tipSeed) : TIP_DEFAULTS.seed };
}
export function tipApply(tip, v, x, z, r) {
  const [unit, f, steps] = FN[tip.id], L = Math.max(2, r * unit * tip.scale), m = f(v, x / L, z / L, tip.seed);
  return steps ? v + (m - v) * tip.amt : v * (1 - tip.amt + tip.amt * m);
}
export function tipFields(id, { soft = 0.5, amt, scale, seed } = {}) {
  if (id === 'soft') return { soft: +Math.max(soft, 0.9).toFixed(2), tip: 'soft' };
  if (id === 'lasso') return { fill: true };
  if (id === 'valley' || id === 'river-valley') return { feature: 'valley', tip: id, tipAmt: +(Number.isFinite(+amt) ? +amt : 0.5).toFixed(2) };
  if (!FN[id]) return {};
  return { tip: id, ...(Number.isFinite(+amt) ? { tipAmt: +(+amt).toFixed(2) } : {}), ...(Number.isFinite(+scale) ? { tipScale: +(+scale).toFixed(2) } : {}), ...(Number.isFinite(+seed) ? { tipSeed: Math.round(+seed) } : {}) };
}
/** the points after the pointer reaches p: a Line keeps its start and follows the pointer with its end */
export function tipPoints(id, pts, p) { return id === 'line' ? [pts[0], p] : [...pts, p]; }
