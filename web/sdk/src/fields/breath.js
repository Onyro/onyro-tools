// @part job: the one breath: a slow swell, lift and ripple through every still organism, in the vertex stage (service, playground) or in the copy's own matrix (meshlets), phased by place so a field breathes in waves
/*
 * breath.js. One block for every organism
 * that stands still: the disc and fluted anemones, the alien sheets, tideglass, the hybrids, Coral Studio, the living makers. No code an item: a table names each family's free parts.
 * THE MOTION IS ONE CONTINUOUS FIELD OF THE REST POSITION, so no join can open: a pressure wave climbs from the foot (b), the body swells away from its axis, its rim lifts and sinks a little after it, and a ripple crosses
 * it slantwise. The foot never moves. On top, only a FREE part (a tentacle, a streamer) curls by its own way along (curveu squared: nothing at its root). An attribute a mesh lacks adds nothing, it never breaks.
 * THE PHASE is the place: along one slow direction over the ground, bent by a wide noise, plus a little of each copy's own, so neighbours breathe nearly together and a field moves like one body in waves.
 * THE CLOCK is the page's one wind clock (wind.js U.t): Reduced motion: no breath at all.
 * AT REST (k 0: reduced motion, a rest bake, an impostor bake; amount 0) every offset is 0 x something: the exact shape of today. atRestWind (lens/paint/rest-wind.js) finds the uniform in its registry of winds.
 * Past WIND.reach the breath fades out with the sway, so a far copy equals its card.
 * breathUniforms(TSL, { breath, breathSpeed, height, radius }) -> U   a material's own four numbers (uniforms: a slider builds nothing); U.set({ breath, breathSpeed, height, radius })
 * breathNode(THREE, TSL, U, o) -> the local position, breathing   o: { local (default positionGeometry), at (the copy's place in the world, vec3: default the object's own), still (1 while a bake draws), free (0..1) }
 * the LOD service   c.positionNode = N.cardWind({ ...as today, local: breathNode(THREE, TSL, U, { at: n.position, still: n.isBake, ...breathParts(TSL, kind, geometry) }) })
 * with the current  flexNode(TSL, N, { ...o, local: breathNode(...) })   (living/flex.js: the organism breathes, then gives to the water)
 * a stage material  installBreath(THREE, TSL, material, { kind, geometry, K })   (coral/play-mesh.js: every element's playground)
 * breathScale(at x, z, t, o) -> [sx, sy]   the same breath as one swell of a whole copy, for meshlets, whose clusters are static: the copy's matrix takes it: createSwayRig(THREE, W, { ..., breath: rigBreath(knobs) }) (wind.js)
 * breathAt(p, o) -> [dx, dy, dz]           the CPU twin of the node (tests, stills)      breathReach({ breath, height, radius }) -> metres no point ever passes (bounds pads)
 */
import { sceneWind, WIND } from './wind.js';
import { atRestWind } from '../lens/paint/rest-wind.js';

export const BREATH = { def: 0.35, speed: 1, swell: 0.13, lift: 0.085, ripple: 0.02, curl: 0.055, wave: 0.42, warp: 1.6, own: 0.9 };
/** the two knobs every organism takes, in its playground's Motion section and in what it saves (quiet by default; 0 stands still) */
export const BREATH_KNOBS = {
  breath: { type: 'number', default: BREATH.def, min: 0, max: 1, desc: 'how much the whole body breathes: a slow swell from foot to rim, its tips following (0 stands still)', plain: 'breath', group: 'motion', live: true, words: ['breathing', 'alive', 'pulsing', 'still'] },
  breathSpeed: { type: 'number', default: BREATH.speed, min: 0.3, max: 2.5, desc: 'how fast it breathes: 1 is a breath in about eight seconds', plain: 'breath speed', group: 'motion', live: true, words: ['slower breath', 'faster breath'] },
};
/** a kind's free parts, by its MESH_KINDS key (its element's meta.id): the parts that curl on their own ({ attr, ids }). ONLY PARTS THAT NOTHING STANDS ON: a frilled column's beads sit on its fringe, a disc's ribbons are cut in strips,
 *  so a curl there tears them off (breath-test 2 measures every kind); those breathe with the body, whose field cannot open a join. Attributes their colour already reads, so no vertex buffer is added */
