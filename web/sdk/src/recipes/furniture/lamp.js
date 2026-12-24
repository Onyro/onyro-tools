// Lamps: a floor lamp (a column and a fluted dome shade, like the one in the living-room reference), a slim arc lamp, a table lamp and a pendant on a cord; and in the street: a standing street lamp (a cast base, a plain or fluted post, a lantern on top, two on a crossbar, or a swan neck reaching out), a wall lantern on a bracket, and a lamp hung from a span wire. The bulb is its own material role (emissive) at the `bulb` socket: the shade or the lantern's panes only glow.
import { Part, FP, T, TAU, lerp, clamp, num, int, en, col, defaultsOf, validateWith, variantWith, lodOf, surface } from './kit.js';

export const schema = {
  kind:     en('floor', ['floor', 'arc', 'table', 'pendant', 'street', 'wall', 'hanging'], 'the type: indoor floor, arc, table, pendant; outdoor street (on a post), wall (on a bracket), hanging (from a span wire)'),
  height:   num(1.65, 0.3, 8, 'overall height (a pendant: the drop from the ceiling; hanging: the wire)', { unit: 'm', vary: 0.06 }),
  shade:    en('dome', ['dome', 'cone', 'drum', 'globe', 'lantern', 'bowl'], 'the shade: dome, cone, drum, globe, a glazed lantern, or a street bowl'),
  shadeR:   num(0.24, 0.07, 0.6, 'radius of the shade', { unit: 'm', vary: 0.25 }),
  flutes:   num(36, 0, 80, 'ribs around a dome shade, or flutes up a street post', { vary: 0.3 }),
  stemR:    num(0.016, 0.006, 0.09, 'radius of the column, stem or post', { unit: 'm', vary: 0.2 }),
  reach:    num(0, 0, 8, 'street: a swan neck reaching out (0: the head on top); wall: the bracket; hanging: half the span wire', { unit: 'm', vary: 0.2 }),
  anchor:   en('none', ['none', 'wall', 'pole'], 'hanging: where the span wire ends: nowhere (a line of wires draws its own), wall rosettes (between two facades), or two slim steel poles'),
  arms:     int(1, 1, 2, 'street: one head, or two on a crossbar', { vary: 0 }),
  panes:    int(4, 4, 8, 'sides of a lantern', { vary: 0 }),
  glow:     num(1, 0, 2, 'how much light the bulb gives', { vary: 0.2 }),
  metalMat: en('brass', ['brass', 'iron', 'steel', 'aluminium'], 'the metal: polished brass indoors; painted cast iron, steel or aluminium in the street'),
  age:      num(0, 0, 1, 'age: paint chalks and rusts', { vary: 0.4 }),
  care:     num(1, 0, 1, 'care: 1 kept, 0 let go', { vary: 0.3 }),
  colorMetal: col('#c9a45c', 'the column and the base'),
  colorShade: col('#f1e3c8', 'the shade or the panes'),
  colorBulb:  col('#ffe2b4', 'the light'),
};
export const meta = { id: 'furniture-lamp', label: 'Lamps', family: 'furniture', tags: ['lamp', 'floor lamp', 'pendant', 'table lamp', 'arc lamp', 'light', 'shade', 'dome', 'street lamp', 'lantern', 'wall lantern', 'lamp post'], note: 'A floor, arc, table or pendant lamp, or a street lamp, wall lantern or span-wire lamp, with a glowing bulb.' };
const glass = (p) => ({ id: 'porcelain', overrides: { color: p.colorShade, color2: p.colorShade, rough: 0.25, emissive: 0.9 * p.glow } });
export const materials = (p) => ({
  metal: p.metalMat === 'brass' ? { id: 'polished-gold', overrides: { color: p.colorMetal } } : surface(p.metalMat, p.colorMetal, p.age, p.care),
  shade: p.shade === 'lantern' || p.shade === 'bowl' ? glass(p) : { id: 'linen', overrides: { color: p.colorShade, color2: p.colorShade, color3: p.colorShade, emissive: 0.6 * p.glow } },
  cord: { id: 'rubber', overrides: { color: '#161616' } }, bulb: { emissive: p.colorBulb, glow: p.glow } });

