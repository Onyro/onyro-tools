// land-snow.js: SNOW ON THE LAND. The page's one snow (sdk/src/city/snow.js: setSnow, the Look stack's weather through followWeather, a recipe's snowDial), the same that lies on the roofs, read by every land material: the ground's patchwork (fieldsystem-draw.js), the field walls and hedges, the far fells (kit/horizon.js) and the far land (kit/far-land.js). Snow lies where it does on open country: whole on flat and gentle ground, thinning past about 30 degrees and gone by about 40 (crags and steep banks stay dark), thin under trees and in the lee at a wall's or a hedge's foot (so the boundaries keep their lines), patchy as it thaws, greyer where it is trodden. The amount is a uniform: snow falls and melts with no recompile, and with none lying every term is zero (the summer look is untouched). landSnowK(env, { up, n, shelter, hold }) -> node 0..1: how much of the surface the snow covers. up: the face's world normal y; n: 0..1 patch noise (the caller's own, no new noise); shelter: 0..1 (trees, a wall's lee); hold: how readily the surface holds snow (1) landSnow(env, col, { up, n, shelter, hold, trodden }) -> { colour, k }: an albedo with the snow on it, and the cover landSnowCoat(env, material, cover) the snow last over a ground material's finished colour (idempotent): call it after every other layer a host mixes into the ground (a density field's bare soil, a carpet's far grass), or they paint over the snow. cover: the patchwork's own { shelter, trodden } nodes (fieldsystem-draw.js D.snowCover, set when the ground's material is built with its overlay), so the walls' lee and the lane keep their lines SNOW_LAND the albedo (the roofs' own, city/snow.js SNOW_ALB)
import { snowState } from '../../city/snow.js';

export const SNOW_LAND = [0.83, 0.85, 0.89];

/** how much snow covers a land surface (a node, 0..1) */
export function landSnowK(env, c = {}) {
  const { THREE, TSL } = env, { float, clamp, mix, smoothstep } = TSL, S = snowState(THREE, TSL);
  const up = c.up ?? float(1), n = c.n ?? float(0.5), shelter = c.shelter ?? float(0), hold = c.hold ?? 1;
  const lie = smoothstep(0.74, 0.9, up).mul(float(1).sub(shelter)).mul(hold), depth = S.amount.mul(lie).mul(float(1).sub(S.melt.mul(0.4)));
  const k = clamp(depth.mul(1.35).sub(float(1).sub(n).mul(mix(float(0.55), float(0.95), S.melt))).mul(5), 0, 1);
  return k.mul(smoothstep(0.0, 0.25, S.amount).mul(0.45).add(0.55)).mul(smoothstep(0.002, 0.03, S.amount));   /* a dusting lets the ground show through; nothing at all with no snow */
}

/** an albedo with the page's snow on it: { colour, k } */
export function landSnow(env, col, c = {}) {
  const { THREE, TSL } = env, { float, vec3, mix } = TSL, S = snowState(THREE, TSL), tr = c.trodden ?? 0, n = c.n ?? float(0.5);
  const k = landSnowK(env, c).mul(typeof tr === 'number' ? 1 - tr * 0.45 : float(1).sub(tr.mul(0.45))).toVar('landSnowK');
  const a = vec3(...SNOW_LAND).mul(mix(float(1), float(0.8), S.melt)).mul(typeof tr === 'number' ? 1 - tr * 0.22 : float(1).sub(tr.mul(0.22))).mul(n.mul(0.06).add(0.95));
  return { colour: mix(col, a, k), k };
}

/** the page's snow over a ground material's finished colour, last; one slow noise for the patches, the ground's own normal for the slope */
export function landSnowCoat(env, mat, cover = null) {
  if (!mat?.isNodeMaterial || !mat.colorNode || mat.userData?.landSnow) return mat;
  const { TSL } = env, nW = TSL.normalWorldGeometry ?? TSL.normalWorld, P = TSL.positionWorld, C = typeof cover === 'function' ? cover() : cover;
  const n = TSL.clamp(TSL.mx_noise_float(TSL.vec3(P.x.mul(0.045), P.z.mul(0.045), 2.9)).mul(0.4).add(0.5), 0, 1);
  mat.colorNode = landSnow(env, TSL.vec3(mat.colorNode), { up: TSL.normalize(nW).y, n, shelter: C?.shelter ?? TSL.float(0), trodden: C?.trodden ?? 0 }).colour;
  mat.userData.landSnow = true; mat.needsUpdate = true;
  return mat;
}
