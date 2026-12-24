import { wetSurface as wetCore } from './wet.js';
import { nodeKit } from '../weather/util.js';
import { mulberry32Raw } from '../attrs/noise.js';
// weathering.js: THE WEATHERING BLOCK. Age, Oxidation, Edge wear, Dirt" (reference/materials/effect-blocks-2.jpg) as ONE filter any material takes: a class preset, a look, the pearl, a block blend, a surface-kit material, a villa wall. Four knobs, 0..1, all uniforms (or dial lanes): moving one builds no pipeline. age the years: colour dulls and desaturates a little, the surface roughens, and the other three knobs reach further (up to 1.6 x) oxidation the metal's skin: verdigris on copper and bronze (hue from the albedo itself), rust on iron, a mineral stain on stone and wood (a weaker share); it forms in hollows and noise patches, leaves the rubbed edges bare, loses the metal (a crust is not metal) and writes a pitted, raised-rim height for a bump edgeWear the high points and convex edges go paler and smoother (the Age & Wear layer's edge chipping on a material; was surface-weather's wear, now shared) dirt grime in cavities, on upward faces and where the noise says water stood: darker, duller, rougher Opaque and meshlet-safe: colour, roughness, metalness and a height out; no positionNode, no alpha, no texture, no derivative of its own (the host gives curvature and cavity). ONE math for the shader and the Node twin: weatheringCore(ops, s, k) is written over scalar ops; weatherJS runs it on numbers (the tests), the TSL builder runs it on nodes. const W = createWeathering(env) env = { THREE, TSL } const r = W.apply({ albedo, rough, metal, edge, cavity, up, noise, fine, height }, k?) nodes in, nodes out: { albedo, rough, metal, bump, masks }; k defaults to W.u (four uniforms) W.attach(material, { noise,... }) wraps a material's colourNode, roughnessNode and metalnessNode (structural once; knobs then uniforms); reads the world position and normal weatherJS({ r, g, b, rough, metal, edge, cavity, up, noise, fine, height }, { age, oxidation, edgeWear, dirt }) the same numbers on the CPU

export const WEATHERING_KNOBS = {
  age: { type: 'float', default: 0, min: 0, max: 1, desc: 'The years: duller, rougher, and the other three reach further.' },
  oxidation: { type: 'float', default: 0, min: 0, max: 1, desc: 'Verdigris on copper, rust on iron, a stain on stone: forms in hollows, never on the rubbed edges.' },
  edgeWear: { type: 'float', default: 0, min: 0, max: 1, desc: 'Paler, smoother rubbed edges and high points.' },
  dirt: { type: 'float', default: 0, min: 0, max: 1, desc: 'Grime in cavities and on upward faces: darker, duller, rougher.' },
};
export const WEATHERING_WORDS = ['weathering', 'weathered', 'aged', 'old', 'oxidised', 'oxidized', 'patina', 'verdigris', 'rusty', 'dirty', 'worn', 'edge wear', 'grime'];

/** the colours (linear): verdigris dark and light (the copper-patina preset's #2d6f66 and #4fa58f), rust (#9a4a2a), a mineral stain, grime (a multiplier) */
export const WEATHERING_COLOURS = { verdigrisDark: [0.026, 0.159, 0.133], verdigrisLight: [0.078, 0.376, 0.275], rust: [0.323, 0.068, 0.023], stain: [0.1, 0.065, 0.04], grime: [0.34, 0.31, 0.27] };

/**
 * Edge wear, the one definition (the Age & Wear layer's chipping, surface-weather's wear step and the utility layer's edge wear call it): rubbed edges and high points go paler and smoother.
 * s: r g b rough edge height fine; amount = the knob times 1.6 (surface-weather's k.wear x 1.6). Returns { r, g, b, rough, wear }
 */
export function edgeWearCore(o, s, amount) {
  const { add, sub, mul, mix, sat, smooth, c } = o, one = c(1);
  const wearM = sat(sub(mul(add(mul(s.edge, 1.1), mul(smooth(0.6, 0.95, s.height), 0.7)), amount), mul(sub(one, s.fine), 0.5)));
  const lw = add(add(mul(s.r, 0.2126), mul(s.g, 0.7152)), mul(s.b, 0.0722)), pale = (v) => add(mix(mul(v, 1.6), mul(lw, 1.5), 0.4), 0.012), wA = mul(wearM, 0.75);
  return { r: mix(s.r, pale(s.r), wA), g: mix(s.g, pale(s.g), wA), b: mix(s.b, pale(s.b), wA), rough: mix(s.rough, mul(s.rough, 0.7), wearM), wear: wearM };
}

/**
 * The math, once. ops = { c(x), add, sub, mul, mix(a, b, t), sat, smooth(e0, e1, x), max } on scalars (numbers or TSL float nodes); s the inputs, k the knobs.
 * s: r g b (linear albedo), rough, metal, edge 0..1 (convexity), cavity 0..1 (1 = open), up 0..1 (how much it faces the sky), noise 0..1 (patches, low frequency), fine 0..1 (fine grain), height 0..1 (the surface's own relief)
 * k: age, oxidation, edgeWear, dirt. Returns { r, g, b, rough, metal, bump, masks: { oxide, rim, dirt, wear } }
 */
export function weatheringCore(o, s, k) {
  const { c, add, sub, mul, mix, sat, smooth } = o, C = WEATHERING_COLOURS;
  const lum = (r, g, b) => add(add(mul(r, 0.2126), mul(g, 0.7152)), mul(b, 0.0722));
  const one = c(1), reach = add(one, mul(k.age, 0.6));
  // 0. the years: dull and desaturate a little, darker, rougher
  const l0 = lum(s.r, s.g, s.b), dull = mul(k.age, 0.3), dark = sub(one, mul(k.age, 0.12));
  let r = mul(mix(s.r, l0, dull), dark), g = mul(mix(s.g, l0, dull), dark), b = mul(mix(s.b, l0, dull), dark);
  let rough = add(s.rough, mul(mul(sub(one, s.rough), k.age), 0.25)), metal = s.metal;
  // 1. edge wear (shared with surface-weather and the utility layer: edgeWearCore)
  const ew = edgeWearCore(o, { r, g, b, rough, edge: s.edge, height: s.height, fine: s.fine }, mul(mul(k.edgeWear, reach), 1.6)), wearM = ew.wear;
  r = ew.r; g = ew.g; b = ew.b; rough = ew.rough;
  // 2. oxidation: hollows and patches, bare where it is rubbed; a metal's share makes it strong, stone and wood take a faint stain
  const ox = mul(mul(k.oxidation, reach), add(0.4, mul(metal, 0.6)));
  const hollow = sub(one, s.cavity);
  const cov = sub(add(add(mul(s.noise, 0.8), mul(hollow, 0.3)), mul(sub(s.fine, 0.5), 0.3)), mul(wearM, 0.7));
  const th = mix(0.78, 0.3, sat(ox));
  const oxM = mul(smooth(sub(th, 0.05), add(th, 0.12), cov), sat(mul(ox, 6)));
  const rim = sat(mul(mul(oxM, sub(one, oxM)), 4));
  const cu = sat(mul(sub(r, o.max(g, b)), 4));              // copper-ish: red well above green and blue
  const cuM = mul(cu, metal), verd = (i) => mix(C.verdigrisDark[i], C.verdigrisLight[i], s.fine);
  const tone = (i) => mix(mix(C.stain[i], C.rust[i], metal), verd(i), cuM);
  const oA = mul(oxM, 0.92);
  r = mix(r, tone(0), oA); g = mix(g, tone(1), oA); b = mix(b, tone(2), oA);
  rough = mix(rough, add(0.72, mul(s.fine, 0.2)), oxM);
  metal = mul(metal, sub(one, mul(oxM, 0.97)));
  const bump = add(mul(rim, 0.5), mul(mul(oxM, s.fine), 0.2));
  // 3. dirt: cavities, upward faces, the lows of the patches; less on what was just rubbed clean
  const dk = mul(k.dirt, reach);
  const dBase = add(add(add(mul(hollow, 0.5), mul(s.up, 0.25)), mul(sub(one, s.height), 0.25)), add(mul(sub(s.fine, 0.5), 0.5), mul(sub(s.noise, 0.5), 0.4)));
  const dM = mul(mul(smooth(sub(one, dk), sub(1.35, dk), dBase), sat(mul(dk, 5))), sub(one, mul(wearM, 0.5)));
  const gA = mul(dM, 0.85);
  r = mix(r, mul(r, C.grime[0]), gA); g = mix(g, mul(g, C.grime[1]), gA); b = mix(b, mul(b, C.grime[2]), gA);
  rough = mix(rough, 0.92, dM);
  metal = mul(metal, sub(one, mul(dM, 0.6)));
  return { r, g, b, rough, metal, bump, masks: { oxide: oxM, rim, dirt: dM, wear: wearM } };
}

