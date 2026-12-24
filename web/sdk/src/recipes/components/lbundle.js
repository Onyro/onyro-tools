// THE RADIAL L-SYSTEM BUNDLE. Pure JS, no three.js. A general op: 1. ONE FLAT L-SYSTEM (flatLSystem): a very long first segment (the trunk line, many points along it), then at its top a fan of dendritic branches, many levels deep, every branch splitting in two (sometimes three), each child shorter, turned apart, curling a little as it goes; a little out of its plane (flat 0 = a true plane). 2. BENT AT THE FIRST JOINT: the fan turned about the trunk line's top by `bend`, so it tilts outward from the vertical. 3. COPIED ROUND A CIRCLE (radialBundle): `count` copies, each its own seed and scale, standing on a ring round the vertical axis, each turned to face out. The long trunk lines run up together into one bundle (the braided trunk); the tilted fans radiate out into one rounded crown, its masses where bigger copies stand out. 4. SWEPT: every line a tube whose radius follows how much grows beyond it (the pipe model: the children's areas add up to the parent's, so no sausage bulges), thick trunk lines, hair-fine tips (netTubes). 5. THE TRUNK: the bundle bent by the lean and an S-curve, twisted (braided), its strands drifting apart and together by noise; below `mergeH` its strands and a few pillow lumps are melted by the field (fieldMesh, our VDB) into one base that swells, fuses and flares into the ground; above, the strands stay separate: the flowing bands. const B = radialBundle(o) -> { net: { pts, parent, order, tips, isTip, extra: [] }, rad, level, trunkOf, copy, joints, split, base, height, crownTop, stats } const M = bundleMeshes(o) -> { field (the merged base), tubes (coarse and fine lines), canopy (tipBall > 0), tris, ms, bundle }: meshes in field-ops' shape ({ pos, nrm, idx, u, v, shade }) Per vertex: u = the warm share (0 the sage trunk.. 1 the palest tips), v = the depth share (0 the foot.. 1 the finest tip), shade 0.85 (open).
import * as F from './field-ops.js';
import { deformOn, deformMesh, reachOf } from './deform.js';
import { AVOID_KNOBS, avoidOn, avoidOverlaps } from './avoid.js';
import { faceTol } from './simplify.js';
import { flagNoRandom } from '../norandom.js';
import { flowOn, flowResult, BEND_PROFILES, WIDTH_PROFILES } from './flowfan.js';
import { sampleCurve, resampleCurve, clampCurve, isDefaultCurve, rampAt, foldsBack, curveTurning } from '../curve.js';

