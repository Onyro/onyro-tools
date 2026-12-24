// library-play-buildings.js: THE BUILDINGS SECTION OF THE PLAYGROUND. library.html?play=buildings[&type=villas] or ?play=family-building[&preset=<id>][&from=<id>] (every building, villa, settlement and district opens here: playable.js isBuildingItem) shows one of the 590 buildings of the gallery (web/presets/buildings-gallery.json, sdk/src/recipes/building-catalog.js: seven types, regions, sizes, plain names) on the shared stage, with: the gallery: a drawer along the bottom (web/library-play-buildings-gallery.js): type tabs, region and size chips, search, pictures; a pick glides to the new building under a quiet veil the panel: the plain sections of sdk/src/recipes/building-panel.js, essentials first, the rest under each section's fold; a hero framing per building (heroPose), a slow turn when left alone, an arrival glide; H (or Full view in the view strip) tucks every panel away for recording, H or Esc brings them back The building recipe's buildings are made here (createBuildings, one box); villas, settlements and districts by Add's own makers (web/build-add-make.js createMakers), so what plays is what lands in a scene. Nothing new is shown before its pipelines are compiled off the frame (sdk/src/shading/layer-warm.js warmSubject, through the compile guard). Saving: saveInfo() answers the shared bar: source = the preset it opened, a plain name. openBuildings({ Q, A, item, id }) -> window.LIBPLAY = { kind: 'buildings', knobs, field, object, info, entry, entries, fly, stats, renderer, camera, scene, set(knobs), preset(id), pick(entry), fit(), clean(on?), saveInfo(), presetsChanged(), snapshot(w, h) }
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { cleanKnobs, buildingName, boxFor, createBuildings } from '/sdk/src/recipes/building-sections.js';
import { sectionsFor, panelRows, fromPanel, isBuildingRecipe } from '/sdk/src/recipes/building-panel.js';
import { classify } from '/sdk/src/recipes/building-catalog.js';
import { ENV } from './library-play-shell.js';
import { sectionStage, sectionDesk, madeSub, warmSub } from './library-play-section.js';   /* the stage, shared with the Plants section */
import { stagePanel, stageEdits, fpsMeter, trisOf } from './library-play-panel.js';
import { mountGallery } from './library-play-buildings-gallery.js';
import './app/switches.js';   /* the Switches row "Buildings gallery open" writes ?gallery=0 into the address before the gallery reads it */
import { districtSections, districtChange, LIVE_KEYS } from '/sdk/src/city/district-panel.js';   /* a settlement or district on the nine District sections */

const FILE = { buildings: 'buildings', villa: 'villas', settlement: 'settlements', town: 'towns' };
const famOf = (recipe) => (recipe === 'building' ? 'buildings' : /^villa/.test(recipe) ? 'villa' : recipe);
const lowerFirst = (s) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);
const J = new Map(); const json = (u) => { if (!J.has(u)) J.set(u, fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null)); return J.get(u); };

