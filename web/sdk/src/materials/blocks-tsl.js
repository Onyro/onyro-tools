// blocks-tsl.js: the GPU side of material blocks and transitions (blocks.js has the blocks, the knobs and the JS twin). ONE shader for every pair of blocks: both blocks' attributes and every transition knob are uniforms, the weight is arithmetic masks (no branch, no variant per blend), so swapping moss for rust or moving coverage changes uniform values only and builds no new pipeline. Structural, and so a rebuild: attaching or changing the influence member. const h = blendNodes(env, spec, inputs) env = { TSL }; spec as blocks.js resolveBlend; inputs (all optional TSL nodes): p (world position), normal (world normal), height (m), slope (degrees), curvature (-1..1), occlusion (0..1), noise, nA, nB, influence (0..1 each) curvature may be 'screen' | 'attribute' and occlusion 'cavity' (utility-nodes.js: Curvature, Irradiance / AO) defaults: p = positionWorld, height = p.y, slope = degrees(acos(normal.y)), curvature 0, occlusion 1, noises = field.noise.fractal@1 at p, influence from spec.influence h.weight h.Cd h.rough h.metallic the nodes h.set(spec) -> { rebuild } new blocks or knobs: uniforms only ({ rebuild: false }); a different influence member: { rebuild: true } h.uniforms, h.spec for a panel; the resolved spec now const mat = createBlendMaterial(env, spec, inputs) env = { THREE, TSL }: a MeshStandardNodeMaterial drawing the blend; mat.userData.blend = h
import { resolveBlend, blockNoiseRef, transitionNoiseRef, SOURCES } from './blocks.js';
import { fieldNode } from '../fields/field-tsl.js';
import { curvatureNode, irradianceNode } from './utility-nodes.js';

const KEYS = ['coverage', 'softness', 'jitter', 'heightBlend', 'heightFrom', 'heightTo', 'forceOn', 'force', ...SOURCES.map((s) => 'by' + s[0].toUpperCase() + s.slice(1))];

