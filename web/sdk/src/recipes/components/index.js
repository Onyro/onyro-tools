// Components: a recipe of recipes as DATA. A component graph names parts drawn from our recipes and the hard-surface kit, each with its knobs, its place relative to the component's origin, a material from the material library and Age and Wear, plus the component's own few top-level knobs. The graph is JSON, so a composer can write and edit it without writing code. const c = createComponent(env, graph, params, { lib, lod, seed }); env: { THREE, TSL, renderer, wind, colliders }; lib: createMaterialLibrary (optional) scene.add(c.group); each frame c.update(camera, now); c.step(dt) c.grow(on, dur, now) c.dispose() c.size [w, h, d] c.tris c.knobs (the validated knobs) buildComponent(graph, params) -> the pure-JS tree (no three.js: Node tests, a Worker) defaultsOf(graph), validate(graph, params), variant(graph, params, seed, amount) The parts (op), each mapped to a recipe or a kit operation of the parts manual: revolve a profile [[radius, height],...] turned about the part's Y axis (Curves: "a profile to revolve"; the hard kit's revolve) seg, arc (deg) box a rounded box, size [x, y, z], round (m) (the hard kit's box) beam a timber or pole from `from` to `to`: width (and depth) for a squared beam, or radius (and tip, the share at the end) for a pole (the hard kit's box and tube) rope a cable from `from` to `to` that sags by `sag` (m) at its middle, radius (the cable: the kit's tube on a catenary) live: 1 rigs it between moving points: the ends ride their group (a turning wheel), the sag hangs down in the component's frame and sways a little on the wind arch a wall panel with one round-arched opening: size [w, h, t], opening (width), spring (height where the arch starts), sill (0: a door); array it for an arcade or a bell gable sheet a cloth membrane over 3 or 4 corners, billow (m); furl 0..1 rolls it onto its first edge (a furled sail), furlRadius (Membranes: a static sheet; a live XPBD sail is a recipe request) dress a strand recipe combed over a host part: host (a part id), recipe ('grass'...), preset, params, rule (dress() of the parts manual) (Dress: thatch, moss, hair) group parts that move together: parts [...], motion { spin: rad/s at a 1.0 wind, axis: 'x' | 'y' | 'z' } turns it on the air field kit a part of the industrial and maritime kit: part ('pipe', 'railing', 'ladder', 'bollard'...), params { knob: expression or a knob name }, path [[x, y, z],...] or the name of a curve knob (pipes and railings follow it); one material, or for the detail parts a map `materials` { frame, body, glass, metal, accent, accent2, stain } of the part's roles to slots of this graph hull the hull family (kit/hull.js): params (length, beam, draft...), materials { topsides, bottom, boot, stripe, deck, fittings, rail } (slots of this graph), fittings: false leaves the deck bare climber a botany climber grown in a wall frame (flora.js buildClimber): species ('bougainvillea'...), w, h (m), the part's at and rotate give the frame (its foot centre, +Y up the surface, +Z out of it; rotate [0, 0, 180] hangs it from its anchor: a spill over a parapet), spec { thick, depth, density, fill, bracts, sun: [x, y], sunBias, fallen } (expressions), palette, delay and span (its share of the stage 0..1: staggered growth), minor (1: left out at lod 1). Needs env.botany (createBotany). The stage: knob `stage`, c.setStage(k), c.grow(on), or o.attrs (a store whose attr('stage', o.index) answers a number) each frame. tufts a hummock of grass tufts, packed: count, area (the clump's radius, m), height, heightMix (0 even.. 1 mixed), blades (3 to 10), spread (m), width, colourSpread (0..1: the share of tufts in the second and third blade slots, materials { a, b, c }); the pool's own packing (tuft-clump.js clumpOf: scatter, grow, push apart), baked as ribbons creeper ground cover: count rosettes (packed like the pool's) of connected runners with leaves and a flower, variety 0 clover, 1 thyme, 2 ivy (the carpet's creeper member draws the same rosette on the GPU; creeper.js), area (the patch's radius, m), scale, bloom (0..1), materials { a: leaf, b: stem and petiole, c: flower } stalk a living stem, trunk or bulb along +Y (organic.js): length, profile [[t, r],...], lean, leanDir, bend, wander, folds, foldDepth, foldSharp, foldJitter, foldTwist, foldDrift, foldSpan [t0, t1], lumps, skew, skewDir, squash, rings, ringDepth, rows, seg, ends: uneven folds, a lopsided flare, nothing lathe-perfect fronds a crown of branching, tapering tubes from a ring (organic.js): count, ring [r0, r1], y [y0, y1], face, bias, faceRise, length, lengthVar, radius, radiusVar, tip, taper, rise [a, b], splay, droop, curl, curlVar, kink, branches, branchAt [a, b], branchAngle, branchLength, twigs, coral, wiry, segs, sides: coral, roots, dry grass, tendrils Both write uv (u round, v along) and a shade (exposure) on every vertex, which the skin shader reads: a slot { shader: 'skin', colours, along, cavity, stripes, fibres, glow, rim... } (skin.js) field one smooth surface melted from sources: fluted lathes, copies to points (for-each, three levels) and shortest-path networks swept by depth, as one distance field meshed by surface nets: cells, blend (m), fine (m: thinner lines drawn as tubes), sources [...]; writes uv (warm share, depth) and shade use another Library component by reference, never a copy: component (its graph id), version (the pin), params { childKnob: expression or a knob name of this graph }, materials { childSlot: slotOfThisGraph } (a slot left unmapped brings the child's own material). The graphs come in o.refs ({ id: graph }, see loadRefs) or o.resolve(id) A dress part's params may name a knob of its graph ("strawTip": "strawTip"), so a dressed part's straw or moss is a knob too. A material slot's `swatch` (a colour or a colour knob) moves its Library material's base so the material's typical colour is that one (shiftOf): a weathered grey thatch from the golden one. Age and Wear per object: knobs `age` and `care` (shifts against the scene's layer, -1..1) and each material slot's `wear` (how much this slot ages, default 1) and `wearVary` (how much its age differs per instance, by seed: whitewash renewed in different years) go into each mesh's dial block; no new shader. Every part: id, op, material (a slot of graph.materials), at [x, y, z], rotate [x, y, z] (degrees; applied Y, then X, then Z), scale, when (an expression; 0 leaves it out), array { count, axis, angle (deg, 360 = a full turn), offset (deg), step [x, y, z] }: copies about the parent's origin; inside a copy `i` is its index and `n` the count. Numbers anywhere may be expressions over the knobs and graph.derive: "height * 0.92", "max(0.1, radius - 0.2)", "sails == 1", "rand(i) * 0.1" (seeded); PI, TAU; min max sin cos tan sqrt abs pow floor round clamp lerp rad deg atan2 hypot rand. Material dials may name a colour knob ("doorColour").
import { Part, T, TAU, mulM, IDENT } from '../hard/kit.js';
import { kitInto, KIT_PARTS } from '../kit/parts.js';
import { KIT_SHADERS } from '../kit/masonry.js';
import { hullInto } from '../kit/hull.js';
import { roleMaterial, roleOfId, swatch as roleSwatch } from '../../shading/library.js';
import { bractsOf, surfaceFrame } from './climb.js';
import { clumpOf, bladePoint, h32 } from '../tuft-clump.js';
import { creeperSpec, patchesOf, creeperVertex, hr } from '../creeper.js';
import { stalkInto, frondsInto } from './organic.js';
import { fieldInto, networkOf } from './field-part.js';
import { framesFromNet, runParts, emitParts, PART_BY_ID, tipTris } from '../tree-parts/index.js';
import { mulberry32Raw } from '../../attrs/noise.js';
/*
 * the tree parts' instanced tips (pom-pom balls, cotton puffs: tree-parts/tip-members.js) load on first use:
 * meshes (coral/component-worker.js) cannot resolve, so it is never a static import here
 */
