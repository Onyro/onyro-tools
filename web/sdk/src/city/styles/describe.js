// Photo -> style, the hook. A vision model looks at a street photograph and fills a small structured description (below); styleFromDescription maps it to a style, its knobs and a layout genome.
// No model is called here: this is the mapping and three hand-written descriptions of the kind a model would return. The result is a city preset object: new CityWorld({ seed, city: result.city }).
//
// The description (every key optional; lists of plain words):
//   { place: 'Athens, Greece', era: '1970s', density: 'high' | 'medium' | 'low' | 'sparse', storeys: 6 | [5, 7], roof: 'flat' | 'gable' | 'hip' | 'mansard' | 'tiled',
//     materials: ['concrete', 'plaster', 'brick', 'stone', 'wood', 'glass'], colours: ['white', 'cream', 'red', ...], features: ['balconies', 'awnings', 'shutters', 'chimneys', 'arcades', 'wires', 'signs', 'stairs', ...],
//     street: { width: 'narrow' | 'medium' | 'wide', pattern: 'grid' | 'organic' | 'radial' | 'lanes' }, vegetation: ['olive', 'cypress', ...], setting: 'hillside' | 'flat' | 'coastal' }
import { STYLES, CITY_PRESETS, LAYOUTS, schemaOf, KINDS } from './index.js';

const PLACES = [   // words that name a place -> a city preset (first match wins: the narrow places before their countries)
  [['post town', 'tsumago', 'magome', 'nakasendo', 'machiya', 'edo', 'japanese village', 'shirakawa', 'takayama'], 'japanese-post-town'], [['yorkshire', 'dales', 'swaledale', 'wensleydale', 'pennines', 'field barn', 'laithe'], 'english-village'],
  [['athens', 'greece', 'greek', 'attica'], 'athens'], [['santorini', 'mykonos', 'cyclades', 'aegean', 'greek island'], 'greek-island'], [['london', 'england', 'britain', 'british', 'uk', 'united kingdom'], 'london'],
  [['tokyo', 'japan', 'japanese', 'osaka', 'kyoto'], 'tokyo'], [['italy', 'italian', 'rome', 'tuscany', 'florence', 'naples', 'umbria'], 'italian-town'], [['rio', 'brazil', 'brazilian', 'favela', 'sao paulo'], 'favela'],
  [['paris', 'france', 'french'], 'paris'], [['new york', 'nyc', 'manhattan', 'brooklyn'], 'new-york'], [['amsterdam', 'netherlands', 'dutch', 'holland'], 'dutch-canal'], [['sweden', 'norway', 'finland', 'scandinavia', 'scandinavian', 'nordic'], 'nordic-town'],
  [['morocco', 'egypt', 'syria', 'cairo', 'damascus', 'marrakech', 'middle east', 'arab'], 'old-town'], [['suburb', 'suburban', 'usa', 'american', 'america'], 'us-suburb'], [['village', 'countryside', 'cotswolds'], 'english-village'],
];
const COLOURS = { white: 7, whitewashed: 3, cream: 3, beige: 3, 'off-white': 7, 'blue-grey': 1, black: 5, ochre: 3, yellow: 3, sand: 6, sandstone: 6, stone: 6, tan: 6, red: 0, brick: 0, brown: 5, dark: 5, grey: 1, gray: 1, concrete: 1, pink: 4, pastel: 4, green: 4, mint: 4, terracotta: 0 };
const MATERIALS = { brick: 0, concrete: 1, plaster: 3, stucco: 3, whitewash: 3, stone: 6, sandstone: 6, marble: 7, wood: 4, timber: 4 };   // glass and steel are not wall colours: a glass tower is a rule of the style, not a palette
const ROOFS = { flat: ['slab'], gable: ['gable'], pitched: ['gable'], hip: ['hip'], hipped: ['hip'], mansard: ['mansard'], tiled: ['hip', 'gable'], tile: ['hip', 'gable'] };
const FEATURE_KNOBS = { balconies: ['balconies', 1], balcony: ['balconies', 1], awnings: ['awnings', 0.9], shutters: ['shutters', 1], chimneys: ['chimneys', 1.4], chimney: ['chimneys', 1.4], arcades: ['arcades', 0.7], arcade: ['arcades', 0.7], wires: ['wires', 1], signs: ['signs', 1], stairs: ['stairs', 0.9],
  hedges: ['hedges', 0.95], hedge: ['hedges', 0.95], pilotis: ['pilotis', 0.7], oriels: ['oriels', 0.7], 'bay windows': ['bay', 0.95], bays: ['bay', 0.95], railings: ['railings', 1], domes: ['domes', 2], 'fire escapes': ['fireEscapes', 1], 'water tanks': ['tanks', 0.9], stoa: ['pilotis', 0.85], 'continuous balconies': ['awnings', 0.8], 'potted plants': ['plants', 0.6], plants: ['plants', 0.6], 'air conditioners': ['ac', 0.8], 'solar heaters': ['solar', 1.4], 'fabric awnings': ['awnings', 0.9], garages: ['garages', 1], porches: ['porches', 0.9], fences: ['fences', 0.7] };