const rngOf = (seed) => { let s = ((seed >>> 0) * 2654435761 + 1013904223) >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
const DEG = Math.PI / 180, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t;
/** a smooth 1D noise (sum of three sines with seeded phases), about -1..1 */
const wave = (x, s) => (Math.sin(x * 1.0 + s * 1.7) * 0.55 + Math.sin(x * 2.13 + s * 3.1) * 0.3 + Math.sin(x * 4.37 + s * 5.3) * 0.15);

/** the knobs and their defaults (metres and degrees); every one is optional */
export const LBUNDLE_DEFAULTS = {
  count: 24, ring: 0.09, scaleJitter: 0.18, seed: 1,
  trunk: 2.5, trunkPts: 80, trunkJitter: 0.12,
  limbs: 3, fan: 80, depth: 7, spread: 26, ratio: 0.62, limbLen: 0.95, limbSeg: 8, third: 0.3, curl: 9, seg: 3, flat: 0.25, lift: 0.1,
  bend: 38, bendJitter: 10,
  rTip: 0.002, pipe: 2.3, trunkSwell: 1.6, coarseLevel: 3,
  upLift: 0, upTwist: 0, avoid: '0', avoidGap: AVOID_KNOBS.avoidGap.default, avoidStrength: AVOID_KNOBS.avoidStrength.default,
  lean: 0.9, sCurve: 0.26, twist: 1.8, drift: 0.45, driftFreq: 2.3,
  mergeH: 0.32, flare: 1.4, flareH: 0.12, lumps: 26, lumpR: 0.045, blend: 0.009, cells: 110, fieldSmooth: 1,
  // many trunks (roots scattered in a disc, converging up the trunk), cross-joining (anastomosis), subdivide and smooth before the sweep
  roots: 1, rootSpread: 0.3, converge: 0.45, join: 0, joinChance: 0.35, joinMax: 2, joinFrom: 0.35, spacing: 0.045, smooth: 3, smoothAmount: 0.5,
  // tipBall (m, 0 off), share, jitter, blend
  tipBall: 0, tipBallShare: 0.6, tipBallJitter: 0.6, tipBlend: 0.01,
  canopy: 'none', tubeTo: 4,
  // step 2: CURVED FORKS (forkBlend > 0): every child leaves along its parent's heading and eases to its own over that share of its length (a smoothstep heading spline: tangent-continuous, the angle opening with distance); the limbs peel off the trunk line over `peel` of their length with the bend inside their heading, and the fan's frame follows the strand's own tangent at the joint (no kink at the first joint). 0 = step 1's forks.
  forkBlend: 0, peel: 0.65,
  // LIFT AND SETTLE: wind (m at the farthest tip, 0 off), p, falloff (thin curls more), iterations, swirl
  wind: 0, windP: 2, windFalloff: 0.5, windIter: 4, windSwirl: 0,
  // LEADERS: leaders (1..3; the copies shared in turn), leaderAt (share of the trunk where they part), leaderRun (share of the trunk they run side by side), leaderGap (m between them), leaderSpread (degrees after the run)
  leaders: 1, leaderAt: 0.35, leaderRun: 0.35, leaderGap: 0.012, leaderSpread: 18,
  // THE PILLOW CANOPY; tipBall, tipBallShare, tipBallJitter and tipBlend above are its first knobs. Words and safe ranges in LBUNDLE_WORDS. The defaults draw the step 1 hook exactly as before.
  pillowBig: 0, pillowBigScale: 2.2, pillowAlong: 0, pillowLines: 2, pillowLift: 0, pillowDroop: 0, pillowCurl: 0, pillowDilate: 0, pillowSmooth: -1, pillowCells: 0, pillowTubeTo: 0,
  // SPHERES BY COUNT: pillowCount > 0 places that many spheres on the tips and along the outer branches, sized so the volume stays near (PILLOW_REF spheres at tipBall), none closer than pillowTouch x the sum of two radii (field-ops spaceSpheres); 0 keeps the share-of-tips placing above
  pillowCount: 0, pillowTouch: 1,
  // THE TENDRILS: wave (degrees: an S-curl along every branch), flex (0..1: the bend spread along the whole length; -1 off), windSteps (the float balance settled in steps; wind below 0 droops), sway (the live, damped sway's size: the studio's uniform, no rebuild)
  wave: 0, flex: -1, windSteps: 1, sway: 0,
  // THE CLUSTER: trunks bundles at different heights, leans and sizes, fused at the base into one mass by the field
  trunks: 1, clusterSpread: 0.35, clusterHeight: 0.35, clusterLean: 0.35, clusterScale: 0.3, clusterLumps: 20,
  // THE TENDRIL CURVES: drawn curves the playground edits (schema type 'curve', sdk/src/recipes/curve.js). tendrilProfile: thickness root to tip (a free path: a bulb may overhang), tendrilSection: the strand's cut (a closed outline), tendrilShape: the strand's side view added as a bend, liftRamp: the lift's share along the length (the default is the old (arc / longest)^2). The defaults draw the tendrils as round, even strands with rounded tips.
  tendrilProfile: [[0, 1], [0.5, 1], [1, 1]],
  tendrilSection: [[1, 0], [0.7071, 0.7071], [0, 1], [-0.7071, 0.7071], [-1, 0], [-0.7071, -0.7071], [0, -1], [0.7071, -0.7071]],
  tendrilShape: [[0, 0], [0.5, 0], [1, 0]],
  liftRamp: [[0, 0], [0.5, 0.25], [1, 1]],
  // the branch angle and the child length BY SPLIT. A ramp is a multiplier from the first split (left) to the last (right); a flat ramp at 1 draws today's trees exactly. tipSpread (degrees, 0 off) is the fork angle the last splits blend to, from split tipSplit on
  spreadRamp: [[0, 1], [1, 1]], ratioRamp: [[0, 1], [1, 1]], tipSpread: 0, tipSplit: 5,
  clusterGrow: 1, clusterThick: 1, clusterTone: 'tips',   /* the baked crown's cover (dendrite-twigs.js twigTemplates grow and thick); 1 is the old crown, and bundleShape leaves them out at 1 */
  bakeMB: '10', bakeTarget: 0,   /* a baked crown is built at the 10 MB size by default (about 0.6 M triangles); Off in Optimise gives the full tree */
  // ONE THICKNESS ACROSS THE SYSTEM: seamJoin (0..1: every fork's branches start at their parent's radius there and thin over that share of their run; 0 the old rule), thickMix (0 the flow rule, the pipe model; 1 the drawn curve alone), thickProfile (the thickness from the root of the foot, 0, to every tip, 1, as a share of the root's). The defaults draw every tree and every saved variation exactly as before.
  seamJoin: 0, thickMix: 0, thickProfile: [[0, 1], [0.5, 0.6], [1, 0.3]],
  // THE RIBBONS: ribbonWidth (m, the half-width at the widest; 0 off, the drawn cut as it is), ribbonProfile (the width from the root, 0, to every tip, 1, as a share of ribbonWidth: a narrow stipe widening into a broad blade, tapering at the tip), ribbonTwist (degrees per metre), ruffle (the edge's waves, a share of the width), ruffleFreq (waves per metre), ruffleTip (stronger toward the tip), bladder (m: gas bladders where a blade meets its stipe; 0 off), current (0..1, the current against the float, so the strands stream) and currentDir (degrees: where it flows to), swayWave (radians: the live sway travelling along each strand, so it ripples instead of rocking stiffly), bed and bedSpread (many clusters drawn as instances, a bank or a reef bed: bedPlacements)
  ribbonWidth: 0, ribbonProfile: [[0, 0.12], [0.2, 0.18], [0.34, 1], [0.78, 0.85], [1, 0.1]], ribbonTwist: 0, ruffle: 0, ruffleFreq: 5, ruffleTip: 1.2, bladder: 0,
  current: 0, currentDir: 0, swayWave: 0, bed: 1, bedSpread: 1.5,
  // THE FLAME: fanFlat (0..1: the copies' facings drawn toward one plane, so the bundle fans like a hand of cards seen front-on), bendSpread (0..1: each copy's bend set by its own share, from upright to the full bend, so the fan has a middle and an outside), bendShort (the farther a copy bends the shorter it is), arcOut (degrees: the outer blades keep turning outward over their length, so they arc over and down; the upright ones not at all), ribbonFace (0..1: each blade spreads in its own bend plane, so it sweeps like a scimitar and shows its face from the front, not its edge), ribbonTaper (the share of each blade, from its tip, that narrows to a long sharp point)
  fanFlat: 0, bendSpread: 0, bendShort: 0, arcOut: 0, waveGrow: 0, waveFreq: 0, ribbonFace: 0, ribbonTaper: 0,
};
/** the count at which a sphere is tipBall big (more spheres are smaller, fewer bigger: r = tipBall x cbrt(PILLOW_REF / count)); the most field cells a count may ask for (60 fps) */
export const PILLOW_REF = 1200, PILLOW_CELLS_MAX = 260;

/* Plain words and safe ranges for the knobs the planner may set. [min, max] is the safe range; words say what it does to the picture. */
export const LBUNDLE_WORDS = {
  tipBall: { off: 0, plain: 'pillow size', words: 'the mean radius of the soft balls at the branch tips (m); bigger gives fewer, fatter bulges', range: [0, 0.3] },
  tipBallShare: { plain: 'pillow cover', words: 'the share of branch tips that carry a ball; low leaves gaps where the fine branches show', range: [0.2, 1] },
  tipBallJitter: { plain: 'pillow mix', words: 'how much the balls differ in size, 0 all alike', range: [0, 0.8] },
  tipBlend: { plain: 'pillow melt', words: 'how softly neighbouring balls melt into each other (m); higher is one smooth cloud, lower is separate beads', range: [0.004, 0.12] },
  pillowBig: { plain: 'big bulges', words: 'the share of tip balls made big, so the canopy is bulges on bulges like cumulus', range: [0, 0.4] },
  pillowBigScale: { plain: 'big bulge size', words: 'how much bigger a big ball is than the others', range: [1.4, 3.2] },
  pillowAlong: { plain: 'pillows along', words: 'the chance that a point along an outer branch also carries a small ball, so the canopy runs down the branches', range: [0, 0.3] },
  pillowLines: { plain: 'veins melted in', words: 'how many of the finest branch levels melt into the canopy field (the veins under it)', range: [1, 5], int: true },
  pillowLift: { plain: 'pillow lift', words: 'how far each ball sits above its tip, in radii; higher leaves the branch ends showing under the canopy', range: [0, 0.8] },
  pillowDroop: { plain: 'rim droop', words: 'how far the rim\'s balls hang down (m) at the crown\'s edge, so the rim lobes hang over', range: [0, 1.2] },
  pillowCurl: { plain: 'rim curl', words: 'the chance a rim ball curls under with a lip of smaller balls below it', range: [0, 0.8] },
  pillowDilate: { plain: 'pillow swell', words: 'swells the melted canopy outward (m), closing the small gaps between balls', range: [0, 0.03] },
  pillowSmooth: { plain: 'pillow smoothing', words: 'smoothing passes on the canopy field (-1: as the base)', range: [-1, 3], int: true },
  pillowCells: { plain: 'pillow detail', words: 'field cells across the canopy (0: twice the base\'s); more is finer and heavier', range: [0, 360], int: true },
  pillowCount: { off: 0, plain: 'spheres', words: 'spheres: how many bubbles make the canopy; more is finer (smaller bubbles, about the same volume), fewer is soft cumulus. They sit on the tips and along the outer branches, never on top of each other', range: [150, 4000], int: true },
  pillowTouch: { plain: 'bubble spacing', words: 'how close two bubbles may sit, against the sum of their radii: 1 just touching, so the melt joins them softly; more leaves gaps', range: [0.9, 1.4] },
  pillowTubeTo: { plain: 'veins drawn to', words: 'the finest branch level still drawn as tubes under the pillows (0: all); the finer ones live only inside the canopy, which saves triangles', range: [0, 8], int: true },
  trunks: { plain: 'trunks', words: 'how many bundles grow together as one cluster, fused at the base', range: [1, 8], int: true },
  clusterSpread: { plain: 'cluster width', words: 'the radius of the disc the cluster\'s feet stand in (m)', range: [0.1, 0.8] },
  clusterHeight: { plain: 'height mix', words: 'how much shorter the side trunks are than the middle one', range: [0, 0.6] },
  clusterLean: { plain: 'cluster lean', words: 'how far the side trunks lean out from the middle (m at their top)', range: [0, 1.2] },
  clusterScale: { plain: 'size mix', words: 'how much smaller the side bundles are than the middle one', range: [0, 0.5] },
  clusterLumps: { plain: 'fused base', words: 'pillow lumps melted between the cluster\'s feet, so the base is one mass', range: [0, 60], int: true },
  // the core knobs: words, a safe range, the group they sit in, `main` for the fifteen shown first, up/down: the plain word for more or less of it (the playground names a saved preset by what differs from its base), `when`: shown only while another knob has that value
  trunk: { plain: 'height', words: 'the length of the braided trunk below the crown (m)', range: [0.4, 3.5], wide: { if: 'fanFlat', range: [0.08, 3.5] }, group: 'trunk', main: 1, up: 'tall', down: 'short' },
  lean: { plain: 'lean', words: 'how far the trunk leans over (m at its top)', range: [0, 1.4], group: 'trunk', main: 2, up: 'leaning', down: 'upright' },
  upLift: { plain: 'lift', words: 'a force pushing the whole bundle up (+) or letting it droop (-): branches bend up toward their tips, more the farther from the root (deform.js, shared by every element)', range: [-1.5, 1.5], group: 'trunk', main: 2.1, up: 'lifted', down: 'drooping' },
  upTwist: { plain: 'twist', words: 'how far the whole bundle twists round its up axis per metre of height (deg/m): a spiral wring growing with height (deform.js, shared by every element)', range: [-720, 720], group: 'trunk', main: 2.2, up: 'wrung', down: 'untwisted' },
  sCurve: { plain: 'curve', words: 'the S-bend along the trunk', range: [0, 0.45], group: 'trunk', main: 3, up: 'curving', down: 'straight' },
  // SELF-AVOIDANCE: off leaves every older preset and save as it was
  avoid: { plain: 'avoid overlaps', words: 'keep strands and branches from passing through each other: each is pushed clear of its neighbours, the roots held, the shape kept', type: 'choice', options: [['0', 'Off'], ['1', 'On']], group: 'branching', named: { 0: 'overlapping', 1: 'clear of each other' } },
  avoidGap: { plain: 'spacing', words: AVOID_KNOBS.avoidGap.desc, range: [0, 0.05], group: 'branching', when: { avoid: '1' }, up: 'airy', down: 'close' },
  avoidStrength: { plain: 'strength', words: AVOID_KNOBS.avoidStrength.desc, range: [0, 1], group: 'branching', when: { avoid: '1' }, up: 'firm', down: 'soft' },
  leaders: { plain: 'leaders', words: 'how many leaders the trunk splits into lower down, running side by side before they part', range: [1, 3], int: true, group: 'trunk', main: 4, counted: ['one leader', 'two leaders', 'three leaders'] },
  leaderGap: { plain: 'leader gap', words: 'the gap between leaders while they run side by side (m)', range: [0.004, 0.08], group: 'trunk', main: 5, up: 'wide-set leaders', down: 'close leaders' },
  count: { plain: 'copies', words: 'how many flat fans are copied round the trunk; more is a fuller crown and a thicker braid', range: [1, 36], int: true, group: 'branching', main: 6, up: 'full', down: 'sparse' },
  bend: { plain: 'fan bend', words: 'how far each fan tilts out from the trunk at its first joint (degrees)', range: [0, 70], group: 'branching', main: 7, up: 'spreading', down: 'upswept' },
  spread: { plain: 'branch angle', words: 'the angle between two branches at a fork (degrees)', range: [6, 40], group: 'branching', main: 8, up: 'wide-forked', down: 'narrow-forked' },
  limbLen: { plain: 'limb length', words: 'how far a limb runs before it first splits (m)', range: [0.3, 2.4], wide: { if: ['fanFlat', 'ribbonWidth'], range: [0.3, 6] }, group: 'branching', main: 9, up: 'long-limbed', down: 'short-limbed' },
  depth: { plain: 'depth', words: 'how many times the branches split; low cuts the tree off early (tendrils at 1 to 5; 1 never splits)', range: [1, 8], int: true, group: 'branching', main: 10, up: 'finely branched', down: 'coarsely branched' },
  forkBlend: { plain: 'fork smoothness', words: 'how smoothly a branch eases away from its parent; 0 a sharp kink, 1 a long curve', range: [0, 1], group: 'flow', main: 11, up: 'flowing', down: 'angular' },
  wind: { plain: 'lift', words: 'an upward wind settled into the branches, like cloth in a slow updraught (m at the farthest tip); below 0 they hang under their own weight', range: [-1.5, 4], group: 'flow', main: 12, up: 'lifted', down: 'hanging' },
  wave: { off: 0, plain: 'S-curl', words: 'how far each strand swings one way then the other along its length (degrees), so it flows in an S', range: [0, 160], group: 'flow', when: { canopy: 'none' }, up: 'wavy', down: 'smooth-running' },
  flex: { off: -1, plain: 'flexibility', words: 'how far along the strands bend: low, only the tips give; high, the whole length bends from the foot, like kelp', range: [0, 1], group: 'flow', when: { canopy: 'none' }, up: 'supple', down: 'stiff' },
  sway: { plain: 'sway', words: 'a slow, damped sway in the water: the tips move most, the foot is still', range: [0, 1], group: 'flow', live: true, when: { canopy: 'none' }, up: 'swaying', down: 'still' },
  cardScale: { plain: 'tip size', words: 'how big the lace cards in the crown are, against the branches they stand on', range: [0.8, 2.6], group: 'canopy', main: 13, when: { canopy: 'cards' }, up: 'big lace', down: 'fine lace' },
  tipCards: { plain: 'density', words: 'the share of the finest tips that carry a lace card; low lets the bare branches show', range: [0, 1], group: 'canopy', main: 14, when: { canopy: 'cards' }, up: 'dense crown', down: 'open crown' },
  crownMode: { plain: 'lace as', words: 'how the lace is drawn: Cards are flat pictures of the net (cheap to build, the default); Geometry cuts the same net into real opaque strands; Twigs grows the own branching of the tree on as real tapering tubes (limbs, branches, twigs, fine twigs), the whole crown as geometry the meshlet drawing can take; Clusters grows the tree four generations and puts a few finer twig clusters, built once, on every tip (about a second a tree); Baked clusters joins the tree and its clusters into one mesh when it is built, so a forest places whole trees', type: 'choice', options: [['cards', 'Cards'], ['geometry', 'Geometry'], ['twigs', 'Twigs'], ['clusters', 'Clusters'], ['baked', 'Baked clusters']], group: 'canopy', main: 14.5, when: { canopy: 'cards' }, named: { cards: 'cards', geometry: 'real strands', twigs: 'real twigs', clusters: 'twig clusters', baked: 'baked clusters' } },
  twigThick: { plain: 'twig thickness', words: 'how much thicker the twigs (every generation past the limbs) are than the branching gives them; the trunk and limbs stay', range: [0.5, 4], group: 'canopy', when: { canopy: 'cards', crownMode: 'twigs' }, up: 'sturdy twigs', down: 'wiry twigs' },
  twigCount: { plain: 'twig fullness', words: 'how many times more branches the crown grows than the cards tree (the generation count goes to 8 too), so it stands as dense as the lace; 1 keeps the tree as it is', range: [1, 3], group: 'canopy', when: { canopy: 'cards', crownMode: 'twigs' }, up: 'full crown', down: 'open crown' },
  clusterDensity: { plain: 'cluster count', words: 'how many times more twig clusters than tips the crown carries: 1 puts one on every tip, 4 adds three more along the branches', range: [1, 6], group: 'canopy', when: { canopy: 'cards', crownMode: 'baked' }, up: 'full crown', down: 'tips only' },
  clusterFrom: { plain: 'clusters from', words: 'the earliest generation of the branching that carries side clusters (2 reaches the limbs, 4 only the fine branches)', range: [1, 4], int: true, group: 'canopy', when: { canopy: 'cards', crownMode: 'baked' }, up: 'deep crown', down: 'outer crown' },
  clusterScaleMin: { plain: 'smallest cluster', words: 'the size of the clusters inside the crown, against the size that joins a tip', range: [0.3, 1.2], group: 'canopy', when: { canopy: 'cards', crownMode: 'baked' }, up: 'big inside', down: 'small inside' },
  clusterScaleMax: { plain: 'largest cluster', words: 'the size of the clusters at the rim of the crown, against the size that joins a tip', range: [0.8, 3], group: 'canopy', when: { canopy: 'cards', crownMode: 'baked' }, up: 'big outside', down: 'small outside' },
  clusterVariants: { plain: 'cluster kinds', words: 'how many different twig clusters are built once and mirrored; more kinds look less repeated and cost build time', range: [2, 12], int: true, group: 'canopy', when: { canopy: 'cards', crownMode: 'baked' }, up: 'many kinds', down: 'few kinds' },
  // the baked tree to a size. bakeTarget is the one knob (triangles for the whole tree, 0 off; the build and the cluster file's key read it); bakeMB is the same ask in file size and becomes bakeTarget (bundleShape)
  clusterGrow: { off: 1, plain: 'cluster reach', words: 'how far each twig cluster spreads from where it joins, its twigs kept as thin: a card tree baked for meshlets takes about 4 so it covers like the lace cards', range: [1, 5], group: 'canopy', when: { canopy: 'cards', crownMode: 'baked' }, up: 'full crown', down: 'open crown' },
  clusterTone: { off: 'tips', plain: 'cluster colours', words: 'how the twig clusters take the coral: Pale tips pales them from where they join; Card colours spends the colour as the lace cards do (coral through, pale only on the last twigs)', type: 'choice', options: [['tips', 'Pale tips'], ['cards', 'Card colours']], group: 'canopy', when: { canopy: 'cards', crownMode: 'baked' }, named: { tips: 'pale tips', cards: 'card colours' } },
  clusterThick: { off: 1, plain: 'cluster twig thickness', words: 'how much thicker the finer twigs of every cluster are (never thicker than the branch they grow from); thin twigs far away cover in proportion to their width', range: [1, 3], group: 'canopy', when: { canopy: 'cards', crownMode: 'baked' }, up: 'sturdy twigs', down: 'wiry twigs' },
  bakeMB: { off: '0', plain: 'saved size', words: 'cut the baked tree until its saved cluster file is about this size: the twig pieces are simplified first, then the whole mesh', type: 'choice', options: [['0', 'Off'], ['2', '2 MB'], ['5', '5 MB'], ['10', '10 MB'], ['15', '15 MB'], ['20', '20 MB']], group: 'optimise', when: { canopy: 'cards', crownMode: 'baked' }, named: { 0: 'full size', 2: 'about 2 MB', 5: 'about 5 MB', 10: 'about 10 MB', 15: 'about 15 MB', 20: 'about 20 MB' } },
  bakeTarget: { off: 0, plain: 'triangle target', words: 'cut the baked tree to about this many triangles (0 keeps every one); the pieces stay where they are, only their detail goes', range: [50000, 4000000], int: true, group: 'optimise', when: { canopy: 'cards', crownMode: 'baked' }, up: 'more detail', down: 'fewer triangles' },
  twigTo: { plain: 'twig depth', words: 'how many generations of the tree\'s own branching are swept into real tubes: 2 is the limbs only, 7 reaches the finest twigs (about half a million triangles)', range: [3, 7], int: true, group: 'canopy', when: { canopy: 'cards', crownMode: 'twigs' }, up: 'fine twigs', down: 'bare limbs' },
  laceSheet: { off: 0, plain: 'solid fill', words: 'a soft filled sheet under every lace card so the crown reads as one solid dome from afar (good for a mid or far level; up close it reads as paper, so leave it off for near trees)', range: [0, 1], group: 'canopy', when: { canopy: 'cards', crownMode: 'geometry' }, up: 'solid dome', down: 'open lace' },
  laceTris: { plain: 'strand budget', words: 'the triangles the lace may use for the whole crown; the biggest cards get the finest strands, the smallest thin out', range: [20000, 1000000], int: true, group: 'canopy', when: { canopy: 'cards', crownMode: 'geometry' }, up: 'finer lace', down: 'coarser lace' },
  laceTube: { plain: 'strand tubes', words: 'the lace strands as low-res tubes of this many sides (3 or 4; 0 flat ribbons): real from every side, cheap, read as fine coral twigs', range: [0, 4], int: true, group: 'canopy', when: { canopy: 'cards', crownMode: 'geometry' }, up: 'rounder twigs', down: 'flat lace' },
  laceTubeWidth: { plain: 'twig thickness', words: 'how thick the strand tubes are against the lace strands they follow (7 reads as the cards)', range: [1, 12], group: 'canopy', when: { canopy: 'cards', crownMode: 'geometry' }, up: 'thicker twigs', down: 'finer twigs' },
  ring: { plain: 'trunk width', words: 'the radius of the ring the copies stand on: the braid\'s girth (m)', range: [0.04, 0.2], wide: { if: 'fanFlat', range: [0.005, 0.2] }, group: 'trunk', up: 'stout', down: 'slender' },
  twist: { plain: 'braid', words: 'how many turns the strands make round each other up the trunk', range: [0, 3.5], group: 'trunk', up: 'braided', down: 'untwisted' },
  drift: { plain: 'strand drift', words: 'how far the strands drift apart and together up the trunk', range: [0, 1], group: 'trunk', up: 'loose strands', down: 'tight strands' },
  roots: { plain: 'roots', words: 'how many separate roots the trunk rises from, converging up the trunk', range: [1, 6], int: true, group: 'trunk', up: 'many-rooted', down: 'one root' },
  rootSpread: { plain: 'root spread', words: 'the radius of the disc the roots stand in (m)', range: [0.05, 0.5], group: 'trunk', up: 'wide roots', down: 'gathered roots' },
  leaderAt: { plain: 'leaders part at', words: 'the share of the trunk where the leaders split off', range: [0.1, 0.6], group: 'trunk', up: 'high split', down: 'low split' },
  leaderRun: { plain: 'leaders run', words: 'the share of the trunk the leaders run side by side before spanning out', range: [0.1, 0.6], group: 'trunk', up: 'long-running leaders', down: 'short-running leaders' },
  leaderSpread: { plain: 'leader spread', words: 'how far the leaders open out after their run (degrees)', range: [0, 40], group: 'trunk', up: 'splayed leaders', down: 'parallel leaders' },
  mergeH: { plain: 'fused foot', words: 'the height below which the strands melt into one base (m)', range: [0, 0.8], group: 'trunk', up: 'tall fused foot', down: 'low fused foot' },
  flare: { plain: 'foot flare', words: 'how far the foot flares out into the ground', range: [0, 3], group: 'trunk', up: 'flared foot', down: 'straight foot' },
  fan: { plain: 'fan width', words: 'the angle the first limbs of each fan span (degrees)', range: [0, 120], group: 'branching', up: 'wide fans', down: 'narrow fans' },
  limbs: { plain: 'limbs', words: 'how many limbs each fan starts with', range: [1, 5], int: true, group: 'branching', up: 'many-limbed', down: 'few-limbed' },
  spreadRamp: { type: 'curve', plain: 'angle by split', group: 'branching', describe: (v) => describeBySplit(v, 'wider', 'narrower', 'branch angle'),
    words: 'The branch angle at each split, first split on the left, last on the right: 1 keeps the angle slider, above 1 opens it, below closes it.',
    curve: { kind: 'ramp', title: 'angle by split', x: [0, 1], y: [0.2, 2.5], min: 2, max: 8, axes: ['first split', 'last split'] } },
  ratioRamp: { type: 'curve', plain: 'length by split', group: 'branching', describe: (v) => describeBySplit(v, 'longer', 'shorter', 'child length'),
    words: 'How long a child branch is against its parent at each split, first on the left, last on the right: 1 keeps the child length slider.',
    curve: { kind: 'ramp', title: 'length by split', x: [0, 1], y: [0.4, 1.6], min: 2, max: 8, axes: ['first split', 'last split'] } },
  tipSpread: { off: 0, plain: 'tip angle', words: 'the fork angle the last splits open to (degrees); 0 keeps the branch angle all the way', range: [6, 70], group: 'branching', up: 'fanned tips', down: 'tight tips' },
  tipSplit: { plain: 'tip angle from', words: 'the split the tip angle starts from, easing in over the splits after it (5 of 7 reaches the last three); used when the tip angle is on', range: [2, 8], int: true, group: 'branching', up: 'late', down: 'early' },
  ratio: { plain: 'child length', words: 'how long a child branch is against its parent', range: [0.5, 0.8], group: 'branching', up: 'long twigs', down: 'short twigs' },
  third: { plain: 'three-way forks', words: 'the chance a fork splits in three instead of two', range: [0, 0.6], group: 'branching', up: 'bushy', down: 'forked' },
  curl: { plain: 'curl', words: 'how much each branch curls as it goes (degrees a step)', range: [0, 22], group: 'branching', up: 'curling', down: 'straight-limbed' },
  flat: { plain: 'out of plane', words: 'how far each fan leaves its flat plane; 0 a true plane like a sea fan', range: [0, 0.6], group: 'branching', up: 'rounded fans', down: 'flat fans' },
  scaleJitter: { plain: 'size mix', words: 'how much the copies differ in size, so the crown has masses', range: [0, 0.4], group: 'branching', up: 'lumpy crown', down: 'even crown' },
  rTip: { plain: 'tip thickness', words: 'the radius of the finest tips (m); the pipe model thickens everything below from it', range: [0.001, 0.014], group: 'branching', up: 'thick-tipped', down: 'hair-fine' },
  pipe: { plain: 'taper', words: 'the pipe model\'s power: higher keeps the limbs thick further out', range: [1.8, 3.2], group: 'branching', up: 'heavy limbs', down: 'tapering limbs' },
  seamJoin: { off: 0, plain: 'smooth joints', words: 'at every fork both branches start exactly as thick as their parent there, then thin to their own over this share of the way to their next fork; 0 the old rule, a branch starting thinner inside its parent', range: [0, 1], group: 'branching', up: 'seamless joints', down: 'stepped joints' },
  thickMix: { off: 0, plain: 'flow vs profile', words: 'how the thickness is set: left, by the flow (each branch thins at a fork by how much grows beyond it); right, by the drawn thickness curve alone, so every path from the foot to a tip follows the same curve', range: [0, 1], group: 'branching', up: 'drawn thickness', down: 'flowing thickness' },
  join: { plain: 'cross-joins', words: 'how near two branches must pass to fuse into one (m); 0 none', range: [0, 0.05], group: 'flow', up: 'webbed', down: 'unjoined' },
  peel: { plain: 'limb peel', words: 'how long the first limbs run along the trunk before peeling off', range: [0, 1], group: 'flow', up: 'peeling limbs', down: 'sudden limbs' },
  lift: { plain: 'reach for light', words: 'how much every branch turns back toward the light as it grows', range: [0, 0.6], group: 'flow', up: 'reaching', down: 'wandering' },
  windSwirl: { plain: 'swirl', words: 'a twist in the settled wind, so the branches spiral', range: [0, 1], group: 'flow', up: 'swirling', down: 'still' },
  canopy: { plain: 'crown', words: 'what grows at the branch ends: lace cards (the coral tree), soft melted pillows (the ivory fan tree), or bare branches (tendrils)', type: 'choice', options: [['cards', 'Lace'], ['pillows', 'Pillows'], ['none', 'Bare']], group: 'canopy', main: 0, named: { cards: 'lace crown', pillows: 'pillow crown', none: 'bare' } },
  seed: { plain: 'seed', words: 'the random seed: the same knobs, another tree', range: [1, 9999], int: true, group: 'seed' },
};
// the pillow knobs show while the crown is pillows, the cluster knobs sit in their group; tip size and density for the pillows (the same roles as the lace's)
for (const k of Object.keys(LBUNDLE_WORDS)) if (k.startsWith('tipBall') || k.startsWith('pillow') || k === 'tipBlend') Object.assign(LBUNDLE_WORDS[k], { group: 'canopy', when: { canopy: 'pillows' } });
Object.assign(LBUNDLE_WORDS.tipBall, { main: 13, up: 'big pillows', down: 'small pillows' }); Object.assign(LBUNDLE_WORDS.tipBallShare, { main: 14, up: 'dense pillows', down: 'open pillows' });
// by count, the spheres slider leads (with the tip size, which still scales them) and the share-of-tips knobs step aside
Object.assign(LBUNDLE_WORDS.pillowCount, { main: 14, up: 'fine bubbles', down: 'big bubbles' }); Object.assign(LBUNDLE_WORDS.pillowTouch, { up: 'spaced bubbles', down: 'touching bubbles' });
for (const k of ['tipBallShare', 'pillowAlong']) LBUNDLE_WORDS[k].when = { canopy: 'pillows', pillowCount: 0 };
for (const k of ['trunks', 'clusterSpread', 'clusterHeight', 'clusterLean', 'clusterScale', 'clusterLumps']) LBUNDLE_WORDS[k].group = 'cluster';
Object.assign(LBUNDLE_WORDS.trunks, { main: 15, counted: ['one trunk', 'a pair', 'cluster of 3', 'cluster of 4', 'cluster of 5', 'cluster of 6', 'cluster of 7', 'cluster of 8'] });
Object.assign(LBUNDLE_WORDS.clusterSpread, { up: 'wide cluster', down: 'tight cluster' }); Object.assign(LBUNDLE_WORDS.clusterHeight, { up: 'staggered heights', down: 'even heights' });
Object.assign(LBUNDLE_WORDS.clusterLean, { up: 'splayed cluster', down: 'upright cluster' }); Object.assign(LBUNDLE_WORDS.pillowDroop, { up: 'drooping rim', down: 'flat rim' });
// THE TENDRIL CURVES' words (shown while the crown is bare). curve: the editor's spec (curve.js); describe(v, base): plain words for what the drawing does, for a saved preset's name
const near = (poly, x) => poly.reduce((b, p) => (Math.abs(p[0] - x) < Math.abs(b[0] - x) ? p : b), poly[0]);
function describeProfile(v) {
  const P = sampleCurve(v, 12), ys = P.map((p) => p[1]), mean = ys.reduce((a, b) => a + b, 0) / ys.length, out = [], folds = foldsBack(v);
  const tipMax = Math.max(...P.filter((p) => p[0] >= 0.7).map((p) => p[1]), 0), body = Math.min(...P.filter((p) => p[0] >= 0.35 && p[0] < 0.7).map((p) => p[1]), 9);
  if (tipMax > 1.25 && tipMax > body * 1.35) out.push(folds ? 'overhanging bulbs' : 'bulbed tips'); else if (folds) out.push('folded strands');
  for (let k = 2; k < P.length - 2; k++) {
    const p = P[k], x = p[0]; if (x < 0.08 || x > 0.85) continue; const L = P.slice(0, k).map((q) => q[1]), R = P.slice(k + 1).filter((q) => q[0] < 0.92).map((q) => q[1]); if (!R.length) continue;
    if (!out.includes('pinched') && p[1] < 0.72 * Math.max(...L) && p[1] < 0.72 * Math.max(...R) && p[1] <= Math.min(P[k - 1][1], P[k + 1][1])) out.push('pinched');
    if (!out.includes('swollen') && x < 0.7 && p[1] > 1.3 * Math.min(...L) && p[1] > 1.3 * Math.min(...R) && p[1] >= Math.max(P[k - 1][1], P[k + 1][1])) out.push('swollen');
  }
  if (!out.length) { if (near(P, 1)[1] < 0.35) out.push('pointed tips'); else if (mean > 1.3) out.push('thick strands'); else if (mean < 0.75) out.push('thin strands'); }
  return out.length ? out.slice(0, 2) : ['reshaped strands'];
}
function describeSection(v) {
  const P = sampleCurve(v, 10, true).slice(0, -1), cx = P.reduce((a, p) => a + p[0], 0) / P.length, cy = P.reduce((a, p) => a + p[1], 0) / P.length;
  const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]), w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys), asp = Math.max(w, h) / Math.max(1e-6, Math.min(w, h));
  const rr = P.map((p) => Math.hypot(p[0] - cx, p[1] - cy)), mr = rr.reduce((a, b) => a + b, 0) / rr.length; let bumps = 0, turnsBack = 0, prevA = Math.atan2(P[0][1] - cy, P[0][0] - cx);
  for (let k = 0; k < P.length; k++) { const a = rr[(k - 1 + P.length) % P.length], b = rr[k], c = rr[(k + 1) % P.length]; if (b > a && b >= c && b - Math.min(...rr.slice(Math.max(0, k - 6), k + 7)) > 0.12 * mr) bumps++; }
  for (let k = 1; k <= P.length; k++) { const q = P[k % P.length], an = Math.atan2(q[1] - cy, q[0] - cx); let d = an - prevA; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; if (d < -0.02) turnsBack++; prevA = an; }
  if (turnsBack > 1 && turnsBack < P.length - 2) return ['folded section'];
  if (asp > 2.2) return ['ribbon section']; if (bumps >= 6) return ['fluted section']; if (bumps >= 3) return ['ribbed section']; if (asp > 1.3) return ['flattened section'];
  return ['reshaped section'];
}
/** the system's thickness curve in words (a share of the root's thickness, so only its shape against itself counts) */
function describeSystem(v) {
  const P = sampleCurve(v, 12), out = [], folds = foldsBack(v), tipMax = Math.max(...P.filter((p) => p[0] >= 0.75).map((p) => p[1]), 0), body = Math.min(...P.filter((p) => p[0] >= 0.35 && p[0] < 0.75).map((p) => p[1]), 9);
  if (tipMax > body * 1.35) out.push(folds ? 'overhanging bulbs' : 'bulbed tips'); else if (folds) out.push('folded strands');
  for (let k = 2; k < P.length - 2; k++) {
    const p = P[k], x = p[0]; if (x < 0.08 || x > 0.85) continue; const L = P.slice(0, k).map((q) => q[1]), R = P.slice(k + 1).filter((q) => q[0] < 0.92).map((q) => q[1]); if (!R.length) continue;
    if (!out.includes('pinched') && p[1] < 0.72 * Math.max(...L) && p[1] < 0.72 * Math.max(...R) && p[1] <= Math.min(P[k - 1][1], P[k + 1][1])) out.push('pinched');
    if (!out.includes('swollen') && p[1] > 1.2 * Math.min(...L) && p[1] > 1.2 * Math.min(...R) && p[1] >= Math.max(P[k - 1][1], P[k + 1][1])) out.push('swollen');
  }
  if (!out.length) { const end = near(P, 1)[1] / Math.max(1e-6, P[0][1]); out.push(end < 0.2 ? 'fine-tipped' : end > 0.8 ? 'even thickness' : 'gently tapering'); }
  return out.slice(0, 2);
}
function describeShape(v) { const t = Math.abs(curveTurning(v, 64).most); return [t > 5.4 ? 'looped tips' : t > 2.5 ? 'curled tips' : t > 0.8 ? 'hooked tips' : 'bent strands']; }
function describeLift(v, base) {
  const b = Array.isArray(base) ? base : LBUNDLE_DEFAULTS.liftRamp, dt = rampAt(v, 0.9) - rampAt(b, 0.9), dm = rampAt(v, 0.5) - rampAt(b, 0.5);
  return [Math.abs(dm) > Math.abs(dt) ? (dm > 0 ? 'lifted middles' : 'sagging middles') : dt > 0 ? 'lifted tips' : 'drooping tips'];
}
Object.assign(LBUNDLE_WORDS, {
  tendrilProfile: { type: 'curve', plain: 'thickness', group: 'tendril', main: 13, when: { canopy: 'none' }, describe: describeProfile,
    words: 'Each strand\'s thickness from root (left) to tip (right), times its natural taper; it grows fast as you raise a point (three times as high is nine times as thick). Raise a point for a swelling, lower one for a pinch; pull the end out and back over itself for a bulb that overhangs.',
    curve: { kind: 'path', title: 'thickness', x: [0, 1], y: [0, 3], min: 2, max: 12, axis: false, axes: ['root', 'tip'] } },
  tendrilSection: { type: 'curve', plain: 'cross-section', group: 'tendril', main: 13.5, when: { canopy: 'none' }, describe: describeSection,
    words: 'A strand cut across: round, a flat ribbon, ribbed or fluted. The outline is closed; it may fold back over itself.',
    curve: { kind: 'path', closed: true, title: 'cross-section', x: [-1.6, 1.6], y: [-1.1, 1.1], min: 3, max: 16, height: 218, axis: true, axes: ['', ''] } },
  tendrilShape: { type: 'curve', plain: 'shape', group: 'tendril', main: 14, when: { canopy: 'none' }, describe: describeShape,
    words: 'Each strand seen from the side, added as a bend: a hook, a curl or a loop near the tip. Up curls it outward, down curls it in; the line may cross itself.',
    curve: { kind: 'path', title: 'shape', x: [0, 1], y: [-0.35, 0.35], min: 2, max: 12, height: 222, axis: false, axes: ['root', 'tip'] } },
  liftRamp: { type: 'curve', plain: 'lift along', group: 'tendril', main: 14.5, when: { canopy: 'none' }, describe: describeLift,
    words: 'How much of the lift each part of a strand takes, root to tip; the lift slider sets how much lift there is.',
    curve: { kind: 'ramp', title: 'lift along', x: [0, 1], y: [-0.5, 1.5], min: 2, max: 10, axes: ['root', 'tip'] } },
  thickProfile: { type: 'curve', plain: 'thickness, root to tip', group: 'branching', describe: describeSystem,
    words: 'The whole thing\'s thickness from the root of the foot (left) to every tip (right), as a share of the root\'s: the trunk, every branch and every tip follow this one curve, each path from the foot to a tip taking all of it, so a fork never steps. Raise a point for a swelling, lower one for a pinch; pull the end out and back over itself for a bulb that overhangs. The flow vs profile slider sets how much it leads.',
    curve: { kind: 'path', title: 'thickness, root to tip', x: [0, 1], y: [0, 2], min: 2, max: 12, axis: false, axes: ['root', 'tip'] } },
});
/** the ribbon's width curve in words (a share of the widest, so only its shape counts) */
function describeWidth(v) {
  const P = sampleCurve(v, 12), ys = P.map((p) => p[1]), top = Math.max(...ys, 1e-6), at = P.find((p) => p[1] >= 0.5 * top)?.[0] ?? 0, tip = near(P, 1)[1] / top, body = P.filter((p) => p[0] > 0.4 && p[0] < 0.85).map((p) => p[1] / top);
  const even = body.length && Math.min(...body) > 0.8;
  return [at > 0.45 ? 'long stipes' : at < 0.12 ? 'blades from the foot' : even ? 'strap blades' : 'broad blades', tip > 0.6 ? 'blunt tips' : 'tapering tips'].slice(0, 2);
}
const RIB = { group: 'ribbon', when: { canopy: 'none' } };
Object.assign(LBUNDLE_WORDS, {
  ribbonWidth: { ...RIB, off: 0, plain: 'width', words: 'how wide each strand spreads into a flat blade (m, half the width at its widest); 0 keeps the drawn cut as it is', range: [0.008, 0.3], up: 'broad blades', down: 'narrow blades' },
  ribbonProfile: { ...RIB, type: 'curve', plain: 'width, root to tip', describe: describeWidth,
    words: 'Each blade\'s width from the foot (left) to its tip (right), as a share of the width slider: low at the left for a narrow stipe, then up into a broad blade, down at the right for a tapering tip.',
    curve: { kind: 'path', title: 'width, root to tip', x: [0, 1], y: [0, 1.4], min: 2, max: 12, axis: false, axes: ['root', 'tip'] } },
  ribbonTwist: { ...RIB, plain: 'twist', words: 'how far each blade turns about its own length (degrees a metre), so it spirals gently', range: [0, 360], up: 'spiralling', down: 'flat-lying' },
  ruffle: { ...RIB, plain: 'ruffle', words: 'how far the blade\'s edges ripple in waves, as a share of its width; stronger toward the tip', range: [0, 0.6], up: 'ruffled edges', down: 'smooth edges' },
  ruffleFreq: { ...RIB, plain: 'ruffle waves', words: 'how many waves the edge makes a metre', range: [1, 16], up: 'fine frills', down: 'long waves' },
  ruffleTip: { ...RIB, plain: 'ruffle toward tip', words: 'how much more the edges ruffle toward the tip than near the stipe', range: [0, 3], up: 'frilled tips', down: 'ruffled throughout' },
  bladder: { ...RIB, off: 0, plain: 'gas bladders', words: 'small floats where each blade meets its stipe (m, their radius); 0 none', range: [0.005, 0.04], up: 'big bladders', down: 'small bladders' },
  current: { plain: 'current', words: 'a current against the float: the strands lean and stream with it', range: [0, 1], group: 'flow', when: { canopy: 'none' }, up: 'streaming', down: 'still water' },
  currentDir: { plain: 'current direction', words: 'where the current flows to (degrees round the foot)', range: [0, 360], group: 'flow', when: { canopy: 'none' }, up: 'current turned', down: 'current turned' },
  swayWave: { plain: 'sway wave', words: 'how far the sway travels along each strand as a wave (radians from foot to tip); 0 the whole strand moves together', range: [0, 10], group: 'flow', live: true, when: { canopy: 'none' }, up: 'rippling', down: 'swaying as one' },
  bed: { plain: 'bed', words: 'how many clusters grow together as a bed (drawn as copies of this one, each turned and sized its own way)', range: [1, 40], int: true, group: 'cluster', live: true, when: { canopy: 'none' }, up: 'a wide bed', down: 'one cluster' },
  bedSpread: { plain: 'bed size', words: 'the radius of the bed the clusters stand in (m)', range: [0.3, 6], group: 'cluster', live: true, when: { canopy: 'none' }, up: 'spread bed', down: 'close bed' },
  // THE FLAME
  fanFlat: { off: 0, plain: 'flat fan', words: 'how far the strands\' facings are drawn into one plane, so the bundle fans out like a hand of cards or a flame seen from the front; 0 all round', range: [0, 1], group: 'branching', when: { canopy: 'none' }, up: 'flat fan', down: 'all round' },
  bendSpread: { off: 0, plain: 'bend mix', words: 'how much the strands differ in how far they bend out: some stand upright in the middle, others lean far out', range: [0, 1], group: 'branching', when: { canopy: 'none' }, up: 'flaring', down: 'even bend' },
  bendShort: { off: 0, plain: 'outer ones shorter', words: 'the farther a strand bends out, the shorter it is, so the middle stands tallest', range: [0, 0.8], group: 'branching', when: { canopy: 'none' }, up: 'tall middle', down: 'even lengths' },
  arcOut: { off: 0, plain: 'arc over', words: 'how far the outer strands keep turning outward along their length (degrees), so they arc over and down; the upright ones stay up', range: [0, 160], group: 'flow', when: { canopy: 'none' }, up: 'arching', down: 'straight-leaning' },
  waveGrow: { off: 0, plain: 'S toward the tip', words: 'how much the S-curl grows along each strand: low, the whole strand swings; high, the foot rises straight and the tip swings most, like a flame', range: [0, 1], group: 'flow', when: { canopy: 'none' }, up: 'flickering tips', down: 'even S' },
  waveFreq: { off: 0, plain: 'S waves', words: 'how many S-swings each strand makes along its length; 0 or 1 one full S', range: [0.5, 3], group: 'flow', when: { canopy: 'none' }, up: 'wavier', down: 'longer swings' },
  ribbonFace: { ...RIB, off: 0, plain: 'face the bend', words: 'how far each blade spreads in its own bend plane, so it sweeps like a flame and shows its face from the front instead of its edge', range: [0, 1], up: 'sweeping blades', down: 'edge-on blades' },
  ribbonTaper: { ...RIB, off: 0, plain: 'taper', words: 'the share of each blade, from its tip, that narrows to a long sharp point', range: [0.05, 0.9], up: 'long points', down: 'blunt tips' },
});
flagNoRandom(LBUNDLE_WORDS, 'coral');   /* the heavy-rebuild knobs are left alone by Randomize (norandom.js) */
/** the groups in the order a panel shows them */
export const LBUNDLE_GROUPS = [['trunk', 'Trunk'], ['branching', 'Branching'], ['flow', 'Flow'], ['fan', 'Flow lines'], ['canopy', 'Crown'], ['optimise', 'Optimise'],['tendril', 'Strands'], ['ribbon', 'Ribbon'], ['cluster', 'Cluster'], ['seed', 'Seed']];

