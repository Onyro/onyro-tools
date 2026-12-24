// pbr.js: the Poly Haven CC0 photo sets as SURFACE DETAIL for any terrain recipe. A set never sets a colour: the fitted colours stay the recipe's (the fit contract); the photo adds its light and dark around them, its normal (the relief in the light) and its height (where frost, dust or moss settle first). The sets are optional: a page without them (a fresh clone, the public site) draws the recipe's own procedural surface. const sets = await loadPbr(THREE, ['rock_face_03', 'river_small_rocks', 'snow_02']) { id: { c, n, mean } } of the ones found (cached; none: {}) pbrPlanar(TSL, set, xz, scale, o) { detail (vec3, 1 on average), nxy (the tangent normal's slope, x along +x, y along +z), h (0..1) } for flat ground; o.rotate a second tap's angle pbrTriplanar(TSL, set, p, n, scale, o) { detail, normal (world, n bent by the photo's relief), h } for any face; o.stretch > 1 draws the photo long up and down (grooves and drips run down the face) Packing (pack-pbr.py): <id>_c RGB albedo (sRGB), <id>_n RG normal (OpenGL) and B height (0..1 over its own range). R6: each set is two textures; a planar tap is two samples, a triplanar one six.
const CACHE = new Map();   /* v2: lazyTap */
export const PBR_BASE = new URL('/tex/pbr/', import.meta.url).href;

async function tex(THREE, url, srgb) {
  const r = await fetch(url); if (!r.ok) throw new Error('no ' + url);
  const bmp = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), t = new THREE.Texture(bmp);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
/** the sets that exist, loaded once per page; a missing one is left out (the recipe then draws its own surface) */
export async function loadPbr(THREE, ids, o = {}) {
  const base = o.base ?? PBR_BASE, out = {}; let pack = {};
  try { const r = await fetch(base + 'pack.json'); if (!r.ok) return out; pack = await r.json(); } catch { return out; }
  await Promise.all(ids.map(async (id) => {
    const key = base + id; if (!CACHE.has(key)) CACHE.set(key, Promise.all([tex(THREE, base + id + '_c.webp', true), tex(THREE, base + id + '_n.webp', false)]).then(([c, n]) => ({ id, c, n, mean: pack[id]?.mean ?? [0.2, 0.2, 0.2] })).catch(() => null));
    const s = await CACHE.get(key); if (s) out[id] = s;
  }));
  return out;
}
/*
 * A SET DRAWN BEFORE IT HAS LOADED: its two textures exist at once, as three's
 * TextureLoader makes them, and fill when the files arrive; `ready` (a uniform, 0 until both are in) lets a shader keep its own surface until then, and for good on a page without the sets.
 * `meanL` (a uniform) is the photo's mean brightness from pack.json (o.mean until it is read). Cached per page.
 * const s = lazyPbr(THREE, TSL, 'forrest_ground_01')      { id, c, n, ready, meanL }
 */
export function lazyPbr(THREE, TSL, id, o = {}) {
  const key = 'lazy:' + (o.base ?? '') + id; if (CACHE.has(key)) return CACHE.get(key);
  const mk = (srgb) => { const t = new THREE.Texture(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; return t; };
  const set = { id, c: mk(true), n: mk(false), ready: TSL.uniform(0), meanL: TSL.uniform(lum(o.mean ?? [0.2, 0.2, 0.2])) }; CACHE.set(key, set);
  const bmp = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error('no ' + url); return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); };
  set.loaded = (async () => {
    const { base, pack } = await baseOf(o.base); const m = pack?.[id]?.mean; if (m) set.meanL.value = lum(m);
    const [c, n] = await Promise.all([bmp(base + id + '_c.webp'), bmp(base + id + '_n.webp')]); set.c.image = c; set.c.needsUpdate = true; set.n.image = n; set.n.needsUpdate = true; set.ready.value = 1;
  })().catch(() => { /* no sets on this page: ready stays 0, the recipe draws its own surface */ });
  return set;   /* set.loaded settles when the files are in (or are not there) */
}
/*
 * ONE TAP of a lazy set: at uv, its light and dark about its mean (`l`, clamped, 1 until the set is in), its tangent slope
 * (`nxy`: x along +x, y along +z, 0 until it is in) and its height `h`; o.rot turns the tap (anti-tiling), o.lo/o.hi clamp `l`.
 */
