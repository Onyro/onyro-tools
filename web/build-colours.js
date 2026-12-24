// build-colours.js: THE ONE COLOUR SECTION. Every flora card (forest, single tree, flower, carpet, coral) shows the same section: Colours (Auto, Scene, Natural, Library palette), a palette to pick, then the item's swatches, a variation and (forests) Ground follows. What differs is only the item's slots: where a swatch is written. One table (SLOTS) maps each kind's slots to its own knobs; the palette gives every slot a colour by its role (leaf sets, grass, flowers). colourKindOf(rec) -> 'forest' | 'tree' | 'flower' | 'carpet' | null slotsOf(kind) -> [{ k, name, role, def, key }] key: the record's knob (forest: swatches.<k>) paletteSwatches(kind, source, paletteId) -> { slotKey: '#rrggbb' } | null source: 'scene' (the scene's palette in force), 'library' (a Library palette), 'natural' (the item's own defaults) colourRows({ kind, P, setP, label }) -> item-card rows (section, choice, choice, colours, range, choice) P: the record's params; setP(patch, label) writes them (the card's retune: live, saved in the add record)
import { palette as libPalette, palettes, activeGrowth } from '/sdk/src/shading/palette.js';
import { WORDS } from '/sdk/src/ui/words.js';
import { resolveForestColours, NATURAL_SWATCHES } from '/sdk/src/recipes/botany/forest-colours.js';   /* the swatches show what the engine lays */
import { ROLE_FROM } from '/sdk/src/recipes/member-knobs.js';
import { savePalette, paletteName, paletteList } from './build-palettes-user.js'; import { saveSmall } from './app/save.js'; import { dayPart, dayName } from './app/save-name.js';   /* Save as new palette (a Library palette) */

/** the slots of each kind: key is the knob the swatch is written to; role says where a palette's colour for it comes from */
export const SLOTS = {
  forest: [['main', 'Main', 'leaf0', '#4d7a2e'], ['accent', 'Accent', 'leaf1', '#5f8a34'], ['tip', 'Tip', 'leaf2', '#8fae4a'], ['bark', 'Bark', null, '#5b4a3c']],
  tree: [['leafColor', 'Main', 'leaf0', '#4d7a2e'], ['leafColor2', 'Young leaf', 'leaf1', '#7aa23c'], ['barkColor', 'Bark', null, '#ffffff']],
  flower: [['petalColor', 'Petal', 'petal', '#e0301e'], ['leafColor', 'Leaf', 'leaf0', '#4f8a38']],
  carpet: [['colorBase', 'Base', 'grass0', '#2f6b2a'], ['colorMid', 'Mid', 'grass1', '#5f9a3a'], ['colorTip', 'Tip', 'grass2', '#b8d46a']],
};
export const slotsOf = (kind) => (SLOTS[kind] ?? []).map(([k, name, role, def]) => ({ k, name, role, def }));
const HEX = /^#[0-9a-f]{6}$/i, okHex = (h) => HEX.test(String(h ?? ''));

export function colourKindOf(rec) {
  if (!rec) return null; if (rec.family === 'forest') return 'forest';
  if (rec.recipe === 'botany-tree') return 'tree'; if (rec.recipe === 'botany-flower') return 'flower'; return null;
}

/** the colour a palette's growth gives one role (leaf sets by order, grass base/mid/tip, the first flower set) */
function roleColour(g, role) {
  if (!g || !role) return null;
  const leaf = (g.leaf ?? []).filter((s) => okHex(s.mature)), grass = g.grass ?? [], fl = g.flower ?? [];
  let m;
  if ((m = /^leaf(\d)$/.exec(role))) return leaf.length ? leaf[Math.min(+m[1], leaf.length - 1)].mature : null;
  if ((m = /^grass(\d)$/.exec(role))) { const s = grass[0]; return s ? [s.base, s.mid, s.tip][+m[1]] : null; }
  if (role === 'petal') return okHex(fl[0]?.hex) ? fl[0].hex : null;
  return null;
}
/** a palette's colours for a kind's slots by role (a slot the palette does not speak for is left out: it keeps its colour) */
export function paletteSwatches(kind, source, paletteId) {
  const slots = slotsOf(kind); let out = {};
  if (source === 'natural') { for (const s of slots) out[s.k] = s.def; return out; }
  const g = source === 'scene' ? activeGrowth() : libPalette(paletteId)?.growth; if (!g) return null;
  for (const s of slots) { const c = roleColour(g, s.role); if (okHex(c)) out[s.k] = c.toLowerCase(); }
  return Object.keys(out).length ? out : null;
}
export const SOURCES = [['auto', 'Auto'], ['scene', 'Scene'], ['natural', 'Natural'], ['library', 'Library palette']];
/** the Library palettes that name greenery (the same list for every card) */
export const growthPalettes = () => Object.values(palettes?.() ?? {}).filter((p) => p?.growth && p.id && p.name).slice(0, 24);

