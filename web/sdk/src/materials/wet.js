import { nodeKit } from '../weather/util.js';
// wet.js: ONE wet surface for every reader of the `wetness` attribute (attrs/registry.js). Wet by water only (no rain here): the beach at the waterline (the sea's swash map, sea.attr('wet')), lake and river banks, sea rocks in the splash zone. Numbers from S36: porosity = (1 - metal) x the DRY roughness pores wp = min(w, 0.6) / 0.6: albedo -> mix(albedo, albedo^1.6, wp x porosity), roughness x (1 - wp / 3) film wf = smoothstep(0.6, 1, w), none under water: roughness -> mix(r, 0.07, wf); the caller flattens its bump by wf on up-facing ground cavities wet first: w + cavity x 0.2; dark ground never goes below 0.55 x its dry albedo (the lane's gate: wet/dry 0.55-0.70) const { color, roughness, film } = wetSurface(TSL, { color, roughness, wetness, metal?, cavity?, under? }) wetSurfaceJS(albedo, roughness, wetness) is the same in numbers
export const WET = { poreAt: 0.6, poreExp: 1.6, floor: 0.55, poreRough: 1 / 3, filmFrom: 0.6, filmRough: 0.07, cavity: 0.2 };

export function wetSurface(TSL, { color, roughness, wetness, metal = null, cavity = null, under = null }) {
  const { float, vec3, mix, smoothstep, clamp, pow, max } = TSL, r0 = clamp(roughness, 0, 1);
  const por = metal ? float(1).sub(metal).mul(r0) : r0, w = clamp(cavity ? wetness.add(cavity.mul(WET.cavity)) : wetness, 0, 1);
  const wp = w.min(WET.poreAt).div(WET.poreAt), c0 = max(color, vec3(0)), dark = max(pow(c0, vec3(WET.poreExp)), c0.mul(WET.floor));
  const film = smoothstep(WET.filmFrom, 1, w).mul(under ? float(1).sub(under) : float(1));
  return { color: mix(c0, dark, wp.mul(por)), roughness: mix(r0.mul(float(1).sub(wp.mul(WET.poreRough))), float(WET.filmRough), film), film, wetness: w };
}

export function wetSurfaceJS(a, r, w, metal = 0) {
  const ss = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  w = Math.min(1, Math.max(0, w)); const por = (1 - metal) * r, wp = Math.min(w, WET.poreAt) / WET.poreAt, f = ss(WET.filmFrom, 1, w);
  const albedo = a + (Math.max(a ** WET.poreExp, a * WET.floor) - a) * wp * por, rough = r * (1 - wp * WET.poreRough); return { albedo, roughness: rough + (WET.filmRough - rough) * f, film: f };
}

/* snow sparkle: glints of a 46-per-metre cell grid that blink with the view, near the camera only, inside the snow mask m; callers (the rain surface, surface-weather) share it */
export function snowSparkle(TSL, K, P, m, amount = 1) {
  const { floor, step, length, cameraPosition } = TSL, dist = length(cameraPosition.sub(P)), V = cameraPosition.sub(P).div(dist.max(0.001)), cell = floor(P.mul(46)), vcell = floor(V.xz.mul(5));
  return step(0.9965, K.h12(cell.xz.add(cell.y.mul(17.3)).add(vcell.mul(3.7)))).mul(K.sstep(9, 1.5, dist)).mul(m).mul(0.9).mul(amount);
}

