// Material layer: room lamps without real lights. Every interior vertex carries `lamp` (its room's lamp position in house
// space + power); the layer adds lambert light from that point, scaled by night, lamp power and colour. No light count
// changes, so nothing recompiles as interiors come and go, and a lit room costs nothing per frame.
// Also the emissive material for light strips, downlights and ceiling panels.
import { objectUniforms, fadeMask } from './villa-objects.js';
export const meta = { id: 'villa-lamp', label: 'Room lamps', note: 'Per-room point light baked into the vertex `lamp` attribute; emissive strips and panels.' };
export const schema = {
  lampFalloff: { type: 'number', default: 0.22, min: 0.02, max: 2, step: 0.01, section: 'Light', desc: 'How fast lamp light fades with distance (1/m²).', words: ['softer lamp light'] },
  lampFill: { type: 'number', default: 0.12, min: 0, max: 1, step: 0.01, section: 'Light', desc: 'Even fill from the room lamp (bounce).', words: ['brighter rooms'] },
  dayFill: { type: 'number', default: 0.42, min: 0, max: 1.5, step: 0.01, section: 'Light', desc: 'Daylight bounce inside rooms (fades as night falls).', words: ['brighter interiors by day'] },
  dayGlow: { type: 'number', default: 0.04, min: 0, max: 1, step: 0.01, section: 'Light', desc: 'Light strips glow in daylight.', words: [] },
};
const cache = new WeakMap();
export function uniforms(THREE, TSL) { let u = cache.get(TSL); if (!u) { u = { preview: TSL.uniform(1), lampFake: TSL.uniform(1), lampFalloff: TSL.uniform(schema.lampFalloff.default), lampFill: TSL.uniform(schema.lampFill.default), dayGlow: TSL.uniform(schema.dayGlow.default), dayFill: TSL.uniform(schema.dayFill.default) }; cache.set(TSL, u); } return u; }
export function lampLayer(THREE, TSL, albedo) {
  const { attribute, vec4, max, dot, normalize, modelWorldMatrix, positionWorld, normalWorldGeometry, float } = TSL;
  const U = objectUniforms(THREE, TSL), L = uniforms(THREE, TSL), lamp = attribute('lamp', 'vec4');
  const lw = modelWorldMatrix.mul(vec4(lamp.xyz, 1)).xyz, dv = lw.sub(positionWorld), d2 = dot(dv, dv);
  const ndl = max(dot(normalWorldGeometry, normalize(dv)), 0);
  const e = ndl.div(d2.mul(L.lampFalloff).add(1)).add(L.lampFill);
  const day = albedo.mul(TSL.vec3(0.93, 0.95, 1.0)).mul(L.dayFill.mul(float(1).sub(U.night.mul(0.85)))).mul(L.preview); // preview-only bounce: off for ingest (GI comes from the host)
  return albedo.mul(U.lampCol).mul(lamp.w.mul(U.night).mul(U.lampPower).mul(U.lampSurf).mul(e).mul(L.lampFake).mul(2.2)).add(day); // lampFake drops when the real light pool lights the room
}
// preview-only ambient occlusion factor for interiors (1 = none): the host adds real AO
export function previewAO(THREE, TSL) { const L = uniforms(THREE, TSL); return TSL.mix(TSL.float(1), TSL.float(0.18), L.preview); }
export function apply(material, { THREE, TSL }) { const base = material.colorNode || TSL.materialColor; material.emissiveNode = lampLayer(THREE, TSL, base); return material; }
export function lightMaterial(THREE, TSL) {
  const U = objectUniforms(THREE, TSL), L = uniforms(THREE, TSL);
  const m = new THREE.MeshBasicNodeMaterial();
  /* lit by the night or by the room lamps' own level (villa.js V.lampsOn: the real lights the fitting gives), whichever is higher */
  const on = TSL.max(U.night.mul(U.lampPower), U.lampsOn);
  m.colorNode = U.lampCol.mul(on.mul(6.0).add(L.dayGlow)).add(TSL.vec3(0.9, 0.88, 0.84).mul(TSL.float(1).sub(TSL.min(on, 1)).mul(0.6)));
  m.maskNode = fadeMask(THREE, TSL); m.name = 'villa-light';
  return m;
}
export function create({ THREE, TSL, params = {} }) {
  const u = uniforms(THREE, TSL), set = p => { for (const k in p) if (u[k]) u[k].value = p[k]; }; set(params);
  const material = lightMaterial(THREE, TSL); return { material, uniforms: u, set, dispose() { material.dispose(); } };
}