// FLOW LINES: one trunk splitting in two again and again to one top line, swept as tubes, bent along a drawn profile, copied on a ring
const FAN_ON = { when: { flow: '1' }, group: 'fan' };
Object.assign(LBUNDLE_WORDS, {
  flow: { plain: 'flow lines', words: 'a flat system of lines (one trunk, S-curve forks, every tip on one top line) swept as tubes, bent along the drawn profile and copied round a ring; it replaces the tree\'s own branching', type: 'choice', options: [['0', 'Off'], ['1', 'On']], group: 'fan', main: 1, named: { 0: 'branching as a tree', 1: 'flowing lines' } },
  flowDepth: { ...FAN_ON, plain: 'forks deep', words: 'how many levels of forks, 4 or 5 like the drawing; each level doubles the lines', range: [1, 6] },
  flowTrunk: { ...FAN_ON, plain: 'trunk share', words: 'how much of the height is one single trunk before the first fork', range: [0.1, 0.7] },
  flowAspect: { ...FAN_ON, plain: 'width', words: 'how wide the flat system is against its height; on a ring this is the wedge each copy fills', range: [0.3, 1.6] },
  flowSplit: { ...FAN_ON, plain: 'uneven forks', words: 'how often a fork splits unevenly (one arm carrying more lines than the other)', range: [0, 0.8] },
  flowLean: { ...FAN_ON, plain: 'lean up', words: 'how soon each branch turns to point up at the top line', range: [0, 1] },
  flowTangent: { ...FAN_ON, plain: 'S-curve', words: 'how strongly each branch swings (the handle length of its S-curve)', range: [0.6, 1.8] },
  flowJitter: { ...FAN_ON, plain: 'irregular', words: 'how much the tips and forks stray from an even spacing', range: [0, 0.8] },
  flowStep: { ...FAN_ON, plain: 'sample step', words: 'the distance between the points of a line (m); smaller is smoother and heavier', range: [0.02, 0.05] },
  flowSides: { ...FAN_ON, plain: 'tube sides', words: 'the sides of each tube are twice this plus one (3 gives 6 sides)', range: [3, 5], step: 2 },
  bendSize: { ...FAN_ON, plain: 'bend size', words: 'the height of the bend profile box (m); the flat system\'s height runs along the profile\'s length', range: [0.5, 5] },
  bendProfile: { ...FAN_ON, type: 'curve', plain: 'bend profile', words: 'The side view every copy is bent along: height up, outward to the right. Draw the hook of the drawing, an S, a wave crest or a straight stem; the lines keep their width across it.',
    curve: { kind: 'path', title: 'bend profile', x: [0, 0.7], y: [0, 1.1], min: 2, max: 24, height: 230, axis: false, axes: ['out', 'up'] }, presets: BEND_PROFILES },
  widthProfile: { ...FAN_ON, type: 'curve', plain: 'width profile', words: 'How thick the lines are from the foot (left) to the top (right), times the pipe rule (the two arms\' areas add up to the stem\'s).',
    curve: { kind: 'ramp', title: 'width profile', x: [0, 1], y: [0.1, 1.5], min: 2, max: 10, axes: ['foot', 'top'] }, presets: WIDTH_PROFILES },
  flowCover: { ...FAN_ON, plain: 'ring cover', words: 'how much of its wedge of the ring each copy fills', range: [0.5, 1] },
  flowRoom: { ...FAN_ON, plain: 'stem room', words: 'how wide the stem grows where lines multiply so they all have room', range: [2, 8] },
  flowTwist: { ...FAN_ON, plain: 'twist', words: 'how far the copies twist round the axis per metre of height (rad)', range: [-2, 2] },
  rimWave: { ...FAN_ON, plain: 'rim wave', words: 'how much the rim height ripples round the ring (share of the height)', range: [0, 0.15] },
  rimWaves: { ...FAN_ON, plain: 'rim waves', words: 'how many ripples run round the rim', range: [1, 12], step: 1 },
  resolve: { ...FAN_ON, plain: 'where lines cross', words: 'what happens where two lines touch (in one copy or between copies): Remove cuts the later line short before it touches, with its branches beyond; Connect welds it into the other as a smooth confluence; None leaves them', type: 'choice', options: [['remove', 'Remove'], ['connect', 'Connect'], ['none', 'None']], main: 1.2 },
  resolveGap: { ...FAN_ON, plain: 'clearance', words: 'the gap kept between two tubes before they count as touching (m)', range: [0, 0.004] },
  skin: { ...FAN_ON, plain: 'membrane', words: 'a thin skin between neighbouring lines (and across copies) with the lines standing proud; built after the lines that cross are resolved', type: 'choice', options: [['0', 'Off'], ['1', 'On']], main: 1.4 },
  skinThick: { when: { flow: '1', skin: '1' }, group: 'fan', plain: 'skin thickness', words: 'the membrane\'s thickness (m); well under the vein radius so the veins stand out', range: [0.0001, 0.003] },
  skinFrom: { when: { flow: '1', skin: '1' }, group: 'fan', plain: 'skin reaches down', words: 'how far down the skin reaches, as a share of the height (0 is to the foot)', range: [0, 0.9] },
  capBulge: { when: { flow: '1', skin: '1' }, group: 'fan', plain: 'dome over the stem', words: 'how far the closed dome over the stem\'s top rises (a share of the stem radius)', range: [0, 0.6] },
});

