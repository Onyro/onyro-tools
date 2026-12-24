// Heavy road and rail vehicles: truck (box, flatbed, tanker, tipper), bus (single, double decker, articulated), tram. Boxy lofts (a high section exponent), window panes as flat glass quads on the sides,
// wheels from the shared wheel(), everything else boxes, tubes and revolves. The same label vocabulary as the cars, so one shader dresses them all.
import { Part, P, T, TAU, ramp, lerp, clamp, smooth } from './kit.js';
import { num, int, col, en, RES, impostor, wheel, lamp, shadowBlob, stationsOf, defaultsOf, validateWith, variantWith, rngOf } from './common.js';

const fam = (id, label, schema, build, PRESETS, tags, wheelR) => {
  const defaults = () => defaultsOf(schema), validate = (p) => validateWith(schema, p), variant = (seed, base = defaults(), amount = 0.5) => validate(variantWith(schema, validate(base), seed, amount)), preset = (n) => validate({ ...PRESETS[n] });
  return { meta: { id, label, family: 'vehicles', tags, wheelR }, schema, build, PRESETS, defaults, validate, variant, preset };
};
/** A boxy body: plan ends rounded by a superellipse, flat sides and roof. */
function boxLoft(b, { x0, x1, hw, top, bot, nT = 6, pp = 5, ppF = pp, n = 30, ring = 20, part, shade, shadeAt }) {
  const half = (x) => { const t = (x - x0) / (x1 - x0), u = 2 * t - 1, q = u < 0 ? pp : ppF; return hw * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), q)), 1 / q); };
  b.loft({ x: stationsOf(x0, x1, 0.6), n, ring, half, top: typeof top === 'function' ? top : () => top, bot: typeof bot === 'function' ? bot : () => bot, nTop: nT, nBot: 8, part, shade, shadeAt });
  return half;
}
/** n window panes along a side between two x positions: flat glass quads just proud of the wall (mirrored for the other side). */
function panes(b, { xa, xb, y0, y1, z, n, gap = 0.16, part = P.glass }) {
  const w = (xb - xa) / n - gap;
  b.mirror((bb, s) => { for (let i = 0; i < n; i++) { const a = xa + i * (w + gap) + gap / 2, c = a + w; bb.quad([a, y0, z], [c, y0, z], [c, y1, z], [a, y1, z], { part, shade: 1, flip: false }); } });
}
function arch(b, r, zc, tw, lod) { if (lod >= 2) return; b.with({ part: P.trim, shade: 0.3 }, () => b.revolve({ prof: [[-tw * 0.65, r + 0.05], [tw * 0.65, r + 0.05], [tw * 0.65, r + 0.14], [-tw * 0.65, r + 0.14]], seg: 14, axis: 'z', arc: Math.PI, a0: 0, crease: 0.4 })); }
function mirrorArm(b, x, y, z) { b.with({ part: P.trim, shade: 0.35 }, () => { b.tube({ pts: [[x, y - 0.1, z - Math.sign(z) * 0.25], [x, y + 0.1, z + Math.sign(z) * 0.05]], r: 0.02, sides: 4 }); b.box({ c: [x, y + 0.15, z + Math.sign(z) * 0.1], s: [0.08, 0.3, 0.18], round: 0.03 }); }); }

