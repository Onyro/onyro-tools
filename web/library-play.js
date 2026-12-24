// library-play.js: THE PLAYGROUND IN THE LIBRARY. library.html?play=<Library id>[&preset=<name>][&light=studio|art|clay|soft] opens that item live: the coral stage (sdk/src/recipes/coral/stage.js), the host (play-host.js: orbit, viewing light, the panel), the item's client (coral/index.js playClientFor: the radial bundle, any component graph, the small meshes; an element made here plays as itself). Above the view: back to the item's Library page, and SAVE TO LIBRARY: The panel's own Save keeps making variations as before. Loaded by library.js only when ?play is in the address; the Library's grid stays as it was otherwise. window.LIBPLAY = { pg, client, id, saveElement() -> Promise<{ id, name }> }
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { createCoralStage } from '/sdk/src/recipes/coral/stage.js';
import { createPlayHost } from '/sdk/src/recipes/coral/play-host.js';
import { playClientFor, CORAL_ELEMENTS } from '/sdk/src/recipes/coral/index.js';
import { shellCss, stageLight } from './library-play-shell.js';
import { mountLookChip } from './library-play-look.js';   /* New look or Today, on the view strip */
import { barActions, viewStrip } from './library-play-bar.js';   /* the one top bar and view strip, the same on every stage */

import { mountTools } from './library-play-tools.js';   /* ONE toolset on every stage: carpets and effectors, Grid, Displace */
import { generalClientFor, hideGround } from './library-play-general.js';   /* THE GENERAL STAGE for every procedural item with no stage of its own */
import { mountPicker } from './library-play-pick.js';
import { isModelItem } from './library-play-parts.js';   /* an imported model (an ABO product, or an element saved from one) plays on this stage: web/library-play-model.js */
import { say as SAY } from './app/say.js';
import { paintLevelSet, PAINT_CARRY } from './library-play-paint.js';   /* the Saved line speaks from the one stack, not the bar */
const CAVES = /^cave-system$/;   // the Cave tool has its own stage (web/library-play-cave.js)
const CLOUDS = /^(cloud-cumulus|clouds-[a-z]+)$/;   // the Clouds tool has its own sky stage (web/library-play-clouds.js)
const BUILDINGS = /^(family-building|buildings|settlement-.+|district-.+|family-villa(-[a-z]+)?|family-settlement|family-town)$/;   /* the Buildings section (?play=buildings&type=villas), and a settlement or district opens on it too; and the villa, settlement and town families (sdk/src/recipes/coral/playable.js sends them here) */
const BLOSSOM = /^(family-blossom-river|blossom-[a-z0-9-]+)$/;
const STRANDS = /^(family-strands|strands-[a-z0-9-]+)$/;   /* the strands stage (web/library-play-strands.js): mycelium webs and tendrils */
const PLANTS = /^plants$/;   /* the Plants section (?play=plants[&type=trees][&preset=<id>]), web/library-play-plants.js; a plant's own link keeps the general stage (Paint, Carpets, Displace) */
const GROTTO = /^(family-glow-grotto|grotto-[a-z0-9-]+)$/;   /* the Buildings stage (web/library-play-buildings.js) */
import { colourTools } from './library-colours.js';
import { canPlay, playUrl, familyOf, presetUrl, stageOf, notYet } from '/sdk/src/recipes/coral/playable.js';
import { differenceWords } from '/sdk/src/recipes/playground.js';
import { kindOf, stemOf } from './library-kind.js';
import { curveEditor, curveStyles } from './recipes-curve.js';
import { info } from './app/info.js';
import { esc } from './library-ui.js';
import { playSaves, stageName } from './library-play-save.js'; import { saveKeys } from './app/save.js'; import { knobWords } from './app/save-name.js';
import { flyControl } from '/sdk/src/recipes/fly-camera.js';
import { fitWhole } from './library-play-fit.js';
import { isBottle, bottleClient } from './library-play-bottle.js';   /* the bottle and jar playground */
const isMembrane = (id, a) => /^(block-membrane|membrane-[a-z0-9-]+)$/.test(String(id)) || a?.playground?.client === 'membrane';   /* web/library-play-membrane.js, loaded only when it opens */
import { mountPlayTrace } from './library-play-trace.js';
import { mountPlayStage } from './library-play-studio.js';
import { beginLoad, noteSettle } from '/sdk/src/lens/settled.js';   /* loading while an item builds, settled once it has drawn with the colour hook in */
/* Decided per item, at the start and at every in-page switch (the picker): the Paint list answers first (2.5 s at most, once per item); a firm empty list, 400 or 404 skips it (an unpainted item after a painted one builds with it, which is the identity). &paintapply=0 turns it off, =1 forces it; a list that cannot be fetched is told by the section's chip */
const paintHook = async () => false;