/** the card's rows. A forest writes the engine's record (params.colours = { from, palette, swatches, variation, ground }, sdk/src/recipes/botany/forest-colours.js);
 *  the other kinds write their own knobs from the palette (params.leafColor ... ) and remember the pick in params.colours = { from, palette }. */
/** an older record ({ mode, main, accent, tip, bark, groundFollows }) read as the engine's: { from, palette, swatches, variation, ground } */
export function cleanRecord(c = {}) {
  const o = { ...(c ?? {}) }, sw = { ...(o.swatches ?? {}) };
  for (const k of ['main', 'accent', 'tip', 'bark']) { if (o[k] != null && sw[k] == null) sw[k] = o[k]; delete o[k]; }
  if (o.mode != null && o.from == null) o.from = o.mode === 'palette' ? 'library' : o.mode; delete o.mode;
  if (o.groundFollows != null && o.ground == null) o.ground = o.groundFollows; delete o.groundFollows;
  if (Object.keys(sw).length) o.swatches = sw; return o;
}
/*
 * the one colours record a tree takes: the forest's, the layer's over it, the member's over that (swatches merge key by key).
 * a level that picks its own source (Scene, Natural, a Library palette) starts its colours there: the hand-edited swatches above it stop at that level.
 */
export function mergeColours(...recs) {
  const out = {}; let sw = {};
  for (const r of recs) { const c = cleanRecord(r ?? {}); if (c.from != null && c.from !== 'inherit') { sw = {}; delete out.palette; } for (const [k, v] of Object.entries(c)) { if (k === 'swatches') Object.assign(sw, v); else if (k !== 'custom' && v != null && !(k === 'from' && v === 'inherit')) out[k] = v; } }
  if (Object.keys(sw).length) out.swatches = sw; return out;
}
/** the colours a forest record (merged) lays, slot by slot: the engine's own rule (forest-colours.js resolveForestColours), natural defaults where it leaves a slot to the species */
export function shownForest(rec) { const R = resolveForestColours(rec ?? {}); const out = {}; for (const s of slotsOf('forest')) out[s.k] = String(R.swatches?.[s.k] ?? NATURAL_SWATCHES[s.k] ?? s.def).toLowerCase(); return out; }

