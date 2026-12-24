// building-packs.js: the style packs of the city's building engine inside the ONE building recipe (recipes/building.js). A pack is plain data (sdk/src/city/styles/packs/*.js: proportions, massing, roof, openings, elements, materials, wear, palette, presets); the recipe's `style` names a pack the same way it names one of our city styles, and its `type` picks what the building is for (house, terrace, shop, church, castle, mosque, lighthouse... 142 types; 'auto' by the box). Knobs: every pack knob and every type knob is a knob of the building recipe (PACK_SCHEMA, merged into recipes/building.js schema), with one name per meaning: where our recipe already has the knob (age, shutters, awnings, ruin, floors, roof, roofMaterial, roofPitch, climate, order, ribs) ours drives the pack's (SHARED); tower -> roomTower, balconies -> balconyDoors...). A pack knob left unset (null) is the pack's own value, picked per building from its range. Each knob carries a tier, its group and plain words for the planner. createPackBuildings(env, items, opts) builds the proxies of a field drawn in a pack: one createStreet (merged per cell, per level of detail, per material: six materials whatever the style). Pure JS at import (no three.js): Node, Workers and the page. The engine itself (sdk/src/city/buildings/building.js, its recipe families and materials: about 1 MB of code) loads only when a field first draws a pack (loadPackEngine), so a page that never uses one pays for the packs' data and knobs alone.
import { buildingKnobs, listStyles, getStyle, resolveKnobs } from '../city/buildings/building-styles.js';
import { TYPES, getType } from '../city/buildings/building-types.js';
import { buildingWearKnobs as wearKnobs } from '../materials/weathering.js';
import { mulberry } from './util.js';
import { interiorKnobs } from '../city/buildings/interior-mapping.js';
import { RECIPE_KNOBS, recipeKnobTable } from '../city/buildings/recipe-knobs.js';
import { allPresets } from '../city/buildings/building-presets.js';
import { packs } from '../city/styles/packs/index.js';
import { resolveAttr } from '../attrs/registry.js';
import { TYPE_ALIASES, TYPE_STYLE, TYPE_NAME } from './building-type-words.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
let ENGINE = null, engineP = null;
/** the engine module once loaded (null before); loadPackEngine() loads it once and resolves to it */
export const packEngine = () => ENGINE;
export const loadPackEngine = () => (engineP ??= import('../city/buildings/building.js').then((m) => (ENGINE = m)));
/** the building's knobs, storeys and height before it is built (the engine's predictBuilding, here so the presets and the box fit need no engine) */
export function predictBuilding({ style, type = 'house', seed = 1, knobs = {}, storeys }) {
  const pack = getStyle(style || 'tuscan') || getStyle('tuscan'), T = getType(type), r = mulberry(seed * 7919 + 101);
  const K = resolveKnobs(pack, T, knobs, r), ts = T.storeys, packSays = pack.massing?.storeys != null;
  const st = storeys ?? (Array.isArray(ts) && (ts[0] === ts[1] || !packSays || T.tower) ? Math.round(ts[0] + (ts[1] - ts[0]) * r()) : K.storeys);
  const gH = K.groundStorey > 0 ? K.groundStorey : K.storeyHeight;
  return { K, storeys: Math.max(1, Math.round(st)), H: K.plinth + gH + (Math.max(1, Math.round(st)) - 1) * K.storeyHeight };
}
/** the pack ids, as the recipe's `style` names them */
export const PACK_IDS = [...new Set([...listStyles(), ...packs].map((s) => s.id))];
export const packOf = (style) => (PACK_IDS.includes(style) ? getStyle(style) : null);
export const packStyleInfo = (id) => getStyle(id) ?? {};
export const TYPE_IDS = Object.keys(TYPES);

