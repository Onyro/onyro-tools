import { recipeKnobTable } from './recipe-knobs.js';
// building-styles.js: the style engine. A style is a data pack (a plain object, JSON-safe) that the grammar reads;
// new styles need data, not code. This file holds the pack schema (every field with plain words and a safe range),
// the registry (registerStyle, listStyles, describeStyle) and resolveKnobs(), which turns pack + building type +
// overrides + seed into the flat knob set building.js reads.
// Any numeric field may be a number or a [min, max] range (picked per building); any enum field may be one value or a
// list (one picked per building). That is the pack's "randomness": ranges and lists vary, single values do not.

// ---------------------------------------------------------------------------------------------------------------
// (recipe types' knobs live in recipe-knobs.js)
// Enumerations: names used in packs → indices used by the grammar and the shaders
// ---------------------------------------------------------------------------------------------------------------
export const ENUMS = {
  wall: ['rubble', 'brick', 'ashlar', 'clapboard', 'boards', 'timber-frame', 'earth', 'concrete', 'ribbed', 'panels', 'composite'],
  covering: ['coppi', 'slate', 'flat', 'kawara', 'thatch', 'shingle', 'plain-tile', 'metal', 'sod', 'glass'],
  roof: ['gable', 'hip', 'half-hip', 'mansard', 'gambrel', 'flat', 'lean-to', 'irimoya', 'pyramid', 'spire', 'vault'],
  window: ['casement', 'sash', 'shoji', 'lattice', 'arched', 'pointed', 'picture', 'mashrabiya', 'ribbon'],
  door: ['plank', 'panel', 'sliding', 'arched', 'shopfront', 'barn', 'glazed', 'airlock', 'hangar'],
  shutter: ['louvred', 'plank', 'panel'],
  lintel: ['stone', 'brick', 'none'],
  chimneyAt: ['slope', 'gable', 'centre'],
  metal: ['iron', 'copper', 'zinc'],
  gable: ['plain', 'stepped', 'bell'],
  frame: ['none', 'posts', 'braced'],
  ridge: ['plain', 'kawara'],
  interior: ['home', 'shop', 'japanese', 'office', 'hall', 'barn', 'greenhouse', 'lab'],
  sides: ['front', 'front-back', 'all'],
  columns: ['none', 'posts', 'arcade', 'colonnade'],
  climate: ['temperate', 'humid', 'arid', 'cold', 'coastal'],
};