export const BREATH_FREE = {
  'fluted-anemone': { attr: 'partId', ids: [4] }, 'anemone-real': { attr: 'partId', ids: [4] }, 'anemone-alien': { attr: 'partId', ids: [4] }, 'hybrid-tree-tideglass': { attr: 'partId', ids: [10] },
};
const TAU = Math.PI * 2, turn = (sec) => (TAU * Math.round(WIND.period / sec)) / WIND.period;   /* a rate that closes on the wind clock's period */
export const RATE = { b: turn(8), r: turn(4.7), c: turn(5.9) };
const DIR = [0.83, 0.56];

/** does this element live (stones, grass and moss stand; the carpets' wind moves those) */
export const breathes = (id) => !/stone|pearl|moss/.test(String(id ?? ''));
/** the page's own breath switch: 1, or 0 under reduced motion; in the registry the rest bakes hold at 0 (rest-wind.js windUniforms: { ws }) */
let PAGE = null;
export function breathPage(TSL) { if (PAGE) return PAGE; PAGE = { ws: TSL.uniform(sceneWind().rm ? 0 : 1) }; (globalThis.__windUs ??= new Set()).add(PAGE); return PAGE; }

/** one synchronous draw at rest: no wind, no breath, the clock at 0 (a pulse of light reads it too), all put back after. A picture of an item for the Library is this, or two pictures of one item differ */
export function atRest(fn) {
  const W = globalThis.__wind; return atRestWind(() => { const t = W?.U?.t, v = t?.value; if (t) t.value = 0; try { return fn(); } finally { if (t) t.value = v; } }, true);
}

export const swayOn = (TSL) => breathPage(TSL).ws;
const num = (v, d) => (Number.isFinite(+v) && v !== null && v !== '' ? +v : d);
export const breathOf = (K) => Math.max(0, Math.min(1, num(K?.breath, BREATH.def)));
export function breathUniforms(TSL, o = {}) {
  const U = { amt: TSL.uniform(breathOf(o)), spd: TSL.uniform(num(o.breathSpeed, BREATH.speed)), ph: TSL.uniform(0), H: TSL.uniform(Math.max(1e-3, num(o.height, 1))), R: TSL.uniform(Math.max(1e-3, num(o.radius, 0.5))) };
  /** a new speed keeps the breath where it is (the clock is hours long: a bare factor would throw every phase) */
  U.set = (k = {}) => { if (k.breath !== undefined) U.amt.value = breathOf(k); if (k.height > 0) U.H.value = +k.height; if (k.radius > 0) U.R.value = +k.radius;
    if (k.breathSpeed !== undefined) { const s = num(k.breathSpeed, BREATH.speed); if (s !== U.spd.value) { U.ph.value = (U.ph.value + sceneWind().t * (U.spd.value - s)) % (WIND.period * 8); U.spd.value = s; } } return U; };
  return U;
}
/** the free parts of a kind as nodes, from the attributes its geometry really has: {} when it has none (the body alone breathes) */
export function breathParts(TSL, kind, geometry = null) {
  const F = BREATH_FREE[kind], has = (n) => !geometry || !!geometry.attributes?.[n], out = {}; if (!F || !has(F.attr) || !has('curveu')) return out;
  const { attribute, float, abs, step, clamp } = TSL, part = attribute(F.attr, 'float'); let m = float(0); for (const id of F.ids) m = m.add(float(1).sub(step(0.5, abs(part.sub(id)))));
  const along = clamp(attribute('curveu', 'float'), 0, 1); out.free = m.mul(along.mul(along)); return out;   /* no `seed`: it was a ninth vertex buffer on tideglass and the alien anemone; a strand's phase is its place round the body */
}

