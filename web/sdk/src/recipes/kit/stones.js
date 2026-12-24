// THE STONE FAMILY FOR THE GROUND: one recipe with a size ladder, never six. A kit part like the masonry wall: KIT_PARTS.stones writes loose stones strewn on the ground (a patch round the origin, or a strip along a route: a verge, a stream bank, the foot of a wall). Its members are the size classes (STONE_SIZES: how big, how many to a square metre, their own shape); the stone itself is the masonry kit's (MASONRY_KINDS: the colours, and for fallen wall stones the unit's own length and height), plus granite and river stones; the surface is the Library's stone by role (stone:limestone, stone:granite: grain, lichen, moss, dirt), fed with each stone's own tone, moss low where it meets the soil and a dark soil line where it is half-buried. Improve the masonry kinds or the Library's stone and every scatter follows (C15 `uses`). One stone: a sphere of directions pushed out to a superellipse (2 a pebble, 6 a dressed block), cut by random planes (angular: the quarried faces), dented by low lumps; flattened, tilted off its flat face, sunk in the soil (cells deep underground are left out). Each vertex carries uv.x the stone's own hash and `shade` its height over the ground as a share of its height. KIT_PARTS.stones (via parts.js) stoneMaterial(env, P) -> MeshStandardNodeMaterial (KIT_SHADERS.stones: a component slot { shader: 'stones' }) fitStones(ref) -> knobs ref.stones = cropStats(photo, box) (+.blobs = stoneBlobs(img, box)), size_m: { crop: metres across the crop }, words, light stoneBlobs(img, box) -> { count, cover, sizePx, px } the lighter blobs of a crop (stones on soil, water or grass) by a local threshold: how many, how much they cover, their median size Pure JavaScript (Worker, Node, page); the shader needs env.TSL.
import { clamp, add, sub, mul, unit, len, cross, UP, num, int, route, pathOf } from './shapes.js';
import { varier, wearOf } from './detail.js';
import { MASONRY_KINDS, KIT_SHADERS } from './masonry.js';
import { snowCoat } from '../../city/snow.js';
import { stackByRole, STACKS, projectKit } from '../../shading/index.js';
import { travertineStack } from '../../shading/arch-fit.js';
import { rgbOf, hexOf, lumaOf, satOf, hueOf, mixHex, toAlbedo, clampKnobs } from '../fit-stats.js';
import { mulberry32Raw } from '../../attrs/noise.js';

