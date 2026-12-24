// Designer outdoor furniture for villa terraces, pool decks and gardens: sofa, lounge chair, dining chair and table, side table, daybed, sun lounger, parasol.
// Outdoor materials (teak, powder-coated aluminium, woven rope and cord, solution-dyed fabric, stone and ceramic tops) and weathering knobs (age, care). Design language only.
import { Part, FP, T, TAU, lerp, clamp, num, int, en, col, rngOf, hash32, softBox, leanX, standAt, poseMap, then, leg, cube, plinth, tubePath, plate, column, dlod, familyOf, LANGS, rolesOf, topSpec, upholsterySpec, mixHex, shadeHex } from './kit.js';
import { surface } from '../kit.js';
import sofaF from './sofa.js';
import { loungeFamily, diningFamily } from './chairs.js';
import { diningTable, coffeeTable } from './tables.js';

const OUT_UPH = ['outdoor-weave', 'outdoor-boucle', 'solution-dyed'];
const OUT_TOPS = ['teak', 'travertine', 'marble', 'black-marble', 'ceramic', 'lacquer'];
const weather = (o = {}) => ({
  age: num(o.age ?? 0.25, 0, 1, 'years outdoors: teak silvers, fabric fades, powder coat chalks, stone greys', { vary: 0.3 }), care: num(o.care ?? 0.7, 0, 1, 'how well kept: oiled, covered, washed', { vary: 0.3 }),
  colorTeak: col(o.colorTeak ?? '#a9763c', 'teak colour when new'), colorFrame: col(o.colorFrame ?? '#3a3d3f', 'powder-coat colour'), colorRope: col(o.colorRope ?? '#d9cdb4', 'woven rope or cord colour'),
  finish: en(o.finish ?? 'powder-coat', ['powder-coat', 'stainless'], 'metal finish'),
});
const DROP = ['timber', 'colorWood', 'metal', 'accentMetal', 'leatherKind', 'colorLeather', 'topMat', 'colorTop'];
const base = (F, over) => { const s = { ...F.schema }; for (const k of DROP) if (!(k in over)) delete s[k]; return { ...s, ...over }; };

/** outdoor material roles from the knobs: weathering moves timber, fabric, metal and stone together */
export function outdoorRoles(p) {
  const g = clamp((p.age ?? 0) * (1.2 - 0.4 * clamp(p.care ?? 0.7, 0, 1)), 0, 1), fade = (c) => mixHex(c, '#e9e4d8', g * 0.35), r = rolesOf({ ...p, upholstery: 'linen' });
  const uph = (c, kind) => (kind === 'outdoor-boucle' ? upholsterySpec('boucle', fade(c)) : kind === 'solution-dyed' ? upholsterySpec('wool', fade(c)) : { id: 'linen', overrides: { color: fade(c), color2: shadeHex(fade(c), 0.86), color3: shadeHex(fade(c), 1.1), scale: 2, bump: 0.5, sheen: 0.12 } });
  r.fabric = uph(p.colorFabric ?? '#cfc6b6', p.upholstery); r.fabric2 = uph(p.colorAccent ?? '#8d7e68', p.upholstery); r.cord = uph(shadeHex(p.colorFabric ?? '#cfc6b6', 0.8), p.upholstery);
  const teak = surface('wood', p.colorTeak ?? '#a9763c', p.age ?? 0, p.care ?? 0.7);
  r.wood = teak; r.rail = teak;
  r.metal = p.finish === 'stainless' ? { id: 'brushed-steel' } : { id: 'lacquer-black', overrides: { color: mixHex(p.colorFrame ?? '#3a3d3f', '#d0ccc4', g * 0.3), rough: 0.5 + 0.25 * g, clearcoat: 0, color2: p.colorFrame ?? '#3a3d3f' } };
  r.accent = { id: 'brushed-steel' };
  r.leather = surface('rattan', p.colorRope ?? '#d9cdb4', p.age ?? 0, p.care ?? 0.7);
  const tk = p.topMat ?? 'teak';
  r.top = tk === 'teak' ? teak : tk === 'ceramic' ? { id: 'porcelain', overrides: { color: mixHex(p.colorTop || '#cfcbc2', '#8d8a82', g * 0.25), rough: 0.42 } } : { ...topSpec(tk, p.colorTop), overrides: { ...(topSpec(tk, p.colorTop).overrides ?? {}), ...(tk === 'travertine' ? { color: mixHex(p.colorTop || '#d9c8a8', '#8c8a80', g * 0.3) } : {}) } };
  r.stone = topSpec('travertine', p.colorStone);
  return r;
}
const mk = (id, label, tags, note, slot, F, over, presets, slots) => familyOf({ id, label, tags: [...tags, 'outdoor', 'garden', 'terrace', 'patio', 'villa', 'teak', 'designer', 'luxury'], note, slot, slots, schema: base(F, { ...over, ...weather(over._w) }), build: F.build, presets, materials: outdoorRoles });
const L4 = LANGS;
const stripW = (o) => { const { _w, ...r } = o; return r; };

