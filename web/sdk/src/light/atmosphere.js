// atmosphere.js: the photographic air for the Light step. Three parts any scene can take, each driven by a fit (time-of-day.js, the fit contract; fromPhotoRead fills it from the photo reading): The sky dome is light/real-sky.js now (the Hillaire atmosphere, sky-hillaire.js); the old physical dome and its cirrus, slab cloud, night and aurora layers are retired. The clouds are the cumulus layer (cloud-host.js). createSpectralAir({ THREE, TSL, scene, haze, sunDir }) aerial perspective as scene.fogNode: the height haze's optical depth (scene-world.js createHeightFog's integral), split by wavelength (blue is lost first, so far land goes blue-grey and lighter), toward an airlight that warms on the sun's side. Same uniforms as createHeightFog + tilt. createCamera({ THREE, TSL, renderer, scene, camera, nodes: await loadCameraNodes(), ao, bloom, grade }) the camera: three's GTAO (contact shade where trunks meet the ground), three's bloom, exposure, a tone curve on luminance alone, then a grade in display space (white balance, an S contrast, saturation with an extra share for greens and yellows, a black lift)..render(),.grade,.chain(rgb) (the same chain in JS). chain(rgb, g) the camera chain in JS (calibration, tests). Pure. Local exposure: createCamera pulls the large-scale base of the picture toward middle grey by grade.local = { k, pivot } (local-exposure.js: an edge-aware base of log luminance at a sixteenth, the detail kept), k fitted to the photo's large-scale spread (pictureStats.large, rig.js step); chain() applies it to an even area, so calibrating the sky and the air through the camera stays true. k 0 draws as before and runs no pass. cam.measure(n): ms a frame. three's own first: GTAONode, BloomNode, renderOutput. The sky follows reference/oss/web-ocean's physically based idea (single scattering by phase and optical depth) without its LUTs: a few dozen ALU, no textures (no code taken).

import { isSkyDepth } from '../speed/depth-mode.js';
import { cloudShadowContext } from './clouds.js';
import { createScreenLight, SCREEN_LIGHT_KNOBS } from './screen-light.js';
import { SHADOW_KNOBS } from './cascades.js';
import { localExposure, localFactorJS } from './local-exposure.js';
import { createEyeAdapt } from './eye-adapt.js';

const D2R = Math.PI / 180;
const RAY = [0.0422, 0.1005, 0.249];
const lin1 = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)), srgb1 = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(Math.max(0, v), 1 / 2.4) - 0.055);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const luma = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

// 2002, the CIE 1960 uv locus normal and Bradford adaptation): the white balance is the camera's white in kelvin plus a tint, never a tint on materials. 6500 K tint 0 is exactly no change; lower kelvin makes the picture cooler (as Lightroom). The grade keeps its display-space gains (grade.wb): wbOfKelvin turns a kelvin and a tint into them (the matrix's response to white, so greys stay grey), kelvinOfWb finds the camera white nearest a fitted balance. No shader change: the gains and the stops are uniforms set from JS, so a white balance or an EV move never compiles anything.
const BRADFORD = [0.8951, 0.2664, -0.1614, -0.7502, 1.7135, 0.0367, 0.0389, -0.0685, 1.0296];
const BRADFORD_INV = [0.9869929, -0.1470543, 0.1599627, 0.4323053, 0.5183603, 0.0492912, -0.0085287, 0.0400428, 0.9684867];
const SRGB_TO_XYZ = [0.4124564, 0.3575761, 0.1804375, 0.2126729, 0.7151522, 0.072175, 0.0193339, 0.119192, 0.9503041];
const XYZ_TO_SRGB = [3.2404542, -1.5371385, -0.4985314, -0.969266, 1.8760108, 0.041556, 0.0556434, -0.2040259, 1.0572252];
const mul3 = (a, b) => { const r = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]; return r; };
const mulv = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
/** a black body's chromaticity (CIE xy) at K kelvin (Kim et al. 2002), 1667 to 25000 K */
export function kelvinToXY(K) {
  const T = Math.min(25000, Math.max(1667, K)), t = 1e3 / T, t2 = t * t, t3 = t2 * t;
  const x = T <= 4000 ? -0.2661239 * t3 - 0.2343589 * t2 + 0.8776956 * t + 0.17991 : -3.0258469 * t3 + 2.1070379 * t2 + 0.2226347 * t + 0.24039, x2 = x * x, x3 = x2 * x;
  const y = T <= 2222 ? -1.1063814 * x3 - 1.3481102 * x2 + 2.18555832 * x - 0.20219683 : T <= 4000 ? -0.9549476 * x3 - 1.37418593 * x2 + 2.09137015 * x - 0.16748867 : 3.081758 * x3 - 5.8733867 * x2 + 3.75112997 * x - 0.37001483;
  return [x, y];
}
function assumedWhiteXYZ(K, tint) {   // on the locus at K, moved along its normal by tint (Duv +-0.02)
  const uv = ([x, y]) => { const d = -2 * x + 12 * y + 3; return [4 * x / d, 6 * y / d]; };
  const [u, v] = uv(kelvinToXY(K)), [u2, v2] = uv(kelvinToXY(K * 1.01));
  let nu = -(v2 - v), nv = u2 - u; const l = Math.hypot(nu, nv) || 1; nu /= l; nv /= l; if (nv < 0) { nu = -nu; nv = -nv; }
  const uu = u + nu * 0.02 * tint, vv = v + nv * 0.02 * tint, d = 2 * uu - 8 * vv + 4, x = 3 * uu / d, y = 2 * vv / d;
  return [x / y, 1, (1 - x - y) / y];
}
/** the linear-sRGB 3x3 (row-major) that makes light of the camera's white (K, tint) look like the 6500 K reference white */
export function whiteBalanceMatrix(K, tint = 0) {
  const src = mulv(BRADFORD, assumedWhiteXYZ(K, tint)), ref = mulv(BRADFORD, assumedWhiteXYZ(6500, 0)), D = [ref[0] / src[0], 0, 0, 0, ref[1] / src[1], 0, 0, 0, ref[2] / src[2]];
  return mul3(XYZ_TO_SRGB, mul3(BRADFORD_INV, mul3(D, mul3(BRADFORD, SRGB_TO_XYZ))));
}
/** the grade's display-space gains (grade.wb, mean 1) for a camera white of K kelvin and a tint (green -1 .. magenta +1) */
export function wbOfKelvin(K = 6500, tint = 0) {
  const g = mulv(whiteBalanceMatrix(K, tint), [1, 1, 1]).map((v) => Math.pow(Math.max(1e-4, v), 1 / 2.2)), m = (g[0] + g[1] + g[2]) / 3;
  return g.map((v) => +(v / m).toFixed(5));
}
/** the camera white nearest display gains (a fitted balance): a search in mireds and tint, the error in log gain. -> { kelvin, tint, wb, err } */
export function kelvinOfWb(wb, { kMin = 3000, kMax = 12000, tMax = 1 } = {}) {
  const want = wb.map((v) => Math.log(Math.max(1e-4, v))), wm = (want[0] + want[1] + want[2]) / 3, err = (K, t) => { const g = wbOfKelvin(K, t).map((v) => Math.log(v)); return g.reduce((s, v, i) => s + (v - (want[i] - wm)) ** 2, 0); };
  let best = { K: 6500, t: 0, e: err(6500, 0) };
  for (let mi = 1e6 / kMax; mi <= 1e6 / kMin; mi += 4) for (let t = -tMax; t <= tMax + 1e-9; t += 0.05) { const e = err(1e6 / mi, t); if (e < best.e) best = { K: 1e6 / mi, t, e }; }
  return { kelvin: Math.round(best.K / 10) * 10, tint: +best.t.toFixed(2), wb: wbOfKelvin(Math.round(best.K / 10) * 10, +best.t.toFixed(2)), err: +best.e.toFixed(5) };
}
/** EV100 from a scene luminance in the kit's units (the sun at the top of the air = 1 = 128,000 lux), and the saturation-based exposure for it (Lagarde and de Rousiers 2014) */
export const SUN_LUX = 128000;
export const ev100FromLuminance = (L) => Math.log2(Math.max(L, 1e-9) * SUN_LUX * 100 / 12.5);
export const exposureFromEV100 = (ev) => SUN_LUX / (1.2 * 2 ** ev);
/** a picture's metered brightness (the light kit's meter): the mean of its luminances with the darkest 35 per cent and the brightest 5 dropped, so a deep shadow the photo lacks or a
 *  sun glint never steers the exposure. L: luminances sorted ascending */
