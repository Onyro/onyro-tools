// Presets (one per photo) and style families. A preset is { name, words, knobs, view } where view holds the photo's camera
// (house space) and the light it was taken in, so a build can be checked from the photo's own viewpoint.
// A style family is a set of knob ranges, palettes and kit choices; sampleStyle(name, seed) gives one neighbour.
import { stream, hash, clamp } from './lib/rng.js';
import { schema } from './schema.js';
import { SET4 } from './styles-set4.js';

const clean = { age: 0.08, stains: 0.3, chips: 0.05, moss: 0.05, grime: 0.2 };
export const PRESETS = {
  'p01-frame-cluster-dusk': { name: 'Frame cluster at dusk', words: ['white frames', 'dusk', 'reflecting pool', 'Teotimo'], photo: 1,
    knobs: { archetype: 'script', wallMat: 'render', wallColour: '#efeee9', slabT: 0.35, recess: 1.2, frameT: 0.42, storeyH: 3.3, plinth: 0.15, pool: 'none', terraceD: 1.5, boundary: 'none', driveway: false, gate: false, trees: 0, hedges: false, soffitLights: true, night: 0.7, windowsLit: 1, lampWarmth: 2600, ...clean,
      massing: `blade -14.2 -0.5 5.6 0.5 3.6 int=0; slab -6.6 0.6 9.6 7.4 0.35 y=3.0; glass -6.6 0.1 8.8 6 3.0; post -11 4.0 0.12 0.12 3.0; post -6.6 4.0 0.12 0.12 3.0; post -2.2 4.0 0.12 0.12 3.0;
        box 0 0.6 3.8 7 6.6 st=2 f=frame t=0.45 rec=0.9 b=solid l=solid r=solid; box 5.6 -0.8 7.2 8 9.6 st=3 f=frame fo=0.38 fu=0.32 t=0.4 rec=0.8 b=solid l=solid r=solid;
        box 12.8 0.4 7.2 6.6 3.8 y=0.9 f=frame t=0.42 rec=1.6 b=solid l=solid r=solid; glass 12.8 -0.6 6.2 4.2 0.9;
        pool 1 16 44 18 0.6 shape=reflecting; slot -19 3 6 6 6 type=tree words=olive; slot 21 -6 6 6 16 type=tree words=pine; slot 24 -2 6 6 13 type=tree words=pine; slot -8 3.5 0.5 0.5 1.8 type=person` },
    view: { pos: [2, 1.0, 36], target: [2, 4.6, 0], fov: 50, aspect: 1080 / 1140, sky: 'dusk', sun: [-60, 2] } },
  'p02-white-brick-cantilever': { name: 'White brick cantilever', words: ['white brick', 'infinity pool', 'terrace', 'two storeys'], photo: 2,
    knobs: { archetype: 'script', wallMat: 'brick', wallColour: '#ecebe7', frameColour: '#1c1c1e', paving: '#d9d7d2', poolTile: '#1a2426', terraceD: 12, plinth: 0.3, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 0, hedges: true, night: 0, ...clean,
      massing: `box -8.5 -1.5 5 13 3.4 f=solid b=solid l=solid r=solid; box 2.5 -1.5 17 13 3.4 f=glass b=solid l=solid r=glass pw=4;
        box -0.5 0.25 22 16.5 3.4 y=3.4 f=frame fo=0.66 fu=0.56 t=0.5 rec=2 b=solid l=solid r=solid rail=1 pw=4;
        pool 6 19.5 30 3.6 1.4 y=0.3 shape=infinity edge=front; slot -2 14 0.7 2 0.4 y=0.3 type=lounger; slot 0.5 14 0.7 2 0.4 y=0.3 type=lounger; slot 3 14 0.7 2 0.4 y=0.3 type=lounger;
        slot -16 4 6 6 9 type=tree words=willow; slot 18 -8 8 8 14 type=tree; slot -15 8 2 6 1 type=shrub-row` },
    view: { pos: [-15, 1.7, 26], target: [3, 3.4, 4], fov: 60, aspect: 1200 / 1073, sky: 'day', sun: [35, 45] } },
  'p03-board-concrete-stairs': { name: 'Board-marked concrete with stairs to the pool', words: ['concrete', 'brutalist', 'stairs', 'dark pool'], photo: 3,
    knobs: { archetype: 'script', wallMat: 'concrete', concreteTone: '#c4bcae', slabMat: 'concrete', paving: '#cfc5b2', trimColour: '#d3c9b5', poolTile: '#173450', plinth: 1.4, terraceD: 2.5, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 0, hedges: false, night: 0.45, windowsLit: 0.6, age: 0.3, stains: 0.6,
      massing: `box 0 -2.5 18 7 3 f=glass b=solid l=solid r=solid; box -4.6 0 8 8 6 y=3 f=solid b=solid l=solid r=solid int=0;
        slab 4.6 0.2 9.6 8.4 0.6 y=3; glass 4.6 -1 8 6 3 y=3.6 pw=4; slab 4.6 -0.6 9.6 8 0.5 y=6.6; rail 4.6 4.2 9.4 1.05 y=3.6;
        steps -1 7.6 8 3.4 1.4 n=8 dir=front; pool -1 13.4 9 5.6 1.4 shape=rect; pool -1 19 12 3.6 1.2 shape=rect;
        slot 7.5 4.5 0.6 0.6 0.5 y=1.4 type=fire-bowl; slot -5 2 2.6 1 0.8 y=1.4 type=outdoor-sofa; slot -10 0 3 3 8 type=tree` },
    view: { pos: [-1, 1.5, 27], target: [-1, 4.6, 0], fov: 55, aspect: 512 / 768, sky: 'dusk', sun: [-40, 6] } },
  'p04-tartan-forest-aerial': { name: 'Tartan plan in a forest', words: ['aerial', 'white boxes', 'forest', 'pool', 'crossing bars'], photo: 4,
    knobs: { archetype: 'tartan', count: 3, width: 17, depth: 15, storeyH: 3.2, ribbonH: 1.6, frameT: 0.6, wallMat: 'render', plinth: 0.1, pool: 'rect', poolW: 12, poolD: 6, poolX: -13, poolZ: 5.5, loungers: 4, terraceD: 7, boundary: 'none', driveway: true, trees: 40, plotW: 120, plotD: 120, hedges: false, night: 0, ...clean,
      massing: '' },
    view: { pos: [-22, 46, 56], target: [0, 0, -4], fov: 45, aspect: 1170 / 1153, sky: 'day', sun: [-30, 35] } },
  'p05-concrete-desert-bar': { name: 'Concrete block with an upper bar', words: ['concrete', 'desert', 'car', 'cantilever bar'], photo: 5,
    knobs: { archetype: 'script', wallMat: 'concrete', concreteTone: '#adaba6', slabMat: 'concrete', punchW: 0.35, punchH: 1.5, plinth: 0.1, terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 0, hedges: false, night: 0.15, age: 0.35, stains: 0.6,
      massing: `box -10.2 0 1.6 9 7.5 st=1 f=punched pc=1 pc0=1 b=solid l=solid r=solid int=0; box -6.4 0 6 9 7.5 st=2 f=frame fo=0.55 t=1.1 rec=2 b=solid l=solid r=solid;
        box -1.4 -0.3 4 8.4 7.5 st=2 f=solid b=solid l=solid r=solid; glass 0.5 2.3 2.4 2.6 2.4 y=4.6;
        box 5.7 0.2 8.2 7.2 2.2 y=3.4 f=solid b=solid l=solid r=solid int=0; box 5.2 -0.4 6.6 6 3.4 f=glass b=solid l=solid r=glass;
        slot 7 8 2 4.6 1.3 rot=90 type=vehicle words=sports-car,grey` },
    view: { pos: [0.5, 1.6, 32], target: [0.5, 3.6, 0], fov: 32, aspect: 735 / 572, sky: 'overcast', sun: [20, 30] } },
  'p06-floating-upper-frame': { name: 'Floating upper frame', words: ['white', 'floating', 'frame', 'sunny', 'olive tree'], photo: 6,
    knobs: { archetype: 'script', wallMat: 'render', plinth: 0.15, paving: '#e9e6e0', pool: 'rect', poolW: 10, poolD: 6, poolX: -15, poolZ: 4, loungers: 2, terraceD: 5, boundary: 'none', driveway: false, gate: false, trees: 0, hedges: true, night: 0, panelW: 2.6, ...clean,
      massing: `slab 0 0 26 10 0.15; glass -2 -0.6 15 7 3; blade 6.6 -0.2 3 7.6 3; box 0 0 26 10 3.6 y=3 f=frame b=solid l=frame r=frame t=0.35 rec=1.2 rail=1 pw=5;
        slot 12 6 3 3 4 type=tree words=olive; slot 4 9 16 1.4 1 type=shrub-row; slot -12 -9 8 8 12 type=tree; slot 10 -8 10 10 14 type=tree` },
    view: { pos: [0, 1.6, 25], target: [0, 3.3, 0], fov: 50, aspect: 960 / 1088, sky: 'day', sun: [30, 50] } },
  'p07-curved-white-drone': { name: 'Curved white house from a drone', words: ['curved', 'rounded', 'white', 'terrace pool', 'fins', 'pines'], photo: 7,
    knobs: { archetype: 'script', wallMat: 'render', slabMat: 'render', paving: '#ecebe7', poolTile: '#8fd0dc', plinth: 0.15, terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 0, hedges: true, night: 0.25, windowsLit: 0.8, ...clean,
      massing: `slab 0 1 20 16 0.3 rad=1.6; glass 0.6 -0.4 15 11 3.1 y=0.3 rad=1.0; cyl -8.2 5.8 1.6 1.6 3.1 y=0.3; cyl -8.2 -5.8 1.6 1.6 3.1 y=0.3;
        slab 0 0 18 14 0.55 y=3.4 rad=1.6; glass 2.6 -2 11 8.6 3 y=3.95 rad=1.0; slab 2.6 -1.4 13 11.2 0.55 y=6.95 rad=1.6 notch=3.6 nw=6 nx=-2.4;
        pool -5 4.6 5 1.8 1 y=3.95 shape=rounded; rail 0 0 18 14 1.05 y=3.95 rad=1.6 loop=1 inset=0.12;
        fins 10.6 -1 15 3.2 34 rot=90; wall 11.2 7.4 1.6 1.6 3.4; steps 8 9.4 5 2.6 0.8 n=5 dir=front lit=1;
        pool 0 15 16 6 1.4 shape=rounded loungers=4; slot -4 20.5 0.6 0.6 2.3 y=0.15 type=parasol; slot 4 20.5 0.6 0.6 2.3 y=0.15 type=parasol; slot -4.5 1 2.6 1 0.75 y=3.95 type=outdoor-dining` },
    view: { pos: [0, 14, 27], target: [0, 2, 3], fov: 50, aspect: 1179 / 1563, sky: 'day', sun: [50, 40] } },
  'p08-concrete-panel-cantilever': { name: 'Concrete panel cantilever', words: ['concrete panels', 'tie holes', 'cantilever', 'stairs', 'overcast'], photo: 8,
    knobs: { archetype: 'script', wallMat: 'panel', concreteTone: '#c7cbd0', slabMat: 'panel', paving: '#c9ccd0', plinth: 0.1, terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 0, hedges: false, night: 0, ...clean,
      massing: `box -2 -6 13 7 3.5 f=frame t=0.4 rec=1.4 b=solid l=solid r=solid pw=3; box 2.5 0.5 8 24 4.6 y=3.5 f=frame t=0.5 rec=3.5 b=frame l=solid r=solid;
        court -6 7 9 7 2 ; steps 4.5 8 3 5.5 1.8 n=10 dir=front y=-1.8 abs=1; wall -12 0 0.4 16 1.4 mat=wall; wall 12 -2 0.4 14 1.2 mat=wall` },
    view: { pos: [7, 1.4, 24], target: [0, 5, 0], fov: 60, aspect: 1, sky: 'overcast', sun: [10, 40] } },
  'p09-skewed-bars-slope': { name: 'Skewed bars on a slope', words: ['hillside', 'two bars', 'ribbon window', 'mountains'], photo: 9,
    knobs: { archetype: 'bars', width: 40, depth: 9, storeyH: 3.3, storeys: 2, upperW: 0.75, upperD: 0.9, upperRot: 12, upperShift: -4, upperPush: -0.6, ribbonH: 2.1, frameT: 0.7, slope: 0.22, panelW: 6.4, plinth: 0, wallMat: 'render', backType: 'solid', terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 24, plotW: 100, plotD: 90, hedges: false, night: 0, ...clean },
    view: { pos: [-26, 18, 42], target: [2, 2, 0], fov: 45, aspect: 1125 / 1362, sky: 'day', sun: [-50, 30] } },
  'p10-jungle-lagoon-bar': { name: 'Bar over a jungle lagoon', words: ['jungle', 'lagoon', 'floating bar', 'warm interior'], photo: 10,
    knobs: { archetype: 'script', wallMat: 'render', plinth: 0.2, terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 0, hedges: false, night: 0.55, windowsLit: 1, panelW: 3.4, ...clean,
      massing: `slab 0 0 18 7.5 0.3; glass 0 -0.6 16 5.6 3 y=0.3; box 0 0 26 9 3.4 y=3.3 f=frame b=solid l=solid r=solid t=0.35 rec=1 rail=1` },
    view: { pos: [0, 1.5, 32], target: [0, 3.6, 0], fov: 45, aspect: 735 / 898, sky: 'jungle', sun: [20, 50], water: { kind: 'lake', y: 0.04, w: 90, d: 46, z: 26 } } },
  'p11-monolith-glass-blade': { name: 'Monolith with a glass blade', words: ['tower', 'monolith', 'glass blade', 'Gulf', 'office'], photo: 11,
    knobs: { archetype: 'tower', width: 14, depth: 12, storeyH: 4, towerH: 30, wallMat: 'render', wallColour: '#f1efea', plinth: 0.3, terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 0, hedges: false, programme: 'office', night: 0.1, ...clean },
    view: { pos: [-9, 1.6, 34], target: [0, 15, 0], fov: 55, aspect: 735 / 918, sky: 'cloudy', sun: [60, 25] } },
  'p12-night-pavilion': { name: 'Pavilion at night', words: ['night', 'blue hour', 'lit pool', 'one big window', 'sculpture'], photo: 12,
    knobs: { archetype: 'pavilion', width: 34, depth: 8, storeyH: 4, posts: 0, openFrac: 0.33, frameT: 0.3, recess: 0.5, wallMat: 'render', plinth: 0.1, pool: 'rect', poolW: 14, poolD: 9, poolZ: 9.5, poolLight: 1, poolTile: '#e9f4f6', loungers: 2, terraceD: 3, boundary: 'none', driveway: false, gate: false, trees: 0, hedges: false, night: 1, windowsLit: 1, ...clean,
      massing: '' },
    view: { pos: [0, 1.4, 30], target: [0, 2.4, 0], fov: 45, aspect: 960 / 1060, sky: 'blue', sun: [0, -6] } },
  'p13-two-floating-slabs': { name: 'Two floating slabs', words: ['floating slabs', 'tapered', 'glass boxes', 'oak interior'], photo: 13,
    knobs: { archetype: 'script', wallMat: 'render', plinth: 0.6, paving: '#dcd8d0', panelW: 3, pool: 'rect', poolW: 16, poolD: 3, poolX: -16, poolZ: 3, loungers: 1, terraceD: 5, boundary: 'none', driveway: false, gate: false, trees: 0, hedges: true, floorMat: 'oak', night: 0.1, ...clean,
      massing: `glass 0 0 9 7 3.1; blade -6.4 -1 1 7 3.1; slab 0 0 24 15 0.5 y=3.1 taper=3; glass 0 -0.4 9 7 3.1 y=3.6; blade -6.4 -1.4 1 6 3.1 y=3.6; slab 0 0 30 18 0.9 y=6.7 taper=5` },
    view: { pos: [0, 1.2, 29], target: [0, 4, 0], fov: 45, aspect: 1170 / 765, sky: 'day', sun: [-20, 25] } },
  'p14-concrete-cubes-ice': { name: 'Concrete cubes on ice', words: ['concrete cubes', 'snow', 'glacier', 'small windows'], photo: 14,
    knobs: { entranceFace: 'front', archetype: 'script', wallMat: 'concrete', concreteTone: '#b4b4b2', slabMat: 'concrete', punchW: 0.7, punchH: 0.7, plinth: 0.1, terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 0, hedges: false, night: 0, age: 0.3,
      massing: `box -3.7 0 7 7 6.6 st=2 f=punched pc=1 pc0=0 doors=1 b=solid l=solid r=solid; box 3.3 -0.4 7 6.2 6.6 st=2 f=punched pc=1 pc0=0 doors=1 b=solid l=solid r=solid;
        box 1.6 4.6 6 3 4 f=punched pc0=1 doors=1 b=solid l=solid r=solid; slot 7 9 2 4.6 1.3 rot=20 type=vehicle; slot -6 14 0.5 0.5 1.8 type=person` },
    view: { pos: [-5, 1.7, 30], target: [0, 3, 0], fov: 40, aspect: 736 / 946, sky: 'snow', sun: [0, 20] } },
  'p15-cliff-cantilever': { name: 'Cliff cantilever over the sea', words: ['cliff', 'sea', 'infinity pool', 'cantilever', 'curtains'], photo: 15,
    knobs: { archetype: 'script', wallMat: 'concrete', concreteTone: '#cfc3b0', slabMat: 'concrete', poolTile: '#1c3f6e', paving: '#d3c8b6', frameColour: '#151515', plinth: 0, terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 0, hedges: false, night: 0, ...clean,
      massing: `slab 0 0 20 13 0.4; box -5 -3 9 6 3 y=0.4 f=glass b=solid l=solid r=glass; post 2 4 0.4 0.4 3; post 8 4 0.4 0.4 3;
        box 3 -0.5 16 8 3.4 y=3.4 f=glass b=solid l=solid r=glass pw=3; pool 5 3 8 6 1.2 y=0.4 shape=infinity edge=front; slot -1 6.6 0.7 2 0.4 y=0.4 type=lounger; slot 0.2 6.6 0.7 2 0.4 y=0.4 type=lounger; slot 1.4 6.6 0.7 2 0.4 y=0.4 type=lounger;
        slot 11 4 4 4 7 type=tree words=palm; slot 12.5 5.5 4 4 6 type=tree words=palm` },
    view: { pos: [-7, 9.5, 15], target: [4, 2, -2], fov: 55, aspect: 1124 / 1395, sky: 'sea', sun: [30, 45], water: { kind: 'sea', y: -25 }, groundSize: 14 } },
  'p17-two-offset-frames': { name: 'Two offset frames', words: ['stacked frames', 'fins', 'infinity pool', 'deep blue sky', 'Teotimo'], photo: 17,
    knobs: { archetype: 'script', wallMat: 'render', plinth: 0.15, pool: 'none', terraceD: 2, boundary: 'none', driveway: false, gate: false, trees: 0, hedges: false, night: 0, ...clean,
      massing: `box -4 0 18 9 3.4 y=3.4 f=frame b=solid l=solid r=frame t=0.35 rec=1 rail=1 pw=4.3; glass -7 -0.6 11.6 7 3.4;
        box 6.2 0.6 17 9 3.4 f=frame t=0.35 rec=0.8 fins=12 finsu=0.52 b=solid l=solid r=solid pw=3.3;
        pool -2 22 52 26 1 shape=infinity edge=front; slot -10 6.5 0.7 1.9 0.4 y=0.15 type=lounger; slot -8.6 6.5 0.7 1.9 0.4 y=0.15 type=lounger; slot -5 5 0.5 0.5 1.8 y=0.15 type=person` },
    view: { pos: [0, 1.4, 38], target: [1, 3.2, 0], fov: 40, aspect: 1125 / 953, sky: 'deepblue', sun: [40, 50] } },
  'p18-thin-roof-pavilion-dusk': { name: 'Thin-roof pavilion at dusk', words: ['pavilion', 'thin roof', 'dusk', 'desert', 'reflecting pool'], photo: 18,
    knobs: { archetype: 'script', wallMat: 'concrete', concreteTone: '#b8b0a4', slabMat: 'concrete', plinth: 0.25, terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 0, hedges: false, night: 0.7, windowsLit: 1, panelW: 3, ...clean,
      massing: `slab 0 0.5 26 15 0.25; slab -1 0.8 15 13 0.3 y=3.3; glass -2 0.2 11 9 3.05 y=0.25; post 6.3 7 0.07 0.07 3.05 y=0.25; post -8.3 7 0.07 0.07 3.05 y=0.25; post -2 7 0.07 0.07 3.05 y=0.25;
        box 10.5 -0.5 6 10 3.6 f=glass b=solid l=solid r=solid; pool -4 12 34 3.2 0.5 shape=reflecting` },
    view: { pos: [-11, 0.9, 19], target: [0, 2.2, 0], fov: 45, aspect: 1200 / 1498, sky: 'dusk', sun: [-80, 3] } },
  'p19-bar-sunken-courts-aerial': { name: 'Bar with sunken courts', words: ['aerial', 'long bar', 'sunken courtyards', 'meadow', 'forest'], photo: 19,
    knobs: { archetype: 'script', wallMat: 'render', plinth: 0.1, terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 36, plotW: 160, plotD: 160, hedges: false, ribbonH: 2.2, frameT: 0.5, night: 0, ...clean,
      massing: `box 0 0 45 18 3.6 f=ribbon b=solid l=solid r=frame; court 4 22 18 10 3.5 pool=1; court 20 40 18 10 3.5` },
    view: { pos: [-34, 56, 74], target: [2, 0, 16], fov: 40, aspect: 736 / 981, sky: 'day', sun: [-60, 25] } },
  'p20-dune-cantilever': { name: 'Dune cantilever', words: ['beach', 'dune', 'huge overhang', 'ramp wall'], photo: 20,
    knobs: { archetype: 'script', wallMat: 'render', plinth: 0, terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 0, hedges: false, night: 0, ...clean,
      massing: `box 2 0 20 13 3.8 y=3 f=frame t=0.3 rec=5.5 b=solid l=frame r=solid; glass 0 -2.5 14 6 3; ramp -11 1 9 4 5.6; slab 2 -1 18 9 0.3` },
    view: { pos: [-3, 1.6, 22], target: [3, 4.2, 0], fov: 40, aspect: 600 / 466, sky: 'day', sun: [70, 40] } },

  // ---------- set 2: 20 more photos, built from the same recipe ----------
  'p21-mountain-bar-cantilever': { name: 'Long white bar cantilevered on a hillside', words: ['cantilever', 'long bar', 'hillside', 'mountains', 'dusk', 'lit interior'], photo: 21, set: 2,
    knobs: { archetype: 'script', wallMat: 'render', wallColour: '#e9e9e7', slope: 0.1, plinth: 0, terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 0, hedges: false, night: 0.55, windowsLit: 1, lampWarmth: 2700, ...clean,
      massing: `box 6 -1.5 22 7 3.2 mat=g:brick-long-handmade#5a3a2c f=solid b=solid l=solid r=solid int=0; box 0 0 36 8 3.7 y=3.2 f=frame t=0.5 rec=0.6 fo=0.92 b=solid l=solid r=solid pw=6;
        fins -15.6 4.1 2.6 3 9 y=3.4 mat=g:cedar-cladding fd=0.1 ft=0.05 cap=0; slab 14 5 7 3 0.15 y=0.4; steps 11 4.6 2 1.4 0.6 n=4; slot 0 14 0.5 0.9 0.7 type=dog` },
    view: { pos: [-3, 1.4, 36], target: [3, 3.6, 0], fov: 46, aspect: 1167 / 1368, sky: 'dusk', sun: [-70, 4] } },
  'p22-grey-pavilion-night': { name: 'Grey stone pavilion at night', words: ['single storey', 'frame', 'night', 'grazing light', 'pool', 'terrace'], photo: 22, set: 2,
    knobs: { archetype: 'script', wallMat: 'concrete', concreteTone: '#bdbbb6', slabMat: 'concrete', paving: '#bcbab5', poolTile: '#6fb3cf', plinth: 0.35, terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 0, hedges: false, night: 0.92, windowsLit: 1, soffitLights: true, lampWarmth: 3000, ...clean,
      massing: `box 0 0 24 10 3.7 f=frame t=0.45 rec=0.5 fo=0.94 b=solid l=solid r=solid pw=3.6; blade 2.1 4.3 7.9 0.25 3.05 y=0.45 mat=g:stone-limestone int=0;
        slab 9 7.3 16 4.2 0.4; pool 0 11.6 44 3.4 1.3 shape=rect; slot 5.4 7.6 1 1 0.6 y=0.4 type=lounge-chair; slot 7.6 7.6 1 1 0.6 y=0.4 type=lounge-chair` },
    view: { pos: [0, 1.6, 33], target: [0, 2.4, 0], fov: 42, aspect: 960 / 1109, sky: 'deepblue', sun: [0, -6] } },
  'p23-white-over-anthracite-slope': { name: 'White upper box over an anthracite garage base', words: ['two storeys', 'hillside', 'garage', 'anthracite', 'glass balustrade', 'gabion'], photo: 23, set: 2,
    knobs: { archetype: 'script', wallMat: 'render', wallColour: '#f2f2f0', slope: 0.16, plinth: 0, terraceD: 0, pool: 'none', boundary: 'none', driveway: true, gate: false, trees: 0, hedges: false, night: 0.35, windowsLit: 0.7, curtains: true, ...clean,
      massing: `box 2.6 0 15 9 3 mat=g:render-white-silicone#3a3d41 f=solid b=solid l=solid r=solid int=0; box -1.2 -0.8 15 10 3.4 y=3 f=frame t=0.45 rec=2.4 fo=0.86 b=solid l=frame r=solid rail=1 pw=1.8;
        wall 0.2 4.56 5.2 0.08 2.5 mat=g:aluminium-anodised#2c2e31; wall 6.8 4.56 1.1 0.08 2.3 mat=g:oak-smoked; wall -9 2.6 6 0.6 1.3 mat=g:stone-split-face; steps -4.8 5.6 1.4 1.6 0.5 n=3` },
    view: { pos: [9, 2.2, 25], target: [0, 3, 0], fov: 46, aspect: 1080 / 1069, sky: 'overcast', sun: [30, 25] } },
  'p24-rounded-grey-plates': { name: 'Rounded grey plates over a reflecting pool', words: ['curved', 'rounded', 'grey', 'monochrome', 'reflecting pool', 'fins'], photo: 24, set: 2,
    knobs: { archetype: 'script', wallMat: 'render', wallColour: '#c8c6c2', slabMat: 'render', paving: '#bdbbb7', poolTile: '#3d4245', plinth: 0.8, terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 0, hedges: false, night: 0.1, ...clean,
      massing: `slab -2 0 34 13 0.5 y=0 rad=1.2; glass -4 -0.5 26 8 3.2 y=0.5 pw=3; cyl -16 0 3 3 3.8 y=0.5; slab -3 0.4 33 12 0.7 y=3.7 rad=2.4;
        glass 5 -0.6 12 6.6 2.8 y=4.4; slab 5 0 17 9 0.6 y=7.2 rad=2.8 notch=2 nw=6 nx=1.5; wall 19 0 1.6 12 5 mat=wall; fins 18.1 0 11 4.6 34 rot=90 fd=0.08 ft=0.05 cap=0;
        steps 10 7.6 9 2.6 0.8 n=5; pool -2 15 46 9 0.6 shape=reflecting; slot -6 5 0.7 2 0.4 y=0.5 type=lounger; slot -4.6 5 0.7 2 0.4 y=0.5 type=lounger` },
    view: { pos: [0, 1.4, 44], target: [0, 3.6, 0], fov: 36, aspect: 720 / 887, sky: 'overcast', sun: [20, 30] } },
  'p25-white-terraces-forest': { name: 'White terraces and courts in a forest, aerial', words: ['aerial', 'white', 'terraces', 'courtyard', 'infinity pool', 'stairs', 'forest'], photo: 25, set: 2,
    knobs: { archetype: 'script', wallMat: 'render', wallColour: '#f3f3f1', slabMat: 'render', paving: '#ecebe8', poolTile: '#3fc4d6', slope: 0.08, plinth: 0, terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 0, hedges: true, night: 0, ...clean,
      massing: `slab 0 2 30 26 0.6; box -2 -8 24 10 3.4 y=0.6 f=glass b=solid l=solid r=glass pw=3; box -4 -8 20 10 3.2 y=4 f=frame t=0.6 rec=3 fo=0.7 b=solid l=solid r=frame;
        box 11 3 6 12 3.2 y=0.6 f=frame t=0.5 rec=1.5 b=solid l=glass r=solid; court 0 0 6 5 0.6; pool 0 10 18 6 1.2 y=0.6 shape=infinity edge=front;
        steps -13 4 4 10 0.6 n=8 dir=left; steps 8 -3 3 4 3.4 n=12 y=0.6 dir=back; wall -14.6 -2 0.4 16 1.1 mat=wall; wall 14.6 -6 0.4 10 1.1 mat=wall;
        slot -6 -1 3 3 2 y=4 type=shrub words=planter; slot 4 -3 2 2 7 y=0.6 type=tree; slot -2 16.5 2.2 1.6 0.4 type=outdoor-sofa; slot 2 16.5 2.2 1.6 0.4 type=outdoor-sofa` },
    view: { pos: [-16, 40, 44], target: [0, 1, 0], fov: 38, aspect: 557 / 781, sky: 'day', sun: [-40, 40] } },
  'p26-travertine-ribbon-box': { name: 'Travertine box with a deep ribbon window', words: ['travertine', 'stone cladding', 'ribbon window', 'overhang', 'terrace', 'hedges'], photo: 26, set: 2,
    knobs: { archetype: 'script', wallMat: 'stone', wallColour: '#e3ddd2', slabMat: 'render', frameColour: '#151515', paving: '#d9d7d2', poolTile: '#161b1d', plinth: 0.2, terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 0, hedges: true, night: 0, ...clean,
      massing: `box -10.6 -1 3 7 3.4 mat=g:stone-travertine f=solid b=solid l=solid r=solid int=0; box 0 -1.2 17 8 3.3 f=glass b=solid l=solid r=glass pw=3.4;
        box -0.6 0 22 9.6 3.8 y=3.3 mat=g:stone-travertine f=frame t=0.7 rec=1.6 fo=0.48 fu=0.6 b=solid l=solid r=solid pw=4.5; slab -0.6 0 24.2 9.6 0.3 y=3.3 mat=g:stone-travertine;
        slab 0 9 30 12 0.2; pool -9 18 10 5 1.2 shape=rect; slot -8 6.5 2 1 0.75 type=outdoor-dining; slot 3 8 0.8 2 0.5 type=lounger; slot 6 8 0.8 2 0.5 type=lounger; slot 9 8 0.8 2 0.5 type=lounger; slot 16 4 1.2 10 1 type=shrub-row` },
    view: { pos: [0, 1.7, 25], target: [0, 3.6, 0], fov: 56, aspect: 1200 / 952, sky: 'day', sun: [40, 50] } },
  'p27-weathering-steel-cliff': { name: 'Weathering steel box beside a concrete wedge on a rock slope', words: ['weathering steel', 'concrete', 'cantilever', 'rocky slope', 'stone base', 'dry garden'], photo: 27, set: 2,
    knobs: { archetype: 'script', wallMat: 'concrete', concreteTone: '#b9b4aa', slabMat: 'concrete', slope: 0.22, plinth: 0, terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 0, hedges: false, night: 0, age: 0.3, stains: 0.5,
      massing: `wall 0 -0.5 22 8 1.6 mat=g:stone-split-face; slab 3 0.5 16 9 0.3 y=1.6 mat=concrete; box -4.6 1.2 11 5.4 3 y=1.9 mat=g:steel-weathering f=frame t=0.22 rec=0.4 fo=0.7 b=solid l=frame r=solid;
        box 6 -0.6 9 7.4 3.6 y=1.9 f=glass b=solid l=solid r=solid pw=3; blade 10.7 -0.6 0.5 7.6 3.9 y=1.9 mat=concrete; slab 6.5 0 10.6 8.8 0.35 y=5.5 mat=concrete` },
    view: { pos: [-11, 0.4, 19], target: [1, 3.2, 0], fov: 46, aspect: 736 / 920, sky: 'day', sun: [-30, 45] } },
  'p28-stacked-plates-dusk': { name: 'Stacked white plates at dusk, aerial', words: ['stacked', 'floating plates', 'aerial', 'dusk', 'lit floors', 'green roofs'], photo: 28, set: 2,
    knobs: { archetype: 'script', wallMat: 'render', slabMat: 'render', wallColour: '#eceef0', plinth: 0, terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 0, hedges: true, night: 0.72, windowsLit: 1, soffitLights: true, ...clean,
      massing: `slab 0 4 40 10 0.6 y=0.3 rot=-6; slab -2 0 34 20 0.8 y=1.2; glass 2 -1 22 13 3 y=2 pw=3; slab 2 0 28 17 0.8 y=5 taper=2;
        glass 3 -1 16 10 3 y=5.8 pw=3; slab 3 -0.4 22 14 0.7 y=8.8 taper=2; glass 4 -1 11 7 2.8 y=9.5; slab 4 -0.6 16 10 0.6 y=12.3; blade 11 -2 4 7 3 y=5.8 mat=g:stone-basalt` },
    view: { pos: [-26, 26, 44], target: [2, 5, 0], fov: 38, aspect: 736 / 1309, sky: 'dusk', sun: [-60, 3] } },
  'p29-faceted-steel-pavilion': { name: 'Faceted stainless pavilion with a solar roof, aerial', words: ['faceted', 'stainless', 'angular roof', 'solar', 'glass base', 'clearing'], photo: 29, set: 2,
    knobs: { archetype: 'script', wallMat: 'render', wallColour: '#2a2c2e', frameColour: '#151515', trimColour: '#c9ccce', paving: '#d0cdc6', plinth: 0.15, terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 0, hedges: false, night: 0, ...clean,
      massing: `glass 0 0 22 15 2.7 y=0.15 pw=1.8; hip 0 0 23 16 3.2 y=2.85 rx0=-7 rx1=6 rz=-1 lean=0.25 mat=g:steel-stainless-brushed;
        slab -4 -1.2 9.6 9.8 0.04 y=4.25 rot=0 mat=g:glass-reeded#1b2430; box 5 1.4 4 4 2.7 y=0.15 mat=g:steel-stainless-brushed f=solid b=solid l=solid r=solid int=0;
        slab 0 0 23.4 16.4 0.15 mat=paving; slab 16 4 5 16 0.08 mat=g:gravel-pea; slot 16 8 2.2 5.6 1.8 type=vehicle words=angular-pickup,steel` },
    view: { pos: [16, 24, 30], target: [1, 1, 0], fov: 44, aspect: 1116 / 1403, sky: 'day', sun: [-40, 50] } },
  'p30-cliff-terraces-long-pool': { name: 'Cliff-top terraces with a cantilevered pool', words: ['cliff', 'terraces', 'infinity pool', 'cantilever', 'exterior stair', 'mountains'], photo: 30, set: 2,
    knobs: { archetype: 'script', wallMat: 'render', wallColour: '#e9e8e4', slabMat: 'render', poolTile: '#8fd3dc', slope: 0.32, plinth: 0, terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 0, hedges: true, night: 0, ...clean,
      massing: `box -2 -14 16 8 3.2 y=8 f=glass b=solid l=solid r=solid; slab -1 -13 22 10 0.5 y=11.2; slab 0 -8 34 9 0.5 y=7.6; glass 2 -8.4 26 6 3 y=4.6 pw=3; slab 2 -6 30 11 0.6 y=4;
        blade -14 -6 0.6 9 4 y=4; pool -2 6 26 8 1.3 y=2.4 shape=infinity edge=front; slab -2 6 28 10 0.6 y=1.8; steps 15 2 2 16 6 n=30 dir=back y=-2; wall 16.1 2 0.2 16 1 mat=wall` },
    view: { pos: [-12, 16, 44], target: [1, 4, -2], fov: 44, aspect: 720 / 885, sky: 'cloudy', sun: [-40, 30] } },
  'p31-concrete-box-curtains': { name: 'Concrete panel box cantilevered over a stair', words: ['concrete panels', 'cantilever', 'curtains', 'floating stair', 'reflecting pool', 'minimal'], photo: 31, set: 2,
    knobs: { archetype: 'script', wallMat: 'panel', concreteTone: '#d4d0c8', slabMat: 'concrete', paving: '#cfcbc4', poolTile: '#22344a', plinth: 0.2, terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 0, hedges: false, night: 0, curtains: true, panelW: 1.2, ...clean,
      massing: `blade -7 -2 2 20 9 int=0; box 0 -1 12 10 4.4 y=3.6 f=frame t=0.45 rec=1 fo=0.9 b=solid l=solid r=solid pw=3; box 1 -3 9 6 3.3 y=0.2 f=glass b=solid l=solid r=solid;
        blade 6.5 2 5 4 1.6 y=0.2; steps -4.4 4 2.6 8 3.4 n=12 dir=front y=0.2; pool 4 8 9 5 0.5 y=0.2 shape=reflecting; pool 0 13 40 4 1.2 shape=rect` },
    view: { pos: [11, 1.6, 22], target: [-1, 4.2, 0], fov: 46, aspect: 736 / 1289, sky: 'overcast', sun: [10, 40] } },
  'p32-white-overhang-blue': { name: 'White boxes under a deep roof plate, blue sky', words: ['white', 'deep overhang', 'roof plate', 'downlights', 'infinity pool', 'glass'], photo: 32, set: 2,
    knobs: { archetype: 'script', wallMat: 'render', wallColour: '#f5f5f4', slabMat: 'render', paving: '#e9e8e5', poolTile: '#2f6fc0', plinth: 0.3, terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 0, hedges: false, night: 0, soffitLights: true, ...clean,
      massing: `box -10 0 12 8 3.4 f=frame t=0.45 rec=1.2 fo=0.9 b=solid l=solid r=frame pw=3; box -4.5 -2 6 6 2.8 y=3.4 f=frame t=0.45 rec=1.2 b=solid l=solid r=solid;
        glass 8 -1 16 10 3.6 y=0 pw=4; slab 8 1 22 15 1.1 y=3.6; blade -0.6 0 1 8 3.6 int=0; pool -2 9 40 6 1.3 shape=infinity edge=front; slab 10 9 14 6 0.6 y=0.3` },
    view: { pos: [-5, 1.0, 20], target: [5, 3.8, 0], fov: 62, aspect: 1200 / 853, sky: 'blue', sun: [40, 55] } },
  'p33-zigzag-white-bars': { name: 'Three white bars zig-zagging down a forest slope, aerial', words: ['aerial', 'white bars', 'zig-zag', 'roof pool', 'forest', 'thin roofs'], photo: 33, set: 2,
    knobs: { entranceFace: 'front', archetype: 'script', wallMat: 'render', wallColour: '#f1f1ef', slabMat: 'render', paving: '#dedcd8', poolTile: '#9ad7e0', slope: 0.1, plinth: 0, terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 0, hedges: false, night: 0.2, ...clean,
      massing: `slab -12 10 30 12 0.15 y=0.3; glass -14 9 22 7 3 y=0.45 pw=3; slab -12 10 30 12 0.2 y=3.45; blade -26.8 10 0.4 12 3.3 y=0.3;
        box 4 -1 28 10 3.6 y=0.3 f=frame t=0.3 rec=0.5 b=glass l=solid r=solid int=0; pool 9 -1 12 6 1 y=3.9 shape=infinity; slab -3 -1 10 10 0.1 y=3.9;
        slab 15 -12 22 9 0.2 y=4.2; glass 15 -12 16 7 3.6 y=0.6 pw=3; blade 25.8 -12 0.4 9 3.8 y=0.6; slot 7 0 0.5 0.5 1.7 y=3.9 type=person` },
    view: { pos: [-34, 36, 40], target: [0, 1, 0], fov: 40, aspect: 1200 / 1170, sky: 'dusk', sun: [-60, 8] } },
  'p34-white-two-tier-dusk': { name: 'White two-tier frame at dusk', words: ['white', 'two storeys', 'open frame', 'glass balustrade', 'sky opening', 'dusk'], photo: 34, set: 2,
    knobs: { archetype: 'script', wallMat: 'render', wallColour: '#ecebe9', slabMat: 'render', paving: '#d6d6d4', plinth: 0.15, terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 0, hedges: false, night: 0.25, windowsLit: 0.5, ...clean,
      massing: `slab 0 3 28 18 0.15; glass 0 -0.6 18 8 3 y=0.15 pw=3; slab 0 0 24 11 0.6 y=3.15; glass -3.5 -1.2 8 6 2.8 y=3.75 pw=2.6;
        box 2.4 -0.4 21 11 3.4 y=3.75 f=frame t=0.5 rec=4 fo=0.8 b=solid l=solid r=solid int=0 rail=1; slab 8 -0.6 7 5 0.05 y=7.12 mat=g:glass-low-iron` },
    view: { pos: [0, 1.3, 30], target: [0, 3.4, 0], fov: 38, aspect: 750 / 640, sky: 'dusk', sun: [50, 4] } },
  'p35-travertine-long-roof': { name: 'Long travertine roof beside a long pool, aerial', words: ['aerial', 'travertine', 'long roof', 'long pool', 'driveway', 'olive grove', 'drystone walls'], photo: 35, set: 2,
    knobs: { archetype: 'script', wallMat: 'stone', wallColour: '#ddd6c9', slabMat: 'render', paving: '#d8d1c3', poolTile: '#1c2f36', plinth: 0, terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 0, hedges: false, night: 0, ...clean,
      massing: `slab 0 0 6.6 44 0.6 y=3.2 mat=g:stone-travertine; glass 0.4 0 4.4 42 3.2 pw=4; fins -3.1 0 42 3.2 12 rot=90 mat=g:stone-travertine fd=1.6 ft=0.25 cap=0;
        pool 9 -4 8 34 1.6 shape=rect; slab 9 -4 10 36 0.08 mat=g:stone-travertine; slab -8 2 9 46 0.06 mat=g:concrete-polished; wall 0 23.6 30 0.6 1.4 mat=g:stone-split-face; wall -14 0 0.6 46 1 mat=g:stone-split-face; wall 15 0 0.6 46 1 mat=g:stone-split-face;
        slot -8 3 2 4.8 1.4 type=vehicle words=saloon,black` },
    view: { pos: [-4, 46, 40], target: [0, 0, -2], fov: 40, aspect: 736 / 869, sky: 'day', sun: [-50, 30] } },
  'p36-black-folded-roof': { name: 'Black folded roof with a timber deck, aerial', words: ['black', 'folded roof', 'faceted', 'white trim', 'timber deck', 'glass'], photo: 36, set: 2,
    knobs: { archetype: 'script', wallMat: 'render', wallColour: '#1d1e20', trimColour: '#efefef', frameColour: '#111111', deck: true, plinth: 0.2, terraceD: 0, pool: 'none', boundary: 'none', driveway: true, gate: false, trees: 0, hedges: false, night: 0, ...clean,
      massing: `box -5 -2 14 12 3.2 mat=g:render-white-silicone#1d1e20 f=solid b=solid l=solid r=solid int=0; glass 5 0 8 9 3.2 pw=1.6;
        hip -2 -2 22 16 3.4 y=3.2 rx0=-6 rx1=4 rz=-2 mat=g:steel-blackened; hip 9 4 9 8 2.4 y=3.2 rx0=-1 rx1=1 rz=0 mat=g:steel-blackened;
        slab 9 7.5 9 6 0.12 y=0.5 mat=g:teak-decking; slot -9 7 3 3 4 type=tree` },
    view: { pos: [12, 14, 22], target: [1, 2, 0], fov: 52, aspect: 704 / 967, sky: 'overcast', sun: [20, 40] } },
  'p37-perforated-concrete-tower': { name: 'Pitted concrete tower with loggias', words: ['concrete', 'pitted', 'tower', 'loggia', 'downlights', 'dusk', 'pool'], photo: 37, set: 2,
    knobs: { archetype: 'script', wallMat: 'concrete', concreteTone: '#a9a6a0', slabMat: 'concrete', paving: '#9c9a95', poolTile: '#0e2b48', plinth: 0.2, terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 0, hedges: false, night: 0.45, windowsLit: 0.9, soffitLights: true, age: 0.45, stains: 0.6,
      massing: `box 0 -1 8 8 5.4 y=6.6 f=punched pc=1 pc0=0 b=solid l=solid r=solid; box -4.8 0 3 9 6.6 f=frame t=0.4 rec=0.3 fo=0.8 b=solid l=solid r=solid;
        box 0.8 0 9.4 9.6 3.4 y=3.2 f=frame t=0.35 rec=2 fo=0.95 b=solid l=solid r=frame int=0; box 0.8 0.4 9.4 9 3.2 f=frame t=0.4 rec=2.4 fo=0.95 b=solid l=solid r=solid;
        wall -2.4 4.6 1.4 0.1 2.6 mat=g:timber-charred; slab 1 6 9 4 0.25 y=0.2; pool 0 12 12 5 1.4 shape=rect` },
    view: { pos: [0, 1.6, 21], target: [0, 5.6, 0], fov: 52, aspect: 512 / 768, sky: 'dusk', sun: [-30, 5] } },
  'p38-frame-battens-suburban': { name: 'White frame with timber battens over a garage', words: ['suburban', 'white frame', 'timber battens', 'garage', 'glass balustrade', 'concrete panels'], photo: 38, set: 2,
    knobs: { archetype: 'script', wallMat: 'render', wallColour: '#f3f3f1', concreteTone: '#c9c7c2', plinth: 0.1, terraceD: 0, pool: 'none', boundary: 'none', driveway: true, gate: false, trees: 0, hedges: false, night: 0.1, ...clean,
      massing: `box -7.6 0 3 9 6.8 mat=panel f=solid b=solid l=solid r=solid int=0; box 0.6 0 13.4 9 3.2 mat=g:render-white-silicone#1c1d1f f=solid b=solid l=solid r=solid int=0;
        box 1 0.4 14.6 9.8 3.4 y=3.2 f=frame t=0.45 rec=1.4 fo=0.9 b=solid l=solid r=solid rail=1 pw=2; fins -2.5 4.25 7 3 34 y=3.4 mat=g:cedar-cladding fd=0.06 ft=0.045 cap=0;
        fins -5.6 4.55 1 6.6 6 mat=g:cedar-cladding fd=0.06 ft=0.045 cap=0; wall -0.6 4.56 6.4 0.06 2.6 mat=g:aluminium-anodised#151617; slab -0.6 9 7 9 0.08 mat=g:concrete-polished;
        wall -6.6 9.5 2.6 0.4 1 mat=wall; wall 6.4 9.5 2.6 0.4 1 mat=wall` },
    view: { pos: [0, 1.6, 24], target: [0, 3.4, 0], fov: 44, aspect: 1074 / 790, sky: 'overcast', sun: [20, 30] } },
  'p39-concrete-cube-prairie': { name: 'Concrete cube with two framed windows on the prairie', words: ['concrete', 'cube', 'two windows', 'prairie', 'dusk', 'minimal'], photo: 39, set: 2,
    knobs: { archetype: 'script', wallMat: 'concrete', concreteTone: '#a9adb1', slabMat: 'concrete', frameColour: '#101010', paving: '#9fa2a5', plinth: 0.15, terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 0, hedges: false, night: 0.25, windowsLit: 0.4, curtains: true, age: 0.25, stains: 0.5,
      massing: `box 0 0 13 7.5 4.2 f=frame t=0.4 rec=0.5 fo=0.9 b=solid l=solid r=solid pw=1.2; blade 1.6 3.4 0.7 0.5 3.6 y=0.15 int=0; slab 2 2.5 18 13 0.15` },
    view: { pos: [19, 1.4, 25], target: [0, 2.6, 0], fov: 38, aspect: 736 / 1309, sky: 'dusk', sun: [70, 2] } },
  'p40-board-concrete-stone-base': { name: 'Board-marked concrete bar on a stone base', words: ['board-marked concrete', 'stone base', 'hillside', 'ribbon glazing', 'deep frame'], photo: 40, set: 2,
    knobs: { archetype: 'script', wallMat: 'concrete', concreteTone: '#b6b3ab', slabMat: 'concrete', frameColour: '#151515', slope: 0.18, plinth: 0, terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 0, hedges: false, night: 0.2, curtains: true, age: 0.3, stains: 0.5,
      massing: `wall 1 0 19 7 1.5 mat=g:stone-split-face; box 0 0 20 8 3.4 y=1.5 f=frame t=0.4 rec=1.6 fo=0.92 b=solid l=frame r=solid pw=1.8; blade 10.4 -1 1.2 8 4.4 y=1.2 int=0;
        slot -6 6 2 2 14 type=tree words=araucaria` },
    view: { pos: [-9, 0.6, 17], target: [2, 3.6, 0], fov: 50, aspect: 750 / 1000, sky: 'dusk', sun: [-40, 6] } },
  // ----- set 3: from the entrance references -----
  'p41-concrete-cube-gold-reveals': { name: 'Concrete cube with gold-lined deep openings', words: ['concrete cube', 'deep openings', 'gilded reveals', 'monolithic', 'civic'], photo: null, set: 3,
    knobs: { archetype: 'script', wallMat: 'concrete', concreteTone: '#b9b6ae', slabMat: 'concrete', frameColour: '#1a1a1a', plinth: 0.15, terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 0, hedges: false, night: 0, interiorStyle: 'modern-luxury', ...clean,
      massing: `box 0 0 18 13 7.4 st=2 f=frame t=0.5 rec=1.8 fo=0.5 fu=0.7 b=solid l=solid r=frame pw=4.2 lin=g:brass-aged; box -11 0.5 5 10 4 mat=g:concrete-fair-faced f=solid b=solid l=solid r=solid int=0; slot 13 6 2 2 9 type=tree words=plane` },
    view: { pos: [-14, 1.7, 26], target: [0, 3.8, 0], fov: 45, aspect: 1, sky: 'overcast', sun: [30, 40] } },
  'p42-floating-planes-pavilion': { name: 'White pavilion under floating roof planes', words: ['floating roof', 'pavilion', 'green wall', 'fire and water', 'white marble'], photo: null, set: 3,
    knobs: { archetype: 'script', wallMat: 'render', wallColour: '#f1efea', slabMat: 'render', frameColour: '#151515', paving: '#d8d6d0', poolTile: '#1d2a2e', plinth: 0.3, terraceD: 4, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 2, hedges: false, night: 0.5, interiorStyle: 'modern-luxury', ...clean,
      massing: `box -6 0 12 9 3.6 f=glass b=solid l=solid r=glass pw=2.6; box 8 -0.5 9 8 3.6 f=solid b=solid l=glass r=solid; slab -5.5 0.6 18 13 0.25 y=3.6; slab 9 0.2 12 11 0.25 y=3.6;
        wall -16 4 6 0.3 2.2 mat=g:marble-calacatta; pool 0 14 14 4 0.8 shape=rect` },
    view: { pos: [2, 1.6, 28], target: [0, 2, 0], fov: 42, aspect: 1, sky: 'dusk', sun: [-30, 6] } },
  'p43-long-white-frame-lit': { name: 'Long white frame with a lit soffit', words: ['white frame', 'lit soffit', 'long bar', 'lawn', 'evening'], photo: null, set: 3,
    knobs: { archetype: 'script', wallMat: 'render', wallColour: '#f2f1ee', slabMat: 'render', frameColour: '#111111', plinth: 0.45, terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 0, hedges: false, night: 0.8, soffitLights: true, interiorStyle: 'minimal', ...clean,
      massing: `box 0 0 30 11 7 st=2 f=frame t=0.45 rec=3.2 fo=0.7 fu=0.6 b=solid l=frame r=frame pw=2.4` },
    view: { pos: [20, 1.6, 22], target: [0, 3, 0], fov: 45, aspect: 1.4, sky: 'blue', sun: [40, 4] } },
  'p44-concrete-box-oak-soffit': { name: 'Board-marked concrete box with an oak soffit', words: ['board-marked concrete', 'oak soffit', 'canopy', 'winter', 'mountain'], photo: null, set: 3,
    knobs: { archetype: 'script', wallMat: 'concrete', concreteTone: '#c3c2bd', slabMat: 'concrete', frameColour: '#1a1a1a', plinth: 0.2, terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 2, hedges: false, night: 0.4, interiorStyle: 'modern-luxury', punchW: 1.1, punchH: 2.4, ...clean,
      massing: `box -3 0 14 10 6.6 st=2 f=punched b=solid l=solid r=solid pc=2; box 7 0.5 8 9 3.4 f=punched b=solid l=solid r=solid pc=2; slab -2 1.6 16 13 0.4 y=6.6 mat=g:oak-white-rift` },
    view: { pos: [-4, 1.6, 26], target: [0, 3.4, 0], fov: 42, aspect: 0.6, sky: 'cloudy', sun: [20, 12] } },
  'p45-stacked-travertine-canopy': { name: 'Stacked travertine boxes with a timber canopy', words: ['travertine', 'stacked boxes', 'timber canopy', 'planters', 'olive'], photo: null, set: 3,
    knobs: { archetype: 'script', wallMat: 'stone', wallColour: '#e4ddd0', slabMat: 'render', frameColour: '#1b1b1b', plinth: 0.6, terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 1, hedges: true, night: 0, interiorStyle: 'modern-luxury', punchW: 1.8, punchH: 2.2, ...clean,
      massing: `box 0 0 16 11 3.6 mat=g:stone-travertine f=punched b=solid l=solid r=solid pc=2; box -2.5 -1 11 9 3.4 y=3.6 mat=g:stone-travertine f=punched b=solid l=solid r=solid pc=1; box 9 1.5 4 7 6 mat=g:stone-travertine f=solid b=solid l=solid r=solid int=0; slab 1 2.5 6 6 0.3 y=3.3 mat=g:oak-white-rift` },
    view: { pos: [3, 1.6, 22], target: [1, 3.8, 0], fov: 45, aspect: 0.6, sky: 'day', sun: [35, 45] } },
  'p46-limestone-portal-villa': { name: 'Limestone portal villa on a podium', words: ['limestone', 'portal', 'podium', 'wide steps', 'symmetry'], photo: null, set: 3,
    knobs: { archetype: 'script', wallMat: 'stone', wallColour: '#e8e2d6', slabMat: 'render', frameColour: '#151515', paving: '#e3ded3', plinth: 0.9, terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 2, hedges: true, night: 0.3, interiorStyle: 'modern-luxury', entrance: 'monolith', punchW: 1.0, punchH: 2.2, ...clean,
      massing: `box 0 0 14 12 6.8 st=2 mat=g:stone-limestone f=solid b=solid l=solid r=solid; box -13 0.5 12 10 4 mat=g:stone-limestone f=punched b=solid l=solid r=solid pc=2; box 13 0.5 12 10 4 mat=g:stone-limestone f=punched b=solid l=solid r=solid pc=2` },
    view: { pos: [0, 1.6, -30], target: [0, 3.6, 0], fov: 45, aspect: 1, sky: 'overcast', sun: [20, 30] } },
  'p47-white-stepped-cubes': { name: 'Cluster of white stepped cubes', words: ['white cubes', 'stepped', 'Mediterranean', 'deep reveals', 'courtyard'], photo: null, set: 3,
    knobs: { archetype: 'script', wallMat: 'render', wallColour: '#f4f3ef', slabMat: 'render', frameColour: '#2a2a2a', plinth: 0.2, terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, trees: 3, hedges: false, night: 0, interiorStyle: 'minimal', punchW: 0.7, punchH: 2.4, ...clean,
      massing: `box 0 0 9 9 7.6 st=2 f=punched b=solid l=solid r=solid pc=1; box -8 1 7 8 4 f=punched b=solid l=solid r=solid pc=1; box 7.5 -1 6 7 5.6 f=solid b=solid l=punched r=solid pc=1; box -14 2 5 6 2.8 f=solid b=solid l=solid r=solid int=0` },
    view: { pos: [-8, 1.6, 24], target: [0, 3.6, 0], fov: 45, aspect: 1, sky: 'day', sun: [50, 40] } },
  'p48-carport-slat-screen': { name: 'White house with a carport plane and slat screen', words: ['carport', 'slatted screen', 'white render', 'car court'], photo: null, set: 3,
    knobs: { archetype: 'script', wallMat: 'render', wallColour: '#f1f0ec', slabMat: 'render', frameColour: '#1a1a1a', paving: '#dcd9d2', plinth: 0.1, terraceD: 0, pool: 'none', boundary: 'none', driveway: true, gate: false, trees: 2, hedges: true, night: 0, interiorStyle: 'minimal', ...clean,
      massing: `box 2 0 16 10 6.6 st=2 f=punched b=solid l=solid r=solid pc=2; slab -6 -1 14 9 0.3 y=3.2; box -12.5 -1 0.6 9 3.2 f=solid b=solid l=solid r=solid int=0; fins -3 -5.6 8 3.2 36 mat=g:oak-white-rift` },
    view: { pos: [-4, 1.5, -24], target: [-2, 2.6, 0], fov: 42, aspect: 0.8, sky: 'day', sun: [-30, 40] } },
  // ----- buildings (phase 2): one preset per typology -----
  'b01-detached-house': { name: 'Detached family house', words: ['detached house', 'gable roof', 'brick'], photo: null, set: 'buildings',
    knobs: { typology: 'detached', wallMat: 'brick', roofColour: '#5a4a42', night: 0, ...clean },
    view: { pos: [18, 1.7, -42], target: [0, 6, 0], fov: 45, aspect: 1.4, sky: 'day', sun: [35, 40] } },
  'b02-semi-pair': { name: 'Semi-detached house (one half)', words: ['semi-detached', 'hip roof'], photo: null, set: 'buildings',
    knobs: { typology: 'semi', plot: { w: 9, d: 32, party: ['right'] }, wallMat: 'render', wallColour: '#efe9df', night: 0, ...clean },
    view: { pos: [18, 1.7, -42], target: [0, 6, 0], fov: 45, aspect: 1.4, sky: 'day', sun: [35, 40] } },
  'b03-terraced-row-house': { name: 'Terraced house', words: ['terraced house', 'row house', 'party walls'], photo: null, set: 'buildings',
    knobs: { typology: 'terraced', plot: { w: 6, d: 30, party: ['left', 'right'] }, wallMat: 'brick', night: 0, ...clean },
    view: { pos: [18, 1.7, -42], target: [0, 6, 0], fov: 45, aspect: 1.4, sky: 'day', sun: [35, 40] } },
  'b04-townhouse': { name: 'Townhouse', words: ['townhouse', 'three storeys'], photo: null, set: 'buildings',
    knobs: { typology: 'townhouse', plot: { w: 7.5, d: 32, party: ['left', 'right'] }, wallMat: 'stone', wallColour: '#e6dfd2', night: 0, ...clean },
    view: { pos: [18, 1.7, -42], target: [0, 6, 0], fov: 45, aspect: 1.4, sky: 'day', sun: [35, 40] } },
  'b05-bungalow': { name: 'Bungalow', words: ['bungalow', 'single storey', 'hip roof'], photo: null, set: 'buildings',
    knobs: { typology: 'bungalow', wallMat: 'render', wallColour: '#f2ede4', night: 0, ...clean },
    view: { pos: [18, 1.7, -42], target: [0, 6, 0], fov: 45, aspect: 1.4, sky: 'day', sun: [35, 40] } },
  'b06-cottage': { name: 'Cottage', words: ['cottage', 'steep gable', 'stone'], photo: null, set: 'buildings',
    knobs: { typology: 'cottage', wallMat: 'stone', wallColour: '#cfc5b4', roofColour: '#4b4d50', night: 0, ...clean },
    view: { pos: [18, 1.7, -42], target: [0, 6, 0], fov: 45, aspect: 1.4, sky: 'day', sun: [35, 40] } },
  'b07-farmhouse': { name: 'Farmhouse', words: ['farmhouse', 'long gable', 'wing'], photo: null, set: 'buildings',
    knobs: { typology: 'farmhouse', wallMat: 'render', wallColour: '#ece3d3', night: 0, ...clean },
    view: { pos: [18, 1.7, -42], target: [0, 6, 0], fov: 45, aspect: 1.4, sky: 'day', sun: [35, 40] } },
  'b08-block-low': { name: 'Low-rise apartment block', words: ['apartment block', 'low-rise', 'balconies'], photo: null, set: 'buildings',
    knobs: { typology: 'block-low', wallMat: 'brick', flatsPerFloor: 2, night: 0, ...clean },
    view: { pos: [18, 1.7, -42], target: [0, 6, 0], fov: 45, aspect: 1.4, sky: 'day', sun: [35, 40] } },
  'b09-block-mid': { name: 'Mid-rise apartment block', words: ['mid-rise', 'flats', 'four per floor'], photo: null, set: 'buildings',
    knobs: { typology: 'block-mid', wallMat: 'render', wallColour: '#ece8e0', flatsPerFloor: 4, night: 0, ...clean },
    view: { pos: [18, 1.7, -42], target: [0, 6, 0], fov: 45, aspect: 1.4, sky: 'day', sun: [35, 40] } },
  'b10-tower': { name: 'Residential tower', words: ['tower', 'point block', 'penthouse'], photo: null, set: 'buildings',
    knobs: { typology: 'tower', wallMat: 'concrete', concreteTone: '#c2bfb8', flatsPerFloor: 4, night: 0, ...clean },
    view: { pos: [18, 1.7, -42], target: [0, 6, 0], fov: 45, aspect: 1.4, sky: 'day', sun: [35, 40] } },
  'b11-office': { name: 'Office building', words: ['office building', 'floor plates', 'two tenants'], photo: null, set: 'buildings',
    knobs: { typology: 'office', tenantsPerFloor: 2, frameColour: '#1b1d1f', night: 0, ...clean },
    view: { pos: [18, 1.7, -42], target: [0, 6, 0], fov: 45, aspect: 1.4, sky: 'day', sun: [35, 40] } },
  'b12-office-tower': { name: 'Office tower', words: ['office tower', 'multi-tenant'], photo: null, set: 'buildings',
    knobs: { typology: 'office-tower', tenantsPerFloor: 3, frameColour: '#1b1d1f', night: 0, ...clean },
    view: { pos: [18, 1.7, -42], target: [0, 6, 0], fov: 45, aspect: 1.4, sky: 'day', sun: [35, 40] } },
  'b13-mixed-use': { name: 'Mixed use: shops with flats above', words: ['mixed use', 'shops', 'flats above', 'awnings'], photo: null, set: 'buildings',
    knobs: { typology: 'mixed', wallMat: 'brick', night: 0, ...clean },
    view: { pos: [18, 1.7, -42], target: [0, 6, 0], fov: 45, aspect: 1.4, sky: 'day', sun: [35, 40] } },
  'b14-mixed-office': { name: 'Mixed use: shops with offices above', words: ['shops', 'offices above'], photo: null, set: 'buildings',
    knobs: { typology: 'mixed-office', tenantsPerFloor: 1, night: 0, ...clean },
    view: { pos: [18, 1.7, -42], target: [0, 6, 0], fov: 45, aspect: 1.4, sky: 'day', sun: [35, 40] } },
  'b15-corridor-block': { name: 'Corridor block: flats both sides of a central corridor', words: ['corridor block', 'double-loaded', 'flats', 'balconies'], photo: null, set: 'buildings',
    knobs: { typology: 'corridor-block', wallMat: 'brick', night: 0, ...clean },
    view: { pos: [18, 1.7, -42], target: [0, 6, 0], fov: 45, aspect: 1.4, sky: 'day', sun: [35, 40] } },
  'b16-gallery-block': { name: 'Deck-access block: flats off open galleries', words: ['deck access', 'gallery access', 'walkways', 'flats'], photo: null, set: 'buildings',
    knobs: { typology: 'gallery-block', wallMat: 'render', wallColour: '#ece6dc', night: 0, ...clean },
    view: { pos: [18, 1.7, -42], target: [0, 6, 0], fov: 45, aspect: 1.4, sky: 'day', sun: [35, 40] } },
  'b18-maisonette-deck': { name: 'Deck-access maisonettes: two-storey homes off every other deck', words: ['maisonettes', 'duplex', 'deck access', 'walkways'], photo: null, set: 'buildings',
    knobs: { typology: 'gallery-block', maisonettes: true, storeys: 5, wallMat: 'brick', flatMin: 120, night: 0, ...clean },
    view: { pos: [18, 1.7, -42], target: [0, 6, 0], fov: 45, aspect: 1.4, sky: 'day', sun: [35, 40] } },
  'b19-l-block': { name: 'L-plan block: a street bar and a corridor wing turning back at the knuckle', words: ['L-plan', 'L-shaped', 'wing', 'courtyard', 'flats'], photo: null, set: 'buildings',
    knobs: { typology: 'l-block', wallMat: 'brick', storeys: 6, balconyType: 'projecting', night: 0, ...clean },
    view: { pos: [-30, 1.7, -48], target: [6, 7, 0], fov: 45, aspect: 1.4, sky: 'day', sun: [35, 40] } },
  'b20-l-block-left': { name: 'L-plan block, wing on the left, framed balconies, render', words: ['L-plan', 'L-shaped', 'wing'], photo: null, set: 'buildings',
    knobs: { typology: 'l-block', wingSide: 'left', wingFlats: 6, wallMat: 'render', wallColour: '#e9e2d6', storeys: 5, balconyType: 'framed', night: 0, ...clean },
    view: { pos: [32, 1.7, -48], target: [-6, 7, 0], fov: 45, aspect: 1.4, sky: 'day', sun: [35, 40] } },
  'b17-corner-block': { name: 'Corner block: shops and flats wrapping a street corner', words: ['corner building', 'street corner', 'shops', 'flats', 'crown'], photo: null, set: 'buildings',
    knobs: { typology: 'corner-mixed', wallMat: 'stone', plot: { w: 46, d: 40, corner: 'right', setback: 0 }, balconyType: 'framed', night: 0, ...clean },
    view: { pos: [34, 1.7, -40], target: [0, 8, 0], fov: 45, aspect: 1.4, sky: 'day', sun: [35, 40] } },

};
Object.assign(PRESETS, SET4); // set 4: civic and commercial buildings from photos
// resolve presets that are views of another (16 = 7 in clay)
for (const p of Object.values(PRESETS)) if (p.base) p.knobs = { ...PRESETS[p.base].knobs, ...p.knobs };