// ---------------------------------------------------------------- reuse: sofa, lounge chair, dining chair, dining table, side table
export const outSofa = mk('furniture-designer-outdoor-sofa', 'Designer outdoor sofas', ['outdoor sofa', 'garden sofa', 'modular outdoor sofa', 'terrace sofa', 'lounge set', 'sectional'], 'An outdoor sofa system: modules in teak or aluminium frames, deep weatherproof cushions, woven rope or solution-dyed fabric, with weathering.', 'sofa', sofaF,
  { upholstery: en('outdoor-weave', OUT_UPH, 'outdoor fabric'), colorFabric: col('#d8d0bf', 'cushion colour'), base: en('slim-metal', ['slim-metal', 'taper-timber', 'plinth', 'floating'], 'base'), scatter: int(3, 0, 8, 'scatter cushions', { vary: 0.5 }) }, {
    [`${L4.milanese}, outdoor modular`]: { layout: 'corner-L', seats: 3, seats2: 2, seatW: 0.95, depth: 1.05, seatH: 0.38, seatT: 0.22, backH: 0.4, back: 'loose', arm: 'none', base: 'slim-metal', baseH: 0.14, scatter: 4, puff: 0.8, upholstery: 'outdoor-boucle', colorFabric: '#e1d9c8', colorFrame: '#3a3d3f', seam: 'flat-fell' },
    [`${L4.timber}, teak outdoor sofa`]: { layout: 'straight', seats: 3, seatW: 0.8, depth: 0.95, seatH: 0.42, seatT: 0.16, backH: 0.42, back: 'tight', arm: 'slim', armW: 0.1, base: 'taper-timber', baseH: 0.16, scatter: 3, puff: 0.3, upholstery: 'solution-dyed', colorFabric: '#8d9a8a', seam: 'piping', age: 0.55, care: 0.7 },
    [`${L4.architectural}, aluminium outdoor sofa`]: { layout: 'chaise-right', seats: 2, seatW: 0.95, depth: 1.0, seatH: 0.4, seatT: 0.15, backH: 0.36, back: 'tight', arm: 'slim', armW: 0.1, base: 'slim-metal', baseH: 0.2, scatter: 1, puff: 0.15, upholstery: 'solution-dyed', colorFabric: '#2f3438', colorFrame: '#d8d6d0', seam: 'topstitch' },
    [`${L4.playful}, soft outdoor sofa`]: { layout: 'straight', seats: 3, seatW: 0.85, depth: 1.05, seatH: 0.36, seatT: 0.26, backH: 0.34, back: 'low-bolster', arm: 'rolled', armW: 0.26, base: 'floating', baseH: 0.06, scatter: 5, puff: 1, upholstery: 'outdoor-boucle', colorFabric: '#e9b45a', colorAccent: '#f1e6d6', seam: 'piping', age: 0.2 },
  });
export const outLounge = mk('furniture-designer-outdoor-lounge-chair', 'Designer outdoor lounge chairs', ['outdoor lounge chair', 'garden armchair', 'terrace chair', 'rope chair'], 'An outdoor lounge chair: aluminium tube, teak or plinth frame, cushion or woven rope sling, weathering.', 'lounge-chair', loungeFamily,
  { upholstery: en('outdoor-weave', OUT_UPH, 'outdoor fabric'), seatKind: en('cushion', ['cushion', 'sling'], 'cushions or a woven rope sling') }, {
    [`${L4.milanese}, outdoor lounge chair`]: { frame: 'plinth', seatW: 0.86, depth: 0.9, seatH: 0.36, seatT: 0.22, backH: 0.4, backT: 0.2, backTilt: 16, arm: 'none', baseH: 0.08, puff: 0.85, upholstery: 'outdoor-boucle', colorFabric: '#e1d9c8', seam: 'flat-fell', cushion: 1 },
    [`${L4.timber}, teak lounge chair`]: { frame: 'timber', seatW: 0.68, depth: 0.82, seatH: 0.4, seatT: 0.12, backH: 0.38, backT: 0.11, backTilt: 20, arm: 'pad', armH: 0.2, legKind: 'taper', puff: 0.3, upholstery: 'solution-dyed', colorFabric: '#8a7a5c', seam: 'piping', cushion: 1, age: 0.5 },
    [`${L4.architectural}, rope sling chair`]: { frame: 'tube', seatKind: 'sling', seatW: 0.7, depth: 0.88, seatH: 0.36, backH: 0.42, backTilt: 26, arm: 'tube', armH: 0.2, colorRope: '#d4c8ac', colorFrame: '#2f3335', seam: 'none', cushion: 0 },
    [`${L4.playful}, shell lounge chair`]: { frame: 'shell', seatW: 0.86, depth: 0.82, seatH: 0.38, seatT: 0.2, backH: 0.5, backT: 0.2, wrap: 0.9, arm: 'none', baseH: 0.1, puff: 1, upholstery: 'outdoor-boucle', colorFabric: '#e9b45a', seam: 'piping', cushion: 0, footstool: 1 },
  });