export function meterOf(L, { dark = 0.35, bright = 0.05 } = {}) {
  const n = L.length; if (!n) return null; const a = Math.floor(n * dark), b = Math.max(a + 1, Math.ceil(n * (1 - bright))); let s = 0; for (let i = a; i < b; i++) s += L[i]; return s / (b - a);
}

/*
 * THE LIGHT'S KNOBS: every knob of the camera, its meter and the photo fit's light, in the shared knob shape, with the planner's words
 * and a proposed tier (essential: set by the planner from a photo or words, or varied most across presets; more: other look knobs; expert: the meter's guards and what rebuilds or costs).
 * Where each is read: grade.* createCamera setGrade (recipes.light.camera.grade, the Look panel); meter.* fitGradeStep's opts (rig.js step); light.* the photo fit (rig.js step,
 * route-light.js); preset: time-of-day.js LIGHT_PRESETS. Library item recipe-family/light-system carries this table.
 */
export const LIGHT_SCHEMA = {
  preset: { type: 'enum', default: 'clear noon', options: ['clear noon', 'soft overcast', 'golden hour', 'blue hour', 'hazy summer', 'Onyro pastel'], group: 'light', tier: 'essential', words: ['light', 'time of day', 'mood', 'weather'],
    desc: 'A whole light in plain words: the sun, the air, the camera white and the grade together (time-of-day.js lightPreset)' },
  'grade.ev': { type: 'number', default: 0, min: -4, max: 4, step: 0.05, unit: 'EV', group: 'light', tier: 'essential', words: ['brighter', 'darker', 'exposure', 'stops'],
    desc: 'Brighten or darken the whole picture in camera stops, on top of the fitted exposure' },
  'grade.kelvin': { type: 'number', default: 6500, min: 2000, max: 12000, step: 50, unit: 'K', group: 'light', tier: 'essential', words: ['warm', 'cool', 'white balance', 'colour temperature'],
    desc: 'The colour of light the camera takes as white: lower makes the picture cooler, higher warmer' },
  'grade.tint': { type: 'number', default: 0, min: -1, max: 1, step: 0.01, group: 'light', tier: 'more', words: ['green', 'magenta', 'tint'],
    desc: 'The camera white between green (negative) and magenta (positive), after the kelvin' },
  'grade.contrast': { type: 'number', default: 0, min: -0.3, max: 0.4, step: 0.01, group: 'light', tier: 'essential', words: ['contrast', 'punchy', 'soft', 'flat'],
    desc: 'How far apart darks and lights sit: below 0 soft and filmic, above 0 punchy' },
  'grade.saturation': { type: 'number', default: 0, min: -0.3, max: 0.25, step: 0.01, group: 'light', tier: 'more', words: ['saturation', 'vivid', 'muted'], desc: 'How strong the colours are' },
  'grade.lift': { type: 'number', default: 0, min: 0, max: 0.08, step: 0.005, group: 'light', tier: 'more', words: ['milky', 'faded blacks', 'lift'], desc: 'Raise the blacks into a soft milky floor' },
  'grade.yellowGreen': { type: 'number', default: 0, min: 0, max: 0.2, step: 0.01, group: 'light', tier: 'expert', words: ['green', 'honey', 'meadow'], desc: 'An extra share of saturation for yellows and greens' },
  'meter.evMin': { type: 'number', default: -1.75, min: -4, max: 0, step: 0.25, unit: 'EV', group: 'light', tier: 'expert', words: ['exposure range'], desc: 'The most the fit may darken the camera, in stops' },
  'meter.evMax': { type: 'number', default: 2, min: 0, max: 3, step: 0.25, unit: 'EV', group: 'light', tier: 'expert', words: ['exposure range'], desc: 'The most the fit may brighten the camera, in stops' },
  'meter.highlights': { type: 'number', default: 1, min: 0.8, max: 1.3, step: 0.01, group: 'light', tier: 'expert', words: ['too bright', 'blown out', 'white frame'],
    desc: 'The lit land may meter at most this times the photo\'s lit land (its 90th percentile): nothing lit brighter than the photo shows it' },
  'meter.hazeMax': { type: 'number', default: 4, min: 1, max: 20, step: 0.5, group: 'light', tier: 'expert', words: ['fog', 'haze', 'washed out', 'milky'], desc: 'The most the photo fit may thicken the air, times the scene\'s own haze (sdk/src/light/light-sane.js; a fit past it met the photo by fogging the land)' },
  'meter.tintMax': { type: 'number', default: 0.12, min: 0, max: 0.45, step: 0.01, group: 'light', tier: 'expert', words: ['blue shadows', 'cold light', 'tint'], desc: 'How far the photo fit may tint the sky\'s fill cool or warm when the photo\'s own shade is neutral (more as its shade is bluer)' },
  'light.fillMax': { type: 'number', default: 3, min: 1, max: 4, step: 0.1, group: 'light', tier: 'expert', words: ['shadows', 'fill'], desc: 'The most the photo fit may raise the sky\'s fill, times the fitted fill' },
  'light.shadeFloor': { type: 'number', default: 1, min: 0, max: 2, step: 0.05, group: 'light', tier: 'essential', words: ['lighter shadows', 'softer shade', 'dark shadows', 'shade floor'], desc: 'How much light the shade keeps in every view, against the photo: 1 its own light-to-shade ratio, 0 none (the sky fill alone), more for lighter shadows (read from recipes.light.meter.shadeFloor)' },
  'light.keyMax': { type: 'number', default: 2, min: 1, max: 3, step: 0.1, group: 'light', tier: 'expert', words: ['sun', 'key'], desc: 'The most the photo fit may raise the sun, times the fitted sun' },
  'ao.depthOnly': { type: 'enum', default: 'shared', options: ['shared', 'own', 'lean'], group: 'light', tier: 'expert', words: ['contact shade', 'speed'],
    desc: 'How the contact shade (GTAO) draws its depth: one shared depth shader (shared), every material\'s own (own, slowest to compile), or cut-outs left out (lean, fastest); AO_DEPTH_SCHEMA' },
  'ao.kind': { type: 'enum', default: 'screen', options: ['screen', 'three'], group: 'light', tier: 'expert', words: ['ambient occlusion', 'outline'], desc: 'The camera shade: screen (sky light only, contact shadows and bounce, no rims; screen-light.js) or three (three GTAO over the whole picture)' },
  // the screen light's own knobs (screen-light.js SCREEN_LIGHT_KNOBS), as ao.screen.<part>.<knob>
  'shadow.kind': { type: 'enum', default: 'cascades', options: ['cascades', 'box'], group: 'light', tier: 'expert', words: ['blocky shadows', 'shadow quality'], desc: 'The sun shadows: four soft cascades to 1 km (cascades.js) or one box ahead of the camera (before)' },
  ...Object.fromEntries(Object.entries(SHADOW_KNOBS).map(([k, d]) => ['shadow.cascades.' + k, d])),
  ...Object.fromEntries(Object.entries(SCREEN_LIGHT_KNOBS).flatMap(([part, K]) => Object.entries(K).map(([k, d]) => ['ao.screen.' + part + '.' + k, d]))),
};

