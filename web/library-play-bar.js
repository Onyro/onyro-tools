// library-play-bar.js: THE PLAYGROUND'S FRAME: its top bar and its view strip, the same on every stage. It replaces library-play-save.js. The top bar starts at the stage's left edge on every page and is one line high; it says what is on the stage and what to do with it: back, its name (a long one ends in an ellipsis: whole on hover and in the panel's (i)), the star, then Save, Undo, Redo, Reset, More like this, always in this order; Review last. Orbit, Fly, Walk and Fit, the Grid, the Shaded chip. FRAME_CSS every position of the frame barActions(bar) -> { set({ save }), busy(on), el, trigger, button(), press('save') } save: { title, run: async () => {} } or null. One Save: it always adds a variation, so there is no "Save as new" beside it Undo, Redo, Reset and More like this read the open panel's history (recipes/playground.js, library-play-panel.js panelEdits: the 'pg-history' event) viewStrip() -> el made once; a page's Shaded chip (web/app/view-switch.js) joins it
import { say } from './app/say.js'; import { WORDS } from '/sdk/src/ui/words.js';

export const FRAME_CSS = `
body.lplay { --lp-l: 360px; --lp-r: var(--ui-gutter, 48px); --lp-pan: 332px; --lp-col: 290px; --lp-top: calc(var(--nav-h, 96px) + 14px); --lp-bar: 48px; --lp-view: 38px; --lp-foot: 58px; --pg-top: var(--lp-top); }
@media (min-width: 721px) { body.lplay:has(.pg-dock.open) { --lp-r: calc(28px + min(460px, 100vw - 372px)); --lp-col: 0px; } body.lplay:has(.pg-dock.open) .lpcol { display: none; } }
#lpbar { position: fixed; top: var(--lp-top); left: var(--lp-l); right: var(--lp-r); width: fit-content; max-width: calc(100vw - var(--lp-l) - var(--lp-r)); margin: 0; z-index: 6; box-sizing: border-box; display: flex; flex-wrap: wrap; align-items: center; gap: 4px; padding: 5px 6px; border-radius: 14px; }
#lpbar .ttl { flex: 1 1 160px; min-width: 0; max-width: max-content; padding: 4px 6px; font-size: 13px; line-height: 16px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#lpbar .lpacts { display: contents; }
#lpbar .ui-btn { padding: 0 11px; }
#lpbar .ui-btn.is-icon { padding: 0; }
#lpview { position: fixed; bottom: 14px; left: var(--lp-l); right: var(--lp-r); width: fit-content; margin: 0 auto; z-index: 6; box-sizing: border-box; display: flex; flex-wrap: wrap; align-items: center; gap: 4px; padding: 4px; border-radius: 12px; }
#lpview .flyctl { flex: 0 1 auto; }
.lpcol { position: fixed; right: var(--lp-r); top: calc(var(--lp-top) + var(--lp-bar) + 8px); width: var(--lp-col); max-height: calc(100vh - var(--lp-top) - var(--lp-bar) - 8px - var(--lp-foot)); }
.lpanel { position: fixed; left: 14px; top: var(--lp-top); bottom: 14px; width: var(--lp-pan); }
body.lplay #saystack { bottom: calc(24px + var(--lp-view)); left: calc((var(--lp-l) + 100vw - var(--lp-r) - var(--lp-col) - 14px) / 2); max-width: calc(100vw - var(--lp-l) - var(--lp-r) - var(--lp-col) - 28px); }
body.lplay #saystack .say-row { flex-wrap: wrap; white-space: normal; }
@media (max-width: 1279px) { body.lplay { --lp-r: 14px; } }
@media (max-width: 720px) {
  body.lplay { --lp-l: 14px; --lp-r: 14px; --lp-top: calc(var(--nav-h, 62px) + 8px); --lp-pan: calc(100vw - 28px); --lp-col: calc(100vw - 28px); --lp-low: calc(22px + 34vh); --lp-foot: calc(var(--lp-low) + var(--lp-view) + 6px); }
  #lpbar .ttl { flex-basis: calc(100% - 124px); max-width: none; }
  body.lplay .pg, body.lplay .lpanel { top: auto; bottom: 14px; height: 34vh; width: var(--lp-pan); }
  #lpview { bottom: var(--lp-low); flex-wrap: nowrap; } #lpview .flyctl { flex: none; flex-wrap: nowrap; }
  #lpview .flyctl button { padding: 0 8px; }
  #lpview .lpgridbtn:not(.lpown)::after { content: none; } #lpview #vmchip > span:not(.cr) { display: none; }
  .lpcol { top: auto; bottom: var(--lp-foot); max-height: calc(100vh - var(--lp-top) - var(--lp-bar) - 16px - var(--lp-foot)); }
  body.lplay #saystack { left: 50%; bottom: calc(var(--lp-foot) + 8px); max-width: calc(100vw - 28px); }
}`;
const LOOK_CSS = `
#lpbar, #lpview { background: var(--glass2, rgba(13,14,17,.78)); backdrop-filter: blur(18px) saturate(1.25); -webkit-backdrop-filter: blur(18px) saturate(1.25); border: 1px solid var(--hair, rgba(255,255,255,.09)); box-shadow: 0 10px 40px rgba(0,0,0,.28); font: 400 12px/1.45 var(--sans, Inter, ui-sans-serif, system-ui, sans-serif); color: var(--ink, #ece8df); }
#lpbar .ttl { color: var(--ink, #ece8df); font-weight: 500; text-decoration: none; border-radius: 6px; } #lpbar .ttl:hover { text-decoration: underline; text-underline-offset: 3px; text-decoration-color: rgba(236,232,223,.35); }
#lpbar .fav-bar { background: none; backdrop-filter: none; -webkit-backdrop-filter: none; flex: none; } #lpbar .made { display: none; }
#lpview .flyctl { border: 0; background: none; } #lpview #vmchip { position: static; border-color: transparent; background: transparent; backdrop-filter: none; -webkit-backdrop-filter: none; border-radius: 8px; } #lpview .vsw-hid { position: static !important; }
#lpview .lpgridbtn { appearance: none; display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 9px; border: 1px solid transparent; border-radius: 8px; background: none; color: var(--ink2, rgba(236,232,223,.64)); font: 500 12px/1 var(--sans, Inter, system-ui, sans-serif); cursor: pointer; user-select: none; }
#lpview .lpgridbtn:not(.lpown)::after { content: 'Grid'; } #lpview .lpown { order: 1; } #lpview #vmchip, #lpview .vsw-hid { order: 2; } #lpview .lpgridbtn:hover { color: var(--ink, #ece8df); background: rgba(255,255,255,.06); } #lpview .lpgridbtn.on { color: var(--teal, #8ee0cf); background: rgba(142,224,207,.12); border-color: rgba(142,224,207,.45); }
#lpbar :is(a, button):focus-visible, #lpview button:focus-visible { outline: 1.5px solid var(--teal, #8ee0cf); outline-offset: 2px; }`;

