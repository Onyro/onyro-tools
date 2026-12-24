// Armchairs: a lounge chair on a slim wooden frame (the one in the studio reference), a round pod, a barrel. Soft parts are pillows, the frame is tubes and slim boxes.
import { Part, FP, T, TAU, lerp, clamp, num, en, col, rngOf, hash32, defaultsOf, validateWith, variantWith, pillow, post, lodOf } from './kit.js';

export const schema = {
  kind:    en('lounge', ['lounge', 'pod', 'barrel'], 'the type'),
  width:   num(0.72, 0.55, 1.1, 'width', { unit: 'm', vary: 0.2 }),
  depth:   num(0.78, 0.55, 1.0, 'depth', { unit: 'm', vary: 0.2 }),
  seatH:   num(0.4, 0.3, 0.5, 'seat height', { unit: 'm', vary: 0.15 }),
  backH:   num(0.5, 0.3, 0.8, 'back height above the seat', { unit: 'm', vary: 0.25 }),
  recline: num(0.3, 0, 0.6, 'how far the back leans (radians)', { vary: 0.3 }),
  puff:    num(0.5, 0.25, 1, 'how pillowy the cushions are', { vary: 0.3 }),
  throws:  num(2, 0, 3, 'throw cushions', { vary: 0 }),
  colorFabric: col('#b9b6ad', 'cushions'),
  colorAccent: col('#c0793f', 'the throw cushions'),
  colorWood: col('#b58a58', 'the frame'),
};
export const meta = { id: 'furniture-armchair', label: 'Armchairs', family: 'furniture', tags: ['armchair', 'chair', 'lounge chair', 'pod', 'barrel', 'seating', 'wood frame', 'cushions'], note: 'A lounge chair on a slim wooden frame, a round pod or a barrel.' };
export const materials = (p) => ({ fabric: { id: 'linen', overrides: { color: p.colorFabric, color2: p.colorFabric, color3: p.colorFabric } }, fabric2: { id: 'linen', overrides: { color: p.colorAccent, color2: p.colorAccent } }, wood: { id: 'oak', overrides: { color: p.colorWood, plank: 0 } }, frame: { id: 'blackened-steel' } });

