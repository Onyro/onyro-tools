// water.js: ONE WATER for every body of water in the system, as ONE SYSTEM with a shader per member: still lake (water-lake.js createLake: the shore baked from any ground, wind ripples with fetch and cat's paws, an exact planar mirror, reeds, lily pads, dawn mist) pond (this file: waterMaterial and createWaterBody, the light one for puddles, ponds, pools and shallows: one mirror, no flow textures, no SSR) flowing river (water-river.js: the flow-mapped surface over a baked flow, eddies, standing waves, caustics, SSR plus the planar mirror; river.js createRiver look 'clear' uses it), falls (water-fall.js: the sheet off a lip, mist, rainbow, spray, the plunge pool) fast rapids (water-rapids.js, opt-in: foam that travels, whitewater, a displaced surface, drops and jumps, shed eddies, spray) sea water-sea.js (GPU FFT waves by wind and fetch, the coastal swell bake, breaking surf, run-up, whitecaps; shoreline.js the shore field and its ground) glowing liquid light (water-river.js with the glow compiled in, bank.glow, point lights along it) One knob vocabulary for all of them (water-knobs.js WATER_SCHEMA: words, ranges, tiers essential / more / expert, the forms that read each), one palette (WATER_ROLES, waterFromPalette), presets, device tiers (WATER_TIERS) and the fit contract (fitWater). Every fix to it is a knob. Standard attributes through ATTRS: depth (aDepth), flow (aFlow), curveu (aAlong), across (aAcross), foam, wetness. WATER_SCHEMA, WATER_MEMBERS, WATER_PRESETS, WATER_ROLES, WATER_TIERS, waterDefaults(), waterKnobs(p), waterPreset(id, overrides), waterFromPalette(palette, knobs), waterFormFor(words) const h = await createWater(env, form, spec, knobs, o) form: 'pond' | 'lake' | 'river' | 'rapids' | 'falls' | 'sea' | 'glow' (or words: waterFormFor); spec: the member's own arguments (pond: createWaterBody's body; lake: { level, heightAt, bounds, seed }; river, rapids, glow: { line, heightAt, bed?, stones? }; falls: { lip, y, poolLevel, heightAt }; sea: { level, heightAt, coast }) -> the member's handle plus { member, form }; each member module is loaded only when asked for, so a puddle never pays for FFT waves THE POND (this file): const w = waterMaterial(env, knobs, o) o: { tier, frame: 'stream' | 'world', halfWidth } -> { material, uniforms, knobs, set(knobs), update({ sky, sun, light }), mirror, fitPlane, mirrorRules, markMirror, attach } a mesh drawn with it carries `aDepth` (m of water under the surface; <= 0 past the edge) and, for a stream, `aFlow` (vec2), `aAlong` (m), `aAcross` (-1..1 of o.halfWidth); w.attach(mesh) draws it opaque after the opaque scene and the glass (it reads the frame they drew). w.mirrorRules(scene, { skip, lights }): what the mirror leaves out. const b = createWaterBody(env, body, knobs, o) a lake, pond, pool, puddle or a stretch of shallows: body = { shape: 'rect' (x0, x1, z0, z1) | 'circle' (x, z, r) | 'mask' (x0, x1, z0, z1 and inside(x, z): a painted or photo-read region, SHADER-HARVEST wat-3's way), level (m), ground(x, z), cell (m) } -> { group, water (the material's handle), update(camera, light), stats, dispose() } shoreGround(env, knobs, { p, above, depth }) for a page's ground material: the bed under the water (sand and the river-pebble photo) and the dark wet band above the water line -> { bed (vec3 colour), wet (0..1), wetDark (a multiplier), rough (roughness under and at the water) } scatterStones(region, knobs, seed) stones and pebbles on the bed and up the shore: region = { area (m2), pick(rand) -> [x, z], groundAt, levelAt } -> rows [x, y, z, size, yaw, tilt, tiltDir, kind, tone, level] kind 'rock' (tone 0 grey, 1 ochre, 2 pale) or 'glass' (tone 0 round, 1 clear, 2 frosted); draw rocks with stoneMaterial, glass with the glass stone (component-glass-stone) stoneMaterial(env, knobs, { colour, level }) river stone: the knob tones (by instance), the CC0 river rock photo's light and dark (rock_01), wet-dark and glossy below the water fitWater(ref) -> knob values: ref = { water, bed, sky, words } crops of cropStats (fit-stats.js) The pond's one shader: REFRACTION of the frame behind, bent by the ripples by the depth; BEER-LAMBERT ABSORPTION along the view's path (clarity: the metres over which the water turns white light to `absorb`); SILT; CAUSTICS on the bed in the shallows; a PLANAR MIRROR of the sky, trees and banks (one mirrored render at reflectDetail of the screen; its plane fitted each frame to the water in view, so a river falling down a valley mirrors in place), the sky alone on a phone; FRESNEL; the SUN'S GLITTER on a finer ripple; a broken FOAM line and a soft fade at the edge. Ripples: the sea family's tileable ripple field (sea-waves.js seaNoise) in the water's frame, three taps, faded by the pixel's footprint. Its own scales of ripple, bend, glitter, caustics and foam are the vocabulary's times POND_SCALES (1 everywhere is the river's usual strength).
import { clampKnobs, mixHex, shadeHex, lumaOf, rgbOf, hexOf } from '../fit-stats.js';
import { seaNoise } from './sea-waves.js';
import { lazyPbr, lazyTap } from '../terrain/pbr.js';
import { mulberry, hashSeed } from '../util.js';
import { WATER_SCHEMA, WATER_MEMBERS, WATER_PRESETS, WATER_TIERS, POND_SCALES, waterDefaults, waterKnobs, waterPreset, waterFormFor, memberOfForm, fromPond, HANDBACK_PRESET_IDS } from './water-knobs.js';
export { WATER_SCHEMA, WATER_MEMBERS, WATER_PRESETS, WATER_TIERS, POND_SCALES, waterDefaults, waterKnobs, waterPreset, waterFormFor, memberOfForm, fromPond, HANDBACK_PRESET_IDS };

