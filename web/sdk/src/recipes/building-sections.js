// building-sections.js: THE BUILDINGS STAGE'S SECTION LIST. Pure JS, no three.js: the page, Node tests and the planner read the same list. The knobs are the building recipe's own (recipes/building.js schema: Only knobs that change THIS building are shown: a style pack building takes the pack knobs, this type's own knobs and the few of ours that drive a pack (PACK_HONOURS); a city style building takes ours (a landmark's or a vernacular type's details only when one is chosen). Tiers: essential first, expert and more folded under More; this type's own knobs (a castle's moat, a windmill's sails) count as essential here, because they are what the type is about. buildingSections(params) -> { style, type, pack, sections: [{ id, name, rows: [row], more: [row] }], counts: { sections, sliders, selects, rows, hidden } } row = { key, label, kind: 'range' | 'select', min, max, step, options: [[value, label]], value, own (true: unset, showing the style's own value), desc, tier } cleanKnobs(knobs) -> the set knobs only, each checked by the schema (the Library's family validator: sparse, so a saved preset keeps only what it changed) buildingName(params, from) -> a ready plain-word name
import { schema, validate, STYLE_IDS, isPackStyle, generate } from './building.js';
import { PACK_SCHEMA, validatePack, typeFor, packKnobsOf, predictBuilding, packOf, packResolved, TYPE_IDS } from './building-packs.js';
import { optionWord } from './building-option-words.js';
import { REL_KEYS, REL_TYPES, REL_STYLES } from './building-relevance.js';
import { RECIPE_KNOBS } from '../city/buildings/recipe-knobs.js';
import { buildingWearKnobs as wearKnobs } from '../materials/weathering.js';
import { interiorKnobs } from '../city/buildings/interior-mapping.js';
import { autoName } from '../city/buildings/building-presets.js';
import { TYPES } from '../city/buildings/building-types.js';

export const SECTIONS = [
  { id: 'type', name: 'Type and style' }, { id: 'size', name: 'Size and floors' }, { id: 'roof', name: 'Roof' }, { id: 'facade', name: 'Facade and windows' },
  { id: 'colour', name: 'Materials and colour' }, { id: 'garden', name: 'Garden and grounds' }, { id: 'age', name: 'Age and wear' }, { id: 'light', name: 'Rooms and night' }];   /* Garden and grounds for the villas, settlements and towns (building-panel.js); a building-recipe building has none, so it never shows */
const BY_GROUP = { Style: 'type', Landmark: 'type', Vernacular: 'type', Shape: 'size', Roof: 'roof', Facade: 'facade', Colour: 'colour', Detail: 'age', Light: 'light' };
/** our knobs a style pack building follows (building-packs.js packKnobsOf, typeFor, hillOf and the per-building slots); the rest of ours do nothing to a pack */
export const PACK_HONOURS = new Set(['style', 'type', 'landmark', 'vernacular', 'fitHeight', 'floors', 'shutters', 'awnings', 'age', 'ruin', 'climate', 'order', 'ribs', 'roof', 'roofMaterial', 'roofPitch', 'wear', 'wet', 'snow', 'hillGrade', 'hillFacing', 'terrace', 'terraceApron', 'frontage']);
const OWN_KEY = { wear: 'age' };
const label = (k) => { const s = k.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase(); return s[0].toUpperCase() + s.slice(1); };
const LABEL = { acUnits: 'Air-conditioners', roofMaterial: 'Roof covering', fitHeight: 'Height from', wallColour: 'Wall colour slot', domeMat: 'Dome covering', lit: 'Lit windows', wear: 'Grime', wet: 'Wet' };
const sectionOf = (k, d) => (k === 'wear' || k === 'age' || k === 'wealth' ? 'age' : d.page === 'interior' ? 'light' : d.section === 'type' ? 'type' : BY_GROUP[d.group] ?? 'age');
const isTypeKnob = (d) => !!d.for;

