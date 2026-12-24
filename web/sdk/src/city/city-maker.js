// city-maker.js: THE CITY MAKER'S DATA. A city preset is plain data, built on the settlement engine (sdk/src/city/settlement.js, C12: nothing is laid out twice): which building styles and types it uses with their shares, how big it is (a radius in km), its SHAPE (round, a soft blob, oblong along a river or coast, a star along roads, or drawn), its DISTRICTS (zones, each its own mix and height range: city centre, suburbs, industrial, old town, Chinatown...), the street pattern, a landmark and a seed. CITY_FORMAT CITY_LAYOUTS CITY_SHAPES CITY_BASES CITY_DEFAULTS DISTRICT_TEMPLATES DISTRICT_COLOURS memberChoices() -> [{ style, label, region, types }] every building style the engine has (the tiles' options) cityPresetOf(input) -> a clean city preset (clamped, unknown members dropped, shares kept as weights); throws when no member is left members [{ style, type, weight, district? }], districts [{ id, label, from, to, sector?, levels, colour }] (from/to: 0 centre.. { preset (base), radius, density, growth, layout, hero, greenery, details, layers, city } cityFromParams(params) -> the city preset again (params.city) cityFromGenome(genome, city) -> the city with its density, floors and street pattern measured from a real city's OSM genome (data/osm/processed, ODbL) planCity(city, o) -> Promise<plan> the settlement engine's plan (o: { heightAt, land, space } as planSettlement); a shape that is not round goes in as a mask area, districts as o.districtAt tallyCity(plan) -> { total, byMember: { '[district:]style/type': n }, byDistrict: { id: n }, hero } the buildings of a plan by member (the hero is counted apart) shareGap(city, tally) the worst gap to the weights planOutline(plan) -> the plan as drawing data for a 2D preview: { streets, plots (with district), hero, squares, parks, bounds }
import { SETTLEMENT_PRESETS, SETTLEMENT_SCHEMA, HEROES, LAYOUTS, planSettlement, growthKind } from './settlement.js';
import { noise2e as noise2eS } from '../attrs/noise.js';

