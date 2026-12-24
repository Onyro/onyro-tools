// Designer modular sofa system: seat, corner, chaise and ottoman modules in a layout, with arm and back profiles, loose cushions, a deck and a base. Real sizes in metres.
// Design language only: the four presets are named by feel, no product is copied.
import { Part, FP, T, TAU, lerp, clamp, num, int, en, rngOf, hash32, softBox, leanX, poseMap, standAt, then, leg, cube, plinth, dlod, familyOf, gUph, gFrame, LANGS } from './kit.js';

export const schema = {
  layout: en('straight', ['straight', 'chaise-right', 'chaise-left', 'corner-L', 'lounge-U'], 'module layout'),
  seats: int(3, 1, 6, 'seat modules in the main run', { vary: 0.3 }), seats2: int(2, 0, 4, 'seat modules in a return run (corner and U layouts)', { vary: 0.3 }),
  seatW: num(0.9, 0.62, 1.3, 'width of a seat module', { unit: 'm', vary: 0.25 }), depth: num(1.0, 0.8, 1.3, 'seat depth', { unit: 'm', vary: 0.25 }), chaiseD: num(1.6, 1.3, 2.0, 'chaise length', { unit: 'm', vary: 0.2 }),
  seatH: num(0.4, 0.28, 0.48, 'seat height (top of the cushion)', { unit: 'm', vary: 0.2 }), seatT: num(0.2, 0.1, 0.3, 'seat cushion thickness', { unit: 'm', vary: 0.3 }),
  backH: num(0.42, 0.16, 0.7, 'back height above the seat', { unit: 'm', vary: 0.3 }), backT: num(0.2, 0.1, 0.32, 'back cushion thickness', { unit: 'm', vary: 0.3 }), backTilt: num(12, 0, 24, 'back lean', { unit: 'deg', vary: 0.3 }),
  back: en('loose', ['loose', 'tight', 'tufted', 'low-bolster', 'none'], 'back: loose cushions, a tight upholstered back, a button-tufted back, a low bolster'),
  arm: en('slim', ['slim', 'block', 'rolled', 'pad', 'none'], 'arm profile'), armW: num(0.16, 0.08, 0.36, 'arm thickness', { unit: 'm', vary: 0.3 }), armH: num(0.2, 0.06, 0.34, 'arm height above the seat', { unit: 'm', vary: 0.3 }),
  base: en('plinth', ['plinth', 'slim-metal', 'bronze-peg', 'taper-timber', 'floating'], 'base'), baseH: num(0.09, 0.04, 0.22, 'height of the base', { unit: 'm', vary: 0.3 }),
  scatter: int(3, 0, 8, 'scatter cushions', { vary: 0.5 }), ottoman: int(0, 0, 2, 'free ottomans in front', { vary: 0 }),
  ...gUph({ upholstery: 'linen' }), ...gFrame(), seed: int(1, 0, 9999, 'which way the cushions lean', { vary: 0 }),
};

