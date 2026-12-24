// Field boundaries: one system for what divides a field from the next, drawn ALONG A LINE, with shared attributes (the line, the height, the thickness, the stone colour, gateways and gaps, age, care, seed): wall a dry-stone wall (Dales gritstone, Cotswold limestone, sandstone): coping stones set on edge (each its own height and lean, some gone), through-stones jutting from both faces, moss cushions on the top, turf and rough grass at the foot, fallen stones; or flat or turf copes hedge a hedgerow made of the Library's own plants: a row of botany 'hedge' shrubs (now and then a hawthorn) and hedgerow trees (botany oak, ash, hawthorn) every so often, grown by createFurniture through the botany tree recipe (plantsOf(p) lists them, treeSpots(p) the trees, sockets tree0..); the Part holds the bank, the foot and the gateways. Season, blossom, haws, bare twigs and wind are botany's own (botany.setSeason); `trim` moves the shrubs' gnarl and fullness fence a timber fence on timber.js's members: post-and-rail (hewn or split oak posts leaning as much as they are neglected, rails nailed to the outside face, a rail sprung or gone here and there) or post-and-wire (slim round stakes, strands stapled on and sagging, a stay on each strainer). Gateposts and gates (post 'timber') are the same members: square-ish oak, arrises worn round, split along the grain, the top cut and weathered, a hanging post leaning toward its gate; a five-bar gate hung from strap hinges and pintles, its latch end low; `postHeight` sets the post's height directly All three take the same breaks in the line: gateways (a gate between stone or timber posts: a five-bar timber gate or a galvanised steel field gate, shut or swung open, a worn patch of mud), tumbled gaps (a wall stepped down to a heap of stones; a hedge broken open), and, in a wall, sheep creeps (a low hole at the foot under a lintel) and step stiles (stones jutting as steps over the wall). The line: params.line [[x, z],...] or the route knob; o.ground(x, z) -> y (optional) lets a wall follow a slope. A lane between walls is two items, one each side. THE FIT (sdk/src/recipes/fit.js, the contract): fit(ref) sets the stone colour, size, height and moss from a wall crop, the foliage colour and season from a hedge crop, a gateway from a gate or post crop. Parts reused, not redrawn:
import { Part, FP, T, TAU, lerp, clamp, sgnpow, num, int, en, col, rngOf, hash32, defaultsOf, validateWith, variantWith, lodOf, surface, timberSurface, woodRole, mixHex, shadeHex, pillow, beam, routeKnob, lineOf, lineSampler, sweep, catenary, noise2 } from './kit.js';
import { post as timberPost, member, topCut, strapHinge, pintle, catchIron, nail, railOf } from './timber.js';
import { kitInto } from '../kit/parts.js';
import { masonrySpec } from '../kit/masonry.js';
import { treeDefaults, fitTree } from '../botany/params.js';
import { copeStones } from '../../detail/copes.js';
import { LOOKS } from '../../detail/index.js';
import { jointSpots, footSpots } from '../../detail/plants.js';
import { fitWood } from '../../shading/wood.js';
import { photoOf, photoFor, STONE_PHOTO_IDS } from './stone-photo.js';
import { boundaryExtras, boundaryStylePresets } from './lanes/map.js';
import { BOUNDARY_WORDS, BOUNDARY_ESSENTIAL } from './boundary-words.js';

export const schema = {
  kind:      en('wall', ['wall', 'hedge', 'fence'], 'what it is: a dry-stone wall, a hedgerow or a timber fence (posts and rails, or posts and wire)'),
  route:     routeKnob([[-8, 0], [8, 0]], 'the boundary in plan (metres); a line drawn in the Builder takes its place'),
  height:    num(1.4, 0.5, 5, 'wall: the body to the coping (a field wall 1.2 to 1.5 m); hedge: the top of the foliage (1.5 to 3 m)', { unit: 'm', vary: 0.1 }),
  thickness: num(0.6, 0.3, 2.5, 'wall: at the foot (0.55 to 0.7 m); hedge: the foliage across (1 to 2 m)', { unit: 'm', vary: 0.1 }),
  batter:    num(0.28, 0, 0.5, 'wall: how much thinner it is at the top (dry-stone walls lean in)', { vary: 0.1 }),
  stoneSize: num(1, 0.5, 2.2, 'wall: the size of the stones, relative (a Dales wall 1, a coarse one 1.6, small coursed stone 0.7)', { vary: 0.1 }),
  coping:    en('on-edge', ['on-edge', 'flat', 'turf', 'none'], 'wall: the top: stones set on edge, flat slabs, a rounded turf cap, or the bare top course'),
  through:   num(2.4, 0, 8, 'wall: a through-stone (a slab jutting from both faces) every so many metres (0: none)', { unit: 'm', vary: 0.2 }),
  gates:     int(0, 0, 3, 'gateways with a gate between posts', { vary: 0 }),
  gate:      en('steel', ['steel', 'five-bar', 'painted', 'none'], 'the gate: a galvanised steel field gate, a timber five-bar gate, a white-painted timber one (the Dales), or an open gateway'),
  gateWidth: num(3.2, 1.2, 5, 'the opening between the posts', { unit: 'm', vary: 0.1 }),
  open:      num(0, 0, 1, 'how far the gate stands open (0 shut, 1 swung back)', { vary: 0 }),
  post:      en('stone', ['stone', 'timber'], 'the gateposts: stone monoliths or hewn timber (square-ish oak, split along the grain, the top cut and weathered, leaning a little)'),
  gateAt:    num(0, 0, 1, 'where the one gateway falls along the line, as a share of the free stretch (0: the seed picks; 1: the line ends on its posts, no stub past them)', { vary: 0 }),
  postHeight: num(0, 0, 3, 'the gateposts\' height above the ground (0: from the wall: a timber post at least 1.7 m, a stone one 1.55 m; a post in a photo is often 1.2 to 1.5 m)', { unit: 'm', vary: 0 }),
  fence:     en('post-and-rail', ['post-and-rail', 'post-and-wire'], 'fence: split posts with nailed rails, or slim posts strung with sagging wire'),
  rails:     int(3, 1, 5, 'fence: rails (post-and-rail) or wire strands (post-and-wire)', { vary: 0 }),
  postEvery: num(2.4, 1, 5, 'fence: a post every so many metres', { unit: 'm', vary: 0.15 }),
  colorWood: col('#40372e', 'timber: posts, rails and gate bars (oak new-cut brown; age greys it)'),
  gaps:      int(0, 0, 4, 'wall: tumbled gaps (the wall stepped down to a heap of stones); hedge: breaks', { vary: 0 }),
  creeps:    int(0, 0, 4, 'wall: sheep creeps, a low hole at the foot under a lintel', { vary: 0 }),
  stiles:    int(0, 0, 3, 'wall: step stiles, stones jutting as steps up and over', { vary: 0 }),
  trim:      num(0.4, 0, 1, 'hedge: wild and billowing (0) to flailed and thick (1): the shrubs\' gnarl and fullness', { vary: 0.2 }),
  bank:      num(0, 0, 0.9, 'hedge: it stands on an earth bank this high', { unit: 'm', vary: 0.2 }),
  treeEvery: num(0, 0, 150, 'hedge: a hedgerow tree every so many metres (0: none)', { unit: 'm', vary: 0.2 }),
  species:   en('mixed', ['mixed', 'oak', 'ash', 'hawthorn'], 'hedge: the hedgerow trees'),
  treeMode:  en('draw', ['draw', 'places'], 'hedge: grow the hedgerow trees (botany), or leave only their places (sockets tree0..) to the scene'),
  look:      en('none', ['none', 'dales-lane'], 'wall: close-detail\'s stone look fitted to a photo, in place of the stone colours of the close-up layer: dales-lane is a Dales lane\'s honey-grey gritstone as the evening sun lights it; none keeps colorStone'),
  photo:     en('auto', ['auto', 'none', ...STONE_PHOTO_IDS.filter((k) => k !== 'sand' && k !== 'granite')], 'wall: the photographed stone laid under the close-up layer (CC0 Poly Haven sets): auto reads it from the stone colour (dark grey: gritstone, pale: limestone, warm: sandstone, cream: travertine), none keeps the procedural stone alone'),
  photoMix:  num(0.6, 0, 1, 'wall: how strongly the photographed stone\'s grain and relief lie on the stones (0 none)', { vary: 0.1 }),
  colorStone:  col('#76726a', 'the stone: its colour (gritstone dark grey-brown, limestone pale grey or honey, sandstone warm)'),
  colorLeaf:   col('#4d7a2e', 'hedge: the leaf colour, the species\' own unless you change it (a fit does)'),
  woodGrey:    col('#000000', 'timber: the weathered wood\'s grey, fitted from a post crop (black: the family\'s own)'),
  woodBrown:   col('#000000', 'timber: the weathered wood\'s brown, fitted from a post crop (black: the family\'s own)'),
  woodSilver:  num(0, 0, 1, 'timber: how silvered, fitted from a post crop (0: from age and care)', { vary: 0 }),
  woodWarm:    num(0, 0, 1, 'timber: how warm under the silver, fitted (0: the family\'s own)', { vary: 0 }),
  woodStreaks: num(0, 0, 1, 'timber: grain streaks, fitted (0: the family\'s own)', { vary: 0 }),
  woodMoss:    num(0, 0, 1, 'timber: moss on the shaded side, fitted (0: from care)', { vary: 0 }),
  woodLichen:  num(0, 0, 1.5, 'timber: pale lichen spots, fitted (0: the family\'s own)', { vary: 0 }),
  woodStain:   num(0, 0, 1, 'timber: water stains and knot holes, fitted (0: the family\'s own)', { vary: 0 }),
  woodYellow:  num(0, 0, 1, 'timber: yellow lichen, fitted (0: the family\'s own)', { vary: 0 }),
  colorGate:   col('#7d8688', 'a steel gate\'s paint or galvanising'),
  colorPaint:  col('#e9e8e0', 'a painted timber gate\'s paint'),
  age:       num(0.55, 0, 1, 'age: lichen and weathered stone, a silver timber gate, rust, a heavier hedge', { vary: 0.4 }),
  care:      num(0.6, 0, 1, 'care: 1 kept, 0 let go (moss and grass at the foot, fallen stones, coping gone, a gappy leggy hedge, a drooping gate)', { vary: 0.3 }),
  seed:      int(1, 1, 999, 'which one of many', { vary: 0 }),
  // the lanes engine's own knobs (map.js: engine 'lines' reads the knobs above and these; a wall left at -1 takes its moss, lichen, lean, slumps, falls and repairs from age and care)
  ...boundaryExtras(),
};
// the planner words and the tier of every knob, in the schema: ten essentials, the rest one click or two
for (const [k, m] of Object.entries(BOUNDARY_WORDS)) if (schema[k]) Object.assign(schema[k], m);
for (const [k, d] of Object.entries(schema)) d.tier = BOUNDARY_ESSENTIAL.includes(k) ? 'essential' : d.tier === 'expert' ? 'expert' : 'more';
export const meta = { id: 'furniture-boundary', label: 'Field boundaries', family: 'furniture', line: true, uses: ['detail:drystone', 'detail:rough-stone', 'detail:debris', 'detail:copes'], tags: ['dry stone wall', 'dry-stone wall', 'drystone', 'field wall', 'stone wall', 'hedge', 'hedgerow', 'field boundary', 'boundary', 'gate', 'field gate', 'gate posts', 'gatepost', 'oak posts', 'five-bar gate', 'fence', 'post and rail', 'post and wire', 'stock fence', 'stile', 'coping', 'lane', 'countryside', 'dales', 'yorkshire', 'cotswold', 'pasture'],
  note: 'What divides one field from the next, drawn along a line: dry-stone walls (stones on edge, through-stones, lichen and moss, gateways, tumbled gaps, sheep creeps, stiles), hedgerows (blossom, haws, bare twigs, hedgerow trees) and timber fences (split oak posts and rails, or posts and wire); gateways with hewn oak posts and a hung five-bar gate. Walls and hedges draw in three tiers by distance: stones, copes and ferns to 60 m, then a ribbon with a row of copes, a pale line with a dark cope edge and a shadow side out to a kilometre.' };

