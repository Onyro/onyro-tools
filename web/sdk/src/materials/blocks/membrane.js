// membrane.js: THE ORGANIC MEMBRANE, one block on block-kit.js in two levels that share every knob (one set of uniforms: a slider moves both at once and builds no pipeline). Solid opaque skin: colour by curvature (shape index from the baked principal curvatures: cup, rut, saddle, ridge, cap), cavity shade, a Fresnel rim, thin-film iridescence (film.js), milky where it faces you, light through where it is thin (light-through.js). Meshlet-safe. Glass real see-through: MeshPhysicalNodeMaterial transmission, clear where it faces you, coloured and opaque at the rims, Beer absorption through its thickness. Near hero only, off meshlets. The surface's variation is real shape, not paint: the form's displacement (organic/form.js, domain-warped noise at build time) feeds the baked curvature, and a FINE scale of the same gradient noise (fields/noise-pcg-tsl.js, the TSL twin of attrs/noise.js) bends the normal per fragment (two octaves, analytic derivatives, no texture): the colour, the rim, the film and the lighting all read the bumped normal. Both levels run the same graph, so they agree. any placed object can wear it membraneUniforms(env, spec) made once, shared by the materials membraneNodes(env, made) { Cd, emissive, rough, fr, w, cv, normalView } createMembraneMaterials(env, spec, o) { solid, glass, set(knobs), made, lightDir } o.levels = ['solid', 'glass'] membraneAt(spec, k1, k2, cosv) the JS twin of the colour core: { si, C, w, Cd, fr }
import { clamp, resolveBlock, blockUniforms, makeSet, sstep } from './block-kit.js';
import { filmNodes, filmUniforms, FILM_KNOBS, FILM_COLOURS } from './film.js';
import { lightThroughNodes, throughUniforms, THROUGH_KNOBS, THROUGH_COLOURS } from './light-through.js';
import { curvatureReadNodes, shapeIndex, curvedness, bakeCurvature } from '../organic/analysis.js';
import { pcgNoise } from '../../fields/noise-pcg-tsl.js';

