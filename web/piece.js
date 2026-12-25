// piece.js: the page a visitor takes away (download.js): one piece on the front page's stage, built into one file with three.js. Drag to go round it.
import './piece-move.js';
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { openStage } from '/stage.js';
const say = document.getElementById('say'), canvas = document.querySelector('canvas'), p = JSON.parse(document.getElementById('piece').textContent), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const stop = (t) => { say.textContent = t; say.hidden = false; };
/** a piece that came along as it stood: its shape, colours and leaf picture, unpacked */
async function standing(d) {
  const raw = async (s, T) => new T(await (await fetch('data:application/octet-stream;base64,' + s)).arrayBuffer()), [p, n, c, u, i] = await Promise.all([raw(d.p, Uint16Array), raw(d.n, Int8Array), raw(d.c, Uint8Array), raw(d.u, Float32Array), raw(d.i, Uint32Array)]), V = p.length / 4, P = new Float32Array(V * 3), C = new Float32Array(V * 3); for (let v = 0; v < V; v++) for (let k = 0; k < 3; k++) { P[v * 3 + k] = d.lo[k] + (p[v * 4 + k] / 65535) * (d.hi[k] - d.lo[k]); const x = c[v * 4 + k] / 255; C[v * 3 + k] = x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); g.setIndex(new THREE.BufferAttribute(i, 1));
  const t = new THREE.Texture(await createImageBitmap(await (await fetch('data:image/png;base64,' + d.map)).blob(), { premultiplyAlpha: 'none' })); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4; t.needsUpdate = true; const m = new THREE.MeshStandardNodeMaterial({ map: t, vertexColors: true, roughness: d.rough, side: THREE.DoubleSide }); if (d.cut) { m.alphaTest = 0.4; const L = new Float32Array(V); for (let v = 0; v < V; v++) L[v] = c[v * 4 + 3] / 255; g.setAttribute('leaf', new THREE.BufferAttribute(L, 1)); const { attribute, normalViewGeometry, texture } = TSL;
    /* a leaf is thin: both its faces take the light the same way, and some of it comes through */
    m.normalNode = normalViewGeometry; m.emissiveNode = texture(t).rgb.mul(attribute('leaf', 'float')).mul(0.2); }
  return { geometry: () => g, material: () => ({ mat: m }) };
}
if (!navigator.gpu) stop('This needs WebGPU: open it in a recent Chrome, Edge or Safari.');
else try {
  if (p.still) p.element = await standing(p.still);
  const S = await openStage({ canvas, pieces: [p], at: () => 0, first: () => say.remove(), onLost: () => { document.body.append(say); stop('The graphics card stopped. Reload the page.'); }, calm }); let last = null;
  addEventListener('resize', () => S.size()); document.addEventListener('visibilitychange', () => S.show(!document.hidden));
  canvas.addEventListener('pointerdown', (e) => { last = { x: e.clientX, y: e.clientY, t: e.timeStamp }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (!last) return S.look((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1); S.drag(e.clientX - last.x, e.clientY - last.y, (e.timeStamp - last.t) / 1000); last = { x: e.clientX, y: e.clientY, t: e.timeStamp }; });
  for (const k of ['pointerup', 'pointercancel']) canvas.addEventListener(k, (e) => { if (!last) return; S.drop(e.timeStamp - last.t > 90); last = null; });
  addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') S.turn(-0.8); if (e.key === 'ArrowRight') S.turn(0.8); });
  globalThis.STAGE = S;
} catch (e) { console.error(e); stop('This did not open. Reload to try again.'); }
