// Designer chairs: Design language only, no product is copied.
import { shell, standAt, shadeHex, sgnpow, col, Part, FP, T, TAU, lerp, clamp, num, int, en, rngOf, hash32, softBox, leanX, poseMap, bendX, then, leg, cube, plinth, tubePath, cube as box, dlod, familyOf, gUph, gFrame, LANGS } from './kit.js';

const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];

// ---------------------------------------------------------------- lounge chair and armchair
const lounge = (o = {}) => ({
  frame: en(o.frame ?? 'tube', ['tube', 'timber', 'plinth', 'shell'], 'frame: tubular metal, timber, a plinth block, or a swivel shell'),
  seatKind: en(o.seatKind ?? 'cushion', ['cushion', 'sling'], 'seat and back: cushions or a leather sling'),
  seatW: num(o.seatW ?? 0.72, 0.5, 1.0, 'seat width', { unit: 'm', vary: 0.25 }), depth: num(o.depth ?? 0.86, 0.6, 1.05, 'seat depth', { unit: 'm', vary: 0.25 }),
  seatH: num(o.seatH ?? 0.38, 0.28, 0.48, 'seat height', { unit: 'm', vary: 0.2 }), seatT: num(o.seatT ?? 0.15, 0.04, 0.3, 'seat cushion thickness', { unit: 'm', vary: 0.3 }),
  backH: num(o.backH ?? 0.42, 0.2, 0.9, 'back height above the seat', { unit: 'm', vary: 0.3 }), backT: num(o.backT ?? 0.14, 0.03, 0.3, 'back cushion thickness', { unit: 'm', vary: 0.3 }), backTilt: num(o.backTilt ?? 22, 4, 40, 'back lean', { unit: 'deg', vary: 0.3 }),
  wrap: num(o.wrap ?? 0, 0, 1, 'how far the back wraps around the sitter', { vary: 0.3 }),
  arm: en(o.arm ?? 'none', ['none', 'pad', 'tube', 'block'], 'arms'), armRound: num(o.armRound ?? 0, 0, 1, 'how round the upholstered arms are: 0 tailored, 1 a full roll', { vary: 0.3 }), armH: num(o.armH ?? 0.2, 0.08, 0.32, 'arm height above the seat', { unit: 'm', vary: 0.3 }),
  legKind: en(o.legKind ?? 'peg', ['peg', 'taper', 'square', 'bronze-peg', 'hairpin', 'cone'], 'foot type for the timber and plinth frames'), baseH: num(o.baseH ?? 0.12, 0.03, 0.25, 'height of the base', { unit: 'm', vary: 0.3 }),
  footstool: int(o.footstool ?? 0, 0, 1, 'a matching footstool', { vary: 0 }), cushion: int(o.cushion ?? 1, 0, 3, 'scatter cushions', { vary: 0.4 }),
});
function buildLounge(p, lod) {
  const b = new Part(), L = dlod(lod, p.boost ?? 1.8), rng = rngOf(hash32('dlounge', p.seed)), w = p.seatW, d = p.depth, top = p.seatH, seam = L.fine ? p.seam : 'none', sling = p.seatKind === 'sling';
  const e1 = lerp(0.2, 0.6, p.puff), e2 = lerp(0.3, 0.6, p.puff), ang = p.backTilt * Math.PI / 180, seatT = sling ? 0.035 : p.seatT, seatPart = sling ? FP.leather : FP.fabric, base = p.baseH, rail = top - seatT - 0.01;
  const frameW = w + 0.04;
  // ---- frame
  if (p.frame === 'tube') for (const s of [-1, 1]) {
    const x = s * (w / 2 + 0.012), f = d / 2 - 0.04, r0 = -d / 2 + 0.02;
    tubePath(b, { pts: [[x, 0.012, f], [x, 0.012, r0 + 0.08], [x, rail * 0.55, r0 + 0.02], [x, rail, r0 + 0.01], [x, rail + 0.02, f * 0.3], [x, rail, f]], r: 0.0115, sides: L.tube, part: FP.metal, sub: 5 });
    tubePath(b, { pts: [[x, rail, r0 + 0.01], [x - s * 0.01, top + p.backH * 0.55 * Math.cos(ang) * 0.9, r0 - Math.sin(ang) * p.backH * 0.55]], r: 0.0105, sides: L.tube, part: FP.metal, sub: 2 });
  }
  if (p.frame === 'tube') tubePath(b, { pts: [[-w / 2 - 0.012, 0.012, d / 2 - 0.04], [w / 2 + 0.012, 0.012, d / 2 - 0.04]], r: 0.0115, sides: L.tube, part: FP.metal, sub: 1 });
  if (p.frame === 'timber') {
    for (const sx of [-1, 1]) { leg(b, { kind: p.legKind === 'hairpin' ? 'peg' : p.legKind, x: sx * (w / 2 - 0.03), z: d / 2 - 0.06, h: rail, r: 0.026, part: FP.wood, cap: FP.accent, lean: [sx * 0.02, 0.02], L }); leg(b, { kind: p.legKind === 'hairpin' ? 'peg' : p.legKind, x: sx * (w / 2 - 0.03), z: -d / 2 + 0.06, h: rail + p.backH * 0.5, r: 0.026, part: FP.wood, cap: FP.accent, lean: [sx * 0.02, -0.14], L }); cube(b, { a: [sx * (w / 2 + 0.01) - 0.016, rail - 0.045, -d / 2 + 0.04], c: [sx * (w / 2 + 0.01) + 0.016, rail + 0.02, d / 2 - 0.03], part: FP.wood, round: 0.008 }); }
    cube(b, { a: [-w / 2, rail - 0.02, -d / 2 + 0.03], c: [w / 2, rail + 0.02, -d / 2 + 0.06], part: FP.wood });
  }
  if (p.frame === 'plinth' || p.frame === 'shell') {
    const dw = w + 0.04;
    if (p.frame === 'plinth') { plinth(b, { w: dw, d, h: base + 0.03, inset: 0.05 }); softBox(b, { c: [0, (base + rail) / 2 + 0.01, 0], s: [dw - 0.01, rail - base, d - 0.02], e1: 0.2, e2: 0.22, part: FP.fabric, L }); }
    else {
      b.revolve({ prof: [[0, 0], [0, 0.26], [0.014, 0.28], [0.03, 0.12], [base + 0.02, 0.07], [base + 0.04, 0]], axis: 'y', seg: L.cyl, part: FP.metal, shade: 0.5, crease: 0.9, out: [0, 0.02, 0] });
      softBox(b, { c: [0, base + 0.09, 0], s: [w * 0.9, 0.16, d * 0.82], e1: 0.4, e2: 0.9, part: FP.fabric, L, seam: 'none' });
    }
  }
  // ---- seat and back
  const sc = [0, top - seatT / 2, 0.01];
  softBox(b, { c: sc, s: [w - 0.01, seatT, d - 0.03], e1: sling ? 0.3 : e1, e2: sling ? 0.3 : e2, part: seatPart, L, seam: sling ? 'none' : seam, crown: sling ? 0 : 0.012 + 0.025 * p.puff, sag: sling ? 0.05 : 0.005 + 0.03 * p.soft, dish: sling, wrinkle: (sling ? 0.012 : 0.008) * p.wrinkle * 2, wseed: 3, level: 0.84 });
  const bz = -d / 2 + 0.04, R = p.wrap > 0.02 ? lerp(1.6, 0.42, p.wrap) : 0, bm = then(R ? bendX(R) : (q) => q, leanX(-ang, top - 0.02, bz));
  const dip = p.frame === 'shell' ? 0.16 : 0;
  softBox(b, { c: [0, 0, 0], s: [w + (p.frame === 'shell' ? 0.1 : 0), p.backT, p.backH + 0.02 + dip], e1: sling ? 0.3 : lerp(0.3, 0.62, p.puff), e2: sling ? 0.3 : lerp(0.3, 0.6, p.puff), part: seatPart, L, seam: sling ? 'none' : seam, crown: sling ? 0 : 0.02 * p.puff + 0.01, sag: 0, wrinkle: 0.009 * p.wrinkle * 2, wseed: 9, map: then(standAt([0, top + p.backH / 2 - dip / 2, bz + p.backT / 2]), bm), level: 0.84 });
  // ---- arms
  if (p.arm !== 'none') for (const s of [-1, 1]) {
    const x = s * (w / 2 + (p.arm === 'block' ? 0.07 : 0.01)), ah = top + p.armH;
    if (p.arm === 'block') { const ar = p.armRound ?? 0, aw = 0.14 + 0.04 * ar; softBox(b, { c: [x + s * 0.02 * ar, (base + ah) / 2 * 0.98 + 0.03, 0], s: [aw, ah - base, d - 0.02], e1: lerp(0.3, 0.75, ar), e2: lerp(0.35, 0.62, ar), part: FP.fabric, L, seam, crown: 0.012 * ar, wrinkle: 0.006 * p.wrinkle * ar, wseed: 5 + (s > 0 ? 1 : 0), level: 0.8 }); }
    else if (p.arm === 'pad') { cube(b, { a: [x - 0.015, rail, d / 2 - 0.09], c: [x + 0.015, ah, d / 2 - 0.06], part: p.frame === 'tube' ? FP.metal : FP.wood }); softBox(b, { c: [x, ah + 0.012, 0.04], s: [0.075, 0.035, d * 0.55], e1: 0.5, e2: 0.5, part: FP.leather, L }); }
    else tubePath(b, { pts: [[x, rail, d / 2 - 0.09], [x, ah, d / 2 - 0.09], [x, ah, -d / 2 + 0.06], [x, rail + 0.1, -d / 2 + 0.01]], r: 0.011, sides: L.tube, part: FP.metal, sub: 4 });
  }
  if (p.cushion) for (let k = 0; k < p.cushion; k++) { const sz = 0.36 + 0.06 * rng(), c = [(k - (p.cushion - 1) / 2) * 0.22 + (rng() - 0.5) * 0.05, top + sz * 0.38, bz + p.backT + sz * 0.22]; softBox(b, { c, s: [sz, sz * 0.85, 0.13], e1: 0.7, e2: 0.45, part: FP.fabric2, L, seam: seam === 'none' ? 'none' : 'piping', pr: 0.005, crown: 0.02, wrinkle: 0.01 * p.wrinkle, wseed: 30 + k, map: poseMap(c, (rng() - 0.5) * 0.7, -0.5, (rng() - 0.5) * 0.4), level: 0.8 }); }
  if (p.footstool) b.at(T.move(0, 0, d / 2 + 0.5), () => {
    const fh = Math.max(0.28, top - 0.06);
    if (p.frame === 'tube') for (const sx of [-1, 1]) tubePath(b, { pts: [[sx * 0.24, 0.012, 0.2], [sx * 0.24, 0.012, -0.2], [sx * 0.24, fh - 0.1, -0.2], [sx * 0.24, fh - 0.1, 0.2]], r: 0.0115, sides: L.tube, part: FP.metal, sub: 4 });
    else for (const sx of [-1, 1]) for (const sz of [-1, 1]) leg(b, { kind: p.legKind === 'hairpin' ? 'peg' : p.legKind, x: sx * 0.24, z: sz * 0.2, h: fh * 0.45, r: 0.026, part: FP.wood, cap: FP.accent, L });
    softBox(b, { c: [0, fh * 0.65, 0], s: [0.6, fh * 0.6, 0.5], e1: e1, e2: e2, part: seatPart, L, seam, crown: 0.02, sag: 0.01 * p.soft, wseed: 55, level: 0.85 });
  });
  b.socket('seat', [0, top, 0]).socket('front', [0, 0, d / 2]);
  return b.finish();
}
const loungeSchema = (o) => ({ ...lounge(o), ...gUph(o), ...gFrame(o), seed: int(1, 0, 9999, 'which way the cushions lean', { vary: 0 }) });

