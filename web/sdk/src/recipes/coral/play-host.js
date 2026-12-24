// play-host.js: THE PLAYGROUND'S HOST over the coral stage. What every playground client shares: the whole window with the subject shifted clear of the panel (and the map when docked), an orbit camera, the frame rate, the viewing light (Studio, Art, Clay, Soft), a thumbnail of the view, a camera fitted once per preset round any box, and the generic panel (sdk/src/recipes/playground.js) with the page's UI parts. The clients (play-bundle.js the radial bundle, play-component.js any component graph, play-mesh.js the small meshes) say what is drawn; this says how it is seen. const H = await createPlayHost(stage, { ui }) stage: createCoralStage(...)'s, mode 'play'; ui: { curveEditor, curveStyles, info, openMap, css(href, id) } from the page (the SDK never imports the app's files), all optional H.start(client, o) -> pg (createPlayground's api, plus pg.controls, pg.light, pg.snapshot, pg.reframe) o: { save, initialLight, preset } H.frame(box, { base, centre, minRad, minY, elev }) (elev: radians above the horizon, default -0.1; frame-pose.js) H.onTick(fn) H.group H.clear() H.light H.controls
import { isSkyDepth } from '../../speed/depth-mode.js';
import { OrbitControls } from '../../cam-control.js';
import { createPlayground } from '../playground.js';
import { createFlyCamera } from '../fly-camera.js';
import { framePose, DEFAULT_ELEV } from './frame-pose.js';
import { RIG } from '../../lens/paint/stage-light.js';
import { atRest } from '../../fields/breath.js';
import { warmObjects, warmSubject, installLayerWarm } from '../../shading/layer-warm.js';

