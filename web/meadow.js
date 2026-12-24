// meadow.js: where the plants stand: an endless meadow of two-layer grass (fine low blades, fewer arching ones over them), soft hills that melt into the haze, and a sky with thin cloud.
//   const M = createMeadow({ THREE, TSL, scene, sun, looks, phone })   M.fit(box): grass low enough round a small plant   M.tick(camera)   M.look(name)   M.heightAt(x, z)
// The grass is four patches of tufts that travel with the eye and wrap round, so it never ends and never grows, near to far, wider blades the further off. Nothing is uploaded after the start.
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
const { Fn, attribute, cameraPosition, clamp, color, cos, dot, exp, float, floor, fog, length, max, mix, mx_fractal_noise_float, mx_noise_float, normalize, positionGeometry, positionWorld, positionWorldDirection, pow, sin, smoothstep, time, transformNormalToView, uniform, varying, vec2, vec3 } = TSL;

/** the day, the evening and the night of the meadow: sky, haze and sun together */
export const LOOKS = {
  studio: { name: 'Day', top: '#2a6cc4', hor: '#c3def2', gnd: '#6d7f45', cloud: '#ffffff', cloudK: 0.75, glow: 0.35, key: 0xfff0d4, keyI: 3.5, sky: 0xbdd6f2, skyG: 0x8a9a58, hemiI: 1.75, fill: 0xc4d4f0, fillI: 0.25, rim: 0xfff4e6, rimI: 0.35, pos: [190, 165, 120], exp: 1 },
  dusk: { name: 'Golden hour', top: '#4f82c8', hor: '#fad2ae', gnd: '#77703f', cloud: '#ffd9b4', cloudK: 0.7, glow: 0.7, key: 0xffcf9c, keyI: 3.5, sky: 0xb4c2e2, skyG: 0x8a9358, hemiI: 1.6, fill: 0xa8b0d8, fillI: 0.25, rim: 0xffc9a0, rimI: 0.5, pos: [-215, 96, 110], exp: 1 },
  night: { name: 'Night', top: '#0d1a3c', hor: '#48618f', gnd: '#1f2a2a', cloud: '#6b7fae', cloudK: 0.5, glow: 0.3, key: 0xb4c8ff, keyI: 2.6, sky: 0x6f8ac6, skyG: 0x2a3a3a, hemiI: 1.25, fill: 0x7a90d0, fillI: 0.35, rim: 0xcfdcff, rimI: 0.7, pos: [170, 190, 130], exp: 1.2 },
};
const step3 = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** the land's height, flat where the plant stands: the same sum of slow waves here and in the shader */
export function heightAt(x, z) {
  const r = Math.hypot(x, z), a = Math.sin(x * 0.0105 + 1.3 + 1.1 * Math.sin(z * 0.0062)), b = Math.sin(z * 0.0127 + 0.4 + 0.9 * Math.sin(x * 0.0071 + 2)), c = Math.sin(x * 0.0031 + 0.6 + 1.2 * Math.sin(z * 0.0023)), d = Math.sin(z * 0.0036 + 2.1 + 1.1 * Math.sin(x * 0.0027));
  return step3(26, 190, r) * (a + b) * 5.2 + step3(150, 1000, r) * ((c + d) * 36 + 38);
}
const heightN = (p) => {
  const r = length(p), x = p.x, z = p.y, a = sin(x.mul(0.0105).add(1.3).add(sin(z.mul(0.0062)).mul(1.1))), b = sin(z.mul(0.0127).add(0.4).add(sin(x.mul(0.0071).add(2)).mul(0.9))), c = sin(x.mul(0.0031).add(0.6).add(sin(z.mul(0.0023)).mul(1.2))), d = sin(z.mul(0.0036).add(2.1).add(sin(x.mul(0.0027)).mul(1.1)));
  return smoothstep(26, 190, r).mul(a.add(b)).mul(5.2).add(smoothstep(150, 1000, r).mul(c.add(d).mul(36).add(38)));
};
const normalN = (p) => { const e = 2, h = heightN(p).toVar(); return normalize(vec3(h.sub(heightN(p.add(vec2(e, 0)))), e, h.sub(heightN(p.add(vec2(0, e)))))); };