/**
 * HOW IT'S BUILT, as steps (for the map's node view: a node per step, its knobs in the panel). ins: the steps it takes.
 */
export const LBUNDLE_STEPS = [
  { id: 'flat', title: 'One flat L-system', words: 'a long trunk line, then a fan of branches splitting again and again, each child shorter, turned apart, curling', ins: [], keys: ['depth', 'limbs', 'fan', 'spread', 'ratio', 'limbLen', 'third', 'curl', 'flat', 'forkBlend', 'peel', 'lift', 'arcOut', 'waveGrow', 'waveFreq', 'seed'] },
  { id: 'bend', title: 'Bent at the first joint', words: 'the fan tilted outward from the vertical', ins: ['flat'], keys: ['bend', 'bendSpread', 'bendShort'] },
  { id: 'copy', title: 'Copied round a ring', words: 'many copies on a circle, each its own seed and size, facing out', ins: ['bend'], keys: ['count', 'ring', 'scaleJitter', 'fanFlat'] },
  { id: 'trunk', title: 'The braided trunk', words: 'the copies\' trunk lines leaned, S-curved, twisted and drifting; roots converging; leaders running side by side then parting', ins: ['copy'], keys: ['trunk', 'lean', 'sCurve', 'twist', 'drift', 'leaders', 'leaderGap', 'leaderAt', 'leaderRun', 'leaderSpread', 'roots', 'rootSpread'] },
  { id: 'wind', title: 'Lift and settle', words: 'a slow upward wind, settled like cloth; or the float against the weight, leaning with a current', ins: ['trunk'], keys: ['wind', 'windSwirl', 'current', 'currentDir', 'join', 'liftRamp', 'tendrilShape'] },
  { id: 'sweep', title: 'Swept tubes', words: 'every line a tube by the pipe model (thick trunk, hair-fine tips) or one drawn thickness from the root to every tip, forks seamless; bare strands take the drawn cut, or spread into flat ribbons that twist and ruffle', ins: ['wind'], keys: ['rTip', 'pipe', 'seamJoin', 'thickMix', 'thickProfile', 'tendrilProfile', 'tendrilSection', 'ribbonWidth', 'ribbonProfile', 'ribbonTwist', 'ruffle', 'ruffleFreq', 'ruffleTip', 'ribbonFace', 'ribbonTaper', 'bladder'] },
  { id: 'base', title: 'Melted foot', words: 'the strands below the merge height and pillow lumps melted by the field into one flaring base', ins: ['trunk'], keys: ['mergeH', 'flare'] },
  { id: 'crown', title: 'Crown', words: 'lace cards, melted pillows, or bare ends', ins: ['wind'], keys: ['canopy', 'cardScale', 'tipCards', 'crownMode', 'twigTo', 'twigThick', 'twigCount', 'clusterDensity', 'clusterFrom', 'clusterScaleMin', 'clusterScaleMax', 'clusterGrow', 'clusterThick', 'clusterTone', 'clusterVariants', 'laceTris', 'laceSheet', 'laceTube', 'tipBall', 'tipBallShare', 'tipBallJitter', 'tipBlend', 'pillowBig', 'pillowLift', 'pillowDroop', 'pillowCurl', 'pillowDilate'] },
  { id: 'cluster', title: 'Cluster', words: 'several bundles at different heights and leans, their feet fused', ins: ['sweep', 'base', 'crown'], keys: ['trunks', 'clusterSpread', 'clusterHeight', 'clusterLean', 'clusterScale', 'clusterLumps', 'bed', 'bedSpread'] },
];

/** the knobs inside their safe ranges (integers rounded, choices kept to their options); knobs without words pass as they are */
export function lbundleValidate(k = {}) {
  const out = { ...k };
  for (const [key, w] of Object.entries(LBUNDLE_WORDS)) {
    if (!(key in out)) continue;
    if (w.type === 'choice') { if (!w.options.some(([v]) => v === out[key])) out[key] = w.options[0][0]; continue; }
    if (w.type === 'curve') { const c = clampCurve(out[key], w.curve); if (c.length >= (w.curve.min ?? 2)) out[key] = c; else delete out[key]; continue; }   // a drawn curve: its points kept inside the drawing
    const v = +out[key]; if (!Number.isFinite(v)) { delete out[key]; continue; }
    if (w.off !== undefined && v === w.off) { out[key] = v; continue; }   // a knob's "off" value may sit outside its range (tipBall 0: no balls, or the crown's own default)
    const rg = w.wide && [].concat(w.wide.if).some((q) => +out[q] > 0) ? w.wide.range : w.range;   // a wider range while another knob is on (the flame's short foot: every older preset and save keeps the old one)
    out[key] = w.int ? Math.round(clamp(v, rg[0], rg[1])) : clamp(v, rg[0], rg[1]);
  }
  return out;
}

/**
 * A LIGHT PREVIEW of the same knobs, for live dragging (about 100 to 300 ms a build): fewer copies, one split less, coarse fields, few smoothing passes, thin tubes. `holding`: the
 * knob being dragged keeps its own value (dragging the copies or the depth shows them as they will be).
 */
export function lbundlePreview(k = {}, holding = null) {
  const K = { ...LBUNDLE_DEFAULTS, ...k }, cl = Math.max(1, Math.round(K.trunks ?? 1)), o = { ...k, lod: 1, sides: 4, trunkPts: 24, cells: 36, pillowCells: 44, windIter: 1, smooth: 1, pillowSmooth: 0,
    lumps: Math.min(8, K.lumps), clusterLumps: Math.min(6, K.clusterLumps), count: Math.max(Math.min(5, Math.round(K.count)), Math.round(K.count * (cl > 2 ? 0.4 : 0.55))),
    depth: Math.max(Math.min(3, Math.round(K.depth)), Math.round(K.depth) - 1) };   // a single strand, or one that never splits, previews as itself (never five strands, never forked)
  if (K.canopy === 'pillows') o.pillowTubeTo = Math.min(3, K.pillowTubeTo || 3);
  if (holding && holding in k) o[holding] = k[holding];
  return o;
}

/*
 * PRESETS of the bundle, with words for the planner.
 * Shape only; the colours are the studio's look.
 */
