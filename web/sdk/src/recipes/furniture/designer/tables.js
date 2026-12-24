// Designer tables and work surfaces: dining, coffee and side, meeting, executive desk, bench desking, reception. Design language only, no product is copied.
import { Part, FP, T, TAU, lerp, clamp, num, int, en, col, rngOf, hash32, softBox, leg, cube, plinth, tubePath, plate, column, flutedPanel, dlod, familyOf, gUph, gFrame, LANGS, TOPS } from './kit.js';
import { lineSampler, sweep } from '../kit.js';

const TOPSET = TOPS;
const baseKinds = ['legs4', 'trestle', 'pedestal', 'twin-pedestal', 'slab', 'tripod', 'drum'];

// ---------------------------------------------------------------- dining, coffee, side and meeting tables: one builder, four sets of proportions
const tableSchema = (o = {}) => ({
  shape: en(o.shape ?? 'rect', ['rect', 'squircle', 'round', 'oval', 'boat', 'pebble'], 'top plan'), w: num(o.w ?? 2.0, 0.35, 5.2, 'length (or diameter)', { unit: 'm', vary: 0.25 }), d: num(o.d ?? 0.95, 0.3, 1.5, 'width', { unit: 'm', vary: 0.25 }), h: num(o.h ?? 0.75, 0.2, 1.1, 'height', { unit: 'm', vary: 0.1 }),
  topT: num(o.topT ?? 0.04, 0.012, 0.12, 'top thickness', { unit: 'm', vary: 0.3 }), edge: en(o.edge ?? 'eased', ['square', 'eased', 'bullnose', 'knife', 'soft'], 'edge profile (soft: a hand-rounded top arris over a small rounded underside)'), edgeR: num(o.edgeR ?? 0.012, 0.002, 0.06, 'edge radius: how round the top edge is', { unit: 'm', vary: 0.3 }), corner: num(o.corner ?? 0.03, 0, 0.3, 'corner radius of a rect top in plan', { unit: 'm', vary: 0.3 }), boards: num(o.boards ?? -1, -1, 0.5, 'a timber top: the width of the boards it is glued from (0: one piece, -1: as the timber comes)', { unit: 'm', vary: 0.3 }), topMat: en(o.topMat ?? 'oak', TOPSET, 'top material'), colorTop: col(o.colorTop ?? '', 'top colour (empty: the material\'s own)'),
  bookmatch: int(o.bookmatch ?? 0, 0, 1, 'a book-matched top in two leaves', { vary: 0 }),
  base: en(o.base ?? 'legs4', baseKinds, 'base: four legs, trestle, pedestal, twin pedestal, slab ends, tripod or a drum'), legKind: en(o.legKind ?? 'taper', ['taper', 'peg', 'square', 'bronze-peg', 'block', 'hairpin'], 'leg type'), legR: num(o.legR ?? 0.035, 0.01, 0.12, 'leg thickness (half-width)', { unit: 'm', vary: 0.25 }), legIn: num(o.legIn ?? 0.08, 0, 0.5, 'how far legs sit in from the corners', { unit: 'm', vary: 0.3 }), legFoot: num(o.legFoot ?? 0.5, 0.3, 1, 'leg taper: the foot as a share of the top', { vary: 0.2 }),
  baseMat: en(o.baseMat ?? 'wood', ['wood', 'metal', 'stone'], 'base material'), fluted: int(o.fluted ?? 0, 0, 1, 'fluted pedestal or slab', { vary: 0 }), shelf: int(o.shelf ?? 0, 0, 1, 'a lower shelf', { vary: 0 }), nest: int(o.nest ?? 0, 0, 2, 'nesting companions', { vary: 0 }), ports: int(o.ports ?? 0, 0, 6, 'meeting power and cable ports in the top', { vary: 0 }),
  ...gFrame(o), stoneMat: en(o.stoneMat ?? 'travertine', ['marble', 'travertine', 'black-marble'], 'stone for bases and shelves'), colorStone: col(o.colorStone ?? '', 'stone colour'), seed: int(1, 0, 9999, 'variation seed', { vary: 0 }),
});
const baseRole = (p) => (p.baseMat === 'metal' ? FP.metal : p.baseMat === 'stone' ? FP.stone : FP.wood);
function drawTable(b, p, L, ox = 0, oz = 0, k = 1, drop = 0) {
  const w = p.w * k, d = (p.shape === 'round' ? p.w : p.d) * k, h = p.h - drop, t = Math.min(p.topT, h * 0.3), y0 = h - t, role = baseRole(p), ins = p.legIn;
  const seg = L.seg + 24;
  b.at(T.move(ox, 0, oz), () => {
    if (p.bookmatch && p.shape === 'rect') for (const s of [-1, 1]) plate(b, { w: w / 2 - 0.0007, d, t, y0, shape: 'rect', edge: p.edge, edgeR: p.edgeR, rectR: 0.003, cx: s * (w / 4), seg, part: FP.top });
    else plate(b, { w, d, t, y0, shape: p.shape, edge: p.edge, edgeR: p.edgeR, rectR: p.corner, seg, part: FP.top });
    const lx = Math.max(0.05, w / 2 - ins - p.legR), lz = Math.max(0.05, d / 2 - ins - p.legR);
    switch (p.base) {
      case 'legs4': for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) leg(b, { kind: p.legKind, x: sx * lx * (p.shape === 'round' ? 0.72 : 1), z: sz * lz * (p.shape === 'round' ? 0.72 : 1), h: y0, r: p.legR, part: role, cap: FP.accent, lean: [sx * 0.015, sz * 0.015], L, foot: p.legFoot });
        if (p.shelf) plate(b, { w: w * 0.82, d: d * 0.78, t: 0.025, y0: y0 * 0.28, shape: p.shape === 'round' ? 'round' : 'squircle', edge: 'eased', part: p.baseMat === 'stone' ? FP.stone : FP.top, seg: L.seg }); break;
      case 'trestle': for (const s of [-1, 1]) { b.box({ c: [s * (w / 2 - 0.3 * Math.min(1, w)), y0 / 2, 0], s: [p.legR * 1.3, y0, d * 0.78], round: 0.01, seg: 2, part: role, shade: 0.5 }); b.box({ c: [s * (w / 2 - 0.3 * Math.min(1, w)), 0.03, 0], s: [p.legR * 1.8, 0.06, d * 0.84], round: 0.015, seg: 2, part: role, shade: 0.5 }); }
        b.box({ c: [0, y0 - 0.1, 0], s: [w * 0.62, 0.07, p.legR * 1.2], round: 0.012, seg: 2, part: role, shade: 0.5 }); break;
      case 'pedestal': { const r = Math.min(w, d) * 0.5, pr = r * 0.34; column(b, { prof: [[0, 0], [0, r * 0.66], [0.02, r * 0.7], [0.05, r * 0.6], [0.09, pr * 1.05], [y0 * 0.5, pr * 0.9], [y0 - 0.04, pr * 1.0], [y0 - 0.005, pr * 1.5], [y0, pr * 1.5], [y0, 0]], flutes: p.fluted && L.fine ? 18 : 0, depth: 0.02, seg: L.cyl * 2, part: role }); break; }
      case 'twin-pedestal': for (const s of [-1, 1]) { const cx = s * w * 0.27, r = Math.min(d * 0.42, 0.34); b.at(T.move(cx, 0, 0), () => column(b, { prof: [[0, 0], [0, r * 0.9], [0.02, r], [0.05, r * 0.78], [0.1, r * 0.4], [y0 - 0.05, r * 0.36], [y0 - 0.005, r * 0.6], [y0, r * 0.6], [y0, 0]], flutes: p.fluted && L.fine ? 16 : 0, depth: 0.016, seg: L.cyl * 2, part: role })); } break;
      case 'slab': for (const s of [-1, 1]) { const cx = s * (w / 2 - 0.34 * Math.min(1, w)); if (p.fluted && L.fine) flutedPanel(b, { c: [cx, y0 / 2, 0], w: 0.05 + p.legR, h: y0, t: d * 0.7, n: 0, part: role, L }); b.at(T.chain(T.move(cx, y0 / 2, 0), T.rotZ(s * 0.06)), () => b.box({ c: [0, 0, 0], s: [0.06 + p.legR * 0.8, y0, d * 0.62], round: 0.012, seg: 2, part: role, shade: 0.5 })); } break;
      case 'tripod': for (let i = 0; i < 3; i++) { const a = TAU * i / 3 + 0.5, r = Math.min(w, d) * 0.36; tubePath(b, { pts: [[Math.cos(a) * r, 0, Math.sin(a) * r], [Math.cos(a) * r * 0.3, y0 * 0.7, Math.sin(a) * r * 0.3], [Math.cos(a) * r * 0.12, y0, Math.sin(a) * r * 0.12]], r: p.legR * 0.55, sides: L.tube, part: role, sub: 3 }); } break;
      default: { const r = Math.min(w, d) * 0.4; b.revolve({ prof: [[0, 0], [0, r], [y0 * 0.5, r * 0.98], [y0 - 0.005, r * 0.96], [y0, r * 0.9], [y0, 0]], axis: 'y', seg: L.cyl * 2, part: role, shade: 0.5, crease: 0.7, out: [0, y0 / 2, 0] }); }
    }
    if (p.ports && w > 1.6) for (let i = 0; i < p.ports; i++) { const x = lerp(-w * 0.33, w * 0.33, p.ports > 1 ? i / (p.ports - 1) : 0.5); b.at(T.move(x, y0 + t + 0.0005, 0), () => { b.box({ c: [0, 0, 0], s: [0.11, 0.004, 0.16], round: 0.003, seg: 1, part: FP.frame, shade: 0.4 }); b.box({ c: [0, 0.0015, 0], s: [0.1, 0.004, 0.015], round: 0.001, seg: 1, part: FP.accent, shade: 0.55 }); }); }
  });
}
function buildTable(p, lod) {
  const b = new Part(), L = dlod(lod, 1.0);
  drawTable(b, p, L);
  for (let i = 0; i < p.nest; i++) drawTable(b, { ...p, nest: 0, shelf: 0, bookmatch: 0 }, L, (i + 1) * (p.w * 0.56 + 0.04) * 0.5 + p.w * 0.1, (i + 1) * (p.d * 0.42), 0.6 - 0.08 * i, 0.08 + 0.1 * i);
  b.socket('top', [0, p.h, 0]);
  return b.finish();
}
const T_ = (o) => o;
export const DINING = {
  [`${LANGS.milanese}, dining table`]: T_({ shape: 'boat', w: 2.6, d: 1.05, h: 0.74, topT: 0.04, edge: 'knife', topMat: 'travertine', base: 'slab', baseMat: 'stone', stoneMat: 'travertine', legR: 0.04 }),
  [`${LANGS.timber}, dining table`]: T_({ shape: 'rect', w: 2.4, d: 1.0, h: 0.75, topT: 0.045, edge: 'soft', edgeR: 0.018, corner: 0.07, boards: 0.32, topMat: 'oak', colorTop: '#b5814f', base: 'legs4', legKind: 'taper', legR: 0.045, legFoot: 0.68, legIn: 0.11, timber: 'oak', colorWood: '#b07a48' }),
  ['Walnut and bronze, dining table']: T_({ shape: 'rect', w: 2.4, d: 1.0, h: 0.75, topT: 0.035, edge: 'eased', topMat: 'walnut', base: 'legs4', legKind: 'bronze-peg', legR: 0.04, legIn: 0.07, timber: 'walnut' }),
  [`${LANGS.architectural}, dining table`]: T_({ shape: 'rect', w: 2.8, d: 1.1, h: 0.74, topT: 0.025, edge: 'square', topMat: 'black-marble', bookmatch: 1, base: 'trestle', baseMat: 'metal', metal: 'blackened-steel', legR: 0.03 }),
  [`${LANGS.playful}, round dining table`]: T_({ shape: 'round', w: 1.5, d: 1.5, h: 0.74, topT: 0.04, edge: 'bullnose', topMat: 'marble', base: 'pedestal', baseMat: 'stone', stoneMat: 'marble', fluted: 1 }),
};
export const COFFEE = {
  [`${LANGS.milanese}, coffee table`]: T_({ shape: 'pebble', w: 1.1, d: 0.75, h: 0.34, topT: 0.05, edge: 'bullnose', topMat: 'travertine', base: 'drum', baseMat: 'stone', stoneMat: 'travertine', legR: 0.04 }),
  [`${LANGS.timber}, coffee table`]: T_({ shape: 'rect', w: 1.1, d: 0.6, h: 0.4, topT: 0.03, edge: 'eased', topMat: 'walnut', base: 'legs4', legKind: 'bronze-peg', legR: 0.028, legIn: 0.05, shelf: 1, timber: 'walnut' }),
  [`${LANGS.architectural}, coffee table`]: T_({ shape: 'squircle', w: 0.95, d: 0.95, h: 0.36, topT: 0.02, edge: 'square', topMat: 'glass', base: 'tripod', baseMat: 'metal', metal: 'brushed-steel', legR: 0.04, nest: 1 }),
  [`${LANGS.playful}, nesting tables`]: T_({ shape: 'round', w: 0.85, d: 0.85, h: 0.38, topT: 0.035, edge: 'bullnose', topMat: 'lacquer', colorTop: '#d9613a', base: 'pedestal', baseMat: 'metal', metal: 'aged-brass', nest: 2 }),
};
export const SIDE = {
  [`${LANGS.milanese}, side table`]: T_({ shape: 'round', w: 0.45, d: 0.45, h: 0.5, topT: 0.04, edge: 'bullnose', topMat: 'travertine', base: 'drum', baseMat: 'stone', stoneMat: 'travertine' }),
  [`${LANGS.timber}, side table`]: T_({ shape: 'squircle', w: 0.5, d: 0.5, h: 0.55, topT: 0.025, edge: 'eased', topMat: 'walnut', base: 'legs4', legKind: 'bronze-peg', legR: 0.022, legIn: 0.04, timber: 'walnut' }),
  [`${LANGS.architectural}, side table`]: T_({ shape: 'round', w: 0.42, d: 0.42, h: 0.52, topT: 0.015, edge: 'square', topMat: 'black-marble', base: 'tripod', baseMat: 'metal', metal: 'blackened-steel', legR: 0.032 }),
  [`${LANGS.playful}, side table`]: T_({ shape: 'pebble', w: 0.5, d: 0.42, h: 0.46, topT: 0.04, edge: 'bullnose', topMat: 'marble', base: 'pedestal', baseMat: 'stone', stoneMat: 'marble', fluted: 1 }),
};
export const MEETING = {
  [`${LANGS.milanese}, meeting table`]: T_({ shape: 'boat', w: 3.6, d: 1.3, h: 0.74, topT: 0.04, edge: 'knife', topMat: 'oak', base: 'slab', baseMat: 'wood', ports: 4, legR: 0.05 }),
  [`${LANGS.timber}, boardroom table`]: T_({ shape: 'rect', w: 4.2, d: 1.4, h: 0.75, topT: 0.045, edge: 'eased', topMat: 'walnut', base: 'twin-pedestal', baseMat: 'wood', timber: 'walnut', ports: 6, fluted: 1 }),
  [`${LANGS.architectural}, meeting table`]: T_({ shape: 'rect', w: 3.2, d: 1.2, h: 0.74, topT: 0.025, edge: 'square', topMat: 'laminate', colorTop: '#2b2b2b', base: 'trestle', baseMat: 'metal', metal: 'blackened-steel', ports: 4 }),
  [`${LANGS.playful}, round meeting table`]: T_({ shape: 'round', w: 1.6, d: 1.6, h: 0.74, topT: 0.04, edge: 'bullnose', topMat: 'lacquer', colorTop: '#3b7ea1', base: 'pedestal', baseMat: 'metal', metal: 'chrome', ports: 0 }),
};
const mk = (id, label, tags, note, slot, schemaO, presets, slots) => familyOf({ id, label, tags, note, slot, slots, schema: tableSchema(schemaO), build: buildTable, presets });
export const diningTable = mk('furniture-designer-dining-table', 'Designer dining tables', ['dining table', 'table', 'dining room', 'marble', 'travertine', 'timber', 'pedestal', 'trestle', 'designer', 'luxury', 'book-matched'], 'A designer dining table: rect, boat, round or pebble tops in timber, marble or travertine on trestle, slab, pedestal or tapered bronze-capped legs.', 'dining-table', {}, DINING);
export const coffeeTable = mk('furniture-designer-coffee-table', 'Designer coffee and side tables', ['coffee table', 'side table', 'nesting tables', 'occasional table', 'living room', 'marble', 'travertine', 'glass', 'designer', 'luxury', 'drum', 'pedestal'], 'A designer coffee or side table: pebble, round or squircle tops in stone, glass, timber or lacquer, drum, tripod, pedestal or bronze-capped legs, optional nest.', 'coffee-table', { w: 1.1, d: 0.7, h: 0.38 }, { ...COFFEE, ...SIDE }, { ...Object.fromEntries(Object.keys(COFFEE).map((k) => [k, 'coffee-table'])), ...Object.fromEntries(Object.keys(SIDE).map((k) => [k, 'side-table'])) });
export const meetingTable = mk('furniture-designer-meeting-table', 'Designer meeting tables', ['meeting table', 'boardroom table', 'conference table', 'office', 'table', 'designer', 'luxury'], 'A designer meeting or boardroom table: long boat or rectangular tops with cable ports on slab, twin-pedestal or trestle bases.', 'dining-table', { w: 3.4, d: 1.3 }, MEETING);