/** the tone curve on luminance (createCamera's): identity under K = 0.6, a soft shoulder to 1 above; a channel past 1 scales the colour back and whitens it a little */
export function tone(c) {
  const e = c.map((v) => Math.max(0, v)), L = Math.max(1e-5, luma(e)), K = 0.6, Lt = L < K ? L : K + (1 - K) * (1 - Math.exp(-(L - K) / (1 - K)));
  // the highlight roll-off: near white the colour fades smoothly toward a grey of its own brightness, as film's shoulder does, so a saturated sun glow does not clip to one flat hue with a hard ring where a channel reaches white
  const h = 0.85 * smooth(0.55, 1, Lt);
  let t = e.map((v) => (v * Lt) / L).map((v) => v + (Lt - v) * h); const pk = Math.max(1, ...t); const w = clamp((pk - 1) * 0.25); t = t.map((v) => v / pk + (1 - v / pk) * w); return t;
}
/** the camera chain in JS, linear scene colour -> display sRGB: exposure, the tone curve, sRGB, then the grade (as createCamera's shader) */
export function chain(c, g = {}) {
  const e = c.map((v) => v * (g.exposure ?? 1) * 2 ** (g.ev ?? 0)), f = localFactorJS(luma(e.map((v) => Math.max(0, v))), g.local);   // local exposure on an even area
  return gradeJS(tone(e.map((v) => v * f)).map((v) => clamp(srgb1(v))), g);
}
/** the display-space grade alone (sRGB in and out) */
export function gradeJS(c, g = {}) {
  const wb = g.wb ?? [1, 1, 1]; let x = c.map((v, i) => v * wb[i]);
  const k = g.contrast ?? 0; x = x.map((v) => { const t = clamp(v); return k >= 0 ? t + (t * t * (3 - 2 * t) - t) * k : 0.5 + (t - 0.5) * (1 + k); });
  const l = luma(x), yg = smooth(0.02, 0.15, Math.min(x[0], x[1]) - x[2]), s = 1 + (g.saturation ?? 0) + (g.yellowGreen ?? 0) * yg; x = x.map((v) => l + (v - l) * s);
  const lift = g.lift ?? 0; x = x.map((v) => clamp(v * (1 - lift) + lift));
  if (g.curve?.k > 0) x = x.map((v) => clamp(v + (curveJS(v, g.curve) - v) * g.curve.k));   // the photo's percentile curve, per channel (monotone in each, so throughChain still inverts it)
  return x;
}

/*
 * The tone curve through the photo's percentiles: a monotone
 * cubic (Fritsch-Carlson) on display luminance through knots at the render's p02, p10, p50, p90, p98 (measured with the curve off) to the photo's, with (0, 0) and (1, 1) at the ends; each
 * segment's slope held to 0.5..2 so no band crushes or bands (Athenaion's 0.35..2.8 per channel doubled the chroma of the mid tones in the software check). from, to: { p02, p10, p50, p90, p98 } (pictureStats). -> { x, y, m (seven each), k } for createCamera's setCurve
 */
export function percentileCurve(from, to, { strength = 1 } = {}) {
  const P = ['p02', 'p10', 'p50', 'p90', 'p98']; if (!from || !to || P.some((p) => from[p] == null || to[p] == null)) return null;
  const x = [0], y = [0];
  for (const p of P) { const xi = Math.min(0.995, Math.max(x.at(-1) + 0.01, from[p])), dx = xi - x.at(-1);
    // the top knot (p98) rides the straight line from p90 to white: a land band's brightest few per cent are not the frame's
    const want = p === 'p98' ? y.at(-1) + (xi - x.at(-1)) * (1 - y.at(-1)) / Math.max(0.01, 1 - x.at(-1)) : to[p];
    x.push(xi); y.push(Math.min(0.998, y.at(-1) + dx * clamp((want - y.at(-1)) / dx, 0.5, 2))); }
  x.push(1); y.push(Math.max(y.at(-1) + 0.002, Math.min(1, y.at(-1) + (1 - x.at(-2)) * 2.8)));
  const d = x.slice(1).map((v, i) => (y[i + 1] - y[i]) / (v - x[i])), m = x.map((_, i) => (i === 0 ? d[0] : i === x.length - 1 ? d.at(-1) : d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2));
  for (let i = 0; i < d.length; i++) { if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; } const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b; if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; } }
  const R4 = (v) => Math.round(v * 10000) / 10000;
  return { x: x.map(R4), y: y.map(R4), m: m.map(R4), k: strength };
}
/** the curve at luminance l (the shader's own maths) */
export function curveJS(l, C) {
  const { x, y, m } = C; if (l <= 0) return 0; if (l >= 1) return 1;
  let i = 0; while (i < x.length - 2 && l >= x[i + 1]) i++;
  const h = Math.max(1e-4, x[i + 1] - x[i]), t = clamp((l - x[i]) / h), t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * y[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * y[i + 1] + (t3 - t2) * h * m[i + 1];
}
/** the linear colour that comes out of the chain as the display colour target (sRGB 0..1): fixed-point on the whole chain (it is monotonic per channel near the answer) */
export function throughChain(target, g = {}) {
  let x = target.map(lin1); for (let i = 0; i < 40; i++) { const y = chain(x, g); x = x.map((v, k) => clamp(v * Math.pow(Math.max(1e-3, target[k]) / Math.max(1e-3, y[k]), 1.2), 1e-4, 8)); }
  return x;
}

/** aerial perspective by wavelength (see the header): returns the uniforms createHeightFog returns (dens, fall, flat, fogC, sunC, glow, sun) plus tilt (0 grey haze .. 1 Rayleigh's spread) */
export function createSpectralAir({ THREE, TSL, scene, haze: H, sunDir, flat = 0.4, tilt = 0.6, skyAt = null, skyK = 1 }) {
  const { uniform, float, vec3, vec4, mix, clamp: cl, exp, dot, length, pow, abs, select, normalize, positionWorld, cameraPosition, output } = TSL;
  const S = (c) => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);
  const U = { flat: uniform(flat), dens: uniform(H.density), fall: uniform(H.falloff), fogC: uniform(S(H.colour)), sunC: uniform(S(H.sunColour)), glow: uniform(H.sunGlow ?? 0.5), sun: uniform(sunDir.clone()), tilt: uniform(tilt), skyK: uniform(skyAt ? skyK : 0) };
  const wp = positionWorld, dv = wp.sub(cameraPosition), d = length(dv).max(0.001).toVar(), rd = dv.div(d), y0 = cameraPosition.y.max(0), y1 = wp.y.max(0), x = y1.sub(y0).mul(U.fall).toVar();
  const f = select(abs(x).lessThan(0.002), float(1), float(1).sub(exp(x.negate())).div(x)).min(40);
  const od = U.dens.mul(d).mul(exp(y0.mul(U.fall).negate()).mul(f).add(U.flat)).toVar();
  const spread = mix(vec3(1), vec3(RAY[0] / RAY[1], 1, RAY[2] / RAY[1]).pow(0.5), U.tilt);   // the haze's own share is grey (aerosol); half the Rayleigh spread
  const T = exp(spread.mul(od).negate()).toVar();
  const sg = pow(cl(dot(rd, U.sun), 0, 1), 6), air0 = mix(vec3(U.fogC), vec3(U.sunC), sg.mul(U.glow));
  // the in-scatter is the sky's own colour in the view direction (skyAt: the physical dome's clear sky, a look up at least 0.015 so the land below the horizon takes the horizon's), so the far land meets the sky behind it, the air glows toward the sun and the ridges layer; skyK 0 is the fitted two-colour air as before
  const air = skyAt ? mix(air0, skyAt(normalize(vec3(rd.x, rd.y.max(0.015), rd.z))), U.skyK) : air0;
  scene.fogNode = vec4(output.rgb.mul(T).add(air.mul(float(1).sub(T))), output.a);
  /** the airlight's colours (display sRGB, as a fit gives them) through a camera's chain, so the far land meets the sky the camera shows */
  U.calibrate = (colour, sunColour, g = {}) => { U.fogC.value.setRGB(...throughChain(colour, g)); U.sunC.value.setRGB(...throughChain(sunColour, g)); };
  return U;
}

