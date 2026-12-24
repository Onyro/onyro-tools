// light-through.js: THE LIGHT-THROUGH MATERIAL BLOCK. The glow of light that comes through thin things: leaf and petal backlit by the sun, an ear, wax, jade, a lampshade, the soft terminator of skin. NOT real transmission (that needs a transparent, refractive pass and is refused on meshlets): a cheap back-light and wrap term added as emission, so it is opaque and meshlet-safe. back-light (Barre-Brisebois fake translucency) the sun is behind the surface and the eye in front: pow(saturate(dot(V, -(L + N * distortion))), sharpness), gated to the side facing away from the sun thickness local: (1 - thinness) varied by a slow noise (variation) and thinner on convex edges when the host feeds an edge term; transmitted light is exp(-3.2 * thickness): thin passes it, thick stops it wrap the soft terminator: the diffuse light that wraps past the shadow line, saturate((N.L + wrap) / (1 + wrap)) - saturate(N.L), added in the surface's own colour ambient a small share of the through-glow that stays on the lit side too (sky light through a leaf), so it reads under an overcast sky colour the light that comes out is the surface colour pushed saturated (Cd x 1.6) and mixed toward the colour knob by tint (a warm leaf-green, a petal red) KNOBS (uniforms; a slider builds no pipeline): strength, thinness, distortion, sharpness, wrap, ambient, variation, scale (m), tint, sunAzimuth (deg), sunHeight (deg), colour, seed throughAt(spec, p, N, V, base, edge?, L?) the JS twin: { through, wrapTerm, thickness, emissive:[r,g,b] }; L defaults to the sun from sunAzimuth and sunHeight lightThroughNodes(env, spec, inputs) { apply(baseCd) -> { Cd, emissive }, set(knobs), uniforms, attach(mat) }; inputs.p, N, V, L (a vec3 node toward the light), edge (0..1 node, convex edges)
import { clamp, resolveBlock, blockUniforms, makeSet, attachBlock, blockMaterial } from './block-kit.js';

export const THROUGH_KNOBS = Object.freeze({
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
});
export const THROUGH_COLOURS = { colour: '#ff9a4d' };
const RAD = Math.PI / 180, DECAY = 3.2;
export const resolveThrough = (spec) => resolveBlock(THROUGH_KNOBS, THROUGH_COLOURS, spec);
export const sunDir = (azimuth, height) => { const a = azimuth * RAD, h = height * RAD; return [Math.cos(h) * Math.sin(a), Math.sin(h), Math.cos(h) * Math.cos(a)]; };
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const nrm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };

export function throughAt(spec, p, N, V, base = [0.3, 0.3, 0.3], edge = 0, L = null) {
  const R = resolveThrough(spec), f = 1 / R.scale, ph = (R.seed * 0.6180339) % (2 * Math.PI), Ld = L ?? sunDir(R.sunAzimuth, R.sunHeight);
  const n = 0.5 * (Math.sin(p[0] * f * 1.9 + ph) + Math.sin(p[1] * f * 2.3 + ph * 1.3) * 0.5 + Math.sin(p[2] * f * 1.7 + ph * 0.7) * 0.5 + Math.sin((p[0] + p[2]) * f * 3.1 + ph)) * 0.5;
  const thick = clamp((1 - R.thinness) * (1 + R.variation * 0.8 * n) * (1 - 0.5 * edge), 0, 1.5), trans = Math.exp(-DECAY * thick);
  const nl = dot3(N, Ld), H = nrm(Ld.map((l, i) => l + N[i] * R.distortion)), back = Math.pow(clamp(-dot3(V, H), 0, 1), R.sharpness);
  const gate = clamp(0.5 - 0.5 * nl, 0, 1), wrapTerm = clamp((nl + R.wrap) / (1 + R.wrap), 0, 1) - clamp(nl, 0, 1);
  const through = trans * (back * gate + R.ambient * 0.5) * R.strength;
  const sc = base.map((c, i) => c * 1.6 * (1 - R.tint) + R.colour[i] * R.tint);
  return { through, wrapTerm, thickness: thick, emissive: sc.map((c, i) => c * through + base[i] * wrapTerm * R.strength * 0.6) };
}
export function applyThroughJS(spec, base, p, N, V, edge = 0, L = null) { const T = throughAt(spec, p, N, V, base, edge, L); return { Cd: base.slice(), emissive: T.emissive, through: T.through }; }

export function throughUniforms(env, spec = {}) { return blockUniforms(env, THROUGH_KNOBS, THROUGH_COLOURS, spec); }
export function lightThroughNodes(env, spec = {}, inputs = {}) {
  const T = env.TSL, { float, vec3, sin, cos, exp, pow, clamp: cl, dot, normalize } = T;
  const made = inputs.uniforms ?? throughUniforms(env, spec), U = made.U, cu = made.colour.colour, colourN = vec3(cu[0], cu[1], cu[2]);
  let R = made.spec;
  const p = inputs.p ?? T.positionLocal, N = inputs.N ?? T.normalWorldGeometry, V = inputs.V ?? normalize(T.cameraPosition.sub(T.positionWorld)), edge = inputs.edge ?? float(0);
  const a = U.sunAzimuth.mul(RAD), h = U.sunHeight.mul(RAD), L = inputs.L ?? vec3(cos(h).mul(sin(a)), sin(h), cos(h).mul(cos(a)));
  const f = float(1).div(U.scale), ph = U.seed.mul(0.6180339).mod(2 * Math.PI), q = p.mul(f);
  const n = sin(q.x.mul(1.9).add(ph)).add(sin(q.y.mul(2.3).add(ph.mul(1.3))).mul(0.5)).add(sin(q.z.mul(1.7).add(ph.mul(0.7))).mul(0.5)).add(sin(q.x.add(q.z).mul(3.1).add(ph))).mul(0.25);
  const thick = cl(U.thinness.oneMinus().mul(float(1).add(U.variation.mul(0.8).mul(n))).mul(float(1).sub(edge.mul(0.5))), 0, 1.5), trans = exp(thick.mul(-DECAY));
  const nl = dot(N, L).toVar(), H = normalize(L.add(N.mul(U.distortion))), back = pow(cl(dot(V, H).negate(), 0, 1), U.sharpness);
  const gate = cl(nl.mul(-0.5).add(0.5), 0, 1), wrapTerm = cl(nl.add(U.wrap).div(U.wrap.add(1)), 0, 1).sub(cl(nl, 0, 1));
  const through = trans.mul(back.mul(gate).add(U.ambient.mul(0.5))).mul(U.strength).toVar();
  const apply = (baseCd) => {
    const sc = baseCd.mul(U.tint.oneMinus().mul(1.6)).add(colourN.mul(U.tint));
    return { Cd: baseCd, emissive: sc.mul(through).add(baseCd.mul(wrapTerm).mul(U.strength).mul(0.6)), through };
  };
  const B = { through, wrapTerm, thickness: thick, apply, uniforms: { ...U, colour: cu }, get spec() { return R; } };
  B.set = makeSet(THROUGH_KNOBS, THROUGH_COLOURS, made, () => R, (r) => { R = r; });
  B.attach = (mat, inp) => attachBlock(env, mat, B, inp);
  return B;
}
export function createLightThroughMaterial(env, spec = {}, base = [0.12, 0.3, 0.08], inputs = {}) { return blockMaterial(env, lightThroughNodes(env, spec, inputs), base, 0.5, 0); }
