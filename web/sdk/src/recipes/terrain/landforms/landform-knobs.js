// landform-knobs.js: landform-knobs.js: the system's front door is landforms.js). Ours on top: LANDFORM_SCHEMA (every knob in the shared shape with a tier and planner words), LANDFORMS (each look as a Library landform with the names the planner reaches it by), karstVariety, karstCluster and strataVary. mountain-presets.js — every knob of the mountain system, with one plain sentence and a safe range, plus seven named looks and an auto-namer for user-made ones. Knob groups say what a change costs: 'shape' rebuilds the heightfield and re-runs erosion (seconds) 'erosion' re-runs erosion only (seconds) 'surface', 'air', 'far' are live uniforms (free)

const k = (group, type, def, min, max, desc, step) => ({ group, type, default: def, min, max, desc, ...(step ? { step } : {}) });

export const knobs = {
  // ---- shape: the land before water and gravity touch it
  relief:       k('shape', 'float', 2400, 20, 4500, 'How far the peaks rise above the valley floors, in metres.', 10),
  floor:        k('shape', 'float', 600, -3000, 3500, 'Height of the valley floors above sea level, in metres.', 10),
  scale:        k('shape', 'float', 5200, 1200, 14000, 'Roughly how wide one mountain is, in metres.', 50),
  ridged:       k('shape', 'float', 0.65, 0, 1, 'Knife-edge ridges at 1, soft rounded hills at 0.'),
  sharpness:    k('shape', 'float', 0.55, 0, 1, 'Pointed summits and deep V valleys at 1; broad domes at 0.'),
  warp:         k('shape', 'float', 0.45, 0, 1, 'How much the ridges bend and twist instead of running straight.'),
  massif:       k('shape', 'float', 0.45, 0, 1, 'How much the range breaks into separate massifs with open lowland between.'),
  valleys:      k('shape', 'float', 0.25, 0, 1, 'Flattens valley floors into broad plains.'),
  terraces:     k('shape', 'float', 0, 0, 1, 'Steps the land into ledges and flat-topped tables (mesas, towers).'),
  terraceStep:  k('shape', 'float', 160, 20, 500, 'Height of one terrace step, in metres.', 5),
  strata:       k('shape', 'float', 0.25, 0, 1, 'How different the hard and soft rock layers are; hard layers erode into cliffs.'),
  strataThick:  k('shape', 'float', 90, 10, 400, 'Thickness of one rock layer, in metres.', 5),
  strataVary:   k('shape', 'float', 0, 0, 1, 'How uneven the rock layers are: thick and thin beds, a gentle dip, ledges that change along a canyon instead of even stripes (0: even bands).'),
  octaves:      k('shape', 'int', 9, 4, 11, 'Levels of detail in the starting shape; fewer is smoother.', 1),
  folds:        k('shape', 'float', 0, 0, 1, 'Long parallel ridges and valleys, like folded rock (Appalachians, Zagros).'),
  foldDir:      k('shape', 'float', 40, 0, 180, 'Compass direction the fold ridges run, in degrees.', 1),
  foldWidth:    k('shape', 'float', 1800, 400, 6000, 'Distance from one fold ridge to the next, in metres.', 10),
  volcano:      k('shape', 'float', 0, 0, 4500, 'Height of a volcano at the centre, in metres; 0 for none.', 10),
  volcanoRadius:k('shape', 'float', 9000, 1500, 30000, 'How far the volcano spreads from its summit, in metres.', 100),
  volcanoX:     k('shape', 'float', 0, -6000, 6000, 'Where the volcano stands, east of the centre, in metres.', 50),
  volcanoZ:     k('shape', 'float', 0, -6000, 6000, 'Where the volcano stands, south of the centre, in metres.', 50),
  shield:       k('shape', 'float', 0, 0, 1, 'Steep cone like Fuji at 0; broad gentle dome like Mauna Loa at 1.'),
  crater:       k('shape', 'float', 0.06, 0, 0.3, 'Size of the summit crater (a wide caldera on shields), as a share of the volcano.'),
  cones:        k('shape', 'float', 0, 0, 1, 'How many small cinder cones dot the land.'),
  domes:        k('shape', 'float', 0, 0, 800, 'Height of lone rock domes rising from the plain (Uluru, Wadi Rum), in metres; 0 for none.', 5),
  domeSpacing:  k('shape', 'float', 3000, 600, 9000, 'Roughly how far apart the rock domes stand, in metres.', 50),
  karst:        k('shape', 'float', 0, 0, 400, 'Height of limestone towers (Guilin, Ha Long), in metres; 0 for none.', 5),
  karstSpacing: k('shape', 'float', 280, 120, 900, 'Roughly how far apart the towers stand, in metres.', 5),
  karstVariety: k('shape', 'float', 0, 0, 1, 'How different the towers are from each other: girth, sheer or sloping sides, domed or pointed crowns, lumpy footprints (0: all one shape).'),
  karstCluster: k('shape', 'float', 0, 0, 1, 'How much the towers gather in groups that rise and fall together, with open flood plains between (0: spread evenly).'),
  buttes:       k('shape', 'float', 0, 0, 600, 'Height of flat-topped buttes and mesas standing on the plain (Monument Valley), in metres; 0 for none.', 5),
  butteSpacing: k('shape', 'float', 2600, 800, 8000, 'Roughly how far apart the buttes stand, in metres.', 50),
  mainDome:     k('shape', 'float', 0, 0, 800, 'Height of one rock dome placed exactly (Uluru), in metres; 0 for none.', 5),
  mainDomeX:    k('shape', 'float', 0, -6000, 6000, 'Where the placed dome stands, east of the centre, in metres.', 50),
  mainDomeZ:    k('shape', 'float', 0, -6000, 6000, 'Where the placed dome stands, south of the centre, in metres.', 50),
  mainDomeLength:k('shape', 'float', 3600, 400, 12000, 'Length of the placed dome, in metres (it is about half as wide).', 50),
  mainDomeDir:  k('shape', 'float', 25, 0, 180, 'Compass direction the long side of the placed dome runs, in degrees.', 1),
  craters:      k('shape', 'float', 0, 0, 1, 'How densely impact craters cover the ground, at three sizes (few big, many small).'),
  craterSize:   k('shape', 'float', 1500, 100, 8000, 'Typical size of the biggest craters, in metres.', 10),
  craterAge:    k('shape', 'float', 0.5, 0, 1, 'Fresh sharp craters at 0, worn and softened at 1 (each crater varies around this).'),
  mainCrater:   k('shape', 'float', 0, 0, 6000, 'Rim radius of one crater placed exactly (Meteor Crater), in metres; 0 for none.', 10),
  mainCraterX:  k('shape', 'float', 0, -6000, 6000, 'Where the placed crater is, east of the centre, in metres.', 50),
  mainCraterZ:  k('shape', 'float', 0, -6000, 6000, 'Where the placed crater is, south of the centre, in metres.', 50),
  canyon:       k('shape', 'float', 0, 0, 3000, 'Depth of a canyon cut through the land, in metres; 0 for none.', 10),
  canyonWidth:  k('shape', 'float', 2500, 200, 12000, 'Width of the canyon from rim to rim, in metres.', 50),
  canyonDir:    k('shape', 'float', 70, 0, 180, 'Compass direction the canyon runs, in degrees.', 1),
  canyonX:      k('shape', 'float', 0, -6000, 6000, 'Where the canyon passes, east of the centre, in metres.', 50),
  canyonZ:      k('shape', 'float', 0, -6000, 6000, 'Where the canyon passes, south of the centre, in metres.', 50),
  canyonMeander:k('shape', 'float', 0.5, 0, 1.5, 'How much the canyon winds.'),
  canyonSteps:  k('shape', 'float', 0.6, 0, 1, 'Stepped walls of cliffs and ledges at 1, smooth slopes at 0.'),
  tilt:         k('shape', 'float', 0, -80, 80, 'How much the whole land rises toward tiltDir, in metres per kilometre (gives a coast its inland).', 1),
  tiltDir:      k('shape', 'float', 0, 0, 360, 'Compass direction the land rises toward, in degrees.', 1),
  seaLevel:     k('shape', 'float', -1000, -1000, 1500, 'Height of the sea, in metres (−1000 for no sea). Water itself comes from the lakes-and-coasts helper.', 5),
  cliffs:       k('shape', 'float', 0, 0, 1, 'How sharply the land rises from the sea in cliffs.'),
  cliffHeight:  k('shape', 'float', 90, 10, 400, 'Height of the sea cliffs, in metres.', 5),
  dunes:        k('shape', 'float', 0, 0, 1, 'How much wind-blown sand covers the low ground and forms dunes.'),
  duneScale:    k('shape', 'float', 400, 60, 2500, 'Distance from one dune crest to the next, in metres.', 10),
  duneHeight:   k('shape', 'float', 30, 2, 250, 'Height of the dunes, in metres.', 1),
  duneType:     k('shape', 'float', 0, 0, 1, 'Long crests across the wind at 0, crescent barchans at 0.5, star dunes at 1.'),
  sandLevel:    k('shape', 'float', 600, -3000, 5000, 'Sand settles below this height, in metres.', 10),

  // ---- erosion: water carving gullies, gravity shedding scree
  iterations:   k('erosion', 'int', 360, 0, 2000, 'How long the rain falls; more carves deeper gullies (costs build time).', 10),
  glacial:      k('erosion', 'float', 0, 0, 1, 'Ice-age glaciers: U-shaped valleys, cirques and sharp horns. 0 for none.'),
  glacierLine:  k('erosion', 'float', 2300, -500, 4500, 'Height above which glacier ice builds up, in metres.', 10),
  ice:          k('erosion', 'float', 0.4, 0, 1, 'How much of the glacier ice is still there today (0 = all melted).'),
  channelHead:  k('erosion', 'float', 0.5, 0.02, 3, 'How much ground must drain before a stream starts cutting, in hectares; small makes dense badland rills.'),
  ribs:         k('erosion', 'float', 8, 0, 30, 'Height of the spurs and gullies ribbing steep rock faces, in metres.', 0.5),
  ribWidth:     k('erosion', 'float', 45, 25, 120, 'Distance between the rock ribs, in metres.', 1),
  drainageExponent: k('erosion', 'float', 0.45, 0.25, 0.75, 'How much more the big rivers cut than small streams; higher gives deeper main valleys.'),
  incisionLimit:k('erosion', 'float', 3, 0.3, 12, 'Most a river can cut down in one step, in metres (keeps steep gorges stable).', 0.1),
  basinFill:    k('erosion', 'float', 0.25, 0, 2, 'How fast closed hollows fill with sediment each step, in metres (flat valley floors, lake beds).', 0.01),
  hardRock:     k('erosion', 'float', 0.8, 0, 1, 'How much the hard rock layers resist water, ice and frost (cliffs and ledges at 1).'),
  iceFlow:      k('erosion', 'float', 0.08, 0.01, 0.25, 'How quickly glacier ice spreads downhill (higher: longer, thinner glaciers).', 0.005),
  iceSnowfall:  k('erosion', 'float', 0.5, 0.05, 2, 'Ice added each step above the glacier line, in metres (more: thicker glaciers, deeper troughs).', 0.01),
  iceDepthCap:  k('erosion', 'float', 700, 100, 2000, 'Deepest the glacier ice is allowed to get, in metres.', 10),
  rivers:       k('erosion', 'float', 1, 0, 3, 'How hard streams cut down into the land; carves the branching gullies and valleys.'),
  creep:        k('erosion', 'float', 0.5, 0, 1, 'Soil creeping downhill between the gullies; smooths hillsides.'),
  rain:         k('erosion', 'float', 0.4, 0, 3, 'Rain washing loose soil downhill each step (sediment fans, softer slopes); 0 turns the wash off.'),
  capacity:     k('erosion', 'float', 1, 0, 3, 'How much rock and soil running water can carry.'),
  erodeRate:    k('erosion', 'float', 0.5, 0, 1, 'How fast water picks up soil.'),
  depositRate:  k('erosion', 'float', 0.6, 0, 1, 'How fast slowing water drops what it carries (fans and valley fill).'),
  evaporation:  k('erosion', 'float', 0.35, 0.02, 1, 'How quickly standing water dries up; low values make wide wet valleys.'),
  talus:        k('erosion', 'float', 40, 20, 65, 'Steepest slope loose scree can rest on, in degrees; above it rock falls.', 0.5),
  thermal:      k('erosion', 'float', 0.5, 0, 1, 'How strongly frost and gravity shed rock down steep faces.'),

  // ---- surface: what covers the ground
  snowLine:     k('surface', 'float', 2350, -500, 10000, 'Height where snow starts to lie, in metres.', 10),
  snowBlend:    k('surface', 'float', 260, 20, 1200, 'How gradually the snow fades out below the snow line, in metres.', 5),
  snowSlope:    k('surface', 'float', 50, 20, 75, 'Steepest slope snow can cling to, in degrees.', 0.5),
  lee:          k('surface', 'float', 0.6, 0, 1, 'How much more snow lies on sheltered, downwind slopes.'),
  snowCover:    k('surface', 'float', 1, 0, 2.5, 'How much snow lies overall: above 1 the snow line drops and snow clings to steeper faces (winter), below 1 it thins to the summits.'),
  snowGully:    k('surface', 'float', 1, 0, 3, 'How strongly gullies, couloirs and hollows hold snow below the line.'),
  snowShade:    k('surface', 'float', 1, 0, 3, 'How much longer snow lasts on the shaded, north-facing slopes than on sunny ones.'),
  snowScour:    k('surface', 'float', 1, 0, 3, 'How bare the wind scours the ridges and convex crests.'),
  snowRock:     k('surface', 'float', 0, 0, 1, 'How much rock breaks through the snow on steep faces, in patches.'),
  windDir:      k('surface', 'float', 250, 0, 360, 'Direction the prevailing wind comes from, in compass degrees.', 1),
  treeLine:     k('surface', 'float', 1900, -10000, 5000, 'Height where forest gives way to open ground, in metres.', 10),
  treeBlend:    k('surface', 'float', 160, 10, 800, 'How ragged the tree line is, in metres.', 5),
  forest:       k('surface', 'float', 0.7, 0, 1, 'How much of the ground below the tree line is forest.'),
  forestSlope:  k('surface', 'float', 36, 10, 80, 'Steepest slope trees grow on, in degrees.', 0.5),
  rockSlope:    k('surface', 'float', 34, 15, 70, 'Slope where bare rock starts to show, in degrees.', 0.5),
  scree:        k('surface', 'float', 0.6, 0, 1, 'How much loose scree collects below cliffs and in gully fans.'),
  strataShow:   k('surface', 'float', 0.35, 0, 1, 'How visible the rock layers are as bands on cliffs.'),
  grassDry:     k('surface', 'float', 0.35, 0, 1, 'Dry, golden grass at 1; lush green at 0.'),
  detail:       k('surface', 'float', 0.8, 0, 1, 'Fine surface texture up close.'),
  blendSharp:   k('surface', 'float', 0.6, 0, 1, 'How crisply ground covers meet (patchy edges at 1, soft fades at 0).'),
  cliffGreen:   k('surface', 'float', 0, 0, 1, 'Shrubs and trees clinging to cliffs below the tree line (karst towers, wet gorges).'),
  rockRough:    k('surface', 'float', 3, 0, 10, 'How rough rock faces are up close, in metres of bumps (within ~800 m).', 0.1),
  lakes:        k('surface', 'float', 1, 0, 1, 'Fill closed basins with lakes (handed to the lake helper); off where rock drains them (basalt, karst).', 1),
  playa:        k('surface', 'float', 0, 0, 1, 'White salt crust on flat dry basins.'),
  hoodoos:      k('surface', 'float', 0, 0, 1, 'Rock pillars standing up close (badlands); built only near the camera.'),
  hoodooHeight: k('surface', 'float', 16, 3, 40, 'Height of the hoodoos, in metres.', 0.5),
  glow:         k('surface', 'float', 0, 0, 1, 'Soft inner light on lit slopes, for the dreamlike look.'),

  // ---- air: atmospheric perspective and valley fog
  haze:         k('air', 'float', 1, 0, 6, 'Dust and moisture in the air; more makes distant land paler.'),
  rayleigh:     k('air', 'float', 1, 0, 3, 'Blue of the air itself; more makes distant ridges bluer.'),
  hazeHeight:   k('air', 'float', 1400, 200, 15000, 'How high the haze reaches, in metres.', 10),
  fog:          k('air', 'float', 0, 0, 1, 'Thickness of the fog lying in the valleys.'),
  fogBase:      k('air', 'float', 700, -200, 3500, 'Height of the top of the valley fog, in metres.', 10),
  fogThick:     k('air', 'float', 120, 10, 800, 'How softly the fog thins above its top, in metres.', 5),
  fogDrift:     k('air', 'float', 0.3, 0, 1, 'How fast the fog drifts and breaks up (slows to still for reduced motion).'),
  contrastKeep: k('air', 'float', 0.5, 0, 1, 'Keeps shaded faces darker than lit ones far away (light shafts in the haze).'),
  tint:         k('air', 'float', 0, 0, 1, 'Pulls the haze colour toward the palette haze colour (pastel worlds).'),
  skyFill:      k('air', 'float', 0, 0, 1, 'Evens out the sky from horizon to zenith (dusty skies scatter light many times).'),
  sunSize:      k('air', 'float', 0.53, 0.1, 2, 'Size of the sun disc, in degrees (Mars 0.35).', 0.01),
  halo:         k('air', 'float', 0, 0, 1, 'Glow around the sun in the palette halo colour (blue on Mars: its dust scatters blue forward).'),
  sunStrength:  k('air', 'float', 2.8, 0.5, 8, 'How bright the sunlight is before the air dims it.', 0.05),
  skyLight:     k('air', 'float', 1, 0, 3, 'How much light the sky adds in shadow (0 = black shadows).', 0.01),
  aeKey:        k('air', 'float', 0.37, 0.05, 1.5, 'Average scene brightness the automatic exposure aims for.', 0.01),
  aeHighlights: k('air', 'float', 1.6, 0.3, 5, 'Brightness the brightest 5% of the picture may reach before exposure backs off (stops washout).', 0.05),
  aeAdapt:      k('air', 'float', 0.45, 0, 1, 'How fully exposure follows the scene: 1 makes dusk as bright as noon, 0 never adapts.'),
  aeSpeed:      k('air', 'float', 2, 0.1, 10, 'How quickly exposure settles after the view changes.', 0.1),
  autoExposure: k('air', 'float', 1, 0, 1, 'How much the exposure follows the scene (0 = fixed); exposure then acts as compensation.'),
  exposure:     k('air', 'float', 1, 0.3, 3, 'Overall brightness.'),

  // ---- far land: the distant ranges
  farRelief:    k('far', 'float', 2200, 0, 5000, 'How tall the distant ranges stand, in metres.', 10),
  farScale:     k('far', 'float', 9000, 2000, 30000, 'How wide the distant mountains are, in metres.', 100),
  farStart:     k('far', 'float', 20000, 5000, 40000, 'Where the distant ranges begin, in metres from the centre.', 100),
  farEnd:       k('far', 'float', 60000, 20000, 90000, 'Where the land ends at the horizon, in metres.', 500),
  skylineFit:   k('far', 'float', 1, 0, 1, 'How exactly the farthest ridge follows a given skyline.'),
  planetRadius: k('far', 'float', 6371, 500, 10000, 'Radius of the planet, in kilometres; small worlds have close horizons (Moon 1737, Mars 3390).', 1),
  curvature:    k('far', 'float', 1, 0, 1, 'Drop of the land with the curve of the Earth (1 is real).'),
};