/** the camera (see the header). ao: { radius, strength, thickness } or false; bloom: { strength, radius, threshold } or false; grade: { exposure, wb, contrast, saturation, yellowGreen, lift } */
/** three's GTAO and bloom nodes, loaded once (createCamera builds in the same task, so a render hook can make one) */
export const loadCameraNodes = async () => {
  const [G, B] = await Promise.all([import('three/addons/tsl/display/GTAONode.js'), import('three/addons/tsl/display/BloomNode.js')]);
  // the sun's rays' three parts (createCamera rays); a build without them leaves the rays off
  const R = await Promise.all([import('three/addons/tsl/display/GodraysNode.js'), import('three/addons/tsl/display/BilateralBlurNode.js'), import('three/addons/tsl/display/depthAwareBlend.js')]).catch(() => null);
  return { ao: G.ao, bloom: B.bloom, ...(R ? { godrays: R[0].godrays, bilateralBlur: R[1].bilateralBlur, depthAwareBlend: R[2].depthAwareBlend } : {}) };
};
/*
 * the sun's rays' amount at a pixel (0 none .. maxDensity), read from the blurred godrays texture with three's depthAwareBlend push away from depth edges (8 Poisson taps:
 * the rays of the near side never bleed over a far crest).
 * depthAwareBlend MIXES the colour toward its blend colour by this amount, so a black or dim ray colour (raysC, the key x 0.18 looking into a low sun, black looking away)
 * pulled every pixel the air lit toward black and the shafts' shadows drew as streaks. The rays are light: createCamera adds raysC x this amount to the colour instead.
 */
function raysAt(TSL, raysTex, depthNode, camera, sizeOf) {
  const { Fn, Loop, If, abs, float, vec2, ivec2, uv, textureSize, perspectiveDepthToViewZ, viewZToOrthographicDepth, reference, array } = TSL;
  return Fn(() => {
    const uvN = uv(), near = reference('near', 'float', camera), far = reference('far', 'float', camera);
    const lin = (d) => viewZToOrthographicDepth(perspectiveDepthToViewZ(d, near, far), near, far);
    const dC = lin(depthNode.sample(uvN)).toVar(), push = vec2(0).toVar(), n = float(0).toVar(), res = vec2(ivec2(textureSize(sizeOf))).toVar();
    const disk = array([vec2(0.493393, 0.394269), vec2(0.798547, 0.885922), vec2(0.259143, 0.650754), vec2(0.605322, 0.023588), vec2(-0.574681, 0.137452), vec2(-0.430397, -0.638423), vec2(-0.849487, -0.366258), vec2(0.170621, -0.569941)]);
    Loop(8, ({ i }) => { const o = disk.element(i).mul(2); If(abs(lin(depthNode.sample(uvN.add(o.div(res)))).sub(dC)).lessThan(dC.mul(0.05)), () => { push.addAssign(o); n.addAssign(1); }); });
    const p = push.div(n.max(1)).toVar();
    return raysTex.sample(uvN.add(p.length().greaterThan(0).select(p.normalize().mul(2).div(res), vec2(0)))).r;
  })();
}

/*
 * the AO depth pass's knob: how GTAO's half-size depth is drawn. 'shared' (the default): one depth shader for every solid material, cut-outs and anything drawn differently
 * keep their own; 'own': every material's own full shader; 'lean': as shared, and cut-outs left out of the AO depth (no
 * contact shade from leaf cards, tree cards or shells; the fewest pipelines). true reads as 'shared', false as 'own' (the earlier switch).
 */
export const AO_DEPTH_SCHEMA = {
  'ao.depthOnly': { type: 'enum', default: 'shared', options: ['shared', 'own', 'lean'], group: 'light',
    desc: 'how the contact shade (GTAO) draws its depth: one shared depth shader with cut-outs keeping their own (shared), every material\'s own shader (own, slowest to compile), or cut-outs left out (lean, fastest)' },
};
const depthMode = (v) => v === false ? 'own' : v === true || v == null ? 'shared' : AO_DEPTH_SCHEMA['ao.depthOnly'].options.includes(v) ? v : 'shared';

// one hook per renderer (the depth passes of every camera share it): DO_ACTIVE is the depth-only pass drawing right now, read by the render list as it fills (below); DO_CUT the
// materials whose own fragment shader discards (a cut-out by a Discard() in a node, which no material flag shows), learnt from the shader three built for them
const DO_HOOK = Symbol.for('lens.depthOnly.hook'), DO_CUT = new WeakSet(), DO_SEEN = new WeakMap(), DO_SOLID = new WeakSet();   /* DO_SOLID: materials whose own built shader was read and holds no discard */
let DO_ACTIVE = null;
function hookRenderer(renderer, scene, camera) {
  if (renderer[DO_HOOK]) return; renderer[DO_HOOK] = true;
  // the render list: an object enters it as the scene is walked, before any is drawn, so each is sorted the moment it would draw (crowds and far cards that page in late included). sorted every 90 passes instead, what arrived between sorts drew with the shared shader whatever it was (a far card's own depth, a card's cut-out, a shell's Discard): a dark outline on the far ridge and dark speckle along the cypress edges
  const list = renderer._renderLists?.get?.(scene, camera, renderer.lighting), proto = list && Object.getPrototypeOf(list);
  if (proto?.push && !proto[DO_HOOK]) { proto[DO_HOOK] = true;
    for (const k of ['push', 'unshift']) { const f = proto[k]; proto[k] = function (object, geometry, material, ...rest) {
      const A = DO_ACTIVE; if (A && A.scene.overrideMaterial === A.over && !A.admit(object, material)) return; return f.call(this, object, geometry, material, ...rest); }; } }
  // the node builder's state per draw: its WGSL read once per state for a discard
  const nm = renderer._nodes;
  if (nm?.getForRender && !nm[DO_HOOK]) { nm[DO_HOOK] = true; const g = nm.getForRender.bind(nm);
    const see = (ro, s) => { if (s && typeof s === 'object' && ro?.material) { let d = DO_SEEN.get(s); if (d === undefined) { d = typeof s.fragmentShader === 'string' && /\bdiscard\b/.test(s.fragmentShader); DO_SEEN.set(s, d); } if (d) DO_CUT.add(ro.material); else if (typeof s.fragmentShader === 'string') DO_SOLID.add(ro.material); } return s; };
    nm.getForRender = function (ro, useAsync) { const r = g(ro, useAsync); return r && typeof r.then === 'function' ? r.then((s) => see(ro, s)) : see(ro, r); }; }
}

/*
 * A pass that only needs depth, drawn with one depth shader. GTAO's depth pass drew every material's own shader, a second
 * full copy of each with the light's code in it. During that pass scene.overrideMaterial
 * is a bare double-sided depth material (three keeps each material's own positionNode, so blown grass and instanced trees stand where they draw). What would draw differently keeps its
 * own shader there: cut-outs (alphaTest, an alpha map, a mask or alphaTest node, alpha to coverage, or a Discard() its own shader holds), a vertexNode or depthNode of its own (the far
 * card drawn behind all land), back faces only, transparent, and lines, points and sprites. What writes no depth is left out of the pass (it never reached the depth before either).
 * each object is sorted as it enters the render list (hookRenderer), not every 90 passes. { mode } is the knob AO_DEPTH_SCHEMA (shared | own | lean). -> the override material;
 * over.userData.on (false: every material's own shader, the checks' A/B), .mode, .stats ({ shared, own, cut, skipped } draws of the last pass)
 */