const CSS = `
body.lplay { overflow: hidden; }
.pg { max-height: calc(100vh - var(--nav-h, 48px) - 28px); }

.pg .pg-acts button, .pg .pg-seg button { font-size: 12px; }
#saystack .lpmade a { color: var(--teal, #8ee0cf); text-decoration: none; margin-left: 4px; } #saystack .lpmade a:hover { text-decoration: underline; } #saystack .lpmade[hidden] { display: none; }
body.lplay .libhead, body.lplay #lmain, body.lplay #workshop, body.lplay #msg { display: none !important; }
#lplay { position: fixed; inset: 0; background: var(--lp-bg, #14161a); }
#lplay canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; }
#lpstate button { all: unset; cursor: pointer; margin-left: 8px; color: var(--teal, #8ee0cf); text-decoration: underline; text-underline-offset: 3px; }
#lpstate button:focus-visible { outline: 1.5px solid var(--teal, #8ee0cf); outline-offset: 2px; }
#lpstate { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%); color: var(--ink3, rgba(236,232,223,.38)); font: 400 12px/1.4 var(--sans, Inter, sans-serif); }
`;

/** the top bar of a tool on its own stage (the Cave, the Clouds): back to the Library, the camera control (Orbit · Fly · Walk, Fit), and when the tool can save, Save to Library and Save as preset */
export function wayBack(Q = new URLSearchParams(location.search)) {
  const b = Q.get('back'); if (b && /^\/[^/\\]/.test(b)) return { href: b, label: 'Builder' };
  try { const r = new URL(document.referrer); if (r.origin === location.origin && /\/library\.html$/.test(r.pathname) && !r.searchParams.has('play')) return { href: r.pathname + r.search, label: 'Library' }; } catch { /* no referrer */ }
  return { href: '/', label: 'Tools' };
}
const homeLink = (w) => `<a class="home ui-btn" href="${esc(w.href)}" title="Back to ${esc(w.label === 'Library' ? 'the Library' : w.label === 'Builder' ? 'the Builder' : 'the Tools')} (Esc)">← ${esc(w.label)}</a>`;
/** the Saved line: a row of the one status stack (app/say.js), shown only while it says something; the bar keeps a hidden anchor of the same class for the tools that place themselves by it */
function madeLine() {
  const el = Object.assign(document.createElement('div'), { className: 'say-row lpmade', hidden: true }); el.setAttribute('role', 'status');
  new MutationObserver(() => { const on = !!el.textContent.trim() || !!el.querySelector('input'); if (el.hidden === on) el.hidden = !on; }).observe(el, { childList: true, subtree: true, characterData: true });
  SAY.adopt('lpmade', el, 30); return el;
}
const escTo = (w) => addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('.scrim, #lppick:not([hidden]), .lpsave [role=menu]:not([hidden]), .rv-pop') && !e.target.closest?.('input,textarea,select')) location.assign(w.href); });
/* lineage: a tool opened from a recipe preset (&from=<Library id>) saves with that preset as its base */
const withFrom = (i, Q) => { const f = Q.get('from'); return f ? { ...i, base: f, from: f } : i; };
/*
 * a stage panel's own Save buttons (a stage built before the one Save) are hidden: the bar's Save is the one place. Watches the panels, as stages redraw them.
 * a section that keeps ANOTHER thing than the stage says data-own-save and keeps its button: the cave's Carpet, whose Save this hid.
 */