// ------------------------------------------------------------------------------------------------ the CPU twin
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smoothstep = (a, b, x) => { const t = clamp01((x - a) / (b - a || 1e-9)); return t * t * (3 - 2 * t); };
export const JS_OPS = { c: (x) => x, add: (a, b) => a + b, sub: (a, b) => a - b, mul: (a, b) => a * b, mix: (a, b, t) => a + (b - a) * t, sat: clamp01, smooth: smoothstep, max: Math.max };
/** the block on numbers (the tests, and the Library thumbnail's ball): inputs as weatheringCore's s, knobs { age, oxidation, edgeWear, dirt } (missing = 0) */
export function weatherJS(s, k = {}) {
  const kk = { age: +k.age || 0, oxidation: +k.oxidation || 0, edgeWear: +k.edgeWear || 0, dirt: +k.dirt || 0 };
  return weatheringCore(JS_OPS, { rough: 0.5, metal: 0, edge: 0, cavity: 1, up: 0.5, noise: 0.5, fine: 0.5, height: 0.5, ...s }, kk);
}

// ------------------------------------------------------------------------------------------------ the shader
/**
 * env = { THREE, TSL }. Returns { u, knobs, apply(surface, k?), attach(material, inputs?), set(values) }; u = the four knob uniforms (shared by everything this instance builds).
 * `gate` (default true): the work sits behind a runtime If on the knobs' sum, so a material with all four at 0 costs one compare.
 */
/** the scalar ops on TSL nodes (what the shader runs the core with) */
export function tslOps(T) {
  const { float, mix, clamp, smoothstep: sm, max } = T, f = (x) => (typeof x === 'number' ? float(x) : x);
  return { c: (x) => float(x), add: (a, b) => f(a).add(b), sub: (a, b) => f(a).sub(b), mul: (a, b) => f(a).mul(b), mix: (a, b, t) => mix(f(a), f(b), t), sat: (x) => clamp(f(x), 0, 1), smooth: (a, b, x) => sm(a, b, f(x)), max: (a, b) => max(f(a), f(b)) };
}
export function createWeathering(env, o = {}) {
  const T = env.TSL, { Fn, float, vec3, mat3, uniform, If, clamp, dFdx, dFdy, dot } = T;
  const u = Object.fromEntries(Object.keys(WEATHERING_KNOBS).map((n) => [n, uniform(WEATHERING_KNOBS[n].default)]));
  const f = (x) => (typeof x === 'number' ? float(x) : x);
  const ops = tslOps(T);
  /** the host's surface: nodes albedo (vec3 linear), rough, metal (default 0), and any of edge, cavity, up, noise, fine, height (defaults above). k: nodes or numbers for the four knobs (default: this block's uniforms) */
  function apply(sf, k = u, gate = o.gate !== false) {
    const kk = { age: f(k.age ?? u.age), oxidation: f(k.oxidation ?? u.oxidation), edgeWear: f(k.edgeWear ?? u.edgeWear), dirt: f(k.dirt ?? u.dirt) };
    /* one Fn: the If needs a stack of its own wherever the host builds the graph (a class material builds at the top level); the six outputs travel as one mat3 (columns: albedo; rough, metal, bump; oxide, dirt, wear) */
    const run = Fn(() => {
      const albedo = vec3(sf.albedo).toVar(), rough = float(sf.rough ?? 0.5).toVar(), metal = float(sf.metal ?? 0).toVar(), bump = float(0).toVar();
      const masks = { oxide: float(0).toVar(), rim: float(0).toVar(), dirt: float(0).toVar(), wear: float(0).toVar() };
      const body = () => {
        const r = weatheringCore(ops, { r: albedo.x, g: albedo.y, b: albedo.z, rough, metal, edge: f(sf.edge ?? 0), cavity: f(sf.cavity ?? 1), up: f(sf.up ?? 0.5), noise: f(sf.noise ?? 0.5), fine: f(sf.fine ?? 0.5), height: f(sf.height ?? 0.5) }, kk);
        albedo.assign(vec3(r.r, r.g, r.b)); rough.assign(r.rough); metal.assign(r.metal); bump.assign(r.bump);
        for (const n of Object.keys(masks)) masks[n].assign(r.masks[n]);
      };
      if (gate) If(kk.age.add(kk.oxidation).add(kk.edgeWear).add(kk.dirt).greaterThan(0), body); else body();
      return mat3(albedo, vec3(rough, metal, bump), vec3(masks.oxide, masks.dirt, masks.wear));
    });
    const o = run().toVar(), c0 = o.element(0), c1 = o.element(1), c2 = o.element(2);
    return { albedo: c0, rough: c1.x, metal: c1.y, bump: c1.z, masks: { oxide: c2.x, dirt: c2.y, wear: c2.z } };
  }
  /** convexity and cavity from the screen derivatives of the geometric normal (surface-weather's curvature, the host calls this outside any branch) */
  function curvature(pos, ng) {
    const dpx = dFdx(pos), dpy = dFdy(pos), curv = dot(dFdx(ng), dpx).add(dot(dFdy(ng), dpy)).div(dot(dpx, dpx).add(dot(dpy, dpy)).add(1e-8));
    return { edge: clamp(curv.mul(0.12), 0, 1), cavity: float(1).sub(clamp(curv.negate().mul(0.12), 0, 1)) };
  }
  /** a material takes the block (a look, the pearl, a blend, any node material): its colour, roughness and metalness nodes are wrapped once; inputs are optional nodes for noise, fine, edge, cavity, up, height */
  function attach(mat, inputs = {}) {
    const ng = T.normalWorldGeometry, pos = T.positionWorld, cv = (inputs.edge && inputs.cavity) ? null : curvature(pos, ng);
    const nz = (s) => T.mx_noise_float(pos.mul(s)).mul(0.5).add(0.5), base = mat.colorNode ?? T.materialColor, col = base.rgb ?? base, al = base.a ?? float(1);
    const r = apply({ albedo: col, rough: mat.roughnessNode ?? float(mat.roughness ?? 0.5), metal: mat.metalnessNode ?? float(mat.metalness ?? 0),
      edge: inputs.edge ?? cv.edge, cavity: inputs.cavity ?? cv.cavity, up: inputs.up ?? clamp(ng.y, 0, 1), noise: inputs.noise ?? nz(2.3), fine: inputs.fine ?? nz(11), height: inputs.height ?? nz(5) });
    mat.colorNode = T.vec4(r.albedo, al); mat.roughnessNode = r.rough; mat.metalnessNode = r.metal; mat.needsUpdate = true;
    mat.userData.weathering = { u, masks: r.masks, bump: r.bump };
    return { u, masks: r.masks, bump: r.bump, set };
  }
  function set(v = {}) { for (const n of Object.keys(u)) if (v[n] != null) u[n].value = +v[n]; return { rebuild: false }; }
  return { u, knobs: WEATHERING_KNOBS, apply, attach, curvature, set, ops };
}

// ================================================================ one age and wear layer: wet (the one wet surface), puddles, dust, moss, lichen, snow, rain streaks and edge wear for every material kit
export const WEATHER_KNOBS = {
  wet: { type: 'float', default: 0, min: 0, max: 1, desc: 'How wet everything is: darker, glossier, then puddles in the hollows.' },
  dust: { type: 'float', default: 0, min: 0, max: 1, desc: 'Pale dust settled on upward faces and in crevices.' },
  moss: { type: 'float', default: 0, min: 0, max: 1, desc: 'Moss in damp shaded hollows and lichen spots on exposed tops.' },
  snow: { type: 'float', default: 0, min: 0, max: 1, desc: 'Snow on upward faces; a lot of it fills the hollows too.' },
  streaks: { type: 'float', default: 0, min: 0, max: 1, desc: 'Dark rain streaks running down vertical faces.' },
  wear: { type: 'float', default: 0, min: 0, max: 1, desc: 'Paler, smoother rubbed edges and high points.' },
  mossFacing: { type: 'float', default: 0, min: -180, max: 180, desc: 'Compass direction (degrees) moss prefers to face; 0 = north (-Z).' },
  noiseScale: { type: 'float', default: 1, min: 0.25, max: 4, desc: 'Size of the weather patches (1 = the noise tile).' },
  debug: { type: 'float', default: 0, min: 0, max: 1, desc: 'Paints each weather mask a flat colour to show where it lands (1 = on).' },
};

