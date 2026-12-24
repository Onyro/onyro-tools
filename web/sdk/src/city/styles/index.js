// Styles as data. A style = building classes by density (core / mid / low / rural), a rule table for the building grammar, a layout genome, a schema of knobs and named presets. A city preset = a layout genome + a mix of styles over the districts of the endless plane + furniture, vegetation, vehicle and light hooks. new CityWorld({ seed, city: 'london' }) a preset by name (or a preset object, optionally with `base: 'london'`) new CityWorld({ seed, style: 'paris-haussmann', variant: 'Boulevard', styleParams: { height: 1.2 } }) one style everywhere This module imports no generator code (params.js imports it); it is plain JSON-able data plus a few small functions.
import { LAYOUTS } from './layouts.js';
import greekIsland from './greek-island.js';
import athens from './athens-polykatoikia.js';
import italian from './italian-town.js';
import paris from './paris-haussmann.js';
import london from './london-terrace.js';
import newYork from './new-york.js';
import usSuburb from './us-suburb.js';
import dutch from './dutch-canal.js';
import nordic from './nordic-wood.js';
import tokyo from './tokyo-pencil.js';
import japanese from './japanese-neighbourhood.js';
import postTown from './japanese-post-town.js';
import medina from './middle-east-old-town.js';
import village from './english-village.js';
import glass from './modern-glass.js';
import favela from './favela.js';
import { CITY_PRESETS } from './presets.js';
export { LAYOUTS, CITY_PRESETS };
export { styleFromDescription, EXAMPLE_DESCRIPTIONS } from './describe.js';

export const STYLES = Object.fromEntries([greekIsland, athens, italian, paris, london, newYork, usSuburb, dutch, nordic, tokyo, japanese, postTown, medina, village, glass, favela].map((s) => [s.id, s]));
export const KINDS = ['core', 'mid', 'low', 'rural', 'industrial'];
const FALLBACK = { core: ['core', 'mid', 'low', 'rural'], mid: ['mid', 'low', 'core', 'rural'], low: ['low', 'mid', 'rural', 'core'], rural: ['rural', 'low', 'mid', 'core'], industrial: ['industrial', 'low', 'mid', 'core'] };
const CLASS_DEFAULTS = { lotW: 18, lotD: 28, mix: {}, floors: [2, 4], floorH: [3.0, 3.4], bayW: [2.8, 3.4], palette: [3], podium: [1, 1], setF: [2, 4], setS: [1, 2], tier: [2, 3], crown: [0, 0], roof: ['gable'], ext: true };
/** The knobs every style has (a style's own `schema` adds to them). height scales the floor counts, lot scales the lot sizes, green is read by rules as $p_green. */
export const COMMON_SCHEMA = {
  height: { type: 'number', default: 1, min: 0.5, max: 2.2, desc: 'storeys, relative to the style (1 = as designed)' },
  lot: { type: 'number', default: 1, min: 0.6, max: 1.8, desc: 'lot width and depth, relative to the style' },
  green: { type: 'number', default: 1, min: 0, max: 2, desc: 'trees, hedges and lawns, relative to the style' },
};

const merge = (a, b) => {   // the same rule as params.js mergeDeep: objects merge, arrays and numbers replace
  if (b === undefined || b === null) return a; if (Array.isArray(b) || typeof b !== 'object') return b;
  const o = { ...(a && typeof a === 'object' && !Array.isArray(a) ? a : {}) }; for (const k of Object.keys(b)) o[k] = merge(o[k], b[k]); return o;
};
const clone = (x) => JSON.parse(JSON.stringify(x));

export const schemaOf = (id) => ({ ...COMMON_SCHEMA, ...(STYLES[id]?.schema ?? {}) });
export const defaultsOf = (id) => Object.fromEntries(Object.entries(schemaOf(id)).map(([k, v]) => [k, v.default]));
/** Fill defaults, clamp numbers to their range, drop unknown keys (the same contract as the recipes' validate). */
export function validate(id, params = {}) {
  const out = {};
  for (const [k, d] of Object.entries(schemaOf(id))) {
    let v = params[k] ?? d.default;
    if (d.type === 'number' || d.type === 'integer') { v = +v; if (!Number.isFinite(v)) v = d.default; v = Math.min(Math.max(v, d.min ?? -Infinity), d.max ?? Infinity); if (d.type === 'integer') v = Math.round(v); }
    else if (d.enum && !d.enum.includes(v)) v = d.default;
    out[k] = v;
  }
  return out;
}
/** The schema as plain JSON Schema (SDK docs, an LLM tool definition, a UI). */
export const jsonSchema = (id) => ({ title: STYLES[id].name, type: 'object', properties: Object.fromEntries(Object.entries(schemaOf(id)).map(([k, d]) => [k, { type: d.type, default: d.default, ...(d.min != null ? { minimum: d.min } : {}), ...(d.max != null ? { maximum: d.max } : {}), ...(d.enum ? { enum: d.enum } : {}), description: d.desc }])) });

