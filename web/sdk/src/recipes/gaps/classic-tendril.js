// Gap recipe: THE CLASSIC ONYRO TENDRIL: splayed roots, an S-curved stem thin low and thick high, an open trumpet with a lipped rim and a hollow inner wall, a burst of fine filaments from the rim. The geometry is classic-tendril.js (pure arrays, three levels); this file is the Add side: a gap with presets, placements and ONE merged mesh in ONE shader for every tendril of every preset, vertex colours from the Onyro coral palette, a calm damped stagger-in growth and a heavily damped sway. Level by count: up to 40 placements hero detail, up to 400 near (under 500 triangles each: the carpet member's), more far. The same knobs are the carpet members' (classic-tendril.js TENDRIL_SCHEMA).
import { makeGap, mulberry, hashSeed, clamp, TAU } from './kit.js';
import { TENDRIL_SCHEMA, TENDRIL_PRESETS, tendrilMesh, tendrilParams } from '../classic-tendril.js';

const schema = TENDRIL_SCHEMA;
const TIER_TRIS = { phone: 120000, desktop: 600000, high: 1400000 };
const levelFor = (n) => (n <= 40 ? 'hero' : n <= 400 ? 'near' : 'far');

export function create(env, o = {}) {
  const { THREE, TSL } = env, P = tendrilTendril.validate(o.params ?? {}), tier = o.tier ?? 'desktop', placements = o.placements?.length ? o.placements : [{ x: 0, y: 0, z: 0 }];
  let level = o.level ?? levelFor(placements.length);
  const budget = TIER_TRIS[tier] ?? TIER_TRIS.desktop, tp = tendrilParams(P);
  const meshes = placements.map((pl, i) => { const sd = hashSeed(String(pl.id ?? i), o.seed ?? 1) % 100000; return { pl, sd, m: tendrilMesh(tp, sd, level) }; });
  if (meshes.reduce((a, e) => a + e.m.tris, 0) > budget && level !== 'far') { level = level === 'hero' ? 'near' : 'far'; meshes.forEach((e) => { e.m = tendrilMesh(tp, e.sd, level); }); }
  const nV = meshes.reduce((a, e) => a + e.m.pos.length / 3, 0), nI = meshes.reduce((a, e) => a + e.m.idx.length, 0);
  const pos = new Float32Array(nV * 3), nrm = new Float32Array(nV * 3), col = new Float32Array(nV * 3), flex = new Float32Array(nV * 2), pid = new Float32Array(nV), idx = new Uint32Array(nI), info = [];
  let vo = 0, io = 0;
  meshes.forEach((e, k) => {
    const { pl, m } = e, s = pl.scale ?? 1, yaw = pl.yaw ?? (hashSeed('yaw' + k, e.sd) % 628) / 100, cy = Math.cos(yaw), sy = Math.sin(yaw), rnd = ((hashSeed('stagger', e.sd) % 1000) / 1000);
    for (let v = 0; v < m.pos.length / 3; v++) {
      const x = m.pos[3 * v], y = m.pos[3 * v + 1], z = m.pos[3 * v + 2], nx = m.nrm[3 * v], nz = m.nrm[3 * v + 2], q = vo + v;
      pos.set([(x * cy + z * sy) * s + (pl.x ?? 0), y * s + (pl.y ?? 0), (-x * sy + z * cy) * s + (pl.z ?? 0)], 3 * q); nrm.set([nx * cy + nz * sy, m.nrm[3 * v + 1], -nx * sy + nz * cy], 3 * q);
      col.set(m.col.subarray(3 * v, 3 * v + 3), 3 * q); flex.set(m.flex.subarray(2 * v, 2 * v + 2), 2 * q); pid[q] = rnd;
    }
    for (let t = 0; t < m.idx.length; t++) idx[io + t] = m.idx[t] + vo;
    const rim = m.info.rim; info.push({ pl, first: vo, count: m.pos.length / 3, tris: m.tris, rim: [(rim.c[0] * cy + rim.c[2] * sy) * s + (pl.x ?? 0), rim.c[1] * s + (pl.y ?? 0), (-rim.c[0] * sy + rim.c[2] * cy) * s + (pl.z ?? 0)], H: m.height * s });
    vo += m.pos.length / 3; io += m.idx.length;
  });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); geo.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aFlex', new THREE.BufferAttribute(flex, 2)); geo.setAttribute('aPid', new THREE.BufferAttribute(pid, 1)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const { Fn, uniform, attribute, float, vec3, sin, cos, smoothstep, positionGeometry, time } = TSL, U = { grow: uniform(1), sway: uniform(1) };
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.55, metalness: 0, side: THREE.DoubleSide });
  mat.name = 'classic-tendril';
  mat.positionNode = Fn(() => {
    const p = positionGeometry.toVar(), fx = attribute('aFlex', 'vec2'), pd = attribute('aPid', 'float'), g = smoothstep(pd.mul(0.5), pd.mul(0.5).add(0.5), U.grow);
    const t = time.mul(0.55).add(pd.mul(40)).add(p.x.mul(1.3)).add(p.z.mul(1.1)), a = fx.x.mul(U.sway).mul(0.06);
    return vec3(p.x.add(sin(t).mul(a)), p.y, p.z.add(cos(t.mul(0.83)).mul(a))).mul(vec3(g, g, g));
  })();
  mat.colorNode = attribute('aCol', 'vec3');
  mat.emissiveNode = attribute('aCol', 'vec3').mul(attribute('aFlex', 'vec2').x.mul(0.12));
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.name = 'gap-classic-tendril'; const group = new THREE.Group(); group.add(mesh);
  const sockets = (kind, opts = {}) => {
    const rng = mulberry(hashSeed('ct-sockets:' + kind, opts.seed ?? 1)), out = [];
    info.forEach((m, mi) => { const pl = m.pl; if (kind === 'top') out.push({ p: m.rim, up: [0, 1, 0], scale: m.H * 0.2, rank: 0, host: mi }); else if (kind === 'base') out.push({ p: [pl.x ?? 0, pl.y ?? 0, pl.z ?? 0], up: [0, 1, 0], scale: m.H * 0.4, rank: rng(), host: mi }); });
    return out;
  };
  const f = { group, count: placements.length, level, tris: nI / 3, sockets, update() {}, step() {}, setOffset() {},
    grow(on, dur = 2.4, now = 0) { f._g = { on, t0: now, dur }; if (!f._t) U.grow.value = on ? 0 : 1; },
    dispose() { geo.dispose(); mat.dispose(); group.removeFromParent(); }, params: P, uniforms: U, material: mat };
  f.update = (camera, now) => { const g = f._g; if (!g) return; const k = clamp((now - g.t0) / Math.max(g.dur, 0.01), 0, 1); U.grow.value = g.on ? k : 1 - k; if (k >= 1) f._g = null; };
  f.setParams = (patch) => { if (patch.sway != null) U.sway.value = patch.sway; };
  void TAU, float, cos; return f;
}

const PRESETS = Object.fromEntries(Object.entries(TENDRIL_PRESETS).map(([k, p]) => [k, { label: p.label, description: p.description, tags: p.tags, params: p.params }]));
export const tendrilTendril = makeGap({
  id: 'gap-classic-tendril', label: 'Classic tendril', note: 'The classic Onyro tendril: roots on the ground, an S-curved stem, an open trumpet with a lipped rim and a burst of fine filaments.', tags: ['tendril', 'tendrils', 'classic', 'onyro', 'trumpet', 'filaments', 'stem', 'roots', 'stalk', 'alien'],
  group: 'Tendrils', roles: ['classic-tendril', 'tendril', 'trumpet', 'filaments', 'alien-stalk', 'tendril-fill'], schema, presets: PRESETS, create,
});
export default tendrilTendril;
