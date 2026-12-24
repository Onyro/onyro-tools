// district-panel.js: THE DISTRICT PANEL. A settlement or district in the Buildings playground opens on nine plain sections: Layout, Buildings, Landmark, Streets and squares, Details, Greenery, Ground, Age and wear, Night. The settlement's own knobs (the menu's form, buildings-knobs.json) and the district layer's (district-data.js, keys 'd:<key>' here) share them; essentials first, the rest under Fine tuning; the ground's shape rows only when it has its own ground. districtSections(params, settleKnobs, styles) -> { recipe: 'settlement', sections, counts } (the rows the stage panel takes: building-panel.js panelRows) districtChange(params, changes, baseLayers) -> params ('d:' keys go into the district layer of params.layers, beside the place's own layers; the rest are the settlement's own params) isDistrictKey(k), LIVE_KEYS (night and wet: set on the drawn town, no rebuild)
import { rowOf } from '../recipes/building-panel.js';
import { districtKnobs, districtOf, withDistrict, DISTRICT_KEYS } from './district-data.js';

export const DISTRICT_SECTIONS = [['layout', 'Layout'], ['buildings', 'Buildings'], ['landmark', 'Landmark'], ['streets', 'Streets and squares'], ['details', 'Details'], ['greenery', 'Greenery'], ['ground', 'Ground'], ['age', 'Age and wear'], ['night', 'Night']];
const SETTLE_SECTION = { size: 'layout', density: 'layout', growth: 'layout', spread: 'layout', layout: 'layout', lotVary: 'layout', falloff: 'layout', relaxReach: 'layout', relaxGap: 'layout', relaxTurn: 'layout', lodNear: 'layout', lodFar: 'layout',
  variants: 'buildings', hero: 'landmark', openSpace: 'streets', details: 'details', greenery: 'greenery', gardens: 'greenery', gardenCap: 'greenery', land: 'ground', age: 'age', wear: 'age' };
const D_SECTION = { poles: 'details', bikes: 'details', bollards: 'details' };
const ESSENTIAL = { layout: ['size', 'density', 'growth', 'd:spacing'], buildings: ['d:mainStyle', 'd:secondStyle', 'd:secondShare', 'd:storeys'], landmark: ['hero'], streets: ['d:surface', 'd:lamps', 'openSpace'],
  details: ['details', 'd:poles', 'd:bikes', 'd:bollards'], greenery: ['greenery', 'gardens'], ground: ['d:ground', 'd:shape', 'd:relief', 'd:facing', 'd:terrace', 'd:band'], age: ['age', 'wear'], night: ['d:night', 'd:wet'] };
const LABEL = { size: 'Size', density: 'Density', growth: 'Village to city', spread: 'Huddled to spread out', layout: 'Street plan', hero: 'Landmark', openSpace: 'Squares and parks', details: 'Walls, lamps and benches',
  greenery: 'Trees and plants', gardens: 'Gardens', land: 'Where it may stand', age: 'Age', wear: 'Wear', variants: 'House variety' };
export const LIVE_KEYS = new Set(['d:night', 'd:wet']);
export const isDistrictKey = (k) => typeof k === 'string' && k.startsWith('d:') && DISTRICT_KEYS.includes(k.slice(2));
const SKIP = new Set(['preset', 'seed']);
const own = (k, D) => (k === 'd:band' ? D.ground === 'level' || D.ground === 'own' : ['d:shape', 'd:relief', 'd:facing', 'd:terrace'].includes(k) ? D.ground === 'own' : k === 'd:secondShare' ? !!D.secondStyle && D.secondStyle !== 'none' : true);

/** the nine sections for a settlement's params (its knobs: the settlement table of buildings-knobs.json; styles: the style ids the style lists offer) */
export function districtSections(params = {}, settleKnobs = {}, styles = []) {
  const DK = districtKnobs(styles), D = districtOf(params.layers), P = { ...params }; for (const k of DISTRICT_KEYS) P['d:' + k] = D[k] ?? DK[k].default;
  const by = Object.fromEntries(DISTRICT_SECTIONS.map(([id, name]) => [id, { id, name, rows: [], more: [] }])), orphans = [];
  const put = (key, d, sid) => { if (!by[sid]) { orphans.push(key); return; } const ess = (ESSENTIAL[sid] ?? []).includes(key), row = rowOf(key, { ...d, plain: LABEL[key] ?? d.plain }, P, ess ? 'essential' : 'more'); if (row) (ess ? by[sid].rows : by[sid].more).push(row); };
  for (const [k, d] of Object.entries(settleKnobs)) { if (SKIP.has(k) || d.type === 'curve') continue; put(k, d, SETTLE_SECTION[k] ?? 'layout'); }
  for (const k of DISTRICT_KEYS) { const key = 'd:' + k; if (!own(key, D)) continue; put(key, DK[k], D_SECTION[k] ?? DK[k].section); }
  for (const s of Object.values(by)) { const order = ESSENTIAL[s.id] ?? []; s.rows.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key)); if (!s.rows.length && s.more.length) s.rows.push(...s.more.splice(0, Math.min(2, s.more.length)).map((r) => ({ ...r, tier: 'essential' }))); }
  const sections = DISTRICT_SECTIONS.map(([id]) => by[id]).filter((s) => s.rows.length + s.more.length), all = sections.flatMap((s) => [...s.rows, ...s.more]);
  return { recipe: 'settlement', sections, counts: { sections: sections.length, rows: all.length, essential: sections.reduce((n, s) => n + s.rows.length, 0), fine: sections.reduce((n, s) => n + s.more.length, 0), orphans } };
}

/** the params after a panel change: 'd:' keys into the district layer (beside the place's own layers: baseLayers when the params have none), the rest as the settlement's own */
export function districtChange(params = {}, changes = {}, baseLayers = []) {
  const out = { ...params }, D = districtOf(out.layers ?? baseLayers); let dChanged = false;
  for (const [k, v] of Object.entries(changes)) {
    if (isDistrictKey(k)) { D[k.slice(2)] = v === '' ? null : v; dChanged = true; continue; }
    if (v === '' || v == null) delete out[k]; else out[k] = v;
  }
  if (dChanged) out.layers = withDistrict(out.layers ?? baseLayers, D);
  return out;
}
