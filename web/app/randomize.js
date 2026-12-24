// web/app/randomize.js: RANDOMIZE FOR EVERY KIT PANEL. The logic is the one shared function in sdk/src/recipes/randomize.js (the playground panel uses it too); this file is the kit's way onto any panel that draws its sliders with pick.js (rowHtml, rangeInput): it reads the sliders in a root, so a panel needs one line. const rz = mountRandomize(root, { before: el | null, key: 'carpet', colours: true }) adds the Randomize row (button, Subtle / Wild, seed, Undo) to root (before `before`, else first) and a pin on each slider row a slider is left alone when it, or something around it, has data-norandom; a log slider (data-lg) is drawn in log space, a mapped one (data-ln) by its real range; values go in through rangeSet and then the panel's own input and change events, so every panel's own saving, rebuilding and undo run as they do for a drag. Undo (the row's own) puts the values from before back the same way. rangeSpecs(root) -> specs for randomPatch
import { rangeValue, rangeSet } from './pick.js';
import { randomizeBar } from '/sdk/src/recipes/randomize.js';

const HEX = /^#[0-9a-f]{6}$/i, pair = (t) => String(t).split(',').map(Number);
const keyOf = (el) => el.getAttribute('aria-label') || el.dataset.k || el.dataset.key || el.dataset.sl || (el.dataset.r != null ? 'r' + el.dataset.r : '') || el.name || el.id || '';
const skipEl = (el) => el.disabled || el.closest('[data-norandom]') || el.dataset.norandom != null;

/** the sliders in a root as randomize specs, each with its element (el) so the value can go back in */
export function rangeSpecs(root) {
  const out = [], seen = new Set();
  for (const el of root.querySelectorAll('input[type=range]')) {
    if (skipEl(el)) continue; const key = keyOf(el); if (!key || seen.has(key)) continue; seen.add(key);
    const d = el.dataset; let min = +el.min, max = +el.max, log = false, step = +el.step || 0;
    if (d.lg) { [min, max] = pair(d.lg); log = true; step = 0; } else if (d.ln) { [min, max] = pair(d.ln); step = 0; }
    if (!(max > min)) continue;
    const int = !d.lg && !d.ln && step >= 1 && Number.isInteger(step) && Number.isInteger(min);
    out.push({ key, type: 'number', min, max, log, int, step: int ? 1 : undefined, value: rangeValue(el), el });
  }
  for (const el of root.querySelectorAll('input[type=color]')) {
    if (skipEl(el) || !HEX.test(el.value)) continue; const key = keyOf(el) || 'c' + out.length; if (seen.has(key)) continue; seen.add(key);
    out.push({ key, type: 'colour', value: el.value.toLowerCase(), el });
  }
  return out;
}
const fire = (el) => { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
function put(spec, v) { const el = spec.el; if (spec.type === 'colour') el.value = v; else rangeSet(el, v); fire(el); }
/** the element a pin goes in: the row's label */
function pinHost(inp) {
  const row = inp.closest('.ic-r, .ctl, .sl, .cl-r, .lk-r, .pg-row, label'); if (!row) return null;
  return row.querySelector(':scope > .ic-l, :scope > span:first-child, :scope > label:first-child') ?? (row.matches('label') ? row : null);
}

export function mountRandomize(root, { before = null, key = 'panel', colours = false, amount = null } = {}) {
  let T = null, prev = null;
  if (colours) import('../library-colours.js').then((m) => { T = m.colourTools(key); }).catch(() => { T = null; });
  const bar = randomizeBar({
    specs: () => rangeSpecs(root), colours: () => T, store: 'gl.rz.' + key, amount,
    busy: () => !!root.querySelector('[aria-busy="true"]') || root.classList.contains('building'),
    apply: (patch) => { const sp = Object.fromEntries(rangeSpecs(root).map((s) => [s.key, s])); prev = Object.keys(patch).filter((k) => sp[k]).map((k) => ({ s: sp[k], v: sp[k].value })); for (const k of Object.keys(patch)) if (sp[k]) put(sp[k], patch[k]); bar.el.querySelector('.rz-un').disabled = !prev.length; },
    undo: () => { const p = prev; prev = null; for (const { s, v } of p ?? []) put(s, v); bar.el.querySelector('.rz-un').disabled = true; },
  });
  bar.el.querySelector('.rz-un').disabled = true;
  if (before && before.parentNode === root) root.insertBefore(bar.el, before); else root.prepend(bar.el);
  const pins = () => { for (const s of rangeSpecs(root)) { const h = s.type === 'number' ? pinHost(s.el) : null; if (h) bar.pin(h, s.key); } };
  let raf = 0; const mo = new MutationObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(pins); }); mo.observe(root, { childList: true, subtree: true });
  pins();
  return Object.assign(bar, { destroy() { mo.disconnect(); bar.el.remove(); } });
}

// A PANEL GETS IT FOR FREE: put data-randomize="<key>" on a panel's root (optionally data-rz-before on the child the row goes above) and the kit mounts the row whenever the panel has sliders, again after the panel redraws itself. Anything inside data-norandom (a rebuild-heavy block) is left alone. Colours: data-randomize-colours.
let autoOn = false;
export function autoRandomize(doc = document) {
  if (autoOn || !doc?.body || typeof MutationObserver === 'undefined') return; autoOn = true;   /* a page only: a node test's stub document has no observer */
  const scan = () => {
    for (const root of doc.querySelectorAll('[data-randomize]')) {
      if (root.querySelector(':scope > .rz') || !root.querySelector('input[type=range]')) continue;
      root._rz?.destroy(); root._rz = mountRandomize(root, { before: root.querySelector('[data-rz-before]'), key: root.dataset.randomize, colours: root.dataset.randomizeColours != null });
    }
  };
  let raf = 0; new MutationObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(scan); }).observe(doc.body, { childList: true, subtree: true }); scan();
}
if (typeof document !== 'undefined') { if (document.body) autoRandomize(); else document.addEventListener('DOMContentLoaded', () => autoRandomize()); }
