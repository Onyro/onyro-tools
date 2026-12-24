// Bikes: a Dutch step-through (twin down tubes, swept-back bars, mudguards, a chain guard and a rear rack), a city bike or a sport bike; a wicker basket on the bars or a crate on the rack. Parked on its kickstand, leaning a little, the bars turned the way people leave them. Its draw() is a component: bike racks (street.js) park rows of them, each in its own colour role. Ageing: the paint chalks and rusts (surface 'iron'), the saddle fades. Length along X (the front wheel at +X), the wheels in the XY plane, standing on y = 0.
import { Part, FP, T, TAU, lerp, clamp, num, en, col, int, rngOf, hash32, defaultsOf, validateWith, variantWith, pillow, lodOf, band, surface } from './kit.js';

export const schema = {
  style:  en('dutch', ['dutch', 'city', 'sport'], 'a Dutch step-through, a city bike (a diamond frame with mudguards), or a sport bike (bare, thin tyres)'),
  wheelR: num(0.34, 0.25, 0.37, 'wheel radius (0.34: a 28 inch wheel)', { unit: 'm', vary: 0.05 }),
  basket: en('none', ['none', 'front', 'crate'], 'a wicker basket on the bars, or a crate on the rear rack'),
  stand:  en('kick', ['kick', 'none'], 'on its kickstand (leaning), or upright (held by a rack)'),
  lean:   num(0.13, 0, 0.3, 'how far it leans on the kickstand (radians)', { vary: 0.3 }),
  steer:  num(0.3, -0.8, 0.8, 'the bars turned (radians)', { vary: 0.6 }),
  colorFrame:  col('#1d1f22', 'the frame'),
  colorSaddle: col('#2a2018', 'the saddle and grips'),
  age:    num(0.35, 0, 1, 'age: chalky paint, rust', { vary: 0.4 }),
  care:   num(0.6, 0, 1, 'care: 1 kept, 0 let go', { vary: 0.3 }),
  seed:   int(1, 1, 999, 'which one of many', { vary: 0 }),
};
export const meta = { id: 'furniture-bike', label: 'Bikes', family: 'furniture', tags: ['bike', 'bicycle', 'dutch bike', 'city bike', 'parked bike', 'street', 'amsterdam', 'cycle'], note: 'A parked bike: Dutch step-through, city or sport, with a basket or a crate, on its kickstand.' };
export const materials = (p) => ({ bike: surface('iron', p.colorFrame, p.age, p.care), metal: surface('aluminium', '#c4c4c2', p.age, p.care), cord: surface('rubber', '#1b1b1b', p.age, p.care), seat: surface('leather', p.colorSaddle, p.age, p.care),
  crate: p.basket === 'crate' ? surface('wood', '#a3804f', p.age, p.care) : surface('rattan', '#a57f4c', p.age, p.care) });

const rotXp = (q, a) => [q[0], q[1] * Math.cos(a) - q[2] * Math.sin(a), q[1] * Math.sin(a) + q[2] * Math.cos(a)];
/** a wheel in the XY plane at hub c: tyre, rim, spokes (fewer at a lower tier), hub */
function wheel(b, c, R, K, lod, role) {
  const n = K.seg, circ = (r, z = 0) => { const pts = []; for (let k = 0; k <= n; k++) { const a = TAU * k / n; pts.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, z]); } return pts; };
  b.tube({ pts: circ(R - 0.021), r: 0.021, sides: Math.max(5, K.tube - 1), part: FP.cord, shade: 0.3 });
  b.tube({ pts: circ(R - 0.045), r: 0.008, sides: 4, part: FP.metal, shade: 0.5 });
  const sp = lod === 0 ? 24 : lod === 1 ? 12 : 0;
  for (let k = 0; k < sp; k++) { const a = TAU * k / sp + (k % 2) * 0.12, z = k % 2 ? 0.028 : -0.028; b.tube({ pts: [[c[0], c[1], z], [c[0] + Math.cos(a) * (R - 0.05), c[1] + Math.sin(a) * (R - 0.05), 0]], r: 0.0018, sides: 3, part: FP.metal, shade: 0.5 }); }
  b.at(T.move(c[0], c[1], 0), () => b.revolve({ prof: [[-0.05, 0], [-0.05, 0.012], [-0.03, 0.022], [0.03, 0.022], [0.05, 0.012], [0.05, 0]], axis: 'z', seg: 10, part: FP.metal, shade: 0.5 }));
  void role;
}
/** a mudguard: an arc band over the wheel at hub c, from angle a0 to a1 (radians from +X, counter-clockwise) */
const guard = (b, c, R, a0, a1, role) => { const pts = []; for (let k = 0; k <= 14; k++) { const a = lerp(a0, a1, k / 14); pts.push([c[0] + Math.cos(a) * (R + 0.03), c[1] + Math.sin(a) * (R + 0.03), 0]); } band(b, { pts, h: 0.055, t: 0.004, up: [0, 0, 1], part: role, shade: 0.5 }); };

