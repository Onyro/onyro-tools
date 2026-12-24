// water-knobs.js: THE ONE KNOB VOCABULARY of the one water. Pure data and small pure helpers: no three.js, so Node, the Library tools, the knob index and every member module read it. WATER_SCHEMA { key: { type, default, min, max, step?, unit?, desc, group, tier, words, reads, role?, rebuilds? } } the shared knob shape (sdk/src/materials/schema.js) plus: tier 'essential' | 'more' | 'expert', words (what the planner may say for it), reads (the forms whose shader or build reads it: pond, lake, river, rapids, sea, falls, glow), role (a colour's palette role), rebuilds (true: geometry or a bake is re-made) WATER_MEMBERS the five members, each its own shader chosen by role: still (lake, pond), flowing (river, falls), fast (rapids, opt-in), sea, glowing (liquid light) WATER_PRESETS every named preset { name, about, member, form, knobs, mood?, scene?, style?, sameAs? } (Library: recipe-preset/preset-water-<id>, the presets list of family-water) WATER_TIERS device tiers: SSR, the planar mirror, caustics, ripple taps, the lake's mirror, the sea's FFT and mesh, mist steps, spray; `pond` the still pond's (water.js) settings waterDefaults(), waterKnobs(p) (defaults + p, clamped), waterPreset(id, over), fromPond(old): KNOBS ({ group, say, min, max, step, value } | { group, say, color }: number and colour knobs only), TIERS, knobsFor(id), clampKnobs(k), knobSpec() Meanings (one per name across every member): clarity is metres you see into the water before its colour takes over (absorb is the colour daylight turns over that distance: sigma = -ln(absorb) / clarity per metre, Beer-Lambert); ripple, glitter, caustics, bend and foam are 1 at the river's usual strength. The pond shader maps them onto its own scales (water.js).

const N = (def, min, max, step, unit, group, tier, reads, words, desc, o = {}) => ({ type: 'number', default: def, min, max, step, ...(unit ? { unit } : {}), desc, group, tier, words, reads, ...o });
const C = (def, role, group, tier, reads, words, desc) => ({ type: 'color', default: def, desc, role, group, tier, words, reads });
const HB = ['lake', 'river', 'rapids', 'sea', 'falls', 'glow'], ALL = ['pond', ...HB], RIV = ['river', 'rapids', 'glow'], SHORE = ['pond', 'lake', 'river', 'rapids', 'sea', 'falls', 'glow'];

