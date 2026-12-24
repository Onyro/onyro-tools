// THE WEATHERED WOOD FAMILY. One material, five variations: an oak gatepost, fence rails, gate boards, a telegraph pole and a fence pole. oak goes grey and silvered where sun and rain reach it, stays warm brown underneath where it is worn, checks open along the grain from the heart, the end grain on top shows its rings and drinks the rain, lichen and moss keep to the shaded (north) side low down, and the foot is dark and damp where it meets the ground. woodMaterial(env, o) a MeshStandardNodeMaterial: env { THREE, TSL }; o: { id (a WOOD id, default 'oak-gatepost'), any WOOD_SCHEMA knob, sun (THREE.Vector3 toward the sun, world: the north side is the side away from it), top (m: the piece's top above the ground), lift (m: the mesh's local origin above the ground), ground (m: the ground's world height; given, the height above it is read in world space, so one material serves boards at any height), seed } Each connected piece of the mesh is read in its own frame: the grain along its long axis (the variation's axis for a stubby piece), the heart (pith) at `pith` (m, across the grain) from its centre line, its own seed; a Part's many posts and rails in one mesh each keep theirs. material.userData.wood = { id, uniforms, set(knobs) }: change any knob live, one shader for the whole family. woodFrames(geo, hint) the piece frames as attributes (woodAxis, woodPith); woodMaterial adds them itself WOOD the variations by id: { label, knobs, note }; WOOD_IDS; WOOD_SCHEMA the knobs (fit contract: ranges and defaults) fitWood(ref) knob values from a photo (sdk/src/recipes/fit.js FITS 'weathered-wood'): ref = { post: cropStats of a tight crop of the wood, light, words } WOOD_REGISTRY what a recipe names in its `uses`: its checks are the gaps, its tops the ledges.
import { decalsOf } from '../detail/decals.js';
import { bumpKit } from './bump.js';
import { rgbOf, hexOf, lumaOf, satOf, hueOf, toAlbedo, clampKnobs } from '../recipes/fit-stats.js';

const num = (d, min, max, desc) => ({ type: 'number', default: d, min, max, desc });
const col = (d, desc) => ({ type: 'color', default: d, desc });
export const WOOD_SCHEMA = {
  grey: col('#8b8a85', 'the silvered surface (albedo)'),
  brown: col('#7a6046', 'the warm wood under the grey (albedo)'),
  silver: num(0.65, 0, 1, 'how far sun and rain have silvered it'),
  warm: num(0.4, 0, 1, 'the warm brown showing through where the grey is worn'),
  checks: num(0.6, 0, 1, 'checking cracks along the grain'),
  checkWidth: num(1, 0.3, 2.5, 'how wide the checks open'),
  rings: num(0.5, 0, 1, 'the growth rings standing proud (the soft wood between them eroded)'),
  streaks: num(0.5, 0, 1, 'dark water streaks running with the grain'),
  knots: num(0.3, 0, 1, 'knots and old bolt holes'),
  lichen: num(0.5, 0, 1.5, 'lichen on the faces, more on the shaded side'),
  moss: num(0.4, 0, 1, 'moss and green algae low on the shaded side and on the tops'),
  damp: num(0.5, 0, 1, 'the dark damp at the foot'),
  creosote: num(0, 0, 1, 'creosote (a telegraph pole): near black-brown, greying from the top'),
  ringsPerCm: num(2.5, 0.5, 6, 'growth rings per centimetre'),
  pith: num(0.02, 0, 0.6, 'the heart\'s distance from the piece\'s axis (m): 0 boxed heart, far for a board'),
  stain: num(0.5, 0, 1, 'big dark water stains, the biggest a forearm long under a knot hole'),
  yellow: num(0.35, 0, 1, 'yellow lichen rosettes (Candelariella, Xanthoria) in patches, more on the lit side and the top'),
};
export const WOOD_DEFAULTS = Object.fromEntries(Object.entries(WOOD_SCHEMA).map(([k, d]) => [k, d.default]));