let TIPS = null; const tipsModule = () => (TIPS ??= import('../tree-parts/tip-members.js'));
import { SKIN_SHADERS } from './skin.js';
import { DEFORM_KNOBS, deformOn, deformMesh } from './deform.js';
import { faceTol, FACES } from './simplify.js';

const SHADERS = { ...KIT_SHADERS, ...SKIN_SHADERS };

const CREEPER_IDS = ['clover', 'thyme', 'ivy'];

export const FORMAT = 'component/1';
const ROPE_N = 10;      // segments along a live rope
const LABELS = [0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 13, 14, 16, 17, 18, 19, 20, 21, 22, 23];   // the hard kit sorts 1, 11 and 15 into its blended pass: never used here

// ------------------------------------------------------------------------------------------------ expressions: a tiny safe parser (no eval)
let SEED = 1, RES = null;   /* RES: o.res, the fields' resolution tier alone (field-part.js fieldMeshOf res) */
const hash = (k) => { let h = (Math.floor(k * 9973) ^ (SEED * 2654435761)) >>> 0; h = Math.imul(h ^ (h >>> 16), 2246822507) >>> 0; h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const FN = { min: Math.min, max: Math.max, sin: Math.sin, cos: Math.cos, tan: Math.tan, sqrt: Math.sqrt, abs: Math.abs, pow: Math.pow, floor: Math.floor, round: Math.round,
  clamp: (x, a, b) => Math.max(a, Math.min(b, x)), lerp: (a, b, t) => a + (b - a) * t, rad: (d) => d * Math.PI / 180, deg: (r) => r * 180 / Math.PI, atan2: Math.atan2, hypot: Math.hypot, rand: (k = 0) => hash(k + 0.5) };
const CONST = { PI: Math.PI, TAU };
const XC = new Map();
export function compileExpr(src) {
  const key = String(src); if (XC.has(key)) return XC.get(key);
  const toks = key.match(/\d*\.?\d+(?:e[+-]?\d+)?|[A-Za-z_][A-Za-z0-9_]*|==|!=|<=|>=|&&|\|\||[-+*/(),^<>!]|\S/g) ?? []; let i = 0;
  const bad = (m) => { throw new Error(`component: ${m} in "${key}"`); };
  const peek = () => toks[i], next = () => toks[i++], want = (t) => { if (toks[i++] !== t) bad('expected ' + t); };
  const bin = (sub, ops, f) => () => { let a = sub(); while (ops.includes(peek())) { const op = next(), b = sub(), x = a; a = (s) => f(op, x(s), b(s)); } return a; };
  const atom = () => {
    const t = next(); if (t === undefined) bad('the expression ends early');
    if (t === '(') { const a = or(); want(')'); return a; }
    if (/^[\d.]/.test(t)) { const v = +t; return () => v; }
    if (/^[A-Za-z_]/.test(t)) {
      if (peek() === '(') { next(); const f = FN[t]; if (!f) bad('no function ' + t); const args = []; if (peek() !== ')') { args.push(or()); while (peek() === ',') { next(); args.push(or()); } } want(')'); return (s) => f(...args.map((g) => g(s))); }
      if (t in CONST) { const v = CONST[t]; return () => v; }
      return (s) => { const v = s[t]; if (typeof v !== 'number') bad('no knob ' + t); return v; };
    }
    return bad('cannot read ' + t);
  };
  const pw = () => { const a = atom(); if (peek() === '^') { next(); const b = un(); return (s) => Math.pow(a(s), b(s)); } return a; };
  const un = () => { if (peek() === '-') { next(); const a = un(); return (s) => -a(s); } if (peek() === '!') { next(); const a = un(); return (s) => +!a(s); } if (peek() === '+') { next(); return un(); } return pw(); };
  const mul = bin(un, ['*', '/'], (op, a, b) => (op === '*' ? a * b : a / b));
  const add = bin(mul, ['+', '-'], (op, a, b) => (op === '+' ? a + b : a - b));
  const cmp = bin(add, ['<', '>', '<=', '>=', '==', '!='], (op, a, b) => +(op === '<' ? a < b : op === '>' ? a > b : op === '<=' ? a <= b : op === '>=' ? a >= b : op === '==' ? Math.abs(a - b) < 1e-9 : Math.abs(a - b) >= 1e-9));
  const and = bin(cmp, ['&&'], (op, a, b) => +(a && b));
  const or = bin(and, ['||'], (op, a, b) => +(a || b));
  const f = or(); if (i < toks.length) bad('unexpected ' + toks[i]);
  XC.set(key, f); return f;
}
export const num = (v, s) => (typeof v === 'number' ? v : typeof v === 'string' ? compileExpr(v)(s) : typeof v === 'boolean' ? +v : v == null ? 0 : +v || 0);
const vec = (v, s, d = [0, 0, 0]) => (Array.isArray(v) ? v.map((x) => num(x, s)) : d);
/* a dress part's value: a knob name gives the knob (a colour too), a colour stays, any other string is tried as an expression over the knobs and derive ('TL * 0.8'); words that are not ('blade', 'dynamic') stay words */
function dressVal(v, s, cx) {
  if (typeof v !== 'string') return v; if (cx.K[v] !== undefined) return cx.P[v]; if (/^#[0-9a-f]{6}$/i.test(v)) return v;
  try { const x = compileExpr(v)(s); return Number.isFinite(x) ? x : v; } catch { return v; }
}
/** a dress rule with its numbers resolved the same way, nested objects and arrays included (a function, a `where.fn`, is kept) */
const dressRule = (r, dv) => (Array.isArray(r) ? r.map((x) => dressRule(x, dv)) : r && typeof r === 'object' ? Object.fromEntries(Object.entries(r).map(([k, v]) => [k, dressRule(v, dv)])) : dv(r));
const vecs = (list, s) => (list ?? []).map((p) => vec(p, s));

// ------------------------------------------------------------------------------------------------ knobs (the recipe schema shape: type, default, min, max, options, desc)
/** a graph's knobs with the shared deformers every component gets (deform.js: upLift, upTwist, beside lean), unless the graph names its own */
export const knobsOf = (graph) => ({ ...DEFORM_KNOBS, ...(graph?.knobs ?? {}) });
export function defaultsOf(graph) { const o = {}; for (const [k, d] of Object.entries(knobsOf(graph))) o[k] = d.default; return o; }
export function validate(graph, params = {}) {
  const out = defaultsOf(graph);
  for (const [k, d] of Object.entries(knobsOf(graph))) {
    const v = params[k]; if (v === undefined) continue;
    if (d.type === 'number' || d.type === 'integer') { let x = +v; if (!Number.isFinite(x)) continue; if (d.min != null) x = Math.max(d.min, x); if (d.max != null) x = Math.min(d.max, x); out[k] = d.type === 'integer' ? Math.round(x) : x; }
    else if (d.type === 'enum' || d.type === 'string') { if ((d.options ?? d.enum ?? []).includes(v)) out[k] = v; }
    else if (d.type === 'color') { if (/^#[0-9a-f]{6}$/i.test(String(v))) out[k] = String(v); }
    else if (d.type === 'boolean') out[k] = !!v;
    else if (d.type === 'curve') { if (Array.isArray(v) && v.length >= 2) out[k] = v; }
  }
  if (params.seed != null) out.seed = params.seed | 0;
  return out;
}
/** a deterministic sibling: numbers move within their range by `amount` of it (enums, colours and locked knobs stay) */
export function variant(graph, params, seed = 1, amount = 0.3, lock = []) {
  const P = validate(graph, params), out = { ...P }; let st = (seed * 2654435761) >>> 0; const r = mulberry32Raw(st);
  for (const [k, d] of Object.entries(knobsOf(graph))) { if (lock.includes(k) || d.vary === 0 || !(d.type === 'number' || d.type === 'integer') || d.min == null || d.max == null) continue; out[k] = P[k] + (r() * 2 - 1) * (d.max - d.min) * amount * (d.vary ?? 0.5); }
  return validate(graph, out);
}
/** the scope expressions read: the knobs (an enum as its index), then graph.derive in order */
function scopeOf(graph, P) {
  const s = {}; for (const [k, d] of Object.entries(graph.knobs ?? {})) { const v = P[k]; s[k] = d.type === 'enum' ? Math.max(0, (d.options ?? []).indexOf(v)) : typeof v === 'boolean' ? +v : typeof v === 'number' ? v : Array.isArray(v) ? v : 0; }
  for (const [k, e] of Object.entries(graph.derive ?? {})) s[k] = num(e, s);
  return s;
}

// ------------------------------------------------------------------------------------------------ geometry helpers on the hard kit
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len3 = (a) => Math.hypot(a[0], a[1], a[2]), unit3 = (a) => { const l = len3(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** a 3x4 matrix that takes +Y to the direction d (and keeps a sensible roll) */
function alignY(d) {
  const y = unit3(d), ref = Math.abs(y[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], x = unit3(cross3(ref, y)), z = cross3(x, y);
  return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0];
}
const rotOf = (r) => T.chain(T.rotY(r[1] * Math.PI / 180), T.rotX(r[0] * Math.PI / 180), T.rotZ(r[2] * Math.PI / 180));
function xfOf(p, s) {
  const at = vec(p.at, s), r = vec(p.rotate, s), sc = p.scale == null ? 1 : Array.isArray(p.scale) ? vec(p.scale, s) : num(p.scale, s);
  return T.chain(T.move(at[0], at[1], at[2]), rotOf(r), Array.isArray(sc) ? T.scale(sc[0], sc[1], sc[2]) : T.scale(sc));
}
function arrayXf(a, s, i, n) {
  const ax = a.axis ?? 'y', full = num(a.angle ?? 360, s), step = vec(a.step, s), off = num(a.offset ?? 0, s), ang = (off + (Math.abs(full - 360) < 1e-6 ? full * i / n : n > 1 ? full * i / (n - 1) : 0)) * Math.PI / 180;
  const R = ax === 'x' ? T.rotX(ang) : ax === 'z' ? T.rotZ(ang) : T.rotY(ang); return T.chain(T.move(step[0] * i, step[1] * i, step[2] * i), R);
}
/** the tree parts (tree-parts/): the network source p.net of this part's sources (the same source the body field grows, so the frames are the tree's own branches) -> frames -> the listed parts -> tubes and beads in the Part.
 *  p: { op: 'treeparts', of: the id of the sibling field part whose sources it reads, net: index of the network in them, seed, parts: [ids], rRoot, rTip, pipe (expressions), materials { bead, puff, light } }; the part knobs are the component's tp* knobs */
const NET_CACHE = new Map();
function treePartsInto(b, p, s, R, label, labs, lod) {
  const src = R.sources[Math.round(num(p.net ?? 0, s))], key = JSON.stringify(src) + '|' + lod; let net = NET_CACHE.get(key);
  if (!net) { net = networkOf(src, lod); if (NET_CACHE.size > 5) NET_CACHE.delete(NET_CACHE.keys().next().value); NET_CACHE.set(key, net); }
  const frames = framesFromNet(net, { rRoot: num(p.rRoot ?? 0.08, s), rTip: num(p.rTip ?? 0.004, s), pipe: num(p.pipe ?? 3, s) }), ids = (p.parts ?? Object.keys(PART_BY_ID)).filter((id) => PART_BY_ID[id]);
  const out = runParts(ids, frames, s, (SEED * 31 + Math.round(num(p.seed ?? 0, s))) | 0);
  emitParts(b, out, { strand: label, bead: labs?.bead ?? label, puff: labs?.puff ?? labs?.bead ?? label, light: labs?.light ?? labs?.bead ?? label }, { lod, tol: FACES.reduce ? faceTol(lod) : 0 });
}
/** the solid ops into a Part (in the Part's current transform) */
function solid(b, p, s, label, lod, labs) {
  const q = [1, 0.6, 0.35][lod] ?? 1, seg = (n) => Math.max(5, Math.round(n * q));
  if (p.op === 'revolve') { const prof = vecs(p.profile, s).map(([r, y]) => [y, Math.max(0, r)]); b.revolve({ prof, seg: seg(num(p.seg ?? 32, s)), axis: 'y', arc: p.arc != null ? num(p.arc, s) * Math.PI / 180 : TAU, part: label, crease: 0.6 }); return; }
  if (p.op === 'box') { const sz = vec(p.size, s, [1, 1, 1]); b.box({ s: sz, c: [0, 0, 0], round: p.round != null ? num(p.round, s) : Math.min(sz[0], sz[1]) * 0.08, part: label }); return; }
  if (p.op === 'beam') {
    const a = vec(p.from, s), c = vec(p.to, s), d = sub3(c, a), L = len3(d); if (L < 1e-5) return;
    b.push(T.chain(T.move(a[0], a[1], a[2]), alignY(d)));
    if (p.radius != null) { const r = num(p.radius, s), tip = p.tip != null ? num(p.tip, s) : 1; b.tube({ pts: [[0, 0, 0], [0, L / 2, 0], [0, L, 0]], r: (t) => r * (1 + (tip - 1) * t), sides: seg(num(p.sides ?? 7, s)), caps: true, part: label, crease: 0.4 }); }
    else { const w = num(p.width ?? 0.15, s), dp = p.depth != null ? num(p.depth, s) : w; b.box({ s: [w, L, dp], c: [0, L / 2, 0], round: Math.min(w, dp) * 0.15, part: label }); }
    b.pop(); return;
  }
  if (p.op === 'rope') {
    const a = vec(p.from, s), c = vec(p.to, s), sag = num(p.sag ?? 0, s), r = num(p.radius ?? 0.015, s), n = 9, pts = [];
    for (let k = 0; k <= n; k++) { const t = k / n, dip = sag * 4 * t * (1 - t); pts.push([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - dip, a[2] + (c[2] - a[2]) * t]); }
    b.tube({ pts, r, sides: Math.max(3, Math.round(num(p.sides ?? 4, s) * (lod ? 0.75 : 1))), part: label, crease: 0.2 }); return;
  }
  if (p.op === 'tufts') {
    const n = Math.max(1, Math.round(num(p.count ?? 20, s))), R = Math.max(0.05, num(p.area ?? 0.7, s)), H = num(p.height ?? 0.3, s), nb = Math.max(2, Math.min(14, Math.round(num(p.blades ?? 5, s)))), sp = num(p.spread ?? 0.12, s), cs = Math.max(0, Math.min(1, num(p.colourSpread ?? 0.4, s))), segs = lod ? 2 : 3, bw = num(p.width ?? 0.03, s);
    const rows = clumpOf({ n, radius: R, tuftR: sp * 0.8, seed: SEED * 31 + n, heightMix: num(p.heightMix ?? 0.4, s) });
    for (let k = 0; k < n; k++) {
      const x = n > 1 ? rows[k * 4] : 0, z = n > 1 ? rows[k * 4 + 1] : 0, h = H * (n > 1 ? rows[k * 4 + 2] : 1), w = rows[k * 4 + 3], yaw = h32(SEED, k, 77) * TAU, sh = h32(SEED, k, 78);
      const lab = labs ? ((sh < cs / 3 ? labs.c : sh < cs ? labs.b : labs.a) ?? label) : label;
      for (let bl = 0; bl < nb; bl++) {
        const pt = (i, j) => { const q = bladePoint(bl, nb, i / segs, j ? 1 : -1, sp * w, h, yaw, SEED + k, bw * w); return [x + q[0], q[1], z + q[2]]; };
        b.grid(segs + 1, 2, pt, { part: lab, out: null, crease: 0.2 });
        b.grid(segs + 1, 2, pt, { part: lab, out: null, flip: true, crease: 0.2 });
      }
    }
    return;
  }
  if (p.op === 'creeper') {
    // the ground creeper (creeper.js, the carpet's rosette): `variety` 0 clover, 1 thyme, 2 ivy; count rosettes packed like the pool's, scale, bloom (the share of runners that flower); materials { a: leaf, b: stem and petiole, c: flower }
    const spec = creeperSpec(CREEPER_IDS[Math.max(0, Math.min(2, Math.round(num(p.variety ?? 0, s))))]), n = Math.max(1, Math.round(num(p.count ?? 1, s))), R = Math.max(0.05, num(p.area ?? 0.4, s)), scale = num(p.scale ?? 1, s), bloom = num(p.bloom ?? 1, s);
    const rows = n > 1 ? clumpOf({ n, radius: R, tuftR: spec.spread * 0.8 * scale, seed: SEED * 31 + n, heightMix: 0.3 }) : null, PART_LAB = (part) => (labs ? (part === 2 ? labs.a : part === 4 ? labs.c : labs.b) : null) ?? label;
    for (let k = 0; k < n; k++) {
      const x = rows ? rows[k * 4] : 0, z = rows ? rows[k * 4 + 1] : 0, sd = h32(SEED, k, 91), zl = 0.85 + 0.3 * hr(sd, 1, 1, 1);
      for (const P of patchesOf(spec)) {
        const g = P.rows, nr = g.length, nc = g[0].length, at = (i, j) => { const q = g[i][j], c = creeperVertex(spec, sd, q[0], q[1], q[2], q[3], q[4], q[5], scale, zl, bloom); return [x + c[0], c[1], z + c[2]]; };
        b.grid(nr, nc, at, { part: PART_LAB(g[0][0][2]), out: null, crease: 0.2 }); b.grid(nr, nc, at, { part: PART_LAB(g[0][0][2]), out: null, flip: true, crease: 0.2 });
      }
    }
    return;
  }
  if (p.op === 'sheet') {
    const C = vecs(p.corners, s); if (C.length < 3) return; const furl = Math.max(0, Math.min(1, num(p.furl ?? 0, s))), bill = num(p.billow ?? 0.2, s);
    if (furl > 0.5) { const fr = num(p.furlRadius ?? 0.12, s), a = C[0], c = C[1], pts = []; for (let k = 0; k <= 8; k++) { const t = k / 8; pts.push([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, a[2] + (c[2] - a[2]) * t]); }
      b.tube({ pts, r: (t) => fr * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, t * 1.1))) * (1 + 0.18 * Math.sin(t * 37)), sides: seg(8), caps: true, part: label, crease: 0.3 }); return; }
    const quad = C.length >= 4, P0 = C[0], P1 = C[1], P2 = C[2], P3 = quad ? C[3] : C[2], nrm = unit3(cross3(sub3(P1, P0), sub3(P3, P0))), rows = 8, cols = 8;
    const at = (i, j) => { const u = j / (cols - 1), v = i / (rows - 1), A = [P0[0] + (P1[0] - P0[0]) * u, P0[1] + (P1[1] - P0[1]) * u, P0[2] + (P1[2] - P0[2]) * u], B = [P3[0] + (P2[0] - P3[0]) * u, P3[1] + (P2[1] - P3[1]) * u, P3[2] + (P2[2] - P3[2]) * u], k = bill * Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, v * 1.2)) * (1 - furl * 2);
      return [A[0] + (B[0] - A[0]) * v + nrm[0] * k, A[1] + (B[1] - A[1]) * v + nrm[1] * k, A[2] + (B[2] - A[2]) * v + nrm[2] * k]; };
    b.grid(rows, cols, at, { part: label, out: null, crease: 0.2 }); b.grid(rows, cols, at, { part: label, out: null, flip: true, crease: 0.2 }); return;
  }
  if (p.op === 'arch') {
    const [w, h, t] = vec(p.size, s, [1.4, 2.4, 0.4]), r = Math.max(0.05, Math.min(num(p.opening ?? w * 0.6, s), w - 0.06) / 2), sl = Math.max(0, num(p.sill ?? 0, s)), sy = Math.max(sl + 0.05, Math.min(num(p.spring ?? h * 0.55, s), h - r)), top = sy + r;
    const rd = p.round != null ? num(p.round, s) : Math.min(0.03, t * 0.08), m = 4 * Math.max(2, Math.round(6 * q));
    const bx = (x0, x1, y0, y1) => { if (x1 - x0 > 1e-3 && y1 - y0 > 1e-3) b.box({ s: [x1 - x0, y1 - y0, t], c: [(x0 + x1) / 2, (y0 + y1) / 2, 0], round: Math.min(rd, (x1 - x0) / 2.5, (y1 - y0) / 2.5), part: label }); };
    bx(-w / 2, w / 2, 0, sl); bx(-w / 2, -r, sl, top); bx(r, w / 2, sl, top); bx(-w / 2, w / 2, top, h);
    const ring = (j) => { const a = Math.PI * j / m, c = Math.cos(a), si = Math.sin(a), k = Math.min(r / Math.max(Math.abs(c), 1e-6), r / Math.max(si, 1e-6)); return [[c * r, sy + si * r], [c * k, sy + si * k]]; };
    for (const zf of [1, -1]) b.grid(2, m + 1, (i, j) => { const pt = ring(j)[i]; return [pt[0], pt[1], zf * t / 2]; }, { part: label, out: [0, sy, -zf * 1e4], crease: 0.2 });
    b.grid(2, m + 1, (i, j) => { const pt = ring(j)[0]; return [pt[0], pt[1], (i ? -1 : 1) * t / 2]; }, { part: label, out: [0, sy + 4 * r, 0], crease: 0.5 });
    return;
  }
  if (p.op === 'kit') {
    const S = KIT_PARTS[p.part]?.schema; if (!S) throw new Error('component: no kit part ' + p.part); const kp = {};
    for (const [k, v] of Object.entries(p.params ?? {})) { const d = S[k]; if (!d) continue; kp[k] = d.type === 'enum' ? (d.options.includes(v) ? v : d.options[s[v]] ?? d.default) : d.type === 'curve' ? (typeof v === 'string' ? s[v] : v) : num(v, s); }
    const path = typeof p.path === 'string' ? s[p.path] : Array.isArray(p.path) ? vecs(p.path, s) : null;
    kitInto(b, p.part, kp, { label, labels: labs ?? undefined, lod, path: Array.isArray(path?.[0]) && path[0].length === 3 ? path : null }); return;
  }
  if (p.op === 'stalk' || p.op === 'fronds') {
    const o = {}; for (const [k, v] of Object.entries(p)) { if (['id', 'op', 'material', 'materials', 'at', 'rotate', 'scale', 'when', 'array'].includes(k)) continue; o[k] = k === 'profile' ? vecs(v, s) : Array.isArray(v) ? v.map((x) => num(x, s)) : num(v, s); }
    const sd = (SEED * 7919 + Math.round(num(p.seed ?? 0, s)) * 104729 + (s.i ?? 0) * 31337) >>> 0;
    if (p.op === 'stalk') stalkInto(b, o, sd, label, lod); else frondsInto(b, o, sd, label, lod); return;
  }
  if (p.op === 'field' || p.op === 'treeparts') {
    const WORDS = ['kind', 'id', 'on', 'shape'], rv = (v, k) => (WORDS.includes(k) ? v : Array.isArray(v) ? v.map((x) => rv(x)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([kk, x]) => [kk, rv(x, kk)])) : typeof v === 'string' && Array.isArray(s[v]) ? s[v] : num(v, s));
    const sd = (SEED * 7919 + Math.round(num(p.seed ?? 0, s)) * 104729 + (s.i ?? 0) * 31337) >>> 0, R = { cells: num(p.cells ?? 96, s), blend: num(p.blend ?? 0.015, s), fine: num(p.fine ?? 0, s), dilate: num(p.dilate ?? 0, s), smooth: num(p.smooth ?? 0, s), sources: (p.sources ?? []).map((q, k) => ({ seed: (sd + k * 977) >>> 0, ...rv(q) })) };
    if (p.op === 'treeparts') { treePartsInto(b, p, s, R, label, labs, lod); return; }
    fieldInto(b, R, label, lod, labs?.fans ?? label, labs?.sway ?? label, labs?.fanRim ?? labs?.fans ?? label, RES ?? lod); return;
  }
  if (p.op === 'hull') { const hp = {}; for (const [k, v] of Object.entries(p.params ?? {})) hp[k] = num(v, s); hullInto(b, hp, { lod, fittings: p.fittings !== false, labels: { topsides: label, bottom: label, boot: label, stripe: label, deck: label, fittings: label, rail: label, ...(labs ?? {}) } }); return; }
  throw new Error('component: unknown op ' + p.op);
}

