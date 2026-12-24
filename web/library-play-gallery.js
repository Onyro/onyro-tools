// library-play-gallery.js: THE GALLERY OF A PLAYGROUND SECTION. DOM only: a calm drawer along the bottom, between the panel and the tools column: the section's types as tabs (counts), a menu per facet that holds only what the tab holds, a search that understands plain words (sdk/src/recipes/section-catalog.js), and the things as pictures of one size and framing (a drawn poster where no picture exists yet). mountGallery({ data: { types, entries }, facets: [{ key, label, list: [{ id, name }], all, width }], title, placeholder, hint (the search's tooltip), key, poster(entry), line(entry), current, type, onPick(entry), open }) -> { el, tab, set(id), add(entry), toggle(open?), get open, filter, dispose() } tab: its switch, which the stage puts in the view strip; a type's tab: its short name on the tab; key: where this browser keeps the open tab; line: the small words under a card's name
import { dropdown } from './app/pick.js';
import { searchEntries, filterEntries, countsBy } from '/sdk/src/recipes/section-catalog.js';

const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const store = (KEY) => ({ get(d) { try { return { ...d, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return d; } }, set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* private mode */ } } });
export const GALLERY_CSS = `
body.lplay { --bg-h: min(276px, 44vh); }
.bgal { position: fixed; left: var(--lp-l); right: calc(var(--lp-r) + var(--lp-col) + 14px); bottom: calc(22px + var(--lp-view)); height: var(--bg-h); z-index: 6; display: flex; flex-direction: column; box-sizing: border-box;
  background: var(--glass2, rgba(13,14,17,.82)); backdrop-filter: blur(18px) saturate(1.25); -webkit-backdrop-filter: blur(18px) saturate(1.25); border: 1px solid var(--hair, rgba(255,255,255,.09)); border-radius: 14px; box-shadow: 0 10px 40px rgba(0,0,0,.28);
  font: 400 12px/1.4 var(--sans, Inter, system-ui, sans-serif); color: var(--ink, #ece8df); transition: transform .34s cubic-bezier(.2,.7,.2,1), opacity .3s ease; }
.bgal[data-open="false"] { transform: translateY(24px); opacity: 0; pointer-events: none; visibility: hidden; transition: transform .34s cubic-bezier(.2,.7,.2,1), opacity .3s ease, visibility 0s .34s; }
body.lplay:has(.bgal[data-open="true"]) #saystack { bottom: calc(30px + var(--lp-view) + var(--bg-h)); }
.bgal-head { padding: 10px 12px 6px; display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; }
.bgal-hide { appearance: none; border: 0; background: none; color: var(--ink2, rgba(236,232,223,.64)); font: inherit; font-size: 12px; cursor: pointer; padding: 2px 6px; border-radius: 6px; margin-left: auto; } .bgal-hide:hover { color: var(--ink, #ece8df); }
.bgal input[type=search] { flex: 1 1 180px; max-width: 280px; min-width: 140px; box-sizing: border-box; background: rgba(255,255,255,.06); border: 1px solid var(--hair, rgba(255,255,255,.09)); border-radius: 8px; color: inherit; font: inherit; padding: 5px 9px; outline: none; }
.bgal input[type=search]:focus-visible { border-color: rgba(142,224,207,.5); }
.bgal-head .ui-select { flex: none; min-width: 0; } .bgal-tabs { flex: 1 1 100%; display: flex; flex-wrap: wrap; gap: 4px; } .bgal-tabs button { appearance: none; border: 0; border-radius: 999px; padding: 3px 9px; background: rgba(255,255,255,.06); color: var(--ink2, rgba(236,232,223,.7)); font: inherit; font-size: 12px; cursor: pointer; white-space: nowrap; }
.bgal-tabs button i { font-style: normal; color: var(--ink3, rgba(236,232,223,.45)); margin-left: 4px; }
.bgal-tabs button:hover { background: rgba(255,255,255,.1); color: var(--ink, #ece8df); } .bgal-tabs button[aria-pressed="true"] { background: rgba(142,224,207,.16); color: var(--ink, #ece8df); box-shadow: inset 0 0 0 1px rgba(142,224,207,.45); }
.bgal-tabs button:focus-visible, .bgal-card:focus-visible { outline: 1.5px solid var(--teal, #8ee0cf); outline-offset: 2px; }
.bgal-grid { flex: 1 0 168px; min-height: 0; overflow-x: auto; overflow-y: hidden; scrollbar-width: thin; padding: 4px 12px 10px; display: grid; grid-auto-flow: column; grid-auto-columns: 136px; gap: 10px; align-items: start; overscroll-behavior: contain; }
.bgal-card { appearance: none; border: 0; padding: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; display: grid; gap: 3px; border-radius: 10px; width: 136px; }
.bgal-card .ph { aspect-ratio: 4 / 3; border-radius: 9px; overflow: hidden; background: #24272c; box-shadow: inset 0 0 0 1px rgba(255,255,255,.06); transition: box-shadow .2s ease, transform .2s ease; }
.bgal-card .ph img, .bgal-card .ph svg { width: 100%; height: 100%; object-fit: cover; display: block; }
.bgal-card:hover .ph { transform: translateY(-1px); box-shadow: inset 0 0 0 1px rgba(255,255,255,.18); } .bgal-card[aria-current="true"] .ph { box-shadow: inset 0 0 0 2px rgba(142,224,207,.8); }
.bgal-card b { font-weight: 400; font-size: 12px; line-height: 1.3; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.bgal-card span:not(.ph) { color: var(--ink3, rgba(236,232,223,.45)); font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.bgal-none { color: var(--ink3, rgba(236,232,223,.45)); padding: 18px 4px; white-space: nowrap; }
@media (max-width: 1279px) { .bgal { right: var(--lp-r); } body.lplay:has(.bgal[data-open="true"]) { --lp-foot: calc(30px + var(--lp-view) + var(--bg-h)); } }
@media (max-width: 720px) {
  .bgal { bottom: 14px; height: 34vh; } body.lplay:has(.bgal[data-open="true"]) { --lp-foot: calc(var(--lp-low) + var(--lp-view) + 6px); } body.lplay:has(.bgal[data-open="true"]) .pg { display: none; }
  body.lplay:has(.bgal[data-open="true"]) #saystack { bottom: calc(var(--lp-foot) + 8px); } body.lplay:has(.bgal) #lpview { flex-wrap: wrap; }
  .bgal-tabs { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; }
}
`;

