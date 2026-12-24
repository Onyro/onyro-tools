// surface-textures.js: every texture the material kit uses, generated on the GPU at start-up. three.js 0.187.0, WebGPU renderer, TSL. Each recipe paints one tileable square (periodic noise, so any offset or rotation stays seamless) into two RGBA8 targets with full mip chains: A = sqrt(albedo).rgb (a cheap gamma so dark soil doesn't band in 8 bits) + height (0 = deepest, 1 = top) B = tangent normal xy (from the baked height, Sobel) + roughness + cavity AO The 'noise' recipe is different: four independent world-space masks the weather and layer rules share. const T = createProceduralTextures({ THREE, TSL, renderer, size: 1024 }); await T.bakeAll(); // ~once at start-up, PACED (below); T.stats.bakeMs per recipe; bakeAll({ paced: false }) the old all-in-one-frame bake T.tex.rock.a / T.tex.rock.b // a TSL texture node: texture(T.tex.rock.a) samples it; THE PACED BAKE. Arm A j490i03 stopped 5.1 s behind on ONE frame of bakeAll: 15 synchronous NodeMaterial pipelines (110 KB of WGSL), 15 new 1024 x 1024 mipped targets (79.5 MB) and 16 mip submits. Now bakeAll draws ONE pass a drawn frame (afterDrawn): node graph in the frame budget, createRenderPipelineAsync, the draw skipped and re-armed once when ready; no compileAsync, so nothing transparent is ever compiled and compile-guard has nothing to repair), so its target is made by that pass alone (one a frame); its mips are made in a LATER frame (mipmapsAutoUpdate off during the draw), and pass B reads A only after A's mips. Until a recipe is baked, every material that samples it reads a neutral 1 x 1 texture of its own (the recipe's mean colour, height 0.5, a flat normal), never an unbaked, unbound or destroyed target: A layer array made meanwhile is a neutral 1 x 1 x N array until all its recipes are baked, then made one target a frame and filled once (one mip pass). Without the no-stall layer the draw is three's: one synchronous pipeline a frame at most. Fixture: T.knobs.rock / T.set('rock', 'pebbles', 0.4) then T.bake('rock') // knob change = one re-bake (~2-6 ms) Methods: gradient noise (Perlin, improved fade), fBm, Worley/Voronoi with the exact border distance (two-pass method described by Inigo Quilez), PCG integer hash. All written from the methods for this file (MIT, Onyro).

// ------------------------------------------------------------------ WGSL library (bake time only)
import { retireGpu } from '../recipes/cull.js';
import { afterDrawn } from '../speed/drawn-frame.js';
const asyncPass = () => (globalThis[Symbol.for('lens.asyncPass')] ??= { cur: null });   /* nostall.js asyncPassState (no import: materials stay below the lens layer) */
export const PACED_WAIT_FRAMES = 240, PACED_UNSEEN_MAX = 120, PACED_HELD_BACKOFF = 16;   /* UNSEEN: a draw no rule said it skipped that reached no draw call (another hold): tried again next frame, this many times at most */   /* a pass waiting this many frames for its re-arm (a pipeline that failed never re-arms) is drawn again once: three's path then */
const LIB = /* wgsl */ `
fn pcg_(v: u32) -> u32 {
  let s = v * 747796405u + 2891336453u;
  let w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
  return (w >> 22u) ^ w;
}
fn hc_(c: vec2<i32>, seed: u32) -> u32 { return pcg_(bitcast<u32>(c.x) ^ pcg_(bitcast<u32>(c.y) ^ pcg_(seed))); }
fn hf_(c: vec2<i32>, seed: u32) -> f32 { return f32(hc_(c, seed) >> 8u) / 16777216.0; }
fn hv_(c: vec2<i32>, seed: u32) -> vec2<f32> { let h = hc_(c, seed); return vec2<f32>(f32(h & 0xffffu), f32(h >> 16u)) / 65536.0; }
fn wr_(c: vec2<i32>, per: vec2<i32>) -> vec2<i32> { return ((c % per) + per) % per; }
fn gr_(c: vec2<i32>, seed: u32) -> vec2<f32> { let a = hf_(c, seed) * 6.2831853; return vec2<f32>(cos(a), sin(a)); }
// periodic gradient noise, about -1..1
fn gn_(p: vec2<f32>, per: vec2<i32>, seed: u32) -> f32 {
  let i = vec2<i32>(floor(p)); let f = fract(p);
  let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  let a = dot(gr_(wr_(i, per), seed), f);
  let b = dot(gr_(wr_(i + vec2<i32>(1, 0), per), seed), f - vec2<f32>(1.0, 0.0));
  let c = dot(gr_(wr_(i + vec2<i32>(0, 1), per), seed), f - vec2<f32>(0.0, 1.0));
  let d = dot(gr_(wr_(i + vec2<i32>(1, 1), per), seed), f - vec2<f32>(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y) * 1.414;
}
// periodic fBm, about -1..1; p must be uv * per so the period holds
fn fbm_(p: vec2<f32>, per: vec2<i32>, oct: i32, gain: f32, seed: u32) -> f32 {
  var s = 0.0; var a = 0.5; var q = p; var pr = per; var nrm = 0.0;
  for (var k = 0; k < oct; k++) {
    s += a * gn_(q, pr, seed + u32(k) * 101u); nrm += a; a *= gain; q *= 2.0; pr *= 2;
  }
  return s / nrm;
}
// periodic Voronoi (all in cell units, written here, read by the recipes below):
//   .x: f1 (new), distance to the nearest feature point; .y: border (new), exact distance to the nearest cell border
//   .z: id, cell id as a random 0..1 (Houdini id, normalised); .w: f2 (new), distance to the second nearest point
fn vor_(p: vec2<f32>, per: vec2<i32>, jit: f32, seed: u32) -> vec4<f32> {
  let i = vec2<i32>(floor(p)); let f = fract(p);
  var mr = vec2<f32>(0.0); var mo = vec2<i32>(0); var f1 = 8.0; var f2 = 8.0;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let o = vec2<i32>(x, y);
    let r = vec2<f32>(o) + 0.5 + (hv_(wr_(i + o, per), seed) - 0.5) * jit - f;
    let d = dot(r, r);
    if (d < f1) { f2 = f1; f1 = d; mr = r; mo = o; } else if (d < f2) { f2 = d; }
  } }
  var md = 8.0;
  for (var y = -2; y <= 2; y++) { for (var x = -2; x <= 2; x++) {
    let o = mo + vec2<i32>(x, y);
    let r = vec2<f32>(o) + 0.5 + (hv_(wr_(i + o, per), seed) - 0.5) * jit - f;
    let e = r - mr;
    if (dot(e, e) > 0.00001) { md = min(md, dot(0.5 * (mr + r), normalize(e))); }
  } }
  return vec4<f32>(sqrt(f1), md, hf_(wr_(i + mo, per), seed + 7u), sqrt(f2));
}
fn sat_(x: f32) -> f32 { return clamp(x, 0.0, 1.0); }
fn jit_(row: i32, k: i32, n: i32, rows: i32, sd: u32) -> f32 { return (hf_(wr_(vec2<i32>(k, row), vec2<i32>(n, rows)), sd) - 0.5) * 0.7; }
// .x: relief (new), the tallest blade's height 0..1 at p; .y: id, that blade's random 0..1 (read by rec_grass)
fn blade_(p: vec2<f32>, per: vec2<i32>, seed: u32, len: f32, wid: f32, dens: f32) -> vec2<f32> {
  let i = vec2<i32>(floor(p)); let f = fract(p);
  var best = 0.0; var bid = 0.0;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let o = vec2<i32>(x, y); let c = wr_(i + o, per);
    if (hf_(c, seed + 9u) > dens) { continue; }
    let ctr = vec2<f32>(o) + hv_(c, seed);
    let a = hf_(c, seed + 1u) * 6.2831853;
    let dir = vec2<f32>(cos(a), sin(a));
    let d = f - ctr;
    let L = len * (0.6 + 0.6 * hf_(c, seed + 2u));
    let t = dot(d, dir) / L;
    let pd = abs(dot(d, vec2<f32>(-dir.y, dir.x)));
    let wd = wid * (1.0 - 0.85 * t);
    let m = (1.0 - smoothstep(wd * 0.5, wd, pd)) * step(0.0, t) * step(t, 1.0);
    let bh = m * (0.45 + 0.55 * sin(t * 3.14159)) * (0.7 + 0.3 * hf_(c, seed + 3u));
    if (bh > best) { best = bh; bid = hf_(c, seed + 4u); }
  } }
  return vec2<f32>(best, bid);
}
`;