// the trees' own slider ranges (the tendrils widened the shared ones: longer, thicker, fewer, floating down too)
const TREE_PANEL = { knobs: { count: { range: [1, 36] }, limbLen: { range: [0.3, 1.6] }, depth: { range: [3, 8] }, rTip: { range: [0.001, 0.007] }, wind: { range: [0, 4] } } };
export const LBUNDLE_PRESETS = {
  "coral tree": {"words":"a coral tree: a braided leaning trunk on two roots splitting into three close leaders, fans of curved forks lifted by a slow wind, the crown's masses a fine lacy dendritic net, coral paling at the tips","component":"component-coral-tree-bundle","look":{"trunkTint":"#6f8f8a","crownTint":"#e9806d"},"panel":{"knobs":{"count":{"range":[1,36]},"limbLen":{"range":[0.3,1.6]},"depth":{"range":[3,8]},"rTip":{"range":[0.001,0.007]},"wind":{"range":[0,4]}}},"knobs":{"count":25,"ring":0.145,"scaleJitter":0.159,"trunk":2.269,"trunkJitter":0.22,"fan":67.803,"spread":14,"ratio":0.584,"limbLen":0.961,"third":0.497,"flat":0.278,"bend":32.504,"rTip":0.004,"pipe":2.8,"lean":0.563,"sCurve":0.2,"twist":2.431,"roots":2,"rootSpread":0.377,"join":0.018,"joinChance":0.328,"canopy":"cards","tubeTo":2,"forkBlend":0.6,"peel":0.75,"wind":0.3,"leaders":3,"leaderAt":0.364,"leaderRun":0.259,"leaderSpread":10.652,"cardLayers":3,"cardScale":1.9,"cardAspect":1.138,"cardBend":0.309,"puff":0.45,"masses":7,"cardDepth":5,"cardFan":102.016,"tipCards":0.95,"tipCardSize":0.7,"cardNet":"net","netMinLen":0.03,"netCurl":11.298,"netJoin":0.02,"cardLine":0.003,"limbCards":8,"limbCardScale":1.1,"cardFollow":0.692,"avoid":"1"}},
  "tendrils": {"words":"a tuft of tendrils: a smooth fused foot, then long soft strands that split only a few times, flowing in S-curls with hooks at their ends, floated up as if under water","component":"component-coral-tree-bundle","look":{"trunkTint":"#7f9c94","crownTint":"#ef9a84"},"knobs":{"canopy":"none","count":12,"trunk":0.28,"trunkPts":30,"ring":0.075,"scaleJitter":0.25,"trunkJitter":0.1,"limbs":1,"limbLen":1.5,"limbSeg":12,"seg":9,"depth":3,"third":0.25,"ratio":0.82,"fan":40,"bend":34,"bendJitter":12,"spread":24,"curl":5,"wave":34,"flat":0.45,"lift":0.04,"forkBlend":1,"peel":0.9,"wind":0.3,"flex":0.75,"windSteps":4,"windIter":6,"windSwirl":0.15,"rTip":0.006,"pipe":2,"trunkSwell":1.25,"coarseLevel":4,"lean":0,"sCurve":0,"twist":0.6,"drift":0.12,"mergeH":0.2,"flare":0.7,"flareH":0.1,"lumps":0,"blend":0.014,"fieldSmooth":2,"spacing":0.04,"smooth":4,"sway":0.5,"tendrilShape":[[0,0],[0.62,0],[0.86,0.05],[0.96,0.15],[0.94,0.24]],"seamJoin":1,"thickMix":0.75,"thickProfile":[[0,1],[0.35,0.62],[1,0.22]],"avoid":"1"},"panel":{"main":["count","limbLen","depth","curl","wave","flex","wind","sway","rTip","pipe","thickMix","mergeH","thickProfile","tendrilSection","tendrilShape","liftRamp","trunkTint","crownTint"],"hide":["canopy","trunks","clusterSpread","clusterHeight","clusterLean","clusterScale","clusterLumps","leaders","leaderGap","leaderAt","leaderRun","leaderSpread","roots","rootSpread","trunk","lean","sCurve","limbs","cardScale","tipCards","tendrilProfile"],"knobs":{"count":{"plain":"strands","words":"how many strands rise from the foot; 1 is a single tendril","range":[1,24],"up":"many strands","down":"few strands"},"limbLen":{"plain":"length","words":"how far a strand runs before it first splits (m); its branches run nearly as far again","range":[0.6,2.4],"up":"long","down":"short"},"depth":{"plain":"generations","words":"how many generations a strand grows: 1 never splits, 2 splits once, 5 splits four times","range":[1,5],"up":"more forked","down":"less forked"},"curl":{"plain":"curl","words":"how much each strand curls one way as it goes (degrees a step)","range":[0,16],"up":"curling","down":"straight-running"},"wind":{"plain":"float","words":"the balance of lift against weight: up, the strands rise and arc like an anemone or kelp; down, they droop like a willow","range":[-1,1],"up":"rising","down":"drooping"},"rTip":{"plain":"thickness","words":"how thick the strands are: the radius their tips would have by the flow (m); the foot and the thickness curve scale from it","range":[0.002,0.014],"up":"thick","down":"fine"},"pipe":{"plain":"taper","words":"how fast the strands thin toward the tips: higher keeps them thick further out","range":[1.6,3],"up":"even","down":"tapering"},"mergeH":{"plain":"foot","words":"the height of the fused foot the strands rise from (m)","range":[0.05,0.5],"up":"tall foot","down":"low foot"},"thickMix":{"group":"tendril"},"thickProfile":{"group":"tendril"},"seamJoin":{"group":"tendril"}}}},
  "seaweed ribbons": {"words":"seaweed ribbons: long flat kelp blades rising from one small holdfast, each a narrow stipe widening into a broad blade that tapers at the tip, the edges ruffled, twisting gently, floated up and streaming in a slow current, thin enough for light to glow through","component":"component-coral-tree-bundle","look":{"trunkTint":"#6e6d3f","crownTint":"#93ad8c","tipTint":"#eee7d2","tipFrom":0.8,"sheer":0.65,"gloss":0.5,"midrib":0.35},"knobs":{"canopy":"none","count":7,"trunk":0.4,"trunkPts":16,"ring":0.04,"scaleJitter":0.3,"trunkJitter":0.25,"limbs":1,"limbLen":1.4,"limbSeg":16,"seg":12,"depth":1,"third":0,"ratio":0.8,"fan":34,"bend":20,"bendJitter":14,"spread":18,"curl":2,"wave":16,"flat":0.5,"lift":0.02,"forkBlend":1,"peel":0.9,"wind":0.75,"flex":0.85,"windSteps":4,"windIter":6,"windSwirl":0.05,"current":0.35,"currentDir":0,"rTip":0.004,"pipe":2,"trunkSwell":1.2,"coarseLevel":4,"lean":0,"sCurve":0,"twist":0.4,"drift":0.1,"mergeH":0.07,"flare":1.4,"flareH":0.03,"lumps":7,"lumpR":0.018,"blend":0.01,"fieldSmooth":2,"spacing":0.03,"smooth":4,"sway":0.6,"swayWave":4.5,"seamJoin":1,"thickMix":0.85,"thickProfile":[[0,1],[0.25,0.55],[0.4,0.32],[1,0.2]],"tendrilSection":[[1.5,0],[1,0.08],[0.5,0.11],[0,0.12],[-0.5,0.11],[-1,0.08],[-1.5,0],[-1,-0.08],[-0.5,-0.11],[0,-0.12],[0.5,-0.11],[1,-0.08]],"ribbonWidth":0.045,"ribbonProfile":[[0,0.1],[0.18,0.15],[0.32,0.85],[0.55,1],[0.86,0.75],[1,0.08]],"ribbonTwist":45,"ruffle":0.24,"ruffleFreq":6,"ruffleTip":1.2,"bladder":0,"avoid":"1"},"panel":{"main":["count","limbLen","ribbonWidth","ruffle","ribbonTwist","wind","current","sway","ribbonProfile","thickProfile","tendrilShape","trunkTint","crownTint","tipTint","sheer"],"hide":["canopy","trunks","clusterSpread","clusterHeight","clusterLean","clusterScale","clusterLumps","leaders","leaderGap","leaderAt","leaderRun","leaderSpread","roots","rootSpread","trunk","lean","sCurve","limbs","cardScale","tipCards","tendrilProfile","join","peel","forkBlend","third","spread","fan","liftRamp","pipe"],"knobs":{"count":{"plain":"strands","words":"how many blades rise from the holdfast; 1 is a single blade","range":[1,24],"up":"many blades","down":"few blades"},"limbLen":{"plain":"height","words":"how tall the blades grow (m)","range":[0.4,6],"up":"tall","down":"short"},"depth":{"plain":"forks","words":"how many times a blade splits: 1 never (kelp), 2 or 3 for forked weeds","range":[1,4],"up":"forked","down":"single blades"},"wind":{"plain":"float","words":"the balance of lift against weight: up, the blades rise and stream; down, they lie and drape","range":[-1,1],"up":"rising","down":"lying"},"rTip":{"plain":"thickness","words":"how thick the blades are (m); the stipe and the thickness curve scale from it","range":[0.0015,0.01],"up":"fleshy","down":"paper-thin"},"mergeH":{"plain":"holdfast","words":"the height of the holdfast the blades rise from (m)","range":[0.02,0.3],"up":"tall holdfast","down":"low holdfast"},"tendrilShape":{"plain":"side shape","words":"Each blade seen from the side, added as a bend: a hook, a curl or a loop near the tip. Up curls it outward, down curls it in."},"thickMix":{"group":"ribbon"},"thickProfile":{"group":"ribbon","plain":"thickness, root to tip"},"seamJoin":{"group":"ribbon"},"tendrilSection":{"group":"ribbon"}}}},
  "seaweed ribbons, peach": {"words":"peach seaweed ribbons: the same ruffled kelp blades in the coral palette, a warm brown stipe, peach blades paling to ivory tips","component":"component-coral-tree-bundle","look":{"trunkTint":"#8b6a4c","crownTint":"#eda487","tipTint":"#f7e9da","tipFrom":0.78,"sheer":0.7,"gloss":0.45,"midrib":0.3},"knobs":{"canopy":"none","count":7,"trunk":0.4,"trunkPts":16,"ring":0.04,"scaleJitter":0.3,"trunkJitter":0.25,"limbs":1,"limbLen":1.4,"limbSeg":16,"seg":12,"depth":1,"third":0,"ratio":0.8,"fan":34,"bend":20,"bendJitter":14,"spread":18,"curl":2,"wave":16,"flat":0.5,"lift":0.02,"forkBlend":1,"peel":0.9,"wind":0.75,"flex":0.85,"windSteps":4,"windIter":6,"windSwirl":0.05,"current":0.35,"currentDir":0,"rTip":0.004,"pipe":2,"trunkSwell":1.2,"coarseLevel":4,"lean":0,"sCurve":0,"twist":0.4,"drift":0.1,"mergeH":0.07,"flare":1.4,"flareH":0.03,"lumps":7,"lumpR":0.018,"blend":0.01,"fieldSmooth":2,"spacing":0.03,"smooth":4,"sway":0.6,"swayWave":4.5,"seamJoin":1,"thickMix":0.85,"thickProfile":[[0,1],[0.25,0.55],[0.4,0.32],[1,0.2]],"tendrilSection":[[1.5,0],[1,0.08],[0.5,0.11],[0,0.12],[-0.5,0.11],[-1,0.08],[-1.5,0],[-1,-0.08],[-0.5,-0.11],[0,-0.12],[0.5,-0.11],[1,-0.08]],"ribbonWidth":0.045,"ribbonProfile":[[0,0.1],[0.18,0.15],[0.32,0.85],[0.55,1],[0.86,0.75],[1,0.08]],"ribbonTwist":45,"ruffle":0.24,"ruffleFreq":6,"ruffleTip":1.2,"bladder":0,"avoid":"1"},"panel":{"main":["count","limbLen","ribbonWidth","ruffle","ribbonTwist","wind","current","sway","ribbonProfile","thickProfile","tendrilShape","trunkTint","crownTint","tipTint","sheer"],"hide":["canopy","trunks","clusterSpread","clusterHeight","clusterLean","clusterScale","clusterLumps","leaders","leaderGap","leaderAt","leaderRun","leaderSpread","roots","rootSpread","trunk","lean","sCurve","limbs","cardScale","tipCards","tendrilProfile","join","peel","forkBlend","third","spread","fan","liftRamp","pipe"],"knobs":{"count":{"plain":"strands","words":"how many blades rise from the holdfast; 1 is a single blade","range":[1,24],"up":"many blades","down":"few blades"},"limbLen":{"plain":"height","words":"how tall the blades grow (m)","range":[0.4,6],"up":"tall","down":"short"},"depth":{"plain":"forks","words":"how many times a blade splits: 1 never (kelp), 2 or 3 for forked weeds","range":[1,4],"up":"forked","down":"single blades"},"wind":{"plain":"float","words":"the balance of lift against weight: up, the blades rise and stream; down, they lie and drape","range":[-1,1],"up":"rising","down":"lying"},"rTip":{"plain":"thickness","words":"how thick the blades are (m); the stipe and the thickness curve scale from it","range":[0.0015,0.01],"up":"fleshy","down":"paper-thin"},"mergeH":{"plain":"holdfast","words":"the height of the holdfast the blades rise from (m)","range":[0.02,0.3],"up":"tall holdfast","down":"low holdfast"},"tendrilShape":{"plain":"side shape","words":"Each blade seen from the side, added as a bend: a hook, a curl or a loop near the tip. Up curls it outward, down curls it in."},"thickMix":{"group":"ribbon"},"thickProfile":{"group":"ribbon","plain":"thickness, root to tip"},"seamJoin":{"group":"ribbon"},"tendrilSection":{"group":"ribbon"}}}},
  "seaweed, pearl flame": {"words":"pearl seaweed like a flame: a dozen long nacre blades rising from a tight foot, fanning out in strong S-curves with long sharp curling points, ivory and blue-grey blades alternating, pearlescent glints, a thin gold rim and fine grooves along each blade","component":"component-coral-tree-bundle","look":{"pearl":"1","roleMix":0.5,"tintA":"#ecd9c6","tintB":"#6d7d8c","goldRim":1,"grooves":2,"irid":1,"sheer":0.3,"tipTint":"#f7e9da","tipFrom":0.9,"trunkTint":"#8d99a3","crownTint":"#eadccb"},"knobs":{"canopy":"none","count":13,"trunk":0.1,"trunkPts":16,"ring":0.026,"scaleJitter":0.12,"trunkJitter":0.15,"limbs":1,"limbLen":1.3,"limbSeg":20,"seg":16,"depth":1,"third":0,"ratio":0.8,"fan":30,"bend":45,"bendJitter":5,"bendSpread":0.95,"bendShort":0.45,"arcOut":35,"spread":18,"curl":3,"wave":100,"waveGrow":0.9,"waveFreq":1.6,"flat":0.12,"lift":0,"forkBlend":1,"peel":0.15,"wind":0,"flex":-1,"windSteps":1,"current":0,"rTip":0.003,"pipe":2,"trunkSwell":1.1,"coarseLevel":4,"lean":0,"sCurve":0,"twist":0,"drift":0.05,"mergeH":0,"flare":0,"flareH":0.03,"lumps":0,"blend":0.01,"fieldSmooth":2,"spacing":0.02,"smooth":4,"sway":0.3,"swayWave":3,"seamJoin":1,"thickMix":0.85,"thickProfile":[[0,1],[0.3,0.8],[1,0.45]],"tendrilSection":[[1.5,0],[1,0.08],[0.5,0.11],[0,0.12],[-0.5,0.11],[-1,0.08],[-1.5,0],[-1,-0.08],[-0.5,-0.11],[0,-0.12],[0.5,-0.11],[1,-0.08]],"ribbonWidth":0.07,"ribbonProfile":[[0,0.3],[0.14,0.45],[0.4,0.95],[0.62,1],[0.82,0.85],[1,0.7]],"ribbonTaper":0.4,"ribbonTwist":30,"ruffle":0,"ribbonFace":1,"fanFlat":0.7,"bladder":0,"avoid":"1"},"panel":{"main":["count","limbLen","ribbonWidth","ribbonTaper","wave","bend","ribbonTwist","grooves","goldRim","irid","roleMix","tintA","tintB","sway","ribbonProfile"],"hide":["canopy","trunks","clusterSpread","clusterHeight","clusterLean","clusterScale","clusterLumps","leaders","leaderGap","leaderAt","leaderRun","leaderSpread","roots","rootSpread","trunk","lean","sCurve","limbs","cardScale","tipCards","tendrilProfile","join","third","fan","liftRamp","pipe","tendrilShape","mergeH","flare","current","currentDir","wind","flex","ruffle","ruffleFreq","ruffleTip","trunkTint","crownTint","tipTint","gloss","midrib"],"knobs":{"count":{"plain":"blades","words":"how many blades rise from the foot","range":[3,24],"up":"more blades","down":"fewer blades"},"limbLen":{"plain":"length","words":"how long each blade runs (m), so how tall it stands","range":[0.5,6],"up":"long","down":"short"},"ribbonWidth":{"plain":"width","words":"how wide each blade is at its widest (m, half the width)","range":[0.02,0.16],"up":"wide blades","down":"narrow blades"},"wave":{"plain":"S-curve","words":"how far each blade swings one way then the other along its length, most toward the tip, like a flame","range":[0,160],"up":"flickering","down":"straight"},"bend":{"plain":"spread","words":"how far the outer blades lean out from the upright middle (degrees)","range":[0,70],"up":"spreading","down":"gathered"},"ribbonTwist":{"plain":"twist","words":"how far each blade turns about its own length (degrees a metre), showing front and back","range":[0,180],"up":"twisting","down":"flat"},"depth":{"plain":"forks","words":"how many times a blade splits: 1 never","range":[1,3],"up":"forked","down":"single blades"},"trunk":{"range":[0.05,0.6]},"ring":{"range":[0.005,0.08]},"thickMix":{"group":"ribbon"},"thickProfile":{"group":"ribbon","plain":"thickness, root to tip"},"seamJoin":{"group":"ribbon"},"tendrilSection":{"group":"ribbon"}}}},
  "flow fan": {"words":"flowing lines: one trunk splitting in two, again and again, to one top line, bent along a hook, a dozen copies on a ring","component":"component-coral-tree-bundle","look":{"trunkTint":"#6f8f8a","crownTint":"#e9806d"},"panel":{"main":["count","flowDepth","bendProfile","widthProfile","bendSize","resolve","skin","flowTwist","rimWave","rTip","pipe","seed"],"hide":["canopy","trunks","limbs","limbLen","depth","fan","spread","ratio","third","curl","bend","lean","sCurve","roots","rootSpread","leaders"],"knobs":{"count":{"plain":"copies","words":"how many copies stand on the ring","range":[1,64]},"rTip":{"range":[0.0006,0.004]}}},"knobs":{"flow":"1","count":12,"rTip":0.0015,"pipe":2,"seed":1,"flowDepth":5,"bendProfile":[[0.4375,0],[0.34,0.012],[0.22,0.05],[0.094,0.14],[0.023,0.27],[0,0.39],[0,0.625],[0.023,0.81],[0.078,0.945],[0.156,1],[0.25,0.98],[0.344,0.93],[0.4,0.94],[0.47,0.915]],"widthProfile":[[0,1],[0.5,0.85],[1,0.6]],"bendSize":2.4,"resolve":"remove","skin":"0","avoid":"0"}},
  "veil cap": {"words":"a translucent veined cap: a long thick stem of many flowing lines that run up and become the veins, a wide nearly flat cap drooping at the rim, one continuous skin over a closed dome, the rim gently waving","component":"component-coral-tree-bundle","look":{"trunkTint":"#cfa8c8","crownTint":"#f1d9e4"},"panel":{"main":["count","flowDepth","bendProfile","widthProfile","bendSize","resolve","skin","flowTwist","rimWave","rTip","pipe","seed"],"hide":["canopy","trunks","limbs","limbLen","depth","fan","spread","ratio","third","curl","bend","lean","sCurve","roots","rootSpread","leaders"],"knobs":{"count":{"plain":"copies","words":"how many copies stand on the ring","range":[1,64]},"rTip":{"range":[0.0006,0.004]}}},"knobs":{"flow":"1","count":30,"ring":0.1,"scaleJitter":0,"rTip":0.009,"pipe":2,"seed":2,"flowDepth":4,"flowTrunk":0.35,"flowRoom":3.2,"bendProfile":[[0.12,0],[0.1,0.35],[0.1,1.15],[0.14,1.28],[0.35,1.4],[0.7,1.46],[1,1.4],[1.2,1.26],[1.34,1.08],[1.4,0.94]],"widthProfile":[[0,1],[0.6,0.7],[1,0.35]],"bendSize":1,"flowTwist":0.3,"rimWave":0.05,"rimWaves":5,"resolve":"remove","skin":"1","skinThick":0.0005,"skinFrom":0.42,"capBulge":0.1,"avoid":"0"}},
};
// the peach ribbons share the green ones' shape and panel (one set of knobs, never a copy that drifts) every preset's strands keep clear of each other; saves made before keep their own (the default stays off)
for (const p of Object.values(LBUNDLE_PRESETS)) if (p.knobs && p.knobs.canopy !== 'pillows') p.knobs.avoid ??= '1';   /* 9 s more on its 17 s build */
Object.assign(LBUNDLE_PRESETS['seaweed ribbons, peach'], { knobs: LBUNDLE_PRESETS['seaweed ribbons'].knobs, panel: LBUNDLE_PRESETS['seaweed ribbons'].panel });

const FAN_PANEL = { main: ['count', 'flowDepth', 'bendProfile', 'widthProfile', 'bendSize', 'resolve', 'skin', 'flowTwist', 'rimWave', 'rTip', 'pipe', 'seed'], hide: ['canopy', 'trunks', 'limbs', 'limbLen', 'depth', 'fan', 'spread', 'ratio', 'third', 'curl', 'bend', 'lean', 'sCurve', 'roots', 'rootSpread', 'leaders'], knobs: { count: { plain: 'copies', words: 'how many copies stand on the ring', range: [1, 64] }, rTip: { range: [0.0006, 0.004] } } };

/*
 * A BED of clusters: where each copy of one built cluster stands, on a
 * disc of bedSpread (sunflower spacing, jittered), each turned and sized its own way, the middle ones a little taller. Any bare crown; the caller draws one mesh as instances.
 * -> [{ x, z, yaw, s }] (the first at the middle; bed 1: one at the origin)
 */
export function bedPlacements(k = {}) {
  const n = clamp(Math.round(k.bed ?? 1), 1, 200), R = rngOf((k.seed ?? 1) * 97 + 41), sp = Math.max(0, k.bedSpread ?? LBUNDLE_DEFAULTS.bedSpread), out = [];
  for (let i = 0; i < n; i++) {
    const r = n === 1 ? 0 : sp * Math.sqrt((i + 0.5 * R()) / n), a = i * 2.39996 + (R() - 0.5) * 0.9, edge = n === 1 ? 0 : r / Math.max(1e-6, sp);
    // in a current every copy keeps its heading within a little (they all stream one way; a free turn would turn the current with it)
    const yaw = k.current > 0 ? (R() - 0.5) * 0.7 : R() * Math.PI * 2;
    out.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, yaw, s: (0.75 + 0.4 * R()) * (1 - 0.25 * edge) });
  }
  return out;
}

/**
 * One FLAT L-system in its own plane: x outward, y up, z out of the plane. o: the knobs above (trunk, trunkPts, limbs, fan, depth, spread, ratio, limbLen, third, curl, seg, flat,
 * lift, bend). -> { pts, parent, level (0 the trunk line, 1.. the fan's levels), branch (each branch's id, the trunk line 0), joint (the trunk line's top index) }
 */
