// The coral family, grown on the cues of any surface: branching coral (space colonization), tube sponges, barnacles, sea fans (a flat net), brain coral (a reaction-diffusion labyrinth on a blob).
// Branching coral builds a few TEMPLATES (each a tree grown by space colonization into a dome of attractors) and instances them with a transform per colony, merged into one geometry: one draw call, one shader.
import { mulberry, hashSeed, clamp } from '../util.js';
import { Builder, addTube, V3, frameOf, validateParams, GROWTH_TIERS, WHERE_SCHEMA, whereSpec, REEF, shiftHue, mixHex } from './kit.js';
import { weightFn } from './skin.js';
import { createSolid, createLeaf, setCommon } from './flora.js';
import { grayScott } from './rd.js';
import { tslKit } from './kit.js';

const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const colorSchema = (pal) => ({
  colorBase: { type: 'color', default: pal.a, desc: 'colour at the base', group: 'colour' },
  colorMid:  { type: 'color', default: pal.b, desc: 'colour in the middle', group: 'colour' },
  colorTip:  { type: 'color', default: pal.c, desc: 'colour at the tips', group: 'colour' },
  glow:      { type: 'number', default: 0.8, min: 0, max: 4, desc: 'emissive glow at the tips', group: 'colour' },
  glowColor: { type: 'color', default: pal.glow, desc: 'colour of the glow', group: 'colour' },
  rim:       { type: 'number', default: 0.35, min: 0, max: 2, desc: 'soft rim light', group: 'colour' },
  tint:      { type: 'number', default: 0.55, min: 0, max: 1, desc: 'colony-to-colony colour variation', group: 'colour' },
});
const whereDefaults = (o) => Object.fromEntries(Object.entries(WHERE_SCHEMA).map(([k, d]) => [k, { ...d, default: o[k] ?? d.default }]));
const palFrom = (name) => REEF[name] ?? REEF.warm;

// ------------------------------------------------------------------------------------------------ branching coral
export const coralSchema = {
  density:   { type: 'number', default: 0.9, min: 0.02, max: 8, unit: '/m2', desc: 'colonies per square metre where the weight is 1', group: 'shape' },
  size:      { type: 'number', default: 0.75, min: 0.08, max: 3, unit: 'm', desc: 'colony height', group: 'shape', vary: 0.5 },
  sizeVar:   { type: 'number', default: 0.55, min: 0, max: 1, desc: 'how much sizes differ', group: 'shape' },
  spacing:   { type: 'number', default: 0.38, min: 0.05, max: 2, unit: 'm', desc: 'closest two colonies may be', group: 'shape' },
  upBias:    { type: 'number', default: 0.65, min: 0, max: 1, desc: 'how much colonies turn toward the sky instead of along the surface normal', group: 'shape' },
  variants:  { type: 'integer', default: 5, min: 1, max: 12, desc: 'different tree shapes (each is grown once and instanced)', group: 'shape', vary: 0 },
  attractors:{ type: 'integer', default: 150, min: 20, max: 500, desc: 'space colonization: how many points the colony grows toward (more = bushier)', group: 'shape' },
  reach:     { type: 'number', default: 0.3, min: 0.08, max: 0.8, desc: 'how far a branch tip senses the points (relative to the colony)', group: 'shape' },
  flat:      { type: 'number', default: 0, min: 0, max: 1, desc: 'flattened into a table or fan (0 = a bush)', group: 'shape' },
  width:     { type: 'number', default: 0.6, min: 0.2, max: 1.6, desc: 'crown radius relative to its height', group: 'shape' },
  thickness: { type: 'number', default: 0.05, min: 0.008, max: 0.12, desc: 'trunk radius relative to the colony height', group: 'shape' },
  tipThickness: { type: 'number', default: 0.016, min: 0.002, max: 0.04, desc: 'twig radius relative to the colony height', group: 'shape' },
  polyp:     { type: 'number', default: 0.8, min: 0, max: 1, desc: 'bumps of the polyps along the branches', group: 'detail' },
  polypScale:{ type: 'number', default: 55, min: 10, max: 200, unit: '/m', desc: 'polyps per metre', group: 'detail' },
  sway:      { type: 'number', default: 0.35, min: 0, max: 2, desc: 'how much the current moves the tips', group: 'motion' },
  ...colorSchema(REEF.warm),
  ...whereDefaults({ atUp: 0.5, atCrevice: 0.7, atEdge: 0.35, atWall: 0.2, atGround: 0.25, atBase: 0.05 }),
};
export const coralPresets = {
  coral:     {},
  staghorn:  { size: 0.8, attractors: 110, reach: 0.34, width: 0.5, thickness: 0.045, tipThickness: 0.014, density: 0.5, colorBase: '#6a5a2a', colorMid: '#d6b86a', colorTip: '#fff0b8', glowColor: '#ffe9a0', glow: 0.6 },
  bush:      { size: 0.42, attractors: 260, reach: 0.22, width: 0.75, thickness: 0.04, tipThickness: 0.012, density: 1.6, colorBase: '#4a1a3a', colorMid: '#e0568a', colorTip: '#ffc0d8', glowColor: '#ff8ac0' },
  table:     { size: 0.5, flat: 0.85, width: 1.1, attractors: 190, reach: 0.26, upBias: 0.9, density: 0.5, colorBase: '#1a3a5a', colorMid: '#5a9ad0', colorTip: '#d8f0ff', glowColor: '#9ad8ff' },
  fingers:   { size: 0.3, attractors: 60, reach: 0.38, width: 0.35, thickness: 0.06, tipThickness: 0.03, density: 2.2, colorBase: '#3a3a1a', colorMid: '#c0b04a', colorTip: '#f8f0a0', glowColor: '#fff0a0', polyp: 1 },
  violet:    { colorBase: '#2a1048', colorMid: '#8a4ad0', colorTip: '#f0c8ff', glowColor: '#d890ff', glow: 1.2 },
};

