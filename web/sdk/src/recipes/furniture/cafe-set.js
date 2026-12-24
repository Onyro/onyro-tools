// Cafe sets: a table with one to four chairs, left the way people leave them, with an optional parasol through the table. A component of the table and seat families: their own draw() into one Part, so a set is one placeable piece with one mesh per material role. Paris (two chairs side by side facing the street), a Greek taverna, a garden.
import { Part, FP, T, TAU, lerp, clamp, num, int, en, col, rngOf, hash32, defaultsOf, validateWith, variantWith, lodOf, band, surface } from './kit.js';
import seat from './seat.js';
import table from './table.js';

export const TABLES = ['bistro table', 'cafe table, square', 'taverna table', 'garden table, teak'];
export const CHAIRS = ['bistro chair, bentwood', 'cafe chair, Parisian rattan', 'folding cafe chair, green', 'taverna chair, blue', 'country chair, rush seat', 'dining chair, oak'];

export const schema = {
  table:   en('bistro table', TABLES, 'the table (a preset of the table family)'),
  chair:   en('bistro chair, bentwood', CHAIRS, 'the chairs (a preset of the seat family)'),
  chairs:  int(2, 1, 4, 'how many chairs', { vary: 0 }),
  layout:  en('around', ['around', 'facing out'], 'around the table, or side by side facing the street'),
  pull:    num(0.35, 0, 1, 'lived-in: chairs pulled out and turned', { vary: 0.5 }),
  parasol: en('none', ['none', 'parasol'], 'a parasol through the table'),
  canopyR: num(1.2, 0.8, 1.7, 'parasol radius', { unit: 'm', vary: 0.1 }),
  canopy:  en('plain', ['plain', 'gores', 'valance'], 'the parasol cloth: plain, alternating panels, or plain with a contrasting valance'),
  colorCanopy:  col('#ece5d4', 'the parasol'),
  colorCanopy2: col('#2f5f8a', 'the parasol\'s second colour'),
  poleMat: en('wood', ['wood', 'aluminium'], 'the parasol pole'),
  age:     num(0.3, 0, 1, 'age of the whole set', { vary: 0.4 }),
  care:    num(0.7, 0, 1, 'care: 1 kept, 0 let go', { vary: 0.3 }),
  seed:    int(1, 1, 999, 'which one of many', { vary: 0 }),
};
export const meta = { id: 'furniture-cafe-set', label: 'Cafe sets', family: 'furniture', tags: ['cafe set', 'cafe', 'bistro', 'terrace', 'table and chairs', 'parasol', 'taverna', 'outdoor', 'seating'], note: 'A table with one to four chairs, arranged as people leave them, with an optional parasol.' };

const tableOf = (p) => table.validate({ ...table.PRESETS[p.table], age: p.age, care: p.care });
const chairOf = (p, i) => seat.validate({ ...seat.PRESETS[p.chair], age: p.age, care: p.care, seed: 1 + ((p.seed * 7 + i * 13) % 998) });
export const materials = (p) => ({ ...table.materials(tableOf(p)), ...seat.materials(chairOf(p, 0)), canopy: surface('fabric', p.colorCanopy, p.age * 0.6, p.care), canopy2: surface('fabric', p.colorCanopy2, p.age * 0.6, p.care),
  pole: p.poleMat === 'wood' ? surface('wood', '#a8794c', p.age, p.care) : surface('aluminium', '#c8c8c8', p.age, p.care) });

/** the parasol: a pole through the table, a weighted foot, ribs and stretchers, a cloth of eight gores sagging between the ribs (both faces), an optional valance */
function parasol(b, p, K, rng) {
  const R = p.canopyR, H = 2.25 + R * 0.12, drop = 0.26 + R * 0.08, gores = 8, sub = K.seg >= 40 ? 5 : K.seg >= 24 ? 3 : 2, cols = gores * sub, rows = Math.max(4, K.rings >> 1), PO = FP.pole, tilt = (rng() - 0.5) * 0.04;
  b.at(T.rotZ(tilt), () => {
    b.tube({ pts: [[0, 0.04, 0], [0, H + 0.06, 0]], r: 0.019, sides: K.tube, part: PO, shade: 0.5, caps: true });
    b.revolve({ prof: [[0, 0], [0, 0.24], [0.02, 0.25], [0.05, 0.2], [0.07, 0.05], [0.09, 0.03], [0.09, 0]], axis: 'y', seg: K.seg, part: PO, shade: 0.4 });
    const surf = (t, a, off) => { const sg = Math.sin(gores * a / 2) ** 2, r = R * t * (1 - 0.045 * sg), y = H - drop * Math.pow(t, 1.5) - 0.035 * t * sg - off; return [Math.sin(a) * r, y, Math.cos(a) * r]; };
    const role = (cell) => (p.canopy === 'gores' && Math.floor(cell.j / sub) % 2 ? FP.canopy2 : FP.canopy);
    b.grid(rows + 1, cols, (i, j) => surf(i / rows, TAU * j / cols, 0), { closed: true, part: role, shade: 0.5, crease: 0.9, out: [0, H - 3, 0] });
    b.grid(rows + 1, cols, (i, j) => surf(i / rows, TAU * j / cols, 0.005), { closed: true, part: role, shade: 0.5, crease: 0.9, out: [0, H + 3, 0] });
    for (let g = 0; g < gores; g++) {
      const a = TAU * g / gores, rib = []; for (let k = 1; k <= 6; k++) rib.push(surf(k / 6, a, 0.012));
      b.tube({ pts: rib, r: 0.0055, sides: 5, part: PO, shade: 0.5 });
      const mid = surf(0.55, a, 0.012); b.tube({ pts: [[0, H - 0.62, 0], mid], r: 0.0045, sides: 4, part: PO, shade: 0.5 });
    }
    b.revolve({ prof: [[H - 0.68, 0], [H - 0.68, 0.032], [H - 0.56, 0.032], [H - 0.56, 0]], axis: 'y', seg: Math.max(8, K.seg >> 2), part: PO, shade: 0.5 });
    b.blob({ c: [0, H + 0.09, 0], r: [0.035, 0.035, 0.035], seg: 8, part: PO, shade: 0.5 });
    if (p.canopy === 'valance') { const ring = []; for (let k = 0; k <= cols; k++) ring.push(surf(1, TAU * k / cols, 0.07)); band(b, { pts: ring, h: 0.13, t: 0.004, part: FP.canopy2 }); }
  });
}