export async function openBuildings({ Q = new URLSearchParams(location.search), A = null, item = null, id = null } = {}) {
  const stage = await sectionStage({ id: 'lpbld', label: 'The building' }); if (!stage) return null; const { renderer, scene, camera, controls, fly, woke, snapshot } = stage;

  const gal = (await json('presets/buildings-gallery.json')) ?? { types: [], regions: [], sizes: [], entries: [] }, knobTab = (await json('presets/buildings-knobs.json'))?.recipes ?? {};
  const mineP = ((await json('presets/mine.json'))?.presets ?? []).filter((p) => isBuildingRecipe(p.recipe));
  const mineEntry = (p) => ({ ...classify({ id: p.id, name: p.name, family: famOf(p.recipe), recipe: p.recipe, tags: p.tags ?? [], r: p.proxy?.radius ?? (p.proxy?.w ? Math.max(p.proxy.w, p.proxy.d) / 2 : null), h: p.proxy?.height ?? p.proxy?.h ?? null }, p.params ?? {}), thumb: 'presets/thumbs/' + p.id + '.webp', mine: true });
  let entries = [...gal.entries, ...mineP.map(mineEntry)];
  /* a district drawn straight by the town engine (district-*) has a twin on the settlement system (settlement-district-*) that the District panel edits: the gallery shows the twin, a link opens it */
  const twinOf = (e) => (e?.family === 'town' && /^district-/.test(e.id) ? entries.find((x) => x.id === 'settlement-' + e.id) ?? null : null);
  entries = entries.filter((e) => !twinOf(e));
  /* the District panel's style lists (every style that builds homes) and each place's own layers (a district layer is kept beside them) */
  const SETTLE = import('/sdk/src/city/settlement.js'), STY = (async () => { try { const [B] = await Promise.all([import('/sdk/src/city/buildings/building-styles.js'), import('/sdk/src/city/styles/packs/index.js')]); return B.listStyles().filter((p) => (p.types ?? []).some((t) => /house|terrace|apartment|shop|machiya|townhouse|riad|haveli/.test(t))).map((p) => p.id).sort(); } catch { return []; } })();
  let styles = [], settleOf = () => null; Promise.all([STY, SETTLE]).then(([a, M]) => { styles = a; settleOf = (id) => M.settlementPreset(id); });
  const baseLayers = () => settleOf(S?.K?.preset ?? S?.full?.params?.preset ?? S?.entry?.id)?.layers ?? [];
  const knobsOf = (recipe) => { let k = knobTab[recipe]; if (typeof k === 'string') k = knobTab[k]; return k ?? {}; };
  async function fullOf(e) { if (!e) return null; if (e.mine) return mineP.find((p) => p.id === e.id) ?? null; const j = await json('presets/' + (FILE[e.family] ?? 'buildings') + '.json'); return (j?.presets ?? []).find((p) => p.id === e.id) ?? null; }
  /** the Library's own building preset (an old link to a preset the gallery does not list): its params as a building */
  async function libraryPreset(pid) { if (!pid || !A) return null; try { const a = await A.asset(pid); return a?.preset ? { id: pid, name: a.preset.name ?? a.name, params: a.preset.params ?? {}, proxy: a.preset.proxy ?? null, seed: a.preset.seed ?? 3, recipe: a.preset.recipe ?? 'building' } : null; } catch { return null; } }

  // ---- the subject on the stage: one building (createBuildings) or one Add maker's item; built off the frame, swapped in one frame
  let MK = null; const makers = async () => (MK ??= (await import('./build-add-make.js')).createMakers({ THREE, TSL, scene, camera, renderer, gy: () => 0, rec: () => null, getLook: () => null, toast: (t) => console.warn('[buildings stage]', t) }));
  const stats = { get fps() { return stage.stats.fps; }, buildMs: 0, builds: 0, warmMs: 0, get tris() { return trisOf(D.cur?.group) ?? 0; } };
  const sameShape = (a, b) => a.style === b.style && a.type === b.type && (a.floors ?? 0) === (b.floors ?? 0);
  /*
 * a district with its own ground (a hill, a slope, a cliff) stands on it here:
 * stamps the same strokes on the scene's land instead: web/build-settle-ground.js)
 */
  async function groundMesh(h) {   /* its heights in slices of 5 ms, the old building still on the stage */
    const G = h?.plan?.ground; if (!G || G.skipped || !(G.relief > 0) || typeof h.plan.heightAt !== 'function') return null;
    const R = G.r + G.flat + G.band, [cx, cz] = G.centre, n = 120, pos = new Float32Array((n + 1) * (n + 1) * 3), idx = [];
    let t0 = performance.now(); const rest = async () => { if (performance.now() - t0 > 5) { await new Promise((r) => setTimeout(r, 0)); t0 = performance.now(); } };
    for (let j = 0; j <= n; j++) { await rest(); for (let i = 0; i <= n; i++) { const x = cx - R + (2 * R * i) / n, z = cz - R + (2 * R * j) / n, k = (j * (n + 1) + i) * 3, inR = Math.hypot(x - cx, z - cz) <= R; pos[k] = x; pos[k + 1] = (inR ? h.plan.heightAt(x, z) : 0) + 0.03; pos[k + 2] = z; } }
    await rest();
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1, mx = cx - R + (2 * R * (i + 0.5)) / n, mz = cz - R + (2 * R * (j + 0.5)) / n; if (Math.hypot(mx - cx, mz - cz) <= R) idx.push(a, c, b, b, c, d); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.95 }); mat.color = stage.env.ground.material.color;   /* the stage floor's own colour object: a change of stage light recolours both */
    const mesh = new THREE.Mesh(geo, mat); mesh.name = 'district ground'; mesh.receiveShadow = true; mesh.castShadow = true; mesh.userData.noPad = true;
    return { mesh, dispose: () => { mesh.removeFromParent(); geo.dispose(); mat.dispose(); } };
  }
  async function makeSubject(S) {
    const t0 = performance.now(); let sub;
    if (S.recipe === 'building') {
      const b = S.full?.proxy?.w && sameShape(S.K, S.full.params ?? {}) ? S.full.proxy : boxFor(S.K), f = createBuildings({ THREE, TSL, renderer }, [{ id: 'stage', shape: 'box', pos: [0, b.h / 2, 0], w: b.w, d: b.d, h: b.h, front: 0 }], { params: S.K, seed: S.seed });
      await f.ready; f.group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      sub = { group: f.group, field: f, update: (t, dt) => f.update(camera, t), dispose: () => f.dispose(), box: { min: [-b.w / 2, 0, -b.d / 2], max: [b.w / 2, b.h, b.d / 2] }, attach: () => scene.add(f.group) };
    } else {
      const M = await makers(), px = S.full?.proxy ?? {}, rec = { id: 'stage', progressive: false, kind: 'recipe', family: S.family, recipe: S.recipe, preset: S.full, name: S.name, params: S.K, seed: S.seed, x: 0, y: 0, z: 0, yaw: 0, s: 1, h: px.height ?? 8, r: px.radius ?? 8 };
      const h = await M.make(rec); sub = await madeSub(THREE, h, { r: px.radius ?? 8, height: px.height ?? 8 });
      const gm = await groundMesh(h); if (gm) { h.group.add(gm.mesh); const d0 = sub.dispose; sub.dispose = () => { gm.dispose(); d0(); }; }
    }
    stats.warmMs = await warmSub(stage, sub, 'buildings stage');
    stats.buildMs = Math.round(performance.now() - t0); stats.builds++; return sub;
  }

  const hero = ({ glide = false } = {}) => stage.hero(D.cur?.box ?? { min: [-6, 0, -5], max: [6, 10, 5] }, { glide, big: S.family === 'settlement' || S.family === 'town' || S.recipe === 'villa-street' }), fit = () => hero();

  // ---- what is on the stage: S (its entry, recipe, knobs) and cur (the subject drawn)
  let S = null, pg = null, info = null;   /* S: D.S, what is chosen */
  const KIND = new Map();
  const opened = () => ({ ...(S?.K0 ?? {}) });
  const view = { label: 'Light', options: Object.entries(ENV.looks).map(([k, L]) => [k, L.name, L.name + ' stage light']), initial: ENV.look, set: (v) => ENV.set({ look: v }) };
  const meter = fpsMeter();
  const infoOf = (K) => (S.recipe === 'building' ? sectionsFor('building', K) : S.recipe === 'settlement' ? districtSections(K, knobsOf('settlement'), styles) : sectionsFor(S.recipe, K, { knobs: knobsOf(S.recipe) })), atOpen = () => ({ ...Object.fromEntries(panelRows(infoOf(opened())).map((r) => [r.key, r.value])), ...opened() });   /* what each row read as it opened: */
  function draw() {
    info = infoOf(S.K); KIND.clear();
    const rows = panelRows(info).map((r) => { KIND.set(r.key, r.kind); return r; });
    pg?.destroy(); pg = stagePanel({ id: 'buildings', title: S.name, words: S.recipe === 'building' ? buildingName(S.K) : (S.entry?.kind ?? ''), rows, start: atOpen(), apply, history: false, tris: () => 0, fps: meter.fps, view });
    pg.el.__history = edits;
  }
  /* Undo, Redo, Reset and More like this of the one bar, over the building's whole knobs: a change of style draws another panel and the history stays */
  const edits = stageEdits({ panel: () => pg, read: () => ({ ...(S?.K ?? {}) }), base: opened, write: (k) => { D.hush(); S.K = { ...k }; draw(); rebuild(); } });
  function apply(ch) {
    let redraw = false;
    if (S.recipe === 'building') { for (const [k, v] of Object.entries(ch)) { if (KIND.get(k) !== 'select') { S.K[k] = +v; continue; } if (v === '') delete S.K[k]; else S.K[k] = v; if (k === 'style' || k === 'type' || k === 'landmark' || k === 'vernacular') redraw = true; } }
    else if (S.recipe === 'settlement') {   /* the District panel: 'd:' keys into the district layer; evening and wet streets set on the drawn town at once (no rebuild) */
      const num = Object.fromEntries(Object.entries(ch).map(([k, v]) => [k, KIND.get(k) === 'range' ? +v : v])); S.K = districtChange(S.K, num, baseLayers());
      if (Object.keys(ch).every((k) => LIVE_KEYS.has(k))) { const Q = S.K.layers?.find((l) => l.role === 'district') ?? {}; D.cur?.handle?.settlement?.set?.({ night: +Q.night || 0, wet: +Q.wet || 0 }); edits.applied(ch, (k) => KIND.get(k)); return; }
      redraw = Object.keys(ch).some((k) => k === 'd:ground' || k === 'd:secondStyle');
    }
    else Object.assign(S.K, fromPanel(knobsOf(S.recipe), ch));
    edits.applied(ch, (k) => KIND.get(k)); D.later(redraw, S.recipe === 'building' ? 260 : 650);   /* a villa or a town rebuilds when the hand rests */
  }
  function setWords() { const n = pg?.el.querySelector('.pg-words'); if (n && S.recipe === 'building') n.textContent = [...new Set([S.name, buildingName(S.K)])].join('\n'); }
  const setTitle = () => stage.title({ name: S.name, id: S.entry?.id ?? S.lib ?? null });
  /** the building an entry (or a saved item's knobs) asks for */
  async function chosen(e, { K = null, full: full0 = null } = {}) {
    const full = full0 ?? (await fullOf(e)), recipe = full?.recipe ?? e?.recipe ?? 'building', K0 = { ...(full?.params ?? {}) };
    return { entry: e, lib: e?.id ?? null, recipe, family: e?.family ?? famOf(recipe), full, name: e?.name ?? full?.name ?? 'Building', K0, K: K ? { ...K } : { ...K0 }, seed: full?.seed ?? 3, hold: recipe !== 'building' };
  }
  let gallery = null; const D = sectionDesk(stage, { make: makeSubject, next: chosen, tag: 'buildings stage', light: (bid) => gallery?.set(bid), draw: (n) => { const other = n !== S; S = n; draw(); if (other) edits.clear(); }, hero, rebuilt: setWords,   /* the gallery lights the building that stands on the stage */
    shown: (n, { first }) => { S = n; setTitle(); if (n.entry?.id && !first) { const u = new URLSearchParams(location.search); u.set('play', 'family-building'); u.set('preset', n.entry.id); u.set('from', n.entry.id); u.delete('type'); history.replaceState(null, '', '?' + u); } } }), pick = (e, o) => D.pick(twinOf(e) ?? e, o) /* a town-engine district opens as its editable settlement twin */, rebuild = D.rebuild;

  // ---- the start: a preset (any building, villa, settlement or district), an element saved from here, a type, else the gallery's first
  const famRecipe = /^family-(villa(-[a-z]+)?|settlement|town)$/.exec(String(id ?? ''))?.[1] ?? null;   /* a villa, settlement or town family opens on its first building */
  const startId = Q.get('preset') ?? (id && /^(settlement|district)-/.test(id) ? id : famRecipe ? entries.find((e) => e.recipe === famRecipe)?.id ?? null : null), byId = (x) => entries.find((e) => e.id === x) ?? entries.find((e) => e.id === 'settlement-' + x) ?? null;
  const typeQ = Q.get('type'), firstOf = (t) => entries.find((e) => e.type === t) ?? null;
  const gtype = byId(startId)?.type ?? (typeQ && gal.types.some((t) => t.id === typeQ) ? typeQ : null);
  gallery = mountGallery({ data: { ...gal, entries }, current: startId, type: gtype, onPick: (e) => { woke(); pick(e); }, open: Q.get('gallery') === '0' ? false : null });
  stage.strip(gallery.tab);
  await Promise.all([STY, SETTLE]).catch(() => null);   /* the District panel's lists before the first panel */
  if (item?.playground?.from === 'family-building' && item.playground.knobs) await pick(null, { first: true, K: item.playground.knobs, full: { recipe: 'building', name: item.name, params: { ...item.playground.knobs }, seed: 3 } });
  else if (byId(startId)) await pick(byId(startId), { first: true });
  else if (startId) { const lp = await libraryPreset(startId); if (lp) await pick({ id: startId, name: lp.name, recipe: lp.recipe, family: famOf(lp.recipe), kind: 'Building' }, { first: true, full: lp }); else await pick(firstOf(gtype ?? gallery.filter.type) ?? entries[0], { first: true }); }
  else await pick(firstOf(gtype ?? gallery.filter.type) ?? entries[0], { first: true });
  setTitle();

  // ---- the loop: a made item holds its last picture while it builds (no frame of both, no empty frame)
  stage.loop((t, dt) => { meter.tick(); if (D.holding) return false; MK?.tick(t, dt); D.cur?.update?.(t, dt); });
  /** what the shared Save buttons need: a variation of the preset it opened (so it joins Add in its type at once), a plain name, words, the picture */
  const saveInfo = () => {
    const src = S.entry?.id ?? S.lib ?? null, bld = S.recipe === 'building', knobs = bld ? cleanKnobs(S.K) : { ...S.K }, nm = bld ? buildingName(knobs) : 'My ' + lowerFirst(S.name);
    return { source: src ?? 'family-building', name: nm, presetName: nm, words: `${nm}: made in the Buildings playground from ${S.name}.`, knobs: { ...knobs, seed: S.seed }, base: src ?? 'default', client: 'buildings', thumb: snapshot() };
  };
  const presetsChanged = async () => { J.delete('presets/mine.json'); const m = ((await json('presets/mine.json'))?.presets ?? []).filter((p) => isBuildingRecipe(p.recipe)); for (const p of m) if (!entries.some((e) => e.id === p.id)) { mineP.push(p); const e = mineEntry(p); entries.push(e); gallery.add(e); } };
  window.LIBPLAY = { kind: 'buildings', fromAddress: Q.has('type') ? ['type'] : [], get knobs() { return S.K; }, get field() { return D.cur; }, get object() { return D.cur?.group ?? null; }, oneSave: true, edits, get info() { return info; }, get panel() { return pg; }, get entry() { return S.entry; }, get entries() { return entries; },
    get gallery() { return gallery; }, get veiled() { return stage.veilOn; }, get isClean() { return stage.isClean; }, fly, stats, renderer, camera, scene, controls, fit, pick, saveInfo, presetsChanged, snapshot, clean: stage.clean,
    preset: async (pid) => { const e = byId(pid); if (e) return pick(e); const lp = await libraryPreset(pid); if (lp) return pick({ id: pid, name: lp.name, recipe: lp.recipe, family: famOf(lp.recipe), kind: 'Building' }, { full: lp }); },
    set: async (k) => { for (const [q, v] of Object.entries(k)) { if (v == null || v === '') delete S.K[q]; else S.K[q] = v; } edits.mark(); draw(); await rebuild(); return { ...stats }; } };
  return window.LIBPLAY;
}