/* the field, written once over an algebra (op): the shader and its CPU twin are the same lines */
function field(op, p, at, T, o) {
  const { add, sub, mul, div, sin, cos, min, max, sqrt, n } = op, [x, y, z] = p, { amt, H, R } = o;
  const h = min(max(div(y, H), n(0)), n(1.2)), rise = mul(mul(h, h), sub(n(3), mul(n(2), min(h, n(1))))), r = sqrt(add(add(mul(x, x), mul(z, z)), n(1e-8)));
  const place = add(mul(add(mul(at[0], n(DIR[0])), mul(at[1], n(DIR[1]))), n(BREATH.wave)), add(mul(sin(add(mul(at[0], n(0.113)), mul(sin(mul(at[1], n(0.071))), n(1.7)))), n(BREATH.warp)), mul(sin(add(mul(at[0], n(12.9898)), mul(at[1], n(78.233)))), n(BREATH.own))));
  const ph = sub(sub(mul(T, n(RATE.b)), place), mul(h, n(1.5))), b = add(mul(sin(add(ph, mul(sin(ph), n(0.35)))), n(0.6)), n(0.2));   /* b -0.4 .. 0.8: a deeper breath in than out */
  const sw = mul(mul(n(BREATH.swell), b), rise), edge = div(mul(r, r), add(r, mul(R, n(0.25)))), lift = mul(mul(mul(n(BREATH.lift), sin(sub(ph, n(0.9)))), rise), edge);
  const rp = sin(sub(sub(mul(T, n(RATE.r)), mul(place, n(1.7))), add(mul(div(add(mul(x, n(3.1)), mul(z, n(-2.2))), H), n(1.4)), mul(h, n(2.6))))), k = mul(mul(mul(n(BREATH.ripple), rp), H), rise);
  let dx = add(mul(x, sw), mul(k, n(0.6))), dy = add(lift, mul(k, n(0.5))), dz = add(mul(z, sw), mul(k, n(-0.5)));
  if (o.free != null) { const pc = add(sub(sub(mul(T, n(RATE.c)), place), mul(o.free, n(1.9))), mul(div(sub(mul(x, n(2.3)), mul(z, n(1.7))), H), n(2.4))), c = mul(mul(o.free, n(BREATH.curl)), H); dx = add(dx, mul(c, sin(pc))); dy = add(dy, mul(c, mul(sin(add(pc, n(1.1))), n(0.45)))); dz = add(dz, mul(c, cos(pc))); }
  return [mul(dx, amt), mul(dy, amt), mul(dz, amt)];
}
const NUM = { add: (a, b) => a + b, sub: (a, b) => a - b, mul: (a, b) => a * b, div: (a, b) => a / b, sin: Math.sin, cos: Math.cos, min: Math.min, max: Math.max, sqrt: Math.sqrt, n: (v) => v };
/** o: { t, at [x, z], breath, breathSpeed, height, radius, free (0..1, along squared) } */
export const breathAt = (p, o = {}) => field(NUM, p, o.at ?? [0, 0], (o.t ?? 0) * num(o.breathSpeed, BREATH.speed), { amt: breathOf(o), H: Math.max(1e-3, num(o.height, 1)), R: Math.max(1e-3, num(o.radius, 0.5)), free: o.free ?? null });
/** the most any point of a body of this height and radius moves, metres: the pad its bounds need */
export function breathReach(o = {}) { const a = breathOf(o), H = num(o.height, 1), R = num(o.radius, 0.5), rise = 1.2 * 1.2 * 1; return a * (BREATH.swell * 0.8 * R * rise + BREATH.lift * R * rise + BREATH.ripple * H * rise + (o.free === false ? 0 : BREATH.curl * H * 1.1)); }

