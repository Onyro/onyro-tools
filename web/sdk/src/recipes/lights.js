// Light particles and attached lights. A SHARED feature for every recipe: 1. a few REAL point lights (no shadows) riding animated points: a strand tip, a swarm agent, any recipe anchor. The points are copied by a tiny compute pass into a probe buffer and read back (K x 16 bytes, one frame late), so the lights follow what the GPU simulates without a full readback. 2. LIGHT PARTICLES: N small glowing motes drifting around the elements on a curl-like noise field plus the shared wind, respawned at emitter points (an element's top, a recipe's tips). They are drawn as additive soft sprites (two sizes: the mote and a faint big halo that reads as lit air). 3. a LIGHT GRID: a coarse 3D buffer filled every frame by a compute pass from the brightest M particles (one thread per cell, a loop over the lights). Any material samples it with rig.lightGrid.at(worldPos): the recipe sweeps add it automatically (env.lightGrid), the ground and proxies use the same call. Cost is bounded by cells x M and by the tier budget. Budgets (TIERS): phone 256 particles / 48 lights in the grid / 2 point lights; desktop 1024 / 128 / 4; high 2048 / 192 / 6.
import { TAU, mulberry, hashSeed } from './util.js';

export const LIGHT_TIERS = { phone: { n: 256, m: 48, point: 2, cell: 1.0 }, desktop: { n: 700, m: 128, point: 4, cell: 0.7 }, high: { n: 2048, m: 192, point: 6, cell: 0.55 } };

