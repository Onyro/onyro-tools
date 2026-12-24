// translucent.js: THE TRANSLUCENT MATERIAL BLOCK. One block every element takes: light that comes through a body, opaque, uniforms only, no positionNode, no alpha, no texture, no attribute of its own (a host feeds the baked thickness as a node), so meshlets keep working. It widens Light-through (blocks/light-through.js: the thin sheet, kept as it was) with two more bodies in ONE shader; the mode is a uniform, so a slider or a mode change builds no pipeline. mode 0 THIN SHEET leaf, petal, ribbon, tentacle tip: the Barre-Brisebois back-light (sun behind, eye in front) through a thinness that a slow noise and the convex edges vary; exp(-absorb * thickness) mode 1 THICK coral flesh, jelly, wax, jade, opal, agate, pearl: Beer-Lambert through a BAKED thickness per vertex (inward ray to the far wall, normalised 0..1 by the item's own depth, bakeThickness below, made at Library save or build). The light's path is the baked depth lengthened by the slant of the light (mrdoob's Melt idea: the thickness toward the light); the colour that survives is the surface colour pushed saturated and stained deeper the longer the path (pow(colour, path * absorb)) mode 2 WRAP far canopies and anything small: only the soft terminator and the ambient through-glow, no back lobe, no noise term (cheapest outputs; the shader is still one) Glass tiers stay in glass-member.js (solid / translucent / refract / refract-hd): its translucent tier is this block's twin for a member that must be see-through; this block replaces three's transmission on opaque looks (agate, frosted, opal, pearl, internal flow), which put an object in the sorted transparent pass and off the meshlet route. KNOBS (all uniforms): strength, thinness, distortion, sharpness, wrap, ambient, variation, scale, tint, sunAzimuth, sunHeight (as Light-through) and mode, absorb (1/depth), depth (the body's size in the baked unit, a multiplier), colour, seed. A host with no baked thickness gets the thinness knob in thick mode too, so the mode always works. translucentAt(spec, p, N, V, base, edge?, L?, thick?) the JS twin: { through, wrapTerm, thickness, path, emissive:[r,g,b] } translucentNodes(env, spec, inputs) { apply(baseCd) -> { Cd, emissive }, set(knobs), uniforms, attach(mat) }; inputs.p, N, V, L, edge as Light-through, inputs.thick (0..1 node, the baked thickness) bakeThickness({ positions, normals, index }, opts) { thick: Float32Array 0..1, depth: metres of the deepest vertex }: one inward ray (and four of a small cone) per vertex against the mesh, uniform grid + DDA bakeThicknessGeometry(THREE, geometry, opts) writes the 'thick' attribute (C18: normalised, userData.thickDepth is the metres) onto a BufferGeometry TRANSLUCENT_PRESETS the data: Leaf, Petal, Coral flesh, Jelly, Wax, Jade, Opal, Frosted agate, Pearlescent, Translucent stone, Holographic glass (opaque), Organic alien, Far canopy
import { clamp, resolveBlock, blockUniforms, makeSet, attachBlock, blockMaterial } from './block-kit.js';
import { sunDir } from './light-through.js';

export const TRANSLUCENT_KNOBS = Object.freeze({
  strength: { min: 0, max: 3, def: 1, label: 'Strength' },
  thinness: { min: 0, max: 1, def: 0.6, label: 'Thinness' },
  distortion: { min: 0, max: 1, def: 0.3, label: 'Distortion' },
  sharpness: { min: 0.5, max: 12, def: 3, label: 'Sharpness' },
  wrap: { min: 0, max: 1, def: 0.4, label: 'Soft edge' },
  ambient: { min: 0, max: 1, def: 0.15, label: 'Ambient' },
  variation: { min: 0, max: 1, def: 0.4, label: 'Variation' },
  scale: { min: 0.05, max: 8, def: 0.4, unit: 'm', label: 'Variation size' },
  tint: { min: 0, max: 1, def: 0.5, label: 'Tint' },
  sunAzimuth: { min: 0, max: 360, def: 40, unit: 'deg', label: 'Sun direction' },
  sunHeight: { min: -10, max: 90, def: 55, unit: 'deg', label: 'Sun height' },
  mode: { min: 0, max: 2, def: 0, label: 'Body (0 thin sheet, 1 thick, 2 wrap)' },
  absorb: { min: 0.5, max: 8, def: 3.2, label: 'Absorption' },
  depth: { min: 0.1, max: 3, def: 1, label: 'Body depth' },
});
export const TRANSLUCENT_COLOURS = { colour: '#ff9a4d' };
const DECAY = 3.2;
export const resolveTranslucent = (spec) => resolveBlock(TRANSLUCENT_KNOBS, TRANSLUCENT_COLOURS, spec);
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const nrm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
/** the three mode weights from the mode uniform: step masks, no branch (the same arithmetic in TSL) */
export const modeWeights = (mode) => { const s1 = mode >= 0.5 ? 1 : 0, s2 = mode >= 1.5 ? 1 : 0; return { thin: 1 - s1, thick: s1 * (1 - s2), wrap: s2 }; };