/** the shade as a profile of revolution: [[y, radius], ...] from the lower rim up, with the opening below */
function shadeProfile(kind, R, hh) {
  if (kind === 'cone') return [[0, R], [hh * 0.03, R * 0.99], [hh, R * 0.28], [hh * 1.0, 0.012], [hh * 0.96, 0.012], [hh * 0.02, R * 0.96]];
  if (kind === 'drum') return [[0, R], [hh, R], [hh, 0.012], [hh * 0.97, 0.012], [hh * 0.97, R * 0.97], [0.01, R * 0.97]];
  if (kind === 'globe') { const pts = []; for (let i = 0; i <= 12; i++) { const a = Math.PI * (0.18 + 0.82 * i / 12); pts.push([R * (1 - Math.cos(a)) * 0.98 + 0.0, R * Math.sin(a)]); } return pts.reverse().map(([y, r]) => [y, Math.max(0.012, r)]); }
  return [[0, R], [hh * 0.12, R * 1.0], [hh * 0.45, R * 0.9], [hh * 0.85, R * 0.52], [hh, R * 0.12], [hh, 0.012], [hh * 0.96, 0.012], [hh * 0.82, R * 0.5], [hh * 0.4, R * 0.88], [hh * 0.08, R * 0.97]];   // a dome with a thin wall
}
/** the shade's own height (its profile) and the whole head's height above its lower rim (a lantern's roof and finial, a bowl's cap) */
const shadeH = (s, R) => (s === 'globe' ? R * 1.9 : s === 'cone' ? R * 1.1 : s === 'drum' ? R * 1.0 : s === 'lantern' ? R * 2.2 : s === 'bowl' ? R * 0.42 : R * 0.8);
const headTop = (s, R) => (s === 'lantern' ? R * 3.05 : s === 'bowl' ? R * 0.5 : shadeH(s, R));

