// build-layers.js: THE LAYERS SECTION OF A FOREST'S CARD. A forest is its params.layers = [{ role: canopy | understorey | ground | emergent, mix, density, shade,...}] (sdk/src/recipes/carpet-layers.js planLayers). This file edits them as a hierarchy: forest (Tree height and its variation: the overall multiplier) -> layer (density, Scale, Scale variation, Colours) -> member (Share, Size range, Density jitter, Colours) Each level multiplies the one above and every default is 1 with no extra variation, so nothing changes until a slider moves; colours inherit forest -> layer -> member until set. A layer's members are saved as `members: [{ id, ratio, sizeRange?, jitter?, colours? }]` (ratios sum to 1); `mix` stays the fallback (words or the preset's list) and the engine reads `members` when present (normLayers). layerRows({ id, P, setP, pickMember, save, known }) -> card rows (section, chips, range, colours, link); the chips row's items click to open one thing at a time (openKey) normLayers(layers) -> the layers as the planner reads them (mix from members) scaleTrees(trees, layers) -> the layer's scale variation, each member's size range and density jitter on the planned trees mergeColours(forest, layer, member) -> the one colours record a tree takes memberIdOf(ix, known) -> the engine's member id for an Add tile, or null when a wood cannot grow it yet
import { colourRows, cleanRecord, mergeColours } from './build-colours.js';
import { WORDS } from '/sdk/src/ui/words.js';
import * as MKN from '/sdk/src/recipes/member-knobs.js';
import { memberIdOf as libMemberId } from '/sdk/src/recipes/library-mesh.js';   /* a Library mesh as a member */
import { SCALE_RANGE } from './build-effectors-core.js';import { FINENESS, FINENESS_KNOB } from '/sdk/src/recipes/carpet-scale.js';   /* one Fineness slider, smaller plants and more of them */
   /* a carpet's Scale runs 0.001 to 1 everywhere; */
import { tipRows } from './build-tips.js';
import { roundKnob } from './build-knob-log.js';   /* a layer's Scale is a log knob, 0.001.. 1 (SCALE_RANGE) */   /* a recipe member's Tip puffs row */
/* what a layer still cannot grow says why in plain words (sdk/src/recipes/recipe-members.js) */
import { canPlay, playUrl } from '/sdk/src/recipes/coral/playable.js';
import { whyNotMember, memberRefusal, libraryMemberId } from '/sdk/src/recipes/recipe-members.js';
import { unresolved } from '/sdk/src/recipes/member-resolve.js';
import { CLUMP_KNOB, GRASS_HEIGHTS, GRASS_HEIGHT_KNOB, grassHeightOf, newCarpetParams, newWoodParams, STOREY_KNOBS, memberMix, livedLayer } from '/sdk/src/recipes/carpet-layers.js';
const CLUMP_DEF = CLUMP_KNOB.def;
export { grassHeightOf, newCarpetParams, newWoodParams };
export { whyNotMember };

export const ROLES = [['emergent', 'Emergent'], ['canopy', 'Canopy'], ['understorey', 'Understorey'], ['ground', 'Ground']];
const NAME = Object.fromEntries(ROLES), ORDER = ['canopy', 'understorey', 'ground', 'emergent'];
let parseWords = () => [];
/* the planner's own word parser, loaded once (the sdk is served at /sdk) */
let loading = null;
export const ready = () => (loading ??= import('/sdk/src/recipes/carpet-layers.js').then((m) => { parseWords = (t) => m.mixFromWords(t); }).catch(() => null));
export const setParser = (f) => { parseWords = f; };

/*
 * a layer may hold the same member more than once. A copy is
 * { id, copy: 2, ... } (its own share, size range, colours, clumping); memberKey(m) is its key in the layer ('grass', 'grass#2'): the chips, the sliders and the planner (mix key, a tree's `member`) go by it,
 * the engine by the id. The first copy has no `copy`, so every saved scene and Library carpet reads as before.
 */
export const memberKey = (m) => (m && +m.copy > 1 ? m.id + '#' + m.copy : m?.id);
/** the next copy number of `id` in a layer's members: 1 when it is not there yet */
export const nextCopy = (members, id) => { const have = (members ?? []).filter((m) => m.id === id); return have.length ? Math.max(...have.map((m) => +m.copy || 1)) + 1 : 1; };
/** a member joins a layer record (the + Add path and the page check share it): the same id again becomes its next copy; a cover layer gives it a share of the room left, an old shared layer
 *  re-divides. Returns { key, name, copy } */
export function pushMember(l, mem) {
  if (!Array.isArray(l.members)) l.members = membersOf(l);
  const MK_ = globalThis.__memberKinds ?? {}, cp = nextCopy(l.members, mem.id), nm = cp > 1 ? (mem.name ?? pretty(mem.id)) + ' ' + cp : mem.name, rec0 = { id: mem.id, ...(cp > 1 ? { copy: cp } : {}), name: nm, ...(mem.extra ?? {}), ...(MKN.joinHeight(l, mem.id, MK_.sheet, MK_.size) ?? {}) };   /* the layer's Size by decides the rest */
  if (!l.cover && l.members.length) { const share = 1 / (l.members.length + 1); delete l.fill; l.members.forEach((m) => { m.ratio = r2(m.ratio * (1 - share)); }); l.members.push({ ...rec0, ratio: r2(share) }); }
  else { const room = Math.max(0, 1 - l.members.reduce((s, m) => s + (+m.ratio || 0), 0)); l.cover = true; l.members.push({ ...rec0, ratio: r2(Math.max(0.05, Math.min(0.3, room || 0.1))) }); }
  return { key: memberKey(rec0), name: nm, copy: cp };
}
const open = new Map();
export const openKey = (id) => open.get(id) ?? '';
const clone = (x) => JSON.parse(JSON.stringify(x));
const pretty = (id) => String(id).replace(/[-_]/g, ' ').replace(/^./, (c) => c.toUpperCase());
const r2 = (v) => Math.round(v * 100) / 100;
const hash = (a, b = 0) => { const h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return h - Math.floor(h); };