/*
 * palette roles: the colour knobs by role, so any palette recolours the water. A palette names them in roles.water ({ water, 'water-deep', silt, sand, stone, 'stone-warm', 'stone-pale',
 * 'water-glow', 'water-crest', mist }); roles only)
 */
export const WATER_ROLES = Object.fromEntries(Object.entries(WATER_SCHEMA).filter(([, d]) => d.role).map(([k, d]) => [k, d.role]));
export function waterFromPalette(pal, knobs = {}, o = {}) {
  const K = waterKnobs(knobs), R = pal?.roles?.water ?? pal?.palette?.roles?.water, ramps = pal?.roles?.ramps ?? pal?.palette?.roles?.ramps;
  if (R) { for (const [k, role] of Object.entries(WATER_ROLES)) if (R[role]) K[k] = R[role]; }
  else if (ramps && o.ramps !== false) { const b = ramps.blue ?? ramps.cool; if (b) K.deep = mixHex(K.deep, shadeHex(b[0], 0.55), 0.6); if (ramps.ivory) K.sand = mixHex(K.sand, ramps.ivory[1], 0.6); }
  return K;
}

export const WATER_ORDER = 61;   /* after the opaque scene and the glass members (glass-member.js GLASS_ORDER 60): the water reads the frame they drew */

/*
 * ONE ENTRY FOR EVERY MEMBER: the form (or plain words) picks the member and its shader; the member's module is imported only then. env:
 * members also take env.sun { dir, color } uniforms, env.ambient, env.sky(dir), env.fog, env.reducedMotion: water-river.js header). knobs: a preset id or values (over its defaults)
 */
export async function createWater(env, form, spec = {}, knobs = {}, o = {}) {
  const f = memberOfForm(form) ? form : waterFormFor(form) ?? 'pond';
  const K = typeof knobs === 'string' ? waterPreset(knobs) : waterKnobs(knobs), member = memberOfForm(f), tier = o.tier ?? 'desktop';
  let h;
  if (f === 'pond') h = createWaterBody(env, spec, K, { tier });
  else if (f === 'lake') { const M = await import('./water-lake.js'); h = M.createLake(env, { ...spec, knobs: K, tier }); }
  else if (f === 'sea') { const M = await import('./water-sea.js'); h = M.createSea(env, { ...spec, knobs: K, tier }); }
  else if (f === 'falls') { const M = await import('./water-fall.js'); h = M.createWaterfall(env, { ...spec, knobs: K, tier }); }
  else {
    const M = await import('./water-river.js');
    const rapids = f === 'rapids' ? (spec.rapids ?? WATER_PRESETS['whitewater-rapids'].scene.rapids) : undefined;
    /* with its bed given, the flow bake runs a task before the material and mesh (the page paints between); measures river:flow, river:build */
    let fields; const pm = (n, t) => { try { performance.measure('river:' + n, { start: t, end: performance.now() }); } catch { /* no User Timing */ } };
    if (spec.bed && !rapids && M.bakeFlow) { const tq = performance.now(), st = (spec.stones || []).map((s) => { const y = spec.bed.height(s.x, s.z); return { ...s, y, top: y + s.r * (s.rise ?? 1.25) }; }); fields = await (M.bakeFlowAsync ?? M.bakeFlow)(spec.bed, st, { cell: 0.5 }); pm('flow', tq); if (globalThis.document) await new Promise((r) => setTimeout(r, 0)); }
    const tb = performance.now();
    h = M.createRiver(env, { line: spec.line, heightAt: spec.heightAt, bed: spec.bed }, { knobs: K, tier, stones: spec.stones, rapids, ...(fields ? { fields } : {}), glow: f === 'glow' || K.glow > 0, auto: o.auto, order: o.order, mouth: spec.mouth }); pm('build', tb);
  }
  return Object.assign(h, { member, form: f });
}

