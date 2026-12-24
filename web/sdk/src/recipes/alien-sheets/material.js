// alien-sheets/material.js: ONE MATERIAL FOR EVERY ALIEN SHEET ELEMENT. Opaque, front side, no vertex-colour flag, no alpha: meshlet-safe (sdk/src/speed/meshlet-rules.js). Colour is the baked gradient (Cd, shaded by the measured curvature); the shader adds what a vertex cannot hold: - gloss by part (a glossy bulb, a matt porous base), a soft sheen at the silhouette tinted by the tip colour - light through the skin (materials/blocks/skin.js over translucent.js, opaque, lit by every light, never alpha) weighted by the per-vertex `thick` (0 a thin skin, 1 solid) - pores on the porous parts (a cellular pattern, darker pits, fading with distance), fine striation along the ribs, a slow inner glow on the glowing parts - SWAY only for the moving variation (knob sway > 0 and not o.still): the page's one wind (fields/wind.js sceneWind: its clock, strength and direction), bending by height. The still material (o.still) is what carpets, far copies and meshlets draw. alienMaterial(THREE, TSL, K, { sun, still, porous: [partIds], glow: [partIds], gloss: { partId: roughness }, ribs, name, bakedThick })
import { translucentNodes } from '../../materials/blocks/translucent.js';
import { skinNodes } from '../../materials/blocks/skin.js';
import { shadowLean } from '../../shading/detail-layers.js';
import { sceneWind } from '../../fields/wind.js';
import { hex } from './blocks.js';
import { BREAKUP_SCHEMA, breakupUniforms, breakupField, colourBreakup } from '../../shading/breakup.js';
import { livingSkin, livingUniforms, applyLiving, LIVING_KEYS, livingLean } from '../../shading/living-skin.js'; import { macroSkin, coatSkin, macroUniforms, coatKnobs, macroRungs } from '../../shading/close-detail.js'; import { veinUniforms } from '../../shading/vein-tree.js'; import { silkSkin, silkUniforms } from '../../shading/silk-skin.js'; import { newLook } from '../../shading/look-rounds.js';   /* the living skin; o.living names the family's marks */

export const MATERIAL_SCHEMA_KEYS = ['gloss', 'sheen', 'through', 'throughBody', 'pores', 'poreSize', 'striation', 'glow', 'sway', 'skinCurve', 'skinFilm', 'skinFilmThickness', 'edgeShade'];
/* what every alien sheet gets when its knobs do not say: curvature and a faint thin film on, edge shading half. A saved knob wins; a preset that predates them reads these. */
/*
 * THE ORGANIC NOISE every alien sheet and hybrid tree wears: the shared colour breakup of shading/breakup.js (Burrow's method: blotches at three scales through a warp, ribs along the surface, crease
 * darkening, all live uniforms, four fetches of one 32^3 volume). The facing, rim and iridescence of that module are NOT drawn here: the skin block below already gives the same three (Fresnel rim, thin film), so they are
 * held at 0 and never built twice. A saved knob wins; BREAKUP_LEGACY gives the old plain look (breakup 0 is off).
 */
export const ALIEN_BREAKUP = { breakFacing: 0, breakRim: 0, breakIri: 0, partWave: 0 };
/** the Burrow look for bark, limbs and tendrils (the weeping tendril willow's preset, hybrid/index.js passes it as K.look = 'burrow'): strong multi-scale breakup, ribs along the limbs, deep creases at the forks; partK is each part's share (0 trunk, 1 limbs, 2 and up the cover and tips) */
export const BURROW_LOOK = { knobs: { breakup: 1.4, breakHue: 36, breakValue: 0.3, breakSat: 0.3, breakScale: 0.8, breakRibs: 4.5, breakCrease: 1.7 }, partK: { 0: 1.35, 1: 1.2, 2: 0.8, 3: 0.7, 4: 0.9 } };
export const SKIN_LIFT = { skinCurve: 0.6, skinFilm: 0.3, skinFilmThickness: 380, edgeShade: 0.5 };
/** the edge shading numbers (the shader and its CPU twin read the same ones) */
export const EDGE = { dark: 0.35, lift: 0.25 };
export const edgeFactor = (edge, cv) => (1 - Math.max(-cv, 0) * edge * EDGE.dark) * (1 + Math.max(cv, 0) * edge * EDGE.lift);

