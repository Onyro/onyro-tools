// Designer bar and counter stools: padded, saddle, bucket or timber seats, optional low or tall back, four-leg, tripod, swivel-pedestal or sled bases, foot rings. Design language only.
import { Part, FP, T, TAU, lerp, num, int, en, softBox, leanX, bendX, standAt, then, leg, tubePath, column, dlod, familyOf, gUph, gFrame, LANGS } from './kit.js';

export const schema = {
  seatKind: en('padded', ['padded', 'saddle', 'bucket', 'timber'], 'seat: a padded disc, a leather saddle, a soft bucket, or solid timber'),
  h: num(0.66, 0.5, 0.82, 'seat height (0.65 counter, 0.76 bar)', { unit: 'm', vary: 0.15 }), seatD: num(0.38, 0.28, 0.5, 'seat diameter', { unit: 'm', vary: 0.2 }), seatT: num(0.07, 0.03, 0.14, 'seat thickness', { unit: 'm', vary: 0.3 }),
  back: en('none', ['none', 'low', 'tall'], 'back'), backH: num(0.24, 0.12, 0.5, 'back height above the seat', { unit: 'm', vary: 0.3 }), wrap: num(0.6, 0, 1, 'how far the back wraps', { vary: 0.3 }),
  base: en('four', ['four', 'tripod', 'swivel', 'sled'], 'base: four legs, a tripod, a swivel pedestal, or a metal sled'), legKind: en('taper', ['taper', 'peg', 'square', 'bronze-peg'], 'leg type'), legR: num(0.021, 0.012, 0.04, 'leg thickness', { unit: 'm', vary: 0.2 }), splay: num(0.05, 0, 0.14, 'how far the legs splay', { unit: 'm', vary: 0.3 }),
  footRing: int(1, 0, 1, 'a foot ring', { vary: 0 }),
  ...gUph({ upholstery: 'leather-smooth', puff: 0.5, soft: 0.4, wrinkle: 0.25 }), ...gFrame(), seed: int(1, 0, 9999, 'variation seed', { vary: 0 }),
};
export function build(p, lod) {
  const b = new Part(), L = dlod(lod, 2.2), h = p.h, d = p.seatD, t = p.seatT, seam = L.fine ? p.seam : 'none', under = h - t, fp = 0.28 * h, sd = d / 2 - 0.05;
  const metal = p.base === 'tripod' || p.base === 'sled' || p.base === 'swivel' || p.legKind === 'square' ? FP.metal : FP.wood;
  const ring = (y, r, part) => { const pts = []; for (let k = 0; k <= 24; k++) { const a = TAU * (k % 24) / 24; pts.push([Math.cos(a) * r, y, Math.sin(a) * r]); } tubePath(b, { pts, r: 0.009, sides: Math.max(4, L.tube - 2), part, sub: 1, caps: false }); };
  if (p.base === 'four') {
    for (let k = 0; k < 4; k++) { const a = TAU * k / 4 + Math.PI / 4, x = Math.cos(a) * sd, z = Math.sin(a) * sd; leg(b, { kind: p.legKind, x: x + Math.cos(a) * p.splay, z: z + Math.sin(a) * p.splay, h: under, r: p.legR, part: p.legKind === 'square' ? FP.metal : FP.wood, cap: FP.accent, lean: [-Math.cos(a) * p.splay, -Math.sin(a) * p.splay], L }); }
    if (p.footRing) ring(fp, sd + p.splay * (1 - fp / under) - 0.005, p.legKind === 'square' ? FP.metal : FP.accent);
  } else if (p.base === 'tripod') {
    for (let k = 0; k < 3; k++) { const a = TAU * k / 3 + 0.4, ex = Math.cos(a) * (sd + p.splay), ez = Math.sin(a) * (sd + p.splay); tubePath(b, { pts: [[ex, 0.01, ez], [ex * 0.5, under * 0.5, ez * 0.5], [Math.cos(a) * 0.04, under, Math.sin(a) * 0.04]], r: p.legR * 0.6, sides: L.tube, part: FP.metal, sub: 3 }); }
    if (p.footRing) ring(fp, (sd + p.splay) * (1 - fp / under * 0.7) * 0.9, FP.accent);
  } else if (p.base === 'swivel') {
    column(b, { prof: [[0, 0], [0, 0.22], [0.012, 0.23], [0.03, 0.2], [0.05, 0.05], [under * 0.5, 0.03], [under - 0.03, 0.035], [under - 0.01, 0.1], [under, 0.1], [under, 0]], seg: L.cyl * 2, part: FP.metal });
    if (p.footRing) ring(fp, 0.22, FP.accent);
  } else {
    for (const s of [-1, 1]) tubePath(b, { pts: [[s * sd, 0.012, sd * 0.8], [s * sd, 0.012, -sd * 0.8], [s * sd * 0.6, under * 0.55, -sd * 0.4], [s * sd * 0.7, under, 0]], r: 0.011, sides: L.tube, part: FP.metal, sub: 4 });
    if (p.footRing) tubePath(b, { pts: [[-sd, fp, sd * 0.55], [sd, fp, sd * 0.55]], r: 0.01, sides: L.tube, part: FP.accent, sub: 1 });
  }
  void metal;
  const e1 = lerp(0.3, 0.65, p.puff), part = p.seatKind === 'timber' ? FP.wood : FP.fabric;
  if (p.seatKind === 'bucket') softBox(b, { c: [0, under + t / 2 - 0.01, 0], s: [d, t + 0.05, d], e1: 0.6, e2: 1, L, part: FP.fabric, seam, crown: 0.015, sag: 0.03 * p.soft + 0.015, wrinkle: 0.006 * p.wrinkle, wseed: 3, level: 0.85 });
  else if (p.seatKind === 'saddle') softBox(b, { c: [0, under + t / 2, 0.01], s: [d + 0.02, t, d - 0.02], e1: 0.4, e2: 0.9, L, part: FP.leather, seam, crown: 0.008, sag: 0.026 * (0.5 + p.soft), wrinkle: 0.004 * p.wrinkle, wseed: 5, level: 0.85 });
  else softBox(b, { c: [0, under + t / 2, 0], s: [d, t, d], e1, e2: 1, L, part, seam: part === FP.wood ? 'none' : seam, crown: part === FP.wood ? 0 : 0.012 + 0.014 * p.puff, sag: 0.005 * p.soft, wrinkle: 0.004 * p.wrinkle, wseed: 7, level: 0.85 });
  b.box({ c: [0, under - 0.012, 0], s: [d * 0.55, 0.02, d * 0.55], round: 0.008, seg: 1, part: FP.metal, shade: 0.4 });
  if (p.back !== 'none') {
    const bh = p.back === 'low' ? Math.min(p.backH, 0.26) : Math.max(p.backH, 0.3), R = lerp(0.9, 0.22, p.wrap), bz = -d / 2 + 0.03, by = h + bh / 2 - 0.02;
    softBox(b, { c: [0, 0, 0], s: [d * 0.92, 0.055, bh], e1: 0.4, e2: 0.55, L, part: p.seatKind === 'timber' ? FP.wood : FP.fabric, seam, crown: 0.008, wrinkle: 0.003 * p.wrinkle, wseed: 9, map: then(standAt([0, by, bz]), then(leanX(-0.12, h, bz), bendX(R))), level: 0.85 });
    for (const s of [-1, 1]) tubePath(b, { pts: [[s * d * 0.34, under, bz + 0.05], [s * d * 0.36, h + 0.01, bz]], r: 0.009, sides: L.tube, part: FP.metal, sub: 1 });
  }
  b.socket('seat', [0, h, 0]);
  return b.finish();
}
const P = {
  [`${LANGS.milanese}, counter stool`]: { seatKind: 'bucket', h: 0.66, seatD: 0.46, back: 'low', backH: 0.2, wrap: 1, base: 'swivel', upholstery: 'boucle', colorFabric: '#dcd3c4', metal: 'blackened-steel', puff: 0.85, seam: 'flat-fell' },
  [`${LANGS.timber}, bar stool`]: { seatKind: 'padded', h: 0.76, seatD: 0.38, back: 'tall', backH: 0.3, wrap: 0.4, base: 'four', legKind: 'bronze-peg', footRing: 1, upholstery: 'leather-aniline', colorFabric: '#6b3f26', timber: 'walnut', seam: 'topstitch', puff: 0.3 },
  [`${LANGS.architectural}, sled bar stool`]: { seatKind: 'saddle', h: 0.76, seatD: 0.36, back: 'none', base: 'sled', footRing: 1, upholstery: 'leather-saddle', colorFabric: '#8a5a36', metal: 'blackened-steel', seam: 'topstitch', puff: 0.1 },
  [`${LANGS.playful}, soft stool`]: { seatKind: 'bucket', h: 0.64, seatD: 0.42, back: 'none', base: 'tripod', footRing: 1, upholstery: 'velvet', colorFabric: '#d9613a', metal: 'aged-brass', puff: 1, soft: 0.8, seam: 'piping' },
};
export default familyOf({ id: 'furniture-designer-bar-stool', label: 'Designer bar and counter stools', tags: ['bar stool', 'counter stool', 'kitchen stool', 'stool', 'island stool', 'swivel stool', 'saddle stool', 'kitchen', 'bar', 'designer', 'luxury'], note: 'A designer bar or counter stool: padded, saddle, bucket or timber seat, optional low or tall wrapped back, four-leg, tripod, swivel or sled base, foot ring.', slot: 'bar-stool', schema, build, presets: P });
