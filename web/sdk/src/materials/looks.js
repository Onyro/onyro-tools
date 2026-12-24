// looks.js: looks-tsl.js draws them: one shader per TYPE, every knob and colour a uniform. Two looks share a type when they are the same graph with other numbers (volcanic and fracture are both `cracks`). LOOKS [{ id, name, kind: 'base' | 'filter', type, about, words, knobs: { name: [default, min, max, label] }, colors: { name: hex }, uses }] lookById[id] the entry; lookDefaults(id) -> { knob: default, colour: hex } MEMBRANE_LOOKS the six organic membrane presets as looks of one type ('membrane'), in lookById too; each carries its whole knob set (full) Knob names are the reference's own words; every look has four knobs plus its colours. `uses` names the utility blocks (utility-nodes.js) and three's physical features it is built from, for the feature row and the report.

import { MEMBRANE_PRESETS, membranePresetKnobs } from './blocks/membrane.js';

const L = (id, name, kind, type, about, words, knobs, colors, uses) => ({ id, name, kind, type, about, words, knobs, colors, uses });

export const LOOKS = [
  // ------------------------------------------------------------------------------------------ the six base looks (material-balls-1)
  L('pearlescent', 'Pearlescent', 'base', 'pearlescent', 'A pearl paint: milky pink-violet with a small cool lilac heart, a soft sheen, an overtone that turns with the angle and fine flakes under a clear coat.',
    ['pearlescent', 'pearl paint', 'mother of pearl', 'nacre', 'pearly', 'pearl white', 'iridescent white'],
    { shift: [0.7, 0, 1, 'Shimmer'], flakes: [0.5, 0, 1, 'Flakes'], softness: [0.3, 0.05, 0.8, 'Softness'], scale: [1, 0.2, 4, 'Size'] },
    { core: '#9298b8', rim: '#eeb6d4', sheen: '#ff9fd0' }, ['fresnel', 'iridescence', 'sheen', 'clearcoat']),
  L('translucent-stone', 'Translucent stone', 'base', 'agate', 'Green agate: light passes into it, curving milky bands and darker veins inside, a polished skin.',
    ['translucent stone', 'agate', 'jade', 'green agate', 'chalcedony', 'translucent', 'banded stone', 'polished stone'],
    { bands: [1.4, 0.2, 4, 'Bands'], warp: [0.5, 0, 1.5, 'Distortion'], translucency: [0.7, 0, 1, 'Translucency'], scale: [1, 0.2, 4, 'Size'] },
    { deep: '#04300e', mid: '#1f9a2c', pale: '#a8e89a', tint: '#3c8a30' }, ['fresnel', 'transmission', 'clearcoat', 'field.noise.fractal']),
  L('heat-tint-metal', 'Anisotropic heat-tint metal', 'base', 'heatTint', 'Polished steel blued by heat: silver, straw, bronze, violet and blue in bands, with a brushed anisotropic highlight.',
    ['anisotropic metal', 'heat tint', 'heat-tinted', 'titanium', 'anodised', 'blued steel', 'tempered steel', 'exhaust pipe', 'burnt titanium'],
    { tint: [0, -1, 1, 'Band height'], spread: [1, 0.3, 3, 'Spread'], brushed: [0.55, 0, 1, 'Anisotropy'], polish: [0.75, 0, 1, 'Polish'] },
    { silver: '#dadadc', straw: '#c8a35e', bronze: '#7d4f26', violet: '#4c2496', blue: '#2242d6', ice: '#6fa6f2' }, ['anisotropy', 'metal', 'field.noise.fractal']),
  L('volcanic', 'Volcanic', 'base', 'cracks', 'Black crust broken into plates, molten orange glowing in the cracks between them.',
    ['volcanic', 'lava', 'magma', 'molten', 'lava rock', 'cooling lava', 'cracked crust', 'basalt crust'],
    { cells: [1.5, 0.3, 3, 'Plates'], width: [0.4, 0.05, 1, 'Crack width'], glow: [0.8, 0, 3, 'Glow'], relief: [1, 0, 2, 'Relief'] },
    { crust: '#181412', crust2: '#2e2621', hot: '#ff5a0a', core: '#ffd25a' }, ['field.noise.voronoi', 'field.noise.curl', 'field.noise.fractal', 'emission']),
  L('holographic-glass', 'Holographic glass', 'base', 'holoGlass', 'Clear glass rings stacked round a core with bevelled ledges: lime through the face, cyan to blue-violet at the rims, a thin-film sheen.',
    ['holographic', 'holographic glass', 'holo', 'iridescent glass', 'ringed glass', 'neon glass', 'lime glass'],
    { rings: [5, 1, 10, 'Rings'], bevel: [0.8, 0, 1, 'Bevel'], shift: [1, 0, 1, 'Iridescence'], clarity: [0.3, 0, 1, 'Clarity'] },
    { face: '#5ee03a', mid: '#22c8d0', edge: '#5a3cf0' }, ['fresnel', 'transmission', 'iridescence']),
  L('organic-alien', 'Organic alien', 'base', 'alien', 'A dark violet skin of swirled fibres in deep relief, cyan veins glowing in its creases.',
    ['organic alien', 'alien skin', 'alien', 'organic', 'xeno', 'creature skin', 'purple skin', 'veined skin'],
    { swirl: [1, 0, 2, 'Swirl'], relief: [1, 0, 2, 'Relief'], veins: [0.3, 0, 1, 'Veins'], glow: [0.6, 0, 3, 'Glow'] },
    { deep: '#040107', skin: '#26084a', tips: '#4a1e86', vein: '#3ae8f0' }, ['curvature', 'irradiance', 'sheen', 'field.noise.curl', 'field.noise.fractal', 'emission']),
  // ------------------------------------------------------------------------------------------ effect filters (effects-3 surface, effects-4 organic, effects-5 animated, effect-blocks-2)
  L('chromatic-shift', 'Chromatic shift', 'filter', 'chromatic', 'A dark gloss whose edges split into a rainbow as the angle changes.',
    ['chromatic shift', 'dispersion', 'rainbow edge', 'prismatic', 'spectral', 'oil slick', 'chromatic'],
    { dispersion: [1, 0, 2, 'Dispersion'], angle: [2.5, 0.5, 8, 'Angle'], spectrum: [0, 0, 1, 'Spectrum'], intensity: [1, 0, 2, 'Intensity'] },
    { base: '#050508' }, ['fresnel', 'iridescence', 'clearcoat']),
  L('liquid-metal', 'Liquid metal', 'filter', 'liquidMetal', 'Mercury: a mirror whose surface slowly flows and ripples.',
    ['liquid metal', 'mercury', 'quicksilver', 'molten chrome', 'flowing chrome'],
    { viscosity: [0.5, 0, 1, 'Viscosity'], ripples: [1, 0, 2, 'Ripples'], reflectivity: [0.95, 0, 1, 'Reflectivity'], flow: [0.3, 0, 2, 'Flow'] },
    { metal: '#e6e8ec' }, ['metal', 'field.noise.fractal', 'time']),
  L('mineral-layers', 'Mineral layers', 'filter', 'mineral', 'Geode strata: warm bands of orange, cream and violet bent around each other, polished.',
    ['mineral layers', 'geode', 'strata', 'banded mineral', 'onyx', 'sardonyx', 'layered stone', 'agate slice'],
    { strata: [1, 0.2, 4, 'Strata'], thickness: [0.5, 0, 1, 'Thickness'], distortion: [0.7, 0, 2, 'Distortion'], bands: [1, 0, 1, 'Colour bands'] },
    { a: '#3b1844', b: '#f0802c', c: '#f6e7cf', d: '#3fa8c4' }, ['curvature', 'clearcoat', 'field.noise.fractal']),
  L('frosted', 'Frosted surface', 'filter', 'frosted', 'Glass that light still passes through but blurred by a fine frost on its skin.',
    ['frosted', 'frosted glass', 'frost', 'etched glass', 'sandblasted glass', 'satin glass', 'ice'],
    { frost: [0.5, 0, 1, 'Frost'], blur: [0.5, 0, 1, 'Blur'], microtexture: [0.5, 0, 1, 'Microtexture'], clarity: [0.8, 0, 1, 'Clarity'] },
    { glass: '#eef5f8' }, ['transmission', 'fresnel', 'field.noise.fractal']),
  L('opalescence', 'Opalescence', 'filter', 'opal', 'Milky glass with a play of colour inside: lilac, pink and green flashes that move with the eye.',
    ['opalescence', 'opal', 'opalescent', 'milky glass', 'moonstone', 'fire opal'],
    { milk: [0.5, 0, 1, 'Milk'], fire: [0.7, 0, 2, 'Play of colour'], shift: [0.8, 0, 1, 'Iridescence'], scale: [1, 0.2, 4, 'Size'] },
    { body: '#f3e9f7', sheen: '#d8b8ff' }, ['fresnel', 'transmission', 'iridescence', 'sheen', 'field.noise.voronoi']),
  L('fracture', 'Fracture with glow', 'filter', 'cracks', 'Glossy dark stone split by cracks that glow from inside.',
    ['fracture', 'fractured', 'cracked', 'cracks', 'glowing cracks', 'kintsugi', 'shattered glow'],
    { cells: [1.6, 0.3, 3, 'Fragments'], width: [0.3, 0.05, 1, 'Crack width'], glow: [1.4, 0, 3, 'Glow'], relief: [0.4, 0, 2, 'Depth'] },
    { crust: '#0d0d12', crust2: '#1d1d26', hot: '#2fd6ff', core: '#e8fbff' }, ['curvature', 'irradiance', 'field.noise.voronoi', 'emission']),
  L('bioluminescence', 'Bioluminescent veins', 'filter', 'biolum', 'A dark wet skin threaded with veins that glow and pulse.',
    ['bioluminescence', 'bioluminescent', 'glowing veins', 'biolum', 'deep sea', 'glow veins'],
    { veins: [1, 0.3, 3, 'Density'], width: [0.7, 0.1, 1, 'Width'], glow: [1.6, 0, 3, 'Glow'], pulse: [0.6, 0, 2, 'Pulse'] },
    { skin: '#0b161b', vein: '#33ffc4' }, ['curvature', 'clearcoat', 'field.noise.fractal', 'emission', 'time']),
  L('internal-flow', 'Internal flow', 'filter', 'innerFlow', 'Clear glass with coloured light flowing slowly inside it.',
    ['internal flow', 'inner flow', 'flowing light', 'liquid inside', 'lava lamp', 'plasma', 'nebula glass'],
    { speed: [0.3, 0, 2, 'Speed'], density: [1, 0.2, 3, 'Density'], glow: [1, 0, 3, 'Glow'], turbulence: [0.6, 0, 1.5, 'Turbulence'] },
    { warm: '#ff4fb8', cool: '#4f8cff', glass: '#f2f6ff' }, ['fresnel', 'transmission', 'field.noise.curl', 'field.noise.fractal', 'emission', 'time']),
  L('signal-propagation', 'Signal propagation', 'filter', 'signal', 'Pulses of light running out along a network of channels from one point.',
    ['signal propagation', 'signal', 'pulse', 'neural', 'circuit glow', 'data pulse', 'nerve'],
    { speed: [0.6, 0, 3, 'Speed'], spacing: [3, 0.5, 10, 'Spacing'], width: [0.4, 0.05, 1, 'Width'], glow: [1.5, 0, 4, 'Glow'] },
    { base: '#0c0f16', channel: '#25324a', signal: '#5ec8ff' }, ['field.noise.voronoi', 'emission', 'time']),
  L('directional-finish', 'Directional finish', 'filter', 'brushed', 'Brushed metal: fine grain in one direction and the stretched highlight that goes with it.',
    ['directional finish', 'brushed', 'brushed metal', 'satin finish', 'grained metal', 'hairline finish'],
    { direction: [0, -3.1416, 3.1416, 'Direction'], strength: [0.9, 0, 1, 'Anisotropy'], grain: [0.6, 0, 1, 'Grain'], polish: [0.6, 0, 1, 'Polish'] },
    { metal: '#c9cacd' }, ['anisotropy', 'metal', 'field.noise.fractal']),
];
export const lookById = Object.fromEntries(LOOKS.map((l) => [l.id, l]));
/*
 * THE MEMBRANE LOOKS: the six presets of the organic membrane (blocks/membrane.js) as looks any placed object can wear
 * . One type, 'membrane' (its Solid level: opaque, meshlet-safe): a switch between them is uniforms only.
 * balls and filters, with their own Library items and sphere index); found by lookById like any look. Each carries its preset's whole knob set (full) and four knobs for the card.
 */
