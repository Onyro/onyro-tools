// Seats: chairs and benches as one system: a frame, a seat, a back, and a width that turns a chair into a bench. Dining and country chairs, a Greek taverna chair with a rush seat, a bentwood bistro chair, a Parisian rattan cafe chair, a folding metal cafe chair, a park bench on cast-iron ends, a teak garden bench, an old plank bench, a concrete bench. Every piece ages (age, care): timber goes silver, paint wears through, slats sit crooked and one goes missing when nobody looks after it. Built on the hard-surface kit.
import { Part, FP, T, TAU, lerp, clamp, num, int, en, col, rngOf, hash32, defaultsOf, validateWith, variantWith, pillow, lodOf, beam, band, surface } from './kit.js';

export const schema = {
  frame:  en('wood', ['wood', 'bentwood', 'tube', 'cast', 'trestle', 'block'], 'what holds it up: square timber legs, a bentwood hoop, round tubes, cast-iron ends, splayed planks, stone blocks'),
  seat:   en('solid', ['solid', 'slats', 'rush', 'cushion'], 'what you sit on'),
  back:   en('slats', ['none', 'slats', 'spindles', 'panel'], 'the back (a bentwood frame makes its own hoop)'),
  arms:   en('none', ['none', 'arms'], 'armrests'),
  width:  num(0.44, 0.36, 2.4, 'width: about 0.45 for a chair, 1.2 to 2 for a bench', { unit: 'm', vary: 0.06 }),
  depth:  num(0.44, 0.28, 0.7, 'seat depth', { unit: 'm', vary: 0.1 }),
  seatH:  num(0.45, 0.36, 0.52, 'seat height', { unit: 'm', vary: 0.1 }),
  backH:  num(0.42, 0.15, 0.7, 'back height above the seat', { unit: 'm', vary: 0.2 }),
  rake:   num(0.14, 0, 0.42, 'how far the back leans (radians)', { vary: 0.25 }),
  legR:   num(0.017, 0.008, 0.05, 'leg half-thickness', { unit: 'm', vary: 0.2 }),
  slats:  int(4, 1, 9, 'slats in the seat', { vary: 0 }),
  backSlats: int(2, 1, 8, 'slats, rails or spindle pairs in the back', { vary: 0 }),
  frameMat: en('wood', ['wood', 'painted', 'iron', 'steel', 'aluminium', 'stone'], 'the frame'),
  seatMat:  en('wood', ['wood', 'painted', 'rush', 'rattan', 'fabric', 'iron'], 'the seat and the back'),
  colorFrame: col('#7d5536', 'the frame'),
  colorSeat:  col('#94673f', 'the seat and the back'),
  age:    num(0.2, 0, 1, 'age: sun and rain, silver timber, worn paint', { vary: 0.4 }),
  care:   num(0.75, 0, 1, 'care: 1 kept, 0 let go (crooked slats, one missing)', { vary: 0.3 }),
  seed:   int(1, 1, 999, 'which one of many: the small differences between two of the same', { vary: 0 }),
};
export const meta = { id: 'furniture-seat', label: 'Seats', family: 'furniture', tags: ['chair', 'bench', 'dining chair', 'bistro chair', 'cafe chair', 'park bench', 'garden bench', 'seating', 'outdoor', 'terrace'], note: 'Chairs and benches as one system: a frame, a seat and a back; the width turns a chair into a bench.' };
export const materials = (p) => ({ frame: surface(p.frameMat, p.colorFrame, p.age, p.care), seat: surface(p.seatMat, p.colorSeat, p.age, p.care), fabric: surface('fabric', p.colorSeat, p.age * 0.5, p.care) });