export function createSurfaceWeather({ THREE, TSL, noise }) {
  const {
    uniform, vec3, vec2, float, texture, If, normalize, mix, smoothstep, saturate, max, min, abs, dot, dFdx, dFdy,
    sin, cos, pow, luminance, select, sqrt, step,
  } = TSL;
  const WOPS = tslOps(TSL);
  const u = Object.fromEntries(Object.entries(WEATHER_KNOBS).map(([k, d]) => [k, uniform(d.default)]));
  /* the page weather's share (W.follow): wetness and snow cover, 0 when nothing is followed; read as max(knob, followed) */
  const fol = { wet: uniform(0), snow: uniform(0) };
  let core = null;
  const col = {
    dust: uniform(new THREE.Color(0.36, 0.31, 0.25)), mossDark: uniform(new THREE.Color(0.025, 0.045, 0.008)),
    mossLight: uniform(new THREE.Color(0.075, 0.12, 0.02)), lichenGrey: uniform(new THREE.Color(0.32, 0.33, 0.25)),
    lichenGold: uniform(new THREE.Color(0.42, 0.28, 0.05)), snow: uniform(new THREE.Color(0.8, 0.82, 0.85)),
    streak: uniform(new THREE.Color(0.35, 0.34, 0.3)),
  };
  const N = texture(noise.tex);
  const asNode = (v) => (v && v.isNode) ? v : uniform(v ?? 1);

  // weather masks in world space, projected along all three axes (noise is low-frequency, three taps)
  function sampleMasks(pos, ng, dpx, dpy) {
    const s = noise.tile.mul(u.noiseScale);
    const w = pow(abs(ng), vec3(4)).toVar();
    w.divAssign(w.x.add(w.y).add(w.z));
    const p = pos.div(s), gx = dpx.div(s), gy = dpy.div(s);
    const flip = (v) => vec2(v.x, v.y.negate());
    const mx = N.sample(flip(p.zy)).grad(flip(gx.zy), flip(gy.zy)), my = N.sample(p.xz).grad(gx.xz, gy.xz);
    const mz = N.sample(flip(p.xy)).grad(flip(gx.xy), flip(gy.xy));
    const m = mx.mul(w.x).add(my.mul(w.y)).add(mz.mul(w.z)).toVar();
    const fine = N.sample(pos.xz.div(s.mul(0.23)).add(0.31)).grad(gx.xz.div(0.23), gy.xz.div(0.23)).g;
    // m: the noise texture's four masks projected along three axes (patches, patchesfine, lichen, streaks; see
    // rec_noise); fine: patchesfine (new) at a finer scale on up-faces, 0..1. Read by apply() only.
    return { m, fine: mix(m.g, fine, w.y).toVar() };
  }

  /** Apply all six layers to a surface; `local` multiplies the global knobs for this material only; `own` (nodes or numbers) is this material's own amount of each
   *  (a mossy wall's moss under a dry sky): each layer takes the larger of the world's, the followed weather's and its own, times `local`. */
  function apply(sf, local = {}, own = {}) {
    const k = {};
    for (const key of ['wet', 'dust', 'moss', 'snow', 'streaks', 'wear']) {
      let a = fol[key] ? max(u[key], fol[key]) : u[key];
      if (own[key] != null) a = max(a, asNode(own[key]));
      k[key] = a.mul(asNode(local[key]));
    }
    const { pos, ng } = sf;
    const height = float(sf.height).toVar(), ao = float(sf.ao ?? 1).toVar(), hollow = float(sf.hollow ?? 0);
    const albedo = vec3(sf.albedo).toVar(), rough = float(sf.rough).toVar(), n = vec3(sf.n).toVar();
    // derivatives first (they need uniform control flow); the rest only runs when some weather is on
    const dpx = dFdx(pos).toVar(), dpy = dFdy(pos).toVar();
    const curv = dot(dFdx(ng), dpx).add(dot(dFdy(ng), dpy)).div(dot(dpx, dpx).add(dot(dpy, dpy)).add(1e-8));
    const edge = max(saturate(curv.mul(0.12)), float(sf.edge ?? 0)).toVar();
    const up = ng.y;
    const masks = Object.fromEntries(['wear', 'streaks', 'moss', 'lichen', 'dust', 'snow', 'wet', 'puddle'].map((m) => [m, float(0).toVar()]));
    const anyOn = k.wet.add(k.dust).add(k.moss).add(k.snow).add(k.streaks).add(k.wear);
    If(anyOn.greaterThan(0), () => {
    const { m: nz, fine } = sampleMasks(pos, ng, dpx, dpy);

    // 1. wear: rubbed edges and high points go paler and smoother
    /* the one edge-wear definition (weathering.js edgeWearCore, shared by the Weathering block and the utility layer) */
    const ew = edgeWearCore(WOPS, { r: albedo.x, g: albedo.y, b: albedo.z, rough, edge, height, fine }, k.wear.mul(1.6)), wearM = ew.wear.toVar();
    albedo.assign(vec3(ew.r, ew.g, ew.b));
    rough.assign(ew.rough);

    // 2. rain streaks down vertical faces (stretched noise, stronger in the lows of the relief)
    const vert = saturate(float(1).sub(abs(up).mul(1.6)));
    const streakM = vert.mul(smoothstep(float(1).sub(k.streaks.mul(0.75)), float(1.2).sub(k.streaks.mul(0.75)),
      nz.a.mul(0.85).add(float(1).sub(height).mul(0.2)))).mul(saturate(k.streaks.mul(4))).toVar();
    albedo.assign(albedo.mul(mix(vec3(1), col.streak, streakM)));

    // 3. moss in damp, shaded hollows facing one way; lichen rosettes on exposed tops
    const az = u.mossFacing.mul(Math.PI / 180);
    const dir = normalize(vec3(sin(az).mul(0.8), 0.55, cos(az).mul(-0.8)));
    const facing = dot(ng, dir);
    const mossBase = facing.mul(0.4).add(float(1).sub(height).mul(0.2)).add(float(1).sub(ao).mul(0.35))
      .add(nz.r.sub(0.5).mul(1.1)).add(fine.sub(0.5).mul(0.3)).add(hollow.mul(0.3));
    const mossM = smoothstep(float(1.05).sub(k.moss.mul(0.9)), float(1.15).sub(k.moss.mul(0.9)), mossBase)
      .mul(saturate(k.moss.mul(6))).mul(float(1).sub(wearM)).toVar();
    albedo.assign(mix(albedo, mix(col.mossDark, col.mossLight, smoothstep(0.3, 0.8, fine)), mossM));
    rough.assign(mix(rough, 0.95, mossM));
    n.assign(normalize(mix(n, ng, mossM.mul(0.5))));
    height.addAssign(mossM.mul(0.12));
    const lichM = nz.b.mul(smoothstep(0.35, 0.75, height)).mul(saturate(k.moss.mul(2.2)))
      .mul(saturate(facing.mul(0.5).add(0.7))).mul(float(1).sub(mossM)).mul(saturate(float(1).sub(vert).add(0.6))).toVar();
    albedo.assign(mix(albedo, mix(col.lichenGrey, col.lichenGold, smoothstep(0.55, 0.7, nz.g)), lichM.mul(0.85)));

    // 4. dust: settles on upward faces and in crevices, pale and matte
    const dustBase = saturate(up).mul(0.3).add(float(1).sub(ao).mul(0.4)).add(float(1).sub(height).mul(0.3)).add(fine.sub(0.5).mul(0.6)).add(nz.g.sub(0.5).mul(0.4));
    const dustM = smoothstep(float(1).sub(k.dust), float(1.35).sub(k.dust), dustBase).mul(saturate(k.dust.mul(5))).toVar();
    albedo.assign(mix(albedo, col.dust, dustM.mul(0.8)));
    rough.assign(mix(rough, 0.97, dustM));
    n.assign(normalize(mix(n, ng, dustM.mul(0.35))));

    // 5. snow: upward faces first (using the detailed normal, so stone tops catch it), heavy snow fills hollows
    const snowBase = n.y.mul(0.7).add(height.mul(0.12)).add(fine.sub(0.5).mul(0.25))
      .add(float(1).sub(height).add(hollow).mul(k.snow.mul(k.snow).mul(0.45)));
    const snowM = smoothstep(float(1.05).sub(k.snow.mul(1.1)), float(1.17).sub(k.snow.mul(1.1)), snowBase)
      .mul(saturate(k.snow.mul(8))).toVar();
    albedo.assign(mix(albedo, col.snow.mul(fine.mul(0.08).add(0.96)), snowM));
    rough.assign(mix(rough, 0.6, snowM));
    n.assign(normalize(mix(n, normalize(ng.add(vec3(0, 0.6, 0))), snowM.mul(0.8))));
    height.addAssign(snowM.mul(0.3));

    // 6. wet: the one wet surface (wet.js wetSurface), then puddles stand in the hollows (the cavity term wets the lows first)
    const wet = k.wet.mul(float(1).sub(snowM)).toVar();
    const wc = wetCore(TSL, { color: albedo, roughness: rough, wetness: wet, cavity: float(1).sub(ao) });
    albedo.assign(wc.color);
    rough.assign(wc.roughness);
    const hollowness = float(1).sub(height).mul(0.5).add(hollow.mul(0.8)).add(float(1).sub(nz.r).mul(0.5)).add(fine.sub(0.5).mul(0.35));
    const puddleM = smoothstep(float(1.3).sub(wet.mul(0.5)), float(1.33).sub(wet.mul(0.5)), hollowness)
      .mul(smoothstep(0.88, 0.97, up)).mul(smoothstep(0.3, 0.55, wet)).toVar();
    // standing water: the ground shows through darker, the surface is a flat mirror that nothing occludes
    albedo.assign(albedo.mul(mix(1, 0.3, puddleM)));
    rough.assign(mix(rough, 0.02, puddleM));
    n.assign(normalize(mix(n, ng, puddleM)));
    ao.assign(mix(ao, 1, max(puddleM, snowM.mul(0.7))));
    const got = { wear: wearM, streaks: streakM, moss: mossM, lichen: lichM, dust: dustM, snow: snowM, wet, puddle: puddleM };
    for (const key of Object.keys(masks)) masks[key].assign(got[key]);
    });

    // debug: wet blue, puddle cyan, moss green, lichen yellow, dust tan, snow white, streaks purple, wear red
    const dbg = vec3(0.05).add(vec3(0, 0, 0.5).mul(masks.wet)).add(vec3(0, 0.8, 0.8).mul(masks.puddle)).add(vec3(0, 0.5, 0).mul(masks.moss))
      .add(vec3(0.6, 0.6, 0).mul(masks.lichen)).add(vec3(0.5, 0.35, 0.2).mul(masks.dust)).add(vec3(0.8).mul(masks.snow))
      .add(vec3(0.4, 0, 0.5).mul(masks.streaks)).add(vec3(0.8, 0, 0).mul(masks.wear));
    albedo.assign(mix(albedo, dbg, step(0.5, u.debug)));
    return { ...sf, albedo, rough, n, height, ao, masks: { ...masks, edge } };
  }

  return {
    u, colors: col, apply, knobs: WEATHER_KNOBS, followed: fol,
    /** follow the page's one weather (sdk/src/weather/core.js): null stops */
    follow(w) { core = w ?? null; if (!core) { fol.wet.value = 0; fol.snow.value = 0; } },
    /** copy the followed weather's surface wetness and snow cover (once a frame) */
    sync() { if (!core?.s) return; fol.wet.value = core.s.wet ?? 0; fol.snow.value = core.s.cover ?? 0; },
  };
}