export const WATER_SCHEMA = {
  // ---- the water (every member)
  clarity: N(5, 0.2, 25, 0.1, 'm', 'water', 'essential', ALL, ['clear', 'clarity', 'murky', 'see-through', 'transparent', 'visibility'], 'how many metres you can see into the water before its colour takes over'),
  absorb: C('#5cc7b5', 'water', 'water', 'essential', ALL, ['colour', 'turquoise', 'amber', 'tint', 'hue'], 'the colour daylight turns after travelling that far through the water (turquoise for a limestone river, amber for a peat brook)'),
  deep: C('#0d4f5c', 'water-deep', 'water', 'essential', ALL, ['deep colour', 'dark water', 'depths'], 'the colour the water itself glows with where it is deep'),
  depthTint: N(0.7, 0, 1, 0.01, null, 'water', 'more', ALL, ['depth colour', 'deep tint'], 'how strongly deep water fills with that colour (0: depth only darkens)'),
  turbidity: N(0.04, 0, 1, 0.01, null, 'water', 'essential', ALL, ['cloudy', 'milky', 'silty', 'muddy', 'glacial'], 'how cloudy the water is: 0 glass clear, 1 milk'),
  silt: C('#b9a98a', 'silt', 'water', 'more', ALL, ['silt colour', 'milk', 'mud'], 'the colour of what floats in the water (the milk of a pearl water); it gathers in the slow parts'),
  bend: N(1, 0, 2, 0.01, null, 'water', 'more', ALL, ['refraction', 'bend', 'wobble through'], 'how much the ripples bend the view of the bed (refraction)'),
  // ---- the surface
  ripple: N(1, 0, 2, 0.01, null, 'surface', 'essential', ALL, ['ripples', 'choppy', 'calm', 'glassy', 'rough water'], 'how tall the small ripples are (0 a mirror)'),
  rippleSize: N(0.32, 0.05, 3, 0.01, 'm', 'surface', 'more', ALL, ['ripple size', 'wavelets'], 'metres between ripple crests'),
  stretch: N(2.2, 1, 6, 0.1, null, 'surface', 'more', ['pond', 'lake', 'river', 'rapids', 'glow'], ['streaks', 'stretched ripples'], 'how long a ripple runs across the flow (or the wind), as a multiple of its size'),
  rough: N(0.15, 0, 1, 0.01, null, 'surface', 'more', HB, ['blurry reflection', 'soft reflection', 'matte'], 'how soft and blurred the reflections are'),
  glitter: N(1, 0, 3, 0.01, null, 'surface', 'essential', ALL, ['sparkle', 'glitter', 'sun glint', 'shimmer'], 'how bright the sun sparkles on the ripples'),
  glitterSize: N(0.55, 0, 1, 0.01, null, 'surface', 'more', ['pond'], ['pin-point sparkles', 'sheen'], 'from a broad sheen (0) to fine pin-point sparkles (1)'),
  silver: N(0.25, 0, 1, 0.01, null, 'surface', 'more', HB, ['silver', 'mirror far off'], 'how much the far water turns to a silver mirror'),
  surround: N(1, 0, 1, 0.01, null, 'surface', 'more', HB, ['reflects banks', 'reflects trees', 'sky only'], 'how much of the banks and trees the water mirrors (0 the sky only)'),
  reflect: N(0.9, 0, 1, 0.01, null, 'surface', 'more', ['pond'], ['reflection', 'mirror strength'], 'how strongly it mirrors the sky, the trees and the banks'),
  wobble: N(0.4, 0, 1, 0.01, null, 'surface', 'more', ['pond'], ['broken reflection'], 'how much the ripples break up the mirror image'),
  flowAngle: N(0, -180, 180, 1, 'deg', 'surface', 'more', ['pond'], ['drift direction'], 'the way the ripples drift where the water has no line of its own: degrees from +x toward +z'),
  reflectDetail: N(0.5, 0.25, 1, 0.01, null, 'surface', 'expert', ['pond'], ['mirror sharpness', 'reflection quality'], 'the mirror image\'s sharpness: its resolution against the screen (costs time; capped by the device tier)'),
  mirrorRate: { type: 'integer', default: 4, min: 1, max: 12, desc: 'while the view is still, the mirror redraws every this many frames (1 every frame; it always redraws when the view moves)', group: 'surface', tier: 'expert', words: ['mirror redraw', 'performance'], reads: ALL },
  mirror: { type: 'enum', enum: ['planar', 'sky'], options: ['planar', 'sky'], default: 'planar', desc: 'what it mirrors: planar (the sky, trees and banks: one mirrored render) or sky (the sky alone, free)', group: 'surface', tier: 'expert', words: ['mirror', 'reflection kind', 'performance'], reads: ALL },
  ssr: { type: 'integer', default: 1, min: 0, max: 1, desc: 'screen-space reflections on top of the planar mirror (1, as the device tier allows) or the planar mirror alone (0: cheaper, and steadier where the water stays near one plane)', group: 'surface', tier: 'expert', words: ['screen reflections', 'reflection quality', 'performance'], reads: ['lake', 'river', 'rapids', 'sea', 'glow'], rebuilds: true },
  member: { type: 'enum', enum: ['auto', 'pond', 'flowing'], options: ['auto', 'pond', 'flowing'], default: 'auto', desc: 'which member draws a river ribbon (river.js look clear): the light pond water or the flowing water with its baked flow, caustics and SSR (auto: the pond)', group: 'surface', tier: 'expert', words: ['flowing water', 'still water', 'water shader'], reads: ['pond', 'river'], rebuilds: true },
  // ---- the river's shape (re-builds the bed and the ribbon)
  width: N(12, 1, 40, 0.5, 'm', 'river', 'expert', RIV, ['wide', 'narrow', 'width'], 'width of the river in metres', { rebuilds: true }),
  depth: N(1.5, 0.1, 6, 0.05, 'm', 'river', 'expert', RIV, ['deep', 'shallow', 'depth'], 'depth in the middle of the river, in metres', { rebuilds: true }),
  banks: N(3, 0.5, 12, 0.1, 'm', 'river', 'expert', RIV, ['banks', 'gentle banks', 'steep banks'], 'how wide and gentle the banks are, in metres', { rebuilds: true }),
  sink: N(0.5, 0, 3, 0.05, 'm', 'river', 'expert', RIV, ['sunken', 'water level'], 'how far the water sits below the ground beside it', { rebuilds: true }),
  // ---- the flow
  flow: N(1.1, 0, 4, 0.01, 'm/s', 'flow', 'essential', ['pond', ...RIV, 'falls'], ['fast', 'slow', 'still', 'current', 'flowing', 'rushing'], 'how fast the water runs, in metres per second (a river\'s middle; the pond\'s ripple drift)'),
  eddies: N(0.6, 0, 1, 0.01, null, 'flow', 'more', RIV, ['eddies', 'swirls'], 'how much the water swirls behind stones and in the slack edges'),
  standing: N(1, 0, 2, 0.01, null, 'flow', 'more', RIV, ['standing waves', 'v waves'], 'height of the still-standing waves behind stones'),
  riffle: N(1, 0, 2, 0.01, null, 'flow', 'more', RIV, ['riffles', 'chop over shallows'], 'how choppy fast water gets where it runs shallow'),
  foam: N(0.8, 0, 3, 0.01, null, 'flow', 'essential', ALL, ['foam', 'froth', 'white edge'], 'how much foam gathers at stones, in eddies and along the edge'),
  motion: N(1, 0, 2, 0.01, null, 'flow', 'expert', HB, ['speed of motion', 'reduce motion'], 'speed of all movement; Reduce Motion holds it near still'),
  // ---- light through the water
  caustics: N(1, 0, 3, 0.01, null, 'light', 'more', ALL, ['caustics', 'light patterns', 'dancing light'], 'how bright the dancing light patterns on the bed are'),
  causticSize: N(2.4, 0.2, 6, 0.01, 'm', 'light', 'more', HB, ['caustic size'], 'size of those light patterns, in metres'),
  // ---- the edge and the shore
  wet: N(0.3, 0, 1.5, 0.01, 'm', 'edge', 'more', SHORE, ['wet band', 'wet shore', 'damp bank'], 'height of the dark wet band on the banks above the water line, in metres'),
  wetDark: N(0.5, 0, 0.9, 0.01, null, 'edge', 'more', ['pond'], ['wet darkness'], 'how dark the wet ground goes'),
  lap: N(0.04, 0, 0.2, 0.005, 'm', 'edge', 'more', HB, ['lapping', 'wavelets at the edge'], 'height of the small waves lapping the banks, in metres'),
  edge: N(0.06, 0.005, 0.6, 0.005, 'm', 'edge', 'more', ALL, ['soft edge', 'shoreline fade'], 'how softly the water fades in at its edge, in metres of depth'),
  shoreFoam: N(1, 0, 2, 0.01, null, 'shore', 'more', ['lake', 'sea'], ['shore foam', 'surf line'], 'how much foam lines the water where it meets rock and sand'),
  runup: N(1, 0, 2, 0.01, null, 'shore', 'more', ['sea'], ['run-up', 'swash', 'waves up the beach'], 'how far each wave washes up the beach'),
  spray: N(1, 0, 2, 0.01, null, 'shore', 'more', ['rapids', 'sea', 'falls'], ['spray', 'splashes'], 'how much spray the water throws off stones, drops and rock'),
  // ---- the Onyro waters
  glow: N(0, 0, 6, 0.01, null, 'onyro', 'essential', HB, ['glowing', 'liquid light', 'luminous', 'emissive'], 'how much light the water gives off'),
  glowColor: C('#9fe8ff', 'water-glow', 'onyro', 'essential', HB, ['glow colour'], 'the colour of that light'),
  glowReach: N(4, 0.5, 20, 0.1, 'm', 'onyro', 'more', HB, ['glow reach'], 'how far up the banks its light reaches, in metres'),
  pearl: N(0, 0, 1, 0.01, null, 'onyro', 'more', HB, ['pearly', 'iridescent', 'mother of pearl'], 'a pearly rainbow sheen where you look across the water'),
  // ---- fast water (rivers built with rapids: water-rapids.js)
  whitewater: N(1, 0, 2, 0.01, null, 'rapids', 'essential', ['rapids'], ['whitewater', 'rapids', 'aerated'], 'how white the water turns where it is broken and full of air'),
  foamLife: N(10, 2, 60, 0.5, 's', 'rapids', 'more', ['rapids'], ['foam trails'], 'how many seconds foam lasts as it drifts downstream'),
  waves: N(1, 0, 2, 0.01, null, 'rapids', 'essential', ['rapids', 'sea'], ['waves', 'wave height', 'humps'], 'height of the waves: the humps over rocks in fast water, the wind waves at sea (times what this wind and fetch would raise)'),
  jumps: N(1, 0, 2, 0.01, null, 'rapids', 'more', ['rapids'], ['hydraulic jump', 'drops'], 'how hard the water breaks at the foot of a drop'),
  shedding: N(1, 0, 2, 0.01, null, 'rapids', 'more', ['rapids'], ['vortices', 'shed swirls'], 'how strongly swirls peel off stones and drift away'),
  boils: N(1, 0, 2, 0.01, null, 'rapids', 'more', ['rapids'], ['boils', 'upwelling'], 'how often smooth domes of water well up from below'),
  splash: N(0.6, 0, 1.5, 0.01, 'm', 'rapids', 'more', ['rapids'], ['splash height'], 'how far above the water splashing keeps stones and banks wet, in metres'),
  streak: N(0.6, 0, 1, 0.01, null, 'rapids', 'more', ['rapids'], ['streaky glints'], 'how much the sun\'s sparkles stretch along fast water'),
  // ---- the wind (lakes and the sea)
  wind: N(3, 0, 25, 0.1, 'm/s', 'wind', 'essential', ['lake', 'sea', 'falls'], ['wind', 'breeze', 'calm', 'storm', 'windy'], 'wind speed in metres per second: 0 dead calm, 8 a fresh breeze, 25 a storm'),
  windDir: N(200, 0, 360, 1, 'deg', 'wind', 'more', ['lake', 'sea', 'falls'], ['wind direction'], 'the way the wind blows, in degrees (0 = toward north, 90 = toward east)'),
  gusts: N(0.6, 0, 1, 0.01, null, 'wind', 'more', ['lake', 'sea'], ['gusts', 'cat\'s paws'], 'how patchy the wind is: dark cat\'s-paw patches racing over calm water'),
  gustSize: N(45, 5, 200, 1, 'm', 'wind', 'more', ['lake', 'sea'], ['gust size'], 'size of those wind patches, in metres'),
  shelter: N(0.8, 0, 1, 0.01, null, 'wind', 'more', ['lake', 'falls'], ['sheltered', 'lee'], 'how calm the water stays close to the shore the wind comes from'),
  // ---- the sea
  fetch: N(150, 1, 1000, 1, 'km', 'sea', 'expert', ['sea'], ['open sea', 'fetch', 'long waves'], 'how far the wind has blown over open water, in kilometres; longer means bigger, longer waves', { rebuilds: true }),
  choppy: N(1, 0, 2, 0.01, null, 'sea', 'more', ['sea'], ['choppy', 'sharp crests'], 'how sharp and pointed the wave crests are'),
  whitecaps: N(1, 0, 2, 0.01, null, 'sea', 'essential', ['sea'], ['whitecaps', 'white horses', 'breaking crests'], 'how readily the crests break into white foam'),
  swell: N(0.8, 0, 4, 0.01, 'm', 'sea', 'essential', ['sea'], ['swell', 'rollers', 'ocean swell'], 'height of the long swell rolling in from far away, in metres'),
  swellDir: N(250, 0, 360, 1, 'deg', 'sea', 'expert', ['sea'], ['swell direction'], 'the way the swell travels, in degrees', { rebuilds: true }),
  swellPeriod: N(10, 5, 18, 0.1, 's', 'sea', 'expert', ['sea'], ['swell period'], 'seconds between one swell crest and the next', { rebuilds: true }),
  breakers: N(1, 0, 2, 0.01, null, 'sea', 'more', ['sea'], ['breakers', 'surf', 'breaking waves'], 'how strongly waves steepen and break as they reach the beach'),
  seaHaze: N(0, 0, 1, 0.01, null, 'sea', 'more', ['sea'], ['sea haze', 'spray haze'], 'how much spray haze hangs low over the water in strong wind'),
  sss: N(1, 0, 2, 0.01, null, 'sea', 'more', ['sea'], ['light through waves', 'translucent crests'], 'how much light glows through the thin tops of waves'),
  sssColor: C('#36c2a2', 'water-crest', 'sea', 'more', ['sea'], ['crest colour'], 'the colour of that light'),
  // ---- the lake's members (re-built)
  reeds: N(0.5, 0, 1, 0.01, null, 'lake', 'expert', ['lake', 'falls'], ['reeds', 'rushes', 'bulrushes'], 'how many reeds grow in the shallows', { rebuilds: true }),
  lilies: N(0.4, 0, 1, 0.01, null, 'lake', 'expert', ['lake', 'falls'], ['lily pads', 'water lilies'], 'how many lily pads float in the calm shallows', { rebuilds: true }),
  // ---- waterfalls
  fallAir: N(0.6, 0, 1, 0.01, null, 'fall', 'more', ['falls'], ['white falls'], 'how quickly the falling water turns white with air'),
  fallBreak: N(0.5, 0, 1, 0.01, null, 'fall', 'more', ['falls'], ['strands', 'torn sheet'], 'how much the falling sheet tears into separate strands'),
  fallStreaks: N(1, 0, 2, 0.01, null, 'fall', 'more', ['falls'], ['streaks down the fall'], 'how strong the streaks and ridges running down the fall are'),
  fallMist: N(1, 0, 2, 0.01, null, 'fall', 'essential', ['falls'], ['fall mist', 'plunge mist'], 'how much mist rises from the foot of the fall'),
  rainbow: N(0.7, 0, 1, 0.01, null, 'fall', 'more', ['falls'], ['rainbow'], 'how bright the rainbow in the mist is when the sun is behind you'),
  boil: N(1, 0, 2, 0.01, null, 'fall', 'more', ['falls'], ['plunge pool boil'], 'how hard the pool boils and foams where the fall lands'),
  // ---- mist on the water
  mist: N(0, 0, 1, 0.01, null, 'mist', 'essential', ['lake', 'rapids', 'falls'], ['mist', 'fog on the water', 'misty', 'dawn mist'], 'how thick the mist lies on the water: a low bank on a lake, fine mist over rapids'),
  mistHeight: N(4, 0.5, 20, 0.1, 'm', 'mist', 'more', ['lake', 'falls'], ['mist height'], 'how high the mist rises above the water, in metres'),
  mistColor: C('#e9eef2', 'mist', 'mist', 'more', ['lake', 'falls'], ['mist colour'], 'the colour of the mist where no sun lights it'),
  // ---- the bed and the stones (shoreGround, scatterStones, stoneMaterial: any member)
  sand: C('#d6cab0', 'sand', 'bed', 'more', SHORE, ['sand', 'bed colour'], 'the sand or silt between the stones of the bed'),
  pebbles: N(0.6, 0, 1, 0.01, null, 'bed', 'more', SHORE, ['pebbles', 'gravel bed'], 'how much of the bed between the stones is fine pebbles (the CC0 river pebble photo)'),
  stones: N(2.5, 0, 12, 0.1, '/m2', 'bed', 'expert', SHORE, ['stones', 'rocky bed', 'boulders'], 'stones and pebbles on the bed and up the shore, per square metre', { rebuilds: true }),
  stoneMin: N(0.04, 0.01, 0.5, 0.01, 'm', 'bed', 'expert', SHORE, ['small stones'], 'the smallest stone, across', { rebuilds: true }),
  stoneMax: N(0.32, 0.03, 1.5, 0.01, 'm', 'bed', 'expert', SHORE, ['big stones'], 'the biggest stone, across (few of them)', { rebuilds: true }),
  shoreReach: N(0.9, 0, 4, 0.1, 'm', 'bed', 'expert', SHORE, ['stones up the shore'], 'how far up the shore the stones reach, beyond the water', { rebuilds: true }),
  glassShare: N(0.12, 0, 1, 0.01, null, 'bed', 'expert', SHORE, ['glass stones'], 'the share of the stones that are glass (round, clear and frosted glass stones)', { rebuilds: true }),
  stoneGrey: C('#8a8781', 'stone', 'bed', 'more', SHORE, ['grey stones'], 'the grey stones'),
  stoneOchre: C('#a58a60', 'stone-warm', 'bed', 'more', SHORE, ['ochre stones', 'warm stones'], 'the ochre stones'),
  stonePale: C('#d3ccbd', 'stone-pale', 'bed', 'more', SHORE, ['pale stones'], 'the pale stones'),
};