// ---------------------------------------------------------------------------------------------------------------
// Pack schema. section → field → { type, default, min, max, step, desc, enum?, rebuild? }
// Field names are the knob names the grammar reads (flattened); enum fields become numbers.
// ---------------------------------------------------------------------------------------------------------------
const N = (d, min, max, step, desc, rebuild = true) => ({ type: 'number', default: d, min, max, step, desc, rebuild });
const E = (en, d, desc, rebuild = true) => ({ type: 'enum', enum: en, default: d, desc, rebuild });
export const packSchema = {
  proportions: {
    storeyHeight: N(3.0, 2.2, 5.0, 0.05, 'Floor-to-floor height of an upper storey, in metres.'),
    groundStorey: N(0, 0, 14, 0.05, 'Height of the ground storey if different (shops, halls, naves), in metres; 0 = same as the others.'),
    plinth:       N(0.3, 0, 2.5, 0.05, 'How far the ground floor sits above the street (a podium for temples), in metres.'),
    wallThickness:N(0.5, 0.15, 1.2, 0.05, 'Wall thickness in metres; shows in reveals, parapets and ruined wall tops.'),
    bayWidth:     N(2.6, 1.0, 6.0, 0.05, 'Target spacing of window columns along a facade, in metres.'),
    margin:       N(0.9, 0.15, 3.0, 0.05, 'Plain wall left at each corner before the first window, in metres.'),
    windowWidth:  N(0.85, 0.3, 5.0, 0.01, 'Window opening width, in metres.'),
    windowHeight: N(1.25, 0.3, 7, 0.01, 'Window opening height, in metres.'),
    windowToWall: N(0, 0, 0.95, 0.01, 'Window width as a share of the bay (0 = use the window width above). Modern and curtain walls go high.'),
    sillHeight:   N(0.95, 0, 3.5, 0.01, 'Height of the window sill above its floor, in metres.'),
    doorWidth:    N(1.1, 0.6, 5.0, 0.01, 'Main door width, in metres.'),
    doorHeight:   N(2.2, 1.6, 6.0, 0.01, 'Main door height including any fanlight, in metres.'),
    reveal:       N(0.22, 0.02, 0.8, 0.01, 'How deep windows sit back from the wall face, in metres.'),
    pitch:        N(22, 0, 75, 1, 'Roof slope in degrees (lower tier for mansard, gambrel and irimoya roofs).'),
    upperPitch:   N(18, 0, 60, 1, 'Slope of the upper tier of a mansard, gambrel, half-hip or irimoya roof, in degrees.'),
    tierRise:     N(1.6, 0.3, 6, 0.05, 'Height of the lower tier of a two-tier roof before the upper slope starts, in metres.'),
    overhang:     N(0.45, 0, 2.5, 0.05, 'How far the eaves stick out past the walls, in metres.'),
    rake:         N(0.2, 0, 1.8, 0.05, 'How far the roof sticks out past the gable ends, in metres.'),
    parapet:      N(0.5, 0, 1.5, 0.05, 'Height of the wall around a flat roof, in metres.'),
    lean:         N(0.6, 0, 2.5, 0.05, 'How far the building leans off true, in centimetres per metre of height.'),
    jitter:       N(0.04, 0, 0.25, 0.005, 'Random shifts of windows off their grid, in metres.'),
  },
  massing: {
    storeys:      N(2, 1, 40, 1, 'Storeys when the caller does not say (a range varies them).'),
    footprintWidth: N(11, 2, 120, 0.5, 'Favoured street-front width when no footprint is given, in metres.'),
    footprintDepth: N(9, 2, 60, 0.5, 'Favoured depth when no footprint is given, in metres.'),
    wing:         N(0, 0, 1, 0.05, 'Chance of a rear wing making an L when no footprint is given.'),
    courtyard:    N(0, 0, 1, 1, 'Build around an open courtyard: 1 on, 0 off.'),
    cubes:        N(0, 0, 4, 1, 'Split the massing into this many stepped cubes (0 = one block).'),
    tower:        N(0, 0, 1, 0.05, 'Chance of a small tower or roof room rising one storey above the roof.'),
    setback:      N(0, 0, 4, 0.05, 'How far the top storey steps back from the street front, in metres.'),
    jetty:        N(0, 0, 0.8, 0.01, 'How far each upper storey oversails the one below (timber framing), in metres.'),
    ridgeAcross:  N(0, 0, 1, 1, 'Ridge direction: 0 parallel to the street, 1 gable end facing the street.'),
    gable:        E(ENUMS.gable, 'plain', 'Street gable outline: plain, stepped (crow steps) or bell.'),
    crenellation: N(0, 0, 1, 1, 'Crenellated parapet tops (kasbah, castle): 1 on, 0 off.'),
    taper:        N(0, 0, 0.6, 0.01, 'How much a round tower narrows towards its top (lighthouses, windmills), as a share of its radius.'),
    pilotis:      N(0, 0, 1, 1, 'Lift the building on round columns: the ground floor is left open (modernist pilotis).'),
    cornerTowers: N(0, 0, 1, 1, 'Square towers rising one storey higher at each corner (kasbah, fortified farm): 1 on, 0 off.'),
    towerForm:    E(['plain', 'pagoda'], 'plain', 'What a tower-type building becomes in this style: a plain square tower or a stacked pagoda.'),
    gateForm:     E(['wall', 'torii', 'roofed'], 'wall', 'What a gate-type building becomes: a wall with a gateway, a Shinto torii, or a roofed gateway on posts.'),
    fillet:       N(0, 0, 12, 0.1, 'Round off the footprint\'s corners with this radius, in metres (habitats, arcologies).'),
    cantilever:   N(0, 0, 8, 0.1, 'How far the upper storeys of a slab oversail the lower ones on the front, in metres (megastructures).'),
    terraces:     N(0, 0, 6, 1, 'Step the building back in this many terraces, each with planted edges (arcologies, ziggurats).'),
    organic:      N(0, 0, 1, 1, 'Grow the building as lofted, ribbed pods instead of walls and roofs (alien): 1 on, 0 off.'),
  },
  roof: {
    forms:        E(ENUMS.roof, 'gable', 'Roof forms the style uses (list = picked per building, unless the caller names one).'),
    covering:     E(ENUMS.covering, 'coppi', 'What the roof is covered with.', false),
    ridgeSag:     N(0.06, 0, 0.3, 0.01, 'How much the ridge sags in the middle, in metres.'),
    curvedEaves:  N(0, 0, 1.5, 0.01, 'Upturn of the eave corners (Japan, China, Korea), in metres.'),
    ridge:        E(ENUMS.ridge, 'plain', 'Ridge build: a plain capping, or a tall kawara ridge with end tiles (onigawara).'),
    chimneys:     N(1, 0, 4, 1, 'Number of chimney stacks.'),
    chimneyAt:    E(ENUMS.chimneyAt, 'slope', 'Where chimneys stand: on the slope near the ridge, on the gable ends, or at the ridge centre.'),
    gutters:      N(1, 0, 1, 1, 'Gutters along the eaves with downpipes: 1 on, 0 off.'),
    rainChains:   N(0, 0, 1, 1, 'Rain chains instead of downpipes (Japan): 1 on, 0 off.'),
    dormers:      N(0, 0, 1, 0.05, 'Chance of a dormer window in the roof over each bay.'),
    pentRoof:     N(0, 0, 1.5, 0.05, 'Depth of a small pent roof along the front between ground and first floor (hisashi), in metres.'),
    brackets:     N(0, 0, 1, 1, 'Carved brackets under the eaves: 1 on, 0 off.'),
  },
  openings: {
    window:       E(ENUMS.window, 'casement', 'Window family.'),
    groundWindow: E(['same', ...ENUMS.window], 'same', 'Window family on the ground floor if different (lattice, shopfront picture glass).'),
    glazingCols:  N(2, 1, 8, 1, 'Panes across each window.', false),
    glazingRows:  N(3, 1, 8, 1, 'Panes down each window.', false),
    shutters:     N(1, 0, 1, 0.05, 'Chance that a window has shutters (0 = none anywhere).'),
    shutterOpen:  N(0.6, 0, 1, 0.05, 'Share of shutters left open against the wall; the rest are closed.'),
    shutterKind:  E(ENUMS.shutter, 'louvred', 'Shutter build.'),
    door:         E(ENUMS.door, 'plank', 'Main door family.'),
    fanlight:     N(0, 0, 1, 1, 'Glazed light over the main door: 1 on, 0 off.'),
    lintel:       E(ENUMS.lintel, 'stone', 'What spans each opening.'),
    grille:       N(0, 0, 1, 0.05, 'Chance a ground-floor window has iron bars (rejas).'),
  },
  elements: {
    quoins:       N(1, 0, 1, 1, 'Dressed corner stones: 1 on, 0 off.'),
    baseCourse:   N(0.45, 0, 1.5, 0.05, 'Height of the stone band along the foot of the walls, in metres (0 = none).'),
    stringCourse: N(0, 0, 0.4, 0.01, 'Height of the band at each floor line, in metres (0 = none).'),
    cornice:      N(0, 0, 0.8, 0.01, 'Depth of the moulded cornice under the eaves or parapet, in metres (0 = none).'),
    balconies:    N(0.15, 0, 1, 0.05, 'Chance an upper window becomes a door onto a balcony.'),
    balconyRun:   N(0, 0, 1, 1, 'Balconies run the whole facade (Alpine galleries, Haussmann 2nd/5th floors): 1 on, 0 single.'),
    veranda:      N(0, 0, 3, 0.05, 'Depth of a veranda, porch or engawa along the ground floor, in metres (0 = none).'),
    verandaSides: E(ENUMS.sides, 'front', 'Which sides the veranda runs along.'),
    verandaRail:  N(0, 0, 1, 1, 'Railing along the veranda edge: 1 on, 0 off.'),
    columns:      E(ENUMS.columns, 'none', 'Ground floor open to the street on posts, arches or columns.'),
    awnings:      N(0, 0, 1, 0.05, 'Chance of a fabric awning over a ground-floor opening.'),
    flowerBoxes:  N(0, 0, 1, 0.05, 'Chance of a flower box under an upper window.'),
    signboard:    N(0, 0, 1, 1, 'A wooden signboard over the main door: 1 on, 0 off.'),
    lanterns:     N(0, 0, 1, 0.05, 'Chance of a paper lantern by the door.'),
    noren:        N(0, 0, 1, 1, 'A noren curtain hung in the main door: 1 on, 0 off.'),
    ac:           N(0, 0, 1, 0.05, 'Chance of an air-conditioning unit on the wall per bay.'),
    wires:        N(0, 0, 1, 1, 'Service wires run along the facade: 1 on, 0 off.'),
    beamEnds:     N(0, 0, 1, 1, 'Projecting roof beam ends through the wall (vigas, toron): 1 on, 0 off.'),
    buttresses:   N(0, 0, 1, 1, 'Buttresses or pilasters between bays: 1 on, 0 off.'),
    pinnacles:    N(0, 0, 1, 1, 'Pilasters on every side rising above the parapet into pointed pinnacles (Sahel): 1 on, 0 off.'),
    chhatris:     N(0, 0, 1, 1, 'Small domed pavilions on the corners of a flat roof (India): 1 on, 0 off.'),
    neonSigns:    N(0, 0, 1, 0.05, 'Chance of a projecting vertical sign and a shop fascia that glow at night (Tokyo, Hong Kong).'),
    ladders:      N(0, 0, 1, 0.05, 'Chance of a wooden ladder leaning against a wall up to the roof (pueblos).'),
    lightStrips:  N(0, 0, 1, 0.05, 'Glowing light strips along floor lines, roof edges and door frames; brighter at night.'),
    greebles:     N(0, 0, 1, 0.05, 'Machine clutter on walls and roofs: vents, boxes, conduits, tanks, placed by hash.'),
    antennas:     N(0, 0, 1, 0.05, 'Chance of antennas, whips and small dishes on the roof.'),
    waterTanks:   N(0, 0, 1, 0.05, 'Chance of water tanks on stands on a flat roof.'),
    rebar:        N(0, 0, 1, 0.05, 'Chance of rebar left standing at the corners of a flat roof, ready for the next floor.'),
    solar:        N(0, 0, 1, 0.05, 'Share of the flat roof covered with tilted solar panels.'),
    pipes:        N(0, 0, 1, 0.05, 'Big service pipes and ducts climbing the facades.'),
    holoSigns:    N(0, 0, 1, 0.05, 'Chance of a holographic billboard on an upper facade, glowing at night.'),
    fins:         N(0, 0, 1, 0.05, 'Deep concrete fins and giant louvres across the facade (megastructures).'),
    shafts:       N(0, 0, 4, 1, 'Ventilation shafts and stair cores rising above the roof.'),
    greenFacade:  N(0, 0, 1, 0.05, 'Share of floors with a planted balcony along the facade: planters, shrubs, foliage hanging over the edge.'),
    roofGarden:   N(0, 0, 1, 0.05, 'Chance a flat roof is a garden: lawn, shrubs and trees.'),
    timberFins:   N(0, 0, 1, 0.05, 'Vertical timber fins shading the facade (brise-soleil).'),
  },
  materials: {
    wall:         E(ENUMS.wall, 'rubble', 'Wall build under any render.', false),
    upperWall:    E(['same', ...ENUMS.wall], 'same', 'Wall build of the upper storeys if different (timber over stone).', false),
    frame:        E(ENUMS.frame, 'none', 'Exposed timber frame: none, posts and beams, or braced half-timbering.', false),
    renderCover:  N(1, 0, 1, 0.05, 'Share of the wall under render, limewash or paint (0 = bare).', false),
    renderChance: N(1, 0, 1, 0.05, 'Chance that a building is rendered at all.', false),
    trimCover:    N(0, 0, 1, 0.05, 'Whether sills, quoins and bands are painted over too (1 = whitewashed trims).', false),
    metal:        E(ENUMS.metal, 'iron', 'Gutter and railing metal.', false),
    interior:     E(ENUMS.interior, 'home', 'What the rooms behind the windows look like.', false),
  },
  wear: {
    lichenAmount: N(1, 0, 2, 0.05, 'How readily lichen and moss grow here.', false),
    weathering:   N(1, 0, 2, 0.05, 'How much more or less weathered than the town around it.', false),
    fresh:        N(0, 0, 1, 0.05, 'Fresh paint: 1 repaints walls, shutters and doors.', false),
    climate:      E(ENUMS.climate, 'temperate', 'The climate the style belongs to (sets wear tendencies unless the caller names one).', false),
  },
  randomness: {
    paletteSpread:N(1, 0, 2, 0.05, 'How far colours vary from one building to the next.', false),
  },
  building: {
    ruin:         N(0, 0, 1, 0.05, 'Collapse: 0 intact, 0.4 loses tiles, glass and shutters, 1 leaves a roofless broken shell.'),
    age:          N(-1, -1, 1, 0.01, 'This building\'s own age, 0 new to 1 ancient (−1 = the town\'s age).', false),
    care:         N(0.5, 0, 1, 0.05, 'Upkeep: 0 neglected, 1 kept immaculate. Neglect speeds every kind of wear.', false),
  },
};
export const paletteRoles = {
  wall: 'Render, limewash or paint on the walls.', masonry: 'The stone, brick or earth under the render.', trim: 'Sills, quoins, bands, cornices.',
  shutter: 'Shutters and doors.', frame: 'Window frames and glazing bars.', roof: 'The roof covering.', metal: 'Gutters, pipes, railings.',
  timber: 'Exposed timber: frames, posts, boards, beams.',
};

