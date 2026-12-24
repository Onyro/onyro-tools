// library-play-plants.js: THE PLANTS SECTION OF THE PLAYGROUND. library.html?play=plants[&type=trees][&preset=<id>]: every land plant the app has (web/presets/plants-gallery.json, sdk/src/recipes/plant-catalog.js) on the sections' shared stage (library-play-section.js: the hero view, the slow turn, the veil, the full view), with: the gallery: library-play-plants-gallery.js (ten types; place, season, height; search) the panel: the plain sections of sdk/src/recipes/plant-panel.js, essentials first, the rest under Fine tuning; an action opens it A plant is made by Add's own makers (web/build-add-make.js), so what stands here is what lands in a scene. Saving goes through the shared bar: a variation of the preset it opened, which joins Add, the brush, Paint and the carpets with it. openPlants({ Q, A, item, id }) -> window.LIBPLAY = { kind: 'plants', knobs, field, object, info, entry, entries, fly, stats, set(knobs), preset(id), pick(entry), fit(), clean(on?), saveInfo(), presetsChanged(), snapshot(w, h) }
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { plantSections, panelRows, fromPanel, asPlaced } from '/sdk/src/recipes/plant-panel.js';
import { classify, isPlantRow } from '/sdk/src/recipes/plant-catalog.js';
import { ENV } from './library-play-shell.js'; import { createMeadow, meadowLooks } from './meadow.js';
import { sectionStage, sectionDesk, madeSub, warmSub } from './library-play-section.js';
import { stagePanel, stageEdits, fpsMeter, trisOf } from './library-play-panel.js';
import { mountGallery } from './library-play-plants-gallery.js';
import { trialTrees } from './library-play-newtrees.js';   /* the new trees beside today's, only on an address with leaf=new or leaf=before */
import './app/switches.js';   /* the Switches row "Gallery open" writes ?gallery=0 before the gallery reads it */

const FILE = { botany: 'botany', gaps: 'gaps', components: 'components', organic: 'presets', blossom: 'blossom', grotto: 'grotto' }, WORLD = { blossom: 'Blossom River', grotto: 'Glow Grotto' };
const lowerFirst = (s) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s), J = new Map(), json = (u) => { if (!J.has(u)) J.set(u, fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null)); return J.get(u); };