/** does this knob change the building drawn from these params? */
function applies(k, d, P, pack, type, all) {
  if (d.type === 'curve') return false;
  if (!all && P[k] == null && !relevant(k, pack ? REL_TYPES[type] : REL_STYLES[P.style])) return false;
  if (d.pack || d.page) { if (!pack) return false; return isTypeKnob(d) ? d.for.includes(type) : true; }
  if (pack) return PACK_HONOURS.has(k);
  if (d.group === 'Landmark' && k !== 'landmark') return P.landmark && P.landmark !== 'none';
  if (d.group === 'Vernacular' && k !== 'vernacular') return P.vernacular && P.vernacular !== 'style';
  return true;
}
/* the generated relevance table: one hex bit per tested knob, per type for a pack building and per style for a city style. A knob not in the table (colour, wear, rooms: they change the shading, not the shape) is not filtered. */
const REL_AT = Object.fromEntries(REL_KEYS.map((k, i) => [k, i]));
const relevant = (k, hex) => { const i = REL_AT[k]; if (i === undefined || !hex) return true; return ((parseInt(hex[i >> 2], 16) >> (3 - (i & 3))) & 1) === 1; };
const typeOf = (P) => { const pack = packOf(P.style); return pack ? typeFor(P, { w: 12, d: 10, h: 10 }, pack) : P.type; };
/** the value a knob shows when it is unset: the pack's own (predictBuilding), the type's own (recipe-knobs.js), the page's own (wear, rooms) */
function ownOf(k, d, own, type) {
  if (d.page === 'wear') return wearKnobs[k]?.default ?? d.min;
  if (d.page === 'interior') return interiorKnobs[k]?.default ?? d.min;
  if (isTypeKnob(d)) { const t = RECIPE_KNOBS[type]?.[d.pack ?? k]; return t ? (d.enum ? d.enum[t.default] ?? d.enum[0] : t.default) : d.min; }
  const v = own?.[d.pack ?? k]; return v != null && Number.isFinite(+v) ? +v : d.enum ? d.enum[0] : d.min;
}
/** knobs whose unset value is a resolved number of THIS building (the storeys a Haussmann block really has), not the schema's 0 = from the box */
const RESOLVED = new Set(['floors', 'floorHeight', 'age', 'wear', 'shutters', 'awnings']);
function rowOf(k, d, P, own, type) {
  const set = P[k] != null, base = { key: k, label: LABEL[k] ?? label(k), desc: d.desc ?? '', tier: isTypeKnob(d) ? 'essential' : d.tier ?? 'more' };
  const optLabel = (v) => optionWord(k, v) ?? (v === 'style' ? 'Its own' : v === 'auto' ? 'By the box' : k === 'style' ? (packOf(v)?.label ?? label(String(v).replace(/-/g, ' '))) : k === 'type' ? (TYPES[v]?.label ?? label(String(v))) : label(String(v)));
  if (d.enum) { const opts = d.enum.map((v) => [String(v), optLabel(v)]); if (d.pack || d.page) { const o = own?.[d.pack ?? k]; opts.unshift(['', o != null && typeof o !== 'object' ? `Its own: ${optionWord(k, o) ?? label(String(o))}` : 'Its own']); }
    return { ...base, kind: 'select', options: opts, value: set ? String(P[k]) : (d.pack || d.page) ? '' : String(d.default), own: !set && !!(d.pack || d.page) }; }
  const resolved = !set && own && RESOLVED.has(k) && Number.isFinite(+own[k]), v = set ? +P[k] : resolved ? +own[k] : d.pack || d.page ? ownOf(k, d, own, type) : +d.default;
  const step = d.step ?? (d.type === 'integer' ? 1 : (d.max - d.min) / 100);
  return { ...base, kind: 'range', min: d.min, max: d.max, step, value: Math.min(d.max, Math.max(d.min, v)), own: !set && (!!(d.pack || d.page) || resolved) };
}