/* the five members, each its own shader chosen by role; forms are what a host asks for (water.js createWater) */
export const WATER_MEMBERS = {
  still: { name: 'Still water', forms: ['lake', 'pond'], roles: ['lake', 'pond', 'puddle', 'pool', 'mirror', 'tarn', 'loch', 'plunge pool', 'harbour'], shader: 'lake: water-river.js waterMaterial in the wind frame (exact planar mirror, no SSR, wind ripples with fetch and cat\'s paws); pond: water.js waterMaterial (the light one: one mirror, no flow textures)', module: { lake: 'sdk/src/recipes/sea/water-lake.js', pond: 'sdk/src/recipes/sea/water.js' } },
  flowing: { name: 'Flowing water', forms: ['river', 'falls'], roles: ['river', 'stream', 'brook', 'creek', 'canal', 'waterfall', 'cascade'], shader: 'water-river.js waterMaterial in the stream frame: the flow-mapped surface (baked flow, eddies, standing waves), caustics, SSR plus the planar mirror; falls: water-fall.js', module: { river: 'sdk/src/recipes/sea/water-river.js', falls: 'sdk/src/recipes/sea/water-fall.js' } },
  fast: { name: 'Fast water', forms: ['rapids'], roles: ['rapids', 'whitewater', 'torrent', 'weir'], optIn: true, shader: 'water-river.js with water-rapids.js compiled in: foam that travels, whitewater, a displaced surface, drops and jumps, shed eddies, spray', module: { rapids: 'sdk/src/recipes/sea/water-rapids.js' } },
  sea: { name: 'The sea', forms: ['sea'], roles: ['sea', 'ocean', 'coast', 'bay', 'beach', 'surf', 'lagoon'], shader: 'water-sea.js: GPU FFT waves (JONSWAP by wind and fetch), the coastal swell bake, breaking surf and run-up, whitecaps', module: { sea: 'sdk/src/recipes/sea/water-sea.js' } },
  glowing: { name: 'Liquid light', forms: ['glow'], roles: ['liquid light', 'glowing water', 'onyro'], shader: 'water-river.js waterMaterial with the glow compiled in: light from the body of the water, its banks lit (bank.glow) and point lights along it', module: { glow: 'sdk/src/recipes/sea/water-river.js' } },
};
export const memberOfForm = (form) => Object.keys(WATER_MEMBERS).find((m) => WATER_MEMBERS[m].forms.includes(form)) ?? null;
/** the form for a role in plain words (a planner's word, a Library tag): 'a mountain lake' -> lake, 'rapids' -> rapids, 'the open sea' -> sea; null when no water is named */
export function waterFormFor(words = '') {
  const s = String(words).toLowerCase();
  if (/liquid light|glowing water|glow(ing)? river/.test(s)) return 'glow';
  if (/rapid|whitewater|white water|torrent|weir/.test(s)) return 'rapids';
  if (/waterfall|cascade|\bfalls?\b|plunge/.test(s)) return 'falls';
  if (/\bsea\b|ocean|coast|beach|surf|bay\b|lagoon|cove|harbour|harbor/.test(s)) return 'sea';
  if (/puddle|pond|pool|fountain|basin/.test(s)) return 'pond';
  if (/lake|loch|tarn|reservoir|mere|mirror/.test(s)) return 'lake';
  if (/river|stream|brook|creek|canal|beck|burn\b/.test(s)) return 'river';
  return null;
}

