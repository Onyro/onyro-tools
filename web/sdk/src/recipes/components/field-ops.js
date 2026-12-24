// field-ops.js: the general NETWORK and FIELD operations of the component graph. Pure JS, no three.js: Node tests, a Worker and the component graph's `field` op (index.js) all call the same functions. none of them is a one-off for a member: "finding the quickest path between a few points and then branching out to many, and then adding some bends to the lines, and then at the end... a network of interconnected lines and nodes... sweeping those lines so that they can create one form together, and using a VDB to smooth out the whole surface". scatterCap(c, n, R, count, coneDeg, seed, jitter) points on a spherical cap round a direction (Fibonacci, jittered): [{ p, n }] latheSurface(L, count, seed, [t0, t1]) points on a lathe's surface (by area), facing out: [{ p, n, t }] copyToPoints(roots, levels, seed) FOR-EACH, recursive: every copy gets copies of its own, up to three levels deep, each with scale, tint and turn jitter lathe(o) a FLUTED LATHE: a profile curve turned about an axis with ribs (gills), a twist and a bend: a field primitive shortestPathTree(roots, targets, o) the quickest paths from a few roots to many targets over a nearest-neighbour graph (Houdini's Find Shortest Path) bendNetwork(net, o) a smooth noise bend of the lines, nought at the roots, growing up the tree connectTips(net, o) the end network: neighbouring tips glued into a web (Connect Adjacent Pieces) sweepDepth(net, o) every line a tapered capsule whose radius follows its depth (the pipe model: fieldMesh's `web` (how far a vertex sits from a line, for the lace shader's holes) and a grid that coarsens instead of failing; pipeRadius (tipTaper: fine tips), mergeDense (the field only where the network is densest), netTubes (continuous swept tubes with shared joint rings and pointed tips), joinMeshes; fanStrands `edge` (veins denser toward the rim) and `ease` (smooth veins); fanSurface (ruffles and frills growing toward the edge, a scalloped outline), fanRibs (fine near-parallel ribs forking to keep their spacing), membrane (a thin slab skinned between lines only where they run close), tuftsOn (fibre tufts out of a surface) The finest detail (floret bumps, pores) is not here: it is the shader's (lobes.js, skin.js florets / pores), so the mesh stays small and the field cell stays coarse.
import { h3 } from './organic.js';
import { simplifyMesh, FACES } from './simplify.js';

export const FIELD_OPS = [
  { id: 'copy-to-points', words: 'copy a shape onto points, and the copies onto points of their own, up to three levels deep; each copy a little bigger or smaller, tinted and turned its own way', fn: 'copyToPoints', knobs: ['count', 'cone', 'size', 'sizeJitter', 'out', 'tint', 'tintJitter', 'turnJitter', 'stem', 'keep'], consumers: ['coral pillar (florets)', 'cauliflower mass', 'bead clusters (planned)'] },
  { id: 'scatter-cap', words: 'points spread evenly over the cap of a sphere round a direction', fn: 'scatterCap' },
  { id: 'lathe-surface', words: 'points spread evenly over a turned shape, facing out', fn: 'latheSurface' },
  { id: 'fluted-lathe', words: 'turn a profile curve about an axis, with ribs or gills down it, a twist and a bend', fn: 'lathe', knobs: ['profile', 'height', 'flutes', 'fluteDepth', 'fluteSharp', 'twist', 'bend', 'bendDir'], consumers: ['coral pillar stalk and cap', 'cauliflower mound', 'trunks, columns, vases (any recipe)'] },
  { id: 'shortest-path', words: 'the quickest paths from a few roots to many targets, so a few trunks branch out to many tips', fn: 'shortestPathTree', knobs: ['k', 'power', 'up'], consumers: ['coral fan tree', 'lace fans (planned)', 'roots, veins, rivers'] },
  { id: 'bend', words: 'bend lines with a slow noise, still at the roots, more toward the tips', fn: 'bendNetwork', knobs: ['amount', 'size', 'step'] },
  { id: 'connect-tips', words: 'glue neighbouring tips together into a web of lines and nodes', fn: 'connectTips', knobs: ['reach', 'links'] },
  { id: 'sweep-depth', words: 'sweep every line into a tube whose thickness follows how much grows beyond it: a thick trunk, fine lace', fn: 'sweepDepth', knobs: ['rTip', 'rRoot', 'pipe'] },
  { id: 'fork-tips', words: 'split every tip into two or three finer tips, again and again, so the ends always end in finer lace', fn: 'forkTips', knobs: ['levels', 'count', 'spread', 'len', 'share'], consumers: ['coral fan tree (lace crown)', 'lace fans', 'roots, veins'] },
  { id: 'smooth-network', words: 'cut the web\'s links into soft sagging threads and ease every bend, so the network reads organic, not straight', fn: 'smoothNetwork', knobs: ['iterations', 'amount', 'cuts', 'sag'], consumers: ['coral fan tree', 'the Sphere_WithTendrils chain (connect adjacent > subdivide > polywire)'] },
  { id: 'field-mesh', words: 'melt lines, balls and turned shapes into one smooth surface (our VDB), swell or shrink it, smooth it, and mesh it', fn: 'fieldMesh', knobs: ['cells', 'blend', 'dilate', 'smooth'], consumers: ['every coral member', 'shell-sdf (the same smooth union, live on the GPU)'] },
  { id: 'lobes', words: 'bumps on bumps on bumps in the shader: cauliflower lobes over up to five turned octaves, the last a fine granular bead', fn: 'lobes.js cauliflowerLobes', shader: true, consumers: ['coral members (skin florets)', 'clouds (showcase, planned)'] },
  { id: 'reaction-diffusion', words: 'two chemicals that feed and kill each other until they settle into a maze, spots or holes; baked once into a tiling texture', fn: 'rd.js grayScott (baked by tools/recipes/rd-bake.mjs)', shader: true, consumers: ['brain lump (maze)', 'pores (spots)', 'sponge and perforated lace (holes)', 'strata, skins, fabrics (any recipe)'] },
  { id: 'fan-strands', words: 'a fan of fine lines: the quickest paths from one base out over a cupped, ruffled sector, so a few veins fork out to many lines at the rim; melted, they bunch into a webbed fan', fn: 'fanStrands', knobs: ['width', 'height', 'open', 'cup', 'ruffle', 'strands', 'fork'], consumers: ['coral fan tree (fan heads)', 'bouquet heads', 'sea fans, leaves with veins, wings (any recipe)'] },
  { id: 'web', words: 'glue every line\'s points to their neighbours, pass after pass at shrinking reach, so the lines join into a web, coarse between the veins and fine at the rim (mycelial)', fn: 'webNetwork', knobs: ['reaches', 'links', 'from'], consumers: ['fan heads', 'the mycelial Lens (planned)', 'lace crowns'] },
  { id: 'crust', words: 'short lines grown on a trunk\'s surface, along it and round it, lifting off and settling, so the field melts them into one crusted, grown skin', fn: 'crustOn', knobs: ['count', 'r', 'length', 'around', 'lift', 'bias', 'florets', 'clump', 'spread', 'vLine', 'flake'], consumers: ['coral fan tree trunks', 'bark, lichen-crusted posts, encrusted rocks (any network)'] },
  { id: 'trunks', words: 'many trunks from one base: they share the column below a split, then rise apart, each leaning and as tall as it likes, each with its own head', fn: 'field-part.js networkOf (trunks)', knobs: ['count', 'split', 'spread', 'lean', 'jitter', 'head'], consumers: ['coral fan tree (three to six trunks)', 'multi-stem trees and shrubs (planned)'] },
  { id: 'bouquet', words: 'a hand-tied bouquet: stems added at one turn spiral into a twisted trunk below the binding, then flare to their heads: a dome, a one-sided fan, a tall line or a cascade, with focal heads, filler, tall lines and a skirt', fn: 'bouquetNet', knobs: ['stems', 'focal', 'bind', 'reach', 'shape', 'twist', 'filler', 'lines', 'skirt'], consumers: ['coral bouquets (four variations)', 'real flower bouquets and arrangements (planned)', 'clumps of trees'] },
  { id: 'combed', words: 'fine fibres combed along a direction in the shader: striations down a trunk, ripples on flowing ground', fn: 'lobes.js combed', shader: true, consumers: ['coral trunks and stalks', 'the combed ground', 'grass combed by wind (planned)'] },
  { id: 'tubes', words: 'sweep lines into plain tubes, thick to thin by how much grows beyond them, ending in fine points: lines stay lines, cheap, never melted', fn: 'netTubes', knobs: ['sides', 'tipTaper'], consumers: ['fan veins', 'lace crowns', 'tendrils', 'roots, wires, hair (any network)'] },
  // a sweep with a drawn thickness and cut, and a drawn bend, both able to run back over themselves
  { id: 'profile-sweep', words: 'sweep every strand along frames that never twist, its thickness drawn root to tip (swellings, pinches, bulbs that overhang) and its cut a drawn outline (round, ribbon, ribbed, fluted), rounded at the tips', fn: 'profileTubes', knobs: ['profile', 'section', 'sides', 'rings'], consumers: ['tendrils (the radial bundle, bare)', 'vines and creepers (planned)', 'ribbon kelp (planned)'] },
  { id: 'shape-bend', words: 'bend every strand by a drawn side view, so each ends in a hook, a curl or a loop, every branch carried with it', fn: 'shapeNetwork', knobs: ['turn'], consumers: ['tendrils', 'fiddleheads and fern croziers (planned)'] },
  { id: 'space-spheres', words: 'place spheres on tips and along branches so no two sit on top of each other: each kept just touching its neighbours, nudged apart, dropped when there is no room', fn: 'spaceSpheres', knobs: ['count', 'touch'], consumers: ['the ivory fan tree\'s pillow canopy', 'bubble and foam crowns (planned)', 'berry clusters (planned)'] },
  { id: 'merge-dense', words: 'melt lines into one surface only where the network is densest (its finest ends), so the blobbing forms a frilled, beaded rim and nowhere else', fn: 'mergeDense', knobs: ['reach', 'min', 'rimFrom'], consumers: ['fan heads (the rim)', 'lace crowns', 'the mycelial Lens (planned)'] },
  { id: 'tree-skeleton', words: 'a real tree\'s branching: a leaning trunk, then branch chains grown into a crown by space colonisation (the botany trees\' own skeleton), as one network to sweep, fork and melt', fn: 'field-part.js treeNet (botany/colonize.js)', knobs: ['height', 'lean', 'curve', 'crown'], consumers: ['the coral tree', 'bare winter trees and driftwood (planned)'] },
  // one flat L-system copied round a circle
  { id: 'radial-lsystem-bundle', words: 'one flat L-system, a very long trunk line ending in a fan of fine branches bent outward at its first joint, copied round a circle with its own scale and seed each time: the trunk lines run up together into one braided trunk, the fans radiate into one rounded crown; swept by depth and melted at the foot', fn: 'lbundle.js radialBundle, bundleMeshes', knobs: ['count', 'ring', 'scaleJitter', 'trunk', 'limbs', 'fan', 'depth', 'spread', 'ratio', 'bend', 'flat', 'lean', 'sCurve', 'twist', 'drift', 'mergeH', 'flare', 'lumps'], consumers: ['the coral tree', 'sea fans and fan trees', 'bare winter trees, mycelial tufts, root bundles (planned)'] },
  { id: 'lift-settle', words: 'a slight upward wind on bare branches, settled like a soft-body sim: the thin outer branches and tips curl up most, the trunk barely moves, every line keeps its length', fn: 'liftSettle', knobs: ['lift', 'p', 'falloff', 'iterations', 'swirl'], consumers: ['coral tree (radial L-system bundle)', 'live sway rest pose (planned)'] },
  { id: 'dendrite-cards', words: 'fill a crown\'s masses with fine branching drawn on small curved cards, grown from the same branching rules into an atlas, standing along the branches\' flow and facing out of each mass, so the limbs disappear into dense cloud domes; the pattern a fine lacy net (lines dividing again and again and fusing where they meet, every mip level redrawn so the lines stay lines far off), cards wrapping the limbs and the limbs easing into the cards\' stems', fn: 'dendrite-cards.js crownCards, netAtlasLines, atlasMips, cardStems', knobs: ['cardNet', 'cardLevel', 'cardLayers', 'cardScale', 'tipCards', 'tipCardSize', 'massPull', 'masses', 'limbCards', 'limbCardScale', 'netMinLen', 'netJoin', 'netCurl', 'cardLine'], consumers: ['coral tree (radial L-system bundle)', 'winter crowns, sea fans, frost (planned)'] },
  { id: 'strata', words: 'layered sheets stacked across a direction in the shader, flowing and pinching, a groove under each: poured clay on a trunk, banded rock in the strata land', fn: 'lobes.js strata', shader: true, knobs: ['freq', 'warp', 'warpScale'], consumers: ['the coral tree\'s trunk', 'the strata land (planned)'] },
  { id: 'fan-surface', words: 'a cupped fan of a surface whose rim ruffles in slow waves and frills in quick ones, growing toward the edge, with a scalloped outline', fn: 'fanSurface', knobs: ['width', 'height', 'open', 'cup', 'ruffle', 'ruffles', 'frill', 'frills', 'scallop', 'scallops', 'lobeCup', 'lobeTwist', 'split', 'splits'], consumers: ['fan heads', 'sea fans, petals, ear fungi, lettuce-leaf edges (any recipe)'] },
  { id: 'ribs', words: 'many fine ribs leaving a stem side by side, running near parallel out to the rim, a new one forking in wherever two part too far, so the spacing stays even', fn: 'fanRibs', knobs: ['base', 'gap', 'rows', 'wander', 'relax'], consumers: ['fan heads (the sheet)', 'gills under a cap', 'feathers, palm fronds, shells (any recipe)'] },
  { id: 'membrane', words: 'skin a thin translucent sheet between neighbouring lines where they run close, sagging between them so the lines stand as ridges, torn open where they part', fn: 'membrane', knobs: ['reach', 'sag', 'thick', 'midU', 'ribU'], consumers: ['fan heads (the sheet)', 'leaves between veins', 'wings, webbed feet', 'the mycelial Lens (planned)'] },
  { id: 'tufts', words: 'tufts of short fibres grown out of a surface, outward and leaning along it, curling as they go, only each tuft\'s foot melted into the surface: a shaggy, fibrous skin', fn: 'tuftsOn', knobs: ['count', 'fibres', 'length', 'r', 'lean', 'splay', 'curl'], consumers: ['coral fan tree trunks', 'lichen and moss tufts on posts and rocks, fur, grass tussocks (any network)'] },
  { id: 'system-thickness', words: 'one thickness across a whole branching system: every fork\'s branches start exactly as thick as their parent there and thin smoothly on, and a drawn curve from the root to every tip sets how thick each part is, blended with the flow rule', fn: 'systemThickness', knobs: ['join', 'w', 'curve'], consumers: ['tendrils', 'coral tree', 'ivory fan tree', 'seaweed ribbons'] },
  { id: 'ribbon-sweep', words: 'sweep a strand as a flat ribbon: its own width from root to tip (a narrow stipe widening into a broad blade, tapering at the tip), a twist along its length, and edges that ruffle in waves, stronger toward the tip; the blade may face its own bend (hint: it sweeps like a flame, not edge-on), each strand tagged by its role for the look', fn: 'profileTubes (ribbon)', knobs: ['width', 'twist', 'ruffle', 'ruffleFreq', 'ruffleTip', 'hint', 'tag'], consumers: ['seaweed ribbons', 'seaweed, pearl flame', 'tendrils (flat cut)'] },
  { id: 'ellipsoids', words: 'small stretched spheres along a strand: gas bladders where a blade meets its stipe, pods, beads or berries', fn: 'ellipsoids', knobs: ['r', 'long'], consumers: ['seaweed ribbons (bladders)'] },
];
export const fieldOpById = (id) => FIELD_OPS.find((o) => o.id === id) ?? null;

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]), unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t;
const basis = (n) => { const t = unit(cross(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])); return [t, cross(n, t)]; };
const GOLD = Math.PI * (3 - Math.sqrt(5));

/** a smooth, non-overshooting curve through [[t, r], ...] (monotone cubic) -> r(t); the same as organic.js profileFn, kept here so this module stands alone in a Worker */
export function rampFn(pts) {
  const P = [...pts].map((p) => [+p[0], +p[1]]).sort((a, b) => a[0] - b[0]), n = P.length; if (n === 1) return () => P[0][1];
  const d = [], m = new Array(n); for (let i = 0; i < n - 1; i++) d.push((P[i + 1][1] - P[i][1]) / Math.max(1e-9, P[i + 1][0] - P[i][0]));
  m[0] = d[0]; m[n - 1] = d[n - 2]; for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  return (t) => {
    if (t <= P[0][0]) return P[0][1]; if (t >= P[n - 1][0]) return P[n - 1][1];
    let i = 0; while (i < n - 2 && t > P[i + 1][0]) i++;
    const hh = P[i + 1][0] - P[i][0], u = (t - P[i][0]) / hh, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * P[i][1] + (u3 - 2 * u2 + u) * hh * m[i] + (-2 * u3 + 3 * u2) * P[i + 1][1] + (u3 - u2) * hh * m[i + 1];
  };
}

// ------------------------------------------------------------------------------------------------ points
/** count points on the cap of a sphere (centre c, radius R) round the unit direction n, out to coneDeg from it; jitter 0..1 loosens the even spread */
export function scatterCap(c, n, R, count, coneDeg = 90, seed = 1, jitter = 0.5) {
  const out = [], [t, b] = basis(unit(n)), cz = Math.cos(clamp(coneDeg, 1, 180) * Math.PI / 180), N = Math.max(0, Math.round(count));
  for (let k = 0; k < N; k++) {
    const z = 1 - (1 - cz) * clamp((k + 0.5 + (h3(seed, k, 1) - 0.5) * jitter) / N, 0, 1), r = Math.sqrt(Math.max(0, 1 - z * z)), a = k * GOLD + (h3(seed, k, 2) - 0.5) * jitter * 1.6;
    const d = add(add(mul(t, Math.cos(a) * r), mul(b, Math.sin(a) * r)), mul(unit(n), z)); out.push({ p: add(c, mul(d, R)), n: d });
  }
  return out;
}
/** count points over a lathe's surface between t0 and t1 of its height, spread by area, facing out (L: a lathe() primitive) */
export function latheSurface(L, count, seed = 1, span = [0, 1]) {
  const S = 64, w = [], [t0, t1] = span; let tot = 0;
  for (let i = 0; i < S; i++) { const t = lerp(t0, t1, (i + 0.5) / S), r = Math.max(0, L.r(t)), dr = (L.r(Math.min(1, t + 0.01)) - L.r(Math.max(0, t - 0.01))) / 0.02, a = r * Math.hypot(1, dr / L.h); w.push(a); tot += a; }
  const out = [], N = Math.max(0, Math.round(count));
  for (let k = 0; k < N; k++) {
    let x = ((k + h3(seed, k, 3)) / N) * tot, i = 0; while (i < S - 1 && x > w[i]) { x -= w[i]; i++; }
    const t = lerp(t0, t1, (i + clamp(x / (w[i] || 1), 0, 1)) / S), th = k * GOLD * 3.1 + h3(seed, k, 4) * 0.9, r = Math.max(0, L.r(t)), dr = (L.r(Math.min(1, t + 0.01)) - L.r(Math.max(0, t - 0.01))) / 0.02 / L.h;
    const ax = L.axisAt(t), dir = [Math.cos(th), 0, Math.sin(th)], p = [ax[0] + dir[0] * r, L.y0 + t * L.h, ax[1] + dir[2] * r];
    out.push({ p, n: unit([dir[0], -dr, dir[2]]), t });
  }
  return out;
}