export function build(p, lod = 0) {
  const b = new Part(), K = lodOf(lod), W = p.width, D = p.depth, sh = p.seatH, rng = rngOf(hash32('chair', p.kind, Math.round(W * 100)));
  const e1 = lerp(0.3, 1, p.puff);
  if (p.kind === 'lounge') {
    const lr = 0.016, rake = p.recline;
    // frame: four legs (the back ones run up into the back frame), two arm rails, a seat rail, back rails
    const fx = W / 2 - 0.03, fz = D / 2 - 0.05;
    for (const sx of [-1, 1]) {
      b.tube({ pts: [[sx * fx, 0, fz], [sx * fx, sh - 0.05, fz * 0.98], [sx * fx, sh + 0.26, fz * 0.9]], r: lr, sides: K.tube, sub: 2, part: FP.wood, shade: 0.5 });                                 // front leg up into the arm post
      b.tube({ pts: [[sx * fx, 0, -fz], [sx * fx, sh - 0.04, -fz * 0.86], [sx * fx, sh + p.backH * 0.9, -fz * 0.86 - Math.sin(rake) * p.backH]], r: lr, sides: K.tube, sub: 2, part: FP.wood, shade: 0.5 });   // back leg up into the back
      b.tube({ pts: [[sx * fx, sh + 0.26, fz * 0.9], [sx * fx, sh + 0.28, 0], [sx * fx, sh + 0.2, -fz * 0.9]], r: lr * 1.15, sides: K.tube, sub: 3, part: FP.wood, shade: 0.5 });                   // the arm
      b.tube({ pts: [[sx * fx, sh - 0.09, fz], [sx * fx, sh - 0.09, -fz]], r: lr * 0.8, sides: 6, part: FP.wood, shade: 0.5 });                                                                         // seat rail
    }
    b.tube({ pts: [[-fx, sh - 0.09, fz], [fx, sh - 0.09, fz]], r: lr * 0.8, sides: 6, part: FP.wood, shade: 0.5 }); b.tube({ pts: [[-fx, sh - 0.09, -fz], [fx, sh - 0.09, -fz]], r: lr * 0.8, sides: 6, part: FP.wood, shade: 0.5 });
    const by = sh + p.backH * 0.9, bz = -fz * 0.86 - Math.sin(rake) * p.backH; b.tube({ pts: [[-fx, by, bz], [fx, by, bz]], r: lr * 0.85, sides: 6, part: FP.wood, shade: 0.5 });
    // cushions: a seat pillow, a tall back pillow leaning on the rails
    pillow(b, { c: [0, sh - 0.03, 0.0], r: [W / 2 - 0.05, 0.065, D / 2 - 0.04], e1: 0.45, e2: 0.45, seg: K.seg, rings: K.rings, part: FP.fabric, shade: 0.5 });
    b.at(T.chain(T.move(0, sh + p.backH * 0.48, -fz * 0.86 + 0.02 - Math.sin(rake) * p.backH * 0.5), T.rotX(-rake)), () => pillow(b, { c: [0, 0, 0], r: [W / 2 - 0.07, p.backH * 0.52, 0.06], e1: 0.45, e2: 0.5, seg: K.seg, rings: K.rings, part: FP.fabric, shade: 0.5 }));
    for (let k = 0; k < p.throws; k++) b.at(T.chain(T.move((k ? 0.12 : -0.14) * W, sh + 0.2, -fz * 0.5 + (k ? 0.02 : 0)), T.rotY(k ? 0.35 : -0.25), T.rotX(-0.5)), () => pillow(b, { c: [0, 0, 0], r: [0.19, 0.19, 0.05], e1: 0.5, e2: 0.6, seg: Math.max(12, K.seg >> 1), rings: Math.max(6, K.rings >> 1), part: k ? FP.fabric2 : FP.fabric, shade: 0.5 }));
  } else if (p.kind === 'pod') {
    b.revolve({ prof: [[0.03, 0], [0.03, W * 0.24], [0.07, W * 0.3], [sh * 0.8, W * 0.46], [sh + p.backH * 0.6, W * 0.5], [sh + p.backH, W * 0.4], [sh + p.backH + 0.02, W * 0.28]], axis: 'y', seg: K.seg, part: FP.fabric, shade: 0.5, crease: 1.0 });
    pillow(b, { c: [0, sh, 0.05], r: [W * 0.34, 0.09, D * 0.34], e1: 0.5, e2: 0.5, seg: K.seg, rings: K.rings, part: FP.fabric2, shade: 0.5 });
    b.revolve({ prof: [[0, 0], [0, W * 0.2], [0.035, W * 0.24], [0.035, 0]], axis: 'y', seg: K.seg, part: FP.frame, shade: 0.3 });
  } else {
    b.revolve({ prof: [[0.02, 0], [0.02, W * 0.3], [0.1, W * 0.43], [sh * 0.7, W * 0.5], [sh + p.backH * 0.5, W * 0.5], [sh + p.backH, W * 0.46], [sh + p.backH, W * 0.38], [sh + 0.02, W * 0.34], [sh, 0]], axis: 'y', seg: K.seg, part: FP.fabric, shade: 0.5, crease: 0.9 });
    pillow(b, { c: [0, sh, 0], r: [W * 0.36, 0.08, W * 0.36], e1: 0.45, e2: 0.6, seg: K.seg, rings: K.rings, part: FP.fabric2, shade: 0.5 });
  }
  b.socket('seat', [0, sh, 0]);
  void rng; void TAU; void clamp; void post;
  return b.finish();
}
export const PRESETS = {
  'lounge, oak and grey': {},
  'lounge, walnut and clay': { colorWood: '#6b4630', colorFabric: '#cdbfae', colorAccent: '#b25a3a', recline: 0.36 },
  'pod, sage': { kind: 'pod', width: 0.9, depth: 0.9, seatH: 0.36, backH: 0.55, colorFabric: '#98a690', colorAccent: '#e5dcc9' },
  'barrel, blush': { kind: 'barrel', width: 0.8, depth: 0.8, seatH: 0.4, backH: 0.38, colorFabric: '#d8b2a6', colorAccent: '#efe2d3' },
};
export const defaults = () => defaultsOf(schema);
export const validate = (params) => validateWith(schema, params);
export const variant = (seed, base = defaults(), amount = 0.5) => validate(variantWith(schema, validate(base), seed, amount));
export const preset = (name) => validate({ ...PRESETS[name] });
export default { meta, schema, build, PRESETS, defaults, validate, variant, preset, materials };