/** the pond's own scales from the vocabulary (the inverse of water-knobs.js fromPond): clarity in metres to the absorption per metre, the strengths times POND_SCALES */
function pondScales(K) { const out = { ...K }; for (const [k, s] of Object.entries(POND_SCALES)) out[k] = K[k] * s; return out; }
/** absorption per metre (linear RGB) from the absorb colour and the clarity (metres): -ln(colour) / clarity */
function sigmaOf(THREE, P) {
  const c = new THREE.Color(P.absorb), s = 1 / Math.max(0.05, P.clarity);
  return new THREE.Vector3(-Math.log(Math.max(0.02, c.r)) * s, -Math.log(Math.max(0.02, c.g)) * s, -Math.log(Math.max(0.02, c.b)) * s);
}

export function waterMaterial(env, params = {}, o = {}) {
  const { THREE, TSL } = env, K = waterKnobs(params), tier = (WATER_TIERS[o.tier] ?? WATER_TIERS.desktop).pond;
  let P = pondScales(K);   /* the vocabulary (K, what set() takes and the handle's knobs show) on the pond's own scales (P) */
  const { float, vec2, vec3, vec4, mix, smoothstep, clamp, max, pow, exp, sqrt, abs, dot, normalize, reflect, sin, cos, positionWorld, positionView, cameraPosition, cameraViewMatrix, attribute, uniform, texture, fwidth, time, screenUV, viewportTexture, mx_noise_float } = TSL;
  const rip = seaNoise(THREE).ripple, S = P.rippleSize, X = P.stretch, fa = (P.flowAngle * Math.PI) / 180;
  const U = {
    sigma: uniform(sigmaOf(THREE, P)), deep: uniform(new THREE.Color(P.deep)), depthTint: uniform(P.depthTint), turbidity: uniform(P.turbidity), silt: uniform(new THREE.Color(P.silt)), bend: uniform(P.bend),
    ripple: uniform(P.ripple), flow: uniform(P.flow), reflect: uniform(P.reflect), wobble: uniform(P.wobble), glitter: uniform(P.glitter), glitterSize: uniform(P.glitterSize), caustics: uniform(P.caustics * tier.caustics),
    foam: uniform(P.foam), edge: uniform(P.edge), light: uniform(1), sunPower: uniform(o.sunPower ?? 3),
    top: uniform(new THREE.Color('#7fa6b4')), hor: uniform(new THREE.Color('#dfe4e0')), sunDir: uniform(new THREE.Vector3(0.3, 0.6, -0.7).normalize()), sunCol: uniform(new THREE.Color('#fff4e6')),
    flowDir: uniform(new THREE.Vector2(Math.cos(fa), Math.sin(fa))),
  };
  const m = new THREE.MeshBasicNodeMaterial(); m.name = 'water';
  const p = positionWorld, v = normalize(cameraPosition.sub(p)).toVar('wV'), dd = max(attribute('aDepth', 'float'), 0).toVar('wD');
  // the water's frame: across (m), along (m) and the way it runs; a stream carries its own, a lake or the sea runs along flowAngle
  let am, al, fl;
  if (o.frame === 'world') { fl = U.flowDir; al = dot(p.xz, fl).toVar('wAl'); am = dot(p.xz, vec2(fl.y.negate(), fl.x)).toVar('wAm'); }
  else { fl = attribute('aFlow', 'vec2').toVar('wFl'); al = attribute('aAlong', 'float').toVar('wAl'); am = attribute('aAcross', 'float').mul(o.halfWidth ?? 2).toVar('wAm'); }
  const ax = vec2(fl.y.negate(), fl.x), t = time.mul(U.flow);
  // RIPPLES: three taps of the ripple field in the water's frame (x across, y along), scales 1 : 0.43 : 0.19, each its own turn and drift; a fourth, finer one only for the glitter
  const tap = (sc, ang, dr, off) => {
    const c = Math.cos(ang), s2 = Math.sin(ang), uA = am.div(S * sc * X), uL = al.sub(t.mul(dr)).div(S * sc), u = vec2(uA.mul(c).sub(uL.mul(s2)), uA.mul(s2).add(uL.mul(c))).add(vec2(off, off * 1.7));
    const g0 = texture(rip, u).rg.sub(0.5).mul(2); return vec2(g0.x.mul(c).add(g0.y.mul(s2)).div(X), g0.y.mul(c).sub(g0.x.mul(s2)));
  };
  const foot = max(fwidth(al), 0.001).toVar('wFt'), keep = float(1).sub(smoothstep(S * 0.3, S * 2.2, foot)).toVar('wKeep');
  const calm = smoothstep(-0.5, 0.6, mx_noise_float(vec3(p.x.div(S * 16), 0, p.z.div(S * 16)))).mul(0.7).add(0.45);
  const amp = U.ripple.mul(1.6).mul(calm).mul(keep).mul(smoothstep(0, 0.05, dd).mul(0.7).add(0.3)).toVar('wAmp');
  const sl = tap(1, 0.0, 1, 0.13).mul(0.55).add(tap(0.43, 0.5, 0.7, 0.71).mul(0.3)).add(tap(0.19, -0.35, 1.4, 0.29).mul(0.22).mul(smoothstep(S * 0.6, S * 0.12, foot))).mul(amp).toVar('wSl');
  const slG = sl.add(tap(0.085, 1.1, 1.9, 0.53).mul(0.35).mul(U.ripple).mul(smoothstep(S * 0.3, S * 0.05, foot))).toVar('wSlG');
  const world = (s) => vec2(s.x.mul(ax.x).add(s.y.mul(fl.x)), s.x.mul(ax.y).add(s.y.mul(fl.y)));
  const tl = world(sl).toVar('wTl'), n = normalize(vec3(tl.x.negate(), 1, tl.y.negate())).toVar('wN'), tg = world(slG), nG = normalize(vec3(tg.x.negate(), 1, tg.y.negate()));
  const ndv = clamp(dot(n, v), 0.001, 1).toVar('wNdv'), dist = max(positionView.z.negate(), 0.5).toVar('wDist'), near = float(1).sub(smoothstep(40, 90, dist)).toVar('wNear');
  // REFRACTION: the frame behind, bent by the ripples' tilt (in view space) by the depth over the distance: none at the edge (the shore meets the water without a line), none far off
  const tiltV = cameraViewMatrix.mul(vec4(tl.x.negate(), 0, tl.y.negate(), 0)).xyz;
  const ruv = clamp(screenUV.add(vec2(tiltV.x, tiltV.y.negate()).mul(U.bend.mul(dd.min(1.5)).mul(1.4).mul(near).div(dist))), 0.001, 0.999);
  const behind = viewportTexture(ruv).rgb.toVar('wB');
  // CAUSTICS on the bed (SHADER-HARVEST wat-1: tideglass-cove's warped-ridge pattern, js/core.js causticPatternNode, MIT, Techartist): two noise fields summed, their zero line drawn thin and
  // warped, in drifting focus patches, finer the deeper; read at the bed point the sun reaches through this pixel's surface; faded in the first centimetres, with depth, far off and
  // where the bed behind is dark (in a shadow: the frame does not say where the sun reaches, its brightness does)
  const sunUp = smoothstep(-0.02, 0.1, U.sunDir.y).toVar('wSun'), tc = time.mul(0.6);
  const q = p.xz.sub(U.sunDir.xz.mul(dd).div(max(U.sunDir.y, 0.25))).div(S * 1.7).add(vec2(sin(tc.mul(0.31).add(p.z)).mul(0.08), cos(tc.mul(0.24).add(p.x)).mul(0.09))).toVar('wCq');
  const csc = float(2.65).div(dd.mul(0.21).add(1)), warp = mx_noise_float(vec3(q.mul(0.73), tc.mul(0.1)));
  const ca = mx_noise_float(vec3(q.mul(csc).add(warp.mul(0.6)), tc.mul(0.12))), cb = mx_noise_float(vec3(q.mul(csc.mul(1.13)).add(7), tc.mul(-0.09)));
  const focus = smoothstep(-0.12, 0.38, mx_noise_float(vec3(q.mul(0.67).add(21), tc.mul(0.065))));
  const ridge = pow(float(1).sub(smoothstep(0, warp.mul(0.035).add(0.058), abs(ca.add(cb.mul(0.56))))), 2.2).mul(pow(focus, 1.7));
  const caus = ridge.mul(smoothstep(0.04, 0.22, dot(behind, vec3(0.2126, 0.7152, 0.0722)))).mul(smoothstep(0.02, 0.15, dd)).mul(exp(dd.mul(-0.9))).mul(keep).mul(near).mul(U.caustics).mul(sunUp);
  const bed = behind.mul(float(1).add(caus.mul(2.6)));
  // ABSORPTION (Beer-Lambert) along the view's path through the water to the bed (the refracted ray: 1 to 1.5 times the depth), the scattered deep colour filling what is lost; silt on top
  const cosT = sqrt(clamp(float(1).sub(float(1).sub(ndv.mul(ndv)).div(1.769)), 0.2, 1)), path = dd.div(cosT).toVar('wPath');
  const T = exp(U.sigma.mul(path).negate()).toVar('wT');
  let water = bed.mul(T).add(vec3(U.deep).mul(U.light).mul(float(1).sub(T)).mul(U.depthTint));
  water = mix(vec3(U.silt).mul(U.light).mul(0.55), water, exp(U.turbidity.mul(path).mul(-2.5)));
  // THE MIRROR: the reflected ray's sky (a 'sky' mirror, a phone), or the planar mirror's image bent by the ripples
  const r = reflect(v.negate(), n).toVar('wR'), el = clamp(r.y, 0, 1);
  const sky = mix(vec3(U.hor), vec3(U.top), smoothstep(0.02, 0.7, el)).mul(U.light).add(vec3(U.sunCol).mul(pow(max(dot(r, U.sunDir), 0), 60).mul(0.4)).mul(sunUp));
  const planar = P.mirror === 'planar' && tier.mirror !== 'sky' && !!TSL.reflector;
  let mirrorNode = null, seen = sky;
  if (planar) {
    mirrorNode = TSL.reflector({ resolutionScale: Math.min(P.reflectDetail, tier.detail), bounces: false });
    // the mirror cached per view (Athenaion water-2's lesson: render the mirror once per camera pose): while the view and the mirror's plane hold still it redraws every mirrorRate frames
    const RB = mirrorNode.reflector, draw0 = RB.updateBefore.bind(RB), last = new Float32Array(17); let n = 0;
    RB.updateBefore = (frame) => {
      const e = frame.camera.matrixWorld.elements, tp = RB.target.matrixWorld.elements; let moved = Math.abs(last[16] - tp[13]) > 1e-4; for (let i = 0; i < 16; i++) if (Math.abs(last[i] - e[i]) > 1e-4) { moved = true; break; }
      if (!moved && RB.hasOutput && ++n % Math.max(1, P.mirrorRate) !== 0) return; for (let i = 0; i < 16; i++) last[i] = e[i]; last[16] = tp[13]; n = 0; return draw0(frame);
    };
    mirrorNode.uvNode = mirrorNode.uvNode.add(vec2(tl.x, tl.y.negate()).mul(U.wobble.mul(0.09)));
    seen = mirrorNode.rgb;
  }
  // FRESNEL, exact for a dielectric of index 1.333 (SHADER-HARVEST sea-4's maths, after poseidon's oceanSurfaceMaterial, MIT): 2 % looking straight down, a mirror at grazing angles
  const gF = sqrt(ndv.mul(ndv).add(0.7769)), fa1 = gF.sub(ndv).div(gF.add(ndv)), fb1 = ndv.mul(gF.add(ndv)).sub(1).div(ndv.mul(gF.sub(ndv)).add(1));
  const F = clamp(fa1.mul(fa1).mul(0.5).mul(fb1.mul(fb1).add(1)), 0, 1).mul(U.reflect).mul(smoothstep(0, U.edge, dd)).toVar('wF');
  // THE SUN'S GLITTER: a normalized highlight on the finer ripple (sharp pin-points to a broad sheen) with its own Fresnel
  const Hh = normalize(U.sunDir.add(v)), ex = mix(float(90), float(2600), U.glitterSize), vh = clamp(dot(v, Hh), 0, 1);
  const spec = pow(max(dot(nG, Hh), 0), ex).mul(ex.add(2).mul(0.125)).mul(float(0.02).add(float(0.98).mul(pow(float(1).sub(vh), 5))));
  const glit = vec3(U.sunCol).mul(U.sunPower).mul(spec.mul(U.glitter)).mul(sunUp).mul(smoothstep(0, U.edge, dd)).mul(keep.mul(0.6).add(0.4));
  // FOAM: a thin broken line in the last few centimetres, drifting
  const fo = smoothstep(0.045, 0.004, dd).mul(smoothstep(0.1, 0.55, mx_noise_float(vec3(al.sub(t.mul(0.6)).mul(2.2), am.mul(3.1), 0.5)))).mul(U.foam);
  let c = mix(water, seen, F).add(glit);
  c = mix(c, vec3(0.93, 0.95, 0.94).mul(U.light), fo);
  m.colorNode = c.sub(max(c.sub(3.5), 0).mul(0.7));
  const set = (k = {}) => {
    Object.assign(K, waterKnobs({ ...K, ...k })); P = pondScales(K); U.sigma.value.copy(sigmaOf(THREE, P)); U.deep.value.set(P.deep); U.silt.value.set(P.silt);
    for (const key of ['depthTint', 'turbidity', 'bend', 'ripple', 'flow', 'reflect', 'wobble', 'glitter', 'glitterSize', 'foam', 'edge']) U[key].value = P[key];
    U.caustics.value = P.caustics * tier.caustics; const a = (P.flowAngle * Math.PI) / 180; U.flowDir.value.set(Math.cos(a), Math.sin(a)); if (mirrorNode) mirrorNode.reflector.resolutionScale = Math.min(P.reflectDetail, tier.detail);
  };
  const update = (L = {}) => {
    if (L.sky?.top) U.top.value.copy(L.sky.top); if (L.sky?.horizon) U.hor.value.copy(L.sky.horizon); if (L.sun?.dir) U.sunDir.value.copy(L.sun.dir).normalize(); if (L.sun?.colour) U.sunCol.value.copy(L.sun.colour);
    if (L.sun?.power != null) U.sunPower.value = L.sun.power; if (L.light != null) U.light.value = L.light;
  };
  // the mirror's plane, fitted to the water in view (least squares y = a + b x + c z over the points ahead, weighted toward the camera): a river falling down its valley mirrors in place
  const Nv = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), Fw = new THREE.Vector3();
  const fitPlane = (pts, camera) => {
    if (!mirrorNode) return; camera.getWorldDirection(Fw); const cp = camera.position; let sw = 0, sx = 0, sz = 0, sy = 0, sxx = 0, szz = 0, sxz = 0, sxy = 0, szy = 0;
    for (const q of pts) { const dx = q.x - cp.x, dz = q.z - cp.z, d2 = dx * dx + dz * dz; if (d2 > 90 * 90 || dx * Fw.x + dz * Fw.z < -4) continue; const w = 1 / (1 + d2 / 400);
      sw += w; sx += w * dx; sz += w * dz; sy += w * q.y; sxx += w * dx * dx; szz += w * dz * dz; sxz += w * dx * dz; sxy += w * dx * q.y; szy += w * dz * q.y; }
    if (sw < 1e-6) return; const mx = sx / sw, mz = sz / sw, my = sy / sw, cxx = sxx / sw - mx * mx, czz = szz / sw - mz * mz, cxz = sxz / sw - mx * mz, cxy = sxy / sw - mx * my, czy = szy / sw - mz * my;
    const det = cxx * czz - cxz * cxz; let b = 0, c2 = 0; if (Math.abs(det) > 1e-4) { b = (cxy * czz - czy * cxz) / det; c2 = (czy * cxx - cxy * cxz) / det; }
    b = Math.max(-0.08, Math.min(0.08, b)); c2 = Math.max(-0.08, Math.min(0.08, c2));
    const T0 = mirrorNode.target; T0.position.set(cp.x + mx, my, cp.z + mz); Nv.set(-b, 1, -c2).normalize(); T0.quaternion.setFromUnitVectors(Z, Nv); T0.updateMatrixWorld(true);
  };
  // what the mirror leaves out (small things too low to read mirrored: a floor carpet) and the shadow maps it does not redraw: changed only while the mirrored camera draws
  const mirrorRules = (scene, { skip = [], lights = [] } = {}) => {
    if (!mirrorNode) return; const b0 = scene.onBeforeRender, a0 = scene.onAfterRender, vis = new Map(), au = new Map(), isMirror = (cam) => !!cam?.userData?.waterMirror;
    scene.onBeforeRender = function (...a) { if (isMirror(a[2])) { for (const o2 of skip) { vis.set(o2, o2.visible); o2.visible = false; } for (const l of lights) { au.set(l, l.shadow.autoUpdate); l.shadow.autoUpdate = false; } } return b0?.apply(this, a); };
    scene.onAfterRender = function (...a) { if (isMirror(a[2])) { for (const [o2, vv] of vis) o2.visible = vv; for (const [l, vv] of au) l.shadow.autoUpdate = vv; vis.clear(); au.clear(); } return a0?.apply(this, a); };
    return { skip, lights };   /* the lists stay live: push or splice to change them */
  };
  const markMirror = (camera) => { if (mirrorNode) mirrorNode.reflector.getVirtualCamera(camera).userData.waterMirror = true; };
  const attach = (mesh) => { mesh.renderOrder = Math.max(mesh.renderOrder ?? 0, WATER_ORDER); mesh.material = m; return mesh; };
  return { material: m, uniforms: U, knobs: K, tier: o.tier ?? 'desktop', set, update, mirror: mirrorNode, fitPlane, mirrorRules, markMirror, attach };
}