// ---- wear/surface.js: the building age ramp (grime, streaks, rust, bleach, peel, cracks, edge chips, moss, tags, missing pieces); dials are uniforms
export function createWearUniforms(THREE, TSL, o = {}) {
  const { uniform } = TSL, V3 = (a) => new THREE.Vector3(...a);
  return {
    age: uniform(o.age ?? 0.25), care: uniform(o.care ?? 0.2), ground: uniform(o.ground ?? 0), geom: uniform(o.geom ?? 1),
    sun: uniform(V3(o.sun ?? [0.35, 0.8, 0.45]).normalize()), graffiti: uniform(o.graffiti ?? 0.8), scale: uniform(1),
    kA: uniform(new THREE.Vector4(1, 1, 1, 1)), kB: uniform(new THREE.Vector4(1, 1, 1, 1)), kC: uniform(new THREE.Vector4(1, 1, 1, 1)),
    debug: uniform(0),
  };
}

export function createWearSurface(THREE, TSL, U, o = {}) {
  const { Fn, If, float, vec2, vec3, vec4, mix, clamp, max, abs, floor, fract, step, dot, normalize, cross, dFdx, dFdy, sign, sin, cos, exp, length } = TSL;
  const { cameraViewMatrix } = TSL;
  const K = nodeKit(TSL), { h12, vn2, fbm2, sstep } = K, lite = !!o.lite;
  const L3 = vec3(0.2627, 0.678, 0.0593), fw = (x) => abs(dFdx(x)).add(abs(dFdy(x)));

  /** the object's effective age A, neglect N, surface age As and renovation R: history.js `effective` */
  const eff = Fn(([hist, dial]) => {
    const A = clamp(dial.x.mul(float(0.6).add(hist.x.mul(0.8))), 0, 1), Nn = clamp(dial.y.add(hist.y.sub(0.5).mul(0.5)), 0, 1), R = step(0.45, hist.w).mul(hist.w.sub(0.45)).div(0.55), As = A.mul(float(1).sub(float(0.85).mul(R).mul(float(1).sub(Nn))));
    return vec4(A, Nn, As, R);
  }).setLayout({ name: 'wearEff', type: 'vec4', inputs: [{ name: 'hist', type: 'vec4' }, { name: 'dial', type: 'vec4' }] });

  /** the surface's own 2D coordinates: along the wall and up it, or across the ground (from the FLAT face normal, not the shaded one: a bumped normal would move the coordinates per pixel) */
  const surf2 = (P, N) => { const a = abs(normalize(cross(dFdy(P), dFdx(P)))), fl = step(0.7, a.y); return vec2(mix(P.x.mul(a.z).add(P.z.mul(a.x)), P.x, fl), mix(P.y, P.z, fl)); };
  const IN = [{ name: 'P', type: 'vec3' }, { name: 'N', type: 'vec3' }, { name: 'cue', type: 'vec4' }, { name: 'gh', type: 'float' }, { name: 'hist', type: 'vec4' }, { name: 'misc', type: 'vec4' }, { name: 'dial', type: 'vec4' }, { name: 'kk', type: 'vec4' }];

  /** (grime, streak, rust, bleach) */
  const maskA = Fn(([P, N, cue, gh, hist, misc, dial, kk, sun]) => {
    const e = eff(hist, dial).toVar(), Nn = e.y, As = e.z, X = hist.z, sd = misc.x.mul(97.3), s = surf2(P, N).mul(dial.z).toVar();
    const wall = float(1).sub(sstep(0.35, 0.8, abs(N.y))), up = sstep(0.5, 0.95, N.y), dr = cue.w, st = (a, b) => sstep(a, b, As);
    const n1 = fbm2(s.mul(1.3).add(sd)).toVar(), foot = exp(gh.div(float(0.35).add(As.mul(1.1))).negate());
    // lived-in: dirt where water and dust collect (crevices, the foot of the wall, flat ledges), more when neglected
    const amt = clamp(st(0.02, 0.5).mul(float(0.55).add(Nn.mul(0.7))).mul(1.25).add(As.mul(0.15)), 0, 1).toVar();
    const base = cue.x.mul(0.9).add(foot.mul(0.95)).add(float(1).sub(cue.y).mul(0.3)).add(up.mul(0.22)).add(n1.sub(0.5).mul(0.9)).add(clamp(float(1).sub(gh.div(9)), 0, 1).mul(0.28));
    const grime = sstep(0.12, 0.9, base).mul(amt).mul(kk.x);
    // rain runs under every ledge: dark lanes that start where something is above (drip) and fade down the wall
    const lane = vn2(vec2(s.x.mul(4.1).add(sd), s.y.mul(0.16))).toVar(), lane2 = vn2(vec2(s.x.mul(11).add(sd.mul(1.7)), s.y.mul(0.1)));
    const streak = sstep(0.42, 0.7, lane.mul(0.7).add(lane2.mul(0.3))).mul(wall).mul(float(0.25).add(dr.mul(0.75))).mul(st(0.03, 0.4)).mul(float(0.5).add(Nn.mul(0.5))).mul(float(0.5).add(X.mul(0.5))).mul(float(1).add(st(0.4, 0.8))).mul(kk.y);
    // abandoned: rust on the metal itself and in stains that run down from edges and fittings
    const metal = misc.y, rN = fbm2(s.mul(2.6).add(sd.mul(0.3))), rl = vn2(vec2(s.x.mul(6.5).add(sd.mul(2.1)), s.y.mul(0.22)));
    const rust = clamp(metal.mul(sstep(0.3, 0.68, rN)).mul(st(0.2, 0.65)).mul(Nn.mul(0.8).add(0.3)).mul(1.8).add(sstep(0.58, 0.88, rl).mul(wall).mul(dr).mul(cue.z.mul(0.5).add(metal).add(0.1)).mul(st(0.45, 0.85)).mul(Nn).mul(0.7)), 0, 1).mul(kk.z);
    // old: the sun bleaches what it reaches
    const bleach = st(0.22, 0.65).mul(cue.y).mul(X).mul(float(0.45).add(max(dot(N, sun), 0).mul(0.55))).mul(kk.w);
    return vec4(grime, streak, rust, bleach);
  }).setLayout({ name: 'wearMaskA', type: 'vec4', inputs: [...IN, { name: 'sun', type: 'vec3' }] });

  /** (peel distance, crack, edge, moss) */
  const maskB = Fn(([P, N, cue, gh, hist, misc, dial, kk]) => {
    const e = eff(hist, dial).toVar(), A = e.x, Nn = e.y, As = e.z, sd = misc.x.mul(97.3), s = surf2(P, N).mul(dial.z).toVar(), dr = cue.w, st = (a, b) => sstep(a, b, As);
    // peeling starts where paint fails first: on corners and edges, under sills and ledges, along water paths, in damp low places; it hangs down (stretched vertically) and has a ragged, fractal border
    const foot = exp(gh.div(0.7).negate()), drive = clamp(cue.z.mul(1.0).add(dr.mul(0.75)).add(cue.x.mul(0.5)).add(foot.mul(0.55)).add(sstep(0.4, 0.7, fbm2(s.mul(0.5).add(sd.mul(1.9)))).mul(0.6)), 0, 1.4);
    const pn = fbm2(s.mul(vec2(5.2, 2.7)).add(sd.mul(1.3))).mul(0.5).add(vn2(s.mul(vec2(13, 7)).add(sd)).mul(0.3)).add(vn2(s.mul(vec2(31, 17)).add(sd.mul(2))).mul(0.2)), pv = pn.mul(0.58).add(drive.mul(0.5));
    const stage = sstep(0.3, 0.92, As.mul(Nn.mul(0.75).add(0.25))), peelD = pv.sub(float(1.32).sub(stage.sqrt().mul(0.7))).toVar();   // at stage 0 the threshold is above anything pv can reach: a new wall has no peeling, even at its foot
    // old: hairline cracks, short and jagged, along the edges and corners and in the damp places
    const q0 = s.mul(vec2(2.3, 2.7)).add(sd.mul(0.7)), q = q0.add(vec2(vn2(q0.mul(2.1)), vn2(q0.mul(2.1).add(5.2))).sub(0.5).mul(1.5)), nn = vn2(q.add(vn2(q.mul(0.8).add(3.1)).mul(1.6))).toVar();
    const cl = sstep(0.45, 0.62, vn2(s.mul(1.7).add(sd.mul(0.5)))).mul(sstep(0.25, 0.6, vn2(s.mul(0.45).add(sd)))).mul(0.8).add(0.12), line = float(1).sub(sstep(0.4, 1.4, abs(nn.sub(0.5)).div(fw(nn).add(0.0007))));
    const crack = line.mul(cl).mul(sstep(0.25, 0.7, A)).mul(float(0.35).add(Nn.mul(0.65))).mul(float(0.3).add(cue.z.mul(1.1)).add(float(1).sub(cue.y).mul(0.2))).mul(kk.y);
    // edge wear: paint chipped off convex edges; the polish is applied where people touch (surface()). Starts as soon as the thing is used (not at age 0: new means new).
    const chip = sstep(0.3, 0.85, cue.z.add(vn2(s.mul(14).add(sd)).sub(0.5).mul(0.55))).mul(sstep(0.02, 0.5, A)).mul(kk.z);
    // ruin: damp and moss on the shaded, low and sheltered places
    const shade = float(1).sub(cue.y), mn = fbm2(s.mul(3.3).add(sd.mul(2.9)).add(9.3)), low = sstep(3.2, 0.2, gh);
    const moss = sstep(0.42, 0.72, mn.add(shade.mul(0.4)).add(cue.x.mul(0.3)).add(low.mul(0.15)).sub(0.3)).mul(st(0.5, 0.95)).mul(Nn.mul(0.8).add(0.2)).mul(float(0.45).add(low.mul(0.55))).mul(float(0.5).add(shade.mul(0.5))).mul(kk.w);
    return vec4(peelD, crack, chip, moss);
  }).setLayout({ name: 'wearMaskB', type: 'vec4', inputs: IN });

  /** an abstract tag: loops, zigzags and crossed bars in a spray colour, one per 1.6 m cell, in the band 0.5 to 2.8 m above the ground (returns vec4(colour, coverage)) */
  const tag = Fn(([P, N, gh, misc]) => {
    // only the cells that have a tag (one in five), only in the street-level band: everything else skips the glyph maths (a plain branch: no derivatives inside)
    const s = surf2(P, N), sd = misc.x.mul(53.1), band = sstep(0.4, 0.9, gh).mul(sstep(2.9, 2.3, gh)), c = floor(vec2(s.x.div(1.6), 0)).add(sd), hh = h12(c), out = vec4(0).toVar();
    If(band.greaterThan(0.001).and(hh.greaterThan(0.82)), () => {
      const h2 = h12(c.add(vec2(7.7, 3.1))), h3 = h12(c.add(vec2(1.3, 9.4)));
      const q0 = fract(vec2(s.x.div(1.6), gh.sub(0.5).div(1.5))).sub(0.5).mul(2), a = h2.sub(0.5).mul(0.9), cs = cos(a), sn = sin(a), q = vec2(q0.x.mul(cs).sub(q0.y.mul(sn)), q0.x.mul(sn).add(q0.y.mul(cs))).toVar();
      const ring = float(1).sub(sstep(0.07, 0.11, abs(length(q.mul(vec2(1, 1.25))).sub(0.55)))), dot1 = float(1).sub(sstep(0.1, 0.16, length(q.sub(vec2(0.05, 0))))), zig = float(1).sub(sstep(0.07, 0.11, abs(q.y.sub(sin(q.x.mul(4.6)).mul(0.34))))).mul(step(abs(q.x), 0.86));
      const bar = max(float(1).sub(sstep(0.06, 0.1, abs(q.x.sub(q.y.mul(0.6))))).mul(step(abs(q.y), 0.8)), float(1).sub(sstep(0.06, 0.1, abs(q.x.add(q.y.mul(0.9)).sub(0.05)))).mul(step(abs(q.y), 0.7)));
      const k = floor(h3.mul(3)), glyph = max(max(ring.add(dot1).min(1).mul(step(k, 0.5)), zig.mul(step(0.5, k)).mul(step(k, 1.5))), bar.mul(step(1.5, k)));
      const col = mix(mix(vec3(0.9, 0.12, 0.08), vec3(0.1, 0.35, 0.85), step(0.33, hh.mul(7.1).fract())), mix(vec3(0.95, 0.8, 0.1), vec3(0.08, 0.08, 0.1), step(0.5, hh.mul(13.7).fract())), step(0.66, hh.mul(3.3).fract()));
      out.assign(vec4(col, glyph.mul(band).mul(float(0.55).add(vn2(s.mul(20)).mul(0.45)))));
    });
    return out;
  }).setLayout({ name: 'wearTag', type: 'vec4', inputs: [{ name: 'P', type: 'vec3' }, { name: 'N', type: 'vec3' }, { name: 'gh', type: 'float' }, { name: 'misc', type: 'vec4' }] });

  /**
   * The whole surface. color: linear vec3, roughness: float, N: world normal, P: world position. Optional: cue (vec4), hist (vec4), misc (vec4), gh (float, default P.y - ground), tags (bool, default on)
   * returns { color, roughness, normal, hole (0..1: a missing piece, for opacityNode), wearA, wearB, eff }
   */
  const surface = ({ color, roughness, N, P, cue = vec4(0.3, 0.85, 0.15, 0.1), hist = vec4(0.5, 0.5, 0.7, 0.3), misc = vec4(0.37, 0, 0, 0), gh = null, tags = true, shift = null }) => {
    const g = (gh ?? P.y.sub(U.ground)).toVar(), c0 = vec3(color).toVar(), Nw = normalize(N).toVar(), dial = shift ? vec4(clamp(U.age.add(shift.x), 0, 1), clamp(U.care.add(shift.y), 0, 1), U.scale, 0).toVar('wDial') : vec4(U.age, U.care, U.scale, 0), e = eff(hist, dial).toVar(), Nn = e.y, As = e.z, st = (a, b) => sstep(a, b, As);
    const mA = maskA(P, Nw, cue, g, hist, misc, dial, U.kA, U.sun).toVar(), mB = maskB(P, Nw, cue, g, hist, misc, dial, U.kB).toVar(), sd = misc.x.mul(97.3), s = surf2(P, Nw).mul(U.scale).toVar();
    const wall = float(1).sub(sstep(0.35, 0.8, abs(Nw.y))).toVar(), up = sstep(0.5, 0.95, Nw.y).toVar(), lum = dot(c0, L3).toVar();
    const green = sstep(0.0, 0.07, c0.g.sub(max(c0.r, c0.b))).mul(misc.w).toVar(), notGreen = float(1).sub(green), nz = vn2(s.mul(5.7).add(sd)).toVar(), fx = misc.z;
    let col = c0, rough = float(roughness), h = float(0);
    // age tone: paint dulls, yellows and goes dusty; large soft blotches of old water stains
    col = (mix(col, vec3(lum.mul(1.05)).mul(vec3(1.08, 1.0, 0.86)), sstep(0.15, 0.95, As).mul(0.6).mul(notGreen))).toVar();
    const blot = sstep(0.42, 0.8, fbm2(s.mul(0.33).add(sd.mul(0.8)))).mul(st(0.1, 0.7)).mul(Nn.mul(0.7).add(0.3)).mul(notGreen);
    col = (mix(col, col.mul(vec3(0.5, 0.47, 0.42)), blot.mul(0.55))).toVar();
    // sun bleaching: chalky and pale, never to white
    col = (mix(col, vec3(lum.mul(1.1).add(0.07)).mul(vec3(1, 0.98, 0.94)), mA.w.mul(0.65).mul(notGreen))).toVar();
    // foliage: green to ochre and bare
    const dead = clamp(As.mul(1.1).add(Nn.mul(0.3)).sub(0.45), 0, 1).mul(green).mul(sstep(0.3, 0.7, nz.add(As.mul(0.4)))).mul(U.kC.w).toVar(), ochre = mix(vec3(0.34, 0.27, 0.07), vec3(0.2, 0.13, 0.06), nz).mul(lum.mul(2.5).add(0.5));
    col = (mix(col, ochre, dead.mul(0.85))).toVar();
    // peeling: the paint or plaster is gone, the layer under it shows (plaster, concrete or brick by the object's seed), with a dark inner edge and a lifted rim
    const inside = sstep(0.0, 0.014, mB.x).mul(notGreen).mul(float(1).sub(up.mul(0.6))).mul(U.kB.x).toVar(), rim = sstep(0.0, 0.01, mB.x).mul(float(1).sub(sstep(0.01, 0.035, mB.x))).mul(notGreen).mul(U.kB.x).toVar();
    const pk = misc.x.mul(7.7).fract(), under = mix(mix(vec3(0.5, 0.4, 0.31), vec3(0.4, 0.4, 0.38), step(0.34, pk)), vec3(0.4, 0.17, 0.12), step(0.7, pk)).mul(float(0.62).add(nz.mul(0.4))).toVar();
    const inner = inside.mul(float(1).sub(sstep(0.0, 0.04, mB.x)));
    col = (mix(col, under.mul(float(1).sub(inner.mul(0.5))), inside.mul(0.94))).toVar();
    col = (col.mul(float(1).add(rim.mul(0.3)))).toVar();
    // edge wear: chipped paint on the corners, polish where people touch (the lowest 1.8 m)
    const touch = sstep(1.9, 0.5, g), chip = mB.z.mul(float(1).sub(touch.mul(0.6))), pol = mB.z.mul(touch);
    col = (mix(col, under.mul(1.15), chip.mul(0.75).mul(sstep(0.2, 0.7, nz)))).toVar();
    col = (mix(col, col.mul(1.14).add(0.025), pol.mul(0.7))).toVar();
    // dirt, rain streaks, white salts on the damp lower wall
    col = (mix(col, vec3(0.1, 0.09, 0.08).add(col.mul(0.22)), mA.x.mul(0.85))).toVar();
    col = (col.mul(float(1).sub(mA.y.mul(0.72)))).toVar();
    if (!lite) { const eflo = sstep(0.6, 0.9, fbm2(s.mul(2.2).add(sd.mul(0.6)))).mul(sstep(0.2, 0.7, g).mul(sstep(2.4, 1.0, g))).mul(wall).mul(st(0.4, 0.85)).mul(Nn).mul(notGreen).mul(U.kB.w); col = (mix(col, vec3(0.78, 0.8, 0.75), eflo.mul(0.6))).toVar(); rough = (mix(rough, 0.95, eflo)).toVar(); }
    // rust, moss and damp
    col = (mix(col, mix(vec3(0.3, 0.12, 0.05), vec3(0.5, 0.25, 0.09), nz).mul(float(0.55).add(lum.mul(0.5))), mA.z.mul(0.85))).toVar();
    col = (mix(col, mix(vec3(0.05, 0.09, 0.03), vec3(0.2, 0.3, 0.08), nz), mB.w.mul(0.8).mul(notGreen))).toVar();
    // paving: oil and grease on flat low ground, bare soil where a lawn is worn
    const pav = up.mul(sstep(0.5, 0.0, g)).mul(U.kC.y), oil = sstep(0.64, 0.72, fbm2(P.xz.mul(1.6).add(sd))).mul(pav).mul(notGreen).mul(st(0.1, 0.6)).mul(float(0.4).add(Nn.mul(0.6)));
    col = (mix(col, vec3(0.03, 0.031, 0.035), oil.mul(0.7))).toVar();
    const bare = sstep(0.55, 0.8, fbm2(P.xz.mul(0.7).add(sd.mul(1.7)))).mul(pav).mul(green).mul(st(0.35, 0.9)).mul(Nn).mul(U.kC.w);
    col = (mix(col, vec3(0.2, 0.15, 0.1).mul(float(0.8).add(nz.mul(0.4))), bare.mul(0.9))).toVar();
    // replaced windows and frames: a share of the small fixtures (misc.z = their id) are new, in another colour, clean
    const rAmt = st(0.12, 0.55).mul(float(0.5).sub(Nn.mul(0.22))), repl = step(float(1).sub(rAmt), fx).mul(step(0.001, fx)), rp = fx.mul(17.3).fract();
    const rc = mix(mix(mix(vec3(0.82, 0.82, 0.78), vec3(0.07, 0.075, 0.08), step(0.25, rp)), mix(vec3(0.2, 0.09, 0.04), vec3(0.62, 0.52, 0.34), step(0.5, rp)), step(0.5, rp)), vec3(0.3, 0.5, 0.42), step(0.85, rp));
    col = (mix(col, rc.mul(float(0.85).add(lum.mul(0.4))), repl.mul(0.9))).toVar();
    // hairline cracks
    col = (col.mul(float(1).sub(mB.y.mul(0.75).mul(notGreen)))).toVar();
    // graffiti
    let tg = float(0);
    if (!lite && tags) { const t = tag(P, Nw, g, misc).toVar(), gate = wall.mul(st(0.15, 0.5)).mul(float(0.3).add(Nn.mul(0.7))).mul(U.graffiti).mul(U.kC.x).mul(notGreen).mul(float(1).sub(repl)); tg = t.w.mul(gate); col = (mix(col, t.xyz.mul(float(0.55).add(lum)), tg.mul(0.9))).toVar(); }
    // ruin: missing roof tiles (staggered rows) and chunks gone from the upper walls and the parapets (the hole value goes to the opacity)
    const roof = up.mul(sstep(2.2, 3.4, g)).mul(notGreen).mul(U.kC.z), row = floor(s.y.mul(2.6)), tc = vec2(floor(s.x.mul(2.1).add(fract(row.mul(0.5)))), row);
    const miss = step(float(1).sub(st(0.4, 0.95).mul(Nn.mul(0.7).add(0.3)).mul(0.24)), h12(tc.add(sd))).mul(roof).mul(sstep(0.3, 0.5, vn2(s.mul(8).add(sd))));
    col = (mix(col, vec3(0.05, 0.04, 0.035).mul(float(0.8).add(nz.mul(0.5))), miss.mul(0.9))).toVar();
    const hv = fbm2(s.mul(vec2(0.7, 0.6)).add(sd.mul(2.3))).mul(0.62).add(mB.z.mul(0.35)).add(sstep(2.5, 7.0, g).mul(0.2)).add(vn2(s.mul(5).add(sd)).mul(0.1)), hole = step(float(1.1).sub(st(0.85, 1.0).mul(Nn.mul(0.6).add(0.4)).mul(0.25)), hv).mul(float(1).sub(up.mul(0.3))).mul(notGreen).mul(sstep(1.5, 3.5, g)).mul(U.kC.z).mul(float(1).sub(repl));
    // debug views (U.debug = 1 dirt, 2 streaks, 3 rust, 4 bleach, 5 peel, 6 cracks, 7 edge, 8 moss, 9 missing tiles, 10 holes)
    { const k = (n) => step(abs(U.debug.sub(n)), 0.5), dv = mA.x.mul(k(1)).add(mA.y.mul(k(2))).add(mA.z.mul(k(3))).add(mA.w.mul(k(4))).add(inside.mul(k(5))).add(mB.y.mul(k(6))).add(mB.z.mul(k(7))).add(mB.w.mul(k(8))).add(miss.mul(k(9))).add(hole.mul(k(10))); col = (mix(col, vec3(dv), step(0.5, U.debug))).toVar(); }
    // roughness
    rough = (mix(rough, float(0.9), inside)).toVar();
    rough = (clamp(rough.add(mA.x.mul(0.12)).sub(pol.mul(0.35)).add(mA.z.mul(0.3)).add(mB.w.mul(0.25)).sub(oil.mul(0.65)).add(miss.mul(0.2)).sub(repl.mul(0.2)), 0.08, 1)).toVar();
    // height (m) for the bump: peeled paint is a step below the lifted rim, cracks and missing tiles are recessed, moss is soft volume
    h = (rim.mul(0.0025).sub(inside.mul(0.0012)).sub(mB.y.mul(0.003)).sub(miss.mul(0.012)).add(mB.w.mul(0.004).mul(nz)).sub(chip.mul(0.0016)).sub(tg.mul(0.0003))).toVar();
    const dPx = dFdx(P), dPy = dFdy(P), dHx = dFdx(h), dHy = dFdy(h), r1 = cross(dPy, Nw), r2 = cross(Nw, dPx), det = dot(dPx, r1), grad = sign(det).mul(dHx.mul(r1).add(dHy.mul(r2)));
    const Np = normalize(abs(det).mul(Nw).sub(grad.mul(1.2))).toVar();
    return { color: col, roughness: rough, normal: Np, hole, wearA: mA, wearB: mB, eff: e };
  };

  /**
   * Make a stock NodeMaterial (MeshStandard / Physical) age, once, at build time.
   * opts: { attributes: true (read the geometry's wcue / whist / wmisc and displace by wdisp, wnrm: prepare.js), displace: true, tags: true, holes: false (true: missing pieces, alpha-tested and double sided; about 1.4 ms at 1080p, so wear.apply swaps it in only from about age 0.75) }
   */
  const dress = (mat, opt = {}) => {
    if (mat.userData.wearDressed) return mat;
    const { attribute, positionLocal, normalWorldGeometry: normalWorld, positionWorld, materialColor, materialRoughness } = TSL, att = opt.attributes !== false;
    const base = mat.colorNode ?? materialColor, c0 = vec3(base.rgb ?? base), r0 = float(mat.roughnessNode ?? materialRoughness);
    const cue = att ? attribute('wcue', 'vec4') : vec4(0.3, 0.85, 0.15, 0.1), hist = att ? attribute('whist', 'vec4') : vec4(0.5, 0.5, 0.7, 0.3), misc = att ? attribute('wmisc', 'vec4') : vec4(0.37, 0, 0, 0);
    let N0 = normalWorld;
    if (att && opt.displace !== false) {
      const e = eff(hist, vec4(U.age, U.care, U.scale, 0)).toVar(), amt = e.x.pow(1.25).mul(float(0.25).add(e.y.mul(0.75))).mul(U.geom).toVar();
      mat.positionNode = positionLocal.add(attribute('wdisp', 'vec3').mul(amt));
      N0 = normalize(normalWorld.add(attribute('wnrm', 'vec3').mul(amt)));
    }
    const s = surface({ color: c0, roughness: r0, N: N0, P: positionWorld, cue, hist, misc, tags: opt.tags !== false });
    mat.colorNode = vec4(s.color, 1); mat.roughnessNode = s.roughness; mat.normalNode = normalize(cameraViewMatrix.mul(vec4(s.normal, 0)).xyz);
    if (opt.holes === true && att && !lite) { mat.opacityNode = float(1).sub(s.hole); mat.alphaTest = 0.5; mat.side = THREE.DoubleSide; }
    mat.userData.wearDressed = true; mat.needsUpdate = true; return mat;
  };

  return { surface, dress, maskA, maskB, tag, eff, surf2, U };
}

