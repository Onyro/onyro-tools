// Gap recipe 1: FERNS, a member of the botany family (sdk/src/recipes/botany): a FROND is a curved rachis (a spine that arches and droops) with a strip of cards along it; the botany card shader's compound family draws the pinnae (leaflet pairs, and the leaflets on each pinna, in the shape row), so a bracken frond is 16 triangles and a ground clump of ten is 160. Presets: bracken, tree fern, maidenhair clump. bracken a loose clump of tall triangular bipinnate fronds on bare stipes tree fern a trunk (fibrous bark kind) with a crown of long arching pinnate fronds, a skirt of dead brown ones hanging below maidenhair many wiry dark stems, each carrying a double row of small fan-shaped leaflets (a card each, the `maidenhair` shape row) strap undivided strap fronds (hart's-tongue): the simple leaf family drawn along the frond's strip, with the herringbone of its sori Wall ferns: `length` runs down to 8 cm and the stems, the root spread and the leaflets shrink with it, so the wall polypody, hart's-tongue and wall-rue presets are real sizes, not the bracken scaled down. The strip machinery (createStrips) also grows the grass tuft (tuft.js). No new shader: the botany card and bark materials draw it, the same pipelines as the 19 tree species. Shape rows and the tree-fern bark are added to the shared tables here (data, not code). field = { group, update, step, grow, dispose, setOffset, sockets(kind), count, tris }; instanced: placements share up to 3 built variants.
import { N, I, C, E, makeGap, mulberry, hashSeed, TAU, v3, clamp } from './kit.js';
import { MeshBuilder } from '../botany/meshbuild.js';
import { defineShape, shapeId, FAMILY, CAT } from '../botany/shapes.js';
import { defineBark, barkId } from '../botany/bark.js';
import { modelBuffers, instancedGeometry, writeInstances } from '../botany/geometry.js';
import { createBotany } from '../botany/index.js';

// ---- rows for the shared tables (idempotent: defineShape / defineBark return the existing id when the name is known)
defineShape('bracken', { family: 3, w: 1.0, tip: '#86b24a', tipMix: 0.25, x1: 14, x2: 0.7, x3: 0.62, x4: 0, under: '#a9c27c', underMix: 0.3, vein: '#d3e3a0', veinStr: 0.18 });
defineShape('treefern', { family: 3, w: 1.0, tip: '#7fae48', tipMix: 0.2, x1: 30, x2: 0.55, x3: 0.5, x4: 0, under: '#a3be78', underMix: 0.3, vein: '#d3e3a0', veinStr: 0.15 });
defineShape('hartstongue', { family: 0, w: 0.94, peak: 0.5, b1: 0.75, b2: 0.45, veinCount: 22, veinStr: 0.22, vein: '#c4dc8c', tip: '#86b450', tipMix: 0.2, under: '#9fbc6c', underMix: 0.35 });
defineShape('maidenhair', { family: 0, w: 0.98, peak: 0.72, b1: 0.62, b2: 1.5, serr: 0.16, veinCount: 9, veinStr: 0.28, vein: '#d4e8a8', tip: '#a8d070', tipMix: 0.3, under: '#b6d28c', underMix: 0.3 });
defineBark('treefern', { ridgeFreq: 6, ridgeDepth: 0.6, stretch: 0.18, ring: 0.7, ringFreq: 8, crack: 0.3, a: '#6e5a3a', b: '#2a2016', rough: 0.95 });
defineBark('wire', { ridgeFreq: 18, ridgeDepth: 0.05, stretch: 0.1, a: '#3c2c24', b: '#241a16', rough: 0.45, polish: 0.5 });

