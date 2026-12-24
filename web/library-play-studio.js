// library-play-studio.js: THE PLAYGROUND'S STAGE ROW, for every item on the playground's stages. ONE Light control: Studio, Art, Clay, Soft and Photo studio in this row (the panel's own Light row is gone); ctx.views() is the open panel's pg.views. Two choices in the right-hand column, nothing new drawn here: the block the item stands on (sdk/src/studio/plinth.js: none, or the polished Carrara block of the villa material library) and the light it is seen in (the playground's own viewing light, or the product studio, sdk/src/studio/stage.js createStudio: its sweep, its named softbox rigs as rect area lights, which it also gives the ray/path tracer through the one light list). The studio here leaves the camera to the playground (ownCamera: false) and keeps the playground's sky (background: false). mountPlayStage({ THREE, TSL, renderer, scene, camera, light (play-host's viewing light), subject: () => Object3D, onTick(fn), defaults: { plinth, light, rig } }) -> { set({ plinth, light, rig }), state, studio } the address can open it: &plinth=marble|none &stagelight=play|photo &rig=<studio rig>; a viewer's last choice is kept in this browser (lens.play.stage)
import { rightColumn } from './library-play-shell.js';
import { info } from './app/info.js';
import { WORDS } from '/sdk/src/ui/words.js';

const KEY0 = 'lens.play.stage', esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ls = { KEY: KEY0, get() { try { return JSON.parse(localStorage.getItem(this.KEY) ?? 'null') ?? {}; } catch { return {}; } }, set(v) { try { localStorage.setItem(this.KEY, JSON.stringify(v)); } catch { /* no storage */ } } };
const CSS = `.lpstage { order: 0; font: 400 12px/1.4 var(--sans, Inter, system-ui, sans-serif); color: var(--ink, #ece8df); display: grid; gap: 6px; }
.lpstage h3 { margin: 0; font: 500 12px/1.3 var(--sans, Inter, sans-serif); display: flex; align-items: center; gap: 6px; }
.lpstage .row { display: grid; grid-template-columns: 52px 1fr; align-items: center; gap: 8px; } .lpstage .row > span { color: var(--ink2, rgba(236,232,223,.64)); }
.lpstage .ui-tabs > button { width: auto; min-width: 0; } .lpstage .lprig { display: flex; flex-wrap: wrap; gap: 2px; height: auto; } .lpstage .lprig > button { flex: 0 0 auto; white-space: nowrap; } .lpstage .row[hidden] { display: none; }`;

