// surface-kit.js: the textured surface classes of the material library. Ground (height-blended layers), stone, bark and foliage: ONE shader per class, every knob a uniform, textures baked on the GPU at load (surface-textures.js), one weather for the page (weathering.js (surface weather), which can follow sdk/src/weather/core.js). Most callers never touch this file: the material library (index.js) draws a surface preset by name or words, const lib = createMaterialLibrary({ THREE, TSL, renderer }); await lib.surfaceReady(); lib.apply(stone, 'mossy boulder'); lib.apply(ground, 'meadow ground', { heightAt }); Walls: the wall presets (presets.js, cls 'wall') are drawn by the material library with our detail stone. and the presets (presets.js SURFACE_PRESETS) are knob values of one schema (surface-schema.js SURFACE_KIT_SCHEMA, the Library's 'surface-materials' recipe). const M = createMaterialKit({ THREE, TSL, renderer }); renderer is needed to bake the textures await M.ready(); bakes every procedural texture (~0.1-2 s) ground.material = M.terrain({ layers: M.defaultLayers(), heightAt }); one shader, all knobs uniforms stump.material = M.surface('bark'); cylinder uv in metres; each object's radius and height from its bounding box (or userData.kit.radius,.height) stone.material = M.surface('stone'); leaf.material = M.foliage({ kind: 'leaf' }); M.make('ground-meadow', { heightAt }) a preset (presets.js SURFACE_PRESETS) or { cls, params }: the class's material with the preset's knobs (cached per preset) M.setKnobs(target, params) SURFACE_KIT_SCHEMA values on a material (its own), on a mesh (that object's attributes), or on null (kit-wide and the world's weather) M.weatherU.wet.value = 0.8; M.followWeather(weather) the whole world shares one weather; follow the page's (its wetness and snow cover) M.update(dt, { reducedMotion }) wind clock (slows to near still) and the followed weather Node-level pieces, for recipes that build their own materials (call them inside a TSL Fn; they use If/Loop): M.stochasticTile(texture(tex, uvNode), opts) -> vec4 hex-tiled sample, repeats never show M.detail(surface, knobs) -> surface close-up grain (parallax lives in the surface builders) M.weather(surface, { wet, dust, moss, snow, streaks, wear }, own) -> surface (numbers multiply the global knobs; own: this material's amounts, the larger wins) M.material(() => surface, opts) -> MeshStandardNodeMaterial A "surface" is a plain object of world-space nodes; see weathering.js (surface weather). Every knob is { type, default, min, max, desc } (TERRAIN_KNOBS, LAYER_KNOBS, DETAIL_KNOBS, FOLIAGE_KNOBS, WEATHER_KNOBS, TEXTURE_KNOBS) and lives in a uniform, so changing it never recompiles anything. Methods (written from the papers for this file, MIT, Onyro): - Hex tiling: M. - Height blend: A. - Biplanar projection on steep faces after I. Quilez ("biplanar mapping", 2020); UDN normal blend. - Parallax occlusion mapping: - Cotangent frame without stored tangents: C. - Thin-surface translucency: wrap-free back lighting bounded by the front face's diffuse (so a leaf never outshines its own lit side), cf. Barré-Brisebois & Bouchard, GDC 2011 (three's MeshSSSNodeMaterial).

import { createProceduralTextures, KNOBS as TEXTURE_KNOBS } from './surface-textures.js';
import { createSurfaceWeather, WEATHER_KNOBS } from './weathering.js';
import { surfaceById } from './presets.js';

export { TEXTURE_KNOBS, WEATHER_KNOBS };

export const TERRAIN_KNOBS = {
  heightBlend: { type: 'float', default: 1, min: 0, max: 1, desc: 'Layers meet by height, so stones poke through grass and sand fills the cracks (0 = a plain soft fade).' },
  blendDepth: { type: 'float', default: 0.12, min: 0.01, max: 0.5, desc: 'Softness of those height transitions: small is crisp, large is blurred.' },
  stochastic: { type: 'float', default: 1, min: 0, max: 1, desc: 'Hides texture repeats by shifting and turning hexagonal patches (0 = plain tiling).' },
  rotation: { type: 'float', default: 1, min: 0, max: 1, desc: 'How far each patch may turn (0 = only shifted).' },
  patchSize: { type: 'float', default: 1.4, min: 0.3, max: 6, desc: 'Size in metres of the hexagonal patches.' },
  patchBlend: { type: 'float', default: 5, min: 1, max: 12, desc: 'How crisply neighbouring patches meet; high is less smeared.' },
  triplanar: { type: 'float', default: 1, min: 0, max: 1, desc: 'Projects rock along steep faces instead of stretching it from above (0 = off).' },
  normalStrength: { type: 'float', default: 1, min: 0, max: 2, desc: 'Strength of all surface relief in the lighting.' },
  debug: { type: 'float', default: 0, min: 0, max: 1, desc: 'Paints each terrain layer a flat colour to show where it wins (1 = on).' },
};
const DEBUG_COLORS = [[0.5, 0.3, 0.1], [0.9, 0.8, 0.3], [0.1, 0.7, 0.1], [0.5, 0.5, 0.55], [1, 1, 1], [0.8, 0.2, 0.8]];

export const LAYER_KNOBS = {
  coverage: { type: 'float', default: 1, min: 0, max: 1, desc: 'How much of its allowed ground this layer covers.' },
  altMin: { type: 'float', default: -100, min: -20, max: 20, desc: 'Lowest altitude (metres) the layer grows at.' },
  altMax: { type: 'float', default: 100, min: -20, max: 20, desc: 'Highest altitude (metres) the layer grows at.' },
  slopeMin: { type: 'float', default: 0, min: 0, max: 90, desc: 'Gentlest slope (degrees) the layer covers.' },
  slopeMax: { type: 'float', default: 90, min: 0, max: 90, desc: 'Steepest slope (degrees) the layer holds on to.' },
  steep: { type: 'float', default: 91, min: 10, max: 91, desc: 'Above this slope (degrees) the layer takes over completely (91 = never).' },
  soft: { type: 'float', default: 0.5, min: 0.05, max: 4, desc: 'Width in metres of the altitude fade.' },
  breakup: { type: 'float', default: 0.6, min: 0, max: 1, desc: 'How patchy the layer is, from even to broken into islands.' },
  hollow: { type: 'float', default: 0, min: -1, max: 1, desc: 'Preference for hollows (+) or for bumps and ridges (-).' },
  tile: { type: 'float', default: 2, min: 0.3, max: 12, desc: 'Metres one copy of this layer\'s texture covers.' },
};
// where each layer knob lives in the per-layer uniform arrays (R0, R1, R2: one vec4 each per layer)
// R0 = (coverage, breakup, hollow, soft m), R1 = (altMin m, altMax m, slopeMin deg, slopeMax deg),
// R2 = (steep deg, triplanar flag 0/1, tile m, noise channel 0..4). Written from JS (layer knobs), read by maskOf
// and sampleLayer in the terrain shader.
export const LAYER_SLOTS = { coverage: [0, 'x'], breakup: [0, 'y'], hollow: [0, 'z'], soft: [0, 'w'], altMin: [1, 'x'], altMax: [1, 'y'],
  slopeMin: [1, 'z'], slopeMax: [1, 'w'], steep: [2, 'x'], tile: [2, 'z'] };

export const DETAIL_KNOBS = {
  pom: { type: 'float', default: 1, min: 0, max: 2, desc: 'Parallax depth: stones, mortar and bark look truly recessed (scales each texture\'s relief).' },
  pomSteps: { type: 'float', default: 8, min: 0, max: 32, desc: 'Parallax quality right by the camera (0 switches it off).' },
  pomDistance: { type: 'float', default: 5, min: 1, max: 25, desc: 'Metres from the camera beyond which parallax fades out.' },
  grain: { type: 'float', default: 0.7, min: 0, max: 1, desc: 'Fine grain and pitting that only appears close up.' },
  grainDistance: { type: 'float', default: 3, min: 0.5, max: 10, desc: 'Metres from the camera beyond which the grain fades out.' },
};

/* near land relief: the camera distance (m) it fades out over, and per recipe [normal gain, albedo variation, pebbles, pebble roughness] */
export const LD_NEAR = [20, 45];
/* far land look: the camera distance (m) it fades in over (landFarLook), after the near relief has gone */
export const LF_FAR = [48, 150];
export const LAND_DETAIL_BY_RECIPE = { grass: [0.3, 0.3, 0.05, 0.85], soil: [0.9, 0.4, 0.5, 0.8], rock: [1, 0.35, 0.3, 0.7], sand: [0.5, 0.25, 0.3, 0.75], snow: [0.2, 0.1, 0, 0.5] };

export const FOLIAGE_KNOBS = {
  translucency: { type: 'float', default: 0.65, min: 0, max: 1, desc: 'Sunlight shining through from behind; never brighter than the lit face.' },
  sheen: { type: 'float', default: 0.15, min: 0, max: 1, desc: 'Soft velvet sheen at grazing angles, as on petals.' },
  sheenSoftness: { type: 'float', default: 0.5, min: 0.1, max: 1, desc: 'How broad that sheen is.' },
  gloss: { type: 'float', default: 0.55, min: 0, max: 1, desc: 'Waxy shine of the upper face.' },
  veins: { type: 'float', default: 0.6, min: 0, max: 1, desc: 'How visible the veins are.' },
  width: { type: 'float', default: 0.42, min: 0.15, max: 0.5, desc: 'Width of the blade relative to its length.' },
  tip: { type: 'float', default: 0.7, min: 0.2, max: 1.6, desc: 'Shape of the tip: low is pointed, high is rounded.' },
  serration: { type: 'float', default: 0.3, min: 0, max: 1, desc: 'Saw-tooth edge.' },
  wind: { type: 'float', default: 0.5, min: 0, max: 1, desc: 'How much the leaf flutters in the breeze.' },
};
const FOLIAGE_KINDS = {
  leaf: { front: [0.05, 0.11, 0.02], back: [0.1, 0.16, 0.045], vein: [0.16, 0.2, 0.06], sheenColor: [0.6, 0.7, 0.5], values: {} },
  petal: { front: [0.6, 0.18, 0.28], back: [0.65, 0.3, 0.38], vein: [0.7, 0.35, 0.42], sheenColor: [1, 0.85, 0.9],
    values: { translucency: 0.8, sheen: 0.8, sheenSoftness: 0.35, gloss: 0.2, veins: 0.25, width: 0.5, tip: 1.4, serration: 0 } },
};

