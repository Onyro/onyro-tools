// Recipes core: strands -> sweep styles -> instances. ONE simulated line per strand (a verlet chain, a few segments, on the GPU), many ways to extrude it: createWind() the shared wind field (gusts travelling across the world, same maths as build-life.js) + breathing clock createPool() every strand of one recipe over every proxy: storage buffers, the compute passes (one dispatch per parent level, so a branch sees its parent's new pose), an optional hash grid for self-separation, per-proxy grow / LOD, and the sweep meshes sweep styles 'blade' | 'ribbon' | 'tube' | 'pillow' | 'card': the same animated line extruded as a flat blade, a flat ribbon, a tapering tube, a ribbed pillow or a leaf card. A strand can be drawn by several styles at once (select(strand) picks which), so a population mixes 2 to 4 sweeps over shared lines. glass material transparent: thickness-based tint, fresnel, thin-film hue, inner objects drawn first (renderOrder). Every style can use it (style.glass). Layout (everything is vec4 so a pool uses 6 storage bindings, under the default 8 per stage): sd 5 vec4 per strand: [root.xyz, len] [stiff, windK, phase, rank] [proxy, parent, attachU, around] [axisX, axisZ, sideAng, rand] [gravity, damp, wobble, pinEnd] rest 1 vec4 per particle: offset from the strand's rest root (world orientation), w = breathing weight state 2 vec4 per particle: position, previous position prox 2 vec4 per proxy: [grow, lod, widthComp, 0] [collision sphere xyz, r]
import { revOf } from '../speed/depth-mode.js';
import { smooth, clamp, TAU } from './util.js';
import { installShaderCache } from './shadercache.js';
import { packStrands, mergePacked, lazyStrands, S_SD } from './pack.js';
import { tubeRows, applyRows } from './tubeends.js';
import { createAttributes, boundsOf } from './attributes.js';
import { createCull } from './cull.js';
import { windClock } from '../fields/wind.js';
// atomicAdd's old value into slot: r170 takes it as a third argument, later threes drop that argument and return the old value
const slotAdd = (atomicAdd, ptr, v, slot) => { const nd = atomicAdd(ptr, v, slot); if (nd?.storeNode === undefined) slot.assign(nd); return nd; };

const ov = (a, b) => ({ ...a, ...b });
// pick(c, a, b): a if c else b, evaluated both ways and blended (r170's select() leaves values built inside a branch unset outside it; see render3-max-world.js)
const pickOf = (TSL) => (c, a, b) => TSL.mix(TSL.nodeObject(b), TSL.nodeObject(a), TSL.float(c));

// The smooth noise of the solver (wind turbulence, the strands' wobble): a sum of three sines with unrelated frequencies, about 20 instructions. MaterialX's Perlin (mx_noise_float) is ~400 integer and float instructions per call, inlined six times into the solver kernel (3 for the wobble, 3 for the wind), and the driver took 2 to 4 s to compile every kernel; with this the kernel compiles in about a third of the time and runs faster. Same range (about +-0.6, rms 0.3) and wavelength (~2 m) as the Perlin it replaces, so the motion has the same size; the pattern differs. globalThis.RECIPE_NOISE = 'perlin' brings the old one back.
const swayNoise = (TSL) => (q) => { const s = TSL.sin, v = TSL.nodeObject(q); return s(v.x.mul(3.1).add(s(v.y.mul(2.3)).mul(1.7))).mul(0.34).add(s(v.z.mul(2.7).add(v.x.mul(1.3)).add(1.7)).mul(0.26)).add(s(v.y.mul(3.6).sub(v.z.mul(1.9)).add(4.1)).mul(0.15)); };
/*
 * How everything that moves moves and how growth arrives (spread in time, no snap, no overshoot).
 * wind: share of the wind's push on strands; damp: x the per-strand velocity kept each step (lower = calmer); wobble / wobbleHz: the idle wobble; breath / breathHz: the slow radial pulse;
 * pace: x the speed of gust fronts and turbulence; stagger: share of a proxy's growth over which its strands start one after another (low rank first, so parents before children).
 */
export const MOTION = { wind: 0.4, damp: 0.95, wobble: 0.45, wobbleHz: 0.6, breath: 0.5, breathHz: 0.3, pace: 0.6, stagger: 0.55 };
const noiseOf = (TSL) => (globalThis.RECIPE_NOISE === 'perlin' ? TSL.mx_noise_float : swayNoise(TSL));
// ------------------------------------------------------------------------------------------------ wind
/** Shared wind + breathing. Pass Life's uniforms ({ time, wd, ws, gl, br }) to share a world's wind; otherwise it owns its own. */
export function createWind(THREE, TSL, opts = {}) {
  const { uniform, float, vec2, vec3, dot, sin, pow } = TSL, life = opts.life, mx_noise_float = noiseOf(TSL);
  const U = { time: windClock(TSL, life?.time ?? null), wd: life?.wd ?? uniform(new THREE.Vector2(0.8, 0.6)), ws: life?.ws ?? uniform(opts.strength ?? 0.6), gl: life?.gl ?? uniform(opts.gust ?? 22),
    accel: uniform(opts.accel ?? 26), turb: uniform(opts.turb ?? 0.35), breath: uniform(opts.breath ?? MOTION.breath), breathHz: uniform(opts.breathHz ?? MOTION.breathHz) };
  const own = !life;
  // OPTIONAL velocity-field hook: opts.field, or wind.attachField(field, mode) BEFORE the pools are created (the TSL graph captures it). 'replace' (default): at(p) = field.accelAt(p), the field already contains this wind's base gusts; 'add': the wind's own gusts plus the field. Without a field nothing changes (same WGSL as before).
  let fld = opts.field ?? null, fmode = opts.fieldMode ?? 'replace';
  /** acceleration (m/s2) the wind puts on a point at p (TSL vec3): a gust front travelling downwind bent by a slow cross wave, plus turbulence */
  const at = (p) => (fld ? (fmode === 'add' ? at0(p).add(fld.accelAt(p)) : fld.accelAt(p)) : at0(p));
  const at0 = (p) => {
    const wd = U.wd, across = dot(p.xz, vec2(wd.y.negate(), wd.x)), along = dot(p.xz, wd), spd = U.ws.mul(3).add(2.5).mul(MOTION.pace);
    const gust = pow(sin(along.sub(U.time.mul(spd)).div(U.gl).mul(TAU).add(sin(across.div(U.gl.mul(1.9)).mul(TAU)).mul(1.4))).mul(0.5).add(0.5), 1.6);
    const base = U.ws.mul(gust.mul(0.75).add(0.15)), dir = vec3(wd.x, 0, wd.y);
    const tp = U.time.mul(MOTION.pace), q = p.mul(0.7).add(vec3(tp.mul(0.9), tp.mul(0.31), tp.mul(0.6)));
    const tb = vec3(mx_noise_float(q), mx_noise_float(q.add(vec3(31.4, 7.7, 2.1))).mul(0.5), mx_noise_float(q.add(vec3(11.3, 91.7, 5.5)))).mul(U.ws.mul(U.turb));
    return dir.mul(base).add(tb).mul(U.accel);
  };
  (globalThis.__windUs ??= new Set()).add(typeof WeakRef === 'function' ? new WeakRef(U) : U);   /* a WeakRef, so a retired scene's wind is not kept alive */
  const wind = { U, at, own, get field() { return fld; }, attachField(f, mode = 'replace') { fld = f; fmode = mode; return wind; }, tick(dt) { if (own) U.time.value = (U.time.value + dt) % 7200; },
    set(p) { if (p.strength != null) U.ws.value = p.strength; if (p.dir != null) { const a = p.dir * Math.PI / 180; U.wd.value.set(Math.sin(a), -Math.cos(a)); } if (p.gust != null) U.gl.value = p.gust; if (p.breath != null) U.breath.value = p.breath; if (p.breathHz != null) U.breathHz.value = p.breathHz; } };
  return wind;
}