// Every recipe: (uv, k0, k1, c0, c1, c2, mode) -> vec4, written by the recipe, read by the bake passes below:
//   mode 0: .rgb Cd, linear albedo 0..1; .a relief (new), height 0 = deepest .. 1 = top (x the recipe's relief = metres)
//   mode 1: .x rough, roughness 0..1 (.yzw unused)
// Inputs: uv, the tile's uv 0..1 (Houdini uv, periodic); k0.xyz / k1.xy: the recipe's knobs, which slot each knob
// uses is its `k` field in KNOBS; k0.w: seed (integer PCG seed); c0, c1, c2: Cd, the recipe's colour knobs in KNOBS
// order (linear 0..1); mode: which output, 0 or 1. Colours are linear.
const RECIPES = {
  // ---- loose soil: patches, clumps, pebbles, fine grain
  soil: /* wgsl */ `
fn rec_soil(uv: vec2<f32>, k0: vec4<f32>, k1: vec4<f32>, c0: vec3<f32>, c1: vec3<f32>, c2: vec3<f32>, mode: f32) -> vec4<f32> {
  let sd = u32(k0.w);
  let w = vec2<f32>(fbm_(uv * 8.0, vec2<i32>(8), 3, 0.5, sd + 3u), fbm_(uv * 8.0 + vec2<f32>(5.2, 1.3), vec2<i32>(8), 3, 0.5, sd + 5u));
  let pch = fbm_(uv * 4.0 + w * 0.5, vec2<i32>(4), 5, 0.5, sd) * 0.5 + 0.5;
  let clump = fbm_(uv * 16.0 + w * 0.8, vec2<i32>(16), 4, 0.55, sd + 11u) * 0.5 + 0.5;
  let grain = gn_(uv * 160.0, vec2<i32>(160), sd + 13u) * 0.5 + 0.5;
  let v = vor_(uv * 24.0 + w * 0.6, vec2<i32>(24), 0.9, sd + 17u);
  let rr = 0.16 + 0.28 * fract(v.z * 13.7);
  let present = step(fract(v.z * 7.31), k0.x);
  let t = v.x / rr;
  let dome = present * sqrt(max(0.0, 1.0 - t * t));
  var col = mix(c0, c1, smoothstep(0.3, 0.75, pch));
  col *= (0.75 + 0.5 * clump) * (1.0 + (grain - 0.5) * 0.5 * k0.z);
  let pc = c2 * (0.6 + 0.8 * fract(v.z * 3.17));
  let pm = smoothstep(0.0, 0.2, dome);
  col = mix(col, pc, pm);
  let h = sat_(0.22 + 0.3 * clump * k0.y + 0.06 * grain + dome * 0.6);
  if (mode > 0.5) { return vec4<f32>(clamp(k1.x + 0.08 * (1.0 - clump) - 0.3 * pm, 0.05, 1.0), 0.0, 0.0, 0.0); }
  return vec4<f32>(col, h);
}`,
  // ---- grass seen from above: three layers of blades, dry patches, dark gaps
  grass: /* wgsl */ `
fn rec_grass(uv: vec2<f32>, k0: vec4<f32>, k1: vec4<f32>, c0: vec3<f32>, c1: vec3<f32>, c2: vec3<f32>, mode: f32) -> vec4<f32> {
  let sd = u32(k0.w);
  let dryP = fbm_(uv * 3.0, vec2<i32>(3), 4, 0.5, sd) * 0.5 + 0.5;
  let gap = fbm_(uv * 24.0, vec2<i32>(24), 3, 0.5, sd + 50u) * 0.5 + 0.5;
  var hm = 0.0; var col = c0 * (0.5 + 0.5 * gap);
  for (var L = 0; L < 4; L++) {
    let fq = 34 + L * 16;
    let b = blade_(uv * f32(fq), vec2<i32>(fq), sd + u32(L) * 31u, k0.y, k1.y, k0.x);
    let lift = b.x * (0.7 + 0.3 * f32(L) / 3.0);
    if (lift > hm) {
      hm = lift;
      let dry = sat_(k0.z * 1.6 * dryP + (b.y - 0.5) * 0.5);
      col = mix(c1, c2, dry) * (0.45 + 0.55 * b.x) * (0.8 + 0.4 * fract(b.y * 5.3));
    }
  }
  let h = sat_(0.28 + 0.6 * hm + 0.06 * gap);
  if (mode > 0.5) { return vec4<f32>(clamp(k1.x + 0.25 * (1.0 - hm), 0.05, 1.0), 0.0, 0.0, 0.0); }
  return vec4<f32>(col, h);
}`,
  // ---- rock: slabs and boulders split by cracks (Voronoi border distance), pitted, flecked
  rock: /* wgsl */ `
fn rec_rock(uv: vec2<f32>, k0: vec4<f32>, k1: vec4<f32>, c0: vec3<f32>, c1: vec3<f32>, c2: vec3<f32>, mode: f32) -> vec4<f32> {
  let sd = u32(k0.w);
  let w = vec2<f32>(fbm_(uv * 4.0, vec2<i32>(4), 4, 0.5, sd + 1u), fbm_(uv * 4.0 + vec2<f32>(3.1, 7.7), vec2<i32>(4), 4, 0.5, sd + 2u));
  let v = vor_(uv * 4.0 + w * 0.45, vec2<i32>(4), 0.9, sd + 3u);
  let sh = 0.03 + 0.25 * k0.y;
  let dome = smoothstep(0.0, sh, v.y);
  let bumps = fbm_(uv * 12.0 + w, vec2<i32>(12), 5, 0.55, sd + 4u) * 0.5 + 0.5;
  let strata = fbm_(vec2<f32>(uv.x * 2.0, uv.y * 24.0) + w * 2.0, vec2<i32>(2, 24), 3, 0.5, sd + 5u) * 0.5 + 0.5;
  let pits = gn_(uv * 96.0, vec2<i32>(96), sd + 6u) * 0.5 + 0.5;
  let fl = gn_(uv * 320.0, vec2<i32>(320), sd + 8u);
  let h = sat_(dome * (0.62 + 0.3 * bumps + 0.08 * (v.z - 0.5)) - smoothstep(0.55, 0.9, pits) * 0.08 * k0.z + 0.04 * strata);
  var col = mix(c0, c1, sat_(v.z * 0.8 + bumps * 0.4 - 0.2)) * (0.8 + 0.3 * strata);
  col *= 1.0 + k1.y * (smoothstep(0.45, 0.7, fl) * 0.45 - smoothstep(-0.45, -0.7, fl) * 0.4);
  col = mix(c2, col, smoothstep(0.0, 0.2, dome));
  if (mode > 0.5) { return vec4<f32>(clamp(k1.x + 0.15 * (1.0 - bumps) + 0.15 * (1.0 - dome), 0.05, 1.0), 0.0, 0.0, 0.0); }
  return vec4<f32>(col, h);
}`,
  // ---- sand: wind ripples, mineral grains; flat mid height so it fills cracks in a height blend
  sand: /* wgsl */ `
fn rec_sand(uv: vec2<f32>, k0: vec4<f32>, k1: vec4<f32>, c0: vec3<f32>, c1: vec3<f32>, c2: vec3<f32>, mode: f32) -> vec4<f32> {
  let sd = u32(k0.w);
  let w = fbm_(uv * 3.0, vec2<i32>(3), 4, 0.5, sd);
  let ph = fract(uv.x * 14.0 + uv.y * 3.0 + w * 1.6);
  let rip = smoothstep(0.0, 0.72, ph) * (1.0 - smoothstep(0.72, 1.0, ph));
  let rv = fbm_(uv * 6.0, vec2<i32>(6), 3, 0.5, sd + 2u) * 0.5 + 0.5;
  let grain = gn_(uv * 300.0, vec2<i32>(300), sd + 3u) * 0.5 + 0.5;
  let sp = hf_(vec2<i32>(floor(fract(uv) * 512.0)), sd + 4u);
  let pch = fbm_(uv * 5.0, vec2<i32>(5), 4, 0.5, sd + 5u) * 0.5 + 0.5;
  let h = sat_(0.3 + 0.18 * rip * k0.x * (0.5 + rv) + 0.05 * grain);
  var col = mix(c0, c1, smoothstep(0.3, 0.7, pch)) * (0.88 + 0.24 * grain) * (0.95 + 0.1 * rip);
  col = mix(col, c2, step(1.0 - 0.04 * k0.z, sp));
  if (mode > 0.5) { return vec4<f32>(clamp(k1.x + 0.05 * grain, 0.05, 1.0), 0.0, 0.0, 0.0); }
  return vec4<f32>(col, h);
}`,
  // ---- snow: soft drifts, faint blue in the lows, rare glints (low roughness texels)
  snow: /* wgsl */ `
fn rec_snow(uv: vec2<f32>, k0: vec4<f32>, k1: vec4<f32>, c0: vec3<f32>, c1: vec3<f32>, c2: vec3<f32>, mode: f32) -> vec4<f32> {
  let sd = u32(k0.w);
  let dunes = fbm_(uv * 3.0, vec2<i32>(3), 5, 0.5, sd) * 0.5 + 0.5;
  let fine = fbm_(uv * 40.0, vec2<i32>(40), 3, 0.5, sd + 1u) * 0.5 + 0.5;
  let gl = hf_(vec2<i32>(floor(fract(uv) * 1024.0)), sd + 2u);
  let h = sat_(0.5 + 0.3 * dunes * k0.x + 0.06 * fine);
  let col = mix(c1, c0, smoothstep(0.2, 0.7, dunes)) * (0.96 + 0.06 * fine);
  if (mode > 0.5) { return vec4<f32>(mix(k1.x, 0.12, step(1.0 - 0.006 * k0.z, gl)), 0.0, 0.0, 0.0); }
  return vec4<f32>(col, h);
}`,
  // ---- bark: tall plates split by deep furrows, fibres; u runs round the trunk, v up it
  bark: /* wgsl */ `
fn rec_bark(uv: vec2<f32>, k0: vec4<f32>, k1: vec4<f32>, c0: vec3<f32>, c1: vec3<f32>, c2: vec3<f32>, mode: f32) -> vec4<f32> {
  let sd = u32(k0.w);
  let w = fbm_(vec2<f32>(uv.x * 6.0, uv.y * 2.0), vec2<i32>(6, 2), 3, 0.5, sd) * 0.5;
  let v = vor_(vec2<f32>(uv.x * 9.0 + w, uv.y * 2.0), vec2<i32>(9, 2), 0.85, sd + 1u);
  let plate = smoothstep(0.0, 0.05 + 0.2 * k0.y, v.y);
  let fib = fbm_(vec2<f32>(uv.x * 48.0, uv.y * 4.0) + vec2<f32>(w * 6.0, 0.0), vec2<i32>(48, 4), 4, 0.5, sd + 2u) * 0.5 + 0.5;
  let flake = fbm_(uv * 20.0, vec2<i32>(20), 3, 0.5, sd + 3u) * 0.5 + 0.5;
  let h = sat_(plate * (0.5 + 0.35 * fib + 0.15 * flake) + 0.1 * fib * k0.z);
  var col = mix(c0, c1, plate) * (0.55 + 0.7 * fib) * (0.8 + 0.4 * v.z) * (0.85 + 0.3 * flake);
  col = mix(col, c2, (1.0 - smoothstep(0.0, 0.25, plate)) * smoothstep(0.55, 0.8, flake) * 0.8);
  if (mode > 0.5) { return vec4<f32>(clamp(k1.x + 0.1 * (1.0 - plate), 0.05, 1.0), 0.0, 0.0, 0.0); }
  return vec4<f32>(col, h);
}`,
  // ---- fine grain for close-up detail: grey around 0.5 (used as a multiplier), pits and scratches
  grain: /* wgsl */ `
fn rec_grain(uv: vec2<f32>, k0: vec4<f32>, k1: vec4<f32>, c0: vec3<f32>, c1: vec3<f32>, c2: vec3<f32>, mode: f32) -> vec4<f32> {
  let sd = u32(k0.w);
  let a = fbm_(uv * 24.0, vec2<i32>(24), 4, 0.6, sd) * 0.5 + 0.5;
  let b = gn_(uv * 96.0, vec2<i32>(96), sd + 1u) * 0.5 + 0.5;
  let v = vor_(uv * 40.0, vec2<i32>(40), 1.0, sd + 2u);
  let pit = (1.0 - smoothstep(0.0, 0.12, v.x)) * step(0.7, v.z);
  let h = sat_(0.5 + 0.35 * (a - 0.5) + 0.2 * (b - 0.5) - 0.3 * pit);
  let g = sat_(0.5 + 0.25 * (a - 0.5) + 0.15 * (b - 0.5) - 0.15 * pit);
  if (mode > 0.5) { return vec4<f32>(0.5 + 0.3 * (b - 0.5), 0.0, 0.0, 0.0); }
  return vec4<f32>(vec3<f32>(g), h);
}`,
  // ---- world masks shared by layer rules and weather: r = big patches, g = mid patches,
  //      b = lichen rosettes, a = vertical streaks (stretched along v)
  noise: /* wgsl */ `
fn rec_noise(uv: vec2<f32>, k0: vec4<f32>, k1: vec4<f32>, c0: vec3<f32>, c1: vec3<f32>, c2: vec3<f32>, mode: f32) -> vec4<f32> {
  let sd = u32(k0.w);
  let r = fbm_(uv * 4.0, vec2<i32>(4), 6, 0.5, sd) * 0.5 + 0.5;
  let g = fbm_(uv * 16.0, vec2<i32>(16), 4, 0.55, sd + 1u) * 0.5 + 0.5;
  let v = vor_(uv * 20.0, vec2<i32>(20), 0.9, sd + 2u);
  let rad = 0.18 + 0.3 * fract(v.z * 11.3);
  let ring = 0.75 + 0.25 * sin(v.x / rad * 18.0);
  let b = step(0.45, v.z) * (1.0 - smoothstep(rad * 0.6, rad, v.x)) * ring;
  let st = fbm_(vec2<f32>(uv.x * 40.0, uv.y * 2.0), vec2<i32>(40, 2), 4, 0.5, sd + 3u) * 0.5 + 0.5;
  if (mode > 0.5) { return vec4<f32>(0.0); }
  // noise texture, read by weathering.js (surface weather) and the terrain rules (all 0..1):
  //   .r patches (new): big fBm patches, 4 per tile; .g patchesfine (new): mid fBm patches, 16 per tile
  //   .b lichen: lichen rosette mask (Voronoi spots, half the cells); .a streaks (new): fBm stretched along v (rain streaks)
  return vec4<f32>(r, g, b, st);
}`,
};