// ---------------------------------------------------------------- the stone: a colour to the masonry shader's hue and tone, and the roles' materials
const rgbOf = (h) => [1, 3, 5].map((i) => (parseInt(String(h).slice(i, i + 2), 16) || 0) / 255);
const linOf = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const TUNE = new Map();
/** the masonry shader's tone and hue knobs that bring the dry-stone kind's units, tinted by the stone colour as a palette (colours 'palette'), to that colour as seen from a distance (the dark gaps take about a seventh of it):
 *  a search over the shader's own spec (masonrySpec, pure JS), so a warm sandstone comes out warm and a cool limestone cool; memoised */
export function stoneTuning(hex) {
  if (TUNE.has(hex)) return TUNE.get(hex);
  const t = rgbOf(hex).map((v) => linOf(v) * 1.15); let best = { tone: 0.5, hue: 0 }, bd = 1e9;
  for (let ti = 0; ti <= 10; ti++) for (let hi = -5; hi <= 5; hi++) {
    const tone = ti / 10, hue = hi / 5, sp = masonrySpec({ kind: 'drystone', tone, hue, colours: 'palette' }, 'body', hex), m = [0, 1, 2].map((k) => (sp.c1[k] + sp.c2[k]) / 2), d = m.reduce((a, v, k) => a + ((v - t[k]) / (t[k] + 0.02)) ** 2, 0);
    if (d < bd) { bd = d; best = { tone, hue }; } }
  TUNE.set(hex, best); return best;
}
/* the masonry wall's knobs from the family's */
export const masonryOf = (p, extra = {}) => ({ kind: 'drystone', unitScale: p.stoneSize, mortar: 0.55, relief: 1.1, ...stoneTuning(p.colorStone), colours: 'palette', age: p.age, wet: 0.15 + 0.3 * (1 - p.care), care: (1 - p.care) * 0.5, damage: 0, seed: p.seed, spread: 0, ...extra });
/* paler and warmer than the masonry shader's units (lit gritstone is honey-grey, not olive), the shaded stones a little less dark; linear rgb in, out */
const PALE = [0.52, 0.49, 0.42], liftC = (c, k, pale) => { const m = c.map((v, i) => Math.min(0.9, v * k + (PALE[i] - v) * pale)), l = (m[0] + m[1] + m[2]) / 3; return m.map((v) => l + (v - l) * 0.78); };
export function stoneColours(p) {
  const sp = masonrySpec(masonryOf(p), 'body', p.colorStone), up = 0.3 + 0.2 * (1 - p.age);
  return { c1: liftC(sp.c1, 1.3, up * 0.5), c2: liftC(sp.c2, 1.25, up * 0.35), mortar: sp.mortar };
}
/** a role spec for index.js (createFurniture draws it with stoneMaterial): the kind of stone and the masonry knobs it carries over */
/** the photographed stone of a wall (stone-photo.js; 'auto' reads the stone colour, a look is limestone): its set id, or null when off */
export const photoIdOf = (p) => (p.kind === 'wall' && p.photoMix > 0 ? photoOf(p.photo, p.colorStone, p.look && p.look !== 'none' ? p.look : null) : null);
const stoneRole = (p, kind) => ({ detail: kind, params: masonryOf(p), slot: 'body', palette: p.colorStone, top: p.height, options: { ...stoneColours(p), exposure: 0.4 + 0.5 * p.age, ...(p.look && p.look !== 'none' ? { look: p.look } : {}) }, ...(photoIdOf(p) ? { photo: { photo: photoIdOf(p), mix: p.photoMix } } : {}) });
/** the weathered wood family's knobs a photo fit set (woodGrey ... woodYellow; 0 and black are unset): fitWood's knobs for woodRole, so the route's posts take the photo's colour, stains and lichen */
const WOOD_FIT = { woodGrey: 'grey', woodBrown: 'brown', woodSilver: 'silver', woodWarm: 'warm', woodStreaks: 'streaks', woodMoss: 'moss', woodLichen: 'lichen', woodStain: 'stain', woodYellow: 'yellow' };
const woodKnobsOf = (p) => { const k = {}; for (const [a, b] of Object.entries(WOOD_FIT)) { const v = p[a]; if (typeof v === 'string' ? v.toLowerCase() !== '#000000' : v > 0) k[b] = v; } return k; };
export const materials = (p) => {
  const wool = (c, k = 0.8) => ({ id: 'wool', overrides: { color: c, color2: shadeHex(c, 0.72), color3: shadeHex(c, 1.2), sheen: k * 0.25, scale: 2.2 } });
  const timber = surface('wood', '#8a6b4a', Math.min(1, p.age + 0.15), p.care), painted = p.gate === 'painted', ag = Math.min(1, p.age + 0.1);
  // timber.js: posts with the grain up, bars and rails with it along x or z (railOf), the dark of a split; a painted gate paints its bars, never its posts the weathered wood family draws every timber role; a painted gate paints its bars
  const wk = woodKnobsOf(p), wire = p.kind === 'fence' && p.fence === 'post-and-wire', top = p.kind === 'fence' ? p.height : (p.postHeight > 0 ? p.postHeight : 1.7);
  const wood = { post: woodRole(wire ? 'fence-pole' : 'oak-gatepost', p.age, p.care, 'y', top, wk), shake: timberSurface('dark', p.colorWood, ag, p.care, 'y'),
    railx: painted ? timberSurface('painted', p.colorPaint, p.age, p.care, 'x') : woodRole('fence-rail', p.age, p.care, 'x', 1.2, wk), railz: painted ? timberSurface('painted', p.colorPaint, p.age, p.care, 'z') : woodRole('fence-rail', p.age, p.care, 'z', 1.2, wk) };
  return {
    ...wood,
    // the wall body stone by stone (dry-stone), the copes, through-stones and gateposts as split rough stone, each from the masonry spec's colours
    masonry: stoneRole(p, 'drystone'), masonry2: stoneRole(p, 'rough-stone'),
    stone: stoneRole(p, 'rough-stone'), moss: wool('#74843a', 0.3), grass: wool(mixHex('#566a2c', '#6e7f3c', 0.2), 0.6), soil: { id: 'rubber', overrides: { color: '#3a2d20', color2: '#2d2218' } },
    bark: surface('wood', '#3b3027', 0.4, 0.7), timber: p.gate === 'painted' ? surface('painted', p.colorPaint, p.age, p.care) : timber, rail: surface('iron', p.colorGate, p.age, p.care), frame: surface('iron', '#2e2b28', Math.min(1, p.age + 0.2), p.care), metal: surface('steel', '#55595b', p.age, p.care), grate: surface('iron', '#1c1b1a', 0.5, 0.5), cord: surface('rubber', '#1a1a1a', 0, 1),
  };
};

// ---------------------------------------------------------------- pieces
/** a hand-cut block standing on its bottom centre c: sx along the line, sy up, sz across; its top a little irregular; yaw about Y, lean along the line (rotZ), roll across it (rotX) */
function block(b, { c, sx, sy, sz, yaw = 0, lean = 0, roll = 0, part = FP.stone, shade = 0.5, rough = 0.12, rng, bevel = 0 }) {
  const hx = sx / 2, j = () => (rng ? rng() : 0.5), poly = [[-hx, 0], [hx, 0], [hx * (1 - rough * j()), sy * (0.88 + 0.24 * j())], [-hx * (1 - rough * j()), sy * (0.88 + 0.24 * j())]];
  b.at(T.chain(T.move(c[0], c[1], c[2]), T.rotY(yaw), T.rotZ(lean), T.rotX(roll)), () => b.extrude({ poly, depth: sz, z0: -sz / 2, part, shade, bevel: Math.min(bevel, sx * 0.2, sz * 0.2), crease: 0.6 }));
}
/*
 * a rounded, lumpy, weathered stone set on its edge (a pillow, never a box): its edges worn round, a dent or two, taller than it is thick, a little
 * sunk into the course below; c its bottom centre, th along the line, hs tall, wd across; lean along the line, roll across it
 */
function copeStone(b, { c, th, hs, wd, yaw = 0, lean = 0, roll = 0, part = FP.stone, shade = 0.5, rng, lod = 0 }) {
  const ph = rng() * TAU, ph2 = rng() * TAU, k1 = 0.1 + 0.1 * rng(), k2 = 0.06 + 0.08 * rng(), e1 = 0.52 + 0.3 * rng(), e2 = 0.62 + 0.3 * rng(), sink = hs * (0.18 + 0.1 * rng());
  b.at(T.chain(T.move(c[0], c[1] + hs / 2 - sink, c[2]), T.rotY(yaw), T.rotZ(lean), T.rotX(roll)), () => pillow(b, { c: [0, 0, 0], r: [th * 0.56, hs / 2, wd / 2], e1, e2, seg: lod ? 6 : 9, rings: lod ? 3 : 6, part, shade, crease: 0.8,
    mod: (x, y, z, a, v) => 1 + k1 * Math.sin(2 * a + ph) * Math.sin(v) + k2 * Math.sin(5 * a + ph2) - 0.12 * Math.max(0, y / (hs / 2)) ** 3 }));
}
const cumOf = (L) => { const a = [0]; for (let i = 1; i < L.length; i++) a.push(a[i - 1] + Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1])); return a; };