/** draw the seat into a Part (the cafe set draws several into one); build() is this plus finish() */
export function draw(b, p, lod = 0) {
  const K = lodOf(lod), W = p.width, D = p.depth, sh = p.seatH, lr = p.legR, F = FP.frame, S = FP.seat, sides = Math.max(5, K.tube);
  const rng = rngOf(hash32('seat', p.seed, p.frame, Math.round(W * 100))), letGo = 1 - p.care, jit = (k) => (rng() - 0.5) * 2 * k * (0.2 + letGo);
  const bench = W > 0.8, heavy = p.frame === 'cast' || p.frame === 'block' || p.frame === 'trestle', round = p.frame === 'tube' || p.frame === 'bentwood' || p.frame === 'cast';
  const st = p.seat === 'slats' ? 0.024 : p.seat === 'rush' ? 0.034 : p.seat === 'cushion' ? 0.03 : p.frame === 'trestle' ? 0.05 : 0.028, sy = sh - st;
  const inX = W / 2 - (heavy ? 0.08 : lr + 0.012), zf = D / 2 - lr - 0.012, zb = -D / 2 + lr + 0.012;
  const ends = bench && W > 1.7 ? [-inX, 0, inX] : [-inX, inX];
  const hasBack = p.back !== 'none' || p.frame === 'bentwood', rk = hasBack ? p.rake : 0, cr = Math.cos(rk), sr = Math.sin(rk), bH = p.backH;
  const backPt = (x, y, z = 0) => [x, sh + cr * y + sr * z, zb - sr * y + cr * z];
  const BACK = T.chain(T.move(0, sh, zb), T.rotX(-rk));
  const bar = (a, c, w = 2 * lr, d = 2 * lr, part = F) => (round ? b.tube({ pts: [a, c], r: Math.min(w, d) / 2, sides, part, shade: 0.5, caps: true }) : beam(b, a, c, { w, d, part }));
  const rod = (pts, r = lr, part = F, sub = 3) => b.tube({ pts, r, sides, sub, part, shade: 0.5, caps: true });
  const outer = (x) => Math.abs(x) > 1e-6;

  // ---------------------------------------------------------------- the frame
  if (p.frame === 'bentwood') {
    const R = W / 2, a1 = 0.7, a2 = 0.62, fx = R * 0.74 * Math.sin(a1), fz = R * 0.74 * Math.cos(a1), bx = R * 0.74 * Math.sin(a2), bz = -R * 0.74 * Math.cos(a2), spl = 1.16;
    for (const s of [-1, 1]) b.tube({ pts: [[s * fx * spl, 0, fz * spl], [s * fx, sy, fz]], r: (t) => lerp(lr * 0.72, lr, t), sides, part: F, shade: 0.5, caps: true });
    const bp = (x, y) => [x, sh + cr * y, bz - sr * y];
    const side = (s) => [[s * bx * spl, 0, bz * spl - 0.02], [s * bx, sy, bz], bp(s * bx, 0.1), bp(s * bx * 0.97, bH * 0.55), bp(s * bx * 0.8, bH * 0.9)];
    if (p.back === 'none') { for (const s of [-1, 1]) b.tube({ pts: [[s * bx * spl, 0, bz * spl], [s * bx, sy, bz]], r: (t) => lerp(lr * 0.72, lr, t), sides, part: F, shade: 0.5, caps: true }); }
    else {
      rod([...side(-1), bp(0, bH), ...side(1).reverse()], lr, F, 4);
      const ix = bx * 0.55; rod([bp(-ix, 0.03), bp(-ix * 1.05, bH * 0.45), bp(-ix * 0.7, bH * 0.74), bp(0, bH * 0.8), bp(ix * 0.7, bH * 0.74), bp(ix * 1.05, bH * 0.45), bp(ix, 0.03)], lr * 0.72, F, 4);
    }
    const ry = 0.2, rr = R * 0.74 * lerp(spl, 1, ry / sy) - 0.002, ring = []; for (let k = 0; k <= 28; k++) { const a = TAU * k / 28; ring.push([Math.sin(a) * rr, ry, Math.cos(a) * rr]); }
    b.tube({ pts: ring, r: lr * 0.7, sides, part: F, shade: 0.5 });
    const rim = []; for (let k = 0; k <= 36; k++) { const a = TAU * k / 36; rim.push([Math.sin(a) * (R - lr), sh - st * 0.5, Math.cos(a) * (R - lr)]); }
    b.tube({ pts: rim, r: lr * 1.05, sides, part: F, shade: 0.5 });
    b.revolve({ prof: [[sy + 0.004, 0], [sy + 0.004, R - lr * 1.6], [sh - 0.006, R - lr * 1.4], [sh - 0.002, R - lr * 2.2], [sh - 0.002, 0]], axis: 'y', seg: K.seg, part: S, shade: 0.5, crease: 0.9 });
    b.socket('seat', [0, sh, 0]);
    return b;
  }
  if (p.frame === 'wood' || p.frame === 'tube') {
    for (const x of ends) {
      const armUp = p.arms === 'arms' && outer(x) ? sh + 0.21 : sy;
      bar([x + jit(0.004), 0, zf + 0.012], [x, armUp, zf]);                                                          // front leg (up to the arm when it has arms)
      if (hasBack && p.frame === 'tube') rod([[x, 0, zb - 0.04], [x, sy, zb], backPt(x, bH * 0.5), backPt(x, bH)], lr);  // a tube back leg bends into the back post
      else { bar([x + jit(0.004), 0, zb - 0.035], [x, sy, zb]); if (hasBack) bar([x, sy, zb], backPt(x, bH), 2 * lr, 1.8 * lr); }
      if (p.frame === 'wood') beam(b, [x, sy - 0.035, zf], [x, sy - 0.035, zb], { w: lr * 1.2, d: 0.06, part: F });  // side apron
      else rod([[x, sy - 0.008, zf], [x, sy - 0.008, zb]], lr * 0.8, F, 1);
      if (!bench) bar([x, 0.16, zf], [x, 0.16, zb], 1.4 * lr, 1.4 * lr);                                             // side stretcher
      if (p.arms === 'arms' && outer(x)) bar([x, sh + 0.22, zf + 0.03], backPt(x, 0.22), 2.2 * lr, 1.6 * lr);          // the arm
    }
    for (const z of [zf, zb]) { if (p.frame === 'wood') beam(b, [-inX, sy - 0.035, z], [inX, sy - 0.035, z], { w: lr * 1.2, d: 0.06, part: F, hint: [0, 0, 1] }); else rod([[-inX, sy - 0.008, z], [inX, sy - 0.008, z]], lr * 0.8, F, 1); }
    if (!bench) bar([-inX, 0.18, 0], [inX, 0.18, 0], 1.3 * lr, 1.3 * lr);
  } else if (p.frame === 'cast') {
    for (const x of ends) {
      const r = lr;
      rod([[x, 0.012, zf + 0.05], [x, sy * 0.45, zf + 0.025], [x, sy - 0.012, zf - 0.01]], r);                                      // front leg, a little curved
      rod([[x, 0.012, zb - 0.1], [x, sy * 0.45, zb - 0.05], [x, sy, zb], backPt(x, bH * 0.5, -0.02), backPt(x, bH + 0.02, -0.05)], r, F, 4);  // back leg sweeping up into the back
      rod([[x, sy - 0.012, zf + 0.03], [x, sy - 0.034, 0], [x, sy - 0.012, zb + 0.01]], r * 0.9, F, 3);                            // seat rail (the slats sit on it, dished)
      const cz = zf - 0.085, cy = sy - 0.12, sp = []; for (let k = 0; k <= 22; k++) { const t = k / 22, a = -0.4 + t * TAU * 1.35, rr = lerp(0.07, 0.016, t); sp.push([x, cy + Math.sin(a) * rr, cz + Math.cos(a) * rr]); }
      rod(sp, r * 0.7, F, 1);                                                                                                        // the scroll
      for (const z of [zf + 0.05, zb - 0.1]) b.box({ c: [x, 0.012, z], s: [r * 2.4, 0.024, 0.08], round: 0.006, seg: 1, part: F, shade: 0.5 });  // feet
      if (p.arms === 'arms' && outer(x)) {
        const ax = [], fzA = zf + 0.02; rod([[x, sy, fzA - 0.03], [x, sh + 0.1, fzA - 0.02], [x, sh + 0.2, fzA - 0.04]], r * 0.85);
        const cY = sh + 0.17, cZ = fzA; for (let k = 0; k <= 14; k++) { const t = k / 14, a = Math.PI * 0.5 - t * TAU * 1.1, rr = lerp(0.05, 0.015, t); ax.push([x, cY + Math.sin(a) * rr, cZ + Math.cos(a) * rr]); }
        rod([backPt(x, 0.22, 0.02), [x, sh + 0.24, (zb + zf) / 2], [x, sh + 0.22, fzA - 0.03], ...ax], r * 0.95, F, 3);
      }
    }
  } else if (p.frame === 'trestle') {
    for (const x of ends) {
      const xx = x + jit(0.01);
      beam(b, [xx, 0, D / 2 + 0.06 + jit(0.01)], [xx, sy, D * 0.16], { w: 0.045, d: 0.12, part: F });
      beam(b, [xx, 0, -D / 2 - 0.06 + jit(0.01)], [xx, sy, -D * 0.16], { w: 0.045, d: 0.12, part: F });
      beam(b, [xx, 0.16, D / 2 - 0.02], [xx, 0.16, -D / 2 + 0.02], { w: 0.03, d: 0.06, part: F });
      if (hasBack) beam(b, [xx, sy, zb], backPt(xx, bH), { w: 0.05, d: 0.045, part: F });
    }
    beam(b, [-inX, 0.18 + jit(0.01), 0], [inX, 0.18, 0], { w: 0.05, d: 0.04, part: F, hint: [0, 0, 1] });
  } else {
    for (const x of ends) { b.box({ c: [x, sy / 2, 0], s: [0.11, sy, D * 0.84], round: 0.012, seg: 2, part: F, shade: 0.5 }); if (hasBack) beam(b, [x, sy, zb], backPt(x, bH), { w: 0.06, d: 0.05, part: F }); }
  }

  // ---------------------------------------------------------------- the seat
  const seatW = heavy ? W : W + 0.012;
  if (p.seat === 'slats') {
    const n = p.slats, gap = n > 1 ? Math.min(0.014, D * 0.25 / (n - 1)) : 0, sw = (D - gap * (n - 1)) / n, miss = letGo > 0.6 && rng() < (letGo - 0.6) * 2.5 ? Math.floor(rng() * n) : -1;
    for (let i = 0; i < n; i++) {
      const z = D / 2 - sw / 2 - i * (sw + gap), dip = p.frame === 'cast' ? 0.022 * (1 - (z / (D / 2)) ** 2) : 0; if (i === miss) { jit(1); continue; }
      b.at(T.chain(T.move(jit(0.012), sh - st / 2 - dip + jit(0.003), z), T.rotY(jit(0.02)), T.rotZ(jit(0.006))), () => b.box({ c: [0, 0, 0], s: [seatW, st, sw], round: Math.min(0.008, st * 0.4), seg: 2, part: S, shade: 0.5 }));
    }
  } else if (p.seat === 'rush') {
    for (const z of [zf, zb]) beam(b, [-inX - lr, sh - st / 2, z], [inX + lr, sh - st / 2, z], { w: lr * 1.6, d: st, part: F, hint: [0, 0, 1] });
    for (const x of [-inX, inX]) beam(b, [x, sh - st / 2, zf + lr * 0.8], [x, sh - st / 2, zb - lr * 0.8], { w: lr * 1.6, d: st, part: F });
    pillow(b, { c: [0, sh - st * 0.55, (zf + zb) / 2], r: [inX - lr * 0.2, st * 0.5, (zf - zb) / 2 - lr * 0.2], e1: 0.35, e2: 0.25, seg: K.seg, rings: Math.max(6, K.rings >> 1), part: S, shade: 0.5 });
  } else if (p.seat === 'cushion') {
    b.box({ c: [0, sy + 0.01, 0], s: [seatW, 0.02, D], round: 0.006, seg: 1, part: F, shade: 0.5 });
    pillow(b, { c: [0, sh + 0.025, 0.005], r: [W / 2 - 0.02, 0.035, D / 2 - 0.015], e1: 0.4, e2: 0.35, seg: K.seg, rings: K.rings, part: FP.fabric, shade: 0.5 });
  } else {
    b.at(T.chain(T.move(jit(0.008), sh - st / 2, 0.004), T.rotZ(p.frame === 'trestle' ? jit(0.012) : 0), T.rotY(jit(0.01))), () => b.box({ c: [0, 0, 0], s: [p.frame === 'trestle' ? W + 0.1 : seatW, st, D], round: Math.min(0.012, st * 0.45), seg: 2, part: S, shade: 0.5 }));
  }

  // ---------------------------------------------------------------- the back (in the back's own leaning frame: x across, y up from the seat, z out of it)
  if (p.back !== 'none') b.at(BACK, () => {
    const span = heavy ? W / 2 - 0.01 : inX + lr * 0.6, z0 = (heavy ? (p.frame === 'cast' ? 0.03 : lr + 0.03) : lr) + 0.012, curve = bench ? 0.0 : 0.035, arc = (y, z, cv = curve, n = 9) => { const pts = []; for (let k = 0; k <= n; k++) { const u = -1 + 2 * k / n; pts.push([u * span, y, z + cv * u * u]); } return pts; };
    if (p.back === 'slats') {
      const m = p.backSlats, y0 = bench ? 0.06 : bH * 0.4, hS = (bH - y0) / m * (m > 2 ? 0.66 : 0.72);
      for (let i = 0; i < m; i++) { const y = bH - hS / 2 - i * (bH - y0 - hS) / Math.max(1, m - 1); band(b, { pts: arc(y + jit(0.004), z0 + jit(0.002)), h: hS, t: 0.022, part: S }); }
    } else if (p.back === 'spindles') {
      const n = p.backSlats * 2 + 1, top = bH - 0.035, bot = bench ? 0.05 : 0.07;
      band(b, { pts: arc(top, z0), h: 0.07, t: 0.026, part: S }); if (!bench) band(b, { pts: arc(bot, z0, curve), h: 0.04, t: 0.022, part: S }); else band(b, { pts: arc(bot, z0, 0), h: 0.06, t: 0.024, part: S });
      for (let k = 0; k < n; k++) { const u = -1 + 2 * (k + 0.5) / n, x = u * span * 0.94, z = z0 + curve * u * u; b.tube({ pts: [[x, bot + 0.02, z], [x, top - 0.03, z]], r: Math.max(0.006, lr * 0.42), sides, part: S, shade: 0.5 }); }
    } else {
      const y0 = bench ? 0.08 : bH * 0.42; band(b, { pts: arc((y0 + bH) / 2, z0, curve * 1.4, 14), h: bH - y0, t: p.seatMat === 'rattan' ? 0.022 : 0.016, part: S });
    }
  });
  b.socket('seat', [0, sh, 0]);
  if (bench) { const n = Math.max(2, Math.floor(W / 0.55)); for (let i = 0; i < n; i++) b.socket('sit' + i, [lerp(-W / 2, W / 2, (i + 0.5) / n), sh, 0]); }
  void clamp;
  return b;
}
export function build(p, lod = 0) { return draw(new Part(), p, lod).finish(); }

