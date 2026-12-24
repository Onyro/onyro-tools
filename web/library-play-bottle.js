// library-play-bottle.js: THE BOTTLE AND JAR CLIENT of the one playground (play-host.js, library.html?play=family-bottle). Its panel is the playground's own: the two curves (the body's profile and the closure, the Recipe lab's curve editor, mirrored about the axis), shape, glass, liquid, closure and label knobs, the ten presets; the Label section in the right column uploads a picture (POST /recipes/label: a Library file, never a data URL in a scene) and the knobs place it. Real glass: one back-face pass (real-glass.js) drawn each frame. isBottle(id, asset) -> boolean bottleClient(H, id, { asset, A }) -> client
import { saveSmall } from './app/save.js'; import { dayPart, dayName } from './app/save-name.js'; import * as THREE from 'three/webgpu';
import { WORDS } from '/sdk/src/ui/words.js';
import { schema as BS, PRESETS, SHAPES, MINE_SHAPE, validate, meta, shapeKnobsOf } from '/sdk/src/recipes/bottle.js';
import { createBottle } from '/sdk/src/recipes/bottle-draw.js';
import { playSchema } from '/sdk/src/recipes/coral/play-mesh.js';
import { rightColumn } from './library-play-shell.js';
import { info } from './app/info.js';

export const BOTTLE_IDS = /^(family-bottle|furniture-bottle|preset-furniture-bottle-[a-z0-9-]+)$/;
export const isBottle = (id, asset) => BOTTLE_IDS.test(String(id)) || asset?.preset?.recipe === 'furniture-bottle' || asset?.source?.recipe === 'furniture-bottle';
export const presetIdOf = (name) => `preset-furniture-bottle-${name}`.toLowerCase().replace(/[^a-z0-9-]+/g, '-');
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const abortErr = () => Object.assign(new Error('aborted'), { name: 'AbortError' });

const SAVE_SHAPE = '__save';
const shapeChoices = (mine) => [['custom', 'Custom (as drawn)'], ...Object.entries(SHAPES).map(([v, s]) => [v, s.label]), ...mine.map((s) => [s.id, s.name + ' (mine)']), [SAVE_SHAPE, WORDS.saveNew + '…']];
async function loadShapes(A) { if (!A?.base) return []; try { const r = await (await fetch(A.base + '/recipes/bottle-shapes', { cache: 'no-store' })).json(); return Array.isArray(r?.shapes) ? r.shapes : []; } catch { return []; } }
/** the recipe's schema as the playground's: the numbers, choices and colours (play-mesh.js playSchema), and the two curves with their words */
function panelSchema() {
  const plain = Object.fromEntries(Object.entries(BS).filter(([k, d]) => d.type !== 'curve' && (d.type !== 'string' || d.enum) && k !== 'labelOn').map(([k, d]) => [k, { ...d, type: d.enum ? 'enum' : d.type, options: d.enum, group: d.group ?? 'shape' }]));
  /* the choices (shape, lip, made of, liquid, closure, its material) are strings with a list; the panel had dropped every string, so none showed */
  const S = playSchema(plain), main =['height', 'radius', 'punt', 'lip', 'glassColor', 'tint', 'wall', 'base', 'frost', 'realGlass', 'coat', 'coatColor', 'coatFinish', 'coatFrom', 'fill', 'liquid', 'closure', 'labelY', 'labelH', 'labelW'];
  for (const [k, s] of Object.entries(S)) { s.group = BS[k].group ?? 'shape'; const i = main.indexOf(k); if (i >= 0) s.main = i + 2; else delete s.main; if (BS[k].show === 'mm') s.show = (v) => (v * 1000).toFixed(1) + ' mm'; }
  for (const k of ['coatColor', 'coatFinish', 'coatFrom', 'coatEdge']) S[k].when = { coat: 1 };   /* the coat's colour, finish, height and edge show once the coat is on */
  /* the Shape choice first, above the curves; */
  S.shape.main = -1; S.shape.options = shapeChoices([]);
  S.liquid.options = S.liquid.options.map(([v]) => [v, cap(v)]);
  S.profile = { plain: 'Profile', words: BS.profile.desc, type: 'curve', curve: BS.profile.curve, group: 'shape', main: 0, describe: () => 'a new profile' };
  S.closureShape = { plain: 'Closure shape', words: BS.closureShape.desc, type: 'curve', curve: BS.closureShape.curve, group: 'closure', main: 1, describe: () => 'a new closure', when: null };
  S.labelOn = { plain: 'Label', words: BS.labelOn.desc, range: [0, 1], int: true, group: 'label', main: 14 };
  delete S.closureShape.when;
  return S;
}

