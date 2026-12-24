// The first stacks: the oak's bark, the rocks and the moss ground of the English countryside. Data only; each adopter passes its own inputs ('@name': a bark row from the table, the bed colour of a rock, the ground's colours) and keeps its old look selectable (shadingMode). Numbers are metres and per metre.

/** bark, over the bark table's row (botany/bark.js): furrows from ridged noise as bump, cross cracks for the plated kinds, patches, lichen, grit, and wet from the attribute.
 *  inputs: T (branch tangent), stretch, ridgeFreq, depth (m), cA (ridge top), cB (groove), crack, crackFreq, crackStretch, patch, pscale, lichen; attr: wet */
export const BARK = {
  name: 'bark', bump: { strength: 1 },
  layers: [
    { name: 'furrows', noise: { type: 'ridged', scale: '@ridgeFreq', stretch: { axis: '@T', k: '@stretch' }, octaves: 4, lacunarity: 2.3, gain: 0.32 }, remap: [{ invert: true }, { levels: [0.0, 0.7, 0.85] }] },
    { name: 'furrow-bump', from: 'furrows', target: 'bump', depth: '@depth' },
    { name: 'furrow-colour', from: 'furrows', target: 'color', ramp: [[0.2, '@cB'], [0.6, '@cA']] },
    { name: 'grooves', from: 'furrows', remap: { levels: [0.05, 0.38] }, target: 'color', blend: 'multiply', ramp: [[0, '#262626'], [1, '#ffffff']] },
    { name: 'cracks', noise: { type: 'cells', out: 'edge', scale: '@crackFreq', stretch: { axis: '@T', k: '@crackStretch' }, jitter: 0.9 }, remap: [{ threshold: 0.09, soft: 0.06 }, { invert: true }] },
    { name: 'crack-colour', from: 'cracks', target: 'color', color: '#1e1813', amount: '@crack' },
    { name: 'crack-bump', from: 'cracks', target: 'bump', blend: 'subtract', depth: '@depth', amount: '@crack' },
    { name: 'patches', noise: { type: 'fbm', scale: '@pscale', octaves: 3, seed: 'patches' }, remap: { threshold: 0.52, soft: 0.05 }, target: 'color', ramp: [[0, '@cA'], [1, '@cB']], amount: '@patch' },
    { name: 'lichen', noise: { type: 'fbm', scale: 3, octaves: 5, gain: 0.6, seed: 'lichen' }, remap: { threshold: 0.6, soft: 0.012 }, mask: { layer: 'furrows', levels: [0.3, 0.8] }, amount: '@lichen' },
    { name: 'lichen-colour', from: 'lichen', target: 'color', color: '#a2a888', amount: 0.85 },
    { name: 'lichen-tone', noise: { type: 'perlin', scale: 9, seed: 'lichen-tone' }, remap: { threshold: 0.55, soft: 0.12 }, mask: 'lichen', target: 'color', color: '#c4b46a', amount: 0.35 },
    { name: 'lichen-bump', from: 'lichen', target: 'bump', depth: 0.0012 },
    { name: 'lichen-matte', from: 'lichen', target: 'roughness', value: 0.97 },
    { name: 'grit', noise: { type: 'fbm', scale: 38, octaves: 2, seed: 'grit' }, target: 'bump', depth: 0.0009 },
    { name: 'damp', noise: { type: 'fbm', scale: 3, stretch: { axis: '@T', k: 0.25 }, octaves: 3, seed: 'damp' }, remap: { levels: [0.3, 0.62] } },
    { name: 'wet-dark', from: 'damp', target: 'color', blend: 'multiply', color: '#8c8c8c', mask: '@attr.wet' },
    { name: 'wet-gloss', from: 'damp', target: 'roughness', value: 0.5, mask: '@attr.wet' },
  ],
};

/** rock: the bed colours of the outcrop (its geometry's beds) with strata bands, cellular cracks in two sizes, grit, the ledges' relief, dust on the tops and moss low and on top.
 *  space: world (beds stay level across outcrops). inputs: bedColour, strataAxis (0, 1 / thickness, 0), ledge (0..1 across a bed), relief, cracks, dust, moss, dustColour, mossA, mossB */
