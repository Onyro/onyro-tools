// STONE PHOTOS: the CC0 Poly Haven photo sets we already hold (web/tex/pbr: SOURCES.md; no new downloads) laid under every stone the street kit draws, so a wall, a cope, a through-stone, a sett or a kerb has a real stone's grain and pits up close and nothing but its fitted colour far away. It is a LAYER, never a colour (the fit contract): the photo's light and dark about its own mean (so the fitted colour stays the mean) and its relief bend the normal; the procedural layer under it is untouched. SHARED, NO DUPLICATES: the textures are terrain/pbr.js's lazyPbr page cache (one upload of a set per page, whoever draws it: the rock family, the road, the buildings, these walls), and the stones are the building table's (BUILDING_STONES: the same set for the same stone, so a barn and its field wall are one rock); only the sampler differs (buildings read by uv in the facade shader, these by world position on Part geometry that has none). A set is 2048 px, 45 MB with the normal and mips, held once. STONE_PHOTOS the stones by name: gritstone, limestone, sandstone, travertine, granite (setts, kerbs), sand (joints): which set, how big a tile (m), a one-line note photoFor(colorHex | rgb, look) the stone a colour reads as (dark grey-brown: gritstone; warm: sandstone; pale: limestone; cream, pitted: travertine) stonePhotoSet(THREE, TSL, id) { id, c, n, ready, nReady, meanL, mean }: the set, lazy; o { photo (a STONE_PHOTOS id), mix (0..1), scale (relative) } photoStoneMaterial(env, o) a plain stone material from fitted colours with the photo laid in (paving, kerbs, joints): o { photo, mix, scale, color, color2, color3, age, care, rough } photoTone(env, set, uv, o) one tap of the set's colour about its mean (a number near 1) for a shader that has no normal to bend: the far wall's tone stonePhotoMemory(THREE) what this layer asked for: [{ id, loaded, bytes }] and the total (a set the rocks or buildings also draw is the same textures, counted once by the page) Triplanar in world space (a wall, a kerb, a sett all take the same grain wherever they stand; the wall's LOD cells move their geometry, the world position does not), 6 taps a pixel with the normal; the mip chain settles it to 1 far away, and the far tier (boundary-far.js) never reads it but for one tone tap. Fits: boundary.js fit() picks the stone from the wall crop (photoFor).
import { lazyPbr } from '../terrain/pbr.js';
import { BUILDING_STONES } from '../kit/stone-photo.js';

/** the stones: set = web/tex/pbr id (the buildings' table where the stone is the same: gritstone, limestone, travertine), scale = metres one tile covers (the Library's own tile is 1.5 m; the grain is drawn finer
 *  on a wall of stones 20 to 40 cm across), hue = how much of the photo's own hue it keeps, mix = how strongly it lays by default */
export const STONE_PHOTOS = {
  gritstone:  { set: BUILDING_STONES.gritstone.set, scale: 1.1, hue: 0.12, mix: 0.55, label: 'Gritstone', note: 'coarse bare stone with a fine crust: the Dales gritstone wall (Rock 08, the buildings\' gritstone too)' },
  limestone:  { set: BUILDING_STONES.limestone.set, scale: 1.4, hue: 0.15, mix: 0.55, label: 'Limestone', note: 'pale mottled weathered limestone, crusted and pitted: a lane\'s wall, limestone pavement (Rock Boulder Dry)' },
  sandstone:  { set: BUILDING_STONES.sandstone?.set ?? 'rock_08', scale: 1.2, hue: 0.3, mix: 0.6, label: 'Sandstone', note: 'the buildings\' sandstone when they have one, else the crusted rock face with more of its warm hue: sandstone and honey limestone walls' },
  travertine: { set: BUILDING_STONES.travertine.set, scale: 0.9, hue: 0.12, mix: 0.7, label: 'Travertine', note: 'pale pitted stone whose holes read as travertine\'s: Tuscan walls and cream paving flags (the buildings\' travertine)' },
  granite:    { set: 'rock_01', scale: 0.45, hue: 0.15, mix: 0.7, label: 'Granite setts', note: 'smooth water-worn grey stone at a sett\'s scale: setts, kerbs, flagstones in a street (Rock 01, the buildings\' flint)' },
  sand:       { set: 'gravel_road', scale: 0.5, hue: 0.12, mix: 0.6, label: 'Swept sand', note: 'the grit of the country road\'s gravel: the sand in a paving joint' },
};
export const STONE_PHOTO_IDS = Object.keys(STONE_PHOTOS);
/** the sets' mean albedo (linear; web/tex/pbr/pack.json) for the photo's own hue; the brightness mean (meanL) comes from lazyPbr when pack.json is read */
const MEAN = { rock_08: [0.284, 0.2141, 0.1358], rock_boulder_dry: [0.4075, 0.3459, 0.2781], rock_01: [0.1896, 0.1541, 0.1151], gravel_road: [0.195, 0.0973, 0.0477], worn_rock_natural_01: [0.4037, 0.2814, 0.1458] };

