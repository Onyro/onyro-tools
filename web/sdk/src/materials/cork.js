// cork.js: THE CORK AND WOOD-CAP MATERIAL for bottle closures (and anything turned of cork or lathed timber: a bar-top stopper, a coaster, a pin board). TSL, procedural in the mesh's own space (no uvs, so a lathe has no seam), one program for every closure, pixel-footprint aware: each octave fades to its mean colour as its cells get near a pixel (fwidth of the local position), so a cork at a distance is a flat warm tan, never a shimmer. Roughness is high, the surface matte, with a fine bump from the same height. corkMaterial(THREE, TSL, o) -> MeshPhysicalNodeMaterial, userData.cork = { U, set(knobs) } o: { kind: 'natural' | 'agglomerated' (or a 0..1 mix), tone (hex, the cork's base tan), woodColor (hex) + capFrom (m, in the mesh's local y: above it the closure is timber with a visible grain, below it cork; omit both for all cork), pores, lenticels, rough, bump, ring (the pressed top's ring lines), grain (the timber's grain strength) } natural fine pitted bark-cork: tiny dark pores, long dark lenticels running along the axis, soft growth banding agglomerated cork granules (about 1.5 mm) glued, each its own tone, dark gaps between them, no lenticels the top face (normal up): pressed, a little darker and smoother, with fine concentric ring lines the timber cap: grain along the axis from rings round the turning axis, warped by noise, fine pore lines, per-piece tone CORK_SCHEMA / CORK_DEFAULTS: the knobs (the contract: range and default)
const num = (d, min, max, desc) => ({ type: 'number', default: d, min, max, desc });
export const CORK_SCHEMA = {
  kind: { type: 'enum', default: 'natural', options: ['natural', 'agglomerated'], desc: 'natural bark cork, or agglomerated granules glued together' },
  tone: { type: 'color', default: '#c39a62', desc: 'the cork\'s base tan' },
  pores: num(0.6, 0, 1, 'small dark pores'),
  lenticels: num(0.6, 0, 1, 'long dark lenticels running along the stopper (natural cork)'),
  rough: num(0.92, 0.5, 1, 'how matte it is'),
  bump: num(0.6, 0, 1.5, 'the fine relief'),
  ring: num(0.5, 0, 1, 'the ring lines pressed into the top face'),
  grain: num(0.7, 0, 1, 'the timber cap\'s grain, where there is one'),
};
export const CORK_DEFAULTS = Object.fromEntries(Object.entries(CORK_SCHEMA).map(([k, d]) => [k, d.default]));

