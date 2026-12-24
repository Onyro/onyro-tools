// Two wheelers: bicycle (diamond, step-through, cargo) and motorbike / scooter, with an optional rider. A frame is tubes between named points (the way a bike is drawn), wheels spin, the fork steers.
import { Part, P, ANIM, T, TAU, lerp, clamp } from './kit.js';
import { num, int, col, en, RES, impostor, lamp, shadowBlob, defaultsOf, validateWith, variantWith } from './common.js';

const fam = (id, label, schema, build, PRESETS, tags, wheelR) => {
  const defaults = () => defaultsOf(schema), validate = (p) => validateWith(schema, p), variant = (seed, base = defaults(), amount = 0.5) => validate(variantWith(schema, validate(base), seed, amount)), preset = (n) => validate({ ...PRESETS[n] });
  return { meta: { id, label, family: 'vehicles', tags, wheelR }, schema, build, PRESETS, defaults, validate, variant, preset };
};
const tube = (b, pts, r, sides = 6, part = P.frame) => b.with({ part, shade: 0.5 }, () => b.tube({ pts, r, sides, sub: 1 }));
const tubeMirror = (b, a, c, r, sides, part = P.frame) => b.mirror((bb) => tube(bb, [a, c], r, sides, part));

/** A seated rider (static): hips, torso leaning forward, head with a helmet, arms to the bars, legs to the pedals / pegs. */
function rider(b, { hip, bar, foot, lean = 0.45, lod = 0, helmet = true }) {
  if (lod >= 3) return;
  const sh = [hip[0] + 0.12 + lean * 0.35, hip[1] + 0.52 - lean * 0.12, 0], hd = [sh[0] + 0.1, sh[1] + 0.26, 0], s = Math.max(4, RES[lod].tube);
  b.with({ part: P.metal, shade: 0.3 }, () => {
    tube(b, [hip, sh], 0.13, s, P.metal); b.blob({ c: hip, r: [0.14, 0.12, 0.17], seg: 8 });
    b.mirror((bb) => { tube(bb, [[sh[0], sh[1] - 0.03, 0.18], [(sh[0] + bar[0]) / 2 + 0.03, (sh[1] + bar[1]) / 2 - 0.1, 0.22], [bar[0], bar[1], 0.2]], 0.045, s, P.metal); const knee = [(hip[0] + foot[0]) / 2 + 0.2, (hip[1] + foot[1]) / 2 + 0.06, 0.15]; tube(bb, [[hip[0], hip[1], 0.14], knee, [foot[0], foot[1], 0.14]], 0.06, s, P.metal); });
  });
  b.with({ part: P.trim, shade: 0.4 }, () => b.blob({ c: hd, r: [0.1, 0.11, 0.09], seg: 8 }));
  if (helmet) b.with({ part: P.accent, shade: 0.5 }, () => b.blob({ c: [hd[0] + 0.01, hd[1] + 0.03, 0], r: [0.13, 0.12, 0.11], seg: 8 }));
}

