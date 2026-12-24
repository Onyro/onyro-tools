// Recipe 1: grass / fibres. One verlet strand per blade over the proxy's surface (roots scattered with their own space so blades never share a spot, optionally clustered into tufts), and SEVERAL ways to extrude the same kind of line, mixed per instance: blade (flat, tapering, cupped) reed (round tube) ribbon (wide, twisting, wind-facing) hook (a blade whose tip curls over) fork (a stalk that splits into two thinner ones: child strands riding the parent) seed (a thin stalk with a swollen head) wire (very thin, very curly) Each instance varies in thickness, height, droop and colour. Fusing: nearby fine strands can be pulled into bundles and networks (fuseRadius > 0), with a swelling where they join. Wind = the shared gust field; the base of a blade is stiff, the tip loose.
import { TAU, v3 } from './util.js';
/** sRGB hex a to b at t (the rim between the tip and the middle colour) */
const mixHex = (a, b, t) => { const p = (h) => [1, 3, 5].map((i) => parseInt(String(h).slice(i, i + 2), 16)), A = p(a), B = p(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
import { scatter2D, surfaceSamples, fitProxy } from './scatter.js';

export const schema = {
  density:   { type: 'number', default: 700, min: 20, max: 4000, unit: '/m2', desc: 'blades per square metre of the proxy surface' },
  height:    { type: 'number', default: 0.38, min: 0.03, max: 3, unit: 'm', desc: 'mean blade height' },
  cover:     { type: 'string', default: 'top', enum: ['top', 'all'], desc: 'where blades grow: the upward faces, or the whole surface (fur on a ball)' },
  heightVar: { type: 'number', default: 0.45, min: 0, max: 1, desc: 'relative spread of heights' },
  width:     { type: 'number', default: 0.011, min: 0.002, max: 0.08, unit: 'm', desc: 'half-width of a blade at its base' },
  widthVar:  { type: 'number', default: 0.35, min: 0, max: 0.9, desc: 'relative spread of thickness between instances' },
  lean:      { type: 'number', default: 0.35, min: 0, max: 1.4, unit: 'rad', desc: 'how far blades lean from the surface normal at the base' },
  curl:      { type: 'number', default: 0.7, min: 0, max: 2.5, unit: 'rad', desc: 'extra bend toward the tip' },
  droopVar:  { type: 'number', default: 0.5, min: 0, max: 1, desc: 'relative spread of the bend (some stand, some droop)' },
  clump:     { type: 'number', default: 0.55, min: 0, max: 1, desc: 'share of blades gathered into tufts (0 = even carpet)' },
  tufts:     { type: 'integer', default: 5, min: 1, max: 20, desc: 'tufts per proxy' },
  stiffness: { type: 'number', default: 0.05, min: 0.005, max: 0.3, desc: 'spring back to the rest shape (higher = stiffer)' },
  windGain:  { type: 'number', default: 1, min: 0, max: 3, desc: 'how much of the shared wind reaches the blades' },
  mixBlade:  { type: 'number', default: 0.5, min: 0, max: 1, desc: 'share drawn as flat blades' },
  mixReed:   { type: 'number', default: 0.1, min: 0, max: 1, desc: 'share drawn as thin round reeds' },
  mixRibbon: { type: 'number', default: 0.08, min: 0, max: 1, desc: 'share drawn as wide twisting ribbons' },
  mixHook:   { type: 'number', default: 0.12, min: 0, max: 1, desc: 'share of blades whose tip curls over into a hook' },
  mixFork:   { type: 'number', default: 0.07, min: 0, max: 1, desc: 'share of stalks that split into two thinner ones near the top' },
  mixSeed:   { type: 'number', default: 0.07, min: 0, max: 1, desc: 'share of thin stalks with a swollen seed head' },
  mixWire:   { type: 'number', default: 0.06, min: 0, max: 1, desc: 'share of very thin curly wires' },
  mixSquig:  { type: 'number', default: 0, min: 0, max: 1, desc: 'share of short squiggly lines bent by noise, some curling back to the ground (moss)' },
  fuseRadius:{ type: 'number', default: 0, min: 0, max: 0.4, unit: 'm', desc: 'fine strands closer than this may be pulled together into bundles and networks (0 = off)' },
  fuseProb:  { type: 'number', default: 0.3, min: 0, max: 1, desc: 'share of nearby pairs that fuse (seeded: the same pairs every frame)' },
  fuseStrength:{ type: 'number', default: 0.5, min: 0, max: 1, desc: 'how hard fused points pull together' },
  colorBase: { type: 'color', default: '#1d3a1e', desc: 'colour at the root' },
  colorMid:  { type: 'color', default: '#4f8a2c', desc: 'colour in the middle' },
  colorTip:  { type: 'color', default: '#c9d86a', desc: 'colour at the tip' },
  glow:      { type: 'number', default: 0, min: 0, max: 6, desc: 'emissive glow at the tips (0 = none)' },
  glowColor: { type: 'color', default: '#9dffd0', desc: 'colour of the tip glow' },
  rim:       { type: 'number', default: 0.25, min: 0, max: 2, desc: 'fresnel rim light' },
  glowStart: { type: 'number', default: 0.6, min: 0, max: 0.95, desc: 'where along the blade the tip glow starts (0 = from the root)' },
  translucency:{ type: 'number', default: 0, min: 0, max: 2, desc: 'light through thin strands: their own colour glows, more at grazing angles and toward the tip (fine hair, tendrils; 0 = opaque)' },
  tipEnd:    { type: 'integer', default: 0, min: 0, max: 1, desc: '1 = the tip colour only at the very ends (the middle colour runs most of the length: orange hair with golden tips); 0 = from mid-length' },
  streak:    { type: 'number', default: 0, min: 0, max: 1, desc: 'fine fibre streaks along every blade, so a wide one reads as a bundle of hairs (0 = none)' },
  wave:      { type: 'number', default: 0, min: 0, max: 1.6, unit: 'rad', desc: 'waves and curls along the length: each strand bends to and fro and round, more toward its tip (curly hair, wavy ribbons; 0 = none)' },
  waves:     { type: 'number', default: 2, min: 0.5, max: 5, desc: 'how many waves run along a strand (each strand a little more or less)' },
  rimMid:    { type: 'number', default: 0, min: 0, max: 1, desc: 'the rim light\'s colour: 0 the tip colour, 1 the middle colour (edges that glow in the strand\'s own saturated colour)' },
  minPx:     { type: 'number', default: 0, min: 0, max: 3, desc: 'far off, a strand is never drawn thinner than this many pixels, so a fine crown still reads from afar (0 = off)' },
};
export const meta = { id: 'grass', note: "Lines blown by the wind, swept as blades, reeds, hooks, forks, seed heads and wires; presets and fusing.", label: 'Grass', S: 5, hideProxy: false, proxyTint: '#241d17', tags: ['grass', 'meadow', 'reed', 'fibre', 'blades', 'hair', 'fur', 'moss'] };
/*
 * The recipe contract. What the grass promises the rest of the system:
 * reads / writes attributes by name; the pool's touch row counts as touched, pressure, heat and attention
 * knobs           'schema' = the schema above, every number with a min and a max
 * materials       role to a Library id or a root family (stone, plaster, timber, metal, foliage, water); the blades still take their colours from the knobs, so the checker lists this as promised
 * parts           sub-recipes it builds from (none; hosts dress it with other recipes)
 * size_m          [smallest, largest] longest side of one instance, in metres
 * detail          how each level is made: far card, low, mid, hero (null when there is none)
 */
export const contract = {
  format: 'recipe-contract/1',
  reads: ['touched', 'pressure', 'heat', 'attention', 'x_toward'],
  writes: [],
  knobs: 'schema',
  materials: { blade: 'foliage', seed: 'foliage' },
  parts: [],
  size_m: [0.03, 3],
  detail: { far: 'tiers-cards', low: 'cull', mid: 'tiers-baked', hero: 'build' },
};
const KINDS = ['Blade', 'Reed', 'Ribbon', 'Hook', 'Fork', 'Seed', 'Wire', 'Squig'];

export const PRESETS = {
  meadow:    { density: 800, height: 0.42, width: 0.011, mixBlade: 0.55, mixReed: 0.08, mixRibbon: 0.08, mixHook: 0.1, mixFork: 0.06, mixSeed: 0.08, mixWire: 0.05, fuseRadius: 0 },
  mossFur:   { density: 3000, height: 0.07, heightVar: 0.35, width: 0.0035, lean: 0.6, curl: 0.5, stiffness: 0.12, mixBlade: 0, mixReed: 0.25, mixRibbon: 0, mixHook: 0.2, mixFork: 0, mixSeed: 0, mixWire: 0.55, fuseRadius: 0.025, fuseProb: 0.25,
    colorBase: '#26301a', colorMid: '#5d7a2c', colorTip: '#b9d070', clump: 0.8, tufts: 12, cover: 'all' },
  alienWiry: { density: 450, height: 0.55, heightVar: 0.6, width: 0.006, curl: 1.5, droopVar: 0.8, mixBlade: 0, mixReed: 0.05, mixRibbon: 0.05, mixHook: 0.2, mixFork: 0.1, mixSeed: 0.2, mixWire: 0.4, fuseRadius: 0.14, fuseProb: 0.35, fuseStrength: 0.6,
    colorBase: '#1a1040', colorMid: '#5a3fd0', colorTip: '#7fffe0', glow: 2.2, glowColor: '#9ffff0', rim: 0.8 },
  moss:      { density: 2200, height: 0.045, heightVar: 0.5, width: 0.0045, widthVar: 0.4, lean: 0.5, curl: 0.8, droopVar: 0.8, stiffness: 0.2, windGain: 0.12, clump: 0.9, tufts: 14, mixBlade: 0, mixReed: 0, mixRibbon: 0.06, mixHook: 0, mixFork: 0, mixSeed: 0, mixWire: 0.1, mixSquig: 0.84,
    fuseRadius: 0.02, fuseProb: 0.3, colorBase: '#161d0c', colorMid: '#46571c', colorTip: '#a3b650', glow: 0, rim: 0.7, cover: 'top' },
  coralTurf: { density: 700, height: 0.2, heightVar: 0.5, width: 0.01, curl: 0.5, mixBlade: 0.05, mixReed: 0.2, mixRibbon: 0, mixHook: 0.05, mixFork: 0.5, mixSeed: 0.15, mixWire: 0.05, fuseRadius: 0.08, fuseProb: 0.3,
    colorBase: '#6a2030', colorMid: '#f0604a', colorTip: '#ffd0b0', glow: 0.8, glowColor: '#ffb090' },
};

/** Strands for one proxy. q = quality multiplier of the tier (density, 1 = desktop). */
export function build({ proxy, params: P, rng, S, q = 1, budget }) {
  const f = fitProxy(proxy), out = [], bladeR = Math.max(P.width * 1.3, 0.004), net = P.fuseRadius > 0 ? 1 : 0;
  const all = P.cover === 'all', area = f.kind === 'sphere' ? (all ? 4 : 2) * Math.PI * f.r * f.r : f.kind === 'box' ? (all ? 2 * (f.w * f.d + f.h * (f.w + f.d)) : f.w * f.d) : (all ? Math.PI * f.R * f.R + 2 * Math.PI * f.R * f.H : Math.PI * f.R * f.R);
  const n = Math.min(Math.round(P.density * q * area), 14000, budget ?? 14000);   // budget: this proxy's share of the tier's strand cap (createField), so a capped field is built once, not four times
  let pts;
  if ((f.kind === 'cylinder' || f.kind === 'box') && P.cover !== 'all') {
    const shape = f.kind === 'box' ? { type: 'rect', cx: f.center[0], cz: f.center[2], w: f.w, d: f.d } : { type: 'disc', cx: f.center[0], cz: f.center[2], r: f.R };
    pts = scatter2D({ shape, n, radius: () => bladeR * (0.7 + 0.6 * rng()), cluster: P.clump > 0 ? { count: P.tufts, spread: Math.min(f.R, 1) * 0.35, strength: P.clump } : null, seed: Math.floor(rng() * 1e9) })
      .map((p) => ({ p: [p.x, f.top, p.z], n: [0, 1, 0] }));
  } else pts = surfaceSamples(proxy, P.cover === 'all' ? 'all' : 'top', n, { radius: () => bladeR * (0.7 + 0.6 * rng()), maxRadius: bladeR * 1.3, seed: Math.floor(rng() * 1e9) });
  const w = KINDS.map((k) => Math.max(P['mix' + k], 0)), tot = w.reduce((a, b) => a + b, 0) || 1;
  const kindOf = (r) => { let a = r * tot; for (let i = 0; i < w.length; i++) { a -= w[i]; if (a < 0) return KINDS[i].toLowerCase(); } return 'blade'; };
  for (const s of pts) {
    const nrm = s.n, ref = Math.abs(nrm[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], t1 = v3.norm(v3.cross(nrm, ref)), t2 = v3.cross(nrm, t1), az = rng() * TAU, kind = kindOf(rng());
    const lean = [t1[0] * Math.cos(az) + t2[0] * Math.sin(az), t1[1] * Math.cos(az) + t2[1] * Math.sin(az), t1[2] * Math.cos(az) + t2[2] * Math.sin(az)];
    let L = P.height * (1 + (rng() * 2 - 1) * P.heightVar) * (0.75 + 0.5 * Math.pow(rng(), 2));
    if (kind === 'seed') L *= 1.25; if (kind === 'wire') L *= 0.8;
    const a0 = P.lean * (0.3 + rng() * 0.9) * (kind === 'wire' ? 1.4 : 1), curl = P.curl * (1 - P.droopVar + 2 * P.droopVar * rng()) * (kind === 'wire' ? 1.6 : kind === 'seed' ? 0.6 : 1), hook = kind === 'hook' ? 1.6 + rng() * 1.4 : 0;
    const Lp = kind === 'fork' ? L * 0.58 : L, rest = new Float32Array((S + 1) * 4), seg = Lp / S; let px = 0, py = 0, pz = 0, d = [0, 0, 0], sq = v3.norm(nrm);
    // waves: a bend to and fro in the strand's own plane and round out of it a quarter turn later, so it curls along its length like a loose spring; no rng drawn unless asked
    const wv = P.wave > 0 && kind !== 'squig' ? { a: P.wave * (0.45 + 0.9 * rng()), f: P.waves * (0.7 + 0.6 * rng()), ph: rng() * TAU, sg: rng() < 0.5 ? -1 : 1, side: v3.norm(v3.cross(nrm, lean)) } : null;
    if (kind === 'squig') {                                                          // squiggly: every segment turned by a seeded random bend, the later ones pulled back toward the surface
      for (let k = 1; k <= S; k++) { const t = k / S; sq = v3.norm(v3.add(sq, v3.add(v3.mul([rng() - 0.5, rng() - 0.5, rng() - 0.5], 2.1), v3.mul(nrm, 0.18 - 0.75 * t * t)))); px += sq[0] * seg; py += sq[1] * seg; pz += sq[2] * seg; rest.set([px, py, pz, 0], k * 4); d = sq; }
    } else for (let k = 1; k <= S; k++) {
      const t = k / S, hk = hook * Math.max(0, (t - 0.62) / 0.38) ** 1.5, th = wv ? TAU * wv.f * t + wv.ph : 0, wa = wv ? wv.a * (0.3 + 0.7 * t) : 0, ang = a0 + curl * t * t + hk + wa * Math.sin(th), c = Math.cos(ang), sn = Math.sin(ang);
      d = [nrm[0] * c + lean[0] * sn, nrm[1] * c + lean[1] * sn, nrm[2] * c + lean[2] * sn];
      if (wv) { const b = wv.sg * wa * 0.7 * Math.cos(th), cb = Math.cos(b), sb = Math.sin(b); d = [d[0] * cb + wv.side[0] * sb, d[1] * cb + wv.side[1] * sb, d[2] * cb + wv.side[2] * sb]; }
      px += d[0] * seg; py += d[1] * seg; pz += d[2] * seg; rest.set([px, py, pz, 0], k * 4);
    }
    const sideAz = Math.atan2(lean[2], lean[0]) + Math.PI / 2 + (rng() - 0.5) * 0.5, rank = rng(), thick = 1 + (rng() * 2 - 1) * P.widthVar, gi = out.length;
    out.push({ root: s.p, rest, stiff: P.stiffness * (0.7 + 0.6 * rng()), windK: P.windGain * (0.7 + 0.6 * rng()), phase: rng() * TAU, rank, level: 0, sideAng: sideAz, rand: rng(), damp: 0.95, gravity: 0, wobble: 0.35, group: kind === 'fork' ? 'forkp' : kind, rscale: thick, net: kind === 'blade' || kind === 'ribbon' ? 0 : net, ...(kind === 'squig' ? { stiff: P.stiffness * 1.8, windK: P.windGain * 0.5, wobble: 0.15 } : {}) });
    if (kind === 'fork') {                                                              // the stalk splits: two thinner strands, children of this one, leaving its tip in opposite directions
      const side = v3.norm(v3.cross(d, nrm)); for (const sg of [-1, 1]) {
        const cr = new Float32Array((S + 1) * 4), cl = L * 0.5, cseg = cl / S; let cx = 0, cy = 0, cz = 0, dir = d;
        for (let k = 1; k <= S; k++) { const t = k / S; dir = v3.norm(v3.add(dir, v3.add(v3.mul(side, sg * 0.28 * (0.4 + t)), v3.mul(nrm, 0.1)))); cx += dir[0] * cseg; cy += dir[1] * cseg; cz += dir[2] * cseg; cr.set([cx, cy, cz, 0], k * 4); }
        out.push({ root: s.p, rest: cr, parent: gi, attachU: S, level: 1, stiff: P.stiffness * 0.8, windK: P.windGain * (0.9 + 0.4 * rng()), phase: rng() * TAU, rank: Math.min(rank + 0.0005, 0.9999), sideAng: sideAz + sg * 0.5, rand: rng(), damp: 0.95, wobble: 0.5, group: 'forkc', rscale: thick * 0.7, net });
      }
    }
  }
  return { strands: out, bound: Math.hypot(f.R, f.H / 2) + P.height * 1.4 };
}

export const fuse = (P) => (P.fuseRadius > 0 ? { radius: P.fuseRadius, prob: P.fuseProb, strength: P.fuseStrength } : null);
export const poolOpts = () => ({ wobble: 0.05 });

export function styles(P, S) {
  const col = P.tipEnd ? { a: P.colorBase, b: P.colorMid, c: P.colorMid, d: P.colorTip, vary: 0.3, fade: 0.55 } : { a: P.colorBase, b: P.colorMid, c: P.colorTip, vary: 0.3, fade: 0.55 }, glow = { color: P.glowColor, start: P.glowStart ?? 0.6, strength: P.glow, pulse: 0.3, pulseHz: 0.45 }, rim = { color: P.rimMid > 0 ? mixHex(P.colorTip, P.colorMid, P.rimMid) : P.colorTip, strength: P.rim, power: 3 };
  const tl = P.translucency > 0 ? { strength: P.translucency } : undefined, sk = P.streak > 0 ? { amount: P.streak, freq: 9 } : undefined, ex = (st) => ({ ...st, translucent: tl, streak: sk, minPx: P.minPx > 0 ? P.minPx : undefined });
  const w = P.width, is = (...g) => (s) => g.includes(s.group), ribbonGlass = P.mixRibbon > 0.4 ? { opacity: 0.7, fresnel: 0.5, thickness: 0.3, tint: P.colorTip, iridescence: 0 } : null;
  return [
    ...[{ id: 'blade', kind: 'blade', select: is('blade', 'hook'), rings: S + 3, radius: { r0: w, tip: 0, taper: 0.55 }, twist: 0.5, twistNoise: 0.3, cup: 0.5, color: col, glow, rim, surface: { roughness: 0.55 } },
    { id: 'reed', kind: 'tube', sides: 5, select: is('reed'), rings: S + 2, radius: { r0: w * 0.55, tip: 0.1, taper: 0.5 }, color: col, glow, rim, surface: { roughness: 0.5 } },
    { id: 'ribbon', kind: 'ribbon', select: is('ribbon'), rings: S + 3, radius: { r0: w * 2.2, tip: 0.05, taper: 0.35 }, twist: 1.6, twistNoise: 1.2, face: { wind: 0.25 }, cup: 0.9, color: col, glow, rim, surface: { roughness: 0.5 }, glass: ribbonGlass },
    { id: 'forkp', kind: 'tube', sides: 5, select: is('forkp'), rings: S + 2, radius: { r0: w * 0.6, tip: 0.8, taper: 0.3 }, color: col, glow, rim, surface: { roughness: 0.5 } },
    { id: 'forkc', kind: 'tube', sides: 4, select: is('forkc'), rings: S + 2, radius: { r0: w * 0.45, tip: 0.05, taper: 0.8 }, color: col, glow, rim, surface: { roughness: 0.5 } },
    { id: 'seed', kind: 'tube', sides: 5, select: is('seed'), rings: S + 3, radius: { r0: w * 0.32, tip: 0.5, taper: 0.4, bulb: w * 1.9 }, color: { ...col, c: P.colorTip }, glow: { ...glow, start: 0.8 }, rim, surface: { roughness: 0.45 } },
    { id: 'squig', kind: 'tube', sides: 4, select: is('squig'), rings: S + 4, radius: { r0: w * 0.55, tip: 0.25, taper: 0.35 }, color: col, glow, rim, surface: { roughness: 0.6 } },
    { id: 'wire', kind: 'tube', sides: 4, select: is('wire'), rings: S + 3, radius: { r0: w * 0.22, tip: 0.3, taper: 0.4 }, color: col, glow, rim, surface: { roughness: 0.45 } }].map(ex),
  ];
}
export default { meta, schema, contract, build, styles, fuse, poolOpts, PRESETS };