export async function bottleClient(H, id, { asset = null, A = null } = {}) {
  globalThis.__lensSaveUrl = A?.base ?? globalThis.__lensSaveUrl;
  const schema = panelSchema(), presets = {};
  const own = asset?.preset?.recipe === 'furniture-bottle' && !/^preset-furniture-bottle-/.test(asset.id) ? asset : null;
  if (own) presets[own.name] = { words: own.description ?? own.name, knobs: validate(own.preset.params ?? {}), component: own.id, category: 'recipe-preset' };
  for (const [name, p] of Object.entries(PRESETS)) presets[cap(name)] = { words: `${cap(name)}: ${meta.note}`, knobs: validate(p), component: presetIdOf(name), category: 'recipe-preset' };
  const openOn = own ? own.name : (() => { const m = /^preset-furniture-bottle-(.+)$/.exec(String(id)); const n = m && Object.keys(PRESETS).find((k) => presetIdOf(k) === id); return n ? cap(n) : 'Wine bordeaux'; })();
  /* real glass is the thick path (real-glass.js realGlassThickNodes: the mesh's own thickness, no back-face pass, no ?realglass code), on by default, the Real glass switch in Glass */
  let mine = await loadShapes(A);
  const V = (k) => validate(k, { shapes: mine });
  let cur = null, framedAt = '';
  const S = (window.LIBPLAY ??= {}).bottle = { id, state: 'building', tris: 0, levels: null, ms: 0 };
  function frame(focus) { if (!cur) return; const part = typeof focus === 'string' ? cur.group.getObjectByName('bottle-' + focus) : null;   /* reframe('closure') is a close-up of one part (the cork's check) */
    if (part) { const c = new THREE.Box3().setFromObject(part, true); if (!c.isEmpty()) { const e = Math.max(c.max.x - c.min.x, c.max.y - c.min.y) * 0.25; c.min.addScalar(-e); c.max.addScalar(e); H.frame(c, { minRad: 0.012, minY: 0.01 }); return; } }
    const b = new THREE.Box3().setFromObject(cur.group, true); if (b.isEmpty()) return; const h = b.max.y - b.min.y; b.min.y -= h * 0.42; b.max.y += h * 0.1; H.frame(b, { minRad: 0.04, minY: 0.01 }); }   /* room above the stopper and the block's top below the foot (the bar hid the neck) */
  const client = {
    id: 'bottle', title: 'Bottle & jar', schema, presets, openOn,
    groups: [['shape', 'Shape'], ['glass', 'Glass'], ['liquid', 'Liquid'], ['closure', 'Closure'], ['label', 'Label']],
    steps: [{ id: 'shape', title: 'Bottle & jar', words: meta.note, ins: [], keys: Object.keys(schema) }],
    validate: (k) => V(k), restore: (kn) => V(kn), live: () => {},
    groupExtra: (g, body, k) => { if (g === 'shape') shapeUi.mount(body, k); },
    async build(k, { frame: doFrame = false, signal } = {}) {
      if (signal?.aborted) throw abortErr(); const t0 = performance.now(), K = V(k);
      const b = createBottle({ THREE, TSL: H.TSL, saveUrl: A?.base }, K, {});
      return { tris: b.tris, ms: Math.round(performance.now() - t0), apply: () => {
        cur?.dispose(); H.clear(); cur = b; H.group.add(b.group); H.light?.kind?.(false);
        Object.assign(S, { state: 'ready', tris: b.tris, levels: b.levels, ms: Math.round(performance.now() - t0), size: b.size, label: K.labelUrl || null });
        const key = [K.height, K.radius].join(); if (doFrame || key !== framedAt) { framedAt = key; frame(); }
        labelUi?.sync(K);
      } };
    },
    reframe: frame,
  };
  const labelUi = labelSection(A, () => window.PLAYGROUND);
  const shapeUi = shapeTools(A, () => window.PLAYGROUND, { schema, get mine() { return mine; }, async reload() { mine = await loadShapes(A); schema.shape.options = shapeChoices(mine); return mine; } });
  schema.shape.options = shapeChoices(mine);
  return client;
}

