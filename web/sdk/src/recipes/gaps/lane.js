// Gap recipe 7: CYCLADIC LANES. A lane drawn along any path: grey flagstones laid in rows with whitewashed joints between them, steps where the slope demands (long low treads, whitewashed risers), and low limewashed parapet walls with rounded tops on one side or both. The grime at the foot of the walls and in the joints follows the age of the place: the page's Age & Wear layer (env.wear, sdk/src/wear) when it has one, else the lane's own `age` knob. The flags are the Library's granite; the lime is drawn here, one small node material. const lane = GAPS['gap-lane'].create(env, { params, path: [[x, y, z],...] }) a drawn stroke in world metres; without one, a default lane that climbs `rise` over `length` lane.wallFrames() -> [{ origin, right, up, normal, w, h }] the parapets as wall frames, so a climber (botany.flowers.climber) can grow up them Detail: the lane is cut into chunks; each chunk is a THREE.LOD of its hero level (every flag, the joints, the rounded caps) and a low level (one ribbon, coarse walls).
import { N, I, C, E, makeGap, mulberry, hashSeed, TAU, clamp } from './kit.js';
import { compileStack, projectKit, STACKS, stackByRole, roleSurface } from '../../shading/index.js';

export const schema = {
  width:    N(2.4, 1, 6, 'width of the lane between the walls', 'shape', { unit: 'm', vary: 0.08 }),
  length:   N(16, 2, 200, 'length of the default lane (a drawn path sets its own)', 'shape', { unit: 'm', vary: 0 }),
  rise:     N(2.6, -20, 20, 'how far the default lane climbs over its length', 'shape', { unit: 'm', vary: 0 }),
  bend:     N(0.3, 0, 1, 'how much the default lane winds', 'shape', { vary: 0 }),
  flag:     N(0.55, 0.2, 1.4, 'typical size of a flagstone', 'shape', { unit: 'm', vary: 0.1 }),
  flagVar:  N(0.4, 0, 0.8, 'how much the flagstones differ in size', 'shape', { vary: 0.1 }),
  joint:    N(0.035, 0.008, 0.1, 'width of the joints between the flags', 'shape', { unit: 'm', vary: 0.1 }),
  outline:  N(1, 0, 1, 'how white the joints are painted (0 grey mortar, 1 fresh whitewash)', 'surface', { vary: 0.1 }),
  uneven:   N(0.012, 0, 0.05, 'how far the flags sit proud or tilt', 'shape', { unit: 'm', vary: 0.2 }),
  stepAt:   N(0.1, 0.03, 0.6, 'the grade above which the lane is built as steps', 'shape', { vary: 0 }),
  riser:    N(0.14, 0.06, 0.22, 'height of one step', 'shape', { unit: 'm', vary: 0.08 }),
  nosing:   N(1, 0, 1, 'whitewash on the risers', 'surface', { vary: 0.1 }),
  walls:    E('both', ['none', 'left', 'right', 'both'], 'parapet walls along the lane', 'shape', { vary: 0 }),
  wallH:    N(0.8, 0.3, 1.6, 'height of the parapet walls', 'shape', { unit: 'm', vary: 0.1 }),
  wallT:    N(0.4, 0.2, 0.8, 'thickness of the walls (the rounded top is half of it)', 'shape', { unit: 'm', vary: 0.08 }),
  lumpy:    N(0.45, 0, 1, 'how hand-made the walls are: soft bulges in the lime', 'shape', { vary: 0.2 }),
  age:      N(0.45, 0, 1, 'grime at the foot of the walls and in the joints (the Age & Wear layer drives it when the page has one)', 'surface', { vary: 0.2 }),
  grimeH:   N(0.35, 0.05, 1, 'how high the grime climbs the walls', 'surface', { unit: 'm', vary: 0.2 }),
  chunk:    N(12, 4, 40, 'length of one chunk of lane (one LOD each)', 'detail', { unit: 'm', vary: 0 }),
  lod:      N(45, 10, 200, 'distance where a chunk switches to its low level', 'detail', { unit: 'm', vary: 0 }),
  colorFlag: C('#86837e', 'the flagstones'),
  colorLime: C('#f3f0e8', 'the whitewash'),
  colorGrime: C('#6d6153', 'grime and splashed earth'),
};