// Per-object values the host can set and read (not only global knobs). Three vec4 slots, standard names:
//   kitInstA = (tint.r, tint.g, tint.b, seed)    kitInstB = (age, wetness, snow, moss)    kitInstC = (lod, attention, -, -)
// Plain meshes: mesh.userData.kit = { tint: [r, g, b], seed, ... } (read per object as it draws, missing = default).
// Instanced meshes: material option perInstance: 'attribute' + geometry attributes from M.instanceAttributes(count).
// Every default leaves the material exactly as it was before these slots existed.
export const INSTANCE_ATTRIBUTES = {
  tint: { type: 'color', default: [1, 1, 1], min: 0, max: 2, slot: 'kitInstA.xyz', desc: 'Multiplies the base colour, before weather (snow and moss stay their own colour).' },
  seed: { type: 'float', default: 0, min: 0, max: 1, slot: 'kitInstA.w', desc: 'Shifts the texture (and the leaf flutter) so copies of one object differ. Not used by the terrain.' },
  age: { type: 'float', default: 0, min: 0, max: 1, slot: 'kitInstB.x', desc: '0 = as authored, 1 = old: up to twice the edge wear and moss.' },
  wetness: { type: 'float', default: 1, min: 0, max: 2, slot: 'kitInstB.y', desc: 'Multiplies the world wetness for this object (0 = stays dry, e.g. under cover).' },
  snow: { type: 'float', default: 1, min: 0, max: 2, slot: 'kitInstB.z', desc: 'Multiplies the world snow for this object.' },
  moss: { type: 'float', default: 1, min: 0, max: 2, slot: 'kitInstB.w', desc: 'Multiplies the world moss for this object.' },
  lod: { type: 'float', default: 0, min: 0, max: 1, slot: 'kitInstC.x', desc: '0 = full detail, 1 = no parallax and no close-up grain (the host sets it by distance or budget).' },
  attention: { type: 'float', default: 1, min: 0, max: 1, slot: 'kitInstC.y', desc: 'How much the viewer is looking at it; parallax and grain scale by attention x (1 - lod).' },
};
const INSTANCE_SLOTS = [['tint', 'seed'], ['age', 'wetness', 'snow', 'moss'], ['lod', 'attention']];
// write one object's values into slot k (0 = kitInstA, 1 = kitInstB, 2 = kitInstC) of a 4-float array or Vector4
function packInstance(v = {}, k, out) {
  const g = (name) => v[name] ?? INSTANCE_ATTRIBUTES[name].default;
  if (k === 0) { const t = g('tint'); out[0] = t[0]; out[1] = t[1]; out[2] = t[2]; out[3] = g('seed'); }
  if (k === 1) { out[0] = g('age'); out[1] = g('wetness'); out[2] = g('snow'); out[3] = g('moss'); }
  if (k === 2) { out[0] = g('lod'); out[1] = g('attention'); out[2] = 0; out[3] = 0; }
  return out;
}

/* colours: the schema speaks '#rrggbb' sRGB, the kit linear [r, g, b]; a tint is a multiplier, each channel of '#rrggbb' times 2 ('#808080' = 1, as authored) */
const s2l = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), l2s = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
export const linToHex = (a) => '#' + a.map((v) => Math.round(Math.min(1, Math.max(0, l2s(Math.max(0, v)))) * 255).toString(16).padStart(2, '0')).join('');
export const hexToLin = (h) => [1, 3, 5].map((i) => s2l(parseInt(String(h).slice(i, i + 2), 16) / 255));
export function tintOf(hex) { return [1, 3, 5].map((i) => (parseInt(String(hex).slice(i, i + 2), 16) / 255) * 2); }
export function tintHex(m) { return '#' + m.map((v) => Math.round(Math.min(1, Math.max(0, v / 2)) * 255).toString(16).padStart(2, '0')).join(''); }
const capital = (x) => x.charAt(0).toUpperCase() + x.slice(1);
/** the schema key of a texture recipe's knob ('soil', 'pebbles' -> 'soilPebbles') and back */
export const TEXTURE_KEYS = Object.fromEntries(Object.entries(TEXTURE_KNOBS).flatMap(([rec, K]) => Object.keys(K).filter((k) => k !== 'unused').map((k) => [rec + capital(k), [rec, k]])));

const PCG = /* wgsl */ `
fn pcgK_(v: u32) -> u32 {
  let s = v * 747796405u + 2891336453u;
  let w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
  return (w >> 22u) ^ w;
}`;
// four deterministic random numbers for an integer lattice vertex
const HEX_HASH = /* wgsl */ `
// in: v, a hexagon vertex's integer lattice id; out .xy: offset (new), uv shift 0..1 in tiles; .z: angle (new), turn
// 0..1 (x 2π, times rotation knob); .w unused. Written here, read by hexGrid.
fn hexHash(v: vec2<f32>) -> vec4<f32> {
  let c = vec2<i32>(floor(v + vec2<f32>(0.5)));
  let a = pcgK_(bitcast<u32>(c.x) ^ pcgK_(bitcast<u32>(c.y) + 2654435769u));
  let b = pcgK_(a);
  return vec4<f32>(f32(a & 0xffffu), f32(a >> 16u), f32(b & 0xffffu), f32(b >> 16u)) / 65535.0;
}`;

