// building-panel.js: ONE PANEL FOR EVERY BUILDING. The sections of building-sections.js (Type and style, Size and floors, Roof, Facade and windows, Materials and colour, Garden and grounds, Age and wear, Rooms and night) for every recipe a building is made of: the building recipe (buildingSections: only the knobs that change this type), the villas, settlements and towns. Essentials first with plain labels; the rest of a section under its Fine tuning (C17: every knob stays reachable). Pure JS: Node checks it. sectionsFor(recipe, params, { knobs }) -> { recipe, sections: [{ id, name, rows: [row], more: [row] }], counts: { rows, essential, fine, text, orphans: [keys] } } knobs: the recipe's knobs in the menu's form (web/presets/menu.json recipes[recipe].knobs) for every recipe but 'building' (its own schema is read) row = { key, label, kind: 'range' | 'select' | 'color', min, max, step, options: [[value, label]], value, desc, tier } panelRows(info) -> the rows web/library-play-panel.js stagePanel takes (group, groupName, more) shapeSchema(schema, info) -> { schema, groups } a playground schema (sdk/src/recipes/knobs.js playgroundSchema) regrouped into the same sections, labels and Fine tuning fromPanel(knobs, changes) -> the knob values in their own types (a choice "true" -> true, "3" -> 3 when the knob's options are numbers) isBuildingRecipe(recipe)
import { SECTIONS, buildingSections } from './building-sections.js';

export const VILLA_RECIPES = ['villa', 'villa-office', 'villa-street', 'villa-room', 'villa-facade', 'villa-roof', 'villa-garden', 'villa-interior', 'villa-light', 'villa-massing', 'villa-wear', 'villa-slots', 'villa-plots'];
export const PLACE_RECIPES = ['settlement', 'town'];
export const isBuildingRecipe = (r) => r === 'building' || VILLA_RECIPES.includes(r) || PLACE_RECIPES.includes(r);
const SECTION_NAME = Object.fromEntries(SECTIONS.map((s) => [s.id, s.name]));
/** a knob's own group (the villa recipe's sections, kebab-case; the settlement's groups) -> our section */
const GROUP_SECTION = { style: 'type', massing: 'size', buildings: 'size', upper: 'size', 'frames-and-slabs': 'size', level: 'size', facade: 'facade', roof: 'roof', materials: 'colour', wear: 'age',
  light: 'light', interior: 'light', 'interior-design': 'light', garden: 'garden', 'plot-of-land': 'garden', 'garden-design': 'garden', street: 'size', settlement: 'size', 'age-and-wear': 'age',
  layers: 'garden', detail: 'size', place: 'size', town: 'type', people: 'garden' };
