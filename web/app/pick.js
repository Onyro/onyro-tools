// web/app/pick.js: the kit's dropdown, menu button and filter row. Every one opens through web/app/layer.js (one open at a time, Esc and a click outside close it, the pop layer, kept in the window) and is drawn from the kit classes in web/app/tokens.css (.ui-select,.ui-menu,.ui-item,.ui-chip,.ui-split). No page builds its own. dropdown({ options: [{ value, label, n }], value, label, onPick, attr }) a.ui-select; el.set(value), el.setOptions(list); each menu row carries data-<attr> kitSelect(select) dresses a native <select> as the kit dropdown; the page keeps reading select.value and 'change' menuButton(btn, menuEl, { align }) btn opens menuEl (kept in the page while shut, so its buttons stay addressable) filterRow({ options, value, label, any, attr, onPick, max: 5 }) five or fewer: chips; more: one dropdown tabsMore(nav) a tab line too long for the width: the tabs past the edge go behind a More tab
import { openLayer, closeLayer } from './layer.js';
import { info as infoHtml } from './info.js';
import { logPos, logVal, fmtKnob, parseKnob, roundKnob } from '../build-knob-log.js';

const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CHEV = '<svg class="ui-chev" viewBox="0 0 10 10" width="10" height="10" aria-hidden="true"><path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const fmt = (n) => (n == null || n === '' ? '' : Number.isFinite(+n) ? (+n).toLocaleString('en-GB') : String(n));
export { CHEV };

// THE ONE RANGE INPUT: rangeInput({ attrs: { 'data-k': 'x' }, min, max, step, value, fill: '--p' | '--k' | '--ui-fill', label, pct (0..1, for log sliders), extra }) an <input type="range"> string rangeEl(opts) the same as an element rangeFill(input, p, v = '--p') moves the fill of a slider the page holds (p 0..1)
export function rangeInput({ attrs = {}, min = 0, max = 1, step = 0.01, value = min, fill = '--p', label = '', pct = null, extra = '', log = null, lin = null } = {}) {
  // log: [lo, hi] makes a log slider (travel 0..1000, value is the real number); lin: [lo, hi] says the travel min..max stands for a real lo..hi. rangeValue/rangeSet read and write the real number.
  if (log) { const [lo, hi] = log; min = 0; max = LOG_N; step = 1; pct = logPos(value, lo, hi); value = Math.round(pct * LOG_N); attrs = { ...attrs, 'data-lg': lo + ',' + hi }; }
  else if (lin) attrs = { ...attrs, 'data-ln': lin[0] + ',' + lin[1] };
  const p = Math.max(0, Math.min(1, pct ?? ((value - min) / ((max - min) || 1)))), a = Object.entries(attrs).map(([k, v]) => v === true ? ` ${k}` : ` ${k}="${esc(v)}"`).join('');
  return `<input type="range"${a} min="${min}" max="${max}" step="${step}" value="${value}"${label ? ` aria-label="${esc(label)}"` : ''}${extra ? ' ' + extra : ''} style="${fill}:${(p * 100).toFixed(1)}%">`;
}
const LOG_N = 1000, pair = (t) => String(t).split(',').map(Number);
/** the real number a slider stands for (log and mapped sliders included), 3 significant digits on a log slider */
export function rangeValue(inp) {
  const v = +inp.value, d = inp.dataset;
  if (inp._real != null && inp._pos === inp.value) return inp._real;
  if (d.lg) { const [lo, hi] = pair(d.lg); return roundKnob(logVal(v / LOG_N, lo, hi)); }
  if (d.ln) { const [lo, hi] = pair(d.ln), mn = +inp.min, mx = +inp.max; return lo + ((v - mn) / ((mx - mn) || 1)) * (hi - lo); }
  return v;
}
/** moves a slider to a real number (clamped to its range) and its fill; fires nothing */
export function rangeSet(inp, real) {
  const d = inp.dataset; let t;
  if (d.lg) { const [lo, hi] = pair(d.lg); t = logPos(real, lo, hi); inp.value = String(Math.round(t * LOG_N)); }
  else if (d.ln) { const [lo, hi] = pair(d.ln), mn = +inp.min, mx = +inp.max; t = Math.max(0, Math.min(1, (real - lo) / ((hi - lo) || 1))); inp.value = String(mn + t * (mx - mn)); }
  else { inp.value = String(real); t = (+inp.value - +inp.min) / ((+inp.max - +inp.min) || 1); }
  if (d.lg || d.ln) { inp._real = real; inp._pos = inp.value; } else inp._real = null;
  for (const v of ['--p', '--k', '--ui-fill']) if (inp.style.getPropertyValue(v)) inp.style.setProperty(v, (Math.max(0, Math.min(1, t)) * 100).toFixed(1) + '%');
}
/** where a real number sits on a slider, 0..1 (log or linear) */
export const rangeFrac = (v, lo, hi, log = false) => (log ? logPos(v, lo, hi) : Math.max(0, Math.min(1, (v - lo) / ((hi - lo) || 1))));
export function rangeEl(o) { const t = document.createElement('template'); t.innerHTML = rangeInput(o); return t.content.firstChild; }
export function rangeFill(input, p, v = '--p') { input.style.setProperty(v, (Math.max(0, Math.min(1, p)) * 100).toFixed(1) + '%'); }

