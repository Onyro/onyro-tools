// the bottom bar no longer grows and shrinks. The tab is ONE fixed 28 px control: a turning ring while anything is busy, a still mark when settled, a red mark when a warning waits; a click opens a small panel (app/layer.js: Esc and a click outside close it) listing what is happening now (names, n of N), the warnings with their action, and the recent notes. The registry is this model: say.begin(id, name, { n, sub }) / say.progress(id, done, of, sub) / say.end(id, doneNote) are the producers' three calls (say.set / clear remain). say.section(id, fn) adds a block of html to the panel. say.js. THE ONE PLACE EVERY STATUS MESSAGE SPEAKS FROM. Only what is not a one-liner (the job card, the GPU-reset chip, the paint hint, the Bloom wait, the erode pill) still flows in #saystack above the bar, and only while shown; a page with no bottom bar keeps the whole stack. say.set(id, text, { sub, live, n: { done, of }, err, ms, action: { label, fn } }) one row per id (a later set with the same id replaces it); ms: it fades after that long (0 = stays) warn: true = a calm amber line that stays until cleared (the server cannot be reached, not saved): it wins over live steps, an error wins over it say.clear(id) say.adopt(id, element) an element another module owns (the loading chip, the Bloom wait, the paint hint) moves into the stack and flows there say.log [{ t, id, text }] every message in order with its time (ms since the page began), for the page check No percentages: The model has no DOM, so a Node test runs it.
export function createModel({ now = () => (globalThis.performance?.now?.() ?? Date.now()), timers = { set: (f, ms) => setTimeout(f, ms), clear: (t) => clearTimeout(t) } } = {}) {
  const rows = new Map(), subs = new Set(), log = []; let seq = 0;
  const emit = () => { for (const f of subs) f(); };
  const api = {
    rows, log,
    set(id, text, o = {}) {
      if (!text) return api.clear(id);
      const prev = rows.get(id); if (prev?.timer) timers.clear(prev.timer);
      const row = { id, text: String(text), sub: o.sub ?? '', err: !!o.err, warn: !!o.warn, live: !!o.live, n: o.n ?? null, action: o.action ?? null, el: null, order: o.order ?? prev?.order ?? ++seq, timer: 0 };
      if (o.ms > 0) row.timer = timers.set(() => api.clear(id), o.ms);
      rows.set(id, row); if (!prev || prev.text !== row.text) { log.push({ t: Math.round(now()), at: Date.now(), id, text: row.text, err: row.err, live: row.live }); if (log.length > 300) log.splice(0, 100); }
      emit(); return row;
    },
    begin(id, name, o = {}) { return api.set(id, name, { ...o, live: true, ms: 0 }); },
    progress(id, done, of, sub) { const r = rows.get(id); if (!r) return null; return api.set(id, r.text, { live: true, ms: 0, err: r.err, action: r.action, order: r.order, sub: sub ?? r.sub, n: of > 0 ? { done, of } : null }); },
    end(id, note, o = {}) { const had = api.clear(id); if (note) api.set(id + '.done', note, { ms: 4000, ...o }); return had; },
    clear(id) { const r = rows.get(id); if (!r) return false; if (r.timer) timers.clear(r.timer); rows.delete(id); emit(); return true; },
    adopt(id, el, order, liveFn = null) { const r = { id, text: '', sub: '', err: false, live: false, n: null, action: null, el, liveFn, order: order ?? ++seq, timer: 0 }; rows.set(id, r); emit(); return r; },
    list() { return [...rows.values()].sort((a, b) => a.order - b.order); },
    get live() { return [...rows.values()].some((r) => r.live || (r.liveFn && r.liveFn(r.el))); },
    get hasWarn() { return [...rows.values()].some((r) => r.warn); },
    get hasErr() { return [...rows.values()].some((r) => r.err); },
    subscribe(f) { subs.add(f); return () => subs.delete(f); },
  };
  return api;
}

