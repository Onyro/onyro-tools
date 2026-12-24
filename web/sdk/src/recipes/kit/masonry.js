// THE MASONRY WALL SYSTEM: one wall drawn along a line and one masonry shader, never a brick-only wall. The members are kinds of the same wall: brick (Siena, England), coursed stone (the Cotswolds), ashlar (Tuscan sandstone), rubble in lime, dry-stone (village and field walls, no mortar) and flint. A kind is data (MASONRY_KINDS): unit size, bond, joint, the shape of a unit (a rectangle in courses or a stone of a Voronoi field), colours, relief; the knobs move it (bond, unit scale, mortar, hue, tone, tint or the page's palette) and the Age and Wear attributes read on it (age: soot and lichen, wet: damp at the foot, care: moss on the top and at the foot, damage: units gone, the top broken). KIT_PARTS.wall (parts.js): the geometry, pure JS on the hard-surface kit's Part (Worker, Node, page): a battered body along the route, end caps, a coping (flat, brick on edge, stones on edge, rounded, tile), the top broken by damage. Roles: body (the wall) and frame (the coping). Every brick or stone is the shader's, so a wall is a few hundred triangles at any length. masonryMaterial(env, P, slot) -> MeshStandardNodeMaterial slot 'body' | 'coping'. All kinds share one shader: the kind, bond and colours are uniforms; the pattern is in the wall's own frame (local position along the face), so a moved or turned wall keeps its courses. Far away a unit smaller than about two pixels fades to the wall's average colour (no shimmer). KIT_SHADERS.masonry: the hook the component graph names in a material slot ({ shader: 'masonry', part: 'body' }), so Add places it like any kit component. Patterns: running, English, Flemish and stack bond from the courses; random coursing by jittered joints; stones from a stretched Voronoi field (F2 - F1 for the joints), flint as round nodules in lime. The bump is the screen-space surface gradient (as the city facade and sdk/src/shading/bump.js). Not yet: the Poly Haven near-detail maps and silhouette relief (the notebook's To-do).
import { clamp, add, sub, mul, unit, UP, num, along, pathOf, route, sidesOf } from './shapes.js';
import { cube, varier, wearOf } from './detail.js';
import { detailStoneMaterial, fromMasonry, tileTextures, frameOf } from '../../detail/index.js';
import { snowCoat } from '../../city/snow.js';
import { roleSurface } from '../../shading/index.js';
import { travertineReshape, TRAVERTINE_DEFAULTS } from '../../shading/arch-fit.js';
import { stoneSet, stoneTap, BUILDING_STONES, MASONRY_STONE, STONE_PHOTO_ITEMS } from './stone-photo.js';
/* what the wall is made of beyond its own shader (C15 `uses`): the close detail layer's laid stone for rubble and dry-stone, and the CC0 photo stone sets on every stone kind */
export const MASONRY_USES = ['detail:drystone', 'detail:coursed-rubble', ...STONE_PHOTO_ITEMS];
/** the photo stone a wall's slot draws (kit/stone-photo.js): the knob `photo` ('auto': the kind's own; a stone of BUILDING_STONES; 'none'), never on brick, a brick or tile coping or rounded lime */
export function photoStoneOf(P = {}, slot = 'body') {
  if (P.photo === 'none') return null; const cop = copingOf({ coping: 'kind', ...P, kind: P.kind ?? 'brick' });
  if (slot === 'coping' && ['brick-on-edge', 'tile', 'rounded', 'none'].includes(cop)) return null;
  return BUILDING_STONES[P.photo] ? P.photo : MASONRY_STONE[P.kind ?? 'brick'] ?? null;
}

