// Tables: coffee and side tables, round, oval, rectangular or a soft pebble, on a pedestal, a tulip stem, three or four slim legs, or a drum. The top is its own material role (marble, wood, glass, stone ...).
import { Part, FP, T, TAU, lerp, clamp, sgnpow, num, int, en, col, defaultsOf, validateWith, variantWith, discSlab, slab, post, lodOf, surface } from './kit.js';

export const schema = {
  shape:    en('round', ['round', 'oval', 'rect', 'pebble'], 'the outline of the top'),
  size:     num(0.9, 0.3, 2.4, 'diameter, or the length for oval, rect and pebble', { unit: 'm', vary: 0.3 }),
  width:    num(0.6, 0.25, 1.4, 'the other side (oval, rect, pebble)', { unit: 'm', vary: 0.3 }),
  height:   num(0.42, 0.25, 0.78, 'height of the top', { unit: 'm', vary: 0.25 }),
  topT:     num(0.035, 0.012, 0.09, 'thickness of the top', { unit: 'm', vary: 0.2 }),
  base:     en('legs', ['legs', 'pedestal', 'tulip', 'drum', 'slabs'], 'what it stands on'),
  legs:     int(4, 3, 6, 'number of legs (base legs)', { vary: 0 }),
  legR:     num(0.014, 0.006, 0.05, 'leg radius', { unit: 'm', vary: 0.2 }),
  splay:    num(0.06, 0, 0.25, 'how far the legs lean outward', { unit: 'm', vary: 0.3 }),
  topMat:   en('glass', ['glass', 'marble', 'wood', 'stone', 'lacquer', 'painted'], 'the material of the top'),
  baseMat:  en('metal', ['metal', 'wood', 'stone', 'iron', 'painted'], 'the material of the base (iron: painted cast iron)'),
  colorTop: col('#e9e6df', 'colour of the top (wood, lacquer and stone take it)'),
  colorBase: col('#c9a45c', 'colour of the base (metal: the tint of the metal)'),
  age:      num(0, 0, 1, 'age: outdoor weathering (0 keeps the showroom finish)', { vary: 0 }),
  care:     num(0.8, 0, 1, 'care: 1 kept, 0 let go', { vary: 0 }),
};
export const meta = { id: 'furniture-table', label: 'Tables', family: 'furniture', tags: ['table', 'coffee table', 'side table', 'round', 'pedestal', 'glass', 'marble', 'tulip', 'living room', 'bistro table', 'cafe table', 'garden table'], note: 'A top (round, oval, rectangle or pebble) on legs, a pedestal, a tulip stem or a drum.' };

export const materials = (p) => {
  const top = { glass: { id: 'lacquer-black', overrides: { color: '#1b2a33', color2: '#22333d', rough: 0.05, clearcoat: 1, ccRough: 0.02 } },   // smoked glass: a dark mirror that reflects the room (the transmissive glass class reads the frame buffer, which a room does not want)
    marble: { id: 'carrara-marble' }, wood: p.age > 0 ? surface('wood', p.colorTop, p.age, p.care) : { id: 'oak', overrides: { color: p.colorTop } }, stone: { id: 'concrete', overrides: { color: p.colorTop } }, lacquer: { id: 'lacquer-black', overrides: { color: p.colorTop } }, painted: surface('painted', p.colorTop, p.age, p.care) }[p.topMat];
  const base = { metal: { id: 'polished-gold', overrides: { color: p.colorBase } }, wood: p.age > 0 ? surface('wood', p.colorBase, p.age, p.care) : { id: 'walnut', overrides: { color: p.colorBase } }, stone: { id: 'carrara-marble' }, iron: surface('iron', p.colorBase, p.age, p.care), painted: surface('painted', p.colorBase, p.age, p.care) }[p.baseMat];
  return { top, glass: { id: 'glass-clear' }, metal: base, wood: base, stone: base };
};
const baseLabel = (p) => (p.baseMat === 'wood' ? FP.wood : p.baseMat === 'stone' ? FP.stone : FP.metal);