/**
 * FOR-EACH copy to points, recursive. roots: [{ p, n, r, tint }] (from any scatter); levels: [{ count, cone (deg), size (child radius as a share of its parent's), sizeJitter (0..1),
 * out (how far out the child's centre sits, in parent radii), tint (added to the parent's), tintJitter, turnJitter (deg: each child's direction turned at random), stem (0..1: a stem
 * from the parent's centre, as a share of the child's radius; 0 none), keep (0..1: the share of copies kept) }]. Returns every copy: [{ p, n, r, depth, tint, parent, stem }].
 * The roots are depth 0 and are included; three levels at most (a cauliflower is lumps on lumps on lumps).
 */
export function copyToPoints(roots, levels = [], seed = 1) {
  const out = [], L = levels.slice(0, 3);
  const grow = (node, d) => {
    out.push(node); const lv = L[d]; if (!lv) return;
    const s = (seed * 131 + out.length * 7919) >>> 0, pts = scatterCap(node.p, node.n, node.r * (lv.out ?? 0.85), lv.count ?? 6, lv.cone ?? 75, s, 0.7);
    pts.forEach((q, k) => {
      if (h3(s, k, 11) > (lv.keep ?? 1)) return;
      const tj = (lv.turnJitter ?? 0) * Math.PI / 180, ax = unit(cross(q.n, [h3(s, k, 12) - 0.5, h3(s, k, 13) - 0.5, h3(s, k, 14) - 0.5])), a = (h3(s, k, 15) - 0.5) * 2 * tj;
      const c = Math.cos(a), sn = Math.sin(a), n = unit(add(add(mul(q.n, c), mul(cross(ax, q.n), sn)), mul(ax, dot(ax, q.n) * (1 - c))));
      const r = node.r * (lv.size ?? 0.45) * (1 + ((h3(s, k, 16) - 0.5) * 2) * (lv.sizeJitter ?? 0.2)), tint = clamp(node.tint + (lv.tint ?? 0) + (h3(s, k, 17) - 0.5) * 2 * (lv.tintJitter ?? 0), 0, 1);
      grow({ p: q.p, n, r, depth: d + 1, tint, parent: node, stem: lv.stem ?? 0 }, d + 1);
    });
  };
  for (const r0 of roots) grow({ p: r0.p, n: unit(r0.n ?? [0, 1, 0]), r: r0.r ?? 0.1, depth: 0, tint: r0.tint ?? 0.5, parent: null, stem: 0 }, 0);
  return out;
}
/** copies as field primitives: a ball each, and a stem capsule from its parent where stem > 0 (v: depth share, u: tint) */
export function copiesToPrims(copies, o = {}) {
  const prims = [], D = Math.max(1, o.depths ?? 3), skip0 = o.skipRoots !== false;
  for (const c of copies) {
    if (skip0 && c.depth === 0) continue; const v = clamp((o.v0 ?? 0.55) + (1 - (o.v0 ?? 0.55)) * c.depth / D, 0, 1);
    prims.push({ a: c.p, b: c.p, ra: c.r, rb: c.r, u: c.tint, v });
    if (c.stem > 0 && c.parent) prims.push({ a: c.parent.p, b: c.p, ra: c.r * c.stem * 1.25, rb: c.r * c.stem, u: c.tint, v: v - 0.08 });
  }
  return prims;
}

// ------------------------------------------------------------------------------------------------ the fluted lathe
/**
 * A profile turned about +Y, as a field primitive. o: { profile [[t, r (m)], ...] (t 0 foot .. 1 top), height (m), y0, flutes (count of ribs), fluteDepth (share of the radius the valleys
 * go in), fluteSharp (0 round .. 1 knife-edged ridges), fluteSpan [t0, t1] (where the ribs are), twist (deg over the height), bend (m: the top's offset), bendDir (deg about Y), seed,
 * u (tint), v: [foot, top] (the depth attribute along it) }. Returns { kind: 'lathe', sdf(x, y, z), r(t), axisAt(t), bounds: [min, max], y0, h, u, vAt(y) }.
 */
export function lathe(o = {}) {
  const r = rampFn(o.profile ?? [[0, 0.1], [1, 0.1]]), h = Math.max(1e-3, o.height ?? 1), y0 = o.y0 ?? 0, F = Math.max(0, Math.round(o.flutes ?? 0)), fd = clamp(o.fluteDepth ?? 0.15, 0, 0.9);
  const sharp = clamp(o.fluteSharp ?? 0.5, 0, 1), qexp = lerp(1, 4, sharp), [f0, f1] = o.fluteSpan ?? [0, 1], tw = (o.twist ?? 0) * Math.PI / 180, bd = (o.bendDir ?? 0) * Math.PI / 180, bend = o.bend ?? 0, seed = o.seed ?? 1;
  const ph = h3(seed, 5, 5) * Math.PI * 2, wob = o.fluteJitter ?? 0.3, vv = o.v ?? [0.1, 0.5];
  const at = o.at ?? [0, 0], axisAt = (t) => { const k = bend * t * t; return [at[0] + Math.cos(bd) * k, at[1] + Math.sin(bd) * k]; };
  let rmax = 0; for (let i = 0; i <= 64; i++) rmax = Math.max(rmax, r(i / 64));
  const fluteAt = (th, t) => {
    if (!F || t < f0 - 0.05 || t > f1 + 0.05) return 0; const fade = clamp(Math.min(t - f0 + 0.05, f1 + 0.05 - t) / 0.1, 0, 1);
    const a = F * (th + tw * t) + wob * Math.sin(th * 3 + t * 7 + ph) * 1.2, ridge = Math.pow(0.5 + 0.5 * Math.cos(a), 1 / qexp);
    return (1 - ridge) * fade;
  };
  const sdf = (x, y, z) => {
    const t = (y - y0) / h, tc = clamp(t, 0, 1), ax = axisAt(tc), dx = x - ax[0], dz = z - ax[1], rho = Math.hypot(dx, dz);
    const R = Math.max(0, r(tc)) * (1 - fd * fluteAt(Math.atan2(dz, dx), tc)), side = (rho - R) * 0.8;
    return Math.max(side, y0 - y, y - (y0 + h));
  };
  const pad = Math.abs(bend);
  return { kind: 'lathe', sdf, r, axisAt, y0, h, u: o.u ?? 0.5, vAt: (y) => lerp(vv[0], vv[1], clamp((y - y0) / h, 0, 1)), bounds: [[at[0] - rmax - pad, y0, at[1] - rmax - pad], [at[0] + rmax + pad, y0 + h, at[1] + rmax + pad]], rmax };
}

// ------------------------------------------------------------------------------------------------ the network
/**
 * The quickest paths from roots to targets: every point joins its k nearest neighbours; a path's cost is the sum of its hops' lengths to the power `power` (above 1, many short hops win,
 * so paths gather into shared trunks and split late); `up` (0..) makes hops that go down dearer, so the tree climbs. Returns { pts, parent (-1 at a root), tips (targets reached beyond each
 * node, itself included), hops, order (0 at the roots .. 1 at the farthest tip), isTip }.
 */
export function shortestPathTree(roots, targets, o = {}) {
  const pts = [...roots, ...targets].map((p) => p.slice(0, 3)), N = pts.length, R = roots.length, k = Math.max(2, o.k ?? 8), pw = o.power ?? 2, up = o.up ?? 0.5;
  const nb = new Array(N);
  // the k nearest (brute force: a member has a few thousand points at most)
  for (let i = 0; i < N; i++) {
    const best = []; for (let j = 0; j < N; j++) { if (j === i) continue; const d = len(sub(pts[i], pts[j])); if (best.length < k) { best.push([d, j]); best.sort((a, b) => a[0] - b[0]); } else if (d < best[k - 1][0]) { best[k - 1] = [d, j]; best.sort((a, b) => a[0] - b[0]); } }
    nb[i] = best;
  }
  const adj = Array.from({ length: N }, () => []); for (let i = 0; i < N; i++) for (const [d, j] of nb[i]) { adj[i].push([j, d]); adj[j].push([i, d]); }
  const dist = new Float64Array(N).fill(Infinity), parent = new Int32Array(N).fill(-1), hops = new Int32Array(N), heap = [];
  const push = (d, i) => { heap.push([d, i]); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let c = 0; for (;;) { const l = 2 * c + 1, r = l + 1; let m = c; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return top; };
  const cost = (i, j, l) => Math.pow(l, pw) * (1 + up * Math.max(0, -(pts[j][1] - pts[i][1]) / (l || 1e-9)));
  for (let i = 0; i < R; i++) { dist[i] = 0; push(0, i); }
  for (;;) {
    while (heap.length) {
      const [d, i] = pop(); if (d > dist[i]) continue;
      for (const [j, l] of adj[i]) { const c = d + cost(i, j, l); if (c < dist[j]) { dist[j] = c; parent[j] = i; hops[j] = hops[i] + 1; push(c, j); } }
    }
    // the nearest-neighbour graph can fall apart (a crown cluster far above its trunk's points): bridge the closest unreached point to what is reached, then go on
    let bu = -1, bv = -1, bd = Infinity;
    for (let v = 0; v < N; v++) { if (Number.isFinite(dist[v])) continue; for (let u = 0; u < N; u++) { if (!Number.isFinite(dist[u])) continue; const d = len(sub(pts[u], pts[v])); if (d < bd) { bd = d; bu = u; bv = v; } } }
    if (bv < 0) break;
    adj[bu].push([bv, bd]); adj[bv].push([bu, bd]); dist[bv] = dist[bu] + cost(bu, bv, bd); parent[bv] = bu; hops[bv] = hops[bu] + 1; push(dist[bv], bv);
  }
  const tips = new Float64Array(N), order = [...Array(N).keys()].sort((a, b) => dist[b] - dist[a]), isTargetLeaf = new Uint8Array(N);
  for (let i = R; i < N; i++) tips[i] = 1;
  for (const i of order) if (parent[i] >= 0) tips[parent[i]] += tips[i];
  const kids = new Int32Array(N); for (let i = 0; i < N; i++) if (parent[i] >= 0) kids[parent[i]]++;
  for (let i = R; i < N; i++) isTargetLeaf[i] = kids[i] === 0 && Number.isFinite(dist[i]) ? 1 : 0;
  let mh = 1; for (let i = 0; i < N; i++) if (Number.isFinite(dist[i])) mh = Math.max(mh, hops[i]);
  return { pts, parent: Array.from(parent), tips: Array.from(tips), hops: Array.from(hops), order: Array.from(hops, (h) => h / mh), isTip: Array.from(isTargetLeaf), extra: [] };
}
/** cut every hop longer than `step` into short ones (so a bend shows inside it), then bend all points by a smooth noise: amount (m at the top), size (m: the noise's wavelength), still at the roots */
export function bendNetwork(net, o = {}) {
  const step = o.step ?? 0.08, amt = o.amount ?? 0.1, sz = Math.max(0.05, o.size ?? 0.8), seed = o.seed ?? 3, pts = net.pts.map((p) => p.slice()), parent = net.parent.slice(), tips = net.tips.slice(), order = net.order.slice(), hops = net.hops.slice(), isTip = net.isTip.slice();
  const n0 = pts.length;
  for (let i = 0; i < n0; i++) {
    const p = parent[i]; if (p < 0) continue; const l = len(sub(pts[i], pts[p])), m = Math.floor(l / step); if (m < 1) continue;
    let prev = p; for (let s = 1; s <= m; s++) { const f = s / (m + 1); pts.push(add(pts[p], mul(sub(pts[i], pts[p]), f))); parent.push(prev); tips.push(tips[i]); order.push(lerp(order[p], order[i], f)); hops.push(hops[i]); isTip.push(0); prev = pts.length - 1; }
    parent[i] = prev;
  }
  const W = [0, 1, 2, 3, 4, 5].map((k) => ({ w: unit([h3(seed, k, 1) - 0.5, h3(seed, k, 2) - 0.5, h3(seed, k, 3) - 0.5]), f: (0.7 + h3(seed, k, 4) * 0.9) * 2 * Math.PI / sz, ph: h3(seed, k, 5) * 6.283 }));
  const noise = (p, ax) => { let s = 0; for (let k = 0; k < 3; k++) { const q = W[(k + ax * 2) % 6]; s += Math.sin(dot(p, q.w) * q.f * (1 + k * 0.7) + q.ph + ax) / (1 + k); } return s / 1.83; };
  const root = net.pts[0], H = Math.max(1e-3, ...net.pts.map((p) => p[1] - root[1]));
  for (let i = 0; i < pts.length; i++) { if (parent[i] < 0) continue; const p = pts[i], g = Math.pow(clamp((p[1] - root[1]) / H, 0, 1.2), 0.8) * amt; pts[i] = [p[0] + noise(p, 0) * g, p[1] + noise(p, 1) * g * 0.5, p[2] + noise(p, 2) * g]; }
  return { ...net, pts, parent, tips, order, hops, isTip };
}
/** the end network: each tip linked to up to `links` other tips within `reach` (m), so the crown's ends are glued into a web; returns the net with extra edges [[i, j], ...] */
export function connectTips(net, o = {}) {
  const reach = o.reach ?? 0.08, L = o.links ?? 2, tipIds = net.isTip.map((t, i) => (t ? i : -1)).filter((i) => i >= 0), extra = [...(net.extra ?? [])], seen = new Set();
  for (const i of tipIds) {
    const near = []; for (const j of tipIds) { if (j === i) continue; const d = len(sub(net.pts[i], net.pts[j])); if (d < reach) near.push([d, j]); }
    near.sort((a, b) => a[0] - b[0]); for (const [, j] of near.slice(0, L)) { const key = i < j ? i + ',' + j : j + ',' + i; if (seen.has(key)) continue; seen.add(key); extra.push([i, j]); }
  }
  return { ...net, extra };
}
/** the tips beyond every node again (leaves 1), after ops that add points out of index order (bend's cuts, forks): walk the parents by depth */
export function retip(parent) {
  const N = parent.length, depth = new Int32Array(N).fill(-1), tips = new Float64Array(N), kids = new Int32Array(N);
  const dOf = (i) => { const st = []; let j = i; while (j >= 0 && depth[j] < 0) { st.push(j); j = parent[j]; } let d = j >= 0 ? depth[j] : -1; while (st.length) depth[st.pop()] = ++d; return depth[i]; };
  for (let i = 0; i < N; i++) { dOf(i); if (parent[i] >= 0) kids[parent[i]]++; }
  const by = [...Array(N).keys()].sort((a, b) => depth[b] - depth[a]);
  for (const i of by) { if (!kids[i]) tips[i] += 1; if (parent[i] >= 0) tips[parent[i]] += tips[i]; }
  return { tips: Array.from(tips), kids };
}
/*
 * EXTREMITIES SPLIT FINER: every tip forks into `count` shorter tips, `levels` times; each child runs on from its
 * parent's heading turned by up to `spread` degrees and is `len` of its parent hop long. o: { levels (1..3), count (2..4), spread (deg), len (0..1), share (0..1: the tips that fork), seed }
 */
export function forkTips(net, o = {}) {
  const pts = net.pts.map((p) => p.slice()), parent = net.parent.slice(), order = net.order.slice(), hops = net.hops.slice(), isTip = net.isTip.slice(), seed = o.seed ?? 9;
  const L = clamp(Math.round(o.levels ?? 2), 0, 3), C = clamp(Math.round(o.count ?? 2), 1, 4), spread = (o.spread ?? 32) * Math.PI / 180, lf = o.len ?? 0.6, share = o.share ?? 1;
  let front = isTip.map((t, i) => (t ? i : -1)).filter((i) => i >= 0 && i < (net.crownEnd ?? Infinity));
  for (let lv = 0; lv < L; lv++) {
    const next = [];
    for (const i of front) {
      const p = parent[i]; if (p < 0 || h3(seed + lv, i, 41) > share) continue; const d = sub(pts[i], pts[p]), l = len(d); if (l < 1e-6) continue; const dir = unit(d), [t, b] = basis(dir);
      for (let c = 0; c < C; c++) {
        const a = (c / C) * Math.PI * 2 + h3(seed + lv, i, 42 + c) * 2.4, s = spread * (0.55 + 0.45 * h3(seed + lv, i, 50 + c)), nd = unit(add(mul(dir, Math.cos(s)), mul(add(mul(t, Math.cos(a)), mul(b, Math.sin(a))), Math.sin(s))));
        pts.push(add(pts[i], mul(nd, l * lf * (0.75 + 0.5 * h3(seed + lv, i, 60 + c))))); parent.push(i); order.push(1); hops.push(hops[i] + 1); isTip.push(1); next.push(pts.length - 1);
      }
      isTip[i] = 0;
    }
    front = next;
  }
  const { tips } = retip(parent);
  return { ...net, pts, parent, tips, order, hops, isTip, crownEnd: pts.length };
}
/*
 * SUBDIVIDE AND SMOOTH the network: every web link cut into `cuts` pieces that sag out from the crown's middle, so the web
 * reads as soft organic threads, not straight struts; then `iterations` passes pull every inner point toward the mean of its parent and children (amount 0..1), roots and tips held.
 */
export function smoothNetwork(net, o = {}) {
  const pts = net.pts.map((p) => p.slice()), parent = net.parent.slice(), N0 = pts.length, it = Math.max(0, o.iterations ?? 2), a = clamp(o.amount ?? 0.5, 0, 1), cuts = Math.max(1, Math.round(o.cuts ?? 3)), sag = o.sag ?? 0.25;
  const kids = Array.from({ length: N0 }, () => []); for (let i = 0; i < N0; i++) if (parent[i] >= 0) kids[parent[i]].push(i);
  for (let r = 0; r < it; r++) {
    const nx = pts.map((p) => p.slice());
    for (let i = 0; i < N0; i++) { if (parent[i] < 0 || !kids[i].length) continue; const ks = kids[i], m = [0, 0, 0]; for (const k of ks) for (let c = 0; c < 3; c++) m[c] += pts[k][c] / ks.length; const avg = mul(add(pts[parent[i]], m), 0.5); nx[i] = add(pts[i], mul(sub(avg, pts[i]), a)); }
    for (let i = 0; i < N0; i++) pts[i] = nx[i];
  }
  // the web: each link a chain of cuts, bowed out from the centre of its two ends' parents (a soft thread)
  const extra = [], cen = (i) => pts[parent[i] >= 0 ? parent[i] : i];
  for (const [i, j] of net.extra ?? []) {
    const A = pts[i], B = pts[j], mid = mul(add(A, B), 0.5), out = unit(sub(mid, mul(add(cen(i), cen(j)), 0.5))), l = len(sub(B, A)); let prev = i;
    for (let c = 1; c < cuts; c++) { const f = c / cuts, bow = Math.sin(f * Math.PI) * l * sag; pts.push(add(add(A, mul(sub(B, A), f)), mul(out, bow))); extra.push([prev, pts.length - 1]); prev = pts.length - 1; }
    extra.push([prev, j]);
  }
  const pad = pts.length - N0, ext = (arr, v) => arr.concat(new Array(pad).fill(v));
  return { ...net, pts, parent: ext(parent, -2), tips: ext(net.tips, 1), order: ext(net.order, 1), hops: ext(net.hops, 0), isTip: ext(net.isTip, 0), extra };
}
/*
 * every node's radius by the pipe model: rTip * (tips beyond it)^(1 / pipe), at most rRoot (Leonardo's rule at pipe 2), or the net's own `rad`; tipTaper (0..1) thins every
 * leaf's end, so a line ends in a FINE TIP, never a blob
 */
export function pipeRadius(net, o = {}) {
  const rT = o.rTip ?? 0.006, rR = o.rRoot ?? 0.12, pipe = o.pipe ?? 2.2, taper = o.tipTaper ?? 1, N = net.pts.length, kids = new Int32Array(N), out = new Float64Array(N);
  for (let i = 0; i < N; i++) if (net.parent[i] >= 0) kids[net.parent[i]]++;
  for (let i = 0; i < N; i++) out[i] = (net.rad && net.rad[i] != null ? net.rad[i] : Math.min(rR, rT * Math.pow(Math.max(1, net.tips[i]), 1 / pipe))) * (kids[i] === 0 && net.parent[i] >= 0 ? taper : 1);
  return out;
}
/** every hop as a tapered capsule (pipeRadius); v = the order (0 trunk .. 1 tip), u = a tint ramp by order. Round 4: each tree hop carries i (its child node), each web link e: true */
export function sweepDepth(net, o = {}) {
  const rT = o.rTip ?? 0.006, u0 = o.u0 ?? 0.2, u1 = o.u1 ?? 0.8, uCurve = o.uCurve ?? 1.5, out = [], R = pipeRadius(net, o), uOf = (i) => lerp(u0, u1, Math.pow(net.order[i], uCurve));
  for (let i = 0; i < net.pts.length; i++) { const p = net.parent[i]; if (p < 0) continue; out.push({ a: net.pts[p], b: net.pts[i], ra: R[p] * (net.parent[p] < 0 ? 1.15 : 1), rb: R[i], u: uOf(i), v: net.order[i], i }); }
  for (const [i, j] of net.extra ?? []) out.push({ a: net.pts[i], b: net.pts[j], ra: rT * 0.8, rb: rT * 0.8, u: uOf(i), v: 1, e: true });
  return out;
}
/*
 * "the veins, they can be lines, they don't need to be VDBs, but as they enter the finest, densest network of lines towards the edge,
 * that's where the blobbing can begin"): a capsule is DENSE when at least `min` other capsules' middles lie within `reach` (m) of its own, and it passes `where` (a test on the capsule,
 * e.g. the radial share of a fan). Dense capsules go to the field (fieldMesh: they melt into one frilled, beaded surface); the rest stay LINES (netTubes / tubesMesh). A tree network is
 * sparse at its trunk (paths share it) and densest at its tips, so the field begins where the network ends, by itself. o: { reach, min, where } -> { dense: Uint8Array, count }
 */
export function mergeDense(caps, o = {}) {
  const reach = Math.max(1e-5, o.reach ?? 0.02), min = o.min ?? 6, where = o.where ?? null, N = caps.length, M = new Float64Array(N * 3), grid = new Map(), dense = new Uint8Array(N);
  const key = (x, y, z) => Math.floor(x / reach) + ',' + Math.floor(y / reach) + ',' + Math.floor(z / reach);
  for (let k = 0; k < N; k++) { const c = caps[k]; for (let a = 0; a < 3; a++) M[3 * k + a] = (c.a[a] + c.b[a]) / 2; const kk = key(M[3 * k], M[3 * k + 1], M[3 * k + 2]); let L = grid.get(kk); if (!L) grid.set(kk, (L = [])); L.push(k); }
  let count = 0;
  for (let k = 0; k < N; k++) {
    if (where && !where(caps[k])) continue; const x = M[3 * k], y = M[3 * k + 1], z = M[3 * k + 2], cx = Math.floor(x / reach), cy = Math.floor(y / reach), cz = Math.floor(z / reach); let n = 0;
    for (let dx = -1; dx <= 1 && n < min; dx++) for (let dy = -1; dy <= 1 && n < min; dy++) for (let dz = -1; dz <= 1 && n < min; dz++) for (const j of grid.get((cx + dx) + ',' + (cy + dy) + ',' + (cz + dz)) ?? []) {
      if (j === k) continue; if (Math.hypot(M[3 * j] - x, M[3 * j + 1] - y, M[3 * j + 2] - z) < reach && ++n >= min) break;
    }
    if (n >= min) { dense[k] = 1; count++; }
  }
  return { dense, count };
}
/*
 * PLAIN SWEPT TUBES along a network: one continuous tube down every chain of a tree, a ring shared at each joint (turned to the mean of the hop in and the
 * main hop out, so the bends are seamless), side branches starting inside their parent, each leaf closed by a fine point. Radius per node (pipeRadius), not fielded, cheap.
 * o: { rad (Float64Array or fn), keep (i) -> draw the hop parent(i) -> i, sides, u (i), v (i), shade (i), seamless (a side branch's first ring is its parent's own radius there, so the
 * joint never steps: pair it with radii that ease away from the fork, systemThickness) } -> { pos, nrm, idx, u, v, shade, tris }
 */
export function netTubes(net, o = {}) {
  if (o.tol > 0 && FACES.reduce) return netTubesLean(net, o);
  const P = net.pts, par = net.parent, N = P.length, sides = Math.max(3, o.sides ?? 5), keep = o.keep ?? (() => true), radA = o.rad ?? pipeRadius(net, o), rad = typeof radA === 'function' ? radA : (i) => radA[i];
  const uOf = o.u ?? (() => 1), vOf = o.v ?? ((i) => net.order[i] ?? 1), shOf = o.shade ?? (() => 0.85), tips = net.tips ?? [];
  const main = new Int32Array(N).fill(-1), drawn = new Uint8Array(N);
  for (let i = 0; i < N; i++) { const p = par[i]; if (p < 0 || !keep(i)) continue; drawn[i] = 1; if (main[p] < 0 || (tips[i] ?? 0) > (tips[main[p]] ?? 0)) main[p] = i; }
  const pos = [], nrm = [], U = [], V = [], S = [], idx = [], ringAt = new Int32Array(N).fill(-1);
  const ring = (c, dir, r, i) => { const [t, b] = basis(dir), base = pos.length / 3, uu = uOf(i), vv = vOf(i), sh = shOf(i); for (let k = 0; k < sides; k++) { const a = (k / sides) * Math.PI * 2, d = add(mul(t, Math.cos(a)), mul(b, Math.sin(a))); pos.push(c[0] + d[0] * r, c[1] + d[1] * r, c[2] + d[2] * r); nrm.push(d[0], d[1], d[2]); U.push(uu); V.push(vv); S.push(sh); } return base; };
  const dirAt = (i) => { const p = par[i], din = p >= 0 ? unit(sub(P[i], P[p])) : null, m = main[i], dout = m >= 0 ? unit(sub(P[m], P[i])) : null; return din && dout ? unit(add(din, dout)) : din ?? dout ?? [0, 1, 0]; };
  const shared = (i) => (ringAt[i] >= 0 ? ringAt[i] : (ringAt[i] = ring(P[i], dirAt(i), rad(i), i)));
  for (let i = 0; i < N; i++) {
    if (!drawn[i]) continue; const p = par[i], s0 = main[p] === i ? shared(p) : ring(P[p], unit(sub(P[i], P[p])), o.seamless ? rad(p) * 0.97 : Math.min(rad(p), rad(i) * 1.15), i), s1 = shared(i);
    for (let k = 0; k < sides; k++) { const a = s0 + k, b = s0 + (k + 1) % sides, c = s1 + (k + 1) % sides, d = s1 + k; idx.push(a, b, c, a, c, d); }
    if (main[i] < 0) { const dir = dirAt(i), r = rad(i), tip = pos.length / 3; pos.push(P[i][0] + dir[0] * r * 2.5, P[i][1] + dir[1] * r * 2.5, P[i][2] + dir[2] * r * 2.5); nrm.push(...dir); U.push(uOf(i)); V.push(vOf(i)); S.push(shOf(i));
      for (let k = 0; k < sides; k++) idx.push(s1 + k, s1 + (k + 1) % sides, tip); }
  }
  return { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), idx: Uint32Array.from(idx), u: Float32Array.from(U), v: Float32Array.from(V), shade: Float32Array.from(S), tris: idx.length / 3 };
}
/*
 * THE LEAN SWEEP: the same tubes, their faces spent where the eye needs them.
 * rings only where the line bends: along every chain a run of hops is drawn as one when each point between lies within tol (and half the line's radius: a hair-fine vein never strays by more than its own width) of the straight line, its radius within tol / 2 of the
 * straight taper and its colour and depth within 0.04 of the straight ramp, and the run is no longer than 100 x tol (so sway and Lift still bend it smoothly);
 * o.stray (default 0.5): the share of the line's radius a point may stray (2 for hair-fine fibres that sway, where the outline is sub-pixel anyway);
 * sides by radius: a ring of radius r takes the fewest sides (3 .. o.sides) whose flats stand no more than tol inside the circle, so a trunk stays round and a hair-fine twig is three-sided;
 * rings of different counts are zipped together.
 * Forks, roots and tips keep their rings; the result has netTubes' shape.
 */