// ------------------------------------------------------------------------------------------------ the kinds (metres; colours sRGB)
// shape 0 rectangles in courses, 1 stones (Voronoi); L, H a unit's face; joint the mortar joint; bond 0 running, 1 English, 2 Flemish, 3 stack, 4 random coursing; lenVar the random joints;
// stretch a stone's width over its height; nodule 1 = flint (round stones in lime); dry 1 = no mortar (dark gaps); relief how far a unit stands proud (m); bevel how round its arrises are (m)
export const MASONRY_KINDS = {
  brick:    { label: 'Brick', shape: 0, L: 0.215, H: 0.065, joint: 0.01, bond: 0, lenVar: 0, stretch: 1, nodule: 0, dry: 0, relief: 0.004, bevel: 0.008, rough: 0.86, c1: '#a85a3c', c2: '#8a4632', mortar: '#bdb4a3', coping: 'brick-on-edge' },
  coursed:  { label: 'Coursed stone', shape: 0, L: 0.42, H: 0.16, joint: 0.012, bond: 4, lenVar: 0.9, stretch: 1, nodule: 0, dry: 0, relief: 0.012, bevel: 0.03, rough: 0.9, c1: '#b4a382', c2: '#958569', mortar: '#c9bfa6', coping: 'flat' },
  ashlar:   { label: 'Ashlar', shape: 0, L: 0.62, H: 0.3, joint: 0.006, bond: 0, lenVar: 0.15, stretch: 1, nodule: 0, dry: 0, relief: 0.004, bevel: 0.012, rough: 0.82, c1: '#c9a878', c2: '#b48f60', mortar: '#cdbf9f', coping: 'flat' },
  rubble:   { label: 'Rubble', shape: 1, L: 0.3, H: 0.2, joint: 0.03, bond: 0, lenVar: 0, stretch: 1.4, nodule: 0, dry: 0, relief: 0.02, bevel: 0.05, rough: 0.92, c1: '#9d968a', c2: '#857c70', mortar: '#c4baa6', coping: 'rounded' },
  drystone: { label: 'Dry-stone', shape: 1, L: 0.4, H: 0.12, joint: 0.02, bond: 0, lenVar: 0, stretch: 2.2, nodule: 0, dry: 1, relief: 0.03, bevel: 0.04, rough: 0.94, c1: '#9a9488', c2: '#7f7a70', mortar: '#3a3631', coping: 'stones-on-edge' },
  travertine: { label: 'Travertine', shape: 0, L: 0.56, H: 0.27, joint: 0.008, bond: 0, lenVar: 0.2, stretch: 1, nodule: 0, dry: 0, relief: 0.005, bevel: 0.014, rough: 0.84, c1: '#d3c4a4', c2: '#bfa77f', mortar: '#cfc3a8', coping: 'flat', role: 'stone:travertine' },      // Tuscan and Roman dressed travertine: blocks in courses, the Library's stone:travertine (pits, beds, streaks, black lichen) laid over each block's tone
  flint:    { label: 'Flint', shape: 1, L: 0.11, H: 0.09, joint: 0.035, bond: 0, lenVar: 0, stretch: 1.2, nodule: 1, dry: 0, relief: 0.012, bevel: 0.03, rough: 0.6, c1: '#3b3c42', c2: '#5d5a55', mortar: '#d2cab8', coping: 'brick-on-edge' },
};
export const MASONRY_KIND_IDS = Object.keys(MASONRY_KINDS);
const COPINGS = ['kind', 'none', 'flat', 'brick-on-edge', 'stones-on-edge', 'rounded', 'tile'], BONDS = ['kind', 'running', 'english', 'flemish', 'stack', 'random'];
const enumOf = (def, options, desc) => ({ type: 'enum', default: def, options, desc });
const copingOf = (P) => (P.coping === 'kind' ? MASONRY_KINDS[P.kind]?.coping ?? 'flat' : P.coping);