export const CITY_FORMAT = 'city-preset/1';
/** the street patterns the maker offers: the engine's own layouts, named for a map (the engine's 'district' plan belongs to the 41 district towns, not here) */
export const CITY_LAYOUTS = [['grid', 'Street grid'], ['organic', 'Organic old town'], ['crossroads', 'Crossroads'], ['cluster', 'Village green'], ['street', 'One main street'], ['terraces', 'Hillside terraces']];
/** the outlines: round, a soft noise blob, oblong (along a river or a coast), a star (arms along the roads), drawn (points in a unit square) */
export const CITY_SHAPES = [['disc', 'Round'], ['blob', 'Soft blob'], ['oblong', 'Along a river or coast'], ['star', 'Star along roads'], ['drawn', 'Drawn']];
/** the character: a settlement preset whose street surfaces, lamps, details and planting the city takes (its buildings are replaced by the city's members) */
export const CITY_BASES = SETTLEMENT_PRESETS.map((p) => ({ id: p.id, name: p.name, region: p.region, swatch: p.swatch }));
export const CITY_DEFAULTS = { name: 'My city', base: 'settlement-market-town', layout: 'grid', radiusKm: 0.4, density: 24, levels: [2, 5], hero: 'auto', seed: 1, greenery: 1, details: 1, lotVary: 0.6, falloff: 0.65, gardens: 1, openSpace: 1, variants: 6 };
export const SHAPE_DEFAULTS = { kind: 'disc', seed: 1, stretch: 2, angle: 0, lobes: 5, points: [] };
export const DISTRICT_COLOURS = ['#e0a458', '#8ee0cf', '#d46a6a', '#8aa9e6', '#c9a0dc', '#b7d36a', '#e6d27a', '#7fc8e8', '#e68fb0', '#a0a0a0'];
/** the district templates: where it sits by default (from/to as a share of the way out, sector as a share of the turn), its floors, and its mix [style, type, weight]; every style and type is one the engine has (city-maker-test checks) */
export const DISTRICT_TEMPLATES = {
  centre: { label: 'City centre', about: 'Towers and offices, tall and dense', from: 0, to: 0.32, levels: [8, 40], members: [['corporate', 'glasstower', 3], ['corporate', 'penciltower', 1], ['corporate', 'diagridtower', 1], ['office', 'apartment', 3], ['office', 'civic', 1]] },
  suburb: { label: 'Suburbs', about: 'Houses with gardens, low', from: 0.55, to: 1, levels: [1, 2], members: [['villa', 'house', 4], ['newengland', 'house', 3], ['english', 'house', 2], ['japan-modern', 'house', 1]] },
  industrial: { label: 'Industrial', about: 'Warehouses, hangars and container yards, big blocks', from: 0.78, to: 1, levels: [1, 3], members: [['brutalist', 'warehouse', 4], ['dutch', 'warehouse', 2], ['frontier', 'containers', 1], ['frontier', 'hangar', 0.8]] },
  oldtown: { label: 'Old town', about: 'Timber and stone, narrow and low', from: 0.15, to: 0.5, levels: [2, 4], members: [['medieval', 'house', 4], ['fachwerk', 'terrace', 3], ['fachwerk', 'shop', 1.5], ['gothic', 'church', 0.3]] },
  chinatown: { label: 'Chinatown', about: 'A quarter of shops, courtyard houses and gates', from: 0.2, to: 0.7, sector: [0.08, 0.22], levels: [2, 4], members: [['chinese', 'shop', 3], ['chinese', 'house', 3], ['hongkong', 'apartment', 1.5], ['chinese', 'gate', 0.15]] },
  market: { label: 'Market district', about: 'Shops, terraces and a market hall', from: 0.2, to: 0.45, sector: [0.55, 0.7], levels: [2, 3], members: [['english', 'shop', 4], ['dutch', 'shop', 2], ['georgian', 'terrace', 2], ['medieval', 'markethall', 0.4]] },
  towers: { label: 'Residential towers', about: 'Apartment slabs and towers', from: 0.35, to: 0.7, levels: [10, 28], members: [['panel', 'apartment', 4], ['hongkong', 'hkestate', 1.5], ['japan-modern', 'apartment', 2], ['brutalist', 'apartment', 1]] },
  waterfront: { label: 'Waterfront', about: 'Warehouses and gabled terraces by the water', from: 0.75, to: 1, sector: [0.3, 0.5], levels: [2, 4], members: [['dutch', 'warehouse', 3], ['dutch', 'terrace', 3], ['venetian', 'house', 1], ['dutch', 'shop', 1]] },
};
/** the lot scale of each district template (1 = the building's own footprint plus the city's fall-off; an old town packs small lots, suburbs and industry spread big ones) */
export const LOT_SCALE = { centre: 0.85, suburb: 1.5, industrial: 1.8, oldtown: 0.75, chinatown: 0.8, market: 0.85, towers: 1.1, waterfront: 1.05 };
/** the engine's lotAt hook: the district's lot scale at a point (null with no districts) */
export function lotAtOf(city) { const at = districtAtOf(city); if (!at) return null; return (x, z) => { const id = at(x, z), d = city.districts.find((q) => q.id === id); return d?.lot ?? LOT_SCALE[String(id).replace(/-\d+$/, '')] ?? 1; }; }
/** the types that stand in a street (what the height range applies to); a church or a barn keeps its own height */
const FLOORED = ['house', 'terrace', 'shop', 'apartment', 'civic', 'warehouse'];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const num = (v, d) => (Number.isFinite(+v) && v !== null && v !== '' ? +v : d);
const r3 = (v) => Math.round(v * 1000) / 1000;
const slug = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24);
const TAU = Math.PI * 2;

let PK = null;
const packs = async () => (PK ??= (async () => { await import('./styles/packs/index.js'); const S = await import('./buildings/building-styles.js'); return S; })());
/** every building style with the types it can build (the Library's building styles); async because the packs register on import */
export async function memberChoices() { const S = await packs(); return S.listStyles().map((s) => ({ style: s.id, label: s.label, region: s.region, era: s.era, types: s.types })); }

/** the key of a member in the shares and the tally: 'style/type[/zone]', with 'district:' in front when the city has districts */
export const keyOf = (m) => (m.district ? m.district + ':' : '') + m.style + '/' + m.type + (m.zone ? '/' + m.zone : '');