export const MEMBRANE_KNOBS = Object.freeze({
  curvatureGain: { min: 0, max: 4, def: 1.6, label: 'Curvature colour', group: 'curvature' },
  curvatureScale: { min: 0.005, max: 1, def: 0.05, unit: 'm', label: 'Curvature size', group: 'curvature' },
  cavity: { min: 0, max: 1, def: 0.6, label: 'Cavity shade', group: 'curvature' },
  screenCurvature: { min: 0, max: 1, def: 0, label: 'Screen curvature', group: 'curvature' },
  rimWidth: { min: 0, max: 1, def: 0.45, label: 'Rim width', group: 'rim' },
  rimStrength: { min: 0, max: 3, def: 0.9, label: 'Rim glow', group: 'rim' },
  rimTint: { min: 0, max: 1, def: 0.55, label: 'Rim colour', group: 'rim' },
  fineStrength: { min: 0, max: 0.02, def: 0.006, unit: 'm', label: 'Fine bumps', group: 'surface' },
  fineScale: { min: 0.005, max: 0.3, def: 0.045, unit: 'm', label: 'Fine bump size', group: 'surface' },
  roughness: { min: 0.04, max: 1, def: 0.32, label: 'Roughness', group: 'surface' },
  iridescence: { min: 0, max: 1, def: 0.25, label: 'Iridescence', group: 'film' },
  filmThickness: { min: 80, max: 900, def: 420, unit: 'nm', label: 'Film thickness', group: 'film' },
  filmGlow: { min: 0, max: 2, def: 0.35, label: 'Film glow', group: 'film' },
  milk: { min: 0, max: 1, def: 0.25, label: 'Milky face', group: 'through' },
  bodyAbsorb: { min: 0, max: 1, def: 0.25, label: 'Body absorption', group: 'through' },
  backOpacity: { min: 0, max: 1, def: 0.25, label: 'Back opacity', group: 'glass' },
  emission: { min: 0, max: 4, def: 0.7, label: 'Glow', group: 'glow' },
  waveCount: { min: 0.5, max: 12, def: 1.5, label: 'Glow waves', group: 'glow' },
  waveSpeed: { min: -2, max: 2, def: 0.35, label: 'Glow speed', group: 'glow' },
  waveSharp: { min: 1, max: 24, def: 10, label: 'Glow pulse', group: 'glow' },
  through: { min: 0, max: 3, def: 1.1, label: 'Light through', group: 'through' },
  thinness: { min: 0, max: 1, def: 0.6, label: 'Thinness', group: 'through' },
  transmission: { min: 0, max: 1, def: 0.92, label: 'See-through', group: 'glass' },
  frontOpacity: { min: 0, max: 1, def: 0.1, label: 'Facing opacity', group: 'glass' },
  clearFace: { min: 0, max: 1, def: 0, label: 'Clear face', group: 'glass' },
  absorb: { min: 0, max: 1, def: 0.45, label: 'Absorption', group: 'glass' },
  thickness: { min: 0.005, max: 0.6, def: 0.12, unit: 'm', label: 'Skin depth', group: 'glass' },
  ior: { min: 1, max: 1.8, def: 1.33, label: 'Refraction', group: 'glass' },
});
export const MEMBRANE_COLOURS = { colour: '#4fb3a8', convexColour: '#ffc39a', saddleColour: '#e8708e', concaveColour: '#2e1a52', rimColour: '#a8ecff', backColour: '#ff7aa8', absorbColour: '#5fc8c0', glowColour: '#7affd8' };
export const MEMBRANE_GROUPS = [['curvature', 'Curvature'], ['rim', 'Rim'], ['surface', 'Surface'], ['film', 'Iridescence'], ['through', 'Light through'], ['glow', 'Glow'], ['glass', 'Glass']];
export const MEMBRANE_WORDS = 'An organic skin coloured by how it bends: caps, ridges, saddles and hollows each their own colour, a glowing Fresnel rim, a thin-film sheen, light through the thin parts, a deeper colour where the body is thick and glow waves travelling up the folds, on a surface shaped by warped noise. Two levels share every slider: Solid (opaque, meshlets) and Glass (see-through, front and back faces each their own, near hero only).';
/*
 * THE PRESETS: ONE material type, six
 * parameter sets (R6: no preset is a shader of its own). Each is { id, level (the level it reads best on), words, knobs }; knobs hold only what differs from the defaults, and
 * membranePresetKnobs(name or id) gives the whole set (set() merges, so a switch passes every knob).
 */