export function createMeadow({ scene, env, ENV, phone = false }) {
  const U = { top: uniform(new THREE.Color()), hor: uniform(new THREE.Color()), cloud: uniform(new THREE.Color()), cloudK: uniform(0.5), glow: uniform(0.3), sunCol: uniform(new THREE.Color()), sunDir: uniform(new THREE.Vector3(0, 1, 0)), eye: uniform(new THREE.Vector2()), ahead: uniform(new THREE.Vector2(0, 1)), low: uniform(0.3), reach: uniform(6) };
  // ---- the sky: a clear top, a pale horizon, light round the sun, thin cloud. The haze takes its colour from the same horizon, so the last hill and the sky meet
  const horizonAt = (dir) => { const s = max(dot(dir, U.sunDir), 0); return U.hor.add(U.sunCol.mul(pow(s, 6)).mul(U.glow).mul(0.35)); };
  scene.backgroundNode = Fn(() => {
    const dir = normalize(positionWorldDirection).toVar(), up = max(dir.y, 0).toVar(), s = max(dot(dir, U.sunDir), 0).toVar(), sky = mix(horizonAt(dir), U.top, pow(smoothstep(0, 0.5, up), 0.7)).toVar();
    const q = dir.xz.div(up.add(0.14)), n = mx_fractal_noise_float(vec3(q.mul(vec2(0.55, 1.15)).add(vec2(time.mul(0.0035), 0)), 1.7), 4, 2.1, 0.52), veil = smoothstep(0.05, 0.7, n).mul(smoothstep(0.03, 0.3, up)).mul(U.cloudK);
    sky.assign(mix(sky, U.cloud, veil)); return sky.add(U.sunCol.mul(pow(s, 90).mul(0.5).add(pow(s, 1400).mul(3))).mul(U.glow));
  })();
  const seen = positionWorld.sub(cameraPosition), far = length(seen), haze = float(1).sub(exp(max(far.sub(140), 0).div(1500).pow(1.1).negate())), lie = exp(max(positionWorld.y, 0).div(90).negate()).mul(0.45).add(0.65);
  scene.fogNode = fog(horizonAt(normalize(seen)), clamp(haze.mul(lie).max(smoothstep(1700, 2500, far)), 0, 1));

  // ---- the ground's green, read by the land and by every blade, so the two never part
  const BASE = color('#3f5526'), MID = color('#5d7b38'), TIP = color('#93a955'), DRY = color('#b5a468'), COOL = color('#4a7340');
  const toneN = (p) => clamp(mx_noise_float(p.mul(0.032)).mul(0.55).add(mx_noise_float(p.mul(0.0062).add(9.1)).mul(0.75)).add(0.5), 0, 1);
  /** the land from a little way off: what a stand of these blades comes to */
  const farN = (t) => mix(mix(COOL, MID, smoothstep(0.1, 0.5, t)), TIP, smoothstep(0.35, 1, t).mul(0.75).add(0.1));
  const land = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0 }); land.name = 'meadow-land';
  { const xz = positionGeometry.xz, at = varying(xz, 'mdXZ'); land.positionNode = vec3(xz.x, heightN(xz).sub(0.01), xz.y); land.normalNode = transformNormalToView(varying(normalN(xz), 'mdN'));
    const t = toneN(at), fine = mx_noise_float(at.mul(1.7)).mul(0.5).add(0.5), away = smoothstep(20, 160, far); land.colorNode = mix(mix(BASE, MID, fine.mul(0.35).add(0.2)), farN(t), away.mul(0.8).add(0.2)); }
  const RINGS = 150, SPOKES = 144, pos = new Float32Array((RINGS + 1) * SPOKES * 3), idx = [];
  for (let i = 0; i <= RINGS; i++) { const r = i / RINGS, R = 2600 * (0.06 * r + 0.94 * r ** 3); for (let k = 0; k < SPOKES; k++) { const a = (k / SPOKES) * Math.PI * 2, o = (i * SPOKES + k) * 3; pos[o] = Math.cos(a) * R; pos[o + 2] = Math.sin(a) * R; if (i < RINGS) { const n = (k + 1) % SPOKES, A = i * SPOKES + k, B = i * SPOKES + n, C = A + SPOKES, D = B + SPOKES; idx.push(A, B, C, B, D, C); } } }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); lg.setAttribute('normal', new THREE.BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); lg.setIndex(idx); const landMesh = new THREE.Mesh(lg, land); landMesh.name = 'meadow ground'; landMesh.receiveShadow = true; landMesh.frustumCulled = false;

  // ---- the grass
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  /** a tuft: fine blades low, arching ones over them; x the side, y up the blade, z which layer (0 fine, 1 arching); aB the blade's place in the tuft, its turn and its length */
  function tuft(fine, arch, segs) {
    const P = [], B = [], I = []; for (let b = 0; b < fine + arch; b++) { const hi = b >= fine ? 1 : 0, a = rnd() * 6.283, r = Math.sqrt(rnd()), q = [Math.cos(a) * r, Math.sin(a) * r, rnd() * 6.283, 0.6 + rnd() * 0.65], v0 = P.length / 3;
      for (let s = 0; s < segs; s++) for (const x of [-1, 1]) { P.push(x, s / segs, hi); B.push(...q); } P.push(0, 1, hi); B.push(...q);
      for (let s = 0; s < segs - 1; s++) { const o = v0 + s * 2; I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } const o = v0 + (segs - 1) * 2; I.push(o, o + 1, o + 2); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 4)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(I); return g;
  }
  const centreOf = (size) => U.eye.add(U.ahead.mul(size * 0.3)), holdOf = (p, size) => float(1).sub(smoothstep(0.24, 0.49, length(p.sub(centreOf(size))).div(size)));
  function patch({ size, n, fine, arch, segs, spread, wide, tall, inner }) {
    const g = tuft(fine, arch, segs), side = Math.floor(Math.sqrt(n)), o = new Float32Array(side * side * 4); for (let i = 0; i < side * side; i++) { o[i * 4] = ((i % side) + rnd()) / side * size; o[i * 4 + 1] = (Math.floor(i / side) + rnd()) / side * size; o[i * 4 + 2] = rnd(); o[i * 4 + 3] = rnd(); }
    g.setAttribute('iO', new THREE.InstancedBufferAttribute(o, 4)); g.instanceCount = side * side;
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.82, metalness: 0, side: THREE.DoubleSide }); m.name = 'meadow-grass-' + size;
    const vC = TSL.varyingProperty('vec3', 'mgC'), vN = TSL.varyingProperty('vec3', 'mgN'), vT = TSL.varyingProperty('float', 'mgT');
    m.positionNode = Fn(() => {
      const io = attribute('iO', 'vec4'), b = attribute('aB', 'vec4'), v = positionGeometry, hi = v.z, t = v.y;
      const root = io.xy.add(floor(centreOf(size).sub(io.xy).div(size).add(0.5)).mul(size)).toVar();   /* the copy of this tuft nearest the eye's patch */
      const hold = holdOf(root, size).mul(inner ? float(1).sub(holdOf(root, inner).mul(0.95)) : float(1)).toVar();
      const clump = mx_noise_float(root.mul(0.9)).toVar(), tone = toneN(root).toVar(), wide2 = max(length(root).sub(U.reach), 0), hgt = mix(U.low, float(0.4), smoothstep(0, 1, wide2.div(U.reach.mul(1.5).add(1)))).toVar();   /* low round a small plant, knee high away from it */
      const len = hgt.mul(b.w).mul(mix(float(0.72), float(1.3), hi)).mul(clump.mul(0.45).add(io.z.mul(0.35)).add(0.85)).mul(tall).mul(hold).toVar();
      const foot = b.xy.mul(spread).mul(hgt.div(0.34).max(0.35)), place = root.add(foot).toVar(), turn = b.z.add(io.w.mul(6.283)), dir = vec2(cos(turn), sin(turn)).toVar();
      const gust = sin(dot(place, vec2(0.21, 0.13)).sub(time.mul(1.15)).add(sin(dot(place, vec2(-0.05, 0.08))).mul(1.7))).mul(0.5).add(0.5), flut = sin(time.mul(b.w.mul(1.6).add(1.3)).add(io.w.mul(40))).mul(0.06), sway = vec2(0.85, 0.5).mul(gust.mul(gust).mul(0.32).add(0.05).add(flut));
      const lean = dir.mul(mix(float(0.3), float(0.62), hi)).add(sway), bend = t.mul(t), w = float(wide).mul(hgt.div(0.34).max(0.3)).mul(mix(float(1), float(1.3), hi)).mul(float(1).sub(t.mul(t).mul(0.75))).mul(v.x).mul(smoothstep(0, 0.2, hold));
      const xz = place.add(lean.mul(bend).mul(len)).add(vec2(dir.y.negate(), dir.x).mul(w)), y = heightN(place).add(len.mul(t).mul(float(1).sub(dot(lean, lean).mul(bend).mul(0.32))));
      const n0 = normalN(place), nn = normalize(n0.add(vec3(dir.x, 0, dir.y).mul(0.28)).add(vec3(dir.y.negate(), 0, dir.x).mul(v.x.mul(0.3)))); vN.assign(nn); const away = smoothstep(3, 34, length(root.sub(U.eye))).mul(0.72).toVar(); vT.assign(t.mul(float(1).sub(away)));
      const lush = mix(mix(BASE, mix(COOL, MID, smoothstep(0.1, 0.5, tone)), smoothstep(0, 0.5, t)), TIP, smoothstep(0.3, 1, t).mul(tone.mul(0.6).add(0.25))), dry = smoothstep(0.86, 0.97, io.z.add(clump.mul(0.12))).mul(0.6).add(smoothstep(0.75, 1, t).mul(hi).mul(0.22)); vC.assign(mix(mix(lush, DRY, dry).mul(io.w.mul(0.24).add(0.88)).mul(mix(float(0.66), float(1.08), smoothstep(0, 0.6, t))), farN(tone), away));   /* further off a blade takes the land's own colour, or its root stands out as a speck */
      return vec3(xz.x, y, xz.y);
    })();
    m.colorNode = vC; m.normalNode = transformNormalToView(normalize(vN));
    m.emissiveNode = vC.mul(U.sunCol).mul(pow(max(dot(normalize(seen), U.sunDir), 0), 5)).mul(vT).mul(0.32);   /* the light through a blade, when you look towards the sun */
    const mesh = new THREE.Mesh(g, m); mesh.name = 'meadow grass ground'; mesh.frustumCulled = false; mesh.receiveShadow = true; return mesh;
  }
  /** small wild flowers in drifts: six petals flat to the sky, white, butter and lilac, none close round a small plant */
  function flowers({ size, n }) {
    const P = [0, 0.25, 0], I = []; for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; P.push(Math.cos(a), 0, Math.sin(a)); I.push(0, 1 + ((i + 1) % 6), 1 + i); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(I);
    const o = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) o[i] = rnd() * (i % 4 < 2 ? size : 1); g.setAttribute('iO', new THREE.InstancedBufferAttribute(o, 4)); g.instanceCount = n;
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.75, metalness: 0, side: THREE.DoubleSide }), vC = TSL.varyingProperty('vec3', 'mfC'); m.name = 'meadow-flowers';
    m.positionNode = Fn(() => {
      const io = attribute('iO', 'vec4'), root = io.xy.add(floor(centreOf(size).sub(io.xy).div(size).add(0.5)).mul(size)).toVar(), kind = mx_noise_float(root.mul(0.05).add(31.7)).toVar();
      /* drifts of their own: a few loose islands, thick in the middle, single flowers strewn between; how near they come to the plant wanders, so no ring stands round it */
      const isle = mx_noise_float(root.mul(vec2(0.043, 0.071)).add(4.2)).add(mx_noise_float(root.mul(0.17).add(17.3)).mul(0.45)).toVar(), chance = smoothstep(0.12, 0.62, isle).mul(0.8).add(0.045), drift = smoothstep(0, 0.04, chance.sub(io.z));
      const out = smoothstep(0.3, 0.55, length(root).div(U.reach).add(isle.mul(0.5))), keep = holdOf(root, size).mul(drift).mul(out).toVar();
      const gust = sin(dot(root, vec2(0.21, 0.13)).sub(time.mul(1.15)).add(sin(dot(root, vec2(-0.05, 0.08))).mul(1.7))).mul(0.5).add(0.5), off = length(root.sub(U.eye)), r = io.w.mul(0.012).add(0.018).mul(clamp(off.div(16), 1, 2.2)).mul(keep), h = io.w.mul(0.16).add(0.3).mul(keep);
      vC.assign(mix(mix(color('#f4f1e6'), color('#f0d264'), smoothstep(0.05, 0.12, kind)), color('#b79ad6'), smoothstep(0.2, 0.28, kind.negate())).mul(mix(float(0.78), float(1), length(positionGeometry.xz))));
      return vec3(root.x.add(positionGeometry.x.mul(r)).add(gust.mul(0.05)), heightN(root).add(h).add(positionGeometry.y.mul(r)).sub(dot(positionGeometry.xz, U.eye.sub(root).div(off.add(0.1))).mul(r).mul(0.85)), root.y.add(positionGeometry.z.mul(r)).add(gust.mul(0.03)));
    })();
    m.colorNode = vC; m.normalNode = transformNormalToView(vec3(0, 1, 0)); const mesh = new THREE.Mesh(g, m); mesh.name = 'meadow flowers ground'; mesh.frustumCulled = false; mesh.receiveShadow = true; return mesh;
  }
  const k = phone ? 0.4 : 1, patches = [ flowers({ size: 130, n: Math.round(26000 * k) }),
    patch({ size: 20, n: 20000 * k, fine: 5, arch: 2, segs: 2, spread: 0.14, wide: 0.0052, tall: 1 }),
    patch({ size: 52, n: 24000 * k, fine: 4, arch: 2, segs: 2, spread: 0.24, wide: 0.0095, tall: 1, inner: 20 }),
    patch({ size: 150, n: 24000 * k, fine: 4, arch: 1, segs: 1, spread: 0.55, wide: 0.027, tall: 1.05, inner: 52 }),
    patch({ size: 440, n: 16000 * k, fine: 3, arch: 1, segs: 1, spread: 1.9, wide: 0.085, tall: 1.1, inner: 150 }) ];
  const group = new THREE.Group(); group.name = 'meadow ground'; group.add(landMesh, ...patches); scene.add(group); env.ground.visible = false;

  const dirV = new THREE.Vector3();
  const api = { group, heightAt,
    look(name) { const L = LOOKS[name] ?? LOOKS.studio; U.top.value.set(L.top); U.hor.value.set(L.hor); U.cloud.value.set(L.cloud); U.cloudK.value = L.cloudK; U.glow.value = L.glow; U.sunCol.value.set(L.key); U.sunDir.value.set(...L.pos).normalize(); },
    /** the grass keeps low round what stands here: a tenth of its height at most, never over a violet */
    fit(box) { if (!box) return; const h = box.max[1] - box.min[1], r = Math.max(box.max[0] - box.min[0], box.max[2] - box.min[2]) / 2; U.low.value = Math.max(0.012, Math.min(0.38, h * 0.09)); U.reach.value = Math.min(24, Math.max(h, r) * 1.2 + 0.2); },
    tick(camera, free = false) { camera.getWorldDirection(dirV); U.eye.value.set(camera.position.x, camera.position.z); const l = Math.hypot(dirV.x, dirV.z); if (l > 0.05) U.ahead.value.set(dirV.x / l, dirV.z / l).multiplyScalar(Math.min(1, l * 1.6)); if (free) { const y = heightAt(camera.position.x, camera.position.z) + 0.4; if (camera.position.y < y) camera.position.y = y; } },
    apply(name) { api.look(name); } };
  ENV.stages.add(api); api.look(ENV.look); return api;
}
/** the stage lights take the meadow's day, evening and night: called before the stage is made */
export const meadowLooks = (ENV) => { for (const [k, L] of Object.entries(LOOKS)) Object.assign(ENV.looks[k], L); };
