// The studio: a portrait setup for one subject (a flower, a recipe, a Library asset, a product). What it gives a subject: sweep a seamless backdrop (a floor curving up into a wall) in a colour that sets the subject off ('auto' reads the subject's own colours), lit by the rig, not flat: a pool of light behind the subject falling off to the edges and the top, the floor-to-wall curve shading softly, a background light for the halo light a rig of soft area lights (sdk/src/studio/rigs.js: three-point, clamshell, Rembrandt, butterfly, rim, top, window), each a softbox with a size, a colour temperature and the light it puts on the subject; the key casts a soft shadow that widens with distance (as a softbox's does); a contact shadow; speculars show the softboxes' shapes focus depth of field on the subject (the sweep falls softly out of focus) camera a little orbit and dolly by drag or wheel, eased, inside limits, and a gentle parallax with the mouse trace optional: when the camera is still, the WebGPU path tracer (sdk/src/pathtrace) resolves the picture with true area-light shadows and bounce const studio = createStudio({ THREE, TSL, renderer, scene, camera, subject, backdrop: 'auto' | '#hex', light: 'three-point' | 'clamshell' | 'rembrandt' | 'butterfly' | 'rim' | 'top' | 'window', dof: true, shadows: true, lightControl: false | true | { theme: 'dark' | 'light', position: 'top-right' }, orbit: { yaw: 25, pitch: 10, dolly: [0.85, 1.15] }, parallax: true, view: { yaw: 22, pitch: 10, distance: 1.2 } }); await studio.ready; each frame: studio.update(dt); studio.render() studio.frame(subject, view) fits a new subject; setBackdrop('auto' | '#hex'); dispose() light: setLight(rig) the page's choice (the older names 'soft', 'rim', 'macro' still work); setRig(rig, { angle, warmth }) the viewer's choice, which wins over the page's until cleared (setRig(null)); studio.on('light', fn) after any change (rimDir and keyDir are updated: petals and leaves take their back light from rimDir); setTrace(true) turns the path-traced still on. the coming Photo studio scene): ownCamera false (the host keeps its camera; frame() never moves it), background false (the host keeps its sky), plinth 'marble' | 'none' and setPlinth(kind) (studio/plinth.js: the subject stands on the block, the sweep on the floor under it), traceLights (default on: the rig's softboxes as rect lights of light/local-lights.js, so the ray/path tracer lights with them), setTrace(true) mounts THE ray/path tracer (trace/photo.js; keepTrace: dispose leaves it to the page). Angles are in degrees; distance 1 frames the subject's bounding sphere exactly (more = more room); view.box, view.target and view.floor override the subject's own bounds, centre and floor height. The studio owns the camera and the lights while it lives; its post stack is the page's only PostProcessing. Notes and numbers:
import { RIGS, RIG_ALIASES, RIG_ORDER, kelvin, rectFormFactor, warmK, around, softShadowFilter } from './rigs.js';
import { threeCompat } from '../recipes/three-compat.js';
import { wheelAmount } from '../cam-control.js';
export { RIGS, RIG_ORDER, kelvin, rectFormFactor } from './rigs.js';

const RAD = Math.PI / 180;
let LTC = null;
/** three's LTC tables for RectAreaLight (WebGPU: RectAreaLightNode.setLTC), loaded once per page */
const loadLTC = (THREE) => (LTC ??= import('three/addons/lights/RectAreaLightTexturesLib.js').then(({ RectAreaLightTexturesLib }) => { THREE.RectAreaLightNode.setLTC(RectAreaLightTexturesLib.init()); return true; }));