export const PRESETS = {
  'dining chair, oak': { frame: 'wood', seat: 'solid', back: 'slats', backSlats: 2, width: 0.45, depth: 0.45, seatH: 0.46, backH: 0.44, rake: 0.12, legR: 0.017, frameMat: 'wood', seatMat: 'wood', colorFrame: '#b08455', colorSeat: '#b88d5e', age: 0.05, care: 0.95 },
  'country chair, rush seat': { frame: 'wood', seat: 'rush', back: 'spindles', backSlats: 2, width: 0.44, depth: 0.42, seatH: 0.45, backH: 0.5, rake: 0.1, legR: 0.016, frameMat: 'wood', seatMat: 'rush', colorFrame: '#5d3d26', colorSeat: '#c9a868', age: 0.3, care: 0.8 },
  'taverna chair, blue': { frame: 'wood', seat: 'rush', back: 'slats', backSlats: 2, width: 0.42, depth: 0.4, seatH: 0.44, backH: 0.42, rake: 0.08, legR: 0.015, frameMat: 'painted', seatMat: 'rush', colorFrame: '#2f6fa8', colorSeat: '#c8a65f', age: 0.45, care: 0.6 },
  'bistro chair, bentwood': { frame: 'bentwood', seat: 'solid', back: 'slats', width: 0.42, depth: 0.42, seatH: 0.46, backH: 0.46, rake: 0.13, legR: 0.0135, frameMat: 'wood', seatMat: 'rattan', colorFrame: '#3b2618', colorSeat: '#c79a5c', age: 0.15, care: 0.85 },
  'cafe chair, Parisian rattan': { frame: 'tube', seat: 'solid', back: 'panel', arms: 'arms', width: 0.48, depth: 0.44, seatH: 0.45, backH: 0.4, rake: 0.16, legR: 0.013, frameMat: 'wood', seatMat: 'rattan', colorFrame: '#a8743f', colorSeat: '#e1cfa2', age: 0.2, care: 0.85 },
  'folding cafe chair, green': { frame: 'tube', seat: 'slats', slats: 5, back: 'slats', backSlats: 3, width: 0.42, depth: 0.4, seatH: 0.45, backH: 0.36, rake: 0.14, legR: 0.0095, frameMat: 'iron', seatMat: 'iron', colorFrame: '#2f4a3a', colorSeat: '#33503f', age: 0.3, care: 0.7 },
  'park bench, cast iron': { frame: 'cast', seat: 'slats', slats: 5, back: 'slats', backSlats: 3, arms: 'arms', width: 1.6, depth: 0.5, seatH: 0.44, backH: 0.42, rake: 0.26, legR: 0.019, frameMat: 'iron', seatMat: 'wood', colorFrame: '#1f2a24', colorSeat: '#8a5a35', age: 0.55, care: 0.5 },
  'garden bench, teak': { frame: 'wood', seat: 'slats', slats: 5, back: 'spindles', backSlats: 5, arms: 'arms', width: 1.4, depth: 0.55, seatH: 0.45, backH: 0.48, rake: 0.18, legR: 0.026, frameMat: 'wood', seatMat: 'wood', colorFrame: '#a87a4f', colorSeat: '#a87a4f', age: 0.65, care: 0.7 },
  'old wooden bench': { frame: 'trestle', seat: 'solid', back: 'none', width: 1.5, depth: 0.3, seatH: 0.44, legR: 0.02, frameMat: 'wood', seatMat: 'wood', colorFrame: '#46372a', colorSeat: '#4d3c2c', age: 0.85, care: 0.2, seed: 3 },
  'concrete bench, timber seat': { frame: 'block', seat: 'slats', slats: 4, back: 'none', width: 1.8, depth: 0.45, seatH: 0.44, frameMat: 'stone', seatMat: 'wood', colorFrame: '#5f5c56', colorSeat: '#7a5233', age: 0.55, care: 0.5 },
};
export const defaults = () => defaultsOf(schema);
export const validate = (params) => validateWith(schema, params);
export const variant = (seed, base = defaults(), amount = 0.5) => validate({ ...variantWith(schema, validate(base), seed, amount), seed: 1 + (hash32('seat-variant', seed) % 999) });
export const preset = (name) => validate({ ...PRESETS[name] });
export default { meta, schema, build, draw, PRESETS, defaults, validate, variant, preset, materials };