export const schema = {
  kind:       E('bracken', ['bracken', 'tree', 'maidenhair', 'strap'], 'the kind: bracken (pinnate fronds, tall or small), tree fern (a trunk and a crown), maidenhair (wiry stems, small leaflets), strap (undivided strap fronds: hart\'s-tongue)', 'shape', { vary: 0 }),
  fronds:     I(9, 3, 30, 'fronds in a clump (or in the crown)', 'shape', { vary: 0.3 }),
  length:     N(1.15, 0.08, 4, 'frond length (the stem for a maidenhair)', 'shape', { unit: 'm', vary: 0.35 }),
  width:      N(0.52, 0.012, 1.6, 'half-width of the leafy part of a frond', 'shape', { unit: 'm', vary: 0.3 }),
  stipe:      N(0.32, 0, 0.7, 'bare stem at the foot of a frond, as a share of its length', 'shape', { vary: 0.3 }),
  tilt:       N(40, 5, 85, 'angle of the fronds from the vertical, on average', 'shape', { unit: 'deg', vary: 0.3 }),
  tiltSpread: N(26, 0, 60, 'spread of that angle (young fronds stand, old ones lie)', 'shape', { unit: 'deg' }),
  droop:      N(0.85, 0, 2.2, 'how far the frond arches over', 'shape', { vary: 0.3 }),
  trunk:      N(0, 0, 8, 'trunk height (tree ferns)', 'shape', { unit: 'm', vary: 0.3 }),
  trunkRadius:N(0.12, 0.03, 0.4, 'trunk radius at the foot', 'shape', { unit: 'm', vary: 0.3 }),
  skirt:      N(0.3, 0, 1, 'dead brown fronds hanging below the crown (tree ferns)', 'shape'),
  leaflets:   I(12, 5, 20, 'leaflets on each side of a maidenhair stem', 'shape', { vary: 0.2 }),
  leafSize:   N(0.06, 0.006, 0.16, 'size of a maidenhair leaflet', 'shape', { unit: 'm', vary: 0.3 }),
  colorLeaf:  C('#5f9438', 'the leaf colour'),
  colorLeaf2: C('#8cbb4c', 'the lighter colour of young fronds'),
  colorOld:   C('#8a6a38', 'dead fronds and old stipes'),
  sway:       N(1, 0, 3, 'how much the wind moves the fronds', 'motion'),
};
const FOLD = 0.16, rotYOf = (yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return (p) => [p[0] * c + p[2] * s, p[1], p[2] * c - p[0] * s]; };   // the vertex program's rotY
const cardCode = (family, cat, shape) => family + 8 * cat + 32 * shape;
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

