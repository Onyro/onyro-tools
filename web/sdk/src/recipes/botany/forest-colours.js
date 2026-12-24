// FOREST COLOURS. The cause: the scene's palette reached only the species our own engine draws (botany/materials.js reads the palette's leaf sets through setGrowth, globally), while the grove engine's species (beech, oak, ash, maple, scots and stone pine...) took their colours from params.leafColor and never saw the palette; birch kept its own pale leaf. One rule now, for every species and every forest, through the same per-object values in both engines' shared materials (no new shader): spec = { from: 'auto' | 'scene' | 'natural' | 'library', palette: '<library palette id>', swatches: { main, accent, tip, bark }, variation: 0..1, ground: true | false } 'auto' (the default): the scene's palette when one is in force (a picture- or art-coloured scene: activeGrowth() with a leaf amount), natural elsewhere. 'scene' and 'library' start the swatches from that palette's leaf sets (main, accent, tip: its first three sets), 'natural' from each species' own colours (no swatches: every species keeps its own). swatches: the card's own edits, over whatever the source gave (any of main, accent, tip, bark). variation: how much trees differ (0 every tree the main colour; 1 the sets' own shares). ground: the forest's ground layers take the swatches too. resolveForestColours(spec, { growth }) -> { from, swatches | null, variation, ground, leafSet | null, key } (leafSet: rows for our engine; swatches: the grove engine's palette)
import { activeGrowth, palette as libraryPalette } from '../../shading/palette.js';

export const FOREST_COLOUR_DEFAULT = { from: 'auto', palette: null, swatches: null, variation: 0.5, ground: true, noiseScale: 220, noiseStrength: 0.55, hueRange: 24 };
/*
 * THE COLOUR RANGE: a world colour field between the swatches, and each tree's own hue and value, all as the shared
 * materials' per-instance tint (lod-service attributes: no shader per tree). The card's colour section shows these beside Variation.
 */
export const FOREST_COLOUR_KNOBS = {
  noiseScale: { def: 220, min: 40, max: 1200, step: 10, unit: 'm', label: 'Colour noise scale', plain: 'How wide the patches of colour across the forest are', words: ['colour patches', 'drifts of colour'] },
  noiseStrength: { def: 0.55, min: 0, max: 1, step: 0.05, label: 'Colour noise strength', plain: 'How strongly the forest\u2019s colour drifts from patch to patch', words: ['patchy colour', 'even colour'] },
  hueRange: { def: 24, min: 0, max: 60, step: 1, unit: '\u00b0', label: 'Hue range', plain: 'How far the trees\u2019 hues spread round their colour', words: ['more hues', 'varied hues', 'one hue'] },
};
export const FOREST_COLOUR_SOURCES = ['auto', 'scene', 'natural', 'library'];
/* the swatches the card shows for 'natural' (a broadleaf's summer green, a lighter accent, a yellow-green tip, a grey-brown bark): */
export const NATURAL_SWATCHES = { main: '#4d7a2e', accent: '#5f8a34', tip: '#8fae4a', bark: '#5b4a3c' };

const hex = (h) => { const s = String(h ?? '').replace('#', ''); return s.length === 6 ? [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16) / 255) : null; };
const toHex = (c) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('');
const lighter = (h, k = 0.22) => { const c = hex(h); return c ? toHex(c.map((v) => v + (1 - v) * k)) : h; };
const okHex = (h) => !!hex(h);

/** the leaf sets a growth (a palette's greenery) gives, as up to three swatches */
function swatchesOfGrowth(g) {
  const L = (g?.leaf ?? []).filter((s) => okHex(s.mature));
  if (!L.length) return null;
  const pick = (i) => L[Math.min(i, L.length - 1)];
  return { main: pick(0).mature, accent: L[1]?.mature ?? pick(0).young ?? pick(0).mature, tip: L[2]?.mature ?? pick(0).young ?? lighter(pick(0).mature), autumn: [0, 1, 2].map((i) => pick(i).autumn ?? pick(i).mature), weights: [0, 1, 2].map((i) => (L[i] ? +L[i].weight || 1 : 0)), lift: +g.amount?.lift || 0, ...(L.length > 3 ? { more: L.slice(3).map((s) => s.mature) } : {}) };   /* more: a palette's leaf sets past the third */
}