/** draw a bike into a Part. o: { role (the frame's material role, FP.bike), free (true: on its own kickstand and leaning; false: upright for a rack) } */
export function draw(b, p, lod = 0, o = {}) {
  const K = lodOf(lod), F = o.role ?? FP.bike, M = FP.metal, R = p.wheelR, rng = rngOf(hash32('bike', p.seed, p.style)), dutch = p.style === 'dutch', sport = p.style === 'sport';
  const wb = dutch ? 1.13 : sport ? 1.0 : 1.08, Rh = [-wb / 2, R, 0], Fh = [wb / 2, R, 0], BB = [-wb / 2 + 0.44, 0.29, 0];
  const sa = 72 * Math.PI / 180, Ls = dutch ? 0.5 : 0.54, ST = [BB[0] - Ls * Math.cos(sa), BB[1] + Ls * Math.sin(sa), 0];
  const ha = (sport ? 72 : 68) * Math.PI / 180, d = [-Math.cos(ha), Math.sin(ha), 0], fl = 0.36, HTb = [Fh[0] - 0.045 + d[0] * fl, Fh[1] + d[1] * fl, 0], HTt = [HTb[0] + d[0] * 0.2, HTb[1] + d[1] * 0.2, 0];
  const tr = sport ? 0.014 : 0.019, sides = Math.max(5, K.tube - 1), tube = (pts, r = tr, part = F, sub = 1) => b.tube({ pts, r, sides, sub, part, shade: 0.5, caps: true });
  const lean = o.free !== false && p.stand === 'kick' ? -p.lean : 0, tilt = (lean ? T.rotX(lean) : T.move(0, 0, 0));
  b.at(tilt, () => {
    // the frame
    tube([HTb, HTt], tr * 1.15);
    if (dutch) { tube([[HTb[0] + d[0] * 0.13, HTb[1] + d[1] * 0.13, 0], [0.12, 0.52, 0], [-0.02, 0.36, 0], [BB[0] + 0.05, BB[1] + 0.03, 0]], tr, F, 3); tube([HTb, [0.16, 0.42, 0], [0.02, 0.3, 0], BB], tr, F, 3); }
    else { tube([HTb, BB], tr); tube([[HTt[0] - d[0] * 0.03, HTt[1] - d[1] * 0.03, 0], [ST[0] + 0.03, ST[1] - 0.06, 0]], tr * 0.9); }
    tube([BB, ST], tr * 0.85);
    for (const s of [-1, 1]) { tube([BB, [Rh[0], Rh[1], s * 0.055]], tr * 0.6); tube([[ST[0] + 0.01, ST[1] - 0.05, 0], [Rh[0], Rh[1], s * 0.055]], tr * 0.55); }
    if (lod < 2) b.at(T.move(BB[0], BB[1], 0), () => b.revolve({ prof: [[0.05, 0], [0.05, 0.095], [0.055, 0.1], [0.06, 0.095], [0.06, 0]], axis: 'z', seg: K.seg >> 1, part: M, shade: 0.5 }));
    b.at(T.move(BB[0], BB[1], 0), () => { for (const s of [-1, 1]) { const a = 1.2 + (s > 0 ? 0 : Math.PI), e = [Math.cos(a) * 0.17, Math.sin(a) * 0.17, s * 0.09]; b.tube({ pts: [[0, 0, s * 0.07], e], r: 0.008, sides: 4, part: M, shade: 0.5, caps: true }); b.box({ c: [e[0], e[1], e[2] + s * 0.05], s: [0.1, 0.025, 0.09], round: 0.006, seg: 1, part: FP.cord, shade: 0.3 }); } });
    // saddle and post
    const sd = [ST[0] - Math.cos(sa) * 0.1, ST[1] + Math.sin(sa) * 0.1, 0];
    b.tube({ pts: [ST, sd], r: 0.012, sides: 6, part: M, shade: 0.5, caps: true });
    pillow(b, { c: [sd[0] + 0.02, sd[1] + 0.035, 0], r: [0.13, dutch ? 0.045 : 0.03, dutch ? 0.11 : 0.075], e1: 0.5, e2: 0.6, seg: Math.max(12, K.seg >> 1), rings: Math.max(6, K.rings >> 1), part: FP.seat, shade: 0.5, map: (q) => [q[0], q[1], sd[2] + (q[2] - sd[2]) * lerp(1, 0.45, clamp((q[0] - sd[0]) / 0.13, 0, 1))] });
    // the rear wheel, guard, rack, chain guard
    wheel(b, Rh, R, K, lod, F);
    if (!sport) {
      guard(b, Rh, R, 0.85, 3.4, F);
      const ry = 2 * R + 0.06; for (const s of [-1, 1]) { tube([[Rh[0] - 0.14, ry, s * 0.075], [Rh[0] + 0.24, ry, s * 0.075]], 0.008, F); tube([[Rh[0] - 0.12, ry, s * 0.075], [Rh[0], Rh[1] + 0.02, s * 0.06]], 0.008, F); tube([[Rh[0] + 0.22, ry, s * 0.075], [ST[0] + 0.02, ST[1] - 0.12, 0]], 0.007, F); }
      for (const x of [-0.12, 0, 0.12]) tube([[Rh[0] + x, ry, -0.075], [Rh[0] + x, ry, 0.075]], 0.006, F);
      if (dutch) band(b, { pts: [[BB[0] + 0.12, BB[1] + 0.02, 0.085], [BB[0] - 0.1, BB[1] + 0.03, 0.09], [Rh[0] + 0.08, Rh[1] + 0.01, 0.09]], h: 0.1, t: 0.004, part: F, shade: 0.5 });
      if (p.basket === 'crate') b.box({ c: [Rh[0] + 0.05, ry + 0.14, 0], s: [0.42, 0.26, 0.32], round: 0.01, seg: 1, part: FP.crate, shade: 0.5 });
    }
    // the front: fork, wheel, guard, bars, basket, turned about the steering axis
    const ang = Math.atan2(-d[0], d[1]), S = T.chain(T.move(HTb[0], HTb[1], 0), T.rotZ(ang), T.rotY(p.steer), T.rotZ(-ang), T.move(-HTb[0], -HTb[1], 0));
    b.at(S, () => {
      for (const s of [-1, 1]) tube([[HTb[0], HTb[1], s * 0.03], [lerp(HTb[0], Fh[0], 0.6) - 0.01, lerp(HTb[1], Fh[1], 0.6), s * 0.05], [Fh[0], Fh[1], s * 0.055]], tr * 0.65, F, 3);
      wheel(b, Fh, R, K, lod, F);
      if (!sport) guard(b, Fh, R, -0.35, 2.3, F);
      const C = [HTt[0] + d[0] * 0.1, HTt[1] + d[1] * 0.1 + 0.02, 0]; tube([HTt, C], 0.013, M);
      const bars = dutch ? [[C[0] - 0.22, C[1] + 0.03, -0.27], [C[0] - 0.05, C[1] + 0.05, -0.25], [C[0] + 0.04, C[1], -0.1], [C[0] + 0.04, C[1], 0.1], [C[0] - 0.05, C[1] + 0.05, 0.25], [C[0] - 0.22, C[1] + 0.03, 0.27]] : [[C[0] - 0.02, C[1], -0.3], [C[0], C[1], 0], [C[0] - 0.02, C[1], 0.3]];
      b.tube({ pts: bars, r: 0.011, sides, sub: 3, part: M, shade: 0.5, caps: true });
      for (const e of [0, bars.length - 1]) { const q = bars[e], q2 = bars[e === 0 ? 1 : bars.length - 2], dl = Math.hypot(q[0] - q2[0], q[2] - q2[2]) || 1; b.tube({ pts: [q, [q[0] + (q[0] - q2[0]) / dl * 0.0, q[1], q[2] + (q[2] - q2[2]) / dl * 0.11]], r: 0.017, sides: 6, part: FP.seat, shade: 0.4, caps: true }); }
      if (p.basket === 'front') b.box({ c: [Fh[0] + 0.02, HTb[1] + 0.06, 0], s: [0.3, 0.24, 0.36], round: 0.03, seg: 2, part: FP.crate, shade: 0.5 });
    });
  });
  // the kickstand reaches the ground on the side it leans to
  if (lean) { const a = rotXp([Rh[0] + 0.2, R * 0.75, -0.05], lean); b.tube({ pts: [a, [a[0] - 0.1, 0.005, a[2] - 0.08]], r: 0.009, sides: 5, part: M, shade: 0.5, caps: true }); }
  b.socket('saddle', rotXp([ST[0], ST[1] + 0.15, 0], lean));
  void rng;
  return b;
}
export function build(p, lod = 0) { return draw(new Part(), p, lod, { free: true }).finish(); }

