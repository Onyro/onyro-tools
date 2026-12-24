// detail-layers-ui.js: THE SURFACE LAYERS IN A PLAYGROUND'S LOOK SECTION. DOM only. A calm list under the part looks: the stacks as chips (SamG bark, the anemone stacks, None), then each layer as one row (its name, its two colours, its amount, up, down, remove); picking a row opens its sliders (scale, stretch, warp, contrast, mask, blend, relief, roughness). Everything moves live (uniforms, never a recompile) and is one undo step on release; saved in knobs.detailLayers. Any element opts in by carrying 'detailLayers' in its extraKnobs and calling surfaceDetail with o.L (play-mesh.js mounts this when it does). mountDetailLayers(body, { K, ctl ({ set(key, value, { commit, before }), snap(), get() }), key })
import { LAYER_KINDS, MASKS, BLENDS, MAX_LAYERS, LAYER_RANGE, LAYER_WORDS, DETAIL_PRESETS, layerDefaults, sanitizeLayers, presetLayers } from '../shading/detail-layers.js';

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const open = new Map();
const MASK_WORDS = { none: 'everywhere', cavity: 'in the hollows', exposed: 'on the raised', height: 'toward the top', along: 'toward the tips', facing: 'where it faces you' };
const BLEND_WORDS = { mix: 'mix', multiply: 'darken', add: 'glow', paint: 'paint' };
let styled = false;
function style() {
  if (styled || typeof document === 'undefined') return; styled = true; const s = document.createElement('style'); s.id = 'pgdl-css';
  s.textContent = `.pgdl { display: grid; gap: 8px; margin-top: 10px; } .pgdl-note { margin: 0; color: var(--pg-ink3); font-size: 12px; line-height: 1.4; }
.pgdl-chips { display: flex; flex-wrap: wrap; gap: 4px; } .pgdl-chips button { padding: 3px 9px; border-radius: 999px; border: 1px solid var(--pg-hair); background: transparent; color: var(--pg-ink2); font-size: 12px; cursor: pointer; }
.pgdl-chips button:hover { color: var(--pg-ink); border-color: var(--pg-ink3); }
.pgdl-row { display: grid; grid-template-columns: 1fr 20px 20px 70px 22px 22px 22px; align-items: center; gap: 6px; min-height: 24px; }
.pgdl-row .nm { text-align: left; padding: 0; border: 0; background: none; color: var(--pg-ink2); font-size: 12px; cursor: pointer; } .pgdl-row .nm[aria-expanded="true"] { color: var(--pg-teal); }
.pgdl-row .nm.off { opacity: .5; } .pgdl input[type=color] { width: 20px; height: 18px; padding: 0; border: 1px solid var(--pg-hair); border-radius: 4px; background: none; cursor: pointer; }
.pgdl button.tiny { width: 22px; height: 20px; padding: 0; border: 1px solid var(--pg-hair); border-radius: 4px; background: transparent; color: var(--pg-ink2); font-size: 12px; line-height: 1; cursor: pointer; }
.pgdl button.tiny[disabled] { opacity: .35; cursor: default; } .pgdl-open { display: grid; gap: 4px; padding: 4px 0 6px 10px; border-left: 1px solid var(--pg-hair); }
.pgdl select { background: transparent; color: var(--pg-ink2); border: 1px solid var(--pg-hair); border-radius: 4px; font-size: 12px; padding: 1px 4px; }`;
  document.head.append(s);
}
const pct = (v, [a, b]) => ((v - a) / (b - a)) * 100, fmt = (v) => (Math.abs(v) >= 10 ? v.toFixed(0) : v.toFixed(2).replace(/0$/, ''));
const nameOf = (L) => LAYER_WORDS[L.kind] ?? L.kind;

