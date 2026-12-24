// The fleet: every vehicle on screen, drawn as GPU instances of a handful of merged meshes.
//   const fleet = createFleet({ THREE, TSL, renderer }, { look, light, tier: 'desktop', tonemap: false });
//   fleet.define('sedan', { build: (lod) => cars.build(params, lod), radius, wheelR });      geometry is merged per type and per level of detail, built the first time a level is needed
//   fleet.add('sedan', { x, y, z, yaw, wheel, steer, pitch, bob, roll, color: [r, g, b], flake, brake, head, ind, dirt, seed, livery });     once per vehicle per frame
//   fleet.flush(camera);                                                                    culls, picks the level, writes the instance buffers, sets the instance counts
//   scene.add(fleet.group)
// One draw call per (type, level) for the opaque parts and one for the glass of the two nearest levels. All of them share two materials (materials.js): one pipeline each, whatever the types.
import { revOf } from '../../speed/depth-mode.js';
import { createVehicleMaterials, toLinear } from './materials.js';

export const FLEET_TIERS = {      // distances (m) where level 1, 2, 3 start and where a vehicle stops being drawn; cap = most vehicles drawn
  phone:   { lod: [26, 62, 130, 260], cap: 170 },
  desktop: { lod: [36, 90, 200, 420], cap: 800 },
  high:    { lod: [44, 110, 260, 560], cap: 1400 },
};
const F = 20;      // floats per instance: iPos (x y z yaw) iDyn (wheel steer pitch bob) iLook (r g b flake) iState (brake head ind dirt) iMisc (seed roll livery wear)