/** A style with its knobs applied: { id, classes: { core, mid, low, rural, industrial } (complete building classes), rules, layout (a genome), params }.
 *  `opts.preset` names one of the style's PRESETS (a named bundle of knob values and structural patches, as the recipes have). */
export function resolveStyle(id, opts = {}) {
  const S0 = STYLES[id]; if (!S0) throw new Error('unknown style: ' + id);
  let S = S0, knobs = { ...opts }; delete knobs.preset;
  const pr = opts.preset && S0.PRESETS?.[opts.preset]; if (pr) { knobs = { ...pr.params, ...knobs }; if (pr.patch) S = merge(clone(S0), pr.patch); }
  const P = validate(id, knobs), classes = {};
  for (const kind of KINDS) {
    const src = FALLBACK[kind].find((k) => S.classes[k]); if (!src) continue;
    const c = merge(CLASS_DEFAULTS, clone(S.classes[src]));
    if (P.height !== 1) c.floors = c.floors.map((v) => Math.max(1, Math.round(v * P.height)));
    if (P.lot !== 1) { c.lotW *= P.lot; c.lotD *= P.lot; }
    if (S.detail) c.detail = clone(S.detail);
    c.params = P; classes[kind] = c;
  }
  const layout = typeof S.layout === 'string' ? LAYOUTS[S.layout] : S.layout;
  return { id, name: S.name, classes, rules: S.rules, layout, params: P };
}

/** Expand `city:` / `style:` into plain parameter overrides (the caller merges the rest of its own overrides on top). Called by params.js buildParams. */
export function expandCity(o, mergeDeep) {
  const { city, style, styleParams, variant, ...rest } = o; let preset;
  if (style) preset = { id: style, districts: { regions: [{ style, d: [-99, 99] }] }, layout: STYLES[style]?.layout, furniture: STYLES[style]?.furniture, styleParams: { [style]: { ...(styleParams ?? {}), ...(variant ? { preset: variant } : {}) } } };
  else preset = resolvePreset(city);
  const ids = [...new Set((preset.districts?.regions ?? []).map((r) => r.style))], table = {}, rules = {}, layouts = {};
  for (const id of ids) {
    const R = resolveStyle(id, preset.styleParams?.[id] ?? {});
    for (const k of KINDS) if (R.classes[k]) table[id + '/' + k] = preset.classes?.[k] ? merge(R.classes[k], preset.classes[k]) : R.classes[k];
    Object.assign(rules, R.rules); if (R.layout) layouts[id] = R.layout;
  }
  let L = typeof preset.layout === 'string' ? LAYOUTS[preset.layout] : preset.layout;
  if (preset.sideStreets !== undefined && L?.net?.classes) { const r = Math.min(Math.max(preset.sideStreets, 0), 1), cl = L.net.classes.map((c) => ({ ...c })), by = Object.fromEntries(cl.map((c) => [c.name, c]));   // the share of narrow one-lane side streets among the roads; the avenues and collectors share the rest 35:65
    if (by.local && by.collector && by.major) { by.local.p = r; by.collector.p = (1 - r) * 0.65; by.major.p = (1 - r) * 0.35; L = { ...L, net: { ...L.net, classes: cl } }; } }
  const out = { grammar: { styles: table, rules }, districts: preset.districts, layouts, ...(L ? { layout: L } : {}), ...(preset.zones ? { zones: preset.zones } : {}), ...(preset.furniture ? { furniture: preset.furniture } : {}), ...(L?.net ? { net: L.net } : {}), cityId: preset.id };
  return mergeDeep ? mergeDeep(out, rest) : { ...out, ...rest };
}
function resolvePreset(c) {
  let p = typeof c === 'string' ? CITY_PRESETS[c] : c; if (!p) throw new Error('unknown city preset: ' + c);
  if (p.base) p = merge(resolvePreset(p.base), (({ base, ...r }) => r)(p));
  return p;
}
export const listStyles = () => Object.values(STYLES).map((s) => ({ id: s.id, name: s.name, region: s.region, note: s.note, tags: s.tags, presets: Object.keys(s.PRESETS ?? {}) }));
export const listCities = () => Object.values(CITY_PRESETS).map((c) => ({ id: c.id, name: c.name, note: c.note }));
