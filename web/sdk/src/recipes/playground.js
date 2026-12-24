// playground.js: THE LIVE PLAYGROUND for any recipe or component. DOM only, no three.js: the client draws, this module owns the panel and the state. One calm panel: a preset picker, the fifteen knobs that matter most in their groups (the rest behind More), a seed with a dice; live while a slider drags, the full build on release; one-click Save (no name to type: the name says what differs from its base preset, a thumbnail of the view beside it, saved to the Library as a draft variation of the component with its lineage); Reset to the preset, Undo (also Ctrl+Z); the working state kept in this browser so a refresh loses nothing. The map ("How it's built") docks beside it: a node's knobs fill the panel. THE CLIENT: { id, title, schema: { key: { plain, words, range: [min, max], int, type: 'number' | 'choice' | 'colour', options: [[value, label]], group, main (order among the first fifteen), when: { key: value }, up, down (the plain word for more or less of it), counted: [words by value], named: { value: words }, noun (a colour's part), live (no rebuild: client.live) } }, groups: [[id, name]], presets: { name: { words, knobs, look, component (the Library item its variations go to) } }, steps: [{ id, title, words, ins, keys }] (the map's nodes), validate(k) -> k, build(k, { preview, holding, frame, signal, stale() (a newer value waits), partial(r) (draw a first pass now) }) -> Promise<{ apply(), tris, ms }>, live(k), snapshot(w, h) -> data URL (drawn in the same task), fps() -> number } const pg = createPlayground(client, { host, save: '/_saves', map: async (dockEl, graph, onSelect) -> { setGraph?, close? }, view: { label, options: [[value, label, title]], initial, set(value) } }) (a viewing switch, e.g. the light: one segmented control above the actions, remembered per viewer) a knob of type 'curve' (schema: { type: 'curve', curve: { kind: 'path' | 'ramp', closed, x, y,... }, describe(value, base) -> words }) is a small drawing with points to drag, when the client passes the Recipe lab's editor: createPlayground(client, { curveEditor (web/recipes-curve.js curveEditor), info (text -> the (i) markup) }); a light preview while a point drags, the full build on release, its words in the saved preset's name ("bulbed tips", "ribbon section"). Without an editor a curve knob is left out of the panel. THE BUILDER'S USE: createPlayground(client, { host, side: 'right', persist: false (no state kept in this browser), quiet: true (no first build: the scene already shows it), heading: { title, sub } (the element's name and where it stands), history: 'external', scope: { label, options: [[value, label, title]], value, set(value) } ("this one" or "all of this kind"; Save writes it), onClose, map: none }. A preset's `category` (default 'component') names the Library kind its saved variations go to. SECTIONS: the knobs fold by group, one open at a time (the open one is kept per item, gl pg:<id>:open), the header counts what changed. COLOURS: o.colours = { palettes(), fromPalette(id, cur), suggest(cur, n), roll(cur, n) } (web/library-colours.js) adds a Palette pick, Suggest swatch rows and a dice to the group holding the colour knobs; each applies as one undo step (setMany). THE PLAYGROUND FRAME: o.bar: true (the page's top bar holds Undo, Redo, Reset and More like this: no second pair in the panel's foot); o.viewOut: true (the page draws the view row itself from pg.views). Every change of the history is told as a bubbling 'pg-history' event on the panel; its detail (also pg.history and el.__history) is { undo(), redo(), reset(), more(), canUndo, canRedo, changed }. pg.undoStep(cmd) takes that one back. o.history: false: the stage keeps the history itself (the Buildings, whose panel is drawn again for another style): the panel tells none and takes no Ctrl+Z. pg.view(value) pg.state pg.set(key, value, { commit }) pg.load(presetName) pg.save() -> Promise<name> pg.saved pg.undo() pg.reset() pg.focus(stepId | null) pg.ready (the first full build)
import { shorten } from './knob-labels.js';
import { randomizeBar, randomPatch, specsFromSchema, sectionKeys, sectionPatch, newSeed, PIN } from './randomize.js';
import { WORDS } from '../ui/words.js';   /* the app's one table of words */
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const ls = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } } };

/** a colour's plain name (the hue and how light it is), for a preset's name */
export function colourWord(hex) {
  const n = parseInt(String(hex).replace('#', ''), 16), r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (d < 0.08) return l > 0.82 ? 'white' : l > 0.6 ? 'pale grey' : l > 0.3 ? 'grey' : 'charcoal';
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360;
  const name = h < 15 ? 'red' : h < 35 ? (l > 0.65 ? 'peach' : 'coral') : h < 50 ? (l > 0.7 ? 'cream' : 'amber') : h < 68 ? 'gold' : h < 90 ? 'lime' : h < 160 ? (d < 0.25 ? 'sage' : 'green') : h < 200 ? 'teal' : h < 250 ? 'blue' : h < 290 ? 'violet' : h < 335 ? 'pink' : 'rose';
  return (l > 0.8 && !['cream', 'peach'].includes(name) ? 'pale ' : l < 0.28 ? 'dark ' : '') + name;
}

// A control can apply to one choice or to several related choices.
function matchesWhen(when,k) {
  if (typeof when === 'function') return !!when(k);   /* a client's own rule, e.g. only the sliders this tree answers to */
  return !when || Object.entries(when).every(([key,v])=>Array.isArray(v)?v.includes(k[key]):k[key]===v);
}

/** what differs from the base, in plain words, the biggest changes first (at most `max`) */
export function differenceWords(schema, base, k, max = 4) {
  const out = [];
  for (const [key, s] of Object.entries(schema)) {
    if (key === 'seed' || !(key in k) || same(k[key], base[key])) continue;
    if (!matchesWhen(s.when,k)) continue;
    if (s.type === 'choice') { out.push([2, s.named?.[k[key]] ?? String(k[key])]); continue; }
    if (s.type === 'colour') { out.push([0.3, `${colourWord(k[key])} ${s.noun ?? s.plain}`]); continue; }
    if (s.type === 'curve') { let w = null; try { w = s.describe?.(k[key], base[key]); } catch { /* a curve the words cannot read */ } for (const x of [].concat(w ?? `reshaped ${s.plain}`)) out.push([1.5, x]); continue; }
    const span = (s.range?.[1] ?? 1) - (s.range?.[0] ?? 0) || 1, d = (k[key] - (base[key] ?? k[key])) / span;
    if (!s.int && Math.abs(d) < 0.06) continue;
    const w = s.counted ? s.counted[clamp(Math.round(k[key]) - Math.round(s.range[0]), 0, s.counted.length - 1)] : d > 0 ? s.up : s.down;
    if (w) out.push([Math.max(Math.abs(d), s.int ? 0.3 : 0), w]);
  }
  return out.sort((a, b) => b[0] - a[0]).slice(0, max).map((x) => x[1]);
}

