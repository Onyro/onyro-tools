// The shape table: every leaf, petal, needle sprig, frond, blossom and fruit of the botany recipes is drawn by ONE card shader. What differs is a row of numbers here, read in the shader from a small
// float texture by the card's shape id (see materials.js). A new species adds a row, never a shader. Colours are sRGB hex here and linear in the texture.
//
// families (the SDF the shader evaluates inside a card; u across -1..1, v along 0..1):
//   0 simple      outline w(v) = w * sin(pi * v^a)^b  (a puts the widest point at `peak`; b1 below it, b2 above it), optional lobes (pinnate), teeth, veins, a tip gradient: leaves, petals, bells, blades
//   1 palmate     lobes radiating from a point: maple, plane, ivy, geranium, the fan palm blade
//   2 needles     a sprig of needles fanning from the base: pines, spruce, cypress scale sprigs
//   3 compound    a rachis with leaflet pairs (and, if x4 > 0, leaflets on each pinna): palm fronds, jacaranda, ferns
//   4 blossom     n petals seen from the front around a centre (cherry, jacaranda, bougainvillea florets)
//   5 sphere      a lit ball: fruit, buds, berries, lavender florets
//   6 head        a daisy or sunflower head: ray petals round a disc of florets on a golden-angle spiral
import { hex } from './math.js';

// 7 leaflets a spray of five leaflets cut out of one square card, soft-edged
export const FAMILY = { simple: 0, palmate: 1, needles: 2, compound: 3, blossom: 4, sphere: 5, head: 6, leaflets: 7 };
export const CAT = { foliage: 0, blossom: 1, fruit: 2, always: 3 };       // how the season uniform treats a card
export const SHAPES = [];                                                // rows, in registration order (the id is the index)
const byName = new Map();
/** define a shape row (or return the one of that name). Fields not given have neutral defaults. */
export function defineShape(name, o) {
  if (byName.has(name)) return byName.get(name);
  const s = { name, family: 0, w: 0.9, peak: 0.45, b1: 0.8, b2: 1.0, lobes: 0, lobeDepth: 0, serr: 0, veinCount: 6, tip: '#ffffff', tipMix: 0, vein: '#cfe0a0', veinStr: 0.25, under: '#ffffff', underMix: 0, x1: 0, x2: 0, x3: 0, x4: 0, ...o };
  s.id = SHAPES.length; SHAPES.push(s); byName.set(name, s.id); return s.id;
}
export const shapeId = (name) => byName.get(name);
export const TABLE_W = 6, TABLE_H = 128;
const lin = (c) => c.map((v) => Math.pow(v, 2.2));
/** the table as a Float32Array (TABLE_W texels of 4 floats per row) */
export function tableData() {
  const a = new Float32Array(TABLE_W * TABLE_H * 4);
  for (const s of SHAPES) {
    const o = s.id * TABLE_W * 4, tip = lin(hex(s.tip)), vein = lin(hex(s.vein)), under = lin(hex(s.under));
    a.set([s.family, s.w, s.peak, s.b1, s.b2, s.lobes, s.lobeDepth, s.serr, ...tip, s.tipMix, ...vein, s.veinStr, ...under, s.underMix, s.family === 0 ? s.veinCount : s.x1, s.x2, s.x3, s.x4], o);
    // t0 = (family, w, peak, b1) t1 = (b2, lobes, depth, serr) t2 = (tip rgb, mix) t3 = (vein rgb, strength) t4 = (under rgb, mix) t5 = (x1..x4)
  }
  return a;
}