/** a layer's members as [{ id, ratio }] (ratios sum to 1): its `members`, else its `mix` (a list or words) */
export function membersOf(L) {
  let m = Array.isArray(L?.members) ? L.members.map((x) => ({ ...x })) : (Array.isArray(L?.mix) ? L.mix.map((x) => ({ id: x.id ?? x.species, ratio: x.ratio ?? 1 })) : parseWords(L?.mix ?? ''));
  m = m.filter((x) => x?.id); 
  const t = m.reduce((s, x) => s + (+x.ratio || 0), 0) || 1, k = L?.cover ? (t > 1 ? 1 / t : 1) : 1 / t;   /* in a cover layer a share is its absolute part of the layer, the rest stays empty; over 100% scales down */
  return m.map((x) => ({ ...x, ratio: r2((+x.ratio || 0) * k) }));
}
/** the layers as the planner reads them: `mix` from `members` when the layer has them */
/*
 * a member saved by a Library plant's bare slug is planned as that plant's preset ('r:botany-flower-foxglove'), its record's key kept
 * (colours, ranges and leans still find it); the Add ids come from the host once (setLibraryIds: web/build-add-make.js, the add index). 'cheap:<slug>' names the carpet's own look-alike on purpose
 */
let LIB_IDS = null;
export const setLibraryIds = (ids) => { LIB_IDS = ids instanceof Set ? ids : new Set(ids ?? []); };
const libId = (id) => (LIB_IDS ? libraryMemberId(id, (pid) => LIB_IDS.has(pid)) : id);
const normOne = (layers) => (layers ?? []).map((L) => (Array.isArray(L.members) ? { ...L, ...(L.members.length === 1 && +L.fill > 0 && +L.fill < 1 ? { density: (L.density ?? 1) * +L.fill } : {}),   /* the layer's fill, the rest stays empty */
     mix: L.members.map((m) => memberMix(m, libId)) /* gb-stall-15: the one member -> planner entry (carpet-layers.js memberMix; a member sized by Height, its size range, clumping and lean as before; an old-form member asIs) */ } : L));   /* a member's Lean to ground reaches the planner */   /* a member's size range reaches the planner's ground members. a member's clumping reaches the planner */

/*
 * a ground layer { base: true } of plain grass, on unless the carpet's params say noBase (Remove) or the layer is off;
 * a carpet that never had one gets it here (withBase), so old carpets grow it too. Under a ground layer that covers much of the floor it thins (one factor, so the engine draws no second carpet: every grass base shares one)
 */
export const baseLayer = () => ({ role: 'ground', base: true, name: 'Default grass', band: 'floor', density: 1, cover: true, members: [{ id: 'grass', name: 'grass', ratio: 1, sizeRange: [0.8, 1.25] }] });
export const withBase = (layers, P) => { const ls = layers ?? []; if (!P || P.noBase || ls.some((L) => L.base)) return ls; return [baseLayer(), ...ls]; };
/** a layer's total covered, 0..1: its members' shares added (a cover layer; over 1 the planner scales them down), 1 for a layer from before shares were coverage */
export const coveredOf = (L) => { const ms = L?.members ?? [], t = ms.reduce((s, m) => s + (+m.ratio || 0), 0); return L?.cover ? Math.min(1, t) : ms.length === 1 && +L.fill > 0 && +L.fill < 1 ? +L.fill : 1; };
/** the layers as the planner reads them (carpet-layers.js: a cover layer's density x its covered share): the base thinned under the ground layers' coverage; P adds the base when the carpet has none */
export function normLayers(layers, P) {
  const ls = withBase(layers, P).filter((L) => !L.off), out = normOne(ls), cov = Math.min(1, Math.max(0, ...ls.filter((L) => L.role === 'ground' && !L.base).map((L) => (L.density ?? 1) * coveredOf(L))));
  /* every ground layer carries its grass height (its own, else the carpet's params.grassHeight); Meadow, the value of every carpet saved before, adds nothing */
  const gh = (L) => { if (L.role !== 'ground') return L; const v = grassHeightOf(L, P); return v === GRASS_HEIGHT_KNOB.def ? L : { ...L, grassHeight: v }; };
  return out.map((L) => livedLayer(gh(L.base ? { ...L, density: (L.density ?? 1) * (1 - 0.75 * cov) } : L), P));   /* a new carpet's trees have a history (P.history); one saved before passes through untouched */
}

/** the one colours record a tree takes (build-colours.js mergeColours: forest, layer over it, member over that; a level with its own source starts there) */
export { mergeColours };
export const hasOwnColours = (c) => !!c && Object.keys(cleanRecord(c)).length > 0;

/*
 * DENSITY JITTER AT LAYER SCALE: it was a per-plant coin toss (a thinner even spread, nothing to see). It is now patchy thinning over metres:
 * smooth value noise on a 7 m grid (seeded by the member) sets the share of plants kept at each spot; at 1 whole patches empty and others stay full, at 0 nothing thins
 */
