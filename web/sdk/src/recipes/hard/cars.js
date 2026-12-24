// Cars: sedan, hatchback, SUV, van, pickup, coupe, wagon from ONE builder and a handful of ramps (Houdini style).
//   lower body  = a loft along X: plan ramp (half width, a superellipse so nose and tail are rounded boxes), side ramps (floor, deck / belt / bonnet), section squareness; the wheel arches are dents in the loft
//   glasshouse  = a second, open loft over the first: a profile ramp (windscreen rake, roof, tailgate slope) and an eight-point half section (belt, sill, window, rail, roof), classified into glass / pillar / roof
//   then wheels (revolve), lamps (flattened ellipsoids), grille, plate, mirrors, bed, rack, spoiler as small part operations.
import { Part, P, ANIM, T, TAU, ramp, lerp, clamp, smooth } from './kit.js';
import { num, col, RES, wheel, lamp, shadowBlob, stationsOf, defaultsOf, validateWith, variantWith } from './common.js';

export const schema = {
  length:     num(4.45, 3.0, 6.4, 'overall length', { unit: 'm', vary: 0.28 }),
  width:      num(1.82, 1.5, 2.1, 'overall width without mirrors', { unit: 'm', vary: 0.2 }),
  height:     num(1.46, 1.2, 2.3, 'roof height', { unit: 'm', vary: 0.28 }),
  clearance:  num(0.16, 0.1, 0.34, 'ground clearance', { unit: 'm', vary: 0.2 }),
  wheelR:     num(0.33, 0.25, 0.46, 'wheel radius', { unit: 'm', vary: 0.25 }),
  tyreW:      num(0.21, 0.14, 0.32, 'tyre width', { unit: 'm', vary: 0.2 }),
  wheelbase:  num(0.62, 0.5, 0.74, 'wheelbase as a share of the length', { vary: 0.2 }),
  belt:       num(0.56, 0.42, 0.72, 'belt line (shoulder) height as a share of the height', { vary: 0.4 }),
  hood:       num(0.26, 0.04, 0.4, 'bonnet length (share of the length ahead of the windscreen)', { vary: 0.4 }),
  cabin:      num(0.48, 0.28, 0.92, 'glasshouse length (share of the length)', { vary: 0.4 }),
  rake:       num(0.55, 0, 1, 'windscreen slope (0 = upright, 1 = raked)', { vary: 0.45 }),
  backSlope:  num(0.35, 0, 1, 'rear window slope (0 = upright tailgate, 1 = long fastback)', { vary: 0.5 }),
  tumble:     num(0.12, 0, 0.3, 'how much the glasshouse narrows toward the roof', { vary: 0.2 }),
  squar:      num(3.4, 2.2, 7, 'squareness of the body section (2 = round, 7 = a box)', { vary: 0.4 }),
  noseRound:  num(0.55, 0, 1, 'roundness of the nose in plan', { vary: 0.3 }),
  tailRound:  num(0.5, 0, 1, 'roundness of the tail in plan', { vary: 0.3 }),
  hoodDrop:   num(0.06, 0, 0.3, 'bonnet below the belt line', { unit: 'm', vary: 0.3 }),
  trunkDrop:  num(0.1, 0, 0.45, 'boot lid below the belt line (0 = hatch)', { unit: 'm', vary: 0.3 }),
  noseDrop:   num(0.14, 0, 0.35, 'how far the nose falls away', { unit: 'm', vary: 0.3 }),
  bed:        num(0, 0, 0.5, 'open load bed behind the cab (pickup), share of the length', { vary: 0 }),
  rack:       num(0, 0, 1, 'roof rack', { vary: 0 }),
  spoiler:    num(0, 0, 1, 'rear spoiler', { vary: 0.2 }),
  lampLen:    num(0.34, 0.18, 0.6, 'head lamp width', { unit: 'm', vary: 0.3 }),
  taxi:       num(0, 0, 1, 'a taxi: roof sign and a checker band on the doors', { vary: 0 }),
  ladder:     num(0, 0, 1, 'a ladder on roof bars (a tradesman van)', { vary: 0 }),
  colorBody:  col('#a8231f', 'paint colour (the fleet overrides it per instance)'),
  colorAccent: col('#15171a', 'roof / two-tone colour'),
};
export const meta = { id: 'vehicle-car', label: 'Cars', family: 'vehicles', wheelR: (P) => P.wheelR, tags: ['car', 'cars', 'sedan', 'saloon', 'hatchback', 'suv', 'van', 'pickup', 'truck', 'traffic', 'vehicle', 'street'], note: 'A car from a plan ramp, side ramps, a glasshouse profile and wheel arches.' };