// THE ONE SLIDER ROW: label, (i), value field, unit, slider in one call, the same row in every panel. rowHtml({ text, hint, out, outAttrs: { 'data-o': k }, unit, tag: 'div' | 'label', cls: 'ctl', pre, post,...rangeInput options }) the row as a string; out is the text of the value field rowEl(opts) the same as an element
export function rowHtml({ text = '', hint = '', out = '', outAttrs = {}, unit = '', tag = 'div', cls = 'ctl', title = '', pre = '', post = '', ...r } = {}) {
  const oa = Object.entries(outAttrs).map(([k, v]) => v === true ? ` ${k}` : ` ${k}="${esc(v)}"`).join('');
  return `<${tag} class="${cls}"${title ? ` title="${esc(title)}"` : ''}>${pre}<span>${text}${hint ? infoHtml(hint) : ''}</span><output class="ui-val"${oa}>${out}${unit}</output>${rangeInput({ label: r.label ?? String(text).replace(/<[^>]*>/g, ''), ...r })}${post}</${tag}>`;
}
export function rowEl(o) { const t = document.createElement('template'); t.innerHTML = rowHtml(o); return t.content.firstChild; }

// CLICK TO TYPE: one delegated handler for every slider row in every panel. A click on a value field (an <output>,.ui-slider-v,.ui-val,.ef-v,.ic-v, [data-o]) beside ONE range input turns it into a text field: Enter commits, Esc cancels, leaving commits; the number is clamped to the slider's real range and snapped to its step; the slider moves, then its 'input' and 'change' events fire, so each page's own handler does what a drag does. Log (data-lg) and mapped (data-ln) sliders type the real number. No page wires its own.
const VAL = 'output, .ui-slider-v, .ui-val, .ef-v, .ic-v, [data-o]';
function sliderOf(el) { for (let n = el.parentElement, i = 0; n && i < 3; n = n.parentElement, i++) { const r = n.querySelectorAll('input[type=range]'); if (r.length === 1) return r[0]; if (r.length > 1) return null; } return null; }
function typeIn(val, inp) {
  if (val.dataset.typing || inp.disabled) return;
  const d = inp.dataset, cur = rangeValue(inp), lg = d.lg ? pair(d.lg) : null, ln = d.ln ? pair(d.ln) : null, mapped = !!(lg || ln);
  let lo = lg ? lg[0] : ln ? Math.min(...ln) : +inp.min, hi = lg ? lg[1] : ln ? Math.max(...ln) : +inp.max;
  const st = mapped ? 0 : +inp.step || 0;
  const t = Object.assign(document.createElement('input'), { type: 'text', className: 'ui-slider-v ui-val num', value: mapped ? fmtKnob(cur) : String(+cur.toFixed(4)) });
  t.setAttribute('inputmode', 'decimal'); t.setAttribute('aria-label', (inp.getAttribute('aria-label') || 'Value') + ' value'); val.dataset.typing = '1'; val.replaceWith(t); t.focus(); t.select();
  let over = false;
  const end = (keep) => {
    if (over) return; over = true; const v = parseKnob(t.value); t.replaceWith(val); delete val.dataset.typing;
    if (!keep || v == null) return;
    if (d.free && !mapped && (v < +inp.min || v > +inp.max)) { const sp = Math.max(1, (+inp.max - +inp.min) / 2); inp.min = String(Math.floor(v - sp)); inp.max = String(Math.ceil(v + sp)); lo = +inp.min; hi = +inp.max; }   /* data-free, a typed number may leave the slider's span (the Transform fields); the span moves with it */
    let r = Math.min(hi, Math.max(lo, v)); if (st) r = Math.min(hi, Math.max(lo, +(+inp.min + Math.round((r - +inp.min) / st) * st).toFixed(6)));
    const before = val.textContent; rangeSet(inp, r); inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true }));
    if (val.textContent === before) val.textContent = before.replace(/-?\d*\.?\d+(e-?\d+)?/i, mapped ? fmtKnob(rangeValue(inp)) : String(+rangeValue(inp).toFixed(4)));
  };
  t.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') end(true); else if (e.key === 'Escape') end(false); });
  t.addEventListener('blur', () => end(true)); t.addEventListener('click', (e) => e.stopPropagation());
}
if (typeof document !== 'undefined' && !window.__kitTypeIn) {
  window.__kitTypeIn = true;
  // Shift + drag on any slider moves it at a tenth of the pointer's travel; the page sees ordinary 'input' and 'change' events.
  document.addEventListener('pointerdown', (e) => {
    const inp = e.target; if (!(inp instanceof HTMLInputElement) || inp.type !== 'range' || !e.shiftKey || e.button !== 0 || inp.disabled) return; e.preventDefault(); e.stopPropagation();
    const w = Math.max(40, inp.getBoundingClientRect().width), x0 = e.clientX, mn = +inp.min, mx = +inp.max, p0 = (+inp.value - mn) / ((mx - mn) || 1);
    const mv = (ev) => { const p = Math.min(1, Math.max(0, p0 + ((ev.clientX - x0) / w) * 0.1)); inp.value = String(mn + p * (mx - mn)); inp._real = null; inp.dispatchEvent(new Event('input', { bubbles: true })); };
    const up = () => { removeEventListener('pointermove', mv, true); removeEventListener('pointerup', up, true); inp.dispatchEvent(new Event('change', { bubbles: true })); };
    addEventListener('pointermove', mv, true); addEventListener('pointerup', up, true);
  }, true);
  document.addEventListener('click', (e) => { const val = e.target.closest?.(VAL); if (!val || val.tagName === 'INPUT') return; const inp = sliderOf(val); if (inp && /^-?[\d.]/.test((val.textContent || '').replace(/^[×x\s]+/, '').trim())) { e.preventDefault(); typeIn(val, inp); } });
}

