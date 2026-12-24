// district-data.js: A DISTRICT'S OWN CHOICES AS DATA. Every settlement (the 41 district towns among them, settlement.js DISTRICT_SETTLEMENTS) may carry one data layer in its params.layers, { role: 'district',...values }, beside its buildings, details and greenery layers. It holds only what differs from the place's own look, so a settlement with none plans exactly as before: buildings mainStyle, secondStyle, secondShare (the style mix), storeys (a height multiplier on every building's storeys) layout spacing (a district's own plan pulled apart: footprints and streets move out from the middle, their shapes kept) streets surface, lamps, poles, bikes, bollards (the street style) ground ground ('follow': the land as it is; 'level': its footprint flattened; 'own': its own ground), shape (auto: the district's own; flat, slope, hill, cliff, shore), relief, facing, terrace (step height, 0: smooth), band (the edge that fades into the land round it); sdk/src/city/settle-ground.js turns them into the land kit's own stamp night night, wet (the town engine's evening and rain: lit windows, shop glow, lamp pools, wet paving) Pure JS (no three.js); DISTRICT_KEYS, districtKnobs(styles) the knobs (the menu's form: type, default, min, max, step, options, desc, plain, section) districtOf(layers) -> values | {} withDistrict(layers, values) -> layers (defaults dropped) applyDistrictSpec(spec, D, seed) -> spec a district plan's own spec with the choices on it (style mix, spacing, storeys, street style) restyleMembers(members, D, seed, getStyle) a settlement's building members restyled by the same choices streetStyleOf(base, D) -> streetStyle
export const SURFACES = ['own', 'setts', 'flagstones', 'cycladic', 'asphalt', 'slabs', 'earth', 'gravel'];
export const LAMPS = ['own', 'bracket', 'pole', 'none'];
export const SWITCH = ['own', 'on', 'off'];
export const GROUND_MODES = ['follow', 'level', 'own'];
export const GROUND_SHAPES = ['auto', 'flat', 'slope', 'hill', 'cliff', 'shore'];
const KINDS = ['lane', 'alley', 'residential', 'high', 'main', 'boulevard'];

/** the knobs (the menu's form); styles: the building style ids the style lists offer ([] in a test: 'own' only) */
export function districtKnobs(styles = []) {
  const st = ['own', ...styles.filter((s) => s !== 'own')], st2 = ['none', ...styles.filter((s) => s !== 'none')];
  return {
    spacing: { type: 'number', default: 1, min: 1, max: 1.6, step: 0.01, section: 'layout', plain: 'Spacing', desc: 'a district’s own plan pulled apart: buildings and streets move out from the middle, their shapes kept (1: as drawn)' },
    mainStyle: { type: 'enum', default: 'own', options: st, section: 'buildings', plain: 'Main style', desc: 'the style most buildings are built in (own: the place’s own mix)' },
    secondStyle: { type: 'enum', default: 'none', options: st2, section: 'buildings', plain: 'Second style', desc: 'a second style mixed in' },
    secondShare: { type: 'number', default: 0.25, min: 0, max: 0.9, step: 0.01, section: 'buildings', plain: 'Second style share', desc: 'how many buildings take the second style' },
    storeys: { type: 'number', default: 1, min: 0.5, max: 2.5, step: 0.05, section: 'buildings', plain: 'Height', desc: 'every building’s storeys times this (walls and gates stay as they are)' },
    surface: { type: 'enum', default: 'own', options: SURFACES, section: 'streets', plain: 'Paving', desc: 'what the streets and lanes are paved with (stairs keep theirs)' },
    lamps: { type: 'enum', default: 'own', options: LAMPS, section: 'streets', plain: 'Street lamps', desc: 'lamps on brackets on the walls, on poles, or none' },
    poles: { type: 'enum', default: 'own', options: SWITCH, section: 'streets', plain: 'Poles and wires', desc: 'utility poles and the wires between them' },
    bikes: { type: 'enum', default: 'own', options: SWITCH, section: 'streets', plain: 'Bicycles', desc: 'bicycles parked along the streets' },
    bollards: { type: 'enum', default: 'own', options: SWITCH, section: 'streets', plain: 'Bollards', desc: 'bollards along the high street' },
    ground: { type: 'enum', default: 'follow', options: GROUND_MODES, section: 'ground', plain: 'Ground', desc: 'follow: the land where it is placed, as it is; level: its footprint flattened, the edge fading into the land round it; own: its own ground (the shape below), seated on the land and faded in' },
    shape: { type: 'enum', default: 'auto', options: GROUND_SHAPES, section: 'ground', plain: 'Its own ground', desc: 'auto: the place’s own (a hill town’s hill, a cliff village’s cliff), else flat; or a slope, a hill, a cliff, a gentle shore' },
    relief: { type: 'number', default: 0, min: 0, max: 120, step: 1, unit: 'm', section: 'ground', plain: 'Relief', desc: 'how high its own ground rises from its lowest edge (0: the shape’s own)' },
    facing: { type: 'number', default: 0, min: 0, max: 360, step: 5, unit: '°', section: 'ground', plain: 'Faces', desc: 'which way a slope, a cliff or a shore falls (0: toward +z)' },
    terrace: { type: 'number', default: 0, min: 0, max: 6, step: 0.25, unit: 'm', section: 'ground', plain: 'Terraces', desc: 'its own ground cut into level terraces this high (0: smooth)' },
    band: { type: 'number', default: 24, min: 12, max: 120, step: 1, unit: 'm', section: 'ground', plain: 'Edge blend', desc: 'how wide the edge where its ground fades into the land round it (widened when the drop needs it, so the edge is never steeper than 30°)' },
    night: { type: 'number', default: 0, min: 0, max: 1, step: 0.01, section: 'night', plain: 'Evening', desc: 'windows light by each building’s occupancy, shops glow, lamps pool light on the paving' },
    wet: { type: 'number', default: 0, min: 0, max: 1, step: 0.01, section: 'night', plain: 'Wet streets', desc: 'rain-wet paving and roofs' },
  };
}
export const DISTRICT_KEYS = Object.keys(districtKnobs());
const DEF = districtKnobs();
const num = (v, d) => (Number.isFinite(+v) ? +v : d);