/** where the breaks go along a line of length len: [{ type, s0, s1 }], in order, none that would not fit */
function layout(p, len, rng, letGo) {
  const list = [], push = (type, n) => { for (let i = 0; i < n; i++) list.push(type); };
  push('gate', p.gates); push('gap', p.gaps); if (p.kind === 'wall') { push('creep', p.creeps); push('stile', p.stiles); }
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  // gateAt (0..1): the one break's place along the line as a share of the free stretch, and the line may end on its posts (no stub past it)
  const F = list.map((type) => ({ type, w: type === 'gate' ? p.gateWidth + 0.6 : type === 'gap' ? 2.4 + 1.2 * rng() + 1.5 * letGo : type === 'creep' ? 0.55 : 1.5 })), margin = p.gateAt > 0 ? 0.02 : 0.8;
  while (F.length && F.reduce((a, f) => a + f.w, 0) + margin * 2 + F.length > len) F.pop();
  if (!F.length) return [];
  const free = len - margin * 2 - F.reduce((a, f) => a + f.w, 0), wts = Array.from({ length: F.length + 1 }, () => 0.4 + rng()); if (p.gateAt > 0 && F.length === 1) { wts[0] = p.gateAt; wts[1] = 1 - p.gateAt + 1e-6; }
  const sum = wts.reduce((a, v) => a + v, 0);
  let s = margin + free * wts[0] / sum; F.forEach((f, i) => { f.s0 = s; f.s1 = s + f.w; f.cut = f.type !== 'stile'; s += f.w + free * wts[i + 1] / sum; });
  return F;
}

// ---------------------------------------------------------------- a gate between two posts
/** a gate leaf in its own frame: the hinge at the origin, x along the opening (to gw), y up, z across */
/** HINGE_Y: the leaf-local heights of the two strap hinges (and the pintles that carry them on the hanging post) */
const HINGE_Y = { wood: [0.38, 1.1], steel: [0.3, 1.0] };
/*
 * A five-bar gate leaf in timber.js members: the hinge pin at the origin, x along the opening (to gw), y up, z across (+z the front). A thick heel stile with a worn top, a
 * slim head stile, five tapering bars (the top one heavier), a diagonal brace from the heel's foot to the head's top on the front, an upright on the back, nail heads, two strap hinges. The latch end hangs
 * low by `D` (neglect) and every bar bows a little under it; the bars' grain runs along them (`along` is the role for the leaf's own direction in the Part).
 */
function gateLeafWood(b, p, gw, lod, rng, along) {
  const Hg = 1.18, letGo = 1 - p.care, D = 0.016 + 0.07 * letGo * (0.6 + 0.8 * rng()), hs = 0.06, hx = gw - 0.04, ys = [0.16, 0.38, 0.6, 0.83, 1.1], fr = (x) => (x - hs) / (hx - hs), sd = p.seed * 11;
  const mem = (a, c, o) => member(b, a, c, { part: along, age: p.age, lod, ...o });
  member(b, [hs, -0.02, 0], [hs, Hg + 0.06, 0], { w: 0.1, d: 0.046, w1: 0.092, part: FP.post, hint: [1, 0, 0], age: p.age, lod, seed: sd + 1, checks: 2, shakes: 1 });
  member(b, [hx, -0.02 - D, 0], [hx, Hg + 0.03 - D, 0], { w: 0.07, d: 0.042, w1: 0.064, part: FP.post, hint: [1, 0, 0], age: p.age, lod, seed: sd + 2, checks: 1, shakes: 1 });
  ys.forEach((y, k) => { const w = k === 4 ? 0.1 : 0.085; mem([hs, y, 0], [hx, y - D, 0], { w, d: 0.04, w1: w * 0.82, d1: 0.034, hint: [0, 1, 0], seed: sd + 10 + k, bow: [-(0.004 + 0.016 * letGo) * (0.6 + 0.8 * rng()), 0], checks: 1, shakes: k === 4 ? 1 : 0 }); });
  mem([0.13, 0.17, 0.0375], [hx - 0.05, 1.1 - D, 0.0375], { w: 0.085, d: 0.035, hint: [0, 1, 0], seed: sd + 20, shakes: 1 });
  member(b, [gw * 0.5, 0.12 - D * fr(gw * 0.5), -0.0375], [gw * 0.5, Hg - D * fr(gw * 0.5), -0.0375], { w: 0.06, d: 0.035, part: FP.post, hint: [1, 0, 0], age: p.age, lod, seed: sd + 21 });
  if (lod < 2) { for (const y of HINGE_Y.wood) strapHinge(b, { x: -0.012, y, z: 0.02, lod });
    if (lod < 1) for (const y of ys) { for (const dx of [-0.026, 0.026]) nail(b, [hs + dx, y, 0.023], [0, 0, 1], 0.0065); nail(b, [hx, y - D, 0.021], [0, 0, 1], 0.006); } }
}
function gateLeaf(b, p, gw, lod, rng, along) {
  const Hg = 1.2, drop = (1 - p.care) * 0.02;
  if (p.gate !== 'steel') gateLeafWood(b, p, gw, lod, rng, along);
  else {
    b.at(T.rotZ(-drop), () => {
      const sides = lod < 2 ? 6 : 4;
      b.tube({ pts: [[0.04, 0, 0], [0.04, Hg + 0.05, 0]], r: 0.022, sides, part: FP.rail, shade: 0.5, caps: true }); b.tube({ pts: [[gw - 0.04, 0, 0], [gw - 0.04, Hg + 0.05, 0]], r: 0.022, sides, part: FP.rail, shade: 0.5, caps: true });
      const nb = 7; for (let k = 0; k < nb; k++) { const y = 0.1 + (Hg - 0.1) * k / (nb - 1), thick = k === nb - 1 || k === 0; b.tube({ pts: [[0.04, y, 0], [gw - 0.04, y - drop * (k + 1) * 0.15, 0]], r: thick ? 0.02 : 0.013, sides, part: FP.rail, shade: 0.5, caps: true }); }
      b.tube({ pts: [[0.05, 0.1, 0], [gw - 0.05, Hg, 0]], r: 0.014, sides, part: FP.rail, shade: 0.5, caps: true });
      if (lod < 2) for (const x of [gw * 0.33, gw * 0.66]) b.tube({ pts: [[x, 0.1, 0], [x, Hg, 0]], r: 0.012, sides: 4, part: FP.rail, shade: 0.5, caps: true });
    });
  }
}
/** a gatepost on its bottom centre: a stone monolith with a chamfered top (and a row of drilled holes), or a round timber post with a bevelled top; lean in radians along the line */
function gatePost(b, p, c, yaw, h, lod, rng, hang) {
  if (p.post === 'stone') {
    const hx = 0.15, k = 0.94, poly = [[-hx, 0], [hx, 0], [hx, h * k], [hx * 0.62, h], [-hx * 0.62, h], [-hx, h * k]], lean = (rng() - 0.5) * 0.04 * (0.4 + 1 - p.care);
    b.at(T.chain(T.move(c[0], c[1] - 0.15, c[2]), T.rotY(yaw), T.rotZ(lean)), () => b.extrude({ poly: poly.map(([x, y]) => [x, y + 0.15]), depth: 0.36, z0: -0.18, part: FP.stone, shade: 0.5, bevel: lod < 1 ? 0.012 : 0, crease: 0.6 }));
    if (lod < 2) for (const sg of [-1, 1]) for (let i = 0; i < 5; i++) b.at(T.chain(T.move(c[0], c[1], c[2]), T.rotY(yaw), T.rotZ(lean)), () => b.box({ c: [sg * 0.151, 0.3 + i * 0.22, 0], s: [0.012, 0.045, 0.045], round: 0.01, seg: 1, part: FP.grate, shade: 0.3 }));
  } else {
    // hewn oak (timber.js): square-ish, the arrises worn round, split along the grain, the top cut on a slant or a shallow peak and weathered, leaning a little (the hanging post toward its gate), narrower at the ground
    const letGo = 1 - p.care, lean = hang ? [-(0.006 + 0.035 * letGo * (0.5 + rng())), (rng() - 0.5) * 0.02] : [(rng() - 0.5) * 0.03 * (0.4 + letGo), (rng() - 0.5) * 0.02], kinds = ['bevel', 'bevel', 'peak', 'flat', 'ragged'];
    const hy = HINGE_Y[p.gate === 'steel' ? 'steel' : 'wood'];
    timberPost(b, c, { h, w: hang ? 0.19 : 0.165, d: hang ? 0.17 : 0.15, yaw, lean, age: p.age, care: p.care, seed: p.seed * 5 + (hang ? 1 : 2) + Math.floor(rng() * 7), lod, kind: kinds[Math.floor(rng() * kinds.length)],
      extra: p.gate === 'none' || lod > 1 ? null : (bb) => { if (hang) for (const y of hy) pintle(bb, [0.1, 0.04 + y, 0], { through: 0.17 }); else bb.at(T.scale(-1, 1, 1), () => catchIron(bb, [0.0885, 1.0, 0])); } });
  }
}
/** a gateway between s0 and s1 on the line: the posts, the gate (shut or swung open), the latch chain, a worn patch of mud */
function gateway(b, p, ctx, f) {
  const { LS, lift, lod, rng, letGo } = ctx, H = p.kind === 'wall' ? p.height : p.kind === 'fence' ? Math.max(1.2, p.height) : Math.max(1.6, p.height * 0.7), tim = p.post === 'timber', gw = p.gateWidth;
  const Hp = p.postHeight > 0 ? p.postHeight : p.post === 'stone' ? Math.max(1.55, H + 0.25 + 0.2 * rng()) : Math.max(1.7, H + 0.35);
  const sA = f.s0 + 0.15, sB = f.s1 - 0.15, stA = LS.at(sA), stB = LS.at(sB), yaw = LS.yaw(LS.at((f.s0 + f.s1) / 2)), P3 = (st, u, y) => LS.pos(st, u, y + lift(st));
  gatePost(b, p, P3(stA, 0, 0), LS.yaw(stA), Hp, lod, rng, true); gatePost(b, p, P3(stB, 0, 0), LS.yaw(stB), Hp - 0.05 - 0.08 * rng(), lod, rng, false);
  const HS = tim ? 0.27 : 0.3, hinge = P3(LS.at(f.s0 + HS), 0, 0.0), swing = p.open * 1.6, tilt = Math.atan2(lift(LS.at(f.s1 - HS)) - lift(LS.at(f.s0 + HS)), gw), along = railOf(Math.cos(yaw), -Math.sin(yaw));
  if (p.gate !== 'none') {
    b.at(T.chain(T.move(hinge[0], hinge[1] + 0.04, hinge[2]), T.rotY(yaw), T.rotY(-swing), T.rotZ(tilt)), () => gateLeaf(b, p, tim ? gw + 0.02 : gw - 0.08, lod, rng, along));
    if (lod < 2) { if (!tim) for (const y of [0.3, 1.0]) b.at(T.chain(T.move(hinge[0], hinge[1] + y, hinge[2]), T.rotY(yaw)), () => { b.tube({ pts: [[-0.16, 0, 0], [0.04, 0, 0]], r: 0.012, sides: 4, part: FP.frame, shade: 0.4, caps: true }); b.tube({ pts: [[0, -0.05, 0], [0, 0.05, 0]], r: 0.012, sides: 4, part: FP.frame, shade: 0.4, caps: true }); });
      if (swing < 0.3 && p.gate === 'steel') { const a = P3(LS.at(f.s1 - 0.3), 0, 1.0), c = P3(LS.at(f.s1 - 0.3), 0, 0.75); b.tube({ pts: catenary([a[0], a[1], a[2] + 0.0], [c[0], c[1], c[2] + 0.0], 0.05, 5), r: 0.006, sides: 4, part: FP.cord, shade: 0.3 }); } }
  }
  // the worn ground: mud poached by hooves and wheels, wider on the field side
  if (lod < 2) { const st0 = LS.at((f.s0 + f.s1) / 2), c = LS.pos(st0, 0.3, 0), n = 16, rA = gw * 0.5, rB = 1.1 + 0.6 * letGo, y = lift(st0) + 0.014; b.grid(2, n, (i, j) => { const a = TAU * j / n, w = 0.55 + 0.7 * noise2(j * 0.9, f.s0 * 0.7, p.seed); return i === 0 ? [c[0], y, c[2]] : [c[0] + (Math.cos(a) * rA * st0.tx + Math.sin(a) * rB * st0.ox) * w, y, c[2] + (Math.cos(a) * rA * st0.tz + Math.sin(a) * rB * st0.oz) * w]; }, { closed: true, part: FP.soil, shade: 0.4, out: [c[0], -50, c[2]] }); }
}

