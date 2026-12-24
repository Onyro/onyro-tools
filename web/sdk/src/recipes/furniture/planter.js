// Planters: pots in white ceramic, terracotta, whitewash, concrete or a glaze, with soil and a plant. The plant is either built here (`puff`: stems with round blossoms, `grass`: a tuft of blades, `leaves`: broad leaves) a small olive tree (`olive`), or left to the botany recipes (`allium`, `lavender`, `geranium`: the renderer plants them at the `soil` socket, see index.js createFurniture).
import { Part, FP, T, TAU, lerp, clamp, num, int, en, col, rngOf, hash32, defaultsOf, validateWith, variantWith, pillow, lodOf, surface } from './kit.js';

export const schema = {
  kind:   en('egg', ['egg', 'cylinder', 'bowl', 'tapered', 'rimmed', 'urn'], 'the pot: egg, cylinder, bowl, tapered, a rimmed flower pot, a Cycladic urn'),
  finish: en('porcelain', ['porcelain', 'terracotta', 'whitewash', 'concrete', 'glaze'], 'what the pot is: white porcelain, terracotta, whitewashed, concrete, a coloured glaze'),
  radius: num(0.2, 0.08, 0.45, 'radius at the widest', { unit: 'm', vary: 0.25 }),
  height: num(0.38, 0.1, 1.0, 'height of the pot', { unit: 'm', vary: 0.25 }),
  plant:  en('puff', ['puff', 'grass', 'leaves', 'olive', 'allium', 'lavender', 'geranium', 'none'], 'what grows in it'),
  stems:  int(9, 1, 30, 'stems (puff, grass)', { vary: 0.4 }),
  reach:  num(0.7, 0.2, 1.8, 'how tall the plant stands above the pot', { unit: 'm', vary: 0.35 }),
  bloom:  num(0.055, 0.02, 0.12, 'radius of a blossom (puff)', { unit: 'm', vary: 0.3 }),
  seed:   int(1, 0, 9999, 'which stems lean which way', { vary: 0 }),
  colorPot:   col('#eeebe4', 'the pot'),
  colorBloom: col('#f4f1ea', 'blossoms'),
  colorLeaf:  col('#4d7a47', 'stems and leaves'),
  age:    num(0, 0, 1, 'age: terracotta whitens with salts, whitewash greys', { vary: 0.4 }),
  care:   num(1, 0, 1, 'care: 1 kept, 0 let go', { vary: 0.3 }),
};
export const meta = { id: 'furniture-planter', label: 'Planters', family: 'furniture', tags: ['planter', 'pot', 'plant', 'flowers', 'puff flower', 'white ceramic', 'living room', 'vase'], note: 'A white ceramic planter with soil and a plant: puff flowers, grass, leaves or one of the botany flowers.' };
const POT = { terracotta: 'terracotta', whitewash: 'whitewash', concrete: 'stone', glaze: 'glaze' };
export const materials = (p) => ({ ceramic: p.finish === 'porcelain' ? { id: 'porcelain', overrides: { color: p.colorPot, color2: p.colorPot } } : surface(POT[p.finish], p.colorPot, p.age, p.care), wood: surface('wood', '#6e5c49', 0.8, 0.5), soil: { id: 'rubber', overrides: { color: '#2b2118', color2: '#35291e' } }, leaf: { id: 'plastic-matte', overrides: { color: p.colorLeaf, color2: p.colorLeaf, rough: 0.55 } }, bloom: { id: 'wool', overrides: { color: p.colorBloom, color2: p.colorBloom, color3: p.colorBloom, sheen: 0.8 } } });