/** a tree grown by space colonization into a half-ellipsoid of attractors, in a frame where the colony is 1 high; returns { nodes, children, count } */
function colonize(rng, o) {
  const A = [], R = o.width * 0.5, H = 1;
  for (let i = 0; i < o.attractors; i++) {
    const u = rng() * 2 - 1, a = rng() * Math.PI * 2, r = Math.cbrt(rng()), s = Math.sqrt(1 - u * u), ex = [s * Math.cos(a), Math.abs(u) * 0.97 + 0.03, s * Math.sin(a)];
    const squash = 1 - o.flat * 0.78; A.push({ p: [ex[0] * R * r * (1 + o.flat * 0.7), (ex[1] * H * r * squash) + 0.12 * (1 - o.flat * 0.4) + H * 0.5 * (1 - squash) * 0 + (o.flat * 0.5 * H), ex[2] * R * r * (1 + o.flat * 0.7)], alive: true });
  }
  const step = o.step, nodes = [{ p: [0, 0, 0], parent: -1, d: 0 }, { p: [0, step * 1.6, 0], parent: 0, d: step * 1.6 }];
  const infl = o.reach, kill = step * 1.1;
  for (let it = 0; it < 90 && nodes.length < 700; it++) {
    const sum = new Map(); let any = false;
    for (const a of A) {
      if (!a.alive) continue; let bi = -1, bd = infl * infl;
      for (let n = 0; n < nodes.length; n++) { const q = nodes[n].p, d = (q[0] - a.p[0]) ** 2 + (q[1] - a.p[1]) ** 2 + (q[2] - a.p[2]) ** 2; if (d < bd) { bd = d; bi = n; } }
      if (bi < 0) continue; if (bd < kill * kill) { a.alive = false; continue; }
      const v = V3.nrm(V3.sub(a.p, nodes[bi].p)), s = sum.get(bi) ?? [0, 0, 0]; sum.set(bi, V3.add(s, v)); any = true;
    }
    if (!any) break;
    for (const [bi, v] of sum) { const dir = V3.nrm(V3.add(V3.nrm(v), [(rng() - 0.5) * 0.18, o.bias, (rng() - 0.5) * 0.18])); nodes.push({ p: V3.add(nodes[bi].p, V3.mul(dir, step)), parent: bi, d: nodes[bi].d + step }); }
  }
  const children = nodes.map(() => []); nodes.forEach((n, i) => { if (n.parent >= 0) children[n.parent].push(i); });
  const cnt = new Array(nodes.length).fill(0); for (let i = nodes.length - 1; i >= 0; i--) { cnt[i] += children[i].length ? 0 : 1; if (nodes[i].parent >= 0) cnt[nodes[i].parent] += cnt[i]; }
  return { nodes, children, cnt };
}
/** one template as arrays (the colony is 1 high); sides = tube sides */
function buildTemplate(rng, P, sides) {
  const t = colonize(rng, { attractors: P.attractors, reach: P.reach, flat: P.flat, width: P.width, step: 0.045 + 0.02 * rng(), bias: 0.18 + 0.12 * rng() }), { nodes, children, cnt } = t;
  let maxY = 0, maxD = 1e-6; for (const n of nodes) { maxY = Math.max(maxY, n.p[1]); maxD = Math.max(maxD, n.d); }
  const rTip = P.tipThickness, rBase = P.thickness, k = (rBase / rTip - 1) / Math.sqrt(Math.max(cnt[0], 1)), rad = (i) => rTip * (1 + k * Math.sqrt(Math.max(cnt[i] - 1, 0))), B = new Builder({ gpiv: 3, gm: 4 });
  const paths = [], stack = [[0]]; while (stack.length) { const path = stack.pop(); let cur = path[path.length - 1];
    for (;;) { const ch = children[cur]; if (!ch.length) break; ch.sort((a, b) => cnt[b] - cnt[a]); for (let j = 1; j < ch.length; j++) stack.push([cur, ch[j]]); path.push(ch[0]); cur = ch[0]; }
    paths.push(path); }
  for (const path of paths) {
    if (path.length < 2) continue; const pts = path.map((i) => nodes[i].p), ph = rng();
    addTube(B, pts, (i) => rad(path[i]), sides, (i) => { const n = nodes[path[i]], gt = n.d / maxD; return { gpiv: n.p, gm: [gt, ph, 0, Math.pow(gt, 1.4)] }; }, { closeEnd: true, round: 0.9 });
  }
  return { B, height: maxY || 1, nodes: nodes.length, tips: cnt[0] };
}

/** colony placements from the cues, seeded per object */
function placeColonies(skin, P, o, extra = {}) {
  const w = weightFn(whereSpec(P)), tier = GROWTH_TIERS[o.tier ?? 'desktop'];
  return skin.sample({ density: P.density * tier.q, weight: extra.weight ?? w, minDist: P.spacing, seed: o.seed ?? 1, salt: extra.salt ?? 31, cap: Math.round((extra.cap ?? 400) * tier.cap), objectFilter: o.objectFilter ?? null });
}