const words = (d) => { const out = []; const walk = (v) => { if (typeof v === 'string') out.push(v.toLowerCase()); else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.values(v).forEach(walk); }; walk(d); return out; };
const has = (ws, w) => ws.some((x) => x === w || x.includes(w));
const mean = (a) => (Array.isArray(a) ? (a[0] + a[1]) / 2 : a);

/** Map a structured description to { style, preset (a city preset name or null), city (a preset object for CityWorld), styleParams, classes, layout, why[] }. */
export function styleFromDescription(desc = {}) {
  const ws = words(desc), why = [];
  // 1. which style: a named place first, else the style whose tags match the words best
  let city = null; for (const [keys, id] of PLACES) if (keys.some((k) => has(ws, k))) { city = id; why.push(`place words point to ${id}`); break; }
  const score = {}; for (const [id, s] of Object.entries(STYLES)) { let sc = 0; for (const t of s.tags ?? []) if (ws.includes(t) || ws.some((w) => w.includes(t) && t.length > 4)) sc += 2; if (city && CITY_PRESETS[city].districts.regions.some((r) => r.style === id)) sc += 3; score[id] = sc; }
  const best = Object.entries(score).sort((a, b) => b[1] - a[1])[0]; let style = best[1] > 0 ? best[0] : 'london-terrace'; if (best[1] === 0) why.push('nothing matched: the default style');
  if (!city) { city = Object.keys(CITY_PRESETS).find((k) => CITY_PRESETS[k].districts.regions.length === 1 && CITY_PRESETS[k].districts.regions[0].style === style) ?? null; }
  // a place with several styles (Tokyo, London): the style comes from the density words
  if (city && CITY_PRESETS[city].districts.regions.length > 1) { const dens = desc.density ?? 'medium', order = CITY_PRESETS[city].districts.regions.map((r) => r.style), pick = dens === 'high' ? 0 : dens === 'medium' ? Math.min(1, order.length - 1) : order.length - 1; if (score[order[pick]] >= score[style] - 2) style = order[pick]; }
  const S = STYLES[style], knobs = {}, classes = {}, sch = schemaOf(style);
  // 2. knobs: storeys, density, features, vegetation
  const cls = S.classes.mid ?? Object.values(S.classes)[0], base = mean(cls.floors);
  if (desc.storeys !== undefined) { const h = mean(desc.storeys) / Math.max(1, base); knobs.height = +Math.min(2.2, Math.max(0.5, h)).toFixed(2); why.push(`storeys ${mean(desc.storeys)} -> height ${knobs.height}`); }
  const dens = { high: 0.85, medium: 1, low: 1.35, sparse: 1.7 }[desc.density]; if (dens) { knobs.lot = dens; why.push(`density ${desc.density} -> lots x${dens}`); }
  for (const f of desc.features ?? []) { const k = FEATURE_KNOBS[String(f).toLowerCase()]; if (k && sch[k[0]]) { knobs[k[0]] = k[1]; why.push(`feature ${f} -> ${k[0]}`); } }
  if (ws.some((w) => ['olive', 'cypress', 'trees', 'tree', 'garden', 'lawn', 'hedge', 'pine'].includes(w))) { knobs.green = 1.5; why.push('vegetation words -> more green'); }
  // 3. materials and colours -> the facade palette of the class (the shader has 8 palettes)
  const pal = []; for (const w of [...(desc.colours ?? []), ...(desc.materials ?? [])]) { const p = COLOURS[String(w).toLowerCase()] ?? MATERIALS[String(w).toLowerCase()]; if (p !== undefined && !pal.includes(p)) pal.push(p); }
  if (pal.length) { for (const k of KINDS) if (S.classes[k]) classes[k] = { palette: pal.flatMap((p) => [p, p]) }; why.push(`palette ${pal.join(',')}`); }
  if (desc.roof && ROOFS[String(desc.roof).toLowerCase()]) { for (const k of KINDS) if (S.classes[k]) (classes[k] ??= {}).roof = ROOFS[String(desc.roof).toLowerCase()]; why.push(`roof ${desc.roof}`); }
  // 4. the layout genome: the style's, bent by the street words and the setting
  const g0 = typeof S.layout === 'string' ? LAYOUTS[S.layout] : S.layout, layout = JSON.parse(JSON.stringify(g0 ?? {})); layout.blocks ??= {}; layout.field ??= {};
  const w = { narrow: 0.7, medium: 1, wide: 1.3 }[desc.street?.width]; if (w && layout.blocks.streets) { layout.blocks.streets = layout.blocks.streets.map((v) => +(v * w).toFixed(1)); why.push(`streets ${desc.street.width}`); }
  const pat = desc.street?.pattern; if (pat === 'grid') layout.field = { kind: 'grid', angle: layout.field.angle ?? 0.2, snap: 0.5 }; if (pat === 'radial') layout.field = { kind: 'radial', hub: 760, snap: 0.55 }; if (pat === 'organic') layout.field = { kind: 'warp', warp: 1.3, snap: 0.5, tilt: 0.3 };
  if (pat === 'lanes') { layout.blocks.streets = [14, 5, 3.2]; layout.blocks.maxDepth = 5; }
  if (pat) why.push(`street pattern ${pat}`);
  if (desc.setting === 'hillside') { layout.field.slope = 0.8; why.push('hillside: streets follow the contours'); }
  const out = { style, preset: city, styleParams: knobs, classes, layout, why };
  out.city = { id: 'described', name: desc.place ?? S.name, note: `from a description (${style})`, layout, ...(city ? { zones: CITY_PRESETS[city].zones, furniture: CITY_PRESETS[city].furniture } : {}), districts: { scale: 900, blend: 0.1, regions: [{ style, d: [-99, 99] }] }, styleParams: { [style]: knobs }, classes };
  return out;
}