/* The recipe contract. */
export const contract = {
  format: 'recipe-contract/1',
  reads: ['wet'],
  writes: [],
  knobs: 'schema',
  materials: { flag: 'rock-granite', limewash: 'plaster' },
  parts: [],
  size_m: [2, 200],
  detail: { far: null, low: 'THREE.LOD per chunk: one ribbon, coarse walls', mid: null, hero: 'every flag, the whitewashed joints and risers, rounded wall caps' },
};

const hash = (a, b = 0) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const vnoise = (x, k) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return (hash(i, k) * (1 - u) + hash(i + 1, k) * u) * 2 - 1; };
const DS = 0.2;

/** the default path: along +x, winding by `bend`, flat at both ends and climbing `rise` in the middle (so both a ramp and steps show) */
export function defaultPath(P) {
  const n = Math.max(2, Math.round(P.length / 1)), pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n, u = clamp((t - 0.25) / 0.5, 0, 1), sm = u * u * (3 - 2 * u); pts.push([t * P.length - P.length / 2, P.rise * sm, Math.sin(t * Math.PI * 1.3) * P.bend * P.length * 0.12]); }
  return pts;
}

/** the path resampled every DS metres: s, the centre line, the side vector (left), the ground and the lane's own height (stepped where the grade passes stepAt), the step edges */
export function laneFrame(path, P) {
  const seg = [], X = [], Y = [], Z = [], S = []; let tot = 0;
  for (let i = 1; i < path.length; i++) { const a = path[i - 1], b = path[i], l = Math.hypot(b[0] - a[0], b[2] - a[2]); seg.push(l); tot += l; }
  const n = Math.max(2, Math.round(tot / DS)); let k = 0, acc = 0;
  for (let i = 0; i <= n; i++) {
    const s = i / n * tot; while (k < seg.length - 1 && acc + seg[k] < s) { acc += seg[k]; k++; }
    const t = seg[k] > 0 ? clamp((s - acc) / seg[k], 0, 1) : 0, a = path[k], b = path[k + 1];
    S.push(s); X.push(a[0] + (b[0] - a[0]) * t); Y.push(a[1] + (b[1] - a[1]) * t); Z.push(a[2] + (b[2] - a[2]) * t);
  }
  const NX = [], NZ = [];
  for (let i = 0; i <= n; i++) { const a = Math.max(0, i - 1), b = Math.min(n, i + 1), dx = X[b] - X[a], dz = Z[b] - Z[a], l = Math.hypot(dx, dz) || 1; NX.push(-dz / l); NZ.push(dx / l); }
  const w = Math.max(1, Math.round(1 / DS)), YL = new Array(n + 1), edges = [];
  let cur = Y[0];
  for (let i = 0; i <= n; i++) {
    const a = Math.max(0, i - w), b = Math.min(n, i + w), g = Math.abs(Y[b] - Y[a]) / Math.max(S[b] - S[a], 1e-3);
    if (g < P.stepAt) cur = Y[i];
    else { while (Y[i] - cur >= P.riser) cur += P.riser; while (cur - Y[i] >= P.riser) cur -= P.riser; }
    YL[i] = cur; if (i > 0 && Math.abs(YL[i] - YL[i - 1]) > 0.03) edges.push(i);
  }
  return { n, S, X, Y, Z, NX, NZ, YL, edges, length: tot };
}