// ------------------------------------------------------------------------------------------------ the wall: geometry
export const WALL_PART = {
  label: 'Masonry wall', path: true, ownWear: true,
  tags: ['wall', 'walls', 'masonry', 'brick wall', 'brick', 'stone wall', 'dry stone wall', 'dry-stone wall', 'drystone', 'field wall', 'garden wall', 'boundary wall', 'boundary', 'village wall', 'rubble', 'flint', 'flint wall', 'ashlar', 'coursed stone', 'cotswold', 'sandstone', 'travertine', 'tuscan', 'siena', 'coping', 'parapet', 'enclosure'],
  desc: 'A masonry wall along a route: brick, coursed stone, ashlar, travertine, rubble, dry-stone or flint, one shader for all of them, with its bond, unit size and mortar as knobs, a battered body, a coping and a top that breaks with damage.',
  schema: {
    kind: enumOf('brick', MASONRY_KIND_IDS, 'what it is built of: brick, coursed stone, ashlar, travertine, rubble, dry-stone or flint'),
    route: route([[0, 0], [3, 0.4], [6, 0]], 'the line the wall follows (plan, metres)'),
    height: num(1.4, 'height of the wall body above the ground', 0.3, 4, 'm'), thickness: num(0.34, 'thickness at the foot', 0.1, 1.2, 'm'), batter: num(0, 'how much thinner it is at the top (a share; dry-stone walls lean in)', 0, 0.6),
    coping: enumOf('kind', COPINGS, 'the top: the kind\'s own, none, a flat stone, bricks on edge, stones on edge, rounded lime, or tiles'), copingHeight: num(0.11, 'height of the coping', 0.03, 0.4, 'm'),
    bond: enumOf('kind', BONDS, 'how units are laid: the kind\'s own, running, English, Flemish, stack or random coursing'), unitScale: num(1, 'the size of a brick or stone, relative to the kind\'s', 0.5, 2.5),
    mortar: num(1, 'joint width, relative (0: dry, the stones touch)', 0, 2.5), relief: num(1, 'how far units stand proud, relative', 0, 3),
    hue: num(0, 'colour shift: cool and grey (-1) to warm, orange and honey (+1)', -1, 1), tone: num(0.5, 'light (1) or dark (0)', 0, 1), colours: enumOf('own', ['own', 'palette'], 'the kind\'s own colours, or tinted by the page\'s palette (its wall colours)'),
    photo: enumOf('auto', ['auto', 'none', ...Object.keys(BUILDING_STONES)], 'the photographed stone\'s grain on each unit: the kind\'s own, none, or a stone (gritstone, limestone, travertine, flint)'),
    photoMix: num(0.85, 'how much of the photo\'s grain shows (its light and dark, its relief)', 0, 1), photoScale: num(1, 'the photo\'s scale, relative to the stone\'s real size', 0.4, 2.5),
  },
  build(b, P, x) {
    const V = varier(P), W = wearOf(P), pts0 = pathOf(P, x.path), H = V(1, P.height, 0.5), t = P.thickness, tTop = t * (1 - P.batter), cop = copingOf(P), cH = cop === 'none' ? 0 : P.copingHeight;
    // samples along the route: a broken top needs them every 0.4 m; a whole wall keeps the route's own points (a straight wall is one quad a side)
    const broken = W.D > 0.02, S = broken ? along(pts0, 0.4).pts.map((q) => q.p) : pts0, sd = sidesOf(S), n = S.length;
    const top = S.map((p, i) => { if (!broken) return H; const u = i / Math.max(1, n - 1), k = Math.sin(u * 17.3 + V.h(5) * 6) * 0.5 + Math.sin(u * 41.1 + V.h(6) * 6) * 0.5; return H * (1 - W.D * 0.55 * clamp(k * 1.4 - 0.2, 0, 1)) - (V.h(30 + i) < W.D * 0.3 ? cH + 0.08 : 0); });
    const y0 = -0.12, body = x.as('body'), cope = x.as('frame'), pt = (i, side, w, y) => { const p = S[i], s = sd[i]; return [p[0] + s[0] * side * w / 2, p[1] + y, p[2] + s[2] * side * w / 2]; };
    // the body: a closed section (right foot, right top, left top, left foot) swept along the samples, as plate() in shapes.js
    b.grid(n, 4, (i, j) => pt(i, j < 2 ? -1 : 1, j === 1 || j === 2 ? tTop : t, j === 1 || j === 2 ? top[i] : y0), { closed: true, part: body.label, crease: 0.5, out: null });
    for (const [i, dir] of [[0, -1], [n - 1, 1]]) { const tg = unit(sub(S[Math.min(n - 1, Math.max(0, i + dir))], S[i])), far = sub(S[i], mul(tg, (i === 0 ? 1 : -1) * 3));
      b.grid(2, 2, (a, c) => pt(i, c === 0 ? -1 : 1, a === 0 ? t : tTop, a === 0 ? y0 : top[i]), { part: body.label, out: far }); }
    if (x.card || cop === 'none' || cH <= 0) return;
    // the coping on the top
    const wide = cop === 'tile' ? tTop + 0.12 : cop === 'stones-on-edge' ? tTop * 0.92 : cop === 'rounded' ? tTop : tTop + 0.05;
    if (cop === 'stones-on-edge' && x.q > 0.5) {
      // stones set on edge across the top, each its own height and lean: the dry-stone wall's cope
      const A = along(pts0, 0.11), side0 = sidesOf(A.pts.map((q) => q.p));
      A.pts.forEach((q, k) => { if (V.h(200 + k) < W.D * 0.35) return; const i = Math.min(n - 1, Math.round((k / Math.max(1, A.pts.length - 1)) * (n - 1))), s = side0[k], tg = q.t, h = cH * (0.75 + 0.6 * V.h(300 + k)), th = 0.05 + 0.05 * V.h(400 + k), lean = (V.h(500 + k) - 0.5) * 0.35;
        const up = unit(add(UP, mul(tg, lean))), M = [tg[0], up[0], s[0], q.p[0], tg[1], up[1], s[1], q.p[1] + top[i] - 0.02, tg[2], up[2], s[2], q.p[2]];
        b.push(M); cube(b, [-th / 2, 0, -wide / 2 * (0.85 + 0.15 * V.h(600 + k))], [th / 2, h, wide / 2 * (0.85 + 0.15 * V.h(700 + k))], cope); b.pop(); });
      return;
    }
    if (cop === 'rounded') { const m = Math.max(4, Math.round(8 * x.q)); b.grid(n, m + 1, (i, j) => { const a = Math.PI * (j / m), y = top[i] + Math.sin(a) * cH; return pt(i, -Math.cos(a), wide, y); }, { part: cope.label, crease: 0.5, out: null }); return; }
    const yT = (i) => top[i] + cH, drop = cop === 'tile' ? 0.05 : 0;
    b.grid(n, 4, (i, j) => pt(i, j < 2 ? -1 : 1, wide, j === 1 || j === 2 ? yT(i) : top[i] - drop), { closed: true, part: cope.label, crease: 0.5, out: null });
    if (cop === 'tile') b.grid(n, 3, (i, j) => pt(i, j - 1, j === 1 ? 0.0001 : wide, yT(i) + (j === 1 ? 0.06 : 0)), { part: cope.label, crease: 0.9, out: [S[0][0], S[0][1] + 99, S[0][2]] });
  },
};