const potProfile = (p) => {
  const r = p.radius, h = p.height;
  switch (p.kind) {
    case 'cylinder': return [[0, 0], [0, r * 0.94], [h * 0.02, r], [h * 0.97, r], [h, r * 0.94], [h, r * 0.82], [h * 0.97, r * 0.82]];
    case 'bowl': return [[0, 0], [0, r * 0.4], [h * 0.12, r * 0.6], [h * 0.5, r * 0.92], [h * 0.9, r], [h, r * 0.94], [h, r * 0.84], [h * 0.96, r * 0.86]];
    case 'rimmed': return [[0, 0], [0, r * 0.66], [h * 0.02, r * 0.7], [h * 0.78, r * 0.92], [h * 0.79, r * 1.02], [h * 0.81, r * 1.05], [h * 0.98, r * 1.06], [h, r * 1.02], [h, r * 0.92], [h * 0.97, r * 0.92]];
    case 'urn': return [[0, 0], [0, r * 0.38], [h * 0.05, r * 0.5], [h * 0.3, r * 0.92], [h * 0.5, r], [h * 0.72, r * 0.8], [h * 0.86, r * 0.5], [h * 0.92, r * 0.46], [h * 0.96, r * 0.57], [h, r * 0.55], [h, r * 0.45], [h * 0.96, r * 0.45]];
    case 'tapered': return [[0, 0], [0, r * 0.6], [h * 0.03, r * 0.64], [h * 0.95, r], [h, r * 0.98], [h, r * 0.86], [h * 0.96, r * 0.86]];
    default: return [[0, 0], [0, r * 0.45], [h * 0.08, r * 0.7], [h * 0.4, r], [h * 0.7, r * 0.9], [h * 0.92, r * 0.58], [h, r * 0.5], [h, r * 0.4], [h * 0.96, r * 0.42]];   // egg: a round belly and a narrower mouth
  }
};
export function draw(b, p, lod = 0) {
  const K = lodOf(lod), rng = rngOf(hash32('planter', p.seed)), r = p.radius, h = p.height, prof = potProfile(p), mouth = prof[prof.length - 1][1] * 1.02;
  b.revolve({ prof, axis: 'y', seg: K.seg, part: FP.ceramic, shade: 0.5, crease: 0.9, out: [0, h * 0.5, 0] });
  const soilY = h * 0.9; b.at(T.move(0, soilY, 0), () => b.disc({ r: mouth, seg: K.seg >> 1, part: FP.soil, shade: 0.3 }));
  const m = (p.plant === 'puff' || p.plant === 'grass' || p.plant === 'leaves') ? p.stems : 0;
  if (p.plant === 'olive') {   // a small olive: a twisted trunk, two or three limbs, lumpy silver-green clumps
    const k = clamp(p.reach, 0.4, 1.8), tr = clamp(r * 0.16, 0.02, 0.05), top = [0.03 * k, soilY + k * 0.62, -0.02 * k];
    b.tube({ pts: [[0, soilY - 0.02, 0], [0.05 * k, soilY + k * 0.2, 0.03 * k], [-0.03 * k, soilY + k * 0.42, -0.02 * k], top], r: (t) => lerp(tr, tr * 0.55, t), sides: 7, sub: 3, part: FP.wood, shade: 0.5, caps: true });
    const n = 3 + Math.floor(rng() * 2), clumps = [];
    for (let i = 0; i < n; i++) { const a = TAU * (i + rng() * 0.5) / n, e = [top[0] + Math.cos(a) * k * 0.26, top[1] + k * (0.12 + rng() * 0.2), top[2] + Math.sin(a) * k * 0.26]; b.tube({ pts: [top, [lerp(top[0], e[0], 0.5), lerp(top[1], e[1], 0.4) + 0.03, lerp(top[2], e[2], 0.5)], e], r: (t) => lerp(tr * 0.55, tr * 0.25, t), sides: 5, sub: 2, part: FP.wood, shade: 0.5, caps: true }); clumps.push(e); }
    clumps.push([top[0], top[1] + k * 0.38, top[2]]);
    for (const c of clumps) for (let j = 0; j < 4; j++) { const s = k * (0.075 + 0.045 * rng()), o = [c[0] + (rng() - 0.5) * s * 2.2, c[1] + (rng() - 0.4) * s * 1.4, c[2] + (rng() - 0.5) * s * 2.2]; pillow(b, { c: o, r: [s, s * 0.8, s], e1: 0.9, e2: 1, seg: Math.max(10, K.seg >> 1), rings: Math.max(6, K.rings >> 1), part: FP.leaf, shade: 0.5, mod: (x, y, z, a, v) => 1 + 0.16 * Math.sin(a * 5 + v * 4 + o[0] * 40) * Math.sin(v * 3 + a * 2) }); }
  }
  for (let k = 0; k < m; k++) {
    const a = TAU * (k + rng() * 0.6) / m, rr = mouth * 0.6 * Math.sqrt(rng()), x = Math.cos(a) * rr, z = Math.sin(a) * rr, tall = p.reach * (0.55 + 0.45 * rng()), lean = 0.12 + 0.28 * rng(), la = rng() * TAU, tx = x + Math.cos(la) * lean * tall * 0.5, tz = z + Math.sin(la) * lean * tall * 0.5;
    if (p.plant === 'puff') {
      b.tube({ pts: [[x, soilY, z], [(x + tx) / 2 + 0.01, soilY + tall * 0.5, (z + tz) / 2], [tx, soilY + tall, tz]], r: 0.0045, sides: 4, sub: 3, part: FP.leaf, shade: 0.5 });
      const br = p.bloom * (0.75 + 0.5 * rng()); pillow(b, { c: [tx, soilY + tall + br * 0.55, tz], r: [br, br, br], e1: 1, e2: 1, seg: Math.max(10, K.seg >> 1), rings: Math.max(6, K.rings >> 1), part: FP.bloom, shade: 0.5, crease: 1.4 });
      if (k % 3 === 0) b.tube({ pts: [[x, soilY, z], [x + 0.05, soilY + tall * 0.25, z], [x + 0.12 * Math.cos(la), soilY + tall * 0.3, z + 0.12 * Math.sin(la)]], r: (t) => 0.012 * (1 - t) + 0.002, sides: 3, sub: 2, part: FP.leaf, shade: 0.5 });
    } else if (p.plant === 'grass') {
      b.tube({ pts: [[x, soilY, z], [(x + tx) / 2, soilY + tall * 0.6, (z + tz) / 2], [tx + (tx - x) * 0.5, soilY + tall * 0.95, tz + (tz - z) * 0.5]], r: (t) => 0.008 * (1 - t) + 0.001, sides: 3, sub: 3, part: FP.leaf, shade: 0.5 });
    } else {   // broad leaves: a flat blade on a stem, the blade is a stretched blob
      b.tube({ pts: [[x, soilY, z], [(x + tx) / 2, soilY + tall * 0.6, (z + tz) / 2], [tx, soilY + tall * 0.9, tz]], r: 0.005, sides: 4, sub: 2, part: FP.leaf, shade: 0.5 });
      b.at(T.chain(T.move(tx, soilY + tall * 0.9, tz), T.rotY(-la), T.rotZ(0.9 + rng() * 0.5)), () => pillow(b, { c: [0.12, 0, 0], r: [0.14, 0.012, 0.075], e1: 0.8, e2: 1, seg: 12, rings: 6, part: FP.leaf, shade: 0.5 }));
    }
  }
  b.socket('soil', [0, soilY, 0]);
  return b;
}
export function build(p, lod = 0) { return draw(new Part(), p, lod).finish(); }
export const PRESETS = {
  'egg pot, puff flowers': {},
  'low bowl, white puffs': { kind: 'bowl', radius: 0.26, height: 0.2, stems: 14, reach: 0.38, bloom: 0.045 },
  'tall cylinder, grass': { kind: 'cylinder', radius: 0.18, height: 0.7, plant: 'grass', stems: 26, reach: 0.9, colorLeaf: '#6f8f58' },
  'tapered, broad leaves': { kind: 'tapered', radius: 0.22, height: 0.5, plant: 'leaves', stems: 8, reach: 0.9, colorLeaf: '#3d6b45' },
  'allium in egg pot': { plant: 'allium', radius: 0.22, height: 0.42 },
  'lavender bowl': { kind: 'bowl', plant: 'lavender', radius: 0.28, height: 0.24 },
  'empty egg pot': { plant: 'none' },
  'terracotta pot, geraniums': { kind: 'rimmed', finish: 'terracotta', radius: 0.17, height: 0.3, plant: 'geranium', colorPot: '#b4603c', age: 0.5, care: 0.6 },
  'terracotta urn, olive tree': { kind: 'urn', finish: 'terracotta', radius: 0.3, height: 0.7, plant: 'olive', reach: 1.25, colorPot: '#b86a43', colorLeaf: '#5d6a4c', age: 0.55, care: 0.6, seed: 3 },
  'whitewashed pot, olive tree': { kind: 'tapered', finish: 'whitewash', radius: 0.32, height: 0.55, plant: 'olive', reach: 1.1, colorPot: '#f1eee7', colorLeaf: '#5f6c4e', age: 0.35, care: 0.75, seed: 5 },
  'olive-green glazed pot, grass': { kind: 'egg', finish: 'glaze', radius: 0.22, height: 0.42, plant: 'grass', stems: 22, reach: 0.7, colorPot: '#5e6b3a', colorLeaf: '#7b9459', age: 0.2, care: 0.9 },
  'concrete bowl, lavender': { kind: 'bowl', finish: 'concrete', radius: 0.34, height: 0.3, plant: 'lavender', colorPot: '#9a968d', age: 0.45, care: 0.6 },
};
export const defaults = () => defaultsOf(schema);
export const validate = (params) => validateWith(schema, params);
export const variant = (seed, base = defaults(), amount = 0.5) => validate(variantWith(schema, validate(base), seed, amount));
export const preset = (name) => validate({ ...PRESETS[name] });
export default { meta, schema, build, draw, PRESETS, defaults, validate, variant, preset, materials };