export const MEMBRANE_PRESETS = {
  Anemone: { id: 'anemone', level: 'glass', words: 'Teal body, peach ridges and lip, violet grooves, a cold cyan rim and green glow waves running up the folds.', knobs: {} },
  Coral: { id: 'coral', level: 'solid', words: 'Warm coral caps, violet hollows, a hot rim and strong light through the folds.', knobs: { colour: '#e0886a', convexColour: '#ffd0a8', saddleColour: '#e0607a', concaveColour: '#4a1f6e', rimColour: '#ff6a9a', absorbColour: '#ff9a7a', curvatureGain: 1.6, iridescence: 0.35, through: 1.8, thinness: 0.75, rimStrength: 1.3, fineStrength: 0.009, glowColour: '#ffb060', backColour: '#ff4a6a', emission: 0.8 } },
  'Jelly glass': { id: 'jelly-glass', level: 'glass', words: 'Clear pale cyan skin, almost no colour where it faces you, a cold blue rim and iridescent edges.', knobs: { colour: '#bfe8f0', convexColour: '#e8fbff', saddleColour: '#9fd8ea', concaveColour: '#4a8ab8', rimColour: '#7ab8ff', absorbColour: '#9fe8f0', iridescence: 0.8, filmThickness: 520, milk: 0.6, through: 1.6, transmission: 0.97, frontOpacity: 0.04, roughness: 0.12, fineStrength: 0.003, glowColour: '#8ab8ff', backColour: '#c0a0ff', waveCount: 2, emission: 1.6, backOpacity: 0.2, clearFace: 0.5 } },
  Pod: { id: 'pod', level: 'solid', words: 'A ripening seed pod: olive skin going to ochre on the swellings, dark seams in the grooves, a dry waxy sheen and no glow.', knobs: { colour: '#7d8a3c', convexColour: '#d6c26a', saddleColour: '#a2803a', concaveColour: '#262410', rimColour: '#e6dca0', backColour: '#b8a050', absorbColour: '#9aa040', glowColour: '#e0f090', curvatureGain: 2.2, cavity: 0.85, rimWidth: 0.3, rimStrength: 0.25, rimTint: 0.3, fineStrength: 0.011, fineScale: 0.03, roughness: 0.55, iridescence: 0.04, filmGlow: 0, milk: 0.08, bodyAbsorb: 0.4, emission: 0, through: 0.45, thinness: 0.35 } },
  'Fleshy leaf': { id: 'fleshy-leaf', level: 'solid', words: 'A succulent leaf: sea-green flesh, milky where it faces you, pink at the rims and tips, light glowing through the thin edges.', knobs: { colour: '#5f9a72', convexColour: '#b6d89c', saddleColour: '#d48aa2', concaveColour: '#1d3a2a', rimColour: '#f2a2bc', backColour: '#9cd090', absorbColour: '#6cc07a', glowColour: '#c8ffb8', curvatureGain: 1.2, cavity: 0.45, rimWidth: 0.55, rimStrength: 0.6, rimTint: 0.7, fineStrength: 0.003, fineScale: 0.06, roughness: 0.36, iridescence: 0.06, milk: 0.55, bodyAbsorb: 0.5, emission: 0.08, through: 2.2, thinness: 0.85 } },
  'Iridescent bark': { id: 'iridescent-bark', level: 'solid', words: 'Dark wet bark with deep fissures and an oil-slick film over the ridges: blue, violet and green shifting as you move.', knobs: { colour: '#3a2a22', convexColour: '#7a5a44', saddleColour: '#5a3a30', concaveColour: '#100a08', rimColour: '#7ea0ff', backColour: '#4a3028', absorbColour: '#5a4030', glowColour: '#90b0ff', curvatureGain: 2.6, curvatureScale: 0.08, cavity: 0.95, rimWidth: 0.35, rimStrength: 0.35, rimTint: 0.25, fineStrength: 0.014, fineScale: 0.018, roughness: 0.5, iridescence: 0.95, filmThickness: 640, filmGlow: 0.55, milk: 0, bodyAbsorb: 0.1, emission: 0, through: 0.12, thinness: 0.2 } },
};
/** a preset by its name or id (or Library id membrane-<id>) -> its name, or null */
export const membranePresetName = (key) => (key in MEMBRANE_PRESETS ? key : Object.keys(MEMBRANE_PRESETS).find((n) => MEMBRANE_PRESETS[n].id === key || 'membrane-' + MEMBRANE_PRESETS[n].id === key) ?? null);
/** the WHOLE knob set from a partial one (a preset's, a saved look's): every knob clamped, every colour, so set() never keeps a value of the one before */
export function membraneKnobsOf(partial = {}) {
  const o = {}; for (const [k, d] of Object.entries(MEMBRANE_KNOBS)) { const v = Number(partial[k]); o[k] = Number.isFinite(v) ? Math.min(d.max, Math.max(d.min, v)) : d.def; }
  for (const [c, def] of Object.entries(MEMBRANE_COLOURS)) o[c] = /^#[0-9a-f]{6}$/i.test(String(partial[c] ?? '')) ? partial[c] : def;
  return o;
}
export const membranePresetKnobs = (key) => { const n = membranePresetName(key); return n ? membraneKnobsOf(MEMBRANE_PRESETS[n].knobs) : null; };
/** only the membrane's own knobs and colours of a bigger set (the playground's knobs carry the form, the stage and the view too) */
export const membraneOwnKnobs = (k = {}) => Object.fromEntries(Object.entries(k).filter(([n]) => n in MEMBRANE_KNOBS || n in MEMBRANE_COLOURS));
/*
 * A LENS PALETTE DRIVES THE COLOURS: 2 to 8 colours (hex, or [r, g, b] 0..1), sorted dark to light, onto the eight roles: the hollows the darkest, the skin the middle, the caps
 * the lightest, the saddles and the back faces the accent above the middle, the body a deeper middle, the rim and the glow the lightest lifted.
 * -> { colour, convexColour, ... } as hex; merge it over a preset: membraneKnobsOf({ ...preset.knobs, ...membraneFromPalette(pal) })
 */
