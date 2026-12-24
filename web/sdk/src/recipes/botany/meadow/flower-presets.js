// flower-presets.js: every knob of the flower engine (one plain sentence and a safe range each), the colour roles a
// palette fills, and the named presets built from them.
//
// Interface
//   FLOWER_KNOBS     { key: { type, default, min, max, step, desc, group } }. `type` says what a change costs:
//                      'look'  a uniform, changes live
//                      'shape' rebuilds the plant meshes (tens of ms)
//                      'field' re-plants the field (re-grows it, patch by patch)
//   ROLES            the colour roles a plant is painted with; a palette is { role: css colour }.
//   DEFAULT_PALETTE  colours for every role (sRGB); a photo-derived palette overrides any subset.
//   PRESETS          { key: { name, say, mix, knobs, palette, layout?, ground, mood } }.
//   knobDefaults(type?)   default values, optionally only one type.
//   presetKnobs(key)      defaults with a preset applied.
//   clampKnobs(k)         every number held inside its safe range.
//
// Licence: our own (MIT, Onyro). Species facts from field guides; no code or assets copied.

export const ROLES = [
	'stem', 'leaf', 'leafDark', 'leafGrey', 'leafPale', 'dry',
	'red', 'blotch', 'yellow', 'white', 'disc', 'blue', 'violet', 'pink', 'mauve', 'cream', 'gentian',
	'rose', 'scarlet', 'bract', 'terracotta', 'soil', 'wood', 'seed', 'hip',
	'pearl', 'pastelA', 'pastelB', 'pastelC', 'glow', 'anther', 'spot',
];

// Measured by eye against field photos, as sRGB; leaves sit at the low albedo real foliage has.
export const DEFAULT_PALETTE = {
	stem: '#5b7a34', leaf: '#46652a', leafDark: '#2c4519', leafGrey: '#7d9278', leafPale: '#a6bd6e', dry: '#bba774',
	red: '#d4190f', blotch: '#140a0c', yellow: '#f5c400', white: '#f3f1ea', disc: '#eaa50c', blue: '#3a5fd8',
	violet: '#8667bf', pink: '#c9548c', mauve: '#b6509a', cream: '#efebdc', gentian: '#1c37b4',
	rose: '#d2385a', scarlet: '#e3261f', bract: '#c0167a', terracotta: '#b65f3b', soil: '#4e3b2b', wood: '#6a5440',
	seed: '#76552f', hip: '#cc4116',
	pearl: '#f4eef6', pastelA: '#f6c6d8', pastelB: '#c6d2f8', pastelC: '#c3eedd', glow: '#ffe8bf', anther: '#241b2a', spot: '#5c1a3b',
};