const CSS = `

.pg, .pg-dock { --pg-ink: var(--ink, #ece8df); --pg-ink2: var(--ink2, rgba(236,232,223,.64)); --pg-ink3: var(--ink3, rgba(236,232,223,.38)); --pg-hair: var(--hair, rgba(255,255,255,.09)); --pg-hair2: var(--hair2, rgba(255,255,255,.16)); --pg-teal: var(--teal, #8ee0cf); --pg-amber: var(--amber, #e9b36a); --pg-rose: var(--rose, #e9786a); --pg-ease: var(--ease, cubic-bezier(.22,.8,.24,1)); }
.pg, .pg *, .pg-dock { box-sizing: border-box; }
.pg { position: fixed; left: max(14px, env(safe-area-inset-left)); top: var(--pg-top, 14px); bottom: 14px; width: min(332px, calc(100vw - 28px)); display: flex; flex-direction: column; border-radius: 12px; overflow: hidden; z-index: 5; color: var(--pg-ink); font: 400 12px/1.45 var(--sans, Inter, ui-sans-serif, system-ui, "Segoe UI", sans-serif); -webkit-font-smoothing: antialiased; }
.pg.glass, .pg-dock.glass { background: var(--glass2, rgba(13,14,17,.78)); backdrop-filter: blur(18px) saturate(1.25); -webkit-backdrop-filter: blur(18px) saturate(1.25); border: 1px solid var(--pg-hair); box-shadow: 0 10px 40px rgba(0,0,0,.28); }
:where(.pg) button { appearance: none; -webkit-appearance: none; font: inherit; color: inherit; background: none; border: 0; cursor: pointer; }
.pg button:focus-visible, .pg input:focus-visible, .pg-name:focus-visible { outline: 1.5px solid var(--pg-teal); outline-offset: 2px; }
.pg-scroll { overflow-y: auto; padding: 13px 14px 14px; scrollbar-width: thin; scrollbar-color: rgba(255,255,255,.16) transparent; flex: 1 1 auto; min-height: 0; }
.pg-head { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; } .pg-head h2 { margin: 0; font-size: 13.5px; font-weight: 500; letter-spacing: -.003em; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pg-chip { flex: none; font-size: 12px; line-height: 1; padding: 4px 8px; border-radius: 999px; background: rgba(255,255,255,.06); color: var(--pg-ink3); letter-spacing: .01em; white-space: nowrap; transition: opacity .3s; font-variant-numeric: tabular-nums; }
.pg-chip[hidden], .pg-chip:empty { display: none; } .pg-build { background: rgba(233,179,106,.14); color: #f0cf9d; animation: pgBeat 1.8s ease-in-out infinite; } @keyframes pgBeat { 50% { opacity: .55; } }
.pg-focus .pg-chip, .pg-chip[role=button], button.pg-chip { border: 1px solid var(--pg-hair2); background: transparent; color: var(--pg-ink2); padding: 5px 9px; font-weight: 500; } button.pg-chip:hover { color: var(--pg-ink); border-color: rgba(255,255,255,.3); }
.pg-seg { display: flex; flex-wrap: wrap; gap: 5px; margin: 0 0 8px; } .pg-seg button { flex: 1 1 auto; text-align: center; font: 500 12px/1 var(--sans, Inter, system-ui, sans-serif); letter-spacing: .01em; padding: 6px 10px; border-radius: 999px; border: 1px solid var(--pg-hair2); background: transparent; color: var(--pg-ink2); transition: color .2s, background .2s, border-color .2s, transform .12s; }
.pg-seg button:hover { color: var(--pg-ink); border-color: rgba(255,255,255,.3); } .pg-seg button:active { transform: scale(.96); }
.pg-seg button[aria-pressed="true"] { color: var(--pg-teal); background: rgba(142,224,207,.1); border-color: rgba(142,224,207,.45); }
.pg-presets { margin-bottom: 4px; }
.pg-grp { margin: 14px 0 3px; padding-top: 10px; border-top: 1px solid var(--pg-hair); color: var(--pg-ink3); font-size: 12px; font-weight: 500; letter-spacing: .01em; display: flex; justify-content: space-between; }
.pg-row { display: grid; grid-template-columns: 132px 1fr 40px; align-items: center; gap: 6px; margin: 3px 0; color: var(--pg-ink2); font-size: 12px; min-height: 24px; }
.pg-row.chg > span:first-child { color: var(--pg-ink); } .pg-row output { text-align: right; color: var(--pg-ink3); font-size: 12px; font-variant-numeric: tabular-nums; } .pg-row.chg output { color: var(--pg-ink2); }
.pg-row input[type=range] { -webkit-appearance: none; appearance: none; width: 100%; height: 16px; background: transparent; margin: 0; cursor: pointer; border-radius: 8px; }
.pg-row input[type=range]::-webkit-slider-runnable-track { height: 2px; border-radius: 2px; background: linear-gradient(90deg, var(--pg-ink2) var(--p, 50%), rgba(255,255,255,.14) var(--p, 50%)); }
.pg-row input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 12px; height: 12px; margin-top: -5px; border-radius: 50%; background: var(--pg-ink); border: 0; box-shadow: 0 0 0 3px rgba(13,14,17,.7); transition: transform .15s var(--pg-ease), box-shadow .15s; }
.pg-row input[type=range]::-moz-range-track { height: 2px; border-radius: 2px; background: rgba(255,255,255,.14); } .pg-row input[type=range]::-moz-range-progress { height: 2px; background: var(--pg-ink2); }
.pg-row input[type=range]::-moz-range-thumb { width: 12px; height: 12px; border-radius: 50%; background: var(--pg-ink); border: 0; box-shadow: 0 0 0 3px rgba(13,14,17,.7); }
.pg-row input[type=range]:hover::-webkit-slider-thumb { transform: scale(1.2); } .pg-row input[type=range]:active::-webkit-slider-thumb { transform: scale(1.05); }
.pg-row input[type=range]:focus-visible { outline: none; } .pg-row input[type=range]:focus-visible::-webkit-slider-thumb { box-shadow: 0 0 0 3px rgba(13,14,17,.7), 0 0 0 4.5px var(--pg-teal); }
.pg-row input[type=color] { width: 100%; height: 22px; border: 1px solid var(--pg-hair2); border-radius: 8px; background: none; padding: 0 2px; cursor: pointer; }
.pg-row select { width: 100%; appearance: none; -webkit-appearance: none; background: rgba(255,255,255,.05) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='5'%3E%3Cpath d='M.5.5 4 4 7.5.5' fill='none' stroke='%23ece8df' stroke-opacity='.6'/%3E%3C/svg%3E") no-repeat right 9px center; border: 1px solid var(--pg-hair2); border-radius: 8px; color: var(--pg-ink); font: 400 12px/1.2 var(--sans, Inter, system-ui, sans-serif); padding: 6px 24px 6px 9px; cursor: pointer; } .pg-row select option { background: #1a1c20; color: #ece8df; } .pg-row select:hover { border-color: rgba(255,255,255,.3); }
.pg-row > span:first-child { display: flex; align-items: center; gap: 4px; min-width: 0; line-height: 1.25; } .pg-ri { flex: none; width: 14px; height: 14px; padding: 0; border-radius: 50%; border: 1px solid var(--pg-hair2); background: none; color: var(--pg-ink3); font: 600 11px/12px var(--pg-sans, inherit); cursor: pointer; user-select: none; } .pg-ri:hover, .pg-ri[aria-expanded=true] { color: var(--pg-ink); border-color: var(--pg-ink3); }
.pg-note { grid-column: 1 / -1; color: var(--pg-ink3); font-size: 12px; line-height: 1.4; } .pg-note[hidden] { display: none; }
.pg-row.pg-tilerow { display: block; } .pg-tilehead { display: flex !important; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 6px; } .pg-tilesearch { flex: 1; max-width: 140px; min-width: 0; height: 24px; border-radius: 8px; border: 1px solid var(--pg-hair2); background: rgba(255,255,255,.05); color: var(--pg-ink); font: 400 12px/1 inherit; padding: 0 8px; }
.pg-tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(68px, 1fr)); gap: 6px; max-height: 236px; overflow-y: auto; padding: 2px; scrollbar-width: thin; }
.pg-tile { all: unset; box-sizing: border-box; display: grid; gap: 4px; cursor: pointer; user-select: none; border-radius: 8px; padding: 3px; border: 1px solid transparent; } .pg-tile[hidden] { display: none; }
.pg-tile:hover { background: rgba(255,255,255,.06); } .pg-tile[aria-pressed=true] { border-color: var(--pg-teal); background: rgba(255,255,255,.05); } .pg-tile:focus-visible { outline: 1.5px solid var(--pg-teal); outline-offset: 1px; }
.pg-tile-art { display: block; aspect-ratio: 1; border-radius: 6px; overflow: hidden; background: rgba(255,255,255,.06); } .pg-tile-art img { width: 100%; height: 100%; object-fit: cover; display: block; } .pg-tile-art.none { background: repeating-linear-gradient(135deg, rgba(255,255,255,.05) 0 6px, rgba(255,255,255,.02) 6px 12px); }
.pg-tile-nm { font-size: 12px; line-height: 1.25; color: var(--pg-ink2); overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; text-align: center; min-height: 2.5em; } .pg-tile[aria-pressed=true] .pg-tile-nm { color: var(--pg-ink); }
.pg-row.wide { grid-template-columns: 132px 1fr; } .pg-row.wide .pg-seg { margin: 0; gap: 4px; } .pg-row.wide .pg-seg button { padding: 5px 8px; }
.pg-pin { margin: 0 0 4px; padding-bottom: 2px; }
.pg-sech { display: flex; align-items: center; gap: 2px; margin: 10px 0 0; border-top: 1px solid var(--pg-hair); } .pg-sech:first-of-type { margin-top: 4px; } .pg-sech .pg-sec { flex: 1; width: auto; margin: 0; border-top: 0; min-width: 0; } .pg-sech .pg-sd { opacity: .55; width: 22px; height: 22px; } .pg-sech .pg-sd:hover { opacity: 1; } .pg-sech .pg-sl { margin-left: 0; }
.pg-fine { display: flex; align-items: center; gap: 6px; width: 100%; margin: 8px 0 0; padding: 4px 0; text-align: left; color: var(--pg-ink3); font-size: 12px; cursor: pointer; } .pg-fine::before { content: ""; flex: none; width: 5px; height: 5px; border-right: 1.5px solid currentColor; border-bottom: 1.5px solid currentColor; transform: rotate(-45deg); transition: transform .2s var(--pg-ease); } .pg-fine[aria-expanded="true"]::before { transform: rotate(45deg); } .pg-fine:hover { color: var(--pg-ink); } .pg-fine i { margin-left: auto; font-style: normal; color: var(--pg-teal); } .pg-fine:focus-visible { outline: 1.5px solid var(--pg-teal); outline-offset: 2px; border-radius: 4px; }
.pg-subh { margin: 8px 0 2px; color: var(--pg-ink3); font-size: 12px; font-weight: 500; } .pg-subh:first-child { margin-top: 2px; }
.pg-tog { justify-self: start; position: relative; width: 32px; height: 18px; padding: 0; border-radius: 9px; border: 1px solid var(--pg-hair2); background: rgba(255,255,255,.08); cursor: pointer; transition: background .2s, border-color .2s; } .pg-tog::after { content: ""; position: absolute; top: 2px; left: 2px; width: 12px; height: 12px; border-radius: 50%; background: var(--pg-ink2); transition: transform .2s var(--pg-ease), background .2s; } .pg-tog[aria-checked="true"] { background: rgba(142,224,207,.25); border-color: var(--pg-teal); } .pg-tog[aria-checked="true"]::after { transform: translateX(14px); background: var(--pg-teal); } .pg-tog:focus-visible { outline: 1.5px solid var(--pg-teal); outline-offset: 2px; }
.pg-sec { display: flex; align-items: center; gap: 6px; width: 100%; margin: 10px 0 0; padding: 9px 0 3px; border-top: 1px solid var(--pg-hair); text-align: left; color: var(--pg-ink2); font-size: 12px; font-weight: 500; transition: color .2s; } .pg-sec:first-of-type { margin-top: 4px; } .pg-sec:hover, .pg-sec[aria-expanded="true"] { color: var(--pg-ink); }
.pg-sec::before { content: ""; flex: none; width: 5px; height: 5px; margin: 0 2px 0 1px; border-right: 1.5px solid currentColor; border-bottom: 1.5px solid currentColor; transform: rotate(-45deg); transition: transform .2s var(--pg-ease); } .pg-sec[aria-expanded="true"]::before { transform: rotate(45deg); }
.pg-sec i { margin-left: auto; font-style: normal; font-weight: 400; font-size: 12px; color: var(--pg-teal); } .pg-sec:focus-visible, .pg-sw:focus-visible { outline: 1.5px solid var(--pg-teal); outline-offset: 2px; border-radius: 4px; }
.pg-cols { display: grid; gap: 7px; margin: 8px 0 2px; } .pg-cols .pg-row { margin: 0; } .pg-colh { display: flex; align-items: center; gap: 6px; color: var(--pg-ink3); font-size: 12px; } .pg-colh > span { flex: 1; }
.pg-sug { display: grid; gap: 5px; } .pg-sw { display: flex; height: 22px; border-radius: 8px; overflow: hidden; border: 1px solid var(--pg-hair2); padding: 0; transition: border-color .2s, transform .12s; } .pg-sw:hover { border-color: rgba(255,255,255,.45); } .pg-sw:active { transform: scale(.985); } .pg-sw b { flex: 1; }
.pg-more { display: block; margin-top: 10px; } .pg-more::after { content: ""; display: inline-block; width: 5px; height: 5px; margin: 0 0 2px 8px; border-right: 1.2px solid currentColor; border-bottom: 1.2px solid currentColor; transform: rotate(45deg); transition: transform .25s var(--pg-ease); } .pg-more[aria-expanded="true"]::after { transform: rotate(225deg); margin-bottom: -1px; } 
.pg-seed { display: flex; gap: 6px; align-items: center; } .pg-seed input { width: 100%; padding: 6px 9px; border-radius: 9px; border: 1px solid var(--pg-hair); background: rgba(255,255,255,.04); color: inherit; font: 400 12px/1.2 var(--sans, Inter, system-ui, sans-serif); font-variant-numeric: tabular-nums; transition: border-color .2s, background .2s; } .pg-seed input:focus { outline: none; border-color: rgba(142,224,207,.55); background: rgba(255,255,255,.06); }
.pg-ic { flex: none; display: grid; place-items: center; } 
.pg-next { flex: none; height: 26px; padding: 0 10px; border-radius: 8px; font: inherit; font-size: 12px; color: var(--pg-ink3); background: rgba(255,255,255,.05); transition: color .2s, background .2s; } .pg-next:hover { background: rgba(255,255,255,.1); color: var(--pg-ink); }
 
.pg-acts { display: flex; gap: 6px; padding: 11px 14px 12px; border-top: 1px solid var(--pg-hair); align-items: center; }
.pg-acts button { font: 500 12px/1 var(--sans, Inter, system-ui, sans-serif); letter-spacing: .02em; padding: 8px 11px; border-radius: 8px; border: 1px solid var(--pg-hair2); background: rgba(255,255,255,.05); color: var(--pg-ink); transition: background .2s var(--pg-ease), border-color .2s var(--pg-ease), transform .14s var(--pg-ease), color .2s, opacity .25s; }
.pg-acts button:hover:not(:disabled) { background: rgba(255,255,255,.1); border-color: rgba(255,255,255,.28); } .pg-acts button:active:not(:disabled) { transform: scale(.97); } .pg-acts button:disabled { opacity: .3; cursor: not-allowed; background: transparent; }
  
.pg-acts .pg-save { margin-left: auto; } 
.pg-saved { display: grid; grid-template-columns: repeat(3, 1fr); gap: 9px 8px; margin-top: 6px; }
.pg-card { position: relative; } .pg-card button.pg-pic { display: block; width: 100%; aspect-ratio: 4 / 3; border-radius: 8px; overflow: hidden; background: rgba(255,255,255,.05); box-shadow: inset 0 0 0 1px rgba(255,255,255,.07); transition: box-shadow .2s, transform .2s; position: relative; }
.pg-card button.pg-pic img { width: 100%; height: 100%; object-fit: cover; display: block; opacity: .92; transition: opacity .2s, transform .45s; } .pg-card button.pg-pic:hover img { opacity: 1; transform: scale(1.05); } .pg-card button.pg-pic:active { transform: scale(.97); }
.pg-card.on button.pg-pic { box-shadow: inset 0 0 0 1px rgba(255,255,255,.07), 0 0 0 1.5px var(--pg-teal); }
.pg-card .pg-name { display: block; margin-top: 4px; font-size: 12px; line-height: 1.3; color: var(--pg-ink2); overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; cursor: text; outline: none; }
.pg-card .pg-name:focus { color: var(--pg-ink); -webkit-line-clamp: unset; }
.pg-card .pg-bin { position: absolute; top: 4px; right: 4px; padding: 3px 7px; border-radius: 999px; font-size: 12px; line-height: 1; background: rgba(13,14,17,.72); color: var(--pg-ink); opacity: 0; transition: opacity .2s; }
.pg-card:hover .pg-bin, .pg-card .pg-bin:focus-visible, .pg-card .pg-bin.ask { opacity: 1; } .pg-card .pg-bin.ask { background: rgba(233,120,106,.9); color: #1a0f0d; }
.pg-lib { margin: 12px 0 0; font-size: 12px; } .pg-lib a { color: var(--pg-ink2, inherit); text-decoration: none; border-bottom: 1px solid var(--pg-hair); } .pg-lib a:hover { color: var(--pg-ink, inherit); }
.pg-empty { color: var(--pg-ink3); font-size: 12px; margin: 6px 0 0; }
.pg-focus { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 6px 0; } .pg-focus b { font-weight: 500; font-size: 12.5px; }
.pg-dock { position: fixed; right: max(14px, env(safe-area-inset-right)); top: var(--pg-top, 14px); bottom: 14px; width: min(460px, calc(100vw - 372px)); border-radius: 12px; overflow: hidden; z-index: 4; opacity: 0; transform: translateX(10px); pointer-events: none; transition: opacity .3s var(--pg-ease), transform .3s var(--pg-ease); }
.pg-dock.open { opacity: 1; transform: none; pointer-events: auto; } .pg-dock > * { position: absolute; inset: 0; }
.pg-view { display: flex; align-items: center; gap: 10px; padding: 11px 14px 0; border-top: 1px solid var(--pg-hair); color: var(--pg-ink3); font-size: 12px; } .pg-view .pg-seg { flex: 1; margin: 0; } .pg-view + .pg-acts { border-top: 0; padding-top: 10px; }
.pg-curve { margin: 8px 0 2px; } .pg-curve-name { color: var(--pg-ink2); font-size: 12px; margin-bottom: 4px; } .pg-curve.chg .pg-curve-name { color: var(--pg-ink); }
.pg.pg-right { left: auto; right: max(14px, env(safe-area-inset-right)); top: var(--pg-top, 122px); bottom: var(--pg-bottom, 96px); width: min(316px, calc(100vw - 28px)); z-index: 8; }
.pg-scope { display: flex; align-items: center; gap: 10px; margin: -2px 0 10px; color: var(--pg-ink3); font-size: 12px; } .pg-scope .pg-seg { flex: 1; margin: 0; }
.pg-sub { margin: -8px 0 10px; color: var(--pg-ink3); font-size: 12px; line-height: 1.35; } .pg-x { margin-left: 2px; }
.pg-words { color: var(--pg-ink2); font-size: 12px; margin: -6px 0 10px; display: none; white-space: pre-line; } .pg-words.open { display: block; }
@media (max-width: 720px) { .pg { top: auto; height: 52vh; } .pg-dock { display: none; } }
@media (prefers-reduced-motion: reduce) { .pg *, .pg-dock { transition: none !important; } .pg-build { animation: none; } }
`;
const DICE = '<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="2" width="12" height="12" rx="3" fill="none" stroke="currentColor" stroke-width="1.3"/><circle cx="5.5" cy="5.5" r="1.1" fill="currentColor"/><circle cx="10.5" cy="10.5" r="1.1" fill="currentColor"/><circle cx="8" cy="8" r="1.1" fill="currentColor"/></svg>';