/** the subject's own colour: saturated, non-green vertex or material colours weigh most (a flower is its petals, not its stem) -> [h (deg), s, l] */
export function subjectHue(subject) {
  let x = 0, y = 0, ws = 0, ls = 0, n = 0; const hsl = (r, g, b) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn; if (d < 1e-5) return [0, 0, l]; const s = d / (1 - Math.abs(2 * l - 1)); const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, s, l]; };
  const add = (r, g, b) => { const [h, s, l] = hsl(r, g, b), green = h > 70 && h < 170 ? 0.12 : 1, w = s * s * green; x += Math.cos(h * RAD) * w; y += Math.sin(h * RAD) * w; ws += w; ls += l; n++; };
  subject?.traverse?.((m) => { if (!m.isMesh) return; const a = m.geometry?.attributes?.aCol ?? m.geometry?.attributes?.color;
    if (a) { const k = a.normalized && a.array instanceof Uint8Array ? 1 / 255 : 1, step = Math.max(1, Math.floor(a.count / 1500)); for (let i = 0; i < a.count; i += step) add(a.array[i * a.itemSize] * k, a.array[i * a.itemSize + 1] * k, a.array[i * a.itemSize + 2] * k); }
    else for (const mt of [].concat(m.material)) if (mt?.color) add(mt.color.r, mt.color.g, mt.color.b); });
  if (!n) return [0, 0, 0.5]; const h = (Math.atan2(y, x) / RAD + 360) % 360, s = Math.min(1, Math.hypot(x, y) / Math.max(ws, 1e-6) * Math.sqrt(ws / n) * 1.6);
  return [h, s, ls / n];
}
/* a backdrop that sets a colour off */
export function backdropFor([h, s]) {
  if (s < 0.12) return '#4a5260';
  if (h >= 250 && h < 320) return '#e7b9c8';
  if (h >= 320 || h < 15) return '#4c1823';
  if (h >= 15 && h < 65) return '#b9b2cb';
  if (h >= 65 && h < 170) return '#e8d8c4';
  return '#efc8ad';
}

