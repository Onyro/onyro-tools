// view-light.js: THE VIEW LIGHT every surface can carry. A rim in the surface's own hue, richer than the surface, its hue turning with the angle (a three-cosine film, no spectrum loop), broken up by the close detail's relief where a host has it. No fetch, about 1 KB. It is LIGHT, not paint: Before. VIEW_SCHEMA, VIEW_DEFAULTS, viewKnobs(K, def), viewUniforms(TSL, K, def) -> { U, set } viewRim (how much), viewFilm (how far the hue turns), viewRimWidth viewLight(TSL, THREE, albedo, { U, h, normal, sunK, skyK }) -> vec3 to add to the emissive h the close detail's height (optional), normal a view-space normal (default the shading normal), sunK and skyK how much of the sun and the sky reaches this spot (nodes 0 to 1: a room 0 and little, a crown's own shade; the emissive slot has no shadow map to read, so a host says what it knows)
import { frameLights, sunIn } from '../materials/blocks/skin.js';
import { viewLayerOn } from './breakup.js';
import { closeSwitchU } from './close-detail.js';

const num = (def, min, max, desc, plain) => ({ type: 'number', default: def, min, max, desc, plain, live: true, group: 'close' });
export const VIEW_SCHEMA = {
  viewRim: num(0.35, 0, 1.5, 'a rim of light in the surface\'s own colour where it turns away from you (0 off)', 'rim light'),
  viewFilm: num(0.4, 0, 1, 'how far the rim\'s hue turns as you move round it, like an oil film (0 the surface\'s own hue only)', 'rim hue turn'),
  viewRimWidth: num(3, 1, 8, 'how far in from the edge the rim reaches (1 wide, 8 a thin line)', 'rim edge'),
};
export const VIEW_KEYS = Object.keys(VIEW_SCHEMA), VIEW_DEFAULTS = Object.fromEntries(VIEW_KEYS.map((k) => [k, VIEW_SCHEMA[k].default]));
export function viewKnobs(K = {}, def = {}) { const o = {}; for (const k of VIEW_KEYS) { const d = VIEW_SCHEMA[k], v = +(K?.[k] ?? def[k] ?? d.default); o[k] = Number.isFinite(v) ? Math.min(d.max, Math.max(d.min, v)) : d.default; } return o; }
export function viewUniforms(TSL, K = {}, def = {}) { const U = Object.fromEntries(Object.entries(viewKnobs(K, def)).map(([k, v]) => [k, TSL.uniform(v)])); let cur = { ...K }; return { U, set(k = {}) { cur = { ...cur, ...k }; const n = viewKnobs(cur, def); for (const x in n) U[x].value = n[x]; } }; }

/** the light a scene has, as two shared uniforms: the sun's colour x intensity (black at night) and its direction in the view, and the sky's; from the lights three
 *  gathered for the very render that is being drawn (renderer.lighting: visible ones only, already in a list), so nothing walks the scene; only a renderer that has not started (a node test) is walked, twice a second at most */
const LIGHTS = new WeakMap(), SKY = new WeakMap();
function skyOf(scene) { const now = performance.now(), c = SKY.get(scene); if (c && now - c.t < 500) return c; let r = 0, g = 0, b = 0; scene.traverseVisible?.((o) => { if (o.isAmbientLight || o.isHemisphereLight) { const k = o.intensity * (o.isHemisphereLight ? 0.7 : 1); r += o.color.r * k; g += o.color.g * k; b += o.color.b * k; } }); const s = { t: now, r, g, b }; SKY.set(scene, s); return s; }
/** the frame's own lights, or null when this renderer keeps none yet */
const skyIn = (f, out) => { const L = frameLights(f); if (!L) { const s = skyOf(f.scene); return out.setRGB(s.r / Math.PI, s.g / Math.PI, s.b / Math.PI); } let r = 0, g = 0, b = 0; for (const o of L) if (o.isAmbientLight || o.isHemisphereLight) { const k = o.intensity * (o.isHemisphereLight ? 0.7 : 1); r += o.color.r * k; g += o.color.g * k; b += o.color.b * k; } return out.setRGB(r / Math.PI, g / Math.PI, b / Math.PI); };
export function sceneLight(TSL, THREE) {
  let S = LIGHTS.get(TSL); if (S) return S; const a = new THREE.Vector3(), b = new THREE.Vector3();
  const sun = TSL.uniform(new THREE.Color(1, 0.95, 0.88)).onRenderUpdate((f) => { const L = sunIn(f); if (!L || L.visible === false) { if (f.scene) sun.value.setRGB(0, 0, 0); return; } sun.value.copy(L.color).multiplyScalar(L.intensity / Math.PI); });
  const dir = TSL.uniform(new THREE.Vector3(0.45, 0.8, 0.4).normalize()).onRenderUpdate((f) => { const L = sunIn(f), camera = f.camera; if (!L || !camera) return; L.getWorldPosition(a); if (L.target) L.target.getWorldPosition(b); else b.set(0, 0, 0); a.sub(b); if (a.lengthSq() > 1e-12) dir.value.copy(a).normalize().transformDirection(camera.matrixWorldInverse); });
  const sky = TSL.uniform(new THREE.Color(0.35, 0.4, 0.5)).onRenderUpdate((f) => { if (f.scene) skyIn(f, sky.value); });
  S = { sun, dir, sky }; LIGHTS.set(TSL, S); return S;
}
export function viewLight(TSL, THREE, albedo, o) {
  if (o.U.off) return TSL.vec3(0);   /* look-rounds.js: a kind that waits */
  const { float, vec3, dot, clamp, pow, cos, mix, max } = TSL, U = o.U, S = sceneLight(TSL, THREE), n = o.normal ?? TSL.normalView, h = o.h ?? float(0), c = vec3(albedo);
  const q = float(1).sub(clamp(TSL.abs(dot(n, TSL.positionViewDirection)), 0, 1)).toVar('vlQ'), rim = pow(q, U.viewRimWidth).mul(float(1).add(h.mul(0.35))).max(0), Y = dot(c, vec3(0.2126, 0.7152, 0.0722));
  const film = cos(vec3(0, 2.1, 4.2).add(q.mul(5.2)).add(h.mul(0.5))).mul(0.5).add(0.5), own = max(mix(vec3(Y), c, 1.7), 0).add(Y.mul(0.15)), tint = mix(own, own.mul(film).mul(1.5).add(film.mul(Y).mul(0.55)), U.viewFilm);
  const sunL = S.sun.mul(clamp(dot(n, S.dir).mul(0.6).add(0.4), 0, 1)), lit = (o.sunK == null ? sunL : sunL.mul(o.sunK)).add(o.skyK == null ? S.sky : S.sky.mul(o.skyK));
  return tint.mul(rim).mul(lit).mul(U.viewRim).mul(viewLayerOn(TSL)).mul(closeSwitchU(TSL));
}
