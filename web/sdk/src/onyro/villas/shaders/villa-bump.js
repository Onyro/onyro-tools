// Material layer: bump from a procedural height (metres) without textures or tangents. The height's screen-space
// derivatives perturb the geometric view normal (Mikkelsen's surface-gradient method, as three's bump map does), so it
// works on any face of any villa mesh. Fades out with distance so far facades do not shimmer.
// Built from normalViewGeometry, never normalView (normalView reads normalNode back: a loop that renders black).
export const meta = { id: 'villa-bump', label: 'Procedural bump', note: 'Height in metres -> perturbed normal, any surface; fades with distance.' };
export const schema = {
  bumpScale: { type: 'number', default: 1, min: 0, max: 4, step: 0.01, section: 'Materials', desc: 'Strength of every surface relief (mortar, joints, tie holes, board marks, tiles).', words: ['more relief', 'flatter surfaces'] },
  bumpFade: { type: 'number', default: 70, min: 5, max: 400, step: 1, unit: 'm', section: 'Materials', desc: 'Distance at which relief has faded out (no shimmer far away).', words: [] },
};
const cache = new WeakMap();
export function uniforms(THREE, TSL) { let u = cache.get(TSL); if (!u) { u = { bumpScale: TSL.uniform(1), bumpFade: TSL.uniform(70) }; cache.set(TSL, u); } return u; }
export function bumpNormal(THREE, TSL, h) {
  const { dFdx, dFdy, positionView, normalViewGeometry, cross, dot, normalize, abs, sign, faceDirection, vec2, smoothstep, length, float } = TSL, U = uniforms(THREE, TSL);
  const fade = float(1).sub(smoothstep(U.bumpFade.mul(0.35), U.bumpFade, length(positionView)));
  const hs = h.mul(U.bumpScale).mul(fade);
  const sx = dFdx(positionView), sy = dFdy(positionView), n = normalViewGeometry;
  const r1 = cross(sy, n), r2 = cross(n, sx), det = dot(sx, r1).mul(faceDirection);
  const g = sign(det).mul(r1.mul(dFdx(hs)).add(r2.mul(dFdy(hs))));
  return normalize(abs(det).mul(n).sub(g));
}
export function apply(material, { THREE, TSL, height }) { material.normalNode = bumpNormal(THREE, TSL, height); return material; }
export function create({ THREE, TSL, params = {} }) {
  const u = uniforms(THREE, TSL), set = p => { for (const k in p) if (u[k]) u[k].value = p[k]; }; set(params);
  const material = new THREE.MeshStandardNodeMaterial({ roughness: 0.8 });
  apply(material, { THREE, TSL, height: TSL.mx_noise_float(TSL.positionWorld.mul(8)).mul(0.002) });
  return { material, uniforms: u, set, dispose() { material.dispose(); } };
}