/** the one rule: which colours a forest takes */
export function resolveForestColours(spec = {}, { growth = activeGrowth() } = {}) {
  /* the same spec under its names */
  const sp = { ...(spec ?? {}) };
  if (sp.mode != null && sp.from == null) sp.from = sp.mode;
  if (sp.groundFollows != null && sp.ground == null) sp.ground = sp.groundFollows;
  const flat = Object.fromEntries(['main', 'accent', 'tip', 'bark'].filter((k) => sp[k] != null).map((k) => [k, sp[k]]));
  if (Object.keys(flat).length) sp.swatches = { ...flat, ...(sp.swatches ?? {}) };
  const S = { ...FOREST_COLOUR_DEFAULT, ...sp };
  const sceneOn = !!(growth && (growth.amount?.leaf ?? 0) > 0 && growth.leaf?.length);
  const from = S.from === 'auto' || !FOREST_COLOUR_SOURCES.includes(S.from) ? (sceneOn ? 'scene' : 'natural') : S.from;
  let base = null;
  if (from === 'scene') base = sceneOn ? swatchesOfGrowth(growth) : null;
  else if (from === 'library') base = swatchesOfGrowth(libraryPalette(S.palette)?.growth);
  const own = S.swatches && typeof S.swatches === 'object' ? Object.fromEntries(Object.entries(S.swatches).filter(([k, v]) => ['main', 'accent', 'tip', 'bark', 'petal', 'centre', 'stem', 'leaf'].includes(k) && okHex(v))) : {};   /* the member role swatches ride along (member-knobs.js) */
  /* natural, nothing edited: every species its own colours, and our engine's leaves told so (amount 0) even while the scene's palette is in force */
  const roleOnly = !base && Object.keys(own).length > 0 && Object.keys(own).every((k) => ['petal', 'centre', 'stem', 'leaf'].includes(k));   /* only a member's role swatches: the trees keep their own colours, the swatches ride to the member (member-knobs.js) */
  if (!base && (!Object.keys(own).length || roleOnly)) return { from, swatches: roleOnly ? own : null, variation: S.variation, ground: S.ground !== false, leafSet: { M: null, cum: [2, 2, 2, 0], lift: 0 }, key: from + (roleOnly ? JSON.stringify(own) : ''), ...rangeOf(S) };
  const sw = { ...(base ?? NATURAL_SWATCHES), ...own };
  if (!base && !own.bark) delete sw.bark;   /* natural with edited leaves only: the bark stays each species' own */
  const v = Math.max(0, Math.min(1, +S.variation || 0));
  /* the shares of main, accent and tip: the palette's own weights (or 3 : 2 : 1) scaled by the variation; 0 every tree main */
  const w = base?.weights ?? [3, 2, 1], tot = w[0] + v * (w[1] + w[2]) || 1, c1 = (w[0]) / tot, c2 = (w[0] + v * w[1]) / tot;
  const cum = [v > 0.001 ? c1 : 2, v > 0.001 && w[2] > 0 ? c2 : 2];
  const autumn = base?.autumn ?? [sw.main, sw.accent, sw.tip];
  const leafSet = { M: [sw.main, sw.accent, sw.tip], Y: [lighter(sw.main), lighter(sw.accent), lighter(sw.tip)], A: autumn, cum: [cum[0], cum[1], 2, 0.9], lift: base?.lift ?? 0 };
  return { from, swatches: sw, variation: v, ground: S.ground !== false, leafSet, cum, key: from + JSON.stringify(sw) + v.toFixed(2), ...rangeOf(S) };
}

