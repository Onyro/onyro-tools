// Ivy: vines that climb from the ground along the SURFACE of any mesh (paths on the skin's vertex graph that follow up and a wandering heading), branch, and carry leaf cards.
// The stems are one merged tube mesh and the leaves one merged card mesh (two draw calls, two shaders for the whole town); a growth front travels along the vines.
import { mulberry, hashSeed, clamp } from '../util.js';
import { Builder, addTube, V3, frameOf, validateParams, GROWTH_TIERS, mixHex } from './kit.js';
import { createSolid, createLeaf } from './flora.js';
import { createVineGate } from './vine-gate.js';
import { nearestVertex } from '../proximity.js';
// STAGE GATE (Bloom 3): createIvy(env, skin, params, { gate: { A, leafWeight } }) solves the same vines but shows each one by the `stage` of the mesh attributes A (mesh-attributes.js) under it, front by front (vine-gate.js):
// the gated stems and leaves read a per-vertex `gst` instead of the grow uniform. `leafWeight` (default 1.1) is how much the surface's `density` (proximity.js: the foot, the corners, the top) thickens the leaves.

export const ivySchema = {
  vines:       { type: 'integer', default: 150, min: 1, max: 300, desc: 'climbing vines (each starts at the foot of a wall)', group: 'shape' },
  length:      { type: 'number', default: 6.5, min: 0.5, max: 40, unit: 'm', desc: 'how far a main vine climbs', group: 'shape', vary: 0.5 },
  branching:   { type: 'number', default: 0.45, min: 0, max: 1, desc: 'how often a vine splits', group: 'shape' },
  wander:      { type: 'number', default: 0.55, min: 0, max: 1, desc: 'how much the heading wanders (0 = straight up)', group: 'shape' },
  spacing:     { type: 'number', default: 1.1, min: 0.2, max: 4, unit: 'm', desc: 'the least distance between the feet of two vines', group: 'shape' },
  startHeight: { type: 'number', default: 0.9, min: 0.1, max: 5, unit: 'm', desc: 'vines start below this height above the ground', group: 'shape' },
  maxHeight:   { type: 'number', default: 30, min: 0.5, max: 200, unit: 'm', desc: 'vines stop climbing above this height', group: 'shape' },
  thickness:   { type: 'number', default: 0.018, min: 0.003, max: 0.05, unit: 'm', desc: 'stem radius at the foot', group: 'shape' },
  leafSize:    { type: 'number', default: 0.2, min: 0.03, max: 0.5, unit: 'm', desc: 'leaf length', group: 'leaves', vary: 0.4 },
  leafDensity: { type: 'number', default: 22, min: 1, max: 60, unit: '/m', desc: 'leaves per metre of vine', group: 'leaves' },
  leafLift:    { type: 'number', default: 0.55, min: 0, max: 1.4, unit: 'rad', desc: 'how far leaves stand off the wall', group: 'leaves' },
  cluster:     { type: 'number', default: 0, min: 0, max: 1, desc: 'extra leaves round each node, overlapping at varied angles, most toward the foot of the vine (0 = one leaf per node)', group: 'leaves' },
  autumn:      { type: 'number', default: 0.12, min: 0, max: 1, desc: 'share of leaves turning red and gold', group: 'leaves' },
  sway:        { type: 'number', default: 0.8, min: 0, max: 3, desc: 'how much the wind lifts the leaves', group: 'motion' },
  flutter:     { type: 'number', default: 0.5, min: 0, max: 2, desc: 'leaf flutter', group: 'motion' },
  colorBase:   { type: 'color', default: '#244a18', desc: 'leaf colour at the stalk', group: 'colour' },
  colorMid:    { type: 'color', default: '#3a8528', desc: 'leaf colour in the middle', group: 'colour' },
  colorTip:    { type: 'color', default: '#8cc84a', desc: 'leaf colour at the tip', group: 'colour' },
  stemColor:   { type: 'color', default: '#4a3822', desc: 'stem colour', group: 'colour' },
  glow:        { type: 'number', default: 0, min: 0, max: 3, desc: 'emissive glow at the leaf tips', group: 'colour' },
  glowColor:   { type: 'color', default: '#b6ff8a', desc: 'colour of the glow', group: 'colour' },
  rim:         { type: 'number', default: 0.3, min: 0, max: 2, desc: 'back-light on the leaves', group: 'colour' },
  tint:        { type: 'number', default: 0.5, min: 0, max: 1, desc: 'leaf-to-leaf colour variation', group: 'colour' },
};
export const ivyPresets = {
  ivy:       {},
  lushIvy:   { vines: 260, length: 9, leafDensity: 30, leafSize: 0.12, branching: 0.6 },
  autumnIvy: { autumn: 0.8, colorMid: '#9a4a1e', colorTip: '#e0a030', colorBase: '#4a1e10', leafDensity: 14 },
  glowVine:  { colorBase: '#10304a', colorMid: '#1f7aa0', colorTip: '#9affea', glow: 2.2, glowColor: '#7affd8', autumn: 0, leafSize: 0.09, stemColor: '#1a2a30', rim: 0.8 },
  ghostVine: { colorBase: '#7a8a7a', colorMid: '#c8d8c0', colorTip: '#f4fff0', stemColor: '#8a8070', autumn: 0, leafDensity: 10, rim: 0.7 },
};