/** a bark tube along points [x, y, z, r] (the botany bark program draws it; kind = bark id) */
function addTube(mb, pts, o) {
  const n = pts.length, sides = o.sides ?? 5; if (n < 2) return;
  const cs = [], sn = []; for (let s = 0; s < sides; s++) { cs.push(Math.cos(s / sides * TAU)); sn.push(Math.sin(s / sides * TAU)); }
  let t0 = v3.norm(v3.sub(pts[1], pts[0])), Nn = Math.abs(t0[1]) > 0.95 ? [1, 0, 0] : v3.norm(v3.cross(t0, [0, 1, 0])); const base = mb.nv;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(i - 1, 0)], b = pts[Math.min(i + 1, n - 1)], t = v3.norm(v3.sub(b, a)); Nn = v3.norm(v3.sub(Nn, v3.mul(t, v3.dot(Nn, t)))); const Bn = v3.cross(t, Nn), r = pts[i][3], sway = o.sway(pts[i][1]);
    for (let s = 0; s < sides; s++) { const nx = Nn[0] * cs[s] + Bn[0] * sn[s], ny = Nn[1] * cs[s] + Bn[1] * sn[s], nz = Nn[2] * cs[s] + Bn[2] * sn[s]; mb.v(pts[i][0] + nx * r, pts[i][1] + ny * r, pts[i][2] + nz * r, nx, ny, nz, t[0], t[1], t[2], o.kind, sway, 0, o.ao ?? 0.8, 0, 0, 0, 0, 0, o.tint[0], o.tint[1], o.tint[2], o.amp ?? 0.4); }
  }
  for (let i = 0; i < n - 1; i++) for (let s = 0; s < sides; s++) { const a = base + i * sides + s, b = base + i * sides + (s + 1) % sides, c2 = a + sides, d = b + sides; mb.tri(a, c2, b); mb.tri(b, c2, d); }
}
/** a frond: a strip of cards (nu x nv grid) along the rachis `spine` ([x,y,z] points from the lamina's start to the tip), halfwidth W, with a shallow V fold */
function addFrond(mb, spine, o) {
  const nv = spine.length, nu = 3, base = mb.nv, W = o.W;
  for (let j = 0; j < nv; j++) {
    const v = j / (nv - 1), p = spine[j], a = spine[Math.max(j - 1, 0)], b = spine[Math.min(j + 1, nv - 1)], t = v3.norm(v3.sub(b, a)), side = v3.norm(v3.cross(t, [0, 1, 0]).map((x, k) => x + (k === 0 ? 1e-4 : 0))), nrm0 = v3.norm(v3.cross(side, t)), nrm = nrm0[1] < 0 ? v3.mul(nrm0, -1) : nrm0, w = W * (1 - 0.18 * v);
    for (let i = 0; i < nu; i++) {
      const u = -1 + 2 * i / (nu - 1), fold = FOLD * w * Math.abs(u), q = [p[0] + side[0] * u * w + nrm[0] * fold, p[1] + side[1] * u * w + nrm[1] * fold, p[2] + side[2] * u * w + nrm[2] * fold], ao = clamp(0.5 + 0.5 * (q[1] / o.Hmax), 0.5, 1);
      const nn = v3.norm(v3.add(nrm, [0, 0.5, 0]));
      mb.v(q[0], q[1], q[2], nn[0], nn[1], nn[2], u, v, o.code, o.phase, o.sway(q[1]), o.flutter, ao, -1, spine[0][0], spine[0][1], spine[0][2], o.hk, o.col[0], o.col[1], o.col[2], o.amp);
    }
  }
  for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) { const a = base + j * nu + i, b = a + 1, c = a + nu, d = c + 1; mb.tri(a, b, c); mb.tri(b, d, c); }
}
/** one flat card (a maidenhair leaflet): hinge H, across axis a, along axis b, half width hw, length L */
function addLeaflet(mb, o) {
  const base = mb.nv;
  for (let k = 0; k < 4; k++) { const u = k & 1 ? 1 : -1, v = k & 2 ? 1 : 0, p = [o.H[0] + o.a[0] * u * o.hw + o.b[0] * v * o.L, o.H[1] + o.a[1] * u * o.hw + o.b[1] * v * o.L, o.H[2] + o.a[2] * u * o.hw + o.b[2] * v * o.L];
    mb.v(p[0], p[1], p[2], o.n[0], o.n[1], o.n[2], u, v, o.code, o.phase, o.sway(p[1]), o.flutter, clamp(0.55 + 0.45 * p[1] / o.Hmax, 0.5, 1), -1, o.H[0], o.H[1], o.H[2], o.hk, o.col[0], o.col[1], o.col[2], o.amp); }
  mb.tri(base, base + 1, base + 2); mb.tri(base + 1, base + 3, base + 2);
}