export const ROCK = {
  name: 'rock', base: { color: '@bedColour', roughness: 0.92 }, bump: { strength: 1 },
  layers: [
    { name: 'strata', noise: { type: 'bands', axis: '@strataAxis', wobble: 2.2, scale: 2.2 } },
    { name: 'strata-colour', from: 'strata', target: 'color', blend: 'multiply', ramp: [[0.1, '#cfc8bd'], [0.5, '#ffffff'], [0.9, '#ebe6dc']] },
    { name: 'strata-bump', from: 'strata', remap: { levels: [0.05, 0.35] }, target: 'bump', depth: 0.01, amount: '@relief' },
    { name: 'laminae-zones', noise: { type: 'fbm', scale: [0.6, 1.4, 0.6], octaves: 2, seed: 'lam-zones' }, remap: { levels: [0.42, 0.62] } },
    { name: 'laminae', noise: { type: 'bands', axis: '@strataAxis', wobble: 3.5, scale: 9, seed: 'laminae' }, mask: 'laminae-zones', target: 'color', blend: 'multiply', ramp: [[0.2, '#d6d0c6'], [0.6, '#ffffff']], amount: 0.8 },
    { name: 'ledge-bump', input: '@ledge', target: 'bump', depth: 0.05, amount: '@relief' },
    { name: 'crack-zones', noise: { type: 'fbm', scale: 0.4, octaves: 2, seed: 'zones' }, remap: { threshold: 0.55, soft: 0.08 } },
    { name: 'cracks', noise: { type: 'cells', out: 'edge', scale: [0.55, 0.2, 0.55], jitter: 1, warp: { amount: 0.1, scale: 0.9 } }, remap: [{ threshold: 0.03, soft: 0.02 }, { invert: true }], mask: 'crack-zones' },
    { name: 'crack-colour', from: 'cracks', target: 'color', blend: 'multiply', color: '#3a312a', amount: '@cracks' },
    { name: 'crack-bump', from: 'cracks', target: 'bump', blend: 'subtract', depth: 0.02, amount: '@cracks' },
    { name: 'hairlines', noise: { type: 'cells', out: 'edge', scale: [2, 0.9, 2], jitter: 1, seed: 'hair', warp: { amount: 0.1, scale: 1.3 } }, remap: [{ threshold: 0.018, soft: 0.012 }, { invert: true }], mask: { layer: 'crack-zones', invert: true } },
    { name: 'hair-colour', from: 'hairlines', target: 'color', blend: 'multiply', color: '#857b70', amount: '@cracks' },
    { name: 'hair-bump', from: 'hairlines', target: 'bump', blend: 'subtract', depth: 0.004, amount: '@cracks' },
    { name: 'grit', noise: { type: 'fbm', scale: 22, octaves: 3, seed: 'grit' }, target: 'bump', depth: 0.002 },
    { name: 'grit-tone', from: 'grit', target: 'color', blend: 'overlay', ramp: [[0.3, '#9a9a9a'], [0.7, '#c8c8c8']], amount: 0.6 },
    { name: 'stain', noise: { type: 'fbm', scale: [0.9, 2.2, 0.9], octaves: 4, seed: 'stain' }, remap: { levels: [0.35, 0.75] }, target: 'color', blend: 'multiply', ramp: [[0, '#ffffff'], [1, '#a59a8c']], amount: 0.7 },
    { name: 'dust', noise: { type: 'fbm', scale: 1.7, octaves: 3, seed: 'dust' }, remap: { levels: [0.35, 0.65] }, mask: [{ input: '@up', threshold: 0.72, soft: 0.14 }], target: 'color', color: '@dustColour', amount: '@dust' },
    { name: 'moss', noise: { type: 'fbm', scale: 1.1, octaves: 4, seed: 'moss' }, remap: { threshold: 0.5, soft: 0.07 }, mask: [{ input: '@mossWhere', levels: [0.25, 0.7] }] },
    { name: 'moss-colour', from: 'moss', target: 'color', ramp: [[0, '@mossA'], [1, '@mossB']], amount: '@moss', mask: 'moss' },
    { name: 'moss-bump', from: 'moss', target: 'bump', depth: 0.006, amount: '@moss' },
    { name: 'moss-matte', from: 'moss', target: 'roughness', value: 0.98, amount: '@moss' },
  ],
};