export function translucentAt(spec, p, N, V, base = [0.3, 0.3, 0.3], edge = 0, L = null, thick = null) {
  const R = resolveTranslucent(spec), f = 1 / R.scale, ph = (R.seed * 0.6180339) % (2 * Math.PI), Ld = L ?? sunDir(R.sunAzimuth, R.sunHeight), W = modeWeights(R.mode);
  const n = 0.5 * (Math.sin(p[0] * f * 1.9 + ph) + Math.sin(p[1] * f * 2.3 + ph * 1.3) * 0.5 + Math.sin(p[2] * f * 1.7 + ph * 0.7) * 0.5 + Math.sin((p[0] + p[2]) * f * 3.1 + ph)) * 0.5;
  const thinThick = clamp((1 - R.thinness) * (1 + R.variation * 0.8 * n) * (1 - 0.5 * edge), 0, 1.5);
  const nl = dot3(N, Ld), H = nrm(Ld.map((l, i) => l + N[i] * R.distortion)), back = Math.pow(clamp(-dot3(V, H), 0, 1), R.sharpness);
  const gate = clamp(0.5 - 0.5 * nl, 0, 1), wrapTerm = clamp((nl + R.wrap) / (1 + R.wrap), 0, 1) - clamp(nl, 0, 1), amb = R.ambient * 0.5;
  const t0 = thick ?? clamp(1 - R.thinness, 0, 1), path = clamp(t0 * R.depth / Math.max(-nl, 0.25), 0, 4);
  const thinThrough = Math.exp(-DECAY * thinThick) * (back * gate + amb);
  const thickThrough = Math.exp(-R.absorb * path * 0.5) * (Math.pow(back, 0.5) * gate * 0.6 + gate * 0.25 + amb * 1.4);
  const wrapThrough = amb * 1.6;
  const through = (W.thin * thinThrough + W.thick * thickThrough + W.wrap * wrapThrough) * R.strength;
  const stain = Math.min(1, path * R.absorb * 0.25) * W.thick;
  const sc = base.map((c, i) => { const s = c * 1.6 * (1 - R.tint) + R.colour[i] * R.tint; return s * (1 - stain) + s * s * stain * 1.4; });
  return { through, wrapTerm, thickness: W.thick ? t0 : thinThick, path, emissive: sc.map((c, i) => c * through + base[i] * wrapTerm * R.strength * (W.wrap ? 1 : 0.6)) };
}
export function applyTranslucentJS(spec, base, p, N, V, edge = 0, L = null, thick = null) { const T = translucentAt(spec, p, N, V, base, edge, L, thick); return { Cd: base.slice(), emissive: T.emissive, through: T.through }; }