// ================================================================= truck
export const truck = (() => {
  const schema = {
    cabLen:    num(2.2, 1.6, 3.2, 'cab length', { unit: 'm', vary: 0.2 }), cabH: num(3.1, 2.4, 3.6, 'cab roof height', { unit: 'm', vary: 0.2 }), width: num(2.5, 2.2, 2.6, 'width', { unit: 'm', vary: 0.1 }),
    cargoLen:  num(5.8, 2.0, 12, 'cargo length', { unit: 'm', vary: 0.35 }), cargoH: num(2.5, 0.6, 3.2, 'cargo height', { unit: 'm', vary: 0.3 }),
    cargo:     en('box', ['box', 'flatbed', 'tanker', 'tipper'], 'what it carries', { vary: 0 }), axles: int(2, 2, 3, 'axle count (a third axle pushes the rear wheels back)', { vary: 0 }),
    wheelR:    num(0.5, 0.4, 0.58, 'wheel radius', { unit: 'm', vary: 0.1 }), tyreW: num(0.3, 0.22, 0.36, 'tyre width', { unit: 'm', vary: 0.1 }), nose: num(0.4, 0, 1, 'how raked the cab front is', { vary: 0.3 }),
    livery:    int(2, 0, 4, '0 = the body colour, 1 = black roof, 2 = white cargo, 3 = racing stripe', { vary: 0 }), colorBody: col('#2f5a93', 'cab paint'), colorAccent: col('#e9eaea', 'cargo colour'),
  };
  function build(p, lod = 0) {
    const R = RES[lod], b = new Part(), W = p.width, hw = W / 2, wr = p.wheelR, tw = p.tyreW, chassisY = 0.95, L = p.cabLen + 0.35 + p.cargoLen, x0 = -L / 2, x1 = L / 2, xcb = x1 - p.cabLen, cabH = p.cabH;
    const wbF = x1 - 0.95 - p.cabLen * 0.15, xr1 = x0 + 1.35, xr2 = xr1 + 1.35;
    if (lod >= 3) return impostor(b, { L, W, H: Math.max(cabH, p.cargo === 'box' ? 0.95 + p.cargoH : 1.6), y0: 0.7, band: [1.55, cabH - 0.3], wheels: [wbF, xr1], wheelR: wr });
    // chassis, cab, cargo
    b.with({ part: P.metal, shade: 0.4 }, () => { b.mirror((bb) => bb.box({ c: [(x0 + x1) / 2 - 0.2, chassisY - 0.15, hw * 0.42], s: [L - 0.6, 0.28, 0.16], round: 0.03 })); for (let k = 0; k < 3; k++) b.box({ c: [lerp(x0 + 1, x1 - 1.6, k / 2), chassisY - 0.15, 0], s: [0.14, 0.2, hw * 0.9], round: 0.02 }); });
    const half = boxLoft(b, { x0: xcb, x1, hw: hw - 0.04, top: cabH, bot: 0.62, nT: 6, pp: 4, ppF: 6 - p.nose * 3, n: R.n >> 1, ring: R.ring, part: (c) => (c.c[1] < 1.3 && c.n[1] > -0.5 ? P.body : c.n[1] < -0.55 ? P.trim : P.body), shade: 0.5 });
    // lower fascia darker and the windscreen / side glass as flat panes
    b.with({ part: P.trim, shade: 0.3 }, () => { b.box({ c: [x1 + 0.0, 1.0, 0], s: [0.06, 0.5, W * 0.62], round: 0.04 }); b.box({ c: [x1 - 0.02, 0.62, 0], s: [0.22, 0.2, W - 0.05], round: 0.06 }); });
    const wy0 = 1.55, wy1 = cabH - 0.28;
    b.quad([x1 + 0.006, wy0, hw * 0.78], [x1 + 0.006, wy0, -hw * 0.78], [x1 + 0.006, wy1, -hw * 0.78], [x1 + 0.006, wy1, hw * 0.78], { part: P.glass, shade: 1 });
    panes(b, { xa: xcb + 0.25, xb: x1 - 0.55, y0: wy0 + 0.1, y1: wy1 - 0.1, z: hw - 0.036, n: 1, gap: 0.0 });
    if (lod <= 1) {
      b.with({ part: P.accent, shade: 0.5 }, () => b.box({ c: [x1 - 0.3, cabH + 0.1, 0], s: [0.5, 0.2, W * 0.7], round: 0.05 }));      // roof visor / lights bar
      b.mirror((bb) => { lamp(bb, { c: [x1 + 0.0, 0.85, hw - 0.3], r: [0.06, 0.1, 0.22], part: P.head, seg: R.lamp }); lamp(bb, { c: [x1 + 0.0, 0.85, hw - 0.62], r: [0.05, 0.05, 0.08], part: P.indicator, seg: Math.max(R.lamp - 3, 0) }); mirrorArm(bb, x1 - 0.75, 2.1, hw + 0.18); });
      if (lod === 0) { const y0 = 0.5; b.quad([x1 + 0.035, y0, 0.28], [x1 + 0.035, y0, -0.28], [x1 + 0.035, y0 + 0.12, -0.28], [x1 + 0.035, y0 + 0.12, 0.28], { part: P.plate, uv: [0, 0, 0.5, 0.125] }); b.quad([x0 - 0.005, 0.7, -0.28], [x0 - 0.005, 0.7, 0.28], [x0 - 0.005, 0.82, 0.28], [x0 - 0.005, 0.82, -0.28], { part: P.plate, uv: [0, 0.125, 0.5, 0.25] }); }
    } else b.with({ part: P.head }, () => b.mirror((bb) => bb.box({ c: [x1 + 0.0, 0.85, hw - 0.3], s: [0.05, 0.16, 0.4], round: 0.02 })));
    b.mirror((bb) => { lamp(bb, { c: [x0 + 0.02, 0.95, hw - 0.25], r: [0.05, 0.12, 0.12], part: P.tail, seg: R.lamp }); });
    // cargo
    const cx0 = x0 + 0.1, cx1 = xcb - 0.18, cl = cx1 - cx0, cm = (cx0 + cx1) / 2, cy = chassisY + 0.06;
    b.with({ part: P.accent, shade: 0.5 }, () => {
      if (p.cargo === 'box') { b.box({ c: [cm, cy + p.cargoH / 2, 0], s: [cl, p.cargoH, W - 0.06], round: 0.07, bevel: 0.03 }); }
      else if (p.cargo === 'flatbed') {
        b.box({ c: [cm, cy + 0.08, 0], s: [cl, 0.16, W - 0.06], round: 0.03 });
        b.mirror((bb) => bb.box({ c: [cm, cy + 0.38, hw - 0.07], s: [cl, 0.4, 0.05], round: 0.015 })); b.box({ c: [cx1 - 0.03, cy + 0.5, 0], s: [0.05, 0.6, W - 0.1], round: 0.015 });
        const r = rngOf(7 + Math.round(cl * 10)); let x = cx0 + 0.35; while (x < cx1 - 0.8) { const w = 0.8 + r() * 0.9, h = 0.5 + r() * 0.7; b.with({ part: r() > 0.5 ? P.accent : P.metal, shade: 0.4 + r() * 0.2 }, () => b.box({ c: [x + w / 2, cy + 0.16 + h / 2, (r() - 0.5) * 0.35], s: [w, h, W * (0.55 + r() * 0.3)], round: 0.04 })); x += w + 0.1; }
      } else if (p.cargo === 'tipper') {
        b.box({ c: [cm, cy + 0.08, 0], s: [cl, 0.16, W - 0.06], round: 0.03 }); b.mirror((bb) => bb.box({ c: [cm, cy + p.cargoH * 0.3 + 0.1, hw - 0.07], s: [cl, p.cargoH * 0.6, 0.07], round: 0.02 }));
        b.box({ c: [cx0 + 0.04, cy + p.cargoH * 0.3 + 0.1, 0], s: [0.07, p.cargoH * 0.6, W - 0.06], round: 0.02 }); b.box({ c: [cx1 - 0.04, cy + p.cargoH * 0.45 + 0.1, 0], s: [0.07, p.cargoH * 0.9, W - 0.06], round: 0.02 });
        b.with({ part: P.interior }, () => b.box({ c: [cm, cy + 0.19, 0], s: [cl - 0.12, 0.03, W - 0.2], round: 0.01 }));
      } else {
        const r0 = Math.min(1.2, W / 2 - 0.1), pr = [[cx0, 0], [cx0 + 0.04, r0 * 0.55], [cx0 + 0.2, r0 * 0.92], [cx0 + 0.45, r0], [cx1 - 0.45, r0], [cx1 - 0.2, r0 * 0.92], [cx1 - 0.04, r0 * 0.55], [cx1, 0]];
        b.with({ part: P.chrome, shade: 0.6 }, () => b.at(T.move(0, cy + r0 + 0.12, 0), () => b.revolve({ prof: pr, seg: Math.max(10, R.ws), axis: 'x', crease: 0.9 })));
        b.with({ part: P.metal }, () => { for (const k of [0.12, 0.5, 0.88]) b.box({ c: [lerp(cx0, cx1, k), cy + 0.06, 0], s: [0.25, 0.2, W * 0.7], round: 0.02 }); b.box({ c: [cm, cy + r0 * 2 + 0.2, 0], s: [0.5, 0.12, 0.5], round: 0.03 }); });
      }
    });
    // wheels (dual rear), arches, mud guards
    b.mirror((bb) => {
      const zc = hw - tw / 2 + 0.04; bb.at(T.move(wbF, wr, zc), () => wheel(bb, { r: wr, w: tw, lod, anim: 'steerWheel', spokes: 0 }));
      const rears = [xr1].concat(p.axles >= 3 ? [xr2] : []);
      for (const xr of rears) { bb.at(T.move(xr, wr, zc), () => wheel(bb, { r: wr, w: tw, lod, anim: 'wheel', spokes: 0 })); if (lod <= 1) bb.at(T.move(xr, wr, zc - tw - 0.03), () => wheel(bb, { r: wr, w: tw, lod: Math.max(lod, 1), anim: 'wheel', spokes: 0 })); }
      for (const xa of [wbF].concat(rears)) bb.at(T.move(xa, wr, zc), () => arch(bb, wr, zc, tw, lod));
    });
    b.socket('wheelFR', [wbF, wr, hw]).socket('wheelFL', [wbF, wr, -hw]).socket('wheelRR', [xr1, wr, hw]).socket('wheelRL', [xr1, wr, -hw]).socket('headL', [x1, 0.85, -hw * 0.8]).socket('headR', [x1, 0.85, hw * 0.8]).socket('tailL', [x0, 0.95, -hw * 0.8]).socket('tailR', [x0, 0.95, hw * 0.8]);
    if (lod <= 1) shadowBlob(b, L, W);
    return b.finish();
  }
  const PRESETS = { box: {}, flatbed: { cargo: 'flatbed', cargoLen: 6.4, livery: 0, colorBody: '#a8431f' }, tanker: { cargo: 'tanker', cargoLen: 6.2, axles: 3, livery: 0, colorBody: '#d8d8d4' }, tipper: { cargo: 'tipper', cargoLen: 4.4, cargoH: 2.0, axles: 3, livery: 0, colorBody: '#c9a227' } };
  return fam('vehicle-truck', 'Trucks', schema, build, PRESETS, ['truck', 'lorry', 'trucks', 'delivery', 'tanker', 'flatbed', 'tipper', 'vehicle', 'traffic'], (p) => p.wheelR);
})();