// ---- the rain surface (was weather/surface.js): wet, puddles, ripples, runs, sky sheen and snow cover over the one wetSurface above. Knobs in opt: puddles, runs, ripples, sheen, sparkle (all x1)
export function createRainSurface(THREE, TSL, W, o = {}) {
  const { float, vec2, vec3, vec4, mix, clamp, pow, max, min, abs, dot, normalize, floor, fract, sin, cos, step, length, exp, cameraPosition, cameraViewMatrix } = TSL;
  const K = nodeKit(TSL), U = W.U, hf = o.heightField ?? null, exposureOf = (P) => (hf ? hf.exposure(P) : float(1));

  /** Rain ring ripples as a horizontal gradient (vec2) on the ground: rings expand from random hit points in two layers of cells; density follows the rain. */
  const ripples = (xz) => {
    let g = vec2(0);
    for (const [scale, so, speed] of [[2.7, 0, 1.2], [4.6, 17.3, 1.5]]) {
      const p = xz.mul(scale), id = floor(p), f = fract(p).sub(0.5), c = vec2(K.h12(id.add(so)), K.h12(id.add(so + 31.7))).sub(0.5).mul(0.45), age = fract(U.time.mul(speed).add(K.h12(id.add(so + 7.1)))), R = age.mul(0.5), q = f.sub(c), d = length(q).max(0.0001);
      const act = step(K.h12(id.add(so + 3.3)), U.rain.mul(1.15)), env = exp(abs(d.sub(R)).mul(-26)).mul(float(1).sub(age).pow(2)), slope = cos(d.sub(R).mul(46)).mul(env).mul(act);
      g = g.add(q.div(d).mul(slope).toVar());
    }
    return g.toVar();
  };

  const masks = (N, P) => {
    const xz = P.xz, up = N.y, flat = K.sstep(0.88, 0.985, up).toVar(), wall = K.sstep(0.4, 0.08, abs(up)).toVar();
    const n1 = K.fbm2(xz.mul(0.17)).toVar(), n2 = K.vn2(xz.mul(0.9).add(vec2(13.7, 4.1))).toVar(), n3 = K.vn2(xz.mul(7.3)).toVar();
    const pud = K.sstep(0.5, 0.62, n1.mul(0.75).add(n2.mul(0.25))).mul(flat).mul(K.sstep(0.3, 0.8, U.wet)).toVar(), wetK = U.wet.mul(float(0.8).add(n3.mul(0.2))).toVar();
    const run = K.vn2(vec2(P.x.add(P.z).mul(2.7), P.y.mul(0.2).add(U.time.mul(0.025)))), streak = K.sstep(0.55, 0.86, run).mul(wall).mul(U.wet).toVar();
    return { wetK, pud, streak, wall, flat };
  };

  /** Wet: returns { color, roughness, normal, emissive, puddle, wet }. Inputs are nodes: linear colour (vec3), roughness (float), world normal, world position. */
  const wetLayer = (color, rough, N, P, opt = {}) => {
    const m0 = masks(N, P), m = { ...m0, pud: m0.pud.mul(opt.puddles ?? 1), streak: m0.streak.mul(opt.runs ?? 1) }, V = normalize(cameraPosition.sub(P)), fres = float(0.04).add(float(0.96).mul(pow(float(1).sub(max(dot(N, V), 0)), 5))).toVar();
    const wc = wetSurface(TSL, { color, roughness: rough, wetness: m.wetK });
    let c = wc.color;
    c = mix(c, c.mul(0.42), m.pud); c = mix(c, c.mul(0.72), m.streak.mul(0.7));
    const r = mix(mix(wc.roughness, float(0.05), m.pud), float(0.1), m.streak.mul(0.8));
    const rip = ripples(P.xz).mul(m.pud).mul(0.5 * (opt.ripples ?? 1)).toVar(), n = normalize(mix(N, vec3(0, 1, 0), m.pud.mul(0.92)).add(vec3(rip.x, 0, rip.y)));
    // the sheen: wet things mirror the sky (the fog colour is the overcast sky) at grazing angles, puddles most
    const sheen = vec3(U.fogCol).mul(U.cloud.mul(0.5).add(0.5)).mul(fres.mul(m.wetK.mul(0.5).add(m.pud.mul(0.9)))).mul(opt.sheen ?? 1.0);
    return { color: c, roughness: r, normal: n, emissive: sheen, puddle: m.pud, wet: m.wetK, streak: m.streak };
  };

  /** Snow: returns { color, roughness, normal, emissive (sparkle), mask }. */
  const snowCover = (color, N, P, opt = {}) => {
    const rough = opt.roughness ?? float(0.8), ex = exposureOf(P).toVar(), xz = P.xz;
    const nz = K.fbm2(xz.mul(1.3)).sub(0.5).toVar(), nz2 = K.vn2(xz.mul(6.1).add(vec2(P.y.mul(1.7), 3.3))).toVar(), need = mix(float(0.93), float(0.1), U.cover), wind = U.windDir, lee = max(dot(vec2(N.x, N.z), wind.negate()), 0).mul(U.wind).mul(U.cover).mul(0.25);
    const slope = N.y.sub(need).div(0.2).add(lee), m = K.sstep(0.0, 1.0, slope.add(nz.mul(0.8)).add(nz2.sub(0.5).mul(0.25))).mul(ex).mul(K.sstep(0.0, 0.07, U.cover)).toVar();
    const tone = clamp(nz2.mul(0.7).add(N.y.mul(0.35)), 0, 1), snowC = mix(vec3(0.72, 0.79, 0.92), vec3(0.97, 0.98, 1.0), tone).toVar();
    // soft bumps from two extra noise taps
    const e = 0.07, gx = K.vn2(xz.mul(3.1).add(vec2(e, 0))).sub(K.vn2(xz.mul(3.1).sub(vec2(e, 0)))), gz = K.vn2(xz.mul(3.1).add(vec2(0, e))).sub(K.vn2(xz.mul(3.1).sub(vec2(0, e))));
    const n = normalize(N.add(vec3(gx, 0, gz).mul(m.mul(1.7)))).toVar();
    const spark = snowSparkle(TSL, K, P, m, opt.sparkle ?? 1);
    return { color: mix(color, snowC, m), roughness: mix(rough, float(0.78), m), normal: mix(N, n, m), emissive: vec3(spark).mul(vec3(0.9, 0.95, 1)), mask: m, albedo: snowC };
  };

  /** Both, in the order the weather lays them down: wet first, snow over it. */
  const surface = (color, rough, N, P, opt = {}) => {
    const w = wetLayer(color, rough, N, P, opt), s = snowCover(w.color, N, P, { roughness: w.roughness, sparkle: opt.sparkle }), wetN = mix(w.normal, s.normal, s.mask).toVar();
    return { color: s.color, roughness: s.roughness, normal: normalize(mix(wetN, wetN, 0)), emissive: w.emissive.mul(float(1).sub(s.mask)).add(s.emissive), wet: w.wet, puddle: w.puddle.mul(float(1).sub(s.mask)), snow: s.mask, streak: w.streak };
  };

  /** Make a stock NodeMaterial (MeshStandard / Physical) weather-aware, once, at build time: wraps its colour, roughness, normal and emissive. Returns the material. */
  const dress = (mat, opt = {}) => {
    if (mat.userData.weatherDressed) return mat;
    const base = mat.colorNode ?? TSL.materialColor, c0 = vec3(base.rgb ?? base), r0 = float(mat.roughnessNode ?? TSL.materialRoughness), N0 = TSL.normalWorldGeometry, P0 = TSL.positionWorld;
    const s = surface(c0, r0, N0, P0, opt);
    mat.colorNode = vec4(s.color, 1); mat.roughnessNode = s.roughness; mat.normalNode = normalize(cameraViewMatrix.mul(vec4(s.normal, 0)).xyz);
    mat.emissiveNode = vec3(mat.emissiveNode ?? TSL.materialEmissive).add(s.emissive); mat.userData.weatherDressed = true; mat.needsUpdate = true; return mat;
  };

  return { wetSurface: wetLayer, snowCover, surface, dress, ripples, masks };
}