const clampOne = (d, v) => {
  if (d.type === 'color') return /^#[0-9a-f]{6}$/i.test(String(v)) ? String(v).toLowerCase() : d.default;
  if (d.type === 'enum') return (d.enum ?? d.options).includes(v) ? v : d.default;
  const x = +v; if (!Number.isFinite(x)) return d.default; const y = Math.max(d.min, Math.min(d.max, x)); return d.type === 'integer' ? Math.round(y) : y;
};
export const waterDefaults = () => Object.fromEntries(Object.entries(WATER_SCHEMA).map(([k, d]) => [k, d.default]));
/** defaults, then p, every value held to its knob's range (unknown keys are kept: a host's own extras ride along) */
export function waterKnobs(p = {}) {
  const out = waterDefaults();
  for (const [k, v] of Object.entries(p ?? {})) out[k] = WATER_SCHEMA[k] ? clampOne(WATER_SCHEMA[k], v) : v;
  return out;
}

/*
 * in this vocabulary: clarity in metres (15^c / 3, the same absorption per metre), ripple 1 = its 0.3, bend 1 = 0.35,
 * glitter 1 = 0.6, caustics 1 = 0.35, foam 1 = 0.125, edgeSoft -> edge, wetBand -> wet. water.js pondScales is the inverse
 */
export const POND_SCALES = { ripple: 0.3, bend: 0.35, glitter: 0.6, caustics: 0.35, foam: 0.125 };
export function fromPond(old = {}) {
  const o = { ...old }, r3 = (x) => Math.round(x * 1000) / 1000;
  if (o.clarity != null) o.clarity = r3(Math.pow(15, o.clarity) / 3);
  for (const [k, s] of Object.entries(POND_SCALES)) if (o[k] != null) o[k] = r3(o[k] / s);
  if (o.edgeSoft != null) { o.edge = o.edgeSoft; delete o.edgeSoft; }
  if (o.wetBand != null) { o.wet = o.wetBand; delete o.wetBand; }
  return o;
}

const P = (name, about, member, form, knobs, o = {}) => ({ name, about, member, form, knobs, ...o });
/*
 * every named preset. Ours keep their ids;
 * Where two describe the same water, `sameAs` links them as variants of one another, never a double the planner must choose between blindly
 */