// ================================================================= bus
export const bus = (() => {
  const schema = {
    length: num(11.6, 7, 13, 'length of one body', { unit: 'm', vary: 0.2 }), width: num(2.52, 2.3, 2.6, 'width', { unit: 'm', vary: 0.1 }), height: num(3.2, 2.8, 4.5, 'roof height (a double decker is 4.3)', { unit: 'm', vary: 0.15 }),
    decks: int(1, 1, 2, 'decks', { vary: 0 }), bodies: int(1, 1, 2, '2 = articulated (a second body behind a bellows)', { vary: 0 }), doors: int(2, 1, 3, 'doors', { vary: 0 }), wheelR: num(0.5, 0.42, 0.55, 'wheel radius', { unit: 'm', vary: 0.1 }), tyreW: num(0.3, 0.24, 0.34, 'tyre width', { unit: 'm', vary: 0.1 }),
    roofUnits: num(0.6, 0, 1, 'air conditioning boxes on the roof', { vary: 0.3 }), livery: int(0, 0, 4, 'livery', { vary: 0 }), colorBody: col('#c8302a', 'body paint'), colorAccent: col('#f2f0ea', 'lower band'),
  };
  function build(p, lod = 0) {
    const R = RES[lod], b = new Part(), W = p.width, hw = W / 2, wr = p.wheelR, tw = p.tyreW, H = p.height, nb = p.bodies, Lb = p.length, gap = nb > 1 ? 1.3 : 0, L = Lb * nb + gap, x0 = -L / 2, x1 = L / 2;
    const dd = p.decks === 2, bandY = dd ? [[0.95, 1.95], [3.3, H - 0.45]] : [[1.0, H - 0.78]];
    if (lod >= 3) return impostor(b, { L, W, H, y0: 0.34, band: bandY[0], wheels: [x1 - 2.6, x0 + 2.3], wheelR: wr });
    const segs = nb > 1 ? [[x1 - Lb, x1], [x0, x0 + Lb]] : [[x0, x1]];
    segs.forEach(([sx0, sx1], si) => {
      const sx = (sx0 + sx1) / 2;
      boxLoft(b, { x0: sx0, x1: sx1, hw: hw - 0.03, top: H, bot: 0.34, nT: 8, pp: nb > 1 && si === 0 ? 40 : 5, ppF: nb > 1 && si === 1 ? 40 : 6, n: R.n >> 1, ring: R.ring - 4, part: (c) => (c.c[1] < 0.95 && Math.abs(c.n[2]) > 0.5 ? P.accent : c.n[1] < -0.55 ? P.trim : P.body), shade: 0.5 });
      const dw = 1.1, dx = [sx1 - 2.4, sx0 + (sx1 - sx0) * 0.55, sx0 + 2.2].slice(0, p.doors), paneZ = hw - 0.024;
      for (const [y0, y1] of bandY) {
        const edges = [sx0 + (si === 0 && nb === 1 ? 1.0 : 0.9)], parts = []; const xs = [...dx].sort((a, c) => a - c); let cur = sx0 + 0.9;
        for (const d of xs) { if (d - dw / 2 - cur > 0.7) parts.push([cur, d - dw / 2 - 0.1]); cur = d + dw / 2 + 0.1; } if (sx1 - 1.2 - cur > 0.7) parts.push([cur, sx1 - 1.2]); void edges;
        for (const [a, c] of parts) panes(b, { xa: a, xb: c, y0, y1, z: paneZ, n: Math.max(1, Math.round((c - a) / 1.25)), gap: 0.13 });
      }
      for (const d of dx) b.mirror((bb, s) => { if (s < 0 && d === dx[0] && false) return; bb.quad([d - dw / 2, 0.45, paneZ + (s > 0 ? 0.002 : 0)], [d + dw / 2, 0.45, paneZ], [d + dw / 2, bandY[0][1] + 0.1, paneZ], [d - dw / 2, bandY[0][1] + 0.1, paneZ], { part: P.glass, shade: 0.97 }); });
      if (lod <= 1) { b.with({ part: P.cabin, shade: 0.5 }, () => bandY.forEach(([y0, y1]) => b.box({ c: [sx, y1 - 0.16, 0], s: [sx1 - sx0 - 1.0, 0.07, W - 0.5], round: 0.02 }))); }
      if (lod <= 1 && p.roofUnits > 0.1) b.with({ part: P.trim, shade: 0.4 }, () => { b.box({ c: [sx - 1.6, H + 0.1, 0], s: [2.2, 0.22, W * 0.62], round: 0.08 }); if (p.roofUnits > 0.6) b.box({ c: [sx + 2.2, H + 0.08, 0], s: [1.6, 0.18, W * 0.5], round: 0.06 }); });
      b.mirror((bb) => { const f = si === 0 ? sx1 - 2.6 : sx0 + 2.3, f2 = si === 0 ? sx0 + 2.3 : null, zc = hw - tw / 2 + 0.03; bb.at(T.move(f, wr, zc), () => wheel(bb, { r: wr, w: tw, lod, anim: si === 0 ? 'steerWheel' : 'wheel', spokes: 0 })); bb.at(T.move(f, wr, zc), () => arch(bb, wr, zc, tw, lod));
        if (f2 != null) { bb.at(T.move(f2, wr, zc), () => wheel(bb, { r: wr, w: tw, lod, anim: 'wheel', spokes: 0 })); bb.at(T.move(f2, wr, zc), () => arch(bb, wr, zc, tw, lod)); } });
    });
    // front: windscreen, destination board, lamps, bumper; rear: window, lamps
    const fx = x1 + 0.004;
    b.quad([fx, 1.0, hw * 0.88], [fx, 1.0, -hw * 0.88], [fx, bandY[bandY.length - 1][1], -hw * 0.88], [fx, bandY[bandY.length - 1][1], hw * 0.88], { part: P.glass, shade: 1 });
    if (dd) b.quad([fx, 1.0, hw * 0.88], [fx, 1.0, -hw * 0.88], [fx, 2.2, -hw * 0.88], [fx, 2.2, hw * 0.88], { part: P.glass, shade: 1 });
    b.quad([fx + 0.002, H - 0.42, hw * 0.7], [fx + 0.002, H - 0.42, -hw * 0.7], [fx + 0.002, H - 0.12, -hw * 0.7], [fx + 0.002, H - 0.12, hw * 0.7], { part: P.decal, uv: [0, 0.8125, 0.5, 1] });
    b.quad([x0 - 0.004, 1.6, -hw * 0.7], [x0 - 0.004, 1.6, hw * 0.7], [x0 - 0.004, H - 0.5, hw * 0.7], [x0 - 0.004, H - 0.5, -hw * 0.7], { part: P.glass, shade: 1 });
    b.mirror((bb) => { lamp(bb, { c: [x1, 0.72, hw - 0.3], r: [0.06, 0.1, 0.2], part: P.head, seg: R.lamp }); lamp(bb, { c: [x1, 0.62, hw - 0.62], r: [0.05, 0.05, 0.07], part: P.indicator, seg: Math.max(R.lamp - 3, 0) }); lamp(bb, { c: [x0, 0.9, hw - 0.25], r: [0.05, 0.14, 0.1], part: P.tail, seg: R.lamp }); lamp(bb, { c: [x0, 0.7, hw - 0.5], r: [0.05, 0.05, 0.07], part: P.indicator, seg: Math.max(R.lamp - 3, 0) }); mirrorArm(bb, x1 - 0.5, 2.15, hw + 0.2); });
    b.with({ part: P.trim, shade: 0.3 }, () => { b.box({ c: [x1 + 0.0, 0.42, 0], s: [0.2, 0.22, W - 0.05], round: 0.06 }); b.box({ c: [x0 - 0.0, 0.42, 0], s: [0.2, 0.22, W - 0.05], round: 0.06 }); });
    if (nb > 1) b.with({ part: P.trim, shade: 0.2 }, () => b.box({ c: [0, H * 0.5 - 0.2, 0], s: [gap + 0.1, H - 0.75, W - 0.22], round: 0.1 }));
    if (lod === 0) { b.quad([fx + 0.01, 0.55, 0.3], [fx + 0.01, 0.55, -0.3], [fx + 0.01, 0.67, -0.3], [fx + 0.01, 0.67, 0.3], { part: P.plate, uv: [0, 0, 0.5, 0.125] }); }
    b.socket('wheelFR', [x1 - 2.6, wr, hw]).socket('wheelFL', [x1 - 2.6, wr, -hw]).socket('headL', [x1, 0.72, -hw * 0.8]).socket('headR', [x1, 0.72, hw * 0.8]).socket('tailL', [x0, 0.9, -hw * 0.8]).socket('tailR', [x0, 0.9, hw * 0.8]).socket('doorF', [x1 - 2.4, 0, hw]);
    if (lod <= 1) shadowBlob(b, L, W);
    return b.finish();
  }
  const PRESETS = { single: {}, double: { decks: 2, height: 4.35, length: 10.4, colorBody: '#b3202a' }, articulated: { bodies: 2, length: 9.0, doors: 3, colorBody: '#2c6e8f', roofUnits: 1 }, minibus: { length: 7.4, doors: 1, height: 2.95, colorBody: '#e9ba2c', roofUnits: 0.2 } };
  return fam('vehicle-bus', 'Buses', schema, build, PRESETS, ['bus', 'buses', 'coach', 'transit', 'double', 'articulated', 'vehicle', 'traffic'], (p) => p.wheelR);
})();

