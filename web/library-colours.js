// library-colours.js: THE PLAYGROUND'S COLOUR HELPER. Pure logic, no DOM: the panel (sdk/src/recipes/playground.js, option `colours`) calls it with the item's colour knobs { key: '#rrggbb' } in the schema's order and applies the patch it returns as ONE undo step. const T = colourTools(seedKey) seedKey: the item's id, so a roll is repeatable for that item T.palettes() -> [{ id, name, sw: [hex...] }] the Library palettes (build-colours.js growthPalettes), each with its swatches T.fromPalette(id, cur) -> { key: hex } the palette's colours laid over the knobs by lightness (dark stays dark) T.suggest(cur, n = 6) -> [{ name, patch }] analogous, complementary, triad, split, then the Library palettes nearest the current hues T.roll(cur, n) -> { name, patch } the n-th roll for this item: a seeded harmonious palette (the same n gives the same palette) Each knob keeps its own saturation and lightness (its role: foot dark, tip pale); a scheme moves the hue, a palette gives the ramp.
import { growthPalettes } from './build-colours.js';
import { palettes as allPalettes } from '/sdk/src/shading/palette.js';

const HEX = /^#[0-9a-f]{6}$/i, okHex = (h) => HEX.test(String(h ?? ''));
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export function toHsl(hex) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1)), h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
export function toHex(h, s, l) {
  h = ((h % 360) + 360) % 360; s = clamp(s); l = clamp(l);
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2, [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return '#' + [r + m, g + m, b + m].map((v) => Math.round(clamp(v) * 255).toString(16).padStart(2, '0')).join('');
}
const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const rng = (seed) => () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const hueGap = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

/** the mean hue of the knobs, weighted by saturation (a grey has none: null) */
export function baseHue(cur) {
  let x = 0, y = 0, w = 0;
  for (const hex of Object.values(cur)) { if (!okHex(hex)) continue; const [h, s, l] = toHsl(hex), k = s * (1 - Math.abs(2 * l - 1)); x += Math.cos(h * Math.PI / 180) * k; y += Math.sin(h * Math.PI / 180) * k; w += k; }
  return w > 0.02 ? (Math.atan2(y, x) * 180 / Math.PI + 360) % 360 : null;
}
/** a palette's swatches: its walls, trims and growth colours, no duplicates, at most 8 */
function swatchesOf(p) {
  const g = p.growth ?? {}, all = [...(p.walls ?? []).map((w) => w.hex), ...(p.trims ?? []).map((w) => w.hex), ...(g.leaf ?? []).map((s) => s.mature), ...(g.grass ?? []).flatMap((s) => [s.base, s.mid, s.tip]), ...(g.flower ?? []).map((f) => f.hex)];
  return [...new Set(all.filter(okHex).map((h) => h.toLowerCase()))].slice(0, 8);
}
const lightOf = (hex) => toHsl(hex)[2];
const lerpHex = (a, b, t) => { const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16), ch = (s) => Math.round(((A >> s & 255) * (1 - t) + (B >> s & 255) * t)); return '#' + [16, 8, 0].map((s) => ch(s).toString(16).padStart(2, '0')).join(''); };
/** a list of colours laid over the knobs by lightness rank: the darkest knob takes the darkest colour, the ramp is interpolated when there are fewer colours than knobs */
function ramp(cur, colours) {
  const all = Object.keys(cur), nb = Math.ceil(all.length / 3);   // knobs come in families of up to three (cool low, mid, high; warm low, mid, high): each family takes its own run of the palette's hues
  if (nb > 1 && colours.length >= nb) {
    const byHue = [...colours].sort((a, b) => toHsl(a)[0] - toHsl(b)[0]), out = {};
    for (let b = 0; b < nb; b++) Object.assign(out, ramp1(Object.fromEntries(all.slice(b * 3, b * 3 + 3).map((k) => [k, cur[k]])), byHue.slice(Math.floor(b * byHue.length / nb), Math.max(Math.floor(b * byHue.length / nb) + 1, Math.floor((b + 1) * byHue.length / nb)))));
    return out;
  }
  return ramp1(cur, colours);
}
function ramp1(cur, colours) {
  const keys = Object.keys(cur), ks = [...keys].sort((a, b) => lightOf(cur[a]) - lightOf(cur[b])), cs = [...colours].sort((a, b) => lightOf(a) - lightOf(b)), out = {};
  ks.forEach((k, i) => { const t = ks.length > 1 ? i / (ks.length - 1) : 0.5, f = t * (cs.length - 1), j = Math.min(cs.length - 1, Math.floor(f)); out[k] = cs.length === 1 ? cs[0] : lerpHex(cs[j], cs[Math.min(cs.length - 1, j + 1)], f - j); });
  return Object.fromEntries(keys.map((k) => [k, out[k]]));
}
/** a hue scheme over the knobs in schema order, in blocks (the cool three, then the warm three): each keeps its own saturation and lightness */
function scheme(cur, hues, jit = null) {
  const keys = Object.keys(cur), out = {};
  keys.forEach((k, j) => { const [, s, l] = toHsl(cur[k]), h = hues[Math.min(hues.length - 1, Math.floor(j * hues.length / keys.length))] + (jit ? (jit() - 0.5) * 8 : 0); out[k] = toHex(h, clamp(Math.max(s, 0.22), 0, 0.95), l); });
  return out;
}
const SCHEMES = [['Analogous', (h) => [h - 28, h, h + 28]], ['Complementary', (h) => [h, h + 180]], ['Triad', (h) => [h, h + 120, h + 240]], ['Split', (h) => [h, h + 150, h + 210]]];

export function colourTools(seedKey = 'x') {
  const pals = () => growthPalettes().map((p) => ({ id: p.id, name: p.name, sw: swatchesOf(p) })).filter((p) => p.sw.length > 1);
  const fallback = () => Object.values(allPalettes?.() ?? {}).filter((p) => p?.id && p.name).map((p) => ({ id: p.id, name: p.name, sw: swatchesOf(p) })).filter((p) => p.sw.length > 1);
  const palettes = () => { const a = pals(); return a.length ? a : fallback(); };
  const meanHue = (sw) => baseHue(Object.fromEntries(sw.map((h, i) => [i, h])));
  return {
    palettes,
    fromPalette(id, cur) { const p = palettes().find((q) => q.id === id); return p ? ramp(cur, p.sw) : null; },
    suggest(cur, n = 6) {
      const h0 = baseHue(cur) ?? 28, out = SCHEMES.map(([name, f]) => ({ name, patch: scheme(cur, f(h0)) }));
      const near = palettes().map((p) => ({ p, d: hueGap(meanHue(p.sw) ?? 0, h0) })).sort((a, b) => a.d - b.d).slice(0, Math.max(0, n - out.length));
      for (const { p } of near) out.push({ name: p.name, patch: ramp(cur, p.sw) });
      return out.slice(0, n);
    },
    roll(cur, n = 0) {
      const R = rng(hash(seedKey + ':' + n)); R(); R(); const pick = R(), h0 = R() * 360;
      if (pick < 0.7 || !palettes().length) { const [name, f] = SCHEMES[Math.floor(R() * SCHEMES.length)]; return { name, patch: scheme(cur, f(h0), R) }; }
      const ps = palettes(), p = ps[Math.floor(R() * ps.length)]; return { name: p.name, patch: ramp(cur, p.sw) };
    },
  };
}