/* a by-split ramp is flat when every point sits at 1 (then no ramp is read at all: the draw is today's) */
export const BAKE_BYTES_PER_TRI = 16;   /* 15.3 MB at 1.0 M triangles, 11.6 MB at 0.7 M (a cut mesh shares fewer vertices); the full 4.6 M tree is 11.4 a triangle (52.4 MB). */
export const flatSplit =(v) => !Array.isArray(v) || v.every((q) => Math.abs((Array.isArray(q) ? q[1] : q?.y ?? 1) - 1) < 1e-9);
function describeBySplit(v, up, down, what) { if (flatSplit(v)) return []; const a = rampAt(v, 0.1), b = rampAt(v, 0.9); return [b > a * 1.15 ? `${up} ${what} toward the tips` : b < a * 0.87 ? `${down} ${what} toward the tips` : `reshaped ${what} by split`]; }
export function flatLSystem(o = {}, seed = 1) {
  const K = { ...LBUNDLE_DEFAULTS, ...o }, R = rngOf(seed), pts = [], parent = [], level = [], branch = [];
  const n0 = Math.max(4, Math.round(K.trunkPts)), L0 = K.trunk;
  for (let k = 0; k <= n0; k++) { pts.push([0, (L0 * k) / n0, 0]); parent.push(k - 1); level.push(0); branch.push(0); }
  const SR = flatSplit(K.spreadRamp) ? null : K.spreadRamp, RR = flatSplit(K.ratioRamp) ? null : K.ratioRamp, TSP = +K.tipSpread > 0 ? +K.tipSpread * DEG : 0, TFROM = Math.max(1, Math.round(K.tipSplit ?? 5));
  const joint = n0, depth = clamp(Math.round(K.depth), 1, 11), seg = Math.max(1, Math.round(K.seg)), curl = K.curl * DEG, spread = K.spread * DEG, flat = K.flat;
  // the fan: an explicit stack (depth 11 at three children would overflow nothing, but recursion is slower in a Worker)
  const stack = []; let bid = 0; const WV = (K.wave ?? 0) * DEG * 0.5, TAU = Math.PI * 2;
  const nl = Math.max(1, Math.round(K.limbs)), fan = K.fan * DEG, BL = K.forkBlend > 0, b = K.bend * DEG, axis = BL ? b : 0, ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  // a stack entry: [from, heading, out-of-plane, length, level, the parent's heading, the parent's out-of-plane]; the limbs' parent is the trunk line (heading 0, straight up)
  for (let i = 0; i < nl; i++) { const a = nl === 1 ? 0 : -fan / 2 + (fan * i) / (nl - 1) + (R() - 0.5) * (fan / nl) * 0.5; stack.push([joint, a + axis, (R() - 0.5) * flat * 0.6, K.limbLen * (0.8 + 0.4 * R()), 1, 0, 0]); }
  while (stack.length) {
    const [from, a0, t0, len, lv, pa, pt] = stack.pop(); bid++; let a = a0, t = t0, at = from, ha = a, ht = t; const arc = (R() - 0.5) * curl * 1.6; const ns = (lv === 1 ? Math.max(seg, Math.round(K.limbSeg)) : seg) + (BL ? 1 : 0), step = len / ns;
    const nb = BL ? Math.max(1, (lv === 1 ? K.peel : K.forkBlend) * ns) : 0, AO = (K.arcOut || 0) * DEG / ns, WG = clamp(+K.waveGrow || 0, 0, 1), WF = K.waveFreq > 0 ? TAU * K.waveFreq : TAU;   // the flame's arc over (arcOut, this copy's share of it): a steady turn outward; waveGrow: the S grows toward the tip
    for (let s = 0; s < ns; s++) {
      a += AO;
      a += arc + (R() - 0.5) * curl * 0.7 - (a - axis) * K.lift * 0.15 + (WV ? WV * (WG ? lerp(1, 1.7 * Math.pow((s + 0.5) / ns, 1.3), WG) : 1) * (Math.sin(WF * (s + 1) / ns + bid * 2.39996) - Math.sin(WF * s / ns + bid * 2.39996)) : 0); t += (R() - 0.5) * curl * flat * 2;   // a smooth arc of its own (no zig-zag), a little noise, eased back toward the light (lift); S-curls (wave): the heading swings one full S along the branch (no random draw: other presets keep their sequence)
      if (BL) { const e = ease(s / nb); ha = pa + (a - pa) * e; ht = pt + (t - pt) * e; } else { ha = a; ht = t; }   // CURVED FORKS: the first step along the parent, then bending away
      const p = pts[at], d = [Math.sin(ha) * Math.cos(ht), Math.cos(ha) * Math.cos(ht), Math.sin(ht)];
      pts.push([p[0] + d[0] * step, p[1] + d[1] * step, p[2] + d[2] * step]); parent.push(at); level.push(lv); branch.push(bid); at = pts.length - 1;
    }
    if (lv >= depth) continue;
    const ss = depth > 2 ? clamp((lv - 1) / (depth - 2), 0, 1) : 0;   /* the split's place from the first (0) to the last (1) */
    let sp = spread, rr = 1;
    if (SR) sp *= rampAt(SR, ss);
    if (RR) rr = rampAt(RR, ss);
    if (TSP && lv >= TFROM) sp = lerp(sp, TSP, ease((lv - TFROM + 1) / Math.max(1, depth - TFROM)));
    const kids = R() < K.third ? 3 : 2, sk = sp * (0.75 + 0.5 * R()), skew = (R() - 0.5) * sk * 0.6;
    for (let c = 0; c < kids; c++) {
      const off = kids === 2 ? (c ? 1 : -1) * sk * (0.7 + 0.6 * R()) : (c - 1) * sk * (0.9 + 0.3 * R());
      stack.push([at, a + off + skew, t + (R() - 0.5) * sp * flat * 2, len * K.ratio * rr * (0.82 + 0.3 * R()), lv + 1, ha, ht]);
    }
  }
  // BENT AT THE FIRST JOINT (step 1's hard bend): the whole fan turned about the joint, in the plane, toward +x (outward), by bend; with curved forks the bend is inside the limbs' headings
  if (!BL) { const cb = Math.cos(b), sb = Math.sin(b), J = pts[joint]; for (let i = joint + 1; i < pts.length; i++) { const x = pts[i][0] - J[0], y = pts[i][1] - J[1]; pts[i][0] = J[0] + x * cb + y * sb; pts[i][1] = J[1] - x * sb + y * cb; } }
  return { pts, parent, level, branch, joint };
}

/**
 * THE RADIAL BUNDLE: `count` flat L-systems on a ring round the vertical axis, turned to face out, each with its own seed and scale; the trunk lines lean, S-curve, twist (braid) and
 * drift apart and together; their feet flare. -> the joined network and per-point radius (the pipe model, trunk lines swelling toward the foot).
 */
export function radialBundle(o = {}) {
  const K = { ...LBUNDLE_DEFAULTS, ...o }, N = Math.max(1, Math.round(K.count)), R = rngOf((K.seed ?? 1) * 7 + 3);
  let pts = [], parent = [], level = [], trunkOf = [], copy = [], branch = []; const joints = [], faces = [];
  let H = 0;
  // the copies, in their planes, then placed
  const copies = [];
  // THE FLAME (fanFlat, bendSpread, bendShort, arcOut; all 0: as before): each copy's share q (0 upright .. 1 farthest out) from a golden-ratio sequence, so neighbours round the ring
  // differ and no draw is taken from R (every other preset keeps its sequence); its facing drawn toward the x axis's plane by fanFlat
  const flame = K.bendSpread > 0 || K.bendShort > 0 || K.arcOut > 0, ff = clamp(+K.fanFlat || 0, 0, 1);
  for (let i = 0; i < N; i++) {
    let sc = 1 + (R() - 0.5) * 2 * K.scaleJitter; const tj = 1 + (R() - 0.5) * 2 * K.trunkJitter, az = (i / N) * Math.PI * 2 + (R() - 0.5) * (Math.PI * 2 / N) * 0.7;
    const q = flame ? (i * 0.6180339887 + (K.seed ?? 1) * 0.1309) % 1 : 1, bS = K.bendSpread > 0 ? lerp(1, q, clamp(K.bendSpread, 0, 1)) : 1;
    if (K.bendShort > 0) sc *= 1 - clamp(K.bendShort, 0, 0.9) * q;
    const L = flatLSystem({ ...K, trunk: K.trunk * tj / sc, bend: K.bend * bS + (R() - 0.5) * 2 * K.bendJitter, ...(K.arcOut > 0 ? { arcOut: K.arcOut * q } : {}) }, (K.seed ?? 1) * 1000 + i * 17 + 5);
    let azF = az; if (ff > 0) { const base = Math.cos(az) >= 0 ? 0 : Math.PI; let d = az - base; d = Math.atan2(Math.sin(d), Math.cos(d)); azF = base + d * (1 - ff); }
    copies.push({ L, sc, az, azF, ph: R() * 50 }); H = Math.max(H, K.trunk * tj);
  }
  const Hm = K.trunk, NL = clamp(Math.round(K.leaders ?? 1), 1, 3), yS = K.leaderAt * Hm, yE = (K.leaderAt + K.leaderRun) * Hm, lPhase = (K.seed ?? 1) * 2.1;
  // the leaders' axes stand this far from the trunk's: their rings touching, with leaderGap between (two: side by side; three: a triangle)
  const rl0 = K.ring / Math.sqrt(NL), cDist = NL === 2 ? rl0 + K.leaderGap / 2 : NL === 3 ? (2 * rl0 + K.leaderGap) / Math.sqrt(3) : 0;
  // the trunk's bend (the lean along +x, the S across it) at height y (m), shared by every strand
  const wp = (K.seed ?? 1) * 1.37, lean = (y) => { const f = clamp(y / Hm, 0, 1.4); return [K.lean * f * f + K.sCurve * (Math.sin(f * Math.PI * 2) * 0.5 + 0.3 * wave(f * 7, wp)), K.sCurve * (Math.sin(f * Math.PI) * 0.6 + 0.3 * wave(f * 6, wp + 4))]; };   // the S and a slow wander up its height
  for (let ci = 0; ci < N; ci++) {
    const { L, sc, az, azF, ph } = copies[ci], base = pts.length, d = [Math.cos(az), 0, Math.sin(az)], tg = [-Math.sin(az), 0, Math.cos(az)];
    const Jy = L.pts[L.joint][1] * sc;
    // many trunks (roots > 1): the strand's foot at its root, a point of a small disc (the copies share the roots in turn), drawn onto the ring by `converge` of the trunk's height
    const nr = Math.max(1, Math.round(K.roots)), rk = (NL > 1 ? Math.floor(ci / NL) : ci) % nr,   /* with leaders, each root feeds every leader (the copies share them out of step) */ rr = nr > 1 ? K.rootSpread * Math.sqrt((rk + 0.5) / nr) : 0, ra = rk * 2.39996 + (K.seed ?? 1), root = [Math.cos(ra) * rr, Math.sin(ra) * rr];
    // where a trunk point of this strand stands (its height y in metres): on the ring, flared at the foot, drifting, twisted round the axis, then leant
    const strandAt = (y) => {
      const f = clamp(y / Math.max(1e-3, Jy), 0, 1), fade = Math.sin(Math.PI * Math.min(1, f * 1.05)) * 0.85 + 0.15 * (1 - f);
      const r = (N === 1 ? 0 : K.ring) * (1 + K.flare * Math.exp(-y / Math.max(1e-3, K.flareH)) + K.drift * wave(y * K.driftFreq / Math.max(0.2, Hm) * 6, ph) * fade);
      const a = az + K.twist * f + K.drift * 0.25 * wave(y * 3.1, ph + 9) * fade, [lx, lz] = lean(y);
      let x, z;
      if (NL > 1 && y > yS) {   // LEADERS: this copy's leader parts from the others at yS, its strands gathering round the leader's own axis (a ring of 1/sqrt(n) the area), the leaders
        // nearly touching (leaderGap) and braided round each other up the run, then leaning apart by leaderSpread in a smooth curve
        const g = clamp((y - yS) / Math.max(0.05, 0.5 * (yE - yS)), 0, 1), s = g * g * (3 - 2 * g), rl = r * (1 + (1 / Math.sqrt(NL) - 1) * s), dy = Math.max(0, y - yE);
        const C = cDist * s + Math.tan(K.leaderSpread * DEG) * (dy * dy) / (dy + 0.25 * Hm), phi = lPhase + (ci % NL) * (Math.PI * 2 / NL) + K.twist * clamp(y / Hm, 0, 1.4);
        x = Math.cos(phi) * C + Math.cos(a) * rl; z = Math.sin(phi) * C + Math.sin(a) * rl;
      } else { x = Math.cos(a) * r; z = Math.sin(a) * r; }
      if (nr > 1) { const g = clamp(y / Math.max(1e-3, K.converge * Jy), 0, 1), w = 1 - g * g * (3 - 2 * g); x += root[0] * w; z += root[1] * w; }
      return [x + lx, y, z + lz];
    };
    const J = strandAt(Jy), aJ = azF + K.twist; let dJ = [Math.cos(aJ), 0, Math.sin(aJ)], tJ = [-Math.sin(aJ), 0, Math.cos(aJ)], uJ = [0, 1, 0]; void d; void tg;
    if (K.forkBlend > 0) {   // the fan's frame follows the strand's tangent at the joint, so the limbs leave along the trunk line (no kink where the lean meets the fan)
      const J0 = strandAt(Jy - 0.03), T = [J[0] - J0[0], J[1] - J0[1], J[2] - J0[2]], tl = Math.hypot(...T); uJ = T.map((x) => x / tl);
      const k = dJ[0] * uJ[0] + dJ[1] * uJ[1] + dJ[2] * uJ[2], o = [dJ[0] - k * uJ[0], dJ[1] - k * uJ[1], dJ[2] - k * uJ[2]], ol = Math.hypot(...o); dJ = o.map((x) => x / ol);
      tJ = [dJ[1] * uJ[2] - dJ[2] * uJ[1], dJ[2] * uJ[0] - dJ[0] * uJ[2], dJ[0] * uJ[1] - dJ[1] * uJ[0]];
    }
    for (let k = 0; k < L.pts.length; k++) {
      const p = L.pts[k], lv = L.level[k];
      if (lv === 0) pts.push(strandAt(p[1] * sc));
      else { const x = (p[0] - L.pts[L.joint][0]) * sc, y = (p[1] - L.pts[L.joint][1]) * sc, z = p[2] * sc; pts.push([J[0] + dJ[0] * x + uJ[0] * y + tJ[0] * z, J[1] + dJ[1] * x + uJ[1] * y + tJ[1] * z, J[2] + dJ[2] * x + uJ[2] * y + tJ[2] * z]); }
      parent.push(L.parent[k] < 0 ? -1 : L.parent[k] + base); level.push(lv); trunkOf.push(lv === 0 ? 1 : 0); copy.push(ci); branch.push(L.branch[k] ? ci * 100000 + L.branch[k] : -1 - ci);
    }
    joints.push(base + L.joint); faces.push({ d: dJ.slice(), t: tJ.slice() });   // the fan's own frame (a ribbon facing its bend reads it)
  }
  // LIFT AND SETTLE (wind > 0): after the curved forks, before the joins, the smoothing and the sweep; the trunk lines held (flexibility 0), their fans curl up by their thinness
  // a bare crown's drawn lift ramp (liftRamp) sets each part's share of the lift in place of (arc / longest)^windP
  const along = K.canopy === 'none' && !isDefaultCurve(K.liftRamp, LBUNDLE_DEFAULTS.liftRamp) ? (f) => rampAt(K.liftRamp, f) : null;
  // THE FLOAT BALANCE: wind below 0 is gravity (they droop like a willow), above 0 lift (they rise and arc like an anemone or kelp); flex (0..1, -1 off) spreads the bend along the whole length (low windP and falloff); windSteps settles it in small steps, each bending from the pose the last one left
  const fx = K.flex >= 0 ? clamp(K.flex, 0, 1) : null, wP = fx == null ? K.windP : lerp(3, 0.7, fx), wF = fx == null ? K.windFalloff : lerp(0.6, 0.05, fx), wS = Math.max(1, Math.round(K.windSteps ?? 1));
  // with flex on (the tendrils), the float turns every hop toward up or down by its flexibility and its share of the way out (field-ops floatBalance, lengths kept): rising plumes or
  // strands that arc over and hang, whatever their length; a little settled wind on top keeps the arcs soft
  // a current (the ribbons; 0 off) leans the float's target downstream, so the strands rise and stream with it
  const cur = K.current > 0 ? [Math.cos((K.currentDir ?? 0) * DEG) * K.current, 0, Math.sin((K.currentDir ?? 0) * DEG) * K.current] : null;
  if (fx != null && K.wind) F.floatBalance({ pts, parent }, { amount: K.wind, p: wP, falloff: wF, flex: (i) => (trunkOf[i] ? 0 : 1), current: cur });
  const windM = fx == null ? K.wind : 0;
  if (windM !== 0 || K.windSwirl) for (let s = 0; s < wS; s++) F.liftSettle({ pts, parent }, { lift: windM / wS, p: wP, falloff: wF, iterations: K.windIter, swirl: (K.windSwirl ?? 0) / wS, flex: (i) => (trunkOf[i] ? 0 : 1), along });
  if (K.wind < 0) for (const p of pts) if (p[1] < 0.1) p[1] = 0.1 * Math.exp((p[1] - 0.1) / 0.1);   // drooping strands come to rest on the ground, never through it (a soft floor)
  // CROSS-JOINING (join > 0, m): lines of different branches passing close are snapped together, sparse in the limbs, denser toward the rim; never the trunk lines
  const D = Math.max(1, K.depth); let joins = [];
  if (K.join > 0) joins = F.joinClose({ pts, parent }, { dist: K.join, chance: K.joinChance, max: K.joinMax, seed: (K.seed ?? 1) + 11, skip: (i) => trunkOf[i] === 1, group: (i) => branch[i],
    share: (i) => clamp((level[i] / D - K.joinFrom) / Math.max(0.05, 1 - K.joinFrom), 0, 1) }).joins;
  // SUBDIVIDE AND SMOOTH before the sweep: even spacing, Laplacian passes, roots, tips and the joins held (field-ops subdivideSmooth)
  if (K.smooth > 0 || K.spacing > 0) {
    const pin = new Set(joins.flat()), S = F.subdivideSmooth({ pts, parent }, { spacing: K.spacing > 0 ? K.spacing : 1e9, iterations: K.smooth, amount: K.smoothAmount, pin });
    const ext = (arr) => S.from.map((k) => arr[k]); level = ext(level); trunkOf = ext(trunkOf); copy = ext(copy); branch = ext(branch); pts = S.pts; parent = S.parent;
  }
  // the network's tips and depth share (field-ops' shape), then the pipe model's radii
  const { tips, kids } = F.retip(parent), Np = pts.length, isTip = Array.from(kids, (c, i) => (c === 0 && parent[i] >= 0 ? 1 : 0));
  // the distance from the root in the parents' order
  const dist = new Float64Array(Np), hop = new Int32Array(Np).fill(-1); let mx = 1e-9;
  for (let i = 0; i < Np; i++) { let j = i; const st = []; while (j >= 0 && hop[j] < 0) { st.push(j); j = parent[j]; } let h = j >= 0 ? hop[j] : -1; while (st.length) hop[st.pop()] = ++h; }
  for (const i of [...Array(Np).keys()].sort((x, y) => hop[x] - hop[y])) { const p = parent[i]; if (p >= 0) { dist[i] = dist[p] + Math.hypot(pts[i][0] - pts[p][0], pts[i][1] - pts[p][1], pts[i][2] - pts[p][2]); mx = Math.max(mx, dist[i]); } }
  const order = Array.from(dist, (x) => x / mx), net = { pts, parent, tips, order, hops: order.map((x) => Math.round(x * 40)), isTip, extra: [], crownEnd: Np };
  const rad = new Float64Array(Np);
  for (let i = 0; i < Np; i++) {
    let r = K.rTip * Math.pow(Math.max(1, tips[i]), 1 / K.pipe);
    if (trunkOf[i]) { const y = pts[i][1], Jy = pts[joints[copy[i]]][1]; r *= 1 + (K.trunkSwell - 1) * Math.pow(clamp(1 - y / Math.max(1e-3, Jy), 0, 1), 1.5); }
    rad[i] = r;
  }
  let crownTop = 0, cx = 0, cz = 0; for (let i = 0; i < Np; i++) { crownTop = Math.max(crownTop, pts[i][1]); }
  const split = [0, 0, 0]; for (const j of joints) for (let a = 0; a < 3; a++) split[a] += pts[j][a] / joints.length;
  for (let i = 0; i < Np; i++) if (!trunkOf[i]) { cx += pts[i][0]; cz += pts[i][2]; }
  const nc = Math.max(1, Np - trunkOf.reduce((a, b) => a + b, 0));
  return { net, rad, level, trunkOf, copy, joints, faces, split, base: [lean(0)[0], 0, lean(0)[1]], crown: [cx / nc, (split[1] + crownTop) / 2, cz / nc], height: H, crownTop, K,
    stats: { copies: N, points: Np, tips: isTip.reduce((a, b) => a + b, 0), joins: joins.length } };
}

