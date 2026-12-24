// Wells: a round well head, one system with the street kit's shared attributes (size, stone and colours, age, care, seed), built from what the kit already has: the wall's stones (a drum of courses of cut stones, each its own size and lean), paving flags round the foot, timber.js's weathered wood for the posts and crank. kind dry-stone courses of rough stones laid dry, a coping of flat stones on the top whitewashed a smooth drum of limewashed masonry with a stone coping and a worn foot (the Cycladic well head: also a planter box when it is square: shape) brick courses of brick, staggered, with a brick-on-edge coping roof none, a gable on two posts (timber, with a ridge and two boards), a hood (a pitched cap on two posts, no ridge board) winch a crank and an axle between the posts, a rope, a bucket hanging (or standing on the coping) apron flags laid round the foot Imperfection is realism: a stone out of its course, lichen and moss climbing, the wash flaking to the stone, a roof board gone, a bucket on the ground when nobody draws water.
import { Part, FP, T, TAU, lerp, clamp, num, int, en, col, rngOf, hash32, defaultsOf, validateWith, variantWith, surface, timberSurface, woodRole, mixHex, shadeHex } from './kit.js';

export const schema = {
  kind:     en('dry-stone', ['dry-stone', 'whitewashed', 'brick'], 'what it is built of: rough stones laid dry, limewashed masonry, or brick'),
  shape:    en('round', ['round', 'square'], 'the head: round, or a square box (a Cycladic well head or planter box)'),
  radius:   num(0.55, 0.3, 1.4, 'the head\'s radius (to the outside), a village well 0.5 to 0.8', { unit: 'm', vary: 0.12 }),
  height:   num(0.85, 0.35, 1.4, 'the head\'s height to the coping', { unit: 'm', vary: 0.1 }),
  thickness: num(0.3, 0.12, 0.6, 'the wall\'s thickness', { unit: 'm', vary: 0.1 }),
  stoneSize: num(1, 0.5, 2, 'the size of the stones or bricks, relative (1 a field stone about 25 cm)', { vary: 0.1 }),
  coping:   en('flat', ['flat', 'rounded', 'none'], 'the top: flat slabs, a rounded cap, or the bare top course'),
  roof:     en('none', ['none', 'gable', 'hood'], 'a roof on two posts: none, a gable with a ridge, a pitched hood'),
  winch:    int(0, 0, 1, 'a crank and axle between the posts with a rope (needs a roof)', { vary: 0 }),
  bucket:   en('none', ['none', 'hanging', 'standing'], 'a bucket hanging on the rope, or standing on the coping'),
  apron:    int(1, 0, 1, 'flags laid round the foot', { vary: 0 }),
  colorStone: col('#8e887c', 'the stone, or the brick when the kind is brick (a warm red brick #8a4a38)'),
  colorWash:  col('#e8e6de', 'the limewash of a whitewashed well'),
  colorWood:  col('#5a4632', 'posts, roof boards, crank (oak new-cut brown; age greys it)'),
  age:      num(0.5, 0, 1, 'age: lichen and moss on the stone, flaking wash, silvered timber', { vary: 0.4 }),
  care:     num(0.6, 0, 1, 'care: 1 kept (limewashed, a tidy rope), 0 let go (a stone out of its course, a board gone, a bucket on the ground)', { vary: 0.3 }),
  seed:     int(1, 1, 999, 'which one of many', { vary: 0 }),
};
// the planner words of every knob: a tier, a plain line, what it hears;
const WORDS = {
  kind: ['essential', 'what the well is built of', ['a stone well', 'a whitewashed well', 'a brick well', 'a dry stone well']], shape: ['more', 'round or square head', ['a square well box', 'a round well']], radius: ['essential', 'how wide the well is', ['a wider well', 'a narrow well', 'a village well']],
  height: ['essential', 'how high the head stands', ['a taller well', 'a low well']], thickness: ['more', 'how thick the wall is', ['a thicker wall', 'a thin wall']], stoneSize: ['more', 'the size of the stones or bricks', ['bigger stones', 'small stones']], coping: ['more', 'the top of the wall', ['flat cap stones', 'a rounded cap', 'a bare top']],
  roof: ['essential', 'a roof on two posts', ['a well with a roof', 'a covered well', 'an open well', 'a hood over the well']], winch: ['essential', 'a crank and rope', ['a well with a winch', 'a windlass', 'a crank']], bucket: ['essential', 'a bucket', ['a bucket on the rope', 'a bucket by the well', 'no bucket']], apron: ['more', 'flags round the foot', ['paving round the well', 'bare ground']],
  colorStone: ['more', 'the stone or brick colour', ['grey stone', 'honey stone', 'red brick']], colorWash: ['more', 'the limewash', ['white wash', 'cream wash']], colorWood: ['more', 'the timber colour', ['dark oak', 'silvered wood']], age: ['essential', 'how old it is', ['an old well', 'a new well', 'mossy stones']], care: ['essential', 'how well kept it is', ['a well kept well', 'a neglected well', 'tumbledown']], seed: ['more', 'which one of many', ['another well', 'a different one']],
};
for (const [k, [tier, plain, words]] of Object.entries(WORDS)) Object.assign(schema[k], { tier, plain, words });
export const meta = { id: 'furniture-well', label: 'Wells', family: 'furniture', tags: ['well', 'stone well', 'village well', 'wellhead', 'well head', 'whitewashed well', 'brick well', 'dry stone well', 'wishing well', 'windlass', 'bucket', 'draw well', 'courtyard', 'village green', 'Cycladic', 'terrace'],
  note: 'A well head: courses of dry stones, limewashed masonry or brick round a dark shaft with a coping, optionally a timber roof on two posts with a crank, rope and bucket, and flags laid round the foot.' };