// ---------------------------------------------------------------- the copes row
/** the runs of a wall that carry copes: the line cut at its gateways and gaps and a little round a stile; each { a, c, line (plan, with the corners), o (copeStones' options: the top above y 0 as a function of the distance along the run) } */
function copeSegs(p, L, LS, F, lift) {
  const len = LS.length, acc = cumOf(L), H = p.height, tTop = p.thickness * (1 - p.batter);
  const brk = [...F.filter((f) => f.type === 'gate' || f.type === 'gap').map((f) => [f.s0, f.s1]), ...F.filter((f) => f.type === 'stile').map((f) => [f.s0 - 0.5, f.s1 + 0.5])].sort((u, v) => u[0] - v[0]), runs = []; let s = 0;
  for (const [u, v] of brk) { if (u > s) runs.push([s, u]); s = Math.max(s, v); } if (len > s) runs.push([s, len]);
  return runs.filter(([a, c]) => c - a > 0.15).map(([a, c], k) => ({ a, c, line: [a, ...acc.filter((q) => q > a + 0.3 && q < c - 0.3), c].map((q) => { const st = LS.at(q); return [st.x, st.z]; }),
    o: { top: (q) => H + lift(LS.at(Math.min(len, a + q))), width: tTop, care: p.care, seed: p.seed * 7 + k * 13 + 3 } }));
}
/* { segs: [{ line, o }], spec (the rough-stone role, drawn with frameAttr 'frameN') } or null (flat, turf and none copes, and hedges, stay in the Part) */
export function copesOf(p, o = {}) {
  if (p.kind !== 'wall' || p.coping !== 'on-edge') return null;
  const L = lineOf(p, o), LS = lineSampler(L), ground = typeof o.ground === 'function' ? o.ground : null;
  return { segs: copeSegs(p, L, LS, breaksOf(p, LS.length), (st) => (ground ? ground(st.x, st.z) : 0)).map(({ line, o: oo }) => ({ line, o: oo })), spec: stoneRole(p, 'rough-stone') };
}

// ---------------------------------------------------------------- joint ferns and foot tufts
/** the places of a dry-stone wall's joint ferns and foot tufts for createFurniture (jointPlants draws them from the Library's fern and tuft recipes): rooted in the gaps of the body's own stone tile
 *  (same scale and seed as the material, so a fern sits in a joint, never on a face), more with neglect and damp, in runs between the gateways and gaps. { spots, seed } or null for a hedge, a fence */
export function jointsOf(p, o = {}) {
  if (p.kind !== 'wall') return null;
  const L = lineOf(p, o), LS = lineSampler(L), ground = typeof o.ground === 'function' ? o.ground : null, H = p.height, t = p.thickness, wet = 0.15 + 0.3 * (1 - p.care);
  const half = (y) => (t / 2) * (1 - p.batter * Math.min(1, y / H)), scale = clamp(p.stoneSize, 0.5, 2.5), spots = [];
  for (const sg of copeSegs(p, L, LS, breaksOf(p, LS.length), () => 0)) {
    const jo = { kind: 'drystone', scale, seed: p.seed, half, top: H, care: p.care, wet, low: 0.75, plantSeed: p.seed * 7 + Math.round(sg.a * 3) };
    for (const s of jointSpots(sg.line, jo)) spots.push(ground ? { ...s, y: s.y + ground(s.x, s.z) } : s);
    spots.push(...footSpots(sg.line, { half, care: p.care, wet, seed: p.seed * 5 + Math.round(sg.a * 3), ground }));
  }
  return spots.length ? { spots, seed: p.seed } : null;
}

