// Designer storage and screens: sideboard (also the credenza, console, dresser and bedside), open shelving, and acoustic screens. Design language only.
import { Part, FP, T, TAU, lerp, num, int, en, col, rngOf, hash32, softBox, leg, cube, plinth, tubePath, plate, flutedPanel, dlod, familyOf, gUph, gFrame, LANGS, TOPS, rolesOf, topSpec, timberSpec } from './kit.js';

// ---------------------------------------------------------------- sideboard
export const sideSchema = {
  w: num(1.8, 0.4, 3.2, 'width', { unit: 'm', vary: 0.25 }), d: num(0.45, 0.25, 0.65, 'depth', { unit: 'm', vary: 0.2 }), h: num(0.75, 0.3, 1.2, 'height', { unit: 'm', vary: 0.2 }),
  bays: int(3, 1, 6, 'door columns', { vary: 0.3 }), drawerRows: int(0, 0, 4, 'rows of drawers instead of doors', { vary: 0.2 }), front: en('fluted', ['flat', 'fluted', 'leather', 'slatted', 'stone'], 'front: flat timber, fluted, leather panels, slats, or stone'),
  pull: en('brass-bar', ['brass-bar', 'brass-ring', 'knob', 'recess', 'none'], 'pull'), baseKind: en('legs', ['legs', 'plinth', 'floating', 'frame'], 'base: legs, a plinth, floating on a recessed foot, or a metal frame'), baseH: num(0.16, 0.04, 0.4, 'height of the base', { unit: 'm', vary: 0.3 }), legKind: en('taper', ['taper', 'peg', 'square', 'bronze-peg', 'block', 'hairpin'], 'leg type'),
  topMat: en('travertine', TOPS, 'top material'), colorTop: col('', 'top colour'), topT: num(0.03, 0.012, 0.07, 'top thickness', { unit: 'm', vary: 0.3 }), topOver: num(0.01, 0, 0.05, 'top overhang', { unit: 'm', vary: 0.3 }),
  ...gUph({ upholstery: 'leather-saddle', colorFabric: '#6b4426' }), ...gFrame(), stoneMat: en('travertine', ['marble', 'travertine', 'black-marble'], 'stone front'), colorStone: col('', 'stone colour'), seed: int(1, 0, 9999, 'variation seed', { vary: 0 }),
};
export function buildSide(p, lod) {
  const b = new Part(), L = dlod(lod, 1.0), w = p.w, d = p.d, h = p.h, base = p.baseKind === 'plinth' ? Math.min(p.baseH, 0.12) : p.baseH, t = p.topT, bodyY0 = base, bodyY1 = h - t, bh = bodyY1 - bodyY0, gap = 0.004, seg = L.seg + 16;
  b.box({ c: [0, (bodyY0 + bodyY1) / 2, 0], s: [w - 0.02, bh - 0.002, d - 0.07], round: 0.006, seg: 1, part: FP.wood, shade: 0.45 });
  plate(b, { w: w + p.topOver * 2, d: d + p.topOver * 2, t, y0: h - t, shape: 'rect', edge: 'eased', part: FP.top, seg });
  // ---- base
  if (p.baseKind === 'legs') for (const sx of [-1, 1]) for (const sz of [-1, 1]) leg(b, { kind: p.legKind, x: sx * (w / 2 - 0.07), z: sz * (d / 2 - 0.06), h: base, r: 0.026, part: FP.wood, cap: FP.accent, lean: [sx * 0.012, sz * 0.008], L });
  else if (p.baseKind === 'plinth') plinth(b, { w: w - 0.02, d: d - 0.02, h: base + 0.01, inset: 0.06, part: FP.frame });
  else if (p.baseKind === 'floating') plinth(b, { w: w * 0.8, d: d - 0.1, h: base + 0.01, inset: 0.0, part: FP.frame });
  else { for (const sx of [-1, 1]) tubePath(b, { pts: [[sx * (w / 2 - 0.05), 0.012, d / 2 - 0.06], [sx * (w / 2 - 0.05), 0.012, -d / 2 + 0.06], [sx * (w / 2 - 0.05), base, -d / 2 + 0.06], [sx * (w / 2 - 0.05), base, d / 2 - 0.06]], r: 0.012, sides: L.tube, part: FP.metal, sub: 3 }); }
  // ---- fronts
  const cols = p.drawerRows > 0 ? 1 : p.bays, rows = p.drawerRows > 0 ? p.drawerRows : 1, fw = (w - 0.04 - gap * (cols + 1)) / cols, fh = (bh - 0.02 - gap * (rows + 1)) / rows, fz = d / 2 - 0.02;
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    const cx = -w / 2 + 0.02 + gap * (c + 1) + fw * (c + 0.5), cy = bodyY0 + 0.01 + gap * (r + 1) + fh * (r + 0.5);
    if (p.front === 'fluted') flutedPanel(b, { c: [cx, cy, fz - 0.011], w: fw, h: fh, t: 0.022, n: Math.max(4, Math.round(fw / 0.032)), depth: 0.0065, part: FP.wood, L });
    else if (p.front === 'leather') softBox(b, { c: [cx, cy, fz - 0.008], s: [fw, fh, 0.026], e1: 0.35, e2: 0.2, part: FP.fabric, L, seam: L.fine ? (p.seam === 'none' ? 'topstitch' : p.seam) : 'none', crown: 0.004, wrinkle: 0.002, wseed: 5 + c + r * 3, level: 0.7, pr: 0.003 });
    else if (p.front === 'slatted') { const n = Math.max(3, Math.round(fw / 0.04)); b.box({ c: [cx, cy, fz - 0.03], s: [fw, fh, 0.01], round: 0.002, seg: 1, part: FP.fabric2, shade: 0.4 }); for (let k = 0; k < n; k++) b.box({ c: [cx - fw / 2 + (k + 0.5) * fw / n, cy, fz - 0.012], s: [fw / n * 0.72, fh, 0.026], round: 0.005, seg: 1, part: FP.wood, shade: 0.5 }); }
    else if (p.front === 'stone') b.box({ c: [cx, cy, fz - 0.009], s: [fw, fh, 0.024], round: 0.004, seg: 1, part: FP.stone, shade: 0.5 });
    else b.box({ c: [cx, cy, fz - 0.009], s: [fw, fh, 0.024], round: 0.005, seg: 1, part: FP.wood, shade: 0.5 });
    const px = p.drawerRows > 0 ? cx : cx + (c % 2 ? -1 : 1) * (fw / 2 - 0.04), py = p.drawerRows > 0 ? cy + fh * 0.2 : cy, pz = fz + 0.006;
    if (p.pull === 'brass-bar') { if (p.drawerRows > 0) b.box({ c: [px, py, pz + 0.012], s: [Math.min(0.4, fw * 0.4), 0.011, 0.014], round: 0.005, seg: 2, part: FP.accent, shade: 0.55 }); else b.box({ c: [px, py, pz + 0.012], s: [0.011, Math.min(0.28, fh * 0.35), 0.014], round: 0.005, seg: 2, part: FP.accent, shade: 0.55 }); }
    else if (p.pull === 'knob') b.at(T.move(px, py, pz), () => b.revolve({ prof: [[0, 0], [0, 0.011], [0.01, 0.017], [0.022, 0.014], [0.028, 0]], axis: 'z', seg: 12, part: FP.accent, shade: 0.55, out: [0, 0, 1] }));
    else if (p.pull === 'brass-ring') b.at(T.chain(T.move(px, py, pz + 0.004)), () => b.revolve({ prof: [[0, 0.02], [0.003, 0.0235], [0.006, 0.02], [0.003, 0.0165]], axis: 'z', seg: 20, part: FP.accent, shade: 0.55, out: [0, 0, 0.5] }));
    else if (p.pull === 'recess') b.box({ c: [px, cy + fh / 2 - 0.016, pz - 0.004], s: [fw * 0.6, 0.014, 0.004], round: 0.002, seg: 1, part: FP.frame, shade: 0.3 });
  }
  b.socket('top', [0, h, 0]);
  return b.finish();
}
const SIDE_P = {
  [`${LANGS.milanese}, sideboard`]: { w: 2.0, d: 0.48, h: 0.68, bays: 3, front: 'stone', stoneMat: 'travertine', baseKind: 'plinth', topMat: 'travertine', topOver: 0.0, pull: 'recess' },
  [`${LANGS.timber}, sideboard`]: { w: 1.9, d: 0.46, h: 0.82, bays: 3, front: 'flat', timber: 'walnut', baseKind: 'legs', legKind: 'bronze-peg', baseH: 0.2, topMat: 'walnut', pull: 'brass-ring', topOver: 0.015 },
  [`${LANGS.architectural}, credenza`]: { w: 2.4, d: 0.5, h: 0.7, bays: 4, front: 'leather', upholstery: 'leather-saddle', colorFabric: '#2d2a27', baseKind: 'frame', baseH: 0.18, metal: 'blackened-steel', topMat: 'black-marble', pull: 'none', topT: 0.02 },
  [`${LANGS.playful}, fluted sideboard`]: { w: 1.6, d: 0.45, h: 0.8, bays: 2, front: 'fluted', timber: 'ash', baseKind: 'floating', baseH: 0.14, topMat: 'lacquer', colorTop: '#d9613a', pull: 'knob', topOver: 0.01 },
};
const CONSOLE_P = {
  [`${LANGS.milanese}, console`]: { w: 1.3, d: 0.3, h: 0.78, bays: 2, front: 'flat', baseKind: 'floating', baseH: 0.2, topMat: 'travertine', pull: 'none', timber: 'oak' },
  [`${LANGS.timber}, console`]: { w: 1.3, d: 0.32, h: 0.84, bays: 1, drawerRows: 1, front: 'flat', timber: 'walnut', baseKind: 'legs', legKind: 'bronze-peg', baseH: 0.62, topMat: 'walnut', pull: 'brass-bar' },
  [`${LANGS.architectural}, console`]: { w: 1.5, d: 0.3, h: 0.8, bays: 1, drawerRows: 1, front: 'flat', baseKind: 'frame', baseH: 0.6, metal: 'blackened-steel', topMat: 'black-marble', topT: 0.02, pull: 'none' },
  [`${LANGS.playful}, console`]: { w: 1.2, d: 0.34, h: 0.8, bays: 2, front: 'fluted', timber: 'ash', baseKind: 'plinth', baseH: 0.1, topMat: 'marble', pull: 'knob' },
};
const DRESSER_P = {
  [`${LANGS.milanese}, dresser`]: { w: 1.5, d: 0.5, h: 0.9, drawerRows: 4, front: 'flat', timber: 'oak', baseKind: 'plinth', topMat: 'oak', pull: 'recess' },
  [`${LANGS.timber}, chest of drawers`]: { w: 1.2, d: 0.52, h: 1.0, drawerRows: 4, front: 'flat', timber: 'walnut', baseKind: 'legs', legKind: 'bronze-peg', baseH: 0.18, topMat: 'walnut', pull: 'brass-ring' },
  [`${LANGS.architectural}, tall chest`]: { w: 1.0, d: 0.5, h: 1.2, drawerRows: 5, front: 'leather', upholstery: 'leather-smooth', colorFabric: '#2d2a27', baseKind: 'frame', baseH: 0.16, metal: 'blackened-steel', topMat: 'black-marble', topT: 0.02, pull: 'none' },
  [`${LANGS.playful}, drawers`]: { w: 1.1, d: 0.48, h: 0.95, drawerRows: 3, front: 'fluted', timber: 'ash', baseKind: 'legs', legKind: 'peg', baseH: 0.2, topMat: 'lacquer', colorTop: '#3b7ea1', pull: 'knob' },
};
const BEDSIDE_P = {
  [`${LANGS.milanese}, bedside`]: { w: 0.5, d: 0.42, h: 0.42, drawerRows: 1, front: 'flat', timber: 'oak', baseKind: 'floating', baseH: 0.1, topMat: 'travertine', pull: 'recess' },
  [`${LANGS.timber}, bedside table`]: { w: 0.5, d: 0.4, h: 0.55, drawerRows: 2, front: 'flat', timber: 'walnut', baseKind: 'legs', legKind: 'bronze-peg', baseH: 0.2, topMat: 'walnut', pull: 'brass-ring' },
  [`${LANGS.architectural}, bedside`]: { w: 0.45, d: 0.4, h: 0.5, drawerRows: 1, front: 'leather', upholstery: 'leather-saddle', colorFabric: '#2d2a27', baseKind: 'frame', baseH: 0.2, metal: 'blackened-steel', topMat: 'black-marble', topT: 0.02, pull: 'none' },
  [`${LANGS.playful}, bedside`]: { w: 0.48, d: 0.4, h: 0.5, drawerRows: 1, front: 'fluted', timber: 'ash', baseKind: 'plinth', baseH: 0.08, topMat: 'lacquer', colorTop: '#d9613a', pull: 'knob' },
};
const slotMap = (o, s) => Object.fromEntries(Object.keys(o).map((k) => [k, s]));
export const sideboardFamily = familyOf({ id: 'furniture-designer-sideboard', label: 'Designer sideboards and consoles', tags: ['sideboard', 'credenza', 'console table', 'dresser', 'chest of drawers', 'bedside table', 'cabinet', 'storage', 'living room', 'dining room', 'bedroom', 'office', 'fluted', 'designer', 'luxury'], note: 'A designer sideboard, credenza, console, dresser or bedside: fluted, flat, leather, slatted or stone fronts, brass pulls, stone or timber tops on legs, a plinth, a frame or floating.', slot: 'console', schema: sideSchema, build: buildSide, presets: { ...SIDE_P, ...CONSOLE_P, ...DRESSER_P, ...BEDSIDE_P }, slots: { ...slotMap(SIDE_P, 'console'), ...slotMap(CONSOLE_P, 'console'), ...slotMap(DRESSER_P, 'dresser'), ...slotMap(BEDSIDE_P, 'bedside') } });
// the planner's other names for the sideboard:
sideboardFamily.slots[`${LANGS.architectural}, credenza`] = 'console';