const jh = (i, j, k) => { let h = (i * 374761393 + j * 668265263 + k) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const memSeed = (id) => { let h = 7; for (const c of String(id)) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0; return h; };
export function jitterKeep(t, m, cell = 7) {
  const k = memSeed(memberKey(m)), u = t.x / cell, v = t.z / cell, i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, su = fu * fu * (3 - 2 * fu), sv = fv * fv * (3 - 2 * fv);
  const a = jh(i, j, k), b = jh(i + 1, j, k), c = jh(i, j + 1, k), d = jh(i + 1, j + 1, k), n = a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv, q = Math.max(0, Math.min(1, (n - 0.32) / 0.36));
  return 1 - Math.min(1, m.jitter) * (1 - q);
}

/** the planned trees: each tree's layer scale variation (±) and its member's size range, and the member's density jitter (a share of its trees thin out); all seeded by the tree, so a re-plan keeps them */
export function scaleTrees(trees, layers) {
  const byRole = {}; for (const L of layers ?? []) (byRole[L.role] ??= []).push(L); const by = new Proxy({}, { get: (_, role) => byRole[role]?.[0] }); let any = false;
  for (const L of layers ?? []) if ((L.scaleVar ?? 0) > 0 || (L.members ?? []).some((m) => m.sizeRange || m.jitter || m.sink || m.align || m.turn != null)) any = true; if (!any) return trees;
  const out = [];
  for (const t of trees) {
    const tk = t.member ?? t.species, L = (byRole[t.layer] ?? []).find((x) => x.members?.some((y) => memberKey(y) === tk)) ?? by[t.layer], m = L?.members?.find((x) => memberKey(x) === tk); if (!L) { out.push(t); continue; }
    if (m?.jitter > 0 && hash(t.seed ?? 1, 5.5) >= jitterKeep(t, m)) continue;
    const lo = m?.sizeRange?.[0] ?? 1, hi = m?.sizeRange?.[1] ?? 1, k = MKN.isHeight(m) ? 1 : (1 + (L.scaleVar ?? 0) * (2 * hash(t.seed ?? 1, 2.2) - 1)) * (lo + (hi - lo) * hash(t.seed ?? 1, 9.1));   /* a member sized by Height was planted at its height (carpet-layers.js); no range or variation on top */
    { const t2 = k === 1 ? t : { ...t, scale: +(t.scale * k).toFixed(3) }; out.push(String(t.species).startsWith('r:') ? MKN.meshKnobsOnto(t2, m) : t2); }   /* any recipe member's Lean to ground */   /* a mesh member's sink, align and turn ride on its trees */
  }
  return out;
}

/** an Add tile -> the engine's member id: a tree species the botany engine knows, a coral member, a ground plant; null when a wood cannot grow it yet.
 *  known = { trees: [species], coral: [ids], ground: [ids] } from BUILD.add.makers.forests.members() */
export function memberIdOf(ix, known, role) {
  if (ix?.lib && ix.id) return libMemberId(ix.id);   /* a Library mesh tile: 'r:lib:<asset id>' (library-mesh.js) */
  const slug = String(ix?.id ?? '').replace(/^(botany-tree-|botany-flower-|preset-tree-|preset-gap-fern-|preset-gap-tuft-|preset-gap-bubble-moss-|preset-grass-)/, ''), nm = String(ix?.name ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const small = role === 'ground';
  /*
 * a Library plant is its own preset, never a look-alike. A botany flower, pot or tree
 * tile is 'r:<preset id>' on every layer (the flower field or the tree field grow it from the preset's own dials, web/build-add-make.js); a gaps fern, tuft or moss tile is its own preset too
 * (it was the carpet's generic fern, grass or moss); the generic names stay for a tile with no preset. Only memberRefusal's list is refused, with its reason
 */
  if (ix?.id && ix.family === 'botany') return memberRefusal(ix) ? null : 'r:' + ix.id;
  if (ix?.id && ix.family === 'gaps' && ['fern', 'tuft', 'moss'].includes(ix.kind)) return 'r:' + ix.id;
  if (!small || ix.kind === 'tree') { if ((known.trees ?? []).includes(slug)) return slug; if ((known.trees ?? []).includes(nm)) return nm; if (ix.family === 'botany') { const base = slug.replace(/-(young|ancient|old|windbent|wind-bent|storm|mature|sapling|dead|autumn|winter|spring|summer|bare|blossom|snow)$/, ''); if (base !== slug && (known.trees ?? []).includes(base)) return base; } }   /* a botany variant tile (alder young, field tree ancient) joins as its species */
  const c = (known.coral ?? []).find((x) => x === nm || x === slug || String(ix?.id).endsWith(x)); if (c) return c; if (ix?.id === 'component-coral-tree-bundle' && (known.coral ?? []).includes('coral-tree')) return 'coral-tree';
  const g = (known.ground ?? []).find((x) => x === nm || x === slug); if (g && (!ix?.id || ix.family === 'organic')) return g;   /* a floor member by name only for a tile with no preset or an organic one (a strand-grown preset's living member); a Library preset is itself below */
  if (small && !ix?.id) { if (ix.kind === 'fern') return 'fern'; if (ix.kind === 'grass' || ix.kind === 'tuft') return 'grass'; if (ix.kind === 'moss') return 'moss'; }
  /* an organic preset the coral floor grows as a living member (known.alien), else any component, rock or prop as a placed member 'r:<preset>' (known.recipe: the families recipe-members.js builds) */
  const al = known.alien?.[ix?.id]; if (al) return al;
  if (ix?.id && !memberRefusal(ix)) return 'r:' + ix.id;   /* any Add tile not refused (known.recipe, the old family list, no longer limits it) */
  return null;
}
/* a tile fits a layer by its height in metres (canopy 3 m and up, emergent 6 m and up, understorey 0.3 to 10 m, ground up to 3 m); a tile with no height fits */
const BAND = { emergent: [6, 1e9], canopy: [3, 1e9], understorey: [0.3, 10], ground: [0, 3] };
export function fitsLayer(ix, role) { const b = BAND[role], h = +ix?.h; if (!b || !(h > 0)) return true; return h >= b[0] && h <= b[1]; }
/** the Add tiles a layer's picker offers first (any recipe can still be searched for): by role */
export function offerFor(role, ix) {
  const big = role === 'canopy' || role === 'emergent', k = ix.kind, f = ix.family;
  /* the coral components in every layer, rocks under the canopy */
  if (f === 'components' && /coral/.test(ix.recipe ?? ix.id ?? '')) return true; if (role === 'understorey' && f === 'gaps' && k === 'rock') return true;
  /* every rock, stone and pebble item is offered on the ground and the understorey */
  if (!big && (k === 'rock' || /(^|-)(rock|rocks|stone|stones|pebble|pebbles|boulder|boulders|outcrops?|cobbles?)(-|$)/.test(String(ix.id ?? '').replace(/^preset-/, ''))) && !['buildings', 'villa', 'town', 'settlement', 'furniture', 'forest', 'botany'].includes(f)) return true;
  if (big) return (f === 'botany' && k === 'tree') || (f === 'organic' && k === 'tree');
  if (role === 'understorey') return (f === 'botany' && k === 'tree') || (f === 'gaps' && k === 'fern') || (f === 'organic' && k === 'tree');
  return (f === 'organic' && ['grass', 'moss', 'anemone', 'tentacles'].includes(k)) || (f === 'gaps' && ['fern', 'moss', 'tendrils', 'tuft', 'rock'].includes(k)) || (f === 'botany' && k === 'flower');
}

/*
 * the rows. P: the forest's params; setP(patch, label): writes them live with one undo step (the card's retune); pickMember(role, cb): opens Add to choose for a layer, cb({ id, name }); save(name): the Library write
 * layers are told apart by their place in P.layers (key l0, l1...), so a carpet can hold 2 or 3 ground or canopy layers, each with its own name, Density slider in its head and members; a layer's Density
 * is its head's slider, and a member's Share is its absolute part of that density (a cover layer: the rest stays empty, the head shows the total covered). The Default grass base is the first ground layer unless removed.
 */
/* the colour sliders a member shows, named for what they colour (member-knobs.js): a flower's petals, centre, stem and leaves; grass blades and tips; a coral or Onyro member's body and tip; a recipe member's main, second and centre colours as the engine maps them; a tree's four stay */
const memberSlots = (id, known) => {
  const K = globalThis.__memberKinds ?? {}, kind = MKN.kindOfMember(id, { blooms: K.blooms, coral: K.coral, tree: (x) => (known?.trees ?? []).includes(x) });
  return kind === 'tree' ? null : MKN.slotsFor(kind);
};
export function layerRows({ id, P, setP, pickMember, save, known, toast, noAddLayer, section, town = false }) {   /* noAddLayer, a section label and info, and the save link's text; a layer with `plain` shows only its members and shares (buildings, details), `fixed` cannot be removed, `noShare` hides Share, `label` names it */
  const own = P.layers ?? [], shown = withBase(own, P), baseVirtual = shown.length > own.length;   /* the base is shown even when the carpet has none stored: the first edit stores it */
  const layers = () => clone(P.layers ?? []), rows = [], cur = openKey(id), toggle = (k) => { open.set(id, open.get(id) === k ? '' : k); refresh?.(); }, refresh = () => globalThis.BUILD?.add?.refreshCard?.(true);
  const put = (fn, label, extra) => { const ls = layers(); fn(ls); return setP({ layers: ls, ...(extra ?? {}) }, label); };
  const putAt = (li, fn, label) => { const real = baseVirtual ? li - 1 : li; if (baseVirtual && li === 0) return put((ls) => { const b = baseLayer(); fn(b); ls.unshift(b); }, label); return put((ls) => { fn(ls[real]); }, label); };   /* the first edit of a shown base stores it */
  const nameOf = (L, li) => { if (L.name) return L.name; if (L.label) return L.label; const same = shown.filter((x) => x.role === L.role && !x.base), n = same.indexOf(L) + 1; return (NAME[L.role] ?? pretty(L.role)) + (same.length > 1 ? ' ' + n : ''); };
  const addLayer = (role) => { if (role === 'base') { put((ls) => { const i = ls.findIndex((x) => x.base); if (i >= 0) ls.splice(i, 1); ls.unshift(baseLayer()); }, 'layer added', { noBase: false }); open.set(id, 'l0'); return; }
    const nth = shown.filter((x) => x.role === role).length; put((ls) => ls.push({ role, ...(nth ? { name: (NAME[role] ?? pretty(role)) + ' ' + (nth + 1) } : {}), members: [], density: 1, cover: true }), 'layer added'); open.set(id, 'l' + shown.length); };
  const removeAt = (li) => { const L0 = shown[li], real = baseVirtual ? li - 1 : li; put((ls) => { if (L0.base) { const i = ls.findIndex((x) => x.base); if (i >= 0) ls.splice(i, 1); } else ls.splice(real, 1); }, 'layer removed', L0.base ? { noBase: true } : undefined); open.set(id, '');
    toast?.('Layer removed', { sub: nameOf(L0, li), ms: 7000, action: { label: 'Undo', fn: () => globalThis.BUILD?.add?.undo?.() } }); };
  const roleOpts = [{ value: '', label: 'Add layer…' }, ...ROLES.map(([r, n]) => ({ value: r, label: n })), ...(P.noBase ? [{ value: 'base', label: 'Default grass' }] : [])];
  rows.push({ kind: 'section', label: section?.label ?? 'Layers', info: section?.info ?? 'What the carpet is made of, by height; add as many layers of a kind as you like. Each layer has its own Density, scale and colours and its members; a member\u2019s share is how much of the layer it covers, the rest stays empty so a lower layer shows through. Each level multiplies the one above, and colours are inherited until you set them.' });
  if (!noAddLayer) rows.push({ kind: 'choice', label: '', info: '', value: '', options: roleOpts, pick: (v) => { if (v) addLayer(v); } });
  shown.forEach((L0, li) => {
    const role = L0.role, lk = 'l' + li, ms = membersOf(L0), tot = (L0.members ?? []).reduce((s, m) => s + (+m.ratio || 0), 0), cov = coveredOf(L0), over = L0.cover && tot > 1.005;
    const lay = (fn, label) => putAt(li, fn, label), ensure = (l) => { if (l && !Array.isArray(l.members)) l.members = membersOf(l); return l; };
    /* a layer from before shares were coverage becomes a cover layer on its first share edit: its shares already add to 1, so nothing moves */
    const toCover = (l) => { ensure(l); if (!l.cover) { l.members = membersOf(l); if (l.members.length === 1 && +l.fill > 0 && +l.fill < 1) l.members[0].ratio = r2(+l.fill); delete l.fill; l.cover = true; } return l; };
    const sub = (ms.length ? ms.length + ' \u00b7 ' : '') + Math.round(cov * 100) + '%' + (over ? ' (scaled)' : '');
    rows.push({ kind: 'fold', foldId: 'layer:' + id + ':' + lk, label: nameOf(L0, li), sub, open: cur === lk || cur.startsWith(lk + ':'),
      info: 'Density: how many plants this layer has. The % is how much of it its members cover' + (over ? '; the shares add to over 100%, so they are scaled down to fit' : ''),
      range: true, rangeLabel: 'Density', value: Math.max(0.005, +(L0.density ?? 1)), min: 0.005, max: 4, log: true, input: () => {}, change: (v0, v1) => lay((l) => { l.density = Math.abs(+v1 - 1) < 0.01 ? 1 : roundKnob(+v1); }, 'density'),
      ...(L0.base ? { toggle: { on: !L0.off, label: 'Default grass on', title: L0.off ? 'Switch the grass on' : 'Switch the grass off (it stays here)', fn: () => lay((l) => { if (l.off) delete l.off; else l.off = true; }, L0.off ? 'grass on' : 'grass off') } } : {}),
      ...(L0.fixed ? {} : { button: { label: 'Remove', title: 'Remove this layer (Undo brings it back)', fn: () => removeAt(li) } }) });
    rows.push({ kind: 'chips', label: '', info: '', ...(L0.plain ? {} : { lead: { id: lk, label: 'Layer settings', title: 'This layer\u2019s own scale and colours', on: cur === lk } }),
      items: ms.map((m) => ({ id: lk + ':' + memberKey(m), label: m.name ?? pretty(m.id), sub: Math.round(m.ratio * 100) + '%', on: cur === lk + ':' + memberKey(m), x: true })),
      pick: (cid) => toggle(cid),
      remove: (cid) => { const mid = cid.slice(lk.length + 1); lay((l) => { ensure(l); l.members = l.members.filter((m) => memberKey(m) !== mid); if (!l.cover) { const t = l.members.reduce((s, m) => s + m.ratio, 0) || 1; l.members.forEach((m) => { m.ratio = r2(m.ratio / t); }); } }, 'member removed'); if (cur === cid) open.set(id, ''); },
      add: () => pickMember(role, (mem) => addMember(mem)) });
    /* a calm chip names the members that resolve to nothing */
    { const miss = unresolved(ms.map((m) => m.id)); if (miss.length) rows.push({ kind: 'chips', label: 'Not in this Library: ' + miss.map((mid) => ms.find((m) => m.id === mid)?.name ?? pretty(mid)).join(', '), info: 'These members name Library elements this copy does not have (renamed, deleted or never saved here), so they plant nothing. Bring the element back or pick another member', items: [] }); }
    /*
 * a calm line when the layer's placement cap thinned a member (carpet-layers.js info.thinned, its share of
 * the layer's 6,000), each member's placed count and triangles a level in its (i)
 */
    { const LP = globalThis.__layerPlan?.[id], PI = LP?.layers?.find((x) => x.role === role && x.thinned && ms.some((m) => x.thinned[memberKey(m)]));
      if (PI) { const th = PI.thinned, fmt = (v) => Math.round(v).toLocaleString('en-GB'), tris = (() => { try { return LP.tris?.() ?? {}; } catch { return {}; } })(), asked = PI.count + Object.values(th).reduce((a, t) => a + Math.max(0, t.asked - t.placed), 0);
        const lines = ms.map((m) => { const k = memberKey(m), t = th[k], n = PI.placedBy?.[k] ?? t?.placed, lv = tris[m.id]; return (m.name ?? pretty(m.id)) + ': ' + (n != null ? fmt(n) : '?') + (t ? ' of ' + fmt(t.asked) : '') + ' placed' + (lv ? ', ' + lv.map(fmt).join(' / ') + ' triangles near / mid / far' : ''); });
        rows.push({ kind: 'chips', label: 'Thinned to fit: ' + fmt(PI.count) + ' of ' + fmt(asked) + ' placed', info: 'Each member keeps its share of the layer’s placements; far ones draw lighter levels. ' + lines.join('; '), items: [] }); } }
    /* a ground layer's grass height, Lawn / Meadow / Tall (carpet-layers.js GRASS_HEIGHTS: rows of 0.1, 0.3 or 0.6 m); a carpet saved before reads Meadow */
    if (role === 'ground' && !L0.plain) { const gv = grassHeightOf(L0, P);
      rows.push({ kind: 'choice', label: GRASS_HEIGHT_KNOB.label, info: 'Lawn is mown, about 10 cm; Meadow about 30 cm with seed stems higher; Tall about 60 cm. Ferns and flowers keep their own height', value: gv,
        options: GRASS_HEIGHT_KNOB.options.map((k) => ({ value: k, label: GRASS_HEIGHTS[k].label })), pick: (v) => { if (GRASS_HEIGHTS[v] && v !== gv) lay((l) => { l.grassHeight = v; }, 'grass height'); } }); }
    /* the same member again is a copy with its own sliders, never refused ("Already in this layer" is gone) */
    /* a Recipe cluster picked for a layer fills it with the cluster's members and their mix (ratios from counts; sizes and spacing stay the layer's) */
    const fillFromCluster = async (mem) => { const ms = await globalThis.__clusterMembers?.(mem.id, role); if (!ms?.length) { toast?.('Could not read that cluster'); return null; }
      lay((l) => { ensure(l); l.cover = true; delete l.fill; l.members = ms.map((m) => ({ id: m.id, name: m.name, ratio: m.ratio, ...(m.sizeRange ? { sizeRange: m.sizeRange } : {}) })); }, 'cluster picked');
      toast?.((mem.name ?? 'Cluster') + ' fills the layer', { sub: ms.length + ' members, mixed as they were painted', ms: 3200 }); return ms[0].id; };
    const addMember = (mem) => { if (/^(r:lib:)?cluster-/.test(String(mem?.id ?? '')) || mem?.kind === 'cluster') { fillFromCluster(mem); return null; } let out = null; lay((l) => { out = pushMember(ensure(l), mem); }, 'member added'); if (!out) return null; open.set(id, lk + ':' + out.key);
      if (out.copy > 1) toast?.(out.name + ' added', { sub: 'Its own colours and share, under its chip', ms: 3200 }); return out.key; };
    (globalThis.__layerAdd ??= {})[id + ':' + lk] = addMember;   /* the page check (?carpetmixtest=1) adds members through the same path */
    if (cur === lk && !L0.plain) {
      rows.push({ kind: 'fold', foldId: 'lset:' + id + ':' + lk, label: 'Layer settings', open: true });
      /* SIZE BY for every item of the layer, and the layer's SIZE TIER (member-knobs.js SIZE_TIERS) the height sliders are fine in */
      { const MKo = globalThis.__memberKinds ?? {};
        rows.push({ kind: 'choice', label: 'Size by', info: 'Scale: each item\u2019s Smallest and Largest multiply its own size. Height: set real heights in metres and each item is scaled to land in them. Sets every item of this layer.', value: L0.sizeBy === 'height' ? 'height' : 'scale', options: [{ value: 'scale', label: 'Scale' }, { value: 'height', label: 'Height' }], pick: (v) => lay((l) => { MKN.setLayerSizeBy(l, v, MKo.size, MKo.sheet); }, 'size by') });
        rows.push({ kind: 'choice', label: 'Size tier', info: 'The span the size sliders are fine in, from 2 cm to 20 m. A value outside it stays as it is.', value: MKN.tierOf(L0), options: Object.entries(MKN.SIZE_TIERS).map(([k, t]) => ({ value: k, label: t.label + ' \u00b7 ' + t.plain })), pick: (v) => lay((l) => { if (v === (MKN.TIER_OF_ROLE[l.role] ?? 'low')) delete l.sizeTier; else l.sizeTier = v; }, 'size tier') }); }
      { const hs = (L0.members ?? []).map(MKN.heightRangeOf).filter(Boolean);   /* by Height, one pair of heights for every item at once (each item's own are in its settings) */
        if (L0.sizeBy === 'height' && hs.length) { const sp = MKN.tierSpan(MKN.tierOf(L0), hs.flat()), setAll = (i, v) => lay((l) => { const nv = MKN.roundHeight(v); for (const x of l.members ?? []) { const h = MKN.heightRangeOf(x); if (!h) continue; x.height = i === 0 ? [nv, Math.max(nv, h[1])] : [Math.min(nv, h[0]), nv]; } }, 'height');
          rows.push({ kind: 'range', label: 'Smallest (m)', info: 'The smallest height, in metres, for every item of this layer', value: Math.min(...hs.map((h) => h[0])), min: sp[0], max: sp[1], log: true, input: () => {}, change: (v0, v1) => setAll(0, v1) });
          rows.push({ kind: 'range', label: 'Largest (m)', info: 'The largest height, in metres, for every item of this layer', value: Math.max(...hs.map((h) => h[1])), min: sp[0], max: sp[1], log: true, input: () => {}, change: (v0, v1) => setAll(1, v1) }); } }
      /* where the crowns start (a share of each tree's height, 0 = each species' own) and a clear trunk zone (no leaves between two heights) */
      if (role !== 'ground') { const ZK = STOREY_KNOBS.trunkZone, z0 = Array.isArray(L0.trunkZone) ? L0.trunkZone : null, setZ = (i, v) => lay((l) => { const z = Array.isArray(l.trunkZone) ? [...l.trunkZone] : [0, 0]; z[i] = Math.round(+v * 2) / 2; if (!(z[1] > z[0])) delete l.trunkZone; else l.trunkZone = z; }, 'trunk zone');
        rows.push({ kind: 'range', label: STOREY_KNOBS.crownLift.label, info: STOREY_KNOBS.crownLift.plain + '. 0 keeps each species’ own.', value: +(L0.crownLift ?? 0), min: 0, max: STOREY_KNOBS.crownLift.max, step: 0.01, input: () => {}, change: (v0, v1) => lay((l) => { if (+v1 < STOREY_KNOBS.crownLift.min) delete l.crownLift; else l.crownLift = r2(v1); }, 'crown lift') });
        rows.push({ kind: 'range', label: 'Trunk zone from (m)', info: ZK.plain + '. Off while To is not above From.', value: z0?.[0] ?? 0, min: ZK.min, max: ZK.max, step: ZK.step, input: () => {}, change: (v0, v1) => setZ(0, v1) });
        rows.push({ kind: 'range', label: 'Trunk zone to (m)', info: ZK.plain, value: z0?.[1] ?? 0, min: ZK.min, max: ZK.max, step: ZK.step, input: () => {}, change: (v0, v1) => setZ(1, v1) }); }
      if (L0.sizeBy !== 'height') {
      rows.push({ kind: 'range', label: 'Scale', info: 'Every plant of this layer larger or smaller; multiplies the carpet\u2019s Tree height', value: Math.min(SCALE_RANGE[1], +(L0.scale ?? 1)), min: SCALE_RANGE[0], max: SCALE_RANGE[1], log: true, input: () => {}, change: (v0, v1) => lay((l) => { const v = roundKnob(+v1); if (Math.abs(v - 1) < 0.005) delete l.scale; else l.scale = v; }, 'scale') });
      rows.push({ kind: 'range', label: FINENESS_KNOB.label, info: FINENESS_KNOB.info, value: +(L0.fineness ?? 1), min: FINENESS.min, max: FINENESS.max, log: true, input: () => {}, change: (v0, v1) => lay((l) => { const v = roundKnob(+v1); if (Math.abs(v - 1) < 0.005) delete l.fineness; else l.fineness = v; }, 'fineness') });
      rows.push({ kind: 'range', label: 'Scale variation', info: 'How much the plants of this layer differ in size from one to the next', value: +(L0.scaleVar ?? 0), min: 0, max: 0.6, step: 0.01, input: () => {}, change: (v0, v1) => lay((l) => { if (+v1 <= 0.001) delete l.scaleVar; else l.scaleVar = r2(v1); }, 'scale variation') });
      }
      rows.push(...colourRows({ kind: 'forest', P: { colours: L0.colours ?? {} }, parent: P.colours ?? null, inherit: true, label: 'Colours', setP: (patch, label) => lay((l) => { const c = patch.colours ?? {}; if (Object.keys(c).length) l.colours = c; else delete l.colours; }, label) }));
      if (!L0.fixed) rows.push({ kind: 'link', label: '', text: 'Remove this layer', go: () => removeAt(li) });
    } else {
      const mkey = cur.startsWith(lk + ':') ? cur.slice(lk.length + 1) : null, m = mkey ? ms.find((x) => memberKey(x) === mkey) : null, mid = m?.id ?? mkey;   /* the open chip is a copy's key; mid stays the engine's id */
      if (m) {
        rows.push({ kind: 'fold', foldId: 'mem:' + id + ':' + lk, label: (m.name ?? pretty(m.id)) + ' settings', open: true });
        const MEM = (l) => ensure(l).members.find((x) => memberKey(x) === mkey);
        { const lib = String(mid).replace(/^r:/, '').replace(/^preset-/, '');   /* a member that plays opens in the playground, with a way back to this scene */
          if (canPlay({ id: lib })) rows.push({ kind: 'link', label: '', text: 'Open in playground', go: () => { location.href = playUrl(lib) + '&back=' + encodeURIComponent(location.pathname.replace(/^.*\//, '/') + location.search); } }); }
        if (!L0.noShare) rows.push({ kind: 'range', label: 'Share', info: 'How much of this layer ' + (m.name ?? pretty(m.id)).toLowerCase() + ' covers; the rest stays empty. A layer\u2019s shares add up to its total covered', value: Math.round((L0.cover ? m.ratio : ms.length === 1 && +L0.fill > 0 ? +L0.fill : m.ratio) * 100), min: 1, max: 100, step: 1, input: () => {},
          change: (v0, v1) => { lay((l) => { toCover(l); const me = MEM(l); me.ratio = r2(Math.max(0.01, Math.min(1, v1 / 100))); }, 'share'); const after = tot - (L0.cover ? m.ratio : 1) + v1 / 100; if (after > 1.005) toast?.('Shares add to ' + Math.round(after * 100) + '%', { sub: 'scaled down to fit 100%', ms: 3500 }); } });
        const sr = m.sizeRange ?? [1, 1]; if (!L0.plain) {
        /*
 * this member's Size by (Scale, or Height with its own height shown) and, by Height, its Smallest and Largest in metres on a log slider
 * fine across the layer's size tier (member-knobs.js); by Scale with a tier set, the same sliders run over the tier's span as multiples of its own height
 */
        const MKo = globalThis.__memberKinds ?? {}, own = +MKo.size?.(mid) || 0, heightM = MKN.isHeight(m), tier = MKN.tierOf(L0), hr = MKN.heightRangeOf(m);
        rows.push({ kind: 'choice', label: 'Size by', info: 'Scale: Smallest and Largest multiply this item\u2019s own size. Height: set its real height in metres and it is scaled to land in it' + (own > 0 ? '. Its own height is ' + MKN.fmtHeight(own) : ''), value: heightM ? 'height' : 'scale',
          options: [{ value: 'scale', label: 'Scale' }, ...(own > 0 || heightM ? [{ value: 'height', label: 'Height' + (own > 0 ? ' \u00b7 own ' + MKN.fmtHeight(own) : '') }] : [])], pick: (v) => lay((l) => { MKN.setLayerSizeBy({ scale: l.scale, members: [MEM(l)] }, v, MKo.size, MKo.sheet); }, 'size by') });
        const SCB = !heightM && L0.sizeTier && own > 0 ? (() => { const [a, b] = MKN.SIZE_TIERS[tier].range; return { log: true, min: Math.min(a / own, sr[0], sr[1]), max: Math.max(b / own, sr[0], sr[1]) }; })() : { min: 0.05, max: 5, step: 0.02 }, SQ = SCB.log ? roundKnob : r2;
        if (heightM) { const sp = MKN.tierSpan(tier, hr), setH = (i, v) => lay((l) => { const x = MEM(l), h = MKN.heightRangeOf(x) ?? [v, v], nv = MKN.roundHeight(v); x.sizeBy = 'height'; x.height = i === 0 ? [nv, Math.max(nv, h[1])] : [Math.min(nv, h[0]), nv]; delete x.sizeRange; }, 'height');
          rows.push({ kind: 'range', label: 'Smallest (m)', info: 'The smallest this one stands, in metres' + (own > 0 ? '; its own height is ' + MKN.fmtHeight(own) : ''), value: hr[0], min: sp[0], max: sp[1], log: true, input: () => {}, change: (v0, v1) => setH(0, v1) });
          rows.push({ kind: 'range', label: 'Largest (m)', info: 'The largest this one stands, in metres', value: hr[1], min: sp[0], max: sp[1], log: true, input: () => {}, change: (v0, v1) => setH(1, v1) }); }
        if (!heightM) {
        rows.push({ kind: 'range', label: 'Smallest', info: 'The size range: the smallest of this member, a share of the layer\u2019s scale', value: sr[0], ...SCB, input: () => {}, change: (v0, v1) => lay((l) => { const x = MEM(l), hi = Math.max(SQ(v1), x.sizeRange?.[1] ?? 1); x.sizeRange = [SQ(v1), hi]; if (x.sizeRange[0] === 1 && hi === 1) delete x.sizeRange; }, 'size range') });
        rows.push({ kind: 'range', label: 'Largest', info: 'The largest of this member', value: sr[1], ...SCB, input: () => {}, change: (v0, v1) => lay((l) => { const x = MEM(l), lo = Math.min(SQ(v1), x.sizeRange?.[0] ?? 1); x.sizeRange = [lo, SQ(v1)]; if (lo === 1 && x.sizeRange[1] === 1) delete x.sizeRange; }, 'size range') });
        }
        /* each member's clumping (carpet-layers.js CLUMP_KNOB) */
        rows.push({ kind: 'range', label: 'Clumping', info: 'How much this member gathers in clumps: 0 spread evenly, 1 tight clumps with open ground between', value: +(m.clumping ?? CLUMP_DEF), min: 0, max: 1, step: 0.02, input: () => {}, change: (v0, v1) => lay((l) => { const x = MEM(l); if (Math.abs(+v1 - CLUMP_DEF) < 0.011) delete x.clumping; else x.clumping = r2(v1); }, 'clumping') });
        /*
 * LEAN TO GROUND for every member that is not a tree: 0 stands
 * upright, 1 sits square to the surface; unset shows the kind's default (coral/members.js memberUp: elements, moss, cushions, caps 0.8; grasses, stems, flowers 0.15)
 */
        if (!MKN.isMeshMember(mid) && !(known?.trees ?? []).includes(mid)) { const def = +(globalThis.__memberKinds?.up?.(mid) ?? 0), cur0 = MKN.upOf(m, def);
          rows.push({ kind: 'range', label: 'Lean to ground', info: 'How far it leans with the slope it stands on: 0 stands upright, 1 sits square to the surface' + (m.align == null ? ' (now its kind\u2019s ' + Math.round(def * 100) + '%)' : ''), value: cur0, min: 0, max: 1, step: 0.02, input: () => {}, change: (v0, v1) => lay((l) => { const x = MEM(l); if (Math.abs(+v1 - def) < 0.011) delete x.align; else x.align = r2(v1); }, 'lean') }); }
        /* a Library mesh member's placement: how deep it stands in the ground, how far it leans to the slope, how much of a full random turn it takes (member-knobs.js MESH_KNOBS) */
        if (MKN.isMeshMember(mid)) { const mk = MKN.meshKnobsOf(m), setK = (k, v, label) => lay((l) => { const x = MEM(l), d = MKN.MESH_KNOBS[k]; if (Math.abs(+v - d.def) < 0.011) delete x[k]; else x[k] = r2(v); }, label);
          rows.push({ kind: 'range', label: 'Sink', info: 'How deep it stands in the ground, as a share of its height', value: mk.sink, min: 0, max: MKN.MESH_KNOBS.sink.max, step: 0.01, input: () => {}, change: (v0, v1) => setK('sink', v1, 'sink') });
          rows.push({ kind: 'range', label: 'Align to ground', info: 'How far it leans to the slope under it: 0 stands upright, 1 sits square to the surface', value: mk.align, min: 0, max: 1, step: 0.02, input: () => {}, change: (v0, v1) => setK('align', v1, 'align') });
          rows.push({ kind: 'range', label: 'Random turn', info: 'How much of a full random turn each one takes: 0 all face one way', value: mk.turn, min: 0, max: 1, step: 0.02, input: () => {}, change: (v0, v1) => setK('turn', v1, 'turn') }); }
        /* it thins trees in patches; a ground layer's plants are one carpet with one density, so there it is the layer's Density and the member's Share instead, and the slider stays off the ground */
        if (role !== 'ground') rows.push({ kind: 'range', label: 'Density jitter', info: 'Patches of this member\u2019s trees thin out over metres; 0 keeps them all', value: +(m.jitter ?? 0), min: 0, max: 1, step: 0.02, input: () => {}, change: (v0, v1) => lay((l) => { const x = MEM(l); if (+v1 <= 0.01) delete x.jitter; else x.jitter = r2(v1); }, 'density jitter') });
        rows.push(...colourRows({ kind: 'forest', slots: memberSlots(mid, known), P: { colours: m.colours ?? {} }, parent: mergeColours(P.colours, L0.colours), inherit: true, label: 'Colours', setP: (patch, label) => lay((l) => { const x = MEM(l), c = patch.colours ?? {}; if (Object.keys(c).length) x.colours = c; else delete x.colours; }, label) }));
        /* a recipe member (r:...) carries Tip puffs of its own, flat on the member (tipPuffs, puffSize, puffDensity, puffColour, puffCount); the forest's build reads them (build-add-make.js) */
        if (String(mid).startsWith('r:')) { const TK = ['tipPuffs', 'puffSize', 'puffDensity', 'puffColour', 'puffCount'], setM = (patch, label) => lay((l) => { const x = MEM(l); for (const [k, v] of Object.entries(patch)) { if (v == null) delete x[k]; else x[k] = v; } if (x.tipPuffs == null || x.tipPuffs === 'none') for (const k of TK) delete x[k]; }, label);
          rows.push(...tipRows({ P: Object.fromEntries(TK.filter((k) => m[k] != null).map((k) => [k, m[k]])), setP: setM, foldId: 'tips:' + id + ':' + lk })); }
        }
      }
    }
  });
  /*
 * the one save, at the end of the Layers themselves (foot: outside the last layer's fold), as the buttons of the scene's panel, saying what they keep: the page has a Save of its own.
 * No save given (the Carpet maker, whose panel keeps this carpet): no buttons. A settlement always asks for a name, so it has the one button.
 */
  if (save) rows.push({ kind: 'buttons', foot: true, items: town ? [{ label: WORDS.saveTown, primary: true, title: 'Asks for a name; the settlement you started from stays as it is', fn: (el) => save({ anchor: el }) }]
    : [{ label: WORDS.saveCarpet, primary: true, title: 'Your own: kept at once, with Undo. Empty or one of ours: asks for a name first', fn: (el) => save({ anchor: el }) }, { label: WORDS.saveCarpetNew, title: 'Always asks for a name; this one stays as it is', fn: (el) => save({ anchor: el, asNew: true }) }] });
  return rows;
}
