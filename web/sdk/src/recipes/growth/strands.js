// The growths that are strands in the recipes core (a verlet chain per strand, wind / current and the ball and walking colliders move them): grass and fur over any mesh (the grass recipe's
// kinds and styles, rooted on the skin's samples), kelp (long fronds in a current), and an anemone carpet (small anemone-cone recipes standing on upward faces).
// The roots come from skin.sample(); a CHUNK of samples is one proxy of the core's field (so frustum and distance LOD stay local); a chunk's strands are seeded by its id.
import { mulberry, hashSeed, clamp, TAU, v3 } from '../util.js';
import { registerRecipe, createField, RECIPES, validate as validateRecipe } from '../index.js';
import grass from '../grass.js';
import { CONE_PRESETS } from '../anemone-sweep.js';
import { validateParams, defaultsOfSchema, WHERE_SCHEMA, whereSpec, GROWTH_TIERS, REEF } from './kit.js';
import { weightFn } from './skin.js';

const whereDefaults = (o) => Object.fromEntries(Object.entries(WHERE_SCHEMA).map(([k, d]) => [k, { ...d, default: o[k] ?? d.default }]));
const samplesOf = (proxy) => proxy.samples ?? null;

// ------------------------------------------------------------------------------------------------ the two recipes (registered in the core on first use)
function strandRoot(sm, i) { return [sm.pos[i * 3], sm.pos[i * 3 + 1], sm.pos[i * 3 + 2]]; }
function tangentFrame(n) { const ref = Math.abs(n[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], t1 = v3.norm(v3.cross(n, ref)); return [t1, v3.cross(n, t1)]; }

export const grassOver = {
  meta: { id: 'grass-over', label: 'Grass over', S: 5, hideProxy: false, tags: ['grass', 'fur', 'meadow', 'overgrown', 'blades', 'hair'], note: 'The grass recipe rooted on the surface of any mesh.' },
  schema: grass.schema, PRESETS: grass.PRESETS, styles: grass.styles, fuse: grass.fuse, poolOpts: grass.poolOpts,
  build({ proxy, params: P, rng, S, q = 1, budget }) {
    const sm = samplesOf(proxy), out = [], bladeR = Math.max(P.width * 1.3, 0.004), net = P.fuseRadius > 0 ? 1 : 0, KINDS = ['Blade', 'Reed', 'Ribbon', 'Hook', 'Fork', 'Seed', 'Wire', 'Squig'];
    if (!sm) return { strands: [], bound: 1 };
    const w = KINDS.map((k) => Math.max(P['mix' + k], 0)), tot = w.reduce((a, b) => a + b, 0) || 1, kindOf = (r) => { let a = r * tot; for (let i = 0; i < w.length; i++) { a -= w[i]; if (a < 0) return KINDS[i].toLowerCase(); } return 'blade'; };
    const n = Math.min(sm.count, budget ?? 14000, 14000);
    for (let si = 0; si < n; si++) {
      const nrm = [sm.nrm[si * 3], sm.nrm[si * 3 + 1], sm.nrm[si * 3 + 2]], root = strandRoot(sm, si), [t1, t2] = tangentFrame(nrm), az = rng() * TAU, kind = kindOf(rng()), lean = v3.add(v3.mul(t1, Math.cos(az)), v3.mul(t2, Math.sin(az)));
      let L = P.height * (1 + (rng() * 2 - 1) * P.heightVar) * (0.75 + 0.5 * Math.pow(rng(), 2)); if (kind === 'seed') L *= 1.25; if (kind === 'wire') L *= 0.8;
      const a0 = P.lean * (0.3 + rng() * 0.9) * (kind === 'wire' ? 1.4 : 1), curl = P.curl * (1 - P.droopVar + 2 * P.droopVar * rng()) * (kind === 'wire' ? 1.6 : kind === 'seed' ? 0.6 : 1), hook = kind === 'hook' ? 1.6 + rng() * 1.4 : 0;
      const Lp = kind === 'fork' ? L * 0.58 : L, rest = new Float32Array((S + 1) * 4), seg = Lp / S; let px = 0, py = 0, pz = 0, d = nrm, sq = v3.norm(nrm);
      if (kind === 'squig') for (let k = 1; k <= S; k++) { const t = k / S; sq = v3.norm(v3.add(sq, v3.add(v3.mul([rng() - 0.5, rng() - 0.5, rng() - 0.5], 2.1), v3.mul(nrm, 0.18 - 0.75 * t * t)))); px += sq[0] * seg; py += sq[1] * seg; pz += sq[2] * seg; rest.set([px, py, pz, 0], k * 4); d = sq; }
      else for (let k = 1; k <= S; k++) { const t = k / S, hk = hook * Math.max(0, (t - 0.62) / 0.38) ** 1.5, ang = a0 + curl * t * t + hk, c = Math.cos(ang), sn = Math.sin(ang); d = [nrm[0] * c + lean[0] * sn, nrm[1] * c + lean[1] * sn, nrm[2] * c + lean[2] * sn]; px += d[0] * seg; py += d[1] * seg; pz += d[2] * seg; rest.set([px, py, pz, 0], k * 4); }
      const sideAz = Math.atan2(lean[2], lean[0]) + Math.PI / 2 + (rng() - 0.5) * 0.5, rank = rng(), thick = 1 + (rng() * 2 - 1) * P.widthVar, gi = out.length;
      out.push({ root, rest, stiff: P.stiffness * (0.7 + 0.6 * rng()), windK: P.windGain * (0.7 + 0.6 * rng()), phase: rng() * TAU, rank, level: 0, sideAng: sideAz, rand: rng(), damp: 0.95, gravity: 0, wobble: 0.35, group: kind === 'fork' ? 'forkp' : kind, rscale: thick, net: kind === 'blade' || kind === 'ribbon' ? 0 : net, ...(kind === 'squig' ? { stiff: P.stiffness * 1.8, windK: P.windGain * 0.5, wobble: 0.15 } : {}) });
      if (kind === 'fork') { const side = v3.norm(v3.cross(d, nrm)); for (const sg of [-1, 1]) { const cr = new Float32Array((S + 1) * 4), cl = L * 0.5, cseg = cl / S; let cx = 0, cy = 0, cz = 0, dir = d; for (let k = 1; k <= S; k++) { const t = k / S; dir = v3.norm(v3.add(dir, v3.add(v3.mul(side, sg * 0.28 * (0.4 + t)), v3.mul(nrm, 0.1)))); cx += dir[0] * cseg; cy += dir[1] * cseg; cz += dir[2] * cseg; cr.set([cx, cy, cz, 0], k * 4); }
        out.push({ root, rest: cr, parent: gi, attachU: S, level: 1, stiff: P.stiffness * 0.8, windK: P.windGain * (0.9 + 0.4 * rng()), phase: rng() * TAU, rank: Math.min(rank + 0.0005, 0.9999), sideAng: sideAz + sg * 0.5, rand: rng(), damp: 0.95, wobble: 0.5, group: 'forkc', rscale: thick * 0.7, net }); } }
    }
    return { strands: out, bound: Math.hypot(proxy.w, proxy.h, proxy.d) / 2 + P.height * 1.4 };
  },
};

export const kelpSchema = {
  density:   { type: 'number', default: 6, min: 0.2, max: 60, unit: '/m2', desc: 'fronds per square metre', group: 'shape' },
  height:    { type: 'number', default: 1.7, min: 0.3, max: 12, unit: 'm', desc: 'mean frond length', group: 'shape', vary: 0.5 },
  heightVar: { type: 'number', default: 0.4, min: 0, max: 1, desc: 'relative spread of lengths', group: 'shape' },
  width:     { type: 'number', default: 0.045, min: 0.01, max: 0.4, unit: 'm', desc: 'half-width of a frond at its base', group: 'shape' },
  lean:      { type: 'number', default: 0.25, min: 0, max: 1.2, unit: 'rad', desc: 'lean from the vertical at the base', group: 'shape' },
  mixRibbon: { type: 'number', default: 0.7, min: 0, max: 1, desc: 'share drawn as wide wavy fronds', group: 'shape' },
  mixStipe:  { type: 'number', default: 0.3, min: 0, max: 1, desc: 'share drawn as thin round stipes', group: 'shape' },
  stiffness: { type: 'number', default: 0.025, min: 0.005, max: 0.2, desc: 'spring back to the rest shape (lower = floppier)', group: 'motion' },
  windGain:  { type: 'number', default: 1.6, min: 0, max: 4, desc: 'how much of the current reaches the fronds', group: 'motion' },
  colorBase: { type: 'color', default: '#3a2a08', desc: 'colour at the root', group: 'colour' },
  colorMid:  { type: 'color', default: '#8a6a1a', desc: 'colour in the middle', group: 'colour' },
  colorTip:  { type: 'color', default: '#d8b050', desc: 'colour at the tip', group: 'colour' },
  glow:      { type: 'number', default: 0.3, min: 0, max: 4, desc: 'tip glow', group: 'colour' },
  glowColor: { type: 'color', default: '#f4e890', desc: 'glow colour', group: 'colour' },
  rim:       { type: 'number', default: 0.5, min: 0, max: 2, desc: 'back-light through the fronds', group: 'colour' },
  ...whereDefaults({ atUp: 1, atCrevice: 0.1, atWall: 0, atGround: 0.4, atEdge: 0, atBase: 0, gateSky: 0.2, maxHeight: 0.8 }),
};
export const kelpPresets = { kelp: {}, seagrass: { height: 0.7, width: 0.02, density: 40, mixRibbon: 1, mixStipe: 0, colorBase: '#1a4a1a', colorMid: '#4a9a3a', colorTip: '#b0e070', stiffness: 0.05 }, redKelp: { colorBase: '#3a0a1a', colorMid: '#a02a4a', colorTip: '#f0a0b0', glowColor: '#ff90a8' } };
export const kelp = {
  meta: { id: 'kelp', label: 'Kelp', S: 8, hideProxy: false, tags: ['kelp', 'seagrass', 'seaweed', 'frond', 'underwater', 'algae'], note: 'Long fronds rooted on the surface, swaying in the current.' },
  schema: kelpSchema, PRESETS: kelpPresets,
  build({ proxy, params: P, rng, S, q = 1, budget }) {
    const sm = samplesOf(proxy), out = []; if (!sm) return { strands: [], bound: 1 };
    const n = Math.min(sm.count, budget ?? 9000, 9000);
    for (let si = 0; si < n; si++) {
      const nrm = [sm.nrm[si * 3], sm.nrm[si * 3 + 1], sm.nrm[si * 3 + 2]], root = strandRoot(sm, si), kind = rng() * (P.mixRibbon + P.mixStipe) < P.mixRibbon ? 'ribbon' : 'reed', L = P.height * (1 + (rng() * 2 - 1) * P.heightVar) * (kind === 'reed' ? 0.7 : 1) * (0.6 + 0.6 * rng());
      const up = v3.norm(v3.add(v3.mul(nrm, 0.35), [0, 0.65, 0])), [t1, t2] = tangentFrame(up), az = rng() * TAU, lean = v3.add(v3.mul(t1, Math.cos(az)), v3.mul(t2, Math.sin(az))), a0 = P.lean * (0.3 + rng()), rest = new Float32Array((S + 1) * 4), seg = L / S; let px = 0, py = 0, pz = 0;
      for (let k = 1; k <= S; k++) { const t = k / S, ang = a0 + 0.55 * t * t * (rng() * 0.6 + 0.7), c = Math.cos(ang), sn = Math.sin(ang), d = [up[0] * c + lean[0] * sn, up[1] * c + lean[1] * sn, up[2] * c + lean[2] * sn]; px += d[0] * seg; py += d[1] * seg; pz += d[2] * seg; rest.set([px, py, pz, 0], k * 4); }
      out.push({ root, rest, stiff: P.stiffness * (0.7 + 0.6 * rng()), windK: P.windGain * (0.7 + 0.6 * rng()), phase: rng() * TAU, rank: rng(), level: 0, sideAng: az + Math.PI / 2, rand: rng(), damp: 0.96, gravity: -0.15, wobble: 0.5, group: kind, rscale: 0.7 + 0.6 * rng(), net: 0 });
    }
    return { strands: out, bound: Math.hypot(proxy.w, proxy.h, proxy.d) / 2 + P.height * 1.2 };
  },
  styles(P, S) {
    const col = { a: P.colorBase, b: P.colorMid, c: P.colorTip, vary: 0.3, fade: 0.5 }, glow = { color: P.glowColor, start: 0.6, strength: P.glow, pulse: 0.2, pulseHz: 0.3 }, rim = { color: P.colorTip, strength: P.rim, power: 2.5 };
    return [
      { id: 'frond', kind: 'ribbon', select: (s) => s.group === 'ribbon', rings: S + 4, radius: { r0: P.width, tip: 0.1, taper: 0.45, swell: 0.35, swellEnd: 0.5 }, twist: 2.6, twistNoise: 1.6, face: { wind: 0.35 }, cup: 0.8, color: col, glow, rim, surface: { roughness: 0.55 } },
      { id: 'stipe', kind: 'tube', sides: 5, select: (s) => s.group === 'reed', rings: S + 2, radius: { r0: P.width * 0.22, tip: 0.2, taper: 0.5 }, color: col, glow, rim, surface: { roughness: 0.5 } },
    ];
  },
  poolOpts: () => ({ wobble: 0.08 }),
};
export const grassOverPresets = grass.PRESETS;

let registered = false;
export function registerStrandRecipes() { if (registered) return; for (const r of [grassOver, kelp]) registerRecipe(r); registered = true; }

/** chunk proxies for the core's field from a skin sample: [{ id, shape: 'box', pos, w, h, d, samples }] */
export function chunkProxies(skin, S, prefix, size = 8) {
  return skin.chunks(S, size).map((c) => {
    const n = c.idx.length, pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), cue = new Float32Array(n * 4), mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    c.idx.forEach((i, k) => { for (let a = 0; a < 3; a++) { pos[k * 3 + a] = S.pos[i * 3 + a]; nrm[k * 3 + a] = S.nrm[i * 3 + a]; mn[a] = Math.min(mn[a], S.pos[i * 3 + a]); mx[a] = Math.max(mx[a], S.pos[i * 3 + a]); } for (let a = 0; a < 4; a++) cue[k * 4 + a] = S.cue[i * 4 + a]; });
    const w = Math.max(mx[0] - mn[0], 0.2), h = Math.max(mx[1] - mn[1], 0.2), d = Math.max(mx[2] - mn[2], 0.2);
    return { id: prefix + ':' + c.key, shape: 'box', pos: [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2], w, h, d, samples: { count: n, pos, nrm, cue } };
  });
}