// ---------------------------------------------------------------- one name per meaning
/* the knob index calls them by the name on the right */
export const RENAMED = { tower: 'roomTower', balconies: 'balconyDoors', columns: 'groundOpen', lanterns: 'doorLantern', pinnacles: 'pilasterPinnacles', railing: 'handrail', arches: 'archCount' };
const UNRENAME = Object.fromEntries(Object.entries(RENAMED).map(([a, b]) => [b, a]));
/** our knobs that mean the same as a pack knob: ours drives it, the pack's name never shows (storeys and pitch are ours floors and roofPitch; covering is roofMaterial) */
const SHARED_OUT = new Set(['storeys', 'pitch', 'covering', 'shutters', 'awnings', 'age', 'ruin', 'climate', 'order', 'ribs', 'floors', 'roofPitch', 'care']);
/** of those, the ones our recipe holds under the same name and the same scale (a preset's value goes straight in) */
const OURS_SAME = new Set(['shutters', 'awnings', 'age', 'ruin']);
const ROOF_FORM = { flat: 'flat', terrace: 'flat', gable: 'gable', hip: 'hip', mansard: 'mansard', tiled: 'hip' };
const COVERING = { gravel: 'flat', tile: 'plain-tile', slate: 'slate', terracotta: 'coppi', coppi: 'coppi', timber: 'shingle', zinc: 'metal', straw: 'thatch', green: 'sod', kawara: 'kawara', 'stone-slate': 'slate' };
const CLIMATE = { temperate: 'temperate', hot: 'arid', wet: 'humid', cold: 'cold' };
const ORDER = { doric: 'doric', ionic: 'ionic', corinthian: 'corinthian', tuscan: 'tuscan', papyrus: 'papyrus', bud: 'bud' };

// ---------------------------------------------------------------- tiers and words
/** essential: what the planner sets from a photo or words, or what the packs' presets vary most (weathering 22 of 83, ruin 10, fresh 8, renderCover 4, lean 4) */
const ESSENTIAL = new Set(['weathering', 'ruin', 'fresh', 'renderCover', 'lean', 'shutterOpen', 'wall', 'lichenAmount']);
const GROUP = { proportions: 'Shape', massing: 'Shape', roof: 'Roof', openings: 'Facade', elements: 'Facade', materials: 'Colour', wear: 'Detail', randomness: 'Detail', building: 'Detail' };
const words = (k, sec) => [...new Set([...k.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/\s+/), ...(sec ? [sec] : [])])];
const typesOfKnob = {}; for (const [t, ks] of Object.entries(RECIPE_KNOBS)) for (const k of Object.keys(ks)) (typesOfKnob[k] ??= []).push(t);

function shapeOf(name, d, extra) {
  const o = { type: d.enum ? 'string' : d.step === 1 && Number.isInteger(d.min) && Number.isInteger(d.max) ? 'integer' : 'number', default: null, desc: d.desc + ' (unset: the style\'s own)', ...extra };
  if (d.enum) o.enum = d.enum.filter((v) => v !== 'same'); else { o.min = d.min; o.max = d.max; if (d.step) o.step = d.step; }
  o.vary = d.enum ? 0 : 0.3; o.rebuild = d.rebuild !== false; o.words = words(name, extra.section); return o;
}
/** every pack knob and type knob in the shared knob shape, under its one name */
export const PACK_SCHEMA = (() => {
  const out = {};
  for (const [k, d] of Object.entries(buildingKnobs)) {
    if (SHARED_OUT.has(k)) continue; const name = RENAMED[k] ?? k, sec = d.section;
    out[name] = shapeOf(name, d, { group: GROUP[sec] ?? 'Detail', section: sec, tier: ESSENTIAL.has(k) ? 'essential' : d.rebuild && (sec === 'proportions' || sec === 'massing') ? 'expert' : 'more', pack: k });
  }
  for (const [k, d] of Object.entries(recipeKnobTable)) {
    if (SHARED_OUT.has(k)) continue; const name = RENAMED[k] ?? k; if (out[name]) continue;
    out[name] = shapeOf(name, d, { group: 'Landmark', section: 'type', tier: 'expert', pack: k, for: typesOfKnob[k] ?? [] });
  }
  /* the page's: the engine's age and wear layer (town-wide: grime, rising damp, rain streaks, render loss, fade, lichen, cracks) and its rooms behind the panes; scope page = one value for every
     pack building on the page (the town age, snow and rain are the page's own: setTownWear, the city snow, the look's rain) */
  for (const [k, d] of Object.entries(wearKnobs)) { if (k === 'age' || k === 'snow' || k === 'wet') continue; out[k] = shapeOf(k, { ...d, rebuild: false }, { group: 'Detail', section: 'wear', tier: 'more', page: 'wear' }); }
  for (const [k, d] of Object.entries(interiorKnobs)) { if (k === 'night') continue; out[k] = shapeOf(k, { ...d, rebuild: false }, { group: 'Light', section: 'interior', tier: 'more', page: 'interior' }); }
  return out;
})();
export const PACK_KEYS = Object.keys(PACK_SCHEMA);