const rp = (pts) => { const o = []; for (const [t, v] of pts.slice().sort((a, b) => a[0] - b[0])) { const last = o[o.length - 1]; o.push([last && t <= last[0] + 1e-3 ? last[0] + 1e-3 : t, v]); } return ramp(o); };
const KEYS = { zf: [1.0, 0.985, 0.955, 0.93, 0.905, 0.88, 0.835, 0.45, 0.0], yf: [0.0, 0.1, 0.3, 0.52, 0.72, 0.9, 0.985, 1.025, 1.04] };
const keyAt = (arr, s) => { const f = s * 8, i = Math.min(7, Math.floor(f)); return lerp(arr[i], arr[i + 1], f - i); };

/** The lower-body / glasshouse functions of a parameter set: shared by the builder and by anything that needs the silhouette (parking spaces, collision boxes, the showroom's camera). */
export function carShape(p) {
  const L = p.length, W = p.width, H = p.height, clr = p.clearance, wr = p.wheelR, x0 = -L / 2, x1 = L / 2, hw0 = W / 2 - 0.02, wb = p.wheelbase * L, ov = L - wb, xFw = x1 - ov * 0.46, xRw = xFw - wb;
  const belt = clr + (H - clr) * p.belt, bedFloor = clr + 0.5, hasBed = p.bed > 0.02, deckR = hasBed ? bedFloor : belt - p.trunkDrop, hoodY = belt - p.hoodDrop, tWs = clamp(1 - p.hood, 0.45, 0.96), tRw = clamp(tWs - p.cabin, 0.06, tWs - 0.2), tx = (x) => (x - x0) / L;
  const top = rp([[0, deckR - 0.07], [0.03, deckR - 0.01], [Math.max(tRw - 0.05, 0.05), deckR], [tRw + (hasBed ? 0.004 : 0.02), belt], [tWs - 0.015, belt], [tWs + 0.05, hoodY], [0.93, hoodY - 0.015], [1, hoodY - p.noseDrop]].map(([t, v]) => [t, v]));
  const topAt = (x) => top(tx(x)), bot = rp([[0, clr + 0.1], [0.1, clr + 0.015], [0.2, clr], [0.8, clr], [0.9, clr + 0.015], [1, clr + 0.1]]);
  const ppN = lerp(7.5, 2.6, p.noseRound), ppT = lerp(7.5, 2.6, p.tailRound), taper = ramp([[0, 0.97], [0.5, 1], [1, 0.94]]);
  const hwPlan = (x) => { const t = tx(x), u = 2 * t - 1, pp = u < 0 ? ppT : ppN; return hw0 * taper(t) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), pp)), 1 / pp); };
  const eT = p.squar, ySurf = (x, z) => { const t = topAt(x), b = bot(tx(x)), yc = (t + b) / 2, hh = (t - b) / 2, hw = hwPlan(x); if (Math.abs(z) >= hw) return yc; return yc + hh * Math.pow(1 - Math.pow(Math.abs(z) / hw, eT), 1 / eT); };
  const xa = x0 + tRw * L, xb = x0 + tWs * L;
  return { L, W, H, clr, wr, x0, x1, hw0, xFw, xRw, belt, deckR, hoodY, tWs, tRw, tx, top: topAt, bot: (x) => bot(tx(x)), hwPlan, ySurf, xa, xb, hasBed };
}