/** a knob whose meaning belongs to another section than its group says (what the building is, before how big it is) */
const KEY_SECTION = { typology: 'type', programme: 'type', preset: 'type', hero: 'type', style: 'type', archetype: 'type', layout: 'size', night: 'light', age: 'age', wear: 'age' };
/** the essentials of each section, in order, per recipe kind (what a person reaches for first); a recipe shows those it has */
const ESSENTIAL = {
  villa: { type: ['style', 'archetype', 'typology', 'programme'], size: ['width', 'depth', 'storeys', 'storeyH', 'slope'], roof: ['roofType', 'pitch', 'roofMat', 'roofOverhang', 'chimneys'],
    facade: ['frontType', 'windowKind', 'shutters', 'railing', 'entrance'], colour: ['wallMat', 'wallColour', 'roofColour', 'frameColour', 'glassTint'], garden: ['pool', 'terraceD', 'boundary', 'trees', 'hedges', 'driveway'],
    age: ['age', 'stains', 'moss', 'grime', 'chips'], light: ['night', 'windowsLit', 'lampWarmth', 'interior', 'interiorStyle'] },
  'villa-street': { type: ['style', 'layout'], size: ['count', 'plotW', 'plotD', 'bend', 'bothSides'] },
  'villa-room': { type: ['roomOnly', 'interiorStyle', 'fixtureFamily'], colour: ['floorMaterial', 'wallColour', 'joineryMaterial', 'worktopMaterial'], light: ['lightPreset', 'lampWarmth', 'night'] },
  settlement: { type: ['preset', 'hero', 'layout'], size: ['size', 'density', 'growth', 'spread'], garden: ['greenery', 'gardens', 'openSpace'], age: ['age', 'wear'] },
  town: { type: ['preset'], light: ['night'], garden: ['water', 'people'] },
};
const essentialsOf = (recipe) => ESSENTIAL[recipe] ?? (VILLA_RECIPES.includes(recipe) ? ESSENTIAL.villa : ESSENTIAL[recipe]) ?? {};
const LABEL = { style: 'Style', archetype: 'Shape', typology: 'Kind of building', programme: 'Used as', width: 'Width', depth: 'Depth', storeys: 'Storeys', storeyH: 'Storey height', slope: 'Ground slope',
  frontType: 'Front', windowKind: 'Windows', shutters: 'Shutters', railing: 'Balcony rails', entrance: 'Entrance', roofType: 'Roof', pitch: 'Roof pitch', roofMat: 'Roof covering', roofOverhang: 'Eaves',
  chimneys: 'Chimneys', wallMat: 'Walls', wallColour: 'Wall colour', roofColour: 'Roof colour', frameColour: 'Frame colour', glassTint: 'Glass tint', age: 'Age', stains: 'Stains', moss: 'Moss',
  grime: 'Grime', chips: 'Chipped edges', night: 'Evening', windowsLit: 'Lit windows', lampWarmth: 'Lamp warmth', interior: 'Rooms inside', interiorStyle: 'Interior style', pool: 'Pool',
  terraceD: 'Terrace', boundary: 'Boundary', trees: 'Trees', hedges: 'Hedges', driveway: 'Driveway', count: 'Houses', layout: 'Layout', plotW: 'Plot width', plotD: 'Plot depth', bend: 'Bend',
  bothSides: 'Both sides', size: 'Size', density: 'Density', growth: 'Growth', spread: 'Spread', hero: 'Landmark', wear: 'Wear', greenery: 'Greenery', gardens: 'Gardens', openSpace: 'Open spaces',
  water: 'Water', people: 'People', preset: 'Starts from', roomOnly: 'Room', fixtureFamily: 'Fittings', floorMaterial: 'Floor', joineryMaterial: 'Joinery', worktopMaterial: 'Worktops', lightPreset: 'Light' };
/** option words where the value's own word is not plain */
const OPTION = { archetype: { cantilever: 'Cantilever', sandwich: 'Floating slabs', frames: 'Frames', pavilion: 'Pavilion', bars: 'Bars', tartan: 'Tartan boxes', curved: 'Curved', cubes: 'Cubes', tower: 'Tower', block: 'Block', office: 'Office', script: 'Custom blocks' },
  style: { none: 'Its own' }, frontType: { punched: 'Punched windows', bays: 'Bays', ribbon: 'Ribbon windows' }, roofMat: { membrane: 'Flat membrane' }, wallMat: { panel: 'Panels', render: 'Render' },
  pool: { none: 'No pool', rect: 'Rectangle', lap: 'Lap pool' }, boundary: { none: 'Open' } };
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const plainKey = (k) => cap(k.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/colou?r/gi, 'colour').toLowerCase());
const optLabel = (k, v) => OPTION[k]?.[v] ?? (v === 'auto' ? 'Auto' : v === true || v === 'true' ? 'On' : v === false || v === 'false' ? 'Off' : cap(String(v).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/-/g, ' ').toLowerCase()));
const textKnob = (d) => d.type === 'string' && !d.options;

/** one knob of the menu's form -> a row (or a text knob: the panel has no text field, counted) */
export function rowOf(k, d, P, tier) {   /* exported for the District panel (sdk/src/city/district-panel.js) */
  const base = { key: k, label: LABEL[k] ?? cap(d.plain ?? plainKey(k)), desc: d.desc ?? '', tier };
  const v = P[k] ?? d.default;
  if (d.type === 'color') return { ...base, kind: 'color', value: String(v ?? '#ffffff') };
  if (d.type === 'boolean') return { ...base, kind: 'select', options: [['false', 'Off'], ['true', 'On']], value: String(!!(v === true || v === 'true')) };
  if (d.type === 'enum' || d.options) return { ...base, kind: 'select', options: (d.options ?? []).map((o) => [String(o), optLabel(k, o)]), value: String(v ?? d.options?.[0] ?? '') };
  if (textKnob(d)) return null;
  const min = Number.isFinite(+d.min) ? +d.min : 0, max = Number.isFinite(+d.max) ? +d.max : Math.max(1, +v || 1), step = d.step ?? (d.type === 'integer' ? 1 : (max - min) / 100);
  return { ...base, kind: 'range', min, max, step, value: Math.min(max, Math.max(min, Number.isFinite(+v) ? +v : min)) };
}
const sectionOfKnob = (k, d) => KEY_SECTION[k] ?? GROUP_SECTION[String(d.group ?? '').toLowerCase()] ?? null;