/*
 * Live: the beds' colours, broad mottling, thin vertical joints and
 * hairlines, runoff streaks, pale lichen crust and orange lichen spots on the exposed faces, dirt and moss in the crevices. Still (cache: true, baked into one tile by bakeStill;
 * the crystals (pink feldspar, black mica, grey quartz) and the grain. inputs: bedColour, ledge, crevice (0..1, the hollows and the creases under a bed), convex (0..1, the edges), mossWhere, mossA, mossB.
 * tile: what a photo tile in place of the still layers covers (metres), its bump depth and its colour's chroma.
 */
export const ROCK_GRANITE = {
  name: 'rock-granite', base: { color: '@bedColour', roughness: 0.8 }, bump: { strength: 1 }, filter: true, tile: { size: 1.4, depth: 0.003, chroma: 0.5 },
  layers: [
    { name: 'mottle', noise: { type: 'fbm', scale: 0.45, octaves: 3, seed: 'mottle' }, remap: { levels: [0.3, 0.7] }, target: 'color', blend: 'multiply', ramp: [[0, '#cbc6c0'], [1, '#ffffff']] },
    { name: 'joints', noise: { type: 'cells', out: 'edge', scale: [0.5, 0.1, 0.5], jitter: 0.9, seed: 'joints' }, remap: [{ threshold: 0.012, soft: 0.006 }, { invert: true }] },
    { name: 'joint-colour', from: 'joints', target: 'color', blend: 'multiply', color: '#1c1a19', amount: 0.95 },
    { name: 'joint-bump', from: 'joints', target: 'bump', blend: 'subtract', depth: 0.04 },
    { name: 'hair-zones', noise: { type: 'fbm', scale: 0.7, octaves: 2, seed: 'hair-zones' }, remap: { threshold: 0.55, soft: 0.08 } },
    { name: 'hairlines', noise: { type: 'cells', out: 'edge', scale: [1.1, 0.35, 1.1], jitter: 1, seed: 'hair' }, remap: [{ threshold: 0.008, soft: 0.004 }, { invert: true }], mask: 'hair-zones' },
    { name: 'hair-colour', from: 'hairlines', target: 'color', blend: 'multiply', color: '#3a3634', amount: 0.7 },
    { name: 'hair-bump', from: 'hairlines', target: 'bump', blend: 'subtract', depth: 0.006 },
    { name: 'feldspar', noise: { type: 'voronoi', scale: 22, seed: 'feldspar' }, cache: true, target: 'color', blend: 'multiply', ramp: [[0.5, '#ffffff'], [0.52, '#f0d6cf']] },
    { name: 'mica', noise: { type: 'voronoi', scale: 38, seed: 'mica' }, cache: true, target: 'color', blend: 'multiply', ramp: [[0.15, '#1e1d1c'], [0.17, '#cfcfcf'], [0.4, '#cfcfcf'], [0.42, '#ffffff']] },
    { name: 'grain', noise: { type: 'fbm', scale: 60, octaves: 3, seed: 'grain' }, cache: true, remap: { levels: [0.25, 0.75] }, target: 'color', blend: 'multiply', ramp: [[0, '#dcd9d5'], [1, '#ffffff']] },
    { name: 'grain-bump', from: 'grain', cache: true, target: 'bump', depth: 0.001 },
    { name: 'streaks', noise: { type: 'fbm', scale: [2.4, 0.22, 2.4], octaves: 4, seed: 'streaks' }, remap: { levels: [0.45, 0.8] }, mask: [{ input: '@up', threshold: 0.5, soft: 0.2, invert: true }], target: 'color', blend: 'multiply', color: '#6b6258', amount: 0.2 },
    { name: 'lichen', noise: { type: 'fbm', scale: 2.6, octaves: 4, gain: 0.55, seed: 'lichen' }, remap: { threshold: 0.55, soft: 0.06 }, mask: [{ input: '@crevice', invert: true }, { input: '@up', levels: [-0.5, 0.5] }] },
    { name: 'lichen-colour', from: 'lichen', target: 'color', color: '#b8c084', amount: 0.75 },
    { name: 'lichen-bump', from: 'lichen', target: 'bump', depth: 0.001 },
    { name: 'lichen-matte', from: 'lichen', target: 'roughness', value: 0.95 },
    { name: 'orange-zones', noise: { type: 'fbm', scale: 1.2, octaves: 2, seed: 'orange-zones' }, remap: { threshold: 0.45, soft: 0.06 } },
    { name: 'orange', noise: { type: 'cells', out: 'f1', scale: 4.5, seed: 'orange' }, remap: [{ threshold: 0.12, soft: 0.03 }, { invert: true }], mask: ['orange-zones', { input: '@crevice', invert: true }], target: 'color', color: '#d4781f', amount: 0.9 },
    { name: 'dirt', noise: { type: 'fbm', scale: 2.5, octaves: 3, seed: 'dirt' }, remap: { levels: [0.3, 0.7] }, mask: [{ input: '@crevice', levels: [0.15, 0.8] }], target: 'color', blend: 'multiply', color: '#4a4038', amount: 0.85 },
    { name: 'moss', noise: { type: 'fbm', scale: 1.3, octaves: 4, seed: 'moss' }, remap: { threshold: 0.5, soft: 0.08 }, mask: [{ input: '@mossWhere', levels: [0.45, 0.9] }] },
    { name: 'moss-colour', from: 'moss', target: 'color', ramp: [[0, '@mossA'], [1, '@mossB']], mask: 'moss' },
    { name: 'moss-bump', from: 'moss', target: 'bump', depth: 0.008 },
    { name: 'moss-matte', from: 'moss', target: 'roughness', value: 0.98 },
  ],
};