/** one chunk of lane [i0, i1] as plain arrays: { flag: { position, bed, index }, lime: { position, info, index } }. q: 1 hero, below 0.5 the low level (no flags, coarse walls). */
export function buildLaneChunk(F, P, i0, i1, seed, q = 1) {
  const rng = mulberry(hashSeed('lane:' + i0, seed)), fp = [], fb = [], fi = [], lp = [], li = [], lx = [];
  const at = (s, u) => { const x = clamp(s / DS, 0, F.n), i = Math.min(Math.floor(x), F.n - 1), t = x - i; return [F.X[i] + (F.X[i + 1] - F.X[i]) * t + (F.NX[i] + (F.NX[i + 1] - F.NX[i]) * t) * u, F.Z[i] + (F.Z[i + 1] - F.Z[i]) * t + (F.NZ[i] + (F.NZ[i + 1] - F.NZ[i]) * t) * u, i, t]; };
  const ylAt = (s, lo, hi) => { const x = clamp(s / DS, lo, hi), i = Math.min(Math.floor(x), hi - 1 < lo ? lo : hi - 1), t = x - i; return i + 1 <= hi ? F.YL[i] + (F.YL[i + 1] - F.YL[i]) * t : F.YL[i]; };
  const L = (x, y, z, kind, h) => { lp.push(x, y, z); lx.push(kind, h); return lp.length / 3 - 1; };
  const W = P.width, top = 0.045, flagT = 0.05;
  // the stretches between step edges: flat treads or ramps; each gets its bed of lime (the joints show it) and, at the hero level, its flags
  const cuts = [i0, ...F.edges.filter((e) => e > i0 && e < i1), i1];
  for (let c = 0; c < cuts.length - 1; c++) {
    const a = cuts[c], b = cuts[c + 1], sa = F.S[a], sb = F.S[b], every = q < 0.5 ? 5 : 1, ring = [];
    const bedY = q < 0.5 ? top : top - 0.012, kind = q < 0.5 ? 3 : 0;
    for (let i = a; i <= b; i += every) ring.push(i); if (ring[ring.length - 1] !== b) ring.push(b);
    const base = lp.length / 3;
    for (const i of ring) { const yl = i === b && b !== a ? F.YL[Math.max(a, b - 1)] : F.YL[i]; for (const u of [-W / 2 - 0.02, W / 2 + 0.02]) L(F.X[i] + F.NX[i] * u, yl + bedY, F.Z[i] + F.NZ[i] * u, kind, 0); }
    for (let r = 0; r < ring.length - 1; r++) { const p = base + r * 2; li.push(p, p + 2, p + 1, p + 1, p + 2, p + 3); }
    if (q < 0.5) continue;
    // rows of flags across the lane, each row split into flags of different widths; corners jittered, every flag inset by half a joint, lifted and tilted a little
    let s = sa + P.joint * 0.5;
    while (s < sb - P.joint) {
      const len = Math.min(P.flag * (1 + (rng() * 2 - 1) * P.flagVar * 0.6), sb - s - P.joint * 0.5); if (len < 0.12) break;
      const kN = Math.max(1, Math.round(W / (P.flag * (0.8 + 0.6 * rng())))), cutsU = [-W / 2];
      for (let k = 1; k < kN; k++) cutsU.push(-W / 2 + W * (k + (rng() - 0.5) * P.flagVar * 0.7) / kN); cutsU.push(W / 2);
      for (let k = 0; k < kN; k++) {
        const u0 = cutsU[k], u1 = cutsU[k + 1], j = P.flag * 0.07, cs = [[s, u0], [s + len, u0], [s + len, u1], [s, u1]].map(([ss, uu], m) => [ss + (m === 0 || m === 3 ? (ss > sa + 0.01 ? (rng() - 0.5) * j : 0) : (ss < sb - 0.01 ? (rng() - 0.5) * j : 0)), uu + (Math.abs(Math.abs(uu) - W / 2) > 0.01 ? (rng() - 0.5) * j : 0)]);
        const cx = cs.reduce((t, p) => t + p[0], 0) / 4, cu = cs.reduce((t, p) => t + p[1], 0) / 4, inset = cs.map(([ss, uu]) => { const dx = cx - ss, du = cu - uu, d = Math.hypot(dx, du) || 1; return [ss + dx / d * P.joint * 0.7, uu + du / d * P.joint * 0.7]; });
        const lift = rng() * P.uneven, tx = (rng() - 0.5) * P.uneven * 1.5, tu = (rng() - 0.5) * P.uneven * 1.5, h = hash(Math.round(cx * 97), Math.round(cu * 89) + seed) * 0.98 + 0.01, b0 = fp.length / 3;
        const pts = inset.map(([ss, uu]) => { const [x, z] = at(ss, uu); return [x, ylAt(ss, a, Math.max(a, b - 1)) + top + lift + tx * (ss - cx) / Math.max(len, 0.1) + tu * (uu - cu) / Math.max(W / kN, 0.1), z]; });
        for (const p of pts) { fp.push(p[0], p[1], p[2]); fb.push(h, 0.5); }
        for (const p of pts) { fp.push(p[0], p[1] - flagT, p[2]); fb.push(h, 0.04); }
        fi.push(b0, b0 + 2, b0 + 1, b0, b0 + 3, b0 + 2);
        for (let m = 0; m < 4; m++) { const m1 = (m + 1) % 4, t0 = b0 + m, t1 = b0 + m1, d0 = b0 + 4 + m, d1 = b0 + 4 + m1; fi.push(t0, t1, d0, t1, d1, d0); }
      }
      s += len + P.joint;
    }
  }
  // the risers: whitewashed faces at each step edge, across the lane and into the walls
  for (const e of F.edges) {
    if (e <= i0 || e > i1) continue;
    const lo = Math.min(F.YL[e - 1], F.YL[e]), hi = Math.max(F.YL[e - 1], F.YL[e]), b0 = lp.length / 3;
    for (const u of [-W / 2 - 0.05, W / 2 + 0.05]) { L(F.X[e] + F.NX[e] * u, lo + top - 0.02, F.Z[e] + F.NZ[e] * u, 1, 0); L(F.X[e] + F.NX[e] * u, hi + top, F.Z[e] + F.NZ[e] * u, 1, hi - lo); }
    const up = F.YL[e] > F.YL[e - 1]; if (up) li.push(b0, b0 + 2, b0 + 1, b0 + 1, b0 + 2, b0 + 3); else li.push(b0, b0 + 1, b0 + 2, b0 + 1, b0 + 3, b0 + 2);
  }
  // the parapets: a swept profile, straight sides and a rounded top, soft bulges along the length; the top follows the ground, the foot follows the steps
  const sides = P.walls === 'both' ? [-1, 1] : P.walls === 'left' ? [1] : P.walls === 'right' ? [-1] : [], T = P.wallT, Hc = Math.max(P.wallH - T / 2, 0.1), capN = q < 0.5 ? 2 : 7, every = q < 0.5 ? 5 : 2;
  for (const sd of sides) {
    const u0 = sd * (W / 2 + T / 2), prof = [[u0 - sd * T / 2, -1], [u0 - sd * T / 2, Hc]];
    for (let k = 1; k < capN; k++) { const ang = Math.PI - k / capN * Math.PI; prof.push([u0 + sd * Math.cos(ang) * T / 2, Hc + Math.sin(ang) * T / 2]); }
    prof.push([u0 + sd * T / 2, Hc], [u0 + sd * T / 2, -1]);
    const rings = []; for (let i = i0; i <= i1; i += every) rings.push(i); if (rings[rings.length - 1] !== i1) rings.push(i1);
    const base = lp.length / 3, np = prof.length, ph = sd * 13.7 + seed;
    for (const i of rings) {
      const foot = Math.min(F.YL[Math.max(0, i - 1)], F.YL[i], F.YL[Math.min(F.n, i + 1)]) - 0.03, topY = F.Y[i];
      const bulge = P.lumpy * (0.025 * vnoise(F.S[i] * 1.3 + ph, 3) + 0.012 * vnoise(F.S[i] * 4.1 + ph, 5)), dh = P.lumpy * 0.04 * vnoise(F.S[i] * 0.6 + ph, 7);
      for (const [u, hgt] of prof) {
        const out = (Math.abs(u - u0) > 1e-4 ? Math.sign(u - u0) : 0) * bulge, uu = u + out, y = hgt < 0 ? foot - 0.25 : topY + top + hgt + dh;
        L(F.X[i] + F.NX[i] * uu, Math.max(y, hgt < 0 ? -1e9 : foot), F.Z[i] + F.NZ[i] * uu, 2, Math.max(0, y - (F.YL[i] + top)));
      }
    }
    for (let r = 0; r < rings.length - 1; r++) for (let k = 0; k < np - 1; k++) { const a0 = base + r * np + k, b0 = a0 + 1, c0 = a0 + np, d0 = c0 + 1; if (sd > 0) li.push(a0, c0, b0, b0, c0, d0); else li.push(a0, b0, c0, b0, d0, c0); }
    for (const [r, flip] of [[0, sd < 0], [rings.length - 1, sd > 0]]) { const c0 = base + r * np; for (let k = 1; k < np - 2; k++) { if (flip) li.push(c0, c0 + k, c0 + k + 1); else li.push(c0, c0 + k + 1, c0 + k); } }
  }
  return { flag: { position: new Float32Array(fp), bed: new Float32Array(fb), index: new Uint32Array(fi) }, lime: { position: new Float32Array(lp), info: new Float32Array(lx), index: new Uint32Array(li) } };
}

