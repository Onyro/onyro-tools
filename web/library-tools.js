// library-tools.js: THE PLAYGROUND'S ITEMS AS TOOLS. Each tool is an app-style tile: a line glyph, its name and one line of what it makes. Used by the Library's Tools view (library.js) and the playground's picker (library-play-pick.js). What a tool made (a saved element) stays in Components with its own thumbnail. isTool(id) glyph(id, size) toolLine(id, name) toolTiles(items: [{ id, name }]) -> HTMLElement (a launcher grid of links to the one playground) TOOLS_CSS (injected once by toolTiles)
import { PLAYABLE, playUrl } from '/sdk/src/recipes/coral/playable.js';
export const isTool = (id) => PLAYABLE.has(id);
export const MAKERS = [{ id: 'maker-carpet', name: 'Carpet maker', line: 'Builds carpets: moss and grass, meadows, trees and jungle in layers', href: '/build.html?maker=carpet&autosave=0&life=0&phys=0&nogen=1&fresh=1', glyph: 'carpet' },
  { id: 'cave-system', name: 'Caves', line: 'Builds caves: chambers, tubes, stalactites and columns', href: '/play.html?play=cave-system', glyph: 'cave' }];
const G = {   // 32 x 32 line glyphs, stroke only, currentColor
  tree: '<path d="M16 29V15M16 20l-6-6M16 17l6-7M10 14l-4-4M10 14l1-6M22 10l4-3M22 10l-1-5M16 29l-4 0M16 29l4 0"/>',
  fan: '<path d="M16 28L5 10M16 28L11 7M16 28l5-21M16 28l11-18M5 10Q16 2 27 10"/>',
  pillar: '<path d="M13 29V17M19 29V17M9 17c0-6 3-9 7-9s7 3 7 9z"/>',
  mass: '<circle cx="11" cy="19" r="5"/><circle cx="21" cy="19" r="5"/><circle cx="16" cy="11" r="5"/>',
  pearls: '<circle cx="10" cy="20" r="3.5"/><circle cx="20" cy="22" r="3"/><circle cx="16" cy="12" r="3.5"/><circle cx="24" cy="12" r="2"/>',
  brain: '<path d="M6 20c0-8 5-12 10-12s10 4 10 12zM10 20c0-4 2-6 4-6s2 3 4 3 2-4 4-3M9 24h14"/>',
  tuft: '<path d="M16 28V12M16 28L9 10M16 28l7-18M16 28L5 16M16 28l11-12"/>',
  sheet: '<path d="M7 26Q5 12 16 6q11 6 9 20zM11 24l1-14M16 24V9M21 24l-1-14"/>',
  trunk: '<path d="M12 29l1-14 3-9 3 9 1 14M13 22l-3-3M19 18l3-3"/>',
  rim: '<path d="M5 22Q16 6 27 22"/><circle cx="7" cy="19" r="1.6"/><circle cx="12" cy="13" r="1.6"/><circle cx="20" cy="13" r="1.6"/><circle cx="25" cy="19" r="1.6"/>',
  crust: '<path d="M6 10l20 4M6 16l20 4M6 22l20 4M10 7l3 20M19 8l3 18"/>',
  stone: '<path d="M7 19c0-6 4-10 10-10s8 4 8 9-4 7-9 7-9-1-9-6zM12 14c1-2 3-3 5-3"/>',
  grass: '<path d="M10 28V14M16 28V9M22 28V13"/><circle cx="10" cy="12" r="2"/><circle cx="16" cy="7" r="2"/><circle cx="22" cy="11" r="2"/>',
  moss: '<path d="M4 25c0-5 4-7 7-7 1-4 5-6 8-4 3-1 7 2 7 6 2 1 3 3 2 5z"/>',
  carpet: '<path d="M4 25h24M8 25V15M8 21l-3-4M8 18l4-5M16 25V10M16 20l-4-4M16 16l5-5M24 25V14M24 20l3-3M24 17l-3-4"/>',
  cross: '<path d="M6 8c8 4 12 12 20 16M6 24c8-4 12-12 20-16M16 6v20"/>',
  land: '<path d="M3 24Q9 12 15 18t14-8M3 24h26M8 28h4M18 28h6"/>',
  city: '<path d="M5 27V13h7v14M12 27V6h8v21M20 27V16h7v11M15 10h2M15 14h2M15 18h2"/>',
  cluster: '<circle cx="11" cy="20" r="4"/><circle cx="21" cy="21" r="3.5"/><circle cx="16" cy="10" r="4.5"/><path d="M4 28h24"/>',
  bottle: '<path d="M14 4h4M14 4v6c0 3-5 5-5 10v8h14v-8c0-5-5-7-5-10V4M9 20h14"/>',
  cave: '<path d="M4 27V15Q4 5 16 5t12 10v12M9 9v4M13 7v6M19 7v5M23 9v4M10 27v-3M16 27v-5M22 27v-3"/>',
  /* the Buildings section's types */
  villa: '<path d="M3 27h26M5 27V17h14v10M11 17V11h15v16M5 17h14M11 11h15M14 22h3M22 15v4"/>',
  house: '<path d="M5 27V15L16 6l11 9v12M5 27h22M13 27v-7h6v7M9 15h3M20 15h3"/>',
  block: '<path d="M8 27V5h16v22M5 27h22M12 9h2M18 9h2M12 13h2M18 13h2M12 17h2M18 17h2M14 27v-5h4v5"/>',
  temple: '<path d="M4 12L16 5l12 7M5 12h22M5 27h22M4 24h24M8 12v12M13 12v12M19 12v12M24 12v12"/>',
  castle: '<path d="M5 27V11h4v3h3v-3h4v3h3v-3h4v3h3v-3h-1M5 11h0M27 11v16M5 27h22M14 27v-6a2 2 0 0 1 4 0v6"/>',
  arch: '<path d="M3 27V11h26v16M3 11h26M7 27v-8a4 4 0 0 1 8 0v8M17 27v-8a4 4 0 0 1 8 0v8M3 7h26"/>',
  town: '<path d="M3 27h26M4 27v-7l4-3 4 3v7M12 27V14l5-4 5 4v13M22 27v-9l3-2 3 2v9M16 18h2M16 22h2"/>',
};
const OF = { 'component-coral-tree-bundle': ['tree', 'Builds coral trees'], 'component-ivory-fan-tree': ['fan', 'Builds ivory fan trees'], 'component-coral-pillar': ['pillar', 'Builds fluted pillars with floret caps'],
  'component-coral-mass': ['mass', 'Builds cauliflower masses'], 'component-coral-fan-tree': ['fan', 'Builds lacy sea-fan trees'], 'component-coral-pearls': ['pearls', 'Builds pearl clusters'], 'component-coral-brain': ['brain', 'Builds brain-coral lumps'],
  'component-coral-tendrils': ['tuft', 'Builds tufts of tendrils'], 'component-coral-fan-sheet': ['sheet', 'Builds ribbed fan sheets'], 'component-coral-trunk': ['trunk', 'Builds shaggy trunks'], 'component-coral-beaded-rim': ['rim', 'Builds beaded rims'],
  'component-coral-crust': ['crust', 'Builds crust lines'], 'component-glass-stone': ['stone', 'Builds glass stones and marbles'], 'component-pearl-grass': ['grass', 'Builds pearl-tipped grass'], 'component-moss-cushion': ['moss', 'Builds moss cushions'] };