/** a polygon of n sides standing for a circle: its corners at roundScale(n) x the radius, so its mean width (perimeter / PI) is the circle's and a three-sided twig's outline is as wide
 *  on average as the round one it replaces */
/* callers scale by roundScale(n) / roundScale(the old count), so a tube keeps the mean width it had before the reduction */
export const roundScale = (n) => (n >= 24 ? 1 : Math.PI / (n * Math.sin(Math.PI / n)));
/** the fewest odd sides (3, 5, 7 .. or max) whose width-matched polygon stays within tol (m) of a circle of radius r, inside and out */
export function leanSides(r, tol, max = 8) {
  for (let n = 3; n < max; n += 2) { const s = roundScale(n);   /* odd counts only: an odd prism's outline is near even all round (a triangle +-7 %, a square +-17 %) */
    if (r * Math.max(s - 1, 1 - s * Math.cos(Math.PI / n)) <= tol) return n; }
  return Math.max(3, max);
}
function netTubesLean(net, o) {
  const P = net.pts, par = net.parent, N = P.length, maxSides = Math.max(3, o.sides ?? 5), keep = o.keep ?? (() => true), radA = o.rad ?? pipeRadius(net, o), rad = typeof radA === 'function' ? radA : (i) => radA[i];
  const uOf = o.u ?? (() => 1), vOf = o.v ?? ((i) => net.order[i] ?? 1), shOf = o.shade ?? (() => 0.85), tips = net.tips ?? [], tol = o.tol, run = tol * (o.runMul ?? 100), stray = o.stray ?? 0.5, minSides = o.minSides ?? 3, ringTol = o.ringTol ?? tol;
  const main = new Int32Array(N).fill(-1), drawn = new Uint8Array(N), nk = new Uint8Array(N);
  for (let i = 0; i < N; i++) { const p = par[i]; if (p < 0 || !keep(i)) continue; drawn[i] = 1; if (nk[p] < 255) nk[p]++; if (main[p] < 0 || (tips[i] ?? 0) > (tips[main[p]] ?? 0)) main[p] = i; }
  const sidesOf = (r) => Math.max(minSides, leanSides(r, tol, maxSides));
  const pos = [], nrm = [], U = [], V = [], S = [], idx = [], ringAt = new Int32Array(N).fill(-1), ringN = new Int32Array(N);
  const ring = (c, dir, r0, i, n) => { const [t, b] = basis(dir), base = pos.length / 3, uu = uOf(i), vv = vOf(i), sh = shOf(i), r = r0 * roundScale(n) / roundScale(maxSides); for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2, d = add(mul(t, Math.cos(a)), mul(b, Math.sin(a))); pos.push(c[0] + d[0] * r, c[1] + d[1] * r, c[2] + d[2] * r); nrm.push(d[0], d[1], d[2]); U.push(uu); V.push(vv); S.push(sh); } return base; };
  const zip = (a, na, b, nb) => {
    if (na === nb) { for (let k = 0; k < na; k++) idx.push(a + k, a + (k + 1) % na, b + (k + 1) % nb, a + k, b + (k + 1) % nb, b + k); return; }
    let i = 0, j = 0; while (i < na || j < nb) { if (i < na && (j >= nb || (i + 1) / na <= (j + 1) / nb)) { idx.push(a + i, a + (i + 1) % na, b + j % nb); i++; } else { idx.push(a + i % na, b + (j + 1) % nb, b + j); j++; } }
  };
  // the chains (from a fork, a root or the point below the drawn part, along the main child to a tip), each thinned to the points where it bends
  const prevK = new Int32Array(N).fill(-1), nextK = new Int32Array(N).fill(-1), kept = new Uint8Array(N);
  const near = (a, b, j) => {
    const A = P[a], B = P[b], Q = P[j], ab = sub(B, A), L2 = Math.max(1e-18, dot(ab, ab)), t = clamp(dot(sub(Q, A), ab) / L2, 0, 1), d = Math.hypot(Q[0] - A[0] - ab[0] * t, Q[1] - A[1] - ab[1] * t, Q[2] - A[2] - ab[2] * t);
    return d <= Math.min(ringTol, stray * Math.min(rad(a), rad(b))) && Math.abs(rad(j) - lerp(rad(a), rad(b), t)) <= ringTol * 0.5 && Math.abs(uOf(j) - lerp(uOf(a), uOf(b), t)) <= 0.04 && Math.abs(vOf(j) - lerp(vOf(a), vOf(b), t)) <= 0.04;
  };
  for (let h = 0; h < N; h++) {
    if (!drawn[h] || (main[par[h]] === h && drawn[par[h]])) continue;
    const c = [par[h], h]; for (let j = main[h]; j >= 0; j = main[j]) c.push(j);
    let a = 0; kept[c[0]] = 1;
    while (a < c.length - 1) {
      let b = a + 1;
      for (let e = a + 2; e < c.length && e - a <= (o.runPts ?? 24); e++) {
        const mid = c[e - 1]; if (nk[mid] !== 1 || Math.hypot(...sub(P[c[e]], P[c[a]])) > run) break;
        let ok = true; for (let j = a + 1; j < e && ok; j++) ok = near(c[a], c[e], c[j]); if (!ok) break; b = e;
      }
      prevK[c[b]] = c[a]; if (a > 0 || (main[c[0]] === h && !drawn[c[0]])) nextK[c[a]] = c[b]; kept[c[b]] = 1; a = b;
    }
  }
  const dirAt = (i) => { const p = prevK[i], din = p >= 0 ? unit(sub(P[i], P[p])) : null, m = nextK[i], dout = m >= 0 ? unit(sub(P[m], P[i])) : null; return din && dout ? unit(add(din, dout)) : din ?? dout ?? [0, 1, 0]; };
  const shared = (i) => { if (ringAt[i] < 0) { ringN[i] = sidesOf(rad(i)); ringAt[i] = ring(P[i], dirAt(i), rad(i), i, ringN[i]); } return ringAt[i]; };
  for (let i = 0; i < N; i++) {
    if (!drawn[i] || !kept[i] || prevK[i] < 0) continue; const p = prevK[i], s1 = shared(i), n1 = ringN[i];
    let s0, n0;
    if (nextK[p] === i) { s0 = shared(p); n0 = ringN[p]; }
    else { const r0 = o.seamless ? rad(p) * 0.97 : Math.min(rad(p), rad(i) * 1.15); n0 = sidesOf(r0); s0 = ring(P[p], unit(sub(P[i], P[p])), r0, i, n0); }
    zip(s0, n0, s1, n1);
    if (main[i] < 0) { const dir = dirAt(i), r = rad(i), tip = pos.length / 3; pos.push(P[i][0] + dir[0] * r * 2.5, P[i][1] + dir[1] * r * 2.5, P[i][2] + dir[2] * r * 2.5); nrm.push(...dir); U.push(uOf(i)); V.push(vOf(i)); S.push(shOf(i));
      for (let k = 0; k < n1; k++) idx.push(s1 + k, s1 + (k + 1) % n1, tip); }
  }
  return { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), idx: Uint32Array.from(idx), u: Float32Array.from(U), v: Float32Array.from(V), shade: Float32Array.from(S), tris: idx.length / 3 };
}
/**
 * THE CHAINS of a tree network, the strands a sweep follows: from every root and every fork along the main child (the one with the most tips beyond it) out to a tip. keep(i): whether the
 * hop parent -> i is drawn. -> [{ pts: [its first point (a root, the point below the drawn part, or the fork it leaves), ..., its tip], fork (true: the first point is another chain's) }]
 */
export function chainsOf(net, keep = () => true) {
  const P = net.pts, par = net.parent, N = P.length, tips = net.tips?.length === N ? net.tips : retip(par).tips, drawn = new Uint8Array(N), main = new Int32Array(N).fill(-1);
  for (let i = 0; i < N; i++) { const p = par[i]; if (p < 0 || !keep(i)) continue; drawn[i] = 1; if (main[p] < 0 || (tips[i] ?? 0) > (tips[main[p]] ?? 0)) main[p] = i; }
  const out = [];
  for (let i = 0; i < N; i++) {
    if (!drawn[i]) continue; const p = par[i], fork = main[p] !== i; if (!fork && drawn[p]) continue;
    const c = [p, i]; let j = i; while (main[j] >= 0) { j = main[j]; c.push(j); } out.push({ pts: c, fork });
  }
  return out;
}
/**
 * ROTATION-MINIMISING FRAMES along a polyline (double reflection, Wang, Juettler, Zheng and Liu 2008): a tangent T and a normal N at every point, the normal carried along with the least
 * turning, so a loop, a hook or a tight curl never twists the sweep and nothing flips where the line runs back over itself. hint: the first normal leans toward it. -> { T, N }
 */
export function transportFrames(C, hint = [0, 1, 0]) {
  const m = C.length, T = [], N = [];
  for (let j = 0; j < m; j++) { const t = sub(C[Math.min(m - 1, j + 1)], C[Math.max(0, j - 1)]); T.push(len(t) > 1e-12 ? unit(t) : j ? T[j - 1] : [0, 1, 0]); }
  let n0 = sub(hint, mul(T[0], dot(hint, T[0]))); if (len(n0) < 1e-6) n0 = basis(T[0])[0]; N.push(unit(n0));
  for (let j = 0; j < m - 1; j++) {
    const v1 = sub(C[j + 1], C[j]), c1 = dot(v1, v1); if (c1 < 1e-18) { N.push(N[j]); continue; }
    const rL = sub(N[j], mul(v1, (2 * dot(v1, N[j])) / c1)), tL = sub(T[j], mul(v1, (2 * dot(v1, T[j])) / c1)), v2 = sub(T[j + 1], tL), c2 = dot(v2, v2);
    const r = c2 < 1e-18 ? rL : sub(rL, mul(v2, (2 * dot(v2, rL)) / c2)), o = sub(r, mul(T[j + 1], dot(r, T[j + 1])));
    N.push(len(o) > 1e-9 ? unit(o) : N[j]);
  }
  return { T, N };
}
/** a polyline's y where it first reaches x (a fold-back read on its way out); before its start, its first y; past its end, its last */
export function firstAt(Q, x) {
  if (!Q?.length) return 1; if (x <= Q[0][0]) return Q[0][1];
  for (let k = 1; k < Q.length; k++) if (Q[k][0] >= x) { const a = Q[k - 1], b = Q[k]; return lerp(a[1], b[1], clamp((x - a[0]) / ((b[0] - a[0]) || 1e-9), 0, 1)); }
  return Q[Q.length - 1][1];
}
/*
 * "make sure the end thickness of the trunk to the branch is the same, or have a curve profile from trunk root to tip that
 * flows across the whole system"). Every point's share of its way, s = d / (d + h) (d: its distance from its root; h: the longest way on to a tip beyond it): 0 at a root, 1 at every
 * tip, one value at a fork for the parent and its children, rising along every chain (so every path from the root to a tip takes the whole curve). Then its radius:
 * SMOOTH JOINTS (join 0..1): at a fork every child starts at exactly its parent's radius there and eases (smoothstep, in log radius) to its own over that share of its run to the next
 * fork or tip; 0 keeps the radii as they came (a side branch starting at its own radius inside its parent)
 * THE PROFILE (w 0..1; curve: a polyline [[s, share of the root's radius]], read where it first reaches s): radius = flow^(1 - w) x (rootR x y(s))^w, rootR the mean radius at the roots
 * net: { pts, parent }, rad: the incoming radii (the pipe model) -> { rad, flow (after the joints, before the profile), s, rootR, w }
 */