// ---------------------------------------------------------------- shelving
const shelfSchema = {
  bays: int(3, 1, 6, 'bays', { vary: 0.3 }), levels: int(4, 2, 8, 'shelves', { vary: 0.3 }), bw: num(0.8, 0.4, 1.3, 'width of a bay', { unit: 'm', vary: 0.2 }), d: num(0.34, 0.2, 0.5, 'depth', { unit: 'm', vary: 0.2 }), h: num(1.9, 0.8, 2.6, 'height', { unit: 'm', vary: 0.15 }),
  frame: en('posts', ['posts', 'ladder', 'slab', 'grid'], 'frame: steel posts, a timber ladder, slab sides, or a cube grid'), shelfT: num(0.03, 0.012, 0.06, 'shelf thickness', { unit: 'm', vary: 0.3 }), back: en('open', ['open', 'panel', 'fluted'], 'back panel'), base: num(0.1, 0, 0.3, 'height off the floor', { unit: 'm', vary: 0.3 }),
  styling: num(0.6, 0, 1, 'books and objects on the shelves', { vary: 0.4 }), shelfMat: en('oak', ['oak', 'walnut', 'ash', 'ebonised', 'marble', 'travertine'], 'shelf material'),
  ...gUph({ colorFabric: '#8d7e68' }), ...gFrame(), seed: int(1, 0, 9999, 'which books and objects', { vary: 0 }),
};
function buildShelf(p, lod) {
  const b = new Part(), L = dlod(lod, 1.0), rng = rngOf(hash32('dshelf', p.seed)), W = p.bays * p.bw, d = p.d, h = p.h, y0 = p.base, t = p.shelfT, n = p.levels, post = p.frame === 'posts', stone = p.shelfMat === 'marble' || p.shelfMat === 'travertine';
  const shelfPart = stone ? FP.stone : FP.wood, ys = []; for (let i = 0; i < n; i++) ys.push(y0 + (h - y0 - t) * i / (n - 1));
  // ---- uprights
  for (let i = 0; i <= p.bays; i++) {
    const x = -W / 2 + i * p.bw, edge = i === 0 || i === p.bays;
    if (post) { for (const z of [-1, 1]) tubePath(b, { pts: [[x, 0, z * (d / 2 - 0.02)], [x, h, z * (d / 2 - 0.02)]], r: 0.0105, sides: L.tube, part: FP.metal, sub: 1 }); }
    else if (p.frame === 'ladder') { for (const z of [-1, 1]) b.box({ c: [x, h / 2, z * (d / 2 - 0.02)], s: [0.04, h, 0.03], round: 0.008, seg: 1, part: FP.wood, shade: 0.5 }); }
    else if (p.frame === 'slab' || p.frame === 'grid') b.box({ c: [x, h / 2, 0], s: [edge || p.frame === 'grid' ? 0.03 : 0.02, h, d], round: 0.005, seg: 1, part: FP.wood, shade: 0.5 });
  }
  if (post) for (let i = 0; i <= p.bays; i++) { const x = -W / 2 + i * p.bw; b.box({ c: [x, 0.01, 0], s: [0.04, 0.02, d], round: 0.005, seg: 1, part: FP.metal, shade: 0.4 }); }
  // ---- shelves, back, items
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < p.bays; k++) {
      const cx = -W / 2 + (k + 0.5) * p.bw, y = ys[i];
      plate(b, { w: p.bw - 0.012, d: d, t, y0: y, shape: 'rect', edge: 'eased', cx, part: stone ? FP.stone : FP.wood, seg: 24 });
      if (i < n - 1 && p.styling > 0.02 && L.fine) {
        const top = y + t, room = ys[i + 1] - top - 0.03, bayW = p.bw - 0.06;
        if (room < 0.12) continue;
        const roll = rng();
        if (roll < 0.45 * (0.4 + p.styling)) { let x = cx - bayW / 2 + 0.01; const lean = rng() < 0.3, nb = 3 + Math.floor(rng() * 6 * p.styling); for (let q = 0; q < nb; q++) { const bt = 0.02 + rng() * 0.035, bh2 = Math.min(room - 0.02, 0.18 + rng() * 0.16), bd = d * (0.6 + rng() * 0.25); if (x + bt > cx + bayW / 2 - 0.02) break; b.box({ c: [x + bt / 2, top + bh2 / 2, -d * 0.04 + (rng() - 0.5) * 0.01], s: [bt, bh2, bd], round: 0.003, seg: 1, part: [FP.book, FP.leather, FP.fabric2, FP.fabric][Math.floor(rng() * 4)], shade: 0.3 + rng() * 0.5 }); x += bt + 0.002; } void lean; }
        else if (roll < 0.8) { const r = 0.05 + rng() * 0.07, hv = Math.min(room - 0.02, 0.12 + rng() * 0.22), x = cx + (rng() - 0.5) * (bayW - 2 * r); b.at(T.move(x, top, (rng() - 0.5) * 0.06), () => b.revolve({ prof: [[0, 0], [0, r * 0.55], [hv * 0.35, r], [hv * 0.75, r * 0.72], [hv * 0.92, r * 0.34], [hv, r * 0.4], [hv, 0]], axis: 'y', seg: L.cyl, part: FP.ceramic, shade: 0.7, out: [0, hv / 2, 0] })); }
      }
    }
  }
  if (p.back !== 'open') for (let k = 0; k < p.bays; k++) { const cx = -W / 2 + (k + 0.5) * p.bw; if (p.back === 'fluted') flutedPanel(b, { c: [cx, (y0 + h) / 2, -d / 2 + 0.015], w: p.bw - 0.03, h: h - y0 - t, t: 0.018, n: Math.round(p.bw / 0.03), depth: 0.005, part: FP.wood, L }); else b.box({ c: [cx, (y0 + h) / 2, -d / 2 + 0.008], s: [p.bw - 0.03, h - y0 - t, 0.012], round: 0.002, seg: 1, part: FP.wood, shade: 0.45 }); }
  b.socket('top', [0, h, 0]);
  return b.finish();
}
const SHELF_P = {
  [`${LANGS.milanese}, shelving`]: { bays: 3, levels: 4, bw: 0.9, h: 1.8, frame: 'slab', back: 'panel', shelfMat: 'oak', shelfT: 0.035, base: 0.12, styling: 0.7 },
  [`${LANGS.timber}, bookcase`]: { bays: 3, levels: 5, bw: 0.85, h: 2.3, frame: 'ladder', back: 'open', shelfMat: 'walnut', timber: 'walnut', shelfT: 0.03, base: 0.0, styling: 1 },
  [`${LANGS.architectural}, shelving`]: { bays: 4, levels: 5, bw: 0.8, h: 2.0, frame: 'posts', back: 'open', shelfMat: 'ebonised', metal: 'blackened-steel', shelfT: 0.025, base: 0.06, styling: 0.5 },
  [`${LANGS.playful}, shelving`]: { bays: 2, levels: 4, bw: 0.7, h: 1.6, frame: 'grid', back: 'fluted', shelfMat: 'ash', timber: 'ash', shelfT: 0.03, base: 0.0, styling: 0.8 },
};
export const shelfFamily = familyOf({ id: 'furniture-designer-shelving', label: 'Designer shelving', tags: ['shelving', 'bookcase', 'shelves', 'shelf unit', 'library', 'storage', 'display shelf', 'living room', 'office', 'designer', 'luxury', 'books'], note: 'Designer open shelving: steel posts, timber ladder, slab or cube-grid frames, timber or stone shelves, fluted or panel backs, styled with books and vases.', slot: 'console', schema: shelfSchema, build: buildShelf, presets: SHELF_P, materials: (p) => { const r = rolesOf(p), k = p.shelfMat; r.wood = timberSpec(['oak', 'walnut', 'ash', 'ebonised'].includes(k) ? k : p.timber, p.colorWood); r.stone = topSpec(k === 'marble' ? 'marble' : 'travertine'); r.book = { id: 'painted-wood', overrides: { color: '#c9b79c' } }; return r; } });
shelfFamily.slots = Object.fromEntries(Object.keys(SHELF_P).map((k) => [k, 'shelf.dressing']));