export function mountDetailLayers(body, o) {
  style(); const { ctl } = o, wrap = document.createElement('div'); wrap.className = 'pgdl'; body.append(wrap);
  const K = () => ctl.get?.() ?? o.K, list = () => sanitizeLayers(K().detailLayers);
  const commit = (next, before) => ctl.set('detailLayers', sanitizeLayers(next), { commit: true, before }), live = (next) => ctl.set('detailLayers', sanitizeLayers(next));
  const patch = (i, obj) => list().map((L, j) => (j === i ? { ...L, ...obj } : L));
  function draw() {
    const L = list(), sel = open.get(o.key) ?? -1;
    let html = `<p class="pgdl-note">Surface layers over the colour noise.<button type="button" class="ui-btn is-icon is-ghost is-sm pg-ic pg-i" aria-expanded="false" aria-label="About surface layers" style="margin-left:4px">i</button></p>
      <p class="pgdl-note pgdl-info" hidden>Each layer is a noise (blotches, fibres, cracks, scales, ribs, weathering, lichen crust, or a warp that bends the layers after it) with two colours, a mask and a blend. They stack from the top; up to ${MAX_LAYERS}. A stack below sets them all at once.</p>
      <div class="pgdl-chips" role="group" aria-label="Stacks">${Object.entries(DETAIL_PRESETS).map(([id, p]) => `<button type="button" data-p="${id}" title="${esc(p.words)}">${esc(p.name)}</button>`).join('')}${L.length ? '<button type="button" data-p="">None</button>' : ''}</div>`;
    L.forEach((x, i) => {
      html += `<div class="pgdl-row" data-i="${i}"><button type="button" class="nm${x.on ? '' : ' off'}" aria-expanded="${i === sel}">${esc(nameOf(x))}</button><input type="color" class="ca" value="${x.colA}" aria-label="${esc(nameOf(x))} first colour"><input type="color" class="cb" value="${x.colB}" aria-label="${esc(nameOf(x))} second colour">`
        + `<input type="range" class="am" min="0" max="${LAYER_RANGE.amount[1]}" step="0.01" value="${x.amount}" style="--p:${pct(x.amount, LAYER_RANGE.amount)}%" aria-label="${esc(nameOf(x))} amount">`
        + `<button type="button" class="tiny up" aria-label="Move up" ${i ? '' : 'disabled'}>&uarr;</button><button type="button" class="tiny dn" aria-label="Move down" ${i + 1 < L.length ? '' : 'disabled'}>&darr;</button><button type="button" class="tiny rm" aria-label="Remove ${esc(nameOf(x))}">&times;</button></div>`;
      if (i === sel) {
        const row = (k) => `<label class="pg-row" title="${esc(LAYER_WORDS[k][1])}"><span>${esc(LAYER_WORDS[k][0])}</span><input type="range" data-k="${k}" min="${LAYER_RANGE[k][0]}" max="${LAYER_RANGE[k][1]}" step="${(LAYER_RANGE[k][1] - LAYER_RANGE[k][0]) / 200}" value="${x[k]}" style="--p:${pct(x[k], LAYER_RANGE[k])}%"><output>${fmt(x[k])}</output></label>`;
        const pick = (k, opts, words) => `<label class="pg-row"><span>${k === 'mask' ? 'where' : k}</span><select data-s="${k}">${opts.map((v) => `<option value="${v}" ${v === x[k] ? 'selected' : ''}>${esc(words?.[v] ?? LAYER_WORDS[v] ?? v)}</option>`).join('')}</select></label>`;
        html += `<div class="pgdl-open">${pick('kind', LAYER_KINDS)}${['scale', 'stretch', 'warp', 'contrast'].map(row).join('')}${pick('mask', MASKS, MASK_WORDS)}${x.mask !== 'none' ? row('maskAmt') : ''}${pick('blend', BLENDS, BLEND_WORDS)}${row('rough')}<label class="pg-row"><span>on</span><input type="checkbox" class="on" ${x.on ? 'checked' : ''}></label></div>`;
      }
    });
    html += `<label class="pg-row"><span>add</span><select class="add" ${L.length >= MAX_LAYERS ? 'disabled' : ''}><option value="">a layer...</option>${LAYER_KINDS.map((k) => `<option value="${k}">${esc(LAYER_WORDS[k])}</option>`).join('')}</select></label>`;
    wrap.innerHTML = html;
    const info = wrap.querySelector('.pgdl-info'), ib = wrap.querySelector('.pg-i'); ib.onclick = () => { info.hidden = !info.hidden; ib.setAttribute('aria-expanded', !info.hidden); };
    for (const b of wrap.querySelectorAll('.pgdl-chips button')) b.onclick = () => { commit(b.dataset.p ? presetLayers(b.dataset.p) : [], ctl.snap?.()); open.set(o.key, -1); draw(); };
    wrap.querySelector('.add').onchange = (e) => { const k = e.target.value; if (!k) return; const next = [...list(), layerDefaults(k)]; commit(next, ctl.snap?.()); open.set(o.key, next.length - 1); draw(); };
    for (const r of wrap.querySelectorAll('.pgdl-row')) {
      const i = +r.dataset.i; let before = null; const grab = () => { before ??= ctl.snap?.(); };
      r.querySelector('.nm').onclick = () => { open.set(o.key, sel === i ? -1 : i); draw(); };
      const swap = (j) => { const a = list(); [a[i], a[j]] = [a[j], a[i]]; commit(a, ctl.snap?.()); if (sel === i) open.set(o.key, j); draw(); };
      r.querySelector('.up').onclick = () => swap(i - 1); r.querySelector('.dn').onclick = () => swap(i + 1);
      r.querySelector('.rm').onclick = () => { commit(list().filter((_, j) => j !== i), ctl.snap?.()); open.set(o.key, -1); draw(); };
      for (const [cls, key] of [['.ca', 'colA'], ['.cb', 'colB'], ['.am', 'amount']]) { const inp = r.querySelector(cls), val = () => (key === 'amount' ? +inp.value : inp.value);
        inp.addEventListener('pointerdown', grab); inp.addEventListener('keydown', grab);
        inp.addEventListener('input', () => { grab(); if (key === 'amount') inp.style.setProperty('--p', pct(+inp.value, LAYER_RANGE.amount) + '%'); live(patch(i, { [key]: val() })); });
        inp.addEventListener('change', () => { commit(patch(i, { [key]: val() }), before); before = null; }); }
    }
    const box = wrap.querySelector('.pgdl-open'); if (!box) return;
    let before = null; const grab = () => { before ??= ctl.snap?.(); };
    for (const rg of box.querySelectorAll('input[data-k]')) { const k = rg.dataset.k, out = rg.parentElement.querySelector('output');
      rg.addEventListener('pointerdown', grab); rg.addEventListener('keydown', grab);
      rg.addEventListener('input', () => { grab(); out.textContent = fmt(+rg.value); rg.style.setProperty('--p', pct(+rg.value, LAYER_RANGE[k]) + '%'); live(patch(sel, { [k]: +rg.value })); });
      rg.addEventListener('change', () => { commit(patch(sel, { [k]: +rg.value }), before); before = null; }); }
    for (const s of box.querySelectorAll('select[data-s]')) s.onchange = () => { const k = s.dataset.s, obj = k === 'kind' ? { ...layerDefaults(s.value), colA: list()[sel].colA, colB: list()[sel].colB, amount: list()[sel].amount } : { [k]: s.value }; commit(patch(sel, obj), ctl.snap?.()); draw(); };
    box.querySelector('.on').onchange = (e) => { commit(patch(sel, { on: e.target.checked }), ctl.snap?.()); draw(); };
  }
  draw(); return { draw };
}