/**
 * The pure-JS tree: nodes { id, M (3x4, relative to the parent node), motion, mesh (Part.finish()), hosts { partId: mesh }, dress: [...], children: [] }, labels { label: slot }.
 * A node is made only where something must move on its own (a group with motion) or be dressed (a host); everything else is one Part per node, so a windmill is a handful of draws.
 */
export function buildComponent(graph, params = {}, o = {}) {
  if (graph?.format !== FORMAT) throw new Error('component: not a ' + FORMAT + ' graph');
  const P = validate(graph, params); SEED = (P.seed ?? o.seed ?? 1) | 0; RES = o.res ?? null; const s0 = scopeOf(graph, P), lod = o.lod ?? 0;
  const refOf = (id) => { const g = typeof o.resolve === 'function' ? o.resolve(id) : o.refs?.[id]; if (g?.format !== FORMAT) throw new Error('component: the part component ' + id + ' is not loaded (pass o.refs: loadRefs)'); return g; };
  const mats = { ...(graph.materials ?? {}) }, slots = Object.keys(mats), labelOf = (m) => { let i = slots.indexOf(m); if (i < 0) { i = slots.length; slots.push(m); } return LABELS[i % LABELS.length]; }, uses = new Set();
  const hostIds = new Set(); const scan = (ps, pre, d) => { for (const p of ps ?? []) { if (p.op === 'dress' && p.host) hostIds.add(pre + p.host); if (p.op === 'use' && d < 6) scan(refOf(p.component).parts, pre + p.id + '/', d + 1); if (p.parts) scan(p.parts, pre, d); } }; scan(graph.parts, '', 0);
  const mkNode = (id, M, motion) => ({ id, M, motion, part: new Part(), hostParts: {}, dress: [], ropes: [], climbers: [], children: [] });
  const root = mkNode('root', IDENT, null), top = { pre: '', slot: (m) => m, K: graph.knobs ?? {}, P, depth: 0 }; let ropeTris = 0;
  const walk = (parts, node, s, cx) => {
    for (const p of parts ?? []) {
      const n = p.array ? Math.max(0, Math.round(num(p.array.count ?? 1, s))) : 1;
      for (let i = 0; i < n; i++) {
        const sc = p.array ? { ...s, i, n } : s; if (p.when !== undefined && !num(p.when, sc)) continue;
        const M = p.array ? mulM(arrayXf(p.array, sc, i, n), xfOf(p, sc)) : xfOf(p, sc);
        if (p.op === 'group') {
          if (p.motion) { const child = mkNode(cx.pre + p.id + (p.array ? '-' + i : ''), mulM(node.part.M, M), { spin: num(p.motion.spin ?? 0, sc), axis: p.motion.axis ?? 'z', ease: num(p.motion.ease ?? 1.5, sc) }); node.children.push(child); walk(p.parts, child, sc, cx); }
          else { node.part.push(M); walk(p.parts, node, sc, cx); node.part.pop(); }
          continue;
        }
        if (p.op === 'use') {
          if (cx.depth >= 6) throw new Error('component: parts nested too deep at ' + p.id);
          const G = refOf(p.component), K = G.knobs ?? {}, bind = p.params ?? {}, cp = {}; uses.add(p.component);
          for (const [k, d] of Object.entries(K)) { const v = bind[k]; if (v === undefined) continue; cp[k] = d.type === 'number' || d.type === 'integer' ? num(v, sc) : typeof v === 'string' && cx.K[v] !== undefined ? cx.P[v] : v; }
          cp.seed = cx.P.seed ?? P.seed; const CP = validate(G, cp), map = p.materials ?? {};
          const slotOf = (m) => { const t = cx.slot(map[m] ?? m); if (!(t in mats)) { const g = G.materials?.[m]; mats[t] = g && { ...g, dials: Object.fromEntries(Object.entries(g.dials ?? {}).map(([k, v]) => [k, typeof v === 'string' && K[v] !== undefined ? CP[v] : v])) }; } return t; };
          node.part.push(M); walk(G.parts, node, scopeOf(G, CP), { pre: cx.pre + p.id + '/', slot: slotOf, K, P: CP, depth: cx.depth + 1 }); node.part.pop();
          continue;
        }
        if (p.op === 'dress') { const dv = (v) => dressVal(v, sc, cx), dp = Object.fromEntries(Object.entries(p.params ?? {}).map(([k, v]) => [k, dv(v)])); node.dress.push({ id: cx.pre + p.id, host: cx.pre + p.host, recipe: p.recipe, preset: p.preset, params: dp, rule: dressRule(p.rule ?? {}, dv), seed: p.seed ?? cx.P.seed ?? P.seed ?? 1 }); continue; }
        if (p.op === 'climber') { node.climbers.push(climberOf(p, sc, mulM(node.part.M, M), cx, i, P)); continue; }
        const slot = cx.slot(p.material), label = labelOf(slot), pid = cx.pre + p.id, host = hostIds.has(pid);
        if (p.op === 'rope' && num(p.live ?? 0, sc)) {
          const Mn = mulM(node.part.M, M), xp = (v) => [Mn[0] * v[0] + Mn[1] * v[1] + Mn[2] * v[2] + Mn[3], Mn[4] * v[0] + Mn[5] * v[1] + Mn[6] * v[2] + Mn[7], Mn[8] * v[0] + Mn[9] * v[1] + Mn[10] * v[2] + Mn[11]];
          const sides = Math.max(3, Math.round(num(p.sides ?? 4, sc) * (lod ? 0.75 : 1))); node.ropes.push({ id: pid + (p.array ? '-' + i : ''), slot, a: xp(vec(p.from, sc)), c: xp(vec(p.to, sc)), sag: num(p.sag ?? 0.05, sc), r: num(p.radius ?? 0.015, sc), sides, sway: num(p.sway ?? 0.25, sc) });
          ropeTris += ROPE_N * sides * 2; continue;
        }
        let b = node.part; if (host) { b = node.hostParts[pid] ??= { part: new Part(), material: slot }; b = b.part; b.M = node.part.M; b.stack = []; }
        const labs = p.materials ? Object.fromEntries(Object.entries(p.materials).map(([k, m]) => [k, labelOf(cx.slot(m))])) : null;
        b.push(M); solid(b, p.of ? { ...p, sources: (parts.find((q) => q.id === p.of) ?? {}).sources ?? [] } : p, sc, label, lod, labs); b.pop();
      }
    }
  };
  walk(graph.parts, root, s0, top);
  const labels = Object.fromEntries(slots.map((m, i) => [LABELS[i % LABELS.length], m]));
  let tris = ropeTris; const fin = (nd) => { nd.mesh = nd.part.pos.length ? nd.part.finish() : null; tris += nd.mesh?.tris ?? 0; nd.inst = nd.part.inst ?? []; for (const t of nd.inst) tris += tipTris(t, { tol: t.tol }); nd.hosts = {}; for (const [id, h] of Object.entries(nd.hostParts)) { nd.hosts[id] = { mesh: h.part.finish(), material: h.material }; tris += nd.hosts[id].mesh.tris; } delete nd.part; delete nd.hostParts; nd.children.forEach(fin); };
  fin(root);
  if (deformOn(P)) {   /* the shared deformers (deform.js): every node's meshes in the root's frame, the lift scaled by the reach of the whole */
    const all = [], gather = (nd, W) => { const Wn = nd === root ? IDENT : mulM(W, nd.M); for (const m of [nd.mesh, ...Object.values(nd.hosts).map((h) => h.mesh)]) if (m) all.push([m, Wn]); nd.children.forEach((c) => gather(c, Wn)); };
    gather(root, IDENT); let S = 0;
    for (const [m, W] of all) for (let i = 0; i < m.pos.length; i += 3) { const x = m.pos[i], y = m.pos[i + 1], z = m.pos[i + 2]; S = Math.max(S, Math.hypot(W[0] * x + W[1] * y + W[2] * z + W[3], W[4] * x + W[5] * y + W[6] * z + W[7], W[8] * x + W[9] * y + W[10] * z + W[11])); }
    for (const [m, W] of all) deformMesh(m, P, { S, M: W === IDENT ? null : W, nStride: 4, nScale: 127 });
  }
  return { root, labels, knobs: P, scope: s0, tris, materials: mats, uses: [...uses] };
}