/** mossy limestone, the second reference of the rock pilot: pale beds, bedding lines, solution pits, black streaks, thick moss on the ledges. Same inputs as ROCK_GRANITE. */
export const ROCK_LIMESTONE = {
  name: 'rock-limestone', base: { color: '@bedColour', roughness: 0.86 }, bump: { strength: 1 }, filter: true, tile: { size: 0.8, depth: 0.003, chroma: 0.8 },
  layers: [
    { name: 'mottle', noise: { type: 'fbm', scale: 0.5, octaves: 3, seed: 'mottle' }, remap: { levels: [0.3, 0.7] }, target: 'color', blend: 'multiply', ramp: [[0, '#bdb8ac'], [1, '#ffffff']] },
    { name: 'bedding', noise: { type: 'bands', axis: '@strataAxis', wobble: 1.5, scale: 3.2, seed: 'bedding' }, remap: { threshold: 0.08, soft: 0.04 } },
    { name: 'bedding-colour', from: 'bedding', target: 'color', blend: 'multiply', ramp: [[0, '#6f6a60'], [1, '#ffffff']] },
    { name: 'bedding-bump', from: 'bedding', target: 'bump', depth: 0.012 },
    { name: 'grikes', noise: { type: 'cells', out: 'edge', scale: [0.5, 0.15, 0.5], jitter: 0.85, seed: 'grikes' }, remap: [{ threshold: 0.04, soft: 0.02 }, { invert: true }] },
    { name: 'grike-colour', from: 'grikes', target: 'color', blend: 'multiply', color: '#3e3a33', amount: 0.85 },
    { name: 'grike-bump', from: 'grikes', target: 'bump', blend: 'subtract', depth: 0.03 },
    { name: 'grain', noise: { type: 'fbm', scale: 18, octaves: 3, seed: 'grain' }, cache: true, remap: { levels: [0.25, 0.75] }, target: 'color', blend: 'multiply', ramp: [[0, '#cfcbc2'], [1, '#ffffff']] },
    { name: 'grain-bump', from: 'grain', cache: true, target: 'bump', depth: 0.002 },
    { name: 'pits', noise: { type: 'cells', out: 'f1', scale: 9, seed: 'pits' }, cache: true, remap: [{ threshold: 0.16, soft: 0.05 }, { invert: true }], target: 'color', blend: 'multiply', color: '#7a7468', amount: 0.55 },
    { name: 'pit-bump', from: 'pits', cache: true, target: 'bump', blend: 'subtract', depth: 0.006 },
    { name: 'streaks', noise: { type: 'fbm', scale: [2, 0.18, 2], octaves: 4, seed: 'streaks' }, remap: { levels: [0.5, 0.85] }, mask: [{ input: '@up', threshold: 0.5, soft: 0.2, invert: true }], target: 'color', blend: 'multiply', color: '#4e4a44', amount: 0.6 },
    { name: 'dirt', noise: { type: 'fbm', scale: 2.5, octaves: 3, seed: 'dirt' }, remap: { levels: [0.3, 0.7] }, mask: [{ input: '@crevice', levels: [0.15, 0.8] }], target: 'color', blend: 'multiply', color: '#5d5446', amount: 0.8 },
    { name: 'moss', noise: { type: 'fbm', scale: 1.1, octaves: 4, seed: 'moss' }, remap: { threshold: 0.42, soft: 0.08 }, mask: [{ input: '@mossWhere', levels: [0.2, 0.6] }] },
    { name: 'moss-colour', from: 'moss', target: 'color', ramp: [[0, '@mossA'], [1, '@mossB']], mask: 'moss' },
    { name: 'moss-bump', from: 'moss', target: 'bump', depth: 0.012 },
    { name: 'moss-matte', from: 'moss', target: 'roughness', value: 0.98 },
  ],
};