export function depthOnlyPass(THREE, TSL, dp, scene, { mode = 'shared' } = {}) {
  // ONE depth override per scene (scene.userData.__lensDepthOver): the sky occlusion's height pass (sky-occlusion.js) draws with the same material, so a wind variant's depth shader compiles once, not once for the AO depth and again for the heights
  const had = scene.userData.__lensDepthOver, over = had ?? new THREE.MeshBasicNodeMaterial();
  if (!had) { over.name = 'light-depth'; over.fog = false; over.side = THREE.DoubleSide; over.colorNode = TSL.vec4(0, 0, 0, 1); scene.userData.__lensDepthOver = over; }
  // a material that keeps its own shader: allowOverride reads false during this pass only (a shadow map drawn inside the pass still takes its own override)
  const ownIn = new WeakSet(), keepOwn = (m) => { if (ownIn.has(m)) return; ownIn.add(m); let v = m.allowOverride ?? true;
    Object.defineProperty(m, 'allowOverride', { configurable: true, get() { return v && scene.overrideMaterial !== over; }, set(x) { v = x; } }); };
  const isCut = (m) => m.alphaTest > 0 || !!m.alphaMap || !!m.maskNode || !!m.alphaTestNode || !!m.alphaToCoverage || DO_CUT.has(m);
  const drawsOwn = (m) => !!m.vertexNode || !!m.depthNode || m.side === THREE.BackSide || m.transparent;
  if (!had) { over.userData.on = true; over.userData.mode = depthMode(mode); }
  let st = { shared: 0, own: 0, cut: 0, skipped: 0 }; over.userData.stats = st;
  const active = { scene, over, lean: false, admit(o, m) {
    if (!m || m.depthWrite === false) { st.skipped++; return false; }
    /*
 * a see-through material that reads the frame behind it (backdropNode: the two-pass Glass) stays out of the AO depth. Drawn here on its own
 * shader it copied the frame a second time per pass (4 copies a Glass form, not 2), and the AO behind clear glass should be the scene's, not the glass's
 */
    if (m.backdropNode && !over.userData.frameReadersIn) { st.skipped++; return false; }   /* over.userData.frameReadersIn = true: the old way, for a comparison */
    const cut = isCut(m);
    if (cut && (active.lean || over.userData.mode === 'lean')) { st.skipped++; return false; }
    if (cut || drawsOwn(m) || !o.isMesh) { keepOwn(m); cut ? st.cut++ : st.own++; return true; }
    if (ownIn.has(m)) { st.own++; return true; }   // kept earlier (a flag since cleared stays on its own shader: safe)
    // the ink line along Tuscany's far ridge in one load of two): a material whose own shader has not been read yet may be a Discard() cut-out (a far card, a tree card); drawn solid in the AO depth it rims its silhouette dark, and a page that draws on demand can keep that frame. Until the main pass has built it and its shader was read (DO_SOLID or DO_CUT), it is left out of the AO depth: no contact shade for a frame or two instead of an ink line, the same on every load
    if (!DO_SOLID.has(m)) { st.unknown = (st.unknown ?? 0) + 1; return false; }
    st.shared++; return true; } };
  // any draw can take the same override, a pre-pass rendered by hand included: over.userData.wrap(renderer, camera, draw)
  over.userData.wrap = (r, cam, draw, { lean = false } = {}) => {   /* { lean: true } leaves the cut-outs out of this one draw (each own shader is a pipeline), whatever the shared mode */
    if (!over.userData.on || over.userData.mode === 'own') return draw();
    hookRenderer(r, scene, cam); st = { shared: 0, own: 0, cut: 0, skipped: 0 };
    const o0 = scene.overrideMaterial, a0 = DO_ACTIVE, l0 = active.lean; scene.overrideMaterial = over; DO_ACTIVE = active; active.lean = !!lean;
    try { return draw(); } finally { scene.overrideMaterial = o0; DO_ACTIVE = a0; active.lean = l0; over.userData.stats = st; }
  };
  if (!dp) return over;
  const ub = dp.updateBefore.bind(dp);
  dp.updateBefore = function (frame) {
    if (!over.userData.on || over.userData.mode === 'own') return ub(frame);
    const r = frame?.renderer; if (r) hookRenderer(r, scene, frame.camera ?? dp.camera);
    st = { shared: 0, own: 0, cut: 0, skipped: 0 };
    const o0 = scene.overrideMaterial, a0 = DO_ACTIVE; scene.overrideMaterial = over; DO_ACTIVE = active;
    try { return ub(frame); } finally { scene.overrideMaterial = o0; DO_ACTIVE = a0; over.userData.stats = st; }
  };
  return over;
}

