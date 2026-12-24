// Shared bits of the growth recipes: parameter schemas (validate / presets / variants), the cue-weight uniforms (the same maths on the CPU and in the shaders),
// TSL helpers, a small geometry builder, and the reef / forest palettes. No imports of three: everything takes THREE / TSL from env.
import { clamp, mulberry, hashSeed, mixHex } from '../util.js';

// ------------------------------------------------------------------------------------------------ parameters
/** Fill defaults, clamp to range, drop unknown keys (the same rules as recipes/index.js validate, for a growth schema) */
export function validateParams(schema, params = {}) {
  const out = {};
  for (const [k, d] of Object.entries(schema)) {
    let v = params[k] ?? d.default;
    if (d.type === 'number' || d.type === 'integer') { v = +v; if (!Number.isFinite(v)) v = d.default; v = clamp(v, d.min ?? -Infinity, d.max ?? Infinity); if (d.type === 'integer') v = Math.round(v); }
    else if (d.enum && !d.enum.includes(v)) v = d.default;
    out[k] = v;
  }
  return out;
}
export const defaultsOfSchema = (schema) => Object.fromEntries(Object.entries(schema).map(([k, v]) => [k, v.default]));

/** Seeded variations of a parameter set: numbers move inside their ranges (log scale where a range spans 12x or more), colours move together (one hue shift). The same (params, seed, amount) give the same result everywhere. */
export function variantOf(schema, params, seed = 1, amount = 0.4, lock = []) {
  const rng = mulberry(hashSeed('variant', seed)), out = { ...validateParams(schema, params) }, hue = (rng() - 0.5) * 60 * amount;
  for (const [k, d] of Object.entries(schema)) {
    if (lock.includes(k) || d.vary === 0) continue;
    if (d.type === 'number' || d.type === 'integer') {
      if (d.min == null || d.max == null) continue; const w = (d.vary ?? 0.3) * amount, r = rng() * 2 - 1, log = d.min > 0 && d.max / d.min >= 12;
      let v = log ? Math.exp(Math.log(Math.max(out[k], 1e-6)) + r * w * Math.log(d.max / d.min) * 0.5) : out[k] + r * w * (d.max - d.min) * 0.5; v = clamp(v, d.min, d.max); out[k] = d.type === 'integer' ? Math.round(v) : v;
    } else if (d.type === 'color') out[k] = shiftHue(out[k], hue, (rng() - 0.5) * 0.12 * amount);
  }
  out.seed = (seed * 2654435761) >>> 0; return out;
}
export function shiftHue(hex, deg, dl = 0) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), mx = Math.max(...c), mn = Math.min(...c), l = (mx + mn) / 2, d = mx - mn;
  let h = 0, s = 0; if (d > 1e-6) { s = d / (1 - Math.abs(2 * l - 1)); h = mx === c[0] ? ((c[1] - c[2]) / d) % 6 : mx === c[1] ? (c[2] - c[0]) / d + 2 : (c[0] - c[1]) / d + 4; h *= 60; }
  h = (h + deg + 360) % 360; const L = clamp(l + dl, 0.03, 0.97), C = (1 - Math.abs(2 * L - 1)) * s, X = C * (1 - Math.abs((h / 60) % 2 - 1)), m = L - C / 2, [r, g, b] = h < 60 ? [C, X, 0] : h < 120 ? [X, C, 0] : h < 180 ? [0, C, X] : h < 240 ? [0, X, C] : h < 300 ? [X, 0, C] : [C, 0, X];
  return '#' + [r + m, g + m, b + m].map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join('');
}
export { mixHex };