export const PRESETS = {
  'Dutch bike, black': {},
  'Dutch bike, cream with a basket': { colorFrame: '#e4dcc4', colorSaddle: '#6b4a2e', basket: 'front', steer: -0.4, age: 0.25, care: 0.7, seed: 2 },
  'city bike, blue with a crate': { style: 'city', colorFrame: '#2c4a6e', basket: 'crate', steer: 0.2, age: 0.45, care: 0.5, seed: 3 },
  'old bike, rusting green': { colorFrame: '#3d5a48', colorSaddle: '#1f1a15', steer: 0.55, lean: 0.17, age: 0.95, care: 0.1, seed: 4 },
  'sport bike, grey': { style: 'sport', wheelR: 0.345, colorFrame: '#8b9093', colorSaddle: '#161616', steer: 0.15, age: 0.1, care: 0.9, seed: 5 },
};
export const defaults = () => defaultsOf(schema);
export const validate = (params) => validateWith(schema, params);
export const variant = (seed, base = defaults(), amount = 0.5) => validate({ ...variantWith(schema, validate(base), seed, amount), seed: 1 + (hash32('bike-variant', seed) % 999) });
export const preset = (name) => validate({ ...PRESETS[name] });
export default { meta, schema, build, draw, PRESETS, defaults, validate, variant, preset, materials };