const rotAbout = (v, k, a) => V3.rot ? V3.rot(v, k, a) : v;
const ROT = (v, k, a) => { const c = Math.cos(a), s = Math.sin(a), d = V3.dot(k, v) * (1 - c), x = V3.cross(k, v); return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d]; };
void rotAbout;

/** climbing paths on the skin: [{ verts: [..], gt0, depth }] */
export function climbPaths(skin, P, tier, seed, startWeight = null) {   // startWeight(c) -> 0..1: an extra weight on where vines start (c = the skin sample cue, with x, y, z)
  const { adj, N: Nrm, P: Pos, cue } = skin, { off, list } = adj, rng = mulberry(hashSeed('ivy-paths', seed)), taken = new Uint8Array(skin.nv), paths = [];
  const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const cand = skin.sample({ density: 3, seed, salt: 11, cap: 6000, weight: (c) => (1 - ss(P.startHeight * 0.6, P.startHeight, c.gh)) * (1 - ss(0.25, 0.6, Math.abs(c.ny))) * (0.3 + 0.7 * ss(0, 0.45, c.ao)) * (c.gh > -0.05 ? 1 : 0) * (startWeight ? startWeight(c) : 1) });
  const order = Array.from({ length: cand.count }, (_, i) => i).sort((a, b) => cand.rnd[a] - cand.rnd[b]), want = Math.max(1, Math.round(P.vines * tier.cap)), keep = [], md = P.spacing ?? 1.1;
  for (const i of order) { if (keep.length >= want) break; const p = [cand.pos[i * 3], cand.pos[i * 3 + 1], cand.pos[i * 3 + 2]]; if (keep.every((j) => (cand.pos[j * 3] - p[0]) ** 2 + (cand.pos[j * 3 + 1] - p[1]) ** 2 + (cand.pos[j * 3 + 2] - p[2]) ** 2 > md * md)) keep.push(i); }
  const nearestVert = (i) => { const t = cand.tri[i]; let best = skin.idx[t * 3], bd = 1e9; for (let k = 0; k < 3; k++) { const v = skin.idx[t * 3 + k], d = (Pos[v * 3] - cand.pos[i * 3]) ** 2 + (Pos[v * 3 + 1] - cand.pos[i * 3 + 1]) ** 2 + (Pos[v * 3 + 2] - cand.pos[i * 3 + 2]) ** 2; if (d < bd) { bd = d; best = v; } } return best; };
  function climb(v0, len, dir0, side, depth, gt0, r, self, parent) {
    const verts = [v0], seen = new Set([v0]); let prev = dir0.slice(), dist = 0, v = v0;
    for (let step = 0; step < 600 && dist < len; step++) {
      const n = [Nrm[v * 3], Nrm[v * 3 + 1], Nrm[v * 3 + 2]], wob = [r() - 0.5, r() - 0.5, r() - 0.5];
      let des = V3.add(V3.add(V3.mul([0, 1, 0], 1.0 - 0.45 * P.wander), V3.mul(prev, 0.9)), V3.add(V3.mul(wob, 2.2 * P.wander), V3.mul(side, 0.35)));
      des = V3.sub(des, V3.mul(n, V3.dot(des, n))); if (V3.len(des) < 1e-3) des = V3.sub(prev, V3.mul(n, V3.dot(prev, n))); des = V3.nrm(des);
      let best = -1, bs = -1e9;
      for (let j = off[v]; j < off[v + 1]; j++) {
        const u = list[j]; if (seen.has(u)) continue; const d = [Pos[u * 3] - Pos[v * 3], Pos[u * 3 + 1] - Pos[v * 3 + 1], Pos[u * 3 + 2] - Pos[v * 3 + 2]], l = V3.len(d) || 1, c = V3.dot(d, des) / l;
        if (c < -0.1) continue; const sc = c - 0.45 * taken[u] + (r() - 0.5) * 0.25 * (0.4 + P.wander); if (sc > bs) { bs = sc; best = u; }
      }
      if (best < 0) break;
      const d = [Pos[best * 3] - Pos[v * 3], Pos[best * 3 + 1] - Pos[v * 3 + 1], Pos[best * 3 + 2] - Pos[v * 3 + 2]], l = V3.len(d); dist += l; prev = V3.nrm(V3.add(V3.mul(prev, 0.6), V3.mul(V3.mul(d, 1 / (l || 1)), 0.4))); v = best; verts.push(v); seen.add(v); if (taken[v] < 250) taken[v]++;
      if (cue[v * 4 + 3] > P.maxHeight) break;
      if (depth < 2 && r() < P.branching * 0.16 * (1 - depth * 0.35) && len - dist > 0.8) { const sd = V3.nrm(V3.cross(n, prev)), sg = r() < 0.5 ? -1 : 1; paths.push({ pending: [v, (len - dist) * (0.45 + 0.4 * r()), V3.nrm(V3.add(prev, V3.mul(sd, sg * 0.9))), V3.mul(sd, sg), depth + 1, gt0 + dist, self] }); }
    }
    return { verts, gt0, depth, len: dist, parent };
  }
  const main = [];
  for (const i of keep) { const mi = main.length, v0 = nearestVert(i), r = mulberry(hashSeed('ivy', (skin.objects[cand.obj[i]].seed ^ (i * 2654435761)) >>> 0)), L = P.length * (0.55 + 0.9 * r()); main.push(climb(v0, L, [0, 1, 0], [0, 0, 0], 0, 0, r, mi, -1)); }
  const out = [...main]; let guard = 0;
  while (paths.length && guard++ < 4000) { const q = paths.shift(); if (!q.pending) continue; const [v0, len, dir, side, depth, gt0, par] = q.pending, r = mulberry(hashSeed('ivy-b', v0 * 31 + depth + guard)); out.push(climb(v0, len, dir, side, depth, gt0, r, out.length, par)); }
  return out;
}

