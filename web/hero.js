// hero.js: the opening of the front page: which piece the scroll stands at, the arrows, the drag, the words; the 3D itself is stage.js, and stills stand in until it draws (or where it cannot)
import { canDraw } from '/site.js';
const $ = (id) => document.getElementById(id), root = $('stage'), canvas = $('show'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches || !globalThis.gsap;
const pieces = await fetch('/stage.json').then((r) => r.json()), N = pieces.length, span = () => (root.offsetHeight - innerHeight) / (N - 1), at = () => Math.min(N - 1, Math.max(0, (scrollY - root.offsetTop) / span()));
let shown = -1, S = null; const gsap = globalThis.gsap;
/* the words come in a beat after the piece: the headline word by word, then the line under it */
{ const h = document.querySelector('#hello h1'); h.replaceChildren(...h.textContent.split(' ').flatMap((w, i) => [...(i ? [' '] : []), Object.assign(document.createElement('span'), { textContent: w })])); }
const lines = (i) => (i > 0 ? [$('whatname'), $('whatline')] : [...document.querySelectorAll('#hello h1 span, #hello p')]), rise = (i, delay) => gsap.fromTo(lines(i), { y: 22, opacity: 0 }, { y: 0, opacity: 1, duration: 0.8, ease: 'power3.out', stagger: 0.07, delay, overwrite: true });
const here = () => Math.round(at()), place = (v) => scrollTo({ top: root.offsetTop + v * span(), behavior: 'instant' });
/* the arrows glide the camera along the path (shorter where a visitor asked for less motion: they pressed for this one), and the page's scroll goes with it; a hand on the wheel or the screen takes over at once */
let ride = null; const drop = () => { if (!ride) return; ride.kill(); ride = null; S?.glide(null); };
function go(i) {
  i = Math.min(N - 1, Math.max(0, i)); if (!globalThis.gsap) return place(i); const o = { v: root.classList.contains('live') ? S?.pos ?? at() : at() }; let set = null; ride?.kill();
  ride = gsap.to(o, { v: i, duration: calm ? 1.1 : Math.min(3, 1.7 + 0.25 * Math.max(0, Math.abs(i - o.v) - 1)), ease: 'sine.inOut', onUpdate() { if (set !== null && Math.abs(scrollY - set) > 4) return drop(); S?.glide(o.v); place(o.v); set = scrollY; }, onComplete() { ride = null; S?.glide(null); } }); ride.to = i;
}
const step = (d) => go((ride ? ride.to : here()) + d);
addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) >= Math.abs(e.deltaX)) drop(); }, { passive: true }); addEventListener('touchstart', (e) => { if (!e.target.closest?.('.step')) drop(); }, { passive: true });   /* a second tap on an arrow counts on from the first */

function still(i) {
  for (const k of [i, i + 1]) if (pieces[k] && !$('still').querySelector(`[data-i="${k}"]`)) { const m = Object.assign(new Image(), { src: `/stage/${pieces[k].id}.webp`, alt: '', decoding: 'async' }); m.dataset.i = k; $('still').append(m); }
  for (const m of $('still').children) m.classList.toggle('on', +m.dataset.i === i);
}
let told = -1;
function words(i) {
  const p = pieces[i], put = () => { told = shown; const q = pieces[told]; $('hello').classList.toggle('off', told > 0); $('what').classList.toggle('on', told > 0); $('whatname').textContent = q.name; $('whatline').textContent = q.line; if (!calm) rise(told, 0.3); };
  $('open').href = p.url; $('count').textContent = `${i + 1} / ${N}`; $('prev').disabled = i === 0; $('next').disabled = i === N - 1;
  if (calm || told < 0) put(); else gsap.to(lines(told), { y: -12, opacity: 0, duration: 0.2, ease: 'power2.in', overwrite: true, onComplete: put }); $('hello').classList.add('in');
}
const top = document.querySelector('.top'); function moved() { const a = at(), i = Math.round(a); $('bar').style.transform = `scaleX(${a / (N - 1)})`; if (i !== shown) { shown = i; words(i); if (!root.classList.contains('live')) still(i); } top.classList.toggle('past', scrollY > root.offsetTop + root.offsetHeight - top.offsetHeight); S?.wake(); }
addEventListener('scroll', moved, { passive: true }); addEventListener('resize', () => { S?.size(); moved(); });
$('prev').onclick = () => step(-1); $('next').onclick = () => step(1);
addEventListener('keydown', (e) => { if (/^( |PageUp|PageDown|Home|End|ArrowUp|ArrowDown)$/.test(e.key)) drop(); if (e.altKey || e.ctrlKey || e.metaKey || (e.target !== document.body && !root.contains(e.target)) || scrollY > root.offsetTop + root.offsetHeight - innerHeight / 2) return; if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return; e.preventDefault(); if (!e.repeat) step(e.key === 'ArrowRight' ? 1 : -1); });

// a drag goes round the piece; up and down on a touch screen stays the page's own scroll
{ let p = null; canvas.addEventListener('pointerdown', (e) => { if (e.button) return; p = { x: e.clientX, y: e.clientY, t: e.timeStamp }; canvas.setPointerCapture(e.pointerId); canvas.classList.add('held'); });
  canvas.addEventListener('pointermove', (e) => { if (!p) { if (e.pointerType === 'mouse') S?.look((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1); return; } S?.drag(e.clientX - p.x, e.pointerType === 'touch' ? 0 : e.clientY - p.y, (e.timeStamp - p.t) / 1000); p = { x: e.clientX, y: e.clientY, t: e.timeStamp }; });
  const up = (e) => { if (!p) return; S?.drop(e.timeStamp - p.t > 90); p = null; canvas.classList.remove('held'); }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); }
// a sideways swipe on a trackpad steps, like the arrows
{ let sum = 0, t0 = 0, rest = 0; root.addEventListener('wheel', (e) => { if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return; e.preventDefault(); const t = e.timeStamp; if (t - t0 > 200) sum = 0; t0 = t; if (t < rest) return; sum += e.deltaX; if (Math.abs(sum) > 60) { step(Math.sign(sum)); sum = 0; rest = t + 1100; } }, { passive: false }); }

moved();
if (await canDraw()) {
  try {
    const { openStage } = await import('/stage.js');
    S = await openStage({ canvas, pieces, at, calm, first: () => { root.classList.add('live'); root.dataset.stage = 'drawn'; }, onLost: () => { root.classList.remove('live'); root.dataset.stage = 'lost'; shown = -1; moved(); } });
    const see = new IntersectionObserver(([e]) => S.show(e.isIntersecting && !document.hidden), { threshold: 0.02 }); see.observe(root.querySelector('.view')); document.addEventListener('visibilitychange', () => { const r = root.getBoundingClientRect(); S.show(!document.hidden && r.bottom > 0); });
    window.STAGE = S;
  } catch (e) { console.error('[stage]', e); root.dataset.stage = 'failed'; }
} else root.dataset.stage = 'stills';