// ---------------------------------------------------------------- executive desk
const deskSchema = {
  w: num(1.8, 1.2, 2.8, 'desk width', { unit: 'm', vary: 0.2 }), d: num(0.9, 0.6, 1.1, 'desk depth', { unit: 'm', vary: 0.2 }), h: num(0.74, 0.68, 0.78, 'height', { unit: 'm', vary: 0.05 }), topT: num(0.035, 0.015, 0.07, 'top thickness', { unit: 'm', vary: 0.3 }),
  topMat: en('walnut', TOPSET, 'top material'), colorTop: col('', 'top colour'), edge: en('eased', ['square', 'eased', 'bullnose', 'knife'], 'edge'),
  form: en('pedestal', ['pedestal', 'twin-pedestal', 'panel-legs', 'sled'], 'desk form: one drawer pedestal, two, a panel-and-modesty-screen, or a metal sled'),
  drawers: int(3, 0, 5, 'drawers in a pedestal', { vary: 0.3 }), pull: en('brass-bar', ['brass-bar', 'recess', 'knob', 'none'], 'pull'), inlay: int(1, 0, 1, 'a leather writing inlay', { vary: 0 }), returnDesk: int(0, 0, 1, 'a return (an L-shaped desk)', { vary: 0 }),
  legKind: en('taper', ['taper', 'peg', 'square', 'bronze-peg', 'block'], 'leg type'), ...gUph({ upholstery: 'leather-saddle', colorFabric: '#6b4426' }), ...gFrame(), seed: int(1, 0, 9999, 'variation seed', { vary: 0 }),
};
function drawPed(b, p, L, cx, w, d, hh) {
  const n = Math.max(1, p.drawers), gap = 0.006, ph = hh - 0.07, dh = (ph - gap * (n + 1)) / n;
  b.box({ c: [cx, 0.035 + ph / 2 + 0.0, 0], s: [w, ph, d - 0.04], round: 0.008, seg: 1, part: FP.wood, shade: 0.5 });
  plinth(b, { w, d: d - 0.1, h: 0.06, inset: 0.03, cz: 0, part: FP.frame });
  for (let i = 0; i < p.drawers; i++) {
    const y = 0.07 + gap + dh / 2 + i * (dh + gap);
    b.box({ c: [cx, y, (d - 0.04) / 2 + 0.002], s: [w - 0.03, dh, 0.022], round: 0.006, seg: 1, part: FP.wood, shade: 0.55 });
    if (p.pull === 'brass-bar') b.box({ c: [cx, y + dh * 0.2, (d - 0.04) / 2 + 0.03], s: [w * 0.45, 0.011, 0.014], round: 0.005, seg: 2, part: FP.accent, shade: 0.55 });
    else if (p.pull === 'knob') b.revolve({ prof: [[0, 0], [0, 0.012], [0.012, 0.016], [0.02, 0.014], [0.026, 0]], axis: 'z', seg: 12, part: FP.accent, shade: 0.55, out: [0, 0, 0.5] });
    else if (p.pull === 'recess') b.box({ c: [cx, y + dh / 2 - 0.012, (d - 0.04) / 2 + 0.014], s: [w * 0.7, 0.012, 0.004], round: 0.002, seg: 1, part: FP.frame, shade: 0.3 });
  }
}
function buildDesk(p, lod) {
  const b = new Part(), L = dlod(lod, 1.0), w = p.w, d = p.d, t = p.topT, y0 = p.h - t, seg = L.seg + 24;
  const ped = 0.5;
  plate(b, { w, d, t, y0, shape: 'rect', edge: p.edge, part: FP.top, seg });
  if (p.inlay) b.at(T.move(0, y0 + t + 0.0005, 0.02), () => softBox(b, { c: [0, 0.002, 0], s: [Math.min(0.9, w * 0.5), 0.006, d * 0.5], e1: 0.4, e2: 0.2, part: FP.leather, L, seam: L.fine ? 'topstitch' : 'none', level: 0.7, pr: 0.002 }));
  if (p.form === 'pedestal' || p.form === 'twin-pedestal') {
    drawPed(b, p, L, w / 2 - ped / 2 - 0.05, ped, d, y0);
    if (p.form === 'twin-pedestal') drawPed(b, p, L, -(w / 2 - ped / 2 - 0.05), ped, d, y0);
    else { leg(b, { kind: p.legKind, x: -(w / 2 - 0.08), z: d / 2 - 0.08, h: y0, r: 0.035, part: FP.wood, cap: FP.accent, L }); leg(b, { kind: p.legKind, x: -(w / 2 - 0.08), z: -(d / 2 - 0.08), h: y0, r: 0.035, part: FP.wood, cap: FP.accent, L }); }
    b.box({ c: [0, y0 - 0.15, -d / 2 + 0.03], s: [w - ped * 2 - 0.1, 0.3, 0.018], round: 0.006, seg: 1, part: FP.wood, shade: 0.5 });
  } else if (p.form === 'panel-legs') {
    for (const s of [-1, 1]) b.box({ c: [s * (w / 2 - 0.1), y0 / 2, 0], s: [0.04, y0, d * 0.8], round: 0.008, seg: 1, part: FP.wood, shade: 0.5 });
    b.box({ c: [0, y0 - 0.17, -d * 0.36], s: [w - 0.2, 0.34, 0.022], round: 0.006, seg: 1, part: FP.wood, shade: 0.5 });
  } else for (const s of [-1, 1]) tubePath(b, { pts: [[s * (w / 2 - 0.08), 0.012, d * 0.36], [s * (w / 2 - 0.08), 0.012, -d * 0.36], [s * (w / 2 - 0.08), y0 - 0.02, -d * 0.36], [s * (w / 2 - 0.08), y0 - 0.02, d * 0.36]], r: 0.016, sides: L.tube, part: FP.metal, sub: 4 });
  if (p.returnDesk) { const rw = 1.2, rd = 0.5; plate(b, { w: rd, d: rw, t, y0: y0 - 0.02, shape: 'rect', edge: p.edge, cx: w / 2 + rd / 2 - 0.2, cz: d / 2 + rw / 2 - 0.35, part: FP.top, seg: L.seg }); for (const sx of [-1, 1]) for (const sz of [-1, 1]) leg(b, { kind: p.legKind, x: w / 2 + rd / 2 - 0.2 + sx * (rd / 2 - 0.05), z: d / 2 + rw / 2 - 0.35 + sz * (rw / 2 - 0.06), h: y0 - 0.02, r: 0.03, part: FP.wood, cap: FP.accent, L }); }
  b.socket('top', [0, p.h, 0]);
  return b.finish();
}
export const DESK = {
  [`${LANGS.milanese}, executive desk`]: { w: 2.0, d: 0.95, topMat: 'travertine', edge: 'knife', form: 'panel-legs', inlay: 0, pull: 'none' },
  [`${LANGS.timber}, executive desk`]: { w: 2.0, d: 0.95, topMat: 'walnut', form: 'twin-pedestal', drawers: 3, pull: 'brass-bar', timber: 'walnut', inlay: 1, legKind: 'bronze-peg' },
  [`${LANGS.architectural}, desk`]: { w: 1.8, d: 0.85, topMat: 'black-marble', topT: 0.02, edge: 'square', form: 'sled', metal: 'blackened-steel', inlay: 0 },
  [`${LANGS.playful}, writing desk`]: { w: 1.4, d: 0.7, topMat: 'lacquer', colorTop: '#d9613a', edge: 'bullnose', form: 'pedestal', drawers: 2, pull: 'knob', timber: 'ash', inlay: 0, returnDesk: 0, legKind: 'peg' },
};
export const deskFamily = familyOf({ id: 'furniture-designer-desk', label: 'Designer desks', tags: ['desk', 'executive desk', 'writing desk', 'office', 'work table', 'pedestal desk', 'designer', 'luxury', 'drawers', 'leather inlay'], note: 'An executive or writing desk: one or two drawer pedestals, panel legs or a metal sled, brass pulls, a leather writing inlay and an optional return.', slot: 'desk', schema: deskSchema, build: buildDesk, presets: DESK });