// every palette colour is a knob too (group 'colour'): presets fill them from their palette
export const COLOUR_KNOBS = {
  colGrass: ['grass', 'Lush grass and meadow.'], colGrassDry: ['grassDry', 'Dry, sunburnt grass and heath.'],
  colForest: ['forest', 'Forest canopy seen from above.'], colRock: ['rock', 'Main rock colour on cliffs and faces.'],
  colRock2: ['rock2', 'Second rock colour, for strata bands and crater rays.'], colScree: ['scree', 'Loose scree and talus fans.'],
  colSnow: ['snow', 'Snow.'], colSand: ['sand', 'Sand and dunes.'], colSalt: ['salt', 'Salt crust on dry flats.'],
  colIce: ['ice', 'Glacier ice.'], colHaze: ['haze', 'Colour the haze leans toward when tint is up (pastel and dusty skies).'],
  colFog: ['fog', 'Valley fog.'], colHalo: ['halo', 'Glow around the sun when halo is up (blue on Mars).'],
};
for (const [n, [pal, desc]] of Object.entries(COLOUR_KNOBS)) knobs[n] = { group: 'colour', type: 'color', default: null, min: '#000000', max: '#ffffff', desc, palette: pal };
/** palette colours from a knob set */
export const coloursFromKnobs = (K) => Object.fromEntries(Object.entries(COLOUR_KNOBS).filter(([n]) => typeof K[n] === 'string').map(([n, [pal]]) => [pal, K[n]]));