// ---------------------------------------------------------------- the wall
function wall(b, p, ctx) {
  const { L, LS, len, lod, rng, letGo, g, K, lift } = ctx, H = p.height, t = p.thickness, tTop = t * (1 - p.batter), acc = cumOf(L), F = layout(p, len, rng, letGo), cuts = F.filter((f) => f.cut), stiles = F.filter((f) => f.type === 'stile');
  const P3 = (st, u, y) => LS.pos(st, u, y + lift(st)), inStile = (s, m = 0.05) => stiles.some((f) => s > f.s0 - m && s < f.s1 + m);
  const corners = (a, c) => acc.slice(1, -1).filter((s) => s > a + 0.3 && s < c - 0.3).map((s) => LS.at(s)), steps = (a, c) => { const out = [LS.at(a), ...corners(a, c)]; if (ctx.ground) for (let s = a + 1.2; s < c - 0.6; s += 1.2) out.push(LS.at(s)); out.push(LS.at(c)); return out.sort((u, v) => u.s - v.s); };
  const fine = (a, c, step) => { const out = [LS.at(a), ...corners(a, c)]; for (let s = a + step; s < c - step * 0.3; s += step) out.push(LS.at(s)); out.push(LS.at(c)); return out.sort((u, v) => u.s - v.s); };
  const piece = (a, c, base, h, extra = {}) => { if (c - a < 0.04 || h < 0.05) return; kitInto(b, 'wall', masonryOf(p, { height: h, thickness: t, batter: p.batter, coping: 'none', ...extra }), { labels: { body: FP.masonry, frame: FP.masonry2 }, lod: Math.min(lod, 2), path: steps(a, c).map((st) => P3(st, 0, base)) }); };
  // the body, in runs between the breaks
  const runs = []; { let s = 0; for (const f of cuts) { runs.push([s, f.s0]); s = f.s1; } runs.push([s, len]); }
  for (const [a, c] of runs) piece(a, c, 0, H);
  for (const f of F) {
    const mid = (f.s0 + f.s1) / 2, st = LS.at(mid);
    if (f.type === 'gate') gateway(b, p, ctx, f);
    else if (f.type === 'gap') {
      // tumbled: the wall stepped down on both sides to a low line of stones, a heap of fallen stones across the gap
      const w = f.s1 - f.s0, h1 = 0.82, h2 = 0.5, h3 = 0.2;
      piece(f.s0, f.s0 + 0.45, 0, H * h1); piece(f.s0 + 0.45, f.s0 + 1.05, 0, H * h2); piece(f.s1 - 0.45, f.s1, 0, H * h1); piece(f.s1 - 1.05, f.s1 - 0.45, 0, H * h2); piece(f.s0 + 1.05, f.s1 - 1.05, 0, H * h3);
      const n = Math.round(w * (lod ? 9 : 16));
      for (let k = 0; k < n; k++) { const s = lerp(f.s0 + 0.2, f.s1 - 0.2, rng()), e = Math.abs(s - mid) / (w / 2), r = 0.07 + 0.16 * rng(), q = LS.at(s), u = (rng() - 0.5) * (t + 0.8), y = r * 0.5 + (1 - e) * H * 0.22 * rng(), c = P3(q, u, y);
        b.at(T.chain(T.move(c[0], c[1], c[2]), T.rotY(rng() * TAU), T.rotX((rng() - 0.5) * 0.7)), () => pillow(b, { c: [0, 0, 0], r: [r * (0.9 + 0.5 * rng()), r * (0.5 + 0.3 * rng()), r * (0.7 + 0.3 * rng())], e1: 0.5 + 0.3 * rng(), e2: 0.5 + 0.3 * rng(), seg: lod ? 7 : 9, rings: lod ? 4 : 5, part: FP.stone, shade: 0.4 + 0.25 * rng() })); }
    }
  }
  // sheep creeps and the wall above them: the runs stop at the hole, the wall carries on over a lintel
  for (const f of F.filter((q) => q.type === 'creep')) { const mid = (f.s0 + f.s1) / 2, hw = 0.275, lh = 0.45, st = LS.at(mid);
    piece(mid - hw - 0.1, mid + hw + 0.1, lh + 0.07, H - lh - 0.07);
    block(b, { c: P3(st, 0, lh), sx: hw * 2 + 0.5, sy: 0.08, sz: t + 0.08, yaw: LS.yaw(st), part: FP.stone, shade: 0.5, rng }); }
  // the top: stones set on edge (or flat slabs, or a turf cap), each its own height and lean; some gone where nobody looks after it
  const rowCopes = !!ctx.copeRow && p.coping === 'on-edge', segs = rowCopes ? copeSegs(p, L, LS, F, lift) : [], seams = [];
  // the row's stones (the same ones createFurniture draws with copeRow): the seams between them are where the moss sits, and the gaps where one fell
  for (const sg of segs) { const st = copeStones(sg.line, sg.o); for (let i = 0; i + 1 < st.length; i++) { const u = st[i], v = st[i + 1], gap = v.s - u.s; seams.push({ s: sg.a + (u.s + v.s) / 2, gap: gap > 0.16 ? gap : 0 }); } }
  const copeRun = (a, c) => {
    if (p.coping === 'none' || (rowCopes && p.coping === 'on-edge')) return;
    if (p.coping === 'on-edge' && lod < 2) { let s = a + 0.02; while (s < c - 0.05) { const th = 0.09 + 0.09 * rng(); if (s + th > c) break; const mid = s + th / 2; s += th * (0.82 + 0.22 * rng()); if (inStile(mid, 0.5) || rng() < 0.05 * letGo * 2) continue;
        const st = LS.at(mid), hs = 0.2 + 0.14 * rng(), wd = tTop * (0.8 + 0.2 * rng()), off = (rng() - 0.5) * 0.05, q = P3(st, off, H - 0.03);
        copeStone(b, { c: q, th, hs, wd, yaw: LS.yaw(st), lean: (rng() - 0.5) * 0.42, roll: (rng() - 0.5) * 0.14, shade: 0.4 + 0.25 * rng(), rng, lod }); } return; }
    const S = fine(a, c, 0.8), pos = (st, u, y) => LS.pos(st, u, y + lift(st));
    if (p.coping === 'on-edge') sweep(b, S, (i) => { const hh = 0.24 + 0.1 * noise2(S[i].s * 2.1, 5, p.seed), w = tTop * 0.42; return [[-w, H - 0.03], [w, H - 0.03], [w * 0.85, H + hh], [-w * 0.85, H + hh]]; }, { part: FP.stone, shade: 0.45, crease: 0.6, pos });
    else if (p.coping === 'flat') { let s = a; while (s < c - 0.02) { const l = Math.min(0.5 + 0.5 * rng(), c - s), S2 = [LS.at(s + 0.004), LS.at(s + l - 0.004)], w = tTop / 2 + 0.05 + (rng() - 0.5) * 0.04, dy = (rng() - 0.5) * 0.015; sweep(b, S2, [[-w, H - 0.04 + dy], [w, H - 0.04 + dy], [w * 1.01, H + 0.02 + dy], [w * 0.95, H + 0.062 + dy], [w * 0.55, H + 0.078 + dy], [-w * 0.55, H + 0.078 + dy], [-w * 0.95, H + 0.062 + dy], [-w * 1.01, H + 0.02 + dy]], { part: FP.stone, shade: 0.5, pos }); s += l; } }
    else sweep(b, S, (i) => { const n = noise2(S[i].s * 1.3, 2, p.seed), r = tTop / 2 + 0.07; return [[-r, H - 0.05], [r, H - 0.05], [r * 0.82, H + 0.1 + 0.08 * n], [0, H + 0.16 + 0.1 * n], [-r * 0.82, H + 0.1 + 0.08 * n]]; }, { part: FP.grass, shade: 0.5, crease: 0.9, pos });
  };
  for (const [a, c] of runs) copeRun(a, c);
  for (const f of F) if (f.type === 'gap') { for (let k = 0; k < 4; k++) { const s = lerp(f.s0 + 0.5, f.s1 - 0.5, rng()), st = LS.at(s), q = P3(st, (rng() - 0.5) * 0.3, 0.25 + rng() * 0.12); block(b, { c: q, sx: 0.09, sy: 0.22, sz: tTop * 0.8, yaw: LS.yaw(st), lean: (rng() - 0.5) * 1.6, part: FP.stone, shade: 0.45, rng }); } }
  // the stiles: stones jutting out as steps up one side and down the other, a flat stone across the top
  for (const f of stiles) { const mid = (f.s0 + f.s1) / 2, st = LS.at(mid), pr = 0.6, hw = (t + tTop) / 4;
    for (const [dx, y, sd] of [[-0.45, 0.36, 1], [-0.04, 0.74, 1], [0.04, 0.74, -1], [0.45, 0.36, -1]]) { const q = LS.at(mid + dx), c = P3(q, sd * (hw - 0.25 + pr / 2 + 0.05), y - 0.04); block(b, { c, sx: 0.5, sy: 0.12, sz: pr + 0.3, yaw: LS.yaw(q), part: FP.stone, shade: 0.5, rng, bevel: 0.03 }); }
    block(b, { c: P3(st, 0, H - 0.05), sx: 1.0, sy: 0.11, sz: tTop + 0.16, yaw: LS.yaw(st), part: FP.stone, shade: 0.5, rng, bevel: 0.035 }); }
  // through-stones: slabs jutting from both faces about two thirds of the way up, one every few metres
  if (p.through > 0) for (const [a, c] of runs) { let s = a + p.through * (0.3 + 0.5 * rng()); while (s < c - 0.3) { if (!inStile(s, 0.8)) { const st = LS.at(s), y = H * (0.5 + 0.16 * rng()), half = lerp(t, tTop, y / H) / 2, wd = half * 2 + 0.1 + 0.26 * rng(), off = (rng() - 0.5) * 0.2, q = P3(st, off, y);
        block(b, { c: q, sx: 0.34 + 0.22 * rng(), sy: 0.07 + 0.05 * rng(), sz: wd, yaw: LS.yaw(st), lean: (rng() - 0.5) * 0.1, roll: (rng() - 0.5) * 0.12, part: FP.stone, shade: 0.45 + 0.2 * rng(), rng, bevel: lod < 1 ? 0.022 : 0 }); } s += p.through * (0.75 + 0.5 * rng()); } }
  // moss and lichen low: a raised band (up to 13 cm) buried the sward's patches (1.2 cm up) and read as a dark strip
  const amp = clamp(0.3 + 0.9 * (0.4 * g + letGo), 0.3, 1.2), swd = !!ctx.sward;
  for (const [a, c] of runs) {
    const S = fine(a, c, lod ? 1.2 : 0.55);
    for (const sd of [1, -1]) b.grid(S.length, 3, (i, j) => { const n = noise2(S[i].s * 0.9, sd * 3.3, p.seed + 7), hh = amp * (0.03 + 0.1 * n); return P3(S[i], sd * (j === 0 ? t / 2 - 0.05 : j === 1 ? t / 2 + 0.1 + 0.05 * amp : t / 2 + 0.3 + 0.25 * amp * n), swd ? (j === 0 ? 0.01 : 0.006) : j === 0 ? 0.03 + hh * 0.7 : j === 1 ? hh : 0.012); }, { part: FP.grass, shade: 0.5, crease: 0.9, out: LS.pos(S[0], 0, -50) });
    if (lod < 2) {
      const nm = Math.round((c - a) * (0.15 + 1.8 * letGo * (0.4 + g)) * (lod ? 0.5 : 1));
      if (rowCopes) {
        // moss cushions sit between the copes: flat low pillows lying across the top course at a seam, lower than the stones beside them (and bigger where one has fallen)
        const here = seams.filter((q) => q.s > a + 0.1 && q.s < c - 0.1 && !inStile(q.s, 0.6)), pr = Math.min(0.5, 0.8 * nm / Math.max(1, here.length));
        for (const q of here) { if (rng() > pr * (q.gap ? 2.5 : 1)) continue; const st = LS.at(q.s), n = q.gap ? 3 : 1 + Math.floor(1.6 * rng()), big = q.gap ? Math.min(1.8, 1 + q.gap * 4) : 1;
          for (let k = 0; k < n; k++) { const u = (k / Math.max(1, n - 1) - 0.5) * tTop * 0.7 + (rng() - 0.5) * 0.04, cc = P3(st, u, H + 0.045 + 0.04 * rng()), rs = (0.035 + 0.03 * rng()) * big;
            b.at(T.chain(T.move(cc[0], cc[1], cc[2]), T.rotY(LS.yaw(st) + (rng() - 0.5) * 0.6)), () => pillow(b, { c: [0, 0, 0], r: [rs * (1.2 + 1.2 * rng()), rs * (0.38 + 0.2 * rng()), rs * (1.3 + 1.0 * rng())], e1: 0.85, e2: 0.9, seg: 8, rings: 5, part: FP.moss, shade: 0.3 + 0.3 * rng() })); } }
      } else for (let k = 0; k < nm; k++) { const s = lerp(a, c, rng()), st = LS.at(s); if (inStile(s, 0.6)) continue; const r = 0.06 + 0.09 * rng(), q = P3(st, (rng() - 0.5) * tTop * 0.6, H + 0.04 + rng() * 0.12); pillow(b, { c: q, r: [r * 1.4, r * 0.45, r], e1: 0.7, e2: 0.8, seg: 6, rings: 3, part: FP.moss, shade: 0.45 + 0.3 * rng() }); }
      const nf = Math.round((c - a) * (0.1 + 0.8 * letGo) * (lod ? 0.5 : 1)); for (let k = 0; k < nf; k++) { const s = lerp(a, c, rng()), sd = rng() < 0.5 ? 1 : -1, st = LS.at(s), r = 0.05 + 0.13 * rng(), q = P3(st, sd * (t / 2 + 0.1 + 0.6 * rng()), r * 0.4);
        b.at(T.chain(T.move(q[0], q[1], q[2]), T.rotY(rng() * TAU), T.rotX((rng() - 0.5) * 0.6)), () => pillow(b, { c: [0, 0, 0], r: [r * (0.9 + 0.5 * rng()), r * (0.5 + 0.3 * rng()), r * (0.7 + 0.3 * rng())], e1: 0.5 + 0.3 * rng(), e2: 0.5 + 0.3 * rng(), seg: 7, rings: 4, part: FP.stone, shade: 0.4 + 0.25 * rng() })); } }
  }
}

// ---------------------------------------------------------------- the hedge: its plants are the Library's, its Part holds what stands under and around them
/** the breaks of a line, the same ones draw() makes (draw's first use of its generator is layout) */
const breaksOf = (p, len) => layout(p, len, rngOf(hash32('boundary', p.kind, p.seed)), 1 - p.care);
/** the gateways of a line, for a caller that must place them (the photo route slides a line until its gateway falls between a photo's two posts): [{ s0, s1, mid }] along the line, in metres from its start */
/** with engine 'lines' the family is drawn by the lanes engine (createFurniture reads this): true */
export const liveOf = (p) => p.engine === 'lines';
/** the breaks of a line for the lanes engine, in the line's own metres: { len, breaks: [{ type: gate | gap | creep | stile, s0, s1, mid: [x, z], tangent: [tx, tz] }] } */
export function liveBreaks(p, o = {}) {
  const line = lineOf(p, o), S = lineSampler(line), len = S.length, out = [];
  for (const f of breaksOf(p, len)) { const a = S.at((f.s0 + f.s1) / 2); out.push({ type: f.type, s0: f.s0, s1: f.s1, mid: [a.x, a.z], tangent: [a.tx, a.tz] }); }
  return { len, line, breaks: out };
}
export function gatewaysOf(p, o = {}) { return breaksOf(p, lineSampler(lineOf(p, o)).length).filter((f) => f.type === 'gate').map((f) => ({ s0: f.s0, s1: f.s1, mid: (f.s0 + f.s1) / 2 })); }
/** the places and sizes of the hedgerow trees along a line: [{ x, z, s, species, h }] (the botany tree recipe grows them: oak, ash, hawthorn) */
export function treeSpots(p, o = {}) {
  const L = lineOf(p, o), LS = lineSampler(L), out = []; if (p.kind !== 'hedge' || !(p.treeEvery > 0)) return out;
  const rng = rngOf(hash32('boundary-trees', p.seed)), cuts = breaksOf(p, LS.length).filter((f) => f.cut); let s = p.treeEvery * (0.2 + 0.5 * rng());
  while (s < LS.length - 1) { const st = LS.at(s), sp = p.species === 'mixed' ? (rng() < 0.55 ? 'oak' : rng() < 0.7 ? 'ash' : 'hawthorn') : p.species; if (!cuts.some((f) => s > f.s0 - 1 && s < f.s1 + 1)) out.push({ x: st.x, z: st.z, s, species: sp, h: sp === 'oak' ? 9 + 4 * rng() : sp === 'ash' ? 10 + 5 * rng() : 4 + 1.5 * rng() }); else rng(); s += p.treeEvery * (0.7 + 0.6 * rng()); }
  return out;
}
const LEAF_DEFAULT = schema.colorLeaf.default;
/** a botany tree's dials (the Library's recipe, treeDefaults) for a species at a height, the leaf colour only when it was set (a fit sets it) */
function treeParams(p, species, h, seed, extra = {}) {
  const d = treeDefaults(species), o = { ...d, height: h, seed, ...extra };
  if (p.colorLeaf !== LEAF_DEFAULT) { o.leafColor = p.colorLeaf; o.leafColor2 = mixHex(p.colorLeaf, '#9bc25a', 0.4); }
  return o;
}
/**
 * The hedge's plants for the botany tree recipe, as the field system places its own: a row of hedge shrubs (botany 'hedge', now and then a hawthorn) along each run between the breaks, and the hedgerow
 * trees at their spots. [{ role: 'hedge' | 'standard', species, params, x, y, z, yaw, seed }]; y is the bank. The scene's season (botany.setSeason) and wind are the plants' own.
 * createFurniture grows them when it has botany; treeMode 'places' leaves the standards to the scene (the sockets tree0..).
 */