export const FLOWER_KNOBS = {
	// --- plants (rebuild)
	size:          { type: 'shape', group: 'plants', default: 1, min: 0.4, max: 2.5, step: 0.01, desc: 'Overall size of each plant; 1 is life size.' },
	stemBend:      { type: 'shape', group: 'plants', default: 0.4, min: 0, max: 1.5, step: 0.01, desc: 'How much stems curve and lean instead of standing straight.' },
	leafiness:     { type: 'shape', group: 'plants', default: 1, min: 0, max: 2, step: 0.01, desc: 'How many leaves each plant carries.' },
	heads:         { type: 'shape', group: 'plants', default: 1, min: 0.3, max: 2.5, step: 0.01, desc: 'How many flower heads and branches each plant makes.' },
	petalCup:      { type: 'shape', group: 'plants', default: 1, min: 0, max: 2, step: 0.01, desc: 'How cupped the petals are; 0 lies flat, 2 closes into a bowl.' },
	petalRuffle:   { type: 'shape', group: 'plants', default: 1, min: 0, max: 3, step: 0.01, desc: 'How crinkled and wavy the petal edges are.' },
	budShare:      { type: 'shape', group: 'plants', default: 0.25, min: 0, max: 1, step: 0.01, desc: 'Share of heads still in bud on a plant.' },
	spentShare:    { type: 'shape', group: 'plants', default: 0.15, min: 0, max: 1, step: 0.01, desc: 'Share of heads already over: seed heads and faded petals.' },
	detail:        { type: 'shape', group: 'plants', default: 1, min: 0.5, max: 2, step: 0.05, desc: 'Mesh detail of full plants near the camera; lower is cheaper.' },
	// --- look (live)
	translucency:  { type: 'look', group: 'look', default: 1, min: 0, max: 3, step: 0.01, desc: 'How much sunlight shines through petals and leaves from behind.' },
	backlightFocus:{ type: 'look', group: 'look', default: 3, min: 0.5, max: 12, step: 0.1, desc: 'How tightly that glow gathers around the sun; high values glow only when you look into the sun.' },
	gloss:         { type: 'look', group: 'look', default: 1, min: 0, max: 2, step: 0.01, desc: 'Shine on glossy petals and leaves, such as buttercups and roses.' },
	colourJitter:  { type: 'look', group: 'look', default: 0.12, min: 0, max: 0.5, step: 0.01, desc: 'How far each plant\'s colour drifts from its neighbours.' },
	saturation:    { type: 'look', group: 'look', default: 1, min: 0, max: 1.6, step: 0.01, desc: 'Colour strength of every plant.' },
	baseShade:     { type: 'look', group: 'look', default: 0.45, min: 0, max: 1, step: 0.01, desc: 'Light reaching the base of each plant; low values give the dark floor of a dense meadow, 1 is none.' },
	veins:         { type: 'look', group: 'look', default: 1, min: 0, max: 2, step: 0.01, desc: 'Veins, grain and a little relief on petals and leaves; 0 is smooth.' },
	glow:          { type: 'look', group: 'look', default: 0, min: 0, max: 3, step: 0.01, desc: 'Inner light of the Onyro florets (real flowers carry none).' },
	pearl:         { type: 'look', group: 'look', default: 0, min: 0, max: 1.5, step: 0.01, desc: 'Pearly rainbow sheen on the Onyro petals.' },
	windBend:      { type: 'look', group: 'look', default: 1, min: 0, max: 3, step: 0.01, desc: 'How far plants bend in the wind.' },
	flutter:       { type: 'look', group: 'look', default: 1, min: 0, max: 3, step: 0.01, desc: 'The small quick tremble of petals in a breeze.' },
	gust:          { type: 'look', group: 'look', default: 0.6, min: 0, max: 1, step: 0.01, desc: 'How gusty the wind is: 0 is a steady breeze, 1 sends waves across the field.' },
	// --- field (re-plant)
	density:       { type: 'field', group: 'field', default: 10, min: 0.5, max: 60, step: 0.5, desc: 'Flowering plants per square metre where flowers grow.' },
	grass:         { type: 'field', group: 'field', default: 14, min: 0, max: 60, step: 0.5, desc: 'Grass tufts per square metre: the floor layer between the flowers.' },
	clumping:      { type: 'field', group: 'field', default: 0.6, min: 0, max: 1, step: 0.01, desc: 'How much plants gather in clumps of their own kind instead of scattering.' },
	drift:         { type: 'field', group: 'field', default: 9, min: 2, max: 40, step: 0.5, desc: 'Size of the colour drifts, in metres.' },
	patchiness:    { type: 'field', group: 'field', default: 2, min: 0.5, max: 6, step: 0.1, desc: 'How sharply one colour patch gives way to the next.' },
	bareness:      { type: 'field', group: 'field', default: 0.25, min: 0, max: 0.9, step: 0.01, desc: 'Share of the ground that is grassy with few flowers.' },
	growTime:      { type: 'field', group: 'field', default: 6, min: 0, max: 20, step: 0.5, desc: 'Seconds the field takes to grow in, patch by patch.' },
	// --- distance (live)
	nearDist:      { type: 'look', group: 'distance', default: 9, min: 3, max: 25, step: 0.5, desc: 'Distance in metres where full plants give way to simple ones.' },
	midDist:       { type: 'look', group: 'distance', default: 42, min: 15, max: 120, step: 1, desc: 'Distance where simple plants give way to painted speckle.' },
	speckle:       { type: 'look', group: 'distance', default: 1, min: 0, max: 2, step: 0.01, desc: 'Strength of the painted flower speckle in the distance.' },
};