/** Three descriptions of the kind a vision model returns (hand-written, for tests and the demo). */
export const EXAMPLE_DESCRIPTIONS = [
  { name: 'Athens, apartment avenue', place: 'Athens, Greece', era: '1970s', density: 'high', storeys: [6, 8], roof: 'flat', materials: ['concrete', 'plaster'], colours: ['beige', 'off-white', 'grey'], features: ['continuous balconies', 'fabric awnings', 'stoa', 'air conditioners', 'potted plants', 'solar heaters', 'wires'], street: { width: 'wide', pattern: 'grid' }, vegetation: ['loquat', 'bitter orange', 'cypress'], setting: 'flat' },
  { name: 'Tokyo, back street', place: 'Tokyo, Japan', era: '1990s', density: 'high', storeys: [3, 6], roof: 'flat', materials: ['concrete', 'plaster'], colours: ['grey', 'white'], features: ['signs', 'wires', 'air conditioners', 'balconies'], street: { width: 'narrow', pattern: 'lanes' }, vegetation: ['potted plants'], setting: 'flat' },
  { name: 'Hill town in Tuscany', place: 'Tuscany, Italy', era: 'medieval', density: 'medium', storeys: [2, 4], roof: 'tiled', materials: ['stone', 'plaster'], colours: ['ochre', 'cream', 'sand'], features: ['shutters', 'arcades', 'chimneys'], street: { width: 'narrow', pattern: 'organic' }, vegetation: ['cypress', 'olive'], setting: 'hillside' },
];