export function corkMaterial(THREE, TSL, o = {}) {
  const { float, vec2, vec3, uniform, dot, abs, pow, mix, smoothstep, length, max, min, clamp, sin, fract, positionLocal, normalLocal, fwidth, mx_noise_float, mx_worley_noise_vec2 } = TSL;
  const K = { ...CORK_DEFAULTS, ...o }, wood = o.woodColor != null && o.capFrom != null;
  const U = { agglo: uniform(K.kind === 'agglomerated' ? 1 : typeof K.kind === 'number' ? K.kind : 0), tone: uniform(new THREE.Color(K.tone)), pores: uniform(K.pores), lent: uniform(K.lenticels), rough: uniform(K.rough),
    bump: uniform(K.bump), ring: uniform(K.ring), grain: uniform(K.grain), wood: uniform(new THREE.Color(o.woodColor ?? '#b88a5a')), capFrom: uniform(wood ? o.capFrom : 1e6), seed: uniform(((o.seed ?? 1) * 7.31) % 97) };
  const p = positionLocal.add(vec3(U.seed, U.seed.mul(0.37), U.seed.mul(0.71))).toVar('ckP'), fp = length(fwidth(positionLocal)).max(1e-6).toVar('ckFp');
  /* an octave's weight: 1 while its cells are bigger than ~3 pixels, 0 once they are under 1, so the far cork is its mean tone, not noise (the cell size in metres: 1 / f) */
  const keep = (f) => float(1).sub(smoothstep(0.3, 0.9, fp.mul(f)));
  const n3 = (q) => mx_noise_float(q);
  /* the cell pattern: two scales of worley cells, the gap between them where two cells meet */
  const fG = mix(float(1 / 0.0006), float(1 / 0.0015), U.agglo), fF = fG.mul(0.42);
  const wG = mx_worley_noise_vec2(p.mul(fG).mul(vec3(1, mix(float(0.55), float(1), U.agglo), 1))), gap = smoothstep(0.16, 0.0, wG.y.sub(wG.x)).mul(keep(fG)).toVar('ckGap');
  const grain = n3(p.mul(fG.mul(0.9))).mul(0.5).add(0.5), granule = mix(float(0.5), grain, keep(fG)).toVar('ckGranule');
  const wF = mx_worley_noise_vec2(p.mul(fF).mul(vec3(1, 0.5, 1))), pitSite = n3(p.mul(fF.mul(0.31)).add(vec3(5.2, 1.3, 9.7))).mul(0.5).add(0.5);
  const pit = smoothstep(0.2, 0.05, wF.x).mul(smoothstep(0.35, 0.65, pitSite)).mul(keep(fF)).mul(U.pores).mul(float(1).sub(U.agglo.mul(0.4))).toVar('ckPit');
  /* lenticels: elongated along y (the trunk's axis), sparse; none in agglomerated cork */
  const lq = vec3(p.x.mul(300), p.y.mul(38), p.z.mul(300)), lentic = smoothstep(0.62, 0.8, n3(lq).mul(0.5).add(0.5)).mul(smoothstep(0.3, 0.55, n3(lq.mul(0.3).add(vec3(2.1, 7.7, 4.4))).mul(0.5).add(0.5))).mul(keep(float(300))).mul(U.lent).mul(float(1).sub(U.agglo)).toVar('ckLent');
  const band = n3(vec3(p.x.mul(14), p.y.mul(90), p.z.mul(14))).mul(0.5).add(0.5), bandM = mix(float(0.5), band, keep(float(90)));   /* soft growth banding across the stopper */
  const low = n3(p.mul(70)).mul(0.5).add(0.5), warm = n3(p.mul(18).add(vec3(3, 9, 1))).mul(0.5).add(0.5);
  /* the top face: pressed, rings round the axis */
  const topM = smoothstep(0.72, 0.92, normalLocal.y).toVar('ckTop'), rr = length(vec2(positionLocal.x, positionLocal.z)).toVar('ckR');
  const ringC = rr.mul(2 * Math.PI / 0.00045).add(n3(p.mul(260)).mul(1.4)), ringLine = smoothstep(0.55, 1.0, sin(ringC).mul(0.5).add(0.5)).mul(keep(float(1 / 0.00045))).mul(topM).mul(U.ring).toVar('ckRing');
  /* the cork colour: tan, lit by banding and big soft patches, a warm/cool wander, each granule its own tone, dark in the gaps, the pits and the lenticels */
  const dark = vec3(0.2, 0.12, 0.06), tone = U.tone, light = tone.mul(vec3(1.16, 1.14, 1.08));
  let cork = mix(tone.mul(vec3(0.92, 0.9, 0.86)), light, bandM.mul(0.5).add(low.mul(0.5)).sub(0.15).mul(0.9).add(0.25).clamp(0, 1));
  cork = mix(cork, cork.mul(vec3(1.06, 0.98, 0.9)), warm.mul(0.6));
  cork = mix(cork, mix(cork.mul(0.7), cork.mul(1.25), granule), U.agglo.mul(0.85));
  cork = mix(cork, dark, clamp(gap.mul(0.55).add(pit.mul(0.8)).add(lentic.mul(0.65)), 0, 0.9));
  cork = mix(cork, cork.mul(vec3(0.86, 0.82, 0.76)), topM.mul(0.6)); cork = mix(cork, cork.mul(0.7), ringLine.mul(0.7));
  /* the timber cap: rings round the axis, warped, as vertical grain; fine pore lines; its own tone a piece */
  const wp = vec3(positionLocal.x, positionLocal.y.mul(0.12), positionLocal.z).add(vec3(U.seed.mul(0.0007), 0, U.seed.mul(0.0005))), wr = length(vec2(wp.x, wp.z));
  const wring = wr.mul(2 * Math.PI / 0.0021).add(n3(vec3(wp.x.mul(110), wp.y.mul(40), wp.z.mul(110))).mul(2.6)), wt = sin(wring).mul(0.5).add(0.5), wLine = pow(wt, 2.2).mul(keep(float(1 / 0.0021)).mul(0.7).add(0.3));
  const wFine = n3(vec3(positionLocal.x.mul(900), positionLocal.y.mul(28), positionLocal.z.mul(900))).mul(0.5).add(0.5), wFineK = mix(float(0.5), wFine, keep(float(900)));
  const wTone = n3(positionLocal.mul(35).add(vec3(1.7, 4.1, 8.3))).mul(0.5).add(0.5);
  let timber = mix(U.wood.mul(1.1), U.wood.mul(0.58), wLine.mul(0.6).mul(U.grain).add(wFineK.sub(0.5).mul(0.35).mul(U.grain)).clamp(0, 1));
  timber = timber.mul(mix(float(0.92), float(1.08), wTone));
  const topWood = smoothstep(0.72, 0.92, normalLocal.y); timber = mix(timber, timber.mul(vec3(0.94, 0.9, 0.84)), topWood.mul(0.5));
  const capM = smoothstep(U.capFrom.sub(0.0004), U.capFrom.add(0.0004), positionLocal.y).toVar('ckCap');
  const mat = new THREE.MeshPhysicalNodeMaterial({ metalness: 0, roughness: 0.92, sheen: 0.25, sheenRoughness: 0.9 });
  mat.colorNode = mix(cork, timber, capM);
  mat.roughnessNode = mix(U.rough.add(pit.mul(0.05)).add(gap.mul(0.04)).sub(topM.mul(0.08)).min(1), float(0.62).add(wFineK.mul(0.1)), capM);
  /* the fine relief: pits and gaps sink, granules stand a little; the bump reads the same height the colour does */
  const h = granule.sub(0.5).mul(0.35).sub(gap.mul(0.7)).sub(pit.mul(0.9)).sub(lentic.mul(0.4)).sub(ringLine.mul(0.5)), hT = mix(h, wLine.mul(-0.25).mul(U.grain), capM);
  if (TSL.bumpMap) mat.normalNode = TSL.bumpMap(hT.mul(U.bump), float(0.0008).div(max(fp.mul(300), 1)).mul(0.7).add(0.2));
  mat.userData.lensClass = 'cork'; mat.userData.albedoHint = [0.45, 0.31, 0.17];
  mat.userData.cork = { U, set(k = {}) { for (const [n, v] of Object.entries(k)) { const u = U[n === 'kind' ? 'agglo' : n === 'lenticels' ? 'lent' : n === 'woodColor' ? 'wood' : n]; if (!u) continue;
    const val = n === 'kind' ? (v === 'agglomerated' ? 1 : v === 'natural' ? 0 : +v) : v; if (u.value?.isColor) u.value.set(val); else u.value = val; } } };
  return mat;
}