const rgbOfHex = (h) => [1, 3, 5].map((i) => (parseInt(String(h).slice(i, i + 2), 16) || 0) / 255);
const linOf = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
/*
 * the stone a colour reads as, from the wall crop's albedo ('#hex' sRGB or [r, g, b] 0..1 sRGB): dark and brownish-grey is gritstone, warm and fairly saturated is sandstone, warm cream and pale is travertine,
 * pale grey (and everything else) limestone; `look` dales-lane is limestone
 */
export function photoFor(color, look = null) {
  if (look === 'dales-lane') return 'limestone';
  const c = (Array.isArray(color) ? color : rgbOfHex(color ?? '#76726a')), mx = Math.max(...c), mn = Math.min(...c), sat = mx > 0 ? (mx - mn) / mx : 0, luma = 0.2126 * linOf(c[0]) + 0.7152 * linOf(c[1]) + 0.0722 * linOf(c[2]), warm = c[0] - c[2];
  // a stone is never very saturated: past 0.5 the crop is graded or lit, so it is read by its darkness alone
  if (luma < 0.12) return 'gritstone';
  if (sat >= 0.5) return luma < 0.2 ? 'gritstone' : 'limestone';
  if (sat >= 0.25 && warm > 0.08) return 'sandstone';
  if (warm > 0.07 && luma > 0.2) return 'travertine';
  return luma < 0.2 && sat < 0.16 ? 'gritstone' : 'limestone';
}
/** the photo setting of a boundary-like spec: 'auto' reads the colour, 'none' is off */
export function photoOf(choice, color, look = null) { return !choice || choice === 'none' ? null : STONE_PHOTOS[choice] ? choice : photoFor(color, look); }
/** a material spec ({ id, overrides }) with a photographed stone laid in: createFurniture draws it with photoStoneMaterial from the spec's own colours */
export const stonePhoto = (spec, photo, mix, age, care) => ({ ...spec, photo: { photo, mix, age, care } });

// ---------------------------------------------------------------- the sets: terrain/pbr.js's page cache
const SETS = new WeakMap();
/** a set's textures, the page's one copy (lazyPbr's cache, keyed by the id: the rocks, the road and the buildings draw the same objects); `mean` is a vec3 uniform of its mean albedo */
export function stonePhotoSet(THREE, TSL, id) {
  let M = SETS.get(THREE); if (!M) SETS.set(THREE, (M = new Map()));
  let s = M.get(id);
  if (!s) {
    const mean = MEAN[id] ?? [0.2, 0.2, 0.2], S = lazyPbr(THREE, TSL, id, { mean });
    s = { id, c: S.c, n: S.n, ready: S.ready, nReady: S.ready, meanL: S.meanL, mean: TSL.uniform(new THREE.Vector3(Math.max(mean[0], 0.01), Math.max(mean[1], 0.01), Math.max(mean[2], 0.01))), loaded: S.loaded };
    M.set(id, s);
  }
  return s;
}
/** a promise that settles when every set asked for so far is in (a stage waits for it before it shoots) */
export const stonePhotoLoaded = (THREE) => Promise.all([...(SETS.get(THREE)?.values() ?? [])].map((s) => s.loaded));
export function stonePhotoMemory(THREE) {
  const M = SETS.get(THREE), out = []; let total = 0;
  for (const [id, s] of M ?? []) { const b = s.ready.value ? Math.round(2 * 2048 * 2048 * 4 * 4 / 3) : 0; total += b; out.push({ id, loaded: !!s.ready.value, bytes: b }); }
  return { sets: out, totalMB: +(total / 1048576).toFixed(1) };
}

