// The (i) tip: one small component for everything that is detail, not headline (numbers, sizes, licences, timings, explanations).
//   in a module: import { info } from './app/info.js';  info('text')  — or write the markup by hand:
//   <span class="inf" tabindex="0" role="button" aria-label="More info" data-info="The sentence to show"></span>
// Shown on hover, keyboard focus and tap; the tip is one shared element (#infotip) that the (i) is aria-describedby while it is open. Works on any element added later too.
// Loaded by app/shell.js (the app) and by site/shell-lib.js (the public site).
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const info = (text) => `<span class="inf" tabindex="0" role="button" aria-label="More info" data-info="${esc(text)}"></span>`;   // the markup, for templates
if (typeof window !== 'undefined' && !window.__lensInfo) { window.__lensInfo = true;
  let tip = null, cur = null, pinned = false;
  const mk = () => { if (tip) return tip; tip = document.createElement('div'); tip.id = 'infotip'; tip.setAttribute('role', 'tooltip'); document.body.append(tip); return tip; };
  const place = (el) => {
    const t = mk(), r = el.getBoundingClientRect(), vw = document.documentElement.clientWidth, w = Math.min(t.offsetWidth || 260, vw - 16);
    let x = r.left + r.width / 2 - w / 2; x = Math.max(8, Math.min(x, Math.min(vw, innerWidth) - w - 8));
    const below = r.bottom + 10 + t.offsetHeight < innerHeight || r.top < t.offsetHeight + 16;
    t.style.left = x + 'px'; t.style.top = (below ? r.bottom + 8 : r.top - t.offsetHeight - 8) + 'px'; t.dataset.side = below ? 'b' : 't';
  };
  const show = (el) => { const txt = el.dataset.info; if (!txt) return; cur = el; const t = mk(); t.textContent = txt; t.classList.add('on'); el.setAttribute('aria-describedby', 'infotip'); place(el); };
  const hide = () => { if (cur) cur.removeAttribute('aria-describedby'); cur = null; pinned = false; tip?.classList.remove('on'); };
  const hit = (e) => e.target.closest?.('.inf[data-info]');
  const canHover = matchMedia('(hover: hover)').matches;
  document.addEventListener('mouseover', (e) => { const el = hit(e); if (el && canHover && !pinned) show(el); });
  document.addEventListener('mouseout', (e) => { const el = hit(e); if (el && canHover && !pinned && !el.contains(e.relatedTarget)) hide(); });
  document.addEventListener('focusin', (e) => { const el = hit(e); if (el) show(el); });
  document.addEventListener('focusout', (e) => { if (hit(e)) hide(); });
  document.addEventListener('click', (e) => { const el = hit(e); if (el) { e.preventDefault(); e.stopPropagation(); if (cur === el && pinned) hide(); else { show(el); pinned = true; } } else if (cur) hide(); }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && cur) hide(); else if ((e.key === 'Enter' || e.key === ' ') && hit(e)) { e.preventDefault(); const el = hit(e); if (cur === el && pinned) hide(); else { show(el); pinned = true; } } });
  addEventListener('scroll', () => { if (cur) hide(); }, true); addEventListener('resize', hide);
}