export const LOUNGE = {
  [`${LANGS.milanese}, low lounge chair`]: { frame: 'plinth', seatW: 0.86, depth: 0.92, seatH: 0.36, seatT: 0.24, backH: 0.38, backT: 0.24, backTilt: 16, arm: 'none', baseH: 0.07, puff: 0.85, soft: 0.7, wrinkle: 0.5, upholstery: 'boucle', colorFabric: '#dad1c1', colorAccent: '#a8927a', seam: 'flat-fell', cushion: 1 },
  [`${LANGS.timber}, lounge chair`]: { frame: 'timber', seatW: 0.68, depth: 0.82, seatH: 0.4, seatT: 0.13, backH: 0.38, backT: 0.12, backTilt: 20, arm: 'pad', armH: 0.2, legKind: 'bronze-peg', puff: 0.3, soft: 0.3, wrinkle: 0.2, upholstery: 'wool', colorFabric: '#8a7a5c', timber: 'walnut', seam: 'piping', cushion: 1 },
  [`${LANGS.architectural}, sling lounge chair`]: { frame: 'tube', seatKind: 'sling', seatW: 0.7, depth: 0.88, seatH: 0.36, backH: 0.42, backTilt: 26, arm: 'tube', armH: 0.2, upholstery: 'leather-saddle', colorLeather: '#7a4a2e', colorFabric: '#7a4a2e', metal: 'blackened-steel', seam: 'none', cushion: 0 },
  [`${LANGS.playful}, shell lounge chair`]: { frame: 'shell', seatW: 0.86, depth: 0.82, seatH: 0.38, seatT: 0.2, backH: 0.5, backT: 0.2, backTilt: 20, wrap: 0.9, arm: 'none', baseH: 0.1, puff: 1, soft: 0.8, wrinkle: 0.4, upholstery: 'velvet', colorFabric: '#d9613a', metal: 'aged-brass', seam: 'piping', cushion: 0, footstool: 1 },
};
export const ARMCHAIR = {
  [`${LANGS.milanese}, deep armchair`]: { frame: 'plinth', seatW: 0.78, depth: 0.88, seatH: 0.4, seatT: 0.22, backH: 0.46, backT: 0.2, backTilt: 14, arm: 'block', armH: 0.16, baseH: 0.07, puff: 0.7, soft: 0.6, upholstery: 'linen', colorFabric: '#c4bba9', seam: 'topstitch', cushion: 1 },
  [`${LANGS.timber}, club armchair`]: { frame: 'timber', seatW: 0.68, depth: 0.84, seatH: 0.43, seatT: 0.16, backH: 0.42, backT: 0.18, backTilt: 12, arm: 'block', armH: 0.2, armRound: 0.85, legKind: 'bronze-peg', baseH: 0.12, puff: 0.6, soft: 0.45, wrinkle: 0.35, upholstery: 'velvet', colorFabric: '#7a4024', timber: 'walnut', seam: 'piping', cushion: 1, colorAccent: '#c9b79c' },
  'Walnut and bronze, leather club armchair': { frame: 'timber', seatW: 0.72, depth: 0.82, seatH: 0.44, seatT: 0.14, backH: 0.46, backT: 0.14, backTilt: 12, arm: 'block', armH: 0.2, legKind: 'bronze-peg', baseH: 0.14, puff: 0.25, soft: 0.25, wrinkle: 0.2, upholstery: 'leather-aniline', colorFabric: '#6b3f26', timber: 'walnut', seam: 'topstitch', cushion: 0 },
  [`${LANGS.architectural}, tubular armchair`]: { frame: 'tube', seatKind: 'sling', seatW: 0.7, depth: 0.78, seatH: 0.44, backH: 0.4, backTilt: 14, arm: 'tube', armH: 0.22, upholstery: 'leather-smooth', colorLeather: '#2e2a27', colorFabric: '#2e2a27', metal: 'chrome', seam: 'none', cushion: 0 },
  [`${LANGS.playful}, round armchair`]: { frame: 'shell', seatW: 0.8, depth: 0.78, seatH: 0.4, seatT: 0.2, backH: 0.5, backT: 0.22, wrap: 1, baseH: 0.12, puff: 1, soft: 0.8, upholstery: 'boucle', colorFabric: '#e9e2d4', metal: 'brushed-steel', seam: 'none', cushion: 0 },
};
const SL = (o) => ({ ...o });
export const loungeFamily = familyOf({ id: 'furniture-designer-lounge-chair', label: 'Designer lounge chairs', tags: ['lounge chair', 'lounger', 'low chair', 'sling', 'shell', 'chair', 'seating', 'living room', 'designer', 'luxury', 'leather', 'boucle', 'swivel', 'footstool'], note: 'A designer lounge chair: tubular, timber, plinth or swivel-shell frame, cushion or leather sling, optional footstool.', slot: 'lounge-chair', schema: loungeSchema({}), build: buildLounge, presets: SL(LOUNGE) });
export const armchairFamily = familyOf({ id: 'furniture-designer-armchair', label: 'Designer armchairs', tags: ['armchair', 'club chair', 'easy chair', 'chair', 'seating', 'living room', 'designer', 'luxury', 'leather', 'upholstered', 'tub chair'], note: 'A designer armchair: upright and armed, with timber, plinth, tubular or shell frames and tailored or soft upholstery.', slot: 'armchair', schema: loungeSchema({ seatH: 0.42, seatT: 0.17, backH: 0.46, backTilt: 14, arm: 'block', depth: 0.82, seatW: 0.74 }), build: buildLounge, presets: SL(ARMCHAIR) });