/** what a city-style building of these params resolves to in this box (generate(), pure JS: the storeys and floor height the grammar really drew), cached for the last params */
let cityLast = { key: '', val: null };
function cityResolved(P, box) {
  const key = JSON.stringify([P, box]); if (cityLast.key === key) return cityLast.val; let val = null;
  try { const g = generate({ id: 'stage', shape: 'box', pos: [0, box.h / 2, 0], w: box.w, d: box.d, h: box.h, front: 0 }, validate(P), { seed: 3 }); val = { floors: g.floors, floorHeight: +g.floorH.toFixed(2) }; } catch { val = null; }
  cityLast = { key, val }; return val;
}
/** the stage's sections for one building's params (sparse params: what is set; the rest shows the building's own, resolved: a Haussmann block's real 5 storeys, not 0). opts: { box } the grey box it stands in (default boxFor), { all } keep the knobs that change nothing for this type (the relevance generator reads them) */
export function buildingSections(params = {}, opts = {}) {
  const P = { ...params }; if (!P.style) P.style = 'tuscan';
  const pack = isPackStyle(P.style), box = opts.box ?? boxFor(P); let type = pack ? typeOf(P) : P.type ?? 'auto', own = null;
  if (pack) { const R = packResolved(validate(P), box, validate({})); type = R.type; own = { ...R.K, floors: R.storeys, wear: 1 - (R.K.care ?? 0.6) }; } else own = cityResolved(P, box);
  const by = Object.fromEntries(SECTIONS.map((s) => [s.id, { ...s, rows: [], more: [] }])); let hidden = 0;
  for (const [k, d] of Object.entries(schema)) {
    if (!applies(k, d, P, pack, type, opts.all)) { hidden++; continue; }
    const r = rowOf(k, d, P, own, type), s = by[sectionOf(k, d)];
    (r.tier === 'essential' ? s.rows : s.more).push(r);
  }
  const sections = SECTIONS.map((s) => by[s.id]).filter((s) => s.rows.length + s.more.length);
  const all = sections.flatMap((s) => [...s.rows, ...s.more]);
  return { style: P.style, type, pack, typeLabel: TYPES[type]?.label ?? type, sections,
    counts: { sections: sections.length, sliders: all.filter((r) => r.kind === 'range').length, selects: all.filter((r) => r.kind === 'select').length, rows: all.length, hidden } };
}

/* the set knobs only, checked by the schema: what a saved preset or element of the family keeps */
export function cleanKnobs(knobs = {}) {
  const full = validate(knobs), packs = validatePack(knobs), out = {};
  for (const k of Object.keys(knobs ?? {})) { if (!(k in schema) || knobs[k] == null || knobs[k] === '') continue; const v = k in packs ? packs[k] : full[k]; if (v !== undefined) out[k] = v; }
  return out;
}

/** a ready name in plain words: a pack building by the engine's own autoName, a city style by its style and type; numbering is the Library's (a taken name gets the next number) */
export function buildingName(params = {}, from = '') {
  const P = validate(params);
  if (isPackStyle(P.style)) { const type = typeOf(P), k = packKnobsOf(P, validate({})), pr = predictBuilding({ style: P.style, type, seed: 3, knobs: k });
    const AGE = /^(ruined|half-derelict|freshly painted|weathered|lived-in) /, n = autoName({ style: P.style, type, storeys: pr.storeys, roof: k.roof, knobs: k, wear: { age: P.age } }), age = AGE.exec(n)?.[1];
    const homes = new Set(['house', 'terrace', 'apartment', 'shop']), t = (TYPES[type]?.label ?? type).toLowerCase().replace(/^(an?|the) /, '');
    const sw = P.style.replace(/-/g, ' '), body = homes.has(type) ? n.replace(AGE, '').replace(/ block apartment block/, ' apartment block') : t.includes(sw) ? t : label(sw) + ' ' + t, s = (age ? age + ' ' : '') + body;
    return (s[0].toUpperCase() + s.slice(1)).slice(0, 70); }
  return ((from ? from + ', ' : '') + label(P.style.replace(/-/g, ' ')) + (P.type && P.type !== 'auto' ? ' ' + P.type : '')).slice(0, 70);
}
export { TYPE_IDS };

/** the grey box a building of these params stands in on the stage: a pack type's own size (its width and depth ranges, the height the engine predicts), else a plain city block */
export function boxFor(params = {}) {
  const P = validate(params);
  if (isPackStyle(P.style)) { const type = typeOf(P), T = TYPES[type] ?? {}, pr = predictBuilding({ style: P.style, type, seed: 3, knobs: packKnobsOf(P, validate({})) }), mid = (r, d) => (Array.isArray(r) ? (r[0] + r[1]) / 2 : d);
    return { w: +mid(T.width, pr.K.footprintWidth ?? 12).toFixed(1), d: +mid(T.depth, pr.K.footprintDepth ?? 10).toFixed(1), h: +Math.max(3, pr.H).toFixed(1) }; }
  return { w: 14, d: 12, h: P.floors > 0 ? +(P.floors * (P.floorHeight || 3.2)).toFixed(1) : 16 };
}
export { createBuildings } from './building.js';