/** A BODY OF WATER that has no line: a lake, pond, pool, puddle, plunge pool or a stretch of sea shallows, a flat grid at its level over its ground (the depth from the ground at each vertex) */
export function createWaterBody(env, body = {}, knobs = {}, o = {}) {
  const { THREE } = env, shape = body.shape ?? 'rect', cell = body.cell ?? 0.5, ground = body.ground ?? (() => -1), level = body.level ?? 0;
  const box = shape === 'circle' ? { x0: body.x - body.r, x1: body.x + body.r, z0: body.z - body.r, z1: body.z + body.r } : { x0: body.x0, x1: body.x1, z0: body.z0, z1: body.z1 };
  const nx = Math.max(1, Math.round((box.x1 - box.x0) / cell)), nz = Math.max(1, Math.round((box.z1 - box.z0) / cell)), pos = [], dep = [], idx = [], inside = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = box.x0 + ((box.x1 - box.x0) * i) / nx, z = box.z0 + ((box.z1 - box.z0) * j) / nz; pos.push(x, level, z); dep.push(Math.max(-0.5, level - ground(x, z)));
    inside.push(shape === 'circle' ? Math.hypot(x - body.x, z - body.z) <= body.r * 1.02 : shape === 'mask' ? !!body.inside(x, z) : true); }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; if (!(inside[a] || inside[b] || inside[c] || inside[d])) continue; if (Math.max(dep[a], dep[b], dep[c], dep[d]) <= 0) continue; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aDepth', new THREE.Float32BufferAttribute(dep, 1)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
  const w = waterMaterial(env, knobs, { ...o, frame: 'world' }), mesh = new THREE.Mesh(g, w.material); mesh.name = 'water-body'; w.attach(mesh);
  const pts = [{ x: (box.x0 + box.x1) / 2, z: (box.z0 + box.z1) / 2, y: level }];
  if (w.mirror) { w.mirror.target.position.set(pts[0].x, level, pts[0].z); w.mirror.target.rotation.x = -Math.PI / 2; w.mirror.target.updateMatrixWorld(true); }
  mesh.onBeforeRender = (renderer, scene, camera) => { if (!camera.userData?.waterMirror) w.markMirror(camera); };
  const group = new THREE.Group(); group.name = 'water'; group.add(mesh); if (w.mirror) group.add(w.mirror.target);
  return { group, mesh, water: w, update(camera, L = {}) { w.update(L); void camera; }, stats: { tris: idx.length / 3, cells: [nx, nz], mirror: w.mirror ? 'planar' : 'sky' }, dispose() { g.dispose(); w.material.dispose(); group.removeFromParent(); } };
}