export const outDiningChair = mk('furniture-designer-outdoor-dining-chair', 'Designer outdoor dining chairs', ['outdoor dining chair', 'garden chair', 'terrace dining chair', 'teak chair', 'rope chair'], 'An outdoor dining chair: teak slat, rope-woven or sled aluminium, optional carver arms.', 'dining-chair', diningFamily,
  { upholstery: en('outdoor-weave', OUT_UPH, 'outdoor fabric') }, {
    [`${L4.milanese}, soft outdoor chair`]: { backKind: 'tub', seatW: 0.54, depth: 0.54, backH: 0.4, wrap: 0.9, legKind: 'peg', seatPad: 0.07, upholstery: 'outdoor-boucle', colorFabric: '#e1d9c8', puff: 0.8, seam: 'flat-fell' },
    [`${L4.timber}, teak dining chair`]: { backKind: 'slat', seatW: 0.46, depth: 0.5, backH: 0.45, legKind: 'taper', padded: 0, age: 0.5, care: 0.6 },
    [`${L4.architectural}, aluminium dining chair`]: { backKind: 'ladder', seatW: 0.46, depth: 0.5, backH: 0.4, legKind: 'sled', padded: 1, seatPad: 0.03, upholstery: 'solution-dyed', colorFabric: '#2f3438', colorFrame: '#d8d6d0', seam: 'none', puff: 0.1 },
    [`${L4.playful}, round outdoor chair`]: { backKind: 'tub', seatW: 0.52, depth: 0.52, backH: 0.34, wrap: 1, legKind: 'taper', seatPad: 0.06, upholstery: 'outdoor-boucle', colorFabric: '#e9b45a', puff: 0.9, arms: 1, seam: 'piping' },
  });
const tableOver = (w) => ({ topMat: en('teak', OUT_TOPS, 'top: teak, stone, ceramic or lacquer'), colorTop: col('', 'top colour') , ...w });
export const outTable = mk('furniture-designer-outdoor-dining-table', 'Designer outdoor dining tables', ['outdoor dining table', 'garden table', 'terrace table', 'teak table', 'stone table'], 'An outdoor dining table: teak, travertine, marble or ceramic tops on trestle, pedestal, slab or tapered legs, with weathering.', 'dining-table', diningTable, tableOver(), {
  [`${L4.milanese}, outdoor dining table`]: { shape: 'boat', w: 2.6, d: 1.05, topT: 0.045, edge: 'knife', topMat: 'travertine', base: 'slab', baseMat: 'stone', legR: 0.04, age: 0.3 },
  [`${L4.timber}, teak dining table`]: { shape: 'rect', w: 2.4, d: 1.0, topT: 0.04, edge: 'eased', topMat: 'teak', base: 'legs4', legKind: 'taper', legR: 0.04, legIn: 0.07, age: 0.5, care: 0.6 },
  [`${L4.architectural}, ceramic dining table`]: { shape: 'rect', w: 2.8, d: 1.1, topT: 0.012, edge: 'square', topMat: 'ceramic', colorTop: '#d3cfc6', base: 'trestle', baseMat: 'metal', legR: 0.03, colorFrame: '#2f3335' },
  [`${L4.playful}, round outdoor table`]: { shape: 'round', w: 1.5, d: 1.5, topT: 0.04, edge: 'bullnose', topMat: 'marble', base: 'pedestal', baseMat: 'stone', fluted: 1, age: 0.2 },
});
export const outSide = mk('furniture-designer-outdoor-side-table', 'Designer outdoor side tables', ['outdoor side table', 'garden side table', 'terrace coffee table', 'outdoor coffee table', 'nesting'], 'An outdoor side or coffee table: stone, ceramic, teak or lacquer tops on drum, tripod, pedestal or legs.', 'side-table', coffeeTable, tableOver({ w: num(0.6, 0.35, 1.3, 'width', { unit: 'm', vary: 0.25 }) }), {
  [`${L4.milanese}, outdoor side table`]: { shape: 'round', w: 0.45, d: 0.45, h: 0.5, topT: 0.04, edge: 'bullnose', topMat: 'travertine', base: 'drum', baseMat: 'stone' },
  [`${L4.timber}, teak coffee table`]: { shape: 'rect', w: 1.1, d: 0.6, h: 0.38, topT: 0.03, edge: 'eased', topMat: 'teak', base: 'legs4', legKind: 'taper', legR: 0.03, shelf: 1, age: 0.45 },
  [`${L4.architectural}, outdoor tripod table`]: { shape: 'round', w: 0.5, d: 0.5, h: 0.5, topT: 0.015, edge: 'square', topMat: 'black-marble', base: 'tripod', baseMat: 'metal', legR: 0.03 },
  [`${L4.playful}, nesting outdoor tables`]: { shape: 'round', w: 0.8, d: 0.8, h: 0.38, topT: 0.035, edge: 'bullnose', topMat: 'lacquer', colorTop: '#e9b45a', base: 'pedestal', baseMat: 'metal', nest: 2 },
}, { [`${L4.milanese}, outdoor side table`]: 'side-table', [`${L4.timber}, teak coffee table`]: 'coffee-table', [`${L4.architectural}, outdoor tripod table`]: 'side-table', [`${L4.playful}, nesting outdoor tables`]: 'coffee-table' });