export const CSS = `
#saystack { position: fixed; left: 50%; bottom: 76px; z-index: 9; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; gap: 6px; max-width: calc(100vw - 32px); pointer-events: none; }
#saystack.empty, #saystack .say-move[hidden] { display: none; }
#saystack > * { pointer-events: auto; }
#saystack .say-move { position: relative; width: 120px; height: 2px; border-radius: 2px; overflow: hidden; background: rgba(255,255,255,.08); pointer-events: none; }
#saystack .say-move::after { content: ""; position: absolute; inset: 0 auto 0 0; width: 38%; border-radius: 2px; background: var(--teal, #8ee0cf); animation: saymv 1.5s ease-in-out infinite; }
@keyframes saymv { 0% { transform: translateX(-100%); } 100% { transform: translateX(300%); } }
#saystack .say-row { display: flex; align-items: center; gap: 10px; padding: 9px 15px 9px 13px; border-radius: 12px; border: 1px solid var(--hair, rgba(255,255,255,.09)); background: var(--glass, rgba(13,14,17,.66)); backdrop-filter: blur(14px) saturate(1.1); -webkit-backdrop-filter: blur(14px) saturate(1.1); color: var(--ink, #ece8df); font: 500 12px/1.3 var(--sans, Inter, system-ui, sans-serif); white-space: nowrap; max-width: 100%; animation: sayin .3s var(--ease, ease) both; }
#saystack .say-row i { flex: none; width: 6px; height: 6px; border-radius: 50%; background: var(--teal, #8ee0cf); box-shadow: 0 0 8px rgba(142,224,207,.6); }
#saystack .say-row.live i { background: var(--amber, #e9b36a); box-shadow: none; animation: saydot 1.6s ease-in-out infinite; }
#saystack .say-row.warn { border-color: rgba(233,179,106,.45); } #saystack .say-row.warn i { background: var(--amber, #e9b36a); box-shadow: none; }
#saystack .say-row.err { border-color: rgba(233,120,106,.5); } #saystack .say-row.err i { background: #e9786a; box-shadow: 0 0 8px rgba(233,120,106,.6); }
#saystack .say-row .t { overflow: hidden; text-overflow: ellipsis; } #saystack .say-row em { font-style: normal; color: var(--ink3, rgba(236,232,223,.5)); } #saystack .say-row .n { font-variant-numeric: tabular-nums; color: var(--ink2, rgba(236,232,223,.64)); }
#saystack .say-row button { cursor: pointer; font: inherit; color: inherit; background: none; border: 1px solid currentColor; border-radius: 8px; padding: 2px 10px; user-select: none; }
#saystack .say-row.out { opacity: 0; transition: opacity .25s; }
@keyframes sayin { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } } @keyframes saydot { 50% { opacity: .35; } }
@media (prefers-reduced-motion: reduce) { #saystack .say-row, #saystack .say-move::after, #saystack .say-row.live i { animation: none; } }
/* the modules that own their own element speak from the stack: they flow, they do not float (the loading chip, the Bloom wait, the paint hint) */
#saystack > .ldchip { position: static; transform: none; height: auto; padding: 9px 15px 9px 13px; border-radius: 12px; border: 1px solid var(--hair, rgba(255,255,255,.09)); background: var(--glass, rgba(13,14,17,.66)); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); max-width: 100%; color: var(--ink, #ece8df); }
#saystack > .ldchip.done { display: none; }
#saystack > #blm-wait { position: static; transform: none; left: auto; bottom: auto; z-index: auto; display: none; opacity: 1; padding: 9px 15px 9px 13px; border-radius: 12px; } #saystack > #blm-wait.on { display: block; }
#saystack > #phint { position: static; transform: none; left: auto; bottom: auto; z-index: auto; display: none; opacity: 1; max-width: 100%; overflow: hidden; } #saystack > #phint.on { display: flex; }
body.adding #saystack { bottom: calc(var(--addh, 60px) + 88px); } body.arranging #saystack { bottom: calc(var(--arrh, 300px) + 88px); } body.varying #saystack { bottom: calc(var(--varh, 300px) + 88px); }
body.clean #saystack > #phint { display: none; }
#saystack > #job { position: static; transform: none; left: auto; top: auto; z-index: auto; width: min(560px, calc(100vw - 32px)); display: none; opacity: 1; } #saystack > #job.on { display: block; }
#saystack > .eapill { position: static; transform: none; left: auto; bottom: auto; z-index: auto; display: none; opacity: 1; } #saystack > .eapill.on { display: flex; }
#saystack > #gpuchip { position: static; transform: none; left: auto; bottom: auto; z-index: auto; }
/* the control in the bottom bar, before the Shaded control (#cam .cend): ONE fixed 28 px button, never grows . A ring turns while anything is busy, a still dot when settled, red when a warning waits */
#cam .saybar { position: relative; flex: none; width: 28px; height: 28px; padding: 0; margin: 0; border: 0; border-radius: 8px; background: none; cursor: pointer; user-select: none; -webkit-user-select: none; color: var(--ink2, rgba(236,232,223,.64)); }
#cam .saybar:hover { background: rgba(255,255,255,.06); } #cam .saybar:focus-visible { outline: 1.5px solid var(--teal, #8ee0cf); outline-offset: 1px; }
#cam .saybar::before { content: ""; position: absolute; inset: 7px; border-radius: 50%; border: 1.5px solid rgba(255,255,255,.16); box-sizing: border-box; }
#cam .saybar::after { content: ""; position: absolute; left: 12px; top: 12px; width: 4px; height: 4px; border-radius: 50%; background: var(--teal, #8ee0cf); opacity: .8; transition: opacity .3s; }
#cam .saybar.live::before { border-top-color: var(--amber, #e9b36a); animation: sayspin .9s linear infinite; } #cam .saybar.live::after { opacity: 0; }
#cam .saybar.warn::before { border-color: var(--amber, #e9b36a); } #cam .saybar.warn::after { background: var(--amber, #e9b36a); opacity: 1; }
#cam .saybar.err::before { border-color: #e9786a; } #cam .saybar.err::after { background: #e9786a; opacity: 1; }
#cam .saybar > i { position: absolute; right: 4px; top: 4px; width: 5px; height: 5px; border-radius: 50%; background: var(--teal, #8ee0cf); display: none; } #cam .saybar.new > i { display: block; }
@keyframes sayspin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { #cam .saybar.live::before { animation: none; border-color: var(--amber, #e9b36a); } }
/* the panel (opened through layer.js, so it sits on the pop layer and closes on Esc or an outside click) */
.saypop { width: 320px; max-width: calc(100vw - 16px); max-height: min(60vh, 480px); overflow: auto; padding: 8px; border-radius: 12px; border: 1px solid var(--hair, rgba(255,255,255,.09)); background: var(--ui-panel-strong, rgba(13,14,17,.78)); backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px); color: var(--ink, #ece8df); font: 400 13px/1.4 var(--sans, Inter, system-ui, sans-serif); box-shadow: 0 10px 30px rgba(0,0,0,.35); }
.saypop .sp-b + .sp-b { margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--hair, rgba(255,255,255,.09)); }
.saypop .sp-h { font-weight: 500; color: var(--ink2, rgba(236,232,223,.64)); font-size: 12px; margin-bottom: 2px; }
.saypop .sp-r { display: flex; align-items: center; gap: 8px; min-height: 24px; padding: 2px 0; } .saypop .sp-r > b { flex: 1 1 auto; min-width: 0; font-weight: 400; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.saypop .sp-r i { flex: none; width: 6px; height: 6px; border-radius: 50%; background: var(--teal, #8ee0cf); } .saypop .sp-r.live i { background: var(--amber, #e9b36a); animation: saydot 1.6s ease-in-out infinite; } .saypop .sp-r.err i { background: #e9786a; } .saypop .sp-r.warn i { background: var(--amber, #e9b36a); } .saypop .sp-r.warn > b { white-space: normal; } .saypop .sp-r.err > b { color: #e9786a; white-space: normal; }
.saypop .sp-n { flex: none; font-size: 12px; color: var(--ink2, rgba(236,232,223,.64)); font-variant-numeric: tabular-nums; } .saypop .sp-t { flex: none; font-size: 11px; color: var(--ink3, rgba(236,232,223,.38)); font-variant-numeric: tabular-nums; }
.saypop .sp-s { padding: 0 0 2px 14px; font-size: 12px; color: var(--ink3, rgba(236,232,223,.5)); }
.saypop .sp-r button { flex: none; cursor: pointer; user-select: none; font: inherit; font-size: 12px; color: inherit; background: none; border: 1px solid currentColor; border-radius: 8px; padding: 2px 10px; }
.saypop .sp-ok { color: var(--ink2, rgba(236,232,223,.64)); }
@media (prefers-reduced-motion: reduce) { .saypop .sp-r.live i { animation: none; } }
`;