export function createIvy(env, skin, params, o = {}) {
  const { THREE } = env, P0 = validateParams(ivySchema, params), tier = GROWTH_TIERS[o.tier ?? 'desktop'], seed = o.seed ?? 1;
  const state = { P: P0, parts: null, grow: 0, to: 0, t0: 0, dur: 4, anim: false }, group = new THREE.Group(); group.name = 'growth-ivy'; group.userData.growth = true;
  const api = { id: 'ivy', group, tris: 0, stats: {} };
  function build() {
    const P = state.P, t0 = performance.now(), rng = mulberry(hashSeed('ivy', seed)), paths = climbPaths(skin, P, tier, seed, o.startWeight);
    const gate = o.gate, gst = gate ? { gst: 1 } : {}, stems = new Builder({ gpiv: 3, gm: 4, gcol: 3, ...gst }), leaves = new Builder({ gpiv: 3, gm: 4, gcol: 3, gaxis: 3, guv: 2, ...gst }), ds = Math.max(0.07, 0.1 / Math.sqrt(tier.q + 0.2)), sides = tier.sides > 4 ? 5 : 4; let span = 0, nLeaf = 0, nStem = 0;
    const gitems = paths.map((p) => ({ parent: p.parent ?? -1, gt0: p.gt0, pd: new Float32Array(0), av: new Int32Array(0), s0: 0, s1: 0, l0: 0, l1: 0 })), dens = gate ? gate.A.vertex('density') : null, LW = gate?.leafWeight ?? 1.1;
    for (let pi = 0; pi < paths.length; pi++) {
      const path = paths[pi], vs = path.verts; if (vs.length < 3) continue;
      const gi = gitems[pi];
      if (gate) {
        const pd = new Float32Array(vs.length), av = new Int32Array(vs.length), A = gate.A; let ac = path.gt0, last = 0;
        for (let k = 0; k < vs.length; k++) { const v = vs[k]; if (k) ac += Math.hypot(skin.P[v * 3] - skin.P[vs[k - 1] * 3], skin.P[v * 3 + 1] - skin.P[vs[k - 1] * 3 + 1], skin.P[v * 3 + 2] - skin.P[vs[k - 1] * 3 + 2]); pd[k] = ac; const nv = nearestVertex(A, skin.P[v * 3], skin.P[v * 3 + 1], skin.P[v * 3 + 2], gate.reach ?? 4); av[k] = nv >= 0 ? nv : last; last = av[k]; }
        gi.pd = pd; gi.av = av; gi.l0 = leaves.n;
      } const r0 = P.thickness * Math.pow(0.62, path.depth), pr = mulberry(hashSeed('ivy-p', vs[0] * 13 + path.depth)), phase0 = pr();
      // control points: the vertices pulled off the surface by the stem radius; a light smoothing, then a Catmull-Rom through them
      let C = vs.map((v) => ({ p: [skin.P[v * 3], skin.P[v * 3 + 1], skin.P[v * 3 + 2]], n: [skin.N[v * 3], skin.N[v * 3 + 1], skin.N[v * 3 + 2]] }));
      for (let it = 0; it < 2; it++) C = C.map((c, i) => (i === 0 || i === C.length - 1 ? c : { p: V3.add(V3.mul(c.p, 0.6), V3.mul(V3.add(C[i - 1].p, C[i + 1].p), 0.2)), n: c.n }));
      const off = r0 + 0.006, Q = C.map((c) => V3.add(c.p, V3.mul(c.n, off))), pts = [], nrms = [], dist = []; let acc = 0;
      for (let i = 0; i < Q.length - 1; i++) {
        const p0 = Q[Math.max(i - 1, 0)], p1 = Q[i], p2 = Q[i + 1], p3 = Q[Math.min(i + 2, Q.length - 1)], segL = V3.len(V3.sub(p2, p1)), m = Math.max(1, Math.round(segL / ds));
        for (let k = 0; k < m; k++) { const t = k / m, t2 = t * t, t3 = t2 * t, q = [0, 1, 2].map((c) => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3)); if (pts.length) acc += V3.len(V3.sub(q, pts[pts.length - 1])); pts.push(q); nrms.push(V3.nrm(V3.add(V3.mul(C[i].n, 1 - t), V3.mul(C[i + 1].n, t)))); dist.push(path.gt0 + acc); }
      }
      pts.push(Q[Q.length - 1]); nrms.push(C[C.length - 1].n); dist.push(path.gt0 + acc + V3.len(V3.sub(Q[Q.length - 1], pts[pts.length - 2]))); if (pts.length < 3) continue;
      span = Math.max(span, dist[dist.length - 1]); const total = acc + 1e-6;
      gi.s0 = stems.n; addTube(stems, pts, (i, t) => r0 * (1 - 0.55 * t), sides, (i) => ({ gpiv: pts[i], gm: [dist[i], phase0, phase0, 0], gcol: [1, 1, 1] }), { closeEnd: true, round: 0.6 }); gi.s1 = stems.n; nStem += pts.length;
      // leaves along the vine, alternating sides
      let carry = rng() * 0.5, side = rng() < 0.5 ? -1 : 1;
      for (let i = 1; i < pts.length - 1; i++) {
        const seg = V3.len(V3.sub(pts[i], pts[i - 1])); carry += seg * P.leafDensity * tier.q ** 0.5 * (dens ? 0.4 + LW * dens[gi.av[Math.min(vs.length - 1, Math.round(i / (pts.length - 1) * (vs.length - 1)))]] : 1); const tt = (dist[i] - path.gt0) / total;
        while (carry >= 1) {
          carry -= 1; const nC = 1 + Math.floor(P.cluster * Math.max(0, 1.5 - tt) * 2.2 * rng());   // a cluster at the node: more and bigger leaves toward the foot of the vine, overlapping at varied angles
          for (let cl = 0; cl < nC; cl++) {
          side = -side; const lr = mulberry(hashSeed('leaf', (vs[0] * 7919 + i * 131 + nLeaf) >>> 0)), n = nrms[i], tan = V3.nrm(V3.sub(pts[i + 1], pts[i - 1])), s = P.leafSize * (0.65 + 0.7 * lr()) * (1 - 0.3 * tt) * (path.depth ? 0.85 : 1) * (cl ? 0.55 + 0.5 * lr() : 1);
          let lat = V3.nrm(V3.sub(V3.cross(n, tan), V3.mul(n, 0))); lat = V3.mul(lat, side); const yaw = (lr() - 0.5) * 1.6 + (cl ? (lr() < 0.5 ? -1 : 1) * (0.5 + 0.7 * lr()) : 0), tilt = P.leafLift * (0.4 + 0.9 * lr()) * (cl ? 1.25 : 1);
          let a = V3.nrm(V3.add(V3.mul(tan, Math.sin(yaw) * 0.9 + (lr() - 0.5) * 0.6), V3.mul(lat, Math.cos(yaw)))); a = V3.sub(a, V3.mul(n, V3.dot(a, n))); a = V3.nrm(V3.add(V3.mul(a, Math.cos(tilt)), V3.mul(n, Math.sin(tilt))));
          const b = V3.nrm(V3.cross(a, n)), nl = V3.nrm(V3.cross(b, a)), piv = V3.add(V3.add(pts[i], V3.mul(n, 0.004 + 0.006 * cl)), V3.mul(tan, cl ? (lr() - 0.5) * s * 0.6 : 0)), hue = lr(), au = lr() < P.autumn ? 1 : 0, tintC = au ? [1.7 + 0.5 * hue, 0.75 + 0.3 * hue, 0.55] : [0.85 + 0.35 * hue, 0.95 + 0.15 * lr(), 0.8 + 0.3 * lr()], phase = lr(), gtL = dist[i] + 0.05 * span * 0 + 0.12;
          const rows = [0, 0.5, 1], ids = [];
          for (const v of rows) for (const u of [-1, 1]) {
            const base = V3.add(piv, V3.mul(a, s * v)), droop = V3.mul(n, -s * 0.28 * v * v + s * 0.08 * v * (1 - v)), q = V3.add(V3.add(base, droop), V3.mul(b, u * s * 0.5 * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(v + 0.1, 1)) ** 0.5)));
            ids.push(leaves.vertex(q, nl, { gpiv: piv, gm: [gtL, phase, hue, 0], gcol: tintC, gaxis: b, guv: [u, v] }));
          }
          leaves.quad(ids[0], ids[1], ids[3], ids[2]); leaves.quad(ids[2], ids[3], ids[5], ids[4]); nLeaf++;
          }
        }
      }
      gi.l1 = leaves.n;
    }
    const t1 = performance.now(); span = Math.max(span, 1);
    const stemGeo = stems.toGeometry(THREE), leafGeo = leaves.toGeometry(THREE), gated = { gated: !!gate };
    if (gate) for (const g of [stemGeo, leafGeo]) g.attributes.gst.setUsage(THREE.DynamicDrawUsage);
    const st = createSolid(env, stemGeo, 'stem', { colorBase: P.stemColor, colorMid: P.stemColor, colorTip: mixHex(P.stemColor, '#7a9a4a', 0.35), span, sway: 0, flutter: 0, rim: 0.05, tint: 0 }, gated), lf = createLeaf(env, leafGeo, { ...P, span, leafShape: 0, vein: 0.6 }, gated);
    api.gate = gate ? createVineGate(gitems, { stems: stemGeo, leaves: leafGeo }, gate.A.vertex('stage')) : null;
    for (const m of [st, lf]) m.u.grow.value = state.grow;
    state.parts = { st, lf, stemGeo, leafGeo }; group.add(st.mesh, lf.mesh); api.tris = (stemGeo.index.count + leafGeo.index.count) / 3; api.stats = { vines: paths.length, leaves: nLeaf, stemRings: nStem, span: +span.toFixed(1), pathsMs: Math.round(t1 - t0), geoMs: Math.round(performance.now() - t1) }; api.span = span;
  }
  function disposeParts() { const p = state.parts; if (!p) return; group.remove(p.st.mesh, p.lf.mesh); p.stemGeo.dispose(); p.leafGeo.dispose(); p.st.material.dispose(); p.lf.material.dispose(); state.parts = null; }
  build(); if (o.grown === false) setGrow(0); else setGrow(1);
  function setGrow(v) { state.grow = v; if (state.parts) for (const m of [state.parts.st, state.parts.lf]) m.u.grow.value = v; }
  Object.assign(api, {
    setParams(patch) {
      const Pn = validateParams(ivySchema, { ...state.P, ...patch }), structural = ['vines', 'length', 'branching', 'wander', 'startHeight', 'maxHeight', 'thickness', 'leafSize', 'leafDensity', 'leafLift', 'autumn', 'cluster'].some((k) => Pn[k] !== state.P[k]); state.P = Pn;
      if (structural) { disposeParts(); build(); setGrow(state.grow); } else { const p = state.parts; p.lf.setParams({ colorBase: Pn.colorBase, colorMid: Pn.colorMid, colorTip: Pn.colorTip, glow: Pn.glow, glowColor: Pn.glowColor, rim: Pn.rim, sway: Pn.sway, flutter: Pn.flutter, tint: Pn.tint }); p.st.setParams({ colorBase: Pn.stemColor, colorMid: Pn.stemColor }); }
    },
    grow(on = true, dur = 4, t = api.time ?? 0) { state.to = on ? 1 : 0; state.from = state.grow; state.t0 = t; state.dur = dur; state.anim = true; },
    update(camera, t) { api.time = t; if (state.anim) { const x = Math.min(1, (t - state.t0) / state.dur), v = state.from + (state.to - state.from) * (1 - (1 - x) ** 2); setGrow(v); state.anim = x < 1; } },
    step() {}, get params() { return state.P; }, dispose() { disposeParts(); group.removeFromParent(); },
  });
  return api;
}