/** Where a growth grows, as numbers any growth can expose: used by the CPU samplers (weightFn) and by the shaders (weightNode). Prefix `at`. */
export const WHERE_SCHEMA = {
  atBase:     { type: 'number', default: 0, min: 0, max: 1, desc: 'grows everywhere by this much (0 = only where a cue below asks)', group: 'where' },
  atUp:       { type: 'number', default: 0.8, min: 0, max: 1, desc: 'weight on upward-facing surfaces (roofs, ledges, ground)', group: 'where' },
  atCrevice:  { type: 'number', default: 0.7, min: 0, max: 1, desc: 'weight in crevices and corners (where geometry closes in)', group: 'where' },
  atSky:      { type: 'number', default: 0, min: 0, max: 1, desc: 'weight where the sky reaches (open to the weather)', group: 'where' },
  atEdge:     { type: 'number', default: 0, min: 0, max: 1, desc: 'weight on convex edges and corners', group: 'where' },
  atWall:     { type: 'number', default: 0.2, min: 0, max: 1, desc: 'weight on vertical faces', group: 'where' },
  atDown:     { type: 'number', default: 0, min: 0, max: 1, desc: 'weight on downward faces (undersides)', group: 'where' },
  atGround:   { type: 'number', default: 0.3, min: 0, max: 1, desc: 'weight near the ground (the first metre or two)', group: 'where' },
  atDrip:     { type: 'number', default: 0, min: 0, max: 1, desc: 'streaks running down walls from ledges and eaves', group: 'where' },
  gateSky:    { type: 'number', default: 0, min: 0, max: 1, desc: 'how much the sky must reach (0 = ignore; 1 = nothing under roofs and overhangs)', group: 'where' },
  minHeight:  { type: 'number', default: 0, min: -50, max: 200, unit: 'm', desc: 'nothing below this height above the ground (0 = nothing below the ground)', group: 'where' },
  maxHeight:  { type: 'number', default: 200, min: 0.2, max: 200, unit: 'm', desc: 'nothing above this height above the ground', group: 'where' },
};
export const whereSpec = (P) => ({ base: P.atBase, up: P.atUp, crevice: P.atCrevice, sky: P.atSky, edge: P.atEdge, wall: P.atWall, down: P.atDown, ground: P.atGround, drip: P.atDrip, gate: P.gateSky, hMin: P.minHeight, hMax: P.maxHeight });

/** The tier table every growth reads: density multiplier, shell layers, count caps. */
export const GROWTH_TIERS = {
  phone:   { q: 0.3,  layers: 0.5, cap: 0.3, far: 28, sides: 4, ray: 0.6, pixel: 1.5 },
  desktop: { q: 1,    layers: 1,   cap: 1,   far: 60, sides: 5, ray: 1,   pixel: 2 },
  high:    { q: 1.5,  layers: 1.3, cap: 1.6, far: 90, sides: 6, ray: 1.3, pixel: 2 },
};

// ------------------------------------------------------------------------------------------------ palettes
export const REEF = {
  warm:   { a: '#5a1c36', b: '#e8584a', c: '#ffc58a', glow: '#ff9a6a' },
  cool:   { a: '#1b2f66', b: '#5a74d8', c: '#bfe7ff', glow: '#7fd0ff' },
  violet: { a: '#3a1b5c', b: '#9a4fd0', c: '#f0b8ff', glow: '#d78bff' },
  gold:   { a: '#6a4410', b: '#e0a33a', c: '#fff0b0', glow: '#ffd070' },
  mint:   { a: '#0e4a44', b: '#3cc7a4', c: '#e6ffd8', glow: '#9dffd0' },
  rose:   { a: '#5a1c3a', b: '#f08aa8', c: '#ffe6ea', glow: '#ffb0c8' },
};

// ------------------------------------------------------------------------------------------------ TSL helpers
export function tslKit(TSL) {
  const { float, vec3, vec2, mix, clamp: tc, sin, fract, dot, floor, abs, length, normalize, cross, max, min, mx_noise_float } = TSL;
  const ss = (a, b, x) => { const t = tc(TSL.nodeObject(x).sub(a).div(TSL.nodeObject(b).sub(a)), 0, 1); return t.mul(t).mul(float(3).sub(t.mul(2))); };
  const h31 = (p) => fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))).mul(43758.5453));
  const h33 = (p) => vec3(h31(p), h31(p.add(vec3(17.13, 5.71, 31.7))), h31(p.add(vec3(3.7, 23.19, 11.3))));
  const n01 = (p) => mx_noise_float(p).mul(0.5).add(0.5);
  return { ss, h31, h33, n01, V: { float, vec3, vec2, mix, sin, fract, dot, floor, abs, length, normalize, cross, max, min } };
}