export function membraneFromPalette(pal = []) {
  const toRgb = (c) => (Array.isArray(c) ? c.slice(0, 3).map((x) => Math.min(1, Math.max(0, +x || 0))) : /^#?[0-9a-f]{6}$/i.test(String(c)) ? [0, 2, 4].map((i) => parseInt(String(c).replace('#', '').slice(i, i + 2), 16) / 255) : null);
  const P = pal.map(toRgb).filter(Boolean); if (P.length < 2) return {};
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; P.sort((a, b) => lum(a) - lum(b));
  const hex = (c) => '#' + c.map((x) => Math.round(Math.min(1, Math.max(0, x)) * 255).toString(16).padStart(2, '0')).join(''), at = (t) => P[Math.min(P.length - 1, Math.round(t * (P.length - 1)))];
  const lift = (c, k) => c.map((x) => x + (1 - x) * k), mid = at(0.5), acc = P.length > 3 ? at(0.75) : mid, top = P[P.length - 1];
  return { concaveColour: hex(P[0]), colour: hex(mid), saddleColour: hex(acc), convexColour: hex(top), backColour: hex(acc), absorbColour: hex(mid.map((x) => x * 0.85)), rimColour: hex(lift(top, 0.35)), glowColour: hex(lift(top, 0.5)) };
}
export const resolveMembrane = (spec) => resolveBlock(MEMBRANE_KNOBS, MEMBRANE_COLOURS, spec);
const mixv = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);

/** the JS twin of the colour core (no film, light or fine bumps): k1 >= k2 in 1/m, cosv = N.V */
export function membraneAt(spec, k1, k2, cosv) {
  const R = resolveMembrane(spec), si = shapeIndex(k1, k2), C = curvedness(k1, k2) * R.curvatureScale, w = clamp(C * R.curvatureGain, 0, 1);
  const ramp = mixv(mixv(R.concaveColour, R.saddleColour, sstep(-1, 0, si)), R.convexColour, sstep(0, 1, si));
  let Cd = mixv(R.colour, ramp, w); const cav = clamp(-(k1 + k2) * R.curvatureScale, 0, 1); Cd = Cd.map((c) => c * (1 - R.cavity * cav));
  const fr = Math.pow(1 - clamp(Math.abs(cosv), 0, 1), 1 + (1 - R.rimWidth) * 7);
  Cd = mixv(Cd, R.rimColour, fr * R.rimTint);
  return { si, C, w, Cd, fr };
}

export function membraneUniforms(env, spec = {}) {
  const T = env.TSL, made = blockUniforms(env, MEMBRANE_KNOBS, MEMBRANE_COLOURS, spec), R = made.spec;
  made.film = filmUniforms(env, filmSpec(R)); made.thru = throughUniforms(env, thruSpec(R));
  made.lightDir = T.uniform(new env.THREE.Vector3(0.5, 0.4, -0.75).normalize());
  return made;
}
const filmSpec = (R) => ({ strength: R.iridescence, thickness: R.filmThickness, glow: R.filmGlow, variation: 0.5, scale: 0.5, edge: 0.35, seed: R.seed });
const thruSpec = (R) => ({ strength: R.through, thinness: R.thinness, distortion: 0.35, sharpness: 2.5, wrap: 0.4, ambient: 0.12, variation: 0.3, scale: 0.4, tint: 0.4, colour: R.rimColourHex, seed: R.seed });

/*
 * ANY GEOMETRY: the baked principal curvatures when the geometry has them (the test organism, the reef); an indexed geometry with normals
 * of up to 80k vertices gets them baked once, on the CPU, the first time a membrane is built for it (organic/analysis.js bakeCurvature); anything else reads the screen-space
 * curvature. The pick is made per geometry at build time, so a geometry without the attribute never asks for it (no missing-attribute warning) and the material stays one type.
 */