// ------------------------------------------------------------------------------------------------ the ladder (metres: a stone's long side), and the stones
// lo, hi the range of sizes; per stones to a square metre at density 1; ang how angular, flat how round (1) or slab-like, bury the share sunk in soil, seg [round, rings] at the hero level
export const STONE_SIZES = {
  grit:     { label: 'Grit', lo: 0.004, hi: 0.016, per: 3000, ang: 0.6, flat: 0.6, bury: 0.3, seg: [5, 3], words: ['grit', 'gravel', 'chippings', 'shingle'] },
  pebbles:  { label: 'Pebbles', lo: 0.02, hi: 0.07, per: 420, ang: 0.06, flat: 0.55, bury: 0.25, seg: [9, 5], words: ['pebble', 'pebbles', 'beach stones'] },
  cobbles:  { label: 'Cobbles', lo: 0.07, hi: 0.26, per: 40, ang: 0.15, flat: 0.68, bury: 0.25, seg: [11, 6], words: ['cobble', 'cobbles', 'river stones', 'stones'] },
  rubble:   { label: 'Rubble', lo: 0.12, hi: 0.45, per: 12, ang: 0.78, flat: 0.72, bury: 0.2, seg: [11, 6], words: ['rubble', 'scree', 'quarry', 'broken stone', 'talus'] },
  fallen:   { label: 'Fallen wall stones', lo: 0.25, hi: 0.6, per: 3.5, ang: 0.3, flat: 1, bury: 0.18, seg: [12, 6], block: true, words: ['fallen', 'tumbled', 'wall stones', 'ruin', 'collapsed wall'] },
  boulders: { label: 'Boulders', lo: 0.6, hi: 2.4, per: 0.22, ang: 0.45, flat: 0.72, bury: 0.3, seg: [20, 11], words: ['boulder', 'boulders', 'erratic', 'big rocks'] },
};
export const STONE_SIZE_IDS = Object.keys(STONE_SIZES);
// the masonry kit's stones (its colours and units) and two of the ground's own; role: which Library stone draws them
const pick = (k, role) => ({ label: MASONRY_KINDS[k].label, c1: MASONRY_KINDS[k].c1, c2: MASONRY_KINDS[k].c2, L: MASONRY_KINDS[k].L, H: MASONRY_KINDS[k].H, dressed: MASONRY_KINDS[k].shape === 0, role, from: k });
export const STONE_KINDS = {
  drystone: pick('drystone', 'stone:limestone'), rubble: pick('rubble', 'stone:limestone'), coursed: pick('coursed', 'stone:limestone'), ashlar: pick('ashlar', 'stone:limestone'), flint: pick('flint', 'stone:limestone'),
  travertine: pick('travertine', 'stone:travertine'),
  granite: { label: 'Granite', c1: '#a39e96', c2: '#7a756e', L: 0.45, H: 0.3, dressed: false, role: 'stone:granite' },
  river: { label: 'River stones', c1: '#9a958c', c2: '#6e6a63', L: 0.3, H: 0.2, dressed: false, role: 'stone:limestone' },
};
// the Library's rock stacks are written for an outcrop, so on a loose stone a joint or a grike (a dark line 2 to 8 cm wide) turned a whole cobble pitch black, the granite's mica speckle sat on every river stone as spots, and the lichen's yellow-green read as green blobs. A loose stone takes the stack without the outcrop's joints (a boulder keeps faint ones), the bedding paler, the lichen the pale grey crust of a Dales stone (the orange stays, small), the dark streaks halved; mica and feldspar only on granite
const OUTCROP = new Set(['joints', 'joint-colour', 'joint-bump', 'hair-zones', 'hairlines', 'hair-colour', 'hair-bump', 'grikes', 'grike-colour', 'grike-bump']);
export function looseStoneStack(st, P = {}) {
  if (P.kind === 'travertine') return st;      // its black lichen, pits and streaks are the stone: none of the outcrop fixes below
  const big = P.size === 'boulders', granite = P.kind === 'granite';
  const layers = (st.layers ?? []).filter((L) => (big ? !/^grike/.test(L.name) : !OUTCROP.has(L.name)) && (granite || !['mica', 'feldspar'].includes(L.name))).map((L) => {
    if (big && /^(joint|hair)-colour$/.test(L.name)) return { ...L, amount: (L.amount ?? 1) * 0.45 };
    if (L.name === 'bedding-colour') return { ...L, ramp: [[0, '#a8a397'], [1, '#ffffff']] };
    if (L.name === 'lichen-colour') return { ...L, color: '#b5b3a6' };
    if (L.name === 'streaks') return { ...L, amount: (L.amount ?? 1) * 0.5 };
    return L;
  });
  return { ...st, layers };
}
export const STONE_KIND_IDS = Object.keys(STONE_KINDS);
const STACK_OF = { 'stone:limestone': 'rock-limestone', 'stone:granite': 'rock-granite', 'stone:travertine': 'travertine' };
const enumOf = (def, options, desc) => ({ type: 'enum', default: def, options, desc });

// ------------------------------------------------------------------------------------------------ seeded numbers
const hashU = (s, k) => { let h = Math.imul((s | 0) ^ 0x2c9277b5, 0x9e3779b1) ^ Math.imul((k | 0) + 0x632be5ab, 0x85ebca77); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15; return (h >>> 0) / 4294967296; };
const rngOf = (seed) => { let a = (seed * 2654435761) >>> 0 || 1; return mulberry32Raw(a); };
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a || 1e-9), 0, 1); return t * t * (3 - 2 * t); };
const dirOf = (r) => { const z = r() * 2 - 1, a = r() * Math.PI * 2, s = Math.sqrt(1 - z * z); return [s * Math.cos(a), z, s * Math.sin(a)]; };

/** the size class, kind and shape numbers a set of knobs comes to (pure: the tests and the fit read it) */
export function stoneSpec(P) {
  const Z = STONE_SIZES[P.size] ?? STONE_SIZES.cobbles, K = STONE_KINDS[P.kind] ?? STONE_KINDS.drystone, W = wearOf(P);
  return { Z, K, W, ang: clamp((P.angular >= 0 ? P.angular : Z.ang) + W.D * 0.3, 0, 1), flat: P.flat >= 0 ? clamp(P.flat, 0.2, 1) : Z.flat, bury: P.buried >= 0 ? P.buried : Z.bury, lo: Z.lo * P.scale, hi: Z.hi * P.scale };
}