/** the head (shade, panes, bulb) drawn with its lower rim at the current origin; sets the `bulb` socket */
export function head(b, p, K) {
  const R = p.shadeR, hh = shadeH(p.shade, R), M = FP.metal;
  if (p.shade === 'lantern') {
    const n = p.panes, a0 = Math.PI / n, rb = R * 0.66, rt = R, y0 = R * 0.06, bar = Math.max(0.004, R * 0.035);
    b.revolve({ prof: [[-R * 0.32, 0], [-R * 0.32, R * 0.1], [-R * 0.12, rb * 0.85], [0, rb * 1.08], [y0, rb * 1.08], [y0, 0]], axis: 'y', seg: n, a0, part: M, shade: 0.5, crease: 0.5 });
    b.revolve({ prof: [[y0, rb], [hh, rt]], axis: 'y', seg: n, a0, part: FP.shade, shade: 0.8, crease: 0.5, out: [0, hh * 0.5, 0] });
    for (let k = 0; k < n; k++) { const th = a0 + TAU * k / n, s = Math.sin(th), c = Math.cos(th); b.tube({ pts: [[s * rb * 1.02, y0, c * rb * 1.02], [s * rt * 1.02, hh, c * rt * 1.02]], r: bar, sides: 4, part: M, shade: 0.5, caps: true }); }
    b.revolve({ prof: [[hh - 0.004, rt * 1.2], [hh + R * 0.08, rt * 1.22], [hh + R * 0.13, rt * 1.04], [hh + R * 0.55, rt * 0.34], [hh + R * 0.62, rt * 0.18], [hh + R * 0.62, 0]], axis: 'y', seg: n, a0, part: M, shade: 0.5, crease: 0.5 });
    b.revolve({ prof: [[hh + R * 0.6, 0], [hh + R * 0.6, R * 0.07], [hh + R * 0.72, R * 0.1], [hh + R * 0.85, R * 0.06], [hh + R * 0.95, R * 0.02], [hh + R * 1.05, 0]], axis: 'y', seg: Math.max(6, K.seg >> 2), part: M, shade: 0.5 });
    b.blob({ c: [0, hh * 0.42, 0], r: [R * 0.18, R * 0.24, R * 0.18], seg: 10, part: FP.bulb, shade: 1 }); b.socket('bulb', [0, hh * 0.42, 0]);
    return;
  }
  if (p.shade === 'bowl') {
    b.revolve({ prof: [[0, R * 0.98], [R * 0.05, R * 1.03], [R * 0.2, R * 0.9], [R * 0.34, R * 0.5], [R * 0.4, R * 0.16], [R * 0.5, R * 0.08], [R * 0.5, 0]], axis: 'y', seg: K.seg, part: M, shade: 0.5, crease: 0.9 });
    b.at(T.move(0, R * 0.03, 0), () => b.revolve({ prof: [[0, R * 0.96], [-R * 0.06, R * 0.7], [-R * 0.09, 0]], axis: 'y', seg: K.seg, part: FP.shade, shade: 0.8, crease: 0.9, out: [0, R, 0] }));
    b.blob({ c: [0, R * 0.12, 0], r: [R * 0.14, R * 0.08, R * 0.14], seg: 10, part: FP.bulb, shade: 1 }); b.socket('bulb', [0, R * 0.08, 0]);
    return;
  }
  const prof = shadeProfile(p.shade, R, hh), ribs = p.shade === 'dome' ? p.flutes : 0;
  b.grid(prof.length, K.seg * 2, (i, j) => { const [y, r] = prof[i], a = TAU * j / (K.seg * 2), rib = ribs ? 1 - 0.02 * (1 - Math.pow(Math.abs(Math.cos(a * ribs / 2)), 0.6)) * clamp(y / hh, 0, 1) : 1; return [Math.cos(a) * r * rib, y, Math.sin(a) * r * rib]; }, { closed: true, part: FP.shade, shade: 0.5, crease: 0.9, out: [0, hh * 0.5, 0] });
  b.blob({ c: [0, hh * 0.32, 0], r: [0.035, 0.045, 0.035], seg: 10, part: FP.bulb, shade: 1 });
  b.socket('bulb', [0, hh * 0.32, 0]);
}
/** a head hung by a short rod from the point `top` (its finial or cap reaches up to it) */
export function hung(b, p, K, top, drop = 0.08) {
  const R = p.shadeR, ht = headTop(p.shade, R), y = top[1] - drop - ht;
  b.tube({ pts: [[top[0], top[1], top[2]], [top[0], top[1] - drop - (p.shade === 'lantern' ? R * 0.05 : 0), top[2]]], r: Math.max(0.005, p.stemR * 0.35), sides: 5, part: FP.metal, shade: 0.5, caps: true });
  b.at(T.move(top[0], y, top[2]), () => head(b, p, K));
}
/** a street post: a cast base, a post (fluted when flutes > 0) tapering to y1, a collar */
function streetPost(b, p, K, y1) {
  const sr = p.stemR, rB = Math.max(0.09, sr * 3.4), pb = Math.min(0.6, y1 * 0.14), M = FP.metal, seg = K.seg;
  b.revolve({ prof: [[0, 0], [0, rB], [0.035, rB], [0.06, rB * 0.88], [pb * 0.7, rB * 0.6], [pb * 0.78, rB * 0.7], [pb * 0.9, rB * 0.5], [pb, sr * 1.35], [pb, 0]], axis: 'y', seg, part: M, shade: 0.5, crease: 0.7 });
  const fl = Math.round(p.flutes / 4) * 2, rows = Math.max(3, K.rings >> 1), cols = fl ? Math.max(seg, fl * 3) : seg;
  b.grid(rows + 1, cols, (i, j) => { const t = i / rows, y = lerp(pb, y1, t), a = TAU * j / cols, r = lerp(sr * 1.12, sr * 0.82, t) * (fl ? 1 - 0.06 * Math.pow(Math.abs(Math.sin(a * fl / 2)), 0.5) : 1); return [Math.sin(a) * r, y, Math.cos(a) * r]; }, { closed: true, part: M, shade: 0.5, crease: 0.8, out: [0, (pb + y1) / 2, 0] });
  b.revolve({ prof: [[y1 - 0.02, sr * 0.82], [y1 - 0.01, sr * 1.5], [y1 + 0.03, sr * 1.5], [y1 + 0.05, sr * 0.9], [y1 + 0.05, 0]], axis: 'y', seg: Math.max(8, seg >> 1), part: M, shade: 0.5 });
}