/** merge `count` instances of templates (arrays) with a transform per placement into one BufferGeometry */
function instantiate(THREE, S, templates, P, rng, opts = {}) {
  const T = templates.map((t) => ({ pos: t.B.pos, nrm: t.B.nrm, idx: t.B.idx, piv: t.B.attrs.gpiv.a, gm: t.B.attrs.gm.a, n: t.B.n, h: t.height }));
  let nv = 0, ni = 0; const pick = [];
  for (let i = 0; i < S.count; i++) { const k = Math.floor(rng() * T.length); pick.push(k); nv += T[k].n; ni += T[k].idx.length; }
  const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), piv = new Float32Array(nv * 3), gm = new Float32Array(nv * 4), gcol = new Float32Array(nv * 3), idx = new Uint32Array(ni); let vo = 0, io = 0;
  for (let i = 0; i < S.count; i++) {
    const t = T[pick[i]], n = [S.nrm[i * 3], S.nrm[i * 3 + 1], S.nrm[i * 3 + 2]], up = V3.nrm(V3.add(V3.mul(n, 1 - P.upBias), V3.mul([0, 1, 0], P.upBias))), [f1, f2] = frameOf(up), yaw = rng() * Math.PI * 2, c = Math.cos(yaw), s = Math.sin(yaw);
    const ex = V3.add(V3.mul(f1, c), V3.mul(f2, s)), ez = V3.add(V3.mul(f1, -s), V3.mul(f2, c)), sc = (opts.sizeOf ? opts.sizeOf(S, i, rng) : P.size) / t.h, o0 = [S.pos[i * 3] - n[0] * 0.02, S.pos[i * 3 + 1] - n[1] * 0.02, S.pos[i * 3 + 2] - n[2] * 0.02];
    const xf = (p, k) => [ex[0] * p[0] + up[0] * p[1] + ez[0] * p[2], ex[1] * p[0] + up[1] * p[1] + ez[1] * p[2], ex[2] * p[0] + up[2] * p[1] + ez[2] * p[2]].map((v, a) => v * k + (k === sc ? o0[a] : 0));
    const hue = (rng() - 0.5) * 2, tint = opts.tintOf ? opts.tintOf(S, i, rng, hue) : [1, 1, 1], seed = rng(), base = vo;
    for (let v = 0; v < t.n; v++) {
      const p = xf([t.pos[v * 3], t.pos[v * 3 + 1], t.pos[v * 3 + 2]], sc), q = xf([t.piv[v * 3], t.piv[v * 3 + 1], t.piv[v * 3 + 2]], sc), nn = xf([t.nrm[v * 3], t.nrm[v * 3 + 1], t.nrm[v * 3 + 2]], 1);
      pos.set(p, vo * 3); piv.set(q, vo * 3); nrm.set(nn, vo * 3); gm.set([t.gm[v * 4], t.gm[v * 4 + 1], seed, t.gm[v * 4 + 3]], vo * 4); gcol.set(tint, vo * 3); vo++;
    }
    for (let k = 0; k < t.idx.length; k++) idx[io++] = t.idx[k] + base;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setAttribute('gpiv', new THREE.BufferAttribute(piv, 3)); g.setAttribute('gm', new THREE.BufferAttribute(gm, 4)); g.setAttribute('gcol', new THREE.BufferAttribute(gcol, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); g.userData.growth = true; return g;
}

/** a growth made of one merged mesh with a grow-in: shared plumbing for the built growths */
export function builtGrowth(env, id, makeParts, o = {}) {
  const { THREE } = env, group = new THREE.Group(); group.name = 'growth-' + id; group.userData.growth = true;
  const state = { parts: null, grow: 0, to: 0, t0: 0, dur: 3, anim: false, from: 0 }, api = { id, group, tris: 0, stats: {}, params: null };
  const set = (v) => { state.grow = v; for (const p of state.parts?.list ?? []) p.u.grow.value = v; };
  function make() { const t0 = performance.now(), parts = makeParts(); state.parts = parts; for (const p of parts.list) group.add(p.mesh); api.tris = parts.tris; api.stats = { ...parts.stats, buildMs: Math.round(performance.now() - t0) }; set(state.grow); }
  function drop() { for (const p of state.parts?.list ?? []) { group.remove(p.mesh); p.mesh.geometry.dispose(); p.material.dispose(); } for (const g of state.parts?.extra ?? []) g.dispose?.(); state.parts = null; }
  make(); if (o.grown !== false) set(1);
  Object.assign(api, { rebuild() { drop(); make(); }, setCommon(p) { for (const m of state.parts.list) setCommon(THREE, m.u, p); }, grow(on = true, dur = 3, t = api.time ?? 0) { state.to = on ? 1 : 0; state.from = state.grow; state.t0 = t; state.dur = dur; state.anim = true; },
    update(camera, t) { api.time = t; if (state.anim) { const x = Math.min(1, (t - state.t0) / state.dur), v = state.from + (state.to - state.from) * (1 - (1 - x) ** 2); set(v); state.anim = x < 1; } }, step() {}, dispose() { drop(); group.removeFromParent(); }, get parts() { return state.parts; } });
  return api;
}
const STRUCT = {
  coral: ['density', 'size', 'sizeVar', 'spacing', 'upBias', 'variants', 'attractors', 'reach', 'flat', 'width', 'thickness', 'tipThickness', 'atBase', 'atUp', 'atCrevice', 'atSky', 'atEdge', 'atWall', 'atDown', 'atGround', 'atDrip', 'gateSky', 'minHeight', 'maxHeight'],
};
const changed = (keys, a, b) => keys.some((k) => a[k] !== b[k]);

export function createCoral(env, skin, params, o = {}) {
  const { THREE } = env, tier = GROWTH_TIERS[o.tier ?? 'desktop']; let P = validateParams(coralSchema, params);
  const g = builtGrowth(env, 'coral', () => {
    const rng = mulberry(hashSeed('coral', o.seed ?? 1)), S = placeColonies(skin, P, o), nT = Math.max(1, Math.round(P.variants * (tier.q < 0.5 ? 0.6 : 1))), templates = [];
    for (let i = 0; i < nT; i++) templates.push(buildTemplate(mulberry(hashSeed('tmpl', (o.seed ?? 1) * 17 + i)), P, tier.sides));
    const geo = instantiate(THREE, S, templates, P, rng, { sizeOf: (S2, i, r) => P.size * (1 - P.sizeVar * 0.5 + P.sizeVar * r() * (0.5 + 0.8 * S2.cue[i * 4])), tintOf: (S2, i, r, h) => [1 + 0.35 * h, 1 - 0.1 * h * h, 1 - 0.3 * h] });
    const sd = createSolid(env, geo, 'coral', { ...P, span: 1 }); return { list: [sd], tris: geo.index.count / 3, stats: { colonies: S.count, templates: nT, tplTris: templates.map((t) => t.B.idx.length / 3 | 0) } };
  }, o);
  g.setParams = (patch) => { const Pn = validateParams(coralSchema, { ...P, ...patch }), s = changed(STRUCT.coral, P, Pn); P = Pn; g.params = P; if (s) g.rebuild(); else g.setCommon({ ...Pn, polypScale: Pn.polypScale }); };
  g.params = P; return g;
}

// ------------------------------------------------------------------------------------------------ tube sponges
export const spongeSchema = {
  density:   { type: 'number', default: 0.35, min: 0.02, max: 4, unit: '/m2', desc: 'clusters per square metre', group: 'shape' },
  tubes:     { type: 'integer', default: 5, min: 1, max: 12, desc: 'tubes per cluster', group: 'shape' },
  height:    { type: 'number', default: 0.38, min: 0.05, max: 2, unit: 'm', desc: 'tube length', group: 'shape', vary: 0.5 },
  radius:    { type: 'number', default: 0.05, min: 0.01, max: 0.3, unit: 'm', desc: 'tube radius', group: 'shape' },
  spacing:   { type: 'number', default: 0.5, min: 0.1, max: 2, unit: 'm', desc: 'closest two clusters may be', group: 'shape' },
  polyp:     { type: 'number', default: 0.4, min: 0, max: 1, desc: 'surface texture', group: 'detail' },
  sway:      { type: 'number', default: 0.15, min: 0, max: 2, desc: 'current sway', group: 'motion' },
  ...colorSchema({ a: '#4a1a50', b: '#c060b0', c: '#ffc8e8', glow: '#ff90d8' }),
  ...whereDefaults({ atUp: 0.3, atCrevice: 0.6, atEdge: 0.2, atWall: 0.5, atGround: 0.1, atBase: 0.05, atSky: 0 }),
};
export const spongePresets = { sponges: {}, yellowTubes: { colorBase: '#6a4a10', colorMid: '#e8b030', colorTip: '#fff0a0', glowColor: '#ffe070', radius: 0.04, tubes: 7 }, blueVases: { colorBase: '#102a5a', colorMid: '#3a7ae0', colorTip: '#c0e0ff', glowColor: '#80c0ff', radius: 0.08, height: 0.3, tubes: 3 } };
export function createSponges(env, skin, params, o = {}) {
  const { THREE } = env, tier = GROWTH_TIERS[o.tier ?? 'desktop']; let P = validateParams(spongeSchema, params);
  const g = builtGrowth(env, 'sponges', () => {
    const S = placeColonies(skin, P, o, { salt: 41, cap: 500 }), rng = mulberry(hashSeed('sponge', o.seed ?? 1)), B = new Builder({ gpiv: 3, gm: 4, gcol: 3 }), sides = tier.sides + 3;
    for (let i = 0; i < S.count; i++) {
      const n = [S.nrm[i * 3], S.nrm[i * 3 + 1], S.nrm[i * 3 + 2]], c0 = [S.pos[i * 3], S.pos[i * 3 + 1], S.pos[i * 3 + 2]], seed = rng(), [f1, f2] = frameOf(n), nt = Math.max(1, Math.round(P.tubes * (0.5 + rng())));
      const tint = [0.85 + 0.3 * rng(), 0.85 + 0.3 * rng(), 0.85 + 0.3 * rng()];
      for (let k = 0; k < nt; k++) {
        const a = rng() * 6.283, d = Math.sqrt(rng()) * P.radius * 3.2, base = V3.add(c0, V3.add(V3.mul(f1, Math.cos(a) * d), V3.mul(f2, Math.sin(a) * d))), L = P.height * (0.5 + rng()) * (0.7 + 0.5 * S.cue[i * 4]), r = P.radius * (0.7 + 0.6 * rng());
        const dir = V3.nrm(V3.add(V3.mul(n, 0.7), V3.add(V3.mul([0, 1, 0], 0.5), [(rng() - 0.5) * 0.4, 0, (rng() - 0.5) * 0.4]))), pts = [0, 1, 2, 3, 4].map((m) => V3.add(base, V3.mul(dir, L * m / 4 - 0.02)));
        const ph = rng(), rf = (m) => r * (0.7 + 0.3 * Math.sin(Math.PI * Math.min(1, 0.25 + m * 0.75))) * (m > 0.85 ? 1.1 : 1);
        addTube(B, pts, (m, t) => rf(t), sides, (m, t) => ({ gpiv: pts[m], gm: [0.25 + 0.75 * t, ph, seed, t * t], gcol: tint }), { open: true });
        const inner = pts.slice(2).map((p) => V3.sub(p, V3.mul(dir, 0))), ri = (m, t) => r * 0.78;
        addTube(B, inner, ri, sides, (m) => ({ gpiv: inner[m], gm: [0.02, ph, seed, 0], gcol: tint }), { open: true });   // the dark inside wall (colour ramp at 0)
        const rim = [pts[4], V3.add(pts[4], V3.mul(dir, 0.004))]; addTube(B, rim, (m) => (m === 0 ? r * 1.02 : r * 0.78), sides, (m) => ({ gpiv: rim[m], gm: [1, ph, seed, 1], gcol: tint }), { open: true });
      }
    }
    const geo = B.toGeometry(THREE), sd = createSolid(env, geo, 'coral', { ...P, span: 1, polypScale: 70 }, { doubleSided: true }); return { list: [sd], tris: geo.index.count / 3, stats: { clusters: S.count } };
  }, o);
  g.setParams = (patch) => { const Pn = validateParams(spongeSchema, { ...P, ...patch }), s = changed(['density', 'tubes', 'height', 'radius', 'spacing', 'atBase', 'atUp', 'atCrevice', 'atEdge', 'atWall', 'atGround', 'atSky', 'minHeight', 'maxHeight'], P, Pn); P = Pn; g.params = P; if (s) g.rebuild(); else g.setCommon(Pn); };
  g.params = P; return g;
}

// ------------------------------------------------------------------------------------------------ barnacles
export const barnacleSchema = {
  density:   { type: 'number', default: 14, min: 0.5, max: 80, unit: '/m2', desc: 'barnacles per square metre where the weight is 1', group: 'shape' },
  size:      { type: 'number', default: 0.05, min: 0.01, max: 0.3, unit: 'm', desc: 'barnacle width', group: 'shape', vary: 0.5 },
  spacing:   { type: 'number', default: 0.05, min: 0.01, max: 0.3, unit: 'm', desc: 'closest two may be', group: 'shape' },
  polyp:     { type: 'number', default: 0.3, min: 0, max: 1, desc: 'surface texture', group: 'detail' },
  ...colorSchema({ a: '#4a463e', b: '#b0a898', c: '#f0ece0', glow: '#fff0d0' }),
  ...whereDefaults({ atUp: 0.2, atCrevice: 0.5, atEdge: 0.5, atWall: 0.4, atGround: 0.5, atBase: 0.1 }),
};
export const barnaclePresets = { barnacles: {}, pinkCrust: { colorBase: '#6a3040', colorMid: '#e090a0', colorTip: '#ffe0e4', size: 0.04, density: 24 } };
export function createBarnacles(env, skin, params, o = {}) {
  const { THREE } = env, tier = GROWTH_TIERS[o.tier ?? 'desktop']; let P = validateParams(barnacleSchema, params);
  const g = builtGrowth(env, 'barnacles', () => {
    const S = placeColonies(skin, P, o, { salt: 51, cap: 6000 }), rng = mulberry(hashSeed('barnacle', o.seed ?? 1)), B = new Builder({ gpiv: 3, gm: 4, gcol: 3 }), sides = tier.sides + 2;
    for (let i = 0; i < S.count; i++) {
      const n = [S.nrm[i * 3], S.nrm[i * 3 + 1], S.nrm[i * 3 + 2]], c = [S.pos[i * 3] - n[0] * 0.005, S.pos[i * 3 + 1] - n[1] * 0.005, S.pos[i * 3 + 2] - n[2] * 0.005], r = P.size * (0.5 + rng() * 0.8), h = r * (0.7 + rng() * 0.9), seed = rng(), tint = [0.8 + 0.4 * rng(), 0.8 + 0.4 * rng(), 0.8 + 0.4 * rng()];
      const pts = [c, V3.add(c, V3.mul(n, h * 0.5)), V3.add(c, V3.mul(n, h))], rr = [r, r * 0.8, r * 0.55], tilt = [(rng() - 0.5) * 0.3, 0, (rng() - 0.5) * 0.3]; void tilt;
      addTube(B, pts, (m) => rr[m], sides, (m, t) => ({ gpiv: c, gm: [0.3 + 0.7 * t, seed, seed, 0], gcol: tint }), { open: true });
      const top = [pts[2], V3.add(pts[2], V3.mul(n, -h * 0.25))]; addTube(B, top, () => r * 0.4, sides, (m) => ({ gpiv: c, gm: [0.02, seed, seed, 0], gcol: tint }), { open: true });
    }
    const geo = B.toGeometry(THREE), sd = createSolid(env, geo, 'barnacle', { ...P, span: 1, sway: 0, flutter: 0, polypScale: 120 }, { doubleSided: true }); return { list: [sd], tris: geo.index.count / 3, stats: { barnacles: S.count } };
  }, o);
  g.setParams = (patch) => { const Pn = validateParams(barnacleSchema, { ...P, ...patch }), s = changed(['density', 'size', 'spacing', 'atBase', 'atUp', 'atCrevice', 'atEdge', 'atWall', 'atGround', 'minHeight', 'maxHeight'], P, Pn); P = Pn; g.params = P; if (s) g.rebuild(); else g.setCommon(Pn); };
  g.params = P; return g;
}

// ------------------------------------------------------------------------------------------------ sea fans
export const fanSchema = {
  density:   { type: 'number', default: 0.22, min: 0.01, max: 3, unit: '/m2', desc: 'fans per square metre', group: 'shape' },
  size:      { type: 'number', default: 0.7, min: 0.1, max: 3, unit: 'm', desc: 'fan radius', group: 'shape', vary: 0.5 },
  spread:    { type: 'number', default: 1.9, min: 0.8, max: 3.1, unit: 'rad', desc: 'angle of the fan', group: 'shape' },
  ribs:      { type: 'integer', default: 7, min: 3, max: 16, desc: 'main ribs (they fork twice)', group: 'shape' },
  ribWidth:  { type: 'number', default: 0.011, min: 0.002, max: 0.04, unit: 'm', desc: 'rib thickness', group: 'detail' },
  bars:      { type: 'number', default: 14, min: 3, max: 40, desc: 'cross-bars along the radius', group: 'detail' },
  spacing:   { type: 'number', default: 0.8, min: 0.2, max: 3, unit: 'm', desc: 'closest two fans may be', group: 'shape' },
  sway:      { type: 'number', default: 0.9, min: 0, max: 3, desc: 'how much the current bends them', group: 'motion' },
  flutter:   { type: 'number', default: 0.5, min: 0, max: 2, desc: 'ripple', group: 'motion' },
  ...colorSchema({ a: '#6a1a50', b: '#d03a90', c: '#ffa0d0', glow: '#ff70c0' }),
  ...whereDefaults({ atUp: 0.1, atCrevice: 0.3, atEdge: 0.3, atWall: 0.9, atGround: 0.15, atBase: 0, atSky: 0.2 }),
};
export const fanPresets = { fans: {}, orangeFans: { colorBase: '#6a2a10', colorMid: '#f08a30', colorTip: '#ffe0a0', glowColor: '#ffb060' }, purpleFans: { colorBase: '#2a1060', colorMid: '#8a50e0', colorTip: '#e8d0ff', glowColor: '#c090ff', ribs: 9 } };
export function createFans(env, skin, params, o = {}) {
  const { THREE, TSL, wind } = env, tier = GROWTH_TIERS[o.tier ?? 'desktop']; let P = validateParams(fanSchema, params);
  const g = builtGrowth(env, 'fans', () => {
    const S = placeColonies(skin, P, o, { salt: 61, cap: 260 }), rng = mulberry(hashSeed('fan', o.seed ?? 1)), B = new Builder({ gpiv: 3, gm: 4, gcol: 3, gaxis: 3, guv: 2 }), nu = 12, nv = 9, wd = wind.U.wd.value;
    for (let i = 0; i < S.count; i++) {
      const n = [S.nrm[i * 3], S.nrm[i * 3 + 1], S.nrm[i * 3 + 2]], c0 = V3.add([S.pos[i * 3], S.pos[i * 3 + 1], S.pos[i * 3 + 2]], V3.mul(n, 0.03)), R = P.size * (0.6 + 0.8 * rng()), seed = rng(), ph = rng();
      const plane = V3.nrm([wd.x + (rng() - 0.5) * 0.6, 0, wd.y + (rng() - 0.5) * 0.6]), upv = V3.nrm(V3.add(V3.mul(n, 0.35 * (n[1] > 0.7 ? 0.5 : 1)), [0, 1, 0])), side = V3.nrm(V3.cross(upv, plane)), tint = [0.85 + 0.3 * rng(), 0.85 + 0.3 * rng(), 0.85 + 0.3 * rng()];
      const fn = V3.nrm(V3.cross(side, upv)), ids = [];
      for (let a = 0; a <= nu; a++) for (let r = 0; r <= nv; r++) {
        const th = (a / nu - 0.5) * P.spread, rr = r / nv * R, p = V3.add(c0, V3.add(V3.mul(upv, Math.cos(th) * rr), V3.mul(side, Math.sin(th) * rr)));
        ids.push(B.vertex(p, fn, { gpiv: c0, gm: [r / nv, ph, seed, Math.pow(r / nv, 1.2)], gcol: tint, gaxis: side, guv: [a / nu * 2 - 1, r / nv] }));
      }
      for (let a = 0; a < nu; a++) for (let r = 0; r < nv; r++) { const i0 = ids[a * (nv + 1) + r], i1 = ids[(a + 1) * (nv + 1) + r], i2 = ids[(a + 1) * (nv + 1) + r + 1], i3 = ids[a * (nv + 1) + r + 1]; B.quad(i0, i1, i2, i3); }
    }
    const geo = B.toGeometry(THREE), u = commonFan(env, geo, P);
    return { list: [u], tris: geo.index.count / 3, stats: { fans: S.count } };
  }, o);
  g.setParams = (patch) => { const Pn = validateParams(fanSchema, { ...P, ...patch }), s = changed(['density', 'size', 'spread', 'spacing', 'atBase', 'atUp', 'atCrevice', 'atEdge', 'atWall', 'atGround', 'atSky', 'minHeight', 'maxHeight'], P, Pn); P = Pn; g.params = P; if (s) g.rebuild(); else { g.setCommon(Pn); for (const p of g.parts.list) { p.u.ribs.value = Pn.ribs; p.u.ribW.value = Pn.ribWidth; p.u.bars.value = Pn.bars; p.u.span2.value = Pn.spread; p.u.R.value = Pn.size; } } };
  g.params = P; return g;
}
/** the fan's net: radial ribs that fork at two radii, cross-bars, a thick stalk; cut by an alpha test */
function commonFan(env, geo, P) {
  const { THREE, TSL, wind, colliders } = env, { Fn, attribute, positionGeometry, normalGeometry, float, vec3, mix, sin, cos, normalize, cross, dot, abs, clamp, fract, floor, max, varyingProperty, transformNormalToView, faceDirection, positionView, normalViewGeometry: normalView, uniform } = TSL, K = tslKit(TSL), { ss, h31 } = K;
  const hex = (h) => new THREE.Color(h), u = { grow: uniform(0), span: uniform(1), soft: uniform(0.2), stagger: uniform(0.7), sway: uniform(P.sway), flutter: uniform(P.flutter), flutterHz: uniform(1.3), cA: uniform(hex(P.colorBase)), cB: uniform(hex(P.colorMid)), cC: uniform(hex(P.colorTip)), glowC: uniform(hex(P.glowColor)), glow: uniform(P.glow), rim: uniform(P.rim), polyp: uniform(0), polypS: uniform(40), tint: uniform(P.tint), ribs: uniform(P.ribs), ribW: uniform(P.ribWidth), bars: uniform(P.bars), span2: uniform(P.spread), R: uniform(P.size) };
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.7, metalness: 0, side: THREE.DoubleSide }), vN = varyingProperty('vec3', 'fnN'), vU = varyingProperty('vec2', 'fnU'), vG = varyingProperty('vec4', 'fnG');
  mat.positionNode = Fn(() => {
    const pg = positionGeometry, piv = attribute('gpiv', 'vec3'), gm = attribute('gm', 'vec4').toVar(), uv = attribute('guv', 'vec2'), ax = normalize(attribute('gaxis', 'vec3')), t = wind.U.time;
    const rev = clamp(u.grow.mul(float(1).add(u.stagger)).sub(gm.z.mul(u.stagger)).sub(gm.x.mul(0.5)).div(u.soft), 0, 1), rs = ss(0, 1, rev).toVar(), w = wind.at(piv).mul(u.sway).mul(0.0035).toVar(), q = gm.w;
    const p = piv.add(pg.sub(piv).mul(rs)).toVar(); p.addAssign(vec3(w.x, w.y.mul(0.3), w.z).mul(q.mul(q).mul(1.5)).mul(rs)); p.addAssign(ax.mul(sin(t.mul(u.flutterHz).add(gm.y.mul(6.283)).sub(gm.x.mul(5))).mul(u.flutter).mul(0.035).mul(q.mul(q))).mul(rs));
    if (colliders) p.assign(mix(p, colliders.apply(p, 0.03), 0.8)); vN.assign(normalize(normalGeometry)); vU.assign(uv); vG.assign(gm); return p;
  })();
  const rn = varyingProperty('vec3', 'fnN'), ru = varyingProperty('vec2', 'fnU'), rg = varyingProperty('vec4', 'fnG'), a01 = ru.x.mul(0.5).add(0.5), v = ru.y;
  const band = (n, lo, hi) => { const ang = a01.mul(n).add(0.5), d = abs(fract(ang).sub(0.5)).div(n), wA = u.ribW.div(max(v.mul(u.R).mul(u.span2), 0.02)).mul(0.5), line = float(1).sub(ss(wA.mul(0.7), wA, d)); return line.mul(ss(lo, lo + 0.02, v)).mul(float(1).sub(ss(hi, hi + 0.02, v))); };
  const ribs = max(max(band(u.ribs, 0.0, 0.34), band(u.ribs.mul(2), 0.34, 0.68)), band(u.ribs.mul(4), 0.68, 1.1)).toVar();
  const barPhase = v.mul(u.bars).add(h31(vec3(floor(a01.mul(u.ribs.mul(4))), 0, 3.7)).mul(0.5)), barW = u.ribW.mul(0.6).div(u.R).mul(u.bars), bars = float(1).sub(ss(barW.mul(0.5), barW, abs(fract(barPhase).sub(0.5)).div(1))).mul(ss(0.12, 0.2, v)).mul(0.9).toVar();
  const stalk = float(1).sub(ss(0.06, 0.1, v)).mul(float(1).sub(ss(0.1, 0.25, abs(ru.x)))).toVar(), alpha = max(max(ribs, bars), stalk);
  mat.opacityNode = alpha; mat.alphaTest = 0.5; mat.alphaToCoverage = true;
  const base = mix(mix(u.cA, u.cB, ss(0, 0.5, v)), u.cC, ss(0.5, 1, v)).toVar(), tintC = attribute('gcol', 'vec3'), color = mix(base, base.mul(tintC), u.tint).mul(float(0.7).add(ribs.mul(0.4))).toVar();
  const ndv = abs(dot(normalize(normalView), normalize(positionView.negate()))), fres = float(1).sub(ndv).pow(2);
  mat.colorNode = color; mat.emissiveNode = u.glowC.mul(u.glow).mul(ss(0.6, 1, v)).add(color.mul(0.15)).add(u.cC.mul(u.rim).mul(fres)); mat.normalNode = transformNormalToView(normalize(rn)).mul(faceDirection);
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.userData.growth = true; mesh.name = 'growth-fan'; mesh.castShadow = false; mesh.receiveShadow = true;
  return { mesh, material: mat, u };
}