export function plantsOf(p, o = {}) {
  if (p.kind !== 'hedge') return [];
  const L = lineOf(p, o), LS = lineSampler(L), len = LS.length, rng = rngOf(hash32('boundary-plants', p.seed)), cuts = breaksOf(p, len).filter((f) => f.cut), out = [], runs = []; let s0 = 0;
  for (const f of cuts) { runs.push([s0, f.s0]); s0 = f.s1; } runs.push([s0, len]);
  const wild = 1 - p.trim, sp = Math.max(0.6, p.thickness * 0.7), base = (3 * p.seed) % 7;
  let k = 0;
  for (const [a, c] of runs) {
    if (c - a < 0.4) continue;
    for (let s = a + Math.min(0.5, (c - a) / 2); s <= c - Math.min(0.3, (c - a) / 3) + 1e-6; s += sp * (0.85 + 0.3 * rng()), k++) {
      const st = LS.at(s), haw = rng() < 0.12, h = haw ? 3 + 0.9 * rng() : p.height * (0.92 + 0.16 * rng()), species = haw ? 'hawthorn' : 'hedge', u = (rng() - 0.5) * 0.15;
      const crown = haw ? 1 : clamp(p.thickness / (1.24 * h), 0.4, 2), q = LS.pos(st, u, 0);
      out.push({ role: 'hedge', species, params: treeParams(p, species, h, 1 + ((base + k) % 6), haw ? {} : { crown, gnarl: lerp(1.3, 0.35, p.trim), fullness: lerp(0.9, 1.5, p.trim) }), x: q[0], y: p.bank, z: q[2], yaw: rng() * TAU, seed: 1 + ((base + k) % 6) });
    }
  }
  if (p.treeMode === 'draw') treeSpots(p, o).forEach((t, i) => out.push({ role: 'standard', species: t.species, params: treeParams(p, t.species, t.h, 1 + ((p.seed + i * 3) % 9)), x: t.x, y: p.bank, z: t.z, yaw: 0, seed: 1 + ((p.seed + i * 3) % 9) }));
  return out;
}
/* the crumbs at a wall's foot for createFurniture: the line cut at its gateways and gaps, so no grit lies across a gate; { lines, half, care, seed, c1, c2 } or null for a hedge */
export function debrisOf(p, o = {}) {
  if (p.kind !== 'wall') return null;
  const L = lineOf(p, o), LS = lineSampler(L), len = LS.length, acc = cumOf(L), cuts = breaksOf(p, len).filter((f) => f.cut), runs = []; let s0 = 0;
  for (const f of cuts) { runs.push([s0, f.s0]); s0 = f.s1; } runs.push([s0, len]);
  const lines = runs.filter(([a, c]) => c - a > 0.1).map(([a, c]) => [a, ...acc.filter((s) => s > a + 0.3 && s < c - 0.3), c].map((s) => { const st = LS.at(s); return [st.x, st.z]; }));
  const col = stoneColours(p);
  return { lines, half: p.thickness / 2, care: p.care, seed: p.seed, c1: col.c1.map((v) => v * 1.05), c2: col.c2.map((v) => v * 1.05) };
}
/** the far tier's spec for createFurniture (boundary-far.js, rr-wall-coping-far): the runs of a wall or a hedge between its gateways and gaps (a sheep creep or a stile does not cut it), the section and the stone as seen from a distance
 *  (the look's colours when it has one: the lit and the shaded stone), the leaf; null for a fence (posts and rails stay the near tier's) */
export function farOf(p, o = {}) {
  if (p.kind === 'fence') return null;
  const L = lineOf(p, o), LS = lineSampler(L), len = LS.length, acc = cumOf(L), cuts = breaksOf(p, len).filter((f) => f.type === 'gate' || f.type === 'gap'), runs = []; let s0 = 0;
  for (const f of cuts) { runs.push([s0, f.s0]); s0 = f.s1; } runs.push([s0, len]);
  const line = runs.filter(([a, c]) => c - a > 0.3).map(([a, c]) => ({ line: [a, ...acc.filter((s) => s > a + 0.3 && s < c - 0.3), c].map((s) => { const st = LS.at(s); return [st.x, st.z]; }) }));
  const ground = typeof o.ground === 'function' ? o.ground : null, lk = p.look && p.look !== 'none' ? LOOKS[p.look] : null, sc = stoneColours(p), leaf = rgbOf(p.colorLeaf).map(linOf);
  return { kind: p.kind, runs: line, ground, height: p.height, thickness: p.thickness, batter: p.batter, copes: p.coping === 'on-edge', c1: lk?.c1 ?? sc.c1, c2: lk?.c2 ?? sc.c2, lichen: clamp(0.2 + 0.7 * p.age, 0, 1), stoneSize: p.stoneSize, care: p.care, seed: p.seed, leaf, bank: p.bank, photo: photoIdOf(p), photoMix: p.photoMix };
}
function hedge(b, p, ctx) {
  const { L, LS, len, lod, rng, letGo, lift } = ctx, W0 = p.thickness, bank = p.bank, F = layout(p, len, rng, letGo), cuts = F.filter((f) => f.cut);
  const P3 = (st, u, y) => LS.pos(st, u, y + lift(st)), pos = P3;
  const runs = []; { let s = 0; for (const f of cuts) { runs.push([s, f.s0]); s = f.s1; } runs.push([s, len]); }
  const stations = (a, c, st) => { const S = [LS.at(a)]; for (let s = a + st; s < c - st * 0.3; s += st) S.push(LS.at(s)); S.push(LS.at(c)); for (const k of ctx.acc.slice(1, -1)) if (k > a + 0.2 && k < c - 0.2) S.push(LS.at(k)); return S.sort((u, v) => u.s - v.s); };
  // the bank the hedge stands on, and the ground at its foot
  for (const [a, c] of runs) {
    if (c - a < 0.1) continue;
    if (bank > 0.02) { const S = stations(a, c, lod ? 1.2 : 0.6), wb = W0 / 2 + 0.55; sweep(b, S, [[-wb, 0], [wb, 0], [W0 / 2 + 0.1, bank], [-W0 / 2 - 0.1, bank]], { part: (cell) => (cell.j === 0 ? FP.soil : FP.grass), shade: 0.45, crease: 0.9, pos }); }
    { const S = stations(a, c, lod > 1 ? 3 : lod ? 1.2 : 0.6), w = W0 / 2 + (bank > 0.02 ? 0.5 : 0.1);
      for (const sd of [1, -1]) b.grid(S.length, 3, (i, j) => { const n = noise2(S[i].s * 0.9, sd * 2.1, p.seed + 3), hh = 0.05 + 0.14 * n * (0.5 + letGo); return P3(S[i], sd * (j === 0 ? w - 0.15 : j === 1 ? w + 0.1 : w + 0.4 + 0.25 * n), j === 0 ? 0.08 + hh * 0.5 : j === 1 ? hh : 0.012); }, { part: FP.grass, shade: 0.5, crease: 0.9, out: LS.pos(S[0], 0, -50) }); }
  }
  // gateways; a break is a trodden gap (its stems are the plants' own absence)
  for (const f of F) {
    if (f.type === 'gate') gateway(b, p, ctx, f);
    else if (f.type === 'gap' && lod < 2) { const st0 = LS.at((f.s0 + f.s1) / 2), c = LS.pos(st0, 0, 0), n = 14, rA = (f.s1 - f.s0) * 0.5, rB = W0 * 0.6, y = lift(st0) + 0.014 + bank;
      b.grid(2, n, (i, j) => { const a = TAU * j / n, w = 0.6 + 0.6 * noise2(j * 0.9, f.s0 * 0.7, p.seed); return i === 0 ? [c[0], y, c[2]] : [c[0] + (Math.cos(a) * rA * st0.tx + Math.sin(a) * rB * st0.ox) * w, y, c[2] + (Math.cos(a) * rA * st0.tz + Math.sin(a) * rB * st0.oz) * w]; }, { closed: true, part: FP.soil, shade: 0.4, out: [c[0], -50, c[2]] }); }
  }
  // the places of the hedgerow trees (the plants are grown by createFurniture, or by the scene)
  treeSpots(p, { line: L }).forEach((q, k) => b.socket('tree' + k, [q.x, bank, q.z]));
}

// ---------------------------------------------------------------- the fence: split posts and nailed rails, or slim posts and sagging wire (timber.js)
/** a timber fence along the line (a variation of the boundary: the same line, gateways and gaps, age and care). Posts every `postEvery` m leaning as much as they are neglected, the end posts of each run heavier;
 *  post-and-rail: `rails` nailed to the outside face, each bay its own (a rail sprung at one end, now and then gone); post-and-wire: round stakes, `rails` strands stapled and sagging, a stay on each strainer */