// ------------------------------------------------------------------------------------------------ one stone
/** a stone into the Part at at over the ground at height g0: dims [a, b, c] half-sizes, rot (yaw, tilt x, tilt z), sh its shape { p superellipse power, planes [[n, h]], lumps [[dir, w]] }, n0 the stone's hash */
function stoneInto(b, at, g0, dims, rot, sh, h0, seg, rings, crease, label) {
  const [ya, rx, rz] = rot, cy = Math.cos(ya), sy = Math.sin(ya), cx = Math.cos(rx), sx = Math.sin(rx), cz = Math.cos(rz), sz = Math.sin(rz), H = dims[1] * 2, ph = h0 * 6.283;
  const turnP = (p) => { let [x, y, z] = p; [y, z] = [y * cx - z * sx, y * sx + z * cx]; [x, y] = [x * cz - y * sz, x * sz + y * cz]; return [x * cy + z * sy + at[0], y + at[1], z * cy - x * sy + at[2]]; };
  const P = sh.p, inv = -1 / P;
  b.grid(rings + 1, seg, (i, j) => {
    const la = -Math.PI / 2 + (Math.PI * i) / rings, lo = (Math.PI * 2 * j) / seg + ph, cl = Math.cos(la), d = [cl * Math.cos(lo), Math.sin(la), cl * Math.sin(lo)];
    let r = P === 2 ? 1 : Math.pow(Math.abs(d[0]) ** P + Math.abs(d[1]) ** P + Math.abs(d[2]) ** P, inv);
    for (const [n, h] of sh.planes) { const c = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; if (c > 1e-3) r = Math.min(r, h / c); }
    let k = 1; for (const [m, w, e] of sh.lumps) { const c = d[0] * m[0] + d[1] * m[1] + d[2] * m[2]; k += w * ((c > 0 ? c ** e : 0) - 0.5 / (e + 1)); }
    r *= k; return turnP([d[0] * r * dims[0], d[1] * r * dims[1], d[2] * r * dims[2]]);
  }, { closed: true, part: label, crease, uv: [h0, 0, h0, 1], shadeAt: (p) => clamp((p[1] - g0) / Math.max(1e-4, H), 0, 1), skip: (cell) => cell.c[1] < g0 - 0.3 * H - 0.005 });
}