export function createLightRig(env, o = {}) {
  const { THREE, TSL, renderer, wind } = env, tier = LIGHT_TIERS[o.tier ?? 'desktop'] ?? LIGHT_TIERS.desktop;
  const { Fn, If, uniform, storage, instanceIndex, float, uint, vec2, vec3, vec4, mix, sin, cos, pow, normalize, dot, length, max, min, floor, fract, abs, clamp, positionGeometry, hash, mx_noise_float, positionWorld, cameraPosition, varyingProperty } = TSL;
  const N = o.particles ?? tier.n, M = Math.min(o.lights ?? tier.m, N), box = o.box ?? [-12, 0, -12, 12, 5, 12], cell = o.cell ?? tier.cell, emit = o.emitters?.length ? o.emitters : [[0, 1, 0, 6]];
  const gx = Math.max(2, Math.ceil((box[3] - box[0]) / cell)), gy = Math.max(2, Math.ceil((box[4] - box[1]) / cell)), gz = Math.max(2, Math.ceil((box[5] - box[2]) / cell)), NG = gx * gy * gz;
  const col = (c) => { const k = new THREE.Color(); k.set(c); return [k.r, k.g, k.b]; }, pal = (o.colors ?? ['#9ff4ff', '#ffd9a0', '#ff9ad0']).map(col);
  const att = (a) => new THREE.StorageBufferAttribute(a, 4), P0 = new Float32Array(N * 4), V0 = new Float32Array(N * 4), C0 = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) { const rnd = mulberry(hashSeed('light-' + i, o.seed ?? 1)), e = emit[i % emit.length], a = rnd() * TAU, r = Math.sqrt(rnd()) * e[3]; P0.set([e[0] + Math.cos(a) * r, e[1] + rnd() * 2, e[2] + Math.sin(a) * r, rnd() * 14], i * 4); V0.set([0, 0, 0, 0.02 + rnd() * 0.035], i * 4); const c = pal[i % pal.length]; C0.set([c[0], c[1], c[2], 0.5 + rnd()], i * 4); }
  const E = new Float32Array(emit.length * 4); emit.forEach((e, i) => E.set(e, i * 4));
  const PA = att(P0), VA = att(V0), CA = att(C0), EA = att(E), GA = att(new Float32Array(NG * 4)), nE = emit.length;
  const rwP = storage(PA, 'vec4', N), rwV = storage(VA, 'vec4', N), roP = storage(PA, 'vec4', N).toReadOnly(), roV = storage(VA, 'vec4', N).toReadOnly(), roC = storage(CA, 'vec4', N).toReadOnly(), roE = storage(EA, 'vec4', nE).toReadOnly();
  const rwG = storage(GA, 'vec4', NG), roG = storage(GA, 'vec4', NG).toReadOnly();
  const U = { dt: uniform(1 / 60), gain: uniform(o.gain ?? 1), radius: uniform(o.radius ?? 3.2), boxMin: uniform(new THREE.Vector3(box[0], box[1], box[2])), boxSize: uniform(new THREE.Vector3(box[3] - box[0], box[4] - box[1], box[5] - box[2])), sprite: uniform(o.size ?? 0.04), halo: uniform(o.halo ?? 0.55) };
  const t = wind.U.time;

  const sim = Fn(() => {
    const i = instanceIndex, p = rwP.element(i), v = rwV.element(i), age = p.w, life = float(8).add(hash(i.add(77)).mul(8)), q = p.xyz.mul(0.35).add(vec3(0, t.mul(0.12), 0));
    const flow = vec3(mx_noise_float(q.add(vec3(0, 0, 3.1))), mx_noise_float(q.add(vec3(7.7, 1.1, 0))).mul(0.6).add(0.15), mx_noise_float(q.add(vec3(2.2, 9.4, 5.5)))).mul(v.w.mul(14)), drift = wind.field ? wind.field.driftAt(p.xyz) : wind.at(p.xyz).mul(0.0045);   // optional velocity field (sdk/src/fields): the motes ride the air that was stirred (m/s)
    const np = p.xyz.add(flow.mul(U.dt)).add(drift.mul(U.dt)).toVar(), na = age.add(U.dt).toVar();
    If(na.greaterThan(life), () => {                                                    // respawn at an emitter
      const e = roE.element(hash(i.add(uint(na.mul(13)).mul(7919))).mul(nE).toUint().min(uint(nE - 1))), a = hash(i.mul(3).add(11)).mul(TAU).add(na), r = hash(i.add(5)).sqrt().mul(e.w);
      np.assign(vec3(e.x.add(cos(a).mul(r)), e.y.add(hash(i.add(9)).mul(1.4)), e.z.add(sin(a).mul(r)))); na.assign(0);
    });
    rwP.element(i).assign(vec4(np, na));
  })().compute(N);
  const grid = Fn(() => {
    const g = instanceIndex, ix = g.mod(gx), iy = g.div(gx).mod(gy), iz = g.div(gx * gy), c = U.boxMin.add(vec3(ix.toFloat().add(0.5), iy.toFloat().add(0.5), iz.toFloat().add(0.5)).mul(U.boxSize.div(vec3(gx, gy, gz)))), sum = vec3(0, 0, 0).toVar();
    for (let j = 0; j < M; j++) {                                                       // the M brightest-by-index particles light the grid (a fixed stride keeps them spread over the field)
      const id = Math.floor((j * N) / M), p = roP.element(id), C = roC.element(id), d = length(p.xyz.sub(c)), f = max(float(1).sub(d.div(U.radius)), 0), life = float(8).add(hash(uint(id + 77)).mul(8)), fade = sin(clamp(p.w.div(life), 0, 1).mul(Math.PI));
      sum.addAssign(vec3(C.x, C.y, C.z).mul(C.w).mul(f.mul(f)).mul(fade));
    }
    rwG.element(g).assign(vec4(sum.mul(U.gain).mul(0.3), 0));
  })().compute(NG);
  const atFn = Fn(([wp]) => {                                                           // trilinear sample of the grid at a world position (TSL), black outside the box
    const g = wp.sub(U.boxMin).div(U.boxSize.div(vec3(gx, gy, gz))).sub(0.5), f0 = floor(g), fr = g.sub(f0), out = vec3(0, 0, 0).toVar();
    for (let k = 0; k < 8; k++) { const dx = k & 1, dy = (k >> 1) & 1, dz = (k >> 2) & 1, cx = clamp(f0.x.add(dx), 0, gx - 1), cy = clamp(f0.y.add(dy), 0, gy - 1), cz = clamp(f0.z.add(dz), 0, gz - 1);
      const w = (dx ? fr.x : float(1).sub(fr.x)).mul(dy ? fr.y : float(1).sub(fr.y)).mul(dz ? fr.z : float(1).sub(fr.z)); out.addAssign(roG.element(cz.mul(gx * gy).add(cy.mul(gx)).add(cx).toUint()).xyz.mul(w)); }
    const inside = float(wp.x.greaterThan(U.boxMin.x).and(wp.x.lessThan(U.boxMin.x.add(U.boxSize.x))).and(wp.z.greaterThan(U.boxMin.z)).and(wp.z.lessThan(U.boxMin.z.add(U.boxSize.z))));
    return out.mul(inside);
  }), at = (wp) => atFn(wp);

  // ---- sprites: a soft additive disc per particle plus a big faint halo, camera-facing quads
  const quad = new THREE.InstancedBufferGeometry(); quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3)); quad.setIndex([0, 1, 2, 2, 1, 3]); quad.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3)); quad.instanceCount = N;
  const vUV = varyingProperty('vec2', 'moteUV'), vC = varyingProperty('vec3', 'moteC');
  const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  mat.positionNode = Fn(() => {
    const i = instanceIndex, p = roP.element(i), C = roC.element(i), life = float(8).add(hash(i.add(77)).mul(8)), fade = sin(clamp(p.w.div(life), 0, 1).mul(Math.PI)), tw = float(0.65).add(sin(t.mul(2.2).add(C.w.mul(40))).mul(0.35));
    const toCam = normalize(cameraPosition.sub(p.xyz)), right = normalize(vec3(toCam.z.negate(), 0, toCam.x)), up = TSL.cross(toCam, right), sz = U.sprite.mul(float(0.7).add(C.w.mul(0.5))).mul(fade.add(0.02));
    vUV.assign(positionGeometry.xy); vC.assign(vec3(C.x, C.y, C.z).mul(C.w).mul(fade).mul(tw));
    return p.xyz.add(right.mul(positionGeometry.x.mul(sz))).add(up.mul(positionGeometry.y.mul(sz)));
  })();
  const r2 = dot(vUV, vUV);
  mat.colorNode = vC.mul(pow(max(float(1).sub(r2), 0), 2.5).mul(3.0));
  const haloMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  haloMat.positionNode = Fn(() => { const i = instanceIndex, p = roP.element(i), toCam = normalize(cameraPosition.sub(p.xyz)), right = normalize(vec3(toCam.z.negate(), 0, toCam.x)), up = TSL.cross(toCam, right), sz = U.sprite.mul(6); vUV.assign(positionGeometry.xy);
    const C = roC.element(i), life = float(8).add(hash(i.add(77)).mul(8)), fade = sin(clamp(p.w.div(life), 0, 1).mul(Math.PI)); vC.assign(vec3(C.x, C.y, C.z).mul(C.w).mul(fade)); return p.xyz.add(right.mul(positionGeometry.x.mul(sz))).add(up.mul(positionGeometry.y.mul(sz))); })();
  haloMat.colorNode = vC.mul(pow(max(float(1).sub(r2), 0), 3.0).mul(U.halo).mul(0.03));
  const group = new THREE.Group(), motes = new THREE.Mesh(quad, mat), halo = new THREE.Mesh(quad, haloMat); for (const m of [motes, halo]) { m.frustumCulled = false; m.renderOrder = 20; group.add(m); } halo.renderOrder = 19;

  // ---- attached point lights: tracked points -> probe buffer -> small readback -> PointLight positions
  const K = o.pointLights ?? tier.point, lights = [], tracked = []; let probe = null, probeKernel = null, reading = false, tm = 0;
  for (let i = 0; i < K; i++) { const l = new THREE.PointLight(0xffffff, 0, o.lightDistance ?? 5, 2); l.visible = false; group.add(l); lights.push(l); }
  function rebuildProbe() {
    probe = att(new Float32Array(Math.max(tracked.length, 1) * 4)); const wP = storage(probe, 'vec4', Math.max(tracked.length, 1));
    probeKernel = Fn(() => { const k = instanceIndex; for (let j = 0; j < tracked.length; j++) { const T = tracked[j]; If(k.equal(j), () => { wP.element(k).assign(vec4(T.at(), 1)); }); } })().compute(Math.max(tracked.length, 1));
  }
  /** Ride a point light on a strand: pool = a recipe pool, strand = its (sorted) strand index, v = 0..1 along it. Returns the PointLight (colour and intensity can be changed live). */
  function attach(pool, strand, v = 1, opts = {}) {
    const light = lights[tracked.length]; if (!light) return null;
    const sid = TSL.uint(strand); tracked.push({ pool, at: () => { const F = pool.frameAt(sid, float(v)); return F.P; } }); light.color.set(opts.color ?? '#9ff4ff'); light.intensity = opts.intensity ?? 18; light.visible = true; rebuildProbe(); return light;
  }
  function detachAll() { tracked.length = 0; for (const l of lights) { l.visible = false; l.intensity = 0; } probe = null; probeKernel = null; }
  function pull() {
    if (reading || !probe || !tracked.length) return; reading = true;
    renderer.getArrayBufferAsync(probe).then((buf) => { const a = new Float32Array(buf); tracked.forEach((_, i) => { if (Number.isFinite(a[i * 4])) lights[i].position.set(a[i * 4], a[i * 4 + 1] + 0.05, a[i * 4 + 2]); }); reading = false; }).catch(() => { reading = false; });
  }
  let acc = 0;
  return { group, lightGrid: { at, cells: NG, dims: [gx, gy, gz] }, lights, attach, detachAll, N, M, U, tracked, stats: { particles: N, gridCells: NG, lightsInGrid: M, pointLights: () => tracked.length },
    step(dt) { acc = Math.min(acc + dt, 3 / 60); while (acc >= 1 / 60) { acc -= 1 / 60; renderer.compute(sim); renderer.compute(grid); } if (probeKernel) { renderer.compute(probeKernel); tm += dt; pull(); } },
    update() {}, dispose() { quad.dispose(); mat.dispose(); haloMat.dispose(); for (const l of lights) l.dispose?.(); } };
}
void TAU;