export function createCamera({ THREE, TSL, renderer, scene, camera, nodes, ao = {}, bloom = {}, grade = {}, skyAO = null, rays = null }) {
  const { pass, vec3, vec4, float, mix, uniform, smoothstep, min, max, select, luminance, renderOutput, clamp: cl, exp, exp2, log2 } = TSL;
  const pipe = new THREE.RenderPipeline(renderer); pipe.outputColorTransform = false;
  const sp = pass(scene, camera), col = sp.getTextureNode('output');   // (sp.contextNode: the materials' occlusion, below; PassNode merges it with renderer.contextNode, the clouds' shadows)
  // ao.kind 'screen' (the default) is screen-light.js: GTAO on the sky's and ambient light only (never the sun, never a rim round a silhouette), contact shadows on the sun, one bounce of light into the shade; 'three' is three's GTAO over the whole picture after the frame. globalThis.__lensAoKind overrides for a check
  const screen = !!ao && (globalThis.__lensAoKind ?? ao.kind ?? 'screen') === 'screen';   /* the screen light is the default again; 'three' by knob */
  const dp = ao && !screen ? pass(scene, camera, { samples: 0 }) : null; if (dp) dp.setResolutionScale(ao.scale ?? 0.5);   // GTAO needs a single-sampled depth
  // drawn with one depth shader, not a second copy of every material; the knob ao.depthOnly (AO_DEPTH_SCHEMA: shared | own | lean; globalThis.__lensAoDepth overrides it for a check)
  const depthOver = ao ? depthOnlyPass(THREE, TSL, dp, scene, { mode: depthMode(globalThis.__lensAoDepth ?? ao.depthOnly) }) : null;
  let sunL = rays?.sun ?? rays?.light ?? null; if (!sunL) scene.traverse((o) => { if (!sunL && o.isDirectionalLight && o.castShadow) sunL = o; });
  /*
 * the main pass also writes each material's own emission, so the bounce lights the rock round glowing coral, fronds, tips and cave carpets
 * by its own knob (bounce.glow) and the light thrown off lit surfaces stays as it was
 */
  if (screen) sp.setMRT(TSL.mrt({ output: TSL.output, emissive: TSL.emissive }));
  const SL = screen ? createScreenLight({ THREE, TSL, renderer, scene, camera, sun: sunL, over: depthOver, history: sp.getTexture('output'), emission: sp.getTexture('emissive'), knobs: ao.screen ?? {} }) : null;
  const contactHook = SL && sunL ? cloudShadowContext(renderer, sunL, SL.contactNode) : null;   /* carpet-blink audit: made once with the camera (the photo light, behind its veil); its strength is a uniform after, so no later re-key */
  const depth = dp ? dp.getTextureNode('depth') : null;
  const U = { exposure: uniform(grade.exposure ?? 1), wb: uniform(new THREE.Vector3(...(grade.wb ?? [1, 1, 1]))), contrast: uniform(grade.contrast ?? 0), saturation: uniform(grade.saturation ?? 0),
    yellowGreen: uniform(grade.yellowGreen ?? 0), lift: uniform(grade.lift ?? 0), ao: uniform(ao ? ao.strength ?? 0.8 : 0),
    cx: [0, 1, 2, 3, 4, 5, 6].map((i) => uniform(i / 6)), cy: [0, 1, 2, 3, 4, 5, 6].map((i) => uniform(i / 6)), cm: [0, 1, 2, 3, 4, 5, 6].map(() => uniform(1)), curveK: uniform(0),
    leK: uniform(grade.local?.k ?? 0), lePivot: uniform(grade.local?.pivot ?? 0.18) };
  // the camera's stops and its white kept in JS beside the uniforms: U.exposure = the fitted exposure x 2^ev (the manual EV knob, LIGHT_SCHEMA grade.ev); a grade with a kelvin draws wbOfKelvin(kelvin, tint) as its gains (the white balance as a camera white, never a material tint)
  const CW = { exposure: grade.exposure ?? 1, ev: grade.ev ?? 0, kelvin: grade.kelvin ?? null, tint: grade.tint ?? 0 };
  U.exposure.value = CW.exposure * 2 ** CW.ev; if (CW.kelvin != null) U.wb.value.set(...wbOfKelvin(CW.kelvin, CW.tint));
  let curve = null, lightX = null;   // lightX: the light's own fitted terms (the fill's tint) kept with the grade, so a saved grade brings them back (cam.onLight applies them)
  let aoNode = null, aoPost = null;
  // skyAO (sky-occlusion.js: the sky hidden by the land and the canopy at metres to tens of metres, where the screen's GTAO sees a metre or two) darkens the sky's fill alone, inside the materials (three's builtinAOContext: the indirect diffuse), never the sun, so a crest in the sun keeps its full light and the folds, the ground under a tree and the foot of a wall go deep. the indirect light never falls under U.shadeFloor (an irradiance, linear rgb), fitted to the photo's light-to-shade ratio (rig.js step: floor = the key on flat ground / (photo lit / shade - 1) x shade.floor), and divided by the AO so the floor survives the occlusion that three multiplies in after; 0 is none. cam.setShadeFloor([r, g, b]) | null getGI's result is ADDED to the indirect light (three's IrradianceNode), and the AO multiplies all of it after: so the extra is what lifts the hemisphere's own irradiance at this normal (U.hemiSky, U.hemiGround: colour x intensity, three's hemisphere formula) times the AO up to the floor, divided by the AO: three's unlit materials (MeshBasic: the grove engine's trees, painted backdrops, cards) take the AO context as well, on their WHOLE colour (BasicLightingModel multiplies the indirect diffuse, which is their colour, by the AO): the sky occlusion under and inside a canopy is near 0, so every self-lit crown drew black. They light themselves (their own sky, sun and occlusion), so the AO and the bounce leave them alone
  const ownLight = (m) => m.transparent === true || m.isMeshBasicMaterial === true || m.isMeshBasicNodeMaterial === true;
  // a lit material that brings its own occlusion (material.userData.aoOwn: the grove's crowns, their sky occlusion from their own density) keeps it instead of the screen's and the
  // sky occlusion's (the top-down sky occlusion reads a crown's inside as ground under a canopy: near 0), and still takes the bounce and the shade floor
  const ownAO = (m) => ownLight(m) || m.userData?.aoOwn === true;
  const aoOnLit = (a) => TSL.context({ getAO: (input, { material }) => (ownAO(material) ? input : input !== null ? input.mul(a) : a) });
  U.shadeFloor = uniform(new THREE.Color(0, 0, 0)); U.hemiSky = uniform(new THREE.Color(0, 0, 0)); U.hemiGround = uniform(new THREE.Color(0, 0, 0));
  if (SL) { const ao0 = (skyAO ? SL.aoNode.mul(skyAO) : SL.aoNode).max(1e-3), gi0 = SL.giNode;
    const hemiE = mix(vec3(U.hemiGround), vec3(U.hemiSky), TSL.normalWorld.y.mul(0.5).add(0.5));
    const lift = max(vec3(U.shadeFloor).sub(hemiE.mul(ao0)).sub(gi0), vec3(0));
    sp.contextNode = TSL.context({
      getAO: (input, { material }) => (ownAO(material) ? input : input !== null ? input.mul(ao0) : ao0),
      getGI: (input, { material }) => { if (ownLight(material)) return input; if (material.userData?.aoOwn === true) { const g = gi0.add(max(vec3(U.shadeFloor).sub(hemiE), vec3(0))); return input !== null ? input.add(g) : g; } const g = gi0.add(lift).div(ao0); return input !== null ? input.add(g) : g; },
    }); }   // the screen's AO and bounce inside the materials, on the indirect light only
  else if (ao) { aoNode = nodes.ao(depth, null, camera); aoNode.resolutionScale = ao.scale ?? 0.5; aoNode.radius.value = ao.radius ?? 1.6; aoNode.thickness.value = ao.thickness ?? 1.5; aoNode.distanceFallOff.value = ao.falloff ?? 1;
    // GTAO's radius is a metre or two, under a texel of its half-size depth past a few hundred metres, where the depth's precision draws streaks instead of contact shade. It fades out by distance (aoFade: full to [0], none past [1] metres), so far land never takes it
    U.aoFade = uniform(new THREE.Vector2(...(ao.fade ?? [150, 500])));
    if (ao.post !== false) { const a = select(isSkyDepth(TSL, depth.r, 1e-5, renderer), float(1), aoNode.getTextureNode().r), cn = TSL.reference('near', 'float', camera), cf = TSL.reference('far', 'float', camera);
      const dist = TSL.perspectiveDepthToViewZ(depth.r, cn, cf).negate(); aoPost = mix(float(1), a, U.ao.mul(float(1).sub(smoothstep(U.aoFade.x, U.aoFade.y, dist)))); }
    else { const a = mix(float(1), aoNode.getTextureNode().sample(TSL.screenUV).r, U.ao); sp.contextNode = aoOnLit(skyAO ? a.mul(skyAO) : a); } }
  if (!SL && skyAO && !(ao && ao.post === false)) sp.contextNode = aoOnLit(skyAO);
  // local exposure: the base (edge-aware, large scale; of the colour before the exposure) pulled toward the pivot by leK, at most two stops either way; leK 0 runs no pass
  /* the eye adapts (eye-adapt.js): its meter reads the scene pass's own colour; its factor, exactly 1 while adapt is 0, joins the exposure. cam.eye.set(adapt) */
  const eye = createEyeAdapt({ THREE, TSL, renderer, camera }).setSource(sp.getTexture('output')), eyeF = eye.factor;
  const leBase = localExposure({ THREE, TSL, input: col, pixelLog: log2(luminance(col.rgb.max(0)).max(1e-5)), k: U.leK });
  // the sun's rays: three's GodraysNode through the key's shadow map, blurred edge-aware and laid over the scene by depth, before the exposure. It can only be built once the key's shadow map exists (one frame drawn), so the chain below is built twice: now without, and on the first frame the map is there with (render()). rays: { light, strength } and nodes from loadCameraNodes (godrays, bilateralBlur, depthAwareBlend); cam.uniforms.raysC is their colour and strength (rig.js sets it by how far the camera looks into a low sun; black costs the pass all the same)
  U.raysC = uniform(new THREE.Color(0, 0, 0));
  let bl = null, raysNode = null, raysBlur = null;
  const build = (base) => {
  let c = base.rgb; if (aoPost) c = c.mul(aoPost);
  c = c.mul(U.exposure).mul(eyeF);
  c = c.mul(select(U.leK.abs().greaterThan(1e-4), exp2(cl(log2(U.lePivot).sub(leBase.add(log2(U.exposure.mul(eyeF)))).mul(U.leK), -2, 2)), float(1)));
  const b0 = bl ? { s: bl.strength.value, r: bl.radius.value, t: bl.threshold.value } : null; bl?.dispose?.(); bl = null;
  /* the bloom's threshold follows the adapted exposure (a lit room never blooms grey); eyeF is exactly 1 while the eye is off */
  if (bloom) { bl = nodes.bloom(vec4(c.div(eyeF), 1), b0?.s ?? bloom.strength ?? 0.12, b0?.r ?? bloom.radius ?? 0.5, b0?.t ?? bloom.threshold ?? 1); c = c.add(bl.rgb.mul(eyeF)); }   // bloom after the exposure: only what the camera sees past white glows
  // the tone curve on luminance (tone() is the same in JS)
  const e = c.max(0).toVar(), Lm = luminance(e).max(1e-5).toVar();
  const Lt = select(Lm.lessThan(0.6), Lm, float(0.6).add(float(0.4).mul(float(1).sub(exp(Lm.sub(0.6).div(-0.4))))));
  const t1 = e.mul(Lt.div(Lm)), t0 = mix(t1, vec3(1, 1, 1).mul(Lt), smoothstep(0.55, 1, Lt).mul(0.85)).toVar(), pk = max(t0.r, max(t0.g, t0.b)).max(1).toVar(), tn = t0.div(pk);
  c = renderOutput(vec4(mix(tn, vec3(1), cl(pk.sub(1).mul(0.25), 0, 1)), 1), THREE.NoToneMapping, THREE.SRGBColorSpace).rgb;
  // the grade, display space (gradeJS is the same in JS)
  let x = cl(c.mul(U.wb), 0, 1).toVar();
  const s3 = x.mul(x).mul(vec3(3).sub(x.mul(2)));
  x = select(U.contrast.greaterThanEqual(0), x.add(s3.sub(x).mul(U.contrast)), x.sub(0.5).mul(U.contrast.add(1)).add(0.5)).toVar();
  const l = luminance(x), yg = smoothstep(0.02, 0.15, min(x.r, x.g).sub(x.b)), s = float(1).add(U.saturation).add(U.yellowGreen.mul(yg));
  x = vec3(l).add(x.sub(l).mul(s));
  x = cl(x.mul(float(1).sub(U.lift)).add(U.lift), 0, 1).toVar();
  // the photo's percentile curve (percentileCurve; curveJS is the same in JS), per channel: six Hermite segments, the one the value falls in kept. On luminance (a ratio on the colour) it pushed saturated land past white per channel and the sky's calibration through the chain went wrong (the software check: the lane all orange)
  { let v = x;
    for (let i = 0; i < 6; i++) { const x0 = U.cx[i], h = U.cx[i + 1].sub(x0).max(1e-4), t = cl(x.sub(x0).div(h), 0, 1), t2 = t.mul(t), t3 = t2.mul(t);
      const hv = t3.mul(2).sub(t2.mul(3)).add(1).mul(U.cy[i]).add(t3.sub(t2.mul(2)).add(t).mul(h).mul(U.cm[i])).add(t2.mul(3).sub(t3.mul(2)).mul(U.cy[i + 1])).add(t3.sub(t2).mul(h).mul(U.cm[i + 1]));
      v = i === 0 ? hv : mix(v, hv, cl(x.sub(x0).mul(1e6).add(1), 0, 1)); }   // an arithmetic mask per channel: 1 from this knot up
    x = cl(mix(x, v, U.curveK), 0, 1); }
  pipe.outputNode = vec4(x, 1); pipe.needsUpdate = true;
  };
  build(col);
  const raysWanted = !!(rays?.light && nodes.godrays && nodes.bilateralBlur && nodes.depthAwareBlend);
  const addRays = () => {
    const depth0 = sp.getTextureNode('depth'); raysNode = nodes.godrays(depth0, camera, rays.light); raysNode.density.value = rays.density ?? 0.6; raysNode.maxDensity.value = rays.maxDensity ?? 0.45; raysNode.raymarchSteps.value = rays.steps ?? 48;
    raysBlur = nodes.bilateralBlur(raysNode.getTextureNode()); const blurred = raysBlur.getTextureNode ? raysBlur.getTextureNode() : raysBlur;
    build(col.add(vec4(U.raysC.mul(raysAt(TSL, blurred, depth0, camera, col)), 0)));
  };
  const cam = {
    pipe, uniforms: U, aoNode, screen: SL, get bloomNode() { return bl; }, get raysNode() { return raysNode; }, depthOnly: depthOver ? { get on() { return depthOver.userData.on; }, set on(v) { depthOver.userData.on = !!v; }, get mode() { return depthOver.userData.mode; }, set mode(v) { depthOver.userData.mode = depthMode(v); }, get stats() { return { ...depthOver.userData.stats }; } } : null,
    get grade() { return { exposure: CW.exposure, ...(CW.ev ? { ev: CW.ev } : {}), ...(CW.kelvin != null ? { kelvin: CW.kelvin, tint: CW.tint } : {}), wb: [U.wb.value.x, U.wb.value.y, U.wb.value.z], contrast: U.contrast.value, saturation: U.saturation.value, yellowGreen: U.yellowGreen.value, lift: U.lift.value, ...(curve ? { curve } : {}), ...(U.leK.value !== 0 ? { local: { k: U.leK.value, pivot: U.lePivot.value } } : {}), ...(lightX ? { light: lightX } : {}) }; },
    onLight: null,
    localNode: leBase,
    /* the photo's percentile curve (percentileCurve's { x, y, m, k }) or null (off) */
    setCurve(C) { curve = C?.x?.length === 7 ? C : null; U.curveK.value = curve ? curve.k ?? 1 : 0; if (curve) for (let i = 0; i < 7; i++) { U.cx[i].value = curve.x[i]; U.cy[i].value = curve.y[i]; U.cm[i].value = curve.m[i]; } return cam; },
    setGrade(g) { for (const k of ['contrast', 'saturation', 'yellowGreen', 'lift']) if (g[k] != null) U[k].value = g[k];
      if (g.exposure != null) CW.exposure = g.exposure; if (g.ev != null) CW.ev = g.ev; U.exposure.value = CW.exposure * 2 ** CW.ev;
      if (g.kelvin != null) { CW.kelvin = g.kelvin; CW.tint = g.tint ?? CW.tint ?? 0; U.wb.value.set(...wbOfKelvin(CW.kelvin, CW.tint)); } else if (g.wb) { CW.kelvin = null; U.wb.value.set(...g.wb); }
      if (g.local) cam.setLocal(g.local); if (g.light) { lightX = JSON.parse(JSON.stringify(g.light)); cam.onLight?.(lightX); } return cam; },
    /* local exposure alone: { k, pivot } or null (off); k under 0 adds large-scale contrast (a render flatter than its photo), down to -0.3 */
    /* the shade floor (an irradiance, linear rgb) and the hemisphere it lifts (sky and ground colour x intensity); null clears it */
    setShadeFloor(F) { U.shadeFloor.value.setRGB(...(F?.floor ?? [0, 0, 0])); U.hemiSky.value.setRGB(...(F?.sky ?? [0, 0, 0])); U.hemiGround.value.setRGB(...(F?.ground ?? [0, 0, 0])); return cam; },
    setLocal(L) { U.leK.value = L?.k ? Math.max(-0.3, Math.min(0.6, L.k)) : 0; if (L?.pivot) U.lePivot.value = L.pivot; return cam; },
    /** the GPU time of a whole frame through the camera (before passes, the scene, AO, bloom, local exposure, the grade): the fastest of n frames a browser frame apart, waited, ms */
    async measure(n = 5) { const dev = renderer.backend?.device; if (!dev) return null; let best = Infinity;
      for (let i = 0; i < n; i++) { await new Promise((ok) => requestAnimationFrame(() => ok())); await dev.queue.onSubmittedWorkDone(); const t0 = performance.now(); cam.render(); await dev.queue.onSubmittedWorkDone(); best = Math.min(best, performance.now() - t0); }
      return Math.round(best * 100) / 100; },
    chain: (rgb) => chain(rgb, cam.grade),
    before: null,   // a pass that must run before the frame (the volume clouds)
    screen: SL,   // the screen-space light (screen-light.js): SL.set({ ao, contact, bounce, enabled }), SL.knobs, SL.ran
    render() { cam.before?.(); SL?.update(); if (raysWanted && !raysNode && rays.light.shadow?.map?.depthTexture) { try { addRays(); } catch (e) { console.warn('sun rays', e); rays.light = null; } } pipe.render(); eye.after(); },
    eye,
    dispose() { eye.dispose(); pipe.dispose?.(); SL?.dispose(); contactHook?.dispose(); aoNode?.dispose?.(); bl?.dispose?.(); leBase.dispose?.(); raysNode?.dispose?.(); raysBlur?.dispose?.(); },
  };
  return cam;
}

