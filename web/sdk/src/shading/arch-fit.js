// Architecture materials' knobs and fits. The fit contract (sdk/src/recipes/fit.js): every material that a photo can show has knobs inside a schema and a fit(ref) that sets them from a crop; colours come from the crop unless the words name one. Pure JS: the CPU fit runner, the Library writer and the shaders read the same numbers. COPPI_SCHEMA, COPPI_DEFAULTS the coppi roof's knobs (roof style 16, arch-surface.js coppiCourses reads them as uniforms: setArchFit('coppi', knobs) on the page) fitCoppi(ref) ref = { roof: cropStats of a crop of the tiles, light, words } TRAVERTINE_SCHEMA,...DEFAULTS travertine's knobs; travertineStack(knobs) the Library stack they make; travertineReshape(knobs) for roleSurface(env, 'stone:travertine', { reshape }) fitTravertine(ref) ref = { wall: cropStats of a crop of the stone, light, words }
import { clampKnobs, toAlbedo, rgbOf, hexOf, lumaOf, satOf, hueOf, mixHex, shadeHex } from '../recipes/fit-stats.js';

const num = (d, min, max, desc) => ({ type: 'number', default: d, min, max, desc }), col = (d, desc) => ({ type: 'color', default: d, desc });
const defaultsOf = (S) => Object.fromEntries(Object.entries(S).map(([k, d]) => [k, d.default]));

// ---------------------------------------------------------------- coppi
/* the Library stack's base colour: the shader turns each tile's own colour into a ratio over it, so the stack's grain and crust stay */
export const COPPI_BASE = '#a8643f';
export const COPPI_SCHEMA = {
  /* v2: muted terracotta, not bright orange; the grey a grey-brown, as old tiles weather */
  fresh: col('#bc6e3c', 'a new or replaced tile: terracotta, orange-brown in sun'),
  burnt: col('#9a6048', 'the body of an old roof: muted burnt terracotta'),
  grey: col('#857873', 'the weathered grey-brown and lichen-grey crust of old tiles'),
  greyShare: num(0.35, 0, 0.9, 'share of tiles gone grey with crust (an old roof in the hills: half and more); each roof weathers a little more or less round it'),
  freshShare: num(0.04, 0, 0.4, 'share of new, brighter tiles among the old'),
  lichen: num(0.25, 0, 1, 'yellow-orange lichen rosettes (Xanthoria) on the caps'),
  mortar: num(0.6, 0, 1, 'lime mortar bedding the ridge caps and stopping the eave'),
  moss: num(0.3, 0, 1, 'dark moss in the pans near the eave'),
};
export const COPPI_DEFAULTS = defaultsOf(COPPI_SCHEMA);

const wbOf = (c, light, lit = 0.6) => { const a = toAlbedo(c.hex, lit, light); return { ...c, a, s: satOf(a), h: hueOf(a), L: lumaOf(a) }; };
const avgOf = (xs) => { const t = xs.reduce((a, c) => a + c.share, 0); return t > 0 ? hexOf([0, 1, 2].map((i) => xs.reduce((a, c) => a + rgbOf(c.a)[i] * c.share, 0) / t)) : null; };
const holdSat = (hex, s) => { const c = rgbOf(hex), mx = Math.max(...c), cur = satOf(c); return cur <= s || mx <= 0 ? hex : hexOf(c.map((v) => mx - (mx - v) * (s / cur))); };