/** the tool's glyph (a tool not in the table gets crossed strands) */
export const glyph = (id, size = 34) => `<svg viewBox="0 0 32 32" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${G[OF[id]?.[0] ?? (G[id] ? id : '')] ?? G.cross}</svg>`;
export const toolLine = (id, name = '') => OF[id]?.[1] ?? (name ? 'Builds ' + name.toLowerCase() : 'Builds things');
/** what a tool holds, from the data the picker uses (an element's presets, and any component its graph embeds): [{ name, about, component? }] */
export function insideOf(el) {
  const out = [], seen = new Set();
  for (const [name, p] of Object.entries(el?.PRESETS ?? {})) { out.push({ name, about: p?.about ?? p?.words ?? '' }); seen.add(name); }
  const walk = (ps, d) => { for (const p of ps ?? []) { if (p.op === 'use' && p.component && !seen.has(p.component)) { seen.add(p.component); out.push({ name: p.component.replace(/^component-/, '').replace(/-/g, ' '), about: '', component: p.component }); } if (p.parts && d < 6) walk(p.parts, d + 1); } };
  walk(el?.graph?.parts, 0);
  return out;
}
export const insideLine = (n) => (n ? n + ' inside' : '');
/** fill the "N inside" chips of a tiles grid once the elements are known (the coral code loads after the grid shows) */
export function fillInside(wrap, elements) { for (const c of wrap.querySelectorAll('[data-inside]')) { const n = insideOf(elements[c.dataset.inside]).length; c.textContent = insideLine(n); c.hidden = !n; } }
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const TOOLS_CSS = `
.ltools { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 10px; margin: 2px 0 8px; }
.ltool { display: grid; grid-template-columns: 52px 1fr; align-items: center; gap: 12px; padding: 12px; border-radius: 14px; background: rgba(255,255,255,.04); border: 1px solid var(--hair, rgba(255,255,255,.09)); color: var(--ink2, rgba(236,232,223,.64)); text-decoration: none; transition: background .2s, border-color .2s, color .2s, transform .15s; }
.ltool:hover { background: rgba(255,255,255,.07); border-color: rgba(142,224,207,.4); color: var(--ink, #ece8df); } .ltool:active { transform: scale(.985); } .ltool:focus-visible { outline: 1.5px solid var(--teal, #8ee0cf); outline-offset: 2px; }
.ltool .ti { display: grid; place-items: center; width: 52px; height: 52px; border-radius: 13px; background: rgba(142,224,207,.08); color: var(--teal, #8ee0cf); }
.ltool b { display: block; font: 500 13px/1.25 var(--sans, Inter, system-ui, sans-serif); color: var(--ink, #ece8df); } .ltool .in { display: inline-block; margin-top: 4px; padding: 1px 7px; border-radius: 999px; font-size: 12px; line-height: 1.5; font-style: normal; background: rgba(142,224,207,.1); color: var(--teal, #8ee0cf); } .ltool .in[hidden] { display: none; }
.ltool .ti { position: relative; overflow: hidden; } .ltool .ti img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.ltool small { display: block; margin-top: 2px; font-size: 12px; line-height: 1.35; color: var(--ink3, rgba(236,232,223,.5)); }
@media (prefers-reduced-motion: reduce) { .ltool { transition: none; } }`;
/** the launcher grid: one tile per tool, each a link to the playground opened on it */
export function toolTiles(items, elements = null) {
  if (!document.getElementById('ltools-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'ltools-css', textContent: TOOLS_CSS }));
  items = items.map((i) => ({ ...i, name: String(i.name).replace(/\s*\(.*\)$/, '') }));
  const w = Object.assign(document.createElement('div'), { className: 'ltools' }); w.setAttribute('role', 'list');
  const mk = MAKERS.map((m) => `<a class="ltool" role="listitem" href="${esc(m.href)}" title="Open the ${esc(m.name)}"><span class="ti">${glyph(m.glyph ?? 'carpet')}</span><span><b>${esc(m.name)}</b><small>${esc(m.line)}</small></span></a>`).join('');
  w.innerHTML = mk + items.map((i) => `<a class="ltool" role="listitem" href="${esc(playUrl(i.id))}" title="Open ${esc(i.name)} in the playground"><span class="ti">${glyph(i.id)}</span><span><b>${esc(i.name)}</b><small>${esc(toolLine(i.id, i.name))}</small><em class="in" data-inside="${esc(i.id)}" hidden></em></span></a>`).join('');
  if (elements) fillInside(w, elements);
  return w;
}
