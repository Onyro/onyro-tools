// part-look-ui.js: THE "LOOK" SECTION OF A PLAYGROUND. DOM only. A calm list of the item's parts; picking one gives it a soft highlight on the model and opens its sliders: the gradient (up to six colour stops, + between two stops adds one, x takes one out), the noise (amount, size, detail, bump), the glow (colour, strength, tips, creases, facing edges) and the seam. Everything moves live (a uniform on the material, never a rebuild) and is one undo step when released; the look is saved in the item's knobs (partLook), so a preset keeps every part's look. mountPartLook(body, { desc (the recipe's part list), K (the knobs), ctl ({ set(key, value, { commit, before }), snap(), get() }), highlight(i), key })
import { PL_RANGE, PL_WORDS, MAX_STOPS, resolveParts, insertStop, removeStop, patchPart, resetPart } from '../shading/part-look.js';

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const picked = new Map();   /* the part open per item, kept while the panel redraws */
let styled = false;
function style() {
  if (styled || typeof document === 'undefined') return; styled = true; const s = document.createElement('style'); s.id = 'pgpl-css';
  s.textContent = `.pgpl { display: grid; gap: 8px; margin-top: 4px; } .pgpl-note { margin: 0; color: var(--pg-ink3); font-size: 12px; line-height: 1.4; }
.pgpl-parts { display: flex; flex-wrap: wrap; gap: 4px; } .pgpl-parts button { padding: 3px 9px; border-radius: 999px; border: 1px solid var(--pg-hair); background: transparent; color: var(--pg-ink2); font-size: 12px; cursor: pointer; transition: color .2s, background .2s, border-color .2s; }
.pgpl-parts button[aria-pressed="true"] { color: var(--pg-teal); background: rgba(142,224,207,.1); border-color: rgba(142,224,207,.45); } .pgpl-parts button i { font-style: normal; color: var(--pg-teal); margin-left: 4px; }
.pgpl-head { display: flex; align-items: center; gap: 6px; color: var(--pg-ink2); font-size: 12px; } .pgpl-head .sp { flex: 1; }
.pgpl-bar { height: 10px; border-radius: 5px; border: 1px solid var(--pg-hair); } .pgpl-stop { display: grid; grid-template-columns: 26px 1fr 40px 22px; align-items: center; gap: 8px; min-height: 24px; }
.pgpl-stop input[type=color] { width: 24px; height: 20px; padding: 0; border: 1px solid var(--pg-hair); border-radius: 4px; background: none; cursor: pointer; }
.pgpl-stop output { text-align: right; color: var(--pg-ink3); font-size: 12px; font-variant-numeric: tabular-nums; }
.pgpl button.tiny { width: 22px; height: 20px; padding: 0; border: 1px solid var(--pg-hair); border-radius: 4px; background: transparent; color: var(--pg-ink2); font-size: 13px; line-height: 1; cursor: pointer; } .pgpl button.tiny:hover { color: var(--pg-ink); border-color: var(--pg-ink3); } .pgpl button.tiny[disabled] { opacity: .3; cursor: default; }
.pgpl-add { display: grid; justify-items: center; margin: -2px 0; } .pgpl-sub { margin: 6px 0 0; color: var(--pg-ink2); font-size: 12px; font-weight: 500; }
.pgpl-reset { justify-self: start; }`;
  document.head.append(s);
}
const pct = (v, [a, b]) => ((v - a) / (b - a)) * 100, fmt = (v) => (Math.abs(v) >= 10 ? v.toFixed(0) : v.toFixed(2).replace(/0$/, ''));