const ICON = { undo: '<path d="M6 4 3 7l3 3"/><path d="M3.5 7H10a3 3 0 0 1 0 6H8"/>', redo: '<path d="M10 4l3 3-3 3"/><path d="M12.5 7H6a3 3 0 0 0 0 6h2"/>' };
const svg = (k) => `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;
/** the bar's actions, in the one order every stage shows them: [key, icon?] */
export const ACTIONS = [['save'], ['undo', 1], ['redo', 1], ['reset'], ['more']];
const TIPS = { save: 'Keep what you made', undo: 'Undo (Ctrl+Z)', redo: 'Redo (Ctrl+Shift+Z)', reset: 'Back to how it opened', more: 'A close variation of what you see: a small roll of the knobs you have not pinned. Undo goes back' };

function css() { if (!document.getElementById('lpframe-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'lpframe-css', textContent: LOOK_CSS + FRAME_CSS })); }

export function viewStrip() {
  let v = document.getElementById('lpview'); if (v) return v; css();
  v = Object.assign(document.createElement('div'), { id: 'lpview' }); v.setAttribute('role', 'toolbar'); v.setAttribute('aria-label', 'View'); document.body.append(v);
  for (const c of document.querySelectorAll('body > #vmchip, body > .vsw-hid')) v.append(c);
  return v;
}

export function barActions(bar) {
  css(); const w = Object.assign(document.createElement('span'), { className: 'lpacts lpsave' }); w.setAttribute('role', 'group'); w.setAttribute('aria-label', 'Keep and change');
  w.innerHTML = ACTIONS.map(([k, icon]) => `<button type="button" class="ui-btn ${icon ? 'is-icon is-ghost' : k === 'save' ? 'is-primary' : 'is-ghost'}" data-do="${k}" title="${TIPS[k]}"${icon ? ` aria-label="${WORDS[k]}"` : ''} disabled>${icon ? svg(k) : WORDS[k]}</button>`).join('');
  bar.append(w); const B = Object.fromEntries(ACTIONS.map(([k]) => [k, w.querySelector(`[data-do="${k}"]`)]));
  let saves = {}, running = false, held = false, H = document.querySelector('.pg, .lpanel')?.__history ?? null;
  const draw = () => { const no = running || held;
    B.save.disabled = no || !saves.save;
    B.save.title = saves.save?.title ?? 'Nothing to save on this stage: a scene keeps it';
    B.undo.disabled = !H?.canUndo; B.redo.disabled = !H?.canRedo; B.reset.disabled = !H?.changed; B.more.disabled = !H; };
  /* the panel on the stage speaks (a stage that switches its element makes a new one: the newest that spoke is the one open) */
  document.addEventListener('pg-history', (e) => { H = e.detail; draw(); });
  w.addEventListener('click', async (e) => {
    const k = e.target.closest('[data-do]')?.dataset.do; if (!k) return;
    if (k === 'save') { const it = saves.save; if (!it || running) return; running = true; draw(); try { await it.run(); } finally { running = false; draw(); } }
    else H?.[k]?.();
  });
  /* the bar may take a second line on a narrow window: the column under it moves down by as much */
  if (typeof ResizeObserver !== 'undefined') { const O = new ResizeObserver(() => { for (const [n, e] of [['--lp-bar', bar], ['--lp-view', viewStrip()]]) document.body.style.setProperty(n, Math.ceil(e.getBoundingClientRect().height) + 'px'); }); O.observe(bar); O.observe(viewStrip()); }
  draw();
  return { el: w, trigger: B.save, button: () => B.save, press(k) { if (B[k]?.disabled && !B[k].hidden) { say.set('early', 'Not ready to save yet', { sub: 'It is still opening or saving', ms: 4000 }); return; } B[k]?.click(); }, set(o) { saves = o ?? {}; draw(); }, busy(on) { held = !!on; draw(); } };
}
