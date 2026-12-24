// randomize.js: THE ONE RANDOMIZE. One shared function for every panel with knobs, driven by each knob's own schema; the playground panel (recipes/playground.js) and every kit panel (web/app/randomize.js scans the slider rows) use it. spec = { key, type: 'number' | 'choice' | 'colour', min, max, step?, int?, log? (a log slider: the draw is in log space), options?: [values], value, norandom?, tier? } randomPatch(specs, { amount: 'subtle' | 'wild' | 0..1, seed, locks: Set, colours: { roll(cur, n) } }) -> { key: value } only the keys that move Subtle = within +-25 % of the knob's range around its current value; Wild = the whole range. A choice changes in Wild (and one time in five in Subtle). Colours come from the palette's own variation generator (colours.roll, web/library-colours.js), never a second one; Subtle blends the roll back toward the current colour. The same seed on the same values gives the same patch. Skipped, never drawn: norandom, tier 'structural' | 'expensive', seed and name fields, locked keys, curves, anything without a range. randomizeBar({ specs(), apply(patch, info), busy(), colours(), store, undo? }) -> { el, run(), seedTo(n), locks, base } the button row: Randomize, Subtle / Wild, the seed (type one to repeat a result) lockPin(host, key, locks, onChange) puts the small pin on a row: a pinned knob keeps its value through every Randomize
export const AMOUNTS = { subtle: 0.25, wild: 1 };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const HEX = /^#[0-9a-f]{6}$/i;
export const SKIP_KEYS = /^(seed|name|title|label|file|id|url|path)$|seed$/i;

export function hash(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const newSeed = () => 1 + Math.floor(Math.random() * 9999);
export const amountOf = (a) => (typeof a === 'number' ? clamp(a, 0, 1) : AMOUNTS[a] ?? AMOUNTS.subtle);

/** is this knob left alone by Randomize (identity, structural or flagged) */
export function skipped(s) {
  if (!s || s.norandom || s.type === 'curve') return true;
  if (SKIP_KEYS.test(String(s.key ?? ''))) return true;
  if (s.tier === 'structural' || s.tier === 'expensive' || s.tier === 'identity') return true;
  if (s.type === 'choice') return !(s.options?.length > 1);
  if (s.type === 'colour') return !HEX.test(String(s.value ?? ''));
  return !(Number.isFinite(s.min) && Number.isFinite(s.max) && s.max > s.min);
}
const q = (x, s) => { const st = s.step ?? (s.int ? 1 : 0); let v = x; if (st > 0 && !s.int) v = s.min + Math.round((x - s.min) / st) * st; if (s.int) v = Math.round(x); v = clamp(v, s.min, s.max); return +v.toFixed(6); };
/** one number: Subtle is a window of +-amount of the range around the current value, Wild the whole range; a log knob is drawn in log space */
export function drawNumber(s, amount, R) {
  const lg = s.log && s.min > 0, f = lg ? Math.log : (x) => x, g = lg ? Math.exp : (x) => x, lo = f(s.min), hi = f(s.max), span = hi - lo, cur = clamp(f(clamp(+s.value, s.min, s.max)), lo, hi);
  const a = clamp(cur - amount * span, lo, hi), b = clamp(cur + amount * span, lo, hi), u = a + R() * (b - a);
  return q(g(amount >= 1 ? lo + R() * span : u), s);
}
const hexMix = (a, b, t) => { const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16), ch = (s) => Math.round(((A >> s) & 255) * (1 - t) + ((B >> s) & 255) * t); return '#' + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1); };

