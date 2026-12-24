// Crystals: clustered hexagonal prisms with pointed tips on edges and upward faces of any surface. Flat-shaded facets, one merged mesh, the 'crystal' look of flora.js
// (a glow that rises to the tip, a hue that slides with the view angle).
import { mulberry, hashSeed, clamp } from '../util.js';
import { Builder, V3, frameOf, validateParams, GROWTH_TIERS, WHERE_SCHEMA } from './kit.js';
import { weightFn } from './skin.js';
import { whereSpec } from './kit.js';
import { createSolid } from './flora.js';
import { builtGrowth } from './coral.js';

const whereDefaults = (o) => Object.fromEntries(Object.entries(WHERE_SCHEMA).map(([k, d]) => [k, { ...d, default: o[k] ?? d.default }]));
export const crystalSchema = {
  density:   { type: 'number', default: 2.2, min: 0.05, max: 20, unit: '/m2', desc: 'clusters per square metre where the weight is 1', group: 'shape' },
  size:      { type: 'number', default: 0.6, min: 0.03, max: 3, unit: 'm', desc: 'length of the longest crystal in a cluster', group: 'shape', vary: 0.5 },
  sizeVar:   { type: 'number', default: 0.6, min: 0, max: 1, desc: 'how much lengths differ', group: 'shape' },
  count:     { type: 'integer', default: 5, min: 1, max: 14, desc: 'crystals per cluster', group: 'shape' },
  spread:    { type: 'number', default: 0.65, min: 0, max: 1.4, unit: 'rad', desc: 'how far crystals lean away from the surface normal', group: 'shape' },
  slender:   { type: 'number', default: 0.17, min: 0.05, max: 0.5, desc: 'radius relative to length', group: 'shape' },
  tip:       { type: 'number', default: 0.3, min: 0, max: 0.7, desc: 'share of the length that is the pointed tip', group: 'shape' },
  spacing:   { type: 'number', default: 0.28, min: 0.04, max: 1.5, unit: 'm', desc: 'closest two clusters may be', group: 'shape' },
  sides:     { type: 'integer', default: 6, min: 4, max: 8, desc: 'facets', group: 'shape', vary: 0 },
  colorBase: { type: 'color', default: '#1c3a66', desc: 'colour at the root', group: 'colour' },
  colorMid:  { type: 'color', default: '#6ab0ff', desc: 'colour in the middle', group: 'colour' },
  colorTip:  { type: 'color', default: '#e6f6ff', desc: 'colour at the tip', group: 'colour' },
  glow:      { type: 'number', default: 0.9, min: 0, max: 4, desc: 'inner glow toward the tips', group: 'colour' },
  glowColor: { type: 'color', default: '#8ad0ff', desc: 'colour of the glow', group: 'colour' },
  rim:       { type: 'number', default: 0.5, min: 0, max: 2, desc: 'edge light', group: 'colour' },
  tint:      { type: 'number', default: 0.5, min: 0, max: 1, desc: 'cluster-to-cluster colour variation', group: 'colour' },
  ...whereDefaults({ atEdge: 0.9, atUp: 0.35, atCrevice: 0.25, atWall: 0.08, atGround: 0.15, atBase: 0, atSky: 0.2 }),
};
export const crystalPresets = {
  crystals:  {},
  amethyst:  { colorBase: '#2a1060', colorMid: '#9a5af0', colorTip: '#f0dcff', glowColor: '#c890ff', glow: 1.2 },
  quartz:    { colorBase: '#6a6a70', colorMid: '#d8d8e0', colorTip: '#ffffff', glowColor: '#fff4e0', glow: 0.3, tint: 0.2, size: 0.4 },
  emerald:   { colorBase: '#04301e', colorMid: '#20b070', colorTip: '#c8ffe0', glowColor: '#60ffb0', glow: 1.0 },
  ember:     { colorBase: '#4a0a08', colorMid: '#f05020', colorTip: '#ffe0a0', glowColor: '#ff8030', glow: 2.2, tint: 0.4 },
  iceSpikes: { colorBase: '#2a6aa8', colorMid: '#78d0ff', colorTip: '#f0fcff', glowColor: '#7ad8ff', glow: 1.4, count: 4, tip: 0.5, slender: 0.12, size: 1.0, spread: 0.55, atEdge: 1, atUp: 0.55, density: 1.4, spacing: 0.5 },
};
const STRUCT = ['density', 'size', 'sizeVar', 'count', 'spread', 'slender', 'tip', 'spacing', 'sides', 'atBase', 'atUp', 'atCrevice', 'atSky', 'atEdge', 'atWall', 'atDown', 'atGround', 'atDrip', 'gateSky', 'minHeight', 'maxHeight'];