// ---- city/buildings/wear.js: the town-wide building knobs (grime, damp, streaks, render loss, fade, lichen, cracks) and their helpers
export const buildingWearKnobs = {
  age:     { type: 'number', default: 0.55, min: 0, max: 1, step: 0.01, desc: 'How old the whole town looks: 0 is just built, 1 is centuries of neglect.' },
  dirt:    { type: 'number', default: 1, min: 0, max: 2, step: 0.05, desc: 'Grime and soot settling over walls, strongest low down and under eaves.' },
  damp:    { type: 'number', default: 1, min: 0, max: 2, step: 0.05, desc: 'Rising damp: the dark, greenish band at the foot of every wall, with a salt line on top.' },
  streaks: { type: 'number', default: 1, min: 0, max: 2, step: 0.05, desc: 'Rain streaks running down from sills, cornices and roof edges.' },
  patches: { type: 'number', default: 1, min: 0, max: 2, step: 0.05, desc: 'How much render has fallen away to show the stone or brick under it.' },
  fade:    { type: 'number', default: 1, min: 0, max: 2, step: 0.05, desc: 'How far sun has bleached the paint on walls, shutters and doors.' },
  lichen:  { type: 'number', default: 1, min: 0, max: 2, step: 0.05, desc: 'Lichen and moss on roof tiles, sills and copings.' },
  cracks:  { type: 'number', default: 1, min: 0, max: 2, step: 0.05, desc: 'Hairline cracks in render, mostly running from window corners.' },
  snow:    { type: 'number', default: 0, min: 0, max: 1, step: 0.05, desc: 'Fresh snow lying on roofs, sills and copings; cold-climate buildings hold the most.' },
  wet:     { type: 'number', default: 0, min: 0, max: 1, step: 0.05, desc: 'Rain: walls darken, metal and paint turn glossy, puddles on the ground mirror the sky and the lights.' },
};