const brighter = (a, b) => { const y = (c) => { if (!c) return -1; const v = hex(c); return 0.21 * v[0] + 0.72 * v[1] + 0.07 * v[2]; }; return y(a) >= y(b) ? a : b; };
export const CURVE_GAIN = [0.5, 8];   /* crests, hollows. Hollows count much more because the mesh's scale runs to its sharpest bends and a rib's valley sits low on it: */
export function alienMaterial(THREE, TSL, K, o = {}) {
  const { attribute, vec3, float, sin, mix, step, pow, abs, normalize, clamp: cl, positionLocal, cameraPosition, positionWorld, normalWorld, mx_worley_noise_float, mx_noise_float, length, max, modelPosition } = TSL;
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.5, metalness: 0 }); m.name = o.name ?? 'alien-sheet';
  const fresh = newLook(o.round); if (!fresh) o = { ...o, living: false, coat: null };   /* a kind whose round has not come wears today's skin: no coat, the bend read from the screen as it was */
  const Cd = attribute('color', 'vec3'), part0 = attribute('partId', 'float'), part = +(K.silk ?? 0) > 0 && o.living !== false ? TSL.floor(part0.add(0.5)) : part0, along = attribute('curveu', 'float'), occ = attribute('occlusion', 'float'), uvA = attribute('uv', 'vec2'), thick = attribute('thick', 'float');
  const isOf = (ids) => (ids ?? []).reduce((acc, id) => acc.add(float(1).sub(step(0.5, abs(part.sub(id))))), float(0));
  /* a knob is a value the shader reads, never a number written into its text: 17 makers built 17 programs, and every saved variation its own pipeline */
  /* o.coat (a COATS name): a macro knob of its own wins */
  const coated = o.coat && o.living !== false && !(+(K.silk ?? 0) > 0) && !(+(K.macro ?? 0) > 0), coatOf = (k) => coatKnobs(o.coat, { own: k, accent: brighter(k.colTip, k.colGlow), off: { curve: k.curvShade !== undefined && +k.curvShade === 0, glow: +(k.glow ?? 0) === 0, through: k.through !== undefined && !k.through?.isNode && +k.through === 0, film: (k.skinFilm !== undefined && +k.skinFilm === 0) || k.breakIri === 0 } }), KM = coated ? { ...K, ...coatOf(K) } : K;
  const laddered = +(K.macro ?? 0) > 0 && !(+(K.silk ?? 0) > 0) && o.living !== false, val = (x) => (x?.isNode ? x : TSL.uniform(+x)), hue = (c) => TSL.uniform(new THREE.Vector3(c[0], c[1], c[2]));
  const Hs = val(Math.max(0.1, K.height ?? 5)), dist = length(cameraPosition.sub(positionWorld)), fade = cl(float(1).sub(dist.div(Hs.mul(8))), 0, 1).toVar();
  const porous = (laddered ? float(0) : isOf(o.porous)).toVar(), glowing = (+(K.silk ?? 0) > 0 && o.living !== false ? float(1).sub(TSL.smoothstep(0.3, 0.6, along)) : isOf(o.glow)).toVar();   /* the combed skin runs across its parts with no line, so nothing in it asks which part a pixel is on */
  /* pores: cellular pits on the porous parts (mx_worley: distance to the nearest cell centre), the pit dark and a little rougher */
  /* with no porous part or pores at 0 the pit term is multiplied by 0, so its 27-cell Worley search is not built at all (the same picture; the knobs are build-time) */
  /* every caller passes numbers and both knobs rebuild the material (neither is live); a node passed in keeps the full build, never read as NaN and dropped */
  const isN = (x) => !!x?.isNode, usePores = !laddered && (o.porous?.length ?? 0) > 0 && (isN(K.pores) || +(K.pores ?? 0) > 0), useStri = !laddered && (isN(K.striation) || +(K.striation ?? 0) !== 0);
  const ps = val(Math.max(0.01, K.poreSize ?? 0.08)), wor = usePores ? mx_worley_noise_float(positionLocal.div(ps)).toVar() : float(1), pit = usePores ? float(1).sub(cl(wor.mul(2.2), 0, 1)).toVar() : float(0);
  const poreK = porous.mul(val(K.pores ?? 0)).mul(fade);
  /* striation along the ribs (uv.x runs round a sweep, so ribs x 3 fine lines), on everything but the porous parts */
  const stri = !useStri ? float(0) : sin(uvA.x.mul(val(Math.PI * 2 * Math.max(1, o.ribs ?? 24) * 3)).add(mx_noise_float(positionLocal.div(Hs.mul(0.04))).mul(2))).toVar();
  const base = Cd.mul(float(1).sub(pow(pit, 1.5).mul(poreK).mul(0.75))).mul(float(1).add(stri.mul(val(K.striation ?? 0).mul(0.08)).mul(float(1).sub(porous)).mul(fade))).toVar();
  m.colorNode = base; m.aoNode = occ.mul(float(1).sub(pit.mul(poreK).mul(0.35)));
  /* gloss by part: the element's table, else its gloss knob */
  let rough = val(isN(K.gloss) ? float(1).sub(K.gloss.mul(0.75)) : 1 - 0.75 * (K.gloss ?? 0.5)); const combed = +(K.silk ?? 0) > 0 && o.living !== false; for (const [id, r] of Object.entries(combed ? {} : o.gloss ?? {})) rough = mix(rough, val(r), float(1).sub(step(0.5, abs(part.sub(+id)))));
  m.roughnessNode = cl(rough.add(pit.mul(poreK).mul(0.25)), 0.05, 1);
  const tip = hue(hex(K.colTip ?? K.colGlow ?? '#ffe6c8')), glowC = hue(hex(K.colGlow ?? K.colTip ?? '#ffd0a0'));
  const thinW = cl(float(1).sub(thick), 0, 1).toVar();
  const LT = translucentNodes({ THREE, TSL }, { mode: K.throughBody ?? 1, strength: K.through ?? 1, thinness: 0.8, sharpness: 2.5, wrap: 0.5, ambient: 0.25, tint: 0.4, colour: K.colTip ?? '#ffd8b0', seed: K.seed ?? 1 }, { N: normalWorld, thick: o.bakedThick ? attribute('thick', 'float') : thick });
  const pulse = sin(positionLocal.y.div(Hs).mul(3).add(along.mul(4))).mul(0.15).add(0.85);
  /*
 * the light through the skin and the tip-coloured sheen are lit by every light (colour, shadow) and the sky, no longer emission from o.sun or a fixed angle; the glow
 * faces the eye, Cd and the sheen at the rims. The inner glow of the glowing parts stays emission (it is a light of its own)
 */
  /* the living skin (shading/living-skin.js). The occlusion is the bend (open 1, folded 0) and the baked thickness the thin parts */
  const curveN = ((q) => cl(max(q, 0).mul(CURVE_GAIN[0]).sub(max(q.negate(), 0).mul(CURVE_GAIN[1])), -1, 1))(attribute('curvature', 'float'));   /* the bend measured on the mesh, below */
  const silky = o.living !== false && +(K.silk ?? 0) > 0, LV = livingUniforms(TSL, KM), large = !silky && o.living !== false && +(KM.macro ?? 0) > 0, MC = large ? macroUniforms(TSL, THREE, KM) : null, VN = large && +(K.veinAmount ?? 0) > 0 ? veinUniforms(TSL, K) : null, CB = silky ? silkUniforms(TSL, THREE, K) : null, own = silky || large, bendN = large && o.flow ? ((q) => cl(max(q, 0).mul(0.6).sub(max(q.negate(), 0).mul(2)), -1, 1))(attribute('curvature', 'float').add(isOf(o.flow.lean ?? []).mul(0.45))) : large ? curveN : occ.sub(0.9).mul(2);   /* the silk skin (shading/silk-skin.js) takes the place of the family's marks and of the breakup noise */
  const burrow = o.look === 'burrow' || K.look === 'burrow' ? BURROW_LOOK : null, Kb = { ...(burrow?.knobs ?? {}), ...Object.fromEntries(Object.keys(BREAKUP_SCHEMA).filter((n) => K[n] !== undefined).map((n) => [n, K[n]])), ...ALIEN_BREAKUP };
  const BK = breakupUniforms(TSL, Kb, K.height ?? 5, K.seed ?? 0), partK = { ...(burrow?.partK ?? {}), ...(o.breakPart ?? {}) };
  const share = Object.entries(partK).reduce((acc, [id, f]) => acc.add(float(f - 1).mul(float(1).sub(step(0.5, abs(part.sub(+id)))))), float(1));
  const field = silky ? null : breakupField(TSL, { THREE, p: TSL.positionGeometry, size: BK.U.size, seed: BK.U.seed, U: BK.U, ...(o.living === false ? {} : { lean: livingLean(TSL) }) });
  if (field) o.onBreakupField?.(field);
  /* the ribs of a finished item in its coat (o.ribbed: { part: how strong }), as its own shape has them: |sin|^0.7 round it, a valley at each. o.ribWave: the ribs its colour already has (breakup.js, the first wave), so the coat stands on the same lines */
  const ribOf = (x) => (o.ribWave ? sin(x.mul(val(Math.PI * 2 * Math.max(4, o.ribs ?? 14))).add(field.fine.a.mul(2.2)).add(field.coarse.a.mul(1.2))) : pow(abs(sin(x.mul(val(Math.PI * Math.max(1, o.ribs ?? 14))))).add(1e-4), 0.7).sub(0.68).mul(2.3)).mul(Object.entries(o.ribbed).reduce((q, [id, w]) => q.add(isOf([+id]).mul(w)), float(0)));
  const LS = silky ? silkSkin(TSL, THREE, { U: CB.U, L: LV.U, size: TSL.uniform(Math.max(0.01, K.height ?? 5)), uv: uvA, along, bend: bendN, thin: thinW, on: livingLean(TSL), seed: attribute('seed', 'float').add(TSL.uniform((+(K.seed ?? 1) * 0.137) % 1)) }) : large ? (coated ? coatSkin : macroSkin)(TSL, THREE, { U: MC.U, L: LV.U, size: TSL.uniform(Math.max(0.01, K.height ?? 5)), uv: uvA, along, bend: bendN, occ, thin: thinW, rungs: TSL.uniform(macroRungs(K.height)), on: livingLean(TSL), ...(!coated ? { inside: isOf(o.inside), veins: VN?.U ?? VN, seed: attribute('seed', 'float') } : { sheet: o.sheets ? isOf(o.sheets).mul(TSL.smoothstep(0.1, 0.9, along).mul(0.7).add(0.3)) : thinW, gel: o.gels ? isOf(o.gels) : isOf(o.glow).mul(0.6).add(0.25), ...(o.seats ? { seat: along, seatOn: isOf(o.seats) } : {}), ...(o.ribbed ? { rib: ribOf(uvA.x) } : {}), ...(o.flow ? { flow: { on: isOf(o.flow.parts), girth: TSL.uniform(o.flow.girth(K)), len: TSL.uniform(o.flow.len(K)) } } : {}) }) }) : o.living === false ? null : livingSkin(TSL, THREE, { kind: o.living ?? 'bulb', U: LV.U, size: TSL.uniform(Math.max(0.01, K.height ?? 5)), uv: uvA, along, bend: bendN, thin: thinW, part }), skin = silky ? LS.colour(base).toVar() : base;
  /*
 * the bend measured on the mesh (`curvature`, -1 hollow to 1 crest, every host has it), smooth between vertices. It was read from the screen, one value a triangle, and the
 * light through showed every row of the mesh as a strip. The combed skin keeps its own (the occlusion holds its folds). CURVE_GAIN: as strong on the whole as the screen's was (strip-check.mjs)
 */
  const cvS = !fresh ? null : (silky ? cl(bendN, -1, 1) : curveN).toVar();
  const SK = skinNodes({ THREE, TSL }, { skinRimPower: 3, skinCurve: K.skinCurve ?? SKIN_LIFT.skinCurve, skinFilm: K.skinFilm ?? SKIN_LIFT.skinFilm, skinFilmThickness: K.skinFilmThickness ?? SKIN_LIFT.skinFilmThickness, ...(o.skin ?? {}) }, { ...(cvS ? { curvature: cvS } : {}), block: LT, base: skin, p: positionLocal, N: normalWorld, V: normalize(cameraPosition.sub(positionWorld)), ao: occ, scale: large ? LS.scale : max(thinW, 0.15), rimColour: coated ? tip : large ? base.mul(1.9) : silky ? LS.rim(skin) : tip, rimK: val(K.sheen ?? 0.3).mul(0.4), keepColour: true, living: LS });
  SK.install(m);
  /*
 * the shared skin block already owns the Fresnel rim, the curvature (cavities darken, convex edges let more light through)
 * and the thin film; they sat at 0 and the baked curvature never fed. Now on by default (SKIN_LIFT) and live (userData.breakup.set), one program. Edge shading is the one new term: the same measured bend darkens
 * the albedo in a hollow and lifts it on a convex edge, so a petal's rim reads as a rim, not a flat colour. The crease, facing, rim and iridescence of breakup.js are these same terms: not built twice.
 */
  const edge = TSL.uniform(K.edgeShade ?? SKIN_LIFT.edgeShade), cvE = cvS ?? cl(SK.curvature.k.mul(SK.curvature.U.scale), -1, 1), hollow = max(cvE.negate(), 0), ridge = max(cvE, 0);
  /* the organic noise: the breakup knobs from K (or the look's), the part shares from the look; hollows (the measured bend, deeper at forks and folds) feed the crease term */
  const tinted = silky ? skin : colourBreakup(TSL, base, { field, THREE, p: TSL.positionGeometry, size: BK.U.size, seed: BK.U.seed, U: BK.U, creases: hollow, fade: share.mul(fade.mul(0.5).add(0.5)), ribs: { coord: uvA.x, freq: val(Math.max(4, o.ribs ?? 14)), amp: 1 } });
  m.colorNode = tinted.mul(float(1).sub(hollow.mul(edge).mul(EDGE.dark))).mul(float(1).add(ridge.mul(edge).mul(EDGE.lift))); if (!o.livingLast) applyLiving(TSL, m, silky ? { ...LS, colour: (c) => c } : LS); shadowLean(TSL, m);   /* the shadow without the colour graph (18 KB, 3 loops, the hybrids too) */
  m.emissiveNode = glowC.mul(glowing.mul(val(K.glow ?? 0)).mul(pow(thinW, 1.5).mul(0.7).add(0.3)).mul(pulse).mul(0.6)); if (LS?.glow) { m.emissiveNode = m.emissiveNode.add(LS.glow); m.aoNode = m.aoNode.mul(LS.ao); }
  if ((K.sway ?? 0) > 0 && !o.still) {   /* the moving variation: the scene's one wind bends it by height (the still one drops this) */
    const swayK = val(K.sway), W = sceneWind().nodes(THREE, TSL), U = W.U, yN = cl(positionLocal.y.div(Hs), 0, 1.2), g = W.gust(modelPosition.x, modelPosition.z, U.t);
    const bend = yN.mul(yN).mul(Hs).mul(0.025).mul(swayK).mul(U.k).mul(g.add(0.3));
    const flick = sin(U.t.mul(1.7).add(positionLocal.y.mul(0.9)).add(attribute('seed', 'float').mul(6.28))).mul(thinW).mul(Hs.mul(0.006)).mul(swayK).mul(U.k);
    m.positionNode = positionLocal.add(vec3(U.dir.x, 0, U.dir.y).mul(bend.add(flick)));
  }
  /* the playground's live hook (the same one the colour breakup uses): a slider moves a uniform, never a rebuild */
  const live = { ...K };   /* the knobs as they stand, for a coat's own sliders */
  Object.defineProperty(m.userData, 'breakup', { enumerable: false, configurable: true, value: { U: { edge, ...BK.U, ...LV.U, ...CB?.U, ...MC?.U, ...(VN?.U ?? {}) }, living: LS, set(k = {}) { const o2 = {}; for (const n of ['skinCurve', 'skinFilm', 'skinFilmThickness']) if (k[n] !== undefined) o2[n] = +k[n]; if (Object.keys(o2).length) SK.set(o2); if (k.edgeShade !== undefined) edge.value = +k.edgeShade; if (coated) { Object.assign(live, k); const c = coatOf(live); LV.set(c); MC?.set(c); } else { LV.set(k); MC?.set(k); } CB?.set(k); VN?.set?.(k); BK.set({ ...Kb, ...Object.fromEntries(Object.keys(BREAKUP_SCHEMA).filter((n) => k[n] !== undefined).map((n) => [n, k[n]])), ...ALIEN_BREAKUP }); } } });
  void LIVING_KEYS; m.userData.alienSheet = true; return m;
}