// ---------------------------------------------------------------- acoustic screens
const screenSchema = {
  kind: en('freestanding', ['freestanding', 'folding', 'slat', 'desk'], 'a freestanding panel, a folding screen, a timber slat screen, or a desk screen'), w: num(1.6, 0.5, 3.0, 'width of the run', { unit: 'm', vary: 0.2 }), h: num(1.6, 0.35, 2.2, 'height', { unit: 'm', vary: 0.2 }), t: num(0.05, 0.03, 0.1, 'panel thickness', { unit: 'm', vary: 0.2 }), panels: int(1, 1, 5, 'panels', { vary: 0.3 }), fold: num(35, 10, 80, 'fold angle', { unit: 'deg', vary: 0.3 }),
  foot: en('blade', ['blade', 'tfoot', 'plinth', 'none'], 'foot'), lift: num(0.1, 0, 0.3, 'height off the floor', { unit: 'm', vary: 0.3 }), ...gUph({ upholstery: 'wool', colorFabric: '#a79d8a', wrinkle: 0.2, puff: 0.3 }), ...gFrame(), seed: int(1, 0, 9999, 'variation seed', { vary: 0 }),
};
function buildScreen(p, lod) {
  const b = new Part(), L = dlod(lod, 1.0), n = p.kind === 'folding' ? Math.max(3, p.panels) : p.kind === 'freestanding' || p.kind === 'desk' ? 1 : Math.max(1, p.panels), pw = p.w / n, ang = p.fold * Math.PI / 180, lift = p.kind === 'desk' ? 0 : p.lift, hh = p.h - lift, seam = L.fine ? p.seam : 'none';
  let x = -p.w / 2 * Math.cos(ang) * (p.kind === 'folding' ? 1 : 1), z = 0;
  for (let i = 0; i < n; i++) {
    const a = p.kind === 'folding' ? (i % 2 ? -ang : ang) : 0, cx = x + Math.cos(a) * pw / 2, cz = z + Math.sin(a) * pw / 2;
    b.at(T.chain(T.move(cx, lift + hh / 2, cz), T.rotY(-a)), () => {
      if (p.kind === 'slat') {
        const m = Math.max(6, Math.round(pw / 0.045));
        b.box({ c: [0, 0, -0.012], s: [pw - 0.02, hh - 0.04, 0.02], round: 0.003, seg: 1, part: FP.fabric, shade: 0.4 });
        for (let k = 0; k < m; k++) b.box({ c: [-pw / 2 + 0.012 + (k + 0.5) * (pw - 0.024) / m, 0, 0.012], s: [(pw - 0.024) / m * 0.66, hh, 0.028], round: 0.004, seg: 1, part: FP.wood, shade: 0.5 });
        b.box({ c: [0, hh / 2 + 0.01, 0], s: [pw, 0.025, 0.05], round: 0.008, seg: 1, part: FP.wood, shade: 0.5 });
      } else {
        b.box({ c: [0, 0, 0], s: [pw, hh, 0.018], round: 0.004, seg: 1, part: FP.wood, shade: 0.45 });
        softBox(b, { c: [0, 0, 0.012], s: [pw - 0.012, hh - 0.012, p.t], e1: 0.2 + 0.2 * p.puff, e2: 0.3, part: FP.fabric, L, seam, crown: 0.006 + 0.008 * p.puff, wrinkle: 0.004 * p.wrinkle, wseed: 3 + i, level: 0.9, crease: 0.9 });
        softBox(b, { c: [0, 0, -0.012], s: [pw - 0.012, hh - 0.012, p.t], e1: 0.2 + 0.2 * p.puff, e2: 0.3, part: FP.fabric2, L, seam: 'none', crown: 0.006, wseed: 9 + i, crease: 0.9 });
      }
      if (p.foot === 'blade' && p.kind !== 'desk') for (const s of [-1, 1]) b.box({ c: [s * (pw / 2 - 0.2), -hh / 2 - lift / 2, 0], s: [0.025, lift + 0.01, 0.4], round: 0.006, seg: 1, part: FP.metal, shade: 0.45 });
      if (p.foot === 'tfoot' && p.kind !== 'desk') for (const s of [-1, 1]) { b.box({ c: [s * (pw / 2 - 0.12), -hh / 2 - lift / 2, 0], s: [0.03, lift + 0.01, 0.03], round: 0.006, seg: 1, part: FP.metal, shade: 0.45 }); b.box({ c: [s * (pw / 2 - 0.12), -hh / 2 - lift + 0.008, 0], s: [0.04, 0.016, 0.45], round: 0.006, seg: 1, part: FP.metal, shade: 0.45 }); }
      if (p.foot === 'plinth' && p.kind !== 'desk') b.box({ c: [0, -hh / 2 - lift / 2, 0], s: [pw * 0.9, lift + 0.01, 0.16], round: 0.01, seg: 1, part: FP.frame, shade: 0.35 });
      if (p.kind === 'desk') for (const s of [-1, 1]) b.box({ c: [s * (pw / 2 - 0.15), -hh / 2 + 0.03, 0.03], s: [0.03, 0.06, 0.08], round: 0.008, seg: 1, part: FP.metal, shade: 0.45 });
    });
    x += Math.cos(a) * pw; z += Math.sin(a) * pw;
  }
  return b.finish();
}
const SCREEN_P = {
  [`${LANGS.milanese}, acoustic screen`]: { kind: 'freestanding', w: 1.8, h: 1.7, upholstery: 'boucle', colorFabric: '#cfc6b6', foot: 'plinth', lift: 0.06, puff: 0.7, seam: 'none' },
  [`${LANGS.timber}, folding screen`]: { kind: 'folding', w: 2.4, h: 1.8, panels: 4, fold: 28, upholstery: 'linen', colorFabric: '#bfb29a', timber: 'walnut', foot: 'none', lift: 0.05, seam: 'piping' },
  [`${LANGS.architectural}, slat screen`]: { kind: 'slat', w: 1.4, h: 2.0, panels: 1, timber: 'ebonised', upholstery: 'wool', colorFabric: '#2c2f33', foot: 'tfoot', lift: 0.1, seam: 'none' },
  [`${LANGS.playful}, soft screen`]: { kind: 'folding', w: 2.1, h: 1.5, panels: 3, fold: 40, upholstery: 'velvet', colorFabric: '#d9613a', foot: 'blade', lift: 0.08, puff: 1, seam: 'piping' },
  [`${LANGS.architectural}, desk screen`]: { kind: 'desk', w: 1.2, h: 0.45, upholstery: 'wool', colorFabric: '#3a4046', foot: 'blade', puff: 0.2, seam: 'none' },
};
export const screenFamily = familyOf({ id: 'furniture-designer-screen', label: 'Designer acoustic screens', tags: ['acoustic screen', 'partition', 'room divider', 'folding screen', 'privacy screen', 'office', 'felt panel', 'slat screen', 'desk screen', 'designer', 'luxury'], note: 'Acoustic screens and partitions: a freestanding felt panel, a folding screen, a timber slat screen or a desk screen, wrapped in boucle, linen, wool or velvet.', slot: 'partition', schema: screenSchema, build: buildScreen, presets: SCREEN_P });