const rangeOf = (S) => ({ noiseScale: Math.max(10, +S.noiseScale || FOREST_COLOUR_DEFAULT.noiseScale), noiseStrength: Math.max(0, Math.min(1, S.noiseStrength ?? FOREST_COLOUR_DEFAULT.noiseStrength)), hueRange: Math.max(0, Math.min(90, S.hueRange ?? FOREST_COLOUR_DEFAULT.hueRange)) });
const fr = (x) => x - Math.floor(x), h2 = (i, j, s) => fr(Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453);
/** smooth value noise 0..1 (two octaves) */
function vnoise(x, z, s) { let a = 0, w = 0; for (const [f, k] of [[1, 0.65], [2.3, 0.35]]) { const X = x * f, Z = z * f, i = Math.floor(X), j = Math.floor(Z), u = X - i, v = Z - j, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
  a += k * ((h2(i, j, s) * (1 - su) + h2(i + 1, j, s) * su) * (1 - sv) + (h2(i, j + 1, s) * (1 - su) + h2(i + 1, j + 1, s) * su) * sv); w += k; } return a / w; }
function hsl(c) { const [r, g, b] = c, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn; if (d < 1e-6) return [0, 0, l]; const s = d / (1 - Math.abs(2 * l - 1)); let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [(h * 60 + 360) % 360, s, l]; }
function rgb([h, s, l]) { const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2, k = Math.floor(((h % 360) + 360) % 360 / 60); const t = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][k]; return t.map((v) => v + m); }
/** A TREE'S TINT (the LOD service's per-instance tint, a multiplier 0..2 on the shared material's colour): R from resolveForestColours, base the kind's own main colour (hex), the tree's place and seed.
 *  The colour field: a low-frequency world noise walks between the swatches (main, accent, tip) or, natural, round the base's hue; then the tree's own hue (hueRange x variation) and value. */
export function treeTint(R, baseHex, x, z, seed = 0) {
  const b = hex(baseHex); if (!b || !R) return null; const g = rangeOf(R), v = R.variation ?? 0.5, n = vnoise(x / g.noiseScale, z / g.noiseScale, 17), t = (n - 0.5) * 2 * g.noiseStrength;
  let c = b.slice();
  const sw = R.swatches ? [R.swatches.main, R.swatches.accent, R.swatches.tip].map(hex).filter(Boolean) : null;
  if (sw?.length > 1) { const k = Math.max(0, Math.min(1, n * g.noiseStrength * 2)) * (sw.length - 1), i = Math.min(sw.length - 2, Math.floor(k)), f = k - i; let tgt = sw[i].map((q, j) => q + (sw[i + 1][j] - q) * f);
    /*
 * the world noise hardly moves over a small wood, so every tree sat on the main colour. A share of the trees
 * (the variation) now each takes one of the palette's colours by its seed, the rest keep the noise field: a palette of N colours shows N hues at any size
 */
    const all = [...sw, ...(R.swatches.more ?? []).map(hex).filter(Boolean)]; if (h2(seed, 2.9, 13) < v) tgt = all[Math.floor(h2(seed, 6.1, 21) * all.length) % all.length];
    c = c.map((q, j) => q * (tgt[j] / Math.max(0.02, sw[0][j]))); }
  const H = hsl(c), r1 = h2(seed, 1.7, 3), r2 = h2(seed, 4.1, 9);
  H[0] += t * g.hueRange * 1.5 + (r1 - 0.5) * 2 * g.hueRange * v; H[2] = Math.max(0.04, Math.min(0.95, H[2] * (1 + (r2 - 0.5) * 0.3 * v + t * 0.12))); H[1] = Math.max(0, Math.min(1, H[1] * (1 + (r2 - 0.5) * 0.2 * v)));
  const o = rgb(H); return o.map((q, j) => Math.max(0.35, Math.min(1.95, q / Math.max(0.02, b[j]))));
}

/** the ground layers' tuft palette from the swatches (base darker, mid main, top tip), or null to keep their own green */
export function groundPalette(R) {
  if (!R?.swatches?.main || !R.ground) return null;
  const d = hex(R.swatches.main); return { base: d ? toHex(d.map((x) => x * 0.62)) : R.swatches.main, mid: R.swatches.main, top: R.swatches.tip ?? R.swatches.accent ?? R.swatches.main };
}
