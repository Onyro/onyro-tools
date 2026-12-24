// Appliances (products for the studio and the balcony): an outdoor heat pump (a rounded casing with a round fan grille and a side panel), a tall air unit with a round display (the studio reference), and a wall unit.
// Hard-surface parts: the casing is a rounded box, the grille is a recessed dark disc with slats, the details are small boxes. The product is the first thing the "object" experience type builds.
import { Part, FP, T, TAU, lerp, clamp, num, int, en, col, defaultsOf, validateWith, variantWith, lodOf } from './kit.js';

export const schema = {
  kind:    en('heat-pump', ['heat-pump', 'tower', 'wall-unit'], 'the product'),
  width:   num(0.95, 0.3, 1.6, 'width', { unit: 'm', vary: 0.2 }),
  height:  num(0.72, 0.18, 1.7, 'height', { unit: 'm', vary: 0.2 }),
  depth:   num(0.38, 0.12, 0.6, 'depth', { unit: 'm', vary: 0.2 }),
  round:   num(0.035, 0.005, 0.12, 'corner radius', { unit: 'm', vary: 0.3 }),
  grille:  num(0.8, 0.3, 0.95, 'size of the round grille (share of the front)', { vary: 0.2 }),
  slats:   int(26, 0, 60, 'horizontal slats across the grille', { vary: 0.3 }),
  panel:   num(0.2, 0, 0.4, 'width of the side panel (share of the width)', { vary: 0.2 }),
  feet:    num(0.03, 0, 0.1, 'height of the feet', { unit: 'm', vary: 0.2 }),
  colorBody:  col('#ece8df', 'the casing'),
  colorGrille: col('#1d2433', 'the grille and the fan'),
  colorAccent: col('#9aa0a6', 'feet and trim'),
};
export const meta = { id: 'furniture-appliance', label: 'Appliances', family: 'furniture', tags: ['heat pump', 'air conditioner', 'appliance', 'product', 'outdoor unit', 'air purifier', 'tower', 'wall unit', 'studio', 'balcony'], note: 'A white heat pump with a round fan grille, a tall air unit with a display, or a wall unit: products for the studio and the balcony.' };
export const materials = (p) => ({ metal: { id: 'plastic-matte', overrides: { color: p.colorAccent, color2: p.colorAccent } }, frame: { id: 'blackened-steel', overrides: { color: p.colorGrille } }, shade: { id: 'plastic-gloss', overrides: { color: p.colorBody, color2: p.colorBody, rough: 0.42, clearcoat: 0.8 } }, fabric: { id: 'plastic-gloss', overrides: { color: p.colorBody, color2: p.colorBody, rough: 0.4, clearcoat: 0.85 } }, glass: { id: 'lacquer-black', overrides: { color: '#0a0c10' } }, bulb: { emissive: '#dfe9ff', glow: 0.9 } });