/** a climber part as data: its anchor (the frame's foot, or its top when hung), the wall frame relative to it, its knobs, its seed and its share of the growth */
function climberOf(p, s, Mn, cx, i, P) {
  const dir = (v) => [Mn[0] * v[0] + Mn[1] * v[1] + Mn[2] * v[2], Mn[4] * v[0] + Mn[5] * v[1] + Mn[6] * v[2], Mn[8] * v[0] + Mn[9] * v[1] + Mn[10] * v[2]], k = len3(dir([1, 0, 0])) || 1;
  const right = unit3(dir([1, 0, 0])), up = unit3(dir([0, 1, 0])), normal = unit3(dir([0, 0, 1])), w = Math.max(0.2, num(p.w ?? 2, s) * k), h = Math.max(0.2, num(p.h ?? 2, s) * k);
  const spec = {}; for (const [key, v] of Object.entries(p.spec ?? {})) spec[key] = Array.isArray(v) ? v.map((x) => num(x, s)) : num(v, s);
  const id = cx.pre + p.id + (p.array ? '-' + i : ''); let hs = 2166136261; for (const ch of id) hs = Math.imul(hs ^ ch.charCodeAt(0), 16777619);
  const pal = typeof p.palette === 'string' && cx.K[p.palette] !== undefined ? cx.P[p.palette] : p.palette ?? 'magenta';
  return { id, species: p.species ?? 'bougainvillea', seed: ((((cx.P.seed ?? P.seed ?? 1) | 0) * 7919) ^ (hs >>> 8)) & 0x7fffffff, anchor: [Mn[3], Mn[7], Mn[11]], frame: { origin: right.map((v) => -v * w / 2), right, up, normal, w, h },
    spec, palette: pal, minor: num(p.minor ?? 0, s), pick: num(p.pick ?? i, s), delay: Math.max(0, Math.min(0.95, num(p.delay ?? 0, s))), span: Math.max(0.05, num(p.span ?? 0.6, s)) };
}

