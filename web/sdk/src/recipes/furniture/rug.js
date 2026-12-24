// Rugs: round, oval, rectangular or a soft pebble; flat weave or deep pile; an optional border band. A rug is a thin slab on the floor (the floor materials work from position, so it needs no UVs).
import { Part, FP, T, num, en, col, defaultsOf, validateWith, variantWith, discSlab, lodOf } from './kit.js';
import { outline } from './table.js';

export const schema = {
  shape:  en('round', ['round', 'oval', 'rect', 'pebble'], 'the outline'),
  size:   num(2.6, 0.6, 5, 'diameter, or the length', { unit: 'm', vary: 0.3 }),
  width:  num(1.8, 0.5, 4, 'the other side (oval, rect, pebble)', { unit: 'm', vary: 0.3 }),
  pile:   num(0.022, 0.004, 0.07, 'thickness of the pile', { unit: 'm', vary: 0.3 }),
  border: num(0, 0, 0.5, 'a border band (share of the radius), 0 = none', { vary: 0.2 }),
  colorRug: col('#c8bfae', 'the rug'),
  colorBorder: col('#6f7f7a', 'the border band'),
};
export const meta = { id: 'furniture-rug', label: 'Rugs', family: 'furniture', tags: ['rug', 'carpet', 'round rug', 'wool', 'floor', 'living room'], note: 'A flat slab of pile on the floor: round, oval, rectangle or pebble, with an optional border.' };
export const materials = (p) => ({ rug: { id: 'wool', overrides: { color: p.colorRug, color2: p.colorRug, scale: 0.7 } }, fabric2: { id: 'wool', overrides: { color: p.colorBorder, color2: p.colorBorder } } });

export function build(p, lod = 0) {
  const b = new Part(), K = lodOf(lod), t = p.pile, W = p.size, D = p.shape === 'round' ? p.size : p.width;
  if (p.shape === 'round') {
    discSlab(b, { r: W / 2, t, e: Math.min(0.012, t * 0.6), seg: K.seg * 2, part: FP.rug, shade: 0.5 });
    if (p.border > 0.02) discSlab(b, { r: W / 2 * (1 - p.border) , t: t + 0.003, e: 0.002, y0: 0.0005, seg: K.seg * 2, part: FP.fabric2, shade: 0.5 });
  } else {
    b.at(T.chain(T.rotX(-Math.PI / 2)), () => b.extrude({ poly: outline(p.shape, W, D, K.seg * 2).map(([x, z]) => [x, -z]), depth: t, bevel: Math.min(0.01, t * 0.5), part: FP.rug, shade: 0.5, crease: 0.8 }));
    if (p.border > 0.02) b.at(T.chain(T.move(0, 0.0005, 0), T.rotX(-Math.PI / 2)), () => b.extrude({ poly: outline(p.shape, W * (1 - p.border), D * (1 - p.border * 1.2), K.seg * 2).map(([x, z]) => [x, -z]), depth: t + 0.003, bevel: 0.002, part: FP.fabric2, shade: 0.5, crease: 0.8 }));
  }
  return b.finish();
}
export const PRESETS = {
  'round wool': {},
  'oval flatweave': { shape: 'oval', size: 3.0, width: 2.0, pile: 0.012, colorRug: '#b8b0a0' },
  'big rectangle': { shape: 'rect', size: 3.4, width: 2.3, pile: 0.02, border: 0.08, colorRug: '#d5cdbd', colorBorder: '#556b6d' },
  'pebble shag': { shape: 'pebble', size: 2.8, width: 1.9, pile: 0.05, colorRug: '#e5ddcf' },
  'teal disc': { shape: 'round', size: 2.2, pile: 0.03, colorRug: '#3d7f87' },
};
export const defaults = () => defaultsOf(schema);
export const validate = (params) => validateWith(schema, params);
export const variant = (seed, base = defaults(), amount = 0.5) => validate(variantWith(schema, validate(base), seed, amount));
export const preset = (name) => validate({ ...PRESETS[name] });
export default { meta, schema, build, PRESETS, defaults, validate, variant, preset, materials };