let model = null, host = null, bar = null, tab = null, tabWatch = null, panel = null, panelTimer = 0, unreadTimer = 0; const sections = new Map(), noted = new Set();
/** the control's place: right before the Shaded control, inside the bottom bar (made once the bar exists) */
function slot() {
  if (typeof document === 'undefined') return null;
  if (tab?.isConnected) return tab;
  const end = document.querySelector('#cam .cend'); if (!end) return null;
  tab = document.createElement('button'); tab.type = 'button'; tab.className = 'saybar'; tab.id = 'saybar'; tab.setAttribute('aria-haspopup', 'dialog'); tab.setAttribute('aria-expanded', 'false'); tab.title = 'Nothing is loading'; tab.setAttribute('aria-label', 'Nothing is loading');
  tab.innerHTML = '<i></i>'; tab.addEventListener('click', togglePanel);
  end.prepend(tab); return tab;
}
/** the bottom bar is built after the page starts: the control is made the moment it appears */
function watchBar() { if (tabWatch || typeof MutationObserver === 'undefined') return; tabWatch = new MutationObserver(() => { if (document.querySelector('#cam .cend')) { tabWatch.disconnect(); paint(); } }); tabWatch.observe(document.body, { childList: true, subtree: true }); }
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ago = (at) => { const n = Math.round((Date.now() - at) / 1000); return n < 5 ? 'now' : n < 90 ? n + ' s ago' : n < 5400 ? Math.round(n / 60) + ' min ago' : Math.round(n / 3600) + ' h ago'; };
/** what the panel lists: the live work (rows and the loading chip), the warnings, the recent notes, and each registered section */
function chipText(r) { return (r.el.querySelector?.('span')?.textContent || r.el.textContent || 'Loading').trim(); }
function panelHtml() {
  const all = model.list(), chipR = all.filter((r) => r.el && r.el.classList.contains('ldchip') && !r.el.classList.contains('done')), rows = all.filter((r) => !r.el);
  const live = rows.filter((r) => r.live && !r.err && !r.warn), warn = rows.filter((r) => r.err || r.warn), notes = rows.filter((r) => !r.live && !r.err && !r.warn), blocks = [];
  const row = (r, cls) => `<div class="sp-r ${cls}"><i></i><b title="${esc(r.text)}">${esc(r.text)}</b>${r.n && r.n.of > 0 ? `<span class="sp-n">${r.n.done} of ${r.n.of}</span>` : ''}${r.action ? `<button type="button" data-say-act="${esc(r.id)}">${esc(r.action.label)}</button>` : ''}</div>${r.sub ? `<div class="sp-s">${esc(r.sub)}</div>` : ''}`;
  if (warn.length) blocks.push(`<div class="sp-b"><div class="sp-h">Needs a look</div>${warn.map((r) => row(r, r.err ? 'err' : 'warn')).join('')}</div>`);
  const secs = chipR.length ? [...sections.values()].map((f) => { try { return f() || ''; } catch (e) { return ''; } }).join('') : '';
  if (live.length || chipR.length) blocks.push(`<div class="sp-b"><div class="sp-h">Happening now</div>${live.map((r) => row(r, 'live')).join('')}${secs ? '' : chipR.map((r) => `<div class="sp-r live"><i></i><b>${esc(chipText(r))}</b></div>`).join('')}${secs}</div>`);
  if (notes.length) blocks.push(`<div class="sp-b"><div class="sp-h">Notes</div>${notes.map((r) => row(r, '')).join('')}</div>`);
  const shown = new Set(rows.map((r) => r.id + '|' + r.text)), rec = model.log.slice(-12).reverse().filter((l) => !l.live && !shown.has(l.id + '|' + l.text)).slice(0, 5);
  if (rec.length) blocks.push(`<div class="sp-b"><div class="sp-h">Recent</div>${rec.map((l) => `<div class="sp-r${l.err ? ' err' : ''}"><i></i><b title="${esc(l.text)}">${esc(l.text)}</b><span class="sp-t">${ago(l.at)}</span></div>`).join('')}</div>`);
  const calm = '<div class="sp-r sp-ok"><i></i><b>All settled. Nothing is loading.</b></div>';
  return blocks.length ? (live.length || chipR.length || warn.length ? '' : calm) + blocks.join('') : calm;
}
function fillPanel() { if (!panel) return; const h = panelHtml(); if (h !== panel.el.__h) { panel.el.__h = h; panel.el.innerHTML = h; } }
function togglePanel() {
  if (panel) { panel.close(); return; }
  const t = slot(); if (!t || !model) return;
  import('./layer.js').then(({ openLayer }) => {
    const el = document.createElement('div'); el.className = 'saypop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'What is happening');
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-say-act]'); if (!b) return; const r = model.rows.get(b.dataset.sayAct); if (r?.action) { model.clear(r.id); r.action.fn(); } });
    el.innerHTML = el.__h = panelHtml();
    const barTop = (t.closest('#cam') ?? t).getBoundingClientRect().top, stackOn = host && !host.classList.contains('empty') && host.getBoundingClientRect().height > 2, ref = Math.min(barTop, stackOn ? host.getBoundingClientRect().top : barTop);   /* the panel ends 8 px above the bar, and above the messages that still flow in the stack (job card, GPU chip): it never covers either */
    const L = openLayer(el, { anchor: t, align: 'end', gap: Math.max(6, Math.round(t.getBoundingClientRect().top - ref + 8)), onClose: () => { clearInterval(panelTimer); panel = null; } });
    panel = { el, close: L.close }; t.classList.remove('new'); clearTimeout(unreadTimer); panelTimer = setInterval(() => { if (!document.hidden) fillPanel(); }, 500);
  }).catch((e) => console.warn('status panel', e?.message ?? e));
}
/** the control: three states and a dot for something new. Its size never changes */
function paintControl(t, items) {
  const text = items.filter((r) => !r.el), chip = items.find((r) => r.el);
  if (chip && chip.el.parentNode) chip.el.remove();
  const chipOn = !!chip && !chip.el.classList.contains('done'), err = text.some((r) => r.err), warn = !err && text.some((r) => r.warn), live = text.some((r) => r.live && !r.warn) || chipOn;
  t.classList.toggle('live', live && !err && !warn); t.classList.toggle('err', err); t.classList.toggle('warn', warn);
  for (const r of text) if (!r.live && !r.err) { const k = r.id + '|' + r.text; if (!noted.has(k)) { noted.add(k); if (noted.size > 200) noted.clear(); if (!panel) { t.classList.add('new'); clearTimeout(unreadTimer); unreadTimer = setTimeout(() => t.classList.remove('new'), 30000); } } }
  const label = err || warn ? 'Needs a look: ' + text.find((r) => r.err || r.warn).text : live ? (chipOn ? chipText(chip) : text.find((r) => r.live).text) : 'Nothing is loading';
  if (t.getAttribute('aria-label') !== label) { t.setAttribute('aria-label', label); t.title = label; }
  fillPanel();
}
function paint() {
  if (!host || !model) return;
  const all = model.list(), t = slot(), toTab = (r) => !!t && (!r.el || r.el.classList.contains('ldchip')), list = all.filter((r) => !toTab(r)), want = new Set(list.map((r) => r.id));
  if (t) paintControl(t, all.filter(toTab)); else if (/\/build\.html$/.test(location.pathname) && new URLSearchParams(location.search).get('clean') !== '1') watchBar();
  for (const el of [...host.children]) if (el !== bar && el.dataset.sayId && !want.has(el.dataset.sayId)) { if (el.classList.contains('say-row') && !el.classList.contains('out')) { el.classList.add('out'); setTimeout(() => el.remove(), 260); } else if (!el.classList.contains('say-row')) el.remove(); }
  let prev = bar;
  for (const r of list) {
    let el = r.el;
    if (!el) {
      el = [...host.children].find((c) => c.dataset.sayId === r.id && !c.classList.contains('out'));
      if (!el) { el = document.createElement('div'); el.className = 'say-row'; el.dataset.sayId = r.id; el.innerHTML = '<i></i><span class="t"></span>'; }
      el.classList.toggle('live', r.live); el.classList.toggle('err', r.err); el.classList.toggle('warn', r.warn && !r.err); el.setAttribute('role', r.err ? 'alert' : 'status');
      el.querySelector('.t').textContent = r.text;
      let sub = el.querySelector('em'); if (r.sub) { if (!sub) { sub = document.createElement('em'); el.insertBefore(sub, el.querySelector('button')); } sub.textContent = r.sub; } else sub?.remove();
      let n = el.querySelector('.n'); const nt = r.n && r.n.of > 0 ? `${r.n.done} of ${r.n.of}` : ''; if (nt) { if (!n) { n = document.createElement('span'); n.className = 'n'; el.querySelector('.t').after(n); } n.textContent = nt; } else n?.remove();
      let b = el.querySelector('button'); if (r.action) { if (!b) { b = document.createElement('button'); b.type = 'button'; el.append(b); } b.textContent = r.action.label; b.onclick = () => { model.clear(r.id); r.action.fn(); }; } else b?.remove();
    } else { el.dataset.sayId = r.id; }
    if (el.parentNode !== host) host.append(el);
    if (prev.nextSibling !== el) prev.after(el);
    prev = el;
  }
  bar.hidden = t ? true : !model.live; host.classList.toggle('empty', !list.length); host.classList.toggle('has-err', model.hasErr);
}
/** the one stack of the page, made on first use */
export function mount() {
  if (host || typeof document === 'undefined') return host;
  if (!document.getElementById('saycss')) { const s = document.createElement('style'); s.id = 'saycss'; s.textContent = CSS; document.head.append(s); }
  model ??= createModel();
  host = document.createElement('div'); host.id = 'saystack'; host.setAttribute('aria-live', 'polite');
  bar = document.createElement('div'); bar.className = 'say-move'; bar.hidden = true; bar.setAttribute('aria-hidden', 'true'); host.append(bar);
  document.body.append(host); model.subscribe(paint); paint(); return host;
}
const lazy = (f) => (...a) => { model ??= createModel(); mount(); return f(...a); };
/** the page's stack: say.set / say.clear / say.adopt / say.log */
export const say = {
  set: lazy((id, text, o) => model.set(id, text, o)),
  clear: lazy((id) => model.clear(id)),
  adopt: lazy((id, el, order, liveFn) => { const r = model.adopt(id, el, order, liveFn); if (typeof MutationObserver !== 'undefined') new MutationObserver(() => paint()).observe(el, { attributes: true, attributeFilter: ['class', 'hidden'] }); return r; }),
  section(id, f) { sections.set(id, f); return () => sections.delete(id); },
  begin: lazy((id, name, o) => model.begin(id, name, o)),
  progress: lazy((id, d, of, sub) => model.progress(id, d, of, sub)),
  end: lazy((id, note, o) => model.end(id, note, o)),
  get log() { model ??= createModel(); return model.log; },
  get host() { return mount(); },
  get model() { model ??= createModel(); return model; },
};
try { globalThis.__say = say; } catch (e) { /* no global */ }
