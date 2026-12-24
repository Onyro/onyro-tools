// play.js: opens one tool: play.html?play=<id>[&type=<type>][&preset=<id>]
import { canDraw, notice } from '/site.js';
const Q = new URLSearchParams(location.search), id = Q.get('play') || 'plants', opening = document.getElementById('opening');
const stop = (title, line) => { opening?.remove(); document.body.append(notice(title, line, { href: '/', label: 'All tools' })); };
const stands = () => { const L = window.LIBPLAY, s = document.documentElement.dataset.stage; return s ? !['waiting', 'making'].includes(s) : L?.kind === 'clouds' || L?.bottle?.state === 'ready' || !!L?.pg?.last || !!L?.failed; };
/** the cover stays until the thing stands and twenty pictures in a row came smoothly (the first ones build its shaders), at most 25 seconds */
function smooth() { return new Promise((done) => { let n = 0, last = 0; const t0 = performance.now(), tick = (t) => { if (stands()) { n = t - last < 150 ? n + 1 : 0; } last = t; if (n >= 20 || performance.now() - t0 > 25000) done(); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); }); }
if (!(await canDraw())) stop('This browser cannot draw these tools yet', 'They need WebGPU. A recent Chrome or Edge on a computer has it, and so does Safari 26.');
else {
  try {
    const saves = await import('/my-saves.js'); await saves.ready;
    const [{ api }, { openPlay }] = await Promise.all([import('/library-ui.js'), import('/library-play.js')]);
    const opened = openPlay(id, api('/_saves'), Q); opened?.catch?.(() => {}); await opened; await smooth(); opening?.classList.add('done'); setTimeout(() => opening?.remove(), 600); document.documentElement.dataset.open = '1';
  } catch (e) { console.error(e); stop('This tool did not open', 'Reload the page to try again.'); }
}