/** build one plant: { bark, leaf (MeshBuilders), height, radius, sockets (model space) } */
export function buildFern(P, seed, q = 1) {
  const rng = mulberry(hashSeed('fern:' + P.kind, seed)), bark = new MeshBuilder(false), leaf = new MeshBuilder(true), cA = hex(P.colorLeaf), cB = hex(P.colorLeaf2), cOld = hex(P.colorOld);
  const isTree = P.kind === 'tree', isMaid = P.kind === 'maidenhair', isStrap = P.kind === 'strap', sid = shapeId(isTree ? 'treefern' : isMaid ? 'maidenhair' : isStrap ? 'hartstongue' : 'bracken'), fam = isMaid || isStrap ? FAMILY.simple : FAMILY.compound, code = cardCode(fam, CAT.foliage, sid);
  const small = clamp(P.length / (isMaid ? 0.5 : 1.0), 0.12, 1);                               // a wall fern's stems and root spread are its own size, not a bracken's
  const trunkH = isTree ? P.trunk : 0, Hmax = Math.max(trunkH + P.length * 0.8, P.length, 0.4), sway = (y) => Math.pow(clamp(y / Hmax, 0, 1), 1.4) * clamp(Hmax / 6, 0.35, 1.4) * P.sway;
  const sockets = { tips: [], along: [], top: [], base: [] }, n = Math.max(3, Math.round(P.fronds * clamp(Math.sqrt(q), 0.5, 1.2)));
  const top = [0, trunkH, 0];
  if (isTree) {                                                                               // the trunk: a slightly bowed fibrous tube, thinning toward the crown
    const segs = 12, az = rng() * TAU, bow = (rng() - 0.5) * 0.12 * trunkH, pts = []; for (let i = 0; i <= segs; i++) { const z = i / segs; pts.push([Math.cos(az) * bow * Math.sin(z * Math.PI), z * trunkH, Math.sin(az) * bow * Math.sin(z * Math.PI), P.trunkRadius * (1 - 0.25 * z) * (1 + 0.5 * Math.pow(1 - z, 6))]); }
    top[0] = pts[segs][0]; top[2] = pts[segs][2]; addTube(bark, pts, { sides: q < 0.6 ? 6 : 9, kind: barkId('treefern'), tint: [1, 1, 1], sway, ao: 0.9, amp: 0.05 });
  }
  const dead = isTree ? Math.round(n * P.skirt) : 0;
  for (let i = 0; i < n + dead; i++) {
    const isDead = i >= n, k = isDead ? (i - n) / Math.max(dead, 1) : i / n, az = i * 2.39996 + rng() * 0.35, hd = [Math.cos(az), 0, Math.sin(az)], side0 = [-hd[2], 0, hd[0]];
    const tilt = (isDead ? 128 + rng() * 25 : clamp(P.tilt + (k - 0.5) * 2 * P.tiltSpread * (isTree ? 1.2 : 1) + (rng() - 0.5) * 10, 3, 88)) * Math.PI / 180, len = P.length * (0.8 + 0.4 * rng()) * (isDead ? 0.75 : 1);
    const r0 = isMaid ? 0.02 * small + 0.05 * Math.sqrt(rng()) * P.length : isTree ? P.trunkRadius * 0.4 : 0.03 * small + 0.09 * Math.sqrt(rng()) * P.length, root = isTree ? [top[0] + hd[0] * 0.05, top[1] - (isDead ? 0.15 + 0.5 * k : 0.04 * (1 - k)), top[2] + hd[2] * 0.05] : [hd[0] * r0, 0, hd[2] * r0];
    // the rachis: leaves the root at `tilt`, arches over (droop)
    const segs = isMaid ? 7 : 10, pts = [root.slice()]; let d = v3.norm([hd[0] * Math.sin(tilt), Math.cos(tilt), hd[2] * Math.sin(tilt)]), cur = root.slice();
    for (let s = 1; s <= segs; s++) { const t = s / segs; d = v3.norm([d[0], d[1] - P.droop * 0.2 * (isDead ? 1.5 : 1) * (0.25 + t), d[2]]); cur = v3.add(cur, v3.mul(d, len / segs)); pts.push(cur.slice()); }
    const stipeN = isMaid ? segs : Math.max(1, Math.round(segs * P.stipe)), col = lerp3(lerp3(cA, cB, rng() * 0.5 + 0.3 * (1 - k)), cOld, isDead ? 0.9 : 0), ph = rng() * TAU, hk = rng() * 0.999, flutter = 0.015 + 0.02 * rng();
    addTube(bark, pts.slice(0, stipeN + 1).map((p, j) => [p[0], p[1], p[2], (isMaid ? 0.0034 : 0.011 * (isTree ? 1.5 : 1)) * Math.max(small, 0.2) * (1 - 0.5 * j / Math.max(stipeN, 1))]), { sides: isMaid ? 3 : 4, kind: barkId(isMaid ? 'wire' : isTree ? 'treefern' : 'stem'), tint: isDead ? [1.1, 0.9, 0.6] : isMaid ? [1, 1, 1] : [1.05, 0.95, 0.75], sway, ao: 0.85, amp: 0.7 });
    if (isMaid) {                                                                             // a double row of small fan leaflets along the upper part of the wiry stem
      const nl = Math.max(4, Math.round(P.leaflets * clamp(q, 0.5, 1)));
      for (let l = 0; l < nl; l++) for (const sd of [-1, 1]) {
        const t = 0.32 + 0.68 * (l + (sd > 0 ? 0.5 : 0)) / nl, j = Math.min(segs - 1, Math.floor(t * segs)), f = t * segs - j, p = lerp3(pts[j], pts[j + 1], f), tn = v3.norm(v3.sub(pts[j + 1], pts[j])), sideV = v3.norm(v3.cross(tn, [0, 1, 0]).map((x, kk) => x + (kk === 0 ? 1e-4 : 0))), sz = P.leafSize * (0.55 + 0.6 * Math.sin(Math.PI * Math.min(t * 1.05, 1)) ) * (0.85 + 0.3 * rng());
        const bdir = v3.norm(v3.add(v3.add(v3.mul(sideV, sd * 0.85), v3.mul(tn, 0.45)), [0, 0.35, 0])), nrm = v3.norm(v3.cross(v3.cross(bdir, [0, 1, 0]), bdir).map((x, kk) => x + (kk === 1 ? 0.3 : 0))), acr = v3.norm(v3.cross(bdir, nrm));
        addLeaflet(leaf, { H: p, a: acr, b: bdir, n: nrm[1] < 0 ? v3.mul(nrm, -1) : nrm, hw: sz * 0.52, L: sz, code, phase: rng() * TAU, sway, flutter: 0.012 + 0.016 * rng(), Hmax, hk: rng() * 0.999, col: lerp3(cA, cB, rng() * 0.8), amp: 0.9 });
      }
    } else addFrond(leaf, pts.slice(Math.max(stipeN - 1, 0)), { W: P.width * (isDead ? 0.8 : 1) * (0.85 + 0.3 * rng()), code, phase: ph, sway, flutter, Hmax, hk, col, amp: 0.95 });
    const tip = pts[pts.length - 1], tn = v3.norm(v3.sub(tip, pts[pts.length - 2]));
    if (!isDead) { sockets.tips.push({ p: tip, up: tn, scale: P.width * 0.15, rank: rng() }); const jm = Math.round(segs * (0.5 + 0.4 * rng())); sockets.along.push({ p: pts[jm], up: v3.norm(v3.sub(pts[Math.min(jm + 1, segs)], pts[jm - 1])), scale: P.width * 0.2, rank: rng() }); }
  }
  sockets.top.push({ p: isTree ? [top[0], top[1] + 0.2, top[2]] : [0, Math.min(P.length * 0.5, 1.2), 0], up: [0, 1, 0], scale: P.width, rank: 0 });
  sockets.base.push({ p: [0, 0, 0], up: [0, 1, 0], scale: P.width, rank: 0 });
  return { bark, leaf, height: Hmax, radius: P.length * (isMaid ? 0.8 : 1.1), sockets };
}