/** for a page's ground material: the bed under the water and the wet band above it. p: world position (vec3 node); above: m above the water there (node; negative under it); depth: m under (node) */
export function shoreGround(env, knobs = {}, { p, above }) {
  const { THREE, TSL } = env, K = waterKnobs(knobs), { float, vec2, vec3, mix, smoothstep, mx_noise_float, uniform } = TSL;
  const U = { sand: uniform(new THREE.Color(K.sand)), pebbles: uniform(K.pebbles), wetBand: uniform(K.wet), wetDark: uniform(K.wetDark) };
  const set = lazyPbr(THREE, TSL, 'river_small_rocks', { mean: [0.2, 0.18, 0.15] }), a = lazyTap(TSL, set, vec2(p.x, p.z).div(0.9), { rot: 0.7, lo: 0.25, hi: 2.2 });
  const grain = mx_noise_float(p.mul(5.3)).mul(0.06).add(1), patch = smoothstep(-0.35, 0.45, mx_noise_float(p.mul(0.35)));
  const bed = mix(vec3(U.sand).mul(grain), vec3(U.sand).mul(a.l), U.pebbles.mul(patch.mul(0.6).add(0.4)));
  const ragged = mx_noise_float(vec3(p.x.mul(1.7), 0, p.z.mul(1.7))).mul(U.wetBand.mul(0.35));
  const wet = float(1).sub(smoothstep(U.wetBand.mul(0.4), U.wetBand.add(0.001), above.sub(ragged))).toVar('sgWet');
  return { bed, wet, wetDark: float(1).sub(wet.mul(U.wetDark)), rough: mix(float(0.9), float(0.3), wet), uniforms: U };
}