/** a Part mesh split by label into BufferGeometries: { slot: geometry } */
function toGeometries(THREE, mesh, labels) {
  const { pos, nrm, info, idx, uv } = mesh, by = new Map(), out = {};
  for (let t = 0; t < idx.length; t += 3) { const l = info[4 * idx[t]]; let a = by.get(l); if (!a) by.set(l, (a = [])); a.push(idx[t], idx[t + 1], idx[t + 2]); }
  for (const [l, tri] of by) {
    const map = new Map(), Pp = [], Nn = [], Uu = [], Sh = [], I = new Uint32Array(tri.length);
    for (let i = 0; i < tri.length; i++) { const v = tri[i]; let m = map.get(v); if (m === undefined) { m = map.size; map.set(v, m); Pp.push(pos[3 * v], pos[3 * v + 1], pos[3 * v + 2]); Nn.push(nrm[4 * v] / 127, nrm[4 * v + 1] / 127, nrm[4 * v + 2] / 127); Uu.push(uv ? uv[2 * v] / 65535 : 0, uv ? uv[2 * v + 1] / 65535 : 0); Sh.push(info[4 * v + 1] / 255); } I[i] = m; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(Pp), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(Nn), 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere();
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(Uu), 2)); g.setAttribute('shade', new THREE.BufferAttribute(new Float32Array(Sh), 1));   // the organic ops' along and exposure (skin.js); other materials ignore them
    out[labels[l] ?? 'default'] = g;
  }
  return out;
}
const toMatrix4 = (THREE, M) => new THREE.Matrix4().set(M[0], M[1], M[2], M[3], M[4], M[5], M[6], M[7], M[8], M[9], M[10], M[11], 0, 0, 0, 1);

