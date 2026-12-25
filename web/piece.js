// piece.js: the page a visitor takes away (download.js): one piece on the front page's stage, built into one file with three.js. Drag to go round it.
import './piece-move.js';
import { fromText } from '/standing.js';
import { openStage } from '/stage.js';
const say = document.getElementById('say'), canvas = document.querySelector('canvas'), p = JSON.parse(document.getElementById('piece').textContent), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const stop = (t) => { say.textContent = t; say.hidden = false; };
if (!navigator.gpu) stop('This needs WebGPU: open it in a recent Chrome, Edge or Safari.');
else try {
  if (p.still) p.element = await fromText(p.still);
  const S = await openStage({ canvas, pieces: [p], at: () => 0, first: () => say.remove(), onLost: () => { document.body.append(say); stop('The graphics card stopped. Reload the page.'); }, calm }); let last = null;
  addEventListener('resize', () => S.size()); document.addEventListener('visibilitychange', () => S.show(!document.hidden));
  canvas.addEventListener('pointerdown', (e) => { last = { x: e.clientX, y: e.clientY, t: e.timeStamp }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (!last) return S.look((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1); S.drag(e.clientX - last.x, e.clientY - last.y, (e.timeStamp - last.t) / 1000); last = { x: e.clientX, y: e.clientY, t: e.timeStamp }; });
  for (const k of ['pointerup', 'pointercancel']) canvas.addEventListener(k, (e) => { if (!last) return; S.drop(e.timeStamp - last.t > 90); last = null; });
  addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') S.turn(-0.8); if (e.key === 'ArrowRight') S.turn(0.8); });
  globalThis.STAGE = S;
} catch (e) { console.error(e); stop('This did not open. Reload to try again.'); }