/** the sections of a villa, a settlement or a town from its knobs (the menu's form) and its params */
export function knobSections(recipe, knobs = {}, params = {}) {
  const E = essentialsOf(recipe), by = Object.fromEntries(SECTIONS.map((s) => [s.id, { ...s, rows: [], more: [] }])), orphans = [], text = [];
  for (const [k, d] of Object.entries(knobs)) {
    if (k === 'seed' || d.type === 'curve') continue;   /* the seed is the stage's Variation; a curve has no panel row here */
    const sid = sectionOfKnob(k, d); if (!sid || !by[sid]) { orphans.push(k); continue; }
    const ess = (E[sid] ?? []).includes(k), row = rowOf(k, d, params, ess ? 'essential' : 'more'); if (!row) { text.push(k); continue; }
    (ess ? by[sid].rows : by[sid].more).push(row);
  }
  for (const s of Object.values(by)) { const order = E[s.id] ?? []; s.rows.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key)); if (!s.rows.length && s.more.length) s.rows.push(...s.more.splice(0, Math.min(2, s.more.length)).map((r) => ({ ...r, tier: 'essential' }))); }   /* a section always opens on something */
  const sections = SECTIONS.map((s) => by[s.id]).filter((s) => s.rows.length + s.more.length), all = sections.flatMap((s) => [...s.rows, ...s.more]);
  return { recipe, sections, counts: { sections: sections.length, rows: all.length, essential: sections.reduce((n, s) => n + s.rows.length, 0), fine: sections.reduce((n, s) => n + s.more.length, 0), text: text.length, textKeys: text, orphans } };
}
/** the one entry point: the building recipe reads its own schema and relevance (building-sections.js); the rest read their knobs */
export function sectionsFor(recipe, params = {}, { knobs = null } = {}) {
  if (recipe === 'building') { const i = buildingSections(params); return { ...i, recipe, counts: { ...i.counts, essential: i.sections.reduce((n, s) => n + s.rows.length, 0), fine: i.sections.reduce((n, s) => n + s.more.length, 0), text: 0, textKeys: [], orphans: [] } }; }
  return knobSections(recipe, knobs ?? {}, params);
}
/** the rows the playground's stage panel takes (web/library-play-panel.js stagePanel) */
export const panelRows = (info) => info.sections.flatMap((x) => [...x.rows.map((r) => [r, false]), ...x.more.map((r) => [r, true])].map(([r, more]) => ({ key: r.key, label: r.label, kind: r.kind, min: r.min, max: r.max, step: r.step, value: r.value, options: r.options, desc: r.desc, group: x.id, groupName: x.name, more })));
/** a playground schema (knobs.js playgroundSchema) in the same sections: plain labels, option words, Fine tuning for the rest, knobs that do nothing to this building left out */
export function shapeSchema(schema, info, { keep = [] } = {}) {
  const out = {}, rows = new Map(); let main = 0;
  for (const s of info.sections) { for (const r of s.rows) rows.set(r.key, [s, r, false]); for (const r of s.more) rows.set(r.key, [s, r, true]); }
  for (const [k, sc] of Object.entries(schema)) {
    const hit = rows.get(k); if (!hit) { if (keep.includes(k)) out[k] = sc; continue; }
    const [s, r, fine] = hit, o = { ...sc, group: s.id, plain: r.label, words: r.desc || sc.words };
    if (sc.type === 'choice' && Array.isArray(sc.options)) { const lab = new Map((r.options ?? []).map(([v, l]) => [String(v), l])); o.options = sc.options.map(([v, l]) => [v, lab.get(String(v)) ?? l]); }
    if (fine) { o.fine = true; delete o.main; } else o.main = main++;
    out[k] = o;
  }
  return { schema: out, groups: info.sections.map((s) => [s.id, s.name]) };
}
/** the panel's values (strings for choices) back to the knobs' own types */
export function fromPanel(knobs, changes) {
  const out = {}; for (const [k, v] of Object.entries(changes ?? {})) { const d = knobs?.[k]; if (!d) { out[k] = v; continue; }
    out[k] = d.type === 'boolean' ? v === true || v === 'true' : d.type === 'color' ? String(v) : (d.type === 'enum' || d.options) ? (d.options ?? []).find((o) => String(o) === String(v)) ?? v : textKnob(d) ? v : +v; }
  return out;
}
export { SECTIONS, SECTION_NAME };