export function systemThickness(net, rad, o = {}) {
  const P = net.pts, par = net.parent, n = P.length, J = clamp(o.join ?? 0, 0, 1), w = o.curve?.length > 1 ? clamp(o.w ?? 0, 0, 1) : 0, depth = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i++) { let j = i; const st = []; while (j >= 0 && depth[j] < 0) { st.push(j); j = par[j]; } let dd = j >= 0 ? depth[j] : -1; while (st.length) depth[st.pop()] = ++dd; }
  const ord = [...Array(n).keys()].sort((a, b) => depth[a] - depth[b]), d = new Float64Array(n), h = new Float64Array(n), kids = new Int32Array(n), s = new Float64Array(n);
  for (const i of ord) { const p = par[i]; if (p >= 0) { d[i] = d[p] + len(sub(P[i], P[p])); kids[p]++; } }
  for (let k = n - 1; k >= 0; k--) { const i = ord[k], p = par[i]; if (p >= 0) h[p] = Math.max(h[p], h[i] + d[i] - d[p]); }
  for (let i = 0; i < n; i++) s[i] = d[i] + h[i] > 1e-12 ? d[i] / (d[i] + h[i]) : 0;
  const flow = Float64Array.from(rad);
  if (J > 0) {   // the run each point is on: from its fork (segA) to the next fork or tip (endD)
    const endD = new Float64Array(n), segA = new Int32Array(n).fill(-1);
    for (let k = n - 1; k >= 0; k--) { const i = ord[k], p = par[i]; if (kids[i] !== 1) endD[i] = d[i]; if (p >= 0 && kids[p] === 1) endD[p] = endD[i]; }
    for (const i of ord) {
      const p = par[i]; if (p < 0) continue; segA[i] = kids[p] >= 2 ? p : segA[p]; const A = segA[i]; if (A < 0) continue;
      const Le = J * (endD[i] - d[A]), x = Le > 1e-9 ? clamp((d[i] - d[A]) / Le, 0, 1) : 1, f = x * x * (3 - 2 * x);
      flow[i] = Math.exp(lerp(Math.log(Math.max(1e-9, flow[A])), Math.log(Math.max(1e-9, rad[i])), f));
    }
  }
  let rootR = 0, nr = 0; for (let i = 0; i < n; i++) if (par[i] < 0 && kids[i] > 0) { rootR += flow[i]; nr++; } rootR = nr ? rootR / nr : 0;
  const out = Float64Array.from(flow);
  if (w > 0) for (let i = 0; i < n; i++) out[i] = Math.pow(Math.max(1e-9, flow[i]), 1 - w) * Math.pow(Math.max(0, rootR * firstAt(o.curve, s[i])), w);
  return { rad: out, flow, s, rootR, w, d };
}
/**
 * the part of the system's profile (sys.path) one chain takes, as profileTubes' rings [[u (the share of the chain's arc), y], ...]: from where the path first reaches the share s at the
 * chain's first point; to its end for a chain that ends at a tip (a fold-back past the tip overhangs), or to where it reaches the chain's last share for one cut short. Each x is put
 * where the chain's own s equals it (s rises along a chain); a fold back before the chain's start stays at its start.
 */
function sysRings(sys, c, arc, Lc) {
  const m = c.length, sv = c.map((i) => sys.s[i]), s0 = sv[0], s1 = sv[m - 1], Q = sys.path, cut = s1 < 0.999;
  const uAt = (x) => { x = clamp(x, s0, s1); let k = 1; while (k < m - 1 && sv[k] < x) k++; const f = clamp((x - sv[k - 1]) / ((sv[k] - sv[k - 1]) || 1e-9), 0, 1); return (arc[k - 1] + (arc[k] - arc[k - 1]) * f) / Lc; };
  const yAt = (a, b, x) => lerp(a[1], b[1], clamp((x - a[0]) / ((b[0] - a[0]) || 1e-9), 0, 1));
  let k = 0; while (k < Q.length - 1 && Q[k][0] < s0 && !(Q[k + 1][0] >= s0)) k++;
  if (Q[k][0] < s0 && k >= Q.length - 1) { const y = Q[Q.length - 1][1]; return [[0, y], [1, y]]; }
  const out = [[0, Q[k][0] >= s0 ? Q[k][1] : yAt(Q[k], Q[k + 1], s0)]];
  let most = 0;
  for (let q = k + 1; q < Q.length; q++) { const a = Q[q - 1], b = Q[q]; if (cut && b[0] >= s1 && a[0] < s1) { out.push([1, yAt(a, b, s1)]); return out; } const u = uAt(b[0]); most = Math.max(most, u); out.push([u, b[1]]); }
  if (most < 0.999) out.push([1, Q[Q.length - 1][1]]);   // a path that stops short of the end: its last thickness held to the end
  return out;
}
/*
 * A PROFILED SWEEP: every chain of the network swept along rotation-minimising frames, so loops,
 * hooks and curls never twist or pinch; its thickness from a profile, its cut from a closed outline; rounded caps at the tips (and at a free root).
 * o: { rad (array | i -> m: the pipe radius), keep (i), profile: [[x, y], ...] (a polyline: x the share of the chain from its first point 0 to its tip 1, y times the radius there; x may
 * run back, so a bulb overhangs the strand below it; null: y = 1 at every chain point), section: [[x, y], ...] (a closed polyline round the strand's middle, about a unit circle, its
 * last point not repeated; null: round with `sides`), sectionFine / fineSides (for chains whose second point is fine(i)), rings (rings per chain point with a profile), caps,
 * u, v, shade (i -> per vertex), up (the frames' first normal leans to it),
 * seamless (a fork's chain starts at its parent's radius there, not inside it), sys (THE WHOLE SYSTEM'S PROFILE, systemThickness: { s, path, w, rootR }: the chain's rings come from
 * the part of the path beyond the share s at its first point, x placed by s along the chain (so a fold-back overhangs here too), radius = rad^(1 - w) x (rootR x y)^w; replaces
 * profile),
 * ribbon: { s, d (per point: the share of the way root to tip and the distance from the root, systemThickness), width (s, i)
 * -> the half-width (m; the section's x is set to it, its y to the thickness R, so the drawn cut is only a shape), twist (radians per metre along d), ruffle (the edge's wave, a share of
 * the width), ruffleFreq (waves per metre), ruffleTip (stronger toward the tip: s^ruffleTip), phase (i -> radians: each strand its own) }: a fork's first frame takes its parent's
 * there, so a branch leaves in the blade's plane; the output carries xs (the across share, -1 one edge, 0 the midrib, 1 the other); the
 * way a chain's blade first spreads, from its first point; none: the frames' up) },
 * tag
 * Normals come from the faces, so a folded profile's underside and a ribbed section's grooves face the right way. -> field-ops' mesh shape, plus chains
 */
export function profileTubes(net, o = {}) {
  const P = net.pts, radA = o.rad ?? pipeRadius(net, o), rad = typeof radA === 'function' ? radA : (i) => radA[i], sys = o.sys ?? null, seam = !!o.seamless || !!sys;
  const uOf = o.u ?? (() => 1), vOf = o.v ?? ((i) => net.order[i] ?? 1), shOf = o.shade ?? (() => 0.85), up = o.up ?? [0, 1, 0];
  const area = (s) => s.reduce((a, p, k) => { const q = s[(k + 1) % s.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0);
  const ccw = (s) => (area(s) < 0 ? s.slice().reverse() : s), circle = (n) => Array.from({ length: n }, (_, k) => [Math.cos((k / n) * 2 * Math.PI), Math.sin((k / n) * 2 * Math.PI)]);
  const secC = ccw(o.section ?? circle(Math.max(3, o.sides ?? 7))), secF = ccw(o.section ? o.sectionFine ?? o.section : circle(Math.max(3, o.fineSides ?? 4)));
  const prof = !sys && o.profile && o.profile.length > 1 ? o.profile : null, caps = o.caps !== false, per = o.rings ?? 1;
  // the profile's polyline by its own arc length (x along, y across at 0.4: a bulb's turn gets its rings), so any chain can take it at its own ring count
  const pAcc = [0]; if (prof) for (let k = 1; k < prof.length; k++) pAcc.push(pAcc[k - 1] + Math.hypot(prof[k][0] - prof[k - 1][0], (prof[k][1] - prof[k - 1][1]) * 0.4));
  const profAt = (d) => { const L = pAcc[pAcc.length - 1] * d; let k = 1; while (k < pAcc.length - 1 && pAcc[k] < L) k++; const f = clamp((L - pAcc[k - 1]) / ((pAcc[k] - pAcc[k - 1]) || 1e-9), 0, 1); return [lerp(prof[k - 1][0], prof[k][0], f), lerp(prof[k - 1][1], prof[k][1], f)]; };
  const pos = [], U = [], V = [], S = [], idx = []; let chains = 0;
  const RB = o.ribbon ?? null, XS = RB ? [] : null, FN = RB ? new Map() : null, TG = o.tag ? [] : null, extOf = (s) => [Math.max(1e-6, ...s.map((p) => Math.abs(p[0]))), Math.max(1e-6, ...s.map((p) => Math.abs(p[1])))];
  for (const ch of chainsOf(net, o.keep)) {
    const c = ch.pts, m = c.length; if (m < 2) continue; chains++;
    const C = c.map((i) => P[i]), r = c.map((i, j) => (j === 0 && ch.fork && !seam ? Math.min(rad(i), rad(c[1]) * 1.15) : rad(i))), arc = [0];
    for (let j = 1; j < m; j++) arc.push(arc[j - 1] + len(sub(C[j], C[j - 1])));
    const Lc = arc[m - 1] || 1e-9, { T, N } = transportFrames(C, RB && ch.fork && FN.has(c[0]) ? FN.get(c[0]) : RB?.hint ? RB.hint(c[1]) ?? up : up), sec = o.fine?.(c[1]) ? secF : secC, ns = sec.length;
    if (FN) for (let q = 1; q < m; q++) FN.set(c[q], N[q]);   // a ribbon's frames (before the twist), so its forks leave in its plane
    const ex = RB ? extOf(sec) : null;
    // the rings: [u (0..1 along the chain), y]
    const nr = Math.max(o.minRings ?? 24, Math.round(m * per)), ringsP = prof ? Array.from({ length: nr }, (_, k) => profAt(k / (nr - 1))) : sys ? sysRings(sys, c, arc, Lc) : null, ringsU = ringsP ? [ringsP[0]] : arc.map((a) => [a / Lc, 1]);
    // with a profile, no two rings further apart along the strand than its own points (the profile's turns take most rings; the spine between them must not be cut into corners)
    if (ringsP) for (let k = 1; k < ringsP.length; k++) { const a = ringsP[k - 1], b = ringsP[k], n = Math.max(1, Math.ceil((Math.abs(b[0] - a[0]) * (m - 1) * per) / 0.9)); for (let q = 1; q <= n; q++) ringsU.push([lerp(a[0], b[0], q / n), lerp(a[1], b[1], q / n)]); }
    const list = [];   // { c (centre), T, N, R, at (the net index for the attributes) }
    // a seamless fork's branch starts at its parent's radius, a hair inside it (5%, gone over its first stretch), so where the two run together its skin never fights the parent's
    const Lin = Math.min(0.45 * Lc, 30 * Math.max(1e-4, r[0])), inset = seam && ch.fork ? (x) => { const q = clamp(x / Lin, 0, 1); return 1 - 0.05 * (1 - q * q * (3 - 2 * q)); } : null;
    // a ruffled ribbon: rings at least ten to a wave, so the edge's waves are drawn, not cut into corners
    let RU = ringsU;
    if (RB?.ruffle > 0 && RB.ruffleFreq > 0) {
      const step = 1 / (RB.ruffleFreq * 10 * Lc); RU = [ringsU[0]];
      for (let k = 1; k < ringsU.length; k++) { const a = ringsU[k - 1], b = ringsU[k], n = Math.min(64, Math.max(1, Math.ceil(Math.abs(b[0] - a[0]) / step))); for (let q = 1; q <= n; q++) RU.push([lerp(a[0], b[0], q / n), lerp(a[1], b[1], q / n)]); }
    }
    let j = 0;
    for (const [x, y] of RU) {
      const s = clamp(x, 0, 1) * Lc; while (j > 0 && arc[j] > s) j--; while (j < m - 2 && arc[j + 1] < s) j++;
      const f = clamp((s - arc[j]) / ((arc[j + 1] - arc[j]) || 1e-9), 0, 1), cc = add(C[j], mul(sub(C[j + 1], C[j]), f)), t = unit(add(mul(T[j], 1 - f), mul(T[j + 1], f)));
      let n = add(mul(N[j], 1 - f), mul(N[j + 1], f)); n = sub(n, mul(t, dot(n, t))); n = len(n) > 1e-9 ? unit(n) : N[j];
      const rf = lerp(r[j], r[j + 1], f), R = sys ? Math.pow(Math.max(1e-9, rf), 1 - sys.w) * Math.pow(Math.max(0, sys.rootR * y), sys.w) : rf * y;
      const e = { c: cc, T: t, N: n, R: Math.max(0, R) * (inset ? inset(s) : 1), at: c[Math.max(1, f < 0.5 ? j : j + 1)] };
      if (RB) {   // the ribbon: its share and distance here, its half-width, and the frame turned by the twist
        e.s = lerp(RB.s[c[j]], RB.s[c[j + 1]], f); e.d = lerp(RB.d[c[j]], RB.d[c[j + 1]], f); e.W = Math.max(0, RB.width ? RB.width(e.s, e.at) : 0) * (inset ? inset(s) : 1);
        const th = (RB.twist || 0) * e.d; if (th) { const b0 = cross(t, n); e.N = add(mul(n, Math.cos(th)), mul(b0, Math.sin(th))); }
        e.uu = lerp(uOf(c[j]), uOf(c[j + 1]), f); e.vv = lerp(vOf(c[j]), vOf(c[j + 1]), f);   // a ribbon's u and v run smoothly between its points
      }
      list.push(e);
    }
    // rounded caps: three shrinking rings and a point, out along the way the sweep was going (a profile that ran back ends facing back); a fork's start is inside its parent
    const cap = (e, prev, back) => {
      if (e.R < 1e-6) return []; let d = sub(e.c, prev.c); d = len(d) > e.R * 0.05 ? unit(d) : mul(e.T, back ? -1 : 1); const out = [];
      for (let k = 1; k <= 3; k++) { const a = (k / 4) * Math.PI * 0.5; out.push({ ...e, c: add(e.c, mul(d, Math.sin(a) * e.R)), R: e.R * Math.cos(a), W: (e.W ?? 0) * Math.cos(a) }); }
      out.push({ ...e, c: add(e.c, mul(d, e.R)), R: 0, apex: true }); return out;
    };
    const end = caps ? cap(list[list.length - 1], list[list.length - 2], false) : [], start = caps && !ch.fork ? cap(list[0], list[1], true).reverse() : [];
    const all = [...start, ...list, ...end], base = pos.length / 3, at = [];
    for (const e of all) {
      at.push(pos.length / 3); const b = cross(e.T, e.N), uu = e.uu ?? uOf(e.at), vv = e.vv ?? vOf(e.at), sh = shOf(e.at);
      if (TG) { const tg = +o.tag(e.at) || 0, k = e.apex ? 1 : sec.length; for (let q = 0; q < k; q++) TG.push(tg); }
      if (e.apex) { pos.push(...e.c); U.push(uu); V.push(vv); S.push(sh); if (XS) XS.push(0); continue; }
      if (RB) {   // across: the cut's x set to the half-width (never narrower than round), its y to the thickness; the edges waved out of the blade's plane, more toward the tip
        // without a width (only a twist or a ruffle) the drawn cut keeps its own size
        const Wx = RB.width ? Math.max(e.W ?? 0, e.R) : e.R, nx = RB.width ? ex[0] : 1, ny = RB.width ? ex[1] : 1;
        const ph = (RB.phase?.(e.at) ?? 0) + 2 * Math.PI * (RB.ruffleFreq ?? 0) * (e.d ?? 0), rA = (RB.ruffle ?? 0) * Wx * Math.pow(clamp(e.s ?? 0, 0, 1), RB.ruffleTip ?? 1);
        for (const [sx, sy] of sec) {
          const ax = sx / ex[0], X = (sx / nx) * Wx, Y = (sy / ny) * e.R + (rA ? rA * ax * ax * Math.sin(ph + (sx < 0 ? 1.9 : 0)) : 0);
          pos.push(e.c[0] + e.N[0] * X + b[0] * Y, e.c[1] + e.N[1] * X + b[1] * Y, e.c[2] + e.N[2] * X + b[2] * Y); U.push(uu); V.push(vv); S.push(sh); XS.push(ax);
        }
        continue;
      }
      for (const [sx, sy] of sec) { pos.push(e.c[0] + (e.N[0] * sx + b[0] * sy) * e.R, e.c[1] + (e.N[1] * sx + b[1] * sy) * e.R, e.c[2] + (e.N[2] * sx + b[2] * sy) * e.R); U.push(uu); V.push(vv); S.push(sh); }
    }
    for (let k = 0; k < all.length - 1; k++) {
      const A = all[k], B = all[k + 1], a0 = at[k], b0 = at[k + 1];
      for (let q = 0; q < ns; q++) {
        const q1 = (q + 1) % ns;
        if (A.apex) idx.push(a0, b0 + q1, b0 + q); else if (B.apex) idx.push(a0 + q, a0 + q1, b0); else idx.push(a0 + q, a0 + q1, b0 + q1, a0 + q, b0 + q1, b0 + q);
      }
    }
    void base;
  }
  // normals from the faces (area-weighted)
  const nv = pos.length / 3, nrm = new Float32Array(nv * 3);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, e1 = [pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]], e2 = [pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]], n = cross(e1, e2);
    for (const v of [a, b, c]) { nrm[v] += n[0]; nrm[v + 1] += n[1]; nrm[v + 2] += n[2]; }
  }
  for (let v = 0; v < nv * 3; v += 3) { const l = Math.hypot(nrm[v], nrm[v + 1], nrm[v + 2]); if (l > 1e-20) { nrm[v] /= l; nrm[v + 1] /= l; nrm[v + 2] /= l; } else nrm[v + 1] = 1; }
  const res = { pos: Float32Array.from(pos), nrm, idx: Uint32Array.from(idx), u: Float32Array.from(U), v: Float32Array.from(V), shade: Float32Array.from(S), tris: idx.length / 3, chains };
  if (XS) res.xs = Float32Array.from(XS);
  if (TG) res.tag = Float32Array.from(TG);
  return res;
}
/*
 * SMALL ELLIPSOIDS on a network: each a sphere stretched along its
 * strand. sites: [{ c, dir, r, long (the stretch along dir), u, v }] -> field-ops' mesh shape (xs 0)
 */