export function mountPartLook(body, o) {
  style(); const { desc, ctl, highlight } = o, wrap = document.createElement('div'); wrap.className = 'pgpl'; body.append(wrap);
  const K = () => ctl.get?.() ?? o.K, look = () => resolveParts(desc, K()), cur = () => K().partLook ?? {};
  const commit = (next, before) => ctl.set('partLook', next, { commit: true, before }), live = (next) => ctl.set('partLook', next);
  function draw() {
    const parts = look(), sel = picked.get(o.key) ?? -1, p = parts[sel];
    wrap.innerHTML = `<p class="pgpl-note">Each part has its own gradient, noise and glow.<button type="button" class="ui-btn is-icon is-ghost is-sm pg-ic pg-i" aria-expanded="false" aria-label="About the Look section" style="margin-left:4px">i</button></p>
      <p class="pgpl-note pgpl-info" hidden>Pick a part to see it lit softly on the model. Its gradient runs along the part (up to six colours; + puts a new one between two, x takes one away). Noise moves the colour and, with bump, the surface light. Glow adds light at the tips, in the creases or at facing edges. A part you have not touched keeps the item's own colours.</p>
      <div class="pgpl-parts" role="group" aria-label="Parts">${parts.map((q, i) => `<button type="button" data-i="${i}" aria-pressed="${i === sel}">${esc(q.name)}${q.custom ? '<i title="edited">&bull;</i>' : ''}</button>`).join('')}</div>`;
    const info = wrap.querySelector('.pgpl-info'), ib = wrap.querySelector('.pg-i'); ib.onclick = () => { info.hidden = !info.hidden; ib.setAttribute('aria-expanded', !info.hidden); };
    for (const b of wrap.querySelectorAll('.pgpl-parts button')) b.onclick = () => { const i = +b.dataset.i; picked.set(o.key, sel === i ? -1 : i); highlight(picked.get(o.key)); draw(); };
    if (!p) { highlight(-1); return; } highlight(sel);
    const box = document.createElement('div'); box.className = 'pgpl'; wrap.append(box);
    const stops = p.stops, grad = stops.map(([at, h]) => `${h} ${Math.round(Math.max(0, Math.min(1, at)) * 100)}%`).join(', ');
    let html = `<div class="pgpl-bar" style="background:linear-gradient(90deg, ${grad})"></div>`;
    stops.forEach(([at, h], j) => {
      html += `<div class="pgpl-stop" data-j="${j}"><input type="color" value="${esc(h)}" aria-label="Colour ${j + 1}"><input type="range" min="0" max="1.1" step="0.005" value="${at}" style="--p:${pct(at, [0, 1.1])}%" aria-label="Where colour ${j + 1} sits"><output>${fmt(at)}</output><button type="button" class="tiny rm" aria-label="Take colour ${j + 1} out" ${stops.length <= 1 ? 'disabled' : ''}>&times;</button></div>`;
      html += `<div class="pgpl-add"><button type="button" class="tiny add" data-j="${j}" aria-label="${j + 1 < stops.length ? 'Add a colour between ' + (j + 1) + ' and ' + (j + 2) : 'Add a colour after ' + (j + 1)}" title="Add a colour here" ${stops.length >= MAX_STOPS ? 'disabled' : ''}>+</button></div>`;
    });
    const row = (k, plain, words) => `<label class="pg-row" title="${esc(words)}"><span>${esc(plain)}</span><input type="range" data-k="${k}" min="${PL_RANGE[k][0]}" max="${PL_RANGE[k][1]}" step="${(PL_RANGE[k][1] - PL_RANGE[k][0]) / 200}" value="${p[k]}" style="--p:${pct(p[k], PL_RANGE[k])}%" aria-label="${esc(plain)}"><output>${fmt(p[k])}</output></label>`;
    html += `<p class="pgpl-sub">Noise</p>${['noise', 'size', 'detail', 'bump'].map((k) => row(k, ...PL_WORDS[k])).join('')}`;
    html += `<p class="pgpl-sub">Glow</p><label class="pg-row wide" title="the colour this part glows"><span>colour</span><input type="color" class="gc" value="${esc(p.glowColor)}" aria-label="Glow colour"></label>${['glow', 'glowTips', 'glowCreases', 'glowEdges'].map((k) => row(k, ...PL_WORDS[k])).join('')}`;
    html += `<p class="pgpl-sub">Seam</p>${row('seam', ...PL_WORDS.seam)}${p.custom ? '<button type="button" class="ui-btn is-sm is-ghost pgpl-reset">Reset this part</button>' : ''}`;
    box.innerHTML = html;
    const patch = (obj, c, before) => (c ? commit : live)(patchPart(cur(), sel, obj), before);
    const withStops = (f) => { const next = f(look()[sel].stops); commit(patchPart(cur(), sel, { stops: next })); draw(); };   /* a stop added or taken out is one undo step and redraws the list */
    box.querySelectorAll('.pgpl-stop').forEach((r) => { const j = +r.dataset.j, [c, rg] = r.querySelectorAll('input'), out = r.querySelector('output'); let before = null;
      const upd = (c2) => { const st = look()[sel].stops.map((x) => [...x]), lo = j > 0 ? st[j - 1][0] + 0.005 : 0, hi = j + 1 < st.length ? st[j + 1][0] - 0.005 : 1.1; const at = Math.min(Math.max(+rg.value, lo), Math.max(lo, hi)); if (at !== +rg.value) rg.value = at; out.textContent = fmt(at); st[j] = [at, c.value]; patch({ stops: st }, c2, before); };   /* a stop stops at its neighbours: it never passes one (the rows keep their order, so no colour is overwritten) */
      for (const i of [c, rg]) { i.addEventListener('pointerdown', () => { before ??= ctl.snap(); }); i.addEventListener('keydown', () => { before ??= ctl.snap(); }); }
      c.addEventListener('input', () => { before ??= ctl.snap(); upd(false); }); c.addEventListener('change', () => { upd(true); before = null; draw(); });
      rg.addEventListener('input', () => { before ??= ctl.snap(); out.textContent = fmt(+rg.value); rg.style.setProperty('--p', pct(+rg.value, [0, 1.1]) + '%'); upd(false); }); rg.addEventListener('change', () => { upd(true); before = null; draw(); });
      r.querySelector('.rm').onclick = () => withStops((st) => removeStop(st, j)); });
    box.querySelectorAll('.add').forEach((b) => { b.onclick = () => withStops((st) => insertStop(st, +b.dataset.j)); });
    box.querySelectorAll('input[data-k]').forEach((rg) => { const k = rg.dataset.k, out = rg.parentElement.querySelector('output'); let before = null;
      rg.addEventListener('pointerdown', () => { before ??= ctl.snap(); }); rg.addEventListener('keydown', () => { before ??= ctl.snap(); });
      rg.addEventListener('input', () => { before ??= ctl.snap(); out.textContent = fmt(+rg.value); rg.style.setProperty('--p', pct(+rg.value, PL_RANGE[k]) + '%'); patch({ [k]: +rg.value }, false); });
      rg.addEventListener('change', () => { patch({ [k]: +rg.value }, true, before); before = null; draw(); }); });
    const gc = box.querySelector('.gc'); let gb = null; gc.addEventListener('input', () => { gb ??= ctl.snap(); patch({ glowColor: gc.value }, false); }); gc.addEventListener('change', () => { patch({ glowColor: gc.value }, true, gb); gb = null; draw(); });
    box.querySelector('.pgpl-reset')?.addEventListener('click', () => { commit(resetPart(cur(), sel)); draw(); });
  }
  draw();
}

