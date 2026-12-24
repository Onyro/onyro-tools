// play-mesh.js: THE SMALL MESH ELEMENTS AS PLAYGROUND CLIENTS: the glass stone (glass-stone.js, the glass member), the white pearl grass (pearl-grass.js) and the moss cushion (moss-cushion.js). Each is one geometry function and a schema; the playground draws a small group of them (a handful of stones, a patch of tufts, a few cushions) so their variety reads, on the stage's floor. In a scene the pearl grass and the moss are carpet members (carpet-members.js meshMember: the carpet's wind, packing and culling); here they stand still with their own vertex colours. meshClient(H, element, { component, extraPresets }) -> client element: index.js CORAL_ELEMENTS' entry with { schema, defaults, PRESETS, geometry(THREE, K, i), material(H, K) }
import { plainOf } from './play-component.js';
import { deformOn, deformGeometry } from '../components/deform.js';
import { mountPartLook, mountPartColours } from '../part-look-ui.js';
import { mountDetailLayers } from '../detail-layers-ui.js';
import { isSectioned, sectionOf, sectionsOf } from '../play-sections.js';
import { BREATH_KNOBS, BREATH, breathes, installBreath } from '../../fields/breath.js';
import { sceneWind } from '../../fields/wind.js';
const abortErr = () => Object.assign(new Error('aborted'), { name: 'AbortError' });
/** a recipe schema (type, default, min, max, desc, options) as the playground's (plain, words, range, int, choice) */
export function playSchema(schema) {
  const out = {}, own = Object.values(schema).some((d) => d.main != null), sec = isSectioned(schema), full = Object.values(schema).some((d) => d.part && d.part !== 'branch' && sectionOf({ part: d.part })); let main = 0, order = 0;   /* a schema with parts (play-sections.js) shows its essential knobs open, in their sections */   /* a schema that names its own first knobs (d.main, an order) shows those; else the first fifteen */
  for (const [k, d] of Object.entries(schema)) {
    if (k === 'seed') continue; const words = d.desc ?? k, plain = d.plain ?? plainOf(words, k);
    let s = null;
    if ((d.type === 'number' || d.type === 'integer') && d.min != null && d.max != null) s = { plain, words, range: [d.min, d.max], int: d.type === 'integer', group: sectionOf(d) ?? 'shape', up: d.up ?? 'more ' + plain, down: d.down ?? 'less ' + plain, ...(d.live ? { live: true } : {}) };
    else if (d.type === 'role' || d.type === 'enum') s = { plain, words, type: 'choice', options: (d.options ?? []).map((v) => [v, String(v)]), group: sectionOf(d) ?? 'colour', named: Object.fromEntries((d.options ?? []).map((v) => [v, v])) };
    else if (d.type === 'color') s = { plain, words, type: 'colour', group: sectionOf(d) ?? 'colour', noun: plain };
    if (!s) continue; if (d.norandom) s.norandom = true; if (d.when) s.when = d.when; if (d.toggle) s.toggle = true; if (d.sub) { s.sub = d.sub; s.subAt = d.subAt ?? 9; } if (d.tier) s.tier = d.tier; if (d.label) s.label = d.label;   /* heavy-rebuild knobs stay out of Randomize (norandom.js) */
    if (own) { if (d.main != null) s.main = d.main; } else if (sec && d.part && sectionOf({ part: d.part })) { if (full) { if (d.tier === 'fine') s.fine = true; else s.main = order++; } else if (d.tier === 'essential') s.main = order++; } else if (!full && (main < 15 || k === 'upLift' || k === 'upTwist')) { s.main = order++; main++; } out[k] = s;
  }
  return out;
}

/* the bar's sections: a schema with parts in the shared order (play-sections.js), else Shape, the item's own groups, Colour; the Look section (parts) last when the item has part looks */
export function playGroups(el, schema) {
  const used = Object.values(schema).map((x) => x.group), ids = [...new Set(used)];
  const base = isSectioned(el.schema) ? sectionsOf(ids) : [...new Set(['shape', ...used, 'colour'])].filter((g) => used.includes(g)).map((g) => [g, g[0].toUpperCase() + g.slice(1)]);
  return el.partLook ? [...base, ['parts', 'Look', true]] : base;
}