/* the variations: the same material, other knobs. axis: the grain's direction in the mesh's frame; round: a pole (no sawn faces) */
export const WOOD = {
  'oak-gatepost': { label: 'Oak gatepost', axis: 'y', note: 'a sawn oak post decades in the field: silver grey over golden brown, deep checks from the heart, a knot hole with its stain, yellow lichen, a mossy top, a dark wet foot',
    grey: '#726d65', brown: '#725c3b', knobs: { silver: 0.62, warm: 0.45, checks: 0.8, checkWidth: 1.3, rings: 0.45, streaks: 0.7, knots: 0.45, lichen: 0.6, moss: 0.45, damp: 0.65, ringsPerCm: 2.2, pith: 0.015, stain: 0.75, yellow: 0.5 } },
  'fence-rail': { label: 'Fence rail', axis: 'x', note: 'a sawn rail: long fine checks, green algae on the top face, little damp (it never meets the ground)',
    knobs: { silver: 0.7, warm: 0.3, checks: 0.5, checkWidth: 0.8, rings: 0.6, streaks: 0.25, knots: 0.3, lichen: 0.5, moss: 0.55, damp: 0.1, ringsPerCm: 3, pith: 0.12, stain: 0.35, yellow: 0.4 } },
  'gate-board': { label: 'Gate boards', axis: 'x', note: 'thin planed boards of a field gate: an even silver, the rings in long cathedral arches, few checks, a little lichen',
    knobs: { silver: 0.82, warm: 0.25, checks: 0.35, checkWidth: 0.6, rings: 0.75, streaks: 0.35, knots: 0.35, lichen: 0.35, moss: 0.2, damp: 0.15, ringsPerCm: 3.5, pith: 0.2, stain: 0.3, yellow: 0.3 } },
  'telegraph-pole': { label: 'Telegraph pole', axis: 'y', round: true, note: 'a creosoted pine pole: near black-brown at the foot, greying up the pole, long wide checks',
    grey: '#7f7b74', brown: '#4a3626', knobs: { silver: 0.4, warm: 0.2, checks: 0.85, checkWidth: 1.7, rings: 0.2, streaks: 0.45, knots: 0.15, lichen: 0.25, moss: 0.15, damp: 0.7, creosote: 0.75, ringsPerCm: 1.2, pith: 0, stain: 0.3, yellow: 0.1 } },
  'fence-pole': { label: 'Fence pole', axis: 'y', round: true, note: 'a peeled round stake: pale silver, fine checks, an end grain cut flat on top, lichen and moss low',
    grey: '#9a968e', brown: '#8d6c48', knobs: { silver: 0.75, warm: 0.4, checks: 0.6, checkWidth: 0.9, rings: 0.3, streaks: 0.35, knots: 0.25, lichen: 0.6, moss: 0.4, damp: 0.6, ringsPerCm: 1.6, pith: 0, stain: 0.4, yellow: 0.45 } },
};
export const WOOD_IDS = Object.keys(WOOD);
export const WOOD_REGISTRY = Object.fromEntries(WOOD_IDS.map((id) => ['wood:' + id, { label: WOOD[id].label, make: (env, o) => woodMaterial(env, { ...o, id }), note: WOOD[id].note }]));
export const meta = { id: 'weathered-wood', label: 'Weathered wood', uses: ['detail:decals'], schema: WOOD_SCHEMA, variations: WOOD_IDS };

const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const linHex = (h) => rgbOf(h).map(lin);
const AXES = { x: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], y: [[0, 1, 0], [1, 0, 0], [0, 0, 1]], z: [[0, 0, 1], [1, 0, 0], [0, 1, 0]] };

/** the knobs of a variation with the caller's over them, inside the schema */
export function woodKnobs(id, over = {}) {
  const W = WOOD[id] ?? WOOD['oak-gatepost'];
  return { ...WOOD_DEFAULTS, grey: W.grey ?? WOOD_DEFAULTS.grey, brown: W.brown ?? WOOD_DEFAULTS.brown, ...W.knobs, ...clampKnobs(WOOD_SCHEMA, over) };
}

/*
 * a Part merges a gateway's two posts, or a fence's posts and rails, into one mesh, so a frame read from the mesh's origin gave only a piece at the
 * origin its heart, and every piece the same seed). Each connected piece of the geometry (vertices welded by position, joined by its triangles) gets its own grain axis (the long axis of its points;
 * the hint for a stubby piece), its heart line (its points' centre) and its own seed, as two vertex attributes: woodAxis (xyz the grain, pointing up or along +x, w the piece's seed 0..1) and
 * woodPith (xyz a point on the heart line, w the half-length along the grain, m). woodMaterial adds them by itself the first time it draws a geometry; a builder may call this itself. Returns the geometry.
 */