export function createCrystals(env, skin, params, o = {}) {
  const { THREE } = env, tier = GROWTH_TIERS[o.tier ?? 'desktop']; let P = validateParams(crystalSchema, params);
  const g = builtGrowth(env, 'crystals', () => {
    const S = skin.sample({ density: P.density * tier.q, weight: weightFn(whereSpec(P)), minDist: P.spacing, seed: o.seed ?? 1, salt: 81, cap: Math.round(700 * tier.cap), objectFilter: o.objectFilter ?? null }), rng = mulberry(hashSeed('crystal', o.seed ?? 1)), B = new Builder({ gpiv: 3, gm: 4, gcol: 3 }), sides = Math.max(4, P.sides - (tier.q < 0.5 ? 2 : 0));
    for (let i = 0; i < S.count; i++) {
      const n = [S.nrm[i * 3], S.nrm[i * 3 + 1], S.nrm[i * 3 + 2]], c0 = [S.pos[i * 3], S.pos[i * 3 + 1], S.pos[i * 3 + 2]], [f1, f2] = frameOf(n), seed = rng(), hue = rng(), tint = [1 + 0.25 * (hue - 0.5), 1 - 0.1 * hue, 1 + 0.3 * (0.5 - hue)];
      const nc = Math.max(1, Math.round(P.count * (0.6 + 0.8 * rng()))), big = 0.8 + 0.7 * S.cue[i * 4 + 2] + 0.3 * S.cue[i * 4 + 1];
      for (let k = 0; k < nc; k++) {
        const lead = k === 0, a = rng() * 6.283, lean = lead ? P.spread * 0.3 * rng() : P.spread * (0.4 + 0.8 * rng()), dir = V3.nrm(V3.add(V3.mul(n, Math.cos(lean)), V3.mul(V3.add(V3.mul(f1, Math.cos(a)), V3.mul(f2, Math.sin(a))), Math.sin(lean)))), L = P.size * big * (lead ? 1 : 0.35 + 0.55 * rng()) * (1 - P.sizeVar * 0.5 + P.sizeVar * rng() * 0.5), r = Math.max(0.006, L * P.slender * (0.7 + 0.5 * rng()));
        const off = lead ? [0, 0, 0] : V3.add(V3.mul(f1, (rng() - 0.5) * P.size * 0.35), V3.mul(f2, (rng() - 0.5) * P.size * 0.35)), base = V3.add(V3.add(c0, off), V3.mul(n, -0.015)), [t1, t2] = frameOf(dir), twist = rng() * 1.05, shoulder = V3.add(base, V3.mul(dir, L * (1 - P.tip)));
        const ph = rng(), apex = V3.add(base, V3.mul(dir, L)), ringB = [], ringT = [];
        for (let m = 0; m < sides; m++) { const ang = twist + m / sides * 6.283; const d = V3.add(V3.mul(t1, Math.cos(ang)), V3.mul(t2, Math.sin(ang))); ringB.push(V3.add(base, V3.mul(d, r))); ringT.push(V3.add(shoulder, V3.mul(d, r * 0.98))); }
        const gm = (gt) => [gt, ph, seed, 0], extra = (gt) => ({ gpiv: base, gm: gm(gt), gcol: tint });
        for (let m = 0; m < sides; m++) {   // flat facets: each face has its own vertices and normal
          const m2 = (m + 1) % sides, nrm = V3.nrm(V3.cross(V3.sub(ringB[m2], ringB[m]), V3.sub(ringT[m], ringB[m]))), flip = V3.dot(nrm, V3.sub(ringB[m], base)) < 0 ? V3.mul(nrm, -1) : nrm;
          const a0 = B.vertex(ringB[m], flip, extra(0)), a1 = B.vertex(ringB[m2], flip, extra(0)), a2 = B.vertex(ringT[m2], flip, extra(1 - P.tip)), a3 = B.vertex(ringT[m], flip, extra(1 - P.tip)); B.quad(a0, a1, a2, a3);
          if (P.tip > 0.01) { const tn = V3.nrm(V3.cross(V3.sub(ringT[m2], ringT[m]), V3.sub(apex, ringT[m]))), tf = V3.dot(tn, V3.sub(ringT[m], base)) < 0 ? V3.mul(tn, -1) : tn; const b0 = B.vertex(ringT[m], tf, extra(1 - P.tip)), b1 = B.vertex(ringT[m2], tf, extra(1 - P.tip)), b2 = B.vertex(apex, tf, extra(1)); B.tri(b0, b1, b2); }
        }
      }
    }
    const geo = B.toGeometry(THREE), sd = createSolid(env, geo, 'crystal', { ...P, span: 1, sway: 0, flutter: 0 }, { doubleSided: true });
    return { list: [sd], tris: geo.index.count / 3, stats: { clusters: S.count } };
  }, o);
  g.setParams = (patch) => { const Pn = validateParams(crystalSchema, { ...P, ...patch }), s = STRUCT.some((k) => P[k] !== Pn[k]); P = Pn; g.params = P; if (s) g.rebuild(); else g.setCommon(Pn); };
  g.params = P; return g;
}
