// @part job: mist as a froxel volume (lit by the sun and lamps, light shafts), replacing the per-pixel mist post pass when the Env > Mist "Volume" switch is on froxel-mist.js: THE MIST AS A FROXEL VOLUME. The old mist pass (web/build.js mistPost) marches the field per half-resolution pixel (6-9 ms) and a change of the pass recompiles the finishing shader. Here the mist is a small view-aligned grid (X x Y x Z "froxels", exponential depth slices), filled once per frame by two compute passes and read by a cheap full-screen apply: 1. build (X*Y*Z threads) each froxel samples the SAME field and knobs the old mist used (fog.U: gain, haze, shaft, tint, sun and ambient colours, the four lamps; field.sampleHW: the painted/advected density, the field's own sun-through-the-mist light pass = the light shafts) and writes its scattering (ambient + lamps + haze, and the sun part kept apart because its phase depends on the view ray) and extinction. 2. integrate (X*Y threads) one thread per column walks the slices front to back: L += Li T (1 - exp(-sigma ds)), T *= exp(-sigma ds), storing the running (L, 1 - T) at each slice's far edge. 3. apply (in the finishing pass) the pixel's depth gives a slice coordinate; 8 fetches (bilinear in the screen, linear in depth) give (L, 1 - T): the colour is mixed in as before. No material is touched, nothing recompiles. Everything is a uniform, so a knob change (density, shafts, colours, lamps) costs no compile. Outdoors the field's occluder pass shades the shafts; inside a room given by roomAir the sun's first two cascades cut them (walls, furniture), the glass dims them (cascades.js sunGlass tau), and the room's own lamps (local-lights.js pack) light its air, each inside its own box. const v = createFroxelMist({ THREE, TSL, renderer, field, fog, camera, tier, sun, lights }); sun: the cascaded DirectionalLight (userData.cascades), lights: the local-lights registry (default globalThis.__localLights) v.update() (once a frame, before the render) v.apply(uvNode, viewZ) -> vec4 node (rgb, a) like mistPost Pure helpers: sliceDepth, sliceDepths, depthToSlice, integrateColumn, constantMist, froxelCost, BINDINGS.

import { loopEnd } from '../speed/gpu-bounds.js';
import { retireGpu } from '../recipes/cull.js';   /* the kernels and buffers go through the page's one retire queue (drawn frames, then the fence) */
import { LIGHT_BUDGET, lightLedger, froxelGrid, froxelSlab, froxelPlan } from '../speed/light-admit.js';   /* the grid checked, the first fill in slabs, published only once built and integrated */   /* a loop whose end comes from a uniform stops at a constant (loopEnd), so a garbage count never hangs the card */
export const GRIDS = { desktop: [160, 90, 64], phone: [96, 54, 40] };

/** the view depth of slice edge k of n (k = 0 is the near plane, k = n the far limit): exponential, so near slices are thin */
export const sliceDepth = (k, n, near, far) => near * Math.pow(far / near, k / n);
export const sliceDepths = (n, near, far) => Array.from({ length: n + 1 }, (_, k) => sliceDepth(k, n, near, far));
/** the continuous slice coordinate (0..n) of a view depth: the inverse of sliceDepth */
export const depthToSlice = (z, n, near, far) => Math.min(n, Math.max(0, n * Math.log(Math.max(z, near) / near) / Math.log(far / near)));

/** CPU reference of the integration pass: cells = [{ sigma, light: [r,g,b], ds }] front to back (light = the colour scattered toward the eye per unit extinction, ds = the ray length of the slice). Returns the running { L, a } after each cell, as the GPU stores them */
export function integrateColumn(cells) {
  let T = 1; const L = [0, 0, 0], out = [];
  for (const c of cells) { const a = Math.exp(-c.sigma * c.ds), k = T * (1 - a); L[0] += c.light[0] * k; L[1] += c.light[1] * k; L[2] += c.light[2] * k; T *= a; out.push({ L: L.slice(), a: 1 - T }); }
  return out;
}
/** a constant medium through the grid: the running opacity at each slice's far edge (what the integration pass must equal: 1 - exp(-sigma d)) */
export function constantMist(sigma, n, near, far, light = [1, 1, 1]) {
  const z = sliceDepths(n, near, far); return integrateColumn(Array.from({ length: n }, (_, k) => ({ sigma, light, ds: z[k + 1] - z[k] })));
}
/* the bill from the grid size: cells, memory (three vec4 buffers), density samples a frame, and a rough cost on a mid GPU (about 0.6 ns per froxel to build, 0.3 ns per froxel to integrate, 8 fetches a pixel to apply at 0.01 ns per fetch (cached, coherent)). */
export function froxelCost([X, Y, Z], pixels = 1920 * 1080) {
  const cells = X * Y * Z, bytes = cells * 16 * 3, buildMs = cells * 0.6e-6, integMs = cells * 0.3e-6, applyMs = pixels * 8 * 0.01e-6;
  return { cells, bytes, mb: +(bytes / 1048576).toFixed(1), samples: cells, buildMs: +buildMs.toFixed(2), integMs: +integMs.toFixed(2), applyMs: +applyMs.toFixed(2), totalMs: +(buildMs + integMs + applyMs).toFixed(2) };
}
/** the storage the kernels bind, for the tests and the map: name, element, count as a function of the grid */
export const BINDINGS = [
  { name: 'froxelScat', element: 'vec4', stage: 'build writes, integrate reads', count: ([X, Y, Z]) => X * Y * Z, note: 'rgb scattering (ambient + lamps + haze) x sigma, w sigma' },
  { name: 'froxelSun', element: 'vec4', stage: 'build writes, integrate reads', count: ([X, Y, Z]) => X * Y * Z, note: 'rgb the sun part x sigma (phase applied per column), w the slice length along the ray' },
  { name: 'froxelInteg', element: 'vec4', stage: 'integrate writes, apply reads', count: ([X, Y, Z]) => X * Y * Z, note: 'rgb running in-scattered light, w 1 - transmittance, at the slice far edge' },
];