export function translucentUniforms(env, spec = {}) { return blockUniforms(env, TRANSLUCENT_KNOBS, TRANSLUCENT_COLOURS, spec); }
export function translucentNodes(env, spec = {}, inputs = {}) {
  const T = env.TSL, { float, vec3, sin, cos, exp, pow, clamp: cl, dot, normalize, step, max, min } = T, RAD = Math.PI / 180;
  const made = inputs.uniforms ?? translucentUniforms(env, spec), U = made.U, cu = made.colour.colour, colourN = vec3(cu[0], cu[1], cu[2]);
  let R = made.spec;
  const p = inputs.p ?? T.positionLocal, N = inputs.N ?? T.normalWorldGeometry, V = inputs.V ?? normalize(T.cameraPosition.sub(T.positionWorld)), edge = inputs.edge ?? float(0);
  const a = U.sunAzimuth.mul(RAD), h = U.sunHeight.mul(RAD), L = inputs.L ?? vec3(cos(h).mul(sin(a)), sin(h), cos(h).mul(cos(a)));
  const f = float(1).div(U.scale), ph = U.seed.mul(0.6180339).mod(2 * Math.PI), q = p.mul(f);
  const n = sin(q.x.mul(1.9).add(ph)).add(sin(q.y.mul(2.3).add(ph.mul(1.3))).mul(0.5)).add(sin(q.z.mul(1.7).add(ph.mul(0.7))).mul(0.5)).add(sin(q.x.add(q.z).mul(3.1).add(ph))).mul(0.25);
  const s1 = step(0.5, U.mode), s2 = step(1.5, U.mode), wThin = float(1).sub(s1), wThick = s1.mul(float(1).sub(s2)), wWrap = s2;
  const thinThick = cl(U.thinness.oneMinus().mul(float(1).add(U.variation.mul(0.8).mul(n))).mul(float(1).sub(edge.mul(0.5))), 0, 1.5);
  const nl = dot(N, L).toVar(), H = normalize(L.add(N.mul(U.distortion))), back = pow(cl(dot(V, H).negate(), 0, 1), U.sharpness).toVar();
  const gate = cl(nl.mul(-0.5).add(0.5), 0, 1).toVar(), wrapTerm = cl(nl.add(U.wrap).div(U.wrap.add(1)), 0, 1).sub(cl(nl, 0, 1)), amb = U.ambient.mul(0.5);
  const t0 = inputs.thick ?? U.thinness.oneMinus(), path = cl(t0.mul(U.depth).div(max(nl.negate(), 0.25)), 0, 4).toVar();
  const thinThrough = exp(thinThick.mul(-DECAY)).mul(back.mul(gate).add(amb));
  const thickThrough = exp(path.mul(U.absorb).mul(-0.5)).mul(pow(back, 0.5).mul(gate).mul(0.6).add(gate.mul(0.25)).add(amb.mul(1.4)));
  const through = wThin.mul(thinThrough).add(wThick.mul(thickThrough)).add(wWrap.mul(amb.mul(1.6))).mul(U.strength).toVar();
  const stain = min(path.mul(U.absorb).mul(0.25), 1).mul(wThick).toVar(), wrapK = float(0.6).add(wWrap.mul(0.4));
  const apply = (baseCd) => {
    const s = baseCd.mul(U.tint.oneMinus().mul(1.6)).add(colourN.mul(U.tint)), sc = s.mul(float(1).sub(stain)).add(s.mul(s).mul(stain).mul(1.4));
    return { Cd: baseCd, emissive: sc.mul(through).add(baseCd.mul(wrapTerm).mul(U.strength).mul(wrapK)), through };
  };
  /*
 * the same light for any L, the parts that do not depend on it shared (the noise, the thinness, the mode weights): a lighting model calls at(L) once per light
 * with the light's own direction (materials/blocks/skin.js), so the fixed sunAzimuth/sunHeight is only the emission route's default. ambient: the L-free share (the sky's and the bounce's through-glow)
 */
  const thinT = exp(thinThick.mul(-DECAY)).toVar(), t0s = t0.toVar();
  const at = (Lx) => {
    const nlx = dot(N, Lx).toVar(), Hx = normalize(Lx.add(N.mul(U.distortion))), bx = pow(cl(dot(V, Hx).negate(), 0, 1), U.sharpness).toVar(), gx = cl(nlx.mul(-0.5).add(0.5), 0, 1).toVar();
    const px = cl(t0s.mul(U.depth).div(max(nlx.negate(), 0.25)), 0, 4).toVar();
    const tx = wThin.mul(thinT.mul(bx.mul(gx).add(amb))).add(wThick.mul(exp(px.mul(U.absorb).mul(-0.5)).mul(pow(bx, 0.5).mul(gx).mul(0.6).add(gx.mul(0.25)).add(amb.mul(1.4))))).add(wWrap.mul(amb.mul(1.6))).mul(U.strength);
    return { through: tx, wrapTerm: cl(nlx.add(U.wrap).div(U.wrap.add(1)), 0, 1).sub(cl(nlx, 0, 1)), stain: min(px.mul(U.absorb).mul(0.25), 1).mul(wThick), path: px };
  };
  const ambient = wThin.mul(thinT).add(wThick.mul(exp(t0s.mul(U.depth).mul(U.absorb).mul(-0.5)).mul(1.4))).add(wWrap.mul(1.6)).mul(amb).mul(U.strength).toVar();
  const colourOf = (baseCd, st = float(0)) => { const s = baseCd.mul(U.tint.oneMinus().mul(1.6)).add(colourN.mul(U.tint)); return s.mul(float(1).sub(st)).add(s.mul(s).mul(st).mul(1.4)); };
  const B = { through, wrapTerm, thickness: thinThick, path, apply, at, ambient, colourOf, wrapK, uniforms: { ...U, colour: cu }, get spec() { return R; } };
  B.set = makeSet(TRANSLUCENT_KNOBS, TRANSLUCENT_COLOURS, made, () => R, (r) => { R = r; });
  B.attach = (mat, inp) => attachBlock(env, mat, B, inp);
  return B;
}
export function createTranslucentMaterial(env, spec = {}, base = [0.12, 0.3, 0.08], inputs = {}) { return blockMaterial(env, translucentNodes(env, spec, inputs), base, 0.5, 0); }