export function ellipsoids(sites, o = {}) {
  const rings = o.rings ?? 8, sides = o.sides ?? 10, pos = [], nrm = [], U = [], V = [], S = [], idx = [];
  for (const st of sites) {
    const d = unit(st.dir ?? [0, 1, 0]), [a, b] = basis(d), L = st.long ?? 1.4, v0 = pos.length / 3;
    for (let i = 0; i <= rings; i++) {
      const th = (i / rings) * Math.PI, z = -Math.cos(th), rr = Math.sin(th);
      for (let k = 0; k < sides; k++) {
        const ph = (k / sides) * 2 * Math.PI, x = Math.cos(ph) * rr, y = Math.sin(ph) * rr, q = add(add(mul(a, x * st.r), mul(b, y * st.r)), mul(d, z * st.r * L));
        pos.push(st.c[0] + q[0], st.c[1] + q[1], st.c[2] + q[2]); const n = unit(add(add(mul(a, x / st.r), mul(b, y / st.r)), mul(d, z / (st.r * L)))); nrm.push(...n); U.push(st.u ?? 0.3); V.push(st.v ?? 0.3); S.push(0.9);
      }
    }
    for (let i = 0; i < rings; i++) for (let k = 0; k < sides; k++) { const k1 = (k + 1) % sides, A = v0 + i * sides, B = A + sides; idx.push(A + k, B + k1, B + k, A + k, A + k1, B + k1); }
  }
  return { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), idx: Uint32Array.from(idx), u: Float32Array.from(U), v: Float32Array.from(V), shade: Float32Array.from(S), xs: new Float32Array(pos.length / 3), tris: idx.length / 3 };
}
/*
 * SPACED SPHERES: up to `count` spheres from candidate sites, no two closer than touch x (ri + rj)
 * (touch near 1: just kissing, so a field still joins neighbours softly). A relaxed Poisson-disk pick in the sites' order (pri, lowest first; a little lenient), then `passes` relaxation
 * passes that push overlapping pairs apart, each sphere held within hold x its radius of its own site (so it stays on its branch), then any sphere still without room dropped (the
 * smaller of a pair), never stacked. A site with `need` (the index of another site) is taken only if that one was, and does not count toward `count` (a lip under a rim ball).
 * sites: [{ c: [x, y, z], r, pri, need }] -> { kept: [the sites kept, c moved], minRatio (the closest pair's distance / its minimum: >= 1 means none overlap), dropped, pairs }
 */
export function spaceSpheres(sites, o = {}) {
  const count = o.count ?? sites.length, touch = o.touch ?? 1, lenient = o.lenient ?? 0.85, passes = o.passes ?? 4, hold = o.hold ?? 0.6;
  const order = sites.map((s, i) => i).sort((a, b) => sites[a].pri - sites[b].pri), rmax = sites.reduce((m, s) => Math.max(m, s.r), 1e-6), cs = 2 * rmax * touch;   // no spread: 100k sites overflow a Worker's stack
  const key = (c) => `${Math.floor(c[0] / cs)},${Math.floor(c[1] / cs)},${Math.floor(c[2] / cs)}`;
  let grid = new Map(); const kept = [], took = new Uint8Array(sites.length);
  const near = (c, fn) => { const x = Math.floor(c[0] / cs), y = Math.floor(c[1] / cs), z = Math.floor(c[2] / cs); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let d = -1; d <= 1; d++) { const L = grid.get(`${x + a},${y + b},${z + d}`); if (L) for (const j of L) if (fn(j) === false) return false; } return true; };
  const put = (k) => { const g = key(kept[k].c); if (!grid.has(g)) grid.set(g, []); grid.get(g).push(k); };
  let main = 0;
  for (const i of order) {
    const s = sites[i]; if (s.need != null ? !took[s.need] : main >= count) continue;
    const ok = near(s.c, (j) => Math.hypot(s.c[0] - kept[j].c[0], s.c[1] - kept[j].c[1], s.c[2] - kept[j].c[2]) >= (s.r + kept[j].r) * touch * lenient);
    if (!ok) continue; took[i] = 1; kept.push({ ...s, c: s.c.slice(), at: s.c.slice() }); put(kept.length - 1); if (s.need == null) main++;
  }
  // relax: overlapping pairs pushed apart, half each, every sphere held near its site
  for (let p = 0; p < passes; p++) {
    let moved = false;
    for (let i = 0; i < kept.length; i++) near(kept[i].c, (j) => {
      if (j <= i) return; const A = kept[i], B = kept[j], d = [A.c[0] - B.c[0], A.c[1] - B.c[1], A.c[2] - B.c[2]], l = Math.hypot(...d), m = (A.r + B.r) * touch; if (l >= m) return;
      const u = l > 1e-9 ? d.map((x) => x / l) : [1, 0, 0], e = (m - l) / 2 + 1e-7; for (let c = 0; c < 3; c++) { A.c[c] += u[c] * e; B.c[c] -= u[c] * e; } moved = true;
    });
    for (const s of kept) { const d = sub(s.c, s.at), l = len(d), mx = hold * s.r; if (l > mx) s.c = add(s.at, mul(d, mx / l)); }
    grid = new Map(); kept.forEach((_, k) => put(k)); if (!moved) break;
  }
  // drop what still has no room (the smaller of each overlapping pair), then the check
  const gone = new Uint8Array(kept.length);
  for (let i = 0; i < kept.length; i++) { if (gone[i]) continue; near(kept[i].c, (j) => { if (j === i || gone[j] || gone[i]) return; const A = kept[i], B = kept[j]; if (Math.hypot(A.c[0] - B.c[0], A.c[1] - B.c[1], A.c[2] - B.c[2]) < (A.r + B.r) * touch * (1 - 1e-6)) gone[A.r < B.r ? i : j] = 1; }); }
  const out = kept.filter((_, k) => !gone[k]); grid = new Map(); kept.length = 0; kept.push(...out); kept.forEach((_, k) => put(k));
  let minRatio = Infinity, pairs = 0;
  for (let i = 0; i < kept.length; i++) near(kept[i].c, (j) => { if (j <= i) return; const A = kept[i], B = kept[j], l = Math.hypot(A.c[0] - B.c[0], A.c[1] - B.c[1], A.c[2] - B.c[2]), m = (A.r + B.r) * touch; if (l < m * 1.5) { pairs++; minRatio = Math.min(minRatio, l / m); } });
  return { kept, minRatio, dropped: gone.reduce((a, b) => a + b, 0), pairs };
}
/*
 * BEND EVERY CHAIN BY A SHAPE: each chain's heading turned by turn(u) radians (u its share of the chain, turn(0) = 0) about the
 * axis across its first heading and the outward horizontal (from `centre` to its first point: a positive turn curls it outward), its segment lengths kept, every branch carried round with
 * the point it grows from. A hop that turns more than `refine` degrees is cut into pieces, each turned its own share, so a tight curl stays round (the new points go on the end).
 * o: { turn (u -> radians), centre, refine (degrees, 10) } -> { pts, parent, from (the original point each takes its attributes from; the originals keep their indices) }
 */
export function shapeNetwork(net, o = {}) {
  const P = net.pts, N = P.length, turn = o.turn, ctr = o.centre ?? [0, 0, 0], out = P.map((p) => p.slice(0, 3)), M = new Array(N).fill(null), byStart = new Map();
  const parent = net.parent.slice(), from = Array.from({ length: N }, (_, i) => i), step = ((o.refine ?? 10) * Math.PI) / 180;
  if (!turn) return { pts: out, parent, from };
  for (const ch of chainsOf(net)) { const s = ch.pts[0]; if (!byStart.has(s)) byStart.set(s, []); byStart.get(s).push(ch); }
  const I = [1, 0, 0, 0, 1, 0, 0, 0, 1], mm = (A, B) => [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c]));
  const mv = (A, v) => [A[0] * v[0] + A[1] * v[1] + A[2] * v[2], A[3] * v[0] + A[4] * v[1] + A[5] * v[2], A[6] * v[0] + A[7] * v[1] + A[8] * v[2]];
  const rot = ([x, y, z], a) => { const c = Math.cos(a), s = Math.sin(a), t = 1 - c; return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c]; };
  const queue = []; for (let i = 0; i < N; i++) if (net.parent[i] < 0) { M[i] = I; queue.push(...(byStart.get(i) ?? [])); }
  for (let qi = 0; qi < queue.length; qi++) {
    const c = queue[qi].pts, m = c.length, M0 = M[c[0]] ?? I, arc = [0]; for (let j = 1; j < m; j++) arc.push(arc[j - 1] + len(sub(P[c[j]], P[c[j - 1]])));
    const L = arc[m - 1] || 1e-9, T0 = unit(sub(P[c[1]], P[c[0]])), h0 = [P[c[0]][0] - ctr[0], 0, P[c[0]][2] - ctr[2]], h = len(h0) > 1e-6 ? unit(h0) : [1, 0, 0];
    let A = cross(T0, h); if (len(A) < 1e-6) A = cross(T0, [0, 0, 1]); if (len(A) < 1e-6) A = [1, 0, 0]; A = unit(A);
    for (let j = 1; j < m; j++) {
      const ua = arc[j - 1] / L, ub = arc[j] / L, k = Math.max(1, Math.min(24, Math.ceil(Math.abs(turn(ub) - turn(ua)) / step))), d = sub(P[c[j]], P[c[j - 1]]);
      let prev = c[j - 1];
      for (let s = 0; s < k; s++) {
        const Ms = mm(M0, rot(A, turn(ua + ((ub - ua) * (s + 0.5)) / k))), q = add(out[prev], mul(mv(Ms, d), 1 / k));
        if (s < k - 1) { out.push(q); parent.push(prev); from.push(c[j]); prev = out.length - 1; } else { out[c[j]] = q; parent[c[j]] = prev; }
      }
      M[c[j]] = mm(M0, rot(A, turn(ub)));
      const more = byStart.get(c[j]); if (more) queue.push(...more);
    }
  }
  return { pts: out, parent, from };
}
/*
 * SUBDIVIDE AND SMOOTH a tree network's lines before they are swept:
 * every hop longer than `spacing` (m) is cut into even pieces, then `iterations` Laplacian passes pull each point toward the middle of its parent and its main child (a fork toward its
 * parent and the mean of its children, at half the amount, so forks flow into each other), roots, tips and the `pin` set held. o: { spacing, iterations, amount (0..1), pin (Set of
 * indices), forkAmount } -> { pts, parent, from (the original index each point inherits its attributes from; the originals keep their indices) }
 */
export function subdivideSmooth(net, o = {}) {
  const sp = Math.max(1e-4, o.spacing ?? 0.04), it = Math.max(0, Math.round(o.iterations ?? 3)), a = clamp(o.amount ?? 0.5, 0, 1), fa = o.forkAmount ?? a * 0.5, pin = o.pin ?? new Set();
  const pts = net.pts.map((p) => p.slice(0, 3)), parent = net.parent.slice(), N0 = pts.length, from = Array.from({ length: N0 }, (_, i) => i);
  for (let i = 0; i < N0; i++) {
    const p = parent[i]; if (p < 0) continue; const A = pts[p], B = pts[i], l = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]), n = Math.floor(l / sp); if (n < 1) continue;
    let prev = p; for (let k = 1; k <= n; k++) { const f = k / (n + 1); pts.push([A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, A[2] + (B[2] - A[2]) * f]); parent.push(prev); from.push(i); prev = pts.length - 1; }
    parent[i] = prev;
  }
  const N = pts.length, kids = Array.from({ length: N }, () => []); for (let i = 0; i < N; i++) if (parent[i] >= 0) kids[parent[i]].push(i);
  for (let r = 0; r < it; r++) {
    const nx = pts.map((p) => p.slice());
    for (let i = 0; i < N; i++) {
      const p = parent[i], ks = kids[i]; if (p < 0 || !ks.length || pin.has(i)) continue; const m = [0, 0, 0]; for (const k of ks) for (let c = 0; c < 3; c++) m[c] += pts[k][c] / ks.length;
      const w = ks.length > 1 ? fa : a; for (let c = 0; c < 3; c++) nx[i][c] = pts[i][c] + ((pts[p][c] + m[c]) * 0.5 - pts[i][c]) * w;
    }
    for (let i = 0; i < N; i++) pts[i] = nx[i];
  }
  return { pts, parent, from };
}
/*
 * LIFT AND SETTLE: a frozen
 * soft-body settle, not a live sim. Every point rises by lift x (arc length from its root / the longest)^p x flexibility, flexibility the inverse of the line's thickness (the pipe
 * model's tip count ^ -falloff, so the tips and fine outer branches curl up most and the trunk barely moves); an optional swirl turns the risen points a little round the vertical
 * through their root. Then the segment lengths come back (inextensible strands, Vellum's stretch constraint): `iterations` position-based passes, each segment shared by its two
 * ends by their inverse mass (the flexibility; roots and the `pin` set never move), and a last follow-the-leader pass from the roots out that makes every length exact.
 * The same op gives a live sway its rest pose. o: { lift (m at the farthest tip), p, falloff, iterations, swirl (radians at the farthest tip), up ([0, 1, 0]), pin (Set), flex (i -> 0..1,
 * multiplies) } -> { pts (moved in place), rise (the largest rise, m) }
 */
export function liftSettle(net, o = {}) {
  const P = net.pts, par = net.parent, N = P.length, lift = o.lift ?? 0.1, pw = o.p ?? 2, fo = o.falloff ?? 0.5, it = Math.max(0, Math.round(o.iterations ?? 4)), sw = o.swirl ?? 0;
  const up = o.up ?? [0, 1, 0], pin = o.pin ?? new Set(), flexOf = o.flex ?? (() => 1);
  if (!N || (!lift && !sw)) return { pts: P, rise: 0 };
  // order: parents before children (most networks are already; a stable sort by depth makes it sure), arc length from the root, the root of each point
  const depth = new Int32Array(N).fill(-1), dOf = (i) => { const st = []; let j = i; while (j >= 0 && depth[j] < 0) { st.push(j); j = par[j]; } let d = j >= 0 ? depth[j] : -1; while (st.length) depth[st.pop()] = ++d; return depth[i]; };
  for (let i = 0; i < N; i++) dOf(i);
  const ord = [...Array(N).keys()].sort((a, b) => depth[a] - depth[b]), arc = new Float64Array(N), root = new Int32Array(N), L = new Float64Array(N);
  let amax = 1e-9;
  for (const i of ord) { const p = par[i]; if (p < 0) { root[i] = i; continue; } L[i] = Math.hypot(P[i][0] - P[p][0], P[i][1] - P[p][1], P[i][2] - P[p][2]); arc[i] = arc[p] + L[i]; root[i] = root[p]; amax = Math.max(amax, arc[i]); }
  const { tips } = retip(par), w = new Float64Array(N);
  for (let i = 0; i < N; i++) w[i] = par[i] < 0 || pin.has(i) ? 0 : Math.pow(Math.max(1, tips[i]), -fo) * clamp(flexOf(i), 0, 1);
  // the wind: up by the weight, a little swirl round the root's vertical
  let rise = 0;
  for (let i = 0; i < N; i++) {
    if (!w[i]) continue; const k = (o.along ? o.along(arc[i] / amax) : Math.pow(arc[i] / amax, pw)) * w[i], dy = lift * k; rise = Math.max(rise, dy);
    P[i][0] += up[0] * dy; P[i][1] += up[1] * dy; P[i][2] += up[2] * dy;
    if (sw) { const R = P[root[i]], a = sw * k, c = Math.cos(a), s = Math.sin(a), x = P[i][0] - R[0], z = P[i][2] - R[2]; P[i][0] = R[0] + x * c - z * s; P[i][2] = R[2] + x * s + z * c; }
  }
  // the settle: inextensible strands
  for (let r = 0; r < it; r++) for (const i of ord) {
    const p = par[i]; if (p < 0) continue; const wi = w[i], wp = w[p], ws = wi + wp; if (!ws) continue;
    const d = [P[i][0] - P[p][0], P[i][1] - P[p][1], P[i][2] - P[p][2]], l = Math.hypot(d[0], d[1], d[2]) || 1e-9, e = (l - L[i]) / l;
    for (let c = 0; c < 3; c++) { P[i][c] -= d[c] * e * (wi / ws); P[p][c] += d[c] * e * (wp / ws); }
  }
  for (const i of ord) { const p = par[i]; if (p < 0 || !w[i]) continue; const d = [P[i][0] - P[p][0], P[i][1] - P[p][1], P[i][2] - P[p][2]], l = Math.hypot(d[0], d[1], d[2]) || 1e-9; for (let c = 0; c < 3; c++) P[i][c] = P[p][c] + (d[c] * L[i]) / l; }
  return { pts: P, rise };
}
/*
 * THE FLOAT BALANCE: every hop of a strand turned toward straight up (amount > 0: it floats, like an anemone
 * or kelp) or straight down (amount < 0: it hangs, like a willow), by |amount| x its flexibility x (its share of the way out)^p, and the strand rebuilt from its root with every hop's
 * length kept, so a strand rises and arcs or arcs over and hangs; the thick, held parts (flex 0) keep their heading. o: { amount (-1..1), p, falloff (thin parts give more), flex (i -> 0..1),
 * up } -> { pts (moved in place) }
 */
export function floatBalance(net, o = {}) {
  const P = net.pts, par = net.parent, N = P.length, a = clamp(o.amount ?? 0, -1, 1), pw = o.p ?? 1.5, fo = o.falloff ?? 0.3, up = o.up ?? [0, 1, 0], flexOf = o.flex ?? (() => 1);
  if (!N || !a) return { pts: P };
  const depth = new Int32Array(N).fill(-1); for (let i = 0; i < N; i++) { let j = i; const st = []; while (j >= 0 && depth[j] < 0) { st.push(j); j = par[j]; } let d = j >= 0 ? depth[j] : -1; while (st.length) depth[st.pop()] = ++d; }
  const ord = [...Array(N).keys()].sort((x, y) => depth[x] - depth[y]), arc = new Float64Array(N), dir = new Array(N), L = new Float64Array(N); let amax = 1e-9;
  for (const i of ord) { const p = par[i]; if (p < 0) continue; const d = sub(P[i], P[p]); L[i] = len(d); dir[i] = L[i] > 1e-12 ? mul(d, 1 / L[i]) : up; arc[i] = arc[p] + L[i]; amax = Math.max(amax, arc[i]); }
  // a CURRENT (o.current: a vector, its length the current's strength against the float) leans the target downstream, so kelp rises and streams; none: straight up or down as before
  const cur = o.current && len(o.current) > 1e-9 ? o.current : null, { tips } = retip(par), tgt = cur ? unit(add(a > 0 ? up : mul(up, -1), cur)) : a > 0 ? up : mul(up, -1), out = P.map((q) => q.slice(0, 3));
  for (const i of ord) {
    const p = par[i]; if (p < 0) continue; const f = clamp(flexOf(i), 0, 1); if (!f) { out[i] = add(out[p], mul(dir[i], L[i])); continue; }
    // turned (not blended: a blend of up and down never bends, it only flips) by that share of the angle to the target, over the outward side when it points straight away from it
    const s = Math.min(0.97, Math.abs(a) * f * Math.pow(Math.max(1, tips[i]), -fo) * Math.pow(arc[i] / amax, pw)), v = dir[i], ang = Math.acos(clamp(dot(v, tgt), -1, 1)) * s;
    let k = cross(v, tgt); if (len(k) < 1e-4) { const h = len([P[i][0], 0, P[i][2]]) > 1e-6 ? unit([P[i][0], 0, P[i][2]]) : [1, 0, 0]; k = cross(v, h); if (len(k) < 1e-6) k = cross(v, [0, 0, 1]); }
    k = unit(k); const d = add(mul(v, Math.cos(ang)), mul(cross(k, v), Math.sin(ang)));
    out[i] = add(out[p], mul(d, L[i]));
  }
  for (let i = 0; i < N; i++) P[i] = out[i];
  return { pts: P };
}
/*
 * CROSS-JOINING: where two lines of different branches pass within
 * `dist` (m) of each other, their nearest points are snapped together at their middle, so the network joins (the sweep's tubes then meet; the field may melt the knot). Each point's chance
 * is `chance` x share(i) (0..1: sparse in the limbs, dense at the rim), at most `max` joins per branch (group(i): a branch's id), never between a point and its own near ancestors.
 * o: { dist, chance, max, share (i) -> 0..1, group (i) -> id, skip (i) -> true to leave out, seed } -> { pts (moved in place), joins: [[i, j], ...] }
 */