// ---------------------------------------------------------------- the layer
const LUMA = [0.2126, 0.7152, 0.0722];
/** triplanar taps of a set at world position p with the geometry's world normal n: the colour about 1 (`detail`, light and dark with `hue` of the photo's own hue), and the world-space bend of the normal
 *  (`bend`: add it to a normal, scaled; the formula is terrain/pbr.js pbrTriplanar's) */
function tri(TSL, S, p, n, scale, hue, withN) {
  const { texture, vec2, vec3, abs, pow, dot, clamp, mix } = TSL, w0 = pow(abs(n), vec3(4, 4, 4)), w = w0.div(w0.x.add(w0.y).add(w0.z)).toVar();
  const ux = vec2(p.z, p.y).div(scale), uy = vec2(p.x, p.z).div(scale), uz = vec2(p.x, p.y).div(scale);
  const c = texture(S.c, ux).rgb.mul(w.x).add(texture(S.c, uy).rgb.mul(w.y)).add(texture(S.c, uz).rgb.mul(w.z));
  const l = clamp(dot(c, vec3(...LUMA)).div(S.meanL), 0.4, 1.8), detail = mix(vec3(l, l, l), c.div(S.mean), hue);
  let bend = null;
  if (withN) {
    const s = (t) => t.rg.mul(2).sub(1), tx = s(texture(S.n, ux)), ty = s(texture(S.n, uy)), tz = s(texture(S.n, uz));
    bend = vec3(0, tx.y, tx.x).mul(w.x).add(vec3(ty.x, 0, ty.y.negate()).mul(w.y)).add(vec3(tz.x, tz.y, 0).mul(w.z));
  }
  return { detail, bend, l };
}

/**
 * The layer for a shader that is not a node material of ours (the lanes' walls and fences, lanes/wall.js): taps of the set at world position p with the world normal n. Returns { detail (a vec3 about 1: the photo's
 * light and dark, times the colour), bend (a world-space normal bend), ready, nReady (uniforms, 0 until the set is in and for good on a page without it), mix (the stone's default strength) } or null for an id with no set.
 * o { scale (relative, 1), hue }
 */
export function photoLayer(env, id, p, n, o = {}) {
  const P = STONE_PHOTOS[id]; if (!P) return null;
  const S = stonePhotoSet(env.THREE, env.TSL, P.set), T = tri(env.TSL, S, p, n, (o.scale ?? 1) * P.scale, o.hue ?? P.hue, true);
  return { detail: T.detail, bend: T.bend, ready: S.ready, nReady: S.nReady, mix: P.mix };
}

/*
 * The photo laid into a node material that already has a colour and a normal: its colour times the photo's light and dark (mean 1: the
 * fitted colour stays the mean), its normal bent by the photo's relief in view space. o { photo: a STONE_PHOTOS id, mix (default the stone's), scale (relative, 1), hue (how much of the photo's own hue, 0.15),
 * normal (the relief's share, 0.8) }. The material's userData.photo holds { id, set, uniforms: { mix, normal } } so a host can change it live. Returns the material.
 */
export function photoStone(env, mat, o = {}) {
  const P = STONE_PHOTOS[o.photo]; if (!P || !mat) return mat;
  const { THREE, TSL } = env, { uniform, vec4, normalize, positionWorld, normalWorldGeometry, cameraViewMatrix } = TSL, S = stonePhotoSet(THREE, TSL, P.set), scale = (o.scale ?? 1) * P.scale;
  const U = { mix: uniform(o.mix ?? P.mix), normal: uniform(o.normal ?? 0.8) }, T = tri(TSL, S, positionWorld, normalWorldGeometry, scale, o.hue ?? P.hue, true);
  const amt = U.mix.mul(S.ready), one = TSL.vec3(1, 1, 1);
  mat.colorNode = mat.colorNode.mul(one.add(T.detail.sub(one).mul(amt)));
  if (mat.normalNode) mat.normalNode = normalize(mat.normalNode.add(cameraViewMatrix.mul(vec4(T.bend, 0)).xyz.mul(U.normal.mul(U.mix).mul(S.nReady))));
  mat.userData.photo = { id: o.photo, set: P.set, uniforms: U };
  return mat;
}