const ease = (x) => { x = clamp(x, 0, 1); return 1 - Math.pow(1 - x, 3) * (1 + 1.4 * x); };
export function create(env, o = {}) { const P = fern.validate(o.params ?? {}); return createStrips(env, o, P, buildFern, P.kind === 'tree' ? 2 : 3); }
/** THE STRIP FIELD (shared by the fern and the grass tuft, tuft.js): up to nVariants plants built by build(P, seed, q) -> { bark, leaf, height, radius, sockets }, instanced over the placements
 *  (each placement { x, y, z, yaw, scale, id }) with the botany bark and card materials: the same pipelines as the 19 tree species, no new shader */
export function createStrips(env, o, P, build, nVariants = 3) {
  const { THREE } = env, tier = o.tier ?? 'desktop', B = env.botany ??= createBotany(env, { tier }), mats = B.materials, placements = o.placements?.length ? o.placements : [{ x: 0, y: 0, z: 0 }];
  const nv = nVariants, q = tier === 'phone' ? 0.45 : 1, models = Array.from({ length: Math.min(nv, placements.length) }, (_, i) => { const m = build(P, (o.seed ?? 1) * 7 + i, q); m.bufB = modelBuffers(THREE, m.bark.finish()); m.bufL = modelBuffers(THREE, m.leaf.finish()); m.items = []; return m; });
  const group = new THREE.Group(), assign = placements.map((pl, i) => ({ pl, i, mi: hashSeed(String(pl.id ?? i), o.seed ?? 1) % models.length, s0: pl.scale ?? 1, off: [0, 0, 0] }));
  for (const a of assign) models[a.mi].items.push(a);
  const meshes = models.map((m) => { const cap = Math.max(m.items.length, 1), gB = instancedGeometry(THREE, m.bufB, cap), gL = instancedGeometry(THREE, m.bufL, cap), mb = new THREE.Mesh(gB, mats.bark), ml = new THREE.Mesh(gL, mats.card); for (const x of [mb, ml]) { x.frustumCulled = false; if (x.geometry.attributes.position?.count) group.add(x); } m.gB = gB; m.gL = gL; return m; });
  const state = { grow: 1, t0: 0, dur: 1.6, on: true, anim: false, dirty: true };
  const write = () => { for (const m of meshes) { const items = m.items.map((a) => ({ x: (a.pl.x ?? 0) + a.off[0], y: (a.pl.y ?? 0) + a.off[1], z: (a.pl.z ?? 0) + a.off[2], scale: Math.max(a.s0 * state.grow, 0.001), yaw: a.pl.yaw ?? 0, seed: (hashSeed(String(a.pl.id ?? a.i)) % 1000) / 1000 })); writeInstances(m.gB, items); writeInstances(m.gL, items); } state.dirty = false; };
  write();
  const sockets = (kind, opts = {}) => {
    const rng = mulberry(hashSeed('fern-sockets:' + kind, opts.seed ?? 1)), dens = opts.density ?? 1, out = [];
    for (const a of assign) { const m = models[a.mi], rot = rotYOf(a.pl.yaw ?? 0), at = [(a.pl.x ?? 0) + a.off[0], (a.pl.y ?? 0) + a.off[1], (a.pl.z ?? 0) + a.off[2]];
      for (const s of m.sockets[kind] ?? []) { if (dens < 1 && rng() > dens) continue; const p = rot(s.p).map((x, k) => x * a.s0 + at[k]); out.push({ p, up: rot(s.up), scale: (s.scale ?? 0.1) * a.s0, rank: s.rank, host: a.i }); } }
    return out;
  };
  let lastT = null;
  const f = { group, count: placements.length, tris: models.reduce((n, m) => n + (m.bark.tris + m.leaf.tris) * m.items.length, 0), params: P, sockets,
    update(camera, now) {
      if (B._gapT !== now) { const dt = B._gapT == null ? 0 : Math.min(Math.max(now - B._gapT, 0), 0.1); B._gapT = now; B.update(camera, dt); }
      if (state.anim) { const k = clamp((now - state.t0) / Math.max(state.dur, 0.01), 0, 1); state.grow = state.on ? ease(k) : 1 - ease(k); state.dirty = true; if (k >= 1) state.anim = false; }
      if (state.dirty) write(); void lastT;
    },
    step() {}, grow(on, dur = 1.6, now = 0) { state.on = on; state.t0 = now; state.dur = dur; state.anim = true; state.grow = on ? 0.001 : 1; state.dirty = true; },
    setOffset(i, off) { const a = assign[i]; if (a) { a.off = off; state.dirty = true; } },
    dispose() { for (const m of meshes) { m.gB.dispose(); m.gL.dispose(); } group.removeFromParent(); } };
  return f;
}