export function createStudio(o) {
  threeCompat(o.THREE);
  const { THREE, TSL, renderer, scene, camera } = o, canvas = o.canvas ?? renderer.domElement, orbit = { yaw: 25, pitch: 10, dolly: [0.85, 1.15], ...(o.orbit ?? {}) };
  const shadowsOn = o.shadows !== false; if (shadowsOn) renderer.shadowMap.enabled = true;
  const group = new THREE.Group(); group.name = 'studio'; scene.add(group);
  const listeners = {}, emit = (ev, d) => { for (const f of listeners[ev] ?? []) try { f(d); } catch (e) { console.warn('[studio]', e); } };
  // ---- the sweep: a floor that curves up into a wall, in units of the subject's radius (scaled by frame()); a matte paper the rig lights
  const prof = []; for (let i = 0; i <= 6; i++) prof.push([6 - 7.5 * i / 6, 0]); for (let i = 1; i <= 14; i++) { const a = (i / 14) * Math.PI / 2; prof.push([-1.5 - 1.6 * Math.sin(a), 1.6 - 1.6 * Math.cos(a)]); } for (let i = 1; i <= 6; i++) prof.push([-3.1, 1.6 + 7 * i / 6]);
  const P = [], I = [], W = 9; prof.forEach(([z, y]) => { for (const x of [-W, -W / 3, W / 3, W]) P.push(x, y, z); });
  // wound to face up and towards the camera (the first sweep faced away and was culled, so only the background colour showed)
  for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < 3; i++) { const a = j * 4 + i, b = a + 1, c = a + 4, d = c + 1; I.push(a, b, c, b, d, c); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); sg.setIndex(I); sg.computeVertexNormals();
  const { positionLocal, float, length, smoothstep } = TSL;
  const sm = new THREE.MeshStandardNodeMaterial({ color: '#e7b9c8', roughness: 0.94, metalness: 0 }); sm.name = 'studio-sweep';
  const sweep = new THREE.Mesh(sg, sm); sweep.receiveShadow = true; sweep.name = 'studio-sweep'; group.add(sweep);
  // ---- the contact shadow: a soft dark pool under the subject (on top of the key light's shadow); not a surface for the path tracer
  const cm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false }), cr = length(positionLocal.xz);
  cm.colorNode = TSL.vec3(0, 0, 0); cm.opacityNode = float(1).sub(smoothstep(0.15, 1, cr)).mul(0.3); cm.polygonOffset = true; cm.polygonOffsetFactor = -2;
  const contact = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), cm); contact.name = 'studio-contact'; contact.renderOrder = 1; contact.userData.ptSkip = true; contact.userData.rtOverlay = true; group.add(contact);
  // ---- light: four softbox slots (the first is the key and casts the shadow), a background light aimed at the backdrop, and the studio's bounce (a hemisphere light).
  // The set never changes, only its positions, sizes, colours and intensities: switching rigs never rebuilds a shader (three keys every material by its lights).
  const slots = [0, 1, 2, 3].map((i) => { const l = new THREE.RectAreaLight(0xffffff, 0, 1, 1); l.name = 'studio-light-' + i; return l; });
  const bgLight = new THREE.RectAreaLight(0xffffff, 0, 1, 1); bgLight.name = 'studio-light-bg';
  const hemi = new THREE.HemisphereLight(0xfff8f2, 0x6a5a60, 0.16), key = slots[0];
  const SU = { size: TSL.uniform(0.02), near: TSL.uniform(1), far: TSL.uniform(10) };
  if (shadowsOn) {
    key.shadow = new THREE.DirectionalLight().shadow; key.target = new THREE.Object3D(); key.castShadow = true; group.add(key.target);
    key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0006; key.shadow.filterNode = softShadowFilter(TSL, SU);
  }
  group.add(hemi);
  const rimDir = new THREE.Vector3(0, 0.4, -1).normalize(), keyDir = new THREE.Vector3(0, 0.6, 1).normalize();
  // ---- the camera: base pose from frame(), a small eased orbit and dolly, parallax
  const S = { c: new THREE.Vector3(), R: 1, yaw0: 0, pitch0: 12 * RAD, dist0: 3.2, yaw: 0, pitch: 0, dolly: 1, ty: 0, tp: 0, td: 1, px: 0, py: 0, drag: null, floor: 0,
    pageRig: RIG_ALIASES[o.light] ?? (RIGS[o.light] ? o.light : 'three-point'), userRig: null, angle: 0, warmth: 0, backdrop: o.backdrop ?? 'auto', hex: '#e7b9c8', lit: [] };
  const onDown = (e) => { S.drag = { x: e.clientX, y: e.clientY, ty: S.ty, tp: S.tp }; };
  const onMove = (e) => { const r = canvas.getBoundingClientRect(); S.px = ((e.clientX - r.left) / Math.max(r.width, 1)) * 2 - 1; S.py = ((e.clientY - r.top) / Math.max(r.height, 1)) * 2 - 1;
    if (S.drag) { S.ty = Math.max(-orbit.yaw, Math.min(orbit.yaw, S.drag.ty - (e.clientX - S.drag.x) * 0.25)); S.tp = Math.max(-orbit.pitch, Math.min(orbit.pitch, S.drag.tp + (e.clientY - S.drag.y) * 0.15)); } };
  const onUp = () => { S.drag = null; };
  const onWheel = (e) => { S.td = Math.max(orbit.dolly[0], Math.min(orbit.dolly[1], S.td * Math.exp(wheelAmount(e) * 0.0008))); e.preventDefault(); };
  /* o.ownCamera false leaves the camera to the host (its own orbit, fly and walk): no drag, wheel or parallax here, frame() never moves it */
  if (o.ownCamera !== false) { canvas.addEventListener('pointerdown', onDown); addEventListener('pointermove', onMove); addEventListener('pointerup', onUp); canvas.addEventListener('wheel', onWheel, { passive: false }); }
  const rigName = () => S.userRig ?? S.pageRig;
  /** set the rig's lights round the subject: positions in the sweep's frame (the camera looks down its -z), kept inside the sweep and above the floor; each light aimed at the subject */
  function place() {
    const rig = RIGS[rigName()] ?? RIGS['three-point'], R = S.R, cy = S.c.y - S.floor, v = new THREE.Vector3(), lit = [];
    rig.lights.forEach((L, i) => { if (i < slots.length) lit.push({ ...L, az: L.az + (i === 0 ? S.angle : 0) }); });
    let best = -1; rimDir.set(0, 0.4, -1);
    slots.forEach((l, i) => {
      const L = lit[i]; if (!L) { l.intensity = 0; return; }
      const dir = around(0, L.az, L.el); let d = L.d;
      if (dir[2] * d < -2.6) d = -2.6 / dir[2];
      let ly = cy / R + dir[1] * d; if (ly < 0.12) { ly = 0.12; }
      v.set(dir[0] * d, ly - cy / R, dir[2] * d).multiplyScalar(R).applyAxisAngle(THREE.Object3D.DEFAULT_UP, S.yaw0);
      l.position.copy(S.c).add(v); l.up.set(0, 1, 0); if (Math.abs(dir[1]) > 0.97) l.up.set(-Math.sin(S.yaw0), 0, -Math.cos(S.yaw0)); l.lookAt(S.c);
      const dd = v.length() / R; l.width = L.w * R; l.height = L.h * R; l.intensity = L.E / rectFormFactor(L.w, L.h, dd);
      l.color.setRGB(...kelvin(L.role === 'rim' ? L.K : warmK(L.K, S.warmth)));
      const toL = v.clone().normalize(); if (i === 0) keyDir.copy(toL);
      if ((L.role === 'rim' || toL.dot(new THREE.Vector3(Math.sin(S.yaw0), 0, Math.cos(S.yaw0))) < -0.3) && L.E > best) { best = L.E; rimDir.copy(toL); }
      L.dist = +dd.toFixed(2);
    });
    if (best < 0) rimDir.copy(keyDir);
    // the key's soft shadow: an orthographic shadow camera from the softbox, wide enough for the subject and the floor round it; the penumbra uses the softbox's size
    if (shadowsOn) {
      const sc = key.shadow.camera, half = R * 2.6, dk = key.position.distanceTo(S.c); sc.left = sc.bottom = -half; sc.right = sc.top = half; sc.near = Math.max(R * 0.05, dk - R * 3); sc.far = dk + R * 9; sc.updateProjectionMatrix();
      key.target.position.copy(S.c); key.shadow.normalBias = R * 0.012; SU.size.value = Math.sqrt(key.width * key.height) / (2 * half); SU.near.value = sc.near; SU.far.value = sc.far;
    }
    // the background light: a small softbox behind the subject, aimed at the wall (the halo); one-sided, so it never lights the subject
    const B = rig.bg; v.set(B.x * R, Math.max(0.2 * R, B.y * R), -1.75 * R).applyAxisAngle(THREE.Object3D.DEFAULT_UP, S.yaw0);
    bgLight.position.set(S.c.x + v.x, S.floor + v.y, S.c.z + v.z); bgLight.up.set(0, 1, 0);
    const wall = new THREE.Vector3(B.x * R, Math.max(0.2 * R, B.y * R) + 0.15 * R, -3.1 * R).applyAxisAngle(THREE.Object3D.DEFAULT_UP, S.yaw0); bgLight.lookAt(S.c.x + wall.x, S.floor + wall.y, S.c.z + wall.z);
    bgLight.width = bgLight.height = B.size * R; bgLight.intensity = B.E / rectFormFactor(B.size, B.size, 1.35); bgLight.color.setRGB(...kelvin(warmK(B.K, S.warmth)));
    hemi.intensity = rig.amb; S.lit = lit; mirror(lit); emit('light', { rig: rigName(), angle: S.angle, warmth: S.warmth });
  }
  function setBackdrop(b, subject) {
    S.backdrop = b; S.hex = b === 'auto' ? backdropFor(subjectHue(subject ?? S.subject)) : b; const col = new THREE.Color(S.hex); sm.color.copy(col);
    // the bounce of the studio: the paper's own colour from below and round, a little of it from above
    hemi.color.setRGB(1, 1, 1).lerp(col, 0.3); hemi.groundColor.copy(col).multiplyScalar(0.75);
    // past the paper's edges: the paper as it falls off into the dark
    const bg = col.clone().multiplyScalar(0.18); if (o.background !== false) scene.background = bg; if (scene.fog && o.background !== false) scene.fog.color.copy(bg); return S.hex;
  }
  /** the subject casts the key's shadow and receives it (petals on petals, a nose on a cheek); see-through and overlay materials do not cast */
  function shade(subject) {
    if (!shadowsOn || o.subjectShadows === false) return;
    subject.traverse((m) => { if (!m.isMesh || m.userData?.rtOverlay) return; const mt = Array.isArray(m.material) ? m.material[0] : m.material; if (!mt) return;
      const see = mt.transparent || (mt.transmission ?? 0) > 0 || mt.depthWrite === false; m.receiveShadow = true; if (!see) m.castShadow = true; });
  }
  /** fit the stage to a subject: centre, radius, the sweep under and behind it, lights, the camera's base pose (view: { yaw, pitch, distance } in degrees and radii) */
  function frame(subject, view = {}) {
    // view.box = [[x, y, z], [x, y, z]] when the subject's own bounds are not its drawn size (instanced or shader-placed geometry)
    S.subject = subject; S.view = view; const box = view.box ? new THREE.Box3(new THREE.Vector3(...view.box[0]), new THREE.Vector3(...view.box[1])) : new THREE.Box3().setFromObject(subject, true); if (box.isEmpty()) box.set(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1, 0.5));
    box.getCenter(S.c); const size = box.getSize(new THREE.Vector3()); S.R = Math.max(size.x, size.y, size.z) * 0.5 || 0.5;
    S.yaw0 = (view.yaw ?? o.view?.yaw ?? 22) * RAD; S.pitch0 = (view.pitch ?? o.view?.pitch ?? 10) * RAD; const half = Math.min(camera.fov, 2 * Math.atan(Math.tan(camera.fov * RAD / 2) * camera.aspect) / RAD) * RAD / 2;
    S.dist0 = (view.distance ?? o.view?.distance ?? 1.2) * S.R / Math.sin(half); if (view.target) S.c.fromArray(view.target); const foot = view.floor ?? box.min.y; let floor = foot; if (plinth && plinth.kind !== 'none') floor = plinth.fit(box).floor; S.floor = floor;   /* on a plinth the sweep and the lights stand on the floor under the block */
    sweep.position.set(S.c.x, floor, S.c.z); sweep.rotation.y = S.yaw0; sweep.scale.setScalar(S.R);
    contact.position.set(S.c.x, foot + S.R * 0.002, S.c.z); contact.scale.setScalar(Math.max(size.x, size.z) * 0.62 + S.R * 0.15);
    shade(subject); place(); setBackdrop(S.backdrop, subject); S.ty = S.tp = 0; S.td = 1; S.yaw = S.pitch = 0; S.dolly = 1; if (o.ownCamera !== false) update(1);
    if (U.focus) U.focus.value = S.dist0; if (U.ap) U.ap.value = 0.0085 / (3 * S.R); if (U.fl) U.fl.value = 0.011 / U.ap.value; rt?.invalidate(); return { centre: S.c.toArray(), radius: S.R };
  }
  function update(dt = 1 / 60) {
    const k = 1 - Math.exp(-dt * 5), pa = o.parallax === false || S.drag ? 0 : 1;
    S.yaw += (S.ty + S.px * 3 * pa - S.yaw) * k; S.pitch += (S.tp - S.py * 2 * pa - S.pitch) * k; S.dolly += (S.td - S.dolly) * k;
    const az = S.yaw0 + S.yaw * RAD, el = S.pitch0 + S.pitch * RAD, d = S.dist0 * S.dolly;
    camera.position.set(S.c.x + Math.sin(az) * Math.cos(el) * d, S.c.y + Math.sin(el) * d, S.c.z + Math.cos(az) * Math.cos(el) * d); camera.lookAt(S.c);
    if (U.focus) U.focus.value = camera.position.distanceTo(S.c);
  }
  // ---- depth of field: one PostProcessing for the page (scene pass with MSAA, then DOF focused on the subject); the area lights join once three's LTC tables are in
  const U = {}; let post = null, rt = null, ui = null;
  const ready = (async () => {
    await loadLTC(THREE); group.add(...slots, bgLight); place();
    if (o.dof === false) return null;
    const { dof } = await import('three/addons/tsl/display/DepthOfFieldNode.js'), sp = TSL.pass(scene, camera, { samples: 4 });
    // three r180's DepthOfFieldNode takes (focus distance, focal length, bokeh scale): full blur at focalLength metres from the focus, which r170's (aperture, maxblur) reached at maxblur / aperture
    U.focus = TSL.uniform(S.dist0); U.ap = TSL.uniform(0.0085 / (3 * S.R)); U.fl = TSL.uniform(0.011 / U.ap.value); post = new THREE.RenderPipeline(renderer);
    post.outputNode = +THREE.REVISION >= 180 ? dof(sp.getTextureNode(), sp.getViewZNode(), U.focus, U.fl, 1) : dof(sp.getTextureNode(), sp.getViewZNode(), U.focus, U.ap, TSL.uniform(0.011)); return post;
  })().catch((e) => { console.warn('[studio] setup', e?.message ?? e); return null; });
  /* the studio's path-traced still ran the first tracer (sdk/src/pathtrace/switch.js), now retired; setTrace stays so callers keep */
  /* setTrace(true) mounts THE ray/path tracer (sdk/src/trace/photo.js) on this stage, its panel the app's (web/build-trace-ui.js when the page has it), its settings the one record (trace/trace-settings.js) */
  async function setTrace(on) {
    if (!on) { if (rt) { rt.engine.setEnabled ? rt.engine.setEnabled(false) : (rt.engine.state.on = false); } emit('trace', { state: 'off' }); return null; }   /* the engine's one setEnabled */
    if (!rt) { const { mountTracePhoto } = await import('../trace/photo.js'), g0 = globalThis.__tracePhoto, eng = (g0?.boundTo?.({ renderer, scene }) ? g0 : null) ?? mountTracePhoto({ renderer, scene, camera });   /* reuse only an engine bound to THIS renderer and scene */ if (!eng) { emit('trace', { state: 'off' }); return null; } rt = { engine: eng, update() {}, invalidate() { try { eng.rebuild?.(false, false, { cause: 'studio frame' }); } catch { /* not built yet */ } }, dispose() { if (!o.keepTrace) eng.dispose?.(); } }; }
    if (rt.engine.setEnabled) rt.engine.setEnabled(true); else { rt.engine.state.on = true; const box = rt.engine.panel?.querySelector?.('[data-k="on"]'); if (box) box.checked = true; } emit('trace', { state: 'on' }); return rt.engine;   /* setEnabled builds the first BVH (state.on alone waited for one nobody built) */
  }
  /* the rig's softboxes as rect area lights of the one light list (light/local-lights.js), so the traced picture is lit by the same softboxes the page draws; o.traceLights false: none */
  const LLH = []; let LLR = null; if (o.traceLights !== false) import('../light/local-lights.js').then((m) => { LLR = m.localLights(); mirror(S.lit); }).catch((e) => console.warn('[studio] trace lights', e?.message ?? e));
  function mirror(lit) {
    if (!LLR) return; const lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b, R0 = new THREE.Vector3(), D0 = new THREE.Vector3();
    slots.forEach((l, i) => { const L = lit?.[i]; if (!L || !(l.intensity > 0) || !group.visible) { LLH[i]?.set({ level: 0 }); return; }
      D0.copy(S.c).sub(l.position); const d = D0.length(); D0.normalize(); R0.set(1, 0, 0).applyQuaternion(l.quaternion); const A = l.width * l.height, I = L.E * (d * d + A / Math.PI), k = Math.max(1e-6, lum(l.color));
      const def = { kind: 'rect', position: l.position.toArray(), direction: D0.toArray(), uAxis: R0.toArray(), size: [l.width, l.height], lumens: I * Math.PI * 1000, colour: [l.color.r / k, l.color.g / k, l.color.b / k], level: 1, range: d * 6 + 1, name: l.name, owner: 'studio' };
      if (LLH[i]) LLH[i].set(def); else LLH[i] = LLR.add(def); });
  }
  /* a plinth under the subject (studio/plinth.js), 'none' by default so every studio page is as it was */
  let plinth = null; const plinthReady = (async () => { const { createPlinth } = await import('./plinth.js'); plinth = createPlinth({ THREE, TSL }, o.plinth ?? 'none'); group.add(plinth.mesh); return plinth; })().catch((e) => { console.warn('[studio] plinth', e?.message ?? e); return null; });
  async function setPlinth(kind) { const p = await plinthReady; if (!p) return null; p.setKind(kind); if (S.subject) frame(S.subject, S.view ?? {}); emit('plinth', { kind: p.kind }); return p.kind; }
  if (o.subject) frame(o.subject, o.view ?? {});
  const api = { group, ready, frame, update, sweep, hemi, key, slots, bgLight, rimDir, keyDir, RIGS, RIG_ORDER,
    setBackdrop: (b) => setBackdrop(b),
    /** the page's rig (the viewer's choice, if any, wins) */
    setLight(kind) { S.pageRig = RIG_ALIASES[kind] ?? (RIGS[kind] ? kind : 'three-point'); place(); },
    /** the viewer's rig and dials: angle turns the key round the subject (degrees from the rig's own), warmth -1..1 shifts the lights' colour temperature (the rims keep theirs) */
    setRig(kind, { angle, warmth } = {}) { if (kind !== undefined) S.userRig = kind === null ? null : RIG_ALIASES[kind] ?? (RIGS[kind] ? kind : S.userRig); if (angle !== undefined) S.angle = Math.max(-90, Math.min(90, angle)); if (warmth !== undefined) S.warmth = Math.max(-1, Math.min(1, warmth)); place(); },
    get rig() { return rigName(); }, get angle() { return S.angle; }, get warmth() { return S.warmth; }, get lit() { return S.lit; },
    setTrace, get trace() { return rt; }, setPlinth, get plinth() { return plinth; }, plinthReady,
    on(ev, f) { (listeners[ev] ??= []).push(f); return () => { listeners[ev] = listeners[ev].filter((x) => x !== f); }; },
    get backdrop() { return S.hex; }, get centre() { return S.c; }, get radius() { return S.R; },
    render() { rt?.update(); if (post) post.render(); else renderer.render(scene, camera); },
    dispose() { canvas.removeEventListener('pointerdown', onDown); removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); canvas.removeEventListener('wheel', onWheel); ui?.remove?.(); rt?.dispose(); for (const h of LLH) h?.remove?.(); plinth?.dispose(); group.removeFromParent(); sg.dispose(); sm.dispose(); contact.geometry.dispose(); cm.dispose(); key.shadow?.map?.dispose?.(); post?.dispose?.(); post = null; } };
  if (o.lightControl) ready.then(() => import('./light-control.js')).then(({ createLightControl }) => { ui = createLightControl(api, typeof o.lightControl === 'object' ? o.lightControl : {}); }).catch((e) => console.warn('[studio] light control', e?.message ?? e));
  return api;
}
