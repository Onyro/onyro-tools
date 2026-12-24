// lod-occluder.js: the LOD service's occluder depth pass and its REST gate. The service drew its occluder scene (512 x 256), built the depth pyramid, ran the cull and read the counts back every frame from load, still or not (72 children, one material each, matrices cloned every frame). Now: the depth pass only renders when the camera, the occluder list or the service's own key changed (plus one trailing render once things rest); the cull and pyramid keep running for a short settle window (fades and hysteresis finish), then stop until something changes. Proxies not in the list are dropped; one depth material per side and position node; matrices reused; dispose() frees the target, the proxies and the materials.
import { depthTexture } from '../speed/depth-mode.js';
export function createLodRest({ THREE, renderer, cull, getList, isOn, fadeS = () => 0, size = [512, 256], settleS = 0.8 }) {
  let dRT = null, trail = false, forced = false, settle = 0, lastKey = null, hasCam = false, runs = 0, renders = 0;
  const dScene = new THREE.Scene(), proxies = new Map(), mats = new Map(), seen = new Map(), vpPair = { vp: new THREE.Matrix4(), p: new THREE.Matrix4() }, _vp = new THREE.Matrix4(), lastCam = new Float32Array(32);
  const matFor = (src) => {
    const side = src.material?.side ?? THREE.FrontSide, pn = src.material?.positionNode ?? null; let bySide = mats.get(pn); if (!bySide) mats.set(pn, bySide = new Map());
    let m = bySide.get(side); if (!m) { m = new THREE.MeshBasicNodeMaterial({ colorWrite: false, side }); if (pn) m.positionNode = pn; bySide.set(side, m); } return m;
  };
  const same = (a, b) => { for (let i = 0; i < 16; i++) if (a[i] !== b[i]) return false; return true; };
  function render(cam, list) {
    if (!dRT) { dRT = new THREE.RenderTarget(size[0], size[1], { depthBuffer: true }); dRT.depthTexture = depthTexture(THREE, size[0], size[1]); dRT.texture.name = 'lod-occluder-depth'; }
    const inList = new Set(list);
    for (const src of list) {
      let p = proxies.get(src); const mat = matFor(src);
      if (!p) { p = new THREE.Mesh(src.geometry, mat); p.matrixAutoUpdate = false; p.frustumCulled = false; proxies.set(src, p); dScene.add(p); }
      else if (p.material !== mat) p.material = mat;
      p.geometry = src.geometry; p.matrixWorld.copy(src.matrixWorld); p.visible = src.visible;
    }
    for (const [src, p] of proxies) if (!inList.has(src)) { dScene.remove(p); proxies.delete(src); seen.delete(src); }
    const prev = renderer.getRenderTarget(); renderer.setRenderTarget(dRT); renderer.render(dScene, cam); renderer.setRenderTarget(prev); renders++;
    _vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); vpPair.vp.copy(_vp); vpPair.p.copy(cam.projectionMatrix); cull.setDepth(dRT.depthTexture, vpPair);
  }
  function changedOf(cam, key, list) {
    let ch = !hasCam || forced; forced = false; const e = cam.matrixWorld.elements, pe = cam.projectionMatrix.elements;
    for (let i = 0; i < 16; i++) { if (lastCam[i] !== e[i]) ch = true; if (lastCam[16 + i] !== pe[i]) ch = true; }
    if (ch) { lastCam.set(e, 0); lastCam.set(pe, 16); hasCam = true; }
    if (!lastKey || lastKey.length !== key.length) { lastKey = Float64Array.from(key); ch = true; } else for (let i = 0; i < key.length; i++) if (lastKey[i] !== key[i]) { lastKey[i] = key[i]; ch = true; }
    if (list) {
      if (list.length !== proxies.size) ch = true;
      for (const src of list) {
        let s = seen.get(src); const el = src.matrixWorld.elements; if (!s) { seen.set(src, s = { el: new Float32Array(16), geo: null, vis: null, pv: -1, hv: -1 }); ch = true; }
        const pv = src.geometry?.attributes?.position?.version ?? 0, hv = src.material?.userData?.heightTexture?.version ?? src.userData?.occluderVersion ?? 0;   /* a land edited in place (brush, erode): the position buffer or height texture version moves */
        if (s.pv !== pv || s.hv !== hv) { ch = true; s.pv = pv; s.hv = hv; }
        if (s.geo !== src.geometry || s.vis !== src.visible || !same(s.el, el)) { ch = true; s.geo = src.geometry; s.vis = src.visible; s.el.set(el); }
      }
    }
    return ch;
  }
  function tick(cam, dt, key, always, list) {
    const ch = changedOf(cam, key, list); let doRender = false;
    if (ch) { doRender = true; trail = true; settle = Math.max(settleS, fadeS() + 0.1); }   /* the settle outlasts the cross-fade (fadeTime) */
    else if (trail) { doRender = true; trail = false; }   /* one trailing render once the view has rested */
    else settle = Math.max(0, settle - dt);
    if (list && doRender) render(cam, list);
    const run = always || ch || doRender || settle > 0; if (run) runs++; return run;
  }
  /** one frame: returns { own, run }; own = the occluder depth is ours this frame; run = the cull (and pyramid) should run. key: numbers the service's own state hashes to; always: never rest (a host depth texture) */
  function frame(cam, dt, key, always = false) {
    let list = (isOn() ? getList() : null) ?? []; if (list.length && list.some((s) => !s.parent)) { getList.touch?.(); list = list.filter((s) => s.parent); }   /* a deleted occluder leaves the list at once */
    if (!list.length) {
      cull.hiz.off(); for (const [, p] of proxies) dScene.remove(p); proxies.clear(); seen.clear();
      return { own: false, run: tick(cam, dt, key, always, null) };
    }
    return { own: true, run: tick(cam, dt, key, false, list) };
  }
  function dispose() {
    for (const [, p] of proxies) dScene.remove(p); proxies.clear(); seen.clear();
    for (const [, bySide] of mats) for (const [, m] of bySide) m.dispose?.(); mats.clear();
    if (dRT) { dRT.depthTexture?.dispose?.(); dRT.dispose?.(); dRT = null; } dScene.clear?.();
  }
  return { frame, dispose, touch() { forced = true; }, get runs() { return runs; }, get renders() { return renders; }, get proxyCount() { return proxies.size; }, get hasTarget() { return !!dRT; },
    get materialCount() { let n = 0; for (const [, b] of mats) n += b.size; return n; } };
}