// ---------------------------------------------------------------- daybed
const daySchema = {
  w: num(1.6, 1.0, 2.4, 'width', { unit: 'm', vary: 0.2 }), len: num(2.1, 1.7, 2.6, 'length', { unit: 'm', vary: 0.15 }), baseH: num(0.34, 0.2, 0.5, 'height of the deck', { unit: 'm', vary: 0.2 }), matT: num(0.16, 0.08, 0.26, 'mattress thickness', { unit: 'm', vary: 0.2 }),
  frame: en('teak-slat', ['teak-slat', 'aluminium', 'rope'], 'frame: teak slats, aluminium, or rope-wrapped'), back: en('cushions', ['cushions', 'bolster', 'none'], 'back cushions along the long side'), canopy: int(0, 0, 1, 'a canopy on four posts', { vary: 0 }), postH: num(2.2, 1.8, 2.6, 'canopy post height', { unit: 'm', vary: 0.1 }), scatter: int(3, 0, 6, 'scatter cushions', { vary: 0.4 }),
  upholstery: en('outdoor-weave', OUT_UPH, 'outdoor fabric'), colorFabric: col('#e1d9c8', 'mattress colour'), colorAccent: col('#b79f6b', 'scatter cushions and canopy'), seam: en('piping', ['piping', 'flat-fell', 'topstitch', 'none'], 'seam'), puff: num(0.5, 0, 1, 'fullness', { vary: 0.3 }), soft: num(0.4, 0, 1, 'softness', { vary: 0.3 }), wrinkle: num(0.35, 0, 1, 'wrinkles', { vary: 0.3 }), ...weather(), seed: int(1, 0, 9999, 'variation seed', { vary: 0 }),
};
function buildDay(p, lod) {
  const b = new Part(), L = dlod(lod, 1.4), rng = rngOf(hash32('dday', p.seed)), W = p.w, Ln = p.len, base = p.baseH, mT = p.matT, top = base + mT, seam = L.fine ? p.seam : 'none', fm = p.frame === 'aluminium' ? FP.metal : p.frame === 'rope' ? FP.leather : FP.wood;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) leg(b, { kind: p.frame === 'aluminium' ? 'square' : 'block', x: sx * (W / 2 - 0.06), z: sz * (Ln / 2 - 0.06), h: base - 0.08, r: 0.04, part: fm, L });
  for (const sx of [-1, 1]) cube(b, { a: [sx * W / 2 - 0.03, base - 0.12, -Ln / 2], c: [sx * W / 2 + 0.03, base, Ln / 2], part: fm, round: 0.01 });
  for (const z0 of [-Ln / 2, Ln / 2 - 0.06]) cube(b, { a: [-W / 2, base - 0.12, z0], c: [W / 2, base, z0 + 0.06], part: fm, round: 0.01 });
  if (L.fine) { const n = Math.round(Ln / 0.09); for (let k = 0; k < n; k++) cube(b, { a: [-W / 2 + 0.03, base - 0.03, -Ln / 2 + 0.03 + k * (Ln - 0.06) / n], c: [W / 2 - 0.03, base - 0.005, -Ln / 2 + 0.03 + k * (Ln - 0.06) / n + (Ln - 0.06) / n * 0.7], part: fm, round: 0.004 }); }
  softBox(b, { c: [0, base + mT / 2, 0.0], s: [W - 0.04, mT, Ln - 0.04], e1: 0.32, e2: 0.22, part: FP.fabric, L, seam, crown: 0.02 * (0.5 + p.puff), sag: 0.006 * p.soft, wrinkle: 0.006 * p.wrinkle, wseed: 4, level: 0.88 });
  if (p.back !== 'none') { const n = Math.max(2, Math.round(Ln / 0.7)), cw = (Ln - 0.1) / n; for (let k = 0; k < n; k++) softBox(b, { c: [0, 0, 0], s: [cw - 0.02, 0.17, 0.5], e1: 0.6, e2: 0.4, part: FP.fabric, L, seam, crown: 0.02, wrinkle: 0.008 * p.wrinkle, wseed: 20 + k, map: (q) => { const s = [q[0], -q[2], q[1]], r = [s[2], s[1], -s[0]], c = Math.cos(0.25), sn = Math.sin(0.25), t = [r[0] * c - r[1] * sn, r[0] * sn + r[1] * c, r[2]]; return [t[0] - W / 2 + 0.2, t[1] + top + 0.24, t[2] - Ln / 2 + 0.05 + cw * (k + 0.5)]; }, level: 0.85 }); }
  for (let k = 0; k < p.scatter; k++) { const sz = 0.42 + 0.08 * rng(), c = [(rng() - 0.5) * (W - 0.6), top + sz * 0.38, -Ln / 2 + 0.5 + k * (Ln - 1.0) / Math.max(1, p.scatter - 1)]; softBox(b, { c, s: [sz, sz * 0.9, 0.14], e1: 0.7, e2: 0.45, part: k % 2 ? FP.fabric : FP.fabric2, L, seam: seam === 'none' ? 'none' : 'piping', pr: 0.005, crown: 0.02, wrinkle: 0.01, wseed: 40 + k, map: poseMap(c, (rng() - 0.5) * 1.2, -0.35, (rng() - 0.5) * 0.4), level: 0.8 }); }
  if (p.canopy) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) tubePath(b, { pts: [[sx * (W / 2 - 0.03), base - 0.1, sz * (Ln / 2 - 0.03)], [sx * (W / 2 - 0.03), p.postH, sz * (Ln / 2 - 0.03)]], r: 0.022, sides: L.tube, part: fm === FP.leather ? FP.metal : fm, sub: 1 });
    tubePath(b, { pts: [[-W / 2, p.postH, -Ln / 2], [W / 2, p.postH, -Ln / 2], [W / 2, p.postH, Ln / 2], [-W / 2, p.postH, Ln / 2], [-W / 2, p.postH, -Ln / 2]], r: 0.018, sides: L.tube, part: fm === FP.leather ? FP.metal : fm, sub: 1 });
    softBox(b, { c: [0, p.postH + 0.02, 0], s: [W + 0.3, 0.03, Ln + 0.3], e1: 0.3, e2: 0.2, part: FP.fabric2, L, seam: 'none', drape: 0.22, sag: 0.03, wrinkle: 0.02, wseed: 8 });
  }
  b.socket('top', [0, top, 0]);
  return b.finish();
}
const DAY = {
  [`${L4.milanese}, daybed`]: { w: 1.9, len: 2.2, baseH: 0.28, frame: 'rope', back: 'bolster', matT: 0.2, upholstery: 'outdoor-boucle', colorFabric: '#e1d9c8', scatter: 4, puff: 0.8, colorRope: '#d9cdb4' },
  [`${L4.timber}, teak daybed`]: { w: 1.5, len: 2.1, baseH: 0.36, frame: 'teak-slat', back: 'cushions', canopy: 1, postH: 2.2, upholstery: 'solution-dyed', colorFabric: '#e4dccb', colorAccent: '#8d9a8a', age: 0.5, care: 0.6 },
  [`${L4.architectural}, daybed pavilion`]: { w: 1.8, len: 2.2, baseH: 0.3, frame: 'aluminium', back: 'none', canopy: 1, postH: 2.4, upholstery: 'solution-dyed', colorFabric: '#2f3438', colorAccent: '#d8d6d0', colorFrame: '#2f3335', scatter: 2, puff: 0.2, seam: 'topstitch' },
  [`${L4.playful}, round cushion daybed`]: { w: 2.2, len: 2.2, baseH: 0.26, frame: 'rope', back: 'cushions', matT: 0.22, upholstery: 'outdoor-boucle', colorFabric: '#f0e4d2', colorAccent: '#e9b45a', scatter: 6, puff: 1, soft: 0.8, colorRope: '#c9a46a' },
};
export const daybed = familyOf({ id: 'furniture-designer-daybed', label: 'Designer daybeds', tags: ['daybed', 'outdoor daybed', 'sun bed', 'pool daybed', 'canopy daybed', 'cabana', 'outdoor', 'garden', 'terrace', 'villa', 'designer', 'luxury'], note: 'An outdoor daybed: teak slat, aluminium or rope-wrapped deck, thick mattress, back cushions, scatter cushions, an optional four-post canopy.', slot: 'pool-lounger', schema: daySchema, build: buildDay, presets: DAY, materials: outdoorRoles });

