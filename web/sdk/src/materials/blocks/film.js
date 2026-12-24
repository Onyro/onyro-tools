// film.js: THE THIN FILM MATERIAL BLOCK. The soap-bubble / oil-slick / beetle-shell colour that turns with the angle you look from, on the WHOLE surface of any opaque material (the Obsidian mineral skin has it as a rim effect inside one shader; this is the block any material takes and stacks with veins, cracks, strata, relief and light-through). physics, cheap: a film of thickness d and index n between air and the surface; light reflecting off its top and bottom interferes. Path difference 2 n d cos(theta_t), where theta_t is the angle inside the film (Snell: sin t = sin i / n). Each colour channel (650, 550, 450 nm) reflects 0.5 + 0.5 cos(2 pi path / wavelength), so the colour walks through the rainbow as the view angle (and the thickness) changes. The thickness wanders slowly over the surface (a few sines, no texture): swirls like oil on water. Opaque, no transparency, no derivative, no attribute: a colour tint of the albedo plus a small angle-dependent emission so it reads on dark bases. KNOBS (uniforms; a slider builds no pipeline): strength, thickness (nm), ior, variation, scale (m), edge, glow, seed filmAt(spec, p, N, V) the JS twin: { film:[r,g,b], weight, mix, emissive:[r,g,b] }; p object space metres, N and V unit vectors (V toward the eye) applyFilmJS(spec, base, p, N, V) Cd' and emissive on a base colour filmNodes(env, spec, inputs) { apply(baseCd) -> { Cd, emissive }, set(knobs), uniforms, attach(mat) }; inputs.p (positionLocal), inputs.N (normalWorldGeometry), inputs.V (the eye direction), inputs.dMul
import { clamp, resolveBlock, blockUniforms, makeSet, attachBlock, blockMaterial } from './block-kit.js';

export const FILM_KNOBS = Object.freeze({
  strength: { min: 0, max: 1, def: 0.8, label: 'Strength' },
  thickness: { min: 80, max: 900, def: 380, unit: 'nm', label: 'Thickness' },
  ior: { min: 1.05, max: 2.4, def: 1.4, label: 'Film index' },
  variation: { min: 0, max: 1, def: 0.5, label: 'Variation' },
  scale: { min: 0.05, max: 8, def: 0.6, unit: 'm', label: 'Swirl size' },
  edge: { min: 0, max: 1, def: 0.35, label: 'Edge bias' },
  glow: { min: 0, max: 2, def: 0.5, label: 'Glow' },
});
export const FILM_COLOURS = {};
export const LAMBDA = [650, 550, 450];
const TAU = Math.PI * 2;

export const resolveFilm = (spec) => resolveBlock(FILM_KNOBS, FILM_COLOURS, spec);
const swirl = (x, y, z, ph) => (Math.sin(x * 1.7 + ph) + Math.sin(y * 2.3 + ph * 1.3) + Math.sin(z * 1.9 + ph * 0.7) + Math.sin((x + y + z) * 3.1 + ph * 0.4)) * 0.25;
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function filmAt(spec, p, N, V) {
  const R = resolveFilm(spec), f = 1 / R.scale, ph = (R.seed * 0.6180339) % TAU;
  const cosv = clamp(dot3(N, V), 0, 1), sin2 = 1 - cosv * cosv, cost = Math.sqrt(Math.max(0, 1 - sin2 / (R.ior * R.ior)));
  const d = R.thickness * (1 + R.variation * 0.6 * swirl(p[0] * f, p[1] * f, p[2] * f, ph)), opd = 2 * R.ior * d * cost;
  const film = LAMBDA.map((l) => 0.5 + 0.5 * Math.cos((TAU * opd) / l));
  const graze = Math.pow(1 - cosv, 1.5), weight = R.strength * ((1 - R.edge) + R.edge * graze);
  const e = weight * R.glow * 0.5 * (0.15 + 0.85 * (1 - cosv) * (1 - cosv));
  return { film, weight, mix: weight, cosv, emissive: film.map((c) => c * e) };
}
export function applyFilmJS(spec, base, p, N, V) {
  const F = filmAt(spec, p, N, V);
  return { Cd: base.map((c, i) => c + (c * F.film[i] * 2 + F.film[i] * 0.12 - c) * F.weight), emissive: F.emissive, weight: F.weight };
}

export function filmUniforms(env, spec = {}) { return blockUniforms(env, FILM_KNOBS, FILM_COLOURS, spec); }
export function filmNodes(env, spec = {}, inputs = {}) {
  const T = env.TSL, { float, vec3, sin, cos, sqrt, pow, clamp: cl, dot, normalize } = T;
  const made = inputs.uniforms ?? filmUniforms(env, spec), U = made.U;
  let R = made.spec;
  const p = inputs.p ?? T.positionLocal, N = inputs.N ?? T.normalWorldGeometry, V = inputs.V ?? normalize(T.cameraPosition.sub(T.positionWorld));
  const f = float(1).div(U.scale), ph = U.seed.mul(0.6180339).mod(TAU), q = p.mul(f);
  const sw = sin(q.x.mul(1.7).add(ph)).add(sin(q.y.mul(2.3).add(ph.mul(1.3)))).add(sin(q.z.mul(1.9).add(ph.mul(0.7)))).add(sin(q.x.add(q.y).add(q.z).mul(3.1).add(ph.mul(0.4)))).mul(0.25);
  const cosv = cl(dot(N, V), 0, 1).toVar(), sin2 = float(1).sub(cosv.mul(cosv)), cost = sqrt(T.max(float(0), float(1).sub(sin2.div(U.ior.mul(U.ior)))));
  const d0 = U.thickness.mul(float(1).add(U.variation.mul(0.6).mul(sw))), d = inputs.dMul ? d0.mul(inputs.dMul) : d0, opd = U.ior.mul(2).mul(d).mul(cost).toVar();
  const film = vec3(...LAMBDA.map((l) => cos(opd.mul(TAU / l)).mul(0.5).add(0.5))).toVar();
  const weight = U.strength.mul(U.edge.oneMinus().add(U.edge.mul(pow(cosv.oneMinus(), 1.5)))).toVar();
  const e = weight.mul(U.glow).mul(0.5).mul(cosv.oneMinus().mul(cosv.oneMinus()).mul(0.85).add(0.15));
  const emissive = film.mul(e);
  const apply = (baseCd) => ({ Cd: baseCd.add(baseCd.mul(film).mul(2).add(film.mul(0.12)).sub(baseCd).mul(weight)), emissive, weight });
  const B = { film, weight, emissive, apply, uniforms: U, get spec() { return R; } };
  B.set = makeSet(FILM_KNOBS, FILM_COLOURS, made, () => R, (r) => { R = r; });
  B.attach = (mat, inp) => attachBlock(env, mat, B, inp);
  return B;
}
export function createFilmMaterial(env, spec = {}, base = [0.2, 0.2, 0.24], inputs = {}) { return blockMaterial(env, filmNodes(env, spec, inputs), base, 0.3, 0.1); }