const cleanShape = (s = {}) => {
  const d = SHAPE_DEFAULTS, kind = CITY_SHAPES.some((x) => x[0] === s.kind) ? s.kind : 'disc';
  const pts = Array.isArray(s.points) ? s.points.map((p) => [r3(clamp(num(p?.[0], 0), -1, 1)), r3(clamp(num(p?.[1], 0), -1, 1))]).slice(0, 64) : [];
  return { kind: kind === 'drawn' && pts.length < 3 ? 'disc' : kind, seed: clamp(Math.round(num(s.seed, d.seed)), 1, 9999), stretch: r3(clamp(num(s.stretch, d.stretch), 1, 4)), angle: r3(clamp(num(s.angle, d.angle), 0, 180)), lobes: clamp(Math.round(num(s.lobes, d.lobes)), 3, 12), points: kind === 'drawn' && pts.length >= 3 ? pts : [] };
};
const cleanDistrict = (x, i, d0) => {
  const from = r3(clamp(num(x.from, 0), 0, 0.98)); let to = r3(clamp(num(x.to, 1), 0.02, 1)); if (to <= from) to = r3(Math.min(1, from + 0.1));
  const sec = Array.isArray(x.sector) && x.sector.length === 2 ? [r3(clamp(num(x.sector[0], 0), 0, 1)), r3(clamp(num(x.sector[1], 0), 0, 1.999))] : null;
  let lo = clamp(Math.round(num(x.levels?.[0], d0.levels[0])), 1, 80), hi = clamp(Math.round(num(x.levels?.[1], d0.levels[1])), 1, 80); if (hi < lo) [lo, hi] = [hi, lo];
  return { id: slug(x.id) || 'zone-' + (i + 1), label: String(x.label ?? x.id ?? 'District').slice(0, 40), from, to, ...(sec ? { sector: sec } : {}), levels: [lo, hi], colour: clamp(Math.round(num(x.colour, i)), 0, DISTRICT_COLOURS.length - 1) };
};

/** a clean city preset. members: [{ style, type, weight, zone?, district? }] (weight any positive number: shares are weight / sum, inside a district when the city has districts). Pass `known` (from memberChoices) to drop a style or type the engine lacks. */
export function cityPresetOf(input = {}, known = null) {
  const d = CITY_DEFAULTS, base = SETTLEMENT_PRESETS.find((p) => p.id === (input.base ?? d.base)) ? (input.base ?? d.base) : d.base;
  const layout = CITY_LAYOUTS.some((l) => l[0] === input.layout) ? input.layout : d.layout;
  let districts = Array.isArray(input.districts) ? input.districts.map((x, i) => cleanDistrict(x ?? {}, i, d)) : [];
  const seen = new Set(); districts = districts.filter((x) => (seen.has(x.id) ? false : seen.add(x.id)));
  const ok = (m) => m && m.style && m.type && (!known || known.some((k) => k.style === m.style && k.types.includes(m.type)));
  const members = (input.members ?? []).filter(ok).map((m) => ({ style: String(m.style), type: String(m.type), weight: r3(clamp(num(m.weight, 1), 0.01, 1000)), ...(m.zone === 'core' || m.zone === 'edge' ? { zone: m.zone } : {}), ...(districts.length ? { district: districts.some((x) => x.id === m.district) ? m.district : districts[0].id } : {}) }));
  if (!members.length) throw new Error('a city needs at least one building style and type');
  if (districts.length) districts = districts.filter((x) => members.some((m) => m.district === x.id));
  const merged = new Map(); for (const m of members) { const k = keyOf(m); const o = merged.get(k); if (o) o.weight = r3(o.weight + m.weight); else merged.set(k, { ...m }); }
  let lo = clamp(Math.round(num(input.levels?.[0], d.levels[0])), 1, 80), hi = clamp(Math.round(num(input.levels?.[1], d.levels[1])), 1, 80); if (hi < lo) [lo, hi] = [hi, lo];
  const density = clamp(num(input.density, d.density), SETTLEMENT_SCHEMA.density.min, SETTLEMENT_SCHEMA.density.max), radiusKm = clamp(num(input.radiusKm, d.radiusKm), 0.03, 3);
  const hiAll = districts.length ? Math.max(...districts.map((x) => x.levels[1])) : hi;
  const growth = input.growth == null ? r3(clamp(0.5 * density / 60 + 0.5 * (Math.min(hiAll, 10) - 1) / 9, 0, 1)) : r3(clamp(num(input.growth, 0.5), 0, 1));
  const hero = input.hero === 'none' || input.hero === 'auto' || HEROES[input.hero] ? input.hero : d.hero;
  return { format: CITY_FORMAT, name: String(input.name ?? d.name).trim().slice(0, 60) || d.name, base, layout, radiusKm: r3(radiusKm), density: r3(density), levels: [lo, hi], growth, hero, seed: clamp(Math.round(num(input.seed, d.seed)), 1, 9999),
    lotVary: r3(clamp(num(input.lotVary, d.lotVary), 0, 1)), falloff: r3(clamp(num(input.falloff, d.falloff), 0, 1)), gardens: r3(clamp(num(input.gardens, d.gardens), 0, 1)), openSpace: r3(clamp(num(input.openSpace, d.openSpace), 0, 1)), variants: clamp(Math.round(num(input.variants, d.variants)), 1, 24), greenery: r3(clamp(num(input.greenery, d.greenery), 0, 2)), details: r3(clamp(num(input.details, d.details), 0, 2)), shape: cleanShape(input.shape), ...(districts.length ? { districts } : {}), members: [...merged.values()] };
}
/** a district made from a template: { district, members } (its members carry the district's id); `over` changes id, label, from, to, sector, levels or colour */
export function districtFrom(templateId, over = {}) {
  const T = DISTRICT_TEMPLATES[templateId]; if (!T) throw new Error('no district template ' + templateId);
  const id = slug(over.id ?? templateId), sector = over.sector ?? T.sector;
  return { district: { id, label: over.label ?? T.label, from: over.from ?? T.from, to: over.to ?? T.to, ...(sector ? { sector } : {}), levels: over.levels ?? T.levels, colour: over.colour ?? 0 }, members: T.members.map(([style, type, weight]) => ({ style, type, weight, district: id })) };
}
/** the share of each member (0..1), by key; inside its district when the city has districts */
export const sharesOf = (city) => {
  const tot = {}; for (const m of city.members) tot[m.district ?? ''] = (tot[m.district ?? ''] ?? 0) + m.weight;
  return Object.fromEntries(city.members.map((m) => [keyOf(m), m.weight / (tot[m.district ?? ''] || 1)]));
};

