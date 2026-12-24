// THE PHOTO STONE ON BUILDINGS. Every stone surface the city facade (sdk/src/city/facade.js) and the masonry wall (kit/masonry.js) draw takes one of the photo sets we already have (web/tex/pbr, Library photo-*): the courses, the joints and each unit's own tone stay ours; the photo brings the stone's grain (its light and dark about its own mean, a little of its own hue) and its relief (its height into our height field, so the light finds it). It never sets a colour: the fitted colour stays the building's (the fit contract). A page without the sets (a fresh clone, the public site) draws as before. Sets are shared through pbr.js's page cache (lazyPbr keyed by id), so a page holds each set once, whichever walls, rocks or kits draw it: two 2K textures, about 45 MB on the GPU with mips. The buildings use two sets, both the rock family's own (rock_08 its gritstone, rock_boulder_dry its limestone), so a Dales page that already draws its rocks pays no texture memory for them. BUILDING_STONES[stone] { set, size (metres a tile covers), hue (the share of the photo's own hue), contrast (1 the photo's own light and dark; ashlar is smoother than rubble), flatten (0..1: how much of the photo's blotches, its stains and large patches, are taken out so only the fine grain stays: dressed stone is even), line } stoneSet(THREE, TSL, stone) the lazy set ({ c, n, ready, meanL } from lazyPbr) and its mean, or null for a stone with none (brick) stoneTap(TSL, S, uv, gx, gy, k, o) o.rot (radians, a node) and o.mirror (+1 or -1) turn the photo for this block or stone: each unit its own piece AND its own way up, so the grain never runs across a joint. { mul (vec3: multiply the stone's colour by it; 1 until the set is in), h (0..1 the photo's height; 0.5 until it is in) }: one tap of colour and one of normal+height with explicit gradients, so it may run inside an If (only stone pixels pay) and keep its mips across the per-stone offsets
import { lazyPbr } from '../terrain/pbr.js';

/** which photo each building stone takes (sets from web/tex/pbr; their credits in web/tex/pbr/SOURCES.md and the Library's photo-* items). size: the tile's real size on Poly Haven */
export const BUILDING_STONES = {
  gritstone:  { set: 'rock_08', size: 1.5, hue: 0.22, contrast: 0.85, flatten: 0, line: 'coarse bare gritstone: Dales rubble, barns, field walls, the church tower, rough footings' },
  limestone:  { set: 'rock_boulder_dry', size: 1.8, hue: 0.08, contrast: 0.55, flatten: 0.7, line: 'pale pitted weathered stone: dressed limestone, ashlar, quoins, the Cotswolds\' coursed stone' },
  sandstone:  { set: 'worn_rock_natural_01', size: 2.0, hue: 0.1, contrast: 0.6, flatten: 0.5, line: 'fine, even, warm yellow-brown sandstone with no joints of its own (Poly Haven Worn Rock Natural 01, CC0): warm Dales and Cotswold ashlar, dressings, quoins, lintels and copes' },
  travertine: { set: 'rock_boulder_dry', size: 1.3, hue: 0.1, contrast: 0.5, flatten: 0.6, line: 'its pits read as travertine\'s holes: Siena\'s stone bases, Tuscan and Roman dressed travertine' },
  flint:      { set: 'rock_01', size: 0.7, hue: 0.15, contrast: 0.7, flatten: 0, line: 'smooth water-worn stone: knapped and cobble flint nodules' },
};
/** the sets' mean albedo (linear; web/tex/pbr/pack.json) until pack.json is read */
const MEAN = { rock_08: [0.284, 0.2141, 0.1358], rock_boulder_dry: [0.4075, 0.3459, 0.2781], rock_01: [0.1896, 0.1541, 0.1151], worn_rock_natural_01: [0.4037, 0.2814, 0.1458] };
/** the facade's two slots: rough stone (rubble, a grey stone's blocks, footings) and dressed stone (warm ashlar, the old town's stone base, travertine) */
export const FACADE_STONES = { rough: 'gritstone', dressed: 'sandstone' };
/** the masonry wall's kinds (kit/masonry.js MASONRY_KINDS): brick takes none */
export const MASONRY_STONE = { coursed: 'limestone', ashlar: 'sandstone', travertine: 'travertine', rubble: 'gritstone', drystone: 'gritstone', flint: 'flint' };
/** every Library photo item the buildings may draw (lineage.madeOf) */
export const STONE_PHOTO_ITEMS = ['photo-rock-08', 'photo-rock-boulder-dry', 'photo-rock-01', 'photo-worn-rock-natural-01'];

export function stoneSet(THREE, TSL, stone) {
  const B = BUILDING_STONES[stone]; if (!B) return null;
  const S = lazyPbr(THREE, TSL, B.set, { mean: MEAN[B.set] });
  return { ...B, S, mean: MEAN[B.set] ?? [0.2, 0.2, 0.2] };
}
/** one tap: o.hue the share of the photo's own hue (default the stone's), o.contrast and o.flatten (default the stone's), o.lo / o.hi clamp its light and dark, o.rot / o.mirror turn it (see the header) */
export function stoneTap(TSL, B, uv, gx, gy, k, o = {}) {
  const { texture, vec2, vec3, float, dot, clamp, mix, cos, sin } = TSL, S = B.S, W = vec3(0.2126, 0.7152, 0.0722), ct = o.contrast ?? B.contrast ?? 1, fl = o.flatten ?? B.flatten ?? 0, mean = vec3(...B.mean.map((v) => Math.max(v, 0.02)));
  let u = uv, dx = gx, dy = gy;
  if (o.rot || o.mirror) {
    const m = o.mirror ?? float(1), c = o.rot ? cos(o.rot) : float(1), s = o.rot ? sin(o.rot) : float(0), R = (v) => vec2(v.x.mul(m).mul(c).sub(v.y.mul(s)), v.x.mul(m).mul(s).add(v.y.mul(c)));
    u = R(uv).toVar(); dx = R(gx).toVar(); dy = R(gy).toVar();
  }
  const c = texture(S.c, u).grad(dx, dy).rgb, n = texture(S.n, u).grad(dx, dy);
  const base = fl > 0 ? mix(mean, clamp(texture(S.c, u).grad(dx.mul(48), dy.mul(48)).rgb, 0.02, 1), fl) : mean;      // the photo's own large stains: the colour a few mips coarser, taken out in part
  const l = clamp(float(1).add(dot(c, W).div(fl > 0 ? dot(base, W).max(0.02) : S.meanL).sub(1).mul(ct)), o.lo ?? 0.6, o.hi ?? 1.45), own = clamp(float(1).add(c.div(base).sub(1).mul(ct)), 0.3, 2.2);
  const kk = k.mul(S.ready), m2 = mix(vec3(l, l, l), own, o.hue ?? B.hue);
  return { mul: mix(vec3(1, 1, 1), m2, kk), h: mix(float(0.5), n.b, S.ready) };
}