export function breathNode(THREE, TSL, U, o = {}) {
  const { Fn, float, vec3, vec2, sin, cos, min, max, sqrt, length, smoothstep, positionGeometry, modelWorldMatrix } = TSL, N = sceneWind().nodes(THREE, TSL), P = breathPage(TSL);
  const op = { add: (a, b) => a.add(b), sub: (a, b) => a.sub(b), mul: (a, b) => a.mul(b), div: (a, b) => a.div(b), sin, cos, min, max, sqrt, n: (v) => float(v) };
  return Fn(() => {
    const p = vec3(o.local ?? positionGeometry).toVar('breathP'), at = (o.at ? vec2(o.at.x, o.at.z) : vec2(modelWorldMatrix.element(3).x, modelWorldMatrix.element(3).z)).toVar('breathAt');
    const near = float(1).sub(smoothstep(WIND.reach[0], WIND.reach[1], length(at.sub(N.U.cam.xz)))), k = U.amt.mul(P.ws).mul(near).mul(o.still ? float(1).sub(float(o.still)) : float(1)).toVar('breathK');
    const [dx, dy, dz] = field(op, [p.x, p.y, p.z], [at.x, at.y], N.U.t.mul(U.spd).add(U.ph).toVar('breathT'), { amt: k, H: U.H, R: U.R, free: o.free ? float(o.free) : null });
    return p.add(vec3(dx, dy, dz));
  })();
}

/*
 * a stage material (one copy, no instances): the breath under whatever motion it already has (its own sway keeps adding to it). The material's set hook takes the two knobs live. The stage stands at the origin, so the place is a constant and the node reads
 * the position alone: r187's meshlet pass has no object and no other attribute. A kind with free parts reads its attributes, so its mesh must stay off meshlets (U.free).
 * -> U, or null when it cannot
 */
export function installBreath(THREE, TSL, mat, { kind = null, geometry = null, K = {} } = {}) {
  if (!mat?.isNodeMaterial || !TSL?.Fn || !geometry?.attributes?.position) return null; const s = breathSize(geometry), U = breathUniforms(TSL, { ...K, ...s });
  const parts = breathParts(TSL, kind, geometry), p = breathNode(THREE, TSL, U, { at: TSL.vec3(0, 0, 0), ...parts }), own = mat.positionNode; mat.positionNode = own ? own.add(p.sub(TSL.positionGeometry)) : p; Object.defineProperty(mat.userData, 'breath', { value: U, enumerable: false, configurable: true });
  U.free = !!parts.free; return U;
}
/** a geometry's height above its foot and its reach from its axis (what the field scales by) */
export function breathSize(g) { if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox; return { height: Math.max(1e-3, b.max.y), radius: Math.max(1e-3, Math.hypot(Math.max(Math.abs(b.min.x), Math.abs(b.max.x)), Math.max(Math.abs(b.min.z), Math.abs(b.max.z)))) }; }

/** the breath a sway rig gives its copies, or null when these knobs stand still */
export const rigBreath = (K) => (breathOf(K) > 0 ? (x, z, t, k) => breathScale(x, z, t, { breath: breathOf(K), breathSpeed: K?.breathSpeed, k }) : null);
/** a whole copy's breath for a static cluster draw: [across, up] scales about its foot, from the same phase at half its height. k: the share of the breath (the rig's own fade) */
export function breathScale(x, z, t, o = {}) {
  const a = breathOf(o) * (o.k ?? 1); if (!(a > 0)) return [1, 1]; const place = (x * DIR[0] + z * DIR[1]) * BREATH.wave + Math.sin(x * 0.113 + Math.sin(z * 0.071) * 1.7) * BREATH.warp + Math.sin(x * 12.9898 + z * 78.233) * BREATH.own;
  const ph = t * num(o.breathSpeed, BREATH.speed) * RATE.b - place - 0.9, q = a * BREATH.swell * 0.6 * (0.6 * Math.sin(ph + 0.35 * Math.sin(ph)) + 0.2); return [1 + q, 1 - 0.4 * q]; }