// ---------------------------------------------------------------- dining chair
const diningSchema = {
  backKind: en('curve', ['curve', 'slat', 'ladder', 'tub', 'framed', 'shell'], 'back: a wrapped upholstered curve, slats, a ladder, a tub, a framed pad, or an upholstered shell that sweeps down into the arms'),
  seatW: num(0.47, 0.4, 0.6, 'seat width', { unit: 'm', vary: 0.2 }), depth: num(0.5, 0.4, 0.62, 'seat depth', { unit: 'm', vary: 0.2 }), seatH: num(0.46, 0.4, 0.52, 'seat height', { unit: 'm', vary: 0.15 }),
  backH: num(0.44, 0.25, 0.65, 'back height above the seat', { unit: 'm', vary: 0.25 }), backTilt: num(9, 0, 18, 'back lean', { unit: 'deg', vary: 0.3 }), wrap: num(0.6, 0, 1, 'how far the back wraps', { vary: 0.3 }),
  arms: int(0, 0, 1, 'arms (a carver)', { vary: 0 }), armH: num(0.17, 0.05, 0.3, 'shell: arm height above the seat', { unit: 'm', vary: 0.25 }), shellT: num(0.055, 0.03, 0.1, 'shell: wall thickness', { unit: 'm', vary: 0.2 }), legKind: en('taper', ['taper', 'peg', 'square', 'bronze-peg', 'sled'], 'legs: tapered, round, square, bronze-capped or a metal sled'), legR: num(0.021, 0.012, 0.04, 'leg thickness', { unit: 'm', vary: 0.2 }), legFoot: num(0.5, 0.3, 1, 'leg taper: the foot as a share of the top', { vary: 0.2 }), splay: num(0.03, 0, 0.1, 'how far the legs splay out at the foot (no rails)', { unit: 'm', vary: 0.3 }), rails: int(1, 0, 1, 'seat rails between the legs', { vary: 0 }),
  padded: int(1, 0, 1, 'upholstered seat pad', { vary: 0 }), seatPad: num(0.05, 0.02, 0.1, 'seat pad thickness', { unit: 'm', vary: 0.3 }),
  ...gUph({ upholstery: 'wool', puff: 0.4, soft: 0.3, wrinkle: 0.2 }), ...gFrame(), seed: int(1, 0, 9999, 'variation seed', { vary: 0 }),
};
function buildDining(p, lod) {
  const b = new Part(), L = dlod(lod, 2.6), w = p.seatW, d = p.depth, top = p.seatH, seam = L.fine ? p.seam : 'none', ang = p.backTilt * Math.PI / 180, e1 = lerp(0.25, 0.6, p.puff), e2 = lerp(0.3, 0.6, p.puff), pad = p.padded ? p.seatPad : 0.025, rail = top - pad - 0.008;
  const part = p.padded ? FP.fabric : FP.wood, bz = -d / 2 + 0.03;
  // ---- legs and rails
  const front = d / 2 - 0.035, rear = -d / 2 + 0.035, lx = w / 2 - 0.03;
  if (p.legKind === 'sled') for (const s of [-1, 1]) tubePath(b, { pts: [[s * lx, 0.01, front + 0.04], [s * lx, 0.01, rear - 0.02], [s * lx, rail * 0.5, rear], [s * lx, rail, rear + 0.01], [s * lx, rail, front]], r: 0.0095, sides: L.tube, part: FP.metal, sub: 5 });
  else {
    if (p.rails) {
      for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) leg(b, { kind: p.legKind, x: sx * lx, z: sz > 0 ? front : rear, h: rail, r: p.legR, part: FP.wood, cap: FP.accent, lean: [sx * 0.012, sz > 0 ? 0.01 : -0.035], L, foot: p.legFoot });
      for (const sx of [-1, 1]) cube(b, { a: [sx * lx - 0.012, rail - 0.05, rear], c: [sx * lx + 0.012, rail, front], part: FP.railz, round: 0.006 });
      cube(b, { a: [-lx, rail - 0.05, rear - 0.01], c: [lx, rail, rear + 0.012], part: FP.railx, round: 0.006 });
      cube(b, { a: [-lx, rail - 0.05, front - 0.012], c: [lx, rail, front + 0.01], part: FP.railx, round: 0.006 });
    } else {
      /* no rails, the legs sit in under the seat and splay out to the floor (a shell chair's slim tapered legs); a soft pan under the seat takes them */
      const ins = Math.min(0.06, w * 0.12), sp = p.splay;
      for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) { const tx = sx * (lx - ins), tz = sz > 0 ? front - ins : rear + ins, ox = sx * sp, oz = sz * sp * (sz > 0 ? 1 : 1.4);
        leg(b, { kind: p.legKind, x: tx + ox, z: tz + oz, h: rail + 0.012, r: p.legR, part: FP.wood, cap: FP.accent, lean: [-ox, -oz], L, foot: p.legFoot }); }
      cube(b, { a: [-lx + ins * 0.5, rail - 0.02, rear + ins * 0.5], c: [lx - ins * 0.5, rail + 0.012, front - ins * 0.5], part: p.backKind === 'shell' && p.padded ? FP.fabric : FP.wood, round: 0.012 });
    }
  }
  // ---- seat
  softBox(b, { c: [0, top - pad / 2, 0.005], s: [w, pad, d], e1: p.padded ? e1 : 0.3, e2: 0.32, part, L, seam: p.padded ? seam : 'none', crown: p.padded ? 0.008 + 0.012 * p.puff : 0, sag: 0.004 * p.soft, wrinkle: 0.004 * p.wrinkle * 2, wseed: 2, level: 0.8 });
  // ---- back
  const rl = (x) => leanX(-ang, top, bz)([x[0], x[1], x[2]]), bh = p.backH;
  const post = (sx) => tubePath(b, { pts: [[sx * lx, rail, rear + 0.02], [sx * lx * 0.98, top + bh * 0.5, rear - Math.sin(ang) * bh * 0.5], [sx * lx * 0.97, top + bh, rear - Math.sin(ang) * bh]], r: p.legKind === 'sled' ? 0.009 : p.legR * 0.8, sides: L.tube, part: p.legKind === 'sled' ? FP.metal : FP.wood, sub: 3 });
  if (p.backKind === 'shell') {
    const t = p.shellT;
    shell(b, { y0: top - pad, ax: w / 2 + t * 0.3, az: d / 2 + t * 0.15, cz: 0.005, reach: lerp(1.9, 2.55, p.wrap), backH: p.backH + pad, armH: p.armH + pad, t, tilt: ang + 0.06, puff: p.puff, part: p.padded ? FP.fabric : FP.wood, seam, L, base: -0.035 });
  } else if (p.backKind === 'curve' || p.backKind === 'tub') {
    const R = lerp(1.2, 0.36, p.wrap), tall = p.backKind === 'tub' ? bh + 0.12 : bh * 0.75;
    softBox(b, { c: [0, top + (p.backKind === 'tub' ? tall / 2 - 0.04 : bh * 0.62), bz + 0.03], s: [w + 0.02, tall, 0.06], e1: 0.35, e2: 0.4, part: p.padded ? FP.fabric : FP.wood, L, seam, crown: 0.01, wrinkle: 0.005 * p.wrinkle, wseed: 6, map: then(bendX(R), leanX(-ang, top, bz)), level: 0.82 });
  } else if (p.backKind === 'framed') {
    post(-1); post(1); cube(b, { a: [-lx, top + bh - 0.03, rear - Math.sin(ang) * bh - 0.014], c: [lx, top + bh, rear - Math.sin(ang) * bh + 0.014], part: FP.wood, round: 0.008 });
    softBox(b, { c: [0, top + bh * 0.55, bz + 0.02], s: [w - 0.1, bh * 0.62, 0.05], e1: 0.4, e2: 0.45, part: FP.fabric, L, seam, crown: 0.012, wrinkle: 0.004 * p.wrinkle, wseed: 8, map: leanX(-ang, top, bz), level: 0.82 });
  } else {
    post(-1); post(1);
    const n = p.backKind === 'slat' ? 5 : 3;
    for (let k = 0; k < n; k++) {
      if (p.backKind === 'slat') { const x = lerp(-lx * 0.7, lx * 0.7, k / (n - 1)); cube(b, { a: [x - 0.012, top + 0.05, bz - 0.006], c: [x + 0.012, top + bh - 0.02, bz + 0.006], part: FP.wood, round: 0.005 }); }
      else { const y = top + 0.12 + (bh - 0.14) * k / (n - 1); cube(b, { a: [-lx, y - 0.02, bz - Math.sin(ang) * (y - top) - 0.01], c: [lx, y + 0.02, bz - Math.sin(ang) * (y - top) + 0.01], part: FP.wood, round: 0.006 }); }
    }
    if (p.backKind === 'slat') cube(b, { a: [-lx, top + bh - 0.05, rear - Math.sin(ang) * bh - 0.012], c: [lx, top + bh, rear - Math.sin(ang) * bh + 0.012], part: FP.wood, round: 0.007 });
  }
  if (p.arms) for (const s of [-1, 1]) { tubePath(b, { pts: [[s * (lx + 0.005), top, front - 0.02], [s * (lx + 0.005), top + 0.2, front - 0.02], [s * (lx + 0.005), top + 0.22, rear + 0.04]], r: 0.014, sides: L.tube, part: p.legKind === 'sled' ? FP.metal : FP.wood, sub: 3 }); }
  void rl;
  b.socket('seat', [0, top, 0]).socket('front', [0, 0, d / 2]);
  return b.finish();
}
export const DINING = {
  [`${LANGS.milanese}, soft dining chair`]: { backKind: 'tub', seatW: 0.54, depth: 0.54, seatH: 0.46, backH: 0.4, wrap: 0.9, legKind: 'peg', seatPad: 0.08, upholstery: 'boucle', colorFabric: '#dcd3c4', metal: 'blackened-steel', puff: 0.8, soft: 0.6, seam: 'flat-fell' },
  [`${LANGS.timber}, dining chair`]: { backKind: 'shell', seatW: 0.5, depth: 0.5, seatH: 0.46, backH: 0.34, armH: 0.16, wrap: 0.75, backTilt: 8, shellT: 0.055, legKind: 'taper', legR: 0.017, legFoot: 0.55, splay: 0.045, rails: 0, seatPad: 0.07, timber: 'oak', colorWood: '#a8743f', upholstery: 'boucle', colorFabric: '#d8ccb6', seam: 'none', puff: 0.6, soft: 0.45, wrinkle: 0.25 },
  'Walnut and bronze, slat dining chair': { backKind: 'slat', seatW: 0.46, depth: 0.48, seatH: 0.46, backH: 0.45, legKind: 'bronze-peg', seatPad: 0.04, timber: 'walnut', upholstery: 'leather-aniline', colorFabric: '#6b3f26', seam: 'topstitch', puff: 0.2, soft: 0.2 },
  [`${LANGS.architectural}, sled dining chair`]: { backKind: 'curve', seatW: 0.46, depth: 0.5, seatH: 0.46, backH: 0.42, wrap: 0.5, legKind: 'sled', seatPad: 0.035, upholstery: 'leather-smooth', colorFabric: '#2d2a27', metal: 'brushed-steel', seam: 'topstitch', puff: 0.15, soft: 0.1 },
  [`${LANGS.playful}, round dining chair`]: { backKind: 'tub', seatW: 0.52, depth: 0.52, seatH: 0.45, backH: 0.34, wrap: 1, legKind: 'taper', seatPad: 0.07, timber: 'ash', upholstery: 'velvet', colorFabric: '#2f7a6b', puff: 0.9, soft: 0.6, seam: 'piping', arms: 1 },
};
export const diningFamily = familyOf({ id: 'furniture-designer-dining-chair', label: 'Designer dining chairs', tags: ['dining chair', 'chair', 'side chair', 'carver', 'kitchen chair', 'dining room', 'designer', 'luxury', 'leather', 'upholstered', 'timber'], note: 'A designer dining chair: tapered, bronze-capped or sled legs, a wrapped, slatted, laddered, tub or framed back, an upholstered seat pad.', slot: 'dining-chair', schema: diningSchema, build: buildDining, presets: DINING });