const ONYRO_PALETTE = {
	stem: '#a9dcc6', leaf: '#9ed6bf', leafDark: '#7fbfa8', leafGrey: '#b7d8cf', leafPale: '#d8f2e6', dry: '#f2dccb',
	pearl: '#f7f1fa', pastelA: '#f7c4da', pastelB: '#c9cdfa', pastelC: '#bdeedc', glow: '#fff1d6',
};

export const PRESETS = {
	meadow: {
		name: 'English wildflower meadow',
		say: 'Buttercups, oxeye daisies and red clover through long grass, drifts of cow parsley, a scatter of poppies and cornflowers, the odd foxglove.',
		mix: { buttercup: 1, daisy: 0.9, clover: 0.8, cowParsley: 0.45, poppy: 0.3, cornflower: 0.3, foxglove: 0.05 },
		knobs: { density: 22, grass: 26, clumping: 0.6, drift: 9, patchiness: 3, bareness: 0.2 },
		palette: {}, ground: { grass: '#3f5a22', soil: '#4e3b2b', soilMix: 0 }, mood: 'clear',
	},
	poppyField: {
		name: 'Poppy field',
		say: 'A sea of red poppies in thin grass, with a few cornflowers and daisies through it.',
		mix: { poppy: 1, cornflower: 0.1, daisy: 0.06 },
		knobs: { density: 20, grass: 9, clumping: 0.35, drift: 22, patchiness: 1.2, bareness: 0.12, budShare: 0.3 },
		palette: {}, ground: { grass: '#4a5a26', soil: '#5a4630', soilMix: 0.25 }, mood: 'clear',
	},
	lavenderRows: {
		name: 'Lavender rows',
		say: 'Rounded lavender bushes in straight rows on bare soil, a little grass between.',
		mix: { lavender: 1 },
		layout: { type: 'rows', spacing: 1.7, along: 0.72, angle: 18, width: 0.8 },
		knobs: { grass: 3, bareness: 0, drift: 30, patchiness: 1, clumping: 0, budShare: 0.15, spentShare: 0.05 },
		palette: {}, ground: { grass: '#5c5a33', soil: '#7a6248', soilMix: 0.85 }, mood: 'clear',
	},
	alpine: {
		name: 'Alpine flowers',
		say: 'Short turf high up: trumpet gentians in deep blue cushions, buttercups, daisies and clover kept small by the wind.',
		mix: { gentian: 1, buttercup: 0.5, daisy: 0.35, clover: 0.45 },
		knobs: { size: 0.62, density: 9, grass: 12, drift: 4, patchiness: 3, bareness: 0.35, clumping: 0.8, stemBend: 0.25 },
		palette: { yellow: '#f8cf12', leaf: '#4b6a2c' }, ground: { grass: '#4f6430', soil: '#6b6455', soilMix: 0.2 }, mood: 'cool',
	},
	onyro: {
		name: 'Onyro florets',
		say: 'Pearl and pastel florets with an inner light, layered and soft, drifting in a dreamlike meadow.',
		mix: { pearlBloom: 1, lumen: 0.6, veil: 0.5 },
		knobs: { density: 7, grass: 10, glow: 1.2, pearl: 1, translucency: 1.8, saturation: 0.9, baseShade: 0.75, drift: 7, patchiness: 1.5, colourJitter: 0.18, backlightFocus: 2 },
		palette: ONYRO_PALETTE, ground: { grass: '#9cc9b4', soil: '#d8c6d6', soilMix: 0.1 }, mood: 'pastel',
	},
};

export function knobDefaults(type) {
	const o = {};
	for (const [k, d] of Object.entries(FLOWER_KNOBS)) if (!type || d.type === type) o[k] = d.default;
	return o;
}
export function presetKnobs(key) { return clampKnobs({ ...knobDefaults(), ...(PRESETS[key]?.knobs || {}) }); }
export function clampKnobs(k) {
	for (const [key, d] of Object.entries(FLOWER_KNOBS)) if (typeof k[key] === 'number') k[key] = Math.min(d.max, Math.max(d.min, k[key]));
	return k;
}