export const WATER_PRESETS = {
  // calm ripples, the planar mirror alone (ssr 0: the screen march broke the lilac tree's reflection into slabs), caustics and the bed toned down so the mirror reads
  'river-clear-turquoise': P('River, clear turquoise', 'a clear limestone river: pale over the shallows, turquoise to deep teal in the middle, rounded stones and pebbles seen through, the trees softly mirrored, a sun-glitter path', 'flowing', 'river',
    { member: 'flowing', ssr: 0, clarity: 1.8, absorb: '#22c2ad', deep: '#0a7378', depthTint: 1, turbidity: 0.03, silt: '#9fd8cc', bend: 0.6, ripple: 0.22, rippleSize: 0.32, stretch: 2.2, flow: 0.22, rough: 0.04,
      glitter: 0.9, silver: 0.6, surround: 1, eddies: 0.3, standing: 0.3, riffle: 0.2, foam: 0.3, caustics: 0.4, causticSize: 2.4, edge: 0.1, wet: 0.18, lap: 0.02, wetDark: 0.5,
      sand: '#e6d9bd', pebbles: 0.5, stones: 2.6, stoneMin: 0.04, stoneMax: 0.34, shoreReach: 0.9, glassShare: 0.06, stoneGrey: '#a29e96', stoneOchre: '#b99b6d', stonePale: '#ded6c5' }, { sameAs: 'river-clear-turquoise-pond' }),
  'river-clear-turquoise-pond': P('River, clear turquoise (pond water)', 'the same river drawn by the light pond water (the coral valley): a crisp mirror, no flow', 'still', 'pond',
    fromPond({ member: 'pond', clarity: 0.55, absorb: '#3fcbb8', deep: '#0b5f68', depthTint: 0.85, turbidity: 0.05, silt: '#bfd6cc', bend: 0.35, ripple: 0.28, rippleSize: 0.32, stretch: 2.2, flow: 0.22, reflect: 0.9, wobble: 0.35, reflectDetail: 0.5, glitter: 0.7, glitterSize: 0.6, caustics: 0.55, foam: 0.08, edgeSoft: 0.1, wetBand: 0.18, wetDark: 0.5, sand: '#e6d9bd', pebbles: 0.5, stones: 2.6, stoneMin: 0.04, stoneMax: 0.34, shoreReach: 0.9, glassShare: 0.06, stoneGrey: '#a29e96', stoneOchre: '#b99b6d', stonePale: '#ded6c5' }), { sameAs: 'mountain-river-turquoise' }),
  'alpine-lake': P('Alpine lake', 'cold clear lake water: blue-green over pale shore stones, deep blue beyond, a near mirror of the peaks on a still day', 'still', 'pond',
    fromPond({ clarity: 0.78, absorb: '#5cb6c4', deep: '#0b3a55', depthTint: 0.9, turbidity: 0.04, silt: '#c4d4d8', bend: 0.25, ripple: 0.1, rippleSize: 0.6, stretch: 1.4, flow: 0.04, reflect: 1, wobble: 0.15, reflectDetail: 0.6, glitter: 0.45, glitterSize: 0.8, caustics: 0.3, foam: 0, edgeSoft: 0.15, wetBand: 0.1, wetDark: 0.4, sand: '#bdb8ad', pebbles: 0.8, stones: 3.5, stoneMin: 0.05, stoneMax: 0.45, shoreReach: 1.5, glassShare: 0 }), { sameAs: 'alpine-lake-still' }),
  'muddy-pond': P('Muddy pond', 'a farm pond: brown and opaque a hand down, a dull mirror, a wide dark muddy margin', 'still', 'pond',
    fromPond({ clarity: 0.12, absorb: '#9b8752', deep: '#3a3220', depthTint: 0.9, turbidity: 0.65, silt: '#7a6646', bend: 0.15, ripple: 0.12, rippleSize: 0.4, stretch: 1.4, flow: 0.03, reflect: 0.75, wobble: 0.2, reflectDetail: 0.4, glitter: 0.35, glitterSize: 0.5, caustics: 0, foam: 0.05, edgeSoft: 0.04, wetBand: 0.6, wetDark: 0.65, sand: '#5f5038', pebbles: 0.1, stones: 0.3, stoneMin: 0.03, stoneMax: 0.15, shoreReach: 0.5, glassShare: 0 })),
  'tropical-shallows': P('Tropical shallows', 'sea shallows over white sand: glass clear, aquamarine knee deep, turquoise to blue further out, caustic nets on the sand', 'still', 'pond',
    fromPond({ clarity: 0.85, absorb: '#7fe0d4', deep: '#0b6a8c', depthTint: 0.85, turbidity: 0.03, silt: '#d8f0ea', bend: 0.4, ripple: 0.35, rippleSize: 0.7, stretch: 1.6, flow: 0.12, flowAngle: 90, reflect: 0.85, wobble: 0.4, reflectDetail: 0.5, glitter: 0.75, glitterSize: 0.65, caustics: 0.75, foam: 0.3, edgeSoft: 0.06, wetBand: 0.5, wetDark: 0.35, sand: '#efe4c8', pebbles: 0.05, stones: 0.15, stoneMin: 0.03, stoneMax: 0.2, shoreReach: 0.6, glassShare: 0.1 }), { sameAs: 'tropical-river-shallows' }),
  'deep-sea': P('Deep sea', 'open water over depth: ink blue under a bright sky mirror, larger ripples, the sun\'s path broken into glitter', 'still', 'pond',
    fromPond({ clarity: 0.5, absorb: '#3a86ad', deep: '#062a40', depthTint: 1, turbidity: 0.02, silt: '#9cc2d4', bend: 0.3, ripple: 0.6, rippleSize: 1.4, stretch: 1.3, flow: 0.15, flowAngle: 30, reflect: 0.95, wobble: 0.6, reflectDetail: 0.4, glitter: 0.8, glitterSize: 0.5, caustics: 0.1, foam: 0.2, edgeSoft: 0.2, wetBand: 0.4, wetDark: 0.4, sand: '#b8ab8e', pebbles: 0.2, stones: 0.2, stoneMin: 0.05, stoneMax: 0.4, shoreReach: 0.6, glassShare: 0 })),
  'rain-puddle': P('Rain puddle', 'a few centimetres of rain on mud or stone: a clean mirror of the sky with the ground just showing, a dark wet rim', 'still', 'pond',
    fromPond({ clarity: 0.95, absorb: '#c9c4ba', deep: '#33312e', depthTint: 0.6, turbidity: 0.15, silt: '#77705f', bend: 0.1, ripple: 0.04, rippleSize: 0.15, stretch: 1, flow: 0, reflect: 1, wobble: 0.1, reflectDetail: 0.5, glitter: 0.35, glitterSize: 0.9, caustics: 0, foam: 0, edgeSoft: 0.012, wetBand: 0.06, wetDark: 0.6, sand: '#5b5348', pebbles: 0.3, stones: 0.4, stoneMin: 0.01, stoneMax: 0.05, shoreReach: 0.2, glassShare: 0 })),
  'onyro-pearl-water': P('Onyro pearl water', 'the Onyro worlds\' water: pale and milky like mother of pearl, lilac to celadon in the deep, fine bright glitter, glass stones through it', 'still', 'pond',
    fromPond({ clarity: 0.5, absorb: '#e3d2ea', deep: '#7f9fb4', depthTint: 0.8, turbidity: 0.32, silt: '#f3eee6', bend: 0.45, ripple: 0.22, rippleSize: 0.28, stretch: 2, flow: 0.15, reflect: 0.95, wobble: 0.3, reflectDetail: 0.5, glitter: 0.9, glitterSize: 0.85, caustics: 0.5, foam: 0.12, edgeSoft: 0.1, wetBand: 0.15, wetDark: 0.3, sand: '#f1e6d8', pebbles: 0.3, stones: 2, stoneMin: 0.04, stoneMax: 0.25, shoreReach: 0.8, glassShare: 0.5 }), { sameAs: 'onyro-pearl-river' }),
  'brook-peat-amber': P('Brook, peat amber', 'a moorland brook stained by peat: amber over the shallows, near black in the pools, quick ripples', 'still', 'pond',
    fromPond({ clarity: 0.45, absorb: '#d8a266', deep: '#2a1a0c', depthTint: 0.7, turbidity: 0.1, silt: '#8a6a44', bend: 0.4, ripple: 0.55, rippleSize: 0.22, stretch: 2.6, flow: 0.6, reflect: 0.85, wobble: 0.5, glitter: 0.7, glitterSize: 0.7, caustics: 0.25, foam: 0.25, edgeSoft: 0.06, wetBand: 0.25, wetDark: 0.6, sand: '#6d5a40', pebbles: 0.7, stones: 3, stoneMin: 0.04, stoneMax: 0.4, shoreReach: 0.7, glassShare: 0 }), { sameAs: 'peat-brook' }),
  'mountain-river-turquoise': P('Clear turquoise mountain river', 'a clear mountain river over pale stones: turquoise, glassy runs, standing waves behind stones', 'flowing', 'river',
    { clarity: 4, absorb: '#3fb4a2', deep: '#0f7480', depthTint: 0.8, turbidity: 0.03 }, { mood: { sky: 'clear' }, sameAs: 'river-clear-turquoise', handback: 'turquoise' }),
  'peat-brook': P('Peat brook', 'a narrow peat brook: amber shallows, near black pools, quick foam at the stones', 'flowing', 'river',
    { clarity: 1.6, absorb: '#c98a3c', deep: '#2a1405', depthTint: 0.85, turbidity: 0.06, silt: '#6b4a2a', width: 7, depth: 0.8, flow: 0.9, rippleSize: 0.22, caustics: 0.6, foam: 1.2, glitter: 1.1 }, { mood: { sky: 'clear' }, sameAs: 'brook-peat-amber', handback: 'peat' }),
  'muddy-lowland-river': P('Muddy lowland river', 'a wide slow lowland river: brown and opaque, soft reflections, eddies at the banks', 'flowing', 'river',
    { clarity: 0.45, absorb: '#a08c66', deep: '#5f5039', depthTint: 0.9, turbidity: 0.5, silt: '#857659', width: 20, depth: 2.4, banks: 6, flow: 0.7, ripple: 0.7, rippleSize: 0.45, standing: 0.5, riffle: 0.4, caustics: 0.15, foam: 0.5, rough: 0.25, eddies: 0.8 }, { mood: { sky: 'hazy' }, handback: 'muddy' }),
  'glacial-milky-river': P('Glacial milky river', 'a fast glacial river: milky blue-green with rock flour, choppy riffles, cold light', 'flowing', 'river',
    { clarity: 1.4, absorb: '#7fcfcc', deep: '#4f9ea6', depthTint: 0.85, turbidity: 0.3, silt: '#9ec4bf', width: 14, depth: 1.2, flow: 1.8, ripple: 1.2, standing: 1.3, riffle: 1.4, caustics: 0.35, foam: 1.1, rough: 0.2 }, { mood: { sky: 'cool' }, handback: 'glacial' }),
  'tropical-river-shallows': P('Tropical shallows (river)', 'wide warm shallows over sand: glass clear, bright caustic nets, a slow drift', 'flowing', 'river',
    { clarity: 9, absorb: '#4fdccb', deep: '#08a3b8', depthTint: 0.75, turbidity: 0.02, silt: '#f1e3c0', width: 26, depth: 1.1, banks: 7, sink: 0.25, flow: 0.25, ripple: 0.7, rippleSize: 0.5, standing: 0.4, riffle: 0.3, caustics: 1.7, causticSize: 1.6, foam: 0.4, eddies: 0.3 }, { mood: { sky: 'clear' }, sameAs: 'tropical-shallows', handback: 'tropical' }),
  'still-mirror-lake': P('Still mirror lake', 'a still reach of water drawn as a river with no flow: a near-perfect mirror, the faintest ripples', 'flowing', 'river',
    { clarity: 6, absorb: '#6fb7c4', deep: '#0a3140', depthTint: 0.85, turbidity: 0.02, width: 24, depth: 2.6, banks: 4, flow: 0, ripple: 0.12, rippleSize: 0.6, standing: 0, riffle: 0, foam: 0.1, rough: 0.02, eddies: 0, caustics: 0.4, silver: 0.4, lap: 0.01 }, { mood: { sky: 'clear' }, handback: 'mirror' }),
  'onyro-pearl-river': P('Onyro pearl water (river)', 'the Onyro pearl water as a running river: milky lilac, pearly sheen, a soft inner glow', 'glowing', 'glow',
    { clarity: 3, absorb: '#efd9e8', deep: '#d6c3e4', depthTint: 0.9, turbidity: 0.3, silt: '#f2e1ec', flow: 0.45, ripple: 0.55, rippleSize: 0.5, standing: 0.5, riffle: 0.4, foam: 0.35, rough: 0.35, caustics: 0.7, pearl: 1, glow: 0.35, glowColor: '#ffe6f4', glowReach: 3, silver: 0.55, glitter: 0.6 }, { mood: { sky: 'pastel' }, sameAs: 'onyro-pearl-water', handback: 'pearl' }),
  'whitewater-rapids': P('Whitewater rapids', 'a fast river over ledges: whitewater under every drop, foam trails, spray and mist, standing waves', 'fast', 'rapids',
    { clarity: 3.2, absorb: '#3fb4a2', deep: '#127a84', depthTint: 0.8, turbidity: 0.05, width: 10, depth: 1.1, banks: 2.5, sink: 0.7, flow: 2.4, ripple: 1.3, rippleSize: 0.28, stretch: 2.6, standing: 1.6, riffle: 1.6, foam: 1.2, eddies: 0.8, rough: 0.2, glitter: 1.2, mist: 0.5 }, { mood: { sky: 'clear' }, scene: { rapids: { ledges: 5, ledgeHeight: 0.7 }, stones: 190, big: 0.5 }, handback: 'rapids' }),
  'liquid-light': P('Liquid light', 'water that is light: cyan from within, its banks lit, glowing pools at night', 'glowing', 'glow',
    { clarity: 3, absorb: '#8ff0ff', deep: '#39d6ff', depthTint: 1, turbidity: 0.3, silt: '#d8fbff', flow: 0.6, ripple: 0.7, standing: 0.7, riffle: 0.6, foam: 0.5, rough: 0.25, caustics: 1.4, glow: 2.2, glowColor: '#8fdcff', glowReach: 4, pearl: 0.3, silver: 0.1, glitter: 0.4 }, { mood: { sky: 'night', night: true }, handback: 'liquidLight' }),
  'alpine-lake-still': P('Alpine lake (still)', 'a still alpine lake mirroring its hills: cat\'s paws far out, a glassy lee, reeds and a few lilies', 'still', 'lake',
    { clarity: 11, absorb: '#5fc2c4', deep: '#0a3f58', depthTint: 0.8, turbidity: 0.015, silt: '#c9c3b0', ripple: 0.9, rippleSize: 0.28, rough: 0.01, silver: 0.3, caustics: 0.7, causticSize: 1.8, wind: 0.7, gusts: 0.55, gustSize: 40, shelter: 0.85, stretch: 1.6, lap: 0.012, wet: 0.12, reeds: 0.25, lilies: 0.15, foam: 0.15, shoreFoam: 0.2 }, { mood: { sky: 'alpine' }, scene: 'lake', sameAs: 'alpine-lake', handback: 'alpine' }),
  'scottish-loch': P('Scottish loch (dark, peaty)', 'a dark peaty loch in a fresh breeze under cloud: reflections smeared, the lee calm', 'still', 'lake',
    { clarity: 0.9, absorb: '#b8782f', deep: '#120803', depthTint: 0.95, turbidity: 0.05, silt: '#4b3420', ripple: 1, rippleSize: 0.34, rough: 0.05, silver: 0.35, caustics: 0.25, wind: 5.5, gusts: 0.75, gustSize: 60, shelter: 0.7, stretch: 1.8, lap: 0.035, wet: 0.25, reeds: 0.6, lilies: 0.05, foam: 0.5, shoreFoam: 0.7 }, { mood: { sky: 'overcast' }, scene: 'lake', handback: 'loch' }),
  'onyro-pearl-lake': P('Onyro pearl lake (milky, glowing)', 'the Onyro pearl water as a lake: milky, glowing, a pearly sheen and low mist', 'still', 'lake',
    { clarity: 2.5, absorb: '#f1dcec', deep: '#d9c6ea', depthTint: 0.9, turbidity: 0.38, silt: '#f6e6f0', ripple: 0.6, rippleSize: 0.5, rough: 0.2, caustics: 0.5, pearl: 1, glow: 0.55, glowColor: '#ffe3f3', glowReach: 4, silver: 0.55, glitter: 0.7, wind: 1.4, gusts: 0.5, gustSize: 70, stretch: 1.4, lap: 0.015, reeds: 0.35, lilies: 0.5, foam: 0.2, mist: 0.35, mistHeight: 3, mistColor: '#fbe9f6' }, { mood: { sky: 'pastel' }, scene: 'lake', sameAs: 'onyro-pearl-water', handback: 'pearlLake' }),
  'tropical-lagoon': P('Tropical lagoon', 'turquoise shallows over sand behind a reef: gentle surf, caustic nets, light through the crests', 'sea', 'sea',
    { clarity: 14, absorb: '#47dcc8', deep: '#0592b5', depthTint: 0.8, turbidity: 0.02, silt: '#f3e6c4', ripple: 0.8, rippleSize: 0.4, rough: 0.04, caustics: 1.6, causticSize: 1.6, wind: 4.5, windDir: 250, fetch: 25, waves: 0.9, choppy: 0.8, whitecaps: 0.5, swell: 0.55, swellDir: 255, swellPeriod: 9, breakers: 1, sss: 1.3, sssColor: '#3fe0c0', shoreFoam: 1, runup: 1, spray: 0.6, wet: 0.35 }, { mood: { sky: 'tropic' }, scene: 'coast', handback: 'lagoon' }),
  'mediterranean-cove': P('Mediterranean cove', 'deep clear blue over a rocky cove: small waves, bright caustics in the shallows', 'sea', 'sea',
    { clarity: 20, absorb: '#3da6d8', deep: '#05306e', depthTint: 0.85, turbidity: 0.01, silt: '#e6dcc4', ripple: 0.8, rippleSize: 0.4, rough: 0.03, caustics: 1.3, causticSize: 1.8, wind: 3.5, windDir: 240, fetch: 60, waves: 0.8, choppy: 0.9, whitecaps: 0.4, swell: 0.35, swellDir: 250, swellPeriod: 7, breakers: 0.8, sss: 1, sssColor: '#2aa9c9', shoreFoam: 0.8, runup: 0.7, spray: 0.5 }, { mood: { sky: 'clear' }, scene: 'coast', handback: 'cove' }),
  'north-sea': P('North Sea in wind', 'a grey-green wind sea: whitecaps, surf lines and run-up along the bay', 'sea', 'sea',
    { clarity: 1.6, absorb: '#6c9b88', deep: '#1a3436', depthTint: 0.9, turbidity: 0.16, silt: '#7b8a78', ripple: 1.2, rippleSize: 0.35, rough: 0.08, caustics: 0.2, wind: 13, windDir: 235, fetch: 400, waves: 1, choppy: 1.1, whitecaps: 1.2, swell: 1.6, swellDir: 245, swellPeriod: 9, breakers: 1.2, seaHaze: 0.2, sss: 0.7, sssColor: '#4f9a86', shoreFoam: 1.4, runup: 1.2, spray: 1.3, wet: 0.5 }, { mood: { sky: 'grey' }, scene: 'coast', handback: 'northSea' }),
  'stormy-sea': P('Stormy sea', 'a storm: heavy swell breaking, short chop, whitecaps everywhere, spray haze', 'sea', 'sea',
    { clarity: 1.2, absorb: '#5a8a80', deep: '#10262b', depthTint: 0.9, turbidity: 0.22, silt: '#7d8478', ripple: 1.5, rippleSize: 0.35, rough: 0.12, caustics: 0.1, wind: 23, windDir: 230, fetch: 900, waves: 1, choppy: 1.2, whitecaps: 1.05, swell: 2.4, swellDir: 240, swellPeriod: 13, breakers: 1.2, seaHaze: 0.6, sss: 0.6, sssColor: '#4d8f84', shoreFoam: 1.8, runup: 1.5, spray: 2, wet: 0.7, glitter: 0.6 }, { mood: { sky: 'storm' }, scene: 'coast', handback: 'storm' }),
  'plunge-fall': P('Plunge fall', 'a river thrown off a cliff lip into a plunge pool: the sheet turning white, mist and a rainbow at its foot', 'flowing', 'falls',
    { clarity: 4, absorb: '#4db3a6', deep: '#0b4a55', depthTint: 0.8, turbidity: 0.05, flow: 2.4, fallAir: 0.6, fallBreak: 0.45, fallStreaks: 1, fallMist: 1, rainbow: 0.8, boil: 1, spray: 1, wind: 1.5, lap: 0.03, shelter: 0.5, reeds: 0.15, lilies: 0 }, { mood: { sky: 'clear' }, scene: 'falls', style: 'plunge', handback: 'plungeFall' }),
  'rock-cascade': P('Rock cascade', 'water sliding and leaping down a rock staircase into a pool', 'flowing', 'falls',
    { clarity: 3, absorb: '#6fb39c', deep: '#16443f', depthTint: 0.85, turbidity: 0.06, flow: 1.8, fallAir: 0.8, fallBreak: 0.3, fallStreaks: 1.2, fallMist: 0.6, rainbow: 0.5, boil: 0.8, spray: 0.6, wind: 1.5, lap: 0.03, reeds: 0.2, lilies: 0 }, { mood: { sky: 'clear' }, scene: 'falls', style: 'cascade', handback: 'cascadeFall' }),
  'tropical-falls': P('Tropical falls', 'a tall jungle fall into a turquoise pool: thick mist, a bright rainbow, lilies at the edge', 'flowing', 'falls',
    { clarity: 9, absorb: '#3fd6c4', deep: '#057f96', depthTint: 0.8, turbidity: 0.03, silt: '#e9dcbc', caustics: 1.5, flow: 2.8, fallAir: 0.5, fallBreak: 0.55, fallStreaks: 0.9, fallMist: 1.4, rainbow: 1, boil: 1.2, spray: 1.3, wind: 1, lap: 0.03, reeds: 0.3, lilies: 0.2 }, { mood: { sky: 'tropic' }, scene: 'falls', style: 'plunge', handback: 'tropicalFall' }),
  'onyro-glow-falls': P('Onyro glow falls', 'liquid light falling: a glowing sheet, its mist lit from inside, a pearly pool', 'flowing', 'falls',
    { clarity: 3, absorb: '#bff0ff', deep: '#7fd8f0', depthTint: 0.9, turbidity: 0.3, silt: '#eafcff', flow: 2.2, fallAir: 0.45, fallBreak: 0.4, fallStreaks: 0.8, fallMist: 1.3, rainbow: 0.6, boil: 1, spray: 1, glow: 1.6, glowColor: '#9fe8ff', glowReach: 6, pearl: 0.6, silver: 0.5, wind: 0.8, lap: 0.02, reeds: 0.2, lilies: 0.3 }, { mood: { sky: 'pastel' }, scene: 'falls', style: 'plunge', handback: 'glowFall' }),
};
export const HANDBACK_PRESET_IDS = Object.fromEntries(Object.entries(WATER_PRESETS).filter(([, p]) => p.handback).map(([id, p]) => [p.handback, id]));
export const waterPreset = (id, over = {}) => waterKnobs({ ...(WATER_PRESETS[HANDBACK_PRESET_IDS[id] ?? id]?.knobs ?? {}), ...over });