// ------------------------------------------------------------------------------------------------ the pool
/**
 * env: { THREE, TSL, renderer, wind, sun?: { dir: Vector3, color } }
 * def: {
 *   S            segments per strand (the same for the whole pool; sweeps interpolate with a Catmull-Rom spline so 5 to 8 is smooth)
 *   strands      [{ root:[x,y,z], rest: Float32Array((S+1)*4) (xyz offset from root, w breathing weight), stiff, windK, phase, rank, proxy, parent, attachU, level, around, axis:[x,z], sideAng, rand,
 *                   gravity, damp, wobble, pinEnd }]  (parents must come before children: the pool sorts by level)
 *   proxies      [{ id, center:[x,y,z], bound (m), collide?: [cx,cy,cz,r], delay?: s }]
 *   styles       sweep styles (see makeSweep)
 *   sep          { radius, tip, strength } to enable the hash grid separation (tentacles), or null
 *   lod          { near, far, min }  fraction of strands kept by distance: 1 inside near, min at far, 0 beyond far * 1.3
 *   dt           the fixed step (s), default 1/60
 * }
 */
export function createPool(env, def) {
  const { THREE, TSL, renderer, wind } = env; installShaderCache(renderer, THREE);
  const { Fn, If, Loop, uniform, storage, instanceIndex, float, uint, vec3, vec4, mix, sin, cos, pow, normalize, cross, dot, length, max, min, floor, atomicAdd, atomicStore, hash, sqrt } = TSL, mx_noise_float = noiseOf(TSL);
  const S = def.S, S1 = S + 1, DT = def.dt ?? 1 / 60, sep = def.sep ?? null, fuse = def.fuse ?? null, gridOn = !!(sep || fuse), colliders = env.colliders ?? null;
  const smoothstep = (a, b, x) => { const t = TSL.clamp(TSL.nodeObject(x).sub(a).div(TSL.nodeObject(b).sub(a)), 0, 1); return t.mul(t).mul(float(3).sub(t.mul(2))); };

  // ---- CPU -> buffers (pack.js: strands sorted by level so one dispatch per level; the sweeps refer to strands by their sorted index). def.packed = a packed chunk (or a list of them) built off-thread by the workers (stream.js).
  const packed = def.packed ? (Array.isArray(def.packed) ? mergePacked(def.packed) : def.packed) : packStrands(def.strands, S), { N, sd, rest, state, remap } = packed, P = N * S1, levels = packed.levels;
  const strandsOf = packed.strands ? () => packed.strands : lazyStrands(packed);
  const NP = def.proxies.length, prox = new Float32Array(NP * 8);
  def.proxies.forEach((p, i) => { prox.set([0, 1, 1, 0], i * 8); prox.set(p.collide ?? [0, 0, 0, 0], i * 8 + 4); });
  const mov = new Float32Array(NP * 4);                                           // optional: a translation per proxy, set each frame (a recipe riding a moving rigid body)
  const attr = (arr) => new THREE.StorageBufferAttribute(arr, 4);
  const sdA = attr(sd), restA = attr(rest), stateA = attr(state), proxA = attr(prox), movA = attr(mov); proxA.setUsage?.(THREE.DynamicDrawUsage);
  const ro = (a, n) => storage(a, 'vec4', n).toReadOnly();
  const DRV = def.driver ? ro(def.driver.attr, def.driver.count * 2) : null;   // optional: moving drivers (swarm agents): [pos.xyz, phase] [forward.xyz, speed] per agent; a strand with parent <= -2 roots on driver (-parent - 2)
  const MOV = def.movable ? ro(movA, NP) : null, SD = ro(sdA, N * S_SD), RST = ro(restA, P), PRX = ro(proxA, NP * 2), STW = storage(stateA, 'vec4', P * 2), STR = ro(stateA, P * 2);
  const U = { dt2: uniform(DT * DT), breathPh: uniform(0), floorY: uniform(def.floorY ?? 0.01), sepK: uniform(sep?.strength ?? 0.8), wobAmp: uniform((def.wobble ?? 0.05) * MOTION.wobble), wobHz: uniform((def.wobbleHz ?? 0.35) * MOTION.wobbleHz), calmWind: uniform(MOTION.wind), calmDamp: uniform(MOTION.damp), stagger: uniform(def.stagger ?? MOTION.stagger), tipSoft: uniform(0.45), base: uniform(0), count: uniform(0), vmax: uniform(def.vmax ?? 0.3), margin: uniform(def.margin ?? 0.02), settle: uniform(def.settle ?? 1) };   // settle: 1 = ease wind, collisions, separation and the noise wobble in with the growth (and damp harder early) so a new strand does not jitter; 0 = the old behaviour

  // ---- ATTRIBUTES: a pool made with env.attrs (the page's touch hub) keeps a store, one row pair per strand (touched, pressure, heat, attention; trail, x_toward). The solver leans each strand towards the touch and the sweeps glow where it was touched. Without env.attrs nothing is allocated and the WGSL is as before.
  const ATS = env.attrs && N > 0 && def.attrs !== false ? createAttributes(env, { name: 'pool', count: N, centre: (i) => STR.element(TSL.nodeObject(i).toUint().mul(S1).add(S >> 1).mul(2)).xyz, reach: () => float(0.02), bounds: boundsOf(def.proxies) }) : null;

  // ---- the hash grid (separation): GN cells x SLOTS indices; cell size is twice the thickest radius
  const GN = 1 << 16, SLOTS = 6; let gcA = null, giA = null, gcAtomic = null, gcRead = null, giW = null, giR = null; const cs = gridOn ? Math.max((sep?.radius ?? 0) * 2, fuse?.radius ?? 0, 1e-3) : 1;
  if (gridOn) { gcA = new THREE.StorageBufferAttribute(new Uint32Array(GN), 1); giA = new THREE.StorageBufferAttribute(new Uint32Array(GN * SLOTS), 1);
    gcAtomic = storage(gcA, 'uint', GN).toAtomic(); gcRead = storage(gcA, 'uint', GN).toReadOnly(); giW = storage(giA, 'uint', GN * SLOTS); giR = storage(giA, 'uint', GN * SLOTS).toReadOnly(); }
  const cellOf = (c) => { const i = c.x.toInt().add(8192).toUint(), j = c.y.toInt().add(8192).toUint(), k = c.z.toInt().add(8192).toUint(); return i.mul(uint(73856093)).bitXor(j.mul(uint(19349663))).bitXor(k.mul(uint(83492791))).bitAnd(uint(GN - 1)); };

  // ---- ONE compute kernel for every level (the level's first strand is the uniform `base`, its length the dispatch size), and a runtime loop over the S particles:
  //      the unrolled version generated 92 KB of WGSL per level (seconds of TSL work and a long driver compile per recipe field); this is one kernel of about a fifth of that
  const uSegs = uniform(S + 1);
  const rotBy = (v, rk, rc, rs) => v.mul(rc).add(cross(rk, v).mul(rs)).add(rk.mul(dot(rk, v).mul(float(1).sub(rc))));
  const hasPin = (() => { for (let n = 0; n < N; n++) if (sd[n * S_SD * 4 + 19] > 0.5) return true; return false; })(), feat = { pin: hasPin, ...(def.features ?? {}) };      // the arch (both ends pinned) code is only generated for pools that have one
  function kernel() {
    return Fn(() => {
      const sid = instanceIndex.add(U.base.toUint()).toVar(), o = sid.mul(S_SD);
      const A = SD.element(o), B = SD.element(o.add(1)), C = SD.element(o.add(2)), D = SD.element(o.add(3)), E = SD.element(o.add(4));
      const pb = C.x.toUint().mul(2), pr = PRX.element(pb), col = PRX.element(pb.add(1)), grow = TSL.clamp(pr.x.sub(B.w.mul(U.stagger)).div(float(1).sub(U.stagger)), 0, 1).toVar('grow');   // each strand's own growth: its proxy's, staggered by rank (MOTION.stagger)
      If(instanceIndex.lessThan(U.count.toUint()).and(SD.element(o.add(5)).y.lessThan(0.5)).and(B.w.lessThan(pr.y)).and(pr.x.greaterThan(0.002)), () => {   // never a skinned rib (its rest data are particle indices)
        const i0 = sid.mul(S1), mvv = MOV ? MOV.element(C.x.toUint()).xyz : vec3(0, 0, 0), root = A.xyz.add(mvv).toVar('root'), rc = float(1).toVar('rc'), rs = float(0).toVar('rs'), rk = vec3(0, 1, 0).toVar('rk');
        const isDrv = float(0).toVar('isDrv'), dsx = vec3(1, 0, 0).toVar('dsx'), dup = vec3(0, 1, 0).toVar('dup'), dfw = vec3(0, 0, 1).toVar('dfw');
        if (DRV) If(C.y.lessThan(-1.5), () => {                                         // a driver-rooted strand: root and rest frame follow an agent
          const dI = C.y.negate().sub(2).toUint().mul(2), ag = DRV.element(dI), dr = DRV.element(dI.add(1)), fwd = normalize(dr.xyz.add(vec3(1e-5, 0, 0))), sx = normalize(cross(vec3(0, 1, 0), fwd).add(vec3(1e-5, 0, 0))), upv = cross(fwd, sx);
          root.assign(ag.xyz.add(sx.mul(A.x)).add(upv.mul(A.y)).add(fwd.mul(A.z))); isDrv.assign(1); dsx.assign(sx); dup.assign(upv); dfw.assign(fwd);
        });
        If(C.y.greaterThan(-0.5), () => {                                              // a branch: its root rides on the parent's current pose, and its rest shape turns with the parent's bend
          const pi = C.y.toUint().mul(S1), ai = min(floor(C.z), float(S - 1)), f = C.z.sub(ai), ii = pi.add(ai.toUint());
          const q0 = STW.element(ii.mul(2)).xyz, q1 = STW.element(ii.add(1).mul(2)).xyz, curT = normalize(q1.sub(q0)), restT = normalize(RST.element(ii.add(1)).xyz.sub(RST.element(ii).xyz));
          root.assign(mix(q0, q1, f)); const ax = cross(restT, curT), sn = length(ax); rk.assign(ax.div(max(sn, 1e-5))); rc.assign(dot(restT, curT)); rs.assign(sn);
        });
        STW.element(i0.mul(2)).assign(vec4(root, 0)); STW.element(i0.mul(2).add(1)).assign(vec4(root, 0));
        const TW = ATS ? ATS.attr('x_toward', sid).toVar('tw') : null, pp = root.toVar('pp'), t0 = wind.U.time, ramp = mix(float(1), smoothstep(0.35, 1.0, grow), U.settle), dampE = mix(E.y.mul(0.84), E.y, ramp).mul(U.calmDamp);   // ramp: 0 at the start of the growth, 1 once the strand is 2/3 out
        Loop({ start: 1, end: uSegs }, ({ i }) => {   // the bound is a uniform: with a literal trip count the driver's compiler unrolled the particle loop (S x the wind, wobble and collision code) and compiled the kernel for seconds
          const kf = i.toFloat(), t = kf.div(S), idx = i0.add(i.toUint()), x = STW.element(idx.mul(2)).xyz.toVar(), xp = STW.element(idx.mul(2).add(1)).xyz;
          const r0 = RST.element(idx).xyz.mul(grow), rv = mix(rotBy(r0, rk, rc, rs), dsx.mul(r0.x).add(dup.mul(r0.y)).add(dfw.mul(r0.z)), isDrv), rw = RST.element(idx).w;
          const rel = vec3(root.x.sub(D.x.add(mvv.x)).add(rv.x), 0, root.z.sub(D.y.add(mvv.z)).add(rv.z)), br = wind.U.breath.mul(rw).mul(0.045).mul(sin(wind.U.time.mul(wind.U.breathHz).mul(TAU).add(B.z).sub(t.mul(1.4))));   // breathing: a slow radial pulse (0.3 to 0.6 Hz)
          const nz = vec3(x.x.mul(0.9).add(B.z), x.y.mul(0.9), x.z.mul(0.9).sub(B.z)), wq = vec3(nz.x, nz.y, nz.z.add(t0.mul(U.wobHz)));
          const wob = vec3(mx_noise_float(wq), mx_noise_float(wq.add(vec3(17.1, 3.3, 9.2))).mul(0.6), mx_noise_float(wq.add(vec3(5.7, 41.9, 1.3)))).mul(E.z.mul(U.wobAmp).mul(t.mul(sqrt(t))).mul(ramp));
          const target0 = root.add(rv).add(rel.mul(br)).add(wob), target = TW ? target0.add(vec3(TW.x, 0, TW.y).mul(ATS.hub.U.lean.mul(length(r0)).mul(t).mul(ramp))) : target0;   // a touch (attributes): the strand leans towards it, more at the tip, through the solver's own damping
          const acc = wind.at(x).mul(B.y).mul(U.calmWind).mul(pow(t, 1.3)).mul(ramp).add(vec3(0, E.x.mul(-9.8), 0));
          const stiff = B.x.mul(float(1).sub(U.tipSoft.mul(t)));
          const vel = x.sub(xp), vlen = max(length(vel), 1e-6), velC = vel.mul(min(float(1), U.vmax.div(vlen)));   // velocity clamp: no particle moves more than vmax (0.3 m = 18 m/s) in one step, whatever hit it
          const xn = x.add(velC.mul(dampE)).add(acc.mul(U.dt2)).add(target.sub(x).mul(stiff)).toVar();
          If(pr.w.greaterThan(0.5), () => { xn.assign(root.add(rv)); x.assign(xn); });      // dormant until now (pr.w = 1 on the first active frame): start from the rest pose scaled by the growth, at rest
          const fz = float(0).toVar();                                                 // how fused this particle is (0..1), carried in the state's w for the sweeps
          if (gridOn) {
            If(kf.greaterThan(2.5).and(SD.element(o.add(5)).x.greaterThan(0.5)), () => {   // other strands' particles nearby: pushed apart (separation) or pulled together (fusing, a seeded share of the pairs)
              const dm = float((sep?.radius ?? 0) * 2).mul(mix(float(1), float(sep?.tip ?? 0.4), t)), c0 = floor(xn.div(cs).sub(0.5));
              Loop(2, 2, 2, ({ i: ci, j: cj, k: ck }) => {
                const cell = cellOf(c0.add(vec3(ci, cj, ck))), cnt = gcRead.element(cell);
                Loop(SLOTS, ({ i: s }) => { If(s.toUint().lessThan(cnt), () => {
                  const other = giR.element(cell.mul(SLOTS).add(s.toUint())), os = other.div(S1);
                  If(os.notEqual(sid), () => {
                    const d = xn.sub(STW.element(other.mul(2)).xyz), dist = length(d), fu = float(0).toVar();
                    if (fuse) fu.assign(float(hash(min(sid, os).mul(7919).add(max(sid, os).mul(104729)).add(i.mul(31).toUint())).lessThan(fuse.prob)).mul(float(dist.lessThan(fuse.radius))).mul(float(dist.greaterThan(1e-5))));
                    fz.addAssign(fu);
                    if (sep) If(dist.lessThan(dm).and(dist.greaterThan(1e-5)), () => { xn.addAssign(d.div(dist).mul(dm.sub(dist)).mul(0.25).mul(U.sepK).mul(ramp).mul(float(1).sub(fu))); });
                    if (fuse) xn.subAssign(d.mul(0.5 * fuse.strength).mul(fu).mul(ramp));
                  });
                }); });
              });
            });
          }
          xn.y.assign(max(xn.y, U.floorY)); const pushed = vec3(0, 0, 0).toVar();     // what the collisions moved the particle by: it is kept out of the stored velocity (restitution 0)
          If(col.w.greaterThan(0), () => { const dd = xn.sub(col.xyz), dl = max(length(dd), 1e-5); If(dl.lessThan(col.w), () => { const q = col.xyz.add(dd.div(dl).mul(col.w)); pushed.addAssign(q.sub(xn)); xn.assign(q); }); });   // out of the proxy's collision sphere (always at full strength: it is the body the strands grow from)
          If(E.w.lessThan(0.5), () => {                                                // a free chain: follow the leader (each particle at its segment length from the one before)
            const segL = length(RST.element(idx).xyz.sub(RST.element(idx.sub(1)).xyz)).mul(grow), d = xn.sub(pp);
            xn.assign(pp.add(d.div(max(length(d), 1e-5)).mul(segL)));
          });
          if (colliders) { const pre = xn.toVar(), proj = mix(xn, colliders.apply(xn, U.margin), ramp); pushed.addAssign(proj.sub(pre)); xn.assign(proj); }                          // external colliders (rigid bodies, camera capsule, cursor): after the distance constraint so it has the last word; the rest-shape spring brings the strand back
          STW.element(idx.mul(2)).assign(vec4(xn, TSL.clamp(fz, 0, 1))); STW.element(idx.mul(2).add(1)).assign(vec4(mix(x.add(pushed), xn, float(pr.w.greaterThan(0.5))), 0)); pp.assign(xn);   // the first active frame leaves no velocity at all
        });
        if (feat.pin) If(E.w.greaterThan(0.5), () => {                                 // both ends pinned (an arch): Gauss-Seidel distance constraints with the two ends fixed (runtime loops over the state buffer: the unrolled 4 x S version took 22 s to compile)
          const end = root.add(rotBy(RST.element(i0.add(S)).xyz.mul(grow), rk, rc, rs)).toVar('endp');
          STW.element(i0.add(S).mul(2)).assign(vec4(end, 0));
          Loop(4, () => {
            Loop({ start: 1, end: S + 1 }, ({ i: k }) => {
              const ia = i0.add(k.toUint()).sub(1), ib = i0.add(k.toUint()), pa = STW.element(ia.mul(2)).xyz.toVar(), pbv = STW.element(ib.mul(2)).xyz.toVar();
              const segL = length(RST.element(ib).xyz.sub(RST.element(ia).xyz)).mul(grow), d = pbv.sub(pa), l = max(length(d), 1e-5), cor = d.div(l).mul(l.sub(segL));
              const first = float(k.equal(1)), last = float(k.equal(S)), wa = float(1).sub(first).mul(float(1).sub(last).mul(0.5).add(last)), wb = float(1).sub(last).mul(first.add(float(1).sub(first).mul(0.5)));
              STW.element(ia.mul(2)).assign(vec4(pa.add(cor.mul(wa)), 0)); STW.element(ib.mul(2)).assign(vec4(pbv.sub(cor.mul(wb)), 0));
            });
          });
        });
      });
    })().compute(1);
  }
  function skinKernel() {
    return Fn(() => {
      const sid = instanceIndex.add(U.base.toUint()), o = sid.mul(S_SD), B = SD.element(o.add(1)), C = SD.element(o.add(2)), D = SD.element(o.add(3)), pr = PRX.element(C.x.toUint().mul(2)), grow = pr.x, i0 = sid.mul(S1);
      If(instanceIndex.lessThan(U.count.toUint()).and(SD.element(o.add(5)).y.greaterThan(0.5)).and(B.w.lessThan(pr.y)).and(grow.greaterThan(0.002)), () => {
        const Q = [];
        for (let k = 0; k <= S; k++) {
          const R = RST.element(i0.add(k)), pa = STW.element(R.x.toUint().mul(2)).xyz, pb = STW.element(R.y.toUint().mul(2)).xyz, p = mix(pa, pb, R.z), rad = normalize(vec3(p.x.sub(D.x), 0, p.z.sub(D.y)).add(vec3(1e-5, 0, 0)));
          Q.push(p.add(rad.mul(R.w).mul(grow)));
        }
        for (let k = 0; k <= S; k++) {                                                   // a 3-tap smoothing along the rib takes the staircase out of a path that followed the mesh edges
          const q = k === 0 || k === S ? Q[k] : Q[k - 1].mul(0.25).add(Q[k].mul(0.5)).add(Q[k + 1].mul(0.25));
          STW.element(i0.add(k).mul(2)).assign(vec4(q, 0)); STW.element(i0.add(k).mul(2).add(1)).assign(vec4(q, 0));
        }
      });
    })().compute(1);
  }
  const runs = levels, mainK = runs.some((l) => !l.skin) ? kernel() : null, skinK = runs.some((l) => l.skin) ? skinKernel() : null;
  const kernels = [mainK, skinK].filter(Boolean), dispatches = [];
  /* one dispatch per kernel over the span of its levels, not one per level. Each kernel already tests the strand type itself (SD flag, lines 116 and 188), so a span that holds strands of the other kind skips them: the same result with 1 to 2 compute calls a pool instead of one per level (Everything moving: 53 renderer.compute calls a frame, each an encoder, a submit and uniform writes). */
  for (const sk of [false, true]) { const ls = runs.filter((l) => !!l.skin === sk && l.count > 0); if (ls.length) { const b = Math.min(...ls.map((l) => l.start)), e = Math.max(...ls.map((l) => l.start + l.count)); dispatches.push({ k: sk ? skinK : mainK, base: b, count: e - b }); } }
  const dispatchAll = () => { for (const d of dispatches) { U.base.value = d.base; U.count.value = d.count; d.k.count = d.count; d.k.updateDispatchCount?.(); renderer.compute(d.k); } };
  const gridKernels = [];
  if (gridOn) {
    gridKernels.push(Fn(() => { atomicStore(gcAtomic.element(instanceIndex), uint(0)); })().compute(GN));
    gridKernels.push(Fn(() => {
      const gi = instanceIndex, sid = gi.div(S1), k = gi.mod(S1), o = sid.mul(S_SD), B = SD.element(o.add(1)), C = SD.element(o.add(2)), pr = PRX.element(C.x.toUint().mul(2));
      If(k.greaterThan(2).and(B.w.lessThan(pr.y)).and(pr.x.greaterThan(0.002)).and(SD.element(o.add(5)).x.greaterThan(0.5)), () => {
        const cell = cellOf(floor(STW.element(gi.mul(2)).xyz.div(cs))), slot = uint(0).toVar();
        slotAdd(atomicAdd, gcAtomic.element(cell), uint(1), slot);
        If(slot.lessThan(uint(SLOTS)), () => { giW.element(cell.mul(SLOTS).add(slot)).assign(gi); });
      });
    })().compute(P));
  }

  // ---- LOD, growth: per proxy, written to `prox` each frame (a few hundred floats)
  const lod = ov({ near: 12, far: 55, min: 0.2 }, def.lod), group = new THREE.Group(), state2 = { acc: 0, t: 0, grow: 0, growTo: 0, growT0: 0, growDur: 1.6, lodT: -1 };
  const frus = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere(), cam = new THREE.Vector3();
  const lodOf = new Float32Array(NP).fill(1), growOf = new Float32Array(NP), wasOn = new Uint8Array(NP);
  const easeOut = (x) => 1 - (1 - x) ** 3;      // back-out: grows with a little overshoot
  function update(camera, now) {
    state2.t = now; if (pool.pendingSweeps?.length) group.add(pool.pendingSweeps.shift().mesh);
    let active = 0;
    if (camera && now - state2.lodT > 0.15) {
      state2.lodT = now; camera.updateMatrixWorld(); pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frus.setFromProjectionMatrix(pm, undefined, revOf(camera)); cam.setFromMatrixPosition(camera.matrixWorld);
      def.proxies.forEach((p, i) => { sph.set(new THREE.Vector3(...p.center), p.bound ?? 1); const d = Math.max(cam.distanceTo(sph.center) - sph.radius, 0);
        lodOf[i] = !frus.intersectsSphere(sph) ? 0 : d >= lod.far * 1.3 ? 0 : d <= lod.near ? 1 : clamp(1 - (1 - lod.min) * smooth(lod.near, lod.far, d), lod.min, 1); });
    }
    const k = state2.growTo > 0.5 ? 1 : 0;
    def.proxies.forEach((p, i) => {
      const x = clamp((now - state2.growT0 - (p.growDelay ?? p.delay ?? 0)) / state2.growDur, 0, 1), gg = k ? easeOut(x) : 1 - smooth(0, 1, x), v = Math.max(gg, 0);
      growOf[i] = v; const lf = lodOf[i]; if (lf > 0 && v > 0.002) active++; const on = v > 0.002; prox[i * 8 + 3] = on && !wasOn[i] ? 1 : 0; wasOn[i] = on ? 1 : 0;
      prox[i * 8] = v; prox[i * 8 + 1] = lf > 0 ? lf + 1e-4 : 0; prox[i * 8 + 2] = 1 / Math.sqrt(Math.max(lf, 0.2));
    });
    proxA.needsUpdate = true; renderer._attributes?.update(proxA, 3);   // storage buffers are only uploaded when a binding group is created; the dynamic one is pushed by hand each time
    stats.activeProxies = active;
    pool.cull?.frame(camera);   // GPU culling (cull.js): one compute pass a frame compacts what each sweep draws, after this frame's levels of detail are uploaded
  }
  /* when each proxy starts growing: o = { origin: [x, y, z], speed (m/s, 2.5) | delayOf(center) -> s, delay (s), jitter (s, 0.5) } spreads it out, plus a seeded random share; no o = the proxy's own small delay */
  function spread(o) {
    def.proxies.forEach((p, i) => { const h = (hashStr(String(p.id ?? i)) % 1000) / 1000;
      if (o?.delayOf) p.growDelay = (o.delay ?? 0) + Math.max(0, o.delayOf(p.center ?? [0, 0, 0])) + (o.jitter ?? 0.5) * h;
      else if (o?.origin) { const c = p.center ?? o.origin, d = Math.hypot(c[0] - o.origin[0], c[1] - o.origin[1], c[2] - o.origin[2]); p.growDelay = (o.delay ?? 0) + d / (o.speed ?? 2.5) + (o.jitter ?? 0.5) * h; }
      else p.growDelay = (o?.delay ?? 0) + (p.delay ?? 0); });
  }
  const hashStr = (str) => { let x = 2166136261; for (let k = 0; k < str.length; k++) x = Math.imul(x ^ str.charCodeAt(k), 16777619); return x >>> 0; };
  const stats = { strands: N, particles: P, activeProxies: NP };
  function step(dt) {
    if (!N && !P) return;   // an empty pool (a streamed chunk that grew nothing) would bind zero-size buffers in its compute passes
    state2.acc = Math.min(state2.acc + dt, DT * 3); U.breathPh.value = state2.t;
    while (state2.acc >= DT) { state2.acc -= DT; for (const g of gridKernels) renderer.compute(g); dispatchAll(); }
  }
  const pool = { RST, lodOf, growOf, state2, S_SD, bufs: { sdA, restA, stateA, proxA }, THREE, TSL, env, S, S1, N, P, NP, get strands() { return strandsOf(); }, remap, sel: packed.sel ?? null, wind, U, SD, STR, PRX, group, stats, lod, update, step,
    grow(to, dur = 1.6, now = state2.t, o = null) { state2.growTo = to; state2.growT0 = now; state2.growDur = dur; spread(o); },
    setOffset(i, o) { mov.set([o[0], o[1], o[2], 0], i * 4); movA.needsUpdate = true; renderer._attributes?.update(movA, 3); const p = def.proxies[i]; p._c0 ??= p.center.slice(); p.center = [p._c0[0] + o[0], p._c0[1] + o[1], p._c0[2] + o[2]]; },
    setStrandCount: () => N, kernels, gridKernels, sweeps: [], attrs: ATS, dispose() { ATS?.dispose(); group.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); }); } };
  pool.frameAt = (sid, v) => strandFrame(pool, sid, v);
  pool.cull = def.cull === false ? null : createCull(pool); if (pool.cull) { const d0 = pool.dispose; pool.dispose = () => { pool.cull.dispose(); d0(); }; }
  (def.styles ?? []).forEach((st, k) => pool.sweeps.push(makeSweep(pool, lessDetail(st, def.detail), k)));
  // progressive reveal (def.progressive): the sweep styles that draw most strands go in at once, the others join one per frame, so the first picture does not wait for the shader code of every style
  const byCount = pool.sweeps.map((sw, i) => i).sort((a, b) => (pool.sweeps[b].count ?? 0) - (pool.sweeps[a].count ?? 0)), pendingSweeps = [];
  byCount.forEach((i, r) => { if (def.progressive && r >= 2 && (pool.sweeps[i].count ?? 0) > 0) pendingSweeps.push(pool.sweeps[i]); else group.add(pool.sweeps[i].mesh); });
  pool.pendingSweeps = pendingSweeps;
  return pool;
}