// ------------------------------------------------------------------------------------------------ brain coral
export const brainSchema = {
  density:   { type: 'number', default: 0.25, min: 0.01, max: 3, unit: '/m2', desc: 'brain corals per square metre', group: 'shape' },
  size:      { type: 'number', default: 0.45, min: 0.1, max: 2, unit: 'm', desc: 'diameter', group: 'shape', vary: 0.5 },
  spacing:   { type: 'number', default: 0.7, min: 0.1, max: 3, unit: 'm', desc: 'closest two may be', group: 'shape' },
  squash:    { type: 'number', default: 0.55, min: 0.25, max: 1, desc: 'height relative to the width', group: 'shape' },
  pattern:   { type: 'number', default: 5.5, min: 1.5, max: 20, unit: '/m', desc: 'how fine the grooves are', group: 'detail' },
  depth:     { type: 'number', default: 0.8, min: 0, max: 2, desc: 'groove depth (shading and normals)', group: 'detail' },
  ...colorSchema({ a: '#3a3a10', b: '#8aa030', c: '#d8e8a0', glow: '#e8ffb0' }),
  ...whereDefaults({ atUp: 0.9, atCrevice: 0.2, atEdge: 0, atWall: 0, atGround: 0.4, atBase: 0.1, atSky: 0, gateSky: 0.3 }),
};
export const brainPresets = { brain: {}, mauve: { colorBase: '#3a1a3a', colorMid: '#b060b0', colorTip: '#f0c8f0', glowColor: '#ff90f0' }, ochre: { colorBase: '#4a2a0a', colorMid: '#d08a30', colorTip: '#ffe0a0', glowColor: '#ffc060', pattern: 8 } };
let RD = null;
export function createBrain(env, skin, params, o = {}) {
  const { THREE, TSL } = env, tier = GROWTH_TIERS[o.tier ?? 'desktop']; let P = validateParams(brainSchema, params);
  const g = builtGrowth(env, 'brain', () => {
    const t0 = performance.now(); if (!RD) { const data = grayScott(tier.q < 0.5 ? 96 : 128, tier.q < 0.5 ? 96 : 128, tier.q < 0.5 ? 1500 : 2300), n = tier.q < 0.5 ? 96 : 128; RD = new THREE.DataTexture(data, n, n, THREE.RGBAFormat); RD.wrapS = RD.wrapT = THREE.RepeatWrapping; RD.magFilter = RD.minFilter = THREE.LinearFilter; RD.generateMipmaps = false; RD.needsUpdate = true; }
    const rdMs = Math.round(performance.now() - t0), S = placeColonies(skin, P, o, { salt: 71, cap: 220 }), rng = mulberry(hashSeed('brain', o.seed ?? 1)), B = new Builder({ gpiv: 3, gm: 4, gcol: 3 }), seg = tier.q < 0.5 ? [14, 8] : [26, 14];
    for (let i = 0; i < S.count; i++) {
      const n = [S.nrm[i * 3], S.nrm[i * 3 + 1], S.nrm[i * 3 + 2]], c0 = [S.pos[i * 3], S.pos[i * 3 + 1], S.pos[i * 3 + 2]], R = P.size * 0.5 * (0.6 + 0.8 * rng()), seed = rng(), up = V3.nrm(V3.add(V3.mul(n, 0.4), [0, 1, 0])), [f1, f2] = frameOf(up), tint = [0.85 + 0.3 * rng(), 0.85 + 0.3 * rng(), 0.85 + 0.3 * rng()], ids = [];
      const ctr = V3.add(c0, V3.mul(up, R * P.squash * 0.35));
      for (let a = 0; a <= seg[0]; a++) for (let b = 0; b <= seg[1]; b++) {
        const th = a / seg[0] * Math.PI * 2, ph = b / seg[1] * Math.PI * 0.5, rr = Math.cos(ph), y = Math.sin(ph) * P.squash, d = V3.add(V3.mul(f1, Math.cos(th) * rr), V3.add(V3.mul(f2, Math.sin(th) * rr), V3.mul(up, y))), p = V3.add(ctr, V3.mul(d, R)), nn = V3.nrm(V3.add(V3.mul(V3.add(V3.mul(f1, Math.cos(th) * rr), V3.mul(f2, Math.sin(th) * rr)), 1), V3.mul(up, Math.sin(ph) / Math.max(P.squash, 0.2))));
        ids.push(B.vertex(p, nn, { gpiv: ctr, gm: [b / seg[1] * 0.5 + 0.2, seed, seed, 0], gcol: tint }));
      }
      for (let a = 0; a < seg[0]; a++) for (let b = 0; b < seg[1]; b++) B.quad(ids[a * (seg[1] + 1) + b], ids[(a + 1) * (seg[1] + 1) + b], ids[(a + 1) * (seg[1] + 1) + b + 1], ids[a * (seg[1] + 1) + b + 1]);
    }
    const geo = B.toGeometry(THREE), m = brainMaterial(env, geo, P, RD); return { list: [m], tris: geo.index.count / 3, stats: { brains: S.count, rdMs } };
  }, o);
  g.setParams = (patch) => { const Pn = validateParams(brainSchema, { ...P, ...patch }), s = changed(['density', 'size', 'spacing', 'squash', 'atBase', 'atUp', 'atCrevice', 'atWall', 'atGround', 'gateSky', 'minHeight', 'maxHeight'], P, Pn); P = Pn; g.params = P; if (s) g.rebuild(); else { g.setCommon(Pn); for (const p of g.parts.list) { p.u.pattern.value = Pn.pattern; p.u.depth.value = Pn.depth; } } };
  g.params = P; return g;
}
function brainMaterial(env, geo, P, tex) {
  const { THREE, TSL, wind } = env, { Fn, attribute, positionGeometry, normalGeometry, float, vec2, vec3, mix, normalize, cross, dot, abs, clamp, dFdx, dFdy, varyingProperty, transformNormalToView, faceDirection, positionWorld, normalWorldGeometry: normalWorld, texture, uniform, positionView, normalViewGeometry: normalView, sign } = TSL, K = tslKit(TSL), { ss } = K;
  const hex = (h) => new THREE.Color(h), u = { grow: uniform(0), span: uniform(1), soft: uniform(0.25), stagger: uniform(0.7), cA: uniform(hex(P.colorBase)), cB: uniform(hex(P.colorMid)), cC: uniform(hex(P.colorTip)), glowC: uniform(hex(P.glowColor)), glow: uniform(P.glow), rim: uniform(P.rim), tint: uniform(P.tint), pattern: uniform(P.pattern), depth: uniform(P.depth), sway: uniform(0), flutter: uniform(0), polyp: uniform(0), polypS: uniform(1), flutterHz: uniform(1) };
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.55, metalness: 0 }), vN = varyingProperty('vec3', 'bnN'), vX = varyingProperty('vec3', 'bnX');
  mat.positionNode = Fn(() => {
    const pg = positionGeometry, piv = attribute('gpiv', 'vec3'), gm = attribute('gm', 'vec4'), rev = clamp(u.grow.mul(float(1).add(u.stagger)).sub(gm.z.mul(u.stagger)).div(u.soft), 0, 1), rs = ss(0, 1, rev);
    vN.assign(normalize(normalGeometry)); vX.assign(pg); return piv.add(pg.sub(piv).mul(rs));
  })();
  const rn = normalize(varyingProperty('vec3', 'bnN')).toVar(), rx = varyingProperty('vec3', 'bnX'), q = rx.mul(u.pattern), wgt = rn.abs().pow(4).toVar(), wn = wgt.div(wgt.x.add(wgt.y).add(wgt.z)).toVar();
  const sample = (uv) => texture(tex, uv).x, hgt = sample(q.yz).mul(wn.x).add(sample(q.xz).mul(wn.y)).add(sample(q.xy).mul(wn.z)).toVar(), ridge = ss(0.3, 0.62, hgt).toVar();
  const P3 = positionWorld, dpx = dFdx(P3), dpy = dFdy(P3), dhx = dFdx(hgt), dhy = dFdy(hgt), Nw = normalize(normalWorld), r1 = cross(dpy, Nw), r2 = cross(Nw, dpx), det = dot(dpx, r1), grad = r1.mul(dhx).add(r2.mul(dhy)).mul(sign(det)), bumpN = normalize(abs(det).mul(Nw).sub(grad.mul(u.depth).mul(0.5))).toVar();
  const gtv = attribute('gm', 'vec4').x, base = mix(mix(u.cA, u.cB, ss(0.1, 0.6, ridge)), u.cC, ss(0.55, 1, ridge).mul(0.9)).toVar(), tintC = attribute('gcol', 'vec3'), color = mix(base, base.mul(tintC), u.tint).mul(mix(float(0.55), float(1), ss(0.1, 0.75, hgt))).mul(mix(float(0.65), float(1), ss(0.1, 0.5, gtv))).toVar();
  const ndv = abs(dot(normalize(normalView), normalize(positionView.negate()))), fres = float(1).sub(ndv).pow(3);
  mat.colorNode = color; mat.emissiveNode = u.glowC.mul(u.glow).mul(ridge).mul(0.18).add(u.cC.mul(u.rim).mul(fres)); mat.normalNode = transformNormalToView(bumpN).mul(faceDirection);
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.userData.growth = true; mesh.name = 'growth-brain'; mesh.castShadow = false; mesh.receiveShadow = true; void wind;
  return { mesh, material: mat, u };
}

export { placeColonies, createLeaf, REEF, palFrom, shiftHue, mixHex, ss };