export const materials = (p) => {
  const a = p.age, c = p.care, wood = woodRole('fence-rail', a, c, 'x', 1.2), post = woodRole('oak-gatepost', a, c, 'y', 2.2);
  return { stone: surface('stone', p.colorStone, a, c), accent: surface('painted', p.colorWash, Math.min(1, a * 0.8 + (1 - c) * 0.3), c), pave2: surface('stone', p.kind === 'brick' ? p.colorStone : '#8a4a38', a, c), pave: surface('stone', mixHex(p.colorStone, '#9a958a', 0.5), a, c),
    wood: surface('wood', p.colorWood, Math.min(1, a + 0.1), c), pole: post, post, rail: wood, metal: surface('iron', '#2e2c2a', a, c), soil: { id: 'rubber', overrides: { color: '#07100f', color2: '#0b1716' } }, cord: surface('rubber', '#8a7a58', 0, 1), shade: surface('wood', '#4a3a28', a, c) };
};

/** a block standing on its bottom centre c (sx tangent, sy up, sz radial), turned to face outward at angle a, leaning a little */
const block = (b, { c, sx, sy, sz, yaw, lean = 0, part, shade = 0.5, round = 0.012 }) => b.at(T.chain(T.move(c[0], c[1], c[2]), T.rotY(yaw), T.rotZ(lean)), () => b.box({ c: [0, sy / 2, 0], s: [sx, sy, sz], round: Math.min(round, sx * 0.3, sy * 0.3, sz * 0.3), seg: 1, part, shade }));

