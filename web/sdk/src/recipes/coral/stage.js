// stage.js: THE CORAL STAGE: the renderer, the scene with the coral look's sky and haze, the three lights (a hemisphere, the sun behind and through the crown, a front fill placed with the camera), the coral look (sdk/src/materials/coral-look.js) and the post (shallow focus). One stage for every page that shows the coral world's elements: the coral studios and the Library's playground (web/library-play.js, library.html?play=<id>). await createCoralStage -> { renderer, scene, camera, hemi, sun, front, HAZE, HD (haze density), FOCUS, FL, BOKEH, post, sp, dofOf, usePost, draw(), WG (WGSL module sizes), geomOf(M), look (createCoralLook's), and the look's names flattened (LOOK, IV, VIEW, SUN, SUNV, SUNU, CENTRE, SWAY, SWAYK, swayPos, bodyMat, cardMat, ivBody, ivCanopy, atlasFor) } mode 'play' fills the window (the caller sizes it); the studios keep their close-up's aspect at px wide.
import { threeCompat } from '../three-compat.js';
import { createCoralLook, coralGeometry } from '../../materials/coral-look.js';

export async function createCoralStage(o) {
  const { THREE, TSL, canvas } = o, IVORY = o.mode === 'ivory', PLAY = o.mode === 'play', ASPECT = o.aspect ?? (IVORY ? 1671 / 1672 : 917 / 655);
  threeCompat(THREE);
  const PX = o.px || Math.min(1600, Math.round(Math.min(innerWidth, innerHeight * ASPECT)));
  if (!PLAY) Object.assign(canvas.style, { flex: '0 0 auto', width: PX + 'px', height: Math.round(PX / ASPECT) + 'px', margin: 'auto' });
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: false, ...(o.requiredLimits ? { requiredLimits: o.requiredLimits } : {}) });   /* the playground's Meshlets switch asks for the adapter's buffer limits (else a 128 MB cluster pool: an oak's crown never fit) */
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  await renderer.init();
  const dev = renderer.backend?.device, WG = []; if (dev) { const csm = dev.createShaderModule.bind(dev); dev.createShaderModule = (d) => { WG.push(d.code?.length ?? 0); return csm(d); }; }
  if (PLAY) renderer.setSize(innerWidth, innerHeight, false); else renderer.setSize(PX, Math.round(PX / ASPECT), false);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, ASPECT, 0.03, 200);
  const { float, clamp, exp, length, positionView, uniform } = TSL;
  const look = createCoralLook(THREE, TSL, { ivory: IVORY, play: PLAY }), SUN = look.SUN;
  scene.backgroundNode = look.sky;
  const HAZE = uniform(new THREE.Color('#f0c4ae')), HD = uniform(+(o.haze ?? 0.03));
  scene.fogNode = TSL.fog(HAZE, clamp(float(1).sub(exp(length(positionView).mul(HD).negate())), 0, 0.85));
  const hemi = new THREE.HemisphereLight(0xffe2d4, 0x9fb8ae, IVORY ? 1.3 : 1.0); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0e0, 2.2); sun.position.copy(SUN).multiplyScalar(20); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 3;
  { const e = IVORY ? 6 : 4; Object.assign(sun.shadow.camera, { left: -e, right: e, top: e, bottom: -e, near: 1, far: 50 }); } sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.01; scene.add(sun, sun.target);
  const front = new THREE.DirectionalLight(0xffe6dc, IVORY ? 1.5 : 0.9); scene.add(front);   // a front fill from the camera's side (placed with the camera)

  // ---- the post: shallow focus on the crown's heart
  const FOCUS = uniform(2.0), FL = uniform(+(o.fl ?? 3.0)), BOKEH = uniform(+(o.bokeh ?? 1.2));
  const post = new THREE.RenderPipeline(renderer); let usePost = true, sp = null, dofOf = null;
  try { const { dof } = await import('three/addons/tsl/display/DepthOfFieldNode.js'); sp = TSL.pass(scene, camera, { samples: 4 }); dofOf = (c) => dof(c, sp.getViewZNode(), FOCUS, FL, BOKEH); post.outputNode = dofOf(sp.getTextureNode()); }
  catch (e) { console.warn('[coral stage] depth of field off:', e?.message ?? e); usePost = false; }
  const draw = () => { if (usePost) post.render(); else renderer.render(scene, camera); };
  const geomOf = (M) => coralGeometry(THREE, M, IVORY || PLAY);
  return { THREE, TSL, canvas, renderer, scene, camera, hemi, sun, front, HAZE, HD, FOCUS, FL, BOKEH, post, sp, dofOf, usePost, draw, WG, geomOf, look, ASPECT, PX,
    LOOK: look.LOOK, IV: look.IV, VIEW: look.VIEW, SUN, SUNV: look.SUNV, SUNU: look.SUNU, CENTRE: look.CENTRE, SWAY: look.SWAY, SWAYK: look.SWAYK, swayPos: look.swayPos, DEF: look.DEF, playPos: look.playPos,
    bodyMat: look.bodyMat, cardMat: look.cardMat, laceMat: look.laceMat, ivBody: look.ivBody, ivCanopy: look.ivCanopy, atlasFor: look.atlasFor };
}
