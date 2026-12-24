// Architecture's Library materials inside the city facade shader. The facade (sdk/src/city/facade.js) asks which of its pixels are one of the slots of sdk/src/shading/arch.js (wall kind 7 parts, the copper, slate and painted roof styles, white blank or banded masonry) and gets that slot's Library material evaluated once: one branch per material, so a pixel pays for its own stack only, and no screen derivatives inside (the stacks filter by the facade's own pixel footprint). archSurface(c) -> { marble, marbleW, lime, copper, slate, paint, paintTint, any, color, rough, metal, normal } (c: the facade's own values, see below) archLit(c, N, alb, rough, metal) the facade's light (sky irradiance, sun, AO, shadow) with a specular lobe and the sky's reflection: marble's soft sheen, copper's metal reflEnv(c, R) what a reflection sees: the sky above the horizon, the sunlit ground below (the facade's own sheen and glass can share it) The roles: stone:marble, plaster:white, metal:copper (input @patina: 0 brown copper, 1 verdigris), roof:slate; painted lime is plaster:coloured, drawn by the facade's own painted-plaster branch with paintTint. setArchFit('coppi', knobs) a fit's knobs (arch-fit.js fitCoppi) into every facade shader on the page: uniforms, no recompile (the route or a scene calls it once it has fitted the photo)
import { roleSurface } from './library.js';
import { ARCH, ARCH_ROOFS } from './arch.js';
import { COPPI_SCHEMA, COPPI_DEFAULTS, COPPI_BASE } from './arch-fit.js';
import { clampKnobs } from '../recipes/fit-stats.js';

// the coppi's knobs: one set of values per page, one set of uniforms per three.js instance (web/ and sdk/ copies), all set together
const FIT = { coppi: { ...COPPI_DEFAULTS } }, FITU = [];
const applyFit = (U) => { const K = FIT.coppi; for (const n of ['fresh', 'burnt', 'grey']) U[n].value.set(K[n]); for (const n of ['greyShare', 'freshShare', 'lichen', 'mortar', 'moss']) U[n].value = K[n]; };
// a fit is whole: a knob it leaves out is the default, not the last fit's
export function setArchFit(id, knobs = {}) { if (!FIT[id]) return null; FIT[id] = { ...COPPI_DEFAULTS, ...clampKnobs(COPPI_SCHEMA, knobs) }; for (const U of FITU) applyFit(U); return { ...FIT[id] }; }
function coppiUniforms(THREE, TSL) {
  let U = FITU.find((u) => u.THREE === THREE); if (U) return U;
  U = { THREE, base: new THREE.Color(COPPI_BASE) }; for (const n of ['fresh', 'burnt', 'grey']) U[n] = TSL.uniform(new THREE.Color()); for (const n of ['greyShare', 'freshShare', 'lichen', 'mortar', 'moss']) U[n] = TSL.uniform(0);
  FITU.push(U); applyFit(U); return U;
}

/**
 * c: { THREE, TSL, L (sRGB to linear vec3), kind, style (floats), P, Ng, px (metres per pixel), seed (0..1, the building's) }. Called before the facade's own wall code, so the bands are read
 * here the way the facade draws them (wall kind 6: courses of 0.314 m in fives, the last two the dark ones)
 */
