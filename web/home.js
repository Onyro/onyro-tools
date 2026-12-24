// home.js: the front page: the tools (tools.json), the variations (variations.json), what this visitor saved, the credits (credits.json)
import { canDraw } from '/site.js'; import * as saves from '/my-saves.js';
const $ = (id) => document.getElementById(id), json = (u) => fetch(u).then((r) => (r.ok ? r.json() : Promise.reject(new Error(u))));
const make = (tag, o = {}, ...kids) => { const e = Object.assign(document.createElement(tag), o); e.append(...kids); return e; };
function tile({ url, picture, name, line }, big = false) {
  const img = picture ? [make('img', { src: picture, alt: '', loading: 'lazy', decoding: 'async', width: 400, height: 300 })] : [];
  return make('a', { className: 'tile', href: url }, make('span', { className: 'pic' }, ...img), make('b', { textContent: name, title: big ? '' : name }), ...(line ? [make('span', { className: 'l', textContent: line })] : []));
}
canDraw().then((ok) => { $('nogpu').hidden = ok; });
const tools = await json('/tools.json');
for (const g of [...new Set(tools.map((t) => t.group))]) $('tools').append(make('section', {}, make('h2', { textContent: g }), make('div', { className: 'grid' }, ...tools.filter((t) => t.group === g).map((t) => tile(t, true)))));

const made = await json('/variations.json'), nameOf = (of) => tools.find((t) => t.url.endsWith('play=' + of))?.name ?? { 'component-pearl-grass': 'Pearl grass' }[of] ?? 'Others', FEW = 24; let show = 'component-hybrid-tree-tideglass', all = false;
const count = (of) => made.filter((v) => v.of === of).length, kinds = [...new Set(made.map((v) => v.of))].sort((a, b) => count(b) - count(a));
function drawMade() { const L = made.filter((v) => v.of === show); $('made').replaceChildren(...L.slice(0, all ? undefined : FEW).map((v) => tile(v))); $('more').hidden = all || L.length <= FEW; for (const b of $('pick').children) b.setAttribute('aria-pressed', b.dataset.of === show); }
for (const of of kinds) { const b = make('button', { type: 'button', textContent: of === 'plants' ? 'Plants' : nameOf(of), onclick: () => { show = of; all = false; drawMade(); } }); b.dataset.of = of; $('pick').append(b); }
$('more').onclick = () => { all = true; drawMade(); }; drawMade();

const openMine = (v) => (v.row ? `/play.html?play=${v.client}&preset=${encodeURIComponent(v.id)}` : '/play.html?play=' + encodeURIComponent(v.id));
async function drawMine() {
  await saves.ready; const L = saves.list(); $('keep').hidden = !L.length;
  $('mine').replaceChildren(...L.map((v) => { const x = make('button', { type: 'button', className: 'x', textContent: 'Delete' }); x.setAttribute('aria-label', 'Delete ' + v.name); x.onclick = async () => { if (x.textContent === 'Delete') { x.textContent = 'Sure?'; setTimeout(() => { x.textContent = 'Delete'; }, 3000); return; } await saves.remove(v.id); drawMine(); }; return make('div', { className: 'mine' }, tile({ url: openMine(v), picture: v.thumb, name: v.name }), x); }));
}
$('keep').onclick = () => { const a = make('a', { href: URL.createObjectURL(new Blob([saves.toFile()], { type: 'application/json' })), download: 'my-onyro-tools.json' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
$('load').onclick = () => $('file').click();
$('file').onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const n = await saves.fromFile(await f.text()); $('said').textContent = n === 1 ? '1 added' : n + ' added'; drawMine(); } catch (err) { $('said').textContent = err instanceof SyntaxError ? 'This file could not be read' : err.message; } };
$('copy').onclick = async () => { try { await navigator.clipboard.writeText($('ask').textContent); $('copy').textContent = 'Copied'; } catch { getSelection().selectAllChildren($('ask')); $('copy').textContent = 'Selected'; } setTimeout(() => { $('copy').textContent = 'Copy'; }, 2000); };
drawMine();
for (const c of await json('/credits.json')) $('creditlist').append(make('li', {}, make('a', { href: c.url, textContent: c.name }), ` ${c.by ? 'by ' + c.by + ', ' : ''}${c.licence}. ${c.what}`));
