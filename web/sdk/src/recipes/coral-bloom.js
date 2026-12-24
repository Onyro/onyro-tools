// coral-bloom.js: THE CORAL BLOOM: a layered, ruffled bloom of flowing petal sheets on a twisting fibrous stalk, coral and sea anemone in one. 20 to 60 cm tall, 20 to 50 cm across. A. outer petals (wide, ruffled, thin) and the secondary petals (medium, undulating), 3 to 8 layers, 12 to 80 petals in all: each petal a THICK sheet (a closed solid, 0.2 to 2 cm, thinning to its rim), swept along a cubic spine that rises out of the stalk and flares, cupped across, ruffled at the rim B. the inner cluster: tight upright finger-like folds (flattened tubes, rounded tips) C. the stalk: twisted layered fibres (0 to 720 degrees) round a core, flaring at the foot and into the bloom, with small budding nubs at the base Why new: the anemone recipes (anemone.js, anemone-sweep.js, anthozoica.js) and the coral bundle draw lines and tubes; nothing in the Library sweeps a thick ruffled sheet. The tube here is the plain parallel-transport sweep every one of them uses. THE LOOK: colour by GEOMETRIC curvature, measured on the mesh in object space (never screen derivatives): concave folds deepen to the core violet, convex rims pale to the peach cream, the cavity of the bloom darkens; the colour is baked per vertex (carpets and impostors wear it as it is) and the material adds the light through the thin petal edges (materials/blocks/light-through.js, opaque) and a soft velvet sheen. Opaque, one sided, no vertex motion, colour read as a plain attribute (vertexColors off): every level qualifies for meshlets (speed/meshlet-rules.js). ATTRIBUTES on every vertex (canonical names, sdk/src/attrs/registry.js): aBloom = (curvature -1..1, curveu 0..1 along its part, partId, thickness share 0 thick..1 thin); color = the baked look. partId: 0 stalk, 1 nub, 2 inner finger, 3 secondary petal, 4 outer petal (PARTS) BLOOM_SCHEMA, BLOOM_DEFAULTS, BLOOM_PRESETS (Open, Standard, Compact, Asymmetric: the sheet's variations), BLOOM_PALETTES, BLOOM_LEVELS, PARTS bloomMesh(knobs, { lod }) -> { position, normal, color, bloom, index, tris, parts: { name: tris }, size: [x, y, z] } pure, no three.js (Node tests and the CPU still use it) coralBloomGeometry(THREE, knobs, { lod }) -> BufferGeometry (position, normal, color, aBloom; userData.attributes names the packing, userData.tris) coralBloomMaterial(THREE, TSL, knobs, { sunDir }) -> { mat, set(knobs) } one material for every bloom (R6: one shader per material type) bloomLevels(knobs) -> [{ lod, tris }] the ladder: 0 hero, 1 near, 2 mid, 3 far; an impostor past that (the LOD service's)
import { livingSkin, livingUniforms, applyLiving, livingLike } from '../shading/living-skin.js'; import { newLook, roundRows } from '../shading/look-rounds.js';
import { translucentNodes } from '../materials/blocks/translucent.js';
import { skinNodes } from '../materials/blocks/skin.js';
import { shadowLean } from '../shading/detail-layers.js';
/* the sunlit face's share that the old fixed-sun glow used to give it (skin.js skinFront), measured on the stage's presets */
export const SKIN_FRONT_CORAL = 0.52;

const num = (def, min, max, desc, x = {}) => ({ type: 'number', default: def, min, max, desc, ...x }), int = (def, min, max, desc, x = {}) => ({ type: 'integer', default: def, min, max, desc, ...x });
const colour = (def, plain, desc) => ({ type: 'color', default: def, plain, desc, group: 'colour' });
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t, sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rngOf = (s) => { s = (Math.abs(s | 0) * 7919) % 2147483646 + 1; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };

export const PARTS = { stalk: 0, nub: 1, inner: 2, secondary: 3, outer: 4 };
/* peach-cream petal edges, lilac, deep violet in the core and folds, a violet stalk, pink-lilac nubs; and four more palettes */
export const BLOOM_PALETTES = {
  sheet: { edge: '#f9d8c6', mid: '#c68ad2', core: '#4b2391', innerBase: '#3d2382', innerTip: '#a593ea', stalkBase: '#4a2763', stalkTop: '#8a5ca8', nub: '#d39ac2' },
  coral: { edge: '#fde6d2', mid: '#f19c86', core: '#97283f', innerBase: '#7a1d3a', innerTip: '#f4a78c', stalkBase: '#5e2534', stalkTop: '#b45f6d', nub: '#f2b4a2' },
  glacier: { edge: '#eef6fb', mid: '#a3c9e8', core: '#2b4c98', innerBase: '#203a7e', innerTip: '#b0dcf2', stalkBase: '#273a63', stalkTop: '#6f97c0', nub: '#cfe5f3' },
  ember: { edge: '#ffe2a8', mid: '#f08a5c', core: '#6e1d4a', innerBase: '#4d1240', innerTip: '#ffb070', stalkBase: '#3b1530', stalkTop: '#8a3b52', nub: '#f6b08c' },
  ivory: { edge: '#fbf6ec', mid: '#e3d6c6', core: '#8a6f8f', innerBase: '#6f5a86', innerTip: '#efe6f6', stalkBase: '#6a5a72', stalkTop: '#b9a9bf', nub: '#efdfe6' },
};
const SHEET = BLOOM_PALETTES.sheet, COLOUR_KEYS = Object.keys(SHEET);

