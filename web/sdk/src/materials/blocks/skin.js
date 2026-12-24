// skin.js: THE ORGANIC SKIN BLOCK. One block for every petal, sheet, anemone, cup and bloom: the translucent block (blocks/translucent.js) moved off emission onto the LIT path, with Fresnel, curvature, thin film and AO. (a) light through: the translucent block's term, evaluated in the material's lighting model once per light with that light's own direction and colour (three's lightColor, already multiplied by its shadow), so it follows the time of day and stops in shadow; its L-free share (the ambient through-glow) takes the indirect light (sky, bounce: getGI in light/bounce-field.js reaches it through the irradiance three hands the model). Thickness-aware as the block (mode, thinness, the baked 'thick'). (b) facing and rims: the shared fresnelNode (utility-nodes.js); where the surface faces the eye the light comes through (glow x (1 - skinRim x mask)), at the rims the object's own colour and texture (Cd, lit) and the host's sheen colour (rimColour x mask, lit too: a rim reflects the light it gets, so it also darkens in shadow) (c) curvature: the host's baked signed curvature (-1 concave.. 1 convex) when it has one, else screen space (utility-nodes curvatureNode); convex edges let more light through, cavities darken (skinCurve) (d) thin film: blocks/film.js on the albedo (skinFilm, skinFilmThickness); 0 by default, so the colour is the base bit for bit; its glow is lit like the rest (e) AO: the host's occlusion multiplies the through, the rim and the film glow Every knob is a uniform: one shader per material type, a slider builds no pipeline. Opaque, no positionNode, no alpha, no texture: meshlet-safe. The light's scale: the old emission was drawn at a fixed level; a light of intensity SKIN_SUN_REF gives the same glow, so a recipe's saved look reads as before in the sun, and goes dark in shadow and at night. KNOBS (C17 tiers, C18 names): skinThrough, skinRim (main); skinRimPower, skinCurve, skinFilm, skinFilmThickness, skinFront, skinSunChroma (more) skinNodes(env, spec, inputs) -> { Cd, set(knobs), uniforms, fresnel, curvature, film, install(mat) } inputs.block the host's translucent block (translucentNodes), required: its knobs stay the host's preset inputs.base the albedo node (Cd); inputs.ao (0..1 node), inputs.scale (node: the host's own mask on the through, e.g. thin tips), inputs.rimColour (vec3 node, default base), inputs.extra (Lw) -> vec3: a host's own light-dependent through term (world L toward the light), lit by the same light (x skinThrough x lightColor / SKIN_SUN_REF) inputs.reach (local metres, number or node: how far across the body the shadow is read for faces turned from the sun; see below), inputs.shadowAt: false keeps three's own inputs.rimK (node or number: the host's sheen, default 0.25; skinRim moves the facing glow, not the sheen), inputs.curvature (signed -1..1 node; absent: screen space), inputs.p, N (world), V (world, toward the eye) inputs.living { wet: { k, film, rim, pin }, light, veil }: a film of water with its own tight highlight for every light, stopped by its shadow, a little colour in it at grazing angles; and more light through the thin parts. Absent: nothing of it is in the shader install(mat) mat.colorNode = Cd (unless inputs.keepColour), mat.setupLightingModel = the skin's lighting model; registers the block (skinOf) skinAt(spec, q) the JS twin of the facing/rim/shadow/colour arithmetic for the Node tests: { glow, rim, facing, mask }
import { clamp, resolveBlock, blockUniforms, makeSet } from './block-kit.js';
import { fresnelNode, curvatureNode } from '../utility-nodes.js';
import { filmNodes, filmUniforms } from './film.js';
import { registerTranslucent, TRANSLUCENT_KNOBS } from './translucent.js';
import { addPageLight, tracedThrough, throughKeep } from './page-add.js';

export const SKIN_KNOBS = Object.freeze({
  skinThrough: { min: 0, max: 3, def: 1, label: 'Light through', tier: 'main' },
  skinRim: { min: 0, max: 1, def: 0.6, label: 'Colour at the rims', tier: 'main' },
  skinRimPower: { min: 0.5, max: 8, def: 2.5, label: 'Rim width', tier: 'more' },
  skinCurve: { min: 0, max: 1, def: 0, label: 'Curvature', tier: 'more' },
  skinFilm: { min: 0, max: 1, def: 0, label: 'Iridescence', tier: 'more' },
  skinFilmThickness: { min: 80, max: 900, def: 380, unit: 'nm', label: 'Film thickness', tier: 'more' },
  skinFront: { min: 0, max: 3, def: 0, label: 'Front light', tier: 'more' },
  skinSunChroma: { min: 0, max: 1, def: 0.6, label: 'Glow colour strength', tier: 'more' },
});
export const SKIN_SUN_REF = 3;
export const resolveSkin = (spec) => resolveBlock(SKIN_KNOBS, {}, spec);