const taskSchema = {
  baseKind: en('star', ['star', 'pedestal', 'cantilever'], 'base: five-star on casters, four-star pedestal, or a cantilever sled'),
  backKind: en('mesh', ['mesh', 'upholstered', 'high-leather', 'low-bolster'], 'back: tensioned mesh, upholstered, a high executive leather back, a low bolster'),
  armKind: en('loop', ['none', 'pad', 'loop'], 'arms'), head: int(0, 0, 1, 'headrest', { vary: 0 }),
  seatW: num(0.5, 0.42, 0.62, 'seat width', { unit: 'm', vary: 0.15 }), depth: num(0.48, 0.4, 0.56, 'seat depth', { unit: 'm', vary: 0.15 }), seatH: num(0.47, 0.4, 0.56, 'seat height', { unit: 'm', vary: 0.1 }),
  backH: num(0.5, 0.3, 0.9, 'back height above the seat', { unit: 'm', vary: 0.25 }), backTilt: num(8, 0, 20, 'back lean', { unit: 'deg', vary: 0.3 }), spin: num(0.3, -1, 1, 'swivel (radians)', { vary: 0.4 }),
  ...gUph({ upholstery: 'wool', puff: 0.3, soft: 0.3, wrinkle: 0.1 }), ...gFrame({ metal: 'brushed-steel' }), colorMesh: col('#2c2f33', 'mesh or back colour'), seed: int(1, 0, 9999, 'variation seed', { vary: 0 }),
};
function buildTask(p, lod) {
  const b = new Part(), L = dlod(lod, 2.4), w = p.seatW, d = p.depth, top = p.seatH, seam = L.fine ? p.seam : 'none', ang = p.backTilt * Math.PI / 180, e1 = lerp(0.3, 0.6, p.puff), spin = p.spin, cs = Math.cos(spin), sn = Math.sin(spin);
  const seatT = 0.07, under = top - seatT - 0.04;
  b.at(T.rotY(spin), () => {
    if (p.baseKind === 'cantilever') {
      for (const s of [-1, 1]) tubePath(b, { pts: [[s * (w / 2 - 0.02), 0.012, d / 2 - 0.03], [s * (w / 2 - 0.02), 0.012, -d / 2 + 0.12], [s * (w / 2 - 0.02), under * 0.5, -d / 2 + 0.07], [s * (w / 2 - 0.02), under, -d / 2 + 0.06]], r: 0.0105, sides: L.tube, part: FP.metal, sub: 5 });
      tubePath(b, { pts: [[-(w / 2 - 0.02), under, -d / 2 + 0.06], [w / 2 - 0.02, under, -d / 2 + 0.06]], r: 0.0105, sides: L.tube, part: FP.metal, sub: 1 });
    } else {
      const n = p.baseKind === 'star' ? 5 : 4, hub = under - 0.2 - (p.baseKind === 'star' ? 0 : 0), rr = p.baseKind === 'star' ? 0.33 : 0.3;
      b.revolve({ prof: [[0.06, 0], [0.06, 0.03], [hub, 0.026], [under - 0.02, 0.03], [under, 0.05], [under, 0]], axis: 'y', seg: L.cyl >> 1, part: FP.metal, shade: 0.5, crease: 0.7, out: [0, 0.1, 0] });
      b.revolve({ prof: [[hub, 0], [hub, 0.05], [hub + 0.03, 0.055], [hub + 0.03, 0]], axis: 'y', seg: L.cyl >> 1, part: FP.metal, shade: 0.5, crease: 0.6, out: [0, hub + 0.1, 0] });
      for (let k = 0; k < n; k++) {
        const a = TAU * k / n + 0.3, ex = Math.cos(a) * rr, ez = Math.sin(a) * rr;
        tubePath(b, { pts: [[0, hub + 0.012, 0], [ex * 0.5, hub - 0.002, ez * 0.5], [ex, 0.058, ez]], r: p.baseKind === 'star' ? 0.017 : 0.014, sides: L.tube, part: FP.metal, sub: 3 });
        b.at(T.move(ex, 0, ez), () => { b.revolve({ prof: [[0.012, 0], [0.012, 0.024], [0.05, 0.02], [0.056, 0.01], [0.056, 0]], axis: 'y', seg: Math.max(6, L.cyl >> 2), part: FP.frame, shade: 0.4, crease: 0.7, out: [0, 0.03, 0] }); });
      }
    }
    // ---- seat
    softBox(b, { c: [0, top - seatT / 2, 0.01], s: [w, seatT, d], e1, e2: 0.38, part: FP.fabric, L, seam, crown: 0.01, sag: 0.008 * p.soft + 0.004, wrinkle: 0.004 * p.wrinkle, wseed: 4, level: 0.8 });
    b.box({ c: [0, top - seatT - 0.012, 0], s: [w * 0.6, 0.025, d * 0.6], round: 0.01, seg: 1, part: FP.metal, shade: 0.4 });
    // ---- back: a stem from the seat rear, then the back
    const bz = -d / 2 - 0.02, by = top - 0.01, bh = p.backH, back = (c, s, part, ex = {}) => softBox(b, { c, s, e1: 0.3, e2: 0.3, part, L, seam: part === FP.fabric ? seam : 'none', map: leanX(-ang, by, bz), level: 0.84, ...ex });
    tubePath(b, { pts: [[0, top - seatT - 0.01, -d / 2 + 0.07], [0, top + 0.06, bz - 0.01], [0, by + bh * 0.35, bz - Math.sin(ang) * bh * 0.35 - 0.012]], r: 0.016, sides: L.tube, part: FP.metal, sub: 3 });
    if (p.backKind === 'mesh') {
      const frame = [], hw = w * 0.46, y0 = by + 0.14, y1 = by + bh, N = 24;
      for (let k = 0; k <= N; k++) { const a = TAU * (k % N) / N; frame.push(leanX(-ang, by, bz)([hw * sgnpow(Math.cos(a), 0.6), (y0 + y1) / 2 + (y1 - y0) / 2 * sgnpow(Math.sin(a), 0.6) * 0.98, bz])); }
      tubePath(b, { pts: frame, r: 0.012, sides: Math.max(4, L.tube - 2), part: FP.metal, sub: 1 });
      softBox(b, { c: [0, (y0 + y1) / 2, bz], s: [hw * 2, y1 - y0, 0.014], e1: 0.4, e2: 0.6, part: FP.fabric2, L, map: leanX(-ang, by, bz), level: 0.8, wrinkle: 0 });
    } else if (p.backKind === 'upholstered' || p.backKind === 'low-bolster') {
      const hh = p.backKind === 'low-bolster' ? 0.22 : bh * 0.82; back([0, by + 0.12 + hh / 2, bz - 0.01], [w * 0.92, hh, 0.07], FP.fabric, { e1: lerp(0.25, 0.55, p.puff), crown: 0.012, wseed: 12, wrinkle: 0.004 * p.wrinkle, e2: 0.4 });
    } else {
      back([0, by + bh * 0.5 + 0.04, bz - 0.01], [w * 0.96, bh + 0.1, 0.1], FP.fabric, { e1: 0.5, e2: 0.45, crown: 0.02, wseed: 14, wrinkle: 0.01 * p.wrinkle });
      for (const t of [0.35, 0.62]) b.at(T.chain(T.move(0, by + bh * t + 0.04, bz + 0.045)), () => b.box({ c: [0, 0, 0], s: [w * 0.9, 0.004, 0.004], round: 0.001, seg: 1, part: FP.cord, shade: 0.4 }));
    }
    if (p.head) back([0, by + bh + 0.14, bz - 0.01], [0.28, 0.16, 0.06], FP.fabric, { e1: 0.6, e2: 0.6, wseed: 17 });
    // ---- arms
    if (p.armKind !== 'none') for (const s of [-1, 1]) {
      const ax = s * (w / 2 + 0.02), ay = top + 0.2;
      tubePath(b, { pts: [[ax - s * 0.03, top - seatT - 0.015, 0.0], [ax, top - 0.02, 0.0], [ax, ay - 0.03, 0.0]], r: 0.0105, sides: L.tube, part: FP.metal, sub: 3 });
      if (p.armKind === 'loop') tubePath(b, { pts: [[ax, ay - 0.03, 0.06], [ax, ay, 0.04], [ax, ay, -0.12], [ax, ay - 0.03, -0.17]], r: 0.009, sides: L.tube, part: FP.metal, sub: 3 });
      softBox(b, { c: [ax, ay + 0.005, -0.02], s: [0.07, 0.03, 0.24], e1: 0.5, e2: 0.5, part: FP.leather, L });
    }
  });
  void cs; void sn;
  b.socket('seat', [0, top, 0]).socket('front', [0, 0, d / 2]);
  return b.finish();
}
export const TASK = {
  [`${LANGS.milanese}, soft task chair`]: { baseKind: 'star', backKind: 'upholstered', armKind: 'none', seatW: 0.52, seatH: 0.46, backH: 0.42, upholstery: 'boucle', colorFabric: '#cfc6b6', metal: 'blackened-steel', puff: 0.7, soft: 0.6, seam: 'flat-fell' },
  [`${LANGS.timber}, executive chair`]: { baseKind: 'pedestal', backKind: 'high-leather', armKind: 'pad', head: 1, seatW: 0.56, depth: 0.52, backH: 0.68, backTilt: 10, upholstery: 'leather-aniline', colorFabric: '#5e3a24', colorLeather: '#5e3a24', metal: 'aged-brass', seam: 'topstitch', puff: 0.5 },
  [`${LANGS.architectural}, mesh task chair`]: { baseKind: 'star', backKind: 'mesh', armKind: 'loop', seatW: 0.5, backH: 0.55, upholstery: 'wool', colorFabric: '#2c2f33', colorAccent: '#394047', metal: 'brushed-steel', seam: 'none', puff: 0.1 },
  [`${LANGS.playful}, bolster task chair`]: { baseKind: 'cantilever', backKind: 'low-bolster', armKind: 'none', seatW: 0.5, upholstery: 'velvet', colorFabric: '#3b7ea1', metal: 'chrome', puff: 0.9, soft: 0.6, seam: 'piping' },
};
export const taskFamily = familyOf({ id: 'furniture-designer-task-chair', label: 'Designer task chairs', tags: ['office chair', 'task chair', 'desk chair', 'swivel chair', 'executive chair', 'meeting chair', 'mesh', 'office', 'ergonomic', 'designer', 'luxury'], note: 'An office task or executive chair: five-star, pedestal or cantilever base, mesh, upholstered or high leather back, arms and headrest.', slot: 'office-chair', schema: taskSchema, build: buildTask, presets: TASK, materials: (p) => { const r = (rolesOf0(p)); r.fabric2 = { id: 'wool', overrides: { color: p.colorMesh, color2: shadeHex(p.colorMesh, 0.85), color3: shadeHex(p.colorMesh, 1.15), kind: 'weave', scale: 9, bump: 0.2, rough: 0.8, amount: 0.3 } }; return r; } });
import { rolesOf as rolesOf0 } from './kit.js';