export function randomPatch(specs, { amount = 'subtle', seed = 1, locks = null, colours = null } = {}) {
  const am = amountOf(amount), out = {}, cur = {};
  for (const s of specs) {
    if (skipped(s) || locks?.has(s.key)) continue;
    const R = rng(hash(seed + ':' + s.key));
    if (s.type === 'colour') { cur[s.key] = s.value; continue; }
    if (s.type === 'choice') { const o = s.options, have = o.findIndex((x) => String(x) === String(s.value)); if (am >= 1 || R() < 0.2) { let i = Math.floor(R() * o.length); if (i === have && o.length > 1) i = (i + 1) % o.length; out[s.key] = o[i]; } continue; }
    const v = drawNumber(s, am, R); if (v !== s.value) out[s.key] = v;
  }
  if (colours && Object.keys(cur).length) {
    const r = colours.roll(cur, seed)?.patch ?? {};
    for (const [k, hex] of Object.entries(r)) if (k in cur && HEX.test(hex)) { const v = am >= 1 ? hex : hexMix(cur[k], hex, 0.35 + am); if (v !== cur[k]) out[k] = v; }
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ a playground's sections
/** may this knob be randomized and pinned (the row's pin and a section's lock-all use the same test) */
export const lockable = (key, s) => key !== 'seed' && !!s && !s.norandom && !s.tiles && s.type !== 'curve';
/** the specs of a panel schema S (playground knobs) at the values k; shown(s) is the panel's when-test, so a hidden knob is never drawn */
export function specsFromSchema(S, k, shown = () => true) {
  return Object.keys(S).filter((key) => key !== 'seed' && shown(S[key]) && !S[key].tiles).map((key) => { const s = S[key], t = s.type === 'colour' ? 'colour' : s.type === 'choice' ? 'choice' : 'number';
    return { key, type: t, min: s.range?.[0], max: s.range?.[1], int: !!s.int, step: s.int ? 1 : undefined, log: !!s.log, options: s.options?.map((x) => x[0]), value: k[key], norandom: s.norandom, tier: s.tier }; });
}
/** the knobs of one section (group) that are shown and may be pinned */
export const sectionKeys = (S, group, shown = () => true) => Object.keys(S).filter((key) => (S[key].group ?? '') === group && shown(S[key]) && lockable(key, S[key]));
/** one section's dice: a patch for the unlocked knobs of that section only (the colour roll sees only the section's colours); the global Randomize is the same call over every section */
export function sectionPatch(S, k, group, { shown = () => true, amount = 'subtle', seed = 1, locks = null, colours = null } = {}) {
  const keys = new Set(sectionKeys(S, group, shown));
  return randomPatch(specsFromSchema(S, k, shown).filter((sp) => keys.has(sp.key)), { amount, seed, locks, colours });
}

// ------------------------------------------------------------------------------------------------ the button row
const DICE = '<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="2" width="12" height="12" rx="3" fill="none" stroke="currentColor" stroke-width="1.3"/><circle cx="5.5" cy="5.5" r="1.1" fill="currentColor"/><circle cx="10.5" cy="10.5" r="1.1" fill="currentColor"/><circle cx="8" cy="8" r="1.1" fill="currentColor"/></svg>';
export const PIN = '<svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 2.5l4 4-2 .8-2.2 2.9.2 2.3L8 10.7 4.5 14.2 4 13.7l3.5-3.5L4.6 7.5l2.3.2 2.9-2.2z"/></svg>';
const CSS = `.rz { display: flex; align-items: center; flex-wrap: wrap; gap: 5px; margin: 8px 0; }
.rz .rz-go { display: inline-flex; align-items: center; gap: 5px; padding-inline: 9px; cursor: pointer; user-select: none; } .rz .rz-amt { margin: 0; } .rz .rz-amt button { cursor: pointer; user-select: none; }
.rz .rz-seed { width: 48px; flex: none; appearance: textfield; -moz-appearance: textfield; box-sizing: border-box; border: 1px solid var(--hair2, rgba(255,255,255,.16)); background: rgba(0,0,0,.3); color: inherit; border-radius: 5px; padding: 3px 5px; font: 400 12px/1.2 var(--sans, system-ui, sans-serif); text-align: right; } .rz .rz-seed::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
.rz .rz-un { cursor: pointer; user-select: none; } .rz .rz-un:disabled { opacity: .4; cursor: default; }
.rz-pin { appearance: none; border: 0; background: none; padding: 0 2px; margin-left: 4px; color: inherit; opacity: .3; cursor: pointer; vertical-align: middle; line-height: 0; user-select: none; }
.rz-pin:hover { opacity: .7; } .rz-pin[aria-pressed="true"] { opacity: 1; color: var(--teal, #8ee0cf); }`;

export function lockPin(host, key, locks, onChange) {
  if (!host || host.querySelector(':scope > .rz-pin')) return null;
  const b = Object.assign(document.createElement('button'), { type: 'button', className: 'rz-pin', innerHTML: PIN, title: 'Keep this value when randomizing' }), on = () => locks.has(key);
  b.setAttribute('aria-label', 'Keep ' + key + ' when randomizing'); b.setAttribute('aria-pressed', String(on()));
  b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (on()) locks.delete(key); else locks.add(key); b.setAttribute('aria-pressed', String(on())); onChange?.(locks); });
  host.append(b); return b;
}

