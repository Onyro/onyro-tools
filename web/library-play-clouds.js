// library-play-clouds.js: THE CLOUDS TOOL IN THE PLAYGROUND. library.html?play=cloud-cumulus[&preset=<id>] (or a clouds-<id> preset item) opens a sky: A panel at the right: the nine presets, the sun (height and bearing), and every plain-word knob (cloud-layer.js CLOUD_LAYER_SCHEMA). Drag to look around. The sky colours are stand-ins here: in a scene the clouds take the scene's own sun and sky (sdk/src/light/cloud-host.js). Loaded by library-play.js for a clouds id. openClouds({ Q, back }) -> window.LIBPLAY = { kind: 'clouds', state, vol, set(knobs), preset(id), sun(elev, az), stats }
import { rangeInput } from './app/pick.js';
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { createVolumeClouds } from '/sdk/src/light/clouds-cumulus.js';
import { presets, resolve, toFit, autoName } from '/sdk/src/light/cloud-presets.js';
import { CLOUD_LAYER_SCHEMA, CLOUD_PRESETS } from '/sdk/src/light/cloud-layer.js';
import './app/randomize.js'; import { info } from './app/info.js';   /* the kit's Randomize row, pins and (i), as on every other panel */
import { foldSections } from '/sdk/src/recipes/play-fold.js';
import { mountShell } from './library-play-shell.js';
import { createFlyCamera } from '/sdk/src/recipes/fly-camera.js';
import { panelEdits } from './library-play-panel.js';

const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CSS = `.lproot canvas { cursor: grab; } .lpanel a { color: var(--ink2, rgba(236,232,223,.7)); }`;