// ---- THE VIEWING LIGHT. Four ways to see: Studio (the default, for judging forms): a warm key from above, in front and to the left, with soft shadows; a cool fill from the other side; a rim behind that lifts the crown off the background; GTAO in the crevices and at the foot (a depth-only pass at half size, atmosphere.js depthOnlyPass); no haze; a calm darker gradient with a floor that melts into it. Art: the coral studios' backlit peach haze, exactly as before. Clay: one pale clay under the studio light, the form alone. Soft: a plain warm backdrop, as in a product shot. The studio's lights keep their place to the camera's heading. Light values and uniforms only: a switch never rebuilds or recompiles; the post swaps between two small chains.
export async function viewingLight(E) {
  const { THREE, TSL, scene, camera, LOOK, IV, SUN, SUNU, SUNV, VIEW, HD, post, sp, front, sun, hemi } = E;
  const { uniform, float, vec4, mix, smoothstep, length, positionWorld, select } = TSL;
  const ART = { hd: HD.value, glow: LOOK.glow.value, fwd: LOOK.fwd.value, ivGlow: IV.glow.value, sky: hemi.color.clone(), ground: hemi.groundColor.clone(), front: front.color.clone(), sun: sun.color.clone(), sunI: sun.intensity };
  const ST = { sky: new THREE.Color(RIG.sky), ground: new THREE.Color(RIG.ground), key: new THREE.Color(RIG.key), fill: new THREE.Color(RIG.fill) };   // the studio's values live in lens/paint/stage-light.js (the kind stage draws its base view with the same rig)
  const SO = { sky: new THREE.Color('#fff6ee'), ground: new THREE.Color('#e6d6c6'), key: new THREE.Color('#fff4ea'), fill: new THREE.Color('#ffe9dc'), top: new THREE.Color('#fbefe4').multiplyScalar(1.35), low: new THREE.Color('#f3e2d2').multiplyScalar(1.3), mid: new THREE.Color('#fff6ee').multiplyScalar(1.4), floor: new THREE.Color('#f1e3d4') };
  const VS = { top: VIEW.top.value.clone(), low: VIEW.low.value.clone(), mid: VIEW.mid.value.clone() };
  const rim = new THREE.DirectionalLight(0xfff0e0, 0); scene.add(rim, rim.target);   // added before the first frame: the materials compile once with it
  // the floor: lit and shadowed like the subject, fading into the background's own colour by its distance from the foot (no edge anywhere)
  const FL = { ctr: uniform(new THREE.Vector3()), r: uniform(new THREE.Vector2(1, 3)) }, floorMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.92, metalness: 0, color: 0x3a3430 }); floorMat.fog = false;
  floorMat.outputNode = vec4(mix(TSL.output.rgb, VIEW.bg, smoothstep(FL.r.x, FL.r.y, length(positionWorld.xz.sub(FL.ctr.xz)))), 1);
  const FLOOR0 = floorMat.color.clone(), floor = new THREE.Mesh(new THREE.CircleGeometry(1, 72).rotateX(-Math.PI / 2), floorMat); floor.receiveShadow = true; floor.visible = false; floor.userData.shared = true; scene.add(floor);
  // the studio's post: the scene times GTAO (no depth of field: every part sharp); Art keeps its depth of field
  let studioOut = null, aoN = null, dpP = null; const AOK = uniform(0.85), artOut = post?.outputNode ?? null;
  if (sp) try {
    const [{ ao }, { depthOnlyPass }] = await Promise.all([import('three/addons/tsl/display/GTAONode.js'), import('../../light/atmosphere.js')]);
    const dp = (dpP = TSL.pass(scene, camera, { samples: 0 })); dp.setResolutionScale(0.5); depthOnlyPass(THREE, TSL, dp, scene);   // GTAO needs a single-sampled depth
    const depth = dp.getTextureNode('depth'); aoN = ao(depth, null, camera); aoN.resolutionScale = 0.5; aoN.samples.value = 12;
    const a = select(isSkyDepth(TSL, depth.r, 1e-5), float(1), aoN.getTextureNode().r), col = sp.getTextureNode();
    studioOut = vec4(col.rgb.mul(mix(float(1), a, AOK)), col.a);
  } catch (e) { console.warn('[playground] studio AO off:', e?.message ?? e); }
  let mode = 'studio', ivory = false, at = null, held = false;   /* held: another light owns the stage (the photo studio's softboxes, web/library-play-studio.js): these four lights are off and the floor hidden */
  const F = new THREE.Vector3(), R = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), D = new THREE.Vector3();
  const aim = (L, x, y, z) => { D.set(0, 0, 0).addScaledVector(F, x).addScaledVector(R, y).addScaledVector(Y, z).normalize(); L.position.copy(at.ctr).addScaledVector(D, 20); L.target.position.copy(at.ctr); L.target.updateMatrixWorld(); return D; };
  function values() {
    const st = mode !== 'art', so = mode === 'soft';
    VIEW.bgK.value = st ? 1 : 0; VIEW.clay.value = mode === 'clay' ? 1 : 0; HD.value = st ? 0 : ART.hd; floor.visible = st && !!at;
    for (const x of ['top', 'low', 'mid']) VIEW[x].value.copy(so ? SO[x] : VS[x]); floorMat.color.copy(so ? SO.floor : FLOOR0);
    hemi.color.copy(st ? ST.sky : ART.sky); hemi.groundColor.copy(st ? ST.ground : ART.ground); hemi.intensity = st ? (ivory ? 0.4 : RIG.hemi) : ivory ? 1.3 : 1.0;
    front.color.copy(st ? ST.fill : ART.front); front.intensity = st ? (ivory ? 0.6 : RIG.fillI) : ivory ? 1.5 : 0.9;
    sun.color.copy(st ? ST.key : ART.sun); sun.intensity = st ? (ivory ? 2.6 : RIG.keyI) : ART.sunI; rim.intensity = st ? (ivory ? 2.0 : RIG.rimI) : 0;
    if (so) { hemi.color.copy(SO.sky); hemi.groundColor.copy(SO.ground); hemi.intensity = 0.55; front.color.copy(SO.fill); front.intensity = 0.45; sun.color.copy(SO.key); sun.intensity = 1.5; rim.intensity = 1.2; }
    // the glow through the thin ends stays, quieter, so it never washes out the shading
    LOOK.glow.value = st ? 0.18 : ART.glow; LOOK.fwd.value = st ? 0.55 : ART.fwd; IV.glow.value = st ? 0.3 : ART.ivGlow;
    if (held) { hemi.intensity = front.intensity = sun.intensity = rim.intensity = 0; floor.visible = false; }
    const out = st && studioOut ? studioOut : artOut; if (post && out && post.outputNode !== out) { post.outputNode = out; post.needsUpdate = true; }
    if (!st && at) { SUNU.value.copy(SUN); SUNV.value.copy(SUN); front.position.copy(at.artFront); front.target.position.copy(at.ctr); front.target.updateMatrixWorld(); sun.position.copy(at.ctr).addScaledVector(SUN, 20); sun.target.position.copy(at.ctr); sun.target.updateMatrixWorld(); }
    follow();
  }
  /** the studio's lights from the camera's heading (each frame): the key above, in front, to the left; the fill low on the right; the rim behind and above; the glow toward the rim */
  function follow() {
    if (mode === 'art' || !at) return;
    camera.getWorldDirection(F); F.y = 0; if (F.lengthSq() < 1e-6) F.set(0, 0, -1); F.normalize(); R.crossVectors(F, Y).normalize();
    aim(sun, ...RIG.dirs.key); aim(front, ...RIG.dirs.fill); const r = aim(rim, ...RIG.dirs.rim); SUNU.value.copy(r); SUNV.value.copy(r);
  }
  return {
    set(m) { mode = ['studio', 'art', 'clay', 'soft'].includes(m) ? m : 'studio'; values(); },
    kind(iv) { ivory = !!iv; values(); },
    /** fitted once per preset: the subject's middle and size, its foot, the Art fill's place (beside the camera, above) */
    frame(ctr, rad, base, artFront) {
      at = { ctr: ctr.clone(), rad, artFront };
      const e = rad * 1.3; Object.assign(sun.shadow.camera, { left: -e, right: e, top: e, bottom: -e }); sun.shadow.camera.updateProjectionMatrix();
      floor.position.copy(base); floor.scale.setScalar(rad * 4); FL.ctr.value.copy(base); FL.r.value.set(rad * 0.7, rad * 2.6);
      if (aoN) { aoN.radius.value = Math.min(1.5, Math.max(0.08, rad * 0.12)); aoN.thickness.value = Math.max(0.3, rad * 0.4); }
      values();
    },
    follow, get mode() { return mode; }, AOK, floor, sun, rim,
    /** the AO depth pass while the studio's post draws it (null otherwise): a shader change is warmed in its target too (H.warm) */
    aoPass: () => (post && studioOut && post.outputNode === studioOut ? dpP : null),
    /** hand the stage's light to another rig (true) or take it back (false) */
    hold(on) { held = !!on; sun.castShadow = !held; values(); }, get held() { return held; },
  };
}