const PRESETS = {
  bracken: { label: 'Bracken', description: 'A loose clump of tall triangular fronds on bare green stems, arching over.', tags: ['bracken', 'fern', 'frond', 'green', 'forest floor', 'undergrowth'], params: { kind: 'bracken' } },
  'tree-fern': { label: 'Tree fern', description: 'A fibrous trunk with a crown of long arching fronds and a skirt of dead brown ones.', tags: ['tree fern', 'fern', 'trunk', 'crown', 'prehistoric', 'tropical'],
    params: { kind: 'tree', fronds: 16, length: 2.4, width: 0.4, stipe: 0.12, tilt: 48, tiltSpread: 38, droop: 1.15, trunk: 3.2, trunkRadius: 0.13, skirt: 0.5 } },
  maidenhair: { label: 'Maidenhair clump', description: 'Wiry dark stems arching out of a tuft, each carrying a double row of small fan-shaped leaflets.', tags: ['maidenhair', 'fern', 'delicate', 'small', 'leaflets', 'damp'],
    params: { kind: 'maidenhair', fronds: 18, length: 0.5, leaflets: 11, leafSize: 0.065, tilt: 55, tiltSpread: 28, droop: 1.1, colorLeaf: '#5d9b45', colorLeaf2: '#a0d072' } },
  'sword-fern': { label: 'Sword fern', description: 'A tidy upright shuttlecock of long narrow fronds.', tags: ['sword', 'fern', 'upright', 'narrow', 'clump'], params: { kind: 'bracken', fronds: 14, length: 1.0, width: 0.2, stipe: 0.08, tilt: 30, tiltSpread: 30, droop: 0.9 } },
  // wall ferns: small enough to root in a wall's joints; real sizes, so a placement's scale stays near 1
  'wall-polypody': { label: 'Wall polypody', description: 'A small evergreen fern of wall tops and joints: a few once-cut fronds 15 to 25 cm, leathery green, arching from a creeping root.', tags: ['polypody', 'wall fern', 'wall', 'small', 'dry-stone', 'joint', 'evergreen', 'british'],
    params: { kind: 'bracken', fronds: 7, length: 0.2, width: 0.034, stipe: 0.3, tilt: 38, tiltSpread: 26, droop: 0.7, colorLeaf: '#4b7f2e', colorLeaf2: '#76a446', colorOld: '#7a5a30', sway: 0.35 } },
  'harts-tongue': { label: "Hart's-tongue", description: 'Glossy undivided strap fronds 15 to 40 cm in a shuttlecock, bright green, from damp shaded joints and wall feet.', tags: ['harts-tongue', 'hart', 'tongue', 'strap', 'wall fern', 'wall', 'damp', 'shade', 'glossy', 'evergreen'],
    params: { kind: 'strap', fronds: 12, length: 0.26, width: 0.019, stipe: 0.2, tilt: 50, tiltSpread: 26, droop: 1.1, colorLeaf: '#4f8f2c', colorLeaf2: '#86bf48', colorOld: '#7a6a38', sway: 0.3 } },
  'wall-rue': { label: 'Wall-rue', description: 'A tiny tuft of dull blue-green fronds 4 to 10 cm, a few small fan leaflets on each, in the mortar and joints of old walls.', tags: ['wall-rue', 'rue', 'spleenwort', 'wall fern', 'wall', 'tiny', 'mortar', 'joint'],
    params: { kind: 'maidenhair', fronds: 10, length: 0.08, leaflets: 5, leafSize: 0.011, tilt: 46, tiltSpread: 28, droop: 0.6, colorLeaf: '#5a7c48', colorLeaf2: '#7f9c62', sway: 0.2 } },
  'copper-fern': { label: 'Copper fern', description: 'Bracken in coppery autumn colours, for the anemone forest floor.', tags: ['copper', 'autumn', 'bracken', 'warm'], params: { kind: 'bracken', colorLeaf: '#a0562c', colorLeaf2: '#e0a060', colorOld: '#6a4a2a' } },
};
export { addFrond, addTube };
export const fern = makeGap({
  id: 'gap-fern', label: 'Fern', note: 'Bracken, tree ferns, maidenhair clumps and wall ferns (polypody, hart\'s-tongue, wall-rue): curved rachis strips with pinnae cards.', tags: ['fern', 'ferns', 'frond', 'fronds', 'bracken', 'maidenhair', 'undergrowth', 'forest floor', 'wall fern', 'polypody', 'harts-tongue', 'wall-rue'], group: 'Ferns', roles: ['fern', 'bracken', 'tree-fern', 'maidenhair', 'frond', 'undergrowth', 'ground-plant', 'forest-floor', 'wall-plant'],
  schema, presets: PRESETS, create,
});
void lerp3;
export default fern;
