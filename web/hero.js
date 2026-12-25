// hero.js: the opening of the front page: which piece the scroll stands at, the arrows, the drag, the words; the 3D itself is stage.js, and stills stand in until it draws (or where it cannot)
import { canDraw } from '/site.js';
const $ = (id) => document.getElementById(id), root = $('stage'), canvas = $('show'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const pieces = await fetch('/stage.json').then((r) => r.json()), N = pieces.length, span = () => (root.offsetHeight - innerHeight) / (N - 1), at = () => Math.min(N - 1, Math.max(0, (scrollY - root.offsetTop) / span()));
let shown = -1, S = null, swap = 0;
const go = (i) => scrollTo({ top: root.offsetTop + Math.min(N - 1, Math.max(0, i)) * span(), behavior: calm ? 'auto' : 'smooth' }), here = () => Math.round(at());

function still(i) {
  for (const k of [i, i + 1]) if (pieces[k] && !$('still').querySelector(`[data-i="${k}"]`)) { const m = Object.assign(new Image(), { src: `/stage/${pieces[k].id}.webp`, alt: '', decoding: 'async' }); m.dataset.i = k; $('still').append(m); }
  for (const m of $('still').children) m.classList.toggle('on', +m.dataset.i === i);
}
function words(i) {
  const p = pieces[i], put = () => { $('whatname').textContent = p.name; $('whatline').textContent = p.line; $('what').classList.remove('swap'); };
  $('hello').classList.toggle('off', i > 0); $('what').classList.toggle('on', i > 0); $('open').href = p.url; $('count').textContent = `${i + 1} / ${N}`; $('prev').disabled = i === 0; $('next').disabled = i === N - 1;
  clearTimeout(swap); if (calm) put(); else { $('what').classList.add('swap'); swap = setTimeout(put, 180); }
}
function moved() { const a = at(), i = Math.round(a); $('bar').style.transform = `scaleX(${a / (N - 1)})`; if (i !== shown) { shown = i; words(i); if (!root.classList.contains('live')) still(i); } S?.wake(); }
addEventListener('scroll', moved, { passive: true }); addEventListener('resize', () => { S?.size(); moved(); });
$('prev').onclick = () => go(here() - 1); $('next').onclick = () => go(here() + 1);
addEventListener('keydown', (e) => { if (e.altKey || e.ctrlKey || e.metaKey || (e.target !== document.body && !root.contains(e.target)) || scrollY > root.offsetTop + root.offsetHeight - innerHeight / 2) return; if (e.key === 'ArrowRight') go(here() + 1); else if (e.key === 'ArrowLeft') go(here() - 1); else return; e.preventDefault(); });

// a drag goes round the piece; up and down on a touch screen stays the page's own scroll
{ let p = null; canvas.addEventListener('pointerdown', (e) => { if (e.button) return; p = { x: e.clientX, y: e.clientY, t: e.timeStamp }; canvas.setPointerCapture(e.pointerId); canvas.classList.add('held'); });
  canvas.addEventListener('pointermove', (e) => { if (!p) { if (e.pointerType === 'mouse') S?.look((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1); return; } S?.drag(e.clientX - p.x, e.pointerType === 'touch' ? 0 : e.clientY - p.y, (e.timeStamp - p.t) / 1000); p = { x: e.clientX, y: e.clientY, t: e.timeStamp }; });
  const up = (e) => { if (!p) return; S?.drop(e.timeStamp - p.t > 90); p = null; canvas.classList.remove('held'); }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); }
// a sideways swipe on a trackpad steps, like the arrows
{ let sum = 0, t0 = 0, rest = 0; root.addEventListener('wheel', (e) => { if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return; e.preventDefault(); const t = e.timeStamp; if (t - t0 > 200) sum = 0; t0 = t; if (t < rest) return; sum += e.deltaX; if (Math.abs(sum) > 60) { go(here() + Math.sign(sum)); sum = 0; rest = t + 650; } }, { passive: false }); }

moved();
if (await canDraw()) {
  try {
    const { openStage } = await import('/stage.js');
    S = await openStage({ canvas, pieces, at, calm, first: () => { root.classList.add('live'); root.dataset.stage = 'drawn'; }, onLost: () => { root.classList.remove('live'); root.dataset.stage = 'lost'; shown = -1; moved(); } });
    const see = new IntersectionObserver(([e]) => S.show(e.isIntersecting && !document.hidden), { threshold: 0.02 }); see.observe(root.querySelector('.view')); document.addEventListener('visibilitychange', () => { const r = root.getBoundingClientRect(); S.show(!document.hidden && r.bottom > 0); });
    window.STAGE = S;
  } catch (e) { console.error('[stage]', e); root.dataset.stage = 'failed'; }
} else root.dataset.stage = 'stills';