// 256×256 RGBA8, tiles in both axes. R, G: two independent fBm fields (4 → 64 cells), B: fine fBm (16 → 128), A: ridged.
export function makeNoiseTexture(THREE, size = 256) {
  const rnd = mulberry32Raw(7177 >>> 0);
  const lattice = n => { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = rnd(); return a; };
  const field = (freqs) => {
    const out = new Float32Array(size * size); let amp = 1, tot = 0;
    for (const f of freqs) {
      const L = lattice(f), cell = size / f;
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const fx = x / cell, fy = y / cell, ix = Math.floor(fx), iy = Math.floor(fy);
        let tx = fx - ix, ty = fy - iy; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
        const x1 = (ix + 1) % f, y1 = (iy + 1) % f;
        const a = L[iy * f + ix], b = L[iy * f + x1], c = L[y1 * f + ix], d = L[y1 * f + x1];
        out[y * size + x] += amp * ((a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty);
      }
      tot += amp; amp *= 0.5;
    }
    let lo = 1e9, hi = -1e9; for (const v of out) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo);
    return out;
  };
  const r = field([4, 8, 16, 32, 64]), g = field([4, 8, 16, 32, 64]), b = field([16, 32, 64, 128]), a = field([8, 16, 32, 64]);
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    data[i * 4] = r[i] * 255; data[i * 4 + 1] = g[i] * 255; data[i * 4 + 2] = b[i] * 255;
    data[i * 4 + 3] = (1 - Math.abs(a[i] * 2 - 1)) * 255;
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true; tex.anisotropy = 8; tex.needsUpdate = true;
  return tex;
}