/** the placement list of a layout: modules { type, x, z, rot, w, d, armL, armR, backs } in metres (rot about Y) */
export function layoutOf(p) {
  const w = p.seatW, D = p.depth, n = p.seats, m = p.seats2, mods = [];
  const run = (x0, z0, rot, count, aL, aR, dx, dz) => { for (let k = 0; k < count; k++) mods.push({ type: 'seat', x: x0 + dx * (k + 0.5) * w, z: z0 + dz * (k + 0.5) * w, rot, w, d: D, armL: aL && k === 0, armR: aR && k === count - 1, backs: [0] }); };
  switch (p.layout) {
    case 'chaise-right': case 'chaise-left': {
      const s = p.layout === 'chaise-right' ? 1 : -1, W = (n + 1) * w;
      for (let k = 0; k < n; k++) mods.push({ type: 'seat', x: -W / 2 + (s > 0 ? 0 : w) + (k + 0.5) * w, z: 0, rot: 0, w, d: D, armL: s > 0 && k === 0, armR: s < 0 && k === n - 1, backs: [0] });
      mods.push({ type: 'chaise', x: s > 0 ? W / 2 - w / 2 : -W / 2 + w / 2, z: (p.chaiseD - D) / 2, rot: 0, w, d: p.chaiseD, armL: false, armR: false, backs: [0] });
      if (s < 0) mods[mods.length - 1].armL = false;
      mods[0].armL = s > 0 ? true : mods[0].armL;
      if (s < 0) { mods[n - 1].armR = true; mods[0].armL = false; }
      break;
    }
    case 'corner-L': {
      const W = n * w + D, x0 = -W / 2;
      run(x0, 0, 0, n, true, false, 1, 0);
      mods.push({ type: 'corner', x: x0 + n * w + D / 2, z: 0, rot: 0, w: D, d: D, armL: false, armR: false, backs: [0, -Math.PI / 2] });
      for (let k = 0; k < m; k++) mods.push({ type: 'seat', x: x0 + n * w + D / 2, z: D / 2 + (k + 0.5) * w, rot: -Math.PI / 2, w, d: D, armL: false, armR: k === m - 1, backs: [0] });
      break;
    }
    case 'lounge-U': {
      const W = n * w, x0 = -W / 2;
      run(x0, 0, 0, n, false, false, 1, 0);
      mods.push({ type: 'corner', x: x0 - D / 2, z: 0, rot: 0, w: D, d: D, armL: false, armR: false, backs: [0, Math.PI / 2] });
      mods.push({ type: 'corner', x: x0 + W + D / 2, z: 0, rot: 0, w: D, d: D, armL: false, armR: false, backs: [0, -Math.PI / 2] });
      for (let k = 0; k < Math.max(1, m); k++) {
        mods.push({ type: 'seat', x: x0 + W + D / 2, z: D / 2 + (k + 0.5) * w, rot: -Math.PI / 2, w, d: D, armL: false, armR: k === Math.max(1, m) - 1, backs: [0] });
        mods.push({ type: 'seat', x: x0 - D / 2, z: D / 2 + (k + 0.5) * w, rot: Math.PI / 2, w, d: D, armL: k === Math.max(1, m) - 1, armR: false, backs: [0] });
      }
      break;
    }
    default: run(-n * w / 2, 0, 0, n, true, true, 1, 0);
  }
  return mods;
}

/** the bounding size of a layout: { w, d, h } */
export function shape(p) {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const m of layoutOf(p)) { const c = Math.abs(Math.cos(m.rot)) > 0.5, hw = (c ? m.w : m.d) / 2 + (m.armL || m.armR ? p.armW : 0), hd = (c ? m.d : m.w) / 2; x0 = Math.min(x0, m.x - hw); x1 = Math.max(x1, m.x + hw); const zc = m.z + (m.type === 'chaise' ? 0 : 0); z0 = Math.min(z0, zc - hd); z1 = Math.max(z1, zc + hd); }
  return { w: x1 - x0, d: z1 - z0, h: p.seatH + p.backH };
}