export const BLOOM_SCHEMA = {
  height: num(40, 20, 60, 'how tall the bloom stands, foot to the top petal (cm)', { plain: 'height', unit: 'cm' }),
  diameter: num(36, 20, 50, 'how wide the bloom opens across (cm)', { plain: 'bloom diameter', unit: 'cm' }),
  layers: int(5, 3, 8, 'how many rings of petals, from the secondary petals inside to the wide outer layer', { plain: 'petal layers' }),
  petals: int(34, 12, 80, 'how many petals in all, shared over the layers (more on the outer rings)', { plain: 'petal count' }),
  thickness: num(0.6, 0.2, 2, 'how thick a petal sheet is at its base (cm); it thins toward the rim', { plain: 'petal thickness', unit: 'cm' }),
  ruffle: num(0.55, 0, 1, 'how deeply the petal rims ruffle, low to high', { plain: 'ruffle amplitude' }),
  twist: num(240, 0, 720, 'how far the stalk\'s fibres wind round it, foot to bloom (degrees)', { plain: 'stalk twist', unit: '°' }),
  density: num(0.5, 0, 1, 'open and airy (0) to dense and tight (1): how far the petals spread, how much they overlap', { plain: 'density' }),
  ruffleWaves: num(4, 1, 8, 'how many waves run along a petal\'s rim', { plain: 'ruffle waves' }),
  cup: num(0.45, 0, 1, 'how much each petal cups across, its edges curling in', { plain: 'cupping' }),
  curl: num(0.65, 0, 1, 'how far the outer petals fold out and down at their tips', { plain: 'outer curl' }),
  petalWidth: num(1, 0.5, 1.6, 'how wide the petals are against their length', { plain: 'petal width' }),
  variation: num(0.25, 0, 1, 'how much petals differ in length and angle', { plain: 'petal variation' }),
  asymmetry: num(0, 0, 1, 'how far the bloom leans and grows uneven, natural and organic', { plain: 'asymmetry' }),
  fingers: int(22, 0, 48, 'how many finger-like folds stand in the inner cluster', { plain: 'inner fingers' }),
  fingerHeight: num(0.6, 0.2, 1, 'how tall the inner fingers stand against the bloom', { plain: 'finger height' }),
  fingerThick: num(1, 0.5, 2, 'how thick the inner fingers are', { plain: 'finger thickness' }),
  fibres: int(8, 3, 14, 'how many twisted fibres make the stalk', { plain: 'stalk fibres' }),
  stalkThick: num(1, 0.5, 2, 'how thick the stalk is', { plain: 'stalk thickness' }),
  stalkHeight: num(0.42, 0.1, 1.5, 'how tall the stalk is, as a share of the height (a taller stalk lifts the bloom, the foot stays on the floor)', { plain: 'stalk share' }),
  nubs: int(6, 0, 14, 'how many small budding nubs cluster at the foot', { plain: 'nubs' }),
  nubSize: num(2.4, 0.8, 6, 'how big a nub is (cm)', { plain: 'nub size', unit: 'cm' }),
  /*
 * the 'palette' choice left the panel. It sat beside the playground's Palette pick, a second palette set; the colour knobs are the one set and an old saved
 * palette is laid into them (bloomUpgrade). bloomColour still reads K.palette, so a knob set saved with one builds as before anywhere else
 */
  edge: colour(SHEET.edge, 'petal edge', 'the petals\' rims and tips (peach cream)'),
  mid: colour(SHEET.mid, 'petal middle', 'the middle of a petal (lilac)'),
  core: colour(SHEET.core, 'petal core', 'the petal bases, the folds and the cavity (deep violet)'),
  innerBase: colour(SHEET.innerBase, 'fingers base', 'the inner fingers at their foot'),
  innerTip: colour(SHEET.innerTip, 'fingers tip', 'the inner fingers at their tips'),
  stalkBase: colour(SHEET.stalkBase, 'stalk foot', 'the stalk at the ground'),
  stalkTop: colour(SHEET.stalkTop, 'stalk top', 'the stalk where it opens into the bloom'),
  nub: colour(SHEET.nub, 'nubs', 'the budding nubs at the foot'),
  foldDepth: num(0.7, 0, 1, 'how far the concave folds deepen toward the core violet (by the surface\'s own curvature)', { plain: 'fold depth', group: 'colour' }),
  rimLight: num(0.5, 0, 1, 'how far the convex rims and ridges pale toward the edge colour', { plain: 'rim paling', group: 'colour' }),
  cavity: num(0.6, 0, 1, 'how dark the deep cavity of the bloom is', { plain: 'cavity', group: 'colour' }),
  through: num(1, 0, 2, 'light through the thin petal edges when the sun is behind', { plain: 'light through', group: 'colour' }),
  throughBody: num(0, 0, 2, 'the body the light goes through: 0 a thin sheet, 1 a thick body (Beer-Lambert on the baked thinness), 2 a far wrap', { plain: 'light body', group: 'colour' }),
  sheen: num(0.4, 0, 1, 'a soft velvet sheen at grazing angles', { plain: 'sheen', group: 'colour' }),
  ...roundRows('coral bloom', () => livingLike({ group: 'colour' })),
  skinFront: num(0.52, 0, 3, 'how much more of the sun the faces turned to it take (the skin block; lifted when front-lit, the body reads)', { plain: 'front light', group: 'colour' }),
  seed: int(7, 1, 99999, 'seed'),
};
export const BLOOM_DEFAULTS = Object.fromEntries(Object.entries(BLOOM_SCHEMA).map(([k, d]) => [k, d.default]));
/** the sheet's four variations (form and density) */
export const BLOOM_PRESETS = {
  standard: { about: 'balanced: five layers, a medium ruffle, a full inner cluster', knobs: { skinFront: 0.52 } },
  open: { about: 'wide and airy: the petals spread out and fold back, fewer and broader', knobs: { height: 36, diameter: 46, layers: 4, petals: 26, density: 0.1, curl: 0.85, ruffle: 0.7, cup: 0.3, petalWidth: 1.2, fingers: 16, fingerHeight: 0.5, stalkHeight: 0.42, skinFront: 0.22 } },
  compact: { about: 'tighter and denser: upright petals in many layers round a tall core', knobs: { height: 30, diameter: 24, layers: 7, petals: 52, density: 0.92, curl: 0.2, ruffle: 0.4, cup: 0.65, petalWidth: 0.85, fingers: 30, fingerHeight: 0.75, stalkHeight: 0.34, twist: 320, skinFront: 0.55 } },
  asymmetric: { about: 'natural and organic: a leaning bloom, uneven petals, a twisted stalk', knobs: { height: 48, diameter: 38, layers: 5, petals: 30, density: 0.45, asymmetry: 0.8, variation: 0.6, ruffle: 0.65, twist: 480, nubs: 9, seed: 23, skinFront: 0.39 } },
};
/** the ladder: petal grid (across, along), finger sides x rings, stalk fibre sides x rings, nub sides x rings, share of fingers kept, nubs kept */
export const BLOOM_LEVELS = [
  { pu: 12, pv: 16, fs: 7, fr: 10, bs: 6, br: 26, ns: 7, nr: 7, fk: 1, nubs: true },
  { pu: 8, pv: 10, fs: 5, fr: 7, bs: 5, br: 16, ns: 5, nr: 5, fk: 1, nubs: true },
  { pu: 5, pv: 6, fs: 4, fr: 5, bs: 4, br: 9, ns: 4, nr: 3, fk: 0.6, nubs: true },
  { pu: 3, pv: 4, fs: 3, fr: 3, bs: 3, br: 5, ns: 3, nr: 2, fk: 0.35, nubs: false },
];

