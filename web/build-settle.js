// build-settle.js: THE SETTLEMENT CARD'S DATA AND ROWS. A settlement's params.layers is the engine's own list (planSettlement o.layers): [{ role: 'buildings', mix: [{ style, type, ratio, zone? }] }, { role: 'details', mix: [{ kind, preset, at, ratio? }] }, { role: 'greenery', layers: [{ forest } | { role: canopy|understorey|ground, mix, density, where }] }]. The forest card's Layers editor (web/build-layers.js) reads a flat list of layers with members, so: viewOf(native, FP) -> the flat list the editor shows: 'buildings' (members style/type), 'details' (chips only), then every greenery layer (a forest id is spelled out as its layers) nativeOf(view, base) -> the engine's list again from the edited view (rest of the base kept as it was) greenOf(native, FP) -> just the greenery layers spelled out (what the forest stack's scale, size range and colours read) settleRows({ id, P, setP,... }) -> the card rows: size and the knobs of SETTLEMENT_SCHEMA, the Layers section, Save as a Library settlement
import { layerRows, ready as layReady } from './build-layers.js';
import { WORDS } from '/sdk/src/ui/words.js';

const pretty = (s) => String(s).replace(/[-_]/g, ' ').replace(/^./, (c) => c.toUpperCase());
const clone = (x) => JSON.parse(JSON.stringify(x));
let LIB = null;
/** the settlement module and the forest presets, loaded once (the sdk is served at /sdk) */
export const libs = () => (LIB ??= Promise.all([import('/sdk/src/city/settlement.js'), import('/sdk/src/recipes/carpet-layers.js')]).then(([S, CL]) => ({ S, FP: CL.FOREST_PRESETS })));

/** the greenery list spelled out: a { forest, where, density } entry becomes the forest preset's layers with that where and density (the engine does the same) */
export function greenOf(native, FP) {
  const g = (native ?? []).find((l) => l.role === 'greenery'); if (!g) return [];
  const out = [];
  for (const e of g.layers ?? []) {
    if (e.forest) { const F = FP.find((p) => p.id === e.forest); for (const fl of F?.layers ?? []) out.push({ ...clone(fl), density: +(((fl.density ?? 1) * (e.density ?? 1))).toFixed(3), where: e.where ?? 'around' }); }
    else out.push(clone({ ...e, where: e.where ?? 'around' }));
  }
  return out;
}
const bName = (m) => pretty(m.style) + ' ' + String(m.type);
const dName = (m) => pretty(m.kind) + (m.at === 'street' ? ' (street)' : m.at === 'square' ? ' (square)' : '');

/** the editor's flat list from the engine's layers */
export function viewOf(native, FP) {
  const out = [], seen = new Map();
  const b = (native ?? []).find((l) => l.role === 'buildings');
  if (b && Array.isArray(b.mix)) {
    const t = b.mix.reduce((s, m) => s + (+m.ratio || 0), 0) || 1;
    out.push({ role: 'buildings', _role: 'buildings', label: 'Buildings', plain: true, fixed: true, members: b.mix.map((m, i) => ({ id: m.style + '/' + m.type + (m.zone ? '/' + m.zone : ''), name: bName(m) + (m.zone ? ' (' + m.zone + ')' : ''), ratio: +((+m.ratio || 0) / t).toFixed(3), src: m })), density: 1 });
  }
  const d = (native ?? []).find((l) => l.role === 'details');
  if (d && Array.isArray(d.mix)) out.push({ role: 'details', _role: 'details', label: 'Details', plain: true, fixed: true, noShare: true, members: d.mix.map((m, i) => ({ id: 'd' + i + ':' + m.kind, name: dName(m), ratio: 1 / Math.max(1, d.mix.length), src: m })), density: 1 });
  for (const L of greenOf(native, FP)) {
    const n = (seen.get(L.role) ?? 0) + 1; seen.set(L.role, n);
    out.push({ ...L, _role: L.role, role: n > 1 ? L.role + ' ' + n : L.role, label: pretty(L.role) + (L.where && L.where !== 'around' ? ' · ' + L.where : ' · around'), green: true });
  }
  return out;
}
/** the engine's layers from the edited view; `base` is the layer list it started from (layers other than the three kept) */
export function nativeOf(view, base) {
  const rest = (base ?? []).filter((l) => !['buildings', 'details', 'greenery'].includes(l.role)), out = [...rest];
  for (const L of view) {
    if (L._role === 'buildings') out.push({ role: 'buildings', mix: (L.members ?? []).map((m) => { const [style, type, zone] = String(m.id).split('/'); return { ...(m.src ?? { style, type }), ...(zone && !m.src ? { zone } : {}), ratio: +(m.ratio * 10).toFixed(2) }; }) });
    else if (L._role === 'details') out.push({ role: 'details', mix: (L.members ?? []).map((m) => m.src ?? { kind: m.kind ?? 'prop', preset: m.preset ?? m.id, at: 'plot', ratio: 0.3 }) });
  }
  const gl = view.filter((L) => L.green).map((L) => { const { _role, role, label, green, plain, fixed, members, ...rest2 } = L; return { ...rest2, role: _role, ...(members ? { members: members.map(({ src, ...m }) => m), mix: members.map((m) => ({ id: m.id, ratio: Math.max(0.001, +m.ratio || 0) })) } : {}) }; });
  if (gl.length || (base ?? []).some((l) => l.role === 'greenery')) out.push({ role: 'greenery', layers: gl });
  return out;
}
/** an Add tile's detail guessed from its name (a wall, a fence, a bench...) */
export const detailOf = (id, name) => ({ kind: (String(name).toLowerCase().match(/wall|fence|hedge|bench|well|lamp|lantern|planter|bollard|gate/) ?? ['prop'])[0], preset: id, at: 'plot', ratio: 0.3 });