/** the row: Randomize, Subtle / Wild, the seed. specs() is read at the click (the current values), apply(patch, { seed, base }) is ONE undo step in the host; busy() holds a click while a rebuild runs. */
export function randomizeBar({ specs, apply, busy = () => false, colours = null, store = null, undo = null, amount: amount0 = null, locks = null } = {}) {
  if (typeof document !== 'undefined' && !document.getElementById('rz-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'rz-css', textContent: CSS }));
  const ls = { get(d) { try { const v = localStorage.getItem(store); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(v) { try { if (store) localStorage.setItem(store, JSON.stringify(v)); } catch { /* private window */ } } };
  const kept = store ? ls.get({}) : {}, S = { amount: amount0 ?? kept.amount ?? 'subtle', seed: kept.seed ?? 0, base: null, last: 0 }, L = locks ?? new Set(kept.locks ?? []);
  const el = document.createElement('div'); el.className = 'rz'; el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Randomize');
  el.innerHTML = `<button type="button" class="ui-btn is-sm rz-go" title="New random values for the knobs; pinned ones stay. Undo goes back">${DICE}Randomize</button>
    <span class="ui-tabs is-sm rz-amt" role="group" aria-label="Amount"><button type="button" data-a="subtle" title="A little around the current values">Subtle</button><button type="button" data-a="wild" title="Anywhere in each knob's range">Wild</button></span>
    <input class="rz-seed" type="number" min="1" max="9999" step="1" aria-label="Randomize seed" title="The seed of the last result: type one to repeat it" placeholder="seed" value="${S.seed || ''}">${undo ? '<button type="button" class="ui-btn is-sm is-ghost rz-un" title="Back to the values before">Undo</button>' : ''}`;
  const $ = (s) => el.querySelector(s), seedIn = $('.rz-seed');
  const keep = () => ls.set({ amount: S.amount, seed: S.seed, locks: [...L] });
  const paint = () => { for (const b of el.querySelectorAll('.rz-amt button')) b.setAttribute('aria-pressed', String(b.dataset.a === S.amount)); };
  function go(seed, { again = false } = {}) {
    if (busy()) return null; const now = performance.now(); if (now - S.last < 250) return null; S.last = now;
    const sp = specs(); if (!again || !S.base) S.base = Object.fromEntries(sp.map((s) => [s.key, s.value]));
    const base = sp.map((s) => ({ ...s, value: S.base[s.key] ?? s.value })), patch = randomPatch(base, { amount: S.amount, seed, locks: L, colours: colours?.() ?? null });
    S.seed = seed; seedIn.value = seed; keep(); apply(patch, { seed, base: S.base, amount: S.amount }); return patch;
  }
  $('.rz-go').addEventListener('click', () => go(newSeed()));
  $('.rz-amt').addEventListener('click', (e) => { const b = e.target.closest('button[data-a]'); if (b) { S.amount = b.dataset.a; paint(); keep(); } });
  seedIn.addEventListener('change', () => { const n = clamp(Math.round(+seedIn.value || 1), 1, 9999); go(n, { again: true }); });
  $('.rz-un')?.addEventListener('click', () => undo());
  paint();
  return { el, locks: L, get seed() { return S.seed; }, get amount() { return S.amount; }, set amount(a) { S.amount = a; paint(); }, run: (seed = newSeed()) => go(seed), seedTo: (n) => go(n, { again: true }), keep, pin: (host, key) => lockPin(host, key, L, keep) };
}
