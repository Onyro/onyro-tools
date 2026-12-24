// library-play-look.js: NEW LOOK OR TODAY, on the Playground's view strip. nothing is built or compiled again and the camera stays where it is. The choice is this page's only: mountLookChip(strip) -> { show(group) } show: after an item is built; the chips are there only when the group wears a surface with a new look (material userData.newLook, living-skin.js applyLiving)
import { closeSwitch } from '/sdk/src/shading/close-detail.js';
const LOOKS = [['new', 'New look', 'The new surface: finer detail the closer you come'], ['before', 'Today', 'The surface without the new detail, from the same camera']];
const CSS = '#lpview .lpsurf { order: 4; display: inline-flex; flex: none; gap: 4px; margin-left: 4px; padding-left: 8px; border-left: 1px solid var(--hair, rgba(255,255,255,.14)); } #lpview .lpsurf[hidden] { display: none; } @media (max-width: 720px) { body.lplay #lpview:has(.lpsurf:not([hidden])) { flex-wrap: wrap; } }';
/** does anything drawn here wear a surface with a new look */
export function hasNewLook(group) { let is = false; group?.traverse?.((o) => { for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m?.userData?.newLook) is = true; }); return is; }
export function mountLookChip(strip) {
  if (!document.getElementById('lpsurf-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'lpsurf-css', textContent: CSS }));
  const el = Object.assign(document.createElement('span'), { className: 'lpsurf', hidden: true }); el.setAttribute('role', 'radiogroup'); el.setAttribute('aria-label', 'Look');
  el.innerHTML = LOOKS.map(([k, name, tip]) => `<button type="button" class="lpgridbtn lpown" role="radio" data-look="${k}" title="${tip}">${name}</button>`).join('');
  const buttons = [...el.children], mark = () => buttons.forEach((b) => { const on = b.dataset.look === closeSwitch.mode; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; });
  const pick = (k) => { closeSwitch.set(k, { keep: false }); globalThis.__still?.reset?.(); globalThis.__speed?.onDemand?.wake?.(600); mark(); };
  el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) pick(b.dataset.look); });
  el.addEventListener('keydown', (e) => { if (!/^Arrow/.test(e.key)) return; e.preventDefault(); e.stopPropagation(); pick(closeSwitch.mode === 'new' ? 'before' : 'new'); buttons.find((b) => b.tabIndex === 0)?.focus(); });
  strip.append(el); pick(new URLSearchParams(location.search).get('close') === 'before' ? 'before' : 'new');
  return { el, show: (group) => { el.hidden = !hasNewLook(group); mark(); } };
}