/* the two knobs every playground pins first: Height, then Size, by the first of these keys the item (or its preset's own panel) offers with a number range; a client may name its own with schema[k].pin = 'height' | 'size' */
const PIN_H = ['height', 'trunk', 'floors', 'limbLen', 'length'], PIN_S = ['size', 'scale', 'crown', 'limbLen', 'ribbonWidth', 'frontage', 'bayWidth'];
function pinnedOf(S, keys) {
  const ok = (k) => keys.includes(k) && Array.isArray(S[k].range) && S[k].type !== 'choice' && S[k].type !== 'colour', own = (r) => keys.find((k) => S[k].pin === r && ok(k));
  const h = own('height') ?? PIN_H.find(ok), z = own('size') ?? PIN_S.find((k) => ok(k) && k !== h);
  return [h, z].filter(Boolean);
}

export function createPlayground(client, o = {}) {
  /* o.carry = ['paintMaxLevel'] names values the panel only carries: kept in state.k (so a preset, a saved variation, Save as new and undo hold them), never a row, never a rebuild; pg.set(key, v, { commit }) changes one and o.onCarry(key, v) tells the page */
  const CARRY = Array.isArray(o.carry) ? o.carry : [];
  if (CARRY.length && !client.__carry) { const v0 = client.validate.bind(client); client.validate = (k) => { const r = v0(k); for (const c of CARRY) r[c] = k?.[c] ?? ''; return r; }; client.__carry = true; }
  const S0 = shorten(client.schema), SAVE = o.save ?? null, KEY = 'pg:' + client.id, presets = client.presets, names = Object.keys(presets), PERSIST = o.persist !== false, EXT = o.history === 'external';
  let scope = o.scope?.value ?? 'all';
  // A PRESET'S OWN PANEL: presets[p].panel = { main: [the knobs shown first, in order], hide: [knobs it never shows], knobs: { key: { range, plain, words, up, down } } (its own safe ranges and names) }; the rest of a knob's words stay the client's. Saved variations load as they were.
  const schemaOf = (p) => {
    const pn = presets[p]?.panel; if (!pn) return S0; const out = {};
    for (const [k, s] of Object.entries(S0)) { if (pn.hide?.includes(k)) continue; const x = { ...s, ...(pn.knobs?.[k] ?? {}) }; if (pn.knobs?.[k]) { delete x._short; shorten({ [k]: x }); } if (pn.main) { const i = pn.main.indexOf(k); if (i >= 0) x.main = i; else delete x.main; } out[k] = x; }
    return out;
  };
  let S = S0;
  const baseOf = (p) => client.validate({ ...(presets[p]?.knobs ?? {}), ...(presets[p]?.look ?? {}) });
  const kept = PERSIST ? ls.get(KEY, null) : null;
  let state = kept && presets[kept.preset] ? { preset: kept.preset, k: client.validate({ ...baseOf(kept.preset), ...kept.k }), from: kept.from ?? null } : { preset: o.preset && presets[o.preset] ? o.preset : names[0], k: null, from: null };
  state.k ??= baseOf(state.preset);
  const undo = [], redo = [], local = { thumbs: ls.get(KEY + ':thumbs', {}), saved: ls.get(KEY + ':saved', []), names: ls.get(KEY + ':names', {}), binned: ls.get(KEY + ':binned', []) };
  let fineOpen = ls.get(KEY + ':fine', {}), saved = [], more = ls.get(KEY + ':more', client.moreOpen === true), focus = null, openG = ls.get(KEY + ':open', undefined), folds = ls.get(KEY + ':folds', null), sugBase = null, rolls = 0, mapApi = null, mapOpen = false;

  // ---- the DOM
  if (!document.getElementById('pg-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'pg-css', textContent: CSS }));
  const el = document.createElement('section'); el.className = 'pg glass' + (o.side === 'right' ? ' pg-right' : ''); el.setAttribute('aria-label', (client.title ?? 'Playground') + ' controls');
  el.innerHTML = `<div class="pg-scroll"><div class="pg-head"><h2 class="pg-title"></h2><span class="pg-chip pg-build" hidden>Building</span><span class="pg-chip pg-fps"></span><span class="pg-chip pg-tris" title="Triangles in this element at the near tier"></span>
    <button type="button" class="ui-btn is-icon is-ghost is-sm pg-ic pg-i" aria-expanded="false" aria-label="About this preset">i</button>${o.onClose ? '<button type="button" class="ui-btn is-icon is-ghost is-sm pg-ic pg-x" aria-label="Close">×</button>' : ''}</div>${o.heading?.sub ? `<p class="pg-sub">${esc(o.heading.sub)}</p>` : ''}<p class="pg-words"></p>
    ${o.scope ? `<div class="pg-scope"><span>${esc(o.scope.label ?? 'Edit')}</span><div class="pg-seg ui-tabs is-sm is-fill" role="group" aria-label="${esc(o.scope.label ?? 'Edit')}">${o.scope.options.map(([v, l, t]) => `<button type="button" data-v="${esc(v)}" title="${esc(t ?? '')}" aria-pressed="${v === o.scope.value}">${esc(l)}</button>`).join('')}</div></div>` : ''}
    <div class="pg-seg pg-presets" role="group" aria-label="Preset"></div><div class="pg-rz"></div><div class="pg-knobs"></div><div class="pg-savedwrap"></div></div>
    ${o.view && !o.viewOut ? `<div class="pg-view"><span>${esc(o.view.label ?? 'View')}</span><div class="pg-seg ui-tabs is-sm is-fill" role="group" aria-label="${esc(o.view.label ?? 'View')}">${o.view.options.map(([v, l, t]) => `<button type="button" data-v="${esc(v)}" title="${esc(t ?? '')}">${esc(l)}</button>`).join('')}</div></div>` : ''}
    <div class="pg-acts">${EXT || o.bar ? '' : `<button type="button" class="ui-btn is-sm pg-undo" aria-keyshortcuts="Control+Z">${WORDS.undo}</button>`}${o.bar ? '' : `<button type="button" class="ui-btn is-sm pg-reset">${WORDS.reset}</button>`}${(o.actions ?? []).map((a, i) => `<button type="button" class="ui-btn is-sm pg-act" data-a="${i}" title="${esc(a.title ?? '')}">${esc(a.label)}</button>`).join('')}${o.map ? '<button type="button" class="ui-btn is-sm pg-map" aria-pressed="false">How it\'s built</button>' : ''}${o.saveButton === false ? '' : `<button type="button" class="ui-btn is-sm is-primary pg-save">${WORDS.save}</button>`}</div>`;   /* a page with its own Save in the bar passes saveButton: false; pg.save() stays */
  if (o.bar) { const f = el.querySelector('.pg-acts'); if (f && !f.children?.length) f.remove(); }   /* nothing left in the foot: no empty strip */
  (o.host ?? document.body).append(el);
  const $ = (s) => el.querySelector(s), dock = o.map ? Object.assign(document.createElement('aside'), { className: 'pg-dock glass' }) : null; if (dock) { dock.setAttribute('aria-label', 'How it\'s built'); (o.host ?? document.body).append(dock); }
  $('.pg-presets').innerHTML = names.map((n) => `<button type="button" data-p="${esc(n)}">${esc(n.charAt(0).toUpperCase() + n.slice(1))}</button>`).join('');
  $('.pg-presets').style.display = names.length > 1 && o.pills !== false ? '' : 'none';   /* o.pills === false: the family pills are the Library's to show */
  if (o.pills === false) $('.pg-presets').innerHTML = '';
  $('.pg-presets').addEventListener('click', (e) => { const b = e.target.closest('button[data-p]'); if (b && b.dataset.p !== state.preset) loadPreset(b.dataset.p); });
  /* the one shared Randomize (recipes/randomize.js) driven by this panel's own schema; one undo step through setMany; seed fields, curves, picture tiles and norandom knobs stay */
  const rzSpecs = () => specsFromSchema(S, state.k, shown);
  const rz = o.randomize === false ? null : randomizeBar({ specs: rzSpecs, apply: (patch) => setMany(patch), busy: () => !!inFlight || !!queued, colours: () => (o.colours ? { roll: (cur, n) => o.colours.roll(cur, n) } : null), store: PERSIST ? KEY + ':rz' : null });
  if (rz) $('.pg-rz').append(rz.el); else $('.pg-rz').remove();
  // the viewing switch (the light): the viewer's last choice, unless the page was opened with one
  const views = o.view?.options.map((x) => x[0]) ?? [];
  let viewNow = null;
  function setView(v, remember = false) { if (!views.includes(v)) v = views[0]; viewNow = v; for (const b of el.querySelectorAll('.pg-view button')) b.setAttribute('aria-pressed', b.dataset.v === v); o.view.set(v); if (remember) ls.set(KEY + ':view', v); return v; }
  if (o.view) { el.querySelector('.pg-view .pg-seg')?.addEventListener('click', (e) => { const b = e.target.closest('button[data-v]'); if (b) setView(b.dataset.v, true); }); setView(o.view.initial ?? ls.get(KEY + ':view', views[0])); }
  if (o.scope) el.querySelector('.pg-scope .pg-seg').addEventListener('click', (e) => { const b = e.target.closest('button[data-v]'); if (!b) return; scope = b.dataset.v; for (const x of el.querySelectorAll('.pg-scope button')) x.setAttribute('aria-pressed', x.dataset.v === scope); o.scope.set?.(scope); });
  $('.pg-x')?.addEventListener('click', () => o.onClose?.());
  $('.pg-i').addEventListener('click', (e) => { const on = $('.pg-words').classList.toggle('open'); e.currentTarget.setAttribute('aria-expanded', on); });

  const shown = (s) => matchesWhen(s.when,state.k);
  const pct = (s, v) => (clamp((v - s.range[0]) / ((s.range[1] - s.range[0]) || 1), 0, 1) * 100).toFixed(1), fmt = (s, v) => (typeof s.show === 'function' ? s.show(v) : s.int ? String(Math.round(v)) : (s.range[1] - s.range[0]) <= 0.12 ? (+v).toFixed(3) : (s.range[1] - s.range[0]) <= 12 ? (+v).toFixed(2) : (+v).toFixed(1));
  /** a drawn curve: the Recipe lab's editor on a copy of the value; a light preview while a point drags, the full build (and one undo step) on release */
  function curveOf(key, s) {
    const wrap = document.createElement('div'); wrap.className = 'pg-curve'; wrap.dataset.k = key; wrap.setAttribute('role', 'group'); wrap.setAttribute('aria-label', s.plain);
    if (!o.curveEditor || !Array.isArray(state.k[key])) { wrap.hidden = true; return wrap; }
    wrap.innerHTML = `<div class="pg-curve-name">${esc(s.plain)}</div>`;
    const cur = { [key]: JSON.parse(JSON.stringify(state.k[key])) }; let before = null;
    const ctx = { params: () => cur, knobs: () => state.k, base: () => baseOf(state.preset), esc, toast: (t) => console.info('[playground]', t), mark: (box, chg) => wrap.classList.toggle('chg', chg),
      info: (t) => (o.info ? o.info(`${s.words ?? ''}\n\n${t}`) : ''),
      onChange(final) {
        const v = JSON.parse(JSON.stringify(cur[key]));
        if (!final) { before ??= snap(); set(key, v, { preview: true }); return; }
        if (!before && same(v, state.k[key])) return;   // a click that moved nothing
        const b = before ?? snap(); before = null; set(key, v, { commit: true, before: b });
      } };
    wrap.append(o.curveEditor(ctx, key, { ...s, default: S[key]?.default ?? baseOf(state.preset)[key] })); return wrap;
  }
  /* the row's name is short (knob-labels.js); the long sentence sits behind its (i), opened inside the row so it pushes the rows below down */
  function rowOf(key, s) {
    const row = rowCore(key, s); if (rz && key !== 'seed' && !s.norandom && !s.tiles && s.type !== 'curve') rz.pin(row.querySelector(':scope > span:first-child'), key);
    if (!s.about || s.type === 'curve' || s.tiles) return row;
    const name = row.querySelector(':scope > span:first-child'); if (!name) return row;
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'pg-ri', textContent: 'i' }), n = Object.assign(document.createElement('small'), { className: 'pg-note', textContent: s.about, hidden: true });
    b.setAttribute('aria-label', 'About ' + s.plain); b.setAttribute('aria-expanded', 'false'); row.removeAttribute('title');
    b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); n.hidden = !n.hidden; b.setAttribute('aria-expanded', String(!n.hidden)); });
    name.append(b); row.append(n); return row;
  }
  /* a choice that names its pictures (s.tiles = { thumb(value) -> url | [urls] }) is a grid of square tiles with the short name under each, a search above when there are more than 12; one click sets it. A value with no picture shows a calm empty tile. */
  function tilesRow(key, s, v) {
    const row = document.createElement('div'), many = s.options.length > 12; row.className = 'pg-row pg-tilerow' + (!same(v, baseOf(state.preset)[key]) ? ' chg' : ''); row.dataset.k = key;
    row.innerHTML = `<span class="pg-tilehead">${esc(s.plain)}${many ? `<input type="search" class="pg-tilesearch" placeholder="Search ${s.options.length}" aria-label="Search ${esc(s.plain)}">` : ''}</span><div class="pg-tiles" role="group" aria-label="${esc(s.plain)}"></div>`;
    const grid = row.querySelector('.pg-tiles'), tiles = [];
    for (const [val, lab] of s.options) {
      const b = document.createElement('button'), art = document.createElement('span'), nm = document.createElement('span'), urls = [].concat(s.tiles.thumb(val) ?? []).filter(Boolean);
      b.type = 'button'; b.className = 'pg-tile'; b.dataset.v = val; b.title = lab; b.setAttribute('aria-pressed', String(String(val) === String(v))); art.className = 'pg-tile-art'; nm.className = 'pg-tile-nm'; nm.textContent = lab;
      if (urls.length) { const im = new Image(); im.loading = 'lazy'; im.decoding = 'async'; im.alt = ''; let i = 0; im.onerror = () => { if (++i < urls.length) im.src = urls[i]; else { im.remove(); art.classList.add('none'); } }; im.src = urls[0]; art.append(im); } else art.classList.add('none');
      b.append(art, nm); grid.append(b); tiles.push([b, (lab + ' ' + val).toLowerCase()]);
    }
    grid.addEventListener('click', (e) => { const b = e.target.closest('.pg-tile'); if (!b) return; for (const [t] of tiles) t.setAttribute('aria-pressed', String(t === b)); if (b.dataset.v !== String(state.k[key])) set(key, b.dataset.v, { commit: true }); });
    row.querySelector('.pg-tilesearch')?.addEventListener('input', (e) => { const q = e.target.value.trim().toLowerCase(); for (const [t, txt] of tiles) t.hidden = !!q && !txt.includes(q); });
    return row;
  }
  function rowCore(key, s) {
    if (s.type === 'curve') return curveOf(key, s);
    if (s.type === 'choice' && s.tiles) return tilesRow(key, s, state.k[key]);
    const v = state.k[key], row = document.createElement('label'), chg = !same(v, baseOf(state.preset)[key]); row.className = 'pg-row' + (chg ? ' chg' : ''); row.dataset.k = key; row.title = s.words ?? '';
    if (s.toggle) {   /* a 0/1 knob that gates others (Branching) is a real switch; the knobs it gates show only while it is on (when) */
      row.className += ' wide'; row.innerHTML = `<span>${esc(s.plain)}</span><button type="button" class="pg-tog" role="switch" aria-checked="${+v ? 'true' : 'false'}" aria-label="${esc(s.plain)}"></button>`;
      row.querySelector('.pg-tog').addEventListener('click', () => set(key, +state.k[key] ? 0 : 1, { commit: true })); return row;
    }
    if (s.type === 'choice' && s.options.length > 6) {
      row.className += ' wide'; row.innerHTML = `<span>${esc(s.plain)}</span><select aria-label="${esc(s.plain)}">${s.options.map(([val, lab]) => `<option value="${esc(val)}"${String(val) === String(v) ? ' selected' : ''}>${esc(lab)}</option>`).join('')}</select>`;
      row.querySelector('select').addEventListener('change', (e) => { if (e.target.value !== String(state.k[key])) set(key, e.target.value, { commit: true }); });
      return row;
    }
    if (s.type === 'choice') {
      row.className += ' wide'; row.innerHTML = `<span>${esc(s.plain)}</span><span class="pg-seg ui-tabs is-sm is-wrap" role="group" style="margin:0">${s.options.map(([val, lab]) => `<button type="button" data-v="${esc(val)}" aria-pressed="${val === v}">${esc(lab)}</button>`).join('')}</span>`;
      row.querySelector('.pg-seg').addEventListener('click', (e) => { const b = e.target.closest('button[data-v]'); if (b && b.dataset.v !== state.k[key]) set(key, b.dataset.v, { commit: true }); });
      return row;
    }
    if (s.type === 'colour') {
      row.className += ' wide'; row.innerHTML = `<span>${esc(s.plain)}</span><input type="color" value="${esc(v)}" aria-label="${esc(s.plain)}">`; const inp = row.querySelector('input'); let before = null;
      inp.addEventListener('input', () => { before ??= snap(); state.k[key] = inp.value; client.live?.(state.k); });
      inp.addEventListener('change', () => { const b = before ?? snap(); before = null; sugBase = null; set(key, inp.value, { commit: true, before: b }); });
      return row;
    }
    const step = s.int ? 1 : (s.range[1] - s.range[0]) / 200;
    row.innerHTML = `<span>${esc(s.plain)}</span><input type="range" min="${s.range[0]}" max="${s.range[1]}" step="${step}" value="${v}" style="--p:${pct(s, v)}%" aria-label="${esc(s.plain)}" aria-description="${esc(s.words ?? '')}"><output>${fmt(s, v)}</output>`;
    const inp = row.querySelector('input'), out = row.querySelector('output'); let before = null;
    const grab = () => { before ??= snap(); };
    inp.addEventListener('pointerdown', grab); inp.addEventListener('keydown', grab);
    inp.addEventListener('input', () => { grab(); const val = s.int ? Math.round(+inp.value) : +inp.value; out.textContent = fmt(s, val); inp.style.setProperty('--p', pct(s, val) + '%'); set(key, val, { preview: true }); });
    inp.addEventListener('change', () => { const b = before ?? snap(); before = null; set(key, s.int ? Math.round(+inp.value) : +inp.value, { commit: true, before: b }); });
    return row;
  }
  /** several knobs as ONE undo step (a palette, a suggestion, a roll): shown, kept, built (the live ones just repaint) */
  function setMany(patch) {
    const b = snap(), next = client.validate({ ...state.k, ...patch }); if (same(b.k, next)) return; push(b); state.k = next; state.from = null;
    if (Object.keys(patch).every((k) => S[k]?.live || client.liveKeys?.includes(k)) && !client.rekey?.(state.k)) client.live?.(state.k); else schedule(false);
    keep(); renderHead(); renderKnobs(); emit(b, 'set');
  }
  /** the colour section's tools (o.colours from the page: palettes(), fromPalette(id, cur), suggest(cur, n), roll(cur, n)): a Library palette pick, Suggest as swatch rows, a seeded dice */
  function coloursBlock(ck) {
    const T = o.colours, cur = () => Object.fromEntries(ck.map((k) => [k, state.k[k] ?? S[k].default ?? baseOf(state.preset)[k] ?? '#808080'])), w = document.createElement('div'); w.className = 'pg-cols';
    const ps = T.palettes?.() ?? [];
    if (ps.length) { const r = document.createElement('label'); r.className = 'pg-row wide'; r.innerHTML = `<span>Palette</span><select aria-label="Library palette"><option value="">Pick a palette</option>${ps.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select>`; r.querySelector('select').onchange = (e) => { const patch = e.target.value ? T.fromPalette(e.target.value, cur()) : null; if (patch) setMany(patch); }; w.append(r); }
    sugBase ??= cur();
    const h = document.createElement('div'); h.className = 'pg-colh'; h.innerHTML = `<span>Suggest</span><button type="button" class="ui-btn is-icon is-ghost is-sm pg-ic" aria-label="Randomise the colours" title="Roll a harmonious palette; roll again for another, Undo goes back">${DICE}</button>`;
    h.querySelector('button').onclick = () => { const r = T.roll(sugBase, rolls++); setMany(r.patch); }; w.append(h);
    const g = document.createElement('div'); g.className = 'pg-sug';
    for (const s of T.suggest?.(sugBase, 6) ?? []) { const b = document.createElement('button'); b.type = 'button'; b.className = 'pg-sw'; b.title = s.name; b.setAttribute('aria-label', 'Apply ' + s.name); b.innerHTML = ck.map((k) => `<b style="background:${esc(s.patch[k] ?? state.k[k])}"></b>`).join(''); b.onclick = () => setMany(s.patch); g.append(b); }
    w.append(g); return w;
  }
  function renderKnobs() {
    S = schemaOf(state.preset);   // this preset's own sliders, ranges and names
    client.partHighlight?.(-1);   /* a redraw clears the soft highlight; the Look section sets it again if a part is picked */
    const host = $('.pg-knobs'); host.innerHTML = ''; if (!host._sl) { host._sl = true; host.addEventListener('click', (e) => { if (e.target.closest('.rz-pin:not(.pg-sl)')) queueMicrotask(() => { for (const b of host.querySelectorAll('.pg-sl')) { const ks = sectionKeys(S, b.dataset.g, shown); b.setAttribute('aria-pressed', String(ks.length > 0 && ks.every((k) => rz.locks.has(k)))); } }); }, true); }
    const groups = client.groups ?? [['', '']];
    const keys = Object.keys(S).filter((k) => k !== 'seed' && shown(S[k]));
    if (focus) {
      const st = client.steps.find((x) => x.id === focus), f = document.createElement('div'); f.className = 'pg-focus';
      f.innerHTML = `<b>${esc(st.title)}</b><button type="button" class="ui-chip pg-chip" style="cursor:pointer">All knobs</button>`; f.querySelector('button').onclick = () => setFocus(null); host.append(f);
      for (const k of st.keys) if (S[k] && shown(S[k])) host.append(rowOf(k, S[k]));
    } else {
      const pins = pinnedOf(S, keys), main = keys.filter((k) => S[k].main != null && !pins.includes(k)).sort((a, b) => S[a].main - S[b].main), rest = keys.filter((k) => S[k].main == null && !S[k].fine && !pins.includes(k)), fines = keys.filter((k) => S[k].fine && !pins.includes(k)), order = more ? [...main, ...rest] : main;
      const ck = o.colours ? keys.filter((k) => S[k].type === 'colour') : [], cg = ck.length ? (S[ck[0]].group ?? '') : null, base = baseOf(state.preset);
      const secs = groups.map(([g, name, custom]) => ({ g, name, custom, ks: order.filter((k) => (S[k].group ?? '') === g).sort((a, b) => (S[a].subAt ?? -1) - (S[b].subAt ?? -1)), fk: fines.filter((k) => (S[k].group ?? '') === g) })).filter((x) => x.ks.length || x.fk.length || (x.g === cg && ck.length) || x.custom);   /* a group with a third flag is the client's own (groupExtra draws it) */
      const named = secs.filter((x) => x.name), eff = openG === null ? null : named.some((x) => x.g === openG) ? openG : named[0]?.g;
      /* folds = { group: open } per item (KEY), the first section open by default */
      const isOpen = (g) => (folds && g in folds ? !!folds[g] : g === eff), setOpen = (g, v) => { folds = { ...Object.fromEntries(named.map((x) => [x.g, isOpen(x.g)])), [g]: v }; ls.set(KEY + ':folds', folds); renderKnobs(); };
      if (named.length > 1) { const fa = document.createElement('button'); fa.type = 'button'; fa.className = 'ui-btn is-sm is-ghost pg-more pg-foldall'; const anyOpen = named.some((x) => isOpen(x.g)); fa.textContent = anyOpen ? 'Fold all' : 'Unfold all'; fa.setAttribute('aria-label', fa.textContent + ' sections'); fa.onclick = () => { folds = Object.fromEntries(named.map((x) => [x.g, !anyOpen])); ls.set(KEY + ':folds', folds); renderKnobs(); }; host.append(fa); }
      if (pins.length) { const pw = document.createElement('div'); pw.className = 'pg-pin'; for (const k of pins) pw.append(rowOf(k, S[k])); host.append(pw); }   /* pinned above the sections, never folded */
      for (const x of secs) {
        const body = x.name ? document.createElement('div') : host;
        if (x.name) {
          const nChg = [...x.ks, ...x.fk].filter((k) => !same(state.k[k], base[k])).length, open = isOpen(x.g), h = document.createElement('button'), hw = document.createElement('div'); h.type = 'button'; h.className = 'pg-sec'; h.setAttribute('aria-expanded', open); hw.className = 'pg-sech';
          h.innerHTML = `${esc(x.name)}${nChg ? `<i title="${nChg} changed">${nChg}</i>` : ''}`; h.onclick = () => setOpen(x.g, !open); hw.append(h); host.append(hw);
          /* each section's own dice (its unlocked knobs only, one undo step) and lock-all (pins every knob of it; the global Randomize skips them); the global dice and the per-knob pins work as before */
          const sk = rz ? sectionKeys(S, x.g, shown) : [];
          if (sk.length) {
            const dice = document.createElement('button'), lock = document.createElement('button'); dice.type = lock.type = 'button'; dice.className = 'ui-btn is-icon is-ghost is-sm pg-ic pg-sd'; dice.innerHTML = DICE; dice.setAttribute('aria-label', 'Randomise ' + x.name); dice.title = 'Randomise this section only; pinned knobs stay';
            dice.onclick = () => { if (inFlight || queued) return; const patch = sectionPatch(S, state.k, x.g, { shown, amount: rz.amount, seed: newSeed(), locks: rz.locks, colours: o.colours ? { roll: (cur, n) => o.colours.roll(cur, n) } : null }); if (Object.keys(patch).length) setMany(patch); };
            lock.className = 'rz-pin pg-sl'; lock.dataset.g = x.g; lock.innerHTML = PIN; lock.title = 'Keep every knob of this section when randomizing'; lock.setAttribute('aria-label', 'Keep all of ' + x.name + ' when randomizing'); lock.setAttribute('aria-pressed', String(sk.every((k) => rz.locks.has(k))));
            lock.onclick = () => { const all = sk.every((k) => rz.locks.has(k)); for (const k of sk) all ? rz.locks.delete(k) : rz.locks.add(k); rz.keep(); renderKnobs(); };
            hw.append(dice, lock);
          }
          if (!open) continue; body.className = 'pg-secb'; host.append(body);
        }
        let lastSub = null; for (const k of x.ks) { if (S[k].sub && S[k].sub !== lastSub) { lastSub = S[k].sub; body.append(Object.assign(document.createElement('p'), { className: 'pg-subh', textContent: lastSub })); } body.append(rowOf(k, S[k])); }
        if (x.fk.length) {   /* the expert knobs of a section, folded under it (nothing waits behind a global More on a sectioned item) */
          const fo = !!fineOpen[x.g], fb = document.createElement('button'), nf = x.fk.filter((k) => !same(state.k[k], base[k])).length; fb.type = 'button'; fb.className = 'pg-fine'; fb.setAttribute('aria-expanded', fo); fb.innerHTML = `Fine tuning${nf ? `<i title="${nf} changed">${nf}</i>` : ''}`; fb.onclick = () => { fineOpen = { ...fineOpen, [x.g]: !fo }; ls.set(KEY + ':fine', fineOpen); renderKnobs(); }; body.append(fb);
          if (fo) { const fw = document.createElement('div'); fw.className = 'pg-fineb'; let ls2 = null; for (const k of x.fk.sort((a, b) => (S[a].subAt ?? -1) - (S[b].subAt ?? -1))) { if (S[k].sub && S[k].sub !== ls2) { ls2 = S[k].sub; fw.append(Object.assign(document.createElement('p'), { className: 'pg-subh', textContent: ls2 })); } fw.append(rowOf(k, S[k])); } body.append(fw); }
        }
        client.groupExtra?.(x.g, body, state.k, { set, snap, get: () => state.k });   /* a client may add a readout to a section */
        if (x.g === cg && ck.length) { try { body.append(coloursBlock(ck)); } catch (e) { console.warn('[playground] colour tools:', e?.message ?? e); } }   /* a colour tool that cannot read a knob leaves its own block out, never the panel */
      }
      if (rest.length || more) { const mb = document.createElement('button'); mb.type = 'button'; mb.className = 'ui-btn is-sm is-ghost pg-more'; mb.setAttribute('aria-expanded', more); mb.textContent = more ? 'Fewer knobs' : `More (${rest.length})`; mb.onclick = () => { more = !more; ls.set(KEY + ':more', more); renderKnobs(); }; host.append(mb); }
    }
    if (S.seed) {
      const row = document.createElement('div'); row.className = 'pg-row wide'; row.innerHTML = `<span>${esc(S.seed.plain)}</span><span class="pg-seed"><input type="number" min="1" max="9999" step="1" value="${state.k.seed ?? 1}" aria-label="Seed"><button type="button" class="ui-btn is-icon is-ghost is-sm pg-ic" aria-label="Another seed" title="A random variation">${DICE}</button><button type="button" class="pg-next" title="The next variation (seed + 1)">Next</button></span>`;   /* Next steps through the variations in order */
      const inp = row.querySelector('input'); inp.addEventListener('change', () => set('seed', clamp(Math.round(+inp.value || 1), 1, 9999), { commit: true }));
      row.querySelector('.pg-ic').onclick = () => set('seed', 1 + Math.floor(Math.random() * 9999), { commit: true });
      row.querySelector('.pg-next').onclick = () => set('seed', ((state.k.seed ?? 1) % 9999) + 1, { commit: true }); host.append(row);
    }
  }
  /* the history as the page's bar reads it */
  let isChanged = false;
  const hist = { undo: () => undoLast(), redo: () => redoLast(), reset: () => (o.onReset ? o.onReset() : reset()), more: () => moreLike(), get canUndo() { return undo.length > 0; }, get canRedo() { return redo.length > 0; }, get changed() { return isChanged; } };
  if (o.history !== false) el.__history = hist;
  const tell = () => { if (o.history === false) return; try { el.dispatchEvent?.(new CustomEvent('pg-history', { bubbles: true, detail: hist })); } catch { /* no events here (Node) */ } };
  function renderHead() {
    const base = baseOf(state.preset), changed = !same({ ...state.k }, base), cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
    $('.pg-title').textContent = o.heading?.title ? o.heading.title + (changed ? ', edited' : '') : state.from ? cap(state.from) : cap(state.preset) + (changed ? ', edited' : ''); $('.pg-title').title = $('.pg-title').textContent;
    const T = $('.pg-title'), words = presets[state.preset]?.words ?? ''; $('.pg-words').textContent = T.textContent.length > 30 && !words.startsWith(T.textContent) ? T.textContent + (words ? '\n' + words : '') : words;   /* a name the head cuts short is whole here */
    for (const b of $('.pg-presets').children) b.setAttribute('aria-pressed', b.dataset.p === state.preset);
    if ($('.pg-undo')) $('.pg-undo').disabled = !undo.length; if ($('.pg-reset')) $('.pg-reset').disabled = !changed;
    isChanged = changed; tell();
  }
  const render = () => { renderHead(); renderKnobs(); renderSaved(); };

  // ---- state, undo, autosave
  const snap = () => ({ preset: state.preset, k: { ...state.k }, from: state.from });
  const keep = () => (PERSIST ? ls.set(KEY, { preset: state.preset, k: state.k, from: state.from, at: Date.now() }) : false);
  const emit = (before, kind) => { if (EXT && !same(before.k, state.k)) o.onCommit?.({ before: { ...before.k }, after: { ...state.k }, kind }); };
  function set(key, value, { commit = false, preview = false, before = null } = {}) {
    const b = commit ? (before ?? snap()) : null; if (commit) { if (!same(b.k, { ...state.k, [key]: value }) || b.preset !== state.preset) push(b); }
    if (CARRY.includes(key)) { state.k = client.validate({ ...state.k, [key]: value }); if (commit) { state.from = null; keep(); renderHead(); emit(b, 'set'); } o.onCarry?.(key, state.k[key]); return; }
    const whenBefore = Object.keys(S).filter((k) => S[k].when).map((k) => shown(S[k])).join();
    state.k = client.validate({ ...state.k, [key]: value }); if (commit) state.from = null;
    if ((S[key]?.live || client.liveKeys?.includes(key)) && !client.rekey?.(state.k)) { client.live?.(state.k); if (commit) { keep(); renderHead(); emit(b, 'set'); } return; }   /* client.rekey: a live knob whose change needs a new shader (the first surface layer) rebuilds once */
    if (preview) { schedule(true, key); return; }
    if (commit) { keep(); renderHead(); emit(b, 'set'); if (whenBefore !== Object.keys(S).filter((k) => S[k].when).map((k) => shown(S[k])).join() || S[key]?.type === 'choice') renderKnobs(); else syncRows(); schedule(false); }
  }
  const push = (b) => { undo.push(b); if (undo.length > 60) undo.shift(); redo.length = 0; };
  function syncRows() { const base = baseOf(state.preset); for (const r of el.querySelectorAll('.pg-row[data-k]')) r.classList.toggle('chg', !same(state.k[r.dataset.k], base[r.dataset.k]));
    for (const c of el.querySelectorAll('.pg-curve .curve')) c.refresh?.(); }   /* a curve drawn in true proportions follows the Height and Radius it is drawn by */
  function restore(s, { frame = false } = {}) { const prev = snap(), p = state.preset; state = { preset: s.preset, k: client.validate({ ...s.k }), from: s.from ?? null }; keep(); render(); schedule(false, null, frame || p !== s.preset); emit(prev, 'preset'); }
  /* one stack: a step is a snapshot of the knobs, or another tool's own { cmd: { label, undo, redo } } */
  function undoLast() { const s = undo.pop(); if (!s) return; if (s.cmd) { redo.push(s); s.cmd.undo(); renderHead(); return; } redo.push(snap()); restore(s); }
  function redoLast() { const s = redo.pop(); if (!s) return; if (s.cmd) { undo.push(s); s.cmd.redo(); renderHead(); return; } undo.push(snap()); restore(s); }
  function pushStep(cmd) { push({ cmd }); renderHead(); }
  function undoStep(cmd) { const i = undo.findLastIndex((s) => s.cmd === cmd); if (i < 0) return false; undo.splice(i, 1); redo.length = 0; cmd.undo(); renderHead(); return true; }
  function moreLike() { const p = randomPatch(rzSpecs(), { amount: 'subtle', seed: newSeed(), locks: rz?.locks ?? null, colours: o.colours ? { roll: (cur, n) => o.colours.roll(cur, n) } : null }); if (S.seed && 'seed' in state.k) p.seed = newSeed(); setMany(p); }
  function reset() { push(snap()); restore({ preset: state.preset, k: baseOf(state.preset), from: null }); }
  function loadPreset(p) { push(snap()); focus = null; sugBase = null; restore({ preset: p, k: baseOf(p), from: null }, { frame: true }); }
  const onKey = (e) => { if (!(e.ctrlKey || e.metaKey) || e.defaultPrevented || e.target.closest?.('input[type=number], input[type=text], input[type=search], textarea, [contenteditable]')) return; const k = String(e.key).toLowerCase(), back = k === 'z' && !e.shiftKey, fwd = (k === 'z' && e.shiftKey) || k === 'y'; if (!back && !fwd) return; e.preventDefault(); if (back) undoLast(); else redoLast(); };
  if (!EXT && o.history !== false) addEventListener('keydown', onKey);
  if ($('.pg-undo')) $('.pg-undo').onclick = undoLast; if ($('.pg-reset')) $('.pg-reset').onclick = hist.reset;
  for (const b of el.querySelectorAll('.pg-act')) b.addEventListener('click', () => o.actions[+b.dataset.a]?.fn?.());

  // ---- building: previews while dragging (latest wins, one at a time), the full build on release (a newer one aborts it)
  let gen = 0, fullG = 0, appliedG = 0, inFlight = null, queued = null, fullCtl = null, buildT = 0, chipT = 0;
  const chip = (on) => { clearTimeout(chipT); if (on) chipT = setTimeout(() => { $('.pg-build').hidden = false; }, 160); else $('.pg-build').hidden = true; };
  function schedule(preview, holding = null, frame = false) {
    const job = { preview, holding, frame, k: { ...state.k }, g: ++gen };
    if (!preview) { fullG = job.g; fullCtl?.abort(); fullCtl = null; clearTimeout(buildT); queued = null; run(job); return; }
    fullCtl?.abort(); fullCtl = null; queued = job; if (!inFlight) { clearTimeout(buildT); buildT = setTimeout(() => { const j = queued; queued = null; if (j) run(j); }, 16); }
  }
  async function run(job) {
    const ctl = new AbortController(); if (!job.preview) fullCtl = ctl; inFlight = job; chip(true);
    // a slow client draws a coarse pass of the same element first (partial), and stops when a newer value waits (stale)
    try { const r = await client.build(job.k, { preview: job.preview, holding: job.holding, frame: job.frame, signal: ctl.signal,
      stale: () => !!queued, partial: (p) => { if (job.g > appliedG && job.g >= fullG) p?.apply?.(); } });
      if (job.g > appliedG && job.g >= fullG) { appliedG = job.g; r?.apply?.(); } if (!job.preview && job.g === gen) { last = r; trisChip(r?.tris); } }
    catch (e) { if (e?.name !== 'AbortError') console.warn('[playground] build:', e?.message ?? e); }
    finally { if (inFlight === job) inFlight = null; if (fullCtl === ctl) fullCtl = null; if (queued) { const j = queued; queued = null; run(j); } else if (!fullCtl) chip(false); if (!job.preview && job.g === gen) settle?.(); }
  }
  /* the element's triangle count as a chip beside the fps, so a heavy tree reads at a glance */
  const trisChip = (n) => { const c = $('.pg-tris'); if (c) c.textContent = n > 0 ? (n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : Math.round(n / 1e3) + 'k') + ' tris' : ''; };
  let last = null, settle = null; const ready = new Promise((res) => { settle = () => { settle = null; res(); }; });

  // ---- presets: saved to the Library as variations of the component (drafts with their base and words), thumbnails beside; this browser keeps them when the Library is away
  const compOf = (p) => presets[p]?.component ?? null, catOf = (c) => Object.values(presets).find((p) => p.component === c)?.category ?? 'component', thumbUrl = (c, v) => (v.thumb && SAVE ? `${SAVE}/library/f/${catOf(c)}/${encodeURIComponent(c)}/${encodeURIComponent(v.thumb)}` : local.thumbs[c + '/' + v.name] ?? '');
  async function loadSaved() {
    const comps = [...new Set(names.map(compOf).filter(Boolean))], out = [];
    for (const c of comps) {
      let a = null; if (SAVE) try { const r = await fetch(`${SAVE}/library/${encodeURIComponent(c)}`, { cache: 'no-store' }); if (r.ok) a = await r.json(); } catch { /* the Library is away: this browser's list */ }
      for (const [name, v] of Object.entries(a?.variations ?? {})) if (String(v.by ?? '').startsWith('playground') && !local.binned.includes(c + '/' + name)) out.push({ component: c, name, shown: local.names[c + '/' + name] ?? name, base: v.base ?? null, knobs: v.knobs, thumb: thumbUrl(c, { name, thumb: v.thumb }), at: v.at, scope: v.scope === 'this one' ? 'one' : 'all' });
    }
    for (const v of local.saved) if (!out.some((x) => x.component === v.component && x.name === v.name) && !local.binned.includes(v.component + '/' + v.name)) out.push({ ...v, where: 'browser', shown: local.names[v.component + '/' + v.name] ?? v.name, thumb: local.thumbs[v.component + '/' + v.name] ?? '' });
    saved = out.sort((a, b) => String(b.at).localeCompare(String(a.at))); renderSaved();
  }
  function renderSaved() {
    const w = $('.pg-savedwrap');
    /* o.saved === false keeps the list out of the panel; the variations are still saved to the Library, one link goes there */
    if (o.saved === false) { const href = o.libraryHref?.(compOf(state.preset), state.preset); w.innerHTML = href ? `<p class="pg-lib"><a href="${esc(href)}" title="This item with all its variations, in the Library">See in Library${saved.length ? ' (' + saved.length + ' saved)' : ''}</a></p>` : ''; return; }
    w.innerHTML = `<div class="pg-grp"><span>Saved</span><span>${saved.length || ''}</span></div>` + (saved.length ? '' : '<p class="pg-empty">Save keeps the tree as it is now, named for what you changed.</p>');
    if (!saved.length) return; const g = document.createElement('div'); g.className = 'pg-saved'; w.append(g);
    for (const v of saved) {
      const c = document.createElement('div'); c.className = 'pg-card' + (state.from === v.shown ? ' on' : '');
      c.innerHTML = `<button type="button" class="pg-pic" aria-label="Load ${esc(v.shown)}">${v.thumb ? `<img alt="" src="${esc(v.thumb)}" loading="lazy">` : ''}</button><span class="pg-name" contenteditable="plaintext-only" spellcheck="false" role="textbox" aria-label="Name">${esc(v.shown)}</span><button type="button" class="pg-bin" aria-label="Bin ${esc(v.shown)}">×</button>`;
      c.querySelector('.pg-pic').onclick = () => loadSavedOne(v);
      const nm = c.querySelector('.pg-name'); nm.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); nm.blur(); } else if (e.key === 'Escape') { nm.textContent = v.shown; nm.blur(); } });
      nm.addEventListener('blur', () => { const t = nm.textContent.trim().slice(0, 80); if (t && t !== v.shown) rename(v, t); else nm.textContent = v.shown; });
      const bin = c.querySelector('.pg-bin'); let askT = 0;
      bin.onclick = () => { if (!bin.classList.contains('ask')) { bin.classList.add('ask'); bin.textContent = 'Bin?'; askT = setTimeout(() => { bin.classList.remove('ask'); bin.textContent = '×'; }, 3000); return; } clearTimeout(askT); binOne(v); };
      g.append(c);
    }
  }
  function loadSavedOne(v) { const p = v.base && presets[v.base] ? v.base : names.find((n) => compOf(n) === v.component) ?? state.preset; push(snap()); restore({ preset: p, k: { ...baseOf(p), ...(client.restore ? client.restore(v.knobs, p) : v.knobs) }, from: v.shown }, { frame: p !== state.preset }); }   // client.restore: a saved variation's missing knobs as they were when it was saved (a preset changed since)
  const post = async (path, body) => { if (!SAVE) return null; try { const r = await fetch(SAVE + path, { method: 'POST', body: JSON.stringify(body) }); return r.ok ? await r.json() : null; } catch { return null; } };
  async function rename(v, to) {
    const r = await post('/recipes/variation/rename', { component: v.component, category: catOf(v.component), name: v.name, to });
    if (r?.saved) { v.name = r.name ?? to; } else { local.names[v.component + '/' + v.name] = to; ls.set(KEY + ':names', local.names); }
    if (state.from === v.shown) state.from = to; v.shown = to; keep(); renderHead();
  }
  async function binOne(v) {
    const r = await post('/recipes/variation/bin', { component: v.component, category: catOf(v.component), name: v.name });
    if (!r?.binned) { local.binned.push(v.component + '/' + v.name); ls.set(KEY + ':binned', local.binned); }
    saved = saved.filter((x) => x !== v); renderSaved();
  }
  /** one click: named for what differs from the base preset, a thumbnail of the view, into the Library (a draft variation with its base) or this browser */
  async function save(asked = '') {
    if (client.canSave) { const why = await client.canSave(state.k); if (why) throw new Error(why); }   /* an element may say a save could not be placed */
    const base = baseOf(state.preset), words = differenceWords(S, base, state.k), stem = `${state.preset}, ${words.length ? words.join(', ') : state.k.seed !== base.seed ? 'seed ' + state.k.seed : 'as it is'}`.slice(0, 74);
    const plain = (t) => String(t).replace(/[^\w ,.:;'()+-]/g, ''), taken = new Set(saved.flatMap((v) => [plain(v.shown), plain(v.name)])); let name = asked || stem; for (let i = 2; taken.has(plain(name)); i++) name = `${asked || stem} (${i})`;   /* compared as the Library keeps names (plain letters), or "Caf\u00e9 chair, taller" saved twice was written over */
    let thumb = ''; try { thumb = client.snapshot?.(240, 180) ?? ''; } catch (e) { console.warn('[playground] thumbnail:', e?.message ?? e); }
    const c = compOf(state.preset), body = { component: c, name, words: `${presets[state.preset]?.words ?? state.preset}; changed: ${words.join(', ') || 'nothing but the seed'}`, knobs: state.k, scope: scope === 'one' ? 'one' : 'all', category: presets[state.preset]?.category ?? 'component', from: 'playground (' + client.id + ')', base: state.preset, status: 'draft', thumb };
    const r = c ? await post('/recipes/variation', body) : null; if (r?.name) name = r.name;   /* the Library numbers a name that is taken */
    const rec = { component: c, name, shown: name, base: state.preset, knobs: { ...state.k }, at: new Date().toISOString() };
    if (r?.thumb) rec.thumb = thumbUrl(c, { name, thumb: r.thumb }); else { rec.thumb = thumb; local.thumbs[c + '/' + name] = thumb; ls.set(KEY + ':thumbs', local.thumbs); }
    if (!r?.saved) { local.saved.push({ component: c, name, base: state.preset, knobs: rec.knobs, at: rec.at }); ls.set(KEY + ':saved', local.saved.slice(-200)); }
    rec.where = r?.saved ? 'library' : 'browser'; saved.unshift(rec); state.from = name; keep(); renderHead(); renderSaved();
    const b = $('.pg-save'); if (b) b.textContent = r?.saved ? 'Saved' : 'Kept here'; if (b) setTimeout(() => { b.textContent = WORDS.save; }, 1600);
    return rec;
  }
  if ($('.pg-save')) $('.pg-save').onclick = () => save();

  // ---- the map docked beside: the steps as nodes, a node's knobs fill the panel
  function graph() {
    const st = client.steps ?? [], col = new Map(), by = new Map(st.map((s) => [s.id, s])), colOf = (s) => (col.has(s.id) ? col.get(s.id) : (col.set(s.id, 0), col.set(s.id, s.ins.length ? 1 + Math.max(...s.ins.map((i) => colOf(by.get(i)))) : 0), col.get(s.id)));
    const nodes = st.map((s) => ({ id: 'step:' + s.id, kind: 'scatter', fam: 'scatter', col: colOf(s), title: s.title, sub: 'Op', info: s.words, basic: true, params: [{ k: 'w', label: 'In words', v: s.words, type: 'para' }, ...s.keys.filter((k) => S[k] && k in state.k && S[k].type !== 'curve').map((k) => ({ k, label: S[k].plain, v: state.k[k] }))] }));
    const edges = st.flatMap((s) => s.ins.map((i) => ({ a: 'step:' + i, b: 'step:' + s.id, fam: 'scatter' })));
    const end = st.filter((s) => !st.some((x) => x.ins.includes(s.id))), maxc = Math.max(0, ...nodes.map((n) => n.col));
    nodes.push({ id: 'out', kind: 'family', fam: 'out', col: maxc + 1, title: state.from ?? state.preset, sub: 'Result', info: presets[state.preset]?.words ?? '', params: [] });
    for (const s of end) edges.push({ a: 'step:' + s.id, b: 'out', fam: 'out' });
    return { nodes, edges, meta: { kind: 'built', title: client.title ?? client.id, info: presets[state.preset]?.words ?? '' } };
  }
  function setFocus(id) { focus = id && client.steps?.some((s) => s.id === id) ? id : null; renderKnobs(); if (focus) el.querySelector('.pg-scroll').scrollTop = 0; }
  async function toggleMap(on = !mapOpen) {
    mapOpen = on; const b = $('.pg-map'); b?.setAttribute('aria-pressed', on); dock.classList.toggle('open', on); o.onDock?.(on ? dock.getBoundingClientRect().width + 16 : 0);
    if (on && !mapApi) { try { mapApi = await o.map(dock, graph(), (n) => setFocus(n?.id?.startsWith('step:') ? n.id.slice(5) : null)); } catch (e) { console.warn('[playground] map:', e?.message ?? e); } }
    else if (on) mapApi?.setGraph?.(graph());
    if (!on) setFocus(null);
  }
  $('.pg-map')?.addEventListener('click', () => toggleMap());

  // ---- fps chip, first build, the saved list
  const fpsT = setInterval(() => { const f = client.fps?.(); $('.pg-fps').textContent = f ? Math.round(f) + ' fps' : ''; }, 500);
  render(); if (o.quiet) settle?.(); else schedule(false, null, true); loadSaved();
  const api = { get state() { return { preset: state.preset, k: { ...state.k }, from: state.from }; }, set, load: loadPreset, save, get saved() { return saved.map(({ component, name, shown, base, knobs, thumb, where, scope }) => ({ component, category: catOf(component), scope, name, shown, base, knobs, thumb: thumb ? thumb.slice(0, 80) : '', where })); },
    loadSaved: (i) => loadSavedOne(saved[i]), view: (v) => (o.view ? setView(v, true) : null), refreshSaved: loadSaved, undo: undoLast, redo: redoLast, reset, more: moreLike, history: hist, pushStep, undoStep, get views() { return o.view ? { label: o.view.label ?? 'View', options: o.view.options, value: viewNow, set: (v) => setView(v, true) } : null; }, focus: setFocus, map: toggleMap, graph, ready, get building() { return !!inFlight || !!queued; }, get last() { return last; }, get mapView() { return mapApi; }, el, dock,
    /* shown, kept, nothing built (the scene already shows them) */
    sync(k) { state = { ...state, k: client.validate({ ...k }), from: null }; keep(); render(); },
    get scope() { return scope; },
    destroy() { clearInterval(fpsT); removeEventListener('keydown', onKey); el.remove(); dock?.remove(); mapApi?.close?.(); } };
  return api;
}
