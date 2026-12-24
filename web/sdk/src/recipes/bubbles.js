// Rising bubble streams. Instanced iridescent spheres in columns: no simulation, the path is a closed form of time (rise, widening wobble, growth), so a thousand bubbles cost one draw call and no compute. createBubbles(env, { columns: [[x, y, z],...], perColumn = 36, height = 5, radius = 0.05, speed = 0.12, spread = 0.2 }) -> { group, update(), dispose() } env = { THREE, TSL, wind }. Bubbles are transparent (thin-film hue by view angle, fresnel rim), drawn after the opaque layers.
import { mulberry, hashSeed } from './util.js';
export function createBubbles(env, o = {}) {
  const { THREE, TSL, wind } = env, { Fn, float, vec3, vec4, mix, sin, cos, pow, normalize, dot, abs, clamp, fract, positionGeometry, normalLocal, attribute, varyingProperty, transformNormalToView, positionView, normalViewGeometry: normalView } = TSL;
  const cols = o.columns ?? [[0, 0, 0]], per = o.perColumn ?? 36, N = cols.length * per, H = o.height ?? 5, R0 = o.radius ?? 0.05, speed = o.speed ?? 0.12, spread = o.spread ?? 0.2;
  const sph = new THREE.SphereGeometry(1, 14, 10), geo = new THREE.InstancedBufferGeometry(); geo.index = sph.index; geo.setAttribute('position', sph.attributes.position); geo.setAttribute('normal', sph.attributes.normal); geo.instanceCount = N;
  const base = new Float32Array(N * 4); cols.forEach((c, i) => { const rnd = mulberry(hashSeed('bubbles-column-' + i, o.seed ?? 1)); for (let k = 0; k < per; k++) base.set([c[0], c[1], c[2], rnd()], (i * per + k) * 4); });
  geo.setAttribute('bubbleBase', new THREE.InstancedBufferAttribute(base, 4));
  const vN = varyingProperty('vec3', 'bubN'), vL = varyingProperty('float', 'bubL'), mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.08, metalness: 0, transparent: true, depthWrite: false });
  mat.positionNode = Fn(() => {
    const b = attribute('bubbleBase', 'vec4'), s = b.w, t = wind.U.time, life = fract(t.mul(speed).mul(float(0.6).add(s.mul(0.8))).add(s.mul(13.7))), up = life.mul(H), w = sin(life.mul(9).add(s.mul(40))).mul(life.add(0.15)).mul(spread), w2 = cos(life.mul(7).add(s.mul(23))).mul(life.add(0.15)).mul(spread);
    const r = float(R0).mul(float(0.5).add(s.mul(1.1))).mul(float(0.55).add(life.mul(0.7))).mul(TSL.smoothstep(0.0, 0.06, life)).mul(float(1).sub(TSL.smoothstep(0.9, 1.0, life)));
    vN.assign(normalize(normalLocal)); vL.assign(life);
    return b.xyz.add(vec3(w.add(wind.U.wd.x.mul(life).mul(wind.U.ws).mul(0.5)), up, w2.add(wind.U.wd.y.mul(life).mul(wind.U.ws).mul(0.5)))).add(positionGeometry.mul(r));
  })();
  mat.normalNode = transformNormalToView(normalize(vN));
  const ndv = abs(dot(normalize(normalView), normalize(positionView.negate()))), fres = pow(float(1).sub(ndv), 2.0), hue = vec3(0.5, 0.5, 0.5).add(cos(vec3(0, 2.1, 4.2).add(ndv.mul(6)).add(vL.mul(3))).mul(0.5));
  mat.colorNode = hue.mul(0.5); mat.emissiveNode = hue.mul(fres).mul(0.9).add(vec3(0.6, 0.8, 1).mul(0.06)); mat.opacityNode = clamp(float(0.1).add(fres.mul(0.8)), 0, 0.9);
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 12; mesh.name = 'recipe-bubbles'; env.glass?.upgrade(mat, mesh, { thickness: 0.5, dispersion: 1.5, absorb: 0 }); const group = new THREE.Group(); group.add(mesh);
  return { group, N, tris: sph.index.count / 3 * N, update() {}, dispose() { geo.dispose(); mat.dispose(); } };
}