// ------------------------------------------------------------------------------------------------ the part
export const STONES_PART = {
  label: 'Stones', path: true, ownWear: true,
  tags: ['stones', 'stone', 'grit', 'gravel', 'pebbles', 'pebble', 'cobbles', 'cobble', 'rubble', 'scree', 'boulder', 'boulders', 'rocks', 'loose stones', 'fallen stones', 'wall stones', 'river stones', 'stream bed', 'verge', 'ground', 'ruin', 'moss', 'lichen'],
  desc: 'Loose stones strewn on the ground, one recipe with a size ladder: grit, pebbles, cobbles, rubble, fallen wall stones and boulders; rounded river stones to angular quarried ones, flattened, tilted, half-buried in the soil, gathered in drifts, mossy low and lichened with age. The stone is the masonry kit\'s (its colours, and a fallen wall stone is its unit) and its surface the Library\'s limestone or granite.',
  schema: {
    size: enumOf('cobbles', STONE_SIZE_IDS, 'the size class: grit, pebbles, cobbles, rubble, fallen wall stones or boulders'),
    kind: enumOf('drystone', STONE_KIND_IDS, 'which stone: the masonry kit\'s (dry-stone, rubble, coursed, ashlar, flint) or granite and river stones'),
    layout: enumOf('patch', ['patch', 'strip'], 'a patch round the origin, or a strip along the route (a verge, a stream bank, the foot of a wall)'),
    radius: num(1.5, 'radius of the patch', 0.1, 40, 'm'), route: route([[-4, 0], [4, 0]], 'the line a strip follows (plan, metres)'), width: num(1.2, 'width of the strip', 0.1, 16, 'm'),
    bias: num(0, 'where across the strip they gather: -1 its left edge, 1 its right (the foot of a wall, a verge by the road)', -1, 1),
    density: num(1, 'how many: the size\'s own count to the square metre times this', 0, 4), max: int(1200, 'at most this many stones (the triangle budget)', 1, 4000),
    scale: num(1, 'the size of a stone, relative to its class', 0.3, 3), sorting: num(0.3, 'how alike the sizes are: 0 a few big among many small, 1 all about the same (river-sorted)', 0, 1),
    angular: num(-1, 'shape: 0 rounded river stones to 1 angular quarried ones (-1: the class\'s own)', -1, 1), flat: num(-1, 'how flat: 0.2 slabs to 1 round (-1: the class\'s own)', -1, 1),
    buried: num(-1, 'how far each sits in the soil, a share of its height (-1: the class\'s own)', -1, 0.8), clump: num(0.55, 'how much they gather in drifts and heaps (0: evenly strewn)', 0, 1),
    tumble: num(0.25, 'how far they lie tilted off their flat face', 0, 1),
    moss: num(0.45, 'moss low on each stone where it meets the soil, and over the top with neglect', 0, 1), lichen: num(0.5, 'lichen crusts, more with age', 0, 1),
    hue: num(0, 'colour shift: cool and grey (-1) to warm, orange and honey (+1)', -1, 1), tone: num(0.5, 'light (1) or dark (0)', 0, 1),
  },
  build(b, P, x) {
    const V = varier(P), S = stoneSpec(P), { Z, K } = S, lab = x.as('body').label, rnd = rngOf((P.seed | 0) * 7 + 3), q = x.card ? 0.3 : x.q;
    // the ground it covers: a patch, or a strip along the route
    const strip = P.layout === 'strip' || !!x.path, pts = strip ? pathOf(P, x.path) : null, acc = [0];
    if (pts) for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + len(sub(pts[i], pts[i - 1])));
    const L = pts ? acc[acc.length - 1] : 0, R = V(1, P.radius), area = pts ? L * P.width : Math.PI * R * R;
    const spot = () => {
      if (!pts) { const a = rnd() * Math.PI * 2, r = R * Math.sqrt(rnd()); return { p: [Math.cos(a) * r, 0, Math.sin(a) * r], edge: r / R }; }
      const d = rnd() * L; let j = 0; while (j < pts.length - 2 && acc[j + 1] < d) j++; const f = (d - acc[j]) / Math.max(1e-6, acc[j + 1] - acc[j]), t = unit(sub(pts[j + 1], pts[j])), s = unit(cross(UP, [t[0], 0, t[2]]));
      let u = rnd(); if (P.bias > 0) u = 1 - Math.pow(1 - u, 1 + 3 * P.bias); else if (P.bias < 0) u = Math.pow(u, 1 - 3 * P.bias);
      const o = (u - 0.5) * P.width, p = add(add(pts[j], mul(sub(pts[j + 1], pts[j]), f)), mul(s, o)); return { p, edge: Math.abs(u - 0.5) * 2 };
    };
    // drifts: a smooth field with its own wavelength; stones gather where it is high
    const lam = Math.max(0.3, Math.sqrt(S.lo * S.hi) * 14), ph = [rnd() * 9, rnd() * 9, rnd() * 9], drift = (p) => 0.5 + 0.22 * Math.sin(p[0] / lam * 2.1 + ph[0]) * Math.sin(p[2] / lam * 1.7 + ph[1]) + 0.28 * Math.sin((p[0] * 0.6 - p[2] * 0.8) / lam * 1.3 + ph[2]);
    const want = Math.max(0, Math.min(P.max, Math.round(Z.per * P.density * area))), cell = S.hi * 1.2, grid = new Map(), key = (i, k) => i * 73856093 ^ k * 19349663, list = [];
    const near = (p, rad) => { const ci = Math.floor(p[0] / cell), ck = Math.floor(p[2] / cell); for (let i = ci - 1; i <= ci + 1; i++) for (let k = ck - 1; k <= ck + 1; k++) for (const o of grid.get(key(i, k)) ?? []) if (Math.hypot(o.p[0] - p[0], o.p[2] - p[2]) < (o.r + rad) * 0.62) return true; return false; };
    for (let t = 0; list.length < want && t < want * 8; t++) {
      const { p, edge } = spot(); if (rnd() > (1 - 0.85 * sstep(0.62, 1, edge)) * Math.pow(sstep(0.2, 0.8, drift(p)) * 0.9 + 0.1, P.clump * 2)) continue;
      // the size: many small, a few big (sorting draws them toward the middle of the class)
      const u = Math.pow(rnd(), 1.8), s0 = S.lo * Math.pow(S.hi / S.lo, u), s = Math.exp(Math.log(s0) * (1 - P.sorting) + Math.log(Math.sqrt(S.lo * S.hi)) * P.sorting);
      let dims;
      if (Z.block) { const m = s / Math.max(K.L, 0.1); dims = [K.L * m * 0.5 * (0.85 + 0.3 * rnd()), Math.max(K.H * m * 0.5, s * 0.17) * (0.85 + 0.3 * rnd()), K.L * m * 0.3 * (0.8 + 0.4 * rnd())]; }
      else dims = [s * 0.5, s * 0.5 * S.flat * (0.78 + 0.3 * rnd()), s * 0.5 * (0.6 + 0.35 * rnd())];
      const rad = Math.max(dims[0], dims[2]); if (near(p, rad)) continue;
      const g = key(Math.floor(p[0] / cell), Math.floor(p[2] / cell)); if (!grid.has(g)) grid.set(g, []); const o = { p, r: rad, dims, h: rnd() }; grid.get(g).push(o); list.push(o);
    }
    // the hero ladder against the budget: fewer segments when there are many stones
    const est = list.length * Z.seg[0] * Z.seg[1] * 2 * q * q, f = Math.min(1, Math.sqrt(90000 / Math.max(1, est)));
    const seg = Math.max(4, Math.round(Z.seg[0] * q * f)), rings = Math.max(2, Math.round(Z.seg[1] * q * f)), crease = Z.block ? 0.62 : 1.25 - 0.75 * S.ang;
    const dressed = Z.block && K.dressed, small = Math.sqrt(S.lo * S.hi);
    list.forEach((o, n) => {
      if (x.card && Math.max(...o.dims) * 2 < small * 0.7) return;
      const r2 = rngOf((P.seed | 0) * 131 + n * 7 + 11), planes = [], lumps = [], nPl = Math.round((Z.block ? 2 : 3) + S.ang * 7);
      for (let k = 0; k < nPl; k++) { const d = dirOf(r2); planes.push([d, 1 - S.ang * (0.12 + 0.32 * r2()) - (Z.block ? 0.04 : 0)]); }
      const la = (Z.block ? 0.06 : (P.size === 'boulders' ? 0.42 : 0.3) * (1 - 0.5 * S.ang)) * (0.6 + 0.8 * r2()); for (let k = 0; k < 4; k++) lumps.push([dirOf(r2), la * (r2() * 2 - 0.8), 2 + Math.floor(r2() * 4)]);
      const pw = Z.block ? (dressed ? 8 : 4.5) : 2 + S.ang * 0.6, tip = P.tumble * (Z.block ? 0.55 + S.W.D * 0.6 : 0.5), rot = [r2() * Math.PI * 2, (r2() - 0.5) * tip, (r2() - 0.5) * tip];
      const lift = o.dims[1] * (1 - 2 * S.bury) - (Z.block ? 0 : o.dims[1] * 0.05);
      stoneInto(b, [o.p[0], o.p[1] + lift, o.p[2]], o.p[1], o.dims, rot, { p: pw, planes, lumps }, o.h, x.card ? 4 : seg, x.card ? 2 : rings, crease, lab);
    });
  },
};