/*
 * THE CLUSTER's members: `trunks` bundles, the first in the middle (the tallest, the biggest), the others on
 * a disc of clusterSpread round it, each shorter (clusterHeight), smaller (clusterScale) and leaning out from the middle (clusterLean), turned so its lean points away. -> [{ B, at, yaw, s }]
 * Every member is radialBundle with its own seed, then turned, scaled and moved in place (its points, radii and marks).
 */
export function clusterMembers(o = {}) {
  const K = { ...LBUNDLE_DEFAULTS, ...o }, n = clamp(Math.round(K.trunks ?? 1), 1, 12), R = rngOf((K.seed ?? 1) * 53 + 19), out = [];
  for (let k = 0; k < n; k++) {
    const ga = k * 2.39996 + (K.seed ?? 1) * 0.7 + (R() - 0.5) * 0.6, rr = k === 0 || n === 1 ? 0 : K.clusterSpread * Math.sqrt(k / Math.max(1, n - 1)) * (0.8 + 0.3 * R());
    const h = k === 0 ? 1 : 1 - K.clusterHeight * (0.3 + 0.7 * R()), s = k === 0 ? 1 : 1 - K.clusterScale * R(), out1 = k === 0 ? 0.3 : rr / Math.max(1e-3, K.clusterSpread);
    const yaw = k === 0 ? R() * Math.PI * 2 : ga, lean = K.lean * (0.6 + 0.6 * R()) + K.clusterLean * out1 * (0.7 + 0.6 * R());
    const B = radialBundle({ ...o, trunks: 1, seed: (K.seed ?? 1) * 17 + k * 101, trunk: K.trunk * h, lean });
    // turn by -yaw about the vertical (its lean, along +x, then points along ga), scale about its foot, move onto the disc
    const c = Math.cos(yaw), sn = Math.sin(yaw), at = [Math.cos(ga) * rr, 0, Math.sin(ga) * rr], f = (p) => { const x = p[0] * s, y = p[1] * s, z = p[2] * s; p[0] = x * c - z * sn + at[0]; p[1] = y; p[2] = x * sn + z * c + at[2]; return p; };
    for (const p of B.net.pts) f(p); for (let i = 0; i < B.rad.length; i++) B.rad[i] *= s;
    for (const fc of B.faces) for (const v of [fc.d, fc.t]) { const x = v[0], z = v[2]; v[0] = x * c - z * sn; v[2] = x * sn + z * c; }   // the fans' frames turned with it
    f(B.split); f(B.base); f(B.crown); B.crownTop *= s; B.height *= s; B.scale = s;
    out.push({ B, at, yaw, s });
  }
  return out;
}

/**
 * The bundle's meshes: the base melted by the field (the strands below mergeH, swollen, and `lumps` pillow balls round the foot), every line above it a swept tube (coarse levels with
 * more sides, the fine ones with three). o: the knobs, plus lod (0..3: fewer sides, coarser field), sides (the coarse tube's sides, default 7).
 * With trunks > 1 the same for every member of the cluster, their bases melted together in ONE field (with clusterLumps between their feet) and their canopies in ONE field, so they
 * overlap into one soft form. -> also members (every member's bundle) and pillows (the canopy's ball count).
 */
/**
 * A BARE CROWN's drawn curves (canopy 'none': the tendrils), sampled once a build: the thickness profile as a polyline (null: even), the cut at the coarse and the fine strands' counts
 * (null: round), the shape as turn(u) in radians (null: no added bend). -> null for the other crowns
 */
export function tendrilCurves(K, lod = 0) {
  if (K.canopy !== 'none') return null;
  const D = LBUNDLE_DEFAULTS, def = (k) => isDefaultCurve(K[k], D[k]) || !Array.isArray(K[k]) || K[k].length < 2;
  // the drawn height is squared (1 stays 1, 3 is nine times as thick): a tip is a few millimetres, so a bulb that reads needs that reach, while a pinch below 1 stays fine to draw
  const profile = def('tendrilProfile') ? null : sampleCurve(K.tendrilProfile, lod ? 8 : 16).map(([x, y]) => [x, Math.max(0, y) ** 2]);
  let section = null, sectionFine = null;
  if (!def('tendrilSection') && K.tendrilSection.length >= 3) {
    const S = K.tendrilSection, poly = sampleCurve(S, 12, true), even = (m) => resampleCurve(poly, m).pts.slice(0, m), n = clamp(Math.round(S.length * 1.5), 8, 18), nc = lod ? Math.max(6, Math.round(n * 0.6)) : n;
    section = even(nc); sectionFine = even(Math.max(5, Math.round(nc * 0.5)));
  }
  let turn = null;
  if (!def('tendrilShape')) { const { angle } = curveTurning(K.tendrilShape, 96), n = angle.length - 1; turn = (u) => { const x = clamp(u, 0, 1) * n, k = Math.min(n - 1, Math.floor(x)); return lerp(angle[k], angle[k + 1], x - k); }; }
  return { profile, section, sectionFine, turn };
}
/**
 * ONE THICKNESS ACROSS THE SYSTEM's knobs as field-ops systemThickness takes them (null: off, every tree and old save as before): join (seamJoin), w (thickMix) and the path (the drawn
 * thickProfile, evenly resampled; a bare crown's older per-strand thickness curve, when drawn, multiplied in along the same share so forks stay continuous)
 */
export function systemKnobs(K, lod = 0) {
  const join = clamp(+K.seamJoin || 0, 0, 1), w = clamp(+K.thickMix || 0, 0, 1); if (!(join > 0) && !(w > 0)) return null;
  let path = null;
  if (w > 0) {
    const src = Array.isArray(K.thickProfile) && K.thickProfile.length >= 2 ? K.thickProfile : LBUNDLE_DEFAULTS.thickProfile;
    path = resampleCurve(sampleCurve(src, 16), lod ? 40 : 96, 1, 0.5).pts.map(([x, y]) => [x, Math.max(0, y)]);
    const old = K.canopy === 'none' && Array.isArray(K.tendrilProfile) && K.tendrilProfile.length >= 2 && !isDefaultCurve(K.tendrilProfile, LBUNDLE_DEFAULTS.tendrilProfile) ? sampleCurve(K.tendrilProfile, 16).map(([x, y]) => [x, Math.max(0, y) ** 2]) : null;
    if (old) path = path.map(([x, y]) => [x, y * F.firstAt(old, x)]);
  }
  return { join, w, path };
}

/**
 * THE RIBBON's knobs as field-ops profileTubes takes them for one member (null: off, every strand as drawn): the share of the way and the distance from the root (the system's, or
 * worked out here), the half-width by the drawn width curve, the twist in radians a metre, the ruffle, each strand's own wave phase (by its copy)
 */
function ribbonOf(K, B, SYS, ms = 1) {
  const W = +K.ribbonWidth || 0, tw = +K.ribbonTwist || 0, rf = +K.ruffle || 0; if (!(W > 0) && !tw && !(rf > 0)) return null;
  const S = SYS?.d ? SYS : F.systemThickness(B.net, B.rad, {}), prof = Array.isArray(K.ribbonProfile) && K.ribbonProfile.length >= 2 ? sampleCurve(K.ribbonProfile, 16) : null;
  // the flame's long sharp point (ribbonTaper: the share from the tip; a quarter sine, so it leaves the blade's width smoothly and meets the tip in a point)
  const tp = clamp(+K.ribbonTaper || 0, 0, 0.95), taper = tp > 0 ? (s) => Math.sin(Math.min(1, Math.max(0, 1 - s) / tp) * Math.PI / 2) : () => 1;
  // the blade facing its own bend (ribbonFace): its first spread turned from the fan's out-of-plane side (the old, arbitrary facing's stand-in) to its outward line, in that share
  const fc = clamp(+K.ribbonFace || 0, 0, 1), FC = fc > 0 && B.faces?.length ? B.faces : null, ca = Math.cos((1 - fc) * Math.PI / 2), sa = Math.sin((1 - fc) * Math.PI / 2);
  return { s: S.s, d: S.d, width: W > 0 ? (s) => W * ms * (prof ? Math.max(0, F.firstAt(prof, s)) : 1) * taper(s) : null, twist: tw * DEG, ruffle: rf, ruffleFreq: +K.ruffleFreq || 0, ruffleTip: +K.ruffleTip || 0,
    phase: (i) => (B.copy[i] ?? 0) * 2.39996 + (K.seed ?? 1) * 0.77,
    ...(FC ? { hint: (i) => { const f = FC[B.copy[i]]; return f ? [f.d[0] * ca + f.t[0] * sa, f.d[1] * ca + f.t[1] * sa, f.d[2] * ca + f.t[2] * sa] : null; } } : {}) };
}
/** each strand's role (0..1, its copy's): odd copies 0.5 and up, so a role share of a half alternates them round the ring; within each half a golden-ratio spread for other shares */
export function strandRole(c) { c = Math.max(0, Math.round(c ?? 0)); return (c % 2) * 0.5 + 0.5 * (((c >> 1) * 0.6180339887 + 0.137) % 1);
}
/** where a blade meets its stipe, as a share of the way: where the width curve first reaches half its widest (0.2 without a ribbon) */
export function bladderAt(K) {
  if (!(K.ribbonWidth > 0) || !Array.isArray(K.ribbonProfile) || K.ribbonProfile.length < 2) return 0.2;
  const P = sampleCurve(K.ribbonProfile, 16), top = Math.max(...P.map((p) => p[1]), 1e-6); return clamp(P.find((p) => p[1] >= 0.5 * top)?.[0] ?? 0.2, 0.02, 0.95);
}
/** a bundle bent by the drawn shape (field-ops shapeNetwork): its points moved, the pieces a tight curl needs added, every per-point list and the network's tips and depth share renewed */
function reshape(B, turn) {
  const S = F.shapeNetwork(B.net, { turn, centre: B.base, refine: 15 }), n = S.pts.length, ext = (a, T = Array) => { const o = new T(n); for (let i = 0; i < n; i++) o[i] = a[S.from[i]]; return o; };
  B.rad = ext(B.rad, Float64Array); B.level = ext(B.level); B.trunkOf = ext(B.trunkOf); B.copy = ext(B.copy);
  for (let i = 0; i < n; i++) { const p = S.pts[i]; if (!B.trunkOf[i] && p[1] < 0.1) p[1] = 0.1 * Math.exp((p[1] - 0.1) / 0.1); }   // a hook curling down rests on the ground, never through it
  const { tips, kids } = F.retip(S.parent), isTip = Array.from(kids, (c, i) => (c === 0 && S.parent[i] >= 0 ? 1 : 0)), dist = new Float64Array(n), ord = [...Array(n).keys()];
  const depth = new Int32Array(n).fill(-1);   // hops from the root, without recursion (parents may come after their children)
  for (let i = 0; i < n; i++) { let j = i; const st = []; while (j >= 0 && depth[j] < 0) { st.push(j); j = S.parent[j]; } let d = j >= 0 ? depth[j] : -1; while (st.length) depth[st.pop()] = ++d; }
  ord.sort((a, b) => depth[a] - depth[b]); let mx = 1e-9;
  for (const i of ord) { const p = S.parent[i]; if (p >= 0) { dist[i] = dist[p] + Math.hypot(S.pts[i][0] - S.pts[p][0], S.pts[i][1] - S.pts[p][1], S.pts[i][2] - S.pts[p][2]); mx = Math.max(mx, dist[i]); } }
  const order = Array.from(dist, (x) => x / mx);
  B.net = { ...B.net, pts: S.pts, parent: S.parent, tips, isTip, order, hops: order.map((x) => Math.round(x * 40)), crownEnd: n };
}

/*
 * THE TUBE PLAN for the coral's swept limbs: rings only where a limb bends
 * by more than four times the tier's tolerance (and 1.5 x its own radius), runs up to 200 x the tolerance; sides stay by thickness (field-ops leanSides) and normals round
 */