function drawModule(b, p, L, rng, m) {
  const { w, d } = m, base = p.baseH, deckH = p.base === 'floating' ? 0.12 : 0.1, seatT = p.seatT, top = p.seatH, deckTop = Math.min(top - 0.05, base + deckH), cushT = top - deckTop, gap = 0.006;
  const e1 = lerp(0.2, 0.55, p.puff), e2 = lerp(0.34, 0.6, p.puff), seam = L.fine ? p.seam : 'none', arm = m.type === 'corner' ? 'none' : p.arm;
  const aw = arm === 'none' ? 0 : p.armW, innerW = w - 0 * aw;
  // ---- deck and base
  if (p.base === 'plinth') plinth(b, { w: w + (m.armL ? aw : 0) + (m.armR ? aw : 0), d, h: base + 0.02, inset: 0.05, part: FP.frame, cz: 0 });
  const deckW = w + (m.armL ? aw : 0) + (m.armR ? aw : 0), dx0 = ((m.armR ? aw : 0) - (m.armL ? aw : 0)) / 2;
  softBox(b, { c: [dx0, (base + deckTop) / 2 + 0.005, 0], s: [deckW - 0.01, deckTop - base - 0.01, d - 0.02], e1: lerp(0.2, 0.3, p.puff), e2: lerp(0.22, 0.32, p.puff), part: FP.fabric, L, seam: 'none', crease: 0.9 });
  const lgs = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  if (p.base === 'slim-metal') for (const [sx, sz] of lgs) leg(b, { kind: 'square', x: dx0 + sx * (deckW / 2 - 0.07), z: sz * (d / 2 - 0.07), h: base, r: 0.014, part: FP.metal, L });
  if (p.base === 'bronze-peg') for (const [sx, sz] of lgs) leg(b, { kind: 'bronze-peg', x: dx0 + sx * (deckW / 2 - 0.08), z: sz * (d / 2 - 0.08), h: base, r: 0.026, part: FP.wood, cap: FP.accent, L });
  if (p.base === 'taper-timber') for (const [sx, sz] of lgs) leg(b, { kind: 'taper', x: dx0 + sx * (deckW / 2 - 0.09), z: sz * (d / 2 - 0.09), h: base, r: 0.032, part: FP.wood, lean: [sx * 0.012, sz * 0.012], L });
  // ---- seat cushion(s)
  const backD = p.back === 'none' ? 0 : p.backT, seatD = d - 0.02 - (m.type === 'corner' ? 0 : 0);
  const sp = { s: [innerW - gap, cushT, seatD - backD * 0.35], e1, e2, L, seam, wseed: 1 + Math.floor(rng() * 90), crown: 0.012 + 0.03 * p.puff, sag: 0.006 + 0.032 * p.soft, wrinkle: 0.01 * p.wrinkle * 2.2, level: 0.86 };
  softBox(b, { ...sp, c: [0, deckTop + cushT / 2, backD * 0.17], part: FP.fabric });
  // ---- arms
  for (const [on, sgn] of [[m.armL, -1], [m.armR, 1]]) if (on && arm !== 'none') {
    const ah = arm === 'pad' ? top + p.armH * 0.4 : top + p.armH, ax = sgn * (w / 2 + aw / 2), y0 = base + 0.01, hh = ah - y0;
    const eA = arm === 'rolled' ? [0.85, 0.85] : arm === 'slim' ? [0.2, 0.3] : [0.28, 0.4];
    softBox(b, { c: [ax, y0 + hh / 2, 0], s: [aw, hh, d - 0.01], e1: eA[0], e2: eA[1], L, seam: arm === 'slim' ? 'none' : seam, part: FP.fabric, crown: 0.006, wseed: 5, wrinkle: 0.003 * p.wrinkle, level: 0.8 });
  }
  // ---- back(s)
  const backFor = (width, rot) => b.at(T.rotY(rot), () => {
    const bh = p.backH, ang = p.backTilt * Math.PI / 180, z0 = -(m.type === 'corner' ? d : d) / 2;
    if (p.back === 'none') return;
    const frameH = top - deckTop + bh * 0.5;
    softBox(b, { c: [0, deckTop + frameH / 2, z0 + 0.05], s: [width - 0.01, frameH, 0.1], e1: lerp(0.2, 0.36, p.puff), e2: lerp(0.25, 0.4, p.puff), L, part: FP.fabric, seam: 'none' });
    if (p.back === 'tight' || p.back === 'tufted') {
      const tf = p.back === 'tufted' ? { nx: Math.max(3, Math.round(width / 0.2)), nz: 3, depth: 0.016 + 0.014 * p.puff, diamond: true } : null;
      softBox(b, { c: [0, 0, 0], s: [width - 0.012, p.backT, bh + 0.04], e1: lerp(0.3, 0.6, p.puff), e2: lerp(0.3, 0.55, p.puff), L, seam, part: FP.fabric, crown: 0.02 * p.puff + 0.012, wrinkle: 0.006 * p.wrinkle, wseed: 11, tuft: tf, map: then(standAt([0, top + bh / 2 - 0.02, z0 + p.backT / 2 + 0.02]), leanX(-ang, top, z0 + p.backT / 2)), level: 0.85 });
    } else if (p.back === 'low-bolster') {
      b.at(T.chain(T.move(0, top + 0.1, z0 + 0.12)), () => softBox(b, { c: [0, 0, 0], s: [width - 0.02, 0.2, 0.22], e1: 0.85, e2: 0.9, L, seam: 'none', part: FP.fabric, crown: 0.0 }));
    } else {
      const k = width > 1.15 ? 2 : 1, cw = (width - 0.012) / k;
      for (let q = 0; q < k; q++) softBox(b, { c: [0, 0, 0], s: [cw - 0.006, p.backT, bh + 0.02], e1: lerp(0.28, 0.6, p.puff), e2: lerp(0.34, 0.6, p.puff), L, seam, part: FP.fabric, crown: 0.03 * p.puff + 0.01, sag: 0, wrinkle: 0.008 * p.wrinkle, wseed: 20 + q, map: then(standAt([-width / 2 + 0.006 + cw * (q + 0.5), top + bh / 2 - 0.01, z0 + p.backT / 2 + 0.02 + 0.015 * rng()]), leanX(-ang - 0.03 * (rng() - 0.5), top, z0 + p.backT / 2)), level: 0.84 });
    }
  });
  for (const rot of m.backs) backFor(rot === 0 ? w : d - p.backT * 0.6, rot);
  return { top, deckTop };
}