/* stones and pebbles on the bed and up the shore: many small, few big, in loose clusters */
export function scatterStones(region, knobs = {}, seed = 1) {
  const K = waterKnobs(knobs), R = mulberry(hashSeed('water-stones', seed)), out = [], n = Math.round(region.area * K.stones), lo = Math.min(K.stoneMin, K.stoneMax), hi = Math.max(K.stoneMin, K.stoneMax);
  const clump = (x, z) => 0.5 + 0.5 * Math.sin(x * 0.9 + Math.sin(z * 0.7) * 2.1) * Math.cos(z * 0.8 - x * 0.3);
  for (let i = 0; i < n * 2 && out.length < n; i++) {
    const [x, z] = region.pick(R), g = region.groundAt(x, z), lv = region.levelAt(x, z), above = g - lv;
    if (above > K.shoreReach * 0.35 || R() > 0.35 + 0.65 * clump(x, z)) continue;
    const s = lo * Math.pow(hi / lo, Math.pow(R(), 2.4)), glass = R() < K.glassShare, t = R();
    out.push([+x.toFixed(3), +(g - s * 0.28).toFixed(3), +z.toFixed(3), +s.toFixed(3), +(R() * 6.283).toFixed(3), +(R() * 0.25).toFixed(3), +(R() * 6.283).toFixed(3), glass ? 'glass' : 'rock', glass ? (t < 0.3 ? 0 : t < 0.8 ? 1 : 2) : (t < 0.45 ? 0 : t < 0.75 ? 1 : 2), +lv.toFixed(3)]);
  }
  return out;
}

