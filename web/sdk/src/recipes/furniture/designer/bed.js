// Designer bed: base, mattress, headboard styles, pillows, duvet and throw. Real sizes in metres; the head is at -z, the foot at +z.
import { standAt, Part, FP, T, TAU, lerp, num, int, en, col, rngOf, hash32, softBox, leanX, poseMap, bendX, then, leg, cube, plinth, tubePath, flutedPanel, dlod, familyOf, gUph, gFrame, LANGS } from './kit.js';

const SIZES = { double: [1.4, 2.0], queen: [1.6, 2.0], king: [1.8, 2.0], 'super-king': [2.0, 2.0] };
export const schema = {
  size: en('king', Object.keys(SIZES), 'bed size (mattress width x length)'), baseKind: en('platform', ['platform', 'frame', 'plinth', 'floating'], 'base: an upholstered platform, a timber frame on legs, a recessed plinth, a floating deck'),
  baseH: num(0.3, 0.12, 0.45, 'height of the base', { unit: 'm', vary: 0.2 }), matT: num(0.26, 0.18, 0.36, 'mattress thickness', { unit: 'm', vary: 0.2 }),
  head: en('panelled', ['panelled', 'tufted', 'fluted', 'wing', 'bar', 'none'], 'headboard: tall channel panels, a button-tufted panel, fluted timber, a curved wing, a low bar, or none'), headH: num(1.15, 0.7, 1.7, 'headboard height from the floor', { unit: 'm', vary: 0.2 }), headT: num(0.12, 0.04, 0.3, 'headboard thickness', { unit: 'm', vary: 0.3 }), channels: int(5, 1, 12, 'channels in the headboard', { vary: 0.3 }),
  legKind: en('taper', ['taper', 'peg', 'square', 'bronze-peg', 'block'], 'leg type for the frame'), pillows: int(4, 0, 8, 'pillows', { vary: 0.4 }), throwOn: int(1, 0, 1, 'a throw across the foot', { vary: 0 }), bolster: int(0, 0, 1, 'a bolster', { vary: 0 }), duvet: num(0.6, 0.2, 1, 'duvet loft', { vary: 0.3 }),
  ...gUph({ upholstery: 'linen' }), ...gFrame(), seed: int(1, 0, 9999, 'variation seed', { vary: 0 }),
};
export function build(p, lod) {
  const b = new Part(), L = dlod(lod, 1.3), rng = rngOf(hash32('dbed', p.seed)), [W, Ln] = SIZES[p.size], seam = L.fine ? p.seam : 'none', e2 = lerp(0.2, 0.5, p.puff), mT = p.matT, base = p.baseH, mTop = base + mT;
  const hz = -Ln / 2, bw = W + 0.1;
  // ---- base
  if (p.baseKind === 'platform') { plinth(b, { w: bw - 0.1, d: Ln - 0.1, h: base * 0.5, inset: 0.0, part: FP.frame }); softBox(b, { c: [0, base * 0.5 + base * 0.25, 0], s: [bw, base * 0.5, Ln], e1: 0.2, e2: 0.2, part: FP.fabric, L, seam: 'none', crease: 0.9 }); }
  else if (p.baseKind === 'plinth') { plinth(b, { w: bw, d: Ln, h: base * 0.55, inset: 0.07, part: FP.frame }); softBox(b, { c: [0, base * 0.55 + base * 0.225, 0], s: [bw + 0.02, base * 0.45, Ln + 0.02], e1: 0.2, e2: 0.2, part: FP.fabric, L, seam: 'none', crease: 0.9 }); }
  else if (p.baseKind === 'floating') { plinth(b, { w: bw - 0.3, d: Ln - 0.3, h: base * 0.5, inset: 0.0, part: FP.frame }); softBox(b, { c: [0, base * 0.75, 0], s: [bw, base * 0.5, Ln], e1: 0.2, e2: 0.2, part: FP.fabric, L, seam: 'none' }); }
  else {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) leg(b, { kind: p.legKind, x: sx * (bw / 2 - 0.06), z: sz * (Ln / 2 - 0.06), h: base - 0.07, r: 0.04, part: FP.wood, cap: FP.accent, L });
    for (const sx of [-1, 1]) cube(b, { a: [sx * bw / 2 - 0.02, base - 0.14, -Ln / 2], c: [sx * bw / 2 + 0.02, base, Ln / 2], part: FP.wood, round: 0.01 });
    cube(b, { a: [-bw / 2, base - 0.14, Ln / 2 - 0.04], c: [bw / 2, base, Ln / 2], part: FP.wood, round: 0.01 }); cube(b, { a: [-bw / 2, base - 0.14, -Ln / 2], c: [bw / 2, base, -Ln / 2 + 0.04], part: FP.wood, round: 0.01 });
  }
  // ---- mattress
  softBox(b, { c: [0, base + mT / 2, 0.02], s: [W, mT, Ln - 0.06], e1: 0.32, e2: 0.2, part: FP.fabric2, L, seam: L.fine ? (p.seam === 'none' ? 'none' : 'topstitch') : 'none', crown: 0.02, sag: 0.004, wrinkle: 0.004, wseed: 2, level: 0.9 });
  // ---- headboard
  const hh = p.headH, ht = p.headT, hy0 = Math.max(0.05, base * 0.5);
  if (p.head === 'panelled') {
    const n = p.channels, cw = (bw - 0.01) / n;
    for (let i = 0; i < n; i++) softBox(b, { c: [-bw / 2 + cw * (i + 0.5), (hy0 + hh) / 2, hz + ht / 2 - 0.0], s: [cw - 0.004, hh - hy0, ht], e1: lerp(0.3, 0.6, p.puff), e2: lerp(0.3, 0.55, p.puff), part: FP.fabric, L, seam, crown: 0.012 + 0.02 * p.puff, wrinkle: 0.004 * p.wrinkle, wseed: 30 + i, level: 0.88 });
  } else if (p.head === 'tufted') {
    softBox(b, { c: [0, 0, 0], s: [bw + 0.1, ht, hh - hy0], e1: 0.4, e2: 0.35, part: FP.fabric, L, seam: 'piping', crown: 0.02, wrinkle: 0.004 * p.wrinkle, wseed: 12, tuft: { nx: Math.round((bw + 0.1) / 0.17), nz: Math.round((hh - hy0) / 0.17), depth: 0.026, diamond: true }, map: standAt([0, (hy0 + hh) / 2, hz + ht / 2]), level: 0.9 });
  } else if (p.head === 'wing') {
    const R = 1.7;
    softBox(b, { c: [0, (hy0 + hh) / 2, hz + ht / 2], s: [bw + 0.5, hh - hy0, ht + 0.06], e1: 0.5, e2: 0.4, part: FP.fabric, L, seam, crown: 0.02, wrinkle: 0.006 * p.wrinkle, wseed: 9, map: (q) => { const r = bendX(R)([q[0], q[1], q[2] - hz]); return [r[0], r[1], r[2] + hz - 0.0]; }, level: 0.85 });
  } else if (p.head === 'fluted') {
    flutedPanel(b, { c: [0, (hy0 + hh) / 2, hz + 0.03], w: bw + 0.04, h: hh - hy0, t: 0.06, n: Math.round((bw + 0.04) / 0.035), depth: 0.012, part: FP.wood, L });
    b.box({ c: [0, hh + 0.01, hz + 0.03], s: [bw + 0.06, 0.03, 0.08], round: 0.01, seg: 1, part: FP.wood, shade: 0.5 });
  } else if (p.head === 'bar') {
    for (const sx of [-1, 1]) leg(b, { kind: 'square', x: sx * (bw / 2 - 0.03), z: hz + 0.04, h: hh - 0.1 * 0, r: 0.03, part: FP.wood, L });
    cube(b, { a: [-bw / 2, hh * 0.78, hz + 0.02], c: [bw / 2, hh * 0.78 + 0.1, hz + 0.065], part: FP.wood, round: 0.012 });
    cube(b, { a: [-bw / 2, hh * 0.5, hz + 0.025], c: [bw / 2, hh * 0.5 + 0.03, hz + 0.055], part: FP.accent, round: 0.006 });
  }
  // ---- pillows
  const pw = (W - 0.1) / Math.max(2, Math.ceil(p.pillows / 2)) , front = p.pillows >= 2;
  for (let k = 0; k < p.pillows; k++) {
    const row = k < Math.ceil(p.pillows / 2) ? 0 : 1, nr = row === 0 ? Math.ceil(p.pillows / 2) : Math.floor(p.pillows / 2), idx = row === 0 ? k : k - Math.ceil(p.pillows / 2), x = (idx - (nr - 1) / 2) * (W - 0.1) / Math.max(1, nr) + (rng() - 0.5) * 0.04;
    const z = hz + (p.head === 'none' ? 0.3 : ht + 0.12) + row * 0.3 + (row ? 0.05 : 0.2), y = mTop + 0.1 + row * 0.07, sz = [Math.min(0.7, (W - 0.1) / Math.max(1, nr) - 0.02), 0.17, 0.46 - row * 0.08];
    const c = [x, y, z], tilt = -0.45 + row * 0.2 + 0.1 * (rng() - 0.5);
    softBox(b, { c, s: sz, e1: 0.75, e2: 0.35, part: row ? FP.fabric : FP.fabric2, L, seam: seam === 'none' ? 'none' : 'flat-fell', crown: 0.025, wrinkle: 0.008, wseed: 50 + k, map: poseMap(c, (rng() - 0.5) * 0.18, tilt, 0), level: 0.84 });
  }
  void pw; void front;
  // ---- duvet and throw
  const dl = Ln * 0.62, dc = [0, mTop + 0.02 + 0.06 * p.duvet, Ln / 2 - dl / 2 - 0.02];
  softBox(b, { c: dc, s: [W + 0.26, 0.12 + 0.12 * p.duvet + 0.0, dl], e1: 0.55, e2: lerp(0.18, 0.4, p.puff), part: FP.fabric2, L, seam: 'none', crown: 0.03 * p.duvet, sag: 0, wrinkle: 0.03 * (0.4 + p.wrinkle), wseed: 70, drape: 0.16 * p.duvet + 0.05, level: 0.9 });
  if (p.throwOn) softBox(b, { c: [0, dc[1] + 0.12 * p.duvet + 0.07, Ln / 2 - 0.4], s: [W * 0.86, 0.07, 0.42], e1: 0.7, e2: 0.35, part: FP.fabric, L, seam: 'none', wrinkle: 0.03, wseed: 81, crown: 0.01 });
  if (p.bolster) b.at(T.move(0, mTop + 0.13, hz + (p.head === 'none' ? 0.2 : ht + 0.1)), () => b.revolve({ prof: [[-W * 0.42, 0], [-W * 0.42, 0.09], [-W * 0.4, 0.12], [W * 0.4, 0.12], [W * 0.42, 0.09], [W * 0.42, 0]], axis: 'x', seg: L.cyl, part: FP.fabric, shade: 0.5, crease: 0.8, out: [0, 0.2, 0] }));
  b.socket('top', [0, mTop, 0]);
  return b.finish();
}
export const PRESETS = {
  [`${LANGS.milanese}, low bed`]: { size: 'king', baseKind: 'plinth', baseH: 0.22, matT: 0.28, head: 'wing', headH: 0.95, headT: 0.14, upholstery: 'boucle', colorFabric: '#d9d0c0', colorAccent: '#f1ebe0', seam: 'flat-fell', pillows: 4, puff: 0.8, wrinkle: 0.5, duvet: 0.7, throwOn: 1 },
  [`${LANGS.timber}, bed`]: { size: 'king', baseKind: 'frame', baseH: 0.34, head: 'bar', headH: 1.1, timber: 'walnut', legKind: 'bronze-peg', upholstery: 'linen', colorFabric: '#8a7a5c', colorAccent: '#ece5d5', seam: 'topstitch', pillows: 4, duvet: 0.5, throwOn: 1, puff: 0.3 },
  [`${LANGS.timber}, tufted bed`]: { size: 'king', baseKind: 'frame', baseH: 0.32, head: 'tufted', headH: 1.3, headT: 0.12, legKind: 'bronze-peg', timber: 'walnut', upholstery: 'velvet', colorFabric: '#5d6b7a', colorAccent: '#ece5d5', seam: 'topstitch', pillows: 4, duvet: 0.8, throwOn: 1, puff: 0.5 },
  [`${LANGS.architectural}, platform bed`]: { size: 'queen', baseKind: 'floating', baseH: 0.28, head: 'fluted', headH: 1.2, timber: 'ash', upholstery: 'wool', colorFabric: '#3a4046', colorAccent: '#efece6', seam: 'topstitch', pillows: 2, duvet: 0.4, throwOn: 0, puff: 0.15 },
  [`${LANGS.playful}, soft bed`]: { size: 'king', baseKind: 'platform', baseH: 0.3, head: 'panelled', headH: 1.3, headT: 0.2, channels: 7, upholstery: 'velvet', colorFabric: '#c05a3c', colorAccent: '#f0e4d2', seam: 'piping', pillows: 6, puff: 1, duvet: 1, wrinkle: 0.6, bolster: 1, throwOn: 1 },
};
export default familyOf({ id: 'furniture-designer-bed', label: 'Designer beds', tags: ['bed', 'double bed', 'king bed', 'bedroom', 'headboard', 'platform bed', 'upholstered bed', 'pillows', 'duvet', 'designer', 'luxury', 'linen'], note: 'A designer bed: platform, frame, plinth or floating base, panelled, fluted, wing or bar headboards, a topstitched mattress, pillows, a baked-wrinkle duvet and a throw.', slot: 'bed', schema, build, presets: PRESETS });