// ================================================================= bicycle
export const bicycle = (() => {
  const schema = {
    wheelR: num(0.34, 0.2, 0.4, 'wheel radius', { unit: 'm', vary: 0.15 }), wheelbase: num(1.06, 0.8, 1.3, 'wheelbase', { unit: 'm', vary: 0.15 }), frame: en('diamond', ['diamond', 'step', 'cargo'], 'frame', { vary: 0 }),
    bars: en('flat', ['flat', 'drop', 'upright'], 'handlebar', { vary: 0 }), seat: num(0.62, 0.45, 0.8, 'saddle height above the hub line', { unit: 'm', vary: 0.2 }), tyreW: num(0.04, 0.025, 0.1, 'tyre width', { unit: 'm', vary: 0.2 }),
    rider: num(1, 0, 1, 'a rider on it (1) or parked (0)', { vary: 0 }), basket: num(0, 0, 1, 'a front basket', { vary: 0 }), colorFrame: col('#1d6fa5', 'frame paint'), colorAccent: col('#222a30', 'helmet'),
  };
  function wheelBike(b, r, w, lod, anim) {
    const res = RES[lod], seg = res.ws + 8;
    b.with({ anim: ANIM[anim], pivot: [0, 0, 0], part: P.tyre, shade: 0.15 }, () => {
      b.revolve({ prof: [[-w / 2, r * 0.88], [-w / 2, r * 0.97], [0, r], [w / 2, r * 0.97], [w / 2, r * 0.88]], seg, axis: 'z', crease: 0.95 });
      if (lod >= 3) return;
      b.revolve({ prof: [[-0.012, r * 0.88], [-0.012, r * 0.84], [0.012, r * 0.84], [0.012, r * 0.88]], seg, axis: 'z', part: P.chrome, shade: 0.7, crease: 0.4 });
      b.revolve({ prof: [[-0.03, 0.025], [-0.03, 0.04], [0.03, 0.04], [0.03, 0.025]], seg: 8, axis: 'z', part: P.chrome });
      const ns = lod === 0 ? 14 : lod === 1 ? 6 : 0;
      for (let k = 0; k < ns; k++) { const a = TAU * k / ns, c = Math.cos(a), s = Math.sin(a), side = k % 2 ? 0.02 : -0.02; b.tube({ pts: [[c * 0.04, s * 0.04, side], [c * r * 0.85, s * r * 0.85, 0]], r: 0.0035, sides: 3, part: P.chrome, shade: 0.8 }); }
    });
  }
  function build(p, lod = 0) {
    const b = new Part(), r = p.wheelR, wb = p.wheelbase, L = wb + 2 * r + 0.3, s = RES[lod].tube, tr = 0.017;
    if (lod >= 3) return impostor(b, { L: 1.7, W: 0.22, H: r * 2 + p.seat * 0.9 * p.rider, y0: 0.25, wheels: [-wb / 2, wb / 2], wheelR: r, bodyPart: P.frame });
    const R_ = [-wb / 2, r, 0], F_ = [wb / 2, r, 0], BB = [-wb / 2 + 0.43, r - 0.06, 0], seat = [BB[0] - 0.09, r + p.seat, 0], sd = p.frame === 'step' ? [BB[0] - 0.02, r + 0.3, 0] : seat;
    const head = [wb / 2 - 0.1, r + 0.64, 0], head0 = [wb / 2 - 0.03, r + 0.4, 0];
    return finishBike(b, p, lod, { R_, F_, BB, seat, sd, head, head0, r, wb, L, s, tr });
  }
  function finishBike(b0, p, lod, g) {
    // b0 already holds one wheel at the origin (wrong place): rebuild properly on a fresh part
    const b = new Part(), { R_, F_, BB, seat, sd, head, head0, r, wb, s, tr } = g;
    b.at(T.move(R_[0], r, 0), () => wheelBike(b, r, p.tyreW, lod, 'wheel'));
    // the fork steers about the head tube: tag the fork, the front wheel, bars and lamp with the fork animation about the head tube's foot
    b.with({ anim: ANIM.fork, pivot: [head0[0], head0[1], 0] }, () => {
      b.at(T.move(F_[0], r, 0), () => wheelBike(b, r, p.tyreW, lod, 'steerWheel'));
      b.mirror((bb) => bb.with({ part: P.frame, shade: 0.4 }, () => bb.tube({ pts: [[head0[0], head0[1], 0.05], [F_[0], F_[1], 0.05]], r: tr, sides: s })));
      b.with({ part: P.frame }, () => { b.tube({ pts: [head0, [head[0] + 0.02, head[1] + 0.02, 0], [head[0] + 0.04, head[1] + 0.14, 0]], r: 0.016, sides: s }); });
      const by = head[1] + 0.14, bx = head[0] + 0.05;
      if (p.bars === 'flat') b.with({ part: P.trim }, () => b.tube({ pts: [[bx - 0.04, by, 0.28], [bx, by, 0.12], [bx, by, -0.12], [bx - 0.04, by, -0.28]], r: 0.011, sides: 5 }));
      else if (p.bars === 'drop') b.with({ part: P.trim }, () => b.mirror((bb) => bb.tube({ pts: [[bx, by, 0.0], [bx + 0.0, by, 0.2], [bx + 0.1, by, 0.22], [bx + 0.16, by - 0.1, 0.2], [bx + 0.06, by - 0.16, 0.2]], r: 0.011, sides: 5, sub: 3 })));
      else b.with({ part: P.trim }, () => b.tube({ pts: [[bx - 0.12, by + 0.08, 0.32], [bx, by + 0.02, 0.16], [bx, by + 0.02, -0.16], [bx - 0.12, by + 0.08, -0.32]], r: 0.012, sides: 5, sub: 2 }));
      if (lod <= 1) lamp(b, { c: [bx + 0.08, by - 0.04, 0], r: [0.04, 0.035, 0.035], part: P.head, seg: 6 });
      if (p.basket > 0.4 && lod <= 1) b.with({ part: P.metal }, () => b.box({ c: [F_[0] + 0.06, r + 0.42, 0], s: [0.32, 0.22, 0.4], round: 0.03 }));
    });
    // frame tubes
    const top = [lerp(seat[0], head[0], 0.0), p.frame === 'step' ? sd[1] : r + p.seat - 0.06, 0];
    tube(b, [BB, seat], tr, s); tube(b, [BB, head0], tr * 1.25, s);
    if (p.frame === 'diamond') tube(b, [[seat[0] + 0.01, seat[1] - 0.06, 0], [head[0], head[1], 0]], tr, s); else if (p.frame === 'step') tube(b, [[BB[0] + 0.06, BB[1] + 0.2, 0], [head0[0], head0[1] + 0.02, 0]], tr, s);
    else tube(b, [[BB[0], BB[1] + 0.02, 0], [F_[0] - 0.15, BB[1] + 0.1, 0]], tr * 1.3, s);
    void top;
    b.mirror((bb) => { tube(bb, [[BB[0], BB[1], 0.06], [R_[0], R_[1], 0.05]], tr * 0.8, s); tube(bb, [[seat[0] + 0.01, seat[1] - 0.08, 0.02], [R_[0], R_[1], 0.05]], tr * 0.7, s); });
    // saddle, seat post, chain ring, cranks, pedals, mudguard-less
    b.with({ part: P.seat, shade: 0.3 }, () => { b.blob({ c: [seat[0] + 0.02, seat[1] + 0.06, 0], r: [0.14, 0.035, 0.07], seg: 8 }); });
    tube(b, [[seat[0], seat[1] - 0.05, 0], [seat[0] - 0.01, seat[1] + 0.04, 0]], 0.012, s, P.chrome);
    if (lod <= 1) { b.with({ part: P.chrome, shade: 0.6 }, () => b.at(T.move(BB[0], BB[1], 0.07), () => b.revolve({ prof: [[0, 0], [0, 0.085], [0.012, 0.085], [0.012, 0]], seg: 14, axis: 'z' }))); b.mirror((bb, sd2) => { const dir = sd2 > 0 ? 1 : -1; tube(bb, [[BB[0], BB[1], 0.1], [BB[0] + 0.17 * dir, BB[1], 0.11]], 0.012, 4, P.chrome); bb.with({ part: P.trim }, () => bb.box({ c: [BB[0] + 0.17 * dir, BB[1] - 0.01, 0.14], s: [0.1, 0.02, 0.07], round: 0.005, seg: 1 })); }); }
    if (p.rider > 0.5) rider(b, { hip: [seat[0] - 0.02, seat[1] + 0.12, 0], bar: [head[0] + 0.05, head[1] + 0.14, 0], foot: [BB[0] + 0.12, BB[1] - 0.02, 0], lean: p.bars === 'upright' ? 0.1 : p.bars === 'drop' ? 0.9 : 0.45, lod });
    b.socket('wheelF', [F_[0], r, 0]).socket('wheelR', [R_[0], r, 0]).socket('head', [head[0] + 0.08, head[1], 0]).socket('seat', seat);
    if (lod <= 1) shadowBlob(b, 1.5, 0.5);
    return b.finish();
  }
  const PRESETS = { commuter: {}, roadster: { frame: 'diamond', bars: 'drop', wheelR: 0.34, tyreW: 0.028, wheelbase: 1.0, seat: 0.7, colorFrame: '#c8302a' }, 'step-through': { frame: 'step', bars: 'upright', seat: 0.55, basket: 1, colorFrame: '#2a9d8f', wheelbase: 1.12 }, cargo: { frame: 'cargo', bars: 'upright', wheelbase: 1.3, basket: 1, tyreW: 0.06, colorFrame: '#e2a72e' }, parked: { rider: 0 } };
  return fam('vehicle-bicycle', 'Bicycles', schema, build, PRESETS, ['bicycle', 'bike', 'bikes', 'cycle', 'cyclist', 'vehicle', 'traffic', 'street'], (p) => p.wheelR);
})();