export function build(p, lod = 0) {
  const R = RES[lod], b = new Part(), S = carShape(p), { L, W, H, clr, wr, x0, x1, hw0, xFw, xRw, belt, tWs, tRw, top, hwPlan, ySurf, xa, xb } = S, tw = p.tyreW;
  const zc = hw0 - tw / 2 + 0.005, depth = 0.2, r0 = wr + 0.05;
  const dentM = (x, y) => { let m = 0; for (const xw of [xFw, xRw]) m = Math.max(m, smooth(r0 + 0.16, r0 - 0.04, Math.hypot(x - xw, y - wr))); return m; };
  // ---- lower body
  b.set({ part: P.body, shade: 0.5 });
  b.loft({
    x: stationsOf(x0, x1, 0.55), n: R.n, ring: R.ring, half: hwPlan, crease: 1.15, top, bot: S.bot, nTop: p.squar, nBot: 7,
    warp: (x, y, z) => { const m = lod >= 3 ? 0 : dentM(x, y); if (m <= 0) return [x, y, z]; const zmin = Math.max(hwPlan(x) - depth, 0.05), az = Math.abs(z), nz = Math.max(az - depth * m, Math.min(az, zmin)); return [x, y, Math.sign(z) * nz]; },
    shadeAt: (q, d) => (lod >= 3 ? d : 0.5 - 0.44 * dentM(q[0], q[1])),
    part: (c) => { const [x, y] = c.c; if (c.n[1] < -0.55) return P.trim; if (y < clr + 0.17 && Math.abs(c.n[2]) < 0.85) return P.trim; if (y < clr + 0.13 && Math.abs(c.n[2]) >= 0.85) return P.trim; return P.body; },
  });
  // ---- glasshouse (open loft over the body) and its dark inner shell
  const K = R.K, cols = 2 * K + 1, cn = R.cn, tf = lerp(0.1, 0.36, p.rake), tr = 1 - lerp(0.05, 0.42, p.backSlope), cabP = rp([[0, 0], [tf * 0.55, 0.6], [tf, 0.975], [(tf + tr) / 2, 1], [tr, 0.975], [tr + (1 - tr) * 0.45, 0.55], [1, 0]]), crown = 0.03;
  const cabPt = (inner) => (i, j) => {
    const cf = i / cn, x = lerp(xb, xa, cf), jj = j <= K ? j : 2 * K - j, s = jj / K, sgn = j <= K ? 1 : -1, prof = cabP(cf), yf = keyAt(KEYS.yf, s), zf = keyAt(KEYS.zf, s) * (1 - p.tumble * Math.pow(Math.max(yf, 0), 1.3));
    const z = sgn * zf * hwPlan(x) * (inner ? 0.95 : 0.975), yb = ySurf(x, z) - 0.012, yr = top(x) + (H - 0.03 - top(x)) * prof + crown * prof * (s > 0.8 ? 1 : 0);
    return [x, yb + (yr - yb) * Math.max(yf, 0) * (inner ? 0.97 : 1) - (inner ? 0.02 * prof : 0), z];
  };
  const cB = 0.5 * (tf + tr);
  b.grid(cn + 1, cols, cabPt(false), {
    part: (c) => {
      const jj = c.j < K ? c.j : 2 * K - 1 - c.j, s = (jj + 0.5) / K, cf = (c.i + 0.5) / cn;
      if (s < 0.14) return P.body; if (s < 0.62) return (lod >= 1 || Math.abs(cf - cB) > 0.035 ? P.glass : P.body); if (s < 0.75) return P.body;
      return cf < tf * 0.93 || cf > tr + 0.02 ? P.glass : P.accent;
    },
  });
  if (lod <= 1) b.with({ part: P.interior, shade: 0.3 }, () => b.grid(cn + 1, cols, cabPt(true), { flip: true, part: P.interior }));
  if (lod === 0) {      // seats and a dash seen through the glass
    const sx = lerp(xb, xa, 0.38), sx2 = lerp(xb, xa, 0.72), sy = ySurf(sx, 0) + 0.02, hw = hwPlan(sx) * 0.62;
    b.with({ part: P.seat, shade: 0.4 }, () => { for (const [x, w] of [[sx, hw * 0.45], [sx2, hw]]) b.mirror((bb, s) => { if (x === sx2 && s < 0) return; bb.box({ c: [x - 0.1, sy + 0.32, x === sx ? hw * 0.5 * s : 0], s: [0.12, 0.5, w * (x === sx ? 1 : 2) * 0.9], round: 0.04 }); }); b.box({ c: [xb - 0.18, sy + 0.12, 0], s: [0.22, 0.14, hw * 2.1], round: 0.05, part: P.interior }); });
  }
  // ---- wheels
  b.mirror((bb, s) => {
    for (const [xw, A] of [[xFw, 'steerWheel'], [xRw, 'wheel']]) bb.at(T.move(xw, wr, zc), () => wheel(bb, { r: wr, w: tw, lod, anim: A, spokes: R.spokes }));
  });
  b.socket('wheelFR', [xFw, wr, zc]).socket('wheelFL', [xFw, wr, -zc]).socket('wheelRR', [xRw, wr, zc]).socket('wheelRL', [xRw, wr, -zc]);
  // ---- lamps, grille, plates, mirrors
  const noseX = (z) => { let lo = 0.5, hi = 1; for (let k = 0; k < 20; k++) { const m = (lo + hi) / 2; if (hwPlan(x0 + m * L) > Math.abs(z)) lo = m; else hi = m; } return x0 + lo * L; }, tailX = (z) => { let lo = 0, hi = 0.5; for (let k = 0; k < 20; k++) { const m = (lo + hi) / 2; if (hwPlan(x0 + m * L) > Math.abs(z)) hi = m; else lo = m; } return x0 + hi * L; };
  const slope = (x) => { const e = 0.02; return (hwPlan(x + e) - hwPlan(x - e)) / (2 * e); }, rotFor = (x) => Math.atan2(-1, -slope(x));
  if (lod <= 1) {
    const hl = p.lampLen / 2, zl = hw0 * 0.62, ls = R.lamp, fAt = (x, y) => { const t = top(x), b0 = S.bot(x), yc = (t + b0) / 2, hh = (t - b0) / 2; return Math.pow(Math.max(1e-3, 1 - Math.pow(Math.min(1, Math.abs((y - yc) / hh)), p.squar)), 1 / p.squar); };
    const yh = lerp(S.bot(x1 - 0.1), top(x1 - 0.1), 0.62), yt = lerp(S.bot(x0 + 0.1), top(x0 + 0.1), 0.66);
    b.mirror((bb, s) => {
      const xn = noseX(zl / fAt(x1 - 0.1, yh)), xt = tailX(zl / fAt(x0 + 0.1, yt));
      lamp(bb, { c: [xn - 0.02, yh, zl], r: [0.05, 0.065, hl], part: P.head, rotY: rotFor(xn), seg: ls });
      lamp(bb, { c: [xn - 0.01, yh - 0.1, zl + hl * 0.85], r: [0.04, 0.035, 0.06], part: P.indicator, rotY: rotFor(xn), seg: Math.max(ls - 3, 0) });
      lamp(bb, { c: [xt + 0.02, yt, zl * 1.02], r: [0.05, 0.06, hl * 1.05], part: P.tail, rotY: rotFor(xt), seg: ls });
    });
    b.with({ part: P.trim, shade: 0.3 }, () => { b.box({ c: [x1 - 0.015, lerp(clr, belt, 0.4), 0], s: [0.05, 0.13, hw0 * 0.8], round: 0.03 }); b.mirror((bb) => bb.box({ c: [xb - 0.12, belt + 0.1, hwPlan(xb) + 0.075], s: [0.1, 0.09, 0.17], round: 0.03 })); });
    const pl = (xx, dir) => { const y0 = lerp(clr, belt, 0.2) + 0.02, z = 0.26; b.quad(dir > 0 ? [xx, y0, z] : [xx, y0, -z], dir > 0 ? [xx, y0, -z] : [xx, y0, z], dir > 0 ? [xx, y0 + 0.11, -z] : [xx, y0 + 0.11, z], dir > 0 ? [xx, y0 + 0.11, z] : [xx, y0 + 0.11, -z], { part: P.plate, uv: [0, 0, 0.5, 0.125] }); };
    if (lod === 0) { pl(x1 + 0.004, 1); pl(x0 - 0.004, -1); }
  } else if (lod === 2) { b.with({ part: P.head }, () => b.mirror((bb) => bb.box({ c: [x1 - 0.03, lerp(clr, belt, 0.74), hw0 * 0.66], s: [0.06, 0.1, p.lampLen], round: 0.02 }))); b.with({ part: P.tail }, () => b.mirror((bb) => bb.box({ c: [x0 + 0.03, belt - 0.14, hw0 * 0.66], s: [0.06, 0.1, p.lampLen], round: 0.02 }))); }
  b.socket('headL', [x1, lerp(clr, belt, 0.74), -hw0 * 0.66]).socket('headR', [x1, lerp(clr, belt, 0.74), hw0 * 0.66]).socket('tailL', [x0, belt - 0.14, -hw0 * 0.66]).socket('tailR', [x0, belt - 0.14, hw0 * 0.66]).socket('roof', [(xa + xb) / 2, H, 0]).socket('seat', [lerp(xb, xa, 0.38), belt, hw0 * 0.35]);
  // ---- open load bed (pickup)
  if (S.hasBed && lod <= 2) {
    const bx1 = xa - 0.02, bx0 = x0 + 0.04, bl = bx1 - bx0, wallH = 0.42, floor = S.deckR, hwb = hwPlan((bx0 + bx1) / 2);
    b.with({ part: P.body, shade: 0.5 }, () => {
      b.mirror((bb) => bb.box({ c: [(bx0 + bx1) / 2, floor + wallH / 2, hwb - 0.045], s: [bl, wallH, 0.08], round: 0.025, bevel: 0.01 }));
      b.box({ c: [bx0 + 0.03, floor + wallH / 2, 0], s: [0.07, wallH, hwb * 2 - 0.1], round: 0.025 }); b.box({ c: [bx1 - 0.03, floor + wallH / 2 + 0.03, 0], s: [0.07, wallH + 0.06, hwb * 2 - 0.1], round: 0.025 });
    });
    b.with({ part: P.interior, shade: 0.25 }, () => b.box({ c: [(bx0 + bx1) / 2, floor + 0.012, 0], s: [bl - 0.04, 0.02, hwb * 2 - 0.14], round: 0.005 }));
  }
  if (p.rack > 0.05 && lod <= 1) b.with({ part: P.trim, shade: 0.3 }, () => { const rx0 = lerp(xb, xa, 0.12), rx1 = lerp(xb, xa, 0.88), ry = H + 0.03, rz = hwPlan((xa + xb) / 2) * (1 - p.tumble) * 0.8; b.mirror((bb) => bb.tube({ pts: [[rx0, ry, rz], [rx1, ry, rz]], r: 0.016, sides: R.tube })); for (let k = 0; k < 3; k++) b.tube({ pts: [[lerp(rx0, rx1, k / 2), ry, -rz], [lerp(rx0, rx1, k / 2), ry, rz]], r: 0.014, sides: R.tube }); });
  if (p.taxi > 0.5 && lod <= 1) {
    const xm = (xa + xb) / 2, yRoof = H + 0.01; b.with({ part: P.cabin, shade: 0.5 }, () => b.box({ c: [xm, yRoof + 0.09, 0], s: [0.5, 0.15, 0.2], round: 0.05, seg: 2 }));
    if (lod === 0) { const yb = belt - 0.17; b.mirror((bb, s) => { const x0q = xm - 0.95, x1q = xm + 0.95, zq = (hwPlan(xm) * Math.pow(Math.max(0.01, 1 - Math.pow(Math.abs((yb - (top(xm) + S.bot(xm)) / 2) / ((top(xm) - S.bot(xm)) / 2)), p.squar)), 1 / p.squar) + 0.005); bb.quad([x0q, yb, zq], [x1q, yb, zq], [x1q, yb + 0.1, zq], [x0q, yb + 0.1, zq], { part: P.decal, uv: [0.5, 0.375, 1, 0.5] }); }); }
  }
  if (p.ladder > 0.5 && lod <= 1) b.with({ part: P.metal, shade: 0.55 }, () => { const lx0 = xb - 0.4, lx1 = xa - 0.9, ly = H + 0.17, lz = 0.2; b.mirror((bb) => bb.tube({ pts: [[lx0, ly, lz], [lx1, ly, lz]], r: 0.022, sides: 5 })); for (let k = 0; k <= 9; k++) { const x = lerp(lx0, lx1, k / 9); b.tube({ pts: [[x, ly, -lz], [x, ly, lz]], r: 0.012, sides: 4 }); } b.mirror((bb) => bb.tube({ pts: [[lerp(xb, xa, 0.2), H + 0.02, hwPlan((xa + xb) / 2) * 0.7], [lerp(xb, xa, 0.2), ly - 0.02, lz]], r: 0.012, sides: 4 })); });
  if (p.spoiler > 0.1 && lod <= 1) b.with({ part: P.accent }, () => { const sy = Math.max(S.deckR, belt - p.trunkDrop) + 0.06 + p.spoiler * 0.07, sx = x0 + 0.3; b.box({ c: [sx, sy, 0], s: [0.22, 0.03, hwPlan(sx) * 1.5], round: 0.012 }); b.mirror((bb) => bb.box({ c: [sx, sy - 0.04, hwPlan(sx) * 0.55], s: [0.05, 0.07, 0.03], round: 0.01 })); });
  if (lod <= 1) shadowBlob(b, L, W);
  return b.finish();
}