export function dropdown({ options = [], value = '', label = 'Choose', onPick = () => {}, attr = 'v', width = null, anyLabel = null } = {}) {
  const el = document.createElement('div'); el.className = 'ui-select'; if (width) el.style.width = width;
  const b = document.createElement('button'); b.type = 'button'; b.className = 'ui-select-b'; b.setAttribute('aria-haspopup', 'listbox'); b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-label', label); el.append(b);
  let list = options, cur = value;
  const now = () => list.find((o) => String(o.value) === String(cur)) ?? list[0];
  const paint = () => { const o = now(); b.innerHTML = `<span>${esc(o && o === list[0] && anyLabel ? anyLabel : o?.label ?? label)}${o?.n != null && o.n !== '' ? ` <em class="ui-count">${fmt(o.n)}</em>` : ''}</span>${CHEV}`; el.classList.toggle('is-set', !!o && list.indexOf(o) > 0); b.title = label; };
  b.onclick = () => {
    if (el.classList.contains('is-open')) { closeLayer('code'); return; }
    const m = document.createElement('div'); m.className = 'ui-menu ui-pick-menu'; m.setAttribute('role', 'listbox'); m.setAttribute('aria-label', label); m.style.minWidth = Math.max(180, el.offsetWidth) + 'px';
    m.innerHTML = list.map((o) => `<button type="button" class="ui-item" role="option" data-${attr}="${esc(o.value)}" aria-selected="${String(o.value) === String(cur)}"><span>${esc(o.label)}</span>${o.n != null && o.n !== '' ? `<em class="ui-count">${fmt(o.n)}</em>` : ''}</button>`).join('');
    m.onclick = (e) => { const r = e.target.closest('.ui-item'); if (!r) return; cur = r.dataset[attr]; paint(); closeLayer('code'); onPick(cur); };
    m.onkeydown = (e) => { if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; e.preventDefault(); const rs = [...m.querySelectorAll('.ui-item')], i = rs.indexOf(document.activeElement); rs[(i + (e.key === 'ArrowDown' ? 1 : -1) + rs.length) % rs.length]?.focus(); };
    el.classList.add('is-open'); openLayer(m, { anchor: b, onClose: () => el.classList.remove('is-open') });
    (m.querySelector('[aria-selected="true"]') ?? m.querySelector('.ui-item'))?.focus({ preventScroll: true });
  };
  el.set = (v) => { cur = v; paint(); }; el.setOptions = (l, v = cur) => { list = l; cur = v; paint(); }; el.value = () => cur; el.button = b;
  paint(); return el;
}