function fence(b, p, ctx) {
  const { LS, len, lod, rng, letGo, lift } = ctx, F = layout(p, len, rng, letGo), cuts = F.filter((f) => f.cut), P3 = (st, u, y) => LS.pos(st, u, y + lift(st)), H = p.height, wire = p.fence === 'post-and-wire', kinds = ['bevel', 'flat', 'peak', 'bevel', 'ragged'];
  const runs = []; { let s = 0; for (const f of cuts) { runs.push([s, f.s0]); s = f.s1; } runs.push([s, len]); }
  for (const f of F) if (f.type === 'gate') gateway(b, p, ctx, f);
  let k = 0;
  for (const [a, c] of runs) {
    if (c - a < 0.3) continue;
    const n = Math.max(1, Math.round((c - a) / p.postEvery)), posts = [];
    for (let i = 0; i <= n; i++) {
      const end = i === 0 || i === n, s = a + (c - a) * i / n + (!end ? (rng() - 0.5) * p.postEvery * 0.14 : 0), st = LS.at(s), h = H * (0.96 + 0.08 * rng()) + (end && !wire ? 0.06 : 0), amp = 0.008 + 0.05 * letGo * (end ? 0.6 : 1), lean = [(rng() - 0.5) * 2 * amp, (rng() - 0.5) * 1.2 * amp];
      const w = wire ? 0.1 : end ? 0.17 : 0.13, d = wire ? 0.1 : end ? 0.15 : 0.1;
      timberPost(b, P3(st, 0, 0), { h, sink: 0.45, w, d, round: wire ? 0.05 : 0.012, yaw: LS.yaw(st), lean, age: p.age, care: p.care, seed: p.seed * 37 + k++, lod, kind: kinds[Math.floor(rng() * kinds.length)], splits: wire ? 0.7 : 1 });
      posts.push({ st, h, lean, d });
    }
    const endOf = (q, y, u) => { const base = P3(q.st, u + y * q.lean[1], y); return [base[0] - q.st.tx * y * q.lean[0], base[1], base[2] - q.st.tz * y * q.lean[0]]; };
    for (let i = 0; i < n; i++) {
      const A = posts[i], C = posts[i + 1], yawB = LS.yaw(LS.at((A.st.s + C.st.s) / 2)), role = railOf(Math.cos(yawB), -Math.sin(yawB)), out = [A.st.ox, 0, A.st.oz];
      for (let r = 0; r < p.rails; r++) {
        const y = p.rails === 1 ? H * 0.82 : H * (0.4 + 0.52 * r / (p.rails - 1)), fall = rng() < 0.18 * letGo * letGo ? 0.12 + 0.3 * rng() : 0, gone = rng() < 0.12 * letGo * letGo;
        if (wire) { const u = A.d / 2 + 0.004, a0 = endOf(A, y, u), c0 = endOf(C, y - fall * 0.4, u); b.tube({ pts: catenary(a0, c0, 0.012 + 0.05 * letGo * rng() + fall * 0.3, lod ? 5 : 9), r: 0.0026, sides: 4, part: FP.metal, shade: 0.4 }); continue; }
        if (gone) continue;
        const u = A.d / 2 + 0.0175, a0 = endOf(A, y, u), c0 = endOf(C, y - fall, u);
        member(b, a0, c0, { w: 0.1, d: 0.035, w1: 0.09, d1: 0.034, hint: [0, 1, 0], part: role, age: p.age, lod, seed: p.seed * 53 + k * 7 + r, bow: [-(0.004 + 0.014 * letGo) * (0.5 + rng()), 0], checks: 1, shakes: rng() < 0.4 ? 1 : 0 });
        if (lod < 1) for (const [q, e] of [[A, a0], [C, c0]]) for (const dy of [-0.025, 0.025]) nail(b, [e[0] + out[0] * 0.0175, e[1] + dy, e[2] + out[2] * 0.0175], out, 0.0065);
      }
      if (wire && lod < 1) for (let r = 0; r < p.rails; r++) { const y = p.rails === 1 ? H * 0.82 : H * (0.4 + 0.52 * r / (p.rails - 1)); for (const q of [A, C]) { const e = endOf(q, y, q.d / 2 + 0.004); nail(b, e, out, 0.005, FP.metal); } }
    }
    if (wire && c - a > 3) for (const [i, sg] of [[0, 1], [n, -1]]) { const q = posts[i], top = endOf(q, q.h * 0.8, 0), foot = P3(LS.at(clamp(q.st.s + sg * 1.4, 0, len)), 0, 0.02); member(b, top, foot, { w: 0.085, d: 0.085, round: 0.04, part: FP.post, age: p.age, lod, seed: p.seed * 59 + i, checks: 1, shakes: 0 }); }
  }
  for (const f of F.filter((q) => q.type === 'gap')) { const a0 = P3(LS.at(f.s0 + 0.3), 0.15, 0.06), c0 = P3(LS.at(f.s1 - 0.4), -0.1, 0.03); if (!wire) member(b, a0, c0, { w: 0.1, d: 0.035, hint: [0, 1, 0], part: railOf(c0[0] - a0[0], c0[2] - a0[2]), age: p.age, lod, seed: p.seed * 61, checks: 2, shakes: 1 }); }
}

// ---------------------------------------------------------------- the entry
export function draw(b, p, lod = 0, o = {}) {
  const L = lineOf(p, o), LS = lineSampler(L), len = LS.length, K = lodOf(lod), rng = rngOf(hash32('boundary', p.kind, p.seed)), letGo = 1 - p.care, g = clamp(p.age * (1.2 - 0.4 * p.care), 0, 1);
  const ground = typeof o.ground === 'function' ? o.ground : null, lift = (st) => (ground ? ground(st.x, st.z) : 0), ctx = { L, LS, len, K, lod, rng, letGo, g, lift, ground, acc: cumOf(L).slice(), copeRow: !!o.copeRow, sward: p.kind === 'wall' && lod < 1 && o.joints !== false && o.footSkirt !== 'full' };
  if (p.kind === 'hedge') hedge(b, p, ctx); else if (p.kind === 'fence') fence(b, p, ctx); else wall(b, p, ctx);
  b.socket('start', LS.pos(LS.at(0), 0, 0)); b.socket('end', LS.pos(LS.at(len), 0, 0));
  return b;
}
export function build(p, lod = 0, o = {}) { return draw(new Part(), p, lod, o).finish(); }