/** superellipse outline [[x, z], ...] counter-clockwise: width w along x, depth d along z, exponent e (2 = ellipse, 4 = a soft rectangle); pebble adds a slow wobble */
export function outline(shape, w, d, n = 48) {
  const out = []; for (let i = 0; i < n; i++) {
    const a = TAU * i / n, c = Math.cos(a), s = Math.sin(a); let e = shape === 'rect' ? 6 : 2, k = 1; if (shape === 'pebble') k = 1 + 0.07 * Math.sin(2 * a + 0.6) + 0.045 * Math.sin(3 * a + 2.1);
    out.push([w / 2 * sgnpow(c, 2 / e) * k, d / 2 * sgnpow(s, 2 / e) * k]);
  } return out;
}
/** draw the table into a Part (the cafe set draws it with its chairs); build() is this plus finish() */
export function draw(b, p, lod = 0) {
  const K = lodOf(lod), top = p.height, t = p.topT, y0 = top - t, W = p.shape === 'round' ? p.size : p.size, D = p.shape === 'round' ? p.size : p.width;
  const topLabel = FP.top, bl = baseLabel(p);
  // ---- top
  if (p.shape === 'round') discSlab(b, { r: p.size / 2, t, e: Math.min(0.012, t * 0.45), y0, seg: K.seg + 8, part: topLabel, shade: 0.5 });
  else b.at(T.chain(T.move(0, y0, 0), T.rotX(-Math.PI / 2)), () => b.extrude({ poly: outline(p.shape, W, D, K.seg + 8).map(([x, z]) => [x, -z]), depth: t, bevel: Math.min(0.008, t * 0.4), part: topLabel, shade: 0.5, crease: 0.8 }));
  // ---- base
  const ext = Math.min(W, D) / 2;
  if (p.base === 'legs') {
    const n = p.legs, r = Math.max(0.1, ext * 0.78);
    for (let k = 0; k < n; k++) { const a = TAU * k / n + Math.PI / n, x = p.shape === 'rect' ? W * 0.42 * Math.sign(Math.cos(a)) : Math.cos(a) * r * (W / (2 * ext)), z = p.shape === 'rect' ? D * 0.42 * Math.sign(Math.sin(a)) : Math.sin(a) * r * (D / (2 * ext)); const dx = Math.sign(x) * p.splay, dz = Math.sign(z) * p.splay * 0.8;
      post(b, { x: x + dx, z: z + dz, y0: 0, y1: y0 + 0.002, r0: p.legR * 0.7, r1: p.legR, sides: K.tube, part: bl, shade: 0.5, lean: [-dx, -dz] }); }
  } else if (p.base === 'pedestal') {
    b.revolve({ prof: [[0, 0], [0, ext * 0.55], [0.012, ext * 0.58], [0.03, ext * 0.5], [0.05, ext * 0.14], [y0 * 0.6, ext * 0.1], [y0 - 0.02, ext * 0.16], [y0 + 0.003, ext * 0.26], [y0 + 0.003, 0]], axis: 'y', seg: K.seg, part: bl, shade: 0.5 });
  } else if (p.base === 'tulip') {
    b.revolve({ prof: [[0, 0], [0, ext * 0.62], [0.01, ext * 0.64], [0.035, ext * 0.58], [0.1, ext * 0.2], [y0 * 0.55, ext * 0.1], [y0 * 0.85, ext * 0.14], [y0 + 0.003, ext * 0.46], [y0 + 0.003, 0]], axis: 'y', seg: K.seg, part: bl, shade: 0.5 });
  } else if (p.base === 'drum') {
    b.revolve({ prof: [[0, 0], [0, ext * 0.8], [y0 * 0.5, ext * 0.8], [y0 + 0.003, ext * 0.78], [y0 + 0.003, 0]], axis: 'y', seg: K.seg, part: bl, shade: 0.5, crease: 0.7 });
  } else {
    for (const s of [-1, 1]) b.box({ c: [s * W * 0.34, y0 / 2, 0], s: [0.04, y0, D * 0.72], round: 0.012, seg: 1, part: bl, shade: 0.5 });
  }
  b.socket('top', [0, top, 0]);
  return b;
}
export function build(p, lod = 0) { return draw(new Part(), p, lod).finish(); }

export const PRESETS = {
  'glass coffee table': { shape: 'round', size: 1.0, height: 0.42, base: 'legs', legs: 6, legR: 0.009, splay: 0.02, topMat: 'glass', baseMat: 'metal', colorBase: '#c9a45c' },
  'marble pebble': { shape: 'pebble', size: 1.25, width: 0.8, height: 0.36, topT: 0.06, base: 'slabs', topMat: 'marble', baseMat: 'stone' },
  'round side table': { shape: 'round', size: 0.46, height: 0.52, topT: 0.025, base: 'tulip', topMat: 'lacquer', baseMat: 'metal', colorTop: '#f0ede6' },
  'walnut rectangle': { shape: 'rect', size: 1.1, width: 0.55, height: 0.4, topT: 0.04, base: 'legs', legs: 4, legR: 0.022, splay: 0.05, topMat: 'wood', baseMat: 'wood', colorTop: '#7a5436', colorBase: '#5a3b26' },
  'drum stool': { shape: 'round', size: 0.4, height: 0.44, topT: 0.04, base: 'drum', topMat: 'stone', baseMat: 'stone', colorTop: '#cfc9bd' },
  'bistro table': { shape: 'round', size: 0.6, height: 0.74, topT: 0.025, base: 'pedestal', topMat: 'marble', baseMat: 'iron', colorBase: '#1e1f1d', age: 0.2, care: 0.8 },
  'cafe table, square': { shape: 'rect', size: 0.7, width: 0.7, height: 0.74, topT: 0.03, base: 'legs', legs: 4, legR: 0.013, splay: 0, topMat: 'wood', baseMat: 'iron', colorTop: '#9a6b43', colorBase: '#2f4a3a', age: 0.3, care: 0.7 },
  'taverna table': { shape: 'rect', size: 0.8, width: 0.8, height: 0.74, topT: 0.03, base: 'legs', legs: 4, legR: 0.022, splay: 0.01, topMat: 'painted', baseMat: 'painted', colorTop: '#ece8de', colorBase: '#2f6fa8', age: 0.45, care: 0.6 },
  'garden table, teak': { shape: 'rect', size: 1.4, width: 0.8, height: 0.74, topT: 0.035, base: 'legs', legs: 4, legR: 0.03, splay: 0, topMat: 'wood', baseMat: 'wood', colorTop: '#a87a4f', colorBase: '#a87a4f', age: 0.65, care: 0.7 },
  'oak oval': { shape: 'oval', size: 1.3, width: 0.7, height: 0.4, base: 'pedestal', topMat: 'wood', baseMat: 'wood', colorTop: '#c3a47a', colorBase: '#b99567' },
};
export const defaults = () => defaultsOf(schema);
export const validate = (params) => validateWith(schema, params);
export const variant = (seed, base = defaults(), amount = 0.5) => validate(variantWith(schema, validate(base), seed, amount));
export const preset = (name) => validate({ ...PRESETS[name] });
export default { meta, schema, build, draw, PRESETS, defaults, validate, variant, preset, materials };