// ---------------------------------------------------------------- bench desking
const benchSchema = {
  units: int(3, 1, 6, 'desks along the bench', { vary: 0.3 }), rows: int(2, 1, 2, 'one row, or two facing', { vary: 0 }), dw: num(1.4, 1.2, 1.8, 'width of one desk', { unit: 'm', vary: 0.15 }), dd: num(0.75, 0.6, 0.9, 'depth of one desk', { unit: 'm', vary: 0.15 }), h: num(0.74, 0.7, 0.76, 'height', { unit: 'm', vary: 0.03 }), topT: num(0.025, 0.015, 0.04, 'top thickness', { unit: 'm', vary: 0.2 }),
  screenH: num(0.4, 0, 0.6, 'acoustic screen height above the desks', { unit: 'm', vary: 0.3 }), spine: int(1, 0, 1, 'a power and cable spine', { vary: 0 }), foot: en('a-frame', ['a-frame', 'panel', 'sled'], 'end frame'),
  topMat: en('laminate', TOPSET, 'top material'), colorTop: col('#d8d4cb', 'top colour'), ...gUph({ upholstery: 'wool', colorFabric: '#8a9a96' }), ...gFrame(), seed: int(1, 0, 9999, 'variation seed', { vary: 0 }),
};
function buildBench(p, lod) {
  const b = new Part(), L = dlod(lod, 1.0), n = p.units, W = n * p.dw, t = p.topT, y0 = p.h - t, gap = p.rows === 2 ? 0.03 : 0, rows = p.rows === 2 ? [-1, 1] : [1], seg = L.seg;
  for (const r of rows) {
    const cz = r * (p.dd / 2 + gap / 2 + 0.0);
    for (let i = 0; i < n; i++) plate(b, { w: p.dw - 0.006, d: p.dd, t, y0, shape: 'rect', edge: 'eased', cx: -W / 2 + (i + 0.5) * p.dw, cz, part: FP.top, seg: Math.max(24, seg >> 1) });
  }
  const zs = p.rows === 2 ? p.dd + gap / 2 : p.dd / 2;
  for (let i = 0; i <= n; i++) {
    const x = -W / 2 + i * p.dw + (i === 0 ? 0.05 : i === n ? -0.05 : 0);
    for (const r of rows) {
      const zc = r * (p.dd / 2 + gap / 2), z0 = r * (gap / 2 + 0.04), z1 = r * (p.dd - 0.05 + gap / 2);
      if (p.foot === 'panel') b.box({ c: [x, y0 / 2, zc], s: [0.025, y0, p.dd - 0.1], round: 0.006, seg: 1, part: FP.metal, shade: 0.5 });
      else if (p.foot === 'sled') tubePath(b, { pts: [[x, 0.012, z1], [x, 0.012, z0], [x, y0 - 0.015, z0], [x, y0 - 0.015, z1]], r: 0.014, sides: L.tube, part: FP.metal, sub: 3 });
      else { tubePath(b, { pts: [[x, 0.012, z1 * 1.04], [x, y0 - 0.01, z0]], r: 0.016, sides: L.tube, part: FP.metal, sub: 1 }); tubePath(b, { pts: [[x, 0.012, z0 * 1.04 - r * 0.0], [x, y0 - 0.01, z1]], r: 0.016, sides: L.tube, part: FP.metal, sub: 1 }); }
    }
  }
  if (p.spine) b.box({ c: [0, y0 - 0.05, 0], s: [W - 0.12, 0.1, 0.1], round: 0.015, seg: 1, part: FP.metal, shade: 0.45 });
  if (p.screenH > 0.05) for (const r of rows) for (let i = 0; i < n; i++) softBox(b, { c: [-W / 2 + (i + 0.5) * p.dw, y0 + t + p.screenH / 2 + 0.0, r * (p.rows === 2 ? gap / 2 + 0.07 : -p.dd / 2 + 0.04)], s: [p.dw - 0.06, p.screenH, 0.04], e1: 0.2, e2: 0.35, part: FP.fabric, L, seam: 'none', crown: 0.003, wrinkle: 0.003 * 2, wseed: i + 3 * (r + 2), crease: 0.9 });
  b.socket('top', [0, p.h, 0]);
  return b.finish();
}
export const BENCH = {
  [`${LANGS.milanese}, bench desking`]: { units: 3, foot: 'panel', screenH: 0.45, upholstery: 'wool', colorFabric: '#bdb4a2', topMat: 'oak', colorTop: '' },
  [`${LANGS.timber}, bench desking`]: { units: 3, foot: 'sled', screenH: 0.3, upholstery: 'wool', colorFabric: '#5f6b58', topMat: 'walnut', colorTop: '', metal: 'aged-brass' },
  [`${LANGS.architectural}, bench desking`]: { units: 4, foot: 'a-frame', screenH: 0.4, upholstery: 'wool', colorFabric: '#3a4046', topMat: 'laminate', colorTop: '#e5e3de', metal: 'blackened-steel' },
  [`${LANGS.playful}, bench desking`]: { units: 2, foot: 'a-frame', screenH: 0.5, upholstery: 'velvet', colorFabric: '#d9613a', topMat: 'laminate', colorTop: '#f0e8d8', metal: 'chrome' },
};
export const benchFamily = familyOf({ id: 'furniture-designer-bench-desk', label: 'Designer bench desking', tags: ['bench desk', 'desking', 'office desks', 'open plan', 'workstation', 'office', 'desk', 'acoustic screen', 'designer'], note: 'Bench desking: a run of desks in one or two facing rows on shared end frames, with a cable spine and acoustic screens.', slot: 'desk', schema: benchSchema, build: buildBench, presets: BENCH });