// ---------------------------------------------------------------- the fit (sdk/src/recipes/fit.js): ref = { wall | stone, hedge, gate, post, size_m: { h, w }, words, light } of cropStats (fit-stats.js)
const hueOf = (c) => c.hue ?? 0, lumaHex = (h) => { const c = rgbOf(h); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
/** a colour seen in a photo is lit or in shade; stone is never darker than floor, foliage never lighter than ceil */
const within = (hex, floor, ceil) => { const l = lumaHex(hex) || 1e-3; if (l < floor) { const g = '#' + Math.round(l * 255).toString(16).padStart(2, '0').repeat(3); return shadeHex(mixHex(hex, g, 0.8 * clamp(1 - l / floor, 0, 1)), floor / l); } return l > ceil ? shadeHex(hex, ceil / l) : hex; };
/** a crop's stone: the median pulled a little toward its darkest cluster (the lit faces are brighter than their albedo); how green it is (moss, lichen, grass in the crop) and how contrasty (age) */
export function fit(ref = {}) {
  const out = {}, words = String(ref.words ?? '').toLowerCase(), S = ref.wall ?? ref.stone, Hd = ref.hedge, G = ref.gate, Po = ref.post, size = ref.size_m ?? {};
  const isHedge = /hedge/.test(words) && !/wall/.test(words) ? true : !S && !!Hd;
  const toAlbedo = (hex, lit = 0.55) => shadeHex(hex, 1 / (0.75 + 0.6 * lit));
  if (isHedge) out.kind = 'hedge'; else if (S || /wall|stone/.test(words)) out.kind = 'wall';
  if (S && !isHedge) {
    // the stone is the least colourful of the crop's big clusters (the grass round a wall is the most), moss and lichen the vivid green ones
    const cl = (S.colours ?? []).filter((c) => c.share > 0.05), grey = cl.filter((c) => c.luma < 0.85 && !(hueOf(c) > 55 && hueOf(c) < 160 && c.sat > 0.25 && c.luma > 0.2)).sort((a, b) => b.share - a.share)[0], green = cl.filter((c) => hueOf(c) > 55 && hueOf(c) < 160 && c.sat > 0.25).reduce((a, c) => a + c.share, 0);
    out.colorStone = within(toAlbedo(grey?.hex ?? S.median ?? '#76726a', 0.5), 0.3, 0.7);
    out.photo = photoFor(out.colorStone); out.photoMix = +clamp(0.4 + 1.1 * (S.contrast ?? 0.2), 0.4, 0.85).toFixed(3);   // the photographed stone the crop reads as, laid the more the more contrast the crop has
    out.care = +clamp(0.85 - 1.2 * green, 0.25, 0.95).toFixed(3); out.age = +clamp(0.3 + 1.1 * (S.contrast ?? 0.2) + 0.5 * green, 0.2, 0.95).toFixed(3);
    const h = size.h ?? (size.w && S.px ? (S.px[1] / S.px[0]) * size.w : null); if (h) { out.height = +clamp(h, 0.5, 2).toFixed(3); out.thickness = +clamp(0.42 * h, 0.4, 0.9).toFixed(3); }
    const ridges = S.figure?.ridges; if (ridges > 2 && size.w) out.stoneSize = +clamp(size.w / ridges / 0.4, 0.5, 2.2).toFixed(3);
    if (/lichen|mossy|moss/.test(words)) { out.care = Math.min(out.care, 0.3); out.age = Math.max(out.age, 0.7); }
  }
  if (Hd && isHedge) {
    // the leaf colours are the botany tree fit's (fitTree reads the crop's own clusters), the clipped look is how solid the figure is
    const ft = fitTree({ tree: Hd, species: 'hedge', size_m: size, words: ref.words, light: ref.light }), fig = Hd.figure;
    out.colorLeaf = ft.leafColor;
    if (fig?.fill != null) out.trim = +clamp((fig.fill - 0.6) / 0.35, 0, 1).toFixed(3);
    const h = size.h ?? (size.w && Hd.px ? (Hd.px[1] / Hd.px[0]) * size.w : null); if (h) { out.height = +clamp(h, 0.8, 4).toFixed(3); out.thickness = +clamp(0.55 * h, 0.8, 2.2).toFixed(3); }
  }
  if (Po) { const warmPost = (Po.sat ?? 0) > 0.22 && hueOf({ hue: Po.hue ?? 30 }) < 60; out.post = warmPost ? 'timber' : 'stone';
    // a post in a photo: its height (the crop's metres, size_m.post_h) and, for timber, its grey-brown (the lit median pulled to albedo: oak in low sun reads warmer than it is)
    const ph = size.post_h ?? Po.h_m; if (ph > 0) out.postHeight = +clamp(ph, 0.8, 3).toFixed(3);
    if (out.post === 'timber' && Po.median) out.colorWood = within(toAlbedo(Po.median, 0.6), 0.1, 0.5);
    // the weathered wood family's own fit: the post crop against the wall crop as the neutral (a graded photo), through woodRole's knobs
    if (out.post === 'timber') { const wf = fitWood({ post: Po, neutral: S, light: Po.light ?? ref.light, words: ref.words }); for (const [a, b] of Object.entries(WOOD_FIT)) if (wf[b] != null && wf[b] !== '') out[a] = wf[b]; } }
  if (/fence|rails?|palings?/.test(words) && !/gate/.test(words) && !S && !Hd) { out.kind = 'fence'; if (/wire|stock/.test(words)) out.fence = 'post-and-wire'; }
  if (G || /gate/.test(words)) { out.gates = 1;
    if (G) { const m = G.median ?? '#888888', lum = G.luma ?? 0.4, grey = (G.sat ?? 0) < 0.12, light = G.light ?? m;
      out.gate = /five|timber|wooden/.test(words) ? 'five-bar' : /steel|metal|galvan/.test(words) ? 'steel' : /white|painted/.test(words) || (grey && lum > 0.5 && /fence|hurdle|rail/.test(words)) ? 'painted' : (G.sat ?? 0) > 0.22 ? 'five-bar' : 'steel';
      if (out.gate === 'steel') out.colorGate = toAlbedo(m, 0.6); if (out.gate === 'painted') out.colorPaint = shadeHex(light, 0.9); } }
  if (/gap|tumbled|broken/.test(words)) out.gaps = 1; if (/stile/.test(words)) out.stiles = 1; if (/creep|hogg/.test(words)) out.creeps = 1;
  return out;
}

// ---------------------------------------------------------------- presets
export const PRESETS = {
  'dry-stone wall, Dales gritstone': { kind: 'wall', height: 1.4, thickness: 0.62, colorStone: '#6e6a62', look: 'dales-lane', coping: 'on-edge', through: 2.4, route: [[-5, 0], [5, 0]], age: 0.65, care: 0.55 },
  'dry-stone wall, honey limestone': { kind: 'wall', height: 1.3, thickness: 0.6, stoneSize: 1.2, colorStone: '#b3a283', coping: 'on-edge', through: 3, route: [[-5, 0], [5, 0]], age: 0.45, care: 0.7, seed: 2 },
  'dry-stone wall, grey limestone with lichen': { kind: 'wall', height: 1.35, thickness: 0.6, stoneSize: 1.1, colorStone: '#9a9890', coping: 'on-edge', through: 2.8, route: [[-5, 0], [5, 0]], age: 0.9, care: 0.4, seed: 3 },
  // a Tuscan field wall of cream travertine, fitted to a Roman travertine crop: the pitted warm stone of Worn Rock under the stones
  'dry-stone wall, travertine, Tuscan field': { kind: 'wall', height: 1.3, thickness: 0.6, stoneSize: 0.9, colorStone: '#948b7c', coping: 'on-edge', through: 3, route: [[-5, 0], [5, 0]], age: 0.55, care: 0.7, seed: 15, photo: 'travertine', photoMix: 0.65 },
  'dry-stone wall, warm sandstone': { kind: 'wall', height: 1.3, thickness: 0.58, stoneSize: 0.9, colorStone: '#9d8b72', coping: 'on-edge', through: 3, route: [[-5, 0], [5, 0]], age: 0.5, care: 0.65, seed: 4 },
  'dry-stone wall, old and mossy': { kind: 'wall', height: 1.3, thickness: 0.66, colorStone: '#625f58', coping: 'on-edge', through: 2.2, gaps: 1, route: [[-5, 0], [5, 0]], age: 0.9, care: 0.15, seed: 5 },
  'dry-stone wall with a tumbled gap': { kind: 'wall', height: 1.4, thickness: 0.62, colorStone: '#6e6a62', look: 'dales-lane', gaps: 1, route: [[-5.5, 0], [5.5, 0]], age: 0.7, care: 0.25, seed: 6 },
  'dry-stone wall, steel gate between stone posts': { kind: 'wall', height: 1.4, thickness: 0.62, colorStone: '#6e6a62', look: 'dales-lane', gates: 1, gate: 'steel', post: 'stone', gateWidth: 3.2, route: [[-5, 0], [5, 0]], age: 0.6, care: 0.55, seed: 7 },
  'dry-stone wall, five-bar gate on timber posts': { kind: 'wall', height: 1.3, thickness: 0.6, colorStone: '#7a766c', look: 'dales-lane', gates: 1, gate: 'five-bar', post: 'timber', gateWidth: 3.0, open: 0.35, route: [[-5, 0], [5, 0]], age: 0.65, care: 0.4, seed: 8 },
  'dry-stone wall, hewn oak gateposts, open': { kind: 'wall', height: 1.2, thickness: 0.62, colorStone: '#6e6a62', look: 'dales-lane', gates: 1, gate: 'none', post: 'timber', postHeight: 1.4, gateWidth: 2.2, colorWood: '#483e34', route: [[-5, 0], [5, 0]], age: 0.7, care: 0.4, seed: 21 },
  'dry-stone wall, painted five-bar gate on oak posts, sagging': { kind: 'wall', height: 1.3, thickness: 0.58, colorStone: '#4b4f45', look: 'dales-lane', coping: 'on-edge', through: 3, gates: 1, gate: 'painted', colorPaint: '#b0b1a9', post: 'timber', postHeight: 1.5, gateWidth: 3.0, route: [[-5, 0], [5, 0]], age: 0.7, care: 0.3, seed: 22 },
  'post-and-rail fence, split oak': { kind: 'fence', fence: 'post-and-rail', height: 1.15, rails: 3, postEvery: 2.4, colorWood: '#463c32', route: [[-6, 0], [6, 0]], age: 0.7, care: 0.45, seed: 23 },
  'post-and-rail fence with a field gate': { kind: 'fence', fence: 'post-and-rail', height: 1.15, rails: 3, postEvery: 2.4, gates: 1, gate: 'five-bar', post: 'timber', gateWidth: 3.0, colorWood: '#463c32', route: [[-6.5, 0], [6.5, 0]], age: 0.65, care: 0.5, seed: 24 },
  'post-and-wire stock fence, old': { kind: 'fence', fence: 'post-and-wire', height: 1.1, rails: 4, postEvery: 3.2, colorWood: '#42382f', route: [[-7, 0], [7, 0]], age: 0.8, care: 0.2, seed: 25 },
  'post-and-rail fence, let go': { kind: 'fence', fence: 'post-and-rail', height: 1.1, rails: 3, postEvery: 2.6, gaps: 1, colorWood: '#40372e', route: [[-6, 0], [6, 0]], age: 0.9, care: 0.1, seed: 26 },
  'dry-stone wall with a sheep creep': { kind: 'wall', height: 1.4, thickness: 0.62, colorStone: '#6e6a62', look: 'dales-lane', creeps: 2, route: [[-5, 0], [5, 0]], age: 0.65, care: 0.5, seed: 9 },
  'dry-stone wall with a step stile': { kind: 'wall', height: 1.35, thickness: 0.62, colorStone: '#6e6a62', look: 'dales-lane', stiles: 1, route: [[-4, 0], [4, 0]], age: 0.65, care: 0.55, seed: 10 },
  // fitted by fit() to the Dales references: the wall in the shade at Gunnerside, the wall and the white-painted gate at Surrender Bridge
  'dry-stone wall, fitted to the Gunnerside shade': { kind: 'wall', height: 1.4, thickness: 0.59, colorStone: '#4a4f44', coping: 'on-edge', through: 2.6, route: [[-5, 0], [5, 0]], age: 0.8, care: 0.3, seed: 13 },
  'dry-stone wall with a painted gate, fitted to Surrender Bridge': { kind: 'wall', height: 1.3, thickness: 0.55, colorStone: '#4b4f45', coping: 'on-edge', through: 3, gates: 1, gate: 'painted', colorPaint: '#d3d4ce', post: 'stone', gateWidth: 3.0, route: [[-5, 0], [5, 0]], age: 0.46, care: 0.85, seed: 14 },
  'low field wall, flat coped': { kind: 'wall', height: 0.95, thickness: 0.5, stoneSize: 0.8, colorStone: '#a69b86', coping: 'flat', through: 0, route: [[-5, 0], [5, 0]], age: 0.5, care: 0.7, seed: 11 },
  'lane wall, turf-topped': { kind: 'wall', height: 1.2, thickness: 0.7, colorStone: '#6a665e', look: 'dales-lane', coping: 'turf', through: 3, route: [[-5, 0], [5, 0]], age: 0.7, care: 0.35, seed: 12 },
  'hedgerow with oaks and ash': { kind: 'hedge', height: 2.2, thickness: 1.6, trim: 0.25, treeEvery: 12, species: 'mixed', route: [[-9, 0], [9, 0]], age: 0.6, care: 0.5, seed: 1 },
  'hedgerow, hawthorn with standards': { kind: 'hedge', height: 2.4, thickness: 1.7, trim: 0.2, treeEvery: 14, species: 'hawthorn', route: [[-7, 0], [7, 0]], age: 0.6, care: 0.55, seed: 2 },
  'hedge, flailed farm hedge': { kind: 'hedge', height: 1.7, thickness: 1.2, trim: 0.95, route: [[-6, 0], [6, 0]], age: 0.4, care: 0.8, seed: 3 },
  'hedge on a bank, with a gate': { kind: 'hedge', height: 1.6, thickness: 1.3, bank: 0.6, trim: 0.5, gates: 1, gate: 'five-bar', post: 'timber', gateWidth: 3.0, route: [[-5.5, 0], [5.5, 0]], age: 0.55, care: 0.55, seed: 6 },
  'hedge, overgrown with a break': { kind: 'hedge', height: 2.6, thickness: 2.0, trim: 0.05, gaps: 1, route: [[-6.5, 0], [6.5, 0]], age: 0.8, care: 0.15, seed: 7 },
  // the 24 country wall styles, the stone kinds, fences and the laid hedge of the lanes engine (lanes/map.js boundaryStylePresets)
  ...boundaryStylePresets(),
};
export const defaults = () => defaultsOf(schema);
export const validate = (params) => { const v = validateWith(schema, params); if (Array.isArray(params?.line)) v.line = params.line; return v; };
export const variant = (seed, base = defaults(), amount = 0.5) => validate({ ...variantWith(schema, validate(base), seed, amount), seed: 1 + (hash32('boundary-variant', seed) % 999) });
export const preset = (name) => validate({ ...PRESETS[name] });
export default { meta, schema, build, draw, PRESETS, defaults, validate, variant, preset, materials, fit, treeSpots, plantsOf, debrisOf, copesOf, jointsOf, farOf, gatewaysOf, liveOf, liveBreaks };