/** what a picture shows inside boxes ([x0, y0, x1, y1] shares): mean luma, its spread, saturation, warmth, the 3rd percentile (ImageData-like { data, width, height }, sRGB bytes) */
export function pictureStats(img, boxes) {
  const { data, width: w, height: h } = img, L = []; let n = 0, sat = 0, warm = 0, r = 0, g = 0, b = 0;
  for (const [x0, y0, x1, y1] of boxes) for (let y = Math.floor(y0 * h); y < Math.floor(y1 * h); y += 2) for (let x = Math.floor(x0 * w); x < Math.floor(x1 * w); x += 2) {
    const k = (y * w + x) * 4, R = data[k] / 255, G2 = data[k + 1] / 255, B2 = data[k + 2] / 255, mx = Math.max(R, G2, B2), mn = Math.min(R, G2, B2), l = luma([R, G2, B2]);
    L.push(l); sat += mx > 0.02 ? (mx - mn) / mx : 0; warm += R - B2; r += R; g += G2; b += B2; n++;
  }
  if (!n) return null;
  // the large-scale spread, the standard deviation in stops of the mean linear luminance of square blocks a 32nd of the width inside the boxes
  const bs = Math.max(2, Math.round(w / 32)), BL = [];
  for (const [x0, y0, x1, y1] of boxes) for (let by = Math.floor(y0 * h); by + bs <= Math.floor(y1 * h); by += bs) for (let bx = Math.floor(x0 * w); bx + bs <= Math.floor(x1 * w); bx += bs) {
    let s = 0, m = 0; for (let y = by; y < by + bs; y += 2) for (let x = bx; x < bx + bs; x += 2) { const k = (y * w + x) * 4; s += luma([lin1(data[k] / 255), lin1(data[k + 1] / 255), lin1(data[k + 2] / 255)]); m++; }
    BL.push(Math.log2(Math.max(1e-4, s / m)));
  }
  const bm = BL.reduce((a, v) => a + v, 0) / Math.max(1, BL.length), large = BL.length >= 4 ? Math.sqrt(BL.reduce((a, v) => a + (v - bm) ** 2, 0) / BL.length) : null;
  const LS = litShade(img, boxes);
  L.sort((p, q) => p - q); const meter = meterOf(L), mean = L.reduce((a, v) => a + v, 0) / n, sd = Math.sqrt(L.reduce((a, v) => a + (v - mean) ** 2, 0) / n);
  return { mean, meter, sd, sat: sat / n, warm: warm / n, p02: L[Math.floor(n * 0.02)], p03: L[Math.floor(n * 0.03)], p10: L[Math.floor(n * 0.1)], p25: L[Math.floor(n * 0.25)], p50: L[Math.floor(n * 0.5)], p90: L[Math.floor(n * 0.9)], p97: L[Math.floor(n * 0.97)], p98: L[Math.floor(n * 0.98)], rgb: [r / n, g / n, b / n], n, ...(large != null ? { large } : {}), ...(LS ?? {}) };
}