/** the flagstones in the Library's granite (STACKS['rock-granite']): each flag its own shade from its hash, the joints' sides as crevice; little lichen where people walk */
function flagMaterial(THREE, TSL, U, env) {
  const { attribute, float, vec3, mix, smoothstep } = TSL, W = projectKit(TSL).world(), a = attribute('aBed', 'vec2'), h = a.x, side = a.y;
  const shade = mix(vec3(U.flag).mul(0.82), vec3(U.flag).mul(1.12), h), crevice = float(1).sub(smoothstep(0.0, 0.14, side)).toVar();
  const S = stackByRole({ THREE, TSL, shadingLayers: env?.shadingLayers }, 'stone:granite', STACKS['rock-granite'], { p: W.p, n: W.n, toView: W.toView, inputs: { bedColour: shade, ledge: float(0), crevice, convex: float(0), soil: float(0), mossWhere: crevice.mul(U.age).mul(0.6), mossA: vec3(0.2, 0.26, 0.12), mossB: vec3(0.42, 0.48, 0.2), dustColour: vec3(U.grime), strataAxis: vec3(0, 1.1, 0) } });
  try { S.set?.('lichen-colour.amount', 0.1); S.set?.('orange.amount', 0.05); } catch (e) { void e; }
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.8, metalness: 0 }); mat.name = 'gap-lane-flags';
  mat.colorNode = S.color; if (S.normalView) mat.normalNode = S.normalView; if (S.roughness) mat.roughnessNode = S.roughness; mat.userData.stack = S;
  const wet = env?.attrs?.field ? env.attrs.field('wet', W.p) : null; if (wet) { const k = wet.clamp(0, 1).toVar(); mat.colorNode = S.color.mul(mix(float(1), float(0.55), k)); mat.roughnessNode = mix(mat.roughnessNode ?? float(0.8), float(0.25), k); }
  return mat;
}
/** the lime: whitewash with soft brush variation; grime rising from the foot of the walls and settling in the joints, by the age of the place; risers by the nosing knob */
export function limeMaterial(THREE, TSL, U, env) {
  const { attribute, float, vec3, mix, smoothstep, positionWorld, mx_noise_float, clamp: tc } = TSL, info = attribute('aInfo', 'vec2'), kind = info.x, hgt = info.y, p = positionWorld;
  const n1 = mx_noise_float(p.mul(2.3)).toVar(), n2 = mx_noise_float(p.mul(0.7).add(7.1)).toVar(), W = projectKit(TSL).world();
  // the whitewash is the Library's plaster by role (plaster:white), tinted by the lane's lime knob; without it, the lane's own lime
  const R = roleSurface({ THREE, TSL, shadingLayers: env?.shadingLayers }, 'plaster:white', { p: W.p, n: W.n, toView: W.toView, tint: U.lime }), lime = R ? R.color : vec3(U.lime).mul(float(0.95).add(n1.mul(0.035)).add(n2.mul(0.02)));
  const isJoint = float(1).sub(smoothstep(0.5, 0.6, kind)), isRiser = smoothstep(0.5, 0.6, kind).mul(float(1).sub(smoothstep(1.5, 1.6, kind))), isLow = smoothstep(2.5, 2.6, kind);
  const jointCol = mix(vec3(U.flag).mul(0.75), lime, U.outline), riserCol = mix(vec3(U.flag).mul(0.9), lime, U.nosing);
  let base = mix(mix(lime, jointCol, isJoint), riserCol, isRiser); base = mix(base, vec3(U.flag), isLow);
  const age = U.age, foot = float(1).sub(smoothstep(float(0), U.grimeH, hgt.add(n1.mul(0.06)))), grime = tc(foot.mul(age).mul(float(0.75).add(n2.mul(0.35))).add(isJoint.mul(age).mul(0.3)), 0, 0.85);
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.92, metalness: 0 }); mat.name = 'gap-lane-lime';
  mat.colorNode = mix(base, vec3(U.grime), grime);
  if (R) { const wall = float(1).sub(isJoint).sub(isRiser).sub(isLow).clamp(0, 1); if (R.normalView) mat.normalNode = R.normalView; if (R.roughness) mat.roughnessNode = mix(float(0.92), R.roughness, wall); mat.userData.stack = R.stack; }
  const wet = env?.attrs?.field ? env.attrs.field('wet', p) : null; if (wet) mat.colorNode = mat.colorNode.mul(mix(float(1), float(0.78), wet.clamp(0, 1)));
  return mat;
}