export function createWear({ THREE, TSL }) {
  const { Fn, uniform, float, vec2, vec3, vec4, texture, fract, floor, dot, mix, smoothstep, saturate, clamp, abs, max, min, exp, pow } = TSL;
  const noiseTex = makeNoiseTexture(THREE);
  const U = {};
  for (const [k, d] of Object.entries(buildingWearKnobs)) U[k] = uniform(d.default);

  // noise lookups: N(uv) returns the RGBA noise at uv given in noise tiles
  const N = uv => texture(noiseTex, uv);
  const hash12 = Fn(([p]) => {
    const p3 = fract(vec3(p.x, p.y, p.x).mul(0.1031)).toVar();
    p3.addAssign(dot(p3, p3.yzx.add(33.33)));
    return fract(p3.x.add(p3.y).mul(p3.z));
  });
  const hash22 = Fn(([p]) => {
    const p3 = fract(vec3(p.x, p.y, p.x).mul(vec3(0.1031, 0.1030, 0.0973))).toVar();
    p3.addAssign(dot(p3, p3.yzx.add(33.33)));
    return fract(p3.xx.add(p3.yz).mul(p3.zy));
  });

  // effective age of one surface: town age × the building's own weathering (from its record)
  const ageOf = w => saturate(U.age.mul(w));

  // grime: low-frequency blotches, more near the ground and under the eave line
  const grime = Fn(([uv, v, top, age]) => {
    const n = N(uv.mul(0.045)).r.mul(0.65).add(N(uv.mul(0.21)).g.mul(0.35));
    const low = exp(v.mul(-0.55)).mul(0.5);
    const eave = smoothstep(1.2, 0.0, top.sub(v)).mul(0.6);
    return saturate(n.sub(0.35).mul(1.4).add(low).add(eave)).mul(age).mul(U.dirt).mul(0.55);
  });

  // rising damp: returns (mask, salt line); the line wanders between ~0.3 m and ~1.3 m with age
  const damp = Fn(([uv, v, age]) => {
    const wob = N(vec2(uv.x.mul(0.07), 0.37)).r.mul(0.8).add(N(uv.mul(0.6)).b.mul(0.25));
    const line = float(0.15).add(age.mul(U.damp).mul(wob.add(0.25)).mul(1.1));
    const m = smoothstep(line.add(0.05), line.sub(0.35), v);
    const salt = smoothstep(0.09, 0.0, abs(v.sub(line).sub(0.03))).mul(saturate(age.mul(U.damp).mul(1.5).sub(0.2)));
    return vec2(m.mul(saturate(age.mul(U.damp).mul(1.6))), salt.mul(0.5));
  });

  // a rain streak below a drip edge. d = metres below the edge (>0), x = metres across from the streak centre,
  // halfW = half width of the source. Streaks are broken up vertically and fade with distance.
  const streak = Fn(([x, d, halfW, len, uvSeed, age]) => {
    const across = smoothstep(halfW.add(0.08), halfW.mul(0.55), abs(x));
    const fall = exp(d.div(len).negate()).mul(smoothstep(-0.01, 0.06, d));
    const brk = N(vec2(x.mul(2.6).add(uvSeed), d.mul(0.09))).b;
    const fine = N(vec2(x.mul(9.0).add(uvSeed.mul(1.7)), d.mul(0.25))).g;
    return saturate(across.mul(fall).mul(brk.mul(1.4).add(fine.mul(0.6)).sub(0.45)).mul(2.2)).mul(age).mul(U.streaks);
  });

  // render loss: 1 where the render has fallen away. Worse low down (damp), at corners and with age.
  const renderLoss = Fn(([uv, v, edge, age]) => {
    const n = N(uv.mul(0.09)).g.mul(0.7).add(N(uv.mul(0.5)).r.mul(0.3));
    const bias = exp(v.mul(-0.8)).mul(0.25).add(edge.mul(0.15));
    const th = float(1.02).sub(age.mul(U.patches).mul(0.42)).sub(bias.mul(age));
    return smoothstep(th, th.add(0.025), n);
  });
  // a thin rim just outside a loss patch: the broken render edge, catches shadow
  const lossRim = Fn(([uv, v, edge, age]) => {
    const n = N(uv.mul(0.09)).g.mul(0.7).add(N(uv.mul(0.5)).r.mul(0.3));
    const bias = exp(v.mul(-0.8)).mul(0.25).add(edge.mul(0.15));
    const th = float(1.02).sub(age.mul(U.patches).mul(0.42)).sub(bias.mul(age));
    return smoothstep(th.sub(0.05), th, n).mul(smoothstep(th.add(0.03), th, n));
  });

  // sun-faded paint: desaturates, pales and warms slightly; patchy
  const fadePaint = Fn(([col, uv, age]) => {
    const l = dot(col, vec3(0.2126, 0.7152, 0.0722));
    const n = N(uv.mul(0.13)).r;
    const f = saturate(age.mul(U.fade).mul(n.mul(0.6).add(0.55)));
    const grey = mix(col, vec3(l), f.mul(0.55));
    return mix(grey, vec3(0.78, 0.76, 0.70), f.mul(0.28));
  });

  // peeling paint on wood: 1 where bare wood shows
  const peel = Fn(([uv, edge, age]) => {
    const n = N(uv.mul(0.6)).b.mul(0.6).add(N(uv.mul(0.15)).g.mul(0.4));
    const th = float(1.0).sub(age.mul(U.fade).mul(0.38)).sub(edge.mul(age).mul(0.2));
    return smoothstep(th, th.add(0.04), n);
  });

  // hairline cracks: ridges of the A channel, gated by age and by a "stress" field (near openings)
  const crack = Fn(([uv, stress, age]) => {
    const r = N(uv.mul(0.33)).a;
    const r2 = N(uv.mul(0.9).add(0.31)).a;
    const line = smoothstep(0.985, 0.998, r).max(smoothstep(0.99, 0.999, r2).mul(0.6));
    const gate = smoothstep(0.55, 0.85, N(uv.mul(0.05).add(0.7)).r.add(stress.mul(0.5)));
    return line.mul(gate).mul(saturate(age.mul(U.cracks).mul(1.4).sub(0.25)));
  });

  // lichen: crusty spots, more on surfaces facing up. Returns (yellow-orange crust, grey-green crust)
  const lichen = Fn(([uv, up, age, amount]) => {
    const a = U.lichen.mul(age).mul(amount).toVar();
    const n1 = N(uv.mul(0.35)).b.mul(0.55).add(N(uv.mul(0.07)).r.mul(0.45));
    const n2 = N(uv.mul(0.5).add(0.5)).b.mul(0.55).add(N(uv.mul(0.09).add(0.3)).g.mul(0.45));
    const th = float(1.0).sub(a.mul(0.33)).sub(up.mul(a).mul(0.08));
    return vec2(smoothstep(th, th.add(0.05), n1), smoothstep(th.add(0.02), th.add(0.07), n2));
  });

  // apply grime, damp and streaks to a wall colour
  const applyWall = Fn(([col, dirt, dampV, strk, crk]) => {
    const c = col.toVar();
    c.assign(mix(c, c.mul(vec3(0.56, 0.53, 0.46)), dirt));
    c.assign(mix(c, c.mul(vec3(0.50, 0.52, 0.42)), dampV.x.mul(0.85)));
    c.assign(mix(c, vec3(0.86, 0.85, 0.80), dampV.y));
    c.assign(mix(c, c.mul(vec3(0.42, 0.40, 0.36)), strk.mul(0.75)));
    c.assign(mix(c, c.mul(0.35), crk));
    return c;
  });

  return {
    knobs: buildingWearKnobs, U, noiseTex, N, hash12, hash22, ageOf,
    grime, damp, streak, renderLoss, lossRim, fadePaint, peel, crack, lichen, applyWall,
    set(k) { for (const [n, v] of Object.entries(k || {})) if (U[n] && typeof v === 'number') U[n].value = v; },
    get() { const o = {}; for (const n in U) o[n] = U[n].value; return o; },
    dispose() { noiseTex.dispose(); },
  };
}