export async function openClouds({ Q = new URLSearchParams(location.search) } = {}) {
  mountShell(CSS);
  const root = Object.assign(document.createElement('div'), { id: 'lpsky', className: 'lproot' }), canvas = document.createElement('canvas'); canvas.setAttribute('aria-label', 'The sky, live: drag to look around'); root.append(canvas); document.body.append(root);
  if (!navigator.gpu) { root.textContent = 'The playground needs WebGPU: open it in a recent Chrome or Edge.'; return null; }
  const { Fn, uniform, float, vec4, mix, pow, max, dot, normalize, smoothstep, saturate, select, exp, positionWorld, cameraPosition } = TSL;
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: false }); renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.toneMapping = THREE.ACESFilmicToneMapping; await renderer.init();
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.3, 300000); camera.position.set(0, 2, 0);
  const shared = { cuLit: uniform(new THREE.Color()), cuShade: uniform(new THREE.Color()), cuGlow: uniform(new THREE.Color()), fog: uniform(new THREE.Color()), sunDir: uniform(new THREE.Vector3(0, 1, 0)), under: uniform(new THREE.Color()) };
  const skyU = { zenith: uniform(new THREE.Color()), horizon: uniform(new THREE.Color()), ground: uniform(new THREE.Color(0.16, 0.15, 0.12)), haze: uniform(60000) };
  const vol = createVolumeClouds({ THREE, TSL, shared, scale: 0.5 });
  // the stand-in sky and ground: the clouds' shadows on the ground, the sun's disc and glow
  const dome = new THREE.Mesh(new THREE.SphereGeometry(150000, 32, 16), new THREE.NodeMaterial()); dome.material.side = THREE.BackSide; dome.material.depthWrite = false; dome.renderOrder = -1; dome.frustumCulled = false;
  dome.material.fragmentNode = Fn(() => {
    const d = normalize(positionWorld.sub(cameraPosition)).toVar(), sun = normalize(shared.sunDir), mu = dot(d, sun), lowSun = saturate(float(1).sub(sun.y.mul(3))), hz = pow(float(1).sub(max(d.y, 0)), 5);
    const sky = mix(skyU.zenith, skyU.horizon, hz).add(shared.cuGlow.mul(pow(max(mu, 0), 10).mul(lowSun.mul(0.9).add(0.15)))).add(shared.cuGlow.mul(pow(max(mu, 0), 300).mul(1.5))).add(shared.cuLit.mul(smoothstep(0.99985, 0.99993, mu).mul(25)));
    const tg = cameraPosition.y.div(max(d.y.negate(), 1e-4)), g = cameraPosition.add(d.mul(tg));
    const lit = skyU.ground.mul(shared.cuLit.mul(max(sun.y, 0).mul(vol.shadowAt(g))).add(shared.cuShade.mul(0.6))), ground = mix(lit, skyU.horizon, exp(tg.div(skyU.haze).negate()).oneMinus());
    return vec4(select(d.y.lessThan(0), mix(ground, skyU.horizon, smoothstep(-0.004, 0, d.y)), sky), 1);
  })();
  scene.add(dome, vol.overlay);
  // the sky's colours by the sun's height: photographic, or the Onyro pastel for the pastel presets (stand-ins for a scene's own)
  const L = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  const palette = (elev, kind) => { const k = THREE.MathUtils.smoothstep(elev, -1, 28); return kind === 'pastel'
    ? { sun: L([1.5, 1.0, 0.74], [1.45, 1.3, 1.12], k), zen: L([0.4, 0.27, 0.42], [0.42, 0.4, 0.6], k), hor: L([0.85, 0.5, 0.42], [0.88, 0.64, 0.56], k), glow: L([1.0, 0.42, 0.32], [1.0, 0.6, 0.46], k), shade: L([0.62, 0.38, 0.46], [0.6, 0.46, 0.56], k), under: [0.7, 0.42, 0.4], ground: [0.42, 0.3, 0.32], exp: 0.6 }
    : { sun: L([1.8, 1.15, 0.62], [1.6, 1.54, 1.45], k), zen: L([0.12, 0.19, 0.42], [0.07, 0.2, 0.55], k), hor: L([0.98, 0.66, 0.45], [0.55, 0.68, 0.85], k), glow: L([1.0, 0.55, 0.3], [1.0, 0.85, 0.7], k), shade: L([0.3, 0.34, 0.54], [0.33, 0.45, 0.66], k), under: L([0.26, 0.2, 0.21], [0.26, 0.25, 0.22], k), ground: [0.16, 0.15, 0.11], exp: 0.62 }; };
  const idOf = (q) => (q && presets[q] ? q : 'fair'), first = idOf(Q.get('preset') ?? String(Q.get('play') ?? '').replace(/^clouds-/, ''));
  const S = { preset: first, v: resolve(first), elev: +(Q.get('elev') ?? 30), az: +(Q.get('az') ?? 20), yaw: 0, pitch: 0.2 }, stats = { fps: 0 };
  function sun() { const e = THREE.MathUtils.degToRad(S.elev), a = THREE.MathUtils.degToRad(S.az), s = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)), P = palette(S.elev, presets[S.preset]?.palette);
    shared.sunDir.value.copy(s); shared.cuLit.value.setRGB(...P.sun); shared.cuShade.value.setRGB(...P.shade); shared.cuGlow.value.setRGB(...P.glow); shared.fog.value.setRGB(...P.hor); shared.under.value.setRGB(...P.under);
    skyU.zenith.value.setRGB(...P.zen); skyU.horizon.value.setRGB(...P.hor); skyU.ground.value.setRGB(...P.ground); renderer.toneMappingExposure = P.exp; vol.reset?.(); }
  function apply() { vol.set(toFit(S.v, presets[S.preset]?.kind)); skyU.haze.value = S.v.haze * 1000; const n = panel.querySelector('.nm'); if (n) n.textContent = autoName(S.v, presets[S.preset]?.palette); }
  // ---- the panel
  const panel = Object.assign(document.createElement('div'), { id: 'lpcl', className: 'lpanel' }); panel.dataset.randomize = 'clouds'; panel.setAttribute('role', 'region'); panel.setAttribute('aria-label', 'Clouds'); document.body.append(panel);
  const fmt = (k, v) => (['height', 'depth', 'size'].includes(k) ? (+v).toFixed(1) + ' km' : k === 'haze' ? Math.round(v) + ' km' : k === 'wind' ? v + ' m/s' : k === 'lobeSize' || k === 'softness' ? Math.round(v) + ' m' : k === 'elev' || k === 'az' ? Math.round(v) + '°' : Math.round(v * 100) / 100);
  const slider = (k, label, min, max, step, v, title = '', aria = label) => `<label><span>${esc(label)}${title ? info(title) : ''}</span>${rangeInput({ attrs: { 'data-k': k }, min, max, step, value: v, label: aria })}<b>${esc(fmt(k, v))}</b></label>`;
  let fold = null;
  function draw() { const keys = Object.keys(CLOUD_LAYER_SCHEMA).filter((k) => k !== 'preset'), row = (k) => { const d = CLOUD_LAYER_SCHEMA[k]; return slider(k, d.plain, d.min, d.max, d.step, S.v[k], d.desc); };
    panel.innerHTML = `<h2>Clouds</h2><p class="nm"></p><div class="ps" role="group" aria-label="Kind of sky">${CLOUD_PRESETS.map((id) => `<button type="button" data-p="${id}" class="${id === S.preset ? 'on' : ''}">${esc(presets[id].name)}</button>`).join('')}</div>`
      + `<section class="lpsec" data-sec="sun"><button type="button" class="lpsec-h">Sun</button><div class="lpsec-b">${slider('elev', 'Height', -4, 80, 0.5, S.elev, 'How high the sun stands', 'Sun height')}${slider('az', 'Bearing', 0, 360, 1, S.az, 'Where the sun stands round the horizon', 'Sun bearing')}</div></section>`
      + `<section class="lpsec" data-sec="clouds"><button type="button" class="lpsec-h">Clouds</button><div class="lpsec-b">${keys.filter((k) => CLOUD_LAYER_SCHEMA[k].tier === 'essential').map(row).join('')}</div></section><section class="lpsec" data-sec="more"><button type="button" class="lpsec-h">More</button><div class="lpsec-b">${keys.filter((k) => CLOUD_LAYER_SCHEMA[k].tier !== 'essential').map(row).join('')}</div></section>`
      + `<section class="lpsec" data-sec="scene"><button type="button" class="lpsec-h">In a scene</button><div class="lpsec-b"><p style="margin:0;color:var(--ink3,#888)">Add &gt; Clouds in the Builder puts these in a scene's sky, lit by its sun. <a href="/library.html?id=cloud-cumulus">The Library item</a></p></div></section>`;
    if (fold) fold.paint(); else fold = foldSections(panel, { key: 'lpclouds:folds', open: ['clouds'] }); apply(); }
  panel.addEventListener('click', (e) => { const b = e.target.closest('button[data-p]'); if (!b) return; S.preset = b.dataset.p; S.v = resolve(S.preset); draw(); sun(); edits.mark(); history.replaceState(null, '', '?play=cloud-cumulus&preset=' + S.preset); });
  panel.addEventListener('input', (e) => { const i = e.target; if (i.type !== 'range') return; const k = i.dataset.k, v = +i.value; i.nextElementSibling.textContent = fmt(k, v); if (k === 'elev' || k === 'az') { S[k] = v; sun(); } else { S.v[k] = v; apply(); } });
  /* Undo, Redo, Reset and More like this in the one top bar: the cloud knobs, the sun and the kind of sky are one record */
  const edits = panelEdits(panel, { read: () => ({ ...S.v, elev: S.elev, az: S.az, preset: S.preset }), base: () => ({ ...resolve(S.preset), elev: +(Q.get('elev') ?? 30), az: +(Q.get('az') ?? 20), preset: S.preset }),
    specs: () => Object.keys(CLOUD_LAYER_SCHEMA).filter((k) => k !== 'preset').map((k) => { const d = CLOUD_LAYER_SCHEMA[k]; return { key: k, label: d.plain, type: 'number', min: d.min, max: d.max, step: d.step, value: S.v[k], norandom: d.norandom }; }),
    write: ({ elev, az, preset, ...v }) => { S.preset = preset; S.elev = elev; S.az = az; S.v = { ...v }; draw(); sun(); } });
  // ---- looking round and moving: the shared camera, walk or fly (no orbit: nothing to circle); Fit looks back at the horizon from where you started
  camera.rotation.set(S.pitch, S.yaw, 0, 'YXZ'); const home = () => { camera.position.set(0, 2, 0); camera.rotation.set(0.2, 0, 0, 'YXZ'); fly.look(camera.position.clone(), new THREE.Vector3(0, 2 + Math.tan(0.2) * 100, -100)); };
  const fly = createFlyCamera({ THREE, camera, dom: canvas, controls: null, fit: home, mode: 'walk', speed: 40 }); home();
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.target.closest?.('input')) location.assign('/'); });
  const size = () => { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }; addEventListener('resize', size); size();
  draw(); sun();
  let frames = 0, t0 = performance.now();
  let last = performance.now(); const loop = () => { const now = performance.now(); fly.update(Math.min(0.1, (now - last) / 1000)); last = now; vol.render(renderer, camera); renderer.render(scene, camera); frames++; const t = performance.now(); if (t - t0 > 1000) { stats.fps = Math.round((frames * 1000) / (t - t0)); frames = 0; t0 = t; } requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  window.LIBPLAY = { kind: 'clouds', state: S, vol, stats, renderer, fly, camera, set: (k) => { Object.assign(S.v, k); apply(); }, preset: (id) => panel.querySelector(`button[data-p="${id}"]`)?.click(), sun: (e, a) => { S.elev = e; S.az = a; sun(); } };
  return window.LIBPLAY;
}