/* device tiers. `pond`: the pond shader's mirror, its resolution cap, caustics */
export const WATER_TIERS = {
  phone: { ssr: false, ssrSteps: 0, mirror: 'sky', mirrorScale: 0, caustics: false, rippleTaps: 2, lakeMirror: 'sky', lakeMirrorScale: 0, fft: [64, 1], seaRings: 110, seaSegments: 192, mistSteps: 2, spray: 0.3, seaSSR: false, pond: { mirror: 'sky', detail: 0, caustics: 0 } },
  laptop: { ssr: true, ssrSteps: 14, mirror: 'sky', mirrorScale: 0, caustics: true, rippleTaps: 3, lakeMirror: 'planar', lakeMirrorScale: 0.35, fft: [128, 2], seaRings: 180, seaSegments: 320, mistSteps: 2, spray: 0.6, seaSSR: false, pond: { detail: 0.35, caustics: 1 } },
  desktop: { ssr: true, ssrSteps: 16, mirror: 'planar', mirrorScale: 0.25, caustics: true, rippleTaps: 3, lakeMirror: 'planar', lakeMirrorScale: 0.5, fft: [256, 2], seaRings: 300, seaSegments: 512, mistSteps: 3, spray: 1, seaSSR: false, pond: { detail: 0.5, caustics: 1 } },
  high: { ssr: true, ssrSteps: 32, mirror: 'planar', mirrorScale: 0.5, caustics: true, rippleTaps: 3, lakeMirror: 'planar', lakeMirrorScale: 0.75, fft: [256, 3], seaRings: 360, seaSegments: 640, mistSteps: 5, spray: 1, seaSSR: true, pond: { detail: 0.75, caustics: 1 } },
};