const BAKE_MAX_VERTS = 80000;
export function membraneCurvSource(g) {
  if (!g?.getAttribute) return 'screen'; if (g.getAttribute('curvPrincipal')) return 'baked';
  const P = g.getAttribute('position'); if (!g.index || !g.getAttribute('normal') || !P || P.count > BAKE_MAX_VERTS || g.isInstancedBufferGeometry) return 'screen';
  try { bakeCurvature(g, { maxK: 60 }); g.userData.membraneBaked = true; return 'baked'; } catch { return 'screen'; }
}
/** the shared graph */
export function membraneNodes(env, made) {
  const T = env.TSL, { float, vec3, vec4, abs, pow, mix, clamp: cl, dot, normalize, smoothstep, attribute } = T, U = made.U, C3 = (n) => vec3(...made.colour[n]);
  const p = T.positionGeometry, Ng = T.normalGeometry, V = normalize(T.cameraPosition.sub(T.positionWorld)).toVar();
  /* the fine bumps: a height h = fineStrength * (n1 + n2 / 2) of two octaves of gradient noise; its surface gradient tilts the normal (object space, then world and view) */
  const NZ = pcgNoise(T), so = NZ.seedNode(T.uint(U.seed)), fq = float(1).div(U.fineScale);
  const n1 = NZ.noised(p.mul(fq), so).toVar(), n2 = NZ.noised(p.mul(fq.mul(2.03)).add(vec3(17.3, 5.1, 9.7)), so).toVar();
  const grad = n1.yzw.add(n2.yzw.mul(1.015)).mul(fq).mul(U.fineStrength);
  const No = normalize(Ng.sub(grad.sub(Ng.mul(dot(grad, Ng))))).toVar();
  /* front and back: a back face (the Glass level is two-sided) turns its normal toward the eye and takes the back colour */
  const back = T.select(T.frontFacing, float(0), float(1)).toVar();
  const N = normalize(T.modelNormalMatrix.mul(No)).mul(float(1).sub(back.mul(2))).toVar(), normalView = normalize(T.cameraViewMatrix.mul(vec4(N, 0)).xyz);
  const cosv = dot(N, V).toVar();
  const hasK = (b) => membraneCurvSource(b.geometry) === 'baked', bakedK = T.Fn((b) => (hasK(b) ? attribute('curvPrincipal', 'vec2') : T.vec2(0, 0)))(), srcK = T.Fn((b) => (hasK(b) ? U.screenCurvature : float(1)))();
  const cv = curvatureReadNodes(T, { source: srcK, baked: bakedK });
  /* colour by curvature: the shape index ramp, strength by curvedness; the cavity shade in the hollows */
  const w = cl(cv.C.mul(U.curvatureScale).mul(U.curvatureGain), 0, 1).toVar();
  const ramp = mix(mix(C3('concaveColour'), C3('saddleColour'), smoothstep(-1, 0, cv.si)), C3('convexColour'), smoothstep(0, 1, cv.si));
  const cav = cl(cv.H.mul(U.curvatureScale).mul(-2), 0, 1);
  const Cd1 = mix(C3('colour'), ramp, w).mul(float(1).sub(U.cavity.mul(cav))).toVar();
  /* milky where it faces you (the translucent look, opaque) */
  const face = cosv.max(0).pow(2);
  const Cd1b = mix(Cd1, C3('backColour'), back.mul(0.7));
  /* thickness absorption: where it faces you and is not a thin ridge the light crosses more body: a Beer colour */
  const thick = face.mul(float(1).sub(cl(cv.H.mul(U.curvatureScale), 0, 1))).mul(U.bodyAbsorb).mul(3);
  const Cd2 = mix(Cd1b.mul(T.pow(C3('absorbColour').max(0.02), vec3(thick))), Cd1b.add(vec3(0.35)).mul(0.85), face.mul(U.milk).mul(0.6));
  /* the Fresnel rim: width sets the power, colour at the rims */
  const fr = pow(float(1).sub(abs(cosv)), float(1).add(U.rimWidth.oneMinus().mul(7))).toVar();
  const Cd = mix(Cd2, C3('rimColour'), fr.mul(U.rimTint)).toVar();
  /* thin film, its thickness varied by the fine noise and the shape (nacre) */
  const film = filmNodes(env, {}, { uniforms: made.film, p, N, V, dMul: float(1).add(n1.x.mul(0.12)).add(cv.si.mul(0.12)) }), fa = film.apply(Cd);
  /* light through where it is thin: the back light behind the form, convex folds thinner */
  const thru = lightThroughNodes(env, {}, { uniforms: made.thru, p, N, V, L: made.lightDir, edge: cl(cv.H.mul(U.curvatureScale), 0, 1) }), ta = thru.apply(fa.Cd);
  /* bioluminescence along the flow: pulses travelling along curveu (foot to mouth), brightest on the ridges and the lip */
  const along = T.Fn((b) => (b.geometry?.getAttribute?.('curveu') ? attribute('curveu', 'float') : T.positionGeometry.y.mul(0.5)))(), ph = along.mul(U.waveCount).sub(T.time.mul(U.waveSpeed)).fract();
  const pulse = pow(float(0.5).add(float(0.5).mul(T.cos(ph.mul(2 * Math.PI)))), U.waveSharp), ridge = smoothstep(0.35, 0.9, cv.si).mul(w);   /* on the ridges and the lip only: a pulse running up each fold, not a ring round the body */
  const glow = C3('glowColour').mul(pulse.mul(ridge).mul(U.emission));
  const emissive = fa.emissive.add(ta.emissive).add(C3('rimColour').mul(fr).mul(U.rimStrength).mul(0.35)).add(glow).toVar();
  return { Cd: fa.Cd, emissive, rough: U.roughness, fr, w, cv, cosv, normalView, back };
}