export function blendNodes(env, spec = {}, inputs = {}) {
  const T = env.TSL, { float, vec3, uniform, abs, step, clamp, smoothstep, max, acos } = T;
  let R = resolveBlend(spec);
  const U = Object.fromEntries(KEYS.map((k) => [k, uniform(R.t[k])]));
  const block = (b) => ({ Cd: [0, 1, 2].map((i) => uniform(b.Cd[i])), rough: uniform(b.rough), metallic: uniform(b.metallic), height: uniform(b.height),
    vCd: [0, 1, 2].map((i) => uniform(b.vary.Cd[i])), vRough: uniform(b.vary.rough), amount: uniform(b.vary.amount) });
  const UA = block(R.A), UB = block(R.B);
  const p = inputs.p ?? T.positionWorld, N = inputs.normal ?? T.normalWorld;
  const nodeOr = (k, mk) => (inputs[k] ? null : fieldNode(mk(), { p }));
  const FA = nodeOr('nA', () => blockNoiseRef(R.A)), FB = nodeOr('nB', () => blockNoiseRef(R.B)), FN = nodeOr('noise', () => transitionNoiseRef(R.t));
  const FI = !inputs.influence && R.influence ? fieldNode(R.influence, { p }) : null;
  const nA = (inputs.nA ?? FA.node), nB = (inputs.nB ?? FB.node), noise = float(inputs.noise ?? FN.node);
  const infl = inputs.influence ?? (FI ? FI.node : float(0));
  const height = inputs.height ?? p.y, slope = inputs.slope ?? acos(clamp(N.y, -1, 1)).mul(180 / Math.PI);
  /* the utility blocks as sources: curvature 'screen' | 'attribute' (the C18 mesh attribute), occlusion 'cavity' (Irradiance / AO from that curvature) */
  const CV = typeof inputs.curvature === 'string' ? curvatureNode(T, { source: inputs.curvature }) : null;
  const curv = CV ? CV.mask.mul(2).sub(1) : inputs.curvature ?? float(0);
  const occ = inputs.occlusion === 'cavity' ? irradianceNode(T, { curvature: CV ?? curvatureNode(T, {}) }).ao : inputs.occlusion ?? float(1);
  const span = U.heightTo.sub(U.heightFrom), safe = span.add(step(abs(span), float(1e-6)).mul(1e-6));
  const src = [clamp(float(height).sub(U.heightFrom).div(safe), 0, 1), clamp(float(slope).div(90), 0, 1), clamp(float(curv).mul(0.5).add(0.5), 0, 1),
    clamp(float(1).sub(occ), 0, 1), clamp(noise, 0, 1), clamp(float(infl), 0, 1)];
  const ks = [U.byHeight, U.bySlope, U.byCurvature, U.byOcclusion, U.byNoise, U.byInfluence];
  let num = float(0), den = float(0);
  for (let i = 0; i < 6; i++) {
    const a = abs(ks[i]), pos = step(float(0), ks[i]);
    num = num.add(a.mul(src[i].mul(pos).add(float(1).sub(src[i]).mul(float(1).sub(pos))))); den = den.add(a);
  }
  const d = num.div(max(den, float(1e-6)));
  const x = d.add(U.heightBlend.mul(UB.height.mul(nB).sub(UA.height.mul(nA)))).add(U.jitter.mul(src[4].sub(0.5)));
  const hi = float(1).add(U.softness).add(U.heightBlend).add(U.jitter.mul(0.5)), lo = float(1).sub(hi), edge = hi.sub(U.coverage.mul(hi.sub(lo)));
  const w0 = smoothstep(edge.sub(U.softness), edge.add(U.softness), x);
  const weight = w0.mul(float(1).sub(U.forceOn)).add(U.force.mul(U.forceOn));
  const lerp = (a, b, t) => a.mul(float(1).sub(t)).add(b.mul(t));
  const mA = float(nA).mul(UA.amount), mB = float(nB).mul(UB.amount);
  const CdA = vec3(...[0, 1, 2].map((i) => lerp(UA.Cd[i], UA.vCd[i], mA))), CdB = vec3(...[0, 1, 2].map((i) => lerp(UB.Cd[i], UB.vCd[i], mB)));
  const Cd = lerp(CdA, CdB, weight), rough = lerp(lerp(UA.rough, UA.vRough, mA), lerp(UB.rough, UB.vRough, mB), weight), metallic = lerp(UA.metallic, UB.metallic, weight);

  const putBlock = (u, b) => { b.Cd.forEach((v, i) => { u.Cd[i].value = v; }); b.vary.Cd.forEach((v, i) => { u.vCd[i].value = v; }); u.rough.value = b.rough; u.metallic.value = b.metallic; u.height.value = b.height; u.vRough.value = b.vary.rough; u.amount.value = b.vary.amount; };
  function set(next = {}) {
    const merged = { a: R.A, b: R.B, ...R.t, influence: R.influence, ...next }, r = resolveBlend(merged);
    if ((r.influence?.field ?? null) !== (R.influence?.field ?? null) || (r.influence && !FI && !inputs.influence)) { R = r; return { rebuild: true }; }
    for (const k of KEYS) U[k].value = r.t[k];
    putBlock(UA, r.A); putBlock(UB, r.B);
    FA?.set(blockNoiseRef(r.A).params); FB?.set(blockNoiseRef(r.B).params); FN?.set(transitionNoiseRef(r.t).params); if (FI && r.influence) FI.set(r.influence.params);
    R = r; return { rebuild: false };
  }
  return { weight, Cd, rough, metallic, set, uniforms: { ...U, A: UA, B: UB }, fields: { A: FA, B: FB, noise: FN, influence: FI }, get spec() { return R; } };
}

/** a lit material drawing the blend (the scene's lights, shadows, fog and tone mapping apply) */
export function createBlendMaterial(env, spec = {}, inputs = {}) {
  const h = blendNodes(env, spec, inputs), mat = new env.THREE.MeshStandardNodeMaterial();
  mat.name = 'lens-block-blend'; mat.colorNode = h.Cd; mat.roughnessNode = h.rough; mat.metalnessNode = h.metallic;
  mat.userData.blend = h; mat.userData.lensClass = 'blend';
  return mat;
}