export function colourRows({ kind, P, setP, label = 'Colours', inherit = false, parent = null, slots: slotsArg = null }) {   /* slots, a member's own colour sliders by what they colour (member-knobs.js slotsFor: Petals, Centre, Stem, Leaves for a flower) */   /* a forest's layer or member (inherit: true) starts as 'inherit' and shows the parent's swatches until one is set (parent: the colours record it inherits, merged) */
  const slots = slotsArg ?? slotsOf(kind); if (!slots.length) return [];
  const C = cleanRecord(P.colours), from = String(C.from ?? (inherit ? 'inherit' : 'auto')), pals = growthPalettes(), pal = C.palette ?? pals[0]?.id, forest = kind === 'forest', custom = !!C.custom;
  /* the swatches are what this level lays, read through the engine's own rule (a pick refreshes them at once) */
  const shown = forest ? shownForest(mergeColours(parent ?? {}, C)) : null;
  const merged = forest && slotsArg ? mergeColours(parent ?? {}, C) : null, cur = (s) => (forest ? (shown[s.k] ?? String(merged?.swatches?.[s.k] ?? shown[ROLE_FROM[s.k]] ?? s.def).toLowerCase()) : String(P[s.k] ?? s.def).toLowerCase());
  const writeSwatches = (sw, base, lbl) => setP(forest ? { colours: { ...C, ...base, swatches: sw, custom: undefined } } : { ...sw, colours: { ...C, ...base, custom: undefined } }, lbl);
  const CUSTOM = { value: 'custom', label: 'Custom (unsaved)' };
  const rows = [{ kind: 'choice', label, info: 'Auto: the item’s own look, or the scene’s colours when it has them. Scene: the scene’s palette. Natural: real foliage. Library palette: any palette of the Library. Editing a swatch makes them Custom until you save them as a palette.', value: custom && from !== 'library' ? 'custom' : from, options: [...(inherit ? [['inherit', 'Inherit'], ...SOURCES] : SOURCES).map(([value, l]) => ({ value, label: l })), ...(custom && from !== 'library' ? [CUSTOM] : [])],
    pick: (v) => { if (v === 'custom') return; const base = { from: v === 'inherit' ? undefined : v, ...(v === 'library' ? { palette: pal } : {}) };
      if (forest) return setP({ colours: v === 'inherit' ? {} : { ...C, ...base, swatches: undefined, custom: undefined } }, 'colours');   /* the engine resolves auto, scene and natural itself; a pick drops hand edits */
      const sw = v === 'auto' ? null : paletteSwatches(kind, v, pal); return sw ? writeSwatches(sw, base, 'colours') : setP({ colours: { ...C, ...base, custom: undefined } }, 'colours'); } }];
  if (from === 'library' && pals.length) rows.push({ kind: 'choice', label: 'Palette', info: '', value: custom ? 'custom' : String(pal), options: [...pals.map((q) => ({ value: String(q.id), label: String(q.name) })), ...(custom ? [CUSTOM] : [])],
    pick: (v) => { if (v === 'custom') return; const sw = paletteSwatches(kind, 'library', v); if (forest) return setP({ colours: { ...C, from: 'library', palette: v, swatches: undefined, custom: undefined } }, 'palette'); return sw ? writeSwatches(sw, { from: 'library', palette: v }, 'palette') : setP({ colours: { ...C, palette: v, custom: undefined } }, 'palette'); } });
  rows.push({ kind: 'colours', label: forest && !slotsArg ? 'Tree colours' : 'Colours', info: slots.map((s) => s.name).join(', '), items: slots.map((s) => ({ k: s.k, name: s.name, hex: cur(s) })), input: () => {},
    change: (k, a, b) => forest ? setP({ colours: { ...C, swatches: { ...(C.swatches ?? {}), [k]: b }, custom: true } }, 'colour') : setP({ [k]: b, colours: { ...C, custom: true } }, 'colour') });
  /* edited swatches are Custom until saved: one small action names them (editable) and keeps them as a Library palette, which every palette list then offers */
  if (custom) rows.push({ kind: 'link', label: '', text: WORDS.save, go: async () => {
    const baseId = from === 'library' ? pal : null, { colourWord } = await import('/sdk/src/recipes/playground.js'), anchor = document.activeElement, stem = paletteName(baseId) ?? (colourWord(cur(slots[0])) + ' palette').replace(/^./, (c) => c.toUpperCase());
    const sw = Object.fromEntries(slots.map((s) => [s.role === 'leaf0' ? 'main' : s.role === 'leaf1' ? 'accent' : s.role === 'leaf2' ? 'tip' : s.k === 'bark' ? 'bark' : s.k, cur(s)]));
    return saveSmall({ anchor, where: 'Library, Palettes, and every palette list', suggest: stem, max: 32, words: [...new Set(slots.map((s) => colourWord(cur(s))))].slice(0, 3).concat(dayPart(), dayName()), list: paletteList(), send: async (name, how) => { const o = await savePalette({ name, ...how, base: baseId, swatches: sw });
      const sw2 = paletteSwatches(kind, 'library', o.id); if (forest) setP({ colours: { ...C, from: 'library', palette: o.id, swatches: undefined, custom: undefined } }, 'palette'); else if (sw2) writeSwatches(sw2, { from: 'library', palette: o.id }, 'palette'); return { id: o.id, name }; } }); } });
  if (forest) {
    rows.push({ kind: 'range', label: 'Colour variation', info: 'How much the colour differs from tree to tree', value: +(C.variation ?? parent?.variation ?? 0.5), min: 0, max: 1, step: 0.01, input: () => {}, change: (v0, v1) => setP({ colours: { ...C, variation: +(+v1).toFixed(2) } }, 'colour variation') });
    if (!inherit) rows.push({ kind: 'choice', label: 'Ground follows', info: 'The ground layers take the carpet’s colours', value: (C.ground ?? C.groundFollows) === false ? 'off' : 'on', options: [{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }], pick: (v) => setP({ colours: { ...C, ground: v === 'on' } }, 'ground colours') });
  }
  return rows;
}