export function build(p, lod = 0) {
  const b = new Part(), L = dlod(lod), rng = rngOf(hash32('dsofa', p.seed)), mods = layoutOf(p);
  b.set({ part: FP.fabric, shade: 0.5 });
  for (const m of mods) {
    if (lod >= 2 && m.type === 'seat' && false) continue;
    b.at(T.chain(T.move(m.x, 0, m.z), T.rotY(m.rot)), () => {
      const mm = m.type === 'chaise' ? { ...m } : m;
      if (m.type === 'chaise') b.at(T.move(0, 0, 0), () => drawModule(b, p, L, rng, mm)); else drawModule(b, p, L, rng, mm);
    });
  }
  // ---- scatter cushions on the first modules, leaning on the back
  const sm = mods.filter((m) => m.type === 'seat' || m.type === 'chaise');
  for (let k = 0; k < p.scatter && sm.length; k++) {
    const m = sm[(k * 2 + (k >> 1)) % sm.length], sz = 0.42 + 0.1 * rng(), side = k % 2 ? 1 : -1, ang = -0.5 + 0.2 * (rng() - 0.5), lx = side * (m.w / 2 - sz * 0.42) + (rng() - 0.5) * 0.06, lz = -m.d / 2 + p.backT + sz * 0.2 + (m.type === 'chaise' ? 0 : 0);
    b.at(T.chain(T.move(m.x, 0, m.z), T.rotY(m.rot)), () => softBox(b, { c: [lx, p.seatH + sz * 0.42, lz], s: [sz, sz, 0.15 + 0.03 * p.puff], e1: 0.75, e2: 0.45, L, part: k % 2 ? FP.fabric2 : FP.fabric, seam: p.seam === 'none' ? 'none' : 'piping', pr: 0.005, crown: 0.02, wrinkle: 0.012 * p.wrinkle, wseed: 40 + k, map: poseMap([lx, p.seatH + sz * 0.42, lz], (rng() - 0.5) * 0.9, ang, (rng() - 0.5) * 0.5), level: 0.8 }));
  }
  // ---- ottomans
  for (let k = 0; k < p.ottoman; k++) {
    const S = shape(p), ox = (k - (p.ottoman - 1) / 2) * 1.0, oz = S.d / 2 + 0.7, h = p.seatH, wd = 0.8;
    b.at(T.move(ox, 0, oz), () => {
      if (p.base === 'slim-metal') for (const sx of [-1, 1]) for (const sz of [-1, 1]) leg(b, { kind: 'square', x: sx * 0.32, z: sz * 0.32, h: p.baseH, r: 0.014, part: FP.metal, L });
      else if (p.base !== 'plinth' && p.base !== 'floating') for (const sx of [-1, 1]) for (const sz of [-1, 1]) leg(b, { kind: p.base === 'bronze-peg' ? 'bronze-peg' : 'taper', x: sx * 0.32, z: sz * 0.32, h: p.baseH, r: 0.03, part: FP.wood, cap: FP.accent, L });
      else plinth(b, { w: wd, d: wd, h: p.baseH + 0.02, inset: 0.06, part: FP.frame });
      softBox(b, { c: [0, p.baseH + (h - p.baseH) / 2, 0], s: [wd, h - p.baseH, wd], e1: lerp(0.25, 0.55, p.puff), e2: lerp(0.3, 0.6, p.puff), L, seam: L.fine ? p.seam : 'none', part: FP.fabric, crown: 0.02, sag: 0.01 * p.soft, wrinkle: 0.006 * p.wrinkle, wseed: 77 + k, level: 0.86 });
    });
  }
  b.socket('seat', [0, p.seatH, 0]).socket('front', [0, 0, p.depth / 2]);
  return b.finish();
}