/** validate the pack knobs that were set (null and absent stay unset: the pack's own) */
export function validatePack(p = {}) {
  const out = {};
  for (const k of PACK_KEYS) {
    const v = p[k], d = PACK_SCHEMA[k]; if (v == null) continue;
    if (d.enum) { if (d.enum.includes(v)) out[k] = v; continue; }
    let x = +v; if (!Number.isFinite(x)) continue; x = clamp(x, d.min ?? -Infinity, d.max ?? Infinity); if (d.type === 'integer') x = Math.round(x); out[k] = x;
  }
  return out;
}

// ---------------------------------------------------------------- what a box becomes
const LANDMARK_TYPE = { church: 'church', campanile: 'tower', cathedral: 'cathedral', dome: 'domechurch', temple: 'greektemple' };
const VERNACULAR_TYPE = { barn: 'barn', farmhouse: 'house', farmstead: 'barn', cottages: 'terrace', machiya: 'house' };
/** the type a box gets: the `type` knob, else our landmark and vernacular knobs (one name: a church is a church in any engine), else by the box (tall: apartments, tiny: a kiosk) and what the pack builds */
export function typeFor(P, box, pack) {
  if (P.type && P.type !== 'auto' && TYPES[P.type]) return P.type;
  if (P.landmark && P.landmark !== 'none' && LANDMARK_TYPE[P.landmark]) return LANDMARK_TYPE[P.landmark];
  if (P.vernacular && P.vernacular !== 'style' && VERNACULAR_TYPE[P.vernacular]) return VERNACULAR_TYPE[P.vernacular];
  const can = (t) => !pack?.types?.length || pack.types.includes(t), small = Math.min(box.w, box.d);
  if (small < 3.6 && can('kiosk')) return 'kiosk';
  if (box.h > 15 && can('apartment')) return 'apartment';
  return can('house') ? 'house' : pack?.types?.[0] ?? 'house';
}
/** the pack knobs of one parameter set: the set pack knobs under their own names, plus ours where we share a meaning and the value is not our default (our default = the pack's own) */
export function packKnobsOf(P, defaults) {
  const k = {};
  for (const [name, v] of Object.entries(validatePack(P))) k[UNRENAME[name] ?? PACK_SCHEMA[name].pack ?? name] = v;
  const set = (key) => P[key] != null && P[key] !== defaults[key];
  if (set('shutters')) k.shutters = P.shutters;
  if (set('awnings')) k.awnings = P.awnings;
  if (set('age')) k.age = P.age;
  if (set('ruin') && P.ruin >= 0) k.ruin = P.ruin;
  if (set('climate') && CLIMATE[P.climate]) k.climate = CLIMATE[P.climate];
  if (set('order') && ORDER[P.order]) k.order = ORDER[P.order];
  if (set('ribs') && P.ribs >= 0) k.ribs = clamp(P.ribs, 8, 24);
  if (set('roof') && ROOF_FORM[P.roof]) k.roof = ROOF_FORM[P.roof];
  if (set('roofMaterial') && COVERING[P.roofMaterial]) k.covering = COVERING[P.roofMaterial];
  if (set('roofPitch') && P.roofPitch > 0) { k.pitch = clamp(Math.atan(P.roofPitch) * 180 / Math.PI, 0, 70); k.roofPitch = clamp(P.roofPitch, 0.12, 0.45); }
  if (set('floors') && P.floors > 0) k.floors = P.floors;
  if (set('wear')) k.care = clamp(1 - P.wear, 0, 1);
  for (const n of Object.keys(k)) if (PACK_SCHEMA[n]?.page) delete k[n];
  return k;
}