// ---------------------------------------------------------------- sun lounger
const lungSchema = {
  len: num(2.0, 1.7, 2.3, 'length', { unit: 'm', vary: 0.1 }), w: num(0.7, 0.55, 0.9, 'width', { unit: 'm', vary: 0.15 }), seatH: num(0.34, 0.25, 0.45, 'seat height', { unit: 'm', vary: 0.15 }), backAngle: num(35, 0, 70, 'back angle', { unit: 'deg', vary: 0.4 }), backLen: num(0.85, 0.6, 1.0, 'back length', { unit: 'm', vary: 0.1 }),
  frame: en('aluminium', ['aluminium', 'teak-slat', 'rope-wrap'], 'frame: aluminium tube, teak slats, or rope-wrapped'), arms: int(0, 0, 1, 'arms', { vary: 0 }), wheels: int(1, 0, 1, 'wheels at the foot', { vary: 0 }), pad: int(1, 0, 1, 'a mattress pad', { vary: 0 }), padT: num(0.07, 0.03, 0.14, 'pad thickness', { unit: 'm', vary: 0.3 }), roll: int(1, 0, 1, 'a head roll', { vary: 0 }),
  upholstery: en('outdoor-weave', OUT_UPH, 'outdoor fabric'), colorFabric: col('#e1d9c8', 'pad colour'), colorAccent: col('#b79f6b', 'head roll'), seam: en('piping', ['piping', 'flat-fell', 'topstitch', 'none'], 'seam'), puff: num(0.4, 0, 1, 'fullness', { vary: 0.3 }), soft: num(0.4, 0, 1, 'softness', { vary: 0.3 }), wrinkle: num(0.3, 0, 1, 'wrinkles', { vary: 0.3 }), ...weather(), seed: int(1, 0, 9999, 'variation seed', { vary: 0 }),
};
function buildLounger(p, lod) {
  const b = new Part(), L = dlod(lod, 1.5), W = p.w, Ln = p.len, sh = p.seatH, a = p.backAngle * Math.PI / 180, seam = L.fine ? p.seam : 'none', fm = p.frame === 'aluminium' ? FP.metal : p.frame === 'teak-slat' ? FP.wood : FP.metal, fz = Ln / 2 - 0.03, hz = Ln / 2 - (Ln - p.backLen - 0.0) * 0.5 - 0.0;
  const hinge = -Ln / 2 + p.backLen + 0.05 - (Ln - p.backLen - 0.05) * 0 - (Ln / 2 - 0.0) * 0 + 0, hz0 = -Ln / 2 + p.backLen * Math.cos(a) + 0.03, bz = hz0 - p.backLen * Math.cos(a), by = sh + p.backLen * Math.sin(a);
  void hz; void hinge;
  for (const s of [-1, 1]) {
    const x = s * (W / 2 - 0.03);
    tubePath(b, { pts: [[x, 0.02, fz], [x, sh * 0.5, fz - 0.03], [x, sh, fz - 0.06], [x, sh, hz0], [x, by, bz]], r: 0.016, sides: L.tube, part: fm === FP.wood ? FP.wood : fm, sub: 3 });
    tubePath(b, { pts: [[x, 0.02, hz0 + 0.05], [x, sh, hz0]], r: 0.016, sides: L.tube, part: fm, sub: 1 });
    tubePath(b, { pts: [[x, 0.02, fz - 0.06], [x, 0.02, hz0 + 0.45]], r: 0.014, sides: L.tube, part: fm, sub: 1 });
    if (p.arms) tubePath(b, { pts: [[x, sh, hz0 + 0.1], [x, sh + 0.2, hz0 + 0.05], [x, sh + 0.2, hz0 + 0.5], [x, sh, hz0 + 0.55]], r: 0.014, sides: L.tube, part: fm, sub: 3 });
    if (p.wheels) b.at(T.move(x + s * 0.02, 0.04, fz - 0.06), () => b.revolve({ prof: [[-0.012, 0], [-0.012, 0.04], [0.012, 0.04], [0.012, 0]], axis: 'x', seg: 14, part: FP.frame, shade: 0.4, out: [0, 0.2, 0] }));
  }
  if (L.fine) { const n = 14; for (let k = 0; k < n; k++) { const z = hz0 + (fz - 0.06 - hz0) * (k + 0.5) / n; if (p.frame !== 'rope-wrap') cube(b, { a: [-W / 2 + 0.04, sh - 0.012, z - 0.022], c: [W / 2 - 0.04, sh + 0.004, z + 0.022], part: fm === FP.wood ? FP.wood : FP.leather, round: 0.004 }); }
    for (let k = 0; k < 11; k++) { const t = (k + 0.5) / 11, z = hz0 + (bz - hz0) * t, y = sh + (by - sh) * t; cube(b, { a: [-W / 2 + 0.04, y - 0.012, z - 0.022], c: [W / 2 - 0.04, y + 0.004, z + 0.022], part: fm === FP.wood ? FP.wood : FP.leather, round: 0.004 }); } }
  if (p.pad) {
    const sl = fz - 0.06 - hz0;
    softBox(b, { c: [0, sh + p.padT / 2 + 0.01, hz0 + sl / 2], s: [W - 0.12, p.padT, sl + 0.04], e1: 0.35, e2: 0.2, part: FP.fabric, L, seam, crown: 0.012 * (0.5 + p.puff), sag: 0.004 * p.soft, wrinkle: 0.005 * p.wrinkle, wseed: 3, level: 0.88 });
    softBox(b, { c: [0, sh + p.padT / 2 + 0.01, hz0 - p.backLen / 2 + 0.02], s: [W - 0.12, p.padT, p.backLen], e1: 0.35, e2: 0.2, part: FP.fabric, L, seam, crown: 0.012 * (0.5 + p.puff), wrinkle: 0.005 * p.wrinkle, wseed: 6, map: leanX(a, sh, hz0), level: 0.88 });
    if (p.roll) { const c = [0, sh + p.padT + 0.04, hz0 - p.backLen + 0.07]; softBox(b, { c, s: [W * 0.6, 0.12, 0.2], e1: 0.85, e2: 0.5, part: FP.fabric2, L, seam: seam === 'none' ? 'none' : 'piping', pr: 0.004, crown: 0.01, wseed: 9, map: leanX(a, sh, hz0), level: 0.8 }); }
  }
  b.socket('top', [0, sh, 0]);
  return b.finish();
}
const LOUNGER = {
  [`${L4.milanese}, sun lounger`]: { frame: 'rope-wrap', backAngle: 30, padT: 0.1, upholstery: 'outdoor-boucle', colorFabric: '#e1d9c8', puff: 0.8, roll: 1, colorRope: '#d9cdb4', wheels: 0 },
  [`${L4.timber}, teak sun lounger`]: { frame: 'teak-slat', backAngle: 40, seatH: 0.32, padT: 0.06, upholstery: 'solution-dyed', colorFabric: '#e4dccb', arms: 1, age: 0.5, care: 0.6 },
  [`${L4.architectural}, aluminium sun lounger`]: { frame: 'aluminium', backAngle: 45, seatH: 0.3, padT: 0.05, upholstery: 'solution-dyed', colorFabric: '#2f3438', colorFrame: '#d8d6d0', puff: 0.1, seam: 'topstitch', roll: 0 },
  [`${L4.playful}, soft sun lounger`]: { frame: 'aluminium', backAngle: 25, w: 0.8, padT: 0.12, upholstery: 'outdoor-boucle', colorFabric: '#f0e4d2', colorAccent: '#e9b45a', colorFrame: '#c0583a', puff: 1, soft: 0.8, roll: 1 },
};
export const lounger = familyOf({ id: 'furniture-designer-sun-lounger', label: 'Designer sun loungers', tags: ['sun lounger', 'sunbed', 'pool lounger', 'chaise longue', 'deck chair', 'poolside', 'outdoor', 'garden', 'terrace', 'villa', 'designer', 'luxury'], note: 'A sun lounger: aluminium, teak-slat or rope-wrapped frame, a back that sits at any angle, a quilted pad, a head roll, optional arms and wheels.', slot: 'pool-lounger', schema: lungSchema, build: buildLounger, presets: LOUNGER, materials: outdoorRoles });