/**
 * A field that is only ever seen small (the moss carpet under the walker's eyes is 4.5 mm strands) does not need its full geometry: `detail` 1 = as designed, 0.5 = about 0.6 x the rings and 0.75 x the sides of every tube, blade, ribbon and pillow
 * (a 4-sided, 9-ring squiggle becomes a 3-sided, 6-ring one: 64 triangles -> 36), and the vertex shader runs once per vertex of every strand whatever its LOD, so this is a direct cut of the carpet's vertex cost.
 */
export function lessDetail(st, detail = 1) {
  if (!(detail < 1)) return st; const d = Math.max(0.2, detail), kind = st.kind;
  const o = { ...st }; if (st.rings) o.rings = Math.max(3, Math.round(st.rings * Math.pow(d, 0.7)));
  if (kind === 'tube') o.sides = Math.max(3, Math.round((st.sides ?? 6) * (0.5 + 0.5 * d))); else if (kind === 'pillow') o.cols = Math.max(3, Math.round((st.cols ?? 5) * (0.5 + 0.5 * d)));
  return o;
}

// ------------------------------------------------------------------------------------------------ the curve + frame of a strand (shared by the sweeps and by anything that rides a strand: cells, caps)
/** point, tangent, side/normal frame at v in [0, 1] along strand `sid` (uint node); reads the pool's current state. */
export function strandFrame(pool, sid, v) {
  const { TSL, S, S1, STR, SD } = pool, { float, vec3, normalize, cross, dot, length, max, min, floor, sin, cos, mix } = TSL;
  const s = v.mul(S), i = min(floor(s), float(S - 1)), f = s.sub(i), base = sid.mul(S1), iu = i.toUint();
  const pt = (n) => STR.element(base.add(n).mul(2)).xyz;
  const p0 = pt(max(iu, TSL.uint(1)).sub(1)), p1 = pt(iu), p2 = pt(iu.add(1)), p3 = pt(min(iu.add(2), TSL.uint(S)));
  const f2 = f.mul(f), f3 = f2.mul(f);
  const P = p1.mul(2).add(p0.negate().add(p2).mul(f)).add(p0.mul(2).sub(p1.mul(5)).add(p2.mul(4)).sub(p3).mul(f2)).add(p0.negate().add(p1.mul(3)).sub(p2.mul(3)).add(p3).mul(f3)).mul(0.5);
  const dP = p0.negate().add(p2).add(p0.mul(2).sub(p1.mul(5)).add(p2.mul(4)).sub(p3).mul(f.mul(2))).add(p0.negate().add(p1.mul(3)).sub(p2.mul(3)).add(p3).mul(f2.mul(3))).mul(0.5);
  const T = normalize(dP.add(vec3(0, 1e-4, 0))), fwAt = (n) => STR.element(base.add(n).mul(2)).w, fw = mix(fwAt(iu), fwAt(iu.add(1)), f), rw = mix(pool.RST.element(base.add(iu)).w, pool.RST.element(base.add(iu.add(1))).w, f);   // rw: the rest's w (a per-station width for lofted lines)
  const o = sid.mul(pool.S_SD), D = SD.element(o.add(3)), a = D.z, side = vec3(cos(a), 0, sin(a));
  let W = side.sub(T.mul(dot(side, T))); W = normalize(W.add(vec3(1e-4, 0, 1e-4)));
  return { P, T, W, N: cross(T, W), D, A: SD.element(o), C: SD.element(o.add(2)), B: SD.element(o.add(1)), fw, rw, sid };
}