/*
 * THE AIR OF THE ROOMS. A page part that knows its rooms (a villa, villa.js, while its interior is built)
 * gives their boxes (centre, half, yaw: the lamps' room boxes, as sunGlass) and a density (0..1, its card's Room air knob, or a function returning it): inside them the volume holds a thin even
 * air, lit by the sun's cascades (cut by the walls and the furniture, dimmed by the glass: the cascades' sunGlass tau) and by the room's own lamps (local-lights.js pack, each kept inside its
 * own box). Outside every box the field's mist is as before. roomAir(owner, null) gives it back. A map on globalThis, as the cascades' hints, so every copy of the module reads the same rooms
 */
export const ROOM_MAX = 16, LAMP_MAX = 16, AIR_SIGMA = 0.06, LAMP_AIR = 0.25;
/*
 * the rooms' air took the sun evenly (r3: walls +8 %, table +20 %, a soft lift, no beams). Now the sky's term is 0 indoors, the sun's light in the air
 * is scattered forward (Henyey-Greenstein ROOM_G: beams read looking towards the sun and fade away from it) and a little dust (ROOM_DUST x the air's sigma) lies only where the cascades say the
 * sun reaches, so the sun's path is denser than the shadowed air around it
 */
export const ROOM_G = 0.7, ROOM_DUST = 8;   /* desk r4 (sun alone, fresh cascades): dust 0 / 3 / 8 gave the shaft box 1.21 / 1.47 / 2.28 x its unlit neighbour */
/** the rooms' phase: Henyey-Greenstein for cos(view ray, towards the sun) = cs, normalised so g 0 gives 1 (the build's twin) */
export const roomPhase = (cs, g = ROOM_G) => (1 - g * g) / Math.pow(Math.max(1 + g * g - 2 * g * cs, 0.05), 1.5);
/** the sun's scattering per metre in the rooms' air at a point the cascades light by ls (0..1): (sigma + dust x sigma x ls) x ls; a shadowed point takes none (the build's twin, Node-tested) */
export const roomSunScat = (sigma, ls, dust = ROOM_DUST) => (sigma + dust * sigma * ls) * ls;
const ROOMS = Symbol.for('lens.froxel.rooms');
export function roomAir(owner, boxes = null, density = 0.35) { const M = (globalThis[ROOMS] ??= new Map()); if (boxes?.length && density) M.set(owner, { boxes, density }); else M.delete(owner); }
/** the boxes and the air the build reads: { n, density (the densest owner's, 0..1), A (centre xyz, sin yaw), B (half xyz, cos yaw) }; pure (Node-tested) */
export function roomPack() { const M = globalThis[ROOMS], A = [], B = []; let density = 0;
  if (M) for (const { boxes, density: d } of M.values()) { density = Math.max(density, typeof d === 'function' ? +d() || 0 : +d || 0); for (const b of boxes) { if (A.length >= ROOM_MAX) break; const y = b.yaw ?? 0; A.push([b.centre[0], b.centre[1], b.centre[2], Math.sin(y)]); B.push([b.half[0], b.half[1], b.half[2], Math.cos(y)]); } }
  return { n: A.length, density, A, B }; }
/** the CPU twin of the build's room cover at world point p: 0 outside every box, 1 inside one (a 0.15 m soft edge just inside the box, so the air never reaches through a wall) */
export function roomCover(p, P = roomPack()) { const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }; let g = 0;
  for (let i = 0; i < P.n; i++) { const a = P.A[i], b = P.B[i], cx = p[0] - a[0], cy = p[1] - a[1], cz = p[2] - a[2], lx = cx * b[3] - cz * a[3], lz = cx * a[3] + cz * b[3];
    g = Math.max(g, (1 - sm(b[0] - 0.15, b[0], Math.abs(lx))) * (1 - sm(b[1] - 0.15, b[1], Math.abs(cy))) * (1 - sm(b[2] - 0.15, b[2], Math.abs(lz)))); }
  return g; }