/* the named presets */
export const STONE_PRESETS = {
  'River cobbles': { desc: 'Rounded grey cobbles left on a stream bank, sorted by the water, a little moss low: the Swale below the fells.', size: 'cobbles', kind: 'river', sorting: 0.55, clump: 0.6, moss: 0.2, buried: 0.2, density: 1.6 },
  Pebbles: { desc: 'Small smooth pebbles, flat and round, strewn thick: a beach or a dry stream bed.', size: 'pebbles', kind: 'river', sorting: 0.6, density: 1.5, radius: 0.8 },
  'Gravel and grit': { desc: 'Grit and chippings on the soil: a farm track, a yard, a path.', size: 'grit', kind: 'drystone', density: 1.5, radius: 0.6 },
  Rubble: { desc: 'Angular broken stone in heaps, quarried or fallen from a scar: scree at the foot of a crag.', size: 'rubble', kind: 'rubble', angular: 0.85, clump: 0.75, density: 1.4 },
  'Fallen wall stones': { desc: 'Dry-stone wall stones fallen and tumbled, half sunk in the turf, mossy and lichened: a field wall left to fall.', size: 'fallen', kind: 'drystone', tumble: 0.6, buried: 0.3, clump: 0.7, radius: 2.5, age: 0.7, damage: 0.4, care: 0.6, moss: 0.7 },
  'Mossy field stones': { desc: 'Old stones sunk half into the grass, furred with moss: a pasture, a churchyard edge.', size: 'cobbles', kind: 'drystone', angular: 0.4, buried: 0.5, density: 0.6, moss: 0.95, age: 0.8, care: 0.9 },
  Boulders: { desc: 'Granite boulders sitting in the ground, lichened and mossy at the foot: a moor, a glacial valley.', size: 'boulders', kind: 'granite', radius: 8, lichen: 0.8, moss: 0.5, age: 0.7, care: 0.5 },
  'Travertine blocks': { desc: 'Fallen blocks of dressed travertine, pitted and honey-coloured, half sunk in the grass: a Roman ruin or a Tuscan terrace left to go.', size: 'fallen', kind: 'travertine', tumble: 0.5, buried: 0.35, clump: 0.7, radius: 2.5, age: 0.75, damage: 0.4, care: 0.6, moss: 0.35 },
  'Verge stones': { desc: 'Stones along the edge of a lane, gathered toward the wall side of the verge.', layout: 'strip', size: 'cobbles', kind: 'drystone', width: 1.4, bias: -0.6, angular: 0.5, density: 0.9, age: 0.5, moss: 0.4 },
};