/** the Glass level's backdrop (the two-pass glass): per pass, a refracted, absorbed and blurred read of a copy of the frame taken just before the object draws. The node asks which
 *  side is being built (three sets material.side to BackSide, then FrontSide, while it builds the two passes), so each pass has its own copy and its own path.
 *  -> { colour, alpha, copies }   copies: the viewport texture nodes made so far (one per pass) */
export function glassBackdropNodes(env, made, g) {
  const T = env.TSL, { float, vec2, vec3, abs, clamp: cl, exp } = T, U = made.U, BackSide = env.THREE.BackSide;
  const cosv = abs(g.cosv).max(0.22), thinK = cl(g.cv.H.mul(U.curvatureScale), 0, 0.8);
  /* lighter: the tint is through one wall only, and its distance is longer (Absorption 0.45 -> 0.71 m) */
  const attDist = float(0.05).add(U.absorb.oneMinus().mul(1.2)), sigma = T.log(vec3(...made.colour.absorbColour).max(0.02)).negate().div(attDist);
  /* the refraction moves the picture by at most 2.5 % of the screen, bent by the smooth form, not the fine bumps */
  const viewZ = T.positionView.z.negate().max(0.05), k = U.ior.sub(1).mul(U.thickness).div(viewZ).min(0.025);
  const Ns = T.normalViewGeometry.mul(float(1).sub(g.back.mul(2)));
  /* Clear face: the skin's own colour and the rim cover less (facing opacity to 0, the rim to a quarter, the back skin to 40 %) */
  const cf = U.clearFace, opaque = cl(U.frontOpacity.mul(cf.oneMinus()).add(g.fr.mul(1.2).mul(float(1).sub(cf.mul(0.75)))), 0, 1), copies = [], built = {};
  const side = (isBack) => {
    /* the refracted screen position: the view normal bends the line of sight (screen y runs down), by the refraction and the skin depth over the distance */
    const uv = T.screenUV.add(vec2(Ns.x.negate(), Ns.y).mul(k.mul(isBack ? 0.5 : 1)));
    /* softened a little by roughness and skin depth; the back nearly sharp */
    const lod = isBack ? U.roughness.mul(1.5) : U.roughness.mul(2).add(cl(U.thickness.mul(4), 0, 1));
    const vt = T.viewportMipTexture(uv, lod); vt.updateBeforeType = 'object'; copies.push(vt);
    /* Beer absorption through one wall (a little less on the thin ridges), each pass: the line of sight crosses the front wall and the back wall once each */
    const path = U.thickness.mul(0.5).mul(float(1).sub(thinK.mul(0.5))).div(cosv);
    /* see-through: clear where it faces you, solid toward the rims; the back's own opacity keeps the inner skin in view through the front */
    return { colour: vt.rgb.mul(exp(sigma.mul(path).negate())), alpha: U.transmission.mul(opaque.oneMinus()).mul(isBack ? float(1).sub(U.backOpacity.mul(float(1).sub(cf.mul(0.6)))) : float(1)) };
  };
  const pick = (key) => T.Fn((builder) => { const b = builder.material?.side === BackSide ? 'back' : 'front'; return (built[b] ??= side(b === 'back'))[key]; })();
  return { colour: pick('colour'), alpha: pick('alpha'), copies };
}