/*
 * one stone of unit size (instance it with its size): the glass stone's shape at a chosen detail (0 to 3: 48 to 660
 * triangles; an indexed sphere, so it shades smooth), for a near and a far tier
 */
export function pebbleGeometry(THREE, { roundness = 0.4, lumps = 0.45, seed = 1, detail = 2 } = {}) {
  const g = new THREE.SphereGeometry(0.5, [6, 10, 16, 22][detail] ?? 16, [4, 7, 11, 15][detail] ?? 11), p = g.attributes.position, v = new THREE.Vector3(), s = seed * 1.618, flat = 0.55 + 0.45 * roundness, wide = 1.18 - 0.18 * roundness;
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = 1 + lumps * (0.17 * Math.sin(v.x * 6.2 + v.y * 4.6 + s) + 0.1 * Math.sin(v.z * 9.4 - v.x * 3.8 + s * 2.1)); v.multiplyScalar(n); v.y *= flat; v.x *= wide; p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return g;
}

/** river stone: the tone by instance (o.colour, a vec3 node), the river rock photo's light and dark, wet-dark and glossy below the water (o.level: the water's level there, a float node) */
export function stoneMaterial(env, knobs = {}, o = {}) {
  const { THREE, TSL } = env, { float, vec2, vec3, mix, smoothstep, positionWorld, mx_noise_float, pow } = TSL, K = waterKnobs(knobs);
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.8, metalness: 0 }), p = positionWorld, set = lazyPbr(THREE, TSL, 'rock_01', { mean: [0.1896, 0.1541, 0.1151] });
  const a = lazyTap(TSL, set, vec2(p.x.add(p.y.mul(0.6)), p.z.sub(p.y.mul(0.4))).div(0.55), { lo: 0.45, hi: 1.7 }), base = o.colour ?? vec3(...new THREE.Color(K.stoneGrey).toArray());
  const lv = o.level ?? float(-1e4), wet = smoothstep(lv.add(0.05), lv.sub(0.01), p.y).toVar('stWet');
  const col = base.mul(a.l).mul(mx_noise_float(p.mul(9)).mul(0.07).add(1));
  m.colorNode = mix(col, pow(col, vec3(1.15)).mul(1 - K.wetDark * 0.5), wet); m.roughnessNode = mix(float(0.78), float(0.22), wet);
  return m;
}