// palettes: linear-ish sRGB hex; the shader converts them to linear
const SSI = { sand: '#c4a271', salt: '#e6e1d6', ice: '#c9d8e6' };
export const palettes = {
  alps:      { grass: '#4d5e3a', grassDry: '#857f5c', forest: '#1f2f1b', rock: '#6c6863', rock2: '#8b857b', scree: '#8e887f', snow: '#f4f6fa', haze: '#b9cbe2', fog: '#e9eef3' },
  highlands: { grass: '#556035', grassDry: '#6f5a40', forest: '#2c3a24', rock: '#6f6a64', rock2: '#55504b', scree: '#8f877c', snow: '#eef1f4', haze: '#b6c3cf', fog: '#e1e6ea' },
  dolomites: { grass: '#5f7c37', grassDry: '#a49a60', forest: '#22341c', rock: '#b3a996', rock2: '#9c8f78', scree: '#c0b8aa', snow: '#f6f7f9', haze: '#c3d3e6', fog: '#eef2f5' },
  tuscan:    { grass: '#5f6a3a', grassDry: '#9a8250', forest: '#26351f', rock: '#a28c6c', rock2: '#8a7356', scree: '#b9a385', snow: '#f2f2f0', haze: '#d6d2c0', fog: '#efe9dc' },
  iceland:   { sand: '#2b2927', grass: '#4a5535', grassDry: '#5f5c45', forest: '#33452a', rock: '#3d3b39', rock2: '#2b2a29', scree: '#4a4643', snow: '#f1f4f7', haze: '#b7c6d2', fog: '#e4e9ec' },
  mesas:     { grass: '#86744c', grassDry: '#a8825a', forest: '#5d6339', rock: '#a24f2c', rock2: '#c4855a', scree: '#b97a52', snow: '#f3efe9', haze: '#e3c9ad', fog: '#f1e3d3' },
  fuji:      { grass: '#4f5f37', grassDry: '#7b7350', forest: '#1f2e1c', rock: '#4a4442', rock2: '#6b5c55', scree: '#5a524e', snow: '#f4f6fa', haze: '#bccbe0', fog: '#e8edf2' },
  hawaii:    { grass: '#3f5a2c', grassDry: '#7d6f45', forest: '#1d3519', rock: '#2e2b2a', rock2: '#4a3a33', scree: '#3a3533', snow: '#eef2f6', haze: '#b9cde0', fog: '#e6edf2' },
  karst:     { grass: '#56702f', grassDry: '#8a8a4c', forest: '#22401f', rock: '#7f7d76', rock2: '#6e6c66', scree: '#8c8a82', snow: '#f2f4f6', haze: '#c4d0d2', fog: '#e9eeee' },
  folds:     { grass: '#4f6433', grassDry: '#867c4f', forest: '#24371f', rock: '#6f6a62', rock2: '#5a554f', scree: '#857e73', snow: '#f0f2f4', haze: '#b9c7d6', fog: '#e4e9ee' },
  uluru:     { grass: '#7d7444', grassDry: '#a07a4c', forest: '#4f5631', rock: '#a8482a', rock2: '#c0603a', scree: '#a85d3c', snow: '#f2efe9', haze: '#d9c3ac', fog: '#efe2d4', sand: '#b8693f' },
  badlands:  { grass: '#7b7550', grassDry: '#a49468', forest: '#4e5536', rock: '#b9a891', rock2: '#9a6e57', scree: '#c2b39c', snow: '#f2f0ec', haze: '#cfcac0', fog: '#ece7de' },
  erg:       { grass: '#8e7b4e', grassDry: '#b3925c', forest: '#5d6339', rock: '#8a5a3a', rock2: '#a7744d', scree: '#a07a55', snow: '#f3efe9', haze: '#e0cdb0', fog: '#f1e5d4', sand: '#d4a868' },
  namib:     { grass: '#8a7a50', grassDry: '#a98b5c', forest: '#5d6339', rock: '#4b4038', rock2: '#6b5546', scree: '#7a6656', snow: '#f3efe9', haze: '#d9c8b4', fog: '#efe4d6', sand: '#c46a3a', salt: '#ece6da' },
  wadirum:   { grass: '#8a7a50', grassDry: '#a98b5c', forest: '#5d6339', rock: '#9c4f30', rock2: '#c27a4f', scree: '#b06b45', snow: '#f3efe9', haze: '#e0c6aa', fog: '#f0e2d2', sand: '#c9814c' },
  norway:    { grass: '#4a6233', grassDry: '#7c7a52', forest: '#1d2d1b', rock: '#5f5d5a', rock2: '#7a7670', scree: '#7d7871', snow: '#f4f6fa', haze: '#b6c6d6', fog: '#e3e9ef', ice: '#c4d6e6' },
  seacliffs: { grass: '#4d6a30', grassDry: '#867f50', forest: '#24371f', rock: '#5c5853', rock2: '#77706a', scree: '#837c73', snow: '#f0f2f4', haze: '#bccad6', fog: '#e6ebef' },
  moon:      { grass: '#6f6c68', grassDry: '#85827c', forest: '#5a5855', rock: '#5c5a57', rock2: '#7b7874', scree: '#76736e', snow: '#9a9894', haze: '#000000', fog: '#000000', sand: '#66635f', salt: '#8e8b86', ice: '#9a9894' },
  mare:      { grass: '#393836', grassDry: '#43413d', forest: '#43423f', rock: '#3f3d3b', rock2: '#55524e', scree: '#4a4844', snow: '#8a8884', haze: '#000000', fog: '#000000', sand: '#454340', salt: '#7a7772', ice: '#8a8884' },
  mars:      { grass: '#8a5235', grassDry: '#a2633d', forest: '#6e4430', rock: '#6b3a27', rock2: '#93573a', scree: '#7d472e', snow: '#e6ded6', haze: '#c8976a', fog: '#d6ad86', sand: '#3a2f2a', salt: '#c4ae95', ice: '#ece4dc', halo: '#6c9ad6' },
  canyon:    { grass: '#7f7a4c', grassDry: '#a08a5c', forest: '#4a5233', rock: '#a4532f', rock2: '#c98a5a', scree: '#b06e48', snow: '#f1ede7', haze: '#c9c2b8', fog: '#ece4d8', sand: '#c08a5c' },
  meteor:    { grass: '#8d7f58', grassDry: '#b39a6a', forest: '#5d6339', rock: '#9b7e5c', rock2: '#c1a47c', scree: '#b29874', snow: '#f1ede7', haze: '#d9cbb6', fog: '#efe4d4', sand: '#c4a77a' },
  dreamland: { grass: '#a08fd0', grassDry: '#dba2be', forest: '#7766b0', rock: '#d4a9c8', rock2: '#ab98da', scree: '#e2bfd2', snow: '#fbf4ff', haze: '#efc0da', fog: '#f6d9e9' },
};