/** the colours of the tiles from the crop's clusters (shadowed laps left out: under 0.55 of the crop's luma), the share of grey crust, how many are new and bright */
export function fitCoppi(ref = {}) {
  const out = {}, S = ref.roof ?? ref.tiles, w = String(ref.words ?? '').toLowerCase();
  if (S?.colours?.length) {
    const cs = S.colours.filter((c) => c.share > 0.02 && c.luma >= (S.luma ?? 0.4) * 0.55).map((c) => wbOf(c, ref.light)), tot = cs.reduce((a, c) => a + c.share, 0) || 1;
    const green = (c) => c.h > 60 && c.h < 170 && c.s > 0.25, grey = cs.filter((c) => c.s < 0.24 && !green(c)), warm = cs.filter((c) => c.s >= 0.24 && (c.h < 48 || c.h > 340));
    if (warm.length) {
      const by = [...warm].sort((a, b) => b.s * (0.4 + b.L) - a.s * (0.4 + a.L)), top = by[0], rest = by.slice(1);
      const distinct = rest.length > 0 && top.s - Math.max(...rest.map((c) => c.s)) > 0.1 && top.L > Math.max(...rest.map((c) => c.L)) * 0.95;
      out.burnt = distinct ? avgOf(rest) : avgOf(warm);
      out.fresh = distinct ? top.a : mixHex(holdSat(out.burnt, 1), '#d2712f', 0.6);
      out.freshShare = +(distinct ? Math.min(0.4, (top.share / tot) * 0.9) : 0.04).toFixed(3);
    }
    if (grey.length) { out.grey = holdSat(avgOf(grey), 0.14); out.greyShare = +Math.min(0.9, (grey.reduce((a, c) => a + c.share, 0) / tot) * 1.1).toFixed(3); } else out.greyShare = 0.08;
    const yel = cs.filter((c) => c.h >= 30 && c.h <= 62 && c.s > 0.45 && c.L > (S.luma ?? 0.4) * 0.9).reduce((a, c) => a + c.share, 0);
    out.lichen = +Math.min(1, 0.15 + yel * 3).toFixed(3);
    out.moss = +Math.min(1, 0.15 + cs.filter(green).reduce((a, c) => a + c.share, 0) * 3).toFixed(3);
  }
  if (/\b(new|fresh|restored|rebuilt)\b/.test(w)) { out.greyShare = Math.min(out.greyShare ?? 1, 0.06); out.freshShare = Math.max(out.freshShare ?? 0, 0.2); }
  if (/\b(old|ancient|lichen|grey|gray|weathered|abandoned)\b/.test(w)) out.greyShare = Math.max(out.greyShare ?? 0, 0.5);
  if (/\b(patched|repaired|mended)\b/.test(w)) out.freshShare = Math.max(out.freshShare ?? 0, 0.2);
  if (/\bmortar(ed)?\b|\bpointed\b/.test(w)) out.mortar = 0.85;
  if (/\bmoss(y)?\b/.test(w)) out.moss = Math.max(out.moss ?? 0, 0.65);
  return clampKnobs(COPPI_SCHEMA, out);
}

// ---------------------------------------------------------------- travertine
export const TRAVERTINE_SCHEMA = {
  cream: col('#d3c4a4', 'the stone: cream to pale honey (Roman travertine greyer, Tuscan warmer)'),
  honey: col('#c09a64', 'the warm beds and iron stains running through it'),
  pits: num(0.8, 0, 1.5, 'the holes: voids of every size along the beds'),
  banding: num(0.5, 0, 1, 'how plainly the beds show as bands'),
  streaks: num(0.5, 0, 1, 'darker rain streaks down the face'),
  lichen: num(0.35, 0, 1, 'black lichen dots and grey crusts'),
};
export const TRAVERTINE_DEFAULTS = defaultsOf(TRAVERTINE_SCHEMA);

const fbm = (name, scale, octaves, seed, remap, extra = {}) => ({ name, noise: { type: 'fbm', scale, octaves, seed, ...(extra.noise ?? {}) }, ...(remap ? { remap } : {}), ...Object.fromEntries(Object.entries(extra).filter(([k]) => k !== 'noise')) });
/** the Library stack (stone:travertine) from its knobs: world space, self-contained (no inputs), so any recipe and any shader can ask for it by role */
export function travertineStack(k = {}) {
  const K = { ...TRAVERTINE_DEFAULTS, ...clampKnobs(TRAVERTINE_SCHEMA, k) };
  return { name: 'travertine', space: 'world', base: { color: K.cream, roughness: 0.84 }, bump: { strength: 1 }, filter: true, layers: [
    fbm('tone', 0.35, 3, 'tv-t', { levels: [0.2, 0.8] }, { target: 'color', blend: 'multiply', ramp: [[0, '#d9d2c6'], [1, '#ffffff']] }),
    fbm('honey', 0.5, 4, 'tv-h', { levels: [0.45, 0.85] }, { noise: { stretch: { axis: [0, 1, 0], k: 1.8 } } }),
    { name: 'honey-colour', from: 'honey', target: 'color', color: K.honey, amount: 0.45 },
    { name: 'beds', noise: { type: 'bands', axis: [0, 1, 0], wobble: 1.4, scale: 8, seed: 'tv-b' }, remap: { levels: [0.2, 0.8] } },
    { name: 'beds-colour', from: 'beds', target: 'color', blend: 'multiply', ramp: [[0, '#cdc1aa'], [1, '#ffffff']], amount: K.banding },
    { name: 'beds-bump', from: 'beds', target: 'bump', depth: 0.0015 * K.banding },
    { name: 'pits', noise: { type: 'cells', out: 'f1', scale: [4.5, 11, 4.5], jitter: 1, seed: 'tv-p' }, remap: [{ threshold: 0.11 * Math.sqrt(K.pits), soft: 0.04 }, { invert: true }] },
    { name: 'pit-colour', from: 'pits', target: 'color', blend: 'multiply', color: '#5f5444', amount: Math.min(1, 0.75 * K.pits) },
    { name: 'pit-bump', from: 'pits', target: 'bump', blend: 'subtract', depth: 0.006 * K.pits },
    { name: 'pores', noise: { type: 'cells', out: 'f1', scale: [24, 50, 24], jitter: 1, seed: 'tv-q' }, remap: [{ threshold: 0.12 * Math.sqrt(K.pits), soft: 0.05 }, { invert: true }] },
    { name: 'pore-colour', from: 'pores', target: 'color', blend: 'multiply', color: '#7a6c58', amount: Math.min(1, 0.55 * K.pits) },
    { name: 'pore-bump', from: 'pores', target: 'bump', blend: 'subtract', depth: 0.0018 * K.pits },
    fbm('grain', 30, 3, 'tv-g', { levels: [0.25, 0.75] }, { target: 'color', blend: 'multiply', ramp: [[0, '#d8d2c8'], [1, '#ffffff']] }),
    { name: 'grain-bump', from: 'grain', target: 'bump', depth: 0.0006 },
    fbm('streaks', [2.2, 0.16, 2.2], 4, 'tv-s', { levels: [0.5, 0.85] }, { target: 'color', blend: 'multiply', color: '#6f6658', amount: 0.6 * K.streaks }),
    fbm('crust', 2.4, 4, 'tv-c', { threshold: 0.7, soft: 0.06 }),
    { name: 'crust-colour', from: 'crust', target: 'color', color: '#a5a397', amount: 0.4 * K.lichen },
    fbm('lichen', 14, 3, 'tv-l', { threshold: 0.8, soft: 0.03 }),
    { name: 'lichen-colour', from: 'lichen', target: 'color', color: '#2f2d29', amount: 0.75 * K.lichen },
    { name: 'lichen-bump', from: 'lichen', target: 'bump', depth: 0.0004 },
  ] };
}
/** a fit's knobs onto the Library's current stack, layer by name (a later version keeps its own layers; the named ones take the knobs): roleSurface(env, 'stone:travertine', { reshape: travertineReshape(k) }) */
export function travertineReshape(k = {}) {
  const want = travertineStack(k), by = Object.fromEntries(want.layers.map((L) => [L.name, L]));
  return (st) => ({ ...st, base: { ...st.base, color: want.base.color }, layers: st.layers.map((L) => (by[L.name] ? { ...L, ...pick(by[L.name], ['color', 'amount', 'depth', 'remap']) } : L)) });
}
const pick = (o, ks) => Object.fromEntries(ks.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));

