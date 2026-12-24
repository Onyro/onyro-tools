// Material layer: age and weathering, seeded per house. Any member can take it: wear.apply(material, ctx) wraps its colour.
// Rain stains under sills (from the `stain` vertex attribute the wall cutter writes), streaks, rising grime near the ground,
// chipped render showing the base coat, moss on north (-Z world) faces and low edges.
import { objectUniforms } from './villa-objects.js';
export const meta = { id: 'villa-wear', label: 'Weathering', note: 'Stains under sills, streaks, grime, chipped render, moss on north faces; seeded per house.' };
export const schema = {
  wearScale: { type: 'number', default: 1, min: 0, max: 3, step: 0.01, section: 'Wear', desc: 'Multiplies every wear term of every house (the per-house amounts are the recipe knobs).', words: ['more weathering everywhere'] },
  mossColour: { type: 'color', default: '#4b5a2c', section: 'Wear', desc: 'Moss colour.', words: ['greener moss'] },
  stainColour: { type: 'color', default: '#5a5448', section: 'Wear', desc: 'Rain stain colour.', words: ['darker stains'] },
};
const cache = new WeakMap();
export function uniforms(THREE, TSL) {
  let u = cache.get(TSL); if (u) return u;
  u = { wearScale: TSL.uniform(1), mossColour: TSL.uniform(new THREE.Color(schema.mossColour.default)), stainColour: TSL.uniform(new THREE.Color(schema.stainColour.default)) };
  cache.set(TSL, u); return u;
}
// returns { color, rough } nodes; opts: { chips: bool (render-like), moss: bool }
export function wearLayer(THREE, TSL, base, opts = {}) {
  const { attribute, vec3, float, smoothstep, mix, max, clamp, mx_noise_float, mx_fractal_noise_float, positionWorld, normalWorldGeometry } = TSL;
  const U = objectUniforms(THREE, TSL), L = uniforms(THREE, TSL), uv = attribute('uvm', 'vec2'), st = attribute('stain', 'float');
  const age = U.wear.x.mul(L.wearScale), sd = U.seed.mul(13.7), h = positionWorld.y.sub(U.groundY);
  const n1 = mx_noise_float(vec3(uv.x.mul(7.0), uv.y.mul(0.35), sd)).mul(0.5).add(0.5); // vertical streak noise
  const n2 = mx_fractal_noise_float(vec3(uv.x.mul(1.7), uv.y.mul(1.7), sd.add(3.1)), 3, 2.0, 0.5, 1.0).mul(0.5).add(0.5);
  const stain = clamp(st.mul(n1.mul(0.7).add(0.3)).mul(U.wear.y).mul(age).mul(2.2), 0, 0.75);
  const streak = smoothstep(0.62, 0.95, n1).mul(U.wear.y).mul(age).mul(0.35);
  const grime = float(1).sub(smoothstep(0.0, 0.9, h)).mul(U.grime).mul(age.mul(1.5).add(0.15)).mul(n2.mul(0.6).add(0.4));
  let col = mix(base, base.mul(L.stainColour).mul(1.6), clamp(stain.add(streak), 0, 0.8));
  col = mix(col, col.mul(vec3(0.62, 0.58, 0.52)), clamp(grime, 0, 0.6));
  if (opts.chips) {
    const chip = smoothstep(float(1).sub(U.wear.z.mul(age).mul(0.55)), float(1.02).sub(U.wear.z.mul(age).mul(0.55)), mx_fractal_noise_float(vec3(uv.x.mul(2.6), uv.y.mul(2.6), sd.add(9.0)), 4, 2.1, 0.55, 1.0).mul(0.5).add(0.55));
    col = mix(col, vec3(0.55, 0.53, 0.5).mul(base.add(0.2).mul(0.7)), chip.mul(0.85));
  }
  if (opts.moss !== false) {
    const north = max(normalWorldGeometry.z.negate(), 0).mul(float(1).sub(smoothstep(0.2, 2.2, h))).add(max(normalWorldGeometry.y, 0).mul(0.25));
    const mossN = smoothstep(0.45, 0.8, mx_fractal_noise_float(vec3(uv.x.mul(1.3), uv.y.mul(1.3), sd.add(21.0)), 3, 2.0, 0.5, 1.0).mul(0.5).add(0.5).add(north.mul(0.25)));
    col = mix(col, L.mossColour, clamp(mossN.mul(north).mul(U.wear.w).mul(age.mul(1.6).add(0.1)), 0, 0.7));
  }
  return { color: col, rough: clamp(stain.add(grime).mul(0.2), 0, 0.2) };
}
// layer form for any member's material
export function apply(material, { THREE, TSL, opts = {} }) {
  const base = material.colorNode || TSL.materialColor;
  const w = wearLayer(THREE, TSL, base, opts); material.colorNode = w.color; return material;
}
export function create({ THREE, TSL, params = {} }) {
  const u = uniforms(THREE, TSL);
  const set = p => { if (p.wearScale !== undefined) u.wearScale.value = p.wearScale; if (p.mossColour) u.mossColour.value.set(p.mossColour); if (p.stainColour) u.stainColour.value.set(p.stainColour); };
  set(params);
  const material = new THREE.MeshStandardNodeMaterial({ roughness: 0.85 });
  apply(material, { THREE, TSL, opts: { chips: true } });
  return { material, uniforms: u, set, dispose() { material.dispose(); } };
}
