// Furniture kit: the shared pieces of the furniture families, on the hard-surface kit (sdk/src/recipes/hard/kit.js). Pure JavaScript, no three.js, no DOM. A family builds one `Part` (labelled triangles); X is the width, Y is up, Z is the depth; the front of a piece faces +Z; everything stands on y = 0, metres.
import { Part, T, TAU, ramp, lerp, clamp, smooth, sgnpow } from '../hard/kit.js';
import { sampleCurve } from '../curve.js';
export { Part, T, TAU, ramp, lerp, clamp, smooth, sgnpow };
export { num, int, col, en, rngOf, hash32, defaultsOf, validateWith, variantWith } from '../hard/common.js';

/** Part labels = material roles. Numbers avoid 1, 11 and 15, which the hard-surface kit sorts into its blended pass (glass, rotor, shadow). */
export const FP = { fabric: 0, fabric2: 2, wood: 3, metal: 4, ceramic: 5, soil: 6, shade: 7, glass: 8, rug: 9, top: 10, frame: 12, stone: 13, leaf: 14, bloom: 16, book: 17, bulb: 18, cord: 19,
  seat: 20, canopy: 21, canopy2: 22, pole: 23, crate: 24, produce: 25, produce2: 26, produce3: 27, pave: 28, pave2: 29, pave3: 30, joint: 31, kerb: 32, grate: 33, accent: 34, bike: 35, bike2: 36, bike3: 37,
  // the masonry wall's two slots, water, a boat's paint by role, timber, rope, stains
  masonry: 38, masonry2: 39, water: 40, hull: 41, hull2: 42, hull3: 43, deck: 44, cabin: 45, roof: 46, stain: 47, rail: 48, timber: 49, rope: 50, fender: 51, parapet: 52, sail: 53, asphalt: 54,
  // moss and turf at the foot of a wall, rough grass, berries and hips, bark and twigs, a second leaf (a hedgerow tree's crown)
  moss: 55, grass: 56, berry: 57, bark: 58, leaf2: 59, leaf3: 60,
  // wood with the grain UP (a post, a pole), wood with the grain along world x or z (a rail, a bar), the dark of a split
  post: 61, shake: 62, railx: 63, railz: 64,
  // leather upholstery (its own role so a sofa can mix fabric and leather)
  leather: 65 };
export const FP_NAME = Object.fromEntries(Object.entries(FP).map(([k, v]) => [v, k]));

/** Level-of-detail tables [full, mid, far]: segments around, rings along, stations along a length. */
export const LOD = [{ seg: 40, rings: 20, n: 72, tube: 8 }, { seg: 24, rings: 12, n: 40, tube: 6 }, { seg: 12, rings: 7, n: 18, tube: 4 }];
export const lodOf = (lod) => LOD[Math.min(LOD.length - 1, Math.max(0, lod | 0))];

/** A superellipsoid: round (e = 1), pillowy (0.6) or a rounded box (0.3). Poles on +-Y; r = radii, e1 = exponent along the vertical, e2 = exponent around. `map([x, y, z]) -> [x, y, z]` bends it into place (an arc).
 *  `mod(x, y, z, a, v)` may scale the radial distance (ribs, channels). */
export function pillow(b, { c = [0, 0, 0], r = [0.2, 0.1, 0.2], e1 = 0.6, e2 = 0.8, seg = 24, rings = 12, part, shade = 0.5, map = null, mod = null, crease = 1.0 }) {
  return b.grid(rings + 1, seg, (i, j) => {
    const v = Math.PI * i / rings, a = TAU * j / seg, sv = Math.sin(v), cv = Math.cos(v), ca = Math.cos(a), sa = Math.sin(a);
    let lx = r[0] * sgnpow(sv, e1) * sgnpow(ca, e2), ly = r[1] * sgnpow(cv, e1), lz = r[2] * sgnpow(sv, e1) * sgnpow(sa, e2);
    if (mod) { const k = mod(lx, ly, lz, a, v); lx *= k; lz *= k; if (k < 1) ly *= 1 - (1 - k) * 0.35 * sv; }
    const p = [c[0] + lx, c[1] + ly, c[2] + lz]; return map ? map(p) : p;
  }, { closed: true, part, shade, crease, out: map ? map([c[0], c[1], c[2]]) : c });
}