export function woodFrames(geometry, hint = 'y', BufferAttribute = null) {
  const pos = geometry?.attributes?.position, BA = BufferAttribute ?? (pos?.isInterleavedBufferAttribute ? null : pos?.constructor); if (!pos || !BA) return geometry;
  if (geometry.attributes.woodAxis?.count === pos.count && geometry.userData?.woodFramesOf === pos.version) return geometry;
  const n = pos.count, weld = new Int32Array(n), key = new Map(), up = new Int32Array(n);
  for (let i = 0; i < n; i++) { const k = Math.round(pos.getX(i) * 2e3) + ',' + Math.round(pos.getY(i) * 2e3) + ',' + Math.round(pos.getZ(i) * 2e3), j = key.get(k); if (j === undefined) { key.set(k, i); weld[i] = i; } else weld[i] = j; up[i] = weld[i]; }
  const root = (i) => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; }, join = (a, b) => { const ra = root(weld[a]), rb = root(weld[b]); if (ra !== rb) up[ra] = rb; };
  const ix = geometry.index, tri = ix ? ix.count / 3 : n / 3, at = ix ? (t) => ix.getX(t) : (t) => t;
  for (let t = 0; t < tri; t++) { const a = at(3 * t), b = at(3 * t + 1), c = at(3 * t + 2); join(a, b); join(b, c); }
  // per piece: the welded points' mean and covariance, the long axis by power iteration from the hint, the half-length along it
  const S = new Map();
  for (let i = 0; i < n; i++) { if (weld[i] !== i) continue; const r = root(i), x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); let s = S.get(r); if (!s) S.set(r, s = new Float64Array(10));
    s[0]++; s[1] += x; s[2] += y; s[3] += z; s[4] += x * x; s[5] += x * y; s[6] += x * z; s[7] += y * y; s[8] += y * z; s[9] += z * z; }
  const H = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[hint] ?? [0, 1, 0], F = new Map();
  for (const [r, s] of S) {
    const k = s[0], m = [s[1] / k, s[2] / k, s[3] / k], C = [s[4] / k - m[0] * m[0], s[5] / k - m[0] * m[1], s[6] / k - m[0] * m[2], s[7] / k - m[1] * m[1], s[8] / k - m[1] * m[2], s[9] / k - m[2] * m[2]];
    const mul = (v) => [C[0] * v[0] + C[1] * v[1] + C[2] * v[2], C[1] * v[0] + C[3] * v[1] + C[4] * v[2], C[2] * v[0] + C[4] * v[1] + C[5] * v[2]];
    let v = [H[0] + 0.01, H[1] + 0.02, H[2] + 0.03]; for (let it = 0; it < 32; it++) { const w = mul(v), l = Math.hypot(...w) || 1; v = w.map((q) => q / l); }
    const l1 = v[0] * mul(v)[0] + v[1] * mul(v)[1] + v[2] * mul(v)[2], tr = C[0] + C[3] + C[5];
    if (!(l1 > 1.25 * (tr - l1)) || !Number.isFinite(l1)) v = H.slice();
    if (Math.abs(v[1]) > 0.5 ? v[1] < 0 : (Math.abs(v[0]) > 1e-3 ? v[0] < 0 : v[2] < 0)) v = v.map((q) => -q);
    const seed = ((Math.sin(m[0] * 12.9898 + m[1] * 78.233 + m[2] * 37.719) * 43758.5453) % 1 + 1) % 1;
    F.set(r, { v, m, seed, half: 0 });
  }
  for (let i = 0; i < n; i++) { const f = F.get(root(weld[i])), d = (pos.getX(i) - f.m[0]) * f.v[0] + (pos.getY(i) - f.m[1]) * f.v[1] + (pos.getZ(i) - f.m[2]) * f.v[2]; if (Math.abs(d) > f.half) f.half = Math.abs(d); }
  const ax = new Float32Array(n * 4), pi = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const f = F.get(root(weld[i])); ax.set([f.v[0], f.v[1], f.v[2], f.seed], 4 * i); pi.set([f.m[0], f.m[1], f.m[2], f.half], 4 * i); }
  geometry.setAttribute('woodAxis', new BA(ax, 4)); geometry.setAttribute('woodPith', new BA(pi, 4));
  geometry.userData.woodFramesOf = pos.version; geometry.userData.woodPieces = F.size;
  return geometry;
}

/*
 * One piece-frame attribute as a node. Not a setup hook on the material: three shares a build between render objects whose geometries had the same attributes when they were keyed,
 * so attributes added during a build left a later geometry without them. This node adds the frames to each object's geometry before it draws
 * (updateBefore, per object: once, then a cheap check), the changed attributes re-key that object, and its next build reads them; until then it reads zero.
 */
const FRAME_NODES = new WeakMap();
function woodFrameNode(THREE, TSL, name, hint) {
  let C = FRAME_NODES.get(THREE.Node);
  if (!C) {
    C = class WoodFrameNode extends THREE.Node {
      constructor(n, h) { super('vec4'); this.attrName = n; this.hint = h; this.updateBeforeType = 'object'; }
      getHash() { return 'wood-frame-' + this.attrName; }
      updateBefore(frame) { const g = frame?.object?.geometry; if (g?.attributes?.position && !g.attributes.woodAxis) woodFrames(g, this.hint, THREE.BufferAttribute); }
      setup(builder) { return builder.hasGeometryAttribute(this.attrName) ? TSL.attribute(this.attrName, 'vec4') : TSL.vec4(0, 0, 0, 0); }
    };
    FRAME_NODES.set(THREE.Node, C);
  }
  return TSL.nodeObject(new C(name, hint));
}