function hideStageSaves() {
  const sweep = () => { for (const b of document.querySelectorAll('.lpanel button, .lpanel [role=button], .pg button')) if (!b.closest('#lpbar, [data-own-save]') && /^Save\b/.test((b.textContent || b.title || '').trim()) && !b.hidden) b.hidden = true; };
  sweep(); new MutationObserver(sweep).observe(document.body, { childList: true, subtree: true });
}
function toolBar(P, A, Q = new URLSearchParams(location.search), id = null) {
  document.head.append(Object.assign(document.createElement('style'), { textContent: shellCss() + CSS })); const bar = Object.assign(document.createElement('div'), { id: 'lpbar' });
  const W0 = wayBack(Q); bar.innerHTML = homeLink(W0) + '<span class="made" hidden aria-hidden="true"></span>'; escTo(W0);
  document.body.append(bar); const strip = viewStrip(), acts = barActions(bar); if (P?.fly) strip.prepend(flyControl(P.fly));
  const made = madeLine();
  /* the Grid for scale and height on every stage that has an object on a ground (not the Cave, an interior, nor the Clouds, a sky); hidden for the picture a save takes */
  /* every stage with an element on a ground gets the one toolset (library-play-tools.js): carpets and effectors on the element, Grid, Displace. Not the Cave (an interior) nor the Clouds (a sky). */
  const LP = () => window.LIBPLAY ?? {}, subject = () => LP().object ?? LP().inst?.group ?? LP().field?.group ?? LP().main?.group ?? LP().group ?? null;   /* LIBPLAY.object, the one element a stage shows */
  const tools = P?.scene && P?.camera && !/^(cave|clouds)$/.test(P.kind) ? mountTools({ THREE: P.THREE ?? THREE, TSL, scene: P.scene, camera: P.camera, renderer: P.renderer, controls: P.controls ?? null, subject, ground: () => P.ground ?? null, bar: strip, stage: P.kind ?? 'stage' }) : null;
  import('./library-play-meshlets.js').then((m) => m.mountMeshlets({ P, id })).catch((e) => console.warn('[meshlets toggle]', e?.message ?? e));   /* the Meshlets toggle on every tree's panel */
  const grid = tools?.grid ?? null; if (tools) { tools.attach(id ?? P.kind, 'default'); P.tools = tools; }
  const look = document.querySelector('.lplook'), pan = document.querySelector('.lpanel'); if (look && pan) pan.append(look);   /* the stage light row joins the panel: no floating pill */
  const still = (f) => (grid ? grid.quiet(f) : f());
  if (window.LIBPLAY?.panel?.views) stageLight(() => window.LIBPLAY?.panel?.views ?? null);   /* the one Light control, in the Stage fold */
  if (P?.saveInfo) {   /* the one save (library-play-save.js). The Buildings and the Plants keep an item (oneSave); the Cave keeps a preset, in its chips and the Library */
    const PS = playSaves({ A, anchor: () => acts.button(), stage: { path: P.kind === 'cave' ? 'preset' : 'element', info: async () => { const i = withFrom(await still(() => P.saveInfo()), new URLSearchParams(location.search)); return { ...i, name: stageName(i, LP().edits?.opened ?? null) }; },
      on: (i) => LP().entry?.id ?? (/^(default|)$/.test(i.base ?? '') || /^(component|mine)-/.test(id ?? '') ? id ?? P.kind : i.base), fromAddress: () => P.fromAddress ?? [], saved: (r, over) => P.presetsChanged?.(over ? null : r.id) } });
    document.addEventListener('pg-history', ({ detail: d }) => { if (!d.changed && !d.canUndo && !d.canRedo) PS.forget(); }); document.addEventListener('click', (e) => { if (e.target.closest?.('.lpanel [data-p]')) PS.forget(); });   /* another item, or a preset, picked: the next Save is about that one */
    acts.set(PS.menu); saveKeys({ save: () => acts.press('save') });
  }
  hideStageSaves();
  if (P?.renderer && P?.scene && P?.camera) mountPlayTrace({ renderer: P.renderer, scene: P.scene, camera: P.camera });   /* the one tracer on every tool stage too */
  return bar;
}