const hexLin = (h) => { const n = parseInt(String(h).slice(1, 7), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255); return c.map((v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))); };
/** a part's colour: the knob when it was moved off the sheet's own colour, else the palette's */
/** an old knob set that names a palette: its colours laid into the knobs still at the sheet's own colour (what bloomColour would have shown), the name dropped */
export function bloomUpgrade(k = {}) { const pal = k.palette && k.palette !== 'sheet' ? BLOOM_PALETTES[k.palette] : null, out = { ...k }; delete out.palette; if (!pal) return out;
  for (const key of COLOUR_KEYS) { const v = k[key]; if (!(/^#[0-9a-f]{6}$/i.test(v ?? '') && v.toLowerCase() !== SHEET[key])) out[key] = pal[key]; } return out; }
export const bloomColour = (K, key) => { const v = K[key], pal = BLOOM_PALETTES[K.palette] ?? SHEET; return /^#[0-9a-f]{6}$/i.test(v ?? '') && v.toLowerCase() !== SHEET[key] ? v : pal[key]; };
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const ramp3 = (a, b, c, t) => (t < 0.5 ? mix3(a, b, clamp(t * 2, 0, 1)) : mix3(b, c, clamp(t * 2 - 1, 0, 1)));

// ---- the mesh accumulator: positions and the per-vertex facts the colour needs (part, along, thin, layer, side, cavity)
function acc() { return { p: [], part: [], along: [], thin: [], lay: [], side: [], idx: [], n: 0, tri: {} }; }
function vtx(M, x, y, z, part, along, thin, lay = 0, side = 0) { M.p.push(x, y, z); M.part.push(part); M.along.push(along); M.thin.push(thin); M.lay.push(lay); M.side.push(side); return M.n++; }
function tri(M, a, b, c, part) { M.idx.push(a, b, c); M.tri[part] = (M.tri[part] ?? 0) + 1; }

/** a tube swept along spine(t) (t 0..1) with an elliptic section (ra across the reference direction, rb along it), parallel-transported frames, a rounded apex at the tip and a closed base */
function tube(M, spine, radius, nr, ns, part, ref, o = {}) {
  const P = [], T = [];
  for (let j = 0; j <= nr; j++) P.push(spine(j / nr));
  for (let j = 0; j <= nr; j++) { const a = P[Math.max(0, j - 1)], b = P[Math.min(nr, j + 1)], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1; T.push(d.map((x) => x / l)); }
  let u = ref ?? [1, 0, 0]; { const t = T[0], k = u[0] * t[0] + u[1] * t[1] + u[2] * t[2]; u = [u[0] - k * t[0], u[1] - k * t[1], u[2] - k * t[2]]; let l = Math.hypot(...u); if (l < 1e-5) { u = Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; const k2 = u[0] * t[0] + u[1] * t[1] + u[2] * t[2]; u = [u[0] - k2 * t[0], u[1] - k2 * t[1], u[2] - k2 * t[2]]; l = Math.hypot(...u); } u = u.map((x) => x / l); }
  const rows = [];
  for (let j = 0; j <= nr; j++) {
    const t = T[j]; if (j > 0) { const k = u[0] * t[0] + u[1] * t[1] + u[2] * t[2]; u = [u[0] - k * t[0], u[1] - k * t[1], u[2] - k * t[2]]; const l = Math.hypot(...u) || 1; u = u.map((x) => x / l); }
    const w = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]], [ra, rb] = radius(j / nr), row = [];
    for (let i = 0; i < ns; i++) { const a = (i / ns) * Math.PI * 2, c = Math.cos(a) * ra, s = Math.sin(a) * rb; row.push(vtx(M, P[j][0] + u[0] * c + w[0] * s, P[j][1] + u[1] * c + w[1] * s, P[j][2] + u[2] * c + w[2] * s, part, j / nr, o.thin ?? 0, o.lay ?? 0)); }
    rows.push(row);
  }
  for (let j = 0; j < nr; j++) for (let i = 0; i < ns; i++) { const a = rows[j][i], b = rows[j][(i + 1) % ns], c = rows[j + 1][i], d = rows[j + 1][(i + 1) % ns]; tri(M, a, c, b, part); tri(M, b, c, d, part); }
  const tip = P[nr], tt = T[nr], [rt] = radius(1), apex = vtx(M, tip[0] + tt[0] * rt * 0.9, tip[1] + tt[1] * rt * 0.9, tip[2] + tt[2] * rt * 0.9, part, 1, o.thin ?? 0, o.lay ?? 0);
  for (let i = 0; i < ns; i++) tri(M, rows[nr][i], apex, rows[nr][(i + 1) % ns], part);
  const b0 = P[0], t0 = T[0], base = vtx(M, b0[0] - t0[0] * 1e-4, b0[1] - t0[1] * 1e-4, b0[2] - t0[2] * 1e-4, part, 0, o.thin ?? 0, o.lay ?? 0);
  for (let i = 0; i < ns; i++) tri(M, rows[0][(i + 1) % ns], base, rows[0][i], part);
}

/** one petal: a thick sheet over a cubic spine in its own (radial, up) plane at angle phi; top (the side toward the axis) and bottom faces and a closed rim */
function petal(M, Q, lv) {
  const { phi, B, P1, P2, E, wb, wt, T, cup, ruf, waves, ph, ph2, part, t } = Q, er = [Math.cos(phi), 0, Math.sin(phi)], et = [-Math.sin(phi), 0, Math.cos(phi)];
  const nu = Math.max(lv.pu, Math.ceil(waves * (lv === BLOOM_LEVELS[0] ? 4.5 : lv === BLOOM_LEVELS[1] ? 2.6 : 0))), nv = lv.pv, top = [], bot = [];
  const at = (v) => { const a = 1 - v; return [0, 1].map((k) => a * a * a * B[k] + 3 * a * a * v * P1[k] + 3 * a * v * v * P2[k] + v * v * v * E[k]); };
  const dAt = (v) => { const a = 1 - v; return [0, 1].map((k) => 3 * a * a * (P1[k] - B[k]) + 6 * a * v * (P2[k] - P1[k]) + 3 * v * v * (E[k] - P2[k])); };
  for (let j = 0; j <= nv; j++) {
    const v = j / nv, [r, y] = at(v), d = dAt(v), dl = Math.hypot(d[0], d[1]) || 1, dr = d[0] / dl, dy = d[1] / dl;
    const n = [-dy * er[0], dr, -dy * er[2]];   /* the sheet's normal in the (radial, up) plane: toward the axis where it rises, up where it flares */
    const s = Math.min(1, v / 0.82), w = lerp(wb, wt, Math.pow(Math.sin((s * Math.PI) / 2), 1.2)) * (v > 0.82 ? Math.sqrt(Math.max(0.02, 1 - Math.pow((v - 0.82) / 0.18, 2) * 0.82)) : 1);
    const edgeW = Math.pow(sstep(0.12, 1, v), 1.2), tR = [], bR = [];
    for (let i = 0; i <= nu; i++) {
      const u = (i / nu) * 2 - 1, au = Math.abs(u), wave = Math.sin(Math.PI * u * waves + ph) * 0.88 + Math.sin(Math.PI * u * waves * 1.7 + ph2) * 0.12;
      const off = cup * w * 0.32 * (u * u - 0.25) + ruf * w * 0.17 * edgeW * (0.2 + 0.8 * Math.pow(au, 1.5)) * wave;
      const th = T * (1 - 0.5 * v) * (1 - 0.6 * Math.pow(au, 3)), thin = clamp(1 - th / T, 0, 1);
      const cx = er[0] * r + et[0] * u * w * 0.5 + n[0] * off, cy = y + n[1] * off, cz = er[2] * r + et[2] * u * w * 0.5 + n[2] * off;
      tR.push(vtx(M, cx + n[0] * th * 0.5, cy + n[1] * th * 0.5, cz + n[2] * th * 0.5, part, v, thin, t, 1));
      bR.push(vtx(M, cx - n[0] * th * 0.5, cy - n[1] * th * 0.5, cz - n[2] * th * 0.5, part, v, thin, t, 0));
    }
    top.push(tR); bot.push(bR);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    tri(M, top[j][i], top[j][i + 1], top[j + 1][i], part); tri(M, top[j][i + 1], top[j + 1][i + 1], top[j + 1][i], part);
    tri(M, bot[j][i], bot[j + 1][i], bot[j][i + 1], part); tri(M, bot[j][i + 1], bot[j + 1][i], bot[j + 1][i + 1], part);
  }
  /* the rim: the grid's boundary walked once round, each step a quad between the top and bottom faces, turned to face out of the sheet */
  const loop = []; for (let i = 0; i < nu; i++) loop.push([0, i]); for (let j = 0; j < nv; j++) loop.push([j, nu]); for (let i = nu; i > 0; i--) loop.push([nv, i]); for (let j = nv; j > 0; j--) loop.push([j, 0]);
  const cOf = (j) => { const [r, y] = at(j / nv); return [er[0] * r, y, er[2] * r]; }, p = M.p;
  for (let k = 0; k < loop.length; k++) {
    const [ja, ia] = loop[k], [jb, ib] = loop[(k + 1) % loop.length], a = top[ja][ia], b = top[jb][ib], c = bot[jb][ib], d = bot[ja][ia];
    const e1 = [p[3 * b] - p[3 * a], p[3 * b + 1] - p[3 * a + 1], p[3 * b + 2] - p[3 * a + 2]], e2 = [p[3 * c] - p[3 * a], p[3 * c + 1] - p[3 * a + 1], p[3 * c + 2] - p[3 * a + 2]];
    const nn = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], ctr = cOf((ja + jb) / 2), mid = [(p[3 * a] + p[3 * b]) / 2 - ctr[0], (p[3 * a + 1] + p[3 * b + 1]) / 2 - ctr[1], (p[3 * a + 2] + p[3 * b + 2]) / 2 - ctr[2]];
    if (nn[0] * mid[0] + nn[1] * mid[1] + nn[2] * mid[2] >= 0) { tri(M, a, b, c, part); tri(M, a, c, d, part); } else { tri(M, a, c, b, part); tri(M, a, d, c, part); }
  }
}

/** the whole bloom as plain arrays */
export function bloomMesh(K0 = {}, o = {}) {
  const K = { ...BLOOM_DEFAULTS, ...K0 }, lv = BLOOM_LEVELS[clamp(o.lod ?? 0, 0, 3) | 0], R = rngOf(K.seed), M = acc();
  const H0 = K.height / 100, D = K.diameter / 100, Rb = D / 2, T = K.thickness / 100, dens = K.density, yS = H0 * K.stalkHeight, H = yS + H0 * 0.58, Rs = D * 0.08 * K.stalkThick;
  const phA = R() * Math.PI * 2, asym = K.asymmetry, openF = lerp(1.05, 0.66, dens), nL = K.layers;
  const rsAt = (y) => { const f = clamp(y / yS, 0, 1.4); return Rs * (1 + 0.95 * Math.pow(Math.max(0, 1 - f * 1.6), 3) + 1.3 * Math.pow(Math.min(f, 1.2), 4)); };
  // C. the stalk: a core and the twisted fibres, from the ground into the bloom's foot
  const yTop = yS + (H - yS) * 0.1, tw = (K.twist * Math.PI) / 180;
  tube(M, (t) => [0, -0.004 + t * (yTop + 0.004), 0], (t) => { const r = rsAt(t * yTop) * 0.55; return [r, r]; }, lv.br, lv.bs, PARTS.stalk, [1, 0, 0]);
  for (let f = 0; f < K.fibres; f++) {
    const a0 = (f / K.fibres) * Math.PI * 2 + (R() - 0.5) * 0.4, ro = 0.58 + R() * 0.22, twK = 0.85 + R() * 0.3, wob = R() * 6.28, fr = (1.2 * Math.PI * ro) / K.fibres * (0.85 + R() * 0.35);
    tube(M, (t) => { const y = -0.004 + t * (yTop + 0.004), a = a0 + tw * twK * clamp(y / yS, 0, 1.1), r = rsAt(y) * ro * (1 + 0.1 * Math.sin(t * 9 + wob)); return [Math.cos(a) * r, y, Math.sin(a) * r]; },
      (t) => { const r = rsAt(t * yTop) * fr * (t > 0.9 ? 0.75 : 1); return [r, r * 0.8]; }, lv.br, lv.bs, PARTS.stalk, [Math.cos(a0), 0, Math.sin(a0)]);
  }
  // the nubs: small buds in an arc round the foot, a few with a bud of their own
  if (lv.nubs) {
    const pn = R() * Math.PI * 2;
    for (let i = 0; i < K.nubs; i++) {
      const a = pn + (R() - 0.5) * 2.4, s = (K.nubSize / 100) * (0.6 + R() * 0.6), d = rsAt(0) * (0.9 + R() * 0.7), lean = 0.25 + R() * 0.5, h = s * (1 + R() * 0.9), x0 = Math.cos(a) * d, z0 = Math.sin(a) * d;
      const bud = (bx, bz, sz, hh, ln) => tube(M, (t) => [bx + Math.cos(a) * Math.sin(ln) * hh * t, -0.002 + Math.cos(ln) * hh * t, bz + Math.sin(a) * Math.sin(ln) * hh * t], (t) => { const r = sz * 0.5 * (0.6 + 0.45 * Math.sin(Math.PI * (0.25 + 0.75 * t))); return [r, r]; }, lv.nr, lv.ns, PARTS.nub, [-Math.sin(a), 0, Math.cos(a)]);
      bud(x0, z0, s, h, lean);
      if (lv === BLOOM_LEVELS[0] && R() < 0.4) bud(x0 + Math.cos(a + 1.3) * s * 0.7, z0 + Math.sin(a + 1.3) * s * 0.7, s * 0.55, h * 0.6, lean + 0.4);
    }
  }
  // B. the inner cluster: flattened fingers rising from the bloom's heart, the middle tallest, the outer ones leaning out
  const rin = Rb * 0.17 * lerp(1.15, 0.85, dens), nF = Math.round(K.fingers * lv.fk), hb = H - yS;
  for (let i = 0; i < nF; i++) {
    const k = Math.round((i * K.fingers) / Math.max(1, nF)), rad = rin * Math.sqrt((k + 0.5) / Math.max(1, K.fingers)), ang = k * 2.39996 + R() * 0.3, hf = hb * (0.5 + 0.55 * K.fingerHeight) * (0.82 + R() * 0.25) * (1 - 0.25 * (rad / rin));
    const lean = 0.05 + 0.28 * (rad / rin) * lerp(1.1, 0.5, dens) + R() * 0.06, rf = Rb * 0.042 * K.fingerThick * (0.8 + R() * 0.4), bend = (R() - 0.5) * 0.2, c = Math.cos(ang), s = Math.sin(ang), y0 = yS + hb * 0.02;
    tube(M, (t) => { const l = lean * (0.4 + 0.8 * t), r = rad + Math.sin(l) * hf * t * 0.9; return [c * r - s * bend * hf * t * t, y0 + Math.cos(l * 0.6) * hf * t, s * r + c * bend * hf * t * t]; },
      (t) => { const r = rf * (0.7 + 0.4 * Math.sin(Math.PI * t * 0.85)) * (t > 0.85 ? Math.sqrt(Math.max(0.05, 1 - Math.pow((t - 0.85) / 0.15, 2))) : 1); return [r, r * 0.62]; }, lv.fr, lv.fs, PARTS.inner, [-s, 0, c], { lay: 0 });
  }
  // A. the petals, layer by layer: the inner (secondary) layers upright and narrow, the outer wide, flared and curled
  const wts = Array.from({ length: nL }, (_, L) => 0.6 + 0.8 * (nL > 1 ? L / (nL - 1) : 1)), wSum = wts.reduce((a, b) => a + b, 0);
  for (let L = 0; L < nL; L++) {
    const t = nL > 1 ? L / (nL - 1) : 1, n = Math.max(3, Math.round((K.petals * wts[L]) / wSum)), part = L === nL - 1 ? PARTS.outer : PARTS.secondary, r0 = Rs * (0.7 + 0.45 * t) + rin * 0.5 * (1 - t), y0 = yS + hb * (0.06 * (1 - t) - 0.03 * t);
    for (let k = 0; k < n; k++) {
      const phi = ((k + (L % 2) * 0.5) / n) * Math.PI * 2 + L * 0.7 + (R() - 0.5) * 0.35 * K.variation, side = Math.cos(phi - phA), lk = 1 + (R() - 0.5) * 0.5 * K.variation + asym * 0.3 * side;
      /* the tip: the inner layers high and near the heart, the outer far out and lower, folding out and down by curl; a dense bloom stands more upright */
      const tt = Math.pow(t, 0.9), rE = Rb * lerp(0.34, 1, tt) * openF * lk, yE = (y0 + hb * (lerp(0.6, lerp(0.66, 0.42, K.curl), t) + 0.3 * Math.sin(Math.PI * 0.85 * t) + dens * 0.12 * t)) * (1 + asym * 0.06 * side) * (1 - R() * 0.06 * K.variation);
      const aE = lerp(0.3, 1.3 + 1.2 * K.curl, t) * lerp(1.25, 0.85, dens), len = Math.hypot(rE - r0, yE - y0);
      const a0 = lerp(0.2, 0.6, t) * lerp(1.15, 0.7, dens) + (R() - 0.5) * 0.2 * K.variation, P1 = [r0 + Math.sin(a0) * len * 0.42, y0 + Math.cos(a0) * len * 0.42], P2 = [rE - Math.sin(aE) * len * 0.4, yE - Math.cos(aE) * len * 0.4];
      const wt = clamp(((0.6 + 0.5 * dens) * 2 * Math.PI * rE) / n, 0.32 * len, 0.95 * len) * K.petalWidth * (0.8 + R() * 0.4), wb = Math.max(wt * 0.3, ((2 * Math.PI * r0) / n) * 1.35);
      petal(M, { phi, B: [r0, y0], P1, P2, E: [rE, yE], wb, wt, T: T * lerp(0.8, 1, t), cup: K.cup * lerp(1.2, 0.8, t), ruf: K.ruffle * lerp(0.55, 1.1, t), waves: K.ruffleWaves * (0.8 + R() * 0.4), ph: R() * 6.28, ph2: R() * 6.28, part, t }, lv);
    }
  }
  // the lean (asymmetry): the stalk bends and the bloom tips toward one side, more with height
  if (asym > 0) { const dx = Math.cos(phA), dz = Math.sin(phA); for (let i = 0; i < M.n; i++) { const f = Math.pow(clamp(M.p[3 * i + 1] / H, 0, 1.2), 2) * asym * H * 0.14; M.p[3 * i] += dx * f; M.p[3 * i + 2] += dz * f; } }
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y1 = -Infinity; for (let i = 0; i < M.n; i++) { const x = M.p[3 * i], y = M.p[3 * i + 1], z = M.p[3 * i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; if (y > y1) y1 = y; }
  const sxz = D / Math.max(1e-4, Math.max(x1 - x0, z1 - z0)), sy = H / Math.max(1e-4, y1); for (let i = 0; i < M.n; i++) { M.p[3 * i] *= sxz; M.p[3 * i + 1] *= sy; M.p[3 * i + 2] *= sxz; }
  return finish(M, K, { H, D, yS: yS * sy, rin: rin * sxz, Rb });
}

/** normals, curvature (object space, from the mesh), cavity and the baked colour */
function finish(M, K, G) {
  const n = M.n, P = new Float32Array(M.p), I = new Uint32Array(M.idx), N = new Float32Array(n * 3);
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const q of [a, b, c]) { N[q] += nx; N[q + 1] += ny; N[q + 2] += nz; }
  }
  for (let i = 0; i < n; i++) { const l = Math.hypot(N[3 * i], N[3 * i + 1], N[3 * i + 2]) || 1; N[3 * i] /= l; N[3 * i + 1] /= l; N[3 * i + 2] /= l; }
  /* mean curvature per vertex: over its edges, the normals' turn along the edge over the edge's length (a sphere with outward normals reads +1/r); then one smoothing pass, scaled by the bloom's size */
  const H = new Float32Array(n), cnt = new Float32Array(n);
  const edge = (a, b) => { const dx = P[3 * b] - P[3 * a], dy = P[3 * b + 1] - P[3 * a + 1], dz = P[3 * b + 2] - P[3 * a + 2], l2 = dx * dx + dy * dy + dz * dz; if (!(l2 > 1e-12)) return; const k = ((N[3 * b] - N[3 * a]) * dx + (N[3 * b + 1] - N[3 * a + 1]) * dy + (N[3 * b + 2] - N[3 * a + 2]) * dz) / l2; H[a] += k; H[b] += k; cnt[a]++; cnt[b]++; };
  for (let t = 0; t < I.length; t += 3) { edge(I[t], I[t + 1]); edge(I[t + 1], I[t + 2]); edge(I[t + 2], I[t]); }
  for (let i = 0; i < n; i++) H[i] = cnt[i] ? H[i] / cnt[i] : 0;
  const S = new Float32Array(n), sc = new Float32Array(n);
  for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) { const a = I[t + e], b = I[t + ((e + 1) % 3)]; S[a] += H[b]; sc[a]++; S[b] += H[a]; sc[b]++; }
  const Lc = G.D * 0.035, curv = new Float32Array(n); for (let i = 0; i < n; i++) curv[i] = Math.tanh((0.5 * H[i] + 0.5 * (sc[i] ? S[i] / sc[i] : H[i])) * Lc);
  // the colour, part by part
  const C = {}; for (const k of COLOUR_KEYS) C[k] = hexLin(bloomColour(K, k));
  const col = new Float32Array(n * 3), bl = new Float32Array(n * 4), fd = K.foldDepth, rl = K.rimLight, cv = K.cavity;
  for (let i = 0; i < n; i++) {
    const part = M.part[i], v = M.along[i], c = curv[i], cc = Math.max(0, -c), cx = Math.max(0, c), x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2];
    let rgb, cav = 0;
    if (part >= PARTS.secondary) {
      const t = M.lay[i], topS = M.side[i];
      let pos = Math.pow(v, 1.5) * (0.5 + 0.56 * t) + 0.04 - (topS ? 0.3 * (1 - v) * (1 - 0.5 * t) : 0) - fd * 0.5 * cc + rl * 0.3 * cx;
      rgb = ramp3(C.core, C.mid, C.edge, clamp(pos, 0, 1));
      cav = Math.pow(1 - v, 1.6) * (1 - 0.45 * t) * (topS ? 1 : 0.55) * (1 - clamp(Math.hypot(x, z) / G.Rb, 0, 1) * 0.5);
    } else if (part === PARTS.inner) {
      rgb = mix3(mix3(C.innerBase, C.innerTip, Math.pow(v, 1.15)), C.core, fd * 0.45 * cc); rgb = mix3(rgb, C.innerTip, rl * 0.3 * cx * v);
      cav = Math.pow(1 - v, 2) * 0.85;
    } else if (part === PARTS.stalk) {
      rgb = mix3(mix3(C.stalkBase, C.stalkTop, clamp(y / Math.max(1e-3, G.yS), 0, 1)), C.core, fd * 0.55 * cc); rgb = mix3(rgb, C.stalkTop, rl * 0.25 * cx);
      cav = 0.3 * Math.pow(Math.max(0, 1 - y / Math.max(1e-3, G.yS * 0.35)), 2);
    } else { rgb = mix3(mix3(C.stalkTop, C.nub, 0.35 + 0.65 * v), C.core, fd * 0.35 * cc); cav = 0.3 * (1 - v); }
    const dk = 1 - cv * 0.62 * clamp(cav, 0, 1); rgb = mix3(rgb, C.core, cv * 0.35 * clamp(cav, 0, 1)).map((q) => q * dk);
    col[3 * i] = rgb[0]; col[3 * i + 1] = rgb[1]; col[3 * i + 2] = rgb[2];
    bl[4 * i] = c; bl[4 * i + 1] = v; bl[4 * i + 2] = part; bl[4 * i + 3] = M.thin[i];
  }
  const parts = Object.fromEntries(Object.entries(PARTS).map(([k, id]) => [k, M.tri[id] ?? 0]));
  return { position: P, normal: N, color: col, bloom: bl, index: I, tris: I.length / 3, parts, size: [G.D, G.H, G.D], curvature: curv };
}

