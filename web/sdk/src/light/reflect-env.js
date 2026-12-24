// reflect-env.js: WHAT A REFLECTION SEES WHERE THE SCREEN DOES NOT KNOW. The coverage cascade (Ben Houston's three.js lighting notes, method only): screen-space where the screen shows the reflected point (water-mirror.js ssrNode on the frame copy), then the sky as the frame drew it where the reflected direction is on screen and far, then the scene's own sky light (its hemisphere) where neither is; all of it dimmed where the sky is hidden (the bounce field's sky view: overhangs, crowns, roofs), so glass and water get darker in shade. Interface skyView() -> Fn(posWorld) -> vec2(open 0..1, cover 0..1) the sky share at a point and how much is over it (a crown, a roof), from the bounce field's heights (sdk/src/light/bounce-field.js registers them in globalThis.__skyView); open 1, cover 0 without a bounce field hemiSky() -> Fn(dirWorld) -> vec3 the scene's sky light by direction: its HemisphereLight's sky colour above, a brighter horizon, its ground colour below (linear, the light's intensity in; the scene found through globalThis.BUILD.scene or the frame's scene) screenSky({ frame, depth }) -> Fn(dirView) -> vec4 the frame's own colour where a direction leaves the screen toward something far (the sky, far hills): rgb, a = 1 where known reflectEnv({ frame, depth }) -> Fn(posWorld, dirWorld, dirView, offsetPos) -> vec3 screenSky, else hemiSky, times the open sky at offsetPos (a pane looks out from its face) Cost: hemiSky is arithmetic on two uniforms; skyView one texture tap; screenSky two (depth and colour, explicit levels). Nothing runs outside the materials that call them. Code:
import * as THREE from 'three';
import { Fn, vec2, vec3, vec4, float, uniform, texture, mix, smoothstep, abs, max, clamp, step, select, getScreenPosition, perspectiveDepthToViewZ, cameraNear, cameraFar, cameraProjectionMatrix } from 'three/tsl';

let SV = null, HS = null;
function skyNodes() {
  if (SV) return SV;
  /* half float and linear, as the bounce field's own sky texture (sky-occlusion.js vRT), so swapping one for the other keeps the binding's sample type */
  const h = THREE.DataUtils.toHalfFloat, blank = new THREE.DataTexture(new Uint16Array([h(1), h(-1e4), h(0), h(1)]), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType);
  blank.magFilter = THREE.LinearFilter; blank.minFilter = THREE.LinearFilter; blank.generateMipmaps = false; blank.needsUpdate = true;
  const tex = texture(blank), vp = uniform(new THREE.Matrix4()), on = uniform(0), fy = uniform(1);
  /* once a frame: follow the bounce field's heights (a new field after a rebuild hands a new texture) */
  on.onFrameUpdate(() => { const R = globalThis.__skyView; if (R?.on && R.tex && R.vp) { if (tex.value !== R.tex) tex.value = R.tex; vp.value.copy(R.vp); fy.value = R.fy === false ? 0 : 1; return 1; } if (tex.value !== blank) tex.value = blank; return 0; });
  SV = { blank, tex, vp, on, fy };
  return SV;
}
export const skyView = () => {
  const S = skyNodes();
  return Fn(([pw]) => {
    const c = S.vp.mul(vec4(pw, 1)), m = vec2(c.x.mul(0.5).add(0.5), mix(c.y.mul(0.5).add(0.5), float(0.5).sub(c.y.mul(0.5)), S.fy)).toVar();
    const e2 = abs(m.sub(0.5)), edge = float(1).sub(smoothstep(0.4, 0.5, max(e2.x, e2.y))).mul(S.on);
    const sv = S.tex.sample(clamp(m, 0.001, 0.999)).level(0);
    const cover = smoothstep(1.2, 5, sv.g.sub(pw.y)).mul(edge);
    const open = mix(float(1), sv.r.mul(mix(float(1), float(0.35), cover)), edge);
    return vec2(clamp(open, 0, 1), cover);
  });
};
function hemiNodes() {
  if (HS) return HS;
  const sky = uniform(new THREE.Color(0.55, 0.65, 0.8)), ground = uniform(new THREE.Color(0.18, 0.17, 0.12));
  let hemi = null, from = null, at = 0;
  sky.onFrameUpdate((frame) => {
    const sc = globalThis.BUILD?.scene ?? frame?.scene ?? null, now = performance.now();
    if (sc && (sc !== from || (!hemi && now - at > 2000))) { from = sc; at = now; hemi = null; sc.traverse((o) => { if (!hemi && o.isHemisphereLight) hemi = o; }); }
    if (hemi) { const k = hemi.visible ? hemi.intensity : 0; sky.value.copy(hemi.color).multiplyScalar(k); ground.value.copy(hemi.groundColor).multiplyScalar(k); }
    return undefined;
  });
  HS = { sky, ground };
  return HS;
}
export const hemiSky = () => {
  const H = hemiNodes();
  return Fn(([d]) => {
    const up = d.y.toVar();
    const horizon = H.sky.mul(1.25).add(H.ground.mul(0.15));
    const above = mix(horizon, H.sky.mul(0.9), smoothstep(0.02, 0.6, up)), w = smoothstep(-0.12, 0.02, up);
    const col = mix(H.ground.mul(0.8), above, w);
    /* where the physical sky lights the scene, the sky above the horizon is its prefiltered cube (sdk/src/light/sky-light.js); below it the ground light stays */
    const SL = globalThis.__skyLight ?? null;
    return SL?.mixNode ? SL.mixNode(col, d, w) : col;
  });
};
export const screenSky = ({ frame, depth, farM = 350 }) => Fn(([dv]) => {
  const ok = step(dv.z, -0.02).toVar();
  const uv = getScreenPosition(dv.mul(1e4), cameraProjectionMatrix).toVar();
  const inside = step(0.002, uv.x).mul(step(uv.x, 0.998)).mul(step(0.002, uv.y)).mul(step(uv.y, 0.998)).mul(ok);
  const q = clamp(uv, 0.002, 0.998);
  const z = perspectiveDepthToViewZ(depth.sample(q).level(0).x, cameraNear, cameraFar).negate();
  const far = smoothstep(farM * 0.6, farM, z).mul(inside);
  return vec4(frame.sample(q).level(2).rgb.min(16), far);
});
export const reflectEnv = ({ frame = null, depth = null } = {}) => {
  const hs = hemiSky(), sv = skyView(), ss = frame && depth ? screenSky({ frame, depth }) : null;
  return Fn(([pw, dw, dv, at]) => {
    const h = hs(dw);
    const s = ss ? ss(dv) : null;
    const env = s ? mix(h, s.rgb, s.a) : h;
    const o = sv(at);
    /* hidden sky: what is over the point (a crown, a roof) shows its own dark underside, taken as the ground light */
    return mix(hemiNodes().ground.mul(0.6), env, o.x).mul(select(dw.y.greaterThan(0), float(1), mix(float(1), o.x, 0.5)));
  });
};