// ------------------------------------------------------------------------------------------------ the shader: the Library's stone, fed with each stone's own tone, moss low and the soil line
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
/** the kind's two colours and the soil's, linear, with the knobs hue and tone (the masonry wall's own shift, so a wall and its fallen stones match) */
export function stoneColours(P = {}) {
  const K = STONE_KINDS[P.kind] ?? STONE_KINDS.drystone, tone = 0.7 + 0.6 * (P.tone ?? 0.5), hue = P.hue ?? 0, warm = [1.1, 1.12, 0.84], cool = [0.92, 0.96, 1.08];
  const shift = [0, 1, 2].map((i) => (1 + (warm[i] - 1) * Math.max(hue, 0)) * (1 + (cool[i] - 1) * Math.max(-hue, 0)) * tone), col = (h) => rgbOf(h).map((v, i) => clamp(lin(v) * shift[i], 0, 1));
  return { c1: col(K.c1), c2: col(K.c2), soil: rgbOf('#4a3d2e').map(lin), role: K.role };
}
export function stoneMaterial(env, P = {}) {
  const { THREE, TSL } = env, { attribute, uniform, float, vec3, mix, smoothstep, fract, max, clamp: cl, mx_noise_float } = TSL, W = projectKit(TSL).world(), C = stoneColours(P), u3 = (c) => uniform(new THREE.Color(c[0], c[1], c[2]));
  const care = clamp(+P.care || 0, 0, 1), wet = clamp(+P.wet || 0, 0, 1), age = clamp(+P.age || 0, 0, 1);
  const U = { c1: u3(C.c1), c2: u3(C.c2), soil: u3(C.soil), moss: uniform(clamp((P.moss ?? 0.45) * (0.55 + 0.6 * care) + wet * 0.15, 0, 1)), top: uniform(0.25 + 0.75 * care), wet: uniform(wet) };
  const h = attribute('uv', 'vec2').x, sh = attribute('shade', 'float'), n1 = mx_noise_float(W.p.mul(3.1)).mul(0.5).add(0.5);
  // each stone its own tone between the kind's two colours; the soil darkens it where it comes out of the ground
  const bed0 = mix(vec3(U.c1), vec3(U.c2), fract(h.mul(7.13))).mul(float(0.86).add(fract(h.mul(13.7)).mul(0.3))), soilK = float(1).sub(smoothstep(0.0, float(0.06).add(n1.mul(0.12)), sh)).toVar();
  const bedColour = mix(bed0, vec3(U.soil), soilK.mul(0.8)), low = float(1).sub(smoothstep(0.04, float(0.3).add(n1.mul(0.25)), sh));
  // moss: low where the stone meets the soil, and over the top only in patches (a stone furred all over read as a green blob);
  const mossWhere = cl(max(low.mul(0.95), smoothstep(0.6, 0.95, W.n.y).mul(U.top).mul(0.42)), 0, 1).mul(U.moss), role = C.role, reshape = (st) => looseStoneStack(st, P);
  const S = stackByRole({ THREE, TSL, shadingLayers: env.shadingLayers }, role, reshape(STACKS[STACK_OF[role]] ?? travertineStack()), { p: W.p, n: W.n, toView: W.toView, reshape, inputs: { bedColour, crevice: soilK.mul(0.7), mossWhere, mossA: vec3(0.032, 0.036, 0.014), mossB: vec3(0.085, 0.088, 0.036), ledge: float(0), convex: float(0), soil: soilK, dustColour: vec3(0.45, 0.4, 0.33), strataAxis: vec3(0, 1.1, 0) } });
  try { S.set?.('lichen-colour.amount', 0.75 * clamp((P.lichen ?? 0.5) * (0.4 + 0.8 * age), 0, 1)); S.set?.('orange.amount', 0.6 * clamp((P.lichen ?? 0.5) * age, 0, 1)); } catch (e) { void e; }
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.88, metalness: 0 }); mat.name = 'kit-stones-' + (P.kind ?? 'drystone');
  const dark = mix(float(1), float(0.6), U.wet.mul(float(1).sub(low.mul(0.3))));
  mat.colorNode = S.color.mul(dark); if (S.normalView) mat.normalNode = S.normalView; mat.roughnessNode = mix(S.roughness ?? float(0.88), float(0.3), U.wet.mul(0.8)); mat.userData.stack = S; mat.userData.stones = { uniforms: U };
  return snowCoat(env, mat);      // snow on their tops: the page's snow (city/snow.js)
}
// the component graph's hook: a material slot { shader: 'stones' } draws the stones (sdk/src/recipes/components/index.js reads KIT_SHADERS)
KIT_SHADERS.stones = (env, P) => stoneMaterial(env, P);