export function draw(b, p, lod = 0) {
  const K = lodOf(lod), R = p.shadeR, hh = shadeH(p.shade, R), H = p.height, sr = p.stemR, M = FP.metal;
  if (p.kind === 'street') {
    const ht = headTop(p.shade, R);
    if (p.arms === 2) {
      const yb = H - 0.12, w = Math.max(0.42, p.reach || 0.5); streetPost(b, p, K, yb);
      b.blob({ c: [0, yb + 0.12, 0], r: [sr * 1.4, sr * 1.8, sr * 1.4], seg: 10, part: M, shade: 0.5 });
      for (const s of [-1, 1]) {
        b.tube({ pts: [[0, yb - 0.02, 0], [s * w * 0.4, yb + 0.03, 0], [s * w, yb, 0]], r: sr * 0.42, sides: Math.max(5, K.tube), sub: 3, part: M, shade: 0.5, caps: true });
        const sc = []; for (let k = 0; k <= 16; k++) { const t = k / 16, a = Math.PI * 1.1 - t * TAU * 0.9, rr = lerp(0.1, 0.02, t); sc.push([s * (w * 0.45 + Math.cos(a) * rr), yb - 0.13 + Math.sin(a) * rr, 0]); }
        b.tube({ pts: [[0, yb - 0.24, 0], ...sc], r: sr * 0.28, sides: 4, part: M, shade: 0.5, caps: true });
        hung(b, p, K, [s * w, yb, 0], 0.05);
      }
    } else if (p.reach > 0.05) {
      const r = p.reach, yb = H - 0.55; streetPost(b, p, K, yb);
      b.tube({ pts: [[0, yb, 0], [0, yb + 0.28, 0], [r * 0.3, H - 0.02, 0], [r * 0.75, H, 0], [r, H - 0.1, 0]], r: (t) => lerp(sr * 0.75, sr * 0.45, t), sides: Math.max(6, K.tube), sub: 4, part: M, shade: 0.5, caps: true });
      hung(b, p, K, [r, H - 0.1, 0], p.shade === 'bowl' ? 0.02 : 0.06);
    } else {
      const yb = H - ht - 0.12; streetPost(b, p, K, yb);
      b.revolve({ prof: [[yb + 0.04, sr * 0.7], [yb + 0.08, sr * 0.6], [yb + 0.1, R * 0.5], [yb + 0.12, R * 0.4], [yb + 0.12, 0]], axis: 'y', seg: Math.max(8, K.seg >> 1), part: M, shade: 0.5 });
      b.at(T.move(0, yb + 0.12 + (p.shade === 'lantern' ? R * 0.32 : 0), 0), () => head(b, p, K));
    }
    b.socket('base', [0, 0, 0]);
    return b;
  }
  if (p.kind === 'wall') {
    const r = Math.max(0.28, p.reach || 0.42), ht = headTop(p.shade, R), drop = 0.1, ay = ht + drop + 0.05, br = Math.max(0.008, sr * 0.6);
    b.box({ c: [0, ay - 0.06, 0.012], s: [0.1, 0.3, 0.024], round: 0.008, seg: 2, part: M, shade: 0.5 });
    b.tube({ pts: [[0, ay, 0.02], [0, ay + 0.015, r * 0.5], [0, ay, r]], r: br, sides: Math.max(5, K.tube), sub: 3, part: M, shade: 0.5, caps: true });
    const sc = []; for (let k = 0; k <= 18; k++) { const t = k / 18, a = -Math.PI * 0.5 + t * TAU * 0.95, rr = lerp(0.07, 0.015, t); sc.push([0, ay - 0.08 + Math.sin(a) * rr, r * 0.42 + Math.cos(a) * rr]); }
    b.tube({ pts: [[0, ay - 0.2, 0.02], [0, ay - 0.13, 0.12], ...sc], r: br * 0.7, sides: 4, part: M, shade: 0.5, caps: true });
    hung(b, p, K, [0, ay, r], drop);
    b.socket('wall', [0, ay, 0], [0, 0, -1]);
    return b;
  }
  if (p.kind === 'hanging') {
    // the lamp's weight pulls the span wire into a V; each half still sags a little on its own. It ends on real anchors: wall rosettes (between two facades) or two slim steel poles
    const s = Math.max(0.8, p.reach || 2), sag = 0.05 + 0.035 * s, wire = [], ends = p.anchor === 'pole' ? s + 0.1 : s + 0.07;
    for (let k = 0; k <= 16; k++) { const x = lerp(-s, s, k / 16), t = 1 - Math.abs(x) / s; wire.push([x, H - sag * t - 0.012 * s * Math.sin(Math.PI * t), 0]); }
    b.tube({ pts: wire, r: 0.006, sides: 4, part: FP.cord, shade: 0.2, caps: true });
    hung(b, p, K, [0, H - sag, 0], 0.12);
    for (const sg of [-1, 1]) {
      const x0 = sg * (s - 0.45); b.tube({ pts: [[x0 - sg * 0.07, H - sag * 0.1, 0], [x0 + sg * 0.07, H - sag * 0.07, 0]], r: 0.016, sides: 6, part: FP.cord, shade: 0.4, caps: true });   // a strain insulator in the wire
      if (p.anchor === 'wall') {
        b.at(T.move(0, H, 0), () => b.revolve({ prof: [[sg * ends, 0], [sg * ends, 0.11], [sg * (ends - 0.012), 0.116], [sg * (ends - 0.026), 0.1], [sg * (ends - 0.03), 0.05], [sg * (ends - 0.05), 0.032], [sg * (ends - 0.064), 0.018], [sg * (s - 0.002), 0]], axis: 'x', seg: Math.max(10, K.seg >> 1), part: M, shade: 0.5 }));
        b.socket(sg < 0 ? 'wallA' : 'wallB', [sg * ends, H, 0], [sg, 0, 0]);
      } else if (p.anchor === 'pole') {
        const x = sg * ends, top = H + 0.55;
        b.at(T.move(x, 0, 0), () => { b.revolve({ prof: [[0, 0], [0, 0.13], [0.04, 0.13], [0.07, 0.1], [0.3, 0.085], [0.32, 0.075], [0.32, 0]], axis: 'y', seg: Math.max(10, K.seg >> 1), part: M, shade: 0.5 });
          b.tube({ pts: [[0, 0.3, 0], [0, top, 0]], r: (t) => lerp(0.07, 0.048, t), sides: Math.max(8, K.tube + 2), part: M, shade: 0.5, caps: true }); b.blob({ c: [0, top + 0.04, 0], r: [0.055, 0.06, 0.055], seg: 10, part: M, shade: 0.5 });
          b.box({ c: [-sg * 0.06, H, 0], s: [0.06, 0.12, 0.05], round: 0.01, seg: 1, part: M, shade: 0.5 }); });
        b.socket(sg < 0 ? 'poleA' : 'poleB', [x, 0, 0]);
      }
    }
    b.socket('wireA', [-s, H, 0]); b.socket('wireB', [s, H, 0]);
    return b;
  }
  let shadeY = H - hh * 0.9, cx = 0, cz = 0;
  if (p.kind === 'floor') {
    b.revolve({ prof: [[0, 0], [0, 0.17], [0.012, 0.18], [0.03, 0.15], [0.05, 0.05], [0.07, sr * 2.2], [0.09, sr * 1.6]], axis: 'y', seg: K.seg, part: M, shade: 0.5 });
    b.tube({ pts: [[0, 0.06, 0], [0, shadeY - 0.2, 0]], r: sr, sides: K.tube + 2, part: M, shade: 0.5, caps: true });
    b.revolve({ prof: [[shadeY - 0.2, sr], [shadeY - 0.19, sr * 3], [shadeY - 0.14, sr * 4.4], [shadeY - 0.08, sr * 3], [shadeY - 0.05, sr]], axis: 'y', seg: K.seg >> 1, part: M, shade: 0.5 });
  } else if (p.kind === 'arc') {
    b.revolve({ prof: [[0, 0], [0, 0.2], [0.03, 0.2], [0.05, 0.12], [0.07, 0]], axis: 'y', seg: K.seg, part: M, shade: 0.4 });
    const reach = H * 0.55; b.tube({ pts: [[0, 0.06, 0], [0.01, H * 0.55, 0], [reach * 0.45, H * 0.92, 0], [reach, H * 0.98 - hh * 0.9, 0.0]], r: sr * 0.8, sides: 6, sub: 4, part: M, shade: 0.5 }); cx = reach; shadeY = H * 0.98 - hh * 0.9 - hh * 0.35;
  } else if (p.kind === 'table') {
    b.revolve({ prof: [[0, 0], [0, H * 0.2], [0.01, H * 0.2], [H * 0.12, H * 0.14], [H * 0.3, 0.02], [H * 0.5, 0.02]], axis: 'y', seg: K.seg, part: M, shade: 0.5 });
    shadeY = H * 0.5;
  } else {
    b.tube({ pts: [[0, shadeY + hh * 0.98, 0], [0, shadeY + hh + Math.max(0.05, H * 0.2), 0]], r: 0.004, sides: 4, part: FP.cord, shade: 0.2, caps: true });
  }
  b.at(T.move(cx, shadeY, cz), () => head(b, p, K));
  b.socket('base', [0, 0, 0]);
  return b;
}
export const PRESETS = {
  'brass floor, fluted dome': {},
  'slim floor, white dome': { height: 1.55, shadeR: 0.17, stemR: 0.007, flutes: 0, colorMetal: '#e9e5dc', colorShade: '#f3f0e8' },
  'arc lamp': { kind: 'arc', height: 2.1, shade: 'cone', shadeR: 0.22, stemR: 0.02, colorMetal: '#2b2b2b', colorShade: '#f1ece0' },
  'table drum': { kind: 'table', height: 0.55, shade: 'drum', shadeR: 0.16, colorShade: '#e8dcc4' },
  'pendant globe': { kind: 'pendant', height: 0.9, shade: 'globe', shadeR: 0.2, colorShade: '#f4f0e6' },
  'pendant cone': { kind: 'pendant', height: 1.0, shade: 'cone', shadeR: 0.26, colorShade: '#d9d3c6', colorMetal: '#2b2b2b' },
  'street lamp, Amsterdam lantern': { kind: 'street', height: 3.6, shade: 'lantern', shadeR: 0.17, panes: 4, stemR: 0.05, flutes: 24, metalMat: 'iron', colorMetal: '#2c3a33', colorShade: '#f6ead0', age: 0.35, care: 0.75 },
  'street lamp, double lantern': { kind: 'street', height: 4.0, shade: 'lantern', shadeR: 0.15, panes: 6, arms: 2, reach: 0.55, stemR: 0.055, flutes: 32, metalMat: 'iron', colorMetal: '#1d2226', colorShade: '#f8edd4', age: 0.3, care: 0.8 },
  'street lamp, swan neck': { kind: 'street', height: 5.5, shade: 'bowl', shadeR: 0.24, reach: 1.1, stemR: 0.06, flutes: 0, metalMat: 'steel', colorMetal: '#4a4f52', colorShade: '#fff4dc', age: 0.4, care: 0.6 },
  'street lamp, globe on a post': { kind: 'street', height: 3.2, shade: 'globe', shadeR: 0.2, stemR: 0.045, flutes: 0, metalMat: 'iron', colorMetal: '#1f2421', colorShade: '#f7f1e2', age: 0.25, care: 0.8 },
  'wall lantern, black iron': { kind: 'wall', shade: 'lantern', shadeR: 0.12, panes: 4, reach: 0.38, stemR: 0.014, metalMat: 'iron', colorMetal: '#1b1c1c', colorShade: '#f7e7c4', age: 0.5, care: 0.6 },
  'wall lantern, Cycladic white': { kind: 'wall', shade: 'lantern', shadeR: 0.1, panes: 6, reach: 0.3, stemR: 0.012, metalMat: 'iron', colorMetal: '#e9e6de', colorShade: '#fbf0d8', age: 0.4, care: 0.8 },
  'span-wire lamp, Amsterdam': { kind: 'hanging', height: 5.5, shade: 'bowl', shadeR: 0.26, reach: 3.2, anchor: 'wall', stemR: 0.016, metalMat: 'steel', colorMetal: '#3d4a44', colorShade: '#fff2d8', age: 0.3, care: 0.7 },
  'span-wire lamp between two poles': { kind: 'hanging', height: 5.2, shade: 'bowl', shadeR: 0.24, reach: 2.4, anchor: 'pole', stemR: 0.016, metalMat: 'steel', colorMetal: '#4a5250', colorShade: '#fff2d8', age: 0.4, care: 0.6 },
};
export const defaults = () => defaultsOf(schema);
export const validate = (params) => validateWith(schema, params);
export const variant = (seed, base = defaults(), amount = 0.5) => validate(variantWith(schema, validate(base), seed, amount));
export const preset = (name) => validate({ ...PRESETS[name] });
export function build(p, lod = 0) { return draw(new Part(), p, lod).finish(); }
export default { meta, schema, build, draw, head, hung, PRESETS, defaults, validate, variant, preset, materials };