/* ---- the shape ---- */
const hash = (a, b, s) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(s | 0, 2147483647)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const vnoise = (x, z, s) => noise2eS(x, z, hash, s);
const rayHit = (pts, th) => { const dx = Math.cos(th), dz = Math.sin(th); let best = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length], ex = q[0] - p[0], ez = q[1] - p[1], den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue; const t = (p[0] * ez - p[1] * ex) / den, u = (p[0] * dz - p[1] * dx) / den; if (t > 0 && u >= 0 && u <= 1) best = Math.max(best, t); } return best; };
const inPoly = (pts, x, z) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
/** the shape in metres: rho(theta) the reach from the middle as a share of the radius (at most 1, so it fits the disc the engine plans in), inside(x, z), and the outline polygon */
export function outlineOf(city) {
  const R = city.radiusKm * 1000, S = city.shape ?? SHAPE_DEFAULTS, N = 128, tab = new Float64Array(N);
  const f = (th) => {
    if (S.kind === 'blob') { let r = 1; for (let k = 2; k <= 5; k++) r += (hash(k, 1, S.seed) - 0.5) * 0.9 / k * Math.cos(k * th + hash(k, 2, S.seed) * TAU); return r; }
    if (S.kind === 'oblong') { const a = S.angle / 180 * Math.PI, ph = th - a, b = 1 / S.stretch; let r = 1 / Math.sqrt(Math.cos(ph) ** 2 + (Math.sin(ph) / b) ** 2); for (let k = 3; k <= 4; k++) r *= 1 + (hash(k, 3, S.seed) - 0.5) * 0.18 * Math.cos(k * th + hash(k, 4, S.seed) * TAU); return r; }
    if (S.kind === 'star') { const ph = hash(7, 7, S.seed) * TAU, c = 0.5 + 0.5 * Math.cos(S.lobes * th + ph); return 0.42 + 0.58 * Math.pow(c, 1.4) * (0.85 + 0.3 * hash(Math.round((th + ph / S.lobes) / (TAU / S.lobes)), 9, S.seed)); }
    if (S.kind === 'drawn') return rayHit(S.points, th);
    return 1;
  };
  let mx = 1e-6; for (let i = 0; i < N; i++) { tab[i] = f(i / N * TAU); mx = Math.max(mx, tab[i]); } for (let i = 0; i < N; i++) tab[i] /= mx;
  const rho = (th) => { const t = (((th % TAU) + TAU) % TAU) / TAU * N, i = Math.floor(t), fr = t - i; return tab[i % N] * (1 - fr) + tab[(i + 1) % N] * fr; };
  const polygon = Array.from({ length: N }, (_, i) => [Math.cos(i / N * TAU) * tab[i] * R, Math.sin(i / N * TAU) * tab[i] * R]);
  const scaled = S.kind === 'drawn' ? S.points.map((p) => [p[0] * R / mx, p[1] * R / mx]) : null;
  const inside = S.kind === 'disc' || !S.kind ? (x, z) => Math.hypot(x, z) <= R : S.kind === 'drawn' ? (x, z) => inPoly(scaled, x, z) : (x, z) => Math.hypot(x, z) <= rho(Math.atan2(z, x)) * R;
  return { R, rho, inside, polygon };
}
/** the city's area in square kilometres: the disc of its radius, or the shape's share of it */
export const areaKm2 = (city) => { if (!city.shape || city.shape.kind === 'disc') return Math.PI * city.radiusKm * city.radiusKm; const P = outlineOf(city).polygon; let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a) / 2 / 1e6; };
/** about how many buildings the density and the area ask for (the engine trims it to the ground that fits) */
export const askedBuildings = (city) => Math.max(1, Math.round(city.density * areaKm2(city) * 100));
/** the district at a point: how far out it is (0 middle .. 1 the edge of the shape, warped by a slow noise so the borders wander), and the way round it is, against each district's range; the districts are painted in list order, so a later one wins where two overlap */
export function districtAtOf(city) {
  const ds = city.districts; if (!ds?.length) return null;
  const O = outlineOf(city), s = city.seed * 31 + 7, order = [...ds].reverse();
  return (x, z) => {
    const th = Math.atan2(z, x), u = Math.hypot(x, z) / Math.max(1, O.rho(th) * O.R) + (vnoise(x / 70, z / 70, s) - 0.5) * 0.16, a = ((th / TAU + (vnoise(x / 90, z / 90, s + 5) - 0.5) * 0.06) % 1 + 1) % 1;
    for (const d of order) { if (u < d.from || u >= d.to) continue; if (d.sector) { const [a0, a1] = d.sector; if (!(a1 <= 1 ? a >= a0 && a < a1 : a >= a0 || a < a1 - 1)) continue; } return d.id; }
    return ds.reduce((best, d) => (Math.abs((d.from + d.to) / 2 - u) < Math.abs((best.from + best.to) / 2 - u) ? d : best), ds[0]).id;
  };
}