export function archSurface(c) {
  const { THREE, TSL, L, kind, style, P, Ng, px, seed } = c, { float, vec3, select, mix, fract, floor, clamp, mx_noise_float } = TSL, env = { THREE, TSL };
  const bandB = kind.equal(6), blankB = kind.equal(5).or(bandB), course = floor(P.y.div(0.314)), altF = select(bandB.and(course.sub(floor(course.div(5)).mul(5)).greaterThan(2.5)), float(1), float(0));
  const bk = clamp(float(0.4).sub(px).div(0.25), 0, 1), bandK = bk.mul(bk).mul(float(3).sub(bk.mul(2)));
  const k7 = kind.equal(7), k1 = kind.equal(1), is = (s) => style.equal(s), any = (...b) => b.reduce((a, x) => a.or(x));
  const marbleW = blankB.and(is(7));                                                   // white blank or banded masonry is marble: a cathedral's walls, a campanile's stripes, a rich front's screen
  const marble = k7.and(any(is(ARCH.marble), is(ARCH.marbleDark))).or(marbleW);
  const lime = k7.and(is(ARCH.lime));
  const copper = any(k7.and(any(is(ARCH.copper), is(ARCH.verdigris))), k1.and(any(is(ARCH_ROOFS.copper), is(ARCH_ROOFS.verdigris))));
  const slate = any(k7.and(is(ARCH.slate)), k1.and(is(ARCH_ROOFS.slate)));
  const paint = any(k7.and(any(is(ARCH.limeRed), is(ARCH.limeBlue))), k1.and(any(is(ARCH_ROOFS.limeRed), is(ARCH_ROOFS.limeBlue))));
  const blue = any(k7.and(is(ARCH.limeBlue)), k1.and(is(ARCH_ROOFS.limeBlue)));
  const paintTint = select(blue, L(0.2, 0.36, 0.58), L(0.6, 0.2, 0.16));              // weathered lime paints, well short of the old saturated red and blue
  const h = (k) => fract(seed.mul(k).add(k * 0.37));
  // the dark band of a banded wall (and the dark marble slot): the same marble tinted green-black; a band under ~2 pixels fades to the mean of the two, as the facade's own bands do
  const darkK = select(k7, select(is(ARCH.marbleDark), float(1), float(0)), select(bandB, altF.mul(bandK).add(float(1).sub(bandK).mul(0.4)), float(0)));
  const marbleTint = mix(L(0.93, 0.92, 0.9), L(0.21, 0.25, 0.22), darkK);
  const verd = select(any(is(ARCH.verdigris).and(k7), is(ARCH_ROOFS.verdigris).and(k1)), float(1), float(0)), patina = mix(float(0), float(0.8), verd).add(h(23.9).mul(0.08));
  const kawara = k1.and(is(ARCH_ROOFS.kawara)), stoneSl = k1.and(is(ARCH_ROOFS.stoneSlate)), coppi = k1.and(is(ARCH_ROOFS.coppi)), CU = coppiUniforms(THREE, TSL);
  const color = vec3(0.7, 0.7, 0.7).toVar('archC'), rough = float(0.8).toVar('archR'), metal = float(0).toVar('archM'), normal = vec3(Ng).toVar('archN');
  const take = (R, k = 1) => { if (!R) return; if (R.color) color.assign(R.color.mul(k)); if (R.roughness) rough.assign(R.roughness); if (R.metalness) metal.assign(R.metalness); if (R.normal) normal.assign(R.normal); };
  const at = { p: P, n: Ng, filter: true, footprint: px };
  // the coursed roofs (kawara, stone slate, coppi): the Library stack gives the stuff, the courses are drawn here (each tile or stone its own tone, the lap's shadow and lip), so any mesh with
  // the roof style gets them; far off (a course under a few pixels) they fade to their mean. A course may also give each tile its own colour (tint, over the stack's base) and a cover
  // (over: the coppi's lichen crust, its lime mortar) before the shading
  const coursed = (R, K) => { take(R); if (K.tint) color.assign(color.mul(K.tint)); if (K.over) color.assign(mix(color, K.over.color, K.over.amount)); color.assign(color.mul(K.k)); normal.assign(TSL.normalize(normal.add(K.dn))); if (K.rough) rough.assign(rough.add(K.rough)); };
  if (c.detail !== false) {
    TSL.If(marble, () => take(roleSurface(env, 'stone:marble', { ...at, seed: h(11.3), tint: marbleTint })))
      .ElseIf(lime, () => take(roleSurface(env, 'plaster:white', { ...at, seed: h(13.7) }), 0.8))
      .ElseIf(copper, () => take(roleSurface(env, 'metal:copper', { ...at, seed: h(17.1), inputs: { patina } })))
      .ElseIf(slate, () => take(roleSurface(env, 'roof:slate', { ...at, seed: h(19.9) })))
      .ElseIf(kawara, () => coursed(roleSurface(env, 'roof:kawara', { ...at, seed: h(29.3) }), kawaraCourses(TSL, roofFrame(TSL, P, Ng, px, c.fuv ?? TSL.attribute('fuv', 'vec2'), seed))))
      .ElseIf(stoneSl, () => coursed(roleSurface(env, 'roof:stone-slate', { ...at, seed: h(31.7) }), stoneCourses(TSL, roofFrame(TSL, P, Ng, px, c.fuv ?? TSL.attribute('fuv', 'vec2'), seed))))
      .ElseIf(coppi, () => coursed(roleSurface(env, 'roof:coppi', { ...at, seed: h(37.3) }), coppiCourses(TSL, roofFrame(TSL, P, Ng, px, c.fuv ?? TSL.attribute('fuv', 'vec2'), seed), CU)));
  } else {                                                                              // the phone tier (no detail): each material's mean colour, no stacks
    color.assign(select(coppi, mix(mix(vec3(CU.burnt), vec3(CU.fresh), 0.2), vec3(CU.grey), CU.greyShare.mul(0.7)), select(kawara, L(0.3, 0.31, 0.33), select(stoneSl, L(0.33, 0.29, 0.24), select(marble, L(0.8, 0.79, 0.76).mul(marbleTint), select(lime, L(0.86, 0.85, 0.82), select(copper, mix(L(0.45, 0.3, 0.22), L(0.42, 0.6, 0.53), patina), L(0.3, 0.32, 0.36))))))));
    rough.assign(select(copper, mix(float(0.4), float(0.85), patina), float(0.7))); metal.assign(select(copper, float(1).sub(patina).mul(0.45), float(0)));
  }
  // lime-wash renewed at different times: broad patches of a brighter and a greyer white (a metre or two), and marble out of doors is honed by the weather, not polished
  const renew = mx_noise_float(P.mul(0.42).add(seed.mul(17))).mul(0.5).add(0.5);
  const colorOut = select(lime, color.mul(float(0.84).add(renew.mul(0.17))), color), roughOut = select(marble, rough.mul(0.6).add(0.3), select(kawara, rough.max(0.6), select(stoneSl, rough.max(0.88), select(coppi, rough.max(0.92), rough))));   // the coursed roofs' floors (kawara is satin, a cleft flag and old terracotta matte; coppi v2 0.92, fired clay with no glaze)
  return { marble, marbleW, lime, copper, slate, kawara, stoneSlate: stoneSl, coppi, paint, paintTint, any: any(marble, lime, copper, slate, paint, kawara, stoneSl, coppi), color: colorOut, rough: roughOut, metal, normal };
}

