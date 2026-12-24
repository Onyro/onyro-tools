// web/app/layer.js: ONE WAY TO OPEN AND CLOSE. Every menu and popover in the app opens through openLayer: one open at a time (opening one closes the last), Esc and a click outside close it, it sits on the pop layer (tokens.css --ui-z-pop, 40) above every panel and bar, is placed under its anchor and kept inside the window, and focus goes back to the anchor when it closes. Panels and their sections fold in flow (they never float): see tokens.css.ui-fold,.ui-panel. const L = openLayer(el, { anchor, onClose, align: 'start' | 'end', gap: 4 }) el is appended to <body>, positioned fixed; L.close() spot: (w, h) => ({ x, y }) the caller's own place for it closeLayer() closes whatever is open (a page's own Esc handler can call it first) isOpen() true while one is open
let CUR = null, MOUSE = false;
globalThis.addEventListener?.('pointerdown', () => { MOUSE = true; }, true); globalThis.addEventListener?.('keydown', (e) => { if (/^(Tab|Arrow|Enter$| $)/.test(e.key) && !CUR?.el.contains(e.target)) MOUSE = false; }, true);
const WAIT = new WeakSet();   /* one frame to give back a button: opened by mouse twice in a row, the second time must not remember 'none' */
function back(a, mouse) { if (!a?.focus) return; a.focus({ preventScroll: true }); if (!mouse || document.activeElement !== a || WAIT.has(a)) return; WAIT.add(a); const was = a.style.outline, on = () => { WAIT.delete(a); a.style.outline = was; a.removeEventListener('keydown', on); a.removeEventListener('blur', on); }; a.style.outline = 'none'; a.addEventListener('keydown', on); a.addEventListener('blur', on); }
export const isOpen = () => !!CUR;
export function closeLayer(why = 'code') {
  const c = CUR; if (!c) return; CUR = null;
  removeEventListener('keydown', c.key, true); removeEventListener('pointerdown', c.out, true); removeEventListener('resize', c.place); removeEventListener('scroll', c.scroll, true);
  c.el.remove(); c.anchor?.setAttribute?.('aria-expanded', 'false'); if (why !== 'outside') back(c.anchor, c.mouse); c.onClose?.(why);
}
export function openLayer(el, { anchor = null, onClose = null, align = 'start', gap = 4, at = null, spot = null } = {}) {
  closeLayer('replaced');
  el.style.position = 'fixed'; el.style.zIndex = 'var(--ui-z-pop, 40)'; el.style.visibility = 'hidden'; document.body.append(el);
  const place = () => { if (spot) { const s = spot(el.offsetWidth, el.offsetHeight); el.style.left = s.x + 'px'; el.style.top = s.y + 'px'; el.style.visibility = ''; return; } const r = at ? { left: at.clientX, right: at.clientX, bottom: at.clientY, top: at.clientY } : anchor.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
    let x = align === 'end' ? r.right - w : r.left, y = r.bottom + gap; if (y + h > innerHeight - 8) y = Math.max(8, r.top - gap - h);
    x = Math.max(8, Math.min(innerWidth - w - 8, x)); el.style.left = Math.round(x) + 'px'; el.style.top = Math.round(y) + 'px'; el.style.visibility = ''; };
  const c = { el, anchor, onClose, place, mouse: MOUSE,
    key: (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeLayer('esc'); } },
    out: (e) => { if (!el.contains(e.target) && !anchor?.contains?.(e.target)) closeLayer('outside'); },
    scroll: (e) => { if (!el.contains(e.target)) place(); } };
  CUR = c; place(); anchor?.setAttribute?.('aria-expanded', 'true');
  addEventListener('keydown', c.key, true); addEventListener('pointerdown', c.out, true); addEventListener('resize', place); addEventListener('scroll', c.scroll, true);
  return { close: () => { if (CUR === c) closeLayer('code'); }, el, place: () => { if (CUR === c) place(); } };   /* place(): its size changed, sit under the anchor again */
}