export function createMembraneMaterials(env, spec = {}, o = {}) {
  const { THREE, TSL: T } = env, made = membraneUniforms(env, spec), levels = o.levels ?? ['solid', 'glass'], out = { made, lightDir: made.lightDir };
  if (levels.includes('solid')) {
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.3, metalness: 0 }), g = membraneNodes(env, made);
    m.colorNode = g.Cd; m.emissiveNode = g.emissive; m.roughnessNode = g.rough; m.metalnessNode = T.float(0); m.normalNode = g.normalView;
    m.name = 'membrane-solid'; m.userData.membrane = 'solid'; out.solid = m;
  }
  if (levels.includes('glass')) {
    /*
 * THE TWO-PASS GLASS. three's transmission reads a copy of the OPAQUE scene, so a glass form never showed its own inside.
 * Now Glass is one DoubleSide transparent material with no transmission: three draws such a material in two passes per object, back faces first, then front faces
 * (Renderer.renderObject, forceSinglePass false), and sorts the transparent list far to near, so several Glass forms nest with no code of ours. Each pass has a backdrop
 * (backdropNode, mixed over the lit diffuse by backdropAlphaNode) read from its own copy of the frame taken just before that object draws (a viewport mip texture updated per object):
 * the back faces see the scene behind (farther glass included) and lay the inside over it (inner skin, curvature colour, one thin wall absorbed); the front faces then see that
 * inside, refracted, blurred and absorbed by the body. Cost: two frame copies (with mips) per Glass form per frame: hero pieces only, never on meshlets.
 */
    const m = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.1, metalness: 0, side: THREE.DoubleSide, transparent: true }), g = membraneNodes(env, made), U = made.U;
    m.forceSinglePass = false;
    const B = glassBackdropNodes(env, made, g);
    /* the skin's own light (light through, film glow, rim, glow waves) belongs to the skin: where the glass is clear it is mostly let through, not painted over it */
    m.colorNode = g.Cd; m.emissiveNode = g.emissive.mul(0.6).mul(T.float(1).sub(B.alpha.mul(0.8))); m.roughnessNode = g.rough.mul(0.5); m.normalNode = g.normalView; m.iorNode = U.ior;
    m.backdropNode = B.colour; m.backdropAlphaNode = B.alpha;
    m.name = 'membrane-glass'; m.userData.membrane = 'glass'; m.userData.twoPass = true; out.glass = m; out.glassBackdrop = B;
  }
  let R = made.spec; const own = makeSet(MEMBRANE_KNOBS, MEMBRANE_COLOURS, made, () => R, (r) => { R = r; });
  out.set = (k = {}) => { own(k); const s = (u, spec) => { const fs = u === made.film ? resolveBlock(FILM_KNOBS, FILM_COLOURS, spec) : resolveBlock(THROUGH_KNOBS, THROUGH_COLOURS, spec); for (const n of Object.keys(u.U)) if (n in fs && n !== 'seed') u.U[n].value = fs[n]; u.U.seed.value = R.seed; };
    s(made.film, filmSpec(R)); s(made.thru, thruSpec(R)); const c = made.thru.colour.colour, rc = R.rimColour; c.forEach((x, i) => { x.value = rc[i]; }); return { rebuild: false }; };
  out.spec = () => R;
  return out;
}