// ------------------------------------------------------------------------------------------------ the member modules' view
export const KNOBS = Object.fromEntries(Object.entries(WATER_SCHEMA).filter(([, d]) => d.type === 'number' || d.type === 'integer' || d.type === 'color').map(([k, d]) => [k, d.type === 'color'
  ? { group: d.group, color: d.default, say: d.desc }
  : { group: d.group, min: d.min, max: d.max, step: d.step ?? (d.type === 'integer' ? 1 : 0.01), value: d.default, say: d.desc, ...(d.rebuilds && d.group === 'river' ? { shape: true } : {}), ...(d.rebuilds && d.group === 'sea' ? { bake: true } : {}), ...(d.rebuilds && d.group === 'lake' ? { members: true } : {}) }]));
export const TIERS = WATER_TIERS;
export function knobsFor(key = 'mountain-river-turquoise') {
  const k = {}; for (const [name, d] of Object.entries(KNOBS)) k[name] = d.color ?? d.value;
  return Object.assign(k, WATER_PRESETS[HANDBACK_PRESET_IDS[key] ?? key]?.knobs);
}
export function clampKnobs(k) {
  for (const [name, d] of Object.entries(KNOBS)) { if (d.color || typeof k[name] !== 'number') continue; k[name] = Math.min(d.max, Math.max(d.min, k[name])); }
  return k;
}
export function knobSpec() {
  const out = {}; for (const [name, d] of Object.entries(WATER_SCHEMA)) out[name] = { type: d.type, default: d.default, ...(d.min != null ? { min: d.min, max: d.max } : {}), desc: d.desc };
  return out;
}
export const PRESETS = Object.fromEntries(Object.entries(WATER_PRESETS).map(([id, p]) => [id, { name: p.name, knobs: p.knobs, mood: p.mood, scene: p.scene, style: p.style }]));