// flat knob table (for sliders and validation): every schema field except 'forms' becomes a knob
export const buildingKnobs = {};
for (const [sec, fields] of Object.entries(packSchema)) for (const [k, d] of Object.entries(fields)) {
  if (k === 'forms') continue;
  buildingKnobs[k] = d.type === 'enum'
    ? { type: 'number', default: d.enum.indexOf(d.default) - (d.enum[0] === 'same' ? 1 : 0), min: d.enum[0] === 'same' ? -1 : 0, max: d.enum.length - 1 - (d.enum[0] === 'same' ? 1 : 0), step: 1,
        desc: d.desc + ' (' + d.enum.join(', ') + ')', rebuild: d.rebuild, enum: d.enum, section: sec }
    : { ...d, section: sec };
}

// a recipe knob must never share a name with a pack knob: K is one flat table, so the pack's value would win
for (const k of Object.keys(recipeKnobTable)) if (k in buildingKnobs) console.warn(`recipe knob "${k}" clashes with a pack knob`);

// ---------------------------------------------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------------------------------------------
const registry = new Map();
export function registerStyle(pack) {
  if (!pack || !pack.id) throw new Error('registerStyle: a pack needs an id');
  const problems = [];
  for (const [sec, fields] of Object.entries(pack)) {
    if (!packSchema[sec] || typeof fields !== 'object') continue;
    for (const [k, v] of Object.entries(fields)) {
      const d = packSchema[sec][k];
      if (!d) { problems.push(`${sec}.${k} is not a pack field`); continue; }
      const vals = Array.isArray(v) ? v : [v];
      if (d.type === 'enum') { for (const x of vals) if (!d.enum.includes(x)) problems.push(`${sec}.${k}: "${x}" is not one of ${d.enum.join(', ')}`); }
      else for (const x of vals) if (typeof x !== 'number' || x < d.min || x > d.max) problems.push(`${sec}.${k}: ${x} is outside ${d.min}..${d.max}`);
    }
  }
  if (problems.length) console.warn(`style "${pack.id}":`, problems.join('; '));
  registry.set(pack.id, pack);
  return { id: pack.id, problems };
}
export const listStyles = () => [...registry.values()].map(p => ({ id: p.id, label: p.label, region: p.region, era: p.era, types: p.types || [] }));
export const getStyle = s => (s && typeof s === 'object' ? (registry.get(s.id) === s ? s : (registerStyle(s), s)) : registry.get(s));
// every pack field in plain words with its safe range, plus this pack's value
export function describeStyle(id) {
  const p = getStyle(id); if (!p) return null;
  const out = { id: p.id, label: p.label, region: p.region, era: p.era, description: p.description, types: p.types, sections: {} };
  for (const [sec, fields] of Object.entries(packSchema)) {
    out.sections[sec] = Object.entries(fields).map(([k, d]) => ({
      field: k, means: d.desc, range: d.type === 'enum' ? d.enum : [d.min, d.max], default: d.default, value: p[sec]?.[k] ?? null,
    }));
  }
  out.sections.palette = Object.entries(paletteRoles).map(([k, means]) => ({ field: k, means: means + ' A list of sRGB colours [r, g, b] 0..1; one is picked per building.', value: p.palette?.[k] ?? null }));
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Resolve: pack + type + overrides + rnd → flat numeric knobs
// ---------------------------------------------------------------------------------------------------------------
const enumIndex = (en, x) => { const i = en.indexOf(x); return en[0] === 'same' ? i - 1 : Math.max(0, i); };
const pickVal = (d, v, rnd) => {
  if (d.type === 'enum' || d.enum) {
    if (typeof v === 'number') return v;
    const list = Array.isArray(v) ? v : [v];
    return enumIndex(d.enum, list[Math.floor(rnd() * list.length) % list.length]);
  }
  if (Array.isArray(v)) { const x = v[0] + (v[1] - v[0]) * rnd(); return d.step >= 1 ? Math.round(x) : x; }
  return v;
};
export function resolveKnobs(pack, type, overrides = {}, rnd = Math.random) {
  const K = {};
  for (const [sec, fields] of Object.entries(packSchema)) for (const [k, d] of Object.entries(fields)) {
    if (k === 'forms') continue;
    K[k] = pickVal(d, pack?.[sec]?.[k] ?? d.default, rnd);
  }
  const forms = pack?.roof?.forms ?? 'gable', fl = Array.isArray(forms) ? forms : [forms];
  K.roofForm = fl[Math.floor(rnd() * fl.length) % fl.length];
  // the building type adjusts the style: absolute values, ranges, multipliers ({ mul: x }) or enum names
  for (const [k, v] of Object.entries(type?.knobs || {})) applyOne(K, k, v, rnd);
  for (const [k, v] of Object.entries(overrides || {})) applyOne(K, k, v, rnd);
  if (K.windowToWall > 0) K.windowWidth = Math.min(K.windowToWall * K.bayWidth, K.bayWidth - 0.2);
  return K;
}
function applyOne(K, k, v, rnd) {
  if (k === 'roof' || k === 'roofForm') { K.roofForm = Array.isArray(v) ? v[Math.floor(rnd() * v.length)] : v; return; }
  if (!buildingKnobs[k] && recipeKnobTable[k]) { /* a recipe type's knob: numbers, ranges or enum names */
    const rd = recipeKnobTable[k]; if (v == null) return;
    K[k] = typeof v === 'string' && rd.enum ? Math.max(0, rd.enum.indexOf(v)) : Array.isArray(v) ? v[0] + (v[1] - v[0]) * rnd() : +v; return;
  }
  const d = buildingKnobs[k]; if (!d || v == null) return;
  if (typeof v === 'object' && !Array.isArray(v) && 'mul' in v) { K[k] *= v.mul; return; }
  K[k] = pickVal(d, v, rnd);
}

// pick a building's colours from the pack palette; spread blends towards the palette mean for 0 and exaggerates for 2
const FALLBACK = { wall: [[0.85, 0.82, 0.75]], masonry: [[0.6, 0.56, 0.5]], trim: [[0.75, 0.72, 0.66]], shutter: [[0.3, 0.35, 0.3]],
  frame: [[0.9, 0.9, 0.88]], roof: [[0.6, 0.35, 0.22]], metal: [[0.1, 0.1, 0.1]], timber: [[0.36, 0.26, 0.17]] };
export function pickColours(pack, rnd, spread = 1) {
  const pal = { ...FALLBACK, ...(pack?.palette || {}) }, out = {};
  for (const [k, list] of Object.entries(pal)) {
    const mean = [0, 1, 2].map(i => list.reduce((s, c) => s + c[i], 0) / list.length);
    const c = list[Math.floor(rnd() * list.length) % list.length];
    const j = (rnd() - 0.5) * 0.06 * spread;
    out[k] = c.map((x, i) => Math.min(1, Math.max(0, mean[i] + (x - mean[i]) * spread + j)));
  }
  return out;
}
export const toLinear = c => c.map(x => Math.pow(x, 2.2));
export const climateWeights = c => {
  if (c && typeof c === 'object') return [c.humid || 0, c.arid || 0, c.cold || 0, c.coastal || 0];
  const i = typeof c === 'number' ? c : ENUMS.climate.indexOf(c);
  return [i === 1 ? 1 : 0, i === 2 ? 1 : 0, i === 3 ? 1 : 0, i === 4 ? 1 : 0];
};

// --------------------------------------------------------------------------------------------------------------- Record layout (shared with building-materials.js). One record per facade, REC_TEXELS RGBA32F texels; one line per component (texel.slot: name [standard], unit, range: meaning). Written by makeRecord (building.js) and street.js; full table in ATTRIBUTES.md. 0.x bay_w, m, 1–8: bay width along the facade 0.y margin, m, 0–: plain wall before the first bay 0.z bays, count, 0–64: number of window bays 0.w storeys, count, 1–200: storeys on this facade 1.x storey_h, m, 2–8: upper storey height 1.y window_w, m, 0.3–4: window width 1.z window_h, m, 0.4–6: window height 1.w sill_h, m, 0–2: sill height above the storey floor 2.x door_bay, index, -1–63: bay holding the front door, -1 none 2.y door_w, m, 0.6–4: door width 2.z door_h, m, 1.8–6: door height 2.w plinth, m, 0–3: plinth height 3.rgb Cd [Cd], linear rgb, 0–1: wall render or paint colour 3.w seed [seed], —, 0–1: per-building hash, frac(seed × 0.618); varies windows, rooms, lit rooms 4.rgb shutter_cd, linear rgb, 0–1: shutter and door colour 4.w leaf_w, m, 0–2: shutter leaf width, 0 = no shutters 5.rgb frame_cd, linear rgb, 0–1: window frame colour 5.w glazing, code, 0–255: glazing bars: columns × 16 + rows 6.rgb roof_cd, linear rgb, 0–1: roof covering colour 6.w covering, ENUMS.covering, 0–9: roof covering: coppi, slate, flat, kawara, thatch, shingle, plain tile, metal seam, sod, glass 7.rgb metal_cd, linear rgb, 0–1: metal colour 7.w wear [wear], —, 0–3: weathering: age × weathering knob × care × ruin; drives dirt, stains, fade, corrosion 8.rgb trim_cd, linear rgb, 0–1: trim colour (sills, quoins, cornices) 8.w wall_kind, ENUMS.wall, 0–10: wall build: rubble, brick, ashlar, clapboard, boards, timber frame, earth, concrete, ribbed, panels, composite 9.x render_cover, —, 0–1: share of the wall under render 9.y trim_cover, —, 0–1: how much trim the facade carries 9.z eave_h, m, 0–: eave height above the ground 9.w ruin, —, 0–1: ruin state: broken render, missing tiles 10.rgb masonry_cd, linear rgb, 0–1: stone, brick or earth colour under the render 10.w lichen [lichen], —, 0–1: lichen and moss amount (roof growth; per-instance moss adds to it) 11.x ground_y, m, any: ground height at the facade foot (P.y) 11.y metal_kind, ENUMS.metal, 0–2: iron, copper, zinc 11.z rendered, —, 0/1: 1 if the wall is rendered 11.w interior, ENUMS.interior, 0–7: room style behind glass: climate weight: humid (moss, damp) 12.y arid, —, 0–1: climate weight: arid (dust, bleach) 12.z cold, —, 0–1: climate weight: cold (holds snow) 12.w coastal, —, 0–1: climate weight: coastal (salt, corrosion) 13.x ground_storey_h, m, 2–8: ground storey height 13.y upper_wall_kind, ENUMS.wall, -1–10: wall build of the upper storeys, -1 = same as 8.w 13.z facade_len, m, 0–: facade length 13.w frame_style, ENUMS.frame, 0–2: timber frame: none, posts, braced 14.rgb timber_cd, linear rgb, 0–1: timber colour 14.w window_kind, ENUMS.window, 0–8: casement, sash, shoji, lattice, arched, pointed, picture, mashrabiya, ribbon 15.x care, —, 0–1: upkeep: 1 kept, 0 neglected (scales wear) 15.y hero, —, 0/1: 1 while the hero mesh is shown: merged geometry with record fraction 0 collapses (vertex stage) 15.z ground_window_kind, same + ENUMS.window, 0–9: ground-floor window family, 0 = same as 14.w 15.w occupancy, —, 0–1: share of rooms lit at night 16.rgb tint [tint], linear rgb multiplier, 0–1: per-instance colour tint, default 1 16.w tint_amount, —, 0–1: how far base colour moves to colour × tint, default 0 17.x wetness [wetness], —, 0–1: per-instance rain; shaders use max(global wet, this), default 0 17.y snow [snow], —, 0–1: per-instance snow; max(global snow, this), default 0 17.z moss [moss], —, 0–1+: per-instance moss, added to lichen (10.w) on roofs, default 0 17.w attention [attention], —, 0–1: planner attention for this building; stored, read by no shader yet -------------------------------------------------------------------------------------------------------------------
export const REC_TEXELS = 18, REC_PER_ROW = 64, TABLE_W = REC_TEXELS * REC_PER_ROW;