export function joinClose(net, o = {}) {
  const P = net.pts, par = net.parent, N = P.length, d = Math.max(1e-5, o.dist ?? 0.02), chance = o.chance ?? 0.3, max = o.max ?? 2, share = o.share ?? (() => 1), group = o.group ?? ((i) => i), skip = o.skip ?? (() => false);
  const cell = d, grid = new Map(), key = (x, y, z) => Math.floor(x / cell) + ',' + Math.floor(y / cell) + ',' + Math.floor(z / cell);
  for (let i = 0; i < N; i++) { if (skip(i)) continue; const k = key(P[i][0], P[i][1], P[i][2]); let l = grid.get(k); if (!l) grid.set(k, (l = [])); l.push(i); }
  const near = (i, j) => { let a = i; for (let h = 0; h < 10 && a >= 0; h++) { if (a === j) return true; a = par[a]; } a = j; for (let h = 0; h < 10 && a >= 0; h++) { if (a === i) return true; a = par[a]; } return false; };
  const used = new Uint8Array(N), per = new Map(), joins = [], seed = o.seed ?? 3;
  for (let i = 0; i < N; i++) {
    if (used[i] || skip(i) || h3(seed, i, 71) > chance * share(i)) continue; const gi = group(i); if ((per.get(gi) ?? 0) >= max) continue;
    const x = P[i][0], y = P[i][1], z = P[i][2], cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell); let best = -1, bd = d;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (const j of grid.get((cx + dx) + ',' + (cy + dy) + ',' + (cz + dz)) ?? []) {
      if (j === i || used[j] || group(j) === gi || (per.get(group(j)) ?? 0) >= max) continue; const e = Math.hypot(P[j][0] - x, P[j][1] - y, P[j][2] - z); if (e < bd && !near(i, j)) { bd = e; best = j; }
    }
    if (best < 0) continue; const j = best, m = [(x + P[j][0]) / 2, (y + P[j][1]) / 2, (z + P[j][2]) / 2];
    P[i][0] = P[j][0] = m[0]; P[i][1] = P[j][1] = m[1]; P[i][2] = P[j][2] = m[2]; used[i] = used[j] = 1; per.set(gi, (per.get(gi) ?? 0) + 1); per.set(group(j), (per.get(group(j)) ?? 0) + 1); joins.push([i, j]);
  }
  return { pts: P, joins };
}
/** meshes (fieldMesh's shape) joined into one */
export function joinMeshes(list) {
  const L = list.filter((m) => m && m.idx && m.idx.length), nv = L.reduce((a, m) => a + m.pos.length / 3, 0), ni = L.reduce((a, m) => a + m.idx.length, 0);
  const out = { pos: new Float32Array(nv * 3), nrm: new Float32Array(nv * 3), idx: new Uint32Array(ni), u: new Float32Array(nv), v: new Float32Array(nv), shade: new Float32Array(nv), tris: ni / 3 };
  let v0 = 0, i0 = 0; for (const m of L) { const n = m.pos.length / 3; out.pos.set(m.pos, v0 * 3); out.nrm.set(m.nrm, v0 * 3); out.u.set(m.u, v0); out.v.set(m.v, v0); out.shade.set(m.shade, v0); for (let k = 0; k < m.idx.length; k++) out.idx[i0 + k] = m.idx[k] + v0; v0 += n; i0 += m.idx.length; }
  // a ribbon's across share (profileTubes' xs: -1 one edge, 0 the midrib, 1 the other) carried when any part has it, 0 for the rest
  if (L.some((m) => m.xs)) { out.xs = new Float32Array(nv); let o = 0; for (const m of L) { const n = m.pos.length / 3; if (m.xs) out.xs.set(m.xs, o); o += n; } }
  // a strand's tag (profileTubes' tag: its role, 0..1), 0 for the rest
  if (L.some((m) => m.tag)) { out.tag = new Float32Array(nv); let o = 0; for (const m of L) { const n = m.pos.length / 3; if (m.tag) out.tag.set(m.tag, o); o += n; } }
  return out;
}

// ------------------------------------------------------------------------------------------------ the field and its mesh
/**
 * One smooth surface from many primitives: capsules { a, b, ra, rb, u, v } (a ball when a == b) and lathes (lathe()). d(p) = -k ln(sum exp(-d_i / k)), each term faded to nothing at a reach
 * (shell-sdf.js's smooth union: order-free, k = the blend in metres), on a grid of `cells` across the largest side (or a fixed `cell` in metres), meshed by surface nets (one vertex per
 * crossed cell, relaxed onto the field), normals from the field. Per vertex: u and v blended by the same weights, and shade (1 open .. 0 deep in a crevice) from the field along the normal.
 * Returns { pos: Float32Array, nrm, idx: Uint32Array, u, v, shade, cell, dims, ms }.
 */
export function fieldMesh(prims, o = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now(), k = Math.max(1e-4, o.blend ?? 0.02), caps = prims.filter((p) => p.kind !== 'lathe'), lathes = prims.filter((p) => p.kind === 'lathe');
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity], grow = (p, r) => { for (let a = 0; a < 3; a++) { mn[a] = Math.min(mn[a], p[a] - r); mx[a] = Math.max(mx[a], p[a] + r); } };
  for (const c of caps) { grow(c.a, c.ra); grow(c.b, c.rb); } for (const L of lathes) { grow(L.bounds[0], 0); grow(L.bounds[1], 0); }
  if (!Number.isFinite(mn[0])) return { pos: new Float32Array(0), nrm: new Float32Array(0), idx: new Uint32Array(0), u: new Float32Array(0), v: new Float32Array(0), shade: new Float32Array(0), tris: 0 };
  const big = Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]), ext = [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]], MAXN = o.maxNodes ?? 7e6;
  // a grid that would be too big takes a coarser cell instead of failing (a tall bouquet at full detail)
  let cell = o.cell ?? big / Math.max(8, o.cells ?? 96); { const kk = Math.max(k * 4, cell * 2.5) * 2 + cell * 2, n3 = ((ext[0] + kk) / cell + 2) * ((ext[1] + kk) / cell + 2) * ((ext[2] + kk) / cell + 2); if (n3 > MAXN) cell *= Math.cbrt(n3 / MAXN) * 1.03; }
  const reach = Math.max(k * 4, cell * 2.5), pad = reach + cell;
  for (let a = 0; a < 3; a++) { mn[a] -= pad; mx[a] += pad; }
  const nx = Math.ceil((mx[0] - mn[0]) / cell) + 1, ny = Math.ceil((mx[1] - mn[1]) / cell) + 1, nz = Math.ceil((mx[2] - mn[2]) / cell) + 1, NN = nx * ny * nz;
  if (NN > MAXN * 1.3) throw new Error(`fieldMesh: ${nx}x${ny}x${nz} nodes is too many (raise cell)`);
  const S = new Float32Array(NN), U = new Float32Array(NN), V = new Float32Array(NN), id = (i, j, l) => (l * ny + j) * nx + i, X = (i) => mn[0] + i * cell, Y = (j) => mn[1] + j * cell, Z = (l) => mn[2] + l * cell;
  // the WEB (o.web, m): the raw distance to the nearest line, before the blend, dilate and smooth fill between them, so a vertex knows if it sits on a vein (1) or out in the webbing the field grew between the lines (0); the lace shader cuts its holes there
  const WEB = o.web > 0 ? new Float32Array(NN).fill(reach) : null;
  const term = (d) => { if (d >= reach) return 0; const f = clamp((reach - d) / (reach * 0.45), 0, 1); return Math.exp(Math.min(60, -d / k)) * f * f * (3 - 2 * f); };
  const box = (lo, hi, fn) => {
    const i0 = Math.max(0, Math.floor((lo[0] - mn[0]) / cell)), i1 = Math.min(nx - 1, Math.ceil((hi[0] - mn[0]) / cell)), j0 = Math.max(0, Math.floor((lo[1] - mn[1]) / cell)), j1 = Math.min(ny - 1, Math.ceil((hi[1] - mn[1]) / cell));
    const l0 = Math.max(0, Math.floor((lo[2] - mn[2]) / cell)), l1 = Math.min(nz - 1, Math.ceil((hi[2] - mn[2]) / cell));
    for (let l = l0; l <= l1; l++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(i, j, l);
  };
  for (const c of caps) {
    const ab = sub(c.b, c.a), L2 = Math.max(1e-12, dot(ab, ab)), R = Math.max(c.ra, c.rb) + reach, lo = [Math.min(c.a[0], c.b[0]) - R, Math.min(c.a[1], c.b[1]) - R, Math.min(c.a[2], c.b[2]) - R], hi = [Math.max(c.a[0], c.b[0]) + R, Math.max(c.a[1], c.b[1]) + R, Math.max(c.a[2], c.b[2]) + R];
    box(lo, hi, (i, j, l) => {
      const px = X(i) - c.a[0], py = Y(j) - c.a[1], pz = Z(l) - c.a[2], t = clamp((px * ab[0] + py * ab[1] + pz * ab[2]) / L2, 0, 1), d = Math.hypot(px - ab[0] * t, py - ab[1] * t, pz - ab[2] * t) - lerp(c.ra, c.rb, t), w = term(d);
      if (WEB) { const q0 = id(i, j, l); if (d < WEB[q0]) WEB[q0] = d; }
      if (w <= 0) return; const q = id(i, j, l); S[q] += w; U[q] += w * c.u; V[q] += w * c.v;
    });
  }
  for (const L of lathes) {
    const lo = sub(L.bounds[0], [reach, reach, reach]), hi = add(L.bounds[1], [reach, reach, reach]);
    box(lo, hi, (i, j, l) => { const y = Y(j), d = L.sdf(X(i), y, Z(l)), w = term(d); if (w <= 0) return; const q = id(i, j, l); S[q] += w; U[q] += w * L.u; V[q] += w * L.vAt(y); });
  }
  // the field: d = -k ln S (outside every reach: +reach)
  let Fd = new Float32Array(NN); for (let q = 0; q < NN; q++) Fd[q] = S[q] > 0 ? Math.min(reach, -k * Math.log(S[q])) : reach;
  // RESHAPE then SMOOTH: dilate (m; negative erodes) moves the surface out, then `smooth` passes of a 7-point mean round off what the union left sharp (thin web threads fatten into one flowing form)
  const dil = o.dilate ?? 0, sm = Math.max(0, Math.round(o.smooth ?? 0));
  if (dil) for (let q = 0; q < NN; q++) Fd[q] -= dil;
  if (sm) { let T = new Float32Array(NN); for (let r = 0; r < sm; r++) { for (let l = 0; l < nz; l++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = id(i, j, l), c = Fd[q]; T[q] = (c * 2 + Fd[i > 0 ? q - 1 : q] + Fd[i < nx - 1 ? q + 1 : q] + Fd[j > 0 ? q - nx : q] + Fd[j < ny - 1 ? q + nx : q] + Fd[l > 0 ? q - nx * ny : q] + Fd[l < nz - 1 ? q + nx * ny : q]) / 8; } const s2 = Fd; Fd = T; T = s2; } }
  const sampleF = (x, y, z) => {
    const fx = clamp((x - mn[0]) / cell, 0, nx - 1.001), fy = clamp((y - mn[1]) / cell, 0, ny - 1.001), fz = clamp((z - mn[2]) / cell, 0, nz - 1.001), i = fx | 0, j = fy | 0, l = fz | 0, a = fx - i, b = fy - j, c = fz - l;
    const g = (di, dj, dl) => Fd[id(i + di, j + dj, l + dl)];
    return lerp(lerp(lerp(g(0, 0, 0), g(1, 0, 0), a), lerp(g(0, 1, 0), g(1, 1, 0), a), b), lerp(lerp(g(0, 0, 1), g(1, 0, 1), a), lerp(g(0, 1, 1), g(1, 1, 1), a), b), c);
  };
  const grad = (x, y, z) => { const e = cell * 0.5; return unit([sampleF(x + e, y, z) - sampleF(x - e, y, z), sampleF(x, y + e, z) - sampleF(x, y - e, z), sampleF(x, y, z + e) - sampleF(x, y, z - e)]); };
  // surface nets: a vertex in every cell the surface crosses, at the mean of its edge crossings
  const NC = (nx - 1) * (ny - 1) * (nz - 1), cid = (i, j, l) => (l * (ny - 1) + j) * (nx - 1) + i, vOf = new Int32Array(NC).fill(-1), P = [], W = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], f8 = new Float32Array(8);
  for (let l = 0; l < nz - 1; l++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let inside = 0; for (let c = 0; c < 8; c++) { f8[c] = Fd[id(i + C[c][0], j + C[c][1], l + C[c][2])]; if (f8[c] < 0) inside++; }
    if (inside === 0 || inside === 8) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of E) { const fa = f8[a], fb = f8[b]; if ((fa < 0) === (fb < 0)) continue; const t = fa / (fa - fb); sx += C[a][0] + (C[b][0] - C[a][0]) * t; sy += C[a][1] + (C[b][1] - C[a][1]) * t; sz += C[a][2] + (C[b][2] - C[a][2]) * t; n++; }
    vOf[cid(i, j, l)] = P.length / 3; P.push(X(i) + (sx / n) * cell, Y(j) + (sy / n) * cell, Z(l) + (sz / n) * cell); W.push(id(i, j, l));
  }
  const nv = P.length / 3, pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), u = new Float32Array(nv), v = new Float32Array(nv), shade = new Float32Array(nv), web = WEB ? new Float32Array(nv) : null;
  const ao = o.ao ?? [1.5, 3.5, 7], aoK = o.aoStrength ?? 0.75;
  for (let q = 0; q < nv; q++) {
    // one Newton step onto the field
    let x = P[3 * q], y = P[3 * q + 1], z = P[3 * q + 2]; let g = grad(x, y, z); const d = sampleF(x, y, z); x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; g = grad(x, y, z);
    pos[3 * q] = x; pos[3 * q + 1] = y; pos[3 * q + 2] = z; nrm[3 * q] = g[0]; nrm[3 * q + 1] = g[1]; nrm[3 * q + 2] = g[2];
    const w0 = W[q]; let sw = 0, su = 0, sv = 0; for (const c of C) { const qq = w0 + (c[2] * ny + c[1]) * nx + c[0]; sw += S[qq]; su += U[qq]; sv += V[qq]; }
    u[q] = sw > 0 ? su / sw : 0.5; v[q] = sw > 0 ? sv / sw : 0.5;
    if (web) { let dm = Infinity; for (const c of C) dm = Math.min(dm, WEB[w0 + (c[2] * ny + c[1]) * nx + c[0]]); web[q] = clamp(1 - Math.max(0, dm + cell * 0.7 - dil) / o.web, 0, 1); }
    let occ = 0, tot = 0; for (const m of ao) { const dd = m * cell, f = sampleF(x + g[0] * dd, y + g[1] * dd, z + g[2] * dd); occ += clamp((dd - f) / dd, 0, 1) / m; tot += 1 / m; }
    shade[q] = clamp(1 - aoK * occ / tot, 0, 1);
  }
  // a quad round every grid edge the surface crosses, wound so it faces out (toward larger d)
  const idx = [];
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let l = 1; l < nz - 1; l++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const f0 = Fd[id(i, j, l)], in0 = f0 < 0;
    if (i < nx - 1 && (Fd[id(i + 1, j, l)] < 0) !== in0) quad(vOf[cid(i, j - 1, l - 1)], vOf[cid(i, j, l - 1)], vOf[cid(i, j, l)], vOf[cid(i, j - 1, l)], !in0);
    if (j < ny - 1 && (Fd[id(i, j + 1, l)] < 0) !== in0) quad(vOf[cid(i - 1, j, l - 1)], vOf[cid(i - 1, j, l)], vOf[cid(i, j, l)], vOf[cid(i, j, l - 1)], !in0);
    if (l < nz - 1 && (Fd[id(i, j, l + 1)] < 0) !== in0) quad(vOf[cid(i - 1, j - 1, l)], vOf[cid(i, j - 1, l)], vOf[cid(i, j, l)], vOf[cid(i - 1, j, l)], !in0);
  }
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const out = { pos, nrm, idx: Uint32Array.from(idx), u, v, shade, web, cell, dims: [nx, ny, nz], tris: idx.length / 3, verts: nv, ms: Math.round(t1 - t0), bounds: { min: mn, max: mx } };
  // FACE REDUCTION: o.simplify (m, the tier's tolerance) folds the surface nets' even grid of faces where the surface is flat enough, the colour, depth, crevice shade and the lace's web held; never coarser than half a cell (the melt's own error), so the outline stays where the field put it
  if (o.simplify > 0 && FACES.reduce) { const r = simplifyMesh(out, { error: Math.min(Math.max(o.simplify, cell * 0.25), cell * 0.5), attrs: { u: 0.06, v: 0.06, shade: 0.12, web: 0.12 } }); r.ms = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0); r.unreduced = out.tris; return r; }
  return out;
}

// fans of bunched strands, a crust on a network, sites for fans
/*
 * A FAN OF STRANDS: the quickest paths from one base point
 * to many targets spread over a cupped, ruffled sector, so a few veins leave the base and fork out to many fine lines at the rim; the rim's tips fork finer, neighbouring lines are glued
 * (connect adjacent) and every line is swept thin. Melted by fieldMesh with a dilate and a smooth, the lines bunch into one webbed sheet with veins, and the gaps that stay open are real.
 * Local frame: the base at the origin, the fan opening up +Y, spreading across X, cupped toward +Z. o: { width (m, half), height (m), open (deg), cup (m), ruffle (m), ruffles (count
 * round the rim), strands, k, power, fork { levels, count, spread, len }, connect { reach, links }, rTip, rRoot, pipe, seed } -> { prims (capsules: u 1 .. v radial share), net }
 */
export function fanStrands(o = {}) {
  const n = Math.round(o.strands ?? 500), seed = o.seed ?? 7, FS = fanSurface(o), surf = FS.at, open = FS.open, W = FS.W, H = FS.H;
  const tg = [], edge = o.edge ?? 0.5;
  for (let i = 0; i < n; i++) { const s = Math.pow(0.02 + 0.98 * h3(seed, i, 1), edge), th = (h3(seed, i, 2) - 0.5) * open * (0.85 + 0.15 * s); tg.push(surf(s * (0.97 + 0.03 * h3(seed, i, 4)), th)); }
  // the rim: a dense row, so every line runs out to the edge
  const rim = Math.round(n * (o.rimShare ?? 0.18)); for (let i = 0; i < rim; i++) { const th = ((i + 0.5) / rim - 0.5) * open * 0.98; tg.push(surf(1, th)); }
  let net = shortestPathTree([[0, 0, 0]], tg, { k: o.k ?? 7, power: o.power ?? 2.6, up: 0 }); net.crownEnd = net.pts.length;
  // ease the zigzags of the nearest-neighbour hops, so each vein runs as a smooth line (roots and tips held)
  if (o.ease) net = smoothNetwork(net, { iterations: o.ease, amount: 0.5 });
  if (o.fork) net = forkTips(net, { ...o.fork, seed: seed + 1 });
  if (o.connect) net = connectTips(net, o.connect);
  // the radial share for v (base 0 .. rim 1), the warm share u: 1 (a fan is all one warm family; the lace shader reads u as the web)
  const R = Math.max(W, H), sw = sweepDepth(net, { rTip: o.rTip ?? 0.0022, rRoot: o.rRoot ?? 0.016, pipe: o.pipe ?? 2.4, u0: 1, u1: 1 });
  for (const c of sw) c.v = clamp(Math.hypot(c.b[0], c.b[1], c.b[2]) / R, 0, 1);
  return { prims: sw, net, surf: FS };
}
/*
 * THE FAN SURFACE: the cupped sector every fan op grows on, as a function.
 * at(s, th): s 0 at the stem .. 1 at the rim, th the angle across (thOf(a, s): a 0 .. 1 across the fan). The rim ruffles in slow waves (ruffle, ruffles) and frills in quicker ones (frill,
 * frills), both growing toward the edge (s^3, s^6: displacement increasing toward the rim), and the outline is scalloped (scallop: how deep, scallops: how many lobes). share(p) is a point's s.
 * o: { width (m, half), height (m), open (deg), cup (m), ruffle (m), ruffles, frill (m), frills, scallop (0..0.5), scallops, lobeCup, lobeTwist (shares of the size), seed } -> { at, normal, thOf, share, reach, W, H, open }
 */
