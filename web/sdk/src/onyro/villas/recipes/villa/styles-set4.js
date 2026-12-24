// Set 4: the sign walls stay blank. Numbers follow the photos: c01 = r01. Views are photo cameras (house space, street at -z, the main face is +z toward the camera unless the view says otherwise).
const clean = { age: 0.06, stains: 0.25, chips: 0.04, moss: 0.03, grime: 0.15 };
const site = { archetype: 'script', plinth: 0.1, terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, hedges: false, entranceApproach: 'open',
  interior: true, multiUnit: true, programme: 'office', tenantsPerFloor: 1, townHall: false, roofType: 'parapet', parapetH: 0.3, planters: 0, raisedBeds: 0, gardenLights: false, firePit: false, outdoorKitchen: false, trees: 3, interiorNear: 120, interiorRoomNear: 60, ...clean }; // photo cameras stand back: build the see-through interior from further away
const P = (name, words, knobs, view) => ({ name, words, photo: null, set: 4, knobs: { ...site, ...knobs }, view: { fov: 45, sun: [35, 40], ...view } });

export const SET4 = {
  'c01-concrete-glass-bays': P('Fair-faced concrete hall with glass bays between deep piers', ['fair-faced concrete', 'glass bays', 'piers', 'dusk', 'civic'],
    { wallMat: 'concrete', wallMaterial: 'concrete-fair-faced', concreteTone: '#aeaba5', frameColour: '#33363a', glassTint: '#c9cdc8', trees: 3, night: 1, windowsLit: 1, lampPower: 2.2, lampWarmth: 3000,
      massing: `box -5 0 20 14 8.4 st=2 f=glass b=glass l=solid r=solid pw=1.6; box 9.5 0 9 14 8.4 st=2 f=solid b=solid l=solid r=glass pw=1.6;
        wall -11.2 7.6 1.6 1.4 8.4; wall -4.6 7.6 1.6 1.4 8.4; wall 2.0 7.6 1.6 1.4 8.4; slab 0 0 29 14.6 0.5 y=8.4 mat=wall` },
    { pos: [26, 1.7, 30], target: [-2, 4, 0], aspect: 1.5, sky: 'bluehour' }),
  'c02-fire-station-louvres': P('Fire and rescue station: a vehicle hall under white office bands, a louvre screen and a glass lookout', ['fire station', 'roller doors', 'louvres', 'ribbon windows', 'civic'],
    { wallMat: 'render', wallColour: '#eceeef', frameColour: '#2a2d31', glassTint: '#5b6570', trees: 2, night: 0, ribbonH: 1.5, flatsPerFloor: 2,
      massing: `box 0 0 72 22 4.6 st=1 gf=hall f=solid b=solid l=solid r=solid mat=g:steel-blackened; box 0 0 72 22 8.4 y=4.6 st=2 f=ribbon b=ribbon l=solid r=solid;
        box -8 -2 46 16 4.4 y=13 st=1 f=ribbon b=ribbon l=solid r=solid; box -2.4 -2 14 10 4.4 y=17.4 st=1 f=glass b=glass l=glass r=glass;
        roller 4 11.06 34 4.0 7; fins 21 11.3 30 8.2 92 y=4.7 fd=0.5 ft=0.1 cap=0 mat=g:concrete-precast-white` },
    { pos: [44, 1.6, 40], target: [0, 7, 0], aspect: 2.05, sky: 'city' }),
  'c03-glass-over-arcade': P('A mirror-glass box floating over a timber arcade of round arches, a reflecting pool', ['mirror glass', 'arcade', 'arches', 'timber columns', 'reflecting pool'],
    { wallMat: 'render', wallColour: '#d8cbb6', frameColour: '#8c8f93', glassTint: '#9fb0c2', trees: 1, night: 0.2, windowsLit: 0.6, interiorNear: 42, interiorRoomNear: 18,
      massing: `box 0 -1 48 13 6 st=1 f=glass b=solid l=solid r=solid; box 0 0 52 16 8.4 y=6.4 st=2 f=glass b=glass l=glass r=glass pw=2.6; slab 0 2 58 20 0.4 y=6 mat=g:oak-white-rift;
        arcade 0 8.4 50 6 18 fd=0.7 spring=0.5 mat=g:oak-white-rift; box 31 0 12 14 6 int=0 f=solid b=solid l=solid r=solid mat=g:stone-travertine; pool 0 14.5 52 5 0.5` },
    { pos: [0, 3, 52], target: [0, 6, 0], aspect: 1.7, sky: 'day' }),
  'c06-curved-panels-glass-slot': P('Two white wings with curved tops flanking a tall glass slot, red reveals, a wide flight of steps', ['curved parapet', 'glass slot', 'white panels', 'red reveals', 'steps'],
    { wallMat: 'render', wallColour: '#eef0ef', frameColour: '#2b2d30', glassTint: '#667380', trees: 4, hedges: true, night: 0,
      massing: `box 0 -1 48 18 4.4 st=1 f=glass b=solid l=solid r=solid; box 0 0 52 20 8.8 y=4.4 st=2 f=glass b=solid l=solid r=solid;
        arcwall -15 10.3 20 8.8 0.4 sag=3.2 y=4.4; arcwall 15 10.3 20 8.8 0.4 sag=3.2 y=4.4 flip=1; wall -5.2 10.6 0.5 1.0 12.4 y=4.4 mat=g:steel-weathering; wall 5.2 10.6 0.5 1.0 12.4 y=4.4 mat=g:steel-weathering; steps 0 13 20 4 1.0` },
    { pos: [0, 2, 48], target: [0, 6.5, 0], aspect: 1, sky: 'day' }),
  'c08-concrete-slot-tower': P('A slender board-marked concrete tower with tall slot windows and a glazed end under a hood', ['board-marked concrete', 'slot windows', 'tower', 'glazed end'],
    { wallMat: 'concrete', wallMaterial: 'concrete-board-formed', concreteTone: '#c4bcae', frameColour: '#1f2124', glassTint: '#3c4650', trees: 3, night: 0, sills: false,
      massing: `box 0 0 11 20 24 st=6 f=frame b=solid l=punched r=punched t=0.8 rec=0.5 fo=1 pe=3.2 pww=0.35 pwh=3.6; slab 0 9.6 12 2.4 0.5 y=24 mat=wall; fins 5.9 0 19 24 6 fd=0.7 ft=0.45 rot=90 cap=0 mat=wall` },
    { pos: [30, 1.6, 44], target: [0, 11, 0], aspect: 0.67, sky: 'day' }),
  'c09-dark-hall-cantilever': P('A dark logistics hall with loading docks and a glass office box cantilevered out of its tall end', ['logistics hall', 'loading docks', 'cantilever', 'dark cladding', 'glass box'],
    { wallMat: 'render', wallColour: '#2b2a2b', frameColour: '#1a1a1b', glassTint: '#8fa3b8', trees: 2, night: 0.35, windowsLit: 1, lampWarmth: 4200,
      massing: `box -20 6 60 30 9 int=0 f=solid b=solid l=solid r=solid; box 16 -4 30 30 21 st=5 f=solid b=solid l=solid r=solid pe=4; box 20 14 16 6 13 y=8 int=0 f=glass b=solid l=glass r=glass pw=1.6;
        roller -30 21.06 26 3.4 4 mat=g:steel-blackened; slab -24 22.5 36 3 0.3 y=4.2 mat=wall; box 8 21.2 3 0.6 3 int=0 f=glass b=solid l=solid r=solid` },
    { pos: [-46, 1.7, 52], target: [6, 8, 0], aspect: 1.5, sky: 'bluehour' }),
  'c10-dark-office-louvres': P('Dark office under a deep roof edge, its glass screened by horizontal louvres', ['horizontal louvres', 'dark cladding', 'deep fascia', 'office'],
    { wallMat: 'render', wallColour: '#30333a', frameColour: '#1b1d20', glassTint: '#545e68', trees: 4, hedges: true, night: 0,
      massing: `box 0 0 36 18 8.6 st=2 f=glass b=solid l=glass r=solid; slab 0 0 37.2 19.2 1.3 y=8.6 mat=wall;
        fins -11 9.4 10 7.4 26 dir=h y=0.6 fd=0.22 ft=0.05 mat=g:steel-blackened; fins 7 9.4 12 7.4 26 dir=h y=0.6 fd=0.22 ft=0.05 mat=g:steel-blackened;
        wall -4.5 9.3 2.6 0.6 8.6; wall 14.8 9.3 2.2 0.6 8.6; fins -18.4 -2 12 7.4 26 dir=h y=0.6 fd=0.22 ft=0.05 rot=90 mat=g:steel-blackened` },
    { pos: [-30, 1.6, 32], target: [2, 4, 0], aspect: 1.1, sky: 'overcast' }),
  'c13-concrete-bridge-portholes': P('Two concrete blocks pierced with portholes, joined by a bridge deck over pilotis, a roof terrace', ['portholes', 'bridge', 'pilotis', 'board-marked concrete', 'roof terrace'],
    { wallMat: 'concrete', wallMaterial: 'concrete-board-formed', concreteTone: '#c9c6bf', frameColour: '#2a2c2e', glassTint: '#6f8296', trees: 2, night: 0,
      massing: `box 17 0 10 12 14 st=4 f=solid b=solid l=solid r=solid; box -16 0 16 12 7 y=4.5 int=0 f=solid b=solid l=solid r=solid; box 1 -2 20 6 3.2 y=5 int=0 f=glass b=glass l=glass r=glass;
        slab -2 0 24 11 0.5 y=4.5; slab -2 0 30 12 0.6 y=11.5; rail -2 5.6 28 1.1 y=12.1; box 2 0 2.4 2.4 4.5 int=0 f=solid b=solid l=solid r=solid; box -22 0 1.6 1.6 4.5 int=0 f=solid b=solid l=solid r=solid; box -10 0 1.6 1.6 4.5 int=0 f=solid b=solid l=solid r=solid; box 2 0 3 3 4 y=12 int=0 f=solid b=solid l=solid r=solid;
        portholes -16 6.06 13 5.4 6 rows=3 y=5.3 r=0.42; portholes 17 6.06 8 9.6 5 rows=4 y=1.6 r=0.42` },
    { pos: [0, 2, 46], target: [0, 7, 0], aspect: 1.38, sky: 'deepblue' }),
  'c16-stacked-cantilevers': P('Stacked white and concrete bars cantilevering over each other, ribbon windows, a louvred low wing', ['cantilever', 'stacked bars', 'ribbon windows', 'louvres', 'white panels'],
    { wallMat: 'concrete', wallMaterial: 'concrete-fair-faced', concreteTone: '#bdbab3', frameColour: '#26282b', glassTint: '#4a5560', trees: 0, night: 0, ribbonH: 1.2,
      massing: `box 6 0 34 22 8.4 st=2 f=ribbon b=solid l=solid r=solid; box -2 2 38 16 8.4 y=8.4 st=2 f=ribbon b=solid l=solid r=solid mat=g:concrete-precast-white;
        box -21 4 14 12 4 int=0 f=solid b=solid l=solid r=solid; fins -21 10.06 14 3.6 44 dir=h y=0.2 fd=0.12 ft=0.04 mat=g:steel-blackened` },
    { pos: [-8, 2, 48], target: [0, 7, 0], aspect: 1.75, sky: 'day' }),
  'c17-pleated-sales-pavilion': P('A white-framed pavilion with a pleated upper façade, timber slats and a lit glass ground floor', ['pleated façade', 'white frame', 'timber slats', 'glass ground floor', 'dusk'],
    { wallMat: 'render', wallColour: '#f1f1ee', frameColour: '#2c2e30', glassTint: '#b9b4aa', trees: 0, hedges: true, night: 0.85, windowsLit: 1, soffitLights: true,
      massing: `box 0 0 44 14 11 st=2 f=frame b=solid l=solid r=solid t=1.2 rec=1.4 fo=1; pleats -5 6.9 30 5.6 7 y=4.9 fd=2.2; fins -5 7.95 30 3.4 7 y=6.0 fd=0.06 ft=0.32 cap=0 mat=g:steel-blackened; fins 15 6.5 10 5.6 34 y=4.9 fd=0.18 ft=0.05 cap=0 mat=g:oak-white-rift` },
    { pos: [0, 2, 40], target: [0, 5.5, 0], aspect: 1.65, sky: 'bluehour', sun: [80, 22] }),
  'c19-fire-station-red-edge': P('A compact fire station: four roller doors, a dark upper box with a glass corner inside a white frame with a red edge', ['fire station', 'roller doors', 'white frame', 'red edge', 'glass corner'],
    { wallMat: 'render', wallColour: '#4a4d52', frameColour: '#2a2c2f', glassTint: '#6e7f92', trees: 1, night: 0, flatsPerFloor: 2,
      massing: `box 0 0 34 18 5 st=1 gf=hall f=solid b=solid l=solid r=solid mat=g:steel-blackened; box 0 0 34 18 8.4 y=5 st=2 f=solid b=solid l=glass r=solid;
        slab 0 0 36.4 20 0.9 y=13.4 mat=g:concrete-precast-white; wall -17.6 0 0.8 20 13.4 mat=g:concrete-precast-white; wall 17.6 0 0.8 20 14.3 mat=g:concrete-precast-white; slab 0 0 36.4 20 0.4 y=5 mat=g:concrete-precast-white;
        slab 0 9.6 36.4 0.4 0.35 y=13.4 mat=g:steel-weathering; roller 0 9.06 30 4.2 4 mat=g:zinc-standing-seam` },
    { pos: [0, 3, 46], target: [0, 6.5, 0], aspect: 1.5, sky: 'city' }),
  'c04-concrete-blade-screen': P('Concrete box with a glass flank and a deep screen of uplit blades', ['concrete', 'blades', 'uplighting', 'glass side', 'dusk'],
    { wallMat: 'concrete', wallMaterial: 'concrete-fair-faced', concreteTone: '#a9a7a2', frameColour: '#2a2c2e', trees: 0, night: 0.8, windowsLit: 1, gardenLights: true,
      massing: `box 0 0 14 16 9 st=2 f=glass b=solid l=glass r=solid pw=2.2; box -5.6 8.7 2.8 1.4 9.3 int=0 f=solid b=solid l=solid r=solid;
        fins 1.6 9.9 9.6 9 9 fd=1.5 ft=0.55 cap=0 mat=g:concrete-fair-faced; slab 0 1 14.4 18.4 0.4 y=9 mat=wall` },
    { pos: [-24, 1.6, 28], target: [0, 4.5, 2], aspect: 0.83, sky: 'bluehour' }),
  'c05-portal-frame-fins': P('Deep concrete portal framing a wall of dark fins, a floating canopy', ['portal frame', 'vertical fins', 'canopy', 'monumental', 'concrete'],
    { wallMat: 'concrete', wallMaterial: 'concrete-fair-faced', concreteTone: '#d3d0ca', frameColour: '#1e2124', glassTint: '#4c5258', trees: 4, hedges: true, night: 0, windowsLit: 0.6,
      massing: `box 0 0 22 16 20 st=4 f=frame b=solid l=solid r=solid t=2.2 rec=3 fo=1 fins=40 finmat=metal; slab 0 6.6 9 3 0.45 y=4.2 mat=g:steel-blackened; steps 0 9.4 9 2.4 0.6` },
    { pos: [0, 2, 46], target: [0, 9, 0], aspect: 1, sky: 'city' }),
  'c07-slab-on-pylons': P('A glass floor and roof plane held high on two pylons over the trees', ['pylons', 'raised slab', 'forest', 'white', 'cantilever'],
    { wallMat: 'render', wallColour: '#f2f2ef', frameColour: '#2a2a2a', glassTint: '#8a9096', trees: 18, night: 0,
      massing: `box -6 0 5 7 16 int=0 f=solid b=solid l=solid r=solid; box 9 0 6 7 16 int=0 f=solid b=solid l=solid r=solid;
        slab 1 0 34 14 0.5 y=16; box 1 0 31 12 4.2 y=16.5 st=1 f=glass b=glass l=glass r=glass pw=2.4; slab 1 0 35 15 0.6 y=20.7 mat=wall` },
    { pos: [0, 10, 56], target: [1, 13, 0], aspect: 0.82, sky: 'overcast' }),
  'c11-dark-glass-pavilion': P('Dark-panelled glass pavilion under a deep lit soffit', ['dark panels', 'glass', 'deep soffit', 'downlights', 'rain'],
    { wallMat: 'panel', concreteTone: '#3a3e44', frameColour: '#1b1d20', glassTint: '#a9a49a', trees: 2, night: 0.85, windowsLit: 1, soffitLights: true,
      massing: `glass 0 -1 38 10 6.6 st=1; box 0 0 42 16 3 y=6.6 int=0 f=solid b=solid l=solid r=solid; box -20.4 0 1.6 16 9.6 int=0 f=solid b=solid l=solid r=solid; box 20.4 0 1.6 16 9.6 int=0 f=solid b=solid l=solid r=solid` },
    { pos: [32, 1.7, 26], target: [-4, 4, 0], aspect: 1, sky: 'bluehour' }),
  'c12-white-dark-offset-frames': P('White two-storey bar with offset framed windows and a dark glazed head block', ['white render', 'offset windows', 'dark frame', 'night'],
    { wallMat: 'render', wallColour: '#eef0f3', frameColour: '#1f2226', glassTint: '#c9ced4', trees: 4, night: 0.6, windowsLit: 0.8, lampWarmth: 5200, punchW: 0.9, punchH: 2.2,
      massing: `box -8 0 40 16 8.6 st=2 f=punched b=punched l=solid r=solid pe=2.6; box 19 0 14 17 8.6 st=2 f=glass b=glass l=solid r=glass mat=g:steel-blackened pw=2.2; slab 19 0 14.6 17.6 0.9 y=8.6 mat=g:steel-blackened` },
    { pos: [34, 2.2, 52], target: [-4, 4, 0], aspect: 1.85, sky: 'bluehour' }),
  'c14-curved-sweep-canopy': P('Grey store whose end wall sweeps back in a curve under a deep upturned canopy, a timber shop window', ['curved wall', 'deep canopy', 'timber window', 'retail', 'dusk'],
    { wallMat: 'panel', concreteTone: '#a7a9a8', frameColour: '#2b2d2f', trees: 5, night: 0.7, windowsLit: 1, soffitLights: true, sills: false,
      massing: `box -4 0 36 24 8.4 st=2 f=bays b=glass l=solid r=solid; box 17 -6 6 12 8.4 st=2 f=solid b=glass l=solid r=solid;
        box 16.6 1.6 5.2 6.4 8.4 int=0 f=solid b=solid l=solid r=solid rad=3; slab 2 0 52 28 0.7 y=8.4 mat=wall; box 20.9 -8 1.6 7 3.2 int=0 f=solid b=solid l=solid r=glass mat=g:oak-white-rift` },
    { pos: [48, 1.7, 30], target: [4, 4, 0], aspect: 1.5, sky: 'bluehour' }),
  'c15-glass-in-concrete-frame': P('Five storeys of glass inside a concrete frame, a fluted stone band, timber soffit', ['concrete frame', 'glass', 'fluted panel', 'timber soffit', 'urban'],
    { wallMat: 'concrete', wallMaterial: 'concrete-fair-faced', concreteTone: '#c9c6c0', frameColour: '#1b1d20', glassTint: '#9aa1a8', trees: 2, night: 0.5, windowsLit: 0.7,
      massing: `box 0 0 18 16 20 st=5 f=frame b=solid l=solid r=solid t=0.9 rec=0.6 fo=1; box -4.6 7.8 4 0.6 16 y=3 int=0 f=solid b=solid l=solid r=solid mat=g:concrete-bush-hammered;
        slab 0 7.2 16 0.4 0.3 y=6.6 mat=g:steel-blackened; slab 0 7.2 16 0.4 0.3 y=10.2 mat=g:steel-blackened; slab 0 7.2 16 0.4 0.3 y=13.8 mat=g:steel-blackened; slab 0 7.2 16 0.4 0.3 y=17.4 mat=g:steel-blackened; slab 0 6.6 16.4 1.6 0.12 y=19.5 mat=g:oak-white-rift; steps 0 9.4 6 2 0.6` },
    { pos: [0, 2, 40], target: [0, 9, 0], aspect: 1, sky: 'bluehour' }),
  'c18-faceted-glass-tower': P('Dark glass office tower with a stepped corner and black mullion frames', ['glass tower', 'stepped corner', 'black frames', 'office'],
    { wallMat: 'render', wallColour: '#2a2d31', frameColour: '#121315', glassTint: '#33404e', trees: 10, night: 0, interiorNear: 42, interiorRoomNear: 18, tenantsPerFloor: 2,
      massing: `box 0 0 28 26 40 st=10 f=frame b=frame l=frame r=frame t=0.45 rec=0.3 fo=1 pw=1.8; wall -14.1 13.1 0.5 0.5 40 mat=g:steel-blackened; wall 14.1 13.1 0.5 0.5 40 mat=g:steel-blackened; wall 0 13.1 0.6 0.5 40 mat=g:steel-blackened; slab 0 0 28.6 26.6 0.5 y=12 mat=g:steel-blackened; slab 0 0 28.6 26.6 0.5 y=24 mat=g:steel-blackened; slab 0 0 28.6 26.6 0.8 y=39.6 mat=g:steel-blackened` },
    { pos: [-36, 1.6, 50], target: [0, 18, 0], aspect: 1, sky: 'city' }),
  'c20-striped-block-glass-crown': P('Striped pale stone block with scattered strip windows under a glass crown', ['striped stone', 'strip windows', 'glass crown', 'urban block'],
    { wallMat: 'stone', wallColour: '#f2f1ee', frameColour: '#2a2d31', glassTint: '#33415a', trees: 4, night: 0, punchW: 4.2, punchH: 1.0,
      massing: `box 0 0 32 40 27 st=7 f=punched b=punched l=punched r=punched pe=6; glass 0 0 30 38 8 y=27 int=0; fins 0 19.2 30 8 60 y=27 fd=0.5 ft=0.12 mat=g:glass-smoked cap=0` },
    { pos: [-36, 1.7, 50], target: [2, 15, 0], aspect: 1.5, sky: 'city' }),
  'c21-portal-glass-hall': P('A long two-storey glass hall set deep inside a stone portal, a timber soffit with light lines, a timber-clad end', ['portal frame', 'timber soffit', 'glass hall', 'stone panels', 'civic', 'dusk'],
    { wallMat: 'stone', wallColour: '#d4d7d3', frameColour: '#1d1f22', glassTint: '#c7c9c4', trees: 2, night: 0.5, windowsLit: 1, lampWarmth: 3200, soffitLights: true,
      massing: `box 0 0 44 16 9.4 st=2 f=frame b=solid l=solid r=solid t=1.0 rec=3.5 fo=1; slab 0 6.2 41.6 3.5 0.12 y=8.25 mat=g:oak-white-rift; wall -20.6 6 0.5 3.6 8.2 mat=g:oak-white-rift; box 27.6 -3 10 18 10 int=0 f=solid b=solid l=solid r=solid mat=g:stone-basalt` },
    { pos: [46, 1.6, 42], target: [-2, 4, 0], aspect: 1, sky: 'bluehour' }),
  'c22-glass-cube-channel-glass': P('A tall dark-framed glass cube beside a long box of channel glass floating over a glazed ground floor, fountains', ['channel glass', 'glass cube', 'dark frame', 'cantilever', 'water'],
    { wallMat: 'render', wallColour: '#3a3d42', frameColour: '#1b1c1e', glassTint: '#c9d1da', trees: 1, night: 0.45, windowsLit: 1, lampWarmth: 4500,
      massing: `box -21 0 16 16 12 st=2 f=frame b=solid l=solid r=solid t=0.8 rec=1.2 fo=1; box 10 -1 40 15 4.4 st=1 f=glass b=solid l=glass r=solid; slab 10 0 44 18.6 0.4 y=4.4 mat=g:steel-blackened;
        box 10 0 42 18 8.4 y=4.8 st=2 f=glass b=solid l=glass r=glass; fins 10 9.12 42 8.2 140 y=4.9 fd=0.1 ft=0.05 cap=0 mat=g:glass-reeded; pool 10 13.5 40 5 0.3` },
    { pos: [0, 2, 54], target: [0, 6, 0], aspect: 2.05, sky: 'bluehour' }),
  'c23-dark-hall-copper-screen': P('A long dark hall with a weathered copper-toned screen across its upper face and a low strip of windows', ['metal screen', 'weathering steel', 'dark cladding', 'long hall'],
    { wallMat: 'render', wallColour: '#2f3033', frameColour: '#1a1a1b', glassTint: '#9aa3ab', trees: 0, night: 0.15, windowsLit: 1, ribbonH: 1.1,
      massing: `box 0 0 60 24 10 st=2 f=ribbon b=solid l=solid r=solid; wall 6 12.25 40 0.3 5.8 y=4 mat=g:steel-weathering` },
    { pos: [-44, 1.6, 32], target: [6, 4, 0], aspect: 1.5, sky: 'bluehour' }),
  'c24-white-slab-scattered-strips': P('A tall white stone slab with scattered strip windows and a glazed end deep inside its frame', ['white stone', 'scattered windows', 'glazed end', 'slab block'],
    { wallMat: 'stone', wallColour: '#f4f4f1', frameColour: '#2a2d31', glassTint: '#8d9aa6', trees: 3, night: 0, sills: false,
      massing: `box 0 0 50 18 30 st=7 f=punched b=punched l=solid r=frame pe=6.5 pv=0.9 pww=5.8 pwh=0.85 t=1.1 rec=2 fo=1` },
    { pos: [44, 1.6, 46], target: [2, 13, 0], aspect: 0.8, sky: 'city' }),
  'c25-concrete-steel-glass-corner': P('A raw concrete box with a glass corner whose exposed steel frame rises open above the roof, a framed ribbon window, a timber-lined ground floor behind a rail', ['fair-faced concrete', 'steel frame', 'glass corner', 'ribbon window', 'timber', 'dusk'],
    { wallMat: 'concrete', wallMaterial: 'concrete-fair-faced', concreteTone: '#b9b6b0', frameColour: '#1c1d1f', glassTint: '#4e5964', trees: 1, night: 0.35, windowsLit: 1, lampWarmth: 3000,
      massing: `box 2 -1 32 12 4.4 st=1 f=glass b=solid l=solid r=glass mat=g:oak-white-rift; box -3 0 22 14 13 y=4.4 st=3 f=solid b=solid l=solid r=solid; box 13 0 10 14 10 y=4.4 int=0 f=glass b=solid l=solid r=glass;
        slab -6 7.14 15 0.28 1.4 y=9.6 mat=g:steel-blackened;
        slab 13 0 10.4 14.4 0.4 y=8.7 mat=g:steel-blackened; slab 13 0 10.4 14.4 0.4 y=13 mat=g:steel-blackened; slab 13.4 0 11.2 14.8 0.35 y=17.1 mat=g:steel-blackened; slab 13 0 10 14 0.3 y=14.4 mat=g:steel-blackened;
        wall 18.4 7.2 0.35 0.35 13.1 y=4.4 mat=g:steel-blackened; wall 18.4 -7.2 0.35 0.35 13.1 y=4.4 mat=g:steel-blackened; wall 8.2 7.2 0.35 0.35 13.1 y=4.4 mat=g:steel-blackened;
        fins 13 7.12 10 10 4 y=4.4 fd=0.12 ft=0.12 cap=0 mat=g:steel-blackened; fins 18.12 0 14 10 5 y=4.4 fd=0.12 ft=0.12 rot=90 cap=0 mat=g:steel-blackened;
        fins 13.4 7.3 11 0.3 5 y=15.2 fd=0.3 ft=0.3 cap=0 mat=g:steel-blackened; slab 2 6.6 34 2.4 0.4 mat=wall; rail 2 5.9 30 1.0 y=0.4` },
    { pos: [36, 1.6, 36], target: [0, 7.5, 0], aspect: 0.78, sky: 'bluehour' }),
  'c26-porthole-wall-long-bar': P('A tall concrete screen pierced with staggered portholes beside a long board-marked bar over a recessed glazed band and a shop floor', ['portholes', 'board-marked concrete', 'glazed band', 'dentils', 'shopfront'],
    { wallMat: 'concrete', wallMaterial: 'concrete-board-formed', concreteTone: '#d9cdc4', frameColour: '#25272a', glassTint: '#4d5862', trees: 1, night: 0.25, windowsLit: 1, lampWarmth: 4200, sills: false,
      massing: `box 6 -1.2 38 10.4 4.4 st=1 f=glass b=solid l=solid r=solid; slab 6 0 42 12.6 0.5 y=4.4; box 6 -0.9 40 10.2 4.2 y=4.9 st=1 f=glass b=solid l=solid r=solid pw=1.4; box 6 0 40 12 4.6 y=9.1 st=1 f=solid b=solid l=solid r=solid;
        cyl -3 4.4 0.8 0.8 4.4 int=0; cyl 15 4.4 0.8 0.8 4.4 int=0; slab 20 6.06 6 0.12 0.7 y=11.6 mat=g:glass-smoked;
        box -17.4 0.6 8.4 13.2 15.2 int=0 f=solid b=solid l=solid r=solid; slab -15.5 -1.4 4.6 9 0.7 y=14.5 mat=wall;
        portholes -18.5 7.26 6 12 3 rows=6 y=1.6 r=0.38; portholes -16.3 7.26 6 12 3 rows=6 y=2.6 r=0.38;
        fins 8 6.45 36 0.3 34 y=13.0 fd=0.8 ft=0.25 cap=0 mat=wall; steps -10 7.2 6 2.6 0.9; wall -6 5.6 12 0.4 0.9 mat=wall` },
    { pos: [-36, 1.4, 34], target: [2, 6.5, 0], aspect: 1.5, sky: 'overcast' }),
  'c27-dark-pavilion-timber-soffit': P('A dark-panelled pavilion whose glass front sits back under a folded timber soffit, a chain of dark boxes and a free-standing portal behind', ['dark panels', 'timber soffit', 'glass front', 'pavilion', 'panel joints'],
    { wallMat: 'render', wallColour: '#2c2e33', frameColour: '#17181a', glassTint: '#6f8091', trees: 0, night: 0,
      massing: `box 0 0 26 20 8.4 st=2 f=frame b=solid l=frame r=solid t=0.8 rec=3.2 fo=1; slab 0 8.4 24.4 3.2 0.15 y=7.0 mat=g:oak-white-rift; slab 0 8.0 14 2.4 0.15 y=7.25 mat=g:oak-white-rift; slab 0 7.6 6 1.6 0.15 y=7.45 mat=g:oak-white-rift;
        fins 13.03 0 20 8.2 6 y=0.1 fd=0.03 ft=0.04 rot=90 cap=0 mat=g:steel-blackened; fins 13.03 0 20 8.2 3 y=0.1 dir=h fd=0.03 ft=0.04 rot=90 mat=g:steel-blackened;
        box 27 -6 14 18 9 int=0 f=solid b=solid l=solid r=solid; wall 27 3.06 4 0.1 7.6 y=0.6 mat=g:glass-smoked; box 43 -6 12 18 9 int=0 f=solid b=solid l=solid r=solid;
        wall 50.6 6 0.4 0.4 7.4 mat=g:steel-blackened; wall 50.6 1 0.4 0.4 7.4 mat=g:steel-blackened; slab 50.6 3.5 0.4 5.4 0.4 y=7.4 mat=g:steel-blackened` },
    { pos: [30, 1.6, 30], target: [2, 4, 0], aspect: 1.6, sky: 'city' }),
  'c28-travertine-cube-glass-slots': P('A travertine cube with a tall framed glass slot, a glass bay between stone blades on its side, floating on a lit glass lobby over water', ['travertine', 'glass slot', 'stone blades', 'floating cube', 'reflecting water', 'dusk'],
    { wallMat: 'stone', wallMaterial: 'stone-travertine', wallColour: '#ddd3c4', frameColour: '#17181a', glassTint: '#c9b9a0', trees: 4, night: 0.55, windowsLit: 1, lampWarmth: 2800, gardenLights: true, sills: false,
      massing: `box 0 -1.4 20 17 4.2 st=1 f=glass b=solid l=solid r=glass; wall -7.4 7.2 6.4 0.6 4.2 mat=wall; box 0 0 24 22 18.4 y=4.4 st=4 f=frame b=solid l=solid r=glass t=1.0 rec=1.6 fo=0.22 fu=0.26;
        slab 12.3 -4.6 0.6 12.8 18.4 y=4.4 mat=wall; wall 13.2 -11.2 2.4 0.6 22.8 mat=wall; slab 12.3 10.4 0.6 1.2 18.4 y=4.4 mat=wall; steps 0 10.6 16 2.6 0.5; pool 0 17 44 9 0.12` },
    { pos: [30, 1.4, 40], target: [0, 10, 0], aspect: 1, sky: 'bluehour' }),
};