/*
 * THE PER-PART COLOURS, in the Colour section: under one fold, every part's gradient stops and its glow colour as small chips, so every colour that acts on the
 * picture is reachable from Colour (fluted 6 + 18, disc 16 + 20). Same data and same undo steps as the Look section (partLook), nothing of its own.
 * mountPartColours(body, { desc, K, ctl, key })
 */
const foldOpen = new Map();
export function mountPartColours(body, o) {
  style(); if (typeof document !== 'undefined' && !document.getElementById('pgpc-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'pgpc-css', textContent: `.pgpc { margin-top: 4px; } .pgpc-fold { display: block; } .pgpc-list { display: grid; gap: 6px; margin-top: 6px; } .pgpc-row { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 8px; color: var(--pg-ink2); font-size: 12px; } .pgpc-chips { display: flex; gap: 4px; align-items: center; } .pgpc-chips input[type=color] { width: 22px; height: 18px; padding: 0; border: 1px solid var(--pg-hair); border-radius: 4px; background: none; cursor: pointer; } .pgpc-chips input[data-g] { border-radius: 9px; margin-left: 4px; box-shadow: 0 0 0 1px var(--pg-teal); }` }));
  const { desc, ctl } = o, wrap = document.createElement('div'); wrap.className = 'pgpc'; body.append(wrap);
  const K = () => ctl.get?.() ?? o.K, look = () => resolveParts(desc, K()), cur = () => K().partLook ?? {};
  function draw() {
    const open = foldOpen.get(o.key) ?? false, parts = look(), n = parts.reduce((s, p) => s + p.stops.length + 1, 0);
    wrap.innerHTML = `<button type="button" class="ui-btn is-sm is-ghost pg-more pgpc-fold" aria-expanded="${open}">Per-part colours (${n})</button>` + (open ? `<div class="pgpc-list">${parts.map((p, i) => `<div class="pgpc-row" data-i="${i}"><span>${esc(p.name)}</span><span class="pgpc-chips">${p.stops.map(([, h], j) => `<input type="color" data-j="${j}" value="${esc(h)}" aria-label="${esc(p.name)} colour ${j + 1}">`).join('')}<input type="color" data-g="1" value="${esc(p.glowColor)}" aria-label="${esc(p.name)} glow colour" title="glow"></span></div>`).join('')}</div>` : '');
    wrap.querySelector('.pgpc-fold').onclick = () => { foldOpen.set(o.key, !open); draw(); };
    for (const row of wrap.querySelectorAll('.pgpc-row')) { const i = +row.dataset.i;
      for (const inp of row.querySelectorAll('input')) { let before = null;
        const apply = (commit) => { const p = look()[i], obj = inp.dataset.g ? { glowColor: inp.value } : { stops: p.stops.map((x, j) => (j === +inp.dataset.j ? [x[0], inp.value] : [...x])) }; ctl.set('partLook', patchPart(cur(), i, obj), commit ? { commit: true, before } : {}); };
        inp.addEventListener('pointerdown', () => { before ??= ctl.snap(); }); inp.addEventListener('keydown', () => { before ??= ctl.snap(); });
        inp.addEventListener('input', () => { before ??= ctl.snap(); apply(false); }); inp.addEventListener('change', () => { apply(true); before = null; }); } }
  }
  draw(); return { draw };
}