/** the moss ground: mounds (two fbm bands, the fine one fading with distance), colour by height, dark hollows, lichen on the tops, olive and big light patches, and a micro bump close up.
 *  space: world. inputs: cDark, cMid, cLight, cLichen, cOlive (linear colours), fine (1 near .. 0 far), pLo, pHi (the patch gain either side), bumpK */
export const MOSS_GROUND = {
  name: 'moss-ground', bump: { strength: '@bumpK' }, filter: true,
  layers: [
    { name: 'mounds', noise: { type: 'fbm', scale: [1.9, 1.9, 1.9], octaves: 2, lacunarity: 3.3, gain: 0.64, seed: 'mounds' } },
    { name: 'detail', noise: { type: 'fbm', scale: 21, octaves: 2, lacunarity: 2.85, gain: 0.55, seed: 'detail' }, remap: { mul: 1, add: -0.5 }, into: 'mounds', blend: 'add', amount: 0.42, mask: '@fine' },
    { name: 'tone', from: 'mounds', remap: { levels: [0.3, 0.72] }, target: 'color', ramp: [[0.1, '@cDark'], [0.5, '@cMid'], [0.95, '@cLight']] },
    { name: 'lichen', noise: { type: 'fbm', scale: 0.9, octaves: 3, seed: 'lichen' }, remap: { threshold: 0.56, soft: 0.1 }, mask: { layer: 'mounds', threshold: 0.6, soft: 0.12 }, target: 'color', color: '@cLichen', amount: 0.45 },
    { name: 'olive', noise: { type: 'fbm', scale: 0.45, octaves: 3, seed: 'olive' }, remap: { threshold: 0.5, soft: 0.14 }, target: 'color', color: '@cOlive', amount: 0.5 },
    { name: 'patches', noise: { type: 'fbm', scale: '@gs', octaves: 2, lacunarity: 3.1, seed: 'patches' }, remap: { levels: [0.3, 0.7] }, target: 'color', blend: 'multiply', ramp: [[0, '@pLo'], [1, '@pHi']] },
    { name: 'hollows', from: 'mounds', remap: { levels: [0.28, 0.5] }, target: 'color', blend: 'multiply', ramp: [[0, '#6f6f6f'], [1, '#ffffff']] },
    { name: 'relief', from: 'mounds', target: 'bump', depth: 0.32 },
    { name: 'micro', noise: { type: 'fbm', scale: 70, octaves: 2, seed: 'micro' }, target: 'bump', depth: 0.0035, mask: '@fine' },
  ],
};

/** a tree's 'wet' (written per tree by attributeWriter, attr.js): a damp pattern across the land (cells some 30 m wide; off until 'damp.amount' is raised) and where a hand
 *  passed (the touch loop's 'trail', fading over minutes): noise and attributes in one small kernel. Read by the kit's bark: darker and glossy in streaks. */
export const TREE_WET = {
  name: 'tree-wet',
  layers: [
    { name: 'damp', noise: { type: 'cells', out: 'f1', scale: 0.033, seed: 'damp' }, remap: [{ threshold: 0.42, soft: 0.2 }, { invert: true }], amount: 0 },
    { name: 'touch', input: '@attr.trail', into: 'damp', blend: 'max', amount: 0.8 },
    { name: 'wet', from: 'damp', target: 'attr.wet' },
  ],
};

/* painted steel at sea and heavy rust */
export { PAINT_WEATHERED, RUST_HEAVY, weatheredRole } from '../materials/weathering.js';
import { PAINT_WEATHERED, RUST_HEAVY } from '../materials/weathering.js';
export const STACKS = { bark: BARK, rock: ROCK, 'rock-granite': ROCK_GRANITE, 'rock-limestone': ROCK_LIMESTONE, 'moss-ground': MOSS_GROUND, 'tree-wet': TREE_WET, 'paint-weathered': PAINT_WEATHERED, 'rust-heavy': RUST_HEAVY };