/*
 * the colour mottles between color, color2 and color3
 * (sRGB hex or THREE.Color) by world noise, aged and dirtied by age and care, times the photo's light and dark; the normal is the photo's relief. Without the sets it is the mottled colour alone.
 * o { photo, mix, scale, color, color2, color3, age, care, rough, seed, mottle (the share of the stone's own colour variation, 1) }
 */
export function photoStoneMaterial(env, o = {}) {
  const P = STONE_PHOTOS[o.photo] ?? STONE_PHOTOS.granite, { THREE, TSL } = env, { uniform, vec3, vec4, float, mix, smoothstep, normalize, positionWorld, normalViewGeometry, normalWorldGeometry, cameraViewMatrix, mx_noise_float } = TSL;
  const S = stonePhotoSet(THREE, TSL, P.set), C = (h) => (h && h.isColor ? h : new THREE.Color(h ?? '#77736a')), c1 = C(o.color), c2 = C(o.color2 ?? o.color), c3 = C(o.color3 ?? o.color2 ?? o.color);
  const age = o.age ?? 0.4, care = o.care ?? 0.7, sd = (o.seed ?? 1) * 1.7, U = { mix: uniform(o.mix ?? P.mix), c1: uniform(c1), c2: uniform(c2), c3: uniform(c3) };
  const q = positionWorld.mul(float(1)).add(sd), n1 = mx_noise_float(q.mul(7.3)).mul(0.5).add(0.5), n2 = mx_noise_float(q.mul(1.9).add(3.1)).mul(0.5).add(0.5), n3 = mx_noise_float(q.mul(0.37).add(8.2)).mul(0.5).add(0.5);
  const mot = o.mottle ?? 1, body = mix(mix(U.c1, U.c2, smoothstep(0.25, 0.75, n1).mul(0.55 * mot)), U.c3, smoothstep(0.55, 0.9, n2).mul(0.5 * mot * Math.min(1, 0.4 + age)));
  const T = tri(TSL, S, positionWorld, normalWorldGeometry, (o.scale ?? 1) * P.scale, o.hue ?? P.hue, true), amt = U.mix.mul(S.ready), one = vec3(1, 1, 1);
  // the street's grime: a broad darkening where nobody sweeps (age and neglect), never uniform
  const grime = smoothstep(0.35, 0.8, n3).mul(Math.min(1, age * (1.2 - 0.4 * care))).mul(0.3);
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: o.rough ?? 0.88, metalness: 0 });
  mat.colorNode = body.mul(one.sub(vec3(grime, grime, grime))).mul(one.add(T.detail.sub(one).mul(amt))).mul(1.05);
  mat.normalNode = normalize(normalViewGeometry.add(cameraViewMatrix.mul(vec4(T.bend, 0)).xyz.mul(U.mix.mul(0.9).mul(S.nReady))));
  mat.name = 'stone-photo-' + (o.photo ?? 'granite'); mat.userData.photo = { id: o.photo ?? 'granite', set: P.set, uniforms: U };
  return mat;
}

/** one tap of a set as a tone about 1 at a 2D position (uv in metres): the far wall's wash. The shader has no normal to bend, so one read of the colour; 1 until the set is in. */
export function photoTone(env, S, uv, o = {}) {
  const { TSL } = env, { texture, vec3, dot, clamp, mix, float } = TSL, c = texture(S.c, uv.div(o.scale ?? 1.4)).rgb, l = clamp(dot(c, vec3(...LUMA)).div(S.meanL), 0.5, 1.6);
  return mix(float(1), l, float(o.mix ?? 0.6).mul(S.ready));
}