export function mountPlayStage(ctx) {
  const { THREE, TSL } = ctx, Q = new URLSearchParams(location.search); ls.KEY = KEY0 + ':' + (ctx.kind ?? 'item'); const kept = ls.get();   /* kept per kind: a bottle stands on its block by default, other items on the floor */
  const st = { plinth: Q.get('plinth') ?? kept.plinth ?? ctx.defaults?.plinth ?? 'none', light: Q.get('stagelight') ?? kept.light ?? ctx.defaults?.light ?? 'play', rig: Q.get('rig') ?? kept.rig ?? ctx.defaults?.rig ?? 'three-point' };
  if (!document.getElementById('lpstage-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'lpstage-css', textContent: CSS }));
  const el = Object.assign(document.createElement('section'), { className: 'lpstage' }); el.setAttribute('aria-label', 'Stage');
  let RIGS = null, studio = null, studioP = null, plinth = null, plinthP = null, lastKey = '';
  const tabs = (k, opts) => `<div class="ui-tabs is-sm ${k === 'rig' ? 'is-wrap lprig' : 'is-fill'}" role="group" data-k="${k}">${opts.map(([v, l, t]) => `<button type="button" data-v="${esc(v)}" title="${esc(t)}" aria-pressed="${st[k] === v}">${esc(l)}</button>`).join('')}</div>`;
  const PLAY = [['studio', 'Studio', 'A clear key, fill and rim light for judging the form'], ['art', 'Art', ''], ['clay', 'Clay', ''], ['soft', 'Soft', '']], PHOTO = ['photo', 'Photo studio', 'A paper sweep and soft boxes, as in a product shot'];
  const views = () => ctx.views?.() ?? { options: PLAY, value: ctx.light?.mode ?? 'studio' }, lightNow = () => (st.light === 'photo' ? 'photo' : views().value);
  const lightRow = () => `<div class="row"><span>${WORDS.light}${info('The light the item is seen in. Photo studio is a product photographer\'s set: a paper sweep and soft boxes, which the Ray/path tracer lights with too.')}</span><div class="ui-tabs is-sm is-wrap" role="group" aria-label="${WORDS.light}" data-k="view">${[...views().options, PHOTO].map(([v, l, t]) => `<button type="button" data-v="${esc(v)}" title="${esc(t)}" aria-pressed="${lightNow() === v}">${esc(l)}</button>`).join('')}</div></div>`;
  let drawn = null;
  function render() { drawn = lightNow();
    el.innerHTML = `<div class="row"><span>Block</span>${tabs('plinth', [['none', 'None', 'The item on the floor'], ['marble', 'Marble', 'A polished white Carrara block']])}</div>`
      + lightRow()
      + `<div class="row" data-rigrow ${st.light === 'photo' ? '' : 'hidden'}><span>Rig</span>${RIGS ? tabs('rig', RIGS.map(([k, r]) => [k, r.label, r.note])) : '<span>…</span>'}</div>`;
  }
  /* the panel set the light itself (an item opened on its own light) */
  document.addEventListener('pg-history', () => { if (lightNow() !== drawn) render(); });
  render(); rightColumn('stage').prepend(el);
  el.addEventListener('click', (e) => { const b = e.target.closest('[data-k] > button[data-v]'); if (!b) return;
    if (b.parentElement.dataset.k === 'view') { const v = b.dataset.v; if (v === 'photo') { set({ light: 'photo' }); return; } if (st.light === 'photo') set({ light: 'play' }); const V = views(); if (V.set) V.set(v); else ctx.light?.set?.(v); render(); return; }
    set({ [b.parentElement.dataset.k]: b.dataset.v }); });
  /*
 * expandByObject 353 ms in a 67 s profile, every 250 ms tick): the precise box walks every vertex (1.46M on the beech); it is kept until the subject changes
 * (its meshes, their geometry and instance versions and counts, their world matrices: a cheap walk of the objects, not the vertices). Nothing to fit (no block, the playground's light): no box at all
 */
  let boxSig = '', boxMemo = null;
  const sigOf = (s) => { let k = s.uuid; s.traverse((o) => { if (!o.visible) return; const g = o.geometry; if (!g) return; const e = o.matrixWorld.elements; const pa = g.attributes?.position; k += '|' + g.id + ':' + (pa?.id ?? '') + '.' + (pa?.version ?? 0) + ':' + g.drawRange.start + '+' + g.drawRange.count + ':' + (o.count ?? '') + ':' + (o.instanceMatrix?.version ?? '') + ':' + (g.instanceCount ?? '') + ':' + [0, 1, 2, 5, 10, 12, 13, 14].map((i) => e[i].toFixed(3)).join(','); }); return k; };
  const box = () => { const s = ctx.subject?.(); if (!s) return null; const k = sigOf(s); if (k === boxSig) return boxMemo?.clone() ?? null; const b = new THREE.Box3().setFromObject(s, true); boxSig = k; boxMemo = b.isEmpty() ? null : b; boxes++; return boxMemo?.clone() ?? null; };
  let boxes = 0;
  const yawNow = (b) => { const c = b.getCenter(new THREE.Vector3()), p = ctx.camera.position; return Math.atan2(p.x - c.x, p.z - c.z) * 180 / Math.PI; };
  const getPlinth = () => (plinthP ??= import('/sdk/src/studio/plinth.js').then((m) => { plinth = m.createPlinth({ THREE, TSL }, 'none'); ctx.scene.add(plinth.mesh); return plinth; }));
  const getStudio = () => (studioP ??= import('/sdk/src/studio/stage.js').then(async (m) => {
    RIGS = m.RIG_ORDER.map((k) => [k, m.RIGS[k]]).filter(([, r]) => r); render();
    studio = m.createStudio({ THREE, TSL, renderer: ctx.renderer, scene: ctx.scene, camera: ctx.camera, ownCamera: false, background: false, dof: false, light: st.rig, backdrop: '#d6d1c9', plinth: 'none', keepTrace: true });
    await studio.ready; await studio.plinthReady; return studio;
  }));
  /** apply the state: the block (the studio's own under its sweep, else the plain one on the playground's floor), the light (the studio's rig, the playground's four lights held off) */
  async function apply() {
    const photo = st.light === 'photo';
    if (photo) { const s = await getStudio(); s.group.visible = true; ctx.light?.hold?.(true); s.setRig(st.rig); await s.setPlinth(st.plinth); }
    else if (studio) { studio.group.visible = false; studio.setRig(studio.rig); ctx.light?.hold?.(false); }
    if (st.plinth !== 'none' && !photo) { const p = await getPlinth(); p.setKind(st.plinth); } else if (plinth) plinth.setKind('none');
    lastKey = ''; refit();
  }
  /** follow the item: refit the block (and the studio round it) when its box changes; the playground's floor goes down to the block's foot */
  function refit() {
    if (st.light !== 'photo' && (!plinth || plinth.kind === 'none')) { const fl = ctx.light?.floor; if (fl && fl.position.y !== 0 && !plinth?.dims) fl.position.y = 0; return; }
    const b = box(); if (!b) return; const key = [b.min.toArray(), b.max.toArray()].flat().map((v) => v.toFixed(3)).join() + st.light + st.plinth;
    if (st.light === 'photo' && studio) { if (key !== lastKey) { studio.frame(ctx.subject(), { yaw: yawNow(b) }); lastKey = key; } return; }
    if (plinth && plinth.kind !== 'none') { const d = plinth.fit(b); const fl = ctx.light?.floor; if (fl) fl.position.y = d.floor; const g = ctx.scene.getObjectByName('stage-ground'); if (g) g.position.y = d.floor; }
    else { const fl = ctx.light?.floor; if (fl && fl.position.y !== 0 && !plinth?.dims) fl.position.y = 0; }
    lastKey = key;
  }
  let t0 = 0; ctx.onTick?.((t) => { if (t - t0 < 250) return; t0 = t; try { refit(); if (st.plinth === 'none' || st.light === 'photo') { const fl = ctx.light?.floor; if (fl && fl.position.y !== 0) fl.position.y = 0; } } catch (e) { console.warn('[stage]', e?.message ?? e); } });
  function set(p) { Object.assign(st, p); ls.set({ plinth: st.plinth, light: st.light, rig: st.rig }); render(); return apply().catch((e) => console.warn('[stage]', e?.message ?? e)); }
  if (st.light === 'photo') getStudio().catch(() => {}); else import('/sdk/src/studio/stage.js').then((m) => { RIGS = m.RIG_ORDER.map((k) => [k, m.RIGS[k]]).filter(([, r]) => r); render(); }).catch(() => {});
  const ready = apply().catch((e) => console.warn('[stage]', e?.message ?? e));
  const api = { set, get state() { return { ...st }; }, get boxes() { return boxes; }, get studio() { return studio; }, get plinth() { return studio && st.light === 'photo' ? studio.plinth : plinth; }, ready, refit };
  window.__playStage = api; return api;
}