/** draw the set into a Part */
export function draw(b, p, lod = 0) {
  const K = lodOf(lod), tp = tableOf(p), rng = rngOf(hash32('cafe-set', p.seed, p.chairs)), tR = tp.shape === 'round' ? tp.size / 2 : Math.max(tp.size, tp.width) / 2, n = p.chairs, square = tp.shape !== 'round';
  table.draw(b, tp, lod);
  const turn = square ? [0, Math.PI, Math.PI / 2, Math.PI * 1.5] : null, a0 = 0.3 + rng() * 0.4;
  for (let i = 0; i < n; i++) {
    const cp = chairOf(p, i), d = cp.depth, jy = (rng() - 0.5) * p.pull, jr = rng() * p.pull;
    let x, z, yaw;
    if (p.layout === 'facing out') { x = (i - (n - 1) / 2) * (cp.width + 0.14) + (rng() - 0.5) * 0.06 * p.pull; z = -(tR + d * 0.28 + jr * 0.16); yaw = jy * 0.5; }
    else { const a = square ? turn[i] : a0 + TAU * i / n, R = (square ? tR * 0.92 : tR) + d * 0.22 + jr * 0.24; x = Math.sin(a) * R; z = Math.cos(a) * R; yaw = a + Math.PI + jy * 0.9; }
    b.at(T.chain(T.move(x, 0, z), T.rotY(yaw)), () => seat.draw(b, cp, lod));
  }
  if (p.parasol === 'parasol') parasol(b, p, K, rng);
  b.socket('top', [0, tp.height, 0]);
  void lerp; void clamp;
  return b;
}
export function build(p, lod = 0) { return draw(new Part(), p, lod).finish(); }

export const PRESETS = {
  'Paris bistro for two': { table: 'bistro table', chair: 'cafe chair, Parisian rattan', chairs: 2, layout: 'facing out', pull: 0.3, parasol: 'none', age: 0.25, care: 0.8 },
  'bentwood bistro for three': { table: 'bistro table', chair: 'bistro chair, bentwood', chairs: 3, layout: 'around', pull: 0.5, parasol: 'none', age: 0.2, care: 0.8, seed: 4 },
  'Greek taverna table': { table: 'taverna table', chair: 'taverna chair, blue', chairs: 4, layout: 'around', pull: 0.55, parasol: 'none', age: 0.5, care: 0.55, seed: 2 },
  'garden cafe with parasol': { table: 'cafe table, square', chair: 'folding cafe chair, green', chairs: 4, layout: 'around', pull: 0.35, parasol: 'parasol', canopyR: 1.3, canopy: 'plain', colorCanopy: '#ebe3cf', poleMat: 'wood', age: 0.3, care: 0.7, seed: 5 },
  'striped parasol terrace': { table: 'bistro table', chair: 'folding cafe chair, green', chairs: 3, layout: 'around', pull: 0.4, parasol: 'parasol', canopyR: 1.15, canopy: 'gores', colorCanopy: '#efe9dc', colorCanopy2: '#2f5f8a', poleMat: 'aluminium', age: 0.2, care: 0.8, seed: 7 },
};
export const defaults = () => defaultsOf(schema);
export const validate = (params) => validateWith(schema, params);
export const variant = (seed, base = defaults(), amount = 0.5) => validate({ ...variantWith(schema, validate(base), seed, amount), seed: 1 + (hash32('cafe-variant', seed) % 999) });
export const preset = (name) => validate({ ...PRESETS[name] });
export default { meta, schema, build, draw, PRESETS, defaults, validate, variant, preset, materials };