// Style families: knob ranges ([min,max] numbers), choices (arrays), fixed values; colours as lists to pick from, then shaded.
export const STYLES = {
  'white-frame': { words: ['white', 'minimal', 'picture frames', 'pool'], from: [1, 4, 6, 9, 10, 12, 17, 19, 20],
    knobs: { archetype: ['cantilever', 'cantilever', 'sandwich', 'frames'], width: [14, 26], depth: [8, 12], storeys: [1, 2], storeyH: [3.2, 3.6], upperW: [0.8, 1.5], upperShift: [-6, 6], upperPush: [-1, 3], upperType: ['frame', 'frame', 'box'], frontType: ['glass', 'frame', 'glass'], sideType: ['solid'], backType: ['solid', 'punched', 'ribbon'],
      frameT: [0.3, 0.5], recess: [0.8, 1.8], slabT: [0.3, 0.45], wallMat: 'render', wallColour: ['#f2f1ec', '#efede6', '#f4f3ef'], frameColour: ['#2a2b2d', '#e9e9e7'], pool: ['rect', 'infinity', 'rect'], poolW: [8, 16], poolD: [3.5, 6], poolZ: [3, 7], terraceD: [4, 8], boundary: ['hedge', 'wall'], trees: [3, 8], fins: [0, 0, 8, 12], count: [2, 3],
      age: [0.05, 0.3], stains: [0.2, 0.6], chips: [0, 0.15], moss: [0, 0.2], grime: [0.1, 0.4], windowKind: 'frameless', railing: 'glass', posts: [0, 0, 3] } },
  'white-slab': { words: ['floating slabs', 'overhangs', 'glass box'], from: [13],
    knobs: { archetype: 'sandwich', width: [12, 22], depth: [8, 12], storeys: [1, 2], storeyH: [3.2, 3.6], overhang: [2.5, 6], taper: [0, 4], setback: [0, 1], slabT: [0.4, 0.7], upperType: 'none', wallMat: 'render', pool: ['lap', 'rect'], poolW: [10, 18], poolD: [2.5, 4], poolX: [-14, 14], terraceD: [3, 6], plinth: [0.3, 0.8], age: [0.05, 0.25], boundary: 'hedge', trees: [2, 6] } },
  'white-curved': { words: ['curved', 'rounded corners', 'streamline'], from: [7, 16],
    knobs: { archetype: 'curved', width: [14, 22], depth: [11, 16], storeys: 2, cornerR: [1, 2.2], notch: [0, 4.5], upperW: [0.7, 1], upperD: [0.65, 0.85], upperShift: [-3, 3], wallMat: 'render', pool: 'rounded', poolW: [10, 18], poolD: [4, 7], poolZ: [6, 10], terraceD: [3, 6], age: [0.05, 0.2], boundary: 'hedge', trees: [4, 10] } },
  'white-brick': { words: ['white brick', 'two storeys', 'dark frames'], from: [2],
    knobs: { archetype: 'cantilever', width: [16, 24], depth: [10, 14], storeys: 2, upperW: [0.9, 1.1], upperD: [1.05, 1.3], upperPush: [1.5, 3.5], upperType: 'frame', upperFront: 'frame', frontType: 'glass', sideType: ['solid', 'punched'], wallMat: 'brick', wallColour: ['#ecebe7', '#e8e6e0', '#f0eee8'], frameColour: ['#1c1c1e', '#262626'], pool: ['infinity', 'lap'], poolW: [14, 26], poolD: [3, 4], poolZ: [8, 12], terraceD: [8, 12], age: [0.1, 0.35], boundary: 'hedge', trees: [2, 6] } },
  'concrete-brutalist': { words: ['concrete', 'board-marked', 'deep openings', 'brutalist'], from: [3, 5, 14],
    knobs: { archetype: ['cantilever', 'cubes', 'cantilever'], width: [10, 18], depth: [7, 10], storeys: [2, 2], upperW: [0.5, 0.8], upperShift: [-4, 4], upperType: ['box', 'frame'], frontType: ['glass', 'frame', 'punched'], sideType: ['solid', 'punched'], wallMat: 'concrete', slabMat: 'concrete', concreteTone: ['#b9b4aa', '#c4bcae', '#adaba6', '#b4b4b2'], count: [2, 3], punchW: [0.5, 1.0], punchH: [0.5, 1.2], pool: ['rect', 'none'], poolTile: ['#173450', '#1a2426'], age: [0.2, 0.5], stains: [0.4, 0.8], moss: [0.1, 0.4], boundary: ['wall', 'none'], trees: [1, 5] } },
  'concrete-panel': { words: ['concrete panels', 'tie holes', 'Ando'], from: [8],
    knobs: { archetype: ['cantilever', 'bars'], width: [12, 22], depth: [7, 10], storeys: 2, upperW: [0.6, 1.2], upperPush: [2, 6], upperType: 'frame', wallMat: 'panel', slabMat: 'panel', concreteTone: ['#c7cbd0', '#c2c2c0'], pool: ['none', 'rect'], age: [0.1, 0.3], boundary: 'wall', trees: [1, 4] } },
  'concrete-warm': { words: ['warm concrete', 'sea', 'desert', 'black frames'], from: [15, 18],
    knobs: { archetype: ['cantilever', 'pavilion', 'sandwich'], width: [12, 20], depth: [8, 12], storeys: [1, 2], posts: [0, 3], overhang: [1, 4], upperType: ['glass', 'box'], frontType: 'glass', wallMat: 'concrete', slabMat: 'concrete', concreteTone: ['#cfc3b0', '#bdb2a3', '#c8bba6'], frameColour: '#151515', pool: ['infinity', 'reflecting'], poolTile: '#1c3f6e', age: [0.1, 0.3], boundary: 'none', trees: [1, 4] } },
  'white-monolith': { words: ['monolith', 'tower', 'sculptural'], from: [11],
    knobs: { archetype: 'tower', width: [10, 16], depth: [9, 13], storeyH: [3.6, 4.2], towerH: [18, 34], wallMat: 'render', pool: 'none', terraceD: 0, age: [0.05, 0.2], boundary: 'none', trees: [0, 3], programme: 'office' } },
  // it grows from 11's monolith and the glass grammar of 13 and 15
  'office-glass': { words: ['office', 'curtain wall', 'glass', 'workplace'], from: [],
    knobs: { archetype: 'office', programme: 'office', width: [20, 36], depth: [14, 20], storeys: [3, 7], storeyH: [3.6, 4.0], frontType: 'glass', sideType: ['glass', 'ribbon'], panelW: [1.5, 1.8], wallMat: ['render', 'panel'], pool: 'none', terraceD: [0, 4], boundary: 'none', trees: [2, 6], driveway: false, age: [0.05, 0.2] } },
  'office-stone': { words: ['office', 'punched windows', 'stone'], from: [],
    knobs: { archetype: 'office', programme: 'office', width: [18, 30], depth: [14, 18], storeys: [3, 6], storeyH: [3.6, 4.0], frontType: 'bays', sideType: 'bays', bayW: [1.5, 1.8], winW: [0.55, 0.7], winH: [1.8, 2.4], sill: [0.6, 0.8], windowKind: 'fixed', wallMat: ['stone', 'concrete'], pool: 'none', boundary: 'none', trees: [2, 6], driveway: false, age: [0.1, 0.35] } },
  // built by the same rules, no photo preset
  'med-villa': { words: ['Mediterranean', 'white render', 'shutters', 'terracotta'], from: [],
    knobs: { archetype: 'block', width: [12, 18], depth: [9, 12], storeys: [2, 2], frontType: 'bays', backType: 'bays', sideType: 'bays', bayW: [2.4, 3.2], winW: [0.4, 0.5], winH: [1.4, 1.8], windowKind: ['casement', 'french', 'arched'], shutters: true, shutterColour: ['#5f7a6a', '#3f6b8f', '#7c8c5a'], roofType: ['hip', 'gable'], pitch: [18, 26], roofMat: 'tile', roofColour: ['#a85a3c', '#b8673f'], wallMat: 'render', wallColour: ['#f2ece0', '#efe3cf', '#f4efe6'], sills: true, pool: 'rect', terraceD: [4, 7], pergola: true, boundary: 'wall', age: [0.25, 0.6], chips: [0.2, 0.5] } },
  'english-cottage': { words: ['cottage', 'brick', 'sash windows', 'slate'], from: [],
    knobs: { archetype: 'block', width: [8, 12], depth: [6, 8], storeys: [1, 2], storeyH: [2.7, 3], frontType: 'bays', backType: 'bays', sideType: 'solid', bayW: [2, 2.6], winW: [0.45, 0.55], winH: [1.2, 1.5], windowKind: 'sash', roofType: ['gable', 'gable', 'hip'], pitch: [38, 50], roofMat: 'slate', roofColour: ['#4a4f56', '#585c60'], wallMat: ['brick', 'stone'], wallColour: ['#a8634a', '#b5714f', '#c9b79a'], chimneys: [1, 2], lintels: true, sills: true, pool: 'none', terraceD: [2, 3], boundary: 'hedge', age: [0.35, 0.8], moss: [0.3, 0.7] } },
  'farmhouse': { words: ['farmhouse', 'stone', 'tiled roof'], from: [],
    knobs: { archetype: 'block', width: [12, 18], depth: [7, 9], storeys: 2, storeyH: [2.8, 3.1], wing: ['none', 'right', 'back'], frontType: 'bays', backType: 'punched', windowKind: 'casement', shutters: [true, false], roofType: ['gable', 'mono'], pitch: [25, 35], roofMat: 'tile', wallMat: 'stone', wallColour: ['#c9b79a', '#bfae90'], chimneys: [1, 2], pool: 'none', boundary: 'fence', age: [0.4, 0.8], moss: [0.2, 0.5] } },
  'town-house': { words: ['town house', 'stucco', 'cornice', 'mansard'], from: [],
    knobs: { archetype: 'block', width: [7, 10], depth: [10, 14], storeys: [3, 5], storeyH: [3.0, 3.4], frontType: 'bays', backType: 'bays', sideType: 'solid', bayW: [2.2, 2.6], windowKind: ['sash', 'french', 'casement'], railing: 'bars', cornice: true, stringCourse: true, quoins: [true, false], roofType: ['mansard', 'parapet'], parapetH: [0.6, 1], roofMat: ['slate', 'metal'], wallMat: ['render', 'stone'], wallColour: ['#e9e1d3', '#efe7da', '#d8cdb8'], pool: 'none', terraceD: 0, boundary: 'fence', plotW: [10, 14], plotD: [24, 32], age: [0.3, 0.6] } },
};
// shade a hex colour a little (neighbours differ in colour shade, not colour)
function shade(hex, R, amt) { const n = parseInt(hex.slice(1), 16); let r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255; const f = 1 + (R.f() * 2 - 1) * amt; r = clamp(Math.round(r * f), 0, 255); g = clamp(Math.round(g * f), 0, 255); b = clamp(Math.round(b * f), 0, 255); return '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0'); }
export function sampleStyle(name, seed, pinned = {}) {
  const S = STYLES[name]; if (!S) return {};
  const R = stream(hash('style', name, seed)), out = {};
  for (const [key, spec] of Object.entries(S.knobs)) {
    if (key in pinned) continue;
    const sc = schema[key], r = R.named(key);
    let v;
    if (Array.isArray(spec) && spec.length === 2 && typeof spec[0] === 'number' && typeof spec[1] === 'number') { v = r.range(spec[0], spec[1]); if (sc?.type === 'integer') v = Math.round(v); else if (sc?.step) v = Math.round(v / sc.step) * sc.step; }
    else if (Array.isArray(spec)) v = r.pick(spec);
    else v = spec;
    if (sc?.type === 'color' && typeof v === 'string') v = shade(v, r, 0.035);
    out[key] = v;
  }
  if (!('lampWarmth' in pinned)) out.lampWarmth = Math.round(R.named('lw').range(2400, 3200) / 50) * 50;
  out.massing = '';
  return out;
}
export const STYLE_NAMES = Object.keys(STYLES);
