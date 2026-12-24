// Material layers: glass. `clear` for houses whose interior is built (see-through, Fresnel-weighted reflection);
// `dark` for every other level (opaque, reflective, warm glow from the room behind at night through the instanced `lit` value).
// `metal` for frames, mullions, railings, posts (colour per instance).
import { objectUniforms, fadeMask } from './villa-objects.js';
import { bumpNormal } from './villa-bump.js';
import { ssrNode, sharedFrame, sharedDepth } from '../../../recipes/sea/water-mirror.js';
import { reflectEnv } from '../../../light/reflect-env.js';
// THE PANE'S REFLECTION. Fresnel for float glass (n 1.5, Schlick F0 the glassReflect knob, 0.08 for coated glass; transmission (1 - glassOpacity) x 0.88 for its low-e coat), two panes (2F / (1 + F)); what it mirrors in a coverage cascade: the screen first (the frame copy the water shares, sharedFrame / sharedDepth: the opaque scene of this frame, so the glass never reads its own reflection back: no feedback loop), then the sky the frame drew in that direction, then the scene's sky light, dimmed where the sky is hidden (reflect-env.js). Clear glass blends as reflection x F over the room x (1 - F) x transmission: straight on the room shows, darkened a little; at a glancing angle the garden and sky.
const STEPS = 16;
export const meta = { id: 'villa-glass', label: 'Villa glass and frames', note: 'Clear glass for walk-in houses, dark reflective glass with night glow for the rest, powder-coated frames.' };
export const schema = {
  glassOpacity: { type: 'number', default: 0.2, min: 0.02, max: 0.9, step: 0.01, section: 'Materials', desc: 'Opacity of clear glass seen square-on.', words: ['clearer glass', 'more reflective glass'] },
  glassReflect: { type: 'number', default: 0.08, min: 0.02, max: 0.4, step: 0.01, section: 'Materials', desc: 'How much a pane mirrors seen square on (coated double glazing about 0.08); rises to a full mirror at a glancing look.', words: ['more reflective windows', 'clearer windows'] },
  glassDarkness: { type: 'number', default: 0.12, min: 0, max: 1, step: 0.01, section: 'Materials', desc: 'Brightness of the interior seen through dark glass by day.', words: ['darker windows'] },
  windowGlow: { type: 'number', default: 1.0, min: 0, max: 6, step: 0.01, section: 'Light', desc: 'Brightness of lit windows at night (levels without an interior).', words: ['brighter windows at night'] },
};
const cache = new WeakMap();
export function uniforms(THREE, TSL) { let u = cache.get(TSL); if (!u) { u = { glassOpacity: TSL.uniform(0.2), glassReflect: TSL.uniform(0.08), glassDebug: TSL.uniform(0), glassDarkness: TSL.uniform(0.12), windowGlow: TSL.uniform(1.0), glassTint: TSL.uniform(new THREE.Color('#9fb3bd')) }; cache.set(TSL, u); } return u; }
export function glassMaterials(THREE, TSL) {
  const { float, vec3, dot, normalize, cameraPosition, positionWorld, normalWorldGeometry, abs, pow, clamp, attribute, mix } = TSL;
  const U = objectUniforms(THREE, TSL), G = uniforms(THREE, TSL);
  const fres = () => pow(float(1).sub(abs(dot(normalize(cameraPosition.sub(positionWorld)), normalWorldGeometry))), 4);
  // every pane sits a hair off true (a per-instance tilt) and float glass is never flat (slow waviness): reflections break up pane to pane
  const tilt = () => { const hi = TSL.hash(TSL.instanceIndex.add(7)), hj = TSL.hash(TSL.instanceIndex.add(19));
    return TSL.dot(TSL.positionWorld.xz, TSL.vec2(hi.sub(0.5), hj.sub(0.5))).mul(0.006).add(TSL.positionWorld.y.mul(hi.sub(0.5).mul(0.004))).add(TSL.mx_noise_float(TSL.positionWorld.mul(0.45)).mul(0.01)); };
  /* the reflection a pane sees: F (two panes) and what it mirrors; screen = false leaves the screen march out (opaque glass draws before the frame copy exists) */
  const pane = (screen) => {
    const pw = positionWorld, V = normalize(cameraPosition.sub(pw)).toVar(), n0 = normalize(normalWorldGeometry).toVar();
    const N = TSL.select(dot(n0, V).lessThan(0), n0.negate(), n0).toVar();
    const Nw = normalize(N.add(TSL.mx_noise_vec3(pw.mul(0.45)).mul(0.008))).toVar();
    const NdV = clamp(dot(N, V), 0, 1), F1 = pow(float(1).sub(NdV), 5).mul(G.glassReflect.oneMinus()).add(G.glassReflect), F = F1.mul(2).div(F1.add(1)).toVar();
    const R = TSL.reflect(V.negate(), Nw).toVar(), dv = normalize(TSL.cameraViewMatrix.mul(TSL.vec4(R, 0)).xyz).toVar();
    const env = reflectEnv(screen ? { frame: sharedFrame(), depth: sharedDepth() } : {})(pw, R, dv, pw.add(N.mul(1.5)));
    if (!screen) return { F, refl: env };
    const s = ssrNode({ frame: sharedFrame(), depth: sharedDepth(), posView: TSL.positionView, dirView: dv, steps: TSL.int(STEPS), maxDist: float(60), lod: float(0), need: F.mul(8), minSteps: 4 });
    return { F, refl: mix(env, s.rgb.min(16), s.a), hit: s.a };
  };
  const clear = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, roughness: 0.03, metalness: 0 });
  /* alpha a = 1 - (1 - F) x transmission (glassOpacity is what a pane takes away seen square on): the room behind keeps (1 - a); the reflection adds refl x F (emissive / a, blended by a) */
  const P = pane(true), a = clamp(float(1).sub(P.F.oneMinus().mul(G.glassOpacity.oneMinus().mul(0.88))), 0.02, 0.97).toVar();
  clear.colorNode = U.tint.mul(0.03); clear.emissiveNode = TSL.select(G.glassDebug.greaterThan(0.5), vec3(P.hit, P.F, 0), P.refl.mul(P.F).div(a)); clear.opacityNode = TSL.select(G.glassDebug.greaterThan(0.5), float(1), a); clear.userData.glass = G;   /* glassDebug 1 (page checks): r = the screen march's hit, g = F */ clear.maskNode = fadeMask(THREE, TSL); clear.normalNode = bumpNormal(THREE, TSL, tilt()); clear.name = 'villa-glass-clear';
  clear.userData.lensClass = 'glass';
  const dark = new THREE.MeshStandardNodeMaterial({ roughness: 0.05, metalness: 0.55 });
  const lit = attribute('lit', 'float'), yl = TSL.positionLocal.y.add(0.5), f = fres();
  dark.colorNode = U.tint.mul(G.glassDarkness.add(0.3));
  // the room behind: a warm glow brighter toward the ceiling (fake depth), fading where the pane reflects (grazing)
  const room = TSL.smoothstep(0.0, 1.0, yl).mul(0.65).add(0.35).mul(float(1).sub(f.mul(0.8)));
  dark.emissiveNode = U.lampCol.mul(lit.mul(pow(U.night, 1.5)).mul(U.lampPower).mul(G.windowGlow).mul(U.glow).mul(room)).add(U.tint.mul(G.glassDarkness.mul(0.12))).add((() => { const Pd = pane(false); return Pd.refl.mul(Pd.F).mul(0.8); })());
  dark.maskNode = fadeMask(THREE, TSL); dark.normalNode = bumpNormal(THREE, TSL, tilt()); dark.name = 'villa-glass-dark';
  const solid = new THREE.MeshStandardNodeMaterial({ roughness: 0.05, metalness: 0.3 }); solid.colorNode = U.tint.mul(0.2); solid.maskNode = fadeMask(THREE, TSL); solid.name = 'villa-glass-solid';
  const metal = new THREE.MeshStandardNodeMaterial({ roughness: 0.32, metalness: 0.6 }); metal.roughnessNode = TSL.float(0.3).add(TSL.mx_noise_float(TSL.positionWorld.mul(vec3(40, 2, 40))).mul(0.06)); metal.maskNode = fadeMask(THREE, TSL); metal.name = 'villa-metal';
  return { clear, dark, solid, metal };
}
export function create({ THREE, TSL, params = {} }) {
  const u = uniforms(THREE, TSL), set = p => { for (const k in p) if (u[k]) { if (u[k].value.isColor) u[k].value.set(p[k]); else u[k].value = p[k]; } }; set(params);
  const m = glassMaterials(THREE, TSL), material = m[params.kind || 'dark'];
  return { material, materials: m, uniforms: u, set, dispose() { for (const x of Object.values(m)) x.dispose(); } };
}