/* fix3-load-land: the page-wide name suffix of a terrain layer list: '' for the first list seen (kitA, kitB, kitHexTap as before), then 1, 2... */
const KIT_TAGS = new Map();
export const kitTag = (key) => { if (!KIT_TAGS.has(key)) KIT_TAGS.set(key, KIT_TAGS.size ? String(KIT_TAGS.size) : ''); return KIT_TAGS.get(key); };
export function createMaterialKit({ THREE, TSL, renderer, size = 1024, anisotropy = 4, sampling = 'grad' }) {
  const {
    Fn, uniform, float, int, vec2, vec3, vec4, Loop, If, Break, select, texture, code, wgslFn, property,
    positionWorld, positionGeometry, normalGeometry, normalWorldGeometry, cameraPosition, cameraViewMatrix,
    modelWorldMatrix, modelWorldMatrixInverse, modelPosition, uv, frontFacing, faceDirection,
    normalize, mix, smoothstep, saturate, clamp, max, min, abs, dot, cross, length, floor, fract, sin, cos, pow, sqrt,
    acos, step, dFdx, dFdy, fwidth, inverseSqrt, luminance, varying,
  } = TSL;

  const T = createProceduralTextures({ THREE, TSL, renderer, size, anisotropy });
  const TU = T.uniforms;
  const W = createSurfaceWeather({ THREE, TSL, noise: { tex: T.tex.noise.a, tile: TU.noise.tile } });
  const hexHash = wgslFn(HEX_HASH, [code(PCG)]);
  const knobU = (defs) => Object.fromEntries(Object.entries(defs).map(([k, d]) => [k, uniform(d.default)]));
  const terrainU = knobU(TERRAIN_KNOBS), detailU = knobU(DETAIL_KNOBS);
  /*
 * the terrain by distance. farStart..farEnd (m): the full look fades to one cheap look (no hex, no parallax, the two best layers, one
 * albedo tap and one detail tap each); midStart..farStart: hex taps and weak layers are dropped step by step. farOff = 1 keeps the old full look everywhere (A/B). The no* floats are measurement switches.
 */
  /* farOff back to 0: the distance cut keeps the biggest hex tap and the best layer and renormalises what is left (hexLayer, the two-layer pass), so no cell goes dark; 1 is the old full look for A/B */
  const lodU = { farStart: uniform(150), farEnd: uniform(200), midStart: uniform(40), farOff: uniform(0)   /* the distance look is the default again; ?landfar=old shows the old full look */, noHex: uniform(0), noPom: uniform(0), layerCap: uniform(99), noNoise: uniform(0), deepY: uniform(-1e9), landDetail: uniform(1), seaY: uniform(-1e9), landFarLook: uniform(1) };   /* landFarLook 1 = relief, strata, scree and big colour patches on the far land (landFarLook() below; ?landfarlook=0 or the Switches row 'Land far look' turns it off) */   /* landDetail 1 = the near land relief (landDetail() below; ?landdetail=0 or the Switches row 'Land detail' turns it off), seaY = the sea level the land ground's wet band sits on */   /* deepY: world height under which the ground is hidden by opaque water (the land ground sets it from the sea): no surface work there */
  const time = uniform(0);   /* wind clock, s (slowed under reduced motion), written by M.update, read by the foliage flutter */

  // per-object slots (see INSTANCE_ATTRIBUTES): uniforms refreshed for each object as it draws, or instance attributes
  function instanceNodes(mode) {
    let A, B, C;
    if (mode === 'attribute') {
      A = TSL.attribute('kitInstA', 'vec4'); B = TSL.attribute('kitInstB', 'vec4'); C = TSL.attribute('kitInstC', 'vec4');
    } else {
      const slot = (k) => {
        const v = new THREE.Vector4();
        /* the object's own values over the material's starting values (a preset's tint, age ...: mat.userData.kitDefaults) */
        return uniform(v).onObjectUpdate(({ object, material }) => { const d = material?.userData?.kitDefaults, o = object?.userData?.kit; const a = packInstance(d ? { ...d, ...o } : o, k, [0, 0, 0, 0]); return v.set(a[0], a[1], a[2], a[3]); });
      };
      A = slot(0); B = slot(1); C = slot(2);
    }
    // tint: Cd multiplier; seed: seed; age: age; wetness: wetness; snow: snow; moss: moss; lod: lod; attention: attention
    return { tint: A.xyz, seed: A.w, age: B.x, wetness: B.y, snow: B.z, moss: B.w, lod: C.x, attention: C.y };
  }
  // detail factor from the slots: parallax depth and grain amount scale by attention x (1 - lod); 1 by default
  const detailFactor = (I) => I.attention.mul(float(1).sub(I.lod));
  // the material's own weather multipliers times the object's slots (age adds wear and moss)
  const instWeather = (w, I) => {
    const age1 = float(1).add(I.age);
    const m = (v, n) => (v == null ? n : (v.isNode ? v : float(v)).mul(n));
    return { wet: m(w.wet, I.wetness), snow: m(w.snow, I.snow), moss: m(w.moss, I.moss.mul(age1)), wear: m(w.wear, age1), dust: w.dust, streaks: w.streaks };
  };
  /* this material's own amount of each weather layer (a preset's moss on a dry day): uniforms, 0 = only the world's */
  const ownWeather = () => Object.fromEntries(['wet', 'dust', 'moss', 'snow', 'streaks', 'wear'].map((k) => [k, uniform(0)]));
  /* a box's size, for each object as it draws: its geometry's bounding box (cached on the geometry) */
  const boxOf = (object) => { const g = object?.geometry; if (!g) return null; const c = g.userData.kitBox; if (c) return c; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox, v = new THREE.Vector3(); b.getSize(v); return (g.userData.kitBox = v); };
  const TA = {}, TB = {};   /* one texture node per texture; taps are .sample() clones that share its binding */
  for (const n of Object.keys(T.tex)) { TA[n] = texture(T.tex[n].a); if (T.tex[n].b) TB[n] = texture(T.tex[n].b); }

  // ---------------------------------------------------------------- small helpers
  // 'grad' = textureSampleGrad (anisotropic); 'level' = textureSampleLevel with the LOD worked out here
  const log2size = Math.log2(size);
  // heights (blend scores, the parallax march) don't need anisotropic filtering: they take the cheap path
  const tap = (node, uvT, gx, gy, layer = null, cheap = false) => {
    let n = node.sample(uvT);
    if (layer !== null) n = n.depth(layer);
    return (sampling === 'grad' && !cheap) ? n.grad(gx, gy)
      : n.level(TSL.log2(max(max(dot(gx, gx), dot(gy, gy)), 1e-12)).mul(0.5).add(log2size).max(0));
  };
  const rot = (cs, q) => vec2(cs.x.mul(q.x).sub(cs.y.mul(q.y)), cs.y.mul(q.x).add(cs.x.mul(q.y)));
  const rotT = (cs, q) => vec2(cs.x.mul(q.x).add(cs.y.mul(q.y)), cs.x.mul(q.y).sub(cs.y.mul(q.x)));
  const decodeN = (b) => b.xy.mul(2).sub(1);   /* texture B .xy (0..1) -> tangent normal x, y (-1..1) */
  // world perturbation of a tangent normal t projected along axis a (0 = x: coords zy, 1 = y: xz, 2 = z: xy)
  const pert = (a, t) => select(a.equal(0), vec3(0, t.y, t.x), select(a.equal(1), vec3(t.x, 0, t.y), vec3(t.x, t.y, 0)));
  const coordsOf = (a, p) => select(a.equal(0), p.zy, select(a.equal(1), p.xz, p.xy));
  const comp = (a, v) => select(a.equal(0), v.x, select(a.equal(1), v.y, v.z));

  // ---------------------------------------------------------------- hex tiling (Mikkelsen 2022)
  // grid over plane coordinates P (metres); returns the three hexagon centres, their turn and offset, weights
  function hexGrid(P, cell, stoch, turn) {
    const st = P.div(cell);
    const sk = vec2(st.x.sub(st.y.mul(0.57735027)), st.y.mul(1.15470054)).toVar();
    const base = floor(sk).toVar(), f = fract(sk).toVar();
    const z = float(1).sub(f.x).sub(f.y);
    const s = step(0, z.negate()).toVar(), s2 = s.mul(2).sub(1);
    const w = vec3(z.negate().mul(s2), s.sub(f.y.mul(s2)), s.sub(f.x.mul(s2))).toVar();
    const vs = [base.add(vec2(s, s)), base.add(vec2(s, float(1).sub(s))), base.add(vec2(float(1).sub(s), s))];
    const taps = vs.map((v) => {
      const h = hexHash({ v }).toVar();
      const ang = h.z.sub(0.5).mul(Math.PI * 2).mul(turn).mul(stoch);
      return { c: vec2(v.x.add(v.y.mul(0.5)), v.y.mul(0.8660254)).mul(cell).toVar(), cs: vec2(cos(ang), sin(ang)).toVar(), off: h.xy.mul(stoch).toVar() };
    });
    // w: blend weights of the three hexagon taps (barycentric 0..1, sum 1); per tap: c (new) the hexagon centre in
    // plane metres, cs (new) cos/sin of its turn, off (new) its uv shift in tiles. Read by hexLayer.
    return { w, taps };
  }

  // three taps of one layer's textures over a hex grid; weights favour the taller tap so patches meet at
  // natural edges (a stone stays whole rather than ghosting into its neighbour)
  // name = a recipe's own 2D textures; or A/B array textures + layer index + tile
  /*
 * a terrain's hex taps are ONE WGSL function (kitHexTap, made per terrain by hexTapFn): the tap's coordinates (turn, shift, tile) and its fetch, picture A or B,
 * cheap level or anisotropic grad. Each inline copy was about 1 KB of the land ground's WGSL, twelve of them. Every uniform arrives as an argument and the arrays carry fixed names (kitA, kitB),
 * so a second build of the material matches the cached function
 */
  function hexTapFn(A, B, fname = 'kitHexTap') {
    return Fn(([P, gx0, gy0, c, cs, off, tile, ly, cheap, useB]) => {
      const uvT = rot(cs, P.sub(c)).add(c).div(tile).add(off), gx = rot(cs, gx0).div(tile), gy = rot(cs, gy0).div(tile), o = vec4(0).toVar();
      If(useB.greaterThan(0.5), () => { o.assign(tap(B, uvT, gx, gy, ly)); }).ElseIf(cheap.greaterThan(0.5), () => { o.assign(tap(A, uvT, gx, gy, ly, true)); }).Else(() => { o.assign(tap(A, uvT, gx, gy, ly)); });
      return o;
    }).setLayout({ name: fname, type: 'vec4', inputs: [['P', 'vec2'], ['gx0', 'vec2'], ['gy0', 'vec2'], ['c', 'vec2'], ['cs', 'vec2'], ['off', 'vec2'], ['tile', 'float'], ['ly', 'float'], ['cheap', 'float'], ['useB', 'float']].map(([name, type]) => ({ name, type })) });
  }
  /** a texture node whose every sample keeps one fixed name (three's TextureNode.clone drops it): what a layout function needs to read it */
  const fixedName = (t, name) => { const C = t.clone; t.name = name; t.clone = function () { const n = C.call(this); n.name = this.name; n.clone = this.clone; return n; }; return t; };
  function hexLayer({ name, A = TA[name], B = TB[name], layer = null, tile = TU[name].tile, P, dPdx, dPdy, grid, sharp, heightOnly = false, thr = 0.02, tapF = null }) {
    // blend weights from the triangle grid alone first; a tap whose weight is negligible is never fetched
    const wp = [grid.w.x, grid.w.y, grid.w.z].map((w) => pow(w, sharp).toVar());
    const wsum = wp[0].add(wp[1]).add(wp[2]).add(1e-6).toVar();
    // tap coordinates are rebuilt inside each branch (a node first built in one branch can't be reused in another)
    const at = (i) => {
      const t = grid.taps[i];
      return { uvT: rot(t.cs, P.sub(t.c)).add(t.c).div(tile).add(t.off), gx: rot(t.cs, dPdx).div(tile), gy: rot(t.cs, dPdy).div(tile) };
    };
    /* a tap is kept when its share is over thr OR it is the biggest share (so a cell never loses every tap, whatever thr is); the same float decides the fetch and the weight, and the kept weights are renormalised below */
    const wn = wp.map((w) => w.div(wsum).toVar()), mx = max(max(wn[0], wn[1]), wn[2]).toVar();
    const keep = wn.map((w) => max(step(thr, w), step(mx, w)).toVar());
    const a = [0, 1, 2].map((i) => {
      const v = vec4(0).toVar();
      If(keep[i].greaterThan(0.5), () => { if (tapF) { const t = grid.taps[i]; v.assign(tapF(P, dPdx, dPdy, t.c, t.cs, t.off, tile, layer, float(heightOnly ? 1 : 0), float(0))); return; } const q = at(i); v.assign(tap(A, q.uvT, q.gx, q.gy, layer, heightOnly)); });
      return v;
    });
    // then bias towards the taller tap, so patches meet at natural edges (a stone stays whole)
    const ww = wp.map((w, i) => w.mul(keep[i]).mul(a[i].a.add(0.15)));   /* a dropped tap carries no weight */
    const sum = ww[0].add(ww[1]).add(ww[2]).add(1e-6);
    const W3 = ww.map((w) => w.div(sum).toVar());
    const height = a.reduce((acc, r, i) => acc.add(r.a.mul(W3[i])), float(0));
    if (heightOnly) return { height };
    const albedo = a.reduce((acc, r, i) => acc.add(r.rgb.mul(r.rgb).mul(W3[i])), vec3(0)).toVar();
    const t = vec2(0).toVar(), rough = float(0).toVar(), ao = float(0).toVar(), bw = float(1e-6).toVar();
    [0, 1, 2].forEach((i) => {
      If(W3[i].greaterThan(0.01), () => {
        const t3 = grid.taps[i], q = tapF ? null : at(i);
        const bb = (tapF ? tapF(P, dPdx, dPdy, t3.c, t3.cs, t3.off, tile, layer, float(0), float(1)) : tap(B, q.uvT, q.gx, q.gy, layer)).toVar();
        t.addAssign(rotT(grid.taps[i].cs, decodeN(bb)).mul(W3[i]));
        rough.addAssign(bb.z.mul(W3[i])); ao.addAssign(bb.w.mul(W3[i])); bw.addAssign(W3[i]);
      });
    });
    // albedo: Cd linear; height: relief (new) 0..1; t: N, tangent-plane normal x, y; rough: rough; ao: occlusion
    return { albedo, height: height.toVar(), t: t.div(bw), rough: rough.div(bw), ao: ao.div(bw) };
  }

  // one plain tap (structured textures such as masonry must not turn)
  function plainLayer({ name, P, dPdx, dPdy, heightOnly = false }) {
    const tile = TU[name].tile;
    const a = TA[name].sample(P.div(tile)).grad(dPdx.div(tile), dPdy.div(tile)).toVar();
    if (heightOnly) return { height: a.a };
    const b = TB[name].sample(P.div(tile)).grad(dPdx.div(tile), dPdy.div(tile)).toVar();
    return { albedo: a.rgb.mul(a.rgb), height: a.a, t: decodeN(b), rough: b.z, ao: b.w };
  }

  /** Public: hex-tiled sample of any texture node, using its own uv. Luminance biases the blend. */
  function stochasticTile(texNode, { cell = 0.5, rotate = 1, sharp = 5 } = {}) {
    const P = (texNode.uvNode || uv()).toVar();
    const dx = dFdx(P).toVar(), dy = dFdy(P).toVar();
    const g = hexGrid(P, float(cell), float(1), float(rotate));
    const taps = g.taps.map((t) => texNode.sample(rot(t.cs, P.sub(t.c)).add(t.c).add(t.off)).grad(rot(t.cs, dx), rot(t.cs, dy)).toVar());
    const ww = [g.w.x, g.w.y, g.w.z].map((w, i) => pow(w, float(sharp)).mul(luminance(taps[i].rgb).add(0.2)));
    const sum = ww[0].add(ww[1]).add(ww[2]).add(1e-6);
    return taps.reduce((acc, t, i) => acc.add(t.mul(ww[i].div(sum))), vec4(0));
  }

  // ---------------------------------------------------------------- parallax occlusion (Tatarchuk 2006)
  // coords: plane coordinates in metres; Vt: unit view vector in that plane's frame (x, y along the coords, z out)
  function parallax({ coords, Vt, depth, heightAt, dist }) {
    const n = floor(detailU.pomSteps.mul(float(1).sub(smoothstep(detailU.pomDistance.mul(0.5), detailU.pomDistance, dist)))
      .mul(step(0.001, depth))).toVar();
    const out = vec2(coords).toVar();
    If(n.greaterThan(0.5), () => {
      const dz = float(1).div(n);
      const shift = Vt.xy.div(max(Vt.z, 0.5)).mul(depth).negate().mul(dz).toVar();
      const cur = vec2(coords).toVar(), prev = vec2(coords).toVar();
      /*
 * the height is read at ONE place, the top of each turn (turn 0 is the start point), so the march's sample (a whole hex layer on the land) is written once, not twice;
 * the turns, the break and the state at the end are the old loop's exactly (it read the start before the loop and each new point at the end of a turn)
 */
      const layer = float(0).toVar(), hd = float(1).toVar();
      const pLayer = float(0).toVar(), pHd = float(1).toVar();
      Loop({ start: int(0), end: int(n).add(1), type: 'int', condition: '<' }, ({ i }) => {
        hd.assign(float(1).sub(heightAt(cur)));
        If(i.equal(0), () => { pHd.assign(hd); });
        If(i.equal(int(n)).or(layer.greaterThanEqual(hd)), () => { Break(); });
        prev.assign(cur); pLayer.assign(layer); pHd.assign(hd);
        cur.addAssign(shift); layer.addAssign(dz);
      });
      const after = hd.sub(layer), before = pHd.sub(pLayer);
      out.assign(mix(cur, prev, saturate(after.div(after.sub(before).sub(1e-5)))));
    });
    return out;
  }

  // ---------------------------------------------------------------- close-up grain (M.detail)
  /* the grain's two textures, or the same pictures as one layer of a terrain's own arrays (G = { a, b, layer }): */
  const grainTap = (G, which, P, gx, gy) => (G ? (which ? G.b : G.a).sample(P).depth(G.layer).grad(gx, gy) : (which ? TB.grain : TA.grain).sample(P).grad(gx, gy));
  function detail(sf, knobs = {}, G = null) {
    const amt = knobs.grain != null ? (knobs.grain.isNode ? knobs.grain : float(knobs.grain)) : detailU.grain;
    const dist = length(cameraPosition.sub(sf.pos));
    const fade = float(1).sub(smoothstep(detailU.grainDistance.mul(0.4), detailU.grainDistance, dist)).mul(amt).toVar();
    const an = abs(sf.ng);
    const ax = select(an.x.greaterThan(an.y).and(an.x.greaterThan(an.z)), float(0), select(an.y.greaterThan(an.z), float(1), float(2))).toVar();
    const tile = TU.grain.tile;
    const P = coordsOf(ax, sf.pos).div(tile).toVar();
    const gx = dFdx(P).toVar(), gy = dFdy(P).toVar();
    const albedo = vec3(sf.albedo).toVar(), n = vec3(sf.n).toVar(), rough = float(sf.rough).toVar(), height = float(sf.height).toVar();
    If(fade.greaterThan(0.001), () => {
      const a = grainTap(G, 0, P, gx, gy).toVar(), b = grainTap(G, 1, P, gx, gy).toVar();
      albedo.mulAssign(mix(1, a.r.mul(a.r).mul(4), fade.mul(0.35)));
      n.assign(normalize(n.add(pert(ax, decodeN(b).mul(fade)).mul(0.8))));
      rough.assign(saturate(rough.add(b.z.sub(0.5).mul(0.3).mul(fade))));
      height.addAssign(a.a.sub(0.5).mul(0.1).mul(fade));
    });
    return { ...sf, albedo, n, rough, height };
  }

  // ---------------------------------------------------------------- near land relief Only inside LD_NEAR (m): two coarse taps of the grain texture (tiles of 4 and 17 grain tiles, the second turned 37 degrees and shifted, so no tile edge reads) on the dominant axis (rock on a steep face follows the face), a normal and albedo variation weighted by the material the two best layers are (LAND_DETAIL_BY_RECIPE), the weather noise already read for the masks as a 3 to 9 m albedo breakup (anti-tiling), and pebbles (the coarse height's tops, lighter and rougher). Far pixels pay one uniform branch. ?landdetail=0 builds no near relief at all: the old shader exactly.
  function landDetail(sf, { dist, dpx, dpy, i1, i2, wA, wB, slope, nzA, nzB, LG, deepF, ldP, ldOut, G = null }) {
    const nearK = float(1).sub(smoothstep(LD_NEAR[0], LD_NEAR[1], dist)).mul(lodU.landDetail).toVar();
    const albedo = vec3(sf.albedo).toVar(), n = vec3(sf.n).toVar(), rough = float(sf.rough).toVar(), mulA = float(1).toVar();
    If(nearK.greaterThan(0.004).and(deepF.not()), () => {
      const g = LG.element(i1).mul(wA).add(LG.element(i2).mul(wB)).toVar();   /* x normal gain, y albedo variation, z pebbles, w pebble roughness */
      const an = abs(sf.ng), ax = select(an.x.greaterThan(an.y).and(an.x.greaterThan(an.z)), float(0), select(an.y.greaterThan(an.z), float(1), float(2))).toVar();
      const steep = smoothstep(32, 52, slope).toVar();
      const Q = coordsOf(ax, sf.pos).toVar(), gx = coordsOf(ax, dpx).toVar(), gy = coordsOf(ax, dpy).toVar(), t0 = TU.grain.tile;
      const s1 = t0.mul(4), s2 = t0.mul(17);
      const P1 = Q.div(s1).toVar(), P2 = vec2(Q.x.mul(0.7986).sub(Q.y.mul(0.6018)), Q.x.mul(0.6018).add(Q.y.mul(0.7986))).div(s2).add(0.31).toVar();
      const a1 = grainTap(G, 0, P1, gx.div(s1), gy.div(s1)).toVar(), b1 = grainTap(G, 1, P1, gx.div(s1), gy.div(s1)).toVar();
      const a2 = grainTap(G, 0, P2, gx.div(s2), gy.div(s2)).toVar(), b2 = grainTap(G, 1, P2, gx.div(s2), gy.div(s2)).toVar();
      const k = nearK.mul(g.x).mul(float(1).add(steep.mul(0.6)));
      const dn = decodeN(b1).mul(0.9).add(decodeN(b2).mul(0.55));
      n.assign(normalize(n.add(pert(ax, dn).mul(k).mul(1.2))));
      const pb = smoothstep(0.58, 0.8, a1.a.mul(0.65).add(a2.a.mul(0.35))).mul(g.z).mul(nearK).toVar();
      const speck = mix(1, a1.r.mul(a1.r).mul(4), 0.5).mul(mix(1, a2.r.mul(a2.r).mul(4), 0.5));
      const patch = float(1).add(nzA.g.sub(0.5).mul(1.5).add(nzB.r.sub(0.5).mul(1.1)).mul(g.y).mul(nearK));
      mulA.assign(patch.mul(mix(1, speck, g.y.mul(nearK))).mul(float(1).add(pb.mul(0.35))).max(0.3));
      rough.assign(saturate(mix(rough, g.w, pb.mul(0.6)).add(b1.z.sub(0.5).mul(0.25).mul(nearK))));
    });
    ldP.assign(mulA);   /* the land ground multiplies the colour after its land layers with this (ldOut), so the layers' paint does not wash it out */
    if (!ldOut) albedo.mulAssign(mulA);
    return { ...sf, albedo, n, rough };
  }

  // ---------------------------------------------------------------- far land look From LF_FAR (m) on, all arithmetic on the land's own fields, no geometry: (1) relief, the surface normal's divergence in screen space (convex ridges lighter, gullies darker, gullies also lose ambient) plus a tilt of the normal by two noise taps, so the sun lights lumps; (2) strata, bands by height on steep faces, warped by the noise (7.5 m and 2.3 m periods, each fades out under its pixel footprint); (3) scree, a lighter greyer speckled band on the 16 to 40 degree slopes; (4) colour patches of about 120 m and 30 m, warm and cool. The result is a colour multiplier (lfP, applied by the land ground after its layers like the near relief's) and a changed normal. ?landfarlook=0 builds none of it.
  const noiseTap = (Z, P) => (Z ? Z.a.sample(P).depth(Z.layer) : TA.noise.sample(P));   /* the noise, or the same picture as a layer of a terrain's arrays (one sampler fewer on the land) */
  function landFarLook(sf, { dist, dpx, dpy, slope, deepF, lfP, lfOut, Z = null }) {
    const farK = smoothstep(LF_FAR[0], LF_FAR[1], dist).mul(lodU.landFarLook).toVar();
    const albedo = vec3(sf.albedo).toVar(), n = vec3(sf.n).toVar(), ao = float(sf.ao).toVar(), mulC = vec3(1).toVar();
    If(farK.greaterThan(0.004).and(deepF.not()), () => {
      const tl = TU.noise.tile, sL = tl.mul(60), sM = tl.mul(13), px = sf.pos.xz;
      const NL = noiseTap(Z, px.div(sL).add(0.17)).grad(dpx.xz.div(sL), dpy.xz.div(sL)).toVar();
      const NM = noiseTap(Z, px.div(sM).add(0.53)).grad(dpx.xz.div(sM), dpy.xz.div(sM)).toVar();
      const steep = smoothstep(28, 48, slope).toVar();
      const curv = dot(dFdx(sf.ng), dpx).div(dot(dpx, dpx).add(1e-6)).add(dot(dFdy(sf.ng), dpy).div(dot(dpy, dpy).add(1e-6))).mul(0.5).toVar();
      const cv = clamp(curv.mul(30), -0.45, 0.45).toVar();
      n.assign(normalize(n.add(vec3(NM.r.sub(0.5).add(NL.g.sub(0.5).mul(0.8)), 0, NM.g.sub(0.5).add(NL.r.sub(0.5).mul(0.8))).mul(farK.mul(float(0.45).add(steep.mul(0.6)))))));
      ao.mulAssign(float(1).add(min(cv, 0).mul(0.6).mul(farK)));
      const fp = length(dpy).toVar();
      const warp = NM.r.sub(0.5).mul(14).add(NL.g.sub(0.5).mul(30)).toVar();
      const y1 = sf.pos.y.add(warp).div(6.5).toVar(), y2 = sf.pos.y.add(warp.mul(0.6)).div(2.1).add(7.3).toVar();
      const h1 = fract(sin(floor(y1).mul(12.9898).add(4.1)).mul(43758.5453)).sub(0.5).mul(2), h2 = fract(sin(floor(y2).mul(78.233).add(1.3)).mul(24634.6345)).sub(0.5).mul(2);
      const seam = smoothstep(0.88, 1, fract(y1)).mul(float(1).sub(smoothstep(1.5, 4, fp)));
      const strat = h1.mul(float(1).sub(smoothstep(1.5, 4, fp))).mul(0.8).add(h2.mul(float(1).sub(smoothstep(0.3, 0.8, fp))).mul(0.4)).sub(seam.mul(0.5)).mul(steep).toVar();
      const scree = smoothstep(16, 22, slope).mul(float(1).sub(smoothstep(32, 40, slope))).toVar();
      const grit = NM.g.sub(0.5).mul(0.5).add(NM.b.mul(0.06));
      const big = NL.r.sub(0.5).toVar(), pat = smoothstep(0.35, 0.65, NL.g);
      const tone = float(1).add(cv.mul(0.55)).add(strat.mul(0.42)).add(scree.mul(float(0.16).add(grit))).add(big.mul(0.55)).add(NM.g.sub(0.5).mul(0.3)).toVar();
      const tint = mix(vec3(0.9, 0.98, 1.06), vec3(1.1, 1.0, 0.84), pat).toVar();
      tint.assign(mix(tint, mix(vec3(0.94, 0.97, 1.03), vec3(1.07, 1.0, 0.9), step(0, strat)), steep.mul(strat.abs().mul(1.5).min(1))));
      tint.assign(mix(tint, vec3(1.08, 1.05, 1.0), scree.mul(0.6)));
      mulC.assign(mix(vec3(1), tint.mul(tone), farK).max(0.45).min(1.5));
    });
    n.assign(normalize(n));
    lfP.assign(mulC);
    if (!lfOut) albedo.mulAssign(mulC);
    return { ...sf, albedo, n, ao };
  }

  // ---------------------------------------------------------------- materials from surfaces
  // The surface is computed in setupDiffuseColor, not in colorNode: three's shadow pass multiplies by
  // colorNode.a, so a heavy colorNode would be re-run for every shadow-map texel (measured: 41 KB shadow shaders).
  let matId = 0;
  function material(build, { Ctor = THREE.MeshStandardNodeMaterial, side = THREE.FrontSide, alpha = null, perInstance = 'object' } = {}) {
    const id = matId++;
    const I = instanceNodes(perInstance);
    // per-pixel outputs, written by the surface in setupDiffuseColor, read by three's lighting:
    // kitN: N, world unit normal; kitR: rough 0..1; kitAO: occlusion 0..1; kitAlb: Cd, linear albedo
    const nP = property('vec3', 'kitN' + id), rP = property('float', 'kitR' + id), aoP = property('float', 'kitAO' + id);
    const alP = property('vec3', 'kitAlb' + id);
    const surfaceCall = Fn(() => {
      const s = build(I);
      nP.assign(s.n); rP.assign(s.rough); aoP.assign(s.ao ?? 1);
      return s.albedo;
    })();
    const K = class extends Ctor {
      setupDiffuseColor(builder) { alP.assign(surfaceCall); return super.setupDiffuseColor(builder); }
    };
    const mat = new K({ side });
    mat.colorNode = alpha ? vec4(alP, alpha) : alP;
    mat.roughnessNode = rP;
    mat.metalnessNode = float(0);
    mat.normalNode = normalize(cameraViewMatrix.mul(vec4(nP, 0)).xyz);
    mat.aoNode = aoP;
    mat.userData.albedo = alP;
    mat.userData.instance = I;
    return mat;
  }

  // ---------------------------------------------------------------- terrain (M.terrain)
  function defaultLayers() {
    return [
      { name: 'soil', recipe: 'soil' },
      { name: 'sand', recipe: 'sand', rules: { coverage: 0.55, slopeMax: 22, breakup: 0.5, hollow: 0.9, altMax: 100 } },
      { name: 'grass', recipe: 'grass', rules: { coverage: 0.62, slopeMax: 30, breakup: 0.8, hollow: -0.3 } },
      { name: 'rock', recipe: 'rock', triplanar: true, rules: { coverage: 0.34, breakup: 1, steep: 36, hollow: -0.5 } },
      { name: 'snow', recipe: 'snow', rules: { coverage: 0, altMin: 1.2, soft: 0.6, breakup: 0.3, slopeMax: 45 } },
    ];
  }

  function terrain({ ldOut = false, layers = defaultLayers(), heightAt = null, parallax: usePom = true, perInstance = 'object', detail: dk = {}, weather: wk = {} } = {}) {
    const N = layers.length;
    const oU = ownWeather();
    /*
 * fix3-load-land: ONE SET OF ARRAYS, NAMES AND HEX-TAP FUNCTION PER LAYER LIST (TERR, kit-wide; the names page-wide by kitTag). Two kit terrains with different layers in one material
 * no longer both declare kitHexTap and read two textures named kitA: the first layer list keeps kitA, kitB, kitHexTap (the WGSL of every page today, unchanged), a second one
 * gets kitA1, kitB1, kitHexTap1. A rebuild of the same terrain (the snow coat, the canopy, an edit) reuses the same arrays and nodes: the same WGSL, no new compile, and no new arrays left behind
 * (each call made a new pair before)
 */
    const names = [...layers.map((L) => L.recipe), 'grain', 'noise'], tkey = names.join('|'); let TE = TERR.get(tkey);
    if (!TE) { const tag = kitTag(tkey), arr = T.makeArray(names), AA0 = fixedName(texture(arr.a), 'kitA' + tag), AB0 = fixedName(texture(arr.b), 'kitB' + tag); TE = { arr, AA: AA0, AB: AB0, HT: sampling === 'grad' ? hexTapFn(AA0, AB0, 'kitHexTap' + tag) : null, tag }; TERR.set(tkey, TE); }   /* the grain and the noise ride as the arrays' last layers (the same baked pictures, copied on every re-bake) */
    const AA = TE.AA, AB = TE.AB, HT = TE.HT, GR = { a: AA, b: AB, layer: float(N) }, NZ = { a: AA, layer: float(N + 1) };
    const rows = [0, 1, 2].map(() => layers.map(() => new THREE.Vector4()));
    const LU = {};
    layers.forEach((L, i) => {
      LU[L.name] = {};
      for (const [k, d] of Object.entries(LAYER_KNOBS)) {
        const [r, c] = LAYER_SLOTS[k];
        const v = rows[r][i];
        LU[L.name][k] = { get value() { return v[c]; }, set value(x) { v[c] = x; } };
        const init = (L.rules && L.rules[k] != null) ? L.rules[k] : (k === 'tile' ? T.knobs[L.recipe].tile : d.default);
        LU[L.name][k].value = init;
      }
      rows[2][i].y = L.triplanar ? 1 : 0;   /* R2.y: triplanar (new), 1 = biplanar on steep faces, set from the layer list */
      rows[2][i].w = i % 5;                  /* R2.w: channel (new), which noise mask breaks the layer up, 0..4 */
    });
    const R = rows.map((r) => TSL.uniformArray(r, 'vec4'));
    const lfP = property('vec3', 'kitLF' + matId);   /* the far look's colour multiplier, read by the land ground like ldP */
    const ldP = property('float', 'kitLD' + matId);   /* read by the land ground after its layers; material() below takes this id */
    const LG = TSL.uniformArray(layers.map((L) => new THREE.Vector4(...(LAND_DETAIL_BY_RECIPE[L.recipe] ?? LAND_DETAIL_BY_RECIPE.soil))), 'vec4');   /* per layer, the near relief by material (landDetail) */
    const U = terrainU;
    const triI = layers.findIndex((L) => L.triplanar);

    const build = (I) => {
      const pos = positionWorld.toVar(), ng = normalize(normalWorldGeometry).toVar();
      const dist = length(cameraPosition.sub(pos)).toVar();
      const dpx = dFdx(pos).toVar(), dpy = dFdy(pos).toVar();
      // altitude and hollowness change slowly: evaluate heightAt per vertex, interpolate
      let alt = pos.y, hollow = float(0);
      if (heightAt) {
        const pv = positionWorld.xz, r = 1.6, h0 = heightAt(pv);
        const avg = heightAt(pv.add(vec2(r, 0))).add(heightAt(pv.add(vec2(-r, 0))))
          .add(heightAt(pv.add(vec2(0, r)))).add(heightAt(pv.add(vec2(0, -r)))).mul(0.25);
        // kitAltHollow, per vertex: .x altitude (new), ground height from heightAt, m; .y hollow (new), 0..1 how far
        // the vertex sits below the ring 1.6 m around it. Written in the vertex stage, read by the layer rules and weather.
        const hv = varying(vec2(h0, saturate(avg.sub(h0).mul(5))), 'kitAltHollow');
        alt = hv.x; hollow = hv.y;
      }
      alt = float(alt).toVar(); hollow = float(hollow).toVar();
      const slope = acos(clamp(ng.y, -1, 1)).mul(180 / Math.PI).toVar();
      // nzA / nzB: the noise texture (patches, patchesfine, lichen, streaks) at 1.1x and 0.37x its tile, read by maskOf
      const nzA = vec4(0.5).toVar(), nzB = vec4(0.5).toVar();
      If(lodU.noNoise.lessThan(0.5), () => { nzA.assign(noiseTap(NZ, pos.xz.div(TU.noise.tile.mul(1.1)))); nzB.assign(noiseTap(NZ, pos.xz.div(TU.noise.tile.mul(0.37)).add(0.37))); });   /* the A/B switch is a uniform, so the samples stay in uniform control flow */
      const farW = select(lodU.farOff.greaterThan(0.5), float(0), smoothstep(lodU.farStart, lodU.farEnd, dist)).toVar();
      const midK = select(lodU.farOff.greaterThan(0.5), float(0), smoothstep(lodU.midStart, lodU.farStart, dist)).toVar();
      const deepF = pos.y.lessThan(lodU.deepY).toVar();
      const thrHex = max(float(0.02).add(midK.mul(0.28)), lodU.noHex.mul(0.34)).toVar(), thrLay = float(0.02).add(midK.mul(0.2)).toVar(), thrW = float(0.015).add(midK.mul(0.1)).toVar();

      // a layer's coverage before stacking, from its rules (uniform arrays, so any layer by index)
      const band = (x, lo, hi, sft) => smoothstep(lo.sub(sft), lo.add(sft), x).mul(float(1).sub(smoothstep(hi.sub(sft), hi.add(sft), x)));
      const maskOf = (li) => {
        const r0 = R[0].element(li), r1 = R[1].element(li), r2 = R[2].element(li);
        const ch = r2.w;
        const chan = select(ch.lessThan(0.5), float(0.5), select(ch.lessThan(1.5), nzA.r, select(ch.lessThan(2.5), nzB.g, select(ch.lessThan(3.5), nzA.g, mix(nzA.r, nzB.r, 0.5)))));
        const ground = band(alt, r1.x, r1.y, r0.w).mul(band(slope, r1.z, r1.w, float(5)));
        const field = mix(0.5, chan, r0.y).add(hollow.mul(r0.z).mul(0.6));
        const cov = smoothstep(float(1).sub(r0.x).sub(0.18), float(1).sub(r0.x).add(0.18), field);
        return select(li.equal(0), float(1), max(ground.mul(cov), smoothstep(r2.x.sub(5), r2.x.add(5), slope)));
      };

      // parallax on the stones: march the rock layer's height, then shift every layer by the same amount
      let P = pos.xz;
      if (triI >= 0 && usePom) {
        const Pv = pos.xz.toVar();
        /* the march only inside pomDistance (it faded to nothing there already; the mask and the hex grid ahead of it were paid on every pixel) */
        If(dist.lessThan(detailU.pomDistance).and(lodU.noPom.lessThan(0.5)), () => {
          const li = int(triI);
          const pres = saturate(maskOf(li).mul(3)).toVar();
          const tileR = R[2].element(li).z;
          const g0 = hexGrid(pos.xz, U.patchSize, U.stochastic, U.rotation);
          const V = normalize(cameraPosition.sub(pos));
          const hAt = (q) => mix(1, hexLayer({ A: AA, B: AB, tapF: HT, layer: li, tile: tileR, P: q, dPdx: dpx.xz, dPdy: dpy.xz, grid: g0, sharp: U.patchBlend, heightOnly: true }).height, pres);
          const depth = TU[layers[triI].recipe].relief.mul(detailU.pom).mul(smoothstep(0.85, 0.97, ng.y)).mul(step(0.2, pres)).mul(detailFactor(I));
          Pv.assign(parallax({ coords: pos.xz, Vt: vec3(V.x, V.z, V.y), depth, heightAt: hAt, dist }));
        });
        P = Pv;
      }
      const P3 = vec3(P.x, pos.y, P.y).toVar();

      // projection axes for layers that follow steep faces (biplanar: the two most square-on axes)
      const an = abs(ng);
      const ma = select(U.triplanar.lessThan(0.5), float(1),
        select(an.x.greaterThan(an.y).and(an.x.greaterThan(an.z)), float(0), select(an.y.greaterThan(an.z), float(1), float(2)))).toVar();
      const mi0 = select(an.x.lessThan(an.y).and(an.x.lessThanEqual(an.z)), float(0), select(an.y.lessThan(an.z), float(1), float(2)));
      const mi = select(mi0.equal(ma), select(ma.equal(0), float(2), float(0)), mi0).toVar();
      const me = float(3).sub(ma).sub(mi).toVar();
      const w0 = saturate(comp(ma, an).sub(0.5773).div(0.4227)).add(1e-3);
      const w1 = saturate(comp(me, an).sub(0.5773).div(0.4227)).mul(U.triplanar);
      const k0 = w0.div(w0.add(w1)).toVar(), k1 = float(1).sub(k0).toVar();

      // one layer by index: top projection, or biplanar when the layer is flagged to follow slopes
      const sampleLayer = (li, full) => {
        const r2 = R[2].element(li).toVar();
        const tri = r2.y.greaterThan(0.5);
        const ax0 = select(tri, ma, float(1)).toVar();
        const kk0 = select(tri, k0, float(1)).toVar();
        const plane = (ax) => {
          const Q = coordsOf(ax, P3).toVar();
          return hexLayer({ A: AA, B: AB, tapF: HT, layer: li, tile: r2.z, P: Q, dPdx: coordsOf(ax, dpx), dPdy: coordsOf(ax, dpy), grid: hexGrid(Q, U.patchSize, U.stochastic, U.rotation), sharp: U.patchBlend, heightOnly: !full, thr: thrHex });
        };
        /* the two planes are two turns of one loop, so the plane's grid and taps are written once per layer sample, not twice (height and full, three copies of the layer sample down to two); the second plane runs only where it did before; sums start from 0, which is exact */
        const r = { height: float(0).toVar() };
        if (full) Object.assign(r, { albedo: vec3(0).toVar(), d: vec3(0).toVar(), rough: float(0).toVar(), ao: float(0).toVar() });
        Loop(2, ({ i }) => {
          const first = i.equal(0), ax = select(first, ax0, me), k = select(first, kk0, k1);
          If(first.or(tri.and(k1.greaterThan(0.01))), () => {
            const sp = plane(ax);
            r.height.addAssign(sp.height.mul(k));
            if (full) { r.albedo.addAssign(sp.albedo.mul(k)); r.d.addAssign(pert(ax, sp.t).mul(k)); r.rough.addAssign(sp.rough.mul(k)); r.ao.addAssign(sp.ao.mul(k)); }
          });
        });
        return r;
      };

      const albedo = vec3(0).toVar(), d = vec3(0).toVar(), rough = float(0.5).toVar(), ao = float(1).toVar(), height = float(0.5).toVar(), i1 = int(0).toVar(), i2 = int(0).toVar(), wA = float(1).toVar(), wB = float(0).toVar();
      If(farW.lessThan(0.999).and(deepF.not()), () => {   /* the full look only where it can be seen */
        // pass 1, top layer down: stack the coverages, fetch heights, keep the two best height-blend scores
        const above = float(1).toVar();
        const s1 = float(-10).toVar(), s2 = float(-10).toVar();
        const a1 = float(0).toVar(), a2 = float(0).toVar(), h1 = float(0).toVar(), h2 = float(0).toVar();
        const bestA = float(-1).toVar(), bestL = int(0).toVar();   /* the biggest coverage, kept even when it is under thrLay (a pixel never ends with no layer) */
        /* the fallback (no layer reached thrLay: take the biggest coverage, so a pixel never ends with no layer) is one more turn of THIS loop (i = N), not a second written-out copy of the height sample; the state it starts from is the same (s1 still -10, s2, i2, a2, h2 untouched) */
        Loop(N + 1, ({ i }) => {
          const fb = i.greaterThanEqual(N), li = select(fb, bestL, int(N - 1).sub(i)).toVar(), a = float(0).toVar();
          If(fb.not(), () => {
            const m = maskOf(li).toVar();
            a.assign(m.mul(above));
            above.mulAssign(float(1).sub(m));
            If(a.greaterThan(bestA), () => { bestA.assign(a); bestL.assign(li); });
          });
          const aU = select(fb, bestA.max(1e-3), a), go = fb.and(s1.lessThan(-5)).or(fb.not().and(a.greaterThan(thrLay)).and(float(i).lessThan(lodU.layerCap)));
          If(go, () => {
            const h = sampleLayer(li, false).height.toVar();
            const sc = h.add(select(fb, bestA, a));
            If(sc.greaterThan(s1), () => {
              s2.assign(s1); i2.assign(i1); a2.assign(a1); h2.assign(h1);
              s1.assign(sc); i1.assign(li); a1.assign(aU); h1.assign(h);
            }).ElseIf(sc.greaterThan(s2), () => { s2.assign(sc); i2.assign(li); a2.assign(aU); h2.assign(h); });
          });
        });

        // height blend (Mishkinis) between the two best: the taller wins, softened by blendDepth
        const topS = s1.sub(U.blendDepth);
        const b2 = max(s2.sub(topS), 0).mul(saturate(a2.mul(12)));
        const wH = U.blendDepth.div(U.blendDepth.add(b2));
        const wL = a1.div(a1.add(a2).add(1e-6));
        wA.assign(mix(wL, wH, U.heightBlend)); wB.assign(float(1).sub(wA));

        // pass 2: full shading of those two layers only
        const wsum = float(1e-6).toVar(), hAcc = float(0).toVar();
        Loop(2, ({ i }) => {
          const li = select(i.equal(0), i1, i2).toVar();
          const w = select(i.equal(0), wA, wB).toVar();
          If(w.greaterThan(thrW), () => {
            const sl = sampleLayer(li, true);
            albedo.addAssign(sl.albedo.mul(w)); d.addAssign(sl.d.mul(w));
            rough.addAssign(sl.rough.mul(w)); ao.addAssign(sl.ao.mul(w)); hAcc.addAssign(select(i.equal(0), h1, h2).mul(w)); wsum.addAssign(w);
          });
        });
        albedo.divAssign(wsum); d.divAssign(wsum); rough.divAssign(wsum); ao.divAssign(wsum);
        height.assign(hAcc.div(wsum));
      });
      /* the far look, from farStart (faded in to farEnd): the two best layers by coverage, one albedo tap and one detail tap each at a level worked out from the footprint (no hex, no anisotropy) */
      If(farW.greaterThan(0.001).and(deepF.not()), () => {
        const ab = float(1).toVar(), b1 = float(0).toVar(), b2 = float(0).toVar(), l1 = int(0).toVar(), l2 = int(0).toVar();
        Loop(N, ({ i }) => {
          const li = int(N - 1).sub(i).toVar(), m = maskOf(li).toVar(), a = m.mul(ab).toVar();
          ab.mulAssign(float(1).sub(m));
          If(a.greaterThan(b1), () => { b2.assign(b1); l2.assign(l1); b1.assign(a); l1.assign(li); }).ElseIf(a.greaterThan(b2), () => { b2.assign(a); l2.assign(li); });
        });
        const fAl = vec3(0).toVar(), fD = vec3(0).toVar(), fR = float(0).toVar(), fA = float(0).toVar(), fH = float(0).toVar();
        const farTap = (lj, wt) => {
          const r2 = R[2].element(lj).toVar(), ax = select(r2.y.greaterThan(0.5), ma, float(1)).toVar(), Q = coordsOf(ax, P3).toVar(), uvT = Q.div(r2.z).toVar();
          const gx = coordsOf(ax, dpx).div(r2.z), gy = coordsOf(ax, dpy).div(r2.z);
          const a = tap(AA, uvT, gx, gy, lj, true).toVar(), b = tap(AB, uvT, gx, gy, lj, true).toVar();
          fAl.addAssign(a.rgb.mul(a.rgb).mul(wt)); fD.addAssign(pert(ax, decodeN(b)).mul(wt)); fR.addAssign(b.z.mul(wt)); fA.addAssign(b.w.mul(wt)); fH.addAssign(a.a.mul(wt));
        };
        const wf = smoothstep(0.25, 0.75, b1.div(b1.add(b2).add(1e-6))).toVar();
        /* the two far taps are two turns of one loop (the best layer, then the second where it shows), written once: the same sums in the same order */
        Loop(2, ({ i }) => {
          const first = i.equal(0);
          If(first.or(wf.lessThan(0.97)), () => { farTap(select(first, l1, l2).toVar(), select(first, wf, float(1).sub(wf)).toVar()); });
        });
        albedo.assign(mix(albedo, fAl, farW)); d.assign(mix(d, fD, farW)); rough.assign(mix(rough, fR, farW)); ao.assign(mix(ao, fA, farW)); height.assign(mix(height, fH, farW));
      });

      If(deepF, () => { albedo.assign(vec3(0.14, 0.17, 0.13)); rough.assign(0.9); });   /* under opaque water: a flat colour, no taps */
      let sf = { albedo: albedo.mul(I.tint), rough, ao, height, n: normalize(ng.add(d.mul(U.normalStrength))), ng, pos, hollow };
      sf = detail(sf, { ...dk, grain: (dk.grain != null ? (dk.grain.isNode ? dk.grain : float(dk.grain)) : detailU.grain).mul(detailFactor(I)) }, GR);
      if (lodU.landDetail.value > 0.5) sf = landDetail(sf, { dist, dpx, dpy, i1, i2, wA, wB, slope, nzA, nzB, LG, deepF, ldP, ldOut, G: GR });
      if (lodU.landFarLook.value > 0.5) sf = landFarLook(sf, { dist, dpx, dpy, slope, deepF, lfP, lfOut: ldOut, Z: NZ });
      sf = W.apply(sf, instWeather(wk, I), oU);
      const dc = (li) => DEBUG_COLORS.slice(1).reduce((acc, c, k) => select(li.equal(k + 1), vec3(...c), acc), vec3(...DEBUG_COLORS[0]));
      sf.albedo = mix(sf.albedo, dc(i1).mul(wA).add(dc(i2).mul(wB)).mul(0.5), step(0.5, U.debug));
      return sf;
    };
    const mat = material(build, { perInstance });
    if (lodU.landDetail.value > 0.5) mat.userData.landDetailMul = ldP;
    if (lodU.landFarLook.value > 0.5) mat.userData.landFarMul = lfP;
    mat.userData.kit = { type: 'terrain', layers: LU, knobs: U, arrays: TE.arr, own: oU };
    return mat;
  }

  // ---------------------------------------------------------------- objects (M.surface)
  // 'stone': biplanar + hex in world space;
  // 'bark': cylinder uv in metres + hex (shift only) + parallax, end grain on the cap.
  function surface(kind, opts = {}) {
    const U = terrainU;
    const local = { wet: opts.wet ?? 1, dust: opts.dust ?? 1, moss: opts.moss ?? 1, snow: opts.snow ?? 1, streaks: opts.streaks ?? 1, wear: opts.wear ?? 1 };
    const wU = Object.fromEntries(Object.entries(local).map(([k, v]) => [k, uniform(v)]));
    const oU = ownWeather();
    let build;
    if (kind === 'stone') {
      const rk = opts.recipe || 'rock';
      build = (I) => {
        const pos = positionWorld.toVar(), ng = normalize(normalWorldGeometry).toVar();
        const dpx = dFdx(pos).toVar(), dpy = dFdy(pos).toVar();
        const an = abs(ng);
        const ma = select(an.x.greaterThan(an.y).and(an.x.greaterThan(an.z)), float(0), select(an.y.greaterThan(an.z), float(1), float(2))).toVar();
        const mi0 = select(an.x.lessThan(an.y).and(an.x.lessThanEqual(an.z)), float(0), select(an.y.lessThan(an.z), float(1), float(2)));
        const mi = select(mi0.equal(ma), select(ma.equal(0), float(2), float(0)), mi0);
        const me = float(3).sub(ma).sub(mi).toVar();
        const tileScale = float(opts.scale ?? 1.6);
        const planes = [ma, me].map((ax) => {
          const Q = coordsOf(ax, pos).div(tileScale).add(I.seed.mul(vec2(37.17, 91.73))).toVar();
          const g = hexGrid(Q, U.patchSize, U.stochastic, U.rotation);
          return { ax, s: hexLayer({ name: rk, P: Q, dPdx: coordsOf(ax, dpx).div(tileScale), dPdy: coordsOf(ax, dpy).div(tileScale), grid: g, sharp: U.patchBlend }) };
        });
        const w0 = saturate(comp(ma, an).sub(0.5773).div(0.4227)).add(1e-3);
        const w1 = saturate(comp(me, an).sub(0.5773).div(0.4227));
        const k0 = w0.div(w0.add(w1)).toVar(), k1 = float(1).sub(k0);
        const [p0, p1] = planes;
        const blend = (f) => f(p0.s).mul(k0).add(f(p1.s).mul(k1));
        const d = pert(p0.ax, p0.s.t).mul(k0).add(pert(p1.ax, p1.s.t).mul(k1)).div(tileScale);
        let sf = {
          albedo: blend((s) => s.albedo), height: blend((s) => s.height), rough: blend((s) => s.rough), ao: blend((s) => s.ao),
          n: normalize(ng.add(d.mul(U.normalStrength))), ng, pos,
        };
        sf.albedo = sf.albedo.mul(I.tint);
        sf = detail(sf, { grain: detailU.grain.mul(detailFactor(I)) }); sf = W.apply(sf, instWeather(wU, I), oU);
        return sf;
      };
    } else if (kind === 'bark') {
      /* per object: (circumference in metres rounded to whole bark tiles, height, radius) from userData.kit.radius / .height, else opts, else the bounding box */
      const logV = new THREE.Vector3();
      const logU = uniform(logV).onObjectUpdate(({ object }) => {
        const u = object?.userData?.kit, b = boxOf(object);
        const radius = u?.radius ?? opts.radius ?? (b ? Math.max(b.x, b.z) / 2 : 0.35), h = u?.height ?? opts.height ?? (b ? b.y : 0.5), tile = T.knobs.bark.tile;
        return logV.set(Math.max(1, Math.round((2 * Math.PI * radius) / tile)) * tile, h, radius);
      });
      build = (I) => {
        const circ = logU.x, h = logU.y, radius = logU.z;
        const pl = positionGeometry.toVar(), nl = normalize(normalGeometry).toVar();
        const pos = positionWorld.toVar(), ng = normalize(normalWorldGeometry).toVar();
        const dist = length(cameraPosition.sub(pos)).toVar();
        const C = uv().mul(vec2(circ, h)).add(I.seed.mul(vec2(37.17, 91.73))).toVar();
        const dpx = dFdx(pos).toVar(), dpy = dFdy(pos).toVar(), dCx = dFdx(C).toVar(), dCy = dFdy(C).toVar();
        // cotangent frame (Schüler 2013)
        const dp2p = cross(dpy, ng), dp1p = cross(ng, dpx);
        const Tn = dp2p.mul(dCx.x).add(dp1p.mul(dCy.x)), Bn = dp2p.mul(dCx.y).add(dp1p.mul(dCy.y));
        const inv = inverseSqrt(max(max(dot(Tn, Tn), dot(Bn, Bn)), 1e-20));
        const Tw = Tn.mul(inv).toVar(), Bw = Bn.mul(inv).toVar();
        const V = normalize(cameraPosition.sub(pos));
        const Vt = vec3(dot(V, Tw), dot(V, Bw), dot(V, ng));
        const grid = (q) => hexGrid(q, U.patchSize.mul(0.5), U.stochastic, float(0));
        const hAt = (q) => hexLayer({ name: 'bark', P: q, dPdx: dCx, dPdy: dCy, grid: grid(q), sharp: U.patchBlend, heightOnly: true }).height;
        const side = smoothstep(0.75, 0.6, abs(nl.y)).toVar();
        const P = parallax({ coords: C, Vt, depth: TU.bark.relief.mul(detailU.pom).mul(side).mul(detailFactor(I)), heightAt: hAt, dist });
        const s = hexLayer({ name: 'bark', P, dPdx: dCx, dPdy: dCy, grid: grid(P), sharp: U.patchBlend });
        const nSide = normalize(ng.add(Tw.mul(s.t.x).add(Bw.mul(s.t.y)).mul(U.normalStrength)));
        // end grain on the cut top: growth rings, radial checks, a dark heart
        const r = length(pl.xz).toVar();
        const nz = TA.noise.sample(pl.xz.mul(0.6)).toVar();
        const ringP = r.mul(46).add(nz.r.mul(3.5));
        const ring = smoothstep(0.55, 1, abs(fract(ringP).mul(2).sub(1))).toVar();
        const ang = TSL.atan(pl.z, pl.x);
        const chk = smoothstep(0.985, 1, fract(ang.mul(5.3).add(nz.g.mul(1.5))).mul(saturate(r.div(radius).sub(0.3).mul(2)))).toVar();
        const rim = smoothstep(radius.mul(0.86), radius.mul(0.93), r);
        const endCol = mix(vec3(0.33, 0.24, 0.15), vec3(0.2, 0.13, 0.07), ring).mul(mix(1, 0.4, chk)).mul(mix(0.85, 1.1, nz.g));
        const capCol = mix(endCol, s.albedo, rim);
        const capH = float(0.6).sub(ring.mul(0.08)).sub(chk.mul(0.4));
        const capN = normalize(ng.add(vec3(ring.mul(0.06).mul(TSL.cos(ang)), 0, ring.mul(0.06).mul(TSL.sin(ang)))));
        const cap = float(1).sub(side).mul(float(1).sub(rim)).toVar();
        let sf = {
          albedo: mix(s.albedo, capCol, cap), height: mix(s.height, capH, cap), rough: mix(s.rough, 0.8, cap), ao: mix(s.ao, mix(1, 0.5, chk), cap),
          n: normalize(mix(nSide, capN, cap)), ng, pos, edge: float(1).sub(smoothstep(0, 0.04, abs(pl.y.sub(h.mul(0.5))))).mul(0.5),
        };
        sf.albedo = sf.albedo.mul(I.tint);
        sf = detail(sf, { grain: detailU.grain.mul(detailFactor(I)) }); sf = W.apply(sf, instWeather(wU, I), oU);
        return sf;
      };
    } else throw new Error('M.surface: unknown kind ' + kind);
    const mat = material(build, { perInstance: opts.perInstance || 'object' });
    mat.userData.kit = { type: kind, weather: wU, own: oU };
    return mat;
  }

  // ---------------------------------------------------------------- foliage (M.foliage)
  class FoliageLighting extends THREE.PhysicalLightingModel {
    direct({ lightDirection, lightColor, reflectedLight }, builder) {
      super.direct({ lightDirection, lightColor, reflectedLight }, builder);
      const m = builder.material;
      // light arriving on the far face (normalView already faces the viewer on either side)
      const back = saturate(dot(TSL.normalView.negate(), lightDirection));
      const toward = pow(saturate(dot(TSL.positionViewDirection, lightDirection.negate())), 3);
      const shape = back.mul(mix(0.55, 1, toward));
      // bounded by the lit face: albedo/pi times a transmittance below 1, so a leaf never glows
      reflectedLight.directDiffuse.addAssign(m.transColorNode.mul(lightColor).mul(shape).mul(1 / Math.PI));
    }
  }
  class FoliageMaterial extends THREE.MeshPhysicalNodeMaterial {
    static get type() { return 'FoliageMaterial'; }
    constructor(p) { super(p); this.transColorNode = vec3(0); }
    setupLightingModel() { return new FoliageLighting(false, true); }
  }

  function foliage(knobs = {}) {
    const kind = FOLIAGE_KINDS[knobs.kind || 'leaf'];
    const vals = { ...Object.fromEntries(Object.entries(FOLIAGE_KNOBS).map(([k, d]) => [k, d.default])), ...kind.values, ...knobs };
    const k = Object.fromEntries(Object.keys(FOLIAGE_KNOBS).map((key) => [key, uniform(vals[key])]));
    const colors = Object.fromEntries(['front', 'back', 'vein', 'sheenColor'].map((c) => [c, uniform(new THREE.Color(...(knobs[c] || kind[c])))]));
    const wU = { wet: uniform(1), dust: uniform(1), snow: uniform(1), moss: uniform(0), streaks: uniform(0), wear: uniform(0) };
    const oU = ownWeather();
    // blade outline in uv (base at v = 0, tip at v = 1)
    const shape = () => {
      const y = uv().y, x = uv().x.sub(0.5).mul(2);
      const ax = abs(x);
      const half = k.width.mul(pow(sin(pow(y.clamp(0.001, 1), 0.75).mul(Math.PI)), k.tip.mul(0.6)))
        .mul(float(1).add(k.serration.mul(0.07).mul(sin(y.mul(70)).mul(smoothstep(0.1, 0.3, y))))).toVar();
      const stem = step(ax, 0.025).mul(step(y, 0.12));
      const fw = fwidth(x).max(1e-4);
      const alpha = max(saturate(half.sub(ax).div(fw).add(0.5)), stem);
      const mid = float(1).sub(smoothstep(0.01, 0.035, ax));
      const vv = fract(y.sub(ax.mul(0.55)).mul(9));
      const sideV = float(1).sub(smoothstep(0, 0.07, min(vv, float(1).sub(vv)))).mul(step(ax, half.mul(0.92))).mul(float(1).sub(smoothstep(0.2, 0.9, ax.div(half.max(0.01)))));
      const vein = max(mid, sideV.mul(0.7)).mul(k.veins).toVar();
      // alpha: Alpha, blade outline 0..1 (alpha-tested at 0.5, also the shadow's alpha); vein: vein (new), vein
      // ridge 0..1 x veins knob; x: across (-1..1 across the blade); y: curveu (0 at the stem, 1 at the tip)
      return { alpha, vein, x, y, ax, half };
    };
    const shp = shape();
    let S = null;
    const mat = material((I) => {
      S = shape();
      const pos = positionWorld.toVar();
      const ng = normalize(normalWorldGeometry.mul(faceDirection)).toVar();
      const nzz = TA.noise.sample(uv().mul(vec2(0.5, 1.2)).add(modelPosition.xz).add(I.seed.mul(vec2(0.37, 0.71)))).toVar();
      const albedo = mix(select(frontFacing, colors.front, colors.back), colors.vein, S.vein.mul(0.7)).mul(mix(0.85, 1.15, nzz.g));
      // veins are raised ridges: tilt the normal across them
      const tilt = S.vein.mul(0.25).mul(TSL.sign(S.x));
      const n = normalize(ng.add(normalize(TSL.cross(ng, vec3(0, 1, 0)).add(1e-4)).mul(tilt)));
      const rough = mix(float(0.75), float(1).sub(k.gloss.mul(0.65)), select(frontFacing, float(1), float(0)));
      let sf = { albedo: albedo.mul(I.tint), rough, ao: float(1), height: float(0.5).add(S.vein.mul(0.3)), n, ng, pos };
      sf = W.apply(sf, instWeather(wU, I), oU);
      return sf;
    }, {
      Ctor: FoliageMaterial, side: THREE.DoubleSide, alpha: shp.alpha, perInstance: knobs.perInstance || 'object',
    });
    mat.opacityNode = shp.alpha;
    mat.alphaTest = 0.5;
    // transmitted colour: deeper and more saturated than the surface, less through the thick veins
    // transColorNode: transmitted colour (new name "transmit"), linear 0..1, capped below the lit face; read by FoliageLighting
    mat.transColorNode = mat.userData.albedo.mul(mat.userData.albedo.mul(0.4).add(0.6)).mul(2.2)
      .mul(k.translucency).mul(float(1).sub(shp.vein.mul(0.5))).min(mat.userData.albedo.mul(0.95).add(0.02));
    mat.sheenNode = colors.sheenColor.mul(k.sheen);
    mat.sheenRoughnessNode = k.sheenSoftness;
    // flutter: bend the blade about its stem, more towards the tip
    const ph = fract(sin(dot(modelPosition, vec3(12.9898, 78.233, 37.719))).mul(43758.5453)).mul(6.283).add(mat.userData.instance.seed.mul(6.283));
    const yy = uv().y;
    const sway = sin(time.mul(2.1).add(ph)).mul(0.6).add(sin(time.mul(5.3).add(ph.mul(1.7))).mul(0.4));
    // P += N x wind sway, m: flutter grows with curveu² (uv.y) and the wind knob; phase from the object's position + seed
    mat.positionNode = positionGeometry.add(normalGeometry.mul(sway.mul(k.wind).mul(0.035).mul(yy.mul(yy))));
    mat.userData.kit = { type: 'foliage', knobs: k, colors, weather: wU, own: oU, defaults: { ...vals } };
    return mat;
  }

  // ---------------------------------------------------------------- knobs and presets (surface-schema.js SURFACE_KIT_SCHEMA; presets.js SURFACE_PRESETS)
  let baked = false, follow = null;
  const LAYER_KEYS = new Set(Object.keys(LAYER_KNOBS)), WORLD_KEYS = new Set(Object.keys(WEATHER_KNOBS));
  /** SURFACE_KIT_SCHEMA values onto a material (its own: layer rules, foliage, its own weather, the starting values of its objects), a mesh (that object's attributes: tint, seed,
   *  age, wetness, lod, attention; snow and moss are its share, 0..2) or null (kit-wide knobs and the world's weather). Kit-wide knobs (tiling, parallax, grain, textures) act on
   *  every surface whatever the target. A texture knob re-bakes its recipe (about 18 ms) once the textures exist. Unknown keys are ignored; returns the keys it used. */
  function setKnobs(target, params = {}) {
    const mat = target?.isMaterial ? target : null, mesh = !mat && target?.isObject3D ? target : null, kit = mat?.userData?.kit, used = [], rebake = new Set();
    const layer = params.layer ?? 'grass', obj = (k, v) => { if (mesh) mesh.userData.kit = { ...(mesh.userData.kit ?? {}), [k]: v }; else if (mat) mat.userData.kitDefaults = { ...(mat.userData.kitDefaults ?? {}), [k]: v }; };
    for (const [key, v] of Object.entries(params)) {
      if (v == null || key === 'layer') continue;
      if (key === 'debug') { terrainU.debug.value = v; W.u.debug.value = v; used.push(key); continue; }
      if (key in terrainU) { terrainU[key].value = v; used.push(key); continue; }
      if (key in detailU) { detailU[key].value = v; used.push(key); continue; }
      if (WORLD_KEYS.has(key)) {
        if (mesh && (key === 'wet' || key === 'snow' || key === 'moss')) obj(key === 'wet' ? 'wetness' : key, v * 2);
        else if (kit?.own && key in kit.own) kit.own[key].value = v;
        else W.u[key].value = v;
        used.push(key); continue;
      }
      if (/Cover$/.test(key) && kit?.layers) { const L = kit.layers[key.slice(0, -5)]; if (L) { L.coverage.value = v; used.push(key); } continue; }
      if (LAYER_KEYS.has(key)) { const L = kit?.layers?.[layer]; if (L) { L[key].value = v; used.push(key); } continue; }
      if (key in FOLIAGE_KNOBS) { if (kit?.knobs?.[key]) { kit.knobs[key].value = v; used.push(key); } continue; }
      if (key in INSTANCE_ATTRIBUTES) { obj(key, key === 'tint' ? (typeof v === 'string' ? tintOf(v) : v) : v); used.push(key); continue; }
      if (TEXTURE_KEYS[key]) { const [rec, k] = TEXTURE_KEYS[key], d = TEXTURE_KNOBS[rec][k]; T.set(rec, k, d.type === 'color' && typeof v === 'string' ? hexToLin(v) : v); rebake.add(rec); used.push(key); continue; }
    }
    if (baked) for (const r of rebake) T.bake(r);
    return used;
  }
  function getKnobs(target = null) {
    const mat = target?.isMaterial ? target : target?.material?.isMaterial ? target.material : null, kit = mat?.userData?.kit, out = {};
    for (const k of Object.keys(terrainU)) out[k] = terrainU[k].value;
    for (const k of Object.keys(detailU)) out[k] = detailU[k].value;
    for (const k of WORLD_KEYS) if (k !== 'debug') out[k] = kit?.own?.[k] ? Math.max(W.u[k].value, kit.own[k].value) : W.u[k].value;
    if (kit?.layers) for (const [n, L] of Object.entries(kit.layers)) out[n + 'Cover'] = L.coverage.value;
    if (kit?.knobs && kit.type === 'foliage') for (const k of Object.keys(FOLIAGE_KNOBS)) out[k] = kit.knobs[k].value;
    const inst = { ...(mat?.userData?.kitDefaults ?? {}), ...(target?.isObject3D ? target.userData.kit ?? {} : {}) };
    for (const k of ['tint', 'seed', 'age', 'wetness', 'lod', 'attention']) { const v = inst[k] ?? INSTANCE_ATTRIBUTES[k].default; out[k] = k === 'tint' ? tintHex(v) : v; }
    for (const [key, [rec, k]] of Object.entries(TEXTURE_KEYS)) { const v = T.knobs[rec][k]; out[key] = Array.isArray(v) ? linToHex(v) : v; }
    return out;
  }
  const made = new Map(), TERR = new Map();
  /** a preset's material (presets.js SURFACE_PRESETS id, or { cls, params, kind }): the class's shader with the preset's knobs, cached per preset (and opts.key).
   *  opts: { heightAt (ground: a TSL fn of world xz, metres; not cached unless opts.key), parallax, perInstance: 'attribute' for instanced meshes, params (more knobs on top) } */
  function make(spec, opts = {}) {
    const p = typeof spec === 'string' ? surfaceById[spec] : spec;
    if (!p) throw new Error('surface kit: no preset ' + spec);
    const key = (p.id ?? 'custom') + '|' + (opts.key ?? '') + '|' + (opts.perInstance ?? 'object'), cacheable = p.id && !opts.params && (!opts.heightAt || opts.key);
    if (cacheable && made.has(key)) return made.get(key);
    const cls = p.cls, perInstance = opts.perInstance ?? 'object';
    if (cls === 'wall') throw new Error('surface kit: walls are drawn by sdk/src/detail/index.js stoneMaterial (createMaterialLibrary routes the wall presets there)');
    const mat = cls === 'ground' ? terrain({ ldOut: !!opts.landDetailOut, heightAt: opts.heightAt ?? null, parallax: opts.parallax ?? true, perInstance })
      : cls === 'foliage' ? foliage({ kind: p.kind ?? (/petal/.test(p.id ?? '') ? 'petal' : 'leaf'), perInstance })
      : surface(cls, { perInstance, scale: opts.scale ?? 1, ...(opts.size ? { size: opts.size } : {}), ...(opts.radius ? { radius: opts.radius, height: opts.height } : {}) });
    setKnobs(mat, { ...(p.params ?? {}), ...(opts.params ?? {}) });
    mat.name = 'surface-' + (p.id ?? cls); mat.userData.surfacePreset = p.id ?? null; mat.userData.surfaceClass = cls;
    if (cacheable) made.set(key, mat);
    return mat;
  }

  // ---------------------------------------------------------------- the kit
  return {
    ready: async () => { const r = await T.bakeAll(); baked = true; return r; },
    get baked() { return baked; },
    make, setKnobs, getKnobs,
    /** follow the page's one weather (sdk/src/weather/core.js createWeather): its surface wetness and snow cover raise every surface's wet and snow (null stops) */
    followWeather(w) { follow = w ?? null; W.follow(follow); },
    terrain, surface, foliage, detail,
    weather: (sf, k = {}, own = {}) => W.apply(sf, k, own),
    stochasticTile, material, defaultLayers,
    INSTANCE_ATTRIBUTES,
    /** InstancedBufferAttributes kitInstA/B/C for `count` instances, filled with defaults (material option perInstance: 'attribute') */
    instanceAttributes(count) {
      return Object.fromEntries(['kitInstA', 'kitInstB', 'kitInstC'].map((name, k) => {
        const a = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
        for (let i = 0; i < count; i++) packInstance({}, k, a.array.subarray(i * 4, i * 4 + 4));
        return [name, a];
      }));
    },
    /** set some of one instance's values (geometry with kitInstA/B/C), or a plain mesh's when i is omitted */
    setInstance(target, values, i = null) {
      if (i === null) { target.userData.kit = { ...(target.userData.kit || {}), ...values }; return; }
      const cur = this.getInstance(target, i), all = { ...cur, ...values };
      ['kitInstA', 'kitInstB', 'kitInstC'].forEach((name, k) => { const a = target.attributes[name]; packInstance(all, k, a.array.subarray(i * 4, i * 4 + 4)); a.needsUpdate = true; });
    },
    /** read one instance's values (geometry + index), or a plain mesh's (mesh only) */
    getInstance(target, i = null) {
      const v = (name) => INSTANCE_ATTRIBUTES[name].default;
      if (i === null) { const u = target.userData.kit || {}; return Object.fromEntries(Object.keys(INSTANCE_ATTRIBUTES).map((k) => [k, u[k] ?? v(k)])); }
      const r = ['kitInstA', 'kitInstB', 'kitInstC'].map((name) => target.attributes[name].array.subarray(i * 4, i * 4 + 4));
      return { tint: [r[0][0], r[0][1], r[0][2]], seed: r[0][3], age: r[1][0], wetness: r[1][1], snow: r[1][2], moss: r[1][3], lod: r[2][0], attention: r[2][1] };
    },
    /** advance the wind clock; reduced motion slows it to near still */
    update(dt, { reducedMotion = false } = {}) { time.value += dt * (reducedMotion ? 0.04 : 1); if (follow) W.sync(); },
    textures: T, weatherU: W.u, weatherColors: W.colors, terrainU, detailU, lodU, time,
    /*
 * fix3-load-land: the kit lets its bake targets, arrays and bake materials go (surface-textures.js dispose: two drawn frames and the queue's answer,
 * cull.js retireGpu). Only after every material made from it is detached and disposed: land-ground.js calls it when the ground material it made the kit for is disposed. Safe twice
 */
    dispose() { made.clear(); TERR.clear(); T.dispose?.(); },
    knobs: { TERRAIN_KNOBS, LAYER_KNOBS, DETAIL_KNOBS, FOLIAGE_KNOBS, WEATHER_KNOBS, TEXTURE_KNOBS },
  };
}
/** the same kit under the material library's name for it */
export const createSurfaceKit = createMaterialKit;