/** open the playground over the Library page: id the Library item; A the Library api (library-ui.js api) */
/* A component's own file is static: read it first, once, and only then the server. */
const FASTP = new Map();
function fastAssets(A) {
  if (!A || A.__fast) return A;
  const asset = (id) => { if (FASTP.has(id)) return FASTP.get(id); const p = (async () => { if (/^component-/.test(String(id))) { const st = await fetch('/library/component/' + encodeURIComponent(id) + '/asset.json', { signal: AbortSignal.timeout(4000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null); if (st?.id) return st; } return A.asset(id); })(); FASTP.set(id, p); p.catch(() => FASTP.delete(id)); return p; };
  return Object.assign(Object.create(A), { asset, __fast: true });
}
export async function openPlay(id, A, Q = new URLSearchParams(location.search)) {
  if (/^member:/.test(String(id))) return (await import('./library-play-member.js')).openMember({ id });   /* a carpet member no Library item stands for, for the far pictures' baker */
  A = fastAssets(A);
  // a recipe preset opens on its family's stage with its knobs as the start; no stage: the calm line in the item page
  let sv = null; if (/^component-/.test(String(id))) { try { sv = await A.asset(id); } catch { /* the Library is away */ } }
  const sFrom = sv?.playground?.from;
  if (STRANDS.test(String(id)) || sFrom === 'family-strands') { let it = null; try { it = await A.asset(id); } catch { /* the Library is away */ } const m = await import('./library-play-strands.js'); const P = await m.openStrands({ Q, A, item: it, id: it?.id ?? id }); if (P) mountPicker({ bar: toolBar(P, A, Q, id), A, elements: CORAL_ELEMENTS, canPlay, onPick: (to, preset) => location.assign(playUrl(to, preset ?? undefined)) }).set(id, it?.name ?? 'Strands'); return P; }
  if (GROTTO.test(String(id)) || sFrom === 'family-glow-grotto') { let it = null; try { it = await A.asset(id); } catch { /* the Library is away */ } const m = await import('./library-play-grotto.js'); const P = await m.openGrotto({ Q, A, item: it, id }); if (P) mountPicker({ bar: toolBar(P, A, Q, id), A, elements: CORAL_ELEMENTS, canPlay, onPick: (to, preset) => location.assign(playUrl(to, preset ?? undefined)) }).set(id, it?.name ?? 'Glow Grotto'); return P; }
  if (BLOSSOM.test(String(id)) || sFrom === 'family-blossom-river') { let it = null; try { it = await A.asset(id); } catch { /* the Library is away */ } const m = await import('./library-play-blossom.js'); const P = await m.openBlossom({ Q, A, item: it, id }); if (P) mountPicker({ bar: toolBar(P, A, Q, id), A, elements: CORAL_ELEMENTS, canPlay, onPick: (to, preset) => location.assign(playUrl(to, preset ?? undefined)) }).set(id, it?.name ?? 'Blossom River'); return P; }
  if (!canPlay({ id }) && Q.get('stage') !== 'playground' && !BLOSSOM.test(String(id)) && !CAVES.test(String(id)) && !CLOUDS.test(String(id)) && !BUILDINGS.test(String(id)) && !PLANTS.test(String(id))) {   /* &stage=playground keeps a carpet or a forest here (the Library lists them to the Carpet maker; the general stage grows them as a patch) */ let pa = null; try { pa = await A.asset(id); } catch { /* the Library is away */ } if (pa && !isBottle(id, pa) && familyOf(pa)) { location.replace(presetUrl(pa)); return null; } }
  // a tool on its own stage: the Cave (and an element saved from it: playground.from cave-system), the Clouds; each gets the shared bar
  let saved = null; if (!CAVES.test(String(id)) && !CLOUDS.test(String(id)) && /^component-/.test(String(id))) { try { saved = await A.asset(id); } catch { /* the Library is away */ } }
  if (CAVES.test(String(id)) || saved?.playground?.from === 'cave-system') { const m = await import('./library-play-cave.js'); const P = await m.openCave({ Q, A, item: saved }); if (P) mountPicker({ bar: toolBar(P, A), A, elements: CORAL_ELEMENTS, canPlay, onPick: (to, preset) => location.assign(playUrl(to, preset ?? undefined)) }).set(P.opened?.id ?? saved?.id ?? 'cave-system', P.opened?.name ?? saved?.name ?? 'Caves'); return P; }
  if (CLOUDS.test(String(id))) { const m = await import('./library-play-clouds.js'); const P = await m.openClouds({ Q }); if (P) mountPicker({ bar: toolBar(P, A), A, elements: CORAL_ELEMENTS, canPlay, onPick: (to, preset) => location.assign(playUrl(to, preset ?? undefined)) }).set('cloud-cumulus', 'Clouds'); return P; }
  if (PLANTS.test(String(id))) { const m = await import('./library-play-plants.js'); const P = await m.openPlants({ Q, A, id }); if (P) mountPicker({ bar: toolBar(P, A, Q, 'plants'), A, elements: CORAL_ELEMENTS, canPlay, onPick: (to, preset) => location.assign(playUrl(to, preset ?? undefined)) }).set('plants', 'Plants'); return P; }
  if (BUILDINGS.test(String(id)) || saved?.playground?.from === 'family-building') { const m = await import('./library-play-buildings.js'); const P = await m.openBuildings({ Q, A, item: saved, id }); if (P) mountPicker({ bar: toolBar(P, A, Q, saved?.id ?? 'family-building'), A, elements: CORAL_ELEMENTS, canPlay, onPick: (to, preset) => location.assign(playUrl(to, preset ?? undefined)) }).set(saved?.id ?? 'family-building', saved?.name ?? 'Buildings'); return P; }
  document.head.append(Object.assign(document.createElement('style'), { textContent: shellCss() + CSS })); document.body.classList.add('lplay');
  const root = Object.assign(document.createElement('div'), { id: 'lplay' }), canvas = document.createElement('canvas'), state = Object.assign(document.createElement('div'), { id: 'lpstate', textContent: 'Growing' });
  canvas.setAttribute('aria-label', 'The element, live'); root.append(canvas, state); document.body.append(root);
  if (!navigator.gpu) { state.textContent = 'The playground needs WebGPU: open it in a recent Chrome or Edge.'; return null; }
  /* a build that fails says so. One short line and a Retry (a fresh page: a fresh GPU device), from a thrown error, a lost device, or no sign of life for 60 s; the details go to the console, not the screen. */
  let failed = false, loadN = 0;   /* loadN: which open() owns the page's load signal (a stale open never settles or caps a newer one) */
  const settleIf = (n, v) => { if (n === loadN) noteSettle(window, v); };
  const fail = (why) => {
    if (failed) return; failed = true; noteSettle(window, 'cap'); console.warn('[library-play] the build did not finish:', why?.message ?? why); if (window.LIBPLAY) window.LIBPLAY.failed = String(why?.message ?? why);
    if (!state.isConnected) root.append(state);
    const retry = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Retry', onclick: () => location.reload() });
    state.replaceChildren(document.createTextNode('This did not grow.'), retry); state.setAttribute('role', 'status');
  };
  const within = (p, ms, what) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error(what + ' did not answer in ' + ms / 1000 + ' s')), ms); })]).finally(() => clearTimeout(t)); };
  const STAGE_MS = 60000;
  const bar = Object.assign(document.createElement('div'), { id: 'lpbar' });
  const W0 = wayBack(Q); bar.innerHTML = homeLink(W0) + '<span class="made" hidden aria-hidden="true"></span>';
  document.body.append(bar);
    const strip = viewStrip(), SM = barActions(bar), made = madeLine(), btn = { set disabled(on) { SM.busy(on); } };   /* btn: the saves held while an item builds */
  const showBack = () => {};   /* the way back is the bar's first link now */

  let requiredLimits = null; try { if (localStorage.getItem('gl.pg.meshlets') === '1') requiredLimits = await (await import('/sdk/src/speed/meshlet-hybrid.js')).meshletLimits(); } catch { requiredLimits = null; }
  let stage; try { stage = await within(createCoralStage({ THREE, TSL, canvas, mode: 'play', requiredLimits }), STAGE_MS, 'the GPU'); } catch (e) { fail(e); return null; }
  try { stage.renderer?.backend?.device?.lost?.then((i) => { if (!document.hidden || i?.reason !== 'destroyed') fail('the GPU device was lost: ' + (i?.message ?? i?.reason ?? '')); }); } catch { /* no device to watch */ }
  const mapCss = () => Promise.all([['/map/map.css', 'gm-css'], ['/map/built.css', 'gm-built-css']].map(([href, cid]) => new Promise((done) => { if (document.getElementById(cid)) return done(); const l = Object.assign(document.createElement('link'), { id: cid, rel: 'stylesheet', href }); l.onload = l.onerror = () => done(); document.head.append(l); setTimeout(done, 4000); })));
  const openMap = async (o) => (await import('./map/view.js')).openMap(o);
  let CT = null; const T = () => (CT?.id === L.id ? CT.t : (CT = { id: L.id, t: colourTools(L.id) }).t);   // the colour tools, seeded by the item on the stage
  const colours = { palettes: () => T().palettes(), fromPalette: (...a) => T().fromPalette(...a), suggest: (...a) => T().suggest(...a), roll: (...a) => T().roll(...a) };
  let H; try { H = await within(createPlayHost(stage, { ui: { curveEditor, curveStyles, info, colours } }), STAGE_MS, 'the stage'); } catch (e) { fail(e); return null; }
  import('./library-play-meshlets.js').then((m) => m.mountMeshlets({ P: { renderer: H.renderer, scene: H.scene }, id })).catch((e) => console.warn('[meshlets toggle]', e?.message ?? e));   /* the Meshlets toggle on the coral and general stages' panel */
  const tools = mountTools({ THREE, TSL, scene: H.scene, camera: H.camera, renderer: H.renderer, canvas: H.canvas, controls: H.controls, onTick: H.onTick, subject: () => H.group, extent: () => (L.isGeneral ? L.general?.box ?? null : null) /* the general stage's own box for the Grid when the meshes' say nothing (a grove tree before its first update) */, ground: () => H.scene.getObjectByName('stage-ground') ?? H.light?.floor ?? null, bar: strip, stage: 'coral' }), grid = tools.grid;   /* the one toolset (the Grid in the bar, carpets and effectors, Displace) */
  H.fit = () => fitWhole(H);   /* the whole drawn item, centred in the free view, any height */
  H.setView = ({ target, distance, azimuth = 0.6, elevation = 0.15 }) => { const T = new THREE.Vector3(...target), ce = Math.cos(elevation); H.controls.target.copy(T); H.camera.position.set(T.x + distance * ce * Math.sin(azimuth), T.y + distance * Math.sin(elevation), T.z + distance * ce * Math.cos(azimuth)); H.camera.near = Math.min(H.camera.near, Math.max(0.005, distance * 0.02)); H.camera.updateProjectionMatrix(); H.controls.update(); return { position: H.camera.position.toArray(), target: T.toArray() }; };   /* the camera at a target and distance (azimuth and elevation in radians), for a close still of one detail; nothing in the app calls it */
  const look = mountLookChip(strip); if (H.fly) strip.prepend(flyControl(H.fly));   /* the camera on screen for every item */
  /*
 * every still showed the first frame while the camera read back moved, and H.snapshot came back black): a frame of the stage is drawn to the canvas. A render or
 * output target left set between frames by any caller would send every later frame into that target; the loop puts the canvas back and counts it, never while a compile is between its items (it owns the target then) (stage.targetLeaks, the last target's name in leakedTarget)
 */
  const loop = () => { const R = stage.renderer, t = R?.getRenderTarget?.() ?? null, o = R?.getOutputRenderTarget?.() ?? null;
    if ((t || o) && !R._precompilationState) { stage.targetLeaks = (stage.targetLeaks ?? 0) + 1; stage.leakedTarget = String((t ?? o)?.texture?.name || (t ?? o)?.name || ((t ?? o)?.width + 'x' + (t ?? o)?.height)) + (t ? '' : ' (output)'); if (t) R.setRenderTarget(null); if (o) R.setOutputRenderTarget(null); }
    stage.draw(); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  /* the Stage row (a marble block, the product studio's light) and the one Ray/path tracer, for every item this stage opens */
  mountPlayStage({ THREE, TSL, renderer: H.renderer, scene: H.scene, camera: H.camera, light: H.light, views: () => window.PLAYGROUND?.views ?? null, subject: () => H.group, onTick: H.onTick, kind: isBottle(id) ? 'bottle' : 'item', defaults: { plinth: isBottle(id) ? 'marble' : 'none' } });
  mountPlayTrace({ renderer: H.renderer, scene: H.scene, camera: H.camera });
  const L = { id: null, asset: null, name: '', client: null, pg: null, H, stage };
  const fxP = tools.fx;   /* Carpet this object and Add effector on any item, saved with its preset (mounted by the toolset) */

  const picker = mountPicker({ bar, A, elements: CORAL_ELEMENTS, canPlay, onPick: (to, preset) => open(to, preset ?? null).catch(fail) });

  /** open an item (the first, or another without reloading: the stage and its compiled materials stay) */
  /* a stale open() that throws must not fail the newer load: the error only goes on while this open still owns the load */
  async function open(to, preset = null) { const n = loadN + 1; try { return await open0(to, preset); } catch (e) { if (n === loadN) throw e; console.warn('[library-play] a superseded open failed:', e?.message ?? e); return null; } }
  async function open0(to, preset = null) {
    if (CLOUDS.test(String(to))) { location.assign(playUrl(to, preset ?? undefined)); return null; }
    /* the Clouds tool opens on its own stage (above) */
    const myLoad = ++loadN; beginLoad(window); failed = false; if (window.LIBPLAY) window.LIBPLAY.failed = null;   /* the item is rebuilding: loading until it has drawn; an earlier failed item no longer holds the page failed */
    const alive = setTimeout(() => { if (myLoad === loadN) fail('nothing grew in 60 s'); }, 60000), giveUp = () => { clearTimeout(alive); settleIf(myLoad, 'cap'); };
    let asset = null; try { asset = await A.asset(to); } catch { /* the Library is away: the code's own presets still play */ }
    const name = asset?.name ?? to.replace(/^component-/, '').replace(/-/g, ' ');
    const membrane = isMembrane(to, asset), bottle = !membrane && isBottle(to, asset), model = !bottle && !membrane && isModelItem(asset ?? { id: to }), coral = !bottle && !model && !membrane && (asset ? canPlay(asset) : canPlay({ id: to })); let client = null;
    if (membrane) { const m = await import('./library-play-membrane.js'); client = await m.membraneClient(H, to, { asset, A }); }
    else if (bottle) { hideGround(); client = await bottleClient(H, to, { asset, A }); }
    else if (model) { const m = await import('./library-play-model.js'); const c = await m.modelClientFor(H, to, { asset, A }); if (c.why) { made.textContent = `${name}: ${c.why}.`; giveUp(); return null; } client = c; }
    else if (coral) { hideGround(); client = await playClientFor(H, to, { asset }); }
    else {   /* everything else in scope opens on THE GENERAL STAGE (library-play-general.js): its own recipe, knobs, presets, Seed and Next, on the stage ground */
      const why = asset ? (stageOf(asset) === 'general' || asset.preset?.recipe === 'carpet-layers' ? null : notYet(asset) ?? 'it has no stage') : null;
      const g = why ? { why } : await generalClientFor(H, to, { asset, A, rebuild: () => { const pg = L.pg; if (pg && L.client === g) g.build(pg.state.k, { frame: true }).then((r) => { if (L.client === g && L.pg === pg) r?.apply(); }).catch((e) => console.warn('[library-play] ground:', e?.message ?? e)); } });
      if (g.why) { made.textContent = `${name}: ${g.why}.`; if (window.LIBPLAY) window.LIBPLAY.general = { id: to, state: 'error', error: g.why }; giveUp(); return null; }
      client = g;
    }
    if (!client) { made.textContent = `${name} has no playground yet.`; giveUp(); return null; }
    PS = playSaves({ A, anchor: () => SM.button(), stage: client.saveStage ?? itemStage }); SM.set(PS.menu); L.variation = null;
    const lightNow = L.pg ? H.light.mode : Q.get('light'), dir = L.pg ? H.camera.position.clone().sub(H.controls.target).normalize() : null;   // switching in place keeps the light and the camera's heading
    await paintHook(to, A.base);
    if (myLoad !== loadN) { clearTimeout(alive); return null; }   /* a newer open took the stage while this one awaited: it must not destroy the newer playground */
    L.client?.leave?.(); L.pg?.destroy(); H.clear(); btn.disabled = true; made.textContent = '';
    bar.querySelector('.fav-bar')?.remove();
    if (preset && preset === Q.get('variation') && client.presets && !(preset in client.presets)) preset = null;   /* a name that is no preset here (a saved variation's, ?variation=) opens on the item's own first */
    let pg; try { pg = H.start(client, { save: A.base, saveButton: false, bar: true, viewOut: true, initialLight: lightNow, preset: preset ?? client.openOn, pills: false, saved: false, carry: PAINT_CARRY, onCarry: (k, v) => paintLevelSet(v), libraryHref: () => null }); } catch (e) { fail(e); return null; }   /* no Saved list and no family pills in the panel: the Library shows both; See in Library lands on the item with all its variations */
    Object.assign(L, { id: to, asset, name, client, pg, isGeneral: !coral }); if (coral) L.general = null; window.PLAYGROUND = pg;
    if (location.search.includes('play=') && new URLSearchParams(location.search).get('play') !== to) { const u = new URLSearchParams(location.search); u.set('play', to); u.delete('preset'); history.replaceState(null, '', '?' + u); }
    picker.set(to, name);
    fxP.then((fx) => fx?.attach(to, preset ?? client.openOn ?? pg.state.preset));
    pg.ready.then(async () => { clearTimeout(alive); if (L.pg !== pg) return; if (!pg.last) { fail('the first build failed'); return; } failed = false; if (window.LIBPLAY) window.LIBPLAY.failed = null; if (dir) { const t = H.controls.target, d = H.camera.position.distanceTo(t); H.camera.position.copy(t).addScaledVector(dir, d); H.controls.update(); }   // the new element's fitted distance, the old heading
      state.remove(); btn.disabled = false; look.show(H.group);
      for (let i = 0; i < 3; i++) await new Promise((r) => { const t = setInterval(() => { if (document.hidden) { clearInterval(t); r(); } }, 250); requestAnimationFrame(() => { clearInterval(t); r(); }); });   /* a real frame, or the end of the wait when the tab is hidden (it draws none) */
      if (L.pg === pg) settleIf(myLoad, true);   /* the camera is back on its heading first (no flick), then three drawn frames, the colour hook already installed (paintHook ran before the build): settled */
    }, (e) => { clearTimeout(alive); if (L.pg === pg) fail(e); });
    return pg;
  }

  // ---- WHAT A SAVE KEEPS (library-play-save.js runs it): a name from what changed (the panel's own words), the view as its picture, its source's Library id as what it is made from
  const itemStage = { path: 'element',
    async info() {
      const { pg, client, asset, name } = L, st = pg.state, P = client.presets[st.preset] ?? {}, base = client.validate({ ...(P.knobs ?? {}), ...(P.look ?? {}) }), diff = differenceWords(client.schema, base, st.k, 3), words = diff.length ? diff : knobWords(base, st.k);
      const kd = kindOf({ client: client.id, preset: st.preset, knobs: st.k, assetName: name, kind: asset?.playground?.kind }), stem = words.length || st.k.seed !== base.seed ? stemOf(kd, words, 'another one') : kd.name;
      let thumb = ''; try { thumb = await grid.quiet(() => (globalThis.__paintHistory?.withoutPaint ? globalThis.__paintHistory.withoutPaint(() => H.snapshot(288, 216)) : H.snapshot(288, 216))); } catch (e) { console.warn('[library-play] thumbnail:', e?.message ?? e); }
      return { source: P.component ?? asset?.id ?? L.id, name: stem, words: `${P.words ?? st.preset}; changed: ${words.join(', ') || 'the seed'}. Made in the playground from ${kd.name}.`, knobs: st.k, base: st.preset, client: client.id, kind: kd.key, thumb, canSave: client.canSave ? () => client.canSave(st.k) : null /* an element may say a save could not be placed */, differ: (from, n) => differenceWords(client.schema, { ...base, ...from }, st.k, n) };
    },
    on: () => L.id, variation: () => L.variation,
    async saved(r, over) { if (over || !r.id) return; L.variation = null; (await fxP)?.copyTo(r.id); },   /* a new item keeps its carpets and effectors */
    async offline(n) { const v = await grid.quiet(() => L.pg.save(n)); return v ? { id: null, name: v.name } : null; } };
  let PS = null; saveKeys({ save: () => SM.press('save') });
  escTo(W0);   // Esc goes the one way back
  window.LIBPLAY = Object.assign(L, { open, saveElement: () => PS?.run(true) });
  addEventListener('pagehide', () => { try { L.client?.leave?.(); } catch (e) { /* the page is going */ } });   /* builds never shown are let go with the page */
  const vn = Q.get('variation');   /* a variation tile in the Library opens the playground on it: a preset by its name, else the saved variation of that name */
  let opened = null; try { opened = await open(id, Q.get('preset') ?? vn); } catch (e) { fail(e); return L; }
  if (opened && vn && L.client?.presets?.[vn] && opened.state.preset !== vn) opened.load(vn);
  else if (opened && vn && !L.client?.presets?.[vn]) opened.ready.then(() => opened.refreshSaved()).then(() => { const i = opened.saved.findIndex((v) => v.name === vn || v.shown === vn); if (i >= 0 && L.pg === opened) { const v = opened.saved[i]; opened.loadSaved(i); L.variation = v.where === 'browser' ? null : { id: v.component, name: v.shown, variation: v.name, category: v.category, scope: v.scope }; } else if (i < 0) made.textContent = `${vn} is not saved here any more.`; }).catch((e) => console.warn('[library-play] variation:', e?.message ?? e));
  if (!opened && !failed) state.textContent = made.textContent || 'This item has no playground yet.';
  return L;
}