export function woodMaterial(env, o = {}) {
  const { THREE, TSL } = env, id = WOOD[o.id] ? o.id : 'oak-gatepost', W = WOOD[id], K = woodKnobs(id, o);
  const { float, vec2, vec3, uniform, varying, dot, cross, mix, clamp, smoothstep, step, abs, fract, floor, sin, max, min, length, normalize, atan, pow, dFdx, dFdy, mx_noise_float, mx_worley_noise_float,
    attribute, positionLocal, positionGeometry, positionWorld, positionView, normalGeometry, normalWorldGeometry, normalViewGeometry, modelPosition, instanceIndex } = TSL;
  const hint = o.axis ?? W.axis ?? 'y', [A] = AXES[hint] ?? AXES.y;
  const U = {
    grey: uniform(new THREE.Color(...linHex(K.grey))), brown: uniform(new THREE.Color(...linHex(K.brown))),
    silver: uniform(K.silver), warm: uniform(K.warm), checks: uniform(K.checks), checkWidth: uniform(K.checkWidth), rings: uniform(K.rings), streaks: uniform(K.streaks), knots: uniform(K.knots),
    lichen: uniform(K.lichen), moss: uniform(K.moss), damp: uniform(K.damp), creosote: uniform(K.creosote), ringsPerCm: uniform(K.ringsPerCm), pith: uniform(K.pith), stain: uniform(K.stain), yellow: uniform(K.yellow),
    top: uniform(o.top ?? (W.axis === 'y' ? 1.5 : 1.2)), lift: uniform(o.lift ?? 0), ground: uniform(o.ground ?? 0), useGround: uniform(o.ground != null ? 1 : 0), round: uniform(W.round ? 1 : 0),
    sun: o.sun?.isVector3 ? uniform(o.sun) : uniform(new THREE.Vector3(0.4, 0.6, 0.5).normalize()), seed: uniform(((o.seed ?? 1) * 0.6180339) % 1),
  };
  // ours drive them, so one knob moves both
  const Ud = { age: clamp(U.lichen.mul(0.55).add(0.25), 0, 1), wet: U.damp, care: float(1).sub(U.moss), exposure: float(0.7), seed: vec2(U.seed.mul(37), U.seed.mul(11)) };
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.9, metalness: 0 });
  const h1 = (x) => fract(sin(x.mul(127.1).add(U.seed.mul(311.7))).mul(43758.5453));

  // the piece frame (woodFrames, added to each drawn geometry before its first full frame): the grain axis, the heart line, the half-length and the piece's seed; a geometry without them
  // (its very first frame) falls back to the variation's axis through the mesh's origin (a zero vector plus a hair of the axis)
  const fA = woodFrameNode(THREE, TSL, 'woodAxis', hint), fP = woodFrameNode(THREE, TSL, 'woodPith', hint), ax = normalize(fA.xyz.add(vec3(...A).mul(1e-4))).toVar();
  const refV = mix(vec3(0, 1, 0), vec3(1, 0, 0), step(0.9, abs(ax.y))), Bv = normalize(cross(refV, ax)).toVar(), Cv = cross(ax, Bv).toVar();
  const half = max(fP.w, 0.05).toVar();
  // this piece's own seed: the piece, the instance and the object (two posts never share their checks)
  const q0 = fract(modelPosition.mul(0.1031).add(varying(float(instanceIndex)).mul(0.6180339))).toVar(), sd = fract(q0.x.add(q0.y.mul(1.7)).add(q0.z.mul(2.3)).add(U.seed).add(fA.w.mul(0.737))).mul(97).toVar('woodSeed');
  // the grain frame: g along the grain from the piece's middle, (cx, cy) across it, the heart at `pith` along Bv
  const p = positionGeometry.sub(fP.xyz), g = dot(p, ax).toVar(), cx = dot(p, Bv).add(U.pith).toVar(), cy = dot(p, Cv).toVar();
  const endK = smoothstep(0.42, 0.7, abs(dot(normalGeometry, ax))).toVar();
  const r = length(vec2(cx, cy)).toVar(), ang = atan(cy, cx).toVar();
  const P3 = vec3(cx, cy, g).add(sd), px = max(length(dFdx(positionWorld)), length(dFdy(positionWorld))).toVar();
  const above = mix(positionLocal.y.add(U.lift), positionWorld.y.sub(U.ground), U.useGround).toVar();
  const fade = (s) => smoothstep(s * 0.5, s * 0.15, px);
  // rings: the annual rings where the surface cuts them (arches on a flat-sawn face, rings on the end grain), wobbling as real growth does; every fifth a darker one (a slow year) that still
  // reads from a few metres when the single rings have faded
  const wob = mx_noise_float(vec3(cx.mul(3), cy.mul(3), g.mul(0.35)).add(sd)).mul(0.006).add(mx_noise_float(P3.mul(vec3(14, 14, 1.2))).mul(0.0012));
  const ringC = r.add(wob).mul(U.ringsPerCm).mul(100), ringF = fract(ringC), ringAA = smoothstep(0.35, 0.12, px.mul(U.ringsPerCm).mul(100)).toVar();
  const late = smoothstep(0.62, 0.8, ringF).mul(smoothstep(1, 0.9, ringF)).mul(ringAA).toVar();
  const slowF = fract(ringC.div(5).add(h1(floor(ringC.div(5))).mul(0.3))), slow = smoothstep(0.7, 0.85, slowF).mul(smoothstep(1, 0.92, slowF)).mul(smoothstep(0.3, 0.1, px.mul(U.ringsPerCm).mul(20))).toVar();
  // THE LONG GRAIN: the fibres as streaks that run the whole length of the piece in three widths (a finger, a pencil, a hair); a noise stretched forty to four hundred times along the grain, so a flat face shows long parallel lines and a pole long wavy ones; the grooves are where the streaks cross zero
  const g1 = mx_noise_float(P3.mul(vec3(34, 34, 0.11))).toVar(), g2 = mx_noise_float(P3.mul(vec3(115, 115, 0.3)).add(7.1)).mul(fade(0.008)).toVar(), g3 = mx_noise_float(P3.mul(vec3(400, 400, 0.9)).add(3.3)).mul(fade(0.0025)).toVar();
  const grain = g1.mul(0.55).add(g2.mul(0.35)).add(g3.mul(0.22)).toVar();
  const groove = clamp(smoothstep(0.1, 0.0, abs(g2)).mul(fade(0.006)).add(smoothstep(0.05, 0.0, abs(g1)).mul(0.4)), 0, 1).mul(endK.oneMinus()).toVar();
  // checks: radial splits from the heart that follow the grain, open for most of the length, widest mid-way, closing to a hairline at their ends; on the end grain they are the rays
  const N = float(14), cell = ang.div(Math.PI * 2).mul(N).add(mx_noise_float(vec2(g.mul(0.5), sd)).mul(0.18)), cid = floor(cell), cf = fract(cell).sub(0.5).sub(h1(cid.add(sd)).sub(0.5).mul(0.6));
  const across = abs(cf).mul(r.max(0.02)).mul(Math.PI * 2).div(N), has = smoothstep(U.checks.oneMinus().sub(0.05), U.checks.oneMinus().add(0.05), h1(cid.mul(1.37).add(sd.mul(0.71))));
  const run = mx_noise_float(vec2(g.mul(0.42).add(cid.mul(7.3)), sd.add(cid))), open = smoothstep(-0.3, 0.25, run).mul(has).toVar(), wC = open.mul(open).mul(U.checkWidth).mul(0.0045).add(0.00025);
  const crack = smoothstep(wC, wC.mul(0.3), across).mul(open.min(1)).toVar();
  const lip = smoothstep(wC.mul(3), wC, across).mul(open).mul(float(1).sub(crack)).toVar();
  // knots and old bolt holes: dark ovals stretched along the grain, now and then
  const kc = vec2(ang.mul(r.max(0.05)).mul(6), g.mul(2.2)), kid = floor(kc), kf = fract(kc).sub(0.5), kh = h1(kid.x.add(kid.y.mul(17.1)).add(sd));
  const knotD = length(kf.sub(vec2(h1(kid.x.add(5.1)).sub(0.5).mul(0.4), 0)).mul(vec2(1, 2.4))), knot = smoothstep(0.16, 0.08, knotD).mul(smoothstep(U.knots.oneMinus().mul(0.9).add(0.1), 1, kh)).mul(endK.oneMinus()).toVar();
  // silver and brown: the sun side and the tops silver grey, the shaded side brown; the silver lies on the grain's ridges first and is worn off where hands rub, in patches, and at the checks' lips
  const sunH = normalize(vec2(U.sun.x, U.sun.z).add(vec2(0.0001, 0))), face = dot(normalize(vec2(normalWorldGeometry.x, normalWorldGeometry.z).add(vec2(0.0001, 0))), sunH);
  const sunSide = smoothstep(-0.7, 0.6, face), up = clamp(normalWorldGeometry.y, 0, 1);
  const wear = smoothstep(0.6, 0.9, mx_noise_float(P3.mul(vec3(5, 5, 0.5))).mul(0.5).add(0.5));
  const hands = smoothstep(0.75, 0.95, above).mul(smoothstep(1.35, 1.1, above)).mul(0.5).mul(float(1).sub(U.round));
  const worn = clamp(wear.mul(U.warm).add(lip.mul(0.7)).add(hands.mul(U.warm)), 0, 1).toVar();
  const expo = clamp(sunSide.mul(0.65).add(up.mul(0.5)).add(0.2), 0, 1);
  const silverK = clamp(U.silver.mul(expo).mul(1.3).add(grain.mul(0.4)).sub(worn.mul(0.8)), 0, 1).toVar();
  const tone = float(0.88).add(mx_noise_float(P3.mul(vec3(1.3, 1.3, 0.2))).mul(0.12));
  let c = mix(vec3(U.brown), vec3(U.grey), silverK).mul(tone);
  // creosote: near black-brown, the grey creeping down from the top as the oil weathers out
  const creoK = U.creosote.mul(smoothstep(U.top.mul(0.95), U.top.mul(0.15), above).mul(0.55).add(0.45)).mul(float(1).sub(wear.mul(0.25)));
  c = mix(c, vec3(0.045, 0.032, 0.022).mul(tone), clamp(creoK, 0, 1));
  // the grain in the value: ridges a little paler, grooves a little dark
  c = c.mul(float(1).add(grain.mul(0.14).mul(U.streaks.mul(0.5).add(0.5)).mul(endK.oneMinus()))).mul(float(1).sub(groove.mul(0.22))).mul(float(1).add(late.sub(0.3).mul(0.2).mul(U.rings)));
  const blot = mx_noise_float(P3.mul(vec3(4.5, 4.5, 1.6)).add(31.7)).add(mx_noise_float(P3.mul(vec3(13, 13, 4))).mul(0.4)).toVar();
  c = c.mul(float(1).add(blot.mul(0.16)));
  // water streaks with the grain from the top, darker toward the foot
  const streak = smoothstep(0.5, 0.85, mx_noise_float(P3.mul(vec3(11, 11, 0.32))).mul(0.5).add(0.5)).mul(U.streaks).mul(endK.oneMinus());
  c = c.mul(float(1).sub(streak.mul(0.24)));
  // stains: broad dark water stains a hand to a forearm across, warmer and redder than the wood, their edges a darker tide line
  const stN = mx_noise_float(P3.mul(vec3(3.2, 3.2, 1.1)).add(11.3)).mul(0.5).add(0.5).add(mx_noise_float(P3.mul(vec3(16, 16, 5))).mul(0.08)).toVar();
  const stain = smoothstep(float(0.72).sub(U.stain.mul(0.18)), float(0.8).sub(U.stain.mul(0.18)), stN).mul(endK.oneMinus()).toVar();
  // THE KNOT HOLE AND ITS STAIN: now and then a piece has a knot fallen out (or an old bolt hole) high on one face, and the rain that drains from it has stained the wood dark below it in a teardrop a hand wide and a forearm long; the hole itself black with a raised, paler rim
  const k0 = h1(sd.add(3.7)), hasK = step(k0, U.knots.mul(1.6)).mul(endK.oneMinus()), ang0 = h1(sd.add(9.1)).mul(Math.PI * 2), t0 = h1(sd.add(5.3)).mul(0.4).add(0.2);
  const da = fract(ang.sub(ang0).div(Math.PI * 2).add(0.5)).sub(0.5).mul(Math.PI * 2).mul(r.max(0.03)), dg = g.sub(t0.mul(half)), below = smoothstep(0.02, -0.02, dg).mul(abs(ax.y)).toVar();
  const holeR = k0.mul(0.012).add(0.011), hole = length(vec2(da, dg.mul(0.72))).toVar();
  const holeK = smoothstep(holeR, holeR.mul(0.55), hole).mul(hasK).toVar(), rimK = smoothstep(holeR.mul(2.1), holeR, hole).mul(float(1).sub(holeK)).mul(hasK).toVar();
  const sLen = h1(sd.add(1.9)).mul(0.28).add(0.22), sWid = h1(sd.add(4.4)).mul(0.04).add(0.06).mul(float(1).add(smoothstep(0, sLen, dg.negate()).mul(0.9).mul(below)));
  const tear = length(vec2(da.div(sWid), dg.div(mix(float(0.07), sLen, below)))).add(mx_noise_float(P3.mul(vec3(22, 22, 7))).mul(0.3)).toVar();
  const kStain = smoothstep(1.05, 0.6, tear).mul(hasK).mul(U.stain.mul(0.5).add(0.5)).toVar(), tide = smoothstep(0.7, 0.95, tear).mul(smoothstep(1.2, 0.98, tear)).mul(hasK).mul(U.stain);
  const stainAll = clamp(stain.mul(0.75).add(kStain), 0, 1).toVar();
  c = mix(c, c.mul(vec3(0.42, 0.32, 0.22)), stainAll.mul(0.9)).mul(float(1).sub(tide.mul(0.2)));
  const crustP = smoothstep(0.6, 0.76, mx_noise_float(P3.mul(vec3(8, 8, 2.6)).add(5.7)).mul(0.5).add(0.5).add(mx_noise_float(P3.mul(vec3(40, 40, 14))).mul(0.06))).mul(U.lichen.mul(0.6)).mul(endK.oneMinus()).toVar();
  c = mix(c, vec3(0.42, 0.41, 0.34).mul(tone), clamp(crustP, 0, 0.75));
  // the end grain: a cut that drinks the rain, a grey-brown darker than the faces, the rings as rings (the slow years darker), the checks as rays from the heart
  const endC = mix(vec3(U.brown), vec3(U.grey), U.silver.mul(0.6)).mul(0.62).mul(float(1).sub(late.mul(0.3))).mul(float(1).sub(slow.mul(0.35)));
  c = mix(c, endC, endK);
  // the checks: dark inside, the raw edge warm (fresh wood the weather has not reached); the knots dark brown
  c = mix(c, vec3(U.brown).mul(1.15), lip.mul(0.45));
  c = mix(c, vec3(0.02, 0.014, 0.01), crack.mul(0.95));
  c = mix(c, vec3(0.06, 0.035, 0.018), knot.mul(0.85));
  c = mix(c, mix(vec3(U.brown), vec3(U.grey), 0.4).mul(1.1), rimK.mul(0.5));
  c = mix(c, vec3(0.012, 0.008, 0.005), holeK);
  // the foot darker over its lower half (rain splash and the wet it wicks up), not only the damp band at the ground
  c = c.mul(mix(float(1).sub(U.damp.mul(0.3)), float(1), smoothstep(0, U.top.mul(0.55), above)));
  // yellow lichen: rosettes a finger-tip across in loose patches, more on the lit side and up top, mustard yellow
  const yPatch = smoothstep(0.58, 0.78, mx_noise_float(P3.mul(vec3(5.5, 5.5, 2.2)).add(23.1)).mul(0.5).add(0.5).add(up.mul(0.08)).add(sunSide.mul(0.1))).toVar();
  const yDots = smoothstep(0.34, 0.1, mx_worley_noise_float(P3.mul(vec3(60, 60, 45)))).mul(fade(0.004)).add(float(0.3).mul(fade(0.004).oneMinus()));
  const yel = clamp(yPatch.mul(yDots.mul(0.75).add(yPatch.mul(0.25))).mul(U.yellow).mul(1.3), 0, 0.7).mul(float(1).sub(crack)).toVar();
  c = mix(c, vec3(0.46, 0.36, 0.06).mul(float(0.9).add(blot.mul(0.15))), yel);
  // lichen and moss low on the shaded side and in the checks, on the tops; stains from the top; the dark damp foot with splashed soil
  const north = smoothstep(0.25, -0.55, face).mul(endK.oneMinus()).toVar(), low = smoothstep(U.top.mul(0.75), U.top.mul(0.1), above);
  const mask = float(1).sub(clamp(crack.mul(0.3).add(north.mul(low).mul(U.moss).mul(0.9)), 0, 0.95));
  // green algae: a film in patches and runs, not cushions, over the shaded side low down (old oak posts gone green-grey on one side; Commons gateposts: lime streaks down the grain)
  const algae = smoothstep(0.45, 0.7, mx_noise_float(P3.mul(vec3(7, 7, 0.9)).add(51.3)).mul(0.5).add(0.5)).mul(north).mul(low.mul(0.7).add(0.3)).mul(U.moss);
  c = mix(c, c.mul(vec3(0.82, 1.0, 0.55)), clamp(algae, 0, 0.7));
  // the ledges: the flat and pyramid tops, strongest on the top of an upright piece, where the moss cushions sit
  const capZ = smoothstep(U.top.sub(0.25), U.top.sub(0.03), above).mul(abs(ax.y));
  const ledge = smoothstep(0.3, 0.75, normalWorldGeometry.y).mul(capZ.mul(0.6).add(0.4));
  const spots = smoothstep(mx_noise_float(P3.mul(vec3(13, 13, 8))).mul(0.12).add(0.26), 0.06, mx_worley_noise_float(P3.mul(vec3(30, 30, 18)).add(mx_noise_float(P3.mul(vec3(9, 9, 6))).mul(0.7)))).mul(smoothstep(0.5, 0.75, mx_noise_float(P3.mul(vec3(5, 5, 2.2))).mul(0.5).add(0.5).add(north.mul(0.25)))).mul(north.mul(0.7).add(0.3).add(ledge.mul(0.4))).mul(smoothstep(0.003, 0.0012, px).mul(0.6).add(0.4));
  const uvM = vec2(cx.add(cy.mul(0.73)), g.add(cx.mul(0.21)));
  const P = { crust: [0.42, 0.43, 0.39], crustShare: -0.6, lichen: [0.46, 0.48, 0.42], lichenSun: [0.55, 0.42, 0.12], lichenShare: 1, moss: [0.05, 0.08, 0.02], mossLit: [0.12, 0.17, 0.04], lichenDark: [0.11, 0.095, 0.075], soil: [0.09, 0.07, 0.05], ...(o.palette ?? {}) };
  const D = decalsOf(TSL, { color: c, mask, cav: float(1).sub(crack), ledge, spots, uvM, above, top: U.top, U: Ud, P });
  mat.colorNode = D.color;
  // roughness that varies: silvered fuzz and grooves fully matt, worn brown a little smoother, the end grain matt, the checks black-matt, damp and creosote lower
  const rough = float(0.8).add(grain.mul(0.05)).add(groove.mul(0.15)).add(silverK.mul(0.08)).sub(worn.mul(0.08)).add(endK.mul(0.12)).add(crack.mul(0.2));
  mat.roughnessNode = clamp(rough.mul(D.rough.div(0.92)).sub(U.creosote.mul(0.15).mul(low)), 0.55, 1);
  // the relief: the ridges proud, the grooves and checks deep, the knots sunk, the end grain's late wood; moss softens it (screen-space gradient of the height: bump.js)
  const h = grain.mul(0.0011).sub(groove.mul(0.0016)).add(late.mul(0.0006).mul(U.rings)).sub(crack.mul(0.006)).sub(knot.mul(0.0012)).add(rimK.mul(0.0009)).sub(holeK.mul(0.008)).add(yel.mul(0.0003)).mul(float(1).sub(D.moss.mul(0.6)))
    .add(D.moss.mul(mx_noise_float(P3.mul(vec3(70, 70, 70))).mul(0.5).add(0.5)).mul(0.0022));
  const BK = bumpKit(TSL), nV = normalize(normalViewGeometry);
  mat.normalNode = BK.normal(nV, BK.ssGradient(h, positionView, nV), 1);
  mat.name = 'wood-' + id;
  const set = (k = {}) => { const v = clampKnobs(WOOD_SCHEMA, k); for (const [n, x] of Object.entries(v)) { if (!U[n]) continue; if (n === 'grey' || n === 'brown') U[n].value.setRGB(...linHex(x)); else U[n].value = x; } };
  mat.userData.wood = { id, uniforms: U, knobs: K, set };
  void pow; void min;
  return mat;
}