// ---- shading/stacks-weather.js:
export const PAINT_WEATHERED = {
  name: 'paint-weathered', space: 'object', filter: true, base: { color: '#ffffff', roughness: 0.6, metalness: 0.15 }, bump: { strength: 1 },
  layers: [
    { name: 'tone', noise: { type: 'fbm', scale: 0.07, octaves: 3, seed: 'tone' }, target: 'color', blend: 'multiply', ramp: [[0.2, '#e2dfd9'], [0.8, '#ffffff']] },
    { name: 'blotch', noise: { type: 'fbm', scale: 0.6, octaves: 3, seed: 'blotch' }, remap: { levels: [0.3, 0.75] }, target: 'color', blend: 'multiply', ramp: [[0, '#efece6'], [1, '#ffffff']] },
    { name: 'rust', noise: { type: 'fbm', scale: 0.61, octaves: 5, lacunarity: 2.7, gain: 0.52, seed: 'rust' }, remap: { threshold: 0.66, soft: 0.07 } },
    { name: 'rust-colour', from: 'rust', target: 'color', color: '#6b3519', amount: 0.92 },
    { name: 'rust-core', noise: { type: 'fbm', scale: 14, octaves: 2, seed: 'rust-core' }, remap: { levels: [0.35, 0.72] }, mask: 'rust', target: 'color', color: '#3a1f12', amount: 0.7 },
    { name: 'rust-rough', from: 'rust', target: 'roughness', value: 0.93 },
    { name: 'rust-metal', from: 'rust', target: 'metalness', value: 0.04 },
    { name: 'rust-bump', from: 'rust', target: 'bump', depth: 0.0012 },
    { name: 'pits', noise: { type: 'cells', out: 'f1', scale: 38, jitter: 0.9, seed: 'pits' }, remap: [{ threshold: 0.2, soft: 0.06 }, { invert: true }], mask: 'rust', target: 'bump', blend: 'subtract', depth: 0.0008 },
    { name: 'streaks', noise: { type: 'fbm', scale: [5, 0.32, 5], octaves: 3, seed: 'streaks' }, remap: { threshold: 0.62, soft: 0.1 }, mask: { input: '@up', levels: [0.05, 0.75], invert: true } },
    { name: 'streak-colour', from: 'streaks', target: 'color', color: '#7a4424', amount: 0.42 },
    { name: 'salt', noise: { type: 'fbm', scale: 0.09, octaves: 4, gain: 0.6, seed: 'salt' }, remap: { threshold: 0.58, soft: 0.2 }, mask: { input: '@up', levels: [0.2, 0.9] } },
    { name: 'salt-colour', from: 'salt', target: 'color', color: '#cfcac1', amount: 0.32 },
    { name: 'salt-rough', from: 'salt', target: 'roughness', value: 0.8, amount: 0.5 },
    { name: 'grime', input: '@up', remap: { levels: [-0.95, -0.15] }, target: 'color', blend: 'multiply', ramp: [[0, '#6d6a64'], [1, '#ffffff']], amount: 0.6 },
  ],
};

/** the same layers opened up: steel given up to rust (a wreck, an abandoned yard, a factory pipe left out) */
export const RUST_HEAVY = {
  ...PAINT_WEATHERED, name: 'rust-heavy', base: { color: '#8a5a3c', roughness: 0.82, metalness: 0.1 },
  layers: PAINT_WEATHERED.layers.map((L) => (L.name === 'rust' ? { ...L, remap: { threshold: 0.42, soft: 0.12 } } : L.name === 'rust-colour' ? { ...L, color: '#7a3a17' }
    : L.name === 'rust-bump' ? { ...L, depth: 0.0025 } : L.name === 'streak-colour' ? { ...L, amount: 0.6 } : L.name === 'salt-colour' ? { ...L, amount: 0.12 } : L)),
};

/** a copy of a weathering stack for a role: base colour, roughness, metalness, and how much rust, salt and grime (0..1, 0.5 is the stack as written). Same layers: same shader */
export function weatheredRole(stack, o = {}) {
  const k = (v, d) => (v == null ? d : v), rust = k(o.rust, 0.5), salt = k(o.salt, 0.5), grime = k(o.grime, 0.5);
  const at = (name, fn) => (L) => (L.name === name ? fn(L) : L);
  const mods = [
    at('rust', (L) => ({ ...L, remap: { threshold: 0.66 + (0.5 - rust) * 0.5, soft: L.remap.soft } })),
    at('rust-colour', (L) => ({ ...L, amount: rust > 0.01 ? L.amount : 0 })), at('rust-core', (L) => ({ ...L, amount: rust > 0.01 ? L.amount : 0 })),
    at('streak-colour', (L) => ({ ...L, amount: L.amount * rust * 2 })), at('salt-colour', (L) => ({ ...L, amount: L.amount * salt * 2 })), at('grime', (L) => ({ ...L, amount: Math.min(1, L.amount * grime * 2) })),
  ];
  return { ...stack, name: stack.name, base: { ...stack.base, ...(o.color ? { color: o.color } : {}), ...(o.roughness != null ? { roughness: o.roughness } : {}), ...(o.metalness != null ? { metalness: o.metalness } : {}) },
    layers: stack.layers.map((L) => mods.reduce((x, f) => f(x), L)) };
}