/** knob values from a photo (the fit contract): ref = { water, bed, sky, words } of cropStats; the absorb colour is the water's hue over its bed's (what a metre of it does to white light),
 *  the deep its darkest, clarity from how much of the bed's contrast survives under it; words name a kind (peat, glacial, lagoon, puddle, pond, sea) when there is no crop */
export function fitWater(ref = {}) {
  const out = {}, W = ref.water, B = ref.bed, words = String(ref.words ?? '');
  // the words pick among every member's presets; waterFormFor(words) says which member draws it
  const kind = /puddle/i.test(words) ? 'rain-puddle' : /liquid light|glowing water/i.test(words) ? 'liquid-light' : /rapid|whitewater|white water|torrent/i.test(words) ? 'whitewater-rapids'
    : /waterfall|cascade|plunge/i.test(words) ? (/cascade/i.test(words) ? 'rock-cascade' : /tropic|jungle/i.test(words) ? 'tropical-falls' : 'plunge-fall') : /storm/i.test(words) && /sea|ocean|coast/i.test(words) ? 'stormy-sea'
    : /north sea|grey sea|gray sea|windy sea/i.test(words) ? 'north-sea' : /lagoon/i.test(words) ? 'tropical-lagoon' : /cove|mediterranean|aegean/i.test(words) ? 'mediterranean-cove'
    : /loch|peaty lake/i.test(words) ? 'scottish-loch' : /peat|bog|moor|tannin|amber/i.test(words) ? 'brook-peat-amber' : /glacial|milky river|rock flour/i.test(words) ? 'glacial-milky-river'
    : /muddy river|lowland river/i.test(words) ? 'muddy-lowland-river' : /muddy|murky|farm pond|silt/i.test(words) ? 'muddy-pond'
    : /tropical|reef|caribbean|maldiv/i.test(words) ? 'tropical-shallows' : /alpine|mountain lake|tarn/i.test(words) ? (/pond|pool/i.test(words) ? 'alpine-lake' : 'alpine-lake-still') : /ocean|open sea|deep sea|offshore/i.test(words) ? 'deep-sea'
    : /onyro|pearl|alien|dream/i.test(words) ? (/lake/i.test(words) ? 'onyro-pearl-lake' : 'onyro-pearl-water') : /river|stream|brook|creek|turquoise|limestone/i.test(words) ? 'river-clear-turquoise' : null;
  if (kind) Object.assign(out, WATER_PRESETS[kind].knobs);
  if (W?.colours?.length) {
    const cs = [...W.colours].sort((a, b) => b.luma - a.luma), med = W.median ?? cs[0].hex, dark = cs[cs.length - 1].hex, bedHex = B?.median ?? cs[0].hex;
    const wr = rgbOf(med), br = rgbOf(bedHex), ratio = wr.map((x, i) => Math.max(0.05, Math.min(1, x / Math.max(0.05, br[i])))), mxr = Math.max(...ratio);
    // the fit's own scales are the pond's, put into the vocabulary by fromPond: clarity in metres, ripple and glitter at the river's usual strength
    Object.assign(out, fromPond({ clarity: Math.max(0.15, Math.min(0.95, 0.35 + (B?.contrast ?? W.contrast ?? 0.1) * 2.5)), ripple: 0.1 + Math.min(0.6, (W.contrast ?? 0.1) * 1.6), glitter: Math.min(1, 0.3 + lumaOf(cs[0].hex) * 0.7) }));
    out.absorb = hexOf(ratio.map((x) => x / mxr)); out.deep = shadeHex(dark, 0.85);
    if (B?.median) out.sand = B.median;
  } else if (ref.sky?.median && !kind) out.deep = shadeHex(mixHex(ref.sky.median, '#0d4a55', 0.7), 0.8);
  return clampKnobs(WATER_SCHEMA, out);
}