// ================================================================= tram
export const tram = (() => {
  const schema = {
    cars: int(2, 1, 3, 'cars (articulated, joined by bellows)', { vary: 0 }), length: num(10.5, 7, 14, 'length of one car', { unit: 'm', vary: 0.2 }), width: num(2.42, 2.2, 2.65, 'width', { unit: 'm', vary: 0.08 }), height: num(3.35, 3.0, 3.8, 'roof height', { unit: 'm', vary: 0.1 }),
    doors: int(3, 1, 4, 'doors per car', { vary: 0 }), pantograph: num(1, 0, 1, 'pantograph on the roof', { vary: 0 }), band: num(0.55, 0.2, 1.1, 'height of the painted lower band', { unit: 'm', vary: 0.3 }), colorBody: col('#e8e6dc', 'body'), colorAccent: col('#0e8a6a', 'lower band'), livery: int(0, 0, 4, 'livery', { vary: 0 }),
  };
  function build(p, lod = 0) {
    const R = RES[lod], b = new Part(), W = p.width, hw = W / 2, H = p.height, nc = p.cars, Lc = p.length, bell = 1.1, L = Lc * nc + bell * (nc - 1), x0 = -L / 2, x1 = L / 2, wr = 0.37, tw = 0.14, floor = 0.62;
    if (lod >= 3) return impostor(b, { L, W, H, y0: 0.45, band: [1.15, H - 0.5], wheels: [x0 + 1.6, x1 - 1.6], wheelR: wr, bodyPart: P.body });
    for (let c = 0; c < nc; c++) {
      const sx1 = x1 - c * (Lc + bell), sx0 = sx1 - Lc, sm = (sx0 + sx1) / 2, first = c === 0, last = c === nc - 1;
      boxLoft(b, { x0: sx0, x1: sx1, hw: hw - 0.02, top: H, bot: 0.45, nT: 9, pp: last ? 3 : 40, ppF: first ? 3 : 40, n: R.n >> 1, ring: R.ring - 4, part: (q) => (q.c[1] < 0.45 + p.band && Math.abs(q.n[1]) < 0.6 ? P.accent : q.n[1] < -0.55 ? P.trim : P.body), shade: 0.5 });
      const pz = hw - 0.008, nd = p.doors, dxs = Array.from({ length: nd }, (_, i) => lerp(sx0 + 1.8, sx1 - 1.8, nd === 1 ? 0.5 : i / (nd - 1)));
      let cur = sx0 + (last ? 1.9 : 0.5); const xs = dxs.slice().sort((a, d) => a - d), segs = [];
      for (const d of xs) { if (d - 0.65 - cur > 0.8) segs.push([cur, d - 0.7]); cur = d + 0.7; } if ((first ? sx1 - 1.9 : sx1 - 0.5) - cur > 0.8) segs.push([cur, first ? sx1 - 1.9 : sx1 - 0.5]);
      for (const [a, d] of segs) panes(b, { xa: a, xb: d, y0: 1.15, y1: H - 0.5, z: pz, n: Math.max(1, Math.round((d - a) / 1.8)), gap: 0.12 });
      b.mirror((bb) => { for (const d of dxs) bb.quad([d - 0.62, 0.55, pz], [d + 0.62, 0.55, pz], [d + 0.62, H - 0.45, pz], [d - 0.62, H - 0.45, pz], { part: P.glass, shade: 0.97 }); });
      if (lod <= 1) b.with({ part: P.cabin, shade: 0.5 }, () => b.box({ c: [sm, H - 0.55, 0], s: [Lc - 1.2, 0.07, W - 0.5], round: 0.02 }));
      // bogies: dark frame and two small wheels each side, at the car ends (shared at the bellows)
      for (const bx of [sx0 + 1.6, sx1 - 1.6]) { if (lod <= 2) b.with({ part: P.metal, shade: 0.3 }, () => b.box({ c: [bx, 0.38, 0], s: [2.1, 0.22, W - 0.5], round: 0.04 })); b.mirror((bb) => { for (const dx of [-0.8, 0.8]) bb.at(T.move(bx + dx, wr, hw - 0.5), () => wheel(bb, { r: wr, w: tw, lod: Math.max(lod, 1), anim: 'wheel', spokes: 0 })); }); }
      if (c < nc - 1) b.with({ part: P.trim, shade: 0.25 }, () => b.box({ c: [sx0 - bell / 2, H * 0.5 + 0.05, 0], s: [bell + 0.1, H - 0.9, W - 0.2], round: 0.12 }));
      if (lod <= 1 && p.pantograph > 0.5 && (c === 0 || c === nc - 1)) b.with({ part: P.metal, shade: 0.45 }, () => { const px = sm + (first ? -1.8 : 1.8); b.tube({ pts: [[px - 0.7, H, 0.35], [px, H + 0.9, 0.0], [px + 0.7, H, -0.35]], r: 0.03, sides: 4 }); b.tube({ pts: [[px - 0.7, H, -0.35], [px, H + 0.9, 0.0], [px + 0.7, H, 0.35]], r: 0.03, sides: 4 }); b.box({ c: [px, H + 0.95, 0], s: [0.1, 0.05, 1.7], round: 0.02 }); });
    }
    const fx = x1 + 0.004, bx = x0 - 0.004;
    b.quad([fx, 1.1, hw * 0.8], [fx, 1.1, -hw * 0.8], [fx, H - 0.4, -hw * 0.8], [fx, H - 0.4, hw * 0.8], { part: P.glass, shade: 1 }); b.quad([bx, 1.1, -hw * 0.8], [bx, 1.1, hw * 0.8], [bx, H - 0.4, hw * 0.8], [bx, H - 0.4, -hw * 0.8], { part: P.glass, shade: 1 });
    b.mirror((bb) => { lamp(bb, { c: [x1, 0.85, hw - 0.4], r: [0.06, 0.1, 0.18], part: P.head, seg: R.lamp }); lamp(bb, { c: [x0, 0.85, hw - 0.4], r: [0.06, 0.1, 0.14], part: P.tail, seg: R.lamp }); lamp(bb, { c: [x1, 0.85, hw - 0.7], r: [0.05, 0.05, 0.07], part: P.indicator, seg: Math.max(R.lamp - 3, 0) }); });
    b.quad([fx + 0.002, H - 0.38, hw * 0.6], [fx + 0.002, H - 0.38, -hw * 0.6], [fx + 0.002, H - 0.12, -hw * 0.6], [fx + 0.002, H - 0.12, hw * 0.6], { part: P.decal, uv: [0, 0.8125, 0.5, 1] });
    b.socket('headL', [x1, 0.85, -hw * 0.8]).socket('headR', [x1, 0.85, hw * 0.8]).socket('tailL', [x0, 0.85, -hw * 0.8]).socket('tailR', [x0, 0.85, hw * 0.8]);
    if (lod <= 1) shadowBlob(b, L, W);
    return b.finish();
  }
  const PRESETS = { short: { cars: 1, length: 12.5 }, twin: {}, long: { cars: 3, length: 9.5, colorAccent: '#c8302a', band: 0.8 } };
  return fam('vehicle-tram', 'Trams', schema, build, PRESETS, ['tram', 'trams', 'streetcar', 'rail', 'train', 'vehicle', 'transit'], () => 0.37);
})();