// ---------------------------------------------------------------- the pack presets as recipe presets (web/presets/buildings.json, the Library's family-building members)
const slug = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** every pack preset as a recipe preset of the building recipe: { id, name, style, type, params (sparse: only what the preset sets), desc, proxy } */
/** the pack a type is drawn in by itself: the named one (TYPE_STYLE), else the most specific pack that lists the type (the one listing the fewest types) */
export function styleForType(t) {
  if (TYPE_STYLE[t]) return TYPE_STYLE[t];
  const ps = listStyles().filter((s) => (s.types ?? []).includes(t) && PACK_IDS.includes(s.id) && s.id !== 'favela').sort((a, b) => (a.types?.length ?? 99) - (b.types?.length ?? 99));
  return ps[0]?.id ?? 'tuscan';
}
/** every building type the engine can build as a recipe preset of its own (preset-building-type-<type>): reachable by name from the menu, Add and the planner */
export function typePresets() {
  return Object.entries(TYPES).map(([t, T]) => {
    const style = styleForType(t), pr = predictBuilding({ style, type: t, seed: 3 }), mid = (r, d) => (Array.isArray(r) ? (r[0] + r[1]) / 2 : d);
    const box = { w: +mid(T.width, pr.K.footprintWidth ?? 12).toFixed(1), d: +mid(T.depth, pr.K.footprintDepth ?? 10).toFixed(1), h: +Math.max(3, pr.H).toFixed(1) };
    return { id: 'preset-building-type-' + t, name: TYPE_NAME[t] ?? T.label, style, type: t, params: { style, type: t }, desc: T.desc, proxy: box, aliases: [...new Set([...(TYPE_ALIASES[t] ?? [T.label.toLowerCase()]), ...(TYPE_NAME[t] ? [TYPE_NAME[t].toLowerCase().replace(/[()]/g, '')] : [])])], /* the drawing pack's region only when the type is the pack's own */
      ...((getStyle(style)?.types ?? []).includes(t) ? { region: getStyle(style)?.region ?? '', era: getStyle(style)?.era ?? '' } : { region: '', era: '' }), unmapped: [] };
  });
}
export { TYPE_ALIASES, TYPE_STYLE, TYPE_NAME };
export function packPresets() {
  return Object.entries(allPresets()).map(([name, p]) => {
    const pack = getStyle(p.style), type = p.type ?? (pack.types?.includes('house') ? 'house' : pack.types?.[0] ?? 'house'), pr = predictBuilding({ style: p.style, type, seed: 3, knobs: p.knobs ?? {} });
    const params = { style: p.style, type }, unk = [];
    for (const [k, v] of Object.entries(p.knobs ?? {})) { const n = RENAMED[k] ?? k; if (Array.isArray(v) || typeof v === 'object') unk.push(k); else if (PACK_SCHEMA[n]) params[n] = v; else if (k === 'storeys') params.floors = v; else if (OURS_SAME.has(k)) params[k] = v; else unk.push(k); }
    if (p.wear?.age != null) params.age = p.wear.age; if (p.wear?.snow != null) params.snow = p.wear.snow; if (p.wear?.wet != null) params.wet = p.wear.wet;
    if (p.climate && Object.values(CLIMATE).includes(p.climate)) params.climate = Object.keys(CLIMATE).find((c) => CLIMATE[c] === p.climate);
    const w = pr.K.footprintWidth ?? 12, d = pr.K.footprintDepth ?? 10, T = TYPES[type];
    const box = { w: +(Array.isArray(T.width) ? (T.width[0] + T.width[1]) / 2 : w).toFixed(1), d: +(Array.isArray(T.depth) ? (T.depth[0] + T.depth[1]) / 2 : d).toFixed(1), h: +Math.max(3, pr.H).toFixed(1) };
    return { id: 'preset-building-' + slug(name), name, style: p.style, type, params, desc: p.desc ?? '', proxy: box, region: pack.region ?? '', era: pack.era ?? '', unmapped: unk };
  });
}

