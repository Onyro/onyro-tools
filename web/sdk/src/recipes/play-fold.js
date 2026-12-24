// play-fold.js: FOLDING SECTIONS for the playground pages that draw their own panel. The shared panel (sdk/src/recipes/playground.js) folds its own sections; the Cave and Clouds tools use this. A chevron on each header, click to fold, the state kept per item in localStorage (wrapped: a private window just forgets), a Fold all / Unfold all button at the top. its measures are the shared panel's (.pg-sec,.pg-foldall), so the Cave and the Clouds read as the same tool. foldSections(panel, { key, open: ['shape'] }) -> { set(id, open), all(open), state(), paint() (after the page redraws its panel) } FOLD_CSS (injected once)
export const FOLD_CSS = `
.lpsec { margin: 10px 0 0; border-top: 1px solid var(--hair, rgba(255,255,255,.09)); } .lpsec:first-of-type { margin-top: 4px; }
.lpsec-h { appearance: none; display: flex; align-items: center; gap: 6px; width: 100%; margin: 0; padding: 9px 0 3px; border: 0; background: none; color: var(--ink2, rgba(236,232,223,.64)); font: 500 12px/1.45 var(--sans, Inter, system-ui, sans-serif); text-align: left; cursor: pointer; }
.lpsec-h::before { content: ""; flex: none; width: 5px; height: 5px; margin: 0 2px 0 1px; border-right: 1.5px solid currentColor; border-bottom: 1.5px solid currentColor; transform: rotate(-45deg); transition: transform .18s; }
.lpsec[data-open="1"] > .lpsec-h::before { transform: rotate(45deg); } .lpsec-h:hover, .lpsec[data-open="1"] > .lpsec-h { color: var(--ink, #ece8df); } .lpsec-h:focus-visible { outline: 1.5px solid var(--teal, #8ee0cf); outline-offset: 2px; border-radius: 4px; }
.lpsec[data-open="0"] > .lpsec-b { display: none; } .lpsec-b { padding: 0; }
.lpfoldall { display: block; margin-top: 10px; cursor: pointer; } .lpfoldall::after { content: ""; display: inline-block; width: 5px; height: 5px; margin: 0 0 2px 8px; border-right: 1.2px solid currentColor; border-bottom: 1.2px solid currentColor; transform: rotate(45deg); }
@media (prefers-reduced-motion: reduce) { .lpsec-h::before { transition: none; } }`;
const read = (k) => { try { return JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window: forget */ } };
export function foldSections(panel, { key = 'lp:folds', open = [] } = {}) {
  if (!document.getElementById('lpfold-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'lpfold-css', textContent: FOLD_CSS }));
  let S = read(key) ?? {};
  const secs = () => [...panel.querySelectorAll('.lpsec[data-sec]')], isOpen = (id) => (id in S ? !!S[id] : open.includes(id));
  const foldAll = () => { let fa = panel.querySelector('.lpfoldall'); if (!fa) { fa = Object.assign(document.createElement('button'), { type: 'button', className: 'ui-btn is-sm is-ghost lpfoldall' }); if (fa.dataset) fa.dataset.rzBefore = '';   /* the kit's Randomize row goes above it, as in the shared panel (web/app/randomize.js) */ secs()[0]?.before(fa); } return fa; };
  const paint = () => { for (const s of secs()) { const o = isOpen(s.dataset.sec); s.dataset.open = o ? '1' : '0'; s.querySelector('.lpsec-h')?.setAttribute('aria-expanded', String(o)); } const any = secs().some((s) => isOpen(s.dataset.sec)), fa = foldAll(); fa.textContent = any ? 'Fold all' : 'Unfold all'; fa.setAttribute('aria-label', fa.textContent + ' sections'); };
  const set = (id, o) => { S = { ...Object.fromEntries(secs().map((s) => [s.dataset.sec, isOpen(s.dataset.sec)])), [id]: !!o }; write(key, S); paint(); };
  const all = (o) => { S = Object.fromEntries(secs().map((s) => [s.dataset.sec, !!o])); write(key, S); paint(); };
  panel.addEventListener('click', (e) => { const h = e.target.closest('.lpsec-h'); if (h && panel.contains(h)) { const id = h.closest('.lpsec').dataset.sec; set(id, !isOpen(id)); return; } if (e.target.closest('.lpfoldall')) all(!secs().some((s) => isOpen(s.dataset.sec))); });
  paint();
  return { set, all, state: () => Object.fromEntries(secs().map((s) => [s.dataset.sec, isOpen(s.dataset.sec)])), paint };
}