/** the stone's cream from its lit clusters, its honey from the warmest, the holes from the dark clusters' share, the streaks from the contrast, the lichen from near-black specks */
export function fitTravertine(ref = {}) {
  const out = {}, S = ref.wall ?? ref.stone, w = String(ref.words ?? '').toLowerCase();
  if (S?.colours?.length) {
    // the stone's own colour is its lit face (clusters at or above the crop's luma): the joints, holes and shade below it would make a pale stone read grey-brown
    const Lm = S.luma ?? 0.45, cs = S.colours.filter((c) => c.share > 0.02).map((c) => wbOf(c, ref.light, 0.5)), body = cs.filter((c) => c.luma >= Lm * 0.9 && c.s < 0.5);
    const warmth = (c) => { const r = rgbOf(c.a); return r[0] - r[2]; };
    if (body.length) {
      out.cream = holdSat(avgOf(body), 0.3);
      const warmest = [...body].sort((a, b) => warmth(b) - warmth(a))[0];
      out.honey = warmth(warmest) > warmth({ a: out.cream }) + 0.03 ? holdSat(warmest.a, 0.48) : mixHex(out.cream, '#b98a52', 0.45);
    }
    const tot = cs.reduce((a, c) => a + c.share, 0) || 1, dark = cs.filter((c) => c.luma < Lm * 0.6).reduce((a, c) => a + c.share, 0) / tot;
    out.pits = +Math.min(1.5, 0.35 + dark * 3).toFixed(3);
    out.streaks = +Math.min(1, Math.max(0.15, ((S.contrast ?? 0.15) - 0.05) * 4)).toFixed(3);
    out.lichen = +Math.min(1, 0.15 + cs.filter((c) => c.luma < Lm * 0.4 && c.s < 0.3).reduce((a, c) => a + c.share, 0) * 4).toFixed(3);
  }
  if (/\b(roman|grey|gray|weathered)\b/.test(w) && out.cream) out.cream = shadeHex(holdSat(out.cream, 0.12), 1);
  if (/\b(honey|golden|warm|tuscan)\b/.test(w)) out.honey = out.honey ?? '#c49a5e';
  if (/\b(banded|layered|striped)\b/.test(w)) out.banding = 0.85;
  if (/\b(polished|honed|filled|new)\b/.test(w)) { out.pits = Math.min(out.pits ?? 1, 0.35); out.lichen = 0.05; out.streaks = 0.15; }
  if (/\b(rustic|rough|pitted|holey|ancient)\b/.test(w)) out.pits = Math.max(out.pits ?? 0, 1.1);
  return clampKnobs(TRAVERTINE_SCHEMA, out);
}