// ---------------------------------------------------------------- reception desk
const recSchema = {
  w: num(3.2, 1.6, 6, 'length along the front', { unit: 'm', vary: 0.2 }), d: num(0.8, 0.6, 1.1, 'depth', { unit: 'm', vary: 0.2 }), bend: num(0.4, 0, 1, 'curve of the counter (0 straight, 1 a half-round)', { vary: 0.4 }), h: num(1.08, 0.95, 1.15, 'height of the raised ledge', { unit: 'm', vary: 0.05 }),
  front: en('fluted', ['fluted', 'smooth', 'stone'], 'the front panel'), ledge: en('travertine', TOPSET, 'the ledge and worktop'), colorTop: col('', 'ledge colour'), flutes: int(36, 8, 80, 'flutes across the front', { vary: 0.2 }), ledgeW: num(0.36, 0.2, 0.5, 'visitor ledge depth', { unit: 'm', vary: 0.2 }),
  ...gUph(), ...gFrame({ timber: 'oak' }), stoneMat: en('travertine', ['marble', 'travertine', 'black-marble'], 'stone front'), colorStone: col('', 'stone colour'), seed: int(1, 0, 9999, 'variation seed', { vary: 0 }),
};
function buildReception(p, lod) {
  const b = new Part(), L = dlod(lod, 1.0), th = p.bend * Math.PI * 0.95, R = th > 0.01 ? p.w / th : 1e9, N = L.fine === 2 ? 220 : L.fine === 1 ? 90 : 24, pts = [];
  for (let k = 0; k <= 60; k++) { const u = k / 60 - 0.5, a = u * th; pts.push(R > 1e8 ? [u * p.w, 0] : [R * Math.sin(a), -R * (1 - Math.cos(a))]); }
  const S = lineSampler(pts).every(p.w / N), D = p.d, lw = p.ledgeW, y1 = p.h, work = 0.76;
  const front = p.front === 'stone' ? FP.stone : FP.wood, flute = (i) => (p.front === 'fluted' ? 0.012 * Math.pow(Math.abs(Math.sin(Math.PI * (i / (S.length - 1)) * p.flutes)), 0.6) : 0);
  const sec = (i) => { const f = flute(i), u1 = D / 2 - 0.03 + f; return [[-D / 2, 0.07], [u1, 0.07], [u1, y1 - 0.06], [D / 2 + 0.02, y1 - 0.06], [D / 2 + 0.02, y1], [D / 2 - lw, y1], [D / 2 - lw, work], [-D / 2, work]]; };
  sweep(b, S, sec, { part: (c) => (c.j === 1 ? front : c.j >= 2 && c.j <= 4 ? FP.top : c.j === 5 || c.j === 6 ? FP.top : FP.wood), shade: 0.5, crease: 0.5, caps: true });
  sweep(b, S, [[-D / 2 + 0.01, 0.0], [D / 2 - 0.05, 0.0], [D / 2 - 0.05, 0.07], [-D / 2 + 0.01, 0.07]], { part: FP.frame, shade: 0.35, crease: 0.5, caps: true });
  b.socket('top', [0, y1, 0]).socket('front', [0, 0, D / 2 + 0.3]);
  return b.finish();
}
export const RECEPTION = {
  [`${LANGS.milanese}, reception desk`]: { w: 3.4, bend: 0.55, front: 'stone', stoneMat: 'travertine', ledge: 'travertine', flutes: 30 },
  [`${LANGS.timber}, reception desk`]: { w: 3.0, bend: 0.0, front: 'fluted', timber: 'walnut', ledge: 'walnut', flutes: 44 },
  [`${LANGS.architectural}, reception desk`]: { w: 4.0, bend: 0.0, front: 'smooth', timber: 'ebonised', ledge: 'black-marble', flutes: 20 },
  [`${LANGS.playful}, reception desk`]: { w: 2.8, bend: 1.0, front: 'fluted', timber: 'ash', ledge: 'marble', flutes: 52, d: 0.9 },
};
export const receptionFamily = familyOf({ id: 'furniture-designer-reception-desk', label: 'Designer reception desks', tags: ['reception desk', 'reception', 'front desk', 'counter', 'lobby', 'office', 'fluted', 'curved counter', 'designer', 'luxury'], note: 'A reception desk: a straight or curved counter swept along a line, a fluted, smooth or stone front, a visitor ledge in stone or timber.', slot: 'desk', schema: recSchema, build: buildReception, presets: RECEPTION, materials: (p) => { const r = rolesOf1(p); r.top = topSpecOf(p.ledge, p.colorTop); return r; } });
import { rolesOf as rolesOf1, topSpec as topSpecOf } from './kit.js';