export function build(p, lod = 0) {
  const b = new Part(), K = lodOf(lod), W = p.width, H = p.height, D = p.depth, f = p.feet, y0 = f, hh = H - f;
  const body = (label = FP.fabric) => b.box({ c: [0, y0 + hh / 2, 0], s: [W, hh, D], round: p.round, seg: 4, bevel: Math.min(0.012, p.round * 0.4), part: label, shade: 0.55 });
  if (p.kind === 'heat-pump') {
    body();
    const gw = W * (1 - p.panel) - 0.05, gr = Math.min(gw, hh - 0.08) / 2 * p.grille / 0.8 * 0.92, gx = -W / 2 + 0.03 + gw / 2 + 0.01, gy = y0 + hh / 2, z0 = D / 2;
    // a recessed grille plate with slats, a round fan behind it
    b.box({ c: [gx, gy, z0 - 0.004], s: [gw, hh - 0.08, 0.02], round: 0.02, seg: 2, part: FP.frame, shade: 0.2 });
    b.at(T.chain(T.move(gx, gy, z0 - 0.014), T.rotX(Math.PI / 2)), () => b.revolve({ prof: [[-0.03, 0], [-0.03, gr * 0.14], [-0.02, gr * 0.16], [0.0, gr * 0.15], [0.0, 0]], axis: 'y', seg: K.seg >> 1, part: FP.frame, shade: 0.15 }));
    b.at(T.chain(T.move(gx, gy, z0 - 0.02), T.rotX(Math.PI / 2)), () => b.disc({ r: gr * 0.96, seg: K.seg, part: FP.frame, shade: 0.1 }));
    const n = p.slats; for (let k = 0; k < n; k++) { const y = (k + 0.5) / n * 2 - 1, half = Math.sqrt(Math.max(0, 1 - y * y)) * gr, ww = Math.max(0.02, Math.min(gw - 0.02, half * 2 + 0.01)); if (n) b.box({ c: [gx, gy + y * gr, z0 + 0.002], s: [ww, Math.max(0.004, gr * 2 / n * 0.35), 0.008], round: 0.002, seg: 1, part: FP.frame, shade: 0.25 }); }
    b.at(T.chain(T.move(gx, gy, z0 + 0.004), T.rotX(Math.PI / 2)), () => { b.revolve({ prof: [[0, gr * 1.0], [0.004, gr * 1.03], [0.006, gr * 1.0]], axis: 'y', seg: K.seg * 2, part: FP.metal, shade: 0.5, crease: 1.3 }); });
    if (p.panel > 0.02) b.box({ c: [W / 2 - W * p.panel / 2 - 0.012, gy, z0 - 0.002], s: [W * p.panel, hh * 0.78, 0.012], round: 0.02, seg: 2, part: FP.shade, shade: 0.6 });   // the side panel, a slightly proud plate
  } else if (p.kind === 'tower') {
    body(); b.at(T.chain(T.move(0, y0 + hh * 0.8, D / 2 - 0.004), T.rotX(Math.PI / 2)), () => { b.disc({ r: Math.min(W, hh) * 0.22, seg: K.seg, part: FP.glass, shade: 0.1 }); });
    b.at(T.chain(T.move(0, y0 + hh * 0.8, D / 2 + 0.002), T.rotX(Math.PI / 2)), () => b.revolve({ prof: [[0, Math.min(W, hh) * 0.24], [0.004, Math.min(W, hh) * 0.235], [0.006, Math.min(W, hh) * 0.21]], axis: 'y', seg: K.seg, part: FP.metal, shade: 0.3 }));
    b.box({ c: [0, y0 + hh * 0.8, D / 2 + 0.001], s: [Math.min(W, hh) * 0.2, 0.012, 0.004], round: 0.002, seg: 1, part: FP.bulb, shade: 1 });
    for (let k = 0; k < 8; k++) b.box({ c: [0, y0 + hh * 0.5 - k * 0.022, D / 2 - 0.002], s: [W * 0.6, 0.006, 0.004], round: 0.002, seg: 1, part: FP.frame, shade: 0.2 });
  } else {
    b.at(T.move(0, 0, 0), () => b.box({ c: [0, H / 2, 0], s: [W, H, D], round: Math.min(p.round, H * 0.4), seg: 4, bevel: 0.01, part: FP.fabric, shade: 0.55 }));
    b.box({ c: [0, H * 0.2, D / 2 - 0.004], s: [W * 0.9, H * 0.22, 0.02], round: 0.01, seg: 2, part: FP.frame, shade: 0.2 });
  }
  if (f > 0.004) for (const sx of [-1, 1]) b.box({ c: [sx * W * 0.38, f / 2, 0], s: [0.07, f, D * 0.8], round: 0.006, seg: 1, part: FP.metal, shade: 0.5 });
  b.socket('front', [0, H / 2, D / 2]);
  return b.finish();
}
export const PRESETS = {
  'heat pump': {},
  'heat pump, graphite': { colorBody: '#cfd2d4', colorGrille: '#14171d', width: 1.0, height: 0.8 },
  'air unit with display': { kind: 'tower', width: 0.34, height: 0.95, depth: 0.28, round: 0.1, feet: 0.02, colorBody: '#ece6d6' },
  'wall unit': { kind: 'wall-unit', width: 0.95, height: 0.3, depth: 0.22, round: 0.06, feet: 0, colorBody: '#f1efe9' },
};
export const defaults = () => defaultsOf(schema);
export const validate = (params) => validateWith(schema, params);
export const variant = (seed, base = defaults(), amount = 0.5) => validate(variantWith(schema, validate(base), seed, amount));
export const preset = (name) => validate({ ...PRESETS[name] });
export default { meta, schema, build, PRESETS, defaults, validate, variant, preset, materials };