const ease = (x) => { x = clamp(x, 0, 1); return 1 - Math.pow(1 - x, 3); };
export function create(env, o = {}) {
  const { THREE, TSL } = env, P = lane.validate(o.params ?? {}), seed = o.seed ?? P.seed ?? 1, group = new THREE.Group(), pl0 = o.placements?.[0] ?? {}, col = (h) => new THREE.Color(h);
  const path = o.path ?? pl0.path ?? defaultPath(P), F = laneFrame(path, P);
  // the age of the place: the page's Age & Wear layer drives it when there is one
  const U = { flag: TSL.uniform(col(P.colorFlag)), lime: TSL.uniform(col(P.colorLime)), grime: TSL.uniform(col(P.colorGrime)), outline: TSL.uniform(P.outline), nosing: TSL.uniform(P.nosing), grimeH: TSL.uniform(P.grimeH), age: env.wear?.U?.age ?? TSL.uniform(P.age) };
  const flagMat = flagMaterial(THREE, TSL, U, env), limeMat = limeMaterial(THREE, TSL, U, env), geos = [], chunks = [];
  const mesh = (a, mat, attr, size) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a.position, 3)); g.setAttribute(attr, new THREE.BufferAttribute(a[size], 2)); g.setIndex(new THREE.BufferAttribute(a.index, 1)); g.computeVertexNormals(); geos.push(g); const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; m.name = 'gap-lane'; return m; };
  const per = Math.max(10, Math.round(P.chunk / DS)); let tris = 0;
  for (let i0 = 0; i0 < F.n; i0 += per) {
    const i1 = Math.min(F.n, i0 + per), lod = new THREE.LOD(), levels = [];
    for (const q of [1, 0.3]) { const c = buildLaneChunk(F, P, i0, i1, seed, q), g = new THREE.Group(); if (c.flag.index.length) g.add(mesh(c.flag, flagMat, 'aBed', 'bed')); g.add(mesh(c.lime, limeMat, 'aInfo', 'info')); levels.push(g); if (q === 1) tris += (c.flag.index.length + c.lime.index.length) / 3; }
    const [hero, low] = levels; lod.addLevel(hero, 0); lod.addLevel(low, P.lod); lod.name = 'gap-lane-chunk'; group.add(lod); chunks.push(lod);
  }
  group.position.set(pl0.x ?? 0, pl0.y ?? 0, pl0.z ?? 0); group.rotation.y = pl0.yaw ?? 0; group.scale.setScalar(pl0.scale ?? 1); group.name = 'gap-lane';
  const state = { on: true, anim: false, t0: 0, dur: 1.6 }, sides = P.walls === 'both' ? [-1, 1] : P.walls === 'left' ? [1] : P.walls === 'right' ? [-1] : [];
  /** the parapets as wall frames every `every` metres (inner face, facing the lane): for climbers (botany.flowers.climber) and anything that hangs on a wall */
  const wallFrames = (every = 3) => { const out = [], k = Math.max(2, Math.round(every / DS)); for (const sd of sides) for (let i = 0; i + k <= F.n; i += k) { const j = i + k, u = sd * (P.width / 2), a = [F.X[i] + F.NX[i] * u, F.YL[i] + 0.045, F.Z[i] + F.NZ[i] * u], b = [F.X[j] + F.NX[j] * u, F.YL[j] + 0.045, F.Z[j] + F.NZ[j] * u], dx = b[0] - a[0], dz = b[2] - a[2], w = Math.hypot(dx, dz) || 1, right = [dx / w, 0, dz / w], normal = [-F.NX[i] * sd, 0, -F.NZ[i] * sd]; out.push({ origin: sd > 0 ? a : b, right: sd > 0 ? right : right.map((v) => -v), up: [0, 1, 0], normal, w, h: P.wallH }); } return out; };
  const sockets = (kind, opts = {}) => {
    const rng = mulberry(hashSeed('lane-sockets:' + kind, opts.seed ?? 1)), dens = opts.density ?? 1, out = [], k = Math.max(1, Math.round(1.5 / DS));
    for (const sd of sides) for (let i = 0; i <= F.n; i += k) { if (dens < 1 && rng() > dens) continue; const u = sd * (kind === 'top' ? P.width / 2 + P.wallT / 2 : P.width / 2 - 0.05), y = kind === 'top' ? F.Y[i] + 0.045 + P.wallH : F.YL[i] + 0.045; out.push({ p: [F.X[i] + F.NX[i] * u, y, F.Z[i] + F.NZ[i] * u], up: [0, 1, 0], n: [-F.NX[i] * sd, 0, -F.NZ[i] * sd], scale: P.wallT, rank: rng(), host: 0 }); }
    return kind === 'top' || kind === 'base' || kind === 'rim' ? out : [];
  };
  const f = { group, meshes: chunks.map((c) => c.levels[0].object), count: 1, tris, params: P, frame: F, path, wallFrames, sockets, material: limeMat, flagMaterial: flagMat, uniforms: U,
    update(camera, now) { if (!state.anim) return; const k = clamp((now - state.t0) / Math.max(state.dur, 0.01), 0, 1), g = state.on ? ease(k) : 1 - ease(k); chunks.forEach((c, i) => { const gi = clamp(g * chunks.length - i * 0.6, 0, 1); c.scale.set(1, Math.max(gi, 0.001), 1); }); if (k >= 1) state.anim = false; },
    step() {}, grow(on, dur = 1.6, now = 0) { state.on = on; state.t0 = now; state.dur = dur; state.anim = true; if (on) for (const c of chunks) c.scale.set(1, 0.001, 1); },
    setOffset(i, off) { group.position.set((pl0.x ?? 0) + off[0], (pl0.y ?? 0) + off[1], (pl0.z ?? 0) + off[2]); },
    setParams(patch) { for (const [k, v] of Object.entries(patch)) { if (k === 'colorFlag') U.flag.value.set(v); else if (k === 'colorLime') U.lime.value.set(v); else if (k === 'colorGrime') U.grime.value.set(v); else if (k === 'outline') U.outline.value = v; else if (k === 'nosing') U.nosing.value = v; else if (k === 'grimeH') U.grimeH.value = v; else if (k === 'age' && !env.wear?.U?.age) U.age.value = v; } },
    dispose() { for (const g of geos) g.dispose(); flagMat.dispose(); limeMat.dispose(); group.removeFromParent(); } };
  return f;
}