// ================================================================= motorbike / scooter
export const moto = (() => {
  const schema = {
    scooter: num(0, 0, 1, '0 = a motorbike, 1 = a scooter', { vary: 0 }), wheelR: num(0.31, 0.18, 0.36, 'wheel radius', { unit: 'm', vary: 0.1 }), wheelbase: num(1.4, 1.1, 1.7, 'wheelbase', { unit: 'm', vary: 0.15 }), tyreW: num(0.14, 0.08, 0.2, 'tyre width', { unit: 'm', vary: 0.15 }),
    seatH: num(0.8, 0.65, 0.95, 'seat height', { unit: 'm', vary: 0.12 }), tank: num(0.5, 0, 1, 'fuel tank size (motorbike)', { vary: 0.3 }), fairing: num(0.3, 0, 1, 'fairing / windscreen', { vary: 0.3 }), rider: num(1, 0, 1, 'a rider on it', { vary: 0 }),
    colorBody: col('#c8302a', 'paint'), colorAccent: col('#16171a', 'helmet'),
  };
  function build(p, lod = 0) {
    const b = new Part(), r = p.wheelR, wb = p.wheelbase, sc = p.scooter > 0.5, s = RES[lod].tube, xF = wb / 2, xR = -wb / 2, sy = p.seatH;
    if (lod >= 3) return impostor(b, { L: wb + 0.7, W: 0.3, H: sy + 0.1 + (p.rider > 0.5 ? 0.7 : 0), y0: 0.2, wheels: [xR, xF], wheelR: r });
    const wheelAt = (x, anim) => b.at(T.move(x, r, 0), () => wheel(b, { r, w: p.tyreW, lod, anim, spokes: 0, rim: 0.62, dish: false }));
    wheelAt(xR, 'wheel');
    const head0 = [xF - 0.1, r + 0.36, 0], head1 = [xF - 0.22, r + 0.74 + (sc ? 0.1 : 0), 0];
    b.with({ anim: ANIM.fork, pivot: [head0[0], head0[1], 0] }, () => {
      wheelAt(xF, 'steerWheel');
      b.mirror((bb) => bb.with({ part: P.chrome, shade: 0.6 }, () => bb.tube({ pts: [[head1[0], head1[1], 0.1], [xF, r, 0.09]], r: 0.02, sides: s })));
      b.with({ part: P.metal }, () => b.tube({ pts: [[head1[0] + 0.02, head1[1] - 0.04, 0], [head1[0] - 0.02, head1[1] + 0.12, 0]], r: 0.03, sides: s }));
      b.with({ part: P.trim, shade: 0.3 }, () => b.tube({ pts: [[head1[0] - 0.04, head1[1] + 0.14, 0.32], [head1[0] - 0.02, head1[1] + 0.14, 0], [head1[0] - 0.04, head1[1] + 0.14, -0.32]], r: 0.014, sides: s }));
      if (lod <= 1) { lamp(b, { c: [head1[0] + 0.1, head1[1] + 0.02, 0], r: [0.08, 0.09, 0.09], part: P.head, seg: 8 }); b.with({ part: P.body, shade: 0.5 }, () => b.at(T.move(xF, r, 0), () => b.revolve({ prof: [[-0.045, r * 1.12], [0.045, r * 1.12], [0.05, r * 1.04], [-0.05, r * 1.04]], seg: 14, axis: 'z', arc: Math.PI * 0.7, a0: Math.PI * 0.12 })));
        b.mirror((bb) => lamp(bb, { c: [head1[0] + 0.02, head1[1] + 0.12, 0.34], r: [0.03, 0.03, 0.035], part: P.indicator, seg: 5 })); }
    });
    // body
    const seatX = sc ? -0.22 : -0.15;
    if (sc) {
      b.with({ part: P.body, shade: 0.5 }, () => {
        b.box({ c: [-0.05, r + 0.04, 0], s: [0.9, 0.08, 0.34], round: 0.03 });                                // floorboard
        b.at(T.chain(T.move(xF - 0.32, r + 0.5, 0), T.rotZ(-0.28)), () => b.box({ c: [0, 0, 0], s: [0.16, 0.8, 0.34], round: 0.06 }));        // leg shield / front panel
        b.box({ c: [xR + 0.34, r + 0.33, 0], s: [0.8, 0.42, 0.34], round: 0.1 });                         // rear body
        b.at(T.move(xR + 0.34, r + 0.12, 0), () => b.box({ c: [0, 0, 0], s: [0.5, 0.2, 0.2], round: 0.04, part: P.metal }));
      });
      b.with({ part: P.seat, shade: 0.35 }, () => b.box({ c: [xR + 0.4, sy - 0.05, 0], s: [0.72, 0.1, 0.3], round: 0.05 }));
    } else {
      b.with({ part: P.metal, shade: 0.4 }, () => { b.box({ c: [0.0, r + 0.18, 0], s: [0.46, 0.38, 0.26], round: 0.06 }); b.mirror((bb) => { bb.box({ c: [xR + 0.4, r + 0.18, 0.1], s: [0.62, 0.05, 0.04], round: 0.01, seg: 1 }); }); });
      b.with({ part: P.body, shade: 0.5 }, () => { b.blob({ c: [-0.0, r + 0.52, 0], r: [0.3 * (0.6 + p.tank * 0.6), 0.14 * (0.7 + p.tank * 0.5), 0.17], seg: 12 }); b.box({ c: [xR + 0.18, r + 0.45, 0], s: [0.42, 0.14, 0.2], round: 0.06 }); });
      b.with({ part: P.seat, shade: 0.35 }, () => b.box({ c: [xR + 0.55, sy - 0.07, 0], s: [0.55, 0.1, 0.24], round: 0.04 }));
      b.with({ part: P.chrome, shade: 0.6 }, () => b.tube({ pts: [[0.08, r + 0.05, 0.14], [-0.22, r + 0.02, 0.15], [xR - 0.05, r + 0.14, 0.14]], r: 0.04, sides: s, sub: 2 }));
      if (p.fairing > 0.45 && lod <= 1) b.with({ part: P.body, shade: 0.5 }, () => b.at(T.move(xF - 0.03, r + 0.55, 0), () => b.blob({ c: [0, 0, 0], r: [0.12, 0.2, 0.2], seg: 8 })));
    }
    b.mirror((bb) => bb.with({ part: P.metal }, () => bb.tube({ pts: [[xR + 0.08, r, 0.07], [xR + 0.45, r + 0.12, 0.09]], r: 0.022, sides: s })));
    lamp(b, { c: [xR - 0.02, sy - 0.14, 0], r: [0.05, 0.05, 0.1], part: P.tail, seg: lod <= 1 ? 6 : 0 });
    if (p.rider > 0.5) rider(b, { hip: [seatX - 0.05, sy + 0.1, 0], bar: [head1[0] - 0.02, head1[1] + 0.14, 0], foot: [sc ? 0.28 : 0.12, r + 0.1, 0], lean: sc ? 0.1 : 0.5, lod });
    b.socket('wheelF', [xF, r, 0]).socket('wheelR', [xR, r, 0]).socket('seat', [seatX, sy, 0]);
    if (lod <= 1) shadowBlob(b, wb + 0.7, 0.5);
    return b.finish();
  }
  const PRESETS = { motorbike: {}, scooter: { scooter: 1, wheelR: 0.2, wheelbase: 1.2, tyreW: 0.1, seatH: 0.78, colorBody: '#3d7fd0' }, sport: { wheelR: 0.31, fairing: 1, tank: 0.9, seatH: 0.82, wheelbase: 1.38, colorBody: '#e0a21c' }, parked: { rider: 0, scooter: 1, wheelR: 0.2, wheelbase: 1.2, tyreW: 0.1, colorBody: '#c8302a' } };
  return fam('vehicle-moto', 'Motorbikes', schema, build, PRESETS, ['motorbike', 'motorcycle', 'scooter', 'moped', 'bike', 'vehicle', 'traffic', 'street'], (p) => p.wheelR);
})();
import { wheel } from './common.js';