export function mountGallery({ data, current = null, type = null, onPick = () => {}, open = null, title = 'Gallery', placeholder = 'Search', hint = '', key = 'gl.gallery', facets = [], poster = () => '' }) {
  const FK = facets.map((f) => f.key), KEYS = ['type', ...FK], ls = store(key);
  if (!document.getElementById('bgal-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'bgal-css', textContent: GALLERY_CSS }));
  let entries = [...(data?.entries ?? [])]; const types = data?.types ?? [];
  const st = ls.get({ type: types[0]?.id ?? null, ...Object.fromEntries(FK.map((k) => [k, null])), open: true }); if (type) st.type = type; if (open != null) st.open = open; st.q = '';
  const el = Object.assign(document.createElement('aside'), { className: 'bgal' }); el.setAttribute('aria-label', title); el.dataset.open = String(!!st.open);
  el.innerHTML = `<div class="bgal-head">
    <input type="search" placeholder="${esc(placeholder)}" title="${esc(hint)}" aria-label="Search the ${esc(title.toLowerCase())}"><button type="button" class="bgal-hide" title="Tuck the gallery away">Hide</button>
    <div class="bgal-tabs" role="group" aria-label="Type"></div></div>
    <div class="bgal-grid" role="list"></div>`;
  const tab = Object.assign(document.createElement('button'), { type: 'button', className: 'lpgridbtn lpown bgal-tab', textContent: 'Gallery' }); tab.title = `Show or tuck away the ${title.toLowerCase()} gallery`;
  document.body.append(el);
  const $ = (s) => el.querySelector(s), tabsEl = $('.bgal-tabs'), grid = $('.bgal-grid'), search = $('input[type=search]');
  const menus = facets.map((f) => { const d = dropdown({ options: [], label: f.label, width: (f.width ?? 118) + 'px', onPick: (v) => { st[f.key] = v || null; save(); draw(); } }); $('.bgal-hide').before(d); return d; });
  let cur = current;
  const save = () => ls.set({ type: st.type, ...Object.fromEntries(FK.map((k) => [k, st[k]])), open: st.open });
  const chip = (v, label, n, on) => `<button type="button" data-v="${esc(v ?? '')}" aria-pressed="${on}">${esc(label)}${n != null ? `<i>${n}</i>` : ''}</button>`;
  const clear = () => { for (const k of FK) st[k] = null; };
  function draw() {
    const all = st.q ? searchEntries(entries, st.q) : entries, c = countsBy(all, KEYS);   /* a search looks across every type; the tabs then count what it found */
    if (st.type && !c.type[st.type] && st.q) st.type = types.find((t) => c.type[t.id])?.id ?? st.type;
    tabsEl.innerHTML = types.filter((t) => c.type[t.id] || t.id === st.type).map((t) => chip(t.id, t.tab ?? t.name, c.type[t.id] ?? 0, t.id === st.type)).join('');
    const inType = all.filter((e) => e.type === st.type), ci = countsBy(inType, KEYS);
    for (const [i, f] of facets.entries()) { if (st[f.key] && !ci[f.key][st[f.key]]) st[f.key] = null; const has = f.list.filter((x) => ci[f.key][x.id]);
      const d = menus[i]; d.hidden = has.length < 2; d.style.display = d.hidden ? 'none' : ''; d.setOptions([{ value: '', label: f.all ?? 'All' }, ...has.map((x) => ({ value: x.id, label: x.name, n: ci[f.key][x.id] }))], st[f.key] ?? ''); }
    const shown = filterEntries(inType, st.q ? { ...st, q: '' } : st, FK);
    grid.scrollLeft = 0; grid.innerHTML = shown.length ? shown.map((e) => `<button type="button" class="bgal-card" role="listitem" data-id="${esc(e.id)}" aria-current="${e.id === cur}" title="${esc(e.name)}"><span class="ph">${e.thumb ? `<img src="${esc(e.thumb)}" alt="" loading="lazy" decoding="async">` : poster(e)}</span><b>${esc(e.name)}</b><span>${esc(e.kind || '')}</span></button>`).join('')
      : '<p class="bgal-none">Nothing here with these filters.</p>';
    for (const img of grid.querySelectorAll('img')) img.onerror = () => { const card = img.closest('.bgal-card'), e = entries.find((x) => x.id === card?.dataset.id); if (e) img.outerHTML = poster(e); };   /* a picture that is missing becomes the poster, never a broken image */
  }
  tabsEl.onclick = (ev) => { const b = ev.target.closest('button'); if (!b) return; st.type = b.dataset.v; clear(); save(); draw(); };
  grid.addEventListener('wheel', (ev) => { if (Math.abs(ev.deltaY) > Math.abs(ev.deltaX) && grid.scrollWidth > grid.clientWidth && getComputedStyle(grid).gridAutoFlow.startsWith('column')) { grid.scrollLeft += ev.deltaY; ev.preventDefault(); } }, { passive: false });   /* the wheel scrolls the strip sideways */
  let qt = 0; search.oninput = () => { clearTimeout(qt); qt = setTimeout(() => { st.q = search.value.trim(); draw(); }, 120); };
  grid.onclick = (ev) => { const b = ev.target.closest('.bgal-card'); if (!b) return; const e = entries.find((x) => x.id === b.dataset.id); if (e) onPick(e); };
  const show = () => { el.dataset.open = String(!!st.open); tab.classList.toggle('on', !!st.open); tab.setAttribute('aria-pressed', String(!!st.open)); }, toggle = (on = !st.open) => { st.open = !!on; show(); save(); };
  $('.bgal-hide').onclick = () => toggle(false); tab.onclick = () => toggle(); show();
  draw();
  return { el, tab, get open() { return st.open; }, toggle, get filter() { return { ...st }; },
    set(id) { cur = id; for (const b of grid.querySelectorAll('.bgal-card')) b.setAttribute('aria-current', String(b.dataset.id === id)); const e = entries.find((x) => x.id === id); if (e && e.type !== st.type && !st.q) { st.type = e.type; clear(); save(); draw(); } grid.querySelector('[aria-current="true"]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); },
    add(e) { if (!e || entries.some((x) => x.id === e.id)) return; entries = [...entries, e]; draw(); },
    dispose() { el.remove(); tab.remove(); } };
}