/*
 * the Shape row's own tools, mounted at the top of the Shape section
 * each time the panel draws it. Save as new… opens the one save card (app/save.js);
 * (POST /recipes/bottle-shape, /rename, /delete: one Library record a shape), then the dropdown is redrawn from the server's list.
 */
function shapeTools(A, pg, M) {
  const say = (t) => { const s = document.querySelector('.bsh-say'); if (s) s.textContent = t; };
  const post = async (p, body) => { try { return await A.post(p, body); } catch (e) { return { saved: false, error: /not found/.test(e?.message ?? '') ? 'the save server needs a restart for shapes' : e?.message ?? String(e) }; } };
  async function after(r, ok, pick) { if (!r?.saved && !r?.deleted) { say('Not saved: ' + (r?.error ?? 'no answer')); return r; } await M.reload(); const p = pg(); if (p) { const k = p.state.k; p.sync(pick ? { ...k, shape: pick, shapeAt: pick } : k); } say(ok); return r; }
  const api = {
    async save(name) { const p = pg(); if (!p || !A) return { saved: false, error: 'no save server' }; const k = p.state.k; return after(await post('/recipes/bottle-shape', { name, shape: shapeKnobsOf(k), strict: true }), 'Saved to your shapes', null).then(async (r) => { if (r?.id) { const q = pg(); q?.sync({ ...q.state.k, shape: r.id, shapeAt: r.id }); } return r; }); },
    async rename(id, name) { return after(await post('/recipes/bottle-shape/rename', { id, name }), 'Renamed', id); },
    async remove(id) { return after(await post('/recipes/bottle-shape/delete', { id }), 'Deleted (kept in the Library\'s bin)', 'custom'); },
    mount(body, k) {
      const row = body.querySelector('.pg-row[data-k="shape"]'); if (!row) return; const sel = row.querySelector('select');
      if (sel && !sel.dataset.bsh) { sel.dataset.bsh = '1';
        body.addEventListener('change', (e) => { if (e.target === sel && sel.value === SAVE_SHAPE) { e.stopImmediatePropagation(); sel.value = k.shape; saveSmall({ anchor: sel, where: 'Your shapes, in this menu', max: 60, list: [...M.mine, ...Object.entries(SHAPES).map(([id, s]) => ({ id, name: s.label }))], suggest: M.mine.find((s) => s.id === k.shape)?.name ?? SHAPES[k.shape]?.label ?? 'Bottle shape', words: ['reshaped', dayPart(), dayName()], send: async (n) => { const r = await api.save(n); if (!r?.saved && !r?.id) throw new Error(r?.error ?? 'no answer'); return { id: null, name: r.name ?? n }; } }); } }, true); }
      const tools = Object.assign(document.createElement('div'), { className: 'bsh' }); tools.style.cssText = 'display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:-2px 0 6px';
      const isMine = MINE_SHAPE.test(String(k.shape)) && M.mine.some((s) => s.id === k.shape);
      tools.innerHTML = `${isMine ? '<button type="button" class="ui-btn is-sm is-ghost" data-a="ren">Rename</button><button type="button" class="ui-btn is-sm is-ghost" data-a="del">Delete</button>' : ''}<span class="bsh-say" role="status" style="color:var(--ink2,rgba(236,232,223,.64));font-size:12px"></span>`;
      row.after(tools);
      tools.querySelector('[data-a="ren"]')?.addEventListener('click', () => form());
      tools.querySelector('[data-a="del"]')?.addEventListener('click', () => { if (tools.querySelector('.bsh-ask')) return; const ask = Object.assign(document.createElement('span'), { className: 'bsh-ask' }); ask.innerHTML = 'Delete this shape? <button type="button" class="ui-btn is-sm" data-a="yes">Delete</button><button type="button" class="ui-btn is-sm is-ghost" data-a="no">Keep</button>'; tools.append(ask); ask.querySelector('[data-a="yes"]').onclick = () => api.remove(k.shape); ask.querySelector('[data-a="no"]').onclick = () => ask.remove(); });
      function form() {
        tools.querySelector('.bsh-form')?.remove(); const f = Object.assign(document.createElement('form'), { className: 'bsh-form' }); f.style.cssText = 'display:flex;gap:6px;align-items:center;width:100%';
        const cur = M.mine.find((s) => s.id === k.shape);
        f.innerHTML = `<input type="text" maxlength="60" required aria-label="New name" placeholder="New name" style="flex:1;min-width:0" class="ui-input is-sm"><button type="submit" class="ui-btn is-sm">Rename</button><button type="button" class="ui-btn is-sm is-ghost" data-a="x">Cancel</button>`;
        const inp = f.querySelector('input'); if (cur) inp.value = cur.name;
        f.querySelector('[data-a="x"]').onclick = () => f.remove();
        f.onsubmit = async (e) => { e.preventDefault(); const n = inp.value.trim(); if (!n) return; say('Renaming…'); await api.rename(k.shape, n); };
        tools.prepend(f); inp.focus();
      }
    },
  };
  window.__bottleShapes = api; return api;
}