// ------------------------------------------------------------------------------------------------ the shader
const hex = (h) => [1, 3, 5].map((i) => parseInt(String(h).slice(i, i + 2), 16) / 255);
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const linHex = (h) => hex(/^#[0-9a-f]{6}$/i.test(String(h)) ? h : '#808080').map(lin);
/** the uniforms' values for a slot: the kind with the knobs applied (pure JS, so a test can read them) */
export function masonrySpec(P = {}, slot = 'body', palette = null) {
  const kind = MASONRY_KINDS[P.kind] ?? MASONRY_KINDS.brick, cop = copingOf({ coping: 'kind', ...P, kind: P.kind ?? 'brick' }), us = P.unitScale ?? 1, mo = P.mortar ?? 1, rel = P.relief ?? 1;
  let k = { ...kind };
  if (slot === 'coping') {
    if (cop === 'brick-on-edge') k = { ...MASONRY_KINDS.brick, ...(P.kind === 'brick' || P.kind === 'flint' ? { c1: (P.kind === 'flint' ? MASONRY_KINDS.brick : kind).c1, c2: (P.kind === 'flint' ? MASONRY_KINDS.brick : kind).c2 } : {}), L: 1, H: 0.065, bond: 3, onEdge: 1 };
    else if (cop === 'tile') k = { ...MASONRY_KINDS.brick, c1: '#b5603c', c2: '#9a4c30', L: 1, H: 0.26, bond: 3, relief: 0.006, onEdge: 1 };
    else if (cop === 'rounded') k = { ...kind, shape: 0, L: 9, H: 9, joint: 0, relief: 0, c1: kind.mortar, c2: kind.mortar };
    else if (cop === 'flat') k = { ...kind, shape: 0, L: 0.7, H: 9, joint: 0.006, bond: 3 };
  }
  const bond = P.bond && P.bond !== 'kind' ? ['running', 'english', 'flemish', 'stack', 'random'].indexOf(P.bond) : k.bond;
  const tone = 0.7 + 0.6 * (P.tone ?? 0.5), hue = P.hue ?? 0, warm = [1.1, 1.12, 0.84], cool = [0.92, 0.96, 1.08];
  const shift = [0, 1, 2].map((i) => (1 + (warm[i] - 1) * Math.max(hue, 0)) * (1 + (cool[i] - 1) * Math.max(-hue, 0)) * tone);
  let tint = [1, 1, 1];
  if (P.colours === 'palette' && palette) { const c = hex(palette).map(lin), l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; tint = c.map((v) => 0.45 + 0.55 * clamp(v / Math.max(0.05, l) * 0.5, 0, 1.6)); }
  const col = (h) => linHex(h).map((v, i) => clamp(v * shift[i] * tint[i], 0, 1));
  return { shape: k.shape, L: k.L * (k.L < 5 ? us : 1), H: k.H * (k.H < 5 ? us : 1), joint: k.joint * (k.dry ? Math.max(0.5, mo) : mo) * (k.L < 5 ? Math.sqrt(us) : 1), bond: Math.max(0, bond), lenVar: bond === 4 ? Math.max(k.lenVar, 0.7) : k.lenVar,
    stretch: k.stretch, nodule: k.nodule, dry: k.dry || mo < 0.05 ? 1 : 0, relief: k.relief * rel, bevel: k.bevel, rough: k.rough, onEdge: k.onEdge ?? 0, role: k.role ?? null, c1: col(k.c1), c2: col(k.c2), mortar: k.dry ? linHex(k.mortar) : col(k.mortar) };
}

/** a MeshStandardNodeMaterial with the masonry pattern for one slot of a wall with knobs P. env: { THREE, TSL }; o.palette: a wall colour (#hex) when P.colours is 'palette' */
export function masonryMaterial(env, P = {}, slot = 'body', o = {}) {
  const { THREE, TSL } = env, { Fn, float, vec2, vec3, vec4, uniform, floor, fract, sin, dot, mix, smoothstep, step, select, abs, min, max, pow, length, normalize, cross, sign, clamp: cl, positionLocal, normalLocal, positionWorld, normalWorld, cameraViewMatrix, dFdx, dFdy } = TSL;
  const s = masonrySpec(P, slot, o.palette ?? null), u3 = (c) => uniform(new THREE.Color(c[0], c[1], c[2]));
  // laid stone up close: rubble and dry-stone (the Voronoi kinds, not flint's nodules) are sdk/src/detail's stone, laid stone by stone with parallax, the sun's shadow in the gaps and the weathering where it collects; o.detail false keeps this shader (a before-and-after, the phone tier) the photo stone: its grain on every stone unit, under the age and wear; o.detail false (the phone tier) or o.photo false draws without it
  const PB = o.detail !== false && o.photo !== false ? stoneSet(THREE, TSL, photoStoneOf(P, slot)) : null, phMix = uniform(clamp(P.photoMix ?? 0.5, 0, 1)), phScale = (PB?.size ?? 1) * clamp(P.photoScale ?? 1, 0.4, 2.5);
  /** the photo in the wall's own frame (along the face and up it; the plan on a top), each unit (cell) another piece of it */
  const photoAt = (cellOff, k, rot = null, mirror = null) => {
    const { vec2: v2, normalize: nz, step: st, abs: ab, dot: dt, mix: mx, dFdx: dx, dFdy: dy, positionLocal: pl, normalLocal: nl } = TSL;
    const n = nz(nl), side = st(ab(n.y), 0.7), fd = nz(v2(n.z.negate(), n.x).add(v2(1e-5, 0))), uvL = mx(pl.xz, v2(dt(pl.xz, fd), pl.y), side).div(phScale).toVar();
    return stoneTap(TSL, PB, uvL.add(cellOff), dx(uvL), dy(uvL), k, { rot, mirror });
  };
  if (o.detail !== false && s.shape === 1 && !s.nodule) {
    const dOpt = fromMasonry(s, P, { sun: o.sun, top: P.height ?? 1.4 }), m = detailStoneMaterial(env, dOpt);
    if (PB && m.colorNode) {
      // each stone its own piece and its own way up: the stone's tone is read from the same tile the detail layer lays (one value per stone), at the same place without its parallax
      const { tile, t1 } = tileTextures(THREE, dOpt.kind, { seed: 1 }), sd = ((dOpt.seed ?? 1) * 0.6180339) % 1 * 37, sd2 = ((dOpt.seed ?? 1) * 0.381966) % 1 * 11, uv0 = frameOf(TSL, {}).uvM.div(TSL.vec2(tile.tileW, tile.tileH).mul(dOpt.scale ?? 1)).add(TSL.vec2(sd / tile.tileW, sd2 / tile.tileH));
      const sk = TSL.texture(t1, uv0).z, T = photoAt(TSL.vec2(sk.mul(17.3), TSL.fract(sk.mul(41.7)).mul(9.1)), phMix.mul(0.8).mul(TSL.float(0.72).add(TSL.float(clamp(+P.age || 0, 0, 1) * 0.28))), sk.mul(37.7), TSL.step(0.5, TSL.fract(sk.mul(53.3))).mul(2).sub(1)); m.colorNode = m.colorNode.mul(T.mul); m.userData.photo = { stone: photoStoneOf(P, slot), set: PB.set, mix: phMix }; }
    return snowCoat(env, m);      // snow on the copes and tops: the page's snow (city/snow.js)
  }
  const U = { shape: uniform(s.shape), L: uniform(s.L), H: uniform(s.H), joint: uniform(s.joint), bond: uniform(s.bond), lenVar: uniform(s.lenVar), stretch: uniform(s.stretch), nodule: uniform(s.nodule), dry: uniform(s.dry),
    relief: uniform(s.relief), bevel: uniform(s.bevel), rough: uniform(s.rough), onEdge: uniform(s.onEdge), c1: u3(s.c1), c2: u3(s.c2), mortar: u3(s.mortar),
    age: uniform(clamp(+P.age || 0, 0, 1)), wet: uniform(clamp(+P.wet || 0, 0, 1)), care: uniform(clamp(+P.care || 0, 0, 1)), damage: uniform(clamp(+P.damage || 0, 0, 1)), seed: uniform(((P.seed ?? 1) % 997) * 0.731) };
  const h12 = (p) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453));
  const vn2 = (p) => { const i = floor(p), f = fract(p), w = f.mul(f).mul(f.mul(-2).add(3)); return mix(mix(h12(i), h12(i.add(vec2(1, 0))), w.x), mix(h12(i.add(vec2(0, 1))), h12(i.add(vec2(1, 1))), w.x), w.y); };
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: s.rough, metalness: 0 });
  // one pattern for the colour and the relief (once: the normal reads the same values): rgb the colour, w the height (m)
  const pattern = Fn(() => {
    // the wall's own frame: on a side face u runs along the face, v up it; on a top face the plan
    const p = positionLocal, n = normalize(normalLocal), side = step(abs(n.y), 0.7), fd = normalize(vec2(n.z.negate(), n.x).add(vec2(1e-5, 0))), uS = dot(p.xz, fd), uv0 = mix(p.xz, vec2(uS, p.y), side).toVar();
    const uv = vec2(mix(uv0.x, uv0.y, U.onEdge), mix(uv0.y, uv0.x, U.onEdge)).add(U.seed).toVar(), Pw = positionWorld, px = max(length(dFdx(Pw)), length(dFdy(Pw))).toVar();
    // ---- rectangles in courses: running (0), English (1: every other course headers), Flemish (2: stretcher and header in turn), stack (3), random coursing (4: jittered joints)
    const J = U.joint, rowH = U.H.add(J), row = floor(uv.y.div(rowH)), fy = uv.y.sub(row.mul(rowH)), odd = fract(row.mul(0.5)).mul(2);
    const Lr = select(U.bond.equal(1).and(odd.greaterThan(0.5)), U.L.mul(0.5).sub(J.mul(0.5)), U.L), pitch = Lr.add(J);
    const off = select(U.bond.equal(3), float(0), select(U.bond.equal(4), h12(vec2(row, 7.1)).mul(pitch), odd.mul(0.5).mul(pitch))), x = uv.x.add(off);
    const A = U.lenVar.mul(pitch).mul(0.35), jt = (k) => h12(vec2(k, row.add(3.3))).sub(0.5).mul(2).mul(A);
    const k0 = floor(x.div(pitch)), bl = k0.mul(pitch).add(jt(k0)), br = k0.add(1).mul(pitch).add(jt(k0.add(1)));
    const kk = select(x.lessThan(bl), k0.sub(1), select(x.greaterThan(br), k0.add(1), k0));
    const left = kk.mul(pitch).add(jt(kk)), right = kk.add(1).mul(pitch).add(jt(kk.add(1)));
    // Flemish: a period of a stretcher and a header, the courses offset by half a period
    const Lh = U.L.mul(0.5).sub(J.mul(0.5)), per = U.L.add(Lh).add(J.mul(2)), xf = uv.x.add(odd.mul(per).mul(0.5)), kf = floor(xf.div(per)), tf = xf.sub(kf.mul(per)), first = tf.lessThan(U.L.add(J));
    const lf = kf.mul(per).add(select(first, float(0), U.L.add(J))), rf = lf.add(select(first, U.L, Lh).add(J)), fl = U.bond.equal(2);
    const xr = select(fl, xf, x), L0 = select(fl, lf, left), R0 = select(fl, rf, right), cellR = vec2(select(fl, kf.mul(2).add(select(first, float(0), float(1))), kk), row);
    const dR = min(min(xr.sub(L0), R0.sub(xr)), min(fy, rowH.sub(fy))).sub(J.mul(0.5));
    // ---- stones: a stretched Voronoi field (F2 - F1 the joint), flint: round nodules
    const q = vec2(uv.x.div(U.L.max(0.01)), uv.y.div(U.H.max(0.01))), qi = floor(q), qf = fract(q);
    let f1 = float(8), f2 = float(8), idv = vec2(0);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const g = vec2(i, j), c = qi.add(g), o2 = vec2(h12(c), h12(c.add(vec2(17.3, 9.1)))).mul(0.8).add(0.1), r = g.add(o2).sub(qf), dd = dot(r, r);
      const nearer = dd.lessThan(f1); f2 = select(nearer, f1, min(f2, dd)); idv = select(nearer, c, idv); f1 = select(nearer, dd, f1);
    }
    const e1 = f1.sqrt(), e2 = f2.sqrt(), dV = select(U.nodule.greaterThan(0.5), float(0.47).sub(e1).mul(U.H), e2.sub(e1).mul(0.5).mul(U.H)).sub(J.mul(0.5));
    const isV = U.shape.greaterThan(0.5), d = select(isV, dV, dR).toVar(), cell = select(isV, idv, cellR).toVar();
    const r1 = h12(cell.add(vec2(3.7, 1.9))), r2 = h12(cell.add(vec2(11.3, 5.7))), r3 = h12(cell.add(vec2(23.1, 2.3))), gone = r3.lessThan(U.damage.mul(0.12));
    // ---- colour: each unit its own tone between the kind's two colours, the joints mortar (or a dark gap in a dry wall), units smaller than ~2 px fade to the average
    const aa = px.mul(1.2).add(0.0006), inU = smoothstep(aa.negate(), aa, d), grain = vn2(uv.mul(38)).mul(0.5).add(vn2(uv.mul(9)).mul(0.5)), patch = vn2(uv.mul(0.9).add(U.seed));
    const PT = PB ? photoAt(vec2(r1, r2).mul(7.3), phMix.mul(float(0.72).add(U.age.mul(0.28))), fract(r1.mul(13.7).add(r2.mul(5.3))).mul(6.2832), step(0.5, fract(r2.mul(7.7).add(r1.mul(3.1)))).mul(2).sub(1)) : null;      // the photo stone: each unit another piece of it, turned and mirrored its own way, its grain stronger with age
    const unitC = mix(U.c1, U.c2, r1).mul(float(0.86).add(r2.mul(0.28))).mul(float(0.92).add(grain.mul(0.16))).mul(PT ? PT.mul : float(1)), mortC = vec3(U.mortar).mul(float(0.9).add(grain.mul(0.18)));
    const share = select(isV, float(0.75), U.L.mul(U.H).div(U.L.add(J).mul(U.H.add(J)))), avg = mix(vec3(U.mortar), mix(U.c1, U.c2, 0.5), share), near = smoothstep(min(U.H, U.L).mul(0.5), min(U.H, U.L).mul(0.15), px);
    let col = mix(mortC, unitC, inU); col = select(gone, mortC.mul(0.22), col); col = mix(avg, col, near);
    // ---- the Age and Wear attributes: age soot and lichen, wet damp at the foot, care (neglect) moss on top and at the foot and in the joints
    const foot = float(1).sub(smoothstep(0.0, U.wet.mul(0.9).add(0.25), positionLocal.y)), up = cl(n.y, 0, 1);
    col = col.mul(float(1).sub(U.age.mul(0.28).mul(smoothstep(0.35, 0.8, patch))));
    const lichen = smoothstep(0.7, 0.86, vn2(uv.mul(6.3).add(4.1))).mul(smoothstep(0.35, 0.75, vn2(uv.mul(29)))).mul(U.age).mul(inU).mul(near); col = mix(col, vec3(0.55, 0.55, 0.42), lichen.mul(0.5));
    col = col.mul(float(1).sub(U.wet.mul(0.38).mul(foot)));
    const mossM = cl(up.mul(1.2).add(foot.mul(0.8)).add(float(1).sub(inU).mul(0.35)), 0, 1).mul(smoothstep(0.3, 0.75, vn2(uv.mul(2.3).add(9)))).mul(U.care); col = mix(col, vec3(0.13, 0.19, 0.06), mossM.mul(0.85));
    // ---- relief: a unit's face domed to its arrises, each a little proud or sunk, the joint recessed; the normal from the screen-space gradient
    const face = pow(smoothstep(0.0, U.bevel, d), 0.6), hgt = face.mul(U.relief.mul(float(0.7).add(r2.mul(0.6)))).add(grain.mul(U.relief).mul(0.25)).sub(select(gone, float(0.03), float(0))).sub(float(1).sub(inU).mul(U.dry).mul(0.02)).add(PT ? PT.h.sub(0.5).mul(inU).mul(U.relief.mul(0.45).add(0.002)).mul(phMix) : float(0)).mul(near);
    return vec4(col, hgt);
  }).once();
  // a kind with a Library stone (travertine): its pits, beds, streaks and lichen are laid over each block's tone, relative to the stone's own cream so the block colours stay (a fit's knobs: P.travertine, or o.reshape)
  const R = s.role ? roleSurface({ THREE, TSL, shadingLayers: env.shadingLayers }, s.role, { reshape: o.reshape ?? (P.travertine ? travertineReshape(P.travertine) : undefined), seed: 0.37 }) : null, creamL = linHex(P.travertine?.cream ?? TRAVERTINE_DEFAULTS.cream);
  mat.colorNode = Fn(() => (R?.color ? pattern().xyz.mul(cl(R.color.div(vec3(creamL[0], creamL[1], creamL[2])), 0.3, 1.2)) : pattern().xyz))();
  mat.normalNode = Fn(() => {
    const hgt = pattern().w, Pw = positionWorld, Ng = normalize(normalWorld), dPx = dFdx(Pw), dPy = dFdy(Pw), q1 = cross(dPy, Ng), q2 = cross(Ng, dPx), det = dot(dPx, q1), grad = sign(det).mul(dFdx(hgt).mul(q1).add(dFdy(hgt).mul(q2)));
    return normalize(cameraViewMatrix.mul(vec4(normalize(abs(det).mul(Ng).sub(grad)), 0)).xyz);
  })();
  mat.roughnessNode = mix(U.rough, float(0.55), U.wet.mul(0.6).mul(float(1).sub(smoothstep(0.0, U.wet.mul(0.9).add(0.25), positionLocal.y))));
  mat.userData.masonry = { slot, spec: s, uniforms: U, photo: PB ? { stone: photoStoneOf(P, slot), set: PB.set, mix: phMix } : null }; mat.name = 'masonry-' + (P.kind ?? 'brick') + '-' + slot;
  return snowCoat(env, mat);
}
/** the component graph's hook: a material slot { shader: 'masonry', part: 'body' | 'coping' } is drawn with this (sdk/src/recipes/components/index.js) */
export const KIT_SHADERS = { masonry: (env, P, slot) => masonryMaterial(env, P, slot?.part ?? 'body', { palette: slot?.palette ?? null }) };