// ---------------------------------------------------------------- building a field's pack proxies
/** the massing rules whose storeys follow the box's height (a temple, a castle or a windmill keeps its own) */
const FITS_BOX = new Set(['block', 'open', 'skyscraper', 'courtyard', 'shed']);
/** items: [{ proxy, index, P (validated params), fp (footprintOf(proxy)), front (edge index) }]. Returns { street, group, buildings, stats, update(camera), dispose() } */
export function createPackBuildings(env, items, { seed = 1, defaults = {}, lodNear, lodFar } = {}) {
  const { THREE, TSL } = env, specs = [];
  for (const it of items) {
    const { P, fp } = it, pack = packOf(P.style), box = { w: it.proxy.w ?? Math.sqrt(fp.area), d: it.proxy.d ?? Math.sqrt(fp.area), h: fp.h }, type = typeFor(P, box, pack), T = TYPES[type];
    const knobs = packKnobsOf(P, defaults), s = (seed * 131 + (it.index + 1) * 7919) % 100003;
    let footprint = fp.ring.map(([x, z]) => [x + fp.cx, z + fp.cz]);
    if (T?.shape === 'round') { const r = Math.min(box.w, box.d) / 2, n = T.sides || 16; footprint = Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [fp.cx + Math.cos(a) * r, fp.cz + Math.sin(a) * r]; }); }
    let storeys; if (knobs.floors > 0) storeys = knobs.floors;
    else if (P.fitHeight !== 'floors' && FITS_BOX.has(T?.massing)) { const pr = predictBuilding({ style: P.style, type, seed: s, knobs }); const gH = pr.K.groundStorey > 0 ? pr.K.groundStorey : pr.K.storeyHeight; storeys = Math.max(1, Math.round((fp.h - pr.K.plinth - gH) / pr.K.storeyHeight) + 1); }
    /* on a hillside (building.js hillOf): the floor level at the uphill corner, and the engine's own stone base reaches down to the sloping ground on every side */
    const H = it.hill, hillAt = H ? (x, z) => { const u = (x - fp.cx) * H.c + (z - fp.cz) * H.s, v = -(x - fp.cx) * H.s + (z - fp.cz) * H.c; return fp.base + H.gAt(u, v); } : null;
    specs.push({ style: P.style, type, seed: s, footprint, front: it.front ?? 0, ground: fp.base + (H ? H.f : 0), ...(hillAt ? { groundAt: hillAt } : {}), storeys, knobs, climate: knobs.climate });
  }
  if (!ENGINE) throw new Error('createPackBuildings: the building engine is not loaded yet (await loadPackEngine())');
  const { createStreet, buildingSystem } = ENGINE;
  const street = createStreet({ THREE, TSL, buildings: specs, ...(lodNear ? { lodNear } : {}), ...(lodFar ? { lodFar } : {}) });
  /* each building's own slots: our wet and snow dials when set (one name: wet is wetness), then the proxy's attributes */
  items.forEach((it, i) => { const own = {}; if (it.P.wet != null && it.P.wet !== defaults.wet) own.wetness = it.P.wet; if (it.P.snow > 0) own.snow = it.P.snow; const a = { ...own, ...(it.proxy.attrs ?? {}) }; if (Object.keys(a).length) applyAttrs(street.buildings[i], a); });
  return { street, group: street.group, buildings: street.buildings, system: buildingSystem(THREE, TSL), setAttrs: (i, a) => applyAttrs(street.buildings[i], a) };
}