export function draw(b, p, lod = 0, o = {}) {
  const rng = rngOf(hash32('well', p.seed)), R = p.radius, H = p.height, t = Math.min(p.thickness, R * 0.7), Ri = R - t, letGo = 1 - p.care, sz = 0.25 * p.stoneSize, square = p.shape === 'square';
  const fp = p.kind === 'brick' ? FP.pave2 : p.kind === 'whitewashed' ? FP.accent : FP.stone, ringN = (r, len) => Math.max(square ? 4 : 10, Math.round(TAU * r / len));
  // the apron: flags round the foot
  if (p.apron) { const n = square ? 12 : 16, ar = R + 0.5;
    for (let k = 0; k < n; k++) { const a = TAU * k / n + rng() * 0.05, r = R + 0.28 + rng() * 0.12, w = TAU * (R + 0.4) / n * (0.82 + rng() * 0.12);
      block(b, { c: [Math.sin(a) * r, 0, Math.cos(a) * r], sx: w, sy: 0.05 + rng() * 0.025, sz: 0.5 + rng() * 0.1, yaw: a, part: FP.pave, shade: 0.45 + rng() * 0.1, round: 0.01 }); } void ar; }
  // the shaft: the dark water far down
  b.at(T.move(0, 0.02, 0), () => b.tube({ pts: [[0, 0, 0], [0, 0.04, 0]], r: Ri * 0.98, sides: 20, part: FP.soil, shade: 0.1, caps: true }));
  // the drum
  if (p.kind === 'whitewashed') {
    // a smooth drum: tall boxes round the ring (or four slabs for the square head), wash on the outside, a worn foot where the wash has gone
    const n = square ? 4 : (lod < 2 ? 28 : 16);
    for (let k = 0; k < n; k++) { const a = TAU * k / n, w = square ? 2 * R : TAU * (R - t * 0.5) / n * 1.06, r = square ? R - t / 2 : R - t / 2;
      block(b, { c: [Math.sin(a) * r, 0, Math.cos(a) * r], sx: w, sy: H, sz: t, yaw: a, part: FP.accent, shade: 0.5, round: 0.02 }); }
    const nf = square ? 4 : 20; for (let k = 0; k < nf; k++) { const a = TAU * k / nf + 0.1; block(b, { c: [Math.sin(a) * (R - 0.01), 0, Math.cos(a) * (R - 0.01)], sx: square ? 2 * R : TAU * R / nf * 1.05, sy: 0.12 + 0.12 * (p.age + letGo) * rng(), sz: t * 0.55, yaw: a, part: FP.stone, shade: 0.35 }); }
  } else {
    const courses = Math.max(3, Math.round(H / (p.kind === 'brick' ? 0.085 * p.stoneSize : 0.17 * p.stoneSize))), ch = H / courses;
    for (let c = 0; c < courses; c++) {
      const y = c * ch, rr = R - t / 2, n = ringN(rr, p.kind === 'brick' ? 0.24 : sz * (0.9 + rng() * 0.3)), off = rng() * TAU, out = letGo > 0.6 && rng() < 0.12 * letGo;
      for (let k = 0; k < n; k++) {
        const a = off + TAU * k / n, len = TAU * rr / n * (p.kind === 'brick' ? 1.02 : 1.04 + 0.15 * rng()), hh = ch * (p.kind === 'brick' ? 0.94 : 0.8 + 0.3 * rng()), dr = p.kind === 'brick' ? 0 : (rng() - 0.5) * 0.04 + (out && k % 7 === 3 ? 0.05 : 0);
        block(b, { c: [Math.sin(a) * (rr + dr), y + (ch - hh) * rng() * 0.5, Math.cos(a) * (rr + dr)], sx: len, sy: hh, sz: t * (p.kind === 'brick' ? 1 : 0.9 + rng() * 0.2), yaw: a, lean: (rng() - 0.5) * (p.kind === 'brick' ? 0.01 : 0.12), part: fp, shade: 0.4 + rng() * 0.25 });
      }
    }
  }
  // the coping
  if (p.coping !== 'none') {
    const rr = R - t / 2 + 0.01, n = square ? 8 : ringN(rr, 0.42), off = rng() * TAU, up = p.coping === 'rounded' ? 0.07 : 0.045;
    for (let k = 0; k < n; k++) { const a = off + TAU * k / n; block(b, { c: [Math.sin(a) * rr, H, Math.cos(a) * rr], sx: TAU * rr / n * 1.05, sy: up + rng() * 0.02, sz: t + 0.07 + rng() * 0.03, yaw: a, lean: (rng() - 0.5) * 0.03, part: p.kind === 'whitewashed' ? FP.stone : fp, shade: 0.55 + rng() * 0.15, round: p.coping === 'rounded' ? 0.03 : 0.012 }); }
  }
  // the roof on two posts, the crank and the rope
  const topY = H + 1.15, px = R + 0.12;
  if (p.roof !== 'none') {
    for (const s of [-1, 1]) { b.at(T.move(s * px, 0, 0), () => b.box({ c: [0, topY / 2, 0], s: [0.11, topY, 0.11], round: 0.01, seg: 1, part: FP.pole, shade: 0.45 })); b.at(T.chain(T.move(s * px, H + 0.55, 0), T.rotZ(s * 0.5)), () => b.box({ c: [0, 0.3, 0], s: [0.05, 0.62, 0.05], round: 0.005, seg: 1, part: FP.wood, shade: 0.45 })); }
    const span = 2 * px + 0.5, pitch = p.roof === 'gable' ? 0.62 : 0.38, rw = (R + 0.4) * 0.95;
    if (p.roof === 'gable') b.at(T.move(0, topY, 0), () => b.box({ c: [0, 0.03, 0], s: [span, 0.08, 0.09], round: 0.01, seg: 1, part: FP.wood, shade: 0.45 }));
    for (const s of [-1, 1]) { if (letGo > 0.7 && s * (rng() - 0.5) > 0.35) continue;
      b.at(T.chain(T.move(0, topY - 0.02, s * 0.02), T.rotX(-s * pitch)), () => b.box({ c: [0, 0.02, s * rw * 0.5], s: [span, 0.035, rw], round: 0.004, seg: 1, part: FP.wood, shade: 0.4 + rng() * 0.1 })); }
    if (p.winch) {
      const ay = topY - 0.3; b.tube({ pts: [[-px, ay, 0], [px, ay, 0]], r: 0.04, sides: 8, part: FP.pole, shade: 0.45, caps: true });
      b.tube({ pts: [[px, ay, 0], [px + 0.2, ay, 0], [px + 0.2, ay - 0.16, 0.08]], r: 0.012, sides: 5, part: FP.metal, shade: 0.5, caps: true });
      const drop = p.bucket === 'hanging' ? 0.55 + 0.4 * letGo : 0.2; b.tube({ pts: [[0, ay, 0], [0, ay - drop, 0]], r: 0.007, sides: 4, part: FP.cord, shade: 0.5, caps: true });
      if (p.bucket === 'hanging') b.tube({ pts: [[0, ay - drop - 0.2, 0], [0, ay - drop, 0]], r: 0.1, sides: 10, part: FP.metal, shade: 0.5, caps: true });
    }
  }
  if (p.bucket === 'standing') b.at(T.move(R * 0.35, H + 0.05, R * 0.2), () => b.tube({ pts: [[0, 0, 0], [0, 0.26, 0]], r: 0.11, sides: 10, part: FP.metal, shade: 0.5, caps: true }));
  return b;
}
export function build(p, lod = 0, o = {}) { return draw(new Part(), p, lod, o).finish(); }
export const PRESETS = {
  'a stone well with a gable roof and a winch': { kind: 'dry-stone', radius: 0.62, height: 0.9, thickness: 0.34, roof: 'gable', winch: 1, bucket: 'hanging', age: 0.6, care: 0.6, seed: 1 },
  'village well, old dry-stone head, open': { kind: 'dry-stone', radius: 0.7, height: 0.8, thickness: 0.36, stoneSize: 1.2, roof: 'none', bucket: 'standing', age: 0.85, care: 0.25, seed: 2 },
  'a whitewashed well, Cycladic head': { kind: 'whitewashed', shape: 'round', radius: 0.5, height: 0.7, thickness: 0.2, roof: 'none', coping: 'flat', age: 0.4, care: 0.7, seed: 3 },
  'a whitewashed well, square box with a hood': { kind: 'whitewashed', shape: 'square', radius: 0.55, height: 0.75, thickness: 0.2, roof: 'hood', winch: 1, bucket: 'hanging', colorWash: '#efede6', age: 0.35, care: 0.8, seed: 4 },
  'a brick well with a gable roof': { kind: 'brick', radius: 0.58, height: 0.85, thickness: 0.28, roof: 'gable', winch: 1, bucket: 'hanging', colorStone: '#8a4a38', age: 0.5, care: 0.65, seed: 5 },
  'low stone well, rounded coping, no apron': { kind: 'dry-stone', radius: 0.5, height: 0.55, thickness: 0.3, coping: 'rounded', apron: 0, roof: 'none', age: 0.7, care: 0.5, seed: 6 },
};
export const defaults = () => defaultsOf(schema);
export const validate = (params) => validateWith(schema, params);
export const variant = (seed, base = defaults(), amount = 0.5) => validate({ ...variantWith(schema, validate(base), seed, amount), seed: 1 + (hash32('well-variant', seed) % 999) });
export const preset = (name) => validate({ ...PRESETS[name] });
export default { meta, schema, build, draw, PRESETS, defaults, validate, variant, preset, materials };