/** wraps a core Field as a growth handle */
function fieldGrowth(field, id, o) {
  const api = { id, group: field.group, field, tris: field.tris ?? 0, stats: { strands: field.pool?.N ?? 0 }, time: 0, params: field.params };
  Object.assign(api, {
    update(camera, t) { api.time = t; field.update(camera, t); }, step(dt) { field.step(dt); },
    grow(on = true, dur = 2.4, t = api.time) { field.grow(on, dur, t); }, setParams(patch) { field.setParams(patch); api.params = field.params; api.tris = field.tris; },
    dispose() { field.dispose(); field.group.removeFromParent(); },
  });
  if (o.grown !== false) field.grow(true, 0.01, -99); else field.grow(false, 0.01, -99);
  return api;
}

function createStrandGrowth(recipeId, schemaOwner, weightSpecFn) {
  return (env, skin, params, o = {}) => {
    registerStrandRecipes(); const tier = GROWTH_TIERS[o.tier ?? 'desktop'], P = validateRecipe(recipeId, params);
    const S = skin.sample({ density: (params.density ?? P.density) * tier.q, weight: weightFn(whereSpec({ ...defaultsOfSchema(WHERE_SCHEMA), ...weightSpecFn(params) })), seed: o.seed ?? 1, salt: recipeId === 'kelp' ? 91 : 93, cap: Math.round(14000 * tier.cap) });
    const proxies = chunkProxies(skin, S, recipeId, 8), field = createField(env, recipeId, proxies, { params: P, seed: o.seed ?? 1, tier: o.tier ?? 'desktop' });
    const g = fieldGrowth(field, recipeId, o); g.stats.samples = S.count; g.stats.chunks = proxies.length; return g;
  };
}