const U = (o) => o;
export const PRESETS = {
  [`${LANGS.milanese}, modular lounge`]: U({ layout: 'corner-L', seats: 3, seats2: 2, seatW: 0.95, depth: 1.08, seatH: 0.38, seatT: 0.26, backH: 0.4, backT: 0.26, backTilt: 14, back: 'loose', arm: 'none', base: 'slim-metal', baseH: 0.1, scatter: 4, puff: 0.8, soft: 0.7, wrinkle: 0.5, upholstery: 'boucle', colorFabric: '#d9d0c0', colorAccent: '#a8927a', seam: 'flat-fell', metal: 'blackened-steel', ottoman: 1 }),
  [`${LANGS.timber}, tailored sofa`]: U({ layout: 'straight', seats: 3, seatW: 0.8, depth: 0.95, seatH: 0.45, seatT: 0.17, backH: 0.4, backT: 0.17, backTilt: 8, back: 'tight', arm: 'block', armW: 0.2, armH: 0.16, base: 'bronze-peg', baseH: 0.14, scatter: 2, puff: 0.3, soft: 0.25, wrinkle: 0.2, upholstery: 'wool', colorFabric: '#6b6f5a', colorAccent: '#b79f6b', seam: 'piping', timber: 'walnut', accentMetal: 'aged-brass' }),
  [`${LANGS.architectural}, leather sofa`]: U({ layout: 'chaise-right', seats: 2, seatW: 0.95, depth: 1.0, chaiseD: 1.7, seatH: 0.4, seatT: 0.15, backH: 0.38, backT: 0.14, backTilt: 8, back: 'tight', arm: 'slim', armW: 0.12, armH: 0.1, base: 'slim-metal', baseH: 0.16, scatter: 1, puff: 0.15, soft: 0.2, wrinkle: 0.15, upholstery: 'leather-saddle', colorFabric: '#8a5a36', colorAccent: '#2d2a27', seam: 'topstitch', metal: 'blackened-steel' }),
  [`${LANGS.playful}, soft sofa`]: U({ layout: 'straight', seats: 3, seatW: 0.85, depth: 1.05, seatH: 0.36, seatT: 0.28, backH: 0.34, backT: 0.3, backTilt: 18, back: 'low-bolster', arm: 'rolled', armW: 0.3, armH: 0.22, base: 'floating', baseH: 0.05, scatter: 5, puff: 1, soft: 0.8, wrinkle: 0.45, upholstery: 'velvet', colorFabric: '#c05a3c', colorAccent: '#e8b94a', seam: 'piping' }),
  [`${LANGS.timber}, tufted sofa`]: U({ layout: 'straight', seats: 2, seatW: 0.95, depth: 0.95, seatH: 0.44, seatT: 0.16, backH: 0.48, backT: 0.18, backTilt: 8, back: 'tufted', arm: 'rolled', armW: 0.2, armH: 0.22, base: 'bronze-peg', baseH: 0.14, scatter: 2, puff: 0.5, soft: 0.3, wrinkle: 0.2, upholstery: 'velvet', colorFabric: '#4d5f4a', colorAccent: '#b79f6b', seam: 'piping', timber: 'walnut', accentMetal: 'aged-brass' }),
  [`${LANGS.milanese}, sectional island`]: U({ layout: 'lounge-U', seats: 2, seats2: 1, seatW: 0.95, depth: 1.05, seatH: 0.38, seatT: 0.25, backH: 0.38, backT: 0.24, back: 'loose', arm: 'none', base: 'plinth', baseH: 0.08, scatter: 5, puff: 0.7, soft: 0.65, upholstery: 'linen', colorFabric: '#bfb7a6', colorAccent: '#7d6f5d', seam: 'topstitch' }),
};
export default familyOf({ id: 'furniture-designer-sofa', label: 'Designer sofas', tags: ['sofa', 'couch', 'sectional', 'modular', 'chaise', 'corner sofa', 'living room', 'lounge', 'upholstered', 'cushions', 'designer', 'luxury', 'boucle', 'leather', 'low', 'deep', 'loose cushions'], note: 'A modular designer sofa system: seat, corner, chaise and ottoman modules with arm and back profiles, loose cushions, piping and seams as geometry, baked wrinkles.', slot: 'sofa', schema, build, presets: PRESETS, shape });