/** the engine's buildings layer from the members: ratio = weight, the height range on the types that stand in a street (the district's own range when it has one) */
export function layersOf(city) {
  const base = SETTLEMENT_PRESETS.find((p) => p.id === city.base), rest = (base?.layers ?? []).filter((l) => l.role !== 'buildings');
  const lv = (m) => (city.districts?.find((x) => x.id === m.district)?.levels ?? city.levels);
  const mix = city.members.map((m) => ({ style: m.style, type: m.type, ratio: m.weight, ...(m.zone ? { zone: m.zone } : {}), ...(m.district ? { district: m.district } : {}), ...(FLOORED.includes(m.type) ? { levels: [lv(m)[0], lv(m)[1]] } : {}) }));
  return [{ role: 'buildings', mix }, ...rest];
}
export function cityToParams(city) {
  return { preset: city.base, radius: Math.round(city.radiusKm * 1000), density: city.density, growth: city.growth, layout: city.layout, hero: city.hero, greenery: city.greenery, details: city.details, lotVary: city.lotVary, falloff: city.falloff, gardens: city.gardens, openSpace: city.openSpace, variants: city.variants, seed: city.seed, layers: layersOf(city), city: JSON.parse(JSON.stringify(city)) };
}
export const cityFromParams = (params) => (params?.city ? cityPresetOf(params.city) : null);
/* a real city's measured habits as the city's own: buildings per hectare, the street pattern (a grid when its streets keep a few directions) and the floors from its low to its core zone */
export function cityFromGenome(g, city) {
  const m = g?.measured ?? {}, per = m.density?.buildingsPerKm2, order = m.orientation?.order, fl = (z) => g?.classes?.[z]?.floors;
  const lo = fl('low')?.[0] ?? city.levels[0], hi = fl('core')?.[1] ?? city.levels[1];
  return cityPresetOf({ ...city, ...(per ? { density: clamp(per / 100, SETTLEMENT_SCHEMA.density.min, SETTLEMENT_SCHEMA.density.max), growth: undefined } : {}), ...(order != null ? { layout: order > 0.35 ? 'grid' : 'organic' } : {}), levels: [lo, hi] });
}

