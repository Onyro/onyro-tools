// seeded randomness, colours, words. Pure JS, no three.js, no DOM: usable in a worker, in Node and on the page.
import { mulberry32Raw } from '../attrs/noise.js';
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** FNV-1a over any number of parts: the same strings always give the same number, on every machine. */
export const hash32 = (...parts) => { let h = 0x811C9DC5; for (const p of parts) { const s = String(p); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } h ^= 0x9e; h = Math.imul(h, 0x01000193); } h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); h ^= h >>> 12; return h >>> 0; };
export const rngFor = (...parts) => { let s = hash32(...parts); return mulberry32Raw(s); };
export const short = (...parts) => hash32(...parts).toString(36).padStart(7, '0').slice(-7);

// ---- colours (sRGB hex strings everywhere in a package)
export const isHex = (s) => typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s);
export const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
export const rgbToHex = (c) => '#' + c.map((v) => Math.round(clamp(v) * 255).toString(16).padStart(2, '0')).join('');
export function rgbToHsl([r, g, b]) { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; if (mx === mn) return [0, 0, l]; const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, s, l]; }
export function hslToRgb([h, s, l]) { h = ((h % 360) + 360) % 360 / 360; if (s === 0) return [l, l, l]; const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q, f = (t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; }; return [f(h + 1 / 3), f(h), f(h - 1 / 3)]; }
export const hexToHsl = (h) => rgbToHsl(hexToRgb(h)), hslToHex = (c) => rgbToHex(hslToRgb(c));
export const mixHex = (a, b, t) => { const x = hexToRgb(a), y = hexToRgb(b); return rgbToHex(x.map((v, i) => lerp(v, y[i], t))); };
/** move a colour toward another hue (degrees on the wheel), by `amount` 0..1, keeping its lightness and saturation */
export function shiftHue(hex, toHue, amount = 1) { const [h, s, l] = hexToHsl(hex); let d = ((toHue - h + 540) % 360) - 180; return hslToHex([h + d * amount, s, l]); }
export const lum = (hex) => { const [r, g, b] = hexToRgb(hex); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

/** colour words -> a pleasant hex (not the pure primaries). Used by the offline mapping to read "violet and mint" and the like. */
export const COLOR_WORDS = { red: '#c8372d', crimson: '#a31f2c', scarlet: '#d8402e', orange: '#e8802f', amber: '#e5a032', gold: '#d9a93a', golden: '#d9a93a', yellow: '#e8cf45', lime: '#9acd3c', green: '#4f9a4a', olive: '#7d8440', emerald: '#2f9e6f', mint: '#8ee0bd', teal: '#2d9aa0', turquoise: '#3cc5c0',
  cyan: '#38c8e6', aqua: '#4fd1d9', blue: '#3c6fd0', navy: '#1d3566', indigo: '#4a3f9c', violet: '#8a5ad6', purple: '#7a49a8', lavender: '#b49be0', magenta: '#d048a8', pink: '#ef88b4', rose: '#e0607e', coral: '#f0745e', salmon: '#f08a70', peach: '#f4b48c', brown: '#7a5338', tan: '#c9a77a', sand: '#d8c08a', beige: '#d9ccb0',
  white: '#eeeeea', cream: '#f0e6cc', grey: '#8d8f94', gray: '#8d8f94', silver: '#b8bcc2', black: '#16181b', charcoal: '#3a3d42', neon: '#2affd4', ivory: '#f2ecd8', terracotta: '#c0643e', ochre: '#c58a2c', rust: '#a8532a', mauve: '#a8789c', moss: '#6b7a3a', peat: '#3c3226', slate: '#55606e' };

// ---- words
export const STOP = new Set('a an the of and or to in on at by with for from into onto as is are be it its that this these those i we you your my our their his her them us then than but so very more most just all any some every each become becomes turn turns made make makes like world lens'.split(' '));
const stem = (w) => (w.length > 4 && w.endsWith('ies') ? w.slice(0, -3) + 'y' : w.length > 4 && w.endsWith('es') && /(ch|sh|ss|x)es$/.test(w) ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);
export const words = (text) => String(text).toLowerCase().replace(/[^a-z0-9\- ]+/g, ' ').split(/\s+/).filter(Boolean);
export const stems = (text) => words(text).map(stem);
export const stemOf = stem;
