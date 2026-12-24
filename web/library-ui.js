import { libraryList } from './app/library-shared.js';
// Shared by library.html and the build.html Assets panel: library API, search, and the card / chip / search-field components. Styles: library.css.
export const LEVELS = ['Q0', 'Q1', 'Q2', 'XS', 'S', 'M'];
export const CAT = { 'hero-creature': 'Hero creatures', creature: 'Creatures', tree: 'Trees', 'foliage-clump': 'Foliage clumps', fungus: 'Fungi', crystal: 'Crystals', structure: 'Structures', plant: 'Plants', prop: 'Props', vehicle: 'Vehicles', rock: 'Rocks', water: 'Water', 'ground-material': 'Ground materials', sky: 'Skies', backdrop: 'Backdrops', landscape: 'Landscapes', shader: 'Shaders', grade: 'Grades' };
export const catRank = (c) => { const i = Object.keys(CAT).indexOf(c); return i < 0 ? 99 : i; };
export const catName = (c) => CAT[c] || c.replace(/-/g, ' ').replace(/^./, (m) => m.toUpperCase());
/** an asset's name as people read it: a file-like slug (anemone-hero-sweep) becomes words (Anemone hero sweep); the id stays in the title and the (i) */
export const niceName = (n) => String(n ?? '').replace(/(^|\s)([a-z0-9]+(?:-[a-z0-9]+)+)/g, (m, sp, w) => sp + w.replace(/-/g, ' ')).replace(/^./, (m) => m.toUpperCase());
export const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const fmtBytes = (b) => (b >= 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB');
export const fmtTris = (n) => (n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1) + 'k' : String(n));
export function api(base) {
  // a failed fetch (server down) is announced as 'lens-net' for the app shell's offline banner; the error carries .offline
  const j = async (u, o) => { let r; try { r = await fetch(base + u, o); } catch (e) { dispatchEvent(new CustomEvent('lens-net', { detail: { ok: false } })); const x = new Error('The Lens app server is not reachable'); x.offline = true; throw x; } dispatchEvent(new CustomEvent('lens-net', { detail: { ok: true } })); if (!r.ok) throw new Error(await r.text()); return r.json(); };
  const post = (u, body) => j(u, { method: 'POST', body: JSON.stringify(body || {}) });
  return { base, index: (fresh) => (fresh === false ? libraryList(base) : j('/library')),   /* index(false) shares the page's one fetch (the builder's panels); the Library page asks fresh */ find: (q, category) => j('/library?q=' + encodeURIComponent(q) + (category ? '&category=' + encodeURIComponent(category) : '')), asset: (id) => j('/library/' + encodeURIComponent(id)), scene: (s) => j('/library/scene/' + s), post,
    file: (a, f) => `${base}/library/f/${a.category}/${a.id}/${f}`, thumb: (a) => (a.thumb ? `${base}/library/f/${a.category}/${a.id}/${a.thumb}` : null),
    replace: (scene, elementId, libraryId) => post('/library/replace', { scene, elementId, libraryId }), variations: (libraryId, count, promptTweak, scene) => post('/library/variations', { libraryId, count, promptTweak, scene }),
    add: (scene, libraryId) => post('/library/add', { scene, libraryId }), use: (scene, elementId, libraryId) => post('/library/use', { scene, elementId, libraryId, silent: true }) };
}
// text search over name / category / tags / description + prompt (searchText). Every token must match somewhere; name, category and tags weigh more. This is the instant word search. SigLIP 2 embeddings of the thumbnail and the text, blended with the words) and uses it when it arrives.
export function search(assets, q, category) {
  const toks = String(q || '').toLowerCase().split(/\s+/).filter(Boolean), out = [];
  for (const a of assets) { if (category && a.category !== category) continue; let s = 0, ok = true;
    for (const t of toks) { const n = a.name.toLowerCase().includes(t), c = a.category.includes(t) || catName(a.category).toLowerCase().includes(t), g = (a.tags || []).some((x) => x.includes(t)), x = (a.searchText || '').includes(t); if (!(n || c || g || x)) { ok = false; break; } s += (n ? 3 : 0) + (c ? 2 : 0) + (g ? 2 : 0) + (x ? 1 : 0); }
    if (ok) out.push([a, s]); }
  return toks.length ? out.sort((x, y) => y[1] - x[1]).map((p) => p[0]) : out.map((p) => p[0]); }
