// Material layer: pool water. Opaque (no blending), its colour from the per-object tint (the pool tile colour), depth faked
// by darkening, sky reflection from the scene environment, a slow ripple shimmer, and a glow for lit pools at night.
import { objectUniforms, fadeMask } from './villa-objects.js';
import { roundedRect } from '../recipes/villa/lib/geo.js';
import { liveCausticsOn, causticClock, keyLight, causticsNode, sharedDetailTexture, shadowTimes } from '../../../recipes/sea/water-caustics.js';
/*
 * THE SUN'S CAUSTICS ON THE POOL'S FLOOR AND WALLS, live (no tracer). The water is drawn opaque with the floor seen through it in its colour, so the pattern
 * (sea/water-caustics.js, the river's own net) is projected onto that floor point along the refracted sun, sharper where the floor is shallower by the walls, drifting with the ripple,
 * faded with the depth and the sun's height, and applied to the sun's light only, inside the material's shadow term (receivedShadowNode): the villa's cascades shade it, the sky's
 * light and the mirror do not take it, and the sun's own glint on the surface is left alone. Its clock holds while the motion is paused. ?livecaustics=0 builds without it
 */
function poolCaustics(TSL, { bed, depth, near, ripple, sunGlint, share }) {
  const { float, vec2, vec3, mix, texture } = TSL, K = keyLight(), clk = causticClock();
  const sun = K.dirAt(bed), wind = vec2(0.8, 0.6);
  const c0 = causticsNode({ detail: texture(sharedDetailTexture()), bed, depth, flow: wind.mul(ripple.mul(0.12).add(0.02)), time: clk, sun, size: float(1.15), strength: ripple.mul(5).min(3).mul(near), cycle: float(2.8) });   /* the caustic band fell 1.26 -> 1.09 on View 7, so the river's own softening stays */
  /*
 * a dark camouflage print, the floor 5-7 % darker on average): a pool floor shows bright lines on its own colour, so the dark side of the net is lifted to
 * a third and the bright lines kept (the light the lines gather comes from the floor between them, which only dims a little)
 */
  const c = c0.sub(1).max(0).add(c0.sub(1).min(0).mul(0.3)).add(1);
  /* worked out once at the top of the shader (in the colour), then read by every shadow term: the cascades build each in its own branch, and a node first built there reads 0 outside it */
  const kv = vec3(1).toVar('poolCaustic');
  return { prime: (col) => TSL.Fn(() => { kv.assign(mix(vec3(1), c, share.mul(float(1).sub(sunGlint)))); return col; })(), receivedShadowNode: (shadow) => shadowTimes(shadow, kv) };
}
export const meta = { id: 'villa-water', label: 'Pool water', note: 'Opaque pool water: tile colour, fake depth, reflection, ripple shimmer, night glow.' };
export const schema = {
  ripple: { type: 'number', default: 0.5, min: 0, max: 2, step: 0.01, section: 'Garden', desc: 'Ripple shimmer on pool water (0 = still mirror).', words: ['calm water', 'rippling pool'] },
  waterDepth: { type: 'number', default: 0.55, min: 0, max: 1, step: 0.01, section: 'Garden', desc: 'How deep the water looks (darkening).', words: ['deeper looking pool'] },
};
const cache = new WeakMap();
export function uniforms(THREE, TSL) { let u = cache.get(TSL); if (!u) { u = { ripple: TSL.uniform(0.5), waterDepth: TSL.uniform(0.55) }; cache.set(TSL, u); } return u; }
export function waterMaterial(THREE, TSL) {
  const { vec3, float, mx_noise_float, positionWorld, time, mix } = TSL, U = objectUniforms(THREE, TSL), W = uniforms(THREE, TSL);
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.02, metalness: 0.05 });
  const clk = liveCausticsOn() ? causticClock() : time;   /* the ripple on the caustics' clock, so a paused scene holds both */
  const n = mx_noise_float(vec3(positionWorld.x.mul(0.9), positionWorld.z.mul(0.9), clk.mul(0.25))).mul(W.ripple);
  m.colorNode = mix(U.tint, U.tint.mul(vec3(0.3, 0.42, 0.5)), W.waterDepth).mul(float(1).add(n.mul(0.08)));
  m.roughnessNode = float(0.02).add(n.abs().mul(0.05));
  /* the small pools too: the floor a fixed 0.5 to 1.7 m down by the depth knob, seen straight through (this material has no floor model of its own) */
  if (liveCausticsOn()) {
    const { cameraPosition, normalize, dot, reflect, smoothstep, length } = TSL, V = normalize(cameraPosition.sub(positionWorld)), dist = length(cameraPosition.sub(positionWorld));
    const dep = float(0.5).add(W.waterDepth.mul(1.2)), sunG = smoothstep(0.95, 0.995, dot(reflect(V.negate(), vec3(0, 1, 0)), keyLight().dirAt(positionWorld)));
    const P = poolCaustics(TSL, { bed: positionWorld.sub(vec3(0, dep, 0)), depth: dep, near: float(1).sub(smoothstep(20, 60, dist)), ripple: W.ripple, sunGlint: sunG, share: float(0.85) });
    m.colorNode = P.prime(m.colorNode); m.receivedShadowNode = P.receivedShadowNode;
  }
  m.emissiveNode = U.tint.mul(vec3(0.6, 0.95, 1.1)).mul(U.poolLight.mul(U.night).mul(1.4));
  m.maskNode = fadeMask(THREE, TSL); m.name = 'villa-water';
  return m;
}
// a mirror variant for one big still pool of a hero house: the hero pool is water, not a mirror sheet. A calm wind ripple (two drifting noise slopes, faded with distance so far water never shimmers) bends the normal and the mirror's lookup; Fresnel for water (the mirror strong at a glancing look, the pool's body straight down); the body is the tiled floor seen through the water by Beer-Lambert absorption per channel (red goes first: blue-green, darker where the path is long, the tiles fading with depth, shallower by the walls) plus blue-green scatter, lit by the scene's own light (so it darkens in shade). g = the plan's pool { x, z, w, d, depth } in the villa's own frame (positionLocal of the water mesh).
export function mirrorMaterial(THREE, TSL, y = 0, g = null) {
  const { vec2, vec3, vec4, float, mix, positionWorld, positionLocal, cameraPosition, normalize, dot, abs, pow, max, min, clamp, exp, sqrt, smoothstep, fract, length, time, mx_noise_vec3, cameraViewMatrix } = TSL, U = objectUniforms(THREE, TSL), W = uniforms(THREE, TSL);
  const reflection = TSL.reflector({ resolutionScale: 0.5, bounces: false }); reflection.target.rotateX(-Math.PI / 2); reflection.target.position.y = y;
  /*
 * THE MIRROR HOLDS ON A STILL CAMERA.
 * The reflector drew the whole scene again every frame, from the camera as it was that frame (the still's sub-pixel jitter included), so a still view got a newly drawn mirror each frame.
 * Now it redraws only while the view moves (camera pose, lens, the pool's own plane) and for 20 frames after it stops (the scene settling), then keeps that mirror until the view moves:
 * a still camera shows one fixed reflection and saves one scene render a frame. The jitter of the lens (projection x and y offsets) is not a move. ?mirrorlive / globalThis.__mirrorLive
 * keeps the old every-frame redraw for an A/B. Counts in material.userData.mirrorStats { drawn, held }
 */
  { const rb = reflection.reflector ?? reflection, own = rb.updateBefore, st = { drawn: 0, held: 0, still: 0 }; let k0 = null;
    const live = (() => { try { return new URLSearchParams(globalThis.location?.search ?? '').get('mirrorlive') === '1'; } catch { return false; } })();
    /*
 * measured on test-villa's garden view with the mirror redrawn every frame,
 * 448 draw calls a frame with the shadow maps reused inside the mirror (a ShadowNode patch, tried) and 448 with them redrawn: the shadow cache already keeps still maps, so the patch
 * was dropped. What saves is the hold below: 297 calls and 0.83 M triangles a frame on a still camera against 448 and 1.59 M (water-glass-run.mjs frameAB)
 */
    rb.updateBefore = function (frame) {
      const c = frame.camera, e = c.matrixWorld.elements, p = c.projectionMatrix.elements, t = reflection.target.matrixWorld.elements;
      /* the drawing size is part of the view, so the mirror drawn small while the camera moved (dynamic resolution) is drawn again at full size when the frame comes back */
      const dom = frame.renderer?.domElement, k = [e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10], e[12], e[13], e[14], p[0], p[5], p[10], t[12], t[13], t[14], dom?.width ?? 0, dom?.height ?? 0];
      const moved = !k0 || k.some((v, i) => Math.abs(v - k0[i]) > 1e-4); k0 = k; st.still = moved ? 0 : st.still + 1;
      if (live || globalThis.__mirrorLive || st.still < 20 || this.hasOutput === false) { st.drawn++; return own.call(this, frame); }
      st.held++; return undefined;
    };
    reflection.__mirrorStats = st; }
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.05, metalness: 0 });
  const dep = Math.min(g?.depth ?? 1.4, 1.6), cx = g?.x ?? 0, cz = g?.z ?? 0, hw = g ? g.w / 2 : 1e3, hd = g ? g.d / 2 : 1e3;
  const toEye = cameraPosition.sub(positionWorld), dist = length(toEye).toVar(), V = toEye.div(dist).toVar();
  const LIVE = liveCausticsOn(), p = positionWorld.xz, t = LIVE ? causticClock() : time, wind = vec2(0.8, 0.6);   /* the ripple on the caustics' clock (held while paused) */
  const n1 = mx_noise_vec3(vec3(p.mul(1.1).add(wind.mul(t.mul(0.22))), t.mul(0.3))), n2 = mx_noise_vec3(vec3(p.mul(2.9).sub(wind.mul(t.mul(0.37))), t.mul(0.55).add(7)));
  const sl = n1.xy.mul(0.65).add(n2.xy.mul(0.35)).mul(W.ripple.mul(0.06)).mul(float(1).sub(smoothstep(25, 70, dist))).toVar();
  const N = normalize(vec3(sl.x.negate(), 1, sl.y.negate())).toVar();
  m.normalNode = normalize(cameraViewMatrix.mul(vec4(N, 0)).xyz);
  reflection.uvNode = reflection.uvNode.add(vec2(sl.x, sl.y.negate()).mul(0.5).div(dist.mul(0.12).add(1)));
  const NdV = max(dot(N, V), 0.001).toVar(), F = pow(float(1).sub(NdV), 3).mul(0.97).add(0.03).toVar();
  /* the floor through the water: refracted path, shallower by the walls, tiles 0.3 m (grout faded with distance and depth) */
  const lp = positionLocal.xz, rd = max(min(float(hw).sub(abs(lp.x.sub(cx))), float(hd).sub(abs(lp.y.sub(cz)))), 0);
  const dEff = float(dep).mul(mix(float(0.25), float(1), smoothstep(0, dep * 1.2, rd))).toVar();
  const cosT = sqrt(max(float(1).sub(NdV.mul(NdV).oneMinus().div(1.769)), 0.05)), path = dEff.div(cosT).add(dEff).toVar();
  const Tw = TSL.refract(V.negate(), N, 1 / 1.333), fxz = lp.add(Tw.xz.div(max(Tw.y.negate(), 0.2)).mul(dEff));
  const gq = abs(fract(fxz.div(0.3)).sub(0.5)), grout = smoothstep(0.44, 0.485, max(gq.x, gq.y)).mul(float(1).sub(smoothstep(4, 16, dist)));
  const sig = vec3(0.6, 0.12, 0.09).mul(W.waterDepth.div(0.55)), Tr = exp(sig.mul(path).negate()).toVar();
  const floor = U.tint.mul(grout.mul(-0.4).add(1)), scat = mix(vec3(0.03, 0.16, 0.19), U.tint.mul(vec3(0.2, 0.6, 0.7)), 0.3);
  m.colorNode = floor.mul(Tr).add(scat.mul(Tr.oneMinus())).mul(F.oneMinus());
  /*
 * the caustics on the floor point the view sees through the water (fxz in the pool's frame, dEff deep: shallower and so sharper by the walls), in world space for
 * the sun; only the floor's share of this pixel's colour takes them (not the blue-green scatter in the water), and not where the surface mirrors the sun itself
 */
  if (LIVE) {
    const tw = Tw.xz.div(max(Tw.y.negate(), 0.2)).mul(dEff), bedW = vec3(positionWorld.x.add(tw.x), positionWorld.y.sub(dEff), positionWorld.z.add(tw.y));
    const lum = (c) => dot(c, vec3(0.2126, 0.7152, 0.0722)), fl = lum(floor.mul(Tr)), share = fl.div(max(fl.add(lum(scat.mul(Tr.oneMinus()))), 1e-4));
    const sunG = smoothstep(0.95, 0.995, dot(TSL.reflect(V.negate(), N), keyLight().dirAt(positionWorld)));
    const P = poolCaustics(TSL, { bed: bedW, depth: dEff, near: float(1).sub(smoothstep(20, 60, dist)), ripple: W.ripple, sunGlint: sunG, share });
    m.colorNode = P.prime(m.colorNode); m.receivedShadowNode = P.receivedShadowNode; m.userData.liveCaustics = true;
  }
  m.emissiveNode = reflection.rgb.mul(F).add(U.tint.mul(vec3(0.6, 0.95, 1.1)).mul(U.poolLight.mul(U.night).mul(1.4)));
  m.maskNode = fadeMask(THREE, TSL); m.name = 'villa-water-mirror'; m.userData.water = W; m.userData.mirrorStats = reflection.__mirrorStats; m.userData.reflection = reflection;
  return { material: m, target: reflection.target, reflection, wet: g ? wetRing(THREE, TSL, g) : null };
}
// the wet stone around the pool: a dark gloss film over the coping, wettest at the water's edge, in splashes; lit, so it reads in sun and in shade. One draw.
export function wetRing(THREE, TSL, g, width = null) {
  const { float, attribute, smoothstep, mx_noise_float, positionWorld, vec3 } = TSL;
  const cw = g.shape === 'reflecting' ? 0.05 : 0.35, wd = width ?? cw + 0.18, y = g.y + 0.034;
  const inner = roundedRect(g.w, g.d, g.r ?? 0, 6).map(q => [q[0] + g.x, q[1] + g.z]), n = inner.length;
  let cx = 0, cz = 0; for (const q of inner) { cx += q[0] / n; cz += q[1] / n; }
  const nrm = (a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; let nx = dz / l, nz = -dx / l; const mx = (a[0] + b[0]) / 2 - cx, mz = (a[1] + b[1]) / 2 - cz; if (nx * mx + nz * mz < 0) { nx = -nx; nz = -nz; } return [nx, nz]; };
  const pos = [], wet = [], idx = [], front = g.edge === 'front' ? g.z + g.d / 2 - 0.01 : 1e9;
  for (let i = 0; i < n; i++) {
    const a = inner[(i + n - 1) % n], b = inner[i], c = inner[(i + 1) % n], n1 = nrm(a, b), n2 = nrm(b, c), sx = n1[0] + n2[0], sz = n1[1] + n2[1], k = 1 + n1[0] * n2[0] + n1[1] * n2[1], mx = k > 0.2 ? sx / k : sx, mz = k > 0.2 ? sz / k : sz;
    const w0 = b[1] > front ? 0 : 1;
    pos.push(b[0], y, b[1], b[0] + mx * wd, y, b[1] + mz * wd); wet.push(w0, 0);
  }
  for (let i = 0; i < n; i++) { const a = i * 2, b = ((i + 1) % n) * 2; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length / 3).fill([0, 1, 0]).flat(), 3)); geo.setAttribute('aWet', new THREE.Float32BufferAttribute(wet, 1)); geo.setIndex(idx); geo.computeBoundingSphere();
  const m = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, roughness: 0.12, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const w = attribute('aWet', 'float'), blot = smoothstep(0.1, 0.55, mx_noise_float(positionWorld.mul(vec3(1.7, 0, 1.7))).mul(0.5).add(0.5));
  m.colorNode = vec3(0.035, 0.032, 0.028); m.opacityNode = smoothstep(0, 1, w).mul(float(0.32).add(blot.mul(0.28))).add(w.mul(blot).mul(0.12)).min(0.62); m.maskNode = fadeMask(THREE, TSL); m.name = 'villa-pool-wet';
  const mesh = new THREE.Mesh(geo, m); mesh.name = 'villa-pool-wet'; mesh.renderOrder = 2; mesh.receiveShadow = true; mesh.userData = { key: 'pool-wet', tint: new THREE.Color(1, 1, 1), kind: 0, fade: 1, glow: 1 };
  return mesh;
}
export function create({ THREE, TSL, params = {} }) {
  const u = uniforms(THREE, TSL), set = p => { for (const k in p) if (u[k]) u[k].value = p[k]; }; set(params);
  const material = waterMaterial(THREE, TSL); return { material, uniforms: u, set, dispose() { material.dispose(); } };
}