// ------------------------------------------------------------------------------------------------ the fit: knobs from a crop of the photo (the fit contract, sdk/src/recipes/fit.js)
/** the lighter blobs of a crop by a local threshold (stones on soil, water or grass): { count, cover (share of the crop), sizePx (median blob's long side, photo px), px: [w, h] } */
export function stoneBlobs(img, box = [0, 0, 1, 1], o = {}) {
  const Wd = img.width, Ht = img.height, D = img.data, x0 = Math.floor(box[0] * Wd), y0 = Math.floor(box[1] * Ht), x1 = Math.ceil(box[2] * Wd), y1 = Math.ceil(box[3] * Ht), cw = x1 - x0, ch = y1 - y0;
  const step = Math.max(1, Math.round(Math.sqrt((cw * ch) / (o.samples ?? 90000)))), gw = Math.ceil(cw / step), gh = Math.ceil(ch / step), Lm = new Float32Array(gw * gh), Gr = new Uint8Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const k = ((Math.min(y1 - 1, y0 + j * step)) * Wd + Math.min(x1 - 1, x0 + i * step)) * 4, c = [D[k] / 255, D[k + 1] / 255, D[k + 2] / 255]; Lm[j * gw + i] = lumaOf(c); Gr[j * gw + i] = c[1] > c[0] * 1.08 && c[1] > c[2] * 1.15 ? 1 : 0; }
  // the local mean over a window of about a fifteenth of the crop (an integral image), a stone pixel a margin above it and not green
  const I = new Float64Array((gw + 1) * (gh + 1)); for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) I[(j + 1) * (gw + 1) + i + 1] = Lm[j * gw + i] + I[j * (gw + 1) + i + 1] + I[(j + 1) * (gw + 1) + i] - I[j * (gw + 1) + i];
  const r = Math.max(2, Math.round(Math.max(gw, gh) / 15)), M = new Uint8Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const a = Math.max(0, i - r), b2 = Math.max(0, j - r), c2 = Math.min(gw, i + r + 1), d2 = Math.min(gh, j + r + 1), s = I[d2 * (gw + 1) + c2] - I[b2 * (gw + 1) + c2] - I[d2 * (gw + 1) + a] + I[b2 * (gw + 1) + a], m = s / ((c2 - a) * (d2 - b2)); M[j * gw + i] = !Gr[j * gw + i] && Lm[j * gw + i] > m + (o.margin ?? 0.03) ? 1 : 0; }
  const lab = new Int32Array(gw * gh), sizes = []; let cover = 0, id = 0;
  for (let s0 = 0; s0 < M.length; s0++) {
    if (!M[s0] || lab[s0]) continue; id++; const st = [s0]; lab[s0] = id; let n = 0, ax = 1e9, bx = -1e9, ay = 1e9, by = -1e9;
    while (st.length) { const v = st.pop(), vi = v % gw, vj = (v - vi) / gw; n++; ax = Math.min(ax, vi); bx = Math.max(bx, vi); ay = Math.min(ay, vj); by = Math.max(by, vj);
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ni = vi + di, nj = vj + dj; if (ni < 0 || nj < 0 || ni >= gw || nj >= gh) continue; const w = nj * gw + ni; if (M[w] && !lab[w]) { lab[w] = id; st.push(w); } } }
    if (n >= 3) { sizes.push(Math.max(bx - ax + 1, by - ay + 1) * step); cover += n; }
  }
  sizes.sort((a, b) => a - b);
  return { count: sizes.length, cover: +(cover / M.length).toFixed(3), sizePx: sizes.length ? sizes[Math.floor(sizes.length * 0.6)] : 0, px: [cw, ch] };
}
/** the stones' knobs from a crop: ref.stones (cropStats, with .blobs from stoneBlobs), size_m.crop (metres across the crop), words. Colours from the crop unless the words name a stone. */
export function fitStones(ref = {}) {
  const C = ref.stones, out = {}, words = String(ref.words ?? '').toLowerCase(); if (!C && !words) return out;
  // the size class: the words first, else the blobs' size in metres
  const byWord = STONE_SIZE_IDS.find((k) => STONE_SIZES[k].words.some((w) => words.includes(w))); let sizeM = null;
  if (C?.blobs?.sizePx && ref.size_m?.crop) sizeM = (C.blobs.sizePx / C.blobs.px[0]) * ref.size_m.crop;
  out.size = byWord ?? (sizeM == null ? 'cobbles' : sizeM < 0.018 ? 'grit' : sizeM < 0.07 ? 'pebbles' : sizeM < 0.3 ? 'cobbles' : sizeM < 0.6 ? 'rubble' : 'boulders');
  const Z = STONE_SIZES[out.size]; if (sizeM != null) out.scale = sizeM / Math.sqrt(Z.lo * Z.hi);
  const named = STONE_KIND_IDS.find((k) => words.includes(k) || (k === 'drystone' && /limestone|gritstone|dry.?stone/.test(words)) || (k === 'ashlar' && /sandstone/.test(words)));
  if (/angular|quarr|broken|scree|sharp/.test(words)) out.angular = 0.8; else if (/river|round|smooth|water.?worn|beach/.test(words)) out.angular = 0.05;
  if (C) {
    // the stones' colour: the lighter half of the crop's clusters that are not green (grass) or blue (water, sky), weighted by share
    const cs = (C.colours ?? []).filter((c) => { const hu = hueOf(c.hex); return !(c.sat > 0.22 && hu > 65 && hu < 170) && !(c.sat > 0.18 && hu > 185 && hu < 260); }).sort((a, b) => b.luma - a.luma);
    const top = cs.slice(0, Math.max(1, Math.ceil(cs.length / 2))), w = top.reduce((a, c) => a + c.share, 0) || 1, mean = hexOf([0, 1, 2].map((i) => top.reduce((a, c) => a + rgbOf(c.hex)[i] * c.share, 0) / w));
    const stone = toAlbedo(mean, 0.65, ref.light), rgb = rgbOf(stone), warmth = rgb[0] - rgb[2];
    out.kind = named ?? (satOf(stone) < 0.09 ? (lumaOf(stone) < 0.3 ? 'river' : 'drystone') : warmth > 0.2 ? 'ashlar' : 'drystone');
    const K = STONE_KINDS[out.kind], kl = (lumaOf(K.c1) + lumaOf(K.c2)) / 2, kw = (rgbOf(K.c1)[0] - rgbOf(K.c1)[2] + rgbOf(K.c2)[0] - rgbOf(K.c2)[2]) / 2;
    out.tone = clamp(((lumaOf(stone) / Math.max(0.05, kl)) - 0.7) / 0.6, 0, 1); out.hue = clamp((warmth - kw) * 2.5, -1, 1);
    // moss: the share of the crop that is a dull olive green low among the stones
    const moss = (C.colours ?? []).filter((c) => { const hu = hueOf(c.hex); return hu > 45 && hu < 120 && c.sat > 0.18 && c.luma < 0.45; }).reduce((a, c) => a + c.share, 0); out.moss = clamp(0.15 + moss * 2.2, 0, 1);
    // how many: the cover the blobs show against the cover the class has at density 1 (stones a little under their long side across, as ellipses)
    if (C.blobs?.cover != null) { const s = Math.sqrt(Z.lo * Z.hi) * (out.scale ?? 1), cover1 = Z.per * Math.PI * (s * 0.5) * (s * 0.4); out.density = clamp(C.blobs.cover / Math.max(0.02, cover1), 0.1, 4); out.clump = clamp(0.25 + (C.contrast ?? 0.1) * 1.5, 0, 0.9); }
    void mixHex;
  } else if (named) out.kind = named;
  return clampKnobs(STONES_PART.schema, out);
}