/*
 * what a reflection sees: the sky above the horizon, the sunlit ground below it. The old abs(R.y) mirrored a downward reflection into the sky, so every face turned down (an abacus,
 * a cornice's soffit, the foot of a kawara roll) caught the sky and the sun's disc as a white glint at a high sun. c: { TSL, U (the CityLook's uniforms), skyEnv }; R the reflected direction
 */
export function reflEnv(c, R) {
  const { TSL, U, skyEnv } = c, { vec3, max, mix, smoothstep } = TSL;
  const ground = vec3(U.gnd).add(vec3(U.sunCol).mul(max(U.sunDir.y, 0)).mul(0.07));
  return mix(ground, skyEnv(vec3(R.x, max(R.y, 0).add(0.05), R.z)), smoothstep(-0.12, 0.02, R.y));
}

/** c: { TSL, U (the CityLook's uniforms), lit ((n, albedo) -> the facade's diffuse light with its shadow and AO), skyEnv, V (camera to pixel), sh, aoK } */
export function archLit(c, N, alb, rough, metal) {
  const { TSL, U, lit, V, sh, aoK } = c, { float, vec3, mix, max, dot, pow, normalize, reflect } = TSL;
  // Fresnel with the roughness: a rough surface never reaches a mirror's white at a grazing view, so the slate and kawara roofs no longer glare white toward a low sun
  const ndv = max(dot(N, V.negate()), 0), F0 = mix(vec3(0.04, 0.04, 0.04), alb, metal), Fmax = max(vec3(float(1).sub(rough)).mul(0.85), F0), F = F0.add(Fmax.sub(F0).mul(pow(float(1).sub(ndv), 5)));
  // a matte surface sees the sky's average, not its bright band: the reflection fades out from rough 0.68 to a sixth by 0.93 (kawara at 0.62 keeps all of it)
  const matte = TSL.clamp(float(0.98).sub(rough).div(0.3), 0.15, 1);
  const gloss = float(1).sub(rough).pow(2), Rv = reflect(V, N), env = reflEnv(c, Rv).mul(F).mul(mix(float(0.12), float(1), gloss)).mul(matte).mul(aoK);
  const Hh = normalize(vec3(U.sunDir).sub(V)), spec = vec3(U.sunCol).mul(F).mul(pow(max(dot(N, Hh), 0), mix(float(6), float(260), gloss))).mul(mix(float(0.1), float(1.6), gloss)).mul(max(dot(N, U.sunDir), 0)).mul(sh);
  return lit(N, alb.mul(float(1).sub(metal))).add(env).add(spec);
}