// ---------------------------------------------------------------- presets
export const PRESETS = {
  sedan:     {},
  hatchback: { length: 3.95, height: 1.48, hood: 0.2, cabin: 0.58, backSlope: 0.18, trunkDrop: 0, belt: 0.55, rake: 0.6, wheelR: 0.31, tumble: 0.14, squar: 3.0 },
  suv:       { length: 4.7, width: 1.94, height: 1.72, clearance: 0.22, wheelR: 0.38, tyreW: 0.26, hood: 0.22, cabin: 0.58, backSlope: 0.1, trunkDrop: 0, belt: 0.55, rake: 0.5, tumble: 0.08, squar: 4.4, hoodDrop: 0.03, noseDrop: 0.1, rack: 0.6, lampLen: 0.4 },
  van:       { length: 5.2, width: 1.95, height: 1.98, clearance: 0.2, wheelR: 0.34, tyreW: 0.22, hood: 0.12, cabin: 0.84, backSlope: 0.02, trunkDrop: 0, belt: 0.5, rake: 0.35, tumble: 0.04, squar: 5.2, hoodDrop: 0.02, noseDrop: 0.16, lampLen: 0.36 },
  pickup:    { length: 5.3, width: 1.95, height: 1.78, clearance: 0.24, wheelR: 0.4, tyreW: 0.27, hood: 0.26, cabin: 0.3, backSlope: 0.05, trunkDrop: 0, bed: 0.3, belt: 0.56, rake: 0.5, tumble: 0.08, squar: 4.2, noseDrop: 0.08, hoodDrop: 0.04 },
  coupe:     { length: 4.3, width: 1.84, height: 1.28, clearance: 0.12, wheelR: 0.33, tyreW: 0.24, hood: 0.32, cabin: 0.34, backSlope: 0.85, trunkDrop: 0.06, belt: 0.52, rake: 0.85, tumble: 0.2, squar: 2.8, spoiler: 0.7, noseDrop: 0.2, hoodDrop: 0.1 },
  wagon:     { length: 4.7, height: 1.5, hood: 0.24, cabin: 0.62, backSlope: 0.12, trunkDrop: 0, belt: 0.56, rake: 0.55, rack: 0.5 },
};
export const defaults = () => defaultsOf(schema);
export const validate = (params) => validateWith(schema, params);
export const variant = (seed, base = defaults(), amount = 0.5) => validate(variantWith(schema, validate(base), seed, amount));
export const preset = (name) => validate({ ...PRESETS[name] });
export default { meta, schema, build, PRESETS, defaults, validate, variant, preset };