/** the native <select> stays the page's model (value, 'change'); the kit dropdown is what shows */
export function kitSelect(sel, { label = sel.getAttribute('aria-label') || 'Choose' } = {}) {
  const opts = () => [...sel.options].map((o) => ({ value: o.value, label: o.textContent, n: o.dataset.n }));
  const dd = dropdown({ options: opts(), value: sel.value, label, attr: 'v', onPick: (v) => { setV.call(sel, v); sel.dispatchEvent(new Event('change', { bubbles: true })); } });
  const D = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value'), setV = D.set;
  Object.defineProperty(sel, 'value', { configurable: true, get() { return D.get.call(this); }, set(v) { setV.call(this, v); dd.set(D.get.call(this)); } });
  new MutationObserver(() => dd.setOptions(opts(), sel.value)).observe(sel, { childList: true, subtree: true, characterData: true });
  sel.addEventListener('change', () => dd.set(sel.value));
  if (sel.id) dd.dataset.for = sel.id; dd.classList.add(...[...sel.classList].filter((c) => c === 'on'));
  sel.hidden = true; sel.tabIndex = -1; sel.after(dd);
  new MutationObserver(() => dd.classList.toggle('is-on', sel.classList.contains('on'))).observe(sel, { attributes: true, attributeFilter: ['class'] });
  return dd;
}

/** a button that opens a menu; the menu lives in the page while shut (hidden), so ?start= links and the replay can find its rows */
export function menuButton(btn, menu, { align = 'end' } = {}) {
  const home = document.createComment('menu home'); menu.before(home); menu.hidden = true; btn.setAttribute('aria-haspopup', 'menu'); btn.setAttribute('aria-expanded', 'false');
  const shut = () => { menu.hidden = true; menu.style.cssText = ''; home.after(menu); };
  btn.addEventListener('click', () => { if (btn.getAttribute('aria-expanded') === 'true') { closeLayer('code'); return; } menu.hidden = false; openLayer(menu, { anchor: btn, align, onClose: shut }); menu.querySelector('button:not(:disabled)')?.focus({ preventScroll: true }); });
  menu.addEventListener('click', (e) => { if (e.target.closest('button')) closeLayer('code'); });
  menu.addEventListener('keydown', (e) => { if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; e.preventDefault(); const rs = [...menu.querySelectorAll('button')], i = rs.indexOf(document.activeElement); rs[(i + (e.key === 'ArrowDown' ? 1 : -1) + rs.length) % rs.length]?.focus(); });
  return { close: () => closeLayer('code') };
}