// ---------------------------------------------------------------- coursed roofs: a roof's own frame, then the kawara's and the stone slates' courses in it
const h2 = (TSL, a, b) => TSL.fract(TSL.sin(a.mul(12.9898).add(b.mul(78.233)).add(0.5)).mul(43758.5453));
const ssf = (TSL, e0, e1, x) => { const t = TSL.clamp(TSL.float(x).sub(e0).div(TSL.float(e1).sub(e0)), 0, 1); return t.mul(t).mul(TSL.float(3).sub(t.mul(2))); };   // smoothstep safe with the edges in either order
/** the slope's frame: ru along the eave, s up the slope from the eave (m), its length S, t 0..1 when the mesh wrote fuv (see arch.js ARCH_ROOFS), the across and outward axes, the pattern's nearness */
function roofFrame(TSL, P, Ng, px, fuv, seed) {
  const { float, vec2, vec3, normalize, sqrt, max, clamp, select } = TSL;
  const nh = normalize(vec2(Ng.x, Ng.z).add(0.0001)), ru = P.x.mul(nh.y.negate()).add(P.z.mul(nh.x)), sinT = sqrt(max(float(1).sub(Ng.y.mul(Ng.y)), 0.04));
  const known = fuv.y.greaterThan(0.5), t = clamp(fuv.y.sub(1), 0, 1), S = max(fuv.x.div(sinT), 0.5), s = select(known, t.mul(S), P.y.div(sinT));
  return { ru, s, S, t, known, across: vec3(nh.y.negate(), 0, nh.x), out: vec3(nh.x, 0, nh.y), near: ssf(TSL, 0.1, 0.025, px), seed: seed.mul(255) };
}
/** grey kawara (sangawara): pan and roll 0.27 m across, courses of 0.24 m lapping up the slope, each tile its own smoke tone; the eave's course darker with its round end tiles' shadow, a
 *  stacked ridge band (noshi) at the top when the slope is known */