/** the JS twin: q = { cosV (|N.V|), through (the translucent block's term for this light), lightK (light colour luminance x shadow, 0..), irr (indirect), ambient, ao, curv (-1..1), scale, rimK } */
export function skinAt(spec, q) {
  const R = resolveSkin(spec), c = clamp(q.cosV ?? 1, 0, 1), mask = clamp(Math.pow(1 - c, R.skinRimPower), 0, 1), facing = 1 - R.skinRim * mask;
  const cv = clamp(q.curv ?? 0, -1, 1), convex = Math.max(cv, 0), concave = Math.max(-cv, 0), ao = (q.ao ?? 1) * (1 - R.skinCurve * concave * 0.5);
  const tk = R.skinThrough * (1 + R.skinCurve * convex * 0.8) * (q.scale ?? 1) * facing * ao;
  const glow = ((q.through ?? 0) * (q.lightK ?? 0) + (q.ambient ?? 0) * (q.irr ?? 0)) * tk / SKIN_SUN_REF;
  const rim = (q.rimK ?? 0.25) * mask * ao * ((q.lightK ?? 0) + 0.3 * (q.irr ?? 0)) / SKIN_SUN_REF;
  return { glow, rim, facing, mask };
}

const HOSTED = new WeakMap();
export const skinOf = (mat) => HOSTED.get(mat) ?? null;

/* THE SHADOW AT THE LIGHT'S WAY IN. A body lit from behind shadows its own front in the shadow map (the back face sits between the sun and it), so a thick skin read with three's shadow
   would never glow. The skin reads its shadow where the light enters: a face turned from the sun looks the shadow up across the body, toward the sun by about its width (reach, local
   metres x the object's scale; default 2.2 x the distance from the item's axis), so the body no longer shadows itself and anything else between it and the sun still does. A face turned
   to the sun reads its shadow where it is. SUN: toward the scene's shadow-casting directional light, one uniform per TSL, read from the scene each render (sunOf: kept per scene for SUN_RECHECK_MS) */
const SUNS = new WeakMap(), LIVE_SUNS = new WeakMap(), SCENE_SUN = new WeakMap();
export const SUN_RECHECK_MS = 500;
export function sunOf(scene) {   /* coral-studio/material.js turns its light rig to this light */
  /*
 * the answer is kept for SUN_RECHECK_MS per scene, a scene without a directional light included (it was traversed on every call, and
 * the 120-call count was shared by every caller, so the recheck rate depended on how many materials asked); a kept light that left the scene is looked for again at once
 */
  const now = performance.now(), c = SCENE_SUN.get(scene); if (c && now - c.t < SUN_RECHECK_MS && (!c.light || c.light.parent)) return c.light;
  let best = null; scene.traverse?.((o) => { if (o.isDirectionalLight && (!best || (o.castShadow && !best.castShadow))) best = o; });
  SCENE_SUN.set(scene, { light: best, t: now }); return best;
}
/* the sun from the lights three gathered for the very render that is drawn, never a walk of the scene; a renderer that has not started is walked */
export const frameLights = ({ renderer, scene }) => (renderer?.initialized === true && scene?.isScene ? renderer.lighting?.getNode?.(scene)?.getLights?.() ?? null : null);
export const sunIn = (f) => { const L = frameLights(f); if (!L) return f.scene ? sunOf(f.scene) : null; let best = null; for (const l of L) if (l.isDirectionalLight && (!best || (l.castShadow && !best.castShadow))) best = l; return best; };
/* live: only a skin with inputs.living takes the sun from the frame's lights, which leave a hidden light out; every other kind keeps the scene's sun, a hidden one included, as it always did */
export function skinSun(env, live = false) {
  const { THREE, TSL } = env, KEEP = live ? LIVE_SUNS : SUNS; let S = KEEP.get(TSL); if (S) return S;
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  S = TSL.uniform(new THREE.Vector3(0.45, 0.8, 0.4).normalize()).onRenderUpdate((f) => { const L = live ? sunIn(f) : f.scene ? sunOf(f.scene) : null; if (!L) return; L.getWorldPosition(a); (L.target ? L.target.getWorldPosition(b) : b.set(0, 0, 0)); if (a.distanceToSquared(b) > 1e-12) S.value.copy(a).sub(b).normalize(); });
  KEEP.set(TSL, S); return S;
}