// Plain-word knobs: { type, default, min, max, desc }. `k` names the uniform slot the knob travels in (k0.x ... k1.y);
// colour knobs fill c0, c1, c2 in the order listed. tile and relief stay in JS (U[name].tile / .relief / .depthRatio).
const C = (r, g, b) => [r, g, b];
export const KNOBS = {
  soil: {
    tile: { type: 'float', default: 2, min: 0.5, max: 8, desc: 'Metres one copy of the soil texture covers.' },
    pebbles: { type: 'float', default: 0.45, min: 0, max: 1, desc: 'How much of the soil is strewn with small pebbles.', k: 'k0.x' },
    clumps: { type: 'float', default: 0.7, min: 0, max: 1, desc: 'How lumpy the soil is.', k: 'k0.y' },
    grain: { type: 'float', default: 0.6, min: 0, max: 1, desc: 'Speckle of fine grains in the soil colour.', k: 'k0.z' },
    roughness: { type: 'float', default: 0.9, min: 0.3, max: 1, desc: 'How matte dry soil is.', k: 'k1.x' },
    relief: { type: 'float', default: 0.025, min: 0, max: 0.1, desc: 'Depth of the soil surface in metres (drives its normals and parallax).' },
    dark: { type: 'color', default: C(0.085, 0.06, 0.04), desc: 'Colour of the darker, damper soil.' },
    light: { type: 'color', default: C(0.15, 0.12, 0.085), desc: 'Colour of the lighter, drier soil.' },
    pebble: { type: 'color', default: C(0.22, 0.2, 0.18), desc: 'Colour of the pebbles.' },
  },
  grass: {
    tile: { type: 'float', default: 1.2, min: 0.3, max: 4, desc: 'Metres one copy of the grass texture covers.' },
    density: { type: 'float', default: 0.95, min: 0.2, max: 1, desc: 'How thickly the blades cover the ground.', k: 'k0.x' },
    length: { type: 'float', default: 0.7, min: 0.3, max: 1, desc: 'Blade length.', k: 'k0.y' },
    dryness: { type: 'float', default: 0.35, min: 0, max: 1, desc: 'How much of the grass has dried to straw.', k: 'k0.z' },
    roughness: { type: 'float', default: 0.6, min: 0.3, max: 1, desc: 'How matte the blades are.', k: 'k1.x' },
    width: { type: 'float', default: 0.09, min: 0.03, max: 0.2, desc: 'Blade width.', k: 'k1.y' },
    relief: { type: 'float', default: 0.03, min: 0, max: 0.1, desc: 'Depth of the grass mat in metres.' },
    ground: { type: 'color', default: C(0.025, 0.035, 0.012), desc: 'Colour seen between the blades.' },
    green: { type: 'color', default: C(0.07, 0.13, 0.025), desc: 'Colour of fresh blades.' },
    straw: { type: 'color', default: C(0.24, 0.19, 0.08), desc: 'Colour of dry blades.' },
  },
  rock: {
    tile: { type: 'float', default: 3, min: 0.5, max: 12, desc: 'Metres one copy of the rock texture covers.' },
    roundness: { type: 'float', default: 0.25, min: 0, max: 1, desc: 'How rounded the stones are where they meet the cracks.', k: 'k0.y' },
    pitting: { type: 'float', default: 0.6, min: 0, max: 1, desc: 'Small pits weathered into the surface.', k: 'k0.z' },
    roughness: { type: 'float', default: 0.7, min: 0.2, max: 1, desc: 'How matte the rock is.', k: 'k1.x' },
    flecks: { type: 'float', default: 0.5, min: 0, max: 1, desc: 'Light and dark mineral flecks, like granite.', k: 'k1.y' },
    relief: { type: 'float', default: 0.12, min: 0, max: 0.4, desc: 'Depth of the cracks and bumps in metres.' },
    dark: { type: 'color', default: C(0.07, 0.066, 0.062), desc: 'Colour of the darker stones.' },
    light: { type: 'color', default: C(0.17, 0.165, 0.155), desc: 'Colour of the paler stones.' },
    crack: { type: 'color', default: C(0.05, 0.045, 0.04), desc: 'Colour deep in the cracks.' },
  },
  sand: {
    tile: { type: 'float', default: 2, min: 0.5, max: 8, desc: 'Metres one copy of the sand texture covers.' },
    ripples: { type: 'float', default: 0.6, min: 0, max: 1, desc: 'Height of the wind ripples.', k: 'k0.x' },
    specks: { type: 'float', default: 0.5, min: 0, max: 1, desc: 'Dark mineral grains in the sand.', k: 'k0.z' },
    roughness: { type: 'float', default: 0.88, min: 0.4, max: 1, desc: 'How matte dry sand is.', k: 'k1.x' },
    relief: { type: 'float', default: 0.012, min: 0, max: 0.05, desc: 'Depth of the ripples in metres.' },
    dark: { type: 'color', default: C(0.17, 0.13, 0.085), desc: 'Colour of the darker sand.' },
    light: { type: 'color', default: C(0.26, 0.21, 0.14), desc: 'Colour of the paler sand.' },
    speck: { type: 'color', default: C(0.06, 0.05, 0.045), desc: 'Colour of the dark grains.' },
  },
  snow: {
    tile: { type: 'float', default: 3, min: 0.5, max: 12, desc: 'Metres one copy of the snow texture covers.' },
    drifts: { type: 'float', default: 0.7, min: 0, max: 1, desc: 'How uneven the snow surface is.', k: 'k0.x' },
    glints: { type: 'float', default: 0.6, min: 0, max: 1, desc: 'How many ice crystals catch the light.', k: 'k0.z' },
    roughness: { type: 'float', default: 0.6, min: 0.2, max: 1, desc: 'How matte the snow is.', k: 'k1.x' },
    relief: { type: 'float', default: 0.03, min: 0, max: 0.1, desc: 'Depth of the drifts in metres.' },
    white: { type: 'color', default: C(0.82, 0.84, 0.86), desc: 'Colour of the snow.' },
    shade: { type: 'color', default: C(0.62, 0.68, 0.76), desc: 'Colour of the snow in the hollows.' },
    unused: { type: 'color', default: C(0, 0, 0), desc: 'Not used.' },
  },
  bark: {
    tile: { type: 'float', default: 0.6, min: 0.3, max: 4, desc: 'Metres one copy of the bark texture covers.' },
    plates: { type: 'float', default: 0.45, min: 0, max: 1, desc: 'How rounded and thick the bark plates are.', k: 'k0.y' },
    fibres: { type: 'float', default: 0.6, min: 0, max: 1, desc: 'Stringy fibres along the trunk.', k: 'k0.z' },
    roughness: { type: 'float', default: 0.85, min: 0.4, max: 1, desc: 'How matte the bark is.', k: 'k1.x' },
    relief: { type: 'float', default: 0.025, min: 0, max: 0.1, desc: 'Depth of the furrows in metres.' },
    furrow: { type: 'color', default: C(0.03, 0.022, 0.016), desc: 'Colour deep in the furrows.' },
    plate: { type: 'color', default: C(0.12, 0.1, 0.08), desc: 'Colour of the outer bark plates.' },
    inner: { type: 'color', default: C(0.2, 0.09, 0.04), desc: 'Colour of fresh inner bark showing through.' },
  },
  grain: {
    tile: { type: 'float', default: 0.35, min: 0.05, max: 1, desc: 'Metres one copy of the fine grain covers.' },
    relief: { type: 'float', default: 0.0015, min: 0, max: 0.01, desc: 'Depth of the fine grain in metres.' },
  },
  noise: {
    tile: { type: 'float', default: 8, min: 1, max: 32, desc: 'Metres one copy of the weather masks covers.' },
  },
};
const SEEDS = { soil: 11, grass: 23, rock: 37, sand: 41, snow: 53, bark: 67, grain: 83, noise: 97 };