// ------------------------------------------------------------------------------------------------ the anemone carpet (small anemone-cone recipes on upward faces)
export const carpetSchema = {
  density:   { type: 'number', default: 0.5, min: 0.02, max: 6, unit: '/m2', desc: 'anemones per square metre where the weight is 1', group: 'shape' },
  count:     { type: 'integer', default: 90, min: 4, max: 400, desc: 'at most this many anemones', group: 'shape', vary: 0 },
  size:      { type: 'number', default: 0.3, min: 0.08, max: 1.2, unit: 'm', desc: 'anemone height', group: 'shape', vary: 0.5 },
  radius:    { type: 'number', default: 0.1, min: 0.03, max: 0.5, unit: 'm', desc: 'footprint radius', group: 'shape' },
  style:     { type: 'string', default: 'tall', enum: ['tall', 'squat', 'tufted', 'leaning'], desc: 'cone preset', group: 'shape' },
  spacing:   { type: 'number', default: 0.3, min: 0.05, max: 1.5, unit: 'm', desc: 'closest two may be', group: 'shape' },
  colorBase: { type: 'color', default: '#0d4d5c', desc: 'colour at the foot', group: 'colour' },
  colorMid:  { type: 'color', default: '#1e9c98', desc: 'colour at the belly', group: 'colour' },
  colorTop:  { type: 'color', default: '#ff8c3a', desc: 'colour at the crown', group: 'colour' },
  glow:      { type: 'number', default: 2, min: 0, max: 8, desc: 'glow at the tendril tips', group: 'colour' },
  sway:      { type: 'number', default: 1, min: 0, max: 3, desc: 'how much the current moves them', group: 'motion' },
  ...whereDefaults({ atUp: 0.9, atCrevice: 0.45, atEdge: 0, atWall: 0, atGround: 0.5, atBase: 0.05, gateSky: 0.3 }),
};
export const carpetPresets = { anemones: {}, magenta: { colorBase: '#3a0a3a', colorMid: '#c030a0', colorTop: '#ffc0f0', style: 'tufted' }, sunrise: { colorBase: '#5a1a0a', colorMid: '#f06a20', colorTop: '#ffe080', style: 'squat' } };
export function createCarpet(env, skin, params, o = {}) {
  const tier = GROWTH_TIERS[o.tier ?? 'desktop'], P = validateParams(carpetSchema, params), build = (P) => {
    const S = skin.sample({ density: P.density * tier.q, weight: weightFn(whereSpec(P)), minDist: P.spacing, seed: o.seed ?? 1, salt: 97, cap: Math.round(P.count * tier.cap) }), rng = mulberry(hashSeed('carpet', o.seed ?? 1)), proxies = [];
    for (let i = 0; i < S.count; i++) { const h = P.size * (0.6 + 0.8 * rng()), r = P.radius * (0.7 + 0.6 * rng()); proxies.push({ id: 'an' + i, shape: 'cylinder', radius: r, height: h, pos: [S.pos[i * 3], S.pos[i * 3 + 1] + h / 2 - 0.01, S.pos[i * 3 + 2]] }); }
    return { proxies, S };
  };
  const mk = (P) => { const { proxies, S } = build(P); if (!proxies.length) return { field: null, S }; const params = { ...CONE_PRESETS[P.style], colorBase: P.colorBase, colorMid: P.colorMid, colorTop: P.colorTop, glow: P.glow, sway: P.sway }; return { field: createField(env, 'anemone-cone', proxies, { params, seed: o.seed ?? 1, tier: o.tier ?? 'desktop' }), S }; };
  let cur = mk(P); const { THREE } = env, group = new THREE.Group(); group.name = 'growth-anemones'; group.userData.growth = true; if (cur.field) group.add(cur.field.group);
  const api = { id: 'anemones', group, tris: cur.field?.tris ?? 0, stats: { anemones: cur.S.count }, params: P, time: 0, P };
  if (cur.field) cur.field.grow(o.grown !== false, 0.01, -99);
  Object.assign(api, {
    update(camera, t) { api.time = t; cur.field?.update(camera, t); }, step(dt) { cur.field?.step(dt); }, grow(on = true, dur = 2.4, t = api.time) { cur.field?.grow(on, dur, t); },
    setParams(patch) { api.P = validateParams(carpetSchema, { ...api.P, ...patch }); cur.field?.dispose(); if (cur.field) group.remove(cur.field.group); cur = mk(api.P); if (cur.field) { group.add(cur.field.group); cur.field.grow(true, 0.01, -99); } api.params = api.P; api.tris = cur.field?.tris ?? 0; },
    dispose() { cur.field?.dispose(); group.removeFromParent(); },
  });
  return api;
}

export const createKelp = createStrandGrowth('kelp', kelp, (p) => ({ atUp: p.atUp ?? 1, atCrevice: p.atCrevice ?? 0.1, atWall: p.atWall ?? 0, atGround: p.atGround ?? 0.4, atBase: p.atBase ?? 0, gateSky: p.gateSky ?? 0.2, maxHeight: p.maxHeight ?? 0.8 }));
export const createGrassOver = createStrandGrowth('grass-over', grassOver, (p) => ({ atUp: p.atUp ?? 1, atCrevice: p.atCrevice ?? 0.2, atWall: p.atWall ?? 0, atGround: p.atGround ?? 0.2, atBase: p.atBase ?? 0, gateSky: p.gateSky ?? 0.3, ...(p.cover === 'all' ? { atBase: 1 } : {}) }));
export { REEF };