export function fanSurface(o = {}) {
  const W = o.width ?? 0.3, H = o.height ?? 0.35, open = (o.open ?? 120) * Math.PI / 180, cup = o.cup ?? 0.08, ruf = o.ruffle ?? 0.025, rn = o.ruffles ?? 7, seed = o.seed ?? 7;
  const fr = o.frill ?? 0, fn = o.frills ?? rn * 2.6, sc = clamp(o.scallop ?? 0, 0, 0.6), scn = o.scallops ?? 5, ph = h3(seed, 3, 3) * 6.28, ph2 = h3(seed, 3, 4) * 6.28, ph3 = h3(seed, 3, 5) * 6.28;
  // lobeCup bulges every lobe between two notches forward (each lobe a cupped sub-fan of its own), lobeTwist turns each one about its middle, alternating; both grow toward the rim; 0 as before split (0..0.8) and splits (per radian, like scallops): a few deep narrow cuts that part the fan into sub-fans, each then lobed by the scallops; 0 as before
  const lc = o.lobeCup ?? 0, lt = o.lobeTwist ?? 0, phi = (th) => th * scn + ph3 + 0.6 * Math.sin(th * 1.7 + ph), spl = clamp(o.split ?? 0, 0, 0.8), spn = o.splits ?? 5, ph4 = h3(seed, 3, 6) * 6.28;
  const reach = (th) => (1 - sc * Math.pow(0.5 + 0.5 * Math.sin(phi(th)), 2)) * (spl ? 1 - spl * Math.pow(0.5 + 0.5 * Math.sin(th * spn + ph4), 10) : 1);
  const at = (s, th) => {
    const se = s * reach(th), wave = Math.sin(th * rn + ph + Math.sin(th * 2.3 + ph) * 0.8) * ruf * se * se * se + (fr ? fr * Math.pow(se, 6) * Math.sin(th * fn + ph2 + se * 7 + Math.sin(th * 4.1 + ph2) * 0.7) : 0);
    const lobe = lc || lt ? (lc * (0.5 - 0.5 * Math.sin(phi(th))) * se * se * se + lt * Math.cos(phi(th)) * se * se) * Math.max(W, H) : 0;
    return [Math.sin(th) * se * W, Math.cos(th) * se * H, cup * se * se * (1 - 0.35 * Math.cos(th * 2)) + wave + lobe];
  };
  const normal = (s, th) => { const e = 2e-3, a = sub(at(s + e, th), at(Math.max(0, s - e), th)), b = sub(at(s, th + e), at(s, th - e)); return unit(cross(b, a)); };
  const thOf = (a, s) => (a - 0.5) * open * (0.85 + 0.15 * s);
  const share = (p) => { const th = Math.atan2(p[0] / W, p[1] / H); return Math.hypot(p[0] / W, p[1] / H) / Math.max(0.2, reach(th)); };
  return { at, normal, thOf, share, reach, W, H, open };
}
/*
 * RIBS ON A FAN: `base` ribs leave the stem; row by row out to the rim each rib meanders a
 * little (wander) and eases toward the middle of its neighbours (relax), so they run near parallel; wherever two neighbours part wider than `gap` (m) a new rib forks off between them
 * (a Y, from the left one), so the spacing stays even all the way out, as a sea fan's does. A network: the stem is the root, each rib a chain; rows [[node, ...] in order across], across
 * (0..1) and order (s) per node, so `membrane` can skin between them and netTubes can sweep them.
 * FS: fanSurface; o: { base, gap (m), rows, from (s where the rows begin), wander, relax, max (ribs), seed } -> net
 */
export function fanRibs(FS, o = {}) {
  const base = Math.max(2, Math.round(o.base ?? 12)), gap = Math.max(1e-4, o.gap ?? 0.006), R = Math.max(3, Math.round(o.rows ?? 36)), from = o.from ?? 0.04, wander = o.wander ?? 0.35, relax = o.relax ?? 0.25, seed = o.seed ?? 11, MAX = o.max ?? 600;
  const pts = [[0, 0, 0]], parent = [-1], order = [0], across = [0.5], rows = [];
  let ribs = Array.from({ length: base }, (_, i) => ({ a: i / (base - 1), node: 0, id: i })), nid = base;
  for (let r = 0; r < R; r++) {
    const s = from + (1 - from) * Math.pow(r / (R - 1), 0.9), n = ribs.length;
    if (r > 0 && n > 2) {
      // meander (a slow wave per rib, so it bends rather than jitters) and relax toward the neighbours' middle; the outer two ribs hold the fan's edges; order kept
      const a0 = ribs.map((q) => q.a), eps = 0.15 / (n * 8);
      for (let i = 1; i < n - 1; i++) { const w = Math.sin(r * 0.33 + h3(seed, ribs[i].id, 1) * 6.283) * wander / n; ribs[i].a = a0[i] + ((a0[i - 1] + a0[i + 1]) / 2 - a0[i]) * relax + w * 0.25; }
      for (let i = 1; i < n - 1; i++) ribs[i].a = clamp(ribs[i].a, ribs[i - 1].a + eps, 1 - eps * (n - 1 - i));
    }
    // a fork wherever two neighbours have parted wider than the gap
    if (r > 0) {
      const next = [];
      for (let i = 0; i < ribs.length; i++) {
        next.push(ribs[i]); if (i === ribs.length - 1 || ribs.length + (next.length - i - 1) >= MAX) continue;
        const pa = FS.at(s, FS.thOf(ribs[i].a, s)), pb = FS.at(s, FS.thOf(ribs[i + 1].a, s));
        if (len(sub(pa, pb)) > gap) { const t = 0.4 + 0.2 * h3(seed, nid, 2); next.push({ a: lerp(ribs[i].a, ribs[i + 1].a, t), node: h3(seed, nid, 3) < 0.5 ? ribs[i].node : ribs[i + 1].node, id: nid++ }); }
      }
      ribs = next;
    }
    const row = [];
    for (const q of ribs) { pts.push(FS.at(s, FS.thOf(q.a, s))); parent.push(q.node); order.push(s); across.push(q.a); q.node = pts.length - 1; row.push(q.node); }
    rows.push(row);
  }
  const { tips, kids } = retip(parent), isTip = Array.from(kids, (c, i) => (c === 0 && i > 0 ? 1 : 0));
  return { pts, parent, tips, order, hops: order.map((x) => Math.round(x * R)), isTip, across, rows, extra: [], crownEnd: pts.length };
}
/*
 * general: leaves between veins, wings, webbed
 * a net with rows of nodes in order across (fanRibs, or any net that lists them) is skinned row to row (a zipper by `across`), a middle line between every
 * two neighbours sagging back by `sag` (m: the sheet corrugates, so the ribs stand as ridges), and skinned ONLY WHERE THE LINES RUN CLOSE: a triangle with an edge longer than `reach`
 * stays open (the membrane is the dense lines merged; where they part it tears into lace). A thin slab (thick, m): two faces, so it reads from both sides; the base closes to the root.
 * o: { reach, sag, thick, mids (true: the middle lines), midU (u between the ribs), ribU, shade } -> { pos, nrm, idx, u, v, shade, tris } (u the web: 1 on a rib; v the node's order)
 */
export function membrane(net, o = {}) {
  const P = net.pts, rows = net.rows ?? [], ac = net.across ?? [], reach = o.reach ?? Infinity, sag = o.sag ?? 0, th = (o.thick ?? 0.0006) / 2, mids = o.mids !== false, midU = o.midU ?? 0.5, ribU = o.ribU ?? 1, sh0 = o.shade ?? 0.9;
  const V = [], N = [], U = [], VV = [], S = [], tri = [];
  const vert = (p, n, u, v, s) => { V.push(p); N.push(n); U.push(u); VV.push(v); S.push(s); return V.length - 1; };
  const nrmAt = (row, i) => { const a = P[row[Math.max(0, i - 1)]], b = P[row[Math.min(row.length - 1, i + 1)]], k = row[i], pp = P[net.parent[k] >= 0 ? net.parent[k] : k]; let t = sub(b, a); if (len(t) < 1e-9) t = [1, 0, 0]; let r = sub(P[k], pp); if (len(r) < 1e-9) r = [0, 1, 0]; return unit(cross(t, r)); };
  // each row widened by its middle lines: [{ i (vertex), a (across), p }]
  const ex = rows.map((row) => {
    const E = [], ns = row.map((_, i) => nrmAt(row, i));
    row.forEach((k, i) => {
      E.push({ i: vert(P[k], ns[i], ribU, net.order[k] ?? 1, sh0), a: ac[k] ?? i / Math.max(1, row.length - 1), p: P[k] });
      if (mids && i < row.length - 1) { const k2 = row[i + 1], n = unit(add(ns[i], ns[i + 1])), p = sub(mul(add(P[k], P[k2]), 0.5), mul(n, sag)); E.push({ i: vert(p, n, midU, ((net.order[k] ?? 1) + (net.order[k2] ?? 1)) / 2, sh0 * 0.9), a: ((ac[k] ?? 0) + (ac[k2] ?? 0)) / 2, p }); }
    });
    return E;
  });
  const okTri = (a, b, c) => len(sub(a.p, b.p)) <= reach && len(sub(b.p, c.p)) <= reach && len(sub(c.p, a.p)) <= reach;
  // the base: a fan from the root to the first row
  if (ex.length && net.parent[rows[0][0]] >= 0) { const r0 = net.parent[rows[0][0]], E = ex[0], ctr = { i: vert(P[r0], N[E[Math.floor(E.length / 2)].i], ribU, 0, sh0), p: P[r0] }; for (let i = 0; i < E.length - 1; i++) if (okTri(ctr, E[i], E[i + 1])) tri.push([ctr.i, E[i].i, E[i + 1].i]); }
  for (let r = 0; r + 1 < ex.length; r++) {
    const A = ex[r], B = ex[r + 1]; let i = 0, j = 0;
    while (i < A.length - 1 || j < B.length - 1) {
      const stepA = j >= B.length - 1 || (i < A.length - 1 && A[i + 1].a <= B[j + 1].a);
      if (stepA) { if (okTri(A[i], B[j], A[i + 1])) tri.push([A[i].i, B[j].i, A[i + 1].i]); i++; } else { if (okTri(A[i], B[j], B[j + 1])) tri.push([A[i].i, B[j].i, B[j + 1].i]); j++; }
    }
  }
  // the slab: the front face along the normal, the back face against it, each triangle wound to face its own side
  const nv = V.length, pos = new Float32Array(nv * 6), nrm = new Float32Array(nv * 6), u = new Float32Array(nv * 2), v = new Float32Array(nv * 2), shade = new Float32Array(nv * 2), idx = new Uint32Array(tri.length * 6);
  for (let q = 0; q < nv; q++) for (let c = 0; c < 3; c++) { pos[3 * q + c] = V[q][c] + N[q][c] * th; nrm[3 * q + c] = N[q][c]; pos[3 * (q + nv) + c] = V[q][c] - N[q][c] * th; nrm[3 * (q + nv) + c] = -N[q][c]; }
  u.set(U); u.set(U, nv); v.set(VV); v.set(VV, nv); shade.set(S); shade.set(S, nv);
  tri.forEach(([a, b, c], t) => {
    const fn = cross(sub(V[b], V[a]), sub(V[c], V[a])), out = dot(fn, add(add(N[a], N[b]), N[c])) >= 0;
    if (out) idx.set([a, b, c, a + nv, c + nv, b + nv], 6 * t); else idx.set([a, c, b, a + nv, b + nv, c + nv], 6 * t);
  });
  return { pos, nrm, idx, u, v, shade, tris: idx.length / 3 };
}
/*
 * "a shaggy trunk: fibres and crusty growth reaching outward from the trunk, as short line-tubes grown out of the
 * surface ... in tufts ... Merge the base of each tuft only"): sites spread over the swept lines by area (bias: denser toward the foot, maxOrder: the trunk and limbs only); at each a small
 * ball half sunk in the surface (the only part the field melts) and `fibres` short lines leaving it, outward along the surface's normal, leaning along the line (lean), splayed apart (splay,
 * deg), curling up the line as they go (curl), tapering to a fine tip. General: lichen and moss tufts on posts and rocks, hair, fur, grass tussocks on a bank.
 * sw: sweepDepth's capsules; o: { count, fibres, length (m), lengthJitter, r (m: a fibre's root radius), tip (m), base (the ball, in fibre radii), lean, splay (deg), curl, steps, bias,
 * maxOrder, tint, v, seed; rise (lift against weight, world up), wander (meander), along (v 0 root .. 1 tip) } -> { prims (the base balls), net (the fibres: pts, parent, tips, rad, order, u) }
 */
export function tuftsOn(sw, o = {}) {
  const NT = Math.round(o.count ?? 0), empty = { prims: [], net: null }; if (NT <= 0) return empty;
  const seed = o.seed ?? 31, bias = o.bias ?? 1, maxO = o.maxOrder ?? 0.9, F = Math.max(1, Math.round(o.fibres ?? 6)), L0 = o.length ?? 0.04, lj = o.lengthJitter ?? 0.45, r0 = o.r ?? 0.0015, rT = o.tip ?? r0 * 0.2;
  const bR = o.base ?? 2.2, lean = o.lean ?? 0.35, splay = (o.splay ?? 38) * Math.PI / 180, curl = o.curl ?? 0.5, steps = Math.max(2, Math.round(o.steps ?? 4)), tint = o.tint, vv = o.v ?? 0.8;
  const rise = o.rise ?? 0, wander = o.wander ?? 0, along = o.along === true, vl = o.vLine ?? 0;
  // cohere (0..1) the fibres of one tuft share its meander, so a tuft drifts as one lock; thick (0..1) each fibre's own thickness, at random; lengthUp: longer the higher up the line it grows (by the line's v); beads (share of fibre tips ending in a bead), beadR (in root radii). All 0 as before.
  const coh = o.cohere ?? 0, thj = o.thick ?? 0, lup = o.lengthUp ?? 0, bsh = o.beads ?? 0, bR2 = o.beadR ?? 1.6;
  const segs = sw.filter((c) => c.v < maxO && len(sub(c.b, c.a)) > 1e-6), w = segs.map((c) => len(sub(c.b, c.a)) * (c.ra + c.rb) * Math.pow(Math.max(0, 1 - c.v / maxO), bias)); let tot = 0; for (const x of w) tot += x;
  if (!segs.length || tot <= 0) return empty;
  const prims = [], pts = [], parent = [], rad = [], order = [], uu = [];
  for (let k = 0; k < NT; k++) {
    let x = h3(seed, k, 1) * tot, i = 0; while (i < segs.length - 1 && x > w[i]) { x -= w[i]; i++; }
    const c = segs[i], ax = unit(sub(c.b, c.a)), [e1, e2] = basis(ax), t = h3(seed, k, 2), a0 = h3(seed, k, 3) * Math.PI * 2, rr = lerp(c.ra, c.rb, t), nr = add(mul(e1, Math.cos(a0)), mul(e2, Math.sin(a0)));
    const tu = tint ?? c.u, p0 = add(add(c.a, mul(sub(c.b, c.a), t)), mul(nr, rr - r0 * 0.6)), sz = 0.7 + 0.6 * h3(seed, k, 4), vk = vl ? lerp(vv, c.v, vl) : vv;
    prims.push({ a: p0, b: p0, ra: r0 * bR * sz, rb: r0 * bR * sz, u: tu, v: vk });
    const root = pts.length; pts.push(p0); parent.push(-1); rad.push(r0 * sz * 1.2); order.push(vk); uu.push(tu);
    for (let f = 0; f < F; f++) {
      // a fibre's heading: the normal, splayed round it, leaning along the line
      const sa = h3(seed + f, k, 5) * Math.PI * 2, sp = splay * Math.sqrt(h3(seed + f, k, 6)), side = add(mul(e1, Math.cos(sa)), mul(e2, Math.sin(sa)));
      let d = unit(add(add(mul(nr, Math.cos(sp)), mul(sub(side, mul(nr, dot(side, nr))), Math.sin(sp))), mul(ax, lean))); const L = L0 * sz * (1 + (h3(seed + f, k, 7) - 0.5) * 2 * lj) * (1 + lup * c.v), st = L / steps;
      let prev = root, p = p0; const rf = r0 * sz * (thj ? 1 + (h3(seed + f, k, 11) - 0.5) * 2 * thj : 1), ph = (j) => lerp(h3(seed + f, k, j), h3(seed, k, j), coh) * 6.28;
      for (let s = 1; s <= steps; s++) {
        // curl up the line; rise: a lift against the fibre's weight in world up (positive floats it up, negative droops it); wander: a slow meander, so long ones drift apart
        const wv = wander ? [Math.sin(s * 0.9 + ph(8)), Math.sin(s * 0.7 + ph(9)) * 0.5, Math.sin(s * 0.8 + ph(10))] : null;
        d = unit(add(add(d, mul(ax, curl / steps)), add([0, rise / steps, 0], wv ? mul(wv, wander / steps) : [0, 0, 0]))); p = add(p, mul(d, st)); const fz = s / steps;
        pts.push(p); parent.push(prev); rad.push(lerp(rf, rT, Math.pow(fz, 0.8))); order.push(along ? fz : lerp(vk, Math.min(1, vk + 0.15), fz)); uu.push(tu); prev = pts.length - 1;
      }
      // a bead on the tip: a swell, then a fine point (netTubes closes it)
      if (bsh && h3(seed + f, k, 12) < bsh) { const rb = rf * bR2 * (0.7 + 0.6 * h3(seed + f, k, 13)); for (const [t, r] of [[0.9, rb], [1.9, rb * 0.95], [2.6, rb * 0.4]]) { pts.push(add(p, mul(d, rb * t))); parent.push(prev); rad.push(r); order.push(along ? 1 : Math.min(1, vk + 0.15)); uu.push(tu); prev = pts.length - 1; } }
    }
  }
  const { tips, kids } = retip(parent), isTip = Array.from(kids, (cc, i) => (cc === 0 && parent[i] >= 0 ? 1 : 0));
  return { prims, net: { pts, parent, tips, rad, order, u: uu, isTip, hops: order.map(() => 0), extra: [] } };
}
/*
 * A CRUST grown on a network: short
 * curves start at points spread over the swept lines' surfaces by area (denser toward the base: bias), run along the line and round it (a slow spiral), lift off the surface in their
 * middle and settle again, and taper; the field melts them into the trunk as one grown skin. A light accent of florets may sit on a share of their ends (florets 0..1, the for-each op).
 * sw: sweepDepth's capsules; o: { count, r (the strand's radius as a share of the local radius), rMin, rMax (m), length (in local radii), steps, around (rad: how far a strand turns
 * round the line), lift (in strand radii), bias, maxOrder (0..1: only the trunk and limbs), florets (0..1), levels, tint, v, seed; clump, spread, vLine } -> capsules (and balls)
 */