/** the settlement engine's plan of the city. o: { heightAt, land, space, area } as planSettlement takes them */
export async function planCity(city, o = {}) {
  const P = cityToParams(city), O = outlineOf(city), round = !city.shape || city.shape.kind === 'disc';
  return planSettlement({ ...o, preset: P.preset, layers: P.layers, seed: city.seed, ...(round ? {} : { area: { kind: 'mask', at: (x, z) => (O.inside(x, z) ? 1 : 0), bounds: { cx: 0, cz: 0, r: O.R } } }), ...(city.districts?.length ? { districtAt: districtAtOf(city), lotAt: lotAtOf(city) } : {}),
    knobs: { size: P.radius, density: P.density, growth: P.growth, layout: P.layout, hero: P.hero, greenery: P.greenery, details: P.details, lotVary: P.lotVary, falloff: P.falloff, gardens: P.gardens, openSpace: P.openSpace, variants: P.variants, seed: city.seed, ...(o.knobs ?? {}) } });
}
/** the plan's buildings counted by member and by district */
export function tallyCity(plan) {
  const byMember = {}, byDistrict = {}; let total = 0, hero = null;
  for (const f of plan.footprints ?? []) { if (f.hero) { hero = f.type; continue; } if (!f.plot || !f.style || !f.type) continue; const k = keyOf(f); byMember[k] = (byMember[k] ?? 0) + 1; if (f.district) byDistrict[f.district] = (byDistrict[f.district] ?? 0) + 1; total++; }
  return { total, byMember, byDistrict, hero, kind: growthKind(plan.knobs?.growth ?? 0.5) };
}
/** the worst gap (0..1) between a plan's member shares and the city's weights, each inside its own district's total; the rounding of one building is ignored (a district of nine buildings cannot show a share finer than a ninth) */
export function shareGap(city, tally) {
  const sh = sharesOf(city); let worst = 0;
  for (const k of Object.keys(sh)) { const d = k.includes(':') ? k.split(':')[0] : null, tot = d ? (tally.byDistrict[d] ?? 0) : tally.total; if (!tot) { worst = Math.max(worst, sh[k]); continue; } worst = Math.max(worst, Math.max(0, Math.abs((tally.byMember[k] ?? 0) - sh[k] * tot) - 1) / tot); }
  return worst;
}
/** the plan as a flat drawing: streets as polylines with a width, plots as polygons tagged with their member key and district, the hero and the squares, all in the plan's metres, with the square bounds */
export function planOutline(plan) {
  const plots = (plan.footprints ?? []).filter((f) => f.polygon && !f.hero && f.plot).map((f) => ({ polygon: f.polygon, key: keyOf(f), levels: f.levels ?? null, district: f.district ?? null }));
  const hero = (plan.footprints ?? []).find((f) => f.hero)?.polygon ?? null;
  const streets = (plan.streets ?? []).map((s) => ({ line: s.line, width: s.width, kind: s.kind }));
  const a = plan.area ?? {}, cx = a.cx ?? a.bounds?.cx ?? 0, cz = a.cz ?? a.bounds?.cz ?? 0, r = a.r ?? a.bounds?.r ?? plan.knobs?.size ?? 100;
  return { streets, plots, hero, squares: plan.squares ?? [], parks: plan.parks ?? [], bounds: { cx, cz, r } };
}
export { LAYOUTS };
/** the city to draw as a preview: a big area asks thousands of buildings and the plan takes seconds, so the preview plans the middle of it at the same density (the first `max` buildings' worth of ground).
 *  A city with districts or a shape keeps its whole outline: the preview thins the density instead of cutting the radius. */
export function previewOf(city, max = 1800) {
  const asked = askedBuildings(city); if (asked <= max) return { city, shown: 1, asked };
  if (city.districts?.length || (city.shape && city.shape.kind !== 'disc')) return { city: { ...city, density: r3(Math.max(SETTLEMENT_SCHEMA.density.min, city.density * max / asked)) }, shown: 1, asked, thinned: true };
  const k = Math.sqrt(max / asked); return { city: { ...city, radiusKm: r3(Math.max(0.03, city.radiusKm * k)) }, shown: k, asked };
}