/** the room air's extinction per metre for a card density d (0..1) and the Mist dial m (0..1): thin (0.35 at the dial's 0.45: 0.021 / m, 12 % over 6 m) */
export const airSigma = (d, mist = 0.45) => AIR_SIGMA * Math.max(0, d) * (0.5 + mist * 1.1);

/** fix4-light-land (light-froxel-6): what a later slab of a cycle does when the light it would be built under is compared with the cycle's: 'same' (build it), 'restart' (the light changed and the
 *  cycle may still start again: the slabs so far are stale) or 'mixed' (it changed, but the cycle already started again max times: finish it with the newest light, counted) */
export const slabLight = ({ key, cycKey, restarts = 0, max = 2 }) => (key === cycKey ? 'same' : restarts < max ? 'restart' : 'mixed');
export function createFroxelMist({ THREE, TSL, renderer, field, fog, camera, tier = 'desktop', grid = null, far = null, near = 0.3, sun = null, lights = null, rooms = true }) {
  const { Fn, Loop, If, uniform, uniformArray, float, int, ivec2, vec2, vec3, vec4, instancedArray, instanceIndex, exp, log, pow, max, min, clamp, floor, dot, length, normalize, smoothstep, step, select, abs, cross, inverseSqrt, texture, textureLoad } = TSL;
  /* a grid given by a caller (an address override, a rig) is checked against whole numbers, each axis's range, cells, bytes and the device's binding limit; one that fails is the tier's own */
  const GV = froxelGrid(grid, GRIDS[tier === 'phone' ? 'phone' : 'desktop'], { maxBinding: renderer?.backend?.device?.limits?.maxStorageBufferBindingSize ?? Infinity }); if (GV.reason) console.warn('[froxel] grid refused:', GV.reason);
  const G = GV.grid, [X, Y, Z] = G, V = fog.U, U = field.U, FAR = far ?? Math.min(V.far.value, 1400), LN = Math.log(FAR / near);
  const scat = instancedArray(X * Y * Z, 'vec4').setName('froxelScat'), sunB = instancedArray(X * Y * Z, 'vec4').setName('froxelSun'), integ = instancedArray(X * Y * Z, 'vec4').setName('froxelInteg');
  /* the camera, written by update() itself (a compute dispatch is not a render: onRenderUpdate is not trusted to run for it) */
  const uInvP = uniform(new THREE.Matrix4()), uCamW = uniform(new THREE.Matrix4()), uOff = uniform(int(0));   /* uOff: the first froxel a build dispatch writes (the first fill's slabs; 0 after it) */
  const lamps = fog.lamps;   // the fog object's four lamp uniforms ({ pos, col }), exposed by fields/fog.js
  /* the rooms, the sun's first two cascades and the room's lamps, all uniforms (a knob, a lamp or a room changing compiles nothing). R.on 0 / R.sh 0: the rooms off / their sun unshadowed (A/B) */
  const R = { on: uniform(rooms ? 1 : 0), sh: uniform(1), n: uniform(int(0)), sigma: uniform(0), amb: uniform(new THREE.Vector3()), sun: uniform(new THREE.Vector3()), tau: uniform(1), lampN: uniform(int(0)), lampGain: uniform(1), g: uniform(ROOM_G), dust: uniform(ROOM_DUST), sd: uniform(new THREE.Vector3(0, 1, 0)),
    A: uniformArray(Array.from({ length: ROOM_MAX }, () => new THREE.Vector4()), 'vec4'), B: uniformArray(Array.from({ length: ROOM_MAX }, () => new THREE.Vector4(1, 1, 1, 1)), 'vec4'),
    L: uniformArray(Array.from({ length: LAMP_MAX * 7 }, () => new THREE.Vector4()), 'vec4'), M0: uniform(new THREE.Matrix4()), M1: uniform(new THREE.Matrix4()), d0: uniform(0), d1: uniform(0), b0: uniform(1e-4), b1: uniform(1e-4), s0: uniform(new THREE.Vector2(1, 1)), s1: uniform(new THREE.Vector2(1, 1)) };
  const casc = () => sun?.userData?.cascades?.node ?? null, mapOf = (i) => casc()?._shadowNodes?.[i]?.shadowMap?.depthTexture ?? null;
  const rayOf = (u, v) => { const r = uInvP.mul(vec4(u.mul(2).sub(1), float(1).sub(v.mul(2)), 1, 1)); return r.xyz.div(r.w); };   // the eye ray through a screen point (view space, z negative), the same convention as mistPost
  const zAt = (k) => float(near).mul(exp(k.mul(LN / Z)));   // sliceDepth(k, Z, near, FAR)
  /* the room cover at p (roomCover's twin) */
  const coverAt = (p) => { const g = float(0).toVar('roomIn'); Loop(loopEnd(R.n, ROOM_MAX), ({ i }) => { const a = R.A.element(i), b = R.B.element(i), c = p.sub(a.xyz), lx = c.x.mul(b.w).sub(c.z.mul(a.w)), lz = c.x.mul(a.w).add(c.z.mul(b.w));
    g.assign(max(g, float(1).sub(smoothstep(b.x.sub(0.15), b.x, abs(lx))).mul(float(1).sub(smoothstep(b.y.sub(0.15), b.y, abs(c.y)))).mul(float(1).sub(smoothstep(b.z.sub(0.15), b.z, abs(lz)))))); }); return g; };
  /* the sun's visibility at p from one cascade's map (1 outside it): one load against the receiver's depth, as the map's own compare (reversed depth handled) */
  const rev = !!renderer.reversedDepthBuffer;
  const visIn = (tex, M, sz, bias, p) => { const s = M.mul(vec4(p, 1)), uv = vec2(s.x, float(1).sub(s.y)), z = s.z, inside = uv.x.greaterThan(0).and(uv.x.lessThan(1)).and(uv.y.greaterThan(0)).and(uv.y.lessThan(1)).and(rev ? z.greaterThan(0) : z.lessThan(1));   /* inside the map's depth range: reversed, a point past the far side is z < 0 */
    const d = textureLoad(tex, ivec2(uv.mul(sz)).clamp(ivec2(0, 0), ivec2(sz.sub(1))), int(0)).x, lit = rev ? step(d, z.add(bias)) : step(z.sub(bias), d); return select(inside, lit, float(1)); };
  /* one lamp record (local-lights.js record, 7 vec4) at a point of air: llEval with the surface's cosine left out (the air scatters every way) */
  const lampAt = (i, p) => { const o = i.mul(7), r0 = R.L.element(o), r1 = R.L.element(o.add(1)), r2 = R.L.element(o.add(2)), r3 = R.L.element(o.add(3)), r4 = R.L.element(o.add(4)), r5 = R.L.element(o.add(5)), r6 = R.L.element(o.add(6));
    const q = p.sub(r0.xyz), dc2 = dot(q, q), area = r1.w.greaterThan(1.5), disc = r1.w.greaterThan(2.5), v = cross(r2.xyz, r3.xyz), cu0 = dot(q, r3.xyz), cv0 = dot(q, v), l = length(vec2(cu0, cv0)), ks = min(1, r4.x.div(max(l, 1e-6)));
    const cu = select(disc, cu0.mul(ks), clamp(cu0, r4.x.negate(), r4.x)), cv = select(disc, cv0.mul(ks), clamp(cv0, r4.y.negate(), r4.y)), lp = select(area, r0.xyz.add(r3.xyz.mul(cu)).add(v.mul(cv)), r0.xyz);
    const lv = lp.sub(p), d2 = max(dot(lv, lv), 1e-8), wi = lv.mul(inverseSqrt(d2)), ar = select(disc, r4.x.mul(r4.x).mul(3.14159265), r4.x.mul(r4.y).mul(4)), soft2 = r4.w.mul(r4.w).add(select(area, ar.div(3.14159265), float(0))), cone = dot(wi, r2.xyz).negate();
    const spot = select(r1.w.greaterThan(0.5).and(r1.w.lessThan(1.5)), smoothstep(r2.w, r3.w, cone), float(1)), front = select(area, max(cone, 0), float(1)), rr = dc2.div(r0.w.mul(r0.w)), w = max(0, float(1).sub(rr.mul(rr)));
    const b = p.sub(r5.xyz), lx = b.x.mul(r6.w).sub(b.z.mul(r5.w)), lz = b.x.mul(r5.w).add(b.z.mul(r6.w));
    const box = select(r4.z.greaterThan(0.5), float(1).sub(smoothstep(r6.x, r6.x.add(0.15), abs(lx))).mul(float(1).sub(smoothstep(r6.y, r6.y.add(0.15), abs(b.y)))).mul(float(1).sub(smoothstep(r6.z, r6.z.add(0.15), abs(lz)))), float(1));
    return r1.xyz.mul(w.mul(w).mul(spot).mul(front).mul(box).mul(step(dc2, r0.w.mul(r0.w))).div(d2.add(soft2))); };
  let T0 = null, T1 = null;
  const makeBuild = (withSun) => Fn(() => {
    const i = instanceIndex.toInt().add(uOff).min(int(X * Y * Z - 1)), x = i.mod(X), y = i.div(X).mod(Y), k = i.div(X * Y).toFloat(), u = x.toFloat().add(0.5).div(X), v = y.toFloat().add(0.5).div(Y);
    const dv = rayOf(u, v), len = length(dv).div(dv.z.negate()), ds = zAt(k.add(1)).sub(zAt(k)).mul(len), zm = zAt(k.add(0.5)), toW = (zz) => uCamW.mul(vec4(dv.mul(zz.div(dv.z.negate())), 1)).xyz;
    const wp = toW(zm).toVar(), S = field.sampleHW(wp), inR = coverAt(wp).mul(R.on).toVar(), sf = S.v.w.mul(S.w).mul(V.gain).mul(float(1).sub(inR)).toVar(), sa = R.sigma.mul(inR).toVar(), sh = V.haze, sg = sf.add(sa).add(sh);
    const Lf = V.tint.mul(V.ambCol.mul(S.l.y)).toVar();
    for (let l = 0; l < 4; l++) { const dd = length(wp.sub(lamps.pos[l].xyz)), r = lamps.pos[l].w; Lf.addAssign(lamps.col[l].mul(float(1).div(float(1).add(dd.mul(dd).div(r.mul(r)).mul(1.5)))).mul(float(1).sub(smoothstep(r.mul(2), r.mul(3.5), dd))).mul(V.lampGain)); }
    const La = R.amb.toVar(), Ls = float(1).toVar(), Rs = vec3(0, 0, 0).toVar(), dE = float(0).toVar();
    If(sa.greaterThan(1e-7), () => {
      Loop(loopEnd(R.lampN, LAMP_MAX), ({ i: j }) => { La.addAssign(lampAt(j, wp).mul(R.lampGain)); });
      if (withSun) {   /* two points of the slice (a quarter and three quarters through it), each read from the cascade that holds its depth: a sharper cut than one point a slice */
        const vsum = float(0).toVar();
        for (const f of [0.25, 0.75]) { const zz = zAt(k.add(f)), p = toW(zz), c0 = visIn(T0, R.M0, R.s0, R.b0, p), c1 = visIn(T1, R.M1, R.s1, R.b1, p);
          vsum.addAssign(select(zz.lessThan(R.d0), c0, select(zz.lessThan(R.d1), c1, float(1)))); }
        Ls.assign(vsum.mul(0.5).mul(R.sh).add(float(1).sub(R.sh)));
      }
      /* the sun's air, phased forward along this froxel's ray and thickened by dust only where the sun reaches (roomSunScat, roomPhase); it goes in the phase-free channel */
      const wd = normalize(uCamW.mul(vec4(dv, 0)).xyz), cs = dot(wd, R.sd), gg = R.g, hg = float(1).sub(gg.mul(gg)).div(pow(max(float(1).add(gg.mul(gg)).sub(gg.mul(2).mul(cs)), 0.05), 1.5));
      dE.assign(R.dust.mul(sa).mul(Ls)); Rs.assign(R.sun.mul(R.tau).mul(hg).mul(sa.add(dE)).mul(Ls));
    });
    scat.element(i).assign(vec4(Lf.mul(sf).add(La.mul(sa)).add(V.hazeCol.mul(sh)).add(Rs), sg.add(dE)));
    sunB.element(i).assign(vec4(V.tint.mul(V.sunCol).mul(S.l.x).mul(V.shaft).mul(sf), ds));
  })().compute(X * Y * Z);
  const kInteg = Fn(() => {
    const c = instanceIndex.toInt(), x = c.mod(X), y = c.div(X), dv = rayOf(x.toFloat().add(0.5).div(X), y.toFloat().add(0.5).div(Y)), dir = normalize(uCamW.mul(vec4(dv, 0)).xyz);
    const cs = dot(dir, U.sunDir), gg = V.g, phase = float(1).sub(gg.mul(gg)).div(pow(max(float(1).add(gg.mul(gg)).sub(gg.mul(2).mul(cs)), 0.05), 1.5)), sunK = float(0.35).add(phase.sub(0.35).mul(0.85));   // Henyey-Greenstein, mixed as in fog.js
    const T = float(1).toVar(), L = vec3(0, 0, 0).toVar();
    Loop(Z, ({ i: k }) => {
      const idx = c.add(k.mul(X * Y)), s = scat.element(idx), su = sunB.element(idx), a = exp(s.w.mul(su.w).negate()), li = s.xyz.add(su.xyz.mul(sunK)).div(max(s.w, 1e-5));
      L.addAssign(li.mul(T).mul(float(1).sub(a))); T.mulAssign(a); integ.element(idx).assign(vec4(L, float(1).sub(T)));
    });
  })().compute(X * Y);
  const fetch = (xi, yi, k) => { const idx = clamp(xi, 0, X - 1).add(clamp(yi, 0, Y - 1).mul(X)).add(clamp(k, 0, Z - 1).mul(X * Y)); return select(k.lessThan(0), vec4(0, 0, 0, 0), integ.element(idx)); };
  /** the pixel's mist: uvNode = the screen position, z = its view-space distance along the axis; returns vec4(colour of the mist, coverage), the sky (past 1400 m) untouched */
  const apply = (uvNode, z) => Fn(() => {
    const t = float(Z).mul(log(max(z, near).div(near))).div(LN).sub(1).clamp(-1, Z - 1), k0 = floor(t), kf = t.sub(k0), k = k0.toInt(), p = uvNode.mul(vec2(X, Y)).sub(0.5), i0 = floor(p), f = p.sub(i0), ix = i0.x.toInt(), iy = i0.y.toInt();
    const row = (kk) => { const a = fetch(ix, iy, kk), b = fetch(ix.add(1), iy, kk), c = fetch(ix, iy.add(1), kk), d = fetch(ix.add(1), iy.add(1), kk); return a.mul(float(1).sub(f.x)).add(b.mul(f.x)).mul(float(1).sub(f.y)).add(c.mul(float(1).sub(f.x)).add(d.mul(f.x)).mul(f.y)); };
    const m = row(k).mul(float(1).sub(kf)).add(row(k.add(1)).mul(kf));
    return vec4(m.xyz.div(max(m.w, 1e-4)), m.w.mul(float(1).sub(step(1400, z))));
  })();
  /* the build kernel: with the sun's cascades once their maps exist (their textures swapped in place if a map is replaced), without them before */
  const OWNER = { name: 'froxel mist' }; let kBuild = null, built = '', frame = 0, dead = false; const st = { builds: 0, rooms: 0, lamps: 0, sun: false, sigma: 0, tau: 1, grid: G.join('x'), gridRefused: GV.reason, fill: 0, slab: 0, skipped: 0, buildWait: 0, integWait: 0, readyFrame: null };
  const ensureBuild = () => { const m0 = mapOf(0), m1 = mapOf(1) ?? m0, key = m0 ? m0.uuid + ':' + m1.uuid : 'none';
    if (kBuild && key === built) return; if (key !== 'none' && T0 && st.sun) { T0.value = m0; T1.value = m1; built = key; return; }
    if (key !== 'none') { T0 = texture(m0); T1 = texture(m1); } if (kBuild) retireGpu(renderer, OWNER, [kBuild], null, { free: true }); kBuild = makeBuild(key !== 'none'); built = key; st.builds++; st.sun = key !== 'none'; };
  const syncRooms = () => {
    const P = rooms && R.on.value ? roomPack() : { n: 0, density: 0 }; R.n.value = P.n; for (let i = 0; i < P.n; i++) { R.A.array[i].fromArray(P.A[i]); R.B.array[i].fromArray(P.B[i]); }
    R.sigma.value = P.n ? airSigma(P.density, api.mistDial ?? 0.45) : 0; st.rooms = P.n; st.sigma = +R.sigma.value.toFixed(4); if (!P.n) { R.lampN.value = 0; st.lamps = 0; return; }
    /*
 * the light the room's air takes: the sun at the Shafts dial's strength, a trace of the sky through the windows, the room's own lamps (the brightest at the eye, LAMP_MAX of them).
 * Desk r1: sun x (0.6 + 2.2 shafts), sky 0.08, lamps 1 made a grey veil over View 9 (the table 2.7 x brighter); split by r2, about 90 % of it was the sun's air (View 9's glass walls let
 * the low sun into most of the room's air), so the sun's air is 0.05 + 0.4 shafts, the lamps' a glow (LAMP_AIR), the sky's a trace. api.gain.sun /.lamps /.sky: A/B for rigs
 */
    const sc = V.sunCol.value, sk = api.shaftDial ?? 0.28, K = api.gain; R.sun.value.set(sc.x, sc.y, sc.z).multiplyScalar((0.05 + 0.4 * sk) * K.sun); R.amb.value.copy(V.ambCol.value).multiplyScalar(0.02 * K.sky); R.lampGain.value = LAMP_AIR * K.lamps * V.lampGain.value;   /* K.sky 0 by default: the sky's term lifted the rooms' air evenly */
    if (sun) { sun.updateMatrixWorld(); sun.target?.updateMatrixWorld?.(); const a = new THREE.Vector3().setFromMatrixPosition(sun.matrixWorld), b = new THREE.Vector3(); if (sun.target) b.setFromMatrixPosition(sun.target.matrixWorld); a.sub(b); if (a.lengthSq() > 1e-8) R.sd.value.copy(a.normalize()); } else R.sd.value.copy(U.sunDir.value).normalize();   /* towards the sun: the cascades' own light */
    st.g = +R.g.value.toFixed(2); st.dust = +R.dust.value.toFixed(2); st.sunDir = R.sd.value.toArray().map((v) => +v.toFixed(3));
    const g = globalThis[Symbol.for('lens.cascades.glass')]; let tau = 1; if (g) for (const v of g.values()) tau = Math.min(tau, v.tau); R.tau.value = tau; st.tau = +tau.toFixed(3);
    const LR = lights ?? globalThis.__localLights; if (LR?.pack && LR.enabled !== false) { const e = camera.position, pk = LR.pack(LAMP_MAX, [e.x, e.y, e.z]), d = pk.data, n = Math.min(LAMP_MAX, pk.n); R.lampN.value = n; for (let j = 0; j < n * 7; j++) R.L.array[j].set(d[4 + 4 * j], d[5 + 4 * j], d[6 + 4 * j], d[7 + 4 * j]); st.lamps = n; } else { R.lampN.value = 0; st.lamps = 0; }
    syncCasc();
  };
  /*
 * the fresh chat's light-froxel-6): the cascade matrices go with the maps they read: synced before EVERY slab of a spread cycle (the maps are live textures the cascades redraw
 * while the camera moves, so a cycle's later slabs read them through the matrices of its first). The camera and the rooms stay one snapshot a cycle
 */
  const syncCasc = () => {
    const C = casc(); if (C && st.sun) { const s0 = C.lights[0].shadow, s1 = C.lights[Math.min(1, C.lights.length - 1)].shadow; R.M0.value.copy(s0.matrix); R.M1.value.copy(s1.matrix); R.d0.value = C.slices[0]?.[1] ?? 0; R.d1.value = C.slices[1]?.[1] ?? R.d0.value;
      R.s0.value.set(s0.mapSize.x, s0.mapSize.y); R.s1.value.set(s1.mapSize.x, s1.mapSize.y); R.b0.value = 0.04 / Math.max(1, s0.camera.far - s0.camera.near); R.b1.value = 0.06 / Math.max(1, s1.camera.far - s1.camera.near); }
  };
  /*
 * THE VOLUME IS PUBLISHED ONLY WHEN WHOLE. The first fill builds slabs of froxelSlab slices (at most LIGHT_BUDGET.froxel.firstCells an update), then one update integrates
 * them; only then is api.ready true (look-stack.js switches the mist to the volume at that point, the classic mist shows until then). After it, each update dispatches the build, and the
 * integration only once the build has run (each its own dispatch, checked against its pipeline: a kernel still compiling is not run, and the integration never reads a build that did not
 * happen), so what the apply reads is always one complete build integrated. On a busy frame (the light ledger) the update may skip up to maxSkip frames in a row: the last complete result shows
 */
  /*
 * THE SETTLED VOLUME GOES THROUGH THE HARD LINE TOO. The settled update was a full build plus integration every frame, skipped at most
 * maxSkip frames and then forced. Now every update is froxelPlan: a cycle snapshots the camera (uInvP, uCamW stay as they were until the cycle is integrated), builds as many slices as fit the
 * ledger's room under LIGHT_BUDGET.hardMs, and integrates once all are built and the integration fits; the apply reads the last integrated cycle meanwhile. At rest that is one whole cycle an
 * update (the look at rest unchanged); a busy frame spreads it; a frame with no room dispatches nothing. A new build kernel (the cascades' maps appearing) restarts the cycle.
 * THE KERNELS ARE NEVER REPLAYED LATE: the build's offset and count (uOff, kBuild.count) are reset after each dispatch, so nostall's late replay of a dispatch skipped while compiling would run
 * whatever they hold then (a requested slab turned into a full grid). a dispatch that did not run (ran: its pipeline and
 * version) is simply asked again by this update next frame (the producer retries)
 */
  const CELLS = X * Y * Z, SLAB = froxelSlab(G); let fill = 0, cycleBuilds = -1, done = false, cycKey = '', cycRestarts = 0;
  /*
 * fix4-light-land. EVERY SLAB IS BUILT FROM ONE LIGHT STATE
 * AND A CYCLE FROM ONE LIGHT: before each later slab the whole light is synced again (the sun's direction and colour, the rooms' air and lamps, the cascades: syncRooms), so a slab never pairs a new
 * shadow map with an old sun; and when the LIGHT itself changed since the cycle began (lightKey: the sun's direction and colour, quantised), the slabs built so far are stale: the cycle starts
 * again (st.lightRestarts), at most LIGHT_RESTARTS times a cycle, so a sun that keeps moving still gets a volume: past that the cycle is finished with the newest light and counted
 * (st.mixedLight: one integrated volume whose first slabs saw an older light, a bounded lag of one cycle). The camera stays one snapshot a cycle
 */
  const LIGHT_RESTARTS = 2, q3 = (v) => Math.round(v * 500), lightKey = () => { const d = U.sunDir.value, c = V.sunCol.value; let k = q3(d.x) + ',' + q3(d.y) + ',' + q3(d.z) + '|' + q3(c.x) + ',' + q3(c.y) + ',' + q3(c.z);
    if (sun) { sun.updateMatrixWorld(); const p = sun.matrixWorld.elements; k += '|' + q3(p[12]) + ',' + q3(p[13]) + ',' + q3(p[14]); } return k; };
  const noLate = (globalThis[Symbol.for('lens.compute.noLate')] ??= new WeakSet());
  const ran = (c) => { const P = renderer._pipelines, B = renderer.backend; if (!P?.has || !B?.get) return true; if (!P.has(c)) return false; const d = P.get(c); return !!d?.pipeline && (d.version === undefined || c.version === undefined || d.version === c.version) && B.get(d.pipeline)?.pipeline !== undefined; };
  const dispatchBuild = (off, n) => { noLate.add(kBuild); uOff.value = off; kBuild.count = n; try { renderer.compute(kBuild); return ran(kBuild); } finally { uOff.value = 0; kBuild.count = CELLS; } };
  noLate.add(kInteg);
  const api = { froxel: true, grid: G, near, far: FAR, ready: false, get kernels() { return [kBuild, kInteg]; }, cost: froxelCost(G), apply, bindings: BINDINGS.map((b) => ({ ...b, count: b.count(G) })), R, stats: st, mistDial: null, shaftDial: null, gain: { sun: 1, lamps: 1, sky: 0 },
    update() {
      if (dead) return; frame++; const L = lightLedger(), ns = LIGHT_BUDGET.ns.froxelCell * 1e-6, XY = X * Y, first = !api.ready;
      const nb = st.builds; ensureBuild(); if (st.builds !== cycleBuilds) { if (cycleBuilds >= 0 && !done) fill = 0; cycleBuilds = st.builds; }   /* a new build kernel mid-cycle: the cycle starts again */
      const plan = froxelPlan({ fill, Z, XY, ready: api.ready, done, room: L.room(), slab: SLAB, nsCell: ns });
      if (plan.begin) { fill = 0; done = false; }
      if (plan.n > 0 && plan.from === 0) { camera.updateMatrixWorld(); uInvP.value.copy(camera.projectionMatrixInverse); uCamW.value.copy(camera.matrixWorld); syncRooms(); cycKey = lightKey(); }   /* the cycle's camera and rooms: one snapshot for every slab and the integration */
      if (!plan.n && !plan.integrate) { st.skipped++; st.waitRoom = (st.waitRoom ?? 0) + 1; return; }   /* no room under the hard line this frame: a wait (the last integrated cycle shows) */
      const t0 = performance.now();
      if (plan.n && plan.from > 0) { const k = lightKey(), a = slabLight({ key: k, cycKey, restarts: cycRestarts, max: LIGHT_RESTARTS }); if (a === 'restart') { cycRestarts++; st.lightRestarts = (st.lightRestarts ?? 0) + 1; fill = 0; st.fill = 0; done = false; return; } if (a === 'mixed') { st.mixedLight = (st.mixedLight ?? 0) + 1; cycKey = k; } syncRooms(); }   /* light-froxel-6: the whole light, not only the cascades, for this slab */
      if (plan.n) { st.slab = plan.n; if (dispatchBuild(plan.from * XY, plan.n * XY)) { fill = plan.from + plan.n; st.fill = fill; L.spend('froxel', plan.n * XY * ns, { transient: first }); } else { st.buildWait++; return; } }
      if (plan.integrate && fill >= Z) { renderer.compute(kInteg); if (ran(kInteg)) { if (first) st.readyFrame = frame; api.ready = true; done = true; cycRestarts = 0; st.cycles = (st.cycles ?? 0) + 1; L.spend('froxel', XY * Z * 0.33 * ns, { transient: first }); } else st.integWait++; }
      if (st.builds !== nb) st.firstMs = +(performance.now() - t0).toFixed(1);
    },   /* firstMs: the dispatch that made a new build kernel */
    /** for rigs: n dispatches timed to the queue's end, ms each (the page's own frames go on between) */
    async bench(n = 20) { const dev = renderer.backend?.device; if (!dev) return null; this.update(); await dev.queue.onSubmittedWorkDone(); const t0 = performance.now(); for (let k = 0; k < n; k++) renderer.compute([kBuild, kInteg]); await dev.queue.onSubmittedWorkDone(); return +((performance.now() - t0) / n).toFixed(3); },
    get frames() { return frame; },
    /*
 * detached first (update dispatches nothing from now on, ready false), then BOTH kernels and the three buffers go through the retire queue: disposed once two
 * drawn frames have passed and the GPU answered (cull.js retireGpu, free: true). The integration kernel was never disposed before. The owner switches the apply away first (look-stack's setMistPost)
 */
    dispose() { if (dead) return api.retired; dead = true; api.ready = false; api.retired = retireGpu(renderer, OWNER, [kBuild, kInteg, ...[scat, sunB, integ].map((b) => b.value ?? b)], null, { free: true }); kBuild = null; return api.retired; },
    get dead() { return dead; } };
  return api;
}
/*
 * fix4-light-land: THE OWNER'S RETIRE. The look stack calls this when the volume is no longer wanted (the Env switch off, the mist off, the stack
 * disposed). The volume is disposed (its dispose: detached, then both kernels and three buffers through the GPU retire queue) only once (a) it is still unwanted, (b) no finishing graph reads it
 * any more (held(vol) === false: the live post graph and its candidate were built without it; true or unknown (null) keeps it: a look change still waiting keeps drawing the old graph), and
 * (c) graceMs passed (a quick off and on reuses it, no recompile). Wanted again: the retire ends and the volume stays. -> { cancel(), get state() } ; state 'waiting', 'kept', 'disposed'
 */
export function retireVolumeWhenFree(vol, { held, wanted = () => false, later = (f, ms) => setTimeout(f, ms), now = () => performance.now(), every = 2000, graceMs = 20000, onGone = null } = {}) {
  const t0 = now(); let state = 'waiting', n = 0;
  const look = () => { if (state !== 'waiting') return; if (!vol || vol.dead) { state = 'disposed'; return; } n++;
    if (wanted()) { state = 'kept'; return; }
    let h = null; try { h = held ? held(vol) : null; } catch (e) { h = null; }
    if (h !== false || now() - t0 < graceMs) { later(look, n < 30 ? every : 10000); return; }
    state = 'disposed'; try { vol.dispose(); } catch (e) { console.warn('froxel mist: dispose', e?.message ?? e); } try { onGone?.(vol); } catch (e) { /* the owner's bookkeeping */ } };
  later(look, Math.min(every, graceMs)); return { cancel() { if (state === 'waiting') state = 'kept'; }, get state() { return state; } };
}