for (const p of Object.values(palettes)) for (const [k2, v] of Object.entries(SSI)) p[k2] = p[k2] || v;
for (const p of Object.values(palettes)) p.halo = p.halo || '#ffffff';
for (const [n, [pal]] of Object.entries(COLOUR_KNOBS)) knobs[n].default = palettes.alps[pal];

// Each look lists only what differs from the defaults.
export const presets = {
  'Alps': { palette: 'alps', knobs: { glacial: 0.6, glacierLine: 1500, ice: 0.3, ribs: 22, snowCover: 1.35, snowGully: 1.8, snowShade: 1.6, snowScour: 1.5, snowRock: 0.45 } },
  'Scottish highlands': { palette: 'highlands', knobs: {
    relief: 950, floor: 60, scale: 4200, ridged: 0.2, sharpness: 0.15, warp: 0.55, massif: 0.5, valleys: 0.45, strata: 0.15,
    iterations: 420, talus: 30, thermal: 0.8, evaporation: 0.25,
    snowLine: 950, snowBlend: 160, treeLine: 320, forest: 0.25, rockSlope: 32, scree: 0.45, grassDry: 0.55,
    haze: 1.15, rayleigh: 0.8, hazeHeight: 900, farRelief: 900, farScale: 7000 } },
  'Dolomites': { palette: 'dolomites', knobs: {
    relief: 2300, floor: 1200, scale: 3800, ridged: 0.8, sharpness: 0.75, massif: 0.7, valleys: 0.45, terraces: 0.55, terraceStep: 220,
    strata: 0.85, strataThick: 70, iterations: 300, talus: 34, thermal: 0.75, ribs: 24, ribWidth: 38,
    snowLine: 2900, snowSlope: 42, snowCover: 1.45, snowGully: 2, snowShade: 1.6, snowScour: 1.4, snowRock: 0.5, treeLine: 2050, rockSlope: 30, scree: 0.85, strataShow: 0.8, rockRough: 5,
    haze: 0.8, farRelief: 2400 } },
  'Tuscan hills': { palette: 'tuscan', knobs: {
    relief: 420, floor: 120, scale: 3200, ridged: 0.1, sharpness: 0.1, warp: 0.35, massif: 0.3, valleys: 0.35, strata: 0.1,
    iterations: 260, talus: 28, thermal: 0.6, evaporation: 0.4,
    snowLine: 4500, treeLine: 3000, forest: 0.62, forestSlope: 28, rockSlope: 40, scree: 0.1, grassDry: 0.4, strataShow: 0.1,
    haze: 1.3, rayleigh: 0.7, hazeHeight: 900, farRelief: 600, farScale: 6000 } },
  'Icelandic volcanic': { palette: 'iceland', knobs: {
    relief: 1150, floor: 150, scale: 5200, ridged: 0.45, sharpness: 0.35, warp: 0.3, massif: 0.45, valleys: 0.45, terraces: 0.4, terraceStep: 240,
    strata: 0.7, strataThick: 45, cones: 0.35, dunes: 0.9, duneHeight: 3, duneScale: 140, duneType: 0, sandLevel: 520, iterations: 480, talus: 33, thermal: 0.7, evaporation: 0.2,
    snowLine: 1080, snowBlend: 160, lee: 0.9, snowCover: 1.15, snowGully: 1.8, snowShade: 1.5, snowScour: 1.6, snowRock: 0.3, treeLine: -200, forest: 0, rockSlope: 22, scree: 0.9, grassDry: 0.25, strataShow: 0.65,
    haze: 0.9, rayleigh: 0.9, farRelief: 1200, farScale: 11000 } },
  'Desert mesas': { palette: 'mesas', knobs: {
    relief: 120, floor: 1550, scale: 4200, ridged: 0.15, sharpness: 0.2, warp: 0.6, massif: 0.2, valleys: 0.8, terraces: 0.3, terraceStep: 60,
    buttes: 300, butteSpacing: 2600, dunes: 0.25, duneHeight: 5, duneScale: 180, sandLevel: 1700,
    strata: 0.95, strataThick: 35, iterations: 260, rain: 0.6, talus: 36, thermal: 0.9, evaporation: 0.7,
    snowLine: 4800, treeLine: 2200, forest: 0.08, forestSlope: 18, rockSlope: 26, scree: 0.8, grassDry: 1, strataShow: 0.95,
    haze: 1.2, rayleigh: 0.9, hazeHeight: 2000, farRelief: 700, farScale: 8000 } },
  'Norwegian fjords': { palette: 'norway', knobs: {
    relief: 1700, floor: -350, scale: 6000, ridged: 0.55, sharpness: 0.45, massif: 0.35, valleys: 0.2, seaLevel: 0,
    glacial: 0.9, glacierLine: 500, ice: 0.25, ribs: 12, iterations: 300, talus: 42, thermal: 0.6,
    snowLine: 1150, snowBlend: 220, treeLine: 450, forest: 0.6, rockSlope: 30, scree: 0.6, haze: 1.1, farRelief: 1500 } },
  'Stratovolcano': { palette: 'fuji', knobs: {
    relief: 350, floor: 200, scale: 5000, ridged: 0.2, sharpness: 0.3, massif: 0.3, valleys: 0.5,
    volcano: 3300, volcanoRadius: 9500, shield: 0, crater: 0.05, iterations: 380, rivers: 1.3, talus: 36, thermal: 0.5, strata: 0.15,
    snowLine: 2650, snowBlend: 300, snowSlope: 45, treeLine: 1700, forest: 0.8, rockSlope: 31, scree: 0.8, grassDry: 0.4, haze: 1.1, farRelief: 900 } },
  'Hawaiian shield': { palette: 'hawaii', knobs: {
    relief: 250, floor: -700, scale: 5000, ridged: 0.2, sharpness: 0.2, massif: 0.2, seaLevel: 0, cliffs: 0.5, cliffHeight: 40,
    volcano: 4400, volcanoRadius: 24000, shield: 1, crater: 0.1, lakes: 0, cones: 0.25, iterations: 420, rivers: 1.6, strata: 0.3, strataThick: 30,
    snowLine: 4200, treeLine: 1500, forest: 0.7, forestSlope: 45, rockSlope: 24, scree: 0.7, grassDry: 0.3, haze: 0.9, farRelief: 0 } },
  'Guilin karst': { palette: 'karst', knobs: {
    relief: 90, floor: 150, scale: 3000, ridged: 0.1, sharpness: 0.1, massif: 0.2, valleys: 0.8,
    karst: 210, karstSpacing: 330, karstVariety: 0.8, karstCluster: 0.55, lakes: 0, iterations: 70, rivers: 0.12, talus: 62, thermal: 0.05,
    snowLine: 4500, treeLine: 2000, forest: 0.9, forestSlope: 70, rockSlope: 58, cliffGreen: 0.85, scree: 0.15, strataShow: 0.3, grassDry: 0.2,
    haze: 2.2, hazeHeight: 600, fog: 0.4, fogBase: 210, fogThick: 60, farRelief: 300, farScale: 3500 } },
  'Ha Long bay': { palette: 'karst', knobs: {
    relief: 40, floor: -30, scale: 3000, ridged: 0.1, sharpness: 0.1, massif: 0.2, valleys: 0.6, seaLevel: 0,
    karst: 170, karstSpacing: 420, karstVariety: 0.8, karstCluster: 0.5, iterations: 60, rivers: 0.1, talus: 62, thermal: 0.05,
    snowLine: 4500, treeLine: 2000, forest: 0.85, forestSlope: 70, rockSlope: 55, cliffGreen: 0.8, scree: 0.1, strataShow: 0.3, grassDry: 0.25,
    haze: 2.0, hazeHeight: 500, farRelief: 200, farScale: 3000 } },
  'Appalachian folds': { palette: 'folds', knobs: {
    relief: 950, floor: 250, scale: 5000, ridged: 0.3, sharpness: 0.25, massif: 0.15, valleys: 0.35, folds: 0.9, foldDir: 40, foldWidth: 1900,
    iterations: 360, talus: 34, snowLine: 3000, treeLine: 2000, forest: 0.95, forestSlope: 40, rockSlope: 38, scree: 0.2, grassDry: 0.3,
    haze: 1.6, hazeHeight: 1100, farRelief: 600, farScale: 6000 } },
  'Uluru inselberg': { palette: 'uluru', knobs: {
    relief: 60, floor: 500, scale: 6000, ridged: 0.1, sharpness: 0.1, massif: 0.2, valleys: 0.8,
    mainDome: 348, mainDomeLength: 3600, mainDomeDir: 25, mainDomeZ: -1500, domes: 220, domeSpacing: 5200, iterations: 160, rain: 0.2, rivers: 0.7, strata: 0.3,
    dunes: 0.35, duneScale: 500, duneHeight: 8, duneType: 0, sandLevel: 700,
    snowLine: 4500, treeLine: 2000, forest: 0.12, forestSlope: 10, rockSlope: 40, scree: 0.3, grassDry: 0.9, strataShow: 0.4,
    haze: 0.9, farRelief: 250, farScale: 9000 } },
  'Badlands': { palette: 'badlands', knobs: {
    relief: 180, floor: 700, scale: 1600, ridged: 0.35, sharpness: 0.3, massif: 0.4, valleys: 0.5, strata: 0.9, strataThick: 14,
    iterations: 520, rivers: 2.2, channelHead: 0.05, creep: 0, rain: 1.0, talus: 55, thermal: 0.25,
    snowLine: 4500, treeLine: 2000, forest: 0.05, rockSlope: 22, scree: 0.4, grassDry: 0.85, strataShow: 0.95,
    hoodoos: 0.9, hoodooHeight: 20, haze: 1.0, farRelief: 300, farScale: 5000 } },
  'Saharan erg': { palette: 'erg', knobs: {
    relief: 140, floor: 300, scale: 6000, ridged: 0.1, sharpness: 0.1, massif: 0.3, valleys: 0.6,
    dunes: 1, duneScale: 950, duneHeight: 90, duneType: 0.7, sandLevel: 2000, iterations: 80, rain: 0, rivers: 0.3,
    snowLine: 4800, treeLine: 0, forest: 0, rockSlope: 30, scree: 0.4, grassDry: 1, playa: 0.6,
    haze: 1.5, hazeHeight: 1800, farRelief: 250, farScale: 9000 } },
  'Namib dunes': { palette: 'namib', knobs: {
    relief: 350, floor: 200, scale: 5500, ridged: 0.45, sharpness: 0.35, massif: 0.55, valleys: 0.7,
    domes: 160, domeSpacing: 5000, dunes: 1, duneScale: 1300, duneHeight: 150, duneType: 1, sandLevel: 520,
    iterations: 200, rain: 0.2, rivers: 0.8, snowLine: 4800, treeLine: 0, forest: 0, rockSlope: 28, scree: 0.5, grassDry: 1, playa: 1,
    haze: 1.0, farRelief: 600, farScale: 9000 } },
  'Wadi Rum': { palette: 'wadirum', knobs: {
    relief: 120, floor: 850, scale: 5000, ridged: 0.2, sharpness: 0.2, massif: 0.3, valleys: 0.8, strata: 0.6, strataThick: 25,
    domes: 420, domeSpacing: 2300, dunes: 0.7, duneScale: 260, duneHeight: 14, duneType: 0.45, sandLevel: 1050,
    iterations: 200, rain: 0.3, rivers: 0.9, talus: 50, snowLine: 4800, treeLine: 0, forest: 0, rockSlope: 30, scree: 0.4, grassDry: 1, strataShow: 0.7,
    haze: 1.1, farRelief: 400, farScale: 6000 } },
  'Atlantic sea cliffs': { palette: 'seacliffs', knobs: {
    relief: 220, floor: 40, scale: 4500, ridged: 0.15, sharpness: 0.2, massif: 0.5, valleys: 0.4, seaLevel: 0, cliffs: 0.95, cliffHeight: 150, tilt: 14, tiltDir: 160,
    strata: 0.6, strataThick: 20, iterations: 260, talus: 50, thermal: 0.3,
    snowLine: 4500, treeLine: 100, forest: 0.1, rockSlope: 40, scree: 0.4, grassDry: 0.2, strataShow: 0.8, haze: 1.3, farRelief: 0 } },
  'Moon highlands': { palette: 'moon', knobs: {
    relief: 900, floor: 0, scale: 9000, ridged: 0.15, sharpness: 0.2, warp: 0.4, massif: 0.5, valleys: 0.2, strata: 0,
    craters: 1, craterSize: 2200, craterAge: 0.55, iterations: 60, rivers: 0, rain: 0, glacial: 0, thermal: 0.6, talus: 34, creep: 1,
    snowLine: 9000, treeLine: -5000, forest: 0, rockSlope: 28, scree: 0.7, grassDry: 0.5, strataShow: 0, detail: 0.6, rockRough: 2, exposure: 0.7,
    rayleigh: 0, haze: 0, fog: 0, tint: 0, contrastKeep: 0, halo: 0, planetRadius: 1737, farRelief: 900, farScale: 12000 } },
  'Lunar mare': { palette: 'mare', knobs: {
    relief: 120, floor: 0, scale: 9000, ridged: 0.1, sharpness: 0.1, massif: 0.2, valleys: 0.7, strata: 0,
    craters: 0.75, craterSize: 900, craterAge: 0.35, mainCrater: 1400, mainCraterX: 1500, mainCraterZ: -2500, iterations: 40, rivers: 0, rain: 0, thermal: 0.5, talus: 34, creep: 0.8,
    snowLine: 9000, treeLine: -5000, forest: 0, rockSlope: 26, scree: 0.6, grassDry: 0.4, strataShow: 0, detail: 0.6, rockRough: 2,
    rayleigh: 0, haze: 0, fog: 0, tint: 0, contrastKeep: 0, halo: 0, planetRadius: 1737, farRelief: 900, farScale: 12000, exposure: 0.8 } },
  'Mars plains': { palette: 'mars', knobs: {
    relief: 500, floor: -2000, scale: 7000, ridged: 0.3, sharpness: 0.3, massif: 0.5, valleys: 0.6, strata: 0.6, strataThick: 30,
    craters: 0.7, craterSize: 1800, craterAge: 0.65, buttes: 220, butteSpacing: 4200, dunes: 0.6, duneScale: 380, duneHeight: 18, duneType: 0.45, sandLevel: -1700,
    iterations: 160, rivers: 0.4, rain: 0, thermal: 0.6, talus: 34, snowLine: 9000, treeLine: -9000, forest: 0, rockSlope: 30, scree: 0.7, grassDry: 0.6, strataShow: 0.6, playa: 0,
    rayleigh: 0.03, haze: 1.6, hazeHeight: 11000, tint: 1, contrastKeep: 0.2, halo: 0.8, skyFill: 0.6, sunSize: 0.35, planetRadius: 3390, farRelief: 1200, farScale: 14000 } },
  'Mars canyon': { palette: 'mars', knobs: {
    relief: 400, floor: 1000, scale: 8000, ridged: 0.2, sharpness: 0.2, massif: 0.3, valleys: 0.3, strata: 0.8, strataThick: 60, strataVary: 0.7,
    canyon: 2400, canyonWidth: 7000, canyonDir: 80, canyonMeander: 0.35, canyonSteps: 0.7, craters: 0.5, craterSize: 1500, craterAge: 0.6,
    dunes: 0.4, duneScale: 300, duneHeight: 12, duneType: 0.3, sandLevel: -800,
    iterations: 200, rivers: 0.6, rain: 0, thermal: 0.6, talus: 36, snowLine: 9000, treeLine: -9000, forest: 0, rockSlope: 30, scree: 0.8, grassDry: 0.6, strataShow: 0.8,
    rayleigh: 0.03, haze: 1.6, hazeHeight: 11000, tint: 1, contrastKeep: 0.2, halo: 0.8, skyFill: 0.6, sunSize: 0.35, planetRadius: 3390, farRelief: 1500, farScale: 14000 } },
  'Grand Canyon': { palette: 'canyon', knobs: {
    relief: 160, floor: 2100, scale: 6000, ridged: 0.15, sharpness: 0.2, massif: 0.2, valleys: 0.3, strata: 1, strataThick: 55, strataVary: 0.7,
    canyon: 1800, canyonWidth: 5200, canyonDir: 75, canyonMeander: 0.45, canyonSteps: 1, hardRock: 1, basinFill: 0, lakes: 0, iterations: 320, rivers: 1.4, channelHead: 0.2, rain: 0.3, thermal: 0.4, talus: 40,
    snowLine: 4500, treeLine: 2350, forest: 0.12, forestSlope: 20, rockSlope: 22, scree: 1, grassDry: 0.95, strataShow: 1, rockRough: 4,
    haze: 0.85, hazeHeight: 2500, contrastKeep: 0.7, farRelief: 300, farScale: 9000 } },
  'Meteor crater': { palette: 'meteor', knobs: {
    relief: 40, floor: 1650, scale: 7000, ridged: 0.1, sharpness: 0.1, massif: 0.2, valleys: 0.8, strata: 0.5, strataThick: 20,
    mainCrater: 600, craterAge: 0.15, iterations: 120, rivers: 0.4, rain: 0.2, thermal: 0.3, talus: 38,
    snowLine: 4500, treeLine: 1000, forest: 0.05, rockSlope: 28, scree: 0.6, grassDry: 0.9, strataShow: 0.7, haze: 1.0, farRelief: 500, farScale: 9000 } },
  'Onyro dreamland': { palette: 'dreamland', knobs: {
    relief: 1500, floor: 300, scale: 6500, ridged: 0.25, sharpness: 0.25, warp: 0.7, massif: 0.55, valleys: 0.5, strata: 0.1,
    iterations: 180, thermal: 0.9, talus: 30,
    snowLine: 1500, snowBlend: 600, lee: 0.3, treeLine: 900, forest: 0.35, rockSlope: 42, scree: 0.2, strataShow: 0.15, grassDry: 0.4,
    detail: 0.35, blendSharp: 0.15, glow: 0.25, rockRough: 0,
    haze: 1.0, rayleigh: 0.4, hazeHeight: 2000, fog: 0.4, fogBase: 520, fogThick: 160, contrastKeep: 0.2, tint: 0.75,
    farRelief: 1600, farScale: 12000 } },
};
/* the Dune Lab presets wear the ergs' palettes (the height is terrain/dune-field.js, a SHAPE style of land-brush.js) */
presets['White Sands dunes'] = JSON.parse(JSON.stringify(presets['Saharan erg'])); presets['Namib tall crescents'] = JSON.parse(JSON.stringify(presets['Namib dunes']));   /* copies, not the Saharan and Namib objects themselves */