export async function openPlants({ Q = new URLSearchParams(location.search), A = null, item = null, id = null } = {}) {
  const TR = trialTrees(Q);
  meadowLooks(ENV);
  const stage = await sectionStage({ id: 'lpplants', label: 'The plant', busy: 'Growing', failed: 'This did not grow.', radius: 400, far: 5200 }); if (!stage) return null; stage.say('making'); const { renderer, scene, camera, controls, fly, woke, snapshot } = stage;

  const meadow = createMeadow({ scene, env: stage.env, ENV, phone: Math.min(innerWidth, innerHeight) < 600 });

  const gal = (await json('presets/plants-gallery.json')) ?? { types: [], places: [], seasons: [], heights: [], entries: [] }, knobTab = (await json('presets/plants-knobs.json'))?.recipes ?? {};
  const famOf = (recipe) => (/^botany/.test(recipe) ? 'botany' : /^gap-/.test(recipe) ? 'gaps' : /^component-/.test(recipe) ? 'components' : /-element$/.test(recipe) ? recipe.replace('-element', '') : 'organic');
  const rowOfMine = (p) => ({ id: p.id, name: p.name, recipe: p.recipe, family: famOf(p.recipe), kind: p.object?.kind ?? p.kind ?? null, tags: p.tags ?? [], h: p.params?.height ?? p.proxy?.height ?? p.proxy?.h ?? 1, r: p.proxy?.radius ?? (p.proxy?.w ?? 1) / 2 });
  const minePlants = async () => ((await json('presets/mine.json'))?.presets ?? []).filter((p) => isPlantRow(rowOfMine(p))), mineEntry = (p) => ({ ...classify(rowOfMine(p), p.params ?? {}), thumb: p.picture || 'presets/thumbs/' + p.id + '.webp', mine: true });
  const mineP = await minePlants(), entries = [...(TR?.entries ?? []), ...gal.entries, ...mineP.map(mineEntry)], byId = (x) => entries.find((e) => e.id === x) ?? null;
  async function fullOf(e) {
    if (!e) return null; if (e.trial) return TR.full(e); if (e.mine) return mineP.find((p) => p.id === e.id) ?? null; const [pid, vid] = e.id.split('~'), p = ((await json('presets/' + (FILE[e.family] ?? 'botany') + '.json'))?.presets ?? []).find((x) => x.id === pid) ?? null;
    if (!p || !vid) return p; const { variationList, variationId } = await import('./library-variations.js'), v = variationList(p.variations).find((x) => variationId(pid, x.name) === e.id); return v ? { ...p, id: e.id, name: e.name, params: { ...p.params, ...(v.knobs ?? {}) } } : p;   /* a component's saved variation: its parent with its knobs, as Add reads it */
  }

  // ---- the subject: one plant by Add's own makers, grown whole, compiled off the frame, swapped in one frame
  let MK = null; const makers = async () => (MK ??= (await import('./build-add-make.js')).createMakers({ THREE, TSL, scene, camera, renderer, gy: () => 0, rec: () => null, getLook: () => null, toast: (t) => console.warn('[plants stage]', t) }));
  const stats = { get fps() { return stage.stats.fps; }, buildMs: 0, builds: 0, warmMs: 0, get tris() { return trisOf(D.cur?.group) ?? 0; } };
  async function make(S) {
    const t0 = performance.now(), M = await makers(), size = S.entry?.sizeM ?? null, height = S.recipe.startsWith('botany') && +S.K.height > 0 ? +S.K.height : size?.[1] ?? S.full?.proxy?.height ?? 1, r = (size?.[0] ?? 0) / 2 || (S.full?.proxy?.radius ?? 0.6);
    const wall = S.full?.object?.kind === 'climber' ? { origin: [-(S.full.proxy?.w ?? 4) / 2, 0, 0], right: [1, 0, 0], up: [0, 1, 0], normal: [0, 0, 1], w: S.full.proxy?.w ?? 4, h: S.full.proxy?.h ?? 2.6 } : null;   /* a climber grows on a wall: the stage stands one behind it */
    const h = await M.make({ id: 'stage', progressive: false, kind: 'recipe', family: S.family, recipe: S.recipe, preset: S.full, object: S.full?.object ?? null, name: S.name, params: S.K, seed: S.seed, x: 0, y: 0, z: 0, yaw: 0, s: 1, h: height, r, copy: false, ...(wall ? { wall } : {}) }); h?.setGrow?.(1, true);   /* Add grows a plant in: here it stands grown. copy false: its own roll, not one of a scene's few shared variants (build-add-make.js copyOn), or Another one would change nothing */
    if (wall && h?.group) { const m = new THREE.Mesh(new THREE.BoxGeometry(wall.w + 0.6, wall.h + 0.3, 0.2), new THREE.MeshStandardNodeMaterial({ color: '#b9b2a4', roughness: 0.96 })); m.position.set(0, (wall.h + 0.3) / 2, -0.11); m.receiveShadow = true; h.group.add(m); const d0 = h.dispose?.bind(h); h.dispose = () => { m.geometry.dispose(); m.material.dispose(); d0?.(); }; }
    const sub = await madeSub(THREE, h, { r, height }); if (size) { const k = height / Math.max(0.01, size[1]), R = Math.max(r * Math.min(k, 3), height * 0.12); sub.box = { min: [-R, 0, -R], max: [R, height, R] }; }   /* framed by its own size: an instanced crown's bounds say nothing */
    stats.warmMs = await warmSub(stage, sub, 'plants stage'); stats.buildMs = Math.round(performance.now() - t0); stats.builds++; return sub;
  }
  const hero = ({ glide = false } = {}) => (meadow.fit(D.cur?.box), stage).hero(D.cur?.box ?? { min: [-3, 0, -3], max: [3, 6, 3] }, { glide, least: 0.12, shadow: 1.5, tight: true }), fit = () => hero();

  // ---- the panel
  let S = null, pg = null, info = null, gallery = null; const meter = fpsMeter(), knobsOf = () => (S.full?.object ? {} : knobTab[S.recipe] ?? {});   /* a pot, a climber on a wall, a laid hedge is made whole by its own maker: only its roll changes */
  const view = { label: 'Light', options: Object.entries(ENV.looks).map(([k, L]) => [k, L.name, L.name + ' stage light']), initial: ENV.look, set: (v) => ENV.set({ look: v }) };
  const read = () => ({ ...(S?.K ?? {}), seed: S?.seed ?? 1 }), base = () => ({ ...(S?.K0 ?? {}), seed: S?.seed0 ?? 1 }), KIND = new Map();
  const edits = stageEdits({ panel: () => pg, read, base, write: ({ seed, ...k }) => { D.hush(); S.K = k; S.seed = seed; draw(); D.rebuild(); } });   /* Undo, Redo, Reset and More like this of the one bar, over the plant's whole knobs and its roll */
  const infoOf = (K, seed) => plantSections(S.recipe, K, { knobs: knobsOf(), entry: S.entry, seed }), atOpen = () => { const b = base(), { seed, ...K } = b; return { ...Object.fromEntries(panelRows(infoOf(K, seed)).map((r) => [r.key, r.value])), ...b }; };   /* what each row read as it opened (as the Buildings panel): a knob the preset leaves out shows its default, and is not "edited" */
  function draw() {
    info = infoOf(S.K, S.seed); const world = WORLD[S.family];
    KIND.clear(); const rows = panelRows(info); for (const r of rows) KIND.set(r.key, r.kind);
    pg?.destroy(); pg = stagePanel({ id: 'plants', title: S.name, words: S.entry?.kind ?? '', rows, start: atOpen(), apply, history: false, tris: () => 0, fps: meter.fps, view,
      actions: world ? [{ label: 'Tune in ' + world, title: `Its shape and colours are set on the ${world} stage`, fn: () => location.assign('/play.html?play=' + encodeURIComponent(S.entry.id)) }] : [] });
    pg.el.__history = edits;
  }
  function apply(ch) { const { seed, ...k } = ch; if (seed != null) S.seed = Math.round(+seed); Object.assign(S.K, fromPanel(knobsOf(), k)); edits.applied(ch, (q) => (q === 'seed' ? 'select' : KIND.get(q))); D.later('species' in k || 'flower' in k, 420); }   /* a tree grows again when the hand rests */
  async function next(e, { K = null, full: f0 = null } = {}) {
    const full = f0 ?? (await fullOf(e)), recipe = full?.recipe ?? e?.recipe ?? 'botany-tree', K0 = asPlaced(recipe, full?.params ?? {}, e?.mine || e?.trial ? 'mine-' : e?.id ?? null, full?.object ?? e?.object ?? null) /* what stands here is what Add places */, { seed: ks, ...K1 } = K ?? {}, seed = Math.round(+(ks ?? full?.seed ?? 1)) || 1;
    return { entry: e, lib: e?.id ?? null, recipe, family: e?.family ?? famOf(recipe), full, name: e?.name ?? full?.name ?? 'Plant', K0, K: K ? K1 : { ...K0 }, seed, seed0: seed, hold: true };
  }
  const D = sectionDesk(stage, { make, next, hero, tag: 'plants stage', light: (pid) => gallery?.set(pid), draw: (n) => { const other = n !== S; S = n; draw(); TR?.show(n.entry); if (other) edits.clear(); },
    shown: (n, { first }) => { stage.title({ name: n.name, id: n.lib }); if (n.entry?.id && !first) { const u = new URLSearchParams(location.search); u.set('play', 'plants'); u.set('preset', n.entry.id); u.delete('type'); history.replaceState(null, '', '?' + u); } } }), pick = D.pick;

  // ---- the start: a preset, a type, else the first of the open tab
  const startId = Q.get('preset') ?? (byId(id) ? id : null), typeQ = Q.get('type'), gtype = byId(startId)?.type ?? (gal.types.some((t) => t.id === typeQ) ? typeQ : null), firstOf = (t) => entries.find((e) => e.type === t && e.thumb) ?? entries.find((e) => e.type === t) ?? entries[0];
  gallery = mountGallery({ data: { ...gal, entries }, current: startId, type: gtype, onPick: (e) => { woke(); pick(e); }, open: Q.get('gallery') === '0' || (startId && Q.get('gallery') !== '1') ? false : null });
  stage.strip(gallery.tab); TR?.mount(stage.stripEl);
  /* the loop first: the first plant is drawn under the veil, so it lifts on a picture and not on an empty canvas */
  stage.loop((t, dt) => { meter.tick(); meadow.tick(camera, fly.mode !== 'orbit'); if (D.holding) return false; MK?.tick(t, dt); D.cur?.update?.(t, dt); });
  await pick(byId(startId) ?? firstOf(gtype ?? gallery.filter.type), { first: true, K: byId(startId) && item?.playground?.knobs ? item.playground.knobs : null });

  /** what the shared Save needs: a variation of the preset it opened (it joins Add, the brush, Paint and the carpets with it), a plain name, words, the picture */
  const saveInfo = () => { const nm = 'My ' + lowerFirst(S.name); return { source: S.lib?.split('~')[0] ?? 'botany-tree-oak', name: nm, presetName: nm, words: `${nm}: made in the Plants playground from ${S.name}.`, knobs: { ...S.K, seed: S.seed }, base: S.lib ?? 'default', client: 'plants', thumb: snapshot() }; };
  const presetsChanged = async () => { J.delete('presets/mine.json'); for (const p of await minePlants()) if (!byId(p.id)) { mineP.push(p); const e = mineEntry(p); entries.push(e); gallery.add(e); } };
  window.LIBPLAY = { kind: 'plants', fromAddress: Q.has('type') ? ['type'] : [], get knobs() { return { ...S.K, seed: S.seed }; }, get field() { return D.cur; }, get object() { return D.cur?.group ?? null; }, oneSave: true, edits, get info() { return info; }, get panel() { return pg; }, get entry() { return S.entry; }, get entries() { return entries; },
    get gallery() { return gallery; }, get veiled() { return stage.veilOn; }, get said() { return stage.said; }, get isClean() { return stage.isClean; }, fly, stats, renderer, camera, scene, controls, fit, pick, ...(TR?.on ? {} : { saveInfo }) /* a new tree is not kept yet: its name means nothing with the new trees off */, presetsChanged, snapshot, clean: stage.clean,
    preset: async (pid) => { const e = byId(pid); if (e) return pick(e); }, set: async (k) => { apply(k); draw(); await D.rebuild(); return { ...stats }; } };
  return window.LIBPLAY;
}