/** five or fewer choices are chips (aria-pressed); more are one dropdown. options: [{ value, label, n }], the first is "any" */
export function filterRow({ options, value = '', label, attr = 'v', onPick, max = 5, anyLabel = null }) {
  if (options.length - 1 <= max) {
    const w = document.createElement('div'); w.className = 'ui-chips ui-filter'; w.setAttribute('role', 'group'); w.setAttribute('aria-label', label);
    w.innerHTML = options.map((o) => `<button type="button" class="ui-chip" data-${attr}="${esc(o.value)}" aria-pressed="${String(o.value) === String(value)}">${esc(o.label)}${o.n != null && o.n !== '' ? `<em class="ui-count">${fmt(o.n)}</em>` : ''}</button>`).join('');
    w.onclick = (e) => { const b = e.target.closest('.ui-chip'); if (b) onPick(b.dataset[attr]); }; return w;
  }
  const d = dropdown({ options, value, label, attr, onPick, anyLabel }); d.classList.add('ui-filter'); d.setAttribute('role', 'group'); d.setAttribute('aria-label', label); return d;
}

/*
 * a.ui-tabs.is-line row that does not fit: the tabs past the edge hide and one More tab lists them. The tabs stay in the row
 * (hidden), so the page's own click handler, ids and data attributes keep working: a row of the menu clicks the tab it stands for. The selected tab never hides.
 */
export function tabsMore(nav, { label = 'More' } = {}) {
  const more = document.createElement('button'); more.type = 'button'; more.className = 'ui-tab-more'; more.setAttribute('aria-haspopup', 'menu'); more.setAttribute('aria-expanded', 'false');
  let busy = false;
  const tabs = () => [...nav.children].filter((el) => el !== more && el.matches('button, [role=tab], a'));
  const fit = () => {
    if (busy) return; busy = true;
    const ts = tabs(); for (const t of ts) t.classList.remove('ui-tab-over'); more.remove();
    if (nav.scrollWidth > nav.clientWidth + 1) {
      nav.append(more); const sel = ts.find((t) => t.getAttribute('aria-selected') === 'true' || t.classList.contains('on'));
      for (let i = ts.length - 1; i >= 0 && nav.scrollWidth > nav.clientWidth + 1; i--) if (ts[i] !== sel) ts[i].classList.add('ui-tab-over');
      const n = ts.filter((t) => t.classList.contains('ui-tab-over')).length; more.innerHTML = `${esc(label)} <em class="ui-count">${n}</em>${CHEV}`;
    }
    busy = false;
  };
  more.addEventListener('click', (e) => {
    e.stopPropagation(); if (more.getAttribute('aria-expanded') === 'true') { closeLayer('code'); return; }
    const over = tabs().filter((t) => t.classList.contains('ui-tab-over'));
    const m = document.createElement('div'); m.className = 'ui-menu ui-pick-menu'; m.setAttribute('role', 'menu'); m.setAttribute('aria-label', label);
    m.innerHTML = over.map((t, i) => `<button type="button" class="ui-item" role="menuitem" data-i="${i}"><span>${t.innerHTML}</span></button>`).join('');
    m.onclick = (ev) => { const r = ev.target.closest('.ui-item'); if (!r) return; closeLayer('code'); over[+r.dataset.i]?.click(); };
    more.setAttribute('aria-expanded', 'true'); openLayer(m, { anchor: more, align: 'end', onClose: () => more.setAttribute('aria-expanded', 'false') }); m.querySelector('.ui-item')?.focus({ preventScroll: true });
  });
  new ResizeObserver(fit).observe(nav);
  new MutationObserver((ms) => { if (ms.every((x) => [...x.addedNodes, ...x.removedNodes].every((nd) => nd === more || nd.parentNode === more || nd.nodeType === 3 && x.target === more))) return; fit(); }).observe(nav, { childList: true });
  fit(); return { fit };
}