// ---- leaves of trees (summer colour comes from the card; the table adds the tip colour, veins and the underside)
defineShape('ovate', { w: 0.82, peak: 0.38, b1: 0.7, b2: 1.1, veinCount: 7, veinStr: 0.22, vein: '#b9d27a', tip: '#a8c85a', tipMix: 0.18, under: '#a9c08a', underMix: 0.25 });
defineShape('lanceolate', { w: 0.42, peak: 0.4, b1: 0.9, b2: 1.25, veinCount: 5, veinStr: 0.1, vein: '#c9d9a0', tip: '#9bb36a', tipMix: 0.15, under: '#c9cdb6', underMix: 0.3 });
defineShape('olive', { w: 0.32, peak: 0.45, b1: 1.0, b2: 1.1, veinCount: 0, veinStr: 0.05, vein: '#d9dfc8', tip: '#9aaa86', tipMix: 0.15, under: '#e4e8da', underMix: 0.85 });
defineShape('willow', { w: 0.2, peak: 0.35, b1: 0.9, b2: 1.5, veinCount: 0, veinStr: 0.05, vein: '#d4e6a0', tip: '#9fbf5a', tipMix: 0.3, under: '#c3d0a8', underMix: 0.5 });
defineShape('eucalypt', { w: 0.22, peak: 0.3, b1: 0.8, b2: 1.8, veinCount: 0, veinStr: 0.05, vein: '#d6e3c2', tip: '#a4bba2', tipMix: 0.35, under: '#b5c7b0', underMix: 0.4 });
defineShape('loquat', { w: 0.46, peak: 0.55, b1: 0.8, b2: 1.0, serr: 0.05, veinCount: 14, veinStr: 0.35, vein: '#d6e2a2', tip: '#7c9a42', tipMix: 0.3, under: '#b8a06a', underMix: 0.7 });
defineShape('citrus', { w: 0.55, peak: 0.42, b1: 0.75, b2: 1.0, veinCount: 7, veinStr: 0.16, vein: '#bfe08a', tip: '#7fb04e', tipMix: 0.2, under: '#8fc070', underMix: 0.35 });
defineShape('birch', { w: 0.75, peak: 0.28, b1: 0.65, b2: 1.1, serr: 0.1, veinCount: 7, veinStr: 0.18, vein: '#d8ec9a', tip: '#a3c860', tipMix: 0.15, under: '#a8c07a', underMix: 0.2 });
defineShape('cherry', { w: 0.6, peak: 0.45, b1: 0.8, b2: 1.3, serr: 0.18, veinCount: 8, veinStr: 0.2, vein: '#d0c58a', tip: '#8a8f4a', tipMix: 0.3, under: '#8fb070', underMix: 0.2 });
defineShape('linden', { w: 0.95, peak: 0.25, b1: 0.4, b2: 1.5, serr: 0.14, veinCount: 7, veinStr: 0.2, vein: '#d4e8a0', tip: '#92b658', tipMix: 0.15, under: '#9ab87c', underMix: 0.3 });
defineShape('oak', { w: 0.52, peak: 0.6, b1: 1.0, b2: 0.9, lobes: 4, lobeDepth: 0.55, veinCount: 6, veinStr: 0.2, vein: '#c9dc90', tip: '#7d9c3e', tipMix: 0.2, under: '#9bb27a', underMix: 0.25 });
defineShape('maple', { family: 1, w: 1.0, lobes: 5, lobeDepth: 0.55, serr: 0.1, veinCount: 5, veinStr: 0.28, vein: '#e2e8a0', tip: '#7aa23a', tipMix: 0.1, under: '#a3c07a', underMix: 0.25, x1: 0.18, x2: 0.28 });
defineShape('plane', { family: 1, w: 1.0, lobes: 5, lobeDepth: 0.4, serr: 0.18, veinCount: 5, veinStr: 0.22, vein: '#d8e6a0', tip: '#8ab048', tipMix: 0.1, under: '#a9c08a', underMix: 0.3, x1: 0.2, x2: 0.2 });
defineShape('ivy', { family: 1, w: 1.0, lobes: 3, lobeDepth: 0.3, veinCount: 5, veinStr: 0.4, vein: '#d6e6b0', tip: '#4f7a3a', tipMix: 0.2, under: '#7fa070', underMix: 0.2, x1: 0.3, x2: 0.45 });
defineShape('geranium', { family: 1, w: 1.0, lobes: 7, lobeDepth: 0.12, serr: 0.1, veinCount: 7, veinStr: 0.3, vein: '#c8e0a0', tip: '#4f8a3c', tipMix: 0.35, under: '#8cb878', underMix: 0.2, x1: 0.4, x2: 0.5, x3: 1 });   // x3 = a darker horseshoe zone
defineShape('fanpalm', { family: 1, w: 1.0, lobes: 22, lobeDepth: 0.62, veinCount: 22, veinStr: 0.15, vein: '#cfe0a0', tip: '#6f8f46', tipMix: 0.3, under: '#8aa86a', underMix: 0.2, x1: 0.1, x2: 0.12 });
// needles: x1 = needle count, x2 = fan spread (radians), x3 = thickness, x4 = length variation
defineShape('pine', { family: 2, tip: '#7e9c52', tipMix: 0.3, x1: 11, x2: 0.9, x3: 0.032, x4: 0.25 });
defineShape('spruce', { family: 2, tip: '#6f9a58', tipMix: 0.3, x1: 15, x2: 1.2, x3: 0.04, x4: 0.2 });
defineShape('cypress', { family: 2, tip: '#4f7a4a', tipMix: 0.2, x1: 24, x2: 0.55, x3: 0.075, x4: 0.15 });
// compound: x1 = leaflet pairs along the rachis, x2 = slant of the leaflets, x3 = leaflet fill 0..1, x4 = leaflets on each pinna (0 = simple pinnate)
defineShape('palmfrond', { family: 3, w: 1.0, tip: '#8aa84e', tipMix: 0.25, x1: 26, x2: 0.55, x3: 0.42, x4: 0, under: '#a6bd78', underMix: 0.3, vein: '#d9e5a8', veinStr: 0.2 });
defineShape('jacaranda', { family: 3, w: 1.0, tip: '#86b05a', tipMix: 0.25, x1: 8, x2: 0.7, x3: 0.9, x4: 11, under: '#a3c27c', underMix: 0.25, vein: '#d9e5a8', veinStr: 0.1 });
defineShape('fern', { family: 3, w: 1.0, tip: '#78a84a', tipMix: 0.2, x1: 12, x2: 0.5, x3: 0.8, x4: 7 });
// blossom: x1 = petals, x2 = notch depth, x3 = centre radius, x4 = stamen ring
defineShape('cherryflower', { family: 4, tip: '#fdf3f5', tipMix: 0.35, x1: 5, x2: 0.5, x3: 0.2, x4: 1, vein: '#e8809a', veinStr: 0.5, under: '#f2b6c6', underMix: 0.0 });
defineShape('jacarandaflower', { family: 4, tip: '#c6b4f5', tipMix: 0.5, x1: 5, x2: 0.2, x3: 0.14, x4: 0, vein: '#6f4fb8', veinStr: 0.4 });
defineShape('citrusflower', { family: 4, tip: '#ffffff', tipMix: 0.2, x1: 5, x2: 0.15, x3: 0.2, x4: 1, vein: '#f3e6a0', veinStr: 0.4 });
defineShape('fruit', { family: 5 });
// the English field and hedgerow trees: ash (pinnate, a few broad leaflets), beech (oval, wavy edged, glossy), hawthorn (small, deeply three-lobed)
defineShape('ash', { family: 3, w: 1.0, tip: '#8db45c', tipMix: 0.2, x1: 5, x2: 0.9, x3: 0.75, x4: 0, under: '#a9c48a', underMix: 0.3, vein: '#d9e5a8', veinStr: 0.12 });
defineShape('beech', { w: 0.66, peak: 0.42, b1: 0.8, b2: 1.15, serr: 0.06, veinCount: 8, veinStr: 0.3, vein: '#c8de8c', tip: '#8fae48', tipMix: 0.15, under: '#a6bf80', underMix: 0.2 });
defineShape('hawthorn', { w: 0.8, peak: 0.62, b1: 0.9, b2: 0.8, lobes: 3, lobeDepth: 0.62, serr: 0.12, veinCount: 4, veinStr: 0.15, vein: '#b8d080', tip: '#6c8c3a', tipMix: 0.2, under: '#94ad74', underMix: 0.25 });
defineShape('pad', { w: 0.96, peak: 0.55, b1: 0.55, b2: 0.6, veinCount: 0, veinStr: 0, vein: '#9cb468', tip: '#9aac5a', tipMix: 0.25, under: '#7e9a52', underMix: 0.2 });   // a prickly pear pad: a broad oval with a soft rim
