// Shelves: a free-standing bookcase, a low sideboard and a wall ledge. The frame is slim boxes; the shelves are filled with books, vases and a few bowls, laid out from a seed.
import { Part, FP, T, TAU, lerp, clamp, num, int, en, col, rngOf, hash32, defaultsOf, validateWith, variantWith, book, lodOf } from './kit.js';

export const schema = {
  kind:    en('bookcase', ['bookcase', 'sideboard', 'ledge'], 'the type'),
  width:   num(1.2, 0.4, 3, 'width', { unit: 'm', vary: 0.25 }),
  height:  num(1.8, 0.2, 2.6, 'height', { unit: 'm', vary: 0.25 }),
  depth:   num(0.32, 0.12, 0.6, 'depth', { unit: 'm', vary: 0.2 }),
  shelves: int(5, 1, 8, 'shelves', { vary: 0.3 }),
  board:   num(0.025, 0.012, 0.05, 'thickness of the boards', { unit: 'm', vary: 0.2 }),
  fill:    num(0.55, 0, 1, 'how full the shelves are (books, vases, bowls)', { vary: 0.4 }),
  legs:    num(0.08, 0, 0.3, 'height of the legs (0 = on the floor)', { unit: 'm', vary: 0.3 }),
  seed:    int(1, 0, 9999, 'what stands where', { vary: 0 }),
  colorWood: col('#b8905e', 'the frame'),
  colorBook: col('#d8d2c4', 'the books'),
  colorVase: col('#e7e2d6', 'vases and bowls'),
};
export const meta = { id: 'furniture-shelf', label: 'Shelves', family: 'furniture', tags: ['shelf', 'shelves', 'bookcase', 'bookshelf', 'sideboard', 'ledge', 'books', 'storage'], note: 'A slim bookcase, a low sideboard or a wall ledge, with books, vases and bowls laid out from a seed.' };
export const materials = (p) => ({ wood: { id: 'oak', overrides: { color: p.colorWood, plank: 0 } }, book: { id: 'linen', overrides: { color: p.colorBook, color2: p.colorBook } }, ceramic: { id: 'porcelain', overrides: { color: p.colorVase, color2: p.colorVase } }, metal: { id: 'brushed-steel' } });

export function build(p, lod = 0) {
  const b = new Part(), K = lodOf(lod), rng = rngOf(hash32('shelf', p.seed)), W = p.width, H = p.height, D = p.depth, t = p.board, y0 = p.legs, n = p.kind === 'ledge' ? 1 : p.shelves, inner = H - y0 - t;
  b.set({ part: FP.wood, shade: 0.5 });
  const rows = []; for (let k = 0; k <= n; k++) { const y = y0 + (n ? inner * k / n : 0); rows.push(y); b.box({ c: [0, y + t / 2, 0], s: [W, t, D], round: 0.006, seg: 1, bevel: 0.002 }); }
  if (p.kind !== 'ledge') { for (const s of [-1, 1]) b.box({ c: [s * (W / 2 - t / 2), y0 + H / 2 - y0 / 2, 0], s: [t, H - y0, D], round: 0.006, seg: 1 }); if (p.kind === 'bookcase') b.box({ c: [0, y0 + (H - y0) / 2, -D / 2 + 0.006], s: [W - t * 2, H - y0, 0.012], round: 0.002, seg: 1 }); }
  if (p.legs > 0.01 && p.kind !== 'ledge') for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.tube({ pts: [[sx * (W / 2 - 0.05), 0, sz * (D / 2 - 0.05)], [sx * (W / 2 - 0.045), y0, sz * (D / 2 - 0.045)]], r: 0.016, sides: 6, part: FP.metal, shade: 0.5, caps: true });
  for (let k = 0; k < n; k++) {   // contents of one bay, from the left
    const yTop = rows[k] + t, room = (rows[k + 1] ?? rows[k] + 0.4) - yTop - 0.02; let x = -W / 2 + t + 0.03; const xEnd = W / 2 - t - 0.03;
    while (x < xEnd - 0.05 && room > 0.12 && rng() < p.fill + 0.2) {
      const r = rng();
      if (r < 0.62) { const nb = 2 + Math.floor(rng() * 5), lean = rng() < 0.2; for (let j = 0; j < nb && x < xEnd - 0.04; j++) { const bh = Math.min(room, 0.18 + 0.12 * rng()), bw = 0.025 + 0.03 * rng(), bd = Math.min(D - 0.06, 0.16 + 0.07 * rng()); book(b, { c: [x + bw / 2, yTop + bh / 2, 0.0], s: [bw, bh, bd] }); x += bw + 0.003; } x += 0.03 + 0.15 * rng(); void lean; }
      else if (r < 0.88) { const vr = 0.045 + 0.04 * rng(), vh = Math.min(room, 0.14 + 0.2 * rng()); b.at(T.move(x + vr, yTop, 0), () => b.revolve({ prof: [[0, 0], [0, vr * 0.5], [vh * 0.08, vr * 0.9], [vh * 0.4, vr], [vh * 0.75, vr * 0.5], [vh * 0.95, vr * 0.38], [vh, vr * 0.42], [vh, vr * 0.3], [vh * 0.9, vr * 0.3]], axis: 'y', seg: Math.max(10, K.seg >> 1), part: FP.ceramic, shade: 0.5, out: [0, vh / 2, 0] })); x += vr * 2 + 0.05 + 0.12 * rng(); }
      else { const br = 0.07 + 0.05 * rng(); b.at(T.move(x + br, yTop, 0), () => b.revolve({ prof: [[0, 0], [0, br * 0.4], [0.02, br * 0.8], [0.05, br], [0.052, br * 0.95], [0.03, br * 0.75], [0.0, 0.0]].slice(0, 6), axis: 'y', seg: Math.max(10, K.seg >> 1), part: FP.ceramic, shade: 0.5, out: [0, 0.03, 0] })); x += br * 2 + 0.06; }
    }
  }
  void TAU; void lerp; void clamp;
  return b.finish();
}
export const PRESETS = {
  'oak bookcase': {},
  'low sideboard': { kind: 'sideboard', width: 1.8, height: 0.62, depth: 0.42, shelves: 2, legs: 0.16, fill: 0.35, colorWood: '#8a6a47' },
  'wall ledge': { kind: 'ledge', width: 1.1, height: 0.04, depth: 0.14, shelves: 1, legs: 0, fill: 0.4, colorWood: '#d8cdb8' },
  'white cube shelf': { width: 1.0, height: 1.2, shelves: 3, colorWood: '#efece6', fill: 0.5, legs: 0 },
};
export const defaults = () => defaultsOf(schema);
export const validate = (params) => validateWith(schema, params);
export const variant = (seed, base = defaults(), amount = 0.5) => validate(variantWith(schema, validate(base), seed, amount));
export const preset = (name) => validate({ ...PRESETS[name] });
export default { meta, schema, build, PRESETS, defaults, validate, variant, preset, materials };