// ------------------------------------------------------------------------------------------------ the thickness bake (Library save or build, never at runtime)
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Moller-Trumbore: the distance along dir to the triangle, or Infinity */
function rayTri(o, d, a, b, c) {
  const e1 = sub(b, a), e2 = sub(c, a), pv = cross(d, e2), det = dot3(e1, pv); if (Math.abs(det) < 1e-12) return Infinity;
  const inv = 1 / det, tv = sub(o, a), u = dot3(tv, pv) * inv; if (u < 0 || u > 1) return Infinity;
  const qv = cross(tv, e1), v = dot3(d, qv) * inv; if (v < 0 || u + v > 1) return Infinity;
  const t = dot3(e2, qv) * inv; return t > 1e-6 ? t : Infinity;
}
/** thick per vertex, 0..1 (inward distance to the far wall / the deepest, capped by opts.maxDepth metres); an open sheet (a ray that leaves) is thin: opts.sheet (0..1, default 0.04).
 *  positions, normals: flat Float32Arrays (3 per vertex); index: optional triangle list. Deterministic. */
export function bakeThickness(geo, opts = {}) {
  const P = geo.positions, Nn = geo.normals, nv = P.length / 3, idx = geo.index ?? Array.from({ length: nv }, (_, i) => i), nt = Math.floor(idx.length / 3);
  const sheet = opts.sheet ?? 0.04, cone = opts.cone ?? 0.35;
  const mn = [1e30, 1e30, 1e30], mx = [-1e30, -1e30, -1e30];
  for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], P[i * 3 + k]); mx[k] = Math.max(mx[k], P[i * 3 + k]); }
  const diag = Math.hypot(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) || 1, maxDepth = opts.maxDepth ?? diag * 0.5;
  const G = clamp(Math.round(Math.cbrt(nt) * 0.8), 1, 64), cs = [0, 1, 2].map((k) => (mx[k] - mn[k] + 1e-9) / G), cells = new Map();
  const vtx = (i) => [P[idx[i] * 3], P[idx[i] * 3 + 1], P[idx[i] * 3 + 2]];
  const cid = (x, y, z) => (x * G + y) * G + z, ci = (v, k) => clamp(Math.floor((v - mn[k]) / cs[k]), 0, G - 1);
  for (let t = 0; t < nt; t++) {
    const a = vtx(t * 3), b = vtx(t * 3 + 1), c = vtx(t * 3 + 2), lo = [0, 1, 2].map((k) => ci(Math.min(a[k], b[k], c[k]), k)), hi = [0, 1, 2].map((k) => ci(Math.max(a[k], b[k], c[k]), k));
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const key = cid(x, y, z); (cells.get(key) ?? cells.set(key, []).get(key)).push(t); }
  }
  const cast = (o, d, ex) => {
    let best = Infinity; const seen = new Set();
    let c = [ci(o[0], 0), ci(o[1], 1), ci(o[2], 2)], step = [0, 0, 0], tMax = [Infinity, Infinity, Infinity], tD = [Infinity, Infinity, Infinity];
    for (let k = 0; k < 3; k++) if (Math.abs(d[k]) > 1e-12) { step[k] = d[k] > 0 ? 1 : -1; const edge = mn[k] + (c[k] + (step[k] > 0 ? 1 : 0)) * cs[k]; tMax[k] = (edge - o[k]) / d[k]; tD[k] = cs[k] / Math.abs(d[k]); }
    for (let guard = 0; guard < G * 3 + 3; guard++) {
      const list = cells.get(cid(c[0], c[1], c[2]));
      if (list) for (const t of list) { if (seen.has(t)) continue; seen.add(t); const h = rayTri(o, d, vtx(t * 3), vtx(t * 3 + 1), vtx(t * 3 + 2)); if (h < best) best = h; }
      const k = tMax[0] < tMax[1] ? (tMax[0] < tMax[2] ? 0 : 2) : (tMax[1] < tMax[2] ? 1 : 2);
      if (best <= tMax[k]) break; c[k] += step[k]; if (c[k] < 0 || c[k] >= G) break; tMax[k] += tD[k];
    }
    return best;
  };
  const thick = new Float32Array(nv); let deepest = 0;
  const raw = new Float32Array(nv);
  for (let i = 0; i < nv; i++) {
    const n = nrm([Nn[i * 3], Nn[i * 3 + 1], Nn[i * 3 + 2]]), o = [P[i * 3] - n[0] * 1e-4, P[i * 3 + 1] - n[1] * 1e-4, P[i * 3 + 2] - n[2] * 1e-4];
    const t1 = nrm(Math.abs(n[1]) < 0.9 ? cross(n, [0, 1, 0]) : cross(n, [1, 0, 0])), t2 = cross(n, t1); let sum = 0, hits = 0;
    for (let r = 0; r < 5; r++) {
      const a = r === 0 ? 0 : cone, ang = r * 1.5708, d = nrm([-n[0] + a * (t1[0] * Math.cos(ang) + t2[0] * Math.sin(ang)), -n[1] + a * (t1[1] * Math.cos(ang) + t2[1] * Math.sin(ang)), -n[2] + a * (t1[2] * Math.cos(ang) + t2[2] * Math.sin(ang))]);
      const h = cast(o, d); if (h < Infinity) { sum += Math.min(h, maxDepth); hits++; }
    }
    raw[i] = hits ? sum / hits : -1; if (raw[i] > deepest) deepest = raw[i];
  }
  const D = Math.max(deepest, 1e-6);
  for (let i = 0; i < nv; i++) thick[i] = raw[i] < 0 ? sheet : clamp(raw[i] / D, sheet, 1);
  return { thick, depth: D };
}
export function bakeThicknessGeometry(THREE, geometry, opts = {}) {
  const pos = geometry.attributes.position, nor = geometry.attributes.normal ?? (geometry.computeVertexNormals(), geometry.attributes.normal);
  const r = bakeThickness({ positions: pos.array, normals: nor.array, index: geometry.index ? Array.from(geometry.index.array) : null }, opts);
  geometry.setAttribute('thick', new THREE.BufferAttribute(r.thick, 1)); geometry.userData.thickDepth = r.depth; return r;
}