/** the ladder's triangles */
export const bloomLevels = (K) => BLOOM_LEVELS.map((_, lod) => ({ lod, tris: bloomMesh(K, { lod }).tris }));

/** the bloom as a three.js geometry (position, normal, color, aBloom) */
export function coralBloomGeometry(THREE, K = {}, o = {}) {
  const m = bloomMesh(K, o), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.normal, 3)); g.setAttribute('color', new THREE.BufferAttribute(m.color, 3)); g.setAttribute('aBloom', new THREE.BufferAttribute(m.bloom, 4));
  g.setIndex(new THREE.BufferAttribute(m.index, 1)); g.computeBoundingBox(); g.computeBoundingSphere();
  g.userData.tris = m.tris; g.userData.parts = m.parts; g.userData.attributes = { curvature: 'aBloom.x', curveu: 'aBloom.y', partId: 'aBloom.z', thickness: 'aBloom.w (0 thick .. 1 thin)', Cd: 'color' }; g.userData.avgLum = 0.35;
  return g;
}

/** the bloom's material: its baked colour, the light through the thin petal edges, a velvet sheen, rims a little glossier than the folds. Opaque, front side, no vertex motion: meshlet-ready */
export function coralBloomMaterial(THREE, TSL, K0 = {}, o = {}) {
  const K = { ...BLOOM_DEFAULTS, ...K0 }, { attribute, float, vec3, mix, saturate, normalize, cameraPosition, positionWorld, normalWorld, positionLocal, uniform } = TSL;
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.55, metalness: 0 }); m.name = 'coral-bloom';
  const Cd = attribute('color', 'vec3').toVar(), A = attribute('aBloom', 'vec4'), curv = A.x, thin = saturate(A.w);
  const sd = o.sunDir ?? [-0.35, 0.55, -0.75], U = { sheen: uniform(K.sheen), sun: uniform(new THREE.Vector3(...sd).normalize()) };
  const N = normalize(normalWorld), V = normalize(cameraPosition.sub(positionWorld));
  const LT = translucentNodes({ THREE, TSL }, { mode: K.throughBody, strength: K.through, thinness: 0.62, distortion: 0.35, sharpness: 2.5, wrap: 0.45, ambient: 0.18, variation: 0.3, scale: 0.08, tint: 0.35, colour: bloomColour(K, 'edge') }, { p: positionLocal, N, V, L: U.sun, edge: thin, thick: o.bakedThick ? attribute('thick', 'float') : thin.oneMinus() });
  /*
 * the light through and the velvet sheen are lit by every light (its colour and its shadow) and the sky, no longer emission from the fixed U.sun (kept for
 * set({ sunDir }) callers, drawn by nothing): the glow faces the eye, Cd and the sheen at the rims; the bake's signed curvature feeds the skin
 */
  const LV = livingUniforms(TSL, K), H = uniform(Math.max(0.01, (K.height ?? 40) / 100)), LS = !newLook('coral bloom') ? null : livingSkin(TSL, THREE, { kind: 'petal', U: LV.U, size: H, uv: TSL.vec2(TSL.atan(TSL.positionGeometry.z, TSL.positionGeometry.x).div(Math.PI * 2).mul(3), 0), along: A.y, bend: curv, thin, part: A.z });
  const SK = skinNodes({ THREE, TSL }, { skinRimPower: 3, skinCurve: 0.3, skinFront: K.skinFront ?? SKIN_FRONT_CORAL, ...(o.skin ?? {}) }, { block: LT, base: Cd, p: positionLocal, N, V, curvature: curv, rimColour: mix(Cd, vec3(1), 0.45), rimK: U.sheen.mul(0.3), ...(LS ? { living: LS } : {}) });
  SK.install(m); m.roughnessNode = mix(float(0.62), float(0.4), saturate(curv)); if (LS) applyLiving(TSL, m, LS); shadowLean(TSL, m);   /* the shadow without the colour graph (3.3 KB to the floor) */
  const set = (k = {}) => { if (k.sheen != null) U.sheen.value = k.sheen; if (k.through != null) LT.set({ strength: k.through }); if (k.throughBody != null) LT.set({ mode: k.throughBody }); if (k.sunDir) U.sun.value.set(...k.sunDir).normalize(); LV.set(k); SK.set(k); };
  m.userData.bloom = { set, uniforms: U }; Object.defineProperty(m.userData, 'breakup', { enumerable: false, configurable: true, value: { U: LV.U, set: (k = {}) => LV.set(k) } });   /* the playground's live hook */
  return { mat: m, set };
}