/** uniforms for a where-spec, and the weight as a TSL node from (cue vec4 [crevice, sky, edge, height], normal.y) */
export function whereUniforms(TSL, spec) {
  const { uniform } = TSL, s = (v) => uniform(v);
  return { base: s(spec.base), up: s(spec.up), crevice: s(spec.crevice), sky: s(spec.sky), edge: s(spec.edge), wall: s(spec.wall), down: s(spec.down), ground: s(spec.ground), drip: s(spec.drip ?? 0), gate: s(spec.gate ?? 0), hMin: s(spec.hMin), hMax: s(spec.hMax) };
}
export function setWhere(U, spec) { for (const k of Object.keys(U)) if (spec[k] != null) U[k].value = spec[k]; }
export function weightNode(TSL, W, cue, ny) {
  const { float, abs, mix, clamp: tc } = TSL, K = tslKit(TSL), ss = K.ss, gh = cue.w;
  const w = W.base.add(W.up.mul(ss(0.55, 0.95, ny))).add(W.crevice.mul(ss(0.05, 0.6, cue.x))).add(W.sky.mul(ss(0.2, 0.9, cue.y))).add(W.edge.mul(ss(0.05, 0.6, cue.z))).add(W.wall.mul(float(1).sub(ss(0.25, 0.7, abs(ny))))).add(W.down.mul(ss(-0.3, -0.8, ny))).add(W.ground.mul(float(1).sub(ss(0.2, 1.6, gh))));
  return tc(w.mul(mix(float(1), ss(0.2, 0.8, cue.y), W.gate)).mul(ss(W.hMin.sub(0.15), W.hMin, gh)).mul(float(1).sub(ss(W.hMax, W.hMax.add(2.4), gh))), 0, 1);
}
/** streaks below ledges: cue2.x = how close a surface is above (1 = touching), only on walls */
export function dripNode(TSL, W, cue2, ny) { const { float, abs, clamp: tc } = TSL, ss = tslKit(TSL).ss; return tc(W.drip.mul(cue2.x).mul(float(1).sub(ss(0.3, 0.75, abs(ny)))), 0, 1); }

// ------------------------------------------------------------------------------------------------ a small geometry builder
/** Collects triangles with named per-vertex attributes; toGeometry(THREE) makes the BufferGeometry. */
export class Builder {
  constructor(attrs = {}) { this.pos = []; this.nrm = []; this.idx = []; this.attrs = Object.fromEntries(Object.entries(attrs).map(([k, n]) => [k, { n, a: [] }])); this.n = 0; }
  vertex(p, n, extra = {}) { this.pos.push(p[0], p[1], p[2]); this.nrm.push(n[0], n[1], n[2]); for (const [k, at] of Object.entries(this.attrs)) { const v = extra[k] ?? 0; if (at.n === 1) at.a.push(v); else for (let i = 0; i < at.n; i++) at.a.push(v[i] ?? 0); } return this.n++; }
  tri(a, b, c) { this.idx.push(a, b, c); }
  quad(a, b, c, d) { this.idx.push(a, b, c, a, c, d); }
  toGeometry(THREE) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(this.pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(this.nrm), 3));
    for (const [k, at] of Object.entries(this.attrs)) g.setAttribute(k, new THREE.BufferAttribute(Float32Array.from(at.a), at.n));
    g.setIndex(new THREE.BufferAttribute(this.n > 65535 ? Uint32Array.from(this.idx) : Uint16Array.from(this.idx), 1)); g.computeBoundingSphere(); g.userData.growth = true; return g;
  }
}

/** a frame (t1, t2) perpendicular to unit n */
export function frameOf(n) {
  const ref = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  let x = ref[1] * n[2] - ref[2] * n[1], y = ref[2] * n[0] - ref[0] * n[2], z = ref[0] * n[1] - ref[1] * n[0]; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
  return [[x, y, z], [n[1] * z - n[2] * y, n[2] * x - n[0] * z, n[0] * y - n[1] * x]];
}
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], nrm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const V3 = { add, mul, nrm, cross, sub, dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len: (a) => Math.hypot(a[0], a[1], a[2]) };