// ---------------------------------------------------------------- the page: town wear, rooms, night, snow and rain (one engine system per page, sdk/src/city/buildings/building.js buildingSystem)
/** the page knobs that were set: { wear: { dirt, damp ... }, interior: { roomDepth, roomLight, lampsOn, fill } } */
export function pageKnobsOf(P) {
  const out = { wear: {}, interior: {} }; for (const [k, v] of Object.entries(validatePack(P))) { const pg = PACK_SCHEMA[k].page; if (pg) out[pg][k] = v; } return out;
}
/** the town's age and care, from the page's Age & Wear layer (sdk/src/wear: age 0 new .. 1 ruin, care 0 kept .. 1 neglected) or by hand; the engine's wear follows it on the next frame */
const TOWN = (globalThis.__lensTownWear ??= { age: null, care: null });
export function setTownWear({ age, care } = {}) { if (age != null) TOWN.age = clamp(+age, 0, 1); if (care != null) TOWN.care = clamp(+care, 0, 1); return { ...TOWN }; }
/** once a frame (cheap: uniforms): the page's look onto the engine. look: { night, wet } (0..1), snow: the page's snow amount (city/snow.js snowNow), page: pageKnobsOf of the field */
export function applyPage(sys, { night = 0, wet = 0, snow = 0, page = null } = {}) {
  const w = { snow, wet }; if (TOWN.age != null) w.age = 0.2 + 0.7 * TOWN.age; if (TOWN.care != null) { const s = 0.6 + 0.8 * TOWN.care; w.dirt = s; w.damp = s; w.streaks = s; w.cracks = s; }
  sys.wear.set({ ...w, ...(page?.wear ?? {}) }); sys.interior.set({ night, ...(page?.interior ?? {}) });
}

// ---------------------------------------------------------------- the standard attributes of one building
const hex3 = (h) => { const n = parseInt(String(h).replace('#', ''), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
/** a proxy's attributes onto its building's own record slots (no rebuild): tint ([r, g, b], [r, g, b, amount] or '#rrggbb'; amount 0.5 unless given), wetness, snow, moss, attention, age, lod.
 *  Names are read through attrs/registry.js resolveAttr, so 'wet', 'damp', 'colourShift' or 'level' land on the same slots. Returns what the building now holds. */
export function applyAttrs(b, attrs = {}) {
  if (!b?.instance) return null; const v = {};
  for (const [name, val] of Object.entries(attrs)) {
    const c = resolveAttr(name) ?? (name === 'tintAmount' ? 'tintAmount' : null); if (val == null) continue;
    if (c === 'tint') { const t = typeof val === 'string' ? hex3(val) : val; v.tint = t.slice(0, 3); v.tintAmount = t[3] ?? attrs.tintAmount ?? 0.5; }
    else if (c === 'tintAmount') v.tintAmount = +val;
    else if (c === 'wetness' || c === 'snow' || c === 'moss' || c === 'attention' || c === 'age' || c === 'lod') v[c] = +val;
  }
  return b.instance(v);
}

/*
 * what a pack building of these params resolves to in this grey box (the same arithmetic as createPackBuildings, pure JS): the type, the storeys the engine really draws and its own knob values.
 * The Buildings stage reads it so a slider shows the building's real value (the Haussmann block's 5 storeys), not 0.
 */
export function packResolved(P, box, defaults, { seed = 3, index = 0 } = {}) {
  const pack = packOf(P.style), type = typeFor(P, box, pack), T = TYPES[type], knobs = packKnobsOf(P, defaults), s = (seed * 131 + (index + 1) * 7919) % 100003;
  const pr = predictBuilding({ style: P.style, type, seed: s, knobs }); let storeys = pr.storeys;
  if (knobs.floors > 0) storeys = knobs.floors;
  else if (P.fitHeight !== 'floors' && FITS_BOX.has(T?.massing)) { const gH = pr.K.groundStorey > 0 ? pr.K.groundStorey : pr.K.storeyHeight; storeys = Math.max(1, Math.round((box.h - pr.K.plinth - gH) / pr.K.storeyHeight) + 1); }
  return { type, storeys, K: pr.K };
}
