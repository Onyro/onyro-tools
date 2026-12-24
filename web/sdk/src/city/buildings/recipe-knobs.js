// recipe-knobs.js: knobs for the recipe types (monuments, sci-fi pieces, domes, sacred buildings, forts, tensile
// structures, rock-cut, water, halls, industry). Each knob is { type, default, min, max, step, desc } like the pack knobs
// and feeds the same sliders and presets. A knob left unset means "auto": the recipe keeps its own seeded choice, so a
// building with no overrides builds exactly as before. kv(K, key, auto) reads one: the knob if set, else auto.
const n = (d, min, max, step, desc) => ({ type: 'number', default: d, min, max, step, desc, rebuild: true });
const e = (list, d, desc) => ({ type: 'number', default: d, min: 0, max: list.length - 1, step: 1, enum: list, desc: desc + ' (' + list.join(', ') + ')', rebuild: true });
const on = (d, desc) => n(d, 0, 1, 1, desc + ' 1 on, 0 off.');
export const kv = (K, k, auto) => (K && K[k] != null && Number.isFinite(+K[k]) ? +K[k] : auto);
export const kb = (K, k, auto) => (K && K[k] != null ? +K[k] > 0.5 : auto);

const ORDER = ['doric', 'ionic', 'corinthian', 'tuscan'];
export const RECIPE_KNOBS = {
  // antiquity
  greektemple: { painted: on(0, 'Painted entablature and pediment (meander bands, as they were).'), order: e(ORDER, 0, 'Column order.'), steps: n(3, 1, 6, 1, 'Steps of the stepped base.'), roofPitch: n(0.24, 0.12, 0.4, 0.01, 'Roof pitch, rise over half the width.') },
  romantemple: { painted: on(0, 'Painted entablature and pediment.'), order: e(ORDER, 2, 'Column order.'), podium: n(3.8, 1.5, 6.5, 0.1, 'Height of the podium in metres.'), roofPitch: n(0.3, 0.12, 0.45, 0.01, 'Roof pitch, rise over half the width.') },
  tholos: { colonnade: n(18, 8, 28, 1, 'Columns round the cella.'), order: e(ORDER, 2, 'Column order.') },
  stoa: { bay: n(3.6, 2.6, 5, 0.1, 'Column spacing in metres.') },
  theatre: { span: n(207, 160, 240, 1, 'How far the seats wrap round, in degrees.') },
  triumphalarch: { openings: n(3, 1, 3, 2, 'One arch, or three.') },
  aqueduct: { tiers: n(2, 1, 3, 1, 'Tiers of arches.') },
  amphitheatre: { tierHeight: n(11, 8, 14, 0.5, 'Height of each arcaded tier in metres.'), attic: on(1, 'The solid attic storey over the arcades.') },
  rotunda: { oculus: n(0.14, 0.05, 0.25, 0.01, 'Oculus radius as a share of the dome radius.') },
  egtemple: { painted: on(1, 'Walls painted in coloured registers.'), pylon: n(28, 16, 40, 1, 'Height of the pylon towers in metres.'), avenue: on(1, 'The avenue of sphinxes.') },
  obelisk: { height: n(9, 6, 12, 0.5, 'Height as a multiple of the base width.') },
  pyramid: { stepped: on(0, 'A stepped pyramid instead of a true one.'), casing: n(0.28, 0, 0.6, 0.02, 'Share of the height still cased smooth, from the top.') },
  domechurch: { towers: on(1, 'Two bell towers on the front.'), domeRise: n(1.2, 0.9, 1.5, 0.02, 'Dome height over its radius.'), drumWindows: n(12, 8, 24, 2, 'Arched windows round the drum.'), ribs: n(16, 8, 24, 2, 'Ribs over the dome.') },
  capitol: { domeRise: n(1.3, 1, 1.6, 0.02, 'Dome height over its radius.'), drumColumns: n(20, 12, 32, 2, 'Columns round the drum.'), wingPediments: on(1, 'Pediments over the wing porticos.') },
  // curved surfaces
  flowform: { floors: n(7, 4, 14, 1, 'Floors.'), swell: n(0.15, 0, 0.4, 0.01, 'How much the floors swell and pinch.'), drift: n(0.08, 0, 0.3, 0.01, 'How far the floors drift sideways as they rise.'), piers: n(4, 2, 8, 1, 'Solid piers breaking each ribbon window.'), canopy: on(1, 'A swooping canopy over the entrance.') },
  wavefront: { floors: n(6, 4, 9, 1, 'Floors.'), wave: n(0.75, 0, 1.6, 0.05, 'Depth of the waves in the stone walls, in metres.'), ironBalconies: n(0.7, 0, 1, 0.05, 'Share of upper windows with an iron balcony.'), roofChimneys: n(6, 0, 12, 1, 'Twisted chimneys on the roof.') },
  observatory: { turn: n(0, 0, 360, 5, 'Which way the dome slit faces, in degrees.'), slit: n(1.6, 0.8, 3, 0.1, 'Width of the dome slit in metres.') },
  // sacred
  cathedral: { naveHeight: n(34, 20, 45, 1, 'Height of the nave walls in metres.'), bay: n(7, 5, 10, 0.5, 'Length of one bay in metres.'), spires: on(1, 'Stone spires on the west towers.'), flyers: on(1, 'Flying buttresses along nave and choir.'), walkIn: on(1, 'A walk-in interior: arcades, vaults, floor, pews.') },
  ottomanmosque: { iznik: on(1, 'Iznik blue-and-white tile inside the prayer hall.'), domeRise: n(0.62, 0.4, 0.9, 0.02, 'Dome height over its radius.'), minarets: e(['4', '6'], 0, 'Minarets.'), forecourt: on(1, 'The arcaded forecourt.'), halfDomes: e(['2', '4'], 1, 'Half-domes round the main dome.') },
  byzantine: { domeRise: n(0.45, 0.3, 0.7, 0.02, 'Dome height over its radius.'), windows: n(40, 16, 48, 2, 'Windows round the foot of the dome.'), minarets: on(1, 'Four minarets.') },
  iwanmosque: { tiles: on(1, 'Glazed tile on the portals and the dome.'), court: n(0.6, 0.4, 0.75, 0.01, 'Court size as a share of the plot.'), pishtaq: n(24, 16, 34, 1, 'Height of the iwan portals in metres.'), bulge: n(1.06, 1, 1.25, 0.01, 'How far the dome swells past its drum.'), minarets: on(1, 'Minarets on the qibla portal.') },
  mughaltomb: { inlay: on(1, 'Pietra dura inlay over the white marble faces.'), bulge: n(1.16, 1, 1.35, 0.01, 'How far the onion dome swells past its drum.'), minarets: on(1, 'Minarets at the plinth corners.'), domeKiosks: on(1, 'Chhatris round the dome.') },
  onionchurch: { domePaint: on(1, 'Patterned tile on the small onions (the big one stays gold).'), domes: e(['1', '5'], 1, 'Onion domes.'), bulge: n(1.3, 1.05, 1.5, 0.01, 'How far the onions swell.'), belltower: on(1, 'The tented bell tower and refectory.') },
  shikhara: { courses: n(15, 8, 22, 1, 'Courses of the tower.'), curve: n(1.45, 1, 2.2, 0.05, 'How the tower curves inward near the top.'), miniatures: n(2, 0, 2, 1, 'Rings of miniature towers clustered on its faces.') },
  // forts
  citywall: { wallHeight: n(10, 5, 16, 0.5, 'Height of the wall above the ground in metres.'), stepLength: n(9, 4, 20, 0.5, 'Length of each level step of the wall top.'), merlons: on(1, 'Merlons on the outer parapet.') },
  greatwall: { wallHeight: n(7.5, 4, 12, 0.5, 'Height of the wall above the ground in metres.'), merlons: on(1, 'Merlons on the outer parapet.') },
  walltower: { towerHeight: n(13, 8, 24, 0.5, 'Height above the wall foot in metres.'), shape: e(['round', 'square'], 0, 'Plan.'), cone: on(1, 'A slate cone instead of crenels.') },
  watchtower: { towerHeight: n(10.5, 6, 18, 0.5, 'Height above the wall foot in metres.') },
  gatehouse: { height: n(11, 7, 16, 0.5, 'Height of the gate block in metres.'), cones: on(1, 'Cones on the drum towers.') },
  castle: { moat: on(0, 'A moat round the curtain wall, with a bridge at the gate.'), wallHeight: n(10, 6, 16, 0.5, 'Curtain wall height in metres.'), keepHeight: n(25, 14, 40, 1, 'Height of the keep in metres.'), cones: n(0.5, 0, 1, 0.05, 'Share of towers with slate cones.'), hall: on(1, 'A great hall against a side wall.') },
  starfort: { wetDitch: on(1, 'Water in the ditch (carved into the ground; the host fills it with the shared water).'), bastions: n(5, 4, 8, 1, 'Bastions round the trace.'), rampart: n(7.5, 4, 12, 0.5, 'Height of the stone scarp in metres.'), ditch: n(16, 8, 30, 1, 'Width of the ditch in metres.'), barracks: on(1, 'Barracks round the parade.') },
  // tensile
  suspensionbridge: { deckHeight: n(26, 12, 60, 1, 'Deck height above the ground in metres.'), towerRise: n(0.32, 0.18, 0.5, 0.01, 'Tower height above the deck, as a share of the span.'), sag: n(0.88, 0.6, 0.97, 0.01, 'How far the main cables dip, as a share of the tower height above the deck.') },
  cablestayed: { deckHeight: n(20, 10, 50, 1, 'Deck height above the ground in metres.'), pylons: e(['1', '2'], 0, 'Pylons.'), stays: n(12, 6, 24, 1, 'Stays in each fan.') },
  tensileroof: { masts: n(4, 2, 7, 1, 'Masts carrying high points.'), high: n(25, 12, 40, 1, 'Height of the high points in metres.'), low: n(6, 3, 12, 0.5, 'Height of the edge anchors in metres.') },
  bigtop: { eave: n(4.2, 2.5, 6, 0.1, 'Height of the canvas edge in metres.'), peak: n(0.55, 0.3, 0.9, 0.01, 'Pole height over the tent radius.'), stripes: on(1, 'Coloured and white gores.') },
  marquee: { eave: n(2.6, 2, 4, 0.1, 'Height of the canvas edge in metres.'), peak: n(5, 2.5, 8, 0.1, 'Ridge height above the eave in metres.') },
  yurt: { wallHeight: n(1.7, 1.2, 2.4, 0.05, 'Height of the lattice wall in metres.'), roofRise: n(0.62, 0.35, 0.9, 0.01, 'Roof rise over the radius.') },
  powerline: { pylonHeight: n(35, 18, 60, 1, 'Pylon height in metres.'), tension: n(900, 300, 2000, 50, 'Wire tension: higher sags less.') },
  pylon: { pylonHeight: n(35, 18, 60, 1, 'Pylon height in metres.') },
  // rock
  rockfacade: { cliffHeight: n(48, 25, 80, 1, 'Height of the cliff in metres.'), frontWidth: n(28, 16, 40, 1, 'Width of the carved front in metres.'), rough: n(2.6, 0.5, 5, 0.1, 'How rough the rock face is.') },
  rockcolossi: { cliffHeight: n(36, 20, 60, 1, 'Height of the cliff in metres.'), colossi: n(4, 2, 6, 2, 'Seated colossi.'), rough: n(2.2, 0.5, 5, 0.1, 'How rough the rock face is.') },
  cliffdwelling: { alcoveDepth: n(14, 6, 24, 1, 'Depth of the alcove in metres.'), houses: n(7, 3, 14, 1, 'Houses in the alcove.'), rough: n(2.6, 0.5, 5, 0.1, 'How rough the rock face is.') },
  cavehouses: { levels: n(3, 1, 5, 1, 'Ledges of doors and windows.'), fronts: n(0.35, 0, 1, 0.05, 'Share of doors with a whitewashed front built out.'), rough: n(1.8, 0.5, 5, 0.1, 'How rough the rock face is.') },
  fairychimneys: { cones: n(8, 2, 16, 1, 'Cones in the cluster.'), height: n(3.8, 2.2, 6, 0.1, 'Cone height over its base radius.') },
  rockchurch: { pitDepth: n(13, 6, 20, 0.5, 'Depth of the pit in metres.'), size: n(0.56, 0.4, 0.66, 0.01, 'Church size as a share of the pit.') },
  // water
  stilthouse: { deck: on(1, 'A deck along the front with a ladder.') },
  boardwalk: { railing: on(1, 'A handrail along one side.') },
  houseboat: { cabin: n(0.7, 0.4, 0.9, 0.02, 'Cabin length as a share of the hull.') },
  mooring: { poles: n(4, 1, 8, 1, 'Poles in the cluster.') },
  oilrig: { deckHeight: n(22, 14, 35, 1, 'Deck height above the water in metres.'), derrick: n(40, 20, 60, 1, 'Derrick height in metres.'), flare: on(1, 'The flare boom.') },
  // halls and industry
  trainshed: { rise: n(0.62, 0.35, 0.9, 0.01, 'Roof rise over the half-span.'), bay: n(9, 6, 14, 0.5, 'Rib spacing in metres.'), platforms: n(3, 1, 6, 1, 'Platforms.') },
  silos: { binHeight: n(34, 20, 50, 1, 'Height of the bins in metres.'), rows: e(['1', '2'], 0, 'Rows of bins.') },
  gasholder: { lift: n(0.6, 0, 1, 0.02, 'How high the drum has risen in its frame.') },
  sawtooth: { teeth: n(6, 2, 12, 1, 'Sawtooth roofs across the shed.'), chimney: on(1, 'A tall chimney.') },
  refinery: { stills: n(4, 2, 8, 1, 'Distillation columns.'), spheres: n(3, 0, 6, 1, 'Spherical tanks.'), tanks: n(4, 0, 8, 1, 'Storage tanks.') },
  portcrane: { height: n(42, 28, 60, 1, 'Height of the boom in metres.'), outreach: n(55, 30, 70, 1, 'How far the boom reaches out, in metres.') },
  dam: { reservoir: on(1, 'The reservoir behind the dam.'), height: n(30, 12, 80, 1, 'Height of the dam above its lowest foot in metres.'), thickness: n(6, 3, 14, 0.5, 'Crest thickness in metres.'), spillway: on(1, 'A stepped spillway down the face.') },
  mesopyramid: { pyramidTerraces: n(9, 4, 12, 1, 'Terraces.'), temple: on(1, 'The temple and roof comb on top.') },
  tenshu: { tiers: n(5, 3, 7, 1, 'Tiers of the keep.'), base: n(0.45, 0.2, 0.8, 0.01, 'Height of the stone base as a share of its width.') },
  construction: { floors: n(8, 3, 16, 1, 'Floors of the frame.'), done: n(0.4, 0, 1, 0.05, 'Share of floors already walled.'), crane: on(1, 'A tower crane.'), scaffold: on(1, 'Scaffold and netting on the front.') },
  // Chinese
  palacehall: { hallTerraces: n(2, 1, 3, 1, 'Marble terraces under the hall.'), doubleEave: on(1, 'A double-eaved roof.'), hallHeight: n(9, 5, 14, 0.5, 'Height of the hall body in metres.'), roofSweep: n(0.55, 0.3, 0.8, 0.01, 'Roof rise over the half-depth.') },
  templeofheaven: { tiers: n(3, 1, 3, 1, 'Conical roof tiers.') },
  citygate: { wallHeight: n(12, 6, 18, 0.5, 'Height of the brick wall block in metres.'), towerHeight: n(7, 4, 10, 0.5, 'Height of the gate tower body in metres.') },
  tulou: { floors: n(4, 2, 5, 1, 'Floors of galleries.'), court: n(0.55, 0.3, 0.7, 0.01, 'Court radius as a share of the house radius.') },
  pavilion: { sides: e(['4', '6', '8'], 1, 'Sides.'), doubleEave: on(0, 'A double-eaved roof.') },
  archbridge: { arches: e(['1', '3', '5'], 0, 'Arches.'), rise: n(0.22, 0.08, 0.4, 0.01, 'Hump of the deck as a share of the length.') },
  paifang: { bays: e(['3', '5'], 0, 'Bays.'), height: n(7, 4, 10, 0.5, 'Height of the posts in metres.') },
  moongate: { wallHeight: n(3.2, 2.4, 4.5, 0.1, 'Height of the wall in metres.') },
  // medieval
  romanesque: { naveHeight: n(16, 10, 24, 0.5, 'Height of the nave walls in metres.'), towerHeight: n(12, 6, 20, 0.5, 'Height of the crossing tower above the roofs.'), westTowers: on(0, 'Two towers on the west front.') },
  cloister: { garth: n(0.5, 0.3, 0.6, 0.01, 'Garth size as a share of the plot.'), rangeHeight: n(9, 6, 14, 0.5, 'Height of the ranges round the cloister.') },
  motte: { moundHeight: n(10, 5, 18, 0.5, 'Height of the mound in metres.'), keepHeight: n(9, 5, 14, 0.5, 'Height of the timber keep.') },
  towerhouse: { towerHeight: n(42, 18, 70, 1, 'Height of the tower in metres.'), crenels: on(1, 'Crenels round the top.') },
  watermill: { millHeight: n(7.5, 5, 11, 0.5, 'Height of the mill walls in metres.'), wheel: n(3.2, 2, 5, 0.1, 'Radius of the wheel in metres.') },
  housebridge: { arches: n(3, 1, 6, 1, 'Arches.'), deckHeight: n(6, 4, 10, 0.5, 'Height of the lane above the water in metres.') },
  // space
  torusstation: { altitude: n(60, 0, 2000, 10, 'Height above the footprint in metres (orbit: anything).'), tube: n(0.12, 0.06, 0.2, 0.01, 'Tube radius as a share of the ring radius.'), tilt: n(15, 0, 60, 1, 'Tilt of the ring in degrees.'), spokes: n(6, 3, 12, 1, 'Spokes to the hub.') },
  oneill: { altitude: n(60, 0, 2000, 10, 'Height above the footprint in metres.'), radius: n(50, 20, 90, 1, 'Cylinder radius in metres.'), mirrorOpen: n(30, 0, 80, 1, 'How far the mirrors open, in degrees.') },
  modularstation: { altitude: n(60, 0, 2000, 10, 'Height above the footprint in metres.'), wings: n(4, 2, 8, 2, 'Pairs of solar wings along the truss.') },
  dockinghub: { altitude: n(60, 0, 2000, 10, 'Height above the footprint in metres.'), arms: n(6, 3, 12, 1, 'Docking arms.'), docked: n(0.6, 0, 1, 0.05, 'Share of arms with a ship docked.') },
  lunarbase: { habitats: n(4, 1, 8, 1, 'Habitat tubes.'), regolith: on(1, 'Regolith heaped over the tubes.') },
  marsbase: { domes: n(3, 1, 6, 1, 'Greenhouse domes.'), rocketHeight: n(50, 20, 120, 1, 'Height of the landed rocket in metres.') },
  // sci-fi
  spaceship: { hull: n(0.68, 0.4, 0.9, 0.01, 'Hull height over its half-width.'), nose: n(0.32, 0.15, 0.5, 0.01, 'Length of the tapering nose, as a share of the hull.'), boxy: n(3, 2, 5, 0.1, 'How square the hull sections are (2 round, 5 boxy).'), legs: n(2.4, 1, 4, 0.1, 'Landing leg height in metres.') },
  hangar: { rise: n(0.72, 0.5, 0.95, 0.01, 'Vault rise over the half-width.'), wallHeight: n(1.6, 0.5, 4, 0.1, 'Height of the side walls under the vault.') },
  domehab: { wallHeight: n(1.2, 0.4, 3, 0.1, 'Height of the ring wall under the dome.') },
  containers: { levels: n(2, 1, 5, 1, 'Containers stacked high.') },
  skybridge: { tubeHeight: n(3.4, 2.6, 5, 0.1, 'Height of the walkway tube in metres.') },
  alienspire: { pods: n(2, 1, 3, 1, 'Grown pods in the cluster.') },
  landingpad: { deckHeight: n(2.5, 1, 4, 0.1, 'Height of the pad deck in metres.') },
  commsmast: { mastHeight: n(39, 20, 60, 1, 'Mast height in metres.') },
  coolingtower: { height: n(2.25, 1.8, 2.8, 0.05, 'Height over the base radius.') },
  reactor: { height: n(2.25, 1.8, 2.8, 0.05, 'Height of its cooling tower over the base radius.') },
};
// knob table for the test page and validation: one entry per knob name (the first type to define it describes it)
export const recipeKnobTable = {};
for (const ks of Object.values(RECIPE_KNOBS)) for (const [k, d] of Object.entries(ks)) if (!recipeKnobTable[k]) recipeKnobTable[k] = d;