// ------------------------------------------------------------------------------------------------ the presets (data; the five that were three's transmission (agate, holographic glass, frosted, opal, internal flow) leave the sorted transparent pass. Colours are sRGB hex; every other value is a knob above.
export const TRANSLUCENT_PRESETS = Object.freeze([
  { id: 'leaf', name: 'Leaf (thin sheet)', words: ['leaf', 'backlit leaf', 'green glow', 'foliage', 'sunlit leaf'], base: '#2f7a2a', spec: { mode: 0, strength: 1.1, thinness: 0.72, distortion: 0.3, sharpness: 2.8, wrap: 0.35, ambient: 0.2, variation: 0.35, scale: 0.15, tint: 0.45, colour: '#a6e045' } },
  { id: 'petal', name: 'Petal (thin sheet)', words: ['petal', 'flower petal', 'backlit petal', 'poppy', 'silk'], base: '#d8486a', spec: { mode: 0, strength: 1.2, thinness: 0.8, distortion: 0.4, sharpness: 2.2, wrap: 0.5, ambient: 0.22, variation: 0.3, scale: 0.05, tint: 0.4, colour: '#ff6a8c' } },
  { id: 'coral-flesh', name: 'Coral flesh (thick)', words: ['coral flesh', 'living coral', 'polyp flesh', 'reef'], base: '#e0735a', spec: { mode: 1, strength: 1.1, thinness: 0.5, distortion: 0.35, sharpness: 3, wrap: 0.5, ambient: 0.2, variation: 0.35, scale: 0.08, tint: 0.4, absorb: 3, depth: 1, colour: '#ff9a7a' } },
  { id: 'jelly', name: 'Jelly (thick)', words: ['jelly', 'jellyfish', 'gelatin', 'aspic', 'medusa'], base: '#7fb8d8', spec: { mode: 1, strength: 1.3, thinness: 0.55, distortion: 0.5, sharpness: 2, wrap: 0.7, ambient: 0.3, variation: 0.15, scale: 0.3, tint: 0.3, absorb: 1.6, depth: 1, colour: '#a8e4ff' } },
  { id: 'wax', name: 'Wax (thick)', words: ['wax', 'candle', 'wax flower', 'soap', 'translucent wax'], base: '#efe0b8', spec: { mode: 1, strength: 1.1, thinness: 0.4, distortion: 0.3, sharpness: 2.2, wrap: 0.6, ambient: 0.28, variation: 0.1, scale: 0.4, tint: 0.35, absorb: 2.2, depth: 1, colour: '#ffb068' } },
  { id: 'jade', name: 'Jade (thick)', words: ['jade', 'green stone', 'nephrite', 'translucent stone', 'soapstone'], base: '#3f9a6a', spec: { mode: 1, strength: 1.0, thinness: 0.3, distortion: 0.25, sharpness: 3, wrap: 0.45, ambient: 0.22, variation: 0.25, scale: 0.3, tint: 0.5, absorb: 4, depth: 1, colour: '#6af0a0' } },
  { id: 'opal', name: 'Opal (thick)', words: ['opal', 'milky stone', 'moonstone', 'milk glass'], base: '#cfd8e8', spec: { mode: 1, strength: 1.2, thinness: 0.45, distortion: 0.4, sharpness: 2.4, wrap: 0.65, ambient: 0.3, variation: 0.3, scale: 0.2, tint: 0.55, absorb: 2.4, depth: 1, colour: '#9ac8ff' } },
  { id: 'frosted-agate', name: 'Frosted agate (thick)', words: ['agate', 'frosted', 'frosted glass', 'chalcedony', 'milky mass'], base: '#6e8f86', spec: { mode: 1, strength: 1.15, thinness: 0.35, distortion: 0.3, sharpness: 3.5, wrap: 0.5, ambient: 0.24, variation: 0.5, scale: 0.12, tint: 0.5, absorb: 3.6, depth: 1, colour: '#8affd0' } },
  { id: 'pearlescent', name: 'Pearlescent (thick)', words: ['pearl', 'pearlescent', 'nacre', 'mother of pearl'], base: '#e8dce8', spec: { mode: 1, strength: 0.9, thinness: 0.5, distortion: 0.45, sharpness: 2.6, wrap: 0.7, ambient: 0.26, variation: 0.35, scale: 0.15, tint: 0.4, absorb: 2, depth: 1, colour: '#ffc8f0' } },
  { id: 'translucent-stone', name: 'Translucent stone (thick)', words: ['translucent stone', 'alabaster', 'onyx', 'honey calcite'], base: '#c8a070', spec: { mode: 1, strength: 1.0, thinness: 0.32, distortion: 0.3, sharpness: 3, wrap: 0.5, ambient: 0.2, variation: 0.4, scale: 0.35, tint: 0.5, absorb: 3.4, depth: 1, colour: '#ffa850' } },
  { id: 'holographic-glass', name: 'Holographic glass (opaque)', words: ['holographic glass', 'holo glass', 'prism', 'lime glass'], base: '#7fd26a', spec: { mode: 1, strength: 1.3, thinness: 0.4, distortion: 0.7, sharpness: 2, wrap: 0.6, ambient: 0.35, variation: 0.2, scale: 0.1, tint: 0.65, absorb: 2.8, depth: 1, colour: '#5af0d0' } },
  { id: 'organic-alien', name: 'Organic alien (thick)', words: ['alien skin', 'organic alien', 'flesh', 'creature skin', 'viscera'], base: '#6a3a8a', spec: { mode: 1, strength: 0.8, thinness: 0.3, distortion: 0.3, sharpness: 3.2, wrap: 0.4, ambient: 0.16, variation: 0.55, scale: 0.18, tint: 0.55, absorb: 4.5, depth: 1, colour: '#c050ff' } },
  { id: 'far-canopy', name: 'Far canopy (wrap)', words: ['far canopy', 'distant foliage', 'treetop glow', 'cheap leaf'], base: '#2a6a2a', spec: { mode: 2, strength: 1.0, wrap: 0.5, ambient: 0.35, tint: 0.4, colour: '#9ad040' } },
]);
export const translucentPreset = (id) => TRANSLUCENT_PRESETS.find((p) => p.id === id) ?? null;