export function skinNodes(env, spec = {}, inputs = {}) {
  const { THREE } = env, T = env.TSL, { float, vec4, clamp: cl, dot, normalize, max, step } = T;
  const B = inputs.block; if (!B) throw new Error('skinNodes: inputs.block (a translucent block) is needed');
  const made = blockUniforms(env, SKIN_KNOBS, {}, spec), U = made.U; let R = made.spec;
  const base = inputs.base ?? T.materialColor, ao0 = inputs.ao ?? float(1), scale = inputs.scale ?? float(1);
  const rimK = typeof inputs.rimK === 'number' ? float(inputs.rimK) : (inputs.rimK ?? float(0.25)), rimColour = inputs.rimColour ?? base;
  const p = inputs.p ?? T.positionLocal, Nw = inputs.N ?? T.normalWorld, Vw = inputs.V ?? normalize(T.cameraPosition.sub(T.positionWorld));
  /* (b) the facing mask: the shading normal turned to the eye (a double-sided sheet's back face reads as its front) */
  const nV = T.normalView, vV = T.positionViewDirection, nF = nV.mul(step(0, dot(nV, vV)).mul(2).sub(1));
  const F = fresnelNode(T, { power: U.skinRimPower, normal: nF, view: vV });
  const facing = float(1).sub(U.skinRim.mul(F.mask)).toVar();
  /* (c) curvature: baked signed, else screen space (1/m scaled by curvatureNode's 0.4) */
  const C = inputs.curvature ? null : curvatureNode(T, { source: 'screen' });
  const cv = cl(inputs.curvature ?? C.k.mul(C.U.scale), -1, 1).toVar(), convex = max(cv, 0), concave = max(cv.negate(), 0);
  const ao = ao0.mul(float(1).sub(U.skinCurve.mul(concave).mul(0.5))).toVar();
  /* the more light a skin already gives back, the less there is left to come through it (a white crown is lit through, never burnt out) */
  const pale = inputs.living ? float(1).sub(cl(dot(base, T.vec3(0.2126, 0.7152, 0.0722)), 0, 1).mul(0.8)).toVar() : null;
  const tk = U.skinThrough.mul(float(1).add(U.skinCurve.mul(convex).mul(0.8))).mul(inputs.living?.light ? scale.mul(float(inputs.living.light).sub(1).mul(pale).add(1)) : scale).mul(facing).mul(ao).mul(1 / SKIN_SUN_REF).toVar();
  const rimW = rimColour.mul(rimK).mul(F.mask).mul(ao).mul(float(1).add(U.skinCurve.mul(convex).mul(0.5))).mul(1 / SKIN_SUN_REF).toVar();
  /* (d) the thin film on the albedo; its glow is lit */
  const fu = filmUniforms(env, { strength: R.skinFilm, thickness: R.skinFilmThickness, seed: spec.seed ?? 1 }); fu.U.strength = U.skinFilm; fu.U.thickness = U.skinFilmThickness;
  const FL = filmNodes(env, {}, { uniforms: fu, p, N: Nw, V: Vw });
  const filmed = FL.apply(base), Cd = filmed.Cd.toVar(), filmE = filmed.emissive.mul(ao).mul(1 / SKIN_SUN_REF);
  const tcAmb = B.colourOf(base);
  const toWorld = (L) => normalize(T.cameraWorldMatrix.mul(vec4(L, 0)).xyz);
  /* the film of water: two lobes on the shaded normal (a pin of light, wider and weaker as the pixel grows, so it never sparkles, and a soft halo), its tint a slow cosine of the angle, white where it faces the eye; the sky caught at the rims in the skin's own colour, its hue turning a little (never white) */
  const WET = inputs.living?.wet ? (() => { const W = inputs.living.wet, k = W.k.toVar(), pin = float(W.pin ?? 1), sharp = T.mix(float(48), float(420), pin).toVar(), peak = T.mix(float(0.1), float(0.85), pin).toVar(), lum = T.dot(base, T.vec3(0.2126, 0.7152, 0.0722)), own = max(T.mix(T.vec3(lum), base, 1.5), 0).add(lum.mul(0.12)), q = float(1).sub(cl(T.abs(dot(nV, vV)), 0, 1)).toVar(), hue = T.cos(T.vec3(0.4, 2.5, 4.6).add(q.mul(6.5))).mul(0.5).add(0.5), tint = T.mix(T.vec3(1), hue.mul(1.5), cl(q.mul(1.3), 0, 0.85).mul(W.film)).toVar();
    return { of: (L) => { const h = cl(dot(nV, normalize(L.add(vV))), 0, 1).toVar(), l = cl(dot(nV, L).mul(4), 0, 1); return tint.mul(T.pow(h, sharp).mul(peak).add(T.pow(h, 70).mul(0.05))).mul(l).mul(k).mul(ao); }, sky: tint.mul(T.pow(q, 4)).mul(k).mul(0.1).add(T.mix(own, own.mul(hue).mul(1.9), W.film.mul(0.7)).mul(T.pow(q, 2.6)).mul(W.rim).mul(0.8)).mul(ao) }; })() : null;
  const VEIL = inputs.living?.veil ?? null;   /* the light through passes the skin's marks: a vein stands dark in a glowing petal */
  /* light from behind caught on the sides (inputs.living.edge { k, colour }): only where the lamp stands beyond the thing, so a front light never whitens the rim */
  /* even: 0 to 1 as the form turns faster than the pixels can follow: a rim fills the last 8 % of a round thread, so on a far tendril it was lit in one pixel and gone in the next. There it gives its own mean (0.036 over a thread, 0.067 over a ball: 0.05): the same light, no crawl */
  const EDGE = inputs.living?.edge ?? null, edgeOf = EDGE ? (Lw) => { const q = float(1).sub(cl(T.abs(dot(nV, vV)), 0, 1)).toVar(); return T.mix(base, EDGE.colour, 0.6).mul(EDGE.k).mul((EDGE.even ? T.mix(T.pow(q, 4), float(0.05), EDGE.even) : T.pow(q, 4)).mul(1.3)).mul(cl(dot(Vw, Lw).negate().add(0.25), 0, 1)).mul(cl(dot(Nw, Lw).add(0.75), 0, 1)).mul(ao).add(EDGE.sheet || EDGE.gel ? thruOf(Lw, q) : 0); } : null;
  /* light on the far side of a petal comes through it in its own deeper colour, its marks dark in front (sheet); a bead or a polyp is a small clear body: the light gathers on the side away from the lamp and at its rim (gel) */
  const deepC = EDGE ? max(T.mix(T.vec3(dot(base, T.vec3(0.2126, 0.7152, 0.0722))), base, 1.45), 0).toVar() : null;
  const thruOf = (Lw, q) => { const nl = dot(Nw, Lw).toVar(), side = step(0, dot(Nw, Vw)).mul(2).sub(1); return deepC.mul((EDGE.sheet ?? float(0)).mul(cl(nl.mul(side).negate().mul(1.15).add(0.05), 0, 1)).mul(VEIL ?? 1).add((EDGE.gel ?? float(0)).mul(cl(nl.negate().add(0.2), 0, 1)).mul(q.mul(0.9).add(0.35)))).mul(ao).mul(pale); };
  class SkinLight extends THREE.PhysicalLightingModel {
    direct(data, builder) {
      super.direct(data, builder);
      const Lw = toWorld(data.lightDirection), r = B.at(Lw), tc = B.colourOf(base, r.stain);
      const nl = cl(dot(Nw, Lw), 0, 1), glow0 = tc.mul(r.through).mul(tk).add(base.mul(r.wrapTerm).mul(B.uniforms.strength).mul(B.wrapK).mul(tk)), glow = VEIL ? glow0.mul(VEIL) : glow0;
      /*
 * the light through takes the light's hue at skinSunChroma of its chroma (mixed toward its own luminance), so a dusk sun glows warm orange, not blood red.
 * skinFront: the sunlit face of a body whose old look carried the fixed-sun glow gets that much more of the light it is given (lit and shadowed like the rest)
 */
      const lc = data.lightColor, lcT = T.mix(T.vec3(T.dot(lc, T.vec3(0.2126, 0.7152, 0.0722))), lc, U.skinSunChroma);
      const own = inputs.extra ? inputs.extra(Lw).mul(U.skinThrough).mul(1 / SKIN_SUN_REF) : null, through = own ? glow.add(own) : glow;
      const front = base.mul(U.skinFront).mul(cl(dot(Nw, Lw).add(0.3).div(1.3), 0, 1)).mul(ao).mul(1 / SKIN_SUN_REF);
      const viewPart = lc.mul(rimW.mul(nl.mul(0.7).add(0.3)).add(filmE).add(front).add(edgeOf ? edgeOf(Lw) : 0)), throughPart = lcT.mul(through);
      data.reflectedLight.directDiffuse.addAssign(throughPart.add(viewPart));
      if (inputs.living?.sculpt) { const nv = cl(dot(nV, data.lightDirection), 0, 1).toVar(); data.reflectedLight.directDiffuse.addAssign(T.diffuseColor.rgb.mul(lc).mul(nv.mul(nv.sub(0.62)).mul(inputs.living.sculpt).div(Math.PI))); }
      const drop = WET ? WET.of(data.lightDirection).mul(lc).toVar() : null; if (drop) { data.reflectedLight.directSpecular.addAssign(drop); addPageLight(T, builder, drop); }
      /*
 * the Ray/path tracer's Picture is its traced light x diffuseColor, so these extras were dropped there; the G-buffer keeps them (the through
 * part only where the tracer does not carry this material's light through itself: a declared translucency; or, by throughKeep, while trace/subsurface.js carries it)
 */
      addPageLight(T, builder, tracedThrough(builder.material) ? viewPart : throughPart.mul(throughKeep(T, B)).add(viewPart));
    }
    indirect(builder) {
      super.indirect(builder);
      const { irradiance, reflectedLight } = builder.context;
      const amb0 = irradiance.mul(tcAmb.mul(B.ambient).mul(tk)), ambThrough = VEIL ? amb0.mul(VEIL) : amb0, ambView = irradiance.mul(rimW.mul(0.3).add(filmE.mul(0.5)));
      reflectedLight.indirectDiffuse.addAssign(ambThrough.add(ambView));
      if (WET) reflectedLight.indirectSpecular.addAssign(irradiance.mul(WET.sky));
      addPageLight(T, builder, tracedThrough(builder.material) ? ambView : ambThrough.mul(throughKeep(T, B)).add(ambView));
    }
  }
  const SUN = skinSun(env, !!inputs.living), reach0 = inputs.reach == null ? max(T.length(T.positionLocal.xz).mul(2.2), 0.02) : (typeof inputs.reach === 'number' ? float(inputs.reach) : inputs.reach);
  const awayK = cl(dot(normalize(T.normalWorldGeometry), SUN).negate().mul(2), 0, 1), shadowAt = T.positionWorld.add(SUN.mul(reach0.mul(T.modelScale.x).mul(awayK)));
  const S = { Cd, facing, fresnel: F, curvature: C, film: FL, block: B, uniforms: U, get spec() { return R; } };
  const setOwn = makeSet(SKIN_KNOBS, {}, made, () => R, (r) => { R = r; });
  S.set = (k = {}) => { const own = {}, rest = {}; for (const [n, v] of Object.entries(k)) { if (n in SKIN_KNOBS) own[n] = v; else if (n in TRANSLUCENT_KNOBS || n === 'colour' || n === 'seed') rest[n] = v; } setOwn(own); if (Object.keys(rest).length) B.set?.(rest); return { rebuild: false }; };
  S.install = (mat) => {
    if (!inputs.keepColour) mat.colorNode = Cd;
    if (THREE.PhysicalLightingModel) mat.setupLightingModel = () => new SkinLight();
    if (inputs.shadowAt !== false && !mat.receivedShadowPositionNode) mat.receivedShadowPositionNode = shadowAt;
    /* three's NodeMaterial.copy skips an own setupLightingModel (it copies setters and the instance's fields, not functions), and the meshlet route and the carpets clone every material
       they draw: a clone would lose the skin's light entirely. clone() passes it on (and itself, so a clone of a clone keeps it) */
    const clone0 = mat.clone;
    mat.clone = function () { const c = clone0.call(this); c.setupLightingModel = this.setupLightingModel; c.clone = this.clone; HOSTED.set(c, S); registerTranslucent(c, B); return c; };
    HOSTED.set(mat, S); registerTranslucent(mat, B); mat.needsUpdate = true; return mat;
  };
  return S;
}