// ---------------------------------------------------------------- parasol
const parSchema = {
  kind: en('centre', ['centre', 'cantilever'], 'a centre pole or a side-arm cantilever'), shape: en('octagon', ['octagon', 'round', 'square'], 'canopy plan'), r: num(1.4, 0.8, 2.2, 'canopy radius', { unit: 'm', vary: 0.2 }), h: num(2.4, 2.0, 2.9, 'height to the top', { unit: 'm', vary: 0.1 }), dome: num(0.35, 0.05, 0.7, 'how domed the canopy is', { unit: 'm', vary: 0.3 }), valance: num(0.1, 0, 0.25, 'scalloped valance depth', { unit: 'm', vary: 0.3 }), tilt: num(0, 0, 25, 'tilt', { unit: 'deg', vary: 0.3 }),
  base: en('stone', ['stone', 'cross', 'ceramic'], 'base: a stone disc, a cross base, or a ceramic planter weight'), baseR: num(0.32, 0.2, 0.5, 'base radius', { unit: 'm', vary: 0.2 }),
  upholstery: en('solution-dyed', OUT_UPH, 'outdoor canopy fabric'), colorFabric: col('#e4dccb', 'canopy colour'), colorAccent: col('#b79f6b', 'valance colour'), ...weather(), seed: int(1, 0, 9999, 'variation seed', { vary: 0 }),
};
function buildParasol(p, lod) {
  const b = new Part(), L = dlod(lod, 1.0), R = p.r, h = p.h, tilt = p.tilt * Math.PI / 180, cant = p.kind === 'cantilever', off = cant ? R * 0.75 : 0, cols = p.shape === 'round' ? 72 : p.shape === 'octagon' ? 96 : 64, rings = L.fine ? 10 : 4, poleX = cant ? -R * 0.9 : 0;
  const plan = (a) => { if (p.shape === 'round') return 1; const n = p.shape === 'octagon' ? 8 : 4, s = TAU / n, m = ((a % s) + s) % s - s / 2; return Math.cos(s / 2) / Math.cos(m); };
  const lift = (q) => { const c = Math.cos(tilt), s = Math.sin(tilt), x = q[0] - (cant ? 0 : 0), y = q[1] - h; return [q[0] * c - y * s + (cant ? 0 : 0), h + q[0] * s + y * c, q[2]]; };
  void lift;
  const cx = cant ? 0 : 0, topY = h, T0 = (q) => { const c = Math.cos(tilt), s = Math.sin(tilt), x = q[0] - cx, y = q[1] - topY; return [cx + x * c - y * s, topY + x * s + y * c, q[2]]; };
  const B0 = b.M;
  if (cant) b.push(T.move(poleX, 0, 0));
  if (p.base === 'stone') b.revolve({ prof: [[0, 0], [0, p.baseR], [0.06, p.baseR], [0.08, p.baseR * 0.85], [0.08, 0]], axis: 'y', seg: L.cyl * 2, part: FP.stone, shade: 0.5, crease: 0.7, out: [0, 0.05, 0] });
  else if (p.base === 'ceramic') b.revolve({ prof: [[0, 0], [0, p.baseR * 0.8], [0.3, p.baseR], [0.34, p.baseR * 0.9], [0.34, 0]], axis: 'y', seg: L.cyl * 2, part: FP.ceramic, shade: 0.6, crease: 0.8, out: [0, 0.2, 0] });
  else for (let k = 0; k < 4; k++) { const a = TAU * k / 4 + 0.4; tubePath(b, { pts: [[0, 0.04, 0], [Math.cos(a) * p.baseR * 1.4, 0.02, Math.sin(a) * p.baseR * 1.4]], r: 0.02, sides: L.tube, part: FP.metal, sub: 1 }); }
  if (cant) b.pop();
  void B0;
  const bx = poleX;
  tubePath(b, { pts: [[bx, 0.06, 0], [bx, cant ? h + 0.05 : h - 0.02, 0]], r: 0.026, sides: L.tube, part: FP.metal, sub: 1 });
  if (cant) tubePath(b, { pts: [[bx, h + 0.05, 0], [bx + 0.35, h + 0.26, 0], [bx + R * 0.9, h + 0.04, 0]], r: 0.02, sides: L.tube, part: FP.metal, sub: 4 });
  const ox = cant ? bx + R * 0.9 : 0, oy = cant ? h + 0.04 : h;
  const pt = (rr, a) => { const f = plan(a) * rr * R, dy = -p.dome * Math.pow(rr, 1.6); return T0([ox + Math.cos(a) * f, oy + p.dome + dy, Math.sin(a) * f]); };
  b.grid(rings + 1, cols, (i, j) => pt(i / rings, TAU * j / cols), { closed: true, part: FP.fabric, shade: 0.5, crease: 0.9, out: [ox, oy - 5, 0] });
  const vN = cols;
  if (p.valance > 0.01 && L.fine) b.grid(3, vN, (i, j) => { const a = TAU * j / vN, sc = Math.abs(Math.sin(a * (p.shape === 'round' ? 16 : p.shape === 'octagon' ? 8 : 4) * 2)); const q = pt(1, a); return i === 0 ? q : T0([q[0] + (i === 1 ? 0 : 0), q[1] - p.valance * (i === 1 ? 0.55 : 1) * (0.7 + 0.3 * sc), q[2]]); }, { closed: true, part: FP.fabric2, shade: 0.5, crease: 0.9, out: [ox, oy - 5, 0] });
  if (L.fine) for (let k = 0; k < (p.shape === 'octagon' ? 8 : p.shape === 'square' ? 4 : 8); k++) { const a = TAU * k / (p.shape === 'octagon' ? 8 : p.shape === 'square' ? 4 : 8) + (p.shape === 'square' ? Math.PI / 4 : 0); tubePath(b, { pts: [pt(0.02, a), pt(0.5, a), pt(1, a)].map((q) => [q[0], q[1] - 0.012, q[2]]), r: 0.007, sides: 4, part: FP.metal, sub: 2 }); }
  b.revolve({ prof: [[0, 0], [0, 0.03], [0.04, 0.012], [0.06, 0]], axis: 'y', seg: 10, part: FP.accent, shade: 0.55, out: [0, 0.05, 0] });
  b.socket('top', [ox, oy, 0]);
  return b.finish();
}
const PAR = {
  [`${L4.milanese}, round parasol`]: { kind: 'centre', shape: 'round', r: 1.5, dome: 0.4, valance: 0.14, upholstery: 'outdoor-boucle', colorFabric: '#e8e0cf', base: 'stone', colorFrame: '#3a3d3f' },
  [`${L4.timber}, teak parasol`]: { kind: 'centre', shape: 'octagon', r: 1.4, dome: 0.32, valance: 0.12, upholstery: 'solution-dyed', colorFabric: '#e4dccb', colorAccent: '#8d9a8a', base: 'cross', colorFrame: '#a9763c', finish: 'stainless' },
  [`${L4.architectural}, cantilever parasol`]: { kind: 'cantilever', shape: 'square', r: 1.5, h: 2.5, dome: 0.08, valance: 0, tilt: 8, upholstery: 'solution-dyed', colorFabric: '#2f3438', base: 'stone', baseR: 0.4, colorFrame: '#d8d6d0' },
  [`${L4.playful}, scalloped parasol`]: { kind: 'centre', shape: 'round', r: 1.2, h: 2.3, dome: 0.5, valance: 0.2, upholstery: 'outdoor-weave', colorFabric: '#e9b45a', colorAccent: '#f0e4d2', base: 'ceramic', baseR: 0.3 },
};
export const parasol = familyOf({ id: 'furniture-designer-parasol', label: 'Designer parasols', tags: ['parasol', 'umbrella', 'garden umbrella', 'cantilever parasol', 'sunshade', 'patio umbrella', 'outdoor', 'garden', 'terrace', 'pool', 'villa', 'designer', 'luxury'], note: 'A parasol: centre pole or side-arm cantilever, round, octagon or square canopy with a scalloped valance, stone, cross or ceramic base, tilt.', slot: 'umbrella', schema: parSchema, build: buildParasol, presets: PAR, materials: outdoorRoles });
void plate; void column; void plinth; void stripW;