/*
 * a slot's `swatch` (a colour, or a colour knob's name): the Library material by role, its base colour moved so the stack's typical colour (swatch) is this one; every layer, bump and
 * grain stays. One shader per role and swatch: the material cache key carries it. -> roleMaterial's options
 */
function shiftOf(role, want, P = {}) {
  const w = typeof want === 'string' && P[want] !== undefined ? P[want] : want; if (typeof w !== 'string' || !/^#[0-9a-f]{6}$/i.test(w)) return {};
  const sw = roleSwatch(role); if (!sw) return {};
  const hx = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255), to = (c) => '#' + c.map((x) => Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, '0')).join(''), t = hx(w);
  return { key: 'swatch' + w, reshape: (st) => { const b = hx(/^#[0-9a-f]{6}$/i.test(st.base?.color ?? '') ? st.base.color : '#808080'); return { ...st, base: { ...st.base, color: to(b.map((x, k) => x * t[k] / Math.max(0.02, sw[k]))) } }; } };
}
/*
 * A component as a three.js Group (browser, WebGPU). o: { lib (createMaterialLibrary: one shader per material class), lod 0..2, recipes (RECIPES, for dress guests), dress: (env, host, guest, rule) => Dressed,
 * built, castShadow, receiveShadow, grown (default true: dressed strands start grown; false waits for c.grow(true)) }. Dressed strands are drawn in world space: their layer cancels the group's own transform each frame, so the component can be moved, turned and scaled like any object.
 */
export function createComponent(env, graph, params = {}, o = {}) {
  const { THREE } = env, t0 = performance.now(), B = o.built ?? buildComponent(graph, params, o), group = new THREE.Group(), world = new THREE.Group(), lib = o.lib, mats = B.materials, P = B.knobs, PS = { ...B.scope, ...P };   // PS: a shader slot may name a derived value too ('glowEm'):
  group.name = 'component-' + (graph.id ?? 'x'); world.name = 'component-dress'; world.matrixAutoUpdate = false; group.add(world);
  const spins = [], hostMesh = {}, disposers = [], dressed = [], ropes = [], climbs = [], tipsWait = [];
  const dialsOf = (slot) => { const m = mats[slot] ?? {}, d = { ...(m.dials ?? {}) }; for (const [k, v] of Object.entries(d)) if (typeof v === 'string' && P[v] !== undefined) d[k] = P[v]; return { preset: m.preset ?? 'white-plaster', dials: d }; };
  const seed = (P.seed ?? o.seed ?? 1) | 0, jit = (slot, k) => { let h = 2166136261 ^ seed; for (const ch of slot + ':' + k) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); h = Math.imul(h ^ (h >>> 15), 2246822507); return ((h ^ (h >>> 13)) >>> 0) / 4294967296 - 0.5; };
  const wearOf = (slot) => { const m = mats[slot] ?? {}, k = m.wear ?? 1, v = m.wearVary ?? 0.08; return [Math.max(-1, Math.min(1, ((+P.age || 0) + jit(slot, 'age') * 2 * v) * k)), Math.max(-1, Math.min(1, (+P.care || 0) + jit(slot, 'care') * v))]; };
  // a slot whose Library id answers for a role gets the Library's material by role, one shader per role, each component its own variation from where it stands; a painted slot keeps its colour as the tint. Other slots keep the materials preset (lib.apply).
  const roleOf = (slot) => { const m = mats[slot] ?? {}; return m.role ?? (m.library ? roleOfId(m.library) : null); };
  // a slot may name a kit shader instead ({ shader: 'masonry', part }: the masonry wall system, kit/masonry.js), drawn with the component's knobs
  const meshOf = (geo, slot) => { const sh = env.TSL ? SHADERS[mats[slot]?.shader] : null, role = env.TSL && !sh ? roleOf(slot) : null, own = sh ? sh(env, PS, mats[slot], geo) : role ? roleMaterial(env, role, role.startsWith('paint:') ? { tint: dialsOf(slot).dials.color ?? null } : shiftOf(role, mats[slot]?.swatch, P)) : null;
    const m = new THREE.Mesh(geo, own ?? new THREE.MeshStandardMaterial({ color: '#c8c4bc', roughness: 0.85 })); if (own) m.userData.libraryRole = role; m.name = slot; m.userData.role = slot; m.castShadow = o.castShadow !== false; m.receiveShadow = o.receiveShadow !== false; const sp = dialsOf(slot); if (lib && !own) lib.apply(m, sp.preset, sp.dials, null, { wear: wearOf(slot) }); disposers.push(geo); return m; };
  const make = (nd, parent) => {
    const g = new THREE.Group(); g.name = nd.id; toMatrix4(THREE, nd.M).decompose(g.position, g.quaternion, g.scale); parent.add(g);
    let inner = g; if (nd.motion) { inner = new THREE.Group(); inner.name = nd.id + '-spin'; g.add(inner); spins.push({ g: inner, ...nd.motion, w: 0, a: 0 }); }
    if (nd.mesh) for (const [slot, geo] of Object.entries(toGeometries(THREE, nd.mesh, B.labels))) inner.add(meshOf(geo, slot));
    if (env.TSL) for (const t of nd.inst ?? []) tipsWait.push(tipsModule().then((M) => { const r = M.tipMeshes(env, t, { tol: t.tol, colours: t.tips, cottonLobes: t.tips?.cottonLobes, castShadow: o.castShadow }); inner.add(r.group); return r; }));
    for (const [id, h] of Object.entries(nd.hosts)) { const geos = toGeometries(THREE, h.mesh, B.labels), geo = Object.values(geos)[0]; if (!geo) continue; const m = meshOf(geo, h.material); m.name = id; inner.add(m); hostMesh[id] = m; }
    nd.children.forEach((c) => make(c, inner));
    for (const d of nd.dress) dressed.push({ d });
    for (const r of nd.ropes) ropes.push({ ...r, g: inner });
    for (const c of nd.climbers) climbs.push({ c, g: inner });
  };
  make(B.root, group);
  group.updateMatrixWorld(true);
  // live rigging: one dynamic tube mesh per material slot; each frame the ends are read from their groups and the sag hangs down in the component's frame
  const rigs = [], bySlot = new Map(); for (const r of ropes) { if (!bySlot.has(r.slot)) bySlot.set(r.slot, []); bySlot.get(r.slot).push(r); }
  for (const [slot, list] of bySlot) {
    const sd = list[0].sides, vpr = (ROPE_N + 1) * sd, pos = new Float32Array(list.length * vpr * 3), nrm = new Float32Array(pos.length), idx = [];
    list.forEach((r, k) => { r.ph = jit(r.id, 'sway') * 12; for (let i = 0; i < ROPE_N; i++) for (let j = 0; j < sd; j++) { const a = k * vpr + i * sd + j, b2 = k * vpr + i * sd + (j + 1) % sd; idx.push(a, b2, a + sd, b2, b2 + sd, a + sd); } });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3).setUsage(THREE.DynamicDrawUsage)); geo.setIndex(idx);
    const m = meshOf(geo, slot); m.name = 'rigging-' + slot; m.frustumCulled = false; group.add(m); rigs.push({ geo, pos, nrm, list, sd });
  }
  const rv = { A: new THREE.Vector3(), C: new THREE.Vector3(), inv: new THREE.Matrix4() };
  const rig = (now) => {
    if (!rigs.length) return; group.updateMatrixWorld(true); rv.inv.copy(group.matrixWorld).invert(); const wind = env.wind?.U?.ws?.value ?? 0.5, pts = [];
    for (const R of rigs) {
      R.list.forEach((r, k) => {
        rv.A.set(r.a[0], r.a[1], r.a[2]).applyMatrix4(r.g.matrixWorld).applyMatrix4(rv.inv); rv.C.set(r.c[0], r.c[1], r.c[2]).applyMatrix4(r.g.matrixWorld).applyMatrix4(rv.inv);
        const d = [rv.C.x - rv.A.x, rv.C.y - rv.A.y, rv.C.z - rv.A.z], dl = Math.hypot(d[0], d[1], d[2]) || 1, sx = [-d[2] / dl, 0, d[0] / dl], sl = Math.hypot(sx[0], sx[2]) || 1, sw = r.sag * r.sway * (0.3 + wind) * Math.sin(now * 1.1 + r.ph);
        pts.length = 0; for (let i = 0; i <= ROPE_N; i++) { const t = i / ROPE_N, bell = 4 * t * (1 - t); pts.push([rv.A.x + d[0] * t + sx[0] / sl * sw * bell, rv.A.y + d[1] * t - r.sag * bell, rv.A.z + d[2] * t + sx[2] / sl * sw * bell]); }
        for (let i = 0; i <= ROPE_N; i++) {
          const p = pts[i], q0 = pts[Math.max(0, i - 1)], q1 = pts[Math.min(ROPE_N, i + 1)], T = unit3(sub3(q1, q0)), ref = Math.abs(T[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], U = unit3(cross3(T, ref)), V = cross3(T, U);
          for (let j = 0; j < R.sd; j++) { const an = TAU * j / R.sd, cs = Math.cos(an), sn = Math.sin(an), n = [U[0] * cs + V[0] * sn, U[1] * cs + V[1] * sn, U[2] * cs + V[2] * sn], o3 = ((k * (ROPE_N + 1) + i) * R.sd + j) * 3;
            R.nrm[o3] = n[0]; R.nrm[o3 + 1] = n[1]; R.nrm[o3 + 2] = n[2]; R.pos[o3] = p[0] + n[0] * r.r; R.pos[o3 + 1] = p[1] + n[1] * r.r; R.pos[o3 + 2] = p[2] + n[2] * r.r; }
        }
      });
      R.geo.attributes.position.needsUpdate = true; R.geo.attributes.normal.needsUpdate = true;
    }
  };
  rig(0);
  const dressFn = o.dress ?? env.dress, recipes = o.recipes ?? env.recipes;
  for (const x of dressed) {
    const host = hostMesh[x.d.host], R = recipes?.[x.d.recipe]; if (!host || !R || !dressFn) { console.warn('component: cannot dress', x.d.id, !host ? 'no host' : !R ? 'no recipe ' + x.d.recipe : 'no dress()'); continue; }
    try { x.f = dressFn({ ...env, recipes }, host, { recipe: R, preset: x.d.preset, params: x.d.params, seed: x.d.seed, variants: 3 }, { seed: x.d.seed, ...x.d.rule }); world.add(x.f.group); if (o.grown !== false) x.f.pool?.grow?.(1, 1e-3, -1e9); }   // grown from the start at any clock (a pool starts ungrown: hair, thatch and moss faded out as soon as update() was given a page clock); c.grow(on) still grows it in
    catch (e) { console.warn('component: dress failed', x.d.id, e?.message ?? e); }
  }
  const box = new THREE.Box3(); for (const c of group.children) if (c !== world) box.expandByObject(c, true);      // the rigging is in it: rig(0) placed it first
  // climbers: botany instances in their frames (their bounds from the frames, not the instanced geometry), each grown by its own share of the stage
  const bot = o.botany ?? env.botany, V3 = new THREE.Vector3();
  for (const x of climbs) {
    const { c } = x, F = c.frame, [b1, b2] = bractsOf(c.palette, c.pick, c.seed, o.palette ?? env.palette ?? null);
    for (const [u, v, z] of [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0.5, 0.6, 0.45]]) { for (let a = 0; a < 3; a++) V3.setComponent(a, c.anchor[a] + F.origin[a] + F.right[a] * F.w * u + F.up[a] * F.h * v + F.normal[a] * z); box.expandByPoint(V3.applyMatrix4(x.g.matrixWorld)); }
    // lod 1 (mid) leaves the minor layers out; lod 2 (far) draws the leaf and bract cards only, no stems
    if (!bot?.flowers?.climber || ((o.lod ?? 0) >= 1 && c.minor)) continue;
    x.it = bot.flowers.climber(c.species, F, { seed: c.seed, spec: { ...c.spec, bract: b1, bract2: b2 } }); x.g.add(x.it.group);
    const tier = (o.lod ?? 0) >= 2 ? 'cards' : 'full'; if (tier === 'cards') for (const m of x.it.meshes) if (m.name === 'flowers-bark') m.visible = false;
  }
  if (climbs.length && !bot?.flowers?.climber) console.warn('component: climbers need env.botany (createBotany)');
  let stageT = Math.max(0, Math.min(1, +(P.stage ?? 1))), stageS = stageT;
  const showStage = (k) => { for (const x of climbs) if (x.it) { const t = Math.max(0, Math.min(1, (k - x.c.delay) / x.c.span)), e = t * t * (3 - 2 * t); x.it.setPlace({ x: x.c.anchor[0], y: x.c.anchor[1], z: x.c.anchor[2], scale: 0.04 + 0.96 * e, fade: e > 0.002 ? 1 : 0 }); } };
  showStage(stageS);
  const size = box.isEmpty() ? [1, 1, 1] : [box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z];
  const AX = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) }, inv = new THREE.Matrix4();
  let last = null;
  const api = { id: graph.id, graph, knobs: P, group, world, ropes, climbers: climbs, size, tipsReady: Promise.all(tipsWait), box: [box.min.toArray(), box.max.toArray()], tris: B.tris, ms: +(performance.now() - t0).toFixed(1), hosts: hostMesh, spins,
    get dressed() { return dressed.filter((x) => x.f).map((x) => x.f); },
    update(camera, now) {
      const dt = last == null ? 0 : Math.min(Math.max(now - last, 0), 0.1); last = now;
      const wind = env.wind?.U?.ws?.value ?? 0.5;
      for (const s of spins) { const target = s.spin * (0.25 + wind), k = 1 - Math.exp(-dt / Math.max(0.05, s.ease)); s.w += (target - s.w) * k; s.a += s.w * dt; s.g.quaternion.setFromAxisAngle(AX[s.axis] ?? AX.z, s.a); }
      rig(now);
      // a CPU attribute store (or any reader with attr(name, index)) drives the stage
      const sa = climbs.length && typeof o.attrs?.attr === 'function' ? o.attrs.attr('stage', o.index ?? 0) : null; if (typeof sa === 'number') stageT = Math.max(0, Math.min(1, sa));
      if (climbs.length && Math.abs(stageS - stageT) > 1e-4) { stageS += (stageT - stageS) * (1 - Math.exp(-dt / 0.9)); if (Math.abs(stageS - stageT) < 2e-3) stageS = stageT; showStage(stageS); }
      if (dressed.length) { group.updateMatrixWorld(true); inv.copy(group.matrixWorld).invert(); world.matrix.copy(inv); world.matrixWorldNeedsUpdate = true; for (const x of dressed) x.f?.update(camera, now); }
    },
    step(dt) { for (const x of dressed) x.f?.step(dt); },
    grow(on, dur = 1.6, now) { for (const x of dressed) x.f?.grow?.(on, dur, now); if (climbs.length) { stageS = on ? 0 : stageS; stageT = on ? 1 : 0; showStage(stageS); } },
    /** the growth attribute `stage` (0 a seed .. 1 grown): each climber grows in by its own share, damped (about a second) unless `now` is true */
    setStage(k, now = false) { stageT = Math.max(0, Math.min(1, +k || 0)); if (now) { stageS = stageT; showStage(stageS); } },
    get stage() { return stageS; },
    /** on any surface: { point, normal, up } (a role's face, an attribute's sample, climb.js frameSurface(wallFrame)) in the parent's space */
    placeOn(sf) { const M = surfaceFrame(sf.point, sf.normal, sf.up ?? [0, 1, 0]); toMatrix4(THREE, M).decompose(group.position, group.quaternion, group.scale); return api; },
    /** turn every spinning group to an angle (stills, tests) */
    setSpin(a) { for (const s of spins) { s.a = a; s.w = 0; s.g.quaternion.setFromAxisAngle(AX[s.axis] ?? AX.z, a); } },
    dispose() { for (const x of dressed) x.f?.dispose?.(); for (const x of climbs) x.it?.dispose?.(); for (const g of disposers) g.dispose(); group.removeFromParent(); },
  };
  group.userData.component = api;
  return api;
}