export const defaults = () => Object.fromEntries(Object.entries(knobs).map(([n, d]) => [n, d.default]));
export const clampKnob = (n, v) => { const d = knobs[n]; if (!d) return v; if (d.type === 'color') return String(v); v = Math.min(d.max, Math.max(d.min, +v)); return d.type === 'int' ? Math.round(v) : v; };

/** A full knob set and palette for a named look, with optional overrides on top. */
export function resolve(name = 'Alps', overrides = {}) {
  const p = presets[name] || presets.Alps;
  const out = { ...defaults(), ...p.knobs };
  for (const [n, [pal]] of Object.entries(COLOUR_KNOBS)) out[n] = palettes[p.palette][pal];      // the look's palette, as knobs
  for (const [n, v] of Object.entries(overrides)) if (n in knobs) out[n] = clampKnob(n, v);
  return { knobs: out, colours: coloursFromKnobs(out), palette: p.palette };
}

/** Plain-words name for any knob set, for auto-named user presets. */
export function autoName(K) {
  const tall = Math.max(K.relief, K.canyon || 0, (K.mainCrater || 0) * 0.3, K.volcano || 0, K.domes || 0, (K.karst || 0) * 4, (K.duneHeight || 0) * (K.dunes > 0.5 ? 6 : 0));
  const height = tall > 2800 ? 'towering' : tall > 1700 ? 'high' : tall > 800 ? 'upland' : 'low';
  const special = K.planetRadius < 2000 ? (K.craters > 0.8 ? 'cratered lunar highlands' : 'lunar plain') : K.planetRadius < 4000 ? (K.canyon > 0 ? 'Martian canyon' : 'Martian plain')
    : K.canyon > 0 ? 'canyon' : K.mainCrater > 0 ? 'impact crater' : K.craters > 0.5 ? 'cratered land' : K.mainDome > 0 ? 'lone rock dome' : K.buttes > 0 ? 'buttes and mesas' : K.volcano > 0 ? (K.shield > 0.5 ? 'shield volcano' : 'volcano') : K.karst > 0 ? 'limestone towers' : K.domes > 0 ? 'rock domes'
    : K.dunes > 0.6 ? (K.duneType > 0.7 ? 'star dunes' : 'dune sea') : K.folds > 0.5 ? 'folded ridges' : K.hoodoos > 0.3 ? 'badlands' : '';
  const form = special ? special : K.terraces > 0.6 ? 'mesas' : K.terraces > 0.3 ? 'stepped peaks' : K.ridged > 0.55 && K.sharpness > 0.45 ? 'jagged peaks'
    : K.ridged < 0.3 && K.sharpness < 0.35 ? (K.relief < 700 ? 'rolling hills' : 'rounded fells') : 'ridges';
  const top = K.floor + K.relief * 0.8;
  const snow = K.snowLine < top - K.relief * 0.35 ? 'snow-capped' : K.snowLine < top ? 'snow-dusted' : '';
  const trees = K.forest > 0.45 && K.treeLine > K.floor + 150 ? 'wooded valleys' : '';
  const air = (K.rayleigh ?? 1) + (K.haze ?? 1) < 0.05 ? 'no air' : K.planetRadius < 4000 && K.planetRadius >= 2000 ? 'dusty sky' : K.tint > 0.5 ? 'pastel haze' : K.fog > 0.3 ? 'valley fog' : K.haze > 2 ? 'hazy air' : K.haze < 0.7 ? 'clear air' : '';
  const lead = [height, snow, form].filter(Boolean).join(' ');
  const water = K.seaLevel > -900 ? (K.cliffs > 0.5 ? 'sea cliffs' : K.glacial > 0.5 ? 'fjords' : 'by the sea') : '';
  const glacier = K.glacial > 0.3 && K.ice > 0.2 && !water ? 'glaciers' : '';
  const rest = [glacier, water, trees, air].filter(Boolean).join(', ');
  const s = rest ? `${lead}, ${rest}` : lead;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// ------------------------------------------------------------------------------------------------ ours: the shared knob shape, tiers, planner words, the landforms
/** what the planner may say for each knob (hand-written; the knob's own sentence is its `desc`) */
const WORDS = {
  relief: ['height', 'tall', 'high mountains', 'low hills', 'relief'], floor: ['valley floor', 'altitude', 'plateau height'], scale: ['mountain size', 'broad', 'wide mountains'],
  ridged: ['jagged', 'knife-edge ridges', 'rounded hills', 'sharp ridges'], sharpness: ['pointed peaks', 'spiky', 'domed', 'V valleys'], warp: ['twisting ridges', 'winding', 'irregular'],
  massif: ['separate massifs', 'isolated peaks', 'lowland between'], valleys: ['flat valleys', 'plains', 'broad valley floors'], terraces: ['terraced', 'stepped', 'mesas', 'tablelands', 'ledges'],
  terraceStep: ['step height', 'ledge height'], strata: ['rock layers', 'bedded rock', 'cliff bands', 'sedimentary'], strataThick: ['layer thickness', 'thin beds', 'thick beds'],
  strataVary: ['uneven layers', 'irregular strata', 'varied ledges', 'not striped'], octaves: ['detail of the shape', 'smooth shape'], folds: ['folded ridges', 'parallel ridges', 'Appalachian', 'Zagros'],
  foldDir: ['fold direction', 'ridge direction'], foldWidth: ['fold spacing', 'ridge spacing'], volcano: ['volcano', 'volcanic cone', 'Fuji', 'stratovolcano'], volcanoRadius: ['volcano size', 'volcano spread'],
  volcanoX: ['volcano position east'], volcanoZ: ['volcano position south'], shield: ['shield volcano', 'Mauna Loa', 'gentle volcano', 'steep cone'], crater: ['summit crater', 'caldera'],
  cones: ['cinder cones', 'small volcanoes', 'scoria cones'], domes: ['rock domes', 'inselbergs', 'bornhardts', 'granite domes'], domeSpacing: ['dome spacing'],
  karst: ['karst', 'limestone towers', 'Guilin', 'Ha Long', 'tower karst', 'pinnacles'], karstSpacing: ['tower spacing', 'crowded towers'], karstVariety: ['varied towers', 'not uniform', 'different tower shapes'],
  karstCluster: ['tower groups', 'clustered towers', 'flood plain between towers'], buttes: ['buttes', 'mesas', 'Monument Valley', 'tablelands', 'desert mesas'], butteSpacing: ['butte spacing'],
  mainDome: ['Uluru', 'Ayers Rock', 'monolith', 'one big rock', 'lone dome'], mainDomeX: ['monolith position east'], mainDomeZ: ['monolith position south'], mainDomeLength: ['monolith length'], mainDomeDir: ['monolith direction'],
  craters: ['craters', 'cratered', 'impact craters', 'moonscape'], craterSize: ['crater size'], craterAge: ['fresh craters', 'worn craters', 'old craters'], mainCrater: ['meteor crater', 'Barringer', 'one big crater', 'impact crater'],
  mainCraterX: ['crater position east'], mainCraterZ: ['crater position south'], canyon: ['canyon', 'gorge', 'Grand Canyon', 'chasm', 'ravine'], canyonWidth: ['canyon width', 'wide canyon', 'narrow gorge'],
  canyonDir: ['canyon direction'], canyonX: ['canyon position east'], canyonZ: ['canyon position south'], canyonMeander: ['winding canyon', 'meandering'], canyonSteps: ['stepped canyon walls', 'ledges', 'smooth canyon walls'],
  tilt: ['tilted land', 'rising inland', 'sloping land'], tiltDir: ['tilt direction'], seaLevel: ['sea', 'coast', 'sea level', 'ocean', 'island'], cliffs: ['sea cliffs', 'cliff coast', 'Moher', 'white cliffs'],
  cliffHeight: ['cliff height', 'tall cliffs'], dunes: ['dunes', 'sand dunes', 'sand sea', 'erg', 'desert sand'], duneScale: ['dune spacing', 'big dunes'], duneHeight: ['dune height', 'tall dunes'],
  duneType: ['barchan', 'crescent dunes', 'star dunes', 'transverse dunes', 'linear dunes'], sandLevel: ['sand line', 'how high sand reaches'],
  iterations: ['eroded', 'weathered', 'gullies', 'young mountains', 'old worn mountains'], glacial: ['glaciated', 'U-shaped valleys', 'cirques', 'horns', 'ice age'], glacierLine: ['glacier height', 'ice line'],
  ice: ['glaciers', 'ice', 'icefields'], channelHead: ['dense gullies', 'rills', 'badland rills'], ribs: ['rock ribs', 'couloirs', 'spurs', 'fluted faces'], ribWidth: ['rib spacing'],
  drainageExponent: ['deep main valleys', 'river valleys'], incisionLimit: ['gorge stability'], basinFill: ['filled basins', 'lake beds', 'flat floors'], hardRock: ['hard rock', 'resistant cliffs'],
  iceFlow: ['long glaciers', 'thin glaciers'], iceSnowfall: ['thick glaciers', 'deep troughs'], iceDepthCap: ['glacier depth'], rivers: ['river valleys', 'stream cut', 'dendritic', 'branching valleys'],
  creep: ['smooth hillsides', 'soil creep'], rain: ['rain wash', 'sediment fans', 'soft slopes'], capacity: ['sediment carried'], erodeRate: ['erosion speed'], depositRate: ['alluvial fans', 'valley fill'],
  evaporation: ['dry', 'wet valleys'], talus: ['scree slope angle', 'rockfall'], thermal: ['frost shattered', 'scree shedding'],
  snowLine: ['snow', 'snowy peaks', 'snow line', 'snow-capped', 'no snow', 'lower snow line'], snowCover: ['more snow', 'winter', 'snowy', 'heavy snow', 'less snow', 'deep snow'], snowGully: ['snow in gullies', 'couloirs'], snowShade: ['snow on north faces', 'shaded snow'], snowScour: ['wind-scoured ridges', 'bare ridges'], snowRock: ['rock through snow', 'patchy snow on cliffs'], snowBlend: ['soft snow edge'], snowSlope: ['snow on steep faces'], lee: ['wind-blown snow', 'lee slopes'], windDir: ['wind direction', 'prevailing wind'],
  treeLine: ['tree line', 'forested slopes', 'bare summits'], treeBlend: ['ragged tree line'], forest: ['forest', 'wooded', 'trees', 'bare', 'pine forest'], forestSlope: ['trees on steep slopes'],
  rockSlope: ['bare rock', 'rocky'], scree: ['scree', 'talus fans', 'loose rock'], strataShow: ['visible rock bands', 'striped cliffs'], grassDry: ['dry grass', 'golden', 'lush green', 'parched'],
  detail: ['fine texture', 'close detail'], blendSharp: ['crisp edges', 'soft transitions'], cliffGreen: ['green cliffs', 'vegetated walls', 'shrubs on cliffs', 'jungle towers'], rockRough: ['rough rock', 'craggy faces'],
  lakes: ['lakes', 'tarns', 'mountain lakes'], playa: ['salt flats', 'playa', 'dry lake', 'salt crust'], hoodoos: ['hoodoos', 'rock pillars', 'fairy chimneys', 'badlands'], hoodooHeight: ['hoodoo height'], glow: ['dreamlike glow', 'inner light', 'luminous'],
  haze: ['hazy', 'clear air', 'dusty', 'misty distance', 'aerial perspective'], rayleigh: ['blue distance', 'blue ridges'], hazeHeight: ['haze height'], fog: ['valley fog', 'fog', 'mist in the valleys', 'cloud inversion'],
  fogBase: ['fog height'], fogThick: ['soft fog top'], fogDrift: ['drifting fog'], contrastKeep: ['light shafts', 'shaded faces in haze'], tint: ['pastel haze', 'tinted air'], skyFill: ['dusty sky', 'even sky'],
  sunSize: ['sun size'], halo: ['sun halo', 'blue sunset', 'glow around the sun'], sunStrength: ['bright sun', 'harsh light', 'soft light'], skyLight: ['shadow fill', 'black shadows', 'airless'],
  aeKey: ['exposure target'], aeHighlights: ['highlight protection'], aeAdapt: ['exposure adaptation'], aeSpeed: ['exposure speed'], autoExposure: ['auto exposure'], exposure: ['brightness', 'brighter', 'darker'],
  farRelief: ['distant mountains', 'far ranges', 'horizon peaks'], farScale: ['distant mountain size'], farStart: ['where far ranges begin'], farEnd: ['horizon distance'], skylineFit: ['match the skyline', 'photo skyline'],
  planetRadius: ['Moon', 'Mars', 'small planet', 'close horizon'], curvature: ['earth curvature'],
  colGrass: ['grass colour'], colGrassDry: ['dry grass colour'], colForest: ['forest colour'], colRock: ['rock colour', 'red rock', 'grey rock'], colRock2: ['band colour'], colScree: ['scree colour'], colSnow: ['snow colour'],
  colSand: ['sand colour', 'red sand', 'white sand', 'black sand'], colSalt: ['salt colour'], colIce: ['ice colour'], colHaze: ['haze colour'], colFog: ['fog colour'], colHalo: ['halo colour'],
};
/*
 * the tier of a knob: essential = what the planner sets from a photo or words, or what the presets vary most; expert = what rebuilds the land, its erosion's inner
 * rates, exposure and placements; the rest more
 */
const ESSENTIAL = new Set(['relief', 'ridged', 'sharpness', 'snowLine', 'snowCover', 'treeLine', 'forest', 'grassDry', 'haze', 'fog', 'glacial', 'dunes', 'karst', 'canyon', 'volcano', 'buttes', 'craters', 'cliffs', 'seaLevel', 'colRock', 'colSand']);
const EXPERT = new Set(['octaves', 'iterations', 'channelHead', 'drainageExponent', 'incisionLimit', 'basinFill', 'hardRock', 'iceFlow', 'iceSnowfall', 'iceDepthCap', 'capacity', 'erodeRate', 'depositRate', 'evaporation', 'talus',
  'aeKey', 'aeHighlights', 'aeAdapt', 'aeSpeed', 'autoExposure', 'farStart', 'farEnd', 'curvature', 'volcanoX', 'volcanoZ', 'mainDomeX', 'mainDomeZ', 'mainCraterX', 'mainCraterZ', 'canyonX', 'canyonZ', 'tiltDir', 'foldDir', 'mainDomeDir', 'canyonDir']);
const TYPE = { float: 'number', int: 'integer', color: 'color' };
/** every knob in the shared shape (sdk/src/materials/schema.js): { type, default, min, max, step, desc, group, tier, words, rebuilds, palette? } */
export const LANDFORM_SCHEMA = Object.fromEntries(Object.entries(knobs).map(([n, d]) => [n, {
  type: TYPE[d.type] ?? 'number', default: d.default, ...(d.type === 'color' ? { role: 'land-' + d.palette } : { min: d.min, max: d.max, ...(d.step ? { step: d.step } : {}) }), desc: d.desc, group: d.group,
  tier: ESSENTIAL.has(n) ? 'essential' : EXPERT.has(n) ? 'expert' : 'more', words: WORDS[n] ?? [n], rebuilds: d.group === 'shape' || d.group === 'erosion',
}]));

/*
 * each look as a Library landform (recipe-preset/landform-<id>): the names the planner reaches it by, what kind of land it is, and the light it was tuned under.
 * sun for the look (elevation, azimuth in degrees); the deserts' golden hour is also a light preset of the light system
 */
const L = (id, name, kind, words, about, o = {}) => ({ id, name, kind, words, about, ...o });
export const LANDFORMS = [
  L('alps', 'Alps', 'mountains', ['alps', 'alpine', 'snowy mountains', 'glaciated peaks', 'Matterhorn', 'horns and aretes'], 'high snow-capped peaks with horns and aretes over U-shaped glacial valleys, forest below the tree line'),
  L('scottish-highlands', 'Scottish highlands', 'hills', ['highlands', 'Scottish hills', 'moorland mountains', 'glen', 'heather hills'], 'rounded fells and long glens, heather-brown slopes, a dusting of snow, soft hazy air'),
  L('dolomites', 'Dolomites', 'mountains', ['dolomites', 'pale limestone peaks', 'towers and walls', 'stepped cliffs'], 'pale stepped limestone towers and walls over green pastures, scree aprons, ribbed faces'),
  L('tuscan-hills', 'Tuscan hills', 'hills', ['tuscany', 'rolling hills', 'Tuscan countryside', 'gentle hills', 'Val d\'Orcia hills'], 'low rolling hills with woods and dry golden grass in warm haze'),
  L('icelandic-volcanic', 'Icelandic volcanic', 'volcanic', ['iceland', 'volcanic land', 'black sand', 'cinder cones', 'lava plains'], 'dark volcanic land with cinder cones, mossy slopes and black sand lowlands'),
  L('desert-mesas', 'Desert mesas', 'desert', ['desert mesas', 'mesas', 'red rock desert', 'tablelands', 'canyon country'], 'red stepped mesas and tables over a dry plain, caprock cliffs, talus aprons', { desert: true }),
  L('norwegian-fjords', 'Norwegian fjords', 'coast', ['fjord', 'fjords', 'Norway', 'glacial coast', 'sea inlets between mountains'], 'deep glacial troughs flooded by the sea between steep mountain walls'),
  L('stratovolcano', 'Stratovolcano', 'volcanic', ['volcano', 'Fuji', 'conical volcano', 'stratovolcano', 'snow-capped cone'], 'one tall steep cone with a summit crater and radial gullies'),
  L('hawaiian-shield', 'Hawaiian shield', 'volcanic', ['Hawaii', 'shield volcano', 'Mauna Loa', 'volcanic island', 'caldera'], 'a broad gentle shield volcano with a caldera, dark basalt, an island in the sea'),
  L('guilin-karst', 'Guilin karst', 'karst', ['karst', 'a karst landscape', 'Guilin', 'limestone towers', 'tower karst', 'green pinnacles'], 'crowded green limestone towers of every shape in groups over a misty flood plain'),
  L('ha-long-bay', 'Ha Long bay', 'karst', ['Ha Long', 'Ha Long bay', 'karst islands', 'limestone islands in the sea', 'sea stacks'], 'green limestone towers standing out of the sea in groups'),
  L('appalachian-folds', 'Appalachian folds', 'hills', ['Appalachians', 'folded ridges', 'ridge and valley', 'parallel ridges', 'Zagros'], 'long parallel wooded ridges and valleys of folded rock'),
  L('uluru-inselberg', 'Uluru inselberg', 'desert', ['Uluru', 'Ayers Rock', 'inselberg', 'monolith', 'red rock in the desert'], 'one great red rock dome rising alone from a flat desert plain', { desert: true }),
  L('badlands', 'Badlands', 'desert', ['badlands', 'hoodoos', 'eroded clay hills', 'rills', 'Bryce'], 'soft banded clay hills cut by dense rills, hoodoos up close'),
  L('saharan-erg', 'Saharan erg', 'desert', ['erg', 'Sahara', 'a sand sea', 'sand dunes', 'dune sea', 'golden dunes'], 'a sea of golden dunes to the horizon, crisp crests, lit and shaded faces', { desert: true }),
  L('namib-dunes', 'Namib dunes', 'desert', ['Namib', 'red dunes', 'Sossusvlei', 'star dunes', 'tall red dunes', 'dunes and salt pans'], 'tall red star dunes over white salt pans, knife-edge crests against deep shadow', { desert: true }),
  L('dune-white-sands', 'White Sands dunes', 'desert', ['White Sands', 'white sand dunes', 'gypsum dunes', 'crescent dunes', 'surveyed dunes', 'Dune Lab'], 'crescent dunes of pale sand joined along linked crests, shaped from the White Sands survey and flown to the horizon', { desert: true }),
  L('dune-namib', 'Namib tall crescents', 'desert', ['tall crescents', 'Namib tall crescents', 'tall crescent dunes', 'red crescent dunes', 'Namib survey'], 'tall red crescent dunes crossed by oblique secondary ridges, the White Sands survey made artistically taller', { desert: true }),
  L('wadi-rum', 'Wadi Rum', 'desert', ['Wadi Rum', 'red desert valley', 'sandstone domes', 'Mars on Earth'], 'red sandstone domes and walls standing in a sandy valley floor', { desert: true }),
  L('atlantic-sea-cliffs', 'Atlantic sea cliffs', 'coast', ['sea cliffs', 'cliff coast', 'Cliffs of Moher', 'Atlantic coast', 'headlands'], 'green headlands ending in sheer cliffs above the Atlantic'),
  L('moon-highlands', 'Moon highlands', 'planetary', ['Moon', 'lunar highlands', 'moonscape', 'cratered land', 'airless'], 'bright cratered highlands under a black sky'),
  L('lunar-mare', 'Lunar mare', 'planetary', ['lunar mare', 'Moon plain', 'dark lunar plain', 'sea of tranquillity'], 'a dark smooth lunar plain with scattered craters'),
  L('mars-plains', 'Mars plains', 'planetary', ['Mars', 'Martian plain', 'red planet', 'Mars surface'], 'rusty plains, craters and dark dunes under a butterscotch sky'),
  L('mars-canyon', 'Mars canyon', 'planetary', ['Mars canyon', 'Valles Marineris', 'Martian canyon'], 'a vast layered canyon on Mars, uneven ledges, dust in the air'),
  L('grand-canyon', 'Grand Canyon', 'desert', ['Grand Canyon', 'canyon', 'layered canyon', 'stepped canyon walls', 'gorge'], 'a deep winding canyon with uneven stepped walls of red and cream rock'),
  L('meteor-crater', 'Meteor crater', 'planetary', ['meteor crater', 'impact crater', 'Barringer crater', 'crater in the desert'], 'one fresh impact crater with a raised rim in a dry plain'),
  L('onyro-dreamland', 'Onyro dreamland', 'onyro', ['Onyro', 'dreamland', 'pastel mountains', 'dreamlike landscape', 'alien hills'], 'pastel lilac and pink mountains in tinted haze and valley fog, softly glowing'),
];
/** the look's name (presets key) for a landform id, and back */
export const landformLook = (id) => LANDFORMS.find((l) => l.id === id)?.name ?? null;
/** the landform for plain words ("a karst landscape", "red dunes", "badlands"): the best match of its names, or null */
export function landformFor(words = '') {
  const s = ' ' + String(words).toLowerCase().replace(/[^a-z0-9']+/g, ' ') + ' ';   /* whole words only: 'gorge' is not in 'gorgeous' */ let best = null, bestN = 0;
  for (const l of LANDFORMS) for (const w of [l.name, ...l.words]) { const k = w.toLowerCase(); if (s.includes(' ' + k.replace(/[^a-z0-9']+/g, ' ') + ' ') && k.length > bestN) { best = l; bestN = k.length; } }
  return best;
}