export function meshClient(H, el0, o = {}) {
  /*
 * a living element takes the two breath knobs (its Motion section) and breathes on the stage; stones, grass and moss do not. The page's one wind clock runs here too: nothing stepped it on this stage, so
 * the sheets' and hybrids' own sway stood still
 */
  const alive = breathes(el0.meta.id), el = alive ? { ...el0, schema: { ...el0.schema, ...BREATH_KNOBS }, defaults: { ...el0.defaults, breath: BREATH.def, breathSpeed: BREATH.speed } } : el0;
  if (H.onTick && !H.windTick) { H.windTick = true; H.onTick(() => sceneWind().step(H.camera)); }
  const { THREE, group, clear, light } = H, D = el.defaults, presets = {};
  for (const [name, v] of Object.entries(el.PRESETS)) presets[name] = { words: v.about ?? v.words ?? name, knobs: v.knobs ?? {}, component: o.component ?? el.meta.library };
  Object.assign(presets, o.extraPresets ?? {});
  const schema = playSchema(el.schema), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const validate = (k0) => { const k = el.upgrade ? el.upgrade(k0) : k0, out = { ...D }; for (const [key, d] of Object.entries(el.schema)) { const v = k[key]; if (v === undefined) continue;
    if (d.type === 'number' || d.type === 'integer') { let x = +v; if (!Number.isFinite(x)) continue; x = clamp(x, d.min ?? -Infinity, d.max ?? Infinity); out[key] = d.type === 'integer' ? Math.round(x) : x; } else out[key] = v; }
    for (const key of el.extraKnobs ?? []) if (k[key] !== undefined) out[key] = k[key];   /* partLook: a saved object, not a slider; the recipe sanitises it */
    out.seed = Math.max(1, (k.seed ?? D.seed ?? 1) | 0); return out; };
  let mats = [], at = null, hl = -1;
  function frame() { const box = new THREE.Box3().setFromObject(group); if (!box.isEmpty()) H.frame(box, { minRad: 0.05, minY: 0.02 }); }
  const client = {
    id: 'mesh:' + el.meta.id, title: el.meta.name, schema, presets, groups: playGroups(el, schema),   /* an element's sliders grouped by its parts (the anemone engine: column, disc, tentacles, frills, beads, base, colour, cross) */
    steps: [{ id: 'shape', title: el.meta.name, words: el.meta.words, ins: [], keys: Object.keys(schema) }],
    validate, restore: (kn) => ({ ...D, ...kn }),
    /* the colour breakup knobs are live (BREAKUP_SCHEMA live: true): a slider moves a uniform on the material that is up (userData.breakup.set), never a rebuild */
    live: (k) => { for (const m of mats) { m.userData?.breakup?.set?.(k); m.userData?.breath?.set?.(k); } },
    /* a material built without surface layers cannot show the first one (none of the layer code is compiled), nor drop the last: that change rebuilds once (playground.js asks before a live move) */
    rekey: (k) => mats.some((m) => { const h = m.userData?.breakup?.has; return h !== undefined && h !== (Array.isArray(k?.detailLayers) && k.detailLayers.length > 0); }),
    liveKeys: el.extraKnobs ?? [],
    partHighlight: (i) => { hl = i; for (const m of mats) m.userData?.partLook?.highlight?.(i); },
    groupExtra: el.partLook ? (g, body, k, ctl) => { if (g === 'parts') { mountPartLook(body, { desc: el.partLook, K: k, ctl, highlight: (i) => client.partHighlight(i), key: el.meta.id }); if (el.extraKnobs?.includes('detailLayers')) mountDetailLayers(body, { K: k, ctl, key: el.meta.id }); }   /* the surface layers (breakup.js surfaceDetail) under the part looks, for every element that opts in */ else if (g === 'colour') mountPartColours(body, { desc: el.partLook, K: k, ctl, key: el.meta.id }); } : undefined,
    async build(k, { preview = false, frame: doFrame = false, signal } = {}) {
      if (signal?.aborted) throw abortErr(); const K = validate(k), t0 = performance.now();
      /* every item while dragging too (the drag drew 3 of 6 stones, 7 of 24 tufts): what shows is what release gives */
      /* the first of the layout, at the stage's centre (the group of 6 stones or 24 tufts read as a patch) */
      const items = el.layout(K, false).slice(0, 1).map((it) => ({ ...it, at: [0, it.at[1], 0] })), geos = [];
      /* an element with geometryAsync yields between its own builds, so a heavy hero never holds the page past one build */
      for (const [i, it] of items.entries()) { const g = el.geometryAsync ? await el.geometryAsync(THREE, { ...K, ...it.knobs }, i, { signal }) : el.geometry(THREE, { ...K, ...it.knobs }, i); if (signal?.aborted) throw abortErr(); geos.push(deformOn(K) ? deformGeometry(g.clone(), K) : g); }   /* the shared deformers, lift and twist (deform.js), on a copy */
      /* a build whose shader changes (the first surface layer, or the last removed) is compiled off the frame before it is shown: the old item stays drawn meanwhile */
      let pre = null; const hasNow = !!mats[0]?.userData?.breakup?.has, wants = (K.detailLayers?.length ?? 0) > 0;
      if (H.warm && mats.length && hasNow !== wants) { pre = el.material(H, K); if (alive) installBreath(THREE, H.TSL, pre.mat, { kind: el.meta.id, geometry: geos[0], K }); const wg = new THREE.Group(); for (const g of geos) { const m = new THREE.Mesh(g, pre.mat); m.castShadow = m.receiveShadow = true; pre.attach?.(m); wg.add(m); }
        try { await H.warm(wg); } catch (e) { console.warn('[play-mesh] warm:', e?.message ?? e); } wg.clear(); if (signal?.aborted) { pre.mat.dispose?.(); throw abortErr(); } }
      return { tris: geos.reduce((s, g) => s + (g.index ? g.index.count / 3 : g.attributes.position.count / 3), 0), ms: Math.round(performance.now() - t0), apply: () => {
        clear(); for (const m of mats) m.dispose?.(); mats = [];
        const { mat, attach } = pre ?? el.material(H, K); if (alive && !pre) installBreath(THREE, H.TSL, mat, { kind: el.meta.id, geometry: geos[0], K }); mats.push(mat); mat.userData?.partLook?.highlight?.(hl); mat.userData?.breakup?.set?.(K);   /* a rebuild (undo, reset, a non-live slider) keeps the picked part lit and the saved part looks */   // one material for the group: the items differ by their geometry (seed, size), never by their shader
        items.forEach((it, i) => { const m = new THREE.Mesh(geos[i], mat); m.position.set(...it.at); m.rotation.y = it.yaw ?? 0; m.scale.setScalar(it.scale ?? 1); m.castShadow = m.receiveShadow = true; if (alive) { m.frustumCulled = false; /* it breathes past its rest bounds */ if (mat.userData.breath?.free) m.userData.meshlet = false; /* its curl reads attributes the meshlet pass has not */ } attach?.(m); group.add(m); });
        light.kind(false); const key = JSON.stringify([K.size, K.height, K.r]); if (doFrame || key !== at) { at = key; frame(); }
      } };
    },
    reframe: frame,
  };
  return client;
}