// ------------------------------------------------------------------------------------------------ sweep styles
/** sRGB hex / [r,g,b] 0..1 -> linear THREE.Color */
export function color(THREE, c) { const col = new THREE.Color(); if (Array.isArray(c)) col.setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace); else col.set(c); return col; }

/**
 * style: {
 *   id, kind: 'blade' | 'ribbon' | 'tube' | 'pillow' | 'card', select: (strand) => bool, rings (cross-sections along the strand), sides (tube) / cols (ribbon, pillow),
 *   radius: { r0, tip, taper, swell, swellEnd, bulb }   half width / radius in m: r(t) = r0 (tip + (1-tip)(1-t)^taper) (1 + swell sin(pi min(t/swellEnd, 1))) + bulb at the end
 *   twist (rad along the strand), cup (blades: how much the normal bends across the width), depth (pillow: how far the middle of each ribbon bulges out, in half-widths), cover (pillow width scale)
 *   color: { a, b, c } base, middle, tip (sRGB), vary (per-strand brightness), seam (pillow: darker/glowing seams), fade (darken toward the base)
 *   glow:  { color, start, strength, pulse, pulseHz }   emissive toward the tip
 *   translucent: { strength }                           light through a thin strand (fine hair, petals): its own colour glows, more at grazing angles and toward the tip; only styles that ask get the nodes
 *   rim:   { color, strength, power }                    fresnel emission
 *   surface: { roughness, metalness }
 *   glass: { opacity, fresnel, thickness, tint, iridescence }   see-through; null = opaque
 *   order: renderOrder (inner things first)
 * }
 */