function kawaraCourses(TSL, f) {
  const { float, fract, floor, cos, abs, select, mix } = TSL, PI = Math.PI, w = 0.27, L = 0.24;
  const x = fract(f.ru.div(w)), col = floor(f.ru.div(w)), r = f.s.div(L), row = floor(r), rf = fract(r);
  const onRoll = x.greaterThan(0.64), rx = x.sub(0.64).div(0.36), px = x.div(0.64);
  const tilt = select(onRoll, cos(rx.mul(PI)).mul(0.85), cos(px.mul(PI)).mul(-0.32));                 // the roll's barrel and the pan's trough bend the normal across the slope
  const gap = ssf(TSL, 0.05, 0.0, abs(x.sub(0.64))).add(ssf(TSL, 0.035, 0.0, x)).mul(0.55), lap = ssf(TSL, 0.2, 0.0, rf), lip = ssf(TSL, 0.16, 0.0, rf).mul(0.55);
  const tone = h2(TSL, col.add(f.seed.mul(1.7)), row), smoke = float(0.86).add(tone.mul(0.26)).mul(float(1).sub(TSL.step(0.93, h2(TSL, col, row.add(9.1))).mul(0.18)));   // now and then a darker, newer tile
  const ridgeW = float(0.34).div(f.S), ridge = select(f.known, ssf(TSL, float(1).sub(ridgeW), float(1).sub(ridgeW.mul(0.8)), f.t), float(0));
  const eave = select(f.known, ssf(TSL, 0.3, 0.2, f.s), float(0)), eaveLip = select(f.known, ssf(TSL, 0.07, 0.0, f.s), float(0));
  const noshi = fract(f.s.div(0.055)), band = float(0.92).add(ssf(TSL, 0.0, 0.25, noshi).mul(0.14)).sub(ssf(TSL, 0.18, 0.0, noshi).mul(0.25));
  const tileK = smoke.mul(float(1).sub(gap.mul(f.near))).mul(float(1).sub(lap.mul(0.38).mul(f.near))).mul(float(1).sub(eave.mul(0.12)).sub(eaveLip.mul(0.35)));
  const k = mix(mix(float(0.97), tileK, f.near), band, ridge.mul(f.near));
  const dn = f.across.mul(tilt.mul(f.near).mul(float(1).sub(ridge)).negate()).add(f.out.mul(lip.mul(f.near).mul(float(1).sub(ridge))));
  return { k, dn };
}
/** Pennine stone slates: courses that diminish from 0.46 m at the eave to 0.15 m at the ridge (even 0.3 m when the slope is unknown), stones 1.2 to 2.2 times as wide as their course,
 *  joints that wander, a heavy lap (stone slates are thick), each stone its own tone and its own lie */
function stoneCourses(TSL, f) {
  const { float, fract, floor, abs, min, max, log, select, mix, mx_noise_float, vec3 } = TSL, a = 0.46, e = 0.15;
  const b = float(a - e).div(f.S), nKnown = log(float(a).div(max(float(a).sub(b.mul(f.s)), e * 0.8))).div(b), n = select(f.known, nKnown, f.s.div(0.3));
  const row = floor(n), rf = fract(n), hC = select(f.known, max(float(a).sub(b.mul(f.s)), e), float(0.3));
  const hr = h2(TSL, row, f.seed.add(3.3)), wS = hC.mul(float(1.2).add(hr.mul(1.0))), wob = mx_noise_float(vec3(f.ru.mul(2.2), f.s.mul(2.2), f.seed)).mul(0.06);
  const cx = f.ru.add(wob).add(hr.mul(7.3)).div(wS), col = floor(cx), cf = fract(cx), jd = min(cf, float(1).sub(cf)).mul(wS);
  const joint = ssf(TSL, 0.03, 0.006, jd), lap = ssf(TSL, 0.3, 0.0, rf), lip = ssf(TSL, 0.18, 0.0, rf).mul(0.32);    // the butt of a thick flag faces down the slope: 0.75 turned every course's foot to the sun
  const s1 = h2(TSL, col.add(f.seed), row), s2 = h2(TSL, col, row.add(17.7)), tone = float(0.78).add(s1.mul(0.28));     // 0.76..1.2 put the palest flags near white in daylight
  const k = mix(float(0.95), tone.mul(float(1).sub(joint.mul(0.55))).mul(float(1).sub(lap.mul(0.5))), f.near);
  const dn = f.out.mul(lip.add(s2.sub(0.5).mul(0.14)).mul(f.near)).add(f.across.mul(s1.sub(0.5).mul(0.12).mul(f.near)));
  return { k, dn, rough: joint.mul(0.08) };
}
/*
 * Tuscan coppi: rows of half-round terracotta 0.36 m apart across the slope, a convex cap over the joint of
 * two concave pans, courses of 0.40 m lapping up the slope (the caps half a course off the pans), each row laid by hand and wandering a little. Each tile its own colour from the fit's knobs
 * (U: arch-fit.js COPPI_SCHEMA): old tiles burnt red-brown, a few new bright orange ones, whole tiles and broad patches gone lichen grey, yellow-orange lichen rosettes on the caps, moss in
 * the pans near the eave; lime mortar beds the ridge caps and stops the caps' mouths at the eave (when the slope is known). Far off the rows fade to the mix of their colours
 */