/** An arc: a straight length along X bent so that its ends curve toward +Z (the front) with radius R (null or 0 = straight). Returns map([x, y, z]); centreline length stays the same. */
export function arcMap(R) {
  if (!R || R > 1e4) return (p) => p;
  return (p) => { const th = p[0] / R, s = Math.sin(th), c = Math.cos(th); return [R * s - p[2] * s, p[1], R - R * c + p[2] * c]; };
}
/** the tangent angle (about Y) of the arc at x */
export const arcAngle = (R, x) => (R && R < 1e4 ? x / R : 0);

/** a rib curve 0..1 across `ribs` channels along u: 1 on the crown of each rib, 0 in the crease between two */
export const ribCurve = (u, ribs, sharp = 0.55) => Math.pow(Math.abs(Math.cos(Math.PI * u * ribs)), sharp);

/** a round disc (a rug, a tabletop) as a revolve of a bevelled profile: radius r, thickness t, edge radius e */
export function discSlab(b, { r, t = 0.04, e = 0.01, y0 = 0, seg = 40, part, shade = 0.5, crease = 0.9 }) {
  const ee = Math.min(e, t / 2, r / 4);
  return b.revolve({ prof: [[y0, 0], [y0, r - ee], [y0 + ee * 0.35, r - ee * 0.2], [y0 + ee, r], [y0 + t - ee, r], [y0 + t - ee * 0.35, r - ee * 0.2], [y0 + t, r - ee], [y0 + t, 0]], axis: 'y', seg, part, shade, crease, out: [0, y0 + t / 2, 0] });
}
/** a slab with rounded corners: w x d, thickness t (the top at y0 + t) */
export function slab(b, { w, d, t = 0.04, round = 0.03, y0 = 0, part, shade = 0.5, seg = 3, bevel = 0.008 }) {
  return b.at(T.move(0, y0 + t / 2, 0), () => b.at(T.rotX(Math.PI / 2), () => b.box({ c: [0, 0, 0], s: [w, d, t], round, bevel, seg, part, shade })));
}
/** a vertical rounded post (a leg): bottom y0, top y1, radii r0 -> r1, sides */
export function post(b, { x = 0, z = 0, y0 = 0, y1 = 0.4, r0 = 0.02, r1 = 0.02, sides = 8, part, shade = 0.5, lean = [0, 0] }) {
  return b.tube({ pts: [[x, y0, z], [x + lean[0], y1, z + lean[1]]], r: (t) => lerp(r0, r1, t), sides, part, shade, caps: true });
}
/** a small book (a box) for shelves and tables */
export function book(b, { c, s, part = FP.book, shade = 0.4, rot = 0 }) { return b.at(T.chain(T.move(c[0], c[1], c[2]), T.rotY(rot)), () => b.box({ c: [0, 0, 0], s, round: Math.min(s[0], s[1], s[2]) * 0.12, seg: 1, part, shade })); }