const PRESETS = {
  'cycladic-lane': { label: 'Cycladic lane', description: 'A 2.4 m lane of grey flags with whitewashed joints, climbing in long low steps between rounded lime walls.', tags: ['lane', 'alley', 'street', 'path', 'flagstones', 'paving', 'steps', 'stairs', 'whitewash', 'cycladic', 'mykonos', 'greek', 'aegean', 'stone steps'], params: {} },
  'cycladic-steps': { label: 'Cycladic steps', description: 'A steep stepped lane: short whitewashed risers every metre, walls on both sides.', tags: ['steps', 'stairs', 'staircase', 'stepped', 'lane', 'whitewash', 'cycladic', 'stone steps'], params: { length: 10, rise: 4.5, riser: 0.16, bend: 0.15 } },
  'harbour-walk': { label: 'Harbour walk', description: 'A wide flat flagstone walk with a low parapet on the sea side.', tags: ['harbour', 'promenade', 'quay', 'walk', 'flagstones', 'flat', 'waterfront'], params: { width: 4.5, rise: 0, bend: 0.1, walls: 'right', wallH: 0.6, flag: 0.7, length: 24 } },
  'old-lane': { label: 'Old village lane', description: 'Grey joints, worn and grimy walls: a lane nobody has whitewashed for years.', tags: ['old', 'worn', 'village', 'lane', 'neglected', 'weathered', 'grey'], params: { outline: 0.25, nosing: 0.3, age: 0.9, grimeH: 0.6, uneven: 0.025, colorLime: '#e4ded2' } },
};
export const lane = makeGap({
  id: 'gap-lane', label: 'Cycladic lane', note: 'A lane along any path: flagstones with whitewashed joints, steps where it climbs, low lime walls with rounded tops.', tags: ['lane', 'alley', 'path', 'street', 'steps', 'stairs', 'flagstones', 'paving', 'wall', 'parapet', 'whitewash', 'cycladic', 'greek'], group: 'Lanes', roles: ['lane', 'path', 'alley', 'steps', 'stairs', 'paving', 'parapet'],
  schema, presets: PRESETS, create, extra: { contract },
});
void I; void TAU;
export default lane;