/** the part components a graph uses (op 'use'), each fetched once, recursively: { id: graph }, for o.refs. get(id, version) returns a graph or a promise of one (the Library in Node, presets/components.json in the app) */
export async function loadRefs(graph, get, refs = {}, depth = 0) {
  const want = new Map(); const scan = (ps) => { for (const p of ps ?? []) { if (p.op === 'use' && p.component) want.set(p.component, p.version); if (p.parts) scan(p.parts); } }; scan(graph?.parts);
  for (const [id, v] of want) { if (refs[id] || depth > 6) continue; const g = await get(id, v); if (g?.format !== FORMAT) throw new Error('component: no part component ' + id); refs[id] = g; await loadRefs(g, get, refs, depth + 1); }
  return refs;
}
/** every component id a graph uses, nested ones too (the co-use log, the used-by index) */
export function usesOf(graph, refs = {}) {
  const out = new Set(); const scan = (ps, d) => { for (const p of ps ?? []) { if (p.op === 'use' && p.component && !out.has(p.component)) { out.add(p.component); if (d < 6) scan(refs[p.component]?.parts, d + 1); } if (p.parts) scan(p.parts, d); } }; scan(graph?.parts, 0);
  return [...out];
}

/** a component as a recipe-preset record (web/presets/components.json, the Library): the graph rides in the preset */
export function presetOf(graph, params = {}, extra = {}) {
  const P = validate(graph, params);
  return { format: 'recipe-preset/1', id: 'preset-component-' + graph.id, name: graph.name, recipe: 'component-' + graph.id, seed: P.seed ?? 1, params: P, graph, palette: [], tags: graph.tags ?? [],
    description: graph.description ?? '', proxy: graph.proxy ?? null, kind: graph.kind ?? 'structure', recipeName: 'Components', group: 'Components', searchText: [graph.name, ...(graph.tags ?? []), graph.description].join(' ').toLowerCase(), ...extra };
}