/*
 * The light and the shade of a picture inside boxes: the linear mean colour of its brightest quarter (lit) and its darkest quarter
 * (shade), by luminance, clipped pixels left out. lit.l / shade.l is the key against the fill (1 + key x cos / fill on one material); the shade's colour against the lit's cancels the
 * material, so it is the fill's tint against the key's (a cool sky in the shade, a warm sun on the crests). -> { lit: { l, rgb }, shade: { l, rgb } } or null
 */
export function litShade(img, boxes, { q = 0.25 } = {}) {
  const { data, width: w, height: h } = img, P = [];
  for (const [x0, y0, x1, y1] of boxes) for (let y = Math.floor(y0 * h); y < Math.floor(y1 * h); y += 2) for (let x = Math.floor(x0 * w); x < Math.floor(x1 * w); x += 2) {
    const k = (y * w + x) * 4; if (Math.max(data[k], data[k + 1], data[k + 2]) >= 251) continue;
    const c = [lin1(data[k] / 255), lin1(data[k + 1] / 255), lin1(data[k + 2] / 255)]; P.push([luma(c), c]);
  }
  if (P.length < 40) return null;
  P.sort((a, b) => a[0] - b[0]); const m = Math.max(1, Math.floor(P.length * q));
  const avg = (S) => { const s = [0, 0, 0]; for (const [, c] of S) { s[0] += c[0]; s[1] += c[1]; s[2] += c[2]; } const rgb = s.map((v) => v / S.length); return { l: luma(rgb), rgb }; };
  return { lit: avg(P.slice(-m)), shade: avg(P.slice(0, m)) };
}

/** one step of fitting the grade to the photo: the render's land against the photo's (pictureStats of the same boxes) -> the next grade. Held to sane ranges; a few steps settle it */
export function fitGradeStep(g, photo, render, opts = {}) {
  const o = { exposure: g.exposure ?? 1, wb: [...(g.wb ?? [1, 1, 1])], contrast: g.contrast ?? 0, saturation: g.saturation ?? 0, yellowGreen: g.yellowGreen ?? 0, lift: g.lift ?? 0, ...(g.ev ? { ev: g.ev } : {}) };
  if (!photo || !render) return o;
  // the exposure first (a camera meters before it grades): the green hills' start view has a deep tree shadow the photo lacks, so its land MEAN sat far under the photo's and the exposure ran to its cap (4) on every load, the lit ground drawn white. Now the land is METERED as a camera does (meterOf: the darkest 35 per cent and the brightest 5 dropped), and the lit land is a ceiling: no step may lift the render's 90th percentile past the photo's (x meter.highlights), nothing lit brighter than the photo shows it. The range is in stops (meter.evMin, meter.evMax: 0.3 to 4 as before). LIGHT_SCHEMA has the knobs.
  const evMin = opts.evMin ?? -1.75, evMax = opts.evMax ?? 2, hi = opts.highlights ?? 1, m = (s) => s.meter ?? s.mean;
  const k = m(photo) / Math.max(0.02, m(render)); let f = Math.pow(k, 2.2 * 0.85);
  // per band when both carry them (route-light.js landStats: the band under the horizon and the near ground): the band the render lights furthest past the photo's holds the exposure
  const p9 = (s) => s.hi ?? s.p90, bands = photo.hiBands && render.hiBands ? photo.hiBands.map((v, i) => (v != null && render.hiBands[i] != null ? (v * hi) / Math.max(0.02, render.hiBands[i]) : Infinity)) : null;
  const kh = bands ? Math.min(...bands) : p9(photo) != null && p9(render) != null ? (p9(photo) * hi) / Math.max(0.02, p9(render)) : Infinity, fh = Math.pow(kh, 2.2);
  const held = f > fh; if (held) f = fh;
  o.exposure = clamp(o.exposure * f, 2 ** evMin, 2 ** evMax); o.meter = { k: +k.toFixed(3), held, kh: Number.isFinite(kh) ? +kh.toFixed(3) : null };
  if (Math.abs(k - 1) > 0.12 && !(held && Math.abs(kh - 1) <= 0.06)) return o;
  o.contrast = clamp(o.contrast + (photo.sd / Math.max(0.01, render.sd) - 1) * 0.6, -0.3, 0.4);
  const ds = photo.sat / Math.max(0.02, render.sat) - 1; o.saturation = clamp(o.saturation + ds * 0.3, -0.3, 0.25);
  // the yellow-greens are lifted only while the photo's land leans further from blue toward green than the render's (a honey field), else eased off
  const sp = photo.rgb.reduce((a, v) => a + v, 0), sr = render.rgb.reduce((a, v) => a + v, 0), yg = (photo.rgb[1] - photo.rgb[2]) / Math.max(1e-3, sp) - (render.rgb[1] - render.rgb[2]) / Math.max(1e-3, sr);
  o.yellowGreen = clamp(o.yellowGreen + (yg > 0.005 ? ds * 0.2 : -0.04), 0, 0.2);
  // white balance: the land's mean colour balance against the photo's (each channel's share of the sum), gently; up to 10 per cent a channel (the canyon's blue sat at the old 5)
  o.wb = o.wb.map((v, i) => clamp(v * Math.pow((photo.rgb[i] / sp) / Math.max(1e-3, render.rgb[i] / sr), 0.3), 0.9, 1.1)); const wm = (o.wb[0] + o.wb[1] + o.wb[2]) / 3; o.wb = o.wb.map((v) => v / wm);
  // the balance is a camera white, kelvin and tint, the nearest to the channels' move (two numbers a person can read and set; greys stay grey)
  if (opts.kelvin !== false) { const cw = kelvinOfWb(o.wb); o.kelvin = cw.kelvin; o.tint = cw.tint; o.wb = cw.wb; }
  o.lift = clamp(o.lift + (photo.p03 - render.p03) * 0.5, 0, 0.08);
  return o;
}