export async function createPlayHost(E, o = {}) {
  const { THREE, renderer, scene, camera, canvas, FOCUS, SUN, CENTRE } = E, ui = o.ui ?? {};
  const light = await viewingLight(E);
  const group = new THREE.Group(); scene.add(group);
  const clear = () => { for (const x of [...group.children]) { group.remove(x); x.traverse?.((y) => { if (y.isMesh && !y.userData.shared) y.geometry?.dispose(); }); } };
  // ---- the whole window, the subject shifted clear of the panel (and the map when it is docked)
  let dockW = 0; const panelW = () => (innerWidth > 720 ? Math.min(312, innerWidth - 32) + 16 : 0);
  function resize() {
    const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h;
    const shift = Math.round((panelW() - dockW) / 2); if (shift) camera.setViewOffset(w, h, -shift, 0, w, h); else camera.clearViewOffset(); camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();
  const controls = new OrbitControls(camera, canvas, { pivot: true }); controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 0.05; controls.maxDistance = 40; controls.maxPolarAngle = Math.PI * 0.62;
  controls.addEventListener('change', () => { FOCUS.value = camera.position.distanceTo(controls.target); });
  /* fly and walk for every item (sdk/src/recipes/fly-camera.js). V cycles orbit, fly, walk; F fits the item; W A S D, Q E, drag to look, the wheel sets the speed. A small chip shows the mode and cycles it. */
  let lastFrame = null; const fly = createFlyCamera({ THREE, camera, dom: canvas, controls, fit: () => (typeof H.fit === 'function' ? H.fit() : lastFrame && frame(...lastFrame)), speed: 1.5 });   /* a page may own Fit (web/library-play-fit.js: the whole item, centred in the free view) */   /* the on-screen control (Orbit · Fly · Walk, Fit) is in the playground's bar: library-play.js flyControl(H.fly) */
  // the frame rate: rAF intervals (the panel shows it), the damped orbit, and each client's per-frame work
  const iv = [], ticks = []; let tp = performance.now();
  const tick = (t) => { const dt = (t - tp) / 1000; iv.push(t - tp); tp = t; if (iv.length > 40) iv.shift(); if (fly.mode === 'orbit') controls.update(); else fly.update(dt); light.follow(); for (const f of ticks) f(t); requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  const fps = () => { if (iv.length < 10) return 0; const s = [...iv].sort((a, b) => a - b); return 1000 / s[s.length >> 1]; };

  /* the studio camera: fitted round a box, from the side away from the light; base the foot, centre the canopy's middle */
  function frame(box, at = {}) {
    lastFrame = [box, at];
    // the subject's height fills about four fifths of the frame (or its width the room beside the panel), seen a little from below, the light behind it
    const ctr = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()), rad = Math.max(at.minRad ?? 0.3, size.length() / 2);
    /* at.elev, radians above the horizon (default the studio's -0.1, a little below the middle); the pose is frame-pose.js, which Node checks */
    const room = Math.max(0.4, (innerWidth - panelW() - dockW) / innerHeight), P = framePose({ min: box.min.toArray(), max: box.max.toArray(), fov: camera.fov, room, sun: [SUN.x, SUN.z], elev: at.elev ?? DEFAULT_ELEV, minY: at.minY ?? 0.15 });
    camera.position.set(...P.pos);
    controls.target.copy(ctr); camera.lookAt(ctr); controls.update(); FOCUS.value = camera.position.distanceTo(ctr);
    if (at.centre) CENTRE.value.set(...at.centre);
    const base = at.base ?? [ctr.x, box.min.y, ctr.z];
    light.frame(ctr, rad, new THREE.Vector3(base[0], 0, base[2]), camera.position.clone().add(new THREE.Vector3(0, rad, 0)));
  }
  /** the view as it is now, cropped clear of the panel and the map, cover-fitted to w x h (drawn and read in the same task: a WebGPU canvas read after an await is blank) */
  function snapshot(w, h, type) {
    return atRest(() => { E.draw(); const W = canvas.width, Hh = canvas.height, x0 = panelW(), x1 = W - dockW, aw = Math.max(1, x1 - x0), s = Math.min(aw / w, Hh / h), sw = w * s, sh = h * s;
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h }); c.getContext('2d').drawImage(canvas, x0 + (aw - sw) / 2, (Hh - sh) / 2, sw, sh, 0, 0, w, h);
    return c.toDataURL(type ?? 'image/webp', 0.9); });   /* the item at rest, never mid-breath or mid-gust */
  }
  const H = { ...E, light, group, clear, controls, fly, frame, snapshot, fps, onTick: (f) => ticks.push(f) };
  /*
 * the first bark layer made a 20.1 s frame): a shader change is compiled off the frame in the scene pass's own target first (shading/layer-warm.js); H.warm(objects) for a
 * client's new build, the shared bark re-keys through installLayerWarm
 */
  /*
 * the scene pass warmed, the swap still made a 6.0 s frame with a second layered pipeline): every pass the item draws in. The AO depth pass draws a cut-out or own-vertex
 * material with its own shader (light/atmosphere.js depthOnlyPass, keepOwn) into its single-sampled target, a pipeline of its own; the rest take the shared depth shader there, so only those are warmed in it
 */
  const ownDepth = (m) => { if (m.depthWrite === false || m.transparent || (m.backdropNode && !scene.userData.__lensDepthOver?.userData?.frameReadersIn)) return false;   /* depthOnlyPass's admit: skipped there, never warmed */
    const cut = m.alphaTest > 0 || !!m.alphaMap || !!m.maskNode || !!m.alphaTestNode || !!m.alphaToCoverage; if (cut) return scene.userData.__lensDepthOver?.userData?.mode !== 'lean';
    return !!m.vertexNode || !!m.depthNode || m.side === THREE.BackSide; };
  const warmCtx = { THREE, renderer, scene, camera, target: () => { if (!(E.usePost && E.sp?.renderTarget)) return [{}]; const ts = [{ rt: E.sp.renderTarget, mrt: E.sp.getMRT?.() ?? null, name: 'scene' }], dp = light?.aoPass?.();
    if (dp?.renderTarget) ts.push({ rt: dp.renderTarget, mrt: dp.getMRT?.() ?? null, name: 'ao depth', admit: ownDepth }); return ts; } };
  H.warm = (objs) => warmObjects(warmCtx, objs); installLayerWarm(warmCtx);
  H.warmSubject = (root) => warmSubject(warmCtx, root);   /* a new item's every pipeline (hidden levels and far cards too) before it is shown */
  /** the panel over a client: the client gets the host's snapshot and frame rate; the page's UI parts go to the panel */
  H.start = (client, so = {}) => {
    client.snapshot ??= snapshot; client.fps ??= fps;
    // one client draws at a time: a build that lands after another item opened is dropped (the page can switch items without reloading)
    const gen = (H.gen = (H.gen ?? 0) + 1), build0 = client.build.bind(client);
    client.build = async (...a) => { const r = await build0(...a); return r && { ...r, apply: () => { if (H.gen === gen) r.apply(); } }; };
    ui.curveStyles?.();
    const pg = createPlayground(client, {
      save: so.save ?? '/_saves', saveButton: so.saveButton, pills: so.pills, saved: so.saved, libraryHref: so.libraryHref, carry: so.carry, onCarry: so.onCarry, bar: so.bar, viewOut: so.viewOut, curveEditor: ui.curveEditor, info: ui.info, colours: ui.colours,
      view: { label: 'Light', initial: so.initialLight ?? null, set: light.set,
        options: [['studio', 'Studio', 'A clear key, fill and rim light for judging the form'], ['art', 'Art', 'The coral studios\' backlit peach haze'], ['clay', 'Clay', 'One pale clay under the studio light: the form alone'], ['soft', 'Soft', 'A plain warm backdrop and soft light, as in a product shot']] },
      onDock: (w) => { dockW = w; resize(); },
      ...(ui.openMap ? { async map(dock, graph, onSelect) {
        await ui.mapCss?.(); const m = await ui.openMap({ mount: dock, embedded: true, colw: 300, hold: false, graph, onSelect }); setTimeout(() => m.fit?.(), 900);
        return { setGraph: (g) => m.setGraph(g), close: () => m.close?.(), map: m };
      } } : {}),
    });
    pg.controls = controls; pg.light = light; pg.snapshot = snapshot; pg.reframe = () => client.reframe?.();
    if (so.preset && client.presets?.[so.preset] && pg.state.preset !== so.preset) pg.load(so.preset);
    return pg;
  };
  return H;
}