// ------------------------------------------------------------------------------------------------ reaching a host's block (clone-safe: three's Material.clone JSON-copies userData, so the block is never stored there)
const HOSTED = new WeakMap();
/** a host registers the block it built into its material; a slider, a test or a stage reaches it with translucentOf(material) */
export function registerTranslucent(mat, B) { HOSTED.set(mat, B); return B; }
export const translucentOf = (mat) => HOSTED.get(mat) ?? null;

// ------------------------------------------------------------------------------------------------ THE ONE DECLARATION of a thin surface's light Every leaf, petal and grass material says here how much light it lets through and whether it is cut out; the path tracer (pathtrace/bvh.js ptMaterialOf), the light cache and the tracer's stand-ins (trace/service-proxies.js, carpet-proxies.js) read this one place. One canonical name each: translucency, cutout (three's transmission stays glass only). declareLight(material, { translucency, mode, cutout }) translucency 0..1, the share of the light that comes through (the tracer's back lobe and its shadow rays take albedo x translucency): a number, a live uniform ({ value }) or a function (the slider's scale), read at each BVH build mode the block's body: 0 thin sheet (leaf, petal, blade), 1 thick, 2 wrap (far canopy) cutout null, or { kind: 'sdf' | 'atlas' | 'opacity', coverage }: coverage is the share of the card the leaf covers (0..1, a number or a function), the share of the shadow rays the card stops in the tracer; a null coverage keeps the card solid there (as before) lightOf(material) -> { translucency, mode, cutout: { kind, coverage } | null } | null the declaration read now, as numbers Kept in a WeakMap beside the block's, never in userData; a clone declares again (its host does) or reads as undeclared.
const LIGHT = new WeakMap();
const valueOf = (v) => { const x = typeof v === 'function' ? v() : v && typeof v === 'object' && 'value' in v ? v.value : v; return Number.isFinite(x) ? x : null; };
export function declareLight(mat, d = {}) { if (mat) LIGHT.set(mat, { translucency: d.translucency ?? 0, mode: d.mode ?? 0, cutout: d.cutout ?? null }); return mat; }
export function lightOf(mat) {
  const d = mat ? LIGHT.get(mat) : null; if (!d) return null;
  const t = valueOf(d.translucency), c = d.cutout, cov = c ? valueOf(c.coverage) : null;
  return { translucency: clamp(t ?? 0, 0, 1), mode: d.mode, cutout: c ? { kind: c.kind ?? 'opacity', coverage: cov == null ? null : clamp(cov, 0, 1) } : null };
}
/** the share of a cut-out mask's texels at or over the alpha test (RGBA bytes, every `step`th texel): the coverage a declaration hands the tracer */
export function maskCoverage(rgba, alphaTest = 0.5, step = 7) { let n = 0, k = 0; const a = Math.round(alphaTest * 255); for (let i = 3; i < rgba.length; i += 4 * step) { n++; if (rgba[i] >= a) k++; } return n ? k / n : null; }