// ---------------------------------------------------------------- outdoor pieces (seats, cafe sets, stalls): beams, swept bands, and surfaces that age
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit3 = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** a square-section bar from point a to point c: w across (toward `hint`, world X by default), d the other way; a leg, a rail, a slat, a post */
export function beam(b, a, c, { w = 0.04, d = 0.04, part, shade = 0.5, round = 0.004, hint = [1, 0, 0] } = {}) {
  const v = sub3(c, a), L = Math.hypot(v[0], v[1], v[2]); if (L < 1e-5) return b; const u = [v[0] / L, v[1] / L, v[2] / L];
  let h = hint; if (Math.abs(dot3(h, u)) > 0.95) h = Math.abs(u[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const k = dot3(h, u), x = unit3([h[0] - k * u[0], h[1] - k * u[1], h[2] - k * u[2]]), z = cross3(x, u);
  return b.at([x[0], u[0], z[0], a[0], x[1], u[1], z[1], a[1], x[2], u[2], z[2], a[2]], () => b.box({ c: [0, L / 2, 0], s: [w, L, d], round: Math.min(round, w * 0.3, d * 0.3), seg: 1, part, shade }));
}
/** a rectangle swept along a path (a curved chair back, a bent slat, a valance): h measured along `up`, t across; capped ends */
export function band(b, { pts, h, t, up = [0, 1, 0], part, shade = 0.5 }) {
  const n = pts.length, fr = pts.map((p, i) => { const tg = unit3(sub3(pts[Math.min(i + 1, n - 1)], pts[Math.max(i - 1, 0)])), s = unit3(cross3(tg, up)), uu = unit3(cross3(s, tg)); return [uu, s]; });
  const C = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
  return b.grid(n + 2, 4, (i, j) => { const k = Math.min(Math.max(i - 1, 0), n - 1), p = pts[k], cap = i === 0 || i === n + 1 ? 0 : 1, [uu, s] = fr[k], a = C[j][0] * h / 2 * cap, c = C[j][1] * t / 2 * cap; return [p[0] + uu[0] * a + s[0] * c, p[1] + uu[1] * a + s[1] * c, p[2] + uu[2] * a + s[2] * c]; },
    { closed: true, part, shade, crease: 0.6 });
}
const hx = (h) => { const s = String(h).replace('#', ''); return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16) || 0); };
/** mix two hex colours (t = 0: a, 1: b) */
export const mixHex = (a, b, t) => { const A = hx(a), B = hx(b), k = clamp(t, 0, 1); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
/** a darker (k < 1) or lighter (k > 1) shade of a hex colour */
export const shadeHex = (a, k) => '#' + hx(a).map((v) => Math.round(clamp(v * k, 0, 255)).toString(16).padStart(2, '0')).join('');
/**
 * An outdoor surface, dressed and aged (imperfection is realism): kind wood | painted | iron (painted metal) | steel | aluminium | stone | whitewash | terracotta | brick | marble | glaze | rubber | leather | glow (a lit pane) | rush | rattan | fabric, a hex colour, age 0..1 (sun, rain, years) and care 0..1 (kept or let go).
 * Timber goes silver, paint chalks and wears through to the grain, painted iron rusts, weaves fade. Returns a material spec { id, overrides } for createFurniture.
 */
export function surface(kind, colour, age = 0, care = 1) {
  const g = clamp(age * (1.2 - 0.4 * clamp(care, 0, 1)), 0, 1), dk = (k) => shadeHex(colour, k);
  switch (kind) {
    case 'wood': return { id: 'oak', overrides: { color: mixHex(colour, '#6c675e', g * 0.6), color2: mixHex(dk(0.66), '#45403a', g * 0.8), color3: mixHex(dk(0.42), '#29261f', g * 0.85), amount: 0.6 + 0.35 * g, rough: 0.55 + 0.3 * g, bump: 0.2 + 0.8 * g, plank: 0 } };
    case 'painted': return { id: 'painted-wood', overrides: { color: mixHex(colour, '#d8d3c8', g * 0.25), color2: mixHex(dk(0.86), '#8c7f6b', g * 0.7), color3: mixHex(dk(0.66), '#5b4a37', g * 0.75), amount: 0.22 + 0.6 * g, rough: 0.5 + 0.35 * g, clearcoat: 0.3 * (1 - g), bump: 0.15 + 0.45 * g } };
    case 'iron': return { id: 'painted-wood', overrides: { color: mixHex(colour, '#9a958c', g * 0.12), color2: mixHex(dk(0.8), '#6b3a20', g * 0.75), color3: mixHex(dk(0.6), '#4a2a18', g * 0.85), amount: 0.05 + 0.5 * g, plank: 0, scale: 2.5, rough: 0.4 + 0.35 * g, clearcoat: 0.35 * (1 - g), bump: 0.08 + 0.35 * g } };
    case 'steel': return { id: 'blackened-steel', overrides: { rough: 0.5 + 0.3 * g, color2: mixHex('#4a4137', '#6b3a20', g) } };
    case 'aluminium': return { id: 'aluminium-matte', overrides: { rough: 0.45 + 0.3 * g } };
    case 'stone': return { id: 'concrete', overrides: { color: mixHex(colour, '#77736a', g * 0.35), color2: mixHex(dk(0.8), '#5d644f', g * 0.45), color3: mixHex(dk(0.52), '#2b2a27', g * 0.6), amount: 0.8 + 0.2 * g, rough: 0.85 + 0.1 * g, bump: 0.9 } };
    case 'whitewash': return { id: 'white-plaster', overrides: { color: mixHex(colour, '#d9d4c8', g * 0.4), color2: mixHex(dk(0.94), '#b9b2a2', g * 0.6), color3: mixHex(dk(0.86), '#8f877a', g * 0.7), amount: 0.26 + 0.4 * g } };
    case 'terracotta': return { id: 'terracotta', overrides: { color: colour, color2: mixHex(dk(0.8), '#6b6a55', g * 0.35), color3: mixHex(shadeHex(colour, 1.18), '#e8e1d2', g * 0.55), amount: 0.8 + 0.2 * g } };
    case 'brick': return { id: 'terracotta', overrides: { color: colour, color2: mixHex(dk(0.78), '#3f3c33', g * 0.4), color3: mixHex(shadeHex(colour, 1.15), '#8c8579', g * 0.4), amount: 0.7 + 0.2 * g, scale: 2.2, bump: 0.5 + 0.3 * g, rough: 0.88 } };
    case 'marble': return { id: 'carrara-marble', overrides: { color: mixHex(colour, '#cfcabe', g * 0.5), color3: mixHex(dk(0.9), '#a9a395', g * 0.5), rough: 0.35 + 0.45 * g, amount: 0.5 } };
    case 'glaze': return { id: 'ceramic-glaze', overrides: { color: colour, color2: dk(0.8), color3: mixHex(colour, '#d8d2c4', g * 0.5) } };
    case 'rubber': return { id: 'rubber', overrides: { color: colour, color2: dk(0.85) } };
    case 'leather': return { id: 'leather', overrides: { color: mixHex(colour, '#6f6559', g * 0.4), color2: dk(0.7) } };
    case 'glow': return { id: 'porcelain', overrides: { color: colour, color2: colour, emissive: 1.4 } };
    case 'rush': return { id: 'linen', overrides: { color: mixHex(colour, '#9d968a', g * 0.5), color2: mixHex(dk(0.72), '#6e675c', g * 0.5), color3: mixHex(colour, '#efe2bf', 0.35), scale: 2.4, bump: 0.8, sheen: 0.12 } };
    case 'rattan': return { id: 'linen', overrides: { color: mixHex(colour, '#a49d90', g * 0.4), color2: mixHex(dk(0.6), '#5e574c', g * 0.4), color3: mixHex(colour, '#f3e6c4', 0.4), scale: 1.3, bump: 0.9, sheen: 0.25 } };
    default: return { id: 'linen', overrides: { color: mixHex(colour, '#bdb8ae', g * 0.3), color2: mixHex(colour, '#bdb8ae', g * 0.3), color3: colour } };
  }
}

/*
 * Weathered timber for posts, rails and poles: the oak material with the grain axis set (grain 'y' a post or a pole, 'x' or 'z' a rail running that way: the old wood role's axis was always x, so a
 * standing post had its rings wrapped round it), a coarser grain, no boards. kind 'wood' (raw oak, silvering with age) | 'painted' | 'dark' (the inside of a split). One place to change when the
 * weathered wood family lands in the material library: swap the id here.
 */
export function timberSurface(kind, colour, age = 0.5, care = 0.6, grain = 'y') {
  const AX = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, g = clamp(age * (1.2 - 0.4 * clamp(care, 0, 1)), 0, 1);
  // sawn or split timber has long straight grain, no growth rings and no cathedral figure, so the library's `wood` kind (rings round the axis) is not used here; the dielectric class has no streak kind, so a post takes the fine-tooth `grain` kind (peel for paint) and its grain relief is geometry (timber.js flute, long along the post); one place to change when the weathered wood family lands
  if (kind === 'dark') return { id: 'oak', overrides: { kind: 'grain', color: mixHex(shadeHex(colour, 0.7), '#6a5238', 0.5), color2: mixHex(shadeHex(colour, 0.52), '#4a3828', 0.5), color3: mixHex(shadeHex(colour, 0.38), '#2c2218', 0.5), amount: 0.15, rough: 0.92, bump: 0.1, plank: 0, axis: AX[grain], scale: 1 } };
  const s = surface(kind === 'painted' ? 'painted' : 'wood', colour, age, care);
  return { id: s.id, overrides: { ...s.overrides, kind: kind === 'painted' ? 'peel' : 'grain', axis: AX[grain], plank: 0, scale: 1, ...(kind === 'painted' ? { amount: 0.25 + 0.4 * g, bump: 0.2 } : { amount: 0.14, color2: mixHex(shadeHex(colour, 0.6), '#3a352f', 0.3), color3: mixHex(colour, '#8a8478', 0.5), rough: 0.8 + 0.18 * g, bump: 0.12 }) } };
}

/*
 * A role spec for createFurniture that draws with the weathered wood family: id 'oak-gatepost' | 'fence-rail' | 'gate-board' | 'telegraph-pole' | 'fence-pole', the grain
 * axis ('y' a post or pole, 'x' or 'z' a rail by its direction in the Part), top (m, the piece's top over the ground), and the knobs age and neglect move: silvering, moss and the damp foot.
 */
export function woodRole(id, age = 0.5, care = 0.6, axis = 'y', top = 1.5, knobs = {}) {
  const g = clamp(age * (1.2 - 0.4 * clamp(care, 0, 1)), 0, 1), nc = 1 - clamp(care, 0, 1);
  return { wood: id, axis, top, knobs: { silver: 0.35 + 0.55 * g, moss: 0.15 + 0.5 * nc, damp: 0.3 + 0.45 * nc, ...knobs } };
}

// ---------------------------------------------------------------- things drawn along a line: a polyline in plan [[x, z],...], metres
/* the knob of a line in the Recipe lab (its curve editor); */
export const routeKnob = (def, desc) => ({ type: 'curve', default: def, desc, vary: 0, curve: { kind: 'path', title: 'Line', x: [-40, 40], y: [-40, 40], min: 2, max: 16, axes: ['x (m)', 'z (m)'] } });
const okLine = (L) => Array.isArray(L) && L.length >= 2 && L.every((q) => Array.isArray(q) && Number.isFinite(+q[0]) && Number.isFinite(+q[1]));
/** the line an item follows: o.line, else params.line, else the route knob (a curve, sampled); repeated points dropped */
export function lineOf(p, o = {}) {
  const L0 = okLine(o.line) ? o.line.map((q) => [+q[0], +q[1]]) : okLine(p.line) ? p.line.map((q) => [+q[0], +q[1]]) : sampleCurve(okLine(p.route) ? p.route : [[-6, 0], [6, 0]], 10), L = [L0[0]];
  for (const q of L0.slice(1)) if (Math.hypot(q[0] - L[L.length - 1][0], q[1] - L[L.length - 1][1]) > 1e-3) L.push(q);
  return L.length > 1 ? L : [[-3, 0], [3, 0]];
}
/**
 * A line as stations: at(s) -> { x, z, tx, tz (along), ox, oz (the outside: right of travel, +z for a line along +x), m (the mitre: offsets keep their distance from both legs at a corner), s }; length; every(step) stations both ends included.
 * pos(st, u, y) the point u metres to the outside at height y; yaw(st) the rotY that turns an item's +x along the line and its +z to the outside.
 */
export function lineSampler(L) {
  const n = L.length, acc = [0]; for (let i = 1; i < n; i++) acc.push(acc[i - 1] + Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]));
  const len = acc[n - 1], dir = (j) => { const a = L[j], c = L[j + 1], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; return [(c[0] - a[0]) / l, (c[1] - a[1]) / l]; };
  const VN = L.map((_, i) => { const d0 = dir(Math.max(0, i - 1)), d1 = dir(Math.min(n - 2, i)), p0 = [-d0[1], d0[0]], p1 = [-d1[1], d1[0]], s = [p0[0] + p1[0], p0[1] + p1[1]], l = Math.hypot(s[0], s[1]) || 1, v = [s[0] / l, s[1] / l]; return { v, m: 1 / Math.max(0.35, v[0] * p1[0] + v[1] * p1[1]) }; });
  const at = (s0) => {
    const s = clamp(s0, 0, len); let j = 0; while (j < n - 2 && acc[j + 1] < s) j++;
    const f = clamp((s - acc[j]) / ((acc[j + 1] - acc[j]) || 1e-9), 0, 1), A = VN[j], C = VN[j + 1], ox0 = A.v[0] + (C.v[0] - A.v[0]) * f, oz0 = A.v[1] + (C.v[1] - A.v[1]) * f, l = Math.hypot(ox0, oz0) || 1, ox = ox0 / l, oz = oz0 / l;
    return { x: L[j][0] + (L[j + 1][0] - L[j][0]) * f, z: L[j][1] + (L[j + 1][1] - L[j][1]) * f, ox, oz, tx: oz, tz: -ox, m: A.m + (C.m - A.m) * f, s };
  };
  const every = (step) => { const k = Math.max(1, Math.ceil(len / Math.max(step, 1e-3) - 1e-6)), out = []; for (let i = 0; i <= k; i++) out.push(at(len * i / k)); for (let i = 1; i < n - 1; i++) if (!out.some((q) => Math.abs(q.s - acc[i]) < step * 0.3)) out.push(at(acc[i])); return out.sort((a, b) => a.s - b.s); };
  return { length: len, at, every, pos: (st, u, y) => [st.x + st.ox * u * st.m, y, st.z + st.oz * u * st.m], yaw: (st) => Math.atan2(-st.tz, st.tx) };
}
/** a closed section [[u, y], ...] (counter-clockwise in u, y with u to the outside), or sec(i) one per station with the same count, swept along stations; convex sections get end caps. part may be (cell) => label (cell.j the section's edge) */
export function sweep(b, S, sec, { part, shade = 0.5, crease = 0.6, caps = true, du = 0, pos } = {}) {
  const P = pos ?? ((st, u, y) => [st.x + st.ox * u * st.m, y, st.z + st.oz * u * st.m]), at = typeof sec === 'function' ? sec : () => sec, m = at(0).length;
  b.grid(S.length, m, (i, j) => { const q = at(i)[j]; return P(S[i], q[0] + du, q[1]); }, { closed: true, part, shade, crease, out: null });
  if (!caps || S.length < 2) return b;
  for (const [i, k] of [[0, 1], [S.length - 1, S.length - 2]]) { const s = at(i), cu = s.reduce((a, q) => a + q[0], 0) / m + du, cy = s.reduce((a, q) => a + q[1], 0) / m; b.grid(2, m, (r, j) => (r === 0 ? P(S[i], cu, cy) : P(S[i], s[j][0] + du, s[j][1])), { closed: true, part: typeof part === 'function' ? part({ j: -1 }) : part, shade, crease: 0.3, out: P(S[k], cu, cy) }); }
  return b;
}
/** a sagging wire from a to c (3D): a parabola dropping `sag` metres in the middle; n points */
export const catenary = (a, c, sag, n = 12) => { const pts = []; for (let k = 0; k <= n; k++) { const t = k / n; pts.push([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - 4 * sag * t * (1 - t), a[2] + (c[2] - a[2]) * t]); } return pts; };
/** value noise in the plane, 0..1, for wear (paint worn where wheels run, algae, stains) */
export const noise2 = (x, z, seed = 1) => { const h = (i, j) => { let v = Math.imul(i * 374761393 + j * 668265263 + seed * 2246822519, 1274126177); v = Math.imul(v ^ (v >>> 13), 1274126177); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; }, xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi, sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz); return lerp(lerp(h(xi, zi), h(xi + 1, zi), sx), lerp(h(xi, zi + 1), h(xi + 1, zi + 1), sx), sz); };
