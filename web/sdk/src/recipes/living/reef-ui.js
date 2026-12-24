// living/reef-ui.js: THE REEF SECTION OF THE ONE PLAYGROUND: the maker's own tools at the top of the shared panel, on the shared stage; the knobs, the dice and the pins a section, the presets, Undo, Save and Save as new are the playground's (recipes/playground.js) as for every element. Every press here is ONE undo step, and a pinned knob stays through all of them. Body four pictures: another body under the same creature Cross with any preset: Blend (meet half way), Wear (grow its parts), Stand (grow the whole of it on this one) Wild a creature nobody made Nine more nine sisters as pictures (living/still.js in the growth worker, no GPU); press one to have it the water the stage moves in the page's one wind in its Current behaviour while this item is open (flex.js); the Current knob is how strong it is here
import { sceneWind } from '../../fields/wind.js';
import { resolveFlat, unflatten, bornOf } from './flat.js';
import { crossFlat, varyFlat, nineOf, wildFlat, withLocks, bodyPatch } from './breed.js';
import { livingStill } from './client.js';
import { livingGeoAsync } from './full.js';

const G = (d) => `<svg viewBox="0 0 32 32" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const BODIES = [['stem', 'Stem', 'A stem that branches, or does not: whips, corals, kelp stalks', G('<path d="M16 29V17M16 20c-1-5-5-5-7-10M16 17c0-5 5-5 7-11M16 22c3-3 6-2 9-6M9 10l-3-3M9 10l1-4M23 6l-2-3M23 6l3-1"/>')], ['strap', 'Strap', 'A blade or a sheet: kelp, wrack, sea lettuce', G('<path d="M16 29c-3-6 2-9-1-14S15 5 18 3c3 4 1 8 2 12s-1 9-4 14zM16 27c1-8 1-15 2-22"/>')], ['tube', 'Tube', 'A vessel with a real wall and throat: sponges, squirts, worm tubes', G('<path d="M9 7c1 8-2 13 1 21h12c3-8 0-13 1-21"/><ellipse cx="16" cy="7" rx="7" ry="2.6"/>')], ['radial', 'Arms', 'A body with arms: feather stars, polyps, plumes', G('<circle cx="16" cy="20" r="3.4"/><path d="M16 16.500V4M13.500 17.500C10 13 8 11 4 10M18.500 17.500C22 13 24 11 28 10M12.600 20C9 20 6 20 3 22M19.400 20c4 0 7 0 10 2"/>')]];
const HOWS = [['blend', 'Blend', 'Both meet: every number and colour they share'], ['wear', 'Wear', 'This body grows what grows on the other'], ['stand', 'Stand', 'The whole of the other grows on this one, many times over']];
const CSS = `.reef { display: grid; gap: 10px; margin: 6px 0 8px; } .reef .rf-row { display: flex; gap: 6px; align-items: center; } .reef .rf-row > * { flex: 1; min-width: 0; } .reef .rf-row > .rf-fit { flex: none; }
.reef .rf-b { appearance: none; display: grid; justify-items: center; gap: 2px; padding: 6px 2px 5px; border: 1px solid var(--pg-hair, rgba(255,255,255,.09)); border-radius: 8px; background: rgba(255,255,255,.03); color: var(--pg-ink2, rgba(236,232,223,.64)); font: inherit; font-size: 12px; cursor: pointer; }
.reef .rf-b:hover { color: var(--pg-ink, #ece8df); background: rgba(255,255,255,.07); } .reef .rf-b[aria-pressed="true"] { color: var(--pg-teal, #8ee0cf); border-color: var(--pg-teal, #8ee0cf); }
.reef select { width: 100%; min-width: 0; background: rgba(255,255,255,.06); color: inherit; border: 1px solid var(--pg-hair, rgba(255,255,255,.09)); border-radius: 6px; font: inherit; padding: 5px 6px; } .reef option { background: #16181c; color: #ece8df; }
.reef .rf-mix { display: grid; grid-template-columns: auto 1fr auto; gap: 8px; align-items: center; color: var(--pg-ink3, rgba(236,232,223,.45)); } .reef .rf-mix input { width: 100%; accent-color: var(--pg-teal, #8ee0cf); }
.reef .rf-nine { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; } .reef .rf-note { margin: 0; font-size: 12px; color: var(--pg-ink3, rgba(236,232,223,.45)); } .reef .rf-note[hidden], .reef .rf-nine[hidden], .reef .rf-mix[hidden] { display: none; } .reef .rf-t { appearance: none; padding: 0; border: 1px solid var(--pg-hair, rgba(255,255,255,.09)); border-radius: 7px; overflow: hidden; aspect-ratio: 132 / 118; background: #16323d; cursor: pointer; } .reef .rf-t canvas { display: block; width: 100%; height: 100%; }
.reef .rf-t:hover { border-color: var(--pg-ink3, rgba(236,232,223,.45)); } .reef .rf-t[aria-pressed="true"] { border-color: var(--pg-teal, #8ee0cf); } .reef .rf-t[aria-busy="true"] { opacity: .55; }`;
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const WET = new WeakSet(); let open = 0;

export function decorateReef(client, H, o = {}) {
  client.groups = o.sections; const v0 = client.validate; const row = (k, out) => { const b = bornOf(k?.born); return b ? { ...out, born: b } : out; }; client.validate = (k) => row(k, resolveFlat({ ...v0(k), seed: k?.seed })); client.restore = (kn) => row(kn, resolveFlat(kn));
  /* while a slider is held the stage shows the draft, on release the hero */
  if (client.schema.detail) client.schema.detail = { ...client.schema.detail, options: client.schema.detail.options.filter(([v]) => v !== 'draft') };
  /* a setting that asks for more than can be grown in time stands with some of its parts left out, and says so */
  let lean = '', NOTE = { cut: ['Drawn simpler here to keep it quick. Placed, it is whole.', 'Only this stage is timed; what you save and place is always grown whole'], lean: ['Some parts are left out: it asks for more than can be grown.', 'Fewer branches, or fewer of what grows on it. Lower a count to see the whole shape'], '': ['', ''] }; const tell = () => { const n = globalThis.document?.querySelector?.('.reef .rf-note'); if (n) { n.hidden = !lean; n.textContent = NOTE[lean][0]; n.title = NOTE[lean][1]; } };
  const build0 = client.build.bind(client); client.build = async (k, q = {}) => { nameIt(); if (k.detail !== 'hero') return build0(k, q); const draft = { ...k, detail: 'draft' }; if (q.holding || q.preview) return build0(draft, q);
    if (q.partial) try { q.partial(await build0(draft, q)); } catch (e) { if (e?.name === 'AbortError') throw e; } const r = await build0(k, q), show = r.apply; return { ...r, apply: () => { show(); const u = H.group?.children?.[0]?.geometry?.userData; lean = u?.cut ? 'cut' : u?.lean ? 'lean' : ''; tell(); } }; };   /* a press (Wild, a preset, Undo) shows its draft at once, then the hero */
  /* what a save is called (web/library-play.js names it after LIBPLAY.name): */
  const nameOf = (st) => st?.k?.born?.name || st?.preset || null;   /* it travels in the row (flat.js bornOf): a slider keeps it, Undo brings the old one back with its own, a save's lineage reads it */
  function nameIt() { const L = globalThis.LIBPLAY, n = nameOf(globalThis.PLAYGROUND?.state); if (n && L?.id === 'component-reef-maker') L.name = n; }
  const pgOf = () => globalThis.PLAYGROUND ?? null, pins = () => { try { return JSON.parse(localStorage.getItem('pg:' + client.id + ':rz') ?? '{}').locks ?? []; } catch { return []; } };
  const pool = () => Object.values(client.presets).map((p) => resolveFlat({ ...(p.knobs ?? {}), ...(p.look ?? {}) }));
  /** one undo step: the whole row shown, then the body committed (it redraws the panel and builds) */
  const apply = (next, born) => { const pg = pgOf(); if (!pg) return false; const before = pg.state, k = client.validate(withLocks({ ...next, detail: before.k.detail, current: before.k.current }, before.k, pins())); { const b = bornOf(born ?? before.k.born); if (b) k.born = b; else delete k.born; } pg.sync(k); pg.set('plan', k.plan, { commit: true, before }); return true; };
  const st = { how: 'stand', t: 0.5, partner: null, nine: null, picked: -1, n: 0, jobs: null }, roll = () => 1 + Math.floor(Math.random() * 9998);
  const R = client.reef = {
    body: (plan) => apply({ ...pgOf().state.k, ...bodyPatch(plan) }),
    cross: (name, how = st.how, t = st.t, seed) => { const B = client.presets[name]; if (!B) return false; const s = pgOf().state, A = s.k, mine = client.presets[s.preset]?.component; return apply(crossFlat(A, { ...(B.knobs ?? {}), ...(B.look ?? {}) }, how, t, seed ?? 1 + st.n++), { how: 'cross', way: how, parents: [...new Set([...(A.born?.how === 'cross' ? A.born.parents : A.born ? [] : [mine]), B.component])], name: `${(nameOf(s) ?? '').split(' x ')[0]} x ${name}` }); },
    wild: (seed = roll()) => apply(wildFlat(pool(), seed), { how: 'rolled', parents: [], name: 'Wild reef creature' }), vary: (seed = roll(), amount = 0.7) => apply(varyFlat(pgOf().state.k, seed, amount)),
    nine: (seed = roll()) => { const k = pgOf().state.k; st.nine = nineOf(k, seed).map((x) => withLocks(x, k, pins())); st.picked = -1; return st.nine; }, pick: (i) => { st.picked = i; return st.nine?.[i] ? apply(st.nine[i]) : false; }, state: st, get name() { return nameOf(pgOf()?.state); },
  };
  /** asked at Save (web/library-play.js, playground.js): the three levels a scene draws are grown whole, now, in the worker, and kept. -> null, or why it cannot be saved: nothing is saved that could not be placed */
  client.canSave = async (k) => { for (const level of ['near', 'mid', 'low']) try { await livingGeoAsync(H.THREE, k, level, { whole: true }); } catch (e) { if (e?.past) return 'it takes too long to grow: lower a count, or press Save again'; throw e; } return null; };
  function draw(host) {   /* the nine pictures, one after another, in the worker */
    st.jobs?.abort(); const ac = (st.jobs = new AbortController()), tiles = [...host.querySelectorAll('.rf-t')];
    st.nine.forEach((K, i) => { const b = tiles[i], c = b.querySelector('canvas'); if (K.__im) { c.getContext('2d').putImageData(K.__im, 0, 0); b.removeAttribute('aria-busy'); return; }
      livingStill(unflatten(K), { w: 132, h: 118, signal: ac.signal }).then((p) => { if (!p || ac.signal.aborted) return; const im = new ImageData(p.w, p.h); for (let q = 0; q < p.w * p.h; q++) { im.data[q * 4] = p.rgb[q * 3]; im.data[q * 4 + 1] = p.rgb[q * 3 + 1]; im.data[q * 4 + 2] = p.rgb[q * 3 + 2]; im.data[q * 4 + 3] = 255; } Object.defineProperty(K, '__im', { value: im, enumerable: false }); c.width = p.w; c.height = p.h; c.getContext('2d').putImageData(im, 0, 0); b.removeAttribute('aria-busy'); }, (e) => { if (e?.name !== 'AbortError') { b.removeAttribute('aria-busy'); b.title = 'No picture for this one; it still opens'; } }); });
  }
  const prev = client.groupExtra;
  client.groupExtra = (g, body, k, ctl) => {
    prev?.(g, body, k, ctl); if (g !== 'reef') return;
    if (!document.getElementById('reef-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'reef-css', textContent: CSS }));
    const names = Object.keys(client.presets), cur = pgOf()?.state?.preset; if (!names.includes(st.partner)) st.partner = names.find((n) => n !== cur) ?? names[0];
    const w = Object.assign(document.createElement('div'), { className: 'reef' });
    w.innerHTML = `<div class="rf-row" role="group" aria-label="Body">${BODIES.map(([v, n, t, s]) => `<button type="button" class="rf-b" data-body="${v}" aria-pressed="${k.plan === v}" title="${esc(t)}">${s}<span>${n}</span></button>`).join('')}</div>
<div class="rf-row"><select aria-label="Cross with">${names.map((n) => `<option value="${esc(n)}"${n === st.partner ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select><button type="button" class="ui-btn is-sm rf-fit" data-do="cross" title="Cross what is on the stage with this one">Cross</button></div>
<div class="ui-tabs is-sm rf-how" role="group" aria-label="How they cross">${HOWS.map(([v, n, t]) => `<button type="button" data-how="${v}" aria-pressed="${st.how === v}" title="${esc(t)}">${n}</button>`).join('')}</div>
<label class="rf-mix"${st.how === 'blend' ? '' : ' hidden'}><span>This</span><input type="range" min="0.05" max="0.95" step="0.05" value="${st.t}" aria-label="How much of each"><span>That</span></label>
<div class="rf-row"><button type="button" class="ui-btn is-sm" data-do="wild" title="A creature nobody made: two of these crossed, pushed, in a third's colours. Pinned knobs stay">Wild</button><button type="button" class="ui-btn is-sm" data-do="nine" title="Nine sisters of this one: six close, three bold. Pinned knobs stay">Nine more</button></div>
<div class="rf-nine" role="group" aria-label="Nine more"${st.nine ? '' : ' hidden'}>${Array.from({ length: 9 }, (_, i) => `<button type="button" class="rf-t" data-i="${i}" aria-busy="true" aria-pressed="${st.picked === i}" aria-label="Variation ${i + 1}"><canvas width="132" height="118"></canvas></button>`).join('')}</div>
<p class="rf-note"${lean ? '' : ' hidden'} title="${NOTE[lean][1]}">${NOTE[lean][0]}</p>`;
    w.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      if (d.body) R.body(d.body); else if (d.how) { st.how = d.how; for (const x of w.querySelectorAll('[data-how]')) x.setAttribute('aria-pressed', String(x.dataset.how === st.how)); w.querySelector('.rf-mix').hidden = st.how !== 'blend'; }
      else if (d.do === 'cross') R.cross(st.partner); else if (d.do === 'wild') { st.nine = null; R.wild(); } else if (d.do === 'nine') { R.nine(); w.querySelector('.rf-nine').hidden = false; for (const x of w.querySelectorAll('.rf-t')) { x.setAttribute('aria-busy', 'true'); x.setAttribute('aria-pressed', 'false'); } draw(w); }
      else if (d.i !== undefined) { for (const x of w.querySelectorAll('.rf-t')) x.setAttribute('aria-pressed', String(x === b)); R.pick(+d.i); } });
    w.querySelector('select').onchange = (e) => { st.partner = e.target.value; }; w.querySelector('.rf-mix input').oninput = (e) => { st.t = +e.target.value; };
    body.append(w); if (st.nine) draw(w);
  };
  /* the water: the page's one wind runs as a current while a living thing is on this stage, and goes back to what it was when it leaves */
  if (H?.onTick && typeof document !== 'undefined') {
    const W = sceneWind(), was = W.mode; open++; W.set({ mode: 'current', on: true }); if (!WET.has(H)) { WET.add(H); H.onTick(() => { if (open > 0) sceneWind().step(H.camera); }); }
    const leave = client.leave; let left = false; client.leave = () => { leave?.(); if (left) return; left = true; open--; st.jobs?.abort(); if (!open) W.set({ mode: was }); };
  }
  return client;
}