export function makeSweep(pool, st, k = -1) {
  const { THREE, TSL, wind, S, PRX } = pool, env = pool.env;
  const { Fn, uniform, storage, instanceIndex, float, vec2, vec3, vec4, mix, sin, cos, pow, normalize, cross, dot, length, max, min, abs, clamp: tclamp, positionGeometry, positionView, normalViewGeometry: normalView, varyingProperty, varying,
    transformNormalToView, faceDirection } = TSL;
  const smoothstep = (a, b, x) => { const t = tclamp(TSL.nodeObject(x).sub(a).div(TSL.nodeObject(b).sub(a)), 0, 1); return t.mul(t).mul(float(3).sub(t.mul(2))); }, pick = pickOf(TSL);
  let sel = pool.sel?.[k]; if (!sel) { sel = []; pool.strands.forEach((s, n) => { if (!st.select || st.select(s)) sel.push(n); }); }   // a packed pool brings its selection lists (the worker ran select on the strands)
  if (!sel.length) return { mesh: new THREE.Object3D(), tris: 0, count: 0, style: st, u: {}, setCount() {} };
  const kind = st.kind, rings = st.rings ?? (kind === 'blade' ? S + 1 : Math.max(S * 2, 8)), cols = kind === 'tube' ? (st.sides ?? 6) : (st.cols ?? (kind === 'pillow' ? 5 : 2));
  // ---- geometry: position.xy = (across or angle, along); one instance per selected strand
  const nu = kind === 'tube' ? cols + 1 : kind === 'card' ? 2 : cols, pos = new Float32Array((rings + 1) * nu * 3), idx = [], nr = kind === 'card' ? 1 : rings;
  for (let r = 0; r <= nr; r++) for (let c = 0; c < nu; c++) { const o = (r * nu + c) * 3; pos[o] = kind === 'tube' ? c / cols * TAU : -1 + 2 * c / Math.max(nu - 1, 1); pos[o + 1] = kind === 'card' ? r : r / rings; pos[o + 2] = 0; }
  for (let r = 0; r < nr; r++) for (let c = 0; c < nu - 1; c++) { const a = r * nu + c, b = a + 1, d = a + nu, e = d + 1; idx.push(a, d, b, b, d, e); }
  const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(idx); geo.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from({ length: pos.length }, (_, i) => (i % 3 === 1 ? 1 : 0)), 3)); const rep = Math.max(1, st.bundle?.count ?? st.repeat ?? 1); geo.instanceCount = sel.length * rep;   // bundle: K fibres around each selected strand (a twisted rope of lines); repeat: n copies (a tuft of leaf cards)
  const tr = kind === 'tube' && !st.bundle ? tubeRows(st, rings) : null; if (tr) applyRows(THREE, geo, tr, cols);       // caps and a lathe profile (tubeends.js): more rows, each with its own place, radius factor, axial offset and normal; null = the plain tube above
  const SEL = storage(new THREE.StorageBufferAttribute(Uint32Array.from(sel), 1), 'uint', sel.length).toReadOnly();

  // ---- parameters as uniforms (live editable through sweep.u / setParams)
  const R = ov({ r0: 0.02, tip: 0, taper: 0.6, swell: 0, swellEnd: 0.5, bulb: 0 }, st.radius), C = ov({ a: '#335533', b: '#558844', c: '#aacc66', vary: 0.25, seam: 0, fade: 0.5 }, st.color), G = ov({ color: '#ffffff', start: 0.8, strength: 0, pulse: 0.2, pulseHz: 0.4 }, st.glow);
  const RM = ov({ color: '#ffffff', strength: 0, power: 3 }, st.rim), SF = ov({ roughness: 0.6, metalness: 0 }, st.surface), GL = st.glass ? ov({ opacity: 0.45, fresnel: 0.6, thickness: 0.7, tint: '#ffffff', iridescence: 0 }, st.glass) : null;
  const u = { r0: uniform(R.r0), tip: uniform(R.tip), taper: uniform(R.taper), swell: uniform(R.swell), swellEnd: uniform(R.swellEnd), bulb: uniform(R.bulb), twist: uniform(st.twist ?? 0), cup: uniform(st.cup ?? 0), depth: uniform(st.depth ?? 0.35), cover: uniform(st.cover ?? 1.04),
    ca: uniform(color(THREE, C.a)), cb: uniform(color(THREE, C.b)), cc: uniform(color(THREE, C.c)), cd: uniform(color(THREE, C.d ?? C.c)), vary: uniform(C.vary), seam: uniform(C.seam), fade: uniform(C.fade),
    gcol: uniform(color(THREE, G.color)), gstart: uniform(G.start), gstr: uniform(G.strength), gpulse: uniform(G.pulse), ghz: uniform(G.pulseHz),
    rcol: uniform(color(THREE, RM.color)), rstr: uniform(RM.strength), rpow: uniform(RM.power),
    tint: uniform(color(THREE, GL?.tint ?? '#ffffff')), opacity: uniform(GL?.opacity ?? 1), gfres: uniform(GL?.fresnel ?? 0), gthick: uniform(GL?.thickness ?? 0), irid: uniform(GL?.iridescence ?? 0),
    bTwist: uniform(st.bundle?.twist ?? 1), fuseSwell: uniform(st.fuseSwell ?? 0.9), pulseAmp: uniform(st.pulse?.amp ?? 0), pulseHz: uniform(st.pulse?.hz ?? 0.45), faceWind: uniform(st.face?.wind ?? 0), faceCam: uniform(st.face?.camera ?? 0), twistNoise: uniform(st.twistNoise ?? 0), cardSize: uniform(st.cardSize ?? 0.08), ribs: uniform(st.ribs ?? 0), ribDepth: uniform(st.ribDepth ?? 0.1) };
  const CU = !GL && pool.cull ? pool.cull.sweep({ sel, rep, geo, kind, u, st, tr }) : null;      // GPU culling (cull.js): drawn indirectly from a compact list of packed (strand, copy); null = every instance, as before
  const vT = varyingProperty('float', st.id + 'T'), vA = varyingProperty('float', st.id + 'A'), vR = varyingProperty('float', st.id + 'R'), vN = varyingProperty('vec3', st.id + 'N');
  const ATS = pool.attrs ?? null, HU = ATS?.hub?.U, vG = ATS ? varyingProperty('float', st.id + 'G') : null;   // attributes: how touched the strand is, for the glow

  const radiusAt = (t) => {
    const taper = pow(float(1).sub(t), u.taper), r = u.r0.mul(u.tip.add(float(1).sub(u.tip).mul(taper))).mul(float(1).add(u.swell.mul(sin(tclamp(t.div(u.swellEnd), 0, 1).mul(Math.PI)))));
    return r.add(u.bulb.mul(smoothstep(0.82, 0.96, t)).mul(float(1).sub(smoothstep(0.97, 1.0, t))));
  };
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: SF.roughness, metalness: SF.metalness, side: THREE.DoubleSide, transparent: !!GL, depthWrite: !GL });
  mat.positionNode = Fn(() => {
    const ck = CU ? CU.iid().toVar('ck') : null, sid = CU ? ck.div(rep) : SEL.element(instanceIndex.div(rep)), kf = (CU ? ck : instanceIndex).mod(rep).toFloat(), g = positionGeometry, v = g.y, F = strandFrame(pool, sid, kind === 'card' ? float(1) : v), pr = PRX.element(F.C.x.toUint().mul(2));
    const live = F.B.w.lessThan(pr.y).and(pr.x.greaterThan(0.004)), rnd = F.D.w, stg = pool.U?.stagger ?? float(0), gS = TSL.clamp(pr.x.sub(F.B.w.mul(stg)).div(float(1).sub(stg)), 0, 1).toVar('gS');   // a pool without U (the baked loops of tiers-baked.js): no stagger
    const wf0 = CU ? CU.width(sid, pr, F.B.w) : pr.z, wf = st.minPx ? TSL.nodeObject(wf0).toVar('wf') : wf0;
    const r = (tr?.unit ? u.cover.mul(tr.unit) : st.widthFromRest ? F.rw.mul(u.cover) : radiusAt(v)).mul(gS).mul(wf).mul(F.A.w).mul(float(1).add(u.fuseSwell.mul(F.fw))).mul(float(1).add(u.pulseAmp.mul(sin(wind.U.time.mul(u.pulseHz).mul(TAU).sub(v.mul(2.4)).add(rnd.mul(3)))))).toVar('rr');
    // the far tier of thin strands: never thinner than minPx pixels at the strand's own distance, so a fine crown far off reads as fewer, pixel-wide strands (the cull's share already drops strands with distance; a strand fading out of its share fades here too: min(wf, 1)); tips a little finer than roots
    if (st.minPx) { u.minPx = uniform(st.minPx); const vp = TSL.modelViewMatrix.mul(vec4(F.P, 1)).xyz, px = length(vp).mul(2).div(TSL.cameraProjectionMatrix.element(1).y.mul(TSL.screenSize.y)); r.assign(max(r, px.mul(u.minPx).mul(0.5).mul(min(wf, 1)).mul(gS).mul(mix(float(1), float(0.45), v)))); }
    // the frame: the strand's own side vector (stable, no flips), optionally leaning toward the wind or the camera so a flat ribbon shows its face; then a twist = constant + per-strand + noise along the length
    const wdir = vec3(wind.U.wd.x, 0, wind.U.wd.y), wW0 = normalize(cross(F.T, wdir).add(vec3(1e-5, 0, 1e-5))), wW = wW0.mul(pick(dot(wW0, F.W).lessThan(0), float(-1), float(1))), cW0 = normalize(cross(F.T, normalize(TSL.cameraPosition.sub(F.P))).add(vec3(1e-5, 0, 1e-5))), cW = cW0.mul(pick(dot(cW0, F.W).lessThan(0), float(-1), float(1)));
    const W0 = normalize(mix(mix(F.W, wW, u.faceWind), cW, u.faceCam)), nzT = TSL.mx_noise_float(vec3(v.mul(2.5).add(rnd.mul(40)), wind.U.time.mul(0.25), rnd.mul(7))).mul(u.twistNoise);
    const th = u.twist.mul(v).add(rnd.mul(u.twist.mul(0.5))).add(nzT).add(kind === 'card' && rep > 1 ? kf.mul(TAU / rep) : float(0)), W = W0.mul(cos(th)).add(cross(F.T, W0).mul(sin(th))), Nn = cross(F.T, W);
    let p, n;
    if (kind === 'tube') {
      const a = g.x, d = W.mul(cos(a)).add(Nn.mul(sin(a))), rib = float(1).add(u.ribDepth.mul(cos(a.mul(u.ribs))));
      if (st.bundle) { const K = st.bundle.count, sK = Math.sin(Math.PI / K) * (st.bundle.cover ?? 1), rho = r.div(1 + sK), rf = rho.mul(sK), ang = kf.div(K).mul(TAU).add(u.bTwist.mul(v).mul(TAU)).add(rnd.mul(TAU)); p = F.P.add(W.mul(cos(ang).mul(rho))).add(Nn.mul(sin(ang).mul(rho))).add(d.mul(rf)); }
      else if (tr) { const ng = TSL.normalGeometry; p = F.P.add(F.T.mul(r.mul(ng.z))).add(d.mul(r.mul(rib).mul(g.z))); n = d.mul(ng.x).add(F.T.mul(ng.y)); }       // a row of a capped or lathe tube: axial offset ng.z, radius factor g.z, normal tilted along the axis
      else p = F.P.add(d.mul(r.mul(rib)));
      if (!tr) n = d;
    } else if (kind === 'pillow') {
      const rad = normalize(vec3(F.P.x.sub(F.D.x), 0, F.P.z.sub(F.D.y)).add(vec3(1e-5, 0, 0))), rho = length(vec2(F.P.x.sub(F.D.x), F.P.z.sub(F.D.y))), hw = rho.mul(Math.PI).div(max(F.C.w, 1)).mul(u.cover).mul(pr.x);
      const Nr = Nn.mul(pick(dot(Nn, rad).lessThan(0), float(-1), float(1))), uu = g.x, bulge = float(1).sub(uu.mul(uu)), dep = hw.mul(u.depth).mul(bulge);
      p = F.P.add(W.mul(uu.mul(hw))).add(Nr.mul(dep)); n = normalize(Nr.add(W.mul(uu.mul(u.depth).mul(1.6))));
    } else if (kind === 'card') {
      const sz = u.cardSize.mul(gS).mul(float(0.7).add(rnd.mul(0.6))), uu = g.x, tt = g.y; p = F.P.add(W.mul(uu.mul(sz))).add(F.T.mul(tt.mul(sz).mul(1.6))).add(Nn.mul(sin(wind.U.time.mul(2.1).add(rnd.mul(30))).mul(0.12).mul(sz))); n = Nn;
    } else {                                                                             // blade / ribbon: flat, width across W, the normal cupped a little across the width
      const uu = g.x; p = F.P.add(W.mul(uu.mul(r))); n = normalize(Nn.add(W.mul(uu.mul(u.cup)))); void positionView;
    }
    vT.assign(kind === 'card' ? g.y : v); vA.assign(g.x); vR.assign(rep > 1 ? TSL.fract(rnd.add(kf.mul(0.6180339))) : rnd); vN.assign(n);
    if (ATS) { const tr = ATS.row('touch', sid).toVar('trw'); vG.assign(tr.x.mul(0.8).add(tr.z.mul(0.2))); }
    return pick(live, p, F.P);
  })();
  const nodeN = varyingProperty('vec3', st.id + 'N'), tN = varyingProperty('float', st.id + 'T'), aN = varyingProperty('float', st.id + 'A'), rN = varyingProperty('float', st.id + 'R');   // read in the fragment stage by name (the VaryingNode form would re-assign them to zero in the vertex stage)
  mat.normalNode = transformNormalToView(normalize(nodeN)).mul(faceDirection);
  const t = tN, useD = !!C.d, base = useD ? mix(u.ca, u.cb, smoothstep(0, 0.35, t)) : mix(u.ca, u.cb, smoothstep(0, 0.55, t)), body0 = useD ? mix(base, u.cc, smoothstep(0.3, 0.72, t)) : mix(base, u.cc, smoothstep(0.4, 1, t)), body = useD ? mix(body0, u.cd, smoothstep(0.7, 1, t)) : body0;   // optional 4th colour stop (d): foot, belly, body, crown
  const seam = kind === 'pillow' ? pow(abs(aN), 6).mul(u.seam) : float(0);
  if (kind === 'card') { mat.opacityNode = float(abs(aN).lessThan(pow(sin(tN.mul(Math.PI)), 0.75))); mat.alphaTest = 0.5; mat.transparent = false; }     // a leaf outline cut from the card
  mat.colorNode = body.mul(float(1).add(rN.sub(0.5).mul(u.vary).mul(2))).mul(mix(float(1).sub(u.fade), 1, smoothstep(0, 0.45, t))).mul(float(1).sub(seam.mul(0.5)));
  if (st.streak) {                                                                     // optional fibre streak layer (gaps: giant fibre towers): fine long streaks along every fibre, so a big surface never reads smooth. Only styles that ask for it get the extra nodes.
    const sk = st.streak, fq = sk.freq ?? 14, n1 = TSL.mx_noise_float(vec3(rN.mul(61.3), t.mul(fq), rN.mul(7.7))), n2 = TSL.mx_noise_float(vec3(rN.mul(23.1).add(3.1), t.mul(fq * 3.7), float(1.7)));
    mat.colorNode = mat.colorNode.mul(float(1).add(n1.mul(0.55).add(n2.mul(0.3)).mul(sk.amount ?? 0.5)));
  }
  const vdir = normalize(positionView.negate()), ndv = abs(dot(normalize(normalView), vdir)), fres = pow(float(1).sub(ndv), u.rpow);
  const pulse = float(1).add(u.gpulse.mul(sin(wind.U.time.mul(u.ghz).mul(TAU).add(rN.mul(40)).sub(t.mul(3)))));
  let emis = u.gcol.mul(u.gstr).mul(smoothstep(u.gstart, 1, t)).mul(pulse).add(u.rcol.mul(u.rstr).mul(fres)).add(u.gcol.mul(seam.mul(u.gstr).mul(0.8)));
  if (st.translucent) { u.tl = uniform(st.translucent.strength ?? 0.5); emis = emis.add(mat.colorNode.mul(u.tl).mul(fres.mul(0.6).add(0.4)).mul(mix(float(0.3), float(1), smoothstep(0, 0.7, t)))); }
  if (GL) {
    const thick = float(1).sub(pow(float(1).sub(ndv), 2)).mul(u.gthick), hue = vec3(0.5, 0.5, 0.5).add(cos(vec3(0, 2.1, 4.2).add(ndv.mul(5.5)).add(t.mul(2.4)).add(rN.mul(6))).mul(0.5));
    mat.colorNode = mix(mat.colorNode, u.tint.mul(mat.colorNode.mul(1.6)), 0.35).mul(mix(float(1), hue, u.irid));
    mat.opacityNode = tclamp(u.opacity.mul(float(0.55).add(thick)).add(fres.mul(u.gfres)), 0, 1);
    emis = emis.add(hue.mul(u.irid).mul(fres).mul(0.5)); mat.roughness = Math.min(SF.roughness, 0.25);
  }
  if (env.lightGrid) emis = emis.add(env.lightGrid.at(TSL.positionWorld).mul(body).mul(1.0));          // light particles and attached lights (lights.js) light every recipe
  if (ATS) emis = emis.add(HU.glowColor.mul(0.6).add(body.mul(0.8)).mul(varyingProperty('float', st.id + 'G').mul(HU.glow)).mul(smoothstep(0.05, 1, t).mul(0.7).add(0.3)));   // a soft glow where it was touched, fading over seconds
  mat.emissiveNode = emis;
  const DBG = globalThis.RECIPE_DBG ?? 0; if (DBG === 1) mat.normalNode = null; if (DBG === 2) { mat.normalNode = null; mat.colorNode = vec3(1, 0, 0); mat.emissiveNode = vec3(0, 0, 0); } if (DBG === 3) { mat.emissiveNode = vec3(tN, aN.mul(0.5).add(0.5), rN); } if (DBG === 5) { mat.normalNode = vec3(0, 0, 1); mat.colorNode = vec3(0.2, 0.6, 0.2); mat.emissiveNode = vec3(1, 1, 0); } if (DBG === 6) { mat.normalNode = vec3(0, 0, 1); mat.colorNode = vec3(0.2, 0.6, 0.2); } if (DBG === 8) { mat.emissiveNode = mat.colorNode; mat.colorNode = vec3(0, 0, 0); } if (DBG === 9) { mat.emissiveNode = vec3(0, 0, 0); } if (DBG === 4) { mat.emissiveNode = nodeN.mul(0.5).add(0.5); }
  let usemat = mat; if (DBG === 7) { usemat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }); usemat.positionNode = mat.positionNode; usemat.colorNode = vec3(1, 1, 0); }
  const mesh = new THREE.Mesh(geo, usemat); if (GL) env.glass?.upgrade(usemat, mesh, { tint: u.tint, thickness: GL.thickness, absorb: 0.3 }); mesh.frustumCulled = false; mesh.renderOrder = st.order ?? 0; mesh.name = 'recipe-' + st.id; mesh.castShadow = false; mesh.receiveShadow = false;
  if (CU) CU.s.mesh = mesh;
  const tris = (tr ? geo.index.count : idx.length) / 3 * sel.length * rep;
  return { mesh, tris, count: sel.length, style: st, u, mat, setParams(p) { for (const [k, v] of Object.entries(p)) { const n = u[k]; if (!n) continue; if (v?.isColor) n.value.copy(v); else if (typeof v === 'string' || Array.isArray(v)) n.value.copy(color(THREE, v)); else n.value = v; } } };
}