export function createProceduralTextures({ THREE, TSL, renderer, size = 1024, anisotropy = 4 }) {
  const { Fn, uniform, vec2, vec3, vec4, float, uv, textureLevel, code, wgslFn, normalize, max, saturate, pow, texture: texNode0 } = TSL;
  /*
 * A PICTURE THAT IS SWAPPED LATER IS KNOWN BY ITS NODE, not by the picture in it. three tells two texture nodes apart by the picture's uuid; compileAsync breathes between
 * the steps of a build, and a paced bake that swapped the arrays in such a breath made one shader declare kitA twice (invalid WGSL). mergeable false: every sample goes by its base node's id. The text is the same
 */
  const texNode = (t) => { const n = texNode0(t); n.mergeable = false; return n; };
  const lib = code(LIB);
  const tex = {}, knobs = {}, U = {}, mats = {}, stats = { bakeMs: {}, size }, neutral = [], published = new Set();
  /* the paced loop: one a T; queue: the passes still owed (a paced bakeAll fills it); pacingLoop: the loop is on (set and cleared synchronously, so an array made at any time is grown by
     it or starts it); pacedMode: false after a bakeAll({ paced: false }) (arrays then made at once, the old way); lastFrame: the caller's frame function (a test's) */
  let loop = null, queue = [], pacingLoop = false, pacedMode = true, lastFrame = null;
  const ensureLoop = (frame = null) => { if (frame) lastFrame = frame; if (!pacingLoop) loop = runPaced(); return loop; };
  /* a neutral texel stand-in (paced bake): 1 x 1 (or 1 x 1 x N), the targets' type and filters, so a material's shader is the same before and after the swap */
  const px = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255);
  const neutralTex = (rows, aniso = anisotropy) => {
    const data = new Uint8Array(rows.flatMap((r) => r.map(px))), t = rows.length > 1 ? new THREE.DataArrayTexture(data, 1, 1, rows.length) : new THREE.DataTexture(data, 1, 1);
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = false; t.anisotropy = aniso; t.name = 'surface-neutral';
    if (rows.length > 1) t.wrapR = undefined;   /* as an array render target's texture (a plain Texture has none): the same sampler state, so the shared-sampler pass (three-compat) writes the same WGSL */ t.needsUpdate = true; neutral.push(t); return t;
  };
  const neutralRow = (name, which) => {
    if (name === 'noise') return [0.5, 0.5, 0.5, 0.5];
    const v = knobs[name] ?? {}, K = KNOBS[name] ?? {};
    if (which === 'b') return [0.5, 0.5, v.roughness ?? 0.8, 1];
    const cs = Object.entries(K).filter(([, d]) => d.type === 'color').map(([k]) => v[k]).filter(Array.isArray), m = [0, 1, 2].map((i) => (cs.length ? cs.reduce((a, c) => a + c[i], 0) / cs.length : 0.18));
    return [...m.map((x) => Math.sqrt(Math.max(0, x))), 0.5];   /* sqrt(albedo) as the bake stores it; height mid-way */
  };
  const quad = new THREE.QuadMesh();

  const target = () => {
    const rt = new THREE.RenderTarget(size, size, {
      type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
    });
    rt.texture.wrapS = rt.texture.wrapT = THREE.RepeatWrapping;
    rt.texture.anisotropy = anisotropy;
    return rt;
  };

  for (const name of Object.keys(RECIPES)) {
    const K = KNOBS[name];
    knobs[name] = Object.fromEntries(Object.entries(K).map(([k, d]) => [k, Array.isArray(d.default) ? d.default.slice() : d.default]));
    // per-recipe uniforms, written by applyKnobs, read by the bake passes (k0, k1, c0..c2, depthRatio) and by
    // surface-kit.js (tile: metres one copy covers; relief: metres from height 0 to 1, for parallax)
    // depthRatio (new): relief / tile, the slope scale for the baked normals, unitless
    const u = U[name] = {
      k0: uniform(new THREE.Vector4(0, 0, 0, SEEDS[name])), k1: uniform(new THREE.Vector4()),
      c0: uniform(new THREE.Color()), c1: uniform(new THREE.Color()), c2: uniform(new THREE.Color()),
      depthRatio: uniform(0), tile: uniform(1), relief: uniform(0),
    };
    const fn = wgslFn(RECIPES[name], [lib]);
    const call = (mode) => fn({ uv: uv(), k0: u.k0, k1: u.k1, c0: u.c0, c1: u.c1, c2: u.c2, mode: float(mode) });
    const rtA = target(), rtB = name === 'noise' ? null : target();

    // pass A: sqrt(albedo) + height (noise: the four masks as they are)
    const mA = new THREE.NodeMaterial();
    // texture A, per texel: .rgb Cd stored as sqrt(linear albedo) 0..1 (squared back by material-kit tap readers);
    // .a relief (new), height 0..1. Written here, read by hexLayer/plainLayer, the height blend and parallax.
    // (noise: the four masks as they are, see rec_noise)
    mA.fragmentNode = name === 'noise' ? call(0) : Fn(() => { const r = call(0).toVar(); return vec4(r.rgb.max(0).sqrt(), r.a); })();
    let mB = null;
    if (rtB) {
      // pass B: normal from height (Sobel, wraps), cavity AO from a blurred mip, roughness from the recipe
      mB = new THREE.NodeMaterial();
      mB.fragmentNode = Fn(() => {
        const t = float(1 / size);
        const h = (x, y) => textureLevel(rtA.texture, uv().add(vec2(x, y).mul(t)), 0).a;
        const gx = h(1, -1).add(h(1, 0).mul(2)).add(h(1, 1)).sub(h(-1, -1).add(h(-1, 0).mul(2)).add(h(-1, 1))).div(8).mul(size);
        const gy = h(-1, 1).add(h(0, 1).mul(2)).add(h(1, 1)).sub(h(-1, -1).add(h(0, -1).mul(2)).add(h(1, -1))).div(8).mul(size);
        const n = normalize(vec3(gx.mul(u.depthRatio).negate(), gy.mul(u.depthRatio).negate(), 1)).toVar();
        const h0 = h(0, 0);
        const blur = textureLevel(rtA.texture, uv(), Math.max(1, Math.log2(size) - 5)).a;
        const ao = pow(saturate(float(1).sub(max(blur.sub(h0), 0).mul(2.2))), 1.5);
        const rough = call(1).x;
        // texture B, per texel: .xy N, tangent-space normal x, y encoded as n * 0.5 + 0.5 (z rebuilt as sqrt(1 - x² - y²));
        // .z rough, 0..1; .w occlusion, cavity AO 0..1 (1 = open). Written here, read by hexLayer/plainLayer.
        return vec4(n.xy.mul(0.5).add(0.5), rough, ao);
      })();
    }
    if (name === 'noise') rtA.texture.anisotropy = 1;   /* low-frequency masks: no anisotropic filtering needed */
    mats[name] = { mA, mB, rtA, rtB };
    applyKnobs(name);
    tex[name] = { a: texNode(neutralTex([neutralRow(name, 'a')], rtA.texture.anisotropy)), b: rtB ? texNode(neutralTex([neutralRow(name, 'b')])) : null };   /* paced bake: neutral until baked (publish) */
  }

  function applyKnobs(name) {
    const K = KNOBS[name], v = knobs[name], u = U[name];
    let ci = 0;
    for (const [k, d] of Object.entries(K)) {
      if (d.k) { const [vec, comp] = d.k.split('.'); u[vec].value[comp] = v[k]; }
      if (d.type === 'color') { u['c' + ci].value.setRGB(...v[k]); ci++; }
    }
    u.depthRatio.value = (v.relief ?? 0) / (v.tile || 1);
    u.tile.value = v.tile || 1; u.relief.value = v.relief ?? 0;
  }

  // texture arrays: several recipes side by side, so a shader can pick a layer by index at run time
  // (the terrain loops over its layers instead of unrolling one copy of the sampling code per layer)
  const arrays = [];
  const arrayTarget = (n) => {
    const rt = new THREE.RenderTarget(size, size, {
      depth: n, type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
    });
    rt.texture.wrapS = rt.texture.wrapT = THREE.RepeatWrapping;
    rt.texture.anisotropy = anisotropy;
    return rt;
  };
  const dst = new THREE.Vector3();
  function copyIntoArrays(name) {
    for (const ar of arrays) {
      const k = ar.names.indexOf(name);
      if (k < 0 || ar.stage !== 3) continue;   /* a neutral array is filled whole when it is made (fillArray) */
      dst.set(0, 0, k);
      renderer.copyTextureToTexture(mats[name].rtA.texture, ar.a.texture, null, dst);
      if (mats[name].rtB) renderer.copyTextureToTexture(mats[name].rtB.texture, ar.b.texture, null, dst);   /* the noise has no B; its layer in a B array stays unused */
    }
  }
  /*
 * { a, b } texture nodes of array textures holding these recipes in this order (kept in sync on every re-bake). neutral 1 x 1 x N arrays until every recipe in
 * them is baked; made at once when they are, else by the paced bake one target a frame
 */
  function makeArray(names) {
    const ar = { names: names.slice(), a: null, b: null, stage: 0 };
    ar.na = texNode(neutralTex(ar.names.map((n) => neutralRow(n, 'a')))); ar.nb = texNode(neutralTex(ar.names.map((n) => neutralRow(n, 'b'))));
    arrays.push(ar);
    if (arrayDue(ar)) { if (!pacedMode) growNow(ar); else ensureLoop(); }   /* paced: made by the loop, one target a frame (an array made after the bake too) */
    return { a: ar.na, b: ar.nb, names: ar.names };
  }
  const arrayDue = (ar) => ar.stage < 3 && ar.names.every((n) => published.has(n) || !RECIPES[n]);
  const makeArrayTarget = (ar, k) => { const rt = arrayTarget(ar.names.length); renderer.initRenderTarget(rt); ar[k] = rt; };
  const mips = (t) => { const be = renderer.backend; if (renderer._initialized !== false && typeof be?.generateMipmaps === 'function') be.generateMipmaps(t); };   /* a renderer never started (node checks) has no device to make them with */
  /** every layer copied with the arrays' mips off, then the mips once, then the nodes swapped (stage 3: live) */
  function fillArray(ar) {
    const ta = ar.a.texture, tb = ar.b.texture, aa = ta.mipmapsAutoUpdate, ab = tb.mipmapsAutoUpdate;
    ta.mipmapsAutoUpdate = tb.mipmapsAutoUpdate = false; ar.stage = 3;
    try { for (const n of ar.names) if (published.has(n)) copyIntoArrays(n); } finally { ta.mipmapsAutoUpdate = aa; tb.mipmapsAutoUpdate = ab; }
    mips(ta); mips(tb); ar.na.value = ta; ar.nb.value = tb;
  }
  function growNow(ar) { if (!ar.a) makeArrayTarget(ar, 'a'); if (!ar.b) makeArrayTarget(ar, 'b'); fillArray(ar); }
  /** a recipe's nodes read its baked targets from now on (the neutral textures stay alive: nothing a frame may still use is destroyed) */
  function publish(name) {
    const m = mats[name]; tex[name].a.value = m.rtA.texture; if (m.rtB) tex[name].b.value = m.rtB.texture; published.add(name); copyIntoArrays(name);
  }

  function bake(name) {
    const t0 = performance.now();
    const { mA, mB, rtA, rtB } = mats[name];
    const prev = renderer.getRenderTarget();
    quad.material = mA; renderer.setRenderTarget(rtA); quad.render(renderer);
    if (mB) { quad.material = mB; renderer.setRenderTarget(rtB); quad.render(renderer); }
    renderer.setRenderTarget(prev);
    stats.bakeMs[name] = performance.now() - t0;
    publish(name);
  }

  /* THE PACED BAKE: one pass a drawn frame */
  function passes() { const out = []; for (const n of Object.keys(RECIPES)) { const m = mats[n], a = { name: n, pass: 'a', mat: m.mA, rt: m.rtA, st: 'todo', dep: null, ms: 0, made: false, since: 0, unseen: 0, holds: 0, retryAt: 0, failed: false }; out.push(a); if (m.mB) out.push({ name: n, pass: 'b', mat: m.mB, rt: m.rtB, st: 'todo', dep: a, ms: 0, made: false, since: 0, unseen: 0, holds: 0, retryAt: 0, failed: false }); } return out; }
  function drawPass(s, P) {
    const t0 = performance.now(), t = s.rt.texture, auto = t.mipmapsAutoUpdate, A = asyncPass(), was = A.cur, prev = renderer.getRenderTarget();
    const ri = renderer._initialized !== false ? renderer.info?.render : null, d0 = typeof ri?.drawCalls === 'number' ? ri.drawCalls : null;   /* three counts a draw call only when one reached the card */
    const w = { pass: true, skipped: false, held: false, rearm: () => { if (s.st === 'wait') s.st = 'ready'; } };
    A.cur = w; t.mipmapsAutoUpdate = false;
    try { quad.material = s.mat; renderer.setRenderTarget(s.rt); quad.render(renderer); } finally { A.cur = was; t.mipmapsAutoUpdate = auto; renderer.setRenderTarget(prev); }
    s.ms += performance.now() - t0; P.draws++;
    const unseen = !w.skipped && d0 != null && !(ri.drawCalls > d0);
    if (unseen && ++s.unseen < PACED_UNSEEN_MAX) { s.st = 'held'; s.retryAt = P.frames + 1; P.unseen = (P.unseen ?? 0) + 1; P.skipped++; } else if (!w.skipped) { s.st = 'drawn'; if (unseen) { s.failed = true; P.failed = (P.failed ?? 0) + 1; } }
    else if (w.held) { s.st = 'held'; s.retryAt = P.frames + Math.min(PACED_HELD_BACKOFF, 1 << Math.min(4, s.holds++)); P.held++; P.skipped++; } else { s.st = 'wait'; s.since = P.frames; P.skipped++; }
    /*
 * a pass held on a pipeline pending elsewhere (no start of ours: no re-arm comes) or a spent budget is tried again after 1, 2, 4, 8, then every 16 frames, so it
 * no longer takes the one draw of every frame from the passes and arrays behind it; one that never reached a draw call in PACED_UNSEEN_MAX tries is published undrawn and counted (P.failed)
 */
  }
  /** one drawn frame of the paced bake: the mips owed by one drawn pass, the recipes now whole published, then ONE draw (a re-armed or held pass first, else a neutral array's next
   *  target, else the next pass not started); at most one new target */
  function pacedTick(steps, P) {
    const m = steps.find((x) => x.st === 'drawn'); if (m) { mips(m.rt.texture); m.st = 'mipped'; P.mips++; }
    for (const n of Object.keys(RECIPES)) { const own = steps.filter((x) => x.name === n); if (own.length && own.every((x) => x.st === 'mipped')) { for (const x of own) x.st = 'done'; stats.bakeMs[n] = own.reduce((a, x) => a + x.ms, 0); publish(n); } }
    const ok = (x) => !x.dep || x.dep.st === 'mipped' || x.dep.st === 'done';
    let s = steps.find((x) => (x.st === 'ready' || (x.st === 'held' && P.frames >= (x.retryAt ?? 0))) && ok(x)), made = 0;
    if (!s) { const ar = arrays.find(arrayDue); if (ar) { if (!ar.a) { makeArrayTarget(ar, 'a'); made++; } else if (!ar.b) { makeArrayTarget(ar, 'b'); made++; } else fillArray(ar); P.arrays++; } else s = steps.find((x) => x.st === 'todo' && ok(x)); }
    if (!s) s = steps.find((x) => x.st === 'wait' && P.frames - x.since >= PACED_WAIT_FRAMES && ok(x));
    if (s) { if (!s.made) { s.made = true; made++; } drawPass(s, P); }
    P.newTargets += made; if (made > P.newMax) P.newMax = made;
  }
  async function runPaced() {
    const t0 = performance.now(), next = () => (lastFrame ?? (typeof requestAnimationFrame === 'function' ? () => afterDrawn(1, { maxMs: 1000, R: renderer }) : () => new Promise((r) => setTimeout(r, 0))))();   /* no page (node): the next task */
    const P = (stats.paced ??= { frames: 0, draws: 0, skipped: 0, held: 0, mips: 0, arrays: 0, newTargets: 0, newMax: 0, failed: 0, lost: false });
    pacingLoop = true;
    /* a lost device stops the loop (no tick against a dead device; a card reset's new renderer bakes again through its owner) */
    const dev0 = renderer.backend && renderer.backend.device; let lost = false; try { dev0?.lost?.then?.(() => { lost = true; }, () => {}); } catch (e) { /* no lost promise */ }
    const gone = () => lost || (dev0 != null && renderer.backend?.device !== dev0);
    try { while (!stats.disposed && (queue.some((x) => x.st !== 'done') || arrays.some(arrayDue))) { await next(); if (stats.disposed) break; if (gone()) { P.lost = true; break; } P.frames++; pacedTick(queue, P); } } finally { pacingLoop = false; }
    if (P.lost) return stats;
    const dev = renderer.backend && renderer.backend.device;
    if (dev && !stats.disposed) await dev.queue.onSubmittedWorkDone();
    stats.totalMs = performance.now() - t0; return stats;
  }

  return {
    tex, knobs, KNOBS, stats, uniforms: U,
    /** Bakes every recipe, one pass a drawn frame (paced: false, the old way: all in this frame); resolves when the GPU is done. frame: a test's own "next drawn frame" */
    async bakeAll({ paced = true, frame = null } = {}) {
      if (stats.disposed) return stats;
      pacedMode = paced;
      if (paced) { queue = passes(); if (!pacingLoop) stats.paced = null; return ensureLoop(frame); }   /* a bakeAll during a paced bake starts the passes over (the loop reads the queue every frame) */
      const t0 = performance.now();
      for (const n of Object.keys(RECIPES)) bake(n);
      for (const ar of arrays) if (arrayDue(ar)) growNow(ar);
      const dev = renderer.backend && renderer.backend.device;
      if (dev) await dev.queue.onSubmittedWorkDone();
      stats.totalMs = performance.now() - t0;
      return stats;
    },
    bake, makeArray,
    /** the bake passes and targets, for tests and readouts: [{ name, pass, material, target }] and the recipes baked so far */
    /** resolves when the paced loop is idle (every pass baked, every array made) */
    settled: () => (pacingLoop ? loop : Promise.resolve(stats)),
    passes: () => passes().map((x) => ({ name: x.name, pass: x.pass, material: x.mat, target: x.rt })), baked: () => [...published],
    /** Change one knob of one recipe (re-bake afterwards to see it). */
    set(name, key, value) { knobs[name][key] = value; applyKnobs(name); },
    tileOf: (name) => U[name] && knobs[name].tile,
    /*
 * every bake target, array target and bake material let go, after the materials that sample them are gone (the caller detaches them first);
 * the GPU side waits two drawn frames and the GPU's answer (cull.js retireGpu). Safe twice
 */
    dispose() { if (stats.disposed) return; stats.disposed = true; const objs = []; for (const m of Object.values(mats)) objs.push(m.rtA, m.rtB, m.mA, m.mB); for (const ar of arrays) objs.push(ar.a, ar.b); arrays.length = 0; objs.push(...neutral); retireGpu(renderer, stats, objs.filter(Boolean)); },
  };
}