/** a colour from a hue (degrees), a saturation ((max - min) / max) and a luma (sRGB, Rec. 709 weights) */
function hsl709(h, s, L) {
  const f = (n) => { const k = (n + h / 60) % 6; return Math.max(0, Math.min(k, 4 - k, 1)); };
  const c = [f(5), f(3), f(1)].map((v) => 1 - s * v), l = lumaOf(c) || 1;
  return hexOf(c.map((v) => v * (L / l)));
}

/*
 * THE FIT: the wood's colours and weathering from a tight crop of it (cropStats over a post, a rail or a gate), ref = { post, neutral?, light, words }.
 * With a neutral: a crop of something grey in life (a limestone wall, a road)
 * read in the same photo. The wood's own colour is how far it sits from that neutral: its saturation beyond the neutral's says how warm (how little silvered) it is, its luma against the
 * neutral's lit stones (taken as pale stone, 0.62) gives its brightness; the hue is wood's own (grey a little warm, brown at 28 degrees). Without one: the clusters white-balanced against
 * the light, the grey from the low-saturation half, the brown from the warmest. Both: the streaks from the crop's contrast, lichen from pale spots, moss from green ones; the words first.
 */
export function fitWood(ref = {}) {
  const out = {}, S = ref.post ?? ref.wood, N = ref.neutral, w = String(ref.words ?? '').toLowerCase();
  if (S?.colours?.length) {
    const cs = S.colours.filter((c) => c.share > 0.03), greenish = (hex) => { const h = hueOf(hex); return h > 50 && h < 160 && satOf(hex) > 0.3; };
    const own = cs.filter((c) => !greenish(c.hex)), wood = own.length ? own : cs, tot = wood.reduce((a, c) => a + c.share, 0) || 1;
    if (N?.colours?.length) {
      const lit = [...N.colours].sort((a, b) => b.luma - a.luma).slice(0, 2), nL = lit.reduce((a, c) => a + c.luma * c.share, 0) / Math.max(1e-3, lit.reduce((a, c) => a + c.share, 0)), k = Math.min(2.5, 0.7 / Math.max(0.05, nL));
      const body = wood, bL = (body.length ? body : wood).reduce((a, c) => a + c.luma * c.share, 0) / Math.max(1e-3, (body.length ? body : wood).reduce((a, c) => a + c.share, 0));
      const rel = Math.max(0, Math.min(1, ((S.sat ?? 0.5) - (N.sat ?? 0.5)) / Math.max(0.15, 1 - (N.sat ?? 0.5))));
      const Lf = Math.min(0.7, bL * k);
      // the brown a little more ochre and fuller, the grey a little warm
      out.grey = hsl709(40, 0.07 + 0.1 * rel, Lf * 1.05); out.brown = hsl709(36, 0.36 + 0.26 * rel, Lf * 0.9);
      out.silver = +Math.min(0.9, Math.max(0.2, 0.92 - rel * 1.1)).toFixed(3); out.warm = +Math.min(0.9, Math.max(0.15, 0.25 + rel * 0.6)).toFixed(3);
    } else {
      const wb = (c) => toAlbedo(c.hex, 0.6, ref.light), sat = (c) => satOf(wb(c)), warmth = (c) => { const r = rgbOf(wb(c)); return r[0] - r[2]; };
      const byS = [...wood].sort((a, b) => sat(a) - sat(b)), byW = [...wood].sort((a, b) => warmth(b) * (0.3 + b.share) - warmth(a) * (0.3 + a.share));
      const greyC = byS.slice(0, Math.max(1, Math.ceil(byS.length / 2))), greyShare = greyC.reduce((a, c) => a + c.share, 0);
      // the grey: the low-saturation half by share, its saturation held under 0.16 (an orange cast is the light, not the wood)
      let g = hexOf([0, 1, 2].map((i) => greyC.reduce((a, c) => a + rgbOf(wb(c))[i] * c.share, 0) / Math.max(1e-3, greyShare)));
      const gs = satOf(g); if (gs > 0.16) { const rr = rgbOf(g), mx = Math.max(...rr); g = hexOf(rr.map((v) => mx - (mx - v) * (0.16 / gs))); }
      out.grey = g; if (byW[0] && warmth(byW[0]) > 0.04) out.brown = wb(byW[0]);
      const greyMean = gs < 0.2 ? greyShare / tot : 0.5;
      out.silver = +Math.min(0.92, Math.max(0.2, 0.25 + greyMean * 0.75 - Math.max(0, (S.sat ?? 0.3) - 0.35))).toFixed(3);
      out.warm = +Math.min(0.9, Math.max(0.1, 0.15 + (1 - greyMean) * 0.6)).toFixed(3);
    }
    out.streaks = +Math.min(1, Math.max(0.15, ((S.contrast ?? 0.2) - 0.05) * 4)).toFixed(3);
    // pale spots (lichen): clusters well above the crop's median and no more saturated than the neutral (or 0.3); green ones (moss, algae)
    const pale = cs.filter((c) => c.luma > (S.luma ?? 0.4) * 1.5 && satOf(c.hex) < (N ? (N.sat ?? 0.5) - 0.05 : 0.3)).reduce((a, c) => a + c.share, 0), green = cs.filter((c) => greenish(c.hex)).reduce((a, c) => a + c.share, 0);
    if (pale > 0.03) out.lichen = +Math.min(1.5, 0.3 + pale * 3).toFixed(3);
    out.moss = +Math.min(1, 0.15 + green * 3).toFixed(3);
    // the big water stains from the share of clusters far darker than the crop (under 0.55 of its luma, not green); yellow lichen from the pale clusters at least as yellow as the neutral (or, without one, with a hue of 40 to 70 degrees)
    const dark = own.filter((c) => c.luma < (S.luma ?? 0.4) * 0.55).reduce((a, c) => a + c.share, 0);
    out.stain = +Math.min(1, Math.max(0.15, 0.2 + dark * 2.5)).toFixed(3);
    const nH = N?.colours?.length ? N.colours.reduce((a, c) => a + hueOf(c.hex) * c.share, 0) / Math.max(1e-3, N.colours.reduce((a, c) => a + c.share, 0)) : null;
    const yel = cs.filter((c) => c.luma > (S.luma ?? 0.4) * 1.5 && (nH != null ? hueOf(c.hex) >= nH - 5 : hueOf(c.hex) > 40 && hueOf(c.hex) < 70)).reduce((a, c) => a + c.share, 0);
    out.yellow = +Math.min(1, 0.15 + yel * 2.5).toFixed(3);
  }
  if (/\boak\b/.test(w)) out.brown = out.brown ?? '#86623f';
  if (/\b(silver|silvered|grey|gray|bleached)\b/.test(w)) out.silver = Math.max(out.silver ?? 0, 0.8);
  if (/creosot|telegraph/.test(w)) out.creosote = 0.75;
  if (/moss|green/.test(w)) out.moss = Math.max(out.moss ?? 0, 0.6);
  if (/lichen/.test(w)) out.lichen = Math.max(out.lichen ?? 0, 0.8);
  if (/yellow lichen|xanthoria|candelariella/.test(w)) out.yellow = Math.max(out.yellow ?? 0, 0.7);
  if (/\b(stain|stained|knot ?holes?)\b/.test(w)) out.stain = Math.max(out.stain ?? 0, 0.75);
  if (/\b(new|fresh|sawn)\b/.test(w)) { out.silver = Math.min(out.silver ?? 1, 0.2); out.checks = 0.2; }
  if (/\b(rotten|rotting|ancient)\b/.test(w)) { out.checks = Math.max(out.checks ?? 0, 0.85); out.checkWidth = 1.5; }
  return clampKnobs(WOOD_SCHEMA, out);
}