const MEMBRANE_CARD = [['curvatureGain', 0, 4, 'Curvature colour'], ['rimStrength', 0, 3, 'Rim glow'], ['iridescence', 0, 1, 'Iridescence'], ['through', 0, 3, 'Light through']];
export const MEMBRANE_LOOKS = Object.entries(MEMBRANE_PRESETS).map(([name, P]) => { const full = membranePresetKnobs(name);
  return { id: 'membrane-' + P.id, name: name + ' membrane', kind: 'membrane', type: 'membrane', about: P.words, words: [name.toLowerCase() + ' membrane', 'membrane ' + name.toLowerCase(), name.toLowerCase() + ' skin', 'organic ' + name.toLowerCase()],
    knobs: Object.fromEntries(MEMBRANE_CARD.map(([k, lo, hi, label]) => [k, [full[k], lo, hi, label]])), colors: Object.fromEntries(Object.entries(full).filter(([k]) => /colour$/i.test(k))), full, preset: name, level: P.level,
    uses: ['curvature', 'fresnel', 'iridescence', 'light through', 'field.noise.pcg'] }; });
for (const l of MEMBRANE_LOOKS) lookById[l.id] = l;
export const LOOK_TYPES = [...new Set(LOOKS.map((l) => l.type))];
export function lookDefaults(id) { const l = lookById[id]; return { ...Object.fromEntries(Object.entries(l.knobs).map(([k, v]) => [k, v[0]])), ...l.colors }; }
/** the planner's verb: the best look for some words (an alias or name inside them); null when none */
export function lookFromWords(text) {
  const t = ` ${String(text).toLowerCase()} `; let best = null, score = 0;
  for (const l of LOOKS) for (const w of [l.name.toLowerCase(), ...l.words]) if (t.includes(` ${w} `) || t.includes(` ${w}`)) { const s = w.length; if (s > score) { score = s; best = l; } }
  return best;
}
/** looks drawn on their own shape by default (the member that gives the geometry): the holographic glass is rings stacked round a core (recipes/ring-stack.js) */
export const LOOK_SHAPES = { 'holographic-glass': { shape: 'ring-stack', code: 'sdk/src/recipes/ring-stack.js', values: { ringBump: 0 } } };
for (const [id, s] of Object.entries(LOOK_SHAPES)) lookById[id].shape = s.shape;