export const pips = (levels) => `<span class="lpips" aria-label="levels ${levels.join(' ')}">${LEVELS.map((L) => `<i class="${levels.includes(L) ? 'on' : ''}" title="${L}"></i>`).join('')}</span>`;
export function searchField(onInput, placeholder = 'Search the library') {
  const w = document.createElement('label'); w.className = 'lsearch';
  w.innerHTML = `<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><circle cx="7" cy="7" r="4.6" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M10.6 10.6 14 14" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg><input type="search" spellcheck="false" autocomplete="off" placeholder="${placeholder}" aria-label="${placeholder}"><button type="button" class="lclr" aria-label="Clear search" hidden>×</button>`;
  const inp = w.querySelector('input'), clr = w.querySelector('.lclr'); let t = 0;
  inp.addEventListener('input', () => { clr.hidden = !inp.value; clearTimeout(t); t = setTimeout(() => onInput(inp.value), 90); });
  inp.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !inp.value) return;   /* nothing to clear: the place it stands in may close */ e.stopPropagation(); if (e.key === 'Escape') { inp.value = ''; clr.hidden = true; onInput(''); } });
  inp.addEventListener('keyup', (e) => e.stopPropagation());
  clr.onclick = () => { inp.value = ''; clr.hidden = true; onInput(''); inp.focus(); }; w.input = inp; return w; }
export function chips(counts, active, onPick, total) {
  const w = document.createElement('div'); w.className = 'lchips'; w.setAttribute('role', 'group');   /* a category filter is chips, never tabs (aria-pressed) */
  const mk = (id, label, n) => `<button type="button" class="ui-chip lchip${active === id ? ' on' : ''}" data-c="${id}" aria-pressed="${active === id}">${esc(label)}<em>${n}</em></button>`;
  w.innerHTML = mk('', 'All', total) + Object.entries(counts).sort((a, b) => catRank(a[0]) - catRank(b[0])).map(([c, n]) => mk(c, catName(c), n)).join('');
  w.onclick = (e) => { const b = e.target.closest('.lchip'); if (b) onPick(b.dataset.c); }; return w; }
// one asset card: thumbnail, name, category + level pips; hover reveals tris / size; badges: new, variant, partial; a spinner while generating
export function card(a, A, o = {}) {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'lcard' + (o.selected ? ' sel' : '') + (a.status === 'generating' ? ' gen' : '') + (o.dim ? ' dim' : ''); b.dataset.id = a.id;
  const th = A.thumb(a);
  b.innerHTML = `<span class="lth">${th ? `<img src="${th}" alt="" loading="lazy" draggable="false" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'lph',textContent:'◇'}))">` : `<span class="lph">${a.kind === 'texture' ? '▦' : '◇'}</span>`}${a.status === 'generating' ? '<span class="lspin"></span>' : ''}
    <span class="lbadges">${o.badge ? `<b class="lbadge new">${esc(o.badge)}</b>` : ''}${a.parentId ? '<b class="lbadge var">variant</b>' : ''}${a.status === 'partial' ? '<b class="lbadge">partial</b>' : ''}</span>
    </span>
    <span class="lnm">${esc(niceName(a.name))}</span><span class="lmt">${esc(catName(a.category))}</span>`;
  b.title = [a.name, a.tris ? fmtTris(a.tris) + ' tris' : '', fmtBytes(a.bytes), a.levels.length ? 'levels ' + a.levels.join(' ') : ''].filter(Boolean).join(' · ');
  return b; }