/** the Label section: Upload (a picture from this computer, kept in the Library), Remove; the label's height, size and width are the panel's knobs */
function labelSection(A, pg) {
  let el = document.querySelector('.lplabel'); if (el) el.remove();
  el = Object.assign(document.createElement('section'), { className: 'lplabel' }); el.setAttribute('aria-label', 'Label');
  el.innerHTML = `<h3 style="margin:0 0 6px;font:500 12px/1.3 var(--sans,Inter,sans-serif);display:flex;gap:6px;align-items:center">Label${info('Upload a picture for the label: it wraps round the body at the height and width set in the panel (Label). It is kept in the Library with the bottle you save; without one the bottle wears a plain paper label.')}</h3>
    <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><button type="button" class="ui-btn is-sm" data-a="up">Upload picture</button><button type="button" class="ui-btn is-sm is-ghost" data-a="off" hidden>Remove</button><span class="lpl-say" style="color:var(--ink2,rgba(236,232,223,.64));font-size:12px"></span></div>
    <input type="file" accept="image/png,image/jpeg,image/webp" hidden>`;
  el.style.cssText = 'order:1;font:400 12px/1.4 var(--sans,Inter,system-ui,sans-serif);color:var(--ink,#ece8df)';
  rightColumn().append(el);
  const inp = el.querySelector('input'), say = el.querySelector('.lpl-say'), off = el.querySelector('[data-a="off"]');
  el.querySelector('[data-a="up"]').onclick = () => inp.click();
  off.onclick = () => { pg()?.set('labelUrl', '', { commit: true }); };
  inp.onchange = async () => { const f = inp.files?.[0]; inp.value = ''; if (f) await upload(f); };
  async function upload(f) {
    say.textContent = 'Uploading…';
    try {
      const data = await shrink(f, 2048); const r = await A.post('/recipes/label', { data, name: f.name.replace(/\.[^.]+$/, '') });
      if (!r?.saved) { say.textContent = 'Not saved: ' + (r?.error ?? 'no answer'); return null; }
      const p = pg(); p?.set('labelOn', 1, { commit: false }); p?.set('labelUrl', r.path, { commit: true }); say.textContent = 'In the Library'; return r;
    } catch (e) { say.textContent = /not found/.test(e?.message ?? '') ? 'The save server needs a restart for labels' : 'Not saved: ' + (e?.message ?? e); return null; }
  }
  const api = { el, upload, sync(K) { off.hidden = !K.labelUrl; if (K.labelUrl && !/Upload/.test(say.textContent)) say.textContent = 'Your picture'; else if (!K.labelUrl && say.textContent === 'Your picture') say.textContent = ''; } };
  window.__bottleLabel = api; return api;
}
/** the picture as a data URL at most `max` px wide (webp), for the one POST; the server keeps it as a Library file */
function shrink(file, max) {
  return new Promise((done, no) => { const url = URL.createObjectURL(file), im = new Image(); im.onload = () => { const k = Math.min(1, max / Math.max(im.width, im.height)), c = Object.assign(document.createElement('canvas'), { width: Math.round(im.width * k), height: Math.round(im.height * k) }); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url); done(c.toDataURL('image/webp', 0.9)); }; im.onerror = () => { URL.revokeObjectURL(url); no(new Error('not a picture')); }; im.src = url; });
}