export function crustOn(sw, o = {}) {
  const N = Math.round(o.count ?? 0); if (N <= 0) return [];
  const seed = o.seed ?? 21, bias = o.bias ?? 1.5, maxO = o.maxOrder ?? 0.7, share = o.r ?? 0.14, rMin = o.rMin ?? 0.003, rMax = o.rMax ?? 0.03, lenK = o.length ?? 2.2, steps = Math.max(2, Math.round(o.steps ?? 5)), around = o.around ?? 0.9, lift = o.lift ?? 0.9, fl = o.florets ?? 0;
  const segs = sw.filter((c) => c.v < maxO && c.a !== c.b), w = segs.map((c) => len(sub(c.b, c.a)) * (c.ra + c.rb) * Math.pow(1 - c.v / maxO, bias)); let tot = 0; for (const x of w) tot += x;
  if (!segs.length || tot <= 0) return [];
  const out = [], roots = [], tint = (c) => o.tint ?? c.u, vv = o.v ?? 0.42;
  // clump (lines per clump, 1 as before) starts that many lines round one site, each its own heading, so the field melts them into a lump with crevices between the lumps; spread (rad, and local radii along the line) how far apart they start; vLine (0..1) takes the colour's depth from the line it grows on, so the crust darkens toward the foot as the trunk does flake: every line runs up the line (toward its tips) and lifts off more and more toward its end instead of arching back down, so the crust stands as shingles; 0 as before
  const CL = Math.max(1, Math.round(o.clump ?? 1)), spread = o.spread ?? 0.5, vl = o.vLine ?? 0, fk = o.flake ?? 0;
  for (let k = 0; k < N; k++) {
    const kc = CL > 1 ? Math.floor(k / CL) : k;
    let x = h3(seed, kc, 1) * tot, i = 0; while (i < segs.length - 1 && x > w[i]) { x -= w[i]; i++; }
    const c = segs[i], ax = unit(sub(c.b, c.a)), [e1, e2] = basis(ax), sl = len(sub(c.b, c.a)), tc = h3(seed, kc, 2), t0 = CL > 1 ? tc + (h3(seed, k, 12) - 0.5) * spread * lerp(c.ra, c.rb, tc) / Math.max(1e-6, sl) : tc;
    const a0 = h3(seed, kc, 3) * Math.PI * 2 + (CL > 1 ? (h3(seed, k, 13) - 0.5) * 2 * spread : 0), rr0 = lerp(c.ra, c.rb, clamp(t0, 0, 1));
    const r = clamp(rr0 * share * (0.6 + 0.8 * h3(seed, k, 4)), rMin, rMax), L = rr0 * lenK * (0.6 + 0.8 * h3(seed, k, 5)), da = (h3(seed, k, 6) - 0.5) * 2 * around, dir = fk || h3(seed, k, 7) < (CL > 1 ? 0.5 : 0.8) ? 1 : -1, v0 = vl ? lerp(vv, c.v, vl) : vv;
    let prev = null, pr = r;
    for (let s = 0; s <= steps; s++) {
      const f = s / steps, tt = t0 + dir * f * L / Math.max(1e-6, sl), rr = lerp(c.ra, c.rb, clamp(tt, 0, 1)), a = a0 + da * f, nr = add(mul(e1, Math.cos(a)), mul(e2, Math.sin(a)));
      const h = rr + r * (0.2 + lift * (fk ? lerp(Math.sin(Math.PI * f), Math.pow(f, 1.4) * 1.6, fk) : Math.sin(Math.PI * f))), p = add(add(c.a, mul(ax, tt * sl)), mul(nr, h)), rad = r * (1 - 0.55 * f);
      if (prev) out.push({ a: prev, b: p, ra: pr, rb: rad, u: tint(c), v: v0 + 0.06 * f }); prev = p; pr = rad;
      if (s === steps && fl > 0 && h3(seed, k, 8) < fl) roots.push({ p, n: unit(add(nr, [0, 0.4, 0])), r: r * 1.3, tint: tint(c) });
    }
  }
  if (!roots.length) return out;
  const cp = copyToPoints(roots, o.levels ?? [{ count: 5, cone: 75, size: 0.5, sizeJitter: 0.3, out: 0.9, tintJitter: 0.04, turnJitter: 20 }], seed + 3);
  return out.concat(copiesToPrims(cp, { skipRoots: false, depths: Math.max(1, (o.levels ?? [1]).length), v0: 0.7 }));
}
/*
 * A WEB at shrinking radii: every node past
 * `from` (its order 0..1; tips and inner crown points alike) is glued to its nearest neighbours, pass after pass, each pass reaching less far and gluing more links, so the web is coarse
 * between the veins and fine at the rim. Never to its own parent or child, never twice. o: { reaches [m, ...], links [n per pass, ...], from (order), tipsOnly } -> the net with extra edges
 */
export function webNetwork(net, o = {}) {
  const from = o.from ?? 0.35, R = o.reaches ?? [0.04, 0.02, 0.01], K = o.links ?? [1, 2, 2], extra = [...(net.extra ?? [])], seen = new Set(extra.map(([i, j]) => (i < j ? i + ',' + j : j + ',' + i)));
  const ids = []; for (let i = 0; i < net.pts.length; i++) if (net.parent[i] >= 0 && net.order[i] >= from && (!o.tipsOnly || net.isTip[i]) && (!o.only || o.only(i))) ids.push(i);
  // a coarse grid over the nodes so each pass looks only at its neighbours
  const g = Math.max(1e-4, R[0]), cellOf = (p) => Math.floor(p[0] / g) + ',' + Math.floor(p[1] / g) + ',' + Math.floor(p[2] / g), grid = new Map();
  for (const i of ids) { const key = cellOf(net.pts[i]); let a = grid.get(key); if (!a) grid.set(key, (a = [])); a.push(i); }
  R.forEach((reach, pass) => {
    const L = K[pass] ?? K[K.length - 1];
    for (const i of ids) {
      const p = net.pts[i], cx = Math.floor(p[0] / g), cy = Math.floor(p[1] / g), cz = Math.floor(p[2] / g), near = [];
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (const j of grid.get((cx + dx) + ',' + (cy + dy) + ',' + (cz + dz)) ?? []) {
        if (j === i || net.parent[i] === j || net.parent[j] === i) continue; const d = len(sub(p, net.pts[j])); if (d < reach) near.push([d, j]);
      }
      near.sort((a, b) => a[0] - b[0]); let n = 0;
      for (const [, j] of near) { if (n >= L) break; const key = i < j ? i + ',' + j : j + ',' + i; if (seen.has(key)) continue; seen.add(key); extra.push([i, j]); n++; }
    }
  });
  return { ...net, extra };
}
/** where fans sit on a network: `count` crown tips picked far apart (farthest-point, from the highest), each with its heading (the last hop, tilted up by `up`) -> [{ p, dir, i }] */
export function tipSites(net, count, o = {}) {
  const ids = net.isTip.map((t, i) => (t && i < (net.crownEnd ?? Infinity) && net.parent[i] >= 0 ? i : -1)).filter((i) => i >= 0); if (!ids.length || count <= 0) return [];
  const pick = [ids.reduce((a, b) => (net.pts[b][1] > net.pts[a][1] ? b : a))];
  while (pick.length < Math.min(count, ids.length)) { let best = -1, bd = -1; for (const i of ids) { if (pick.includes(i)) continue; let d = Infinity; for (const j of pick) d = Math.min(d, len(sub(net.pts[i], net.pts[j]))); if (d > bd) { bd = d; best = i; } } pick.push(best); }
  return pick.map((i) => { let j = net.parent[i], k = 0; while (k < 3 && j >= 0 && net.parent[j] >= 0) { j = net.parent[j]; k++; } return { i, p: net.pts[i], dir: unit(add(unit(sub(net.pts[i], net.pts[j])), [0, o.up ?? 0.6, 0])) }; });
}
/** a mesh (fieldMesh's shape) moved into a frame: origin p, its +Y along dir, rolled by `roll` (rad), scaled by s -> a new { pos, nrm, idx, u, v, shade } */
export function placeMesh(m, p, dir, roll = 0, s = 1) {
  const Y = unit(dir), [t0, b0] = basis(Y), X = add(mul(t0, Math.cos(roll)), mul(b0, Math.sin(roll))), Z = cross(X, Y), nv = m.pos.length / 3, pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) { const x = m.pos[3 * i] * s, y = m.pos[3 * i + 1] * s, z = m.pos[3 * i + 2] * s, a = m.nrm[3 * i], b = m.nrm[3 * i + 1], c = m.nrm[3 * i + 2];
    for (let k = 0; k < 3; k++) { pos[3 * i + k] = p[k] + X[k] * x + Y[k] * y + Z[k] * z; nrm[3 * i + k] = X[k] * a + Y[k] * b + Z[k] * c; } }
  return { pos, nrm, idx: m.idx, u: m.u, v: m.v, shade: m.shade, tris: m.tris, split: m.split, splitV: m.splitV, parts: m.parts };
}

/** fine tubes for lines thinner than the field can hold (rad < minR): rings of `sides` along each capsule; returns { pos, nrm, idx, u, v, shade } like fieldMesh (shade from the order) */
export function tubesMesh(segs, o = {}) {
  const maxS = Math.max(3, o.sides ?? 5), lean = o.tol > 0 && FACES.reduce, pos = [], nrm = [], u = [], v = [], shade = [], idx = [];   /* o.tol: sides by radius, width-matched (leanSides) */
  for (const s of segs) {
    const d = sub(s.b, s.a), L = len(d); if (L < 1e-6) continue; const n = unit(d), [t, b] = basis(n), base = pos.length / 3, sides = lean ? leanSides(Math.max(s.ra, s.rb), o.tol, maxS) : maxS, sc = lean ? roundScale(sides) / roundScale(maxS) : 1;
    for (let e = 0; e < 2; e++) { const c = e ? s.b : s.a, r = e ? s.rb : s.ra; for (let k = 0; k < sides; k++) { const a = (k / sides) * Math.PI * 2, dir = add(mul(t, Math.cos(a)), mul(b, Math.sin(a))); pos.push(...add(c, mul(dir, r * sc))); nrm.push(...dir); u.push(s.u); v.push(s.v); shade.push(0.85); } }
    for (let k = 0; k < sides; k++) { const a = base + k, b2 = base + (k + 1) % sides; idx.push(a, b2, b2 + sides, a, b2 + sides, a + sides); }
  }
  return { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), idx: Uint32Array.from(idx), u: Float32Array.from(u), v: Float32Array.from(v), shade: Float32Array.from(shade), tris: idx.length / 3 };
}

// the hand-tied bouquet (an arrangement of stems, for every member)
/*
 * A HAND-TIED BOUQUET as a network. Stems are
 * gathered at a BINDING POINT (bind, m up); each stem is added at the same angle (the golden turn), so below the binding they spiral round each other (twist, deg) into one trunk the field
 * melts and smooths, and above it they flare out to their heads. Head SHAPES: 'dome' (heads at one distance from the binding, every direction), 'fan' (one side), 'line' (tall and narrow),
 * 'cascade' (spilling down one side). The florist's ROLES: focal heads (an odd number, larger, a little lower, toward the centre), secondary heads round them (smaller toward the edge:
 * small to large from the edges in), filler (short stems ending in a tip that carries pearls or lace), lines (tall thin tendrils above the rest) and a skirt of fine fibres from the binding
 * down. Its rules: no two heads level (height jitter), odd numbers, warmth alternating between the two families by role.
 * o: { stems (heads, odd), focal (odd), bind, reach (m: binding to a head), shape, twist, spread (deg: the widest head from straight up), heightJitter, filler, lines, skirt, base (m: the
 * foot's radius), rStem (m), step (m), seed } -> a net { pts, parent, tips, order, hops, isTip, rad, heads: [{ i, p, dir, size, role, tint }], role[] } (sweepDepth reads rad)
 */
export function bouquetNet(o = {}) {
  const seed = o.seed ?? 5, N = Math.max(1, Math.round(o.stems ?? 9)) | 1, Fo = Math.min(N, Math.max(1, Math.round(o.focal ?? 3)) | 1), bind = o.bind ?? 0.6, reach = o.reach ?? 0.9, shape = o.shape ?? ['dome', 'fan', 'line', 'cascade'][Math.round(o.form ?? 0)] ?? 'dome';
  const twist = (o.twist ?? 140) * Math.PI / 180, spread = (o.spread ?? 70) * Math.PI / 180, hj = o.heightJitter ?? 0.12, rS = o.rStem ?? 0.03, step = o.step ?? 0.035, base = o.base ?? rS * 2.2;
  const pts = [[0, 0, 0]], parent = [-1], order = [0], rad = [rS * 1.6], role = ['root'], heads = [], tipsAt = [];
  const bindR = rS * 1.15 * Math.sqrt(N + (o.lines ?? 0) + (o.filler ?? 0)) * 0.5;
  /** one stem: a spiral from the foot to the binding, then a smooth curve out to its end (p1, heading d1) */
  const stem = (k, M, end, d1, r0, r1, rl) => {
    const a = k * GOLD + h3(seed, k, 1) * 0.3, foot = [Math.cos(a) * base * (0.4 + 0.6 * h3(seed, k, 2)), 0, Math.sin(a) * base * (0.4 + 0.6 * h3(seed, k, 2))];
    const atBind = (y) => { const f = clamp(y / bind, 0, 1), ang = a + twist * (1 - f), rr = lerp(Math.hypot(foot[0], foot[2]), bindR * (0.5 + 0.5 * h3(seed, k, 3)), f); return [Math.cos(ang) * rr, y, Math.sin(ang) * rr]; };
    const B = atBind(bind), up = bind * 0.35 + reach * 0.25, C = [B[0] + d1[0] * up * 0.2, B[1] + up, B[2] + d1[2] * up * 0.2];
    const below = Math.max(2, Math.ceil(bind / step)), arc = len(sub(end, B)) + up * 0.5, above = Math.max(2, Math.ceil(arc / step)), total = below + above;
    let prev = 0;
    for (let s = 1; s <= total; s++) {
      let p; if (s <= below) p = atBind(bind * s / below); else { const t = (s - below) / above, u1 = 1 - t; p = [u1 * u1 * B[0] + 2 * u1 * t * C[0] + t * t * end[0], u1 * u1 * B[1] + 2 * u1 * t * C[1] + t * t * end[1], u1 * u1 * B[2] + 2 * u1 * t * C[2] + t * t * end[2]]; }
      const f = s / total; pts.push(p); parent.push(prev); order.push(f * 0.85); rad.push(lerp(r0, r1, Math.pow(f, 0.8))); role.push(rl); prev = pts.length - 1;
    }
    return prev;
  };
  // the heads' directions by shape: index 0 the centre (focal first), outward by a sunflower spread; the focal heads take the middle, a little lower
  const dirOf = (j, M, kind) => {
    const f = M > 1 ? Math.sqrt((j + 0.5) / M) : 0, az = j * GOLD * 1.0 + h3(seed, j, 5) * 0.4;
    if (kind === 'line') return [Math.sin(f * spread * 0.3) * Math.cos(az), Math.cos(f * spread * 0.3), Math.sin(f * spread * 0.3) * Math.sin(az)];
    if (kind === 'fan') { const sa = (h3(seed, j, 6) - 0.5) * 2.1, po = f * spread; return [Math.sin(po) * Math.sin(sa), Math.cos(po), Math.sin(po) * Math.cos(sa) * 0.45 + 0.25]; }
    if (kind === 'cascade') { const po = f * Math.PI * 0.75, sa = (h3(seed, j, 6) - 0.5) * 1.4; return [Math.sin(po) * Math.cos(sa), Math.cos(po), Math.sin(po) * Math.sin(sa)]; }
    const po = f * spread; return [Math.sin(po) * Math.cos(az), Math.cos(po), Math.sin(po) * Math.sin(az)];
  };
  let k = 0; const used = [];
  for (let j = 0; j < N; j++) {
    const d = unit(dirOf(j, N, shape)), focal = j < Fo, edge = N > 1 ? j / (N - 1) : 0;
    // no two heads level: each its own height, drawn apart from the ones before
    let hk = 1 + (h3(seed, j, 7) - 0.5) * 2 * hj; for (let t = 0; t < 6 && used.some((u) => Math.abs(u - hk) < hj * 0.25); t++) hk += hj * 0.3;
    used.push(hk); const rr = reach * hk * (focal ? 0.86 : 1) * (shape === 'line' ? 1.5 : 1), end = [d[0] * rr, bind + d[1] * rr, d[2] * rr];
    const size = focal ? 1.25 - 0.1 * j : lerp(0.95, 0.55, edge), i = stem(k++, N, end, d, rS * (focal ? 1.15 : 0.95), rS * (focal ? 0.75 : 0.55), focal ? 'focal' : 'head');
    heads.push({ i, p: end, dir: unit(add(d, [0, 0.5, 0])), size, role: focal ? 'focal' : 'head', tint: (j % 2 ? 0.25 : 0.85) });
  }
  // filler: short stems between the heads, ending lower, each tip to carry pearls or lace (its buds)
  for (let j = 0; j < Math.round(o.filler ?? 0); j++) { const d = unit(dirOf(j + 0.5, Math.max(1, Math.round(o.filler)), shape === 'line' ? 'dome' : shape)), rr = reach * (0.6 + 0.2 * h3(seed, j, 9)), end = [d[0] * rr, bind + d[1] * rr, d[2] * rr]; const i = stem(k++, N, end, d, rS * 0.5, rS * 0.3, 'filler'); tipsAt.push(i); }
  // lines: tall thin tendrils rising above the heads
  for (let j = 0; j < Math.round(o.lines ?? 0); j++) { const az = j * 2.39996 + 1.1, po = 0.12 + 0.25 * h3(seed, j, 10), rr = reach * (1.55 + 0.35 * h3(seed, j, 11)), d = [Math.sin(po) * Math.cos(az), Math.cos(po), Math.sin(po) * Math.sin(az)], end = [d[0] * rr, bind + d[1] * rr, d[2] * rr]; stem(k++, N, end, d, rS * 0.42, rS * 0.12, 'line'); }
  // the skirt: fine fibres from the binding, out and down
  const Sk = Math.round(o.skirt ?? 0);
  for (let j = 0; j < Sk; j++) {
    const az = j * GOLD * 1.0 + h3(seed, j, 12), L = bind * (0.5 + 0.4 * h3(seed, j, 13)), n = Math.max(3, Math.ceil(L / step)); let prev = 0, best = Infinity;
    for (let q = 1; q < pts.length; q++) { if (role[q] === 'skirt') continue; const p = pts[q]; if (Math.abs(p[1] - bind * 0.95) < step) { const d = Math.hypot(p[0] - Math.cos(az) * bindR, p[2] - Math.sin(az) * bindR); if (d < best) { best = d; prev = q; } } }
    const p0 = pts[prev];
    for (let s = 1; s <= n; s++) { const t = s / n, out = rS * 1.2 + L * 0.55 * Math.sin(t * 1.4), p = [p0[0] + Math.cos(az) * out, p0[1] - L * t * t * 0.9 + L * 0.12 * Math.sin(t * Math.PI), p0[2] + Math.sin(az) * out]; pts.push(p); parent.push(prev); order.push(0.9); rad.push(lerp(rS * 0.28, rS * 0.08, t)); role.push('skirt'); prev = pts.length - 1; }
  }
  const { tips, kids } = retip(parent), isTip = Array.from(kids, (c, i) => (c === 0 && i > 0 ? 1 : 0)), hops = order.map((x) => Math.round(x * 40));
  return { pts, parent, tips, order, hops, isTip, rad, role, heads, filler: tipsAt, extra: [], crownEnd: pts.length };
}