export function createFleet(env, opt = {}) {
  const { THREE } = env, mats = createVehicleMaterials(env, opt), tier = FLEET_TIERS[opt.tier ?? 'desktop'] ?? FLEET_TIERS.desktop, group = new THREE.Group(); group.name = 'fleet';
  const types = new Map(), frustum = new THREE.Frustum(), pm = new THREE.Matrix4(), sphere = new THREE.Sphere(), origin = [0, 0];
  const stats = { added: 0, drawn: 0, culled: 0, tooFar: 0, byLod: [0, 0, 0, 0], draws: 0, tris: 0, geomMs: [], types: 0 };
  const lodScale = opt.lodScale ?? 1, cull = opt.cull !== false;

  const define = (id, def) => { types.set(id, { id, def, lods: [null, null, null, null], q: new Float32Array(F * 64), n: 0, radius: def.radius ?? 3, wheelR: def.wheelR ?? 0.33, scale: Math.min(2.4, Math.max(0.8, (def.radius ?? 3) / 2.8)) }); stats.types = types.size; };
  const attrs = ['iPos', 'iDyn', 'iLook', 'iState', 'iMisc'];
  function make(t, lod) {
    const t0 = performance.now(), m = t.def.build(lod), cap = 64, two = lod <= 1 && m.groups.glass[1] > 0, parts = [];
    const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * F), F), inst = attrs.map((_, i) => new THREE.InterleavedBufferAttribute(buf, 4, i * 4)), shared = {
      position: new THREE.BufferAttribute(m.pos, 3), nrm: new THREE.BufferAttribute(m.nrm, 4, true), info: new THREE.BufferAttribute(m.info, 4, true), pa: new THREE.BufferAttribute(m.pa, 4), uv: new THREE.BufferAttribute(m.uv, 2, true),
    };
    const L0 = { shared, m }, geoOf = (range, instAttrs) => {
      const g = new THREE.InstancedBufferGeometry(); for (const k in shared) g.setAttribute(k, shared[k]); attrs.forEach((k, i) => g.setAttribute(k, instAttrs[i]));
      g.setIndex(L0.idx?.[range[0]] ?? (L0.idx ??= {})[range[0]] ?? new THREE.BufferAttribute(m.idx.slice(range[0], range[0] + range[1]), 1)); g.instanceCount = 0;
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); g.boundingBox = new THREE.Box3(new THREE.Vector3(-1e5, -1e5, -1e5), new THREE.Vector3(1e5, 1e5, 1e5)); return g;
    }, mk = (range, material, order) => {
      const idxAttr = new THREE.BufferAttribute(m.idx.slice(range[0], range[0] + range[1]), 1); (L0.idx ??= {})[range[0]] = idxAttr;
      const g = geoOf(range, inst);
      const mesh = new THREE.Mesh(g, material); mesh.userData.range = range; mesh.frustumCulled = false; mesh.renderOrder = order; mesh.visible = false; mesh.position.set(origin[0], 0, origin[1]); mesh.name = `${t.id}.L${lod}` + (material === mats.glass ? '.glass' : ''); group.add(mesh); parts.push(mesh); return mesh;
    };
    if (two) { mk(m.groups.opaque, mats.opaque, 0); mk(m.groups.glass, mats.glass, 5); } else mk([0, m.idx.length], mats.opaque, 0);
    t.lods[lod] = { parts, inst, buf, cap, mesh: m, tris: m.tris, n: 0, geoOf };
    stats.geomMs.push({ type: t.id, lod, ms: performance.now() - t0, tris: m.tris, verts: m.verts, kb: (m.pos.byteLength + m.nrm.byteLength + m.info.byteLength + m.pa.byteLength + m.uv.byteLength + m.idx.byteLength) / 1024 });
    return t.lods[lod];
  }
  function grow(L, need) {
    let cap = L.cap; while (cap < need) cap *= 2; if (cap === L.cap) return;
    L.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * F), F); L.inst = attrs.map((_, i) => new THREE.InterleavedBufferAttribute(L.buf, 4, i * 4)); L.cap = cap;
    for (const mesh of L.parts) { mesh.geometry = L.geoOf(mesh.userData.range, L.inst); }      // a new geometry makes three build a new render object around the bigger buffer
  }

  const add = (id, o) => {
    const t = types.get(id); if (!t) return; stats.added++;
    if ((t.n + 1) * F > t.q.length) { const q = new Float32Array(t.q.length * 2); q.set(t.q); t.q = q; }
    const q = t.q, b = t.n++ * F, c = o.color ?? [0.5, 0.5, 0.5];
    q[b] = o.x - origin[0]; q[b + 1] = o.y ?? 0; q[b + 2] = o.z - origin[1]; q[b + 3] = o.yaw ?? 0; q[b + 4] = o.wheel ?? 0; q[b + 5] = o.steer ?? 0; q[b + 6] = o.pitch ?? 0; q[b + 7] = o.bob ?? 0;
    q[b + 8] = c[0]; q[b + 9] = c[1]; q[b + 10] = c[2]; q[b + 11] = o.flake ?? 0; q[b + 12] = o.brake ?? 0; q[b + 13] = o.head ?? 0; q[b + 14] = o.ind ?? 0; q[b + 15] = o.dirt ?? 0;
    q[b + 16] = o.seed ?? 0; q[b + 17] = o.roll ?? 0; q[b + 18] = o.livery ?? 0; q[b + 19] = o.wear ?? 0;
  };
  /** Add ready records (20 floats each, world x/z) from a typed array: a parked-car cell. */
  const addRaw = (id, arr) => {
    const t = types.get(id); if (!t) return; const n = arr.length / F; stats.added += n;
    if ((t.n + n) * F > t.q.length) { let c = t.q.length; while (c < (t.n + n) * F) c *= 2; const q = new Float32Array(c); q.set(t.q.subarray(0, t.n * F)); t.q = q; }
    t.q.set(arr, t.n * F); for (let i = 0; i < n; i++) { const b = (t.n + i) * F; t.q[b] -= origin[0]; t.q[b + 2] -= origin[1]; } t.n += n;
  };
  const tmpLod = [];
  /** Cull, pick the level, write the buffers. Call once per frame after all add()s. */
  function flush(camera) {
    camera.updateMatrixWorld(); pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pm, env.renderer?.coordinateSystem, revOf(camera));
    const cx = camera.position.x - origin[0], cz = camera.position.z - origin[1], cy = camera.position.y, D = tier.lod.map((d) => d * lodScale), far2 = D[3] * D[3]; let drawn = 0, culled = 0, far = 0, cap = tier.cap; stats.byLod.fill(0); stats.draws = 0; stats.tris = 0;
    for (const t of types.values()) {
      const n = t.n; const counts = [0, 0, 0, 0]; if (tmpLod.length < n) tmpLod.length = n;
      for (let i = 0; i < n; i++) {
        const b = i * F, dx = t.q[b] - cx, dz = t.q[b + 2] - cz, dy = t.q[b + 1] - cy, d2 = dx * dx + dy * dy + dz * dz, sc = t.scale;
        if (d2 > far2 * sc * sc) { tmpLod[i] = -1; far++; continue; }
        if (cull) { sphere.center.set(t.q[b] + origin[0], t.q[b + 1] + t.radius * 0.4, t.q[b + 2] + origin[1]); sphere.radius = t.radius + 0.6; if (!frustum.intersectsSphere(sphere)) { tmpLod[i] = -1; culled++; continue; } }
        if (drawn >= cap) { tmpLod[i] = -1; far++; continue; }
        const d = Math.sqrt(d2) / sc, l = d < D[0] ? 0 : d < D[1] ? 1 : d < D[2] ? 2 : 3; tmpLod[i] = l; counts[l]++; drawn++;
      }
      for (let l = 0; l < 4; l++) {
        let L = t.lods[l]; if (!counts[l] && !L) continue; if (!L) L = make(t, l); grow(L, counts[l]);
        let k = 0; const dst = L.buf.array;
        if (counts[l]) for (let i = 0; i < n; i++) { if (tmpLod[i] !== l) continue; dst.set(t.q.subarray(i * F, i * F + F), k * F); k++; }
        L.buf.needsUpdate = true;
        for (const mesh of L.parts) { mesh.geometry.instanceCount = k; mesh.visible = k > 0; if (k) { stats.draws++; stats.tris += k * (mesh.geometry.index.count / 3); } }
        stats.byLod[l] += k;
      }
      t.n = 0;
    }
    stats.drawn = drawn; stats.culled = culled; stats.tooFar = far;
    return stats;
  }
  const setOrigin = (x, z) => { const dx = x - origin[0], dz = z - origin[1]; origin[0] = x; origin[1] = z; group.traverse((m) => { if (m.isMesh) m.position.set(x, 0, z); }); return [dx, dz]; };
  const remove = (id) => { const t = types.get(id); if (!t) return; for (const L of t.lods) if (L) for (const m of L.parts) { group.remove(m); const g = m.geometry; setTimeout(() => g.dispose(), 300); } types.delete(id); stats.types = types.size; };
  const dispose = () => { group.traverse((m) => { if (m.isMesh) m.geometry.dispose(); }); mats.opaque.dispose(); mats.glass.dispose(); };
  /** Build every level of the named types now (the first frame of a type otherwise pays for it). */
  const prebuild = (ids = [...types.keys()], lods = [0, 1, 2, 3]) => { for (const id of ids) { const t = types.get(id); for (const l of lods) if (!t.lods[l]) make(t, l); } };
  return { group, define, add, addRaw, flush, setOrigin, remove, setStyle: mats.setStyle, materials: mats, stats, types, dispose, prebuild, tier, toLinear, origin };
}