/** the district layer's values ({} when there is none) */
export function districtOf(layers) {
  const L = (Array.isArray(layers) ? layers : []).find((l) => l?.role === 'district'); if (!L) return {};
  const out = {}; for (const k of DISTRICT_KEYS) if (L[k] !== undefined && L[k] !== null) out[k] = L[k]; return out;
}
/*
 * the layers with the district layer set to values (a value at its default is left out). A layer that was there stays, empty when every value is a default:
 * opened, and its houses keep the styles they had; none before and no values: none now
 */
export function withDistrict(layers, values = {}) {
  const all = Array.isArray(layers) ? layers : [], rest = all.filter((l) => l?.role !== 'district'), L = { role: 'district' };
  for (const k of DISTRICT_KEYS) { const v = values[k]; if (v === undefined || v === null || v === '' || v === DEF[k].default) continue; L[k] = DEF[k].type === 'number' ? +v : v; }
  return Object.keys(L).length > 1 || rest.length < all.length ? [...rest, L] : rest;
}

/** a style mix ({ style: w } or [{ style, weight }]) as a list */
const mixList = (m) => (Array.isArray(m) ? m.map((x) => ({ ...x })) : Object.entries(m ?? {}).map(([style, weight]) => ({ style, weight })));
/** the style mix with the main and second style (none set: the mix as it was) */
export function styleMixOf(base, D = {}) {
  const main = D.mainStyle && D.mainStyle !== 'own' ? D.mainStyle : null, second = D.secondStyle && D.secondStyle !== 'none' ? D.secondStyle : null;
  if (!main && !second) return mixList(base);
  const sh = Math.min(0.9, Math.max(0, num(D.secondShare, DEF.secondShare.default)));
  const first = main ? [{ style: main, weight: 1 }] : mixList(base), tot = first.reduce((a, m) => a + (m.weight ?? 1), 0) || 1;
  return second ? [...first.map((m) => ({ ...m, weight: +((m.weight ?? 1) / tot * (1 - sh)).toFixed(4) })), { style: second, weight: +sh.toFixed(4) }] : first;
}
/** the street style with the paving, lamps, poles, bikes and bollards chosen */
export function streetStyleOf(base = {}, D = {}) {
  const s = { ...(base ?? {}) };
  if (D.surface && D.surface !== 'own') { const sf = { ...(s.surface ?? {}) }; for (const k of KINDS) sf[k] = D.surface; s.surface = sf; }
  if (D.lamps && D.lamps !== 'own') s.lamps = D.lamps;
  for (const k of ['poles', 'bikes', 'bollards']) if (D[k] === 'on') s[k] = true; else if (D[k] === 'off') s[k] = false;
  return s;
}
const hash = (i, s) => { const h = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return h - Math.floor(h); };
const centroid = (poly) => [poly.reduce((a, p) => a + p[0], 0) / poly.length, poly.reduce((a, p) => a + p[1], 0) / poly.length];
const FIXED_TYPES = /wall|gate|tower$|landingpad|commsmast|dam|church|chapel|temple|shrine|pagoda|mosque|minaret|cathedral|campanile|basilica|forum|civic|market|hangar|spaceship|domehab|stoa|theatre|palace|castle|keep/;
const FIXED_USES = /gate|church|temple|shrine|civic|market|landmark|monument/;
const fixed = (f) => FIXED_TYPES.test(f.type ?? '') || FIXED_USES.test(f.use ?? '') || !!f.hero;   /* a landmark keeps its own style and height (the gate, the temple, the market hall) */

