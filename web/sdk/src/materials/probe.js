// Reflection probes: a mirror ball in a white room must reflect THE ROOM, not a stock sky. const probe = createProbe({ THREE, TSL, renderer }, scene, { position: [0, 1.2, 0], box: { min: [-3, 0, -2], max: [3, 3, 2] }, hide: [ball], size: 256 }); lib.setProbe(probe); // every material class reflects it (and lights from it: its blurred mips are the ambient light of the room) probe.update({ bounces: 2 }); // capture the scene from the probe's position: 6 faces, then PMREM. On demand: after the room changes, not every frame. probe.applyToScene(scene); // and a stock three material (the botany plants, a stranger's MeshStandardMaterial) uses the same capture as scene.environment How: a cube capture (CubeCamera, half float, so a window stays brighter than a wall) is turned into a PMREM (the roughness mips) by OUR OWN generator call, outside any render pass, and read by `ProbeEnv`, a node that stands where three's EnvironmentNode asks for its environment. For a room the lookup is BOX-PROJECTED: the ray from the shaded point is intersected with the room's box and the cube is read towards that hit point as seen from the probe, so a table 2 m from the wall reflects the wall where it really is (parallax), not at infinity. Two bounces: the second capture is rendered with the first one's reflections on, so a chrome ball appears chrome in the mirror it faces. A probe is a few ms and a few MB (256 px x 6 faces x half float = 3 MB + the mips).

import { drewHow, leftClock } from '../lens/draw-whole.js';
import { mrtAwareAll } from './mrt.js';

const CLASSES = new WeakMap();
function envClass(THREE, TSL) {
  let C = CLASSES.get(THREE); if (C) return C;
  const { positionWorld, normalize, vec3, float, max, min, mix, step, pmremTexture, reflectVector } = TSL;
  C = class ProbeEnv extends THREE.TempNode {
    static get type() { return 'LensProbeEnv'; }
    // three walks a node's own properties for its cache key (r170: the enumerable ones; r186: every own name not starting with _), and probe.envNode is this node: kept as _probe
    constructor(probe) { super('vec3'); Object.defineProperty(this, '_probe', { value: probe, enumerable: false }); }
    get probe() { return this._probe; }
    setup(builder) {
      const ctx = builder.context, p = this.probe, u = p.u;
      const dir = (ctx.getUV ? ctx.getUV(this) : reflectVector), level = ctx.getTextureLevel ? ctx.getTextureLevel(this) : float(0);
      const P = positionWorld, d = normalize(dir).add(vec3(1e-5)).toVar(), far = max(u.boxMax.sub(P).div(d), u.boxMin.sub(P).div(d)), tFar = min(min(far.x, far.y), far.z),
        hit = P.add(d.mul(max(tFar, 0))), inside = step(u.boxMin.x, P.x).mul(step(P.x, u.boxMax.x)).mul(step(u.boxMin.y, P.y)).mul(step(P.y, u.boxMax.y)).mul(step(u.boxMin.z, P.z)).mul(step(P.z, u.boxMax.z)),
        boxed = hit.sub(u.centre), aim = normalize(mix(normalize(dir), normalize(boxed), u.boxOn.mul(inside)));
      return pmremTexture(p.pmrem.texture, aim, level).mul(u.intensity);
    }
  };
  CLASSES.set(THREE, C); return C;
}

export const ProbeEnv = { for: envClass };

/**
 * env: { THREE, TSL, renderer };  scene: what is captured
 * opts: { position [x,y,z] (where the capture is taken: the middle of the room, at the height of what reflects), size 256, near 0.05, far 100,
 *         box { min, max } (the room, for box projection; omit for an open scene), hide [objects] (hidden during the capture: the ball itself), intensity 1 }
 */
export function createProbe(env, scene, opts = {}) {
  const { THREE, TSL, renderer } = env, { uniform } = TSL, Env = envClass(THREE, TSL);
  const size = opts.size ?? 256, position = new THREE.Vector3(...(opts.position ?? [0, 1.5, 0]));
  // three r183+: WebGLCubeRenderTarget is WebGL only; WebGPU takes CubeRenderTarget
  const rt = new (THREE.CubeRenderTarget ?? THREE.WebGLCubeRenderTarget)(size, { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const cam = new THREE.CubeCamera(opts.near ?? 0.05, opts.far ?? 100, rt), gen = new THREE.PMREMGenerator(renderer);
  const u = { boxMin: uniform(new THREE.Vector3(-1e4, -1e4, -1e4)), boxMax: uniform(new THREE.Vector3(1e4, 1e4, 1e4)), centre: uniform(position.clone()), boxOn: uniform(0), intensity: uniform(opts.intensity ?? 1) };
  const LEFT = leftClock('The reflections');
  const probe = {
    THREE, TSL, rt, cam, u, position, hide: opts.hide ?? [], scene, size, captures: 0, ms: 0, pmrem: gen.fromCubemap(rt.texture),
    /** where the capture is taken, and (optionally) the box it is projected onto */
    setBox(box) { if (box) { u.boxMin.value.set(...box.min); u.boxMax.value.set(...box.max); u.boxOn.value = 1; } else u.boxOn.value = 0; return probe; },
    setPosition(x, y, z) { position.set(x, y, z); u.centre.value.copy(position); return probe; },
    /** capture now. bounces 2 = the second capture sees the first one's reflections. Returns ms. */
    update({ bounces = 1, hide = null } = {}) {
      mrtAwareAll(renderer, probe.scene);
      // glass is a layer that samples the frame buffer (transmission): it cannot be drawn into a cube face (the copy is the size of the screen), and it would only tint the room. It reflects, but is not in the capture.
      const glass = []; probe.scene.traverse((o) => { if (o.isMesh && o.visible && o.material?.userData?.lensClass === 'glass') glass.push(o); });
      const t0 = performance.now(), list = [...(hide ?? probe.hide), ...glass], was = list.map((o) => o.visible); for (const o of list) o.visible = false;
      cam.position.copy(position); cam.updateMatrixWorld(true);
      clearTimeout(probe.again); let whole = true; try { for (let i = 0; i < bounces; i++) whole = drewHow(renderer, () => { cam.update(renderer, probe.scene); probe.pmrem = gen.fromCubemap(rt.texture, probe.pmrem); }) !== 'left' && whole; }
      finally { list.forEach((o, i) => { o.visible = was[i]; }); }
      if (whole) LEFT.clear(); if (!whole && !probe.gone && LEFT.again(renderer)) probe.again = setTimeout(() => { if (!probe.gone) probe.update({ bounces, hide }); }, 500);   /* something of it still compiled; leftClock ends it */
      probe.captures++; probe.ms = performance.now() - t0; return probe.ms;
    },
    /** use this capture as scene.environment too (stock materials: botany, a stranger's MeshStandardMaterial). It is not box projected. */
    applyToScene(s = scene) { s.environment = probe.pmrem.texture; return probe; },
    get texture() { return probe.pmrem.texture; },
    dispose() { probe.gone = true; clearTimeout(probe.again); rt.dispose(); probe.pmrem?.dispose?.(); gen.dispose(); },
  };
  probe.envNode = TSL.nodeObject(new Env(probe));         // nodeObject: the chaining methods (.context, .mul ...) three adds to wrapped nodes
  if (opts.box) probe.setBox(opts.box);
  return probe;
}