export function lazyTap(TSL, set, uv, o = {}) {
  const { texture, vec2, vec3, dot, clamp, mix, float } = TSL, a = o.rot ?? 0, ca = Math.cos(a), sa = Math.sin(a);
  const u = a ? vec2(uv.x.mul(ca).sub(uv.y.mul(sa)), uv.x.mul(sa).add(uv.y.mul(ca))).add(vec2(0.37, 0.61)) : uv, c = texture(set.c, u).rgb, n = texture(set.n, u);
  const l = mix(float(1), clamp(dot(c, vec3(0.2126, 0.7152, 0.0722)).div(set.meanL), o.lo ?? 0.4, o.hi ?? 1.8), set.ready), s = n.rg.mul(2).sub(1).mul(vec2(1, -1)).mul(set.ready);
  return { c, l, nxy: a ? vec2(s.x.mul(ca).add(s.y.mul(sa)), s.y.mul(ca).sub(s.x.mul(sa))) : s, h: n.b };
}
/** where the sets are served: the repo's web/tex/pbr from a page served over the checkout (the stages), or /tex/pbr/ in the app (its server serves web/ at the root and /sdk from web/sdk, so
 *  the address relative to this module misses there); the first whose pack.json answers. -> { base, pack } (pack null when neither answers) */
let BASE = null;
function baseOf(given) {
  if (given) return fetch(given + 'pack.json').then((r) => (r.ok ? r.json() : null)).catch(() => null).then((pack) => ({ base: given, pack }));
  return (BASE ??= (async () => { for (const b of [PBR_BASE, new URL('/tex/pbr/', import.meta.url).href]) { try { const r = await fetch(b + 'pack.json'); if (r.ok) return { base: b, pack: await r.json() }; } catch { /* the next */ } } return { base: PBR_BASE, pack: null }; })());
}
const lum = (m) => 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2];
/** the photo's albedo over its mean: its light and dark (and `hue` of its own hue) to multiply a fitted colour by */
function detailOf(TSL, set, c, hue) {
  const { vec3, dot, mix } = TSL, L = lum(set.mean), l = dot(c, vec3(0.2126, 0.7152, 0.0722)).div(L);
  return hue > 0 ? mix(vec3(l, l, l), c.div(vec3(...set.mean.map((v) => Math.max(v, 0.01)))), hue) : vec3(l, l, l);
}
export function pbrPlanar(TSL, set, xz, scale, o = {}) {
  const { texture, vec2 } = TSL, a = o.rotate ?? 0, uv = xz.div(scale);
  const tap = (u) => { const c = texture(set.c, u).rgb, n = texture(set.n, u); return { c, nxy: n.rg.mul(2).sub(1).mul(vec2(1, -1)), h: n.b }; };
  const A = tap(uv);
  if (!o.second) return { detail: detailOf(TSL, set, A.c, o.hue ?? 0.2), nxy: A.nxy, h: A.h };
  const ca = Math.cos(a), sa = Math.sin(a), u2 = vec2(uv.x.mul(ca).sub(uv.y.mul(sa)), uv.x.mul(sa).add(uv.y.mul(ca))).mul(o.second).add(vec2(0.37, 0.61)), B = tap(u2);
  const nb = vec2(B.nxy.x.mul(ca).add(B.nxy.y.mul(sa)), B.nxy.y.mul(ca).sub(B.nxy.x.mul(sa)));
  return { detail: detailOf(TSL, set, A.c.mul(B.c).sqrt(), o.hue ?? 0.2), nxy: A.nxy.add(nb).mul(0.6), h: A.h.add(B.h).mul(0.5) };
}
export function pbrTriplanar(TSL, set, p, n, scale, o = {}) {
  const { texture, vec2, vec3, abs, pow, normalize } = TSL, st = o.stretch ?? 1, k = o.strength ?? 1;
  const w0 = pow(abs(n), vec3(4, 4, 4)), w = w0.div(w0.x.add(w0.y).add(w0.z)).toVar('triW');
  const ux = vec2(p.z, p.y.div(st)).div(scale), uy = vec2(p.x, p.z).div(scale), uz = vec2(p.x, p.y.div(st)).div(scale);
  const cx = texture(set.c, ux).rgb, cy = texture(set.c, uy).rgb, cz = texture(set.c, uz).rgb, nx = texture(set.n, ux), ny = texture(set.n, uy), nz = texture(set.n, uz);
  const s = (t) => t.rg.mul(2).sub(1).mul(k);
  const c = cx.mul(w.x).add(cy.mul(w.y)).add(cz.mul(w.z)), h = nx.b.mul(w.x).add(ny.b.mul(w.y)).add(nz.b.mul(w.z));
  const tx = s(nx), ty = s(ny), tz = s(nz);
  const normal = normalize(n.add(vec3(0, tx.y, tx.x).mul(w.x)).add(vec3(ty.x, 0, ty.y.negate()).mul(w.y)).add(vec3(tz.x, tz.y, 0).mul(w.z)));
  return { detail: detailOf(TSL, set, c, o.hue ?? 0.2), normal, h };
}