function coppiCourses(TSL, f, U) {
  const { float, vec3, fract, floor, abs, select, mix, mx_noise_float, max, min, step } = TSL, P = 0.36, C = 0.4, cw = 0.23;
  const ci0 = floor(f.ru.div(P).add(0.5)), uu = f.ru.add(mx_noise_float(vec3(f.s.mul(0.9), ci0.mul(3.7), f.seed.mul(0.01))).mul(0.0175));
  const x = fract(uu.div(P).add(0.5)).sub(0.5), ax = abs(x), ci = floor(uu.div(P).add(0.5)), cover = ax.lessThan(cw), capK = select(cover, float(1), float(0));
  const colId = ci.mul(2).add(float(1).sub(capK)), off = capK.mul(0.5).add(h2(TSL, colId, f.seed).mul(0.15)), Ck = h2(TSL, colId.mul(0.37), f.seed).mul(0.1).add(0.94).mul(C);
  const r = f.s.div(Ck).add(off), row = floor(r), fv = fract(r);
  const th = h2(TSL, colId, row.add(f.seed)), th2 = h2(TSL, colId.mul(1.7), row.mul(3.1).add(f.seed.mul(1.3))), th3 = h2(TSL, row.add(0.71), colId.mul(2.3).add(f.seed));
  // the ridge band (caps along the ridge, segmented, bedded in mortar) and the eave
  const ridgeW = float(0.3).div(f.S), ridge = select(f.known, ssf(TSL, float(1).sub(ridgeW), float(1).sub(ridgeW.mul(0.8)), f.t), float(0));
  const seg = fract(f.ru.div(0.42)), segId = floor(f.ru.div(0.42)), segGap = float(1).sub(ssf(TSL, 0.0, 0.06, seg).mul(ssf(TSL, 1.0, 0.94, seg)));
  const bedM = float(1).sub(ssf(TSL, float(1).sub(ridgeW.mul(0.9)), float(1).sub(ridgeW.mul(0.62)), f.t)), eaveM = select(f.known, ssf(TSL, 0.13, 0.05, f.s).mul(capK), float(0));
  // each tile's colour, as a ratio over the Library stack's base (its grain and crust stay): burnt to a little orange, now and then a new one
  const newK = step(float(1).sub(U.freshShare), th2).mul(float(1).sub(ridge)), rTone = h2(TSL, segId, f.seed.add(5.5));
  // v2: each roof weathers on its own (one warm terracotta in sun, the next grey-brown and old), and each tile wanders between the two; never one flat orange
  const roofAge = h2(TSL, f.seed.mul(0.0131), f.seed.mul(0.0077).add(7.7)), worn = mix(vec3(U.burnt), vec3(U.grey), 0.5), wear = roofAge.mul(0.5).add(th3.mul(0.18));
  const body = mix(mix(vec3(U.burnt), vec3(U.fresh), mix(th, rTone, ridge).mul(0.35)), worn, wear), tile = mix(body, vec3(U.fresh), newK), base = vec3(U.base.r, U.base.g, U.base.b);
  const mean = mix(mix(vec3(U.burnt), vec3(U.fresh), float(0.15).add(U.freshShare.mul(0.8))), worn, roofAge.mul(0.5).add(0.09)), tint = mix(mean, tile, f.near).div(base);
  // lichen-grey crust: whole tiles and broad patches (a cap more than a pan), never a new tile; yellow rosettes on the caps; moss in the pans by the eave
  const big = mx_noise_float(vec3(f.ru.mul(0.35), f.s.mul(0.35), f.seed.mul(0.013))).mul(0.5).add(0.5), cv = th3.mul(0.6).add(big.mul(0.4)), gs = TSL.clamp(U.greyShare.add(roofAge.sub(0.5).mul(0.36)), 0, 0.9);
  const crustT = ssf(TSL, float(1.04).sub(gs), float(1.16).sub(gs), cv).mul(float(1).sub(newK)).mul(mix(float(0.6), float(1), capK));
  // a crust is a mottle over the tile (it showed as flat pale blocks), never the whole tile
  const fleck = mx_noise_float(vec3(f.ru.mul(3.1), f.s.mul(3.1), f.seed.mul(0.02))).mul(0.5).add(0.5), speck = mx_noise_float(vec3(f.ru.mul(11), f.s.mul(11), f.seed.mul(0.04))).mul(0.5).add(0.5);
  const crust = mix(gs.mul(0.5), crustT.mul(ssf(TSL, 0.25, 0.75, fleck.mul(0.6).add(speck.mul(0.4))).mul(0.8).add(0.05)), f.near);
  const ros = mx_noise_float(vec3(f.ru.mul(5.5), f.s.mul(5.5), f.seed.mul(0.03))), spot = ssf(TSL, float(0.62).sub(U.lichen.mul(0.25)), float(0.68).sub(U.lichen.mul(0.25)), ros).mul(mix(float(0.3), float(1), capK)).mul(U.lichen.mul(0.6).add(0.4)).mul(f.near);
  const mossN = mx_noise_float(vec3(f.ru.mul(1.3), f.s.mul(0.7), f.seed.mul(0.05))).mul(0.5).add(0.5), moss = ssf(TSL, 2.4, 0.0, f.s).mul(mix(float(0.65), float(0.2), capK)).mul(ssf(TSL, 0.35, 0.65, mossN)).mul(U.moss);
  const mortar = max(ridge.mul(max(segGap, bedM)), eaveM).mul(U.mortar).mul(mix(float(0.6), float(1), f.near)), limeC = vec3(0.56, 0.52, 0.43).mul(float(0.88).add(fleck.mul(0.2)));
  let overC = mix(vec3(U.grey).mul(float(0.62).add(th.mul(0.2)).add(speck.mul(0.15))), vec3(0.42, 0.24, 0.03), spot.div(max(crust.add(spot), 0.001)));
  overC = mix(mix(overC, vec3(0.02, 0.025, 0.012), moss.div(max(crust.add(spot).add(moss), 0.001))), limeC, mortar);
  const amount = max(max(max(crust, spot.mul(0.85)), moss.mul(0.8)), mortar).min(1);
  // the shading: the rows read as long planks; a deeper lap shadow and darker pans give the courses' rhythm
  const flank = ssf(TSL, cw, cw * 0.45, ax), chan = ssf(TSL, cw, 0.5, ax), lip = ssf(TSL, 0.0, 0.16, fv);
  const shade = select(cover, mix(float(0.58), float(1), flank), mix(float(0.48), float(0.68), chan)).mul(mix(float(0.38), float(1), lip)).mul(float(0.86).add(th.mul(0.28)));
  const k = mix(float(0.72), mix(shade, float(0.8).add(rTone.mul(0.25)).mul(mix(float(0.62), float(1), float(1).sub(segGap))), ridge), f.near);
  // the relief: a cap's barrel and a pan's trough bend the normal across the slope, each tile's foot tips toward the eave
  const tC = x.div(cw).mul(1.1), yP = ax.sub(cw).div(0.5 - cw), tP = select(x.greaterThan(0), float(1), float(-1)).mul(TSL.cos(yP.mul(Math.PI))).mul(0.45);
  const across = select(cover, tC, tP).mul(float(1).sub(ridge)), tilt = h2(TSL, colId, row.add(f.seed.mul(9))).sub(0.5).mul(0.08), dip = ssf(TSL, 0.14, 0.0, fv).mul(0.45).add(tilt);
  const dn = f.across.mul(across.mul(f.near)).add(f.out.mul(dip.mul(f.near).mul(float(1).sub(ridge))));
  return { k, tint, over: { color: overC, amount }, dn, rough: mortar.mul(0.08).add(crust.mul(0.06)) };
}