const coralTubePlan = (lod) => (!lod ? { ringTol: faceTol(lod) * 4, stray: 1.5, runMul: 200 } : {});
export function bundleMeshes(o = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now(), lod = o.lod ?? 0, K0 = { ...LBUNDLE_DEFAULTS, ...o };
  if (flowOn(K0)) return flowResult(K0, lod);   /* the flow lines, components/flowfan.js; every old caller (flow off) goes on below untouched */
  const cluster = Math.round(K0.trunks ?? 1) > 1, members = cluster ? clusterMembers(o) : [{ B: radialBundle(o), s: 1 }];
  const basePrims = [], canPrims = [], tubeList = []; let pillows = 0;
  const TC = tendrilCurves(K0, lod), SK = systemKnobs(K0, lod);
  // spheres by count (the pillow canopy): their size from the count (the volume of PILLOW_REF spheres at tipBall kept), their sites gathered from every member, placed once after
  const nSp = K0.canopy === 'pillows' && K0.pillowCount > 0 ? Math.round(K0.pillowCount) : 0, SP = nSp ? { n: nSp, scale: Math.cbrt(PILLOW_REF / nSp), touch: K0.pillowTouch ?? 1, sites: [] } : null;
  let spacing = null, footR = Infinity, avoided = null;
  if (TC?.turn) for (const m of members) reshape(m.B, TC.turn);   // the drawn shape: every strand hooked, curled or looped, its branches carried with it
  // SELF-AVOIDANCE: every member's strands pushed clear of each other's (and the other members'), the trunks and roots held; a blade counts by half its width (it turns, so it sweeps about that), a pillow tip by its ball
  if (avoidOn(K0)) {
    const W = +K0.ribbonWidth || 0, prof = W > 0 && Array.isArray(K0.ribbonProfile) && K0.ribbonProfile.length >= 2 ? sampleCurve(K0.ribbonProfile, 16) : null, ball = K0.canopy === 'pillows' ? +K0.tipBall || 0 : 0;
    // only the drawn strands take part (a card or pillow crown draws its lines up to tubeTo; the finer ones beyond move with them, so the cards stay on their stems)
    const drawnTo = K0.canopy === 'cards' ? (K0.tubeTo ?? 99) : K0.canopy === 'pillows' && K0.pillowTubeTo > 0 ? K0.pillowTubeTo : 99;
    avoided = avoidOverlaps(members.map((m) => { const B = m.B, s = m.s ?? 1; return { pts: B.net.pts, parent: B.net.parent, rad: B.rad, fixed: (i) => !!B.trunkOf[i], skip: (i) => B.level[i] > drawnTo,
      extra: (i) => (W > 0 ? 0.5 * W * s * (prof ? Math.max(0, F.firstAt(prof, B.net.order[i])) : 1) : 0) + (ball && B.net.isTip[i] ? ball * s : 0) }; }),
    { gap: +K0.avoidGap || 0, strength: K0.avoidStrength ?? 0.8, rounds: K0.avoidRounds ?? 4, count: !!o.countOverlaps });
  }
  for (const m of members) {
    // ONE THICKNESS ACROSS THE SYSTEM (seamJoin, thickMix; after the shape, so a curl's added points take it too): the radii every part below reads (the foot's field, the tubes, the pillows)
    const SYS = SK ? F.systemThickness(m.B.net, m.B.rad, { join: SK.join, w: SK.w, curve: SK.path }) : null; if (SYS) m.B.rad = SYS.rad;
    const B = m.B, K = B.K, ms = m.s ?? 1, { net, rad, level, trunkOf } = B, P = net.pts, par = net.parent;
    const R = rngOf((K.seed ?? 1) * 31 + 7), mH = K.mergeH * ms, flareH = K.flareH * ms;
    // u: warm share (sage trunk 0, the limbs from 0.35, the palest tips 1); v: the depth share
    // with one thickness across the system (SYS) the colour flows the same way: u by the share of the way from the foot to the tips, so a fork never changes colour in a step
    const uOf = SYS ? (i) => 0.02 + 0.98 * Math.pow(clamp(SYS.s[i], 0, 1), 0.85) : (i) => (trunkOf[i] ? 0.12 * clamp(P[i][1] / Math.max(1e-3, B.split[1]), 0, 1) : 0.3 + 0.7 * Math.pow(clamp(level[i] / Math.max(1, K.uDepth ?? K.depth), 0, 1), 0.8)), vOf = (i) => net.order[i];
    // the base: strands below the merge height as capsules, swollen toward the ground, and pillow lumps round the foot
    if (mH > 0) {
      // with one thickness across the system (SYS) a strand leaves the foot at its own thickness (no collar): its tube reaches down to 0.15 of the foot (keepAbove), and the foot's
      // capsules want the strand's radius, flared at the ground and a little inside the tube at the top; their real radii are set after every member (footFit below)
      const swAt = (y) => { const s = 1 + 0.5 * Math.exp(-y / Math.max(1e-3, flareH)); if (!SYS) return s; const t = clamp((y - 0.3 * mH) / Math.max(1e-4, 0.6 * mH), 0, 1); return lerp(s, 0.9, t * t * (3 - 2 * t)); };
      if (SYS) footR = Math.min(footR, SYS.rootR || Infinity);
      for (let i = 0; i < P.length; i++) {
        const p = par[i]; if (p < 0 || !trunkOf[i] || P[p][1] > mH * 1.15) continue; const sw = swAt(P[p][1]), h = Math.hypot(P[i][0] - P[p][0], P[i][1] - P[p][1], P[i][2] - P[p][2]);
        basePrims.push(SYS ? { a: P[p], b: P[i], ra: rad[p] * sw, rb: rad[i] * swAt(P[i][1]), h, fit: true, u: uOf(i), v: vOf(i) } : { a: P[p], b: P[i], ra: rad[p] * sw, rb: rad[i] * sw, u: uOf(i), v: vOf(i) });
      }
      for (let k = 0; k < Math.round(K.lumps); k++) {
        const a = R() * Math.PI * 2, y = R() * mH * 0.7, rr = K.ring * ms * (1 + K.flare * Math.exp(-y / Math.max(1e-3, flareH))) * (0.8 + 0.5 * R()), r = K.lumpR * ms * (0.6 + 0.8 * R()), c = [B.base[0] + Math.cos(a) * rr, y + r * 0.3, B.base[2] + Math.sin(a) * rr];
        basePrims.push({ a: c, b: c, ra: r, rb: r, u: 0.02, v: 0.02 });
      }
    }
    // the lines: a hop is drawn when it reaches above the merge (its child above 0.6 of it: it starts inside the base); coarse levels round, fine ones three-sided
    const keepAbove = (i) => !(trunkOf[i] && P[i][1] < mH * (SYS ? 0.15 : 0.6)), cl = K.coarseLevel, sides = Math.max(4, Math.round((o.sides ?? 7) * (lod ? 0.7 : 1)));
    // with cards in the crown (canopy 'cards', dendrite-cards.js crownCards), the swept lines stop at tubeTo: the cards carry the finer branching. Step 3: the coarse lines stop there
    // too (step 2 drew the coarse levels up to coarseLevel whatever tubeTo said: the bare limbs under the masses), and o.tubeEnds(B) -> Map(the tube's last point -> radius) eases each
    // tube's end down to its card's stem over taperLen (m), so the limb runs on into the card's net
    const tubeTo = K.canopy === 'cards' ? (K.tubeTo ?? 99) : K.canopy === 'pillows' && K.pillowTubeTo > 0 ? K.pillowTubeTo : 99, strict = K.canopy === 'cards' && K.cardNet === 'net';
    let radT = B.rad;
    if (strict && typeof o.tubeEnds === 'function') {
      radT = Float64Array.from(B.rad); const tl = Math.max(1e-3, K.taperLen ?? 0.35);
      for (const [e, rEnd] of o.tubeEnds(B)) { let j = e, d = 0; while (j >= 0 && level[j] === level[e] && d < tl) { const f = clamp(d / tl, 0, 1), s = f * f * (3 - 2 * f); radT[j] = Math.min(radT[j], rEnd + (B.rad[j] - rEnd) * s); const p = par[j]; if (p >= 0) d += Math.hypot(P[j][0] - P[p][0], P[j][1] - P[p][1], P[j][2] - P[p][2]); j = p; } }
    }
    if (K.crownMode === 'twigs' && (K.twigThick ?? 1) !== 1) { radT = Float64Array.from(radT); for (let i = 0; i < radT.length; i++) if (level[i] > cl) radT[i] *= K.twigThick; }   // the twigs thicker by themselves, the trunk and limbs as the pipe model gives them
    if (TC) {   // a bare crown (the tendrils): one profiled sweep along frames that never twist, the drawn thickness and cut, rounded tips (field-ops profileTubes)
      // with the system's profile (thickMix > 0) the rings come from the drawn path along each chain's share of the whole (field-ops sysRings), the flow radii blended in
      const sys = SYS && SYS.w > 0 ? { s: SYS.s, path: SK.path, w: SYS.w, rootR: SYS.rootR } : null;
      // THE RIBBON (ribbonWidth, ribbonTwist, ruffle; all off: as before): every strand a flat blade by the share of its way (ribbonOf), and the gas bladders where a blade meets its stipe
      const RB = ribbonOf(K0, B, SYS, ms);
      tubeList.push(F.profileTubes(net, { rad: sys ? SYS.flow : radT, keep: keepAbove, profile: TC.profile, section: TC.section, sectionFine: TC.sectionFine, sides, fineSides: lod ? 3 : TC.profile || sys ? 6 : 4, fine: (i) => level[i] > cl,
        rings: lod ? 0.7 : 1, minRings: lod ? 10 : 16, u: uOf, v: vOf, shade: () => 0.87, sys, seamless: !!SYS, ...(RB ? { ribbon: RB, tag: (i) => strandRole(B.copy[i]) } : {}) }));
      if (K0.bladder > 0) {
        const sh = RB?.s ?? SYS?.s ?? F.systemThickness(net, rad, {}).s, at = bladderAt(K0), sites = [];
        for (let i = 0; i < P.length; i++) {
          const p = par[i]; if (p < 0 || !(sh[p] < at && sh[i] >= at) || !keepAbove(i)) continue; const d = [P[i][0] - P[p][0], P[i][1] - P[p][1], P[i][2] - P[p][2]];
          sites.push({ c: P[i], dir: d, r: K0.bladder * ms * (0.8 + 0.4 * R()), long: 1.5, u: uOf(i), v: vOf(i) });
        }
        if (sites.length) tubeList.push(F.ellipsoids(sites, { rings: lod ? 6 : 8, sides: lod ? 7 : 10 }));
      }
    } else {
      const keepC = (i) => keepAbove(i) && level[i] <= cl && (!strict || level[i] <= tubeTo);
      /* the plan only where the source is near its budget: a kind whose sweep is many times over is the simplifier's (capTris), which lands lower from the full rings */
      let nC = 0; for (let i = 0; i < P.length; i++) if (par[i] >= 0 && keepC(i)) nC++;
      tubeList.push(F.netTubes(net, { tol: faceTol(lod), rad: radT, keep: keepC, sides, u: uOf, v: vOf, shade: () => 0.85, seamless: !!SYS, ...(nC * sides * 2 * members.length < 150000 ? coralTubePlan(lod) : {}) }));
      tubeList.push(F.netTubes(net, { tol: faceTol(lod), rad: radT, keep: (i) => level[i] > cl && level[i] <= tubeTo, sides: 3, u: uOf, v: vOf, shade: () => 0.9, seamless: !!SYS }));
    }
    // THE TIP HOOK, one option of three kinds: canopy 'cards' (dendrite-cards.js, built by the caller with the atlas), 'pillows' (here: tipBall spheres melted), 'cloud' (later) THE PILLOW CANOPY: balls of random size on a share of the tips (pillowBig of them big: bulges on bulges), a few along the outer branches (pillowAlong), each lifted above its tip (pillowLift radii, so the branch ends show under it); at the crown's rim they hang down (pillowDroop) and some curl under with a lip of smaller balls (pillowCurl); the finest pillowLines levels of branches melt in with them, so the veins rise into the canopy's underside
    const tipBall = (K.tipBall > 0 ? K.tipBall : K.canopy === 'pillows' ? 0.03 : 0) * ms;
    if (tipBall > 0 && SP) {
      // SPHERES BY COUNT: every tip and every point along the outer branches is a site; the radius shrinks as the count grows (the canopy's volume stays near), tips are tried first, a rim site may carry a lip under it; the placing is after the members (one field)
      const last = Math.max(1, K.depth - Math.max(1, Math.round(K.pillowLines)) + 1), ax = B.crown, lift = K.pillowLift, droop = K.pillowDroop * ms, rB = SP.scale * tipBall;
      let rimR = 1e-3; for (let i = 0; i < P.length; i++) if (net.isTip[i]) rimR = Math.max(rimR, Math.hypot(P[i][0] - ax[0], P[i][2] - ax[2]));
      for (let i = 0; i < P.length; i++) {
        const p = par[i]; if (p < 0 || trunkOf[i]) continue;
        if (level[i] >= last) canPrims.push({ a: P[p], b: P[i], ra: rad[p], rb: rad[i], u: uOf(i), v: vOf(i) });
        const tip = !!net.isTip[i]; if (!tip && level[i] < last - 1) continue;
        let r = rB * (1 + (R() - 0.5) * 2 * K.tipBallJitter); if (tip && K.pillowBig > 0 && R() < K.pillowBig) r *= K.pillowBigScale; if (!tip) r *= 0.6 + 0.3 * R();
        const d = [P[i][0] - P[p][0], P[i][1] - P[p][1], P[i][2] - P[p][2]], dl = Math.hypot(...d) || 1, up = [d[0] / dl, d[1] / dl + 1, d[2] / dl], ul = Math.hypot(...up) || 1;
        const c = [P[i][0] + (up[0] / ul) * lift * r, P[i][1] + (up[1] / ul) * lift * r, P[i][2] + (up[2] / ul) * lift * r], ox = c[0] - ax[0], oz = c[2] - ax[2], hd = Math.hypot(ox, oz) || 1e-6, s = clamp(hd / rimR, 0, 1);
        c[1] -= droop * s * s; const pri = tip ? R() * 0.5 : 0.3 + R() * 0.7, me = SP.sites.length; SP.sites.push({ c, r, pri });
        if (K.pillowCurl > 0 && tip && s > 0.6 && R() < K.pillowCurl) {   // the lip curling under: two smaller balls, out and down, each just touching the one above
          const dv = [ox / hd * 0.5, -1, oz / hd * 0.5], dn = Math.hypot(...dv), u = dv.map((x) => x / dn), r1 = r * 0.66, r2 = r * 0.42, t = SP.touch;
          const c1 = c.map((x, k) => x + u[k] * (r + r1) * t), c2 = c1.map((x, k) => x + u[k] * (r1 + r2) * t);
          SP.sites.push({ c: c1, r: r1, pri: pri + 1e-7, need: me }); SP.sites.push({ c: c2, r: r2, pri: pri + 2e-7, need: me + 1 });
        }
      }
    } else if (tipBall > 0) {
      const last = Math.max(1, K.depth - Math.max(1, Math.round(K.pillowLines)) + 1), ax = B.crown, lift = K.pillowLift, droop = K.pillowDroop * ms;
      let rimR = 1e-3; if (droop > 0 || K.pillowCurl > 0) for (let i = 0; i < P.length; i++) if (net.isTip[i]) rimR = Math.max(rimR, Math.hypot(P[i][0] - ax[0], P[i][2] - ax[2]));
      const ball = (i, r) => {
        const p = par[i], d = p >= 0 ? [P[i][0] - P[p][0], P[i][1] - P[p][1], P[i][2] - P[p][2]] : [0, 1, 0], dl = Math.hypot(...d) || 1, up = [d[0] / dl, d[1] / dl + 1, d[2] / dl], ul = Math.hypot(...up) || 1;
        const c = [P[i][0] + (up[0] / ul) * lift * r, P[i][1] + (up[1] / ul) * lift * r, P[i][2] + (up[2] / ul) * lift * r];
        if (droop > 0 || K.pillowCurl > 0) {
          const ox = c[0] - ax[0], oz = c[2] - ax[2], hd = Math.hypot(ox, oz) || 1e-6, s = clamp(hd / rimR, 0, 1); c[1] -= droop * s * s;
          if (K.pillowCurl > 0 && s > 0.6 && R() < K.pillowCurl) {   // the lip curling under: two smaller balls, out and down
            const o1 = [ox / hd, oz / hd]; canPrims.push({ a: [c[0] + o1[0] * r * 0.45, c[1] - r * 0.85, c[2] + o1[1] * r * 0.45], b: null, ra: r * 0.66, rb: r * 0.66, u: 1, v: 1 });
            canPrims.push({ a: [c[0] + o1[0] * r * 0.3, c[1] - r * 1.55, c[2] + o1[1] * r * 0.3], b: null, ra: r * 0.42, rb: r * 0.42, u: 1, v: 1 });
          }
        }
        canPrims.push({ a: c, b: null, ra: r, rb: r, u: 1, v: 1 }); pillows++;
      };
      for (let i = 0; i < P.length; i++) {
        const p = par[i]; if (p < 0 || trunkOf[i]) continue;
        if (level[i] >= last) canPrims.push({ a: P[p], b: P[i], ra: rad[p], rb: rad[i], u: uOf(i), v: vOf(i) });
        if (net.isTip[i] && R() < K.tipBallShare) { let r = tipBall * (1 + (R() - 0.5) * 2 * K.tipBallJitter); if (K.pillowBig > 0 && R() < K.pillowBig) r *= K.pillowBigScale; ball(i, r); }
        else if (K.pillowAlong > 0 && !net.isTip[i] && level[i] >= last - 1 && R() < K.pillowAlong) ball(i, tipBall * (0.45 + 0.35 * R()));
      }
    }
  }
  if (SP?.sites.length) {
    const S = F.spaceSpheres(SP.sites, { count: SP.n, touch: SP.touch, passes: 4, hold: 0.6 });
    for (const s of S.kept) canPrims.push({ a: s.c, b: s.c, ra: s.r, rb: s.r, u: 1, v: 1 });
    pillows = S.kept.filter((s) => s.need == null).length; spacing = { asked: SP.n, placed: pillows, lips: S.kept.length - pillows, sites: SP.sites.length, dropped: S.dropped, minRatio: +S.minRatio.toFixed(4), pairs: S.pairs, radius: +(SP.scale * K0.tipBall).toFixed(4) };
  }
  for (const c of canPrims) if (!c.b) c.b = c.a;
  // the cluster's feet fused into one mass: lumps between them (clusterLumps), melted with every member's base in one field
  if (cluster && basePrims.length) {
    const R = rngOf((K0.seed ?? 1) * 89 + 3), mH = K0.mergeH;
    for (let k = 0; k < Math.round(K0.clusterLumps); k++) { const a = R() * Math.PI * 2, rr = K0.clusterSpread * Math.sqrt(R()) * 0.9, y = R() * mH * 0.5, r = K0.lumpR * (0.8 + 1.0 * R()), c = [Math.cos(a) * rr, y + r * 0.2, Math.sin(a) * rr]; basePrims.push({ a: c, b: c, ra: r, rb: r, u: 0.02, v: 0.02 }); }
  }
  // THE FOOT FITTED TO ITS STRANDS (SYS): the melt's blend no wider than 0.6 of a strand's root radius (a smooth union of blend k cannot draw a line thinner than about k, so a single
  // strand rose from a pod three times its width), and each capsule thinned by the union's own swelling along its chain: hops of length h at blend k put the surface where
  // sum exp(-(d_j - r) / k) = 1, so the radius that lands on the wanted one (tr) is -k ln sum exp(-d_j / k), d_j the distance from that surface point to hop j's axis
  let footBlend = K0.blend;
  if (Number.isFinite(footR) && basePrims.some((c) => c.fit)) {
    const k = (footBlend = Math.max(1e-4, Math.min(K0.blend, 0.6 * footR)));
    const rIn = (tr, h) => { const hh = Math.max(1e-4, h), J = Math.ceil((4 * k) / hh) + 1; let S = Math.exp(-tr / k); for (let j = 1; j <= J; j++) S += 2 * Math.exp(-Math.hypot(tr, (j - 0.5) * hh) / k); return Math.max(tr * 0.2, -k * Math.log(S)); };
    for (const c of basePrims) if (c.fit) { c.ra = rIn(c.ra, c.h); c.rb = rIn(c.rb, c.h); }
  }
  const lodK = [1, 0.6, 0.4, 0.3][lod];
  const field = basePrims.length ? F.fieldMesh(basePrims, { cells: Math.max(24, Math.round(K0.cells * (cluster ? 1.6 : 1) * lodK)), blend: footBlend, smooth: K0.fieldSmooth, simplify: faceTol(lod) }) : null;
  const tubes = F.joinMeshes(tubeList);
  // by count, the melt and the field's cell follow the spheres' size, so a fine canopy stays bubbles (never mush): the blend scales with the radius, the cell about 0.8 of it (capped)
  let canCells = K0.pillowCells > 0 ? K0.pillowCells : K0.cells * 2, canBlend = K0.tipBlend;
  if (SP && spacing) {
    canBlend = K0.tipBlend * SP.scale;
    if (!(K0.pillowCells > 0)) { let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const c of canPrims) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], c.a[a]); hi[a] = Math.max(hi[a], c.a[a]); } canCells = clamp(Math.round(Math.max(...hi.map((h, a) => h - lo[a])) / (0.8 * spacing.radius)), K0.cells * 2, PILLOW_CELLS_MAX); }
    spacing.cells = canCells; spacing.blend = +canBlend.toFixed(4);
  }
  const canopy = canPrims.length ? F.fieldMesh(canPrims, { cells: Math.max(32, Math.round(canCells * lodK)), blend: canBlend, smooth: K0.pillowSmooth >= 0 ? K0.pillowSmooth : K0.fieldSmooth, dilate: K0.pillowDilate || 0, simplify: faceTol(lod) }) : null;
  const ms = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0);
  if (deformOn(K0)) { const S = reachOf([field, tubes, canopy]); for (const m of [field, tubes, canopy]) deformMesh(m, K0, { S }); }   /* the shared deformers, lift and twist (deform.js) */
  return { field, tubes, canopy, tris: (field?.tris ?? 0) + tubes.tris + (canopy?.tris ?? 0), ms, bundle: members[0].B, members: members.map((m) => m.B), pillows, spacing, avoided };
}
