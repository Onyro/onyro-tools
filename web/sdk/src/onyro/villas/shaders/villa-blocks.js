// Material layer: the low and far levels. Vertex colour (rgb) keeps each house's colours; alpha marks glass (0.5,
// smooth and reflective) and lit windows (1, glowing at night). One draw per house per level.
import { objectUniforms, fadeMask } from './villa-objects.js';
export const meta = { id: 'villa-blocks', label: 'Villa blocks (low/far)', note: 'Vertex-coloured massing with glowing windows at night.' };
export const schema = { blockGlow: { type: 'number', default: 1.4, min: 0, max: 6, step: 0.01, section: 'Light', desc: 'Window glow of far houses at night.', words: ['brighter distant windows'] } };
const cache = new WeakMap();
export function uniforms(THREE, TSL) { let u = cache.get(TSL); if (!u) { u = { blockGlow: TSL.uniform(1.4) }; cache.set(TSL, u); } return u; }
export function blocksMaterial(THREE, TSL) {
  const U = objectUniforms(THREE, TSL), B = uniforms(THREE, TSL), c = TSL.attribute('color', 'vec4');
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.8 });
  const glass = TSL.step(0.25, c.a), lit = TSL.step(0.75, c.a); // alpha: 0 wall, 0.5 glass, 1 a lit window
  m.colorNode = c.rgb; m.roughnessNode = TSL.mix(TSL.float(0.8), TSL.float(0.1), glass); m.metalnessNode = glass.mul(0.5); // far glass reads as glass: sky and reflection
  m.emissiveNode = U.lampCol.mul(lit.mul(U.night).mul(U.lampPower).mul(B.blockGlow)); // lit windows glow only after sunset (night follows the scene's sun)
  m.maskNode = fadeMask(THREE, TSL); m.name = 'villa-blocks';
  return m;
}
export function create({ THREE, TSL, params = {} }) {
  const u = uniforms(THREE, TSL); if (params.blockGlow !== undefined) u.blockGlow.value = params.blockGlow;
  const material = blocksMaterial(THREE, TSL); return { material, uniforms: u, set(p) { if (p.blockGlow !== undefined) u.blockGlow.value = p.blockGlow; }, dispose() { material.dispose(); } };
}