/** a district plan's own spec (district.js districtPresets[name](seed): { footprints, streets, heightAt, styleMix, streetStyle, climate }) with the choices on it. Spacing moves every footprint and
 *  street point out from the middle (shapes and widths kept; the own ground follows them); the style mix goes to the drawing and to each unstyled footprint (seeded, so the mix shows); storeys scales
 *  each footprint's storeys (the drawing reads f.levelsScale); the street style takes the paving, lamps, poles, bikes and bollards */
export function applyDistrictSpec(spec, D = {}, seed = 1) {
  if (!spec || !D || !Object.keys(D).length) return spec;
  const out = { ...spec }, s = Math.max(1, num(D.spacing, 1));
  if (s !== 1) {
    const cs = (spec.footprints ?? []).map((f) => centroid(f.polygon)), cx = cs.length ? cs.reduce((a, c) => a + c[0], 0) / cs.length : 0, cz = cs.length ? cs.reduce((a, c) => a + c[1], 0) / cs.length : 0;
    out.footprints = (spec.footprints ?? []).map((f, i) => { const [x, z] = cs[i], dx = (x - cx) * (s - 1), dz = (z - cz) * (s - 1); return { ...f, polygon: f.polygon.map((p) => [+(p[0] + dx).toFixed(2), +(p[1] + dz).toFixed(2)]) }; });
    out.streets = (spec.streets ?? []).map((st) => ({ ...st, line: st.line.map((p) => [+(cx + (p[0] - cx) * s).toFixed(2), +(cz + (p[1] - cz) * s).toFixed(2)]) }));
    if (spec.heightAt) { const h = spec.heightAt; out.heightAt = (x, z) => h(cx + (x - cx) / s, cz + (z - cz) / s); }
  }
  const restyle = (D.mainStyle && D.mainStyle !== 'own') || (D.secondStyle && D.secondStyle !== 'none');
  if (restyle) {
    const mix = styleMixOf(spec.styleMix, D), tot = mix.reduce((a, m) => a + m.weight, 0) || 1;
    const pick = (i) => { let r = hash(i, seed + 17) * tot; for (const m of mix) { r -= m.weight; if (r <= 0) return m.style; } return mix.at(-1).style; };
    out.styleMix = mix; out.footprints = (out.footprints ?? []).map((f, i) => (fixed(f) || f.use === 'park' ? f : { ...f, style: pick(i) }));
  }
  const k = num(D.storeys, 1);
  if (k !== 1) out.footprints = (out.footprints ?? []).map((f) => (fixed(f) || f.use === 'park' ? f : { ...f, levelsScale: k, ...(f.levels != null ? { levels: Math.max(1, Math.round(f.levels * k)) } : {}) }));
  out.streetStyle = streetStyleOf(spec.streetStyle, D);
  return out;
}
/** a settlement's building members ({ style, type, ratio }) restyled: each takes the main style (or the second, by share, seeded per member) when that style builds its type */
export function restyleMembers(members, D = {}, seed = 1, getStyle = () => null) {
  const main = D.mainStyle && D.mainStyle !== 'own' ? D.mainStyle : null, second = D.secondStyle && D.secondStyle !== 'none' ? D.secondStyle : null; if (!main && !second) return members;
  const sh = Math.min(0.9, Math.max(0, num(D.secondShare, DEF.secondShare.default))), builds = (st, t) => { const pk = getStyle(st); return !pk || !pk.types || pk.types.includes(t); };
  const out = []; for (const m of members) {
    const a = main && builds(main, m.type) ? main : m.style;
    if (second && builds(second, m.type) && sh > 0) { out.push({ ...m, style: a, ratio: m.ratio * (1 - sh), key: undefined }, { ...m, style: second, ratio: m.ratio * sh, key: undefined }); }
    else out.push({ ...m, style: a, key: undefined });
  }
  void seed; return out.map((m) => { const q = { ...m }; delete q.key; return q; });
}