/**
 * A tube along a polyline (parallel-transport frames): sides around, radius per point (array or fn(i, t)), optional caps. Per-vertex extras come from fn(i, t, k) -> object.
 * open: a hollow tube (the rim is closed with an inner wall of the same radius x inner); closeStart / closeEnd: round the ends off.
 */
export function addTube(B, pts, radius, sides, extra, o = {}) {
  const n = pts.length; if (n < 2) return;
  const rad = typeof radius === 'function' ? radius : (i) => radius[Math.min(i, radius.length - 1)];
  let tan = nrm(sub(pts[1], pts[0])), side = frameOf(tan)[0]; const rings = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(i - 1, 0)], b = pts[Math.min(i + 1, n - 1)], t = nrm(sub(b, a));
    side = nrm(sub(side, mul(t, V3.dot(side, t)))); const up = cross(t, side), r = rad(i, i / (n - 1)), ring = [], e = extra ? extra(i, i / (n - 1)) : {};
    for (let k = 0; k <= sides; k++) { const ang = k / sides * Math.PI * 2, d = add(mul(side, Math.cos(ang)), mul(up, Math.sin(ang))); ring.push(B.vertex(add(pts[i], mul(d, r)), d, e)); }
    rings.push(ring); tan = t;
  }
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < sides; k++) B.quad(rings[i][k], rings[i + 1][k], rings[i + 1][k + 1], rings[i][k + 1]);
  const cap = (i, dir, round) => {
    const e = extra ? extra(i, i / (n - 1)) : {}, tipP = add(pts[i], mul(nrm(sub(pts[i], pts[i + dir])), round)), c = B.vertex(tipP, nrm(sub(pts[i], pts[i + dir])), e);
    for (let k = 0; k < sides; k++) dir > 0 ? B.tri(rings[i][k + 1], rings[i][k], c) : B.tri(rings[i][k], rings[i][k + 1], c);
  };
  if (o.closeEnd !== false && !o.open) cap(n - 1, -1, rad(n - 1, 1) * (o.round ?? 1)); if (o.closeStart) cap(0, 1, rad(0, 0) * 0.5);
  void tan;
}

/** a hex (or n-sided) prism with a pointed or flat tip: base centre c, axis a (unit, length = len), radius r; extra per vertex */
export function addPrism(B, c, axis, len, r, sides, tipFrac, extra, twist = 0) {
  const [t1, t2] = frameOf(axis), base = [], top = [], tipP = add(c, mul(axis, len)), shoulder = add(c, mul(axis, len * (1 - tipFrac)));
  for (let k = 0; k <= sides; k++) { const ang = twist + k / sides * Math.PI * 2, d = add(mul(t1, Math.cos(ang)), mul(t2, Math.sin(ang))); const nrmA = nrm(add(d, mul(axis, 0.0)));
    base.push(B.vertex(add(c, mul(d, r)), nrmA, { ...extra, gt: 0 })); top.push(B.vertex(add(shoulder, mul(d, r * (tipFrac > 0 ? 1 : 0.8))), nrmA, { ...extra, gt: 1 - tipFrac })); }
  for (let k = 0; k < sides; k++) B.quad(base[k], base[k + 1], top[k + 1], top[k]);
  if (tipFrac > 0) { const ring = []; for (let k = 0; k <= sides; k++) { const ang = twist + k / sides * Math.PI * 2, d = add(mul(t1, Math.cos(ang)), mul(t2, Math.sin(ang))), nf = nrm(add(mul(d, tipFrac * len), mul(axis, r))); ring.push(B.vertex(add(shoulder, mul(d, r)), nf, { ...extra, gt: 1 - tipFrac })); }
    const apex = B.vertex(tipP, axis, { ...extra, gt: 1 }); for (let k = 0; k < sides; k++) B.tri(ring[k], ring[k + 1], apex); }
}
