// save.js: THE ONE SAVE, for every tool. No tool draws a name field, a dialog or a "saved" line of its own. keep({... }) -> Promise<result | null> the whole flow: the picture, the name filled in and selected, one line saying where it goes. Enter saves, Esc closes; nothing is written before that. the toast has Undo { anchor, own: { id, name } | null, asNew, suggest: text | () => text, words: [what may tell it apart when the name is taken] | () => words, beside: the panel the card must not cover (else the one its button is in), always: a save is one more variation), picture: () => url | Promise, of: 'library' | 'scenes', where: 'Library, Mine', compact, names: [{ id, name }] (a tool's own small list), create: async (name) => result, update: async (own) => result, undo: async (result) => void, link: (result) => { href, label } | null, place: (result) => void | null, note } result: { id, name, saved: true, undo? } or { saved: false, taken?, free?, error }; [data-save-slot] in it is the one place other modules may speak about this save (the far bakes: "Baking 3 of 12"). A 'thing-saved' event says { id, name, updated, undone, of, slot } when it opens. saveKeys({ save, saveNew }) Ctrl+S and Ctrl+Shift+S for the page; the last caller wins; returns a function that lets go
import { openLayer, closeLayer } from './layer.js'; import { say } from './say.js'; import { cleanName, takenBy, freeName } from './save-name.js'; import { WORDS } from '/sdk/src/ui/words.js';
const SAVE = () => new URLSearchParams(location.search).get('save') || '/_saves';
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CSS = `
.svc { box-sizing: border-box; width: min(440px, calc(100vw - 16px)); padding: 12px; border-radius: 14px; background: #15171b; border: 1px solid var(--ui-hair, rgba(255,255,255,.1)); box-shadow: var(--ui-shadow-pop, 0 14px 44px rgba(0,0,0,.45)); color: var(--ink, #ece8df); font: 400 13px/1.35 var(--sans, Inter, system-ui, sans-serif); display: grid; gap: 10px; animation: svcin .16s ease-out; }
.svc-t { display: flex; gap: 12px; align-items: center; min-width: 0; } .svc-p { flex: none; width: 88px; height: 66px; border-radius: 9px; background: rgba(255,255,255,.06) center / cover no-repeat; } .svc:is(.compact, .nopic) .svc-p { display: none; }
.svc-n { flex: 1; min-width: 0; display: grid; gap: 6px; } .svc-n input { box-sizing: border-box; width: 100%; height: 34px; padding: 0 10px; border-radius: 8px; border: 1px solid var(--ui-hair-2, rgba(255,255,255,.2)); background: rgba(255,255,255,.06); color: inherit; font: inherit; outline: 0; text-overflow: ellipsis; }
.svc-n input::selection { background: #8ee0cf; color: #0b0d10; } .svc-n input:focus { border-color: rgba(142,224,207,.6); box-shadow: 0 0 0 3px rgba(142,224,207,.14); } .svc-n input.is-bad { border-color: rgba(233,120,106,.7); box-shadow: 0 0 0 3px rgba(233,120,106,.14); }
.svc-w { font-size: 12px; color: var(--ink2, rgba(236,232,223,.64)); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.svc-m { font-size: 12px; color: #f0a99b; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; } .svc-m[hidden] { display: none; }
.svc-m button { appearance: none; cursor: pointer; user-select: none; font: 500 12px/1.3 var(--sans, Inter, sans-serif); color: var(--teal, #8ee0cf); background: rgba(142,224,207,.12); border: 1px solid rgba(142,224,207,.45); border-radius: 8px; padding: 4px 10px; max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
.svc-a { display: flex; justify-content: flex-end; align-items: center; gap: 8px; } .svc-a [data-up] { margin-right: auto; min-width: 0; max-width: 150px; } .svc-a [data-up] span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .svc button:focus-visible { outline: 1.5px solid var(--teal, #8ee0cf); outline-offset: 2px; }
@keyframes svcin { from { opacity: 0; transform: translateY(-3px); } } @media (prefers-reduced-motion: reduce) { .svc { animation: none; } }
#saystack .say-row.svt { flex-wrap: wrap; justify-content: center; row-gap: 8px; white-space: normal; } #saystack .svt .t { max-width: min(420px, 74vw); white-space: nowrap; } #saystack .svt em { color: var(--ink2, rgba(236,232,223,.64)); font-style: normal; } #saystack .svt[hidden], body:has(.svc) #saystack .svt { display: none; }
#saystack .svt .svt-a { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; } #saystack .svt :is(a, button) { display: inline-flex; align-items: center; height: 26px; padding: 0 10px; box-sizing: border-box; border: 1px solid rgba(255,255,255,.18); border-radius: 8px; color: inherit; text-decoration: none; font: inherit; margin: 0; cursor: pointer; user-select: none; background: none; }
#saystack .svt :is(a, button):hover { background: rgba(255,255,255,.07); } #saystack .svt :is(a, button):focus-visible { outline: 1.5px solid var(--teal, #8ee0cf); outline-offset: 2px; } #saystack .svt [data-save-slot]:empty { display: none; }
@media (max-width: 560px) { .svc { width: calc(100vw - 16px); } .svc-n input { height: 40px; font-size: 16px; } .svc .svc-a .ui-btn { flex: 1; height: 40px; } #saystack .svt :is(a, button) { height: 36px; } #saystack .svt .svt-a { flex-wrap: nowrap; } }`;
const css = () => { if (!document.getElementById('svc-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'svc-css', textContent: CSS })); };
/** every name in use; [] when nobody answers (the server says "taken" itself at the save) */
async function namesOf(of) { try { const r = await fetch(SAVE() + '/recipes/names' + (of === 'scenes' ? '?of=scenes' : ''), { cache: 'no-store', signal: AbortSignal.timeout(5000) }); return r.ok ? (await r.json()).names ?? [] : []; } catch { return []; } }

/* WHERE THE CARD GOES: beside the panel its button is in, else under or over it, wherever it covers least of what is open; never over the panel itself */
export function spotFor({ panel, w, h, W, H, boxes = [], gap = 8, edge = 8, at = panel }) {
  const cx = (x) => Math.max(edge, Math.min(W - w - edge, x)), cy = (y) => Math.max(edge, Math.min(H - h - edge, y)), hit = (x, y, b) => Math.max(0, Math.min(x + w, b.right) - Math.max(x, b.left)) * Math.max(0, Math.min(y + h, b.bottom) - Math.max(y, b.top));
  const wide = panel.right - panel.left > 420, spots = [[panel.right + gap, at.top], [panel.left - gap - w, at.top], [at.left, panel.bottom + gap], [at.right - w, panel.bottom + gap], [at.left, panel.top - gap - h]].map(([x, y]) => [cx(x), cy(y)]); if (wide) spots.unshift(...spots.splice(2, 2));   /* a bar: under its button first */
  for (const [x, y] of spots.slice()) for (const b of boxes) if (hit(x, y, b)) spots.push([x, cy(b.top - gap - h)], [x, cy(b.bottom + gap)]);   /* the same side, moved clear of a bar it would lie on (the view bar at the foot) */
  let best = null; for (const [x, y] of spots) { const c = hit(x, y, panel) * 4 + boxes.reduce((a, b) => a + hit(x, y, b), 0); if (!best || c < best.c - 1) best = { x: Math.round(x), y: Math.round(y), c }; } return best;
}
const shown = (e) => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return s.position === 'fixed' && s.visibility !== 'hidden' && +s.opacity > 0.05 && s.pointerEvents !== 'none' && r.width > 4 && r.height > 4 && r.width * r.height < innerWidth * innerHeight * 0.6 ? r : null; };
/** the open panels and bars of the page (fixed boxes), without the card and what is inside another */
const boxesOf = (el) => { const out = []; for (const e of document.querySelectorAll('body > *, body > * > *')) { if (e === el || el.contains(e) || e.id === 'saystack') continue; const r = shown(e); if (r) out.push({ e, r }); } return out; };
const panelOf = (a) => { let p = null; for (let e = a; e && e !== document.body; e = e.parentElement) { const s = getComputedStyle(e).position; if (s === 'fixed' || s === 'sticky') p = e; } return p; };

/** a drawing with nothing on it (a stage that has not drawn yet gives a clear picture); one of another address cannot be read and counts as a picture */
const blank = (im) => { try { const c = Object.assign(document.createElement('canvas'), { width: 8, height: 8 }), x = c.getContext('2d'); x.drawImage(im, 0, 0, 8, 8); return x.getImageData(0, 0, 8, 8).data.every((v, i) => i % 4 !== 3 || v < 8); } catch { return false; } };

/* instead: { label, run }: the quiet second choice at its foot */
export function saveCard({ anchor, beside = null, title = WORDS.save, name = '', words = [], instead = null, picture = null, where = '', of = 'library', names = null, compact = false, max = 80, run }) {
  css(); return new Promise((done) => {
    let list = names ?? [], typed = false, busy = false, over = false, asking = false; const first = cleanName(name);
    const el = document.createElement('form'); el.className = 'svc' + (compact ? ' compact' : ''); el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', title); el.noValidate = true;
    el.innerHTML = `<div class="svc-t"><div class="svc-p" aria-hidden="true"></div><div class="svc-n"><input type="text" maxlength="${max}" autocomplete="off" spellcheck="false" aria-label="Name" aria-describedby="svc-m"><div class="svc-w">${esc(where)}</div></div></div><div class="svc-m" id="svc-m" role="status" hidden></div><div class="svc-a">${instead ? `<button type="button" class="ui-btn is-sm is-ghost" data-up title="${esc(instead.title ?? '')}"><span>${esc(instead.label)}</span></button>` : ''}<button type="button" class="ui-btn is-sm is-ghost" data-no>Cancel</button><button type="submit" class="ui-btn is-sm is-primary">${esc(WORDS.save)}</button></div>`;
    const q = (s) => el.querySelector(s), inp = q('input'), msg = q('.svc-m'), go = q('[type=submit]'), pic = q('.svc-p'); q('.svc-w').title = where;
    const say_ = (t, free = null) => { msg.hidden = !t; msg.textContent = t ? t + ' ' : ''; if (free) { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Use “' + free + '”' }); b.onclick = () => { inp.value = free; typed = true; check(); inp.focus(); }; msg.append(b); } inp.classList.toggle('is-bad', !!t); L?.place?.(); };
    const check = () => { const n = cleanName(inp.value), by = takenBy(n, list); go.disabled = busy || asking || !n || !!by; if (by) say_('That name is taken.', freeName(n, list, null, words, max)); else say_(''); return !!n && !by; };
    const end = (r) => { if (over) return; over = true; done(r); };
    let L = null; const at = anchor?.isConnected && anchor.getBoundingClientRect().width > 0;
    L = openLayer(el, { anchor: at ? anchor : null, ...(at ? {} : { at: { clientX: innerWidth / 2 - 168, clientY: 72 } }), spot: at ? (w, h) => { const p = beside?.isConnected ? beside : panelOf(anchor) ?? anchor, b = boxesOf(el).filter((x) => x.e !== p && !p.contains(x.e) && !x.e.contains(p)).map((x) => x.r); return spotFor({ panel: p.getBoundingClientRect(), at: anchor.getBoundingClientRect(), w, h, W: innerWidth, H: innerHeight, boxes: b }); } : null, onClose: () => { if (!busy) end(null); } });   /* closed while it is saving: the save goes on, the toast says how it went */
    inp.value = names ? freeName(first.slice(0, max), list, null, words, max) : first; const pick = () => { inp.focus({ preventScroll: true }); inp.setSelectionRange(0, inp.value.length, 'backward'); inp.scrollLeft = 0; }; pick(); check(); inp.onblur = () => { inp.scrollLeft = 0; };
    inp.oninput = () => { typed = true; check(); }; q('[data-no]').onclick = () => closeLayer('code');
    el.addEventListener('keydown', (e) => e.stopPropagation()); el.addEventListener('keyup', (e) => e.stopPropagation());   /* a letter in the field is never a shortcut of the page */
    const noPic = () => { el.classList.add('nopic'); L?.place?.(); }; if (!compact) Promise.resolve().then(picture).then((u) => { if (!u) return noPic(); const im = new Image(); im.onload = () => { if (blank(im)) return noPic(); pic.style.backgroundImage = `url("${String(u).replace(/"/g, '%22')}")`; }; im.onerror = noPic; im.src = u; }).catch(noPic);   /* a save without a picture is still a save, and its card has no empty box */
    let known = !!names; const asked = names ? null : namesOf(of).then((l) => { known = true; if (over) return; list = l; if (!typed && !asking && takenBy(first, list)) { inp.value = freeName(first, list, null, words, max); if (document.activeElement === inp) pick(); } if (!busy) check(); });
    const up = q('[data-up]'); if (up) up.onclick = async () => { if (busy) return; busy = true; up.disabled = go.disabled = inp.disabled = true; let r; try { r = await instead.run(); } catch (x) { r = { saved: false, error: x?.message ?? String(x) }; } busy = false; if (r?.saved) { end({ ...r, updated: true }); L.close(); return; } up.disabled = inp.disabled = false; check(); say_(WORDS.notSaved + ': ' + (r?.error ?? 'no answer')); };
    el.onsubmit = async (e) => {
      e.preventDefault(); if (busy || asking || !check()) return;
      if (!known) { asking = true; go.disabled = inp.disabled = true; if (up) up.disabled = true; go.textContent = WORDS.checking; await asked; asking = false; if (over) return; go.textContent = WORDS.save; inp.disabled = false; if (up) up.disabled = false; if (!check()) { inp.focus(); return; } }   /* Enter before the list of names is here waits for it; Esc meanwhile saves nothing. No list at all: the server refuses a taken name itself */
      const n = cleanName(inp.value); busy = true; go.disabled = inp.disabled = true; go.textContent = WORDS.saving;
      let r; try { r = await run(n); } catch (x) { r = { saved: false, error: x?.message ?? String(x) }; }
      busy = false; if (r?.saved) { end(r); L.close(); return; }   /* answered first: closing says null */
      if (!el.isConnected) { say.set('saved', WORDS.notSaved + ': ' + (r?.error ?? 'no answer'), { err: true, ms: 9000 }); end(null); return; }
      go.textContent = WORDS.save; inp.disabled = false; go.disabled = false; if (r?.taken) { list = [...list, { id: r.by ?? '', name: n }]; check(); } else say_(WORDS.notSaved + ': ' + (r?.error ?? 'no answer')); inp.focus();
    };
  });
}

let row = null, timer = 0;
export function savedToast({ id = null, name = '', updated = false, where = '', undo = null, link = null, place = null, note = '', of = 'library', ms = 9000, undone = false } = {}) {
  css(); row?.remove(); clearTimeout(timer); const el = row = document.createElement('div'); el.className = 'say-row svt'; el.setAttribute('role', 'status');
  el.innerHTML = `<i></i><span class="t" title="${esc(name)}">${undone ? 'Undone' : esc(WORDS.saved)}: ${esc(name)}</span>${where && !updated || note ? `<em>${esc(note || where)}</em>` : ''}<span data-save-slot></span><span class="svt-a"></span>`;
  const acts = el.querySelector('.svt-a'), close = () => { clearTimeout(timer); if (row === el) { row = null; say.clear('saved'); } el.remove(); }, btn = (label, fn) => { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: label }); b.onclick = fn; acts.append(b); return b; };
  if (undo) btn(WORDS.undo, async (e) => { e.currentTarget.disabled = true; let r; try { r = await undo(); } catch (x) { r = { saved: false, error: x?.message }; } close(); if (r?.saved === false) say.set('saved', 'Not undone: ' + (r.error ?? 'no answer'), { err: true, ms: 7000 }); else savedToast({ id, name, of, note: 'As it was before', ms: 5000, undone: true }); });
  if (place) btn('Place in scene', () => { close(); place(); });
  if (link) acts.append(Object.assign(document.createElement('a'), { href: link.href, textContent: link.label ?? 'Show in Library', target: '_blank', rel: 'noopener' }));
  if (!acts.children.length) acts.remove(); say.adopt('saved', el, 30);
  const later = () => { clearTimeout(timer); timer = setTimeout(close, ms); }; el.onpointerenter = () => clearTimeout(timer); el.onpointerleave = later; el.addEventListener('focusin', () => clearTimeout(timer)); el.addEventListener('focusout', later); later();
  const slot = el.querySelector('[data-save-slot]'); dispatchEvent(new CustomEvent('thing-saved', { detail: { id, name, updated, undone, of, slot } })); return { el, close, slot };
}

let RUN = null;
/** one save at a time: a second press while the first is open or on its way does nothing */
export function keep(o) { if (RUN) return RUN; RUN = flow(o).finally(() => { RUN = null; }); return RUN; }
async function flow({ anchor = null, beside = null, words = [], always = false, own = null, asNew = false, suggest = '', picture = null, of = 'library', where = 'Library, Mine', compact = false, max = 80, names = null, create, update, undo = null, link = null, place = null, note = '' }) {
  let r; let over = !asNew && !always && own && update;
  if (over) { try { r = await update(own); } catch (e) { r = { saved: false, error: e?.message ?? String(e) }; } if (!r?.saved) { say.set('saved', WORDS.notSaved + ': ' + (r?.error ?? 'no answer'), { err: true, ms: 9000 }); return r ?? null; } r = { name: own.name, id: own.id, ...r, updated: true }; }
  else r = await saveCard({ anchor, title: asNew ? WORDS.saveNew : WORDS.save, name: typeof suggest === 'function' ? await suggest() : suggest, words: typeof words === 'function' ? await words() : words, beside, picture, where, of, names, compact, max, run: create,
    instead: always && own && update ? { label: 'Update this one', title: 'Writes over ' + own.name + ', with Undo', run: async () => { const u = await update(own); return u?.saved ? { name: own.name, id: own.id, ...u } : u; } } : null });
  if (!r) return null; if (r.updated) over = true;
  savedToast({ id: r.id, name: r.name, updated: !!over, of, where, note: [r.note ?? note, r.noPicture ? (r.keptPicture ? 'Its picture is the one from before' : 'Saved without a picture') : ''].filter(Boolean).join(' · '), undo: over && undo && r.undo !== undefined ? () => undo(r) : null, link: link?.(r) ?? null, place: place && r.id ? () => place(r) : null }); return r;
}
/** A SMALL THING (a view, a grade, a brush, a look of the land, camera effects): the same card without a picture. Its names are its own list, so nothing of the same name is ever written over by accident.
 *  { anchor, where, list: [{ id, name }], suggest, words, max, send: async (name, how: { fresh: true } | { update: id }, both go to the route as they are) => { id, name }, own: { id, name } | null, back: async () => {} }   own and back: the quiet "Update this one", and what puts it back */
export function saveSmall({ anchor, where, list = [], suggest, words = [], max = 40, send, own = null, back = null, link = null }) {
  const one = async (n, how) => { try { const j = await send(n, how); if (!j) throw new Error('no answer'); return { id: j.id ?? null, name: j.name ?? n, note: j.note, noPicture: j.noPicture, keptPicture: j.keptPicture, saved: true }; } catch (e) { return { saved: false, error: e?.message ?? String(e) }; } };
  return keep({ anchor, compact: true, always: true, where, names: list, suggest, words, max, link, own: back ? own : null, create: (n) => one(n, { fresh: true }), update: async (o) => ({ ...(await one(o.name, { update: o.id })), undo: true }), undo: async () => { try { await back(); return { saved: true }; } catch (e) { return { saved: false, error: e?.message ?? String(e) }; } } });
}
/** what a save to the Library answers with: the way to it */
export const libraryLink = (r) => (r?.id ? { href: '/#yours', label: 'Show with yours' } : null);
/** POST one save to the server; a refusal comes back as { saved: false, error, taken, free }, never thrown */
export async function post(path, body, base = SAVE()) { let r; try { r = await fetch(base + path, { method: 'POST', body: JSON.stringify(body) }); } catch { return { saved: false, away: true, error: 'the app server does not answer' }; } if (r.status >= 502 && r.status <= 504) return { saved: false, away: true, error: 'the app server does not answer' }; const t = await r.text().catch(() => ''); let j = null; try { j = JSON.parse(t); } catch { /* a plain line */ } if (!r.ok) return { saved: false, error: j?.error === 'not found' ? 'the app server needs a restart' : j?.error ?? (t && t.length < 200 && !t.includes('<') ? t : 'error ' + r.status) }; if (j?.adding && j.id) import('./add-follow.js').then((m) => m.followAdd({ id: j.id, name: j.name, base })).catch((e) => console.warn('[add]', e?.message ?? e)); return j ?? { saved: false, error: 'no answer' }; }
export const unsave = (r, base) => post('/recipes/unsave', { undo: r.undo }, base);

let KEYS = null, wired = false;
export function saveKeys(k) {
  KEYS = k; if (!wired) { wired = true; addEventListener('keydown', (e) => { if (!KEYS || !(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== 's') return; e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat || document.querySelector('.svc')) return; (e.shiftKey ? KEYS.saveNew ?? KEYS.save : KEYS.save)?.(); }, true); }
  return () => { if (KEYS === k) KEYS = null; };
}