const KNOB_ROWS = [['density', 'Density', 'plots per hectare: a hamlet is 3 to 8, a village 8 to 18, a town 20 to 40, a city core 40 and up'], ['growth', 'Growth', 'village (0) to town (0.5) to city (1): layout, street widths, members and heights together'],
  ['spread', 'Spread', 'compact terraces round a tight core to scattered houses in gardens'], ['age', 'Age', 'new to ancient (the shared Age and Wear layer)'], ['wear', 'Wear', 'kept to neglected: stains, moss, cracks, sag'],
  ['greenery', 'Greenery', 'how much of the preset’s trees, gardens and ground cover'], ['details', 'Details', 'how many walls, fences, lamps, benches and wells']];

/** the card rows. P: the item's params; setP(patch, label): one undo step; knobDone(k, v0, v1, label); pickMember(role, cb); known: the forest stack's members */
export async function settleRows({ id, P, rec, setP, knobDone, pickMember, save, known, toast }) {
  const { S, FP } = await libs(), pre = S.settlementPreset(P.preset ?? rec.preset?.params?.preset), K = S.settlementKnobs(pre, P), rows = [];
  const sizeMax = S.SETTLEMENT_SCHEMA.size.max;
  rows.push({ kind: 'range', label: 'Size', info: 'How far the settlement reaches round where it was placed, in metres', value: Math.round(+(P.radius ?? rec.r ?? K.size)), min: 30, max: Math.min(sizeMax, 800), step: 5, input: () => {}, change: (v0, v1) => knobDone('radius', v0, v1, 'size') });
  for (const [k, label, info] of KNOB_ROWS) { const d = S.SETTLEMENT_SCHEMA[k]; rows.push({ kind: 'range', label, info: info[0].toUpperCase() + info.slice(1), value: +(P[k] ?? K[k]), min: d.min, max: d.max, step: d.step, input: () => {}, change: (v0, v1) => knobDone(k, v0, v1, label.toLowerCase()) }); }
  const choice = (k, label, info, vals) => rows.push({ kind: 'choice', label, info, value: String(P[k] ?? K[k] ?? 'auto'), options: vals.map(([value, l]) => ({ value, label: l })), pick: (v) => knobDone(k, P[k] ?? 'auto', v, label.toLowerCase()) });
  choice('hero', 'Hero', 'The landmark on the square or the hilltop. Auto keeps the preset’s own.', [['auto', 'Auto'], ['none', 'None'], ...Object.entries(S.HEROES).map(([v, h]) => [v, h.label])]);
  choice('layout', 'Layout', 'How the streets run. Auto follows the preset, moved on by Growth.', S.LAYOUTS.filter((l) => l !== 'district' || pre?.district).map((l) => [l, pretty(l)]));
  await layReady();
  const native = P.layers ?? pre?.layers ?? [], view = viewOf(native, FP);
  rows.push(...layerRows({ id, P: { ...P, layers: view, colours: P.colours }, setP: (patch, label) => setP(patch.layers ? { layers: nativeOf(patch.layers, native) } : patch, label), pickMember, save, known, toast, noAddLayer: true, town: true,
    section: { label: 'Layers', info: 'What the place is made of. Buildings are the styles and types it is built from, with their shares; Details are the walls, fences and furniture; the rest are its trees and ground cover, by height and where they stand. A member has its share; greenery layers also take density, scale and colours.' }}));
  return rows;
}
